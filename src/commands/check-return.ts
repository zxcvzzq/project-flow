/**
 * `check-return` 命令层：只做 IO 与编排；检查规则全在 `src/core/rules.ts`。
 * 输入问题抛 CheckReturnInputError，由 CLI 转成退出码 2（不打印堆栈）。
 */

import { readFileSync, realpathSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { NOT_IMPLEMENTED_NOTE, formatFindingLine, formatSummaryLine, summarize } from '../core/findings.ts';
import type { Finding, FindingsSummary } from '../core/findings.ts';
import {
  hasExperienceRecord,
  isNoDiscoveryContent,
  missingDiscoveryFields,
} from '../core/experience.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import { normalizePath } from '../core/glob.ts';
import {
  REVIEW_ITEM_KEYWORD,
  SELF_DECISION_KEYWORD,
  extractReviewSections,
  findReceiptSection,
  parseReceipt,
} from '../core/receipt.ts';
import type { Receipt, ReviewSectionFact } from '../core/receipt.ts';
import { checkAll } from '../core/rules.ts';
import type { FileFact } from '../core/rules.ts';
import {
  TaskPackageError,
  hasDocImpactDeclaration,
  parseTaskPackageJson,
} from '../core/task-package.ts';
import type { TaskPackageCommon } from '../core/task-package.ts';

export interface CheckReturnOptions {
  taskPath: string;
  receiptPath: string;
  /** `--repo`，默认由 CLI 传当前目录。 */
  repo: string;
  /** `--base=<ref>`；提供时用实际 git 改动执行 CR-12。 */
  base?: string;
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

const GIT_MAX_BUFFER = 10 * 1024 * 1024;

type GitTextResult = { ok: true; stdout: string } | { ok: false; reason: string };

/** 在指定目录跑 git；失败返回原因而不是打印/抛错（调用方决定 exit 2 的文案）。 */
function gitText(cwd: string, args: readonly string[]): GitTextResult {
  try {
    const stdout = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: GIT_MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return { ok: true, stdout };
  } catch (error) {
    const stderr = (error as { stderr?: unknown }).stderr;
    const reason =
      typeof stderr === 'string' && stderr.trim() !== ''
        ? stderr.trim()
        : ((error as NodeJS.ErrnoException).code ??
          (error instanceof Error ? error.message : String(error)));
    return { ok: false, reason };
  }
}

/** 只取错误首行：git 的 usage 提示可能有多行，不整段甩给用户。 */
function firstLine(text: string): string {
  return text.split(/\r?\n/)[0]?.trim() ?? '';
}

/** git 仓库根：git 返回的路径在 macOS 上常是 /private/var 规范路径，先 realpath 再比较。 */
function gitRootOf(repo: string): string | undefined {
  const result = gitText(repo, ['rev-parse', '--show-toplevel']);
  if (!result.ok) return undefined;
  const raw = result.stdout.trim();
  if (raw === '') return undefined;
  try {
    return realpathSync(raw);
  } catch {
    return resolve(raw);
  }
}

/** git 路径（相对仓库根）→ 相对 `--repo` 的 posix 路径；越出 --repo 或非法路径返回 undefined。 */
function toRepoRelativePath(repo: string, gitRoot: string, gitPath: string): string | undefined {
  const normalized = normalizePath(gitPath);
  if (
    normalized === '' ||
    normalized.startsWith('/') ||
    normalized === '..' ||
    normalized.startsWith('../')
  ) {
    return undefined;
  }
  const absolute = resolve(gitRoot, normalized);
  const fromRepo = relative(repo, absolute);
  if (
    fromRepo === '' ||
    fromRepo === '..' ||
    fromRepo.startsWith(`..${sep}`) ||
    isAbsolute(fromRepo)
  ) {
    return undefined;
  }
  return normalizePath(fromRepo.split(sep).join('/'));
}

/**
 * 解析 `git status --porcelain -z` 的记录：`XY path`；改名/复制记录后面还跟一个旧路径。
 * 用 -z 是为了拿到未转义的原始路径（中文/空格），仍属 porcelain 输出。
 */
function parsePorcelainPaths(output: string): string[] {
  const tokens = output.split('\0');
  const paths: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const record = tokens[index] ?? '';
    if (record.length < 4) continue;
    const status = record.slice(0, 2);
    paths.push(record.slice(3));
    if (status.includes('R') || status.includes('C')) index += 1;
  }
  return paths;
}

/** 回执在 `--repo` 内的相对路径；在仓库外或无法解析时返回 undefined。 */
function receiptRelativePath(repo: string, receiptPath: string): string | undefined {
  let absolute: string;
  try {
    absolute = realpathSync(resolve(receiptPath));
  } catch {
    absolute = resolve(receiptPath);
  }
  const fromRepo = relative(repo, absolute);
  if (
    fromRepo === '' ||
    fromRepo === '..' ||
    fromRepo.startsWith(`..${sep}`) ||
    isAbsolute(fromRepo)
  ) {
    return undefined;
  }
  return normalizePath(fromRepo.split(sep).join('/'));
}

/**
 * 实际改动 = `git diff --name-only <base>...HEAD` ∪ `git status --porcelain`
 * （`-uall` 展开未跟踪目录里的文件，`-z` 避免路径被转义）——含未跟踪。
 * 归一为相对 --repo 的 posix 路径并排序；排除回执自身与 .git。
 * 任何 git 读取失败都抛 CheckReturnInputError（CLI 映射 exit 2）。
 */
function readActualChangedPaths(repo: string, base: string, receiptPath: string): string[] {
  const gitRoot = gitRootOf(repo);
  if (gitRoot === undefined) {
    throw new CheckReturnInputError(
      '无法在 --repo 读取 git 仓库；--base 只能在 git 仓库内使用。',
      '在 git 仓库内运行，或用 --repo 指向 git 仓库目录；确认已安装 git 且仓库可读。',
      repo,
    );
  }

  const baseRevision = gitText(repo, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]);
  if (!baseRevision.ok) {
    throw new CheckReturnInputError(
      `--base 不是有效的 git 引用：${base}`,
      '用仓库里确实存在的提交、分支或标签，例如 --base=HEAD~1 或 --base=main。',
    );
  }

  const diff = gitText(repo, ['diff', '--name-only', '-z', `${base}...HEAD`]);
  if (!diff.ok) {
    const detail = firstLine(diff.reason);
    throw new CheckReturnInputError(
      `读取 git diff 失败，无法对照实际改动${detail === '' ? '' : `（${detail}）`}。`,
      '确认 --base 与 HEAD 有共同祖先，且 git 能正常读取仓库后重试。',
      repo,
    );
  }
  const status = gitText(repo, ['status', '--porcelain', '-uall', '-z']);
  if (!status.ok) {
    const detail = firstLine(status.reason);
    throw new CheckReturnInputError(
      `读取 git status 失败，无法对照实际改动${detail === '' ? '' : `（${detail}）`}。`,
      '确认 git 能正常读取索引与工作区后重试。',
      repo,
    );
  }

  const paths = new Set<string>();
  const collect = (gitPath: string): void => {
    const relativePath = toRepoRelativePath(repo, gitRoot, gitPath);
    if (relativePath !== undefined) paths.add(relativePath);
  };
  for (const gitPath of diff.stdout.split('\0')) collect(gitPath);
  for (const gitPath of parsePorcelainPaths(status.stdout)) collect(gitPath);

  const receipt = receiptRelativePath(repo, receiptPath);
  return [...paths]
    .filter((path) => path !== receipt && path !== '.git' && !path.startsWith('.git/'))
    .sort();
}

/**
 * 任务包是否留下“经验两库检索记录”：判据统一在 `src/core/experience.ts`。
 * 这里只负责把原始 JSON 的 `experience` 值传给共享纯函数；只给 warning，不改 findings。
 */
const EXPERIENCE_RECORD_WARNING =
  '警告：任务包没有 experience 记录（candidates/rejected/added/note 都为空或缺失）（缺少项目库/通用库经验检索记录）；派单前先用 lesson suggest 与启动包 06-通用经验 检索，把结论写进任务包。';

/**
 * 任务包没写 `doc_impact`：DOC-01 没有可核对的清单，只在 stderr 提醒。
 * 只走 warning：不改 findings/summary 与退出码；判据与 `brief` 共用同一个纯函数。
 */
const MISSING_DOC_IMPACT_WARNING =
  '警告：任务包没有 doc_impact（update/note 都缺失）；无法核对“声明要更新的文档是否出现在回执 ## 变更文件”（DOC-01 未执行）。该提醒不阻断、不改 findings/summary、不改退出码。';

/**
 * `## 本次发现` 不是 `lesson add` 可收录的六字段格式时提醒。
 * 与规则不同：只走 stderr warning，不进 findings、不改 summary/退出码。
 */
const DISCOVERY_FORMAT_WARNING =
  '警告：## 本次发现 不是六字段经验格式（触发信号/一句话结论/证据/适用范围/失效条件/复核日期）；lesson add 会失败。按「- 字段：值」每个字段一行改写；没有新增写“无新增”。';

/**
 * 回执缺「## 自决记录」/「## 需要人工复核」或该节为空时提醒。
 *
 * 判据在 `src/core/receipt.ts` 的 `extractReviewSections` 收敛，`review` / `handoff`
 * 共用同一份；“无/无新增…”算已回答（present），不警告。旧回执仍然可用：
 * 这里只追加 stderr warning，不改 findings/summary 与退出码，也不新增 CR 规则。
 */
function reviewSectionWarning(fact: ReviewSectionFact, keyword: string): string | undefined {
  if (fact.state === 'present') return undefined;
  const detail =
    fact.state === 'missing'
      ? `缺少「## ${keyword}」节（缺节）`
      : `「## ${keyword}」节为空（空节）`;
  const hint =
    keyword === SELF_DECISION_KEYWORD
      ? '子会话把中途的自主判断写进该节'
      : '把需要人拍板的点写进该节';
  return `警告：回执${detail}；${hint}，没有内容就写“无/无新增”。只是提示，不算 finding、不改 findings/summary/退出码。`;
}

/**
 * 读取任务包与回执、执行 11 条检查（10 条 CR + DOC-01）。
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
  let raw: Record<string, unknown>;
  try {
    const parsed = parseTaskPackageJson(taskText);
    task = parsed.task;
    warnings = parsed.warnings;
    raw = parsed.raw;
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

  let actualChangedPaths: string[] | undefined;
  if (options.base === undefined) {
    warnings.push('警告：未提供 --base，越界检查仅基于回执声明；实际改动可能漏报（范围受限）。');
  } else {
    actualChangedPaths = readActualChangedPaths(repo, options.base, options.receiptPath);
  }

  // 两条经验相关提醒都只走 warning（stderr），不改变 findings/summary 与退出码；
  // 放在迁移/范围受限警告之后，保持“先报输入/范围，再报经验格式”的顺序。
  if (!hasExperienceRecord(raw.experience)) warnings.push(EXPERIENCE_RECORD_WARNING);

  // 缺 doc_impact 时 DOC-01 无清单可查；与经验提醒一样只走 warning。
  if (!hasDocImpactDeclaration(task.docImpact)) warnings.push(MISSING_DOC_IMPACT_WARNING);

  // 六字段 warning 与 `lesson add` 的收录格式对齐：不是 finding，不改退出码。
  const discovery = findReceiptSection(receipt, '本次发现');
  if (
    discovery !== undefined &&
    !isNoDiscoveryContent(discovery.content) &&
    missingDiscoveryFields(discovery.content).length > 0
  ) {
    warnings.push(DISCOVERY_FORMAT_WARNING);
  }

  // 回执两节（自决记录 / 需要人工复核）缺失或为空：只给 warning，旧回执继续可用。
  const review = extractReviewSections(receipt.sections);
  for (const [fact, keyword] of [
    [review.selfDecisions, SELF_DECISION_KEYWORD],
    [review.reviewItems, REVIEW_ITEM_KEYWORD],
  ] as const) {
    const warning = reviewSectionWarning(fact, keyword);
    if (warning !== undefined) warnings.push(warning);
  }

  const findings = checkAll({
    task,
    receipt,
    receiptPath: options.receiptPath,
    fileFact: createFileFact(repo),
    ...(actualChangedPaths !== undefined ? { actualChangedPaths } : {}),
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
