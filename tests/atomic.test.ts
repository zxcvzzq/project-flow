import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeFileAtomic } from '../src/core/atomic.ts';

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-atomic-'));
}

function tempNames(dir: string): string[] {
  return readdirSync(dir).filter((name) => name.includes('.tmp-'));
}

test('原子写：新建文件写入完整内容，目录里只剩目标文件', () => {
  const dir = tempDir();
  const target = join(dir, 'index.json');

  writeFileAtomic(target, '{"a":1}\n');

  assert.equal(readFileSync(target, 'utf8'), '{"a":1}\n');
  assert.deepEqual(readdirSync(dir), ['index.json']);
});

test('原子写：默认拒绝覆盖已存在文件（EEXIST），原文件不变、无临时残留', () => {
  const dir = tempDir();
  const target = join(dir, 'index.json');
  writeFileSync(target, '旧内容\n', 'utf8');

  assert.throws(
    () => writeFileAtomic(target, '新内容\n'),
    (error: unknown) => (error as NodeJS.ErrnoException).code === 'EEXIST',
  );
  assert.equal(readFileSync(target, 'utf8'), '旧内容\n');
  assert.deepEqual(tempNames(dir), [], '拒绝覆盖时不应残留临时文件');
});

test('原子写：force 覆盖旧文件，内容完整且无临时残留', () => {
  const dir = tempDir();
  const target = join(dir, 'index.json');
  writeFileSync(target, '旧内容\n', 'utf8');

  writeFileAtomic(target, '新内容\n', { force: true });

  assert.equal(readFileSync(target, 'utf8'), '新内容\n');
  assert.deepEqual(tempNames(dir), []);
});

test('原子写：rename 失败时清理临时文件，不碰目标', () => {
  const dir = tempDir();
  const target = join(dir, 'target');
  mkdirSync(target);

  assert.throws(() => writeFileAtomic(target, 'x\n', { force: true }));

  assert.deepEqual(readdirSync(dir), ['target'], '失败后只应剩原目标');
  assert.deepEqual(readdirSync(target), [], '目标目录内容不变');
  assert.deepEqual(tempNames(dir), [], '失败后不应残留临时文件');
});
