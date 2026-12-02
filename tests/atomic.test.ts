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

test('atomic write: new file gets the full content, only the target file remains', () => {
  const dir = tempDir();
  const target = join(dir, 'index.json');

  writeFileAtomic(target, '{"a":1}\n');

  assert.equal(readFileSync(target, 'utf8'), '{"a":1}\n');
  assert.deepEqual(readdirSync(dir), ['index.json']);
});

test('atomic write: refuses to overwrite an existing file (EEXIST), original intact, no temp leftovers', () => {
  const dir = tempDir();
  const target = join(dir, 'index.json');
  writeFileSync(target, 'old content\n', 'utf8');

  assert.throws(
    () => writeFileAtomic(target, 'new content\n'),
    (error: unknown) => (error as NodeJS.ErrnoException).code === 'EEXIST',
  );
  assert.equal(readFileSync(target, 'utf8'), 'old content\n');
  assert.deepEqual(tempNames(dir), [], 'refusing to overwrite must leave no temp files');
});

test('atomic write: force overwrites the old file completely with no temp leftovers', () => {
  const dir = tempDir();
  const target = join(dir, 'index.json');
  writeFileSync(target, 'old content\n', 'utf8');

  writeFileAtomic(target, 'new content\n', { force: true });

  assert.equal(readFileSync(target, 'utf8'), 'new content\n');
  assert.deepEqual(tempNames(dir), []);
});

test('atomic write: rename failure cleans up temp files and leaves the target alone', () => {
  const dir = tempDir();
  const target = join(dir, 'target');
  mkdirSync(target);

  assert.throws(() => writeFileAtomic(target, 'x\n', { force: true }));

  assert.deepEqual(readdirSync(dir), ['target'], 'only the original target may remain after a failure');
  assert.deepEqual(readdirSync(target), [], 'the target directory content is unchanged');
  assert.deepEqual(tempNames(dir), [], 'a failure must leave no temp files');
});
