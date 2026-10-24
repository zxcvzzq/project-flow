/**
 * Markdown 二级标题切节与“空/占位内容”判定。纯函数。
 */

export interface Section {
  title: string;
  /** 标题行在原文中的 1-based 行号。 */
  startLine: number;
  /** 本节最后一行在原文中的 1-based 行号。 */
  endLine: number;
  /** 标题之后、下一个二级标题之前的原始行。 */
  lines: string[];
  content: string;
}

const HEADING = /^##[ \t]+(.+?)[ \t]*$/;

/** 只按 `^## ` 切节；`###` 属于节内内容。 */
export function splitSections(body: string, bodyStartLine: number): Section[] {
  const lines = body.split(/\r?\n/);
  const sections: Section[] = [];

  let current: { title: string; startLine: number; lines: string[] } | undefined;
  const flush = (endIndex: number): void => {
    if (current === undefined) return;
    const content = current.lines.join('\n');
    sections.push({
      title: current.title,
      startLine: current.startLine,
      endLine: bodyStartLine + endIndex - 1,
      lines: current.lines,
      content,
    });
    current = undefined;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const match = HEADING.exec(lines[index] ?? '');
    if (match) {
      flush(index);
      current = {
        title: (match[1] ?? '').trim(),
        startLine: bodyStartLine + index,
        lines: [],
      };
      continue;
    }
    if (current !== undefined) current.lines.push(lines[index] ?? '');
  }
  flush(lines.length);

  return sections;
}

/** 标题按“包含”匹配：`未验证项与风险` 也能命中 `未验证`。 */
export function findSection(sections: readonly Section[], keyword: string): Section | undefined {
  return sections.find((section) => section.title.includes(keyword));
}

const PLACEHOLDERS = new Set([
  '无',
  '无。',
  '无未验证项',
  '无未验证项与风险',
  '无风险',
  '无新增未验证项',
  '-',
  '—',
  '——',
  'none',
  'n/a',
  'na',
  'nil',
]);

function meaningfulLine(line: string): boolean {
  let text = line.trim();
  if (text === '') return false;
  if (/^#{1,6}\s/.test(text)) return false;
  text = text.replace(/^[-*+]\s+/, '').trim();
  text = text.replace(/^\d+[.)]\s+/, '').trim();
  text = text.replace(/[。.!！;；]+$/, '').trim();
  if (text === '') return false;
  return !PLACEHOLDERS.has(text.toLowerCase());
}

/** 空行、子标题、`无` 之类的占位都不算实质内容。 */
export function hasSubstantiveContent(content: string): boolean {
  return content.split(/\r?\n/).some(meaningfulLine);
}
