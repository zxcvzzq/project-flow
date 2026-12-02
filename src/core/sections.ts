/**
 * Split Markdown by level-2 headings and detect empty/placeholder content. Pure functions.
 */

export interface Section {
  title: string;
  /** 1-based line number of the heading line in the source. */
  startLine: number;
  /** 1-based line number of the last line in this section. */
  endLine: number;
  /** Raw lines after the heading and before the next level-2 heading. */
  lines: string[];
  content: string;
}

const HEADING = /^##[ \t]+(.+?)[ \t]*$/;

/** Split only on `^## `; `###` stays inside a section. */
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

/** Match headings by substring: `未验证项与风险` also matches `未验证`. */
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

/** Blank lines, subheadings and placeholders like `无` are not substantive content. */
export function hasSubstantiveContent(content: string): boolean {
  return content.split(/\r?\n/).some(meaningfulLine);
}
