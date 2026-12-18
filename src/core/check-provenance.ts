/**
 * Pure CR-16 (independent review records) & CR-17 (cross-task role/session/lineage provenance).
 *
 * No filesystem, git or process access here; the command layer reads the provenance
 * manifest, verifies raw SHA-256 of external source files inside the trust root,
 * reads `readAgentRunRecords(repo, true)`, and passes snapshots into this module.
 */

import type { AgentRunEntry } from './agent-runs.ts';
import type { CheckContract, CheckEvidenceVerdict } from './check-contract.ts';
import { contractFinding } from './check-contract.ts';
import { makeFinding } from './findings.ts';
import type { Finding } from './findings.ts';
import type { CheckResultOutcome, CheckResultRow, CheckResultState } from './receipt.ts';

export type AttemptKind = 'flow-run' | 'session' | 'human';
export type ReviewDecision = 'confirm' | 'reject' | 'unverified';
export type IndependenceVerdict = 'independent' | 'unverified' | 'conflict';

export interface ProvenanceSourceEntry {
  id: string;
  path: string;
  sha256: string;
}

export interface ProvenanceSourceSnapshot {
  id: string;
  path: string;
  declaredSha256: string;
  state: 'ok' | 'missing' | 'symlink' | 'outside' | 'hash-mismatch' | 'unreadable';
  actualSha256?: string;
  content?: string;
}

export interface ProvenanceAttempt {
  actorRef: string;
  kind: AttemptKind;
  taskId: string;
  role: string;
  seat: string;
  executor: string;
  principalRef: string | null;
  sessionRef: string | null;
  parentSessionRef: string | null;
  contextFrom: string[];
  blindInputRef: string | null;
  sourceRef: string;
  runId?: string;
  attempt?: number;
  actualModel?: string | null;
}

export interface ProvenanceReviewRecord {
  reviewRef: string;
  checkId: string;
  criterionId: string;
  caseId: string;
  actorRef: string;
  evidencePath: string;
  evidenceBlob: string;
  locator: string;
  observed: string;
  counterEvidence: string;
  decision: ReviewDecision;
  objectVersion?: string;
  sourceRef?: string;
}

export interface ProvenanceManifest {
  schemaVersion: 1;
  taskId: string;
  setupSha: string;
  planVersion: number;
  sealSha256?: string | null;
  objectVersion: string;
  inventoryRef: string;
  closed: boolean;
  relatedTaskIds: string[];
  attempts: ProvenanceAttempt[];
  reviews: ProvenanceReviewRecord[];
  sources: ProvenanceSourceEntry[];
  unrelatedInvalidLedgerCount?: number;
}

export type ManifestLoadState =
  | { state: 'missing'; path: string; reason: string }
  | { state: 'untrusted'; path: string; reason: string }
  | { state: 'unreadable'; path: string; reason: string }
  | { state: 'ok'; path: string; raw: unknown; sourceSnapshots: ReadonlyMap<string, ProvenanceSourceSnapshot> };

export interface SealedReviewReceipt {
  base: string;
  commit: string;
  path: string;
  blob: string;
  sha256: string;
}

export type ReviewReplayEvidence =
  | { state: 'unverified'; reasonCode: string }
  | {
      state: 'verified';
      executionRef: string;
      executionSha256: string;
      command: string;
      exitCode: number;
      outputRef: string;
      outputPath: string;
      outputSha256: string;
      line: number;
    };

export interface CheckCoverageBinding {
  schemaVersion: 1;
  taskId: string;
  planVersion: number;
  setupSha: string;
  objectVersion: string | null;
  sealSha256?: string;
  manifestPath?: string;
  manifestClosed?: boolean;
  receipt?: SealedReviewReceipt;
}

export interface CheckCoverageItem {
  criterionId: string;
  checkId: string;
  state: CheckResultState | 'missing';
  outcome: CheckResultOutcome;
  evidencePath: string | null;
  executorRef: string | null;
  reviewerRef: string | null;
  independence: IndependenceVerdict;
  /** Facts only. A verified output line does not establish reviewer independence. */
  replay?: ReviewReplayEvidence;
  reasonCodes: string[];
}

export interface AttemptConsidered {
  taskId: string;
  attemptKey: string;
  actorRef: string | null;
  kind: AttemptKind | 'ledger-only';
  role: string;
  seat: string | null;
  executor: string | null;
  actualModel: string | null;
  sourceState: 'verified' | 'unverified' | 'conflict';
  exitCode: number | null;
  failure: string | null;
  reasons: string[];
}

export interface CheckCoverageReport {
  binding: CheckCoverageBinding;
  items: CheckCoverageItem[];
  attemptsConsidered: AttemptConsidered[];
}

export interface EvaluateCheckProvenanceArgs {
  contract: CheckContract;
  taskId: string;
  setupSha: string;
  objectVersion: string;
  dispatchSealSha256?: string;
  receiptPath: string;
  sealedReceipt?: SealedReviewReceipt;
  resultLine?: number;
  rowByCheckId: ReadonlyMap<string, CheckResultRow>;
  invalidCheckIds: ReadonlySet<string>;
  cr14ReasonCodesByCheckId: ReadonlyMap<string, readonly string[]>;
  evidenceVerdicts: ReadonlyMap<string, CheckEvidenceVerdict>;
  manifestState: ManifestLoadState;
  ledger: { records: readonly AgentRunEntry[]; invalid: number };
}

export interface EvaluateCheckProvenanceOutput {
  findings: Finding[];
  items: CheckCoverageItem[];
  attemptsConsidered: AttemptConsidered[];
  manifestClosed: boolean;
}

const MANIFEST_KEYS = new Set([
  'schemaVersion',
  'taskId',
  'setupSha',
  'planVersion',
  'sealSha256',
  'objectVersion',
  'inventoryRef',
  'closed',
  'relatedTaskIds',
  'attempts',
  'reviews',
  'sources',
  'unrelatedInvalidLedgerCount',
]);

const ATTEMPT_KEYS = new Set([
  'actorRef',
  'kind',
  'taskId',
  'role',
  'seat',
  'executor',
  'principalRef',
  'sessionRef',
  'parentSessionRef',
  'contextFrom',
  'blindInputRef',
  'sourceRef',
  'runId',
  'attempt',
  'actualModel',
]);

const REVIEW_KEYS = new Set([
  'reviewRef',
  'checkId',
  'criterionId',
  'caseId',
  'actorRef',
  'evidencePath',
  'evidenceBlob',
  'locator',
  'observed',
  'counterEvidence',
  'decision',
  'objectVersion',
  'sourceRef',
]);

const SOURCE_KEYS = new Set(['id', 'path', 'sha256']);
const GENERIC_REVIEW_TEXT = new Set([
  'ok',
  'pass',
  'passed',
  'confirmed',
  'todo',
  'tbd',
  'n/a',
  'na',
  'none',
  '无',
  '无新增',
  '已看过',
  '已核验',
  '通过',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyStr(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (value.trim() === '' || value !== value.trim()) return undefined;
  return value;
}

function nonBlankText(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value.trim();
}

function nullableString(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === null) return { ok: true, value: null };
  if (typeof value === 'string' && value.trim() !== '') return { ok: true, value: value.trim() };
  return { ok: false };
}

function isSubstantiveText(value: string): boolean {
  const normalized = value.trim().replace(/[。.!！;；]+$/, '').trim().toLowerCase();
  return normalized !== '' && !GENERIC_REVIEW_TEXT.has(normalized);
}

function parseSourceEntry(raw: unknown, index: number): { ok: true; entry: ProvenanceSourceEntry } | { ok: false; reason: string } {
  if (!isPlainObject(raw)) return { ok: false, reason: `sources[${index}] must be an object` };
  for (const key of Object.keys(raw)) {
    if (!SOURCE_KEYS.has(key)) return { ok: false, reason: `sources[${index}] has unknown field "${key}"` };
  }
  const id = nonEmptyStr(raw.id);
  const path = nonEmptyStr(raw.path);
  const sha256 = typeof raw.sha256 === 'string' && /^[0-9a-f]{64}$/.test(raw.sha256) ? raw.sha256 : undefined;
  if (id === undefined || path === undefined || sha256 === undefined) {
    return { ok: false, reason: `sources[${index}] requires non-empty id, path and 64-hex sha256` };
  }
  if (path.startsWith('/') || path.includes('\\') || path.includes('\0') || path.split('/').includes('..')) {
    return { ok: false, reason: `sources[${index}].path "${path}" must stay relative to sources root` };
  }
  return { ok: true, entry: { id, path, sha256 } };
}

function parseManifest(
  raw: unknown,
  expected: { taskId: string; setupSha: string; planVersion: number; objectVersion: string; dispatchSealSha256?: string },
): { ok: true; manifest: ProvenanceManifest } | { ok: false; reason: string } {
  if (!isPlainObject(raw)) return { ok: false, reason: 'provenance manifest root must be a JSON object' };
  for (const key of Object.keys(raw)) {
    if (!MANIFEST_KEYS.has(key)) return { ok: false, reason: `manifest has unknown field "${key}"` };
  }
  if (raw.schemaVersion !== 1) return { ok: false, reason: 'manifest schemaVersion must be 1' };
  if (raw.taskId !== expected.taskId) return { ok: false, reason: `manifest taskId "${String(raw.taskId)}" does not match "${expected.taskId}"` };
  if (raw.setupSha !== expected.setupSha) return { ok: false, reason: `manifest setupSha "${String(raw.setupSha)}" does not match setup "${expected.setupSha}"` };
  if (raw.planVersion !== expected.planVersion) return { ok: false, reason: `manifest planVersion ${String(raw.planVersion)} does not match ${expected.planVersion}` };
  if (raw.objectVersion !== expected.objectVersion) return { ok: false, reason: `manifest objectVersion "${String(raw.objectVersion)}" does not match "${expected.objectVersion}"` };

  if (expected.dispatchSealSha256 !== undefined && raw.sealSha256 !== expected.dispatchSealSha256) {
    return { ok: false, reason: `manifest sealSha256 does not match dispatch_contract.seal_sha256` };
  }

  const inventoryRef = nonEmptyStr(raw.inventoryRef);
  if (inventoryRef === undefined) return { ok: false, reason: 'manifest inventoryRef must be a non-empty string' };
  if (typeof raw.closed !== 'boolean') return { ok: false, reason: 'manifest closed must be a boolean' };

  if (!Array.isArray(raw.relatedTaskIds) || raw.relatedTaskIds.length === 0) {
    return { ok: false, reason: 'manifest relatedTaskIds must be a non-empty array' };
  }
  const relatedTaskIds: string[] = [];
  const seenTasks = new Set<string>();
  for (let i = 0; i < raw.relatedTaskIds.length; i += 1) {
    const tId = nonEmptyStr(raw.relatedTaskIds[i]);
    if (tId === undefined) return { ok: false, reason: `manifest relatedTaskIds[${i}] must be a non-empty string` };
    if (seenTasks.has(tId)) return { ok: false, reason: `manifest relatedTaskIds duplicates "${tId}"` };
    seenTasks.add(tId);
    relatedTaskIds.push(tId);
  }
  if (!seenTasks.has(expected.taskId)) {
    return { ok: false, reason: `manifest relatedTaskIds must include "${expected.taskId}"` };
  }

  if (!Array.isArray(raw.sources)) return { ok: false, reason: 'manifest sources must be an array' };
  const sources: ProvenanceSourceEntry[] = [];
  const sourceIds = new Set<string>();
  for (let i = 0; i < raw.sources.length; i += 1) {
    const parsedSource = parseSourceEntry(raw.sources[i], i);
    if (!parsedSource.ok) return parsedSource;
    if (sourceIds.has(parsedSource.entry.id)) {
      return { ok: false, reason: `manifest sources duplicates id "${parsedSource.entry.id}"` };
    }
    sourceIds.add(parsedSource.entry.id);
    sources.push(parsedSource.entry);
  }

  if (!Array.isArray(raw.attempts)) return { ok: false, reason: 'manifest attempts must be an array' };
  const attempts: ProvenanceAttempt[] = [];
  const actorRefs = new Set<string>();
  for (let i = 0; i < raw.attempts.length; i += 1) {
    const entry = raw.attempts[i];
    if (!isPlainObject(entry)) return { ok: false, reason: `attempts[${i}] must be an object` };
    for (const key of Object.keys(entry)) {
      if (!ATTEMPT_KEYS.has(key)) return { ok: false, reason: `attempts[${i}] has unknown field "${key}"` };
    }
    const actorRef = nonEmptyStr(entry.actorRef);
    if (actorRef === undefined) return { ok: false, reason: `attempts[${i}].actorRef must be a non-empty string` };
    if (actorRefs.has(actorRef)) return { ok: false, reason: `attempts[${i}].actorRef duplicates "${actorRef}"` };
    actorRefs.add(actorRef);

    if (entry.kind !== 'flow-run' && entry.kind !== 'session' && entry.kind !== 'human') {
      return { ok: false, reason: `attempts[${i}].kind must be flow-run, session or human` };
    }
    const tId = nonEmptyStr(entry.taskId);
    const role = nonEmptyStr(entry.role);
    const seat = nonEmptyStr(entry.seat);
    const executor = nonEmptyStr(entry.executor);
    const sourceRef = nonEmptyStr(entry.sourceRef);
    if (tId === undefined || role === undefined || seat === undefined || executor === undefined || sourceRef === undefined) {
      return { ok: false, reason: `attempts[${i}] (${actorRef}) is missing required taskId/role/seat/executor/sourceRef` };
    }
    if (!seenTasks.has(tId)) {
      return { ok: false, reason: `attempts[${i}].taskId "${tId}" is not listed in relatedTaskIds` };
    }

    const principal = nullableString(entry.principalRef);
    const session = nullableString(entry.sessionRef);
    const parentSession = nullableString(entry.parentSessionRef);
    const blindInput = nullableString(entry.blindInputRef);
    if (!principal.ok || !session.ok || !parentSession.ok || !blindInput.ok) {
      return { ok: false, reason: `attempts[${i}] (${actorRef}) principalRef/sessionRef/parentSessionRef/blindInputRef must be non-empty string or null` };
    }

    if (!Array.isArray(entry.contextFrom)) {
      return { ok: false, reason: `attempts[${i}].contextFrom must be an array` };
    }
    const contextFrom: string[] = [];
    for (const ref of entry.contextFrom) {
      const s = nonEmptyStr(ref);
      if (s === undefined) return { ok: false, reason: `attempts[${i}].contextFrom entries must be non-empty strings` };
      contextFrom.push(s);
    }

    let runId: string | undefined;
    let attemptNum: number | undefined;
    if (entry.kind === 'flow-run') {
      runId = nonEmptyStr(entry.runId);
      if (runId === undefined) return { ok: false, reason: `attempts[${i}] (${actorRef}) kind=flow-run requires runId` };
      if (typeof entry.attempt !== 'number' || !Number.isInteger(entry.attempt) || entry.attempt < 1) {
        return { ok: false, reason: `attempts[${i}] (${actorRef}) kind=flow-run requires integer attempt >= 1` };
      }
      attemptNum = entry.attempt;
    }

    let actualModel: string | null | undefined;
    if (Object.hasOwn(entry, 'actualModel')) {
      const m = nullableString(entry.actualModel);
      if (!m.ok) return { ok: false, reason: `attempts[${i}] (${actorRef}) actualModel must be non-empty string or null` };
      actualModel = m.value;
    }

    attempts.push({
      actorRef,
      kind: entry.kind,
      taskId: tId,
      role,
      seat,
      executor,
      principalRef: principal.value,
      sessionRef: session.value,
      parentSessionRef: parentSession.value,
      contextFrom,
      blindInputRef: blindInput.value,
      sourceRef,
      ...(runId !== undefined ? { runId } : {}),
      ...(attemptNum !== undefined ? { attempt: attemptNum } : {}),
      ...(actualModel !== undefined ? { actualModel } : {}),
    });
  }

  if (!Array.isArray(raw.reviews)) return { ok: false, reason: 'manifest reviews must be an array' };
  const reviews: ProvenanceReviewRecord[] = [];
  const seenReviewRefs = new Set<string>();
  for (let i = 0; i < raw.reviews.length; i += 1) {
    const entry = raw.reviews[i];
    if (!isPlainObject(entry)) return { ok: false, reason: `reviews[${i}] must be an object` };
    for (const key of Object.keys(entry)) {
      if (!REVIEW_KEYS.has(key)) return { ok: false, reason: `reviews[${i}] has unknown field "${key}"` };
    }
    const reviewRef = nonEmptyStr(entry.reviewRef);
    if (reviewRef === undefined) return { ok: false, reason: `reviews[${i}].reviewRef must be a non-empty string` };
    if (seenReviewRefs.has(reviewRef)) return { ok: false, reason: `reviews duplicates reviewRef "${reviewRef}"` };
    seenReviewRefs.add(reviewRef);

    const checkId = nonEmptyStr(entry.checkId);
    const criterionId = nonEmptyStr(entry.criterionId);
    const caseId = nonEmptyStr(entry.caseId);
    const actorRef = nonEmptyStr(entry.actorRef);
    const evidencePath = nonEmptyStr(entry.evidencePath);
    const evidenceBlob = typeof entry.evidenceBlob === 'string' && /^[0-9a-f]{40,64}$/.test(entry.evidenceBlob)
      ? entry.evidenceBlob
      : undefined;
    const locator = nonBlankText(entry.locator);
    const observed = nonBlankText(entry.observed);
    const counterEvidence = nonBlankText(entry.counterEvidence);
    const decision =
      entry.decision === 'confirm' || entry.decision === 'reject' || entry.decision === 'unverified'
        ? entry.decision
        : undefined;

    if (
      checkId === undefined ||
      criterionId === undefined ||
      caseId === undefined ||
      actorRef === undefined ||
      evidencePath === undefined ||
      evidenceBlob === undefined ||
      locator === undefined ||
      observed === undefined ||
      counterEvidence === undefined ||
      decision === undefined
    ) {
      return {
        ok: false,
        reason: `reviews[${i}] (${reviewRef}) is missing or has invalid required review fields`,
      };
    }

    let objectVersion: string | undefined;
    if (Object.hasOwn(entry, 'objectVersion') && entry.objectVersion !== undefined) {
      objectVersion = nonEmptyStr(entry.objectVersion);
      if (objectVersion === undefined) return { ok: false, reason: `reviews[${i}] (${reviewRef}) objectVersion must be a non-empty string` };
    }
    let sourceRef: string | undefined;
    if (Object.hasOwn(entry, 'sourceRef') && entry.sourceRef !== undefined) {
      sourceRef = nonEmptyStr(entry.sourceRef);
      if (sourceRef === undefined) return { ok: false, reason: `reviews[${i}] (${reviewRef}) sourceRef must be a non-empty string` };
    }

    reviews.push({
      reviewRef,
      checkId,
      criterionId,
      caseId,
      actorRef,
      evidencePath,
      evidenceBlob,
      locator,
      observed,
      counterEvidence,
      decision,
      ...(objectVersion !== undefined ? { objectVersion } : {}),
      ...(sourceRef !== undefined ? { sourceRef } : {}),
    });
  }

  let unrelatedInvalidLedgerCount: number | undefined;
  if (Object.hasOwn(raw, 'unrelatedInvalidLedgerCount') && raw.unrelatedInvalidLedgerCount !== undefined) {
    if (
      typeof raw.unrelatedInvalidLedgerCount !== 'number' ||
      !Number.isInteger(raw.unrelatedInvalidLedgerCount) ||
      raw.unrelatedInvalidLedgerCount < 0
    ) {
      return { ok: false, reason: 'manifest unrelatedInvalidLedgerCount must be a non-negative integer' };
    }
    unrelatedInvalidLedgerCount = raw.unrelatedInvalidLedgerCount;
  }

  return {
    ok: true,
    manifest: {
      schemaVersion: 1,
      taskId: expected.taskId,
      setupSha: expected.setupSha,
      planVersion: expected.planVersion,
      ...(Object.hasOwn(raw, 'sealSha256') ? { sealSha256: raw.sealSha256 as string | null } : {}),
      objectVersion: expected.objectVersion,
      inventoryRef,
      closed: raw.closed,
      relatedTaskIds,
      attempts,
      reviews,
      sources,
      ...(unrelatedInvalidLedgerCount !== undefined ? { unrelatedInvalidLedgerCount } : {}),
    },
  };
}

function tryParseJson(text: string | undefined): Record<string, unknown> | undefined {
  if (text === undefined) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return isPlainObject(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function verifySourceSnapshot(
  sourceSnapshots: ReadonlyMap<string, ProvenanceSourceSnapshot>,
  id: string,
): { ok: true; snap: ProvenanceSourceSnapshot } | { ok: false; reason: string } {
  const snap = sourceSnapshots.get(id);
  if (snap === undefined) {
    return { ok: false, reason: `sourceRef "${id}" is not declared in manifest.sources[]` };
  }
  if (snap.state !== 'ok') {
    return { ok: false, reason: `source "${id}" (${snap.path}) is invalid: ${snap.state}` };
  }
  return { ok: true, snap };
}

/**
 * The collector records a completed read-only replay outside the delivery tree.
 * Nothing here launches, expands or interprets the recorded command. Its binding
 * is separate from CR-17's verdict about who produced/reviewed it.
 */
function verifyReviewReplay(
  args: EvaluateCheckProvenanceArgs,
  review: ProvenanceReviewRecord,
  evidence: CheckEvidenceVerdict | undefined,
  expectedCaseId: string,
): ReviewReplayEvidence {
  const unknown = (reasonCode: string): ReviewReplayEvidence => ({ state: 'unverified', reasonCode });
  if (args.contract.reviewReplay !== 'required') return unknown('REVIEW_REPLAY_NOT_REQUIRED');
  if (review.caseId !== expectedCaseId) return unknown('REPLAY_CHECK_CASE_MISMATCH');
  if (args.sealedReceipt === undefined) return unknown('REPLAY_RECEIPT_UNAVAILABLE');
  if (args.manifestState.state !== 'ok' || review.sourceRef === undefined) return unknown('REPLAY_EXECUTION_UNAVAILABLE');
  if (evidence?.evidenceBlob === undefined) return unknown('REPLAY_EVIDENCE_UNAVAILABLE');
  const snapshots = args.manifestState.sourceSnapshots;
  const execution = verifySourceSnapshot(snapshots, review.sourceRef);
  if (!execution.ok) return unknown('REPLAY_EXECUTION_UNAVAILABLE');
  const record = tryParseJson(execution.snap.content);
  if (record === undefined || record.schemaVersion !== 1 || record.state !== 'executed') {
    return unknown('REPLAY_EXECUTION_INVALID');
  }
  const receipt = args.sealedReceipt;
  const expected = {
    taskId: args.taskId,
    planVersion: args.contract.planVersion,
    ...(args.dispatchSealSha256 !== undefined ? { sealSha256: args.dispatchSealSha256 } : {}),
    actorRef: review.actorRef,
    reviewRef: review.reviewRef,
    checkId: review.checkId,
    criterionId: review.criterionId,
    caseId: review.caseId,
    base: receipt.base,
    objectVersion: args.objectVersion,
    receiptCommit: receipt.commit,
    receiptPath: receipt.path,
    receiptBlob: receipt.blob,
    evidencePath: review.evidencePath,
    evidenceBlob: evidence.evidenceBlob,
  };
  if (Object.entries(expected).some(([key, value]) => record[key] !== value)) {
    return unknown('REPLAY_VERSION_OR_ID_MISMATCH');
  }
  const command = nonEmptyStr(record.command);
  const exitCode = record.exitCode;
  if (command === undefined || !isSubstantiveText(command) || command.includes('\0') ||
      typeof exitCode !== 'number' || !Number.isSafeInteger(exitCode) || exitCode < 0 ||
      (review.decision === 'confirm' && exitCode !== 0)) {
    return unknown('REPLAY_COMMAND_OR_EXIT_INVALID');
  }
  const outputRef = nonEmptyStr(record.outputRef);
  if (outputRef === undefined || outputRef === review.sourceRef) return unknown('REPLAY_OUTPUT_UNAVAILABLE');
  const output = verifySourceSnapshot(snapshots, outputRef);
  if (!output.ok || output.snap.content === undefined || output.snap.path === execution.snap.path) {
    return unknown('REPLAY_OUTPUT_UNAVAILABLE');
  }
  if (record.outputSha256 !== output.snap.declaredSha256) return unknown('REPLAY_OUTPUT_DIGEST_MISMATCH');
  const line = record.outputLine;
  if (typeof line !== 'number' || !Number.isSafeInteger(line) || line < 1 ||
      output.snap.content.split(/\r?\n/)[line - 1] !== review.observed) {
    return unknown('REPLAY_OUTPUT_LINE_MISMATCH');
  }
  return {
    state: 'verified', executionRef: execution.snap.id, executionSha256: execution.snap.declaredSha256,
    command, exitCode, outputRef, outputPath: output.snap.path, outputSha256: output.snap.declaredSha256, line,
  };
}

function checkSourceMetadataConsistency(
  attempt: ProvenanceAttempt,
  sourceJson: Record<string, unknown> | undefined,
): string | undefined {
  if (sourceJson === undefined) return undefined;
  if (typeof sourceJson.sessionRef === 'string' && attempt.sessionRef !== null && sourceJson.sessionRef !== attempt.sessionRef) {
    return `attempt "${attempt.actorRef}" sessionRef "${attempt.sessionRef}" contradicts sourceRef sessionRef "${sourceJson.sessionRef}"`;
  }
  if (Object.hasOwn(sourceJson, 'parentSessionRef')) {
    if (sourceJson.parentSessionRef !== attempt.parentSessionRef) {
      return `attempt "${attempt.actorRef}" parentSessionRef "${String(attempt.parentSessionRef)}" contradicts sourceRef parentSessionRef "${String(sourceJson.parentSessionRef)}"`;
    }
  }
  if (typeof sourceJson.actualModel === 'string' && attempt.actualModel !== null && attempt.actualModel !== undefined && sourceJson.actualModel !== attempt.actualModel) {
    return `attempt "${attempt.actorRef}" actualModel "${attempt.actualModel}" contradicts sourceRef actualModel "${sourceJson.actualModel}"`;
  }
  if (typeof sourceJson.principalRef === 'string' && attempt.principalRef !== null && sourceJson.principalRef !== attempt.principalRef) {
    return `attempt "${attempt.actorRef}" principalRef "${attempt.principalRef}" contradicts sourceRef principalRef "${sourceJson.principalRef}"`;
  }
  if (typeof sourceJson.role === 'string' && sourceJson.role !== attempt.role) {
    return `attempt "${attempt.actorRef}" role "${attempt.role}" contradicts sourceRef role "${sourceJson.role}"`;
  }
  return undefined;
}

function isDispatcherLeadParent(
  parentRef: string,
  sourceJson: Record<string, unknown> | undefined,
): boolean {
  if (sourceJson === undefined) return false;
  return (
    sourceJson.dispatcherOnly === true &&
    sourceJson.parentSessionRef === parentRef &&
    sourceJson.noImplContext === true
  );
}

/**
 * Evaluate CR-16 (review records) and CR-17 (cross-task attempts, ledger reconciliation,
 * lineage graph, same-model blind-input verification) and produce the final `checkCoverage` items
 * and `attemptsConsidered` table.
 */
export function evaluateCheckProvenance(args: EvaluateCheckProvenanceArgs): EvaluateCheckProvenanceOutput {
  const findings: Finding[] = [];
  const attemptsConsidered: AttemptConsidered[] = [];
  const items: CheckCoverageItem[] = [];

  const pushCr16 = (message: string, hint: string): void => {
    findings.push(contractFinding('CR-16', message, hint, args.receiptPath, args.resultLine));
  };
  const pushCr17 = (message: string, hint: string): void => {
    findings.push(contractFinding('CR-17', message, hint, args.receiptPath, args.resultLine));
  };

  let manifest: ProvenanceManifest | undefined;
  const globalUnverifiedReasons: Array<{ code: string; message: string; hint: string }> = [];

  if (args.manifestState.state !== 'ok') {
    const code =
      args.manifestState.state === 'missing'
        ? 'MANIFEST_MISSING'
        : args.manifestState.state === 'untrusted'
          ? 'MANIFEST_UNTRUSTED'
          : 'MANIFEST_UNREADABLE';
    globalUnverifiedReasons.push({
      code,
      message: `independent provenance manifest unavailable (${args.manifestState.path}): ${args.manifestState.reason}`,
      hint: 'Ensure the owner-approved provenance manifest exists outside the repository and matches facts.head.',
    });
  } else {
    const parsed = parseManifest(args.manifestState.raw, {
      taskId: args.taskId,
      setupSha: args.setupSha,
      planVersion: args.contract.planVersion,
      objectVersion: args.objectVersion,
      ...(args.dispatchSealSha256 !== undefined ? { dispatchSealSha256: args.dispatchSealSha256 } : {}),
    });
    if (!parsed.ok) {
      globalUnverifiedReasons.push({
        code: 'MANIFEST_INVALID',
        message: `provenance manifest "${args.manifestState.path}" failed validation: ${parsed.reason}`,
        hint: 'Fix the provenance manifest bindings and schema.',
      });
    } else {
      manifest = parsed.manifest;
      if (!manifest.closed) {
        globalUnverifiedReasons.push({
          code: 'MANIFEST_NOT_CLOSED',
          message: `provenance manifest "${args.manifestState.path}" is not closed (closed=false)`,
          hint: 'Close the delivery provenance inventory after collecting all related tasks and attempts.',
        });
      }
      const invCheck = verifySourceSnapshot(args.manifestState.sourceSnapshots, manifest.inventoryRef);
      if (!invCheck.ok) {
        globalUnverifiedReasons.push({
          code: 'INVENTORY_UNVERIFIED',
          message: `provenance inventoryRef invalid: ${invCheck.reason}`,
          hint: 'Provide a verified source file for inventoryRef inside the provenance trust root.',
        });
      } else {
        const invJson = tryParseJson(invCheck.snap.content);
        if (invJson !== undefined && Array.isArray(invJson.relatedTaskIds)) {
          const invTasks = new Set(invJson.relatedTaskIds.filter((v): v is string => typeof v === 'string'));
          const missingFromManifest = [...invTasks].filter((id) => !manifest!.relatedTaskIds.includes(id));
          if (missingFromManifest.length > 0) {
            globalUnverifiedReasons.push({
              code: 'INVENTORY_SCOPE_MISMATCH',
              message: `inventory source lists relatedTaskIds missing from manifest: ${missingFromManifest.join(', ')}`,
              hint: 'Include every task from the independent dispatch inventory in manifest.relatedTaskIds.',
            });
          }
        }
      }
    }
  }

  // --- Ledger reconciliation across all related tasks ---
  const scopeTaskIds = new Set(manifest?.relatedTaskIds ?? [args.taskId]);
  const scopedLedgerRows = args.ledger.records.filter((record) => scopeTaskIds.has(record.taskId));
  const ledgerByKey = new Map<string, AgentRunEntry[]>();
  for (const row of scopedLedgerRows) {
    const key = `${row.taskId}\0${row.runId}\0${row.attempt}`;
    const list = ledgerByKey.get(key);
    if (list === undefined) ledgerByKey.set(key, [row]);
    else list.push(row);
  }

  if (args.ledger.invalid > 0) {
    const provenUnrelated =
      manifest !== undefined &&
      manifest.unrelatedInvalidLedgerCount === args.ledger.invalid &&
      globalUnverifiedReasons.every((r) => r.code !== 'INVENTORY_UNVERIFIED' && r.code !== 'MANIFEST_NOT_CLOSED');
    if (provenUnrelated) {
      findings.push(
        makeFinding(
          'CR-17',
          'warning',
          `dispatch ledger contains ${args.ledger.invalid} invalid line(s) proven unrelated to this delivery by inventoryRef`,
          'Clean or archive corrupt historical ledger lines outside this delivery.',
          { path: args.receiptPath, ...(args.resultLine !== undefined ? { line: args.resultLine } : {}) },
        ),
      );
    } else {
      globalUnverifiedReasons.push({
        code: 'LEDGER_INVALID_UNBOUNDED',
        message: `dispatch ledger has ${args.ledger.invalid} invalid line(s) with no independent proof bounding them away from this delivery`,
        hint: 'Provide independent provenance bounding the invalid ledger lines or repair the corrupt entries.',
      });
    }
  }

  const conflictingLedgerKeys = new Set<string>();
  for (const [key, rows] of ledgerByKey.entries()) {
    if (rows.length > 1) {
      conflictingLedgerKeys.add(key);
      const first = rows[0]!;
      globalUnverifiedReasons.push({
        code: 'LEDGER_KEY_CONFLICT',
        message: `dispatch ledger has ${rows.length} conflicting records for (${first.taskId}, ${first.runId}, attempt ${first.attempt})`,
        hint: 'Reconcile conflicting ledger entries before certifying provenance.',
      });
    }
  }

  // Track per-attempt provenance verification status
  const attemptReasons = new Map<string, string[]>();
  const attemptSourceState = new Map<string, 'verified' | 'unverified' | 'conflict'>();
  const attemptsByActorRef = new Map<string, ProvenanceAttempt>();
  const attemptsBySessionRef = new Map<string, ProvenanceAttempt[]>();
  const matchedLedgerKeys = new Set<string>();

  if (manifest !== undefined && args.manifestState.state === 'ok') {
    for (const attempt of manifest.attempts) {
      attemptsByActorRef.set(attempt.actorRef, attempt);
      if (attempt.sessionRef !== null) {
        const list = attemptsBySessionRef.get(attempt.sessionRef);
        if (list === undefined) attemptsBySessionRef.set(attempt.sessionRef, [attempt]);
        else list.push(attempt);
      }

      const reasons: string[] = [];
      let state: 'verified' | 'unverified' | 'conflict' = 'verified';

      const srcRes = verifySourceSnapshot(args.manifestState.sourceSnapshots, attempt.sourceRef);
      let srcJson: Record<string, unknown> | undefined;
      if (!srcRes.ok) {
        state = 'unverified';
        reasons.push(`SOURCE_REF_INVALID:${srcRes.reason}`);
      } else {
        srcJson = tryParseJson(srcRes.snap.content);
        const contradiction = checkSourceMetadataConsistency(attempt, srcJson);
        if (contradiction !== undefined) {
          state = 'unverified';
          reasons.push(`SOURCE_CONTRADICTION:${contradiction}`);
        }
      }

      if (attempt.kind !== 'human') {
        if (attempt.sessionRef === null) {
          state = 'unverified';
          reasons.push('MISSING_SESSION_REF');
        }
        if (attempt.actualModel === null || attempt.actualModel === undefined) {
          state = 'unverified';
          reasons.push('MISSING_ACTUAL_MODEL');
        }
      } else if (attempt.principalRef === null) {
        state = 'unverified';
        reasons.push('MISSING_PRINCIPAL_REF');
      }

      let exitCode: number | null = null;
      let failure: string | null = null;

      if (attempt.kind === 'flow-run') {
        const key = `${attempt.taskId}\0${attempt.runId!}\0${attempt.attempt!}`;
        const ledgerRows = ledgerByKey.get(key);
        if (ledgerRows === undefined || ledgerRows.length === 0) {
          state = 'unverified';
          reasons.push('MANIFEST_FLOW_RUN_MISSING_FROM_LEDGER');
        } else {
          matchedLedgerKeys.add(key);
          if (conflictingLedgerKeys.has(key)) {
            state = 'conflict';
            reasons.push('LEDGER_KEY_CONFLICT');
          } else {
            const row = ledgerRows[0]!;
            exitCode = row.exitCode;
            failure = row.failure;
            if (row.role !== attempt.role || row.executor !== attempt.executor) {
              state = 'unverified';
              reasons.push('LEDGER_ROLE_EXECUTOR_MISMATCH');
            }
            if (row.modelName !== undefined && attempt.actualModel !== null && attempt.actualModel !== undefined && row.modelName !== attempt.actualModel) {
              state = 'unverified';
              reasons.push('LEDGER_ACTUAL_MODEL_MISMATCH');
            }
            if (row.modelName === undefined && (attempt.actualModel === null || attempt.actualModel === undefined)) {
              state = 'unverified';
              reasons.push('ONLY_LOCAL_MODEL_ALIAS');
            }
          }
        }
      }

      if (attempt.kind === 'flow-run' && attempt.runId !== undefined && attempt.attempt !== undefined) {
        // Attempt key matches the spec `(taskId, runId, attempt)`.
      }

      attemptReasons.set(attempt.actorRef, reasons);
      attemptSourceState.set(attempt.actorRef, state);
      attemptsConsidered.push({
        taskId: attempt.taskId,
        attemptKey:
          attempt.kind === 'flow-run'
            ? `${attempt.taskId}:${attempt.runId}:${attempt.attempt}`
            : attempt.actorRef,
        actorRef: attempt.actorRef,
        kind: attempt.kind,
        role: attempt.role,
        seat: attempt.seat,
        executor: attempt.executor,
        actualModel: attempt.actualModel ?? null,
        sourceState: state,
        exitCode,
        failure,
        reasons,
      });

      if (reasons.length > 0 && state === 'unverified') {
        globalUnverifiedReasons.push({
          code: reasons[0]!.split(':')[0]!,
          message: `attempt "${attempt.actorRef}" (${attempt.taskId}) has incomplete/contradictory provenance: ${reasons.join(', ')}`,
          hint: 'Ensure every attempt in manifest.attempts[] matches its sourceRef and the dispatch ledger.',
        });
      }
    }
  }

  // Ledger -> Manifest missing check
  for (const [key, rows] of ledgerByKey.entries()) {
    if (matchedLedgerKeys.has(key)) continue;
    const row = rows[0]!;
    const attemptKey = `${row.taskId}:${row.runId}:${row.attempt}`;
    const conflict = rows.length > 1;
    const reason = conflict ? 'LEDGER_KEY_CONFLICT' : 'LEDGER_ATTEMPT_MISSING_FROM_MANIFEST';
    globalUnverifiedReasons.push({
      code: reason,
      message: `dispatch ledger attempt (${attemptKey}, role=${row.role}, model=${row.modelName ?? row.model}) is missing from provenance manifest`,
      hint: 'Include all attempts (including failed/retried attempts) for all relatedTaskIds in the provenance manifest.',
    });
    attemptsConsidered.push({
      taskId: row.taskId,
      attemptKey,
      actorRef: null,
      kind: 'ledger-only',
      role: row.role,
      seat: null,
      executor: row.executor,
      actualModel: row.modelName ?? null,
      sourceState: conflict ? 'conflict' : 'unverified',
      exitCode: row.exitCode,
      failure: row.failure,
      reasons: [reason],
    });
  }

  // Emit global CR-17 findings (once per global reason)
  const emittedGlobal = new Set<string>();
  for (const gr of globalUnverifiedReasons) {
    const dedupKey = `${gr.code}:${gr.message}`;
    if (emittedGlobal.has(dedupKey)) continue;
    emittedGlobal.add(dedupKey);
    pushCr17(gr.message, gr.hint);
  }

  // Prepare lineage helper over manifest.attempts
  const implementers = (manifest?.attempts ?? []).filter(
    (attempt) => attempt.role === 'builder' || attempt.role === 'ops',
  );
  const implementerActors = new Set(implementers.map((attempt) => attempt.actorRef));
  const implementerSessions = new Set(
    implementers.map((attempt) => attempt.sessionRef).filter((s): s is string => s !== null),
  );

  const reviewsByRef = new Map<string, ProvenanceReviewRecord>();
  for (const rev of manifest?.reviews ?? []) {
    reviewsByRef.set(rev.reviewRef, rev);
  }

  // Lineage walk from an attempt: collects reachable nodes, conflicts, cycles, broken links.
  function analyzeLineage(start: ProvenanceAttempt): {
    reachableImplementers: string[];
    brokenLinks: string[];
    hasCycle: boolean;
  } {
    const reachableImplementers = new Set<string>();
    const brokenLinks: string[] = [];
    let hasCycle = false;

    const visited = new Set<string>();
    const onStack = new Set<string>();

    const visit = (node: ProvenanceAttempt): void => {
      if (onStack.has(node.actorRef)) {
        hasCycle = true;
        return;
      }
      if (visited.has(node.actorRef)) return;
      visited.add(node.actorRef);
      onStack.add(node.actorRef);

      const nextRefs: Array<{ kind: 'parent' | 'context'; ref: string }> = [];
      if (node.parentSessionRef !== null) nextRefs.push({ kind: 'parent', ref: node.parentSessionRef });
      for (const ctxRef of node.contextFrom) nextRefs.push({ kind: 'context', ref: ctxRef });

      for (const edge of nextRefs) {
        const targetByActor = attemptsByActorRef.get(edge.ref);
        const targetsBySession = attemptsBySessionRef.get(edge.ref) ?? [];
        const targets = targetByActor !== undefined ? [targetByActor] : targetsBySession;

        if (targets.length === 0) {
          if (edge.kind === 'parent' && args.manifestState.state === 'ok') {
            const snap = args.manifestState.sourceSnapshots.get(node.sourceRef);
            const srcJson = snap?.state === 'ok' ? tryParseJson(snap.content) : undefined;
            if (isDispatcherLeadParent(edge.ref, srcJson)) {
              continue;
            }
          }
          brokenLinks.push(`${node.actorRef}->${edge.kind}:${edge.ref}`);
          continue;
        }

        for (const target of targets) {
          if (implementerActors.has(target.actorRef) || (target.sessionRef !== null && implementerSessions.has(target.sessionRef))) {
            reachableImplementers.add(target.actorRef);
          }
          visit(target);
        }
      }

      onStack.delete(node.actorRef);
    };

    visit(start);
    return { reachableImplementers: [...reachableImplementers], brokenLinks, hasCycle };
  }

  // Also check whether reviewer is an ancestor of any implementer
  function reviewerIsAncestorOfImpl(rev: ProvenanceAttempt): string[] {
    const hitImpls: string[] = [];
    for (const impl of implementers) {
      const visited = new Set<string>();
      const queue: ProvenanceAttempt[] = [impl];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (visited.has(curr.actorRef)) continue;
        visited.add(curr.actorRef);
        if (curr.parentSessionRef === null) continue;
        if (curr.parentSessionRef === rev.actorRef || (rev.sessionRef !== null && curr.parentSessionRef === rev.sessionRef)) {
          hitImpls.push(impl.actorRef);
          break;
        }
        const pActor = attemptsByActorRef.get(curr.parentSessionRef);
        if (pActor !== undefined) queue.push(pActor);
        for (const pSess of attemptsBySessionRef.get(curr.parentSessionRef) ?? []) queue.push(pSess);
      }
    }
    return hitImpls;
  }

  const usedReviewRefs = new Map<string, string>();
  const globalCodes = globalUnverifiedReasons.map((r) => r.code);

  for (const check of args.contract.checks) {
    const cr14Reasons = [...(args.cr14ReasonCodesByCheckId.get(check.checkId) ?? [])];
    const row = args.rowByCheckId.get(check.checkId);
    const evVerdict = args.evidenceVerdicts.get(check.checkId);

    if (args.invalidCheckIds.has(check.checkId) || row === undefined) {
      items.push({
        criterionId: check.criterionId,
        checkId: check.checkId,
        state: 'missing',
        outcome: 'unverified',
        evidencePath: null,
        executorRef: null,
        reviewerRef: null,
        independence: 'unverified',
        reasonCodes: cr14Reasons.length > 0 ? cr14Reasons : ['CR14_MAPPING_ERROR'],
      });
      continue;
    }

    const reasonCodes = new Set<string>([...cr14Reasons, ...(evVerdict?.reasonCodes ?? [])]);
    const cr16Codes = new Set<string>();
    const addCr16 = (code: string): void => {
      reasonCodes.add(code);
      cr16Codes.add(code);
    };
    const finalOutcome: CheckResultOutcome = evVerdict?.outcome ?? row.outcome;
    // A claimed pass cannot survive any CR-16 defect; an already-failed check is never upgraded.
    const effectiveOutcome = (): CheckResultOutcome =>
      finalOutcome === 'fail' ? 'fail' : cr16Codes.size > 0 ? 'unverified' : finalOutcome;
    let independence: IndependenceVerdict = 'unverified';
    let executorRef: string | null = row.executedBy ?? null;
    let reviewerRef: string | null = row.reviewRef ?? null;

    if (row.state !== 'executed') {
      // Unexecuted / pending_review: cannot claim independence until executed & independently reviewed.
      if (globalCodes.length > 0) {
        for (const c of globalCodes) reasonCodes.add(c);
      }
      items.push({
        criterionId: check.criterionId,
        checkId: check.checkId,
        state: row.state,
        outcome: finalOutcome,
        evidencePath: row.evidencePath ?? null,
        executorRef,
        reviewerRef,
        independence: 'unverified',
        reasonCodes: [...reasonCodes],
      });
      continue;
    }

    // --- CR-16: verify executedBy & reviewRef ---
    const rRef = row.reviewRef!;
    const prevOwner = usedReviewRefs.get(rRef);
    if (prevOwner !== undefined) {
      addCr16('DUPLICATE_REVIEW_REF');
      pushCr16(
        `check "${check.checkId}" reuses reviewRef "${rRef}" already bound to "${prevOwner}"`,
        'Give each check its own unique reviewRef row.',
      );
    } else {
      usedReviewRefs.set(rRef, check.checkId);
    }

    if (manifest !== undefined) {
      const execAttempt = attemptsByActorRef.get(row.executedBy!);
      if (execAttempt === undefined) {
        addCr16('EXECUTED_BY_NOT_FOUND');
        pushCr16(
          `check "${check.checkId}" executedBy "${row.executedBy}" does not resolve in provenance attempts[]`,
          'Bind executedBy to a recorded attempt actorRef in the provenance manifest.',
        );
      } else {
        executorRef = execAttempt.actorRef;
      }
    }

    const review = reviewsByRef.get(rRef);
    if (review === undefined) {
      addCr16('MISSING_REVIEW_RECORD');
      if (manifest !== undefined) {
        pushCr16(
          `check "${check.checkId}" reviewRef "${rRef}" does not resolve to an independent review record`,
          'Provide a verified review row for every executed check in the provenance manifest.',
        );
      } else {
        pushCr16(
          `check "${check.checkId}" reviewRef "${rRef}" cannot be verified because the provenance manifest is unavailable`,
          'Supply the owner-approved provenance manifest containing independent review records.',
        );
      }
      for (const c of globalCodes) reasonCodes.add(c);
      items.push({
        criterionId: check.criterionId,
        checkId: check.checkId,
        state: row.state,
        outcome: effectiveOutcome(),
        evidencePath: row.evidencePath ?? null,
        executorRef,
        reviewerRef,
        independence: 'unverified',
        reasonCodes: [...reasonCodes],
      });
      continue;
    }

    reviewerRef = review.actorRef;

    const replay = verifyReviewReplay(args, review, evVerdict, check.counterexample.caseId);
    if (args.contract.reviewReplay === 'required' && replay.state !== 'verified') {
      addCr16(replay.reasonCode);
      pushCr16(
        'review "' + rRef + '" exact replay is unverified: ' + replay.reasonCode,
        'Provide the externally collected executed command, matching version and exact output source/line.',
      );
    }

    if (review.checkId !== check.checkId || review.criterionId !== check.criterionId) {
      addCr16('REVIEW_CHECK_MISMATCH');
      pushCr16(
        `review "${rRef}" targets (${review.checkId}, ${review.criterionId}), expected (${check.checkId}, ${check.criterionId})`,
        'Ensure the review record matches the checkId and criterionId.',
      );
    }
    if (review.evidencePath !== row.evidencePath) {
      addCr16('REVIEW_EVIDENCE_PATH_MISMATCH');
      pushCr16(
        `review "${rRef}" evidencePath "${review.evidencePath}" does not match receipt evidencePath "${row.evidencePath}"`,
        'Bind the review record to the exact evidencePath declared in the receipt.',
      );
    }
    if (review.objectVersion !== undefined && review.objectVersion !== args.objectVersion) {
      addCr16('REVIEW_OBJECT_MISMATCH');
      pushCr16(
        `review "${rRef}" objectVersion "${review.objectVersion}" does not match delivered object "${args.objectVersion}"`,
        'Review must bind the actual delivered commit facts.head.',
      );
    }
    if (evVerdict?.evidenceBlob !== undefined && review.evidenceBlob !== evVerdict.evidenceBlob) {
      addCr16('REVIEW_BLOB_MISMATCH');
      pushCr16(
        `review "${rRef}" evidenceBlob "${review.evidenceBlob}" does not match committed blob "${evVerdict.evidenceBlob}"`,
        'Bind review.evidenceBlob to the committed evidence blob at facts.head.',
      );
    }
    if (review.sourceRef !== undefined && args.manifestState.state === 'ok') {
      const rSrc = verifySourceSnapshot(args.manifestState.sourceSnapshots, review.sourceRef);
      if (!rSrc.ok) {
        addCr16('REVIEW_SOURCE_UNVERIFIED');
        pushCr16(
          `review "${rRef}" sourceRef "${review.sourceRef}" failed verification: ${rSrc.reason}`,
          'Provide a verified source file for review.sourceRef.',
        );
      }
    }

    if (!isSubstantiveText(review.locator) || !isSubstantiveText(review.observed) || !isSubstantiveText(review.counterEvidence)) {
      addCr16('REVIEW_TEMPLATE_OR_EMPTY');
      pushCr16(
        `review "${rRef}" for "${check.checkId}" has empty or template-only locator/observed/counterEvidence`,
        'Provide concrete evidence locators, observed output, and counter-evidence check.',
      );
    }
    if (check.evidenceMode === 'automated') {
      const hasControl = review.locator.includes('CONTROL');
      const hasCe = check.criticality !== 'critical' || review.locator.includes(check.counterexample.caseId);
      if (!hasControl || !hasCe) {
        addCr16('REVIEW_LOCATOR_INCOMPLETE');
        pushCr16(
          `automated review "${rRef}" locator must name CONTROL${check.criticality === 'critical' ? ` and ${check.counterexample.caseId}` : ''}`,
          'Point review.locator at both the CONTROL observation and the critical counterexample.',
        );
      }
    }

    if (review.decision === 'reject') {
      addCr16('REVIEW_DECISION_REJECT');
      pushCr16(
        `independent review "${rRef}" rejected check "${check.checkId}" (${review.counterEvidence})`,
        'Fix the defect identified by the independent review rather than marking the check pass.',
      );
    } else if (review.decision === 'unverified') {
      addCr16('REVIEW_DECISION_UNVERIFIED');
      pushCr16(
        `independent review "${rRef}" marked check "${check.checkId}" as unverified`,
        'Complete independent review before marking the check pass.',
      );
    } else if (row.outcome === 'fail') {
      addCr16('REVIEW_CONFIRM_ON_FAIL');
      pushCr16(
        `review "${rRef}" cannot confirm a check whose receipt outcome is fail`,
        'Align receipt outcome and independent review decision.',
      );
    }

    // Resolve review actor & verify seat/role
    const revAttempt = attemptsByActorRef.get(review.actorRef);
    if (revAttempt === undefined) {
      addCr16('REVIEW_ACTOR_NOT_FOUND');
      pushCr16(
        `review "${rRef}" actorRef "${review.actorRef}" does not exist in provenance attempts[]`,
        'Record the independent reviewer attempt in provenance attempts[].',
      );
      for (const c of globalCodes) reasonCodes.add(c);
      items.push({
        criterionId: check.criterionId,
        checkId: check.checkId,
        state: row.state,
        outcome: effectiveOutcome(),
        evidencePath: row.evidencePath ?? null,
        executorRef,
        reviewerRef,
        independence: 'unverified',
        reasonCodes: [...reasonCodes],
      });
      continue;
    }

    let roleConflict = false;
    const reviewerIsImplementer = revAttempt.role === 'builder' || revAttempt.role === 'ops';
    if (reviewerIsImplementer) {
      roleConflict = true;
      addCr16('REVIEW_ACTOR_IS_BUILDER');
      pushCr16(
        `review "${rRef}" actor "${revAttempt.actorRef}" has implementer role "${revAttempt.role}"`,
        'Independent review must be performed by an auditor/reviewer/lead, not a builder or ops.',
      );
    }
    if (revAttempt.seat === check.owner) {
      roleConflict = true;
      addCr16('REVIEW_SEAT_MATCHES_OWNER');
      pushCr16(
        `review "${rRef}" seat "${revAttempt.seat}" matches check owner "${check.owner}"`,
        'Reviewer seat must differ from check owner.',
      );
    }
    // Every non-implementer review role (auditor, reviewer, lead, human) must use the
    // contract-assigned seat. Builder/ops already carry a stronger role conflict above.
    if (!reviewerIsImplementer && revAttempt.seat !== check.reviewer) {
      addCr16('REVIEW_SEAT_MISMATCH');
      pushCr16(
        `review "${rRef}" seat "${revAttempt.seat}" does not match contract reviewer "${check.reviewer}"`,
        'Use the contract-assigned reviewer seat.',
      );
    }

    // --- CR-17: cross-task independence & conflict evaluation ---
    const conflictDetails: string[] = [];
    const unverifiedDetails: string[] = [];

    if (roleConflict) {
      conflictDetails.push(`reviewer "${revAttempt.actorRef}" holds implementer role/seat`);
    }

    if (check.evidenceMode === 'automated' && implementers.length === 0) {
      reasonCodes.add('NO_IMPLEMENTER_ATTEMPT');
      unverifiedDetails.push('no builder/ops attempt recorded for automated check');
    }

    for (const impl of implementers) {
      if (revAttempt.actorRef === impl.actorRef) {
        reasonCodes.add('CONFLICT_SAME_ACTOR');
        conflictDetails.push(`same actorRef "${revAttempt.actorRef}"`);
      }
      if (revAttempt.sessionRef !== null && impl.sessionRef !== null && revAttempt.sessionRef === impl.sessionRef) {
        reasonCodes.add('CONFLICT_SAME_SESSION');
        conflictDetails.push(`reused execution session "${revAttempt.sessionRef}" with "${impl.actorRef}" (${impl.taskId})`);
      }
      if (
        (revAttempt.kind === 'human' || impl.kind === 'human') &&
        revAttempt.principalRef !== null &&
        impl.principalRef !== null &&
        revAttempt.principalRef === impl.principalRef
      ) {
        reasonCodes.add('CONFLICT_SAME_PRINCIPAL');
        conflictDetails.push(`same human principal "${revAttempt.principalRef}" as "${impl.actorRef}" (${impl.taskId})`);
      }
    }

    const revLineage = analyzeLineage(revAttempt);
    if (revLineage.reachableImplementers.length > 0) {
      reasonCodes.add('CONFLICT_INHERITS_IMPL_LINEAGE');
      conflictDetails.push(
        `reviewer "${revAttempt.actorRef}" descends from or inherits context from implementer(s): ${revLineage.reachableImplementers.join(', ')}`,
      );
    }
    const childImpls = reviewerIsAncestorOfImpl(revAttempt);
    if (childImpls.length > 0) {
      reasonCodes.add('CONFLICT_REVIEWER_IS_IMPL_ANCESTOR');
      conflictDetails.push(
        `reviewer "${revAttempt.actorRef}" is an ancestor session of implementer(s): ${childImpls.join(', ')}`,
      );
    }
    if (revLineage.hasCycle) {
      reasonCodes.add('PROVENANCE_CYCLE');
      unverifiedDetails.push(`cycle detected in lineage of "${revAttempt.actorRef}"`);
    }
    if (revLineage.brokenLinks.length > 0) {
      reasonCodes.add('PROVENANCE_BROKEN_LINK');
      unverifiedDetails.push(`broken lineage link(s): ${revLineage.brokenLinks.join(', ')}`);
    }

    // Check implementer lineages for cycles/broken links too
    for (const impl of implementers) {
      const implLineage = analyzeLineage(impl);
      if (implLineage.hasCycle) {
        reasonCodes.add('PROVENANCE_CYCLE');
        unverifiedDetails.push(`cycle in implementer "${impl.actorRef}" lineage`);
      }
      if (implLineage.brokenLinks.length > 0) {
        reasonCodes.add('PROVENANCE_BROKEN_LINK');
        unverifiedDetails.push(`broken link in implementer "${impl.actorRef}": ${implLineage.brokenLinks.join(', ')}`);
      }
      const implReasons = attemptReasons.get(impl.actorRef) ?? [];
      for (const ir of implReasons) {
        reasonCodes.add(ir.split(':')[0]!);
        unverifiedDetails.push(`implementer "${impl.actorRef}": ${ir}`);
      }
    }

    const revAttemptReasons = attemptReasons.get(revAttempt.actorRef) ?? [];
    for (const rr of revAttemptReasons) {
      reasonCodes.add(rr.split(':')[0]!);
      unverifiedDetails.push(`reviewer "${revAttempt.actorRef}": ${rr}`);
    }

    if (revAttempt.kind !== 'human') {
      if (revAttempt.blindInputRef === null) {
        reasonCodes.add('MISSING_BLIND_INPUT');
        unverifiedDetails.push(`reviewer "${revAttempt.actorRef}" is missing blindInputRef`);
      } else if (args.manifestState.state === 'ok') {
        const blindCheck = verifySourceSnapshot(args.manifestState.sourceSnapshots, revAttempt.blindInputRef);
        if (!blindCheck.ok) {
          reasonCodes.add('BLIND_INPUT_UNVERIFIED');
          unverifiedDetails.push(`reviewer "${revAttempt.actorRef}" blindInputRef invalid: ${blindCheck.reason}`);
        }
      }
    }

    for (const c of globalCodes) reasonCodes.add(c);

    if (conflictDetails.length > 0) {
      independence = 'conflict';
      pushCr17(
        `check "${check.checkId}" independence conflict: ${conflictDetails.join('; ')}`,
        'Use a genuinely independent reviewer session/principal with no shared execution session or inherited implementation context.',
      );
    } else if (unverifiedDetails.length > 0 || globalUnverifiedReasons.length > 0) {
      independence = 'unverified';
      if (unverifiedDetails.length > 0) {
        pushCr17(
          `check "${check.checkId}" independence unverified: ${unverifiedDetails.join('; ')}`,
          'Provide complete, verified provenance for all related attempts, sources, and blind inputs.',
        );
      }
    } else if (cr16Codes.size > 0) {
      // Any CR-16 defect removes the independent confirmation, so the row can no
      // longer be reported as independent even when no CR-17 detail was emitted.
      independence = 'unverified';
    } else {
      independence = 'independent';
    }

    items.push({
      criterionId: check.criterionId,
      checkId: check.checkId,
      state: row.state,
      outcome: effectiveOutcome(),
      evidencePath: row.evidencePath ?? null,
      executorRef,
      reviewerRef,
      independence,
      replay,
      reasonCodes: [...reasonCodes],
    });
  }

  return {
    findings,
    items,
    attemptsConsidered,
    manifestClosed: manifest?.closed === true && globalUnverifiedReasons.length === 0,
  };
}
