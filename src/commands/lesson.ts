/**
 * `lesson` 命令层：只做文件 IO 与编排；回执/台账解析、渲染在 `src/core/lesson.ts`。
 *
 * 退出码由 CLI 映射：
 * - 0：成功收录 / 无新增 / 列表 / 生成提案；
 * - 1：内容不合规（缺节、缺字段、缺 last_verified、重复收录、ID 不存在）；
 * - 2：用法、读取、解析（含无 front matter）或写入错误。
 * 不打印堆栈；`add` 在台账旁用 `<台账>.lock` 做重叠互斥，读全文 + 追加后原子写，
 * 失败不留下半条；`finally` 释放锁。
 */

import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import {
  LessonConflictError,
  LessonContentError,
  appendLessonEntry,
  contentHash,
  findLedgerDefect,
  ledgerJson,
  lessonSuggestJson,
  nextLessonId,
  parseLedger,
  parseLessonReceipt,
  rankLessonSuggestions,
  renderLedgerLine,
  renderLessonEntry,
  renderLessonSuggestionLines,
  renderPromotionProposal,
  sortLedgerEntries,
} from '../core/lesson.ts';
import type {
  LessonEntry,
  LessonSuggestQuery,
  LessonSuggestion,
} from '../core/lesson.ts';

export class LessonInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'LessonInputError';
    this.hint = hint;
    this.path = path;
  }
}

/** 台账默认位置：`<--dir>/docs/engineering/ledger/经验台账.md`。 */
export const DEFAULT_LEDGER_RELATIVE = join('docs', 'engineering', 'ledger', '经验台账.md');

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

interface LedgerOptions {
  /** `--ledger`；缺省时用 `<--dir>/docs/engineering/ledger/经验台账.md`。 */
  ledgerPath?: string;
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

function resolveLedgerPath(options: LedgerOptions): string {
  if (options.ledgerPath !== undefined) return resolveFrom(options.cwd, options.ledgerPath);
  const dir = resolveFrom(options.cwd, options.dir ?? '.');
  return join(dir, DEFAULT_LEDGER_RELATIVE);
}

function readReceiptText(absolutePath: string): string {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new LessonInputError(
        '交付记录不存在。',
        '用 --from 指向存在的交付记录 Markdown；相对路径按当前目录解析。',
        absolutePath,
      );
    }
    throw new LessonInputError('交付记录无法读取。', '确认文件权限后重试。', absolutePath);
  }
  if (!stats.isFile()) {
    throw new LessonInputError(
      '交付记录不是普通文件。',
      '--from 指向 Markdown 文件，不是目录。',
      absolutePath,
    );
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `读取交付记录失败${code === undefined ? '' : `（${code}）`}。`,
      '确认文件可读后重试。',
      absolutePath,
    );
  }
}

/** 读台账；不存在返回 undefined（调用方决定“无台账”的语义）。 */
function readLedgerText(absolutePath: string): string | undefined {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw new LessonInputError('台账无法读取。', '确认台账路径与权限后重试。', absolutePath);
  }
  if (!stats.isFile()) {
    throw new LessonInputError(
      '台账不是普通文件。',
      '--ledger 指向 Markdown 文件；默认台账是 docs/engineering/ledger/经验台账.md。',
      absolutePath,
    );
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `读取台账失败${code === undefined ? '' : `（${code}）`}。`,
      '确认台账可读后重试；本次未写入任何内容。',
      absolutePath,
    );
  }
}

/**
 * `suggest` 专用只读读取：严格 UTF-8 解码，坏字节算台账损坏（退出 2），
 * 不把替换字符当成可检索文本。不存在仍返回 undefined（由调用方输出“台账为空”）。
 */
function readLedgerTextStrict(absolutePath: string): string | undefined {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw new LessonInputError(
      '台账无法读取。',
      '确认台账路径与权限后重试；suggest 只读，不改台账。',
      absolutePath,
    );
  }
  if (!stats.isFile()) {
    throw new LessonInputError(
      '台账不是普通文件。',
      '台账应是 docs/engineering/ledger/经验台账.md 文件；suggest 只读，不创建或改写任何文件。',
      absolutePath,
    );
  }

  let bytes: Buffer;
  try {
    bytes = readFileSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `读取台账失败${code === undefined ? '' : `（${code}）`}。`,
      '确认台账可读后重试；suggest 只读，不改台账。',
      absolutePath,
    );
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new LessonInputError(
      '台账损坏：不是有效的 UTF-8 文本。',
      '用 UTF-8 重新保存台账后重试；suggest 只读，不改台账。',
      absolutePath,
    );
  }
}

/** 读全文 + 追加 + 一次写入；目录按需创建，失败时不留下半条。 */
function writeLedgerText(absolutePath: string, text: string): void {
  try {
    mkdirSync(dirname(absolutePath), { recursive: true });
  } catch {
    throw new LessonInputError(
      '台账目录创建失败。',
      '确认上级目录可写后重试；本次未写入。',
      absolutePath,
    );
  }
  try {
    writeFileAtomic(absolutePath, text, { force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `写台账失败${code === undefined ? '' : `（${code}）`}。`,
      '确认目录可写后重试；本次未写入半条。',
      absolutePath,
    );
  }
}

/**
 * 台账旁 `<台账>.lock` 的简易互斥：`openSync(..., 'wx')` 原子创建。
 * 锁只防重叠，不跨进程超时；已存在即 exit 2，由人确认后删锁。
 */
function acquireLedgerLock(absolutePath: string): () => void {
  const lockPath = `${absolutePath}.lock`;
  try {
    mkdirSync(dirname(absolutePath), { recursive: true });
  } catch {
    throw new LessonInputError(
      '台账目录创建失败。',
      '确认上级目录可写后重试；本次未写入。',
      absolutePath,
    );
  }

  let fd: number;
  try {
    fd = openSync(lockPath, 'wx');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new LessonInputError(
        '台账被锁定：可能另一个 lesson add 正在写。',
        `确认没有其他 add 在跑后删除锁文件：${lockPath}；本次未写入。`,
        lockPath,
      );
    }
    throw new LessonInputError(
      `创建台账锁失败${code === undefined ? '' : `（${code}）`}。`,
      '确认台账目录可写后重试；本次未写入。',
      lockPath,
    );
  }
  try {
    writeFileSync(fd, `${process.pid}\n`);
  } catch {
    // 锁文件内容只用于排查；写 PID 失败不改变“文件存在即已加锁”的语义。
  }
  try {
    closeSync(fd);
  } catch {
    // 锁已通过文件存在表达；关闭失败不影响后续删除。
  }

  return () => {
    try {
      unlinkSync(lockPath);
    } catch {
      // best effort：残留锁会让下一位用户收到 exit 2 与删除提示，不静默忽略写入。
    }
  };
}

function withContentPath(error: LessonContentError, path: string): LessonContentError {
  if (error.path !== undefined) return error;
  return new LessonContentError(error.message, error.hint, path);
}

export interface AddLessonOptions extends LedgerOptions {
  /** `--from` 交付记录 Markdown。 */
  fromPath: string;
}

export type AddLessonResult =
  | { kind: 'none' }
  | { kind: 'added'; id: string; conclusion: string; ledgerPath: string };

/**
 * 从回执收「本次发现」进台账。
 *
 * - 节内容为「无 / 无新增 / 无新增经验」→ kind=none，不创建台账；
 * - 缺节/缺字段/缺 last_verified/同内容哈希已存在 → LessonContentError（退出码 1）；
 * - 读取/front matter 解析失败 → LessonInputError（退出码 2）。
 */
export function addLesson(options: AddLessonOptions): AddLessonResult {
  const receiptAbsolute = resolveFrom(options.cwd, options.fromPath);
  const receiptText = readReceiptText(receiptAbsolute);

  let parsed: ReturnType<typeof parseLessonReceipt>;
  try {
    parsed = parseLessonReceipt(receiptText);
  } catch (error) {
    if (error instanceof FrontMatterError) {
      throw new LessonInputError(
        `交付记录格式错误：${error.message}`,
        error.hint,
        receiptAbsolute,
      );
    }
    if (error instanceof LessonContentError) throw withContentPath(error, receiptAbsolute);
    throw error;
  }

  if (parsed.kind === 'none') return { kind: 'none' };

  const ledgerAbsolute = resolveLedgerPath(options);
  // 锁的范围覆盖“读台账—判重—写台账”，避免两个 add 同时读到同一份旧台账后互相覆盖。
  const releaseLock = acquireLedgerLock(ledgerAbsolute);
  try {
    const existing = readLedgerText(ledgerAbsolute);
    const entries = existing === undefined ? [] : parseLedger(existing);

    const hash = contentHash(parsed.finding);
    const duplicate = entries.find((entry) => entry.hash === hash);
    if (duplicate !== undefined) {
      throw new LessonConflictError(
        `已收录：内容哈希 ${hash} 已在台账中（${duplicate.id}）。`,
        '同一发现不重复追加；要改内容请人工编辑台账。',
        ledgerAbsolute,
      );
    }

    const id = nextLessonId(entries);
    const entryText = renderLessonEntry({
      id,
      finding: parsed.finding,
      source: options.fromPath,
      ...(parsed.verifiedAgainst !== undefined
        ? { verifiedAgainst: parsed.verifiedAgainst }
        : {}),
      date: parsed.lastVerified,
      hash,
    });

    writeLedgerText(ledgerAbsolute, appendLessonEntry(existing, entryText));
    return {
      kind: 'added',
      id,
      conclusion: parsed.finding.conclusion,
      ledgerPath: ledgerAbsolute,
    };
  } finally {
    releaseLock();
  }
}

export interface ListLessonsOptions extends LedgerOptions {}

export interface ListLessonsResult {
  ledgerPath: string;
  /** 台账文件是否存在；不存在时 entries 为空、CLI 输出“台账为空”。 */
  exists: boolean;
  entries: LessonEntry[];
  /** 人类可读行，已按 ID 升序。 */
  lines: string[];
  /** `--json` 的 JSON 文本（单行，无缩进），已按 ID 升序。 */
  json: string;
}

export function listLessons(options: ListLessonsOptions): ListLessonsResult {
  const ledgerAbsolute = resolveLedgerPath(options);
  const existing = readLedgerText(ledgerAbsolute);
  if (existing === undefined) {
    return {
      ledgerPath: ledgerAbsolute,
      exists: false,
      entries: [],
      lines: [],
      json: JSON.stringify(ledgerJson([])),
    };
  }

  const entries = sortLedgerEntries(parseLedger(existing));
  return {
    ledgerPath: ledgerAbsolute,
    exists: true,
    entries,
    lines: entries.map((entry) => renderLedgerLine(entry)),
    json: JSON.stringify(ledgerJson(entries)),
  };
}

export interface SuggestLessonsOptions extends LedgerOptions {
  /** 至少一个非空检索条件；由 CLI 校验。 */
  query: LessonSuggestQuery;
  /** 正整数，由 CLI 校验。 */
  limit: number;
}

export interface SuggestLessonsResult {
  ledgerPath: string;
  /** 台账文件是否存在；不存在时 suggestions 为空、CLI 输出“台账为空”。 */
  exists: boolean;
  suggestions: LessonSuggestion[];
  /** 人类可读行（每条两行），按分数降序、ID 升序。 */
  lines: string[];
  /** `--json` 的 JSON 文本（单行，无缩进）。 */
  json: string;
  limit: number;
}

/**
 * 只读检索：读台账 → 检查损坏 → 按条件排名 → 取前 limit。
 * 不采用经验、不改台账、不写启动包；台账缺失不是错误（exit 0）。
 */
export function suggestLessons(options: SuggestLessonsOptions): SuggestLessonsResult {
  const ledgerAbsolute = resolveLedgerPath(options);
  const existing = readLedgerTextStrict(ledgerAbsolute);
  if (existing === undefined) {
    const suggestions: LessonSuggestion[] = [];
    return {
      ledgerPath: ledgerAbsolute,
      exists: false,
      suggestions,
      lines: [],
      json: JSON.stringify(lessonSuggestJson(suggestions, options.limit)),
      limit: options.limit,
    };
  }

  const defect = findLedgerDefect(existing);
  if (defect !== undefined) {
    throw new LessonInputError(
      `台账损坏：${defect}`,
      '人工修复台账后重试；suggest 只读，不改台账。',
      ledgerAbsolute,
    );
  }

  const suggestions = rankLessonSuggestions(parseLedger(existing), options.query, options.limit);
  return {
    ledgerPath: ledgerAbsolute,
    exists: true,
    suggestions,
    lines: suggestions.flatMap((suggestion) => renderLessonSuggestionLines(suggestion)),
    json: JSON.stringify(lessonSuggestJson(suggestions, options.limit)),
    limit: options.limit,
  };
}

export interface PromoteLessonOptions extends LedgerOptions {
  /** `--id`，如 L-001；必须与台账里的 ID 逐字一致。 */
  id: string;
  /** `--out`；给出时写文件，否则只返回 Markdown。 */
  outPath?: string;
  /** `--force`：允许覆盖已存在的 `--out`。 */
  force: boolean;
}

export interface PromoteLessonResult {
  id: string;
  markdown: string;
  /** 仅 `--out` 成功写入时存在，绝对路径。 */
  outPath?: string;
}

function formatAvailableIds(entries: readonly LessonEntry[]): string {
  if (entries.length === 0) return '无';
  return sortLedgerEntries(entries)
    .map((entry) => entry.id)
    .join('、');
}

function writeProposalFile(absolutePath: string, markdown: string, force: boolean): void {
  if (existsSync(absolutePath)) {
    let stats: Stats;
    try {
      stats = statSync(absolutePath);
    } catch {
      throw new LessonInputError(
        '无法检查输出路径。',
        '确认 --out 及上级目录可读后重试。',
        absolutePath,
      );
    }
    if (stats.isDirectory()) {
      throw new LessonInputError(
        '输出路径是目录，不是文件。',
        '--out 指向文件路径（含文件名）。',
        absolutePath,
      );
    }
    if (!force) {
      throw new LessonInputError(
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
    throw new LessonInputError(
      '输出目录不存在。',
      '先创建输出目录，或换一个 --out 路径。',
      absolutePath,
    );
  }
  if (!parentStats.isDirectory()) {
    throw new LessonInputError('输出目录不是目录。', '换一个 --out 路径。', absolutePath);
  }

  try {
    // 不带 --force 时用 'wx'：即使检查后被并行创建，也不会静默覆盖。
    writeFileSync(absolutePath, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new LessonInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        absolutePath,
      );
    }
    throw new LessonInputError(
      `写入提案失败${code === undefined ? '' : `（${code}）`}。`,
      '确认输出路径可写后重试；本次未修改已有文件。',
      absolutePath,
    );
  }
}

/**
 * 生成启动包晋级提案：读台账找 ID，渲染 Markdown，按需写 `--out`。
 * 不写启动包、不改台账状态；ID 不存在 → LessonContentError（退出码 1）。
 */
export function promoteLesson(options: PromoteLessonOptions): PromoteLessonResult {
  const ledgerAbsolute = resolveLedgerPath(options);
  const existing = readLedgerText(ledgerAbsolute);
  if (existing === undefined) {
    throw new LessonContentError(
      `台账里没有 ${options.id}：${ledgerAbsolute} 不存在。`,
      '先运行 flow lesson add 收录，或用 --ledger 指向正确的台账。',
      ledgerAbsolute,
    );
  }

  const entries = parseLedger(existing);
  const entry = entries.find((item) => item.id === options.id);
  if (entry === undefined) {
    throw new LessonContentError(
      `台账里没有 ${options.id}（现有：${formatAvailableIds(entries)}）。`,
      '用 flow lesson list 查看可用 ID；--id 需与台账逐字一致，如 L-001。',
      ledgerAbsolute,
    );
  }

  const markdown = renderPromotionProposal(entry);
  if (options.outPath === undefined) {
    return { id: entry.id, markdown };
  }

  const outAbsolute = resolveFrom(options.cwd, options.outPath);
  writeProposalFile(outAbsolute, markdown, options.force);
  return { id: entry.id, markdown, outPath: outAbsolute };
}
