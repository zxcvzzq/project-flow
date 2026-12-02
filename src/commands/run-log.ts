/**
 * Run-log IO layer: append, read, prune. Writes only
 * `<project>/docs/engineering/evidence/runs.jsonl` and makes no business decisions.
 *
 * - Append and prune both take `<log>.lock` so gate and prune never write at once;
 * - append uses appendFileSync (O_APPEND); prune uses a temp file + rename;
 * - bad lines do not block reads: an invalid count is returned and the command layer reports it;
 * - no stack traces; the CLI maps errors to error envelopes.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { withLock, LockError } from '../core/lock.ts';
import {
  RUN_LOG_RELATIVE,
  parseRunLog,
  pruneRunRecords,
  serializeRunLog,
} from '../core/run-log.ts';
import type { RunLogRecord } from '../core/run-log.ts';

export class RunLogInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'RunLogInputError';
    this.hint = hint;
    this.path = path;
  }
}

export function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = isAbsolute(dir ?? '.') ? (dir ?? '.') : resolve(cwd, dir ?? '.');
  let stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new RunLogInputError('Project directory does not exist.', 'Point --dir at an existing project directory.', absolute);
    }
    throw new RunLogInputError('Cannot read the project directory.', 'Check directory permissions, then retry.', absolute);
  }
  if (!stats.isDirectory()) {
    throw new RunLogInputError('Project path is not a directory.', '--dir must point to a project directory, not a file.', absolute);
  }
  return absolute;
}

export function runLogPath(projectDir: string): string {
  return join(projectDir, RUN_LOG_RELATIVE);
}

/**
 * Append one record. Returns the run-log path on success; a lock conflict or write failure
 * throws RunLogInputError. Append does not deduplicate: retrying the same runId leaves two
 * records, acceptable audit redundancy.
 */
export function appendRunRecord(projectDir: string, record: RunLogRecord): string {
  const path = runLogPath(projectDir);
  try {
    mkdirSync(dirname(path), { recursive: true });
    withLock(
      `${path}.lock`,
      () => {
        appendFileSync(path, serializeRunLog(record), 'utf8');
      },
      { waitMs: 2_000, command: `append:${record.command}` },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new RunLogInputError(error.message, error.hint, error.path);
    }
    const code = (error as NodeJS.ErrnoException).code;
    throw new RunLogInputError(
      `Failed to write the run log${code === undefined ? '' : ` (${code})`}.`,
      'Check that docs/engineering/evidence is writable, then retry; the gate report was written, the run log was not.',
      path,
    );
  }
  return path;
}

export interface ReadRunRecordsResult {
  path: string;
  exists: boolean;
  records: RunLogRecord[];
  invalid: number;
}

export function readRunRecords(projectDir: string): ReadRunRecordsResult {
  const path = runLogPath(projectDir);
  if (!existsSync(path)) return { path, exists: false, records: [], invalid: 0 };
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new RunLogInputError(
      `Failed to read the run log${code === undefined ? '' : ` (${code})`}.`,
      'Check that the run log is readable, then retry.',
      path,
    );
  }
  const parsed = parseRunLog(text);
  return { path, exists: true, records: parsed.records, invalid: parsed.invalid };
}

export interface PruneRunRecordsResult {
  path: string;
  before: number;
  after: number;
  invalid: number;
}

/** Keep the most recent `keep` records; bad lines are dropped (good lines are kept). A failure leaves the original file untouched. */
export function pruneRunRecordsFile(projectDir: string, keep: number): PruneRunRecordsResult {
  const path = runLogPath(projectDir);
  try {
    mkdirSync(dirname(path), { recursive: true });
    return withLock(
      `${path}.lock`,
      () => {
        if (!existsSync(path)) return { path, before: 0, after: 0, invalid: 0 };
        const text = readFileSync(path, 'utf8');
        const parsed = parseRunLog(text);
        const kept = pruneRunRecords(parsed.records, keep);
        writeFileAtomic(path, kept.map((record) => serializeRunLog(record)).join(''), {
          force: true,
        });
        return {
          path,
          before: parsed.records.length,
          after: kept.length,
          invalid: parsed.invalid,
        };
      },
      { waitMs: 2_000, command: 'prune:log' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new RunLogInputError(error.message, error.hint, error.path);
    }
    const code = (error as NodeJS.ErrnoException).code;
    throw new RunLogInputError(
      `Failed to prune the run log${code === undefined ? '' : ` (${code})`}.`,
      'Check that the run log is writable, then retry; the original run log was not replaced.',
      path,
    );
  }
}
