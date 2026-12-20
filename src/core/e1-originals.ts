import {createHash} from 'node:crypto';
import {validateAuthoring} from './authoring.ts';
import {
  canonicalAuthoringTaskBookDigest,
  canonicalPlanningPackageDigest,
} from './authoring-source-evidence.ts';

type RejectReason =
  | 'EXPECTED'
  | 'SNAPSHOT'
  | 'TASK_RAW'
  | 'BOOK_RAW'
  | 'NOTE_RAW'
  | 'FORMAT'
  | 'IDENTITY'
  | 'PLANNING';

type Outcome =
  | {
      kind: 'material-match';
      materialOnly: true;
      jointVerified: false;
      releaseAuthorized: false;
    }
  | {
      kind: 'reject';
      reason: RejectReason;
      materialOnly: true;
      jointVerified: false;
      releaseAuthorized: false;
    };

type SnapshotRecord = Record<string, unknown>;

interface ExpectedFingerprint {
  bytes: number;
  sha256: string;
}

interface ExpectedSnapshot {
  profile: 'astra-planning-v1';
  taskId: string;
  planVersion: 1;
  outputRef: string;
  head: string;
  tree: string;
  planningSha256: string;
  task: ExpectedFingerprint;
  book: ExpectedFingerprint;
  note: ExpectedFingerprint;
}

interface SubmittedSnapshot {
  task: Uint8Array;
  book: Uint8Array;
  note: Uint8Array;
}

interface BookHeader {
  seat: string;
  outputRef: string;
  contentSha256: string;
  frontLines: string[];
}

interface ParsedMaterial {
  task: SnapshotRecord;
  authoring: SnapshotRecord;
  header: BookHeader;
}

const MAX_BYTES = 262144;
const EXPECTED_KEYS = [
  'profile',
  'taskId',
  'planVersion',
  'outputRef',
  'head',
  'tree',
  'planningSha256',
  'task',
  'book',
  'note',
] as const;
const FINGERPRINT_KEYS = ['bytes', 'sha256'] as const;
const SUBMITTED_KEYS = ['task', 'book', 'note'] as const;
const AUTHORING_KEYS = ['seat', 'output_ref', 'content_sha256'] as const;

const AUTHORING_CANDIDATE = /^\s*["']?authoring["']?\s*:/u;
const SEAT_CANDIDATE = /^\s*["']?seat["']?\s*:/u;
const OUTPUT_CANDIDATE = /^\s*["']?output_ref["']?\s*:/u;
const SHA_CANDIDATE = /^\s*["']?content_sha256["']?\s*:/u;
const PLAN_CANDIDATE = /^\s*["']?plan_version["']?\s*:/u;
const VERIFIED_CANDIDATE = /^\s*["']?verified_against["']?\s*:/u;
const SEAT_LINE = /^  seat: (\S+)$/u;
const OUTPUT_LINE = /^  output_ref: (\S+)$/u;
const SHA_LINE = /^  content_sha256: ([a-f0-9]{64})$/u;

type IntrinsicGetter = (this: unknown) => unknown;

const typedArrayPrototype: object = Object.getPrototypeOf(Uint8Array.prototype) as object;
const typedArrayBufferGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'buffer')!.get as IntrinsicGetter;
const typedArrayByteOffsetGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'byteOffset')!.get as IntrinsicGetter;
const typedArrayByteLengthGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'byteLength')!.get as IntrinsicGetter;
const arrayBufferByteLengthGetter = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength')!.get as IntrinsicGetter;

function reject(reason: RejectReason): Outcome {
  return {kind: 'reject', reason, materialOnly: true, jointVerified: false, releaseAuthorized: false};
}

function hasExactKeys(record: SnapshotRecord, keys: readonly string[]): boolean {
  const ownKeys = Object.keys(record);
  if (ownKeys.length !== keys.length) return false;
  for (const key of keys) {
    if (!Object.hasOwn(record, key)) return false;
  }
  return true;
}

function snapshotRecord(value: unknown): SnapshotRecord | null {
  try {
    if (typeof value !== 'object' || value === null) return null;
    if (Array.isArray(value)) return null;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return null;
    const keys = Reflect.ownKeys(value);
    const snapshot = Object.create(null) as SnapshotRecord;
    for (const key of keys) {
      if (typeof key !== 'string') return null;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !('value' in descriptor)) return null;
      if ('get' in descriptor || 'set' in descriptor) return null;
      if (Object.hasOwn(snapshot, key)) return null;
      snapshot[key] = descriptor.value;
    }
    return snapshot;
  } catch {
    return null;
  }
}

function isLowerHex(value: unknown, length: number): value is string {
  return typeof value === 'string'
    && value.length === length
    && /^[a-f0-9]+$/u.test(value);
}

function isSafeSegment(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length < 1 || value.length > 128) return false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const letter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    const digit = code >= 48 && code <= 57;
    if (!letter && !digit && code !== 95 && code !== 45) return false;
  }
  return true;
}

function captureFingerprint(value: unknown): ExpectedFingerprint | null {
  const record = snapshotRecord(value);
  if (record === null || !hasExactKeys(record, FINGERPRINT_KEYS)) return null;
  const bytes = record.bytes;
  const digest = record.sha256;
  if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_BYTES) return null;
  if (!isLowerHex(digest, 64)) return null;
  return {bytes, sha256: digest};
}

function captureExpected(value: unknown): ExpectedSnapshot | null {
  try {
    const record = snapshotRecord(value);
    if (record === null || !hasExactKeys(record, EXPECTED_KEYS)) return null;
    if (record.profile !== 'astra-planning-v1') return null;
    const taskId = record.taskId;
    if (!isSafeSegment(taskId)) return null;
    if (record.planVersion !== 1) return null;
    const outputRef = record.outputRef;
    if (typeof outputRef !== 'string' || outputRef.length < 6 || outputRef.length > 260) return null;
    const segments = outputRef.split('/');
    if (segments.length !== 3) return null;
    if (!isSafeSegment(segments[0]) || segments[1] !== taskId || segments[2] !== 'v1') return null;
    if (!isLowerHex(record.head, 40)) return null;
    if (!isLowerHex(record.tree, 40)) return null;
    if (!isLowerHex(record.planningSha256, 64)) return null;
    const task = captureFingerprint(record.task);
    const book = captureFingerprint(record.book);
    const note = captureFingerprint(record.note);
    if (task === null || book === null || note === null) return null;
    return {
      profile: 'astra-planning-v1',
      taskId,
      planVersion: 1,
      outputRef,
      head: record.head,
      tree: record.tree,
      planningSha256: record.planningSha256,
      task,
      book,
      note,
    };
  } catch {
    return null;
  }
}

function captureBytes(value: unknown): Uint8Array | null {
  try {
    if (!ArrayBuffer.isView(value)) return null;
    if (!(value instanceof Uint8Array)) return null;
    const buffer = typedArrayBufferGetter.call(value) as ArrayBufferLike;
    const byteOffset = typedArrayByteOffsetGetter.call(value) as number;
    const byteLength = typedArrayByteLengthGetter.call(value) as number;
    if (!(buffer instanceof ArrayBuffer)) return null;
    const bufferLength = arrayBufferByteLengthGetter.call(buffer) as number;
    if (typeof byteOffset !== 'number' || !Number.isSafeInteger(byteOffset) || byteOffset < 0) return null;
    if (typeof byteLength !== 'number' || !Number.isSafeInteger(byteLength)) return null;
    if (byteLength < 1 || byteLength > MAX_BYTES) return null;
    if (byteOffset > bufferLength || byteLength > bufferLength - byteOffset) return null;
    const view = new Uint8Array(buffer, byteOffset, byteLength);
    const copy = new Uint8Array(byteLength);
    copy.set(view);
    return copy;
  } catch {
    return null;
  }
}

function captureSubmitted(value: unknown): SubmittedSnapshot | null {
  try {
    const record = snapshotRecord(value);
    if (record === null || !hasExactKeys(record, SUBMITTED_KEYS)) return null;
    const task = captureBytes(record.task);
    const book = captureBytes(record.book);
    const note = captureBytes(record.note);
    if (task === null || book === null || note === null) return null;
    return {task, book, note};
  } catch {
    return null;
  }
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
    if (text.charCodeAt(0) === 0xfeff) return null;
    return text;
  } catch {
    return null;
  }
}

function parseBookHeader(book: string): BookHeader | null {
  const lines = book.split('\n');
  if (lines[0] !== '---') return null;
  let close = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index] === '---') {
      close = index;
      break;
    }
  }
  if (close < 2) return null;
  const front = lines.slice(1, close);
  let authoringIndex = -1;
  let authoringCount = 0;
  let seatCount = 0;
  let outputCount = 0;
  let shaCount = 0;
  for (let index = 0; index < front.length; index += 1) {
    const line = front[index]!;
    if (AUTHORING_CANDIDATE.test(line)) {
      authoringIndex = index;
      authoringCount += 1;
    }
    if (SEAT_CANDIDATE.test(line)) seatCount += 1;
    if (OUTPUT_CANDIDATE.test(line)) outputCount += 1;
    if (SHA_CANDIDATE.test(line)) shaCount += 1;
  }
  if (authoringCount !== 1 || front[authoringIndex] !== 'authoring:') return null;
  if (seatCount !== 1 || outputCount !== 1 || shaCount !== 1) return null;
  if (authoringIndex + 3 >= front.length) return null;
  const seatMatch = SEAT_LINE.exec(front[authoringIndex + 1]!);
  const outputMatch = OUTPUT_LINE.exec(front[authoringIndex + 2]!);
  const shaMatch = SHA_LINE.exec(front[authoringIndex + 3]!);
  if (seatMatch === null || outputMatch === null || shaMatch === null) return null;
  for (let index = authoringIndex + 4; index < front.length; index += 1) {
    const line = front[index]!;
    if (line.trim() === '') continue;
    if (line.startsWith(' ') || line.startsWith('\t')) return null;
    break;
  }
  return {
    seat: seatMatch[1]!,
    outputRef: outputMatch[1]!,
    contentSha256: shaMatch[1]!,
    frontLines: front.slice(),
  };
}

function parseMaterial(taskText: string, bookText: string): ParsedMaterial | null {
  try {
    let taskValue: unknown;
    try {
      taskValue = JSON.parse(taskText);
    } catch {
      return null;
    }
    const task = snapshotRecord(taskValue);
    if (task === null) return null;
    if (!Object.hasOwn(task, 'authoring')) return null;
    const authoring = snapshotRecord(task.authoring);
    if (authoring === null) return null;
    const header = parseBookHeader(bookText);
    if (header === null) return null;
    return {task, authoring, header};
  } catch {
    return null;
  }
}

function verifyIdentity(expected: ExpectedSnapshot, material: ParsedMaterial): boolean {
  const task = material.task;
  if (task.id !== expected.taskId) return false;
  if (task.plan_version !== expected.planVersion) return false;
  if (Object.hasOwn(task, 'projection_profile') || Object.hasOwn(task, 'dispatch_contract')) return false;
  const repo = snapshotRecord(task.repo);
  if (repo === null) return false;
  if (!Object.hasOwn(repo, 'head') || !Object.hasOwn(repo, 'tree')) return false;
  if (repo.head !== expected.head || repo.tree !== expected.tree) return false;

  const authoring = material.authoring;
  if (!hasExactKeys(authoring, AUTHORING_KEYS)) return false;
  const seat = authoring.seat;
  const outputRef = authoring.output_ref;
  const contentSha256 = authoring.content_sha256;
  if (seat !== 'Astra' || outputRef !== expected.outputRef) return false;
  if (!isLowerHex(contentSha256, 64)) return false;
  let validated: ReturnType<typeof validateAuthoring>;
  try {
    validated = validateAuthoring(authoring, {
      id: expected.taskId,
      planVersion: expected.planVersion,
      requireDeclaration: true,
    });
  } catch {
    return false;
  }
  if (validated === undefined) return false;
  if (validated.seat !== 'Astra') return false;
  if (validated.outputRef !== expected.outputRef) return false;
  if (validated.contentSha256 !== contentSha256) return false;

  const header = material.header;
  if (header.seat !== 'Astra' || header.outputRef !== expected.outputRef) return false;
  const planLines = header.frontLines.filter((line) => PLAN_CANDIDATE.test(line));
  if (planLines.length !== 1 || planLines[0] !== 'plan_version: 1') return false;
  const verifiedLines = header.frontLines.filter((line) => VERIFIED_CANDIDATE.test(line));
  if (verifiedLines.length !== 1 || verifiedLines[0] !== 'verified_against: ' + expected.head) return false;
  return true;
}

export function compareE1Originals(expected: unknown, submitted: unknown): Outcome {
  const expectedSnapshot = captureExpected(expected);
  if (expectedSnapshot === null) return reject('EXPECTED');

  const raw = captureSubmitted(submitted);
  if (raw === null) return reject('SNAPSHOT');

  if (raw.task.byteLength !== expectedSnapshot.task.bytes
    || sha256Hex(raw.task) !== expectedSnapshot.task.sha256) return reject('TASK_RAW');
  if (raw.book.byteLength !== expectedSnapshot.book.bytes
    || sha256Hex(raw.book) !== expectedSnapshot.book.sha256) return reject('BOOK_RAW');
  if (raw.note.byteLength !== expectedSnapshot.note.bytes
    || sha256Hex(raw.note) !== expectedSnapshot.note.sha256) return reject('NOTE_RAW');

  const taskText = decodeUtf8(raw.task);
  const bookText = decodeUtf8(raw.book);
  if (taskText === null || bookText === null) return reject('FORMAT');

  try {
    canonicalAuthoringTaskBookDigest(taskText, bookText);
  } catch {
    return reject('FORMAT');
  }
  const material = parseMaterial(taskText, bookText);
  if (material === null) return reject('FORMAT');

  let identityOk = false;
  try {
    identityOk = verifyIdentity(expectedSnapshot, material);
  } catch {
    return reject('IDENTITY');
  }
  if (!identityOk) return reject('IDENTITY');

  let computed: string;
  try {
    computed = canonicalPlanningPackageDigest(taskText);
  } catch {
    return reject('PLANNING');
  }
  if (computed !== material.authoring.content_sha256
    || computed !== material.header.contentSha256
    || computed !== expectedSnapshot.planningSha256) return reject('PLANNING');

  return {kind: 'material-match', materialOnly: true, jointVerified: false, releaseAuthorized: false};
}
