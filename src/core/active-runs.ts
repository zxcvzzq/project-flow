/**
 * Explicit active-run markers for tasks that are being worked on right now.
 *
 * Rows live in `$FLOW_HOME/active-runs/<projectKey>.jsonl` (never inside the git
 * worktree). Writers append a `start` or `stop` event under `<file>.lock` with an
 * atomic whole-file replace; readers are pure and never invent a run: a marker only
 * exists because an operator/lead explicitly registered it. No row is ever written
 * to `agent-runs.jsonl` (that ledger stays owned by real `flow run` attempts).
 */

import { randomBytes } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AgentRunsInputError, runnerLedgerPaths } from './agent-runs.ts';
import { writeFileAtomic } from './atomic.ts';
import { FlowHomeError, resolveFlowHome } from './home.ts';
import { LockError, withLock } from './lock.ts';

export const ACTIVE_RUNS_SCHEMA_VERSION = 1;
export const ACTIVE_RUNS_DIRNAME = 'active-runs';
export const DEFAULT_ACTIVE_TTL_MINUTES = 120;
export const MAX_ACTIVE_TTL_MINUTES = 480;

export const ACTIVE_RUN_ROLES = ['builder', 'auditor', 'reviewer', 'ops'] as const;
export type ActiveRunRole = (typeof ACTIVE_RUN_ROLES)[number];
export const ACTIVE_RUN_RUNNERS = ['dsh-subagent', 'manual', 'external'] as const;
export type ActiveRunRunner = (typeof ACTIVE_RUN_RUNNERS)[number];
export const ACTIVE_RUN_STOP_REASONS = ['delivered', 'aborted', 'superseded', 'failed'] as const;
export type ActiveRunStopReason = (typeof ACTIVE_RUN_STOP_REASONS)[number];

export interface ActiveRunStartRecord {
  schemaVersion: 1;
  kind: 'start';
  runId: string;
  taskId: string;
  role: ActiveRunRole;
  runner: ActiveRunRunner;
  sessionRef: string;
  startedAt: string;
  expiresAt: string;
  pid: number | null;
  note?: string;
}

export interface ActiveRunStopRecord {
  schemaVersion: 1;
  kind: 'stop';
  runId: string;
  taskId: string;
  stoppedAt: string;
  reason: ActiveRunStopReason;
  note?: string;
}

export type ActiveRunRecord = ActiveRunStartRecord | ActiveRunStopRecord;

/** One currently active (not stopped, not expired) marker. */
export interface ActiveRunEntry {
  runId: string;
  taskId: string;
  role: ActiveRunRole;
  runner: ActiveRunRunner;
  sessionRef: string;
  startedAt: string;
  expiresAt: string;
  pid: number | null;
  note?: string;
}

export interface ActiveRunProjection {
  active: ActiveRunEntry[];
  expired: ActiveRunEntry[];
  stoppedRunIds: string[];
  invalid: number;
  observedAt: string | null;
}

export interface ActiveRunsOptions {
  env?: NodeJS.ProcessEnv;
  homeDir?: () => string;
}

export interface ReadActiveRunsOptions extends ActiveRunsOptions {
  observedAt?: string | null;
}

export interface ActiveRunStartInput extends ActiveRunsOptions {
  projectDir: string;
  taskId: string;
  role: string;
  runner: string;
  sessionRef: string;
  ttlMinutes?: number;
  pid?: number | null;
  note?: string;
  now?: string;
  force?: boolean;
}

export interface ActiveRunStopInput extends ActiveRunsOptions {
  projectDir: string;
  taskId: string;
  runId?: string;
  reason?: string;
  note?: string;
  now?: string;
}

export class ActiveRunsError extends Error {
  readonly code: string;
  readonly hint: string;
  readonly exitCode: number;

  constructor(code: string, message: string, options: { hint?: string; exitCode?: number } = {}) {
    super(message);
    this.name = 'ActiveRunsError';
    this.code = code;
    this.hint = options.hint ?? '';
    this.exitCode = options.exitCode ?? 2;
  }
}

const TASK_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isTimestamp(value: unknown): value is string {
  return isNonEmptyString(value) && !Number.isNaN(Date.parse(value));
}

export function isValidTimestamp(value: unknown): value is string {
  return isTimestamp(value);
}

function normalizeTimestamp(value: string): string {
  return new Date(Date.parse(value)).toISOString();
}

function parseStartRecord(value: Record<string, unknown>): ActiveRunStartRecord | null {
  if (value.schemaVersion !== ACTIVE_RUNS_SCHEMA_VERSION || value.kind !== 'start') return null;
  if (!isNonEmptyString(value.runId) || !isNonEmptyString(value.taskId)) return null;
  if (!isNonEmptyString(value.role) || !ACTIVE_RUN_ROLES.includes(value.role as ActiveRunRole)) return null;
  if (!isNonEmptyString(value.runner) || !ACTIVE_RUN_RUNNERS.includes(value.runner as ActiveRunRunner)) return null;
  if (!isNonEmptyString(value.sessionRef)) return null;
  if (!isTimestamp(value.startedAt) || !isTimestamp(value.expiresAt)) return null;
  const pid = value.pid === undefined || value.pid === null ? null : value.pid;
  if (pid !== null && (!Number.isInteger(pid) || (pid as number) < 1)) return null;
  if (value.note !== undefined && typeof value.note !== 'string') return null;
  return {
    schemaVersion: 1,
    kind: 'start',
    runId: value.runId,
    taskId: value.taskId,
    role: value.role as ActiveRunRole,
    runner: value.runner as ActiveRunRunner,
    sessionRef: value.sessionRef,
    startedAt: value.startedAt,
    expiresAt: value.expiresAt,
    pid: pid === null ? null : (pid as number),
    ...(value.note !== undefined ? { note: value.note } : {}),
  };
}

function parseStopRecord(value: Record<string, unknown>): ActiveRunStopRecord | null {
  if (value.schemaVersion !== ACTIVE_RUNS_SCHEMA_VERSION || value.kind !== 'stop') return null;
  if (!isNonEmptyString(value.runId) || !isNonEmptyString(value.taskId)) return null;
  if (!isTimestamp(value.stoppedAt)) return null;
  if (!isNonEmptyString(value.reason) || !ACTIVE_RUN_STOP_REASONS.includes(value.reason as ActiveRunStopReason)) return null;
  if (value.note !== undefined && typeof value.note !== 'string') return null;
  return {
    schemaVersion: 1,
    kind: 'stop',
    runId: value.runId,
    taskId: value.taskId,
    stoppedAt: value.stoppedAt,
    reason: value.reason as ActiveRunStopReason,
    ...(value.note !== undefined ? { note: value.note } : {}),
  };
}

function compareEntries(a: ActiveRunEntry, b: ActiveRunEntry): number {
  if (a.taskId !== b.taskId) return a.taskId < b.taskId ? -1 : 1;
  if (a.startedAt !== b.startedAt) return a.startedAt < b.startedAt ? -1 : 1;
  return a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0;
}

/**
 * Pure projection over an active-runs JSONL ledger. Without `observedAt` no wall
 * clock is consulted: entries stay active until a stop row appears. With an explicit
 * `observedAt`, entries with `expiresAt <= observedAt` are reported as expired and
 * removed from `active`.
 */
export function parseActiveRunsLedgerText(text: string, observedAt?: string | null): ActiveRunProjection {
  const active = new Map<string, ActiveRunEntry>();
  const stopped = new Set<string>();
  let invalid = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '') continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      invalid += 1;
      continue;
    }
    if (!isObject(parsed)) {
      invalid += 1;
      continue;
    }
    if (parsed.kind === 'start') {
      const record = parseStartRecord(parsed);
      if (record === null) { invalid += 1; continue; }
      if (active.has(record.runId)) continue;
      active.set(record.runId, {
        runId: record.runId,
        taskId: record.taskId,
        role: record.role,
        runner: record.runner,
        sessionRef: record.sessionRef,
        startedAt: record.startedAt,
        expiresAt: record.expiresAt,
        pid: record.pid,
        ...(record.note !== undefined ? { note: record.note } : {}),
      });
    } else if (parsed.kind === 'stop') {
      const record = parseStopRecord(parsed);
      if (record === null) { invalid += 1; continue; }
      stopped.add(record.runId);
      const existing = active.get(record.runId);
      if (existing !== undefined && existing.taskId === record.taskId) active.delete(record.runId);
    } else {
      invalid += 1;
    }
  }
  const observed = observedAt === undefined || observedAt === null || !isTimestamp(observedAt) ? null : observedAt;
  const entries = [...active.values()].sort(compareEntries);
  const expired: ActiveRunEntry[] = [];
  const activeEntries: ActiveRunEntry[] = [];
  if (observed !== null) {
    const observedMs = Date.parse(observed);
    for (const entry of entries) {
      if (Date.parse(entry.expiresAt) <= observedMs) expired.push(entry);
      else activeEntries.push(entry);
    }
  } else {
    activeEntries.push(...entries);
  }
  return { active: activeEntries, expired, stoppedRunIds: [...stopped].sort(), invalid, observedAt: observed };
}

function wrapHomeError(error: unknown): never {
  if (error instanceof FlowHomeError) {
    throw new ActiveRunsError('FLOW_HOME_INVALID', error.message, { hint: error.hint });
  }
  if (error instanceof AgentRunsInputError) {
    throw new ActiveRunsError('ACTIVE_RUNS_PATH_UNRESOLVED', error.message, { hint: error.hint });
  }
  throw error;
}

/**
 * `$FLOW_HOME/active-runs/<projectKey>.jsonl` where projectKey is the same stable
 * clone partition key the runner ledgers use (different worktrees of one clone
 * share it; unrelated projects never collide).
 */
export function activeRunsLedgerPath(projectDir: string, options: ActiveRunsOptions = {}): string {
  let projectKey: string;
  try {
    projectKey = runnerLedgerPaths(projectDir, options).projectKey;
  } catch (error) {
    wrapHomeError(error);
  }
  let flowHome: string;
  try {
    flowHome = resolveFlowHome({ ...(options.env !== undefined ? { env: options.env } : {}), ...(options.homeDir !== undefined ? { homeDir: options.homeDir } : {}) });
  } catch (error) {
    wrapHomeError(error);
  }
  return join(flowHome, ACTIVE_RUNS_DIRNAME, `${projectKey}.jsonl`);
}

function readLedgerText(ledgerPath: string): string {
  try {
    return readFileSync(ledgerPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return '';
    throw new ActiveRunsError(
      'ACTIVE_RUNS_UNREADABLE',
      `Cannot read the active-runs ledger (${String(code ?? 'read error')}).`,
      { hint: 'Check permissions on the FLOW_HOME active-runs directory and retry.' },
    );
  }
}

function withLedgerWrite<T>(ledgerPath: string, command: string, fn: () => T): T {
  try {
    return withLock(`${ledgerPath}.lock`, fn, { waitMs: 2_000, command });
  } catch (error) {
    if (error instanceof LockError) {
      throw new ActiveRunsError('ACTIVE_RUNS_LOCKED', error.message, { hint: error.hint, exitCode: 1 });
    }
    throw error;
  }
}

function assertTaskPackage(projectDir: string, taskId: string): void {
  const packagePath = join(projectDir, 'docs', 'engineering', 'tasks', `${taskId}.task.json`);
  let stat;
  try {
    stat = lstatSync(packagePath);
  } catch {
    throw new ActiveRunsError(
      'TASK_PACKAGE_MISSING',
      `Task package does not exist: docs/engineering/tasks/${taskId}.task.json`,
      { hint: 'Create the task package first; active runs never invent tasks.' },
    );
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new ActiveRunsError(
      'TASK_PACKAGE_MISSING',
      `Task package must be a regular, non-symlink file: docs/engineering/tasks/${taskId}.task.json`,
    );
  }
}

export function recordActiveRunStart(input: ActiveRunStartInput): {
  record: ActiveRunStartRecord;
  ledgerPath: string;
  supersededRunIds: string[];
} {
  if (!isObject(input)) throw new ActiveRunsError('INVALID_INPUT', 'start input must be an object.');
  const taskId = typeof input.taskId === 'string' ? input.taskId.trim() : '';
  if (!TASK_ID_PATTERN.test(taskId)) {
    throw new ActiveRunsError('INVALID_TASK_ID', `invalid task ID: ${String(input.taskId)} (allowed: [A-Za-z0-9_-]+).`);
  }
  const role = typeof input.role === 'string' ? input.role.trim() : '';
  if (!ACTIVE_RUN_ROLES.includes(role as ActiveRunRole)) {
    throw new ActiveRunsError('INVALID_ROLE', 'role must be one of builder, auditor, reviewer, ops.');
  }
  const runner = typeof input.runner === 'string' ? input.runner.trim() : '';
  if (!ACTIVE_RUN_RUNNERS.includes(runner as ActiveRunRunner)) {
    throw new ActiveRunsError('INVALID_RUNNER', 'runner must be one of dsh-subagent, manual, external.');
  }
  const sessionRef = typeof input.sessionRef === 'string' ? input.sessionRef.trim() : '';
  if (sessionRef === '') {
    throw new ActiveRunsError('MISSING_SESSION', '--session requires a non-empty session reference.');
  }
  const ttl = input.ttlMinutes === undefined ? DEFAULT_ACTIVE_TTL_MINUTES : input.ttlMinutes;
  if (!Number.isInteger(ttl) || ttl < 1 || ttl > MAX_ACTIVE_TTL_MINUTES) {
    throw new ActiveRunsError('INVALID_TTL', `ttlMinutes must be an integer between 1 and ${MAX_ACTIVE_TTL_MINUTES}.`);
  }
  if (input.pid !== undefined && input.pid !== null && (!Number.isInteger(input.pid) || input.pid < 1)) {
    throw new ActiveRunsError('INVALID_PID', '--pid must be a positive integer.');
  }
  if (input.now !== undefined && !isTimestamp(input.now)) {
    throw new ActiveRunsError('INVALID_NOW', '--now must be a valid ISO-8601 timestamp.');
  }
  if (input.note !== undefined && typeof input.note !== 'string') {
    throw new ActiveRunsError('INVALID_NOTE', '--note must be a string.');
  }
  const nowIso = normalizeTimestamp(input.now ?? new Date().toISOString());
  const expiresAt = new Date(Date.parse(nowIso) + ttl * 60_000).toISOString();
  const projectDir = input.projectDir;
  assertTaskPackage(projectDir, taskId);
  const ledgerPath = activeRunsLedgerPath(projectDir, input);

  return withLedgerWrite(ledgerPath, 'task active start', () => {
    const existing = readLedgerText(ledgerPath);
    const projection = parseActiveRunsLedgerText(existing, nowIso);
    const activeForTask = projection.active.filter((entry) => entry.taskId === taskId);
    if (activeForTask.length > 0 && input.force !== true) {
      throw new ActiveRunsError(
        'ACTIVE_RUN_EXISTS',
        `Task ${taskId} already has an active run marker (${activeForTask.map((entry) => entry.runId).join(', ')}).`,
        { hint: 'Use --force to supersede the existing marker, or stop it first.', exitCode: 1 },
      );
    }
    const records: ActiveRunRecord[] = [];
    const supersededRunIds: string[] = [];
    for (const entry of activeForTask) {
      records.push({
        schemaVersion: 1,
        kind: 'stop',
        runId: entry.runId,
        taskId: entry.taskId,
        stoppedAt: nowIso,
        reason: 'superseded',
      });
      supersededRunIds.push(entry.runId);
    }
    const runId = `active-${Date.parse(nowIso).toString(36)}-${randomBytes(4).toString('hex')}`;
    const record: ActiveRunStartRecord = {
      schemaVersion: 1,
      kind: 'start',
      runId,
      taskId,
      role: role as ActiveRunRole,
      runner: runner as ActiveRunRunner,
      sessionRef,
      startedAt: nowIso,
      expiresAt,
      pid: input.pid === undefined || input.pid === null ? null : input.pid,
      ...(typeof input.note === 'string' && input.note.trim() !== '' ? { note: input.note.trim() } : {}),
    };
    records.push(record);
    const prefix = existing === '' || existing.endsWith('\n') ? existing : `${existing}\n`;
    const nextText = prefix + records.map((entry) => JSON.stringify(entry)).join('\n') + '\n';
    writeFileAtomic(ledgerPath, nextText, { force: true });
    return { record, ledgerPath, supersededRunIds };
  });
}

export function recordActiveRunStop(input: ActiveRunStopInput): {
  records: ActiveRunStopRecord[];
  stopped: ActiveRunEntry[];
  ledgerPath: string;
} {
  if (!isObject(input)) throw new ActiveRunsError('INVALID_INPUT', 'stop input must be an object.');
  const taskId = typeof input.taskId === 'string' ? input.taskId.trim() : '';
  if (!TASK_ID_PATTERN.test(taskId)) {
    throw new ActiveRunsError('INVALID_TASK_ID', `invalid task ID: ${String(input.taskId)} (allowed: [A-Za-z0-9_-]+).`);
  }
  const reason = input.reason === undefined ? 'delivered' : input.reason;
  if (!ACTIVE_RUN_STOP_REASONS.includes(reason as ActiveRunStopReason)) {
    throw new ActiveRunsError('INVALID_REASON', 'reason must be one of delivered, aborted, superseded, failed.');
  }
  if (input.runId !== undefined && (typeof input.runId !== 'string' || input.runId.trim() === '')) {
    throw new ActiveRunsError('INVALID_RUN_ID', '--run-id requires a non-empty run id.');
  }
  if (input.now !== undefined && !isTimestamp(input.now)) {
    throw new ActiveRunsError('INVALID_NOW', '--now must be a valid ISO-8601 timestamp.');
  }
  const nowIso = normalizeTimestamp(input.now ?? new Date().toISOString());
  const ledgerPath = activeRunsLedgerPath(input.projectDir, input);
  return withLedgerWrite(ledgerPath, 'task active stop', () => {
    const existing = readLedgerText(ledgerPath);
    // An explicit stop may close any un-stopped marker, including one whose TTL has
    // already elapsed: TTL expiry only downgrades the progress projection, it does
    // not erase the operator's start row.
    const projection = parseActiveRunsLedgerText(existing);
    const runIdFilter = input.runId === undefined ? null : input.runId.trim();
    const targets = projection.active.filter(
      (entry) => entry.taskId === taskId && (runIdFilter === null || entry.runId === runIdFilter),
    );
    if (targets.length === 0) {
      throw new ActiveRunsError(
        'NO_ACTIVE_RUN',
        `No active run marker for task ${taskId}${runIdFilter === null ? '' : ` (runId ${runIdFilter})`}.`,
        { hint: 'List active runs with `flow task active list`; nothing was written.', exitCode: 1 },
      );
    }
    const records: ActiveRunStopRecord[] = targets.map((entry) => ({
      schemaVersion: 1,
      kind: 'stop',
      runId: entry.runId,
      taskId: entry.taskId,
      stoppedAt: nowIso,
      reason: reason as ActiveRunStopReason,
      ...(typeof input.note === 'string' && input.note.trim() !== '' ? { note: input.note.trim() } : {}),
    }));
    const prefix = existing === '' || existing.endsWith('\n') ? existing : `${existing}\n`;
    const nextText = prefix + records.map((entry) => JSON.stringify(entry)).join('\n') + '\n';
    writeFileAtomic(ledgerPath, nextText, { force: true });
    return { records, stopped: targets, ledgerPath };
  });
}

export function readActiveRuns(projectDir: string, options: ReadActiveRunsOptions = {}): {
  ledgerPath: string;
  exists: boolean;
  text: string;
  projection: ActiveRunProjection;
} {
  const ledgerPath = activeRunsLedgerPath(projectDir, options);
  let text = '';
  let exists = false;
  try {
    text = readFileSync(ledgerPath, 'utf8');
    exists = true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      throw new ActiveRunsError(
        'ACTIVE_RUNS_UNREADABLE',
        `Cannot read the active-runs ledger (${String(code ?? 'read error')}).`,
      );
    }
  }
  return { ledgerPath, exists, text, projection: parseActiveRunsLedgerText(text, options.observedAt ?? null) };
}
