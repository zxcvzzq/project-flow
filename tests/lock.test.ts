import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { LockError, withLock } from '../src/core/lock.ts';

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-lock-'));
}

function lockInfo(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    pid: process.pid,
    host: hostname(),
    startedAt: new Date().toISOString(),
    command: 'test',
    token: 'abc123',
    ...overrides,
  });
}

test('P0 锁：加锁期间文件存在，释放后删除并返回结果', () => {
  const dir = tempDir();
  const lockPath = join(dir, 'a.lock');
  try {
    const result = withLock(
      lockPath,
      () => {
        assert.equal(existsSync(lockPath), true);
        const info = JSON.parse(readFileSync(lockPath, 'utf8')) as { pid: number; token: string };
        assert.equal(info.pid, process.pid);
        assert.match(info.token, /^[0-9a-f]{12}$/);
        return 'ok';
      },
      { waitMs: 0 },
    );
    assert.equal(result, 'ok');
    assert.equal(existsSync(lockPath), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 锁：被活进程占用时等待后失败，不删除他人锁', () => {
  const dir = tempDir();
  const lockPath = join(dir, 'a.lock');
  writeFileSync(lockPath, lockInfo(), 'utf8');
  try {
    assert.throws(
      () => withLock(lockPath, () => 'never', { waitMs: 30 }),
      (error: unknown) =>
        error instanceof LockError &&
        /另一个 flow 进程/.test(error.message) &&
        error.path === lockPath,
    );
    assert.equal(existsSync(lockPath), true, '他人持有的锁不应被删除');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 锁：陈旧锁默认不删除，--break-lock 等价开关可删除后加锁', () => {
  const dir = tempDir();
  const lockPath = join(dir, 'a.lock');
  writeFileSync(
    lockPath,
    lockInfo({ pid: 999_999, startedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString() }),
    'utf8',
  );
  try {
    assert.throws(
      () => withLock(lockPath, () => 'never', { waitMs: 0 }),
      (error: unknown) => error instanceof LockError,
    );
    assert.equal(existsSync(lockPath), true, '默认不删陈旧锁');
    const result = withLock(lockPath, () => 'broken', { waitMs: 0, breakStale: true });
    assert.equal(result, 'broken');
    assert.equal(existsSync(lockPath), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 锁：旧版纯 PID 锁按 mtime 判陈旧，break-lock 可恢复', () => {
  const dir = tempDir();
  const lockPath = join(dir, 'a.lock');
  writeFileSync(lockPath, '999999\n', 'utf8');
  const old = new Date(Date.now() - 60 * 60 * 1000);
  utimesSync(lockPath, old, old);
  try {
    assert.throws(
      () => withLock(lockPath, () => 'never', { waitMs: 0 }),
      (error: unknown) => error instanceof LockError,
    );
    assert.equal(withLock(lockPath, () => 'ok', { waitMs: 0, breakStale: true }), 'ok');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
