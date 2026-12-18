import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  previewDisposableArchive, rehearseDisposableArchiveRestore,
  type ArchiveRestoreFixtureBinding, type FixtureArchiveCurrent, type SyntheticArchiveDecision,
} from '../src/core/archive-restore.ts';

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const reviewAt = '2026-04-04T01:00:00.000Z';

function currentFor(binding: ArchiveRestoreFixtureBinding): FixtureArchiveCurrent {
  return {
    candidateRef: binding.targetRef, sourceHead: binding.sourceHead, targetCommit: binding.targetCommit,
    inventorySha256: binding.inventorySha256, archiveManifestSha256: binding.manifestSha256,
    merged: true, inUse: false, dirty: false, archiveRecoverable: true,
  };
}
function decisionFor(binding: ArchiveRestoreFixtureBinding): SyntheticArchiveDecision {
  return { state: 'synthetic-review', expiresAt: '2026-04-04T02:00:00.000Z', targetRef: binding.targetRef,
    targetCommit: binding.targetCommit, manifestSha256: binding.manifestSha256 };
}
function readGit(cwd: string, args: string[]): string {
  const result = spawnSync('git', ['--no-optional-locks', '-C', cwd, ...args], {
    env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
function fingerprint(root: string) {
  const dirs = [root, join(root, '.git')];
  return {
    entries: dirs.map((path) => readdirSync(path).sort()),
    index: sha256(readFileSync(join(root, '.git/index'))),
    refs: readGit(root, ['for-each-ref', '--format=%(refname):%(objectname)']),
    head: readGit(root, ['rev-parse', 'HEAD']),
    dirty: readGit(root, ['status', '--porcelain']),
    receipt: sha256(readFileSync(join(root, 'fixture-receipt.md'))),
    evidence: sha256(readFileSync(join(root, 'fixture-evidence.txt'))),
  };
}
test('archive restore: verify the real bundle, immutable object addresses, old receipt, and untracked evidence in a separate disposable root', (t) => {
  const restored = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(restored.root, { recursive: true, force: true })); // only the test-owned fixture
  const { binding: b, store, source, recoveredRoot } = restored;
  assert.notEqual(source, recoveredRoot);
  assert.equal(dirname(source), dirname(recoveredRoot));
  assert.equal(readGit(source, ['rev-parse', b.targetRef]), b.targetCommit);
  assert.equal(readGit(recoveredRoot, ['rev-parse', b.targetRef]), b.targetCommit);
  assert.equal(readGit(recoveredRoot, ['rev-parse', 'HEAD']), b.targetCommit);
  assert.equal(readGit(recoveredRoot, ['rev-parse', 'HEAD^{tree}']), b.targetTree);
  assert.equal(readGit(recoveredRoot, ['rev-parse', 'HEAD:fixture-receipt.md']), b.receiptBlob);
  for (const [hash, suffix] of [
    [b.bundleSha256, '.bundle'], [b.manifestSha256, '.manifest.json'], [b.inventorySha256, '.inventory.json'],
    [b.receiptSha256, '.receipt.txt'], [b.evidenceSha256, '.evidence.txt'],
  ]) assert.equal(sha256(readFileSync(join(store, hash + suffix))), hash);
  const inventory = JSON.parse(readFileSync(join(store, b.inventorySha256 + '.inventory.json'), 'utf8'));
  assert.equal(inventory.schema, 'archive-inventory.v1');
  assert.equal(inventory.readOnlyCheck.unchanged, true);
  assert.equal(inventory.branches.find((row: { name: string }) => row.name === 'fixture-history').tipOid, b.targetCommit);
  const bundleHeads = readGit(recoveredRoot, ['bundle', 'list-heads', join(store, b.bundleSha256 + '.bundle')]);
  assert.equal(bundleHeads, b.targetCommit + ' ' + b.targetRef);
  for (const root of [source, recoveredRoot]) {
    assert.equal(readGit(root, ['ls-files', '--', 'fixture-evidence.txt']), '');
    assert.equal(sha256(readFileSync(join(root, 'fixture-evidence.txt'))), b.evidenceSha256);
    assert.equal(sha256(readFileSync(join(root, 'fixture-receipt.md'))), b.receiptSha256);
  }
});
test('archive restore: exact synthetic fixture review yields one inert target and no authority or filesystem changes', (t) => {
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true })); // only the test-owned fixture
  const b = fixture.binding;
  const unrelated = join(fixture.root, 'other-fixture');
  mkdirSync(unrelated);
  writeFileSync(join(unrelated, 'sentinel.txt'), 'independent fixture untouched\n');
  const sources = [fingerprint(fixture.source), fingerprint(fixture.recoveredRoot)];
  const storeBefore = readdirSync(fixture.store).map((key) => [key, sha256(readFileSync(join(fixture.store, key)))]);
  const preview = previewDisposableArchive(b, currentFor(b), decisionFor(b), reviewAt);
  assert.deepEqual(preview, {
    mode: 'PREVIEW_ONLY', authorization: 'NONE', deletions: 0, destructiveActions: [], reasons: [],
    proposal: {
      targetRef: b.targetRef, targetCommit: b.targetCommit, manifestSha256: b.manifestSha256,
      inventorySha256: b.inventorySha256, nextAction: 'HUMAN_REVIEW_ONLY',
    },
  });
  assert.deepEqual(previewDisposableArchive(b, currentFor(b), decisionFor(b), reviewAt), preview);
  assert.deepEqual([fingerprint(fixture.source), fingerprint(fixture.recoveredRoot)], sources);
  assert.deepEqual(readdirSync(fixture.store).map((key) => [key, sha256(readFileSync(join(fixture.store, key)))]), storeBefore);
  assert.equal(readFileSync(join(unrelated, 'sentinel.txt'), 'utf8'), 'independent fixture untouched\n');
});
test('archive restore: stale versions, missing evidence, work in use, dirty state and drafts all hold without side effects', (t) => {
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true })); // only the test-owned fixture
  const b = fixture.binding;
  const current = currentFor(b);
  const review = decisionFor(b);
  const before = fingerprint(fixture.source);
  const controls: Array<[FixtureArchiveCurrent, SyntheticArchiveDecision | null, string, string]> = [
    [{ ...current, merged: false, archiveRecoverable: false }, review, reviewAt, 'unmerged-or-unknown'],
    [{ ...current, merged: null }, review, reviewAt, 'unmerged-or-unknown'],
    [{ ...current, inUse: true }, review, reviewAt, 'in-use-or-unknown'],
    [{ ...current, inUse: null }, review, reviewAt, 'in-use-or-unknown'],
    [{ ...current, archiveRecoverable: false }, review, reviewAt, 'archive-unverified'],
    [{ ...current, sourceHead: '0'.repeat(40) }, review, reviewAt, 'stale-or-unknown-exact-object'],
    [{ ...current, targetCommit: '1'.repeat(40) }, review, reviewAt, 'stale-or-unknown-exact-object'],
    [{ ...current, inventorySha256: null }, review, reviewAt, 'stale-or-unknown-exact-object'],
    [{ ...current, archiveManifestSha256: '2'.repeat(64) }, review, reviewAt, 'stale-or-unknown-exact-object'],
    [{ ...current, dirty: true }, review, reviewAt, 'dirty-or-unknown'],
    [{ ...current, dirty: null }, review, reviewAt, 'dirty-or-unknown'],
    [current, review, review.expiresAt, 'expired-or-unknown-review-time'],
    [current, review, '2026-04-31T01:00:00.000Z', 'expired-or-unknown-review-time'],
    [current, { ...review, state: 'draft' }, reviewAt, 'no-bound-synthetic-review'],
    [current, { ...review, targetRef: 'refs/heads/different-fixture' }, reviewAt, 'wrong-review-object'],
    [current, { ...review, manifestSha256: '3'.repeat(64) }, reviewAt, 'wrong-review-object'],
    [current, null, reviewAt, 'no-bound-synthetic-review'],
  ];
  for (const [seen, decision, at, reason] of controls) {
    const value = previewDisposableArchive(b, seen, decision, at);
    assert.equal(value.proposal, null);
    assert.equal(value.authorization, 'NONE');
    assert.equal(value.deletions, 0);
    assert.deepEqual(value.destructiveActions, []);
    assert.ok(value.reasons.includes(reason), reason);
  }
  assert.deepEqual(fingerprint(fixture.source), before);
  // Ordinary edit to an owned fixture between backup and review, not a cleanup.
  writeFileSync(join(fixture.source, 'fixture-receipt.md'), 'edited solely inside disposable fixture\n');
  const dirty = readGit(fixture.source, ['status', '--porcelain']) !== '';
  assert.equal(dirty, true);
  const afterIntentionalEdit = fingerprint(fixture.source);
  const fresh = previewDisposableArchive(b, { ...current, dirty }, review, reviewAt);
  assert.equal(fresh.proposal, null);
  assert.deepEqual(fingerprint(fixture.source), afterIntentionalEdit);
});
