/**
 * PF-ROUTING-02B3 · managed-job CLI wiring: `flow run --managed`, `flow job …`.
 *
 * This is the production wiring layer for the frozen 02B contract. It owns
 * what B1/B2 deliberately left out (their module reviews: "CLI 注册、真实台账、
 * DSH 接收端转 02B3"):
 *
 * - M1 acceptance through the published CLI entry: `flow run --managed`
 *   persists job_submitted + plan_frozen, optionally launches the (detached)
 *   short local executor and returns immediately. There is no resident
 *   supervisor: every later command rebuilds the projection from the journal,
 *   so recovery never depends on the original CLI process staying alive.
 *   Foreground `flow run --task=…` behavior is untouched (compatibility).
 * - The journal is the single source of truth: `flow job status` derives
 *   state/counters/deadlines/notifications from persisted events only.
 * - P2-1 residual: delivery verification runs the REAL check-return
 *   (`src/commands/check-return.ts`), never the B1 stub; this module does not
 *   reference `JobSupervisor`'s verification path at all.
 * - P2-2 residual: pure observations append without advancing the CAS
 *   version (option "纯观察不推进 run 版本"); the only externally readable
 *   version is the event-derived runVersion, which equals the reducer's
 *   stateVersion by construction (bump types: job_submitted, attempt_started,
 *   extension_granted, terminal_recorded — the same set the reducer counts).
 * - P3-2/P3-3 residuals: every mutating call runs an fsync sweep over the
 *   WAL/outbox/projection/event files it may have written (frozen B2
 *   `writeJson` cannot be edited from this whitelist; the sweep makes the
 *   wired path durable), and `notification.rowEventId` gets wiring semantics:
 *   it must name the `notification_enqueued` row inside the same tx.
 * - M3 fail-closed DSH transport (`src/core/job-dsh-transport.ts`): without a
 *   named receiver the probe reports unavailable and the closure is BLOCKED;
 *   in-process fakes are never used to pretend a real notification happened.
 *
 * Contract anchors: §1 identifiers, §2 state machine, §3 deadlines/budget,
 * §4 takeover order (revoke → confirmed reap → freeze → replacement; late
 * old outputs quarantined), §5 events/outbox/ACK, plan §八 rollback point
 * (stop intake, drain or freeze in-flight, hand over un-acked).
 */

import { execFileSync, spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  statSync,
  closeSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { JobJournal, resolveProjectKey } from '../core/job-journal.ts';
import type { EventInput, JournalEvent, OutboxRecord } from '../core/job-journal.ts';
import { projectAttemptObservations, type AttemptObservation } from '../core/attempt-observation.ts';
import { NotificationSender } from '../core/job-notifications.ts';
import { RunReducer, isoToMs, msToIso } from '../core/managed-job.ts';
import type { NormalizedEvent, RunProjection } from '../core/managed-job.ts';
import { validateAttemptReceipt, verifyDeliveryCommit, resolveGitSha } from '../core/delivery.ts';
import type { DeliveryFailure } from '../core/delivery.ts';
import { inspectWorktree } from './job-supervisor.ts';
import { checkReturn, CheckReturnInputError } from './check-return.ts';
import { parseTaskPackageJson, TaskPackageError } from '../core/task-package.ts';
import { ContractSealError, verifyContractSeal } from '../core/contract-seal.ts';
import { loadFlowConfig, ConfigError } from '../core/config.ts';
import { resolveFlowHome } from '../core/home.ts';
import { DshNotifyTransport, resolveNomination } from '../core/job-dsh-transport.ts';
import { runBudgetRequestId } from '../core/run-budget.ts';
import type { ManagedRunBudgetBinding, RunBudgetSummary } from '../core/run-budget.ts';
import {
  lookupRunBudgetReserved,
  managedRunBudgetSummary,
  reserveRunBudgetAttempt,
  resolveRunBudget,
  settleRunBudgetAttempt,
} from './run-budget.ts';
import type { ManagedRunBudgetIssue } from './run-budget.ts';
import {
  captureE1Admission,
  e1RefusalHint,
  e1RefusalMessage,
  E1AdmissionError,
} from './e1-admission.ts';

export const MANAGED_POLICY_VERSION = '02B-contract-v1';

/** Input problems (bad flags/packages/unknown runs) exit 2; runtime failures exit 1. */
export class ManagedJobInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;
  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'ManagedJobInputError';
    this.hint = hint;
    this.path = path;
  }
}

export class ManagedJobRuntimeError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ManagedJobRuntimeError';
    this.code = code;
  }
}

/** Budget gate failure: runtime exit 1 that preserves the stable gate code and per-attempt evidence. */
export class ManagedBudgetError extends ManagedJobRuntimeError {
  readonly gateCode: string;
  readonly phase: 'reserve' | 'settle';
  readonly issue: ManagedRunBudgetIssue;
  readonly budget: RunBudgetSummary | undefined;
  constructor(phase: 'reserve' | 'settle', gateCode: string, message: string, issue: ManagedRunBudgetIssue, budget?: RunBudgetSummary) {
    super(gateCode, message);
    this.name = 'ManagedBudgetError';
    this.gateCode = gateCode;
    this.phase = phase;
    this.issue = issue;
    this.budget = budget;
  }
}

// ---------------------------------------------------------------------------
// plan snapshot (persisted in plan_frozen; recovery reads it back)
// ---------------------------------------------------------------------------

export interface ManagedRunPlan {
  runId: string;
  taskId: string;
  projectKey: string;
  repoDir: string;
  setupSha: string;
  baseSha: string;
  chain: string[];
  minutes: number;
  extensionMinutes: number;
  totalBudgetMinutes: number;
  receiptPath: string;
  allowedPaths: string[];
  forbiddenPaths: string[];
  requireCommit: boolean;
  checkReturn: boolean;
  criteriaIds: string[];
  /** Shell command template for the (fake) local executor; '' = never launch. */
  cmd: string;
  /** Task package path as seen at accept time (repo-relative when inside). */
  taskPackageRel: string;
  stateDir: string;
  /** Explicit local budget binding frozen with the plan; absent = budget disabled (legacy plans). */
  budget?: ManagedRunBudgetBinding;
}

// ---------------------------------------------------------------------------
// process observation helpers (event-driven; nothing here polls on a timer)
// ---------------------------------------------------------------------------

function gitTextSafe(repo: string, args: string[]): string | undefined {
  try {
    return execFileSync('git', args, {
      cwd: repo,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }).trimEnd();
  } catch {
    return undefined;
  }
}

function groupAlive(pgid: number): boolean {
  if (pgid <= 0) return false;
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (error) {
    // ESRCH: group gone. Anything else (EPERM / zombie holding the pgid) →
    // not provably gone; the caller keeps waiting instead of claiming success.
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ESRCH') return false;
    return true;
  }
}

async function waitGroupGone(pgid: number, budgetMs: number): Promise<boolean> {
  const start = Date.now();
  while (groupAlive(pgid)) {
    if (Date.now() - start > budgetMs) return false;
    await new Promise((r) => setTimeout(r, 40));
  }
  return true;
}

/** §4 step 2: SIGTERM the real process group, escalate to SIGKILL, confirm. */
async function reapProcessGroup(pgid: number): Promise<'confirmed' | 'failed'> {
  if (!groupAlive(pgid)) return 'confirmed';
  try {
    process.kill(-pgid, 'SIGTERM');
  } catch {
    // already gone
  }
  if (await waitGroupGone(pgid, 1500)) return 'confirmed';
  try {
    process.kill(-pgid, 'SIGKILL');
  } catch {
    // already gone
  }
  return (await waitGroupGone(pgid, 3000)) ? 'confirmed' : 'failed';
}

const QUOTA_PATTERNS = ['429', 'too many requests', 'rate limit', 'quota'];
const AUTH_PATTERNS = ['not logged in', 'unauthorized', 'login required', 'unauthenticated'];

function classifyOutput(text: string): 'quota' | 'auth' | null {
  const lower = text.toLowerCase();
  if (QUOTA_PATTERNS.some((p) => lower.includes(p))) return 'quota';
  if (AUTH_PATTERNS.some((p) => lower.includes(p))) return 'auth';
  return null;
}

function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// ---------------------------------------------------------------------------
// ManagedLedger — JobJournal wrapper with the B3 wiring rules
// ---------------------------------------------------------------------------

/** Types whose successful commit advances the run version by exactly 1 (§1). */
export const VERSION_BUMP_TYPES = new Set(['job_submitted', 'attempt_started', 'extension_granted', 'terminal_recorded']);

export function isBumpEvent(event: NormalizedEvent): boolean {
  return VERSION_BUMP_TYPES.has(event.type);
}

interface CommitNotification {
  rowEventId: string;
  notificationEventId: string;
  ts: string;
  kind: 'terminal' | 'intervention';
  payload: Record<string, unknown>;
}

export class ManagedLedger {
  readonly ledgerRoot: string;
  readonly journal: JobJournal;
  /** Meter for the P3-2 evidence trail: fsyncs performed by the sweep. */
  fsyncCount = 0;

  constructor(ledgerRoot: string, projectKey: string) {
    this.ledgerRoot = ledgerRoot;
    this.journal = JobJournal.open(ledgerRoot, projectKey);
    this.journal.init();
  }

  /**
   * P3-2 durability sweep: after each mutating journal call, fsync every
   * WAL marker / outbox / projection / event / ack file that could have been
   * written plus the directories (best effort; on macOS directory fsync may
   * be a no-op — file fsync + atomic rename still holds). A missing file is
   * simply not flushed; the sweep never fabricates durability failures.
   */
  sweep(): void {
    const dirs = [
      this.journal.partitionDir,
      this.journal.outboxDir,
      this.journal.txDir,
      dirname(this.journal.projectionFile),
    ];
    const files = [this.journal.eventsFile, this.journal.acksFile, this.journal.projectionFile];
    for (const dir of [this.journal.outboxDir, this.journal.txDir]) {
      if (!existsSync(dir)) continue;
      for (const name of readdirSync(dir)) files.push(join(dir, name));
    }
    for (const file of files) {
      try {
        if (!statSync(file).isFile()) continue;
        const fd = openSync(file, 'r');
        try {
          fsyncSync(fd);
          this.fsyncCount += 1;
        } finally {
          closeSync(fd);
        }
      } catch {
        // missing/unreadable: nothing to flush
      }
    }
    for (const dir of dirs) {
      try {
        const fd = openSync(dir, 'r');
        try {
          fsyncSync(fd);
          this.fsyncCount += 1;
        } finally {
          closeSync(fd);
        }
      } catch {
        // directory fsync unsupported — tolerated
      }
    }
  }

  /**
   * CAS state-change commit: only for txs that carry a bump event
   * (otherwise use appendEvents). The journal's own terminal+outbox pairing
   * applies when the tx includes a notification_enqueued row.
   */
  commitState(runId: string, txId: string, events: NormalizedEvent[]): { stateVersionBefore: number; stateVersionAfter: number } {
    const notification = notificationFromTx(events);
    const inputs = events.map((event) => toEventInput(runId, event));
    const expected = this.runVersion(runId);
    // NB: commitTransition takes the partition lock itself; do not nest exclusive().
    this.journal.commitTransition({
      runId,
      expectedStateVersion: expected,
      txId,
      events: inputs,
      ...(notification !== null ? { notification } : {}),
    });
    this.sweep();
    return { stateVersionBefore: expected, stateVersionAfter: expected + 1 };
  }

  /** Crash repair on restart: finalize/roll back WAL markers, rebuild outbox. */
  recoverJournal(): void {
    this.journal.recover();
    this.sweep();
  }

  /** Pure observation / non-bump append (P2-2: never advances the version). */
  appendEvents(runId: string, events: NormalizedEvent[]): void {
    for (const event of events) {
      const input = toEventInput(runId, event);
      input.stateVersionBefore = null;
      input.stateVersionAfter = null;
      this.journal.appendEvent(input);
    }
    this.sweep();
  }

  runVersion(runId: string): number {
    let version = 0;
    for (const event of this.journal.readEvents()) {
      if (event.runId === runId && typeof event.stateVersionAfter === 'number' && event.stateVersionAfter > version) version = event.stateVersionAfter;
    }
    return version;
  }

  /** Reducer rebuilt from persisted events only — the single projection source. */
  reducerFor(runId: string): RunReducer {
    const events = this.runEvents(runId);
    if (events.length === 0) throw new ManagedJobInputError(`No events for run ${runId}.`, 'Accept the run with flow run --managed first.');
    const ctx = planContextFromEvents(events);
    const reducer = new RunReducer(ctx);
    for (const event of events) reducer.apply(fromJournalEvent(event));
    return reducer;
  }

  runEvents(runId: string): JournalEvent[] {
    return this.journal.readEvents().filter((event) => event.runId === runId);
  }

  outboxRecords(): OutboxRecord[] {
    return this.journal.readOutboxRecords();
  }

  ackLines(): number {
    return this.journal.readAckLines().filter((line) => !line.duplicate).length;
  }

  sender(): NotificationSender {
    return new NotificationSender(this.journal);
  }
}

function toEventInput(runId: string, event: NormalizedEvent): EventInput {
  return {
    eventId: event.eventId,
    ts: event.ts,
    runId,
    type: event.type,
    attempt: event.attempt ?? null,
    txId: event.txId ?? null,
    payload: (event.data ?? {}) as Record<string, unknown>,
  };
}

export function fromJournalEvent(event: JournalEvent): NormalizedEvent {
  return {
    eventId: event.eventId,
    ts: event.ts,
    type: event.type,
    runId: event.runId,
    attempt: event.attempt ?? undefined,
    txId: event.txId ?? undefined,
    data: (event.payload ?? {}) as Record<string, unknown>,
  };
}

/**
 * P3-3 semantics: a terminal tx that includes its notification_enqueued row
 * also materializes the outbox record, and `rowEventId` must name that row.
 * Frozen B2 code ignores the field; the wiring validates it.
 */
function notificationFromTx(events: NormalizedEvent[]): CommitNotification | null {
  const enqueued = events.find((e) => e.type === 'notification_enqueued');
  const terminal = events.find((e) => e.type === 'terminal_recorded');
  if (terminal === undefined || enqueued === undefined) return null;
  const data = enqueued.data ?? {};
  const notificationEventId = typeof data.notificationEventId === 'string' ? data.notificationEventId : '';
  if (notificationEventId === '') {
    throw new ManagedJobInputError('notification_enqueued without payload.notificationEventId.', 'Enqueue the notification with the id committed alongside the terminal record.');
  }
  const kind = data.kind === 'intervention' ? 'intervention' : 'terminal';
  return {
    rowEventId: enqueued.eventId,
    notificationEventId,
    ts: enqueued.ts,
    kind,
    payload: data as Record<string, unknown>,
  };
}

function planContextFromEvents(events: JournalEvent[]): {
  runId: string;
  taskId: string;
  projectKey: string;
  minutes: number;
  extensionMinutes: number;
  setupSha: string;
} {
  const frozen = events.find((e) => e.type === 'plan_frozen');
  const payload = (frozen?.payload ?? {}) as Record<string, unknown>;
  return {
    runId: events[0]!.runId,
    taskId: String(payload.taskId ?? events.find((e) => e.taskId !== null)?.taskId ?? ''),
    projectKey: events[0]!.projectKey,
    minutes: typeof payload.minutes === 'number' ? payload.minutes : 30,
    extensionMinutes: typeof payload.extensionMinutes === 'number' ? payload.extensionMinutes : 15,
    setupSha: String(payload.setupSha ?? ''),
  };
}

function fullPlan(events: JournalEvent[]): ManagedRunPlan {
  const frozen = events.find((e) => e.type === 'plan_frozen');
  const payload = (frozen?.payload ?? {}) as Record<string, unknown>;
  const runId = events[0]?.runId ?? '';
  const rawBudget = payload.budget;
  let budget: ManagedRunBudgetBinding | undefined;
  if (rawBudget !== null && typeof rawBudget === 'object' && !Array.isArray(rawBudget)) {
    const record = rawBudget as Record<string, unknown>;
    if (
      typeof record.ledger === 'string' && record.ledger !== '' &&
      typeof record.approvalRef === 'string' && record.approvalRef !== '' &&
      typeof record.unit === 'string' && record.unit !== ''
    ) {
      budget = { ledger: record.ledger, approvalRef: record.approvalRef, unit: record.unit };
    }
  }
  const plan: ManagedRunPlan = {
    runId,
    taskId: String(payload.taskId ?? ''),
    projectKey: String(payload.projectKey ?? ''),
    repoDir: String(payload.repoDir ?? ''),
    setupSha: String(payload.setupSha ?? ''),
    baseSha: String(payload.baseSha ?? ''),
    chain: Array.isArray(payload.chain) ? payload.chain.map(String) : [],
    minutes: typeof payload.minutes === 'number' ? payload.minutes : 30,
    extensionMinutes: typeof payload.extensionMinutes === 'number' ? payload.extensionMinutes : 15,
    totalBudgetMinutes: typeof payload.totalBudgetMinutes === 'number' ? payload.totalBudgetMinutes : 30,
    receiptPath: String(payload.receiptPath ?? ''),
    allowedPaths: Array.isArray(payload.allowedPaths) ? payload.allowedPaths.map(String) : [],
    forbiddenPaths: Array.isArray(payload.forbiddenPaths) ? payload.forbiddenPaths.map(String) : [],
    requireCommit: payload.requireCommit === true,
    checkReturn: payload.checkReturn === true,
    criteriaIds: Array.isArray(payload.criteriaIds) ? payload.criteriaIds.map(String) : [],
    cmd: String(payload.cmd ?? ''),
    taskPackageRel: String(payload.taskPackageRel ?? ''),
    stateDir: String(payload.stateDir ?? ''),
    ...(budget !== undefined ? { budget } : {}),
  };
  // a deferred launch (flow job start --cmd) binds the executor on the
  // attempt_started rows; later attempts inherit the newest binding.
  for (const event of events) {
    if (event.type === 'attempt_started') {
      const startedPayload = (event.payload ?? {}) as Record<string, unknown>;
      if (typeof startedPayload.cmd === 'string' && startedPayload.cmd !== '') plan.cmd = startedPayload.cmd;
    }
  }
  return plan;
}

/** Locate the partition holding `runId` (projectKey scan, read-only grep). */
export function findRun(ledgerRoot: string, runId: string): ManagedLedger {
  const projectsDir = join(ledgerRoot, 'projects');
  if (existsSync(projectsDir)) {
    for (const name of readdirSync(projectsDir).sort()) {
      const eventsFile = join(projectsDir, name, 'events.jsonl');
      if (!existsSync(eventsFile)) continue;
      let text = '';
      try {
        text = readFileSync(eventsFile, 'utf8');
      } catch {
        continue;
      }
      if (text.includes(`"runId":"${runId}"`)) {
        return new ManagedLedger(ledgerRoot, name);
      }
    }
  }
  throw new ManagedJobInputError(`No managed run ${runId} under ${ledgerRoot}.`, 'Check --ledger-root (default $FLOW_HOME/job-ledger); flow job list shows known runs.');
}

export function defaultLedgerRoot(): string {
  return join(resolveFlowHome(), 'job-ledger');
}

// ---------------------------------------------------------------------------
// intake marker (rollback point: stop intake first, drain or freeze)
// ---------------------------------------------------------------------------

function acceptingFile(ledgerRoot: string): string {
  return join(ledgerRoot, 'state', 'accepting.json');
}

export function readAccepting(ledgerRoot: string): { accepting: boolean; at: string | null; reason: string | null } {
  try {
    const parsed: unknown = JSON.parse(readFileSync(acceptingFile(ledgerRoot), 'utf8'));
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const value = parsed as Record<string, unknown>;
      return {
        accepting: value.accepting !== false,
        at: typeof value.at === 'string' ? value.at : null,
        reason: typeof value.reason === 'string' ? value.reason : null,
      };
    }
  } catch {
    // no marker = intake open
  }
  return { accepting: true, at: null, reason: null };
}

function writeAccepting(ledgerRoot: string, accepting: boolean, reason: string, now: string): void {
  mkdirSync(dirname(acceptingFile(ledgerRoot)), { recursive: true });
  writeFileSync(acceptingFile(ledgerRoot), `${JSON.stringify({ accepting, at: now, ...(reason !== '' ? { reason } : {}) }, null, 2)}\n`, 'utf8');
}

// ---------------------------------------------------------------------------
// accept: `flow run --managed`
// ---------------------------------------------------------------------------

function taskIdValid(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value);
}

export interface AcceptInput {
  dir: string;
  taskPath: string;
  /** `--book=<file>` optional explicit task book; default is beside the task, 任务书-<task.id>.md. */
  bookPath?: string;
  ledgerRoot?: string;
  cmd?: string;
  now?: string;
  /** Explicit budget pair (both or neither): `--budget-ledger` / `--budget-approval-ref`. */
  budgetLedger?: string;
  budgetApprovalRef?: string;
}

export interface AcceptResult {
  ok: true;
  accepted: true;
  runId: string;
  jobId: string;
  state: string;
  launched: boolean;
  pid: number | null;
  worktree: string | null;
  softDeadline: string | null;
  ledgerRoot: string;
  receiptPath: string;
  plan: Pick<ManagedRunPlan, 'taskId' | 'chain' | 'minutes' | 'extensionMinutes' | 'requireCommit' | 'checkReturn' | 'baseSha'>;
  budget?: RunBudgetSummary;
}

export function acceptManagedRun(input: AcceptInput): AcceptResult {
  const dir = resolve(input.dir);
  const taskPath = resolve(input.taskPath);
  // Explicit budget input errors exit 2 before any stateDir/journal/worktree/spawn
  // or budget-ledger write: resolveRunBudget only reads and replays the ledger.
  let budgetBinding: ManagedRunBudgetBinding | undefined;
  if (input.budgetLedger !== undefined || input.budgetApprovalRef !== undefined) {
    const resolved = resolveRunBudget({ ledger: input.budgetLedger, approvalRef: input.budgetApprovalRef, cwd: process.cwd() });
    if (resolved.kind === 'error') {
      throw new ManagedJobInputError(resolved.error.message, resolved.error.hint, resolved.error.path);
    }
    if (resolved.kind === 'enabled') {
      budgetBinding = { ledger: resolved.ledger, approvalRef: resolved.approvalRef, unit: resolved.state.unit };
    }
  }
  let admission;
  try {
    admission = captureE1Admission({
      cwd: process.cwd(),
      taskPath,
      ...(input.bookPath !== undefined ? { bookPath: input.bookPath } : {}),
    });
  } catch (error) {
    if (error instanceof E1AdmissionError) {
      const message = error.code.startsWith('task-') ? `Cannot read task package: ${taskPath}` : error.message;
      throw new ManagedJobInputError(message, 'Pass --task=<file> with a readable task package JSON; no managed run was accepted and nothing was written.');
    }
    throw error;
  }
  if (!admission.decision.allowed) {
    throw new ManagedJobInputError(
      e1RefusalMessage(admission.decision),
      e1RefusalHint(admission.decision),
      taskPath,
    );
  }
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const now = input.now ?? new Date().toISOString();
  const gate = readAccepting(ledgerRoot);
  if (!gate.accepting) {
    throw new ManagedJobRuntimeError('intake_closed', `Managed intake is closed${gate.reason !== null && gate.reason !== '' ? ` (${gate.reason})` : ''}; new submissions are refused until flow job resume.`);
  }
  let parsedTask: ReturnType<typeof parseTaskPackageJson>;
  try {
    parsedTask = parseTaskPackageJson(admission.taskRaw);
  } catch (error) {
    if (error instanceof TaskPackageError) {
      throw new ManagedJobInputError(`Invalid task package: ${error.message}`, 'Fix the task package; managed acceptance uses the same parse as brief/check-return.', taskPath);
    }
    throw error;
  }
  // PF-CONTRACT-01-FIX C1/C3: the managed path is a second entry point to the same
  // run command, so it must pass the same dispatch seal preflight as dispatch/run.
  // Verify the one snapshot of original file bytes right after parsing and before
  // ANY side effect (mkdirSync(stateDir), plan freeze, journal commit, launch).
  if (parsedTask.task.dispatchContract !== undefined) {
    try {
      verifyContractSeal({
        cwd: dir,
        taskPath,
        taskBytes: admission.taskBytes,
        task: { ...parsedTask.task, dispatchContract: parsedTask.task.dispatchContract },
        raw: parsedTask.raw,
      });
    } catch (error) {
      if (error instanceof ContractSealError) {
        throw new ManagedJobInputError(
          error.message,
          'Use the committed task package bytes with the matching approved external seal; for contract changes, raise plan_version and obtain a fresh approval and seal before retrying. No managed run was accepted and nothing was written.',
          error.path,
        );
      }
      throw error;
    }
  }
  const task = parsedTask.task;
  if (!taskIdValid(task.id)) {
    throw new ManagedJobInputError(`Task id ${task.id} is not usable for managed runs (letters/digits/underscores/hyphens only).`, 'Fix the task package id.');
  }
  const estimate = task.estimate;
  const minutes = estimate !== undefined && Number.isInteger(estimate.minutes) && estimate.minutes > 0 ? estimate.minutes : 30;
  const extensionMinutes = estimate !== undefined && Number.isInteger(estimate.extensionMinutes) && estimate.extensionMinutes > 0
    ? estimate.extensionMinutes
    : Math.ceil(minutes * 0.5);
  const chainRaw = estimate !== undefined ? [estimate.primary ?? '', ...estimate.fallback] : ['cmd-primary'];
  const chain = [...new Set(chainRaw.map((alias) => alias.trim()).filter((alias) => alias !== ''))];
  if (chain.length === 0) {
    throw new ManagedJobInputError('Frozen candidate chain is empty (estimate.primary/fallback resolve to nothing).', 'Fix the estimate block; managed acceptance refuses an unfrozen chain.');
  }
  const delivery = task.delivery ?? { requireCommit: false, checkReturn: false, base: 'HEAD' };
  const headSha = resolveGitSha(dir, 'HEAD');
  if (headSha === undefined) throw new ManagedJobInputError(`Cannot resolve HEAD of ${dir}.`, 'Run --managed inside the target git repository (or pass --dir).');
  const baseRef = delivery.base ?? 'HEAD';
  const baseSha = baseRef === 'HEAD' ? headSha : resolveGitSha(dir, baseRef);
  if (baseSha === undefined) {
    throw new ManagedJobInputError(`Cannot resolve delivery.base ${baseRef}.`, 'Point delivery.base at a commit reachable from this repository.');
  }
  let project = '';
  try {
    project = loadFlowConfig(dir).project;
  } catch (error) {
    if (error instanceof ConfigError) project = basename(dir);
    else throw error;
  }
  const projectKey = resolveProjectKey(dir, project !== '' ? project : basename(dir));
  const runId = randomUUID();
  const stateDir = join(ledgerRoot, 'runs', runId);
  const plan: ManagedRunPlan = {
    runId,
    taskId: task.id,
    projectKey,
    repoDir: dir,
    setupSha: headSha,
    baseSha,
    chain,
    minutes,
    extensionMinutes,
    totalBudgetMinutes: minutes * chain.length + extensionMinutes,
    receiptPath: `docs/engineering/tasks/交付-${task.id}.md`,
    allowedPaths: task.allowedPaths ?? [],
    forbiddenPaths: task.forbiddenPaths ?? [],
    requireCommit: delivery.requireCommit === true,
    checkReturn: delivery.checkReturn === true,
    criteriaIds: task.criteria.map((criterion) => criterion.id),
    cmd: input.cmd ?? '',
    taskPackageRel: taskPath.startsWith(dir + '/') ? taskPath.slice(dir.length + 1) : taskPath,
    stateDir,
    ...(budgetBinding !== undefined ? { budget: budgetBinding } : {}),
  };
  const events: NormalizedEvent[] = [
    { eventId: randomUUID(), ts: now, type: 'job_submitted', data: { jobId: `JOB-${runId}` } },
    { eventId: randomUUID(), ts: now, type: 'plan_frozen', data: { ...plan, policyVersion: MANAGED_POLICY_VERSION, extensionQuota: 1 } },
  ];
  let launched = false;
  let pid: number | null = null;
  let worktree: string | null = null;
  let softDeadline: string | null = null;
  let reserved = false;
  try {
    // Reserve BEFORE the acceptance journal exists: a rejected reserve leaves no
    // listable accepted job, no participant stateDir, no worktree, and no
    // attempt_started row (not even an empty job-ledger partition is created).
    if (plan.cmd !== '' && plan.budget !== undefined) {
      reserveAttemptBudget(plan, 1);
      reserved = true;
    }
    const ledger = new ManagedLedger(ledgerRoot, projectKey);
    mkdirSync(stateDir, { recursive: true });
    ledger.commitState(runId, `TX-${runId}-accept`, events);
    if (plan.cmd !== '') {
      const start = launchReservedAttempt(ledger, plan, 1, now);
      launched = true;
      pid = start.pid;
      worktree = start.worktree;
      softDeadline = start.softDeadline;
    }
  } catch (error) {
    if (reserved) {
      const issue = settleAttemptBudget(plan, 1);
      if (issue !== undefined) {
        throw new ManagedBudgetError(
          'settle',
          issue.code,
          `Managed accept failed after reserving attempt 1 (${error instanceof Error ? error.message : String(error)}) and the worst-case settle also failed [${issue.code}]: ${issue.message}`,
          issue,
          budgetSummaryFor(plan, 1, [issue]),
        );
      }
    }
    throw error;
  }
  return {
    ok: true,
    accepted: true,
    runId,
    jobId: `JOB-${runId}`,
    state: launched ? 'running' : 'queued',
    launched,
    pid,
    worktree,
    softDeadline,
    ledgerRoot,
    receiptPath: plan.receiptPath,
    plan: {
      taskId: plan.taskId,
      chain: plan.chain,
      minutes: plan.minutes,
      extensionMinutes: plan.extensionMinutes,
      requireCommit: plan.requireCommit,
      checkReturn: plan.checkReturn,
      baseSha: plan.baseSha,
    },
    ...(plan.budget !== undefined ? { budget: budgetSummaryFor(plan, launched ? 1 : 0) } : {}),
  };
}

// ---------------------------------------------------------------------------
// managed budget gate wiring (explicit ledger only: no defaults, no init)
// ---------------------------------------------------------------------------

function budgetIssueFor(plan: ManagedRunPlan, attempt: number, code: string, message: string, exceeded = false): ManagedRunBudgetIssue {
  return { attempt, requestId: runBudgetRequestId(plan.runId, attempt), code, message, exceeded };
}

function budgetSummaryFor(plan: ManagedRunPlan, attempts: number, issues: ManagedRunBudgetIssue[] = []): RunBudgetSummary | undefined {
  if (plan.budget === undefined) return undefined;
  return managedRunBudgetSummary({ binding: plan.budget, runId: plan.runId, attempts, issues });
}

function budgetSettleFailureReason(issue: ManagedRunBudgetIssue): string {
  return `${issue.exceeded ? 'budget_exceeded' : 'budget_settle_failed'}:${issue.code}`;
}

/** One reserve per attempt, strictly before worktree/attempt_started/spawn. */
function reserveAttemptBudget(plan: ManagedRunPlan, attempt: number): void {
  if (plan.budget === undefined) return;
  const requestId = runBudgetRequestId(plan.runId, attempt);
  const reservation = reserveRunBudgetAttempt(plan.budget.ledger, requestId, attempt);
  if (reservation.ok) return;
  const error = reservation.error ?? { code: 'BUDGET_RESERVE_FAILED', message: 'budget reserve was rejected without an error code' };
  const issue = budgetIssueFor(plan, attempt, error.code, error.message);
  throw new ManagedBudgetError(
    'reserve',
    error.code,
    `Budget reserve rejected for attempt ${attempt} [${error.code}]: ${error.message}`,
    issue,
    budgetSummaryFor(plan, attempt, [issue]),
  );
}

/**
 * Settle one reserved attempt with missing usage + incomplete so the accepted gate
 * charges the worst-case per-request cap. Managed paths have no trusted structured
 * RunUsage/wait status: logs and durations are never converted into token guesses.
 * Returns an issue on settle error or exceeded; repeated calls rely on the gate's
 * own idempotent/conflict semantics (no ledger reconstruction here).
 */
function settleAttemptBudget(plan: ManagedRunPlan, attempt: number): ManagedRunBudgetIssue | undefined {
  if (plan.budget === undefined) return undefined;
  const requestId = runBudgetRequestId(plan.runId, attempt);
  const reserved = lookupRunBudgetReserved(plan.budget.ledger, requestId);
  const settled = settleRunBudgetAttempt({
    ledger: plan.budget.ledger,
    requestId,
    attempt,
    unit: plan.budget.unit,
    completed: false,
    reserved,
  });
  if (settled.error !== undefined) {
    return budgetIssueFor(plan, attempt, settled.error.code, settled.error.message);
  }
  if (settled.exceeded) {
    return budgetIssueFor(
      plan,
      attempt,
      'BUDGET_EXCEEDED',
      `Budget settlement for attempt ${attempt} exceeded the per-request cap (charged=${String(settled.charged)}).`,
      true,
    );
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// attempt launch: persist-first, then one detached spawn (contract §2)
// ---------------------------------------------------------------------------

function launchReservedAttempt(
  ledger: ManagedLedger,
  plan: ManagedRunPlan,
  attempt: number,
  now: string,
): { pid: number; worktree: string; softDeadline: string } {
  const alias = plan.chain[attempt - 1] ?? plan.chain[plan.chain.length - 1] ?? `a${attempt}`;
  const worktree = createWorktree(plan, attempt);
  const softDeadline = msToIso(isoToMs(now) + plan.minutes * 60_000);
  const startedEvent: NormalizedEvent = {
    eventId: randomUUID(),
    ts: now,
    type: 'attempt_started',
    attempt,
    data: {
      executor: alias,
      writeToken: `${plan.runId}:${attempt}`,
      worktree,
      softDeadline,
      persistedBeforeLaunch: true,
      setupSha: plan.setupSha,
      // binding trace: recovery reads the executor command back from here
      ...(plan.cmd !== '' ? { cmd: plan.cmd } : {}),
    },
  };
  ledger.commitState(plan.runId, `TX-${plan.runId}-a${attempt}-start`, [startedEvent]);
  // now, and only now, the real detached child starts (one launch per attempt)
  const pid = spawnExecutor(plan, attempt, worktree);
  ledger.appendEvents(plan.runId, [{ eventId: randomUUID(), ts: now, type: 'attempt_process_observed', attempt, data: { pid } }]);
  return { pid, worktree, softDeadline };
}

/**
 * Launch one attempt with its budget reserved first (before any worktree/journal/
 * spawn side effect). If a local failure happens after a successful reserve, the
 * attempt is settled worst-case (incomplete) before the original error is rethrown.
 */
export function launchAttempt(
  ledger: ManagedLedger,
  plan: ManagedRunPlan,
  attempt: number,
  now: string,
): { pid: number; worktree: string; softDeadline: string } {
  reserveAttemptBudget(plan, attempt);
  try {
    return launchReservedAttempt(ledger, plan, attempt, now);
  } catch (error) {
    if (plan.budget !== undefined) {
      const issue = settleAttemptBudget(plan, attempt);
      if (issue !== undefined) {
        throw new ManagedBudgetError(
          'settle',
          issue.code,
          `Local launch failed for attempt ${attempt} (${error instanceof Error ? error.message : String(error)}) and the worst-case settle also failed [${issue.code}]: ${issue.message}`,
          issue,
          budgetSummaryFor(plan, attempt, [issue]),
        );
      }
    }
    throw error;
  }
}

function createWorktree(plan: ManagedRunPlan, attempt: number): string {
  const path = join(plan.stateDir, 'worktrees', `${plan.runId.slice(0, 8)}-a${attempt}`);
  if (existsSync(path)) return path;
  mkdirSync(join(plan.stateDir, 'worktrees'), { recursive: true });
  const added = gitTextSafe(plan.repoDir, ['worktree', 'add', '--quiet', '--detach', path, plan.baseSha]);
  if (added === undefined) {
    throw new ManagedJobRuntimeError('worktree_failed', `Cannot create worktree ${path} at ${plan.baseSha}.`);
  }
  return path;
}

function executorLog(plan: ManagedRunPlan, attempt: number): string {
  return join(plan.stateDir, `attempt-${attempt}.log`);
}

function spawnExecutor(plan: ManagedRunPlan, attempt: number, worktree: string): number {
  mkdirSync(plan.stateDir, { recursive: true });
  const fd = openSync(executorLog(plan, attempt), 'a');
  let pid: number | undefined;
  try {
    const child = spawn('/bin/sh', ['-c', plan.cmd], {
      cwd: worktree,
      detached: true,
      stdio: ['ignore', fd, fd],
      env: {
        ...process.env,
        PF_RUN_ID: plan.runId,
        PF_TASK_ID: plan.taskId,
        PF_ATTEMPT: String(attempt),
        PF_WORKTREE: worktree,
        PF_RECEIPT: join(worktree, plan.receiptPath),
        PF_BASE_SHA: plan.baseSha,
      },
    });
    child.unref();
    pid = child.pid;
  } finally {
    closeSync(fd);
  }
  if (pid === undefined) throw new ManagedJobRuntimeError('spawn_failed', `Cannot start executor for attempt ${attempt}.`);
  return pid;
}

// ---------------------------------------------------------------------------
// status — projection from persisted events only
// ---------------------------------------------------------------------------

export interface JobStatusResult {
  ok: true;
  runId: string;
  taskId: string;
  projectKey: string;
  state: string;
  stateVersion: number;
  versionSource: 'events';
  counts: RunProjection['counts'];
  delivery: RunProjection['delivery'];
  admission: RunProjection['admission'];
  tokens: RunProjection['tokens'];
  decisions: RunProjection['decisions'];
  needsAssignmentReason: string | null;
  deadlines: Array<{ attempt: number; soft: string | null; hard: string | null }>;
  attemptObservations: AttemptObservation[];
  notifications: Array<{ eventId: string; kind: string; state: string; outboxPending: boolean }>;
  journal: { events: number; outboxPending: string[]; acksEffective: number; ledgerRoot: string };
  activePolls: 0;
  /** Present only for plans frozen with an explicit budget binding; derived read-only from the budget ledger. */
  budget?: RunBudgetSummary;
}

const POLICY_REVIEW_REASON = 'policy_observation:human_review';

export function normalizeRunId(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith('JOB-') ? trimmed.slice(4) : trimmed;
}

export function jobStatus(input: { runId: string; ledgerRoot?: string; observedAtMs?: number }): JobStatusResult {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const runId = normalizeRunId(input.runId);
  if (!/^[0-9a-fA-F-]{8,64}$/.test(runId)) {
    throw new ManagedJobInputError(`Invalid run id ${input.runId}.`, 'Pass the runId (or JOB-<runId>) returned by flow run --managed.');
  }
  const ledger = findRun(ledgerRoot, runId);
  return statusFrom(ledger, ledgerRoot, runId, input.observedAtMs);
}

function statusFrom(ledger: ManagedLedger, ledgerRoot: string, runId: string, nowMs = Date.now()): JobStatusResult {
  const events = ledger.runEvents(runId);
  const projection = ledger.reducerFor(runId).project();
  const statusPlan = fullPlan(events);
  const statusBudget = statusPlan.budget !== undefined
    ? managedRunBudgetSummary({ binding: statusPlan.budget, runId, attempts: projection.counts.attempts })
    : undefined;
  const attemptObservations = projectAttemptObservations(events, nowMs);
  // Overlay a read-only human-review status from original durable evidence.
  // Never manufacture a transition/version or supersede a recorded ending.
  const pausedForPolicy = projection.state !== 'succeeded' && projection.state !== 'stopped_auth' &&
    projection.state !== 'cancelled' && attemptObservations.some((row) => row.finished?.outcome === 'policy');
  const deadlines: JobStatusResult['deadlines'] = [];
  for (const event of events) {
    if (event.type === 'attempt_started' && event.attempt !== null) {
      const payload = (event.payload ?? {}) as Record<string, unknown>;
      deadlines.push({ attempt: event.attempt, soft: typeof payload.softDeadline === 'string' ? payload.softDeadline : null, hard: null });
    }
    if (event.type === 'extension_granted' && event.attempt !== null) {
      const payload = (event.payload ?? {}) as Record<string, unknown>;
      const row = deadlines.find((d) => d.attempt === event.attempt);
      if (row !== undefined && typeof payload.hardDeadline === 'string') row.hard = payload.hardDeadline;
    }
  }
  // notification facts come from outbox/acks STORAGE (lifecycle ids reuse the
  // notification eventId and are never duplicate event rows; contract §5).
  // Scoped to THIS run: a partition may hold many runs.
  const pending = ledger.outboxRecords().filter((r) => r.runId === runId);
  const noteIds = new Set(projection.notifications.map((n) => n.eventId));
  for (const r of ledger.outboxRecords()) if (r.runId === runId) noteIds.add(r.notificationEventId);
  for (const e of events) if (e.type === 'notification_enqueued' && typeof (e.payload as { notificationEventId?: unknown } | null)?.notificationEventId === 'string') {
    if (e.runId === runId) noteIds.add(String((e.payload as { notificationEventId: string }).notificationEventId));
  }
  const records = ledger.sender().records().filter((r) => noteIds.has(r.notificationEventId) || r.runId === runId);
  const ackLines = ledger.journal.readAckLines().filter((l) => noteIds.has(l.notificationEventId));
  let storageDeliveries = 0;
  for (const record of records) storageDeliveries += record.deliveries.length;
  const notifications = projection.notifications.map((note) => {
    const record = records.find((r) => r.notificationEventId === note.eventId);
    const acked = ackLines.some((l) => !l.duplicate && l.notificationEventId === note.eventId);
    const state = acked ? 'acked' : record !== undefined && record.deliveries.length > 0 ? 'in_flight' : 'pending';
    return { eventId: note.eventId, kind: note.kind, state, outboxPending: pending.some((r) => r.notificationEventId === note.eventId) };
  });
  const counts = { ...projection.counts, outboxDeliveries: Math.max(projection.counts.outboxDeliveries, storageDeliveries), acks: Math.max(projection.counts.acks, ackLines.length) };
  return {
    ok: true,
    runId,
    taskId: projection.taskId,
    projectKey: projection.projectKey,
    state: pausedForPolicy ? 'needs_assignment' : String(projection.state),
    stateVersion: ledger.runVersion(runId),
    versionSource: 'events',
    counts,
    delivery: projection.delivery,
    admission: projection.admission,
    tokens: projection.tokens,
    decisions: projection.decisions,
    needsAssignmentReason: projection.needsAssignmentReason ?? (pausedForPolicy ? POLICY_REVIEW_REASON : null),
    deadlines,
    attemptObservations,
    notifications,
    journal: {
      events: events.length,
      outboxPending: pending.map((r) => r.notificationEventId).sort(),
      acksEffective: ackLines.filter((l) => !l.duplicate).length,
      ledgerRoot,
    },
    activePolls: 0,
    ...(statusBudget !== undefined ? { budget: statusBudget } : {}),
  };
}

// ---------------------------------------------------------------------------
// recover — the one-shot driver pass (no timers, each deadline decided once)
// ---------------------------------------------------------------------------

export interface RecoverResult {
  ok: true;
  runId: string;
  state: string;
  decided: string[];
  launches: Array<{ attempt: number; pid: number }>;
  quarantined: string[];
  notifications: Array<{ eventId: string; status: string; detail: string }>;
  fsyncs: number;
  /** Present only when the frozen plan carries an explicit budget binding. */
  budget?: RunBudgetSummary;
}

export interface RecoverInput {
  runId: string;
  ledgerRoot?: string;
  now?: string;
  receiverCmd?: string;
}

export async function jobRecover(input: RecoverInput): Promise<RecoverResult> {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const runId = normalizeRunId(input.runId);
  const ledger = findRun(ledgerRoot, runId);
  return recoverPass(ledger, ledgerRoot, { runId, ...(input.now !== undefined ? { now: input.now } : {}), ...(input.receiverCmd !== undefined ? { receiverCmd: input.receiverCmd } : {}) });
}

async function recoverPass(
  ledger: ManagedLedger,
  ledgerRoot: string,
  options: { runId: string; now?: string; receiverCmd?: string },
): Promise<RecoverResult> {
  const runId = options.runId;
  const now = options.now ?? new Date().toISOString();
  // restart recovery first: any half-written tx from a crash is repaired before
  // decisions are made on top of it (contract §5 recovery).
  ledger.recoverJournal();
  const events = ledger.runEvents(runId);
  // A durable policy stop requires human handling. This observer does not
  // interpret it as quota, mutate the evidence, or invoke the existing driver.
  if (projectAttemptObservations(events, isoToMs(now)).some((row) => row.finished?.outcome === 'policy')) {
    const recordedState = String(ledger.reducerFor(runId).project().state);
    const terminal = isTerminalState(recordedState);
    const policyPlan = fullPlan(events);
    const policyAttempts = ledger.reducerFor(runId).project().counts.attempts;
    const policyIssues: ManagedRunBudgetIssue[] = [];
    // A finished attempt still settles its reservation even when delivery needs
    // human policy review; the journal result stays untouched (no new state).
    if (!terminal && policyPlan.budget !== undefined && policyAttempts >= 1) {
      const settleIssue = settleAttemptBudget(policyPlan, policyAttempts);
      if (settleIssue !== undefined) policyIssues.push(settleIssue);
    }
    const policyBudget = policyPlan.budget !== undefined
      ? managedRunBudgetSummary({ binding: policyPlan.budget, runId, attempts: policyAttempts, issues: policyIssues })
      : undefined;
    return { ok: true, runId, state: terminal ? recordedState : 'needs_assignment',
      decided: terminal ? [] : [POLICY_REVIEW_REASON],
      launches: [], quarantined: [], notifications: [], fsyncs: ledger.fsyncCount,
      ...(policyBudget !== undefined ? { budget: policyBudget } : {}) };
  }
  const plan = fullPlan(events);
  if (plan.repoDir === '' || !existsSync(plan.repoDir)) plan.repoDir = process.cwd();
  const decided: string[] = [];
  const launches: Array<{ attempt: number; pid: number }> = [];
  const quarantined: string[] = [];
  const notifications: RecoverResult['notifications'] = [];
  const budgetIssues: ManagedRunBudgetIssue[] = [];

  let state = ledger.reducerFor(runId).project();
  let activeAttempt = state.counts.attempts;
  const hasExitFor = (attempt: number) => ledger.runEvents(runId).some((e) => e.type === 'process_exit' && e.attempt === attempt);

  // 1) One decision pass over the active attempt. A deadline that came due is
  //    journaled BEFORE a missed exit is drained, so when exit and deadline
  //    share the instant, verification wins: the pending soft-deadline decision
  //    is finalized as superseded_by_exit (contract §2 tie rule 先验交).
  if ((state.state === 'running' || state.state === 'extended') && activeAttempt >= 1 && !hasExitFor(activeAttempt)) {
    const eventsNow = ledger.runEvents(runId);
    const softDue = deadlineFromEvents(eventsNow, activeAttempt, 'soft');
    const hardDue = deadlineFromEvents(eventsNow, activeAttempt, 'hard');
    const pid = latestPid(eventsNow, activeAttempt);
    const dead = pid === null || !groupAlive(pid);
    const dueSoft = state.state === 'running' && softDue !== null && isoToMs(now) >= isoToMs(softDue) && !state.decisions.some((d) => d.key === `soft@${softDue}`);
    const dueHard = state.state === 'extended' && hardDue !== null && isoToMs(now) >= isoToMs(hardDue) && !state.decisions.some((d) => d.key === `hard@${hardDue}`);
    if (dead) {
      if (dueSoft) {
        ledger.appendEvents(runId, [mkEvent('deadline_soft', now, activeAttempt, { via: 'recovered_same_instant' })]);
        decided.push(`soft@${String(softDue)}:superseded_by_exit`);
      } else if (dueHard) {
        ledger.appendEvents(runId, [mkEvent('deadline_hard', now, activeAttempt, { note: 'sealed timely result takes precedence', via: 'recovered_same_instant' })]);
        decided.push(`hard@${String(hardDue)}:superseded_by_exit`);
      }
      const outcome = await handleRecoveredExit(ledger, plan, activeAttempt, now, budgetIssues);
      decided.push(...outcome.decided);
      launches.push(...outcome.launches);
      budgetIssues.push(...outcome.budgetIssues);
    } else if (dueSoft) {
      const outcome = await softDeadlinePass(ledger, plan, state, activeAttempt, now, budgetIssues);
      decided.push(`soft@${String(softDue)}`);
      decided.push(...outcome.decided);
      launches.push(...outcome.launches);
      budgetIssues.push(...outcome.budgetIssues);
    } else if (dueHard) {
      ledger.appendEvents(runId, [
        mkEvent('deadline_hard', now, activeAttempt, { note: 'no new grace period' }),
        mkEvent('write_token_revoked', now, activeAttempt, {}),
      ]);
      decided.push(`hard@${String(hardDue)}`);
      const outcome = await takeoverSequence(ledger, plan, activeAttempt, now, budgetIssues);
      decided.push(...outcome.decided);
      launches.push(...outcome.launches);
      budgetIssues.push(...outcome.budgetIssues);
    }
    state = ledger.reducerFor(runId).project();
    activeAttempt = state.counts.attempts;
  } else if (isTerminalState(String(state.state))) {
    // a deadline that came due during the gap still gets its one (discarded) decision
    const attemptForDue = Math.max(1, activeAttempt);
    const dueSoft = deadlineFromEvents(ledger.runEvents(runId), attemptForDue, 'soft');
    const decidedAlready = ledger.reducerFor(runId).project().decisions.some((d) => d.key === `soft@${dueSoft ?? ''}`);
    if (dueSoft !== null && isoToMs(now) >= isoToMs(dueSoft) && !decidedAlready) {
      ledger.appendEvents(runId, [mkEvent('deadline_soft_due_replayed', now, attemptForDue, { dueSince: dueSoft, decidedBefore: false })]);
      decided.push(`soft@${dueSoft}:discarded`);
    }
  }

  // 2) late artifacts from revoked attempts (contract §4 step 5)
  quarantined.push(...quarantineLateArtifacts(ledger, plan, now));

  // 3) notification delivery through the fail-closed transport (reconnect rescan).
  //    Lifecycle ops live in outbox/acks STORAGE only — their ids reuse the
  //    notification eventId and can never become duplicate journal rows.
  const sender = ledger.sender();
  const transport = new DshNotifyTransport(ledgerRoot, plan.projectKey, resolveNomination(options.receiverCmd));
  for (const record of sender.listPending()) {
    if (record.runId !== runId) continue;
    const result = transport.deliver(sender, record, { now });
    notifications.push({ eventId: record.notificationEventId, status: result.status, detail: result.detail });
  }

  state = ledger.reducerFor(runId).project();
  const finalBudget = plan.budget !== undefined
    ? managedRunBudgetSummary({ binding: plan.budget, runId, attempts: state.counts.attempts, issues: budgetIssues })
    : undefined;
  return { ok: true, runId, state: String(state.state), decided, launches, quarantined, notifications, fsyncs: ledger.fsyncCount,
    ...(finalBudget !== undefined ? { budget: finalBudget } : {}) };
}

function mkEvent(type: string, ts: string, attempt: number | undefined, data: Record<string, unknown>): NormalizedEvent {
  const event: NormalizedEvent = { eventId: randomUUID(), ts, type, data };
  if (attempt !== undefined) event.attempt = attempt;
  return event;
}

function withTx(event: NormalizedEvent, txId: string): NormalizedEvent {
  return { ...event, txId };
}

function latestPid(events: JournalEvent[], attempt: number): number | null {
  let found: number | null = null;
  for (const event of events) {
    if (event.type === 'attempt_process_observed' && event.attempt === attempt) {
      const payload = (event.payload ?? {}) as Record<string, unknown>;
      if (typeof payload.pid === 'number') found = payload.pid;
    }
  }
  return found;
}

function worktreeFor(events: JournalEvent[], attempt: number): string | null {
  let found: string | null = null;
  for (const event of events) {
    if (event.type === 'attempt_started' && event.attempt === attempt) {
      const payload = (event.payload ?? {}) as Record<string, unknown>;
      if (typeof payload.worktree === 'string') found = payload.worktree;
    }
  }
  return found;
}

function deadlineFromEvents(events: JournalEvent[], attempt: number, kind: 'soft' | 'hard'): string | null {
  let value: string | null = null;
  for (const event of events) {
    if (kind === 'soft' && event.type === 'attempt_started' && event.attempt === attempt) {
      const payload = (event.payload ?? {}) as Record<string, unknown>;
      if (typeof payload.softDeadline === 'string') value = payload.softDeadline;
    }
    if (kind === 'hard' && event.type === 'extension_granted' && event.attempt === attempt) {
      const payload = (event.payload ?? {}) as Record<string, unknown>;
      if (typeof payload.hardDeadline === 'string') value = payload.hardDeadline;
    }
  }
  return value;
}

// ---------------------------------------------------------------------------
// exit handling + real delivery verification (P2-1)
// ---------------------------------------------------------------------------

interface RecoveredExitOutcome {
  decided: string[];
  launches: Array<{ attempt: number; pid: number }>;
  budgetIssues: ManagedRunBudgetIssue[];
}

function launchHandoffAttempt(
  ledger: ManagedLedger,
  plan: ManagedRunPlan,
  attempt: number,
  next: number,
  now: string,
  budgetIssues: ManagedRunBudgetIssue[],
): { pid: number } | { park: string } {
  try {
    const start = launchAttempt(ledger, plan, next, now);
    return { pid: start.pid };
  } catch (error) {
    // A reserve rejection during a handoff parks the run for intervention with
    // the stable gate code; it never creates worktree/attempt_started/spawn.
    if (error instanceof ManagedBudgetError && error.phase === 'reserve') {
      budgetIssues.push(error.issue);
      const reason = `budget_reserve_rejected:${error.gateCode}`;
      parkIntervention(ledger, plan, attempt, now, reason);
      return { park: `park:${reason}` };
    }
    throw error;
  }
}

async function handleRecoveredExit(  ledger: ManagedLedger,
  plan: ManagedRunPlan,
  attempt: number,
  now: string,
  budgetIssues: ManagedRunBudgetIssue[],
): Promise<RecoveredExitOutcome> {
  let output = '';
  if (plan.stateDir !== '') {
    const logPath = executorLog(plan, attempt);
    if (existsSync(logPath)) output = readFileSync(logPath, 'utf8');
  }
  const kind = classifyOutput(output);
  const exitData: Record<string, unknown> = { exitCode: null, recovered: true };
  if (kind === 'quota') exitData.quotaSignal = 'quota_output';
  if (kind === 'auth') exitData.authSignal = 'auth_output';
  ledger.appendEvents(plan.runId, [mkEvent('process_exit', now, attempt, exitData)]);

  // Every reserved managed attempt settles exactly once on the observed exit,
  // before any success terminal, handoff or intervention is decided. There is
  // no trusted structured usage here: settle incomplete (missing usage) so the
  // gate charges the worst-case per-request cap. A settle error or exceeded
  // settlement fails closed (park, never succeeded, never the next candidate).
  const settleIssue = settleAttemptBudget(plan, attempt);
  if (settleIssue !== undefined) {
    budgetIssues.push(settleIssue);
    const reason = budgetSettleFailureReason(settleIssue);
    parkIntervention(ledger, plan, attempt, now, reason);
    return { decided: [`park:${reason}`], launches: [], budgetIssues };
  }

  if (kind === 'auth') {
    // auth stops immediately; never switch executors (contract §2)
    const txId = `TX-${plan.runId}-auth`;
    const notificationEventId = randomUUID();
    ledger.commitState(plan.runId, txId, [
      withTx(mkEvent('terminal_recorded', now, attempt, { finalState: 'stopped_auth' }), txId),
      withTx(mkEvent('notification_enqueued', now, undefined, { notificationEventId, kind: 'terminal', reason: 'auth_stop_fix_login_first' }), txId),
    ]);
    return { decided: [`auth_stopped:a${attempt}`], launches: [], budgetIssues };
  }

  if (kind === 'quota') {
    // quota auto-switches: consume an outer dispatch, never an extension.
    // The natural exit is the reap confirmation (§4 I9 / S8 path).
    ledger.appendEvents(plan.runId, [
      mkEvent('write_token_revoked', now, attempt, { via: 'quota' }),
      mkEvent('process_group_reaped', now, attempt, { confirmed: true, via: 'natural_exit' }),
      mkEvent('worktree_frozen', now, attempt, freezeRecord(ledger, plan, attempt, now) as unknown as Record<string, unknown>),
    ]);
    const next = attempt + 1;
    const hasNext = next <= plan.chain.length;
    const withinBudget = next * plan.minutes <= plan.totalBudgetMinutes;
    if (hasNext && withinBudget && plan.cmd !== '') {
      ledger.appendEvents(plan.runId, [
        mkEvent('handoff_planned', now, undefined, { next: plan.chain[next - 1], outerDispatchDelta: 1, extensionQuotaUnchanged: ledger.reducerFor(plan.runId).project().admission.extensionQuotaLeft }),
      ]);
      const attempted = launchHandoffAttempt(ledger, plan, attempt, next, now, budgetIssues);
      if ('park' in attempted) return { decided: [attempted.park], launches: [], budgetIssues };
      return { decided: [`quota_handoff:a${next}`], launches: [{ attempt: next, pid: attempted.pid }], budgetIssues };
    }
    parkIntervention(ledger, plan, attempt, now, hasNext ? 'budget_exhausted' : 'candidates_exhausted_after_timeout');
    return { decided: ['park:quota_exhausted'], launches: [], budgetIssues };
  }

  const verification = verifyAttemptDelivery(plan, attempt, ledger.runEvents(plan.runId));
  if (verification.ok === true && verification.delivered === true) {
    const txId = `TX-${plan.runId}-ok`;
    const notificationEventId = randomUUID();
    ledger.commitState(plan.runId, txId, [
      mkEvent('delivery_verified', now, attempt, {
        delivered: true,
        ok: true,
        failure: null,
        receiptOwnedByAttempt: true,
        commitDescendantOfBase: plan.requireCommit ? true : undefined,
        ...verification.checkReturnInfo,
      }),
      withTx(mkEvent('terminal_recorded', now, attempt, { finalState: 'succeeded' }), txId),
      withTx(mkEvent('notification_enqueued', now, undefined, { notificationEventId, kind: 'terminal' }), txId),
    ]);
    return { decided: [`succeeded:a${attempt}`], launches: [], budgetIssues };
  }
  const failure = verification.failure ?? 'verification_failed';
  parkIntervention(
    ledger,
    plan,
    attempt,
    now,
    `delivery_failed:${failure}`,
    { delivered: verification.delivered, ok: false, failure },
    verification.checkReturnInfo,
  );
  return { decided: [`park:delivery_failed:${failure}`], launches: [], budgetIssues };
}

/**
 * needs_assignment + terminal + intervention notification in ONE atomic tx
 * (contract §5 I8; the journal materializes the outbox record alongside).
 */
function parkIntervention(
  ledger: ManagedLedger,
  plan: ManagedRunPlan,
  attempt: number,
  now: string,
  reason: string,
  delivery?: { delivered: boolean | null; ok: boolean | null; failure: DeliveryFailure | null },
  checkReturnInfo?: Record<string, unknown>,
): void {
  const txId = `TX-${plan.runId}-park`;
  const notificationEventId = randomUUID();
  const events: NormalizedEvent[] = [];
  if (delivery !== undefined) events.push(mkEvent('delivery_verified', now, attempt, { ...delivery, ...(checkReturnInfo ?? {}) }));
  events.push(
    mkEvent('needs_assignment_entered', now, undefined, { reason, oldTreeKept: true, fallbackStarted: false }),
    withTx(mkEvent('terminal_recorded', now, attempt, { finalState: 'needs_assignment', intervention: true }), txId),
    withTx(mkEvent('notification_enqueued', now, undefined, { notificationEventId, kind: 'intervention', reason }), txId),
  );
  ledger.commitState(plan.runId, txId, events);
}

export interface DeliveryVerdict {
  delivered: boolean | null;
  ok: boolean | null;
  failure: DeliveryFailure | null;
  checkReturnInfo: Record<string, unknown>;
}

/**
 * P2-1: the REAL verification path (receipt ownership → optional commit
 * descendant → optional real check-return). A failing check-return is
 * verification_failed; an unavailable checker is infrastructure_failed. The
 * B1 stub is not used anywhere in this module.
 */
export function verifyAttemptDelivery(
  plan: ManagedRunPlan,
  attempt: number,
  events: JournalEvent[],
): DeliveryVerdict {
  const worktree = worktreeFor(events, attempt) ?? plan.repoDir;
  const receiptAbsolute = join(worktree, plan.receiptPath);
  let text = '';
  try {
    text = readFileSync(receiptAbsolute, 'utf8');
  } catch {
    text = '';
  }
  const receiptCheck = validateAttemptReceipt({
    repo: worktree,
    receiptAbsolute,
    taskId: plan.taskId,
    text,
    afterLaunchText: text,
    newContract: true,
  });
  if (!receiptCheck.ok) {
    return { delivered: false, ok: false, failure: receiptCheck.failure ?? 'invalid_receipt', checkReturnInfo: {} };
  }
  if (plan.requireCommit) {
    const commitCheck = verifyDeliveryCommit({
      repo: worktree,
      baseSha: plan.baseSha,
      receiptPath: plan.receiptPath,
      receiptAbsolute,
      receiptText: text,
      allowedPaths: plan.allowedPaths,
      forbiddenPaths: plan.forbiddenPaths,
    });
    if (!commitCheck.ok) {
      return { delivered: false, ok: false, failure: commitCheck.failure ?? 'invalid_commit', checkReturnInfo: {} };
    }
  }
  if (plan.checkReturn) {
    const candidates = plan.taskPackageRel.startsWith('/')
      ? [plan.taskPackageRel]
      : [join(worktree, plan.taskPackageRel), join(plan.repoDir, plan.taskPackageRel)];
    const packagePath = candidates.find((candidate) => existsSync(candidate));
    if (packagePath === undefined) {
      return { delivered: true, ok: false, failure: 'infrastructure_failed', checkReturnInfo: { checkReturn: 'task_package_missing' } };
    }
    try {
      const checked = checkReturn({ taskPath: packagePath, receiptPath: receiptAbsolute, repo: worktree, base: plan.baseSha });
      const summary = `${checked.data.summary.errors}/${checked.warnings.length}`;
      if (!checked.data.ok) {
        return { delivered: true, ok: false, failure: 'verification_failed', checkReturnInfo: { checkReturn: summary } };
      }
      return { delivered: true, ok: true, failure: null, checkReturnInfo: { checkReturn: summary } };
    } catch (error) {
      if (error instanceof CheckReturnInputError || error instanceof TaskPackageError) {
        const message = error instanceof Error ? error.message.slice(0, 120) : 'unknown';
        return { delivered: true, ok: false, failure: 'verification_failed', checkReturnInfo: { checkReturn: `checker_rejected:${message}` } };
      }
      return { delivered: true, ok: false, failure: 'infrastructure_failed', checkReturnInfo: { checkReturn: 'unavailable' } };
    }
  }
  return { delivered: true, ok: true, failure: null, checkReturnInfo: {} };
}

function freezeRecord(ledger: ManagedLedger, plan: ManagedRunPlan, attempt: number, now: string): ReturnType<typeof inspectWorktree> {
  const events = ledger.runEvents(plan.runId);
  const worktree = worktreeFor(events, attempt) ?? plan.repoDir;
  const oldReceipt = existsSync(join(worktree, plan.receiptPath)) ? plan.receiptPath : null;
  return inspectWorktree(worktree, plan.baseSha, {
    testsRun: [],
    verifiedCriteria: [],
    unverifiedCriteria: plan.criteriaIds,
    remaining: `criteria ${plan.criteriaIds.join(',')} to re-verify`,
    oldReceipt,
    ts: now,
  });
}

// ---------------------------------------------------------------------------
// deadline + takeover (contract §3/§4)
// ---------------------------------------------------------------------------

async function softDeadlinePass(
  ledger: ManagedLedger,
  plan: ManagedRunPlan,
  state: RunProjection,
  attempt: number,
  now: string,
  budgetIssues: ManagedRunBudgetIssue[],
): Promise<{ decided: string[]; launches: Array<{ attempt: number; pid: number }>; budgetIssues: ManagedRunBudgetIssue[] }> {
  const events = ledger.runEvents(plan.runId);
  const pid = latestPid(events, attempt);
  const alive = pid !== null && groupAlive(pid);
  const windowMs = Math.min(5, plan.extensionMinutes / 2) * 60_000;
  const evidence = events.filter(
    (e) => e.type === 'progress_reported' && e.attempt === attempt && isoToMs(e.ts) > isoToMs(now) - windowMs && isoToMs(e.ts) <= isoToMs(now),
  ).length;
  const quotaLeft = state.admission.extensionQuotaLeft;
  if (alive && evidence > 0 && quotaLeft > 0) {
    const txId = `TX-${plan.runId}-ext`;
    ledger.commitState(plan.runId, txId, [
      mkEvent('deadline_soft', now, attempt, {}),
      mkEvent('supervisor_snapshot', now, attempt, { alive, validEvidenceCount: evidence, extensionQuotaLeft: quotaLeft }),
      withTx(mkEvent('extension_granted', now, attempt, {
        hardDeadline: msToIso(isoToMs(now) + plan.extensionMinutes * 60_000),
        quotaLeftAfter: quotaLeft - 1,
        sameTx: ['progress_evidence_sealed', 'demotion_immediate_recorded'],
      }), txId),
    ]);
    return { decided: ['extension:once'], launches: [], budgetIssues };
  }
  ledger.appendEvents(plan.runId, [
    mkEvent('deadline_soft', now, attempt, {}),
    mkEvent('supervisor_snapshot', now, attempt, { alive, validEvidenceCount: evidence, extensionQuotaLeft: quotaLeft }),
    mkEvent('write_token_revoked', now, attempt, {}),
  ]);
  return takeoverSequence(ledger, plan, attempt, now, budgetIssues);
}

async function takeoverSequence(
  ledger: ManagedLedger,
  plan: ManagedRunPlan,
  attempt: number,
  now: string,
  budgetIssues: ManagedRunBudgetIssue[],
): Promise<{ decided: string[]; launches: Array<{ attempt: number; pid: number }>; budgetIssues: ManagedRunBudgetIssue[] }> {
  // A deadline takeover (safe reap or unsafe park) ends the reserved attempt:
  // settle it worst-case before freezing/reaping/handoff decisions.
  const settleIssue = settleAttemptBudget(plan, attempt);
  if (settleIssue !== undefined) {
    budgetIssues.push(settleIssue);
    const reason = budgetSettleFailureReason(settleIssue);
    parkIntervention(ledger, plan, attempt, now, reason);
    return { decided: [`park:${reason}`], launches: [], budgetIssues };
  }
  const events = ledger.runEvents(plan.runId);
  const pid = latestPid(events, attempt);
  const seal = pid !== null ? await reapProcessGroup(pid) : 'confirmed';
  if (seal === 'failed') {
    // isolation not provable: park, keep the tree, never start a fallback
    ledger.appendEvents(plan.runId, [mkEvent('process_group_reap_check_failed', now, attempt, { pidStillAlive: true, revocationProvable: false })]);
    parkIntervention(ledger, plan, attempt, now, 'takeover_unsafe');
    return { decided: ['park:takeover_unsafe'], launches: [], budgetIssues };
  }
  ledger.appendEvents(plan.runId, [
    mkEvent('process_group_reaped', now, attempt, { confirmed: true }),
    mkEvent('worktree_frozen', now, attempt, freezeRecord(ledger, plan, attempt, now) as unknown as Record<string, unknown>),
  ]);
  const next = attempt + 1;
  const hasNext = next <= plan.chain.length;
  const withinBudget = next * plan.minutes <= plan.totalBudgetMinutes;
  if (hasNext && withinBudget && plan.cmd !== '') {
    ledger.appendEvents(plan.runId, [
      mkEvent('handoff_planned', now, undefined, {
        next: plan.chain[next - 1],
        fromBase: plan.baseSha,
        budgetFormula: `${plan.minutes}*${String(plan.chain.length)}+${plan.extensionMinutes}`,
      }),
    ]);
    const attempted = launchHandoffAttempt(ledger, plan, attempt, next, now, budgetIssues);
    if ('park' in attempted) return { decided: [attempted.park], launches: [], budgetIssues };
    return { decided: [`handoff:a${next}`], launches: [{ attempt: next, pid: attempted.pid }], budgetIssues };
  }
  parkIntervention(ledger, plan, attempt, now, hasNext ? 'budget_exhausted' : 'candidates_exhausted_after_timeout');
  return { decided: ['park:exhausted'], launches: [], budgetIssues };
}

/** §4 step 5: late outputs of revoked attempts become isolated evidence only. */
function quarantineLateArtifacts(ledger: ManagedLedger, plan: ManagedRunPlan, now: string): string[] {
  const found: string[] = [];
  if (plan.stateDir === '') return found;
  const events = ledger.runEvents(plan.runId);
  const state = ledger.reducerFor(plan.runId).project();
  const already = new Set(state.quarantinedArtifacts.map((q) => `${String(q.attempt)}:${q.path}:${q.sha256}`));
  for (const token of state.tokens) {
    if (token.state !== 'revoked') continue;
    if (state.delivery.deliveredByAttempt === token.attempt) continue;
    const worktree = worktreeFor(events, token.attempt);
    if (worktree === null || !existsSync(worktree)) continue;
    const frozen = state.frozen.find((f) => f.attempt === token.attempt);
    const manifest = new Map<string, string>();
    for (const row of (frozen?.untracked ?? []) as Array<{ path: string; sha256: string }>) manifest.set(row.path, row.sha256);
    const headAtFreeze = frozen !== undefined && typeof frozen.head === 'string' ? frozen.head : null;
    const untracked = (gitTextSafe(worktree, ['ls-files', '--others', '--exclude-standard', '-z']) ?? '')
      .split('\0').map((p) => p.trim()).filter(Boolean).sort();
    const changedTracked = headAtFreeze === null
      ? []
      : (gitTextSafe(worktree, ['diff', '--name-only', '-z', headAtFreeze, 'HEAD']) ?? '').split('\0').map((p) => p.trim()).filter(Boolean);
    const dirty = (gitTextSafe(worktree, ['diff', '--name-only', '-z']) ?? '').split('\0').map((p) => p.trim()).filter(Boolean);
    const candidates = [...new Set([...untracked, ...changedTracked, ...dirty])];
    for (const path of candidates.slice(0, 50)) {
      const absolute = join(worktree, path);
      let sha = '';
      try {
        if (!statSync(absolute).isFile()) continue;
        sha = sha256File(absolute);
      } catch {
        continue;
      }
      if (manifest.get(path) === sha) continue; // already captured at freeze time
      const key = `${String(token.attempt)}:${path}:${sha}`;
      if (already.has(key)) continue;
      const dir = join(plan.stateDir, 'quarantine');
      mkdirSync(dir, { recursive: true });
      try {
        copyFileSync(absolute, join(dir, `a${token.attempt}_${statSync(absolute).size}b_${sha.slice(0, 12)}_${basename(path)}`));
      } catch {
        continue;
      }
      ledger.appendEvents(plan.runId, [mkEvent('late_artifact_quarantined', now, token.attempt, { path, sha256: sha, movedAttribution: false })]);
      already.add(key);
      found.push(path);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// notify / progress / cancel / stop / resume / list
// ---------------------------------------------------------------------------

export interface NotifyResult {
  ok: boolean;
  status: 'acked' | 'in_flight' | 'blocked' | 'failed' | 'empty';
  results: Array<{ eventId: string; status: string; detail: string }>;
  activePolls: 0;
}

export function jobNotify(input: { runId?: string; ledgerRoot?: string; receiverCmd?: string; now?: string }): NotifyResult {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const now = input.now ?? new Date().toISOString();
  const runId = input.runId !== undefined ? normalizeRunId(input.runId) : undefined;
  const results: NotifyResult['results'] = [];
  let blocked = false;
  let failed = false;
  let acked = false;
  let delivered = false;
  for (const ledger of scanPartitions(ledgerRoot, runId)) {
    const sender = ledger.sender();
    const transport = new DshNotifyTransport(ledgerRoot, ledger.journal.projectKey, resolveNomination(input.receiverCmd));
    const probe = transport.probe();
    if (!probe.available) {
      blocked = true;
      results.push({ eventId: '*', status: 'blocked', detail: probe.reason });
      continue;
    }
    for (const record of sender.listPending()) {
      if (runId !== undefined && record.runId !== runId) continue;
      const result = transport.deliver(sender, record, { now });
      results.push({ eventId: result.notificationEventId, status: result.status, detail: result.detail });
      if (result.status === 'acked' || result.status === 'delivered') {
        delivered = true;
        if (result.status === 'acked') acked = true;
      }
      if (result.status === 'failed') failed = true;
    }
  }
  if (blocked) return { ok: false, status: 'blocked', results, activePolls: 0 };
  if (results.length === 0) return { ok: true, status: 'empty', results, activePolls: 0 };
  return { ok: !failed && delivered, status: failed ? 'failed' : acked ? 'acked' : 'in_flight', results, activePolls: 0 };
}

function scanPartitions(ledgerRoot: string, runId: string | undefined): ManagedLedger[] {
  const out: ManagedLedger[] = [];
  const projectsDir = join(ledgerRoot, 'projects');
  if (!existsSync(projectsDir)) return out;
  for (const name of readdirSync(projectsDir).sort()) {
    const ledger = new ManagedLedger(ledgerRoot, name);
    if (runId === undefined || ledger.runEvents(runId).length > 0) out.push(ledger);
  }
  return out;
}

export function jobProgress(input: { runId: string; progressSeq: number; kind: string; ledgerRoot?: string; now?: string }): { ok: true; runId: string } {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const runId = normalizeRunId(input.runId);
  const ledger = findRun(ledgerRoot, runId);
  const state = ledger.reducerFor(runId).project();
  if (state.state !== 'running' && state.state !== 'extended') {
    throw new ManagedJobRuntimeError('invalid_state', `progress_reported needs an active attempt; run is ${String(state.state)}.`);
  }
  ledger.appendEvents(runId, [mkEvent('progress_reported', input.now ?? new Date().toISOString(), state.counts.attempts, { progressSeq: input.progressSeq, kind: input.kind })]);
  return { ok: true, runId };
}

export async function jobCancel(input: { runId: string; ledgerRoot?: string; now?: string; receiverCmd?: string }): Promise<{ ok: true; runId: string; state: string; budget?: RunBudgetSummary }> {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const now = input.now ?? new Date().toISOString();
  const runId = normalizeRunId(input.runId);
  const ledger = findRun(ledgerRoot, runId);
  const events = ledger.runEvents(runId);
  const plan = fullPlan(events);
  if (plan.repoDir === '' || !existsSync(plan.repoDir)) plan.repoDir = process.cwd();
  const state = ledger.reducerFor(runId).project();
  const budgetIssues: ManagedRunBudgetIssue[] = [];
  const finishBudget = (attempts: number): RunBudgetSummary | undefined => budgetSummaryFor(plan, attempts, budgetIssues);
  if (isTerminalState(String(state.state))) {
    const terminalBudget = finishBudget(state.counts.attempts);
    return { ok: true, runId, state: String(state.state), ...(terminalBudget !== undefined ? { budget: terminalBudget } : {}) };
  }
  const attempt = state.counts.attempts;
  if (attempt >= 1) {
    const revoked = state.tokens.some((t) => t.attempt === attempt && t.state === 'revoked');
    if (!revoked) ledger.appendEvents(runId, [mkEvent('write_token_revoked', now, attempt, { via: 'cancel' })]);
    const pid = latestPid(ledger.runEvents(runId), attempt);
    const exited = ledger.runEvents(runId).some((e) => e.type === 'process_exit' && e.attempt === attempt);
    if (!exited && !ledger.runEvents(runId).some((e) => e.type === 'process_group_reaped' && e.attempt === attempt)) {
      const seal = pid !== null && groupAlive(pid) ? await reapProcessGroup(pid) : 'confirmed';
      if (seal === 'failed') {
        ledger.appendEvents(runId, [mkEvent('process_group_reap_check_failed', now, attempt, { pidStillAlive: true, revocationProvable: false })]);
        const settleIssue = settleAttemptBudget(plan, attempt);
        if (settleIssue !== undefined) budgetIssues.push(settleIssue);
        const reason = settleIssue !== undefined ? budgetSettleFailureReason(settleIssue) : 'takeover_unsafe';
        parkIntervention(ledger, plan, attempt, now, reason);
        const budget = finishBudget(attempt);
        return { ok: true, runId, state: 'needs_assignment', ...(budget !== undefined ? { budget } : {}) };
      }
      ledger.appendEvents(runId, [
        mkEvent('process_group_reaped', now, attempt, { confirmed: true, via: 'cancel' }),
        mkEvent('worktree_frozen', now, attempt, freezeRecord(ledger, plan, attempt, now) as unknown as Record<string, unknown>),
      ]);
    }
    // Cancel ends the reserved attempt: settle worst-case (incomplete) before
    // recording the cancelled terminal. Settle error/exceeded fails closed.
    const settleIssue = settleAttemptBudget(plan, attempt);
    if (settleIssue !== undefined) {
      budgetIssues.push(settleIssue);
      const reason = budgetSettleFailureReason(settleIssue);
      parkIntervention(ledger, plan, attempt, now, reason);
      const budget = finishBudget(attempt);
      return { ok: true, runId, state: 'needs_assignment', ...(budget !== undefined ? { budget } : {}) };
    }
  }
  const txId = `TX-${runId}-cancel`;
  const notificationEventId = randomUUID();
  ledger.commitState(runId, txId, [
    withTx(mkEvent('terminal_recorded', now, attempt >= 1 ? attempt : undefined, { finalState: 'cancelled' }), txId),
    withTx(mkEvent('notification_enqueued', now, undefined, { notificationEventId, kind: 'terminal', reason: 'cancelled' }), txId),
  ]);
  const budget = finishBudget(attempt);
  return { ok: true, runId, state: 'cancelled', ...(budget !== undefined ? { budget } : {}) };
}

export interface StopInput {
  ledgerRoot?: string;
  drain: boolean;
  maxWaitMs: number;
  now?: string;
  receiverCmd?: string;
  reason?: string;
}

export async function jobStop(input: StopInput): Promise<{ ok: true; accepting: false; drained: Array<{ runId: string; state: string; budget?: RunBudgetSummary }> }> {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const now = input.now ?? new Date().toISOString();
  writeAccepting(ledgerRoot, false, input.reason ?? 'flow job stop', now);
  const drained: Array<{ runId: string; state: string; budget?: RunBudgetSummary }> = [];
  if (!input.drain) return { ok: true, accepting: false, drained };
  const deadlineAt = Date.now() + input.maxWaitMs;
  for (const ledger of scanPartitions(ledgerRoot, undefined)) {
    const runs = new Set(ledger.journal.readEvents().map((event) => event.runId));
    for (const runId of runs) {
      let pass = await recoverPass(ledger, ledgerRoot, { runId, now, ...(input.receiverCmd !== undefined ? { receiverCmd: input.receiverCmd } : {}) });
      let guard = 0;
      while (!isTerminalState(pass.state) && Date.now() < deadlineAt && guard < 8) {
        await sleep(200);
        pass = await recoverPass(ledger, ledgerRoot, { runId, now: new Date().toISOString(), ...(input.receiverCmd !== undefined ? { receiverCmd: input.receiverCmd } : {}) });
        guard += 1;
      }
      if (!isTerminalState(pass.state)) {
        // rollback rule: freeze in-flight instead of leaving a half-run
        const cancelled = await jobCancel({ runId, ledgerRoot, ...(input.receiverCmd !== undefined ? { receiverCmd: input.receiverCmd } : {}) });
        pass = await recoverPass(ledger, ledgerRoot, { runId, now: new Date().toISOString(), ...(input.receiverCmd !== undefined ? { receiverCmd: input.receiverCmd } : {}) });
        // A settle failure observed by cancel is not re-derivable from the ledger
        // afterwards: carry its issue/error into the drained summary.
        if (cancelled.budget !== undefined && pass.budget !== undefined) {
          if (cancelled.budget.error !== undefined && pass.budget.error === undefined) pass.budget.error = cancelled.budget.error;
          for (const row of cancelled.budget.attempts) {
            if (row.error === undefined) continue;
            const target = pass.budget.attempts.find((candidate) => candidate.attempt === row.attempt);
            if (target !== undefined && target.error === undefined) target.error = row.error;
          }
        }
      }
      drained.push({ runId, state: pass.state, ...(pass.budget !== undefined ? { budget: pass.budget } : {}) });
    }
  }
  return { ok: true, accepting: false, drained };
}

export function jobResume(input: { ledgerRoot?: string }): { ok: true; accepting: true } {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  writeAccepting(ledgerRoot, true, 'flow job resume', new Date().toISOString());
  return { ok: true, accepting: true };
}

/**
 * Launch attempt 1 of a queued run (acceptance without --cmd defers the
 * first launch). The executor command must already live in the frozen plan
 * snapshot; an unfrozen plan stays queued and reports no_executor.
 */
export function jobStart(input: { runId: string; ledgerRoot?: string; now?: string; cmd?: string }): { ok: true; runId: string; attempt: number; pid: number; softDeadline: string; worktree: string; budget?: RunBudgetSummary } {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const now = input.now ?? new Date().toISOString();
  const runId = normalizeRunId(input.runId);
  const ledger = findRun(ledgerRoot, runId);
  const events = ledger.runEvents(runId);
  const plan = fullPlan(events);
  if (plan.repoDir === '' || !existsSync(plan.repoDir)) plan.repoDir = process.cwd();
  if (input.cmd !== undefined && input.cmd.trim() !== '') plan.cmd = input.cmd;
  const state = ledger.reducerFor(runId).project();
  if (state.state !== 'queued') {
    throw new ManagedJobRuntimeError('invalid_state', `flow job start launches the first attempt of a queued run; current state is ${String(state.state)} (use flow job recover for deadlines/handoff).`);
  }
  if (plan.cmd === '') {
    throw new ManagedJobRuntimeError('no_executor', 'No executor command bound yet; pass --cmd=<shell> (local short ticket) or re-accept with flow run --managed --cmd.');
  }
  const attempt = state.counts.attempts + 1;
  if (attempt > plan.chain.length) throw new ManagedJobRuntimeError('no_candidates', 'Candidate chain exhausted without a launch; nothing was started.');
  const start = launchAttempt(ledger, plan, attempt, now);
  const budget = budgetSummaryFor(plan, attempt);
  return { ok: true, runId, attempt, pid: start.pid, softDeadline: start.softDeadline, worktree: start.worktree, ...(budget !== undefined ? { budget } : {}) };
}

export function jobList(input: { ledgerRoot?: string }): { ok: true; runs: Array<{ runId: string; taskId: string; state: string; acceptedAt: string | null }> } {
  const ledgerRoot = input.ledgerRoot !== undefined ? resolve(input.ledgerRoot) : defaultLedgerRoot();
  const runs: Array<{ runId: string; taskId: string; state: string; acceptedAt: string | null }> = [];
  for (const ledger of scanPartitions(ledgerRoot, undefined)) {
    const all = ledger.journal.readEvents();
    const seen = new Set<string>();
    for (const event of all) {
      if (seen.has(event.runId)) continue;
      seen.add(event.runId);
      let state = 'unknown';
      try {
        state = String(ledger.reducerFor(event.runId).project().state);
      } catch {
        // torn/unprojectable run stays listed as unknown; no fabrication
      }
      const accepted = all.find((e) => e.runId === event.runId && e.type === 'job_submitted');
      const frozen = all.find((e) => e.runId === event.runId && e.type === 'plan_frozen');
      runs.push({
        runId: event.runId,
        taskId: String(((frozen?.payload ?? {}) as Record<string, unknown>).taskId ?? ''),
        state,
        acceptedAt: accepted?.ts ?? null,
      });
    }
  }
  runs.sort((a, b) => (a.acceptedAt ?? '').localeCompare(b.acceptedAt ?? ''));
  return { ok: true, runs };
}

function isTerminalState(state: string): boolean {
  return state === 'succeeded' || state === 'cancelled' || state === 'stopped_auth' || state === 'needs_assignment';
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ---------------------------------------------------------------------------
// golden replay through the MERGED stack (M2: JOB reducer + ACK journal + B3 adapter)
// ---------------------------------------------------------------------------

export interface MergedReplayResult {
  projection: RunProjection;
  journalEvents: number;
  outboxForRun: OutboxRecord[];
  ackLines: number;
}

/**
 * Apply one frozen fixture scenario through the MERGED stack (M2: JOB
 * reducer = B1, journal/outbox/ACK = B2, this adapter = B3):
 * - bump rows go through the CAS commit; a terminal_recorded commits in one
 *   tx together with the fixture's notification_enqueued sharing its txId
 *   (contract §5 I8), so the outbox record materializes atomically;
 * - everything else is a version-neutral append (P2-2 rule);
 * - delivery/ack rows additionally drive NotificationSender so outbox/acks
 *   storage mirrors what the real wiring writes.
 * Returns the storage side-effects for the field-by-field comparison.
 */
export function replayScenarioMerged(
  ledger: ManagedLedger,
  rows: Array<NormalizedEvent & { seq?: number }>,
): {
  reducer: RunReducer;
  senderOps: Array<{ type: string; eventId: string; status: string }>;
  observed: { outboxDeliveries: number; acks: number; duplicateEventsIgnored: number };
} {
  const sorted = [...rows].sort((a, b) => isoToMs(a.ts) - isoToMs(b.ts) || (a.seq ?? 0) - (b.seq ?? 0));
  const consumedEnqueues = new Set<string>();
  const senderOps: Array<{ type: string; eventId: string; status: string }> = [];
  const observed = { outboxDeliveries: 0, acks: 0, duplicateEventsIgnored: 0 };
  const runId = sorted[0]?.runId ?? '';
  for (const row of sorted) {
    const data = row.data ?? {};
    if (row.type === 'duplicate_event_injected') {
      // storage-level observation: an id that is already durable must be
      // refused without writing a row (contract §5 idempotent append).
      const dupOf = typeof data.dupOf === 'string' ? data.dupOf : row.eventId;
      const already = ledger.runEvents(runId).some((e) => e.eventId === dupOf);
      if (already) observed.duplicateEventsIgnored += 1;
      continue;
    }
    // lifecycle ops never become journal rows (their ids reuse the
    // notification eventId; the storage layer owns them — contract §5)
    if (row.type === 'notification_delivered' || row.type === 'notification_redelivered' || row.type === 'notification_acked') {
      if (row.type === 'notification_acked') observed.acks += 1;
      else observed.outboxDeliveries += 1;
      const sender = ledger.sender();
      const id = typeof data.notificationEventId === 'string' ? data.notificationEventId : row.eventId;
      try {
        if (row.type === 'notification_acked') {
          const res = sender.submitAck({ notificationEventId: id, now: row.ts });
          senderOps.push({ type: row.type, eventId: id, status: res.status });
        } else {
          const rec = sender.deliver(id, { now: row.ts, ackReturned: data.ackReturned !== false });
          senderOps.push({ type: row.type, eventId: id, status: rec.status });
        }
      } catch {
        senderOps.push({ type: row.type, eventId: id, status: 'skipped' });
      }
      continue;
    }
    if (row.type === 'notification_enqueued') {
      if (consumedEnqueues.has(row.eventId)) continue;
      ledger.appendEvents(runId, [row]);
      continue;
    }
    if (row.type === 'terminal_recorded') {
      const txEvents: NormalizedEvent[] = [row];
      const paired = sorted.find((r) => r.type === 'notification_enqueued' && r.txId === row.txId && !consumedEnqueues.has(r.eventId));
      if (paired !== undefined) {
        consumedEnqueues.add(paired.eventId);
        txEvents.push(paired);
      }
      ledger.commitState(runId, row.txId ?? `TX-${row.eventId}`, txEvents);
      continue;
    }
    if (isBumpEvent(row)) {
      ledger.commitState(runId, row.txId ?? `TX-${row.eventId}`, [row]);
      continue;
    }
    ledger.appendEvents(runId, [row]);
  }
  return { reducer: ledger.reducerFor(runId), senderOps, observed };
}
