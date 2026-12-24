/**
 * Offline tests for explicit active-run markers: $FLOW_HOME/active-runs/<projectKey>.jsonl,
 * the pure parser and `flow task active start|stop|list`, plus the flow progress integration.
 * Uses only node builtins, temp dirs and a temp git repo; no network and no new dependency.
 */

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ActiveRunsError,
  activeRunsLedgerPath,
  parseActiveRunsLedgerText,
  readActiveRuns,
  recordActiveRunStart,
  recordActiveRunStop,
} from '../src/core/active-runs.ts';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const CLI_PATH = join(ROOT, 'src', 'cli.ts');
const tempDirs: string[] = [];
const GIT_ARGS = ['-c', 'user.email=active-test@example.invalid', '-c', 'user.name=active-test'];

after(() => {
  for (const dir of tempDirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* best-effort temp cleanup */
    }
  }
});

function newDir(prefix = 'pf-active-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeFileAt(root: string, rel: string, content: string): void {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

function makeProject(options: { git?: boolean } = {}): { dir: string; flowHome: string; env: NodeJS.ProcessEnv } {
  const dir = newDir();
  const flowHome = join(newDir('pf-active-home-'), 'flow-home');
  for (const id of ['ACT-1', 'ACT-2']) {
    writeFileAt(dir, 'docs/engineering/tasks/' + id + '.task.json', JSON.stringify({
      id, title: 'Task ' + id, role: 'builder', depends_on_steps: [],
    }, null, 2) + '\n');
  }
  writeFileAt(dir, 'docs/engineering/plans/next-phase-20261010/README.md', [
    '# Plan',
    '',
    '- docs/engineering/tasks/ACT-1.task.json',
    '- docs/engineering/tasks/ACT-2.task.json',
    '',
  ].join('\n'));
  if (options.git === true) {
    assert.equal(spawnSync('git', ['init', '-q'], { cwd: dir }).status, 0);
    assert.equal(spawnSync('git', ['add', '-A'], { cwd: dir }).status, 0);
    assert.equal(spawnSync('git', [...GIT_ARGS, 'commit', '-q', '-m', 'fixture'], { cwd: dir }).status, 0);
  }
  return { dir, flowHome, env: { ...process.env, FLOW_HOME: flowHome } };
}

function runCli(args: string[], env?: NodeJS.ProcessEnv): { status: number; stdout: string; stderr: string; json: any } {
  const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: env === undefined ? process.env : { ...process.env, ...env },
    maxBuffer: 32 * 1024 * 1024,
    timeout: 120000,
  });
  let json: any = null;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    json = null;
  }
  return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr, json };
}

function startArgs(dir: string, extra: string[] = []): string[] {
  return [
    'task', 'active', 'start',
    '--task=ACT-1', '--role=builder', '--runner=dsh-subagent', '--session=sess-1',
    '--dir=' + dir, '--now=2026-10-10T00:00:00Z', '--json', ...extra,
  ];
}

function sha256(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

function snapshotWorktree(root: string): string {
  const rows: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      if (name === '.git') continue;
      const abs = join(dir, name);
      const stat = lstatSync(abs);
      const rel = relative(root, abs).split(sep).join('/');
      if (stat.isSymbolicLink()) rows.push('L ' + rel + ' -> ' + readlinkSync(abs));
      else if (stat.isDirectory()) {
        rows.push('D ' + rel);
        walk(abs);
      } else if (stat.isFile()) rows.push('F ' + rel + ' ' + sha256(readFileSync(abs)));
    }
  };
  walk(root);
  return sha256(rows.join('\n'));
}

function expectJsonError(result: { status: number; stderr: string; stdout: string; json: any }, code?: string): void {
  assert.equal(result.status, 2, 'expected exit 2, got ' + result.status + ': ' + result.stdout);
  assert.equal(result.stderr, '', '--json errors must keep stderr empty');
  assert.ok(result.json !== null, 'stdout must be one JSON envelope: ' + result.stdout.slice(0, 200));
  assert.equal(result.json.schemaVersion, 1);
  assert.equal(result.json.ok, false);
  assert.ok(typeof result.json.error.code === 'string' && result.json.error.code.length > 0);
  if (code !== undefined) assert.equal(result.json.error.code, code);
  assert.equal(result.stdout.split('\n').length, 2, 'JSON envelope must be one line');
  assert.ok(!result.stdout.includes('\n    at '), 'no stack trace may leak');
}

function sampleStart(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    kind: 'start',
    runId: 'r-1',
    taskId: 'ACT-1',
    role: 'builder',
    runner: 'dsh-subagent',
    sessionRef: 'sess-1',
    startedAt: '2026-10-10T00:00:00.000Z',
    expiresAt: '2026-10-10T02:00:00.000Z',
    pid: null,
    ...overrides,
  };
}

test('T1 parse: start/stop projection tolerates bad lines and dedupes a repeated start', () => {
  const text = [
    JSON.stringify(sampleStart()),
    '{ not json',
    JSON.stringify(sampleStart()),
    JSON.stringify({ schemaVersion: 1, kind: 'stop', runId: 'r-x', taskId: 'ACT-1', stoppedAt: '2026-10-10T00:00:00Z', reason: 'bogus' }),
  ].join('\n');
  const projection = parseActiveRunsLedgerText(text);
  assert.equal(projection.invalid, 2);
  assert.equal(projection.active.length, 1);
  assert.equal(projection.active[0].runId, 'r-1');
  assert.equal(projection.active[0].taskId, 'ACT-1');
  assert.equal(projection.observedAt, null);
  assert.deepEqual(projection.expired, []);
});

test('T2 parse: stop removes the run; expiry is evaluated only with an explicit observedAt', () => {
  const start = JSON.stringify(sampleStart());
  const active = parseActiveRunsLedgerText(start + '\n');
  assert.equal(active.active.length, 1);
  const before = parseActiveRunsLedgerText(start + '\n', '2026-10-10T01:59:59.000Z');
  assert.equal(before.active.length, 1);
  const after = parseActiveRunsLedgerText(start + '\n', '2026-10-10T02:00:00.000Z');
  assert.equal(after.active.length, 0);
  assert.equal(after.expired.length, 1);
  assert.equal(after.expired[0].runId, 'r-1');
  const stopped = parseActiveRunsLedgerText(start + '\n' + JSON.stringify({
    schemaVersion: 1, kind: 'stop', runId: 'r-1', taskId: 'ACT-1', stoppedAt: '2026-10-10T00:30:00Z', reason: 'delivered',
  }) + '\n');
  assert.equal(stopped.active.length, 0);
  assert.deepEqual(stopped.stoppedRunIds, ['r-1']);
});

test('T3 CLI: task active start/list/stop returns single-line JSON with empty stderr and ledger outside the repo', () => {
  const { dir, flowHome, env } = makeProject();
  const started = runCli(startArgs(dir), env);
  assert.equal(started.status, 0, started.stderr);
  assert.equal(started.stderr, '');
  assert.equal(started.json.ok, true);
  assert.equal(started.json.command, 'task active start');
  assert.equal(started.json.action, 'started');
  assert.equal(started.json.taskId, 'ACT-1');
  assert.ok(String(started.json.runId).startsWith('active-'));
  assert.equal(started.json.startedAt, '2026-10-10T00:00:00.000Z');
  assert.equal(started.json.expiresAt, '2026-10-10T02:00:00.000Z');
  const ledgerPath = activeRunsLedgerPath(dir, { env });
  assert.equal(dirname(ledgerPath), join(flowHome, 'active-runs'));
  assert.ok(ledgerPath.endsWith('.jsonl'));
  assert.equal(started.json.ledgerPath, ledgerPath);
  assert.equal(existsSync(join(dir, '.git')), false, 'fixture is not a git repo; no repo pollution should be needed');

  const listed = runCli(['task', 'active', 'list', '--dir=' + dir, '--json'], env);
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(listed.stderr, '');
  assert.equal(listed.json.active.length, 1);
  assert.equal(listed.json.active[0].taskId, 'ACT-1');
  assert.equal(listed.json.active[0].sessionRef, 'sess-1');

  const stopped = runCli(['task', 'active', 'stop', '--task=ACT-1', '--dir=' + dir, '--now=2026-10-10T00:30:00Z', '--reason=delivered', '--json'], env);
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.equal(stopped.stderr, '');
  assert.equal(stopped.json.action, 'stopped');
  assert.equal(stopped.json.stopped.length, 1);
  assert.equal(stopped.json.stopped[0].reason, 'delivered');
  const after = runCli(['task', 'active', 'list', '--dir=' + dir, '--json'], env);
  assert.equal(after.json.active.length, 0);
});

test('T4 CLI: task active list is strictly read-only and creates no FLOW_HOME file or directory', () => {
  const { dir, flowHome, env } = makeProject();
  const listed = runCli(['task', 'active', 'list', '--dir=' + dir, '--json'], env);
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(listed.json.active.length, 0);
  assert.equal(listed.json.expired.length, 0);
  assert.equal(existsSync(join(flowHome, 'active-runs')), false);
  assert.equal(existsSync(flowHome), false);
});

test('T5 CLI: active-runs never modify the git worktree, index or agent-runs.jsonl', () => {
  const { dir, flowHome, env } = makeProject({ git: true });
  const before = snapshotWorktree(dir);
  const headBefore = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim();
  const started = runCli(startArgs(dir), env);
  assert.equal(started.status, 0, started.stderr);
  const stopped = runCli(['task', 'active', 'stop', '--task=ACT-1', '--dir=' + dir, '--json'], env);
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.equal(snapshotWorktree(dir), before);
  assert.equal(spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim(), headBefore);
  assert.equal(existsSync(join(dir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl')), false);
  const ledgerPath = activeRunsLedgerPath(dir, { env });
  assert.ok(ledgerPath.startsWith(join(flowHome, 'active-runs') + sep));
  assert.equal(existsSync(ledgerPath), true);
});


test('T6 CLI: duplicate start exits 1, --force supersedes, and stop without an active run exits 1', () => {
  const { dir, env } = makeProject();
  const first = runCli(startArgs(dir), env);
  assert.equal(first.status, 0, first.stderr);
  const duplicate = runCli(startArgs(dir), env);
  assert.equal(duplicate.status, 1);
  assert.equal(duplicate.stderr, '');
  assert.equal(duplicate.json.ok, false);
  assert.equal(duplicate.json.error.code, 'ACTIVE_RUN_EXISTS');
  const forced = runCli(startArgs(dir, ['--force']), env);
  assert.equal(forced.status, 0, forced.stderr);
  assert.deepEqual(forced.json.supersededRunIds, [first.json.runId]);
  const listed = runCli(['task', 'active', 'list', '--dir=' + dir, '--json'], env);
  assert.equal(listed.json.active.length, 1);
  assert.equal(listed.json.active[0].runId, forced.json.runId);
  const stopped = runCli(['task', 'active', 'stop', '--task=ACT-1', '--dir=' + dir, '--json'], env);
  assert.equal(stopped.status, 0, stopped.stderr);
  const nothing = runCli(['task', 'active', 'stop', '--task=ACT-1', '--dir=' + dir, '--json'], env);
  assert.equal(nothing.status, 1);
  assert.equal(nothing.json.error.code, 'NO_ACTIVE_RUN');
});

test('T7 CLI: start validates package, session, TTL, role, runner, pid, now and flags with exit 2 and no writes', () => {
  const { dir, env } = makeProject();
  const makeArgs = (overrides: Record<string, string> = {}): string[] => {
    const merged: Record<string, string> = {
      task: 'ACT-1',
      role: 'builder',
      runner: 'dsh-subagent',
      session: 'sess-1',
      dir,
      now: '2026-10-10T00:00:00Z',
      ...overrides,
    };
    const args = ['task', 'active', 'start'];
    for (const [name, value] of Object.entries(merged)) args.push('--' + name + '=' + value);
    args.push('--json');
    return args;
  };
  const cases: Array<[string[], string]> = [
    [makeArgs({ task: 'NOPE' }), 'TASK_PACKAGE_MISSING'],
    [makeArgs({ session: '' }), 'MISSING_SESSION'],
    [makeArgs({ 'ttl-minutes': '0' }), 'INVALID_TTL'],
    [makeArgs({ 'ttl-minutes': '481' }), 'INVALID_TTL'],
    [makeArgs({ 'ttl-minutes': 'abc' }), 'INVALID_TTL'],
    [makeArgs({ role: 'wizard' }), 'INVALID_ROLE'],
    [makeArgs({ runner: 'unknown' }), 'INVALID_RUNNER'],
    [makeArgs({ pid: '0' }), 'INVALID_PID'],
    [makeArgs({ now: 'bogus' }), 'INVALID_NOW'],
    [[...makeArgs(), '--bogus=1'], 'UNKNOWN_FLAG'],
  ];
  for (const [args, code] of cases) {
    expectJsonError(runCli(args, env), code);
  }
  assert.equal(existsSync(join(env.FLOW_HOME as string, 'active-runs')), false, 'invalid input must not create the ledger');
});

test('T8 CLI: TTL defaults to 120 minutes, accepts 480 and --now/--ttl-minutes shape expiresAt', () => {
  const { dir, env } = makeProject();
  const started = runCli(startArgs(dir), env);
  assert.equal(started.status, 0, started.stderr);
  assert.equal(Date.parse(started.json.expiresAt) - Date.parse(started.json.startedAt), 120 * 60 * 1000);
  const stopped = runCli(['task', 'active', 'stop', '--task=ACT-1', '--dir=' + dir, '--json'], env);
  assert.equal(stopped.status, 0, stopped.stderr);
  const max = runCli(startArgs(dir, ['--ttl-minutes=480']), env);
  assert.equal(max.status, 0, max.stderr);
  assert.equal(Date.parse(max.json.expiresAt) - Date.parse(max.json.startedAt), 480 * 60 * 1000);
});

test('T9 CLI: list --now reports expired markers while omitting --now keeps them active (deterministic)', () => {
  const { dir, env } = makeProject();
  const started = runCli(startArgs(dir, ['--ttl-minutes=30']), env);
  assert.equal(started.status, 0, started.stderr);
  const before = runCli(['task', 'active', 'list', '--dir=' + dir, '--json'], env);
  assert.equal(before.json.active.length, 1);
  assert.equal(before.json.expired.length, 0);
  const atBoundary = runCli(['task', 'active', 'list', '--dir=' + dir, '--now=2026-10-10T00:30:00Z', '--json'], env);
  assert.equal(atBoundary.json.active.length, 0);
  assert.equal(atBoundary.json.expired.length, 1);
  assert.equal(atBoundary.json.expired[0].runId, started.json.runId);
  const earlier = runCli(['task', 'active', 'list', '--dir=' + dir, '--now=2026-10-10T00:29:59Z', '--json'], env);
  assert.equal(earlier.json.active.length, 1);
});

test('T10 integration: flow progress marks active_marker in_progress, drops it after stop, and writes zero bytes', () => {
  const { dir, env } = makeProject();
  const started = runCli(startArgs(dir), env);
  assert.equal(started.status, 0, started.stderr);
  const ledgerPath = started.json.ledgerPath as string;
  const ledgerBefore = readFileSync(ledgerPath);
  const progress = runCli(['progress', '--dir=' + dir, '--json'], env);
  assert.equal(progress.status, 0, progress.stderr);
  const act1 = progress.json.tasks.find((task: any) => task.id === 'ACT-1');
  assert.equal(act1.status, 'in_progress');
  assert.equal(act1.reason, 'active_run_marker');
  assert.equal(act1.activeRunSource, 'active_marker');
  assert.equal(act1.activeRunStartedAt, '2026-10-10T00:00:00.000Z');
  assert.equal(act1.activeRunSessionRef, 'sess-1');
  assert.equal(progress.json.summary.inProgressCount, 1);
  assert.deepEqual(readFileSync(ledgerPath), ledgerBefore, 'flow progress must be strictly read-only');
  const stopped = runCli(['task', 'active', 'stop', '--task=ACT-1', '--dir=' + dir, '--json'], env);
  assert.equal(stopped.status, 0, stopped.stderr);
  const after = runCli(['progress', '--dir=' + dir, '--json'], env);
  assert.equal(after.json.tasks.find((task: any) => task.id === 'ACT-1').status, 'ready');
  assert.equal(after.json.tasks.find((task: any) => task.id === 'ACT-1').activeRunSource, null);
});

test('T11 core: recordActiveRunStart/Stop and readActiveRuns share the lock + atomic ledger path', () => {
  const { dir, env, flowHome } = makeProject();
  const options = { env, homeDir: () => flowHome };
  const started = recordActiveRunStart({
    projectDir: dir, taskId: 'ACT-2', role: 'auditor', runner: 'external', sessionRef: 'sess-core',
    ttlMinutes: 30, now: '2026-10-10T00:00:00Z', note: 'manual check', ...options,
  });
  assert.equal(started.record.taskId, 'ACT-2');
  assert.equal(started.record.note, 'manual check');
  const read = readActiveRuns(dir, { ...options, observedAt: '2026-10-10T00:29:00Z' });
  assert.equal(read.exists, true);
  assert.equal(read.projection.active.length, 1);
  assert.equal(read.projection.active[0].role, 'auditor');
  const stopped = recordActiveRunStop({ projectDir: dir, taskId: 'ACT-2', runId: started.record.runId, now: '2026-10-10T00:10:00Z', ...options });
  assert.equal(stopped.records.length, 1);
  assert.equal(stopped.records[0].reason, 'delivered');
  assert.equal(readActiveRuns(dir, options).projection.active.length, 0);
  assert.equal(existsSync(dirname(started.ledgerPath)), true);
  assert.throws(
    () => recordActiveRunStop({ projectDir: dir, taskId: 'ACT-2', ...options }),
    (error: unknown) => error instanceof ActiveRunsError && error.code === 'NO_ACTIVE_RUN' && error.exitCode === 1,
  );
});

test('T12 CLI: invalid FLOW_HOME is rejected with exit 2 and writes nothing', () => {
  const { dir } = makeProject();
  const env = { ...process.env, FLOW_HOME: 'relative/flow-home' };
  const result = runCli(startArgs(dir), env);
  expectJsonError(result, 'FLOW_HOME_INVALID');
  assert.equal(existsSync(join(dir, 'relative')), false);
});

test('T13 CLI: help succeeds, unknown subcommand and malformed argv exit 2 with single-line JSON errors', () => {
  const help = runCli(['task', 'active', '--help']);
  assert.equal(help.status, 0, help.stderr);
  assert.equal(help.stderr, '');
  assert.match(help.stdout, /Usage: flow task active start/);
  assert.match(help.stdout, /flow task active stop/);
  assert.match(help.stdout, /flow task active list/);
  assert.match(help.stdout, /\$FLOW_HOME\/active-runs/);
  expectJsonError(runCli(['task', 'active', 'bogus', '--json']), 'UNKNOWN_SUBCOMMAND');
  expectJsonError(runCli(['task', 'active', 'start', '--task=ACT-1', '--json']), 'MISSING_VALUE');
  expectJsonError(runCli(['task', 'active', 'list', 'positional', '--json']), 'UNEXPECTED_ARGUMENT');
});

test('T14 CLI: two tasks can be active at once and stop --run-id only stops the selected run', () => {
  const { dir, env } = makeProject();
  const a = runCli(startArgs(dir), env);
  const b = runCli([
    'task', 'active', 'start', '--task=ACT-2', '--role=builder', '--runner=manual', '--session=sess-2',
    '--dir=' + dir, '--now=2026-10-10T00:01:00Z', '--json',
  ], env);
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  const listed = runCli(['task', 'active', 'list', '--dir=' + dir, '--json'], env);
  assert.deepEqual(listed.json.active.map((entry: any) => entry.taskId), ['ACT-1', 'ACT-2']);
  const stopped = runCli(['task', 'active', 'stop', '--task=ACT-1', '--run-id=' + a.json.runId, '--dir=' + dir, '--json'], env);
  assert.equal(stopped.status, 0, stopped.stderr);
  const after = runCli(['task', 'active', 'list', '--dir=' + dir, '--json'], env);
  assert.deepEqual(after.json.active.map((entry: any) => entry.taskId), ['ACT-2']);
  const wrongRun = runCli(['task', 'active', 'stop', '--task=ACT-2', '--run-id=nope', '--dir=' + dir, '--json'], env);
  assert.equal(wrongRun.status, 1);
  assert.equal(wrongRun.json.error.code, 'NO_ACTIVE_RUN');
});
