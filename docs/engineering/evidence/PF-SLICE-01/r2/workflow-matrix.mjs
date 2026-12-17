import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SLICE_TEMPLATE,
  REPAIR_TEMPLATE,
  render,
  sliceValues,
  querySliceValues,
  repairFindingValues,
  renderRepairDoc,
  checkSliceTemplateText,
  checkRepairTemplateText,
  buildSlicePlan,
  validateRepairDoc,
} from '../../../../../tests/slice-template.test.ts';

const casesPath = fileURLToPath(new URL('./workflow-cases.json', import.meta.url));
const cases = JSON.parse(readFileSync(casesPath, 'utf8'));
const results = [];

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function git(repo, args) {
  const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout, stderr: result.stderr };
}

function record(id, expected, actual, matcher, extra = {}) {
  const matched = matcher instanceof RegExp ? matcher.test(actual.errors.join(' | ')) : matcher;
  results.push({ case: id, expected, actual, expected_matcher: matcher instanceof RegExp ? matcher.source : null, accepted_correctly: matched, ...extra });
}

function sliceDoc(base, overrides = {}) {
  const merged = base !== null && typeof base === 'object' ? { ...base, ...overrides } : { ...overrides };
  return render(SLICE_TEMPLATE, sliceValues(merged));
}

function queryDoc() {
  return render(SLICE_TEMPLATE, querySliceValues(cases.query));
}

// 1. Template clause semantic checks: positive and keyword-preserving material mutations.
record('T01-slice-template-positive', 'accept', { ok: checkSliceTemplateText(SLICE_TEMPLATE).length === 0, errors: checkSliceTemplateText(SLICE_TEMPLATE) }, (v) => v, {});
results[results.length - 1].accepted_correctly = results[results.length - 1].actual.ok === true;
record('T02-repair-template-positive', 'accept', { ok: checkRepairTemplateText(REPAIR_TEMPLATE).length === 0, errors: checkRepairTemplateText(REPAIR_TEMPLATE) }, (v) => v, {});
results[results.length - 1].accepted_correctly = results[results.length - 1].actual.ok === true;
for (const mutation of cases.templateMutations) {
  const inSlice = SLICE_TEMPLATE.includes(mutation.old);
  const inRepair = REPAIR_TEMPLATE.includes(mutation.old);
  const source = inSlice ? SLICE_TEMPLATE : REPAIR_TEMPLATE;
  const checker = inSlice ? checkSliceTemplateText : checkRepairTemplateText;
  if (!inSlice && !inRepair) {
    record(`T-mutation-${mutation.key}`, 'reject', { ok: false, errors: ['mutation anchor missing'] }, /mutation anchor missing/, {});
    continue;
  }
  const mutated = source.split(mutation.old).join(mutation.next);
  const errors = checker(mutated);
  const matched = errors.some((error) => error.includes(mutation.key));
  results.push({ case: `T-mutation-${mutation.key}`, expected: 'reject', actual: { ok: errors.length === 0, errors }, expected_matcher: mutation.key, accepted_correctly: errors.length > 0 && matched });
}

// 2. Slice plan: queue -> publish serial writer and independent read-only query.
const queue = sliceDoc(cases.queue);
const publish = sliceDoc(cases.publish);
const query = queryDoc();
const plan = buildSlicePlan([publish, queue, query]);
record(
  'W01-workflow-queue-before-publish',
  'accept with queue before publish and parallel query',
  { ok: plan.ok && JSON.stringify(plan.writers[0]?.slices) === JSON.stringify(['WF-Z-queue', 'WF-A-publish']) && JSON.stringify(plan.parallelQueries) === JSON.stringify(['WF-QUERY-audit']), errors: plan.errors, writers: plan.writers, parallelQueries: plan.parallelQueries },
  /^$/,
  {},
);
results[results.length - 1].accepted_correctly = results[results.length - 1].actual.ok === true;

// 3. Adverse workflow / repair filled Markdown examples.
const twoWriters = buildSlicePlan([
  sliceDoc(cases.queue),
  sliceDoc(cases.queue, { id: 'WF-A-publish', dependencies: 'WF-Z-queue', criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify-2 | 串行 | WF-Z-queue |' }),
  query,
]);
record('N01-same-critical-section-two-writers', 'reject', twoWriters, /同一临界区不得分给多个写者/);

const missingDep = buildSlicePlan([
  sliceDoc(cases.queue),
  sliceDoc(cases.publish, { dependencies: 'WF-MISSING', criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-MISSING |' }),
  query,
]);
record('N02-missing-frozen-dependency', 'reject', missingDep, /依赖必须是已存在或已冻结的切片\/任务：WF-MISSING/);

const futureDep = buildSlicePlan([
  sliceDoc(cases.queue),
  sliceDoc(cases.publish, { dependencies: '未来依赖 WF-FUTURE', criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | 无 |' }),
  query,
]);
record('N03-future-dependency', 'reject', futureDep, /依赖不得填写未来、未创建或未冻结的引用/);

const sharedStateQuery = buildSlicePlan([
  sliceDoc(cases.queue, { parallelQueryRows: '| WF-QUERY-audit | 读取目录 | 只读、无写入、共享写者的可变状态 | CS-notify-workflow | W-notify |' }),
  query,
]);
record('N04-query-shared-mutable-state', 'reject', sharedStateQuery, /只读查询不得共享写者的可变状态/);

const wrongCsQuery = buildSlicePlan([
  sliceDoc(cases.queue, { parallelQueryRows: '| WF-QUERY-audit | 读取目录 | 只读、无写入、不共享写者的可变状态 | OTHER-CS | W-notify |' }),
  query,
]);
record('N05-query-wrong-untouched-critical-section', 'reject', wrongCsQuery, /不触碰的临界区 必须等于所并行写者的临界区/);

const unverifiedClaim = validateRepairDoc(
  renderRepairDoc(
    { pendingImpact: '无', pendingConditions: '无', unverified: '无' },
    [repairFindingValues({ impactRows: '| 实际业务模块回归 | 否 | 无 | 无 | 未执行：已验证 |' })],
  ),
);
record('N06-unexecuted-claimed-verified', 'reject', unverifiedClaim, /未执行的影响面必须明确标注 待验，不得写成已验证/);

const noEvidenceClaim = validateRepairDoc(
  renderRepairDoc({}, [repairFindingValues({ impactRows: '| 实际业务模块回归 | 否 | node check.mjs workflow.json | 无 | 已执行：exit 0 |' })]),
);
record('N07-executed-without-evidence-original', 'reject', noEvidenceClaim, /影响面声称已执行但缺少真实证据原件/);

// 4. Real synthetic before/after commits: same check on both snapshots, real originals/hashes/diff.
const repo = mkdtempSync(join(tmpdir(), 'pf-slice-r2-matrix-'));
let repoResult;
try {
  execFileSync('git', ['init', '-q'], { cwd: repo });
  execFileSync('git', ['config', 'user.name', 'PF Matrix Fixture'], { cwd: repo });
  execFileSync('git', ['config', 'user.email', 'fixture@example.invalid'], { cwd: repo });
  writeFileSync(join(repo, 'check.mjs'), cases.syntheticWorkflow.checkScript, 'utf8');
  writeFileSync(join(repo, 'workflow.json'), cases.syntheticWorkflow.beforeWorkflow, 'utf8');
  writeFileSync(join(repo, 'directory.json'), cases.syntheticWorkflow.beforeDirectory, 'utf8');
  execFileSync('git', ['add', '-A'], { cwd: repo });
  execFileSync('git', ['commit', '-qm', 'before synthetic workflow fix'], { cwd: repo });
  const beforeCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  writeFileSync(join(repo, 'workflow.json'), cases.syntheticWorkflow.afterWorkflow, 'utf8');
  writeFileSync(join(repo, 'directory.json'), cases.syntheticWorkflow.afterDirectory, 'utf8');
  execFileSync('git', ['add', '-A'], { cwd: repo });
  execFileSync('git', ['commit', '-qm', 'after synthetic workflow fix'], { cwd: repo });
  const afterCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();

  const beforeDir = mkdtempSync(join(repo, '.before-'));
  const afterDir = mkdtempSync(join(repo, '.after-'));
  for (const [dir, commit] of [
    [beforeDir, beforeCommit],
    [afterDir, afterCommit],
  ]) {
    for (const name of ['check.mjs', 'workflow.json', 'directory.json']) {
      writeFileSync(join(dir, name), git(repo, ['show', `${commit}:${name}`]).stdout, 'utf8');
    }
  }
  const run = (dir, file) => {
    const res = spawnSync(process.execPath, ['check.mjs', file], { cwd: dir, encoding: 'utf8' });
    return { status: res.status ?? 1, output: `${res.stderr}${res.stdout}` };
  };
  const wfBefore = run(beforeDir, 'workflow.json');
  const wfAfter = run(afterDir, 'workflow.json');
  const dirBefore = run(beforeDir, 'directory.json');
  const dirAfter = run(afterDir, 'directory.json');
  writeFileSync(join(repo, 'before-workflow.log'), wfBefore.output, 'utf8');
  writeFileSync(join(repo, 'after-workflow.log'), wfAfter.output, 'utf8');
  writeFileSync(join(repo, 'before-directory.log'), dirBefore.output, 'utf8');
  writeFileSync(join(repo, 'after-directory.log'), dirAfter.output, 'utf8');
  writeFileSync(join(repo, 'impact.log'), 'synthetic workflow and directory checks passed after fix\n', 'utf8');
  const workflowLine = git(repo, ['show', `${beforeCommit}:workflow.json`]).stdout.split('\n').findIndex((line) => line.includes('"publish"')) + 1;
  const directoryLine = git(repo, ['show', `${beforeCommit}:directory.json`]).stdout.split('\n').findIndex((line) => line.includes('"label"')) + 1;
  const finding1 = repairFindingValues({
    findingId: '01',
    originalFinding: 'F-WF01：草稿可直接发布（合成通知流程）',
    beforeRef: `${beforeCommit}:workflow.json:${workflowLine}`,
    beforeArtifact: 'before-workflow.log',
    beforeSha256: sha256File(join(repo, 'before-workflow.log')),
    afterRef: `${afterCommit}:workflow.json:${workflowLine}`,
    afterArtifact: 'after-workflow.log',
    afterSha256: sha256File(join(repo, 'after-workflow.log')),
    changedFiles: '`workflow.json`',
    allowedChangeLines: `workflow.json:${workflowLine}-${workflowLine}`,
    actualDiffExcerpt: 'workflow.json publish 字段由 draft 改为 queued',
    beforeCommand: 'node check.mjs workflow.json',
    beforeExit: String(wfBefore.status),
    beforeOutput: wfBefore.output.trim(),
    afterCommand: 'node check.mjs workflow.json',
    afterExit: String(wfAfter.status),
    afterOutput: wfAfter.output.trim(),
    recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 导出快照后运行 node check.mjs workflow.json（预期 exit 1）；修复后：git show ${afterCommit}:workflow.json 导出快照后运行同一命令（预期 exit 0）`,
    impactRows:
      '| 行为切片检查 | 是 | node check.mjs workflow.json | impact.log | 已执行：exit 0 |\n| 目录本地化回归 | 否 | 后续任务执行 | 无 | 未执行：待验 |',
    residualImpact: '目录本地化与实际业务模块回归未执行，继续保持待验',
  });
  const finding2 = repairFindingValues({
    findingId: '02',
    findingTitle: '目录标签未本地化',
    originalFinding: 'F-WF02：目录标签仍是旧布局（合成通知流程）',
    beforeRef: `${beforeCommit}:directory.json:${directoryLine}`,
    beforeArtifact: 'before-directory.log',
    beforeSha256: sha256File(join(repo, 'before-directory.log')),
    afterRef: `${afterCommit}:directory.json:${directoryLine}`,
    afterArtifact: 'after-directory.log',
    afterSha256: sha256File(join(repo, 'after-directory.log')),
    changedFiles: '`directory.json`',
    allowedChangeLines: `directory.json:${directoryLine}-${directoryLine}`,
    actualDiffExcerpt: 'directory.json label 字段由 r1 改为 r2',
    fixSummary: '将目录标签改为 r2，仅改 label 一行',
    beforeCommand: 'node check.mjs directory.json',
    beforeExit: String(dirBefore.status),
    beforeOutput: dirBefore.output.trim(),
    afterCommand: 'node check.mjs directory.json',
    afterExit: String(dirAfter.status),
    afterOutput: dirAfter.output.trim(),
    recheckSteps: `修复前：git show ${beforeCommit}:directory.json 导出快照后运行 node check.mjs directory.json（预期 exit 1）；修复后：git show ${afterCommit}:directory.json 导出快照后运行同一命令（预期 exit 0）`,
    impactRows:
      '| 目录本地化检查 | 是 | node check.mjs directory.json | impact.log | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 后续任务执行 | 无 | 未执行：待验 |',
    residualImpact: '实际业务模块回归未执行，继续保持待验',
  });
  const doc = renderRepairDoc(
    {
      baseCommit: beforeCommit,
      afterCommit,
      allowedPaths: '`workflow.json`、`directory.json`',
      pendingImpact: '目录本地化回归、实际业务模块回归',
      pendingConditions: '后续依赖任务执行回归并通过独立验收',
      unverified: '目录本地化回归与实际业务模块回归未执行，保持待验',
    },
    [finding1, finding2],
  );
  const validation = validateRepairDoc(doc, { repo });
  repoResult = {
    ok: validation.ok && wfBefore.status === 1 && wfAfter.status === 0 && dirBefore.status === 1 && dirAfter.status === 0,
    errors: validation.errors,
    beforeCommit,
    afterCommit,
    workflowExit: [wfBefore.status, wfAfter.status],
    directoryExit: [dirBefore.status, dirAfter.status],
    beforeWorkflowSha256: sha256File(join(repo, 'before-workflow.log')),
    afterWorkflowSha256: sha256File(join(repo, 'after-workflow.log')),
    beforeDirectorySha256: sha256File(join(repo, 'before-directory.log')),
    afterDirectorySha256: sha256File(join(repo, 'after-directory.log')),
    findings: validation.findings.length,
    pendingSurfaces: validation.pendingSurfaces,
  };
  record('P01-real-before-after-two-findings', 'accept with locatable originals/hashes/exit codes', repoResult, /^$/, {});
  results[results.length - 1].accepted_correctly = repoResult.ok === true;

  // F05 adverse: same allowed file with an unrelated line change.
  writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued",\n  "label": "draft"\n}\n', 'utf8');
  execFileSync('git', ['add', 'workflow.json'], { cwd: repo });
  execFileSync('git', ['commit', '-qm', 'unrelated same-file line'], { cwd: repo });
  const unrelatedCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  const unrelatedFinding = repairFindingValues({
    findingId: '01',
    originalFinding: 'F-WF01：草稿可直接发布（合成通知流程）',
    beforeRef: `${beforeCommit}:workflow.json:${workflowLine}`,
    beforeArtifact: 'before-workflow.log',
    beforeSha256: sha256File(join(repo, 'before-workflow.log')),
    afterRef: `${unrelatedCommit}:workflow.json:${workflowLine}`,
    afterArtifact: 'after-workflow.log',
    afterSha256: sha256File(join(repo, 'after-workflow.log')),
    changedFiles: '`workflow.json`',
    allowedChangeLines: `workflow.json:${workflowLine}-${workflowLine}`,
    actualDiffExcerpt: 'workflow.json publish 字段由 draft 改为 queued（未声明 label 改动）',
    beforeCommand: 'node check.mjs workflow.json',
    beforeExit: '1',
    beforeOutput: wfBefore.output.trim(),
    afterCommand: 'node check.mjs workflow.json',
    afterExit: '0',
    afterOutput: wfAfter.output.trim(),
    recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 后运行 node check.mjs workflow.json（预期 exit 1）；修复后：git show ${unrelatedCommit}:workflow.json 后运行同一命令（预期 exit 0）`,
    impactRows: '| 行为切片检查 | 是 | node check.mjs workflow.json | impact.log | 已执行：exit 0 |',
  });
  const unrelatedDoc = renderRepairDoc({ baseCommit: beforeCommit, afterCommit: unrelatedCommit, allowedPaths: '`workflow.json`' }, [unrelatedFinding]);
  const unrelatedValidation = validateRepairDoc(unrelatedDoc, { repo });
  record('N08-same-file-unrelated-change', 'reject', unrelatedValidation, /本 finding 的实际 diff 超出允许变更行：workflow\.json:\d+/);
} finally {
  rmSync(repo, { recursive: true, force: true });
}

const summary = {
  schema: 'pf-slice-r2-workflow-matrix.v1',
  cases: results.length,
  accepted_as_expected: results.filter((item) => item.accepted_correctly).length,
  all_accepted_as_expected: results.every((item) => item.accepted_correctly),
  cases_sha256: sha256File(casesPath),
};
for (const item of results) console.log(JSON.stringify(item));
console.log(JSON.stringify(summary));
process.exit(summary.all_accepted_as_expected ? 0 : 1);
