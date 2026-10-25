import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TaskPackageError, parseTaskPackageCommon } from '../src/core/task-package.ts';
const parseTaskPackage = (text: string) => parseTaskPackageCommon(text).task;

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/task-package');

function taskText(dir: string): string {
  return readFileSync(join(FIXTURES, dir, 'task.json'), 'utf8');
}

function expectError(text: string, pattern: RegExp): void {
  assert.throws(
    () => parseTaskPackageCommon(text),
    (error: unknown) => {
      if (!(error instanceof TaskPackageError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

test('F0 扁平任务包：共享解析器读到全部顶层字段，无警告', () => {
  const { task, warnings } = parseTaskPackageCommon(taskText('flat'));

  assert.deepEqual(warnings, []);
  assert.equal(task.id, 'P0F-FLAT');
  assert.equal(task.title, '扁平任务包贯通');
  assert.equal(task.readOnly, false);
  assert.deepEqual(task.allowedPaths, ['src/**', 'tests/**']);
  assert.deepEqual(task.forbiddenPaths, ['package.json']);
  assert.equal(task.reviewer, '主会话');
  assert.equal(task.reviewLevel, 'L2');
  assert.equal(task.criteria.length, 1);
  assert.equal(task.criteria[0]?.id, 'A1');
  assert.equal(task.criteria[0]?.statement, 'brief 与 check-return 读取同一份任务包且字段生效');
  assert.equal(task.criteria[0]?.evidence, '两个命令均 exit 0');
});

test('F0 旧嵌套：归一为顶层字段，并逐字段给出可见迁移警告', () => {
  const { task, warnings } = parseTaskPackageCommon(taskText('legacy'));

  assert.equal(task.readOnly, false);
  assert.deepEqual(task.allowedPaths, ['src/**']);
  assert.deepEqual(task.forbiddenPaths, ['package.json']);
  assert.equal(task.reviewer, '主会话');
  assert.equal(task.reviewLevel, 'L2');

  assert.equal(warnings.length, 5);
  for (const warning of warnings) {
    assert.match(warning, /^警告：/);
    assert.match(warning, /迁移/);
    assert.match(warning, /旧嵌套/);
  }
  const joined = warnings.join('\n');
  for (const field of [
    'access.read_only',
    'access.allowed_paths',
    'access.forbidden_paths',
    'review.reviewer',
    'review.level',
  ]) {
    assert.ok(joined.includes(field), `迁移警告应点名字段 ${field}`);
  }
});

test('F0 冲突：顶层优先，嵌套值被忽略且每条都给冲突警告', () => {
  const { task, warnings } = parseTaskPackageCommon(taskText('conflict'));

  assert.equal(task.readOnly, false);
  assert.deepEqual(task.allowedPaths, ['src/core/**']);
  assert.deepEqual(task.forbiddenPaths, ['package.json']);
  assert.equal(task.reviewer, '主会话');
  assert.equal(task.reviewLevel, 'L2');

  assert.equal(warnings.length, 5);
  const joined = warnings.join('\n');
  for (const warning of warnings) {
    assert.match(warning, /^警告：/);
    assert.match(warning, /冲突/);
    assert.match(warning, /顶层优先/);
  }
  assert.ok(joined.includes('access.allowed_paths'));
  assert.ok(joined.includes('review.level'));
});

test('F0 同一个解析器可重复：同输入两次结果一致', () => {
  const first = parseTaskPackageCommon(taskText('legacy'));
  const second = parseTaskPackageCommon(taskText('legacy'));

  assert.deepEqual(first, second);
});

test('F0 扁平解析：parseTaskPackageCommon 也能读扁平与旧嵌套', () => {
  const flat = parseTaskPackage(taskText('flat'));
  assert.deepEqual(flat.allowedPaths, ['src/**', 'tests/**']);
  assert.equal(flat.reviewer, '主会话');

  const legacy = parseTaskPackage(taskText('legacy'));
  assert.deepEqual(legacy.allowedPaths, ['src/**']);
  assert.equal(legacy.reviewer, '主会话');
  assert.equal(legacy.reviewLevel, 'L2');
});

test('F0 类型错误：点名字段且不静默按空处理', () => {
  expectError(
    JSON.stringify({ id: 'T', criteria: [{ id: 'A1' }], allowed_paths: 'src/**' }),
    /allowed_paths.*字符串数组/,
  );
  expectError(
    JSON.stringify({ id: 'T', criteria: [{ id: 'A1' }], read_only: 'false' }),
    /read_only.*布尔值/,
  );
  expectError(
    JSON.stringify({
      id: 'T',
      criteria: [{ id: 'A1' }],
      access: { read_only: false, allowed_paths: 7 },
    }),
    /access\.allowed_paths/,
  );
  expectError(
    JSON.stringify({ id: 'T', criteria: [{ id: 'A1' }], review: [] }),
    /review.*必须是对象/,
  );
  expectError(JSON.stringify({ id: 'T', criteria: [] }), /criteria/);
});
