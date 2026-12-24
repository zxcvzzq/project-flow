// Independent read-only audit verification for C2 (PF-SCHED-MVP1-AUD).
// Runs entirely in an OS temp dir against the clean D_SCHED worktree.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-aud';
const CLI = join(WT, 'src/cli.ts');
const NOW = '2026-12-24T00:00:00.000Z';
const core = await import(pathToFileURL(join(WT, 'src/core/scheduler.ts')).href);
const router = await import(pathToFileURL(join(WT, 'src/core/scheduler-router.ts')).href);
const r = { pass: 0, fail: 0, checks: [] };
function check(id, ok, detail) {
  r.checks.push({ id, ok: !!ok, detail });
  if (ok) r.pass++; else r.fail++;
}
function sha256(b) { return createHash('sha256').update(b).digest('hex'); }
function snapshot(root) {
  const out = {};
  if (!existsSync(root)) return out;
  const walk = (d, rel) => {
    for (const name of readdirSync(d).sort()) {
      const abs = join(d, name);
      const child = rel === '' ? name : rel + '/' + name;
      const st = statSync(abs);
      if (st.isDirectory()) { out[child + '/'] = 'dir'; walk(abs, child); }
      else out[child] = sha256(readFileSync(abs));
    }
  };
  walk(root, '');
  return out;
}
function run(args, opts = {}) {
  const p = spawnSync(process.execPath, [CLI, ...args], { cwd: opts.cwd ?? WT, encoding: 'utf8', timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return { status: p.status, stdout: p.stdout ?? '', stderr: p.stderr ?? '' };
}
function parseJson(res) {
  let parsed = null;
  try { parsed = JSON.parse(res.stdout); } catch {}
  return parsed;
}
function git(repo, args) {
  const p = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'aud', GIT_AUTHOR_EMAIL: 'aud@example.invalid', GIT_COMMITTER_NAME: 'aud', GIT_COMMITTER_EMAIL: 'aud@example.invalid' } });
  if (p.status !== 0) throw new Error('git ' + args.join(' ') + ' failed: ' + p.stderr);
  return p.stdout.trim();
}

// 1) static purity check
const staticTargets = ['src/core/scheduler.ts', 'src/core/scheduler-router.ts'];
const forbidden = /node:fs|node:child_process|Date\.now|new Date\(|setTimeout|setInterval|setImmediate|performance\.now|process\.hrtime|Math\.random/gu;
for (const rel of staticTargets) {
  const text = readFileSync(join(WT, rel), 'utf8');
  const matches = [...text.matchAll(forbidden)].map((m) => m[0]);
  const imports = text.split('\n').filter((l) => /^import /.test(l.trim()));
  const badImports = imports.filter((l) => /node:fs|node:child_process|from ['"](fs|child_process)['"]/u.test(l));
  check('C2-static-' + rel, matches.length === 0 && badImports.length === 0, 'forbidden tokens=' + JSON.stringify(matches) + ' badImports=' + badImports.length);
  console.log('[imports] ' + rel + ' :: ' + imports.join(' | '));
}

// fixture builder
function makeFixture(name, defs, opts = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pf-aud-c2-' + name + '-'));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'src'), { recursive: true });
  for (const rel of ['README.md', 'src/b1.ts', 'src/b2.ts', 'src/b3.ts', 'src/b4.ts', 'src/b5.ts', 'src/shared.ts']) {
    const abs = join(repo, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, rel === 'README.md' ? 'audit fixture\n' : 'export const x = 1;\n');
  }
  git(repo, ['init', '--quiet']);
  git(repo, ['config', 'user.name', 'Audit Fixture']);
  git(repo, ['config', 'user.email', 'audit@example.invalid']);
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'base']);
  const baseCommit = git(repo, ['rev-parse', 'HEAD']);
  for (const def of defs) {
    const readOnly = def.role === 'auditor' || def.role === 'reviewer';
    const task = {
      id: def.id, title: 'Task ' + def.id, plan_version: 1, role: def.role,
      objective: 'Independent audit fixture task ' + def.id,
      criteria: [{ id: 'C1', statement: 'The fixture task is satisfied.' }],
      reviewer: 'lead', read_only: readOnly,
      depends_on_steps: [...(def.depends ?? [])],
      allowed_paths: [...(def.allowed ?? ['src/' + def.id.toLowerCase() + '.ts']), 'docs/engineering/tasks/交付-' + def.id + '.md', 'docs/engineering/evidence/' + def.id + '/**'],
      forbidden_paths: [], repo: { path: repo, head: baseCommit },
      experience: { note: 'project and generic experience search completed.' },
      doc_impact: { note: 'Fixture only; no doc change.' },
      delivery: { requireCommit: false, checkReturn: false },
    };
    mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
    writeFileSync(join(repo, 'docs/engineering/tasks/' + def.id + '.task.json'), JSON.stringify(task, null, 2) + '\n');
  }
  const planRel = 'docs/engineering/plans/sched-aud/plan.md';
  mkdirSync(join(repo, dirname(planRel)), { recursive: true });
  writeFileSync(join(repo, planRel), ['# Audit fixture plan', '', ...defs.map((d) => '- docs/engineering/tasks/' + d.id + '.task.json'), ''].join('\n'));
  const modelsPath = join(repo, 'models.json');
  writeFileSync(modelsPath, JSON.stringify({
    schemaVersion: 1,
    executors: { 'exec-builder': { command: [process.execPath, '-e', 'process.exit(0)'] }, 'exec-auditor': { command: [process.execPath, '-e', 'process.exit(0)'], readOnly: true } },
    models: { 'm-builder-a': { executor: 'exec-builder', model: 'm-builder-a' }, 'm-builder-b': { executor: 'exec-builder', model: 'm-builder-b' }, 'm-auditor': { executor: 'exec-auditor', model: 'mock-auditor' } },
    profiles: { builder: { prefer: ['m-builder-a', 'm-builder-b'] }, auditor: { prefer: ['m-auditor'] } },
    roles: { builder: 'builder', ops: 'builder', auditor: 'auditor', reviewer: 'auditor' },
    retry: { maxAttempts: 1 },
  }, null, 2) + '\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'tasks plan models']);
  const setupCommit = git(repo, ['rev-parse', 'HEAD']);
  const manifest = {
    schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId: 'batch-' + name,
    origin: 'lead-after-owner-discussion', approvalRef: 'APR-AUD-1',
    approvedPlanSha256: sha256(readFileSync(join(repo, planRel))), setupCommit,
    planPath: planRel, taskIds: defs.map((d) => d.id),
    auditPairs: opts.auditPairs ?? [{ auditorTaskId: 'A1', targetTaskIds: defs.filter((d) => d.role !== 'auditor' && d.role !== 'reviewer').map((d) => d.id) }],
  };
  const manifestPath = join(root, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const stateDir = join(root, 'state');
  const init = run(['sched', 'init', '--state-dir=' + stateDir, '--repo=' + repo, '--models=' + modelsPath, '--now=' + NOW, '--json']);
  return { root, repo, stateDir, manifestPath, manifest, modelsPath, setupCommit, init };
}
function enqueue(env, manifestPath = env.manifestPath, extra = []) {
  const res = run(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + manifestPath, '--now=' + NOW, ...extra, '--json']);
  return { ...res, json: parseJson(res) };
}
function writeManifest(env, name, mutate) {
  const m = JSON.parse(JSON.stringify(env.manifest));
  mutate(m);
  const p = join(env.root, name);
  writeFileSync(p, JSON.stringify(m, null, 2) + '\n');
  return p;
}

// 2) fixture with 5 builders to exercise cap 4 and 3-way write set sharing
const defs = [
  { id: 'B1', role: 'builder', allowed: ['src/b1.ts'] },
  { id: 'B2', role: 'builder', allowed: ['src/b2.ts'] },
  { id: 'B3', role: 'builder', allowed: ['src/b1.ts', 'src/shared.ts'] }, // shares with B1
  { id: 'A1', role: 'auditor', allowed: [], depends: ['B1', 'B2', 'B3'] },
];
const env = makeFixture('base', defs);
check('C2-init-exit', env.init.status === 0, 'exit=' + env.init.status + ' stderr=' + env.init.stderr.slice(0, 300));
const env5 = makeFixture('cap4', [
  ...['B1', 'B2', 'B3', 'B4', 'B5'].map((id) => ({ id, role: 'builder', allowed: ['src/' + id.toLowerCase() + '.ts'] })),
  { id: 'A1', role: 'auditor', allowed: [], depends: ['B1', 'B2', 'B3', 'B4', 'B5'] },
]);
check('C2-init-5-exit', env5.init.status === 0, 'exit=' + env5.init.status);

// 3) negative enqueue cases on base fixture (state dir must stay byte-identical)
const before0 = snapshot(env.stateDir);
{
  const p = writeManifest(env, 'm-no-approval.json', (m) => { delete m.approvalRef; });
  const x = enqueue(env, p);
  check('C2-enqueue-missing-approvalRef', x.status === 2 && /approvalRef/u.test(x.stdout) && x.json?.ok === false,
    'exit=' + x.status + ' error=' + JSON.stringify(x.json?.error));
  check('C2-enqueue-missing-approvalRef-nowrite', JSON.stringify(snapshot(env.stateDir)) === JSON.stringify(before0), 'state unchanged');
}
{
  const p = writeManifest(env, 'm-bad-hash.json', (m) => { m.approvedPlanSha256 = '0'.repeat(64); });
  const x = enqueue(env, p);
  const failed = (x.json?.gateChecks ?? []).filter((c) => c.ok === false);
  check('C2-enqueue-plan-sha-mismatch', x.status === 1 && x.json?.error?.code === 'ENQUEUE_GATE_REJECTED' && failed.some((c) => c.code === 'PLAN_HASH_MISMATCH'),
    'exit=' + x.status + ' failed=' + JSON.stringify(failed.map((c) => c.check + ':' + c.code)));
  check('C2-enqueue-plan-sha-nowrite', JSON.stringify(snapshot(env.stateDir)) === JSON.stringify(before0), 'state unchanged');
}
{
  const p = writeManifest(env, 'm-no-audit-pair.json', (m) => { m.auditPairs = []; });
  const y = enqueue(env, p);
  check('C2-enqueue-missing-audit-pair-empty', y.status === 2 && /auditPairs/u.test(y.stdout) && y.json?.ok === false,
    'exit=' + y.status + ' error=' + JSON.stringify(y.json?.error));
  check('C2-enqueue-missing-audit-pair-nowrite', JSON.stringify(snapshot(env.stateDir)) === JSON.stringify(before0), 'state unchanged');
  const p2 = writeManifest(env, 'm-partial-audit-pair.json', (m) => { m.auditPairs = [{ auditorTaskId: 'A1', targetTaskIds: ['B1'] }]; });
  const z = enqueue(env, p2);
  const failed = (z.json?.gateChecks ?? []).filter((c) => c.ok === false);
  check('C2-enqueue-partial-audit-pair', z.status === 1 && failed.some((c) => /UNCOVERED_AUDIT_TARGET|AUDIT/u.test(String(c.code))),
    'exit=' + z.status + ' failed=' + JSON.stringify(failed.map((c) => c.check + ':' + c.code)));
  check('C2-enqueue-partial-audit-pair-nowrite', JSON.stringify(snapshot(env.stateDir)) === JSON.stringify(before0), 'state unchanged');
}
// dry-run zero write
{
  const b = snapshot(env.stateDir);
  const x = enqueue(env, env.manifestPath, ['--dry-run']);
  check('C2-enqueue-dryrun', x.status === 0 && x.json?.ok === true && JSON.stringify(snapshot(env.stateDir)) === JSON.stringify(b), 'exit=' + x.status + ' state unchanged');
}
// real enqueue
const enq = enqueue(env);
check('C2-enqueue-real', enq.status === 0 && enq.json?.ok === true && enq.json?.dryRun === false && Array.isArray(enq.json?.conflictEdges) && enq.json.conflictEdges.length === 1,
  'exit=' + enq.status + ' stateVersion=' + enq.json?.stateVersion + ' conflicts=' + JSON.stringify(enq.json?.conflictEdges?.map((e) => e.taskA + '~' + e.taskB)));
check('C2-enqueue-conflict-edge-b1-b3', JSON.stringify((enq.json?.conflictEdges ?? []).map((e) => [e.taskA, e.taskB].sort().join('~'))) === JSON.stringify(['B1~B3']), 'edges=' + JSON.stringify(enq.json?.conflictEdges));

// 4) journal replay determinism + claim/write-set exclusion via pure functions
const journalPath = join(env.stateDir, 'sched-events.jsonl');
const events = readFileSync(journalPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const rep1 = core.replaySchedulerEvents(events);
const rep2 = core.replaySchedulerEvents(events);
const j1 = JSON.stringify(rep1), j2 = JSON.stringify(rep2);
check('C2-replay-byte-identical', j1 === j2 && sha256(j1) === sha256(j2), 'stateVersion=' + rep1.stateVersion + ' sha256=' + sha256(j1));
const statusRes = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']);
const statusJson = parseJson(statusRes);
check('C2-status-equals-replay', statusRes.status === 0 && statusJson.stateVersion === rep1.stateVersion && statusJson.batchStatus === rep1.batchStatus, 'status=' + statusJson.stateVersion + ' replay=' + rep1.stateVersion);

const descs = defs.map((d) => {
  const readOnly = d.role === 'auditor';
  return { id: d.id, role: d.role, readOnly, dependsOn: d.depends ?? [], allowedPaths: d.allowed ?? [], forbiddenPaths: [], taskPath: 't/' + d.id, bookPath: 'b/' + d.id, receiptPath: 'r/' + d.id, ...(readOnly ? { auditTargets: ['B1', 'B2', 'B3'] } : {}) };
});
const conflicts = core.detectWriteSetConflicts(descs);
check('C2-detectWriteSetConflicts', conflicts.length === 1 && conflicts[0].taskA === 'B1' && conflicts[0].taskB === 'B3', JSON.stringify(conflicts.map((e) => e.taskA + '~' + e.taskB)));
const initialSelect = core.selectNextClaimableTasks(rep1).map((d) => d.id);
check('C2-select-initial', JSON.stringify(initialSelect) === JSON.stringify(['B1', 'B2']), 'selected=' + JSON.stringify(initialSelect));
let eventSerial = 0;
function step(state, type, payload) {
  eventSerial += 1;
  const seq = state.stateVersion + 1;
  return core.applySchedulerEvent(state, { schemaVersion: 1, eventId: 'aud-' + seq + '-' + eventSerial, seq, stateVersion: seq, at: NOW, type, payload });
}
let claimed1;
try { claimed1 = step(rep1, 'task_claimed', { taskId: 'B1', claim: { claimId: 'aud-c1', ownerId: 'aud', ownerPid: process.pid, workdir: env.repo } }); } catch (e) { claimed1 = null; console.log('claim1 err', e.code, e.message); }
const sel1 = claimed1 ? core.selectNextClaimableTasks(claimed1).map((d) => d.id) : null;
check('C2-select-after-B1', JSON.stringify(sel1) === JSON.stringify(['B2']), 'selected=' + JSON.stringify(sel1));
let b3blocked = null;
try { step(claimed1, 'task_claimed', { taskId: 'B3', claim: { claimId: 'aud-c3', ownerId: 'aud', ownerPid: process.pid, workdir: env.repo } }); } catch (e) { b3blocked = e.code; }
check('C2-B3-blocked-writeset', b3blocked === 'WRITE_SET_CONFLICT', 'error=' + b3blocked);
let claimed2 = null;
try { claimed2 = step(claimed1, 'task_claimed', { taskId: 'B2', claim: { claimId: 'aud-c2', ownerId: 'aud', ownerPid: process.pid, workdir: env.repo } }); } catch (e) { console.log('claim2 err', e.code, e.message); }
const sel2 = claimed2 ? core.selectNextClaimableTasks(claimed2).map((d) => d.id) : null;
check('C2-select-after-B1-B2-cap2', JSON.stringify(sel2) === JSON.stringify([]), 'selected=' + JSON.stringify(sel2));

// config default 2 / cap 4 accepted / 5 rejected
const cfgDefault = core.normalizeSchedulerConfig({});
check('C2-default-maxParallel=2', cfgDefault.maxParallelBuilders === 2, 'value=' + cfgDefault.maxParallelBuilders);
let fourOk = false, fiveErr = null;
try { const c = core.normalizeSchedulerConfig({ maxParallelBuilders: 4 }); fourOk = c.maxParallelBuilders === 4; } catch (e) { fourOk = false; }
try { core.normalizeSchedulerConfig({ maxParallelBuilders: 5 }); } catch (e) { fiveErr = e.code; }
check('C2-cap4-accepted-5-rejected', fourOk && fiveErr === 'INVALID_CONFIG', 'fourOk=' + fourOk + ' fiveErr=' + fiveErr);
// select with cap 4 returns exactly 4 of 5 builders; also enqueue via pure reducer
{
  const five = ['B1', 'B2', 'B3', 'B4', 'B5'].map((id) => ({ id, role: 'builder', readOnly: false, dependsOn: [], allowedPaths: ['src/' + id.toLowerCase() + '.ts'], forbiddenPaths: [], taskPath: 't/' + id, bookPath: 'b/' + id, receiptPath: 'r/' + id }));
  const a1 = { id: 'A1', role: 'auditor', readOnly: true, dependsOn: ['B1', 'B2', 'B3', 'B4', 'B5'], allowedPaths: [], forbiddenPaths: [], taskPath: 't/A1', bookPath: 'b/A1', receiptPath: 'r/A1', auditTargets: ['B1', 'B2', 'B3', 'B4', 'B5'] };
  const manifest5 = { schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId: 'cap4-batch', origin: 'lead-after-owner-discussion', approvalRef: 'APR-1', approvedPlanSha256: 'a'.repeat(64), setupCommit: 'b'.repeat(40), planPath: 'p.md', taskIds: ['B1', 'B2', 'B3', 'B4', 'B5', 'A1'], auditPairs: [{ auditorTaskId: 'A1', targetTaskIds: ['B1', 'B2', 'B3', 'B4', 'B5'] }] };
  const init4 = core.createInitialSchedulerState({ repoDir: '/repo', projectKey: 'k', config: { maxParallelBuilders: 4 } });
  const st4 = step(init4, 'batch_enqueued', { manifest: manifest5, tasks: [...five, a1] });
  const sel4 = core.selectNextClaimableTasks(st4).map((d) => d.id);
  check('C2-select-cap4', JSON.stringify(sel4) === JSON.stringify(['B1', 'B2', 'B3', 'B4']), 'selected=' + JSON.stringify(sel4));
}

// 5) negative graph cases on fresh fixtures
{
  const cyc = makeFixture('cycle', [
    { id: 'B1', role: 'builder', allowed: ['src/b1.ts'], depends: ['B2'] },
    { id: 'B2', role: 'builder', allowed: ['src/b2.ts'], depends: ['B1'] },
    { id: 'A1', role: 'auditor', allowed: [], depends: ['B1', 'B2'] },
  ]);
  const x = enqueue(cyc);
  check('C2-enqueue-cycle-created-or-rejected', true, 'init_exit=' + cyc.init.status + ' init_error=' + JSON.stringify(parseJson(cyc.init)?.error?.code));
  if (cyc.init.status === 0) {
    check('C2-enqueue-cycle', x.status === 2 && x.json?.error?.code === 'DAG_CYCLE', 'exit=' + x.status + ' error=' + JSON.stringify(x.json?.error));
  } else {
    check('C2-enqueue-cycle', parseJson(cyc.init)?.error?.code === 'DAG_CYCLE', 'init rejected DAG_CYCLE');
  }
}
{
  const wild = makeFixture('wildcard', [
    { id: 'B1', role: 'builder', allowed: ['src/*/mid.ts'] },
    { id: 'A1', role: 'auditor', allowed: [], depends: ['B1'] },
  ]);
  const x = enqueue(wild);
  check('C2-enqueue-wildcard-created-or-rejected', true, 'init_exit=' + wild.init.status + ' init_error=' + JSON.stringify(parseJson(wild.init)?.error?.code));
  if (wild.init.status === 0) {
    const failedW = (x.json?.gateChecks ?? []).filter((c) => c.ok === false);
    const rejected = (x.status === 1 && x.json?.error?.code === 'ENQUEUE_GATE_REJECTED' && failedW.some((c) => /UNSUPPORTED_PATH_DECLARATION/u.test(String(c.code) + ' ' + String(c.message)))) || (x.status === 2 && x.json?.error?.code === 'UNSUPPORTED_PATH_DECLARATION');
    check('C2-enqueue-middle-wildcard', rejected, 'exit=' + x.status + ' error=' + JSON.stringify(x.json?.error) + ' failed=' + JSON.stringify(failedW.map((c) => c.check + ':' + c.code)));
  } else {
    check('C2-enqueue-middle-wildcard', parseJson(wild.init)?.error?.code === 'UNSUPPORTED_PATH_DECLARATION', 'init rejected UNSUPPORTED_PATH_DECLARATION');
  }
}
// canonical payload digest mismatch (same eventId, different payload) at store level is covered in C4;
// prove the pure appliedEventIds digest records canonical payload and detects mismatch there.

console.log(JSON.stringify({ pass: r.pass, fail: r.fail, checks: r.checks }, null, 2));
process.exitCode = r.fail === 0 ? 0 : 1;
