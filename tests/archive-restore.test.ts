import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  authorizeDisposableArchiveCleanup, executeDisposableArchiveCleanup, previewDisposableArchive, rehearseDisposableArchiveRestore,
  type ArchiveRestoreFixtureBinding, type DisposableArchiveCleanupAuthorization, type FixtureArchiveCurrent, type SyntheticArchiveDecision,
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
function refOrNull(cwd: string, ref: string): string | null {
  const result = spawnSync('git', ['--no-optional-locks', '-C', cwd, 'rev-parse', '--verify', '--quiet', ref], {
    env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' },
    encoding: 'utf8',
  });
  if (result.status === 0) return result.stdout.trim();
  if (result.status === 1) return null;
  assert.fail('git rev-parse failed: ' + String(result.stderr));
}
function auditFileNames(root: string): string[] {
  return readdirSync(root).filter((name) => name.startsWith('cleanup-audit-')).sort();
}
function assertPersistedAudit(fixture: { root: string }, result: ReturnType<typeof executeDisposableArchiveCleanup>): Record<string, any> {
  assert.equal(result.auditPersisted, true);
  assert.ok(result.audit);
  const path = join(fixture.root, 'cleanup-audit-' + result.attemptId + '.json');
  assert.equal(existsSync(path), true);
  const bytes = readFileSync(path);
  assert.equal(sha256(bytes), result.auditSha256);
  const parsed = JSON.parse(bytes.toString('utf8'));
  assert.deepEqual(parsed, result.audit);
  return parsed;
}
function authorizeFixture(fixture: ReturnType<typeof rehearseDisposableArchiveRestore>) {
  const approval = authorizeDisposableArchiveCleanup(fixture, decisionFor(fixture.binding), reviewAt);
  assert.equal(approval.ok, true, approval.reasons.join(', '));
  assert.ok(approval.authorization);
  return approval.authorization;
}
function storeMap(fixture: ReturnType<typeof rehearseDisposableArchiveRestore>): Array<[string, string]> {
  return readdirSync(fixture.store).sort().map((name) => [name, sha256(readFileSync(join(fixture.store, name)))]);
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

test('archive cleanup: authorization requires an exact current review and rechecks session locks before granting authority', (t) => {
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const b = fixture.binding;
  const review = decisionFor(b);
  const controls: Array<[SyntheticArchiveDecision | null, string, string]> = [
    [{ ...review, state: 'draft' }, reviewAt, 'no-bound-synthetic-review'],
    [review, review.expiresAt, 'expired-or-unknown-review-time'],
    [{ ...review, targetRef: 'refs/heads/different-fixture' }, reviewAt, 'wrong-review-object'],
    [{ ...review, manifestSha256: '9'.repeat(64) }, reviewAt, 'wrong-review-object'],
    [null, reviewAt, 'no-bound-synthetic-review'],
  ];
  for (const [decision, at, reason] of controls) {
    const result = authorizeDisposableArchiveCleanup(fixture, decision, at);
    assert.equal(result.ok, false);
    assert.equal(result.authorization, null);
    assert.ok(result.reasons.includes(reason), result.reasons.join(', '));
    assert.equal(result.preview?.deletions, 0);
  }
  const unknown = authorizeDisposableArchiveCleanup({ ...fixture }, review, reviewAt);
  assert.equal(unknown.ok, false);
  assert.equal(unknown.authorization, null);
  assert.deepEqual(unknown.reasons, ['unknown-fixture']);
  assert.equal(refOrNull(fixture.source, b.targetRef), b.targetCommit);
  assert.equal(auditFileNames(fixture.root).length, 0);
  const locked = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(locked.root, { recursive: true, force: true }));
  writeFileSync(join(locked.source, 'fixture-sessions.json'), JSON.stringify({ schema: 'archive-inventory-sessions.v1',
    sessions: [{ id: 'sess-fixture-active', owner: 'fixture-owner', branch: 'fixture-history', state: 'active' }] }, null, 2) + '\n');
  const lockedDenied = authorizeDisposableArchiveCleanup(locked, decisionFor(locked.binding), reviewAt);
  assert.equal(lockedDenied.ok, false);
  assert.equal(lockedDenied.authorization, null);
  assert.ok(lockedDenied.reasons.includes('in-use-or-unknown'));
  assert.ok(lockedDenied.reasons.includes('sessions-or-lock-state-changed'));
  assert.equal(refOrNull(locked.source, locked.binding.targetRef), locked.binding.targetCommit);
  assert.equal(auditFileNames(locked.root).length, 0);
});

test('archive cleanup: removes exactly one authorized fixture ref, writes bound audit and consumes the token once', (t) => {
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const b = fixture.binding;
  const auth = authorizeFixture(fixture);
  assert.equal(auth.mode, 'DISPOSABLE_FIXTURE_SINGLE_ITEM_AUTHORIZATION');
  assert.equal(auth.singleUse, true);
  assert.deepEqual(auth.item, { kind: 'git-ref', ref: b.targetRef, commit: b.targetCommit });
  const recoveredBefore = refOrNull(fixture.recoveredRoot, b.targetRef);
  const storeBefore = storeMap(fixture);
  assert.equal(recoveredBefore, b.targetCommit);
  assert.equal(auditFileNames(fixture.root).length, 0);
  const result = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
  assert.equal(result.ok, true, result.reasons.join(', '));
  assert.equal(result.result, 'EXECUTED');
  assert.equal(result.deletions, 1);
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(result.deleted, auth.item);
  assert.equal(result.authorizationId, auth.id);
  assert.equal(refOrNull(fixture.source, b.targetRef), null);
  assert.equal(refOrNull(fixture.recoveredRoot, b.targetRef), recoveredBefore);
  assert.equal(refOrNull(fixture.source, 'refs/heads/fixture-primary'), b.targetCommit);
  assert.equal(readGit(fixture.source, ['symbolic-ref', 'HEAD']), 'refs/heads/fixture-primary');
  assert.equal(readGit(fixture.source, ['rev-parse', 'HEAD']), b.sourceHead);
  assert.equal(readGit(fixture.source, ['status', '--porcelain=v1', '--untracked-files=all']), '');
  assert.equal(readGit(fixture.source, ['rev-parse', b.targetCommit + '^{tree}']), b.targetTree);
  assert.equal(readGit(fixture.source, ['rev-parse', b.targetCommit + ':fixture-receipt.md']), b.receiptBlob);
  readGit(fixture.source, ['cat-file', '-e', b.targetCommit + '^{commit}']);
  assert.equal(sha256(readFileSync(join(fixture.source, 'fixture-receipt.md'))), b.receiptSha256);
  assert.equal(sha256(readFileSync(join(fixture.source, 'fixture-evidence.txt'))), b.evidenceSha256);
  assert.deepEqual(storeMap(fixture), storeBefore);
  const audit = assertPersistedAudit(fixture, result);
  assert.equal(audit.schema, 'archive-cleanup-audit.v1');
  assert.equal(audit.mode, 'DISPOSABLE_FIXTURE_SINGLE_ITEM_CLEANUP');
  assert.equal(audit.attemptId, result.attemptId);
  assert.equal(audit.fixtureId, auth.fixtureId);
  assert.deepEqual(audit.scope, { fixtureId: auth.fixtureId, itemKind: 'git-ref', targetRef: b.targetRef, targetCommit: b.targetCommit, binding: b });
  assert.deepEqual(audit.authorization, auth);
  assert.equal(audit.precheck.checkedAt, reviewAt);
  assert.equal(audit.precheck.snapshotSha256, auth.precheckSha256);
  assert.equal(audit.precheck.preview.mode, 'PREVIEW_ONLY');
  assert.equal(audit.precheck.preview.authorization, 'NONE');
  assert.equal(audit.precheck.preview.deletions, 0);
  assert.deepEqual(audit.precheck.preview.proposal, { targetRef: b.targetRef, targetCommit: b.targetCommit,
    manifestSha256: b.manifestSha256, inventorySha256: b.inventorySha256, nextAction: 'HUMAN_REVIEW_ONLY' });
  assert.equal(audit.execution.at, reviewAt);
  assert.equal(audit.execution.result, 'EXECUTED');
  assert.equal(audit.execution.deletions, 1);
  assert.deepEqual(audit.execution.deleted, auth.item);
  assert.deepEqual(audit.execution.reasons, []);
  assert.equal(audit.execution.observed.snapshot.target.commit, b.targetCommit);
  assert.equal(audit.postcheck.ok, true);
  assert.equal(audit.postcheck.targetRefAbsent, true);
  assert.equal(audit.postcheck.primaryRef, 'refs/heads/fixture-primary');
  assert.equal(audit.postcheck.primaryRefOid, b.targetCommit);
  assert.equal(audit.postcheck.recovered.headRef, b.targetRef);
  assert.equal(audit.postcheck.recovered.targetRefOid, b.targetCommit);
  assert.equal(audit.postcheck.sourceHead, b.sourceHead);
  assert.equal(audit.postcheck.sourceHeadRef, 'refs/heads/fixture-primary');
  assert.equal(audit.postcheck.sourceClean, true);
  assert.equal(audit.postcheck.sourceReceiptSha256, b.receiptSha256);
  assert.equal(audit.postcheck.sourceEvidenceSha256, b.evidenceSha256);
  assert.equal(audit.postcheck.storeEntriesUnchanged, true);
  assert.equal(audit.postcheck.bundleVerified, true);
  assert.deepEqual(audit.postcheck.reasons, []);
  assert.equal(JSON.stringify(audit).includes(fixture.root), false);
  assert.deepEqual(auditFileNames(fixture.root), ['cleanup-audit-' + result.attemptId + '.json']);
  const replay = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
  assert.equal(replay.ok, false);
  assert.equal(replay.result, 'DENIED');
  assert.equal(replay.deletions, 0);
  assert.equal(replay.deleted, null);
  assert.equal(replay.authorizationId, auth.id);
  assert.deepEqual(replay.reasons, ['authorization-consumed']);
  const replayAudit = assertPersistedAudit(fixture, replay);
  assert.equal(replayAudit.execution.result, 'DENIED');
  assert.equal(replayAudit.execution.deletions, 0);
  assert.equal(replayAudit.execution.deleted, null);
  assert.deepEqual(replayAudit.execution.reasons, ['authorization-consumed']);
  assert.equal(replayAudit.execution.observed, null);
  assert.equal(replayAudit.postcheck, null);
  assert.equal(auditFileNames(fixture.root).length, 2);
  assert.equal(refOrNull(fixture.source, b.targetRef), null);
  assert.equal(refOrNull(fixture.recoveredRoot, b.targetRef), b.targetCommit);
});

test('archive cleanup: forged, copied and caller-edited authorizations are denied without consuming the real token', (t) => {
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const b = fixture.binding;
  const auth = authorizeFixture(fixture);
  const forged = [
    null as unknown as DisposableArchiveCleanupAuthorization,
    { ...auth },
    { ...auth, item: { ...auth.item, commit: 'f'.repeat(40) } },
  ];
  for (const candidate of forged) {
    const denied = executeDisposableArchiveCleanup(fixture, candidate, reviewAt);
    assert.equal(denied.ok, false);
    assert.equal(denied.result, 'DENIED');
    assert.equal(denied.deletions, 0);
    assert.equal(denied.deleted, null);
    assert.equal(denied.authorizationId, null);
    assert.deepEqual(denied.reasons, ['invalid-or-unknown-authorization']);
    const audit = assertPersistedAudit(fixture, denied);
    assert.equal(audit.authorization, null);
    assert.equal(audit.precheck, null);
    assert.equal(audit.execution.result, 'DENIED');
    assert.equal(audit.execution.deletions, 0);
    assert.equal(refOrNull(fixture.source, b.targetRef), b.targetCommit);
  }
  assert.equal(auditFileNames(fixture.root).length, 3);
  const accepted = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
  assert.equal(accepted.ok, true, accepted.reasons.join(', '));
  assert.equal(accepted.deletions, 1);
  assert.equal(refOrNull(fixture.source, b.targetRef), null);
  assert.equal(auditFileNames(fixture.root).length, 4);
});

test('archive cleanup: an unknown fixture cannot use a valid token and foreign fixture attempts do not spend it', (t) => {
  const first = rehearseDisposableArchiveRestore();
  const second = rehearseDisposableArchiveRestore();
  t.after(() => {
    rmSync(first.root, { recursive: true, force: true });
    rmSync(second.root, { recursive: true, force: true });
  });
  const auth = authorizeFixture(first);
  const unknown = executeDisposableArchiveCleanup({ ...first }, auth, reviewAt);
  assert.equal(unknown.ok, false);
  assert.deepEqual(unknown.reasons, ['unknown-fixture']);
  assert.equal(unknown.deletions, 0);
  assert.equal(unknown.deleted, null);
  assert.equal(unknown.audit, null);
  assert.equal(unknown.auditPersisted, false);
  assert.equal(auditFileNames(first.root).length, 0);
  const foreign = executeDisposableArchiveCleanup(second, auth, reviewAt);
  assert.equal(foreign.ok, false);
  assert.equal(foreign.result, 'DENIED');
  assert.equal(foreign.deletions, 0);
  assert.equal(foreign.deleted, null);
  assert.equal(foreign.authorizationId, null);
  assert.deepEqual(foreign.reasons, ['foreign-fixture-authorization']);
  const foreignAudit = assertPersistedAudit(second, foreign);
  assert.equal(foreignAudit.authorization, null);
  assert.equal(foreignAudit.precheck, null);
  assert.equal(foreignAudit.execution.observed, null);
  assert.equal(auditFileNames(second.root).length, 1);
  assert.equal(refOrNull(first.source, first.binding.targetRef), first.binding.targetCommit);
  assert.equal(refOrNull(second.source, second.binding.targetRef), second.binding.targetCommit);
  const accepted = executeDisposableArchiveCleanup(first, auth, reviewAt);
  assert.equal(accepted.ok, true, accepted.reasons.join(', '));
  assert.equal(accepted.deletions, 1);
  assert.equal(refOrNull(first.source, first.binding.targetRef), null);
  assert.equal(refOrNull(second.source, second.binding.targetRef), second.binding.targetCommit);
  assert.equal(auditFileNames(second.root).length, 1);
});

test('archive cleanup: every post-authorization state drift consumes the token without deleting anything', (t) => {
  const controls: Array<{ name: string; mutate: (fixture: ReturnType<typeof rehearseDisposableArchiveRestore>) => string | null; reasons: string[] }> = [
    {
      name: 'dirty tracked receipt',
      mutate: (fixture) => {
        writeFileSync(join(fixture.source, 'fixture-receipt.md'), 'fixture changed after authorization\n');
        return null;
      },
      reasons: ['dirty-or-unknown', 'source-receipt-sha-mismatch', 'drift-since-authorization'],
    },
    {
      name: 'active synthetic session lock',
      mutate: (fixture) => {
        writeFileSync(join(fixture.source, 'fixture-sessions.json'), JSON.stringify({ schema: 'archive-inventory-sessions.v1',
          sessions: [{ id: 'sess-fixture-active', owner: 'fixture-owner', branch: 'fixture-history', state: 'active' }] }, null, 2) + '\n');
        return null;
      },
      reasons: ['in-use-or-unknown', 'sessions-or-lock-state-changed', 'drift-since-authorization'],
    },
    {
      name: 'new unmerged branch commit',
      mutate: (fixture) => {
        const b = fixture.binding;
        const tree = readGit(fixture.source, ['rev-parse', b.targetCommit + '^{tree}']).trim();
        const next = readGit(fixture.source, ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
          'commit-tree', tree, '-p', b.targetCommit, '-m', 'fixture-only commit after authorization']).trim();
        readGit(fixture.source, ['update-ref', b.targetRef, next, b.targetCommit]);
        return next;
      },
      reasons: ['target-commit-mismatch', 'unmerged-or-unknown', 'drift-since-authorization'],
    },
    {
      name: 'changed addressed receipt bytes',
      mutate: (fixture) => {
        appendFileSync(join(fixture.store, fixture.binding.receiptSha256 + '.receipt.txt'), 'fixture-only modified store bytes\n');
        return null;
      },
      reasons: ['archive-store-mismatch', 'archive-object-mismatch', 'archive-unverified', 'drift-since-authorization'],
    },
    {
      name: 'changed recovered evidence',
      mutate: (fixture) => {
        appendFileSync(join(fixture.recoveredRoot, 'fixture-evidence.txt'), 'fixture-only modified recovered bytes\n');
        return null;
      },
      reasons: ['recovered-original-mismatch', 'archive-unverified', 'drift-since-authorization'],
    },
  ];
  const roots: string[] = [];
  t.after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });
  for (const control of controls) {
    const fixture = rehearseDisposableArchiveRestore();
    roots.push(fixture.root);
    const b = fixture.binding;
    const auth = authorizeFixture(fixture);
    const expectedRef = control.mutate(fixture) ?? b.targetCommit;
    const denied = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
    assert.equal(denied.ok, false, control.name);
    assert.equal(denied.result, 'DENIED', control.name);
    assert.equal(denied.deletions, 0, control.name);
    assert.equal(denied.deleted, null, control.name);
    for (const reason of control.reasons) assert.ok(denied.reasons.includes(reason), control.name + ': ' + reason + ' not in ' + denied.reasons.join(', '));
    assert.ok(denied.reasons.includes('preview-not-authorized'), control.name);
    assert.equal(denied.authorizationId, auth.id, control.name);
    assert.equal(refOrNull(fixture.source, b.targetRef), expectedRef, control.name);
    assert.equal(refOrNull(fixture.source, 'refs/heads/fixture-primary'), b.targetCommit, control.name);
    const audit = assertPersistedAudit(fixture, denied);
    assert.equal(audit.execution.result, 'DENIED', control.name);
    assert.equal(audit.execution.deletions, 0, control.name);
    assert.equal(audit.execution.deleted, null, control.name);
    assert.equal(audit.postcheck, null, control.name);
    assert.ok(audit.execution.observed !== null, control.name);
    const replay = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
    assert.equal(replay.ok, false, control.name);
    assert.equal(replay.deletions, 0, control.name);
    assert.deepEqual(replay.reasons, ['authorization-consumed'], control.name);
    assert.equal(refOrNull(fixture.source, b.targetRef), expectedRef, control.name);
    assertPersistedAudit(fixture, replay);
    assert.equal(auditFileNames(fixture.root).length, 2, control.name);
  }
});

test('archive cleanup: a review that expires after authorization denies execution, consumes the token and preserves the fixture', (t) => {
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const b = fixture.binding;
  const review = decisionFor(b);
  const auth = authorizeFixture(fixture);
  const expired = executeDisposableArchiveCleanup(fixture, auth, review.expiresAt);
  assert.equal(expired.ok, false);
  assert.equal(expired.result, 'DENIED');
  assert.equal(expired.deletions, 0);
  assert.equal(expired.deleted, null);
  assert.ok(expired.reasons.includes('expired-or-unknown-review-time'));
  assert.ok(expired.reasons.includes('preview-not-authorized'));
  assert.equal(refOrNull(fixture.source, b.targetRef), b.targetCommit);
  const audit = assertPersistedAudit(fixture, expired);
  assert.equal(audit.execution.result, 'DENIED');
  assert.equal(audit.execution.deletions, 0);
  assert.equal(audit.postcheck, null);
  const replay = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
  assert.equal(replay.ok, false);
  assert.equal(replay.deletions, 0);
  assert.deepEqual(replay.reasons, ['authorization-consumed']);
  assert.equal(refOrNull(fixture.source, b.targetRef), b.targetCommit);
  assertPersistedAudit(fixture, replay);
  assert.equal(auditFileNames(fixture.root).length, 2);
});

