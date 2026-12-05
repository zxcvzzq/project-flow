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
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function configureRepo(dir: string): void {
  git(dir, ['config', 'user.name', 'fixture author']);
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
    steps: [{ id: 'ok', name: 'pass', command: 'node -e "process.exit(0)"' }],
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
    JSON.stringify({ project: 'demo project', kit: { path: kitDir, version: 'v4.4' } }),
    'utf8',
  );
  writeFileSync(join(dir, 'a.txt'), 'first version\n', 'utf8');
  commitAll(dir, 'initial commit');
  return { dir, configText, head: git(dir, ['rev-parse', 'HEAD']) };
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function gate(args: string[], cwd = ROOT): RunResult {
  return run(['gate', ...args], cwd);
}

function runWithEnv(args: string[], env: NodeJS.ProcessEnv, cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd, env });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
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
  assert.deepEqual(stackLines(result.stderr), [], 'stderr must not contain a stack trace');
}

test('J5 gate all pass: two steps in order, exit 0, default report shape', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '1')"`,
      },
      {
        id: 'second',
        name: 'second step',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '2')"`,
      },
    ],
  });

  const result = gate(['--dir', dir]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.ok(readFileSync(join(dir, 'trace.txt'), 'utf8') === '12', 'steps must run in config order');
  assert.match(result.stdout, /\[passed\] first first step \(exit=0\)/);
  assert.match(result.stdout, /\[passed\] second second step \(exit=0\)/);
  assert.ok(
    result.stdout.indexOf('[passed] first') < result.stdout.indexOf('[passed] second'),
    'output order must match config order',
  );
  assert.match(result.stdout, /Steps: 2 \(passed 2, failed 0, skipped 0\)/);
  assert.match(result.stdout, /Gate passed\./);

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
  assert.equal(report.steps[0]?.name, 'first step');
  assert.equal(report.steps[0]?.command, `node -e "require('node:fs').appendFileSync('trace.txt', '1')"`);
});

test('PF-GATE-01A C1 legacy: no environment block inherits the host env and omits the report field', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'host-env',
        name: 'read host env',
        command: `node -e "process.stdout.write('MARK=' + (process.env.PF_GATE_LEGACY_MARKER ?? 'unset'))"`,
      },
    ],
  });

  const result = runWithEnv(['gate', '--dir', dir, '--json'], {
    ...process.env,
    PF_GATE_LEGACY_MARKER: 'kept',
  });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout) as ReportJson & { environment?: unknown };
  assert.equal(report.steps[0]?.status, 'passed');
  assert.equal(report.steps[0]?.stdoutTail, 'MARK=kept', 'legacy steps inherit the process env');
  assert.equal(
    Object.hasOwn(report, 'environment'),
    false,
    'a config without environment must not add the report field',
  );
  const written = readFileSync(join(dir, DEFAULT_REPORT), 'utf8');
  assert.equal(written.includes('"environment"'), false);
});

test('J6 gate stops on failure: exit 1, later steps skipped, report keeps exitCode and output tails', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '1')"`,
      },
      {
        id: 'second',
        name: 'second step',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '2'); process.stdout.write('OUT'); process.stderr.write('ERR'); process.exit(1)"`,
      },
      {
        id: 'third',
        name: 'third step',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '3')"`,
      },
    ],
  });

  const result = gate(['--dir', dir]);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '', 'a gate failure is not a usage error and must not write stderr');
  assert.equal(readFileSync(join(dir, 'trace.txt'), 'utf8'), '12', 'steps after a failure must not run');
  assert.match(result.stdout, /\[passed\] first first step \(exit=0\)/);
  assert.match(result.stdout, /\[failed\] second second step \(exit=1\)/);
  assert.match(result.stdout, /\[skipped\] third third step \(exit=-\)/);
  assert.match(result.stdout, /Steps: 3 \(passed 1, failed 1, skipped 1\)/);
  assert.match(result.stdout, /Gate failed/);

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

test('J7 config errors: missing file, bad JSON, empty steps, bad fields -> exit 2, no stack', () => {
  const missingDir = tempDir();
  const missing = gate(['--dir', missingDir]);
  assert.equal(missing.status, 2);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /gate\.json/);
  assert.match(missing.stderr, /Write the config/);
  assertNoStack(missing);

  const badJsonDir = tempDir();
  writeFileSync(join(badJsonDir, 'gate.json'), '{ bad JSON', 'utf8');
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
    { steps: 'not an array' },
    { steps: [{ id: 'a', name: 'one' }] },
    { steps: [{ id: '', name: 'one', command: 'node -e "process.exit(0)"' }] },
    { steps: [{ id: 'a', name: '', command: 'node -e "process.exit(0)"' }] },
    { steps: [{ id: 'a', name: 'one', command: '   ' }] },
    { steps: [{ id: 'a', name: 'one', command: 'node -e "process.exit(0)"', timeoutMs: 0 }] },
    { steps: [{ id: 'a', name: 'one', command: 'node -e "process.exit(0)"', timeoutMs: '100' }] },
    { steps: [{ id: 'a', name: 'one', command: 'node -e "process.exit(0)"', timeoutMs: 1.5 }] },
  ];
  for (const config of badCases) {
    const dir = tempDir();
    writeConfig(dir, config);
    const result = gate(['--dir', dir]);
    assert.equal(result.status, 2, `config ${JSON.stringify(config)} must exit 2`);
    assert.notEqual(result.stderr, '');
    assertNoStack(result);
  }

  const configAsDir = tempDir();
  mkdirSync(join(configAsDir, 'gate.json'));
  const asDir = gate(['--dir', configAsDir]);
  assert.equal(asDir.status, 2);
  assert.match(asDir.stderr, /directory|file/i);
  assertNoStack(asDir);

  const usageDir = tempDir();
  for (const args of [
    ['--dir', join(usageDir, 'missing')],
    ['--dir=', '--json'],
    ['--config=', '--json'],
    ['--report=', '--json'],
    ['--nope'],
    ['extra'],
  ]) {
    const result = gate(args);
    assert.equal(result.status, 2, `args ${JSON.stringify(args)} must exit 2`);
    if (args.includes('--json')) {
      // JSON mode: errors go only through the stdout envelope; stderr must stay empty.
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

test('custom --config and --report: the report goes to the given file (parent created on demand)', () => {
  const base = tempDir();
  const project = join(base, 'project');
  mkdirSync(join(project, 'docs/engineering'), { recursive: true });
  const config = join(base, 'custom-gate.json');
  writeJson(config, {
    steps: [{ id: 'ok', name: 'pass', command: 'node -e "process.exit(0)"' }],
  });
  const report = join(base, 'reports', 'nested', 'gate.json');

  const result = gate(['--dir', project, '--config', config, '--report', report]);
  assert.equal(result.status, 0);
  assert.ok(existsSync(report));
  const parsed = readJson<Report>(report);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.steps[0]?.id, 'ok');
  assert.equal(existsSync(join(project, DEFAULT_REPORT)), false, 'a custom --report must not also write the default path');
});

test('--json: stdout is exactly one report JSON; on failure it still writes the report and exits 1', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      { id: 'pass', name: 'pass', command: 'node -e "process.exit(0)"' },
      { id: 'fail', name: 'fail', command: 'node -e "process.exit(3)"' },
    ],
  });

  const result = gate(['--dir', dir, '--json']);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  assert.doesNotThrow(() => JSON.parse(result.stdout));
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json stdout must be a single line');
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

test('stdout/stderr tails are truncated to 4000 characters each', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'noisy',
        name: 'long output',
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

test('step timeout: terminated per timeoutMs, counted as failed, later steps skipped', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'slow',
        name: 'slow command',
        command: 'node -e "setTimeout(() => {}, 5000)"',
        timeoutMs: 200,
      },
      { id: 'never', name: 'never runs', command: 'node -e "process.exit(0)"' },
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
  assert.match(report.steps[0]?.stderrTail ?? '', /timed out/i);
});

test('report write failure: exit 2, no stack, the path points at --report', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [{ id: 'ok', name: 'pass', command: 'node -e "process.exit(0)"' }],
  });
  const reportAsDir = join(dir, 'report-as-dir');
  mkdirSync(reportAsDir);

  const result = gate(['--dir', dir, '--report', reportAsDir]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /report/i);
  assert.match(result.stderr, new RegExp(reportAsDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assertNoStack(result);
});

test('P0H-1 report binding: head/worktreeHash/configHash/standardVersion/ranAt (N1)', () => {
  const { dir, configText, head } = makeGateRepo();

  const result = gate(['--dir', dir]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');

  const report = readJson<Report>(join(dir, DEFAULT_REPORT));
  assert.equal(report.ok, true);
  assert.equal(report.head, head);
  assert.equal(report.head?.length, 40, 'head must be the full SHA');
  assert.equal(report.worktreeHash, sha256(''), 'the report itself must not dirty the worktree');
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

test('P0H-2 edited worktree: worktreeDirty=true and worktreeHash changes (N2)', () => {
  const { dir } = makeGateRepo();
  assert.equal(gate(['--dir', dir]).status, 0);
  const clean = readJson<Report>(join(dir, DEFAULT_REPORT));

  writeFileSync(join(dir, 'a.txt'), 'second version\n', 'utf8');
  assert.equal(gate(['--dir', dir]).status, 0);
  const dirty = readJson<Report>(join(dir, DEFAULT_REPORT));

  assert.equal(dirty.worktreeDirty, true);
  assert.notEqual(dirty.worktreeHash, clean.worktreeHash);
  // Only the report file is excluded; the a.txt change still counts (porcelain text keeps the trailing newline).
  assert.equal(dirty.worktreeHash, sha256(' M a.txt\n'));
  assert.equal(dirty.configHash, clean.configHash, 'config unchanged, so the hash must be stable');
  assert.equal(dirty.head, clean.head);
});

test('P0H-3 non-git: head/worktreeHash=null, gate still runs, configHash follows the text (N5)', () => {
  const dir = tempDir();
  const config = {
    steps: [{ id: 'ok', name: 'pass', command: 'node -e "process.exit(0)"' }],
  };
  writeFileSync(join(dir, 'gate.json'), JSON.stringify(config), 'utf8');
  const firstText = readFileSync(join(dir, 'gate.json'), 'utf8');
  writeFileSync(join(dir, '.flow.json'), '{ bad JSON', 'utf8');

  const first = gate(['--dir', dir]);
  assert.equal(first.status, 0);
  assert.equal(first.stderr, '');
  const firstReport = readJson<Report>(join(dir, DEFAULT_REPORT));
  assert.equal(firstReport.head, null);
  assert.equal(firstReport.worktreeHash, null);
  assert.equal(firstReport.worktreeDirty, false);
  assert.equal(firstReport.configHash, sha256(firstText));
  assert.equal(firstReport.standardVersion, null, 'a broken .flow.json must not block the gate');
  assert.equal(firstReport.kitVersion, null, 'a broken .flow.json must not block the gate');
  assert.match(firstReport.ranAt ?? '', /^\d{4}-\d{2}-\d{2}T/);

  writeFileSync(join(dir, 'gate.json'), JSON.stringify(config, null, 4), 'utf8');
  const secondText = readFileSync(join(dir, 'gate.json'), 'utf8');
  assert.equal(gate(['--dir', dir]).status, 0);
  const secondReport = readJson<Report>(join(dir, DEFAULT_REPORT));
  assert.equal(secondReport.configHash, sha256(secondText));
  assert.notEqual(secondReport.configHash, firstReport.configHash);
});

test('P1 atomic write: repeated report writes leave no .tmp-* files and replace the old report', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [{ id: 'ok', name: 'pass', command: 'node -e "process.exit(0)"' }],
  });

  assert.equal(gate(['--dir', dir]).status, 0);
  const reportPath = join(dir, DEFAULT_REPORT);
  const first = readJson<Report>(reportPath);

  assert.equal(gate(['--dir', dir]).status, 0);
  const second = readJson<Report>(reportPath);
  assert.notEqual(second.ranAt, first.ranAt, 'the second run must replace the old report');

  const evidenceDir = join(dir, 'docs/engineering/evidence');
  assert.deepEqual(
    readdirSync(evidenceDir).filter((name) => name.includes('.tmp-')),
    [],
  );
});

test('GD1 --dry-run previews only: no command runs, no report/run log, exit 0', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').writeFileSync('marker.txt', 'ran')"`,
      },
      {
        id: 'second',
        name: 'second step',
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
  assert.equal(existsSync(join(dir, 'marker.txt')), false, 'dry-run must not run step commands');
  assert.equal(existsSync(reportPath), false, 'dry-run must not write gate-latest.json');
  assert.equal(existsSync(runLogPath), false, 'dry-run must not append runs.jsonl');
  assert.match(result.stdout, /dry-run/);
  assert.match(result.stdout, /preview only/);
  assert.match(result.stdout, /first first step/);
  assert.match(result.stdout, /timeout=120000ms/);
  assert.match(result.stdout, /second second step/);
  assert.match(result.stdout, /timeout=5000ms/);
  assert.match(result.stdout, /process\.exit\(1\)/);
  assert.doesNotMatch(result.stdout, /\[passed\]/);
  assert.doesNotMatch(result.stdout, /Gate passed\./);
});

test('GD2 --dry-run --json: dryRun=true, configPath, correct steps shape, still no side effects', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'check',
        name: 'typecheck + full test suite',
        command: 'npm run check',
        timeoutMs: 180000,
      },
      { id: 'default', name: 'default timeout', command: `node -e "process.exit(0)"` },
    ],
  });

  const result = gate(['--dir', dir, '--dry-run', '--json']);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json stdout must be a single line');
  const parsed = JSON.parse(result.stdout) as DryRunJson;
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.dryRun, true);
  assert.equal(parsed.configPath, join(dir, 'gate.json'));
  assert.equal(parsed.reportPath, join(dir, DEFAULT_REPORT));
  assert.deepEqual(parsed.steps, [
    {
      id: 'check',
      name: 'typecheck + full test suite',
      command: 'npm run check',
      timeoutMs: 180000,
    },
    { id: 'default', name: 'default timeout', command: `node -e "process.exit(0)"`, timeoutMs: 120000 },
  ]);
  assert.equal(existsSync(join(dir, DEFAULT_REPORT)), false);
  assert.equal(existsSync(join(dir, 'docs/engineering/evidence/runs.jsonl')), false);
});

test('GD2 --dry-run on invalid config still exits 2 (dry-run is not laxer)', () => {
  const missingDir = tempDir();
  const missing = gate(['--dir', missingDir, '--dry-run']);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /gate\.json/);
  assertNoStack(missing);

  const badCases: unknown[] = [
    { steps: [] },
    { steps: 'not an array' },
    { steps: [{ id: 'a', name: 'one' }] },
    { steps: [{ id: 'a', name: 'one', command: '   ' }] },
  ];
  for (const config of badCases) {
    const dir = tempDir();
    writeConfig(dir, config);
    const result = gate(['--dir', dir, '--dry-run', '--json']);
    assert.equal(result.status, 2, `config ${JSON.stringify(config)} must exit 2`);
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

test('help text covers gate usage (including --dry-run)', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow gate \[--config=<gate\.json>\]/);
  assert.match(result.stdout, /run local commands/i);
  assert.match(result.stdout, /--dry-run/);
  assert.match(result.stdout, /preview/i);
});
