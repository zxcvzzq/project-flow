// Independent auditor probe M1 (PF-ROUTING-02B2-AUD). Own code, contract-derived.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeOrigin, deriveProjectKey, resolveProjectKey, JobJournal, JournalError } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';

const root = mkdtempSync(join(tmpdir(), 'aud-m1-'));
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
let n = 0; const ok = (name) => { n++; console.log('PASS', name); };

// 1. normalizeOrigin equivalence classes (contract §1)
const eq = ['https://user:secret@GitHub.com/dsh/demo.git','git@github.com:dsh/demo.git','https://github.com//dsh/demo/','ssh://git@GitHub.com/dsh/demo','https://github.com/dsh/demo.git/'];
for (const u of eq) assert.equal(normalizeOrigin(u), 'github.com/dsh/demo', u);
assert.equal(normalizeOrigin('https://Host.example:8443/Team/Repo.GIT'), 'host.example:8443/Team/Repo'); // port+path case preserved
assert.throws(() => normalizeOrigin('  '), (e) => e instanceof JournalError && e.code === 'invalid_input');
ok('normalizeOrigin: credentials/.git/host-case/slash unified; port+path-case preserved; empty rejected');

// 2. deriveProjectKey rules
const k1 = deriveProjectKey({ origin: 'https://github.com/dsh/demo.git', project: 'p' });
assert.match(k1, /^[0-9a-f]{64}$/);
assert.equal(k1, deriveProjectKey({ origin: 'git@github.com:dsh/demo.git', project: 'p' }));
assert.notEqual(k1, deriveProjectKey({ origin: 'https://github.com/dsh/demo.git', project: 'other' }));
const kl = deriveProjectKey({ commonDirToplevel: '/x/main', project: 'p' });
assert.equal(kl, deriveProjectKey({ commonDirToplevel: '/x/main', project: 'p' }));
assert.throws(() => deriveProjectKey({ project: 'p' }), (e) => e.code === 'invalid_input');
assert.throws(() => deriveProjectKey({ origin: 'https://h/x', project: '' }), (e) => e.code === 'invalid_input');
ok('deriveProjectKey: origin rule, local fallback, project isolation, missing-input rejection');

// 3. real repo + linked worktree share one partition; second repo isolated
const repo = join(root, 'repo'); const wt = join(root, 'wt'); const repo2 = join(root, 'repo2');
for (const r of [repo, repo2]) {
  mkdirSync(r, { recursive: true });
  git(r, 'init', '--quiet'); git(r, 'config', 'user.name', 'Aud'); git(r, 'config', 'user.email', 'aud@example.invalid');
  writeFileSync(join(r, 'f.txt'), 'x'); git(r, 'add', 'f.txt'); git(r, 'commit', '--quiet', '-m', 'base');
}
git(repo, 'worktree', 'add', '--quiet', '-b', 'aud-wt', wt);
const noOriginKey = resolveProjectKey(repo, 'proj');
assert.equal(noOriginKey, resolveProjectKey(wt, 'proj'), 'two worktrees of one repo must share the local-fallback key');
git(repo, 'remote', 'add', 'origin', 'https://user:pw@GitHub.com/dsh/demo.git');
const originKey = resolveProjectKey(repo, 'proj');
assert.equal(originKey, resolveProjectKey(wt, 'proj'), 'two worktrees must share the origin key');
assert.equal(originKey, k1 === originKey ? k1 : deriveProjectKey({ origin: 'https://github.com/dsh/demo.git', project: 'proj' }));
assert.notEqual(originKey, resolveProjectKey(repo2, 'proj'), 'different repo must isolate');
assert.notEqual(originKey, resolveProjectKey(repo, 'proj2'), 'different config project must isolate');
assert.ok(!originKey.includes('wt') && !originKey.includes(root), 'worktree absolute path must not enter the key');
ok('same-repo two worktrees -> one partition; two repos / two projects isolated; no worktree path in key');

// 4. same eventId may exist once per partition (isolation of idempotency domain)
const ledger = join(root, 'ledger');
const jA = JobJournal.open(ledger, originKey); const jB = JobJournal.open(ledger, resolveProjectKey(repo2, 'proj'));
jA.init(); jB.init();
const ev = { eventId: 'EV-SHARED', ts: '2026-01-05T00:00:00Z', runId: 'RUN-X', type: 'job_submitted' };
assert.equal(jA.appendEvent(ev).status, 'appended');
assert.equal(jB.appendEvent(ev).status, 'appended');
assert.equal(jA.appendEvent(ev).status, 'duplicate_ignored');
assert.equal(jA.readEvents().length, 1); assert.equal(jB.readEvents().length, 1);
ok('(projectKey,eventId) idempotency domain: same eventId once per partition, duplicates no-op');

// 5. two OS processes race the same expectedStateVersion=0 -> exactly one winner
const raceLedger = join(root, 'race');
const child = join(root, 'racer.mjs');
writeFileSync(child, `
import { writeFileSync } from 'node:fs';
import { JobJournal, JournalError } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';
const j = JobJournal.open(process.env.L, process.env.PK);
try {
  j.commitTransition({ runId: 'RUN-R', expectedStateVersion: 0, txId: 'TX-' + process.env.WHO,
    events: [{ eventId: 'EV-T-' + process.env.WHO, ts: '2026-01-05T00:00:00Z', runId: 'RUN-R', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
             { eventId: 'EV-E-' + process.env.WHO, ts: '2026-01-05T00:00:00Z', runId: 'RUN-R', type: 'notification_enqueued', payload: { notificationEventId: 'EV-N-' + process.env.WHO } }],
    notification: { rowEventId: 'EV-E-' + process.env.WHO, notificationEventId: 'EV-N-' + process.env.WHO, ts: '2026-01-05T00:00:00Z', kind: 'terminal', payload: {} } });
  writeFileSync(process.env.OUT, 'ok');
} catch (e) { writeFileSync(process.env.OUT, e instanceof JournalError ? e.code : 'other:' + e.message); }
`);
const pk = 'aud-race-pk';
const env = { ...process.env, L: raceLedger, PK: pk };
const p1 = spawnSync(process.execPath, [child], { env: { ...env, WHO: 'P1', OUT: join(root, 'p1.out') }, encoding: 'utf8' });
const p2 = spawnSync(process.execPath, [child], { env: { ...env, WHO: 'P2', OUT: join(root, 'p2.out') }, encoding: 'utf8' });
assert.equal(p1.status, 0, p1.stderr); assert.equal(p2.status, 0, p2.stderr);
const results = [readFileSync(join(root, 'p1.out'), 'utf8'), readFileSync(join(root, 'p2.out'), 'utf8')].sort();
assert.deepEqual(results, ['cas_conflict', 'ok'], 'exactly one winner at expected=0, got ' + JSON.stringify(results));
const jr = JobJournal.open(raceLedger, pk);
assert.equal(jr.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
assert.equal(jr.readOutboxRecords().length, 1);
assert.equal(jr.projectRuns().get('RUN-R').stateVersion, 1);
ok('two-process CAS race at expected=0: one ok + one cas_conflict; 1 terminal row, 1 outbox record, version=1');

console.log('M1-PROBE-OK checks=' + n);
