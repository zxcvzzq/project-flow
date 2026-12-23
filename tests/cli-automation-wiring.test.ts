import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalAuthoringTaskBookDigest } from '../src/core/authoring-source-evidence.ts';

// Offline end-to-end wiring tests for the five Wave 1 CLI automation entry
// points. Uses real node src/cli.ts subprocesses, Node built-ins, the
// repository's pure canonical-digest helper and temporary git repositories.
// No network, no real model, no host service.

type JsonRecord = Record<string, any>;

interface CliResult {
  status: number;
  stdout: string;
  stderr: string;
  json: JsonRecord | null;
}

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const CLI_PATH = 'src/cli.ts';
const TASK_FIXTURE_PATH = join(ROOT, 'docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json');
const BOOK_FIXTURE_PATH = join(ROOT, 'docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md');
const ZERO_HASH = '0'.repeat(64);
const DEFAULT_SECTIONS = [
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
];
const BT = String.fromCharCode(96);

const BRIEF_STDOUT_SHA = 'fcfe7061cc9b76f2b1f9c0b86fc61b91106e7060e019bd3df43e5ce06295c183';
const BRIEF_STDERR_SHA = '552e493cc9cf68d66a35ffe555a012ee1c195dadf08db95e3ab5bc1cecf632fd';
const DISPATCH_STDOUT_SHA = 'a5bca7704ad35483731430af02e0072e892bb73d8fbf0b46afa488111c0628e3';
const DISPATCH_STDERR_SHA = '552e493cc9cf68d66a35ffe555a012ee1c195dadf08db95e3ab5bc1cecf632fd';

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort for the OS temp area */ }
  }
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

function writeRepoFile(dir: string, relativePath: string, content: string | Buffer): void {
  const target = join(dir, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function parseSingleLine(stdout: string): JsonRecord {
  const lines = stdout.split('\n');
  assert.equal(lines[lines.length - 1], '', 'stdout must end with exactly one newline');
  assert.equal(lines.length, 2, 'stdout must be exactly one JSON line: ' + stdout.slice(0, 300));
  return JSON.parse(lines[0]) as JsonRecord;
}

function runCli(args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): CliResult {
  const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: options.cwd ?? ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...(options.env !== undefined ? { env: options.env } : {}),
  });
  if (result.error !== undefined) throw result.error;
  let json: JsonRecord | null = null;
  try {
    const parsed: unknown = JSON.parse(result.stdout);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) json = parsed as JsonRecord;
  } catch { json = null; }
  return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr, json };
}

function runTool(scriptRelative: string, args: string[]): CliResult {
  const result = spawnSync(process.execPath, [scriptRelative, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error !== undefined) throw result.error;
  let json: JsonRecord | null = null;
  try {
    const parsed: unknown = JSON.parse(result.stdout);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) json = parsed as JsonRecord;
  } catch { json = null; }
  return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr, json };
}

function assertNoStack(...parts: string[]): void {
  const text = parts.join('\n');
  assert.doesNotMatch(text, /^\s+at\s+\S+/mu, 'stack trace leaked: ' + text.slice(0, 500));
  assert.doesNotMatch(text, /\b(TypeError|ReferenceError|SyntaxError|RangeError):/u, text);
}

function assertJsonError(result: CliResult, expectedStatus: number, expectedCommand: string): JsonRecord {
  assert.equal(result.status, expectedStatus, result.stdout + result.stderr);
  assert.equal(result.stderr, '');
  assertNoStack(result.stdout, result.stderr);
  const envelope = parseSingleLine(result.stdout);
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.command, expectedCommand);
  assert.equal(typeof envelope.error?.code, 'string');
  assert.equal(typeof envelope.error?.message, 'string');
  return envelope;
}

function assertJsonEnvelope(result: CliResult, expectedStatus: number, expectedCommand: string): JsonRecord {
  assert.equal(result.status, expectedStatus, result.stdout + result.stderr);
  assert.equal(result.stderr, '');
  assertNoStack(result.stdout, result.stderr);
  const report = parseSingleLine(result.stdout);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.command, expectedCommand);
  return report;
}

function runGit(dir: string, args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function initGitRepo(prefix: string): string {
  const dir = tempDir(prefix);
  runGit(dir, ['init', '-q', '-b', 'main']);
  runGit(dir, ['config', 'user.name', 'PF CLI Wiring Test']);
  runGit(dir, ['config', 'user.email', 'pf-cli-wiring@example.invalid']);
  runGit(dir, ['config', 'commit.gpgsign', 'false']);
  runGit(dir, ['config', 'core.quotePath', 'false']);
  return dir;
}

function commitAll(dir: string, message: string): string {
  runGit(dir, ['add', '-A']);
  runGit(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', message]);
  return runGit(dir, ['rev-parse', 'HEAD']);
}

interface GitRepo {
  dir: string;
  sourceHead: string;
  sourceTree: string;
  head: string;
  tree: string;
}

function makeGitRepo(): GitRepo {
  const dir = initGitRepo('pf-cli-wiring-repo-');
  writeRepoFile(dir, 'source.txt', 'source\n');
  runGit(dir, ['add', 'source.txt']);
  runGit(dir, ['commit', '-q', '-m', 'source']);
  const sourceHead = runGit(dir, ['rev-parse', 'HEAD']);
  const sourceTree = runGit(dir, ['rev-parse', 'HEAD^{tree}']);
  writeRepoFile(dir, 'advance.txt', 'advance\n');
  runGit(dir, ['add', 'advance.txt']);
  runGit(dir, ['commit', '-q', '-m', 'advance']);
  return {
    dir,
    sourceHead,
    sourceTree,
    head: runGit(dir, ['rev-parse', 'HEAD']),
    tree: runGit(dir, ['rev-parse', 'HEAD^{tree}']),
  };
}

interface SignedFixture {
  task: JsonRecord;
  taskRaw: string;
  bookRaw: string;
  digest: string;
}

function signPair(task: JsonRecord, book: string): SignedFixture {
  const next = JSON.parse(JSON.stringify(task)) as JsonRecord;
  if (!next.authoring || typeof next.authoring !== 'object') throw new Error('fixture task has no authoring object');
  next.authoring.content_sha256 = ZERO_HASH;
  const markedBook = book.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + ZERO_HASH);
  if (!markedBook.includes(ZERO_HASH)) throw new Error('fixture book has no content_sha256 frontmatter line');
  const digest = canonicalAuthoringTaskBookDigest(JSON.stringify(next, null, 2), markedBook);
  next.authoring.content_sha256 = digest;
  const nextBook = book.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + digest);
  return { task: next, taskRaw: JSON.stringify(next, null, 2), bookRaw: nextBook, digest };
}

interface ContractFixture {
  dir: string;
  repo: GitRepo;
  task: JsonRecord;
  taskPath: string;
  bookPath: string;
  runtimePath: string;
  contractPath: string;
  viewPath: string;
}

function makeContractFixture(): ContractFixture {
  const repo = makeGitRepo();
  const task = JSON.parse(readFileSync(TASK_FIXTURE_PATH, 'utf8')) as JsonRecord;
  task.repo = { ...task.repo, path: repo.dir, branch: 'main', head: repo.sourceHead, tree: repo.sourceTree };
  const signed = signPair(task, readFileSync(BOOK_FIXTURE_PATH, 'utf8'));
  const runtime = {
    schemaVersion: 1,
    taskId: signed.task.id,
    planVersion: signed.task.plan_version,
    dispatchId: 'dispatch-wiring-cli-001',
    role: signed.task.role,
    workdir: repo.dir,
    sourceHead: repo.sourceHead,
    sourceTree: repo.sourceTree,
    baseline: repo.sourceHead,
    budget: { approvedMinutes: 120, approvedExtensionMinutes: 60, approvalRef: 'approval-wiring-cli-001' },
  };
  const dir = tempDir('pf-cli-wiring-contract-work-');
  const taskPath = join(dir, 'PF-EXEC-BRIEF-01.task.json');
  const bookPath = join(dir, '任务书-PF-EXEC-BRIEF-01.md');
  const runtimePath = join(dir, 'runtime.json');
  writeFileSync(taskPath, signed.taskRaw);
  writeFileSync(bookPath, signed.bookRaw);
  writeJson(runtimePath, runtime);
  return {
    dir,
    repo,
    task: signed.task,
    taskPath,
    bookPath,
    runtimePath,
    contractPath: join(dir, 'contract.md'),
    viewPath: join(dir, 'view.json'),
  };
}

function contractCompileArgs(fix: ContractFixture, outPath: string = fix.contractPath): string[] {
  return [
    'contract', 'compile',
    '--task=' + fix.taskPath,
    '--book=' + fix.bookPath,
    '--runtime=' + fix.runtimePath,
    '--out=' + outPath,
    '--json',
  ];
}

function contractCheckArgs(fix: ContractFixture, contractPath: string = fix.contractPath): string[] {
  return [
    'contract', 'check',
    '--task=' + fix.taskPath,
    '--book=' + fix.bookPath,
    '--runtime=' + fix.runtimePath,
    '--contract=' + contractPath,
    '--json',
  ];
}

function compileContract(fix: ContractFixture): JsonRecord {
  const r = runCli(contractCompileArgs(fix));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const j = assertJsonEnvelope(r, 0, 'contract');
  assert.equal(j.subcommand, 'compile');
  assert.equal(j.ok, true);
  assert.ok(existsSync(fix.contractPath));
  return j;
}

interface DeliveryFixture {
  dir: string;
  base: string;
  initialHead: string;
  taskPath: string;
  receiptPath: string;
  task: JsonRecord;
}

function makeDeliveryFixture(): DeliveryFixture {
  const dir = initGitRepo('pf-cli-wiring-delivery-');
  writeRepoFile(dir, 'src/allowed.ts', 'export const allowed = 1;\n');
  writeRepoFile(dir, 'src/forbidden.ts', 'export const forbidden = 1;\n');
  writeRepoFile(dir, 'docs/guide.md', '# Guide\n\nInitial guide.\n');
  writeRepoFile(dir, 'fixtures/frozen.sh', '#!/bin/sh\ntouch FROZEN_EXECUTED_MARKER\n');
  const initialHead = commitAll(dir, 'fixture initial files');
  const frozenScript = readFileSync(join(dir, 'fixtures/frozen.sh'), 'utf8');
  const task: JsonRecord = {
    id: 'T-WIRING-DELIVERY',
    title: 'CLI wiring delivery fixture',
    plan_version: 1,
    role: 'builder',
    owner: 'builder-cli-wiring',
    reviewer: 'lead',
    risk: 'L2',
    review_level: 'L2',
    read_only: false,
    repo: { path: dir, head: initialHead, branch: 'main' },
    objective: 'Exercise delivery check mechanically without network or models.',
    dependencies: [],
    required_reading: [],
    allowed_paths: [
      'src/allowed.ts',
      'docs/guide.md',
      'docs/engineering/evidence/T-WIRING-DELIVERY/**',
      'docs/engineering/tasks/交付-T-WIRING-DELIVERY.md',
    ],
    forbidden_paths: ['.git/**', 'src/forbidden.ts', 'docs/engineering/tasks/T-WIRING-DELIVERY.task.json'],
    criteria: [
      { id: 'C1', statement: 'first fixture criterion', evidence: 'docs/engineering/evidence/T-WIRING-DELIVERY/C1.md' },
      { id: 'C2', statement: 'second fixture criterion', evidence: 'docs/engineering/evidence/T-WIRING-DELIVERY/C2.md' },
    ],
    non_goals: [],
    red_lines: [],
    self_check: {},
    experience: { note: 'fixture experience record' },
    doc_impact: { note: 'fixture has no required document update' },
    output_schema: {
      sections: [...DEFAULT_SECTIONS],
      columns: ['Criterion', 'Verdict', 'Evidence'],
      receipt: 'docs/engineering/tasks/交付-T-WIRING-DELIVERY.md',
      format: 'delivery_receipt',
    },
    frozen_inputs: [{ path: 'fixtures/frozen.sh', sha256: sha256(frozenScript), note: 'frozen read-only script' }],
  };
  const taskRelative = 'docs/engineering/tasks/T-WIRING-DELIVERY.task.json';
  writeRepoFile(dir, taskRelative, JSON.stringify(task, null, 2) + '\n');
  const base = commitAll(dir, 'fixture task setup');
  return {
    dir,
    base,
    initialHead,
    taskPath: join(dir, taskRelative),
    receiptPath: join(dir, 'docs/engineering/tasks/交付-T-WIRING-DELIVERY.md'),
    task,
  };
}

function writeDeliverySkeleton(fix: DeliveryFixture): CliResult {
  return runCli(['receipt', 'skeleton', '--task=' + fix.taskPath, '--out=' + fix.receiptPath, '--json']);
}

function renderFilledReceipt(skeleton: string, verifiedAgainst: string): string {
  const titles = Array.from(skeleton.matchAll(/^## (.+)$/gm), (match) => match[1]);
  assert.deepEqual(titles, [...DEFAULT_SECTIONS]);
  const bodies: Record<string, string> = {
    '一句话结果': 'CLI wiring fixture delivered; all mechanical checks pass.',
    '变更文件': '- ' + BT + 'src/allowed.ts' + BT,
    '逐条判据结论': '- C1: 夹具判据一满足。\n- C2: 夹具判据二满足。',
    '验证证据': '先红：未填骨架的 receipt check exit 1。\n后绿：填实并提交后的 receipt check exit 0。',
    '未验证': '- 仅临时夹具，不代表真实交付。',
    '自决记录': '- 夹具采用固定日期与固定基线的 verified_against。',
    '需要人工复核': '无',
    '需要决定': '无',
    '经验系统交付检查': '无新增',
    '本次发现': '无新增',
  };
  const lines: string[] = [
    '---',
    'title: 交付回执 T-WIRING-DELIVERY',
    'doc_type: delivery_receipt',
    'status: READY_FOR_REVIEW',
    'owner: builder-cli-wiring',
    'last_verified: 2026-12-23',
    'verified_against: ' + verifiedAgainst,
    '---',
    '',
  ];
  for (const title of titles) {
    lines.push('## ' + title, '', bodies[title] ?? 'fixture', '');
  }
  return lines.join('\n');
}

function fillAndCommitDelivery(fix: DeliveryFixture): { head: string; receiptText: string } {
  assert.equal(writeDeliverySkeleton(fix).status, 0);
  const skeleton = readFileSync(fix.receiptPath, 'utf8');
  assert.ok(skeleton.includes('待填'));
  const receiptText = renderFilledReceipt(skeleton, fix.base);
  writeFileSync(fix.receiptPath, receiptText);
  writeRepoFile(fix.dir, 'src/allowed.ts', 'export const allowed = 2;\n');
  const head = commitAll(fix.dir, 'fixture delivery');
  return { head, receiptText };
}

interface ManifestFixture {
  dir: string;
  root: string;
  manifest: string;
  manifest2: string;
}

function makeManifestFixture(): ManifestFixture {
  const dir = tempDir('pf-cli-wiring-manifest-');
  const root = join(dir, 'evidence');
  writeRepoFile(root, 'a.txt', 'alpha\n');
  writeRepoFile(root, 'sub/b.txt', 'bravo\n');
  writeRepoFile(root, '.hidden.txt', 'hidden\n');
  return { dir, root, manifest: join(dir, 'manifest.json'), manifest2: join(dir, 'manifest2.json') };
}

function createManifest(fix: ManifestFixture): CliResult {
  return runCli([
    'evidence', 'manifest', 'create',
    '--root=' + fix.root,
    '--out=' + fix.manifest,
    '--json',
  ]);
}

function verifyManifest(fix: ManifestFixture): CliResult {
  return runCli([
    'evidence', 'manifest', 'verify',
    '--root=' + fix.root,
    '--manifest=' + fix.manifest,
    '--json',
  ]);
}

// ---------------------------------------------------------------------------
// C2 (1): help is discoverable through the product CLI.
// ---------------------------------------------------------------------------

test('C2 help: flow help lists all five automation entry points and keeps legacy usage lines', () => {
  const r = runCli(['help']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  for (const needle of [
    'flow delivery check --task=<task.json>',
    'flow task preflight --task=<task.json>',
    'flow evidence manifest create --root=<dir>',
    'flow evidence manifest verify --root=<dir>',
    'flow contract compile --task=<task.json>',
    'flow contract check --task=<task.json>',
    'flow receipt skeleton --task=<task.json>',
    'flow receipt check --task=<task.json>',
    '--run-evidence-root=<dir>',
    'attempt 1 only; reserve -> begin -> executor -> settle -> seal',
    'flow check-return --task=<task.json>',
    'flow role-view compile --contract=<file>',
    'flow task validate --task=<task.json>',
  ]) {
    assert.ok(r.stdout.includes(needle), 'flow help is missing: ' + needle);
  }
});

test('C2 help: flow help delivery prints the delivery usage', () => {
  const r = runCli(['help', 'delivery']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.match(r.stdout, /Usage: flow delivery check/);
  assert.match(r.stdout, /mechanical-preflight-only/);
});

test('C2 help: flow help contract prints the contract usage', () => {
  const r = runCli(['help', 'contract']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.match(r.stdout, /flow contract compile/);
  assert.match(r.stdout, /flow contract check/);
});

test('C2 help: flow help receipt prints the receipt usage', () => {
  const r = runCli(['help', 'receipt']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.match(r.stdout, /flow receipt skeleton/);
  assert.match(r.stdout, /flow receipt check/);
});

test('C2 help: flow task preflight --help and its aliases exit 0 without writing', () => {
  for (const args of [
    ['task', 'preflight', '--help'],
    ['task', 'preflight', '-h'],
    ['task', 'preflight', 'help'],
  ]) {
    const r = runCli(args);
    assert.equal(r.status, 0, args.join(' ') + ' ' + r.stderr);
    assert.equal(r.stderr, '');
    assert.match(r.stdout, /Usage: flow task preflight/);
  }
});

test('C2 help: flow evidence manifest --help and its aliases exit 0 without writing', () => {
  for (const args of [
    ['evidence', 'manifest', '--help'],
    ['evidence', 'manifest', '-h'],
    ['evidence', 'manifest', 'help'],
    ['evidence', 'manifest', 'create', '--help'],
    ['evidence', 'manifest', 'verify', '--help'],
  ]) {
    const r = runCli(args);
    assert.equal(r.status, 0, args.join(' ') + ' ' + r.stderr);
    assert.equal(r.stderr, '');
    assert.match(r.stdout, /flow evidence manifest create/);
  }
});

// ---------------------------------------------------------------------------
// C2 (2): chain A - contract -> role view -> dispatch prompt bytes.
// ---------------------------------------------------------------------------

test('C2 chain A: flow contract compile then check both exit 0', () => {
  const fix = makeContractFixture();
  const compiled = compileContract(fix);
  assert.equal(compiled.command, 'contract');
  const contractText = readFileSync(fix.contractPath, 'utf8');
  assert.ok(contractText.length > 0);
  const checked = runCli(contractCheckArgs(fix));
  assert.equal(checked.status, 0, checked.stderr + checked.stdout);
  const cj = assertJsonEnvelope(checked, 0, 'contract');
  assert.equal(cj.subcommand, 'check');
  assert.equal(cj.ok, true);
  assert.deepEqual(cj.findings, []);
});

test('C2 chain A: flow role-view compile accepts the flow contract compiled output', () => {
  const fix = makeContractFixture();
  compileContract(fix);
  const rv = runCli(['role-view', 'compile', '--contract=' + fix.contractPath, '--role=builder', '--out=' + fix.viewPath, '--json']);
  assert.equal(rv.status, 0, rv.stderr + rv.stdout);
  assert.equal(rv.stderr, '');
  assert.ok(existsSync(fix.viewPath));
  assert.ok(readFileSync(fix.viewPath).length > 0);
});

test('C2 chain A: flow dispatch --prompt-format=role-view prompt bytes equal the role view file', () => {
  const fix = makeContractFixture();
  compileContract(fix);
  const rv = runCli(['role-view', 'compile', '--contract=' + fix.contractPath, '--role=builder', '--out=' + fix.viewPath, '--json']);
  assert.equal(rv.status, 0, rv.stderr + rv.stdout);
  const d = runCli([
    'dispatch',
    '--task=' + fix.taskPath,
    '--book=' + fix.bookPath,
    '--prompt-format=role-view',
    '--exec-contract=' + fix.contractPath,
  ]);
  assert.equal(d.status, 0, d.stderr + d.stdout);
  assertNoStack(d.stderr);
  assert.deepEqual(Buffer.from(d.stdout, 'utf8'), readFileSync(fix.viewPath));
});

// ---------------------------------------------------------------------------
// C2 (3): chain B - preflight -> skeleton -> receipt -> delivery check.
// ---------------------------------------------------------------------------

test('C2 chain B: flow task preflight passes a frozen read-only script check without executing it', () => {
  const fix = makeDeliveryFixture();
  const pre = runCli(['task', 'preflight', '--task=' + fix.taskPath, '--dir=' + fix.dir, '--json']);
  assert.equal(pre.status, 0, pre.stdout + pre.stderr);
  assert.equal(pre.stderr, '');
  const report = parseSingleLine(pre.stdout);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.command, 'task-preflight');
  assert.equal(report.boundary, 'author-preflight-only');
  assert.equal(report.ok, true);
  assert.equal(report.frozenInputs.status, 'passed');
  assert.equal(report.frozenInputs.checked, 1);
  assert.equal(report.authoring.status, 'skipped');
  assert.deepEqual(report.findings, []);
  assert.equal(existsSync(join(fix.dir, 'FROZEN_EXECUTED_MARKER')), false);
});

test('C2 chain B: flow receipt skeleton writes the deterministic 待填 skeleton', () => {
  const fix = makeDeliveryFixture();
  const r = writeDeliverySkeleton(fix);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const j = parseSingleLine(r.stdout);
  assert.equal(j.schemaVersion, 1);
  assert.equal(j.command, 'receipt');
  assert.equal(j.subcommand, 'skeleton');
  assert.equal(j.ok, true);
  const text = readFileSync(fix.receiptPath, 'utf8');
  assert.ok(text.includes('待填'));
  assert.ok(text.includes('- C1: 待填'));
  assert.ok(text.includes('- C2: 待填'));
  for (const title of DEFAULT_SECTIONS) assert.ok(text.includes('## ' + title), 'missing skeleton section: ' + title);
});

test('C2 chain B: filled and committed receipt passes flow receipt check', () => {
  const fix = makeDeliveryFixture();
  fillAndCommitDelivery(fix);
  const r = runCli(['receipt', 'check', '--task=' + fix.taskPath, '--receipt=' + fix.receiptPath, '--json']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const j = parseSingleLine(r.stdout);
  assert.equal(j.schemaVersion, 1);
  assert.equal(j.command, 'receipt');
  assert.equal(j.subcommand, 'check');
  assert.equal(j.ok, true);
  assert.deepEqual(j.findings, []);
  assert.equal(j.stdoutCompared, false);
});

test('C2 chain B: flow delivery check --base=<S> exits 0 on the committed receipt and reports all four steps', () => {
  const fix = makeDeliveryFixture();
  const { head } = fillAndCommitDelivery(fix);
  const r = runCli(['delivery', 'check', '--task=' + fix.taskPath, '--receipt=' + fix.receiptPath, '--base=' + fix.base, '--dir=' + fix.dir, '--json']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const report = parseSingleLine(r.stdout);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.ok, true);
  assert.equal(report.command, 'delivery-check');
  assert.equal(report.boundary, 'mechanical-preflight-only');
  assert.equal(report.base, fix.base);
  assert.equal(report.resolvedBase, fix.base);
  assert.equal(report.head, head);
  assert.equal(report.worktreeDirty, false);
  assert.deepEqual(report.skippedSteps, []);
  assert.equal(report.steps.taskValidate.status, 'passed');
  assert.equal(report.steps.receiptPreflight.status, 'passed');
  assert.equal(report.steps.receiptPreflight.ok, true);
  assert.equal(report.steps.receiptPreflight.stdoutCompared, false);
  assert.equal(report.steps.checkReturn.status, 'passed');
  assert.equal(report.steps.checkReturn.ok, true);
  assert.equal(report.steps.gitDiffCheck.status, 'passed');
  assert.equal(report.steps.gitDiffCheck.exitCode, 0);
  assert.deepEqual(report.steps.gitDiffCheck.hits, []);
});

// ---------------------------------------------------------------------------
// C2 (4): evidence manifest determinism and tamper detection.
// ---------------------------------------------------------------------------

test('C2 manifest: create is byte-identical across two runs and verify exits 0', () => {
  const fix = makeManifestFixture();
  const first = createManifest(fix);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(first.stderr, '');
  const firstReport = parseSingleLine(first.stdout);
  assert.equal(firstReport.command, 'evidence-manifest');
  assert.equal(firstReport.action, 'create');
  assert.equal(firstReport.ok, true);
  assert.equal(firstReport.fileCount, 3);
  const firstBytes = readFileSync(fix.manifest);
  const second = runCli(['evidence', 'manifest', 'create', '--root=' + fix.root, '--out=' + fix.manifest2, '--json']);
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.deepEqual(readFileSync(fix.manifest2), firstBytes);
  const manifest = JSON.parse(firstBytes.toString('utf8')) as JsonRecord;
  assert.equal(manifest.kind, 'project-flow-evidence-manifest');
  assert.deepEqual(manifest.entries.map((entry: JsonRecord) => entry.path), ['.hidden.txt', 'a.txt', 'sub/b.txt']);
  assert.equal(manifest.entriesSha256, sha256(JSON.stringify(manifest.entries)));
  assert.equal(firstBytes.toString('utf8').includes(fix.dir), false);
  const verified = verifyManifest(fix);
  assert.equal(verified.status, 0, verified.stdout + verified.stderr);
  assert.equal(verified.stderr, '');
  const vj = parseSingleLine(verified.stdout);
  assert.equal(vj.ok, true);
  assert.equal(vj.action, 'verify');
  assert.deepEqual(vj.findings, []);
});

test('C2 manifest: a tampered file makes verify exit 1 with SHA256_MISMATCH', () => {
  const fix = makeManifestFixture();
  assert.equal(createManifest(fix).status, 0);
  writeFileSync(join(fix.root, 'a.txt'), 'ALPHA\n');
  const r = verifyManifest(fix);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const j = parseSingleLine(r.stdout);
  assert.equal(j.ok, false);
  assert.ok(j.findings.some((finding: JsonRecord) => finding.code === 'SHA256_MISMATCH' && finding.path === 'a.txt'));
});

test('C2 manifest: a deleted file makes verify exit 1 with MISSING_FILE', () => {
  const fix = makeManifestFixture();
  assert.equal(createManifest(fix).status, 0);
  rmSync(join(fix.root, 'sub/b.txt'));
  const r = verifyManifest(fix);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const j = parseSingleLine(r.stdout);
  assert.equal(j.ok, false);
  assert.ok(j.findings.some((finding: JsonRecord) => finding.code === 'MISSING_FILE' && finding.path === 'sub/b.txt'));
});

test('C2 manifest: an extra file makes verify exit 1 with EXTRA_FILE', () => {
  const fix = makeManifestFixture();
  assert.equal(createManifest(fix).status, 0);
  writeFileSync(join(fix.root, 'extra.txt'), 'extra\n');
  const r = verifyManifest(fix);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const j = parseSingleLine(r.stdout);
  assert.equal(j.ok, false);
  assert.ok(j.findings.some((finding: JsonRecord) => finding.code === 'EXTRA_FILE' && finding.path === 'extra.txt'));
});

// ---------------------------------------------------------------------------
// C2 (5): negative exit codes for all five commands, no stack, clean stderr.
// ---------------------------------------------------------------------------

test('C2 negative: flow delivery check exits 2 on usage input and exit 1 on a mechanical failure', () => {
  const usage = runCli(['delivery', 'check', '--json']);
  assertJsonError(usage, 2, 'delivery-check');
  const human = runCli(['delivery', 'check']);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assertNoStack(human.stderr);
  assert.notEqual(human.stderr, '');

  const fix = makeDeliveryFixture();
  const { receiptText } = fillAndCommitDelivery(fix);
  writeFileSync(fix.receiptPath, receiptText.replace('## 未验证', '## 未验证X'));
  const failed = runCli(['delivery', 'check', '--task=' + fix.taskPath, '--receipt=' + fix.receiptPath, '--base=' + fix.base, '--dir=' + fix.dir, '--json']);
  const report = assertJsonEnvelope(failed, 1, 'delivery-check');
  assert.equal(report.ok, false);
});

test('C2 negative: flow task preflight exits 2 on input error and exit 1 on a frozen sha mismatch', () => {
  const usage = runCli(['task', 'preflight', '--json']);
  assertJsonError(usage, 2, 'task-preflight');
  const human = runCli(['task', 'preflight']);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assertNoStack(human.stderr);

  const fix = makeDeliveryFixture();
  writeFileSync(join(fix.dir, 'fixtures/frozen.sh'), '#!/bin/sh\necho tampered\n');
  const r = runCli(['task', 'preflight', '--task=' + fix.taskPath, '--dir=' + fix.dir, '--json']);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const report = parseSingleLine(r.stdout);
  assert.equal(report.command, 'task-preflight');
  assert.equal(report.ok, false);
  assert.ok(report.findings.some((finding: JsonRecord) => finding.code === 'FROZEN_INPUT_SHA256_MISMATCH'));
  assertNoStack(r.stdout);
});

test('C2 negative: flow evidence manifest exits 2 on a missing subcommand', () => {
  const json = runCli(['evidence', 'manifest', '--json']);
  assertJsonError(json, 2, 'evidence-manifest');
  const human = runCli(['evidence', 'manifest']);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assertNoStack(human.stderr);
});

test('C2 negative: flow contract exits 2 on usage input and exit 1 on a tampered contract', () => {
  const usage = runCli(['contract', 'compile', '--json']);
  assertJsonError(usage, 2, 'contract');
  const human = runCli(['contract', 'compile']);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assertNoStack(human.stderr);

  const fix = makeContractFixture();
  compileContract(fix);
  const baseText = readFileSync(fix.contractPath, 'utf8');
  const tamperedText = baseText.replace('src/core/exec-contract.ts', 'src/core/exec-contractX.ts');
  assert.notEqual(tamperedText, baseText, 'fixture contract text must contain the bundled path');
  const tamperedPath = join(fix.dir, 'tampered-contract.md');
  writeFileSync(tamperedPath, tamperedText);
  const r = runCli(contractCheckArgs(fix, tamperedPath));
  const report = assertJsonEnvelope(r, 1, 'contract');
  assert.equal(report.ok, false);
  assert.ok(report.findings.some((finding: JsonRecord) => finding.code === 'CONTRACT_DRIFT'));
});

test('C2 negative: flow receipt exits 2 on overwrite refusal and exit 1 on placeholders', () => {
  const fix = makeDeliveryFixture();
  writeFileSync(fix.receiptPath, 'KEEP-ME\n');
  const refuse = runCli(['receipt', 'skeleton', '--task=' + fix.taskPath, '--out=' + fix.receiptPath, '--json']);
  const envelope = assertJsonError(refuse, 2, 'receipt');
  assert.equal(envelope.error.code, 'OUTPUT_EXISTS');
  assert.equal(readFileSync(fix.receiptPath, 'utf8'), 'KEEP-ME\n');
  const human = runCli(['receipt', 'skeleton', '--task=' + fix.taskPath, '--out=' + fix.receiptPath]);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assertNoStack(human.stderr);

  const fresh = makeDeliveryFixture();
  assert.equal(writeDeliverySkeleton(fresh).status, 0);
  const r = runCli(['receipt', 'check', '--task=' + fresh.taskPath, '--receipt=' + fresh.receiptPath, '--json']);
  const report = assertJsonEnvelope(r, 1, 'receipt');
  assert.equal(report.ok, false);
  assert.ok(report.findings.some((finding: JsonRecord) => finding.code === 'PLACEHOLDER_REMAINS'));
});

// ---------------------------------------------------------------------------
// C2 (6) / L-001: cross-entry consistency with original commands/tools.
// ---------------------------------------------------------------------------

test('C2/L-001: flow delivery check equals standalone task validate, receipt helper, check-return and git', () => {
  const fix = makeDeliveryFixture();
  fillAndCommitDelivery(fix);
  const delivery = runCli(['delivery', 'check', '--task=' + fix.taskPath, '--receipt=' + fix.receiptPath, '--base=' + fix.base, '--dir=' + fix.dir, '--json']);
  assert.equal(delivery.status, 0, delivery.stdout + delivery.stderr);
  const report = parseSingleLine(delivery.stdout);

  const validate = runCli(['task', 'validate', '--task=' + fix.taskPath, '--dir=' + fix.dir, '--role=builder', '--json']);
  assert.equal(validate.status, 0, validate.stdout + validate.stderr);
  const validateJson = parseSingleLine(validate.stdout);
  assert.equal(report.steps.taskValidate.ok, validateJson.ok);
  assert.deepEqual(report.steps.taskValidate.errors, validateJson.errors);
  assert.deepEqual(report.steps.taskValidate.warnings, validateJson.warnings);

  const helper = runTool('src/tools/receipt-helper.ts', ['check', '--task=' + fix.taskPath, '--receipt=' + fix.receiptPath, '--json']);
  assert.equal(helper.status, 0, helper.stdout + helper.stderr);
  const helperJson = JSON.parse(helper.stdout) as JsonRecord;
  assert.deepEqual(report.steps.receiptPreflight.findings, helperJson.findings);
  assert.equal(report.steps.receiptPreflight.scopeNote, helperJson.scopeNote);
  assert.equal(report.steps.receiptPreflight.stdoutCompared, helperJson.stdoutCompared);

  const checkReturn = runCli(['check-return', '--task=' + fix.taskPath, '--receipt=' + fix.receiptPath, '--base=' + fix.base, '--repo=' + fix.dir, '--json']);
  assert.equal(checkReturn.status, 0, checkReturn.stdout + checkReturn.stderr);
  const checkReturnJson = parseSingleLine(checkReturn.stdout);
  assert.equal(report.steps.checkReturn.ok, checkReturnJson.ok);
  assert.deepEqual(report.steps.checkReturn.summary, checkReturnJson.summary);
  assert.deepEqual(report.steps.checkReturn.findings, checkReturnJson.findings);

  const git = spawnSync('git', ['diff', '--check', fix.base], { cwd: fix.dir, encoding: 'utf8' });
  assert.equal(git.status, 0, git.stderr);
  assert.equal(report.steps.gitDiffCheck.exitCode, git.status);
  assert.deepEqual(report.steps.gitDiffCheck.hits, []);
});

test('C2/L-001: flow contract compile bytes and check findings equal node src/tools/exec-contract.ts', () => {
  const fix = makeContractFixture();
  const newOut = join(fix.dir, 'contract-new.md');
  const toolOut = join(fix.dir, 'contract-tool.md');
  const n = runCli(contractCompileArgs(fix, newOut));
  assert.equal(n.status, 0, n.stdout + n.stderr);
  const t = runTool('src/tools/exec-contract.ts', ['compile', '--task=' + fix.taskPath, '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--out=' + toolOut, '--json']);
  assert.equal(t.status, 0, t.stdout + t.stderr);
  assert.deepEqual(readFileSync(newOut), readFileSync(toolOut));

  const text = readFileSync(newOut, 'utf8');
  const tampered = join(fix.dir, 'contract-tampered.md');
  writeFileSync(tampered, text.replace('src/core/exec-contract.ts', 'src/core/exec-contractX.ts'));
  const nCheck = runCli(contractCheckArgs(fix, tampered));
  const tCheck = runTool('src/tools/exec-contract.ts', ['check', '--task=' + fix.taskPath, '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--contract=' + tampered, '--json']);
  assert.equal(nCheck.status, 1);
  assert.equal(tCheck.status, 1);
  const nj = parseSingleLine(nCheck.stdout);
  const tj = JSON.parse(tCheck.stdout) as JsonRecord;
  assert.deepEqual(nj.findings.map((finding: JsonRecord) => finding.code), tj.findings.map((finding: JsonRecord) => finding.code));
  assert.ok(nj.findings.some((finding: JsonRecord) => finding.code === 'CONTRACT_DRIFT'));
});

test('C2/L-001: flow receipt skeleton bytes and check findings equal node src/tools/receipt-helper.ts', () => {
  const fix = makeDeliveryFixture();
  const newOut = join(fix.dir, 'skeleton-new.md');
  const toolOut = join(fix.dir, 'skeleton-tool.md');
  const n = runCli(['receipt', 'skeleton', '--task=' + fix.taskPath, '--out=' + newOut, '--json']);
  assert.equal(n.status, 0, n.stdout + n.stderr);
  const t = runTool('src/tools/receipt-helper.ts', ['skeleton', '--task=' + fix.taskPath, '--out=' + toolOut, '--json']);
  assert.equal(t.status, 0, t.stdout + t.stderr);
  assert.deepEqual(readFileSync(newOut), readFileSync(toolOut));

  const nCheck = runCli(['receipt', 'check', '--task=' + fix.taskPath, '--receipt=' + newOut, '--json']);
  const tCheck = runTool('src/tools/receipt-helper.ts', ['check', '--task=' + fix.taskPath, '--receipt=' + newOut, '--json']);
  assert.equal(nCheck.status, 1);
  assert.equal(tCheck.status, 1);
  const nj = parseSingleLine(nCheck.stdout);
  const tj = JSON.parse(tCheck.stdout) as JsonRecord;
  assert.deepEqual(nj.findings, tj.findings);
  assert.equal(nj.scopeNote, tj.scopeNote);
  assert.equal(nj.stdoutCompared, tj.stdoutCompared);
});

// ---------------------------------------------------------------------------
// C3 / OP-002: existing commands keep their pre-wiring outputs.
// ---------------------------------------------------------------------------

test('C3/OP-002: flow version --json keeps the existing schemaVersion 1 object', () => {
  const r = runCli(['version', '--json']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const j = parseSingleLine(r.stdout);
  assert.equal(j.schemaVersion, 1);
  assert.equal(j.name, 'project-flow');
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as JsonRecord;
  assert.equal(j.version, pkg.version);
});

test('C3/OP-002: flow brief output and warnings on the existing fixture match the pre-wiring baseline', () => {
  const r = runCli(['brief', '--task=tests/fixtures/brief/valid.json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(sha256(r.stdout), BRIEF_STDOUT_SHA);
  assert.equal(sha256(r.stderr), BRIEF_STDERR_SHA);
});

test('C3/OP-002: flow dispatch default full prompt and warnings match the pre-wiring baseline', () => {
  const r = runCli(['dispatch', '--task=tests/fixtures/brief/valid.json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(sha256(r.stdout), DISPATCH_STDOUT_SHA);
  assert.equal(sha256(r.stderr), DISPATCH_STDERR_SHA);
  const explicit = runCli(['dispatch', '--task=tests/fixtures/brief/valid.json', '--prompt-format=full']);
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.equal(explicit.stdout, r.stdout);
  assert.equal(explicit.stderr, r.stderr);
});

test('C3/OP-002: flow task new then task validate keep their JSON contract', () => {
  const repo = makeGitRepo();
  const out = join(tempDir('pf-cli-wiring-task-new-'), 'PF-WIRING-OLD-TASK.task.json');
  const created = runCli([
    'task', 'new',
    '--id=PF-WIRING-OLD-TASK',
    '--role=builder',
    '--commit=' + repo.head,
    '--dir=' + repo.dir,
    '--out=' + out,
    '--json',
  ]);
  assert.equal(created.status, 0, created.stdout + created.stderr);
  assert.equal(created.stderr, '');
  const cj = parseSingleLine(created.stdout);
  assert.equal(cj.schemaVersion, 1);
  assert.equal(cj.ok, true);
  assert.equal(cj.id, 'PF-WIRING-OLD-TASK');
  assert.equal(cj.role, 'builder');
  assert.equal(cj.path, out);
  const validated = runCli(['task', 'validate', '--task=' + out, '--dir=' + repo.dir, '--json']);
  assert.equal(validated.status, 0, validated.stdout + validated.stderr);
  const vj = parseSingleLine(validated.stdout);
  assert.equal(vj.schemaVersion, 1);
  assert.equal(vj.ok, true);
  assert.deepEqual(vj.errors, []);
});

test('C3/OP-002: flow evidence add/list/verify keep the existing JSON envelopes', () => {
  const dir = tempDir('pf-cli-wiring-evidence-old-');
  const source = join(dir, 'build.log');
  writeFileSync(source, 'fixture log\n');
  const added = runCli(['evidence', 'add', '--from=' + source, '--topic=build-log', '--date=2026-12-23', '--dir=' + dir, '--json']);
  assert.equal(added.status, 0, added.stdout + added.stderr);
  assert.equal(added.stderr, '');
  const addJson = parseSingleLine(added.stdout);
  assert.equal(addJson.schemaVersion, 1);
  assert.equal(addJson.entry.name, 'build-log-2026-12-23.log');
  assert.equal(addJson.entry.sha256, sha256('fixture log\n'));
  const listed = runCli(['evidence', 'list', '--dir=' + dir, '--json']);
  assert.equal(listed.status, 0, listed.stdout + listed.stderr);
  const listJson = parseSingleLine(listed.stdout);
  assert.equal(listJson.total, 1);
  assert.deepEqual(listJson.entries.map((entry: JsonRecord) => entry.name), ['build-log-2026-12-23.log']);
  const verified = runCli(['evidence', 'verify', '--dir=' + dir, '--json']);
  assert.equal(verified.status, 0, verified.stdout + verified.stderr);
  const verifyJson = parseSingleLine(verified.stdout);
  assert.equal(verifyJson.schemaVersion, 1);
  assert.equal(verifyJson.entries, 1);
  assert.deepEqual(verifyJson.issues, []);
  assert.equal(verifyJson.fixed, false);
});

test('C3/OP-002: flow check-return keeps its exit 0 JSON report for the committed receipt', () => {
  const fix = makeDeliveryFixture();
  fillAndCommitDelivery(fix);
  const r = runCli(['check-return', '--task=' + fix.taskPath, '--receipt=' + fix.receiptPath, '--base=' + fix.base, '--repo=' + fix.dir, '--json']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stderr, '');
  const j = parseSingleLine(r.stdout);
  assert.equal(j.schemaVersion, 1);
  assert.equal(j.ok, true);
  assert.equal(j.summary.errors, 0);
  assert.deepEqual(j.findings.filter((finding: JsonRecord) => finding.severity === 'error'), []);
});
