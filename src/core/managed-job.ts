/**
 * PF-ROUTING-02B1 · JOB package: the managed-run state machine of the frozen
 * 02B0 contract (docs/engineering/plans/PF-ROUTING-02B0/contract.md §2–§5,
 * policyVersion 02B-contract-v1).
 *
 * This module owns the logical run: state, counters, deadlines/extension
 * budget, takeover ordering and the notification/ACK projection. It is a
 * callable PF module only -- no CLI registration, no DSH receiver, no real
 * ledger writes (non-goals of the task package).
 *
 * Clock and persistence are injected: `Clock` for time, `RunStore` for the
 * write-ahead ledger (persist-first, then act; a failed write means
 * "pending recovery", never success -- contract G0).
 */

import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { DeliveryFailure } from './delivery.ts';

import { isObservationOnly } from './attempt-observation.ts';

export const JOB_POLICY_VERSION = '02B-contract-v1';
export const JOB_EVENT_SCHEMA_VERSION = 2;

export type JobState =
  | 'queued'
  | 'running'
  | 'extended'
  | 'handoff'
  | 'needs_assignment'
  | 'succeeded'
  | 'stopped_auth'
  | 'cancelled';

const PARKED_OR_TERMINAL = new Set<JobState>(['needs_assignment', 'succeeded', 'stopped_auth', 'cancelled']);

/** Event types whose id is legitimately reused across deliveries (contract §5/§7). */
const LIFECYCLE_EXEMPT = new Set(['notification_delivered', 'notification_redelivered', 'notification_acked']);

const KNOWN_TYPES = new Set([
  'job_submitted',
  'plan_frozen',
  'attempt_started',
  'attempt_process_observed',
  'progress_reported',
  'process_exit',
  'delivery_verified',
  'deadline_soft',
  'deadline_soft_due_replayed',
  'deadline_hard',
  'deadline_hard_due',
  'supervisor_snapshot',
  'extension_granted',
  'write_token_revoked',
  'process_group_reaped',
  'process_group_reap_check_failed',
  'worktree_frozen',
  'handoff_planned',
  'needs_assignment_entered',
  'deadline_decision_recorded',
  'terminal_recorded',
  'notification_enqueued',
  'notification_delivered',
  'notification_redelivered',
  'notification_acked',
  'late_artifact_quarantined',
  'duplicate_event_injected',
  'supervisor_crashed',
  'supervisor_restarted',
]);

export class ManagedJobError extends Error {
  readonly code: 'sequence_violation' | 'guard_failed' | 'unknown_event';
  readonly eventId: string;

  constructor(code: 'sequence_violation' | 'guard_failed' | 'unknown_event', message: string, eventId: string) {
    super(message);
    this.name = 'ManagedJobError';
    this.code = code;
    this.eventId = eventId;
  }
}

// ---------------------------------------------------------------------------
// clock
// ---------------------------------------------------------------------------

export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

export interface FakeClock extends Clock {
  advanceMs(ms: number): void;
  advanceMinutes(minutes: number): void;
  setMs(ms: number): void;
}

export function createFakeClock(startMs: number): FakeClock {
  let current = startMs;
  return {
    now: () => current,
    advanceMs: (ms: number) => {
      current += ms;
    },
    advanceMinutes: (minutes: number) => {
      current += minutes * 60_000;
    },
    setMs: (ms: number) => {
      current = ms;
    },
  };
}

export function isoToMs(iso: string): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new ManagedJobError('guard_failed', `unparsable timestamp: ${iso}`, '-');
  return ms;
}

export function msToIso(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// ---------------------------------------------------------------------------
// identity (contract §1)
// ---------------------------------------------------------------------------

function normalizeOrigin(origin: string): string | undefined {
  let url = origin.trim();
  if (url === '') return undefined;
  // scp-like ssh form git@host:path -> host/path (normalized like the https form below)
  if (!url.includes('://')) {
    const at = url.indexOf('@');
    const colon = url.indexOf(':', at + 1);
    if (at !== -1 && colon !== -1) {
      const host = url.slice(at + 1, colon);
      const path = url.slice(colon + 1);
      url = `https://${host}/${path}`;
    }
  }
  let rest = url.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  const at = rest.lastIndexOf('@');
  if (at !== -1) rest = rest.slice(at + 1); // strip credentials
  rest = rest.replace(/\/+$/, '');
  rest = rest.replace(/\.git$/i, '');
  const slash = rest.indexOf('/');
  const host = slash === -1 ? rest : rest.slice(0, slash);
  const path = slash === -1 ? '' : rest.slice(slash + 1);
  if (host === '') return undefined;
  return `${host.toLowerCase()}/${path.replace(/^\/+/, '')}`;
}

/**
 * projectKey per contract §1: sha256 over the normalized origin (credentials,
 * .git suffix, host casing and trailing slashes removed) plus config.project.
 * The worktree absolute path never enters the key. Without an origin the
 * fallback is sha256("local:" + toplevel + "\0" + project).
 */
export function computeProjectKey(args: { origin?: string; toplevel?: string; configProject: string }): string {
  const normalized = args.origin === undefined ? undefined : normalizeOrigin(args.origin);
  const basis =
    normalized !== undefined && normalized !== ''
      ? `${normalized}\0${args.configProject}`
      : `local:${args.toplevel ?? ''}\0${args.configProject}`;
  return createHash('sha256').update(basis).digest('hex').slice(0, 32);
}

// ---------------------------------------------------------------------------
// persistence (injected; write-ahead, CAS, atomic tx)
// ---------------------------------------------------------------------------

export interface NormalizedEvent {
  seq?: number;
  eventId: string;
  ts: string;
  type: string;
  runId?: string;
  attempt?: number;
  txId?: string;
  data?: Record<string, unknown>;
}

export interface CommitTx {
  runId: string;
  /** CAS guard; only enforced for stateChange txs (observes never bump the version). */
  expectedStateVersion: number | null;
  stateChange: boolean;
  events: NormalizedEvent[];
}

export interface CommitResult {
  ok: boolean;
  failure?: 'cas_conflict' | 'io_failed';
  stateVersion: number;
}

export interface RunStore {
  commit(tx: CommitTx): CommitResult;
  events(runId: string): NormalizedEvent[];
  version(runId: string): number;
}

export function createMemoryStore(failCommitAt?: (events: NormalizedEvent[]) => boolean): RunStore {
  const logs = new Map<string, NormalizedEvent[]>();
  const versions = new Map<string, number>();
  return {
    commit: (tx) => {
      if (failCommitAt?.(tx.events) === true) {
        return { ok: false, failure: 'io_failed', stateVersion: versions.get(tx.runId) ?? 0 };
      }
      const version = versions.get(tx.runId) ?? 0;
      if (tx.stateChange && tx.expectedStateVersion !== null && tx.expectedStateVersion !== version) {
        return { ok: false, failure: 'cas_conflict', stateVersion: version };
      }
      const log = logs.get(tx.runId) ?? [];
      log.push(...tx.events.map((event) => ({ ...event, runId: tx.runId })));
      logs.set(tx.runId, log);
      const next = tx.stateChange ? version + 1 : version;
      versions.set(tx.runId, next);
      return { ok: true, stateVersion: next };
    },
    events: (runId) => (logs.get(runId) ?? []).map((event) => ({ ...event })),
    version: (runId) => versions.get(runId) ?? 0,
  };
}

/**
 * File-backed append-only ledger (contract §5 shape): one JSONL per store
 * root. The write itself is what must succeed first; a throwing append leaves
 * the run exactly as it was, so the caller reports pending recovery.
 */
export function createFileStore(
  dir: string,
  opts: { failCommitAt?: (events: NormalizedEvent[]) => boolean } = {},
): RunStore {
  const path = `${dir}/events.jsonl`;
  const all: NormalizedEvent[] = [];
  const versions = new Map<string, number>();
  let loaded = false;
  function load(): void {
    if (loaded) return;
    loaded = true;
    let text: string;
    try {
      text = readFileSync(path, 'utf8');
    } catch {
      return; // no file yet
    }
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue;
      try {
        const event = JSON.parse(line) as NormalizedEvent;
        all.push(event);
        if (event.runId !== undefined) versions.set(event.runId, (versions.get(event.runId) ?? 0) + 1);
      } catch {
        // a torn trailing line stays unreadable; replay stops at the last whole record
      }
    }
  }
  return {
    commit: (tx) => {
      load();
      const version = versions.get(tx.runId) ?? 0;
      if (opts.failCommitAt?.(tx.events) === true) {
        return { ok: false, failure: 'io_failed', stateVersion: version };
      }
      if (tx.stateChange && tx.expectedStateVersion !== null && tx.expectedStateVersion !== version) {
        return { ok: false, failure: 'cas_conflict', stateVersion: version };
      }
      const lines = tx.events.map((event) => JSON.stringify({ ...event, runId: tx.runId }));
      try {
        mkdirSync(dir, { recursive: true });
        appendFileSync(path, `${lines.join('\n')}\n`, 'utf8');
      } catch {
        return { ok: false, failure: 'io_failed', stateVersion: version };
      }
      all.push(...tx.events.map((event) => ({ ...event, runId: tx.runId })));
      const next = tx.stateChange ? version + 1 : version;
      versions.set(tx.runId, next);
      return { ok: true, stateVersion: next };
    },
    events: (runId) => {
      load();
      return all.filter((event) => event.runId === runId).map((event) => ({ ...event }));
    },
    version: (runId) => {
      load();
      return versions.get(runId) ?? 0;
    },
  };
}

// ---------------------------------------------------------------------------
// projection
// ---------------------------------------------------------------------------

export interface RunCounts {
  launches: number;
  attempts: number;
  outerDispatches: number;
  progressSnapshots: number;
  deadlineDecisions: number;
  extensionsUsed: number;
  terminalNotifications: number;
  outboxDeliveries: number;
  acks: number;
  duplicateEventsIgnored: number;
  quarantined: number;
  reruns: number;
}

export interface DecisionRecord {
  key: string;
  kind: 'soft' | 'hard';
  result: string;
  ts: string;
}

export interface NotificationRecord {
  eventId: string;
  kind: 'terminal' | 'intervention';
  txId: string;
  terminalTxId: string;
  state: 'pending' | 'in_flight' | 'acked';
  eventIds: string[];
}

export interface TokenRecord {
  attempt: number;
  state: 'active' | 'revoked';
  seal: 'none' | 'natural_exit' | 'reaped' | 'reap_failed';
  frozen: boolean;
}

export interface FrozenWorktreeRecord {
  attempt?: number;
  ts: string;
  base: string;
  head: string | null;
  committedChanges: string[];
  stagedDiffHash: string | null;
  unstagedDiffHash: string | null;
  untracked: Array<{ path: string; sha256: string }>;
  testsRun: string[];
  verifiedCriteria: string[];
  unverifiedCriteria: string[];
  remaining: string;
  oldReceipt: string | null;
  [key: string]: unknown;
}

export interface DeliveryProjection {
  delivered: boolean | null;
  ok: boolean | null;
  failure: DeliveryFailure | null;
  deliveredByAttempt?: number;
  sealedAttempt?: number;
  reason?: string;
}

export interface RunProjection {
  runId: string;
  taskId: string;
  projectKey: string;
  state: JobState | 'none';
  stateVersion: number;
  counts: RunCounts;
  delivery: DeliveryProjection;
  verification: Record<string, unknown> | null;
  admission: {
    accepted: boolean;
    acceptedAt: string | null;
    jobId: string | null;
    chain: string[];
    extensionQuota: number;
    extensionQuotaLeft: number;
  };
  decisions: DecisionRecord[];
  notifications: NotificationRecord[];
  tokens: TokenRecord[];
  frozen: FrozenWorktreeRecord[];
  quarantinedArtifacts: Array<{ path: string; sha256: string; attempt: number; movedAttribution: boolean }>;
  terminalCount: number;
  terminalTxId: string | null;
  infraEvent: boolean;
  needsAssignmentReason: string | null;
  attemptWorktrees: Record<string, string>;
  observations: Array<{ type: string; eventId: string }>;
  lastExitCode: number | null;
  statusLine(): string;
}

export interface ReplayContext {
  runId: string;
  taskId: string;
  projectKey: string;
  minutes: number;
  extensionMinutes: number;
  setupSha: string;
}

interface AttemptRecord {
  attempt: number;
  startedTs: string;
  softDeadline: string;
  hardDeadline: string | null;
  token: 'active' | 'revoked';
  exited: boolean;
  exitTs: string | null;
  exitCode: number | null;
  quotaSignal: boolean;
  authSignal: boolean;
  seal: 'none' | 'natural_exit' | 'reaped' | 'reap_failed';
  frozen: boolean;
  worktree: string | null;
  pid: number | null;
}

const FREEZE_KEYS = [
  'base',
  'head',
  'committedChanges',
  'stagedDiffHash',
  'unstagedDiffHash',
  'untracked',
  'testsRun',
  'verifiedCriteria',
  'unverifiedCriteria',
  'remaining',
  'oldReceipt',
] as const;

// ---------------------------------------------------------------------------
// reducer
// ---------------------------------------------------------------------------

export class RunReducer {
  private readonly ctx: ReplayContext;
  private readonly seenIds = new Set<string>();
  private state: JobState | 'none' = 'none';
  private stateVersion = 0;
  private readonly counts: RunCounts = {
    launches: 0,
    attempts: 0,
    outerDispatches: 0,
    progressSnapshots: 0,
    deadlineDecisions: 0,
    extensionsUsed: 0,
    terminalNotifications: 0,
    outboxDeliveries: 0,
    acks: 0,
    duplicateEventsIgnored: 0,
    quarantined: 0,
    reruns: 0,
  };
  private delivery: DeliveryProjection = { delivered: null, ok: null, failure: null };
  private verification: Record<string, unknown> | null = null;
  private admission = {
    accepted: false,
    acceptedAt: null as string | null,
    jobId: null as string | null,
    chain: [] as string[],
    extensionQuota: 1,
    extensionQuotaLeft: 1,
  };
  private readonly decisions: DecisionRecord[] = [];
  private readonly decidedKeys = new Set<string>();
  private readonly notifications: NotificationRecord[] = [];
  private readonly attempts = new Map<number, AttemptRecord>();
  private activeAttempt: number | null = null;
  private pending: { key: string; kind: 'soft' | 'hard'; attempt: number; finalized: boolean; shouldExtend: boolean | null; ts: string } | null = null;
  private terminalTxId: string | null = null;
  private terminalCount = 0;
  private pendingNotifyTx: string | null = null;
  private needsAssignmentReason: string | null = null;
  private parked = false;
  private infraEvent = false;
  private readonly frozen: FrozenWorktreeRecord[] = [];
  private readonly quarantinedArtifacts: RunProjection['quarantinedArtifacts'] = [];
  private readonly observations: Array<{ type: string; eventId: string }> = [];
  private lastExitCode: number | null = null;

  constructor(ctx: ReplayContext) {
    this.ctx = ctx;
  }

  private fail(code: 'sequence_violation' | 'guard_failed' | 'unknown_event', message: string, eventId: string): never {
    throw new ManagedJobError(code, message, eventId);
  }

  private currentAttempt(event: NormalizedEvent): AttemptRecord {
    const n = event.attempt;
    if (n === undefined) this.fail('guard_failed', `event ${event.type} needs an attempt`, event.eventId);
    const record = this.attempts.get(n as number);
    if (record === undefined) this.fail('sequence_violation', `unknown attempt ${n} for ${event.type}`, event.eventId);
    return record as AttemptRecord;
  }

  private progressWindowMs(): number {
    return Math.min(5, this.ctx.extensionMinutes / 2) * 60_000;
  }

  /** Idempotent append (contract §5): a repeat (projectKey, eventId) is a no-op. */
  private recordDuplicate(event: NormalizedEvent): boolean {
    if (!KNOWN_TYPES.has(event.type) && !isObservationOnly(event.type)) {
      this.fail('unknown_event', `unknown event type ${event.type}`, event.eventId);
    }
    if (LIFECYCLE_EXEMPT.has(event.type)) return false;
    if (this.seenIds.has(event.eventId)) {
      this.counts.duplicateEventsIgnored += 1;
      this.observations.push({ type: 'duplicate_ignored', eventId: event.eventId });
      return true;
    }
    this.seenIds.add(event.eventId);
    return false;
  }

  apply(raw: NormalizedEvent): void {
    const event: NormalizedEvent = { ...raw, data: raw.data ?? {} };
    if (this.recordDuplicate(event)) return;
    const data = event.data as Record<string, unknown>;
    switch (event.type) {
      case 'job_submitted': {
        if (this.state !== 'none') this.fail('sequence_violation', 'job already submitted', event.eventId);
        this.state = 'queued';
        this.stateVersion += 1;
        this.counts.outerDispatches += 1;
        this.admission.accepted = true;
        this.admission.acceptedAt = event.ts;
        this.admission.jobId = typeof data.jobId === 'string' ? data.jobId : null;
        break;
      }
      case 'plan_frozen': {
        if (this.state !== 'queued') this.fail('sequence_violation', 'plan_frozen before acceptance', event.eventId);
        if (!Array.isArray(data.chain)) this.fail('guard_failed', 'plan_frozen without chain', event.eventId);
        this.admission.chain = (data.chain as unknown[]).map(String);
        if (typeof data.extensionQuota === 'number') {
          this.admission.extensionQuota = data.extensionQuota;
          this.admission.extensionQuotaLeft = data.extensionQuota;
        }
        break;
      }
      case 'attempt_started': {
        const n = typeof event.attempt === 'number' ? event.attempt : null;
        if (n === null || n < 1) this.fail('guard_failed', 'attempt_started without attempt number', event.eventId);
        if (this.attempts.has(n as number)) this.fail('sequence_violation', `attempt ${n} already started`, event.eventId);
        if (this.state !== 'queued' && this.state !== 'handoff' && this.state !== 'needs_assignment') {
          this.fail('sequence_violation', `attempt_started from ${this.state}`, event.eventId);
        }
        if (this.state === 'needs_assignment' && data.via !== 'human_resume') {
          this.fail('sequence_violation', 'parked runs only continue by human resume', event.eventId);
        }
        if (data.persistedBeforeLaunch === false) {
          this.fail('sequence_violation', 'launch without prior persistence', event.eventId);
        }
        const previous = this.activeAttempt === null ? undefined : this.attempts.get(this.activeAttempt);
        if (previous !== undefined && this.state !== 'queued') {
          // I9: revoke -> (confirmed reap or natural exit) -> freeze before a replacement starts.
          if (!(previous.token === 'revoked' && previous.seal !== 'none' && previous.seal !== 'reap_failed' && previous.frozen)) {
            this.fail('sequence_violation', 'replacement started before safe takeover completed', event.eventId);
          }
        }
        if (n !== null && n > 1) this.counts.outerDispatches += 1;
        const startedTs = event.ts;
        const soft = typeof data.softDeadline === 'string' ? data.softDeadline : msToIso(isoToMs(startedTs) + this.ctx.minutes * 60_000);
        this.attempts.set(n as number, {
          attempt: n as number,
          startedTs,
          softDeadline: soft,
          hardDeadline: null,
          token: 'active',
          exited: false,
          exitTs: null,
          exitCode: null,
          quotaSignal: false,
          authSignal: false,
          seal: 'none',
          frozen: false,
          worktree: typeof data.worktree === 'string' ? data.worktree : null,
          pid: typeof data.pid === 'number' ? data.pid : null,
        });
        this.activeAttempt = n;
        this.counts.launches += 1;
        this.counts.attempts = Math.max(this.counts.attempts, n as number);
        this.state = 'running';
        this.stateVersion += 1;
        break;
      }
      case 'attempt_process_observed': {
        const attempt = this.currentAttempt(event);
        if (typeof data.pid === 'number') attempt.pid = data.pid;
        break;
      }
      case 'progress_reported': {
        const attempt = this.currentAttempt(event);
        if (attempt.token === 'revoked') {
          this.observations.push({ type: 'late_progress_evidence', eventId: event.eventId });
          break;
        }
        this.progressReports.push({ attempt: attempt.attempt, ts: event.ts });
        break;
      }
      case 'process_exit': {
        const attempt = this.currentAttempt(event);
        attempt.exited = true;
        attempt.exitTs = event.ts;
        attempt.exitCode = typeof data.exitCode === 'number' ? data.exitCode : null;
        this.lastExitCode = attempt.exitCode;
        attempt.quotaSignal = data.quotaSignal !== undefined && data.quotaSignal !== null;
        attempt.authSignal = data.authSignal !== undefined && data.authSignal !== null;
        // natural exit IS the reap confirmation on this path (contract §4 I9/S8).
        if (attempt.seal === 'none') attempt.seal = 'natural_exit';
        // Contract §2 tie rule: an exit at the deadline ts beats the deadline (先验交).
        if (this.pending !== null && this.pending.attempt === attempt.attempt && !this.pending.finalized && this.pending.kind === 'soft') {
          this.pending.finalized = true;
          const decision = this.decisions.find((d) => d.key === this.pending!.key);
          if (decision !== undefined) decision.result = 'superseded_by_exit';
          this.decidedKeys.add(this.pending.key);
          this.pending = null;
        }
        break;
      }
      case 'delivery_verified': {
        const attempt = this.currentAttempt(event);
        if (!attempt.exited) this.fail('sequence_violation', 'delivery_verified before process_exit', event.eventId);
        if (typeof data.delivered !== 'boolean' || typeof data.ok !== 'boolean') {
          this.fail('guard_failed', 'delivery_verified without delivered/ok', event.eventId);
        }
        const failure = data.failure === null || data.failure === undefined ? null : String(data.failure);
        if (failure !== null && !isDeliveryFailure(failure)) {
          this.fail('guard_failed', `delivery failure ${failure} outside the frozen six`, event.eventId);
        }
        this.delivery = { delivered: data.delivered as boolean, ok: data.ok as boolean, failure: failure as DeliveryFailure | null };
        if (data.delivered === true) this.delivery.deliveredByAttempt = attempt.attempt;
        const verification: Record<string, unknown> = {};
        for (const key of ['checkReturn', 'receiptOwnedByAttempt', 'commitDescendantOfBase']) {
          if (key in data) verification[key] = data[key];
        }
        if (Object.keys(verification).length > 0) this.verification = verification;
        if (typeof data.tieRule === 'string') this.observations.push({ type: `tie:${String(data.tieRule)}`, eventId: event.eventId });
        break;
      }
      case 'deadline_soft':
      case 'deadline_soft_due_replayed':
      case 'deadline_hard':
      case 'deadline_hard_due': {
        this.deadline(event, event.type.includes('hard') ? 'hard' : 'soft', data);
        break;
      }
      case 'supervisor_snapshot': {
        if (this.pending === null || this.pending.finalized || this.pending.kind !== 'soft') {
          this.fail('sequence_violation', 'snapshot without a pending soft-deadline decision', event.eventId);
        }
        this.counts.progressSnapshots += 1;
        const snapshotMs = isoToMs(event.ts);
        const windowMs = this.progressWindowMs();
        const evidence = this.progressReports.filter(
          (p) => p.attempt === this.pending!.attempt && isoToMs(p.ts) > snapshotMs - windowMs && isoToMs(p.ts) <= snapshotMs,
        ).length;
        if (typeof data.validEvidenceCount === 'number' && data.validEvidenceCount !== evidence) {
          this.fail('guard_failed', `snapshot evidence mismatch: fixture says ${String(data.validEvidenceCount)}, recomputed ${String(evidence)}`, event.eventId);
        }
        const alive = data.alive === true;
        this.pending.shouldExtend = alive && evidence > 0 && this.admission.extensionQuotaLeft > 0;
        break;
      }
      case 'extension_granted': {
        if (this.pending === null || this.pending.finalized || this.pending.kind !== 'soft') {
          this.fail('guard_failed', 'extension without a pending soft-deadline decision', event.eventId);
        }
        if (this.pending.shouldExtend !== true) {
          this.fail('guard_failed', 'extension granted while the guard says no', event.eventId);
        }
        if (this.admission.extensionQuotaLeft <= 0) this.fail('guard_failed', 'extension quota exhausted (one per ticket)', event.eventId);
        const attempt = this.attempts.get(this.pending.attempt);
        if (attempt === undefined || attempt.token === 'revoked') this.fail('sequence_violation', 'extension on a revoked attempt', event.eventId);
        this.admission.extensionQuotaLeft -= 1;
        this.counts.extensionsUsed += 1;
        attempt.hardDeadline = typeof data.hardDeadline === 'string' ? data.hardDeadline : msToIso(isoToMs(event.ts) + this.ctx.extensionMinutes * 60_000);
        this.state = 'extended';
        this.stateVersion += 1;
        const decision = this.decisions.find((d) => d.key === this.pending!.key);
        if (decision !== undefined) decision.result = 'extended';
        this.decidedKeys.add(this.pending.key);
        if (Array.isArray(data.sameTx)) this.observations.push({ type: `sameTx:${(data.sameTx as string[]).join('+')}`, eventId: event.eventId });
        this.pending = null;
        break;
      }
      case 'write_token_revoked': {
        const attempt = this.currentAttempt(event);
        if (attempt.token === 'revoked') this.fail('guard_failed', 'double revoke', event.eventId);
        attempt.token = 'revoked';
        if (this.pending !== null && this.pending.attempt === attempt.attempt && !this.pending.finalized) {
          this.pending.finalized = true;
          const decision = this.decisions.find((d) => d.key === this.pending!.key);
          if (decision !== undefined) decision.result = this.pending.kind === 'soft' ? 'revoke_no_extension' : 'revoke_hard_deadline';
          this.decidedKeys.add(this.pending.key);
          this.pending = null;
        }
        break;
      }
      case 'process_group_reaped': {
        const attempt = this.currentAttempt(event);
        if (attempt.token !== 'revoked') this.fail('sequence_violation', 'reap before write-token revoke (§4 order)', event.eventId);
        if (data.confirmed !== true) this.fail('guard_failed', 'reaped event without confirmation', event.eventId);
        if (attempt.seal === 'none') attempt.seal = 'reaped';
        break;
      }
      case 'process_group_reap_check_failed': {
        const attempt = this.currentAttempt(event);
        if (attempt.token !== 'revoked') this.fail('sequence_violation', 'reap check before revoke', event.eventId);
        attempt.seal = 'reap_failed';
        break;
      }
      case 'worktree_frozen': {
        const attempt = this.currentAttempt(event);
        if (attempt.token !== 'revoked') this.fail('sequence_violation', 'freeze before revoke', event.eventId);
        if (attempt.seal !== 'reaped' && attempt.seal !== 'natural_exit') {
          this.fail('sequence_violation', 'freeze before the process group is reclaimed', event.eventId);
        }
        for (const key of FREEZE_KEYS) {
          if (!(key in data)) this.fail('guard_failed', `frozen snapshot missing key ${key}`, event.eventId);
        }
        attempt.frozen = true;
        this.frozen.push({ ...(data as object), attempt: attempt.attempt, ts: event.ts } as FrozenWorktreeRecord);
        break;
      }
      case 'handoff_planned': {
        const previous = this.activeAttempt === null ? undefined : this.attempts.get(this.activeAttempt);
        if (previous === undefined) this.fail('sequence_violation', 'handoff without an attempt', event.eventId);
        if (!(previous.token === 'revoked' && previous.seal !== 'none' && previous.seal !== 'reap_failed' && previous.frozen)) {
          this.fail('sequence_violation', 'handoff planned before revoke/reap/freeze completed', event.eventId);
        }
        if (this.parked) this.fail('sequence_violation', 'handoff after needs_assignment', event.eventId);
        this.state = 'handoff';
        break;
      }
      case 'deadline_decision_recorded': {
        // explicit decision record for a reached deadline (S4: superseded_by_exit).
        const result = typeof data.result === 'string' ? data.result : '';
        if (result === '') this.fail('guard_failed', 'deadline_decision_recorded without result', event.eventId);
        if (this.pending !== null && !this.pending.finalized) {
          this.pending.finalized = true;
          const decision = this.decisions.find((d) => d.key === this.pending!.key);
          if (decision !== undefined && decision.result === 'pending') decision.result = result;
          this.decidedKeys.add(this.pending.key);
          this.pending = null;
          break;
        }
        const already = this.decisions.find((d) => d.result === result || d.result !== 'pending');
        void already;
        this.observations.push({ type: `decision_confirmed:${result}`, eventId: event.eventId });
        break;
      }
      case 'needs_assignment_entered': {
        const reason = typeof data.reason === 'string' ? data.reason : '';
        if (reason === '') this.fail('guard_failed', 'needs_assignment without reason', event.eventId);
        if (reason === 'takeover_unsafe') {
          const attempt = this.attempts.get(event.attempt ?? this.activeAttempt ?? -1);
          if (attempt === undefined || attempt.seal !== 'reap_failed') {
            this.fail('sequence_violation', 'takeover_unsafe requires an unconfirmed reap', event.eventId);
          }
        }
        if (reason.startsWith('delivery_failed:')) {
          if (this.delivery.failure === null) this.fail('sequence_violation', 'delivery_failed without a classified delivery', event.eventId);
        }
        if (reason === 'candidates_exhausted_after_timeout' && this.admission.chain.length > 1) {
          // allowed only when the later candidates were unusable; the fixture chain length 1 is the plain case
          if (!this.frozen.some((f) => f.attempt === this.activeAttempt)) this.fail('sequence_violation', 'candidates exhausted before freeze', event.eventId);
        }
        this.parked = true;
        this.needsAssignmentReason = reason;
        if (data.fallbackStarted === true) this.fail('sequence_violation', 'fallback must not start when parking unsafe', event.eventId);
        break;
      }
      case 'terminal_recorded': {
        if (this.terminalCount >= 1) this.fail('sequence_violation', 'second terminal_recorded (I4)', event.eventId);
        const final = data.finalState;
        if (final !== 'succeeded' && final !== 'stopped_auth' && final !== 'cancelled' && final !== 'needs_assignment') {
          this.fail('guard_failed', `bad finalState ${String(final)}`, event.eventId);
        }
        if (final === 'succeeded') {
          if (this.delivery.delivered !== true || this.delivery.ok !== true) {
            this.fail('guard_failed', 'succeeded without a verified delivery', event.eventId);
          }
        }
        if (final === 'needs_assignment' && !this.parked) {
          this.fail('sequence_violation', 'needs_assignment terminal without entry', event.eventId);
        }
        if (final === 'stopped_auth') {
          this.infraEvent = true;
          if (this.delivery.delivered === null) {
            const attempt = this.activeAttempt;
            this.delivery = { delivered: false, ok: false, failure: 'infrastructure_failed', reason: 'auth', ...(attempt !== null ? { sealedAttempt: attempt } : {}) };
          }
        }
        if (final === 'needs_assignment' && this.delivery.delivered === null) {
          this.delivery = { delivered: false, ok: false, failure: null, sealedAttempt: this.activeAttempt ?? undefined };
        }
        if (final === 'cancelled' && this.delivery.delivered === null) {
          this.delivery = { delivered: false, ok: false, failure: null, sealedAttempt: this.activeAttempt ?? undefined };
        }
        this.state = final;
        this.stateVersion += 1;
        this.terminalCount += 1;
        this.terminalTxId = event.txId ?? null;
        this.pendingNotifyTx = event.txId ?? null;
        if (data.intervention === true && this.needsAssignmentReason === null) this.needsAssignmentReason = 'intervention';
        break;
      }
      case 'notification_enqueued': {
        const txId = event.txId ?? null;
        if (this.pendingNotifyTx === null || txId !== this.pendingNotifyTx) {
          this.fail('sequence_violation', 'notification must share the terminal txId (I8)', event.eventId);
        }
        this.pendingNotifyTx = null;
        this.counts.terminalNotifications += 1;
        const eventId = typeof data.notificationEventId === 'string' ? data.notificationEventId : event.eventId;
        const derivedKind = this.state === 'needs_assignment' ? 'intervention' : 'terminal';
        this.notifications.push({
          eventId,
          kind: data.kind === 'intervention' || derivedKind === 'intervention' ? 'intervention' : 'terminal',
          txId: txId ?? '',
          terminalTxId: this.terminalTxId ?? '',
          state: 'pending',
          eventIds: [],
        });
        break;
      }
      case 'notification_delivered':
      case 'notification_redelivered': {
        const note = this.notifications.find((n) => n.eventId === event.eventId) ?? this.notifications.find((n) => n.eventId === data.notificationEventId);
        if (note === undefined) this.fail('sequence_violation', 'delivery for an unknown notification', event.eventId);
        if (event.type === 'notification_redelivered') {
          if (event.eventId !== note!.eventId) this.fail('guard_failed', 'redelivery must reuse the notification eventId (I5)', event.eventId);
        }
        note!.state = 'in_flight';
        note!.eventIds.push(event.eventId);
        this.counts.outboxDeliveries += 1;
        break;
      }
      case 'notification_acked': {
        const note = this.notifications.find((n) => n.eventId === data.notificationEventId) ?? this.notifications.find((n) => n.state !== 'acked');
        if (note === undefined) this.fail('sequence_violation', 'ack for an unknown notification', event.eventId);
        this.counts.acks += 1;
        if (note!.state === 'acked') {
          this.observations.push({ type: 'duplicate_ack_noop', eventId: event.eventId });
          break;
        }
        note!.state = 'acked';
        break;
      }
      case 'late_artifact_quarantined': {
        if (typeof data.path !== 'string' || typeof data.sha256 !== 'string') {
          this.fail('guard_failed', 'quarantine needs path + sha256', event.eventId);
        }
        const attempt = this.attempts.get(event.attempt ?? -1);
        if (attempt === undefined || attempt.token !== 'revoked') {
          this.fail('guard_failed', 'late artifact from an attempt that still holds the write token', event.eventId);
        }
        this.counts.quarantined += 1;
        this.quarantinedArtifacts.push({ path: data.path, sha256: data.sha256, attempt: event.attempt as number, movedAttribution: false });
        break;
      }
      case 'duplicate_event_injected': {
        // Reached only if its id was NOT already seen; then it is not a duplicate and must be rejected.
        this.fail('guard_failed', 'duplicate_event_injected but the id was never seen', event.eventId);
        break;
      }
      case 'supervisor_crashed': {
        this.observations.push({ type: 'crashed', eventId: event.eventId });
        break;
      }
      case 'supervisor_restarted': {
        if (data.oldProcessRelaunched === true) {
          this.fail('sequence_violation', 'restart must never relaunch the old process', event.eventId);
        }
        this.observations.push({ type: 'restarted', eventId: event.eventId });
        break;
      }
      default: {
        if (!isObservationOnly(event.type)) this.fail('unknown_event', `unknown event type ${event.type}`, event.eventId);
      }
    }
  }

  private readonly progressReports: Array<{ attempt: number; ts: string }> = [];

  private deadline(event: NormalizedEvent, kind: 'soft' | 'hard', data: Record<string, unknown>): void {
    const attempt = kind === 'soft' ? this.softDeadlineOf(event) : this.hardDeadlineOf(event);
    const due = typeof data.dueSince === 'string' ? data.dueSince : attempt ?? event.ts;
    const key = `${kind}@${due}`;
    if (this.decidedKeys.has(key) || (this.pending !== null && this.pending.key === key)) {
      this.observations.push({ type: 'already_decided', eventId: event.eventId });
      return;
    }
    if (this.state === 'none' || this.state === 'queued') {
      this.fail('sequence_violation', 'deadline without a running attempt', event.eventId);
    }
    this.counts.deadlineDecisions += 1;
    if (PARKED_OR_TERMINAL.has(this.state as JobState)) {
      this.decisions.push({ key, kind, result: 'discarded_run_terminal', ts: event.ts });
      this.decidedKeys.add(key);
      return;
    }
    const current = this.activeAttempt === null ? undefined : this.attempts.get(this.activeAttempt);
    if (current !== undefined && current.exited) {
      // exit at the same-or-earlier ts: 先验交, the deadline records one superseded decision
      this.decisions.push({ key, kind, result: 'superseded_by_exit', ts: event.ts });
      this.decidedKeys.add(key);
      return;
    }
    if (kind === 'hard') {
      this.decisions.push({ key, kind, result: 'revoke_hard_deadline', ts: event.ts });
      this.decidedKeys.add(key);
      return;
    }
    // soft deadline on a live attempt: pending until snapshot/exit finalizes it
    this.pending = { key, kind, attempt: this.activeAttempt as number, finalized: false, shouldExtend: null, ts: event.ts };
    this.decisions.push({ key, kind, result: 'pending', ts: event.ts });
  }

  private softDeadlineOf(event: NormalizedEvent): string | null {
    const attempt = event.attempt === undefined ? undefined : this.attempts.get(event.attempt);
    return attempt?.softDeadline ?? null;
  }

  private hardDeadlineOf(event: NormalizedEvent): string | null {
    const attempt = event.attempt === undefined ? undefined : this.attempts.get(event.attempt);
    return attempt?.hardDeadline ?? null;
  }

  project(): RunProjection {
    const tokens: TokenRecord[] = [...this.attempts.values()].map((a) => ({
      attempt: a.attempt,
      state: a.token,
      seal: a.seal,
      frozen: a.frozen,
    }));
    const attemptWorktrees: Record<string, string> = {};
    for (const a of this.attempts.values()) {
      if (a.worktree !== null) attemptWorktrees[String(a.attempt)] = a.worktree;
    }
    const state = this.state;
    const projection: RunProjection = {
      runId: this.ctx.runId,
      taskId: this.ctx.taskId,
      projectKey: this.ctx.projectKey,
      state,
      stateVersion: this.stateVersion,
      counts: { ...this.counts },
      delivery: { ...this.delivery },
      verification: this.verification === null ? null : { ...this.verification },
      admission: { ...this.admission },
      decisions: this.decisions.map((d) => ({ ...d })),
      notifications: this.notifications.map((n) => ({ ...n, eventIds: [...n.eventIds] })),
      tokens,
      frozen: this.frozen.map((f) => ({ ...f })),
      quarantinedArtifacts: this.quarantinedArtifacts.map((q) => ({ ...q })),
      terminalCount: this.terminalCount,
      terminalTxId: this.terminalTxId,
      infraEvent: this.infraEvent,
      needsAssignmentReason: this.needsAssignmentReason,
      attemptWorktrees,
      observations: [...this.observations],
      lastExitCode: this.lastExitCode,
      statusLine: () => String(state),
    };
    return projection;
  }
}

function isDeliveryFailure(value: string): value is DeliveryFailure {
  return (
    value === 'missing_receipt' ||
    value === 'invalid_receipt' ||
    value === 'missing_commit' ||
    value === 'invalid_commit' ||
    value === 'verification_failed' ||
    value === 'infrastructure_failed'
  );
}

/**
 * Contract §7 replay: merge by (ts, seq) and apply one by one. Exit-vs-deadline
 * ties are resolved by the reducer rule (先验交), so the verdict is identical
 * regardless of the input array order (perturbation `tieSwap`).
 */
export function replayScenario(events: readonly NormalizedEvent[], ctx: ReplayContext): RunProjection {
  const merged = [...events].sort(
    (a, b) => isoToMs(a.ts) - isoToMs(b.ts) || (a.seq ?? 0) - (b.seq ?? 0),
  );
  const reducer = new RunReducer(ctx);
  for (const event of merged) reducer.apply(event);
  return reducer.project();
}

/** v1-compatible projection (contract §5): the old reader must never count exit 0 + missing receipt as success. */
export function projectToV1LedgerRow(p: RunProjection): {
  exitCode: number;
  failure: 'none' | 'other';
  delivered: boolean;
  ok: boolean;
} {
  const ok = p.delivery.ok === true;
  return {
    exitCode: p.lastExitCode ?? 0,
    failure: ok ? 'none' : 'other',
    delivered: p.delivery.delivered === true,
    ok,
  };
}
