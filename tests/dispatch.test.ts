import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DispatchInputError,
  buildDispatchPrompt,
  receiptPathFor,
} from '../src/commands/dispatch.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-dispatch-'));
}

const TASK = {
  id: 'D-01',
  title: '派单 prompt 生成',
  role: 'builder',
  objective: '把任务书和执行者规程拼成可交给外部执行器的 prompt',
  access: {
    read_only: false,
    allowed_paths: ['src/commands/dispatch.ts', 'tests/**'],
    forbidden_paths: ['.flow.json'],
  },
  criteria: [
    { id: 'C1', statement: '输出包含执行者规程' },
    { id: 'C2', statement: '输出包含回执六字段提醒' },
  ],
  experience: { note: '项目库无命中；通用库无命中' },
};

function writeTask(dir: string, task: unknown = TASK): string {
  const path = join(dir, 'task.json');
  writeFileSync(path, JSON.stringify(task, null, 2), 'utf8');
  return path;
}

test('prompt 含规程、任务书、回执路径与判据 ID', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });

  assert.equal(result.taskId, 'D-01');
  assert.equal(result.executor, 'external-executor');
  assert.match(result.prompt, /## 一、角色规程/);
  assert.match(result.prompt, /check-return/);
  assert.match(result.prompt, /## 二、任务书/);
  assert.match(result.prompt, /docs\/engineering\/tasks\/交付-D-01\.md/);
  assert.ok(result.prompt.includes('C1') && result.prompt.includes('C2'));
  assert.ok(result.prompt.includes('`src/commands/dispatch.ts`'));
  assert.ok(result.prompt.includes('`.flow.json`'));
  assert.ok(result.prompt.includes('## 经验系统交付检查'));
});

test('prompt 不带 SKILL.md 的 front matter', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const { prompt } = buildDispatchPrompt({ taskPath, force: false, cwd: dir });
  assert.ok(!prompt.includes('name: project-flow-builder'));
  assert.match(prompt, /project-flow 执行者规程/);
});

test('--executor 只改抬头标签', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const { prompt, executor } = buildDispatchPrompt({
    taskPath,
    executor: 'codex',
    force: false,
    cwd: dir,
  });
  assert.equal(executor, 'codex');
  assert.match(prompt, /- 执行器：codex/);
});

test('缺 allowed_paths 给 warning，不阻断', () => {
  const dir = tempDir();
  const task = { ...TASK, access: { read_only: false } };
  const taskPath = writeTask(dir, task);
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });
  assert.ok(result.warnings.some((warning) => warning.includes('allowed_paths')));
});

test('任务包不存在抛 DispatchInputError', () => {
  const dir = tempDir();
  assert.throws(
    () => buildDispatchPrompt({ taskPath: join(dir, 'nope.json'), force: false, cwd: dir }),
    (error: unknown) => error instanceof DispatchInputError,
  );
});

test('--out 写入并按 force 保护', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const outPath = join(dir, 'prompt.md');

  const first = buildDispatchPrompt({ taskPath, outPath, force: false, cwd: dir });
  assert.equal(first.outPath, outPath);
  assert.ok(existsSync(outPath));
  assert.ok(readFileSync(outPath, 'utf8').includes('交付-D-01.md'));

  assert.throws(
    () => buildDispatchPrompt({ taskPath, outPath, force: false, cwd: dir }),
    (error: unknown) => error instanceof DispatchInputError,
  );
  assert.equal(buildDispatchPrompt({ taskPath, outPath, force: true, cwd: dir }).outPath, outPath);
});

test('receiptPathFor 与 check-return 约定一致', () => {
  assert.equal(receiptPathFor('X-9'), 'docs/engineering/tasks/交付-X-9.md');
  assert.equal(receiptPathFor('X-9', 'ops'), 'docs/engineering/tasks/交付-X-9.md');
  assert.equal(receiptPathFor('X-9', 'auditor'), 'docs/engineering/tasks/交付-X-9.md');
  assert.equal(receiptPathFor('X-9', 'reviewer'), 'docs/engineering/tasks/交付-X-9.md');
});

test('auditor 任务带只读角色边界，回执仍走 tasks 目录', () => {
  const dir = tempDir();
  const task = { ...TASK, id: 'A-01', role: 'auditor' };
  const taskPath = writeTask(dir, task);
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });

  assert.equal(result.role, 'auditor');
  assert.equal(result.receiptPath, 'docs/engineering/tasks/交付-A-01.md');
  assert.match(result.prompt, /## 零、角色边界/);
  assert.match(result.prompt, /独立审核者，不是实现者/);
  assert.match(result.prompt, /本任务只读/);
  assert.match(result.prompt, /docs\/engineering\/tasks\/交付-A-01\.md/);
  assert.match(result.prompt, /不要把回执写到 review 目录/);
  assert.match(result.prompt, /project-flow 审核者规程/);
  assert.doesNotMatch(result.prompt, /你是\*\*执行者\*\*，不是审核者/);
  assert.match(result.prompt, /把完整回执.*最后一条消息/);
  assert.doesNotMatch(result.prompt, /只回三句话/);
  assert.doesNotMatch(result.prompt, /docs\/engineering\/review\/审计-A-01\.md/);
});

test('CLI：成功写 stdout，退出 0', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const result = run(['dispatch', `--task=${taskPath}`, '--executor=mimo'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /- 执行器：mimo/);
  assert.match(result.stdout, /## 五、结束语/);
});

test('CLI：缺 --task 退出 2 并给用法', () => {
  const result = run(['dispatch']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /缺少 --task/);
  assert.match(result.stderr, /flow dispatch/);
});

test('CLI：--force 无 --out 退出 2，不写文件', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const result = run(['dispatch', `--task=${taskPath}`, '--force'], dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--force 只能配合 --out/);
});
