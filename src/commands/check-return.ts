/**
 * `check-return` 命令层：只做 IO 与编排；检查规则全在 `src/core/rules.ts`。
 * 输入问题抛 CheckReturnInputError，由 CLI 转成退出码 2（不打印堆栈）。
 */

import { readFileSync, realpathSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { NOT_IMPLEMENTED_NOTE, formatFindingLine, formatSummaryLine, summarize } from '../core/findings.ts';
import type { Finding, FindingsSummary } from '../core/findings.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import { normalizePath } from '../core/glob.ts';
import { parseReceipt } from '../core/receipt.ts';
import type { Receipt } from '../core/receipt.ts';
import { checkAll } from '../core/rules.ts';
import type { FileFact } from '../core/rules.ts';
import { TaskPackageError, parseTaskPackageCommon } from '../core/task-package.ts';
import type { TaskPackageCommon } from '../core/task-package.ts';

export interface CheckReturnOptions {
  taskPath: string;
  receiptPath: string;
  /** `--repo`，默认由 CLI 传当前目录。 */
  repo: string;
}

export interface CheckReturnData {
  ok: boolean;
  summary: FindingsSummary;
  findings: Finding[];
}

export interface CheckReturnResult {
  /** `--json` 只输出这个对象；警告不混进 stdout。 */
  data: CheckReturnData;
  warnings: string[];
}

export class CheckReturnInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'CheckReturnInputError';
    this.hint = hint;
    this.path = path;
  }
}

function readTextFile(filePath: string, label: string): string {
  const absolute = resolve(filePath);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new CheckReturnInputError(`${label}不存在。`, `用对应参数指向存在的文件；确认路径拼写。`, filePath);
    }
    throw new CheckReturnInputError(
      `无法读取${label}。`,
      '确认文件权限后重试；不要指向不可读的路径。',
      filePath,
    );
  }
  if (!stats.isFile()) {
    throw new CheckReturnInputError(`${label}不是普通文件。`, `把参数指向文件而不是目录。`, filePath);
  }
  try {
    return readFileSync(absolute, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new CheckReturnInputError(
      `读取${label}失败${code === undefined ? '' : `（${code}）`}。`,
      '确认文件可读后重试。',
      filePath,
    );
  }
}

function countLines(text: string): number {
  if (text === '') return 0;
  const newlines = text.split('\n').length - 1;
  return text.endsWith('\n') ? newlines : newlines + 1;
}

/**
 * 把相对 --repo 的引用解析为文件事实。
 * 以 --repo 的 realpath 为边界：先 realpathSync，再判是否仍在仓库内；
 * 越界直接返回 outside，不 stat、不读文件（符号链接不能成为逃逸通道）。
 */
function createFileFact(repoRealPath: string): (declaredPath: string) => FileFact {
  return (declaredPath: string): FileFact => {
    const normalized = normalizePath(declaredPath);
    if (
      normalized === '' ||
      normalized.startsWith('/') ||
      normalized === '..' ||
      normalized.startsWith('../')
    ) {
      return { state: 'outside' };
    }

    const absolute = resolve(repoRealPath, normalized);
    let actual: string;
    try {
      actual = realpathSync(absolute);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return { state: 'missing' };
      return {
        state: 'unreadable',
        reason: code ?? (error instanceof Error ? error.message : String(error)),
      };
    }

    const fromRepo = relative(repoRealPath, actual);
    if (fromRepo === '' || fromRepo === '..' || fromRepo.startsWith('../') || isAbsolute(fromRepo)) {
      return { state: 'outside' };
    }

    try {
      const stats = statSync(actual);
      if (!stats.isFile()) return { state: 'missing' };
      return { state: 'ok', lineCount: countLines(readFileSync(actual, 'utf8')) };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return { state: 'missing' };
      return {
        state: 'unreadable',
        reason: code ?? (error instanceof Error ? error.message : String(error)),
      };
    }
  };
}

function assertRepo(repoInput: string): string {
  const repo = resolve(repoInput);
  let stats: Stats;
  try {
    stats = statSync(repo);
  } catch {
    throw new CheckReturnInputError(
      '仓库目录不存在。',
      '用 --repo 指向存在且可读的目录（默认当前目录）。',
      repoInput,
    );
  }
  if (!stats.isDirectory()) {
    throw new CheckReturnInputError(
      '仓库路径不是目录。',
      '用 --repo 指向目录（默认当前目录）。',
      repoInput,
    );
  }
  try {
    return realpathSync(repo);
  } catch {
    throw new CheckReturnInputError(
      '仓库目录无法解析真实路径。',
      '确认 --repo 及其上级目录可读、可执行后重试。',
      repoInput,
    );
  }
}

/**
 * 读取任务包与回执、执行 9 条检查。
 * 退出码映射留给 CLI：0 无 error / 1 有 error / 2 输入问题（本函数抛错）。
 */
export function checkReturn(options: CheckReturnOptions): CheckReturnResult {
  const repo = assertRepo(options.repo);

  if (!/\.(md|markdown)$/i.test(options.receiptPath)) {
    throw new CheckReturnInputError(
      '回执不是 Markdown 文件。',
      '--receipt 需指向 .md 或 .markdown 文件。',
      options.receiptPath,
    );
  }

  const taskText = readTextFile(options.taskPath, '任务包');
  let task: TaskPackageCommon;
  let warnings: string[];
  try {
    const parsed = parseTaskPackageCommon(taskText);
    task = parsed.task;
    warnings = parsed.warnings;
  } catch (error) {
    if (error instanceof TaskPackageError) {
      throw new CheckReturnInputError(
        `任务包格式错误：${error.message}`,
        '按任务包顶层扁平模型修正 --task 文件：id、criteria[].id 必填，criteria 不得为空；旧 access.*/review.* 仍可读但会提示迁移。',
        options.taskPath,
      );
    }
    throw error;
  }

  const receiptText = readTextFile(options.receiptPath, '回执');
  let receipt: Receipt;
  try {
    receipt = parseReceipt(receiptText);
  } catch (error) {
    if (error instanceof FrontMatterError) {
      throw new CheckReturnInputError(
        `回执 front matter 无法解析：${error.message}`,
        error.hint,
        options.receiptPath,
      );
    }
    throw error;
  }

  const findings = checkAll({
    task,
    receipt,
    receiptPath: options.receiptPath,
    fileFact: createFileFact(repo),
  });
  const summary = summarize(findings);
  return {
    data: { ok: summary.errors === 0, summary, findings },
    warnings,
  };
}

export interface CheckReturnInputErrorReport {
  message: string;
  path?: string;
  hint: string;
}

/** 把输入错误摊平成可打印的三段（原因 / 路径 / 修法）。 */
export function describeInputError(error: CheckReturnInputError): CheckReturnInputErrorReport {
  const report: CheckReturnInputErrorReport = {
    message: error.message,
    hint: error.hint,
  };
  if (error.path !== undefined) report.path = error.path;
  return report;
}

/** 人类可读输出行；`--json` 时不使用。 */
export function renderCheckReturn(data: CheckReturnData): string[] {
  const lines: string[] = [];
  if (data.findings.length === 0) lines.push('check-return：通过（未发现形式问题）。');
  for (const finding of data.findings) lines.push(formatFindingLine(finding));
  lines.push(formatSummaryLine(data.summary));
  lines.push(NOT_IMPLEMENTED_NOTE);
  return lines;
}
