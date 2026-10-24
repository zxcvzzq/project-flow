/**
 * 证据归位（evidence）的纯函数：主题规范化、日期校验、命名、sha256、
 * 索引解析/排序/渲染。不读文件、不写文件、不打印、不退出。
 *
 * 索引契约：`docs/engineering/evidence/index.json` 是数组，按 name 升序；
 * 每项 `{name, sha256, size, source, command?, date}`。
 */

import { createHash } from 'node:crypto';
import { extname } from 'node:path';

export interface EvidenceEntry {
  name: string;
  sha256: string;
  /** 字节数。 */
  size: number;
  /** 调用方给出的源路径原文（相对路径保持相对）。 */
  source: string;
  /** 可选：产生该证据的命令。 */
  command?: string;
  date: string;
}

/** 索引损坏/格式不合契约；命令层补路径后映射为退出码 2。 */
export class EvidenceIndexError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'EvidenceIndexError';
    this.hint = hint;
  }
}

const INDEX_HINT =
  '修复或重建 index.json：顶层必须是数组，每项含非空 name/sha256/source/date、非负整数 size；command 可选。';

function fail(message: string): never {
  throw new EvidenceIndexError(message, INDEX_HINT);
}

/** topic 里的空白与斜杠替换为 `-`，合并连续 `-`，去掉首尾 `-`。 */
export function normalizeTopic(topic: string): string {
  return topic
    .trim()
    .replace(/[\s/\\]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 本机当天（本地时区）的 YYYY-MM-DD；测试显式传 --date 以保持可复现。 */
export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/** 严格 YYYY-MM-DD，且必须是真实存在的日期（含闰年）。 */
export function isValidDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : (MONTH_DAYS[month - 1] ?? 0);
  return day <= maxDay;
}

/** 文件名 `<topic>-<date>.<ext>`；调用方保证 topic 已规范化且 ext 非空。 */
export function buildEvidenceName(topic: string, date: string, sourcePath: string): string {
  return `${topic}-${date}${extname(sourcePath)}`;
}

/** sha256 全量十六进制（64 位小写）。 */
export function sha256Content(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex');
}

function requireString(
  record: Record<string, unknown>,
  key: string,
  index: number,
  allowEmpty = false,
): string {
  const value = record[key];
  if (typeof value !== 'string' || (!allowEmpty && value.trim() === '')) {
    return fail(`证据索引第 ${index + 1} 条的 ${key} 必须是非空字符串。`);
  }
  return value;
}

/**
 * 解析并校验索引。错误一律抛 EvidenceIndexError（不回落空数组）。
 * 未知字段忽略；command 只在存在且合法时保留。
 */
export function parseEvidenceIndex(text: string): EvidenceEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return fail(`证据索引不是合法 JSON：${reason}`);
  }
  if (!Array.isArray(parsed)) return fail('证据索引顶层必须是数组。');

  const entries: EvidenceEntry[] = [];
  for (let index = 0; index < parsed.length; index += 1) {
    const raw: unknown = parsed[index];
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      return fail(`证据索引第 ${index + 1} 条必须是对象。`);
    }
    const record = raw as Record<string, unknown>;
    const name = requireString(record, 'name', index);
    const sha256 = requireString(record, 'sha256', index);
    const source = requireString(record, 'source', index);
    const date = requireString(record, 'date', index);
    if (!isValidDateString(date)) {
      return fail(`证据索引第 ${index + 1} 条的 date 不是合法的 YYYY-MM-DD。`);
    }
    const size = record.size;
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) {
      return fail(`证据索引第 ${index + 1} 条的 size 必须是非负整数。`);
    }

    const entry: EvidenceEntry = { name, sha256, size, source, date };
    if (Object.hasOwn(record, 'command')) {
      entry.command = requireString(record, 'command', index);
    }
    entries.push(entry);
  }

  return sortEvidenceEntries(entries);
}

/** name 升序（按码元比较，不依赖运行环境 locale）。 */
export function sortEvidenceEntries(entries: readonly EvidenceEntry[]): EvidenceEntry[] {
  return [...entries].sort((left, right) => {
    if (left.name < right.name) return -1;
    if (left.name > right.name) return 1;
    return 0;
  });
}

/** 同 name 替换后按 name 排序：--force 覆盖不会产生重复条目。 */
export function upsertEvidenceEntry(
  entries: readonly EvidenceEntry[],
  entry: EvidenceEntry,
): EvidenceEntry[] {
  return sortEvidenceEntries([...entries.filter((item) => item.name !== entry.name), entry]);
}

/** 人类可读一行：`name  sha256前8  size`。 */
export function renderEvidenceLine(entry: EvidenceEntry): string {
  return `${entry.name}  ${entry.sha256.slice(0, 8)}  ${entry.size}`;
}
