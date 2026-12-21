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

test('C3-R1 (P1-01, P2-02): post-write recovery verifies backup & disk state, preserves external valid writes, and never emits false POST_WRITE_RESTORED or WRITE_ABORTED', async () => {
  const caller = ownerCaller('peer-r1-recovery');

  // 1. P1-01a: Corrupted target + missing backup -> POST_WRITE_RECOVERY_FAILED (never POST_WRITE_RESTORED).
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage, file) => {
          if (stage === 'afterRenameCorrupt') {
            fs.writeFileSync(file, '{"corrupted":true}', { mode: 0o600 });
            for (const f of fs.readdirSync(dir)) {
              if (f.includes('.pf-route-backup')) fs.unlinkSync(path.join(dir, f));
            }
          }
        },
      });
      const p = await svc.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const res = await svc.apply(caller, { token: p.token, confirm: true });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'POST_WRITE_RECOVERY_FAILED');
      assert.equal(res.message.toLowerCase().includes('restored original'), false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 2. P1-01b: Valid external write right after rename -> preserve external bytes & backup, return POST_WRITE_EXTERNAL_CONFLICT.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const extObj = JSON.parse(fixtureRaw);
      extObj['x-custom-top'].env = 'EXTERNAL-AFTER-RENAME';
      extObj.profiles.planner.prefer = ['alpha-ro'];
      const extText = JSON.stringify(extObj, null, 2) + '\n';

      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage, file) => {
          if (stage === 'afterRenameCorrupt') {
            fs.writeFileSync(file, extText, { mode: 0o600 });
          }
        },
      });
      const p = await svc.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const res = await svc.apply(caller, { token: p.token, confirm: true });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'POST_WRITE_EXTERNAL_CONFLICT');
      assert.equal(fs.readFileSync(modelsPath, 'utf8'), extText, 'external valid write must NOT be overwritten');
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1, 'backup must be kept');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 2b. P1-01c: Corrupted target + valid backup + recovery write failure -> POST_WRITE_RECOVERY_FAILED & backup preserved.
  {
    const { dir, modelsPath } = setupTempModels();
    let dirLocked = false;
    try {
      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage, file) => {
          if (stage === 'afterRenameCorrupt') {
            fs.writeFileSync(file, '{"corrupted":true}', { mode: 0o600 });
            fs.chmodSync(dir, 0o500);
            dirLocked = true;
          }
        },
      });
      const p = await svc.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const res = await svc.apply(caller, { token: p.token, confirm: true });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'POST_WRITE_RECOVERY_FAILED');
      assert.equal(res.message.toLowerCase().includes('verified restoration'), false);
    } finally {
      if (dirLocked) fs.chmodSync(dir, 0o700);
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1, 'intact backup must remain on recovery failure');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 3. P2-02: Exception thrown AFTER renameSync committed -> never WRITE_ABORTED, preserves backup & registers rollback.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage) => {
          if (stage === 'afterRenameCorrupt') {
            throw new Error(`injected post-rename fault at ${dir}/secret`);
          }
        },
      });
      const p = await svc.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const res = await svc.apply(caller, { token: p.token, confirm: true });
      assert.equal(res.ok, false);
      assert.notEqual(res.code, 'WRITE_ABORTED', 'must not claim WRITE_ABORTED when disk already changed');
      assert.equal(res.code, 'WRITE_COMMITTED_UNVERIFIED');
      const st = await svc.getState(caller);
      assert.equal(st.canRollback, true, 'must register rollback capability when committed write is on disk');
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1);

      const rp = await svc.previewRollback(caller);
      assert.equal(rp.ok, true);
      const rb = await svc.rollback(caller, { token: rp.token, confirm: true });
      assert.equal(rb.ok, true);
      assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('C3-R1 (P1-03): detects pre-rename external edits on both apply and rollback, and respects cooperative file lock', async () => {
  const caller = ownerCaller('peer-r1-lock');

  // 1. Apply beforeRename external write -> aborts before rename, keeps external bytes.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const extObj = JSON.parse(fixtureRaw);
      extObj['x-custom-top'].env = 'EXTERNAL-BEFORE-RENAME-APPLY';
      const extText = JSON.stringify(extObj, null, 2) + '\n';

      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage) => {
          if (stage === 'beforeRename') {
            fs.writeFileSync(modelsPath, extText, { mode: 0o600 });
          }
        },
      });
      const p = await svc.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const res = await svc.apply(caller, { token: p.token, confirm: true });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'CONFLICT_BASE_CHANGED');
      assert.equal(fs.readFileSync(modelsPath, 'utf8'), extText, 'external write before rename must survive');
      assert.equal(fs.readdirSync(dir).some((f) => f.includes('.pf-route-tmp') || f.includes('.pf-route-lock')), false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 2. Rollback beforeRename external write -> aborts before rename, keeps external bytes & backup.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      let injectRbConflict = false;
      const extObj = JSON.parse(fixtureRaw);
      extObj['x-custom-top'].env = 'EXTERNAL-BEFORE-RENAME-ROLLBACK';
      const extText = JSON.stringify(extObj, null, 2) + '\n';

      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage) => {
          if (injectRbConflict && stage === 'beforeRename') {
            fs.writeFileSync(modelsPath, extText, { mode: 0o600 });
          }
        },
      });
      const p = await svc.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const applied = await svc.apply(caller, { token: p.token, confirm: true });
      assert.equal(applied.ok, true);

      const rp = await svc.previewRollback(caller);
      assert.equal(rp.ok, true);
      injectRbConflict = true;
      const rb = await svc.rollback(caller, { token: rp.token, confirm: true });
      assert.equal(rb.ok, false);
      assert.equal(rb.code, 'ROLLBACK_CONFLICT_EXTERNAL_WRITE');
      assert.equal(fs.readFileSync(modelsPath, 'utf8'), extText, 'external write before rollback rename must survive');
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1);
      assert.equal(fs.readdirSync(dir).some((f) => f.includes('.pf-route-tmp') || f.includes('.pf-route-lock')), false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 3. Cooperative sibling lock held by another writer -> fails closed without modifying target or deleting foreign lock.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const svc = createRouteConfigService({ modelsPath });
      const p = await svc.preview(caller, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const lockPath = path.join(dir, '.models.json.pf-route-lock');
      fs.writeFileSync(lockPath, JSON.stringify({ pid: 999999, token: 'foreign' }), { mode: 0o600 });

      const res = await svc.apply(caller, { token: p.token, confirm: true });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'LOCK_CONTENDED');
      assert.equal(fs.readFileSync(modelsPath, 'utf8'), fixtureRaw);
      assert.equal(fs.existsSync(lockPath), true, 'must not delete lock owned by another writer');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('C3-R1 (P2-03, P2-04, P2-05, P2-06): strict cancel semantics, exact 120000ms TTL, parent dir/symlink safety, and bounded cleanup', async () => {
  const alice = ownerCaller('peer-alice');
  const bob = ownerCaller('peer-bob');

  // 1. P2-04: Exact [start, end) TTL boundary: 119999ms valid, 120000ms expired.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      let nowMs = 1_700_000_000_000;
      const svc = createRouteConfigService({ modelsPath, now: () => nowMs });
      const pExact = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      nowMs += 120_000;
      const aExact = await svc.apply(alice, { token: pExact.token, confirm: true });
      assert.equal(aExact.ok, false);
      assert.equal(aExact.code, 'TOKEN_EXPIRED');

      const pOk = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      nowMs += 119_999;
      const aOk = await svc.apply(alice, { token: pOk.token, confirm: true });
      assert.equal(aOk.ok, true);

      const rpExact = await svc.previewRollback(alice);
      nowMs += 120_000;
      const rbExact = await svc.rollback(alice, { token: rpExact.token, confirm: true });
      assert.equal(rbExact.ok, false);
      assert.equal(rbExact.code, 'TOKEN_EXPIRED');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 2. P2-03: Strict cancelPreview & cancelRollback (rejects missing/unknown/foreign/wrong-kind without deleting).
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const svc = createRouteConfigService({ modelsPath });
      const p = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      assert.equal((await svc.cancelPreview(alice, { token: 'nonexistent' })).ok, false);
      assert.equal((await svc.cancelPreview(bob, { token: p.token })).ok, false);
      assert.equal((await svc.apply(alice, { token: p.token, confirm: true })).ok, true);

      const rp = await svc.previewRollback(alice);
      const wrongKind = await svc.cancelPreview(alice, { token: rp.token });
      assert.equal(wrongKind.ok, false);
      assert.equal(wrongKind.code, 'TOKEN_KIND_MISMATCH');

      const cancelRb = await svc.cancelRollback(alice, { token: rp.token });
      assert.equal(cancelRb.ok, true);
      assert.equal(cancelRb.code, 'ROLLBACK_CANCELLED');
      assert.equal((await svc.rollback(alice, { token: rp.token, confirm: true })).ok, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 3. P2-05: Unsafe parent dir permissions (0777) and symlinked parent dir disable writes.
  {
    const { dir, modelsPath } = setupTempModels();
    const linkDir = `${dir}-symlink-parent`;
    try {
      fs.chmodSync(dir, 0o777);
      const svcDirPerm = createRouteConfigService({ modelsPath });
      const stPerm = await svcDirPerm.getState(alice);
      assert.equal(stPerm.writable, false);
      assert.equal(stPerm.statusCode, 'MODELS_PATH_UNSAFE');
      fs.chmodSync(dir, 0o700);

      fs.symlinkSync(dir, linkDir);
      const svcLinkParent = createRouteConfigService({ modelsPath: path.join(linkDir, 'models.json') });
      const stLink = await svcLinkParent.getState(alice);
      assert.equal(stLink.writable, false);
      assert.equal(stLink.statusCode, 'MODELS_PATH_UNSAFE');
    } finally {
      if (fs.existsSync(linkDir)) fs.unlinkSync(linkDir);
      fs.chmodSync(dir, 0o700);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 4. P2-06: Repeated writes clean up superseded backup, keeping at most 1 active backup and 0 after rollback.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const svc = createRouteConfigService({ modelsPath });
      const p1 = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      assert.equal((await svc.apply(alice, { token: p1.token, confirm: true })).ok, true);
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1);

      const p2 = await svc.preview(alice, { target: 'ops', prefer: ['gamma-fast'], mode: 'fixed' });
      assert.equal((await svc.apply(alice, { token: p2.token, confirm: true })).ok, true);
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1, 'superseded backup must be cleaned');

      const rp = await svc.previewRollback(alice);
      assert.equal((await svc.rollback(alice, { token: rp.token, confirm: true })).ok, true);
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('C3-R2 (P2-01, P2-02, P2-03): strict UTF-8 rejection, bounded stale-lock recovery + release failure visibility, and conflict backup cleanup', async () => {
  const alice = ownerCaller('peer-r2-alice');

  // 1. P2-01: Invalid UTF-8 bytes (0x80) must mark writable:false and refuse preview token issuance.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      const rawBuf = Buffer.from(fixtureRaw, 'utf8');
      const idx = rawBuf.indexOf(Buffer.from('synthetic-isolated'));
      const badUtf8 = Buffer.concat([rawBuf.subarray(0, idx + 4), Buffer.from([0x80]), rawBuf.subarray(idx + 4)]);
      fs.writeFileSync(modelsPath, badUtf8, { mode: 0o600 });

      const svc = createRouteConfigService({ modelsPath });
      const st = await svc.getState(alice);
      assert.equal(st.writable, false);
      assert.equal(st.statusCode, 'MODELS_INVALID_UTF8');

      const prev = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      assert.equal(prev.ok, false);
      assert.equal(prev.code, 'MODELS_INVALID_UTF8');
      assert.equal(prev.token, undefined);
      assert.equal(Buffer.compare(fs.readFileSync(modelsPath), badUtf8), 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 2. P2-02: Bounded stale-lock recovery (dead PID + aged >= 300s reclaimed; live PID or young lock protected; release failure audited).
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      let nowMs = 1_700_000_000_000;
      const svc = createRouteConfigService({ modelsPath, now: () => nowMs });
      const lockPath = path.join(dir, '.models.json.pf-route-lock');

      // 2a. Live PID even with old acquiredAt must NEVER be reclaimed.
      fs.writeFileSync(lockPath, JSON.stringify({
        pid: process.pid,
        token: 'live-foreign',
        acquiredAt: new Date(nowMs - 3_600_000).toISOString(),
      }), { mode: 0o600 });
      const pLive = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const aLive = await svc.apply(alice, { token: pLive.token, confirm: true });
      assert.equal(aLive.ok, false);
      assert.equal(aLive.code, 'LOCK_CONTENDED');
      assert.equal(fs.readFileSync(lockPath, 'utf8').includes('live-foreign'), true);

      // 2b. Dead PID (999999) with young acquiredAt (60s) must NOT be reclaimed yet.
      fs.writeFileSync(lockPath, JSON.stringify({
        pid: 999999,
        token: 'young-dead',
        acquiredAt: new Date(nowMs - 60_000).toISOString(),
      }), { mode: 0o600 });
      const pYoung = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const aYoung = await svc.apply(alice, { token: pYoung.token, confirm: true });
      assert.equal(aYoung.ok, false);
      assert.equal(aYoung.code, 'LOCK_CONTENDED');
      assert.equal(fs.readFileSync(lockPath, 'utf8').includes('young-dead'), true);

      // 2c. Advance clock >= 300_000ms -> dead PID stale lock is safely reclaimed & audited.
      nowMs += 300_000;
      const pStale = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const aStale = await svc.apply(alice, { token: pStale.token, confirm: true });
      assert.equal(aStale.ok, true);
      assert.equal(fs.existsSync(lockPath), false);
      const stAfter = await svc.getState(alice);
      assert.equal(stAfter.audit.some((e) => e.code === 'STALE_LOCK_RECLAIMED'), true, 'stale lock reclaim must be audited');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 2d. P2-02: Lock release failure must be recorded in audit/state instead of silently swallowed.
  {
    const { dir, modelsPath } = setupTempModels();
    let dirLocked = false;
    try {
      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage, file) => {
          if (stage === 'afterRenameCorrupt') {
            fs.writeFileSync(file, '{"corrupted":true}', { mode: 0o600 });
            fs.chmodSync(dir, 0o500);
            dirLocked = true;
          }
        },
      });
      const p = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const a = await svc.apply(alice, { token: p.token, confirm: true });
      assert.equal(a.ok, false);
      fs.chmodSync(dir, 0o700);
      dirLocked = false;
      const st = await svc.getState(alice);
      assert.equal(st.audit.some((e) => e.code === 'LOCK_RELEASE_FAILED'), true, 'lock release failure must be visible in audit');
      assert.equal(Boolean(st.lockStatus?.present), true, 'lingering lock must be visible in state');
    } finally {
      if (dirLocked) fs.chmodSync(dir, 0o700);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 3. P2-03: Owned backup created during POST_WRITE_EXTERNAL_CONFLICT is cleaned up on subsequent successful apply.
  {
    const { dir, modelsPath } = setupTempModels();
    try {
      let injectConflict = true;
      const extObj = JSON.parse(fixtureRaw);
      extObj['x-custom-top'].env = 'EXTERNAL-CONFLICT-1';
      const extText = JSON.stringify(extObj, null, 2) + '\n';

      const svc = createRouteConfigService({
        modelsPath,
        _testFaultHook: (stage, file) => {
          if (injectConflict && stage === 'afterRenameCorrupt') {
            fs.writeFileSync(file, extText, { mode: 0o600 });
          }
        },
      });

      const p1 = await svc.preview(alice, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
      const a1 = await svc.apply(alice, { token: p1.token, confirm: true });
      assert.equal(a1.ok, false);
      assert.equal(a1.code, 'POST_WRITE_EXTERNAL_CONFLICT');
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1);

      injectConflict = false;
      const p2 = await svc.preview(alice, { target: 'ops', prefer: ['gamma-fast'], mode: 'fixed' });
      assert.equal(p2.ok, true);
      const a2 = await svc.apply(alice, { token: p2.token, confirm: true });
      assert.equal(a2.ok, true);
      assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.pf-route-backup')).length, 1, 'superseded owned conflict backup must be cleaned up');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});
