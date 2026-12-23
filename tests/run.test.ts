import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AGENT_RUN_LOG_RELATIVE, QUOTA_LOG_RELATIVE, RunInputError, renderRunReport, runTask } from '../src/commands/run.ts';
import { readAgentRunRecords, runnerLedgerPaths } from '../src/core/agent-runs.ts';
import { canonicalAuthoringTaskBookDigest } from '../src/core/authoring-source-evidence.ts';
import type { RunResult } from '../src/commands/run.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const TASK = join(ROOT, 'tests/fixtures/brief/valid.json');

// PF-EFF-04: git projects write the dispatch/quota ledgers under $FLOW_HOME. This file is
// its own operator home so no test ever touches the developer's real ~/.project-flow.
const FLOW_HOME = mkdtempSync(join(tmpdir(), 'flow-run-home-'));
process.env.FLOW_HOME = FLOW_HOME;

interface CliRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

function cli(args: string[], cwd: string): CliRun {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-run-'));
}

function initializeGit(dir: string): string {
  execFileSync('git', ['init', '--quiet'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: dir });
  writeFileSync(join(dir, 'baseline.txt'), 'baseline\n');
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'baseline'], { cwd: dir });
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
}

function writeTask(dir: string, value: Record<string, unknown>): string {
  const path = join(dir, 'task.json');
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return path;
}

interface FakeModelsOptions {
  /** Per-candidate [stdout, stderr, exit code]; `process.execPath -e` pretends to be the executor. */
  beads: Array<{ stdout?: string; stderr?: string; code?: number; script?: string; readOnly?: boolean; timeoutMs?: number }>;
  maxAttempts?: number;
  /** Generated profile name; defaults to probe. */
  profile?: string;
  /** Optional roles mapping. */
  roles?: Record<string, string>;
  /** Append `-o {receipt}` to verify absolute receipt path injection. */
  receipt?: boolean;
  /** Capture stdout as the receipt (CLIs without a receipt-file option). */
  receiptVia?: boolean;
  /** Mark every fake executor as read-only for role-gating tests. */
  readOnly?: boolean;
}

/** Write a models.json whose executors are node one-liners; return its path. */
function writeModels(dir: string, options: FakeModelsOptions): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  options.beads.forEach((bead, index) => {
    const id = `bead${index}`;
    const script = bead.script ?? `process.stdout.write(${JSON.stringify(bead.stdout ?? '')});process.stderr.write(${JSON.stringify(
      bead.stderr ?? '',
    )});process.exit(${bead.code ?? 0});`;
    const extra = options.receipt === true ? ['--', '-o', '{receipt}'] : [];
    executors[`fake${index}`] = {
      command: [process.execPath, '-e', script, ...extra],
      ...(options.receiptVia === true ? { receiptVia: 'stdout' } : {}),
      ...(bead.readOnly === true || options.readOnly === true ? { readOnly: true } : {}),
      ...(bead.timeoutMs !== undefined ? { timeoutMs: bead.timeoutMs } : {}),
    };
    models[id] = { executor: `fake${index}`, model: `model-${index}` };
    prefer.push(id);
  });
  const profileName = options.profile ?? 'probe';
  const config = {
    schemaVersion: 1,
    executors,
    models,
    profiles: { [profileName]: { prefer } },
    ...(options.roles !== undefined ? { roles: options.roles } : {}),
    retry: { maxAttempts: options.maxAttempts ?? 3 },
  };
  const path = join(dir, 'models.json');
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  return path;
}

function readJsonl(path: string): Array<Record<string, unknown>> {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

// PF-EFF-04: the ledger files follow the production location rule (external per git clone,
// in-worktree only for non-git scratch dirs) so assertions test behaviour, not a hard-coded path.
function ledgerLines(dir: string): Array<Record<string, unknown>> {
  return readJsonl(runnerLedgerPaths(dir).quota);
}

function agentRunLines(dir: string): Array<Record<string, unknown>> {
  return readJsonl(runnerLedgerPaths(dir).agentRuns);
}

test('run rejects a malformed dispatch_contract before starting the executor or writing ledgers', () => {
  const dir = tempDir();
  const sentinel = join(dir, 'executor-started');
  const taskPath = writeTask(dir, {
    id: 'RUN-SEAL-INVALID', role: 'builder', objective: 'Reject an invalid contract',
    criteria: [{ id: 'C1' }], allowed_paths: ['src/**'], dispatch_contract: [],
  });
  const modelsPath = writeModels(dir, { beads: [{
    script: `require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'started');`,
  }] });
  const result = cli(['run', `--task=${taskPath}`, `--models=${modelsPath}`, '--profile=probe'], dir);

  assert.match(result.stderr, /dispatch_contract.*object/);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.equal(existsSync(sentinel), false);
  const ledger = runnerLedgerPaths(dir);
  assert.equal(existsSync(ledger.agentRuns), false);
  assert.equal(existsSync(ledger.quota), false);
});

function run(options: Partial<Parameters<typeof runTask>[0]> & { dir: string; modelsPath: string }): RunResult {
  return runTask({
    taskPath: TASK,
    profile: 'probe',
    cwd: ROOT,
    dryRun: false,
    ...options,
  } as Parameters<typeof runTask>[0]);
}

function contractTask(dir: string, id: string, delivery: Record<string, unknown> = {}): string {
  return writeTask(dir, {
    id,
    title: `Task ${id}`,
    role: 'builder',
    objective: 'Verify the delivery contract.',
    criteria: [{ id: 'A1', statement: 'A1 produces a verified receipt.' }],
    reviewer: 'lead',
    allowed_paths: ['tests/**', 'docs/engineering/tasks/**'],
    forbidden_paths: [],
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No documentation changes are required.' },
    delivery: { requireCommit: false, checkReturn: false, ...delivery },
  });
}

/** A task package with neither estimate nor delivery: the legacy shape PF-ROUTING-02A-FIX2 tightens. */
function legacyTask(dir: string, id: string): string {
  return writeTask(dir, {
    id,
    title: `Task ${id}`,
    role: 'builder',
    objective: 'Verify the legacy delivery verdict.',
    criteria: [{ id: 'A1', statement: 'A1 delivers a receipt.' }],
    reviewer: 'lead',
    allowed_paths: ['tests/**', 'docs/engineering/tasks/**'],
    forbidden_paths: [],
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No documentation changes are required.' },
  });
}

/** The minimal valid legacy receipt: front matter fence plus doc_type, without the six new fields. */
function legacyReceipt(): string {
  return [
    '---',
    'title: Legacy receipt',
    'doc_type: delivery_receipt',
    '---',
    '',
    'Existing legacy receipt body.',
    '',
  ].join('\n');
}

function contractReceipt(taskId: string, extra = ''): string {
  return [
    '---',
    `title: ${taskId}`,
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: builder',
    'last_verified: 2026-12-03',
    'verified_against: test-base',
    '---',
    '',
    `# Delivery ${taskId}`,
    '',
    'A1 receipt evidence.',
    '',
    '## 验证证据',
    '',
    '- 先红: exit 1; 后绿: exit 0.',
    '',
    '## 变更文件',
    '',
    '- `tests/run.test.ts`',
    '',
    '## 未验证',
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
    '- question: Is this ready?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Review can proceed',
    '',
    extra,
  ].join('\n');
}

function writeReceiptScript(text: string): string {
  return `const fs=require('node:fs');const path=require('node:path');const target=process.argv[process.argv.length - 1];fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,${JSON.stringify(text)});`;
}

test('dry run only lists commands: no process, no ledger, exit 0', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{}, {}], receipt: true });
  const result = cli(['run', `--task=${TASK}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--dry-run', '--json'], dir);

  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout) as RunResult;
  assert.equal(payload.ok, true);
  assert.equal(payload.attempts.length, 2);
  assert.equal(payload.model, 'bead0', 'a dry run reports the first candidate, not the last');
  assert.equal(payload.attempts[0]?.dryRun, true);
  assert.deepEqual(payload.attempts[0]?.command, [
    process.execPath,
    '-e',
    'process.stdout.write("");process.stderr.write("");process.exit(0);',
    '--',
    '-o',
    join(dir, 'docs/engineering/tasks/交付-P0C-02.md'),
  ]);
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false, 'a dry run must not write the ledger');
});

test('contract receipt from stdout and file channels is delivered only after validation', () => {
  for (const channel of ['stdout', 'file'] as const) {
    const dir = tempDir();
    const taskPath = contractTask(dir, `T-RECEIPT-${channel.toUpperCase()}`);
    const receipt = contractReceipt(`T-RECEIPT-${channel.toUpperCase()}`);
    const models = writeModels(dir, {
      beads: [{
        ...(channel === 'stdout' ? { stdout: receipt } : { script: writeReceiptScript(receipt) }),
      }],
      ...(channel === 'stdout' ? { receiptVia: true } : { receipt: true }),
    });

    const result = run({ dir, modelsPath: models, taskPath });
    assert.equal(result.ok, true, `${channel}: ${JSON.stringify(result)}`);
    assert.equal(result.delivered, true);
    assert.equal(result.deliveryFailure, undefined);
    assert.equal(result.attempts[0]?.exitCode, 0);
    assert.equal(readFileSync(join(dir, result.receiptPath), 'utf8'), receipt);
  }
});

test('empty stdout receipt is missing_receipt and CLI exits 1 although the executor exits 0', () => {
  const dir = tempDir();
  const id = 'T-EMPTY-RECEIPT';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, { beads: [{}], receiptVia: true });
  const result = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json',
  ], dir);

  assert.equal(result.status, 1);
  const payload = JSON.parse(result.stdout) as RunResult;
  assert.equal(payload.attempts[0]?.exitCode, 0);
  assert.equal(payload.deliveryFailure, 'missing_receipt', result.stdout);
  assert.equal(payload.delivered, false);
  assert.equal(payload.ok, false);
  assert.equal(agentRunLines(dir)[0]?.exitCode, 0);
  assert.equal(agentRunLines(dir)[0]?.failure, 'other');
  assert.equal(agentRunLines(dir)[0]?.delivered, false);
  assert.equal(agentRunLines(dir)[0]?.ok, false);
});

test('unchanged, wrong-task and symlink-escape receipts are rejected', () => {
  const staleDir = tempDir();
  const staleId = 'T-STALE-RECEIPT';
  const staleTask = contractTask(staleDir, staleId);
  const staleText = contractReceipt(staleId);
  const stalePath = join(staleDir, 'docs/engineering/tasks', `交付-${staleId}.md`);
  mkdirSync(join(staleDir, 'docs/engineering/tasks'), { recursive: true });
  writeFileSync(stalePath, staleText);
  const staleModels = writeModels(staleDir, { beads: [{}], receipt: true });
  const stale = run({ dir: staleDir, modelsPath: staleModels, taskPath: staleTask });
  assert.equal(stale.deliveryFailure, 'invalid_receipt');
  assert.equal(stale.delivered, false);
  assert.match(stale.attempts[0]?.signal ?? '', /unchanged/);

  const wrongDir = tempDir();
  const wrongId = 'T-WRONG-RECEIPT';
  const wrongTask = contractTask(wrongDir, wrongId);
  const wrongModels = writeModels(wrongDir, {
    beads: [{ stdout: contractReceipt('T-ANOTHER-TASK') }],
    receiptVia: true,
  });
  const wrong = run({ dir: wrongDir, modelsPath: wrongModels, taskPath: wrongTask });
  assert.equal(wrong.deliveryFailure, 'invalid_receipt');
  assert.equal(wrong.delivered, false);
  assert.match(wrong.attempts[0]?.signal ?? '', /does not belong/);

  const escapeDir = tempDir();
  const escapeId = 'T-SYMLINK-RECEIPT';
  const escapeTask = contractTask(escapeDir, escapeId);
  const receiptPath = join(escapeDir, 'docs/engineering/tasks', `交付-${escapeId}.md`);
  mkdirSync(join(escapeDir, 'docs/engineering/tasks'), { recursive: true });
  const outsidePath = join(escapeDir, '..', `${escapeId}-outside.md`);
  writeFileSync(outsidePath, 'old');
  symlinkSync(outsidePath, receiptPath);
  const escapeModels = writeModels(escapeDir, {
    beads: [{ script: writeReceiptScript(contractReceipt(escapeId)) }],
    receipt: true,
  });
  const escape = run({ dir: escapeDir, modelsPath: escapeModels, taskPath: escapeTask });
  assert.equal(escape.deliveryFailure, 'invalid_receipt');
  assert.equal(escape.delivered, false);
  assert.match(escape.attempts[0]?.signal ?? '', /symlink escapes/);
  rmSync(outsidePath, { force: true });
});

test('dry-run proves it starts no executor and brief agrees with preview contract facts', () => {
  const dir = tempDir();
  const marker = join(dir, 'executor-started');
  const taskPath = writeTask(dir, {
    id: 'T-BRIEF-PREVIEW',
    title: 'Shared estimate and delivery facts',
    role: 'builder',
    objective: 'Compare the task brief with dispatch preview.',
    criteria: [{ id: 'A1', statement: 'The contract is rendered consistently.' }],
    estimate: {
      minutes: 18,
      extensionMinutes: 9,
      confidence: 'medium',
      basis: 'Focused fake-executor coverage.',
      primary: 'bead0',
      agent: 'copilot',
      model: 'model-0',
      effort: null,
      fallback: ['bead1'],
      calls: 3,
      tokens: 1200,
    },
    delivery: { requireCommit: false, checkReturn: true, base: 'HEAD' },
    experience: { note: 'cross-entry consistency searched.' },
    doc_impact: { note: 'No document update is required for this fixture.' },
  });
  const baseSha = initializeGit(dir);
  const models = writeModels(dir, {
    beads: [
      { script: `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started')` },
      { script: `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started')` },
    ],
  });

  const brief = cli(['brief', `--task=${taskPath}`], dir);
  assert.equal(brief.status, 0, brief.stderr);
  const preview = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--dry-run', '--json',
  ], dir);
  assert.equal(preview.status, 0, preview.stderr);
  const payload = JSON.parse(preview.stdout) as RunResult;

  assert.deepEqual(payload.estimate, {
    minutes: 18,
    extensionMinutes: 9,
    confidence: 'medium',
    basis: 'Focused fake-executor coverage.',
    source: 'package',
    primary: 'bead0',
    agent: 'copilot',
    model: 'model-0',
    effort: null,
    fallback: ['bead1'],
    calls: 3,
    tokens: 1200,
  });
  assert.deepEqual(payload.delivery, { requireCommit: false, checkReturn: true, base: 'HEAD' });
  assert.equal(payload.baseSha, baseSha);
  assert.equal(payload.frozenPrimary, 'bead0');
  assert.deepEqual(payload.frozenFallback, ['bead1']);
  assert.match(brief.stdout, /- Effective minutes: 18/);
  assert.match(brief.stdout, /- Extension minutes: 9/);
  assert.match(brief.stdout, /- Primary: bead0/);
  assert.match(brief.stdout, /- Fallback identities: bead1/);
  assert.match(brief.stdout, /- requireCommit: false/);
  assert.match(brief.stdout, /- checkReturn: true/);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false);
  assert.equal(existsSync(join(dir, AGENT_RUN_LOG_RELATIVE)), false);
});

test('a nonzero local child with partial receipt keeps its exit code separate from CLI status', () => {
  const dir = tempDir();
  const id = 'T-PARTIAL-RECEIPT';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, {
    beads: [{
      script: `${writeReceiptScript('partial artifact')}process.exit(7);`,
    }],
    receipt: true,
  });
  const result = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json',
  ], dir);

  assert.equal(result.status, 1, 'the CLI uses its own failure exit code');
  const payload = JSON.parse(result.stdout) as RunResult;
  assert.equal(payload.attempts[0]?.exitCode, 7, 'the child process exit code is retained');
  assert.equal(payload.delivered, false);
  assert.equal(payload.ok, false);
  assert.equal(agentRunLines(dir)[0]?.exitCode, 7);
  assert.equal(agentRunLines(dir)[0]?.failure, 'other');
  assert.equal(agentRunLines(dir)[0]?.delivered, false);
  assert.equal(readFileSync(join(dir, payload.receiptPath), 'utf8'), 'partial artifact');
});

test('checkReturn-only resolves delivery.base in preview and run; explicit false flags still require decisions', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir, {
    id: 'T-CHECK-RETURN-ONLY',
    title: 'check-return only',
    role: 'builder',
    objective: 'Verify check-return without requiring a commit.',
    criteria: [{ id: 'K1', statement: 'Check the receipt.' }],
    allowed_paths: ['tests/**', 'docs/engineering/tasks/**'],
    forbidden_paths: [],
    delivery: { checkReturn: true, base: 'HEAD' },
  });
  const baseSha = initializeGit(dir);
  const receipt = [
    '---',
    'title: T-CHECK-RETURN-ONLY',
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: builder',
    'last_verified: 2026-12-03',
    'verified_against: baseline',
    '---',
    '',
    '# T-CHECK-RETURN-ONLY',
    '',
    '## 需要决定',
    '',
    '- needs: lead',
    '- blocking: false',
    '- question: Is this ready?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Review can proceed',
    '',
  ].join('\n');
  const models = writeModels(dir, { beads: [{ stdout: receipt }], receiptVia: true });

  const preview = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--dry-run', '--json',
  ], dir);
  assert.equal(preview.status, 0, `${preview.stdout}\n${preview.stderr}`);
  const previewResult = JSON.parse(preview.stdout) as RunResult;
  assert.equal(previewResult.baseSha, baseSha);
  assert.equal(previewResult.delivery.checkReturn, true);
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false);

  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.baseSha, baseSha);
  assert.equal(result.deliveryFailure, 'verification_failed');
  assert.equal(result.delivered, true);
  assert.equal(result.ok, false);
  assert.equal(result.checkReturn?.exitCode, 1);
  assert.equal(result.checkReturn?.errors > 0, true);
  assert.equal(agentRunLines(dir)[0]?.delivered, true);
  assert.equal(agentRunLines(dir)[0]?.ok, false);
  assert.equal(agentRunLines(dir)[0]?.deliveryFailure, 'verification_failed');

  const noFlagsTask = writeTask(dir, {
    id: 'T-EMPTY-DELIVERY',
    title: 'empty delivery contract',
    role: 'builder',
    objective: 'Require the decision template for a present delivery block.',
    criteria: [{ id: 'K1', statement: 'Check the receipt.' }],
    delivery: {},
  });
  const noDecisionReceipt = receipt.replaceAll('T-CHECK-RETURN-ONLY', 'T-EMPTY-DELIVERY').replace(/## 需要决定[\s\S]*$/, '');
  const noDecisionModels = writeModels(dir, { beads: [{ stdout: noDecisionReceipt }], receiptVia: true });
  const noDecision = run({ dir, modelsPath: noDecisionModels, taskPath: noFlagsTask });
  assert.equal(noDecision.deliveryFailure, 'invalid_receipt');
  assert.match(noDecision.attempts[0]?.signal ?? '', /需要决定/);
});

test('check-return warnings pass, content errors fail, and checker infrastructure failures stay distinct', () => {
  const warningDir = tempDir();
  const warningTask = contractTask(warningDir, 'T-CHECK-WARNINGS', { checkReturn: true, base: 'HEAD' });
  const warningModels = writeModels(warningDir, {
    beads: [{ stdout: contractReceipt('T-CHECK-WARNINGS') }],
    receiptVia: true,
  });
  initializeGit(warningDir);
  const warningResult = run({ dir: warningDir, modelsPath: warningModels, taskPath: warningTask });
  assert.equal(warningResult.deliveryFailure, undefined);
  assert.equal(warningResult.delivered, true);
  assert.equal(warningResult.ok, true);
  assert.equal(warningResult.checkReturn?.exitCode, 0);
  assert.equal(warningResult.checkReturn?.errors, 0);
  assert.ok((warningResult.checkReturn?.warnings.length ?? 0) > 0);

  const infraDir = tempDir();
  const infraTask = contractTask(infraDir, 'T-CHECK-INFRA', { checkReturn: true, base: 'HEAD' });
  const infraModels = writeModels(infraDir, {
    beads: [{
      script: `${writeReceiptScript(contractReceipt('T-CHECK-INFRA'))}require('node:fs').unlinkSync(${JSON.stringify(infraTask)});`,
    }],
    receipt: true,
  });
  initializeGit(infraDir);
  const infraResult = run({ dir: infraDir, modelsPath: infraModels, taskPath: infraTask });
  assert.equal(infraResult.deliveryFailure, 'infrastructure_failed');
  assert.equal(infraResult.delivered, true);
  assert.equal(infraResult.ok, false);
  assert.equal(infraResult.checkReturn?.exitCode, 2);
  assert.equal(infraResult.checkReturn?.errors, 0);
  assert.match(infraResult.checkReturn?.warnings[0] ?? '', /not found/);
});

test('legacy receipt and v1 quota/agent-run ledger rows remain readable', () => {
  const dir = tempDir();
  const evidenceDir = join(dir, 'docs/engineering/evidence');
  mkdirSync(evidenceDir, { recursive: true });
  const oldQuota = {
    schemaVersion: 1,
    at: '2026-12-01T10:00:00.000Z',
    runId: 'legacy-quota',
    taskId: 'P0C-02',
    role: 'builder',
    profile: 'probe',
    model: 'bead0',
    executor: 'fake0',
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 1,
    receiptPath: 'docs/engineering/tasks/交付-P0C-02.md',
  };
  writeFileSync(join(dir, QUOTA_LOG_RELATIVE), `${JSON.stringify(oldQuota)}\n`);
  const oldAgentRun = {
    schemaVersion: 1,
    at: '2026-12-01T10:00:00.000Z',
    runId: 'legacy-agent',
    taskId: 'P0C-02',
    role: 'builder',
    profile: 'probe',
    model: 'bead0',
    executor: 'fake0',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 1,
    receiptPath: 'docs/engineering/tasks/交付-P0C-02.md',
  };
  writeFileSync(join(dir, AGENT_RUN_LOG_RELATIVE), `${JSON.stringify(oldAgentRun)}\n`);
  const oldReceipt = [
    '---',
    'title: Old receipt',
    'doc_type: delivery_receipt',
    '---',
    '',
    'Existing legacy receipt body.',
    '',
  ].join('\n');
  const models = writeModels(dir, { beads: [{ stdout: oldReceipt }], receiptVia: true });

  const result = run({ dir, modelsPath: models });
  assert.equal(result.ok, true);
  assert.equal(result.delivered, true);
  assert.equal(readFileSync(join(dir, result.receiptPath), 'utf8'), oldReceipt);
  assert.deepEqual(ledgerLines(dir)[0], oldQuota);

  const parsedRuns = cli(['runs', `--dir=${dir}`, '--task=P0C-02', '--json'], dir);
  assert.equal(parsedRuns.status, 0, parsedRuns.stderr);
  const records = (JSON.parse(parsedRuns.stdout) as { records: Array<Record<string, unknown>> }).records;
  const legacyRecord = records.find((record) => record.runId === 'legacy-agent');
  assert.ok(legacyRecord);
  assert.equal('delivered' in legacyRecord, false);
  assert.equal('ok' in legacyRecord, false);
});

test('legacy packages obey the A3 delivery verdict', () => {
  // (a) exit 0 but no receipt at the agreed path -> missing_receipt, CLI exit 1.
  const noneDir = tempDir();
  const noneTask = legacyTask(noneDir, 'T-LEGACY-NONE');
  const noneModels = writeModels(noneDir, { beads: [{}], receipt: true });
  const noneCli = cli(
    ['run', `--task=${noneTask}`, '--profile=probe', `--models=${noneModels}`, `--dir=${noneDir}`, '--json'],
    noneDir,
  );
  assert.equal(noneCli.status, 1, noneCli.stdout);
  const none = JSON.parse(noneCli.stdout) as RunResult;
  assert.equal(none.attempts[0]?.exitCode, 0);
  assert.equal(none.delivered, false);
  assert.equal(none.ok, false);
  assert.equal(none.deliveryFailure, 'missing_receipt');
  const noneRow = agentRunLines(noneDir)[0];
  assert.equal(noneRow?.exitCode, 0, 'the v1 projection keeps the real process exit code');
  assert.equal(noneRow?.failure, 'other');
  assert.equal(noneRow?.delivered, false);
  assert.equal(noneRow?.ok, false);

  // (b) chat-only stdout counts as no receipt produced.
  const chatDir = tempDir();
  const chatTask = legacyTask(chatDir, 'T-LEGACY-CHAT');
  const chatModels = writeModels(chatDir, { beads: [{ stdout: 'All work finished, tests pass.\n' }], receiptVia: true });
  const chat = run({ dir: chatDir, modelsPath: chatModels, taskPath: chatTask });
  assert.equal(chat.deliveryFailure, 'missing_receipt');
  assert.equal(chat.delivered, false);
  assert.equal(chat.ok, false);

  // (c) an unchanged pre-existing receipt -> invalid_receipt.
  const staleDir = tempDir();
  const staleTask = legacyTask(staleDir, 'T-LEGACY-STALE');
  mkdirSync(join(staleDir, 'docs/engineering/tasks'), { recursive: true });
  writeFileSync(join(staleDir, 'docs/engineering/tasks', '交付-T-LEGACY-STALE.md'), legacyReceipt());
  const staleModels = writeModels(staleDir, { beads: [{}], receipt: true });
  const stale = run({ dir: staleDir, modelsPath: staleModels, taskPath: staleTask });
  assert.equal(stale.deliveryFailure, 'invalid_receipt');
  assert.equal(stale.delivered, false);
  assert.equal(stale.ok, false);

  // (d) a valid receipt produced by this attempt -> delivered/ok/exit 0; parsing and selection unchanged.
  const okDir = tempDir();
  const okTask = legacyTask(okDir, 'T-LEGACY-OK');
  const okModels = writeModels(okDir, { beads: [{ script: writeReceiptScript(legacyReceipt()) }], receipt: true });
  const okCli = cli(
    ['run', `--task=${okTask}`, '--profile=probe', `--models=${okModels}`, `--dir=${okDir}`, '--json'],
    okDir,
  );
  assert.equal(okCli.status, 0, `${okCli.stdout}\n${okCli.stderr}`);
  const ok = JSON.parse(okCli.stdout) as RunResult;
  assert.equal(ok.delivered, true);
  assert.equal(ok.ok, true);
  assert.equal(ok.deliveryFailure, undefined);
  assert.equal(ok.model, 'bead0', 'legacy profile selection is unchanged');
  assert.equal(ok.receiptPath, 'docs/engineering/tasks/交付-T-LEGACY-OK.md');
});

function receiptRelativeFor(id: string): string {
  return `docs/engineering/tasks/交付-${id}.md`;
}

function gitCommitScript(paths: string[]): string {
  const add = `cp.execFileSync('git',['add','--',${paths.map((path) => JSON.stringify(path)).join(',')}]);`;
  return `const cp=require('node:child_process');${add}cp.execFileSync('git',['commit','--quiet','-m','deliver']);`;
}

test('requireCommit end-to-end: committed receipt delivers; missing commit and blob mismatch do not', () => {
  const okDir = tempDir();
  const okId = 'T-COMMIT-OK';
  const okTask = contractTask(okDir, okId, { requireCommit: true });
  const okBase = initializeGit(okDir);
  const okScript = `${writeReceiptScript(contractReceipt(okId))}${gitCommitScript([receiptRelativeFor(okId)])}`;
  const okModels = writeModels(okDir, { beads: [{ script: okScript }], receipt: true });
  const okResult = run({ dir: okDir, modelsPath: okModels, taskPath: okTask });
  assert.equal(okResult.baseSha, okBase);
  assert.equal(okResult.deliveryFailure, undefined, okResult.attempts[0]?.signal);
  assert.equal(okResult.delivered, true);
  assert.equal(okResult.ok, true);

  const missId = 'T-COMMIT-MISSING';
  const missTask = contractTask(okDir, missId, { requireCommit: true });
  const missModels = writeModels(okDir, {
    beads: [{ script: writeReceiptScript(contractReceipt(missId)) }],
    receipt: true,
  });
  const missCli = cli([
    'run', `--task=${missTask}`, '--profile=probe', `--models=${missModels}`, `--dir=${okDir}`, '--json',
  ], okDir);
  assert.equal(missCli.status, 1);
  const miss = JSON.parse(missCli.stdout) as RunResult;
  assert.equal(miss.deliveryFailure, 'missing_commit', missCli.stdout);
  assert.equal(miss.delivered, false);
  assert.equal(miss.ok, false);
  const missRows = agentRunLines(okDir);
  assert.equal(missRows[missRows.length - 1]?.exitCode, 0);
  assert.equal(missRows[missRows.length - 1]?.failure, 'other');
  assert.equal(missRows[missRows.length - 1]?.delivered, false);

  const blobId = 'T-COMMIT-BLOB';
  const blobTask = contractTask(okDir, blobId, { requireCommit: true });
  const blobScript = [
    writeReceiptScript(contractReceipt(blobId)),
    gitCommitScript([receiptRelativeFor(blobId)]),
    `require('node:fs').appendFileSync(${JSON.stringify(join(okDir, receiptRelativeFor(blobId)))},'\\n');`,
  ].join('');
  const blobModels = writeModels(okDir, { beads: [{ script: blobScript }], receipt: true });
  const blob = run({ dir: okDir, modelsPath: blobModels, taskPath: blobTask });
  assert.equal(blob.deliveryFailure, 'invalid_commit');
  assert.equal(blob.delivered, false);
  assert.match(blob.attempts[0]?.signal ?? '', /differs from the verified receipt/);

  const extraId = 'T-COMMIT-EXTRA';
  const extraTask = contractTask(okDir, extraId, { requireCommit: true });
  const extraScript = [
    `require('node:fs').writeFileSync('notes.txt','outside\\n');`,
    writeReceiptScript(contractReceipt(extraId)),
    gitCommitScript(['notes.txt', receiptRelativeFor(extraId)]),
  ].join('');
  const extraModels = writeModels(okDir, { beads: [{ script: extraScript }], receipt: true });
  const extra = run({ dir: okDir, modelsPath: extraModels, taskPath: extraTask });
  assert.equal(extra.deliveryFailure, 'invalid_commit');
  assert.equal(extra.delivered, false);
  assert.match(extra.attempts[0]?.signal ?? '', /extra path outside allowed_paths: notes\.txt/);
});

test('nonzero exit with a sealed valid receipt records delivered per fact but never ok', () => {
  const dir = tempDir();
  const id = 'T-CRASH-SEALED';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, {
    beads: [{ script: `${writeReceiptScript(contractReceipt(id))}process.exit(9);` }],
    receipt: true,
  });
  const result = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json',
  ], dir);
  assert.equal(result.status, 1);
  const payload = JSON.parse(result.stdout) as RunResult;
  assert.equal(payload.attempts[0]?.exitCode, 9);
  assert.equal(payload.delivered, true, 'the attempt-owned valid receipt on disk is sealed, not discarded');
  assert.equal(payload.ok, false);
  assert.equal(payload.deliveryFailure, undefined);
  assert.equal(agentRunLines(dir)[0]?.delivered, true);
  assert.equal(agentRunLines(dir)[0]?.ok, false);
  assert.equal(agentRunLines(dir)[0]?.failure, 'other');
  assert.equal(agentRunLines(dir)[0]?.exitCode, 9);
});

test('nonzero exit with requireCommit and an uncommitted receipt records delivered=false', () => {
  const dir = tempDir();
  const id = 'T-CRASH-NOCOMMIT';
  const taskPath = contractTask(dir, id, { requireCommit: true });
  initializeGit(dir);
  const models = writeModels(dir, {
    beads: [{ script: `${writeReceiptScript(contractReceipt(id))}process.exit(9);` }],
    receipt: true,
  });
  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.attempts[0]?.exitCode, 9);
  assert.equal(result.delivered, false);
  assert.equal(result.ok, false);
  assert.equal(result.deliveryFailure, undefined, 'the process failure is the record, not a delivery classification');
});

test('a quota attempt that sealed a receipt does not leak delivered into the fallback attempt', () => {
  const dir = tempDir();
  const id = 'T-QUOTA-SEALED';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, {
    beads: [
      { script: `${writeReceiptScript(contractReceipt(id))}process.stderr.write('429 Too Many Requests\\n');process.exit(1);` },
      { script: `${writeReceiptScript(contractReceipt(id))}process.exit(0);` },
    ],
    receipt: true,
  });
  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.attempts.length, 2);
  assert.equal(result.attempts[0]?.failure, 'quota');
  assert.equal(result.attempts[1]?.failure, 'other');
  assert.match(result.attempts[1]?.signal ?? '', /unchanged/);
  assert.equal(result.delivered, false, 'the final verdict follows the last attempt, not the sealed one');
  assert.equal(result.ok, false);
  const rows = agentRunLines(dir);
  assert.equal(rows[0]?.delivered, true);
  assert.equal(rows[0]?.ok, false);
  assert.equal(rows[1]?.delivered, false);
  assert.equal(rows[1]?.ok, false);
});

test('quota failure falls back to the next candidate and writes two ledger rows on success', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'Error: 429 Too Many Requests\n', code: 1 }, { script: writeReceiptScript(legacyReceipt()) }],
    receipt: true,
  });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, true);
  assert.equal(result.model, 'bead1');
  assert.equal(result.authBlocked, false);
  assert.equal(result.exhausted, false);
  assert.equal(result.attempts.length, 2);
  assert.equal(result.attempts[0]?.failure, 'quota');
  assert.match(result.attempts[0]?.signal ?? '', /429/);
  assert.equal(result.attempts[1]?.failure, 'none');

  const lines = ledgerLines(dir);
  assert.equal(lines.length, 2);
  assert.equal(lines[0]?.failure, 'quota');
  assert.equal(lines[0]?.taskId, 'P0C-02');
  assert.equal(lines[0]?.profile, 'probe');
  assert.equal(lines[0]?.role, 'builder');
  assert.equal(lines[1]?.failure, 'none');

  const runs = agentRunLines(dir);
  assert.equal(runs.length, 2);
  assert.equal(runs[0]?.taskId, 'P0C-02');
  assert.equal(runs[0]?.role, 'builder');
  assert.equal(runs[0]?.profile, 'probe');
  assert.equal(runs[0]?.attempt, 1);
  assert.equal(runs[0]?.failure, 'quota');
  assert.equal(runs[0]?.receiptPath, 'docs/engineering/tasks/交付-P0C-02.md');
  assert.equal(runs[1]?.attempt, 2);
  assert.equal(runs[1]?.failure, 'none');
  assert.equal(runs[0]?.runId, runs[1]?.runId);
});

test('an auth problem stops immediately, does not switch models and is not quota exhaustion', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: '401 unauthorized: not logged in\n', code: 1 }, { stdout: 'should not run\n' }],
  });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, false);
  assert.equal(result.authBlocked, true);
  assert.equal(result.exhausted, false);
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0]?.failure, 'auth');
});

test('other failures stop without fallback', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'command not found\n', code: 2 }, { stdout: 'should not run\n' }],
  });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, false);
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0]?.failure, 'other');
});

test('all candidates out of quota -> exhausted, CLI exits 1', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'usage limit reached\n', code: 1 }, { stderr: 'quota exceeded\n', code: 1 }],
    maxAttempts: 5,
  });
  const result = run({ dir, modelsPath: models });
  assert.equal(result.ok, false);
  assert.equal(result.exhausted, true);
  assert.equal(result.attempts.length, 2);
  assert.equal(ledgerLines(dir).length, 2);

  const cliResult = cli(['run', `--task=${TASK}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`], dir);
  assert.equal(cliResult.status, 1);
});

test('maxAttempts limits tries; with more candidates only the first N run', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'HTTP 429\n', code: 1 }, { stderr: 'HTTP 429\n', code: 1 }, { stdout: 'ok\n' }],
    maxAttempts: 2,
  });
  const result = run({ dir, modelsPath: models });
  assert.equal(result.attempts.length, 2);
  assert.equal(result.exhausted, true);
});

test('missing models.json exits 2 and names the problem', () => {
  const dir = tempDir();
  const result = cli(['run', `--task=${TASK}`, '--profile=probe', `--models=${join(dir, 'nope.json')}`, `--dir=${dir}`], dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Cannot find models\.json/);
});

test('unknown profile exits 2 and lists declared profiles', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{}] });
  const result = cli(['run', `--task=${TASK}`, '--profile=ghost', `--models=${models}`, `--dir=${dir}`], dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /No profile named "ghost"; declared profiles: probe/);
});

test('missing --task exits 2; --profile is optional and resolved from role', () => {
  const dir = tempDir();
  const missingTask = cli(['run', '--profile=probe'], dir);
  assert.equal(missingTask.status, 2);
  assert.match(missingTask.stderr, /Missing --task/);

  const models = writeModels(dir, {
    beads: [{ script: writeReceiptScript(legacyReceipt()) }],
    profile: 'builder',
    receipt: true,
  });
  const noProfile = cli(
    ['run', `--task=${TASK}`, `--models=${models}`, `--dir=${dir}`, '--json'],
    dir,
  );
  assert.equal(noProfile.status, 0, noProfile.stderr);
  const payload = JSON.parse(noProfile.stdout) as RunResult;
  assert.equal(payload.role, 'builder');
  assert.equal(payload.profile, 'builder');
  assert.equal(payload.receiptPath, 'docs/engineering/tasks/交付-P0C-02.md');
});

test('roles mapping points a task role at another profile', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ script: writeReceiptScript(legacyReceipt()) }],
    profile: 'fast-impl',
    roles: { builder: 'fast-impl' },
    receipt: true,
  });
  const result = cli(
    ['run', `--task=${TASK}`, `--models=${models}`, `--dir=${dir}`, '--json'],
    dir,
  );
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout) as RunResult;
  assert.equal(payload.profile, 'fast-impl');
  assert.equal(payload.role, 'builder');
});

test('auditor frozen primary requires a read-only executor', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir, {
    id: 'T-AUD-RO',
    title: 'Auditor read-only gate',
    role: 'auditor',
    objective: 'Verify the frozen primary is read-only.',
    criteria: [{ id: 'A1', statement: 'The auditor assignment is read-only.' }],
    reviewer: 'lead',
    estimate: { minutes: 5, basis: 'Read-only gate test.', primary: 'bead0' },
    delivery: { requireCommit: false, checkReturn: false },
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No document update.' },
  });
  const writable = writeModels(dir, { beads: [{ stdout: 'done\n' }] });
  const rejected = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${writable}`, `--dir=${dir}`, '--dry-run', '--json',
  ], dir);
  assert.equal(rejected.status, 2);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /not read-only for role/);

  const readOnly = writeModels(dir, { beads: [{ stdout: 'done\n' }], readOnly: true });
  const accepted = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${readOnly}`, `--dir=${dir}`, '--dry-run', '--json',
  ], dir);
  assert.equal(accepted.status, 0, accepted.stderr);
  const payload = JSON.parse(accepted.stdout) as RunResult;
  assert.equal(payload.frozenPrimary, 'bead0');
});

/** Task package with a frozen primary + ordered fallback for one role; used by the eligibility tests. */
function frozenChainTask(dir: string, id: string, role: string, fallback: string[]): string {
  return writeTask(dir, {
    id,
    title: `Frozen chain ${id}`,
    role,
    objective: 'Verify fallback aliases resolve like the primary.',
    criteria: [{ id: 'A1', statement: 'A1 the chain is eligible before launch.' }],
    reviewer: 'lead',
    estimate: { minutes: 5, basis: 'Fallback eligibility test.', primary: 'bead0', fallback },
    delivery: { requireCommit: false, checkReturn: false },
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No document update.' },
  });
}

test('auditor fallback aliases are eligibility-checked before any process', () => {
  const dir = tempDir();
  const marker = join(dir, 'executor-started');
  const taskPath = frozenChainTask(dir, 'T-AUD-FB', 'auditor', ['bead1']);
  const models = writeModels(dir, {
    beads: [
      { script: `require('node:fs').writeFileSync(${JSON.stringify(marker)},'started');`, readOnly: true },
      { script: `require('node:fs').writeFileSync(${JSON.stringify(marker)},'started');` },
    ],
  });
  const rejected = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
  assert.equal(rejected.status, 2, rejected.stdout);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /Fallback assignment/);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /not read-only for role/);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /auditor/);
  assert.equal(existsSync(marker), false, 'a rejected chain must not start any process');
  assert.equal(ledgerLines(dir).length, 0);
  assert.equal(agentRunLines(dir).length, 0);

  // For builder the same writable fallback chain is allowed: the gate is role-scoped, not alias-scoped.
  const bDir = tempDir();
  const bTask = frozenChainTask(bDir, 'T-BLD-FB', 'builder', ['bead1']);
  const bModels = writeModels(bDir, { beads: [{ stdout: 'done\n' }, { stdout: 'done\n' }] });
  const bDry = cli(['run', `--task=${bTask}`, '--profile=probe', `--models=${bModels}`, `--dir=${bDir}`, '--dry-run', '--json'], bDir);
  assert.equal(bDry.status, 0, `${bDry.stdout}\n${bDry.stderr}`);
  const bPayload = JSON.parse(bDry.stdout) as RunResult;
  assert.equal(bPayload.frozenPrimary, 'bead0');
  assert.deepEqual(bPayload.frozenFallback, ['bead1']);
});

test('reviewer writable fallback exits 2 before launch', () => {
  const dir = tempDir();
  const marker = join(dir, 'executor-started');
  const taskPath = frozenChainTask(dir, 'T-REV-FB', 'reviewer', ['bead1']);
  const models = writeModels(dir, {
    beads: [
      { script: `require('node:fs').writeFileSync(${JSON.stringify(marker)},'started');`, readOnly: true },
      { script: `require('node:fs').writeFileSync(${JSON.stringify(marker)},'started');` },
    ],
  });
  const rejected = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
  assert.equal(rejected.status, 2, rejected.stdout);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /Fallback assignment/);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /not read-only for role/);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /reviewer/);
  assert.equal(existsSync(marker), false);
  assert.equal(ledgerLines(dir).length, 0);
});

test('unknown fallback alias exits 2 and starts no process', () => {
  const dir = tempDir();
  const marker = join(dir, 'executor-started');
  const taskPath = frozenChainTask(dir, 'T-FB-UNKNOWN', 'builder', ['ghost']);
  const models = writeModels(dir, {
    beads: [{ script: `require('node:fs').writeFileSync(${JSON.stringify(marker)},'started');` }],
  });
  const rejected = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
  assert.equal(rejected.status, 2, rejected.stdout);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /estimate\.fallback contains unknown alias/);
  assert.match(`${rejected.stdout}${rejected.stderr}`, /ghost/);
  assert.equal(existsSync(marker), false);
  assert.equal(ledgerLines(dir).length, 0);
  assert.equal(agentRunLines(dir).length, 0);
});

test('an all-read-only auditor chain with fallback resolves in dry-run without processes', () => {
  const dir = tempDir();
  const taskPath = frozenChainTask(dir, 'T-AUD-CHAIN', 'auditor', ['bead1']);
  const models = writeModels(dir, { beads: [{ stdout: 'done\n' }, { stdout: 'done\n' }], readOnly: true });
  const accepted = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--dry-run', '--json'], dir);
  assert.equal(accepted.status, 0, `${accepted.stdout}\n${accepted.stderr}`);
  const payload = JSON.parse(accepted.stdout) as RunResult;
  assert.equal(payload.frozenPrimary, 'bead0');
  assert.deepEqual(payload.frozenFallback, ['bead1']);
  assert.equal(ledgerLines(dir).length, 0);
  assert.equal(agentRunLines(dir).length, 0);
});

test('a role with no mapping and no same-name profile exits 2 and names both lists', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{}], profile: 'probe' });
  const result = cli(
    ['run', `--task=${TASK}`, `--models=${models}`, `--dir=${dir}`],
    dir,
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Role "builder" has no matching profile/);
  assert.match(result.stderr, /--profile/);
});

test('a direct runTask call throws RunInputError (not a raw exception)', () => {
  const dir = tempDir();
  assert.throws(() => run({ dir, modelsPath: join(dir, 'missing.json') }), RunInputError);
});

test('receiptVia=stdout writes the executor stdout to the receipt path on success', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{ stdout: legacyReceipt() }], receiptVia: true });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, true);
  assert.equal(result.delivered, true);
  assert.equal(result.attempts[0]?.failure, 'none');
  const receipt = join(dir, result.receiptPath);
  assert.equal(existsSync(receipt), true);
  assert.equal(readFileSync(receipt, 'utf8'), legacyReceipt());
});

test('receiptVia=stdout drops executor commentary before the receipt front matter', () => {
  const dir = tempDir();
  const stdout = 'I checked the repository first.\n\n---\ntitle: Receipt\ndoc_type: delivery_receipt\n---\n\n## Review conclusion\n\nACCEPTED\n';
  const models = writeModels(dir, { beads: [{ stdout }], receiptVia: true });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, true);
  const receipt = readFileSync(join(dir, result.receiptPath), 'utf8');
  assert.equal(receipt, '---\ntitle: Receipt\ndoc_type: delivery_receipt\n---\n\n## Review conclusion\n\nACCEPTED\n');
});

test('receiptVia=stdout does not write a receipt when the executor fails', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{ stdout: 'partial\n', stderr: 'boom\n', code: 1 }], receiptVia: true });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, false);
  assert.equal(existsSync(join(dir, result.receiptPath)), false);
});

// ---------------------------------------------------------------------------
// PF-EFF-04 — runner ledgers isolated from the delivery worktree
// ---------------------------------------------------------------------------

process.on('exit', () => {
  rmSync(FLOW_HOME, { recursive: true, force: true });
});

test('C1: run on a git project writes both ledgers outside the worktree at a deterministic per-project path and leaves git status clean of them', () => {
  const dir = tempDir();
  const id = 'T-EFF04-C1';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });
  initializeGit(dir);

  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.ok, true, JSON.stringify(result.attempts));

  // The in-repo ledger paths must not exist at all: a fresh run leaves the worktree clean.
  assert.equal(existsSync(join(dir, AGENT_RUN_LOG_RELATIVE)), false);
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false);
  const status = execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: dir, encoding: 'utf8' });
  assert.doesNotMatch(status, /agent-runs\.jsonl|quota\.jsonl/, 'a fresh run must not dirty the delivery worktree with ledger files');

  // The external location is deterministic, per project, and outside the worktree.
  const paths = runnerLedgerPaths(dir);
  assert.equal(paths.inWorktree, false);
  assert.equal(paths.agentRuns.startsWith(FLOW_HOME), true, `${paths.agentRuns} must live under FLOW_HOME`);
  assert.equal(paths.agentRuns, runnerLedgerPaths(dir).agentRuns, 'the path must be deterministic across calls');
  assert.deepEqual(result.ledgerPaths, paths);

  const runs = readJsonl(paths.agentRuns);
  const quota = readJsonl(paths.quota);
  assert.equal(runs.length, 1);
  assert.equal(quota.length, 1);
  assert.equal(runs[0]?.taskId, id);

  // The external store mirrors the in-repo layout, so legacy readers can scan it unchanged.
  assert.equal(paths.agentRuns, join(paths.root, AGENT_RUN_LOG_RELATIVE));
  assert.equal(paths.quota, join(paths.root, QUOTA_LOG_RELATIVE));

  // A second run on the same clone appends to the same file.
  rmSync(join(dir, result.receiptPath)); // the unchanged-receipt A3 verdict would otherwise reject the rerun
  const second = run({ dir, modelsPath: models, taskPath });
  assert.equal(second.ok, true, JSON.stringify(second.attempts));
  assert.equal(readJsonl(runnerLedgerPaths(dir).agentRuns).length, 2);
});

test('C2: readers see both old in-repo ledger rows and new external rows (merge, no split-brain)', () => {
  const dir = tempDir();
  const id = 'T-EFF04-C2';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });
  initializeGit(dir);

  // A historical in-repo ledger (the shape PF-EFF-04 must keep readable).
  const legacy = {
    schemaVersion: 1,
    at: '2026-12-01T10:00:00.000Z',
    runId: 'legacy-eff04',
    taskId: 'T-LEGACY',
    role: 'builder',
    profile: 'probe',
    model: 'bead0',
    executor: 'fake0',
    attempt: 1,
    exitCode: 0,
    failure: 'none' as const,
    signal: '',
    durationMs: 1,
    receiptPath: 'docs/engineering/tasks/交付-T-LEGACY.md',
  };
  mkdirSync(join(dir, 'docs', 'engineering', 'evidence'), { recursive: true });
  writeFileSync(join(dir, AGENT_RUN_LOG_RELATIVE), `${JSON.stringify(legacy)}\n`);

  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.ok, true);

  const merged = readAgentRunRecords(dir, true);
  const seen = merged.records.map((record) => record.runId);
  assert.ok(seen.includes('legacy-eff04'), 'old in-repo records must remain readable');
  assert.ok(seen.includes(result.runId), 'new external records must be visible');

  const queried = cli(['runs', `--dir=${dir}`, `--task=T-LEGACY`, '--json'], dir);
  assert.equal(queried.status, 0, queried.stderr);
  const records = (JSON.parse(queried.stdout) as { records: Array<Record<string, unknown>> }).records;
  assert.equal(records[0]?.runId, 'legacy-eff04', 'flow runs must surface the legacy row from the merged ledger');
});

test('C3: concurrent appends from two worktrees of one clone go to one ledger and both rows survive', async () => {
  const repo = tempDir();
  execFileSync('git', ['init', '--quiet'], { cwd: repo });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: repo });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: repo });
  writeFileSync(join(repo, 'baseline.txt'), 'baseline\n');
  execFileSync('git', ['add', '-A'], { cwd: repo });
  execFileSync('git', ['commit', '--quiet', '-m', 'baseline'], { cwd: repo });
  const second = mkdtempSync(join(tmpdir(), 'flow-wt-'));
  const parent = dirname(second);
  rmSync(second, { recursive: true, force: true });
  const worktreeDir = join(parent, `eff04-wt-${process.pid}-${Date.now()}`);
  execFileSync('git', ['worktree', 'add', '--detach', worktreeDir, 'HEAD'], { cwd: repo });
  try {
    // Determinism across worktrees: both worktrees resolve the same external ledger file.
    const fromMain = runnerLedgerPaths(repo);
    const fromWorktree = runnerLedgerPaths(worktreeDir);
    assert.equal(fromMain.inWorktree, false);
    assert.equal(fromMain.agentRuns, fromWorktree.agentRuns);

    const core = pathToFileURL(join(ROOT, 'src/core/agent-runs.ts')).href;
    const script = join(repo, 'append-row.mjs');
    writeFileSync(
      script,
      [
        `const m = await import(${JSON.stringify(core)});`,
        'const paths = m.runnerLedgerPaths(process.argv[2]);',
        'const row = JSON.parse(process.argv[3]);',
        'm.appendLedgerLine(paths.agentRuns, JSON.stringify(row), "test:eff04");',
        '',
      ].join('\n'),
    );
    const row = (runId: string) => JSON.stringify({
      schemaVersion: 1,
      at: new Date().toISOString(),
      runId,
      taskId: 'T-EFF04-C3',
      role: 'builder',
      profile: 'probe',
      model: 'bead0',
      executor: 'fake0',
      attempt: 1,
      exitCode: 0,
      failure: 'none',
      signal: '',
      durationMs: 1,
      receiptPath: 'docs/engineering/tasks/交付-T-EFF04-C3.md',
    });
    const start = (dirArg: string, runId: string) =>
      new Promise<number>((res) => {
        const child = spawn(process.execPath, [script, dirArg, row(runId)], { env: process.env });
        child.on('close', (code) => res(code ?? -1));
      });
    const [a, b] = await Promise.all([start(repo, 'wt-a'), start(worktreeDir, 'wt-b')]);
    assert.equal(a, 0);
    assert.equal(b, 0);

    const rows = readJsonl(fromMain.agentRuns);
    assert.equal(rows.length, 2, 'concurrent appends must not lose rows');
    assert.deepEqual(new Set(rows.map((r) => r.runId)), new Set(['wt-a', 'wt-b']));
    assert.equal(new Set(rows.map((r) => JSON.stringify(r))).size, 2, 'no duplicated rows');
    // The writer is locked: no stray unlocked write, lock files are cleaned after append.
    assert.equal(existsSync(`${fromMain.agentRuns}.lock`), false);
  } finally {
    execFileSync('git', ['worktree', 'remove', '--force', worktreeDir], { cwd: repo });
  }
});

test('C4 regression (R4/R5A): check-return after a real run no longer flags the ledgers as undeclared changes', () => {
  const dir = tempDir();
  const id = 'T-EFF04-C4';
  const taskPath = contractTask(dir, id, { checkReturn: true, base: 'HEAD' });
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });
  initializeGit(dir);

  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.delivered, true);
  assert.equal(result.ok, true, result.checkReturn ? JSON.stringify(result.checkReturn) : '');

  // This is the exact R4/R5A moment: after the run appended its ledger rows, the builder
  // self-checks with --base. Before PF-EFF-04 the two in-repo ledgers were undeclared changes.
  const checked = cli(
    [
      'check-return',
      `--task=${taskPath}`,
      `--receipt=${join(dir, result.receiptPath)}`,
      `--repo=${dir}`,
      '--base=HEAD',
      '--json',
    ],
    dir,
  );
  assert.equal(checked.status, 0, `${checked.stdout}\n${checked.stderr}`);
  const payload = JSON.parse(checked.stdout) as { ok: boolean; findings: Array<{ rule: string; message: string }> };
  assert.equal(payload.ok, true);
  const ledgerFindings = payload.findings.filter((finding) =>
    /agent-runs\.jsonl|quota\.jsonl/.test(finding.message),
  );
  assert.deepEqual(ledgerFindings, []);

  // And the ledger rows that used to cause it are now readable from the external store.
  assert.equal(agentRunLines(dir).some((r) => r.runId === result.runId), true);
});

test('non-git scratch dirs keep the legacy in-worktree ledger location (no delivery worktree exists there)', () => {
  const dir = tempDir();
  const paths = runnerLedgerPaths(dir);
  assert.equal(paths.inWorktree, true);
  assert.equal(paths.agentRuns, join(dir, AGENT_RUN_LOG_RELATIVE));
  assert.equal(paths.quota, join(dir, QUOTA_LOG_RELATIVE));
});

test('invalid FLOW_HOME on a git project fails loudly and never silently drops rows to the worktree', () => {
  const dir = tempDir();
  const id = 'T-EFF04-FH';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });
  initializeGit(dir);
  const saved = process.env.FLOW_HOME;
  process.env.FLOW_HOME = 'relative/path';
  try {
    assert.throws(() => run({ dir, modelsPath: models, taskPath }), RunInputError);
    const failed = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
    assert.equal(failed.status, 2);
    assert.match(`${failed.stdout}${failed.stderr}`, /FLOW_HOME/);
    // No row was dropped: the worktree stays clean and no ledger appeared in it.
    assert.equal(existsSync(join(dir, AGENT_RUN_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false);
  } finally {
    process.env.FLOW_HOME = saved;
  }
});

// ---------------------------------------------------------------------------
// PF-EFF-04-FIX — fail closed when the git probe fails (audit finding F1)
// ---------------------------------------------------------------------------

/**
 * Run one fail-closed scenario on a git project: the probe shim is active for both the
 * in-process runTask call and the spawned CLI; PATH is always restored.
 */
function withProbeShim(script: string, fn: () => void): void {
  const bin = mkdtempSync(join(tmpdir(), 'flow-runfix-bin-'));
  writeFileSync(join(bin, 'git'), script);
  chmodSync(join(bin, 'git'), 0o755);
  const saved = process.env.PATH;
  process.env.PATH = `${bin}:${saved}`;
  try {
    fn();
  } finally {
    process.env.PATH = saved;
    rmSync(bin, { recursive: true, force: true });
  }
}

const DUBIOUS_OWNERSHIP_SHIM = [
  '#!/bin/sh',
  'echo "fatal: detected dubious ownership in repository at \'$PWD\'" >&2',
  'exit 128',
  '',
].join('\n');

test('PF-EFF-04-FIX C1: flow run exits 2 on a failed git probe, starts no executor and writes no in-worktree ledger', () => {
  const dir = tempDir();
  const id = 'T-EFF04-FIXC1';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });
  initializeGit(dir);

  withProbeShim(DUBIOUS_OWNERSHIP_SHIM, () => {
    assert.throws(() => run({ dir, modelsPath: models, taskPath }), RunInputError);
    const failed = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
    assert.equal(failed.status, 2, `${failed.stdout}\n${failed.stderr}`);
    const envelope = JSON.parse(failed.stdout) as {
      ok: boolean;
      error: { code: string; message: string; hint?: string; path?: string };
    };
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error.code, 'input');
    // C3 wording: the failure names the project path and carries the underlying git error.
    assert.ok(envelope.error.message.includes(dir), envelope.error.message);
    assert.match(envelope.error.message, /dubious ownership/);
    assert.doesNotMatch(failed.stderr, /^\s+at /m, 'no stack trace on stderr');
  });

  // The fail-closed path is also the no-pollution path: the worktree stays untouched.
  assert.equal(existsSync(join(dir, AGENT_RUN_LOG_RELATIVE)), false);
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false);
  assert.equal(existsSync(join(dir, 'docs', 'engineering', 'tasks', `交付-${id}.md`)), false, 'the executor must never start');
});

test('PF-EFF-04-FIX C3: flow runs (the reader) surfaces the probe failure with the project path and exits 2', () => {
  const dir = tempDir();
  initializeGit(dir);
  mkdirSync(join(dir, 'docs', 'engineering', 'evidence'), { recursive: true });
  // A legacy in-worktree ledger exists; a probe failure must never make the reader use it silently.
  writeFileSync(join(dir, AGENT_RUN_LOG_RELATIVE), '{}\n');

  withProbeShim(DUBIOUS_OWNERSHIP_SHIM, () => {
    const failed = cli(['runs', `--dir=${dir}`, '--json'], dir);
    assert.equal(failed.status, 2, `${failed.stdout}\n${failed.stderr}`);
    const envelope = JSON.parse(failed.stdout) as { ok: boolean; error: { code: string; message: string } };
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error.code, 'input');
    assert.ok(envelope.error.message.includes(dir), envelope.error.message);
    assert.match(envelope.error.message, /dubious ownership/);
    assert.doesNotMatch(failed.stderr, /^\s+at /m, 'no stack trace on stderr');
  });
});

test('PF-EFF-04-FIX C2: a non-git scratch directory still runs end-to-end on the legacy in-worktree ledgers', () => {
  const dir = tempDir(); // no git init: a genuine scratch dir, probe must confirm not-a-repository
  const id = 'T-EFF04-FIXC2';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });

  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.ok, true, JSON.stringify(result.attempts));
  assert.equal(result.ledgerPaths?.inWorktree, true);
  assert.equal(result.ledgerPaths?.agentRuns, join(dir, AGENT_RUN_LOG_RELATIVE));
  assert.equal(agentRunLines(dir).length, 1, 'the legacy in-worktree agent-runs ledger is still written');
  assert.equal(ledgerLines(dir).length, 1, 'the legacy in-worktree quota ledger is still written');
});

// ---------------------------------------------------------------------------
// PF-EFF-04-FIX2 — corrupt clone root seen from a subdirectory (audit F-01/F-02)
// ---------------------------------------------------------------------------

interface CorruptFixture {
  dir: string;
  sub: string;
  taskPath: string;
  models: string;
  restore: () => void;
}

/**
 * Real repo (one commit, a committed `sub/` package directory) whose clone root `.git` is
 * then corrupted by renaming the healthy directory away and leaving an empty one behind —
 * real filesystem corruption, not a git shim. git from repo/sub then prints the canonical
 * not-a-repository message. `restore()` reattaches the real .git so cleanup can recurse.
 */
function corruptCloneRootFixture(id: string, delivery: Record<string, unknown> = {}): CorruptFixture {
  const dir = tempDir();
  const taskPath = contractTask(dir, id, delivery);
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });
  initializeGit(dir);
  const sub = join(dir, 'sub');
  mkdirSync(sub);
  writeFileSync(join(sub, 'note.txt'), 'x\n');
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'sub'], { cwd: dir });
  renameSync(join(dir, '.git'), join(dir, '.git-healthy'));
  mkdirSync(join(dir, '.git'));
  return {
    dir,
    sub,
    taskPath,
    models,
    restore: () => {
      rmSync(join(dir, '.git'), { recursive: true, force: true });
      renameSync(join(dir, '.git-healthy'), join(dir, '.git'));
    },
  };
}

/** Snapshot of the external partition names, to prove the failed run created no new one. */
function partitionSnapshot(): string[] {
  const projects = join(FLOW_HOME, 'runner-ledger', 'projects');
  return existsSync(projects) ? readdirSync(projects).sort() : [];
}

test('PF-EFF-04-FIX2 C1: flow run from a subdirectory of a corrupt clone root exits 2, starts no executor and writes no ledger', () => {
  const f = corruptCloneRootFixture('T-EFF04-FIX2C1');
  try {
    assert.throws(() => run({ dir: f.sub, modelsPath: f.models, taskPath: f.taskPath }), RunInputError);
    const before = partitionSnapshot();
    const failed = cli(
      ['run', `--task=${f.taskPath}`, '--profile=probe', `--models=${f.models}`, `--dir=${f.sub}`, '--json'],
      f.dir,
    );
    assert.equal(failed.status, 2, `${failed.stdout}\n${failed.stderr}`);
    const envelope = JSON.parse(failed.stdout) as {
      ok: boolean;
      error: { code: string; message: string; hint?: string; path?: string };
    };
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error.code, 'input');
    assert.equal(envelope.error.path, f.sub);
    assert.ok(envelope.error.message.includes(f.sub), envelope.error.message);
    assert.ok(envelope.error.message.includes(f.dir), 'the corrupt ancestor must be named');
    assert.match(envelope.error.message, /corrupt or unreadable/i);
    assert.doesNotMatch(failed.stderr, /^\s+at /m, 'no stack trace on stderr');
    // fail-closed is also the no-pollution path: nothing in the subdirectory, no new partition.
    assert.equal(existsSync(join(f.sub, AGENT_RUN_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(f.sub, QUOTA_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(f.sub, 'docs', 'engineering', 'tasks', '交付-T-EFF04-FIX2C1.md')), false, 'the executor must never start');
    assert.deepEqual(partitionSnapshot(), before);
  } finally {
    f.restore();
  }
});

test('PF-EFF-04-FIX2 C2: flow run and flow runs expose the identical structured error for a delivery-bearing package on a corrupt root', () => {
  const f = corruptCloneRootFixture('T-EFF04-FIX2C2');
  try {
    const before = partitionSnapshot();
    const failedRun = cli(
      ['run', `--task=${f.taskPath}`, '--profile=probe', `--models=${f.models}`, `--dir=${f.sub}`, '--json'],
      f.dir,
    );
    const failedQuery = cli(['runs', `--dir=${f.sub}`, '--json'], f.dir);
    assert.equal(failedRun.status, 2, `${failedRun.stdout}\n${failedRun.stderr}`);
    assert.equal(failedQuery.status, 2, `${failedQuery.stdout}\n${failedQuery.stderr}`);
    const runEnvelope = JSON.parse(failedRun.stdout) as { ok: boolean; error: Record<string, unknown> };
    const queryEnvelope = JSON.parse(failedQuery.stdout) as { ok: boolean; error: Record<string, unknown> };
    // same structured error: code, message (project path + corrupt ancestor + underlying
    // git fatal), hint and path — byte-identical between the writer and the reader.
    assert.deepEqual(runEnvelope.error, queryEnvelope.error);
    assert.equal(runEnvelope.error.code, 'input');
    assert.equal(runEnvelope.error.path, f.sub);
    assert.match(String(runEnvelope.error.message), /not a git repository \(or any of the parent directories\)/);
    assert.doesNotMatch(failedRun.stderr, /^\s+at /m, 'no stack trace (run)');
    assert.doesNotMatch(failedQuery.stderr, /^\s+at /m, 'no stack trace (runs)');
    assert.equal(existsSync(join(f.sub, AGENT_RUN_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(f.sub, QUOTA_LOG_RELATIVE)), false);
    assert.deepEqual(partitionSnapshot(), before);
  } finally {
    f.restore();
  }
});

test('PF-EFF-04-FIX2 C2 residual: requireCommit packages still fail closed but keep the generic base-resolution error (run.ts/delivery.ts out of scope)', () => {
  const f = corruptCloneRootFixture('T-EFF04-FIX2RES', { requireCommit: true, checkReturn: true, base: 'HEAD' });
  try {
    const failed = cli(
      ['run', `--task=${f.taskPath}`, '--profile=probe', `--models=${f.models}`, `--dir=${f.sub}`, '--json'],
      f.dir,
    );
    assert.equal(failed.status, 2, `${failed.stdout}\n${failed.stderr}`);
    const envelope = JSON.parse(failed.stdout) as { ok: boolean; error: { code: string; message: string } };
    assert.equal(envelope.error.code, 'input');
    // This is the residual audit F-02 gap: the error is thrown by resolveGitSha before the
    // shared classifier runs, so it neither names the project path nor carries the git fatal.
    // Fail-closed still holds: no executor, no ledger.
    assert.match(envelope.error.message, /Cannot resolve delivery\.base/);
    assert.doesNotMatch(failed.stderr, /^\s+at /m, 'no stack trace on stderr');
    assert.equal(existsSync(join(f.sub, AGENT_RUN_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(f.sub, QUOTA_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(f.sub, 'docs', 'engineering', 'tasks', '交付-T-EFF04-FIX2RES.md')), false, 'the executor must never start');
  } finally {
    f.restore();
  }
});

// ---------------------------------------------------------------------------
// PF-EFF-04-FIX3 — symlink alias into the corrupt clone root (audit F-A1)
// ---------------------------------------------------------------------------

test('PF-EFF-04-FIX3 C1: flow run and flow runs via a symlink alias into a corrupt clone root exit 2, start no executor and write no ledger', () => {
  const f = corruptCloneRootFixture('T-EFF04-FIX3C1');
  // The exact F-A1 shape: alias outside the corrupt root, target = corrupt repo/sub.
  const alias = tempDir();
  const link = join(alias, 'link');
  symlinkSync(f.sub, link);
  try {
    const before = partitionSnapshot();
    const failedQuery = cli(['runs', `--dir=${link}`, '--json'], f.dir);
    assert.equal(failedQuery.status, 2, `${failedQuery.stdout}\n${failedQuery.stderr}`);
    const queryEnvelope = JSON.parse(failedQuery.stdout) as { ok: boolean; error: Record<string, unknown> };
    assert.equal(queryEnvelope.ok, false);
    assert.equal(queryEnvelope.error.code, 'input');
    // The logical alias stays the subject of the error contract (C2 wording requirement).
    assert.equal(queryEnvelope.error.path, link);
    const message = String(queryEnvelope.error.message);
    assert.ok(message.includes(link), `logical path must stay in the message: ${message}`);
    assert.ok(message.includes(realpathSync(f.dir)), `physical corrupt ancestor must be named: ${message}`);
    assert.match(message, /corrupt or unreadable/i);
    assert.match(message, /not a git repository \(or any of the parent directories\)/);
    assert.doesNotMatch(failedQuery.stderr, /^\s+at /m, 'no stack trace (runs)');

    const failedRun = cli(
      ['run', `--task=${f.taskPath}`, '--profile=probe', `--models=${f.models}`, `--dir=${link}`, '--json'],
      f.dir,
    );
    assert.equal(failedRun.status, 2, `${failedRun.stdout}\n${failedRun.stderr}`);
    const runEnvelope = JSON.parse(failedRun.stdout) as { ok: boolean; error: Record<string, unknown> };
    assert.deepEqual(runEnvelope.error, queryEnvelope.error, 'writer and reader share the structured error');
    assert.doesNotMatch(failedRun.stderr, /^\s+at /m, 'no stack trace (run)');

    // Zero writes on both sides of the alias: no in-worktree ledgers, no receipt, no partition.
    assert.equal(existsSync(join(f.sub, AGENT_RUN_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(f.sub, QUOTA_LOG_RELATIVE)), false);
    assert.equal(existsSync(join(f.sub, 'docs', 'engineering', 'tasks', '交付-T-EFF04-FIX3C1.md')), false, 'the executor must never start');
    assert.deepEqual(partitionSnapshot(), before);
  } finally {
    f.restore();
    rmSync(alias, { recursive: true, force: true });
  }
});

test('PF-EFF-04-FIX3 C2: a healthy repository subdirectory reached through a symlink still runs end-to-end on the external ledger', () => {
  const dir = tempDir();
  const id = 'T-EFF04-FIX3H';
  const taskPath = contractTask(dir, id);
  const models = writeModels(dir, { beads: [{ stdout: contractReceipt(id) }], receiptVia: true });
  initializeGit(dir);
  const sub = join(dir, 'sub');
  mkdirSync(sub);
  writeFileSync(join(sub, 'note.txt'), 'x\n');
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'sub'], { cwd: dir });
  const alias = tempDir();
  const link = join(alias, 'link');
  symlinkSync(sub, link);
  try {
    const ok = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${link}`, '--json'], dir);
    assert.equal(ok.status, 0, `${ok.stdout}\n${ok.stderr}`);
    const payload = JSON.parse(ok.stdout) as { ok: boolean; delivered: boolean; ledgerPaths?: { inWorktree?: boolean } };
    assert.equal(payload.ok, true);
    assert.equal(payload.delivered, true);
    assert.equal(payload.ledgerPaths?.inWorktree, false, 'the alias must not flip a healthy repository into the worktree');
    assert.equal(readJsonl(join(sub, AGENT_RUN_LOG_RELATIVE)).length, 0);
    assert.equal(existsSync(join(sub, AGENT_RUN_LOG_RELATIVE)), false, 'no runner ledger is written back into the worktree');
    assert.equal(existsSync(join(sub, QUOTA_LOG_RELATIVE)), false);
    // The dispatch row landed in the external partition the alias resolves to.
    assert.equal(agentRunLines(link).length, 1, JSON.stringify(agentRunLines(link)));
    assert.equal(runnerLedgerPaths(link).agentRuns, runnerLedgerPaths(sub).agentRuns, 'alias and real path share one partition');
  } finally {
    rmSync(alias, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test('PF-EFF-04-FIX3 C2: a genuine non-git directory reached through a symlink keeps the prior in-worktree behavior', () => {
  const base = tempDir();
  const deep = join(base, 'packages', 'app');
  mkdirSync(deep, { recursive: true });
  const link = join(base, 'link');
  symlinkSync(deep, link);
  const result = cli(['runs', `--dir=${link}`, '--json'], base);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const payload = JSON.parse(result.stdout) as { ok: boolean; path: string };
  assert.equal(payload.ok, true);
  assert.equal(payload.path, join(link, AGENT_RUN_LOG_RELATIVE), 'the legacy in-worktree path stays keyed to the logical alias');
  assert.match(result.stderr, /Agent run log not found/);
  rmSync(base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// PF-EFF-06 C1: `flow run` preflights the task package's path declarations
// with the single matcher (src/core/glob.ts) and stops with exit 2 naming
// every unsupported declaration before the delivery-base probe, the
// runner-ledger git probe and any executor start.
// Red before the wiring: the same package reached `Cannot resolve
// delivery.base` (the wildcard was never named) and only failed commit scope
// after the executor ran.
// ---------------------------------------------------------------------------

test('PF-EFF-06 C1: run rejects a middle-wildcard package naming it, before any delivery-base probe', () => {
  const dir = tempDir();
  try {
    // A git clone routes the ledgers to the external partition, so "no partition
    // created" is an observable stop condition for the rejected run.
    initializeGit(dir);
    const modelsPath = writeModels(dir, { beads: [{ code: 0 }] });
    const taskPath = writeTask(dir, {
      id: 'T-WILDRUN',
      title: 'wildcard preflight',
      role: 'builder',
      objective: 'The wildcard must stop the command before git.',
      criteria: [{ id: 'A1', statement: 'A1' }],
      reviewer: 'lead',
      allowed_paths: ['tests/**', 'tool*.ts'],
      forbidden_paths: ['sql/*_validation_trials.sql'],
      experience: { note: 'search completed' },
      doc_impact: { note: 'none' },
      delivery: { requireCommit: true, checkReturn: false, base: 'refs/definitely-missing' },
    });
    assert.throws(
      () => runTask({ taskPath, profile: 'probe', cwd: ROOT, dir, modelsPath, dryRun: false }),
      (error: unknown) => {
        assert.ok(error instanceof RunInputError, `expected RunInputError, got ${String(error)}`);
        assert.match(error.message, /tool\*\.ts/, 'the offending allowed_paths declaration must be named');
        assert.match(error.message, /sql\/\*_validation_trials\.sql/, 'the offending forbidden_paths declaration must be named');
        assert.doesNotMatch(error.message, /delivery\.base/, 'rejection must happen before the delivery-base git probe');
        return true;
      },
    );
    // Stop conditions are observable: no partition was created for this run.
    const paths = runnerLedgerPaths(dir);
    assert.equal(existsSync(paths.root), false, 'a rejected run writes no runner-ledger partition');
    const listing = cli(['run', `--task=${taskPath}`, '--dir', dir, '--models', modelsPath, '--profile=probe', '--json'], dir);
    assert.equal(listing.status, 2, `${listing.stdout}\n${listing.stderr}`);
    assert.match(`${listing.stdout}${listing.stderr}`, /tool\*\.ts/);
    assert.doesNotMatch(listing.stderr, /^\s+at\s+/m, 'exit-2 errors carry no stack trace');
    rmSync(paths.root, { recursive: true, force: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// PF-EFF-06 C2: after a real (fake-executor) flow run in a git delivery
// worktree, no agent-runs.jsonl or quota.jsonl exists inside the worktree:
// every row landed in the external partition. The default project-status and
// scorecard scans still see them (pinned in tests/project-status.test.ts and
// tests/scorecard.test.ts), so the clean worktree loses no observability.
// ---------------------------------------------------------------------------

test('PF-EFF-06 C2: a delivered flow run writes zero in-worktree agent-runs/quota files', () => {
  const dir = tempDir();
  const id = 'T-CLEAN-WT';
  const taskPath = contractTask(dir, id, { requireCommit: true });
  initializeGit(dir);
  const script = `${writeReceiptScript(contractReceipt(id))}${gitCommitScript([receiptRelativeFor(id)])}`;
  const models = writeModels(dir, { beads: [{ script }], receipt: true });
  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.ok, true, result.attempts[0]?.signal);
  assert.equal(result.ledgerPaths?.inWorktree, false);
  assert.equal(existsSync(join(dir, AGENT_RUN_LOG_RELATIVE)), false, 'no in-worktree agent-runs.jsonl');
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false, 'no in-worktree quota.jsonl');
  assert.equal(readAgentRunRecords(dir).records.length >= 1, true, 'the partition row is readable without env changes');
});

// ---------------------------------------------------------------------------
// PF-RUN-TIMEOUT-01 — an executor timeout is booked as a timeout even when the
// child installs a SIGTERM handler and exits 0 (plan 57 §2.3 incident: the
// runner used to misreport that shape as "Receipt is missing or empty.").
// ---------------------------------------------------------------------------

test('PF-RUN-TIMEOUT-01: a timed-out executor that exits 0 is booked as a timeout, not a missing receipt', () => {
  const dir = tempDir();
  const id = 'T-RUN-TIMEOUT';
  const taskPath = contractTask(dir, id);
  // A real child process: it stays alive until the 500ms executor timeout sends
  // SIGTERM, and its handler exits 0 — the exact incident shape, under 2 seconds.
  const models = writeModels(dir, {
    beads: [{
      timeoutMs: 500,
      script: 'process.on("SIGTERM", () => { process.exit(0); });setInterval(() => {}, 100);',
    }],
  });

  const result = run({ dir, modelsPath: models, taskPath });

  assert.equal(result.attempts.length, 1, 'a timeout stops the loop without automatic fallback');
  const attempt = result.attempts[0];
  assert.equal(attempt?.exitCode, 0, 'the real child exit code (0 from the SIGTERM handler) is preserved');
  assert.equal(attempt?.failure, 'other');
  assert.match(attempt?.signal ?? '', /executor timed out after 500ms/, 'the signal names the configured limit');
  assert.equal(attempt?.durationMs >= 500, true, 'the measured duration is preserved');
  assert.equal(result.deliveryFailure, undefined, 'a timeout is not a delivery verdict');
  assert.equal(result.delivered, false);
  assert.equal(result.ok, false);
  assert.equal(result.authBlocked, false);

  // Exactly one row through the common ledger path, keeping exit code and duration.
  const rows = agentRunLines(dir);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.exitCode, 0);
  assert.equal(rows[0]?.failure, 'other');
  assert.match(String(rows[0]?.signal), /executor timed out after 500ms/);
  assert.equal(rows[0]?.delivered, false);
  assert.equal(rows[0]?.ok, false);
  assert.equal('deliveryFailure' in rows[0], false, 'no delivery failure is recorded for a timeout');
  assert.equal(ledgerLines(dir).length, 1);

  // The human report shows the timeout signal, not a missing-receipt hint.
  const report = renderRunReport(result, dir, false);
  assert.match(report, /executor timed out after 500ms/);
  assert.doesNotMatch(report, /missing_receipt/i);
  assert.doesNotMatch(report, /Receipt is missing/i);
  assert.doesNotMatch(report, /Receipt expected at/);
});

// ---------------------------------------------------------------------------
// PF-AUTHOR-01A: `run` validates the same parsed authoring snapshot before
// candidate parsing, executor start or any agent-runs/quota row.
// ---------------------------------------------------------------------------

function authoringRunTask(
  dir: string,
  id: string,
  overrides: Record<string, unknown> = {},
  extra: Record<string, unknown> = {},
): string {
  const placeholder = '0'.repeat(64);
  const authoring: Record<string, unknown> = {
    seat: 'Astra',
    output_ref: `session-01/${id}/v1`,
    content_sha256: placeholder,
    ...overrides,
  };
  const task = {
    id,
    title: `Task ${id}`,
    role: 'builder',
    objective: 'Verify the authoring preflight.',
    criteria: [{ id: 'A1', statement: 'A1 produces a receipt.' }],
    reviewer: 'lead',
    allowed_paths: ['tests/**', 'docs/engineering/tasks/**'],
    forbidden_paths: [],
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No documentation changes are required.' },
    plan_version: 1,
    authoring,
    ...extra,
  };
  if (!Object.hasOwn(overrides, 'content_sha256')) {
    const draft = `${JSON.stringify(task, null, 2)}\n`;
    const book = `---\ntitle: Task ${id}\nplan_version: 1\nauthoring:\n  seat: Astra\n  output_ref: session-01/${id}/v1\n  content_sha256: ${placeholder}\n---\n\n# Task ${id}\n`;
    try {
      const digest = canonicalAuthoringTaskBookDigest(draft, book);
      authoring.content_sha256 = digest;
      const taskPath = writeTask(dir, task);
      writeFileSync(join(dir, `任务书-${id}.md`), book.replace(placeholder, digest), 'utf8');
      return taskPath;
    } catch {
      // Invalid shape fixtures still exercise the pre-book authoring refusal.
    }
  }
  return writeTask(dir, task);
}

test('PF-AUTHOR-01A C2: run accepts a valid authoring declaration and delivers', () => {
  const dir = tempDir();
  const taskPath = authoringRunTask(dir, 'T-AUTH-POS');
  const models = writeModels(dir, { beads: [{ stdout: legacyReceipt() }], receiptVia: true });
  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.ok, true, result.attempts[0]?.signal);
  assert.equal(result.delivered, true);
});

test('PF-AUTHOR-01A C2/C3: a bad authoring declaration stops run before candidates, executor and ledgers', () => {
  const dir = tempDir();
  try {
    initializeGit(dir);
    const marker = join(dir, 'executor-started');
    // The unknown primary is a second, later input error: authoring must win.
    const taskPath = authoringRunTask(
      dir,
      'T-AUTH-BAD',
      { seat: 'nobody', waiver: undefined },
      { estimate: { minutes: 5, basis: 'probe', primary: 'ghost' } },
    );
    const models = writeModels(dir, {
      beads: [{ script: `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started');` }],
    });

    assert.throws(
      () => run({ dir, modelsPath: models, taskPath }),
      (error: unknown) => {
        assert.ok(error instanceof RunInputError, `expected RunInputError, got ${String(error)}`);
        assert.match(error.message, /T-AUTH-BAD/);
        assert.match(error.message, /authoring\.seat/);
        assert.doesNotMatch(error.message, /primary "ghost"/);
        return true;
      },
    );
    assert.equal(existsSync(marker), false, 'no executor process may start');
    assert.equal(existsSync(runnerLedgerPaths(dir).root), false, 'no runner-ledger partition may be created');
    assert.equal(agentRunLines(dir).length, 0);
    assert.equal(ledgerLines(dir).length, 0);

    const cliResult = cli(
      ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'],
      dir,
    );
    assert.equal(cliResult.status, 2, `${cliResult.stdout}\n${cliResult.stderr}`);
    assert.match(`${cliResult.stdout}${cliResult.stderr}`, /authoring\.seat/);
    assert.doesNotMatch(cliResult.stderr, /^\s+at\s+/m, 'exit-2 errors carry no stack trace');
    assert.equal(existsSync(marker), false);
    assert.equal(existsSync(runnerLedgerPaths(dir).root), false);
  } finally {
    rmSync(runnerLedgerPaths(dir).root, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test('PF-AUTHOR-01A C2: dry-run rejects a bad authoring declaration identically and starts nothing', () => {
  const dir = tempDir();
  const marker = join(dir, 'executor-started');
  const taskPath = authoringRunTask(dir, 'T-AUTH-DRY', { output_ref: 'session-01/T-AUTH-DRY/v2' });
  const models = writeModels(dir, {
    beads: [{ script: `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started');` }],
  });
  assert.throws(
    () => run({ dir, modelsPath: models, taskPath, dryRun: true }),
    (error: unknown) => error instanceof RunInputError && /authoring\.output_ref/.test(error.message),
  );
  assert.equal(existsSync(marker), false);
});

test('PF-AUTHOR-01A C2: a legacy package without authoring keeps the old run behavior', () => {
  const dir = tempDir();
  const taskPath = legacyTask(dir, 'T-AUTH-LEGACY');
  const models = writeModels(dir, { beads: [{ stdout: legacyReceipt() }], receiptVia: true });
  const result = run({ dir, modelsPath: models, taskPath });
  assert.equal(result.ok, true, result.attempts[0]?.signal);
  assert.doesNotMatch(JSON.stringify(result), /authoring/i);
});

// --- REWORK-01 C4: no-estimate read-only eligibility through shared runTask callers ---

function noEstimateTask(dir: string, id: string, role: string): string {
  return writeTask(dir, {
    id,
    title: `No-estimate ${role} read-only gate`,
    role,
    objective: 'Verify the role/profile default candidates are read-only.',
    criteria: [{ id: 'A1', statement: 'Every resolved candidate is read-only for review roles.' }],
    reviewer: 'lead',
    delivery: { requireCommit: false, checkReturn: false },
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No document update.' },
  });
}

test('no-estimate writable auditor and reviewer exit 2 from flow run before executor, attempt or ledger', () => {
  for (const role of ['auditor', 'reviewer']) {
    const dir = tempDir();
    try {
      const marker = join(dir, 'executor-started');
      const taskPath = noEstimateTask(dir, `T-NOEST-${role}`, role);
      const models = writeModels(dir, {
        beads: [{ script: `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started');` }],
      });
      const rejected = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
      assert.equal(rejected.status, 2, `${role}: ${rejected.stdout}\n${rejected.stderr}`);
      assert.doesNotMatch(rejected.stderr, /^\s+at\s+/m, 'exit-2 errors carry no stack trace');
      assert.match(`${rejected.stdout}${rejected.stderr}`, /not read-only for role/);
      assert.match(`${rejected.stdout}${rejected.stderr}`, new RegExp(role));
      assert.match(`${rejected.stdout}${rejected.stderr}`, /bead0/);
      assert.equal(existsSync(marker), false, 'no candidate may start');
      const ledger = runnerLedgerPaths(dir);
      assert.equal(existsSync(ledger.agentRuns), false, 'no attempt ledger row may be written');
      assert.equal(existsSync(ledger.quota), false, 'no quota ledger row may be written');
      assert.equal(ledgerLines(dir).length, 0);
      assert.equal(agentRunLines(dir).length, 0);
    } finally {
      rmSync(runnerLedgerPaths(dir).root, { recursive: true, force: true });
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('no-estimate mixed candidate pools reject before the first candidate starts', () => {
  for (const role of ['auditor', 'reviewer']) {
    const dir = tempDir();
    try {
      const readOnlyMarker = join(dir, 'readonly-started');
      const writableMarker = join(dir, 'writable-started');
      const taskPath = noEstimateTask(dir, `T-NOEST-MIX-${role}`, role);
      const models = writeModels(dir, {
        beads: [
          { script: `require('node:fs').writeFileSync(${JSON.stringify(readOnlyMarker)}, 'started');`, readOnly: true },
          { script: `require('node:fs').writeFileSync(${JSON.stringify(writableMarker)}, 'started');` },
        ],
      });
      const rejected = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
      assert.equal(rejected.status, 2, `${role}: ${rejected.stdout}\n${rejected.stderr}`);
      assert.match(`${rejected.stdout}${rejected.stderr}`, /not read-only for role/);
      assert.match(`${rejected.stdout}${rejected.stderr}`, /bead1/);
      assert.equal(existsSync(readOnlyMarker), false, 'the first read-only candidate must not start either');
      assert.equal(existsSync(writableMarker), false, 'the writable candidate must not start');
      const ledger = runnerLedgerPaths(dir);
      assert.equal(existsSync(ledger.agentRuns), false);
      assert.equal(existsSync(ledger.quota), false);
    } finally {
      rmSync(runnerLedgerPaths(dir).root, { recursive: true, force: true });
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('no-estimate all-read-only auditor and reviewer resolve in flow run dry-run and model explain', () => {
  for (const role of ['auditor', 'reviewer']) {
    const dir = tempDir();
    try {
      const taskPath = noEstimateTask(dir, `T-NOEST-RO-${role}`, role);
      const models = writeModels(dir, { beads: [{ stdout: 'done\n' }], readOnly: true });
      const dry = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--dry-run', '--json'], dir);
      assert.equal(dry.status, 0, `${role}: ${dry.stdout}\n${dry.stderr}`);
      const payload = JSON.parse(dry.stdout) as RunResult;
      assert.equal(payload.ok, true);
      assert.equal(payload.role, role);
      assert.equal(payload.attempts.length, 1);
      assert.equal(payload.attempts[0]?.model, 'bead0');
      const explained = cli(['model', 'explain', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
      assert.equal(explained.status, 0, `${role}: ${explained.stdout}\n${explained.stderr}`);
      const view = JSON.parse(explained.stdout) as Record<string, any>;
      assert.equal(view.ok, true);
      assert.equal(view.role, role);
      assert.deepEqual(view.old.order, ['bead0']);
      assert.equal(ledgerLines(dir).length, 0);
      assert.equal(agentRunLines(dir).length, 0);
    } finally {
      rmSync(runnerLedgerPaths(dir).root, { recursive: true, force: true });
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('model explain rejects no-estimate writable auditor and reviewer with exit 2 and starts nothing', () => {
  for (const role of ['auditor', 'reviewer']) {
    const dir = tempDir();
    try {
      const marker = join(dir, 'executor-started');
      const taskPath = noEstimateTask(dir, `T-NOEST-EXPLAIN-${role}`, role);
      const models = writeModels(dir, {
        beads: [{ script: `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started');` }],
      });
      const rejected = cli(['model', 'explain', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
      assert.equal(rejected.status, 2, `${role}: ${rejected.stdout}\n${rejected.stderr}`);
      assert.doesNotMatch(rejected.stderr, /^\s+at\s+/m);
      assert.match(`${rejected.stdout}${rejected.stderr}`, /not read-only for role/);
      assert.match(`${rejected.stdout}${rejected.stderr}`, new RegExp(role));
      assert.equal(existsSync(marker), false);
      const ledger = runnerLedgerPaths(dir);
      assert.equal(existsSync(ledger.agentRuns), false);
      assert.equal(existsSync(ledger.quota), false);
    } finally {
      rmSync(runnerLedgerPaths(dir).root, { recursive: true, force: true });
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
