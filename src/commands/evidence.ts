/**
 * `evidence` command layer: copy evidence, compute sha256/size, read/write the index.
 *
 * Exit codes are mapped by the CLI:
 * - 0: registered / listed (including an empty index);
 * - 1: an evidence file with the same name exists and --force was not passed;
 * - 2: usage, missing source / source not a file, invalid date, empty topic,
 *   corrupt index, read/write failure.
 *
 * Writes only under `<dir>/docs/engineering/evidence/`; add copies the source
 * file (never moves it) and writes the index atomically via `<index>.tmp-*` plus
 * rename; if the index write fails after this run created the target file, that
 * file is removed. No stack traces.
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { withLock, LockError } from '../core/lock.ts';
import { createRunId } from '../core/run-log.ts';
import {
  EvidenceIndexError,
  buildEvidenceName,
  formatLocalDate,
  isValidDateString,
  normalizeTopic,
  parseEvidenceIndex,
  renderEvidenceLine,
  sha256Content,
  sortEvidenceEntries,
  upsertEvidenceEntry,
} from '../core/evidence.ts';
import type { EvidenceEntry } from '../core/evidence.ts';

export const EVIDENCE_RELATIVE = join('docs', 'engineering', 'evidence');

export class EvidenceInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'EvidenceInputError';
    this.hint = hint;
    this.path = path;
  }
}

/** Same-name evidence conflict (exit code 1, not an input error). */
export class EvidenceConflictError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'EvidenceConflictError';
    this.hint = hint;
    this.path = path;
  }
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = resolveFrom(cwd, dir ?? '.');
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new EvidenceInputError(
        'Project directory not found.',
        'Pass --dir with an existing project directory; relative paths resolve from the current directory.',
        absolute,
      );
    }
    throw new EvidenceInputError('Cannot read the project directory.', 'Check directory permissions and retry.', absolute);
  }
  if (!stats.isDirectory()) {
    throw new EvidenceInputError('Project path is not a directory.', '--dir must point at the project directory, not a file.', absolute);
  }
  return absolute;
}

/** Read the index; a missing file means an empty array (list's "no evidence", add's first registration). */
function readIndex(evidenceDir: string): EvidenceEntry[] {
  const indexPath = join(evidenceDir, 'index.json');
  let stats: Stats;
  try {
    stats = statSync(indexPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return [];
    throw new EvidenceInputError('Cannot read the evidence index.', 'Check the index path and permissions, then retry.', indexPath);
  }
  if (!stats.isFile()) {
    throw new EvidenceInputError(
      'Evidence index is not a regular file.',
      'index.json must be an array; the current path is not a file.',
      indexPath,
    );
  }

  let text: string;
  try {
    text = readFileSync(indexPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `Failed to read the evidence index${code === undefined ? '' : ` (${code})`}.`,
      'Check that the index is readable, then retry.',
      indexPath,
    );
  }

  try {
    return parseEvidenceIndex(text);
  } catch (error) {
    if (error instanceof EvidenceIndexError) {
      throw new EvidenceInputError(error.message, error.hint, indexPath);
    }
    throw error;
  }
}

function writeIndex(evidenceDir: string, entries: readonly EvidenceEntry[]): string {
  const indexPath = join(evidenceDir, 'index.json');
  try {
    mkdirSync(dirname(indexPath), { recursive: true });
  } catch {
    throw new EvidenceInputError(
      'Failed to create the evidence directory.',
      'Check that <project>/docs/engineering/evidence is writable, then retry.',
      indexPath,
    );
  }
  try {
    writeFileAtomic(indexPath, `${JSON.stringify(entries, null, 2)}\n`, { force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `Failed to write the evidence index${code === undefined ? '' : ` (${code})`}.`,
      'Check that the evidence directory is writable; the index was not updated.',
      indexPath,
    );
  }
  return indexPath;
}

function assertSourceFile(sourceAbsolute: string): Stats {
  let stats: Stats;
  try {
    stats = statSync(sourceAbsolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new EvidenceInputError(
        'Source file not found.',
        'Pass --from with an existing evidence file; relative paths resolve from the current directory.',
        sourceAbsolute,
      );
    }
    throw new EvidenceInputError('Cannot read the source file.', 'Check file permissions and retry.', sourceAbsolute);
  }
  if (!stats.isFile()) {
    throw new EvidenceInputError(
      'Source file is not a regular file.',
      '--from must point at a file, not a directory.',
      sourceAbsolute,
    );
  }
  return stats;
}

export interface EvidenceAddOptions {
  /** `--from` source file. */
  fromPath: string;
  /** `--topic` topic. */
  topic: string;
  /** `--date=YYYY-MM-DD`; defaults to today on the local machine. */
  date?: string;
  /** `--command` optional source command. */
  command?: string;
  /** `--dir`; defaults to the current directory. */
  dir?: string;
  /** `--force`: allow overwriting same-name evidence and updating the index. */
  force: boolean;
  /** `--break-lock`: remove a stale lock before writing; defaults to false. */
  breakLock?: boolean;
  /** `--no-wait`: fail immediately when the lock is held; defaults to a 2s wait. */
  noWait?: boolean;
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
}

export interface EvidenceAddResult {
  entry: EvidenceEntry;
  targetPath: string;
  indexPath: string;
  /** Whether an existing same-name evidence file was replaced. */
  replaced: boolean;
}

/**
 * Copy the source file to `<dir>/docs/engineering/evidence/<topic>-<date>.<ext>`,
 * compute sha256/size and update index.json (sorted by name, same-name replaced).
 *
 * Concurrency: the whole "read index - detect conflict - copy - write index" runs
 * inside `<index>.lock`, so two adds cannot read the old index and overwrite each
 * other. With `--force`, the old file is renamed to `.bak-<runId>` before copying
 * and removed after the index write succeeds; if the index write fails, the old
 * file is restored, so an overwrite is never unrecoverable.
 */
export function addEvidence(options: EvidenceAddOptions): EvidenceAddResult {
  const sourceAbsolute = resolveFrom(options.cwd, options.fromPath);
  assertSourceFile(sourceAbsolute);

  const date = options.date ?? formatLocalDate(new Date());
  if (!isValidDateString(date)) {
    throw new EvidenceInputError(
      `Date is not a valid YYYY-MM-DD: ${date}.`,
      'Pass --date=YYYY-MM-DD with a real date (e.g. 2026-10-25), or omit it to use today on the local machine.',
    );
  }

  const normalizedTopic = normalizeTopic(options.topic);
  if (normalizedTopic === '') {
    throw new EvidenceInputError(
      'Topic is empty after normalization.',
      '--topic must contain at least one non-whitespace, non-slash character; whitespace and slashes become -.',
    );
  }

  const extension = extname(sourceAbsolute);
  if (extension === '') {
    throw new EvidenceInputError(
      'Source file has no extension; cannot name it <topic>-<date>.<ext>.',
      'Use a source file with an extension, or save the source with one first.',
      sourceAbsolute,
    );
  }

  let command: string | undefined;
  if (options.command !== undefined) {
    command = options.command.trim();
    if (command === '') {
      throw new EvidenceInputError(
        '--command must not be an empty string.',
        'Remove --command, or write the command that produced this evidence.',
      );
    }
  }

  const dir = resolveProjectDir(options.cwd, options.dir);
  const evidenceDir = join(dir, EVIDENCE_RELATIVE);
  try {
    mkdirSync(evidenceDir, { recursive: true });
  } catch {
    throw new EvidenceInputError(
      'Failed to create the evidence directory.',
      'Check that <project>/docs/engineering/evidence is writable, then retry.',
      evidenceDir,
    );
  }

  const name = buildEvidenceName(normalizedTopic, date, sourceAbsolute);
  const targetPath = join(evidenceDir, name);
  const lockPath = join(evidenceDir, 'index.json.lock');
  const runId = createRunId();

  let content: Buffer;
  try {
    content = readFileSync(sourceAbsolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `Failed to read the source file${code === undefined ? '' : ` (${code})`}.`,
      'Check that the source file is readable, then retry.',
      sourceAbsolute,
    );
  }

  try {
    return withLock(
      lockPath,
      () => {
        const entries = readIndex(evidenceDir);
        const replaced = existsSync(targetPath);
        if (replaced && !options.force) {
          throw new EvidenceConflictError(
            'Evidence with the same name already exists.',
            'Add --force to overwrite and update the index, or choose another --topic/--date.',
            targetPath,
          );
        }

        let backupPath: string | undefined;
        if (replaced) {
          backupPath = `${targetPath}.bak-${runId}`;
          try {
            renameSync(targetPath, backupPath);
          } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            throw new EvidenceInputError(
              `Failed to back up the same-name evidence${code === undefined ? '' : ` (${code})`}.`,
              'Check that the evidence directory is writable; the old file was not overwritten.',
              targetPath,
            );
          }
        }

        try {
          copyFileSync(sourceAbsolute, targetPath);
        } catch (error) {
          if (backupPath !== undefined) {
            try {
              renameSync(backupPath, targetPath);
            } catch {
              // best effort: the hint below reflects the actual state.
            }
          }
          const code = (error as NodeJS.ErrnoException).code;
          throw new EvidenceInputError(
            `Failed to copy the evidence${code === undefined ? '' : ` (${code})`}.`,
            'Check that the evidence directory is writable; the index was not updated.',
            targetPath,
          );
        }

        const entry: EvidenceEntry = {
          name,
          sha256: sha256Content(content),
          size: content.byteLength,
          source: options.fromPath,
          ...(command !== undefined ? { command } : {}),
          date,
        };
        const updated = upsertEvidenceEntry(entries, entry);
        try {
          const indexPath = writeIndex(evidenceDir, updated);
          if (backupPath !== undefined) {
            try {
              rmSync(backupPath, { force: true });
            } catch {
              // best effort: a leftover .bak does not affect the index; verify ignores it as a regular file.
            }
          }
          return { entry, targetPath, indexPath, replaced };
        } catch (error) {
          if (backupPath !== undefined) {
            try {
              rmSync(targetPath, { force: true });
              renameSync(backupPath, targetPath);
            } catch {
              // best effort: the hint below reflects the actual state.
            }
          } else if (!replaced) {
            try {
              rmSync(targetPath, { force: true });
            } catch {
              // best effort: if it cannot be removed, the hint below asks for manual cleanup.
            }
          }
          if (error instanceof EvidenceInputError) {
            const hint = replaced
              ? 'The index was not updated; attempted to restore the previous same-name evidence. Check the file and index before retrying.'
              : existsSync(targetPath)
                ? 'The index was not updated; the file copied by this run could not be removed. Delete it manually and retry.'
                : 'The index was not updated; the evidence file copied by this run was removed. Fix the evidence directory permissions and retry.';
            throw new EvidenceInputError(error.message, hint, error.path);
          }
          throw error;
        }
      },
      { waitMs: options.noWait === true ? 0 : 2_000, breakStale: options.breakLock === true, command: 'evidence:add' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new EvidenceInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
}

export type EvidenceIssueKind = 'missing' | 'size' | 'sha256' | 'orphan';

export interface EvidenceIssue {
  kind: EvidenceIssueKind;
  name: string;
  detail: string;
}

export interface EvidenceVerifyOptions {
  dir?: string;
  cwd: string;
  /** `--fix`: drop index entries whose files are missing and re-register parseable orphans; never deletes files. */
  fix?: boolean;
  /** `--fix` only: whether to clear a stale lock. */
  breakLock?: boolean;
}

export interface EvidenceVerifyResult {
  indexPath: string;
  entries: number;
  issues: EvidenceIssue[];
  fixed: boolean;
  /** Number of repairs in this run (dropped missing entries + re-registered orphans); 0 without --fix. */
  fixedCount: number;
}

function specialEvidenceFile(name: string): boolean {
  return (
    name === 'index.json' ||
    name === 'gate-latest.json' ||
    name === 'runs.jsonl' ||
    name.endsWith('.lock') ||
    name.startsWith('index.json.tmp-') ||
    name.includes('.bak-')
  );
}

function collectEvidenceIssues(
  evidenceDir: string,
  entries: readonly EvidenceEntry[],
): { issues: EvidenceIssue[]; files: Set<string> } {
  const issues: EvidenceIssue[] = [];
  const files = new Set<string>();
  try {
    for (const item of readdirSync(evidenceDir, { withFileTypes: true })) {
      if (item.isFile()) files.add(item.name);
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `Failed to read the evidence directory${code === undefined ? '' : ` (${code})`}.`,
      'Check that the directory is readable, then retry.',
      evidenceDir,
    );
  }

  for (const entry of entries) {
    if (!files.has(entry.name)) {
      issues.push({ kind: 'missing', name: entry.name, detail: 'Index entry exists, file is missing' });
      continue;
    }
    let content: Buffer;
    try {
      content = readFileSync(join(evidenceDir, entry.name));
    } catch {
      issues.push({ kind: 'missing', name: entry.name, detail: 'Index entry exists, file is unreadable' });
      continue;
    }
    if (content.byteLength !== entry.size) {
      issues.push({
        kind: 'size',
        name: entry.name,
        detail: `File is ${content.byteLength} bytes, index says ${entry.size} bytes`,
      });
      continue;
    }
    if (sha256Content(content) !== entry.sha256) {
      issues.push({ kind: 'sha256', name: entry.name, detail: 'File sha256 does not match the index' });
    }
  }

  const known = new Set(entries.map((entry) => entry.name));
  for (const name of [...files].sort()) {
    if (specialEvidenceFile(name) || known.has(name)) continue;
    issues.push({ kind: 'orphan', name, detail: 'File exists but is not in the index' });
  }
  return { issues, files };
}

/**
 * Check index <-> file consistency; `--fix` performs only reversible repairs:
 * drop index entries whose files are missing and re-register
 * `<topic>-<date>.<ext>` orphans (source is recorded as `(recovered)`).
 * Hash/size mismatches are never silently "fixed": the entry stays and the
 * issue is still reported for a human to judge.
 */
export function verifyEvidence(options: EvidenceVerifyOptions): EvidenceVerifyResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const evidenceDir = join(dir, EVIDENCE_RELATIVE);
  const indexPath = join(evidenceDir, 'index.json');

  if (options.fix !== true) {
    const entries = readIndex(evidenceDir);
    const { issues } = collectEvidenceIssues(evidenceDir, entries);
    return { indexPath, entries: entries.length, issues, fixed: false, fixedCount: 0 };
  }

  try {
    return withLock(
      `${indexPath}.lock`,
      () => {
        const entries = readIndex(evidenceDir);
        const { issues, files } = collectEvidenceIssues(evidenceDir, entries);
        const kept = entries.filter((entry) => files.has(entry.name));
        const existing = new Set(kept.map((entry) => entry.name));
        let fixedCount = entries.length - kept.length;

        for (const issue of issues) {
          if (issue.kind !== 'orphan') continue;
          const match = /^(.*)-(\d{4}-\d{2}-\d{2})(\.[^.]+)$/.exec(issue.name);
          if (match === null) continue;
          const date = match[2];
          if (date === undefined) continue;
          try {
            const content = readFileSync(join(evidenceDir, issue.name));
            kept.push({
              name: issue.name,
              sha256: sha256Content(content),
              size: content.byteLength,
              source: '(recovered)',
              date,
            });
            existing.add(issue.name);
            fixedCount += 1;
          } catch {
            // Unreadable: keep the orphan issue; do not guess the content.
          }
        }

        // Remaining issues: hash/size mismatches, unparseable orphans, unreadable orphans.
        const remaining = issues.filter((issue) => {
          if (issue.kind === 'missing') return false;
          if (issue.kind === 'orphan') return !existing.has(issue.name);
          return true;
        });

        writeIndex(evidenceDir, sortEvidenceEntries(kept));
        return {
          indexPath,
          entries: kept.length,
          issues: remaining,
          fixed: true,
          fixedCount,
        };
      },
      { waitMs: 2_000, breakStale: options.breakLock === true, command: 'evidence:verify' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new EvidenceInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
}

export const DEFAULT_EVIDENCE_LIST_LIMIT = 100;

export interface EvidenceListOptions {
  /** `--dir`; defaults to the current directory. */
  dir?: string;
  /** Maximum entries to return; defaults to 100. */
  limit?: number;
  /** `--all`: no truncation; wins over limit when both are given. */
  all?: boolean;
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
}

export interface EvidenceListResult {
  /** Entries after truncation (sorted by name ascending). */
  entries: EvidenceEntry[];
  indexPath: string;
  /** Whether the index file exists; entries is empty when it does not. */
  exists: boolean;
  /** Total before truncation. */
  total: number;
  /** Whether the result was truncated by limit/the default cap. */
  truncated: boolean;
}

export function listEvidence(options: EvidenceListOptions): EvidenceListResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const evidenceDir = join(dir, EVIDENCE_RELATIVE);
  const indexPath = join(evidenceDir, 'index.json');
  const exists = existsSync(indexPath);
  const all = readIndex(evidenceDir);
  const limit = options.all === true ? all.length : (options.limit ?? DEFAULT_EVIDENCE_LIST_LIMIT);
  const entries = all.slice(0, Math.max(0, limit));
  return {
    entries,
    indexPath,
    exists,
    total: all.length,
    truncated: entries.length < all.length,
  };
}

export { renderEvidenceLine };
