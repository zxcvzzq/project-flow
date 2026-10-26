import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const DEFAULT_REPORT = join('docs', 'engineering', 'evidence', 'gate-latest.json');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface ReportStep {
  id: string;
  name: string;
  command: string;
  status: 'passed' | 'failed' | 'skipped';
  exitCode: number | null;
  durationMs: number;
  stdoutTail: string;
  stderrTail: string;
}

interface ReportJson extends Report {
  schemaVersion: number;
}

interface Report {
  head?: string | null;
  worktreeHash?: string | null;
  worktreeDirty?: boolean;
  configHash?: string;
  standardVersion?: string | null;
  kitVersion?: string | null;
  ranAt?: string;
  ok: boolean;
  steps: ReportStep[];
}

interface DryRunStep {
  id: string;
  name: string;
  command: string;
  timeoutMs: number;
}

interface DryRunJson {
  schemaVersion: number;
  dryRun: true;
  configPath: string;
  reportPath: string;
  steps: DryRunStep[];
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function git(dir: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} 失败：${result.stderr}`);
  return result.stdout.trim();
}

function configureRepo(dir: string): void {
  git(dir, ['config', 'user.name', '夹具作者']);
  git(dir, ['config', 'user.email', 'fixture@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}

function commitAll(dir: string, message: string): void {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-m', message]);
}

function initRepo(): string {
  const dir = tempDir();
  git(dir, ['init', '-b', 'main']);
  configureRepo(dir);
  return dir;
}

function makeGateRepo(): { dir: string; configText: string; head: string } {
  const dir = initRepo();
  writeConfig(dir, {
    steps: [{ id: 'ok', name: '通过', command: 'node -e "process.exit(0)"' }],
  });
  const configText = readFileSync(join(dir, 'gate.json'), 'utf8');
  const kitDir = join(dir, 'kit');
  mkdirSync(join(kitDir, '07-基准'), { recursive: true });
  writeFileSync(
    join(kitDir, '07-基准', '基准-软件工程质量标准-v1.0.md'),
    '# 测试质量标准 v1.1\n',
    'utf8',
  );
  writeFileSync(
    join(dir, '.flow.json'),
    JSON.stringify({ project: '演示项目', kit: { path: kitDir, version: 'v4.4' } }),
    'utf8',
  );
  writeFileSync(join(dir, 'a.txt'), '第一版\n', 'utf8');
  commitAll(dir, '初始提交');
  return { dir, configText, head: git(dir, ['rev-parse', 'HEAD']) };
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function gate(args: string[], cwd = ROOT): RunResult {
  return run(['gate', ...args], cwd);
}

function tempDir(prefix = 'flow-gate-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value), 'utf8');
}

function writeConfig(dir: string, config: unknown, name = 'gate.json'): string {
  const path = join(dir, name);
  writeJson(path, config);
  return path;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr 不应出现堆栈');
}

test('J5 gate 全过：按顺序两步、exit 0、默认报告结构正确', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: '第一步',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '1')"`,
      },
      {
        id: 'second',
        name: '第二步',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '2')"`,
      },
    ],
  });

  const result = gate(['--dir', dir]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.ok(readFileSync(join(dir, 'trace.txt'), 'utf8') === '12', '步骤应按配置顺序执行');
  assert.match(result.stdout, /\[passed\] first 第一步 \(exit=0\)/);
  assert.match(result.stdout, /\[passed\] second 第二步 \(exit=0\)/);
  assert.ok(
    result.stdout.indexOf('[passed] first') < result.stdout.indexOf('[passed] second'),
    '输出顺序应与配置顺序一致',
  );
  assert.match(result.stdout, /共 2 步：passed 2、failed 0、skipped 0/);
  assert.match(result.stdout, /门禁通过/);

  const reportPath = join(dir, DEFAULT_REPORT);
  assert.ok(existsSync(reportPath));
  const report = readJson<Report>(reportPath);
  assert.equal(report.ok, true);
  assert.deepEqual(
    report.steps.map((step) => step.status),
    ['passed', 'passed'],
  );
  assert.deepEqual(
    report.steps.map((step) => step.id),
    ['first', 'second'],
  );
  for (const step of report.steps) {
    assert.equal(step.exitCode, 0);
    assert.equal(typeof step.durationMs, 'number');
    assert.ok(step.durationMs >= 0);
    assert.equal(step.stdoutTail, '');
    assert.equal(step.stderrTail, '');
  }
  assert.equal(report.steps[0]?.name, '第一步');
  assert.equal(report.steps[0]?.command, `node -e "require('node:fs').appendFileSync('trace.txt', '1')"`);
});

test('J6 gate 失败即停：exit 1，后续 skipped 不执行，报告含 exitCode 与输出尾部', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: '第一步',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '1')"`,
      },
      {
        id: 'second',
        name: '第二步',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '2'); process.stdout.write('OUT'); process.stderr.write('ERR'); process.exit(1)"`,
      },
      {
        id: 'third',
        name: '第三步',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '3')"`,
      },
    ],
  });

  const result = gate(['--dir', dir]);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '', '门禁失败不是用法错误，不应写 stderr');
  assert.equal(readFileSync(join(dir, 'trace.txt'), 'utf8'), '12', '失败后的步骤不得执行');
  assert.match(result.stdout, /\[passed\] first 第一步 \(exit=0\)/);
  assert.match(result.stdout, /\[failed\] second 第二步 \(exit=1\)/);
  assert.match(result.stdout, /\[skipped\] third 第三步 \(exit=-\)/);
  assert.match(result.stdout, /共 3 步：passed 1、failed 1、skipped 1/);
  assert.match(result.stdout, /门禁失败/);

  const report = readJson<Report>(join(dir, DEFAULT_REPORT));
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.steps.map((step) => step.status),
    ['passed', 'failed', 'skipped'],
  );
  const failed = report.steps[1];
  assert.equal(failed?.id, 'second');
  assert.equal(failed?.exitCode, 1);
  assert.match(failed?.stdoutTail ?? '', /OUT/);
  assert.match(failed?.stderrTail ?? '', /ERR/);
  const skipped = report.steps[2];
  assert.equal(skipped?.exitCode, null);
  assert.equal(skipped?.durationMs, 0);
  assert.equal(skipped?.stdoutTail, '');
  assert.equal(skipped?.stderrTail, '');
});

test('J7 配置错误：缺文件/坏 JSON/空 steps/坏字段 → exit 2，无堆栈', () => {
  const missingDir = tempDir();
  const missing = gate(['--dir', missingDir]);
  assert.equal(missing.status, 2);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /gate\.json/);
  assert.match(missing.stderr, /修法/);
  assertNoStack(missing);

  const badJsonDir = tempDir();
  writeFileSync(join(badJsonDir, 'gate.json'), '{ 坏 JSON', 'utf8');
  const badJson = gate(['--dir', badJsonDir]);
  assert.equal(badJson.status, 2);
  assert.match(badJson.stderr, /JSON/);
  assertNoStack(badJson);

  const emptyDir = tempDir();
  writeConfig(emptyDir, { steps: [] });
  const empty = gate(['--dir', emptyDir]);
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /steps/);
  assertNoStack(empty);

  const badCases: unknown[] = [
    {},
    { steps: '不是数组' },
    { steps: [{ id: 'a', name: '甲' }] },
    { steps: [{ id: '', name: '甲', command: 'node -e "process.exit(0)"' }] },
    { steps: [{ id: 'a', name: '', command: 'node -e "process.exit(0)"' }] },
    { steps: [{ id: 'a', name: '甲', command: '   ' }] },
    { steps: [{ id: 'a', name: '甲', command: 'node -e "process.exit(0)"', timeoutMs: 0 }] },
    { steps: [{ id: 'a', name: '甲', command: 'node -e "process.exit(0)"', timeoutMs: '100' }] },
    { steps: [{ id: 'a', name: '甲', command: 'node -e "process.exit(0)"', timeoutMs: 1.5 }] },
  ];
  for (const config of badCases) {
    const dir = tempDir();
    writeConfig(dir, config);
    const result = gate(['--dir', dir]);
    assert.equal(result.status, 2, `配置 ${JSON.stringify(config)} 应退出 2`);
    assert.notEqual(result.stderr, '');
    assertNoStack(result);
  }

  const configAsDir = tempDir();
  mkdirSync(join(configAsDir, 'gate.json'));
  const asDir = gate(['--dir', configAsDir]);
  assert.equal(asDir.status, 2);
  assert.match(asDir.stderr, /目录|文件/);
  assertNoStack(asDir);

  const usageDir = tempDir();
  for (const args of [
    ['--dir', join(usageDir, '不存在')],
    ['--dir=', '--json'],
    ['--config=', '--json'],
    ['--report=', '--json'],
    ['--nope'],
    ['多余'],
  ]) {
    const result = gate(args);
    assert.equal(result.status, 2, `参数 ${JSON.stringify(args)} 应退出 2`);
    if (args.includes('--json')) {
      // JSON 模式：错误只走 stdout 信封，stderr 必须为空。
      assert.equal(result.stderr, '');
      const envelope = JSON.parse(result.stdout) as {
        schemaVersion: number;
        ok: boolean;
        error: { code: string };
      };
      assert.equal(envelope.schemaVersion, 1);
      assert.equal(envelope.ok, false);
      assert.equal(envelope.error.code, 'usage');
    } else {
      assert.notEqual(result.stderr, '');
    }
    assertNoStack(result);
  }
});

test('自定义 --config 与 --report：报告写到指定文件（父目录按需创建）', () => {
  const base = tempDir();
  const project = join(base, 'project');
  mkdirSync(join(project, 'docs/engineering'), { recursive: true });
  const config = join(base, 'custom-gate.json');
  writeJson(config, {
    steps: [{ id: 'ok', name: '通过', command: 'node -e "process.exit(0)"' }],
  });
  const report = join(base, 'reports', 'nested', 'gate.json');

  const result = gate(['--dir', project, '--config', config, '--report', report]);
  assert.equal(result.status, 0);
  assert.ok(existsSync(report));
  const parsed = readJson<Report>(report);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.steps[0]?.id, 'ok');
  assert.equal(existsSync(join(project, DEFAULT_REPORT)), false, '自定义 --report 不应再写默认位置');
});

test('--json：stdout 只输出一个报告 JSON，失败时也写报告并退出 1', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      { id: 'pass', name: '通过', command: 'node -e "process.exit(0)"' },
      { id: 'fail', name: '失败', command: 'node -e "process.exit(3)"' },
    ],
  });

  const result = gate(['--dir', dir, '--json']);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  assert.doesNotThrow(() => JSON.parse(result.stdout));
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一行');
  const parsed = JSON.parse(result.stdout) as ReportJson;
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.ok, false);
  assert.deepEqual(
    parsed.steps.map((step) => step.id),
    ['pass', 'fail'],
  );
  assert.deepEqual(
    parsed.steps.map((step) => step.status),
    ['passed', 'failed'],
  );
  assert.equal(readJson<Report>(join(dir, DEFAULT_REPORT)).ok, false);
});

test('stdout/stderr 尾部截断到各 4000 字符', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'noisy',
        name: '长输出',
        command: `node -e "process.stdout.write('A'.repeat(5000) + 'END'); process.stderr.write('B'.repeat(5000) + 'ERR')"`,
      },
    ],
  });

  const result = gate(['--dir', dir, '--json']);
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout) as ReportJson;
  assert.equal(report.schemaVersion, 1);
  const step = report.steps[0];
  assert.equal(step?.stdoutTail.length, 4000);
  assert.ok(step?.stdoutTail.endsWith('END'));
  assert.equal(step?.stderrTail.length, 4000);
  assert.ok(step?.stderrTail.endsWith('ERR'));
});

test('步骤超时：按 timeoutMs 终止并计为失败，后续 skipped', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'slow',
        name: '慢命令',
        command: 'node -e "setTimeout(() => {}, 5000)"',
        timeoutMs: 200,
      },
      { id: 'never', name: '不会执行', command: 'node -e "process.exit(0)"' },
    ],
  });

  const result = gate(['--dir', dir, '--json']);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout) as ReportJson;
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.ok, false);
  assert.equal(report.steps[0]?.status, 'failed');
  assert.equal(report.steps[0]?.exitCode, null);
  assert.equal(report.steps[1]?.status, 'skipped');
  assert.match(report.steps[0]?.stderrTail ?? '', /超时|timed out/i);
});

test('报告写入失败：exit 2、无堆栈，路径指向 --report', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [{ id: 'ok', name: '通过', command: 'node -e "process.exit(0)"' }],
  });
  const reportAsDir = join(dir, 'report-as-dir');
  mkdirSync(reportAsDir);

  const result = gate(['--dir', dir, '--report', reportAsDir]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /报告/);
  assert.match(result.stderr, new RegExp(reportAsDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assertNoStack(result);
});

test('P0H-1 报告绑定：head/worktreeHash/configHash/standardVersion/ranAt（N1）', () => {
  const { dir, configText, head } = makeGateRepo();

  const result = gate(['--dir', dir]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');

  const report = readJson<Report>(join(dir, DEFAULT_REPORT));
  assert.equal(report.ok, true);
  assert.equal(report.head, head);
  assert.equal(report.head?.length, 40, 'head 应是完整 SHA');
  assert.equal(report.worktreeHash, sha256(''), '报告自身不应让工作区变脏');
  assert.equal(report.worktreeDirty, false);
  assert.equal(report.configHash, sha256(configText));
  assert.equal(report.standardVersion, 'v1.1');
  assert.equal(report.kitVersion, 'v4.4');
  assert.equal(typeof report.ranAt, 'string');
  assert.match(report.ranAt ?? '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

  const viaJson = gate(['--dir', dir, '--json']);
  assert.equal(viaJson.status, 0);
  const fromStdout = JSON.parse(viaJson.stdout) as ReportJson;
  assert.equal(fromStdout.schemaVersion, 1);
  assert.equal(fromStdout.head, report.head);
  assert.equal(fromStdout.worktreeHash, report.worktreeHash);
  assert.equal(fromStdout.worktreeDirty, report.worktreeDirty);
  assert.equal(fromStdout.configHash, report.configHash);
  assert.equal(fromStdout.standardVersion, report.standardVersion);
  assert.equal(fromStdout.kitVersion, report.kitVersion);
  assert.match(fromStdout.ranAt ?? '', /^\d{4}-\d{2}-\d{2}T/);
});

test('P0H-2 改工作区：worktreeDirty=true 且 worktreeHash 变化（N2）', () => {
  const { dir } = makeGateRepo();
  assert.equal(gate(['--dir', dir]).status, 0);
  const clean = readJson<Report>(join(dir, DEFAULT_REPORT));

  writeFileSync(join(dir, 'a.txt'), '第二版\n', 'utf8');
  assert.equal(gate(['--dir', dir]).status, 0);
  const dirty = readJson<Report>(join(dir, DEFAULT_REPORT));

  assert.equal(dirty.worktreeDirty, true);
  assert.notEqual(dirty.worktreeHash, clean.worktreeHash);
  // 只排除报告文件；a.txt 的修改仍计入哈希（porcelain 原文含末尾换行）。
  assert.equal(dirty.worktreeHash, sha256(' M a.txt\n'));
  assert.equal(dirty.configHash, clean.configHash, '配置未改，哈希应稳定');
  assert.equal(dirty.head, clean.head);
});

test('P0H-3 非 git：head/worktreeHash=null，gate 仍可跑，configHash 随原文变化（N5）', () => {
  const dir = tempDir();
  const config = {
    steps: [{ id: 'ok', name: '通过', command: 'node -e "process.exit(0)"' }],
  };
  writeFileSync(join(dir, 'gate.json'), JSON.stringify(config), 'utf8');
  const firstText = readFileSync(join(dir, 'gate.json'), 'utf8');
  writeFileSync(join(dir, '.flow.json'), '{ 坏 JSON', 'utf8');

  const first = gate(['--dir', dir]);
  assert.equal(first.status, 0);
  assert.equal(first.stderr, '');
  const firstReport = readJson<Report>(join(dir, DEFAULT_REPORT));
  assert.equal(firstReport.head, null);
  assert.equal(firstReport.worktreeHash, null);
  assert.equal(firstReport.worktreeDirty, false);
  assert.equal(firstReport.configHash, sha256(firstText));
  assert.equal(firstReport.standardVersion, null, '.flow.json 坏掉不阻断 gate');
  assert.equal(firstReport.kitVersion, null, '.flow.json 坏掉不阻断 gate');
  assert.match(firstReport.ranAt ?? '', /^\d{4}-\d{2}-\d{2}T/);

  writeFileSync(join(dir, 'gate.json'), JSON.stringify(config, null, 4), 'utf8');
  const secondText = readFileSync(join(dir, 'gate.json'), 'utf8');
  assert.equal(gate(['--dir', dir]).status, 0);
  const secondReport = readJson<Report>(join(dir, DEFAULT_REPORT));
  assert.equal(secondReport.configHash, sha256(secondText));
  assert.notEqual(secondReport.configHash, firstReport.configHash);
});

test('P1 原子写：重复写报告后目录无 .tmp-* 残留，旧报告被替换', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [{ id: 'ok', name: '通过', command: 'node -e "process.exit(0)"' }],
  });

  assert.equal(gate(['--dir', dir]).status, 0);
  const reportPath = join(dir, DEFAULT_REPORT);
  const first = readJson<Report>(reportPath);

  assert.equal(gate(['--dir', dir]).status, 0);
  const second = readJson<Report>(reportPath);
  assert.notEqual(second.ranAt, first.ranAt, '第二次应替换旧报告');

  const evidenceDir = join(dir, 'docs/engineering/evidence');
  assert.deepEqual(
    readdirSync(evidenceDir).filter((name) => name.includes('.tmp-')),
    [],
  );
});

test('GD1 --dry-run 只预览：不执行命令、不写报告/台账，exit 0', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: '第一步',
        command: `node -e "require('node:fs').writeFileSync('marker.txt', 'ran')"`,
      },
      {
        id: 'second',
        name: '第二步',
        command: 'node -e "process.exit(1)"',
        timeoutMs: 5000,
      },
    ],
  });
  const reportPath = join(dir, DEFAULT_REPORT);
  const runLogPath = join(dir, 'docs/engineering/evidence/runs.jsonl');

  const result = gate(['--dir', dir, '--dry-run']);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(existsSync(join(dir, 'marker.txt')), false, 'dry-run 不得执行步骤命令');
  assert.equal(existsSync(reportPath), false, 'dry-run 不得写 gate-latest.json');
  assert.equal(existsSync(runLogPath), false, 'dry-run 不得追加 runs.jsonl');
  assert.match(result.stdout, /dry-run/);
  assert.match(result.stdout, /不执行/);
  assert.match(result.stdout, /first 第一步/);
  assert.match(result.stdout, /timeout=120000ms/);
  assert.match(result.stdout, /second 第二步/);
  assert.match(result.stdout, /timeout=5000ms/);
  assert.match(result.stdout, /process\.exit\(1\)/);
  assert.doesNotMatch(result.stdout, /\[passed\]/);
  assert.doesNotMatch(result.stdout, /门禁通过/);
});

test('GD2 --dry-run --json：dryRun=true、configPath、steps 形状正确，且仍无副作用', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'check',
        name: '类型检查 + 全部测试',
        command: 'npm run check',
        timeoutMs: 180000,
      },
      { id: 'default', name: '默认超时', command: `node -e "process.exit(0)"` },
    ],
  });

  const result = gate(['--dir', dir, '--dry-run', '--json']);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一行');
  const parsed = JSON.parse(result.stdout) as DryRunJson;
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.dryRun, true);
  assert.equal(parsed.configPath, join(dir, 'gate.json'));
  assert.equal(parsed.reportPath, join(dir, DEFAULT_REPORT));
  assert.deepEqual(parsed.steps, [
    {
      id: 'check',
      name: '类型检查 + 全部测试',
      command: 'npm run check',
      timeoutMs: 180000,
    },
    { id: 'default', name: '默认超时', command: `node -e "process.exit(0)"`, timeoutMs: 120000 },
  ]);
  assert.equal(existsSync(join(dir, DEFAULT_REPORT)), false);
  assert.equal(existsSync(join(dir, 'docs/engineering/evidence/runs.jsonl')), false);
});

test('GD2 --dry-run 非法配置仍 exit 2（不因 dry-run 变宽松）', () => {
  const missingDir = tempDir();
  const missing = gate(['--dir', missingDir, '--dry-run']);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /gate\.json/);
  assertNoStack(missing);

  const badCases: unknown[] = [
    { steps: [] },
    { steps: '不是数组' },
    { steps: [{ id: 'a', name: '甲' }] },
    { steps: [{ id: 'a', name: '甲', command: '   ' }] },
  ];
  for (const config of badCases) {
    const dir = tempDir();
    writeConfig(dir, config);
    const result = gate(['--dir', dir, '--dry-run', '--json']);
    assert.equal(result.status, 2, `配置 ${JSON.stringify(config)} 应退出 2`);
    assert.equal(result.stderr, '');
    assertNoStack(result);
    const envelope = JSON.parse(result.stdout) as {
      schemaVersion: number;
      ok: boolean;
      error: { code: string };
    };
    assert.equal(envelope.schemaVersion, 1);
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error.code, 'config');
    assert.equal(existsSync(join(dir, DEFAULT_REPORT)), false);
  }
});

test('帮助文本包含 gate 用法（含 --dry-run）', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow gate \[--config=<gate\.json>\]/);
  assert.match(result.stdout, /门禁/);
  assert.match(result.stdout, /--dry-run/);
  assert.match(result.stdout, /不执行/);
});
