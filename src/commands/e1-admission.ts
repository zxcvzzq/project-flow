/**
 * PF-E1-FOUR-ENTRY-01 shared snapshot loader for the four real entry points.
 *
 * Reads the task JSON bytes once, then (only when the task declares authoring)
 * reads the paired task-book bytes once. Every admission decision, parse,
 * canonical check, seal check and downstream use goes through the returned
 * snapshot; no entry re-reads either path. No module-level mutable cache.
 */
import { readFileSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { decideE1Admission } from '../core/e1-admission.ts';
import type {
  E1AdmissionDecision,
  E1AdmissionIdentity,
  E1BookAvailability,
} from '../core/e1-admission.ts';

export class E1AdmissionError extends Error {
  readonly code: 'task-not-found' | 'task-not-regular-file' | 'task-unreadable';
  readonly hint: string;
  readonly path: string;

  constructor(message: string, hint: string, path: string, code: E1AdmissionError['code']) {
    super(message);
    this.name = 'E1AdmissionError';
    this.hint = hint;
    this.path = path;
    this.code = code;
  }
}

export interface E1AdmissionSnapshot {
  taskAbsolute: string;
  taskBytes: Buffer;
  taskRaw: string;
  bookAbsolute: string | null;
  bookBytes: Buffer | null;
  bookRaw: string | null;
  bookAvailability: E1BookAvailability;
  identity: E1AdmissionIdentity;
  decision: E1AdmissionDecision;
}

export interface CaptureE1AdmissionOptions {
  cwd: string;
  taskPath: string;
  /** Optional `--book=<file>`; ignored for legacy tasks without authoring. */
  bookPath?: string;
}

function decodeStrict(bytes: Buffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function errnoCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}

function readTaskBytes(taskAbsolute: string, displayPath: string): Buffer {
  let stats: Stats;
  try {
    stats = statSync(taskAbsolute);
  } catch (error) {
    const code = errnoCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new E1AdmissionError('task package not found.', 'Point --task at an existing task package JSON; check the path spelling.', displayPath, 'task-not-found');
    }
    throw new E1AdmissionError('cannot read task package.', 'Check file permissions and retry.', displayPath, 'task-unreadable');
  }
  if (!stats.isFile()) {
    throw new E1AdmissionError('task package is not a regular file.', 'Point --task at an existing task package JSON; check the path spelling.', displayPath, 'task-not-regular-file');
  }
  try {
    return readFileSync(taskAbsolute);
  } catch (error) {
    const code = errnoCode(error);
    throw new E1AdmissionError(`failed to read task package${code === undefined ? '' : ` (${code})`}.`, 'Check the file is readable and retry.', displayPath, 'task-unreadable');
  }
}

/** Capture the one task/book byte snapshot and compute the shared pure decision. */
export function captureE1Admission(options: CaptureE1AdmissionOptions): E1AdmissionSnapshot {
  const taskAbsolute = isAbsolute(options.taskPath)
    ? options.taskPath
    : resolve(options.cwd, options.taskPath);
  const taskBytes = readTaskBytes(taskAbsolute, options.taskPath);
  const decodedTask = decodeStrict(taskBytes);
  const taskRaw = decodedTask ?? taskBytes.toString('utf8');

  let parsed: unknown = null;
  if (decodedTask !== null) {
    try {
      parsed = JSON.parse(decodedTask);
    } catch {
      parsed = null;
    }
  }
  const record = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : undefined;
  const id = record !== undefined && typeof record.id === 'string' ? record.id : '';
  const identity: E1AdmissionIdentity = {
    id,
    ...(record !== undefined && typeof record.plan_version === 'number' ? { planVersion: record.plan_version } : {}),
  };
  const declarationsAuthoring = record !== undefined && Object.hasOwn(record, 'authoring');

  let bookAbsolute: string | null = null;
  let bookBytes: Buffer | null = null;
  let bookRaw: string | null = null;
  let bookAvailability: E1BookAvailability = 'not-required';
  let bookEncodingValid = true;

  if (declarationsAuthoring) {
    if (options.bookPath !== undefined) {
      bookAbsolute = isAbsolute(options.bookPath)
        ? options.bookPath
        : resolve(options.cwd, options.bookPath);
    } else if (id.trim() !== '') {
      bookAbsolute = join(dirname(taskAbsolute), `任务书-${id}.md`);
    }
    if (bookAbsolute === null) {
      bookAvailability = 'missing';
    } else {
      let stats: Stats | null = null;
      try {
        stats = statSync(bookAbsolute);
      } catch (error) {
        const code = errnoCode(error);
        bookAvailability = code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'unreadable';
      }
      if (stats !== null) {
        if (!stats.isFile()) {
          bookAvailability = 'unreadable';
        } else {
          try {
            bookBytes = readFileSync(bookAbsolute);
            const decodedBook = decodeStrict(bookBytes);
            bookAvailability = 'read';
            if (decodedBook === null) {
              bookEncodingValid = false;
              bookRaw = bookBytes.toString('utf8');
            } else {
              bookRaw = decodedBook;
            }
          } catch {
            bookAvailability = 'unreadable';
            bookBytes = null;
            bookRaw = null;
          }
        }
      }
    }
  }

  const decision = decideE1Admission({
    taskRaw,
    bookRaw,
    bookAvailability,
    identity,
    taskEncodingValid: decodedTask !== null,
    bookEncodingValid,
  });

  return {
    taskAbsolute,
    taskBytes,
    taskRaw,
    bookAbsolute,
    bookBytes,
    bookRaw,
    bookAvailability,
    identity,
    decision,
  };
}

/** Message shown by every entry when the shared decision refuses. */
export function e1RefusalMessage(decision: E1AdmissionDecision): string {
  return `Invalid task package: E1 admission refused (${decision.reason}): ${decision.message}`;
}

/** Shared hint for a refused admission; outer entries may append their consequence. */
export function e1RefusalHint(decision: E1AdmissionDecision): string {
  if (decision.reason === 'task-json-invalid' || decision.reason === 'task-encoding-invalid') {
    return 'Fix --task to point at a valid UTF-8 task package JSON object; nothing was rendered, written, started or recorded.';
  }
  if (decision.reason === 'authoring-declaration-invalid' || decision.reason === 'task-identity-invalid') {
    return 'Fix the authoring declaration: seat must be "Astra" or equal waiver.substitute, output_ref must be <session>/<task id>/v<plan_version>, and content_sha256 must be 64 lowercase hexadecimal characters. No output, file, ledger row, state directory or executor process was produced.';
  }
  return 'Fix the authoring task package and paired task book so canonicalAuthoringTaskBookDigest(taskRaw, bookRaw) equals both task.authoring.content_sha256 and the unique task-book frontmatter content_sha256, with strict LF book text. No output, file, ledger row, state directory or executor process was produced.';
}
