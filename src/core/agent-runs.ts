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
 *   in-worktree paths remain the ledger location.
 * Reads merge the legacy in-repo rows with the external rows; byte-identical
 * overlap (post-migration copies) collapses once, any other duplicate is kept
 * so conflicts surface downstream. A resolution or read failure is always
 * raised as an error — rows are never silently dropped.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { FlowHomeError, resolveFlowHome } from './home.ts';
import { LockError, withLock } from './lock.ts';
import type { FailureKind } from './models.ts';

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

/** One ledger row per agent dispatch: who (role/model/executor) did what on which task. */
export interface AgentRunEntry {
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
  durationMs: number;
  receiptPath: string;
  delivered?: boolean;
  ok?: boolean;
  deliveryFailure?: string;
}

export interface AgentRunParseResult {
  records: AgentRunEntry[];
  invalid: number;
}

export interface ReadAgentRunRecordsResult {
  /** The ledger file the records primarily came from (external when it exists). */
  path: string;
  exists: boolean;
  records: AgentRunEntry[];
  invalid: number;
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

/** Validate one record and project it onto AgentRunEntry; null when invalid. */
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
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) return null;

  const { agent, modelName, effort } = value;
  if (includeModelIdentity) {
    if (modelName !== undefined && !isNonEmptyString(modelName)) return null;
    if (effort !== undefined && (!isNonEmptyString(effort) || modelName === undefined)) return null;
    if (agent !== undefined && (!isNonEmptyString(agent) || modelName === undefined)) return null;
    if (modelName !== undefined && !Number.isFinite(Date.parse(at))) return null;
  }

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
    durationMs,
    receiptPath,
    ...(typeof value.delivered === 'boolean' ? { delivered: value.delivered } : {}),
    ...(typeof value.ok === 'boolean' ? { ok: value.ok } : {}),
    ...(isNonEmptyString(value.deliveryFailure) ? { deliveryFailure: value.deliveryFailure } : {}),
  };
  return projected;
}

/** Parse ledger text: skip blank lines without counting them; only count bad lines. */
function parseAgentRunEntries(text: string, includeModelIdentity: boolean): AgentRunParseResult {
  const records: AgentRunEntry[] = [];
  let invalid = 0;
  for (const line of text.split(/\r?\n/)) {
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
    const projected = projectAgentRunEntry(parsed, includeModelIdentity);
    if (projected === null) {
      invalid += 1;
      continue;
    }
    records.push(projected);
  }
  return { records, invalid };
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
  /** True when the project is not a git repo: the legacy in-worktree location remains. */
  inWorktree: boolean;
}

/**
 * Realpath of the clone root (the git common dir's parent) shared by all worktrees
 * of one clone; '' when git is unavailable or the directory is not a repository.
 * Read-only probe (`--no-optional-locks`), never writes.
 */
function gitProjectRoot(projectDir: string): string {
  const call = (args: string[]): string => {
    try {
      return execFileSync('git', ['--no-optional-locks', ...args], {
        cwd: projectDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 5_000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      }).trim();
    } catch {
      return '';
    }
  };
  let common = call(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (common === '') {
    const relative = call(['rev-parse', '--git-common-dir']);
    if (relative !== '') common = resolve(projectDir, relative);
  }
  if (common === '') return '';
  const toplevel = dirname(common);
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
 * Throws AgentRunsInputError when a git project has an unusable FLOW_HOME; the
 * command layer maps that to exit 2 — it never falls back to the worktree and
 * never drops rows silently.
 */
export function runnerLedgerPaths(projectDir: string, options: RunnerLedgerOptions = {}): RunnerLedgerPaths {
  const legacyAgentRuns = join(projectDir, AGENT_RUN_LOG_RELATIVE);
  const legacyQuota = join(projectDir, QUOTA_LOG_RELATIVE);
  const toplevel = gitProjectRoot(projectDir);
  if (toplevel === '') {
    return { agentRuns: legacyAgentRuns, quota: legacyQuota, root: projectDir, inWorktree: true };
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
  const root = join(flowHome, RUNNER_LEDGER_DIRNAME, 'projects', ledgerSlug(toplevel));
  return {
    agentRuns: join(root, AGENT_RUN_LOG_RELATIVE),
    quota: join(root, QUOTA_LOG_RELATIVE),
    root,
    inWorktree: false,
  };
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

  const legacyParsed = parseAgentRunEntries(legacy.text, includeModelIdentity);
  const externalParsed = external === null ? null : parseAgentRunEntries(external.text, includeModelIdentity);

  // projectAgentRunEntry builds a canonical field order, so stringify equality is a
  // reliable "same row, two sources" test.
  const externalIdentity = new Set((externalParsed?.records ?? []).map((record) => JSON.stringify(record)));
  const records: AgentRunEntry[] = legacyParsed.records.filter(
    (record) => !externalIdentity.has(JSON.stringify(record)),
  );
  if (externalParsed !== null) records.push(...externalParsed.records);

  const legacyExists = legacy.exists;
  const externalExists = external === null ? legacyExists : external.exists;
  const exists = legacyExists || externalExists;
  const path = externalExists ? externalPath : legacyPath;
  return {
    path,
    exists,
    records,
    invalid: legacyParsed.invalid + (externalParsed === null ? 0 : externalParsed.invalid),
    legacyPath,
    externalPath,
    legacyExists,
    externalExists,
  };
}

export function isSuccessfulAgentRun(record: AgentRunEntry): boolean {
  return record.exitCode === 0 && record.failure === 'none';
}
