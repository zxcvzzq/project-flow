/**
 * PF-EFF-06 C2: the default scorecard scan merges the external runner-ledger
 * partition of each authorized clone (PF-EFF-04 location rule) in addition to
 * any FLOW_SCORECARD_ROOTS material — without the caller having to set an env
 * var for it (FLOW_HOME is optional; `runnerLedgerPaths` falls back to
 * `<home>/.project-flow`, injected here through the env seam so the test never
 * reads the developer's real home). Legacy in-repo rows stay readable and
 * byte-identical overlap collapses once.
 *
 * Red before the wiring: external-only rows were invisible (zero agent_run
 * evidence), so both tests below failed against PF-EFF-05-FIX HEAD.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildScorecardReport } from '../src/commands/scorecard.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function write(p: string, text: string): void {
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, text, 'utf8');
}

function ledgerRow(runId: string, at: string): string {
  return JSON.stringify({
    schemaVersion: 1, at, runId, taskId: 'T-SC', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0,
    failure: 'none', signal: '', durationMs: 1000,
    receiptPath: 'docs/engineering/tasks/交付-T-SC.md',
  });
}

/** Git repo with .flow.json (scorecard config read) and an authorized root entry. */
function makeClone(dir: string): void {
  write(join(dir, '.flow.json'), JSON.stringify({ project: 'sc-clone', kit: { path: '/kit', version: 'v' } }));
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.name', 'fx']);
  git(dir, ['config', 'user.email', 'fx@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-qm', 'base']);
}

function runScorecard(home: string, dir: string): Record<string, any> {
  const { envelope } = buildScorecardReport({
    request: { roots: ['g'], asOf: '2026-12-04T12:00:00.000Z' },
    env: { FLOW_SCORECARD_ROOTS: `g=${dir}`, FLOW_HOME: home, PATH: process.env.PATH ?? '' },
  });
  return envelope as Record<string, any>;
}

function runEvidenceIds(envelope: Record<string, any>): string[] {
  return ((envelope.evidence ?? []) as Array<{ id: string }>)
    .map((item) => item.id)
    .filter((id) => id.startsWith('E-run-'))
    .sort();
}

test('PF-EFF-06 C2: default scorecard scan includes the external runner-ledger partition (no env var needed by the caller)', (t) => {
  const home = tempDir('sc-home-');
  const ws = tempDir('sc-clone-');
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(ws, { recursive: true, force: true });
  });
  makeClone(ws);
  const partition = runnerLedgerPaths(ws, { env: { FLOW_HOME: home } });
  assert.equal(partition.inWorktree, false, 'a git clone routes flow run ledgers to the partition');
  write(partition.agentRuns, `${ledgerRow('r-ext-only', '2026-12-01T10:00:00.000Z')}\n`);

  const envelope = runScorecard(home, ws);
  assert.ok(
    runEvidenceIds(envelope).includes('E-run-r-ext-only'),
    `external partition row must surface in the default scan: ${JSON.stringify(runEvidenceIds(envelope))}`,
  );
});

test('PF-EFF-06 C2: legacy in-repo rows stay readable and byte-identical overlap collapses once', (t) => {
  const home = tempDir('sc-home-');
  const ws = tempDir('sc-clone-');
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(ws, { recursive: true, force: true });
  });
  makeClone(ws);
  const partition = runnerLedgerPaths(ws, { env: { FLOW_HOME: home } });
  const shared = ledgerRow('r-shared', '2026-12-01T10:00:00.000Z');
  const legacyOnly = ledgerRow('r-legacy', '2026-12-01T11:00:00.000Z');
  const externalOnly = ledgerRow('r-external', '2026-12-01T12:00:00.000Z');
  // The shared row is byte-identical in both files (post-migration copy).
  write(join(ws, 'docs/engineering/evidence/agent-runs.jsonl'), `${shared}\n${legacyOnly}\n`);
  write(partition.agentRuns, `${shared}\n${externalOnly}\n`);

  const ids = runEvidenceIds(runScorecard(home, ws));
  assert.deepEqual(ids, ['E-run-r-external', 'E-run-r-legacy', 'E-run-r-shared'],
    'legacy rows remain readable, external rows are added, byte-identical overlap collapses once');
});
