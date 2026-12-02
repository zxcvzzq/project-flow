import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[]): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempProject(): { dir: string; task: string } {
  const dir = mkdtempSync(join(tmpdir(), 'flow-auto-'));
  const kit = join(dir, 'kit');
  mkdirSync(join(kit, '08-角色卡'), { recursive: true });
  writeFileSync(
    join(kit, '08-角色卡', 'builder.md'),
    '---\ntitle: Role card - builder\ndoc_type: role_card\n---\n\n# Builder\n\nImplement per the task package.\n',
    'utf8',
  );
  writeFileSync(
    join(dir, '.flow.json'),
    `${JSON.stringify({ project: 'auto-demo', kit: { path: kit, version: 'v4.5' } }, null, 2)}\n`,
    'utf8',
  );

  const tasks = join(dir, 'docs/engineering/tasks');
  mkdirSync(tasks, { recursive: true });
  const task = join(tasks, 'AUTO-01.task.json');
  writeFileSync(
    task,
    `${JSON.stringify(
      {
        id: 'AUTO-01',
        title: 'auto test task',
        role: 'builder',
        objective: 'verify the auto state machine',
        read_only: false,
        allowed_paths: ['src/'],
        forbidden_paths: [],
        criteria: [{ id: 'C1', statement: 'auto status works' }],
        reviewer: 'main session',
        review_level: 'L2',
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  return { dir, task };
}

test('AUTO-01 status: finds the task, brief is todo, next is brief', () => {
  const { dir } = tempProject();
  const result = run(['auto', 'status', '--dir', dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');

  const data = JSON.parse(result.stdout) as {
    schemaVersion: number;
    task: { id: string };
    steps: Array<{ id: string; status: string }>;
    next: { id: string } | null;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.task.id, 'AUTO-01');
  assert.equal(data.steps.find((step) => step.id === 'brief')?.status, 'todo');
  assert.equal(data.next?.id, 'brief');
});

test('AUTO-02 next: after the task book is generated, next becomes waiting for the receipt', () => {
  const { dir } = tempProject();
  const next = run(['auto', 'next', '--dir', dir, '--json']);
  assert.equal(next.status, 0, next.stderr);
  const nextData = JSON.parse(next.stdout) as { action: string; performed: boolean; complete: boolean };
  assert.equal(nextData.action, 'brief');
  assert.equal(nextData.performed, true);
  assert.equal(nextData.complete, false);
  assert.equal(existsSync(join(dir, 'docs/engineering/tasks', '任务书-AUTO-01.md')), true);

  const status = run(['auto', 'status', '--dir', dir, '--json']);
  const data = JSON.parse(status.stdout) as {
    steps: Array<{ id: string; status: string }>;
    next: { id: string } | null;
  };
  assert.equal(data.steps.find((step) => step.id === 'brief')?.status, 'done');
  assert.equal(data.steps.find((step) => step.id === 'receipt')?.status, 'blocked');
  assert.equal(data.next?.id, 'receipt');
});

test('AUTO-03 next: stops when the receipt is missing and never invents a delivery record', () => {
  const { dir } = tempProject();
  run(['auto', 'next', '--dir', dir, '--json']);
  const result = run(['auto', 'next', '--dir', dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout) as { action: string; performed: boolean; message: string };
  assert.equal(data.action, 'receipt');
  assert.equal(data.performed, false);
  assert.match(data.message, /delivery record|receipt/i);
  assert.equal(existsSync(join(dir, 'docs/engineering/tasks', '交付-AUTO-01.md')), false);
});

test('AUTO-04 invalid task package: JSON error envelope, empty stderr, exit 2', () => {
  const { dir, task } = tempProject();
  const result = run(['auto', 'status', '--dir', dir, '--task', join(task, '..', 'missing.task.json'), '--json']);
  assert.equal(result.status, 2);
  assert.equal(result.stderr, '');
  const data = JSON.parse(result.stdout) as { schemaVersion: number; ok: boolean; error: { code: string } };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.error.code, 'input');
});

test('AUTO-05 run: generates task books in a row and stops at the missing receipt', () => {
  const { dir } = tempProject();
  const result = run(['auto', 'run', '--dir', dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout) as {
    steps: Array<{ action: string; performed: boolean }>;
    complete: boolean;
    needsApproval: boolean;
    stoppedBecause: string;
  };
  assert.equal(data.complete, false);
  assert.equal(data.needsApproval, false);
  assert.equal(data.stoppedBecause, 'blocked');
  assert.deepEqual(
    data.steps.map((step) => step.action),
    ['brief', 'receipt'],
  );
  assert.equal(existsSync(join(dir, 'docs/engineering/tasks', '任务书-AUTO-01.md')), true);
});
