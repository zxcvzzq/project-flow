import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync, chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  authorizeDisposableArchiveCleanup, executeDisposableArchiveCleanup, inspectDisposableArchiveCleanupRecovery,
  previewDisposableArchive, rehearseDisposableArchiveRestore,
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
function intentFileNames(root: string): string[] {
  return readdirSync(root).filter((name) => name.startsWith('cleanup-intent-')).sort();
}
function treeDigest(path: string): string {
  const rows: string[] = [];
  const walk = (absolute: string, label: string): void => {
    const info = lstatSync(absolute);
    if (info.isSymbolicLink()) {
      rows.push(label + ':link:' + readlinkSync(absolute));
      return;
    }
    if (info.isDirectory()) {
      rows.push(label + ':dir');
      for (const name of readdirSync(absolute).sort()) walk(join(absolute, name), label + '/' + name);
      return;
    }
    rows.push(label + ':file:' + sha256(readFileSync(absolute)));
  };
  walk(path, '.');
  return sha256(Buffer.from(rows.sort().join('\n') + '\n'));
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
  assert.equal(result.intentPersisted, true);
  assert.ok(result.intent);
  const intentBytes = readFileSync(join(fixture.root, 'cleanup-intent-' + result.attemptId + '.json'));
  assert.equal(sha256(intentBytes), result.intentSha256);
  assert.deepEqual(JSON.parse(intentBytes.toString('utf8')), result.intent);
  assert.equal(result.intent.phase, 'PREPARED');
  assert.deepEqual(audit.writeAhead, { schema: 'archive-cleanup-intent.v1', sha256: result.intentSha256 });
  assert.equal(intentBytes.includes(Buffer.from(fixture.root)), false);
  assert.equal(intentFileNames(fixture.root).length, 1);
  const recoveredReport = inspectDisposableArchiveCleanupRecovery(fixture);
  assert.equal(recoveredReport.readOnly, true);
  assert.equal(recoveredReport.attempts.length, 1);
  assert.equal(recoveredReport.attempts[0]?.status, 'FINAL_PRESENT');
  assert.equal(recoveredReport.attempts[0]?.intentSha256, result.intentSha256);
  assert.equal(recoveredReport.attempts[0]?.finalAuditSha256, result.auditSha256);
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
      reasons: ['git-metadata-drift', 'drift-since-authorization'],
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

test('archive cleanup: physical Git metadata substitution is denied before and after authorization without touching refs', (t) => {
  type MetadataAttack = {
    name: string; failure: string | null; packed?: boolean;
    mutate: (fixture: ReturnType<typeof rehearseDisposableArchiveRestore>, outside: string) => void;
  };
  const attacks: MetadataAttack[] = [
    {
      name: 'refs absolute symlink outside fixture', failure: 'symlink-in-git-metadata',
      mutate: (fixture, outside) => {
        const gitDir = join(fixture.source, '.git');
        const refs = join(gitDir, 'refs');
        const external = join(outside, 'refs');
        cpSync(refs, external, { recursive: true });
        rmSync(refs, { recursive: true, force: true });
        symlinkSync(external, refs);
      },
    },
    {
      name: 'refs relative symlink outside fixture', failure: 'symlink-in-git-metadata',
      mutate: (fixture, outside) => {
        const gitDir = join(fixture.source, '.git');
        const refs = join(gitDir, 'refs');
        const external = join(outside, 'refs');
        cpSync(refs, external, { recursive: true });
        rmSync(refs, { recursive: true, force: true });
        symlinkSync(relative(gitDir, external), refs);
      },
    },
    {
      name: 'nested refs/heads relative symlink outside fixture', failure: 'symlink-in-git-metadata',
      mutate: (fixture, outside) => {
        const heads = join(fixture.source, '.git', 'refs', 'heads');
        const external = join(outside, 'heads');
        cpSync(heads, external, { recursive: true });
        rmSync(heads, { recursive: true, force: true });
        symlinkSync(relative(dirname(heads), external), heads);
      },
    },
    {
      name: 'objects directory absolute symlink outside fixture', failure: 'symlink-in-git-metadata',
      mutate: (fixture, outside) => {
        const objects = join(fixture.source, '.git', 'objects');
        const external = join(outside, 'objects');
        cpSync(objects, external, { recursive: true });
        rmSync(objects, { recursive: true, force: true });
        symlinkSync(external, objects);
      },
    },
    {
      name: 'fixture-owned packed refs layout', failure: null, packed: true,
      mutate: (fixture) => { readGit(fixture.source, ['pack-refs', '--all']); },
    },
    {
      name: 'packed-refs absolute symlink outside fixture', failure: 'symlink-in-git-metadata',
      mutate: (fixture, outside) => {
        const packed = join(fixture.source, '.git', 'packed-refs');
        readGit(fixture.source, ['pack-refs', '--all']);
        const external = join(outside, 'packed-refs');
        renameSync(packed, external);
        symlinkSync(external, packed);
      },
    },
    {
      name: 'commondir points to an outside Git directory', failure: 'commondir-present',
      mutate: (fixture, outside) => {
        const gitDir = join(fixture.source, '.git');
        const external = join(outside, 'common-git');
        cpSync(gitDir, external, { recursive: true });
        writeFileSync(join(gitDir, 'commondir'), relative(gitDir, external) + '\n');
      },
    },
    {
      name: 'objects alternates names outside fixture object storage', failure: 'git-object-alternates-present',
      mutate: (fixture, outside) => {
        writeFileSync(join(fixture.source, '.git', 'objects', 'info', 'alternates'), join(outside, 'objects') + '\n');
      },
    },
    {
      name: 'repository config includes an outside config file', failure: null,
      mutate: (fixture, outside) => {
        appendFileSync(join(fixture.source, '.git', 'config'), '\n[include]\n\tpath = ' + join(outside, 'included-config') + '\n');
      },
    },
    {
      name: '.git is an absolute symlink outside fixture', failure: 'gitdir-not-real-directory',
      mutate: (fixture, outside) => {
        const gitDir = join(fixture.source, '.git');
        const external = join(outside, 'gitdir');
        cpSync(gitDir, external, { recursive: true });
        rmSync(gitDir, { recursive: true, force: true });
        symlinkSync(external, gitDir);
      },
    },
    {
      name: '.git is a gitfile pointing outside fixture', failure: 'gitdir-not-real-directory',
      mutate: (fixture, outside) => {
        const gitDir = join(fixture.source, '.git');
        const external = join(outside, 'gitdir');
        cpSync(gitDir, external, { recursive: true });
        rmSync(gitDir, { recursive: true, force: true });
        writeFileSync(gitDir, 'gitdir: ' + external + '\n');
      },
    },
  ];
  const roots: string[] = [];
  t.after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });
  for (const attack of attacks) for (const phase of ['before-authorization', 'after-authorization'] as const) {
    const label = phase + ': ' + attack.name;
    const fixture = rehearseDisposableArchiveRestore();
    roots.push(fixture.root);
    const b = fixture.binding;
    const auth = phase === 'after-authorization' ? authorizeFixture(fixture) : null;
    const outside = mkdtempSync(join(tmpdir(), 'pf-metadata-outside-'));
    roots.push(outside);
    attack.mutate(fixture, outside);
    const outsideBefore = treeDigest(outside);
    const expectedStructuralReason = attack.failure === null ? 'git-metadata-drift' : 'git-metadata-boundary-invalid';
    if (phase === 'before-authorization') {
      const deniedAuth = authorizeDisposableArchiveCleanup(fixture, decisionFor(b), reviewAt);
      assert.equal(deniedAuth.ok, false, label);
      assert.equal(deniedAuth.authorization, null, label);
      assert.ok(deniedAuth.reasons.includes(expectedStructuralReason), label + ': ' + deniedAuth.reasons.join(', '));
      assert.ok(deniedAuth.reasons.includes('preview-not-authorized'), label);
      assert.equal(auditFileNames(fixture.root).length, 0, label);
      assert.equal(intentFileNames(fixture.root).length, 0, label);
    } else {
      assert.ok(auth, label);
      const denied = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
      assert.equal(denied.ok, false, label);
      assert.equal(denied.result, 'DENIED', label);
      assert.equal(denied.deletions, 0, label);
      assert.equal(denied.deleted, null, label);
      assert.ok(denied.reasons.includes(expectedStructuralReason), label + ': ' + denied.reasons.join(', '));
      assert.ok(denied.reasons.includes('drift-since-authorization'), label);
      assert.ok(denied.reasons.includes('preview-not-authorized'), label);
      assert.equal(denied.intentPersisted, false, label);
      assert.equal(denied.intent, null, label);
      const audit = assertPersistedAudit(fixture, denied);
      assert.equal(audit.execution.result, 'DENIED', label);
      assert.equal(audit.execution.deletions, 0, label);
      assert.equal(audit.postcheck, null, label);
      assert.equal(audit.writeAhead, null, label);
      const observedMetadata = audit.execution.observed.snapshot.gitMetadata.source;
      assert.equal(observedMetadata.failure, attack.failure, label);
      assert.equal(observedMetadata.valid, attack.failure === null, label);
      if (attack.packed === true) assert.equal(observedMetadata.packedRefsPresent, true, label);
      assert.equal(intentFileNames(fixture.root).length, 0, label);
      assert.equal(auditFileNames(fixture.root).length, 1, label);
    }
    assert.equal(treeDigest(outside), outsideBefore, label);
    assert.equal(refOrNull(fixture.source, b.targetRef), b.targetCommit, label);
    assert.equal(refOrNull(fixture.source, 'refs/heads/fixture-primary'), b.targetCommit, label);
    assert.equal(readGit(fixture.source, ['cat-file', '-t', b.targetCommit]), 'commit', label);
    assert.equal(treeDigest(outside), outsideBefore, label);
  }
});

test('archive cleanup: an unavailable fixture root cannot persist an intent and deletes nothing', (t) => {
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => { chmodSync(fixture.root, 0o700); rmSync(fixture.root, { recursive: true, force: true }); });
  const b = fixture.binding;
  const auth = authorizeFixture(fixture);
  let denied: ReturnType<typeof executeDisposableArchiveCleanup>;
  chmodSync(fixture.root, 0o500);
  try {
    denied = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
  } finally {
    chmodSync(fixture.root, 0o700);
  }
  assert.equal(denied.ok, false);
  assert.equal(denied.result, 'DENIED');
  assert.equal(denied.deletions, 0);
  assert.equal(denied.deleted, null);
  assert.equal(denied.intentPersisted, false);
  assert.equal(denied.intent, null);
  assert.equal(denied.auditPersisted, false);
  assert.ok(denied.reasons.includes('audit-intent-persistence-failed'), denied.reasons.join(', '));
  assert.ok(denied.reasons.includes('audit-persistence-failed'), denied.reasons.join(', '));
  assert.equal((denied.audit?.execution as Record<string, unknown>).deletions, 0);
  assert.equal(refOrNull(fixture.source, b.targetRef), b.targetCommit);
  assert.equal(refOrNull(fixture.source, 'refs/heads/fixture-primary'), b.targetCommit);
  assert.equal(auditFileNames(fixture.root).length, 0);
  assert.equal(intentFileNames(fixture.root).length, 0);
  assert.deepEqual(inspectDisposableArchiveCleanupRecovery(fixture).attempts, []);
});

test('archive cleanup: a prepared intent survives final-audit failure and recovery reports observed target state without replaying', (t) => {
  const located = spawnSync('which', ['git'], { encoding: 'utf8' });
  assert.equal(located.status, 0, String(located.stderr));
  const realGit = located.stdout.trim();
  const roots: string[] = [];
  t.after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });
  for (const mode of ['after-delete', 'before-delete'] as const) {
    const fixture = rehearseDisposableArchiveRestore();
    roots.push(fixture.root);
    const b = fixture.binding;
    const auth = authorizeFixture(fixture);
    const bin = join(fixture.root, 'fixture-test-bin');
    const wrapper = join(bin, 'git');
    mkdirSync(bin, { mode: 0o700 });
    const gitAction = mode === 'after-delete'
      ? `    '${realGit}' "$@"; status=$?; /bin/chmod 500 '${fixture.root}'; exit $status`
      : `    /bin/chmod 500 '${fixture.root}'; exit 1`;
    writeFileSync(wrapper, [
      '#!/bin/sh',
      'case " $* " in',
      '  *" update-ref -d "*)',
      gitAction,
      '    ;;',
      `  *) exec '${realGit}' "$@" ;;`,
      'esac',
      '',
    ].join('\n'));
    chmodSync(wrapper, 0o700);
    const previousPath = process.env.PATH ?? '';
    let result: ReturnType<typeof executeDisposableArchiveCleanup>;
    try {
      process.env.PATH = bin + ':' + previousPath;
      result = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
    } finally {
      process.env.PATH = previousPath;
      chmodSync(fixture.root, 0o700);
    }
    assert.equal(result.ok, false, mode);
    assert.equal(result.result, 'RECOVERY_REQUIRED', mode);
    assert.equal(result.intentPersisted, true, mode);
    assert.equal(result.auditPersisted, false, mode);
    assert.ok(result.intent && result.intentSha256, mode);
    assert.ok(result.reasons.includes('final-audit-persistence-failed'), mode + ': ' + result.reasons.join(', '));
    const intentPath = join(fixture.root, 'cleanup-intent-' + result.attemptId + '.json');
    const intentBytes = readFileSync(intentPath);
    assert.equal(sha256(intentBytes), result.intentSha256, mode);
    assert.deepEqual(JSON.parse(intentBytes.toString('utf8')), result.intent, mode);
    assert.equal(intentBytes.includes(Buffer.from(fixture.root)), false, mode);
    assert.equal(result.intent.phase, 'PREPARED', mode);
    assert.equal((result.intent.execution as Record<string, unknown>).result, 'PENDING', mode);
    assert.deepEqual(intentFileNames(fixture.root), ['cleanup-intent-' + result.attemptId + '.json'], mode);
    assert.equal(existsSync(join(fixture.root, 'cleanup-audit-' + result.attemptId + '.json')), false, mode);
    assert.equal(auditFileNames(fixture.root).length, 0, mode);
    const observedAudit = result.audit;
    assert.ok(observedAudit, mode);
    assert.equal((observedAudit.execution as Record<string, unknown>).result, 'RECOVERY_REQUIRED', mode);
    if (mode === 'after-delete') {
      assert.equal(result.deletions, 1, mode);
      assert.deepEqual(result.deleted, auth.item, mode);
      assert.equal(refOrNull(fixture.source, b.targetRef), null, mode);
      assert.equal((observedAudit.postcheck as Record<string, unknown> | null)?.ok, true, mode);
    } else {
      assert.equal(result.deletions, 0, mode);
      assert.equal(result.deleted, null, mode);
      assert.equal(refOrNull(fixture.source, b.targetRef), b.targetCommit, mode);
      assert.equal(observedAudit.postcheck, null, mode);
      assert.ok(result.reasons.includes('target-ref-delete-rejected'), mode);
    }
    assert.equal(refOrNull(fixture.source, 'refs/heads/fixture-primary'), b.targetCommit, mode);
    const recovery = inspectDisposableArchiveCleanupRecovery(fixture);
    assert.equal(recovery.schema, 'archive-cleanup-recovery.v1', mode);
    assert.equal(recovery.readOnly, true, mode);
    assert.equal(recovery.reasons.length, 0, mode);
    assert.equal(recovery.attempts.length, 1, mode);
    assert.equal(recovery.attempts[0]?.attemptId, result.attemptId, mode);
    assert.equal(recovery.attempts[0]?.status, mode === 'after-delete' ? 'PREPARED_TARGET_ABSENT' : 'PREPARED_TARGET_PRESENT', mode);
    assert.equal(recovery.attempts[0]?.intentSha256, result.intentSha256, mode);
    assert.equal(recovery.attempts[0]?.finalAuditSha256, null, mode);
    assert.equal(recovery.attempts[0]?.targetRefOid, mode === 'after-delete' ? null : b.targetCommit, mode);
    assert.ok(recovery.attempts[0]?.reasons.includes('final-audit-absent'), mode);
    assert.ok(recovery.attempts[0]?.reasons.includes('human-reconciliation-required'), mode);
    assert.equal(existsSync(intentPath), true, mode);
    assert.equal(auditFileNames(fixture.root).length, 0, mode);
    assert.equal(existsSync(join(fixture.root, 'cleanup-audit-' + result.attemptId + '.json')), false, mode);
    const replay = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
    assert.equal(replay.result, 'DENIED', mode);
    assert.equal(replay.deletions, 0, mode);
    assert.deepEqual(replay.reasons, ['authorization-consumed'], mode);
    assert.equal(refOrNull(fixture.source, b.targetRef), mode === 'after-delete' ? null : b.targetCommit, mode);
    assert.equal(intentFileNames(fixture.root).length, 1, mode);
    assert.equal(auditFileNames(fixture.root).length, 1, mode);
    const afterReplay = inspectDisposableArchiveCleanupRecovery(fixture);
    assert.equal(afterReplay.attempts.length, 1, mode);
    assert.equal(afterReplay.attempts[0]?.status, mode === 'after-delete' ? 'PREPARED_TARGET_ABSENT' : 'PREPARED_TARGET_PRESENT', mode);
  }
});

test('archive cleanup: a failed post-deletion check requires reconciliation in the result, persisted audit and read-only recovery', (t) => {
  const located = spawnSync('which', ['git'], { encoding: 'utf8' });
  assert.equal(located.status, 0, String(located.stderr));
  const realGit = located.stdout.trim();
  const fixture = rehearseDisposableArchiveRestore();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const b = fixture.binding;
  const auth = authorizeFixture(fixture);
  const bin = join(fixture.root, 'fixture-test-bin');
  const wrapper = join(bin, 'git');
  const recoveredEvidence = join(fixture.recoveredRoot, 'fixture-evidence.txt');
  mkdirSync(bin, { mode: 0o700 });
  writeFileSync(wrapper, [
    '#!/bin/sh',
    'case " $* " in',
    '  *" update-ref -d "*)',
    `    '${realGit}' "$@"; status=$?; if [ "$status" -eq 0 ]; then printf 'post-delete fixture drift\n' >> '${recoveredEvidence}'; fi; exit $status`,
    '    ;;',
    `  *) exec '${realGit}' "$@" ;;`,
    'esac',
    '',
  ].join('\n'));
  chmodSync(wrapper, 0o700);
  const previousPath = process.env.PATH ?? '';
  let result: ReturnType<typeof executeDisposableArchiveCleanup>;
  try {
    process.env.PATH = bin + ':' + previousPath;
    result = executeDisposableArchiveCleanup(fixture, auth, reviewAt);
  } finally {
    process.env.PATH = previousPath;
  }
  assert.equal(result.ok, false);
  assert.equal(result.result, 'RECOVERY_REQUIRED');
  assert.equal(result.deletions, 1);
  assert.deepEqual(result.deleted, auth.item);
  assert.equal(result.authorizationId, auth.id);
  assert.ok(result.reasons.includes('post-recovered-drift'), result.reasons.join(', '));
  assert.equal(result.intentPersisted, true);
  assert.ok(result.intent && result.intentSha256);
  assert.equal(result.intent.phase, 'PREPARED');
  assert.equal(result.auditPersisted, true);
  const audit = assertPersistedAudit(fixture, result);
  assert.equal(audit.execution.result, 'RECOVERY_REQUIRED');
  assert.equal(audit.execution.deletions, 1);
  assert.deepEqual(audit.execution.deleted, auth.item);
  assert.deepEqual(audit.execution.reasons, result.reasons);
  assert.equal(audit.postcheck.ok, false);
  assert.equal(audit.postcheck.targetRefAbsent, true);
  assert.equal(audit.postcheck.primaryRefOid, b.targetCommit);
  assert.ok(audit.postcheck.reasons.includes('post-recovered-drift'), audit.postcheck.reasons.join(', '));
  assert.deepEqual(audit.writeAhead, { schema: 'archive-cleanup-intent.v1', sha256: result.intentSha256 });
  assert.equal(refOrNull(fixture.source, b.targetRef), null);
  assert.equal(refOrNull(fixture.source, 'refs/heads/fixture-primary'), b.targetCommit);
  assert.equal(refOrNull(fixture.recoveredRoot, b.targetRef), b.targetCommit);
  assert.match(readFileSync(recoveredEvidence, 'utf8'), /post-delete fixture drift/);
  assert.equal(intentFileNames(fixture.root).length, 1);
  assert.equal(auditFileNames(fixture.root).length, 1);
  const auditBytes = readFileSync(join(fixture.root, 'cleanup-audit-' + result.attemptId + '.json'));
  const intentBytes = readFileSync(join(fixture.root, 'cleanup-intent-' + result.attemptId + '.json'));
  const beforeRecovery = treeDigest(fixture.root);
  const recovery = inspectDisposableArchiveCleanupRecovery(fixture);
  const afterRecovery = treeDigest(fixture.root);
  assert.equal(afterRecovery, beforeRecovery);
  assert.equal(recovery.readOnly, true);
  assert.equal(recovery.attempts.length, 1);
  assert.equal(recovery.attempts[0]?.attemptId, result.attemptId);
  assert.equal(recovery.attempts[0]?.status, 'FINAL_RECONCILIATION_REQUIRED');
  assert.deepEqual(recovery.attempts[0]?.reasons, ['human-reconciliation-required', 'final-audit-non-clean']);
  assert.equal(recovery.attempts[0]?.finalAuditSha256, result.auditSha256);
  assert.equal(recovery.attempts[0]?.intentSha256, result.intentSha256);
  assert.equal(recovery.attempts[0]?.targetRefOid, null);
  assert.deepEqual(readFileSync(join(fixture.root, 'cleanup-audit-' + result.attemptId + '.json')), auditBytes);
  assert.deepEqual(readFileSync(join(fixture.root, 'cleanup-intent-' + result.attemptId + '.json')), intentBytes);
});

test('archive restore: canonical and symlink-aliased temporary parents both produce verified physical fixtures', (t) => {
  const outerParent = realpathSync(tmpdir());
  const base = mkdtempSync(join(outerParent, 'pf-archive-alias-'));
  chmodSync(base, 0o700);
  const baseInfo = lstatSync(base);
  assert.equal(baseInfo.isDirectory() && !baseInfo.isSymbolicLink(), true);
  assert.equal(realpathSync(base), base);
  const realParent = join(base, 'real-parent');
  const aliasParent = join(base, 'alias-parent');
  mkdirSync(realParent, { mode: 0o700 });
  chmodSync(realParent, 0o700);
  symlinkSync(realParent, aliasParent);
  t.after(() => {
    const info = lstatSync(base);
    assert.equal(info.isDirectory() && !info.isSymbolicLink(), true);
    assert.equal(Number(info.dev), Number(baseInfo.dev));
    assert.equal(Number(info.ino), Number(baseInfo.ino));
    assert.equal(realpathSync(base), base);
    rmSync(base, { recursive: true, force: true });
  });

  const moduleUrl = pathToFileURL(join(dirname(dirname(new URL(import.meta.url).pathname)), 'src/core/archive-restore.ts')).href;
  const probeScript = [
    "import { createHash } from 'node:crypto';",
    "import { spawnSync } from 'node:child_process';",
    "import { lstatSync, readFileSync, realpathSync } from 'node:fs';",
    "import { dirname, join } from 'node:path';",
    "const mod = await import(" + JSON.stringify(moduleUrl) + ");",
    "const fx = mod.rehearseDisposableArchiveRestore();",
    "const st = lstatSync(fx.root);",
    "const inv = JSON.parse(readFileSync(join(fx.store, fx.binding.inventorySha256 + '.inventory.json'), 'utf8'));",
    "const branch = inv.branches.find((item) => item.name === 'fixture-history' && item.tipOid === fx.binding.targetCommit);",
    "const git = (cwd, args) => spawnSync('git', ['--no-optional-locks', '-C', cwd, ...args], { env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' }, encoding: 'utf8' });",
    "const bundlePath = join(fx.store, fx.binding.bundleSha256 + '.bundle');",
    "const bv = git(fx.recoveredRoot, ['bundle', 'verify', bundlePath]);",
    "const bl = git(fx.recoveredRoot, ['bundle', 'list-heads', bundlePath]);",
    "const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');",
    "const out = {",
    "  root: fx.root,",
    "  rootReal: realpathSync(fx.root),",
    "  rootParent: dirname(fx.root),",
    "  rootIsRealDir: st.isDirectory() && !st.isSymbolicLink(),",
    "  sourceParent: dirname(fx.source),",
    "  storeParent: dirname(fx.store),",
    "  recoveredParent: dirname(fx.recoveredRoot),",
    "  readOnly: inv.readOnly,",
    "  readOnlyUnchanged: inv.readOnlyCheck.unchanged,",
    "  noDeletionRecommendation: inv.noDeletionRecommendation,",
    "  destructiveCount: inv.destructiveActions.length,",
    "  branchMerged: branch?.merged ?? null,",
    "  branchClassification: branch?.classification ?? null,",
    "  bundleVerifyOk: bv.status === 0,",
    "  bundleHeads: bl.stdout.trim(),",
    "  targetCommit: fx.binding.targetCommit,",
    "  targetRef: fx.binding.targetRef,",
    "  recoveredReceiptSha: sha(join(fx.recoveredRoot, 'fixture-receipt.md')),",
    "  recoveredEvidenceSha: sha(join(fx.recoveredRoot, 'fixture-evidence.txt')),",
    "  recoveredEvidenceUntracked: git(fx.recoveredRoot, ['ls-files', '--', 'fixture-evidence.txt']).stdout.trim() === '',",
    "  expectedReceiptSha: fx.binding.receiptSha256,",
    "  expectedEvidenceSha: fx.binding.evidenceSha256,",
    "};",
    "process.stdout.write(JSON.stringify(out));",
  ].join('\n');

  const runWithTmpdir = (label: string, tmp: string) => {
    const res = spawnSync(process.execPath, ['--input-type=module', '-e', probeScript], {
      env: { ...process.env, TMPDIR: tmp },
      encoding: 'utf8',
      timeout: 30_000,
    });
    assert.equal(res.status, 0, label + ' failed: ' + res.stderr);
    const data = JSON.parse(res.stdout) as Record<string, unknown>;
    assert.equal(data.rootIsRealDir, true, label + ' root must be a real non-symlink dir');
    assert.equal(data.rootReal, data.root, label + ' root must be canonical physical path');
    assert.equal(data.rootParent, realParent, label + ' root must be direct child of realParent');
    assert.equal(data.sourceParent, data.root, label + ' source derived from physical root');
    assert.equal(data.storeParent, data.root, label + ' store derived from physical root');
    assert.equal(data.recoveredParent, data.root, label + ' recoveredRoot derived from physical root');
    assert.equal(data.readOnly, true, label + ' inventory readOnly');
    assert.equal(data.readOnlyUnchanged, true, label + ' inventory readOnlyCheck.unchanged');
    assert.equal(data.noDeletionRecommendation, true, label + ' noDeletionRecommendation');
    assert.equal(data.destructiveCount, 0, label + ' destructiveActions empty');
    assert.equal(data.branchMerged, true, label + ' branch merged');
    assert.equal(data.branchClassification, 'pending-archive', label + ' classification pending-archive');
    assert.equal(data.bundleVerifyOk, true, label + ' bundle verify');
    assert.equal(data.bundleHeads, String(data.targetCommit) + ' ' + String(data.targetRef), label + ' bundle heads');
    assert.equal(data.recoveredReceiptSha, data.expectedReceiptSha, label + ' receipt sha');
    assert.equal(data.recoveredEvidenceSha, data.expectedEvidenceSha, label + ' evidence sha');
    assert.equal(data.recoveredEvidenceUntracked, true, label + ' evidence untracked');
  };

  runWithTmpdir('canonical', realParent);
  runWithTmpdir('symlink-alias', aliasParent);
});
