import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
