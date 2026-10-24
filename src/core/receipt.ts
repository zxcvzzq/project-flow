/**
 * 回执（输入 B）解析：front matter + 二级标题节 + 两类路径引用提取。纯函数。
 */

import { parseFrontMatter } from './frontmatter.ts';
import { findSection, splitSections } from './sections.ts';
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
