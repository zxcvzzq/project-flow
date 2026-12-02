import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeRunStats,
  createRunId,
  detectActor,
  filterRunRecords,
  parseRunLog,
  pruneRunRecords,
  serializeRunLog,
  takeRecentRunRecords,
} from '../src/core/run-log.ts';
import type { RunLogRecord } from '../src/core/run-log.ts';
import { appendRunRecord, pruneRunRecordsFile, readRunRecords } from '../src/commands/run-log.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function record(overrides: Partial<RunLogRecord> = {}): RunLogRecord {
  return {
    schemaVersion: 1,
    runId: 'deadbeef',
    ts: '2026-10-26T00:00:00.000Z',
    command: 'gate',
    argv: ['gate'],
    cwd: '/tmp/flow',
    actor: 'alice',
    ci: false,
    head: null,
    worktreeHash: null,
    worktreeDirty: false,
    configHash: null,
    ok: true,
    durationMs: 10,
    steps: [],
    toolVersion: '0.0.1',
    ...overrides,
  };
}

test('P0 run log: runId is 8 hex chars, actor distinguishes CI from a local user', () => {
  assert.equal(createRunId(() => Buffer.from('deadbeef', 'hex')), 'deadbeef');
  assert.deepEqual(
    detectActor({ USER: 'alice', CI: 'false' } as NodeJS.ProcessEnv),
    { actor: 'alice', ci: false },
  );
  assert.deepEqual(
    detectActor({ GITHUB_ACTOR: 'ci-bot', GITHUB_ACTIONS: 'true' } as NodeJS.ProcessEnv),
    { actor: 'ci-bot', ci: true },
  );
  assert.deepEqual(detectActor({} as NodeJS.ProcessEnv), { actor: 'unknown', ci: false });
});

test('P0 run log: serialize/parse round-trip, bad lines are counted without throwing', () => {
  const first = record();
  const second = record({ runId: 'cafebabe', command: 'score', ok: false, ts: '2026-10-26T01:00:00.000Z' });
  const parsed = parseRunLog(`${serializeRunLog(first)}not-json\n${serializeRunLog(second)}\n`);
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.invalid, 1);
  assert.equal(parsed.records[1]?.command, 'score');
});

test('P0 run log: filter, take recent, stats and prune', () => {
  const records = [
    record({ runId: '00000001', ts: '2026-10-25T00:00:00.000Z', durationMs: 10, ok: true }),
    record({ runId: '00000002', ts: '2026-10-26T00:00:00.000Z', durationMs: 20, ok: true }),
    record({ runId: '00000003', ts: '2026-10-26T01:00:00.000Z', durationMs: 30, ok: false, actor: 'bob' }),
    record({ runId: '00000004', ts: '2026-10-26T02:00:00.000Z', durationMs: 40, ok: true }),
    record({ runId: '00000005', ts: '2026-10-26T03:00:00.000Z', durationMs: 50, ok: true }),
  ];
  assert.deepEqual(
    filterRunRecords(records, { since: '2026-10-26' }).map((item) => item.runId),
    ['00000002', '00000003', '00000004', '00000005'],
  );
  assert.deepEqual(
    filterRunRecords(records, { actor: 'BOB' }).map((item) => item.runId),
    ['00000003'],
  );
  assert.deepEqual(takeRecentRunRecords(records, 2).map((item) => item.runId), ['00000004', '00000005']);
  assert.equal(pruneRunRecords(records, 2).length, 2);

  const [stat] = computeRunStats(records);
  assert.equal(stat?.command, 'gate');
  assert.equal(stat?.total, 5);
  assert.equal(stat?.ok, 4);
  assert.equal(stat?.successRate, 80);
  assert.equal(stat?.p50Ms, 30);
  assert.equal(stat?.p95Ms, 50);
  assert.equal(stat?.lastFailureAt, '2026-10-26T01:00:00.000Z');
});

test('P0 run log IO: append, read, prune', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-runlog-'));
  try {
    appendRunRecord(dir, record({ runId: '00000001' }));
    appendRunRecord(dir, record({ runId: '00000002', ok: false }));
    const read = readRunRecords(dir);
    assert.equal(read.exists, true);
    assert.equal(read.records.length, 2);
    assert.equal(read.invalid, 0);
    assert.match(readFileSync(read.path, 'utf8'), /00000002/);

    const pruned = pruneRunRecordsFile(dir, 1);
    assert.deepEqual(
      { before: pruned.before, after: pruned.after },
      { before: 2, after: 1 },
    );
    assert.equal(readRunRecords(dir).records[0]?.runId, '00000002');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 gate writes the run log: log finds the same run by runId, --stats is readable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-gate-log-'));
  try {
    writeFileSync(
      join(dir, 'gate.json'),
      JSON.stringify({
        steps: [
          {
            id: 'noop',
            name: 'noop',
            command: 'node -e "process.exit(0)"',
            timeoutMs: 10_000,
          },
        ],
      }),
      'utf8',
    );

    const gate = spawnSync(process.execPath, [CLI, 'gate', '--dir=' + dir, '--json'], {
      encoding: 'utf8',
      cwd: dir,
    });
    assert.equal(gate.status, 0, gate.stderr);
    const report = JSON.parse(gate.stdout) as { runId?: string; ok: boolean };
    assert.match(report.runId ?? '', /^[0-9a-f]{8}$/);
    assert.equal(report.ok, true);

    const log = spawnSync(process.execPath, [CLI, 'log', '--dir=' + dir, '--json'], {
      encoding: 'utf8',
      cwd: dir,
    });
    assert.equal(log.status, 0, log.stderr);
    const parsed = JSON.parse(log.stdout) as {
      schemaVersion: number;
      entries: Array<{ runId: string; command: string; steps: Array<{ status: string }> }>;
      total: number;
      truncated: boolean;
    };
    assert.equal(parsed.schemaVersion, 1);
    assert.equal(parsed.total, 1);
    assert.equal(parsed.entries[0]?.runId, report.runId);
    assert.equal(parsed.entries[0]?.command, 'gate');
    assert.equal(parsed.entries[0]?.steps[0]?.status, 'passed');

    const stats = spawnSync(process.execPath, [CLI, 'log', '--dir=' + dir, '--stats', '--json'], {
      encoding: 'utf8',
      cwd: dir,
    });
    assert.equal(stats.status, 0, stats.stderr);
    const statJson = JSON.parse(stats.stdout) as {
      stats: Array<{ command: string; total: number; successRate: number }>;
    };
    assert.equal(statJson.stats[0]?.command, 'gate');
    assert.equal(statJson.stats[0]?.total, 1);
    assert.equal(statJson.stats[0]?.successRate, 100);

    const file = join(dir, 'docs', 'engineering', 'evidence', 'runs.jsonl');
    assert.equal(existsSync(file), true);
    assert.match(readFileSync(file, 'utf8'), new RegExp(report.runId ?? ''));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 run log: prune keeps the latest N entries, an empty log still reads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-log-prune-'));
  try {
    mkdirSync(join(dir, 'docs', 'engineering', 'evidence'), { recursive: true });
    assert.deepEqual(readRunRecords(dir), {
      path: join(dir, 'docs', 'engineering', 'evidence', 'runs.jsonl'),
      exists: false,
      records: [],
      invalid: 0,
    });
    const result = pruneRunRecordsFile(dir, 10);
    assert.equal(result.before, 0);
    assert.equal(result.after, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
