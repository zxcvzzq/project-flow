import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PLANNER_INTAKE_SCHEMA_VERSION,
  PlannerIntakeError,
  parsePlannerIntakeSnapshot,
  projectPlannerIntake,
} from '../src/core/planner-intake.ts';
import type { PlannerIntakeReason, PlannerIntakeReport } from '../src/core/planner-intake.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const H1 = 'a'.repeat(64);
const H2 = 'b'.repeat(64);
const H3 = 'c'.repeat(64);

type JsonObject = Record<string, any>;

function base(): JsonObject {
  return {
    schemaVersion: 1,
    requirements: [{ id: 'R1', text: 'Prepare planner intake projection', sourceRef: 'request:demo-1' }],
    approval: { reference: 'caller-reference:owner-message-42', approvedPlanSha256: H1 },
    plan: { id: 'plan-main', sha256: H1 },
    batch: [{ id: 'B1', requirementId: 'R1', planSha256: H1 }],
    forks: [],
  };
}

function project(value: unknown): PlannerIntakeReport {
  return projectPlannerIntake(parsePlannerIntakeSnapshot(value));
}

function codes(report: PlannerIntakeReport): string[] {
  return report.reasons.map((reason: PlannerIntakeReason) => reason.code);
}

function tempDir(t: { after: (fn: () => void) => void }): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-planner-intake-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeSnapshot(dir: string, value: unknown, name = 'snapshot.json'): string {
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
  return path;
}

function runIntake(dir: string, snapshot: string | null, extra: string[] = [], json = true) {
  const args = ['planner', 'intake'];
  if (snapshot !== null) args.push('--snapshot=' + snapshot);
  if (json) args.push('--json');
  args.push(...extra);
  return spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8', timeout: 30000 });
}

function assertInputError(result: ReturnType<typeof spawnSync>, code?: string): JsonObject {
  assert.equal(result.status, 2, String(result.stderr) + String(result.stdout));
  assert.equal(String(result.stderr), '');
  const out = String(result.stdout);
  assert.equal(out.trim().split('\n').length, 1, out);
  const parsed = JSON.parse(out);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.ok, false);
  assert.equal(typeof parsed.error?.code, 'string');
  assert.ok(String(parsed.error.message).length > 0);
  if (code !== undefined) assert.equal(parsed.error.code, code);
  assert.ok(!/\n\s+at\s/.test(out + String(result.stderr)), 'must not print a stack trace');
  return parsed;
}

test('ready projection: consistent snapshot is READY with advisory-only honesty flags', () => {
  const report = project(base());
  assert.equal(PLANNER_INTAKE_SCHEMA_VERSION, 1);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.state, 'ready');
  assert.deepEqual(report.reasons, []);
  assert.equal(report.authority, 'advisory-reference-only');
  assert.equal(report.ownerConfirmationVerified, false);
  assert.equal(report.budgetAuthorized, false);
  assert.equal(report.mainPlanPreserved, true);
  assert.equal(report.approvalReference, 'caller-reference:owner-message-42');
  assert.equal(report.approvalReferenceSource, 'caller-snapshot');
  assert.equal(report.plan.id, 'plan-main');
  assert.equal(report.plan.sha256, H1);
  assert.equal(report.batchChecks.length, 1);
  assert.equal(report.batchChecks[0].ok, true);
  assert.deepEqual(report.batchChecks[0].reasons, []);
  assert.equal(report.batchChecks[0].requirementId, 'R1');
  assert.deepEqual(report.forkChecks, []);
});

test('empty requirements is a blocked semantic state with requirements-empty', () => {
  const s = base();
  s.requirements = [];
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.ok(codes(report).includes('requirements-empty'));
  assert.equal(report.mainPlanPreserved, true);
});

test('empty approval.reference is blocked and does not leak into batch decisions', () => {
  const s = base();
  s.approval.reference = '   ';
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.deepEqual(codes(report), ['approval-reference-missing']);
  assert.equal(report.reasons[0].subject, 'approval');
  assert.equal(report.batchChecks[0].ok, true);
  assert.equal(report.ownerConfirmationVerified, false);
  assert.equal(report.budgetAuthorized, false);
});

test('approval digest mismatch blocks only the approval decision (approval-plan-mismatch)', () => {
  const s = base();
  s.approval.approvedPlanSha256 = H2;
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.deepEqual(codes(report), ['approval-plan-mismatch']);
  assert.equal(report.reasons[0].subject, 'approval');
  assert.equal(report.batchChecks[0].ok, true);
  assert.equal(report.ownerConfirmationVerified, false);
});

test('empty batch blocks with batch-empty', () => {
  const s = base();
  s.batch = [];
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.ok(codes(report).includes('batch-empty'));
  assert.deepEqual(report.batchChecks, []);
});

test('batch with unknown requirement is blocked with a located reason', () => {
  const s = base();
  s.batch = [{ id: 'B1', requirementId: 'R-UNKNOWN', planSha256: H1 }];
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.deepEqual(codes(report), ['batch-unknown-requirement']);
  assert.equal(report.reasons[0].subject, 'batch:B1');
  assert.equal(report.batchChecks[0].ok, false);
  assert.deepEqual(report.batchChecks[0].reasons.map(r => r.code), ['batch-unknown-requirement']);
});

test('batch plan digest mismatch blocks only that batch (batch-plan-mismatch)', () => {
  const s = base();
  s.batch[0].planSha256 = H2;
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.deepEqual(codes(report), ['batch-plan-mismatch']);
  assert.equal(report.reasons[0].subject, 'batch:B1');
  assert.equal(report.batchChecks[0].ok, false);
  assert.deepEqual(report.batchChecks[0].reasons.map(r => r.code), ['batch-plan-mismatch']);
});

test('duplicate batch id blocks with duplicate-batch-id in reasons and batchChecks', () => {
  const s = base();
  s.batch.push({ id: 'B1', requirementId: 'R1', planSha256: H1 });
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.ok(codes(report).includes('duplicate-batch-id'));
  assert.equal(report.batchChecks.length, 2);
  assert.ok(report.batchChecks.every(check => !check.ok));
  assert.ok(report.batchChecks.every(check => check.reasons.some(r => r.code === 'duplicate-batch-id')));
  assert.equal(report.batchChecks[0].id, 'B1');
});

test('forks may be empty and a fork keeping the main plan digest is accepted', () => {
  const empty = project(base());
  assert.equal(empty.state, 'ready');
  assert.deepEqual(empty.forkChecks, []);
  const s = base();
  s.forks = [{ id: 'F1', parentPlanSha256: H1, sha256: H3 }];
  const report = project(s);
  assert.equal(report.state, 'ready');
  assert.equal(report.forkChecks.length, 1);
  assert.equal(report.forkChecks[0].ok, true);
  assert.equal(report.forkChecks[0].id, 'F1');
  assert.equal(report.forkChecks[0].parentPlanSha256, H1);
  assert.equal(report.forkChecks[0].sha256, H3);
  assert.equal(report.mainPlanPreserved, true);
});

test('fork whose parent digest differs from the main plan blocks (fork-parent-mismatch)', () => {
  const s = base();
  s.forks = [{ id: 'F1', parentPlanSha256: H2, sha256: H3 }];
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.deepEqual(codes(report), ['fork-parent-mismatch']);
  assert.equal(report.reasons[0].subject, 'fork:F1');
  assert.equal(report.forkChecks[0].ok, false);
  assert.deepEqual(report.forkChecks[0].reasons.map(r => r.code), ['fork-parent-mismatch']);
  assert.equal(report.batchChecks[0].ok, true);
});

test('duplicate fork id blocks with duplicate-fork-id in reasons and forkChecks', () => {
  const s = base();
  s.forks = [
    { id: 'F1', parentPlanSha256: H1, sha256: H2 },
    { id: 'F1', parentPlanSha256: H1, sha256: H3 },
  ];
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.ok(codes(report).includes('duplicate-fork-id'));
  assert.equal(report.forkChecks.length, 2);
  assert.ok(report.forkChecks.every(check => !check.ok));
  assert.ok(report.forkChecks.every(check => check.reasons.some(r => r.code === 'duplicate-fork-id')));
});

test('invalid fork sha256 is a schema input error (exit 2), not blocked', (t) => {
  const dir = tempDir(t);
  const s = base();
  s.forks = [{ id: 'F1', parentPlanSha256: H1, sha256: 'not-a-sha' }];
  assert.throws(() => parsePlannerIntakeSnapshot(s), (error: unknown) =>
    error instanceof PlannerIntakeError && error.code === 'invalid_snapshot');
  const path = writeSnapshot(dir, s);
  assertInputError(runIntake(dir, path), 'invalid_snapshot');
});

test('duplicate requirement id blocks with duplicate-requirement-id', () => {
  const s = base();
  s.requirements.push({ id: 'R1', text: 'second copy', sourceRef: 'request:demo-2' });
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.ok(codes(report).includes('duplicate-requirement-id'));
  assert.equal(report.reasons[0].subject, 'requirement:R1');
});

test('semantic empties in requirement fields block with located reasons', () => {
  const s = base();
  s.requirements = [
    { id: '', text: 'x', sourceRef: 'request:1' },
    { id: 'R2', text: '   ', sourceRef: 'request:2' },
    { id: 'R3', text: 'x', sourceRef: '' },
  ];
  s.batch = [{ id: 'B1', requirementId: 'R2', planSha256: H1 }];
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.ok(codes(report).includes('requirement-id-empty'));
  assert.ok(codes(report).includes('requirement-text-empty'));
  assert.ok(codes(report).includes('requirement-source-ref-empty'));
  assert.equal(report.batchChecks[0].ok, true);
});

test('plan.id empty blocks with plan-id-empty', () => {
  const s = base();
  s.plan.id = '';
  const report = project(s);
  assert.equal(report.state, 'blocked');
  assert.ok(codes(report).includes('plan-id-empty'));
});

test('decisions are independent: changing one digest only flips its own check', () => {
  const full = base();
  full.batch = [
    { id: 'B1', requirementId: 'R1', planSha256: H1 },
    { id: 'B2', requirementId: 'R1', planSha256: H1 },
  ];
  full.forks = [{ id: 'F1', parentPlanSha256: H1, sha256: H3 }];
  assert.equal(project(full).state, 'ready');

  const approvalChanged = JSON.parse(JSON.stringify(full));
  approvalChanged.approval.approvedPlanSha256 = H2;
  const approvalReport = project(approvalChanged);
  assert.deepEqual(codes(approvalReport), ['approval-plan-mismatch']);
  assert.deepEqual(approvalReport.batchChecks.map(c => c.ok), [true, true]);
  assert.equal(approvalReport.forkChecks[0].ok, true);

  const batchChanged = JSON.parse(JSON.stringify(full));
  batchChanged.batch[1].planSha256 = H2;
  const batchReport = project(batchChanged);
  assert.deepEqual(codes(batchReport), ['batch-plan-mismatch']);
  assert.equal(batchReport.reasons[0].subject, 'batch:B2');
  assert.deepEqual(batchReport.batchChecks.map(c => c.ok), [true, false]);
  assert.equal(batchReport.forkChecks[0].ok, true);

  const forkChanged = JSON.parse(JSON.stringify(full));
  forkChanged.forks[0].parentPlanSha256 = H2;
  const forkReport = project(forkChanged);
  assert.deepEqual(codes(forkReport), ['fork-parent-mismatch']);
  assert.deepEqual(forkReport.batchChecks.map(c => c.ok), [true, true]);
  assert.equal(forkReport.forkChecks[0].ok, false);

  const forkShaChanged = JSON.parse(JSON.stringify(full));
  forkShaChanged.forks[0].sha256 = H2;
  assert.equal(project(forkShaChanged).state, 'ready');
});

test('repeated CLI invocations return identical bytes for --json and human output', (t) => {
  const dir = tempDir(t);
  const path = writeSnapshot(dir, base());
  const first = runIntake(dir, path);
  const second = runIntake(dir, path);
  assert.equal(first.status, 0, String(first.stderr) + String(first.stdout));
  assert.equal(second.status, 0);
  assert.equal(first.stdout, second.stdout);
  assert.equal(JSON.parse(String(first.stdout)).state, 'ready');
  assert.equal(String(first.stderr), '');
  const humanA = runIntake(dir, path, [], false);
  const humanB = runIntake(dir, path, [], false);
  assert.equal(humanA.status, 0);
  assert.equal(humanA.stdout, humanB.stdout);
  assert.ok(String(humanA.stdout).includes('state=ready'));
});

test('snapshot file bytes and directory entries are unchanged (no writes, locks or temp files)', (t) => {
  const dir = tempDir(t);
  const path = writeSnapshot(dir, base());
  const beforeBytes = readFileSync(path);
  const beforeEntries = readdirSync(dir).sort();
  const result = runIntake(dir, path);
  assert.equal(result.status, 0, String(result.stderr) + String(result.stdout));
  assert.deepEqual(readFileSync(path), beforeBytes);
  assert.deepEqual(readdirSync(dir).sort(), beforeEntries);
  assert.deepEqual(beforeEntries, ['snapshot.json']);

  const blocked = base();
  blocked.approval.approvedPlanSha256 = H2;
  writeFileSync(path, JSON.stringify(blocked));
  const blockedBefore = readFileSync(path);
  const entriesBefore = readdirSync(dir).sort();
  const blockedResult = runIntake(dir, path);
  assert.equal(blockedResult.status, 0);
  assert.equal(JSON.parse(String(blockedResult.stdout)).state, 'blocked');
  assert.deepEqual(readFileSync(path), blockedBefore);
  assert.deepEqual(readdirSync(dir).sort(), entriesBefore);
});

test('missing snapshot file exits 2 with a JSON error envelope and no stack', (t) => {
  const dir = tempDir(t);
  assertInputError(runIntake(dir, join(dir, 'absent.json')), 'snapshot_unreadable');
});

test('bad JSON exits 2 with invalid_snapshot and no stack', (t) => {
  const dir = tempDir(t);
  const path = join(dir, 'broken.json');
  writeFileSync(path, '{ not json');
  const parsed = assertInputError(runIntake(dir, path), 'invalid_snapshot');
  assert.ok(!String(parsed.error.message).includes(' at '));
});

test('wrong top level, schemaVersion and field types are schema errors (exit 2)', (t) => {
  const dir = tempDir(t);
  const badTop: unknown[] = [[], null, 'text', 42];
  for (const value of badTop) {
    assert.throws(() => parsePlannerIntakeSnapshot(value),
      (error: unknown) => error instanceof PlannerIntakeError && error.code === 'invalid_snapshot');
  }
  const wrongVersion = base();
  wrongVersion.schemaVersion = 2;
  assertInputError(runIntake(dir, writeSnapshot(dir, wrongVersion, 'version.json')), 'invalid_snapshot');
  const wrongType = base();
  wrongType.requirements = 'none';
  assertInputError(runIntake(dir, writeSnapshot(dir, wrongType, 'type.json')), 'invalid_snapshot');
  const hash = base();
  hash.plan.sha256 = H1.toUpperCase();
  assertInputError(runIntake(dir, writeSnapshot(dir, hash, 'hash.json')), 'invalid_snapshot');
});

test('missing fields are schema errors (exit 2), while only a present empty reference is blocked', (t) => {
  const dir = tempDir(t);
  const noReference = base();
  delete noReference.approval.reference;
  assertInputError(runIntake(dir, writeSnapshot(dir, noReference, 'no-reference.json')), 'invalid_snapshot');
  const noPlanHash = base();
  delete noPlanHash.plan.sha256;
  assertInputError(runIntake(dir, writeSnapshot(dir, noPlanHash, 'no-plan-hash.json')), 'invalid_snapshot');
  const badHex = base();
  badHex.approval.approvedPlanSha256 = 'zz';
  assertInputError(runIntake(dir, writeSnapshot(dir, badHex, 'bad-hex.json')), 'invalid_snapshot');
  const emptyReference = base();
  emptyReference.approval.reference = '';
  const result = runIntake(dir, writeSnapshot(dir, emptyReference, 'empty-reference.json'));
  assert.equal(result.status, 0, String(result.stderr) + String(result.stdout));
  const parsed = JSON.parse(String(result.stdout));
  assert.equal(parsed.state, 'blocked');
  assert.deepEqual(parsed.reasons.map((r: JsonObject) => r.code), ['approval-reference-missing']);
});

test('CLI argument errors exit 2 without a stack trace', (t) => {
  const dir = tempDir(t);
  assertInputError(runIntake(dir, null), 'invalid_arguments');
  const path = writeSnapshot(dir, base());
  assertInputError(runIntake(dir, path, ['--bogus=1']), 'invalid_arguments');
  assertInputError(runIntake(dir, path, ['positional']), 'invalid_arguments');
  assertInputError(runIntake(dir, path, ['--snapshot=' + path]), 'invalid_arguments');
  const human = spawnSync(process.execPath, [CLI, 'planner', 'intake'], { cwd: dir, encoding: 'utf8' });
  assert.equal(human.status, 2);
  assert.equal(String(human.stdout), '');
  assert.ok(String(human.stderr).includes('Usage: flow planner intake --snapshot=<file> [--json]'));
  assert.ok(!/\n\s+at\s/.test(String(human.stderr)));
});

test('help and usage document the schemaVersion=1 contract and honesty fields', (t) => {
  const dir = tempDir(t);
  const intakeHelp = spawnSync(process.execPath, [CLI, 'planner', 'intake', '--help'], { cwd: dir, encoding: 'utf8' });
  assert.equal(intakeHelp.status, 0, String(intakeHelp.stderr));
  const usage = String(intakeHelp.stdout);
  for (const needle of [
    'Usage: flow planner intake --snapshot=<file> [--json]',
    'schemaVersion=1',
    'requirements', 'approval', 'approvedPlanSha256', 'plan', 'sha256', 'batch', 'requirementId', 'forks',
    'parentPlanSha256',
    'authority=advisory-reference-only',
    'ownerConfirmationVerified=false',
    'budgetAuthorized=false',
    'mainPlanPreserved=true',
    'exit 2', 'exit 0',
  ]) assert.ok(usage.includes(needle), 'usage missing: ' + needle);
  const plannerHelp = spawnSync(process.execPath, [CLI, 'planner', '--help'], { cwd: dir, encoding: 'utf8' });
  assert.equal(plannerHelp.status, 0);
  assert.equal(String(plannerHelp.stdout), usage);
  const mainHelp = spawnSync(process.execPath, [CLI, 'help'], { cwd: dir, encoding: 'utf8' });
  assert.equal(mainHelp.status, 0);
  assert.ok(String(mainHelp.stdout).includes('flow planner intake --snapshot=<file> [--json]'));
  assert.ok(String(mainHelp.stdout).includes('advisory-reference-only'));
  const noArgs = spawnSync(process.execPath, [CLI, 'planner'], { cwd: dir, encoding: 'utf8' });
  assert.equal(noArgs.status, 2);
  assert.ok(String(noArgs.stderr).includes('flow planner intake'));
});

test('human output shows state and reasons and never hides a blocked projection', (t) => {
  const dir = tempDir(t);
  const s = base();
  s.approval.approvedPlanSha256 = H2;
  s.batch = [];
  s.forks = [{ id: 'F1', parentPlanSha256: H2, sha256: H3 }];
  const path = writeSnapshot(dir, s);
  const human = runIntake(dir, path, [], false);
  assert.equal(human.status, 0, String(human.stderr) + String(human.stdout));
  const out = String(human.stdout);
  assert.ok(out.includes('state=blocked'));
  assert.ok(out.includes('approval-plan-mismatch'));
  assert.ok(out.includes('batch-empty'));
  assert.ok(out.includes('fork-parent-mismatch'));
  assert.ok(out.includes('authority=advisory-reference-only'));
  assert.ok(out.includes('ownerConfirmationVerified=false'));
  assert.ok(out.includes('budgetAuthorized=false'));
  assert.ok(out.includes('mainPlanPreserved=true'));
  assert.ok(!out.includes('state=ready'));
  assert.ok(!/independent (review|audit)/.test(out));
  assert.ok(!out.toLowerCase().includes('owner confirmed'));
  const json = runIntake(dir, path);
  assert.equal(json.status, 0);
  const parsed = JSON.parse(String(json.stdout));
  assert.equal(parsed.state, 'blocked');
  assert.deepEqual(parsed.reasons.map((r: JsonObject) => r.code),
    ['approval-plan-mismatch', 'batch-empty', 'fork-parent-mismatch']);
  assert.equal(parsed.ownerConfirmationVerified, false);
  assert.equal(parsed.budgetAuthorized, false);
  assert.equal(parsed.mainPlanPreserved, true);
  assert.equal(parsed.authority, 'advisory-reference-only');
  assert.equal(parsed.forkChecks.length, 1);
  assert.equal(parsed.forkChecks[0].ok, false);
});

test('directory snapshot path and unreadable input exit 2 with snapshot_unreadable', (t) => {
  const dir = tempDir(t);
  assertInputError(runIntake(dir, dir), 'snapshot_unreadable');
});

test('every blocked reason is locatable and check items stay in input order', () => {
  const s = base();
  s.batch = [
    { id: 'B2', requirementId: 'R1', planSha256: H1 },
    { id: 'B1', requirementId: 'R1', planSha256: H2 },
  ];
  s.forks = [
    { id: 'F2', parentPlanSha256: H1, sha256: H2 },
    { id: 'F1', parentPlanSha256: H2, sha256: H2 },
  ];
  const report = project(s);
  assert.deepEqual(report.batchChecks.map(check => check.id), ['B2', 'B1']);
  assert.deepEqual(report.forkChecks.map(check => check.id), ['F2', 'F1']);
  assert.deepEqual(report.batchChecks.map(check => check.ok), [true, false]);
  assert.deepEqual(report.forkChecks.map(check => check.ok), [true, false]);
  assert.ok(report.reasons.every(reason => typeof reason.detail === 'string' && reason.detail.length > 0));
  assert.ok(report.reasons.every(reason => typeof reason.subject === 'string' && reason.subject.length > 0));
});

test('output flags cannot be flipped by caller-supplied extra fields', () => {
  const s = base();
  Object.assign(s, { ownerConfirmationVerified: true, budgetAuthorized: true, mainPlanPreserved: false });
  Object.assign(s.approval, { verified: true, ownerConfirmed: true });
  const report = project(s);
  assert.equal(report.ownerConfirmationVerified, false);
  assert.equal(report.budgetAuthorized, false);
  assert.equal(report.mainPlanPreserved, true);
  assert.equal(report.authority, 'advisory-reference-only');
  assert.equal(Object.prototype.hasOwnProperty.call(report, 'ownerConfirmed'), false);
});
