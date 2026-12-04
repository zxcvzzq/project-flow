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

/**
 * English headings are the primary engineering language. The Chinese keywords stay as
 * stable contract tokens for older receipts and for the current bilingual templates, so
 * both `## One-line result` and `## 一句话结果` resolve to the same section.
 */
const SECTION_ALIASES: Readonly<Record<string, readonly string[]>> = {
  '一句话结果': ['One-line result', 'Result'],
  '判据对照': ['Criteria matrix', 'Criteria'],
  '变更文件': ['Changed files', 'Changes'],
  '验证证据': ['Verification evidence', 'Evidence'],
  '未验证': ['Unverified'],
  '自决记录': ['Self-decisions'],
  '需要人工复核': ['Human review required'],
  '经验系统交付检查': ['Experience delivery check'],
  '本次发现': ['Findings'],
  '需要决定': ['Decisions required'],
};

/** Match headings by substring: `未验证项与风险` also matches `未验证`; English aliases resolve too. */
export function findSection(sections: readonly Section[], keyword: string): Section | undefined {
  const aliases = SECTION_ALIASES[keyword] ?? [];
  return sections.find((section) => [keyword, ...aliases].some((candidate) => section.title.includes(candidate)));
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
