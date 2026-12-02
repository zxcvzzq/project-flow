import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface IndexEntry {
  file: string;
  title: string;
}

export interface ScanOptions {
  /** Files left out of the index (README.md by default, so the index does not reference itself). */
  exclude?: string[];
}

/** Read Markdown files at one directory level: the first H1 becomes the title; fall back to the filename. */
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

/** Render an index table: file + title only; never invent summaries. */
export function renderIndex(entries: IndexEntry[]): string {
  const lines = ['| File | Title |', '|---|---|'];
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
 * Generate the index and optionally write it back. With --check, only `changed` matters and no
 * file is written. Writing back replaces the whole block; the caller places it where the doc says.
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
