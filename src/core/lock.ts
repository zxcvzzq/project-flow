/**
 * 通用文件锁：`<file>.lock` 的跨进程互斥。
 *
 * 设计取舍：
 * - 锁文件内容是 JSON（pid/host/startedAt/command/token），便于人看与陈旧判断；
 * - 默认等待 2s，减少“两个 agent 同时写”时的无谓失败；`--no-wait` 可回到立即失败；
 * - 陈旧锁（同机进程已不在 / 超过 staleMs）需显式 `--break-lock` 才删除，避免误删活锁；
 * - 释放时校验 token，避免把别人刚重建的锁删掉；释放失败不掩盖原始异常。
 *
 * 同步等待用 Atomics.wait（Node 主线程可用），不引入依赖，也不阻塞事件循环之外的东西。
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
  /** 等锁上限；0 表示只尝试一次。 */
  waitMs?: number;
  /** 超过该时长视为陈旧锁。 */
  staleMs?: number;
  /** 允许删除陈旧锁；默认 false。 */
  breakStale?: boolean;
  /** 写入锁文件的命令说明，便于排查。 */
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

/** 读锁文件；内容不是我们的 JSON（例如旧版只写 PID）时返回 null。 */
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
    // EPERM 说明进程存在但无权发信号，仍按活着处理。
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
  if (age !== null && age >= staleMs) return `锁已超过 ${staleMs}ms`;
  if (info !== null && info.host === hostname() && !pidAlive(info.pid)) {
    return `锁持有进程 ${info.pid} 已不在`;
  }
  return null;
}

function occupiedError(lockPath: string, extra?: string): LockError {
  const detail = extra === undefined ? '' : `（${extra}）`;
  return new LockError(
    `另一个 flow 进程正在写${detail}，本次未写入。`,
    `确认没有其他进程在跑后加 --break-lock 删除陈旧锁：${lockPath}；或稍后重试。`,
    lockPath,
  );
}

/**
 * 在锁内执行 `fn`；成功/异常都尝试释放锁。
 * 锁路径的父目录会按需创建；陈旧锁只在 `breakStale: true` 时删除。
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
      `创建锁目录失败${code === undefined ? '' : `（${code}）`}。`,
      '确认目录可写后重试；本次未写入。',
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
          `创建锁文件失败${code === undefined ? '' : `（${code}）`}。`,
          '确认目录可写后重试；本次未写入。',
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
          // 锁已通过文件存在表达；关闭失败不改变语义。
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
            // best effort：残留锁会让下一位收到明确提示。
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
        // 可能被别人先删；继续按等待处理。
      }
      continue;
    }

    if (now >= deadline) {
      throw occupiedError(lockPath, reason ?? undefined);
    }
    sleepSync(Math.min(50, Math.max(1, deadline - now)));
  }
}
