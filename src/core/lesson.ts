/**
 * 经验反馈与收录（lesson）的纯函数：回执「本次发现」解析、台账解析与渲染、
 * 内容哈希、晋级提案渲染。不读文件、不打印、不退出；错误用 LessonContentError 表达。
 *
 * 退出码由命令层/CLI 映射：内容不合规 → 1；读取/解析/用法 → 2。
 */

import { createHash } from 'node:crypto';
import { parseFrontMatter } from './frontmatter.ts';
import { findSection, splitSections } from './sections.ts';

/** 回执「## 本次发现」要求的六个字段，顺序即报错时的列举顺序。 */
export const LESSON_FIELDS = [
  '触发信号',
  '一句话结论',
  '证据',
  '适用范围',
  '失效条件',
  '复核日期',
] as const;

export type LessonField = (typeof LESSON_FIELDS)[number];

export interface LessonFinding {
  trigger: string;
  conclusion: string;
  evidence: string;
  scope: string;
  invalidation: string;
  reviewDate: string;
}

/**
 * 内容不合规（缺节、缺字段、缺收录日期、重复收录、ID 不存在）。
 * 命令层映射退出码 1；`path` 由命令层补上，供 stderr 展示。
 */
export class LessonContentError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'LessonContentError';
    this.hint = hint;
    this.path = path;
  }
}

/**
 * 内容冲突（同一发现重复收录）：仍是 `LessonContentError`（退出码 1），
 * 但 CLI 的 `--json` 错误码记为 `conflict`，与普通缺字段/缺节区分。
 */
export class LessonConflictError extends LessonContentError {
  constructor(message: string, hint: string, path?: string) {
    super(message, hint, path);
    this.name = 'LessonConflictError';
  }
}

/** 行首允许 `-` / `*` / `+` / 空白；字段名后允许中英文冒号。 */
const FIELD_LINE = /^\s*(?:[-*+]\s*)?([^：:\n]+?)\s*[：:]\s*(.*)$/;

/** 台账条目标题只认 `## L-数字` 或 `## OP-数字`；`###`、`## L-abc`、`## L-001x` 都不算。 */
const ENTRY_HEADING = /^##[ \t]+(L|OP)-(\d+)(?:[ \t]+(.*))?[ \t]*$/;

/** 台账条目前缀：项目库 `L-`，操作者库 `OP-`。 */
export type LessonIdPrefix = 'L' | 'OP';

export type LessonEntrySource = 'operator' | 'project';

const NO_UPDATE_TEXTS = new Set(['无', '无新增', '无新增经验']);

export interface ReceiptFindingNone {
  kind: 'none';
}

export interface ReceiptFinding {
  kind: 'finding';
  finding: LessonFinding;
  lastVerified: string;
  verifiedAgainst?: string;
}

export type LessonReceipt = ReceiptFindingNone | ReceiptFinding;

/** 去掉列表符号、标题与句末标点后仍有内容的行。 */
function meaningfulLines(content: string): string[] {
  const lines: string[] = [];
  for (const raw of content.split(/\r?\n/)) {
    let line = raw.trim();
    if (line === '') continue;
    if (/^#{1,6}\s/.test(line)) continue;
    line = line.replace(/^[-*+]\s+/, '').trim();
    line = line.replace(/[。．.;；!！]+$/, '').trim();
    if (line !== '') lines.push(line);
  }
  return lines;
}

/**
 * 解析回执的「## 本次发现」（标题按包含匹配）。
 *
 * front matter 缺失/未闭合抛 FrontMatterError（命令层转退出码 2）；
 * 缺节、缺字段、缺 last_verified 抛 LessonContentError（退出码 1）。
 * 节内容去空白后为 `无` / `无新增` / `无新增经验` 时返回 kind=none。
 */
export function parseLessonReceipt(text: string): LessonReceipt {
  const frontMatter = parseFrontMatter(text);
  const sections = splitSections(frontMatter.body, frontMatter.bodyStartLine);
  const section = findSection(sections, '本次发现');

  if (section === undefined) {
    throw new LessonContentError(
      '交付记录缺 ## 本次发现。',
      '在回执正文补「## 本次发现」，并按六个字段各写一行「- 字段：值」。',
    );
  }

  const contentLines = meaningfulLines(section.content);
  if (contentLines.length === 1) {
    const single = contentLines[0] ?? '';
    // 单行「无新增…」是最常见的空占位；仍只限单行，避免吞掉六字段正文。
    if (NO_UPDATE_TEXTS.has(single) || single.startsWith('无新增')) {
      return { kind: 'none' };
    }
  }

  const values: Partial<Record<LessonField, string>> = {};
  for (const line of section.lines) {
    const match = FIELD_LINE.exec(line);
    if (match === null) continue;
    const label = (match[1] ?? '').trim() as LessonField;
    if (!LESSON_FIELDS.includes(label)) continue;
    const value = (match[2] ?? '').trim();
    // 同一字段写多次时取第一处非空值；空值仍算缺字段。
    if (value !== '' && values[label] === undefined) values[label] = value;
  }

  const missing = LESSON_FIELDS.filter((field) => values[field] === undefined);
  if (missing.length > 0) {
    throw new LessonContentError(
      `本次发现缺字段：${missing.join('、')}。`,
      '按「- 字段：值」补齐六个字段；每个值都不能为空。',
    );
  }

  // 收录日期只取回执 front matter，不用当前时间；缺失要求回执补。
  const lastVerified = (frontMatter.fields['last_verified'] ?? '').trim();
  if (lastVerified === '') {
    throw new LessonContentError(
      '交付记录缺 front matter 的 last_verified。',
      '在回执 front matter 补 last_verified；收录日期只取回执日期，不取当前时间。',
    );
  }

  const finding: LessonFinding = {
    trigger: values['触发信号'] ?? '',
    conclusion: values['一句话结论'] ?? '',
    evidence: values['证据'] ?? '',
    scope: values['适用范围'] ?? '',
    invalidation: values['失效条件'] ?? '',
    reviewDate: values['复核日期'] ?? '',
  };
  const verifiedAgainst = (frontMatter.fields['verified_against'] ?? '').trim();

  return {
    kind: 'finding',
    finding,
    lastVerified,
    ...(verifiedAgainst !== '' ? { verifiedAgainst } : {}),
  };
}

/** 内容哈希：触发信号 + 一句话结论 + 证据（各去首尾空白，换行拼接）的 sha256 前 12 位。 */
export function contentHash(
  finding: Pick<LessonFinding, 'trigger' | 'conclusion' | 'evidence'>,
): string {
  const material = [finding.trigger, finding.conclusion, finding.evidence]
    .map((part) => part.trim())
    .join('\n');
  return createHash('sha256').update(material, 'utf8').digest('hex').slice(0, 12);
}

export interface LessonEntry {
  /** 三位补零的台账 ID，如 L-001 / OP-001。 */
  id: string;
  /** ID 前缀：项目库 L，操作者库 OP。 */
  prefix: LessonIdPrefix;
  /** 数字部分，用于排序与递增。 */
  number: number;
  status: string;
  conclusion: string;
  source: string;
  date: string;
  hash: string;
  trigger: string;
  evidence: string;
  scope: string;
  invalidation: string;
  reviewDate: string;
}

const ENTRY_KEYS: Record<string, keyof LessonEntry> = {
  状态: 'status',
  来源: 'source',
  收录日期: 'date',
  触发信号: 'trigger',
  一句话结论: 'conclusion',
  证据: 'evidence',
  适用范围: 'scope',
  失效条件: 'invalidation',
  复核日期: 'reviewDate',
  内容哈希: 'hash',
};

/**
 * 解析台账里的 `## L-数字` 块。只认 `## L-数字` 标题；
 * 块内只认 `- 字段：值`，未知字段忽略。标题里的结论作缺省值。
 */
export function parseLedger(text: string): LessonEntry[] {
  const entries: LessonEntry[] = [];
  let current:
    | {
        prefix: LessonIdPrefix;
        number: number;
        title: string;
        values: Partial<Record<keyof LessonEntry, string>>;
      }
    | undefined;

  const flush = (): void => {
    if (current === undefined) return;
    const value = (key: keyof LessonEntry): string => current?.values[key] ?? '';
    const { number, prefix } = current;
    entries.push({
      id: `${prefix}-${String(number).padStart(3, '0')}`,
      prefix,
      number,
      status: value('status') || 'CANDIDATE',
      conclusion: value('conclusion') || current.title,
      source: value('source'),
      date: value('date'),
      hash: value('hash'),
      trigger: value('trigger'),
      evidence: value('evidence'),
      scope: value('scope'),
      invalidation: value('invalidation'),
      reviewDate: value('reviewDate'),
    });
    current = undefined;
  };

  for (const line of text.split(/\r?\n/)) {
    const heading = ENTRY_HEADING.exec(line);
    if (heading !== null) {
      flush();
      const prefix = heading[1] as LessonIdPrefix;
      const number = Number(heading[2]);
      if (!Number.isSafeInteger(number)) continue;
      const title = (heading[3] ?? '').trim().replace(/^[·•・:：—–-]\s*/, '').trim();
      current = { prefix, number, title, values: {} };
      continue;
    }
    // 非条目 `##` 标题是块边界：后面的内容不得算进上一条目。
    if (/^##[ \t]/.test(line)) {
      flush();
      continue;
    }
    if (current === undefined) continue;
    const match = FIELD_LINE.exec(line);
    if (match === null) continue;
    const key = ENTRY_KEYS[(match[1] ?? '').trim()];
    if (key === undefined) continue;
    const value = (match[2] ?? '').trim();
    if (value !== '' && current.values[key] === undefined) current.values[key] = value;
  }
  flush();

  return entries;
}

/** 按 ID 升序排序（不改原数组）：操作者库 OP- 在前，项目库 L- 在后，各自按数字。 */
export function sortLedgerEntries<T extends LessonEntry>(entries: readonly T[]): T[] {
  const prefixRank = (entry: LessonEntry): number => (entry.prefix === 'OP' ? 0 : 1);
  return [...entries].sort(
    (left, right) =>
      prefixRank(left) - prefixRank(right) ||
      left.number - right.number ||
      (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
  );
}

/** 下一个 ID：同一前缀的已有最大值 + 1，三位补零；缺省前缀 L 保持旧行为。 */
export function nextLessonId(
  entries: readonly Pick<LessonEntry, 'number'>[],
  prefix: LessonIdPrefix = 'L',
): string {
  let max = 0;
  for (const entry of entries) {
    const entryPrefix =
      'prefix' in entry && typeof entry.prefix === 'string' ? entry.prefix : 'L';
    if (entryPrefix !== prefix) continue;
    if (Number.isSafeInteger(entry.number) && entry.number > max) max = entry.number;
  }
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

export const LEDGER_HEADER =
  '# 项目经验台账\n\n> 本文件由 `flow lesson add` 追加；每条状态默认 CANDIDATE，晋级后由人改状态。';

export const OPERATOR_LEDGER_HEADER =
  '# 操作者经验台账\n\n> 跨项目经验库，位于 `$FLOW_HOME/experience/ledger.md`；由 `flow lesson add`（默认 `--to=operator`）追加，状态默认 CANDIDATE。';

export interface LessonEntryInput {
  id: string;
  finding: LessonFinding;
  /** 回执路径，按调用方给的原文记录，不改成绝对路径。 */
  source: string;
  verifiedAgainst?: string;
  /** 收录日期，只来自回执 last_verified。 */
  date: string;
  hash: string;
}

/** 渲染一条台账条目；同一输入逐字一致，不写当前时间。 */
export function renderLessonEntry(input: LessonEntryInput): string {
  const verifiedAgainst = (input.verifiedAgainst ?? '').trim() || '未标注';
  return [
    `## ${input.id} · ${input.finding.conclusion}`,
    '- 状态：CANDIDATE',
    `- 来源：${input.source} @ ${verifiedAgainst}`,
    `- 收录日期：${input.date}`,
    `- 触发信号：${input.finding.trigger}`,
    `- 一句话结论：${input.finding.conclusion}`,
    `- 证据：${input.finding.evidence}`,
    `- 适用范围：${input.finding.scope}`,
    `- 失效条件：${input.finding.invalidation}`,
    `- 复核日期：${input.finding.reviewDate}`,
    `- 内容哈希：${input.hash}`,
  ].join('\n');
}

/**
 * 台账追加：保留已有全文，只在末尾补空行与条目；不存在/空文件时先写头部。
 * 只做字符串拼接，由命令层一次写入，避免留下半条。
 * `header` 缺省为项目台账表头；操作者库传 `OPERATOR_LEDGER_HEADER`。
 */
export function appendLessonEntry(
  existing: string | undefined,
  entryText: string,
  header: string = LEDGER_HEADER,
): string {
  const block = `${entryText.trimEnd()}\n`;
  if (existing === undefined || existing.trim() === '') {
    return `${header}\n\n${block}`;
  }
  let text = existing;
  if (!text.endsWith('\n')) text += '\n';
  if (!text.endsWith('\n\n')) text += '\n';
  return `${text}${block}`;
}

/** `lesson list` 的人类可读一行：`L-001  CANDIDATE  一句话结论`；带来源时加 `[operator] ` 前缀。 */
export function renderLedgerLine(
  entry: LessonEntry,
  source?: LessonEntrySource,
): string {
  const prefix = source === undefined ? '' : `[${source}] `;
  return `${prefix}${entry.id}  ${entry.status}  ${entry.conclusion}`;
}

export interface LedgerJsonEntry {
  id: string;
  status: string;
  conclusion: string;
  source: string;
  date: string;
  hash: string;
  /** 条目所在经验域；只在合并列表（默认 all / merge）时出现。 */
  sourceDomain?: LessonEntrySource;
}

/** `lesson list --json` 的成功契约：数组统一包进 `entries`，顶层冻结 `schemaVersion: 1`。 */
export interface LedgerJson {
  schemaVersion: 1;
  entries: LedgerJsonEntry[];
}

/**
 * `lesson list --json` 的固定字段；不额外输出解析中间态。
 * 传入的条目带 `sourceDomain` 时逐条输出（`--source=all`），否则保持旧字段。
 */
export function ledgerJson(
  entries: readonly (LessonEntry & { sourceDomain?: LessonEntrySource })[],
): LedgerJson {
  return {
    schemaVersion: 1,
    entries: entries.map((entry) => ({
      id: entry.id,
      status: entry.status,
      conclusion: entry.conclusion,
      source: entry.source,
      date: entry.date,
      hash: entry.hash,
      ...(entry.sourceDomain !== undefined ? { sourceDomain: entry.sourceDomain } : {}),
    })),
  };
}

/**
 * 启动包晋级提案（只生成 Markdown，不写启动包、不改台账状态）。
 * 项目库条目固定 E1_EVIDENCED（单项目证据）；操作者库条目标注「操作者经验库/跨项目证据」。
 * 作用域固定 GLOBAL、状态 PROPOSED。
 */
export function renderPromotionProposal(
  entry: LessonEntry,
  source: LessonEntrySource = 'project',
): string {
  const operator = source === 'operator';
  return [
    `# 启动包改进提案：${entry.conclusion}`,
    '',
    '## 候选条目',
    '',
    `- ID：${entry.id}`,
    ...(operator ? ['- 经验库：操作者经验库/跨项目证据'] : []),
    '- 成熟度：E1_EVIDENCED',
    '- 作用域：GLOBAL',
    '- 状态：PROPOSED',
    `- 来源：${entry.source}`,
    `- 触发信号：${entry.trigger}`,
    `- 一句话结论：${entry.conclusion}`,
    `- 证据：${entry.evidence}`,
    `- 适用范围：${entry.scope}`,
    `- 失效条件：${entry.invalidation}`,
    `- 复核日期：${entry.reviewDate}`,
    '',
    '## 边界',
    '',
    ...(operator
      ? [
          '- 跨项目证据：来自操作者经验库，可能横跨多个项目，但仍不等于已批准规则。',
          '- 需评审：写入启动包前由启动包维护者评审；本提案不自动修改启动包，也不改台账状态。',
        ]
      : [
          '- 单项目证据：仅来自单个项目，未做跨项目复现；成熟度停在 E1_EVIDENCED。',
          '- 未跨项目验证：不得当作强制规则或直接写入启动包，采用前需在本项目重新核验。',
          '- 需评审：写入启动包前由启动包维护者评审；本提案不自动修改启动包，也不改台账状态。',
        ]),
    '',
  ].join('\n');
}

/** `lesson suggest` 的检索条件；至少给一个非空项，由 CLI 校验。 */
export interface LessonSuggestQuery {
  role?: string;
  path?: string;
  tag?: string;
}

/** 检索条件拆出的查询词：均已小写、组内去重且保序。 */
export interface LessonSuggestWords {
  role: string[];
  path: string[];
  tag: string[];
}

/** 一条经验候选；字段与 `--json` 的 entries 元素逐字一致。 */
export interface LessonSuggestion {
  id: string;
  conclusion: string;
  scope: string;
  /** 命中原因，如“路径 src、core；角色 builder”。 */
  hit: string;
  score: number;
  /** 经验域：操作者库 / 项目台账 / 启动包通用经验。 */
  source?: 'operator' | 'project' | 'kit';
}

/** `lesson suggest` 的操作者库状态；缺失不是错误，但必须是可见状态。 */
export interface LessonSuggestOperatorStatus {
  state: 'ok' | 'missing';
  /** 操作者台账路径（`$FLOW_HOME/experience/ledger.md`）。 */
  path: string;
  /** 解析出的条目数；缺失时为 0。 */
  entries: number;
}

/** `--include-kit` 的启动包通用经验状态；异常必须是可见状态，不能静默当“无命中”。 */
export interface LessonSuggestKitStatus {
  state: 'ok' | 'unavailable';
  /** 启动包 `06-通用经验` 目录（绝对路径）；未配置时可能缺省。 */
  path?: string;
  /** README.md 路径；目录/配置不可用时可能缺省。 */
  readme?: string;
  /** README 条目表里解析出的条数。 */
  entries: number;
  /** state=unavailable 时的原因；可直接拼进警告。 */
  reason?: string;
}

/** `--include-kit` 时附加到 `--json` 的来源状态与警告（默认模式不出现）。 */
export interface LessonSuggestMeta {
  kit?: LessonSuggestKitStatus;
  /** 操作者库状态；默认两源合并时总是给出（缺失也要可见）。 */
  operator?: LessonSuggestOperatorStatus;
  warnings?: readonly string[];
}

export interface LessonSuggestJson {
  schemaVersion: 1;
  entries: LessonSuggestion[];
  limit: number;
  operator?: LessonSuggestOperatorStatus;
  includeKit?: true;
  kit?: LessonSuggestKitStatus;
  warnings?: string[];
}

function pushQueryWord(words: string[], raw: string): void {
  const word = raw.trim().toLowerCase();
  if (word !== '' && !words.includes(word)) words.push(word);
}

/**
 * 查询词（v0.1，简单可解释）：
 * - role：原词；
 * - path：按 `/`、`\`、`.` 切分出的非空片段；
 * - tag：原文 + 按空白/逗号切分；
 * 全部小写；组内去重保序，组间不去重（同一词计分只算一次）。
 */
export function suggestQueryWords(query: LessonSuggestQuery): LessonSuggestWords {
  const role: string[] = [];
  if (query.role !== undefined) pushQueryWord(role, query.role);

  const path: string[] = [];
  for (const part of (query.path ?? '').split(/[\\/.]/)) pushQueryWord(path, part);

  const tag: string[] = [];
  const rawTag = (query.tag ?? '').trim().toLowerCase();
  if (rawTag !== '') tag.push(rawTag);
  for (const part of (query.tag ?? '').split(/[\s,，]+/)) pushQueryWord(tag, part);

  return { role, path, tag };
}

/** 命中原因分组顺序固定为 路径 → 角色 → 标签（与任务书输出示例一致）。 */
const SUGGEST_GROUP_LABELS = {
  path: '路径',
  role: '角色',
  tag: '标签',
} as const;

interface ScoredText {
  score: number;
  hit: string;
}

/** 查询词在文本里的命中：同一个词跨分组只计 1 分；分组顺序固定为 路径 → 角色 → 标签。 */
function scoreText(text: string, words: LessonSuggestWords): ScoredText | undefined {
  const lowered = text.toLowerCase();
  const matched: LessonSuggestWords = { role: [], path: [], tag: [] };
  const counted = new Set<string>();
  let score = 0;

  for (const group of ['path', 'role', 'tag'] as const) {
    for (const word of words[group]) {
      if (!lowered.includes(word)) continue;
      matched[group].push(word);
      // 同一个词即使出现在多个分组里，也只给 1 分。
      if (!counted.has(word)) {
        counted.add(word);
        score += 1;
      }
    }
  }

  if (score === 0) return undefined;

  const parts: string[] = [];
  for (const group of ['path', 'role', 'tag'] as const) {
    const hits = matched[group];
    if (hits.length > 0) {
      parts.push(`${SUGGEST_GROUP_LABELS[group]} ${hits.join('、')}`);
    }
  }
  return { score, hit: parts.join('；') };
}

function matchSuggestion(
  entry: LessonEntry,
  words: LessonSuggestWords,
  source?: LessonEntrySource,
): { entry: LessonEntry; score: number; hit: string } | undefined {
  // 只检索已有字段 trigger/scope/conclusion；不把证据、来源、状态算进去。
  const text = [entry.trigger, entry.scope, entry.conclusion].join('\n');
  const scored = scoreText(text, words);
  if (scored === undefined) return undefined;
  const hit = source === undefined ? scored.hit : `${source}；${scored.hit}`;
  return { entry, score: scored.score, hit };
}

/**
 * 台账 → 候选经验：词出现即 1 分，同词只记一次。
 * 按 score 降序、数字 ID 升序；取前 limit（只读，不采用、不改台账）。
 * 传 `source` 时每条带经验域，hit 以 `operator` / `project` 开头标明来源。
 */
export function rankLessonSuggestions(
  entries: readonly LessonEntry[],
  query: LessonSuggestQuery,
  limit: number,
  source?: LessonEntrySource,
): LessonSuggestion[] {
  const words = suggestQueryWords(query);
  const scored: Array<{ entry: LessonEntry; score: number; hit: string }> = [];
  for (const entry of entries) {
    const match = matchSuggestion(entry, words, source);
    if (match !== undefined) scored.push(match);
  }
  scored.sort((left, right) => right.score - left.score || left.entry.number - right.entry.number);
  return scored.slice(0, Math.max(0, limit)).map(({ entry, score, hit }) => ({
    id: entry.id,
    conclusion: entry.conclusion,
    scope: entry.scope,
    hit,
    score,
    ...(source !== undefined ? { source } : {}),
  }));
}

/** 启动包 `06-通用经验/README.md` 条目表的一行（已去空白）。 */
export interface KitLessonEntry {
  id: string;
  topic: string;
  timing: string;
  maturity: string;
  /** README 中的行序（1 起），用于同分稳定排序。 */
  order: number;
}

const KIT_ENTRY_ID = /^LESSON-GEN-\d+$/;

/**
 * 解析启动包通用经验 README 的条目表。
 *
 * 只认含 `| LESSON-GEN-数字 | 主题 | 使用时机 | 成熟度/作用域 |` 的表格行；
 * 表头、分隔行、说明文字与非条目行忽略。重复 ID 只留第一行。
 * 纯函数：不读文件，坏行不抛错（由调用方用“解析出的条数”给可见状态）。
 */
export function parseKitExperienceTable(text: string): KitLessonEntry[] {
  const entries: KitLessonEntry[] = [];
  const seen = new Set<string>();

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;

    const trimmed = line.replace(/^\|/, '').replace(/\|$/, '');
    const cells = trimmed.split('|').map((cell) => cell.trim());
    if (cells.length < 4) continue;

    const id = cells[0] ?? '';
    if (!KIT_ENTRY_ID.test(id) || seen.has(id)) continue;
    const topic = cells[1] ?? '';
    if (topic === '') continue;
    seen.add(id);
    entries.push({
      id,
      topic,
      timing: cells[2] ?? '',
      maturity: cells[3] ?? '',
      order: entries.length + 1,
    });
  }

  return entries;
}

/** 通用库条目 → 候选经验；hit 固定以 `kit/06-通用经验` 开头标明来源。 */
export function rankKitSuggestions(
  entries: readonly KitLessonEntry[],
  query: LessonSuggestQuery,
  limit: number,
): LessonSuggestion[] {
  const words = suggestQueryWords(query);
  const scored: Array<{ entry: KitLessonEntry; score: number; hit: string }> = [];
  for (const entry of entries) {
    // 检索 主题/使用时机/成熟度/作用域/ID；id 也参与，便于按 LESSON-GEN-xxx 直接查。
    const text = [entry.topic, entry.timing, entry.maturity, entry.id].join('\n');
    const matched = scoreText(text, words);
    if (matched === undefined) continue;
    scored.push({
      entry,
      score: matched.score,
      hit: `kit/06-通用经验；${matched.hit}`,
    });
  }
  scored.sort((left, right) => right.score - left.score || left.entry.order - right.entry.order);
  return scored.slice(0, Math.max(0, limit)).map(({ entry, score, hit }) => ({
    id: entry.id,
    conclusion: entry.topic,
    scope:
      entry.maturity === ''
        ? entry.timing
        : entry.timing === ''
          ? entry.maturity
          : `${entry.maturity}；使用时机：${entry.timing}`,
    hit,
    score,
    source: 'kit',
  }));
}

function sourceRank(suggestion: LessonSuggestion): number {
  if (suggestion.source === 'operator') return 0;
  if (suggestion.source === 'kit') return 2;
  return 1;
}

/** 从 `L-002` / `OP-001` / `LESSON-GEN-013` 取数字部分；解析不到时排在后面。 */
function suggestionNumber(id: string): number {
  const match = /(\d+)$/.exec(id);
  if (match === null) return Number.MAX_SAFE_INTEGER;
  const value = Number(match[1]);
  return Number.isSafeInteger(value) ? value : Number.MAX_SAFE_INTEGER;
}

/** 一个经验域的候选集合；用于三源合并。 */
export interface LessonSuggestionGroup {
  source: 'operator' | 'project' | 'kit';
  suggestions: readonly LessonSuggestion[];
}

/**
 * 合并任意经验域候选：按分数降序；同分 operator → project → kit，再按数字 ID 升序。
 * 以 `source:id` 去重（各库内部重复由解析层先挡掉），最后统一截断 limit。
 */
export function mergeSuggestionGroups(
  groups: readonly LessonSuggestionGroup[],
  limit: number,
): LessonSuggestion[] {
  const merged: LessonSuggestion[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    for (const suggestion of group.suggestions) {
      const key = `${group.source}:${suggestion.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...suggestion, source: group.source });
    }
  }

  merged.sort(
    (left, right) =>
      right.score - left.score ||
      sourceRank(left) - sourceRank(right) ||
      suggestionNumber(left.id) - suggestionNumber(right.id) ||
      (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
  );
  return merged.slice(0, Math.max(0, limit));
}

/**
 * 合并项目库与通用库候选（旧签名，语义不变）：按分数降序；
 * 同分项目库优先，再按数字 ID 升序；`source:id` 去重，统一截断 limit。
 */
export function mergeLessonSuggestions(
  project: readonly LessonSuggestion[],
  kit: readonly LessonSuggestion[],
  limit: number,
): LessonSuggestion[] {
  return mergeSuggestionGroups(
    [
      { source: 'project', suggestions: project },
      { source: 'kit', suggestions: kit },
    ],
    limit,
  );
}

/** 人类可读两行：`L-002  分数 3  结论` + `  命中：…`。 */
export function renderLessonSuggestionLines(suggestion: LessonSuggestion): string[] {
  return [
    `${suggestion.id}  分数 ${suggestion.score}  ${suggestion.conclusion}`,
    `  命中：${suggestion.hit}`,
  ];
}

/**
 * `lesson suggest --json` 的固定对象：schemaVersion、entries 与 limit。
 *
 * `meta.operator` 存在时追加操作者库状态（默认两源合并必须可见，缺失也不是错误）；
 * `meta.kit` 存在时才追加 `includeKit`/`kit`，并在有警告时追加 `warnings`。
 * 既有字段不变，只增不删。
 */
export function lessonSuggestJson(
  suggestions: readonly LessonSuggestion[],
  limit: number,
  meta?: LessonSuggestMeta,
): LessonSuggestJson {
  const json: LessonSuggestJson = {
    schemaVersion: 1,
    entries: suggestions.map((suggestion) => ({
      id: suggestion.id,
      conclusion: suggestion.conclusion,
      scope: suggestion.scope,
      hit: suggestion.hit,
      score: suggestion.score,
      ...(suggestion.source !== undefined ? { source: suggestion.source } : {}),
    })),
    limit,
  };
  if (meta?.operator !== undefined) json.operator = meta.operator;
  if (meta?.kit !== undefined) {
    json.includeKit = true;
    json.kit = meta.kit;
  }
  if (meta?.warnings !== undefined && meta.warnings.length > 0) {
    json.warnings = [...meta.warnings];
  }
  return json;
}

/** 台账标题行：项目库与操作者库都接受；手写台账只要还有合法条目，也允许没有标准标题。 */
const LEDGER_TITLE_LINE = /^#[ \t]+(?:项目|操作者)?经验台账/m;

/**
 * 只读检索前的台账可用性检查：返回“损坏”原因，正常时 undefined。
 *
 * 只拦明显无法解释的台账（垃圾文本、重复 ID、NUL/替换字符）；
 * 字段级宽松与 list/promote 保持一致，不因缺字段判损坏。
 */
export function findLedgerDefect(text: string): string | undefined {
  const content = text.startsWith('\uFEFF') ? text.slice(1) : text;
  if (content.includes('\u0000')) return '内容含 NUL 字节，不是文本台账。';
  if (content.includes('\uFFFD')) return '内容含无法解码的替换字符（编码损坏）。';

  const entries = parseLedger(content);
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.id)) return `条目 ID 重复：${entry.id}。`;
    seen.add(entry.id);
  }

  if (content.trim() !== '' && entries.length === 0 && !LEDGER_TITLE_LINE.test(content)) {
    return '找不到台账标题「# 项目经验台账 / # 操作者经验台账」，也没有任何「## L-数字 / ## OP-数字」条目。';
  }
  return undefined;
}
