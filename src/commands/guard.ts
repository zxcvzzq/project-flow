/**
 * `flow guard` command layer: install/check the default `<git hooks dir>/pre-push` guard.
 *
 * The CLI maps exit codes:
 * - 0: install succeeded / already current / status output;
 * - 1: a different pre-push exists and `--force` was not given (conflict; the old file is untouched);
 * - 2: directory missing, not a git repository, abnormal hook path, read/write failure.
 *
 * This is a default safety guard, not a hard guarantee: it writes a local hook and
 * reports status only; it does not configure remote protection.
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  PRE_PUSH_BACKUP_NAME,
  PRE_PUSH_HOOK_NAME,
  PRE_PUSH_HOOK_SH,
  guardStatusFromHookText,
} from '../core/hook.ts';
import type { GuardStatus } from '../core/hook.ts';

export class GuardInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'GuardInputError';
    this.hint = hint;
    this.path = path;
  }
}

/** A different hook exists and `--force` was not given: exit 1, not an input error, and no file changes. */
export class GuardConflictError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'GuardConflictError';
    this.hint = hint;
    this.path = path;
  }
}

export interface GuardOptions {
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
  /** `--dir`; defaults to the current directory. */
  dir?: string;
  /** `--force`: back up a different hook as pre-push.bak before overwriting. */
  force: boolean;
}

interface GitTargets {
  dir: string;
  gitDir: string;
  hooksDir: string;
  hookPath: string;
  backupPath: string;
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
      throw new GuardInputError(
        'Project directory does not exist.',
        '--dir must point to an existing project directory; relative paths resolve from the current directory.',
        absolute,
      );
    }
    throw new GuardInputError('Cannot read the project directory.', 'Check directory permissions, then retry.', absolute);
  }
  if (!stats.isDirectory()) {
    throw new GuardInputError('Project path is not a directory.', '--dir must point to a project directory, not a file.', absolute);
  }
  return absolute;
}

/** git read returns null on failure; it does not distinguish "not a repository" from "git unavailable"; callers give one message. */
function gitText(dir: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0) return null;
  const text = (result.stdout ?? '').trim();
  return text === '' ? null : text;
}

/**
 * Resolve the git directory and the hooks directory git actually reads.
 *
 * The hook goes where git **actually reads** hooks: a normal repository uses
 * `<absolute-git-dir>/hooks`; in a linked worktree git reads the common hooks
 * (`git rev-parse --git-path hooks`), so `<worktree git-dir>/hooks` would be written
 * but never executed.
 */
function resolveGitTargets(dir: string): GitTargets | null {
  const gitDir = gitText(dir, ['rev-parse', '--absolute-git-dir']);
  if (gitDir === null) return null;

  const absoluteHooks = gitText(dir, [
    'rev-parse',
    '--path-format=absolute',
    '--git-path',
    'hooks',
  ]);
  const rawHooks =
    absoluteHooks ??
    gitText(dir, ['rev-parse', '--git-path', 'hooks']) ??
    join(gitDir, 'hooks');
  const hooksDir = isAbsolute(rawHooks) ? rawHooks : resolve(dir, rawHooks);

  return {
    dir,
    gitDir,
    hooksDir,
    hookPath: join(hooksDir, PRE_PUSH_HOOK_NAME),
    backupPath: join(hooksDir, PRE_PUSH_BACKUP_NAME),
  };
}

function requireGitTargets(dir: string): GitTargets {
  const targets = resolveGitTargets(dir);
  if (targets === null) {
    throw new GuardInputError(
      'The current directory is not a git repository; cannot install the pre-push hook.',
      'Run from the git repository root, or point --dir at the repository; worktrees are supported.',
      dir,
    );
  }
  return targets;
}

function isExecutable(path: string): boolean {
  try {
    const stats = statSync(path);
    return stats.isFile() && (stats.mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

export type GuardInstallAction = 'installed' | 'unchanged' | 'overwritten';

export interface GuardInstallResult {
  action: GuardInstallAction;
  gitDir: string;
  hookPath: string;
  backupPath?: string;
  executable: boolean;
}

/**
 * Install the built-in hook:
 * - same content -> no-op (only fix 0755), no backup;
 * - different content with `--force` -> write the old content to `pre-push.bak`, then overwrite;
 * - different content without `--force` -> GuardConflictError (exit 1, old file untouched).
 */
export function installGuard(options: GuardOptions): GuardInstallResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const targets = requireGitTargets(dir);

  let existing: string | null = null;
  if (existsSync(targets.hookPath)) {
    let stats: Stats;
    try {
      stats = statSync(targets.hookPath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      throw new GuardInputError(
        `Cannot read the existing pre-push${code === undefined ? '' : ` (${code})`}.`,
        'Check that the hooks directory is readable, then retry; no files were changed.',
        targets.hookPath,
      );
    }
    if (!stats.isFile()) {
      throw new GuardInputError(
        'The pre-push path is not a regular file; refusing to overwrite.',
        'Resolve that path manually (for example a directory or symlink), then install again.',
        targets.hookPath,
      );
    }
    try {
      existing = readFileSync(targets.hookPath, 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      throw new GuardInputError(
        `Failed to read the existing pre-push${code === undefined ? '' : ` (${code})`}.`,
        'Check that the file is readable, then retry; no files were changed.',
        targets.hookPath,
      );
    }
  }

  if (existing === PRE_PUSH_HOOK_SH) {
    if (!isExecutable(targets.hookPath)) {
      try {
        chmodSync(targets.hookPath, 0o755);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        throw new GuardInputError(
          `Failed to fix pre-push permissions${code === undefined ? '' : ` (${code})`}.`,
          'Check file permissions or that the filesystem is writable, then retry.',
          targets.hookPath,
        );
      }
    }
    return {
      action: 'unchanged',
      gitDir: targets.gitDir,
      hookPath: targets.hookPath,
      executable: true,
    };
  }

  const backupPath = targets.backupPath;
  if (existing !== null) {
    if (!options.force) {
      throw new GuardConflictError(
        'A different pre-push hook already exists; not overwritten.',
        'Add --force to replace it with the built-in guard; the old hook is backed up as pre-push.bak first.',
        targets.hookPath,
      );
    }
    try {
      writeFileSync(backupPath, existing, 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      throw new GuardInputError(
        `Failed to back up the old hook${code === undefined ? '' : ` (${code})`}.`,
        'Check that the hooks directory is writable, then retry; pre-push was not overwritten.',
        backupPath,
      );
    }
  }

  try {
    mkdirSync(targets.hooksDir, { recursive: true });
    writeFileAtomic(targets.hookPath, PRE_PUSH_HOOK_SH, { force: true });
    chmodSync(targets.hookPath, 0o755);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GuardInputError(
      `Failed to install the pre-push hook${code === undefined ? '' : ` (${code})`}.`,
      'Check that the hooks directory is writable and not occupied by a directory of the same name, then retry.',
      targets.hookPath,
    );
  }

  return {
    action: existing === null ? 'installed' : 'overwritten',
    gitDir: targets.gitDir,
    hookPath: targets.hookPath,
    ...(existing === null ? {} : { backupPath }),
    executable: true,
  };
}

export interface GuardStatusResult {
  status: GuardStatus;
  gitDir: string | null;
  hookPath: string | null;
  executable: boolean;
}

/**
 * Check the default guard status:
 * - not-git: no git-dir could be resolved;
 * - missing: no pre-push in the hooks directory;
 * - installed: content matches the built-in hook;
 * - outdated: present but different/unreadable (`install --force` is needed to replace it).
 *
 * `status` is a report: missing/outdated do not make it non-zero; only usage/read errors exit 2.
 */
export function guardStatus(options: { cwd: string; dir?: string }): GuardStatusResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const targets = resolveGitTargets(dir);
  if (targets === null) {
    return { status: 'not-git', gitDir: null, hookPath: null, executable: false };
  }
  if (!existsSync(targets.hookPath)) {
    return {
      status: 'missing',
      gitDir: targets.gitDir,
      hookPath: targets.hookPath,
      executable: false,
    };
  }

  let text: string | null = null;
  try {
    if (statSync(targets.hookPath).isFile()) text = readFileSync(targets.hookPath, 'utf8');
  } catch {
    text = null;
  }

  return {
    // The file exists but cannot be read (permissions / not a regular file): report outdated so
    // the user knows to replace it, never pretend it is not installed.
    status: text === null ? 'outdated' : guardStatusFromHookText(text),
    gitDir: targets.gitDir,
    hookPath: targets.hookPath,
    executable: isExecutable(targets.hookPath),
  };
}
