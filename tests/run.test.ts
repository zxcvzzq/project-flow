import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENT_RUN_LOG_RELATIVE, QUOTA_LOG_RELATIVE, RunInputError, runTask } from '../src/commands/run.ts';
import type { RunResult } from '../src/commands/run.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const TASK = join(ROOT, 'tests/fixtures/brief/valid.json');

interface CliRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

function cli(args: string[], cwd: string): CliRun {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-run-'));
}

interface FakeModelsOptions {
  /** 每个候选的 [stdout, stderr, 退出码]；用 `process.execPath -e` 伪装成执行器。 */
  beads: Array<{ stdout?: string; stderr?: string; code?: number }>;
  maxAttempts?: number;
  /** 生成的 profile 名，默认 probe。 */
  profile?: string;
  /** 可选 roles 映射。 */
  roles?: Record<string, string>;
  /** 命令末尾附加 `-o {receipt}`，用于验证回执绝对路径注入。 */
  receipt?: boolean;
}

/** 写一份用 node 伪装执行器的 models.json，返回路径。 */
function writeModels(dir: string, options: FakeModelsOptions): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  options.beads.forEach((bead, index) => {
    const id = `bead${index}`;
    const script = `process.stdout.write(${JSON.stringify(bead.stdout ?? '')});process.stderr.write(${JSON.stringify(
      bead.stderr ?? '',
    )});process.exit(${bead.code ?? 0});`;
    const extra = options.receipt === true ? ['-o', '{receipt}'] : [];
    executors[`fake${index}`] = { command: [process.execPath, '-e', script, ...extra] };
    models[id] = { executor: `fake${index}`, model: `model-${index}` };
    prefer.push(id);
  });
  const profileName = options.profile ?? 'probe';
  const config = {
    schemaVersion: 1,
    executors,
    models,
    profiles: { [profileName]: { prefer } },
    ...(options.roles !== undefined ? { roles: options.roles } : {}),
    retry: { maxAttempts: options.maxAttempts ?? 3 },
  };
  const path = join(dir, 'models.json');
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  return path;
}

function ledgerLines(dir: string): Array<Record<string, unknown>> {
  const path = join(dir, QUOTA_LOG_RELATIVE);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function agentRunLines(dir: string): Array<Record<string, unknown>> {
  const path = join(dir, AGENT_RUN_LOG_RELATIVE);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function run(options: Partial<Parameters<typeof runTask>[0]> & { dir: string; modelsPath: string }): RunResult {
  return runTask({
    taskPath: TASK,
    profile: 'probe',
    cwd: ROOT,
    dryRun: false,
    ...options,
  } as Parameters<typeof runTask>[0]);
}

test('干跑只列命令：不启动进程、不写台账、退出 0', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{}, {}], receipt: true });
  const result = cli(['run', `--task=${TASK}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--dry-run', '--json'], dir);

  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout) as RunResult;
  assert.equal(payload.ok, true);
  assert.equal(payload.attempts.length, 2);
  assert.equal(payload.attempts[0]?.dryRun, true);
  assert.deepEqual(payload.attempts[0]?.command, [
    process.execPath,
    '-e',
    'process.stdout.write("");process.stderr.write("");process.exit(0);',
    '-o',
    join(dir, 'docs/engineering/tasks/交付-P0C-02.md'),
  ]);
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false, '干跑不应写台账');
});

test('额度失败自动换下一个候选，成功后写两条台账', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'Error: 429 Too Many Requests\n', code: 1 }, { stdout: 'done\n' }],
  });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, true);
  assert.equal(result.model, 'bead1');
  assert.equal(result.authBlocked, false);
  assert.equal(result.exhausted, false);
  assert.equal(result.attempts.length, 2);
  assert.equal(result.attempts[0]?.failure, 'quota');
  assert.match(result.attempts[0]?.signal ?? '', /429/);
  assert.equal(result.attempts[1]?.failure, 'none');

  const lines = ledgerLines(dir);
  assert.equal(lines.length, 2);
  assert.equal(lines[0]?.failure, 'quota');
  assert.equal(lines[0]?.taskId, 'P0C-02');
  assert.equal(lines[0]?.profile, 'probe');
  assert.equal(lines[0]?.role, 'builder');
  assert.equal(lines[1]?.failure, 'none');

  const runs = agentRunLines(dir);
  assert.equal(runs.length, 2);
  assert.equal(runs[0]?.taskId, 'P0C-02');
  assert.equal(runs[0]?.role, 'builder');
  assert.equal(runs[0]?.profile, 'probe');
  assert.equal(runs[0]?.attempt, 1);
  assert.equal(runs[0]?.failure, 'quota');
  assert.equal(runs[0]?.receiptPath, 'docs/engineering/tasks/交付-P0C-02.md');
  assert.equal(runs[1]?.attempt, 2);
  assert.equal(runs[1]?.failure, 'none');
  assert.equal(runs[0]?.runId, runs[1]?.runId);
});

test('登录问题立即停，不换模型，也不算额度耗尽', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: '401 unauthorized: not logged in\n', code: 1 }, { stdout: 'should not run\n' }],
  });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, false);
  assert.equal(result.authBlocked, true);
  assert.equal(result.exhausted, false);
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0]?.failure, 'auth');
});

test('其它失败直接停，不降级', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'command not found\n', code: 2 }, { stdout: 'should not run\n' }],
  });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, false);
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0]?.failure, 'other');
});

test('全部候选都额度不足 → exhausted，CLI 退出 1', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'usage limit reached\n', code: 1 }, { stderr: 'quota exceeded\n', code: 1 }],
    maxAttempts: 5,
  });
  const result = run({ dir, modelsPath: models });
  assert.equal(result.ok, false);
  assert.equal(result.exhausted, true);
  assert.equal(result.attempts.length, 2);
  assert.equal(ledgerLines(dir).length, 2);

  const cliResult = cli(['run', `--task=${TASK}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`], dir);
  assert.equal(cliResult.status, 1);
});

test('maxAttempts 限制尝试次数，候选多于上限时只试前 N 个', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: '429\n', code: 1 }, { stderr: '429\n', code: 1 }, { stdout: 'ok\n' }],
    maxAttempts: 2,
  });
  const result = run({ dir, modelsPath: models });
  assert.equal(result.attempts.length, 2);
  assert.equal(result.exhausted, true);
});

test('models.json 缺失时退出 2 并点名', () => {
  const dir = tempDir();
  const result = cli(['run', `--task=${TASK}`, '--profile=probe', `--models=${join(dir, 'nope.json')}`, `--dir=${dir}`], dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /找不到 models\.json/);
});

test('profile 不存在时退出 2 并列出已声明项', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{}] });
  const result = cli(['run', `--task=${TASK}`, '--profile=ghost', `--models=${models}`, `--dir=${dir}`], dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /没有名为 "ghost" 的 profile；已声明：probe/);
});

test('缺 --task 时退出 2；--profile 可省略并按 role 解析', () => {
  const dir = tempDir();
  const missingTask = cli(['run', '--profile=probe'], dir);
  assert.equal(missingTask.status, 2);
  assert.match(missingTask.stderr, /缺少 --task/);

  const models = writeModels(dir, { beads: [{ stdout: 'done\n' }], profile: 'builder' });
  const noProfile = cli(
    ['run', `--task=${TASK}`, `--models=${models}`, `--dir=${dir}`, '--json'],
    dir,
  );
  assert.equal(noProfile.status, 0, noProfile.stderr);
  const payload = JSON.parse(noProfile.stdout) as RunResult;
  assert.equal(payload.role, 'builder');
  assert.equal(payload.profile, 'builder');
  assert.equal(payload.receiptPath, 'docs/engineering/tasks/交付-P0C-02.md');
});

test('roles 映射把任务角色指到别的 profile', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stdout: 'done\n' }],
    profile: 'fast-impl',
    roles: { builder: 'fast-impl' },
  });
  const result = cli(
    ['run', `--task=${TASK}`, `--models=${models}`, `--dir=${dir}`, '--json'],
    dir,
  );
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout) as RunResult;
  assert.equal(payload.profile, 'fast-impl');
  assert.equal(payload.role, 'builder');
});

test('角色没有映射也没有同名 profile 时退出 2 并点名', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{}], profile: 'probe' });
  const result = cli(
    ['run', `--task=${TASK}`, `--models=${models}`, `--dir=${dir}`],
    dir,
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /角色 "builder" 没有对应的 profile/);
  assert.match(result.stderr, /--profile/);
});

test('runTask 直接调用也能报 RunInputError（不是裸异常）', () => {
  const dir = tempDir();
  assert.throws(() => run({ dir, modelsPath: join(dir, 'missing.json') }), RunInputError);
});
