import { createHash } from 'node:crypto';
import { validateAuthoring } from './authoring.ts';
import { canonicalAuthoringTaskBookDigest } from './authoring-source-evidence.ts';

export type E1ProjectionRejectionCode = 'FORMAT' | 'IDENTITY' | 'AUTHOR' | 'ASSET' | 'POINTER' | 'PIN';

export type E1ProjectionInput = {
  readonly profile: string;
  readonly task: Uint8Array;
  readonly book: Uint8Array;
  readonly sealFragment: Uint8Array;
  readonly pins: {
    readonly taskRaw: string;
    readonly bookRaw: string;
    readonly sealRaw: string;
  };
};

export type ProjectionResult =
  | {
      readonly kind: 'consistent';
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
      readonly authorSha256: string;
      readonly taskProjectionSha256: string;
      readonly sealRaw: string;
      readonly taskRaw: string;
      readonly bookRaw: string;
    }
  | {
      readonly kind: 'rejected';
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
      readonly code: E1ProjectionRejectionCode;
    };

const PROFILE = 'PF-E1-PAIR-1';
const MAX_INPUT_BYTES = 262144;
const MAX_DEPTH = 16;
const HEX64 = /^[a-f0-9]{64}$/u;
const HEX40 = /^[a-f0-9]{40}$/u;
const INDEX_KEY = /^(?:0|[1-9][0-9]*)$/u;
const ID_PATTERN = /^PF-E1-FIX-[A-Z0-9-]+$/u;

type PlainRecord = Record<string, unknown>;

class FormatViolation extends Error {}

function isRecord(value: unknown): value is PlainRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOwn(record: PlainRecord, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function ownKeys(record: PlainRecord): string[] {
  return Object.keys(record);
}

function isWellFormed(text: string): boolean {
  return !/[\uD800-\uDFFF]/u.test(text);
}

function rejected(code: E1ProjectionRejectionCode): ProjectionResult {
  return { kind: 'rejected', fixtureOnly: true, releaseAuthorized: false, code: code };
}

function sha256Bytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function copyBytes(raw: Uint8Array): Uint8Array {
  const copy = new Uint8Array(raw.length);
  copy.set(raw);
  return copy;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function decodeStrictUtf8(bytes: Uint8Array): string | null {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
  if (text.charCodeAt(0) === 0xfeff) return null;
  return text;
}

// Narrow JSON lexeme parser: UTF-16 code-unit depth cap (root = 1), duplicate decoded keys rejected,
// pure decimal index keys rejected, lone surrogates rejected, decimal safe integers only, no -0.
function parseTaskJsonStrict(text: string): PlainRecord | null {
  const length = text.length;
  let pos = 0;

  function fail(): never {
    throw new FormatViolation('invalid task text');
  }

  function skipSpace(): void {
    while (pos < length) {
      const code = text.charCodeAt(pos);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) pos += 1;
      else break;
    }
  }

  function parseString(): string {
    if (text.charAt(pos) !== '"') fail();
    let end = pos + 1;
    for (;;) {
      if (end >= length) fail();
      const code = text.charCodeAt(end);
      if (code === 0x22) break;
      if (code === 0x5c) {
        end += 2;
        continue;
      }
      if (code < 0x20) fail();
      end += 1;
    }
    end += 1;
    const token = text.slice(pos, end);
    let value: unknown;
    try {
      value = JSON.parse(token);
    } catch {
      fail();
    }
    if (typeof value !== 'string') fail();
    if (!isWellFormed(value)) fail();
    pos = end;
    return value;
  }

  function parseNumber(): number {
    const start = pos;
    if (text.charAt(pos) === '-') pos += 1;
    if (pos >= length) fail();
    const first = text.charCodeAt(pos);
    if (first === 0x30) {
      pos += 1;
    } else if (first >= 0x31 && first <= 0x39) {
      pos += 1;
      while (pos < length) {
        const code = text.charCodeAt(pos);
        if (code >= 0x30 && code <= 0x39) pos += 1;
        else break;
      }
    } else {
      fail();
    }
    const token = text.slice(start, pos);
    if (token === '-0') fail();
    const value = Number(token);
    if (!Number.isSafeInteger(value)) fail();
    return value;
  }

  function parseLiteral(word: string, value: boolean | null): boolean | null {
    if (text.slice(pos, pos + word.length) !== word) fail();
    pos += word.length;
    return value;
  }

  function parseValue(depth: number): unknown {
    if (depth > MAX_DEPTH) fail();
    skipSpace();
    if (pos >= length) fail();
    const ch = text.charAt(pos);
    if (ch === '{') return parseObject(depth);
    if (ch === '[') return parseArray(depth);
    if (ch === '"') return parseString();
    if (ch === 't') return parseLiteral('true', true);
    if (ch === 'f') return parseLiteral('false', false);
    if (ch === 'n') return parseLiteral('null', null);
    if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber();
    fail();
  }

  function parseArray(depth: number): unknown[] {
    pos += 1;
    const items: unknown[] = [];
    skipSpace();
    if (text.charAt(pos) === ']') {
      pos += 1;
      return items;
    }
    for (;;) {
      items.push(parseValue(depth + 1));
      skipSpace();
      const ch = text.charAt(pos);
      if (ch === ',') {
        pos += 1;
        continue;
      }
      if (ch === ']') {
        pos += 1;
        return items;
      }
      fail();
    }
  }

  function parseObject(depth: number): PlainRecord {
    pos += 1;
    const record: PlainRecord = Object.create(null) as PlainRecord;
    const seen = new Set<string>();
    skipSpace();
    if (text.charAt(pos) === '}') {
      pos += 1;
      return record;
    }
    for (;;) {
      skipSpace();
      if (text.charAt(pos) !== '"') fail();
      const key = parseString();
      if (seen.has(key)) fail();
      if (INDEX_KEY.test(key)) fail();
      seen.add(key);
      skipSpace();
      if (text.charAt(pos) !== ':') fail();
      pos += 1;
      const value = parseValue(depth + 1);
      Object.defineProperty(record, key, { value: value, enumerable: true, writable: true, configurable: true });
      skipSpace();
      const ch = text.charAt(pos);
      if (ch === ',') {
        pos += 1;
        continue;
      }
      if (ch === '}') {
        pos += 1;
        return record;
      }
      fail();
    }
  }

  try {
    const value = parseValue(1);
    skipSpace();
    if (pos !== length) fail();
    if (!isRecord(value)) fail();
    return value;
  } catch {
    return null;
  }
}

type ParsedBook = {
  readonly id: string;
  readonly planText: string;
  readonly outputRef: string;
  readonly declared: string;
};

// Book grammar: first block is exactly five known lines (opening separator, task, plan_version,
// output_ref, content_sha256, closing separator) followed by LF; the rest is verbatim body text.
function parseBookStrict(text: string): ParsedBook | null {
  if (text.includes('\r') || text.includes('\0')) return null;
  if (!text.startsWith('---\n')) return null;
  const lines = text.split('\n');
  if (lines.length < 7) return null;
  if (lines[0] !== '---' || lines[5] !== '---') return null;
  const taskMatch = /^task: (\S+)$/u.exec(lines[1]);
  const planMatch = /^plan_version: (0|[1-9][0-9]*)$/u.exec(lines[2]);
  const refMatch = /^output_ref: (fixture\/[^/\s]+\/v(0|[1-9][0-9]*))$/u.exec(lines[3]);
  const digestMatch = /^content_sha256: ([a-f0-9]{64})$/u.exec(lines[4]);
  if (taskMatch === null || planMatch === null || refMatch === null || digestMatch === null) return null;
  return {
    id: taskMatch[1],
    planText: planMatch[1],
    outputRef: refMatch[1],
    declared: digestMatch[1],
  };
}

// Canonical projection: UTF-16 code-unit key order, arrays preserved, JSON.stringify escaping,
// no whitespace or Unicode normalization; depth starts at the root (1) and caps at 16.
function canonicalize(value: unknown, depth: number): string {
  if (depth > MAX_DEPTH) throw new FormatViolation('depth limit');
  if (value === null) return 'null';
  const kind = typeof value;
  if (kind === 'boolean') return value === true ? 'true' : 'false';
  if (kind === 'number') {
    if (!Number.isSafeInteger(value) || Object.is(value, -0)) throw new FormatViolation('number');
    return String(value);
  }
  if (kind === 'string') {
    const text = value as string;
    if (!isWellFormed(text)) throw new FormatViolation('string');
    return JSON.stringify(text);
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const item of value) parts.push(canonicalize(item, depth + 1));
    return '[' + parts.join(',') + ']';
  }
  if (isRecord(value)) {
    const parts: string[] = [];
    for (const key of Object.keys(value).sort()) {
      parts.push(JSON.stringify(key) + ':' + canonicalize(value[key], depth + 1));
    }
    return '{' + parts.join(',') + '}';
  }
  throw new FormatViolation('unsupported value');
}

function defineKey(record: PlainRecord, key: string, value: unknown): void {
  Object.defineProperty(record, key, { value: value, enumerable: true, writable: true, configurable: true });
}

// Pure inspection of the frozen PF-E1-PAIR-1 pair. First failing layer wins; no exceptions escape,
// no payload or path is echoed, no input is mutated, and no external state is read or written.
export function inspectE1Projection(input: E1ProjectionInput): ProjectionResult {
  let layer: E1ProjectionRejectionCode = 'FORMAT';
  try {
    if (!isRecord(input)) return rejected('FORMAT');
    if (input.profile !== PROFILE) return rejected('FORMAT');
    const rawTask = input.task;
    const rawBook = input.book;
    const rawFragment = input.sealFragment;
    if (!(rawTask instanceof Uint8Array) || !(rawBook instanceof Uint8Array) || !(rawFragment instanceof Uint8Array)) {
      return rejected('FORMAT');
    }
    if (
      rawTask.length < 1 || rawTask.length > MAX_INPUT_BYTES ||
      rawBook.length < 1 || rawBook.length > MAX_INPUT_BYTES ||
      rawFragment.length < 1 || rawFragment.length > MAX_INPUT_BYTES
    ) {
      return rejected('FORMAT');
    }
    if (
      rawTask.buffer instanceof SharedArrayBuffer ||
      rawBook.buffer instanceof SharedArrayBuffer ||
      rawFragment.buffer instanceof SharedArrayBuffer
    ) {
      return rejected('FORMAT');
    }
    // Private copies only from here on; the caller's buffers are never read again or mutated.
    const taskBytes = copyBytes(rawTask);
    const bookBytes = copyBytes(rawBook);
    const fragmentBytes = copyBytes(rawFragment);
    const taskText = decodeStrictUtf8(taskBytes);
    const bookText = decodeStrictUtf8(bookBytes);
    const fragmentText = decodeStrictUtf8(fragmentBytes);
    if (taskText === null || bookText === null || fragmentText === null) return rejected('FORMAT');

    const task = parseTaskJsonStrict(taskText);
    if (task === null) return rejected('FORMAT');
    const book = parseBookStrict(bookText);
    if (book === null) return rejected('FORMAT');

    const authoringValue = task.authoring;
    const authoringPresent = hasOwn(task, 'authoring') && isRecord(authoringValue);
    if (authoringPresent) {
      const authoringShape = authoringValue as PlainRecord;
      if (
        !hasOwn(authoringShape, 'content_sha256') ||
        typeof authoringShape.content_sha256 !== 'string' ||
        !HEX64.test(authoringShape.content_sha256)
      ) {
        return rejected('FORMAT');
      }
    }
    const dispatchValue = task.dispatch_contract;
    const dispatchPresent = hasOwn(task, 'dispatch_contract') && isRecord(dispatchValue);
    if (dispatchPresent) {
      const dispatchShape = dispatchValue as PlainRecord;
      if (
        !hasOwn(dispatchShape, 'seal_sha256') ||
        typeof dispatchShape.seal_sha256 !== 'string' ||
        !HEX64.test(dispatchShape.seal_sha256)
      ) {
        return rejected('FORMAT');
      }
    }

    layer = 'IDENTITY';
    if (task.projection_profile !== PROFILE) return rejected('IDENTITY');
    const idValue = task.id;
    if (typeof idValue !== 'string' || idValue.length > 128 || !ID_PATTERN.test(idValue)) return rejected('IDENTITY');
    const id = idValue;
    const planValue = task.plan_version;
    if (typeof planValue !== 'number' || !Number.isSafeInteger(planValue) || planValue <= 0) return rejected('IDENTITY');
    const planVersion = planValue;
    const repoValue = task.repo;
    if (!isRecord(repoValue) || typeof repoValue.head !== 'string' || !HEX40.test(repoValue.head)) {
      return rejected('IDENTITY');
    }
    if (!authoringPresent) return rejected('IDENTITY');
    const authoring = authoringValue as PlainRecord;
    const authoringKeys = ownKeys(authoring).sort();
    if (
      authoringKeys.length !== 3 ||
      authoringKeys[0] !== 'content_sha256' ||
      authoringKeys[1] !== 'output_ref' ||
      authoringKeys[2] !== 'seat'
    ) {
      return rejected('IDENTITY');
    }
    let parsedAuthoring: ReturnType<typeof validateAuthoring>;
    try {
      parsedAuthoring = validateAuthoring(authoring, { id: id, planVersion: planVersion, requireDeclaration: true });
    } catch {
      return rejected('IDENTITY');
    }
    if (parsedAuthoring === undefined) return rejected('IDENTITY');
    const expectedRef = 'fixture/' + id + '/v' + String(planVersion);
    if (parsedAuthoring.seat !== 'Astra' || parsedAuthoring.outputRef !== expectedRef) return rejected('IDENTITY');
    if (!dispatchPresent) return rejected('IDENTITY');
    const dispatch = dispatchValue as PlainRecord;
    if (dispatch.schema_version !== 1 || dispatch.plan_version !== planVersion || dispatch.seal_path !== 'fixture.seal') {
      return rejected('IDENTITY');
    }
    if (book.id !== id || book.planText !== String(planVersion) || book.outputRef !== expectedRef) {
      return rejected('IDENTITY');
    }

    layer = 'AUTHOR';
    let authorDeclaration: string;
    try {
      authorDeclaration = canonicalAuthoringTaskBookDigest(taskText, bookText);
    } catch {
      return rejected('FORMAT');
    }
    if (authorDeclaration !== authoring.content_sha256 || authorDeclaration !== book.declared) {
      return rejected('AUTHOR');
    }
    const authorSha256 = authorDeclaration;

    layer = 'ASSET';
    // Q: full task projection with ONLY dispatch_contract.seal_sha256 removed (authoring digest kept).
    const q: PlainRecord = Object.create(null) as PlainRecord;
    for (const key of ownKeys(task)) {
      if (key === 'dispatch_contract') {
        const dcProjection: PlainRecord = Object.create(null) as PlainRecord;
        for (const dkey of ownKeys(dispatch)) {
          if (dkey === 'seal_sha256') continue;
          defineKey(dcProjection, dkey, dispatch[dkey]);
        }
        defineKey(q, key, dcProjection);
      } else {
        defineKey(q, key, task[key]);
      }
    }
    let taskProjectionSha256: string;
    let expectedFragment: string;
    try {
      taskProjectionSha256 = sha256Text(canonicalize(q, 1));
      expectedFragment = canonicalize({
        assets: [{ path: 'docs/engineering/tasks/' + id + '.task.json', role: 'task_package', sha256: taskProjectionSha256 }],
        fixture_only: true,
        plan_version: planVersion,
        schema_version: 1,
        task_id: id,
      }, 1);
    } catch {
      return rejected('FORMAT');
    }
    if (!bytesEqual(new TextEncoder().encode(expectedFragment), fragmentBytes)) return rejected('ASSET');

    layer = 'POINTER';
    const sealRaw = sha256Bytes(fragmentBytes);
    if (sealRaw !== dispatch.seal_sha256) return rejected('POINTER');

    layer = 'PIN';
    const pinsValue: unknown = input.pins;
    if (!isRecord(pinsValue)) return rejected('PIN');
    const taskRaw = pinsValue.taskRaw;
    const bookRaw = pinsValue.bookRaw;
    const declaredSealRaw = pinsValue.sealRaw;
    const taskDigest = sha256Bytes(taskBytes);
    const bookDigest = sha256Bytes(bookBytes);
    if (typeof taskRaw !== 'string' || !HEX64.test(taskRaw) || taskRaw !== taskDigest) return rejected('PIN');
    if (typeof bookRaw !== 'string' || !HEX64.test(bookRaw) || bookRaw !== bookDigest) return rejected('PIN');
    if (typeof declaredSealRaw !== 'string' || !HEX64.test(declaredSealRaw) || declaredSealRaw !== sealRaw) {
      return rejected('PIN');
    }
    return {
      kind: 'consistent',
      fixtureOnly: true,
      releaseAuthorized: false,
      authorSha256: authorSha256,
      taskProjectionSha256: taskProjectionSha256,
      sealRaw: sealRaw,
      taskRaw: taskDigest,
      bookRaw: bookDigest,
    };
  } catch {
    return rejected(layer);
  }
}
