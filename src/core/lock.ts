/**
 * Generic file lock: cross-process mutual exclusion via `<file>.lock`.
 *
 * Design tradeoffs:
 * - the lock file content is JSON (pid/host/startedAt/command/token) so humans can
 *   read it and staleness can be judged;
 * - the default wait is 2s, reducing needless failures when two agents write at
 *   once; `--no-wait` restores immediate failure;
 * - a stale lock (same-host process gone / older than staleMs) is deleted only with
 *   an explicit `--break-lock`, so a live lock is never removed by mistake;
 * - release checks the token so it cannot delete a lock someone else just rebuilt;
 *   a failed release never masks the original exception.
 *
 * Synchronous waiting uses Atomics.wait (available on the Node main thread), adds
 * no dependency, and blocks nothing outside the event loop.
 */

import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { dirname } from 'node:path';

export const DEFAULT_LOCK_WAIT_MS = 2_000;
export const DEFAULT_LOCK_STALE_MS = 10 * 60 * 1000;

export interface LockOptions {
  /** Upper bound on waiting; 0 means try once. */
  waitMs?: number;
  /** Locks older than this are considered stale. */
  staleMs?: number;
  /** Allow deleting a stale lock; defaults to false. */
  breakStale?: boolean;
  /** Command description written into the lock file for troubleshooting. */
  command?: string;
}

export class LockError extends Error {
  readonly hint: string;
  readonly path: string;

  constructor(message: string, hint: string, path: string) {
    super(message);
    this.name = 'LockError';
    this.hint = hint;
    this.path = path;
  }
}

interface LockInfo {
  pid: number;
  host: string;
  startedAt: string;
  command: string;
  token: string;
}

function sleepSync(ms: number): void {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Read the lock file; return null when the content is not our JSON (for example an older version that wrote only a PID). */
function readLockInfo(lockPath: string): LockInfo | null {
  let text: string;
  try {
    text = readFileSync(lockPath, 'utf8');
  } catch {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isObject(parsed)) return null;
    const { pid, host, startedAt, command, token } = parsed;
    if (
      typeof pid !== 'number' ||
      !Number.isInteger(pid) ||
      pid <= 0 ||
      typeof host !== 'string' ||
      typeof startedAt !== 'string' ||
      typeof command !== 'string' ||
      typeof token !== 'string' ||
      token === ''
    ) {
      return null;
    }
    return { pid, host, startedAt, command, token };
  } catch {
    return null;
  }
}

function lockAgeMs(lockPath: string, info: LockInfo | null, now: number): number | null {
  if (info !== null) {
    const started = Date.parse(info.startedAt);
    if (Number.isFinite(started)) return Math.max(0, now - started);
  }
  try {
    return Math.max(0, now - statSync(lockPath).mtimeMs);
  } catch {
    return null;
  }
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // EPERM means the process exists but cannot be signalled; treat it as alive.
    return code === 'EPERM';
  }
}

function staleReason(
  lockPath: string,
  info: LockInfo | null,
  staleMs: number,
  now: number,
): string | null {
  const age = lockAgeMs(lockPath, info, now);
  if (age !== null && age >= staleMs) return `lock is older than ${staleMs}ms`;
  if (info !== null && info.host === hostname() && !pidAlive(info.pid)) {
    return `lock-holding process ${info.pid} is gone`;
  }
  return null;
}

function occupiedError(lockPath: string, extra?: string): LockError {
  const detail = extra === undefined ? '' : ` (${extra})`;
  return new LockError(
    `Another flow process is writing${detail}; nothing was written.`,
    `Confirm no other process is running, then add --break-lock to remove the stale lock: ${lockPath}; or retry later.`,
    lockPath,
  );
}

/**
 * Run `fn` under the lock; try to release on success and on throw.
 * The lock path's parent directory is created on demand; a stale lock is deleted
 * only when `breakStale: true`.
 */
export function withLock<T>(lockPath: string, fn: () => T, options: LockOptions = {}): T {
  const waitMs = options.waitMs ?? DEFAULT_LOCK_WAIT_MS;
  const staleMs = options.staleMs ?? DEFAULT_LOCK_STALE_MS;
  const breakStale = options.breakStale === true;

  try {
    mkdirSync(dirname(lockPath), { recursive: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LockError(
      `Failed to create the lock directory${code === undefined ? '' : ` (${code})`}.`,
      'Confirm the directory is writable and retry; nothing was written.',
      lockPath,
    );
  }

  const token = randomBytes(6).toString('hex');
  const deadline = Date.now() + waitMs;

  for (;;) {
    const now = Date.now();
    let fd: number | null = null;
    try {
      fd = openSync(lockPath, 'wx');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EEXIST') {
        throw new LockError(
          `Failed to create the lock file${code === undefined ? '' : ` (${code})`}.`,
          'Confirm the directory is writable and retry; nothing was written.',
          lockPath,
        );
      }
    }

    if (fd !== null) {
      try {
        const info: LockInfo = {
          pid: process.pid,
          host: hostname(),
          startedAt: new Date(now).toISOString(),
          command: options.command ?? '',
          token,
        };
        writeFileSync(fd, `${JSON.stringify(info)}\n`, 'utf8');
      } finally {
        try {
          closeSync(fd);
        } catch {
          // The lock is represented by the file's existence; a close failure does not change semantics.
        }
      }

      try {
        return fn();
      } finally {
        const current = readLockInfo(lockPath);
        if (current === null || current.token === token) {
          try {
            unlinkSync(lockPath);
          } catch {
            // Best effort: a leftover lock gives the next writer a clear message.
          }
        }
      }
    }

    const existing = readLockInfo(lockPath);
    const reason = staleReason(lockPath, existing, staleMs, now);
    if (reason !== null && breakStale) {
      try {
        unlinkSync(lockPath);
      } catch {
        // Another process may have removed it first; keep waiting.
      }
      continue;
    }

    if (now >= deadline) {
      throw occupiedError(lockPath, reason ?? undefined);
    }
    sleepSync(Math.min(50, Math.max(1, deadline - now)));
  }
}
