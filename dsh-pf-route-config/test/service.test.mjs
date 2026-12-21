import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouteConfigService } from '../src/service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureRaw = fs.readFileSync(path.join(__dirname, 'fixtures', 'routes.json'), 'utf8');

function setupTempModels(initial = fixtureRaw) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-route-svc-'));
  const modelsPath = path.join(dir, 'models.json');
  fs.writeFileSync(modelsPath, initial, { mode: 0o600 });
  return { dir, modelsPath };
}

function ownerCaller(callerId = 'peer-web-1') {
  return { callerId, authenticated: true, active: true, sameOrigin: true, principalKind: 'owner' };
}

test('C3: missing, relative, symlink, or invalid PF_ROUTE_MODELS_PATH disables writes', async () => {
  const { dir, modelsPath } = setupTempModels();
  try {
    const missingSvc = createRouteConfigService({ modelsPath: undefined });
    const s0 = await missingSvc.getState(ownerCaller());
    assert.equal(s0.writable, false);
    const p0 = await missingSvc.preview(ownerCaller(), { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    assert.equal(p0.ok, false);

    const relSvc = createRouteConfigService({ modelsPath: 'relative/models.json' });
    assert.equal((await relSvc.getState(ownerCaller())).writable, false);

    const linkPath = path.join(dir, 'link-models.json');
    fs.symlinkSync(modelsPath, linkPath);
    const linkSvc = createRouteConfigService({ modelsPath: linkPath });
    assert.equal((await linkSvc.getState(ownerCaller())).writable, false);
    assert.equal((await linkSvc.preview(ownerCaller(), { target: 'builder', prefer: ['beta-std'], mode: 'fixed' })).ok, false);

    const badFile = path.join(dir, 'bad-models.json');
    fs.writeFileSync(badFile, '{broken', { mode: 0o600 });
    const badSvc = createRouteConfigService({ modelsPath: badFile });
    assert.equal((await badSvc.getState(ownerCaller())).writable, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('C3: rejects unauthenticated, inactive, cross-origin, and non-owner (model/agent) callers', async () => {
  const { dir, modelsPath } = setupTempModels();
  try {
    const svc = createRouteConfigService({ modelsPath });
    const badCallers = [
      null,
      { callerId: 'p1', authenticated: false, active: true, sameOrigin: true, principalKind: 'owner' },
      { callerId: 'p1', authenticated: true, active: false, sameOrigin: true, principalKind: 'owner' },
      { callerId: 'p1', authenticated: true, active: true, sameOrigin: false, principalKind: 'owner' },
      { callerId: 'agent-1', authenticated: true, active: true, sameOrigin: true, principalKind: 'agent' },
      { callerId: 'anon-1', authenticated: true, active: true, sameOrigin: true, principalKind: 'anonymous' },
    ];
    for (const c of badCallers) {
      await assert.rejects(() => svc.getState(c));
      await assert.rejects(() => svc.preview(c, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' }));
      await assert.rejects(() => svc.apply(c, { token: 'fake', confirm: true }));
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('C3: preview/cancel writes zero files; apply consumes once, checks 120s TTL, caller binding, concurrency, 0600 backup, and rollback', async () => {
  const { dir, modelsPath } = setupTempModels();
  try {
    let nowMs = 1_700_000_000_000;
    const svc = createRouteConfigService({ modelsPath, now: () => nowMs });
    const alice = ownerCaller('peer-alice');
    const bob = ownerCaller('peer-bob');

    // 1. Preview then cancel -> zero writes & zero backup files.
    const p1 = await svc.preview(alice, { target: 'builder', prefer: ['beta-std', 'alpha-high'], mode: 'fixed' });
    assert.equal(p1.ok, true);
    assert.ok(typeof p1.token === 'string' && p1.token.length >= 24);
    assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);
    assert.deepEqual(fs.readdirSync(dir), ['models.json']);

    const cancelled = await svc.cancelPreview(alice, { token: p1.token });
    assert.equal(cancelled.ok, true);
    // Cancelled token cannot apply.
    const afterCancel = await svc.apply(alice, { token: p1.token, confirm: true });
    assert.equal(afterCancel.ok, false);
    assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);

    // 2. Expiry at 120 seconds.
    const p2 = await svc.preview(alice, { target: 'builder', prefer: ['beta-std', 'alpha-high'], mode: 'fixed' });
    assert.equal(p2.ok, true);
    nowMs += 120_001;
    const expiredRes = await svc.apply(alice, { token: p2.token, confirm: true });
    assert.equal(expiredRes.ok, false);
    assert.equal(expiredRes.code, 'TOKEN_EXPIRED');
    assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);

    // 3. Cross-caller rejection (Bob cannot use Alice's token, and Alice's token remains unconsumed by Bob's failed attempt).
    const p3 = await svc.preview(alice, { target: 'builder', prefer: ['beta-std', 'alpha-high'], mode: 'fixed' });
    assert.equal(p3.ok, true);
    const crossRes = await svc.apply(bob, { token: p3.token, confirm: true });
    assert.equal(crossRes.ok, false);
    assert.equal(crossRes.code, 'CALLER_MISMATCH');

    // Concurrent single-winner on same token + another preview token.
    const p4 = await svc.preview(bob, { target: 'ops', prefer: ['gamma-fast'], mode: 'fixed' });
    assert.equal(p4.ok, true);
    const [rA1, rA2, rB] = await Promise.all([
      svc.apply(alice, { token: p3.token, confirm: true }),
      svc.apply(alice, { token: p3.token, confirm: true }),
      svc.apply(bob, { token: p4.token, confirm: true }),
    ]);
    const successes = [rA1, rA2, rB].filter((r) => r.ok);
    assert.equal(successes.length, 1, 'exactly one concurrent apply must win');
    assert.equal(rA1.ok, true);
    assert.equal(rA2.ok, false);
    assert.equal(rA2.code, 'TOKEN_REPLAYED');
    assert.equal(rB.ok, false);
    assert.equal(rB.code, 'CONFLICT_BASE_CHANGED');

    // Check 0600 backup exists and matches original bytes.
    const entries = fs.readdirSync(dir);
    const backups = entries.filter((f) => f.includes('.pf-route-backup'));
    assert.equal(backups.length, 1);
    const backupMode = fs.statSync(path.join(dir, backups[0])).mode & 0o777;
    assert.equal(backupMode, 0o600);
    assert.equal(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), fixtureRaw);

    // Confirm no stray temp files remain.
    assert.equal(entries.some((f) => f.includes('.pf-route-tmp')), false);

    // 4. Explicit rollback requires re-confirmation, anti-replay, and restores exact original bytes.
    const rbPrev = await svc.previewRollback(alice);
    assert.equal(rbPrev.ok, true);
    assert.ok(typeof rbPrev.token === 'string');

    // Cross-caller rollback rejection
    const crossRb = await svc.rollback(bob, { token: rbPrev.token, confirm: true });
    assert.equal(crossRb.ok, false);
    assert.equal(crossRb.code, 'CALLER_MISMATCH');

    const rb1 = await svc.rollback(alice, { token: rbPrev.token, confirm: true });
    assert.equal(rb1.ok, true);
    assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);

    // Replay rollback rejection (both token replay and no-last-write replay)
    const rbReplay1 = await svc.rollback(alice, { token: rbPrev.token, confirm: true });
    assert.equal(rbReplay1.ok, false);
    const rbReplay2 = await svc.previewRollback(alice);
    assert.equal(rbReplay2.ok, false);
    assert.equal(rbReplay2.code, 'NO_ROLLBACK_AVAILABLE');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('C3: fault injection (pre-rename untouched, post-rename verification failure restores backup, external edit stops rollback/apply) & zero secret leak', async () => {
  const { dir, modelsPath } = setupTempModels();
  try {
    // A. Failure before rename leaves models.json untouched.
    let faultMode = 'beforeRename';
    const svcFaultPre = createRouteConfigService({
      modelsPath,
      _testFaultHook: (stage) => {
        if (stage === faultMode) throw new Error('injected pre-rename IO failure');
      },
    });
    const caller = ownerCaller('peer-fault');
    const p1 = await svcFaultPre.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    const resPre = await svcFaultPre.apply(caller, { token: p1.token, confirm: true });
    assert.equal(resPre.ok, false);
    assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);
    assert.equal(fs.readdirSync(dir).some((f) => f.includes('.pf-route-tmp')), false);

    // B. Failure after rename during read-back verification restores exact 0600 backup.
    faultMode = 'afterRenameCorrupt';
    const svcFaultPost = createRouteConfigService({
      modelsPath,
      _testFaultHook: (stage, file) => {
        if (stage === faultMode) {
          fs.writeFileSync(file, '{"corrupted":true}', { mode: 0o600 });
        }
      },
    });
    const p2 = await svcFaultPost.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    const resPost = await svcFaultPost.apply(caller, { token: p2.token, confirm: true });
    assert.equal(resPost.ok, false);
    assert.equal(resPost.code, 'POST_WRITE_RESTORED');
    assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);

    // C. External write after apply blocks rollback (anti-overwrite).
    const svcClean = createRouteConfigService({ modelsPath });
    const p3 = await svcClean.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    const okApply = await svcClean.apply(caller, { token: p3.token, confirm: true });
    assert.equal(okApply.ok, true);

    const externalObj = JSON.parse(fs.readFileSync(modelsPath, 'utf8'));
    externalObj.profiles.ops.prefer = ['gamma-fast'];
    fs.writeFileSync(modelsPath, JSON.stringify(externalObj, null, 2), { mode: 0o600 });

    const rbConflict = await svcClean.previewRollback(caller);
    assert.equal(rbConflict.ok, false);
    assert.equal(rbConflict.code, 'ROLLBACK_CONFLICT_EXTERNAL_WRITE');
    assert.equal(JSON.parse(fs.readFileSync(modelsPath, 'utf8')).profiles.ops.prefer[0], 'gamma-fast');

    // D. Audit log and error messages must never leak tokens or raw host paths.
    const state = await svcClean.getState(caller);
    const serialized = JSON.stringify({ state, resPre, resPost, rbConflict });
    assert.equal(serialized.includes(p1.token), false);
    assert.equal(serialized.includes(p2.token), false);
    assert.equal(serialized.includes(p3.token), false);
    assert.equal(serialized.includes(dir), false, 'must not leak host directory path in responses/audit');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
