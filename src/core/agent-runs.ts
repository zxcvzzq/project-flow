/**
 * Shared dispatch ledger for reporting, feedback and model selection.
 *
 * PF-EFF-04 — ledger location rule:
 * - git projects: both runner ledgers live outside the delivery worktree at
 *   `$FLOW_HOME/runner-ledger/projects/<clone-name>-<hash16>/docs/engineering/evidence/…`,
 *   keyed by the clone root (parent of the git common dir) so every worktree of one
 *   clone shares one ledger. The in-repo relative layout is mirrored under the
 *   partition root, so read-only legacy scanners can point at it as a project root.
 * - non-git scratch directories: no delivery worktree exists, so the legacy
 *   in-worktree paths remain the ledger location — but only when the git probe
 *   *confirms* "not a repository" AND no `.git` entry is visible anywhere in the
 *   logical or the realpath ancestor chain (a canonical refusal below a corrupt
 *   clone root is still a repository attempt, PF-EFF-04-FIX2 audit finding F-01,
 *   including via symlink aliases into that root, PF-EFF-04-FIX3 finding F-A1). Any probe failure
 *   (missing git, timeout, permission/safe.directory error, corrupt repository,
 *   unexpected exit) is an error, never a non-git fallback (PF-EFF-04-FIX F1).
 * Reads merge the legacy in-repo rows with the external rows; byte-identical
 * overlap (post-migration copies) collapses once, any other duplicate is kept
 * so conflicts surface downstream. A resolution or read failure is always
 * raised as an error — rows are never silently dropped.
 *
 * PF-RUN-FACTS-01 lifecycle / legacy compatibility:
 * - New rows stay schemaVersion 1 and add explicit fields: `project`, `projectKey`,
 *   `cwd`, `cwdId`, `sessionSource`, `sessionRef`, `queuedAt`, `startedAt`, `endedAt`
 *   and `phase` (`queued`/`started` before the end, `ended` after). `at` remains the
 *   closing timestamp and `durationMs` is the real endpoint difference
 *   `endedAt - startedAt`.
 * - Queued/started rows are written into the same ordinary ledger before the spawn
 *   and replaced in place when the attempt ends; a crash between writes leaves the
 *   open row so readers report partial instead of inventing completion/duration.
 * - Legacy v1 rows (no phase/lifecycle fields) keep the pre-existing projection
 *   byte-compatible (documented legacy compatibility); `resolveStartSemantics`
 *   names the honest start states queued/observed/inferred/unknown for readers.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { FlowHomeError, resolveFlowHome } from './home.ts';
import { LockError, withLock } from './lock.ts';
import type { FailureKind } from './models.ts';
import { readRunUsage } from './run-usage.ts';
import type { RunUsage } from './run-usage.ts';

export const AGENT_RUN_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'agent-runs.jsonl');

/** Legacy in-repo quota ledger path; also the location for non-git scratch dirs. */
export const QUOTA_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'quota.jsonl');

/** Subdirectory of $FLOW_HOME holding per-project runner ledgers (sibling of the job-ledger). */
export const RUNNER_LEDGER_DIRNAME = 'runner-ledger';

export class AgentRunsInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'AgentRunsInputError';
    this.hint = hint;
    this.path = path;
  }
}

/**
 * PF-RUN-FACTS-01 lifecycle fields (additive on schemaVersion 1; legacy v1 rows omit them):
 * - `project` / `projectKey`: explicit project label and clone-partition key.
 * - `cwd` / `cwdId`: working directory path and stable worktree identifier.
 * - `sessionSource` / `sessionRef`: where the attempt's session identity came from
 *   (`ordinary-runner` for a fresh runner process, or `env:FLOW_SESSION_ID`).
 * - `queuedAt` / `startedAt` / `endedAt`: explicit lifecycle timestamps. For new rows
 *   `durationMs` is the real endpoint difference `endedAt - startedAt`; `at` stays the
 *   closing timestamp for compatibility with old readers.
 */
export type RunAttemptPhase = 'queued' | 'started' | 'ended';
export type RunStartSemantics = 'queued' | 'observed' | 'inferred' | 'unknown';

export interface AgentRunLifecycleFields {
  phase?: 'ended';
  project?: string;
  projectKey?: string;
  cwd?: string;
  cwdId?: string;
  sessionSource?: string;
  sessionRef?: string | null;
  queuedAt?: string;
  startedAt?: string;
  endedAt?: string;
}

/** One ledger row per agent dispatch: who (role/model/executor) did what on which task. */
export interface AgentRunEntry extends AgentRunLifecycleFields {
  schemaVersion: 1;
  at: string;
  runId: string;
  taskId: string;
  role: string;
  reviewer?: string;
  profile: string;
  model: string;
  /** Exact configured identity, present on new runs. `model` is the local alias. */
  modelName?: string;
  agent?: string;
  effort?: string;
  executor: string;
  attempt: number;
  exitCode: number;
  failure: FailureKind | 'none';
  signal: string;
  durationMs?: number;
  receiptPath: string;
  delivered?: boolean;
  ok?: boolean;
  deliveryFailure?: string;
  /** Additive captured facts only; older rows without usage remain unchanged. */
  usage?: RunUsage;
}

/**
 * One in-flight attempt row (queued or started) written before the executor spawns.
 * Keeping the open row in the ordinary ledger is what makes an interrupted attempt
 * visible as partial after a crash: there is no end event to invent a completion
 * or a duration from.
 */
export interface OpenAttemptEntry {
  schemaVersion: 1;
  phase: 'queued' | 'started';
  at: string;
  project?: string;
  projectKey?: string;
  queuedAt: string;
  startedAt?: string;
  cwd?: string;
  cwdId?: string;
  sessionSource?: string;
  sessionRef?: string | null;
  runId: string;
  taskId: string;
  role: string;
  reviewer?: string;
  profile: string;
  model: string;
  modelName?: string;
  agent?: string;
  effort?: string;
  executor: string;
  attempt: number;
  receiptPath: string;
}

export interface AgentRunParseResult {
  records: AgentRunEntry[];
  invalid: number;
  /** Valid queued/started rows (old rows never carry a phase). */
  openAttempts: OpenAttemptEntry[];
}

export interface ReadAgentRunRecordsResult {
  /** The ledger file the records primarily came from (external when it exists). */
  path: string;
  exists: boolean;
  records: PublicAgentRunEntry[];
  invalid: number;
  /** Valid queued/started rows not yet ended (always reported; strict readers ignore them). */
  openAttempts: OpenAttemptEntry[];
  /** Legacy in-repo agent-runs.jsonl (absolute). */
  legacyPath: string;
  /** External per-project agent-runs.jsonl (absolute; equals legacyPath for non-git dirs). */
  externalPath: string;
  legacyExists: boolean;
  externalExists: boolean;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isFailureKind(value: unknown): value is AgentRunEntry['failure'] {
  return value === 'quota' || value === 'auth' || value === 'other' || value === 'none';
}

function isOptionalNonEmptyString(value: unknown): value is string | undefined {
  return value === undefined || isNonEmptyString(value);
}

function isOptionalSessionRef(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || isNonEmptyString(value);
}

interface ProjectedLifecycleFields {
  phase?: 'ended';
  project?: string;
  projectKey?: string;
  cwd?: string;
  cwdId?: string;
  sessionSource?: string;
  sessionRef?: string | null;
  queuedAt?: string;
  startedAt?: string;
  endedAt?: string;
}

/**
 * Validate additive lifecycle fields. Returns null when a present field has the wrong type.
 * A row is a lifecycle ("ended") row when it declares `phase: "ended"` or carries explicit
 * lifecycle timestamps; rows with none keep the legacy v1 projection byte-compatible.
 */
function projectLifecycleFields(value: Record<string, unknown>): ProjectedLifecycleFields | null {
  const rawPhase = value.phase;
  if (rawPhase !== undefined && rawPhase !== 'ended') return null;
  const hasLifecycleTimes =
    value.queuedAt !== undefined || value.startedAt !== undefined || value.endedAt !== undefined;
  const lifecycle = rawPhase === 'ended' || hasLifecycleTimes;

  if (!isOptionalNonEmptyString(value.project)) return null;
  if (!isOptionalNonEmptyString(value.projectKey)) return null;
  if (!isOptionalNonEmptyString(value.cwd)) return null;
  if (!isOptionalNonEmptyString(value.cwdId)) return null;
  if (!isOptionalNonEmptyString(value.sessionSource)) return null;
  if (!isOptionalSessionRef(value.sessionRef)) return null;
  if (!isOptionalNonEmptyString(value.queuedAt)) return null;
  if (!isOptionalNonEmptyString(value.startedAt)) return null;
  if (!isOptionalNonEmptyString(value.endedAt)) return null;

  if (!lifecycle) {
    // Legacy v1 row: additive lifecycle fields are absent; keep the exact old shape.
    return typeof value.sessionRef === 'string' ? { sessionRef: value.sessionRef } : {};
  }
  if (!isNonEmptyString(value.endedAt)) return null;
  return {
    phase: 'ended',
    ...(typeof value.project === 'string' ? { project: value.project } : {}),
    ...(typeof value.projectKey === 'string' ? { projectKey: value.projectKey } : {}),
    ...(typeof value.cwd === 'string' ? { cwd: value.cwd } : {}),
    ...(typeof value.cwdId === 'string' ? { cwdId: value.cwdId } : {}),
    ...(typeof value.sessionSource === 'string' ? { sessionSource: value.sessionSource } : {}),
    ...(value.sessionRef !== undefined ? { sessionRef: value.sessionRef as string | null } : {}),
    ...(typeof value.queuedAt === 'string' ? { queuedAt: value.queuedAt } : {}),
    ...(typeof value.startedAt === 'string' ? { startedAt: value.startedAt } : {}),
    endedAt: value.endedAt as string,
  };
}

/** Validate one ended/legacy record and project it onto AgentRunEntry; null when invalid. */
function projectAgentRunEntry(
  value: Record<string, unknown>,
  includeModelIdentity: boolean,
): AgentRunEntry | null {
  if (value.schemaVersion !== 1) return null;

  const { at, runId, taskId, role, profile, model, executor, receiptPath } = value;
  if (
    !isNonEmptyString(at) ||
    !isNonEmptyString(runId) ||
    !isNonEmptyString(taskId) ||
    !isNonEmptyString(role) ||
    !isNonEmptyString(profile) ||
    !isNonEmptyString(model) ||
    !isNonEmptyString(executor) ||
    !isNonEmptyString(receiptPath)
  ) {
    return null;
  }

  const reviewer = value.reviewer;
  if (reviewer !== undefined && !isNonEmptyString(reviewer)) return null;

  const attempt = value.attempt;
  if (typeof attempt !== 'number' || !Number.isInteger(attempt) || attempt < 1) return null;

  const exitCode = value.exitCode;
  if (typeof exitCode !== 'number' || !Number.isInteger(exitCode)) return null;

  const failure = value.failure;
  if (!isFailureKind(failure)) return null;

  const signal = value.signal;
  if (typeof signal !== 'string') return null;

  const durationMs = value.durationMs;
  if (durationMs !== undefined && (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0)) return null;

  const lifecycle = projectLifecycleFields(value);
  if (lifecycle === null || (lifecycle.phase === 'ended' && durationMs === undefined)) return null;

  const { agent, modelName, effort } = value;
  if (includeModelIdentity) {
    if (modelName !== undefined && !isNonEmptyString(modelName)) return null;
    if (effort !== undefined && (!isNonEmptyString(effort) || modelName === undefined)) return null;
    if (agent !== undefined && (!isNonEmptyString(agent) || modelName === undefined)) return null;
    if (modelName !== undefined && !Number.isFinite(Date.parse(at))) return null;
  }

  const usage = readRunUsage(value.usage);
  const projected: AgentRunEntry = {
    schemaVersion: 1,
    at,
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    model,
    ...(includeModelIdentity && typeof modelName === 'string' ? { modelName } : {}),
    ...(includeModelIdentity && typeof agent === 'string' ? { agent } : {}),
    ...(includeModelIdentity && typeof effort === 'string' ? { effort } : {}),
    executor,
    attempt,
    exitCode,
    failure,
    signal,
    ...(durationMs !== undefined ? { durationMs } : {}),
    receiptPath,
    ...(typeof value.delivered === 'boolean' ? { delivered: value.delivered } : {}),
    ...(typeof value.ok === 'boolean' ? { ok: value.ok } : {}),
    ...(isNonEmptyString(value.deliveryFailure) ? { deliveryFailure: value.deliveryFailure } : {}),
    ...(usage !== undefined ? { usage } : {}),
    ...lifecycle,
  };
  return projected;
}

/** Validate one queued/started row; null when invalid. */
function projectOpenAttemptEntry(value: Record<string, unknown>): OpenAttemptEntry | null {
  if (value.schemaVersion !== 1) return null;
  const phase = value.phase;
  if (phase !== 'queued' && phase !== 'started') return null;
  const { at, queuedAt, startedAt, runId, taskId, role, profile, model, executor, receiptPath } = value;
  if (
    !isNonEmptyString(at) ||
    !isNonEmptyString(queuedAt) ||
    !isNonEmptyString(runId) ||
    !isNonEmptyString(taskId) ||
    !isNonEmptyString(role) ||
    !isNonEmptyString(profile) ||
    !isNonEmptyString(model) ||
    !isNonEmptyString(executor) ||
    !isNonEmptyString(receiptPath)
  ) {
    return null;
  }
  if (phase === 'queued' && startedAt !== undefined) return null;
  if (phase === 'started' && !isNonEmptyString(startedAt)) return null;
  const reviewer = value.reviewer;
  if (reviewer !== undefined && !isNonEmptyString(reviewer)) return null;
  const attempt = value.attempt;
  if (typeof attempt !== 'number' || !Number.isInteger(attempt) || attempt < 1) return null;
  if (!isOptionalNonEmptyString(value.project)) return null;
  if (!isOptionalNonEmptyString(value.projectKey)) return null;
  if (!isOptionalNonEmptyString(value.cwd)) return null;
  if (!isOptionalNonEmptyString(value.cwdId)) return null;
  if (!isOptionalNonEmptyString(value.sessionSource)) return null;
  if (!isOptionalSessionRef(value.sessionRef)) return null;
  if (!isOptionalNonEmptyString(value.modelName)) return null;
  if (!isOptionalNonEmptyString(value.agent)) return null;
  if (!isOptionalNonEmptyString(value.effort)) return null;

  return {
    schemaVersion: 1,
    phase,
    at,
    ...(typeof value.project === 'string' ? { project: value.project } : {}),
    ...(typeof value.projectKey === 'string' ? { projectKey: value.projectKey } : {}),
    queuedAt,
    ...(typeof startedAt === 'string' ? { startedAt } : {}),
    ...(typeof value.cwd === 'string' ? { cwd: value.cwd } : {}),
    ...(typeof value.cwdId === 'string' ? { cwdId: value.cwdId } : {}),
    ...(typeof value.sessionSource === 'string' ? { sessionSource: value.sessionSource } : {}),
    ...(value.sessionRef !== undefined ? { sessionRef: value.sessionRef as string | null } : {}),
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    model,
    ...(typeof value.modelName === 'string' ? { modelName: value.modelName } : {}),
    ...(typeof value.agent === 'string' ? { agent: value.agent } : {}),
    ...(typeof value.effort === 'string' ? { effort: value.effort } : {}),
    executor,
    attempt,
    receiptPath,
  };
}

/** Parse ledger text: skip blank lines without counting them; only count bad lines. */
export interface AgentRunSourceLine {
  path: string;
  line: number;
}

type ConflictField = 'sessionRef' | 'startedAt';

/** Additive read-only metadata. Records still contains ledger rows, not attempts. */
export type PublicAgentRunEntry = AgentRunEntry & {
  source?: AgentRunSourceLine;
  conflict?: { fields: ConflictField[]; sources: AgentRunSourceLine[] };
};

type PublicLedgerRows = {
  path: string;
  sources: WeakMap<AgentRunEntry | OpenAttemptEntry, AgentRunSourceLine>;
};

/**
 * The JSON preserves raw-shaped ledger rows, not a projected attempt. Only rows
 * with contradictory explicit life-cycle facts get source/conflict metadata;
 * the projected attempt and aggregate verdicts remain in project-status.
 */
function addPublicConflictLocators(
  rows: AgentRunEntry[],
  sources: WeakMap<AgentRunEntry | OpenAttemptEntry, AgentRunSourceLine>,
): PublicAgentRunEntry[] {
  const byAttempt = new Map<string, AgentRunEntry[]>();
  const keyOf = (row: AgentRunEntry): string => JSON.stringify([row.taskId, row.runId, row.attempt]);
  for (const row of rows) {
    const key = keyOf(row);
    const group = byAttempt.get(key);
    if (group === undefined) byAttempt.set(key, [row]);
    else group.push(row);
  }
  const annotations = new WeakMap<AgentRunEntry, NonNullable<PublicAgentRunEntry['conflict']>>();
  for (const group of byAttempt.values()) {
    if (group.length < 2) continue;
    const fields: ConflictField[] = [];
    const affected = new Set<AgentRunEntry>();
    for (const field of ['sessionRef', 'startedAt'] as const) {
      const explicit = group.filter((row) => typeof row[field] === 'string');
      const values = new Set(explicit.map((row) => {
        const value = row[field] as string;
        const millis = field === 'startedAt' ? Date.parse(value) : Number.NaN;
        return Number.isFinite(millis) ? millis : value;
      }));
      if (values.size < 2) continue;
      fields.push(field);
      for (const row of explicit) affected.add(row);
    }
    if (affected.size < 2) continue;
    const conflictSources = [...affected].flatMap((row) => {
      const source = sources.get(row);
      return source === undefined ? [] : [source];
    }).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line));
    if (conflictSources.length !== affected.size) continue;
    for (const row of affected) annotations.set(row, { fields, sources: conflictSources });
  }
  return rows.map((row) => {
    const conflict = annotations.get(row);
    const source = sources.get(row);
    return conflict === undefined || source === undefined ? row : { ...row, source, conflict };
  });
}

function parseAgentRunEntries(
  text: string,
  includeModelIdentity: boolean,
  identities?: WeakMap<AgentRunEntry | OpenAttemptEntry, string>,
  publicLedger?: PublicLedgerRows,
): AgentRunParseResult {
  const rememberIdentity = (row: AgentRunEntry | OpenAttemptEntry, input: Record<string, unknown>, line: number): void => {
    if (identities !== undefined) {
      identities.set(row, JSON.stringify(Object.fromEntries(Object.keys(input).sort().map((key) => [key, input[key]]))));
    }
    publicLedger?.sources.set(row, { path: publicLedger.path, line });
  };
  const records: AgentRunEntry[] = [];
  const openAttempts: OpenAttemptEntry[] = [];
  let invalid = 0;
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (line.trim() === '') continue;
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
    if (parsed.schemaVersion === 1 && (parsed.phase === 'queued' || parsed.phase === 'started')) {
      const open = projectOpenAttemptEntry(parsed);
      if (open === null) invalid += 1;
      else {
        openAttempts.push(open);
        rememberIdentity(open, parsed, index + 1);
      }
      continue;
    }
    const projected = projectAgentRunEntry(parsed, includeModelIdentity);
    if (projected === null) {
      invalid += 1;
      continue;
    }
    records.push(projected);
    rememberIdentity(projected, parsed, index + 1);
  }
  return { records, invalid, openAttempts };
}

/**
 * Parse ledger text with the same rules as `readAgentRunRecords` (blank lines skipped, bad lines counted).
 * Entry point for readers that already hold the text (project-status projection); no fs access.
 */
export function parseAgentRunLedgerText(text: string, includeModelIdentity = true): AgentRunParseResult {
  return parseAgentRunEntries(text, includeModelIdentity);
}

export interface RunnerLedgerOptions {
  /** Injected environment (FLOW_HOME is read from it), defaults to process.env; for tests. */
  env?: NodeJS.ProcessEnv;
  /** Injected home-directory function, defaults to os.homedir; for tests. */
  homeDir?: () => string;
}

export interface RunnerLedgerPaths {
  /** Absolute path where agent-runs.jsonl rows live for this project's location rule. */
  agentRuns: string;
  /** Absolute path where quota.jsonl rows live for this project's location rule. */
  quota: string;
  /** Root of the external per-project partition; equals the project dir when inWorktree. */
  root: string;
  /** True only when the git probe confirmed the project is outside every repository
   * (canonical negation plus no visible `.git` entry in the whole ancestor chain). */
  inWorktree: boolean;
  /** Stable clone/project partition key (the slug used under runner-ledger/projects). */
  projectKey: string;
}

type GitProbeOutcome =
  | { kind: 'root'; commonDir: string }
  /** Git's confirmed negation; `reason` keeps the canonical fatal for the error contract. */
  | { kind: 'not-repository'; reason: string }
  | { kind: 'failure'; reason: string };

/**
 * Git's canonical fatal for "no repository in this directory or any ancestor".
 * Other exit-128 messages (e.g. `not a git repository: <path>` from an unresolvable
 * .git file, `invalid gitfile format`, `detected dubious ownership`) mean a
 * repository attempt exists whose identity could NOT be established — audit F1:
 * those must fail closed, never be mistaken for a genuine non-git scratch dir.
 * Even this canonical answer only confirms "outside every repository" after the
 * ancestor `.git` visibility check below (audit F-01, PF-EFF-04-FIX2).
 */
const NOT_A_REPOSITORY_MESSAGE = /not a git repository \(or any of the parent directories\)/;

/** One read-only git probe (`--no-optional-locks`), classified instead of swallowed. */
function probeGitCommonDir(projectDir: string, args: string[]): GitProbeOutcome {
  try {
    const out = execFileSync('git', ['--no-optional-locks', ...args], {
      cwd: projectDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5_000,
      // LC_ALL=C pins the fatal messages this classifier reads, so a localized
      // git cannot silently turn a probe failure into the non-git fallback.
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
    }).trim();
    if (out === '') return { kind: 'failure', reason: 'git exited 0 without printing a common directory.' };
    return { kind: 'root', commonDir: out };
  } catch (error) {
    const failure = error as NodeJS.ErrnoException & { status?: number | null; signal?: string | null; stderr?: string };
    if (failure.code === 'ENOENT') {
      return { kind: 'failure', reason: 'git is not on PATH (spawn ENOENT).' };
    }
    if (failure.code === 'ETIMEDOUT') {
      return { kind: 'failure', reason: 'the git probe timed out after 5000ms.' };
    }
    if (failure.code === 'EACCES' || failure.code === 'EPERM') {
      return { kind: 'failure', reason: `git could not be executed (${failure.code}).` };
    }
    const stderr = (failure.stderr ?? '').trim();
    const firstLine = stderr.split('\n')[0] ?? '';
    if (typeof failure.status === 'number' && failure.status === 128 && NOT_A_REPOSITORY_MESSAGE.test(stderr)) {
      // Keep the canonical fatal: the corrupt-ancestor error must carry the underlying
      // git message verbatim (PF-EFF-04-FIX2 C2 message contract).
      return { kind: 'not-repository', reason: firstLine };
    }
    if (typeof failure.status === 'number') {
      return { kind: 'failure', reason: `git exited ${failure.status}${firstLine === '' ? '' : `: ${firstLine}`}.` };
    }
    if (failure.signal !== undefined && failure.signal !== null) {
      return { kind: 'failure', reason: `git was killed by ${failure.signal}.` };
    }
    return { kind: 'failure', reason: failure.message ?? String(error) };
  }
}

/**
 * The nearest directory in the chain from `startDir` up to the filesystem root that
 * carries a visible `.git` entry (file, directory or symlink — a status that cannot
 * be read counts as visible), or null when no ancestor resembles a repository attempt.
 * Git already answered "no repository anywhere" after walking the *physical* chain, so
 * a visible entry on either chain means a corrupt or unreadable repository attempt —
 * never a genuine scratch dir (empty .git, .git stripped of read permission, …). The
 * walk must cover ancestors, not just the start directory: a command run from a
 * package/workspace subdirectory of a corrupt clone root gets the same canonical
 * refusal while the broken `.git` sits one level up (PF-EFF-04-FIX2, audit finding
 * F-01). The caller runs this walk on both the logical and the realpath chain because
 * a symlink alias can hide the physical ancestor from the logical walk (F-A1).
 */
function findVisibleGitEntry(startDir: string): string | null {
  let current = startDir;
  for (;;) {
    try {
      lstatSync(join(current, '.git'));
      return current;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') return current; // unreadable → visible
    }
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/**
 * Realpath of the clone root (the git common dir's parent) shared by all worktrees
 * of one clone. '' only when git confirms the directory is outside every repository
 * and no `.git` entry is visible anywhere in the ancestor chain — checked on both the
 * logical chain and its realpath expansion, since a symlink alias into a corrupt clone
 * root hides that root from the logical walk (PF-EFF-04-FIX3, audit finding F-A1);
 * when repository identity cannot be established (missing git, timeout, permission or
 * safe.directory error, corrupt repository, unexpected exit, or a canonical refusal
 * while a corrupt `.git` is visible in either chain) this throws AgentRunsInputError
 * so the command fails closed instead of writing runner ledgers back into a
 * possibly-git worktree (PF-EFF-04-FIX audit finding F1, extended to ancestors by
 * PF-EFF-04-FIX2 F-01, extended to path aliases by PF-EFF-04-FIX3 F-A1).
 * Read-only probe (`--no-optional-locks`), never writes.
 */
function gitProjectRoot(projectDir: string): string {
  let outcome = probeGitCommonDir(projectDir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (outcome.kind === 'failure') {
    // Git predating --path-format answers through the relative form; its answer wins.
    // Two failures stay a failure (the combined reason keeps both probes visible).
    const relative = probeGitCommonDir(projectDir, ['rev-parse', '--git-common-dir']);
    if (relative.kind === 'root') {
      outcome = { kind: 'root', commonDir: resolve(projectDir, relative.commonDir) };
    } else if (relative.kind === 'not-repository') {
      outcome = relative;
    } else {
      outcome = { kind: 'failure', reason: `${outcome.reason}; fallback probe: ${relative.reason}` };
    }
  }

  if (outcome.kind === 'not-repository') {
    // git resolves the physical path of its cwd before walking, so `projectDir` may be a
    // logical alias (a symlink whose target is under the corrupt root) whose own ancestor
    // chain never visits that root — walking the logical chain alone misses the visible
    // .git and fails open (PF-EFF-04-FIX2-AUD finding F-A1). Walk the canonical chain as
    // well; the logical path stays the subject of the message and of the error path.
    let physical = projectDir;
    try {
      physical = realpathSync(projectDir);
    } catch {
      // unresolvable start: the logical chain alone is as far as the guard can see.
    }
    const corruptRoot =
      findVisibleGitEntry(projectDir) ?? (physical === projectDir ? null : findVisibleGitEntry(physical));
    if (corruptRoot !== null) {
      throw new AgentRunsInputError(
        `git reports "${projectDir}" as not a repository, but a .git entry is visible `
          + `${corruptRoot === projectDir ? 'there' : `at ancestor "${corruptRoot}"`}: `
          + `the repository is corrupt or unreadable, so its identity could not be established (git: ${outcome.reason}).`,
        'Fix repository access (permissions, `git config --global --add safe.directory <path>`, or restore the .git entry), '
          + 'then retry; project-flow refuses to write runner ledgers into the worktree while the git state is ambiguous.',
        projectDir,
      );
    }
    return '';
  }
  if (outcome.kind === 'failure') {
    throw new AgentRunsInputError(
      `The git probe failed for ${projectDir}: ${outcome.reason}`,
      'Install or repair git, then retry; project-flow fails closed instead of treating a git project as a '
        + 'non-git scratch directory, which would write the runner ledgers back into the delivery worktree.',
      projectDir,
    );
  }
  const toplevel = dirname(outcome.commonDir);
  try {
    return realpathSync(toplevel);
  } catch {
    return toplevel;
  }
}

/** `<sanitized-clone-name>-<sha256(clone root) first 16 hex>`: human-readable and stable. */
function ledgerSlug(toplevel: string): string {
  const key = createHash('sha256').update(`runner-ledger\0${toplevel}`, 'utf8').digest('hex').slice(0, 16);
  const name = basename(toplevel)
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 40);
  return name === '' ? key : `${name}-${key}`;
}

/**
 * Resolve where this project's runner ledgers live (see the module header rule).
 * Throws AgentRunsInputError when the git probe cannot establish repository
 * identity (missing git, timeout, permission, corrupt repository, unexpected
 * exit) or when a git project has an unusable FLOW_HOME; the command layer maps
 * either to exit 2 — it never falls back to the worktree and never drops rows
 * silently.
 */
/** Resolve a path to its real path when possible, otherwise a resolved absolute path. */
function canonicalPath(path: string): string {
  const absolute = resolve(path);
  try {
    return realpathSync(absolute);
  } catch {
    return absolute;
  }
}

export function runnerLedgerPaths(projectDir: string, options: RunnerLedgerOptions = {}): RunnerLedgerPaths {
  const legacyAgentRuns = join(projectDir, AGENT_RUN_LOG_RELATIVE);
  const legacyQuota = join(projectDir, QUOTA_LOG_RELATIVE);
  const toplevel = gitProjectRoot(projectDir);
  if (toplevel === '') {
    const projectKey = ledgerSlug(canonicalPath(projectDir));
    return { agentRuns: legacyAgentRuns, quota: legacyQuota, root: projectDir, inWorktree: true, projectKey };
  }
  let flowHome: string;
  try {
    flowHome = resolveFlowHome({
      ...(options.env !== undefined ? { env: options.env } : {}),
      ...(options.homeDir !== undefined ? { homeDir: options.homeDir } : {}),
    });
  } catch (error) {
    if (error instanceof FlowHomeError) throw new AgentRunsInputError(error.message, error.hint);
    throw error;
  }
  const projectKey = ledgerSlug(toplevel);
  const root = join(flowHome, RUNNER_LEDGER_DIRNAME, 'projects', projectKey);
  return {
    agentRuns: join(root, AGENT_RUN_LOG_RELATIVE),
    quota: join(root, QUOTA_LOG_RELATIVE),
    root,
    inWorktree: false,
    projectKey,
  };
}

/**
 * Stable identifier for one working directory/worktree (logical identity is the
 * resolved real path, so two worktrees of one clone get different ids and every
 * repeat run in the same tree keeps the same id).
 */
export function workingDirectoryId(dir: string): string {
  const canonical = canonicalPath(dir);
  const key = createHash('sha256').update(`work-dir\0${canonical}`, 'utf8').digest('hex').slice(0, 16);
  const name = basename(canonical)
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 40);
  return name === '' ? `wd-${key}` : `${name}-${key}`;
}

export interface StartSemanticsInput {
  startedAt?: string;
  queuedAt?: string;
  endedAt?: string;
  durationMs?: number;
}

export interface StartSemanticsResult {
  semantics: RunStartSemantics;
  /** Present only for `inferred`: endedAt - durationMs. */
  inferredStartedAt?: string;
}

/**
 * Honest start semantics for an attempt:
 * - observed: explicit startedAt written by the runner before the spawn;
 * - inferred: no explicit start, but endedAt + durationMs allow endedAt - durationMs;
 * - queued: only a queue timestamp exists (attempt was waiting, not started);
 * - unknown: nothing proves a start.
 */
export function resolveStartSemantics(input: StartSemanticsInput): StartSemanticsResult {
  if (typeof input.startedAt === 'string' && isNonEmptyString(input.startedAt) && Number.isFinite(Date.parse(input.startedAt))) {
    return { semantics: 'observed' };
  }
  if (
    typeof input.endedAt === 'string' &&
    Number.isFinite(Date.parse(input.endedAt)) &&
    typeof input.durationMs === 'number' &&
    Number.isFinite(input.durationMs) &&
    input.durationMs >= 0
  ) {
    const inferred = new Date(Date.parse(input.endedAt) - input.durationMs);
    if (Number.isFinite(inferred.getTime())) {
      return { semantics: 'inferred', inferredStartedAt: inferred.toISOString() };
    }
  }
  if (typeof input.queuedAt === 'string' && isNonEmptyString(input.queuedAt)) {
    return { semantics: 'queued' };
  }
  return { semantics: 'unknown' };
}

export interface AttemptRowWriteResult {
  ok: boolean;
  error?: string;
  path: string;
}

/**
 * Write/update the single lifecycle row for one attempt in the ordinary ledger.
 * An open row (queued/started) is replaced in place (under the same `<file>.lock`
 * the append path uses) when the attempt progresses or ends, so a completed
 * attempt still occupies exactly one ledger line. If the process dies before the
 * final write, the queued/started line stays behind for the read model to report
 * as partial; nothing guesses a completion or a duration.
 */
export function writeAttemptLifecycleRow(
  filePath: string,
  row: OpenAttemptEntry | AgentRunEntry,
  command: string,
): AttemptRowWriteResult {
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    withLock(
      `${filePath}.lock`,
      () => {
        let text = '';
        try {
          text = readFileSync(filePath, 'utf8');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        const lines = text === '' ? [] : text.replace(/\r?\n$/, '').split(/\r?\n/);
        let replaced = false;
        for (let index = 0; index < lines.length; index += 1) {
          const line = lines[index] as string;
          if (line.trim() === '') continue;
          let parsed: unknown;
          try {
            parsed = JSON.parse(line);
          } catch {
            continue;
          }
          if (!isObject(parsed)) continue;
          if (parsed.phase !== 'queued' && parsed.phase !== 'started') continue;
          if (parsed.taskId === row.taskId && parsed.runId === row.runId && parsed.attempt === row.attempt) {
            lines[index] = JSON.stringify(row);
            replaced = true;
            break;
          }
        }
        if (!replaced) lines.push(JSON.stringify(row));
        const nextText = `${lines.join('\n')}\n`;
        const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
        writeFileSync(tempPath, nextText, 'utf8');
        try {
          renameSync(tempPath, filePath);
        } catch (error) {
          try {
            unlinkSync(tempPath);
          } catch {
            // best effort cleanup; the original ledger is still intact
          }
          throw error;
        }
      },
      { waitMs: 2_000, command },
    );
    return { ok: true, path: filePath };
  } catch (error) {
    if (error instanceof LockError) return { ok: false, error: error.message, path: filePath };
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message, path: filePath };
  }
}

/**
 * Append one JSON line under `<file>.lock`: concurrent writers (two worktrees of
 * one clone share a ledger) serialize instead of losing or duplicating rows.
 * Failures throw (LockError mapped to AgentRunsInputError) — callers report them;
 * no row is ever dropped silently.
 */
export function appendLedgerLine(filePath: string, line: string, command: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  try {
    withLock(
      `${filePath}.lock`,
      () => {
        appendFileSync(filePath, `${line}\n`, 'utf8');
      },
      { waitMs: 2_000, command },
    );
  } catch (error) {
    if (error instanceof LockError) throw new AgentRunsInputError(error.message, error.hint, error.path);
    throw error;
  }
}

/** Read one ledger file; ENOENT means "missing", any other failure throws. */
function readLedgerText(path: string, label: string): { exists: boolean; text: string } {
  try {
    return { exists: true, text: readFileSync(path, 'utf8') };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return { exists: false, text: '' };
    throw new AgentRunsInputError(
      `Cannot read the ${label}dispatch ledger${code === undefined ? '' : ` (${code})`}.`,
      'Make sure the ledger is readable, then retry.',
      path,
    );
  }
}

function agentRunsPath(projectDir: string): string {
  return join(projectDir, AGENT_RUN_LOG_RELATIVE);
}

/**
 * Read the dispatch ledger: legacy in-repo rows plus external per-project rows.
 * Cross-source dedup removes only byte-identical overlap rows (a ledger that was
 * copied out of the worktree); same-key rows with different content are both kept
 * so downstream readers surface the conflict (ambiguous) instead of silently
 * picking one. Return an empty result when both sources are missing; throw
 * AgentRunsInputError on read or FLOW_HOME-resolution failure so no row is
 * silently lost.
 */
export function readAgentRunRecords(
  projectDir: string,
  includeModelIdentity = false,
  options: RunnerLedgerOptions = {},
): ReadAgentRunRecordsResult {
  const legacyPath = agentRunsPath(projectDir);
  const externalPath = runnerLedgerPaths(projectDir, options).agentRuns;
  const distinct = externalPath !== legacyPath;

  const legacy = readLedgerText(legacyPath, 'legacy ');
  const external = distinct ? readLedgerText(externalPath, 'external ') : null;

  const identities = includeModelIdentity ? undefined : new WeakMap<AgentRunEntry | OpenAttemptEntry, string>();
  const sources = includeModelIdentity ? undefined : new WeakMap<AgentRunEntry | OpenAttemptEntry, AgentRunSourceLine>();
  const legacyParsed = parseAgentRunEntries(legacy.text, includeModelIdentity, identities,
    sources === undefined ? undefined : { path: legacyPath, sources });
  const externalParsed = external === null ? null : parseAgentRunEntries(external.text, includeModelIdentity, identities,
    sources === undefined ? undefined : { path: externalPath, sources });

  // Public rows use normalized raw identity before removing model details. Strict
  // readers retain their previous canonical projected cross-source matching.
  const identityOf = (record: AgentRunEntry | OpenAttemptEntry): string => identities?.get(record) ?? JSON.stringify(record);
  const externalIdentity = new Set((externalParsed?.records ?? []).map(identityOf));
  const records: AgentRunEntry[] = legacyParsed.records.filter(
    (record) => !externalIdentity.has(identityOf(record)),
  );
  if (externalParsed !== null) records.push(...externalParsed.records);

  const externalOpen = externalParsed?.openAttempts ?? [];
  const externalOpenIdentity = new Set(externalOpen.map(identityOf));
  const openAttempts: OpenAttemptEntry[] = legacyParsed.openAttempts.filter(
    (record) => !externalOpenIdentity.has(identityOf(record)),
  );
  openAttempts.push(...externalOpen);

  const legacyExists = legacy.exists;
  const externalExists = external === null ? legacyExists : external.exists;
  const exists = legacyExists || externalExists;
  const path = externalExists ? externalPath : legacyPath;
  // PF-RUN-FACTS-01: the public `flow runs` view (includeModelIdentity=false) surfaces
  // queued/started rows as partial attempts (phase=queued|started, no exitCode/failure);
  // strict readers (scoring, provenance, adaptive routing pass true) only receive ended
  // attempts in `records` and read open rows from `openAttempts` when they need them.
  // Keep one copy of an identical projected row even within a single ledger.
  // Different rows with the same key remain separate; these are not duplicates.
  const seenPublic = new Set<string>();
  const publicRecords: AgentRunEntry[] = includeModelIdentity
    ? records
    : [...records, ...(openAttempts as unknown as AgentRunEntry[])].reverse().filter((row) => {
        const identity = identityOf(row);
        if (seenPublic.has(identity)) return false;
        seenPublic.add(identity);
        return true;
      }).reverse();
  return {
    path,
    exists,
    records: sources === undefined ? publicRecords : addPublicConflictLocators(publicRecords, sources),
    invalid: legacyParsed.invalid + (externalParsed === null ? 0 : externalParsed.invalid),
    openAttempts,
    legacyPath,
    externalPath,
    legacyExists,
    externalExists,
  };
}

export function isSuccessfulAgentRun(record: AgentRunEntry): boolean {
  return record.exitCode === 0 && record.failure === 'none';
}
