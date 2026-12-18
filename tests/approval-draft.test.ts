import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createApprovalDraft, readApprovalDraft } from '../src/core/approval-draft.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function fixture(run: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'pf-unsigned-draft-'));
  try {
    git(dir, 'init', '-q');
    git(dir, 'commit', '--allow-empty', '-m', 'plain fixture base');
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function git(dir: string, ...args: string[]): string {
  const result = spawnSync('git', ['-c', 'user.name=PF test', '-c', 'user.email=fixture@local.invalid',
    '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function cli(dir: string, ...args: string[]) {
  return spawnSync(process.execPath, [CLI, 'gate', 'approval', ...args], { cwd: dir, encoding: 'utf8', timeout: 10_000 });
}

const fields = ['--batch=batch-1', '--scope=case-b', '--scope=case-a', '--environment=isolated-fixture',
  '--budget-minutes=12'];

test('C1: local new writes reproducible exact-HEAD draft, visibly unsigned in both output forms', () => fixture((dir) => {
  const head = git(dir, 'rev-parse', 'HEAD');
  const first = cli(dir, 'new', ...fields, '--out=one.draft.json');
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /UNSIGNED \(no authorization\)/);
  const raw = readFileSync(join(dir, 'one.draft.json'), 'utf8');
  const draft = readApprovalDraft(raw);
  assert.equal(draft.status, 'UNSIGNED');
  assert.equal(draft.authorization, 'NONE');
  assert.equal(draft.reviewInput.targetHead, head);
  assert.equal(draft.reviewInput.environmentTarget, 'isolated-fixture');
  assert.equal(draft.reviewInput.budgetMinutes, 12);
  assert.deepEqual(draft.reviewInput.scope, ['case-a', 'case-b']);
  assert.equal(draft.reviewInputSha256, createHash('sha256').update(JSON.stringify(draft.reviewInput)).digest('hex'));
  const second = cli(dir, 'new', '--out=two.draft.json', ...fields.toReversed(), '--json');
  assert.equal(second.status, 0, second.stderr);
  const report = JSON.parse(second.stdout);
  assert.equal(report.schemaVersion, 1);
  assert.deepEqual(report.draft, draft);
  assert.equal(readFileSync(join(dir, 'two.draft.json'), 'utf8'), raw);
}));

test('C1: status is read-only, current then stale on new HEAD, reports new exact review target', () => fixture((dir) => {
  const run = cli(dir, 'new', ...fields, '--out=one.draft.json');
  assert.equal(run.status, 0, run.stderr);
  const draftPath = join(dir, 'one.draft.json');
  const before = readFileSync(draftPath, 'utf8');
  const args = ['status', '--draft=one.draft.json', '--batch=batch-1', '--json'];
  const current = cli(dir, ...args);
  assert.equal(current.status, 0, current.stderr);
  const currentReport = JSON.parse(current.stdout);
  assert.equal(currentReport.schemaVersion, 1);
  assert.equal(currentReport.state, 'CURRENT');
  git(dir, 'commit', '--allow-empty', '-m', 'plain fixture successor');
  const stale = cli(dir, ...args);
  assert.equal(stale.status, 1, stale.stderr);
  const report = JSON.parse(stale.stdout);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.state, 'STALE');
  assert.deepEqual(report.reasons, ['HEAD_CHANGED']);
  assert.deepEqual(report.reviewTarget, { targetHead: git(dir, 'rev-parse', 'HEAD'), batch: 'batch-1' });
  assert.equal(report.draft.authorization, 'NONE');
  assert.equal(readFileSync(draftPath, 'utf8'), before);
}));

test('C2: rejects missing environment, invalid budget, duplicate scope, and unrecognized signing option without output', () => fixture((dir) => {
  for (const input of [
    fields.filter((item) => !item.startsWith('--environment')),
    fields.map((item) => item.replace('isolated-fixture', 'TODO')),
    fields.map((item) => item.replace('12', '0')),
    [...fields, '--scope=case-a'],
    [...fields, '--sign'],
  ]) {
    const result = cli(dir, 'new', ...input, '--out=none.draft.json');
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.deepEqual(readdirSync(dir), ['.git']);
  }
}));

test('C2: exclusive output leaves existing bytes unchanged and cross-batch status is stale', () => fixture((dir) => {
  const path = join(dir, 'existing.draft.json');
  const original = 'existing unrelated document\n';
  writeFileSync(path, original);
  const refused = cli(dir, 'new', ...fields, '--out=existing.draft.json');
  assert.equal(refused.status, 2, refused.stdout + refused.stderr);
  assert.equal(readFileSync(path, 'utf8'), original);
  const newDraft = cli(dir, 'new', ...fields, '--out=one.draft.json');
  assert.equal(newDraft.status, 0, newDraft.stderr);
  const stale = cli(dir, 'status', '--draft=one.draft.json', '--batch=other-batch', '--json');
  assert.equal(stale.status, 1, stale.stderr);
  assert.deepEqual(JSON.parse(stale.stdout).reasons, ['BATCH_CHANGED']);
}));

test('C2: altered review fields cannot retain an earlier review digest', () => {
  const draft = createApprovalDraft({ targetHead: 'a'.repeat(40), batch: 'b', scope: ['c'],
    environmentTarget: 'test-env', budgetMinutes: 1 });
  draft.reviewInput.budgetMinutes = 2;
  assert.throws(() => readApprovalDraft(JSON.stringify(draft)), /does not match its digest/);
});
