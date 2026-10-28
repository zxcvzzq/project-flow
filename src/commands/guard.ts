/**
 * `flow guard` 命令层：安装/检查 `<git hooks 目录>/pre-push` 默认护栏。
 *
 * 退出码由 CLI 映射：
 * - 0：安装成功 / 幂等 / status 输出；
 * - 1：已有不同的 pre-push 且没给 `--force`（冲突，不改旧文件）；
 * - 2：目录不存在、不是 git 仓库、hook 路径异常、读写失败。
 *
 * 定位是默认安全护栏，不是硬保证：本命令只写本地 hook 与状态，不配置远端保护。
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

/** 已有不同的 hook 且没给 `--force`：退出 1，不是输入错误，也不改文件。 */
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
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** `--force`：覆盖不同 hook 前先备份为 pre-push.bak。 */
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
        '项目目录不存在。',
        '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
        absolute,
      );
    }
    throw new GuardInputError('无法读取项目目录。', '确认目录权限后重试。', absolute);
  }
  if (!stats.isDirectory()) {
    throw new GuardInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', absolute);
  }
  return absolute;
}

/** git 读取失败返回 null；不区分 “不是仓库” 与 “git 不可用”，由调用方统一提示。 */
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
 * 解析 git 目录与实际 hooks 目录。
 *
 * hook 装在 git **实际读取**的 hooks 目录：普通仓库是 `<absolute-git-dir>/hooks`；
 * linked worktree 里 git 读 common hooks（`git rev-parse --git-path hooks`），
 * 因此不能用 `<worktree git-dir>/hooks`——那里写了也不会被 git 执行。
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
      '当前目录不是 git 仓库，无法安装 pre-push hook。',
      '在 git 仓库根运行，或用 --dir 指向仓库；worktree 也支持。',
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
 * 安装内置 hook：
 * - 内容相同 → 幂等（只补 0755），不产生备份；
 * - 内容不同且 `--force` → 先把旧内容写到 `pre-push.bak`，再覆盖；
 * - 内容不同且没 `--force` → GuardConflictError（退出 1，不动旧文件）。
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
        `无法读取已有的 pre-push${code === undefined ? '' : `（${code}）`}。`,
        '确认 hooks 目录可读后重试；本次未修改任何文件。',
        targets.hookPath,
      );
    }
    if (!stats.isFile()) {
      throw new GuardInputError(
        'pre-push 路径不是普通文件，拒绝覆盖。',
        '先人工处理该路径（例如目录或符号链接），再重新安装。',
        targets.hookPath,
      );
    }
    try {
      existing = readFileSync(targets.hookPath, 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      throw new GuardInputError(
        `读取已有 pre-push 失败${code === undefined ? '' : `（${code}）`}。`,
        '确认文件可读后重试；本次未修改任何文件。',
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
          `修正 pre-push 权限失败${code === undefined ? '' : `（${code}）`}。`,
          '确认文件权限或文件系统可写后重试。',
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
        '已存在不同的 pre-push hook，未覆盖。',
        '确认要换成内置护栏时加 --force；旧 hook 会先备份为 pre-push.bak。',
        targets.hookPath,
      );
    }
    try {
      writeFileSync(backupPath, existing, 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      throw new GuardInputError(
        `备份旧 hook 失败${code === undefined ? '' : `（${code}）`}。`,
        '确认 hooks 目录可写后重试；本次未覆盖 pre-push。',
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
      `安装 pre-push hook 失败${code === undefined ? '' : `（${code}）`}。`,
      '确认 hooks 目录可写、没有被同名目录占用后重试。',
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
 * 检查默认护栏状态：
 * - not-git：解析不到 git-dir；
 * - missing：hooks 目录里没有 pre-push；
 * - installed：内容与内置一致；
 * - outdated：存在但内容不同/不可读（需要 `install --force` 才会覆盖）。
 *
 * `status` 本身是报告，不因 missing/outdated 返回非 0；用法/读取错误才退出 2。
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
    // 文件存在但读不出来（权限/不是普通文件）按 outdated 提示覆盖，不伪装成“没装”。
    status: text === null ? 'outdated' : guardStatusFromHookText(text),
    gitDir: targets.gitDir,
    hookPath: targets.hookPath,
    executable: isExecutable(targets.hookPath),
  };
}
