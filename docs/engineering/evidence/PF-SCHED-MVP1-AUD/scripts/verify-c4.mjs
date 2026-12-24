// Independent read-only audit verification for C4 (PF-SCHED-MVP1-AUD).
// Store journal CAS/idempotency/corruption, stale-lease recovery, OP-008 lock, bridge modes,
// manual-bridge outbox + idempotent feedback, no fake agent-runs.jsonl.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync, chmodSync, rmSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync, spawn } from 'node:child_process';

const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-aud';
const CLI = join(WT, 'src/cli.ts');
const STORE_MOD = join(WT, 'src/core/scheduler-store.ts');
const BRIDGE_MOD = join(WT, 'src/core/scheduler-bridge.ts');
const NOW = '2026-12-24T00:00:00.000Z';
const store = await import(pathToFileURL(STORE_MOD).href);
const bridge = await import(pathToFileURL(BRIDGE_MOD).href);
const out = { pass: 0, fail: 0, checks: [] };
function check(id, ok, detail) { out.checks.push({ id, ok: !!ok, detail }); if (ok) out.pass++; else out.fail++; }
const sha = (b) => createHash('sha256').update(b).digest('hex');
function snap(root) {
  const o = {};
  if (!existsSync(root)) return o;
  const walk = (d, rel) => { for (const n of readdirSync(d).sort()) { const abs = join(d, n); const ch = rel === '' ? n : rel + '/' + n; const st = statSync(abs); if (st.isDirectory()) { o[ch + '/'] = 'dir'; walk(abs, ch); } else o[ch] = sha(readFileSync(abs)); } };
  walk(root, '');
  return o;
}
function run(args) {
  const p = spawnSync(process.execPath, [CLI, ...args], { cwd: WT, encoding: 'utf8', timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return { status: p.status, stdout: p.stdout ?? '', stderr: p.stderr ?? '' };
}
const pj = (res) => { try { return JSON.parse(res.stdout); } catch { return null; } };
function git(repo, args) {
  const p = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'aud', GIT_AUTHOR_EMAIL: 'aud@example.invalid', GIT_COMMITTER_NAME: 'aud', GIT_COMMITTER_EMAIL: 'aud@example.invalid' } });
  if (p.status !== 0) throw new Error('git failed: ' + p.stderr);
  return p.stdout.trim();
}
const tmpRoot = mkdtempSync(join(tmpdir(), 'pf-aud-c4-'));
const path = (n) => join(tmpRoot, n);
function writeJson(name, value) { const p = path(name); writeFileSync(p, JSON.stringify(value, null, 2) + '\n'); return p; }
function initStore(stateDir) {
  return store.initSchedulerStore({ stateDir, repoDir: path('repo'), projectKey: 'aud-project', config: { maxParallelBuilders: 2 }, now: NOW });
}
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// ---------- A. journal CAS / idempotency / conflict / corrupt tail ----------
{
  const sd = path('state-cas'); initStore(sd);
  const s1 = store.openSchedulerStore(sd);
  const a1 = s1.appendEvent({ eventId: 'e1', type: 'aud_test', at: NOW, payload: { a: 1, b: 2 }, expectedStateVersion: 0 });
  check('C4-cas-append', a1.action === 'appended' && a1.stateVersion === 1, 'action=' + a1.action + ' version=' + a1.stateVersion);
  const bytesBefore = readFileSync(join(sd, 'sched-events.jsonl'));
  // same eventId + same canonical payload (different key order) -> idempotent, no rewrite
  const a2 = s1.appendEvent({ eventId: 'e1', type: 'aud_test', at: NOW, payload: { b: 2, a: 1 }, expectedStateVersion: 99 });
  const bytesAfter = readFileSync(join(sd, 'sched-events.jsonl'));
  check('C4-idempotent-canonical-payload', a2.action === 'idempotent' && a2.stateVersion === 1 && Buffer.compare(bytesBefore, bytesAfter) === 0, 'action=' + a2.action + ' version=' + a2.stateVersion + ' bytesEqual=' + (Buffer.compare(bytesBefore, bytesAfter) === 0));
  let evConflict = null;
  try { s1.appendEvent({ eventId: 'e1', type: 'aud_test', at: NOW, payload: { a: 1, b: 3 }, expectedStateVersion: 1 }); } catch (e) { evConflict = e.code; }
  check('C4-event-conflict-different-payload', evConflict === 'EVENT_CONFLICT', 'error=' + evConflict);
  let casConflict = null;
  try { s1.appendEvent({ eventId: 'e2', type: 'aud_test', at: NOW, payload: { x: 1 }, expectedStateVersion: 0 }); } catch (e) { casConflict = e.code; }
  check('C4-cas-conflict-stale-version', casConflict === 'CAS_CONFLICT', 'error=' + casConflict);
  let evConflict2 = null;
  try { s1.appendEvent({ eventId: 'e1', type: 'aud_test_changed_type', at: NOW, payload: { a: 1, b: 2 }, expectedStateVersion: 1 }); } catch (e) { evConflict2 = e.code; }
  check('C4-idempotency-ignores-type-only-change', evConflict2 === null, 'same eventId+payload with different type => no conflict=' + String(evConflict2));
  // truncated tail -> CORRUPT_JOURNAL with line number
  const jp = join(sd, 'sched-events.jsonl');
  appendFileSync(jp, '{"schemaVersion":1,"eventId":"truncated"');
  let corrupt = null;
  try { s1.readEvents(); } catch (e) { corrupt = { code: e.code, lineNumber: e.lineNumber, message: String(e.message).slice(0, 160) }; }
  check('C4-corrupt-tail-line-number', corrupt?.code === 'CORRUPT_JOURNAL' && corrupt?.lineNumber === 2, JSON.stringify(corrupt));
  // CLI status on corrupt journal -> exit 2, clean JSON error, no stack
  const st = run(['sched', 'status', '--state-dir=' + sd, '--json']);
  const stj = pj(st);
  check('C4-corrupt-journal-cli-exit2', st.status === 2 && stj?.error?.code === 'CORRUPT_JOURNAL' && st.stderr === '' && !/\n\s+at /u.test(st.stdout), 'exit=' + st.status + ' error=' + JSON.stringify(stj?.error) + ' stderr_empty=' + (st.stderr === ''));
}

// ---------- A2. multi-process concurrent appendEvent CAS contention ----------
{
  const sd = path('state-multiproc'); initStore(sd);
  const workerPath = path('cas-worker.mjs');
  writeFileSync(workerPath, `import { pathToFileURL } from 'node:url';
const [modPath, stateDir, workerId, now, mode] = process.argv.slice(2);
const { openSchedulerStore } = await import(pathToFileURL(modPath).href);
const store = openSchedulerStore(stateDir);
let attempts = 0, last = null;
for (let i = 0; i < 200; i++) {
  attempts++;
  const events = store.readEvents();
  const cur = events.length === 0 ? 0 : events[events.length - 1].stateVersion;
  try {
    const r = store.appendEvent({ eventId: 'cas-' + workerId, type: 'aud_concurrent', at: now, payload: { worker: workerId }, expectedStateVersion: mode === 'retry' ? cur : 0 });
    process.stdout.write(JSON.stringify({ ok: true, workerId, action: r.action, version: r.stateVersion, attempts }) + '\\n');
    process.exit(0);
  } catch (e) {
    last = e.code;
    if (mode === 'retry' && e.code === 'CAS_CONFLICT') continue;
    break;
  }
}
process.stdout.write(JSON.stringify({ ok: false, workerId, error: last, attempts }) + '\\n');
process.exit(1);
`);
  const spawnWorker = (id, mode) => new Promise((resolve) => {
    const p = spawn(process.execPath, [workerPath, STORE_MOD, sd, id, NOW, mode], { stdio: ['ignore', 'pipe', 'pipe'] });
    let so = '', se = '';
    p.stdout.on('data', (d) => { so += d; }); p.stderr.on('data', (d) => { se += d; });
    p.on('close', (code) => { let j = null; try { j = JSON.parse(so.trim().split('\n').pop()); } catch {} resolve({ code, j, so, se }); });
  });
  // first: all expect version 0 -> exactly one succeeds, rest CAS_CONFLICT
  const oneShot = await Promise.all(['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'].map((id) => spawnWorker(id, 'once')));
  const winners = oneShot.filter((r) => r.code === 0 && r.j?.ok === true);
  const losers = oneShot.filter((r) => r.code === 1 && r.j?.error === 'CAS_CONFLICT');
  check('C4-multiproc-cas-one-winner', winners.length === 1 && losers.length === 7, 'winners=' + winners.length + ' CAS_CONFLICT=' + losers.length + ' stderr=' + oneShot.map((r) => r.se.slice(0, 80)).join('|'));
  const sd2 = path('state-multiproc2'); initStore(sd2);
  const retryWorkers = await Promise.all(['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'].map((id) => new Promise((resolve) => {
    const p = spawn(process.execPath, [workerPath, STORE_MOD, sd2, id, NOW, 'retry'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let so = '', se = ''; p.stdout.on('data', (d) => { so += d; }); p.stderr.on('data', (d) => { se += d; });
    p.on('close', (code) => { let j = null; try { j = JSON.parse(so.trim().split('\n').pop()); } catch {} resolve({ code, j, so, se }); });
  })));
  const evs = store.openSchedulerStore(sd2).readEvents();
  const versions = evs.map((e) => e.stateVersion);
  const workers = evs.map((e) => e.payload.worker).sort();
  check('C4-multiproc-cas-retry-all-recorded', retryWorkers.every((r) => r.code === 0) && evs.length === 8 && JSON.stringify(versions) === JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8]) && JSON.stringify(workers) === JSON.stringify(['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']) && new Set(evs.map((e) => e.eventId)).size === 8,
    'codes=' + JSON.stringify(retryWorkers.map((r) => r.code)) + ' versions=' + JSON.stringify(versions) + ' workers=' + JSON.stringify(workers));
  console.log('[multiproc] one-shot winners=' + JSON.stringify(winners.map((w) => w.j)) + ' retry attempts=' + JSON.stringify(retryWorkers.map((r) => r.j?.attempts)));
}

// ---------- B. OP-008 full-check.lock ----------
{
  const sd = path('state-lock'); initStore(sd);
  const lockPath = join(sd, 'locks', 'full-check.lock');
  const uid = process.getuid();
  const nowMs = Date.now();
  const handle = store.acquireFullCheckSlot({ stateDir: sd, ownerId: 'aud-owner', taskId: 'AUD', nowMs, probeActiveTestProcs: () => [] });
  const modeBits = statSync(lockPath).mode & 0o777;
  check('C4-lock-mode-0600', modeBits === 0o600, 'mode=' + modeBits.toString(8));
  const rec = JSON.parse(readFileSync(lockPath, 'utf8'));
  check('C4-lock-record', rec.pid === process.pid && rec.uid === uid && rec.token === handle.record.token && rec.schemaVersion === 1, 'pid=' + rec.pid + ' uid=' + rec.uid);
  // second process blocked while parent holds
  const tryLockWorker = path('trylock.mjs');
  writeFileSync(tryLockWorker, `import { pathToFileURL } from 'node:url';
const [modPath, stateDir, uid] = process.argv.slice(2);
const { acquireFullCheckSlot } = await import(pathToFileURL(modPath).href);
try {
  const h = acquireFullCheckSlot({ stateDir, ownerId: 'child', taskId: 'CHILD', nowMs: Number(uid), probeActiveTestProcs: () => [] });
  process.stdout.write(JSON.stringify({ ok: true, pid: h.record.pid }) + '\\n');
  process.exit(0);
} catch (e) {
  process.stdout.write(JSON.stringify({ ok: false, code: e.code, message: String(e.message).slice(0, 200) }) + '\\n');
  process.exit(1);
}
`);
  const childTry = spawnSync(process.execPath, [tryLockWorker, STORE_MOD, sd, String(Date.now())], { encoding: 'utf8' });
  let childJ = null; try { childJ = JSON.parse(childTry.stdout.trim()); } catch {}
  check('C4-lock-two-process-mutual-exclusion', childTry.status === 1 && childJ?.ok === false && childJ?.code === 'FULL_CHECK_CONTENDED', 'childExit=' + childTry.status + ' child=' + JSON.stringify(childJ));
  // wrong token must not delete the lock
  const wrongHandle = { ...handle, record: { ...handle.record, token: 'wrong-token' } };
  const wrongRelease = store.releaseFullCheckSlot(wrongHandle);
  check('C4-lock-wrong-token-not-deleted', wrongRelease.released === false && wrongRelease.reason === 'token_mismatch' && existsSync(lockPath), JSON.stringify(wrongRelease));
  // corrupt lock is not deleted and acquire refuses
  const corruptBytes = '{not-json';
  writeFileSync(lockPath, corruptBytes);
  let corruptAcq = null;
  try { store.acquireFullCheckSlot({ stateDir: sd, ownerId: 'aud-owner', taskId: 'AUD', nowMs: Date.now(), probeActiveTestProcs: () => [] }); } catch (e) { corruptAcq = e.code; }
  check('C4-lock-corrupt-not-deleted', corruptAcq === 'FULL_CHECK_LOCK_CORRUPT' && readFileSync(lockPath, 'utf8') === corruptBytes, 'error=' + corruptAcq + ' fileStillCorrupt=' + (readFileSync(lockPath, 'utf8') === corruptBytes));
  rmSync(lockPath);
  // stale reclaim rules: same uid + dead pid + age >= 300000
  function mkRec(over = {}) {
    return { schemaVersion: 1, pid: 999999, uid, ownerId: 'dead-owner', taskId: 'OLD', token: 'stale-token', acquiredAt: new Date(nowMs - 300001).toISOString(), ...over };
  }
  function tryAcq(over, isAlive, at = nowMs) {
    writeFileSync(lockPath, JSON.stringify(mkRec(over)) + '\n');
    try { const h = store.acquireFullCheckSlot({ stateDir: sd, ownerId: 'aud-new', taskId: 'NEW', nowMs: at, isPidAlive: isAlive, probeActiveTestProcs: () => [] }); return { ok: true, reclaimed: h.reclaimedStale !== null, handle: h }; }
    catch (e) { return { ok: false, code: e.code }; }
  }
  const reclaimed = tryAcq({}, () => false);
  check('C4-lock-stale-eligible-reclaimed', reclaimed.ok === true && reclaimed.reclaimed === true && JSON.parse(readFileSync(lockPath, 'utf8')).ownerId === 'aud-new', JSON.stringify({ ok: reclaimed.ok, reclaimed: reclaimed.reclaimed }));
  store.releaseFullCheckSlot(reclaimed.handle);
  const fresh = tryAcq({ acquiredAt: new Date(nowMs - 299999).toISOString() }, () => false);
  check('C4-lock-stale-fresh-299999-blocked', fresh.ok === false && fresh.code === 'FULL_CHECK_CONTENDED', JSON.stringify(fresh));
  rmSync(lockPath);
  const aliveOld = tryAcq({}, () => true);
  check('C4-lock-alive-old-blocked', aliveOld.ok === false && aliveOld.code === 'FULL_CHECK_CONTENDED', JSON.stringify({ ok: aliveOld.ok, code: aliveOld.code }));
  rmSync(lockPath);
  const otherUid = tryAcq({ uid: uid + 1 }, () => false);
  check('C4-lock-other-uid-dead-blocked', otherUid.ok === false && otherUid.code === 'FULL_CHECK_CONTENDED', JSON.stringify({ ok: otherUid.ok, code: otherUid.code }));
  rmSync(lockPath);
  const boundary = tryAcq({ acquiredAt: new Date(nowMs - 300000).toISOString() }, () => false);
  check('C4-lock-stale-boundary-300000-reclaimed', boundary.ok === true && boundary.reclaimed === true, JSON.stringify({ ok: boundary.ok, reclaimed: boundary.reclaimed }));
  store.releaseFullCheckSlot(boundary.handle);
  // after release a child process can acquire
  const childTry2 = spawnSync(process.execPath, [tryLockWorker, STORE_MOD, sd, String(Date.now())], { encoding: 'utf8' });
  let childJ2 = null; try { childJ2 = JSON.parse(childTry2.stdout.trim()); } catch {}
  check('C4-lock-after-release-child-acquires', childTry2.status === 0 && childJ2?.ok === true && childJ2?.pid !== process.pid, 'childExit=' + childTry2.status + ' child=' + JSON.stringify(childJ2));
  console.log('[lock] mode=' + modeBits.toString(8) + ' childBlocked=' + JSON.stringify(childJ) + ' childAcquired=' + JSON.stringify(childJ2));
}

// ---------- C. bridge-command sync / async / unnamed / forbidden port ----------
function makeEnvelope(dispatchId = 'dispatch-aud-1') {
  return {
    schemaVersion: 1, protocol: 'pf-sched-bridge.v1', dispatchId, batchId: 'batch-aud', taskId: 'B1', role: 'builder', readOnly: false,
    workdir: path('repo'), setupCommit: 'a'.repeat(40), taskPath: 'docs/engineering/tasks/B1.task.json', bookPath: 'docs/engineering/tasks/任务书-B1.md',
    promptPath: path('prompt.md'), promptSha256: 'b'.repeat(64), receiptPath: 'docs/engineering/tasks/交付-B1.md', profile: 'builder',
    modelHint: 'm-builder-a', resumeSessionId: null, timeoutMs: 20000, maxFullCheckExclusive: false,
  };
}
{
  const envp = makeEnvelope('dispatch-aud-1');
  const okOutcome = { schemaVersion: 1, dispatchId: 'dispatch-aud-1', transport: 'bridge-command', executorLabel: 'aud-bridge', modelServed: 'm-builder-a', sessionId: 'sess-1', exitCode: 0, signal: '', timedOut: false, failureKind: 'none', stdoutSnippet: 'ok', stderrSnippet: '', receiptPresent: true, deliveryCommit: null, usage: { elapsedMs: 1, tokens: 2, turns: 1 } };
  const syncScript = path('bridge-sync.cjs');
  writeFileSync(syncScript, `const fs = require('node:fs');
const env = JSON.parse(fs.readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify({ schemaVersion: 1, protocol: 'pf-sched-bridge.v1', dispatchId: env.dispatchId, accepted: true, mode: 'sync', outcome: { schemaVersion: 1, dispatchId: env.dispatchId, transport: 'bridge-command', executorLabel: 'aud-bridge', modelServed: 'm-builder-a', sessionId: 'sess-1', exitCode: 0, signal: '', timedOut: false, failureKind: 'none', stdoutSnippet: 'ok', stderrSnippet: '', receiptPresent: true, deliveryCommit: null, usage: { elapsedMs: 1, tokens: 2, turns: 1 } } }) + '\\n');
`);
  const syncRes = bridge.runBridgeCommand({ bridgeCmd: JSON.stringify(process.execPath) + ' ' + JSON.stringify(syncScript), envelope: envp, env: {} });
  check('C4-bridge-sync-outcome', syncRes.status === 'sync_outcome' && syncRes.outcome.exitCode === 0 && syncRes.outcome.failureKind === 'none' && syncRes.outcome.transport === 'bridge-command' && syncRes.outcome.dispatchId === envp.dispatchId, 'status=' + syncRes.status);
  const asyncScript = path('bridge-async.cjs');
  writeFileSync(asyncScript, `const fs = require('node:fs');
const env = JSON.parse(fs.readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify({ schemaVersion: 1, protocol: 'pf-sched-bridge.v1', dispatchId: env.dispatchId, accepted: true, mode: 'async', sessionRef: 'sess-async-9' }) + '\\n');
`);
  const asyncRes = bridge.runBridgeCommand({ bridgeCmd: JSON.stringify(process.execPath) + ' ' + JSON.stringify(asyncScript), envelope: envp, env: {} });
  check('C4-bridge-async-accepted', asyncRes.status === 'async_accepted' && asyncRes.sessionRef === 'sess-async-9', 'status=' + asyncRes.status + ' sessionRef=' + asyncRes.sessionRef);
  const unnamed = bridge.runBridgeCommand({ envelope: envp, env: {} });
  check('C4-bridge-unnamed-blocked-failclosed', unnamed.status === 'blocked' && unnamed.outcome.failureKind === 'bridge_blocked' && unnamed.outcome.exitCode === null, 'status=' + unnamed.status + ' failureKind=' + unnamed.outcome.failureKind);
  let portErr = null;
  try { bridge.runBridgeCommand({ bridgeCmd: 'node bridge.js 8787', envelope: envp, env: {} }); } catch (e) { portErr = e.code; }
  let portErr2 = null;
  try { bridge.runBridgeCommand({ bridgeCmd: 'node bridge.js --port=8812', envelope: envp, env: {} }); } catch (e) { portErr2 = e.code; }
  check('C4-bridge-forbidden-ports-rejected', portErr === 'FORBIDDEN_BRIDGE_PORT' && portErr2 === 'FORBIDDEN_BRIDGE_PORT', '8787=' + portErr + ' 8812=' + portErr2);
  let unsafeEnvelope = null;
  try { bridge.validateDispatchEnvelope({ ...envp, role: 'auditor', readOnly: false }); } catch (e) { unsafeEnvelope = e.code; }
  check('C4-bridge-envelope-auditor-readonly-required', unsafeEnvelope === 'INVALID_ENVELOPE', 'error=' + unsafeEnvelope);
  // bridge never writes agent-runs.jsonl
  check('C4-bridge-no-agent-runs-jsonl', !existsSync(path('repo/docs/engineering/evidence/agent-runs.jsonl')) && !existsSync(path('agent-runs.jsonl')), 'no agent-runs.jsonl created');
}

// ---------- D. manual-bridge CLI fixture: outbox, idempotent feedback, no fake ledger, activePolls 0 ----------
function makeCliFixture() {
  const root = mkdtempSync(join(tmpdir(), 'pf-aud-c4-cli-'));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  writeFileSync(join(repo, 'README.md'), 'audit fixture\n');
  writeFileSync(join(repo, 'src', 'b1.ts'), 'export const x = 1;\n');
  git(repo, ['init', '--quiet']);
  git(repo, ['config', 'user.name', 'Audit Fixture']);
  git(repo, ['config', 'user.email', 'audit@example.invalid']);
  git(repo, ['add', '-A']); git(repo, ['commit', '--quiet', '-m', 'base']);
  const base = git(repo, ['rev-parse', 'HEAD']);
  const defs = [{ id: 'B1', role: 'builder', depends: [], allowed: ['src/b1.ts'] }, { id: 'A1', role: 'auditor', depends: ['B1'], allowed: [] }];
  for (const d of defs) {
    writeFileSync(join(repo, 'docs/engineering/tasks', d.id + '.task.json'), JSON.stringify({ id: d.id, title: 'Task ' + d.id, plan_version: 1, role: d.role, objective: 'fixture', criteria: [{ id: 'C1', statement: 'fixture' }], reviewer: 'lead', read_only: d.role === 'auditor', depends_on_steps: d.depends, allowed_paths: [...d.allowed, 'docs/engineering/tasks/交付-' + d.id + '.md', 'docs/engineering/evidence/' + d.id + '/**'], forbidden_paths: [], repo: { path: repo, head: base }, experience: { note: 'searched' }, doc_impact: { note: 'none' }, delivery: { requireCommit: false, checkReturn: false } }, null, 2) + '\n');
  }
  const planRel = 'docs/engineering/plans/aud/plan.md';
  mkdirSync(join(repo, dirname(planRel)), { recursive: true });
  writeFileSync(join(repo, planRel), ['# plan', '', '- docs/engineering/tasks/B1.task.json', '- docs/engineering/tasks/A1.task.json', ''].join('\n'));
  const modelsPath = join(repo, 'models.json');
  writeFileSync(modelsPath, JSON.stringify({ schemaVersion: 1, executors: { 'exec-builder': { command: [process.execPath, '-e', 'process.exit(0)'] }, 'exec-auditor': { command: [process.execPath, '-e', 'process.exit(0)'], readOnly: true } }, models: { 'm-builder-a': { executor: 'exec-builder', model: 'm-builder-a' }, 'm-auditor': { executor: 'exec-auditor', model: 'mock-auditor' } }, profiles: { builder: { prefer: ['m-builder-a'] }, auditor: { prefer: ['m-auditor'] } }, roles: { builder: 'builder', ops: 'builder', auditor: 'auditor', reviewer: 'auditor' }, retry: { maxAttempts: 1 } }, null, 2) + '\n');
  git(repo, ['add', '-A']); git(repo, ['commit', '--quiet', '-m', 'tasks']);
  const setupCommit = git(repo, ['rev-parse', 'HEAD']);
  const manifest = { schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId: 'batch-manual', origin: 'lead-after-owner-discussion', approvalRef: 'APR-AUD', approvedPlanSha256: sha(readFileSync(join(repo, planRel))), setupCommit, planPath: planRel, taskIds: ['B1', 'A1'], auditPairs: [{ auditorTaskId: 'A1', targetTaskIds: ['B1'] }] };
  const manifestPath = join(root, 'manifest.json'); writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const stateDir = join(root, 'state');
  const init = run(['sched', 'init', '--state-dir=' + stateDir, '--repo=' + repo, '--models=' + modelsPath, '--now=' + NOW, '--json']);
  const enq = run(['sched', 'enqueue', '--state-dir=' + stateDir, '--manifest=' + manifestPath, '--now=' + NOW, '--json']);
  return { root, repo, stateDir, init, enq, setupCommit };
}
{
  const env = makeCliFixture();
  check('C4-manual-init-enqueue', env.init.status === 0 && env.enq.status === 0, 'init=' + env.init.status + ' enqueue=' + env.enq.status);
  const beforeState = snap(env.stateDir); const beforeRepo = snap(env.repo);
  const tick = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const tj = pj(tick);
  const disp = tj?.dispatched?.[0];
  check('C4-manual-tick-outbox', tick.status === 0 && !!disp?.dispatchId && tj?.activePolls === 0, 'exit=' + tick.status + ' dispatch=' + disp?.dispatchId + ' activePolls=' + tj?.activePolls);
  const outboxPath = join(env.stateDir, 'outbox', 'dispatch-' + disp.dispatchId + '.json');
  const ob = existsSync(outboxPath) ? JSON.parse(readFileSync(outboxPath, 'utf8')) : null;
  check('C4-manual-outbox-envelope', ob !== null && ob.dispatchId === disp.dispatchId && ob.protocol === 'pf-sched-bridge.v1' && ob.role === 'builder' && ob.readOnly === false && ob.setupCommit === env.setupCommit, 'outbox=' + outboxPath);
  const noLedger = [];
  (function walk(d) { for (const n of readdirSync(d, { withFileTypes: true })) { if (n.name === '.git') continue; const abs = join(d, n.name); if (n.isDirectory()) walk(abs); else if (n.name === 'agent-runs.jsonl') noLedger.push(abs); } })(env.repo);
  check('C4-manual-no-fake-agent-runs-jsonl', noLedger.length === 0 && !existsSync(join(env.stateDir, 'agent-runs.jsonl')), 'found=' + JSON.stringify(noLedger));
  // recovery: dead pid (the exited manual-bridge tick child) -> claim_revoked, process_reaped, worktree_frozen, late quarantine
  const recDry = run(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const rdj = pj(recDry);
  const beforeRecover = snap(env.stateDir);
  check('C4-recover-dryrun-reports-reclaim', recDry.status === 0 && rdj?.dryRun === true && (rdj?.reclaimed ?? []).length === 1 && (rdj?.quarantined ?? []).length === 1, 'exit=' + recDry.status + ' reclaimed=' + JSON.stringify(rdj?.reclaimed) + ' quarantined=' + JSON.stringify((rdj?.quarantined ?? []).map((q) => q.dispatchId)));
  check('C4-recover-dryrun-zero-write', JSON.stringify(snap(env.stateDir)) === JSON.stringify(beforeRecover), 'state unchanged after recover --dry-run');
  const rec = run(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--json']);
  const recj = pj(rec);
  const evs = readFileSync(join(env.stateDir, 'sched-events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const lastTypes = evs.slice(-4).map((e) => e.type);
  check('C4-recover-events-order', rec.status === 0 && JSON.stringify(lastTypes) === JSON.stringify(['claim_revoked', 'process_reaped', 'worktree_frozen', 'late_artifact_quarantined']), 'exit=' + rec.status + ' last4=' + JSON.stringify(lastTypes));
  const stAfter = pj(run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']));
  const b1 = (stAfter?.tasks ?? []).find((t) => t.id === 'B1');
  check('C4-recover-quarantines-late-output', b1?.status === 'admitted' && (b1?.quarantinedDispatches ?? []).includes(disp.dispatchId) && (stAfter?.activeClaims ?? []).length === 0, 'B1=' + b1?.status + ' quarantined=' + JSON.stringify(b1?.quarantinedDispatches));
  // late feedback for quarantined dispatch is rejected and writes nothing
  const beforeLate = snap(env.stateDir);
  const latePath = join(env.root, 'fb-late.json'); writeFileSync(latePath, JSON.stringify({ eventId: 'aud-fb-late', taskId: 'B1', dispatchId: disp.dispatchId, role: 'builder', exitCode: 0, deliveryCommit: env.setupCommit, mechanicalCheck: { ok: true, findings: [] } }) + '\n');
  const late = run(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + latePath, '--now=' + NOW, '--json']); const latej = pj(late);
  check('C4-recover-late-feedback-rejected', late.status === 1 && latej?.error?.code === 'FEEDBACK_REJECTED' && JSON.stringify(snap(env.stateDir)) === JSON.stringify(beforeLate), 'exit=' + late.status + ' error=' + JSON.stringify(latej?.error));
  // after recovery a new manual tick gets a new dispatch; then idempotent feedback backfill
  const tick2 = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const t2j = pj(tick2);
  const disp2 = t2j?.dispatched?.[0]?.dispatchId;
  check('C4-manual-second-tick-after-recover', tick2.status === 0 && !!disp2 && disp2 !== disp.dispatchId && t2j?.activePolls === 0, 'exit=' + tick2.status + ' newDispatch=' + disp2);
  const evt = { eventId: 'aud-fb-1', taskId: 'B1', dispatchId: disp2, role: 'builder', exitCode: 1, stderrSnippet: 'authentication failed' };
  const fbPath = join(env.root, 'fb.json'); writeFileSync(fbPath, JSON.stringify(evt) + '\n');
  const f1 = run(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + fbPath, '--now=' + NOW, '--json']);
  const f1j = pj(f1);
  const journal1 = readFileSync(join(env.stateDir, 'sched-events.jsonl'));
  const s1 = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']); const s1j = pj(s1);
  const f2 = run(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + fbPath, '--now=' + NOW, '--json']);
  const f2j = pj(f2);
  const journal2 = readFileSync(join(env.stateDir, 'sched-events.jsonl'));
  const s2 = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']); const s2j = pj(s2);
  check('C4-feedback-first-auth-escalates', f1.status === 0 && f1j?.routingDecision?.feedbackKind === 'auth_failed' && f1j?.routingDecision?.switchModelTo === null && f1j?.taskState?.status === 'escalated_user', 'exit=' + f1.status + ' kind=' + f1j?.routingDecision?.feedbackKind + ' next=' + f1j?.taskState?.status);
  check('C4-feedback-idempotent-same-event-no-rewrite', f2.status === 0 && f2j?.ok === true && f2j?.action === 'idempotent' && Buffer.compare(journal1, journal2) === 0 && s1j.stateVersion === s2j.stateVersion, 'exit=' + f2.status + ' action=' + f2j?.action + ' versions=' + s1j?.stateVersion + '/' + s2j?.stateVersion + ' journalEqual=' + (Buffer.compare(journal1, journal2) === 0));
  writeFileSync(fbPath, JSON.stringify({ ...evt, stderrSnippet: 'HTTP 429 rate limit exceeded' }) + '\n');
  const f3 = run(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + fbPath, '--now=' + NOW, '--json']);
  const f3j = pj(f3);
  check('C4-feedback-same-event-different-payload-conflicts', f3.status === 2 && f3j?.error?.code === 'EVENT_CONFLICT' && f3.stderr === '', 'exit=' + f3.status + ' error=' + JSON.stringify(f3j?.error));
  const s3 = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']); const s3j = pj(s3);
  check('C4-feedback-conflict-no-state-change', s3j.stateVersion === s2j.stateVersion, 'version=' + s3j.stateVersion);
  // activePolls always 0; never a daemon process
  check('C4-activePolls-zero', tj?.activePolls === 0 && f1j?.activePolls === 0 && s3j?.activePolls === 0, 'tick=' + tj?.activePolls + ' feedback=' + f1j?.activePolls + ' status=' + s3j?.activePolls);
}

console.log(JSON.stringify({ pass: out.pass, fail: out.fail, checks: out.checks }, null, 2));
process.exitCode = out.fail === 0 ? 0 : 1;
