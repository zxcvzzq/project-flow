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

/** 六字段名 → 结构化字段名。 */
const FINDING_KEYS: Record<LessonField, keyof LessonFinding> = {
  触发信号: 'trigger',
  一句话结论: 'conclusion',
  证据: 'evidence',
  适用范围: 'scope',
  失效条件: 'invalidation',
  复核日期: 'reviewDate',
};

/** 行首允许 `-` / `*` / `+` / 空白；字段名后允许中英文冒号。 */
const FIELD_LINE = /^\s*(?:[-*+]\s*)?([^：:\n]+?)\s*[：:]\s*(.*)$/;

/** 台账条目标题只认 `## L-数字`；`###`、`## L-abc`、`## L-001x` 都不算。 */
const ENTRY_HEADING = /^##[ \t]+L-(\d+)(?:[ \t]+(.*))?[ \t]*$/;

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
  /** 三位补零的台账 ID，如 L-001。 */
  id: string;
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
    | { number: number; title: string; values: Partial<Record<keyof LessonEntry, string>> }
    | undefined;

  const flush = (): void => {
    if (current === undefined) return;
    const value = (key: keyof LessonEntry): string => current?.values[key] ?? '';
    const number = current.number;
    entries.push({
      id: `L-${String(number).padStart(3, '0')}`,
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
      const number = Number(heading[1]);
      if (!Number.isSafeInteger(number)) continue;
      const title = (heading[2] ?? '').trim().replace(/^[·•・:：—–-]\s*/, '').trim();
      current = { number, title, values: {} };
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

/** 按数字 ID 升序排序（不改原数组）。 */
export function sortLedgerEntries(entries: readonly LessonEntry[]): LessonEntry[] {
  return [...entries].sort((left, right) => left.number - right.number);
}

/** 下一个 ID：已有最大值 + 1，三位补零。 */
export function nextLessonId(entries: readonly Pick<LessonEntry, 'number'>[]): string {
  let max = 0;
  for (const entry of entries) {
    if (Number.isSafeInteger(entry.number) && entry.number > max) max = entry.number;
  }
  return `L-${String(max + 1).padStart(3, '0')}`;
}

export const LEDGER_HEADER =
  '# 项目经验台账\n\n> 本文件由 `flow lesson add` 追加；每条状态默认 CANDIDATE，晋级后由人改状态。';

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
 */
export function appendLessonEntry(existing: string | undefined, entryText: string): string {
  const block = `${entryText.trimEnd()}\n`;
  if (existing === undefined || existing.trim() === '') {
    return `${LEDGER_HEADER}\n\n${block}`;
  }
  let text = existing;
  if (!text.endsWith('\n')) text += '\n';
  if (!text.endsWith('\n\n')) text += '\n';
  return `${text}${block}`;
}

/** `lesson list` 的人类可读一行：`L-001  CANDIDATE  一句话结论`。 */
export function renderLedgerLine(entry: LessonEntry): string {
  return `${entry.id}  ${entry.status}  ${entry.conclusion}`;
}

export interface LedgerJsonEntry {
  id: string;
  status: string;
  conclusion: string;
  source: string;
  date: string;
  hash: string;
}

/** `lesson list --json` 的成功契约：数组统一包进 `entries`，顶层冻结 `schemaVersion: 1`。 */
export interface LedgerJson {
  schemaVersion: 1;
  entries: LedgerJsonEntry[];
}

/** `lesson list --json` 的固定字段；不额外输出解析中间态。 */
export function ledgerJson(entries: readonly LessonEntry[]): LedgerJson {
  return {
    schemaVersion: 1,
    entries: entries.map((entry) => ({
      id: entry.id,
      status: entry.status,
      conclusion: entry.conclusion,
      source: entry.source,
      date: entry.date,
      hash: entry.hash,
    })),
  };
}

/**
 * 启动包晋级提案（只生成 Markdown，不写启动包、不改台账状态）。
 * 成熟度固定 E1_EVIDENCED（单项目证据）、作用域 GLOBAL、状态 PROPOSED。
 */
export function renderPromotionProposal(entry: LessonEntry): string {
  return [
    `# 启动包改进提案：${entry.conclusion}`,
    '',
    '## 候选条目',
    '',
    `- ID：${entry.id}`,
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
    '- 单项目证据：仅来自单个项目，未做跨项目复现；成熟度停在 E1_EVIDENCED。',
    '- 未跨项目验证：不得当作强制规则或直接写入启动包，采用前需在本项目重新核验。',
    '- 需评审：写入启动包前由启动包维护者评审；本提案不自动修改启动包，也不改台账状态。',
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
}

export interface LessonSuggestJson {
  schemaVersion: 1;
  entries: LessonSuggestion[];
  limit: number;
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

interface ScoredSuggestion {
  entry: LessonEntry;
  score: number;
  hit: string;
}

function matchSuggestion(
  entry: LessonEntry,
  words: LessonSuggestWords,
): ScoredSuggestion | undefined {
  // 只检索已有字段 trigger/scope/conclusion；不把证据、来源、状态算进去。
  const text = [entry.trigger, entry.scope, entry.conclusion].join('\n').toLowerCase();
  const matched: LessonSuggestWords = { role: [], path: [], tag: [] };
  const counted = new Set<string>();
  let score = 0;

  for (const group of ['path', 'role', 'tag'] as const) {
    for (const word of words[group]) {
      if (!text.includes(word)) continue;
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
  return { entry, score, hit: parts.join('；') };
}

/**
 * 台账 → 候选经验：词出现即 1 分，同词只记一次。
 * 按 score 降序、数字 ID 升序；取前 limit（只读，不采用、不改台账）。
 */
export function rankLessonSuggestions(
  entries: readonly LessonEntry[],
  query: LessonSuggestQuery,
  limit: number,
): LessonSuggestion[] {
  const words = suggestQueryWords(query);
  const scored: ScoredSuggestion[] = [];
  for (const entry of entries) {
    const match = matchSuggestion(entry, words);
    if (match !== undefined) scored.push(match);
  }
  scored.sort((left, right) => right.score - left.score || left.entry.number - right.entry.number);
  return scored.slice(0, Math.max(0, limit)).map(({ entry, score, hit }) => ({
    id: entry.id,
    conclusion: entry.conclusion,
    scope: entry.scope,
    hit,
    score,
  }));
}

/** 人类可读两行：`L-002  分数 3  结论` + `  命中：…`。 */
export function renderLessonSuggestionLines(suggestion: LessonSuggestion): string[] {
  return [
    `${suggestion.id}  分数 ${suggestion.score}  ${suggestion.conclusion}`,
    `  命中：${suggestion.hit}`,
  ];
}

/** `lesson suggest --json` 的固定对象：schemaVersion、entries 与 limit。 */
export function lessonSuggestJson(
  suggestions: readonly LessonSuggestion[],
  limit: number,
): LessonSuggestJson {
  return {
    schemaVersion: 1,
    entries: suggestions.map((suggestion) => ({
      id: suggestion.id,
      conclusion: suggestion.conclusion,
      scope: suggestion.scope,
      hit: suggestion.hit,
      score: suggestion.score,
    })),
    limit,
  };
}

/** 台账标题行；手写台账只要还有合法条目，也允许没有标准标题。 */
const LEDGER_TITLE_LINE = /^#[ \t]+项目经验台账/m;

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
  const seen = new Set<number>();
  for (const entry of entries) {
    if (seen.has(entry.number)) return `条目 ID 重复：${entry.id}。`;
    seen.add(entry.number);
  }

  if (content.trim() !== '' && entries.length === 0 && !LEDGER_TITLE_LINE.test(content)) {
    return '找不到台账标题「# 项目经验台账」，也没有任何「## L-数字」条目。';
  }
  return undefined;
}
