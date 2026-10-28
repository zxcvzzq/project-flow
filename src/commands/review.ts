/**
 * `review` 命令层：读任务包与交付记录、聚合闸门事实，渲染「变更批次复核包」。
 *
 * 退出码由 CLI 映射：0 生成成功 / 2 任务包或回执缺失/坏、git 读取失败、`--out` 冲突。
 * 只读输入；只有 `--out` 会写一个文件（已存在需 `--force`）。
 * 不编造判断、不写当前时间：`as_of` 取当前 git HEAD（不是 git 仓库写 `unknown`）。
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { DEFAULT_GATE_REPORT_RELATIVE, toPosixRelative, worktreeSnapshot } from '../core/gate.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import { parseGateReportFact } from '../core/handoff.ts';
import { parseReceipt } from '../core/receipt.ts';
import type { Receipt } from '../core/receipt.ts';
import { buildReviewTaskFact, renderReviewMarkdown } from '../core/review.ts';
import type { ReviewGateFact, ReviewPack, ReviewTaskFact } from '../core/review.ts';
import { RUN_LOG_RELATIVE } from '../core/run-log.ts';

/** 任务 ID 只允许文件名安全字符：挡住 `../` 等路径穿越。 */
const TASK_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

const TASKS_RELATIVE = join('docs', 'engineering', 'tasks');

export class ReviewInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'ReviewInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface ReviewOptions {
  /** `--tasks` 拆分后的任务 ID（已去重、已校验）。 */
  taskIds: readonly string[];
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** `--out`；给出时写文件，否则只返回 Markdown。 */
  outPath?: string;
  /** `--force`：允许覆盖已存在的 `--out`。 */
  force: boolean;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface ReviewResult {
  pack: ReviewPack;
  markdown: string;
  /** 仅 `--out` 成功写入时存在，绝对路径。 */
  outPath?: string;
}

/** 拆分并校验 `--tasks`；非法 ID 返回原串，由 CLI 转成用法错误。 */
export function parseTaskIds(raw: string): { ids: string[]; invalid?: string } {
  const ids: string[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!TASK_ID_PATTERN.test(id)) return { ids, invalid: id };
    if (!ids.includes(id)) ids.push(id);
  }
  return { ids };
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
      throw new ReviewInputError(
        '项目目录不存在。',
        '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
        absolute,
      );
    }
    throw new ReviewInputError('无法读取项目目录。', '确认目录权限后重试。', absolute);
  }
  if (!stats.isDirectory()) {
    throw new ReviewInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', absolute);
  }
  return absolute;
}

function readTextFile(absolutePath: string, label: string): string {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new ReviewInputError(
        `${label}不存在。`,
        '确认 docs/engineering/tasks 下的文件名与任务 ID 一致后重试。',
        absolutePath,
      );
    }
    throw new ReviewInputError(`无法读取${label}。`, '确认文件权限后重试。', absolutePath);
  }
  if (!stats.isFile()) {
    throw new ReviewInputError(`${label}不是普通文件。`, '把路径指向文件而不是目录。', absolutePath);
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new ReviewInputError(
      `读取${label}失败${code === undefined ? '' : `（${code}）`}。`,
      '确认文件可读后重试。',
      absolutePath,
    );
  }
}

interface TaskFileFact {
  title: string | null;
}

function readTaskFile(absolutePath: string, id: string): TaskFileFact {
  const text = readTextFile(absolutePath, `任务包（${id}）`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ReviewInputError(
      `任务包不是合法 JSON（${id}）。`,
      '按任务包顶层扁平模型修正该文件后重试。',
      absolutePath,
    );
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ReviewInputError(
      `任务包不是 JSON 对象（${id}）。`,
      '按任务包顶层扁平模型修正该文件后重试。',
      absolutePath,
    );
  }
  const title = (parsed as Record<string, unknown>).title;
  return {
    title: typeof title === 'string' && title.trim() !== '' ? title.trim() : null,
  };
}

interface GitState {
  head: string;
  worktreeHash: string;
}

function gitOutput(dir: string, args: readonly string[]): string | undefined {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0) return undefined;
  return result.stdout ?? '';
}

/**
 * 当前代码状态：HEAD + 工作区哈希（与 gate/handoff 同口径：排除报告自身与运行台账）。
 * 非 git 仓库或读取失败返回 undefined → `as_of=unknown`，不猜测。
 */
function readGitState(dir: string, reportPath: string): GitState | undefined {
  const head = gitOutput(dir, ['rev-parse', 'HEAD'])?.trim();
  if (head === undefined || head === '') return undefined;
  const status = gitOutput(dir, ['status', '--porcelain', '-uall']);
  if (status === undefined) return undefined;
  const snapshot = worktreeSnapshot(
    status,
    toPosixRelative(dir, reportPath),
    toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE)),
  );
  return { head, worktreeHash: snapshot.hash };
}

/** 聚合闸门事实；缺报告/坏报告只记 unknown，不让复核包失败。 */
function readGateFact(dir: string, current: GitState | undefined): ReviewGateFact {
  const reportPath = join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  let text: string;
  try {
    text = readFileSync(reportPath, 'utf8');
  } catch {
    return { state: 'unknown', head: null, ranAt: null, ok: null };
  }
  const fact =
    current === undefined
      ? parseGateReportFact(text, reportPath)
      : parseGateReportFact(text, reportPath, current);
  return {
    state: fact.applicability ?? 'unknown',
    head: fact.reportHead ?? null,
    ranAt: fact.ranAt ?? null,
    ok: fact.ok ?? null,
  };
}

function writeReviewFile(cwd: string, outPath: string, markdown: string, force: boolean): string {
  const absolute = isAbsolute(outPath) ? outPath : resolve(cwd, outPath);

  if (existsSync(absolute)) {
    let stats: Stats;
    try {
      stats = statSync(absolute);
    } catch {
      throw new ReviewInputError('无法检查输出路径。', '确认 --out 及上级目录可读后重试。', absolute);
    }
    if (stats.isDirectory()) {
      throw new ReviewInputError(
        '输出路径是目录，不是文件。',
        '--out 指向文件路径（含文件名）。',
        absolute,
      );
    }
    if (!force) {
      throw new ReviewInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        absolute,
      );
    }
  }

  const parent = dirname(absolute);
  let parentStats: Stats;
  try {
    parentStats = statSync(parent);
  } catch {
    throw new ReviewInputError('输出目录不存在。', '先创建输出目录，或换一个 --out 路径。', absolute);
  }
  if (!parentStats.isDirectory()) {
    throw new ReviewInputError('输出目录不是目录。', '换一个 --out 路径。', absolute);
  }

  try {
    // 不带 --force 时用 'wx'：检查后被并行创建也不静默覆盖。
    writeFileSync(absolute, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new ReviewInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        absolute,
      );
    }
    throw new ReviewInputError(
      `写入复核包失败${code === undefined ? '' : `（${code}）`}。`,
      '确认输出路径可写后重试；本次未修改已有文件。',
      absolute,
    );
  }
  return absolute;
}

/**
 * 生成复核包：逐任务读任务包 + 回执，聚合当前 gate 事实。
 *
 * 缺任务包/回执、坏 JSON/front matter → ReviewInputError（退出码 2）并点名路径。
 */
export function generateReview(options: ReviewOptions): ReviewResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const tasksDir = join(dir, TASKS_RELATIVE);

  const tasks: ReviewTaskFact[] = [];
  for (const id of options.taskIds) {
    const taskAbsolute = join(tasksDir, `${id}.task.json`);
    const receiptAbsolute = join(tasksDir, `交付-${id}.md`);

    const taskFact = readTaskFile(taskAbsolute, id);
    const receiptText = readTextFile(receiptAbsolute, `交付记录（${id}）`);
    let receipt: Receipt;
    try {
      receipt = parseReceipt(receiptText);
    } catch (error) {
      if (error instanceof FrontMatterError) {
        throw new ReviewInputError(
          `交付记录 front matter 无法解析（${id}）：${error.message}`,
          error.hint,
          receiptAbsolute,
        );
      }
      throw error;
    }

    tasks.push(
      buildReviewTaskFact({
        id,
        title: taskFact.title,
        taskPath: toPosixRelative(dir, taskAbsolute),
        receiptPath: toPosixRelative(dir, receiptAbsolute),
        receipt,
      }),
    );
  }

  const gateReportPath = join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  const gitState = readGitState(dir, gateReportPath);
  const pack: ReviewPack = {
    asOf: gitState?.head ?? 'unknown',
    tasks,
    gate: readGateFact(dir, gitState),
  };
  const markdown = renderReviewMarkdown(pack);

  if (options.outPath === undefined) return { pack, markdown };

  const outAbsolute = writeReviewFile(options.cwd, options.outPath, markdown, options.force);
  return { pack, markdown, outPath: outAbsolute };
}
