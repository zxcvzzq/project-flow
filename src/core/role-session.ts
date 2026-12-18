import { createHash } from 'node:crypto';
import { posix } from 'node:path';

const fields = [
  'taskId', 'role', 'executor', 'model', 'cwd', 'sessionRef', 'packageBlob', 'inputSha256',
] as const;

type Field = typeof fields[number];
type Binding = Record<Field, string>;

type Refusal =
  | 'record-missing' | 'invalid-record' | 'checkpoint-unverified' | 'invalid-request'
  | 'observation-missing' | 'invalid-observation' | 'session-unavailable' | 'session-in-use';

export type RoleSessionPreflight =
  | { ready: true; reason: 'exact-snapshot-match'; mode: 'metadata-only' }
  | { ready: false; reason: Refusal; mode: 'metadata-only' }
  | { ready: false; reason: 'binding-changed' | 'observation-binding-changed'; fields: Field[]; mode: 'metadata-only' };

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

function label(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 &&
    value === value.trim() && !/[\x00-\x1f\x7f]/.test(value);
}

function binding(value: unknown): Binding | undefined {
  const data = object(value);
  if (!data || !fields.every(field => Object.hasOwn(data, field) && label(data[field]))) return;
  const exact = Object.fromEntries(fields.map(field => [field, data[field]])) as Binding;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(exact.taskId) ||
      !/^[a-z][a-z0-9-]*$/.test(exact.role) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(exact.sessionRef) ||
      !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(exact.packageBlob) ||
      !/^[a-f0-9]{64}$/.test(exact.inputSha256)) return;
  // CWD is a supplied canonical POSIX path; this checker never resolves a symlink or touches disk.
  if (!posix.isAbsolute(exact.cwd) || exact.cwd.includes('\\') ||
      posix.normalize(exact.cwd) !== exact.cwd || (exact.cwd.length > 1 && exact.cwd.endsWith('/'))) return;
  return exact;
}

function refuse(reason: Refusal): RoleSessionPreflight {
  return { ready: false, reason, mode: 'metadata-only' };
}

/**
 * Compare explicit snapshots only. A match never conveys authority, acquires a
 * lease, vouches for provenance, or proves current process/provider state.
 * Invalid/different metadata is rejected; no recovery or session search is attempted.
 */
export function checkRoleSession(record: unknown, request: unknown, observation: unknown): RoleSessionPreflight {
  if (record === null || record === undefined) return refuse('record-missing');
  const saved = object(record);
  const expected = binding(saved?.binding);
  if (!saved || saved.schema !== 'pf-role-session.v1' || !expected) return refuse('invalid-record');
  if (saved.checkpoint !== 'no-side-effects') return refuse('checkpoint-unverified');

  const requested = binding(request);
  if (!requested) return refuse('invalid-request');
  const changed = fields.filter(field => expected[field] !== requested[field]);
  if (changed.length) return { ready: false, reason: 'binding-changed', fields: changed, mode: 'metadata-only' };

  if (observation === null || observation === undefined) return refuse('observation-missing');
  const observed = object(observation);
  const actual = binding(observed?.binding);
  const state = observed?.state;
  if (!actual || (state !== 'available' && state !== 'in-use' && state !== 'unavailable')) {
    return refuse('invalid-observation');
  }
  const mismatched = fields.filter(field => expected[field] !== actual[field]);
  if (mismatched.length) {
    return { ready: false, reason: 'observation-binding-changed', fields: mismatched, mode: 'metadata-only' };
  }
  if (state === 'in-use') return refuse('session-in-use');
  if (state === 'unavailable') return refuse('session-unavailable');
  return { ready: true, reason: 'exact-snapshot-match', mode: 'metadata-only' };
}

export interface RoleRouteProof {
  /** These are observed/reviewed facts supplied by an authorized host, not discovered here. */
  provider: string;
  requestedModel: string;
  selectedModel: string;
  profileSha256: string;
  observationSha256: string;
}

interface ResumeLease {
  id: string;
  logicalKey: string;
  observationSha256: string;
}

export interface ExactResumeRecord {
  binding: Binding;
  repoKey: string;
  deliveryBase: string;
  approvedGeneration: string;
  route: RoleRouteProof;
}

interface DeliveryProof {
  oid: string;
  receiptBlob: string;
  checkTargetOid: string;
  checkReceiptBlob: string;
  checkEvidenceSha256: string;
  successfulExit: boolean;
  checkPassed: boolean;
}

type ResumePhase =
  | { phase: 'started' }
  | { phase: 'safe-interruption'; checkpointSha256: string }
  | { phase: 'resume-requested'; lease: ResumeLease }
  | { phase: 'resumed'; lease: ResumeLease }
  | { phase: 'uncertain' }
  | { phase: 'delivered'; lease: Readonly<ResumeLease>; oid: string; receiptBlob: string; checkEvidenceSha256: string };

export type ExactResumeProjection = Readonly<{
  record: Readonly<ExactResumeRecord>;
  key: string;
  resumeCount: 0 | 1;
  phase: Readonly<ResumePhase>;
}>;

export type ExactResumeEvidence =
  | { kind: 'safe-stop'; noSideEffects: boolean; evidenceSha256: string }
  | { kind: 'request-resume'; request: Binding; native: unknown; route: RoleRouteProof; lease: ResumeLease; checkpointSha256: string }
  | { kind: 'confirm-attach'; binding: Binding; route: RoleRouteProof; lease: ResumeLease; evidenceSha256: string }
  | { kind: 'verify-delivery'; lease: ResumeLease; proof: DeliveryProof }
  | { kind: 'mark-uncertain' };

type TransitionDecision =
  | { accepted: true; changed: boolean; state: ExactResumeProjection }
  | { accepted: false; reason: 'phase' | 'checkpoint' | 'binding' | 'route' | 'lease' | 'delivery' };

function digest(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
function oid(value: unknown): value is string {
  return typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
}
function routeMatches(expected: RoleRouteProof, other: RoleRouteProof, model: string): boolean {
  // A spelling/alias exception intentionally has no path here. A reviewed route
  // must first resolve to the same literal actual model. Metadata isn't attestation.
  return label(expected.provider) && expected.provider === other.provider &&
    label(model) && expected.requestedModel === model && other.requestedModel === model &&
    expected.selectedModel === model && other.selectedModel === model &&
    digest(expected.profileSha256) && expected.profileSha256 === other.profileSha256 &&
    digest(expected.observationSha256) && digest(other.observationSha256);
}

function validLease(lease: ResumeLease, key: string): boolean {
  return label(lease.id) && lease.logicalKey === key && digest(lease.observationSha256);
}

function sameLease(a: ResumeLease, b: ResumeLease, key: string): boolean {
  return validLease(b, key) && a.id === b.id &&
    a.logicalKey === b.logicalKey && a.observationSha256 === b.observationSha256;
}

/**
 * Stable across native session ID, invocation ID and output. These values describe
 * a proposed identity only; host must persist/read it under a real exclusive lease.
 */
export function createExactResumeProjection(input: ExactResumeRecord): ExactResumeProjection | undefined {
  const original = binding(input.binding);
  if (!original || !digest(input.repoKey) || !oid(input.deliveryBase) ||
      !label(input.approvedGeneration) || !routeMatches(input.route, input.route, original.model)) return;
  const key = createHash('sha256').update(JSON.stringify([
    'pf-c2-logical-delivery.v1', input.repoKey, original.taskId, original.role,
    original.packageBlob, original.inputSha256, input.deliveryBase, input.approvedGeneration,
  ])).digest('hex');
  return Object.freeze({
    record: Object.freeze({ ...input, binding: Object.freeze(original), route: Object.freeze({ ...input.route }) }),
    key, resumeCount: 0, phase: Object.freeze({ phase: 'started' as const }),
  });
}

/**
 * Pure offline transition rule. Caller must acquire/verify native and ledger leases,
 * verify evidence by readback, and persist idempotently; this does none of those.
 * Do not use it to backfill historic records or as a live-dispatch authorization.
 */
export function advanceExactResume(state: ExactResumeProjection, event: ExactResumeEvidence): TransitionDecision {
  const { phase, record, key } = state;
  const hold = { accepted: true, changed: false, state } as const;
  function next(nextPhase: ResumePhase, resumeCount = state.resumeCount): TransitionDecision {
    return {
      accepted: true, changed: true,
      state: Object.freeze({ ...state, phase: Object.freeze(nextPhase), resumeCount }),
    };
  }
  if (phase.phase === 'delivered') {
    if (event.kind !== 'verify-delivery') return { accepted: false, reason: 'phase' };
    if (!sameLease(phase.lease, event.lease, key)) return { accepted: false, reason: 'lease' };
    const proof = event.proof;
    return proof.oid === phase.oid && proof.receiptBlob === phase.receiptBlob &&
      proof.checkTargetOid === phase.oid && proof.checkReceiptBlob === phase.receiptBlob &&
      proof.checkEvidenceSha256 === phase.checkEvidenceSha256 &&
      proof.successfulExit === true && proof.checkPassed === true
      ? hold : { accepted: false, reason: 'delivery' };
  }
  if (phase.phase === 'uncertain') return { accepted: false, reason: 'phase' };
  if (event.kind === 'mark-uncertain') return next({ phase: 'uncertain' });
  if (event.kind === 'safe-stop' && phase.phase === 'started') {
    return event.noSideEffects === true && digest(event.evidenceSha256)
      ? next({ phase: 'safe-interruption', checkpointSha256: event.evidenceSha256 })
      : { accepted: false, reason: 'checkpoint' };
  }
  if (event.kind === 'request-resume' && phase.phase === 'safe-interruption') {
    if (event.checkpointSha256 !== phase.checkpointSha256) return { accepted: false, reason: 'checkpoint' };
    if (!validLease(event.lease, key)) return { accepted: false, reason: 'lease' };
    const observed = object(event.native);
    if (observed && observed.observationSha256 !== event.lease.observationSha256) return { accepted: false, reason: 'lease' };
    if (!routeMatches(record.route, event.route, record.binding.model)) return { accepted: false, reason: 'route' };
    const preflight = checkRoleSession({
      schema: 'pf-role-session.v1', binding: record.binding, checkpoint: 'no-side-effects',
    }, event.request, event.native);
    if (!preflight.ready) return { accepted: false, reason: 'binding' };
    return next({ phase: 'resume-requested', lease: Object.freeze({ ...event.lease }) });
  }
  if (event.kind === 'confirm-attach' && phase.phase === 'resume-requested') {
    if (!sameLease(phase.lease, event.lease, key)) return { accepted: false, reason: 'lease' };
    if (!routeMatches(record.route, event.route, record.binding.model)) return { accepted: false, reason: 'route' };
    const observed = binding(event.binding);
    if (!observed || !digest(event.evidenceSha256) ||
        fields.some(field => record.binding[field] !== observed[field])) return { accepted: false, reason: 'binding' };
    return next({ phase: 'resumed', lease: phase.lease }, 1);
  }
  if (event.kind === 'verify-delivery' && phase.phase === 'resumed') {
    const p = event.proof;
    if (!sameLease(phase.lease, event.lease, key)) return { accepted: false, reason: 'lease' };
    if (p.successfulExit !== true || p.checkPassed !== true || !digest(p.checkEvidenceSha256) ||
        !oid(p.oid) || p.oid === record.deliveryBase || !oid(p.receiptBlob) ||
        p.checkTargetOid !== p.oid || p.checkReceiptBlob !== p.receiptBlob) {
      return { accepted: false, reason: 'delivery' };
    }
    return next({ phase: 'delivered', lease: phase.lease, oid: p.oid, receiptBlob: p.receiptBlob, checkEvidenceSha256: p.checkEvidenceSha256 });
  }
  return { accepted: false, reason: 'phase' };
}
