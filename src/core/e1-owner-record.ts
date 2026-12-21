/**
 * PF-E1-OWNER-RECORD-01: pure-memory, isolation-only v1 evaluator for synthetic
 * owner append-only decision records. All outcomes fix fixtureOnly=true and
 * releaseAuthorized=false; no filesystem, environment, clock, or entry wiring.
 */
import { createHash } from 'node:crypto';
import { types } from 'node:util';

export type E1OwnerOperation = 'brief' | 'dispatch' | 'run' | 'managed';

export interface E1OwnerOriginals {
  readonly packageSha256: string;
  readonly bookSha256: string;
}

export interface E1OwnerIssueEvent {
  readonly seq: number;
  readonly kind: 'issue';
  readonly prevSha256: null;
  readonly recordedMs: number;
  readonly actor: 'owner';
  readonly ownerId: string;
  readonly authorityRef: string;
  readonly projectId: string;
  readonly taskId: string;
  readonly planVersion: number;
  readonly workSha256: string;
  readonly originals: E1OwnerOriginals;
  readonly operation: E1OwnerOperation;
  readonly scope: string;
  readonly validFromMs: number;
  readonly expiresMs: number;
}

export interface E1OwnerChangeEvent {
  readonly seq: number;
  readonly kind: 'change';
  readonly prevSha256: string;
  readonly recordedMs: number;
  readonly actor: 'owner';
  readonly ownerId: string;
  readonly authorityRef: string;
  readonly projectId: string;
  readonly taskId: string;
  readonly planVersion: number;
  readonly workSha256: string;
  readonly originals: E1OwnerOriginals;
  readonly operation: E1OwnerOperation;
  readonly scope: string;
  readonly validFromMs: number;
  readonly expiresMs: number;
}

export interface E1OwnerRevokeEvent {
  readonly seq: number;
  readonly kind: 'revoke';
  readonly prevSha256: string;
  readonly recordedMs: number;
  readonly actor: 'owner';
  readonly ownerId: string;
  readonly authorityRef: string;
  readonly projectId: string;
  readonly taskId: string;
  readonly planVersion: number;
  readonly workSha256: string;
  readonly originals: E1OwnerOriginals;
  readonly operation: E1OwnerOperation;
  readonly scope: string;
}

export type E1OwnerEvent = E1OwnerIssueEvent | E1OwnerChangeEvent | E1OwnerRevokeEvent;

export interface E1OwnerRecordDocument {
  readonly version: 1;
  readonly events: readonly E1OwnerEvent[];
}

export interface E1OwnerRecordRequest {
  readonly version: 1;
  readonly projectId: string;
  readonly taskId: string;
  readonly planVersion: number;
  readonly workSha256: string;
  readonly originals: E1OwnerOriginals;
  readonly decisionSeq: number;
  readonly operation: E1OwnerOperation;
  readonly scope: string;
  readonly sinceMs: number;
}

export interface E1OwnerRecordAnchor {
  readonly version: 1;
  readonly ownerId: string;
  readonly authorityRef: string;
  readonly asOfMs: number;
  readonly lastSeq: number;
  readonly snapshotSha256: string;
}

export type E1OwnerRecordOutcome = 'fixture-match' | 'invalid' | 'unknown';

export type E1OwnerRecordUnknownReason =
  | 'TIME_UNKNOWN'
  | 'ANCHOR_UNKNOWN'
  | 'SNAPSHOT_UNREADABLE'
  | 'STALE_ANCHOR'
  | 'FUTURE_EVENT'
  | 'UNREADABLE';

export type E1OwnerRecordInvalidReason =
  | 'LIMIT'
  | 'ENCODING'
  | 'VERSION'
  | 'FORMAT'
  | 'AUTHORITY'
  | 'CHAIN'
  | 'INTERVAL'
  | 'REVOKED'
  | 'OBJECT'
  | 'ORIGINALS'
  | 'SUPERSEDED'
  | 'OPERATION'
  | 'SCOPE'
  | 'WINDOW'
  | 'NOT_YET'
  | 'EXPIRED'
  | 'CROSSED';

export type E1OwnerRecordReason =
  | E1OwnerRecordUnknownReason
  | E1OwnerRecordInvalidReason
  | 'MATCH';

export type E1OwnerRecordResult =
  | {
      readonly outcome: 'fixture-match';
      readonly reason: 'MATCH';
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
    }
  | {
      readonly outcome: 'invalid';
      readonly reason: E1OwnerRecordInvalidReason;
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
    }
  | {
      readonly outcome: 'unknown';
      readonly reason: E1OwnerRecordUnknownReason;
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
    };

type Row3Reason = 'LIMIT' | 'ENCODING' | 'VERSION' | 'FORMAT';
type JsonRecord = Record<string, unknown>;

type Row3ScanMode = 'snapshot' | 'request';
type Row3ScanRole = 'root' | 'event' | 'events' | 'other';
type Row3ScanObjectRole = 'root' | 'event' | 'other';

type Row3ScannedValue =
  | { readonly kind: 'object' }
  | { readonly kind: 'array'; readonly count: number }
  | { readonly kind: 'string' }
  | { readonly kind: 'literal' }
  | { readonly kind: 'number'; readonly integer: boolean; readonly value: number };

interface Row3ScannedKey {
  readonly decoded: string;
  readonly canonical: boolean;
}

interface ParsedEventInternal {
  readonly seq: number;
  readonly kind: 'issue' | 'change' | 'revoke';
  readonly prevSha256: string | null;
  readonly recordedMs: number;
  readonly actor: string;
  readonly ownerId: string;
  readonly authorityRef: string;
  readonly projectId: string;
  readonly taskId: string;
  readonly planVersion: number;
  readonly workSha256: string;
  readonly originals: E1OwnerOriginals;
  readonly operation: E1OwnerOperation;
  readonly scope: string;
  readonly validFromMs?: number;
  readonly expiresMs?: number;
  readonly canonicalJson: string;
}

const MAX_SNAPSHOT_BYTES = 262144;
const MAX_REQUEST_BYTES = 4096;
const MAX_ANCHOR_BYTES = 1024;
const MAX_EVENTS = 128;
const MAX_CONTAINER_DEPTH = 4;

const TASK_ID_RE = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$/;
const LOWER_ID_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const SHA256_RE = /^[a-f0-9]{64}$/;

const DOC_KEYS = ['version', 'events'] as const;
const ORIGINALS_KEYS = ['packageSha256', 'bookSha256'] as const;
const REQUEST_KEYS = [
  'version',
  'projectId',
  'taskId',
  'planVersion',
  'workSha256',
  'originals',
  'decisionSeq',
  'operation',
  'scope',
  'sinceMs',
] as const;
const ANCHOR_KEYS = [
  'version',
  'ownerId',
  'authorityRef',
  'asOfMs',
  'lastSeq',
  'snapshotSha256',
] as const;
const EVENT_COMMON_KEYS = [
  'seq',
  'kind',
  'prevSha256',
  'recordedMs',
  'actor',
  'ownerId',
  'authorityRef',
  'projectId',
  'taskId',
  'planVersion',
  'workSha256',
  'originals',
  'operation',
  'scope',
] as const;
const EVENT_INTERVAL_KEYS = [
  ...EVENT_COMMON_KEYS,
  'validFromMs',
  'expiresMs',
] as const;

const ROW3_RANK: Readonly<Record<Row3Reason, number>> = {
  LIMIT: 0,
  ENCODING: 1,
  VERSION: 2,
  FORMAT: 3,
};

type IntrinsicGetter = (this: unknown) => unknown;

const typedArrayPrototype: object = Object.getPrototypeOf(Uint8Array.prototype) as object;
const typedArrayBufferGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'buffer')!.get as IntrinsicGetter;
const typedArrayByteOffsetGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'byteOffset')!.get as IntrinsicGetter;
const typedArrayByteLengthGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'byteLength')!.get as IntrinsicGetter;
const arrayBufferByteLengthGetter = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength')!.get as IntrinsicGetter;
const arrayBufferDetachedGetter = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'detached')?.get as
  | IntrinsicGetter
  | undefined;
const arrayBufferResizableGetter = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'resizable')?.get as
  | IntrinsicGetter
  | undefined;

function failUnknown(reason: E1OwnerRecordUnknownReason): E1OwnerRecordResult {
  return { outcome: 'unknown', reason, fixtureOnly: true, releaseAuthorized: false };
}

function failInvalid(reason: E1OwnerRecordInvalidReason): E1OwnerRecordResult {
  return { outcome: 'invalid', reason, fixtureOnly: true, releaseAuthorized: false };
}

function succeedMatch(): E1OwnerRecordResult {
  return { outcome: 'fixture-match', reason: 'MATCH', fixtureOnly: true, releaseAuthorized: false };
}

function pickHigherRow3(a: Row3Reason | null, b: Row3Reason | null): Row3Reason | null {
  if (a === null) return b;
  if (b === null) return a;
  return ROW3_RANK[a] <= ROW3_RANK[b] ? a : b;
}

function isValidSafeNonNegInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    !Object.is(value, -0)
  );
}

function isTaskId(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 64 && TASK_ID_RE.test(value);
}

function isLowerId(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 64 && LOWER_ID_RE.test(value);
}

function isSha256(value: unknown): value is string {
  return typeof value === 'string' && value.length === 64 && SHA256_RE.test(value);
}

function isOperation(value: unknown): value is E1OwnerOperation {
  return value === 'brief' || value === 'dispatch' || value === 'run' || value === 'managed';
}

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactOrderedKeys(record: JsonRecord, expected: readonly string[]): boolean {
  const keys = Object.keys(record);
  if (keys.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (keys[i] !== expected[i]) return false;
  }
  return true;
}

function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < text.length) {
        const next = text.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          bytes += 4;
          i += 1;
          continue;
        }
      }
      bytes += 3;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

function hasNonAsciiOrBomString(text: string): boolean {
  if (text.length > 0 && text.charCodeAt(0) === 0xfeff) return true;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) > 0x7f) return true;
  }
  return false;
}

function decodeAsciiBytes(bytes: Uint8Array): { readonly ok: true; readonly text: string } | { readonly ok: false; readonly reason: 'ENCODING' } {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { ok: false, reason: 'ENCODING' };
  }
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i]! >= 0x80) {
      return { ok: false, reason: 'ENCODING' };
    }
  }
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 4096) {
    const end = Math.min(i + 4096, bytes.length);
    chunks.push(String.fromCharCode(...bytes.subarray(i, end)));
  }
  return { ok: true, text: chunks.join('') };
}

function sha256Bytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function sha256Ascii(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Strict compact ASCII JSON parser:
 * - No unquoted whitespace or control characters outside 0x20..0x7E
 * - Max container depth enforced (root = 1)
 * - No duplicate keys (even via escape aliases) and no escape aliases
 * - Safe non-negative integers only (-0 and non-integers -> FORMAT; <0 or >MAX_SAFE_INTEGER -> LIMIT)
 */
function parseStrictCompactJson(
  text: string,
): { readonly ok: true; readonly root: JsonRecord } | { readonly ok: false; readonly reason: Row3Reason } {
  const len = text.length;
  let pos = 0;

  function parseString(): { readonly ok: true; readonly value: string } | { readonly ok: false; readonly reason: Row3Reason } {
    if (pos >= len || text.charCodeAt(pos) !== 0x22) {
      return { ok: false, reason: 'FORMAT' };
    }
    const start = pos;
    pos += 1;
    let hasEscape = false;
    while (pos < len) {
      const code = text.charCodeAt(pos);
      if (code === 0x22) {
        pos += 1;
        const token = text.slice(start, pos);
        if (!hasEscape) {
          return { ok: true, value: token.slice(1, -1) };
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(token);
        } catch {
          return { ok: false, reason: 'FORMAT' };
        }
        if (typeof parsed !== 'string') return { ok: false, reason: 'FORMAT' };
        for (let i = 0; i < parsed.length; i += 1) {
          const c = parsed.charCodeAt(i);
          if (c < 0x20 || c >= 0x7f) return { ok: false, reason: 'FORMAT' };
        }
        if (JSON.stringify(parsed) !== token) {
          return { ok: false, reason: 'FORMAT' };
        }
        return { ok: true, value: parsed };
      }
      if (code === 0x5c) {
        hasEscape = true;
        pos += 2;
        continue;
      }
      if (code < 0x20 || code >= 0x7f) {
        return { ok: false, reason: 'FORMAT' };
      }
      pos += 1;
    }
    return { ok: false, reason: 'FORMAT' };
  }

  function parseNumber(): { readonly ok: true; readonly value: number } | { readonly ok: false; readonly reason: Row3Reason } {
    const start = pos;
    let negative = false;
    if (text.charCodeAt(pos) === 0x2d) {
      negative = true;
      pos += 1;
    }
    if (pos >= len) return { ok: false, reason: 'FORMAT' };
    const first = text.charCodeAt(pos);
    if (first === 0x30) {
      pos += 1;
      if (pos < len) {
        const next = text.charCodeAt(pos);
        if (next >= 0x30 && next <= 0x39) {
          return { ok: false, reason: 'FORMAT' };
        }
      }
    } else if (first >= 0x31 && first <= 0x39) {
      pos += 1;
      while (pos < len) {
        const c = text.charCodeAt(pos);
        if (c >= 0x30 && c <= 0x39) pos += 1;
        else break;
      }
    } else {
      return { ok: false, reason: 'FORMAT' };
    }
    if (pos < len) {
      const next = text.charCodeAt(pos);
      if (next === 0x2e || next === 0x65 || next === 0x45) {
        return { ok: false, reason: 'FORMAT' };
      }
    }
    const token = text.slice(start, pos);
    if (token === '-0') return { ok: false, reason: 'FORMAT' };
    if (negative) return { ok: false, reason: 'LIMIT' };
    const value = Number(token);
    if (!Number.isSafeInteger(value)) return { ok: false, reason: 'LIMIT' };
    return { ok: true, value };
  }

  function parseLiteral(word: string, value: boolean | null): { readonly ok: true; readonly value: boolean | null } | { readonly ok: false; readonly reason: Row3Reason } {
    if (text.slice(pos, pos + word.length) !== word) {
      return { ok: false, reason: 'FORMAT' };
    }
    pos += word.length;
    return { ok: true, value };
  }

  function parseValue(depth: number): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly reason: Row3Reason } {
    if (pos >= len) return { ok: false, reason: 'FORMAT' };
    const code = text.charCodeAt(pos);
    if (code === 0x7b) {
      const nextDepth = depth + 1;
      if (nextDepth > MAX_CONTAINER_DEPTH) return { ok: false, reason: 'LIMIT' };
      pos += 1;
      const obj = Object.create(null) as JsonRecord;
      if (pos < len && text.charCodeAt(pos) === 0x7d) {
        pos += 1;
        return { ok: true, value: obj };
      }
      for (;;) {
        const keyRes = parseString();
        if (!keyRes.ok) return keyRes;
        if (Object.hasOwn(obj, keyRes.value)) {
          return { ok: false, reason: 'FORMAT' };
        }
        if (pos >= len || text.charCodeAt(pos) !== 0x3a) {
          return { ok: false, reason: 'FORMAT' };
        }
        pos += 1;
        const valRes = parseValue(nextDepth);
        if (!valRes.ok) return valRes;
        Object.defineProperty(obj, keyRes.value, {
          value: valRes.value,
          enumerable: true,
          writable: true,
          configurable: true,
        });
        if (pos >= len) return { ok: false, reason: 'FORMAT' };
        const sep = text.charCodeAt(pos);
        if (sep === 0x2c) {
          pos += 1;
          continue;
        }
        if (sep === 0x7d) {
          pos += 1;
          return { ok: true, value: obj };
        }
        return { ok: false, reason: 'FORMAT' };
      }
    }
    if (code === 0x5b) {
      const nextDepth = depth + 1;
      if (nextDepth > MAX_CONTAINER_DEPTH) return { ok: false, reason: 'LIMIT' };
      pos += 1;
      const arr: unknown[] = [];
      if (pos < len && text.charCodeAt(pos) === 0x5d) {
        pos += 1;
        return { ok: true, value: arr };
      }
      for (;;) {
        const valRes = parseValue(nextDepth);
        if (!valRes.ok) return valRes;
        arr.push(valRes.value);
        if (pos >= len) return { ok: false, reason: 'FORMAT' };
        const sep = text.charCodeAt(pos);
        if (sep === 0x2c) {
          pos += 1;
          continue;
        }
        if (sep === 0x5d) {
          pos += 1;
          return { ok: true, value: arr };
        }
        return { ok: false, reason: 'FORMAT' };
      }
    }
    if (code === 0x22) return parseString();
    if (code === 0x74) return parseLiteral('true', true);
    if (code === 0x66) return parseLiteral('false', false);
    if (code === 0x6e) return parseLiteral('null', null);
    if (code === 0x2d || (code >= 0x30 && code <= 0x39)) return parseNumber();
    return { ok: false, reason: 'FORMAT' };
  }

  const res = parseValue(0);
  if (!res.ok) return res;
  if (pos !== len) return { ok: false, reason: 'FORMAT' };
  if (!isJsonRecord(res.value)) return { ok: false, reason: 'FORMAT' };
  return { ok: true, root: res.value };
}

function encodeOriginals(o: E1OwnerOriginals): string {
  return `{"packageSha256":${JSON.stringify(o.packageSha256)},"bookSha256":${JSON.stringify(o.bookSha256)}}`;
}

function encodeParsedEvent(ev: {
  readonly seq: number;
  readonly kind: 'issue' | 'change' | 'revoke';
  readonly prevSha256: string | null;
  readonly recordedMs: number;
  readonly actor: string;
  readonly ownerId: string;
  readonly authorityRef: string;
  readonly projectId: string;
  readonly taskId: string;
  readonly planVersion: number;
  readonly workSha256: string;
  readonly originals: E1OwnerOriginals;
  readonly operation: E1OwnerOperation;
  readonly scope: string;
  readonly validFromMs?: number;
  readonly expiresMs?: number;
}): string {
  const head =
    `{"seq":${ev.seq}` +
    `,"kind":${JSON.stringify(ev.kind)}` +
    `,"prevSha256":${ev.prevSha256 === null ? 'null' : JSON.stringify(ev.prevSha256)}` +
    `,"recordedMs":${ev.recordedMs}` +
    `,"actor":${JSON.stringify(ev.actor)}` +
    `,"ownerId":${JSON.stringify(ev.ownerId)}` +
    `,"authorityRef":${JSON.stringify(ev.authorityRef)}` +
    `,"projectId":${JSON.stringify(ev.projectId)}` +
    `,"taskId":${JSON.stringify(ev.taskId)}` +
    `,"planVersion":${ev.planVersion}` +
    `,"workSha256":${JSON.stringify(ev.workSha256)}` +
    `,"originals":${encodeOriginals(ev.originals)}` +
    `,"operation":${JSON.stringify(ev.operation)}` +
    `,"scope":${JSON.stringify(ev.scope)}`;
  if (ev.kind === 'revoke') {
    return `${head}}`;
  }
  return `${head},"validFromMs":${ev.validFromMs},"expiresMs":${ev.expiresMs}}`;
}

function encodeRequestCanonical(req: E1OwnerRecordRequest): string {
  return (
    `{"version":${req.version}` +
    `,"projectId":${JSON.stringify(req.projectId)}` +
    `,"taskId":${JSON.stringify(req.taskId)}` +
    `,"planVersion":${req.planVersion}` +
    `,"workSha256":${JSON.stringify(req.workSha256)}` +
    `,"originals":${encodeOriginals(req.originals)}` +
    `,"decisionSeq":${req.decisionSeq}` +
    `,"operation":${JSON.stringify(req.operation)}` +
    `,"scope":${JSON.stringify(req.scope)}` +
    `,"sinceMs":${req.sinceMs}}`
  );
}

function encodeAnchorCanonical(anchor: E1OwnerRecordAnchor): string {
  return (
    `{"version":${anchor.version}` +
    `,"ownerId":${JSON.stringify(anchor.ownerId)}` +
    `,"authorityRef":${JSON.stringify(anchor.authorityRef)}` +
    `,"asOfMs":${anchor.asOfMs}` +
    `,"lastSeq":${anchor.lastSeq}` +
    `,"snapshotSha256":${JSON.stringify(anchor.snapshotSha256)}}`
  );
}

function parseOriginals(raw: unknown): E1OwnerOriginals | null {
  if (!isJsonRecord(raw)) return null;
  if (!hasExactOrderedKeys(raw, ORIGINALS_KEYS)) return null;
  const packageSha256 = raw.packageSha256;
  const bookSha256 = raw.bookSha256;
  if (!isSha256(packageSha256) || !isSha256(bookSha256)) return null;
  return { packageSha256, bookSha256 };
}

function parseAnchor(anchorJson: unknown): E1OwnerRecordAnchor | null {
  if (typeof anchorJson !== 'string') return null;
  const byteLen = utf8ByteLength(anchorJson);
  if (byteLen < 1 || byteLen > MAX_ANCHOR_BYTES) return null;
  if (hasNonAsciiOrBomString(anchorJson)) return null;
  const parsed = parseStrictCompactJson(anchorJson);
  if (!parsed.ok) return null;
  const root = parsed.root;
  if (!hasExactOrderedKeys(root, ANCHOR_KEYS)) return null;
  if (root.version !== 1) return null;
  const { ownerId, authorityRef, asOfMs, lastSeq, snapshotSha256 } = root;
  if (!isLowerId(ownerId) || !isLowerId(authorityRef)) return null;
  if (!isValidSafeNonNegInt(asOfMs)) return null;
  if (!isValidSafeNonNegInt(lastSeq) || lastSeq < 1 || lastSeq > MAX_EVENTS) return null;
  if (!isSha256(snapshotSha256)) return null;
  const anchor: E1OwnerRecordAnchor = {
    version: 1,
    ownerId,
    authorityRef,
    asOfMs,
    lastSeq,
    snapshotSha256,
  };
  if (encodeAnchorCanonical(anchor) !== anchorJson) return null;
  return anchor;
}

function captureSnapshot(
  snapshot: unknown,
):
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly outcome: 'unknown'; readonly reason: 'SNAPSHOT_UNREADABLE' }
  | { readonly ok: false; readonly outcome: 'invalid'; readonly reason: 'LIMIT' } {
  try {
    if (typeof snapshot !== 'object' || snapshot === null) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (types.isProxy(snapshot)) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (!types.isUint8Array(snapshot)) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (Object.getPrototypeOf(snapshot) !== Uint8Array.prototype) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    const buffer = typedArrayBufferGetter.call(snapshot);
    if (typeof buffer !== 'object' || buffer === null || types.isProxy(buffer)) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (!types.isArrayBuffer(buffer) || types.isSharedArrayBuffer(buffer)) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (Object.getPrototypeOf(buffer) !== ArrayBuffer.prototype) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (arrayBufferDetachedGetter !== undefined && arrayBufferDetachedGetter.call(buffer) === true) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (arrayBufferResizableGetter !== undefined && arrayBufferResizableGetter.call(buffer) === true) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    const byteOffset = typedArrayByteOffsetGetter.call(snapshot);
    const byteLength = typedArrayByteLengthGetter.call(snapshot);
    const bufferLength = arrayBufferByteLengthGetter.call(buffer);
    if (
      typeof byteOffset !== 'number' ||
      !Number.isSafeInteger(byteOffset) ||
      byteOffset < 0 ||
      typeof byteLength !== 'number' ||
      !Number.isSafeInteger(byteLength) ||
      byteLength < 0 ||
      typeof bufferLength !== 'number' ||
      !Number.isSafeInteger(bufferLength) ||
      byteOffset > bufferLength ||
      byteLength > bufferLength - byteOffset
    ) {
      return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
    }
    if (byteLength < 1 || byteLength > MAX_SNAPSHOT_BYTES) {
      return { ok: false, outcome: 'invalid', reason: 'LIMIT' };
    }
    const view = new Uint8Array(buffer as ArrayBuffer, byteOffset, byteLength);
    const copy = new Uint8Array(byteLength);
    copy.set(view);
    return { ok: true, bytes: copy };
  } catch {
    return { ok: false, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' };
  }
}

function parseSnapshotRow3Strict(
  bytes: Uint8Array,
): { readonly ok: true; readonly events: readonly ParsedEventInternal[] } | { readonly ok: false; readonly reason: Row3Reason } {
  const decoded = decodeAsciiBytes(bytes);
  if (!decoded.ok) return decoded;
  const text = decoded.text;
  const parsed = parseStrictCompactJson(text);
  if (!parsed.ok) return parsed;
  const root = parsed.root;

  if (!Object.hasOwn(root, 'version') || typeof root.version !== 'number') {
    return { ok: false, reason: 'FORMAT' };
  }
  if (root.version !== 1) {
    return { ok: false, reason: 'VERSION' };
  }
  if (Object.hasOwn(root, 'events') && Array.isArray(root.events)) {
    if (root.events.length < 1 || root.events.length > MAX_EVENTS) {
      return { ok: false, reason: 'LIMIT' };
    }
  }
  if (!hasExactOrderedKeys(root, DOC_KEYS) || !Array.isArray(root.events)) {
    return { ok: false, reason: 'FORMAT' };
  }

  let row3Err: Row3Reason | null = null;
  const events: ParsedEventInternal[] = [];
  const encodedEvents: string[] = [];

  for (const item of root.events) {
    if (!isJsonRecord(item)) {
      row3Err = pickHigherRow3(row3Err, 'FORMAT');
      continue;
    }
    if (Object.hasOwn(item, 'seq') && typeof item.seq === 'number') {
      if (item.seq < 1 || item.seq > MAX_EVENTS) {
        row3Err = pickHigherRow3(row3Err, 'LIMIT');
        continue;
      }
    }
    if (Object.hasOwn(item, 'planVersion') && typeof item.planVersion === 'number') {
      if (item.planVersion < 1) {
        row3Err = pickHigherRow3(row3Err, 'LIMIT');
        continue;
      }
    }
    const kind = item.kind;
    if (kind !== 'issue' && kind !== 'change' && kind !== 'revoke') {
      row3Err = pickHigherRow3(row3Err, 'FORMAT');
      continue;
    }
    const expectedKeys = kind === 'revoke' ? EVENT_COMMON_KEYS : EVENT_INTERVAL_KEYS;
    if (!hasExactOrderedKeys(item, expectedKeys)) {
      row3Err = pickHigherRow3(row3Err, 'FORMAT');
      continue;
    }
    const {
      seq,
      prevSha256,
      recordedMs,
      actor,
      ownerId,
      authorityRef,
      projectId,
      taskId,
      planVersion,
      workSha256,
      originals: rawOriginals,
      operation,
      scope,
    } = item;
    if (
      !isValidSafeNonNegInt(seq) ||
      seq < 1 ||
      seq > MAX_EVENTS ||
      !(prevSha256 === null || isSha256(prevSha256)) ||
      !isValidSafeNonNegInt(recordedMs) ||
      typeof actor !== 'string' ||
      !isLowerId(ownerId) ||
      !isLowerId(authorityRef) ||
      !isLowerId(projectId) ||
      !isTaskId(taskId) ||
      !isValidSafeNonNegInt(planVersion) ||
      planVersion < 1 ||
      !isSha256(workSha256) ||
      !isOperation(operation) ||
      !isLowerId(scope)
    ) {
      row3Err = pickHigherRow3(row3Err, 'FORMAT');
      continue;
    }
    const originals = parseOriginals(rawOriginals);
    if (originals === null) {
      row3Err = pickHigherRow3(row3Err, 'FORMAT');
      continue;
    }
    let validFromMs: number | undefined;
    let expiresMs: number | undefined;
    if (kind !== 'revoke') {
      if (!isValidSafeNonNegInt(item.validFromMs) || !isValidSafeNonNegInt(item.expiresMs)) {
        row3Err = pickHigherRow3(row3Err, 'FORMAT');
        continue;
      }
      validFromMs = item.validFromMs;
      expiresMs = item.expiresMs;
    }
    const baseEv: Omit<ParsedEventInternal, 'canonicalJson'> = {
      seq,
      kind,
      prevSha256,
      recordedMs,
      actor,
      ownerId,
      authorityRef,
      projectId,
      taskId,
      planVersion,
      workSha256,
      originals,
      operation,
      scope,
      ...(kind === 'revoke' ? {} : { validFromMs, expiresMs }),
    };
    const canonicalJson = encodeParsedEvent(baseEv);
    encodedEvents.push(canonicalJson);
    events.push({ ...baseEv, canonicalJson });
  }

  if (row3Err !== null) return { ok: false, reason: row3Err };
  const rebuilt = `{"version":1,"events":[${encodedEvents.join(',')}]}`;
  if (rebuilt !== text) return { ok: false, reason: 'FORMAT' };
  return { ok: true, events };
}

function parseRequestRow3Strict(
  requestJson: string,
): { readonly ok: true; readonly request: E1OwnerRecordRequest } | { readonly ok: false; readonly reason: Row3Reason } {
  if (hasNonAsciiOrBomString(requestJson)) return { ok: false, reason: 'ENCODING' };
  const parsed = parseStrictCompactJson(requestJson);
  if (!parsed.ok) return parsed;
  const root = parsed.root;

  if (!Object.hasOwn(root, 'version') || typeof root.version !== 'number') {
    return { ok: false, reason: 'FORMAT' };
  }
  if (root.version !== 1) {
    return { ok: false, reason: 'VERSION' };
  }
  if (Object.hasOwn(root, 'decisionSeq') && typeof root.decisionSeq === 'number') {
    if (root.decisionSeq < 1 || root.decisionSeq > MAX_EVENTS) {
      return { ok: false, reason: 'LIMIT' };
    }
  }
  if (Object.hasOwn(root, 'planVersion') && typeof root.planVersion === 'number') {
    if (root.planVersion < 1) {
      return { ok: false, reason: 'LIMIT' };
    }
  }
  if (!hasExactOrderedKeys(root, REQUEST_KEYS)) {
    return { ok: false, reason: 'FORMAT' };
  }

  const {
    projectId,
    taskId,
    planVersion,
    workSha256,
    originals: rawOriginals,
    decisionSeq,
    operation,
    scope,
    sinceMs,
  } = root;
  const originals = parseOriginals(rawOriginals);
  if (
    !isLowerId(projectId) ||
    !isTaskId(taskId) ||
    !isValidSafeNonNegInt(planVersion) ||
    planVersion < 1 ||
    !isSha256(workSha256) ||
    originals === null ||
    !isValidSafeNonNegInt(decisionSeq) ||
    decisionSeq < 1 ||
    decisionSeq > MAX_EVENTS ||
    !isOperation(operation) ||
    !isLowerId(scope) ||
    !isValidSafeNonNegInt(sinceMs)
  ) {
    return { ok: false, reason: 'FORMAT' };
  }

  const req: E1OwnerRecordRequest = {
    version: 1,
    projectId,
    taskId,
    planVersion,
    workSha256,
    originals,
    decisionSeq,
    operation,
    scope,
    sinceMs,
  };
  if (encodeRequestCanonical(req) !== requestJson) {
    return { ok: false, reason: 'FORMAT' };
  }
  return { ok: true, request: req };
}

function parseSnapshotRow3(
  bytes: Uint8Array,
): { readonly ok: true; readonly events: readonly ParsedEventInternal[] } | { readonly ok: false; readonly reason: Row3Reason } {
  const strict = parseSnapshotRow3Strict(bytes);
  return strict.ok ? strict : { ok: false, reason: scanRow3Diagnostic(bytes, 'snapshot', strict.reason) };
}

function parseRequestRow3(
  requestJson: unknown,
): { readonly ok: true; readonly request: E1OwnerRecordRequest } | { readonly ok: false; readonly reason: Row3Reason } {
  if (typeof requestJson !== 'string') return { ok: false, reason: 'FORMAT' };
  if (requestJson.length === 0 || requestJson.length > MAX_REQUEST_BYTES || utf8ByteLength(requestJson) > MAX_REQUEST_BYTES) {
    return { ok: false, reason: 'LIMIT' };
  }
  const strict = parseRequestRow3Strict(requestJson);
  return strict.ok ? strict : { ok: false, reason: scanRow3Diagnostic(requestJson, 'request', strict.reason) };
}

/**
 * Diagnose rejected, length-bounded Row 3 inputs. The strict parser can return
 * LIMIT before checking a number's delimiter, so confirm it from the input.
 * Only the strict parser supplies values to the accepting path.
 */
function scanRow3Diagnostic(
  input: Uint8Array | string,
  mode: Row3ScanMode,
  strictReason: Row3Reason,
): Row3Reason {
  const total = input.length;
  const isText = typeof input === 'string';
  const at = (index: number): number =>
    isText ? (input as string).charCodeAt(index) : (input as Uint8Array)[index]!;
  let pos = 0;
  let limit = false;
  let versionOccurrences = 0;
  let versionCandidate = false;

  if (isText) {
    if (total > 0 && at(0) === 0xfeff) pos = 1;
  } else if (total >= 3 && at(0) === 0xef && at(1) === 0xbb && at(2) === 0xbf) {
    pos = 3;
  }

  function skipWhitespace(): void {
    while (pos < total) {
      const code = at(pos);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) pos += 1;
      else break;
    }
  }

  function tokenBoundary(code: number): boolean {
    return (
      code === 0x20 ||
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      code === 0x2c ||
      code === 0x7d ||
      code === 0x5d
    );
  }

  function scanString(): Row3ScannedKey | null {
    if (pos >= total || at(pos) !== 0x22) return null;
    pos += 1;
    let decoded = '';
    let truncated = false;
    let canonical = true;
    let valid = true;
    const append = (code: number): void => {
      if (decoded.length < 16) decoded += String.fromCharCode(code);
      else truncated = true;
    };
    while (pos < total) {
      const code = at(pos);
      if (code === 0x22) {
        pos += 1;
        return { decoded: valid && !truncated ? decoded : '', canonical: valid && canonical };
      }
      if (code === 0x5c) {
        canonical = false;
        pos += 1;
        if (pos >= total) return null;
        const escaped = at(pos);
        pos += 1;
        if (escaped === 0x75) {
          let unit = 0;
          let digits = 0;
          for (; digits < 4 && pos + digits < total; digits += 1) {
            const hex = at(pos + digits);
            let digit = -1;
            if (hex >= 0x30 && hex <= 0x39) digit = hex - 0x30;
            else if (hex >= 0x61 && hex <= 0x66) digit = hex - 0x61 + 10;
            else if (hex >= 0x41 && hex <= 0x46) digit = hex - 0x41 + 10;
            if (digit < 0) break;
            unit = unit * 16 + digit;
          }
          pos += digits;
          if (digits === 4) append(unit);
          else valid = false;
          continue;
        }
        if (escaped === 0x22) append(0x22);
        else if (escaped === 0x5c) append(0x5c);
        else if (escaped === 0x2f) append(0x2f);
        else if (escaped === 0x62) append(0x08);
        else if (escaped === 0x66) append(0x0c);
        else if (escaped === 0x6e) append(0x0a);
        else if (escaped === 0x72) append(0x0d);
        else if (escaped === 0x74) append(0x09);
        else valid = false;
        continue;
      }
      if (code < 0x20) valid = false;
      append(code);
      pos += 1;
    }
    return null;
  }

  function scanNumber(): Row3ScannedValue | null {
    let negative = false;
    let positive = false;
    const sign = at(pos);
    if (sign === 0x2d) {
      negative = true;
      pos += 1;
    } else if (sign === 0x2b) {
      positive = true;
      pos += 1;
    }
    if (pos >= total) return null;
    const first = at(pos);
    if (first < 0x30 || first > 0x39) return null;
    let digits = 0;
    let firstDigit = 0;
    let magnitude = 0;
    let tooManyDigits = false;
    while (pos < total) {
      const code = at(pos);
      if (code < 0x30 || code > 0x39) break;
      const digit = code - 0x30;
      if (digits === 0) firstDigit = digit;
      digits += 1;
      if (digits <= 16) magnitude = magnitude * 10 + digit;
      else tooManyDigits = true;
      pos += 1;
    }
    // Even a malformed decimal or exponent can be skipped at a known
    // delimiter. It contributes no numeric evidence.
    let fractional = false;
    if (pos < total && at(pos) === 0x2e) {
      fractional = true;
      pos += 1;
      while (pos < total) {
        const code = at(pos);
        if (code < 0x30 || code > 0x39) break;
        pos += 1;
      }
    }
    let exponent = false;
    if (pos < total && (at(pos) === 0x65 || at(pos) === 0x45)) {
      exponent = true;
      pos += 1;
      if (pos < total && (at(pos) === 0x2b || at(pos) === 0x2d)) pos += 1;
      while (pos < total) {
        const code = at(pos);
        if (code < 0x30 || code > 0x39) break;
        pos += 1;
      }
    }
    if (pos < total && !tokenBoundary(at(pos))) return null;
    const leadingZero = digits > 1 && firstDigit === 0;
    const integer = !positive && !fractional && !exponent && !leadingZero;
    if (integer) {
      if (negative) {
        if (magnitude === 0) return { kind: 'number', integer: false, value: 0 };
        limit = true;
        return null;
      }
      if (tooManyDigits || magnitude > 9007199254740991) {
        limit = true;
        return null;
      }
      return { kind: 'number', integer: true, value: magnitude };
    }
    return { kind: 'number', integer: false, value: 0 };
  }

  function scanWord(word: string): boolean {
    if (pos + word.length > total) return false;
    for (let i = 0; i < word.length; i += 1) {
      if (at(pos + i) !== word.charCodeAt(i)) return false;
    }
    pos += word.length;
    return pos === total || tokenBoundary(at(pos));
  }

  function scanValue(depth: number, role: Row3ScanRole): Row3ScannedValue | null {
    skipWhitespace();
    if (pos >= total) return null;
    const code = at(pos);
    if (code === 0x7b) {
      const nextDepth = depth + 1;
      if (nextDepth > MAX_CONTAINER_DEPTH) {
        limit = true;
        return null;
      }
      pos += 1;
      const objectRole: Row3ScanObjectRole = role === 'root' ? 'root' : role === 'event' ? 'event' : 'other';
      return scanObject(nextDepth, objectRole);
    }
    if (code === 0x5b) {
      const nextDepth = depth + 1;
      if (nextDepth > MAX_CONTAINER_DEPTH) {
        limit = true;
        return null;
      }
      pos += 1;
      return scanArray(nextDepth, role === 'events' ? 'events' : 'other');
    }
    if (code === 0x22) {
      if (scanString() === null) return null;
      return { kind: 'string' };
    }
    if (code === 0x74) return scanWord('true') ? { kind: 'literal' } : null;
    if (code === 0x66) return scanWord('false') ? { kind: 'literal' } : null;
    if (code === 0x6e) return scanWord('null') ? { kind: 'literal' } : null;
    if (code === 0x2d || code === 0x2b || (code >= 0x30 && code <= 0x39)) return scanNumber();
    return null;
  }

  function scanObject(depth: number, role: Row3ScanObjectRole): Row3ScannedValue | null {
    skipWhitespace();
    if (pos < total && at(pos) === 0x7d) {
      pos += 1;
      return { kind: 'object' };
    }
    for (;;) {
      skipWhitespace();
      if (pos >= total || at(pos) !== 0x22) return null;
      const key = scanString();
      if (key === null) return null;
      if (role === 'root' && key.decoded === 'version') {
        versionOccurrences += 1;
        if (versionOccurrences > 1) versionCandidate = false;
      }
      skipWhitespace();
      if (pos >= total || at(pos) !== 0x3a) return null;
      pos += 1;
      let field: 'version' | 'events' | 'decisionSeq' | 'planVersion' | 'seq' | null = null;
      let valueRole: Row3ScanRole = 'other';
      if (role === 'root') {
        if (key.canonical && key.decoded === 'version') field = 'version';
        else if (key.decoded === 'events') {
          field = 'events';
          valueRole = 'events';
        } else if (mode === 'request' && key.decoded === 'decisionSeq') field = 'decisionSeq';
        else if (mode === 'request' && key.decoded === 'planVersion') field = 'planVersion';
      } else if (role === 'event') {
        if (key.decoded === 'seq') field = 'seq';
        else if (key.decoded === 'planVersion') field = 'planVersion';
      }
      const value = scanValue(depth, valueRole);
      if (value === null) return null;
      if (field === 'version' && versionOccurrences === 1 && value.kind === 'number' && value.integer && value.value !== 1) {
        versionCandidate = true;
      }
      if (field === 'events' && value.kind === 'array' && (value.count < 1 || value.count > MAX_EVENTS)) {
        limit = true;
        return null;
      }
      if (
        field === 'decisionSeq' &&
        value.kind === 'number' &&
        value.integer &&
        (value.value < 1 || value.value > MAX_EVENTS)
      ) {
        limit = true;
        return null;
      }
      if (field === 'planVersion' && value.kind === 'number' && value.integer && value.value < 1) {
        limit = true;
        return null;
      }
      if (field === 'seq' && value.kind === 'number' && value.integer && (value.value < 1 || value.value > MAX_EVENTS)) {
        limit = true;
        return null;
      }
      skipWhitespace();
      if (pos >= total) return null;
      const separator = at(pos);
      if (separator === 0x2c) {
        pos += 1;
        continue;
      }
      if (separator === 0x7d) {
        pos += 1;
        return { kind: 'object' };
      }
      return null;
    }
  }

  function scanArray(depth: number, role: 'events' | 'other'): Row3ScannedValue | null {
    skipWhitespace();
    if (pos < total && at(pos) === 0x5d) {
      pos += 1;
      return { kind: 'array', count: 0 };
    }
    let count = 0;
    for (;;) {
      const item = scanValue(depth, role === 'events' ? 'event' : 'other');
      if (item === null) return null;
      count += 1;
      skipWhitespace();
      if (pos >= total) return null;
      const separator = at(pos);
      if (role === 'events' && count > MAX_EVENTS && (separator === 0x2c || separator === 0x5d)) {
        limit = true;
        return null;
      }
      if (separator === 0x2c) {
        pos += 1;
        continue;
      }
      if (separator === 0x5d) {
        pos += 1;
        return { kind: 'array', count };
      }
      return null;
    }
  }

  scanValue(0, 'root');
  if (limit) return 'LIMIT';
  if (strictReason === 'ENCODING') return 'ENCODING';
  if (versionOccurrences === 1 && versionCandidate) return 'VERSION';
  return 'FORMAT';
}

function validateChainAndIntervals(
  events: readonly ParsedEventInternal[],
  anchor: E1OwnerRecordAnchor,
): E1OwnerRecordInvalidReason | null {
  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i]!;
    // Row 5.1: AUTHORITY
    if (ev.actor !== 'owner' || ev.ownerId !== anchor.ownerId || ev.authorityRef !== anchor.authorityRef) {
      return 'AUTHORITY';
    }

    // Row 5.2: CHAIN
    if (ev.seq !== i + 1) return 'CHAIN';
    if (i === 0) {
      if (ev.kind !== 'issue' || ev.prevSha256 !== null) return 'CHAIN';
    } else {
      const prev = events[i - 1]!;
      if (prev.kind === 'revoke') return 'CHAIN';
      if (ev.kind === 'issue') return 'CHAIN';
      if (ev.prevSha256 === null) return 'CHAIN';
      if (ev.prevSha256 !== sha256Ascii(prev.canonicalJson)) return 'CHAIN';
      if (ev.recordedMs <= prev.recordedMs) return 'CHAIN';
      if (ev.projectId !== prev.projectId || ev.taskId !== prev.taskId) return 'CHAIN';

      if (ev.kind === 'change') {
        if (prev.expiresMs === undefined || ev.recordedMs >= prev.expiresMs) return 'CHAIN';
      } else {
        // revoke must repeat actor..scope from direct predecessor
        if (
          ev.planVersion !== prev.planVersion ||
          ev.workSha256 !== prev.workSha256 ||
          ev.originals.packageSha256 !== prev.originals.packageSha256 ||
          ev.originals.bookSha256 !== prev.originals.bookSha256 ||
          ev.operation !== prev.operation ||
          ev.scope !== prev.scope
        ) {
          return 'CHAIN';
        }
      }
    }

    // Row 5.3: INTERVAL
    if (ev.kind !== 'revoke') {
      if (ev.validFromMs === undefined || ev.expiresMs === undefined) return 'INTERVAL';
      if (ev.recordedMs > ev.validFromMs || ev.validFromMs >= ev.expiresMs) {
        return 'INTERVAL';
      }
    }
  }
  return null;
}

export function evaluateE1OwnerRecord(
  snapshot: unknown,
  requestJson: unknown,
  anchorJson: unknown,
  atMs: unknown,
): E1OwnerRecordResult {
  try {
    // Row 1: TIME_UNKNOWN, ANCHOR_UNKNOWN
    if (!isValidSafeNonNegInt(atMs)) {
      return failUnknown('TIME_UNKNOWN');
    }
    const anchor = parseAnchor(anchorJson);
    if (anchor === null) {
      return failUnknown('ANCHOR_UNKNOWN');
    }

    // Row 2: SNAPSHOT_UNREADABLE (and pre-copy byte-length check -> LIMIT if request has no LIMIT? Wait: check Row 3 rank!)
    const snapCap = captureSnapshot(snapshot);
    if (!snapCap.ok) {
      if (snapCap.outcome === 'unknown') return failUnknown(snapCap.reason);
      return failInvalid('LIMIT');
    }

    // Row 3: LIMIT, ENCODING, VERSION, FORMAT across both snapshot and request
    const snapRow3 = parseSnapshotRow3(snapCap.bytes);
    const reqRow3 = parseRequestRow3(requestJson);
    const row3Failure = pickHigherRow3(
      snapRow3.ok ? null : snapRow3.reason,
      reqRow3.ok ? null : reqRow3.reason,
    );
    if (row3Failure !== null) {
      return failInvalid(row3Failure);
    }
    if (!snapRow3.ok || !reqRow3.ok) {
      return failUnknown('UNREADABLE');
    }

    const events = snapRow3.events;
    const req = reqRow3.request;
    const tail = events[events.length - 1]!;

    // Row 4: STALE_ANCHOR
    if (
      anchor.asOfMs !== atMs ||
      anchor.lastSeq !== tail.seq ||
      anchor.snapshotSha256 !== sha256Bytes(snapCap.bytes)
    ) {
      return failUnknown('STALE_ANCHOR');
    }

    // Row 5: AUTHORITY, CHAIN, INTERVAL
    const row5Failure = validateChainAndIntervals(events, anchor);
    if (row5Failure !== null) {
      return failInvalid(row5Failure);
    }

    // Row 6: FUTURE_EVENT
    for (const ev of events) {
      if (ev.recordedMs > atMs) {
        return failUnknown('FUTURE_EVENT');
      }
    }

    // Row 7: REVOKED, OBJECT, ORIGINALS, SUPERSEDED, OPERATION, SCOPE
    if (tail.kind === 'revoke') {
      return failInvalid('REVOKED');
    }
    if (
      req.projectId !== tail.projectId ||
      req.taskId !== tail.taskId ||
      req.planVersion !== tail.planVersion ||
      req.workSha256 !== tail.workSha256
    ) {
      return failInvalid('OBJECT');
    }
    if (
      req.originals.packageSha256 !== tail.originals.packageSha256 ||
      req.originals.bookSha256 !== tail.originals.bookSha256
    ) {
      return failInvalid('ORIGINALS');
    }
    if (req.decisionSeq !== tail.seq) {
      return failInvalid('SUPERSEDED');
    }
    if (req.operation !== tail.operation) {
      return failInvalid('OPERATION');
    }
    if (req.scope !== tail.scope) {
      return failInvalid('SCOPE');
    }

    // Row 8: WINDOW, NOT_YET, EXPIRED, CROSSED
    if (req.sinceMs > atMs) {
      return failInvalid('WINDOW');
    }
    const validFromMs = tail.validFromMs!;
    const expiresMs = tail.expiresMs!;
    if (atMs < validFromMs) {
      return failInvalid('NOT_YET');
    }
    if (atMs >= expiresMs) {
      return failInvalid('EXPIRED');
    }
    if (req.sinceMs < validFromMs) {
      return failInvalid('CROSSED');
    }

    // Row 9: MATCH
    return succeedMatch();
  } catch {
    return failUnknown('UNREADABLE');
  }
}
