// Independent read-only F-01 real-CLI probe (auditor-authored).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const WT = process.argv[2];
if (!WT) { console.error('usage: node probe-cli.mjs <D_REWORK-root>'); process.exit(2); }
const CLI = path.join(WT, 'src', 'cli.ts');
const BRIDGE = '/private/tmp/pf-rework-audit/cli-bridge.cjs';
const ROOT = '/private/tmp/pf-rework-audit/cli-cases';
fs.mkdirSync(ROOT, { recursive: true });
let checkCount = 0;
function check(id, cond, detail) {
  checkCount += 1;
  if (cond) { console.log('PASS ' + id + ' :: ' + detail); return; }
  console.log('FAIL ' + id + ' :: ' + detail);
  throw new Error('probe check failed: ' + id);
}
function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ' failed: ' + r.stderr);
  return (r.stdout ?? '').trim();
}
let nowCounter = 0;
function nowIso() { nowCounter += 1; return new Date(Date.parse('2026-12-25T02:00:00.000Z') + nowCounter * 1000).toISOString(); }
function runCli(args, cwd) {
  const r = spawnSync(process.execPath, [CLI, 'sched', ...args], { cwd, encoding: 'utf8', timeout: 120000 });
  return { code: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
function parseJson(r, label) {
  try { return JSON.parse(r.stdout.trim()); } catch (error) {
    throw new Error(label + ': stdout is not single JSON: ' + JSON.stringify(r.stdout) + ' stderr=' + JSON.stringify(r.stderr));
  }
}
function writeTaskPackage(repo, def, baseCommit) {
  const readOnly = def.role === 'auditor' || def.role === 'reviewer';
  const allowed = readOnly ? [] : ['src/' + def.id.toLowerCase() + '.ts'];
  const task = {
    id: def.id, title: 'Audit CLI probe task ' + def.id, plan_version: 1, role: def.role,
    objective: 'Independent offline CLI probe for F-01 rework round boundary',
    criteria: [{ id: 'C1', statement: 'The probe fixture task is satisfied.' }],
    reviewer: 'lead', read_only: readOnly, depends_on_steps: def.dependsOn ?? [],
    allowed_paths: [...allowed, 'docs/engineering/tasks/交付-' + def.id + '.md', 'docs/engineering/evidence/' + def.id + '/**'],
    forbidden_paths: [], repo: { path: repo, head: baseCommit },
    experience: { note: 'independent probe fixture' }, doc_impact: { note: 'No documentation changes.' },
    delivery: { requireCommit: false, checkReturn: false }
  };
  const taskAbs = path.join(repo, 'docs/engineering/tasks/' + def.id + '.task.json');
  fs.mkdirSync(path.dirname(taskAbs), { recursive: true });
  fs.writeFileSync(taskAbs, JSON.stringify(task, null, 2));
}
function setupCase(tag, maxRework) {
  const root = fs.mkdtempSync(path.join(ROOT, tag + '-'));
  const repo = path.join(root, 'repo');
  fs.mkdirSync(path.join(repo, 'src'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'README.md'), 'auditor-probe seed\n');
  fs.writeFileSync(path.join(repo, 'src/b1.ts'), 'export const b1 = 1;\n');
  git(repo, ['init', '--quiet']);
  git(repo, ['config', 'user.name', 'Auditor Probe']);
  git(repo, ['config', 'user.email', 'auditor-probe@example.invalid']);
  git(repo, ['add', '-A']); git(repo, ['commit', '--quiet', '-m', 'base']);
  const baseCommit = git(repo, ['rev-parse', 'HEAD']);
  writeTaskPackage(repo, { id: 'B1', role: 'builder', dependsOn: [] }, baseCommit);
  writeTaskPackage(repo, { id: 'A1', role: 'auditor', dependsOn: ['B1'] }, baseCommit);
  const planRel = 'docs/engineering/plans/sched-probe/plan.md';
  fs.mkdirSync(path.dirname(path.join(repo, planRel)), { recursive: true });
  fs.writeFileSync(path.join(repo, planRel), '# Independent F-01 CLI probe plan\n\n- docs/engineering/tasks/B1.task.json\n- docs/engineering/tasks/A1.task.json\n');
  const models = { schemaVersion: 1, executors: { 'exec-probe-builder': { command: [process.execPath, '-e', 'process.exit(0)'] }, 'exec-probe-auditor': { command: [process.execPath, '-e', 'process.exit(0)'], readOnly: true } }, models: { 'm-probe-builder': { executor: 'exec-probe-builder', model: 'probe-builder' }, 'm-probe-auditor': { executor: 'exec-probe-auditor', model: 'probe-auditor' } }, profiles: { builder: { prefer: ['m-probe-builder'] }, auditor: { prefer: ['m-probe-auditor'] } }, roles: { builder: 'builder', ops: 'builder', auditor: 'auditor', reviewer: 'auditor' }, retry: { maxAttempts: 1 } };
  const modelsPath = path.join(repo, 'models.json');
  fs.writeFileSync(modelsPath, JSON.stringify(models, null, 2));
  git(repo, ['add', '-A']); git(repo, ['commit', '--quiet', '-m', 'tasks plan models']);
  const setupCommit = git(repo, ['rev-parse', 'HEAD']);
  const planSha = crypto.createHash('sha256').update(fs.readFileSync(path.join(repo, planRel))).digest('hex');
  const batchId = 'aud-cli-' + tag;
  const manifest = { schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId, origin: 'lead-after-owner-discussion', approvalRef: 'AUD-CLI-PROBE', approvedPlanSha256: planSha, setupCommit, planPath: planRel, taskIds: ['B1', 'A1'], auditPairs: [{ auditorTaskId: 'A1', targetTaskIds: ['B1'] }] };
  const manifestPath = path.join(root, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const recordDir = path.join(root, 'records');
  const bridgeConfigPath = path.join(root, 'bridge-config.json');
  fs.writeFileSync(bridgeConfigPath, JSON.stringify({ recordDir, conclusions: { A1: 'CHANGES_REQUESTED' } }));
  const bridgeCmd = JSON.stringify(process.execPath) + ' ' + JSON.stringify(BRIDGE) + ' ' + JSON.stringify(bridgeConfigPath);
  const stateDir = path.join(root, 'state');
  console.log('CASE ' + tag + ' root=' + root + ' maxRework=' + maxRework + ' setup=' + setupCommit);
  return { tag, root, repo, stateDir, manifestPath, modelsPath, setupCommit, maxRework, bridgeCmd, batchId, recordDir };
}
function initCase(c) {
  const extra = c.maxRework === 2 ? [] : ['--max-rework=' + c.maxRework];
  let r = runCli(['init', '--state-dir=' + c.stateDir, '--repo=' + c.repo, '--models=' + c.modelsPath, '--now=' + nowIso(), '--json', ...extra], c.repo);
  let j = parseJson(r, c.tag + ' init');
  check(c.tag + '.init.exit0', r.code === 0 && j.ok === true, 'exit=' + r.code + ' stateVersion=' + j.stateVersion);
  r = runCli(['enqueue', '--state-dir=' + c.stateDir, '--manifest=' + c.manifestPath, '--now=' + nowIso(), '--json'], c.repo);
  j = parseJson(r, c.tag + ' enqueue');
  check(c.tag + '.enqueue.exit0', r.code === 0 && j.ok === true && j.admittedTaskIds.length === 2, 'exit=' + r.code + ' admitted=' + JSON.stringify(j.admittedTaskIds) + ' checks=' + j.gateChecks.length);
}
function tick(c, label) {
  const r = runCli(['tick', '--state-dir=' + c.stateDir, '--backend=bridge-command', '--bridge-cmd=' + c.bridgeCmd, '--now=' + nowIso(), '--json'], c.repo);
  const j = parseJson(r, label);
  console.log('TICK ' + label + ' exit=' + r.code + ' ok=' + j.ok + ' stateVersion=' + j.stateVersion + ' error=' + JSON.stringify(j.error ?? null) + ' escalatedCount=' + (j.escalated ?? []).length + ' actions=' + JSON.stringify(j.actions ?? []));
  return { r, j };
}
function status(c) {
  const r = runCli(['status', '--state-dir=' + c.stateDir, '--json'], c.repo);
  const j = parseJson(r, c.tag + ' status');
  if (r.code !== 0 || j.ok !== true) throw new Error('status failed: ' + r.stdout + ' ' + r.stderr);
  return j;
}
function taskOf(st, id) { const t = st.tasks.find((x) => x.id === id); if (!t) throw new Error('missing task ' + id); return t; }
function openOf(st, taskId) { return st.openEscalations.find((e) => e.taskId === taskId); }
function writeResolution(c, name, obj) { const p = path.join(c.root, 'resolution-' + name + '.json'); fs.writeFileSync(p, JSON.stringify(obj, null, 2)); return p; }
function escalate(c, id, resolutionPath, label) {
  const r = runCli(['escalate', '--state-dir=' + c.stateDir, '--id=' + id, '--resolution=' + resolutionPath, '--now=' + nowIso(), '--json'], c.repo);
  const j = parseJson(r, label);
  console.log('ESCALATE ' + label + ' exit=' + r.code + ' alreadyResolved=' + String(j.alreadyResolved) + ' stateVersion=' + j.stateVersion + ' nextTaskState=' + String(j.nextTaskState));
  return { r, j };
}

function scenarioMain() {
  const c = setupCase('main', 2);
  initCase(c);
  let t = tick(c, 'main-tick1');
  check('main.tick1.exit1-escalation', t.r.code === 1 && t.j.ok === false && t.j.error && t.j.error.code === 'ESCALATION_OPENED', 'exit=' + t.r.code + ' error=' + JSON.stringify(t.j.error));
  let st = status(c);
  let a = taskOf(st, 'A1'); let b = taskOf(st, 'B1'); let open = openOf(st, 'A1');
  check('main.tick1.a1-escalated-planner', a.status === 'escalated_planner', 'A1.status=' + a.status);
  check('main.tick1.round-0', a.reworkRound === 0, 'A1.reworkRound=' + a.reworkRound);
  check('main.tick1.b1-delivered-mech', b.status === 'builder_delivered' && b.mechanicalCheckPassed === true, 'B1.status=' + b.status + ' mechanicalCheckPassed=' + b.mechanicalCheckPassed);
  check('main.tick1.open-planner-escalation', open && open.target === 'planner' && open.trigger === 'audit_changes_requested_needs_rework_package', 'open=' + JSON.stringify(open && { target: open.target, trigger: open.trigger }));
  const e1 = open.escalationId;
  const p1 = writeResolution(c, 'supply1', { code: 'supply_rework_package', note: 'CLI probe supply one', resolvedBy: 'probe-planner', resolvedAt: nowIso(), reworkBatchId: 'rw-cli-1' });
  let er = escalate(c, e1, p1, 'main-escalate1');
  check('main.escalate1.exit0', er.r.code === 0 && er.j.ok === true && er.j.alreadyResolved !== true, 'exit=' + er.r.code);
  st = status(c); a = taskOf(st, 'A1');
  check('main.escalate1.round-1', a.reworkRound === 1, 'A1.reworkRound=' + a.reworkRound);
  check('main.escalate1.status-rework-pending', a.status === 'rework_pending', 'A1.status=' + a.status);
  check('main.escalate1.no-open-escalation', st.openEscalations.length === 0, 'open=' + st.openEscalations.length);
  const vAfterFirst = st.stateVersion;
  const erReplay = escalate(c, e1, p1, 'main-escalate1-replay');
  check('main.escalate1-replay.already-resolved', erReplay.r.code === 0 && erReplay.j.alreadyResolved === true, 'alreadyResolved=' + erReplay.j.alreadyResolved);
  st = status(c); a = taskOf(st, 'A1');
  check('main.escalate1-replay.state-unchanged', st.stateVersion === vAfterFirst && a.reworkRound === 1 && a.status === 'rework_pending', 'stateVersion=' + st.stateVersion + ' round=' + a.reworkRound + ' status=' + a.status);
  t = tick(c, 'main-tick2');
  check('main.tick2.exit1-escalation', t.r.code === 1 && t.j.error && t.j.error.code === 'ESCALATION_OPENED', 'exit=' + t.r.code + ' error=' + JSON.stringify(t.j.error));
  st = status(c); a = taskOf(st, 'A1'); open = openOf(st, 'A1');
  check('main.tick2.planner-with-round-1', a.status === 'escalated_planner' && a.reworkRound === 1 && open && open.target === 'planner' && open.trigger === 'audit_changes_requested_needs_rework_package', 'status=' + a.status + ' round=' + a.reworkRound + ' open=' + JSON.stringify(open && { target: open.target, trigger: open.trigger }));
  const e2 = open.escalationId;
  const p2 = writeResolution(c, 'supply2', { code: 'supply_rework_package', note: 'CLI probe supply two', resolvedBy: 'probe-planner', resolvedAt: nowIso(), reworkBatchId: 'rw-cli-2' });
  er = escalate(c, e2, p2, 'main-escalate2');
  check('main.escalate2.exit0', er.r.code === 0 && er.j.ok === true, 'exit=' + er.r.code);
  st = status(c); a = taskOf(st, 'A1');
  check('main.escalate2.round-2', a.reworkRound === 2 && a.status === 'rework_pending', 'round=' + a.reworkRound + ' status=' + a.status);
  t = tick(c, 'main-tick3');
  check('main.tick3.exit1-escalation', t.r.code === 1 && t.j.error && t.j.error.code === 'ESCALATION_OPENED', 'exit=' + t.r.code + ' error=' + JSON.stringify(t.j.error));
  st = status(c); a = taskOf(st, 'A1'); open = openOf(st, 'A1');
  check('main.tick3.escalated-lead', a.status === 'escalated_lead', 'A1.status=' + a.status);
  check('main.tick3.round-stays-2', a.reworkRound === 2, 'A1.reworkRound=' + a.reworkRound);
  check('main.tick3.trigger-rework-cap-reached', open && open.target === 'lead' && open.trigger === 'rework_cap_reached', 'open=' + JSON.stringify(open && { target: open.target, trigger: open.trigger }));
  check('main.tick3.no-planner-escalation', st.openEscalations.filter((e) => e.target === 'planner').length === 0, 'plannerOpen=' + st.openEscalations.filter((e) => e.target === 'planner').length);
  const p3 = writeResolution(c, 'manual-after-cap', { code: 'manual_override', note: 'CLI probe manual override at cap', resolvedBy: 'probe-lead', resolvedAt: nowIso() });
  er = escalate(c, open.escalationId, p3, 'main-escalate3');
  st = status(c); a = taskOf(st, 'A1');
  check('main.escalate3.manual-override-round-stays-2', er.r.code === 0 && a.reworkRound === 2 && a.status === 'admitted', 'exit=' + er.r.code + ' round=' + a.reworkRound + ' status=' + a.status);
}

function scenarioZero() {
  const c = setupCase('zero', 0);
  initCase(c);
  const t = tick(c, 'zero-tick1');
  check('zero.tick1.exit1-escalation', t.r.code === 1 && t.j.error && t.j.error.code === 'ESCALATION_OPENED', 'exit=' + t.r.code + ' error=' + JSON.stringify(t.j.error));
  const st = status(c); const a = taskOf(st, 'A1'); const open = openOf(st, 'A1');
  check('zero.first-reject-escalated-lead', a.status === 'escalated_lead' && open && open.target === 'lead' && open.trigger === 'rework_cap_reached', 'status=' + a.status + ' open=' + JSON.stringify(open && { target: open.target, trigger: open.trigger }));
  check('zero.round-0', a.reworkRound === 0, 'A1.reworkRound=' + a.reworkRound);
}

function scenarioNonSupply() {
  for (const code of ['manual_override', 'fix_auth_and_resume', 'update_approval_and_plan', 'topup_budget_and_resume', 'adopt_and_close', 'cancel_task']) {
    const c = setupCase('non-' + code, 2);
    initCase(c);
    const t = tick(c, 'non-' + code + '-tick1');
    check('non.' + code + '.tick1-escalation', t.r.code === 1, 'exit=' + t.r.code);
    let st = status(c); let open = openOf(st, 'A1');
    if (!open) throw new Error('no open planner escalation for ' + code);
    const p = writeResolution(c, code, { code, note: 'CLI probe non-supply ' + code, resolvedBy: 'probe-planner', resolvedAt: nowIso() });
    const er = escalate(c, open.escalationId, p, 'non-' + code + '-escalate');
    check('non.' + code + '.escalate-exit0', er.r.code === 0, 'exit=' + er.r.code);
    st = status(c); const a = taskOf(st, 'A1');
    check('non.' + code + '.round-stays-0', a.reworkRound === 0, 'A1.reworkRound=' + a.reworkRound + ' status=' + a.status);
    const expected = code === 'adopt_and_close' ? 'completed' : code === 'cancel_task' ? 'cancelled' : 'admitted';
    check('non.' + code + '.status', a.status === expected, 'status=' + a.status + ' expected=' + expected);
  }
}

function scenarioSupplyNoId() {
  for (const [label, extra] of [['missing', {}], ['blank', { reworkBatchId: '   ' }], ['empty', { reworkBatchId: '' }]]) {
    const c = setupCase('supply-' + label, 2);
    initCase(c);
    const t = tick(c, 'supply-' + label + '-tick1');
    check('supply.' + label + '.tick1-escalation', t.r.code === 1, 'exit=' + t.r.code);
    let st = status(c); let open = openOf(st, 'A1');
    if (!open) throw new Error('no open planner escalation for supply ' + label);
    const versionBefore = st.stateVersion;
    const p = writeResolution(c, 'supply-' + label, { code: 'supply_rework_package', note: 'CLI probe supply with ' + label + ' batch id', resolvedBy: 'probe-planner', resolvedAt: nowIso(), ...extra });
    const er = escalate(c, open.escalationId, p, 'supply-' + label + '-escalate');
    const after = status(c); const a = taskOf(after, 'A1');
    if (label === 'blank' || label === 'empty') {
      check('supply.' + label + '.cli-exit2', er.r.code === 2 && er.j.error && er.j.error.code === 'INVALID_ARGUMENTS', 'exit=' + er.r.code + ' error=' + JSON.stringify(er.j.error));
      check('supply.' + label + '.state-unchanged', after.stateVersion === versionBefore && a.reworkRound === 0 && a.status === 'escalated_planner' && after.openEscalations.length === 1, 'stateVersion=' + after.stateVersion + ' round=' + a.reworkRound + ' status=' + a.status);
    } else {
      check('supply.' + label + '.escalate-exit0', er.r.code === 0, 'exit=' + er.r.code);
      check('supply.' + label + '.round-stays-0', a.reworkRound === 0, 'A1.reworkRound=' + a.reworkRound + ' status=' + a.status);
      check('supply.' + label + '.status-rework-pending', a.status === 'rework_pending', 'A1.status=' + a.status);
      check('supply.' + label + '.state-advanced-once', after.stateVersion === versionBefore + 1, 'stateVersion=' + versionBefore + '->' + after.stateVersion);
    }
  }
}

try {
  scenarioMain();
  scenarioZero();
  scenarioNonSupply();
  scenarioSupplyNoId();
  console.log('PROBE_SUMMARY ' + JSON.stringify({ probe: 'F-01 real CLI flow', root: WT, checks: checkCount, failed: 0 }));
  process.exit(0);
} catch (error) {
  console.log('PROBE_ABORT ' + (error && error.message ? error.message : String(error)));
  console.log('PROBE_SUMMARY ' + JSON.stringify({ probe: 'F-01 real CLI flow', root: WT, checks: checkCount, failed: 1 }));
  process.exit(1);
}