import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = join(ROOT, 'tests/fixtures/task-package');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** 用临时项目目录启动命令：不读真实启动包，也不依赖工作区 .flow.json。 */
function project(): string {
  return mkdtempSync(join(tmpdir(), 'flow-task-package-'));
}

function warningLines(text: string): string[] {
  return text.split('\n').filter((line) => line.startsWith('警告：'));
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function taskPath(fixture: string): string {
  return join(FIXTURES, fixture, 'task.json');
}

function receiptPath(fixture: string): string {
  return join(FIXTURES, fixture, 'receipt.md');
}

function briefArgs(fixture: string): string[] {
  return ['brief', `--task=${taskPath(fixture)}`];
}

function checkArgs(fixture: string, extra: string[] = []): string[] {
  return [
    'check-return',
    `--task=${taskPath(fixture)}`,
    `--receipt=${receiptPath(fixture)}`,
    ...extra,
  ];
}

test('F1 同一份扁平 task.json：brief 与 check-return 都成功，字段全部生效', () => {
  const cwd = project();

  const brief = run(briefArgs('flat'), cwd);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /^reviewer: 主会话$/m);
  assert.match(brief.stdout, /^verified_against: db175f1$/m);
  assert.match(brief.stdout, /^risk: L2$/m);
  assert.match(brief.stdout, /- 审查等级：L2/);
  assert.match(brief.stdout, /- 只读：否/);
  assert.match(brief.stdout, /- 允许路径：src\/\*\*、tests\/\*\*/);
  assert.match(brief.stdout, /- 禁止路径：package\.json/);
  assert.doesNotMatch(brief.stdout, /允许路径：待填|审查人：待指定/);
  assert.deepEqual(
    warningLines(brief.stderr).filter((line) => line.includes('迁移')),
    [],
  );
  assert.equal(stackLines(brief.stderr).length, 0);

  const checked = run(checkArgs('flat'), cwd);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /errors=0/);
  assert.match(checked.stderr, /范围受限/);
  assert.doesNotMatch(checked.stderr, /迁移/);
});

test('F2 旧嵌套 task.json：两个命令都可用，stderr 有迁移警告', () => {
  const cwd = project();

  const brief = run(briefArgs('legacy'), cwd);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /^reviewer: 主会话$/m);
  assert.match(brief.stdout, /- 审查等级：L2/);
  assert.match(brief.stdout, /- 只读：否/);
  assert.match(brief.stdout, /- 允许路径：src\/\*\*/);
  assert.match(brief.stderr, /迁移/);
  assert.match(brief.stderr, /access\.allowed_paths/);
  assert.doesNotMatch(brief.stdout, /^警告：/m);
  assert.equal(stackLines(brief.stderr).length, 0);

  const checked = run(checkArgs('legacy'), cwd);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /errors=0/);
  assert.match(checked.stderr, /迁移/);
  assert.doesNotMatch(checked.stdout, /^警告：/m);
  // 5 条迁移 + 1 条“未提供 --base，范围受限”；后者不是迁移警告。
  assert.equal(warningLines(checked.stderr).filter((line) => line.includes('迁移')).length, 5);
  assert.equal(warningLines(checked.stderr).filter((line) => line.includes('范围受限')).length, 1);
});

test('F3 顶层与嵌套冲突：顶层生效，stderr 提示冲突', () => {
  const cwd = project();

  const brief = run(briefArgs('conflict'), cwd);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /- 允许路径：src\/core\/\*\*/);
  assert.match(brief.stdout, /- 禁止路径：package\.json/);
  assert.match(brief.stdout, /- 只读：否/);
  assert.match(brief.stdout, /^reviewer: 主会话$/m);
  assert.match(brief.stdout, /- 审查等级：L2/);
  assert.doesNotMatch(brief.stdout, /legacy\/\*\*|旧审查人/);
  assert.match(brief.stderr, /冲突/);
  assert.match(brief.stderr, /顶层优先/);

  const checked = run(checkArgs('conflict'), cwd);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /errors=0/);
  assert.match(checked.stderr, /冲突/);
  // 5 条冲突 + 1 条“未提供 --base，范围受限” + 1 条“经验检索记录缺失”；前者仍带“顶层优先”。
  const warningLinesAfterCheck = warningLines(checked.stderr);
  assert.equal(warningLinesAfterCheck.filter((line) => line.includes('顶层优先')).length, 5);
  assert.equal(warningLinesAfterCheck.filter((line) => line.includes('范围受限')).length, 1);
  assert.equal(warningLinesAfterCheck.length, 7);
  const experienceWarning = warningLinesAfterCheck[6] ?? '';
  assert.match(experienceWarning, /没有 experience 记录/);
  assert.match(experienceWarning, /candidates\/rejected\/added\/note/);
  assert.match(experienceWarning, /经验检索记录/);
  assert.match(checked.stderr, /范围受限/);
});

test('F4 类型错误：两个命令都 exit 2、点名字段、无堆栈', () => {
  const cwd = project();

  const brief = run(briefArgs('bad'), cwd);
  assert.equal(brief.status, 2);
  assert.equal(brief.stdout, '');
  assert.match(brief.stderr, /allowed_paths/);
  assert.match(brief.stderr, /修法/);
  assert.equal(stackLines(brief.stderr).length, 0);

  const checked = run(
    ['check-return', `--task=${taskPath('bad')}`, `--receipt=${receiptPath('flat')}`],
    cwd,
  );
  assert.equal(checked.status, 2);
  assert.equal(checked.stdout, '');
  assert.match(checked.stderr, /allowed_paths/);
  assert.match(checked.stderr, /修法/);
  assert.equal(stackLines(checked.stderr).length, 0);
});

test('F5 --json：迁移警告只走 stderr，stdout 仍是原 JSON', () => {
  const cwd = project();
  const result = run(checkArgs('legacy', ['--json']), cwd);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = JSON.parse(result.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.deepEqual(Object.keys(data).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.equal(data.summary.errors, 0);
  assert.match(result.stderr, /迁移/);
  assert.doesNotMatch(result.stdout, /迁移|警告：/);
});

test('F6 帮助文本：说明顶层扁平模型与旧嵌套迁移', () => {
  const result = run(['help'], ROOT);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /顶层扁平/);
  assert.match(result.stdout, /迁移/);
  assert.match(result.stdout, /access/);
  assert.match(result.stdout, /review/);
});
