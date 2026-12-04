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
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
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
  /** True only when the git probe confirmed the project is outside every repository
   * (canonical negation plus no visible `.git` entry in the whole ancestor chain). */
  inWorktree: boolean;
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
