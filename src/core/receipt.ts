/**
 * Receipt (input B) parsing: front matter + level-2 sections + path reference extraction. Pure functions.
 *
 * The receipt sections `## 自决记录` and `## 需要人工复核` are judged in one place here,
 * shared by `check-return` (warning), `handoff` (Markdown append) and `review` (batch review pack),
 * so missing/empty/none judgements cannot drift between entry points.
 */

import { isNoDiscoveryContent } from './experience.ts';
import { parseFrontMatter } from './frontmatter.ts';
import { findSection, hasSubstantiveContent, splitSections } from './sections.ts';
import type { Section } from './sections.ts';

export interface Receipt {
  /** Body after the front matter. */
  body: string;
  bodyStartLine: number;
  frontMatter: Record<string, string>;
  frontMatterLines: Record<string, number>;
  sections: Section[];
}

export interface PathDeclaration {
  /** Raw backtick content (may carry a `:line` suffix). */
  raw: string;
  /** Path without the `:line` suffix, used for glob matching. */
  path: string;
  /** 1-based line number in the receipt. */
  line: number;
}

export interface FileLineRef {
  /** Raw backtick content, e.g. `src/cli.ts:42`. */
  raw: string;
  path: string;
  line: number;
  /** 1-based line number of this reference in the receipt. */
  receiptLine: number;
}

/**
 * Parse a receipt; missing or unclosed front matter throws FrontMatterError,
 * which the command layer maps to exit code 2.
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

/** Fenced code blocks hold examples/output, not inline references. */
function isFenceDelimiter(line: string): boolean {
  return /^\s{0,3}(?:```|~~~)/.test(line);
}

/** Extract backtick paths from the `## 变更文件` section; empty when the section is absent. */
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
 * Detect `path:line` (optionally `:col`) inside backticks.
 * The path must contain `.` or `/` so text like `12:30` is not mistaken for a reference.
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

/** Heading keywords for the two receipt sections; substring matched, so `## 自决记录（续）` counts too. */
export const SELF_DECISION_KEYWORD = '自决记录';
export const REVIEW_ITEM_KEYWORD = '需要人工复核';

/**
 * Three states for a review section:
 * - `missing`: the receipt has no such section;
 * - `empty`: the section exists but holds only blank lines/subheadings/placeholders (no 无, no content);
 * - `present`: substantive items, or an explicit 无/无新增….
 */
export type ReviewSectionState = 'missing' | 'empty' | 'present';

export interface ReviewSectionFact {
  /** Heading text of the matched section; null when missing. */
  title: string | null;
  state: ReviewSectionState;
  /** Section body (free text, may be a table or list); empty when missing. */
  content: string;
  /** Explicit 无/无新增… (counts as answered, no warning). */
  noChange: boolean;
  /** Substantive lines after stripping headings and list markers; placeholders like `无` do not count. */
  items: string[];
}

export interface ReceiptReviewSections {
  selfDecisions: ReviewSectionFact;
  reviewItems: ReviewSectionFact;
}

/** Whether one line is substantive: reuses the sections placeholder list, so blanks/subheadings/无 do not count. */
function substantiveLine(line: string): string | undefined {
  let text = line.trim();
  if (text === '') return undefined;
  if (/^#{1,6}\s/.test(text)) return undefined;
  text = text.replace(/^[-*+]\s+/, '').trim();
  text = text.replace(/^\d+[.)]\s+/, '').trim();
  if (text === '') return undefined;
  return hasSubstantiveContent(text) ? text : undefined;
}

/** Substantive lines in a section (free text, one per line); an explicit 无/无新增 yields no items. */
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
  // 无/无新增… is an acceptable explicit answer: the section exists and is not empty.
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

/** Take the two review sections from parsed receipt sections; shared by check-return and review. */
export function extractReviewSections(sections: readonly Section[]): ReceiptReviewSections {
  return {
    selfDecisions: extractSectionFact(sections, SELF_DECISION_KEYWORD),
    reviewItems: extractSectionFact(sections, REVIEW_ITEM_KEYWORD),
  };
}

/**
 * Take the two sections from raw Markdown; used by handoff when scanning `交付-*.md`.
 * Missing or broken front matter does not fail; fall back to scanning the whole body (same as `未验证`).
 */
export function parseReviewSections(text: string): ReceiptReviewSections {
  let body = text;
  let bodyStartLine = 1;
  try {
    const frontMatter = parseFrontMatter(text);
    body = frontMatter.body;
    bodyStartLine = frontMatter.bodyStartLine;
  } catch {
    // Receipts may lack front matter; do not drop facts over a format issue.
  }
  return extractReviewSections(splitSections(body, bodyStartLine));
}

/** First substantive line in a section (skips blanks, subheadings, list markers and 无-like placeholders). */
export function firstSubstantiveLine(content: string): string | undefined {
  for (const line of content.split(/\r?\n/)) {
    const item = substantiveLine(line);
    if (item !== undefined) return item;
  }
  return undefined;
}

/** Scan the whole body for `file:line` references (skips code fences, deduplicates). */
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
