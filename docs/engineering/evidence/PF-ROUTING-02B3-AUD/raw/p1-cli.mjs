// PF-ROUTING-02B3-AUD · independent CLI probe (A1/A2/A3/A4 + P2-1).
// Auditor-owned harness: real CLI processes, temp git repo / FLOW_HOME / ledger root.
// No network, no ports 8787/8812, no real ledger writes. Usage: node p1-cli.mjs <repoRoot>
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = process.argv[2];
const CLI = join(ROOT, 'src/cli.ts');
let pass = 0, fail = 0;
const facts = {};
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} :: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); }
}
function sha(p) { return existsSync(p) ? createHash('sha256').update(readFileSync(p)).digest('hex') : 'ABSENT'; }

const root = mkdtempSync(join(tmpdir(), 'pf-aud-02b3-'));
const home = join(root, 'home'), repo = join(root, 'repo'), ledger = join(root, 'ledger'), scripts = join(root, 'scripts');
for (const d of [home, repo, scripts]) mkdirSync(d, { recursive: true });
function git(dir, ...args) { return execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim(); }
git(repo, 'init', '--quiet', '-b', 'main');
git(repo, 'config', 'user.name', 'aud-02b3');
git(repo, 'config', 'user.email', 'aud@example.invalid');
mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
writeFileSync(join(repo, '.flow.json'), JSON.stringify({ project: 'aud-02b3', kit: { path: join(root, 'kit'), version: '0' } }) + '\n');
writeFileSync(join(repo, 'base.txt'), 'base\n');
git(repo, 'add', '-A'); git(repo, 'commit', '--quiet', '-m', 'setup');

function pkg(id, overrides = {}) {
  const p = {
    id, title: `aud ${id}`, role: 'builder', reviewer: 'lead',
    criteria: [{ id: 'C1', statement: 'attempt-owned valid receipt exists' }],
    allowed_paths: ['docs/engineering/tasks/**', 'out.txt', 'late.txt', 'base.txt'],
    forbidden_paths: ['.flow.json'],
    estimate: { minutes: 1, extensionMinutes: 1, confidence: 'low', basis: 'audit', source: 'package', primary: 'fake-a', fallback: ['fake-b'], calls: 1, tokens: null },
    delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
    doc_impact: { note: 'audit probe' },
    ...overrides,
  };
  const rel = `docs/engineering/tasks/${id}.task.json`;
  writeFileSync(join(repo, rel), JSON.stringify(p, null, 2) + '\n');
  git(repo, 'add', rel); git(repo, 'commit', '--quiet', '-m', `pkg ${id}`);
  return rel;
}
function flow(args, extraEnv = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: repo, encoding: 'utf8', timeout: 60000, env: { ...process.env, FLOW_HOME: home, GIT_TERMINAL_PROMPT: '0', ...extraEnv } });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* non-json */ }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, j };
}
const L = ['--ledger-root', ledger];
function eventsText() {
  const pd = join(ledger, 'projects');
  if (!existsSync(pd)) return '';
  let out = '';
  for (const n of readdirSync(pd)) { const f = join(pd, n, 'events.jsonl'); if (existsSync(f)) out += readFileSync(f, 'utf8'); }
  return out;
}
function rows(runId) { return eventsText().split('\n').filter((l) => l.trim() !== '' && (runId === undefined || l.includes(`"runId":"${runId}"`))).map((l) => JSON.parse(l)); }
function groupGone(pid, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { process.kill(-pid, 0); } catch (e) { if (e.code === 'ESRCH') return true; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40); }
  return false;
}
function killGroup(pid) { try { process.kill(-pid, 'SIGKILL'); } catch { /* gone */ } }
const pids = [];

// ---- executor scripts (auditor-written) ----
const receiptBody = (taskId) => [
  '---', 'title: 交付-' + taskId, 'doc_type: delivery_receipt', 'status: DONE', 'owner: fake-executor',
  'last_verified: 2026-12-04', 'verified_against: ' + (process.env.PF_BASE_SHA ?? 'setup').slice(0, 12), '---',
  '', '# 交付-' + taskId, '', '## 一句话结果', '', '探针工单 ' + taskId + ' 完成。', '',
  '## 变更文件', '', '- `out.txt`', '',
  '## 逐条判据', '', '| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |', '|---|---|---|---|---|---|',
  '| C1 | probe | 有效回执 | 有效 | node -e / 0 | 本回执 |', '',
  '## 验证证据', '', '红：缺回执 exit 1；绿：本回执 exit 0。', '',
  '## 未验证', '', '无', '', '## 自决记录', '', '无', '', '## 需要人工复核', '', '无', '',
  '## 需要决定', '', '无', '', '## 经验系统交付检查', '', '无新增', '', '## 本次发现', '', '无新增', '',
].join('\n');
const write = (name, body) => { const p = join(scripts, name); writeFileSync(p, body); return p; };
const okScript = write('ex-ok.mjs', `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const wt = process.env.PF_WORKTREE ?? process.cwd();
mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
writeFileSync(join(wt, 'out.txt'), 'done\\n');
writeFileSync(process.env.PF_RECEIPT, ${JSON.stringify(receiptBody('__TID__'))}.replaceAll('__TID__', process.env.PF_TASK_ID));
`);
const noopScript = write('ex-noop.mjs', 'process.exit(0);\n');
const badScript = write('ex-bad.mjs', `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
writeFileSync(process.env.PF_RECEIPT, ['---','title: wrong','doc_type: task','---','','# wrong'].join('\\n'));
`);
const hangScript = write('ex-hang.mjs', 'setTimeout(() => process.exit(0), 60000);\n');
const writeHangScript = write('ex-write-hang.mjs', readFileSync(okScript, 'utf8') + 'setTimeout(() => process.exit(0), 30000);\n');
const takeScript = write('ex-take.mjs', `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
if ((process.env.PF_ATTEMPT ?? '1') === '1') { setTimeout(() => process.exit(0), 60000); }
else {
  const wt = process.env.PF_WORKTREE ?? process.cwd();
  mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
  writeFileSync(join(wt, 'out.txt'), 'a2\\n');
  writeFileSync(process.env.PF_RECEIPT, ${JSON.stringify(receiptBody('__TID__'))}.replaceAll('__TID__', process.env.PF_TASK_ID));
  setTimeout(() => process.exit(0), 200);
}
`);
const redScript = write('ex-cr-red.mjs', `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const wt = process.env.PF_WORKTREE ?? process.cwd();
mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
writeFileSync(join(wt, 'out.txt'), 'done\\n');
writeFileSync(process.env.PF_RECEIPT, ['---','title: 交付-' + process.env.PF_TASK_ID,'doc_type: delivery_receipt','status: DONE','owner: fake-executor','last_verified: 2026-12-04','verified_against: setup','---','','# 交付-' + process.env.PF_TASK_ID,'','## 一句话结果','','完成。','','## 变更文件','','- \`out.txt\`','','## 未验证','','无','','## 经验系统交付检查','','无新增'].join('\\n'));
`);
const commitScript = write('ex-commit.mjs', readFileSync(okScript, 'utf8') + `import { execFileSync } from 'node:child_process';
execFileSync('git', ['add', '-A'], { cwd: process.env.PF_WORKTREE ?? process.cwd() });
execFileSync('git', ['commit', '--quiet', '-m', 'attempt delivery'], { cwd: process.env.PF_WORKTREE ?? process.cwd() });
`);
const receiverScript = write('receiver.mjs', `import { mkdirSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
let raw = ''; process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  const dir = String(process.argv.find((a) => a.startsWith('--dir=')) ?? '--dir=.').slice(6);
  mkdirSync(dir, { recursive: true });
  const msg = JSON.parse(raw);
  let seen = []; try { seen = JSON.parse(readFileSync(join(dir, 'seen.json'), 'utf8')); } catch { seen = []; }
  const first = !seen.includes(msg.notificationEventId);
  if (first) seen.push(msg.notificationEventId);
  writeFileSync(join(dir, 'seen.json'), JSON.stringify(seen));
  appendFileSync(join(dir, 'processed.jsonl'), JSON.stringify({ eventId: msg.notificationEventId, processed: first }) + '\\n');
  process.stdout.write(JSON.stringify({ notificationEventId: msg.notificationEventId, receivedAt: new Date().toISOString().replace(/\\.\\d{3}Z$/, 'Z') }) + '\\n');
});
`);
const downScript = write('receiver-down.mjs', 'process.stderr.write("simulated disconnect\\n"); process.exit(1);\n');

function accept(id, cmd, overrides = {}) {
  const rel = pkg(id, overrides);
  const args = ['run', '--managed', '--task', rel, ...L, '--json'];
  if (cmd) args.push('--cmd', cmd);
  const r = flow(args);
  if (r.j?.pid) pids.push(r.j.pid);
  return r;
}
function recover(runId, extra = []) { return flow(['job', 'recover', '--run', runId, ...L, '--json', ...extra]); }
function status(runId) { return flow(['job', 'status', '--run', runId, ...L, '--json']); }

// ================= A1 =================
console.log('--- A1 ---');
const a1 = accept('AUD-M1', `node ${hangScript}`);
check('A1 accept exit 0 + accepted', a1.status === 0 && a1.j?.accepted === true && a1.j?.state === 'running', a1.stdout + a1.stderr);
const atReturn = rows(a1.j.runId).map((r) => r.type);
facts.a1_types_at_return = atReturn;
const idx = (t) => atReturn.indexOf(t);
check('A1 persist-first order submitted<plan_frozen<attempt_started<observed', idx('job_submitted') >= 0 && idx('job_submitted') < idx('plan_frozen') && idx('plan_frozen') < idx('attempt_started') && idx('attempt_started') < idx('attempt_process_observed'), atReturn);
check('A1 no process_exit at accept return', !atReturn.includes('process_exit'), atReturn);
let childAlive = true; try { process.kill(-a1.j.pid, 0); } catch { childAlive = false; }
check('A1 child outlives accepting CLI', childAlive, `pid=${a1.j.pid}`);
const s1 = status(a1.j.runId), s2 = status(a1.j.runId);
check('A1 status two processes byte-identical', s1.stdout === s2.stdout && s1.status === 0, { s1: s1.status, s2: s2.status });
check('A1 status versionSource=events activePolls=0', s1.j?.versionSource === 'events' && s1.j?.activePolls === 0, s1.j);
// dry-run zero write (foreground compat)
const evFile = join(ledger, 'projects', readdirSync(join(ledger, 'projects'))[0], 'events.jsonl');
const beforeDry = sha(evFile);
const dry = flow(['run', '--task', `docs/engineering/tasks/AUD-M1.task.json`, '--dry-run', '--json']);
check('A1 foreground dry-run no journal write', sha(evFile) === beforeDry && (dry.status === 0 || dry.status === 2), { exit: dry.status, shaEqual: sha(evFile) === beforeDry });
const badDry = flow(['run', '--managed', '--dry-run', '--task', 'docs/engineering/tasks/AUD-M1.task.json', ...L, '--json']);
check('A1 managed+dry-run exit 2 ok:false no stack', badDry.status === 2 && badDry.j?.ok === false && !badDry.stdout.includes('    at ') && !badDry.stderr.includes('    at '), { exit: badDry.status, out: badDry.stdout.slice(0, 200) });
killGroup(a1.j.pid);
check('A1 killed group gone', groupGone(a1.j.pid, 5000), a1.j.pid);
const recKilled = recover(a1.j.runId);
check('A1 fresh-process recover finalizes killed attempt (no receipt → needs_assignment)', recKilled.status === 0 && recKilled.j?.state === 'needs_assignment', recKilled.stdout.slice(0, 300));
const listed = flow(['job', 'list', ...L, '--json']);
check('A1 job list rebuilds from events', listed.status === 0 && listed.j?.runs?.some((r) => r.runId === a1.j.runId), listed.stdout.slice(0, 200));

// ================= A2 =================
console.log('--- A2 ---');
const ok = accept('AUD-M2OK', `node ${okScript}`);
check('A2 ok accept', ok.status === 0, ok.stdout);
check('A2 ok executor exited', groupGone(ok.j.pid, 8000), ok.j.pid);
const okRec = recover(ok.j.runId);
check('A2 ok recover succeeded:a1', okRec.status === 0 && okRec.j?.state === 'succeeded' && okRec.j?.decided?.includes('succeeded:a1'), okRec.stdout.slice(0, 400));
const okSt = status(ok.j.runId);
check('A2 ok delivery delivered/ok true, launches=1, terminalNotifications=1', okSt.j?.delivery?.delivered === true && okSt.j?.delivery?.ok === true && okSt.j?.counts?.launches === 1 && okSt.j?.counts?.terminalNotifications === 1, okSt.j?.delivery);
const okAgain = recover(ok.j.runId);
check('A2 exactly-once repeat recover decides nothing', okAgain.j?.decided?.length === 0 && okAgain.j?.state === 'succeeded', okAgain.j?.decided);

const miss = accept('AUD-M2MISS', `node ${noopScript}`);
groupGone(miss.j.pid, 8000);
const missRec = recover(miss.j.runId);
const missSt = status(miss.j.runId);
check('A2 missing receipt parks needs_assignment', missRec.j?.state === 'needs_assignment' && missRec.j?.decided?.includes('park:delivery_failed:missing_receipt'), missRec.j?.decided);
check('A2 missing delivery=false failure=missing_receipt intervention pending', missSt.j?.delivery?.delivered === false && missSt.j?.delivery?.failure === 'missing_receipt' && missSt.j?.notifications?.[0]?.kind === 'intervention' && missSt.j?.notifications?.[0]?.outboxPending === true, { d: missSt.j?.delivery, n: missSt.j?.notifications });

const bad = accept('AUD-M2BAD', `node ${badScript}`);
groupGone(bad.j.pid, 8000);
const badRec = recover(bad.j.runId);
check('A2 invalid receipt parks invalid_receipt', badRec.j?.state === 'needs_assignment' && badRec.j?.decided?.includes('park:delivery_failed:invalid_receipt'), badRec.j?.decided);

const c1 = accept('AUD-M2C1', `node ${commitScript}`, { delivery: { requireCommit: true, checkReturn: false, base: 'HEAD' } });
groupGone(c1.j.pid, 8000);
const c1Rec = recover(c1.j.runId);
check('A2 requireCommit committed → succeeded', c1Rec.j?.state === 'succeeded', c1Rec.stdout.slice(0, 300));
const c2 = accept('AUD-M2C2', `node ${okScript}`, { delivery: { requireCommit: true, checkReturn: false, base: 'HEAD' } });
groupGone(c2.j.pid, 8000);
const c2Rec = recover(c2.j.runId);
check('A2 requireCommit silent → missing_commit', c2Rec.j?.decided?.includes('park:delivery_failed:missing_commit'), c2Rec.j?.decided);

// takeover: chain 2, a1 alive no progress, a2 delivers; late write quarantined
const take = accept('AUD-M2TAKE', `node ${takeScript}`);
const nowPlus70 = new Date(Date.now() + 70000).toISOString().replace(/\.\d{3}Z$/, 'Z');
const t1 = recover(take.j.runId, ['--now', nowPlus70]);
check('A2 takeover pass1 soft decision + handoff:a2', t1.status === 0 && t1.j?.decided?.some((d) => d.startsWith('soft@')) && t1.j?.decided?.some((d) => d.startsWith('handoff:a2')) && t1.j?.launches?.length === 1, t1.stdout.slice(0, 400));
if (t1.j?.launches?.[0]?.pid) pids.push(t1.j.launches[0].pid);
const tSt1 = status(take.j.runId);
const a1tok = tSt1.j?.tokens?.find((t) => t.attempt === 1);
check('A2 a1 token revoked+frozen', a1tok?.state === 'revoked' && a1tok?.frozen === true, a1tok);
const tRows = rows(take.j.runId).map((r) => r.type);
const iRev = tRows.indexOf('write_token_revoked'), iReap = tRows.indexOf('process_group_reaped'), iFrz = tRows.indexOf('worktree_frozen'), iStart2 = tRows.lastIndexOf('attempt_started');
check('A2 revoke→reap→freeze before replacement launch', iRev >= 0 && iRev < iReap && iReap < iFrz && iFrz < iStart2, { iRev, iReap, iFrz, iStart2, tRows });
const a1wt = rows(take.j.runId).find((r) => r.type === 'attempt_started' && r.attempt === 1)?.payload?.worktree;
writeFileSync(join(a1wt, 'late.txt'), 'late write from revoked world\n');
check('A2 replacement finished', groupGone(t1.j.launches[0].pid, 10000), t1.j.launches[0].pid);
const t2 = recover(take.j.runId);
const tSt = status(take.j.runId);
check('A2 a2 delivers, attribution stays a2', tSt.j?.state === 'succeeded' && tSt.j?.delivery?.deliveredByAttempt === 2 && tSt.j?.delivery?.delivered === true, { state: tSt.j?.state, d: tSt.j?.delivery });
check('A2 launches=2 outerDispatches=2 extensionQuotaLeft=1 quarantined=1', tSt.j?.counts?.launches === 2 && tSt.j?.counts?.outerDispatches === 2 && tSt.j?.admission?.extensionQuotaLeft === 1 && tSt.j?.counts?.quarantined === 1, { c: tSt.j?.counts, adm: tSt.j?.admission });
check('A2 late artifact quarantined once, repeat pass empty', t2.j?.quarantined?.includes('late.txt') && recover(take.j.runId).j?.quarantined?.length === 0, { q1: t2.j?.quarantined });
const qEvent = rows(take.j.runId).find((r) => r.type === 'late_artifact_quarantined');
check('A2 quarantine event movedAttribution=false', qEvent?.payload?.movedAttribution === false, qEvent?.payload);

// ================= A3 =================
console.log('--- A3 ---');
const n1 = flow(['job', 'notify', '--run', ok.j.runId, ...L, '--json']);
check('A3 unnamed receiver notify exit 1 blocked', n1.status === 1 && n1.j?.status === 'blocked' && n1.j?.activePolls === 0, { exit: n1.status, j: n1.j });
const nSt = status(ok.j.runId);
check('A3 outbox stays pending, notification pending', nSt.j?.journal?.outboxPending?.length === 1 && nSt.j?.notifications?.[0]?.state === 'pending', { ob: nSt.j?.journal?.outboxPending, n: nSt.j?.notifications });
const pkDir = join(ledger, 'projects', readdirSync(join(ledger, 'projects'))[0]);
const dlog = join(pkDir, 'dsh-transport', 'deliveries.jsonl');
const dlines = existsSync(dlog) ? readFileSync(dlog, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
check('A3 transport log records blocked, zero acked fabrication', dlines.length > 0 && dlines.every((l) => l.status === 'blocked') && !existsSync(join(pkDir, 'acks.jsonl')), dlines.map((l) => l.status));
// protocol peer: down → in_flight; up → acked same eventId
const rv = join(root, 'receiver-dir');
const down = flow(['job', 'notify', '--run', ok.j.runId, ...L, '--receiver-cmd', `node ${downScript}`, '--json']);
const downSt = status(ok.j.runId);
check('A3 disconnect → failed + in_flight', down.j?.status === 'failed' && downSt.j?.notifications?.[0]?.state === 'in_flight', { j: down.j?.status, n: downSt.j?.notifications });
const eid = downSt.j?.notifications?.[0]?.eventId;
const up = flow(['job', 'notify', '--run', ok.j.runId, ...L, '--receiver-cmd', `node ${receiverScript} --dir=${rv}`, '--json']);
const upSt = status(ok.j.runId);
check('A3 reconnect acked, SAME eventId', up.status === 0 && up.j?.status === 'acked' && upSt.j?.notifications?.[0]?.eventId === eid && upSt.j?.notifications?.[0]?.state === 'acked', { exit: up.status, eid, now: upSt.j?.notifications?.[0] });
check('A3 deliveries=2 terminalNotifications=1 outboxPending=[] acksEffective=1', upSt.j?.counts?.outboxDeliveries === 2 && upSt.j?.counts?.terminalNotifications === 1 && upSt.j?.journal?.outboxPending?.length === 0 && upSt.j?.journal?.acksEffective === 1, { c: upSt.j?.counts, j: upSt.j?.journal });
const processed = readFileSync(join(rv, 'processed.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
check('A3 receiver processed the eventId exactly once', processed.filter((p) => p.processed === true && p.eventId === eid).length === 1, processed);
// second notify after ack: no new terminal, no rerun
const upAgain = flow(['job', 'notify', '--run', ok.j.runId, ...L, '--receiver-cmd', `node ${receiverScript} --dir=${rv}`, '--json']);
const upAgainSt = status(ok.j.runId);
check('A3 post-ack notify adds no terminal/delivery', upAgainSt.j?.counts?.terminalNotifications === 1 && upAgainSt.j?.counts?.outboxDeliveries === 2, upAgainSt.j?.counts);

// ================= A4 =================
console.log('--- A4 ---');
const tie = accept('AUD-M4TIE', `node ${okScript}`);
groupGone(tie.j.pid, 8000);
const tieRec = recover(tie.j.runId, ['--now', tie.j.softDeadline]);
const tieSt = status(tie.j.runId);
check('A4 tie: superseded_by_exit + succeeded, one deadline decision', tieRec.status === 0 && tieRec.j?.state === 'succeeded' && tieRec.j?.decided?.some((d) => d.includes('superseded_by_exit')) && tieSt.j?.counts?.deadlineDecisions === 1 && tieSt.j?.counts?.terminalNotifications === 1, { decided: tieRec.j?.decided, c: tieSt.j?.counts });

const re = accept('AUD-M4RE', `node ${writeHangScript}`);
const mid = recover(re.j.runId);
check('A4 mid-flight recover no decision, no relaunch', mid.j?.decided?.length === 0 && mid.j?.launches?.length === 0 && mid.j?.state === 'running', mid.j);
killGroup(re.j.pid);
check('A4 SIGKILL group gone', groupGone(re.j.pid, 5000), re.j.pid);
const reRec = recover(re.j.runId);
const reSt = status(re.j.runId);
check('A4 fresh pass succeeds without relaunch (launches=1)', reRec.j?.state === 'succeeded' && reRec.j?.decided?.includes('succeeded:a1') && reSt.j?.counts?.launches === 1, { r: reRec.j?.decided, c: reSt.j?.counts });
const reRows = rows(re.j.runId);
check('A4 process_exit recovered:true, exactly one attempt_started', reRows.some((r) => r.type === 'process_exit' && r.payload?.recovered === true) && reRows.filter((r) => r.type === 'attempt_started').length === 1, reRows.map((r) => r.type));

const dr = accept('AUD-M4DRAIN', `node ${hangScript}`);
const stop = flow(['job', 'stop', '--drain', '--max-wait', '3000', ...L, '--json']);
check('A4 stop --drain exit 0 accepting=false drained', stop.status === 0 && stop.j?.accepting === false && stop.j?.drained?.length >= 1, stop.stdout.slice(0, 300));
check('A4 drained group gone', groupGone(dr.j.pid, 6000), dr.j.pid);
const refused = accept('AUD-M4STOP', null);
check('A4 intake closed refuses new accept exit 1', refused.status === 1 && /intake_closed|intake is closed/.test(refused.stdout), { exit: refused.status, out: refused.stdout.slice(0, 200) });
const resume = flow(['job', 'resume', ...L, '--json']);
check('A4 resume exit 0', resume.status === 0, resume.stdout.slice(0, 200));
const after = accept('AUD-M4AFTER', `node ${okScript}`);
check('A4 accept works after resume', after.status === 0 && after.j?.accepted === true, after.stdout.slice(0, 200));
groupGone(after.j.pid, 8000);
recover(after.j.runId);

// ================= P2-1 real check-return =================
console.log('--- P2-1 ---');
const crRed = accept('AUD-P21R', `node ${redScript}`, { delivery: { requireCommit: false, checkReturn: true, base: 'HEAD' } });
groupGone(crRed.j.pid, 8000);
const crRedRec = recover(crRed.j.runId);
const crRedSt = status(crRed.j.runId);
check('P2-1 red receipt → verification_failed delivered=true ok=false', crRedRec.j?.decided?.includes('park:delivery_failed:verification_failed') && crRedSt.j?.delivery?.delivered === true && crRedSt.j?.delivery?.ok === false && crRedSt.j?.delivery?.failure === 'verification_failed', { decided: crRedRec.j?.decided, d: crRedSt.j?.delivery });
const crGreen = accept('AUD-P21G', `node ${okScript}`, { delivery: { requireCommit: false, checkReturn: true, base: 'HEAD' } });
groupGone(crGreen.j.pid, 8000);
const crGreenRec = recover(crGreen.j.runId);
check('P2-1 green receipt → succeeded via REAL check-return', crGreenRec.j?.state === 'succeeded', crGreenRec.stdout.slice(0, 300));
const crSummary = rows(crGreen.j.runId).find((r) => r.type === 'delivery_verified')?.payload?.checkReturn;
check('P2-1 delivery_verified carries real checkReturn summary 0/<n>', typeof crSummary === 'string' && /^0\/\d+$/.test(crSummary), crSummary);

// ================= negatives =================
console.log('--- negatives ---');
const unk = flow(['job', 'status', '--run', '11111111-2222-3333-4444-555555555555', ...L, '--json']);
check('NEG unknown run exit 2 ok:false no stack', unk.status === 2 && unk.j?.ok === false && !unk.stderr.includes('    at '), { exit: unk.status });
const noRun = flow(['job', 'status', ...L, '--json']);
check('NEG missing --run exit 2', noRun.status === 2, noRun.status);
const badSub = flow(['job', 'wat', '--json']);
check('NEG unknown subcommand exit 2', badSub.status === 2, badSub.status);

// cleanup
for (const pid of pids) killGroup(pid);
console.log(`SUMMARY pass=${pass} fail=${fail}`);
console.log('FACTS ' + JSON.stringify(facts));
rmSync(root, { recursive: true, force: true });
process.exit(fail > 0 ? 1 : 0);
