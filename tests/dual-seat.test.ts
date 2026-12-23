import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Offline integration tests for `flow dual-seat run/status`.
// They spawn the real CLI, drive the real `runTask` path through fake node:executors,
// and never call a real model, the network or a host service.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const PLAIN_GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0' };

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function runCli(cwd: string, args: string[], flowHome: string): CliResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd,
    env: { ...process.env, FLOW_HOME: flowHome, GIT_TERMINAL_PROMPT: '0' },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', env: PLAIN_GIT_ENV }).trim();
}

function tryGit(cwd: string, args: string[]): string | null {
  try {
    return git(cwd, args);
  } catch {
    return null;
  }
}

function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

function readJsonFile<T = any>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function writeJsonFile(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function tempRoot(prefix = 'flow-dual-seat-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function assertNoStack(result: CliResult): void {
  const combined = `${result.stdout}\n${result.stderr}`;
  assert.doesNotMatch(combined, /\n\s+at .*:\d+:\d+/);
  assert.doesNotMatch(combined, /TypeError:|ReferenceError:|SyntaxError:|RangeError:/);
}

function commonDirOf(workdir: string): string {
  const gitDir = git(workdir, ['rev-parse', '--git-common-dir']);
  return realpathSync(join(workdir, gitDir));
}

function makeSeedRepo(root: string): { seed: string; baseSha: string } {
  const seed = join(root, 'seed');
  mkdirSync(seed);
  git(seed, ['init', '--quiet']);
  git(seed, ['config', 'user.name', 'Fixture']);
  git(seed, ['config', 'user.email', 'fixture@example.invalid']);
  writeFileSync(join(seed, 'README.md'), 'seed repository\n');
  mkdirSync(join(seed, 'src'), { recursive: true });
  writeFileSync(join(seed, 'src', 'feature.ts'), 'export const feature = 1;\n');
  writeFileSync(join(seed, '.gitignore'), 'node_modules\n');
  git(seed, ['add', '-A']);
  git(seed, ['commit', '--quiet', '-m', 'seed baseline']);
  return { seed, baseSha: git(seed, ['rev-parse', 'HEAD']) };
}

function deliveryReceipt(id: string, changed: string[]): string {
  return [
    '---',
    `title: ${id}`,
    'doc_type: delivery_receipt',
    'status: READY_FOR_REVIEW',
    'owner: fixture',
    'last_verified: 2026-12-23',
    'verified_against: fixture-base',
    '---',
    '',
    `# Delivery ${id}`,
    '',
    'Fixture receipt for the offline dual-seat workflow test.',
    '',
    '## 验证证据',
    '',
    '- 先红: exit 1 (fixture placeholder)',
    '- 后绿: exit 0 (fixture placeholder)',
    '',
    '## 逐条判据结论',
    '',
    '- C1: fixture criterion satisfied.',
    '',
    '## 变更文件',
    '',
    ...changed.map((item) => `- \`${item}\``),
    '',
    '## 未验证',
    '',
    'Real model execution is not verified by this offline fixture.',
    '',
    '## 自决记录',
    '',
    '无',
    '',
    '## 需要人工复核',
    '',
    '无',
    '',
    '## 本次发现',
    '',
    '无新增',
    '',
    '## 经验系统交付检查',
    '',
    '无新增经验/知识/规则',
    '',
    '## 需要决定',
    '',
    '- needs: lead',
    '- blocking: false',
    '- question: Is the fixture ready?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Fixture review can proceed',
    '',
    '## 派单预算',
    '',
    '- note: offline fixture only',
    '',
  ].join('\n');
}

function reviewReceipt(id: string, changed: string[], conclusion: string | null, style: 'next-line' | 'inline'): string {
  const base = deliveryReceipt(id, changed);
  if (conclusion === null) return base;
  const section = style === 'inline'
    ? [`## Review conclusion: ${conclusion}`, '']
    : ['## Review conclusion', '', conclusion, ''];
  return `${base}\n${section.join('\n')}`;
}

function bookText(id: string, role: string): string {
  return [
    `# Task book · ${id}`,
    '',
    `- Role: ${role}`,
    '',
    '## Goal',
    '',
    'Offline fixture goal for the dual-seat workflow test.',
    '',
    '## Acceptance criteria',
    '',
    '- C1: The fixture receipt exists and records the expected change.',
    '',
  ].join('\n');
}

interface ScriptContext {
  root: string;
  flowHome: string;
  seed: string;
  builderDir: string;
  reviewerDir: string;
  stateDir: string;
  eventLog: string;
  builderId: string;
  reviewerId: string;
  builderTaskPath: string;
  reviewerTaskPath: string;
  builderBookPath: string;
  reviewerBookPath: string;
  planPath: string;
  baseSha: string;
}

type ScriptExtra = string | ((ctx: ScriptContext) => string);

interface FixtureOptions {
  builderId?: string;
  reviewerId?: string;
  reviewerRole?: string;
  reviewerConclusion?: string | null;
  reviewerConclusionStyle?: 'next-line' | 'inline';
  builderAction?: 'commit' | 'commit-then-dirty' | 'write-no-commit' | 'no-receipt';
  builderExecExtra?: ScriptExtra;
  reviewerExecExtra?: ScriptExtra;
  reviewerReadOnly?: boolean;
  reviewerEstimatePrimary?: string | null;
  builderEstimatePrimary?: string | null;
  modelsFileName?: string;
  extraBuilderChanged?: string[];
  builderReceiptOverride?: string;
  reviewerReceiptOverride?: string;
  builderDelivery?: Record<string, unknown>;
  reviewerDelivery?: Record<string, unknown>;
  builderAllowedExtra?: string[];
  reviewerAllowedExtra?: string[];
}

interface Fixture extends ScriptContext {
  plan: Record<string, any>;
  modelsPath: string;
  modelsConfig: Record<string, any>;
  builderTask: Record<string, any>;
  reviewerTask: Record<string, any>;
  builderReceipt: string;
  reviewerReceipt: string;
  builderChangedPath: string;
  reviewerChangedPath: string;
  builderSeatId: string;
  reviewerSeatId: string;
}

function buildFixture(options: FixtureOptions = {}): Fixture {
  const root = tempRoot();
  const flowHome = join(root, 'flow-home');
  mkdirSync(flowHome);
  const { seed, baseSha } = makeSeedRepo(root);
  const builderDir = join(root, 'builder');
  execFileSync('git', ['clone', '--quiet', '--no-local', seed, builderDir], { encoding: 'utf8', env: PLAIN_GIT_ENV });
  git(builderDir, ['config', 'user.name', 'Fake Builder']);
  git(builderDir, ['config', 'user.email', 'builder@example.invalid']);
  const reviewerDir = join(root, 'reviewer');
  const stateDir = join(root, 'state');
  const builderId = options.builderId ?? 'DS-FAKE-BUILD';
  const reviewerId = options.reviewerId ?? 'DS-FAKE-REVIEW';
  const builderSeatId = 'seat-builder';
  const reviewerSeatId = 'seat-reviewer';
  const eventLog = join(root, 'events.jsonl');
  const builderChangedPath = 'builder-change.txt';
  const builderEvidencePath = `docs/engineering/evidence/${builderId}/builder.md`;
  const reviewerChangedPath = `docs/engineering/evidence/${reviewerId}/review.md`;
  const extraBuilderChanged = options.extraBuilderChanged ?? [];
  const builderChanged = [builderChangedPath, builderEvidencePath, ...extraBuilderChanged];
  const reviewerChanged = [reviewerChangedPath];
  const conclusion = options.reviewerConclusion === undefined ? 'ACCEPTED_WITH_LIMITATION' : options.reviewerConclusion;
  const builderReceipt = options.builderReceiptOverride ?? deliveryReceipt(builderId, builderChanged);
  const reviewerReceipt = options.reviewerReceiptOverride ?? reviewReceipt(reviewerId, reviewerChanged, conclusion, options.reviewerConclusionStyle ?? 'next-line');
  const builderTaskPath = join(root, 'builder-task.json');
  const reviewerTaskPath = join(root, 'reviewer-task.json');
  const builderBookPath = join(root, 'builder-book.md');
  const reviewerBookPath = join(root, 'reviewer-book.md');
  const planPath = join(root, 'plan.json');
  const plan = {
    schemaVersion: 1,
    kind: 'project-flow-dual-seat-plan',
    workflowId: `wf-${builderId.toLowerCase()}`,
    baseSha,
    builder: { seatId: builderSeatId, workdir: builderDir, taskPath: builderTaskPath, bookPath: builderBookPath },
    reviewer: { seatId: reviewerSeatId, workdir: reviewerDir, taskPath: reviewerTaskPath, bookPath: reviewerBookPath },
  };
  const builderTask: Record<string, any> = {
    id: builderId,
    title: `Fixture builder ${builderId}`,
    role: 'builder',
    owner: 'fixture',
    reviewer: 'lead',
    risk: 'L1',
    review_level: 'L1',
    objective: 'Create a committed fixture change for dual-seat orchestration.',
    criteria: [{ id: 'C1', statement: 'The builder change and receipt are committed.' }],
    allowed_paths: [...new Set([...builderChanged, `docs/engineering/evidence/${builderId}/**`, `docs/engineering/tasks/交付-${builderId}.md`, ...(options.builderAllowedExtra ?? [])])],
    forbidden_paths: ['src/**'],
    experience: { note: 'Offline dual-seat fixture; no experience lookup needed.' },
    doc_impact: { note: 'Fixture only; no documentation update.' },
    delivery: { requireCommit: true, checkReturn: true, base: 'HEAD', ...(options.builderDelivery ?? {}) },
  };
  if (options.builderEstimatePrimary !== null) {
    builderTask.estimate = { minutes: 10, basis: 'Offline fixture estimate.', primary: options.builderEstimatePrimary ?? 'builder-model' };
  }
  const reviewerTask: Record<string, any> = {
    id: reviewerId,
    title: `Fixture reviewer ${reviewerId}`,
    role: options.reviewerRole ?? 'auditor',
    owner: 'fixture',
    reviewer: 'lead',
    risk: 'L1',
    review_level: 'L1',
    read_only: true,
    objective: 'Review the committed fixture change in an isolated clone.',
    criteria: [{ id: 'C1', statement: 'The review receipt records a conclusion.' }],
    allowed_paths: [`docs/engineering/evidence/${reviewerId}/**`, `docs/engineering/tasks/交付-${reviewerId}.md`, ...(options.reviewerAllowedExtra ?? [])],
    forbidden_paths: ['src/**'],
    experience: { note: 'Offline dual-seat fixture; no experience lookup needed.' },
    doc_impact: { note: 'Fixture only; no documentation update.' },
    delivery: { requireCommit: false, checkReturn: true, base: 'HEAD', ...(options.reviewerDelivery ?? {}) },
  };
  if (options.reviewerEstimatePrimary !== null) {
    reviewerTask.estimate = { minutes: 10, basis: 'Offline fixture estimate.', primary: options.reviewerEstimatePrimary ?? 'reviewer-model' };
  }
  const ctx: ScriptContext = {
    root, flowHome, seed, builderDir, reviewerDir, stateDir, eventLog, builderId, reviewerId,
    builderTaskPath, reviewerTaskPath, builderBookPath, reviewerBookPath, planPath, baseSha,
  };
  const extraFor = (value: ScriptExtra | undefined): string[] => {
    if (value === undefined) return [];
    return [typeof value === 'function' ? value(ctx) : value];
  };
  const builderLines: string[] = [
    "const fs=require('node:fs');const path=require('node:path');const cp=require('node:child_process');",
    'const receipt=process.argv[process.argv.length-1];',
    `const statePath=${JSON.stringify(join(stateDir, 'state.json'))};`,
    "let stateStatus=null;try{stateStatus=JSON.parse(fs.readFileSync(statePath,'utf8')).status;}catch{}",
    `fs.appendFileSync(${JSON.stringify(eventLog)},JSON.stringify({seat:'builder',statusAtStart:stateStatus,cwd:process.cwd()})+'\\n');`,
  ];
  const builderAction = options.builderAction ?? 'commit';
  if (builderAction === 'no-receipt') {
    builderLines.push('process.exit(0);');
  } else {
    builderLines.push(
      "fs.writeFileSync('builder-change.txt','built by fake builder\\n');",
      `fs.mkdirSync(${JSON.stringify(`docs/engineering/evidence/${builderId}`)},{recursive:true});`,
      `fs.writeFileSync(${JSON.stringify(`docs/engineering/evidence/${builderId}/builder.md`)},'builder evidence\\n');`,
      'fs.mkdirSync(path.dirname(receipt),{recursive:true});',
      `fs.writeFileSync(receipt,${JSON.stringify(builderReceipt)});`,
    );
    if (builderAction !== 'write-no-commit') {
      builderLines.push(
        "cp.execFileSync('git',['add','-A'],{stdio:'inherit'});",
        "cp.execFileSync('git',['commit','--quiet','-m','builder fixture change'],{stdio:'inherit'});",
      );
    }
    if (builderAction === 'commit-then-dirty') {
      builderLines.push("fs.writeFileSync('untracked.txt','left dirty after commit\\n');");
    }
    builderLines.push(...extraFor(options.builderExecExtra));
  }
  const builderScript = builderLines.join('\n');
  const reviewerLines: string[] = [
    "const fs=require('node:fs');const path=require('node:path');const cp=require('node:child_process');",
    'const receipt=process.argv[process.argv.length-1];',
    `const statePath=${JSON.stringify(join(stateDir, 'state.json'))};`,
    "let stateStatus=null;try{stateStatus=JSON.parse(fs.readFileSync(statePath,'utf8')).status;}catch{}",
    "let head='';try{head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}",
    "let seen='';try{seen=fs.readFileSync('builder-change.txt','utf8');}catch{}",
    `fs.appendFileSync(${JSON.stringify(eventLog)},JSON.stringify({seat:'reviewer',statusAtStart:stateStatus,cwd:process.cwd(),head,seen:seen.trim()})+'\\n');`,
    `fs.mkdirSync(${JSON.stringify(`docs/engineering/evidence/${reviewerId}`)},{recursive:true});`,
    `fs.writeFileSync(${JSON.stringify(`docs/engineering/evidence/${reviewerId}/review.md`)},'head='+head+'\\nseen='+seen);`,
    'fs.mkdirSync(path.dirname(receipt),{recursive:true});',
    `fs.writeFileSync(receipt,${JSON.stringify(reviewerReceipt)});`,
    ...extraFor(options.reviewerExecExtra),
  ];
  const reviewerScript = reviewerLines.join('\n');
  const modelsConfig: Record<string, any> = {
    schemaVersion: 1,
    executors: {
      'builder-exec': {
        command: [process.execPath, '-e', builderScript, '--', '{receipt}'],
      },
      'reviewer-exec': {
        command: [process.execPath, '-e', reviewerScript, '--', '{receipt}'],
        ...(options.reviewerReadOnly === false ? {} : { readOnly: true }),
      },
    },
    models: {
      'builder-model': { executor: 'builder-exec', model: 'fake-builder-model' },
      'reviewer-model': { executor: 'reviewer-exec', model: 'fake-reviewer-model' },
    },
    profiles: {
      builder: { prefer: ['builder-model'] },
      auditor: { prefer: ['reviewer-model'] },
      reviewer: { prefer: ['reviewer-model'] },
    },
    roles: { builder: 'builder', auditor: 'auditor', reviewer: 'reviewer' },
    retry: { maxAttempts: 1 },
  };
  const modelsPath = join(root, options.modelsFileName ?? 'models.json');
  writeJsonFile(builderTaskPath, builderTask);
  writeJsonFile(reviewerTaskPath, reviewerTask);
  writeFileSync(builderBookPath, bookText(builderId, 'builder'));
  writeFileSync(reviewerBookPath, bookText(reviewerId, String(reviewerTask.role)));
  writeJsonFile(planPath, plan);
  writeJsonFile(modelsPath, modelsConfig);
  return {
    ...ctx, plan, modelsPath, modelsConfig, builderTask, reviewerTask, builderReceipt, reviewerReceipt,
    builderChangedPath, reviewerChangedPath, builderSeatId, reviewerSeatId,
  };
}

function dualRun(fx: Fixture, extraArgs: string[] = [], cwd = fx.root): CliResult {
  return runCli(cwd, [
    'dual-seat', 'run',
    `--plan=${fx.planPath}`,
    `--state-dir=${fx.stateDir}`,
    `--models=${fx.modelsPath}`,
    ...extraArgs,
    '--json',
  ], fx.flowHome);
}

function dualStatus(fx: Fixture, stateDir = fx.stateDir): CliResult {
  return runCli(fx.root, ['dual-seat', 'status', `--state-dir=${stateDir}`, '--json'], fx.flowHome);
}

function stateBytes(fx: Fixture): string {
  return readFileSync(join(fx.stateDir, 'state.json'), 'utf8');
}

function readEvents(fx: Fixture): Array<Record<string, any>> {
  if (!existsSync(fx.eventLog)) return [];
  return readFileSync(fx.eventLog, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Record<string, any>);
}

function assertJsonError(result: CliResult, code: string): Record<string, any> {
  assert.equal(result.status, 2, `expected exit 2, got ${result.status}: ${result.stdout}\n${result.stderr}`);
  assertNoStack(result);
  const payload = JSON.parse(result.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.error?.code, code, result.stdout);
  assert.equal(typeof payload.error?.message, 'string');
  assert.ok(String(payload.error.message).length > 0);
  return payload;
}

// --- C1: entry points, plan contract, dry-run --------------------------------

test('flow help and dual-seat help expose the new commands and the isolation limits', () => {
  const root = tempRoot();
  const home = join(root, 'home');
  mkdirSync(home);
  const help = runCli(root, ['help'], home);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /flow dual-seat run --plan=<file> --state-dir=<dir> \[--models=<file>\] \[--dry-run\] \[--json\]/);
  assert.match(help.stdout, /flow dual-seat status --state-dir=<dir> \[--json\]/);
  assert.match(help.stdout, /not an OS sandbox|path\/process\/role capability/i);
  const helpSub = runCli(root, ['help', 'dual-seat'], home);
  assert.equal(helpSub.status, 0);
  assert.match(helpSub.stdout, /Usage: flow dual-seat run/);
  assert.match(helpSub.stdout, /chmod|OS sandbox/);
  const directHelp = runCli(root, ['dual-seat', '--help'], home);
  assert.equal(directHelp.status, 0);
  assert.match(directHelp.stdout, /Usage: flow dual-seat run/);
  const unknown = runCli(root, ['dual-seat', 'explode', '--json'], home);
  assertNoStack(unknown);
  assert.equal(unknown.status, 2);
  const payload = JSON.parse(unknown.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'unknown_subcommand');
});

test('run rejects malformed plan JSON, unknown fields, bad sha and bad types with exit 2 and no state', () => {
  const fx = buildFixture();
  const basePlan = fx.plan;
  const cases: Array<{ name: string; text: string; code: string }> = [];
  cases.push({ name: 'bad-json', text: '{"schemaVersion":1,', code: 'invalid_plan_json' });
  const mutate = (name: string, fn: (plan: Record<string, any>) => void): void => {
    const copy = JSON.parse(JSON.stringify(basePlan)) as Record<string, any>;
    fn(copy);
    cases.push({ name, text: `${JSON.stringify(copy)}\n`, code: 'invalid_plan' });
  };
  mutate('missing-workflow', (plan) => { delete plan.workflowId; });
  mutate('unknown-top-level', (plan) => { plan.extra = true; });
  mutate('unknown-seat-field', (plan) => { plan.builder.extra = 'x'; });
  mutate('uppercase-sha', (plan) => { plan.baseSha = plan.baseSha.toUpperCase(); });
  mutate('short-sha', (plan) => { plan.baseSha = plan.baseSha.slice(0, 12); });
  mutate('wrong-schema-version', (plan) => { plan.schemaVersion = 2; });
  mutate('wrong-kind', (plan) => { plan.kind = 'other'; });
  mutate('relative-workdir', (plan) => { plan.builder.workdir = 'builder'; });
  mutate('relative-task-path', (plan) => { plan.reviewer.taskPath = 'reviewer-task.json'; });
  mutate('empty-seat-id', (plan) => { plan.builder.seatId = '   '; });
  mutate('same-seat-ids', (plan) => { plan.reviewer.seatId = plan.builder.seatId; });
  mutate('missing-task-file', (plan) => { plan.builder.taskPath = join(fx.root, 'does-not-exist.json'); });
  mutate('book-is-directory', (plan) => { plan.reviewer.bookPath = fx.root; });
  cases.forEach((item, index) => {
    const planPath = join(fx.root, `plan-bad-${index}.json`);
    const stateDir = join(fx.root, `state-bad-${index}`);
    writeFileSync(planPath, item.text, 'utf8');
    const result = runCli(fx.root, [
      'dual-seat', 'run', `--plan=${planPath}`, `--state-dir=${stateDir}`, `--models=${fx.modelsPath}`, '--json',
    ], fx.flowHome);
    const payload = assertJsonError(result, item.code);
    assert.equal(typeof payload.error.message, 'string');
    assert.equal(payload.command, 'run');
    assert.equal(existsSync(stateDir), false, `${item.name} created state-dir`);
    assert.equal(existsSync(fx.eventLog), false, `${item.name} started an executor`);
  });
});

test('unknown flags, missing option values and unknown subcommands exit 2 without a stack', () => {
  const fx = buildFixture();
  const unknownFlag = runCli(fx.root, [
    'dual-seat', 'run', `--plan=${fx.planPath}`, `--state-dir=${fx.stateDir}`, '--bogus=1', '--json',
  ], fx.flowHome);
  const payload = assertJsonError(unknownFlag, 'usage');
  assert.equal(payload.command, 'run');
  assert.equal(existsSync(fx.stateDir), false);
  const missingValue = runCli(fx.root, ['dual-seat', 'run', '--plan', '--state-dir', fx.stateDir, '--json'], fx.flowHome);
  assertJsonError(missingValue, 'usage');
  assert.equal(existsSync(fx.stateDir), false);
  const statusUnknown = runCli(fx.root, ['dual-seat', 'status', '--state-dir', fx.stateDir, '--bogus', '--json'], fx.flowHome);
  assertJsonError(statusUnknown, 'usage');
  const unknownSub = runCli(fx.root, ['dual-seat', 'bogus', '--json'], fx.flowHome);
  assertJsonError(unknownSub, 'unknown_subcommand');
  assert.equal(existsSync(fx.eventLog), false);
});

// --- C2: preflight, isolated workspaces, handoff boundaries -------------------

test('preflight rejects a builder task whose role is not builder, with no state or process', () => {
  const fx = buildFixture();
  const task = readJsonFile(fx.builderTaskPath);
  task.role = 'auditor';
  writeJsonFile(fx.builderTaskPath, task);
  const result = dualRun(fx);
  assertJsonError(result, 'builder_role_invalid');
  assert.equal(existsSync(fx.stateDir), false);
  assert.equal(existsSync(fx.eventLog), false);
  assert.equal(existsSync(fx.reviewerDir), false);
});

test('preflight rejects a reviewer task whose role is neither auditor nor reviewer', () => {
  const fx = buildFixture({ reviewerRole: 'builder' });
  const result = dualRun(fx);
  assertJsonError(result, 'reviewer_role_invalid');
  assert.equal(existsSync(fx.stateDir), false);
  assert.equal(existsSync(fx.eventLog), false);
});

test('preflight rejects identical builder and reviewer task ids', () => {
  const fx = buildFixture({ reviewerRole: 'auditor' });
  const reviewerTask = readJsonFile(fx.reviewerTaskPath);
  reviewerTask.id = fx.builderTask.id;
  // Keep the receipt/evidence binding consistent with the duplicated id.
  reviewerTask.allowed_paths = [`docs/engineering/evidence/${fx.builderTask.id}/**`, `docs/engineering/tasks/交付-${fx.builderTask.id}.md`];
  writeJsonFile(fx.reviewerTaskPath, reviewerTask);
  const result = dualRun(fx);
  assertJsonError(result, 'task_id_not_distinct');
  assert.equal(existsSync(fx.stateDir), false);
  assert.equal(existsSync(fx.eventLog), false);
});

test('preflight rejects a dirty builder workdir before any state or process', () => {
  const fx = buildFixture();
  writeFileSync(join(fx.builderDir, 'dirty-before-start.txt'), 'dirty\n');
  const result = dualRun(fx);
  assertJsonError(result, 'builder_workdir_dirty');
  assert.equal(existsSync(fx.stateDir), false);
  assert.equal(existsSync(fx.eventLog), false);
  assert.equal(existsSync(fx.reviewerDir), false);
});

test('preflight rejects a builder HEAD that differs from the planned baseSha', () => {
  const fx = buildFixture();
  const plan = readJsonFile(fx.planPath);
  plan.baseSha = '0'.repeat(40);
  writeJsonFile(fx.planPath, plan);
  const result = dualRun(fx);
  assertJsonError(result, 'builder_head_mismatch');
  assert.equal(existsSync(fx.stateDir), false);
  assert.equal(existsSync(fx.eventLog), false);
});

test('preflight rejects an existing reviewer workdir and overlapping workdirs', () => {
  const existing = buildFixture();
  mkdirSync(existing.reviewerDir);
  assertJsonError(dualRun(existing), 'reviewer_workdir_exists');
  assert.equal(existsSync(existing.stateDir), false);
  const nested = buildFixture();
  const plan = readJsonFile(nested.planPath);
  plan.reviewer.workdir = join(nested.builderDir, 'inner-reviewer');
  writeJsonFile(nested.planPath, plan);
  assertJsonError(dualRun(nested), 'workdir_overlap');
  assert.equal(existsSync(nested.stateDir), false);
  assert.equal(readEvents(nested).length, 0);
});

test('preflight rejects an existing state dir and a state dir inside a workdir', () => {
  const existing = buildFixture();
  mkdirSync(existing.stateDir);
  writeFileSync(join(existing.stateDir, 'keep.txt'), 'keep\n');
  assertJsonError(dualRun(existing), 'state_dir_exists');
  assert.equal(readFileSync(join(existing.stateDir, 'keep.txt'), 'utf8'), 'keep\n');
  assert.equal(readdirSync(existing.stateDir).length, 1);
  assert.equal(existsSync(existing.eventLog), false);
  const inside = buildFixture();
  const plan = readJsonFile(inside.planPath);
  const stateInside = join(inside.builderDir, 'state-inside');
  writeJsonFile(inside.planPath, plan);
  const result = runCli(inside.root, [
    'dual-seat', 'run', `--plan=${inside.planPath}`, `--state-dir=${stateInside}`, `--models=${inside.modelsPath}`, '--json',
  ], inside.flowHome);
  assertJsonError(result, 'state_dir_inside_workdir');
  assert.equal(existsSync(stateInside), false);
  assert.equal(readEvents(inside).length, 0);
});

// --- C3/C4: success path, isolation, identities, evidence ---------------------

test('successful offline run completes with two distinct seats, ordered states and handoff evidence', () => {
  const fx = buildFixture();
  const result = dualRun(fx);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.equal(result.stderr, '');
  const payload = JSON.parse(result.stdout) as Record<string, any>;
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.ok, true);
  assert.equal(payload.command, 'run');
  assert.equal(payload.workflowId, fx.plan.workflowId);
  assert.equal(payload.status, 'completed');
  assert.equal(payload.statePath, join(fx.stateDir, 'state.json'));
  assert.equal(payload.reviewDecision, 'ACCEPTED_WITH_LIMITATION');
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.schemaVersion, 1);
  assert.equal(state.kind, 'project-flow-dual-seat-state');
  assert.equal(state.workflowId, fx.plan.workflowId);
  assert.equal(state.status, 'completed');
  assert.equal(state.phase, 'done');
  assert.equal(state.code, null);
  assert.equal(state.message, null);
  assert.equal(state.reviewDecision, 'ACCEPTED_WITH_LIMITATION');
  const builder = state.builder;
  const reviewer = state.reviewer;
  assert.equal(builder.seatId, fx.builderSeatId);
  assert.equal(reviewer.seatId, fx.reviewerSeatId);
  assert.equal(builder.role, 'builder');
  assert.equal(reviewer.role, 'auditor');
  assert.equal(builder.taskId, fx.builderTask.id);
  assert.equal(reviewer.taskId, fx.reviewerTask.id);
  assert.notEqual(builder.taskId, reviewer.taskId);
  assert.equal(builder.profile, 'builder');
  assert.equal(reviewer.profile, 'auditor');
  assert.equal(builder.model, 'builder-model');
  assert.equal(reviewer.model, 'reviewer-model');
  assert.equal(builder.modelKnown, true);
  assert.equal(reviewer.modelKnown, true);
  assert.ok(typeof builder.runId === 'string' && builder.runId.length > 0);
  assert.ok(typeof reviewer.runId === 'string' && reviewer.runId.length > 0);
  assert.notEqual(builder.runId, reviewer.runId);
  assert.equal(builder.attempts.length, 1);
  assert.equal(reviewer.attempts.length, 1);
  assert.equal(builder.receiptPath, `docs/engineering/tasks/交付-${fx.builderTask.id}.md`);
  assert.equal(reviewer.receiptPath, `docs/engineering/tasks/交付-${fx.reviewerTask.id}.md`);
  assert.notEqual(builder.receiptPath, reviewer.receiptPath);
  assert.equal(builder.receiptSha256, sha256(readFileSync(join(fx.builderDir, builder.receiptPath))));
  assert.equal(reviewer.receiptSha256, sha256(readFileSync(join(fx.reviewerDir, reviewer.receiptPath))));
  const builderResultRaw = readFileSync(join(fx.stateDir, 'builder-result.json'));
  const reviewerResultRaw = readFileSync(join(fx.stateDir, 'reviewer-result.json'));
  assert.equal(builder.resultSha256, sha256(builderResultRaw));
  assert.equal(reviewer.resultSha256, sha256(reviewerResultRaw));
  assert.notEqual(builder.resultSha256, reviewer.resultSha256);
  const builderResult = JSON.parse(builderResultRaw.toString('utf8')) as Record<string, any>;
  const reviewerResult = JSON.parse(reviewerResultRaw.toString('utf8')) as Record<string, any>;
  assert.equal(builderResult.schemaVersion, 1);
  assert.equal(reviewerResult.schemaVersion, 1);
  assert.equal(builderResult.runId, builder.runId);
  assert.equal(reviewerResult.runId, reviewer.runId);
  assert.equal(builderResult.taskId, fx.builderTask.id);
  assert.equal(reviewerResult.taskId, fx.reviewerTask.id);
  assert.equal(builderResult.ok, true);
  assert.equal(reviewerResult.ok, true);
  assert.equal(builderResult.delivered, true);
  assert.equal(reviewerResult.delivered, true);
  assert.equal(builderResult.checkReturn.exitCode, 0);
  assert.equal(reviewerResult.checkReturn.exitCode, 0);
  assert.equal(builderResult.receiptPath, builder.receiptPath);
  assert.equal(reviewerResult.receiptPath, reviewer.receiptPath);
  assert.ok(typeof builder.startedAt === 'string' && builder.startedAt.length > 0);
  assert.ok(typeof builder.endedAt === 'string' && builder.endedAt.length > 0);
  assert.ok(typeof reviewer.startedAt === 'string' && reviewer.startedAt.length > 0);
  assert.ok(typeof reviewer.endedAt === 'string' && reviewer.endedAt.length > 0);
  assert.equal(builder.workdir, realpathSync(fx.builderDir));
  assert.equal(reviewer.workdir, realpathSync(fx.reviewerDir));
  assert.notEqual(builder.workdir, reviewer.workdir);
  assert.equal(builder.gitCommonDir, commonDirOf(fx.builderDir));
  assert.equal(reviewer.gitCommonDir, commonDirOf(fx.reviewerDir));
  assert.notEqual(builder.gitCommonDir, reviewer.gitCommonDir);
  assert.equal(builder.resultFile, 'builder-result.json');
  assert.equal(reviewer.resultFile, 'reviewer-result.json');
  const d = git(fx.builderDir, ['rev-parse', 'HEAD']);
  assert.notEqual(d, fx.baseSha);
  assert.equal(tryGit(fx.builderDir, ['merge-base', '--is-ancestor', fx.baseSha, d]), '');
  assert.equal(state.handoff.builderCommit, d);
  assert.equal(state.handoff.reviewerBaseHead, d);
  assert.equal(state.handoff.reviewHead, d);
  assert.equal(builder.commit, d);
  assert.equal(reviewer.baseHead, d);
  assert.equal(reviewer.reviewHead, d);
  for (const seat of [builder, reviewer]) {
    assert.equal(seat.session.source, 'runId');
    assert.equal(seat.session.logicalSessionRef, seat.runId);
    assert.equal(seat.invocationId, null);
    assert.equal(seat.sessionId, null);
  }
  assert.equal(payload.seatsBySeatId[fx.builderSeatId].runId, builder.runId);
  assert.equal(payload.seatsBySeatId[fx.reviewerSeatId].runId, reviewer.runId);
  const events = readEvents(fx);
  assert.equal(events.length, 2);
  assert.equal(events[0]?.seat, 'builder');
  assert.equal(events[0]?.statusAtStart, 'builder_running');
  assert.equal(events[1]?.seat, 'reviewer');
  assert.equal(events[1]?.statusAtStart, 'reviewer_running');
  assert.equal(events[1]?.head, d);
  assert.match(String(events[1]?.seen), /built by fake builder/);
  assert.equal(git(fx.builderDir, ['rev-parse', 'HEAD']), d);
  assert.equal(git(fx.builderDir, ['status', '--porcelain', '--untracked-files=all']), '');
  const reviewerEvidence = readFileSync(join(fx.reviewerDir, fx.reviewerChangedPath), 'utf8');
  assert.match(reviewerEvidence, /built by fake builder/);
  assert.match(reviewerEvidence, new RegExp(`head=${d}`));
  assert.equal(git(fx.reviewerDir, ['rev-parse', 'HEAD']), d);
  assert.equal(existsSync(join(fx.reviewerDir, 'builder-change.txt')), true);
  assert.equal(existsSync(join(fx.stateDir, 'baseline.json')), true);
});

test('a reviewer task with role reviewer is accepted and recorded distinctly from the builder', () => {
  const fx = buildFixture({ reviewerRole: 'reviewer' });
  const result = dualRun(fx);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.reviewer.role, 'reviewer');
  assert.equal(state.builder.role, 'builder');
  assert.equal(state.status, 'completed');
  assert.notEqual(state.builder.taskId, state.reviewer.taskId);
});

test('missing usage stays unknown/null instead of zero and each seat records its own runId and hashes', () => {
  const fx = buildFixture();
  const result = dualRun(fx);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  for (const seat of [state.builder, state.reviewer]) {
    assert.equal(seat.usageKnown, false);
    assert.equal(typeof seat.usageSummary, 'object');
    for (const key of ['input', 'output', 'cacheRead', 'cacheWrite', 'total']) {
      const metric = seat.usageSummary.metrics[key];
      assert.equal(metric.sumKnown, null, `${seat.seatId} ${key} must stay unknown, not 0`);
      assert.equal(metric.known, 0);
      assert.equal(metric.unknown, 1);
    }
    assert.equal(seat.usageSummary.byResolvedIdentity.length, 1);
    const unresolved = seat.usageSummary.byResolvedIdentity[0];
    assert.equal(unresolved.provider, null);
    assert.equal(unresolved.model, null);
    for (const key of ['input', 'output', 'cacheRead', 'cacheWrite', 'total']) {
      assert.equal(unresolved.metrics[key].sumKnown, null, `${seat.seatId} unresolved ${key} must stay null`);
    }
    assert.equal(seat.usageSource, 'runTask.usageSummary');
  }
  assert.notEqual(state.builder.runId, state.reviewer.runId);
  assert.equal(state.seatsBySeatId[fx.builderSeatId].resultSha256, state.builder.resultSha256);
  assert.equal(state.seatsBySeatId[fx.reviewerSeatId].receiptSha256, state.reviewer.receiptSha256);
  assert.equal(readJsonFile(join(fx.stateDir, 'builder-result.json')).runId, state.builder.runId);
  assert.equal(readJsonFile(join(fx.stateDir, 'reviewer-result.json')).runId, state.reviewer.runId);
});

test('--models is forwarded to runTask and omitted --models uses the flow-run default resolution', () => {
  const fx = buildFixture({ modelsFileName: 'models.custom.json' });
  const caller = join(fx.root, 'caller');
  mkdirSync(caller);
  const explicit = runCli(caller, [
    'dual-seat', 'run', `--plan=${fx.planPath}`, `--state-dir=${fx.stateDir}`, `--models=${fx.modelsPath}`, '--json',
  ], fx.flowHome);
  assert.equal(explicit.status, 0, `${explicit.stdout}\n${explicit.stderr}`);
  assert.equal(readEvents(fx).length, 2);
  const defaultFx = buildFixture();
  const viaDefault = runCli(defaultFx.root, [
    'dual-seat', 'run', `--plan=${defaultFx.planPath}`, `--state-dir=${defaultFx.stateDir}`, '--json',
  ], defaultFx.flowHome);
  assert.equal(viaDefault.status, 0, `${viaDefault.stdout}\n${viaDefault.stderr}`);
  assert.equal(readEvents(defaultFx).length, 2);
});

test('--dry-run validates and previews without state, ledger, executor or writes', () => {
  const fx = buildFixture();
  const beforeHead = git(fx.builderDir, ['rev-parse', 'HEAD']);
  const result = dualRun(fx, ['--dry-run']);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const payload = JSON.parse(result.stdout) as Record<string, any>;
  assert.equal(payload.ok, true);
  assert.equal(payload.status, 'dry_run');
  assert.equal(payload.dryRun, true);
  assert.equal(payload.workflowId, fx.plan.workflowId);
  assert.match(result.stdout, new RegExp(fx.builderSeatId));
  assert.match(result.stdout, new RegExp(fx.reviewerSeatId));
  assert.equal(existsSync(fx.stateDir), false);
  assert.equal(existsSync(fx.eventLog), false);
  assert.equal(existsSync(fx.reviewerDir), false);
  assert.deepEqual(readdirSync(fx.flowHome), []);
  assert.equal(git(fx.builderDir, ['rev-parse', 'HEAD']), beforeHead);
  assert.equal(git(fx.builderDir, ['status', '--porcelain', '--untracked-files=all']), '');
});

test('same state-dir cannot be rerun and the existing state stays byte-identical', () => {
  const fx = buildFixture();
  const first = dualRun(fx);
  assert.equal(first.status, 0, `${first.stdout}\n${first.stderr}`);
  const bytes = stateBytes(fx);
  const entries = readdirSync(fx.stateDir).sort();
  const eventCount = readEvents(fx).length;
  const reviewerReceiptHash = sha256(readFileSync(join(fx.reviewerDir, fx.reviewerTask.id ? `docs/engineering/tasks/交付-${fx.reviewerTask.id}.md` : '')));
  const second = dualRun(fx);
  assertJsonError(second, 'state_dir_exists');
  assert.equal(stateBytes(fx), bytes);
  assert.deepEqual(readdirSync(fx.stateDir).sort(), entries);
  assert.equal(readEvents(fx).length, eventCount);
  assert.equal(sha256(readFileSync(join(fx.reviewerDir, `docs/engineering/tasks/交付-${fx.reviewerTask.id}.md`))), reviewerReceiptHash);
});

// --- C2/C3: builder failure gates, read-only gate, boundary, conclusion -------

test('builder failure without a delivered receipt records failed state and never starts the reviewer', () => {
  const fx = buildFixture({ builderAction: 'no-receipt' });
  const result = dualRun(fx);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  assertNoStack(result);
  const payload = JSON.parse(result.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.status, 'failed');
  assert.equal(payload.error.code, 'builder_not_delivered');
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.status, 'failed');
  assert.equal(state.phase, 'builder');
  assert.equal(state.code, 'builder_not_delivered');
  assert.equal(typeof state.message, 'string');
  assert.equal(state.reviewDecision, null);
  assert.equal(state.reviewer.runId, null);
  assert.equal(state.reviewer.startedAt, null);
  const builderResult = readJsonFile(join(fx.stateDir, 'builder-result.json'));
  assert.equal(builderResult.ok, false);
  assert.equal(builderResult.delivered, false);
  assert.equal(existsSync(join(fx.stateDir, 'reviewer-result.json')), false);
  assert.equal(existsSync(fx.reviewerDir), false);
  const events = readEvents(fx);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.seat, 'builder');
});

test('builder that passes runTask but leaves uncommitted work fails clean check and does not start the reviewer', () => {
  const fx = buildFixture({
    builderAction: 'write-no-commit',
    builderDelivery: { requireCommit: false },
  });
  const result = dualRun(fx);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.status, 'failed');
  assert.equal(state.phase, 'builder');
  assert.equal(state.code, 'builder_workdir_not_clean');
  const builderResult = readJsonFile(join(fx.stateDir, 'builder-result.json'));
  assert.equal(builderResult.ok, true);
  assert.equal(builderResult.delivered, true);
  assert.equal(builderResult.checkReturn.exitCode, 0);
  assert.equal(readEvents(fx).length, 1);
  assert.equal(existsSync(fx.reviewerDir), false);
  assert.equal(readFileSync(join(fx.builderDir, 'builder-change.txt'), 'utf8'), 'built by fake builder\n');
});

test('builder that commits then leaves a dirty worktree fails the clean check before reviewer starts', () => {
  const fx = buildFixture({
    builderAction: 'commit-then-dirty',
    extraBuilderChanged: ['untracked.txt'],
  });
  const result = dualRun(fx);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.status, 'failed');
  assert.equal(state.phase, 'builder');
  assert.equal(state.code, 'builder_workdir_not_clean');
  const builderResult = readJsonFile(join(fx.stateDir, 'builder-result.json'));
  assert.equal(builderResult.ok, true);
  assert.equal(builderResult.delivered, true);
  assert.equal(builderResult.checkReturn.exitCode, 0);
  assert.equal(readEvents(fx).length, 1);
  assert.equal(existsSync(fx.reviewerDir), false);
});

test('reviewer configured with a writable executor is rejected by the existing read-only gate and never runs', () => {
  const fx = buildFixture({ reviewerReadOnly: false });
  const result = dualRun(fx);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const payload = JSON.parse(result.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'reviewer_readonly_gate');
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.status, 'failed');
  assert.equal(state.phase, 'reviewer');
  assert.equal(state.code, 'reviewer_readonly_gate');
  assert.match(state.message, /not read-only for role/);
  const events = readEvents(fx);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.seat, 'builder');
  assert.equal(existsSync(join(fx.stateDir, 'reviewer-result.json')), false);
  assert.equal(state.reviewer.runId, null);
  assert.equal(existsSync(fx.reviewerDir), true);
  assert.equal(existsSync(join(fx.reviewerDir, fx.reviewerChangedPath)), false);
});

test('reviewer modifying a source file inside its clone fails with a stable boundary code', () => {
  const fx = buildFixture({
    reviewerExecExtra: "fs.appendFileSync('src/feature.ts','// tampered by reviewer\\n');",
  });
  const result = dualRun(fx);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.status, 'failed');
  assert.equal(state.code, 'reviewer_boundary_violation');
  assert.match(state.message, /src\/feature\.ts/);
  assert.equal(state.reviewDecision, null);
  assert.equal(existsSync(join(fx.stateDir, 'reviewer-result.json')), true);
  assert.equal(readEvents(fx).length, 2);
  assert.equal(git(fx.builderDir, ['status', '--porcelain', '--untracked-files=all']), '');
});

test('reviewer adding a file outside its allowed evidence/receipt fails with the same stable boundary code', () => {
  const fx = buildFixture({
    reviewerExecExtra: "fs.writeFileSync('outside-allowed.txt','not allowed\\n');",
  });
  const result = dualRun(fx);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.status, 'failed');
  assert.equal(state.code, 'reviewer_boundary_violation');
  assert.match(state.message, /outside-allowed\.txt/);
});

test('reviewer tampering with the builder workdir fails with builder_workdir_mutated', () => {
  const fx = buildFixture({
    reviewerExecExtra: ({ builderDir }) => `fs.appendFileSync(${JSON.stringify(join(builderDir, 'builder-change.txt'))},'tampered\\n');`,
  });
  const result = dualRun(fx);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const state = readJsonFile(join(fx.stateDir, 'state.json'));
  assert.equal(state.status, 'failed');
  assert.equal(state.code, 'builder_workdir_mutated');
  assert.match(state.message, /builder-change\.txt/);
  assert.equal(existsSync(join(fx.stateDir, 'reviewer-result.json')), true);
});

test('reviewer receipt without or with an illegal Review conclusion fails with review_conclusion_invalid', () => {
  const missing = buildFixture({ reviewerConclusion: null });
  const missingResult = dualRun(missing);
  assert.equal(missingResult.status, 1, `${missingResult.stdout}\n${missingResult.stderr}`);
  const missingState = readJsonFile(join(missing.stateDir, 'state.json'));
  assert.equal(missingState.status, 'failed');
  assert.equal(missingState.code, 'review_conclusion_invalid');
  assert.equal(missingState.reviewDecision, null);
  assert.equal(readJsonFile(join(missing.stateDir, 'reviewer-result.json')).ok, true);
  const illegal = buildFixture({ reviewerConclusion: 'ACCEPTED' });
  const illegalResult = dualRun(illegal);
  assert.equal(illegalResult.status, 1, `${illegalResult.stdout}\n${illegalResult.stderr}`);
  const illegalState = readJsonFile(join(illegal.stateDir, 'state.json'));
  assert.equal(illegalState.status, 'failed');
  assert.equal(illegalState.code, 'review_conclusion_invalid');
});

test('CHANGES_REQUESTED and BLOCKED are legal completed conclusions, not execution failures or acceptance', () => {
  const changes = buildFixture({ reviewerConclusion: 'CHANGES_REQUESTED' });
  const changesResult = dualRun(changes);
  assert.equal(changesResult.status, 0, `${changesResult.stdout}\n${changesResult.stderr}`);
  const changesPayload = JSON.parse(changesResult.stdout) as Record<string, any>;
  assert.equal(changesPayload.ok, true);
  assert.equal(changesPayload.status, 'completed');
  assert.equal(changesPayload.reviewDecision, 'CHANGES_REQUESTED');
  const changesState = readJsonFile(join(changes.stateDir, 'state.json'));
  assert.equal(changesState.status, 'completed');
  assert.equal(changesState.reviewDecision, 'CHANGES_REQUESTED');
  assert.equal(readEvents(changes).length, 2);
  const blocked = buildFixture({ reviewerConclusion: 'BLOCKED', reviewerConclusionStyle: 'inline' });
  const blockedResult = dualRun(blocked);
  assert.equal(blockedResult.status, 0, `${blockedResult.stdout}\n${blockedResult.stderr}`);
  const blockedPayload = JSON.parse(blockedResult.stdout) as Record<string, any>;
  assert.equal(blockedPayload.ok, true);
  assert.equal(blockedPayload.status, 'completed');
  assert.equal(blockedPayload.reviewDecision, 'BLOCKED');
  const blockedState = readJsonFile(join(blocked.stateDir, 'state.json'));
  assert.equal(blockedState.status, 'completed');
  assert.equal(blockedState.reviewDecision, 'BLOCKED');
  assert.equal(readEvents(blocked).length, 2);
});

// --- C1/C3/C4: status ------------------------------------------------------

test('status reads persisted success and failure states without writing and rejects missing or corrupt state with exit 2', () => {
  const success = buildFixture();
  assert.equal(dualRun(success).status, 0);
  const successBytes = stateBytes(success);
  const successEntries = readdirSync(success.stateDir).sort();
  const successEvents = readEvents(success).length;
  const successStatus = dualStatus(success);
  assert.equal(successStatus.status, 0, `${successStatus.stdout}\n${successStatus.stderr}`);
  assert.equal(successStatus.stderr, '');
  const successPayload = JSON.parse(successStatus.stdout) as Record<string, any>;
  assert.equal(successPayload.schemaVersion, 1);
  assert.equal(successPayload.ok, true);
  assert.equal(successPayload.command, 'status');
  assert.equal(successPayload.workflowId, success.plan.workflowId);
  assert.equal(successPayload.status, 'completed');
  assert.equal(successPayload.statePath, join(success.stateDir, 'state.json'));
  assert.equal(successPayload.seatsBySeatId[success.builderSeatId].role, 'builder');
  assert.equal(successPayload.seatsBySeatId[success.reviewerSeatId].role, 'auditor');
  assert.equal(stateBytes(success), successBytes);
  assert.deepEqual(readdirSync(success.stateDir).sort(), successEntries);
  assert.equal(readEvents(success).length, successEvents);
  const failed = buildFixture({ builderAction: 'no-receipt' });
  assert.equal(dualRun(failed).status, 1);
  const failedBytes = stateBytes(failed);
  const failedStatus = dualStatus(failed);
  assert.equal(failedStatus.status, 0, `${failedStatus.stdout}\n${failedStatus.stderr}`);
  const failedPayload = JSON.parse(failedStatus.stdout) as Record<string, any>;
  assert.equal(failedPayload.command, 'status');
  assert.equal(failedPayload.status, 'failed');
  assert.equal(failedPayload.error.code, 'builder_not_delivered');
  assert.equal(stateBytes(failed), failedBytes);
  const missingDir = join(tempRoot(), 'absent');
  const missing = runCli(tempRoot(), ['dual-seat', 'status', `--state-dir=${missingDir}`, '--json'], failed.flowHome);
  assertJsonError(missing, 'state_not_found');
  assert.equal(existsSync(missingDir), false);
  const corruptDir = join(tempRoot(), 'corrupt');
  mkdirSync(corruptDir);
  const corruptPath = join(corruptDir, 'state.json');
  writeFileSync(corruptPath, '{"schemaVersion":1,');
  const corrupt = runCli(corruptDir, ['dual-seat', 'status', `--state-dir=${corruptDir}`, '--json'], failed.flowHome);
  assertJsonError(corrupt, 'state_invalid');
  assert.equal(readFileSync(corruptPath, 'utf8'), '{"schemaVersion":1,');
  assert.deepEqual(readdirSync(corruptDir), ['state.json']);
});

// --- REWORK-01 C4: no-estimate read-only eligibility on every candidate ---

test('no-estimate auditor and reviewer configured with a writable executor are rejected before the reviewer starts', () => {
  for (const reviewerRole of ['auditor', 'reviewer'] as const) {
    const fx = buildFixture({ reviewerRole, reviewerReadOnly: false, reviewerEstimatePrimary: null });
    const result = dualRun(fx);
    assert.equal(result.status, 1, `${reviewerRole}: ${result.stdout}\n${result.stderr}`);
    const payload = JSON.parse(result.stdout) as Record<string, any>;
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'reviewer_readonly_gate');
    const state = readJsonFile(join(fx.stateDir, 'state.json'));
    assert.equal(state.status, 'failed');
    assert.equal(state.phase, 'reviewer');
    assert.equal(state.code, 'reviewer_readonly_gate');
    assert.match(state.message, /not read-only for role/);
    assert.match(state.message, /reviewer-model/);
    assert.notEqual(state.status, 'completed');
    const events = readEvents(fx);
    assert.equal(events.length, 1, 'only the builder may run');
    assert.equal(events[0]?.seat, 'builder');
    assert.equal(existsSync(join(fx.stateDir, 'reviewer-result.json')), false);
    assert.equal(state.reviewer.runId, null);
    assert.equal(existsSync(join(fx.reviewerDir, fx.reviewerChangedPath)), false);
  }
});

test('no-estimate auditor and reviewer with all read-only candidates still complete', () => {
  for (const reviewerRole of ['auditor', 'reviewer'] as const) {
    const fx = buildFixture({ reviewerRole, reviewerEstimatePrimary: null });
    const result = dualRun(fx);
    assert.equal(result.status, 0, `${reviewerRole}: ${result.stdout}\n${result.stderr}`);
    const payload = JSON.parse(result.stdout) as Record<string, any>;
    assert.equal(payload.ok, true);
    assert.equal(payload.status, 'completed');
    const state = readJsonFile(join(fx.stateDir, 'state.json'));
    assert.equal(state.status, 'completed');
    const events = readEvents(fx);
    assert.equal(events.length, 2);
    assert.equal(events[0]?.seat, 'builder');
    assert.equal(events[1]?.seat, 'reviewer');
    assert.equal(existsSync(join(fx.stateDir, 'reviewer-result.json')), true);
  }
});

test('no-estimate mixed read-only and writable candidate pools reject before any candidate starts', () => {
  const orders = [
    ['reviewer-model', 'writable-reviewer'],
    ['writable-reviewer', 'reviewer-model'],
  ];
  for (const prefer of orders) {
    const fx = buildFixture({ reviewerRole: 'auditor', reviewerEstimatePrimary: null });
    const marker = join(fx.root, 'writable-reviewer-started');
    fx.modelsConfig.executors['writable-reviewer-exec'] = {
      command: [process.execPath, '-e', `require('node:fs').writeFileSync(${JSON.stringify(marker)},'started')`, '--', '{receipt}'],
    };
    fx.modelsConfig.models['writable-reviewer'] = { executor: 'writable-reviewer-exec', model: 'fake-writable-reviewer' };
    fx.modelsConfig.profiles.auditor.prefer = [...prefer];
    writeJsonFile(fx.modelsPath, fx.modelsConfig);
    const result = dualRun(fx);
    assert.equal(result.status, 1, `${prefer.join('>')}: ${result.stdout}\n${result.stderr}`);
    const payload = JSON.parse(result.stdout) as Record<string, any>;
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'reviewer_readonly_gate');
    const state = readJsonFile(join(fx.stateDir, 'state.json'));
    assert.equal(state.status, 'failed');
    assert.equal(state.phase, 'reviewer');
    assert.equal(state.code, 'reviewer_readonly_gate');
    assert.match(state.message, /not read-only for role/);
    assert.match(state.message, /writable-reviewer/);
    const events = readEvents(fx);
    assert.equal(events.length, 1, 'neither the read-only nor the writable reviewer candidate may start');
    assert.equal(events[0]?.seat, 'builder');
    assert.equal(existsSync(marker), false);
    assert.equal(existsSync(join(fx.stateDir, 'reviewer-result.json')), false);
    assert.equal(existsSync(join(fx.reviewerDir, fx.reviewerChangedPath)), false);
  }
});
