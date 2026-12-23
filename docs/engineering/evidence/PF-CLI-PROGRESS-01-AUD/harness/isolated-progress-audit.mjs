
/**
 * Independent read-only audit harness for PF-CLI-PROGRESS-01 (flow progress).
 * Writes ONLY in the OS temp directory, spawns D's real node src/cli.ts progress.
 * Does not import D source code; assertions are derived from the frozen PLAN.md contract.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  readlinkSync, rmSync, symlinkSync, utimesSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const D_ROOT = process.env.PF_PROGRESS_WORKTREE || '/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01';
const CLI = join(D_ROOT, 'src', 'cli.ts');
const D_OID = '9594fc4d309aee813862b298e656c163a2f81bc0';
const FENCE = String.fromCharCode(96).repeat(3);

let total = 0;
let failed = 0;
const failures = [];
const tempRoot = mkdtempSync(join(tmpdir(), 'pf-progress-aud-'));
function emit(line) { process.stdout.write(line + '\n'); }
function truncate(v) { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 1200 ? s.slice(0, 1200) + '...<truncated>' : s; }
function check(cond, label, detail = '') {
  total += 1;
  if (cond) { emit('PASS  ' + label); }
  else {
    failed += 1;
    failures.push(label + (detail ? ' :: ' + detail : ''));
    emit('FAIL  ' + label + (detail ? ' :: ' + detail : ''));
  }
}
function eq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(a === e, label, a === e ? '' : ('actual=' + truncate(actual) + ' expected=' + truncate(expected)));
}
function newProject(prefix = 'pf-prog-aud-') {
  return mkdtempSync(join(tempRoot, prefix));
}
function writeAt(root, rel, data) {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, data);
}
function writePackage(dir, id, options = {}) {
  const pkg = { id, title: options.title ?? ('Task ' + id), role: options.role ?? 'builder', depends_on_steps: options.dependsOn ?? [] };
  writeAt(dir, 'docs/engineering/tasks/' + id + '.task.json', JSON.stringify(pkg, null, 2) + '\n');
}
function planText(ids) {
  const lines = ['# Plan', '', '| ID | Package |', '| --- | --- |'];
  for (const id of ids) lines.push('| ' + id + ' | docs/engineering/tasks/' + id + '.task.json |');
  return lines.join('\n') + '\n';
}
function writePlan(dir, planDir, ids, file = 'README.md') {
  writeAt(dir, 'docs/engineering/plans/' + planDir + '/' + file, planText(ids));
}
function writeReceipt(dir, id, status, options = {}) {
  const lines = [
    '---',
    'title: 交付回执 · ' + id,
    'doc_type: delivery_receipt',
    'status: ' + status,
    'owner: builder-audit-fixture',
    'last_verified: ' + (options.date ?? '2026-01-02'),
    'verified_against: ' + '0'.repeat(40),
    '---',
    '',
    '# Delivery ' + id,
    '',
  ];
  if (options.conclusion !== undefined) lines.push('## Review conclusion', '', options.conclusion, '');
  writeAt(dir, 'docs/engineering/tasks/交付-' + id + '.md', lines.join('\n'));
}
function reviewText(status, date, body = '') {
  const lines = ['---', 'title: Review ' + status, 'doc_type: review', 'status: ' + status, 'owner: lead'];
  if (date !== null) lines.push('last_verified: ' + date);
  lines.push('verified_against: ' + '0'.repeat(40), '---', '', '# Review', '', body, '');
  return lines.join('\n');
}
function writeReviewFile(dir, fileName, status, date) {
  writeAt(dir, 'docs/engineering/review/' + fileName, reviewText(status, date));
}
function writeReview(dir, subjectId, date, status) {
  writeReviewFile(dir, date === null ? '审查-' + subjectId + '.md' : '审查-' + subjectId + '-' + date + '.md', status, date);
}
function runRaw(args, cwd = D_ROOT) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', signal: r.signal };
}
function run(args, cwd = D_ROOT) {
  const raw = runRaw(args, cwd);
  let json = null;
  try { json = JSON.parse(raw.stdout); } catch { /* not JSON */ }
  return { ...raw, json };
}
function runOk(args, label, cwd = D_ROOT) {
  const r = run(args, cwd);
  check(r.status === 0, label + ' exit=0', 'status=' + r.status + ' signal=' + r.signal + ' stderr=' + truncate(r.stderr) + ' stdout=' + truncate(r.stdout));
  check(r.stderr === '', label + ' stderr empty', truncate(r.stderr));
  check(r.json !== null && r.json.ok === true && r.json.schemaVersion === 1 && r.json.command === 'progress' && r.json.boundary === 'read-only-progress-projection', label + ' one valid JSON envelope', truncate(r.stdout));
  return r.json;
}
function expectJsonError(r, label) {
  check(r.status === 2, label + ' exit=2', 'status=' + r.status);
  check(r.stderr === '', label + ' stderr empty', truncate(r.stderr));
  const lines = r.stdout.split('\n');
  check(lines.length === 2 && lines[1] === '', label + ' stdout exactly one JSON line', truncate(r.stdout));
  check(r.json !== null && r.json.ok === false && r.json.schemaVersion === 1 && r.json.command === 'progress' && r.json.boundary === 'read-only-progress-projection', label + ' error envelope fields', truncate(r.stdout));
  check(r.json !== null && r.json.error !== null && typeof r.json.error.code === 'string' && r.json.error.code.length > 0 && typeof r.json.error.message === 'string' && r.json.error.message.length > 0, label + ' error.code/message', truncate(r.stdout));
  check(!r.stdout.includes('\n    at ') && !/\n\s+at\s/.test(r.stdout + r.stderr), label + ' no stack trace', truncate(r.stdout + r.stderr));
}
function byId(report, id) { return report.tasks.find((t) => t.id === id); }
function idsOf(list) { return list.map((t) => t.id); }
function sha256(data) { return createHash('sha256').update(data).digest('hex'); }
function snapshotTree(root) {
  const rows = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      const st = lstatSync(abs);
      const rel = abs.slice(root.length + 1).split('\\').join('/');
      if (st.isSymbolicLink()) rows.push('L ' + rel + ' -> ' + readlinkSync(abs));
      else if (st.isDirectory()) { rows.push('D ' + rel); walk(abs); }
      else if (st.isFile()) rows.push('F ' + rel + ' ' + sha256(readFileSync(abs)));
      else rows.push('O ' + rel);
    }
  };
  walk(root);
  return { digest: sha256(rows.join('\n')), entries: rows.length };
}
function git(dir, args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ' failed: ' + r.stderr);
  return r.stdout.trim();
}
function initGitFixture(dir) {
  git(dir, ['init', '-q']);
  git(dir, ['add', '-A']);
  git(dir, ['-c', 'user.name=pf-progress-audit', '-c', 'user.email=audit@example.invalid', 'commit', '-q', '-m', 'fixture baseline']);
  return git(dir, ['rev-parse', 'HEAD']);
}
function rawContainsNaN(text) { return /NaN|Infinity/.test(text); }

emit('=== PF-CLI-PROGRESS-01 independent AUDIT harness ===');
emit('D_ROOT=' + D_ROOT);
emit('tempRoot=' + tempRoot);
emit('node=' + process.version + ' platform=' + process.platform);

// ---------------------------------------------------------------------------
// A. Six-moment lifecycle: 4 parallel builders + 1 integration + 1 batch audit
// ---------------------------------------------------------------------------
emit('\n--- A. lifecycle 0/6 -> 2/4 middle -> wave2 ready -> audit ready -> audit delivered -> lead adopted 6/6 ---');
{
  const dir = newProject('pf-aud-life-');
  const w1 = ['W1-A', 'W1-B', 'W1-C', 'W1-D'];
  for (const id of w1) writePackage(dir, id, { role: 'builder' });
  writePackage(dir, 'W2', { role: 'builder', dependsOn: w1 });
  writePackage(dir, 'AUD', { role: 'auditor', dependsOn: [...w1, 'W2'] });
  writePlan(dir, 'next-phase-20260101', [...w1, 'W2', 'AUD']);
  mkdirSync(join(dir, 'docs/engineering/review'), { recursive: true });
  const args = ['progress', '--dir=' + dir, '--json'];

  let r = runOk(args, 'A.t0');
  const baseSummary0 = { plannedCount: 6, completedCount: 0, inReviewCount: 0, inProgressCount: 0, readyCount: 4, pendingCount: 2, changesRequestedCount: 0, blockedCount: 0, unknownCount: 0, completionRate: { state: 'known', value: 0, percent: 0, numerator: 0, denominator: 6, reason: null }, nextParallel: true };
  eq(r.plan.state, 'known', 'A.t0 plan.state=known');
  eq(r.plan.source, 'auto-plan', 'A.t0 plan.source=auto-plan');
  eq(r.plan.taskIds, [...w1, 'W2', 'AUD'], 'A.t0 plan.taskIds order');
  eq(r.summary, baseSummary0, 'A.t0 summary exact');
  eq(idsOf(r.current), [], 'A.t0 current=[]');
  eq(idsOf(r.next), w1, 'A.t0 next=wave1');
  eq(r.nextParallel, true, 'A.t0 nextParallel=true');
  eq(idsOf(r.upcoming), [], 'A.t0 upcoming=[]');
  eq(r.waves.map((w) => [w.wave, w.taskIds, w.parallel, w.completedCount, w.totalCount]), [[1, w1, true, 0, 4], [2, ['W2'], false, 0, 1], [3, ['AUD'], false, 0, 1]], 'A.t0 waves exact');
  eq(r.tasks.map((t) => [t.id, t.status, t.wave]), [...w1.map((id) => [id, 'ready', 1]), ['W2', 'pending', 2], ['AUD', 'pending', 3]], 'A.t0 task statuses/waves');
  eq(byId(r, 'W2').waitingOn, w1, 'A.t0 W2 waitingOn wave1');
  eq(byId(r, 'AUD').waitingOn, [...w1, 'W2'], 'A.t0 AUD waitingOn all upstream');

  writeReceipt(dir, 'W1-A', 'READY_FOR_REVIEW', { date: '2026-01-02' });
  writeReceipt(dir, 'W1-B', 'READY_FOR_REVIEW', { date: '2026-01-02' });
  r = runOk(args, 'A.t1');
  eq(r.summary, { ...baseSummary0, inReviewCount: 2, readyCount: 2 }, 'A.t1 summary exact (2 delivered, 2 still ready)');
  eq(idsOf(r.current), ['W1-A', 'W1-B'], 'A.t1 current=delivered pair');
  check(r.current.every((t) => t.status === 'in_review' && t.awaitingLeadAdoption === true && t.receiptStatus === 'READY_FOR_REVIEW'), 'A.t1 current rows in_review/awaitingLeadAdoption/receiptStatus');
  eq(idsOf(r.next), ['W1-C', 'W1-D'], 'A.t1 next=remaining wave1');
  eq(r.nextParallel, true, 'A.t1 nextParallel=true');
  eq(idsOf(r.upcoming), [], 'A.t1 upcoming=[]');

  writeReceipt(dir, 'W1-C', 'READY_FOR_REVIEW', { date: '2026-01-02' });
  writeReceipt(dir, 'W1-D', 'READY_FOR_REVIEW', { date: '2026-01-02' });
  r = runOk(args, 'A.t2');
  eq(r.summary, { ...baseSummary0, inReviewCount: 4, readyCount: 1, pendingCount: 1, nextParallel: false }, 'A.t2 summary exact (wave2 ready)');
  eq(idsOf(r.current), w1, 'A.t2 current=four in_review builders');
  eq(idsOf(r.next), ['W2'], 'A.t2 next=[W2]');
  eq(byId(r, 'W2').status, 'ready', 'A.t2 W2 ready');
  eq(byId(r, 'W2').upstreamAwaitingAdoption, true, 'A.t2 W2 upstreamAwaitingAdoption=true');
  eq(byId(r, 'AUD').waitingOn, ['W2'], 'A.t2 AUD waitingOn=[W2]');
  eq(r.nextParallel, false, 'A.t2 nextParallel=false');

  writeReceipt(dir, 'W2', 'DONE_WITH_UNVERIFIED', { date: '2026-01-03' });
  r = runOk(args, 'A.t3');
  eq(r.summary, { ...baseSummary0, inReviewCount: 5, readyCount: 1, pendingCount: 0, nextParallel: false }, 'A.t3 summary exact (audit ready)');
  eq(idsOf(r.current), ['W1-A', 'W1-B', 'W1-C', 'W1-D', 'W2'], 'A.t3 current=five delivered');
  eq(idsOf(r.next), ['AUD'], 'A.t3 next=[AUD]');
  eq(byId(r, 'AUD').role, 'auditor', 'A.t3 AUD role=auditor');
  eq(byId(r, 'AUD').upstreamAwaitingAdoption, true, 'A.t3 AUD upstreamAwaitingAdoption=true');
  eq(r.nextParallel, false, 'A.t3 nextParallel=false');

  writeReceipt(dir, 'AUD', 'AUDITED', { date: '2026-01-05', conclusion: 'ACCEPTED_WITH_LIMITATION' });
  r = runOk(args, 'A.t4');
  eq(r.summary, { ...baseSummary0, inReviewCount: 6, readyCount: 0, pendingCount: 0, nextParallel: false }, 'A.t4 summary exact (audit delivered, awaiting adoption)');
  eq(idsOf(r.current), ['AUD', 'W1-A', 'W1-B', 'W1-C', 'W1-D', 'W2'], 'A.t4 current auditor-first deterministic order');
  check(r.current.every((t) => t.status === 'in_review' && t.awaitingLeadAdoption === true), 'A.t4 all current awaitingLeadAdoption=true');
  eq(byId(r, 'AUD').auditConclusion, 'ACCEPTED_WITH_LIMITATION', 'A.t4 AUD auditConclusion parsed');
  eq(byId(r, 'W1-A').auditConclusion, null, 'A.t4 W1-A auditConclusion null');
  eq(idsOf(r.next), [], 'A.t4 next=[]');
  eq(idsOf(r.upcoming), [], 'A.t4 upcoming=[]');
  eq(r.reviews.unadoptedAuditReceipts.map((x) => [x.taskId, x.auditConclusion, x.awaitingLeadAdoption]), [['AUD', 'ACCEPTED_WITH_LIMITATION', true]], 'A.t4 unadoptedAuditReceipts=[AUD]');
  eq(r.reviews.passRate.state, 'unknown', 'A.t4 passRate.state=unknown (no reviews)');
  eq(r.reviews.passRate.value, null, 'A.t4 passRate.value=null');
  eq(r.reviews.passRate.reason, 'no_decided_reviews', 'A.t4 passRate.reason=no_decided_reviews');

  writeReview(dir, 'AUD', '2026-01-06', 'ACCEPTED');
  r = runOk(args, 'A.t5');
  eq(r.summary, { plannedCount: 6, completedCount: 6, inReviewCount: 0, inProgressCount: 0, readyCount: 0, pendingCount: 0, changesRequestedCount: 0, blockedCount: 0, unknownCount: 0, completionRate: { state: 'known', value: 1, percent: 100, numerator: 6, denominator: 6, reason: null }, nextParallel: false }, 'A.t5 summary exact (6/6 completed)');
  eq(r.waves.map((w) => [w.wave, w.completedCount, w.totalCount]), [[1, 4, 4], [2, 1, 1], [3, 1, 1]], 'A.t5 waves completed 4/1/1');
  eq(idsOf(r.current), [], 'A.t5 current=[]');
  eq(idsOf(r.next), [], 'A.t5 next=[]');
  eq(idsOf(r.upcoming), [], 'A.t5 upcoming=[]');
  eq(r.nextParallel, false, 'A.t5 nextParallel=false');
  for (const id of [...w1, 'W2']) {
    const t = byId(r, id);
    eq([t.status, t.completionBasis, t.coveredBy], ['completed', 'covering_audit_adopted', 'AUD'], 'A.t5 ' + id + ' completed via covering audit AUD');
  }
  eq([byId(r, 'AUD').status, byId(r, 'AUD').completionBasis, byId(r, 'AUD').coveredBy, byId(r, 'AUD').reviewStatus], ['completed', 'direct_review', null, 'ACCEPTED'], 'A.t5 AUD completed via direct review');
  eq(byId(r, 'AUD').reviewPath, 'docs/engineering/review/审查-AUD-2026-01-06.md', 'A.t5 AUD reviewPath');
  eq(byId(r, 'AUD').reviewDate, '2026-01-06', 'A.t5 AUD reviewDate');
  eq(byId(r, 'W1-A').reviewPath, null, 'A.t5 covering target has no direct reviewPath');
  eq([r.reviews.passRate.state, r.reviews.passRate.value, r.reviews.passRate.percent, r.reviews.passRate.numerator, r.reviews.passRate.denominator, r.reviews.passRate.strictAcceptedCount], ['known', 1, 100, 1, 1, 1], 'A.t5 passRate 1/1 accepted');
  eq(r.reviews.unadoptedAuditReceipts, [], 'A.t5 unadoptedAuditReceipts cleared after adoption');
  eq(r.reviews.recent.length, 1, 'A.t5 recent has 1 review');
  eq(r.reviews.recent[0].subjectId, 'AUD', 'A.t5 recent subjectId=AUD');
}

// ---------------------------------------------------------------------------
// B. Two-task paired batch: reverse alignment and negative propagation
// ---------------------------------------------------------------------------
emit('\n--- B. paired batch reverse alignment + CHANGES_REQUESTED/BLOCKED propagation ---');
{
  const dir = newProject('pf-aud-pair-');
  writePackage(dir, 'PB', { role: 'builder' });
  writePackage(dir, 'PA', { role: 'auditor', dependsOn: ['PB'] });
  writePlan(dir, 'next-phase-20260201', ['PB', 'PA']);
  writeReceipt(dir, 'PB', 'READY_FOR_REVIEW', { date: '2026-02-01' });
  writeReview(dir, 'PB', '2026-02-02', 'ACCEPTED');
  writeReceipt(dir, 'PA', 'AUDITED', { date: '2026-02-02', conclusion: 'ACCEPTED_WITH_LIMITATION' });
  let r = runOk(['progress', '--dir=' + dir, '--json'], 'B1');
  eq([byId(r, 'PB').status, byId(r, 'PB').completionBasis], ['completed', 'direct_review'], 'B1 PB completed direct_review');
  eq([byId(r, 'PA').status, byId(r, 'PA').completionBasis, byId(r, 'PA').auditConclusion], ['completed', 'targets_lead_reviewed', 'ACCEPTED_WITH_LIMITATION'], 'B1 auditor reverse-aligned completed');
  eq(r.summary.completedCount, 2, 'B1 completedCount=2');
  eq(r.reviews.passRate.strictAcceptedCount, 1, 'B1 passRate strictAcceptedCount=1');
  eq(r.reviews.passRate.denominator, 1, 'B1 passRate denominator=1');

  const dir2 = newProject('pf-aud-paircr-');
  writePackage(dir2, 'CB', { role: 'builder' });
  writePackage(dir2, 'CA', { role: 'auditor', dependsOn: ['CB'] });
  writePlan(dir2, 'next-phase-20260202', ['CB', 'CA']);
  writeReceipt(dir2, 'CB', 'READY_FOR_REVIEW', { date: '2026-02-01' });
  writeReceipt(dir2, 'CA', 'AUDITED', { date: '2026-02-03', conclusion: 'CHANGES_REQUESTED' });
  r = runOk(['progress', '--dir=' + dir2, '--json'], 'B2');
  eq([byId(r, 'CB').status, byId(r, 'CB').reason, byId(r, 'CB').coveredBy], ['changes_requested', 'audit_conclusion_changes_requested', 'CA'], 'B2 CB changes_requested from audit conclusion');
  eq([byId(r, 'CA').status, byId(r, 'CA').reason], ['changes_requested', 'audit_conclusion_changes_requested'], 'B2 CA own audit conclusion changes_requested');
  eq(r.summary.changesRequestedCount, 2, 'B2 changesRequestedCount=2');
  eq(idsOf(r.current), ['CA', 'CB'], 'B2 current order auditor first');

  const dir3 = newProject('pf-aud-pairblk-');
  writePackage(dir3, 'BB', { role: 'builder' });
  writePackage(dir3, 'BA', { role: 'auditor', dependsOn: ['BB'] });
  writePlan(dir3, 'next-phase-20260203', ['BB', 'BA']);
  writeReceipt(dir3, 'BB', 'READY_FOR_REVIEW', { date: '2026-02-01' });
  writeReceipt(dir3, 'BA', 'AUDITED', { date: '2026-02-04', conclusion: 'BLOCKED' });
  r = runOk(['progress', '--dir=' + dir3, '--json'], 'B3');
  eq([byId(r, 'BB').status, byId(r, 'BB').reason, byId(r, 'BB').coveredBy], ['blocked', 'audit_conclusion_blocked', 'BA'], 'B3 BB blocked from audit conclusion');
  eq([byId(r, 'BA').status, byId(r, 'BA').reason], ['blocked', 'audit_conclusion_blocked'], 'B3 BA own audit conclusion blocked');
  eq(r.summary.blockedCount, 2, 'B3 blockedCount=2');

  const dir4 = newProject('pf-aud-pairacc-');
  writePackage(dir4, 'EB', { role: 'builder' });
  writePackage(dir4, 'EA', { role: 'auditor', dependsOn: ['EB'] });
  writePlan(dir4, 'next-phase-20260204', ['EB', 'EA']);
  writeReceipt(dir4, 'EB', 'READY_FOR_REVIEW', { date: '2026-02-01' });
  writeReceipt(dir4, 'EA', 'AUDITED', { date: '2026-02-05', conclusion: 'ACCEPTED' });
  r = runOk(['progress', '--dir=' + dir4, '--json'], 'B4');
  eq(byId(r, 'EB').status, 'in_review', 'B4 builder NOT completed without lead adoption of covering audit');
  eq([byId(r, 'EA').status, byId(r, 'EA').awaitingLeadAdoption], ['in_review', true], 'B4 auditor awaitingLeadAdoption=true');
  eq(r.summary.completedCount, 0, 'B4 completedCount=0');
  eq(idsOf(r.current), ['EA', 'EB'], 'B4 current order auditor first');
}

// ---------------------------------------------------------------------------
// C. Plan selectors, extraction, auto discovery, unknown plan negatives
// ---------------------------------------------------------------------------
emit('\n--- C. --tasks / --plan file+dir / extraction / auto-discovery / plan unknown ---');
{
  const dir = newProject('pf-aud-plan-');
  for (const id of ['MIX-A', 'MIX-B', 'ORDER-A', 'ORDER-B', 'PLANONLY', 'T1', 'T2']) writePackage(dir, id, { role: 'builder' });
  const mixPlan = [
    '# Mixed plan',
    '',
    'Historical prose mentions bare task HISTORICAL-99 and old plan docs/engineering/plans/next-phase-20261223.',
    '',
    '| ID | Package |',
    '| --- | --- |',
    '| MIX-B | docs/engineering/tasks/MIX-B.task.json |',
    '| MIX-A | docs/engineering/tasks/MIX-A.task.json |',
    '| MIX-B-dup | docs/engineering/tasks/MIX-B.task.json |',
    '',
    '~~~md',
    'docs/engineering/tasks/FENCED-ONLY.task.json',
    '~~~',
    '',
    FENCE + 'text',
    'docs/engineering/tasks/FENCED-BACKTICK.task.json',
    FENCE,
    '',
  ].join('\n');
  writeAt(dir, 'docs/engineering/plans/MIX-PLAN.md', mixPlan);
  writePlan(dir, 'next-phase-20260701', ['ORDER-A'], 'README.md');
  writePlan(dir, 'next-phase-20260701', ['ORDER-B'], 'PLAN.md');
  writePlan(dir, 'next-phase-20260702', ['PLANONLY'], 'PLAN.md');
  writeAt(dir, 'docs/engineering/plans/EMPTY-PLAN.md', ['# Empty plan', '', 'Prose mentions LEGACY-123 and docs/engineering/tasks/NOT-A-REF.json', '', FENCE + 'text', 'docs/engineering/tasks/FENCED-ONLY.task.json', FENCE, ''].join('\n'));

  let r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/MIX-PLAN.md', '--json'], 'C.mix-plan');
  eq([r.plan.state, r.plan.source, r.plan.taskIds, r.plan.planPath], ['known', 'plan-file', ['MIX-B', 'MIX-A'], 'docs/engineering/plans/MIX-PLAN.md'], 'C.mix-plan ignores fences+prose and preserves first-seen order/dedupe');
  eq([r.summary.plannedCount, r.summary.readyCount], [2, 2], 'C.mix-plan planned=2 ready=2');

  r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/next-phase-20260701', '--json'], 'C.dir-readme');
  eq([r.plan.taskIds, r.plan.planPath], [['ORDER-A'], 'docs/engineering/plans/next-phase-20260701/README.md'], 'C.dir-readme prefers README.md over PLAN.md');

  r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/next-phase-20260702', '--json'], 'C.dir-plain');
  eq([r.plan.taskIds, r.plan.planPath], [['PLANONLY'], 'docs/engineering/plans/next-phase-20260702/PLAN.md'], 'C.dir-plain falls back to PLAN.md when README absent');

  r = runOk(['progress', '--dir=' + dir, '--tasks=T2,T1,T2', '--json'], 'C.tasks-arg');
  eq([r.plan.state, r.plan.source, r.plan.taskIds, r.plan.planPath], ['known', 'tasks-arg', ['T2', 'T1'], null], 'C.tasks-arg keeps input order, dedupes, source=tasks-arg');
  eq([r.summary.plannedCount, r.summary.readyCount], [2, 2], 'C.tasks-arg planned=2 ready=2');

  r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/EMPTY-PLAN.md', '--json'], 'C.explicit-zero-refs');
  eq([r.plan.state, r.plan.source, r.plan.taskIds, r.plan.reason, r.plan.candidates], ['unknown', 'plan-file', [], 'no_task_package_refs_in_plan', []], 'C.explicit-zero-refs plan unknown + reason');
  eq([r.summary.plannedCount, r.summary.completedCount, r.summary.completionRate.state, r.summary.completionRate.value, r.summary.completionRate.reason], [null, null, 'unknown', null, 'plan_unknown'], 'C.explicit-zero-refs plannedCount/completed null, completionRate unknown/null');
  eq([r.tasks, r.waves, r.current, r.next, r.upcoming], [[], [], [], [], []], 'C.explicit-zero-refs tasks/waves/current/next/upcoming empty');

  const noPlan = newProject('pf-aud-noplan-');
  mkdirSync(join(noPlan, 'docs/engineering/review'), { recursive: true });
  r = runOk(['progress', '--dir=' + noPlan, '--json'], 'C.no-candidates');
  eq([r.plan.state, r.plan.source, r.plan.reason, r.plan.candidates, r.plan.taskIds], ['unknown', 'auto-plan', 'no_active_plan_discovered', [], []], 'C.no-candidates plan unknown no_active_plan_discovered');
  eq([r.summary.plannedCount, r.summary.completedCount, r.summary.completionRate.state, r.summary.completionRate.value, r.summary.completionRate.reason], [null, null, 'unknown', null, 'plan_unknown'], 'C.no-candidates summary nulls + completionRate unknown');

  const und = newProject('pf-aud-undated-');
  writePackage(und, 'UND-A'); writePackage(und, 'UND-B');
  writePlan(und, 'alpha', ['UND-A']);
  writePlan(und, 'beta', ['UND-B']);
  r = runOk(['progress', '--dir=' + und, '--json'], 'C.undated-multi');
  eq([r.plan.state, r.plan.reason, r.plan.candidates, r.plan.taskIds], ['unknown', 'undated_plan_candidates', ['docs/engineering/plans/alpha/README.md', 'docs/engineering/plans/beta/README.md'], []], 'C.undated-multi refuses to pick, lists candidates sorted');
  eq([r.summary.plannedCount, r.summary.completedCount], [null, null], 'C.undated-multi summary null');

  const tie = newProject('pf-aud-tie-');
  writePackage(tie, 'TIE-A'); writePackage(tie, 'TIE-B');
  writePlan(tie, 'next-phase-20260101', ['TIE-A']);
  writePlan(tie, 'alt-phase-20260101', ['TIE-B']);
  r = runOk(['progress', '--dir=' + tie, '--json'], 'C.date-tie');
  eq([r.plan.state, r.plan.reason, r.plan.candidates], ['unknown', 'ambiguous_plan_candidates', ['docs/engineering/plans/alt-phase-20260101/README.md', 'docs/engineering/plans/next-phase-20260101/README.md']], 'C.date-tie refuses, lists candidates sorted');
  eq([r.plan.taskIds, r.summary.plannedCount], [[], null], 'C.date-tie taskIds empty, plannedCount null');

  const one = newProject('pf-aud-oneundated-');
  writePackage(one, 'ONE-U'); writePlan(one, 'undated-plan', ['ONE-U']);
  r = runOk(['progress', '--dir=' + one, '--json'], 'C.single-undated');
  eq([r.plan.state, r.plan.source, r.plan.taskIds, r.plan.planDate], ['known', 'auto-plan', ['ONE-U'], null], 'C.single-undated single candidate accepted (no date)');
  const many = newProject('pf-aud-manydated-');
  writePackage(many, 'D-OLD'); writePackage(many, 'D-NEW');
  writePlan(many, 'next-phase-20260101', ['D-OLD']);
  writePlan(many, 'next-phase-20260102', ['D-NEW']);
  r = runOk(['progress', '--dir=' + many, '--json'], 'C.unique-newest');
  eq([r.plan.state, r.plan.taskIds, r.plan.planDate, r.plan.candidates.length], ['known', ['D-NEW'], '2026-01-02', 2], 'C.unique-newest picks unique newest dated candidate');
}

// ---------------------------------------------------------------------------
// D. Unknown task-state negatives and upcoming
// ---------------------------------------------------------------------------
emit('\n--- D. unknown state negatives (cycle, bad packages/receipt, conflict, external dep) + upcoming ---');
{
  let dir = newProject('pf-aud-cycle-');
  writePackage(dir, 'CY1', { dependsOn: ['CY2'] });
  writePackage(dir, 'CY2', { dependsOn: ['CY1'] });
  writeAt(dir, 'docs/engineering/plans/CYCLE.md', planText(['CY1', 'CY2']));
  mkdirSync(join(dir, 'docs/engineering/review'), { recursive: true });
  let r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/CYCLE.md', '--json'], 'D.cycle');
  eq(r.tasks.map((t) => [t.id, t.status, t.reason, t.wave]), [['CY1', 'unknown', 'dependency_cycle', null], ['CY2', 'unknown', 'dependency_cycle', null]], 'D.cycle both unknown dependency_cycle, wave null');
  eq([r.summary.unknownCount, r.summary.plannedCount, r.summary.completedCount, r.summary.completionRate.state, r.summary.completionRate.value, r.summary.completionRate.numerator, r.summary.completionRate.denominator], [2, 2, 0, 'partial', 0, 0, 2], 'D.cycle summary partial 0/2');
  eq([r.waves, r.next, r.current], [[], [], []], 'D.cycle no waves/next/current');

  dir = newProject('pf-aud-badpkg-');
  writeAt(dir, 'docs/engineering/tasks/M-BADJSON.task.json', '{not valid json\n');
  writeAt(dir, 'docs/engineering/tasks/M-BADUTF8.task.json', Buffer.from([0xff, 0xfe, 0x7b, 0x7d]));
  writePackage(dir, 'M-OK', {});
  writeAt(dir, 'docs/engineering/plans/BADPKG.md', planText(['M-MISSING', 'M-BADJSON', 'M-BADUTF8', 'M-OK']));
  mkdirSync(join(dir, 'docs/engineering/review'), { recursive: true });
  r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/BADPKG.md', '--json'], 'D.badpkg');
  eq(r.tasks.map((t) => [t.id, t.status, t.reason]), [['M-MISSING', 'unknown', 'task_package_missing'], ['M-BADJSON', 'unknown', 'task_package_invalid'], ['M-BADUTF8', 'unknown', 'task_package_unreadable'], ['M-OK', 'ready', null]], 'D.badpkg missing/invalid/nonUTF8 unknown, valid sibling ready');
  eq([r.summary.plannedCount, r.summary.readyCount, r.summary.unknownCount, r.waves.length, r.waves[0].taskIds], [4, 1, 3, 1, ['M-OK']], 'D.badpkg summary + only valid sibling in wave');

  dir = newProject('pf-aud-badrec-');
  writePackage(dir, 'BADREC', {});
  writeAt(dir, 'docs/engineering/tasks/交付-BADREC.md', 'this is not a frontmatter receipt at all\n\nACCEPTED\n');
  writeAt(dir, 'docs/engineering/plans/BADREC.md', planText(['BADREC']));
  mkdirSync(join(dir, 'docs/engineering/review'), { recursive: true });
  r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/BADREC.md', '--json'], 'D.badreceipt');
  const br = byId(r, 'BADREC');
  eq(br.status, 'unknown', 'D.badreceipt task unknown');
  check(typeof br.reason === 'string' && br.reason.startsWith('receipt_'), 'D.badreceipt reason starts receipt_', String(br.reason));
  eq([br.receiptPath, br.receiptStatus], ['docs/engineering/tasks/交付-BADREC.md', null], 'D.badreceipt receiptPath exposed, receiptStatus null');
  eq([r.summary.unknownCount, r.summary.completionRate.state], [1, 'partial'], 'D.badreceipt summary unknown + completionRate partial');

  dir = newProject('pf-aud-conflict-');
  writePackage(dir, 'CF', {});
  writePlan(dir, 'next-phase-20260801', ['CF']);
  writeReceipt(dir, 'CF', 'READY_FOR_REVIEW', { date: '2026-01-01' });
  writeReview(dir, 'CF', '2026-01-07', 'ACCEPTED');
  // Same subject + same provable date via a second distinct filename (frontmatter date wins).
  writeReviewFile(dir, '审查-CF.md', 'CHANGES_REQUESTED', '2026-01-07');
  r = runOk(['progress', '--dir=' + dir, '--json'], 'D.conflict');
  eq([byId(r, 'CF').status, byId(r, 'CF').reason], ['unknown', 'same_day_review_conflict'], 'D.conflict same-day ACCEPTED vs CHANGES_REQUESTED -> unknown');
  eq([r.reviews.passRate.state, r.reviews.passRate.value, r.reviews.passRate.denominator], ['known', 0.5, 2], 'D.conflict passRate counts both reviews 1/2');

  dir = newProject('pf-aud-ext-');
  writePackage(dir, 'EXTA', { dependsOn: ['EXT-OUT'] });
  writeAt(dir, 'docs/engineering/plans/EXT.md', planText(['EXTA']));
  mkdirSync(join(dir, 'docs/engineering/review'), { recursive: true });
  r = runOk(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/EXT.md', '--json'], 'D.extdep');
  eq([byId(r, 'EXTA').status, byId(r, 'EXTA').reason], ['unknown', 'external_dependency_unresolved'], 'D.extdep unresolved outside plan -> unknown');
  eq([r.summary.unknownCount, r.summary.completionRate.state], [1, 'partial'], 'D.extdep unknown count');

  dir = newProject('pf-aud-upcoming-');
  writePackage(dir, 'UA', { role: 'auditor' });
  writePackage(dir, 'UB', { role: 'builder', dependsOn: ['UA'] });
  writePlan(dir, 'next-phase-20260802', ['UA', 'UB']);
  writeReceipt(dir, 'UA', 'AUDITED', { date: '2026-01-04', conclusion: 'ACCEPTED_WITH_LIMITATION' });
  r = runOk(['progress', '--dir=' + dir, '--json'], 'D.upcoming');
  eq([r.next.length, r.upcoming.length], [0, 1], 'D.upcoming next empty, upcoming has 1');
  eq([r.upcoming[0].id, r.upcoming[0].status, r.upcoming[0].waitingOn, r.upcoming[0].wave], ['UB', 'pending', ['UA'], 2], 'D.upcoming UB pending waitingOn=[UA] wave=2');
  eq([byId(r, 'UA').status, byId(r, 'UA').awaitingLeadAdoption], ['in_review', true], 'D.upcoming UA auditor in_review');
  eq(r.nextParallel, false, 'D.upcoming nextParallel=false');
}

// ---------------------------------------------------------------------------
// E. Reviews: ordering/date/mtime, scope, limit, passRate, unadopted, missing dir
// ---------------------------------------------------------------------------
emit('\n--- E. reviews ordering (mtime independent), scope, limit, passRate, unadopted, missing dir ---');
{
  const dir = newProject('pf-aud-reviews-');
  writePackage(dir, 'R-PLAN', {});
  writePlan(dir, 'next-phase-20260301', ['R-PLAN']);
  writeReceipt(dir, 'R-PLAN', 'READY_FOR_REVIEW', { date: '2026-02-15' });
  writeReview(dir, 'R-PLAN', '2026-02-01', 'CHANGES_REQUESTED');
  writeReview(dir, 'R-PLAN', '2026-03-01', 'ACCEPTED');
  writeReview(dir, 'OTHER', '2026-06-01', 'ACCEPTED');
  writeReview(dir, 'EX', '2026-05-01', 'DRAFT');
  writeAt(dir, 'docs/engineering/review/审查-NOREVIEW.md', 'No frontmatter here; prose says ACCEPTED but must not be guessed.\n');
  const beforeRaw = runRaw(['progress', '--dir=' + dir, '--json']);
  const before = runOk(['progress', '--dir=' + dir, '--json'], 'E.default');
  const order = ['审查-OTHER-2026-06-01.md', '审查-EX-2026-05-01.md', '审查-R-PLAN-2026-03-01.md', '审查-R-PLAN-2026-02-01.md', '审查-NOREVIEW.md'];
  eq(before.reviews.recent.map((x) => x.fileName), order, 'E.default recent ordered by provable date desc, undated last');
  eq(before.reviews.recent.map((x) => x.date), ['2026-06-01', '2026-05-01', '2026-03-01', '2026-02-01', null], 'E.default recent dates');
  eq(before.reviews.recent.map((x) => x.verdict), ['accepted', 'excluded', 'accepted', 'changes_requested', 'unknown'], 'E.default recent verdicts strict mapping');
  eq(before.reviews.recent[4].reason, 'frontmatter_missing', 'E.default no-frontmatter reason=frontmatter_missing');
  const pr = before.reviews.passRate;
  eq([pr.state, pr.percent, pr.numerator, pr.denominator, pr.strictAcceptedCount, pr.acceptedWithLimitationCount, pr.changesRequestedCount, pr.blockedCount, pr.excludedCount, pr.unknownCount, pr.totalReviewFiles], ['partial', 66.7, 2, 3, 2, 0, 1, 0, 1, 1, 5], 'E.default passRate partial 2/3, 66.7, excluded1 unknown1 total5');
  check(Math.abs(pr.value - 2 / 3) < 1e-12, 'E.default passRate value=2/3', String(pr.value));
  eq(pr.unknownFiles, ['docs/engineering/review/审查-NOREVIEW.md'], 'E.default passRate.unknownFiles sample');
  eq(before.reviews.scannedReviewFiles, 5, 'E.default scannedReviewFiles=5');
  eq([byId(before, 'R-PLAN').status, byId(before, 'R-PLAN').completionBasis, byId(before, 'R-PLAN').reviewStatus, byId(before, 'R-PLAN').reviewDate], ['completed', 'direct_review', 'ACCEPTED', '2026-03-01'], 'E.default newest direct review wins (ACCEPTED)');
  eq(before.reviews.recent[0].path, 'docs/engineering/review/审查-OTHER-2026-06-01.md', 'E.default recent path POSIX');

  let r = runOk(['progress', '--dir=' + dir, '--review-limit=2', '--json'], 'E.limit2');
  eq(r.reviews.recent.map((x) => x.fileName), order.slice(0, 2), 'E.limit2 cuts recent to first 2');
  eq(r.reviews.passRate.denominator, 3, 'E.limit2 does not change passRate');
  r = runOk(['progress', '--dir=' + dir, '--review-limit=1', '--json'], 'E.limit1');
  eq(r.reviews.recent.map((x) => x.fileName), order.slice(0, 1), 'E.limit1 cuts recent to first 1');

  r = runOk(['progress', '--dir=' + dir, '--review-scope=plan', '--json'], 'E.scope-plan');
  eq(r.reviews.recent.map((x) => x.fileName), ['审查-R-PLAN-2026-03-01.md', '审查-R-PLAN-2026-02-01.md'], 'E.scope-plan recent only plan subject');
  const ps = r.reviews.passRate;
  eq([r.reviews.scope, r.reviews.scoped, r.reviews.totalReviewFiles, r.reviews.scannedReviewFiles, ps.state, ps.value, ps.percent, ps.numerator, ps.denominator, ps.strictAcceptedCount, ps.changesRequestedCount, ps.unknownCount, ps.excludedCount], ['plan', true, 2, 5, 'known', 0.5, 50, 1, 2, 1, 1, 0, 0], 'E.scope-plan passRate 1/2 known 50%, scanned 5');

  const reviewDir = join(dir, 'docs/engineering/review');
  const mtimes = {
    '审查-OTHER-2026-06-01.md': 1577836800,
    '审查-R-PLAN-2026-03-01.md': 1577923200,
    '审查-R-PLAN-2026-02-01.md': 1578009600,
    '审查-EX-2026-05-01.md': 1578096000,
    '审查-NOREVIEW.md': 1893456000,
  };
  for (const [name, t] of Object.entries(mtimes)) utimesSync(join(reviewDir, name), t, t);
  const afterRaw = runRaw(['progress', '--dir=' + dir, '--json']);
  eq(afterRaw.stdout, beforeRaw.stdout, 'E.mtime reversal leaves stdout byte-identical');
  eq(afterRaw.status, 0, 'E.mtime reversal exit=0');

  const ux = newProject('pf-aud-planscopeunknown-');
  writeReview(ux, 'UX', '2026-04-01', 'ACCEPTED');
  r = runOk(['progress', '--dir=' + ux, '--review-scope=plan', '--json'], 'E.scope-plan-unknown');
  eq([r.plan.state, r.reviews.scope, r.reviews.scoped, r.reviews.totalReviewFiles, r.reviews.recent.length], ['unknown', 'plan', false, 0, 0], 'E.scope-plan-unknown plan unknown, scoped false, recent empty');
  eq([r.reviews.passRate.state, r.reviews.passRate.value, r.reviews.passRate.percent, r.reviews.passRate.reason], ['unknown', null, null, 'plan_unknown'], 'E.scope-plan-unknown passRate unknown/plan_unknown/null');
  eq(r.reviews.scannedReviewFiles, 1, 'E.scope-plan-unknown still scanned 1 review file');
  const all = runOk(['progress', '--dir=' + ux, '--review-scope=all', '--json'], 'E.scope-all-unknownplan');
  eq([all.reviews.passRate.state, all.reviews.passRate.value, all.reviews.passRate.denominator], ['known', 1, 1], 'E.scope-all-unknownplan scope all still computes 1/1');

  const md = newProject('pf-aud-missingreviewdir-');
  writePackage(md, 'MD', {});
  writePlan(md, 'next-phase-20260901', ['MD']);
  r = runOk(['progress', '--dir=' + md, '--json'], 'E.review-dir-missing');
  eq([r.reviews.passRate.state, r.reviews.passRate.value, r.reviews.passRate.percent, r.reviews.passRate.reason, r.reviews.totalReviewFiles, r.reviews.scannedReviewFiles], ['unknown', null, null, 'review_dir_missing', 0, 0], 'E.review-dir-missing passRate unknown/null/reason');
  check(r.diagnostics.some((d) => d.code === 'review_dir_missing'), 'E.review-dir-missing diagnostics includes review_dir_missing');

  const zd = newProject('pf-aud-zerodecided-');
  writePackage(zd, 'ZD', {});
  writePlan(zd, 'next-phase-20260902', ['ZD']);
  writeReview(zd, 'ZD', '2026-09-01', 'DRAFT');
  r = runOk(['progress', '--dir=' + zd, '--json'], 'E.zero-decided');
  eq([r.reviews.passRate.state, r.reviews.passRate.value, r.reviews.passRate.percent, r.reviews.passRate.reason, r.reviews.passRate.denominator, r.reviews.passRate.excludedCount, r.reviews.passRate.totalReviewFiles], ['unknown', null, null, 'no_decided_reviews', 0, 1, 1], 'E.zero-decided unknown/null no_decided_reviews (only excluded)');
  check(!rawContainsNaN(runRaw(['progress', '--dir=' + zd, '--json']).stdout), 'E.zero-decided stdout contains no NaN/Infinity');

  const ua = newProject('pf-aud-unadopted-');
  writePackage(ua, 'UP', {});
  writePlan(ua, 'next-phase-20261001', ['UP']);
  writeReceipt(ua, 'UP', 'READY_FOR_REVIEW', { date: '2026-10-01' });
  writeReview(ua, 'UP', '2026-10-02', 'ACCEPTED');
  writeReceipt(ua, 'U-AUD', 'AUDITED', { date: '2026-10-03', conclusion: 'ACCEPTED_WITH_LIMITATION' });
  r = runOk(['progress', '--dir=' + ua, '--json'], 'E.unadopted-all');
  eq(r.reviews.unadoptedAuditReceipts.map((x) => [x.taskId, x.auditConclusion, x.awaitingLeadAdoption]), [['U-AUD', 'ACCEPTED_WITH_LIMITATION', true]], 'E.unadopted-all lists AUDITED receipt awaiting adoption');
  eq([r.reviews.passRate.state, r.reviews.passRate.numerator, r.reviews.passRate.denominator, r.reviews.passRate.totalReviewFiles], ['known', 1, 1, 1], 'E.unadopted-all not in passRate denominator');
  r = runOk(['progress', '--dir=' + ua, '--review-scope=plan', '--json'], 'E.unadopted-plan');
  eq(r.reviews.unadoptedAuditReceipts, [], 'E.unadopted-plan out-of-plan audit receipt not listed');
  eq([r.reviews.passRate.numerator, r.reviews.passRate.denominator], [1, 1], 'E.unadopted-plan passRate 1/1');
  writeReview(ua, 'U-AUD', '2026-10-04', 'ACCEPTED');
  r = runOk(['progress', '--dir=' + ua, '--json'], 'E.unadopted-adopted');
  eq(r.reviews.unadoptedAuditReceipts, [], 'E.unadopted-adopted cleared after lead acceptance');
  eq([r.reviews.passRate.state, r.reviews.passRate.numerator, r.reviews.passRate.denominator, r.reviews.passRate.strictAcceptedCount], ['known', 2, 2, 2], 'E.unadopted-adopted passRate 2/2 counts the lead review');
  eq(r.reviews.recent.map((x) => x.subjectId).slice(0, 2), ['U-AUD', 'UP'], 'E.unadopted-adopted recent newest first');
}

// ---------------------------------------------------------------------------
// F. Symlink skipping
// ---------------------------------------------------------------------------
emit('\n--- F. symlink skips (review + plan candidates) ---');
{
  const dir = newProject('pf-aud-symlink-');
  writePackage(dir, 'PL1', {});
  writePlan(dir, 'next-phase-20260401', ['PL1']);
  mkdirSync(join(dir, 'docs/engineering/review'), { recursive: true });
  writeAt(dir, 'docs/engineering/review-target/REVIEW.md', reviewText('ACCEPTED', '2026-04-01'));
  symlinkSync('../../review-target/REVIEW.md', join(dir, 'docs/engineering/review/审查-LINK-2026-04-01.md'));
  symlinkSync('next-phase-20260401', join(dir, 'docs/engineering/plans/link-plan'));
  const r = runOk(['progress', '--dir=' + dir, '--json'], 'F.symlink');
  eq([r.plan.state, r.plan.taskIds], ['known', ['PL1']], 'F.symlink valid plan still selected');
  eq(r.reviews.totalReviewFiles, 0, 'F.symlink review symlink not counted');
  eq(r.reviews.recent, [], 'F.symlink recent empty');
  const skips = r.diagnostics.filter((d) => d.code === 'SYMLINK_SKIPPED').map((d) => d.path);
  check(skips.includes('docs/engineering/review/审查-LINK-2026-04-01.md'), 'F.symlink SYMLINK_SKIPPED for review file', JSON.stringify(skips));
  check(skips.includes('docs/engineering/plans/link-plan'), 'F.symlink SYMLINK_SKIPPED for plan candidate', JSON.stringify(skips));
  eq(r.summary.readyCount, 1, 'F.symlink task PL1 still ready');
}

// ---------------------------------------------------------------------------
// G. exit 2 matrix
// ---------------------------------------------------------------------------
emit('\n--- G. exit-2 argument/input matrix, no stack, empty stderr under --json ---');
{
  const dir = newProject('pf-aud-errors-');
  writePackage(dir, 'E1', {});
  writePlan(dir, 'next-phase-20260601', ['E1']);
  writeAt(dir, 'plain.txt', 'not a directory\n');
  writeAt(dir, 'docs/engineering/plans/BAD-UTF8.md', Buffer.from([0xff, 0xfe, 0x00, 0x41, 0x80]));
  mkdirSync(join(dir, 'empty-plan-dir'), { recursive: true });
  const cases = [
    ['unknown flag', ['progress', '--json', '--bogus']],
    ['duplicate flag', ['progress', '--json', '--dir=' + dir, '--dir=' + dir]],
    ['missing flag value', ['progress', '--json', '--dir']],
    ['empty flag value', ['progress', '--json', '--dir=']],
    ['unexpected positional', ['progress', '--json', 'foo']],
    ['conflicting selectors', ['progress', '--json', '--dir=' + dir, '--plan=docs/engineering/plans/next-phase-20260601', '--tasks=E1']],
    ['invalid review-scope', ['progress', '--json', '--dir=' + dir, '--review-scope=whatever']],
    ['invalid review-limit 0', ['progress', '--json', '--dir=' + dir, '--review-limit=0']],
    ['invalid review-limit abc', ['progress', '--json', '--dir=' + dir, '--review-limit=abc']],
    ['invalid review-limit -2', ['progress', '--json', '--dir=' + dir, '--review-limit=-2']],
    ['invalid review-limit 1.5', ['progress', '--json', '--dir=' + dir, '--review-limit=1.5']],
    ['invalid task id space', ['progress', '--json', '--dir=' + dir, '--tasks=bad id']],
    ['invalid task id traversal', ['progress', '--json', '--dir=' + dir, '--tasks=../escape']],
    ['explicit missing task package', ['progress', '--json', '--dir=' + dir, '--tasks=NOPE']],
    ['missing --dir', ['progress', '--json', '--dir=' + join(tempRoot, 'no-such-dir-xyz')]],
    ['--dir is a file', ['progress', '--json', '--dir=' + join(dir, 'plain.txt')]],
    ['missing --plan', ['progress', '--json', '--dir=' + dir, '--plan=' + join(dir, 'no-such-plan.md')]],
    ['non-UTF8 --plan file', ['progress', '--json', '--dir=' + dir, '--plan=' + join(dir, 'docs/engineering/plans/BAD-UTF8.md')]],
    ['--plan dir without README/PLAN', ['progress', '--json', '--dir=' + dir, '--plan=' + join(dir, 'empty-plan-dir')]],
    ['empty --tasks value', ['progress', '--json', '--dir=' + dir, '--tasks=']],
  ];
  for (const [label, args] of cases) expectJsonError(run(args), 'G.' + label);

  const txt = run(['progress', '--bogus']);
  check(txt.status === 2, 'G.text-mode error exit=2', 'status=' + txt.status);
  check(txt.stdout === '', 'G.text-mode error stdout empty');
  check(txt.stderr.startsWith('progress: ') && !/\n\s+at\s/.test(txt.stderr), 'G.text-mode error single no-stack message', truncate(txt.stderr));
  eq(txt.stderr.split('\n').filter((x) => x !== '').length, 1, 'G.text-mode error one stderr line');
}

// ---------------------------------------------------------------------------
// H. determinism, asOf, zero side effects incl .git
// ---------------------------------------------------------------------------
emit('\n--- H. byte-identical replay, asOf git HEAD, zero-write full tree snapshots incl .git ---');
{
  const ng = newProject('pf-aud-nongit-');
  writePackage(ng, 'NG', {});
  writePlan(ng, 'next-phase-20261101', ['NG']);
  writeReceipt(ng, 'NG', 'READY_FOR_REVIEW', { date: '2026-11-01' });
  writeReview(ng, 'NG', '2026-11-02', 'ACCEPTED');
  const a1 = runRaw(['progress', '--dir=' + ng, '--json']);
  const a2 = runRaw(['progress', '--dir=' + ng, '--json']);
  eq(a1.status, 0, 'H.nongit normal exit=0');
  eq(a1.stdout, a2.stdout, 'H.nongit normal repeat stdout byte-identical');
  eq(JSON.parse(a1.stdout).asOf, 'unknown', 'H.nongit asOf=unknown');
  const e1 = runRaw(['progress', '--dir=' + ng, '--bogus', '--json']);
  const e2 = runRaw(['progress', '--dir=' + ng, '--bogus', '--json']);
  eq([e1.status, e2.status], [2, 2], 'H.nongit exit2 normal');
  eq(e1.stdout, e2.stdout, 'H.nongit exit2 repeat stdout byte-identical');
  const un = newProject('pf-aud-unknownrepeat-');
  mkdirSync(join(un, 'docs/engineering/review'), { recursive: true });
  const u1 = runRaw(['progress', '--dir=' + un, '--json']);
  const u2 = runRaw(['progress', '--dir=' + un, '--json']);
  eq(u1.status, 0, 'H.unknown-plan exit=0');
  eq(u1.stdout, u2.stdout, 'H.unknown-plan repeat stdout byte-identical');

  const g = newProject('pf-aud-gitsnap-');
  writePackage(g, 'G1', {});
  writePlan(g, 'next-phase-20261201', ['G1']);
  writeReceipt(g, 'G1', 'READY_FOR_REVIEW', { date: '2026-12-01' });
  writeReview(g, 'G1', '2026-12-02', 'ACCEPTED');
  const head = initGitFixture(g);
  const s0 = snapshotTree(g);
  const g1 = runRaw(['progress', '--dir=' + g, '--json']);
  const g2 = runRaw(['progress', '--dir=' + g, '--json']);
  const s1 = snapshotTree(g);
  eq(g1.status, 0, 'H.git normal exit=0');
  eq(g1.stdout, g2.stdout, 'H.git normal repeat stdout byte-identical');
  eq(JSON.parse(g1.stdout).asOf, head, 'H.git asOf == git HEAD');
  eq(s1, s0, 'H.git normal path leaves full tree (incl .git) SHA-256 snapshot identical');
  eq(git(g, ['status', '--porcelain=v1']), '', 'H.git git status still clean after normal run');
  const beforeErr = snapshotTree(g);
  const ge = runRaw(['progress', '--dir=' + g, '--unknown-x', '--json']);
  const afterErr = snapshotTree(g);
  eq(ge.status, 2, 'H.git exit2 status');
  eq(afterErr, beforeErr, 'H.git exit2 path leaves full tree (incl .git) identical');
  const gu = newProject('pf-aud-gitunknown-');
  writeAt(gu, 'README.md', '# no plan here\n');
  const guHead = initGitFixture(gu);
  const ub = snapshotTree(gu);
  const ur = runRaw(['progress', '--dir=' + gu, '--json']);
  const ua = snapshotTree(gu);
  eq(ur.status, 0, 'H.git unknown-plan exit=0');
  eq(JSON.parse(ur.stdout).asOf, guHead, 'H.git unknown-plan asOf == HEAD');
  eq(ua, ub, 'H.git unknown-plan path leaves full tree (incl .git) identical');
  emit('H.snapshots entries=' + s0.entries + ' digest=' + s0.digest);
}

// ---------------------------------------------------------------------------
// I. Source invariants
// ---------------------------------------------------------------------------
emit('\n--- I. source invariants (static scan of D src/core/progress.ts + src/commands/progress.ts) ---');
{
  const core = readFileSync(join(D_ROOT, 'src/core/progress.ts'), 'utf8');
  const cmd = readFileSync(join(D_ROOT, 'src/commands/progress.ts'), 'utf8');
  const src = core + '\n' + cmd;
  check(!/\bnew\s+Date\b|\bDate\.now\b|\bperformance\.now\b|\.toISOString\s*\(/.test(core), 'I.core no wall-clock (new Date/Date.now/performance.now/toISOString)');
  check(!/\bnew\s+Date\b|\bDate\.now\b|\bperformance\.now\b|\.toISOString\s*\(/.test(cmd), 'I.cmd no wall-clock');
  check(!/\.mtime\b|\.mtimeMs\b|\butimes\b/.test(core), 'I.core no filesystem mtime access');
  check(!/\.mtime\b|\.mtimeMs\b|\butimes\b/.test(cmd), 'I.cmd no filesystem mtime access');
  check(!/node:fs\b|node:child_process\b|node:http\b|node:https\b|node:net\b/.test(core), 'I.core has no fs/child_process/network imports');
  check(!/\b(writeFileSync|writeFile|appendFileSync|appendFile|mkdirSync|mkdir|rmSync|unlinkSync|unlink|rmdirSync|renameSync|rename|copyFileSync|copyFile|truncateSync|openSync|createWriteStream)\b/.test(src), 'I.src has no filesystem write API');
  check(!/\bfetch\s*\(|XMLHttpRequest|WebSocket/.test(src), 'I.src has no network APIs');
  check(!/progress\.json|status\.yaml|progress\.ya?ml|fake\.json/.test(src), 'I.src has no fake progress file names');
  const fsAllowed = ['lstatSync', 'readdirSync', 'readFileSync', 'statSync'];
  for (const name of fsAllowed) check(cmd.includes(name), 'I.cmd uses read-only fs helper ' + name);
  check(/spawnSync\('git', \['--no-optional-locks', 'rev-parse', 'HEAD'\]/.test(cmd), "I.cmd git is read-only '--no-optional-locks rev-parse HEAD'");
  check(/GIT_OPTIONAL_LOCKS: '0'/.test(cmd), 'I.cmd sets GIT_OPTIONAL_LOCKS=0');
  const taskDir = join(D_ROOT, 'docs/engineering/tasks');
  const ids = [];
  for (const name of readdirSync(taskDir)) {
    if (!name.endsWith('.task.json')) continue;
    try { const j = JSON.parse(readFileSync(join(taskDir, name), 'utf8')); if (typeof j.id === 'string' && j.id.length >= 4) ids.push(j.id); } catch { /* ignore */ }
  }
  const leaked = ids.filter((id) => src.includes(id));
  eq(leaked, [], 'I.src contains none of the concrete task IDs in docs/engineering/tasks (' + ids.length + ' ids scanned)');
  check(!/next-phase-2026|PF-CLI-PROGRESS|PF-CLI-AUTO/.test(src), 'I.src contains no concrete plan/task/prefix IDs');
  emit('I.src sha256 core=' + sha256(core) + ' cmd=' + sha256(cmd) + ' bytes=' + core.length + '/' + cmd.length + ' scannedTaskIds=' + ids.length);
  emit('I.mtime_word_matches core=' + truncate(core.match(/\bmtime\b/g) || []) + ' cmd=' + truncate(cmd.match(/\bmtime\b/g) || []));
}

// ---------------------------------------------------------------------------
// J. Real-repo baseline next-phase-20261223
// ---------------------------------------------------------------------------
emit('\n--- J. real D repository baseline: docs/engineering/plans/next-phase-20261223 ---');
{
  const planFile = join(D_ROOT, 'docs/engineering/plans/next-phase-20261223/README.md');
  const planSrc = readFileSync(planFile, 'utf8');
  const expected = [...new Set([...planSrc.matchAll(/docs\/engineering\/tasks\/([A-Za-z0-9_-]+)\.task\.json/g)].map((m) => m[1]))];
  eq(expected.length, 6, 'J.plan README has 6 explicit task-package refs');
  const r = runOk(['progress', '--plan=docs/engineering/plans/next-phase-20261223', '--json'], 'J.real-baseline');
  eq([r.plan.state, r.plan.source], ['known', 'plan-file'], 'J plan known plan-file');
  eq(r.plan.taskIds, expected, 'J plan taskIds exactly the 6 refs');
  eq([r.summary.plannedCount, r.summary.completedCount, r.summary.completionRate.state, r.summary.completionRate.value, r.summary.completionRate.percent], [6, 6, 'known', 1, 100], 'J summary 6/6 completed 100%');
  eq(r.summary.inReviewCount + r.summary.inProgressCount + r.summary.readyCount + r.summary.pendingCount + r.summary.changesRequestedCount + r.summary.blockedCount + r.summary.unknownCount, 0, 'J no non-completed states');
  eq(r.waves.map((w) => [w.wave, w.taskIds.length, w.parallel, w.completedCount, w.totalCount]), [[1, 4, true, 4, 4], [2, 1, false, 1, 1], [3, 1, false, 1, 1]], 'J waves 4/1/1 all completed');
  const aud = byId(r, 'PF-CLI-AUTO-BATCH-AUD');
  eq([aud.status, aud.role, aud.completionBasis, aud.reviewStatus, aud.receiptStatus, aud.auditConclusion], ['completed', 'auditor', 'direct_review', 'ACCEPTED_WITH_LIMITATION', 'AUDITED', 'ACCEPTED_WITH_LIMITATION'], 'J AUD completed direct_review with ACCEPTED_WITH_LIMITATION');
  for (const id of expected.slice(0, 5)) {
    const t = byId(r, id);
    eq([t.status, t.completionBasis, t.coveredBy, t.reviewStatus], ['completed', 'covering_audit_adopted', 'PF-CLI-AUTO-BATCH-AUD', null], 'J ' + id + ' completed via covering batch audit');
  }
  eq(r.asOf, D_OID, 'J asOf == D OID');
  const reviewFile = join(D_ROOT, 'docs/engineering/review/审查-PF-CLI-AUTO-BATCH-AUD-2026-12-24.md');
  const reviewSrc = readFileSync(reviewFile, 'utf8');
  check(/^status:\s*ACCEPTED_WITH_LIMITATION\s*$/m.test(reviewSrc), 'J lead review file status ACCEPTED_WITH_LIMITATION');
  eq(aud.reviewPath, 'docs/engineering/review/审查-PF-CLI-AUTO-BATCH-AUD-2026-12-24.md', 'J AUD reviewPath points to the batch audit lead review');
  eq(r.diagnostics, [], 'J real baseline has no diagnostics');
}

emit('\n=== SUMMARY ===');
emit('total=' + total + ' passed=' + (total - failed) + ' failed=' + failed);
if (failed > 0) { emit('FAILURES:'); for (const f of failures) emit('  - ' + f); }
rmSync(tempRoot, { recursive: true, force: true });
process.exitCode = failed === 0 ? 0 : 1;
