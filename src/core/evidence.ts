/**
 * Evidence filing (evidence) pure functions: topic normalization, date validation, naming,
 * sha256, and index parsing/sorting/rendering. No file IO, printing, or process exit.
 *
 * Index contract: `docs/engineering/evidence/index.json` is an array sorted by name ascending;
 * each entry is `{name, sha256, size, source, command?, date}`.
 */

import { createHash } from 'node:crypto';
import { extname } from 'node:path';

export interface EvidenceEntry {
  name: string;
  sha256: string;
  /** Size in bytes. */
  size: number;
  /** The source path exactly as the caller supplied it (relative stays relative). */
  source: string;
  /** Optional: the command that produced this evidence. */
  command?: string;
  date: string;
}

/** The index is corrupt or violates the contract; the command layer adds the path and maps it to exit 2. */
export class EvidenceIndexError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'EvidenceIndexError';
    this.hint = hint;
  }
}

const INDEX_HINT =
  'Fix or rebuild index.json: the top level must be an array; each entry needs a non-empty name/sha256/source/date and a non-negative integer size; command is optional.';

function fail(message: string): never {
  throw new EvidenceIndexError(message, INDEX_HINT);
}

/** Replace whitespace and slashes in topic with `-`, collapse runs of `-`, and trim leading/trailing `-`. */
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

/** YYYY-MM-DD for today in the local time zone; tests pass --date explicitly to stay reproducible. */
export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/** Strict YYYY-MM-DD that must be a real calendar date (leap years included). */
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

/** File name `<topic>-<date>.<ext>`; caller guarantees a normalized topic and a non-empty ext. */
export function buildEvidenceName(topic: string, date: string, sourcePath: string): string {
  return `${topic}-${date}${extname(sourcePath)}`;
}

/** Full sha256 in lowercase hex (64 characters). */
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
    return fail(`Evidence index entry ${index + 1}: ${key} must be a non-empty string.`);
  }
  return value;
}

/**
 * Parse and validate the index. Always throw EvidenceIndexError on error (never fall back to an empty array).
 * Unknown fields are ignored; command is kept only when present and valid.
 */
export function parseEvidenceIndex(text: string): EvidenceEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return fail(`Evidence index is not valid JSON: ${reason}`);
  }
  if (!Array.isArray(parsed)) return fail('Evidence index must be an array at the top level.');

  const entries: EvidenceEntry[] = [];
  for (let index = 0; index < parsed.length; index += 1) {
    const raw: unknown = parsed[index];
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      return fail(`Evidence index entry ${index + 1} must be an object.`);
    }
    const record = raw as Record<string, unknown>;
    const name = requireString(record, 'name', index);
    const sha256 = requireString(record, 'sha256', index);
    const source = requireString(record, 'source', index);
    const date = requireString(record, 'date', index);
    if (!isValidDateString(date)) {
      return fail(`Evidence index entry ${index + 1}: date must be a valid YYYY-MM-DD.`);
    }
    const size = record.size;
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) {
      return fail(`Evidence index entry ${index + 1}: size must be a non-negative integer.`);
    }

    const entry: EvidenceEntry = { name, sha256, size, source, date };
    if (Object.hasOwn(record, 'command')) {
      entry.command = requireString(record, 'command', index);
    }
    entries.push(entry);
  }

  return sortEvidenceEntries(entries);
}

/** Name ascending (code-unit comparison, independent of the runtime locale). */
export function sortEvidenceEntries(entries: readonly EvidenceEntry[]): EvidenceEntry[] {
  return [...entries].sort((left, right) => {
    if (left.name < right.name) return -1;
    if (left.name > right.name) return 1;
    return 0;
  });
}

/** Replace the entry with the same name, then sort by name: --force overwrite never duplicates entries. */
export function upsertEvidenceEntry(
  entries: readonly EvidenceEntry[],
  entry: EvidenceEntry,
): EvidenceEntry[] {
  return sortEvidenceEntries([...entries.filter((item) => item.name !== entry.name), entry]);
}

/** One human-readable line: `name  first8-of-sha256  size`. */
export function renderEvidenceLine(entry: EvidenceEntry): string {
  return `${entry.name}  ${entry.sha256.slice(0, 8)}  ${entry.size}`;
}
