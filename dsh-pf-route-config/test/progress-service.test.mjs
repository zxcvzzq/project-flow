import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { formatDisplayTitle, inspectProgressConfig, projectProgressForPanel, createProgressService } from '../src/progress-service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(pkgRoot, '..');
const realCli = path.join(repoRoot, 'src', 'cli.ts');

const tempDirs = [];
function mkdtemp(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  fs.chmodSync(dir, 0o700);
  return dir;
}
test.after(() => {
  for (const dir of tempDirs) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function writeFile(root, rel, content, mode = 0o600) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, { mode });
  fs.chmodSync(abs, mode);
  return abs;
}

function makeConfig() {
  const root = mkdtemp('pf-prog-cfg-');
  const projectDir = path.join(root, 'project');
  fs.mkdirSync(projectDir, { mode: 0o700 });
  fs.chmodSync(projectDir, 0o700);
  const binDir = path.join(root, 'bin');
  fs.mkdirSync(binDir, { mode: 0o700 });
  fs.chmodSync(binDir, 0o700);
  const cliEntry = path.join(binDir, 'cli.js');
  fs.writeFileSync(cliEntry, '// synthetic cli\n', { mode: 0o600 });
  fs.chmodSync(cliEntry, 0o600);
  return { root, projectDir, cliEntry, binDir };
}

function ownerCaller(overrides = {}) {
  return {
    callerId: 'owner-1',
    authenticated: true,
    active: true,
    sameOrigin: true,
    principalKind: 'owner',
    ...overrides,
  };
}

function sampleReport() {
  return {
    schemaVersion: 1,
    ok: true,
    command: 'progress',
    boundary: 'read-only-progress-projection',
    asOf: 'a'.repeat(40),
    plan: {
      state: 'known',
      source: 'auto-plan',
      taskIds: ['T-1', 'T-2'],
      planPath: 'docs/engineering/plans/next-phase-20261224/README.md',
      planDate: '2026-12-24',
      reason: null,
      candidates: ['docs/engineering/plans/next-phase-20261224/README.md'],
    },
    tasks: [],
    waves: [
      { wave: 1, taskIds: ['T-1', 'T-2'], parallel: true, completedCount: 1, totalCount: 2 },
    ],
    current: [
      {
        id: 'T-1', title: 'Active task one', displayTitle: 'Active task one', role: 'builder', status: 'in_progress', wave: 1,
        receiptStatus: 'READY_FOR_REVIEW', auditConclusion: 'ACCEPTED_WITH_LIMITATION', awaitingLeadAdoption: false,
        reason: 'in_progress_reason', dependsOn: [], upstreamAwaitingAdoption: false, waitingOn: [],
        activeRunSource: 'agent_runs', activeRunStartedAt: '2026-12-24T00:00:00.000Z', activeRunSessionRef: 'sess-1',
      },
    ],
    next: [
      {
        id: 'T-2', title: 'Next task two', displayTitle: 'Next task two', role: 'auditor', status: 'ready', wave: 2,
        receiptStatus: null, auditConclusion: null, awaitingLeadAdoption: false,
        reason: null, upstreamAwaitingAdoption: false, waitingOn: [],
        activeRunSource: null, activeRunStartedAt: null, activeRunSessionRef: null,
      },
      {
        id: 'T-3', title: 'Next task three', displayTitle: 'Next task three', role: 'auditor', status: 'ready', wave: 2,
        receiptStatus: null, auditConclusion: null, awaitingLeadAdoption: false,
        reason: null, upstreamAwaitingAdoption: false, waitingOn: [],
        activeRunSource: null, activeRunStartedAt: null, activeRunSessionRef: null,
      },
    ],
    nextParallel: true,
    upcoming: [
      {
        id: 'T-4', title: 'Upcoming task four', displayTitle: 'Upcoming task four', role: 'builder', status: 'pending', wave: 3,
        waitingOn: ['T-2', 'T-3'], receiptStatus: null, auditConclusion: null, awaitingLeadAdoption: false,
        reason: null, upstreamAwaitingAdoption: false, dependsOn: ['T-2', 'T-3'],
        activeRunSource: null, activeRunStartedAt: null, activeRunSessionRef: null,
      },
    ],
    summary: {
      plannedCount: 6,
      completedCount: 6,
      inReviewCount: 0,
      inProgressCount: 0,
      readyCount: 0,
      pendingCount: 0,
      changesRequestedCount: 0,
      blockedCount: 0,
      unknownCount: 0,
      completionRate: { state: 'known', value: 1, percent: 100, numerator: 6, denominator: 6, reason: null },
      nextParallel: true,
    },
    reviews: {
      scope: 'plan',
      scoped: false,
      totalReviewFiles: 3,
      scannedReviewFiles: 4,
      recent: [
        {
          path: 'docs/engineering/review/审查-T-1-2026-12-24.md',
          fileName: '审查-T-1-2026-12-24.md',
          subjectId: 'T-1',
          date: '2026-12-24',
          dateSource: 'frontmatter',
          status: 'ACCEPTED',
          verdict: 'accepted',
          reason: null,
          inPlanScope: true,
          title: 'Active task one',
          displayTitle: 'Active task one',
          role: 'builder',
          taskStatus: 'in_progress',
        },
      ],
      unadoptedAuditReceipts: [
        {
          taskId: 'T-2',
          receiptPath: 'docs/engineering/tasks/交付-T-2.md',
          auditConclusion: 'CHANGES_REQUESTED',
          awaitingLeadAdoption: true,
          date: '2026-12-24',
          dateSource: 'frontmatter',
          title: 'Next task two',
          displayTitle: 'Next task two',
          role: 'auditor',
          inPlanScope: true,
        },
      ],
      unadoptedTotalCount: 1,
      unadoptedOrderNote: 'unadopted ordered by provable date descending',
      passRate: {
        state: 'partial',
        value: 0.5,
        percent: 50,
        numerator: 1,
        denominator: 2,
        strictAcceptedCount: 1,
        acceptedWithLimitationCount: 0,
        changesRequestedCount: 0,
        blockedCount: 0,
        excludedCount: 0,
        unknownCount: 1,
        totalReviewFiles: 3,
        unknownFiles: ['docs/engineering/review/审查-T-9-2026-12-24.md'],
        reason: 'unparsed_or_missing_frontmatter_reviews_excluded',
      },
      sameDateOrderNote: 'same-date reviews are ordered by file name',
    },
    diagnostics: [
      { code: 'NOTE', message: 'scanned docs file', path: 'docs/engineering/plans/next-phase-20261224/README.md' },
    ],
  };
}

function fakeService(report, extra = {}) {
  const cfg = makeConfig();
  const calls = [];
  const service = createProgressService({
    projectDir: cfg.projectDir,
    cliEntry: cfg.cliEntry,
    now: () => Date.parse('2026-12-24T01:02:03.000Z'),
    _execRunner: async (nodeBin, args, opts) => {
      calls.push({ nodeBin, args, opts });
      return { exitCode: 0, stdout: JSON.stringify(report) + '\n', stderr: '' };
    },
    ...extra,
  });
  return { cfg, calls, service };
}

test('inspectProgressConfig: missing or empty projectDir returns PROGRESS_DIR_MISSING', () => {
  const cfg = makeConfig();
  for (const projectDir of [undefined, '', '   ']) {
    const result = inspectProgressConfig({ projectDir, cliEntry: cfg.cliEntry });
    assert.equal(result.safe, false);
    assert.equal(result.code, 'PROGRESS_DIR_MISSING');
    assert.match(result.reason, /PF_PROGRESS_PROJECT_DIR/);
  }
});

test('inspectProgressConfig: missing or empty cliEntry returns PROGRESS_CLI_MISSING', () => {
  const cfg = makeConfig();
  for (const cliEntry of [undefined, '', '   ']) {
    const result = inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry });
    assert.equal(result.safe, false);
    assert.equal(result.code, 'PROGRESS_CLI_MISSING');
    assert.match(result.reason, /PF_PROGRESS_CLI_ENTRY/);
  }
});

test('inspectProgressConfig: relative paths are rejected as unsafe', () => {
  const cfg = makeConfig();
  const relDir = inspectProgressConfig({ projectDir: 'relative/project', cliEntry: cfg.cliEntry });
  assert.equal(relDir.safe, false);
  assert.equal(relDir.code, 'PROGRESS_DIR_UNSAFE');
  const relCli = inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry: 'src/cli.ts' });
  assert.equal(relCli.safe, false);
  assert.equal(relCli.code, 'PROGRESS_CLI_UNSAFE');
});

test('inspectProgressConfig: projectDir symlink and non-system ancestor symlink are rejected', () => {
  const cfg = makeConfig();
  const root = mkdtemp('pf-prog-link-');
  const realDir = path.join(root, 'real');
  fs.mkdirSync(realDir, { mode: 0o700 });
  fs.chmodSync(realDir, 0o700);
  const linkedDir = path.join(root, 'project-link');
  fs.symlinkSync(realDir, linkedDir);
  const direct = inspectProgressConfig({ projectDir: linkedDir, cliEntry: cfg.cliEntry });
  assert.equal(direct.safe, false);
  assert.equal(direct.code, 'PROGRESS_DIR_UNSAFE');
  const linkedAncestor = path.join(root, 'ancestor-link');
  const nestedReal = path.join(root, 'nested-real');
  fs.mkdirSync(path.join(nestedReal, 'project'), { recursive: true, mode: 0o700 });
  fs.chmodSync(nestedReal, 0o700);
  fs.chmodSync(path.join(nestedReal, 'project'), 0o700);
  fs.symlinkSync(nestedReal, linkedAncestor);
  const ancestor = inspectProgressConfig({ projectDir: path.join(linkedAncestor, 'project'), cliEntry: cfg.cliEntry });
  assert.equal(ancestor.safe, false);
  assert.equal(ancestor.code, 'PROGRESS_DIR_UNSAFE');
});

test('inspectProgressConfig: group/world-writable or non-directory projectDir is rejected', () => {
  const cfg = makeConfig();
  const root = mkdtemp('pf-prog-wide-');
  const wide = path.join(root, 'wide');
  fs.mkdirSync(wide, { mode: 0o700 });
  fs.chmodSync(wide, 0o777);
  const writable = inspectProgressConfig({ projectDir: wide, cliEntry: cfg.cliEntry });
  assert.equal(writable.safe, false);
  assert.equal(writable.code, 'PROGRESS_DIR_UNSAFE');
  const notDir = path.join(root, 'not-a-dir.txt');
  fs.writeFileSync(notDir, 'x', { mode: 0o600 });
  const nonDir = inspectProgressConfig({ projectDir: notDir, cliEntry: cfg.cliEntry });
  assert.equal(nonDir.safe, false);
  assert.equal(nonDir.code, 'PROGRESS_DIR_UNSAFE');
});

test('inspectProgressConfig: cliEntry basename, type, symlink and writable checks are enforced', () => {
  const cfg = makeConfig();
  const badName = path.join(cfg.binDir, 'notcli.js');
  fs.writeFileSync(badName, '// x\n', { mode: 0o600 });
  const badSuffix = path.join(cfg.binDir, 'cli.json');
  fs.writeFileSync(badSuffix, '{}', { mode: 0o600 });
  for (const cliEntry of [badName, badSuffix]) {
    const r = inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry });
    assert.equal(r.safe, false);
    assert.equal(r.code, 'PROGRESS_CLI_UNSAFE');
  }
  const linkedCli = path.join(cfg.binDir, 'cli-link.js');
  fs.symlinkSync(cfg.cliEntry, linkedCli);
  assert.equal(inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry: linkedCli }).code, 'PROGRESS_CLI_UNSAFE');
  const dirCli = path.join(cfg.root, 'cli.js');
  fs.mkdirSync(dirCli, { mode: 0o700 });
  assert.equal(inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry: dirCli }).code, 'PROGRESS_CLI_UNSAFE');
  const writableCli = path.join(cfg.binDir, 'cli-readable.js');
  fs.writeFileSync(writableCli, '// x\n', { mode: 0o600 });
  fs.chmodSync(writableCli, 0o666);
  assert.equal(inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry: writableCli }).code, 'PROGRESS_CLI_UNSAFE');
  const wideBin = path.join(cfg.root, 'wide-bin');
  fs.mkdirSync(wideBin, { mode: 0o700 });
  fs.chmodSync(wideBin, 0o777);
  const cliInWide = path.join(wideBin, 'cli.js');
  fs.writeFileSync(cliInWide, '// x\n', { mode: 0o600 });
  assert.equal(inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry: cliInWide }).code, 'PROGRESS_CLI_UNSAFE');
});

test('inspectProgressConfig: valid config is accepted and normalized', () => {
  const cfg = makeConfig();
  const result = inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry: cfg.cliEntry });
  assert.deepEqual(result, { safe: true, projectDir: cfg.projectDir, cliEntry: cfg.cliEntry });
  for (const name of ['cli.mjs', 'cli.ts']) {
    const cli = path.join(cfg.binDir, name);
    fs.writeFileSync(cli, '// x\n', { mode: 0o600 });
    assert.equal(inspectProgressConfig({ projectDir: cfg.projectDir, cliEntry: cli }).safe, true);
  }
});

test('projectProgressForPanel: known 6/6 report keeps counts, percent, asOfShort and fetchedAt', () => {
  const report = sampleReport();
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view.available, true);
  assert.equal(view.boundary, 'read-only-progress-projection');
  assert.equal(view.asOf, 'a'.repeat(40));
  assert.equal(view.asOfShort, 'aaaaaaaaaaaa');
  assert.equal(view.fetchedAt, '2026-12-24T01:02:03.000Z');
  assert.equal(view.summary.plannedCount, 6);
  assert.equal(view.summary.completedCount, 6);
  assert.equal(view.summary.completionRate.state, 'known');
  assert.equal(view.summary.completionRate.percent, 100);
  assert.equal(view.summary.completionRate.numerator, 6);
  assert.equal(view.summary.completionRate.denominator, 6);
  assert.equal(view.plan.state, 'known');
  assert.equal(view.plan.planPath, report.plan.planPath);
  assert.equal(Object.hasOwn(view.summary, 'value'), false);
});

test('projectProgressForPanel: parallel nextParallel, current/next/upcoming stay whitelisted and complete', () => {
  const view = projectProgressForPanel(sampleReport(), { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view.summary.nextParallel, true);
  assert.equal(view.current.length, 1);
  assert.deepEqual(Object.keys(view.current[0]).sort(), [
    'activeRunSessionRef', 'activeRunSource', 'activeRunStartedAt', 'auditConclusion', 'awaitingLeadAdoption',
    'displayTitle', 'id', 'reason', 'receiptStatus', 'role', 'status', 'title', 'wave',
  ]);
  assert.equal(view.current[0].awaitingLeadAdoption, false);
  assert.equal(view.current[0].receiptStatus, 'READY_FOR_REVIEW');
  assert.equal(view.current[0].auditConclusion, 'ACCEPTED_WITH_LIMITATION');
  assert.equal(view.current[0].displayTitle, 'Active task one');
  assert.equal(view.current[0].activeRunSource, 'agent_runs');
  assert.equal(view.current[0].activeRunStartedAt, '2026-12-24T00:00:00.000Z');
  assert.equal(view.current[0].activeRunSessionRef, 'sess-1');
  assert.equal(view.next.length, 2);
  assert.deepEqual(Object.keys(view.next[0]).sort(), [
    'activeRunSessionRef', 'activeRunSource', 'activeRunStartedAt', 'displayTitle', 'id', 'role', 'status', 'title',
    'upstreamAwaitingAdoption', 'wave',
  ]);
  assert.equal(view.next[0].activeRunSource, null);
  assert.equal(view.next[0].id, 'T-2');
  assert.equal(view.next[1].id, 'T-3');
  assert.equal(view.upcoming.length, 1);
  assert.deepEqual(view.upcoming[0].waitingOn, ['T-2', 'T-3']);
  assert.deepEqual(Object.keys(view.upcoming[0]).sort(), [
    'activeRunSessionRef', 'activeRunSource', 'activeRunStartedAt', 'displayTitle', 'id', 'role', 'status', 'title',
    'waitingOn', 'wave',
  ]);
  assert.equal(view.waves.length, 1);
  assert.equal(view.waves[0].parallel, true);
});

test('projectProgressForPanel: changes_requested status and plan unknown are projected honestly with nulls', () => {
  const report = sampleReport();
  report.plan = { state: 'unknown', source: 'auto-plan', taskIds: [], planPath: null, planDate: null, reason: 'no_active_plan_discovered', candidates: [] };
  report.summary = {
    plannedCount: null, completedCount: null, inReviewCount: 0, inProgressCount: 0, readyCount: 0, pendingCount: 0,
    changesRequestedCount: 2, blockedCount: 1, unknownCount: 1,
    completionRate: { state: 'unknown', value: null, percent: null, numerator: null, denominator: null, reason: 'no_active_plan_discovered' },
    nextParallel: false,
  };
  report.asOf = 'unknown';
  report.current = [{ id: 'T-9', title: 'Fix me', role: 'builder', status: 'changes_requested', wave: 1, receiptStatus: 'CHANGES_REQUESTED', auditConclusion: 'CHANGES_REQUESTED', awaitingLeadAdoption: true, reason: 'direct_review_changes_requested' }];
  report.next = [];
  report.upcoming = [];
  report.nextParallel = false;
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view.plan.state, 'unknown');
  assert.equal(view.plan.reason, 'no_active_plan_discovered');
  assert.equal(view.summary.plannedCount, null);
  assert.equal(view.summary.completedCount, null);
  assert.equal(view.summary.completionRate.state, 'unknown');
  assert.equal(view.summary.completionRate.percent, null);
  assert.equal(view.summary.completionRate.numerator, null);
  assert.equal(view.summary.completionRate.denominator, null);
  assert.equal(view.summary.changesRequestedCount, 2);
  assert.equal(view.summary.blockedCount, 1);
  assert.equal(view.summary.unknownCount, 1);
  assert.equal(view.asOfShort, 'unknown');
  assert.equal(view.current[0].status, 'changes_requested');
  assert.equal(view.current[0].awaitingLeadAdoption, true);
  assert.equal(view.current[0].auditConclusion, 'CHANGES_REQUESTED');
});

test('projectProgressForPanel: passRate partial and unknown keep null percent and full breakdown', () => {
  const partial = projectProgressForPanel(sampleReport(), { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(partial.reviews.passRate.state, 'partial');
  assert.equal(partial.reviews.passRate.percent, 50);
  assert.equal(partial.reviews.passRate.numerator, 1);
  assert.equal(partial.reviews.passRate.denominator, 2);
  assert.equal(partial.reviews.passRate.unknownCount, 1);
  assert.equal(partial.reviews.passRate.reason, 'unparsed_or_missing_frontmatter_reviews_excluded');
  assert.equal(Object.hasOwn(partial.reviews.passRate, 'value'), false);
  assert.equal(Object.hasOwn(partial.reviews.passRate, 'unknownFiles'), false);
  const raw = sampleReport();
  raw.reviews.passRate = {
    state: 'unknown', value: null, percent: null, numerator: 0, denominator: 0,
    strictAcceptedCount: 0, acceptedWithLimitationCount: 0, changesRequestedCount: 0, blockedCount: 0,
    excludedCount: 0, unknownCount: 0, totalReviewFiles: 0, unknownFiles: [], reason: 'no_review_files_in_scope',
  };
  const unknown = projectProgressForPanel(raw, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(unknown.reviews.passRate.state, 'unknown');
  assert.equal(unknown.reviews.passRate.percent, null);
  assert.equal(unknown.reviews.passRate.reason, 'no_review_files_in_scope');
});

test('projectProgressForPanel: unadopted receipts and recent review shape drop raw-only fields', () => {
  const view = projectProgressForPanel(sampleReport(), { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.deepEqual(view.reviews.unadoptedAuditReceipts, [
    {
      taskId: 'T-2', receiptPath: 'docs/engineering/tasks/交付-T-2.md', auditConclusion: 'CHANGES_REQUESTED',
      awaitingLeadAdoption: true, date: '2026-12-24', dateSource: 'frontmatter', title: 'Next task two',
      displayTitle: 'Next task two', role: 'auditor', inPlanScope: true,
    },
  ]);
  assert.equal(view.reviews.unadoptedTotalCount, 1);
  assert.equal(view.reviews.unadoptedOrderNote, 'unadopted ordered by provable date descending');
  assert.deepEqual(Object.keys(view.reviews.recent[0]).sort(), [
    'date', 'displayTitle', 'fileName', 'inPlanScope', 'role', 'status', 'subjectId', 'taskStatus', 'title', 'verdict',
  ]);
  assert.equal(view.reviews.recent[0].verdict, 'accepted');
  assert.equal(view.reviews.recent[0].displayTitle, 'Active task one');
  assert.equal(view.reviews.recent[0].title, 'Active task one');
  assert.equal(view.reviews.recent[0].role, 'builder');
  assert.equal(view.reviews.recent[0].taskStatus, 'in_progress');
  assert.equal(view.reviews.sameDateOrderNote, 'same-date reviews are ordered by file name');
  assert.equal(view.reviews.scope, 'plan');
  assert.equal(view.reviews.totalReviewFiles, 3);
  assert.equal(view.reviews.scannedReviewFiles, 4);
});

test('projectProgressForPanel: absolute paths and over-limit arrays are stripped', () => {
  const report = sampleReport();
  report.dir = '/Users/secret/project';
  report.plan.planPath = '/Users/secret/project/docs/engineering/plans/x/README.md';
  report.plan.candidates = ['/Users/secret/project/docs/a/README.md', 'docs/ok/README.md'].concat(
    Array.from({ length: 25 }, (_, i) => 'docs/engineering/plans/c' + i + '/README.md'),
  );
  report.current = Array.from({ length: 35 }, (_, i) => ({ id: 'C' + i, title: 'Title ' + i + ' /Users/secret/file', role: 'builder', status: 'ready', wave: 1, receiptStatus: null, auditConclusion: null, awaitingLeadAdoption: false, reason: null }));
  report.next = Array.from({ length: 35 }, (_, i) => ({ id: 'N' + i, title: 'Next ' + i, role: 'builder', status: 'ready', wave: 1, upstreamAwaitingAdoption: false }));
  report.upcoming = Array.from({ length: 35 }, (_, i) => ({ id: 'U' + i, title: 'Up ' + i, role: 'builder', status: 'pending', wave: 1, waitingOn: [] }));
  report.waves = Array.from({ length: 25 }, (_, i) => ({ wave: i + 1, taskIds: ['W' + i], parallel: false, completedCount: 0, totalCount: 1 }));
  report.diagnostics = Array.from({ length: 25 }, (_, i) => ({ code: 'D' + i, message: 'bad /Users/secret/very/private/file.txt', path: '/Users/secret/private.txt' }));
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view.plan.planPath, null);
  assert.equal(view.plan.candidates.length, 20);
  assert.equal(view.plan.candidates.every((c) => !c.includes('/Users/secret') && !c.startsWith('/')), true);
  assert.equal(view.current.length, 30);
  assert.equal(view.next.length, 30);
  assert.equal(view.upcoming.length, 30);
  assert.equal(view.waves.length, 20);
  assert.equal(view.diagnostics.length, 20);
  assert.equal(Object.hasOwn(view, 'dir'), false);
  const serialized = JSON.stringify(view);
  assert.equal(serialized.includes('/Users/secret'), false, 'absolute host paths must never leak');
  assert.match(view.current[0].title, /\[path\]/);
  assert.equal(view.diagnostics.some((d) => Object.hasOwn(d, 'path')), false);
  assert.match(view.diagnostics[0].message, /\[path\]/);
});

test('createProgressService: missing config returns 503 and never invokes the runner', async () => {
  let ran = 0;
  const service = createProgressService({
    projectDir: '',
    cliEntry: '',
    _execRunner: async () => { ran += 1; return { exitCode: 0, stdout: '{}', stderr: '' }; },
  });
  const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
  assert.equal(result.code, 'PROGRESS_DIR_MISSING');
  assert.equal(ran, 0);
});

test('createProgressService: default execFile args, timeout, maxBuffer and explicit env are exact', async () => {
  const report = sampleReport();
  const { cfg, calls, service } = fakeService(report);
  const result = await service.getProgress(ownerCaller(), { reviewScope: 'plan', reviewLimit: 7 });
  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(result.progress.fetchedAt, '2026-12-24T01:02:03.000Z');
  assert.equal(calls.length, 1);
  const call = calls[0];
  assert.equal(call.nodeBin, process.execPath);
  assert.deepEqual(call.args, [
    cfg.cliEntry, 'progress', `--dir=${cfg.projectDir}`, '--review-scope=plan', '--review-limit=7',
    '--now=2026-12-24T01:02:03.000Z', '--json',
  ]);
  assert.equal(call.opts.timeout, 10000);
  assert.equal(call.opts.maxBuffer, 2 * 1024 * 1024);
  assert.equal(call.opts.windowsHide, true);
  assert.equal(call.opts.env.ELECTRON_RUN_AS_NODE, '1');
  assert.equal(call.opts.env.GIT_OPTIONAL_LOCKS, '0');
  assert.equal(call.opts.env.GIT_TERMINAL_PROMPT, '0');
  const allowedKeys = new Set(['ELECTRON_RUN_AS_NODE', 'PATH', 'HOME', 'LANG', 'LC_ALL', 'GIT_OPTIONAL_LOCKS', 'GIT_TERMINAL_PROMPT']);
  for (const key of Object.keys(call.opts.env)) {
    assert.equal(allowedKeys.has(key), true, `unexpected env key ${key}`);
  }
  assert.equal(Object.keys(call.opts.env).some((key) => key.startsWith('PF_')), false);
  assert.equal(Object.hasOwn(call.opts.env, 'NODE_OPTIONS'), false);
});

test('createProgressService: runner receives ELECTRON_RUN_AS_NODE=1 and a closed child-only env', async () => {
  const cfg = makeConfig();
  const sentinelKey = 'PF_REWORK_SENTINEL_SECRET';
  const electronKey = 'ELECTRON_RUN_AS_NODE';
  const hadSentinel = Object.hasOwn(process.env, sentinelKey);
  const previousSentinel = process.env[sentinelKey];
  const hadElectron = Object.hasOwn(process.env, electronKey);
  const previousElectron = process.env[electronKey];
  try {
    process.env[sentinelKey] = 'rework-secret';
    process.env[electronKey] = 'host-sentinel';
    const seen = [];
    const service = createProgressService({
      projectDir: cfg.projectDir,
      cliEntry: cfg.cliEntry,
      _execRunner: async (_nodeBin, _args, opts) => {
        seen.push(opts.env);
        return { exitCode: 0, stdout: JSON.stringify(sampleReport()), stderr: '' };
      },
    });
    const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
    assert.equal(result.ok, true);
    assert.equal(result.status, 200);
    assert.equal(seen.length, 1);
    const env = seen[0];
    const allowedKeys = new Set(['ELECTRON_RUN_AS_NODE', 'GIT_OPTIONAL_LOCKS', 'GIT_TERMINAL_PROMPT', 'PATH', 'HOME', 'LANG', 'LC_ALL']);
    for (const key of Object.keys(env)) {
      assert.equal(allowedKeys.has(key), true, `unexpected env key ${key}`);
    }
    assert.equal(env[electronKey], '1');
    assert.equal(env.GIT_OPTIONAL_LOCKS, '0');
    assert.equal(env.GIT_TERMINAL_PROMPT, '0');
    assert.equal(Object.hasOwn(env, sentinelKey), false);
    assert.equal(Object.hasOwn(env, 'NODE_OPTIONS'), false);
    assert.equal(JSON.stringify(env).includes('rework-secret'), false);
    assert.equal(process.env[electronKey], 'host-sentinel');
    assert.equal(process.env[sentinelKey], 'rework-secret');
  } finally {
    if (hadSentinel) process.env[sentinelKey] = previousSentinel;
    else delete process.env[sentinelKey];
    if (hadElectron) process.env[electronKey] = previousElectron;
    else delete process.env[electronKey];
  }
});

test('createProgressService: real default execFile runner enables Electron Node mode and leaks no host sentinel', async () => {
  const cfg = makeConfig();
  const sentinelKey = 'PF_REWORK_SENTINEL_SECRET';
  const electronKey = 'ELECTRON_RUN_AS_NODE';
  const hadSentinel = Object.hasOwn(process.env, sentinelKey);
  const previousSentinel = process.env[sentinelKey];
  const hadElectron = Object.hasOwn(process.env, electronKey);
  const previousElectron = process.env[electronKey];
  try {
    process.env[sentinelKey] = 'rework-secret';
    process.env[electronKey] = 'host-sentinel';
    const cliScript = [
      "const report = " + JSON.stringify(sampleReport()) + ';',
      "if (process.env.ELECTRON_RUN_AS_NODE !== '1') { process.stdout.write('Electron GUI mode: missing ELECTRON_RUN_AS_NODE=1'); process.exit(0); }",
      "if (Object.hasOwn(process.env, 'PF_REWORK_SENTINEL_SECRET')) { process.stdout.write('sentinel leaked into child env'); process.exit(0); }",
      "report.diagnostics = [{ code: 'NODE_MODE', message: String(process.env.ELECTRON_RUN_AS_NODE) }];",
      "process.stdout.write(JSON.stringify(report) + '\\n');",
    ].join('\n');
    fs.writeFileSync(cfg.cliEntry, cliScript, { mode: 0o600 });
    fs.chmodSync(cfg.cliEntry, 0o600);
    const service = createProgressService({ projectDir: cfg.projectDir, cliEntry: cfg.cliEntry });
    const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
    assert.equal(result.ok, true, result.code ? `${result.code}: ${result.message}` : 'expected a 200 projection');
    assert.equal(result.status, 200);
    const nodeMode = result.progress.diagnostics.find((d) => d.code === 'NODE_MODE');
    assert.ok(nodeMode, 'child diagnostics should report the observed ELECTRON_RUN_AS_NODE value');
    assert.equal(nodeMode.message, '1');
    assert.equal(process.env[electronKey], 'host-sentinel');
    assert.equal(process.env[sentinelKey], 'rework-secret');
  } finally {
    if (hadSentinel) process.env[sentinelKey] = previousSentinel;
    else delete process.env[sentinelKey];
    if (hadElectron) process.env[electronKey] = previousElectron;
    else delete process.env[electronKey];
  }
});

test('createProgressService: re-asserts owner same-origin auth before running the CLI', async () => {
  const { calls, service } = fakeService(sampleReport());
  await assert.rejects(() => service.getProgress({ ...ownerCaller(), authenticated: false }), (err) => err && err.status === 401);
  await assert.rejects(() => service.getProgress({ ...ownerCaller(), active: false }), (err) => err && err.status === 401);
  await assert.rejects(() => service.getProgress({ ...ownerCaller(), sameOrigin: false }), (err) => err && err.status === 403);
  await assert.rejects(() => service.getProgress({ ...ownerCaller(), principalKind: 'guest' }), (err) => err && err.status === 403);
  await assert.rejects(() => service.getProgress({ ...ownerCaller(), callerId: ' ' }), (err) => err && err.status === 403);
  assert.equal(calls.length, 0);
});

test('createProgressService: invalid reviewScope or reviewLimit returns 400 without invoking the runner', async () => {
  const { calls, service } = fakeService(sampleReport());
  for (const query of [
    { reviewScope: 'bogus', reviewLimit: 5 },
    { reviewScope: 'all', reviewLimit: 0 },
    { reviewScope: 'all', reviewLimit: 21 },
    { reviewScope: 'all', reviewLimit: 1.5 },
    { reviewScope: 'all', reviewLimit: '3' },
  ]) {
    const result = await service.getProgress(ownerCaller(), query);
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
    assert.equal(result.code, 'INVALID_QUERY');
  }
  assert.equal(calls.length, 0);
});

test('createProgressService: in-flight calls with the same scope/limit share one runner invocation', async () => {
  const cfg = makeConfig();
  let calls = 0;
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const service = createProgressService({
    projectDir: cfg.projectDir,
    cliEntry: cfg.cliEntry,
    now: () => Date.parse('2026-12-24T01:02:03.000Z'),
    _execRunner: async () => {
      calls += 1;
      await gate;
      return { exitCode: 0, stdout: JSON.stringify(sampleReport()), stderr: '' };
    },
  });
  const p1 = service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  const p2 = service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  assert.equal(calls, 1);
  release();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.deepEqual(r1.progress, r2.progress);
  assert.equal(calls, 1);
  const after = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  assert.equal(after.ok, true);
  assert.equal(calls, 2, 'in-flight map entry is cleared after settle');
});

test('createProgressService: different scope/limit is not coalesced', async () => {
  const cfg = makeConfig();
  const seen = [];
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const service = createProgressService({
    projectDir: cfg.projectDir,
    cliEntry: cfg.cliEntry,
    now: () => Date.parse('2026-12-24T01:02:03.000Z'),
    _execRunner: async (_node, args) => {
      seen.push(args.join(' '));
      await gate;
      return { exitCode: 0, stdout: JSON.stringify(sampleReport()), stderr: '' };
    },
  });
  const p1 = service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  const p2 = service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 6 });
  assert.equal(seen.length, 2);
  release();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
});

test('createProgressService: CLI non-zero exit maps to 502 with absolute paths redacted and truncated', async () => {
  const cfg = makeConfig();
  const service = createProgressService({
    projectDir: cfg.projectDir,
    cliEntry: cfg.cliEntry,
    _execRunner: async () => ({
      exitCode: 2,
      stdout: '',
      stderr: 'failed at /Users/someone/private/secret/project/src/cli.ts ' + 'x'.repeat(400),
    }),
  });
  const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  assert.equal(result.ok, false);
  assert.equal(result.status, 502);
  assert.equal(result.code, 'PROGRESS_CLI_FAILED');
  assert.equal(result.message.includes('/Users/someone'), false);
  assert.match(result.message, /\[path\]/);
  assert.ok(result.message.length <= 240, 'message must be truncated to 240 characters');
});

test('createProgressService: timeout maps to 504 PROGRESS_TIMEOUT', async () => {
  const cfg = makeConfig();
  for (const runnerResult of [
    { exitCode: null, stdout: '', stderr: '', timedOut: true },
    { exitCode: null, stdout: '', stderr: '', errorCode: 'ETIMEDOUT' },
  ]) {
    const service = createProgressService({
      projectDir: cfg.projectDir,
      cliEntry: cfg.cliEntry,
      _execRunner: async () => runnerResult,
    });
    const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
    assert.equal(result.ok, false);
    assert.equal(result.status, 504);
    assert.equal(result.code, 'PROGRESS_TIMEOUT');
  }
});

test('createProgressService: bad JSON and wrong report schema map to 502 PROGRESS_INVALID_OUTPUT', async () => {
  const cfg = makeConfig();
  const outputs = ['{not json', '', JSON.stringify({ ...sampleReport(), schemaVersion: 2 }), JSON.stringify({ ...sampleReport(), ok: false }), JSON.stringify({ ...sampleReport(), command: 'other' }), JSON.stringify({ ...sampleReport(), boundary: 'other' })];
  for (const stdout of outputs) {
    const service = createProgressService({
      projectDir: cfg.projectDir,
      cliEntry: cfg.cliEntry,
      _execRunner: async () => ({ exitCode: 0, stdout, stderr: '' }),
    });
    const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
    assert.equal(result.ok, false);
    assert.equal(result.status, 502);
    assert.equal(result.code, 'PROGRESS_INVALID_OUTPUT');
  }
});

test('createProgressService: real default execFile runner parses argv and does not leak the absolute dir', async () => {
  const cfg = makeConfig();
  const cliScript = [
    "const report = " + JSON.stringify(sampleReport()) + ';',
    "report.diagnostics = [{ code: 'ARGV', message: process.argv.slice(2).join(' ') }];",
    "process.stdout.write(JSON.stringify(report) + '\\n');",
  ].join('\n');
  fs.writeFileSync(cfg.cliEntry, cliScript, { mode: 0o600 });
  fs.chmodSync(cfg.cliEntry, 0o600);
  const service = createProgressService({ projectDir: cfg.projectDir, cliEntry: cfg.cliEntry });
  const result = await service.getProgress(ownerCaller(), { reviewScope: 'plan', reviewLimit: 4 });
  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(result.progress.reviews.scope, 'plan');
  const message = result.progress.diagnostics.find((d) => d.code === 'ARGV').message;
  assert.match(message, /progress/);
  assert.match(message, /--dir=\[path\]/);
  assert.match(message, /--review-scope=plan/);
  assert.match(message, /--review-limit=4/);
  assert.match(message, /--now=\d{4}-\d{2}-\d{2}T/);
  assert.match(message, /--json$/);
  assert.equal(message.includes(cfg.projectDir), false);
});

test('createProgressService: real execFile timeout kills a slow CLI and returns 504', async () => {
  const cfg = makeConfig();
  fs.writeFileSync(cfg.cliEntry, "setTimeout(() => process.stdout.write('{}'), 5000);\n", { mode: 0o600 });
  fs.chmodSync(cfg.cliEntry, 0o600);
  const started = Date.now();
  const service = createProgressService({ projectDir: cfg.projectDir, cliEntry: cfg.cliEntry, timeoutMs: 200 });
  const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  assert.equal(result.ok, false);
  assert.equal(result.status, 504);
  assert.equal(result.code, 'PROGRESS_TIMEOUT');
  assert.ok(Date.now() - started < 4000);
});

function makeTempRepo() {
  const root = mkdtemp('pf-prog-repo-');
  const projectDir = path.join(root, 'project');
  fs.mkdirSync(projectDir, { mode: 0o700 });
  fs.chmodSync(projectDir, 0o700);
  writeFile(
    projectDir,
    'docs/engineering/tasks/PF-TEMP-01.task.json',
    JSON.stringify({ id: 'PF-TEMP-01', title: 'Temporary integration task', role: 'builder', depends_on_steps: [] }, null, 2) + '\n',
    0o644,
  );
  writeFile(
    projectDir,
    'docs/engineering/tasks/交付-PF-TEMP-01.md',
    '---\ntitle: Delivery PF-TEMP-01\ndoc_type: delivery_receipt\nstatus: READY_FOR_REVIEW\nowner: builder-temp\nlast_verified: 2026-12-24\nverified_against: ' + '0'.repeat(40) + '\n---\n\n# Delivery\n',
    0o644,
  );
  writeFile(
    projectDir,
    'docs/engineering/plans/next-phase-20261224/README.md',
    '# Temp plan\n\n| ID | Package |\n| --- | --- |\n| PF-TEMP-01 | docs/engineering/tasks/PF-TEMP-01.task.json |\n',
    0o644,
  );
  writeFile(
    projectDir,
    'docs/engineering/review/审查-PF-TEMP-01-2026-12-24.md',
    '---\ntitle: Review PF-TEMP-01\ndoc_type: review\nstatus: ACCEPTED\nowner: reviewer-temp\nlast_verified: 2026-12-24\nverified_against: ' + '0'.repeat(40) + '\n---\n\n# Review\n',
    0o644,
  );
  execFileSync('git', ['init', '-q'], { cwd: projectDir, stdio: 'pipe' });
  execFileSync('git', ['-c', 'user.email=temp@example.invalid', '-c', 'user.name=Temp User', 'add', '.'], { cwd: projectDir, stdio: 'pipe' });
  execFileSync('git', ['-c', 'user.email=temp@example.invalid', '-c', 'user.name=Temp User', 'commit', '-q', '-m', 'fixture'], { cwd: projectDir, stdio: 'pipe' });
  return { root, projectDir };
}

function hashTree(root) {
  const rows = [];
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(root, abs).split(path.sep).join('/');
      if (entry.isSymbolicLink()) {
        rows.push(rel + ' -> ' + fs.readlinkSync(abs));
      } else if (entry.isDirectory()) {
        rows.push(rel + '/');
        walk(abs);
      } else if (entry.isFile()) {
        rows.push(rel + ' ' + sha256(fs.readFileSync(abs)));
      }
    }
  };
  walk(root);
  return sha256(rows.join('\n'));
}

test('integration: real node src/cli.ts progress --json on a temp git repo returns a projection and writes zero bytes', async () => {
  const { projectDir } = makeTempRepo();
  const config = inspectProgressConfig({ projectDir, cliEntry: realCli });
  assert.equal(config.safe, true, 'real repository cli.ts must pass path safety checks');
  const before = hashTree(projectDir);
  const service = createProgressService({ projectDir, cliEntry: realCli, timeoutMs: 60000 });
  const result = await service.getProgress(ownerCaller(), { reviewScope: 'all', reviewLimit: 5 });
  assert.equal(result.ok, true, 'real CLI progress call must succeed');
  assert.equal(result.status, 200);
  const view = result.progress;
  assert.equal(view.available, true);
  assert.equal(view.plan.state, 'known');
  assert.equal(view.plan.source, 'auto-plan');
  assert.equal(view.plan.planPath, 'docs/engineering/plans/next-phase-20261224/README.md');
  assert.equal(view.summary.plannedCount, 1);
  assert.equal(view.summary.completedCount, 1);
  assert.equal(view.current.length, 0);
  assert.equal(view.next.length, 0);
  assert.equal(view.reviews.recent.length, 1);
  assert.equal(view.reviews.recent[0].subjectId, 'PF-TEMP-01');
  assert.equal(view.reviews.passRate.state, 'known');
  assert.equal(view.reviews.passRate.percent, 100);
  assert.match(view.asOfShort, /^[0-9a-f]{12}$/);
  const serialized = JSON.stringify(view);
  assert.equal(serialized.includes(projectDir), false);
  assert.equal(serialized.includes(repoRoot), false);
  const planned = await service.getProgress(ownerCaller(), { reviewScope: 'plan', reviewLimit: 1 });
  assert.equal(planned.ok, true);
  assert.equal(planned.progress.reviews.scope, 'plan');
  const after = hashTree(projectDir);
  assert.equal(after, before, 'project directory SHA-256 must be unchanged (zero writes)');
});

test('V2: redactAbsolutePaths masks absolute POSIX and drive paths but never mangles relative source paths', () => {
  const report = sampleReport();
  report.current[0].title = '修复 src/core/scheduler.ts 与 /Users/secret/project/file.ts';
  delete report.current[0].displayTitle;
  report.diagnostics = [
    {
      code: 'PATH',
      message: 'see /Users/secret/file.ts, （/Applications/DSH-NEXT.app/a.ts）, C:\\Users\\secret\\a.ts and src/core/scheduler.ts',
    },
  ];
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.match(view.current[0].title, /src\/core\/scheduler\.ts/);
  assert.equal(view.current[0].title.includes('src[path]'), false);
  assert.match(view.current[0].title, /\[path\]/);
  const msg = view.diagnostics[0].message;
  assert.match(msg, /src\/core\/scheduler\.ts/);
  assert.equal(msg.includes('src[path]'), false);
  assert.equal(msg.includes('/Users/secret'), false);
  assert.equal(msg.includes('C:\\Users\\secret'), false);
  assert.match(msg, /\[path\]/);
  const report2 = sampleReport();
  report2.current[0].role = 'dsh-pf-route-config/client.js';
  const view2 = projectProgressForPanel(report2, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view2.current[0].role, 'dsh-pf-route-config/client.js');
});

test('V2/F-01: spaced POSIX absolute paths in brackets and quotes are fully redacted with delimiters kept', () => {
  const report = sampleReport();
  report.diagnostics = [
    { code: 'BRACKET-FULL', message: '（/Applications/DSH NEXT.app/Contents/Resources/app.asar）' },
    { code: 'BRACKET-ASCII', message: '(/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT)' },
    { code: 'QUOTE-DOUBLE', message: '"/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"' },
    { code: 'QUOTE-SINGLE', message: "'/Users/alice/My Projects/App V2/index.js'" },
    { code: 'QUOTE-BACKTICK', message: '`/Users/alice/Application Support/DSH NEXT/cfg.json`' },
  ];
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  const messages = view.diagnostics.map((item) => item.message);
  assert.deepEqual(messages, ['（[path]）', '([path])', '"[path]"', "'[path]'", '`[path]`']);
  assert.equal(messages[0], '（[path]）');
  assert.equal(messages[0].includes('NEXT.app'), false);
  assert.equal(messages[0].includes('app.asar'), false);
  assert.equal(JSON.stringify(view).includes('DSH NEXT.app'), false);
  assert.equal(JSON.stringify(view).includes('/Users/alice'), false);
});

test('V2/F-01: unquoted spaced absolute paths redact fully without swallowing punctuation, prose, or relative paths', () => {
  const report = sampleReport();
  const suffix = 'x'.repeat(40);
  report.diagnostics = [
    { code: 'UNQ-1', message: 'failed at /Applications/DSH NEXT.app/Contents/Resources/app.asar, retry' },
    { code: 'UNQ-2', message: '路径 /Users/alice/My Projects/app/src/cli.ts。请检查' },
    { code: 'UNQ-3', message: '修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts' },
    { code: 'UNQ-4', message: 'see /Users/alice/My Folder/file.ts and src/core/scheduler.ts' },
    { code: 'UNQ-5', message: 'see /Users/secret/file.ts and src/core/scheduler.ts' },
    { code: 'UNQ-6', message: 'failed at /Users/someone/private/secret/project/src/cli.ts ' + suffix },
    { code: 'WIN-1', message: 'C:\\Users\\secret\\a.ts and src/core/scheduler.ts' },
    { code: 'REL-1', message: 'src/core/scheduler.ts' },
    { code: 'REL-2', message: 'dsh-pf-route-config/client.js' },
    { code: 'REL-3', message: 'docs/engineering/tasks/T1.task.json' },
  ];
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  const messages = view.diagnostics.map((item) => item.message);
  assert.deepEqual(messages, [
    'failed at [path], retry',
    '路径 [path]。请检查',
    '修复 [path] 与 src/core/scheduler.ts',
    'see [path] and src/core/scheduler.ts',
    'see [path] and src/core/scheduler.ts',
    'failed at [path] ' + suffix,
    '[path] and src/core/scheduler.ts',
    'src/core/scheduler.ts',
    'dsh-pf-route-config/client.js',
    'docs/engineering/tasks/T1.task.json',
  ]);
  assert.equal(messages.some((message) => message.includes('src[path]')), false);
});

test('V2/F-01: spaced-path redaction covers titles, display titles, review and audit titles, and diagnostics', () => {
  const report = sampleReport();
  report.current[0].title = '修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts';
  report.current[0].displayTitle = '（/Applications/DSH NEXT.app/Contents/Resources/app.asar）';
  report.next[0].title = '任务 (/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT)';
  report.next[0].displayTitle = '任务 "/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"';
  report.reviews.recent[0].title = '审查 /Users/alice/My Projects/App V2/index.js';
  report.reviews.recent[0].displayTitle = "审查 '/Users/alice/My Projects/App V2/index.js'";
  report.reviews.unadoptedAuditReceipts[0].title = '审计 /Applications/DSH NEXT.app/Contents/Resources/app.asar';
  report.reviews.unadoptedAuditReceipts[0].displayTitle = '审计 "（/Applications/DSH NEXT.app/Contents/Resources/app.asar）"';
  report.diagnostics = [{ code: 'PATH', message: 'failed at /Applications/DSH NEXT.app/Contents/Resources/app.asar, retry' }];
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view.current[0].title, '修复 [path] 与 src/core/scheduler.ts');
  assert.equal(view.current[0].displayTitle, '（[path]）');
  assert.equal(view.next[0].title, '任务 ([path])');
  assert.equal(view.next[0].displayTitle, '任务 "[path]"');
  assert.equal(view.reviews.recent[0].title, '审查 [path]');
  assert.equal(view.reviews.recent[0].displayTitle, "审查 '[path]'");
  assert.equal(view.reviews.unadoptedAuditReceipts[0].title, '审计 [path]');
  assert.equal(view.reviews.unadoptedAuditReceipts[0].displayTitle, '审计 "（[path]）"');
  assert.equal(view.diagnostics[0].message, 'failed at [path], retry');
  const serialized = JSON.stringify(view);
  assert.equal(serialized.includes('DSH NEXT.app'), false);
  assert.equal(serialized.includes('/Users/alice'), false);
  assert.equal(serialized.includes('My Projects'), false);
  assert.equal(serialized.includes('app.asar'), false);
});

test('V2/F-01: spaced-path redaction completes linearly on pathological whitespace and slash input', () => {
  const report = sampleReport();
  const pathological = 'see /a' + ' '.repeat(4000) + 'x; see ' + '/a '.repeat(4000) + 'x; see ' + '/'.repeat(4000) + 'x';
  report.diagnostics = [{ code: 'PATH', message: pathological }];
  const started = performance.now();
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 50, 'pathological redaction must finish in < 50ms, took ' + elapsed.toFixed(2) + 'ms');
  assert.ok(view.diagnostics[0].message.startsWith('see [path]'));
  assert.equal(view.diagnostics[0].message.includes('/a'), false);
});

test('V2: formatDisplayTitle fallback mirrors core title cleaning and is exported', () => {
  assert.equal(formatDisplayTitle('离线调度器核心（src/core/scheduler.ts & scheduler-router.ts）', 'T-1'), '离线调度器核心');
  assert.equal(formatDisplayTitle('审计（只读审计）', 'T-2'), '审计（只读审计）');
  assert.equal(formatDisplayTitle('T-3 · 标题', 'T-3'), '标题');
  assert.equal(formatDisplayTitle('Task Brief - T-4 - 标题', 'T-4'), '标题');
  assert.equal(formatDisplayTitle('', 'T-5'), 'T-5');
  assert.equal(Array.from(formatDisplayTitle('长'.repeat(120), 'T-6')).length, 100);
});

test('V2: projectProgressForPanel falls back to formatDisplayTitle when displayTitle is absent', () => {
  const report = sampleReport();
  delete report.current[0].displayTitle;
  report.current[0].title = '任务核心（src/core/a.ts）';
  delete report.next[0].displayTitle;
  report.next[0].title = '下一项（docs/plan.md）';
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view.current[0].displayTitle, '任务核心');
  assert.equal(view.next[0].displayTitle, '下一项');
});

test('V2: createProgressService defaults reviewScope to plan and reviewLimit to 5', async () => {
  const { calls, service } = fakeService(sampleReport());
  const result = await service.getProgress(ownerCaller(), {});
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args.includes('--review-scope=plan'));
  assert.ok(calls[0].args.includes('--review-limit=5'));
  assert.ok(calls[0].args.includes('--now=2026-12-24T01:02:03.000Z'));
});

test('V2: optional scheduler state dir is validated; valid adds --sched-state-dir, unsafe returns 503 without runner', async () => {
  const cfg = makeConfig();
  const schedDir = path.join(cfg.root, 'sched');
  fs.mkdirSync(schedDir, { mode: 0o700 });
  fs.chmodSync(schedDir, 0o700);
  const calls = [];
  const service = createProgressService({
    projectDir: cfg.projectDir,
    cliEntry: cfg.cliEntry,
    schedStateDir: schedDir,
    now: () => Date.parse('2026-12-24T01:02:03.000Z'),
    _execRunner: async (_nodeBin, args) => {
      calls.push(args);
      return { exitCode: 0, stdout: JSON.stringify(sampleReport()), stderr: '' };
    },
  });
  const ok = await service.getProgress(ownerCaller(), {});
  assert.equal(ok.ok, true);
  assert.ok(calls[0].includes('--sched-state-dir=' + schedDir));
  let unsafeCalls = 0;
  const unsafe = createProgressService({
    projectDir: cfg.projectDir,
    cliEntry: cfg.cliEntry,
    schedStateDir: 'relative/sched',
    _execRunner: async () => {
      unsafeCalls += 1;
      return { exitCode: 0, stdout: '{}', stderr: '' };
    },
  });
  const bad = await unsafe.getProgress(ownerCaller(), {});
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 503);
  assert.equal(bad.code, 'PROGRESS_SCHED_DIR_UNSAFE');
  assert.equal(unsafeCalls, 0);
});

test('V2: sample projection exposes unadoptedTotalCount and enriched role/task status without raw-only fields', () => {
  const report = sampleReport();
  report.reviews.recent[0].rawText = 'must not leak';
  report.reviews.unadoptedAuditReceipts[0].rawText = 'must not leak';
  report.reviews.unadoptedAuditReceipts[0].awaitingLeadAdoption = true;
  const view = projectProgressForPanel(report, { fetchedAt: '2026-12-24T01:02:03.000Z' });
  assert.equal(view.reviews.unadoptedTotalCount, 1);
  assert.equal(view.reviews.recent[0].taskStatus, 'in_progress');
  assert.equal(view.reviews.recent[0].role, 'builder');
  assert.equal(Object.hasOwn(view.reviews.recent[0], 'rawText'), false);
  assert.equal(Object.hasOwn(view.reviews.unadoptedAuditReceipts[0], 'rawText'), false);
  assert.equal(view.reviews.unadoptedAuditReceipts[0].awaitingLeadAdoption, true);
  assert.equal(view.reviews.unadoptedAuditReceipts[0].inPlanScope, true);
});
