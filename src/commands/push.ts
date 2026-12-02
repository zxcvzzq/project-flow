/**
 * `flow push` command layer: default push-guard checks, the one-shot token, the
 * git push call, and the run-log record.
 *
 * Check order (matches task package P1; environment before arguments):
 * 1. not a git repository / cannot read HEAD / cannot read worktree status -> 2;
 * 2. worktree is dirty -> 1;
 * 3. latest gate missing/unparseable/failed/not applicable to the current HEAD and worktree -> 1;
 * 4. both `--review` and `--now` given -> 2;
 * 5. neither given -> 1;
 * 6. `--now` with an empty `--reason` (or `--reason` without `--now`) -> 2;
 * 7. `--review` file missing/unreadable -> 2; no `- as_of:` line or as_of mismatch -> 1.
 *
 * Execution: write `<git-dir>/flow-push-token` (0600, `<HEAD> <epoch>`, TTL 300s) -> `git push`
 * (arguments after `--` pass through unchanged) -> delete the token in `finally` either way.
 * `--dry-run` only validates and prints the command.
 *
 * This is a **default safety guard, not a hard guarantee**: `--no-verify`, a missing hook,
 * other worktrees, `core.hooksPath`, or an unprotected remote can all bypass it.
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  tailText,
  toPosixRelative,
  worktreeSnapshot,
} from '../core/gate.ts';
import { parseGateReportFact } from '../core/handoff.ts';
import type { HandoffGateComparison, HandoffGateFact } from '../core/handoff.ts';
import {
  PUSH_TOKEN_FILE,
  PUSH_TOKEN_TTL_SECONDS,
  buildPushToken,
} from '../core/hook.ts';
import { parseReviewAsOf, reviewAsOfMatches, shortSha } from '../core/push.ts';
import { RUN_LOG_RELATIVE, createRunId, detectActor } from '../core/run-log.ts';
import type { RunLogRecord } from '../core/run-log.ts';
import { VERSION } from '../version.ts';
import { RunLogInputError, appendRunRecord } from './run-log.ts';

/** Every `flow push` refusal/error: `exitCode` is 1 (guard refusal) or 2 (usage/read/environment). */
export class PushInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;
  readonly exitCode: 1 | 2;

  constructor(message: string, hint: string, exitCode: 1 | 2, path?: string) {
    super(message);
    this.name = 'PushInputError';
    this.hint = hint;
    this.path = path;
    this.exitCode = exitCode;
  }
}

export interface PushOptions {
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
  /** `--dir`; defaults to the current directory (should be the repository root, or at least inside it). */
  dir?: string;
  /** `--review=<file>`; mutually exclusive with `now`. */
  reviewPath?: string;
  /** `--now`: explicitly skip the review; requires `--reason`. */
  now: boolean;
  /** Reason for `--now`; recorded in the run-log argv. */
  reason?: string;
  /** `--dry-run`: validate only and print the command that would run. */
  dryRun: boolean;
  /** git push arguments after `--`, passed through unchanged. */
  passThrough: readonly string[];
  /** With `--json`, capture git output so stdout stays a single JSON object. */
  captureGitOutput: boolean;
}

export interface PushRunLogResult {
  written: boolean;
  path?: string;
  warning?: string;
}

export interface PushResult {
  dryRun: boolean;
  ok: boolean;
  mode: 'now' | 'review';
  head: string;
  gitDir: string;
  tokenPath: string;
  token: 'written' | 'skipped' | 'removed';
  argv: string[];
  command: string[];
  cwd: string;
  runId: string;
  durationMs: number;
  /** null on dry-run; otherwise git's exit code (1 when terminated by a signal). */
  gitExitCode: number | null;
  runLog: PushRunLogResult;
  /** as_of from the review package with `--review`; absent with `--now`. */
  reviewAsOf?: string;
  /** `--now` reason (goes into argv and is echoed in the result). */
  reason?: string;
  stdoutTail?: string;
  stderrTail?: string;
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const raw = dir ?? '.';
  const absolute = isAbsolute(raw) ? raw : resolve(cwd, raw);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new PushInputError(
        'Project directory does not exist.',
        '--dir must point to an existing project directory; relative paths resolve from the current directory.',
        2,
        absolute,
      );
    }
    throw new PushInputError('Cannot read the project directory.', 'Check directory permissions, then retry.', 2, absolute);
  }
  if (!stats.isDirectory()) {
    throw new PushInputError('Project path is not a directory.', '--dir must point to a project directory, not a file.', 2, absolute);
  }
  return absolute;
}

/** git read: null on failure; otherwise the raw output (possibly empty). */
function gitOutput(dir: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0) return null;
  return result.stdout ?? '';
}

function gitLine(dir: string, args: readonly string[]): string | null {
  const text = gitOutput(dir, args);
  if (text === null) return null;
  const trimmed = text.trim();
  return trimmed === '' ? null : trimmed;
}

/** Read the latest gate report as a fact; missing/broken reports do not throw; the caller decides the exit code. */
function readGateFact(path: string, current: HandoffGateComparison): HandoffGateFact {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { path, status: 'missing' };
    return { path, status: 'unreadable' };
  }
  return parseGateReportFact(text, path, current);
}

/** The gate must pass and apply to the current HEAD + worktree hash; otherwise refuse the push. */
function requireCurrentGate(dir: string, current: HandoffGateComparison): void {
  const reportPath = join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  const fact = readGateFact(reportPath, current);
  const hint =
    'Run flow gate (with human review) before pushing; --now skips only the review step and does not replace a passing gate.';
  switch (fact.status) {
    case 'missing':
      throw new PushInputError(
        'The latest gate report does not exist.',
        `${hint}Report path: ${reportPath}`,
        1,
        reportPath,
      );
    case 'unreadable':
      throw new PushInputError('The latest gate report cannot be read.', hint, 1, reportPath);
    case 'invalid':
      throw new PushInputError('The latest gate report cannot be parsed.', hint, 1, reportPath);
    case 'present': {
      if (fact.ok !== true) {
        throw new PushInputError(
          `The latest gate did not pass (${fact.stepCount ?? 0} steps, ${fact.failedSteps?.length ?? 0} failed).`,
          hint,
          1,
          reportPath,
        );
      }
      if (fact.applicability !== 'current') {
        const detail =
          fact.applicability === 'stale'
            ? `report HEAD ${shortSha(fact.reportHead ?? '')}, current ${shortSha(current.head)}` +
              (fact.worktreeChanged === true ? ', and the worktree has changed too' : '')
            : 'the old report is not bound to HEAD/worktree hashes, so applicability is unknown';
        throw new PushInputError(
          `The latest gate no longer applies to the current code (${detail}).`,
          `Re-run gate before pushing; ${hint}`,
          1,
          reportPath,
        );
      }
      return;
    }
  }
}

/** Read `as_of` from the review package and check that it matches the current HEAD (full or prefix). */
function requireReviewAsOf(cwd: string, reviewPath: string, head: string): string {
  const absolute = isAbsolute(reviewPath) ? reviewPath : resolve(cwd, reviewPath);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new PushInputError('Review package does not exist.', 'Check the --review path; generate a review package with flow review --out.', 2, absolute);
    }
    throw new PushInputError('Cannot read the review package.', 'Check file permissions, then retry.', 2, absolute);
  }
  if (!stats.isFile()) {
    throw new PushInputError('Review package is not a regular file.', '--review must point to a file, not a directory.', 2, absolute);
  }

  let text: string;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new PushInputError(
      `Failed to read the review package${code === undefined ? '' : ` (${code})`}.`,
      'Check that the file is readable, then retry.',
      2,
      absolute,
    );
  }

  const asOf = parseReviewAsOf(text);
  if (asOf === null) {
    throw new PushInputError(
      'The review package has no "- as_of:" line.',
      'Generate one with flow review --out=<file>; when writing by hand, add a "- as_of: <HEAD>" line.',
      1,
      absolute,
    );
  }
  if (!reviewAsOfMatches(head, asOf)) {
    throw new PushInputError(
      `Review package as_of (${asOf}) does not match the current HEAD (${shortSha(head)}).`,
      'Regenerate the review package, then push; write it under an ignored path such as .scratch/ -- committing it changes HEAD and immediately invalidates as_of.',
      1,
      absolute,
    );
  }
  return asOf;
}

/**
 * Run `flow push`; the token is written and git is called only after every check passes.
 * `--dry-run` writes no token, pushes nothing, and appends no run-log record.
 */
export function push(options: PushOptions): PushResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const gitDir = gitLine(dir, ['rev-parse', '--absolute-git-dir']);
  if (gitDir === null) {
    throw new PushInputError(
      'The current directory is not a git repository; cannot push.',
      'Run from the git repository root, or point --dir at the repository; worktrees are supported.',
      2,
      dir,
    );
  }
  const head = gitLine(dir, ['rev-parse', 'HEAD']);
  if (head === null) {
    throw new PushInputError(
      'Cannot read the current HEAD (the repository may have no commits yet).',
      'Make the first commit, then run gate and flow push.',
      2,
      dir,
    );
  }
  const statusText = gitOutput(dir, ['status', '--porcelain', '-uall']);
  if (statusText === null) {
    throw new PushInputError(
      'Cannot read the worktree status.',
      'Check that git status works, then retry.',
      2,
      dir,
    );
  }

  // Same rule as gate: exclude local artifacts (gate report, run log) before judging cleanliness.
  const snapshot = worktreeSnapshot(
    statusText,
    toPosixRelative(dir, join(dir, DEFAULT_GATE_REPORT_RELATIVE)),
    toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE)),
  );
  if (snapshot.dirty) {
    const count = snapshot.status.split('\n').filter((line) => line.trim() !== '').length;
    throw new PushInputError(
      `Worktree is dirty (${count} changes); refusing to push.`,
      'Commit or discard the changes first; gate-latest.json and runs.jsonl are local artifacts, excluded on the same basis as gate.',
      1,
      dir,
    );
  }

  const current: HandoffGateComparison = { head, worktreeHash: snapshot.hash };
  requireCurrentGate(dir, current);

  if (options.reviewPath !== undefined && options.now) {
    throw new PushInputError(
      '--review and --now cannot be used together.',
      'Pass either a review package (--review=<file>) or an explicit --now --reason="why" for the record.',
      2,
    );
  }
  if (options.reviewPath === undefined && !options.now) {
    throw new PushInputError(
      'Missing push justification: --review=<package> or --now --reason="why".',
      'A review package is required by default; to skip it, explain why with --now --reason; the reason is written to the run log.',
      1,
    );
  }
  if (options.now) {
    if ((options.reason ?? '').trim() === '') {
      throw new PushInputError(
        '--now needs a non-empty --reason explaining why the review is skipped.',
        'For example --now --reason="reviewer approved verbally; docs-only push".',
        2,
      );
    }
  } else if (options.reason !== undefined) {
    throw new PushInputError(
      '--reason can only be used with --now.',
      'With --review no reason is needed; to skip the review, use --now --reason.',
      2,
    );
  }

  const reviewAsOf =
    options.reviewPath === undefined
      ? undefined
      : requireReviewAsOf(options.cwd, options.reviewPath, head);
  const mode: 'now' | 'review' = options.now ? 'now' : 'review';

  const tokenPath = join(gitDir, PUSH_TOKEN_FILE);
  const command = ['git', 'push', ...options.passThrough];
  const runId = process.env.FLOW_RUN_ID ?? createRunId();
  const argv = process.argv.slice(2);

  if (options.dryRun) {
    return {
      dryRun: true,
      ok: true,
      mode,
      head,
      gitDir,
      tokenPath,
      token: 'skipped',
      argv,
      command,
      cwd: dir,
      runId,
      durationMs: 0,
      gitExitCode: null,
      runLog: { written: false },
      ...(reviewAsOf === undefined ? {} : { reviewAsOf }),
      ...(options.now && options.reason !== undefined ? { reason: options.reason } : {}),
    };
  }

  try {
    writeFileSync(tokenPath, buildPushToken(head), { encoding: 'utf8', mode: 0o600 });
    chmodSync(tokenPath, 0o600);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    rmSync(tokenPath, { force: true });
    throw new PushInputError(
      `Failed to write the push token${code === undefined ? '' : ` (${code})`}.`,
      'Check that the git directory is writable, then retry; git push was not called.',
      2,
      tokenPath,
    );
  }

  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  let gitExitCode: number | null = null;
  let stdout = '';
  let stderr = '';
  let spawnError: Error | undefined;
  try {
    if (options.captureGitOutput) {
      const result = spawnSync('git', command.slice(1), {
        cwd: dir,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
      if (result.error !== undefined) {
        spawnError = result.error;
      } else {
        gitExitCode = result.status;
        stdout = result.stdout ?? '';
        stderr = result.stderr ?? '';
      }
    } else {
      const result = spawnSync('git', command.slice(1), {
        cwd: dir,
        stdio: 'inherit',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
      if (result.error !== undefined) spawnError = result.error;
      else gitExitCode = result.status;
    }
  } finally {
    // Always clear the token: success, failure, or signal. Worst case is SIGKILL (the token lives at most TTL 300s).
    rmSync(tokenPath, { force: true });
  }

  const durationMs = Math.max(0, Date.now() - startedMs);
  if (spawnError !== undefined) {
    throw new PushInputError(
      `Cannot run git push: ${spawnError.message}`,
      'Check that git is available, then retry; the token was cleaned up and nothing was pushed.',
      2,
      dir,
    );
  }

  const effectiveExitCode = gitExitCode ?? 1;
  const ok = effectiveExitCode === 0;
  const runLog = appendPushRunRecord(dir, {
    runId,
    startedAt,
    argv,
    head,
    worktreeHash: snapshot.hash,
    ok,
    durationMs,
  });

  return {
    dryRun: false,
    ok,
    mode,
    head,
    gitDir,
    tokenPath,
    token: 'removed',
    argv,
    command,
    cwd: dir,
    runId,
    durationMs,
    gitExitCode: effectiveExitCode,
    runLog,
    ...(reviewAsOf === undefined ? {} : { reviewAsOf }),
    ...(options.now && options.reason !== undefined ? { reason: options.reason } : {}),
    ...(options.captureGitOutput
      ? { stdoutTail: tailText(stdout), stderrTail: tailText(stderr) }
      : {}),
  };
}

/** Append a command=push run record; a write failure only warns and does not change git's exit code. */
function appendPushRunRecord(
  dir: string,
  fact: {
    runId: string;
    startedAt: string;
    argv: string[];
    head: string;
    worktreeHash: string;
    ok: boolean;
    durationMs: number;
  },
): PushRunLogResult {
  const actor = detectActor();
  const record: RunLogRecord = {
    schemaVersion: 1,
    runId: fact.runId,
    ts: fact.startedAt,
    command: 'push',
    argv: fact.argv,
    cwd: process.cwd(),
    actor: actor.actor,
    ci: actor.ci,
    head: fact.head,
    worktreeHash: fact.worktreeHash,
    worktreeDirty: false,
    configHash: null,
    ok: fact.ok,
    durationMs: fact.durationMs,
    steps: [],
    toolVersion: VERSION,
  };
  try {
    appendRunRecord(dir, record);
    return { written: true, path: join(dir, RUN_LOG_RELATIVE) };
  } catch (error) {
    const message =
      error instanceof RunLogInputError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
    return { written: false, warning: message };
  }
}

/** Human-readable dry-run preview lines. */
export function renderPushDryRun(result: PushResult): string[] {
  const modeText =
    result.mode === 'now'
      ? `--now (review skipped${result.reason === undefined ? '' : `: ${result.reason}`})`
      : `--review (package as_of=${result.reviewAsOf ?? '?'} matches the current HEAD)`;
  return [
    'dry-run: validation only; no token is written, nothing is pushed, and runs.jsonl is not appended.',
    `Mode: ${modeText}`,
    `HEAD: ${result.head}`,
    `Token (not written): ${result.tokenPath} (TTL ${PUSH_TOKEN_TTL_SECONDS}s)`,
    `Would run: ${result.command.join(' ')} (cwd: ${result.cwd})`,
  ];
}

/** Human-readable push result summary; git's own output already goes straight to the terminal. */
export function renderPushResult(result: PushResult): string {
  if (result.ok) {
    return `push: git push succeeded (exit 0, ${result.durationMs}ms); token cleaned up.`;
  }
  return `push: git push failed (exit ${result.gitExitCode ?? 'unknown'}); token cleaned up; exit code passed through unchanged.`;
}
