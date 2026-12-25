/**
 * Offline tests for the read-only progress projection (flow progress).
 * Uses only node:test / node:assert, temporary directories and an optional temporary git repo.
 * No network, no real model, no new dependency.
 */

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProgressReport, PROGRESS_USAGE } from '../src/commands/progress.ts';
import { extractTaskRefsFromPlanText, formatDisplayTitle, planDirDate } from '../src/core/progress.ts';
import { activeRunsLedgerPath } from '../src/core/active-runs.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';

interface CliResult {
  status: number;
  stdout: string;
  stderr: string;
  json: any;
}

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const CLI_PATH = join(ROOT, 'src', 'cli.ts');
const tempDirs: string[] = [];
const GIT_ARGS = ['-c', 'user.email=progress-test@example.invalid', '-c', 'user.name=progress-test', '-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0'];

after(() => {
  for (const dir of tempDirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* best-effort temp cleanup */
    }
  }
});

function newProject(prefix = 'pf-progress-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function sha256(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

function writeFileAt(root: string, rel: string, content: string | Uint8Array): void {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

function runCli(args: string[], cwd: string = ROOT, env?: NodeJS.ProcessEnv): CliResult {
  const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    env: env === undefined ? process.env : { ...process.env, ...env },
    maxBuffer: 32 * 1024 * 1024,
    timeout: 120000,
  });
  let json: any = null;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    json = null;
  }
  return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr, json };
}

function writePackage(
  dir: string,
  id: string,
  options: { role?: string; dependsOn?: string[]; title?: string } = {},
): void {
  const pkg = {
    id,
    title: options.title ?? 'Task ' + id,
    role: options.role ?? 'builder',
    depends_on_steps: options.dependsOn ?? [],
  };
  writeFileAt(dir, 'docs/engineering/tasks/' + id + '.task.json', JSON.stringify(pkg, null, 2) + '\n');
}

function writePlanAt(dir: string, planDir: string, ids: string[], file = 'README.md'): void {
  const lines = ['# Plan ' + planDir, '', '| ID | Package |', '| --- | --- |'];
  for (const id of ids) lines.push('| ' + id + ' | docs/engineering/tasks/' + id + '.task.json |');
  writeFileAt(dir, 'docs/engineering/plans/' + planDir + '/' + file, lines.join('\n') + '\n');
}

function writeReceipt(
  dir: string,
  id: string,
  status: string,
  options: { date?: string; conclusion?: string } = {},
): void {
  const lines = [
    '---',
    'title: 交付回执 · ' + id,
    'doc_type: delivery_receipt',
    'status: ' + status,
    'owner: builder-test',
    'last_verified: ' + (options.date ?? '2026-01-02'),
    'verified_against: ' + '0'.repeat(40),
    '---',
    '',
    '# Delivery ' + id,
    '',
  ];
  if (options.conclusion !== undefined) {
    lines.push('## Review conclusion', '', options.conclusion, '');
  }
  writeFileAt(dir, 'docs/engineering/tasks/交付-' + id + '.md', lines.join('\n'));
}

function reviewText(status: string, date: string | null, body = ''): string {
  const lines = [
    '---',
    'title: Review ' + status,
    'doc_type: review',
    'status: ' + status,
    'owner: lead',
  ];
  if (date !== null) lines.push('last_verified: ' + date);
  lines.push('verified_against: ' + '0'.repeat(40), '---', '', '# Review', '', body, '');
  return lines.join('\n');
}

function writeReview(dir: string, subjectId: string, date: string | null, status: string): void {
  const fileName = date === null ? '审查-' + subjectId + '.md' : '审查-' + subjectId + '-' + date + '.md';
  writeFileAt(dir, 'docs/engineering/review/' + fileName, reviewText(status, date));
}

function writeReviewFile(dir: string, fileName: string, status: string, date: string | null): void {
  writeFileAt(dir, 'docs/engineering/review/' + fileName, reviewText(status, date));
}

function snapshotTree(root: string): string {
  const rows: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      const stat = lstatSync(abs);
      const rel = relative(root, abs).split(sep).join('/');
      if (stat.isSymbolicLink()) rows.push('L ' + rel + ' -> ' + readlinkSync(abs));
      else if (stat.isDirectory()) {
        rows.push('D ' + rel);
        walk(abs);
      } else if (stat.isFile()) rows.push('F ' + rel + ' ' + sha256(readFileSync(abs)));
      else rows.push('O ' + rel);
    }
  };
  walk(root);
  return sha256(rows.join('\n'));
}

function git(dir: string, args: string[]): string {
  const result = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, 'git ' + args.join(' ') + ': ' + result.stderr);
  return result.stdout.trim();
}

function initGitRepo(dir: string): void {
  git(dir, ['init', '-q']);
  git(dir, ['config', 'maintenance.auto', 'false']);
  git(dir, ['config', 'maintenance.autoDetach', 'false']);
  git(dir, ['config', 'gc.auto', '0']);
}

function expectJsonError(result: CliResult, code?: string): void {
  assert.equal(result.status, 2, 'expected exit 2, got ' + result.status + ': ' + result.stdout);
  assert.equal(result.stderr, '', '--json errors must keep stderr empty');
  assert.ok(result.json !== null, 'stdout must be one JSON envelope: ' + result.stdout.slice(0, 200));
  assert.equal(result.json.schemaVersion, 1);
  assert.equal(result.json.ok, false);
  assert.equal(result.json.command, 'progress');
  assert.equal(result.json.boundary, 'read-only-progress-projection');
  assert.equal(typeof result.json.error.code, 'string');
  assert.ok(result.json.error.code.length > 0);
  assert.equal(typeof result.json.error.message, 'string');
  assert.ok(result.json.error.message.length > 0);
  if (code !== undefined) assert.equal(result.json.error.code, code);
  const lines = result.stdout.split('\n');
  assert.equal(lines.length, 2, 'JSON envelope must be exactly one line');
  assert.equal(lines[1], '');
  assert.ok(!result.stdout.includes('\n    at '), 'no stack trace may leak');
}

function byId(report: any, id: string): any {
  const found = report.tasks.find((task: any) => task.id === id);
  assert.ok(found !== undefined, 'missing task projection: ' + id);
  return found;
}

function idsOf(tasks: any[]): string[] {
  return tasks.map((task: any) => task.id);
}

// ---------------------------------------------------------------------------
// C1 · help and CLI contract
// ---------------------------------------------------------------------------

test('C1: --help, -h and flow help progress print the frozen usage and exit 0', () => {
  for (const args of [
    ['progress', '--help'],
    ['progress', '-h'],
    ['help', 'progress'],
    ['--help', 'progress'],
  ]) {
    const result = runCli(args);
    assert.equal(result.status, 0, args.join(' ') + ': ' + result.stderr);
    assert.equal(result.stderr, '');
    assert.ok(result.stdout.includes('Usage: flow progress'));
    assert.ok(result.stdout.includes('boundary: "read-only-progress-projection"'));
    assert.ok(result.stdout.includes('--review-scope=all|plan'));
    assert.equal(result.stdout.trimEnd(), PROGRESS_USAGE);
  }
  const help = runCli(['help']);
  assert.equal(help.status, 0);
  assert.ok(help.stdout.includes('flow progress [--dir=<dir>]'));
  assert.ok(help.stdout.includes('progress  Read-only offline progress projection'));
});

test('C2 pure: extractTaskRefsFromPlanText skips fenced blocks, dedupes and keeps first order', () => {
  const fence = String.fromCharCode(96).repeat(3);
  const text = [
    '# Plan',
    'Background mentions HISTORICAL-9 in prose only.',
    '| A | docs/engineering/tasks/ORDER-1.task.json |',
    fence,
    'docs/engineering/tasks/FENCED-1.task.json',
    fence,
    '| B | docs/engineering/tasks/ORDER-2.task.json |',
    '| A again | docs/engineering/tasks/ORDER-1.task.json |',
    '~~~',
    'docs/engineering/tasks/FENCED-2.task.json',
    '~~~',
    'docs/engineering/tasks/ORDER-2.task.json',
  ].join('\n');
  assert.deepEqual(extractTaskRefsFromPlanText(text), ['ORDER-1', 'ORDER-2']);
  assert.deepEqual(extractTaskRefsFromPlanText('no explicit references here'), []);
});

test('C2 pure: planDirDate accepts only one valid calendar date', () => {
  assert.equal(planDirDate('next-phase-20261224'), '2026-12-24');
  assert.equal(planDirDate('release-2026-12-24'), '2026-12-24');
  assert.equal(planDirDate('next-phase'), null);
  assert.equal(planDirDate('invalid-20261340'), null);
  assert.equal(planDirDate('two-20260101-20260202'), null);
  assert.equal(planDirDate('next-phase-20260229'), null);
  assert.equal(planDirDate('leap-20240229'), '2024-02-29');
});

// ---------------------------------------------------------------------------
// C2 · plan sources and discovery
// ---------------------------------------------------------------------------

test('C2: explicit --tasks keeps input order, dedupes and reports tasks-arg as the plan source', () => {
  const dir = newProject();
  writePackage(dir, 'T-2');
  writePackage(dir, 'T-1');
  const result = runCli(['progress', '--dir=' + dir, '--tasks=T-2,T-1,T-2', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.json.plan.state, 'known');
  assert.equal(result.json.plan.source, 'tasks-arg');
  assert.deepEqual(result.json.plan.taskIds, ['T-2', 'T-1']);
  assert.deepEqual(idsOf(result.json.tasks), ['T-2', 'T-1']);
  assert.equal(result.json.summary.plannedCount, 2);
  assert.equal(result.json.summary.completedCount, 0);
  assert.equal(result.json.summary.readyCount, 2);
  assert.equal(result.json.summary.completionRate.state, 'known');
  assert.equal(result.json.summary.completionRate.value, 0);
  assert.equal(result.json.summary.completionRate.percent, 0);
  assert.equal(result.json.nextParallel, true);
  assert.equal(result.json.summary.nextParallel, true);
  assert.equal(result.json.asOf, 'unknown');
});

test('C2: explicit --plan file ignores fenced references and prose-only historical IDs', () => {
  const dir = newProject();
  writePackage(dir, 'REAL-1');
  writePackage(dir, 'HIST-9');
  writePackage(dir, 'FENCED-1');
  const fence = String.fromCharCode(96).repeat(3);
  const body = [
    '# Explicit plan',
    'Earlier history mentioned HIST-9 and FENCED-1 without paths.',
    '| REAL | docs/engineering/tasks/REAL-1.task.json |',
    fence,
    'docs/engineering/tasks/FENCED-1.task.json',
    fence,
  ].join('\n') + '\n';
  writeFileAt(dir, 'plans/explicit.md', body);
  const result = runCli(['progress', '--dir=' + dir, '--plan=' + join(dir, 'plans/explicit.md'), '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'known');
  assert.equal(result.json.plan.source, 'plan-file');
  assert.deepEqual(result.json.plan.taskIds, ['REAL-1']);
  assert.equal(result.json.plan.planPath, 'plans/explicit.md');
  assert.equal(byId(result.json, 'REAL-1').status, 'ready');
});

test('C2: explicit --plan directory prefers README.md and zero references yields plan unknown', () => {
  const dir = newProject();
  writePackage(dir, 'README-1');
  writePackage(dir, 'PLAN-1');
  writePlanAt(dir, 'next-phase-20260105', ['README-1'], 'README.md');
  writePlanAt(dir, 'next-phase-20260105', ['PLAN-1'], 'PLAN.md');
  let result = runCli(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/next-phase-20260105', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'known');
  assert.deepEqual(result.json.plan.taskIds, ['README-1']);
  assert.equal(result.json.plan.planPath, 'docs/engineering/plans/next-phase-20260105/README.md');

  writeFileAt(dir, 'plans/empty-plan.md', '# Empty plan\n\nOnly prose, no explicit task package references.\n');
  result = runCli(['progress', '--dir=' + dir, '--plan=' + join(dir, 'plans/empty-plan.md'), '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'unknown');
  assert.equal(result.json.plan.reason, 'no_task_package_refs_in_plan');
  assert.deepEqual(result.json.plan.taskIds, []);
  assert.equal(result.json.summary.plannedCount, null);
  assert.equal(result.json.summary.completedCount, null);
  assert.equal(result.json.summary.completionRate.state, 'unknown');
  assert.equal(result.json.summary.completionRate.value, null);
});

test('C2: zero-argument discovery selects the unique newest dated plan', () => {
  const dir = newProject();
  for (const id of ['OLD-1', 'NEW-1']) writePackage(dir, id);
  writePlanAt(dir, 'next-phase-20260101', ['OLD-1']);
  writePlanAt(dir, 'next-phase-20260102', ['NEW-1']);
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'known');
  assert.equal(result.json.plan.source, 'auto-plan');
  assert.equal(result.json.plan.planDate, '2026-01-02');
  assert.deepEqual(result.json.plan.taskIds, ['NEW-1']);
  assert.equal(result.json.plan.planPath, 'docs/engineering/plans/next-phase-20260102/README.md');
  assert.deepEqual(result.json.plan.candidates, [
    'docs/engineering/plans/next-phase-20260101/README.md',
    'docs/engineering/plans/next-phase-20260102/README.md',
  ]);
});

test('C2: zero-argument discovery refuses a newest-date tie and lists candidates', () => {
  const dir = newProject();
  writePackage(dir, 'A-1');
  writePackage(dir, 'A-2');
  writePlanAt(dir, 'batch-20260102', ['A-1']);
  writePlanAt(dir, 'other-20260102', ['A-2']);
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'unknown');
  assert.equal(result.json.plan.reason, 'ambiguous_plan_candidates');
  assert.deepEqual(result.json.plan.taskIds, []);
  assert.deepEqual(result.json.plan.candidates.sort(), [
    'docs/engineering/plans/batch-20260102/README.md',
    'docs/engineering/plans/other-20260102/README.md',
  ]);
  assert.equal(result.json.summary.plannedCount, null);
  assert.equal(result.json.tasks.length, 0);
  assert.equal(result.json.reviews.passRate.state, 'unknown');
});

test('C2: zero-argument discovery refuses any undated candidate among several', () => {
  const dir = newProject();
  writePackage(dir, 'D-1');
  writePackage(dir, 'D-2');
  writePlanAt(dir, 'dated-20260101', ['D-1']);
  writePlanAt(dir, 'undated-plan', ['D-2']);
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'unknown');
  assert.equal(result.json.plan.reason, 'undated_plan_candidates');
  assert.equal(result.json.plan.candidates.length, 2);
});

test('C2: zero-argument discovery with no candidates is plan unknown, never 0/0', () => {
  const dir = newProject();
  mkdirSync(join(dir, 'docs', 'engineering', 'plans'), { recursive: true });
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'unknown');
  assert.equal(result.json.plan.reason, 'no_active_plan_discovered');
  assert.equal(result.json.summary.plannedCount, null);
  assert.equal(result.json.summary.completedCount, null);
  assert.equal(result.json.summary.completionRate.state, 'unknown');
  assert.equal(result.json.summary.completionRate.value, null);
});

test('C2: a single undated plan candidate is still accepted by zero-argument discovery', () => {
  const dir = newProject();
  writePackage(dir, 'ONLY-1');
  writePlanAt(dir, 'current-plan', ['ONLY-1']);
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'known');
  assert.equal(result.json.plan.source, 'auto-plan');
  assert.equal(result.json.plan.planDate, null);
  assert.deepEqual(result.json.plan.taskIds, ['ONLY-1']);
});

// ---------------------------------------------------------------------------
// C2 / C4 · lifecycle, paired alignment and verdict propagation
// ---------------------------------------------------------------------------

test('C4: real CLI subprocess lifecycle goes 0/6 -> parallel middle -> wave 2 -> audit -> 6/6', () => {
  const dir = newProject();
  const wave1 = ['W1-A', 'W1-B', 'W1-C', 'W1-D'];
  for (const id of wave1) writePackage(dir, id, { role: 'builder' });
  writePackage(dir, 'W2', { role: 'builder', dependsOn: wave1 });
  writePackage(dir, 'AUD', { role: 'auditor', dependsOn: [...wave1, 'W2'] });
  writePlanAt(dir, 'next-phase-20260101', [...wave1, 'W2', 'AUD']);

  const run = (): any => {
    const result = runCli(['progress', '--dir=' + dir, '--json']);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.json;
  };

  // 0/6: four independent builders are ready in parallel, the rest wait.
  let report = run();
  assert.equal(report.summary.plannedCount, 6);
  assert.equal(report.summary.completedCount, 0);
  assert.equal(report.summary.readyCount, 4);
  assert.equal(report.summary.pendingCount, 2);
  assert.equal(report.summary.completionRate.state, 'known');
  assert.equal(report.summary.completionRate.value, 0);
  assert.equal(report.nextParallel, true);
  assert.deepEqual(idsOf(report.next), wave1);
  assert.deepEqual(report.next.map((task: any) => task.wave), [1, 1, 1, 1]);
  assert.equal(report.upcoming.length, 0);
  assert.equal(report.waves.length, 3);
  assert.equal(report.waves[0].parallel, true);
  assert.equal(report.waves[0].totalCount, 4);
  assert.equal(report.current.length, 0);

  // Parallel middle: two builders delivered, two still ready.
  writeReceipt(dir, 'W1-A', 'READY_FOR_REVIEW');
  writeReceipt(dir, 'W1-B', 'READY_FOR_REVIEW');
  report = run();
  assert.equal(report.summary.inReviewCount, 2);
  assert.equal(report.summary.readyCount, 2);
  assert.equal(report.summary.pendingCount, 2);
  assert.deepEqual(idsOf(report.current), ['W1-A', 'W1-B']);
  assert.ok(report.current.every((task: any) => task.status === 'in_review' && task.awaitingLeadAdoption === true));
  assert.deepEqual(idsOf(report.next), ['W1-C', 'W1-D']);
  assert.equal(report.nextParallel, true);

  // All wave 1 delivered: wave 2 becomes ready but flags upstream awaiting adoption.
  writeReceipt(dir, 'W1-C', 'READY_FOR_REVIEW');
  writeReceipt(dir, 'W1-D', 'READY_FOR_REVIEW');
  report = run();
  assert.equal(report.summary.inReviewCount, 4);
  assert.equal(report.summary.readyCount, 1);
  assert.equal(report.summary.pendingCount, 1);
  assert.deepEqual(idsOf(report.next), ['W2']);
  assert.equal(report.next[0].status, 'ready');
  assert.equal(report.next[0].upstreamAwaitingAdoption, true);
  assert.equal(byId(report, 'W2').upstreamAwaitingAdoption, true);
  assert.equal(report.nextParallel, false);

  // Wave 2 delivered: the paired auditor is ready to start.
  writeReceipt(dir, 'W2', 'DONE_WITH_UNVERIFIED');
  report = run();
  assert.equal(report.summary.inReviewCount, 5);
  assert.equal(report.summary.readyCount, 1);
  assert.equal(report.summary.pendingCount, 0);
  assert.deepEqual(idsOf(report.next), ['AUD']);
  assert.equal(report.next[0].role, 'auditor');
  assert.equal(report.next[0].upstreamAwaitingAdoption, true);

  // Auditor delivered: it is in_review with the parsed audit conclusion.
  writeReceipt(dir, 'AUD', 'AUDITED', { date: '2026-01-05', conclusion: 'ACCEPTED_WITH_LIMITATION' });
  report = run();
  assert.equal(report.summary.inReviewCount, 6);
  assert.equal(report.summary.readyCount, 0);
  assert.equal(report.summary.completedCount, 0);
  assert.deepEqual(idsOf(report.current), ['AUD', 'W1-A', 'W1-B', 'W1-C', 'W1-D', 'W2']);
  const aud = byId(report, 'AUD');
  assert.equal(aud.status, 'in_review');
  assert.equal(aud.auditConclusion, 'ACCEPTED_WITH_LIMITATION');
  assert.equal(aud.awaitingLeadAdoption, true);
  assert.equal(byId(report, 'W1-A').auditConclusion, null);

  // Lead accepts the auditor: covering-audit adoption completes all five targets.
  writeReview(dir, 'AUD', '2026-01-06', 'ACCEPTED');
  report = run();
  assert.equal(report.summary.completedCount, 6);
  assert.equal(report.summary.plannedCount, 6);
  assert.equal(report.summary.completionRate.state, 'known');
  assert.equal(report.summary.completionRate.value, 1);
  assert.equal(report.summary.completionRate.percent, 100);
  assert.equal(report.summary.inReviewCount, 0);
  assert.equal(report.current.length, 0);
  assert.equal(report.next.length, 0);
  assert.equal(report.nextParallel, false);
  assert.equal(report.upcoming.length, 0);
  for (const id of [...wave1, 'W2']) {
    const task = byId(report, id);
    assert.equal(task.status, 'completed');
    assert.equal(task.completionBasis, 'covering_audit_adopted');
    assert.equal(task.coveredBy, 'AUD');
  }
  assert.equal(byId(report, 'AUD').completionBasis, 'direct_review');
  assert.equal(byId(report, 'W1-A').reviewPath, null);
  assert.equal(report.waves[0].completedCount, 4);
  assert.equal(report.waves[1].completedCount, 1);
  assert.equal(report.waves[2].completedCount, 1);
});

test('C2: a paired auditor reverse-aligns to completed when all targets have direct lead adoption', () => {
  const dir = newProject();
  writePackage(dir, 'PAIR-BUILDER', { role: 'builder' });
  writePackage(dir, 'PAIR-AUD', { role: 'auditor', dependsOn: ['PAIR-BUILDER'] });
  writePlanAt(dir, 'next-phase-20260201', ['PAIR-BUILDER', 'PAIR-AUD']);
  writeReceipt(dir, 'PAIR-BUILDER', 'READY_FOR_REVIEW');
  writeReview(dir, 'PAIR-BUILDER', '2026-02-02', 'ACCEPTED');
  writeReceipt(dir, 'PAIR-AUD', 'AUDITED', { date: '2026-02-02', conclusion: 'ACCEPTED_WITH_LIMITATION' });

  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'PAIR-BUILDER').status, 'completed');
  assert.equal(byId(report, 'PAIR-BUILDER').completionBasis, 'direct_review');
  assert.equal(byId(report, 'PAIR-AUD').status, 'completed');
  assert.equal(byId(report, 'PAIR-AUD').completionBasis, 'targets_lead_reviewed');
  assert.equal(report.summary.completedCount, 2);
  assert.equal(report.reviews.passRate.strictAcceptedCount, 1);
});

test('C2: CHANGES_REQUESTED from a covering audit conclusion propagates to its targets', () => {
  const dir = newProject();
  writePackage(dir, 'CHG-BUILDER', { role: 'builder' });
  writePackage(dir, 'CHG-AUD', { role: 'auditor', dependsOn: ['CHG-BUILDER'] });
  writePlanAt(dir, 'next-phase-20260301', ['CHG-BUILDER', 'CHG-AUD']);
  writeReceipt(dir, 'CHG-BUILDER', 'READY_FOR_REVIEW');
  writeReceipt(dir, 'CHG-AUD', 'AUDITED', { date: '2026-03-02', conclusion: 'CHANGES_REQUESTED' });

  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'CHG-BUILDER').status, 'changes_requested');
  assert.equal(byId(report, 'CHG-BUILDER').reason, 'audit_conclusion_changes_requested');
  assert.equal(byId(report, 'CHG-AUD').status, 'changes_requested');
  assert.equal(report.summary.changesRequestedCount, 2);
  assert.equal(report.summary.completedCount, 0);
  assert.deepEqual(idsOf(report.current), ['CHG-AUD', 'CHG-BUILDER']);
});

test('C2: BLOCKED from a covering audit conclusion propagates to its targets', () => {
  const dir = newProject();
  writePackage(dir, 'BLK-BUILDER', { role: 'builder' });
  writePackage(dir, 'BLK-AUD', { role: 'auditor', dependsOn: ['BLK-BUILDER'] });
  writePlanAt(dir, 'next-phase-20260401', ['BLK-BUILDER', 'BLK-AUD']);
  writeReceipt(dir, 'BLK-BUILDER', 'READY_FOR_REVIEW');
  writeReceipt(dir, 'BLK-AUD', 'AUDITED', { date: '2026-04-02', conclusion: 'BLOCKED' });

  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'BLK-BUILDER').status, 'blocked');
  assert.equal(byId(report, 'BLK-BUILDER').reason, 'audit_conclusion_blocked');
  assert.equal(byId(report, 'BLK-AUD').status, 'blocked');
  assert.equal(report.summary.blockedCount, 2);
  assert.equal(report.summary.completedCount, 0);
});

test('C2: open agent-runs attempts mark in_progress, ended attempts do not, bad lines are tolerated', () => {
  const dir = newProject();
  writePackage(dir, 'RUN-OPEN');
  writePackage(dir, 'RUN-ENDED');
  writePlanAt(dir, 'next-phase-20260501', ['RUN-OPEN', 'RUN-ENDED']);
  const base = {
    schemaVersion: 1,
    at: '2026-05-01T00:00:00Z',
    queuedAt: '2026-05-01T00:00:00Z',
    role: 'builder',
    profile: 'p',
    model: 'm',
    executor: 'e',
    receiptPath: 'docs/engineering/tasks/交付-X.md',
  };
  const rows = [
    '{ this is not json',
    JSON.stringify({ ...base, phase: 'queued', runId: 'r-open', taskId: 'RUN-OPEN', attempt: 1 }),
    JSON.stringify({ ...base, phase: 'queued', runId: 'r-ended', taskId: 'RUN-ENDED', attempt: 1 }),
    JSON.stringify({
      ...base,
      phase: 'ended',
      endedAt: '2026-05-01T00:01:00Z',
      durationMs: 60000,
      runId: 'r-ended',
      taskId: 'RUN-ENDED',
      attempt: 1,
      exitCode: 2,
      failure: 'other',
      signal: '',
    }),
  ];
  writeFileAt(dir, 'docs/engineering/evidence/agent-runs.jsonl', rows.join('\n') + '\n');
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'RUN-OPEN').status, 'in_progress');
  assert.equal(byId(report, 'RUN-OPEN').reason, 'open_agent_run_attempt');
  assert.equal(byId(report, 'RUN-OPEN').openAttemptCount, 1);
  assert.equal(byId(report, 'RUN-ENDED').status, 'ready');
  assert.equal(byId(report, 'RUN-ENDED').openAttemptCount, 0);
  assert.ok(report.diagnostics.some((d: any) => d.code === 'agent_runs_invalid_lines'));
  assert.ok(report.diagnostics.some((d: any) => typeof d.message === 'string' && d.message.includes('1 invalid')));
  assert.equal(report.summary.inProgressCount, 1);
});

// ---------------------------------------------------------------------------
// C2 · unknown fallbacks
// ---------------------------------------------------------------------------

test('C2: a dependency cycle yields unknown for every cycle member, never pending/completed', () => {
  const dir = newProject();
  writePackage(dir, 'CYC-A', { dependsOn: ['CYC-B'] });
  writePackage(dir, 'CYC-B', { dependsOn: ['CYC-A'] });
  writePlanAt(dir, 'next-phase-20260601', ['CYC-A', 'CYC-B']);
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'CYC-A').status, 'unknown');
  assert.equal(byId(report, 'CYC-A').reason, 'dependency_cycle');
  assert.equal(byId(report, 'CYC-A').wave, null);
  assert.equal(byId(report, 'CYC-B').status, 'unknown');
  assert.equal(byId(report, 'CYC-B').reason, 'dependency_cycle');
  assert.equal(report.summary.unknownCount, 2);
  assert.equal(report.summary.completionRate.state, 'partial');
  assert.equal(report.summary.completionRate.value, 0);
  assert.deepEqual(report.waves, []);
});

test('C2: missing or invalid task packages are unknown; a valid sibling stays ready', () => {
  const dir = newProject();
  writePackage(dir, 'GOOD-1');
  writeFileAt(dir, 'docs/engineering/tasks/BADJSON.task.json', '{ not valid json');
  writePlanAt(dir, 'next-phase-20260701', ['GOOD-1', 'BADJSON', 'MISSING-1']);
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'GOOD-1').status, 'ready');
  assert.equal(byId(report, 'BADJSON').status, 'unknown');
  assert.equal(byId(report, 'BADJSON').reason, 'task_package_invalid');
  assert.equal(byId(report, 'MISSING-1').status, 'unknown');
  assert.equal(byId(report, 'MISSING-1').reason, 'task_package_missing');
  assert.equal(report.summary.unknownCount, 2);
  assert.equal(report.summary.readyCount, 1);
});

test('C2: a damaged receipt or an accepted review without a receipt is unknown', () => {
  const dir = newProject();
  writePackage(dir, 'BAD-RECEIPT');
  writePackage(dir, 'GHOST');
  writePlanAt(dir, 'next-phase-20260801', ['BAD-RECEIPT', 'GHOST']);
  writeFileAt(dir, 'docs/engineering/tasks/交付-BAD-RECEIPT.md', 'no front matter at all\n');
  writeReview(dir, 'GHOST', '2026-08-02', 'ACCEPTED');
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'BAD-RECEIPT').status, 'unknown');
  assert.equal(byId(report, 'BAD-RECEIPT').reason, 'receipt_frontmatter_invalid');
  assert.equal(byId(report, 'GHOST').status, 'unknown');
  assert.equal(byId(report, 'GHOST').reason, 'accepted_without_receipt');
  assert.equal(byId(report, 'GHOST').receiptPath, null);
  assert.equal(report.summary.unknownCount, 2);
});

test('C2: same-day conflicting lead reviews for one task yield unknown', () => {
  const dir = newProject();
  writePackage(dir, 'CONFLICT-1');
  writePlanAt(dir, 'next-phase-20260901', ['CONFLICT-1']);
  writeReceipt(dir, 'CONFLICT-1', 'READY_FOR_REVIEW');
  // Both frontmatter dates resolve to 2026-09-03 although the file-name dates differ.
  writeReviewFile(dir, '审查-CONFLICT-1-2026-09-01.md', 'ACCEPTED', '2026-09-03');
  writeReviewFile(dir, '审查-CONFLICT-1-2026-09-03.md', 'CHANGES_REQUESTED', '2026-09-03');
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(byId(report, 'CONFLICT-1').status, 'unknown');
  assert.equal(byId(report, 'CONFLICT-1').reason, 'same_day_review_conflict');
  assert.equal(report.summary.unknownCount, 1);
});

// ---------------------------------------------------------------------------
// C3 · review ordering, scope, pass rate, unadopted receipts, symlinks
// ---------------------------------------------------------------------------

test('C3: recent reviews sort by provable date then POSIX path, undated last, independent of mtime', () => {
  const dir = newProject();
  writeReview(dir, 'ALPHA', '2026-01-01', 'ACCEPTED');
  writeReview(dir, 'BETA', '2026-02-01', 'ACCEPTED');
  writeReview(dir, 'GAMMA', '2026-02-01', 'CHANGES_REQUESTED');
  writeFileAt(dir, 'docs/engineering/review/审查-DELTA.md', reviewText('ACCEPTED', null));
  let result = runCli(['progress', '--dir=' + dir, '--review-limit=10', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    result.json.reviews.recent.map((r: any) => r.subjectId),
    ['BETA', 'GAMMA', 'ALPHA', 'DELTA'],
  );
  assert.equal(result.json.reviews.recent[3].date, null);
  assert.equal(result.json.reviews.recent[1].verdict, 'changes_requested');
  assert.ok(/mtime/i.test(result.json.reviews.sameDateOrderNote));
  const firstStdout = result.stdout;

  utimesSync(join(dir, 'docs/engineering/review/审查-ALPHA-2026-01-01.md'), new Date(2030, 0, 1), new Date(2030, 0, 1));
  utimesSync(join(dir, 'docs/engineering/review/审查-BETA-2026-02-01.md'), new Date(2001, 0, 1), new Date(2001, 0, 1));
  result = runCli(['progress', '--dir=' + dir, '--review-limit=10', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, firstStdout, 'mtime changes must not affect the report');
});

test('C3: --review-limit defaults to 5 and slices the ordered recent list', () => {
  const dir = newProject();
  for (let i = 1; i <= 7; i += 1) {
    const month = String(i).padStart(2, '0');
    writeReview(dir, 'LIM-' + String(i), '2026-' + month + '-01', 'ACCEPTED');
  }
  let result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.reviews.recent.length, 5);
  assert.deepEqual(
    result.json.reviews.recent.map((r: any) => r.subjectId),
    ['LIM-7', 'LIM-6', 'LIM-5', 'LIM-4', 'LIM-3'],
  );
  result = runCli(['progress', '--dir=' + dir, '--review-limit=2', '--json']);
  assert.equal(result.json.reviews.recent.length, 2);
  assert.deepEqual(result.json.reviews.recent.map((r: any) => r.subjectId), ['LIM-7', 'LIM-6']);
});

test('C3: --review-scope=plan restricts both recent reviews and passRate to plan task IDs', () => {
  const dir = newProject();
  writePackage(dir, 'SCOPE-A');
  writePlanAt(dir, 'next-phase-20261001', ['SCOPE-A']);
  writeReview(dir, 'SCOPE-A', '2026-10-01', 'ACCEPTED');
  writeReview(dir, 'OTHER-1', '2026-10-02', 'CHANGES_REQUESTED');
  writeReview(dir, 'OTHER-2', '2026-10-03', 'ACCEPTED');

  let result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.reviews.scope, 'all');
  assert.equal(result.json.reviews.totalReviewFiles, 3);
  assert.equal(result.json.reviews.passRate.numerator, 2);
  assert.equal(result.json.reviews.passRate.denominator, 3);
  assert.equal(result.json.reviews.passRate.state, 'known');

  result = runCli(['progress', '--dir=' + dir, '--review-scope=plan', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.reviews.scope, 'plan');
  assert.equal(result.json.reviews.totalReviewFiles, 1);
  assert.equal(result.json.reviews.passRate.totalReviewFiles, 1);
  assert.equal(result.json.reviews.passRate.numerator, 1);
  assert.equal(result.json.reviews.passRate.denominator, 1);
  assert.equal(result.json.reviews.passRate.value, 1);
  assert.equal(result.json.reviews.passRate.state, 'known');
  assert.deepEqual(result.json.reviews.recent.map((r: any) => r.subjectId), ['SCOPE-A']);
});

test('C3: --review-scope=plan with an unknown plan reports passRate unknown/plan_unknown', () => {
  const dir = newProject();
  writeReview(dir, 'ANY-1', '2026-10-01', 'ACCEPTED');
  const result = runCli(['progress', '--dir=' + dir, '--review-scope=plan', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.plan.state, 'unknown');
  assert.equal(result.json.reviews.passRate.state, 'unknown');
  assert.equal(result.json.reviews.passRate.reason, 'plan_unknown');
  assert.equal(result.json.reviews.passRate.value, null);
  assert.equal(result.json.reviews.passRate.totalReviewFiles, 0);
  assert.deepEqual(result.json.reviews.recent, []);
});

test('C3: a missing review frontmatter makes the passRate partial instead of guessed', () => {
  const dir = newProject();
  writeReview(dir, 'GOOD-R', '2026-11-01', 'ACCEPTED');
  writeFileAt(dir, 'docs/engineering/review/审查-BROKEN-2026-11-02.md', '# A review with no front matter\n');
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const rate = result.json.reviews.passRate;
  assert.equal(rate.state, 'partial');
  assert.equal(rate.numerator, 1);
  assert.equal(rate.denominator, 1);
  assert.equal(rate.value, 1);
  assert.equal(rate.strictAcceptedCount, 1);
  assert.equal(rate.unknownCount, 1);
  assert.equal(rate.reason, 'unparsed_or_missing_frontmatter_reviews_excluded');
  assert.deepEqual(rate.unknownFiles, ['docs/engineering/review/审查-BROKEN-2026-11-02.md']);
  const broken = result.json.reviews.recent.find((r: any) => r.subjectId === 'BROKEN');
  assert.equal(broken.verdict, 'unknown');
  assert.equal(broken.reason, 'frontmatter_missing');
});

test('C3: zero decided reviews stays unknown with null rate, never 0/NaN', () => {
  const dir = newProject();
  writeFileAt(dir, 'docs/engineering/review/审查-NOFRONT-2026-12-01.md', 'plain text only\n');
  writeReview(dir, 'SUPERSEDED-1', '2026-12-02', 'SUPERSEDED');
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const rate = result.json.reviews.passRate;
  assert.equal(rate.state, 'unknown');
  assert.equal(rate.value, null);
  assert.equal(rate.percent, null);
  assert.equal(rate.reason, 'no_decided_reviews');
  assert.equal(rate.numerator, 0);
  assert.equal(rate.denominator, 0);
  assert.equal(rate.unknownCount, 1);
  assert.equal(rate.excludedCount, 1);
  assert.ok(!result.stdout.includes('NaN'));
  assert.ok(result.stdout.includes('"value":null'));
});

test('C3: a missing review directory reports review_dir_missing without failing', () => {
  const dir = newProject();
  writePackage(dir, 'NOR-1');
  writePlanAt(dir, 'next-phase-20261201', ['NOR-1']);
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.reviews.passRate.state, 'unknown');
  assert.equal(result.json.reviews.passRate.reason, 'review_dir_missing');
  assert.ok(result.json.diagnostics.some((d: any) => d.code === 'review_dir_missing'));
});

test('C3: unadopted AUDITED receipts are listed but never enter the passRate denominator', () => {
  const dir = newProject();
  writePackage(dir, 'BASE-1');
  writePlanAt(dir, 'next-phase-20261210', ['BASE-1']);
  writeReview(dir, 'BASE-1', '2026-12-10', 'ACCEPTED');
  writeReceipt(dir, 'AUD-NEW', 'AUDITED', { date: '2026-12-11', conclusion: 'ACCEPTED_WITH_LIMITATION' });

  let result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.reviews.passRate.numerator, 1);
  assert.equal(result.json.reviews.passRate.denominator, 1);
  assert.deepEqual(
    result.json.reviews.unadoptedAuditReceipts.map((entry: any) => entry.taskId),
    ['AUD-NEW'],
  );
  assert.equal(result.json.reviews.unadoptedAuditReceipts[0].auditConclusion, 'ACCEPTED_WITH_LIMITATION');
  assert.equal(result.json.reviews.unadoptedAuditReceipts[0].awaitingLeadAdoption, true);

  writeReview(dir, 'AUD-NEW', '2026-12-12', 'ACCEPTED');
  result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts, []);
  assert.equal(result.json.reviews.passRate.numerator, 2);
  assert.equal(result.json.reviews.passRate.denominator, 2);
});

test('C3: symlinked review files and plan candidates are skipped and reported as SYMLINK_SKIPPED', () => {
  const dir = newProject();
  writePackage(dir, 'SYM-1');
  writePlanAt(dir, 'next-phase-20260101', ['SYM-1']);
  writeReview(dir, 'SYM-1', '2026-01-01', 'ACCEPTED');

  const outsideDoc = join(dir, 'secret-plan.md');
  writeFileSync(
    outsideDoc,
    '# Secret plan\n\ndocs/engineering/tasks/SYM-1.task.json\n',
  );
  symlinkSync(outsideDoc, join(dir, 'docs/engineering/plans', 'next-phase-20991231'), 'file');
  const symlinkReview = join(dir, 'docs', 'engineering', 'review', '审查-LINK-2026-12-31.md');
  writeFileSync(join(dir, 'secret-review.md'), reviewText('ACCEPTED', '2099-12-31'));
  symlinkSync(join(dir, 'secret-review.md'), symlinkReview, 'file');

  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = result.json;
  assert.equal(report.plan.state, 'known');
  assert.equal(report.plan.planDate, '2026-01-01');
  assert.ok(report.diagnostics.some((d: any) => d.code === 'SYMLINK_SKIPPED' && String(d.path).includes('next-phase-20991231')));
  assert.ok(report.diagnostics.some((d: any) => d.code === 'SYMLINK_SKIPPED' && String(d.path).includes('审查-LINK')));
  assert.equal(report.reviews.totalReviewFiles, 1);
  assert.deepEqual(report.reviews.recent.map((r: any) => r.subjectId), ['SYM-1']);
  assert.equal(report.reviews.passRate.strictAcceptedCount, 1);
  assert.equal(report.reviews.passRate.totalReviewFiles, 1);
});

// ---------------------------------------------------------------------------
// C3/C4 · determinism, read-only, repository smoke
// ---------------------------------------------------------------------------

test('C4: same tree yields byte-identical stdout and asOf is the read-only git HEAD', () => {
  const dir = newProject();
  writePackage(dir, 'DET-1');
  writePlanAt(dir, 'next-phase-20260103', ['DET-1']);
  writeReceipt(dir, 'DET-1', 'READY_FOR_REVIEW');
  writeReview(dir, 'DET-1', '2026-01-04', 'ACCEPTED');

  const nonGitA = runCli(['progress', '--dir=' + dir, '--json']);
  const nonGitB = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(nonGitA.status, 0, nonGitA.stderr);
  assert.equal(nonGitA.stdout, nonGitB.stdout);
  assert.equal(nonGitA.json.asOf, 'unknown');
  assert.equal(byId(nonGitA.json, 'DET-1').status, 'completed');

  initGitRepo(dir);
  git(dir, ['add', '-A']);
  git(dir, [...GIT_ARGS, 'commit', '-q', '-m', 'fixture']);
  const head = git(dir, ['rev-parse', 'HEAD']);
  const gitA = runCli(['progress', '--dir=' + dir, '--json']);
  const gitB = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(gitA.status, 0, gitA.stderr);
  assert.equal(gitA.stdout, gitB.stdout);
  assert.equal(gitA.json.asOf, head);
});

test('C4: normal, plan-unknown and exit-2 paths leave the full directory (including .git) byte-identical', () => {
  const dir = newProject();
  writePackage(dir, 'RO-1');
  writePlanAt(dir, 'next-phase-20260104', ['RO-1']);
  writeReceipt(dir, 'RO-1', 'READY_FOR_REVIEW');
  writeReview(dir, 'RO-1', '2026-01-05', 'ACCEPTED');
  writeFileAt(dir, 'docs/engineering/plans/empty-plan.md', '# Empty\n\nNo task package references here.\n');
  initGitRepo(dir);
  git(dir, ['add', '-A']);
  git(dir, [...GIT_ARGS, 'commit', '-q', '-m', 'fixture']);

  const before = snapshotTree(dir);
  const normal = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(normal.status, 0, normal.stderr);
  assert.equal(snapshotTree(dir), before, 'normal path must not write');

  const unknown = runCli(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/empty-plan.md', '--json']);
  assert.equal(unknown.status, 0, unknown.stderr);
  assert.equal(unknown.json.plan.state, 'unknown');
  assert.equal(snapshotTree(dir), before, 'unknown path must not write');

  const bad = runCli(['progress', '--dir=' + dir, '--review-limit=0', '--json']);
  assert.equal(bad.status, 2);
  assert.equal(snapshotTree(dir), before, 'exit-2 path must not write');

  const badPlan = runCli(['progress', '--dir=' + dir, '--plan=docs/engineering/plans/nope.md', '--json']);
  assert.equal(badPlan.status, 2);
  assert.equal(snapshotTree(dir), before, 'missing-plan exit-2 path must not write');
});

test('C4: real repository smoke on next-phase-20261223 is 6/6 completed and source has no hardcoded task IDs', () => {
  const result = runCli(['progress', '--plan=docs/engineering/plans/next-phase-20261223', '--json'], ROOT);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const report = result.json;
  assert.equal(report.plan.state, 'known');
  assert.equal(report.plan.source, 'plan-file');
  assert.equal(report.summary.plannedCount, 6);
  assert.equal(report.summary.completedCount, 6);
  assert.equal(report.summary.completionRate.value, 1);
  assert.ok(report.tasks.every((task: any) => task.status === 'completed'));
  assert.ok(report.tasks.some((task: any) => task.completionBasis === 'covering_audit_adopted'));
  assert.equal(report.waves.length, 3);
  assert.equal(report.waves[0].parallel, true);
  assert.equal(report.waves[0].totalCount, 4);

  const coreSource = readFileSync(join(ROOT, 'src/core/progress.ts'), 'utf8');
  const commandSource = readFileSync(join(ROOT, 'src/commands/progress.ts'), 'utf8');
  const source = coreSource + '\n' + commandSource;
  assert.ok(!/PF-CLI-AUTO-|PF-CLI-PROGRESS-01|PF-CLI-AUTO-BATCH-AUD/.test(source), 'source must not hardcode batch task IDs');
  assert.ok(!/new Date\(|Date\.now\(/.test(source), 'source must not read wall time');
  assert.ok(!/from 'node:(fs|child_process)'|require\('node:(fs|child_process)'\)/.test(coreSource), 'core must stay pure');
  assert.ok(!/progress\.json|status\.yaml/.test(source), 'no human-maintained progress file may be introduced');
});

test('C1/L-001: programmatic buildProgressReport equals the CLI JSON for the same tree', () => {
  const dir = newProject();
  writePackage(dir, 'EQ-BUILDER');
  writePackage(dir, 'EQ-AUD', { role: 'auditor', dependsOn: ['EQ-BUILDER'] });
  writePlanAt(dir, 'next-phase-20260106', ['EQ-BUILDER', 'EQ-AUD']);
  writeReceipt(dir, 'EQ-BUILDER', 'READY_FOR_REVIEW');
  writeReview(dir, 'EQ-BUILDER', '2026-01-07', 'ACCEPTED');
  writeReceipt(dir, 'EQ-AUD', 'AUDITED', { date: '2026-01-08', conclusion: 'ACCEPTED' });

  const cli = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(cli.status, 0, cli.stderr);
  const programmatic = buildProgressReport({ dir });
  assert.deepEqual(programmatic, cli.json);
});

test('C1: text mode prints a human summary while --json stdout parses as one envelope', () => {
  const dir = newProject();
  writePackage(dir, 'TEXT-1');
  writePlanAt(dir, 'next-phase-20260107', ['TEXT-1']);
  const text = runCli(['progress', '--dir=' + dir]);
  assert.equal(text.status, 0, text.stderr);
  assert.ok(text.stdout.includes('flow progress'));
  assert.ok(text.stdout.includes('progress: 0/1 completed'));
  assert.ok(text.stdout.includes('TEXT-1'));
  const json = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(json.json.command, 'progress');
  assert.equal(json.json.boundary, 'read-only-progress-projection');
});

// ---------------------------------------------------------------------------
// C1 · exit-2 matrix (usage faults and input faults)
// ---------------------------------------------------------------------------

test('C1 negative: all usage faults exit 2 with a clean one-line JSON error envelope', () => {
  const dir = newProject();
  writePackage(dir, 'USAGE-1');
  writePlanAt(dir, 'next-phase-20260108', ['USAGE-1']);
  const cases: Array<{ args: string[]; code?: string }> = [
    { args: ['--wat'], code: 'UNKNOWN_FLAG' },
    { args: ['--bogus=1'], code: 'UNKNOWN_FLAG' },
    { args: ['--review-limit', 'x'], code: 'MISSING_FLAG_VALUE' },
    { args: ['--review-limit=2', '--review-limit=3'], code: 'DUPLICATE_FLAG' },
    { args: ['--json', '--json'], code: 'DUPLICATE_FLAG' },
    { args: ['--review-limit'], code: 'MISSING_FLAG_VALUE' },
    { args: ['--tasks='], code: 'EMPTY_FLAG_VALUE' },
    { args: ['--dir='], code: 'EMPTY_FLAG_VALUE' },
    { args: ['positional'], code: 'UNEXPECTED_ARGUMENT' },
    { args: ['--plan=x', '--tasks=USAGE-1'], code: 'CONFLICTING_SELECTORS' },
    { args: ['--review-limit=0'], code: 'INVALID_REVIEW_LIMIT' },
    { args: ['--review-limit=-1'], code: 'INVALID_REVIEW_LIMIT' },
    { args: ['--review-limit=abc'], code: 'INVALID_REVIEW_LIMIT' },
    { args: ['--review-limit=1.5'], code: 'INVALID_REVIEW_LIMIT' },
    { args: ['--review-scope=everything'], code: 'INVALID_REVIEW_SCOPE' },
    { args: ['--tasks=bad/id'], code: 'INVALID_TASK_ID' },
    { args: ['--tasks=USAGE-1,,USAGE-1'], code: 'INVALID_TASK_ID' },
  ];
  for (const testCase of cases) {
    const result = runCli(['progress', '--dir=' + dir, '--json', ...testCase.args]);
    expectJsonError(result, testCase.code);
  }
  const text = runCli(['progress', '--dir=' + dir, '--wat']);
  assert.equal(text.status, 2);
  assert.equal(text.stdout, '');
  assert.ok(text.stderr.includes('unknown flag'));
  assert.ok(!text.stderr.includes('    at '));
  assert.ok(!text.stderr.includes('ProgressInputError'));
});

test('C1 negative: missing/unreadable/non-directory --dir, bad --plan and missing explicit task package exit 2', () => {
  const parent = newProject();
  const dir = join(parent, 'project');
  mkdirSync(join(dir, 'docs', 'engineering', 'plans'), { recursive: true });
  writeFileAt(dir, 'docs/engineering/plans/nonutf8.md', new Uint8Array([0xff, 0xfe, 0x00, 0x80, 0xc3, 0x28]));
  mkdirSync(join(dir, 'plans-empty'), { recursive: true });
  const aFile = join(dir, 'a-file.txt');
  writeFileSync(aFile, 'not a directory\n');

  const negativeCases: Array<{ args: string[]; code?: string }> = [
    { args: ['--dir=' + join(parent, 'no-such-dir')], code: 'INPUT_DIR_MISSING' },
    { args: ['--dir=' + aFile], code: 'INPUT_DIR_NOT_DIRECTORY' },
    { args: ['--dir=' + dir, '--plan=' + join(dir, 'no-such-plan.md')], code: 'PLAN_INPUT_MISSING' },
    { args: ['--dir=' + dir, '--plan=' + join(dir, 'docs/engineering/plans/nonutf8.md')], code: 'PLAN_FILE_NOT_UTF8' },
    { args: ['--dir=' + dir, '--plan=' + join(dir, 'plans-empty')], code: 'PLAN_FILE_MISSING' },
    { args: ['--dir=' + dir, '--tasks=DOES-NOT-EXIST'], code: 'TASK_PACKAGE_MISSING' },
  ];
  for (const testCase of negativeCases) {
    const result = runCli(['progress', '--json', ...testCase.args]);
    expectJsonError(result, testCase.code);
  }

  const locked = join(parent, 'locked');
  mkdirSync(locked);
  writeFileSync(join(locked, 'x.txt'), 'x');
  chmodSync(locked, 0o000);
  try {
    const result = runCli(['progress', '--dir=' + locked, '--json']);
    expectJsonError(result, 'INPUT_DIR_UNREADABLE');
  } finally {
    chmodSync(locked, 0o755);
  }
});

// ---------------------------------------------------------------------------
// V2 · PF-TASK-PANEL-V2-01 additions (C1/C2)
// ---------------------------------------------------------------------------

test('V2/C1: formatDisplayTitle strips only code-path brackets, keeps notes, prefixes and the 100-char cap', () => {
  assert.equal(
    formatDisplayTitle('离线调度器纯状态机、写集静态互斥与 12 类反馈路由核心（src/core/scheduler.ts & scheduler-router.ts）', 'T-1'),
    '离线调度器纯状态机、写集静态互斥与 12 类反馈路由核心',
  );
  assert.equal(
    formatDisplayTitle('离线调度器 CLI 装配与离线端到端闭环（src/commands/scheduler.ts & src/cli.ts 单写者集成）', 'T-2'),
    '离线调度器 CLI 装配与离线端到端闭环',
  );
  assert.equal(formatDisplayTitle('审计任务（只读审计）', 'T-3'), '审计任务（只读审计）');
  assert.equal(formatDisplayTitle('T-4 · 修复标题（含回归）', 'T-4'), '修复标题（含回归）');
  assert.equal(formatDisplayTitle('Task Brief - T-5 - 修复标题', 'T-5'), '修复标题');
  assert.equal(formatDisplayTitle('', 'T-6'), 'T-6');
  const long = formatDisplayTitle('长'.repeat(120), 'T-7');
  assert.equal(Array.from(long).length, 100);
  assert.ok(long.endsWith('…'));
  assert.equal(formatDisplayTitle('路径（@local/dsh-pf-route-config）尾巴', 'T-8'), '路径 尾巴');
});

test('V2/C1: task/review/unadopted projections carry displayTitle, role, taskStatus and provable dates', () => {
  const dir = newProject();
  writePackage(dir, 'TITLE-1', { title: '任务标题（src/core/a.ts）', role: 'builder' });
  writePackage(dir, 'TITLE-AUD', { title: '独立审计（docs/engineering/review/x.md）', role: 'auditor', dependsOn: ['TITLE-1'] });
  writePlanAt(dir, 'next-phase-20260601', ['TITLE-1', 'TITLE-AUD']);
  writeReceipt(dir, 'TITLE-1', 'READY_FOR_REVIEW', { date: '2026-06-02' });
  writeReceipt(dir, 'TITLE-AUD', 'AUDITED', { date: '2026-06-03', conclusion: 'ACCEPTED_WITH_LIMITATION' });
  writeReview(dir, 'TITLE-1', '2026-06-02', 'ACCEPTED');
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const builder = byId(result.json, 'TITLE-1');
  assert.equal(builder.title, '任务标题（src/core/a.ts）');
  assert.equal(builder.displayTitle, '任务标题');
  assert.equal(builder.role, 'builder');
  assert.equal(builder.status, 'completed');
  const review = result.json.reviews.recent[0];
  assert.equal(review.subjectId, 'TITLE-1');
  assert.equal(review.title, '任务标题（src/core/a.ts）');
  assert.equal(review.displayTitle, '任务标题');
  assert.equal(review.role, 'builder');
  assert.equal(review.taskStatus, 'completed');
  const unadopted = result.json.reviews.unadoptedAuditReceipts[0];
  assert.equal(unadopted.taskId, 'TITLE-AUD');
  assert.equal(unadopted.title, '独立审计（docs/engineering/review/x.md）');
  assert.equal(unadopted.displayTitle, '独立审计');
  assert.equal(unadopted.date, '2026-06-03');
  assert.equal(unadopted.dateSource, 'frontmatter');
  assert.equal(unadopted.role, 'auditor');
  assert.equal(unadopted.inPlanScope, true);
  assert.equal(result.json.reviews.unadoptedTotalCount, 1);
  assert.ok(typeof result.json.reviews.unadoptedOrderNote === 'string' && result.json.reviews.unadoptedOrderNote.length > 0);
});

test('V2/C1: Rule A adopts on a decided direct review (including CHANGES_REQUESTED), date-aware', () => {
  const dir = newProject();
  writePackage(dir, 'RULE-A');
  writePackage(dir, 'RULE-A2');
  writePlanAt(dir, 'next-phase-20260602', ['RULE-A', 'RULE-A2']);
  writeReceipt(dir, 'RULE-A', 'AUDITED', { date: '2026-06-05', conclusion: 'ACCEPTED' });
  writeReceipt(dir, 'RULE-A2', 'AUDITED', { date: '2026-06-05', conclusion: 'ACCEPTED' });
  writeReview(dir, 'RULE-A', '2026-06-06', 'CHANGES_REQUESTED');
  writeReview(dir, 'RULE-A2', '2026-06-04', 'BLOCKED');
  let result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts.map((e: any) => e.taskId), ['RULE-A2']);
  writeReview(dir, 'RULE-A2', '2026-06-07', 'BLOCKED');
  result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts, []);
});

test('V2/C1: Rule B adopts only when a decided review-dir document names the receipt/task outside code fences', () => {
  const dir = newProject();
  for (const id of ['RULE-B1', 'RULE-B2', 'RULE-B3']) {
    writePackage(dir, id);
    writeReceipt(dir, id, 'AUDITED', { date: '2026-06-01', conclusion: 'ACCEPTED' });
  }
  writePlanAt(dir, 'next-phase-20260603', ['RULE-B1', 'RULE-B2', 'RULE-B3']);
  writeFileAt(dir, 'docs/engineering/review/LEAD-DECISION-2026-06-02.md', reviewText('ACCEPTED', '2026-06-02', 'Lead accepts 交付-RULE-B1.md as delivered.'));
  writeFileAt(dir, 'docs/engineering/review/FENCED-2026-06-02.md', reviewText('ACCEPTED', '2026-06-02', '\u0060\u0060\u0060\nRULE-B3\n\u0060\u0060\u0060'));
  writeFileAt(dir, 'docs/engineering/review/DRAFT-2026-06-02.md', reviewText('DRAFT', '2026-06-02', 'RULE-B3 is mentioned in a draft.'));
  writeFileAt(dir, 'docs/engineering/review/BOUNDARY-2026-06-02.md', reviewText('ACCEPTED', '2026-06-02', 'XRULE-B2Y is not a full token.'));
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts.map((e: any) => e.taskId), ['RULE-B2', 'RULE-B3']);
  // decision documents never enter passRate / recent (only 审查-*.md does)
  assert.equal(result.json.reviews.scannedReviewFiles, 0);
});

test('V2/C1: Rule C adopts an accepted audit only when every target has a lead-accepted direct decision; single-side ACCEPTED never adopts', () => {
  const dir = newProject();
  writePackage(dir, 'C-T1');
  writePackage(dir, 'C-T2');
  writePackage(dir, 'C-AUD', { role: 'auditor', dependsOn: ['C-T1', 'C-T2'] });
  writePackage(dir, 'C-AUD2', { role: 'auditor', dependsOn: ['C-T1'] });
  writePackage(dir, 'C-AUD3', { role: 'auditor', dependsOn: ['C-T1'] });
  writePackage(dir, 'C-AUD5', { role: 'auditor', dependsOn: ['C-T1', 'C-MISSING'] });
  writePackage(dir, 'C-MISSING-REVIEW');
  writePlanAt(dir, 'next-phase-20260604', ['C-T1', 'C-T2', 'C-AUD', 'C-AUD2', 'C-AUD3', 'C-AUD5']);
  writeReceipt(dir, 'C-AUD', 'AUDITED', { date: '2026-06-10', conclusion: 'ACCEPTED_WITH_LIMITATION' });
  writeReceipt(dir, 'C-AUD2', 'AUDITED', { date: '2026-06-10', conclusion: 'ACCEPTED' });
  writeReceipt(dir, 'C-AUD3', 'AUDITED', { date: '2026-06-10', conclusion: 'CHANGES_REQUESTED' });
  writeReceipt(dir, 'C-AUD5', 'AUDITED', { date: '2026-06-10', conclusion: 'ACCEPTED' });
  writeReview(dir, 'C-T1', '2026-06-11', 'ACCEPTED');
  writeReview(dir, 'C-T2', '2026-06-11', 'ACCEPTED_WITH_LIMITATION');
  const result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts.map((e: any) => e.taskId), ['C-AUD3', 'C-AUD5']);

  const lone = newProject();
  writePackage(lone, 'LONE-AUD');
  writePlanAt(lone, 'next-phase-20260605', ['LONE-AUD']);
  writeReceipt(lone, 'LONE-AUD', 'AUDITED', { date: '2026-06-10', conclusion: 'ACCEPTED' });
  const loneResult = runCli(['progress', '--dir=' + lone, '--json']);
  assert.equal(loneResult.status, 0, loneResult.stderr);
  assert.deepEqual(loneResult.json.reviews.unadoptedAuditReceipts.map((e: any) => e.taskId), ['LONE-AUD']);
  assert.equal(loneResult.json.reviews.unadoptedAuditReceipts[0].awaitingLeadAdoption, true);
});

test('V2/C1: unadopted receipts sort by provable date desc, same-date taskId asc, undated last, with limit and total counts', () => {
  const dir = newProject();
  writePackage(dir, 'SORT-PLAN');
  writePlanAt(dir, 'next-phase-20260701', ['SORT-PLAN']);
  const dated: Array<[string, string]> = [
    ['U-01', '2026-07-01'],
    ['U-02', '2026-07-02'],
    ['U-03', '2026-07-03'],
    ['U-04', '2026-07-04'],
    ['U-05', '2026-07-05'],
    ['U-06', '2026-07-05'],
  ];
  for (const [id, date] of dated) {
    writePackage(dir, id);
    writeReceipt(dir, id, 'AUDITED', { date, conclusion: 'ACCEPTED' });
  }
  writePackage(dir, 'U-07');
  writeFileAt(dir, 'docs/engineering/tasks/交付-U-07.md', [
    '---',
    'title: 交付回执 · U-07',
    'doc_type: delivery_receipt',
    'status: AUDITED',
    'owner: builder-test',
    'verified_against: ' + '0'.repeat(40),
    '---',
    '',
    '## Review conclusion',
    '',
    'ACCEPTED',
    '',
  ].join('\n'));
  // plan must include the ids for scope=plan candidate selection; use explicit tasks list
  const planIds = [...dated.map(([id]) => id), 'U-07'];
  let result = runCli(['progress', '--dir=' + dir, '--review-scope=plan', '--tasks=' + planIds.join(','), '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts.map((e: any) => e.taskId), ['U-05', 'U-06', 'U-04', 'U-03', 'U-02']);
  assert.equal(result.json.reviews.unadoptedTotalCount, 7);
  assert.equal(result.json.reviews.unadoptedAuditReceipts[0].date, '2026-07-05');
  assert.equal(result.json.reviews.unadoptedAuditReceipts[0].dateSource, 'frontmatter');
  result = runCli(['progress', '--dir=' + dir, '--review-scope=plan', '--tasks=' + planIds.join(','), '--review-limit=10', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts.map((e: any) => e.taskId), ['U-05', 'U-06', 'U-04', 'U-03', 'U-02', 'U-01', 'U-07']);
  assert.equal(result.json.reviews.unadoptedAuditReceipts[6].date, null);
  assert.equal(result.json.reviews.unadoptedAuditReceipts[6].dateSource, null);
});

test('V2/C1: --review-scope=plan clears old-stage reviews/receipts; unknown plan stays empty (never falls back to all)', () => {
  const dir = newProject();
  writePackage(dir, 'STAGE-NEW');
  writePlanAt(dir, 'next-phase-20260801', ['STAGE-NEW']);
  writeReview(dir, 'STAGE-NEW', '2026-08-01', 'ACCEPTED');
  writeReview(dir, 'STAGE-OLD', '2025-12-01', 'ACCEPTED');
  writeReceipt(dir, 'STAGE-OLD-AUD', 'AUDITED', { date: '2025-12-02', conclusion: 'ACCEPTED' });
  writeFileAt(dir, 'docs/engineering/review/STAGE-OLD-AUD-DECISION-2025-12-03.md', reviewText('ACCEPTED', '2025-12-03', 'Lead accepts 交付-STAGE-OLD-AUD.md'));
  let result = runCli(['progress', '--dir=' + dir, '--json', '--review-scope=plan']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.reviews.scoped, true);
  assert.deepEqual(result.json.reviews.recent.map((r: any) => r.subjectId), ['STAGE-NEW']);
  assert.deepEqual(result.json.reviews.unadoptedAuditReceipts, []);
  assert.equal(result.json.reviews.unadoptedTotalCount, 0);
  assert.equal(result.json.reviews.passRate.denominator, 1);
  result = runCli(['progress', '--dir=' + dir, '--json']);
  assert.equal(result.json.reviews.scope, 'all');
  assert.ok(result.json.reviews.recent.some((r: any) => r.subjectId === 'STAGE-OLD'));
  const emptyDir = newProject();
  writeReview(emptyDir, 'OLD-ONLY', '2025-11-01', 'ACCEPTED');
  const unknown = runCli(['progress', '--dir=' + emptyDir, '--json', '--review-scope=plan']);
  assert.equal(unknown.status, 0, unknown.stderr);
  assert.equal(unknown.json.plan.state, 'unknown');
  assert.equal(unknown.json.reviews.scoped, false);
  assert.deepEqual(unknown.json.reviews.recent, []);
  assert.deepEqual(unknown.json.reviews.unadoptedAuditReceipts, []);
  assert.equal(unknown.json.reviews.unadoptedTotalCount, 0);
});

test('V2/C2: active marker drives in_progress, receipt ends it, --now expires it, clock-free runs are byte-identical', () => {
  const dir = newProject();
  const flowHome = join(newProject(), 'flow-home');
  const env = { ...process.env, FLOW_HOME: flowHome };
  writePackage(dir, 'ACT-1');
  writePackage(dir, 'ACT-2');
  writePlanAt(dir, 'next-phase-20260901', ['ACT-1', 'ACT-2']);
  const ledgerPath = activeRunsLedgerPath(dir, { env, homeDir: () => flowHome });
  const startedAt = '2026-09-01T00:00:00.000Z';
  const expiresAt = '2026-09-01T00:30:00.000Z';
  mkdirSync(dirname(ledgerPath), { recursive: true });
  writeFileSync(ledgerPath, JSON.stringify({
    schemaVersion: 1, kind: 'start', runId: 'r-act-1', taskId: 'ACT-1', role: 'builder',
    runner: 'dsh-subagent', sessionRef: 'sess-1', startedAt, expiresAt, pid: 123,
  }) + '\n');
  const run = () => runCli(['progress', '--dir=' + dir, '--json'], ROOT, env);
  const a = run();
  const b = run();
  assert.equal(a.status, 0, a.stderr);
  assert.equal(a.stdout, b.stdout, 'without --now the projection must be byte-identical');
  let task = byId(a.json, 'ACT-1');
  assert.equal(task.status, 'in_progress');
  assert.equal(task.activeRunSource, 'active_marker');
  assert.equal(task.activeRunStartedAt, startedAt);
  assert.equal(task.activeRunSessionRef, 'sess-1');
  assert.equal(task.reason, 'active_run_marker');
  assert.equal(byId(a.json, 'ACT-2').status, 'ready');
  const expired = runCli(['progress', '--dir=' + dir, '--json', '--now=' + expiresAt], ROOT, env);
  assert.equal(expired.status, 0, expired.stderr);
  task = byId(expired.json, 'ACT-1');
  assert.equal(task.status, 'ready');
  assert.equal(task.activeRunSource, null);
  assert.ok(expired.json.diagnostics.some((d: any) => d.code === 'active_run_expired' && d.message.includes('ACT-1')));
  writeReceipt(dir, 'ACT-1', 'READY_FOR_REVIEW');
  const after = runCli(['progress', '--dir=' + dir, '--json', '--now=2026-09-01T00:10:00Z'], ROOT, env);
  assert.equal(after.status, 0, after.stderr);
  assert.equal(byId(after.json, 'ACT-1').status, 'in_review');
  assert.equal(byId(after.json, 'ACT-1').activeRunSource, null);
});

test('V2/C2: optional sched-state-dir claims drive in_progress, expire with --now and unsafe dirs only add diagnostics', () => {
  const dir = newProject();
  writePackage(dir, 'SCHED-1');
  writePlanAt(dir, 'next-phase-20260902', ['SCHED-1']);
  const stateDir = join(newProject(), 'sched-state');
  mkdirSync(join(stateDir, 'claims'), { recursive: true });
  const claim = {
    schemaVersion: 1, claimId: 'claim-1', dispatchId: 'd-1', taskId: 'SCHED-1', ownerId: 'owner-1',
    ownerPid: 42, workdir: '/tmp/x', acquiredAt: '2026-09-02T00:00:00.000Z',
    renewedAt: '2026-09-02T00:00:00.000Z', leaseExpiresAt: '2026-09-02T01:00:00.000Z', token: 't',
  };
  writeFileAt(stateDir, 'claims/SCHED-1.claim.json', JSON.stringify(claim) + '\n');
  let result = runCli(['progress', '--dir=' + dir, '--json', '--sched-state-dir=' + stateDir, '--now=2026-09-02T00:30:00.000Z']);
  assert.equal(result.status, 0, result.stderr);
  let task = byId(result.json, 'SCHED-1');
  assert.equal(task.status, 'in_progress');
  assert.equal(task.activeRunSource, 'sched_claim');
  assert.equal(task.activeRunStartedAt, '2026-09-02T00:00:00.000Z');
  assert.equal(task.activeRunSessionRef, 'claim-1');
  result = runCli(['progress', '--dir=' + dir, '--json', '--sched-state-dir=' + stateDir, '--now=2026-09-02T01:00:00.000Z']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(byId(result.json, 'SCHED-1').status, 'ready');
  assert.ok(result.json.diagnostics.some((d: any) => d.code === 'sched_claim_expired'));
  const missing = runCli(['progress', '--dir=' + dir, '--json', '--sched-state-dir=' + join(newProject(), 'nope')]);
  assert.equal(missing.status, 0, missing.stderr);
  assert.ok(missing.json.diagnostics.some((d: any) => d.code === 'sched_state_dir_missing'));
});

test('V2/C2: progress merges the external PF-EFF-04 agent-runs ledger with the in-repo ledger (deduped)', () => {
  const dir = newProject();
  const flowHome = join(newProject(), 'flow-home');
  const env = { ...process.env, FLOW_HOME: flowHome };
  writePackage(dir, 'EXT-1');
  writePackage(dir, 'EXT-2');
  writePackage(dir, 'EXT-3');
  writePlanAt(dir, 'next-phase-20260903', ['EXT-1', 'EXT-2', 'EXT-3']);
  initGitRepo(dir);
  const paths = runnerLedgerPaths(dir, { env, homeDir: () => flowHome });
  const base = {
    schemaVersion: 1, at: '2026-09-03T00:00:00Z', queuedAt: '2026-09-03T00:00:00Z', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', receiptPath: 'docs/engineering/tasks/交付-X.md',
  };
  const row1 = JSON.stringify({ ...base, phase: 'started', startedAt: '2026-09-03T00:01:00Z', sessionRef: 'sess-ext', runId: 'ext-open', taskId: 'EXT-1', attempt: 1 });
  const row2 = JSON.stringify({ ...base, phase: 'queued', runId: 'inrep-open', taskId: 'EXT-2', attempt: 1 });
  mkdirSync(dirname(paths.agentRuns), { recursive: true });
  writeFileSync(paths.agentRuns, [row1, row2].join('\n') + '\n');
  writeFileAt(dir, 'docs/engineering/evidence/agent-runs.jsonl', row1 + '\n');
  const result = runCli(['progress', '--dir=' + dir, '--json'], ROOT, env);
  assert.equal(result.status, 0, result.stderr);
  const ext1 = byId(result.json, 'EXT-1');
  assert.equal(ext1.status, 'in_progress');
  assert.equal(ext1.activeRunSource, 'agent_runs');
  assert.equal(ext1.activeRunStartedAt, '2026-09-03T00:01:00Z');
  assert.equal(ext1.activeRunSessionRef, 'sess-ext');
  assert.equal(ext1.openAttemptCount, 1, 'the duplicated open row is deduped across ledgers');
  assert.equal(byId(result.json, 'EXT-2').status, 'in_progress');
  assert.equal(byId(result.json, 'EXT-2').activeRunStartedAt, '2026-09-03T00:00:00Z');
  assert.equal(byId(result.json, 'EXT-3').status, 'ready');
});

test('C1: temporary git fixtures disable background maintenance while snapshotTree still covers .git internals', () => {
  const dir = newProject();
  writeFileAt(dir, 'seed.txt', 'seed\n');
  initGitRepo(dir);
  assert.equal(git(dir, ['config', '--local', '--get', 'maintenance.auto']), 'false');
  assert.equal(git(dir, ['config', '--local', '--get', 'maintenance.autoDetach']), 'false');
  assert.equal(git(dir, ['config', '--local', '--get', 'gc.auto']), '0');
  git(dir, ['add', '-A']);
  git(dir, [...GIT_ARGS, 'commit', '-q', '-m', 'fixture']);
  assert.equal(existsSync(join(dir, '.git', 'objects', 'maintenance.lock')), false);
  assert.equal(existsSync(join(dir, '.git', 'gc.pid')), false);
  const before = snapshotTree(dir);
  writeFileAt(dir, '.git/pf-ci4-probe', 'probe\n');
  assert.notEqual(snapshotTree(dir), before, 'snapshotTree must still detect writes inside .git');
});
