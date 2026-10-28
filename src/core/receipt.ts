/**
 * 回执（输入 B）解析：front matter + 二级标题节 + 两类路径引用提取。纯函数。
 *
 * 回执新增的两节「## 自决记录」「## 需要人工复核」也在本模块收敛成一份判据，
 * `check-return`（warning）、`handoff`（Markdown 追加）、`review`（批次复核包）
 * 三个入口共用，避免各写一份“缺节/空节/无”的判定后悄悄漂移。
 */

import { isNoDiscoveryContent } from './experience.ts';
import { parseFrontMatter } from './frontmatter.ts';
import { findSection, hasSubstantiveContent, splitSections } from './sections.ts';
import type { Section } from './sections.ts';

export interface Receipt {
  /** front matter 之后的正文。 */
  body: string;
  bodyStartLine: number;
  frontMatter: Record<string, string>;
  frontMatterLines: Record<string, number>;
  sections: Section[];
}

export interface PathDeclaration {
  /** 反引号里的原文（可能带 `:line` 后缀）。 */
  raw: string;
  /** 去掉 `:line` 后缀后的路径，供 glob 比对。 */
  path: string;
  /** 在回执中的 1-based 行号。 */
  line: number;
}

export interface FileLineRef {
  /** 反引号里的原文，如 `src/cli.ts:42`。 */
  raw: string;
  path: string;
  line: number;
  /** 该引用在回执中的 1-based 行号。 */
  receiptLine: number;
}

/**
 * 解析回执；front matter 缺失/未闭合时抛 FrontMatterError，
 * 由命令层转成退出码 2。
 */
export function parseReceipt(text: string): Receipt {
  const frontMatter = parseFrontMatter(text);
  return {
    body: frontMatter.body,
    bodyStartLine: frontMatter.bodyStartLine,
    frontMatter: frontMatter.fields,
    frontMatterLines: frontMatter.fieldLines,
    sections: splitSections(frontMatter.body, frontMatter.bodyStartLine),
  };
}

export function findReceiptSection(receipt: Receipt, keyword: string): Section | undefined {
  return findSection(receipt.sections, keyword);
}

function stripLineSuffix(raw: string): string {
  const match = /^(.+?):\d+(?::\d+)?$/.exec(raw);
  return match ? (match[1] ?? raw) : raw;
}

const BACKTICK = /`([^`\n]+)`/g;

/** 代码围栏里的内容是示例/输出，不是正文内联引用。 */
function isFenceDelimiter(line: string): boolean {
  return /^\s{0,3}(?:```|~~~)/.test(line);
}

/** 从 `## 变更文件` 节提取反引号路径；节不存在时返回空数组。 */
export function extractChangedPaths(receipt: Receipt): PathDeclaration[] {
  const section = findReceiptSection(receipt, '变更文件');
  if (section === undefined) return [];

  const declarations: PathDeclaration[] = [];
  let inFence = false;
  for (let index = 0; index < section.lines.length; index += 1) {
    const line = section.lines[index] ?? '';
    if (isFenceDelimiter(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    for (const match of line.matchAll(BACKTICK)) {
      const raw = (match[1] ?? '').trim();
      if (raw === '') continue;
      declarations.push({
        raw,
        path: stripLineSuffix(raw),
        line: section.startLine + index + 1,
      });
    }
  }
  return declarations;
}

/**
 * 识别反引号里的 `path:line`（可选 `:col`）。
 * 要求路径含 `.` 或 `/`，避免把 `12:30` 之类的文本误判成引用。
 */
function parseFileLineRef(raw: string): { path: string; line: number } | undefined {
  const match = /^(.+?):(\d+)(?::\d+)?$/.exec(raw);
  if (!match) return undefined;
  const path = (match[1] ?? '').trim();
  const line = Number(match[2]);
  if (path === '' || /\s/.test(path)) return undefined;
  if (!path.includes('.') && !path.includes('/')) return undefined;
  if (path.includes('://')) return undefined;
  if (!Number.isSafeInteger(line)) return undefined;
  return { path, line };
}

/** 回执两节的标题关键字；按包含匹配，`## 自决记录（续）` 之类也算同一节。 */
export const SELF_DECISION_KEYWORD = '自决记录';
export const REVIEW_ITEM_KEYWORD = '需要人工复核';

/**
 * 复核节的三种状态：
 * - `missing`：回执里没有该节；
 * - `empty`：有节，但只有空行/子标题/占位符（没写“无”，也没写内容）；
 * - `present`：有实质条目，或显式写了“无/无新增…”。
 */
export type ReviewSectionState = 'missing' | 'empty' | 'present';

export interface ReviewSectionFact {
  /** 命中节的标题原文；缺节时为 null。 */
  title: string | null;
  state: ReviewSectionState;
  /** 节内原文（自由文本，可以是表格/列表）；缺节时为空串。 */
  content: string;
  /** 显式写“无/无新增…”（算已回答，不警告）。 */
  noChange: boolean;
  /** 去掉标题/列表符号后的实质行；`无` 之类占位不计入。 */
  items: string[];
}

export interface ReceiptReviewSections {
  selfDecisions: ReviewSectionFact;
  reviewItems: ReviewSectionFact;
}

/** 单行是否算实质内容：复用 sections 的占位清单，空行/子标题/“无”都不算。 */
function substantiveLine(line: string): string | undefined {
  let text = line.trim();
  if (text === '') return undefined;
  if (/^#{1,6}\s/.test(text)) return undefined;
  text = text.replace(/^[-*+]\s+/, '').trim();
  text = text.replace(/^\d+[.)]\s+/, '').trim();
  if (text === '') return undefined;
  return hasSubstantiveContent(text) ? text : undefined;
}

/** 节内逐条实质行（自由文本按行）；显式“无/无新增”不产生条目。 */
function reviewItemsOf(content: string): string[] {
  const items: string[] = [];
  for (const line of content.split(/\r?\n/)) {
    const item = substantiveLine(line);
    if (item !== undefined) items.push(item);
  }
  return items;
}

export function extractSectionFact(sections: readonly Section[], keyword: string): ReviewSectionFact {
  const section = findSection(sections, keyword);
  if (section === undefined) {
    return { title: null, state: 'missing', content: '', noChange: false, items: [] };
  }
  // “无/无新增…”是可接受的显式回答：有节、无实质条目，但不算空节。
  const noChange = isNoDiscoveryContent(section.content);
  const items = noChange ? [] : reviewItemsOf(section.content);
  return {
    title: section.title,
    state: noChange || items.length > 0 ? 'present' : 'empty',
    content: section.content,
    noChange,
    items,
  };
}

/** 从已解析的回执切节里取两节；check-return 与 review 共用。 */
export function extractReviewSections(sections: readonly Section[]): ReceiptReviewSections {
  return {
    selfDecisions: extractSectionFact(sections, SELF_DECISION_KEYWORD),
    reviewItems: extractSectionFact(sections, REVIEW_ITEM_KEYWORD),
  };
}

/**
 * 从 Markdown 原文取两节；handoff 扫 `交付-*.md` 时用。
 * front matter 缺失/损坏不失败，退化为扫描全文（与 `未验证` 扫描同口径）。
 */
export function parseReviewSections(text: string): ReceiptReviewSections {
  let body = text;
  let bodyStartLine = 1;
  try {
    const frontMatter = parseFrontMatter(text);
    body = frontMatter.body;
    bodyStartLine = frontMatter.bodyStartLine;
  } catch {
    // 交付记录可能没有 front matter；不因格式问题漏掉事实。
  }
  return extractReviewSections(splitSections(body, bodyStartLine));
}

/** 节内第一条实质行（跳过空行、子标题、列表符号与“无”之类占位）。 */
export function firstSubstantiveLine(content: string): string | undefined {
  for (const line of content.split(/\r?\n/)) {
    const item = substantiveLine(line);
    if (item !== undefined) return item;
  }
  return undefined;
}

/** 扫描整个正文，提取 `file:line` 引用（跳过代码围栏，去重）。 */
export function extractFileLineRefs(receipt: Receipt): FileLineRef[] {
  const lines = receipt.body.split(/\r?\n/);
  const refs: FileLineRef[] = [];
  const seen = new Set<string>();
  let inFence = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (isFenceDelimiter(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    for (const match of line.matchAll(BACKTICK)) {
      const raw = (match[1] ?? '').trim();
      const parsed = parseFileLineRef(raw);
      if (parsed === undefined) continue;
      const key = `${parsed.path}:${parsed.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({
        raw,
        path: parsed.path,
        line: parsed.line,
        receiptLine: receipt.bodyStartLine + index,
      });
    }
  }
  return refs;
}
