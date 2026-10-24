import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface IndexEntry {
  file: string;
  title: string;
}

export interface ScanOptions {
  /** 不参与索引的文件（默认 README.md，避免索引引用自己） */
  exclude?: string[];
}

/** 只读一级目录下的 Markdown：取第一个 H1 当标题，取不到就用文件名。 */
export function scanEntries(dir: string, options: ScanOptions = {}): IndexEntry[] {
  const exclude = new Set(options.exclude ?? ['README.md']);
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((item) => item.isFile() && item.name.endsWith('.md') && !exclude.has(item.name))
    .map((item) => {
      const text = readFileSync(join(dir, item.name), 'utf8');
      const heading = text.match(/^#\s+(.+?)\s*$/m);
      return { file: item.name, title: heading ? heading[1] : basename(item.name, '.md') };
    })
    .sort((a, b) => a.file.localeCompare(b.file, 'zh-Hans-CN'));
  return entries;
}

function escapeCell(value: string): string {
  return value.replaceAll('|', '\\|');
}

/** 生成一张索引表：只写"文件 + 标题"，不编造摘要。 */
export function renderIndex(entries: IndexEntry[]): string {
  const lines = ['| 文件 | 标题 |', '|---|---|'];
  for (const entry of entries) {
    lines.push(`| [${escapeCell(entry.file)}](<${entry.file}>) | ${escapeCell(entry.title)} |`);
  }
  return `${lines.join('\n')}\n`;
}

export interface SyncResult {
  text: string;
  changed: boolean;
  exists: boolean;
}

/**
 * 生成索引并（可选）写回。--check 场景只看 changed，不写文件。
 * 写回是"整段替换"：调用方负责把结果放在文档的约定位置。
 */
export function syncIndex(
  dir: string,
  outputPath: string,
  options: { write?: boolean; exclude?: string[] } = {},
): SyncResult {
  const text = renderIndex(scanEntries(dir, { exclude: options.exclude }));
  const exists = existsSync(outputPath);
  const previous = exists ? readFileSync(outputPath, 'utf8') : '';
  const changed = previous.trim() !== text.trim();
  if (options.write && changed) writeFileSync(outputPath, text, 'utf8');
  return { text, changed, exists };
}
