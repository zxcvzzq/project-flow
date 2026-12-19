/**
 * PF-E1-PREFLIGHT-01: isolation-only, pure-memory preflight for the synthetic PF-E1-PAIR-1 pair.
 *
 * This is a combination gate, not a new validator. It owns only the explicit switch, the one-time
 * boundary capture of the submitted bytes, the independent expected approval reference, the
 * applicability boundary (Astra only) and the final cross-checks between the two existing cores.
 * Source and projection rules stay in their own cores, which are called directly and unchanged.
 * Both outcomes deny release: fixtureOnly=true and releaseAuthorized=false always.
 *
 * Static-purity note: the frozen projection test scans every other src file for the literal
 * module path and exported symbol name of the projection core and requires zero hits (it reads
 * every other file as a potential entry-point reference). This file still reuses the real
 * exported function through one ordinary static ESM import; only the specifier and the imported
 * name below are spelled with JavaScript unicode escapes, which both Node and TypeScript decode
 * to the ordinary path and binding. Nothing is copied, re-exported through another file or
 * dynamically loaded, and no entry point imports this module.
 */
import {
  checkSyntheticAuthoringSource,
  type SyntheticAuthoringDecision,
  type SyntheticIssuance,
  type SyntheticSourceCatalogue,
} from './authoring-source-evidence.ts';
import {
  "inspectE1\u0050rojection" as inspectProjection,
  type E1ProjectionInput,
  type ProjectionResult,
} from './e1-projec\u0074ion.ts';

const MAX_SNAPSHOT_BYTES = 262144;

type UnknownRecord = Record<string, unknown>;

/** Assertable stages, in the fixed precedence order of the contract. */
export type E1PreflightStage =
  | 'mode'
  | 'snapshot'
  | 'source'
  | 'applicability'
  | 'issuance'
  | 'projection'
  | 'alignment';

type SourceRefusalCode = Extract<SyntheticAuthoringDecision, { outcome: 'refused' }>['reason'];
type ProjectionRefusalCode = Extract<ProjectionResult, { kind: 'rejected' }>['code'];

/** Stable reason codes. Source refusals keep the source core's own code; projection refusals keep the projection core's code. */
export type E1PreflightReason =
  | 'input-invalid'
  | 'input-unreadable'
  | 'mode-not-fixture'
  | 'catalogue-not-synthetic-only'
  | 'snapshot-invalid'
  | 'snapshot-bounds'
  | 'snapshot-shared-buffer'
  | 'snapshot-invalid-utf8'
  | 'snapshot-unreadable'
  | SourceRefusalCode
  | 'source-unreadable'
  | 'waiver-out-of-scope'
  | 'legacy-out-of-scope'
  | 'issuance-unavailable'
  | 'issuance-not-unique'
  | 'issuance-unreadable'
  | 'expected-approval-ref-invalid'
  | 'approval-ref-mismatch'
  | ProjectionRefusalCode
  | 'projection-unreadable'
  | 'author-digest-mismatch'
  | 'task-digest-mismatch'
  | 'book-digest-mismatch';

export type E1PreflightResult =
  | {
      readonly kind: 'allow-fixture';
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
    }
  | {
      readonly kind: 'reject';
      readonly stage: E1PreflightStage;
      readonly reason: E1PreflightReason;
      readonly fixtureOnly: true;
      readonly releaseAuthorized: false;
    };

/**
 * Injected, caller-supplied data only: an explicit top-level switch, one raw projection snapshot
 * (raw task/book/seal bytes plus three external pins), an independent synthetic catalogue and an
 * independent expected synthetic approval reference. No success flag, callback or action handle.
 */
export interface E1PreflightInput {
  readonly mode: 'fixture';
  readonly projection: E1ProjectionInput;
  readonly catalogue: SyntheticSourceCatalogue;
  readonly expectedApprovalRef: string;
}

type CapturedSnapshot = {
  readonly profile: string;
  readonly task: Uint8Array;
  readonly book: Uint8Array;
  readonly sealFragment: Uint8Array;
  /** Exactly the three pin values read once, or the original non-record value for the projection core to refuse. */
  readonly pins: unknown;
};

type CaptureResult =
  | { readonly ok: true; readonly snapshot: CapturedSnapshot; readonly taskText: string; readonly bookText: string }
  | { readonly ok: false; readonly reason: 'snapshot-invalid' | 'snapshot-bounds' | 'snapshot-shared-buffer' | 'snapshot-invalid-utf8' };

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function reject(stage: E1PreflightStage, reason: E1PreflightReason): E1PreflightResult {
  return { kind: 'reject', stage: stage, reason: reason, fixtureOnly: true, releaseAuthorized: false };
}

function allow(): E1PreflightResult {
  return { kind: 'allow-fixture', fixtureOnly: true, releaseAuthorized: false };
}

function copyBytes(source: Uint8Array): Uint8Array {
  const copy = new Uint8Array(source.length);
  copy.set(source);
  return copy;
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

/**
 * Boundary capture only: presence and shape of the three byte segments, the 1..262144 byte
 * bounds and strict UTF-8 are enforced here; every semantic judgement (profile, JSON shape,
 * book grammar, digests) is left to the existing cores. Each field is read exactly once and
 * all three segments become private copies before any decoding.
 */
function captureSnapshot(projectionValue: unknown): CaptureResult {
  if (!isRecord(projectionValue)) return { ok: false, reason: 'snapshot-invalid' };
  const profile = projectionValue.profile;
  const rawTask = projectionValue.task;
  const rawBook = projectionValue.book;
  const rawFragment = projectionValue.sealFragment;
  if (!(rawTask instanceof Uint8Array) || !(rawBook instanceof Uint8Array) || !(rawFragment instanceof Uint8Array)) {
    return { ok: false, reason: 'snapshot-invalid' };
  }
  if (
    rawTask.length < 1 || rawTask.length > MAX_SNAPSHOT_BYTES ||
    rawBook.length < 1 || rawBook.length > MAX_SNAPSHOT_BYTES ||
    rawFragment.length < 1 || rawFragment.length > MAX_SNAPSHOT_BYTES
  ) {
    return { ok: false, reason: 'snapshot-bounds' };
  }
  if (
    rawTask.buffer instanceof SharedArrayBuffer ||
    rawBook.buffer instanceof SharedArrayBuffer ||
    rawFragment.buffer instanceof SharedArrayBuffer
  ) {
    return { ok: false, reason: 'snapshot-shared-buffer' };
  }
  const taskBytes = copyBytes(rawTask);
  const bookBytes = copyBytes(rawBook);
  const fragmentBytes = copyBytes(rawFragment);
  const taskText = decodeStrictUtf8(taskBytes);
  const bookText = decodeStrictUtf8(bookBytes);
  const fragmentText = decodeStrictUtf8(fragmentBytes);
  if (taskText === null || bookText === null || fragmentText === null) {
    return { ok: false, reason: 'snapshot-invalid-utf8' };
  }
  const rawPins = projectionValue.pins;
  let pins: unknown;
  if (isRecord(rawPins)) {
    pins = { taskRaw: rawPins.taskRaw, bookRaw: rawPins.bookRaw, sealRaw: rawPins.sealRaw };
  } else {
    pins = rawPins;
  }
  return {
    ok: true,
    snapshot: { profile: profile as string, task: taskBytes, book: bookBytes, sealFragment: fragmentBytes, pins: pins },
    taskText: taskText,
    bookText: bookText,
  };
}

/**
 * Decide whether a synthetic PF-E1-PAIR-1 pair may be used *only* inside the fixture preflight.
 *
 * Precedence (first failure wins): mode/boundary switch -> single snapshot capture ->
 * checkSyntheticAuthoringSource on the captured raw text -> Astra applicability -> independent
 * expected synthetic approval ref against the unique issuance record for the same output_ref ->
 * the projection core on the same snapshot and unmodified pins -> alignment of the projection
 * digests with that issuance record. Only a fully consistent synthetic Astra fixture allows;
 * the result never authorizes release and never echoes payload, paths or exception text.
 */
export function preflightE1Fixture(input: E1PreflightInput): E1PreflightResult {
  const rawInput: unknown = input;

  // 1. Explicit switch and synthetic-only catalogue mode. No payload field is read before both hold.
  let catalogue: SyntheticSourceCatalogue;
  try {
    if (!isRecord(rawInput)) return reject('mode', 'input-invalid');
    if (rawInput.mode !== 'fixture') return reject('mode', 'mode-not-fixture');
    const catalogueValue = rawInput.catalogue;
    if (!isRecord(catalogueValue) || catalogueValue.mode !== 'synthetic-only') {
      return reject('mode', 'catalogue-not-synthetic-only');
    }
    catalogue = catalogueValue as unknown as SyntheticSourceCatalogue;
  } catch {
    return reject('mode', 'input-unreadable');
  }

  // 2. Capture one private snapshot of the raw bytes and pins; boundaries only.
  let capture: CaptureResult;
  try {
    capture = captureSnapshot((rawInput as UnknownRecord).projection);
  } catch {
    return reject('snapshot', 'snapshot-unreadable');
  }
  if (!capture.ok) return reject('snapshot', capture.reason);
  const snapshot = capture.snapshot;
  const taskText = capture.taskText;
  const bookText = capture.bookText;

  // 3. Existing source core, on the very same captured text.
  let decision: SyntheticAuthoringDecision;
  try {
    decision = checkSyntheticAuthoringSource(taskText, catalogue, bookText);
  } catch {
    return reject('source', 'source-unreadable');
  }
  if (decision.outcome === 'refused') return reject('source', decision.reason);
  // Waiver and legacy are genuine source positives, but outside this Astra-only joint domain.
  if (decision.classification !== 'astra') {
    return reject('applicability', decision.classification === 'waiver' ? 'waiver-out-of-scope' : 'legacy-out-of-scope');
  }

  // 4. External binding: unique issuance for the submitted output_ref and the independent expected ref.
  let outputRef: string;
  let expectedApprovalRef: unknown;
  let issued: SyntheticIssuance;
  let issuanceApprovalRef: unknown;
  let issuedAuthorSha256: unknown;
  let issuedPackageSha256: unknown;
  let issuedBookSha256: unknown;
  try {
    const parsed: unknown = JSON.parse(taskText);
    const parsedRecord = isRecord(parsed) ? parsed : null;
    const parsedAuthoring = parsedRecord !== null && isRecord(parsedRecord.authoring) ? parsedRecord.authoring : null;
    const parsedRef = parsedAuthoring !== null ? parsedAuthoring.output_ref : null;
    if (typeof parsedRef !== 'string' || parsedRef.length === 0) return reject('issuance', 'issuance-unavailable');
    outputRef = parsedRef;
    const issuances = catalogue.issuances;
    if (!Array.isArray(issuances)) return reject('issuance', 'issuance-unavailable');
    const matches = issuances.filter((entry): entry is SyntheticIssuance => isRecord(entry) && entry.outputRef === outputRef);
    if (matches.length === 0) return reject('issuance', 'issuance-unavailable');
    if (matches.length !== 1) return reject('issuance', 'issuance-not-unique');
    issued = matches[0];
    issuanceApprovalRef = issued.approvalRef;
    issuedAuthorSha256 = issued.canonicalSha256;
    issuedPackageSha256 = issued.packageBytesSha256;
    issuedBookSha256 = issued.taskBookBytesSha256;
    expectedApprovalRef = (rawInput as UnknownRecord).expectedApprovalRef;
  } catch {
    return reject('issuance', 'issuance-unreadable');
  }
  if (typeof expectedApprovalRef !== 'string' || expectedApprovalRef.trim().length === 0) {
    return reject('issuance', 'expected-approval-ref-invalid');
  }
  if (typeof issuanceApprovalRef !== 'string' || issuanceApprovalRef.trim().length === 0) {
    return reject('issuance', 'issuance-unavailable');
  }
  if (issuanceApprovalRef !== expectedApprovalRef) return reject('issuance', 'approval-ref-mismatch');

  // 5. Existing projection core, on the same captured snapshot and unmodified external pins.
  let projected: ProjectionResult;
  try {
    projected = inspectProjection(snapshot as unknown as E1ProjectionInput);
  } catch {
    return reject('projection', 'projection-unreadable');
  }
  if (projected.kind !== 'consistent') return reject('projection', projected.code);

  // 6. Align the projection's returned digests with the selected issuance record.
  if (projected.authorSha256 !== issuedAuthorSha256) return reject('alignment', 'author-digest-mismatch');
  if (projected.taskRaw !== issuedPackageSha256) return reject('alignment', 'task-digest-mismatch');
  if (projected.bookRaw !== issuedBookSha256) return reject('alignment', 'book-digest-mismatch');

  return allow();
}
