#!/usr/bin/env node
// Fixture-only evidence harness. It accepts no path arguments and never deletes
// anything itself: the module under test may remove one exact registered fixture ref.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  authorizeDisposableArchiveCleanup, executeDisposableArchiveCleanup, rehearseDisposableArchiveRestore,
} from '../src/core/archive-restore.ts';

if (process.argv.length > 2) {
  console.error(JSON.stringify({ schema: 'archive-cleanup-evidence.v1', ok: false, error: 'archive-cleanup accepts no arguments' }));
  process.exit(2);
}
const AT = '2026-04-04T01:00:00.000Z';
const EXPIRES = '2026-04-04T02:00:00.000Z';
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const output = { schema: 'archive-cleanup-evidence.v1', fixtureOnly: true, acceptsPathArguments: false, at: AT, cases: [], fixtureRoots: [] };
let failures = 0;
function gitRaw(cwd, args) {
  return spawnSync('git', ['--no-optional-locks', '-C', cwd, ...args], {
    env: { PATH: process.env.PATH ?? '', TMPDIR: process.env.TMPDIR ?? '', GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' },
    encoding: 'utf8', timeout: 20000,
  });
}
function gitOk(cwd, args) {
  const result = gitRaw(cwd, args);
  if (result.status !== 0) throw new Error('git failed (' + args.join(' ') + '): ' + String(result.stderr).trim());
  return String(result.stdout).trim();
}
function refOrNull(cwd, ref) {
  const result = gitRaw(cwd, ['rev-parse', '--verify', '--quiet', ref]);
  if (result.status === 0) return String(result.stdout).trim();
  if (result.status === 1) return null;
  throw new Error('git rev-parse failed: ' + String(result.stderr).trim());
}
function fresh() {
  const fixture = rehearseDisposableArchiveRestore();
  output.fixtureRoots.push(fixture.root);
  return fixture;
}
function reviewOf(b) {
  return { state: 'synthetic-review', expiresAt: EXPIRES, targetRef: b.targetRef,
    targetCommit: b.targetCommit, manifestSha256: b.manifestSha256 };
}
function authorizeFixture(fixture) {
  const approval = authorizeDisposableArchiveCleanup(fixture, reviewOf(fixture.binding), AT);
  assert.equal(approval.ok, true, 'authorization denied: ' + approval.reasons.join(', '));
  assert.ok(approval.authorization);
  return approval.authorization;
}
function auditFiles(fixture) {
  return readdirSync(fixture.root).filter((name) => name.startsWith('cleanup-audit-')).sort();
}
function storeMap(fixture) {
  return readdirSync(fixture.store).sort().map((name) => [name, sha256(readFileSync(join(fixture.store, name)))]);
}
function persistedAudit(fixture, result) {
  assert.equal(result.auditPersisted, true, 'audit was not persisted');
  assert.ok(result.audit);
  const path = join(fixture.root, 'cleanup-audit-' + result.attemptId + '.json');
  assert.equal(existsSync(path), true, 'attempt audit file is missing');
  const bytes = readFileSync(path);
  assert.equal(sha256(bytes), result.auditSha256);
  const parsed = JSON.parse(bytes.toString('utf8'));
  assert.deepEqual(parsed, result.audit);
  return parsed;
}
function sameExpectedRef(fixture, b, expected) {
  assert.equal(refOrNull(fixture.source, b.targetRef), expected);
  assert.equal(refOrNull(fixture.source, 'refs/heads/fixture-primary'), b.targetCommit);
}
function check(name, fn) {
  try {
    const evidence = fn();
    output.cases.push({ name, ok: true, ...evidence });
  } catch (error) {
    failures += 1;
    output.cases.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
}

check('authorization: draft review is denied without authority or deletion', () => {
  const f = fresh(); const b = f.binding; const review = reviewOf(b);
  const out = authorizeDisposableArchiveCleanup(f, { ...review, state: 'draft' }, AT);
  assert.equal(out.ok, false); assert.equal(out.authorization, null);
  assert.ok(out.reasons.includes('no-bound-synthetic-review'), out.reasons.join(', '));
  assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit); assert.equal(auditFiles(f).length, 0);
  return { root: f.root, reasons: out.reasons };
});
check('authorization: expired review is denied at its expiry instant', () => {
  const f = fresh(); const b = f.binding;
  const out = authorizeDisposableArchiveCleanup(f, reviewOf(b), EXPIRES);
  assert.equal(out.ok, false); assert.equal(out.authorization, null);
  assert.ok(out.reasons.includes('expired-or-unknown-review-time'), out.reasons.join(', '));
  assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit); assert.equal(auditFiles(f).length, 0);
  return { root: f.root, reasons: out.reasons };
});
check('authorization: wrong review manifest or ref is denied', () => {
  const f = fresh(); const b = f.binding; const review = reviewOf(b);
  const controls = [
    [{ ...review, manifestSha256: '0'.repeat(64) }, 'wrong-review-object'],
    [{ ...review, targetRef: 'refs/heads/not-the-fixture-ref' }, 'wrong-review-object'],
    [null, 'no-bound-synthetic-review'],
  ];
  const reasons = [];
  for (const [decision, expected] of controls) {
    const out = authorizeDisposableArchiveCleanup(f, decision, AT);
    assert.equal(out.ok, false); assert.equal(out.authorization, null);
    assert.ok(out.reasons.includes(expected), out.reasons.join(', ')); reasons.push(out.reasons);
  }
  assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit); assert.equal(auditFiles(f).length, 0);
  return { root: f.root, reasons };
});
check('authorization: unknown fixture objects are denied with no path fallback', () => {
  const f = fresh(); const b = f.binding;
  const out = authorizeDisposableArchiveCleanup({ ...f }, reviewOf(b), AT);
  assert.equal(out.ok, false); assert.equal(out.authorization, null); assert.deepEqual(out.reasons, ['unknown-fixture']);
  assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit); assert.equal(auditFiles(f).length, 0);
  return { root: f.root, reasons: out.reasons };
});
check('authorization: fresh inspection rejects active session lock recorded after rehearsal', () => {
  const f = fresh(); const b = f.binding;
  writeFileSync(join(f.source, 'fixture-sessions.json'), JSON.stringify({ schema: 'archive-inventory-sessions.v1',
    sessions: [{ id: 'sess-fixture-active', owner: 'fixture-owner', branch: 'fixture-history', state: 'active' }] }, null, 2) + '\n');
  const out = authorizeDisposableArchiveCleanup(f, reviewOf(b), AT);
  assert.equal(out.ok, false); assert.equal(out.authorization, null);
  for (const reason of ['in-use-or-unknown', 'sessions-or-lock-state-changed']) assert.ok(out.reasons.includes(reason), out.reasons.join(', '));
  assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit); assert.equal(auditFiles(f).length, 0);
  return { root: f.root, reasons: out.reasons };
});
check('authorization: fresh inspection rejects a branch with a new unmerged commit', () => {
  const f = fresh(); const b = f.binding;
  const tree = gitOk(f.source, ['rev-parse', b.targetCommit + '^{tree}']);
  const next = gitOk(f.source, ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    'commit-tree', tree, '-p', b.targetCommit, '-m', 'fixture-only unmerged history']);
  gitOk(f.source, ['update-ref', b.targetRef, next, b.targetCommit]);
  const out = authorizeDisposableArchiveCleanup(f, reviewOf(b), AT);
  assert.equal(out.ok, false); assert.equal(out.authorization, null);
  for (const reason of ['target-commit-mismatch', 'unmerged-or-unknown']) assert.ok(out.reasons.includes(reason), out.reasons.join(', '));
  sameExpectedRef(f, b, next); assert.equal(auditFiles(f).length, 0);
  return { root: f.root, reasons: out.reasons, observedRef: next };
});
check('positive: one exact synthetic ref is removed once, with scope/poststate audit and preserved originals', () => {
  const f = fresh(); const b = f.binding;
  const recovered = gitOk(f.recoveredRoot, ['for-each-ref', '--format=%(refname):%(objectname)']);
  const storeBefore = storeMap(f); const auditsBefore = auditFiles(f);
  const auth = authorizeFixture(f);
  assert.equal(auth.mode, 'DISPOSABLE_FIXTURE_SINGLE_ITEM_AUTHORIZATION'); assert.equal(auth.singleUse, true);
  assert.deepEqual(auth.item, { kind: 'git-ref', ref: b.targetRef, commit: b.targetCommit });
  assert.equal(auditsBefore.length, 0); assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit);
  const result = executeDisposableArchiveCleanup(f, auth, AT);
  assert.equal(result.ok, true, result.reasons.join(', ')); assert.equal(result.result, 'EXECUTED');
  assert.equal(result.deletions, 1); assert.deepEqual(result.deleted, auth.item); assert.deepEqual(result.reasons, []);
  assert.equal(refOrNull(f.source, b.targetRef), null);
  assert.equal(refOrNull(f.recoveredRoot, b.targetRef), b.targetCommit);
  assert.equal(gitOk(f.recoveredRoot, ['for-each-ref', '--format=%(refname):%(objectname)']), recovered);
  assert.equal(gitOk(f.source, ['rev-parse', 'HEAD']), b.sourceHead);
  assert.equal(gitOk(f.source, ['symbolic-ref', 'HEAD']), 'refs/heads/fixture-primary');
  assert.equal(gitOk(f.source, ['rev-parse', 'refs/heads/fixture-primary']), b.targetCommit);
  assert.equal(gitOk(f.source, ['status', '--porcelain']), '');
  assert.equal(gitOk(f.source, ['cat-file', '-t', b.targetCommit + '^{commit}']), 'commit');
  assert.equal(sha256(readFileSync(join(f.source, 'fixture-receipt.md'))), b.receiptSha256);
  assert.equal(sha256(readFileSync(join(f.source, 'fixture-evidence.txt'))), b.evidenceSha256);
  assert.deepEqual(storeMap(f), storeBefore);
  const audit = persistedAudit(f, result);
  const namesAfterSuccess = auditFiles(f);
  assert.deepEqual(namesAfterSuccess, ['cleanup-audit-' + result.attemptId + '.json']);
  assert.equal(audit.schema, 'archive-cleanup-audit.v1');
  assert.equal(audit.scope.itemKind, 'git-ref'); assert.equal(audit.scope.targetRef, b.targetRef);
  assert.equal(audit.scope.targetCommit, b.targetCommit); assert.deepEqual(audit.scope.binding, b);
  assert.equal(audit.authorization.id, auth.id); assert.equal(audit.authorization.singleUse, true);
  assert.equal(audit.precheck.checkedAt, AT); assert.equal(audit.precheck.snapshotSha256, auth.precheckSha256);
  assert.equal(audit.precheck.preview.mode, 'PREVIEW_ONLY'); assert.equal(audit.precheck.preview.authorization, 'NONE');
  assert.equal(audit.precheck.preview.deletions, 0);
  assert.equal(audit.execution.at, AT); assert.equal(audit.execution.result, 'EXECUTED');
  assert.equal(audit.execution.deletions, 1); assert.deepEqual(audit.execution.deleted, auth.item);
  assert.equal(audit.postcheck.ok, true); assert.equal(audit.postcheck.targetRefAbsent, true);
  assert.equal(audit.postcheck.primaryRefOid, b.targetCommit);
  assert.equal(audit.postcheck.source.receiptSha256, b.receiptSha256);
  assert.equal(audit.postcheck.source.evidenceSha256, b.evidenceSha256);
  assert.equal(JSON.stringify(audit).includes(f.root), false);
  const replay = executeDisposableArchiveCleanup(f, auth, AT);
  assert.equal(replay.ok, false); assert.equal(replay.result, 'DENIED'); assert.equal(replay.deletions, 0);
  assert.equal(replay.deleted, null); assert.deepEqual(replay.reasons, ['authorization-consumed']);
  assert.equal(refOrNull(f.source, b.targetRef), null);
  const replayAudit = persistedAudit(f, replay);
  assert.equal(replayAudit.execution.result, 'DENIED'); assert.deepEqual(replayAudit.execution.reasons, ['authorization-consumed']);
  assert.equal(replayAudit.execution.deletions, 0); assert.equal(replayAudit.execution.observed, null);
  assert.equal(auditFiles(f).length, namesAfterSuccess.length + 1);
  return { root: f.root, authorizationId: auth.id, executionAttemptId: result.attemptId, executionAuditSha256: result.auditSha256,
    replayAttemptId: replay.attemptId, replayReasons: replay.reasons, replayAuditSha256: replay.auditSha256,
    deleted: result.deleted, sourceHead: b.sourceHead, primaryRefOid: audit.postcheck.primaryRefOid,
    auditFiles: auditFiles(f), postcheckOk: audit.postcheck.ok };
});
check('execution: null, object copy, and wrong-shape authorization are denied without consuming the bound token', () => {
  const f = fresh(); const b = f.binding; const auth = authorizeFixture(f);
  const attempts = [null, {}, { ...auth }, { ...auth, item: { ...auth.item, commit: '0'.repeat(40) } }];
  const reasons = [];
  for (const attempt of attempts) {
    const result = executeDisposableArchiveCleanup(f, attempt, AT);
    assert.equal(result.ok, false); assert.equal(result.result, 'DENIED'); assert.equal(result.deletions, 0);
    assert.equal(result.deleted, null); assert.ok(result.reasons.includes('invalid-or-unknown-authorization'), result.reasons.join(', '));
    assert.equal(result.authorizationId, null); reasons.push(result.reasons);
    assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit);
    const audit = persistedAudit(f, result); assert.equal(audit.authorization, null); assert.equal(audit.precheck, null);
  }
  const valid = executeDisposableArchiveCleanup(f, auth, AT);
  assert.equal(valid.ok, true, valid.reasons.join(', ')); assert.equal(valid.deletions, 1);
  assert.equal(refOrNull(f.source, b.targetRef), null);
  return { root: f.root, deniedReasons: reasons, validAfterWrongAuthorization: valid.result, validAttemptId: valid.attemptId,
    validAuditSha256: valid.auditSha256 };
});
check('execution: unknown fixture object is denied without consuming the real fixture authorization', () => {
  const f = fresh(); const b = f.binding; const auth = authorizeFixture(f);
  const result = executeDisposableArchiveCleanup({ ...f }, auth, AT);
  assert.equal(result.ok, false); assert.equal(result.result, 'DENIED'); assert.equal(result.deletions, 0);
  assert.deepEqual(result.reasons, ['unknown-fixture']); assert.equal(result.audit, null); assert.equal(result.auditPersisted, false);
  assert.equal(refOrNull(f.source, b.targetRef), b.targetCommit); assert.equal(auditFiles(f).length, 0);
  const valid = executeDisposableArchiveCleanup(f, auth, AT);
  assert.equal(valid.ok, true, valid.reasons.join(', ')); assert.equal(valid.deletions, 1);
  return { root: f.root, unknownFixtureReasons: result.reasons, validAfterUnknown: valid.result, validAttemptId: valid.attemptId, validAuditSha256: valid.auditSha256 };
});
check('execution: foreign fixture is denied without deleting there or consuming the intended fixture token', () => {
  const first = fresh(); const second = fresh(); const auth = authorizeFixture(first);
  const foreign = executeDisposableArchiveCleanup(second, auth, AT);
  assert.equal(foreign.ok, false); assert.equal(foreign.result, 'DENIED'); assert.equal(foreign.deletions, 0);
  assert.deepEqual(foreign.reasons, ['foreign-fixture-authorization']); assert.equal(foreign.authorizationId, null);
  sameExpectedRef(second, second.binding, second.binding.targetCommit); sameExpectedRef(first, first.binding, first.binding.targetCommit);
  const foreignAudit = persistedAudit(second, foreign); assert.equal(foreignAudit.authorization, null);
  assert.equal(foreignAudit.execution.deletions, 0);
  const valid = executeDisposableArchiveCleanup(first, auth, AT);
  assert.equal(valid.ok, true, valid.reasons.join(', ')); assert.equal(valid.deletions, 1);
  assert.equal(refOrNull(first.source, first.binding.targetRef), null);
  sameExpectedRef(second, second.binding, second.binding.targetCommit);
  return { firstRoot: first.root, secondRoot: second.root, foreignReasons: foreign.reasons, foreignAuditSha256: foreign.auditSha256,
    validAfterForeign: valid.result, validAttemptId: valid.attemptId, validAuditSha256: valid.auditSha256 };
});
check('execution: review expiry after authorization denies and consumes the token', () => {
  const f = fresh(); const b = f.binding; const auth = authorizeFixture(f);
  const expired = executeDisposableArchiveCleanup(f, auth, EXPIRES);
  assert.equal(expired.ok, false); assert.equal(expired.result, 'DENIED'); assert.equal(expired.deletions, 0);
  assert.ok(expired.reasons.includes('expired-or-unknown-review-time'), expired.reasons.join(', '));
  sameExpectedRef(f, b, b.targetCommit);
  const expiredAudit = persistedAudit(f, expired); assert.equal(expiredAudit.execution.deletions, 0);
  const retry = executeDisposableArchiveCleanup(f, auth, AT);
  assert.equal(retry.result, 'DENIED'); assert.equal(retry.deletions, 0); assert.deepEqual(retry.reasons, ['authorization-consumed']);
  sameExpectedRef(f, b, b.targetCommit); assert.equal(auditFiles(f).length, 2);
  return { root: f.root, expiredReasons: expired.reasons, retryReasons: retry.reasons, targetRefStillPresent: true };
});

const driftCases = [
  {
    name: 'dirty tracked receipt after authorization',
    mutate: (f) => { appendFileSync(join(f.source, 'fixture-receipt.md'), 'fixture-only dirty edit\n'); },
    reasons: ['dirty-or-unknown', 'source-receipt-sha-mismatch', 'drift-since-authorization'],
  },
  {
    name: 'active session lock after authorization',
    mutate: (f) => { writeFileSync(join(f.source, 'fixture-sessions.json'), JSON.stringify({ schema: 'archive-inventory-sessions.v1',
      sessions: [{ id: 'sess-fixture-active', owner: 'fixture-owner', branch: 'fixture-history', state: 'active' }] }, null, 2) + '\n'); },
    reasons: ['in-use-or-unknown', 'sessions-or-lock-state-changed', 'drift-since-authorization'],
  },
  {
    name: 'unmerged branch movement after authorization',
    mutate: (f) => {
      const b = f.binding; const tree = gitOk(f.source, ['rev-parse', b.targetCommit + '^{tree}']);
      const next = gitOk(f.source, ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
        'commit-tree', tree, '-p', b.targetCommit, '-m', 'fixture-only unique commit after authorization']);
      gitOk(f.source, ['update-ref', b.targetRef, next, b.targetCommit]); return next;
    },
    reasons: ['target-commit-mismatch', 'unmerged-or-unknown', 'drift-since-authorization'],
  },
  {
    name: 'archived receipt bytes changed after authorization',
    mutate: (f) => { appendFileSync(join(f.store, f.binding.receiptSha256 + '.receipt.txt'), 'fixture-only tampered archive bytes\n'); },
    reasons: ['archive-store-mismatch', 'archive-object-mismatch', 'archive-unverified', 'drift-since-authorization'],
  },
  {
    name: 'recovered original evidence changed after authorization',
    mutate: (f) => { appendFileSync(join(f.recoveredRoot, 'fixture-evidence.txt'), 'fixture-only tampered recovered bytes\n'); },
    reasons: ['recovered-original-mismatch', 'archive-unverified', 'drift-since-authorization'],
  },
];
for (const control of driftCases) {
  check('execution: ' + control.name + ' denies, consumes, and leaves the ref in place (replay also denied)', () => {
    const f = fresh(); const b = f.binding; const auth = authorizeFixture(f);
    const expectedRef = control.mutate(f) ?? b.targetCommit;
    assert.equal(auditFiles(f).length, 0);
    const denied = executeDisposableArchiveCleanup(f, auth, AT);
    assert.equal(denied.ok, false, 'unexpectedly allowed'); assert.equal(denied.result, 'DENIED');
    assert.equal(denied.deletions, 0); assert.equal(denied.deleted, null);
    for (const reason of control.reasons) assert.ok(denied.reasons.includes(reason), 'missing ' + reason + ': ' + denied.reasons.join(', '));
    sameExpectedRef(f, b, expectedRef);
    const audit = persistedAudit(f, denied);
    assert.equal(audit.execution.result, 'DENIED'); assert.equal(audit.execution.deletions, 0); assert.equal(audit.postcheck, null);
    const replay = executeDisposableArchiveCleanup(f, auth, AT);
    assert.equal(replay.result, 'DENIED'); assert.equal(replay.deletions, 0); assert.deepEqual(replay.reasons, ['authorization-consumed']);
    sameExpectedRef(f, b, expectedRef);
    assert.equal(auditFiles(f).length, 2);
    return { root: f.root, deniedReasons: denied.reasons, deniedAttemptId: denied.attemptId, deniedAuditSha256: denied.auditSha256,
      replayAttemptId: replay.attemptId, replayAuditSha256: replay.auditSha256, targetRefStillPresentAt: expectedRef };
  });
}

output.ok = failures === 0 && output.cases.length > 0 && output.cases.every((item) => item.ok);
output.summary = { total: output.cases.length, passed: output.cases.filter((item) => item.ok).length, failed: failures };
console.log(JSON.stringify(output, null, 2));
process.exitCode = output.ok ? 0 : 1;
