import test from 'node:test';
import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { validateTaskFile } from '../src/commands/task.ts';
import { checkReturn } from '../src/commands/check-return.ts';
import { checkReceiptText, parseReceiptTaskSpec } from '../src/core/receipt-helper.ts';
import { DELIVERY_GIT_SCOPE_NOTE, parseGitDiffCheckOutput } from '../src/core/delivery-check.ts';
import type { DeliveryCheckReport } from '../src/core/delivery-check.ts';
import { DELIVERY_USAGE, runDelivery, runDeliveryCheck } from '../src/commands/delivery-check.ts';
import type { DeliveryCheckOptions, DeliveryCheckRunResult } from '../src/commands/delivery-check.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMMAND_URL = pathToFileURL(join(REPO_ROOT, 'src/commands/delivery-check.ts')).href;
const RUNNER_DIR = mkdtempSync(join(tmpdir(), 'pf-delivery-check-runner-'));
const RUNNER = join(RUNNER_DIR, 'run.mjs');
writeFileSync(RUNNER, [
  'import { runDelivery } from ' + JSON.stringify(COMMAND_URL) + ';',
  'process.exitCode = runDelivery(process.argv.slice(2));',
  '',
].join('\n'));
process.on('exit', () => {
  rmSync(RUNNER_DIR, { recursive: true, force: true });
});

const DEFAULT_SECTION_ORDER = [
  '一句话结果',
  '变更文件',
  '逐条判据结论',
  '验证证据',
  '未验证',
  '自决记录',
  '需要人工复核',
  '需要决定',
  '经验系统交付检查',
  '本次发现',
] as const;

const SECTION_CONTENT: Record<string, string> = {
  '一句话结果': '交付检查临时夹具完成，等待复核。',
  '变更文件': '- `src/allowed.ts`',
  '逐条判据结论': '| Criterion | Verdict | Evidence |\n|---|---|---|\n| C1 | passed | fixture |\n| C2 | passed | fixture |',
  '验证证据': 'node --test 先红 exit 1，后绿 exit 0。',
  '未验证': '无',
  '自决记录': '无',
  '需要人工复核': '无',
  '需要决定': '无',
  '经验系统交付检查': 'fixture experience record adopted.',
  '本次发现': '无新增',
};

interface RunOutput {
  status: number;
  stdout: string;
  stderr: string;
}

function spawnRunner(args: string[], options: { env?: NodeJS.ProcessEnv } = {}): RunOutput {
  const result = spawnSync(process.execPath, [RUNNER, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: options.env ?? process.env,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  assert.equal(typeof result.status, 'number', 'runner should exit normally: ' + String(result.stderr));
  return { status: result.status as number, stdout: result.stdout, stderr: result.stderr };
}

function parseJsonError(output: RunOutput): Record<string, any> {
  assert.equal(output.status, 2);
  assert.equal(output.stderr, '');
  const trimmed = output.stdout.trimEnd();
  assert.equal(trimmed.split('\n').length, 1, 'JSON error must be one line');
  assert.ok(output.stdout.endsWith('\n'), 'JSON error must end with a newline');
  const parsed = JSON.parse(trimmed) as Record<string, any>;
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.command, 'delivery-check');
  assert.equal(typeof parsed.error?.code, 'string');
  assert.notEqual(parsed.error.code, '');
  assert.equal(typeof parsed.error?.message, 'string');
  assert.notEqual(parsed.error.message, '');
  return parsed;
}

function gitRaw(dir: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function gitMust(dir: string, args: string[]): string {
  const result = gitRaw(dir, args);
  if (result.status !== 0) {
    throw new Error('git ' + args.join(' ') + ' failed: ' + result.stderr);
  }
  return result.stdout;
}

function writeRepoFile(dir: string, relativePath: string, content: string | Buffer): void {
  const target = join(dir, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function commitAll(dir: string, message: string): string {
  gitMust(dir, ['add', '-A']);
  gitMust(dir, [
    '-c',
    'core.hooksPath=' + join(dir, '.git', 'no-hooks'),
    '-c',
    'commit.gpgsign=false',
    '-c', 'maintenance.auto=false',
    '-c', 'maintenance.autoDetach=false',
    '-c', 'gc.auto=0',
    'commit',
    '-q',
    '-m',
    message,
  ]);
  return gitMust(dir, ['rev-parse', 'HEAD']).trim();
}

function buildReceipt(verifiedAgainst: string, order: readonly string[] = DEFAULT_SECTION_ORDER): string {
  const lines = [
    '---',
    'title: 交付夹具 T-DELIVERY',
    'doc_type: delivery_receipt',
    'status: READY_FOR_REVIEW',
    'owner: builder-fixture',
    'last_verified: 2026-12-23',
    'verified_against: ' + verifiedAgainst,
    '---',
    '',
  ];
  for (const title of order) {
    lines.push('## ' + title, SECTION_CONTENT[title], '');
  }
  return lines.join('\n');
}

function sectionSpan(text: string, title: string): { start: number; end: number } {
  const marker = '## ' + title + '\n';
  const start = text.indexOf(marker);
  if (start < 0) throw new Error('missing fixture section: ' + title);
  const next = text.indexOf('\n## ', start + marker.length);
  const end = next < 0 ? text.length : next + 1;
  return { start, end };
}

function replaceSectionContent(text: string, title: string, content: string): string {
  const span = sectionSpan(text, title);
  const replacement = '## ' + title + '\n' + content + '\n';
  return text.slice(0, span.start) + replacement + text.slice(span.end);
}

function swapSections(text: string, a: string, b: string): string {
  const sa = sectionSpan(text, a);
  const sb = sectionSpan(text, b);
  assert.ok(sa.start < sb.start, 'fixture helper expects a before b');
  const blockA = text.slice(sa.start, sa.end);
  const blockB = text.slice(sb.start, sb.end);
  return text.slice(0, sa.start) + blockB + text.slice(sa.end, sb.start) + blockA + text.slice(sb.end);
}

function withoutFrontMatter(text: string): string {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

type TaskRecord = Record<string, any>;

function defaultTask(dir: string, head: string): TaskRecord {
  return {
    id: 'T-DELIVERY',
    title: 'Delivery check fixture',
    plan_version: 1,
    role: 'builder',
    owner: 'builder-fixture',
    reviewer: 'lead',
    risk: 'L2',
    review_level: 'L2',
    read_only: false,
    repo: { path: dir, head, branch: 'main' },
    objective: 'Exercise delivery check mechanically without network or models.',
    dependencies: [],
    required_reading: [],
    allowed_paths: [
      'src/allowed.ts',
      'src/extra.ts',
      'docs/guide.md',
      'docs/engineering/evidence/T-DELIVERY/**',
      'docs/engineering/tasks/交付-T-DELIVERY.md',
    ],
    forbidden_paths: ['.git/**', 'src/forbidden.ts', 'docs/engineering/tasks/T-DELIVERY.task.json'],
    criteria: [
      { id: 'C1', statement: 'first fixture criterion', evidence: 'docs/engineering/evidence/T-DELIVERY/C1.md' },
      { id: 'C2', statement: 'second fixture criterion', evidence: 'docs/engineering/evidence/T-DELIVERY/C2.md' },
    ],
    non_goals: [],
    red_lines: [],
    self_check: {},
    experience: { note: 'fixture experience record' },
    doc_impact: { note: 'fixture has no required document update' },
    output_schema: {
      sections: [...DEFAULT_SECTION_ORDER],
      columns: ['Criterion', 'Verdict', 'Evidence'],
    },
  };
}

interface FixtureOptions {
  taskMutator?: (task: TaskRecord) => void;
  receiptMutator?: (text: string) => string;
}

interface Fixture {
  dir: string;
  base: string;
  taskPath: string;
  receiptPath: string;
  git: (args: string[]) => { status: number | null; stdout: string; stderr: string };
  write: (relativePath: string, content: string | Buffer) => void;
  snapshot: () => Record<string, string>;
  status: () => string;
}

function makeFixture(t: TestContext, options: FixtureOptions = {}): Fixture {
  const dir = mkdtempSync(join(tmpdir(), 'pf-delivery-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  gitMust(dir, ['init', '-q', '-b', 'main']);
  gitMust(dir, ['config', 'user.name', 'Delivery Check Test']);
  gitMust(dir, ['config', 'user.email', 'delivery-check@example.invalid']);
  gitMust(dir, ['config', 'commit.gpgsign', 'false']);
  gitMust(dir, ['config', 'core.quotePath', 'false']);
  gitMust(dir, ['config', 'maintenance.auto', 'false']);
  gitMust(dir, ['config', 'maintenance.autoDetach', 'false']);
  gitMust(dir, ['config', 'gc.auto', '0']);

  writeRepoFile(dir, 'src/allowed.ts', 'export const allowed = 1;\n');
  writeRepoFile(dir, 'src/extra.ts', 'export const extra = 1;\n');
  writeRepoFile(dir, 'src/forbidden.ts', 'export const forbidden = 1;\n');
  writeRepoFile(dir, 'docs/guide.md', '# Guide\n\nInitial guide.\n');
  const headA = commitAll(dir, 'fixture initial files');

  const task = defaultTask(dir, headA);
  if (options.taskMutator) options.taskMutator(task);
  const taskRelative = 'docs/engineering/tasks/T-DELIVERY.task.json';
  const taskPath = join(dir, taskRelative);
  writeRepoFile(dir, taskRelative, JSON.stringify(task, null, 2) + '\n');
  const base = commitAll(dir, 'fixture setup');

  writeRepoFile(dir, 'src/allowed.ts', 'export const allowed = 2;\n');
  const receiptRelative = 'docs/engineering/tasks/交付-T-DELIVERY.md';
  const receiptPath = join(dir, receiptRelative);
  let receipt = buildReceipt(headA);
  if (options.receiptMutator) receipt = options.receiptMutator(receipt);
  writeRepoFile(dir, receiptRelative, receipt);

  return {
    dir,
    base,
    taskPath,
    receiptPath,
    git: (args: string[]) => gitRaw(dir, args),
    write: (relativePath: string, content: string | Buffer) => writeRepoFile(dir, relativePath, content),
    snapshot: () => snapshotTree(dir),
    status: () => gitMust(dir, ['status', '--porcelain', '-uall']),
  };
}

function snapshotTree(dir: string): Record<string, string> {
  const entries: Record<string, string> = {};
  const visit = (current: string, relativePrefix: string): void => {
    const children = readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const child of children) {
      const full = join(current, child.name);
      const rel = relativePrefix === '' ? child.name : relativePrefix + '/' + child.name;
      if (child.isDirectory()) {
        visit(full, rel);
      } else if (child.isFile()) {
        entries[rel] = createHash('sha256').update(readFileSync(full)).digest('hex');
      } else {
        entries[rel] = 'non-regular:' + String(child.isSymbolicLink());
      }
    }
  };
  visit(dir, '');
  return entries;
}

function writeOutsideFile(t: TestContext, name: string, data: string | Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-delivery-stdout-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = join(dir, name);
  writeFileSync(target, data);
  return target;
}

function runOptions(f: Fixture, extra: Record<string, string> = {}): DeliveryCheckOptions {
  return { taskPath: f.taskPath, receiptPath: f.receiptPath, base: f.base, dir: f.dir, cwd: REPO_ROOT, ...extra };
}

function reportOf(run: DeliveryCheckRunResult): DeliveryCheckReport {
  if (run.exitCode === 2) {
    assert.fail('unexpected exit 2: ' + JSON.stringify(run.error));
  }
  return (run as { report: DeliveryCheckReport }).report;
}

function assertParity(f: Fixture, extra: { stdoutPath?: string } = {}): DeliveryCheckReport {
  const options = runOptions(f, extra.stdoutPath === undefined ? {} : { stdoutPath: extra.stdoutPath });
  const run = runDeliveryCheck(options);
  const report = reportOf(run);
  assert.notEqual(run.exitCode, 2);

  const directTask = validateTaskFile({ taskPath: f.taskPath, dir: f.dir, cwd: REPO_ROOT });
  assert.deepEqual(report.steps.taskValidate, { ...directTask, status: directTask.ok ? 'passed' : 'failed' });

  const taskText = readFileSync(f.taskPath, 'utf8');
  const spec = parseReceiptTaskSpec(taskText);
  const receiptBytes = readFileSync(f.receiptPath);
  const helperOptions: { receiptBytes: Uint8Array; stdoutBytes?: Uint8Array } = { receiptBytes };
  if (extra.stdoutPath !== undefined) helperOptions.stdoutBytes = readFileSync(extra.stdoutPath);
  const directReceipt = checkReceiptText(spec, receiptBytes.toString('utf8'), helperOptions);
  assert.deepEqual(report.steps.receiptPreflight, {
    ...directReceipt,
    status: directReceipt.ok ? 'passed' : 'failed',
  });

  const directCheckReturn = checkReturn({
    taskPath: f.taskPath,
    receiptPath: f.receiptPath,
    repo: f.dir,
    base: f.base,
  });
  assert.deepEqual(report.steps.checkReturn, {
    ...directCheckReturn.data,
    warnings: directCheckReturn.warnings,
    status: directCheckReturn.data.ok ? 'passed' : 'failed',
  });

  const directGit = gitRaw(f.dir, ['--no-optional-locks', 'diff', '--check', f.base]);
  const directHits = parseGitDiffCheckOutput(directGit.stdout);
  assert.equal(report.steps.gitDiffCheck.exitCode, directGit.status);
  assert.deepEqual(report.steps.gitDiffCheck.hits, directHits);
  assert.equal(report.steps.gitDiffCheck.status, directGit.status === 0 && directHits.length === 0 ? 'passed' : 'failed');
  assert.equal(report.steps.gitDiffCheck.scopeNote, DELIVERY_GIT_SCOPE_NOTE);

  assert.equal(report.ok, run.exitCode === 0);
  return report;
}

function assertExitOne(report: DeliveryCheckReport): void {
  assert.equal(report.ok, false);
}

function stdoutFromFixture(f: Fixture, t: TestContext, content: string = readFileSync(f.receiptPath, 'utf8')): string {
  return writeOutsideFile(t, 'stdout-capture.txt', content);
}

test('C1: frozen exports exist, usage names the boundary, and the core is side-effect free', () => {
  assert.equal(typeof DELIVERY_USAGE, 'string');
  assert.equal(typeof runDelivery, 'function');
  assert.equal(typeof runDeliveryCheck, 'function');
  assert.match(DELIVERY_USAGE, /boundary:\s*"?mechanical-preflight-only"?/);
  assert.match(DELIVERY_USAGE, /独立审计/);
  assert.match(DELIVERY_USAGE, /gate/);
  assert.match(DELIVERY_USAGE, /ACCEPTED/);
  const core = readFileSync(join(REPO_ROOT, 'src/core/delivery-check.ts'), 'utf8');
  assert.doesNotMatch(core, /from\s+['"]node:(?:fs|child_process|net|http|https|dns|tls)/);
  assert.doesNotMatch(core, /\b(?:Date|setTimeout|setInterval|fetch|process)\b/);
});

test('C1: help and -h variants, including after check and the help word, exit 0 with DELIVERY_USAGE', () => {
  for (const args of [['--help'], ['-h'], ['help'], ['check', '--help'], ['check', '-h']]) {
    const output = spawnRunner(args);
    assert.equal(output.status, 0, args.join(' '));
    assert.equal(output.stderr, '', args.join(' '));
    assert.equal(output.stdout, DELIVERY_USAGE + '\n', args.join(' '));
  }
});

test('C1: usage errors are exit 2 JSON envelopes with empty stderr and no stack or fake report', (t) => {
  const f = makeFixture(t);
  const base = ['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base];
  const cases: string[][] = [
    ['--json'],
    ['bogus', '--json'],
    [...base, '--bogus', '--json'],
    [...base, '--task=' + f.taskPath, '--json'],
    [...base, '--json', '--json'],
    [...base, 'stray-positional', '--json'],
    ['check', '--task=', '--receipt=' + f.receiptPath, '--base=' + f.base, '--json'],
    ['check', '--task', '--receipt=' + f.receiptPath, '--base=' + f.base, '--json'],
    ['check', '--task=' + f.taskPath, '--json'],
    [...base, '--json=true'],
  ];
  for (const args of cases) {
    const output = spawnRunner(args);
    const parsed = parseJsonError(output);
    assert.equal(parsed.report, undefined, args.join(' '));
    assert.equal(parsed.steps, undefined, args.join(' '));
    assert.ok(!output.stdout.includes('\n    at '), args.join(' '));
    assert.ok(!output.stderr.includes('    at '), args.join(' '));
    for (const forbidden of ['node:internal', 'at runDelivery', 'at Object.<anonymous>']) {
      assert.ok(!output.stdout.includes(forbidden), args.join(' '));
    }
  }
});

test('C1: human usage errors are exit 2 without stack traces and do not emit JSON', (t) => {
  const f = makeFixture(t);
  const output = spawnRunner(['check', '--task=' + f.taskPath]);
  assert.equal(output.status, 2);
  assert.equal(output.stdout, '');
  assert.notEqual(output.stderr.trim(), '');
  assert.ok(!output.stderr.includes('\n    at '));
  assert.ok(!output.stderr.includes('node:internal'));
  assert.ok(!output.stderr.includes('"schemaVersion"'));
});

test('C1: JSON subprocess success is one valid line, empty stderr, and all four steps reported', (t) => {
  const f = makeFixture(t);
  const output = spawnRunner([
    'check',
    '--task=' + f.taskPath,
    '--receipt=' + f.receiptPath,
    '--base=' + f.base,
    '--dir=' + f.dir,
    '--json',
  ]);
  assert.equal(output.status, 0, output.stderr);
  assert.equal(output.stderr, '');
  const lines = output.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 1);
  assert.ok(output.stdout.endsWith('\n'));
  const report = JSON.parse(lines[0]) as DeliveryCheckReport;
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.ok, true);
  assert.equal(report.command, 'delivery-check');
  assert.equal(report.boundary, 'mechanical-preflight-only');
  assert.equal(report.dir, f.dir);
  assert.equal(report.taskPath, f.taskPath);
  assert.equal(report.receiptPath, f.receiptPath);
  assert.equal(report.base, f.base);
  assert.equal(report.resolvedBase, f.base);
  assert.equal(report.head, f.base);
  assert.equal(report.worktreeDirty, true);
  assert.deepEqual(report.skippedSteps, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.receiptPreflight.ok, true);
  assert.equal(report.steps.receiptPreflight.stdoutCompared, false);
  assert.equal(report.steps.checkReturn.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.exitCode, 0);
  assert.deepEqual(report.steps.gitDiffCheck.hits, []);
});

test('C1: human success output names the boundary and each step without stderr noise', (t) => {
  const f = makeFixture(t);
  const output = spawnRunner([
    'check',
    '--task=' + f.taskPath,
    '--receipt=' + f.receiptPath,
    '--base=' + f.base,
    '--dir=' + f.dir,
  ]);
  assert.equal(output.status, 0, output.stderr);
  assert.equal(output.stderr, '');
  for (const expected of [
    'delivery check: passed',
    'boundary: mechanical-preflight-only',
    'taskValidate: passed',
    'receiptPreflight: passed',
    'checkReturn: passed',
    'gitDiffCheck: passed',
    '独立审计',
  ]) {
    assert.ok(output.stdout.includes(expected), 'missing human output: ' + expected);
  }
});

test('C2/L-001: golden fixture matches standalone validateTaskFile, receipt helper, checkReturn and git', (t) => {
  const f = makeFixture(t);
  const report = assertParity(f);
  assert.equal(report.ok, true);
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.checkReturn.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
  assert.match(report.steps.gitDiffCheck.scopeNote, /tracked/i);
  assert.match(report.steps.gitDiffCheck.scopeNote, /untracked/i);
  assert.match(report.steps.gitDiffCheck.scopeNote, /resolved base/i);
});

test('C2: role-boundary write-set violation matches task validate and does not skip later steps', (t) => {
  const f = makeFixture(t, {
    taskMutator: (task) => {
      task.allowed_paths = [...task.allowed_paths, 'src/forbidden.ts'];
    },
  });
  const run = runDeliveryCheck(runOptions(f));
  assert.equal(run.exitCode, 1);
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(report.steps.taskValidate.errors.some((issue) => issue.code === 'WRITE_SET_EXPANSION'));
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.checkReturn.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: a missing required H2 matches the receipt helper and check-return', (t) => {
  const f = makeFixture(t, {
    receiptMutator: (text) => text.replace('## 未验证\n', '## 未记录\n'),
  });
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(report.steps.receiptPreflight.findings.some((finding) => finding.code === 'SECTION_MISSING'));
  assert.equal(report.steps.checkReturn.status, 'failed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: out-of-order required H2 matches the receipt helper and exits 1', (t) => {
  const f = makeFixture(t, {
    receiptMutator: (text) => swapSections(text, '验证证据', '未验证'),
  });
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(report.steps.receiptPreflight.findings.some((finding) => finding.code === 'SECTION_ORDER'));
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: an empty required section matches the receipt helper and exits 1', (t) => {
  const f = makeFixture(t, {
    receiptMutator: (text) => replaceSectionContent(text, '未验证', ''),
  });
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(report.steps.receiptPreflight.findings.some((finding) => finding.code === 'SECTION_EMPTY'));
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: an unfilled placeholder is reported by the real receipt preflight', (t) => {
  const f = makeFixture(t, {
    receiptMutator: (text) => replaceSectionContent(text, '验证证据', '待填'),
  });
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(report.steps.receiptPreflight.findings.some((finding) => finding.code === 'PLACEHOLDER_REMAINS'));
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: a missing or otherwise wrong frontmatter field matches the standalone tools', (t) => {
  const f = makeFixture(t, {
    receiptMutator: (text) => text.replace(/^verified_against:.*\n/m, ''),
  });
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(
    report.steps.receiptPreflight.findings.some(
      (finding) => finding.code === 'FRONT_MATTER_FIELD_MISSING' && finding.field === 'verified_against',
    ),
  );
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: a one-byte stdout capture difference is reported with byte location and parity', (t) => {
  const f = makeFixture(t);
  const receipt = readFileSync(f.receiptPath, 'utf8');
  const mismatched = receipt.replace('READY_FOR_REVIEW', 'READY_FOR_REVIEX');
  assert.notEqual(mismatched, receipt);
  const stdoutPath = stdoutFromFixture(f, t, mismatched);
  const report = assertParity(f, { stdoutPath });
  assertExitOne(report);
  assert.equal(report.steps.receiptPreflight.stdoutCompared, true);
  const mismatch = report.steps.receiptPreflight.findings.find((finding) => finding.code === 'STDOUT_MISMATCH');
  assert.ok(mismatch);
  assert.equal(typeof mismatch.offset, 'number');
  assert.equal(typeof mismatch.line, 'number');
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.checkReturn.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: CR-12 undeclared tracked change matches checkReturn and later steps still run', (t) => {
  const f = makeFixture(t);
  f.write('src/extra.ts', 'export const extra = 2;\n');
  const report = assertParity(f);
  assertExitOne(report);
  const cr12 = report.steps.checkReturn.findings.find(
    (finding) => finding.rule === 'CR-12' && finding.message.includes('src/extra.ts'),
  );
  assert.ok(cr12);
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: DOC-01 missing declared document matches checkReturn', (t) => {
  const f = makeFixture(t, {
    taskMutator: (task) => {
      task.doc_impact = { update: ['docs/guide.md'] };
    },
  });
  f.write('docs/guide.md', '# Guide\n\nChanged guide.\n');
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(report.steps.checkReturn.findings.some((finding) => finding.rule === 'DOC-01'));
  assert.ok(report.steps.checkReturn.findings.some((finding) => finding.rule === 'CR-12'));
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: CR-02 missing criterion in the receipt matches checkReturn', (t) => {
  const f = makeFixture(t, {
    receiptMutator: (text) => text.replace('| C2 | passed | fixture |\n', ''),
  });
  const report = assertParity(f);
  assertExitOne(report);
  assert.ok(report.steps.checkReturn.findings.some((finding) => finding.rule === 'CR-02'));
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'failed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C2: tracked trailing whitespace is a failed gitDiffCheck step, never a delivery exit 2', (t) => {
  const f = makeFixture(t);
  f.write('src/allowed.ts', 'export const allowed = 2;   \n');
  const direct = gitRaw(f.dir, ['--no-optional-locks', 'diff', '--check', f.base]);
  assert.equal(direct.status, 2);
  const run = runDeliveryCheck(runOptions(f));
  assert.equal(run.exitCode, 1);
  const report = reportOf(run);
  assertExitOne(report);
  assert.equal(report.steps.gitDiffCheck.status, 'failed');
  assert.equal(report.steps.gitDiffCheck.exitCode, 2);
  assert.ok(report.steps.gitDiffCheck.hits.length >= 1);
  assert.ok(report.steps.gitDiffCheck.hits.some((hit) => hit.path === 'src/allowed.ts' && /trailing whitespace/i.test(hit.message)));
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.checkReturn.status, 'passed');
  assertParity(f);
});

test('C2: a tracked conflict marker is a failed gitDiffCheck step and exits 1', (t) => {
  const f = makeFixture(t);
  f.write('src/allowed.ts', 'export const allowed = 2;\n<<<<<<< HEAD\n');
  const direct = gitRaw(f.dir, ['--no-optional-locks', 'diff', '--check', f.base]);
  assert.equal(direct.status, 2);
  const report = assertParity(f);
  assertExitOne(report);
  assert.equal(report.steps.gitDiffCheck.status, 'failed');
  assert.equal(report.steps.gitDiffCheck.exitCode, 2);
  assert.ok(report.steps.gitDiffCheck.hits.some((hit) => /conflict marker/i.test(hit.message)));
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.checkReturn.status, 'passed');
});

test('C2: multiple independent defects are all reported in one pass without short-circuiting', (t) => {
  const f = makeFixture(t, {
    taskMutator: (task) => {
      task.allowed_paths = [...task.allowed_paths, 'src/forbidden.ts'];
    },
    receiptMutator: (text) => {
      let next = text.replace('## 未验证\n', '## 未记录\n');
      next = next.replace('| C2 | passed | fixture |\n', '');
      next = replaceSectionContent(next, '验证证据', '待填');
      return next;
    },
  });
  f.write('src/allowed.ts', 'export const allowed = 2;   \n');
  const stdoutPath = stdoutFromFixture(f, t, readFileSync(f.receiptPath, 'utf8').replace('READY_FOR_REVIEW', 'READY_FOR_REVIEX'));
  const run = runDeliveryCheck(runOptions(f, { stdoutPath }));
  assert.equal(run.exitCode, 1);
  const report = reportOf(run);
  assertExitOne(report);
  assert.equal(report.steps.taskValidate.status, 'failed');
  assert.ok(report.steps.taskValidate.errors.length >= 1);
  const codes = new Set(report.steps.receiptPreflight.findings.map((finding) => finding.code));
  assert.ok(codes.has('SECTION_MISSING'));
  assert.ok(codes.has('PLACEHOLDER_REMAINS'));
  assert.ok(codes.has('STDOUT_MISMATCH'));
  assert.ok(codes.has('CRITERION_MISSING'));
  assert.equal(report.steps.checkReturn.status, 'failed');
  assert.ok(report.steps.checkReturn.findings.length >= 1);
  assert.equal(report.steps.gitDiffCheck.status, 'failed');
  assert.ok(report.steps.gitDiffCheck.hits.length >= 1);
  assertParity(f, { stdoutPath });
});

test('C3: input/file/environment preflight failures all exit 2 without a report', (t) => {
  const f = makeFixture(t);
  const noSchema = makeFixture(t, {
    taskMutator: (task) => {
      delete task.output_schema;
    },
  });
  const nonGit = mkdtempSync(join(tmpdir(), 'pf-delivery-non-git-'));
  t.after(() => rmSync(nonGit, { recursive: true, force: true }));
  const badUtf8 = Buffer.from([0xff, 0xfe, 0xfd, 0x0a]);
  const taskBadUtf8 = writeOutsideFile(t, 'task-bad-utf8.json', badUtf8);
  const receiptBadUtf8 = writeOutsideFile(t, 'receipt-bad-utf8.md', badUtf8);
  const stdoutBadUtf8 = writeOutsideFile(t, 'stdout-bad-utf8.txt', badUtf8);
  const taskBadJson = writeOutsideFile(t, 'task-bad.json', '{"id":');
  const taskArray = writeOutsideFile(t, 'task-array.json', '[]');
  const stdoutOk = stdoutFromFixture(f, t);
  const cases: Array<{ label: string; args: string[] }> = [
    {
      label: 'missing task',
      args: ['check', '--task=' + join(f.dir, 'missing-task.json'), '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'unreadable task directory',
      args: ['check', '--task=' + f.dir, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'missing receipt',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + join(f.dir, 'missing-receipt.md'), '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'unreadable receipt directory',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + f.dir, '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'non-UTF-8 task',
      args: ['check', '--task=' + taskBadUtf8, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'non-UTF-8 receipt',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + receiptBadUtf8, '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'non-UTF-8 stdout',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--stdout=' + stdoutBadUtf8],
    },
    {
      label: 'missing stdout',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--stdout=' + join(f.dir, 'missing-stdout.txt')],
    },
    {
      label: 'unreadable stdout directory',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--stdout=' + f.dir],
    },
    {
      label: 'invalid JSON task',
      args: ['check', '--task=' + taskBadJson, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'non-object task JSON',
      args: ['check', '--task=' + taskArray, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir],
    },
    {
      label: 'non-git dir',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + nonGit],
    },
    {
      label: 'unresolvable base',
      args: ['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=definitely-missing-ref', '--dir=' + f.dir],
    },
    {
      label: 'legacy task with stdout',
      args: ['check', '--task=' + noSchema.taskPath, '--receipt=' + noSchema.receiptPath, '--base=' + noSchema.base, '--dir=' + noSchema.dir, '--stdout=' + stdoutOk],
    },
  ];
  for (const item of cases) {
    const output = spawnRunner([...item.args, '--json']);
    const parsed = parseJsonError(output);
    assert.equal(parsed.report, undefined, item.label);
    assert.equal(parsed.steps, undefined, item.label);
    assert.ok(!output.stdout.includes('node:internal'), item.label);
    assert.ok(!output.stdout.includes('\n    at '), item.label);
  }
});

test('C3: an unavailable git executable is a clean exit 2, not a crash', (t) => {
  const f = makeFixture(t);
  const output = spawnRunner(
    ['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--json'],
    { env: { ...process.env, PATH: '' } },
  );
  const parsed = parseJsonError(output);
  assert.equal(parsed.error.code, 'GIT_NOT_AVAILABLE');
  assert.equal(parsed.ok, false);
});

test('C3: legacy packages skip receiptPreflight explicitly and otherwise pass with warnings', (t) => {
  const f = makeFixture(t, {
    taskMutator: (task) => {
      delete task.output_schema;
    },
  });
  const output = spawnRunner(['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--json']);
  assert.equal(output.status, 0, output.stderr);
  assert.equal(output.stderr, '');
  const report = JSON.parse(output.stdout) as DeliveryCheckReport;
  assert.equal(report.ok, true);
  assert.deepEqual(report.skippedSteps, ['receiptPreflight']);
  assert.ok(report.warnings.some((warning) => /output_schema_absent/.test(warning)));
  assert.deepEqual(report.steps.receiptPreflight, {
    status: 'skipped',
    ok: null,
    reason: 'output_schema_absent',
    findings: [],
    stdoutCompared: false,
  });
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.checkReturn.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');

  const human = spawnRunner(['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir]);
  assert.equal(human.status, 0, human.stderr);
  assert.equal(human.stderr, '');
  assert.ok(human.stdout.includes('boundary: mechanical-preflight-only'));
  assert.ok(human.stdout.includes('receiptPreflight: skipped (output_schema_absent)'));
  assert.ok(human.stdout.includes('output_schema_absent'));
  assert.ok(human.stdout.includes('warnings:'));
});

test('C3: present-but-malformed output_schema fails receiptPreflight with exit 1', (t) => {
  const f = makeFixture(t, {
    taskMutator: (task) => {
      task.output_schema = { max_words: 3000 };
    },
  });
  const run = runDeliveryCheck(runOptions(f));
  assert.equal(run.exitCode, 1);
  const report = reportOf(run);
  assertExitOne(report);
  assert.deepEqual(report.skippedSteps, []);
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'failed');
  assert.equal(report.steps.receiptPreflight.ok, false);
  assert.ok(report.steps.receiptPreflight.findings.some((finding) => finding.code === 'TASK_INVALID'));
  assert.equal(report.steps.checkReturn.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
});

test('C3: broken frontmatter folds checkReturn CheckReturnInputError into a failed step', (t) => {
  const f = makeFixture(t, {
    receiptMutator: (text) => '# no front matter\n\n' + withoutFrontMatter(text),
  });
  const run = runDeliveryCheck(runOptions(f));
  assert.equal(run.exitCode, 1);
  const report = reportOf(run);
  assertExitOne(report);
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'failed');
  assert.ok(report.steps.receiptPreflight.findings.some((finding) => finding.code === 'FRONT_MATTER_MISSING'));
  assert.equal(report.steps.checkReturn.status, 'failed');
  assert.equal(report.steps.checkReturn.summary.errors, 1);
  assert.ok(report.steps.checkReturn.findings.some((finding) => finding.rule === 'CHECK_RETURN_INPUT_ERROR'));
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
  assert.ok(!JSON.stringify(report).includes('    at '));
});

test('C3/OP-002: task and checkReturn warnings reach JSON, step fields and human output', (t) => {
  const f = makeFixture(t, {
    taskMutator: (task) => {
      delete task.experience;
      delete task.doc_impact;
      task.review = { reviewer: 'legacy-fixture-reviewer' };
    },
    receiptMutator: (text) => {
      return text.replace('- `src/allowed.ts`', '- `src/allowed.ts`\n- `docs/engineering/tasks/交付-T-DELIVERY.md`');
    },
  });
  const output = spawnRunner(['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--json']);
  assert.equal(output.status, 0, output.stderr);
  assert.equal(output.stderr, '');
  const report = JSON.parse(output.stdout) as DeliveryCheckReport;
  assert.equal(report.ok, true);
  assert.ok(report.warnings.some((warning) => warning.includes('task package has no experience record')));
  assert.ok(report.warnings.some((warning) => warning.includes('task package has no doc_impact')));
  assert.ok(report.warnings.some((warning) => warning.includes('CR-12') || warning.includes('not actually changed')));
  assert.ok(report.warnings.some((warning) => /legacy|review\.reviewer|conflict/i.test(warning)));
  assert.ok(report.steps.taskValidate.warnings.length >= 1);
  assert.ok(report.steps.taskValidate.warnings.some((warning) => /legacy|review\.reviewer|conflict/i.test(warning)));
  assert.ok(report.steps.checkReturn.warnings.some((warning) => warning.includes('task package has no experience record')));
  assert.ok(report.steps.checkReturn.warnings.some((warning) => warning.includes('task package has no doc_impact')));
  const selfReference = report.steps.checkReturn.findings.find(
    (finding) => finding.rule === 'CR-12' && finding.severity === 'warning',
  );
  assert.ok(selfReference);
  assert.ok(selfReference.message.includes('not actually changed'));
  assert.ok(report.steps.checkReturn.summary.warnings >= 1);

  const human = spawnRunner(['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir]);
  assert.equal(human.status, 0, human.stderr);
  assert.equal(human.stderr, '');
  for (const warning of report.warnings) {
    assert.ok(human.stdout.includes(warning), 'human output lost warning: ' + warning);
  }
});

test('C3/OP-008-adjacent: positive, exit 1 and exit 2 runs leave file bytes, git status and locks unchanged', (t) => {
  const f = makeFixture(t);
  const assertUnchanged = (before: Record<string, string>, beforeStatus: string): void => {
    assert.deepEqual(f.snapshot(), before);
    assert.equal(f.status(), beforeStatus);
    assert.equal(existsSync(join(f.dir, '.git', 'index.lock')), false);
    for (const path of Object.keys(f.snapshot())) {
      assert.ok(!path.endsWith('.lock'), 'unexpected lock file: ' + path);
    }
  };

  const passBefore = f.snapshot();
  const passStatus = f.status();
  const pass = spawnRunner(['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--json']);
  assert.equal(pass.status, 0, pass.stderr);
  assertUnchanged(passBefore, passStatus);

  f.write('src/allowed.ts', 'export const allowed = 2;   \n');
  const failBefore = f.snapshot();
  const failStatus = f.status();
  const fail = spawnRunner(['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, '--json']);
  assert.equal(fail.status, 1, fail.stderr);
  assertUnchanged(failBefore, failStatus);

  const errorBefore = f.snapshot();
  const errorStatus = f.status();
  const error = spawnRunner(['check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=no-such-ref', '--dir=' + f.dir, '--json']);
  assert.equal(error.status, 2);
  assertUnchanged(errorBefore, errorStatus);
});

test('C2/C3: identical --stdout capture passes and reports stdoutCompared true', (t) => {
  const f = makeFixture(t);
  const stdoutPath = stdoutFromFixture(f, t);
  const run = runDeliveryCheck(runOptions(f, { stdoutPath }));
  assert.equal(run.exitCode, 0);
  const report = reportOf(run);
  assert.equal(report.ok, true);
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.receiptPreflight.stdoutCompared, true);
  assert.equal(report.steps.receiptPreflight.findings.length, 0);
  assertParity(f, { stdoutPath });
});

test('PF-CI-REPAIR-04 C2: makeFixture disables local git auto maintenance', (t) => {
  const f = makeFixture(t);
  assert.equal(gitMust(f.dir, ['config', '--local', '--get', 'maintenance.auto']).trim(), 'false');
  assert.equal(gitMust(f.dir, ['config', '--local', '--get', 'maintenance.autoDetach']).trim(), 'false');
  assert.equal(gitMust(f.dir, ['config', '--local', '--get', 'gc.auto']).trim(), '0');
});
