import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

interface Project {
  dir: string;
  ledger: string;
}

function makeProject(t: { after: (fn: () => void) => void }, lines: string[] = []): Project {
  const dir = mkdtempSync(join(tmpdir(), 'flow-agent-runs-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidenceDir = join(dir, 'docs', 'engineering', 'evidence');
  mkdirSync(evidenceDir, { recursive: true });
  const ledger = join(evidenceDir, 'agent-runs.jsonl');
  writeFileSync(ledger, lines.length === 0 ? '' : lines.join('\n') + '\n');
  return { dir, ledger };
}

function entry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    at: '2026-12-01T10:00:00.000Z',
    runId: 'run-1',
    taskId: 'PF-RUNS-01',
    role: 'builder',
    profile: 'default',
    model: 'model-a',
    executor: 'codex',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 1200,
    receiptPath: 'docs/engineering/tasks/交付-PF-RUNS-01.md',
    ...overrides,
  };
}

function serialize(entries: Record<string, unknown>[]): string[] {
  return entries.map((item) => JSON.stringify(item));
}

function runCli(args: string[], cwd?: string): ReturnType<typeof spawnSync> {
  return spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    ...(cwd !== undefined ? { cwd } : {}),
  });
}

function parseJson(stdout: string): Record<string, any> {
  return JSON.parse(stdout) as Record<string, any>;
}

test('runs: a missing ledger exits 0, explains on stderr and returns an empty --json result', (t) => {
  const project = makeProject(t);
  rmSync(project.ledger, { force: true });
  const human = runCli(['runs', '--dir=' + project.dir]);
  assert.equal(human.status, 0, String(human.stderr));
  assert.match(String(human.stdout), /Agent run log is empty or has no matching records/);
  assert.match(String(human.stderr), /Agent run log not found/);
  assert.ok(String(human.stderr).includes(project.ledger));

  const json = runCli(['runs', '--dir=' + project.dir, '--json']);
  assert.equal(json.status, 0, String(json.stderr));
  assert.match(String(json.stderr), /Agent run log not found/);
  assert.deepEqual(parseJson(String(json.stdout)), {
    schemaVersion: 1,
    ok: true,
    path: project.ledger,
    total: 0,
    invalid: 0,
    records: [],
  });
});

test('runs: newest first by time, equal timestamps reversed file order; human fields complete', (t) => {
  const project = makeProject(t);
  const records = [
    entry({ runId: 'old', at: '2026-12-01T10:00:00.000Z' }),
    entry({ runId: 'same-first', at: '2026-12-01T12:00:00.000Z' }),
    entry({
      runId: 'same-second',
      at: '2026-12-01T12:00:00.000Z',
      failure: 'quota',
      reviewer: 'lead',
      attempt: 2,
      exitCode: 1,
    }),
    entry({ runId: 'middle', at: '2026-12-01T11:00:00.000Z' }),
  ];
  writeFileSync(project.ledger, serialize(records).join('\n') + '\n');

  const human = runCli(['runs', '--dir=' + project.dir]);
  assert.equal(human.status, 0, String(human.stderr));
  const stdout = String(human.stdout);
  const order = ['runId=same-second', 'runId=same-first', 'runId=middle', 'runId=old'].map((token) =>
    stdout.indexOf(token),
  );
  assert.ok(order.every((index) => index >= 0), stdout);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'human output must be newest first');
  assert.match(stdout, /taskId=PF-RUNS-01/);
  assert.match(stdout, /role=builder/);
  assert.match(stdout, /profile=default/);
  assert.match(stdout, /model=model-a/);
  assert.match(stdout, /executor=codex/);
  assert.match(stdout, /attempt=2/);
  assert.match(stdout, /exitCode=1/);
  assert.match(stdout, /failure=quota/);
  assert.match(stdout, /reviewer=lead/);
  const noneLine = stdout.split('\n').find((line) => line.includes('runId=old')) ?? '';
  assert.ok(noneLine.length > 0);
  assert.doesNotMatch(noneLine, /failure=/);

  const json = runCli(['runs', '--dir=' + project.dir, '--json']);
  assert.equal(json.status, 0, String(json.stderr));
  const parsed = parseJson(String(json.stdout));
  assert.deepEqual(
    parsed.records.map((item: Record<string, unknown>) => item.runId),
    ['same-second', 'same-first', 'middle', 'old'],
  );
  assert.deepEqual(parsed.records[0], records[2]);
  assert.equal(parsed.total, 4);
  assert.equal(parsed.invalid, 0);
});

test('runs: --task/--role filter exactly, can combine, and a miss exits 0', (t) => {
  const project = makeProject(t);
  writeFileSync(
    project.ledger,
    serialize([
      entry({ runId: 'a1', taskId: 'TASK-A', role: 'builder', at: '2026-12-01T10:00:00.000Z' }),
      entry({ runId: 'a2', taskId: 'TASK-A', role: 'auditor', at: '2026-12-01T11:00:00.000Z' }),
      entry({ runId: 'b1', taskId: 'TASK-B', role: 'builder', at: '2026-12-01T12:00:00.000Z' }),
      entry({ runId: 'a3', taskId: 'TASK-A', role: 'builder', at: '2026-12-01T12:00:00.000Z' }),
    ]).join('\n') + '\n',
  );

  const ids = (args: string[]): string[] =>
    parseJson(String(runCli(['runs', '--dir=' + project.dir, '--json', ...args]).stdout)).records.map(
      (item: Record<string, unknown>) => item.runId,
    );

  assert.deepEqual(ids(['--task=TASK-A']), ['a3', 'a2', 'a1']);
  assert.deepEqual(ids(['--role=builder']), ['a3', 'b1', 'a1']);
  assert.deepEqual(ids(['--task=TASK-A', '--role=builder']), ['a3', 'a1']);
  assert.deepEqual(ids(['--role=auditor']), ['a2']);

  const miss = runCli(['runs', '--dir=' + project.dir, '--task=TASK-MISSING']);
  assert.equal(miss.status, 0, String(miss.stderr));
  assert.match(String(miss.stdout), /Agent run log is empty or has no matching records/);
});

test('runs: --limit truncates records but total keeps the filtered count; default is 20', (t) => {
  const many = Array.from({ length: 25 }, (_, index) =>
    entry({
      runId: 'many-' + String(index).padStart(2, '0'),
      at: '2026-12-01T10:00:' + String(index).padStart(2, '0') + '.000Z',
    }),
  );
  const project = makeProject(t);
  writeFileSync(project.ledger, serialize(many).join('\n') + '\n');

  const defaultJson = parseJson(String(runCli(['runs', '--dir=' + project.dir, '--json']).stdout));
  assert.equal(defaultJson.total, 25);
  assert.equal(defaultJson.records.length, 20);
  assert.equal(defaultJson.records[0].runId, 'many-24');

  const limited = parseJson(
    String(runCli(['runs', '--dir=' + project.dir, '--limit=2', '--json']).stdout),
  );
  assert.equal(limited.total, 25);
  assert.deepEqual(
    limited.records.map((item: Record<string, unknown>) => item.runId),
    ['many-24', 'many-23'],
  );

  const human = runCli(['runs', '--dir=' + project.dir, '--limit=2']);
  assert.equal(human.status, 0, String(human.stderr));
  assert.match(String(human.stdout), /23 more; raise --limit to see them\./);
});

test('runs: bad lines count as invalid with a warning; valid records are projected onto AgentRunEntry', (t) => {
  const missingSchema: Record<string, unknown> = entry({ runId: 'missing-schema' });
  delete missingSchema.schemaVersion;
  const badType = entry({ runId: 'bad-type', attempt: '1' });
  const project = makeProject(t);
  writeFileSync(
    project.ledger,
    [
      JSON.stringify(entry({ runId: 'good', extra: 'dropped', reviewer: 'lead' })),
      'not json {',
      JSON.stringify(missingSchema),
      JSON.stringify(badType),
      '',
    ].join('\n') + '\n',
  );

  const json = runCli(['runs', '--dir=' + project.dir, '--json']);
  assert.equal(json.status, 0, String(json.stderr));
  const parsed = parseJson(String(json.stdout));
  assert.equal(parsed.invalid, 3);
  assert.equal(parsed.total, 1);
  assert.equal(parsed.records.length, 1);
  assert.deepEqual(parsed.records[0], entry({ runId: 'good', reviewer: 'lead' }));
  assert.equal('extra' in parsed.records[0], false);
  assert.match(String(json.stderr), /Warning: skipped 3 unparsable lines in the agent run log/);
  assert.doesNotMatch(String(json.stderr), /^\s+at /m);

  const human = runCli(['runs', '--dir=' + project.dir]);
  assert.equal(human.status, 0, String(human.stderr));
  assert.match(String(human.stderr), /Warning: skipped 3 unparsable lines in the agent run log/);
  assert.match(String(human.stdout), /runId=good/);
});

test('runs: invalid --limit and empty filter values exit 2 with usage and no stack trace', (t) => {
  const project = makeProject(t);
  for (const value of ['0', '-1', '1.5', 'abc']) {
    const result = runCli(['runs', '--dir=' + project.dir, '--limit=' + value]);
    assert.equal(result.status, 2, '--limit=' + value + ' must exit 2');
    assert.match(String(result.stderr), /--limit must be a positive integer/);
    assert.match(String(result.stderr), /Usage: flow runs/);
    assert.doesNotMatch(String(result.stderr), /^\s+at /m);
  }

  const emptyTask = runCli(['runs', '--dir=' + project.dir, '--task=']);
  assert.equal(emptyTask.status, 2);
  assert.match(String(emptyTask.stderr), /--task requires a non-empty task ID/);

  const json = runCli(['runs', '--dir=' + project.dir, '--limit=0', '--json']);
  assert.equal(json.status, 2);
  assert.equal(String(json.stderr), '');
  const envelope = parseJson(String(json.stdout));
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error.code, 'usage');
});

test('runs: a missing directory and unknown flags exit 2; --dir defaults to the current directory', (t) => {
  const project = makeProject(t);
  writeFileSync(project.ledger, serialize([entry({ runId: 'cwd-run' })]).join('\n') + '\n');

  const fromCwd = runCli(['runs', '--json'], project.dir);
  assert.equal(fromCwd.status, 0, String(fromCwd.stderr));
  assert.equal(parseJson(String(fromCwd.stdout)).records[0].runId, 'cwd-run');

  const missingDir = runCli(['runs', '--dir=' + join(project.dir, 'nope')]);
  assert.equal(missingDir.status, 2);
  assert.match(String(missingDir.stderr), /runs:/);
  assert.doesNotMatch(String(missingDir.stderr), /^\s+at /m);

  const unknown = runCli(['runs', '--nope']);
  assert.equal(unknown.status, 2);
  assert.match(String(unknown.stderr), /Usage: flow runs/);
});

// ---------------------------------------------------------------------------
// PF-EFF-04 — external per-project ledgers, merged reads, no silent loss
// ---------------------------------------------------------------------------

test('PF-EFF-04: non-git projects resolve to the legacy in-worktree paths', async () => {
  const { runnerLedgerPaths } = await import('../src/core/agent-runs.ts');
  const dir = mkdtempSync(join(tmpdir(), 'flow-eff04-nongit-'));
  try {
    const paths = runnerLedgerPaths(dir, { env: { FLOW_HOME: dir } });
    assert.equal(paths.inWorktree, true);
    assert.equal(paths.agentRuns, join(dir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'));
    assert.equal(paths.quota, join(dir, 'docs', 'engineering', 'evidence', 'quota.jsonl'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function gitProject(t: { after: (fn: () => void) => void }): Promise<{ dir: string; env: NodeJS.ProcessEnv }> {
  const { mkdirSync: mk, writeFileSync: wf } = await import('node:fs');
  const dir = mkdtempSync(join(tmpdir(), 'flow-eff04-git-'));
  const home = mkdtempSync(join(tmpdir(), 'flow-eff04-home-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  });
  mk(join(dir, 'docs', 'engineering', 'evidence'), { recursive: true });
  execFileSync('git', ['init', '--quiet'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: dir });
  wf(join(dir, 'seed.txt'), 'seed\n');
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'baseline'], { cwd: dir });
  return { dir, env: { ...process.env, FLOW_HOME: home } };
}

test('PF-EFF-04: readAgentRunRecords merges legacy in-repo rows with external rows', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t as never);
  const legacyRow = entry({ runId: 'legacy-only', model: 'legacy-model' });
  const dupRow = entry({ runId: 'dup', model: 'shared-copy' });
  const clashLegacy = entry({ runId: 'clash', model: 'legacy-side' });
  writeFileSync(
    join(dir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'),
    `${JSON.stringify(legacyRow)}\n${JSON.stringify(dupRow)}\n${JSON.stringify(clashLegacy)}\n`,
  );
  const paths = core.runnerLedgerPaths(dir, { env });
  assert.equal(paths.inWorktree, false);
  // the migration overlap: one row exists byte-identically in both sources
  core.appendLedgerLine(paths.agentRuns, JSON.stringify(dupRow), 'test:dup-external');
  core.appendLedgerLine(paths.agentRuns, JSON.stringify(entry({ runId: 'external-only', model: 'external-model' })), 'test:ext');
  // same runId+attempt but different content: kept on both sides so it stays visible
  core.appendLedgerLine(paths.agentRuns, JSON.stringify(entry({ runId: 'clash', model: 'external-side' })), 'test:clash');

  const result = core.readAgentRunRecords(dir, false, { env });
  assert.equal(result.exists, true);
  const ids = result.records.map((record) => record.runId);
  assert.deepEqual(ids, ['legacy-only', 'clash', 'dup', 'external-only', 'clash']);
  assert.equal(ids.filter((id) => id === 'dup').length, 1, 'the byte-identical overlap collapses once');
  assert.equal(ids.filter((id) => id === 'clash').length, 2, 'a same-key content conflict must not be silently resolved');
});

test('PF-EFF-04: invalid FLOW_HOME on a git project throws instead of silently dropping rows', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir } = await gitProject(t as never);
  assert.throws(
    () => core.readAgentRunRecords(dir, false, { env: { FLOW_HOME: 'relative/nope' } }),
    (error: unknown) => {
      assert.ok(error instanceof core.AgentRunsInputError);
      assert.match((error as Error).message, /FLOW_HOME/);
      return true;
    },
  );
});

test('PF-EFF-04: an unreadable external ledger throws and never hides the failure', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t as never);
  const paths = core.runnerLedgerPaths(dir, { env });
  mkdirSync(paths.agentRuns, { recursive: true }); // a directory where a file must be
  writeFileSync(join(dir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'), `${JSON.stringify(entry())}\n`);
  assert.throws(
    () => core.readAgentRunRecords(dir, false, { env }),
    (error: unknown) => error instanceof core.AgentRunsInputError,
  );
});

test('PF-EFF-04: runs CLI on a git project lists legacy and external rows together', async (tLocal) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(tLocal);
  writeFileSync(
    join(dir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'),
    `${JSON.stringify(entry({ runId: 'cli-legacy' }))}\n`,
  );
  const paths = core.runnerLedgerPaths(dir, { env });
  core.appendLedgerLine(paths.agentRuns, JSON.stringify(entry({ runId: 'cli-external' })), 'test:cli');
  const result = spawnSync(process.execPath, [CLI, 'runs', `--dir=${dir}`, '--json'], {
    encoding: 'utf8',
    cwd: dir,
    env,
  });
  assert.equal(result.status, 0, result.stderr);
  const payload = parseJson(String(result.stdout)) as { records: Array<{ runId: string }> };
  const ids = payload.records.map((record) => record.runId);
  assert.ok(ids.includes('cli-legacy'));
  assert.ok(ids.includes('cli-external'));
});

// ---------------------------------------------------------------------------
// PF-EFF-04-FIX — a failed git probe is an error, never a "non-git" fallback (audit F1)
// ---------------------------------------------------------------------------

/** A temp bin dir with a fake `git` executable; returned dir is meant to go in front of PATH. */
function fakeGitBin(t: { after: (fn: () => void) => void }, script: string): string {
  const bin = mkdtempSync(join(tmpdir(), 'flow-eff04fix-bin-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, 'git'), script);
  chmodSync(join(bin, 'git'), 0o755);
  return bin;
}

function withPath(pathValue: string, fn: () => void): void {
  const saved = process.env.PATH;
  process.env.PATH = pathValue;
  try {
    fn();
  } finally {
    process.env.PATH = saved;
  }
}

/** Probe failures must raise AgentRunsInputError naming the project path and the underlying error. */
function assertProbeFailure(
  core: typeof import('../src/core/agent-runs.ts'),
  dir: string,
  fn: () => unknown,
  reasonPattern: RegExp,
): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof core.AgentRunsInputError, `expected AgentRunsInputError, got ${String(error)}`);
    assert.ok(error.message.includes(dir), `message must name the project path: ${error.message}`);
    assert.match(error.message, /git probe failed/i);
    assert.match(error.message, reasonPattern);
    assert.equal(error.path, dir);
    return true;
  });
}

test('PF-EFF-04-FIX C1: git exiting 128 with a non-not-a-repository message fails closed, no in-worktree ledger', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t); // built with the real git before any shim
  const bin = fakeGitBin(t, [
    '#!/bin/sh',
    `echo "fatal: detected dubious ownership in repository at '${dir}'" >&2`,
    'exit 128',
    '',
  ].join('\n'));
  withPath(`${bin}:${process.env.PATH}`, () => {
    assertProbeFailure(core, dir, () => core.runnerLedgerPaths(dir, { env }), /dubious ownership/);
    // the reader must fail the same way — never silently fall back to the in-worktree ledger
    assertProbeFailure(core, dir, () => core.readAgentRunRecords(dir, false, { env }), /dubious ownership/);
  });
  assert.equal(existsSync(join(dir, 'docs', 'engineering', 'evidence', 'quota.jsonl')), false);
  assert.equal(existsSync(join(dir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl')), false);
});

test('PF-EFF-04-FIX C1: an unexpected git exit code surfaces the code and stderr', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const bin = fakeGitBin(t, '#!/bin/sh\necho "fatal: repository looks like garbage" >&2\nexit 65\n');
  withPath(`${bin}:${process.env.PATH}`, () => {
    assertProbeFailure(core, dir, () => core.runnerLedgerPaths(dir, { env }), /exited 65.*garbage/s);
  });
});

test('PF-EFF-04-FIX C1: git missing from PATH fails closed (spawn ENOENT is not "non-git")', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const emptyBin = mkdtempSync(join(tmpdir(), 'flow-eff04fix-empty-'));
  t.after(() => rmSync(emptyBin, { recursive: true, force: true }));
  withPath(emptyBin, () => {
    assertProbeFailure(core, dir, () => core.runnerLedgerPaths(dir, { env }), /not on PATH/);
  });
});

test('PF-EFF-04-FIX C1: a non-executable git binary (EACCES) fails closed', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const bin = fakeGitBin(t, '#!/bin/sh\nexit 0\n');
  chmodSync(join(bin, 'git'), 0o644);
  // A single-entry PATH makes libuv report the non-executable hit as EACCES
  // instead of skipping it while scanning the remaining entries.
  withPath(bin, () => {
    assertProbeFailure(core, dir, () => core.runnerLedgerPaths(dir, { env }), /not be executed.*EACCES/s);
  });
});

test('PF-EFF-04-FIX C1: a git probe that exceeds its timeout fails closed (~5s by design)', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const bin = fakeGitBin(t, '#!/bin/sh\nsleep 30\n');
  withPath(`${bin}:${process.env.PATH}`, () => {
    assertProbeFailure(core, dir, () => core.runnerLedgerPaths(dir, { env }), /timed out/);
  });
});

test('PF-EFF-04-FIX C1: a corrupt repository (bogus .git gitdir, empty .git dir) fails closed instead of claiming non-git', (t) => {
  return import('../src/core/agent-runs.ts').then((core) => {
    const dir = mkdtempSync(join(tmpdir(), 'flow-eff04fix-badgit-'));
    const dir2 = mkdtempSync(join(tmpdir(), 'flow-eff04fix-emptygit-'));
    t.after(() => {
      rmSync(dir, { recursive: true, force: true });
      rmSync(dir2, { recursive: true, force: true });
    });
    // a .git file whose gitdir target does not exist: git errors with
    // "not a git repository: <path>" (no "parent directories" wording) -> probe failure
    writeFileSync(join(dir, '.git'), 'gitdir: /nonexistent/repo/.git\n');
    assertProbeFailure(core, dir, () => core.runnerLedgerPaths(dir, { env: { FLOW_HOME: dir } }), /not a git repository: \/nonexistent/);
    // an empty .git dir: git answers the canonical "not a repository (or any of the parent
    // directories)" message, but the visible .git entry means a corrupt/permission-deprived
    // repository attempt, never a genuine scratch dir
    mkdirSync(join(dir2, '.git'));
    assert.throws(() => core.runnerLedgerPaths(dir2, { env: { FLOW_HOME: dir2 } }), (error: unknown) => {
      assert.ok(error instanceof core.AgentRunsInputError, String(error));
      assert.ok(error.message.includes(dir2));
      assert.match(error.message, /corrupt or unreadable/i);
      assert.equal(error.path, dir2);
      return true;
    });
    assert.equal(existsSync(join(dir2, 'docs')), false);
  });
});

test('PF-EFF-04-FIX C2: a genuine non-git scratch directory still resolves to the legacy in-worktree paths', async () => {
  const core = await import('../src/core/agent-runs.ts');
  const dir = mkdtempSync(join(tmpdir(), 'flow-eff04fix-nongit-'));
  try {
    const paths = core.runnerLedgerPaths(dir, { env: { FLOW_HOME: dir } });
    assert.equal(paths.inWorktree, true);
    assert.equal(paths.agentRuns, join(dir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'));
    assert.equal(paths.quota, join(dir, 'docs', 'engineering', 'evidence', 'quota.jsonl'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('PF-EFF-04-FIX C2: a normal git worktree still resolves to the external per-project ledger', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const paths = core.runnerLedgerPaths(dir, { env });
  assert.equal(paths.inWorktree, false);
  const home = env.FLOW_HOME ?? '';
  assert.ok(home !== '' && paths.agentRuns.startsWith(join(home, 'runner-ledger')), paths.agentRuns);
});

// ---------------------------------------------------------------------------
// PF-EFF-04-FIX2 — the not-repository guard walks the ancestor chain (audit F-01)
// ---------------------------------------------------------------------------

/** Committed `sub/` package directory inside a real git project (monorepo layout). */
async function addCommittedSubdir(dir: string): Promise<string> {
  const sub = join(dir, 'sub');
  mkdirSync(sub);
  writeFileSync(join(sub, 'note.txt'), 'x\n');
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'sub'], { cwd: dir });
  return sub;
}

/** The corrupt-ancestor error must name the start dir, the ancestor and the git fatal. */
function assertCorruptAncestor(
  core: typeof import('../src/core/agent-runs.ts'),
  error: unknown,
  sub: string,
  repo: string,
): boolean {
  assert.ok(error instanceof core.AgentRunsInputError, `expected AgentRunsInputError, got ${String(error)}`);
  assert.equal(error.path, sub, 'error.path must be the project directory that was asked about');
  assert.ok(error.message.includes(sub), `message must name the project path: ${error.message}`);
  assert.ok(error.message.includes(repo), `message must name the corrupt ancestor: ${error.message}`);
  assert.match(error.message, /corrupt or unreadable/i);
  // C2 contract: the structured error also carries the underlying git error verbatim.
  assert.match(error.message, /not a git repository \(or any of the parent directories\)/);
  return true;
}

test('PF-EFF-04-FIX2 C1: an emptied ancestor .git (real corruption) fails closed from a subdirectory, both readers', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const sub = await addCommittedSubdir(dir);
  // Real reproduction (not a shim): remove the .git contents but keep the directory entry,
  // so git from repo/sub answers the canonical not-a-repository message.
  rmSync(join(dir, '.git'), { recursive: true, force: true });
  mkdirSync(join(dir, '.git'));
  assert.throws(() => core.runnerLedgerPaths(sub, { env }), (error: unknown) => assertCorruptAncestor(core, error, sub, dir));
  // the reader must fail the same way — never silently use the in-worktree ledger of a corrupt clone
  assert.throws(() => core.readAgentRunRecords(sub, false, { env }), (error: unknown) => assertCorruptAncestor(core, error, sub, dir));
  // fail-closed means zero writes: no in-worktree ledger, no partition created under FLOW_HOME.
  assert.equal(existsSync(join(sub, 'docs')), false);
  assert.equal(existsSync(join(env.FLOW_HOME ?? '', 'runner-ledger')), false);
});

test('PF-EFF-04-FIX2 C1: an unreadable ancestor .git (chmod 000) fails closed from a subdirectory', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const sub = await addCommittedSubdir(dir);
  const gitDir = join(dir, '.git');
  chmodSync(gitDir, 0o000);
  try {
    assert.throws(
      () => core.runnerLedgerPaths(sub, { env }),
      (error: unknown) => assertCorruptAncestor(core, error, sub, dir),
    );
  } finally {
    chmodSync(gitDir, 0o700); // gitProject's rmSync cleanup needs to recurse again
  }
});

test('PF-EFF-04-FIX2 C1: a fake git shim reproducing the canonical message fails closed while an ancestor .git is visible', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const sub = await addCommittedSubdir(dir);
  // The shim reproduces exactly what real git prints from repo/sub of a corrupt clone root
  // (audit C1.md F-01). A visible ancestor .git entry plus a canonical refusal is an
  // ambiguous repository attempt — never treated as a genuine scratch dir (red line).
  const bin = fakeGitBin(t, [
    '#!/bin/sh',
    'echo "fatal: not a git repository (or any of the parent directories): .git" >&2',
    'exit 128',
    '',
  ].join('\n'));
  withPath(`${bin}:${process.env.PATH}`, () => {
    assert.throws(
      () => core.runnerLedgerPaths(sub, { env }),
      (error: unknown) => assertCorruptAncestor(core, error, sub, dir),
    );
    assert.throws(
      () => core.readAgentRunRecords(sub, false, { env }),
      (error: unknown) => assertCorruptAncestor(core, error, sub, dir),
    );
  });
});

test('PF-EFF-04-FIX2 C1: a nested subdirectory of a genuine non-git scratch tree keeps the legacy in-worktree paths', async () => {
  const core = await import('../src/core/agent-runs.ts');
  const dir = mkdtempSync(join(tmpdir(), 'flow-eff04fix2-nongit-'));
  try {
    const deep = join(dir, 'packages', 'app');
    mkdirSync(deep, { recursive: true });
    const paths = core.runnerLedgerPaths(deep, { env: { FLOW_HOME: dir } });
    assert.equal(paths.inWorktree, true);
    assert.equal(paths.agentRuns, join(deep, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'));
    assert.equal(paths.quota, join(deep, 'docs', 'engineering', 'evidence', 'quota.jsonl'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('PF-EFF-04-FIX2 C1: a subdirectory of a healthy repository still resolves to the external ledger', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const sub = await addCommittedSubdir(dir);
  const paths = core.runnerLedgerPaths(sub, { env });
  assert.equal(paths.inWorktree, false, 'the ancestor walk must never fire when git answers with a common dir');
  const home = env.FLOW_HOME ?? '';
  assert.ok(home !== '' && paths.agentRuns.startsWith(join(home, 'runner-ledger')), paths.agentRuns);
  assert.equal(
    core.runnerLedgerPaths(sub, { env }).agentRuns,
    paths.agentRuns,
    'resolving from a subdirectory and from the root must pick the same partition',
  );
});

// ---------------------------------------------------------------------------
// PF-EFF-04-FIX3 — symlink aliases into the corrupt ancestor chain (audit F-A1)
// ---------------------------------------------------------------------------

/** Committed `sub/` whose clone-root `.git` was then really emptied, plus an outside alias. */
async function corruptRootWithAlias(
  t: { after: (fn: () => void) => void },
  prefix: string,
): Promise<{ dir: string; sub: string; link: string; env: NodeJS.ProcessEnv }> {
  const { dir, env } = await gitProject(t);
  const sub = await addCommittedSubdir(dir);
  rmSync(join(dir, '.git'), { recursive: true, force: true });
  mkdirSync(join(dir, '.git'));
  // The exact F-A1 shape (PF-EFF-04-FIX2-AUD C1.md): the alias lives OUTSIDE the corrupt
  // clone root, so the logical chain link → tmp-parent → / never visits the corrupt `.git`
  // while git's own physical walk does.
  const outside = mkdtempSync(join(tmpdir(), `${prefix}-alias-`));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  const link = join(outside, 'link');
  symlinkSync(sub, link);
  return { dir, sub, link, env };
}

test('PF-EFF-04-FIX3 C1: a symlink alias into a corrupt clone root fails closed on both readers', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, link, env } = await corruptRootWithAlias(t, 'flow-eff04fix3-c1');
  // The ancestor must be named by its physical path — that is where the visible .git lives.
  const realRepo = realpathSync(dir);
  assert.throws(
    () => core.runnerLedgerPaths(link, { env }),
    (error: unknown) => assertCorruptAncestor(core, error, link, realRepo),
  );
  assert.throws(
    () => core.readAgentRunRecords(link, false, { env }),
    (error: unknown) => assertCorruptAncestor(core, error, link, realRepo),
  );
  // fail-closed means zero writes: nothing appears in the real subtree, no partition is created.
  assert.equal(existsSync(join(dir, 'sub', 'docs')), false);
  assert.equal(existsSync(join(env.FLOW_HOME ?? '', 'runner-ledger')), false);
});

test('PF-EFF-04-FIX3 C1: a corrupt .git visible only on the logical side of an alias still fails closed', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  await addCommittedSubdir(dir);
  rmSync(join(dir, '.git'), { recursive: true, force: true });
  mkdirSync(join(dir, '.git'));
  // Mirror-image alias: the link sits UNDER the corrupt root but points to a genuinely
  // non-git tree elsewhere. git's physical walk confirms "no repository"; only the logical
  // chain from the link's parent sees the corrupt .git. A realpath-only fix would regress
  // this case, so the guard must keep covering it.
  const elsewhere = mkdtempSync(join(tmpdir(), 'flow-eff04fix3-out-'));
  t.after(() => rmSync(elsewhere, { recursive: true, force: true }));
  const nested = join(elsewhere, 'packages', 'app');
  mkdirSync(nested, { recursive: true });
  const link = join(dir, 'sub', 'escape');
  symlinkSync(nested, link);
  assert.throws(
    () => core.runnerLedgerPaths(link, { env }),
    (error: unknown) => assertCorruptAncestor(core, error, link, dir),
  );
  assert.equal(existsSync(join(nested, 'docs')), false);
});

test('PF-EFF-04-FIX3 C2: a healthy repository subdirectory reached through a symlink keeps the external partition', async (t) => {
  const core = await import('../src/core/agent-runs.ts');
  const { dir, env } = await gitProject(t);
  const sub = await addCommittedSubdir(dir);
  const outside = mkdtempSync(join(tmpdir(), 'flow-eff04fix3-healthy-alias-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  const link = join(outside, 'link');
  symlinkSync(sub, link);
  const paths = core.runnerLedgerPaths(link, { env });
  assert.equal(paths.inWorktree, false, 'a symlink must never flip a healthy repository to the scratch fallback');
  const home = env.FLOW_HOME ?? '';
  assert.ok(home !== '' && paths.agentRuns.startsWith(join(home, 'runner-ledger')), paths.agentRuns);
  assert.equal(
    paths.agentRuns,
    core.runnerLedgerPaths(sub, { env }).agentRuns,
    'the alias and the real subdirectory must pick the same partition',
  );
});

test('PF-EFF-04-FIX3 C2: a genuine non-git directory reached through a symlink keeps the legacy in-worktree paths', async () => {
  const core = await import('../src/core/agent-runs.ts');
  const base = mkdtempSync(join(tmpdir(), 'flow-eff04fix3-nongit-'));
  try {
    const deep = join(base, 'packages', 'app');
    mkdirSync(deep, { recursive: true });
    const link = join(base, 'link');
    symlinkSync(deep, link);
    const paths = core.runnerLedgerPaths(link, { env: { FLOW_HOME: base } });
    assert.equal(paths.inWorktree, true, 'both chains are clean, so the legacy scratch behavior must be kept');
    assert.equal(paths.agentRuns, join(link, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'));
    assert.equal(paths.quota, join(link, 'docs', 'engineering', 'evidence', 'quota.jsonl'));
    assert.equal(paths.root, link, 'the logical path stays the partition root for a scratch dir');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
