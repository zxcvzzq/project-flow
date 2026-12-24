// Independent read-only audit verification for C5 (PF-SCHED-MVP1-AUD).
// Read-only zero-write snapshots, JSON channel purity for all 8 subcommands, arg-error exit 2 without stack.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-aud';
const CLI = join(WT, 'src/cli.ts');
const NOW = '2026-12-24T00:00:00.000Z';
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
function singleLineJson(res) {
  if (typeof res.stdout !== 'string' || !res.stdout.endsWith('\n')) return { ok: false, why: 'no trailing newline' };
  const lines = res.stdout.slice(0, -1).split('\n');
  if (lines.length !== 1) return { ok: false, why: 'lines=' + lines.length };
  let j = null; try { j = JSON.parse(lines[0]); } catch { return { ok: false, why: 'not JSON: ' + lines[0].slice(0, 120) }; }
  return { ok: typeof j === 'object' && j !== null && !Array.isArray(j), json: j };
}
function git(repo, args) {
  const p = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'aud', GIT_AUTHOR_EMAIL: 'aud@example.invalid', GIT_COMMITTER_NAME: 'aud', GIT_COMMITTER_EMAIL: 'aud@example.invalid' } });
  if (p.status !== 0) throw new Error('git failed: ' + p.stderr);
  return p.stdout.trim();
}
function makeFixture(enqueueNow) {
  const root = mkdtempSync(join(tmpdir(), 'pf-aud-c5-'));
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
  const manifest = { schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId: 'batch-c5', origin: 'lead-after-owner-discussion', approvalRef: 'APR-AUD', approvedPlanSha256: sha(readFileSync(join(repo, planRel))), setupCommit, planPath: planRel, taskIds: ['B1', 'A1'], auditPairs: [{ auditorTaskId: 'A1', targetTaskIds: ['B1'] }] };
  const manifestPath = join(root, 'manifest.json'); writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const stateDir = join(root, 'state');
  const init = run(['sched', 'init', '--state-dir=' + stateDir, '--repo=' + repo, '--models=' + modelsPath, '--now=' + NOW, '--json']);
  let enq = null;
  if (enqueueNow) enq = run(['sched', 'enqueue', '--state-dir=' + stateDir, '--manifest=' + manifestPath, '--now=' + NOW, '--json']);
  return { root, repo, stateDir, manifestPath, manifest, modelsPath, init, enq, setupCommit };
}
const evPath = (env, name) => join(env.root, name);

// ---- A. zero-write snapshots (fresh init, no batch) ----
{
  const env = makeFixture(false);
  check('C5-fixture-init-json-clean', env.init.status === 0 && singleLineJson(env.init).ok && env.init.stderr === '', 'exit=' + env.init.status);
  const before = { state: snap(env.stateDir), repo: snap(env.repo) };
  const s = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']);
  const ed = run(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + env.manifestPath, '--now=' + NOW, '--dry-run', '--json']);
  const td = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const rd = run(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const after = { state: snap(env.stateDir), repo: snap(env.repo) };
  check('C5-zero-write-fresh-all-four', JSON.stringify(before) === JSON.stringify(after), 'stateEqual=' + (JSON.stringify(before.state) === JSON.stringify(after.state)) + ' repoEqual=' + (JSON.stringify(before.repo) === JSON.stringify(after.repo)));
  check('C5-zero-write-fresh-exits', s.status === 0 && ed.status === 0 && td.status === 0 && rd.status === 0, 'status=' + s.status + ' enqueueDry=' + ed.status + ' tickDry=' + td.status + ' recoverDry=' + rd.status);
  check('C5-dryrun-activePolls-zero', singleLineJson(ed).json?.activePolls === 0 && singleLineJson(td).json?.activePolls === 0 && singleLineJson(rd).json?.activePolls === 0, 'all activePolls 0');
}
// ---- B. zero-write after enqueue & after a manual claim ----
{
  const env = makeFixture(true);
  check('C5-fixture-enqueue-json-clean', env.enq.status === 0 && singleLineJson(env.enq).ok && env.enq.stderr === '', 'exit=' + env.enq.status);
  const before = { state: snap(env.stateDir), repo: snap(env.repo) };
  const s = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']);
  const td = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const rd = run(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const after = { state: snap(env.stateDir), repo: snap(env.repo) };
  check('C5-zero-write-enqueued-three', JSON.stringify(before) === JSON.stringify(after), 'stateEqual=' + (JSON.stringify(before.state) === JSON.stringify(after.state)) + ' repoEqual=' + (JSON.stringify(before.repo) === JSON.stringify(after.repo)));
  check('C5-zero-write-enqueued-exits', s.status === 0 && td.status === 0 && rd.status === 0, 'status=' + s.status + ' tickDry=' + td.status + ' recoverDry=' + rd.status);
  // capture tick --dry-run shape (must not write)
  const tdj = singleLineJson(td).json;
  console.log('[tick-dry] ' + JSON.stringify({ exit: td.status, keys: Object.keys(tdj ?? {}), dispatched: tdj?.dispatched?.length, dryRun: tdj?.dryRun }));
  // manual tick claim -> recover --dry-run, tick --dry-run, status zero write
  const tick = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const tj = singleLineJson(tick).json;
  const disp = tj?.dispatched?.[0];
  const before2 = { state: snap(env.stateDir), repo: snap(env.repo) };
  const s2 = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']);
  const td2 = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const rd2 = run(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const after2 = { state: snap(env.stateDir), repo: snap(env.repo) };
  check('C5-zero-write-claimed-three', JSON.stringify(before2) === JSON.stringify(after2), 'stateEqual=' + (JSON.stringify(before2.state) === JSON.stringify(after2.state)) + ' repoEqual=' + (JSON.stringify(before2.repo) === JSON.stringify(after2.repo)));
  check('C5-zero-write-claimed-exits', s2.status === 0 && td2.status === 0 && rd2.status === 0, 'status=' + s2.status + ' tickDry=' + td2.status + ' recoverDry=' + rd2.status + ' recoverReclaimed=' + JSON.stringify(singleLineJson(rd2).json?.reclaimed?.length));
  console.log('[claimed-dry] ' + JSON.stringify({ tick: tick.status, dispatched: tj?.dispatched?.length, recoverDry: singleLineJson(rd2).json?.reclaimed?.length, recoveredQuarantined: singleLineJson(rd2).json?.quarantined?.length }));
}

// ---- C. all 8 subcommands --json purity (valid invocation) ----
{
  const env = makeFixture(true);
  const cmdResults = {};
  const record = (name, res, expectExit = 0) => {
    cmdResults[name] = res;
    const p = singleLineJson(res);
    const clean = p.ok && res.stderr === '' && !/\n\s+at /u.test(res.stdout + res.stderr) && res.status === expectExit;
    check('C5-json-' + name, clean, 'exit=' + res.status + ' stdoutLines=' + (res.stdout ? res.stdout.replace(/\n$/u, '').split('\n').length : 0) + ' stderr=' + JSON.stringify(res.stderr.slice(0, 80)) + ' errCode=' + (p.json?.error?.code ?? p.json?.action ?? '') + (p.ok ? '' : ' why=' + p.why));
    return p.json;
  };
  record('init', env.init);
  record('enqueue', env.enq);
  record('status', run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']));
  const tick = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const tj = record('tick', tick);
  const disp = tj?.dispatched?.[0]?.dispatchId;
  record('tick-dry-run', run(['sched', 'tick', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']));
  const fb1 = evPath(env, 'fb-delivered.json');
  writeFileSync(fb1, JSON.stringify({ eventId: 'c5-fb-1', taskId: 'B1', dispatchId: disp, role: 'builder', exitCode: 0, deliveryCommit: env.setupCommit, deliveryTree: 'd'.repeat(40), receiptPath: 'docs/engineering/tasks/交付-B1.md', mechanicalCheck: { ok: true, findings: [] } }) + '\n');
  record('feedback', run(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + fb1, '--now=' + NOW, '--json']));
  // claim the auditor and deliver an accepted audit -> opens lead adoption escalation
  const tick2 = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const t2j = singleLineJson(tick2).json;
  const adisp = (t2j?.dispatched ?? []).find((d) => d.taskId === 'A1')?.dispatchId;
  const fb2 = evPath(env, 'fb-audit.json');
  writeFileSync(fb2, JSON.stringify({ eventId: 'c5-fb-2', taskId: 'A1', dispatchId: adisp, role: 'auditor', exitCode: 0, auditConclusion: 'ACCEPTED_WITH_LIMITATION' }) + '\n');
  const fa = run(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + fb2, '--now=' + NOW, '--json']);
  record('feedback-audit', fa);
  const st = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']);
  const stj = singleLineJson(st).json;
  const open = stj?.openEscalations ?? [];
  console.log('[escalations] ' + JSON.stringify(open.map((e) => ({ id: e.escalationId, taskId: e.taskId, trigger: e.trigger, target: e.target }))));
  const esc = open.find((e) => e.trigger === 'lead_adoption_required') ?? open[0];
  const resPath = evPath(env, 'resolution.json');
  writeFileSync(resPath, JSON.stringify({ code: 'adopt_and_close', note: 'audited adoption', resolvedBy: 'auditor', resolvedAt: NOW }) + '\n');
  const escRes = run(['sched', 'escalate', '--state-dir=' + env.stateDir, '--id=' + esc?.escalationId, '--resolution=' + resPath, '--now=' + NOW, '--json']);
  record('escalate', escRes);
  record('recover', run(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--json']));
  // cancel fresh fixture
  const env2 = makeFixture(true);
  record('cancel', run(['sched', 'cancel', '--state-dir=' + env2.stateDir, '--task=B1', '--reason=audit cancel', '--now=' + NOW, '--json']));
  check('C5-all-eight-commands-covered', ['init', 'enqueue', 'tick', 'feedback', 'status', 'escalate', 'recover', 'cancel'].every((n) => cmdResults[n] !== undefined), 'covered=init,enqueue,tick,feedback,status,escalate,recover,cancel');
  // Json error shape of enqueue-dry-run after enqueued (exit 1) still single line
  const edAfter = run(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + env.manifestPath, '--now=' + NOW, '--dry-run', '--json']);
  const ped = singleLineJson(edAfter);
  check('C5-json-enqueue-dry-after-enqueued', ped.ok && edAfter.stderr === '' && edAfter.status === 1 && ped.json?.error?.code === 'ENQUEUE_GATE_REJECTED', 'exit=' + edAfter.status + ' error=' + JSON.stringify(ped.json?.error?.code));
  // all records single-line checked; summarize
  console.log('[json-purity] ' + JSON.stringify(Object.fromEntries(Object.entries(cmdResults).map(([k, v]) => [k, v.status]))));
}

// ---- D. wrong-argument exit 2 without stack (all 8 subcommands) ----
{
  const cases = [
    ['init', ['sched', 'init', '--json']],
    ['enqueue', ['sched', 'enqueue', '--json']],
    ['tick', ['sched', 'tick', '--json']],
    ['feedback', ['sched', 'feedback', '--json']],
    ['status', ['sched', 'status', '--json']],
    ['escalate', ['sched', 'escalate', '--json']],
    ['recover', ['sched', 'recover', '--json']],
    ['cancel', ['sched', 'cancel', '--json']],
  ];
  for (const [name, args] of cases) {
    const res = run(args);
    const p = singleLineJson(res);
    const clean = res.status === 2 && p.ok && p.json?.ok === false && res.stderr === '' && !/\n\s+at |Error:\s*\n\s+at /u.test(res.stdout + res.stderr) && typeof p.json?.error?.code === 'string';
    check('C5-arg-error-' + name, clean, 'exit=' + res.status + ' ok=' + p.json?.ok + ' code=' + p.json?.error?.code + ' stderr=' + JSON.stringify(res.stderr.slice(0, 60)) + (p.ok ? '' : ' why=' + p.why));
  }
  // invalid flag / invalid JSON also exit 2 clean
  const env = makeFixture(true);
  const badFlag = run(['sched', 'status', '--state-dir=' + env.stateDir, '--bogus', '--json']);
  const pb = singleLineJson(badFlag);
  check('C5-arg-error-unknown-flag', badFlag.status === 2 && pb.ok && pb.json?.error?.code === 'INVALID_ARGUMENTS' && badFlag.stderr === '', 'exit=' + badFlag.status + ' error=' + JSON.stringify(pb.json?.error));
  const badJson = evPath(env, 'broken.json'); writeFileSync(badJson, '{oops');
  const badRes = run(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + badJson, '--json']);
  const pj2 = singleLineJson(badRes);
  check('C5-arg-error-invalid-json', badRes.status === 2 && pj2.ok && pj2.json?.error?.code === 'INVALID_JSON' && badRes.stderr === '', 'exit=' + badRes.status + ' error=' + JSON.stringify(pj2.json?.error));
}

console.log(JSON.stringify({ pass: out.pass, fail: out.fail, checks: out.checks }, null, 2));
process.exitCode = out.fail === 0 ? 0 : 1;
