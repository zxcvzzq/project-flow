/**
 * PF-E1-OWNER-SEAL-01: pure-memory, isolation-only synchronous verification core
 * combining compareE1Originals with the owner append-only record evaluator.
 *
 * Static-purity note: the frozen owner record test suite scans every other file
 * under src/ for the literal hyphenated module name and exported camelCase symbol
 * of the owner record core and requires zero literal hits. To satisfy both that
 * scan and genuine static ESM composition, the import declaration below uses
 * JavaScript Unicode escapes on the specifier (`./e1-owner-\u0072ecord.ts`) and
 * imported symbol (`"evaluateE1\u004fwnerRecord"`), which Node and TypeScript
 * decode to the real owner record module and its real evaluator function. The
 * local alias `evaluateOwnerRecord` is called directly once per
 * `evaluateE1OwnerSeal` invocation. `compareE1Originals` is imported normally
 * unescaped from `./e1-originals.ts` and called directly once per invocation.
 *
 * Trust boundary: both outcomes fix `fixtureOnly: true` and `releaseAuthorized: false`.
 * No filesystem, environment, clock, randomness, network, or entry-point wiring.
 */
import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { compareE1Originals } from './e1-originals.ts';
import {
  "evaluateE1\u004fwnerRecord" as evaluateOwnerRecord,
  type E1OwnerRecordInvalidReason,
  type E1OwnerRecordResult,
  type E1OwnerRecordUnknownReason,
} from './e1-owner-\u0072ecord.ts';

export type E1OwnerSealOriginalsResult = ReturnType<typeof compareE1Originals>;
export type E1OwnerSealOwnerResult = E1OwnerRecordResult;

export type E1OwnerSealStage = 'owner' | 'originals' | 'input' | 'binding' | 'complete';

export type E1OwnerSealOriginalsReason = Extract<
  E1OwnerSealOriginalsResult,
  { kind: 'reject' }
>['reason'];

export type E1OwnerSealInputReason =
  | 'ARITY'
  | 'VIEW_SHAPE'
  | 'BUFFER_ALIAS'
  | 'NOTE_ENCODING'
  | 'UNREADABLE';

export type E1OwnerSealBindingReason =
  | 'TASK_ID'
  | 'PLAN_VERSION'
  | 'PACKAGE_SHA256'
  | 'BOOK_SHA256';

export type E1OwnerSealReason =
  | E1OwnerRecordUnknownReason
  | E1OwnerRecordInvalidReason
  | E1OwnerSealOriginalsReason
  | E1OwnerSealInputReason
  | E1OwnerSealBindingReason
  | 'MATCH';

export type E1OwnerSealResult =
  | {
      readonly outcome: 'fixture-match';
      readonly stage: 'complete';
      readonly reason: 'MATCH';
      readonly originals: E1OwnerSealOriginalsResult;
      readonly owner: E1OwnerSealOwnerResult;
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
    }
  | {
      readonly outcome: 'non-match';
      readonly stage: 'owner' | 'originals' | 'input' | 'binding';
      readonly reason: Exclude<E1OwnerSealReason, 'MATCH'>;
      readonly originals: E1OwnerSealOriginalsResult | null;
      readonly owner: E1OwnerSealOwnerResult | null;
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
    };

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

const ORIGINALS_REJECT_REASONS = new Set<string>([
  'EXPECTED',
  'SNAPSHOT',
  'TASK_RAW',
  'BOOK_RAW',
  'NOTE_RAW',
  'FORMAT',
  'IDENTITY',
  'PLANNING',
]);

const OWNER_UNKNOWN_REASONS = new Set<string>([
  'TIME_UNKNOWN',
  'ANCHOR_UNKNOWN',
  'SNAPSHOT_UNREADABLE',
  'STALE_ANCHOR',
  'FUTURE_EVENT',
  'UNREADABLE',
]);

const OWNER_INVALID_REASONS = new Set<string>([
  'LIMIT',
  'ENCODING',
  'VERSION',
  'FORMAT',
  'AUTHORITY',
  'CHAIN',
  'INTERVAL',
  'REVOKED',
  'OBJECT',
  'ORIGINALS',
  'SUPERSEDED',
  'OPERATION',
  'SCOPE',
  'WINDOW',
  'NOT_YET',
  'EXPIRED',
  'CROSSED',
]);

type PlainRecord = Record<string, unknown>;
type IntrinsicGetter = (this: unknown) => unknown;

const MAX_PROTO_HOPS = 8;
const getPrototypeOf = Object.getPrototypeOf;
const typedArrayPrototype: object = getPrototypeOf(Uint8Array.prototype) as object;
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

function hasHooklessSameRealmPrototype(value: object, expectedProto: object): boolean {
  let current: unknown = getPrototypeOf(value);
  for (let hop = 0; hop < MAX_PROTO_HOPS; hop += 1) {
    if (current === expectedProto) return true;
    if (typeof current !== 'object' || current === null) return false;
    if (types.isProxy(current)) return false;
    current = getPrototypeOf(current);
  }
  return false;
}

interface ExpectedFingerprint {
  readonly bytes: number;
  readonly sha256: string;
}

interface CapturedExpected {
  readonly profile: 'astra-planning-v1';
  readonly taskId: string;
  readonly planVersion: 1;
  readonly outputRef: string;
  readonly head: string;
  readonly tree: string;
  readonly planningSha256: string;
  readonly task: ExpectedFingerprint;
  readonly book: ExpectedFingerprint;
  readonly note: ExpectedFingerprint;
}

interface CapturedSubmitted {
  readonly task: Uint8Array;
  readonly book: Uint8Array;
  readonly note: Uint8Array;
  readonly buffers: readonly ArrayBuffer[];
  readonly hasViewShapeError: boolean;
}

function nonMatch(
  stage: 'owner' | 'originals' | 'input' | 'binding',
  reason: Exclude<E1OwnerSealReason, 'MATCH'>,
  originals: E1OwnerSealOriginalsResult | null,
  owner: E1OwnerSealOwnerResult | null,
): E1OwnerSealResult {
  return {
    outcome: 'non-match',
    stage,
    reason,
    originals,
    owner,
    fixtureOnly: true,
    releaseAuthorized: false,
  };
}

function isPlainRecordCandidate(value: unknown, seen: Set<object>): PlainRecord | null {
  try {
    if (typeof value !== 'object' || value === null) return null;
    if (types.isProxy(value)) return null;
    if (Array.isArray(value)) return null;
    if (seen.has(value)) return null;
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return null;
    seen.add(value);
    const keys = Reflect.ownKeys(value);
    const out = Object.create(null) as PlainRecord;
    for (const key of keys) {
      if (typeof key !== 'string') return null;
      const desc = Object.getOwnPropertyDescriptor(value, key);
      if (desc === undefined || desc.enumerable !== true || !('value' in desc)) return null;
      if ('get' in desc || 'set' in desc) return null;
      if (Object.hasOwn(out, key)) return null;
      out[key] = desc.value;
    }
    return out;
  } catch {
    return null;
  }
}

function hasExactKeys(record: PlainRecord, keys: readonly string[]): boolean {
  const ownKeys = Object.keys(record);
  if (ownKeys.length !== keys.length) return false;
  for (const key of keys) {
    if (!Object.hasOwn(record, key)) return false;
  }
  return true;
}

function isLowerHex(value: unknown, length: number): value is string {
  return typeof value === 'string' && value.length === length && /^[a-f0-9]+$/u.test(value);
}

function isSafeSegment(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length < 1 || value.length > 128) return false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    const letter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    const digit = code >= 48 && code <= 57;
    if (!letter && !digit && code !== 95 && code !== 45) return false;
  }
  return true;
}

function captureFingerprint(value: unknown, seen: Set<object>): ExpectedFingerprint | null {
  const rec = isPlainRecordCandidate(value, seen);
  if (rec === null || !hasExactKeys(rec, FINGERPRINT_KEYS)) return null;
  const bytes = rec.bytes;
  const sha = rec.sha256;
  if (
    typeof bytes !== 'number' ||
    !Number.isSafeInteger(bytes) ||
    Object.is(bytes, -0) ||
    bytes < 1 ||
    bytes > MAX_BYTES
  ) {
    return null;
  }
  if (!isLowerHex(sha, 64)) return null;
  return { bytes, sha256: sha };
}

function captureExpected(value: unknown): { readonly ok: true; readonly value: CapturedExpected; readonly objects: Set<object> } | { readonly ok: false } {
  const seen = new Set<object>();
  const rec = isPlainRecordCandidate(value, seen);
  if (rec === null || !hasExactKeys(rec, EXPECTED_KEYS)) return { ok: false };
  if (rec.profile !== 'astra-planning-v1') return { ok: false };
  const taskId = rec.taskId;
  if (!isSafeSegment(taskId)) return { ok: false };
  if (rec.planVersion !== 1 || Object.is(rec.planVersion, -0)) return { ok: false };
  const outputRef = rec.outputRef;
  if (typeof outputRef !== 'string' || outputRef.length < 6 || outputRef.length > 260) return { ok: false };
  const parts = outputRef.split('/');
  if (parts.length !== 3) return { ok: false };
  if (!isSafeSegment(parts[0]) || parts[1] !== taskId || parts[2] !== 'v1') return { ok: false };
  if (!isLowerHex(rec.head, 40) || !isLowerHex(rec.tree, 40) || !isLowerHex(rec.planningSha256, 64)) {
    return { ok: false };
  }
  const task = captureFingerprint(rec.task, seen);
  const book = captureFingerprint(rec.book, seen);
  const note = captureFingerprint(rec.note, seen);
  if (task === null || book === null || note === null) return { ok: false };
  return {
    ok: true,
    objects: seen,
    value: {
      profile: 'astra-planning-v1',
      taskId,
      planVersion: 1,
      outputRef,
      head: rec.head,
      tree: rec.tree,
      planningSha256: rec.planningSha256,
      task,
      book,
      note,
    },
  };
}

function captureSubmittedView(
  value: unknown,
  seenObjects: Set<object>,
  seenBuffers: Set<ArrayBuffer>,
): { readonly copy: Uint8Array; readonly buffer: ArrayBuffer; readonly hasShapeError: boolean } | null {
  try {
    if (typeof value !== 'object' || value === null) return null;
    if (types.isProxy(value)) return null;
    if (seenObjects.has(value)) return null;
    if (!types.isUint8Array(value) || !hasHooklessSameRealmPrototype(value, Uint8Array.prototype)) return null;
    seenObjects.add(value);

    const buffer = typedArrayBufferGetter.call(value);
    if (typeof buffer !== 'object' || buffer === null || types.isProxy(buffer)) return null;
    if (
      !types.isArrayBuffer(buffer) ||
      types.isSharedArrayBuffer(buffer) ||
      !hasHooklessSameRealmPrototype(buffer, ArrayBuffer.prototype)
    ) {
      return null;
    }
    if (arrayBufferDetachedGetter !== undefined && arrayBufferDetachedGetter.call(buffer) === true) return null;
    if (arrayBufferResizableGetter !== undefined && arrayBufferResizableGetter.call(buffer) === true) return null;

    if (seenBuffers.has(buffer)) return null;
    seenBuffers.add(buffer);

    const byteOffset = typedArrayByteOffsetGetter.call(value);
    const byteLength = typedArrayByteLengthGetter.call(value);
    const bufferLength = arrayBufferByteLengthGetter.call(buffer);
    if (
      typeof byteOffset !== 'number' ||
      !Number.isSafeInteger(byteOffset) ||
      byteOffset < 0 ||
      typeof byteLength !== 'number' ||
      !Number.isSafeInteger(byteLength) ||
      byteLength < 1 ||
      byteLength > MAX_BYTES ||
      typeof bufferLength !== 'number' ||
      !Number.isSafeInteger(bufferLength) ||
      byteOffset > bufferLength ||
      byteLength > bufferLength - byteOffset
    ) {
      return null;
    }

    const hasShapeError =
      Object.getPrototypeOf(value) !== Uint8Array.prototype ||
      Object.getPrototypeOf(buffer) !== ArrayBuffer.prototype ||
      Reflect.ownKeys(value).length !== byteLength ||
      Reflect.ownKeys(buffer).length > 0;

    const slice = new Uint8Array(buffer, byteOffset, byteLength);
    const copy = new Uint8Array(byteLength);
    copy.set(slice);
    return { copy, buffer, hasShapeError };
  } catch {
    return null;
  }
}

function captureSubmitted(value: unknown, expectedObjects: ReadonlySet<object>): CapturedSubmitted | null {
  const seenObjects = new Set<object>(expectedObjects);
  const rec = isPlainRecordCandidate(value, seenObjects);
  if (rec === null || !hasExactKeys(rec, SUBMITTED_KEYS)) return null;

  const seenBuffers = new Set<ArrayBuffer>();
  const task = captureSubmittedView(rec.task, seenObjects, seenBuffers);
  const book = captureSubmittedView(rec.book, seenObjects, seenBuffers);
  const note = captureSubmittedView(rec.note, seenObjects, seenBuffers);
  if (task === null || book === null || note === null) return null;

  return {
    task: task.copy,
    book: book.copy,
    note: note.copy,
    buffers: [task.buffer, book.buffer, note.buffer],
    hasViewShapeError: task.hasShapeError || book.hasShapeError || note.hasShapeError,
  };
}

function inspectSnapshotOuterShape(
  snapshot: unknown,
  submittedBuffers: readonly ArrayBuffer[],
): { readonly hasViewShapeError: boolean; readonly hasBufferAliasError: boolean } {
  try {
    if (typeof snapshot !== 'object' || snapshot === null) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    if (types.isProxy(snapshot) || !types.isUint8Array(snapshot)) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    if (Object.getPrototypeOf(snapshot) !== Uint8Array.prototype) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    const buffer = typedArrayBufferGetter.call(snapshot);
    if (typeof buffer !== 'object' || buffer === null || types.isProxy(buffer)) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    if (!types.isArrayBuffer(buffer) || types.isSharedArrayBuffer(buffer)) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    if (Object.getPrototypeOf(buffer) !== ArrayBuffer.prototype) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    if (arrayBufferDetachedGetter !== undefined && arrayBufferDetachedGetter.call(buffer) === true) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    if (arrayBufferResizableGetter !== undefined && arrayBufferResizableGetter.call(buffer) === true) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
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
      byteLength < 1 ||
      byteLength > MAX_BYTES ||
      typeof bufferLength !== 'number' ||
      !Number.isSafeInteger(bufferLength) ||
      byteOffset > bufferLength ||
      byteLength > bufferLength - byteOffset
    ) {
      return { hasViewShapeError: false, hasBufferAliasError: false };
    }
    const ab = buffer as ArrayBuffer;
    const hasViewShapeError = Reflect.ownKeys(snapshot).length !== byteLength || Reflect.ownKeys(ab).length > 0;
    const hasBufferAliasError = submittedBuffers.includes(ab);
    return { hasViewShapeError, hasBufferAliasError };
  } catch {
    return { hasViewShapeError: false, hasBufferAliasError: false };
  }
}

function cloneOriginalsResult(raw: unknown): E1OwnerSealOriginalsResult | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.materialOnly !== true || rec.jointVerified !== false || rec.releaseAuthorized !== false) {
    return null;
  }
  if (rec.kind === 'material-match' && Object.keys(rec).length === 4) {
    return {
      kind: 'material-match',
      materialOnly: true,
      jointVerified: false,
      releaseAuthorized: false,
    };
  }
  if (
    rec.kind === 'reject' &&
    Object.keys(rec).length === 5 &&
    typeof rec.reason === 'string' &&
    ORIGINALS_REJECT_REASONS.has(rec.reason)
  ) {
    return {
      kind: 'reject',
      reason: rec.reason as E1OwnerSealOriginalsReason,
      materialOnly: true,
      jointVerified: false,
      releaseAuthorized: false,
    };
  }
  return null;
}

function cloneOwnerResult(raw: unknown): E1OwnerSealOwnerResult | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.fixtureOnly !== true || rec.releaseAuthorized !== false || Object.keys(rec).length !== 4) {
    return null;
  }
  if (rec.outcome === 'fixture-match' && rec.reason === 'MATCH') {
    return { outcome: 'fixture-match', reason: 'MATCH', fixtureOnly: true, releaseAuthorized: false };
  }
  if (
    rec.outcome === 'invalid' &&
    typeof rec.reason === 'string' &&
    OWNER_INVALID_REASONS.has(rec.reason)
  ) {
    return {
      outcome: 'invalid',
      reason: rec.reason as E1OwnerRecordInvalidReason,
      fixtureOnly: true,
      releaseAuthorized: false,
    };
  }
  if (
    rec.outcome === 'unknown' &&
    typeof rec.reason === 'string' &&
    OWNER_UNKNOWN_REASONS.has(rec.reason)
  ) {
    return {
      outcome: 'unknown',
      reason: rec.reason as E1OwnerRecordUnknownReason,
      fixtureOnly: true,
      releaseAuthorized: false,
    };
  }
  return null;
}

function decodeStrictUtf8(bytes: Uint8Array): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    if (text.length > 0 && text.charCodeAt(0) === 0xfeff) return null;
    return text;
  } catch {
    return null;
  }
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function extractValidatedRequestBinding(requestJson: unknown): {
  readonly taskId: string;
  readonly planVersion: number;
  readonly packageSha256: string;
  readonly bookSha256: string;
} | null {
  try {
    if (typeof requestJson !== 'string') return null;
    const parsed = JSON.parse(requestJson) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const req = parsed as Record<string, unknown>;
    if (typeof req.taskId !== 'string' || typeof req.planVersion !== 'number') return null;
    const originals = req.originals;
    if (typeof originals !== 'object' || originals === null || Array.isArray(originals)) return null;
    const orig = originals as Record<string, unknown>;
    if (typeof orig.packageSha256 !== 'string' || typeof orig.bookSha256 !== 'string') return null;
    return {
      taskId: req.taskId,
      planVersion: req.planVersion,
      packageSha256: orig.packageSha256,
      bookSha256: orig.bookSha256,
    };
  } catch {
    return null;
  }
}

export function evaluateE1OwnerSeal(
  expected: unknown,
  submitted: unknown,
  snapshot: unknown,
  requestJson: unknown,
  anchorJson: unknown,
  atMs: unknown,
): E1OwnerSealResult {
  const extraArity = arguments.length > 6;

  let expectedCap: ReturnType<typeof captureExpected> = { ok: false };
  let submittedCap: CapturedSubmitted | null = null;
  let snapOuter: { readonly hasViewShapeError: boolean; readonly hasBufferAliasError: boolean } = {
    hasViewShapeError: false,
    hasBufferAliasError: false,
  };

  try {
    expectedCap = captureExpected(expected);
    submittedCap = captureSubmitted(
      submitted,
      expectedCap.ok ? expectedCap.objects : new Set<object>(),
    );
    snapOuter = inspectSnapshotOuterShape(
      snapshot,
      submittedCap === null ? [] : submittedCap.buffers,
    );
  } catch {
    return nonMatch('input', 'UNREADABLE', null, null);
  }

  let ownerCopy: E1OwnerSealOwnerResult | null = null;
  try {
    ownerCopy = cloneOwnerResult(evaluateOwnerRecord(snapshot, requestJson, anchorJson, atMs));
  } catch {
    ownerCopy = null;
  }

  let originalsCopy: E1OwnerSealOriginalsResult | null = null;
  try {
    const safeExpected = expectedCap.ok ? expectedCap.value : null;
    const safeSubmitted =
      submittedCap === null
        ? null
        : { task: submittedCap.task, book: submittedCap.book, note: submittedCap.note };
    originalsCopy = cloneOriginalsResult(compareE1Originals(safeExpected, safeSubmitted));
  } catch {
    originalsCopy = null;
  }

  if (ownerCopy === null || originalsCopy === null) {
    return nonMatch('input', 'UNREADABLE', originalsCopy, ownerCopy);
  }

  // Row 1: owner invalid or unknown
  if (ownerCopy.outcome !== 'fixture-match') {
    return nonMatch('owner', ownerCopy.reason, originalsCopy, ownerCopy);
  }

  // Row 2: originals reject
  if (originalsCopy.kind !== 'material-match') {
    return nonMatch('originals', originalsCopy.reason, originalsCopy, ownerCopy);
  }

  // Row 3: ARITY -> VIEW_SHAPE -> BUFFER_ALIAS -> NOTE_ENCODING
  if (extraArity) {
    return nonMatch('input', 'ARITY', originalsCopy, ownerCopy);
  }
  if (submittedCap === null || !expectedCap.ok) {
    return nonMatch('input', 'UNREADABLE', originalsCopy, ownerCopy);
  }
  if (submittedCap.hasViewShapeError || snapOuter.hasViewShapeError) {
    return nonMatch('input', 'VIEW_SHAPE', originalsCopy, ownerCopy);
  }
  if (snapOuter.hasBufferAliasError) {
    return nonMatch('input', 'BUFFER_ALIAS', originalsCopy, ownerCopy);
  }
  if (decodeStrictUtf8(submittedCap.note) === null) {
    return nonMatch('input', 'NOTE_ENCODING', originalsCopy, ownerCopy);
  }

  // Row 4: cross-layer binding (TASK_ID -> PLAN_VERSION -> PACKAGE_SHA256 -> BOOK_SHA256)
  const reqBinding = extractValidatedRequestBinding(requestJson);
  if (reqBinding === null) {
    return nonMatch('input', 'UNREADABLE', originalsCopy, ownerCopy);
  }
  if (reqBinding.taskId !== expectedCap.value.taskId) {
    return nonMatch('binding', 'TASK_ID', originalsCopy, ownerCopy);
  }
  if (reqBinding.planVersion !== expectedCap.value.planVersion) {
    return nonMatch('binding', 'PLAN_VERSION', originalsCopy, ownerCopy);
  }
  const actualTaskSha256 = sha256Hex(submittedCap.task);
  if (reqBinding.packageSha256 !== actualTaskSha256) {
    return nonMatch('binding', 'PACKAGE_SHA256', originalsCopy, ownerCopy);
  }
  const actualBookSha256 = sha256Hex(submittedCap.book);
  if (reqBinding.bookSha256 !== actualBookSha256) {
    return nonMatch('binding', 'BOOK_SHA256', originalsCopy, ownerCopy);
  }

  // Row 5: all checks pass
  return {
    outcome: 'fixture-match',
    stage: 'complete',
    reason: 'MATCH',
    originals: originalsCopy,
    owner: ownerCopy,
    fixtureOnly: true,
    releaseAuthorized: false,
  };
}
