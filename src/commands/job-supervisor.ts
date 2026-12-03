/**
 * PF-ROUTING-02B1 · command-layer job supervisor.
 *
 * Drives REAL short local child processes (detached process groups) against
 * the frozen JOB transitions implemented in `src/core/managed-job.ts`, with
 * an INJECTED clock, an injected persistence store and an injected
 * notification sink (a test double -- DSH receive-side stays unimplemented
 * per the task non-goals). This module is callable only: the task package
 * forbids CLI registration, real-ledger writes and any DSH receiver.
 *
 * Contract points implemented here: §2 (persist-first CAS, per-transition
 * side effects), §3 (soft/hard deadline, single extension, decision-once),
 * §4 (revoke → confirmed reap → freeze → replacement on a new worktree;
 * quarantine of late old results; needs_assignment when isolation is not
 * provable), §5 (atomic terminal+outbox tx, idempotent acks via the store).
 */

import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  JOB_POLICY_VERSION,
  ManagedJobError,
  RunReducer,
  isoToMs,
  msToIso,
} from '../core/managed-job.ts';
import type {
  Clock,
  FrozenWorktreeRecord,
  NormalizedEvent,
  RunProjection,
  RunStore,
} from '../core/managed-job.ts';
import { validateAttemptReceipt, verifyDeliveryCommit } from '../core/delivery.ts';
import type { DeliveryFailure } from '../core/delivery.ts';

export interface ManagedPlan {
  runId: string;
  taskId: string;
  projectKey: string;
  setupSha: string;
  baseSha: string;
  /** Frozen candidate chain; index 0 is the first attempt (contract §2 line 1). */
  chain: string[];
  minutes: number;
  extensionMinutes: number;
  /** User hard budget in minutes; bounds Σ authorized attempt soft limits + 1 extension. */
  totalBudgetMinutes: number;
  receiptPath: string;
  allowedPaths: string[];
  forbiddenPaths: string[];
  requireCommit: boolean;
  checkReturn: boolean;
  criteriaIds: string[];
  /** Where quarantine copies, worktrees and (for the file store) the ledger live. */
  stateDir: string;
  /** Body for the short local child per attempt (fake executor, never a real model). */
  scriptFor: (attempt: number, alias: string, cwd: string) => string;
}

export interface NotifySink {
  deliver(notification: { eventId: string; kind: string; payload: Record<string, unknown> }): boolean;
}

export interface SupervisorDeps {
  dir: string;
  clock: Clock;
  store: RunStore;
  sink: NotifySink;
  plan: ManagedPlan;
  /** Test hook: every real spawn is reported with its pid (process-group leader). */
  onLaunch?: (pid: number) => void;
  /** Test double for the unprovable-isolation branch; default reaps the real group. */
  reapOverride?: () => 'confirmed' | 'failed';
}

interface ChildRecord {
  attempt: number;
  alias: string;
  worktree: string;
  pid: number;
  beforeReceiptText: string | undefined;
  done: Promise<{ code: number | null; signal: string | null; output: string }>;
}

const QUOTA_SIGNALS = ['429', 'too many requests', 'rate limit', 'quota'];
const AUTH_SIGNALS = ['not logged in', 'unauthorized', 'login required', 'unauthenticated'];

function gitText(repo: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/**
 * §4 step 3 freeze: the 11 frozen keys from the REAL git state of a temp
 * worktree (A1 fixed the key set; empty array / null per the fixture rules).
 */
export function inspectWorktree(
  dir: string,
  baseSha: string,
  extras: {
    testsRun: string[];
    verifiedCriteria: string[];
    unverifiedCriteria: string[];
    remaining: string;
    oldReceipt: string | null;
    ts?: string;
  },
): FrozenWorktreeRecord {
  let head: string | null = null;
  try {
    head = gitText(dir, ['rev-parse', 'HEAD']).trim();
  } catch {
    head = null;
  }
  let committedChanges: string[] = [];
  try {
    committedChanges = gitText(dir, ['diff', '--name-only', '-z', baseSha, head ?? 'HEAD'])
      .split('\0')
      .map((value) => value.trim())
      .filter(Boolean);
  } catch {
    committedChanges = [];
  }
  const staged = gitTextSafe(dir, ['diff', '--cached']);
  const unstaged = gitTextSafe(dir, ['diff']);
  const untracked: Array<{ path: string; sha256: string }> = (
    gitTextSafe(dir, ['ls-files', '--others', '--exclude-standard', '-z']) ?? ''
  )
    .split('\0')
    .map((value) => value.trim())
    .filter(Boolean)
    .sort()
    .map((path) => ({ path, sha256: sha256File(join(dir, path)) }));
  return {
    attempt: undefined,
    ts: extras.ts ?? new Date().toISOString(),
    base: baseSha,
    head,
    committedChanges,
    stagedDiffHash: staged === undefined ? null : staged === '' ? null : sha256Text(staged),
    unstagedDiffHash: unstaged === undefined ? null : unstaged === '' ? null : sha256Text(unstaged),
    untracked,
    testsRun: extras.testsRun,
    verifiedCriteria: extras.verifiedCriteria,
    unverifiedCriteria: extras.unverifiedCriteria,
    remaining: extras.remaining,
    oldReceipt: extras.oldReceipt,
  };
}

function gitTextSafe(repo: string, args: string[]): string | undefined {
  try {
    return gitText(repo, args);
  } catch {
    return undefined;
  }
}

function classifyOutput(text: string): 'quota' | 'auth' | null {
  const lower = text.toLowerCase();
  if (QUOTA_SIGNALS.some((pattern) => lower.includes(pattern))) return 'quota';
  if (AUTH_SIGNALS.some((pattern) => lower.includes(pattern))) return 'auth';
  return null;
}

function groupAlive(pgid: number): boolean {
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // ESRCH: the group is fully gone (reclaimed). EPERM: members still occupy the
    // group (a dead-but-unreaped zombie keeps its pgid until its parent reaps it),
    // so isolation is NOT yet provable -- keep waiting instead of claiming success.
    if (code === 'ESRCH') return false;
    return true;
  }
}

async function waitGroupGone(pgid: number, budgetMs: number): Promise<boolean> {
  const start = Date.now();
  while (groupAlive(pgid)) {
    if (Date.now() - start > budgetMs) return false;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return true;
}

/** §4 step 2: SIGTERM the whole real process group, escalate to SIGKILL, confirm. */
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

export class JobSupervisor {
  private readonly deps: SupervisorDeps;
  private reducer: RunReducer;
  private knownVersion = 0;
  private pendingRecovery = false;
  private readonly children = new Map<number, ChildRecord>();
  private readonly exitHandled = new Set<number>();
  private readonly progressLog: Array<{ attempt: number; ts: string }> = [];
  private nextAttemptNumber = 1;

  constructor(deps: SupervisorDeps) {
    this.deps = deps;
    this.reducer = new RunReducer({
      runId: deps.plan.runId,
      taskId: deps.plan.taskId,
      projectKey: deps.plan.projectKey,
      minutes: deps.plan.minutes,
      extensionMinutes: deps.plan.extensionMinutes,
      setupSha: deps.plan.setupSha,
    });
  }

  private nowIso(): string {
    return msToIso(this.deps.clock.now());
  }

  private event(type: string, extra: Partial<NormalizedEvent> = {}): NormalizedEvent {
    return { eventId: randomUUID(), ts: this.nowIso(), type, ...extra, data: extra.data ?? {} };
  }

  /** G0: persist first; on write failure report pending recovery and take no action. */
  private commit(events: NormalizedEvent[], stateChange: boolean): { ok: boolean; failure?: 'cas_conflict' | 'io_failed' } {
    const result = this.deps.store.commit({
      runId: this.deps.plan.runId,
      expectedStateVersion: stateChange ? this.knownVersion : null,
      stateChange,
      events,
    });
    if (!result.ok) {
      if (result.failure === 'io_failed') this.pendingRecovery = true;
      return { ok: false, failure: result.failure };
    }
    this.knownVersion = result.stateVersion;
    for (const event of events) this.reducer.apply({ ...event, runId: this.deps.plan.runId });
    return { ok: true };
  }

  accept(): { ok: boolean; runId: string; failure?: string } {
    const plan = this.deps.plan;
    const ts = this.nowIso();
    const events = [
      this.event('job_submitted', { ts, data: { jobId: `JOB-${plan.runId}` } }),
      this.event('plan_frozen', {
        ts,
        data: {
          chain: plan.chain,
          extensionQuota: 1,
          policyVersion: JOB_POLICY_VERSION,
          setupSha: plan.setupSha,
        },
      }),
    ];
    const done = this.commit(events, true);
    if (!done.ok) return { ok: false, runId: plan.runId, failure: done.failure };
    return { ok: true, runId: plan.runId };
  }

  /** §2 queued→running: persist (attempt, executor, worktree, writeToken, deadline) BEFORE launching once. */
  async launchAttempt(): Promise<{ ok: boolean; attempt?: number; pid?: number; failure?: string }> {
    const plan = this.deps.plan;
    const state = this.reducer.project();
    if (state.state !== 'queued' && state.state !== 'handoff' && state.state !== 'needs_assignment') {
      if (this.pendingRecovery) return { ok: false, failure: 'pending_recovery' };
      return { ok: false, failure: `invalid_state:${String(state.state)}` };
    }
    const attempt = this.nextAttemptNumber;
    const alias = plan.chain[attempt - 1];
    if (alias === undefined) return { ok: false, failure: 'no_candidates' };
    if (attempt * plan.minutes > plan.totalBudgetMinutes) {
      return { ok: false, failure: 'budget_exhausted' };
    }
    const previous = attempt > 1 ? state.tokens.find((token) => token.attempt === attempt - 1) : undefined;
    if (previous !== undefined && !(previous.state === 'revoked' && (previous.seal === 'reaped' || previous.seal === 'natural_exit') && previous.frozen)) {
      return { ok: false, failure: 'takeover_unsafe' };
    }
    const worktree = attempt === 1 ? this.deps.dir : this.createWorktree(attempt);
    const receiptAbsolute = join(worktree, plan.receiptPath);
    const beforeReceiptText = existsSync(receiptAbsolute) ? readFileSync(receiptAbsolute, 'utf8') : undefined;
    const startedTs = this.nowIso();
    const launch = this.event('attempt_started', {
      ts: startedTs,
      attempt,
      data: {
        executor: alias,
        writeToken: `${plan.runId}:${attempt}`,
        worktree,
        softDeadline: msToIso(isoToMs(startedTs) + plan.minutes * 60_000),
        persistedBeforeLaunch: true,
        via: state.state === 'needs_assignment' ? 'human_resume' : undefined,
      },
    });
    const persisted = this.commit([launch], true);
    if (!persisted.ok) return { ok: false, failure: persisted.failure };
    // now, and only now, start the real detached child (one launch per attempt)
    const script = plan.scriptFor(attempt, alias, worktree);
    const child = spawn(process.execPath, ['-e', script], {
      cwd: worktree,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    const done = new Promise<{ code: number | null; signal: string | null; output: string }>((resolve) => {
      child.once('exit', (code, signal) => resolve({ code, signal, output }));
      child.once('error', () => resolve({ code: null, signal: 'spawn_error', output }));
    });
    child.unref();
    const pid = child.pid ?? -1;
    this.children.set(attempt, { attempt, alias, worktree, pid, beforeReceiptText, done });
    this.deps.onLaunch?.(pid);
    this.nextAttemptNumber = attempt + 1;
    this.commit([this.event('attempt_process_observed', { attempt, data: { pid } })], true);
    return { ok: true, attempt, pid };
  }

  private createWorktree(attempt: number): string {
    const plan = this.deps.plan;
    const path = join(plan.stateDir, 'worktrees', `${plan.runId}-a${attempt}`);
    mkdirSync(join(plan.stateDir, 'worktrees'), { recursive: true });
    execFileSync('git', ['-C', this.deps.dir, 'worktree', 'add', '--detach', path, plan.baseSha], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      stdio: 'ignore',
    });
    return path;
  }

  reportProgress(progressSeq: number, kind: string): void {
    const state = this.reducer.project();
    const active = state.state === 'running' || state.state === 'extended';
    const attempt = state.counts.attempts;
    if (!active || attempt < 1) return;
    const ts = this.nowIso();
    const persisted = this.commit([this.event('progress_reported', { ts, attempt, data: { progressSeq, kind } })], false);
    if (persisted.ok) this.progressLog.push({ attempt, ts });
  }

  /** Await the live children of this instance and run exit/delivery handling. */
  async settle(): Promise<void> {
    for (const record of [...this.children.values()]) {
      if (this.exitHandled.has(record.attempt)) continue;
      const result = await record.done;
      this.exitHandled.add(record.attempt);
      this.handleExit(record, result);
    }
  }

  private handleExit(record: ChildRecord, result: { code: number | null; signal: string | null; output: string }): void {
    const plan = this.deps.plan;
    const ts = this.nowIso();
    const kind = classifyOutput(result.output);
    const exitEvent = this.event('process_exit', {
      ts,
      attempt: record.attempt,
      data: {
        exitCode: result.code,
        signal: result.signal,
        ...(kind === 'quota' ? { quotaSignal: 'quota_output' } : {}),
        ...(kind === 'auth' ? { authSignal: 'auth_output' } : {}),
      },
    });
    if (!this.commit([exitEvent], false).ok) return;

    if (kind === 'auth') {
      // §2/§4: auth stops immediately; never switch executors; infra event recorded.
      const txId = `TX-${plan.runId}-auth`;
      const notificationEventId = randomUUID();
      const persisted = this.commit(
        [
          this.event('terminal_recorded', { ts: this.nowIso(), txId, attempt: record.attempt, data: { finalState: 'stopped_auth', intervention: false } }),
          this.event('notification_enqueued', {
            ts: this.nowIso(),
            txId,
            data: { notificationEventId, kind: 'terminal', reason: 'auth_stop_fix_login_first' },
          }),
        ],
        true,
      );
      if (persisted.ok) this.deliverNotification(notificationEventId, 'terminal', { reason: 'auth_stop_fix_login_first', attempt: record.attempt });
      return;
    }

    if (kind === 'quota') {
      // §2: quota auto-switches; consume a dispatch, never an extension.
      const revoked = this.commit([this.event('write_token_revoked', { ts: this.nowIso(), attempt: record.attempt, data: {} })], false);
      if (!revoked.ok) return;
      const frozen = this.freezeAttempt(record, this.nowIso());
      if (!this.commit([frozen], false).ok) return;
      const sumSoft = this.reducer.project().counts.attempts * plan.minutes;
      const budgetOk = sumSoft + plan.minutes <= plan.totalBudgetMinutes;
      const hasNext = this.reducer.project().counts.attempts < plan.chain.length;
      if (budgetOk && hasNext) {
        this.commit(
          [this.event('handoff_planned', { ts: this.nowIso(), data: { next: plan.chain[this.reducer.project().counts.attempts], outerDispatchDelta: 1, extensionQuotaUnchanged: this.reducer.project().admission.extensionQuotaLeft } })],
          true,
        );
        return;
      }
      const reason = budgetOk ? 'candidates_exhausted_after_timeout' : 'budget_exhausted';
      this.parkIntervention(reason, record.attempt);
      return;
    }

    // natural exit path: verify delivery per 02A at exit time
    let verification = this.verifyAttemptDelivery(record);
    if (result.code !== 0 && verification.ok === true) {
      // nonzero exit: products are recorded as delivered, but never ok=true
      verification = { delivered: true, ok: false, failure: null };
    }
    const verifiedTs = this.nowIso();
    const deliveryEvent = this.event('delivery_verified', {
      ts: verifiedTs,
      attempt: record.attempt,
      data: {
        delivered: verification.delivered,
        ok: verification.ok,
        failure: verification.failure,
        receiptOwnedByAttempt: verification.delivered,
        ...(verification.checkReturn !== undefined ? { checkReturn: verification.checkReturn } : {}),
      },
    });
    if (verification.ok === true && verification.delivered === true) {
      const txId = `TX-${plan.runId}-ok`;
      const notificationEventId = randomUUID();
      const persisted = this.commit(
        [
          deliveryEvent,
          this.event('terminal_recorded', { ts: verifiedTs, txId, attempt: record.attempt, data: { finalState: 'succeeded' } }),
          this.event('notification_enqueued', { ts: verifiedTs, txId, data: { notificationEventId, kind: 'terminal' } }),
        ],
        true,
      );
      if (persisted.ok) this.deliverNotification(notificationEventId, 'terminal', { attempt: record.attempt, finalState: 'succeeded' });
      return;
    }
    const failure = verification.failure ?? 'verification_failed';
    const reason =
      verification.delivered === null ? 'execution_failed' : `delivery_failed:${failure}`;
    const parked = this.parkIntervention(reason, record.attempt, [deliveryEvent]);
    if (parked) return;
  }

  private verifyAttemptDelivery(record: ChildRecord): {
    delivered: boolean | null;
    ok: boolean | null;
    failure: DeliveryFailure | null;
    checkReturn?: string;
  } {
    const plan = this.deps.plan;
    const receiptAbsolute = join(record.worktree, plan.receiptPath);
    let text = '';
    try {
      text = readFileSync(receiptAbsolute, 'utf8');
    } catch {
      text = '';
    }
    const receiptCheck = validateAttemptReceipt({
      repo: record.worktree,
      receiptAbsolute,
      taskId: plan.taskId,
      beforeText: record.beforeReceiptText,
      text,
      afterLaunchText: text,
      newContract: true,
    });
    if (!receiptCheck.ok) {
      return { delivered: false, ok: false, failure: receiptCheck.failure ?? 'invalid_receipt' };
    }
    if (plan.requireCommit) {
      const commitCheck = verifyDeliveryCommit({
        repo: record.worktree,
        baseSha: plan.baseSha,
        receiptPath: plan.receiptPath,
        receiptAbsolute,
        receiptText: text,
        allowedPaths: plan.allowedPaths,
        forbiddenPaths: plan.forbiddenPaths,
      });
      if (!commitCheck.ok) {
        return { delivered: false, ok: false, failure: commitCheck.failure ?? 'invalid_commit' };
      }
    }
    if (plan.checkReturn) {
      return { delivered: true, ok: false, failure: 'infrastructure_failed', checkReturn: 'unavailable' };
    }
    return { delivered: true, ok: true, failure: null };
  }

  private freezeAttempt(record: ChildRecord, ts: string): NormalizedEvent {
    const plan = this.deps.plan;
    const oldReceipt = existsSync(join(record.worktree, plan.receiptPath)) ? plan.receiptPath : null;
    const freeze = inspectWorktree(record.worktree, plan.baseSha, {
      testsRun: [],
      verifiedCriteria: [],
      unverifiedCriteria: plan.criteriaIds,
      remaining: `criteria ${plan.criteriaIds.join(',')} to re-verify`,
      oldReceipt,
      ts,
    });
    return this.event('worktree_frozen', { ts, attempt: record.attempt, data: freeze as unknown as Record<string, unknown> });
  }

  /** needs_assignment + terminal + intervention notification in ONE atomic tx (I8). */
  private parkIntervention(reason: string, attempt: number, prefixEvents: NormalizedEvent[] = []): boolean {
    const plan = this.deps.plan;
    const ts = this.nowIso();
    const txId = `TX-${plan.runId}-park`;
    const notificationEventId = randomUUID();
    const events = [
      ...prefixEvents,
      this.event('needs_assignment_entered', { ts, data: { reason, oldTreeKept: true, fallbackStarted: false } }),
      this.event('terminal_recorded', { ts, txId, attempt, data: { finalState: 'needs_assignment', intervention: true } }),
      this.event('notification_enqueued', { ts, txId, data: { notificationEventId, kind: 'intervention', reason } }),
    ];
    const persisted = this.commit(events, true);
    if (!persisted.ok) return false;
    this.deliverNotification(notificationEventId, 'intervention', { reason, attempt });
    return true;
  }

  /** §4 deadline pass. Every reached deadline is decided exactly once, even across restarts. */
  async tick(): Promise<{ decided: string[] }> {
    const decided: string[] = [];
    if (this.pendingRecovery) return { decided };
    const plan = this.deps.plan;
    let state = this.reducer.project();

    // drain exits the supervisor missed (crash gap or a child that died first):
    // a dead real process group is the reap confirmation, so verify delivery first.
    for (const attemptNum of [...new Set([...this.children.keys(), ...this.standaloneAttemptNumbers(state)])].sort()) {
      if (this.exitHandled.has(attemptNum)) continue;
      const record = this.children.get(attemptNum);
      if (record !== undefined) {
        if (!groupAlive(record.pid)) {
          const result = await Promise.race([
            record.done,
            new Promise<{ code: number | null; signal: string | null; output: string }>((resolve) =>
              setTimeout(() => resolve({ code: null, signal: 'group_gone', output: '' }), 300),
            ),
          ]);
          this.exitHandled.add(attemptNum);
          this.handleExit(record, result);
          decided.push(`exit:a${String(attemptNum)}`);
          state = this.reducer.project();
        }
        continue;
      }
      const pid = this.pidFromEvents();
      if (pid !== null && !groupAlive(pid) && !this.hasExitEvent(attemptNum)) {
        this.exitHandled.add(attemptNum);
        this.handleRecoveredExit(attemptNum, state);
        decided.push(`recovered_exit:a${String(attemptNum)}`);
        state = this.reducer.project();
      }
    }

    state = this.reducer.project();
    const attempt = state.counts.attempts;
    if (attempt < 1) return { decided };

    const softDue = this.softDeadlineMs(state, attempt);
    const hardDue = this.hardDeadlineMs(state, attempt);
    const now = this.deps.clock.now();

    // if the run already reached a terminal/parked state through the drain, a
    // deadline that came due during the gap is still decided ONCE: discard.
    if ((state.state === 'succeeded' || state.state === 'stopped_auth' || state.state === 'cancelled' || state.state === 'needs_assignment') && softDue !== null && now >= softDue) {
      const key = `soft@${msToIso(softDue)}`;
      if (!state.decisions.some((d) => d.key === key)) {
        const persisted = this.commit(
          [this.event('deadline_soft_due_replayed', { attempt, data: { dueSince: msToIso(softDue), decidedBefore: false } })],
          true,
        );
        if (persisted.ok) decided.push(key);
      }
      return { decided };
    }
    if (state.state !== 'running' && state.state !== 'extended') return { decided };
    const record = this.children.get(attempt) ?? {
      attempt,
      alias: plan.chain[attempt - 1] ?? 'unknown',
      worktree: state.attemptWorktrees[String(attempt)] ?? this.deps.dir,
      pid: this.pidFromEvents() ?? -1,
      beforeReceiptText: undefined,
      done: Promise.resolve({ code: null, signal: null, output: '' }),
    };

    if (state.state === 'running' && softDue !== null && now >= softDue) {
      const key = `soft@${msToIso(softDue)}`;
      if (state.decisions.some((d) => d.key === key)) return { decided };
      const alive = groupAlive(record.pid);
      const windowMs = Math.min(5, plan.extensionMinutes / 2) * 60_000;
      const snapshotTs = this.nowIso();
      const evidence = this.progressLog.filter(
        (p) => p.attempt === attempt && isoToMs(p.ts) > isoToMs(snapshotTs) - windowMs && isoToMs(p.ts) <= isoToMs(snapshotTs),
      ).length;
      const quotaLeft = state.admission.extensionQuotaLeft;
      if (alive && evidence > 0 && quotaLeft > 0) {
        const txId = `TX-${plan.runId}-ext`;
        const persisted = this.commit(
          [
            this.event('deadline_soft', { ts: snapshotTs, attempt, data: {} }),
            this.event('supervisor_snapshot', {
              ts: snapshotTs,
              attempt,
              data: { window: `${msToIso(isoToMs(snapshotTs) - windowMs)}-${snapshotTs.slice(11, 16)}`, alive, validEvidenceCount: evidence, extensionQuotaLeft: quotaLeft },
            }),
            this.event('extension_granted', {
              ts: snapshotTs,
              txId,
              attempt,
              data: {
                hardDeadline: msToIso(isoToMs(snapshotTs) + plan.extensionMinutes * 60_000),
                quotaLeftAfter: quotaLeft - 1,
                sameTx: ['progress_evidence_sealed', 'demotion_immediate_recorded'],
              },
            }),
          ],
          true,
        );
        if (persisted.ok) decided.push(key);
        return { decided };
      }
      const decidedSoft = this.commit(
        [
          this.event('deadline_soft', { ts: snapshotTs, attempt, data: {} }),
          this.event('supervisor_snapshot', { ts: snapshotTs, attempt, data: { alive, validEvidenceCount: evidence, extensionQuotaLeft: quotaLeft } }),
          this.event('write_token_revoked', { ts: snapshotTs, attempt, data: {} }),
        ],
        true,
      );
      if (!decidedSoft.ok) return { decided };
      decided.push(key);
      await this.completeTakeoverSequence(record);
      return { decided };
    }

    if (state.state === 'extended' && hardDue !== null && now >= hardDue) {
      const key = `hard@${msToIso(hardDue)}`;
      if (state.decisions.some((d) => d.key === key)) return { decided };
      const persisted = this.commit(
        [
          this.event('deadline_hard', { ts: this.nowIso(), attempt, data: { note: 'no new grace period' } }),
          this.event('write_token_revoked', { ts: this.nowIso(), attempt, data: {} }),
        ],
        true,
      );
      if (!persisted.ok) return { decided };
      decided.push(key);
      await this.completeTakeoverSequence(record);
      return { decided };
    }
    return { decided };
  }

  /** §4 steps 2–4 after revocation: reap (confirm!) → freeze → handoff or park. */
  private async completeTakeoverSequence(record: ChildRecord): Promise<void> {
    const plan = this.deps.plan;
    const seal = this.deps.reapOverride ? this.deps.reapOverride() : await reapProcessGroup(record.pid);
    this.exitHandled.add(record.attempt);
    if (seal === 'failed') {
      // isolation not provable: park, keep the original tree, never start the fallback
      this.commit([this.event('process_group_reap_check_failed', { attempt: record.attempt, data: { pidStillAlive: true, revocationProvable: false } })], false);
      this.parkIntervention('takeover_unsafe', record.attempt);
      return;
    }
    const reaped = this.commit(
      [this.event('process_group_reaped', { attempt: record.attempt, data: { confirmed: true } })],
      false,
    );
    if (!reaped.ok) return;
    const frozen = this.commit([this.freezeAttempt(record, this.nowIso())], false);
    if (!frozen.ok) return;
    const state = this.reducer.project();
    const hasNext = state.counts.attempts < plan.chain.length;
    const sumSoft = state.counts.attempts * plan.minutes;
    const budgetOk = sumSoft + plan.minutes <= plan.totalBudgetMinutes;
    if (hasNext && budgetOk) {
      this.commit(
        [
          this.event('handoff_planned', {
            data: {
              next: plan.chain[state.counts.attempts],
              fromBase: plan.baseSha,
              totalBudgetCap: msToIso(isoToMs(state.admission.acceptedAt ?? this.nowIso()) + plan.totalBudgetMinutes * 60_000),
              budgetFormula: `${plan.minutes}*${plan.chain.length}+${plan.extensionMinutes}`,
            },
          }),
        ],
        true,
      );
      return;
    }
    this.parkIntervention(hasNext ? 'budget_exhausted' : 'candidates_exhausted_after_timeout', record.attempt);
  }

  private handleRecoveredExit(attempt: number, state: RunProjection): void {
    // after a supervisor crash the child's exit was never observed; the group
    // is confirmed gone (that is what got us here), so record it and verify.
    const ts = this.nowIso();
    const plan = this.deps.plan;
    const worktree = state.attemptWorktrees[String(attempt)] ?? this.deps.dir;
    const record: ChildRecord = {
      attempt,
      alias: plan.chain[attempt - 1] ?? 'unknown',
      worktree,
      pid: this.pidFromEvents() ?? -1,
      beforeReceiptText: undefined,
      done: Promise.resolve({ code: 0, signal: null, output: '' }),
    };
    if (!this.commit([this.event('process_exit', { ts, attempt, data: { exitCode: null, recovered: true } })], false).ok) return;
    const verification = this.verifyAttemptDelivery(record);
    const verifiedTs = this.nowIso();
    if (verification.ok === true && verification.delivered === true) {
      const txId = `TX-${plan.runId}-ok`;
      const notificationEventId = randomUUID();
      const persisted = this.commit(
        [
          this.event('delivery_verified', { ts: verifiedTs, attempt, data: { delivered: true, ok: true, failure: null, receiptOwnedByAttempt: true } }),
          this.event('terminal_recorded', { ts: verifiedTs, txId, attempt, data: { finalState: 'succeeded' } }),
          this.event('notification_enqueued', { ts: verifiedTs, txId, data: { notificationEventId, kind: 'terminal' } }),
        ],
        true,
      );
      if (persisted.ok) this.deliverNotification(notificationEventId, 'terminal', { attempt, finalState: 'succeeded' });
      return;
    }
    const failure = verification.failure ?? 'verification_failed';
    this.commit(
      [this.event('delivery_verified', { ts: verifiedTs, attempt, data: { delivered: verification.delivered, ok: verification.ok, failure } })],
      false,
    );
    if (this.pendingRecovery) return;
    this.parkIntervention(`delivery_failed:${String(failure)}`, attempt);
  }

  private pidFromEvents(): number | null {
    let found: number | null = null;
    for (const event of this.deps.store.events(this.deps.plan.runId)) {
      if (event.type === 'attempt_process_observed' && typeof event.data?.pid === 'number') found = event.data.pid;
    }
    return found;
  }

  private hasExitEvent(attempt: number): boolean {
    return this.deps.store
      .events(this.deps.plan.runId)
      .some((event) => event.type === 'process_exit' && event.attempt === attempt);
  }

  private standaloneAttemptNumbers(state: RunProjection): number[] {
    return Object.keys(state.attemptWorktrees).map(Number);
  }

  private softDeadlineMs(state: RunProjection, attempt: number): number | null {
    void state;
    for (const event of this.deps.store.events(this.deps.plan.runId)) {
      if (event.type === 'attempt_started' && event.attempt === attempt && typeof event.data?.softDeadline === 'string') {
        return isoToMs(event.data.softDeadline);
      }
    }
    return null;
  }

  private hardDeadlineMs(state: RunProjection, attempt: number): number | null {
    void state;
    let hard: number | null = null;
    for (const event of this.deps.store.events(this.deps.plan.runId)) {
      if (event.type === 'extension_granted' && event.attempt === attempt && typeof event.data?.hardDeadline === 'string') {
        hard = isoToMs(event.data.hardDeadline);
      }
    }
    return hard;
  }

  private deliverNotification(eventId: string, kind: string, extra: Record<string, unknown>): void {
    const plan = this.deps.plan;
    const payload = { runId: plan.runId, taskId: plan.taskId, kind, ...extra };
    const delivered = this.deps.sink.deliver({ eventId, kind, payload });
    if (!delivered) return;
    this.commit([{ eventId, ts: this.nowIso(), type: 'notification_delivered', data: { notificationEventId: eventId } }], false);
  }

  /** §5 recovery: rebuild the projection from the persisted log; never relaunch. */
  recover(): { state: RunProjection['state']; replayed: number } {
    const events = this.deps.store.events(this.deps.plan.runId);
    const fresh = new RunReducer({
      runId: this.deps.plan.runId,
      taskId: this.deps.plan.taskId,
      projectKey: this.deps.plan.projectKey,
      minutes: this.deps.plan.minutes,
      extensionMinutes: this.deps.plan.extensionMinutes,
      setupSha: this.deps.plan.setupSha,
    });
    for (const event of events) fresh.apply(event);
    // rebuild the reducer view + progress log + attempt counter for this instance
    this.reducer = fresh;
    this.knownVersion = this.deps.store.version(this.deps.plan.runId);
    this.progressLog.length = 0;
    this.nextAttemptNumber = 1;
    for (const event of events) {
      if (event.type === 'progress_reported' && typeof event.attempt === 'number') {
        this.progressLog.push({ attempt: event.attempt, ts: event.ts });
      }
      if (event.type === 'attempt_started' && typeof event.attempt === 'number') {
        this.nextAttemptNumber = Math.max(this.nextAttemptNumber, event.attempt + 1);
        const worktree = typeof event.data?.worktree === 'string' ? event.data.worktree : undefined;
        const pid = typeof event.data?.pid === 'number' ? event.data.pid : undefined;
        if (worktree !== undefined && pid === undefined) {
          // children map rebuilt lazily via pidFromEvents
        }
      }
    }
    return { state: fresh.project().state, replayed: events.length };
  }

  /** §4 step 5: keep late old outputs as isolated evidence with their hash. */
  quarantineLateArtifact(relPath: string, fromAttempt?: number): { sha256: string; eventId: string } {
    const state = this.reducer.project();
    const attempt = fromAttempt ?? Math.max(1, (state.counts.attempts ?? 1) - 1);
    const source = join(this.deps.dir, relPath);
    const sha = sha256File(source);
    const quarantineDir = join(this.deps.plan.stateDir, 'quarantine');
    mkdirSync(quarantineDir, { recursive: true });
    const target = join(quarantineDir, `${statSync(source).size}b_${sha.slice(0, 12)}_${basename(relPath)}`);
    copyFileSync(source, target);
    const event = this.event('late_artifact_quarantined', {
      attempt,
      data: { path: relPath, sha256: sha, movedAttribution: false },
    });
    this.commit([event], false);
    return { sha256: sha, eventId: event.eventId };
  }

  /** §5 outbox: re-deliver un-acked notifications under the SAME eventId. */
  deliverOutbox(): number {
    const state = this.reducer.project();
    let count = 0;
    for (const note of state.notifications) {
      if (note.state === 'acked') continue;
      this.deps.sink.deliver({ eventId: note.eventId, kind: note.kind, payload: { runId: this.deps.plan.runId, taskId: this.deps.plan.taskId, redelivery: true } });
      this.commit(
        [{ eventId: note.eventId, ts: this.nowIso(), type: 'notification_redelivered', data: { sameEventId: true, taskRerun: false } }],
        false,
      );
      count += 1;
    }
    return count;
  }

  /** ACK is idempotent per (projectKey, eventId); duplicates are counted no-ops. */
  ackNotification(notificationEventId: string): void {
    const state = this.reducer.project();
    const note = state.notifications.find((n) => n.eventId === notificationEventId);
    if (note === undefined) throw new ManagedJobError('sequence_violation', 'ack for an unknown notification', notificationEventId);
    this.commit(
      [this.event('notification_acked', { data: { notificationEventId, ...(note.state === 'acked' ? { duplicateAck: true, stateChanged: false } : {}) } })],
      false,
    );
  }

  async cancel(): Promise<{ ok: boolean; failure?: string }> {
    const state = this.reducer.project();
    if (state.state === 'succeeded' || state.state === 'stopped_auth' || state.state === 'cancelled' || state.state === 'needs_assignment') {
      return { ok: true };
    }
    const attempt = state.counts.attempts;
    const record = this.children.get(attempt);
    const events: NormalizedEvent[] = [this.event('write_token_revoked', { attempt, data: { via: 'cancel' } })];
    if (!this.commit(events, false).ok) return { ok: false, failure: 'io_failed' };
    const seal = record !== undefined ? await reapProcessGroup(record.pid) : 'confirmed';
    this.exitHandled.add(attempt);
    if (seal === 'failed') {
      this.commit([this.event('process_group_reap_check_failed', { attempt, data: { pidStillAlive: true, revocationProvable: false } })], false);
      this.parkIntervention('takeover_unsafe', attempt);
      return { ok: true };
    }
    const txId = `TX-${this.deps.plan.runId}-cancel`;
    const notificationEventId = randomUUID();
    const ts = this.nowIso();
    const persisted = this.commit(
      [
        this.event('process_group_reaped', { ts, attempt, data: { confirmed: true, via: 'cancel' } }),
        this.event('terminal_recorded', { ts, txId, attempt, data: { finalState: 'cancelled', intervention: false } }),
        this.event('notification_enqueued', { ts, txId, data: { notificationEventId, kind: 'terminal', reason: 'cancelled' } }),
      ],
      true,
    );
    if (!persisted.ok) return { ok: false, failure: 'io_failed' };
    this.deliverNotification(notificationEventId, 'terminal', { attempt, finalState: 'cancelled' });
    return { ok: true };
  }

  state(): RunProjection['state'] {
    return this.reducer.project().state;
  }

  projection(): RunProjection {
    const base = this.reducer.project();
    const pending = this.pendingRecovery;
    return {
      ...base,
      statusLine: () => (pending ? 'pending_recovery' : String(base.state)),
    };
  }
}
