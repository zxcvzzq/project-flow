// Auditor-built supervisor demo: REAL detached child process groups, REAL temp
// git trees, injected fake clock, injected memory/file RunStore, and an
// EXPLICIT RecordingSink test double (no DSH receiver, no real ledger).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeClock, createMemoryStore, createFileStore } from '/Applications/My_everything/dsh/project-flow-routing-02b1-aud/src/core/managed-job.ts';
import { JobSupervisor } from '/Applications/My_everything/dsh/project-flow-routing-02b1-aud/src/commands/job-supervisor.ts';

// keep-alive: detached+unref'd children can leave the bare script's event loop
// empty while an exit promise is pending (node exit 13). node --test does not
// have this problem; this is a demo-harness concern, not an implementation one.
const keepAlive = setInterval(() => {}, 1000);
const T0 = Date.parse('2026-01-06T00:00:00Z');
const TASK = 'AUD-SUP-TASK';
const RECEIPT_REL = 'docs/engineering/tasks/交付-AUD-SUP-TASK.md';
const results = [];
const allPids = [];
function git(dir, args) { return execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim(); }
function initRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'aud-sup-'));
  git(dir, ['init', '--quiet']); git(dir, ['config', 'user.name', 'AUD']); git(dir, ['config', 'user.email', 'aud@example.invalid']);
  writeFileSync(join(dir, 'base.txt'), 'base\n'); git(dir, ['add', 'base.txt']); git(dir, ['commit', '--quiet', '-m', 'base']);
  return { dir, base: git(dir, ['rev-parse', 'HEAD']) };
}
function receiptText() {
  return ['---','title: 交付-AUD-SUP-TASK 审计演示回执','doc_type: delivery_receipt','status: DONE','owner: aud-demo','last_verified: 2026-01-06',`verified_against: ${'0'.repeat(40)}`,'---','',`# ${TASK} done`,''].join('\n');
}
const WRITE_RECEIPT = `const fs=require("fs"),p=require("path");const d=p.join(process.cwd(),"docs/engineering/tasks");fs.mkdirSync(d,{recursive:true});fs.writeFileSync(p.join(d,${JSON.stringify('交付-AUD-SUP-TASK.md')}),${JSON.stringify(receiptText())});setTimeout(()=>process.exit(0),40);`;
const SPINNER = "require('child_process').spawn('sleep',['600']);setTimeout(()=>{},600000);";
class RecordingSink { constructor(){this.sent=[];} deliver(n){ this.sent.push(n); return true; } } // TEST DOUBLE, explicit
function makePlan(dir, base, stateDir, o = {}) {
  return { runId: o.runId ?? `RUN-AUD-${Math.random().toString(36).slice(2,8)}`, taskId: TASK, projectKey: 'syn-pk-aud',
    setupSha: base, baseSha: base, chain: o.chain ?? ['aud-primary','aud-fallback'], minutes: o.minutes ?? 30,
    extensionMinutes: o.extensionMinutes ?? 15, totalBudgetMinutes: o.budget ?? 60, receiptPath: RECEIPT_REL,
    allowedPaths: [RECEIPT_REL], forbiddenPaths: [], requireCommit: false, checkReturn: false, criteriaIds: ['M1'],
    stateDir, scriptFor: o.script ?? (() => 'process.exit(0);') };
}
function harness(o = {}) {
  const { dir, base } = initRepo();
  const stateDir = mkdtempSync(join(tmpdir(), 'aud-sup-state-'));
  const clock = createFakeClock(T0);
  const store = o.fileStore ? createFileStore(join(stateDir, 'ledger'), { failCommitAt: o.failCommitAt }) : createMemoryStore(o.failCommitAt);
  const sink = new RecordingSink();
  const plan = makePlan(dir, base, stateDir, o);
  const spawns = [];
  const sup = new JobSupervisor({ dir, clock, store, sink, plan, onLaunch: (pid) => { spawns.push(pid); allPids.push(pid); }, reapOverride: o.reapOverride });
  return { dir, base, stateDir, clock, store, sink, plan, spawns, sup,
    cleanup: () => { rmSync(dir, { recursive: true, force: true }); rmSync(stateDir, { recursive: true, force: true }); } };
}
async function scenario(name, fn) {
  try { await fn(); results.push(`PASS ${name}`); }
  catch (e) { results.push(`FAIL ${name}: ${e.message}`); }
}
const groupGone = (pid) => { try { process.kill(-pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; } };

await scenario('M1 accept-only: queued, 0 launches, 0 notifications, delivered=null', async () => {
  const h = harness(); try {
    assert.equal(h.sup.accept().ok, true);
    const p = h.sup.projection();
    assert.equal(p.state, 'queued'); assert.equal(p.counts.outerDispatches, 1);
    assert.equal(p.counts.launches, 0); assert.equal(h.spawns.length, 0);
    assert.equal(h.sink.sent.length, 0); assert.equal(p.delivery.delivered, null);
  } finally { h.cleanup(); }
});

await scenario('M2 early exit 0 + own receipt: succeeded, 0 deadline checks, 1 terminal notification; ACK no version bump', async () => {
  const h = harness({ script: () => WRITE_RECEIPT }); try {
    h.sup.accept(); await h.sup.launchAttempt(); await h.sup.settle();
    const p = h.sup.projection();
    assert.equal(p.state, 'succeeded'); assert.equal(p.delivery.ok, true);
    assert.equal(p.counts.deadlineDecisions, 0); assert.equal(p.counts.progressSnapshots, 0);
    assert.equal(h.sink.sent.length, 1); assert.equal(h.sink.sent[0].kind, 'terminal');
    const v = p.stateVersion; h.sup.ackNotification(p.notifications[0].eventId);
    const q = h.sup.projection();
    assert.equal(q.counts.acks, 1); assert.equal(q.notifications[0].state, 'acked'); assert.equal(q.stateVersion, v);
  } finally { h.cleanup(); }
});

await scenario('M1 real exit 0 WITHOUT receipt: missing_receipt, needs_assignment, fallback NOT started', async () => {
  const h = harness({ script: () => 'process.exit(0);' }); try {
    h.sup.accept(); await h.sup.launchAttempt(); await h.sup.settle();
    const p = h.sup.projection();
    assert.equal(p.state, 'needs_assignment'); assert.equal(p.needsAssignmentReason, 'delivery_failed:missing_receipt');
    assert.equal(p.delivery.delivered, false); assert.equal(p.delivery.failure, 'missing_receipt');
    assert.equal(p.counts.launches, 1); assert.equal(h.spawns.length, 1);
    assert.equal(h.sink.sent.length, 1); assert.equal(h.sink.sent[0].kind, 'intervention');
    const again = await h.sup.launchAttempt();
    assert.equal(again.ok, false); assert.equal(h.spawns.length, 1, 'no auto redispatch');
  } finally { h.cleanup(); }
});

await scenario('M3 no-progress soft deadline: revoke -> REAL group reap (ESRCH) -> freeze 11 keys -> new worktree -> late quarantine', async () => {
  const h = harness({ script: (a) => a === 1 ? SPINNER : WRITE_RECEIPT }); try {
    writeFileSync(join(h.dir, 'staged.txt'), 'v1\n'); git(h.dir, ['add', 'staged.txt']);
    writeFileSync(join(h.dir, 'staged.txt'), 'v2\n');
    writeFileSync(join(h.dir, 'untracked.log'), 'partial output\n');
    h.sup.accept(); const l1 = await h.sup.launchAttempt();
    h.clock.advanceMinutes(31);
    const t = await h.sup.tick();
    assert.ok(t.decided.some((k) => k.startsWith('soft@')), 'soft decided');
    const p = h.sup.projection();
    assert.equal(p.state, 'handoff');
    assert.equal(p.tokens[0].state, 'revoked'); assert.equal(p.tokens[0].seal, 'reaped'); assert.equal(p.tokens[0].frozen, true);
    assert.ok(groupGone(l1.pid), 'real process group must be ESRCH after reap');
    const f = p.frozen[0];
    for (const k of ['base','head','committedChanges','stagedDiffHash','unstagedDiffHash','untracked','testsRun','verifiedCriteria','unverifiedCriteria','remaining','oldReceipt']) assert.ok(k in f, `freeze key ${k}`);
    assert.equal(f.base, h.base);
    assert.ok(f.stagedDiffHash && f.unstagedDiffHash, 'real staged/unstaged diff hashes');
    assert.equal(f.untracked.length, 1); assert.equal(f.untracked[0].path, 'untracked.log');
    assert.match(f.untracked[0].sha256, /^[0-9a-f]{64}$/);
    const l2 = await h.sup.launchAttempt();
    assert.equal(l2.attempt, 2);
    const wt = h.sup.projection().attemptWorktrees['2'];
    assert.ok(wt && wt !== h.dir && existsSync(wt), 'replacement runs in a NEW worktree');
    assert.equal(git(wt, ['rev-parse', 'HEAD']), h.base, 'new worktree from frozen base');
    writeFileSync(join(h.dir, 'late-old-result.md'), 'late\n');
    const q = h.sup.quarantineLateArtifact('late-old-result.md', 1);
    assert.match(q.sha256, /^[0-9a-f]{64}$/);
    await h.sup.settle();
    const done = h.sup.projection();
    assert.equal(done.state, 'succeeded'); assert.equal(done.delivery.deliveredByAttempt, 2);
    assert.equal(done.counts.launches, 2); assert.equal(done.counts.quarantined, 1);
    assert.equal(done.quarantinedArtifacts[0].movedAttribution, false);
    assert.equal(done.counts.extensionsUsed, 0);
  } finally { h.cleanup(); }
});

await scenario('M2 progress at soft deadline: exactly ONE extension; hard deadline revokes; handoff+park+recover never reset quota', async () => {
  const h = harness({ script: () => SPINNER }); try {
    h.sup.accept(); const l1 = await h.sup.launchAttempt();
    h.clock.advanceMinutes(27); h.sup.reportProgress(1, 'test_phase');
    h.clock.advanceMinutes(3); await h.sup.tick();
    let p = h.sup.projection();
    assert.equal(p.state, 'extended'); assert.equal(p.counts.extensionsUsed, 1);
    assert.equal(p.admission.extensionQuotaLeft, 0); assert.equal(p.counts.progressSnapshots, 1);
    h.clock.advanceMinutes(15); await h.sup.tick();
    p = h.sup.projection();
    assert.equal(p.state, 'handoff'); assert.ok(groupGone(l1.pid));
    assert.equal(p.admission.extensionQuotaLeft, 0, 'handoff must not reset quota');
    const l2 = await h.sup.launchAttempt(); assert.equal(l2.attempt, 2);
    h.clock.advanceMinutes(31); await h.sup.tick();
    p = h.sup.projection();
    assert.equal(p.state, 'needs_assignment'); assert.equal(p.needsAssignmentReason, 'candidates_exhausted_after_timeout');
    assert.equal(p.admission.extensionQuotaLeft, 0); assert.equal(p.counts.extensionsUsed, 1);
    assert.ok(groupGone(l2.pid));
    const sup2 = new JobSupervisor({ dir: h.dir, clock: h.clock, store: h.store, sink: h.sink, plan: h.plan });
    sup2.recover();
    assert.equal(sup2.projection().admission.extensionQuotaLeft, 0, 'resume/recover must not reset quota');
    assert.equal(sup2.projection().counts.launches, 2, 'recover must not relaunch');
  } finally { h.cleanup(); }
});

await scenario('M2 restart across soft deadline: reached deadline decided exactly ONCE, no relaunch', async () => {
  const h = harness({ script: () => SPINNER }); try {
    h.sup.accept(); const l1 = await h.sup.launchAttempt();
    h.clock.advanceMinutes(35);
    const sup2 = new JobSupervisor({ dir: h.dir, clock: h.clock, store: h.store, sink: h.sink, plan: h.plan, onLaunch: (pid) => { h.spawns.push(pid); allPids.push(pid); } });
    const rec = sup2.recover();
    assert.equal(rec.state, 'running');
    await sup2.tick();
    let p = sup2.projection();
    assert.equal(p.counts.deadlineDecisions, 1); assert.equal(p.counts.launches, 1);
    assert.ok(groupGone(l1.pid));
    await sup2.tick(); await sup2.tick();
    assert.equal(sup2.projection().counts.deadlineDecisions, 1, 'decision once across repeated ticks');
    assert.equal(h.spawns.length, 1, 'restart never relaunches the old process');
  } finally { h.cleanup(); }
});

await scenario('M4 CAS race: loser of accept never launches; exactly one real process', async () => {
  const h = harness({ script: () => SPINNER }); try {
    const planB = { ...h.plan };
    const supB = new JobSupervisor({ dir: h.dir, clock: h.clock, store: h.store, sink: h.sink, plan: planB, onLaunch: (pid) => { h.spawns.push(pid); allPids.push(pid); } });
    assert.equal(h.sup.accept().ok, true);
    const bAccept = supB.accept();
    assert.equal(bAccept.ok, false); assert.equal(bAccept.failure, 'cas_conflict');
    const bLaunch = await supB.launchAttempt();
    assert.equal(bLaunch.ok, false);
    assert.equal(h.spawns.length, 0, 'CAS loser spawned nothing');
    const aLaunch = await h.sup.launchAttempt();
    assert.equal(aLaunch.ok, true); assert.equal(h.spawns.length, 1);
    assert.equal(h.store.events(h.plan.runId).filter((e) => e.type === 'job_submitted').length, 1);
  } finally { h.cleanup(); }
});

await scenario('M4 io_failed on attempt_started: no spawn, pending_recovery, pipeline stopped', async () => {
  const h = harness({ script: () => SPINNER, failCommitAt: (evs) => evs.some((e) => e.type === 'attempt_started') }); try {
    h.sup.accept();
    const l = await h.sup.launchAttempt();
    assert.equal(l.ok, false); assert.equal(l.failure, 'io_failed');
    assert.equal(h.spawns.length, 0);
    assert.equal(h.sup.projection().statusLine(), 'pending_recovery');
    const l2 = await h.sup.launchAttempt();
    assert.equal(l2.ok, false); assert.ok(['pending_recovery','io_failed'].includes(l2.failure), `retry label ${l2.failure}`);
    assert.equal(h.spawns.length, 0, 'no spawn after failed write');
    assert.equal(h.sup.projection().statusLine(), 'pending_recovery');
  } finally { h.cleanup(); }
});

await scenario('M4 io_failed on terminal tx: no notification, pending_recovery (never reports success)', async () => {
  const h = harness({ script: () => WRITE_RECEIPT, failCommitAt: (evs) => evs.some((e) => e.type === 'terminal_recorded') }); try {
    h.sup.accept(); await h.sup.launchAttempt(); await h.sup.settle();
    assert.equal(h.sink.sent.length, 0, 'failed terminal write must not notify');
    assert.equal(h.sup.projection().statusLine(), 'pending_recovery');
    assert.notEqual(h.sup.state(), 'succeeded');
  } finally { h.cleanup(); }
});

await scenario('M4 quota(429) auto-switch keeps extension quota; file ledger rows share terminal txId', async () => {
  const h = harness({ fileStore: true, script: (a) => a === 1 ? "console.log('429 too many requests');process.exit(1);" : WRITE_RECEIPT }); try {
    h.sup.accept(); await h.sup.launchAttempt(); await h.sup.settle();
    let p = h.sup.projection();
    assert.equal(p.state, 'handoff'); assert.equal(p.admission.extensionQuotaLeft, 1, 'quota switch consumes dispatch, not extension');
    await h.sup.launchAttempt(); await h.sup.settle();
    p = h.sup.projection();
    assert.equal(p.counts.outerDispatches, 2, 'dispatch counted at attempt_started a2 (contract §1, S8)');
    assert.equal(p.state, 'succeeded'); assert.equal(p.delivery.deliveredByAttempt, 2);
    const lines = readFileSync(join(h.stateDir, 'ledger', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const term = lines.find((e) => e.type === 'terminal_recorded');
    const note = lines.find((e) => e.type === 'notification_enqueued');
    assert.ok(term && note && term.txId === note.txId, 'atomic terminal+outbox txId in the FILE ledger');
    assert.ok(lines.some((e) => e.type === 'notification_delivered'));
    results.push(`INFO file-ledger rows=${lines.length}`);
  } finally { h.cleanup(); }
});

await scenario('M4 auth signal: stopped_auth immediately, no fallback, infra event recorded', async () => {
  const h = harness({ script: () => "console.log('not logged in');process.exit(1);" }); try {
    h.sup.accept(); await h.sup.launchAttempt(); await h.sup.settle();
    const p = h.sup.projection();
    assert.equal(p.state, 'stopped_auth'); assert.equal(p.counts.launches, 1);
    assert.equal(p.delivery.failure, 'infrastructure_failed'); assert.equal(p.delivery.reason, 'auth');
    assert.equal(p.infraEvent, true);
    assert.equal(h.sink.sent.length, 1); assert.equal(h.sink.sent[0].payload.reason, 'auth_stop_fix_login_first');
  } finally { h.cleanup(); }
});

await scenario('M4 hard budget exhausted: parks at needs_assignment, no second attempt', async () => {
  const h = harness({ budget: 30, script: () => "console.log('429 quota');process.exit(1);" }); try {
    h.sup.accept(); await h.sup.launchAttempt(); await h.sup.settle();
    const p = h.sup.projection();
    assert.equal(p.state, 'needs_assignment'); assert.equal(p.needsAssignmentReason, 'budget_exhausted');
    assert.equal(p.counts.launches, 1); assert.equal(h.spawns.length, 1);
  } finally { h.cleanup(); }
});

await scenario('M3 unprovable isolation (reapOverride=failed double): takeover_unsafe park, fallback forbidden, triple false/false/null', async () => {
  const h = harness({ script: () => SPINNER, reapOverride: () => 'failed' }); try {
    h.sup.accept(); await h.sup.launchAttempt();
    h.clock.advanceMinutes(31); await h.sup.tick();
    const p = h.sup.projection();
    assert.equal(p.state, 'needs_assignment'); assert.equal(p.needsAssignmentReason, 'takeover_unsafe');
    assert.equal(p.delivery.delivered, false); assert.equal(p.delivery.ok, false); assert.equal(p.delivery.failure, null);
    assert.equal(p.counts.launches, 1);
    const l2 = await h.sup.launchAttempt();
    assert.equal(l2.ok, false); assert.equal(l2.failure, 'takeover_unsafe');
    assert.equal(h.spawns.length, 1, 'fallback must not start');
    assert.equal(h.sink.sent[0].kind, 'intervention');
  } finally { h.cleanup(); }
});

clearInterval(keepAlive);
for (const pid of allPids) { try { process.kill(-pid, 'SIGKILL'); } catch {} }
let failed = 0;
for (const r of results) { console.log(r); if (r.startsWith('FAIL')) failed++; }
console.log(failed === 0 ? `ALL PASS (${results.filter((r) => r.startsWith('PASS')).length} scenarios; sink=RecordingSink TEST DOUBLE)` : `FAILURES=${failed}`);
process.exit(failed === 0 ? 0 : 1);
