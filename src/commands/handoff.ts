/**
 * `handoff` 命令层：只做 git 读取、项目文件读取与 `--out` 写入；事实渲染在 core。
 *
 * 退出码由 CLI 映射：
 * - 0：生成交接事实（stdout / 文件）；
 * - 2：非 git 目录、git 命令失败、目录/交付记录/报告读取失败、`--out` 冲突或写入失败。
 *
 * `.flow.json` 读不到只写“未配置”，不让命令失败；闸门报告格式坏只记“无法解析”。
 * 不打印堆栈，不写判断与下一步。
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { loadFlowConfig } from '../core/config.ts';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  toPosixRelative,
  worktreeSnapshot,
} from '../core/gate.ts';
import { RUN_LOG_RELATIVE } from '../core/run-log.ts';
import {
  CONFIG_UNKNOWN,
  hasReviewSectionContent,
  parseGateReportFact,
  renderHandoffMarkdown,
  scanUnverifiedText,
} from '../core/handoff.ts';
import type {
  HandoffFacts,
  HandoffGateComparison,
  HandoffGateFact,
  HandoffReviewFileFact,
  HandoffUnverifiedItem,
} from '../core/handoff.ts';
import { parseReviewSections } from '../core/receipt.ts';

export class HandoffInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'HandoffInputError';
    this.hint = hint;
    this.path = path;
  }
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

type GitResult =
  | { ok: true; stdout: string }
  | { ok: false; stderr: string };

function gitOutput(dir: string, args: readonly string[]): GitResult {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined) return { ok: false, stderr: result.error.message };
  if (result.status !== 0) {
    return { ok: false, stderr: (result.stderr ?? '').trim() };
  }
  return { ok: true, stdout: result.stdout ?? '' };
}

function git(dir: string, args: readonly string[]): GitResult {
  const result = gitOutput(dir, args);
  if (!result.ok) return result;
  return { ok: true, stdout: result.stdout.trim() };
}

function requireGit(dir: string, args: readonly string[], message: string, hint: string): string {
  const result = git(dir, args);
  if (!result.ok) throw new HandoffInputError(message, hint, dir);
  return result.stdout;
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = resolveFrom(cwd, dir ?? '.');
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new HandoffInputError(
        '项目目录不存在。',
        '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
        absolute,
      );
    }
    throw new HandoffInputError('无法读取项目目录。', '确认目录权限后重试。', absolute);
  }
  if (!stats.isDirectory()) {
    throw new HandoffInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', absolute);
  }
  return absolute;
}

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

interface DeliveryRecordScan {
  unverified: HandoffUnverifiedItem[];
  /** 两节事实只用于 Markdown（`## 交付记录自决与待复核`），不进 JSON。 */
  reviews: HandoffReviewFileFact[];
}

/** 扫一遍 `交付-*.md`：未验证项与回执两节各取所需，文件只读一次。 */
function scanDeliveryRecords(dir: string): DeliveryRecordScan {
  const tasksDir = join(dir, 'docs', 'engineering', 'tasks');
  let names: string[];
  try {
    names = readdirSync(tasksDir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { unverified: [], reviews: [] };
    throw new HandoffInputError(
      '无法读取任务目录。',
      '确认 <项目>/docs/engineering/tasks 可读后重试。',
      tasksDir,
    );
  }

  const unverified: HandoffUnverifiedItem[] = [];
  const reviews: HandoffReviewFileFact[] = [];
  for (const file of names.filter((name) => /^交付-.*\.md$/.test(name)).sort()) {
    const fullPath = join(tasksDir, file);
    let stats: Stats;
    try {
      stats = statSync(fullPath);
    } catch {
      throw new HandoffInputError(
        '无法读取交付记录。',
        '确认交付记录存在且可读后重试。',
        fullPath,
      );
    }
    if (!stats.isFile()) continue;

    let text: string;
    try {
      text = readFileSync(fullPath, 'utf8');
    } catch {
      throw new HandoffInputError(
        '无法读取交付记录。',
        '确认交付记录可读后重试。',
        fullPath,
      );
    }
    const scanned = scanUnverifiedText(text);
    if (scanned !== undefined) unverified.push({ file, firstLine: scanned.firstLine });
    const sections = parseReviewSections(text);
    reviews.push({
      file,
      selfDecisions: sections.selfDecisions,
      reviewItems: sections.reviewItems,
    });
  }
  return { unverified, reviews };
}

function writeHandoffFile(absolutePath: string, markdown: string, force: boolean): void {
  if (existsSync(absolutePath)) {
    let stats: Stats;
    try {
      stats = statSync(absolutePath);
    } catch {
      throw new HandoffInputError(
        '无法检查输出路径。',
        '确认 --out 及上级目录可读后重试。',
        absolutePath,
      );
    }
    if (stats.isDirectory()) {
      throw new HandoffInputError(
        '输出路径是目录，不是文件。',
        '--out 指向文件路径（含文件名）。',
        absolutePath,
      );
    }
    if (!force) {
      throw new HandoffInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        absolutePath,
      );
    }
  }

  const parent = dirname(absolutePath);
  let parentStats: Stats;
  try {
    parentStats = statSync(parent);
  } catch {
    throw new HandoffInputError(
      '输出目录不存在。',
      '先创建输出目录，或换一个 --out 路径。',
      absolutePath,
    );
  }
  if (!parentStats.isDirectory()) {
    throw new HandoffInputError('输出目录不是目录。', '换一个 --out 路径。', absolutePath);
  }

  try {
    writeFileSync(absolutePath, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new HandoffInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        absolutePath,
      );
    }
    throw new HandoffInputError(
      `写入交接文件失败${code === undefined ? '' : `（${code}）`}。`,
      '确认输出路径可写后重试；本次未修改已有文件。',
      absolutePath,
    );
  }
}

export interface HandoffOptions {
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** `--out`；给出时写文件，否则只返回 Markdown。 */
  outPath?: string;
  /** `--force`：允许覆盖已存在的 `--out`。 */
  force: boolean;
  /** `--gate-report`；缺省 `<dir>/docs/engineering/evidence/gate-latest.json`。 */
  gateReportPath?: string;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface HandoffResult {
  facts: HandoffFacts;
  markdown: string;
  /** 仅 `--out` 成功写入时存在，绝对路径。 */
  outPath?: string;
}

/**
 * 取交接事实并渲染 Markdown。只读 git 与项目文件；只有 `--out` 会写一个文件。
 * 非 git / git 命令失败 → HandoffInputError（退出码 2）。
 */
export function generateHandoff(options: HandoffOptions): HandoffResult {
  const dir = resolveProjectDir(options.cwd, options.dir);

  const probe = git(dir, ['rev-parse', '--git-dir']);
  if (!probe.ok) {
    throw new HandoffInputError(
      '不是 git 仓库，或无法读取 git 信息。',
      '在 Git 仓库内运行，或用 --dir 指向仓库根目录；确认已安装 git 且仓库可读。',
      dir,
    );
  }

  const branch = requireGit(
    dir,
    ['rev-parse', '--abbrev-ref', 'HEAD'],
    '无法读取当前分支。',
    '确认仓库至少有一次提交，且 git 可正常读取 HEAD。',
  );
  const head = requireGit(
    dir,
    ['rev-parse', '--short', 'HEAD'],
    '无法读取 HEAD。',
    '确认仓库至少有一次提交，且 git 可正常读取 HEAD。',
  );
  const headFull = requireGit(
    dir,
    ['rev-parse', 'HEAD'],
    '无法读取 HEAD。',
    '确认仓库至少有一次提交，且 git 可正常读取 HEAD。',
  );
  const lastCommit = requireGit(
    dir,
    ['log', '-1', '--format=%h %s'],
    '无法读取最近一次提交。',
    '确认仓库至少有一次提交，且 git 可正常读取提交历史。',
  );
  const status = requireGit(
    dir,
    ['status', '--porcelain'],
    '无法读取工作区状态。',
    '确认 git 可正常读取索引与工作区后重试。',
  );
  const dirtyCount = status === '' ? 0 : status.split('\n').filter((line) => line.trim() !== '').length;

  const originUrl = git(dir, ['remote', 'get-url', 'origin']);
  const originPresent = originUrl.ok && originUrl.stdout !== '';
  let upstream: string | null = null;
  let ahead: number | null = null;
  let behind: number | null = null;
  if (originPresent) {
    const upstreamResult = git(dir, [
      'rev-parse',
      '--abbrev-ref',
      '--symbolic-full-name',
      '@{u}',
    ]);
    if (upstreamResult.ok && upstreamResult.stdout !== '') {
      upstream = upstreamResult.stdout;
      const counts = git(dir, ['rev-list', '--left-right', '--count', `${upstream}...HEAD`]);
      if (counts.ok) {
        const match = /^(\d+)\s+(\d+)$/.exec(counts.stdout);
        if (match !== null) {
          behind = Number(match[1]);
          ahead = Number(match[2]);
        }
      }
    }
  }

  let project = CONFIG_UNKNOWN;
  let kitVersion = CONFIG_UNKNOWN;
  try {
    const config = loadFlowConfig(dir);
    project = config.project;
    kitVersion = config.kit.version;
  } catch {
    // `.flow.json` 读不到只是事实缺失：写“未配置”，不失败。
  }

  const gateReportPath =
    options.gateReportPath !== undefined
      ? resolveFrom(options.cwd, options.gateReportPath)
      : join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  // 当前工作区哈希与 gate 使用同一口径：porcelain 原文、排除报告文件自身。
  const statusForHash = gitOutput(dir, ['status', '--porcelain', '-uall']);
  if (!statusForHash.ok) {
    throw new HandoffInputError(
      '无法读取工作区状态。',
      '确认 git 可正常读取索引与工作区后重试。',
      dir,
    );
  }
  const currentWorktree = worktreeSnapshot(
    statusForHash.stdout,
    toPosixRelative(dir, gateReportPath),
    toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE)),
  );
  const gate = readGateFact(gateReportPath, {
    head: headFull,
    worktreeHash: currentWorktree.hash,
  });
  const delivery = scanDeliveryRecords(dir);

  const facts: HandoffFacts = {
    dir,
    branch,
    head,
    lastCommit,
    dirtyCount,
    origin: { present: originPresent, upstream, ahead, behind },
    config: { project, kitVersion },
    gate,
    unverified: delivery.unverified,
  };
  const reviewFiles = delivery.reviews.filter(hasReviewSectionContent);
  const markdown = renderHandoffMarkdown(facts, {
    files: reviewFiles,
    skipped: delivery.reviews.length - reviewFiles.length,
  });

  if (options.outPath === undefined) return { facts, markdown };

  const outAbsolute = resolveFrom(options.cwd, options.outPath);
  writeHandoffFile(outAbsolute, markdown, options.force);
  return { facts, markdown, outPath: outAbsolute };
}
