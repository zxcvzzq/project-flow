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

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { withLock, LockError } from '../core/lock.ts';
import { ConfigError, loadFlowConfig } from '../core/config.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import { FlowHomeError, operatorLedgerPath, resolveFlowHome } from '../core/home.ts';
import { formatSensitiveHits, scanSensitiveFinding } from '../core/sanitize.ts';
import {
  LessonConflictError,
  LessonContentError,
  OPERATOR_LEDGER_HEADER,
  appendLessonEntry,
  contentHash,
  findLedgerDefect,
  ledgerJson,
  lessonSuggestJson,
  mergeSuggestionGroups,
  nextLessonId,
  parseKitExperienceTable,
  parseLedger,
  parseLessonReceipt,
  rankKitSuggestions,
  rankLessonSuggestions,
  renderLedgerLine,
  renderLessonEntry,
  renderLessonSuggestionLines,
  renderPromotionProposal,
  sortLedgerEntries,
} from '../core/lesson.ts';
import type {
  KitLessonEntry,
  LessonEntry,
  LessonEntrySource,
  LessonIdPrefix,
  LessonSuggestOperatorStatus,
  LessonSuggestKitStatus,
  LessonSuggestQuery,
  LessonSuggestion,
} from '../core/lesson.ts';

/** `lesson add` / `list` 的经验域；缺省 add 写操作者库，list 读全部。 */
export type LessonTarget = 'operator' | 'project';
export type LessonListSource = LessonTarget | 'all';

/** 操作者经验含疑似敏感信息：仍是内容错误（退出码 1），但不写台账。 */
export class LessonUnsafeError extends LessonContentError {
  constructor(message: string, hint: string, path?: string) {
    super(message, hint, path);
    this.name = 'LessonUnsafeError';
  }
}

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

/**
 * 操作者台账路径：`$FLOW_HOME/experience/ledger.md`。
 * FLOW_HOME 非法时转成 LessonInputError（退出码 2），不回落默认值、不建目录。
 */
function resolveOperatorLedgerPath(): string {
  try {
    return operatorLedgerPath(resolveFlowHome());
  } catch (error) {
    if (error instanceof FlowHomeError) {
      throw new LessonInputError(error.message, error.hint);
    }
    throw error;
  }
}

/** 操作者库的只读严格读取：缺失返回 undefined；坏编码/读取错误按读取错误（退出码 2）。 */
function readOperatorLedgerStrict(absolutePath: string): string | undefined {
  try {
    return readLedgerTextStrict(absolutePath);
  } catch (error) {
    if (error instanceof LessonInputError) {
      throw new LessonInputError(
        `操作者经验库不可读：${error.message}`,
        error.hint,
        absolutePath,
      );
    }
    throw error;
  }
}

/** 操作者库的普通读取（add/promote 用）：缺失 undefined，读取错误退出码 2。 */
function readOperatorLedgerText(absolutePath: string): string | undefined {
  return readLedgerText(absolutePath);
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

function withContentPath(error: LessonContentError, path: string): LessonContentError {
  if (error.path !== undefined) return error;
  return new LessonContentError(error.message, error.hint, path);
}

export interface AddLessonOptions extends LedgerOptions {
  /** `--from` 交付记录 Markdown。 */
  fromPath: string;
  /** `--to`：缺省 operator；project 保持旧行为。 */
  to?: LessonTarget;
  /** `--allow-unsafe`：操作者收录即使脱敏扫描命中仍继续写。 */
  allowUnsafe?: boolean;
  /** `--break-lock`：删除陈旧锁后再写；默认 false。 */
  breakLock?: boolean;
  /** `--no-wait`：锁被占用时立即失败；默认等待 2s。 */
  noWait?: boolean;
}

export type AddLessonResult =
  | { kind: 'none' }
  | {
      kind: 'added';
      id: string;
      conclusion: string;
      ledgerPath: string;
      source: LessonTarget;
      /** 非致命警告（`--allow-unsafe` 时提示“未脱敏，待复核”）；由 CLI 写 stderr。 */
      warnings?: string[];
    };

/**
 * 从回执收「本次发现」进经验库。
 *
 * - 默认写操作者库 `$FLOW_HOME/experience/ledger.md`（OP-xxx）；
 * - `--to=project` 写项目台账（L-xxx，保持旧行为）；
 * - 操作者收录前先做脱敏扫描，命中且无 `--allow-unsafe` → exit 1，不建目录/不写文件；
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

  // 显式 --ledger 且未给 --to 时按项目台账处理，保留旧用法；只有
  // --to=operator 与 --ledger 同时出现才冲突（不静默忽略 --ledger）。
  const to: LessonTarget =
    options.to ?? (options.ledgerPath !== undefined ? 'project' : 'operator');
  if (options.to === 'operator' && options.ledgerPath !== undefined) {
    throw new LessonInputError(
      '--ledger 只用于项目经验库，不能与 --to=operator 同时使用。',
      '写操作者库时不要给 --ledger；要写指定项目台账请加 --to=project。',
    );
  }

  const ledgerAbsolute =
    to === 'operator' ? resolveOperatorLedgerPath() : resolveLedgerPath(options);

  let warnings: string[] | undefined;
  if (to === 'operator') {
    const hits = scanSensitiveFinding(parsed.finding);
    if (hits.length > 0) {
      const lines = formatSensitiveHits(hits);
      if (options.allowUnsafe !== true) {
        throw new LessonUnsafeError(
          [`操作者经验含疑似敏感信息（${hits.length} 处），未收录：`, ...lines].join('\n'),
          '逐条脱敏后重试；确认内容可公开时加 --allow-unsafe（会打印「未脱敏，待复核」）。',
          ledgerAbsolute,
        );
      }
      warnings = [`警告：未脱敏，待复核（${hits.length} 处）；已按 --allow-unsafe 继续收录。`, ...lines];
    }
  }

  const prefix: LessonIdPrefix = to === 'operator' ? 'OP' : 'L';
  const header = to === 'operator' ? OPERATOR_LEDGER_HEADER : undefined;

  // 锁的范围覆盖“读台账—判重—写台账”，避免两个 add 同时读到同一份旧台账后互相覆盖。
  try {
    return withLock(
      `${ledgerAbsolute}.lock`,
      () => {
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

        const id = nextLessonId(entries, prefix);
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

        writeLedgerText(
          ledgerAbsolute,
          appendLessonEntry(existing, entryText, header),
        );
        return {
          kind: 'added',
          id,
          conclusion: parsed.finding.conclusion,
          ledgerPath: ledgerAbsolute,
          source: to,
          ...(warnings !== undefined ? { warnings } : {}),
        };
      },
      { waitMs: options.noWait === true ? 0 : 2_000, breakStale: options.breakLock === true, command: 'lesson:add' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new LessonInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
}

export const DEFAULT_LESSON_LIST_LIMIT = 100;

export interface ListLessonsOptions extends LedgerOptions {
  /** 最多返回条数；缺省 100。 */
  limit?: number;
  /** `--all`：不截断；与 limit 同时出现时 all 优先。 */
  all?: boolean;
  /** `--source`：operator / project / all；缺省 all。 */
  source?: LessonListSource;
}

/** 某个经验域的读取状态；缺失不是错误。 */
export interface LessonSourceStatus {
  path: string;
  exists: boolean;
  entries: number;
}

/** 列表条目附带经验域，人类输出加 `[operator]` / `[project]` 前缀。 */
export interface ListedLessonEntry extends LessonEntry {
  sourceDomain: LessonEntrySource;
}

export interface ListLessonsResult {
  /** 项目台账路径（兼容旧字段）；`--source=operator` 时仍给出默认项目路径。 */
  ledgerPath: string;
  /** 项目台账是否存在（兼容旧字段）。 */
  exists: boolean;
  /** 截断后的条目（操作者 OP- 在前，项目 L- 在后）。 */
  entries: ListedLessonEntry[];
  /** 人类可读行，已按 ID 升序，带 `[source]` 前缀。 */
  lines: string[];
  /** `--json` 的 JSON 文本（单行，无缩进），已按 ID 升序。 */
  json: string;
  /** 截断前总数。 */
  total: number;
  /** 是否因 limit/默认上限截断。 */
  truncated: boolean;
  operator: LessonSourceStatus;
  project: LessonSourceStatus;
}

export function listLessons(options: ListLessonsOptions): ListLessonsResult {
  const source: LessonListSource = options.source ?? 'all';
  const ledgerAbsolute = resolveLedgerPath(options);
  const needsOperator = source !== 'project';
  const operatorAbsolute = needsOperator ? resolveOperatorLedgerPath() : '';

  const projectText =
    source === 'operator' ? undefined : readLedgerText(ledgerAbsolute);
  const operatorText =
    needsOperator ? readOperatorLedgerText(operatorAbsolute) : undefined;

  const projectEntries = projectText === undefined ? [] : parseLedger(projectText);
  const operatorEntries = operatorText === undefined ? [] : parseLedger(operatorText);

  const annotated: ListedLessonEntry[] = [
    ...operatorEntries.map((entry) => ({ ...entry, sourceDomain: 'operator' as const })),
    ...projectEntries.map((entry) => ({ ...entry, sourceDomain: 'project' as const })),
  ];
  const allEntries = sortLedgerEntries(annotated);
  const limit =
    options.all === true
      ? allEntries.length
      : (options.limit ?? DEFAULT_LESSON_LIST_LIMIT);
  const entries = allEntries.slice(0, Math.max(0, limit));
  const truncated = entries.length < allEntries.length;
  return {
    ledgerPath: ledgerAbsolute,
    exists: projectText !== undefined,
    entries,
    lines: entries.map((entry) => renderLedgerLine(entry, entry.sourceDomain)),
    json: JSON.stringify({ ...ledgerJson(entries), total: allEntries.length, truncated }),
    total: allEntries.length,
    truncated,
    operator: {
      path: operatorAbsolute,
      exists: operatorText !== undefined,
      entries: operatorEntries.length,
    },
    project: {
      path: ledgerAbsolute,
      exists: projectText !== undefined,
      entries: projectEntries.length,
    },
  };
}

export interface SuggestLessonsOptions extends LedgerOptions {
  /** 至少一个非空检索条件；由 CLI 校验。 */
  query: LessonSuggestQuery;
  /** 正整数，由 CLI 校验。 */
  limit: number;
  /** `--include-kit`：同时检索 `.flow.json` 的 `kit.path/06-通用经验`；默认 false。 */
  includeKit?: boolean;
}

export interface SuggestLessonsResult {
  /** 项目台账路径。 */
  ledgerPath: string;
  /** 项目台账文件是否存在；不存在时 suggestions 可能仍来自操作者库。 */
  exists: boolean;
  suggestions: LessonSuggestion[];
  /** 人类可读行（每条两行），按分数降序、ID 升序。 */
  lines: string[];
  /** `--json` 的 JSON 文本（单行，无缩进）。 */
  json: string;
  limit: number;
  /** 非致命警告（含 `--include-kit` 时的通用库状态）；由 CLI 写 stderr。 */
  warnings: string[];
  /** 操作者库状态；缺失是可见状态，不是错误。 */
  operator: LessonSuggestOperatorStatus;
  /** 仅 `--include-kit` 时存在。 */
  kit?: LessonSuggestKitStatus;
}

interface KitExperienceRead {
  status: LessonSuggestKitStatus;
  entries: KitLessonEntry[];
}

function unavailableKit(reason: string): KitExperienceRead {
  return { status: { state: 'unavailable', entries: 0, reason }, entries: [] };
}

/**
 * 只读读取启动包通用经验：`.flow.json` → `kit.path/06-通用经验/README.md`。
 *
 * 配置缺失/不可读、目录或 README 缺失都返回 `state=unavailable` 与原因，
 * 由调用方转成可见警告；不抛错、不创建文件、不写启动包。
 */
function readKitExperience(projectDir: string): KitExperienceRead {
  const configPath = join(projectDir, '.flow.json');
  let kitPath: string;
  try {
    kitPath = loadFlowConfig(projectDir).kit.path;
  } catch (error) {
    const reason = error instanceof ConfigError ? error.message : String(error);
    return unavailableKit(`无法读取 ${configPath}：${reason}`);
  }

  const kitRoot = isAbsolute(kitPath) ? kitPath : resolve(projectDir, kitPath);
  const kitDir = join(kitRoot, '06-通用经验');
  const readme = join(kitDir, 'README.md');

  let dirStats: Stats;
  try {
    dirStats = statSync(kitDir);
  } catch {
    return unavailableKit(`启动包通用经验目录不存在：${kitDir}`);
  }
  if (!dirStats.isDirectory()) {
    return unavailableKit(`启动包通用经验路径不是目录：${kitDir}`);
  }

  let readmeStats: Stats;
  try {
    readmeStats = statSync(readme);
  } catch {
    return unavailableKit(`启动包通用经验 README 不存在：${readme}`);
  }
  if (!readmeStats.isFile()) {
    return unavailableKit(`启动包通用经验 README 不是普通文件：${readme}`);
  }

  let text: string;
  try {
    text = readFileSync(readme, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return unavailableKit(`读取启动包通用经验 README 失败${code === undefined ? '' : `（${code}）`}：${readme}`);
  }

  const entries = parseKitExperienceTable(text);
  return {
    status: { state: 'ok', path: kitDir, readme, entries: entries.length },
    entries,
  };
}

/**
 * 只读检索：读台账 → 检查损坏 → 按条件排名 → 取前 limit。
 * `--include-kit` 时再读启动包 `06-通用经验`，两库合并后统一按 limit 截断。
 * 不采用经验、不改台账、不写启动包；台账/通用库缺失不是错误（exit 0），
 * 但通用库不可用必须给可见警告，不能静默当“无命中”。
 */
export function suggestLessons(options: SuggestLessonsOptions): SuggestLessonsResult {
  const ledgerAbsolute = resolveLedgerPath(options);
  const existing = readLedgerTextStrict(ledgerAbsolute);
  const operatorLedgerAbsolute = resolveOperatorLedgerPath();
  const operatorText = readOperatorLedgerStrict(operatorLedgerAbsolute);

  let projectEntries: LessonEntry[] = [];
  if (existing !== undefined) {
    const defect = findLedgerDefect(existing);
    if (defect !== undefined) {
      throw new LessonInputError(
        `台账损坏：${defect}`,
        '人工修复台账后重试；suggest 只读，不改台账。',
        ledgerAbsolute,
      );
    }
    projectEntries = parseLedger(existing);
  }

  let operatorEntries: LessonEntry[] = [];
  if (operatorText !== undefined) {
    const defect = findLedgerDefect(operatorText);
    if (defect !== undefined) {
      throw new LessonInputError(
        `操作者经验库损坏：${defect}`,
        '人工修复或删除操作者经验库后重试；suggest 只读，不改文件。',
        operatorLedgerAbsolute,
      );
    }
    operatorEntries = parseLedger(operatorText);
  }

  const operator: LessonSuggestOperatorStatus = {
    state: operatorText === undefined ? 'missing' : 'ok',
    path: operatorLedgerAbsolute,
    entries: operatorEntries.length,
  };

  const operatorSuggestions = rankLessonSuggestions(
    operatorEntries,
    options.query,
    options.limit,
    'operator',
  );
  const projectSuggestions = rankLessonSuggestions(
    projectEntries,
    options.query,
    options.limit,
    'project',
  );

  if (options.includeKit !== true) {
    const suggestions = mergeSuggestionGroups(
      [
        { source: 'operator', suggestions: operatorSuggestions },
        { source: 'project', suggestions: projectSuggestions },
      ],
      options.limit,
    );
    return {
      ledgerPath: ledgerAbsolute,
      exists: existing !== undefined,
      suggestions,
      lines: suggestions.flatMap((suggestion) => renderLessonSuggestionLines(suggestion)),
      json: JSON.stringify(lessonSuggestJson(suggestions, options.limit, { operator })),
      limit: options.limit,
      warnings: [],
      operator,
    };
  }

  const warnings: string[] = [];
  if (existing === undefined) {
    warnings.push(`警告：项目台账不存在（${ledgerAbsolute}）；本次检索操作者库与启动包通用经验。`);
  }

  const projectDir = resolveFrom(options.cwd, options.dir ?? '.');
  const kit = readKitExperience(projectDir);
  if (kit.status.state === 'unavailable') {
    warnings.push(
      `警告：未检索启动包通用经验（${kit.status.reason ?? '原因未知'}）；其他来源结果仍返回。`,
    );
  } else if (kit.entries.length === 0) {
    warnings.push(
      `警告：启动包 06-通用经验/README.md 未解析到条目（${kit.status.readme ?? ''}）；其他来源结果仍返回。`,
    );
  }

  const kitSuggestions = rankKitSuggestions(kit.entries, options.query, options.limit);
  const suggestions = mergeSuggestionGroups(
    [
      { source: 'operator', suggestions: operatorSuggestions },
      { source: 'project', suggestions: projectSuggestions },
      { source: 'kit', suggestions: kitSuggestions },
    ],
    options.limit,
  );
  return {
    ledgerPath: ledgerAbsolute,
    exists: existing !== undefined,
    suggestions,
    lines: suggestions.flatMap((suggestion) => renderLessonSuggestionLines(suggestion)),
    json: JSON.stringify(
      lessonSuggestJson(suggestions, options.limit, {
        operator,
        kit: kit.status,
        warnings,
      }),
    ),
    limit: options.limit,
    warnings,
    operator,
    kit: kit.status,
  };
}

export interface PromoteLessonOptions extends LedgerOptions {
  /** `--id`，如 L-001 / OP-001；必须与对应经验库里的 ID 逐字一致。 */
  id: string;
  /** `--out`；给出时写文件，否则只返回 Markdown。 */
  outPath?: string;
  /** `--force`：允许覆盖已存在的 `--out`。 */
  force: boolean;
}

export interface PromoteLessonResult {
  id: string;
  /** 提案来源经验域。 */
  source: LessonEntrySource;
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
  const operator = /^OP-\d+$/.test(options.id);
  if (operator && options.ledgerPath !== undefined) {
    throw new LessonInputError(
      '--ledger 只用于项目经验库；OP-xxx 固定读操作者经验库。',
      '去掉 --ledger，或把 --id 改成项目台账里的 L-xxx。',
    );
  }

  const source: LessonEntrySource = operator ? 'operator' : 'project';
  const ledgerAbsolute = operator ? resolveOperatorLedgerPath() : resolveLedgerPath(options);
  const existing = operator
    ? readOperatorLedgerText(ledgerAbsolute)
    : readLedgerText(ledgerAbsolute);
  if (existing === undefined) {
    const label = operator ? '操作者经验库' : '台账';
    throw new LessonContentError(
      `${label}里没有 ${options.id}：${ledgerAbsolute} 不存在。`,
      operator
        ? '先在操作者库收录该条目（默认 flow lesson add 写操作者库）。'
        : '先运行 flow lesson add --to=project 收录，或用 --ledger 指向正确的台账。',
      ledgerAbsolute,
    );
  }

  const entries = parseLedger(existing);
  const entry = entries.find((item) => item.id === options.id);
  if (entry === undefined) {
    const label = operator ? '操作者经验库' : '台账';
    throw new LessonContentError(
      `${label}里没有 ${options.id}（现有：${formatAvailableIds(entries)}）。`,
      operator
        ? '用 flow lesson list --source=operator 查看可用 ID；OP-xxx 需逐字一致。'
        : '用 flow lesson list --source=project 查看可用 ID；--id 需与台账逐字一致，如 L-001。',
      ledgerAbsolute,
    );
  }

  const markdown = renderPromotionProposal(entry, source);
  if (options.outPath === undefined) {
    return { id: entry.id, source, markdown };
  }

  const outAbsolute = resolveFrom(options.cwd, options.outPath);
  writeProposalFile(outAbsolute, markdown, options.force);
  return { id: entry.id, source, markdown, outPath: outAbsolute };
}
