#!/usr/bin/env node
// PF-PLANNER-INTAKE-01-AUD independent scenario probe (auditor-authored).
// Writes only to a fresh /private/tmp directory; reads the D worktree CLI as code.
// Usage: node verify-planner-intake.mjs > independent-cli-scenarios.json
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const D_ROOT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-planner-intake-01';
const CLI = D_ROOT + '/src/cli.ts';
const H1 = 'a'.repeat(64);
const H2 = 'b'.repeat(64);
const H3 = 'c'.repeat(64);
const root = mkdtempSync('/private/tmp/pf-planner-intake-aud-');
const ro = join(root, 'readonly');
mkdirSync(ro);
let checks = 0;
const failures = [];
function check(cond, message) {
  checks += 1;
  if (!cond) failures.push(message);
}
const scenarios = [];
function base() {
  return {
    schemaVersion: 1,
    requirements: [{ id: 'R1', text: 'audit requirement one', sourceRef: 'request:aud-1' }],
    approval: { reference: 'caller-ref:audit', approvedPlanSha256: H1 },
    plan: { id: 'plan-aud', sha256: H1 },
    batch: [{ id: 'B1', requirementId: 'R1', planSha256: H1 }],
    forks: [],
  };
}
const clone = (v) => JSON.parse(JSON.stringify(v));
let seq = 0;
function writeJson(name, value) {
  const p = join(root, 'snap-' + String(++seq).padStart(2, '0') + '-' + name + '.json');
  writeFileSync(p, JSON.stringify(value, null, 2) + '\n');
  return p;
}
function runCli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', timeout: 30000 });
  return { status: r.status, signal: r.signal, stdout: String(r.stdout), stderr: String(r.stderr) };
}
function noStack(text) { return !/\n\s+at\s/.test(text); }
function assertErrorEnvelope(r, code, scenarioId) {
  check(r.status === 2, scenarioId + ': exit 2 (got ' + r.status + ', stderr=' + r.stderr + ')');
  check(r.stderr === '', scenarioId + ': stderr empty with --json');
  const lines = r.stdout.trim().split('\n');
  check(lines.length === 1, scenarioId + ': single-line JSON envelope');
  let p; try { p = JSON.parse(r.stdout); } catch { p = undefined; }
  check(!!p && p.schemaVersion === 1 && p.ok === false && typeof p.error?.code === 'string' && String(p.error?.message).length > 0, scenarioId + ': schemaVersion/ok/error envelope');
  if (code) check(p?.error?.code === code, scenarioId + ': error.code=' + code + ' (got ' + p?.error?.code + ')');
  check(noStack(r.stdout + r.stderr), scenarioId + ': no stack trace');
  return p;
}
function assertBlocked(r, scenarioId, expectedCodes, exact = false) {
  check(r.status === 0, scenarioId + ': exit 0 for valid blocked snapshot');
  check(r.stderr === '', scenarioId + ': stderr empty');
  let p; try { p = JSON.parse(r.stdout); } catch { p = undefined; }
  check(!!p, scenarioId + ': valid JSON report');
  check(p?.state === 'blocked', scenarioId + ': state=blocked');
  const codes = (p?.reasons ?? []).map((x) => x.code);
  for (const c of expectedCodes) check(codes.includes(c), scenarioId + ': reason ' + c + ' present (' + codes.join(',') + ')');
  if (exact) check(JSON.stringify(codes) === JSON.stringify(expectedCodes), scenarioId + ': exact reasons ' + JSON.stringify(expectedCodes) + ' (got ' + JSON.stringify(codes) + ')');
  check(p?.authority === 'advisory-reference-only', scenarioId + ': authority advisory-reference-only');
  check(p?.ownerConfirmationVerified === false, scenarioId + ': ownerConfirmationVerified false');
  check(p?.budgetAuthorized === false, scenarioId + ': budgetAuthorized false');
  check(p?.mainPlanPreserved === true, scenarioId + ': mainPlanPreserved true');
  check(Array.isArray(p?.batchChecks) && Array.isArray(p?.forkChecks), scenarioId + ': batchChecks/forkChecks present');
  return p;
}
function scenario(id, fn) {
  const out = fn();
  scenarios.push({ id, ...out });
}

// ---- positive branch (empty forks) ----
scenario('ready-empty-forks', () => {
  const p = writeJson('ready', base());
  const r = runCli(['planner', 'intake', '--snapshot=' + p, '--json']);
  check(r.status === 0 && r.stderr === '', 'ready-empty-forks exit0/stderr empty');
  const j = JSON.parse(r.stdout);
  check(j.state === 'ready' && j.reasons.length === 0, 'ready-empty-forks state ready reasons []');
  check(j.authority === 'advisory-reference-only' && j.ownerConfirmationVerified === false && j.budgetAuthorized === false && j.mainPlanPreserved === true, 'ready honesty flags');
  check(j.batchChecks.length === 1 && j.batchChecks[0].ok === true && j.forkChecks.length === 0, 'ready checks');
  check(j.approvalReferenceSource === 'caller-snapshot' && j.approvalReference === 'caller-ref:audit', 'reference recorded as caller snapshot');
  return { exit: r.status, state: j.state, reasonCodes: j.reasons.map(x => x.code), flags: { authority: j.authority, ownerConfirmationVerified: j.ownerConfirmationVerified, budgetAuthorized: j.budgetAuthorized, mainPlanPreserved: j.mainPlanPreserved }, batchChecks: j.batchChecks.map(c => ({ id: c.id, ok: c.ok })), forkChecks: j.forkChecks };
});

scenario('ready-with-valid-fork', () => {
  const s = base(); s.forks = [{ id: 'F1', parentPlanSha256: H1, sha256: H3 }];
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('ready-fork', s), '--json']);
  check(r.status === 0, 'ready-with-valid-fork exit0');
  const j = JSON.parse(r.stdout);
  check(j.state === 'ready' && j.forkChecks.length === 1 && j.forkChecks[0].ok === true, 'ready-with-valid-fork accepted');
  return { exit: r.status, state: j.state, reasonCodes: [], forkChecks: j.forkChecks.map(c => ({ id: c.id, ok: c.ok })) };
});

// ---- semantic blocked cases (all exit 0) ----
scenario('empty-requirements', () => {
  const s = base(); s.requirements = [];
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('empty-req', s), '--json']), 'empty-requirements', ['requirements-empty']);
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), batchChecks: j.batchChecks.map(c => ({ id: c.id, ok: c.ok, reasons: c.reasons.map(x => x.code) })) };
});
scenario('approval-reference-blank', () => {
  const s = base(); s.approval.reference = '   ';
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('blank-ref', s), '--json']), 'approval-reference-blank', ['approval-reference-missing'], true);
  check(j.batchChecks[0].ok === true, 'approval blank does not leak into batchChecks');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), subjects: j.reasons.map(x => x.subject), batchChecks: j.batchChecks.map(c => c.ok) };
});
scenario('approval-plan-mismatch', () => {
  const s = base(); s.approval.approvedPlanSha256 = H2;
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('approval-mismatch', s), '--json']), 'approval-plan-mismatch', ['approval-plan-mismatch'], true);
  check(j.batchChecks[0].ok === true, 'approval mismatch isolated from batch');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), subjects: j.reasons.map(x => x.subject), batchChecks: j.batchChecks.map(c => c.ok) };
});
scenario('batch-empty', () => {
  const s = base(); s.batch = [];
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('batch-empty', s), '--json']), 'batch-empty', ['batch-empty'], true);
  check(JSON.stringify(j.batchChecks) === '[]', 'batch-empty batchChecks []');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), batchChecks: j.batchChecks };
});
scenario('batch-unknown-requirement', () => {
  const s = base(); s.batch = [{ id: 'B1', requirementId: 'R-UNKNOWN', planSha256: H1 }];
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('batch-unknown-req', s), '--json']), 'batch-unknown-requirement', ['batch-unknown-requirement'], true);
  check(j.batchChecks[0].ok === false && j.batchChecks[0].reasons.map(x => x.code).includes('batch-unknown-requirement'), 'unknown requirement located in batchChecks');
  check(j.reasons[0].subject === 'batch:B1', 'subject batch:B1');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), subjects: j.reasons.map(x => x.subject), batchChecks: j.batchChecks.map(c => ({ id: c.id, ok: c.ok, reasons: c.reasons.map(x => x.code) })) };
});
scenario('batch-plan-mismatch', () => {
  const s = base(); s.batch[0].planSha256 = H2;
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('batch-mismatch', s), '--json']), 'batch-plan-mismatch', ['batch-plan-mismatch'], true);
  check(j.batchChecks[0].ok === false && j.batchChecks[0].reasons.map(x => x.code).includes('batch-plan-mismatch'), 'batch mismatch located');
  check(j.reasons[0].subject === 'batch:B1', 'subject batch:B1');
  check(j.forkChecks.length === 0, 'no fork present');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), batchChecks: j.batchChecks.map(c => ({ id: c.id, ok: c.ok, reasons: c.reasons.map(x => x.code) })) };
});
scenario('fork-parent-mismatch', () => {
  const s = base(); s.forks = [{ id: 'F1', parentPlanSha256: H2, sha256: H3 }];
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('fork-parent', s), '--json']), 'fork-parent-mismatch', ['fork-parent-mismatch'], true);
  check(j.batchChecks[0].ok === true, 'fork mismatch isolated from batch');
  check(j.forkChecks[0].ok === false && j.forkChecks[0].reasons.map(x => x.code).includes('fork-parent-mismatch'), 'fork mismatch located');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), batchChecks: j.batchChecks.map(c => c.ok), forkChecks: j.forkChecks.map(c => ({ id: c.id, ok: c.ok, reasons: c.reasons.map(x => x.code) })) };
});
scenario('duplicate-requirement-id', () => {
  const s = base(); s.requirements.push({ id: 'R1', text: 'second copy', sourceRef: 'request:aud-2' });
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('dup-req', s), '--json']), 'duplicate-requirement-id', ['duplicate-requirement-id'], true);
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), subjects: j.reasons.map(x => x.subject) };
});
scenario('duplicate-batch-id', () => {
  const s = base(); s.batch.push({ id: 'B1', requirementId: 'R1', planSha256: H1 });
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('dup-batch', s), '--json']), 'duplicate-batch-id', ['duplicate-batch-id']);
  check(j.batchChecks.length === 2 && j.batchChecks.every(c => c.ok === false && c.reasons.some(x => x.code === 'duplicate-batch-id')), 'both duplicate batchChecks flagged');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), batchChecks: j.batchChecks.map(c => ({ id: c.id, ok: c.ok, reasons: c.reasons.map(x => x.code) })) };
});
scenario('duplicate-fork-id', () => {
  const s = base(); s.forks = [{ id: 'F1', parentPlanSha256: H1, sha256: H2 }, { id: 'F1', parentPlanSha256: H1, sha256: H3 }];
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('dup-fork', s), '--json']), 'duplicate-fork-id', ['duplicate-fork-id']);
  check(j.forkChecks.length === 2 && j.forkChecks.every(c => c.ok === false && c.reasons.some(x => x.code === 'duplicate-fork-id')), 'both duplicate forkChecks flagged');
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), forkChecks: j.forkChecks.map(c => ({ id: c.id, ok: c.ok, reasons: c.reasons.map(x => x.code) })) };
});
scenario('blank-requirement-fields', () => {
  const s = base(); s.requirements = [{ id: '', text: '   ', sourceRef: '' }];
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('blank-fields', s), '--json']), 'blank-requirement-fields', ['requirement-id-empty', 'requirement-text-empty', 'requirement-source-ref-empty']);
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code), subjects: j.reasons.map(x => x.subject) };
});
scenario('plan-id-empty', () => {
  const s = base(); s.plan.id = '';
  const j = assertBlocked(runCli(['planner', 'intake', '--snapshot=' + writeJson('plan-id-empty', s), '--json']), 'plan-id-empty', ['plan-id-empty'], true);
  return { exit: 0, state: j.state, reasonCodes: j.reasons.map(x => x.code) };
});

// ---- schema / input errors (exit 2) ----
scenario('approval-reference-field-missing', () => {
  const s = base(); delete s.approval.reference;
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('missing-ref', s), '--json']);
  const p = assertErrorEnvelope(r, 'invalid_snapshot', 'approval-reference-field-missing');
  return { exit: r.status, error: p.error };
});
scenario('invalid-fork-sha-not-hex', () => {
  const s = base(); s.forks = [{ id: 'F1', parentPlanSha256: H1, sha256: 'not-a-sha' }];
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('bad-fork-sha', s), '--json']);
  const p = assertErrorEnvelope(r, 'invalid_snapshot', 'invalid-fork-sha-not-hex');
  return { exit: r.status, error: p.error };
});
scenario('uppercase-hex-rejected', () => {
  const s = base(); s.approval.approvedPlanSha256 = 'A'.repeat(64);
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('upper-hex', s), '--json']);
  const p = assertErrorEnvelope(r, 'invalid_snapshot', 'uppercase-hex-rejected');
  return { exit: r.status, error: p.error };
});
scenario('wrong-schema-version', () => {
  const s = base(); s.schemaVersion = 2;
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('bad-version', s), '--json']);
  const p = assertErrorEnvelope(r, 'invalid_snapshot', 'wrong-schema-version');
  return { exit: r.status, error: p.error };
});
scenario('wrong-field-type', () => {
  const s = base(); s.requirements = 'none';
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('bad-type', s), '--json']);
  const p = assertErrorEnvelope(r, 'invalid_snapshot', 'wrong-field-type');
  return { exit: r.status, error: p.error };
});
scenario('missing-forks-field-and-null-batch', () => {
  const a = base(); delete a.forks;
  const ra = runCli(['planner', 'intake', '--snapshot=' + writeJson('missing-forks', a), '--json']);
  const pa = assertErrorEnvelope(ra, 'invalid_snapshot', 'missing-forks');
  const b = base(); b.batch = null;
  const rb = runCli(['planner', 'intake', '--snapshot=' + writeJson('null-batch', b), '--json']);
  const pb = assertErrorEnvelope(rb, 'invalid_snapshot', 'null-batch');
  return { exit: [ra.status, rb.status], errors: [pa.error, pb.error] };
});
scenario('top-level-array', () => {
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('top-array', []), '--json']);
  const p = assertErrorEnvelope(r, 'invalid_snapshot', 'top-level-array');
  return { exit: r.status, error: p.error };
});
scenario('bad-json', () => {
  const p = join(root, 'broken.json'); writeFileSync(p, '{ not json');
  const r = runCli(['planner', 'intake', '--snapshot=' + p, '--json']);
  const e = assertErrorEnvelope(r, 'invalid_snapshot', 'bad-json');
  return { exit: r.status, error: e.error };
});
scenario('missing-snapshot-file', () => {
  const r = runCli(['planner', 'intake', '--snapshot=' + join(root, 'does-not-exist.json'), '--json']);
  const p = assertErrorEnvelope(r, 'snapshot_unreadable', 'missing-snapshot-file');
  return { exit: r.status, error: p.error };
});
scenario('directory-snapshot-path', () => {
  const r = runCli(['planner', 'intake', '--snapshot=' + root, '--json']);
  const p = assertErrorEnvelope(r, 'snapshot_unreadable', 'directory-snapshot-path');
  return { exit: r.status, error: p.error };
});
scenario('argument-errors', () => {
  const p = writeJson('args', base());
  const a = runCli(['planner', 'intake', '--snapshot=' + p, '--bogus=1', '--json']);
  const pa = assertErrorEnvelope(a, 'invalid_arguments', 'unknown-flag');
  const b = runCli(['planner', 'intake', '--json']);
  const pb = assertErrorEnvelope(b, 'invalid_arguments', 'missing-snapshot-flag');
  const c = runCli(['planner', 'intake', '--snapshot=' + p, '--snapshot=' + p, '--json']);
  const pc = assertErrorEnvelope(c, 'invalid_arguments', 'duplicate-snapshot-flag');
  const d = runCli(['planner', 'intake', '--snapshot=' + p, 'positional', '--json']);
  const pd = assertErrorEnvelope(d, 'invalid_arguments', 'positional-arg');
  return { exit: [a.status, b.status, c.status, d.status], errors: [pa.error, pb.error, pc.error, pd.error] };
});
scenario('help-and-usage', () => {
  const a = runCli(['planner', 'intake', '--help']);
  check(a.status === 0 && a.stderr === '', 'intake help exit0');
  for (const needle of ['Usage: flow planner intake --snapshot=<file> [--json]', 'schemaVersion=1', 'authority=advisory-reference-only', 'ownerConfirmationVerified=false', 'budgetAuthorized=false', 'mainPlanPreserved=true', 'Duplicate ids are semantic blocked', 'exit 2', 'exit 0']) check(a.stdout.includes(needle), 'help contains ' + needle);
  const b = runCli(['planner', '--help']);
  check(b.status === 0 && b.stdout === a.stdout, 'planner --help equals intake help');
  const c = runCli(['help']);
  check(c.status === 0 && c.stdout.includes('flow planner intake --snapshot=<file> [--json]'), 'root help lists planner intake');
  const d = runCli(['planner']);
  check(d.status === 2 && d.stderr.includes('flow planner intake'), 'planner with no subcommand exits 2 with usage');
  return { exit: [a.status, b.status, c.status, d.status], helpBytes: Buffer.byteLength(a.stdout), helpSha256: createHash('sha256').update(a.stdout).digest('hex') };
});

// ---- independence of decisions when exactly one digest changes ----
scenario('single-digest-isolation', () => {
  const full = base();
  full.batch = [{ id: 'B1', requirementId: 'R1', planSha256: H1 }, { id: 'B2', requirementId: 'R1', planSha256: H1 }];
  full.forks = [{ id: 'F1', parentPlanSha256: H1, sha256: H3 }];
  const rx = runCli(['planner', 'intake', '--snapshot=' + writeJson('iso-ready', full), '--json']);
  check(rx.status === 0 && JSON.parse(rx.stdout).state === 'ready', 'iso baseline ready');
  const a = clone(full); a.approval.approvedPlanSha256 = H2;
  const ja = JSON.parse(runCli(['planner', 'intake', '--snapshot=' + writeJson('iso-approval', a), '--json']).stdout);
  check(JSON.stringify(ja.reasons.map(x => x.code)) === JSON.stringify(['approval-plan-mismatch']), 'iso approval only');
  check(ja.batchChecks.every(c => c.ok) && ja.forkChecks.every(c => c.ok), 'iso approval keeps batch/fork ok');
  const b = clone(full); b.batch[1].planSha256 = H2;
  const jb = JSON.parse(runCli(['planner', 'intake', '--snapshot=' + writeJson('iso-batch', b), '--json']).stdout);
  check(JSON.stringify(jb.reasons.map(x => x.code)) === JSON.stringify(['batch-plan-mismatch']), 'iso batch only');
  check(JSON.stringify(jb.batchChecks.map(c => c.ok)) === JSON.stringify([true, false]), 'iso batch checks [true,false]');
  check(jb.forkChecks.every(c => c.ok), 'iso batch keeps fork ok');
  const c = clone(full); c.forks[0].parentPlanSha256 = H2;
  const jc = JSON.parse(runCli(['planner', 'intake', '--snapshot=' + writeJson('iso-fork', c), '--json']).stdout);
  check(JSON.stringify(jc.reasons.map(x => x.code)) === JSON.stringify(['fork-parent-mismatch']), 'iso fork only');
  check(jc.batchChecks.every(x => x.ok), 'iso fork keeps batch ok');
  const d = clone(full); d.forks[0].sha256 = H2;
  const jd = JSON.parse(runCli(['planner', 'intake', '--snapshot=' + writeJson('iso-fork-sha', d), '--json']).stdout);
  check(jd.state === 'ready', 'changing only valid fork.sha256 keeps ready');
  return { exit: 0, approvalReasons: ja.reasons.map(x => x.code), approvalBatchOk: ja.batchChecks.map(c => c.ok), batchReasons: jb.reasons.map(x => x.code), batchOk: jb.batchChecks.map(c => c.ok), forkReasons: jc.reasons.map(x => x.code), forkBatchOk: jc.batchChecks.map(c => c.ok), forkShaChangedState: jd.state };
});

// ---- caller-supplied extra fields must not flip honesty flags ----
scenario('caller-cannot-flip-honesty-flags', () => {
  const s = base();
  Object.assign(s, { authority: 'verified', ownerConfirmationVerified: true, budgetAuthorized: true, mainPlanPreserved: false });
  s.approval.verified = true; s.approval.ownerConfirmed = true; s.ownerConfirmed = true;
  const r = runCli(['planner', 'intake', '--snapshot=' + writeJson('extra-fields', s), '--json']);
  check(r.status === 0, 'extra fields accepted as ignored');
  const j = JSON.parse(r.stdout);
  check(j.state === 'ready', 'extra fields keep ready');
  check(j.authority === 'advisory-reference-only' && j.ownerConfirmationVerified === false && j.budgetAuthorized === false && j.mainPlanPreserved === true, 'extra fields cannot flip flags');
  check(!Object.prototype.hasOwnProperty.call(j, 'ownerConfirmed'), 'ownerConfirmed not emitted');
  return { exit: r.status, state: j.state, flags: { authority: j.authority, ownerConfirmationVerified: j.ownerConfirmationVerified, budgetAuthorized: j.budgetAuthorized, mainPlanPreserved: j.mainPlanPreserved }, ownerConfirmedOwn: Object.prototype.hasOwnProperty.call(j, 'ownerConfirmed') };
});

// ---- repeated calls are byte-identical across independent Node processes ----
scenario('determinism-and-json-human', () => {
  const readyPath = writeJson('det-ready', base());
  const blocked = base(); blocked.approval.approvedPlanSha256 = H2; blocked.batch = []; blocked.forks = [{ id: 'F1', parentPlanSha256: H2, sha256: H3 }];
  const blockedPath = writeJson('det-blocked', blocked);
  const r1 = runCli(['planner', 'intake', '--snapshot=' + readyPath, '--json']);
  const r2 = runCli(['planner', 'intake', '--snapshot=' + readyPath, '--json']);
  const b1 = runCli(['planner', 'intake', '--snapshot=' + blockedPath, '--json']);
  const b2 = runCli(['planner', 'intake', '--snapshot=' + blockedPath, '--json']);
  check(r1.status === 0 && r1.stdout === r2.stdout, 'ready --json identical across processes');
  check(b1.status === 0 && b1.stdout === b2.stdout, 'blocked --json identical across processes');
  const h1 = runCli(['planner', 'intake', '--snapshot=' + blockedPath]);
  const h2 = runCli(['planner', 'intake', '--snapshot=' + blockedPath]);
  check(h1.status === 0 && h1.stdout === h2.stdout, 'blocked human identical across processes');
  check(h1.stdout.includes('state=blocked') && h1.stdout.includes('approval-plan-mismatch') && h1.stdout.includes('batch-empty') && h1.stdout.includes('fork-parent-mismatch') && !h1.stdout.includes('state=ready'), 'human blocked shows state and reasons');
  check(h1.stdout.includes('authority=advisory-reference-only') && h1.stdout.includes('ownerConfirmationVerified=false') && h1.stdout.includes('budgetAuthorized=false') && h1.stdout.includes('mainPlanPreserved=true'), 'human blocked shows honesty flags');
  const hr1 = runCli(['planner', 'intake', '--snapshot=' + readyPath]);
  const hr2 = runCli(['planner', 'intake', '--snapshot=' + readyPath]);
  check(hr1.status === 0 && hr1.stdout === hr2.stdout && hr1.stdout.includes('state=ready'), 'ready human deterministic');
  const jb = JSON.parse(b1.stdout);
  check(jb.state === 'blocked' && JSON.stringify(jb.reasons.map(x => x.code)) === JSON.stringify(['approval-plan-mismatch', 'batch-empty', 'fork-parent-mismatch']), 'blocked JSON reasons exact');
  return { exit: [r1.status, b1.status, h1.status], readyJsonSha256: createHash('sha256').update(r1.stdout).digest('hex'), blockedJsonSha256: createHash('sha256').update(b1.stdout).digest('hex'), blockedHumanSha256: createHash('sha256').update(h1.stdout).digest('hex'), blockedReasonCodes: jb.reasons.map(x => x.code), jsonByteEqual: r1.stdout === r2.stdout && b1.stdout === b2.stdout };
});

// ---- read-only snapshot byte/mtime/dir-entries proof (including human and error calls) ----
scenario('readonly-byte-proof', () => {
  const rp = join(ro, 'ready.json');
  const bp = join(ro, 'blocked.json');
  writeFileSync(rp, JSON.stringify(base(), null, 2) + '\n');
  const blocked = base(); blocked.approval.approvedPlanSha256 = H2; blocked.batch = [];
  writeFileSync(bp, JSON.stringify(blocked, null, 2) + '\n');
  const digest = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
  const statOf = (p) => ({ size: statSync(p).size, mtimeMs: statSync(p).mtimeMs, mtimeIso: statSync(p).mtime.toISOString() });
  const before = { entries: readdirSync(ro).sort(), readySha: digest(rp), blockedSha: digest(bp), readyStat: statOf(rp), blockedStat: statOf(bp) };
  const calls = [
    runCli(['planner', 'intake', '--snapshot=' + rp, '--json']),
    runCli(['planner', 'intake', '--snapshot=' + rp]),
    runCli(['planner', 'intake', '--snapshot=' + bp, '--json']),
    runCli(['planner', 'intake', '--snapshot=' + bp]),
    runCli(['planner', 'intake', '--snapshot=' + join(ro, 'missing.json'), '--json']),
  ];
  check(calls[0].status === 0 && calls[1].status === 0 && calls[2].status === 0 && calls[3].status === 0 && calls[4].status === 2, 'readonly call exit codes 0/0/0/0/2');
  const after = { entries: readdirSync(ro).sort(), readySha: digest(rp), blockedSha: digest(bp), readyStat: statOf(rp), blockedStat: statOf(bp) };
  check(JSON.stringify(before.entries) === JSON.stringify(after.entries), 'directory entries unchanged');
  check(before.readySha === after.readySha && before.blockedSha === after.blockedSha, 'snapshot sha256 unchanged');
  check(before.readyStat.mtimeMs === after.readyStat.mtimeMs && before.blockedStat.mtimeMs === after.blockedStat.mtimeMs, 'snapshot mtime unchanged');
  check(before.readyStat.size === after.readyStat.size && before.blockedStat.size === after.blockedStat.size, 'snapshot size unchanged');
  return { entriesBefore: before.entries, entriesAfter: after.entries, readyShaBefore: before.readySha, readyShaAfter: after.readySha, blockedShaBefore: before.blockedSha, blockedShaAfter: after.blockedSha, readyMtimeBefore: before.readyStat.mtimeIso, readyMtimeAfter: after.readyStat.mtimeIso, blockedMtimeBefore: before.blockedStat.mtimeIso, blockedMtimeAfter: after.blockedStat.mtimeIso, calls: calls.map(c => ({ exit: c.status, stdoutBytes: Buffer.byteLength(c.stdout), stderrBytes: Buffer.byteLength(c.stderr) })) };
});

// ---- after all CLI runs, both git worktrees must remain clean (D) / unchanged HEAD ----
const gitStatus = spawnSync('git', ['-C', D_ROOT, 'status', '--porcelain=v1', '-uall'], { encoding: 'utf8' });
const gitHead = spawnSync('git', ['-C', D_ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
check(gitStatus.status === 0 && gitStatus.stdout === '', 'D worktree still clean after probes');
check(gitHead.stdout.trim() === '87c66f971f34d49e9d0c07626e63648beab9f90a', 'D HEAD unchanged');
const report = {
  schemaVersion: 1,
  auditor: 'auditor-planner-intake-01',
  cli: CLI,
  cwdForCli: root,
  node: process.version,
  assertions: checks,
  failures,
  scenarios,
  post: { dHead: gitHead.stdout.trim(), dStatus: gitStatus.stdout, D_HEAD_UNCHANGED: true },
};
rmSync(root, { recursive: true, force: true });
report.tempRemoved = true;
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
if (failures.length > 0) { process.stderr.write('FAILURES: ' + failures.join(' | ') + '\n'); process.exitCode = 1; } else { process.stderr.write('ALL CHECKS PASSED (' + checks + ' assertions, ' + scenarios.length + ' scenarios)\n'); }