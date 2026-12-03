import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENT_RUN_LOG_RELATIVE, QUOTA_LOG_RELATIVE, RunInputError, runTask } from '../src/commands/run.ts';
import type { RunResult } from '../src/commands/run.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const TASK = join(ROOT, 'tests/fixtures/brief/valid.json');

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
  beads: Array<{ stdout?: string; stderr?: string; code?: number }>;
  maxAttempts?: number;
  /** Generated profile name; defaults to probe. */
  profile?: string;
  /** Optional roles mapping. */
  roles?: Record<string, string>;
  /** Append `-o {receipt}` to verify absolute receipt path injection. */
  receipt?: boolean;
  /** Capture stdout as the receipt (CLIs without a receipt-file option). */
  receiptVia?: boolean;
}

/** Write a models.json whose executors are node one-liners; return its path. */
function writeModels(dir: string, options: FakeModelsOptions): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  options.beads.forEach((bead, index) => {
    const id = `bead${index}`;
    const script = `process.stdout.write(${JSON.stringify(bead.stdout ?? '')});process.stderr.write(${JSON.stringify(
      bead.stderr ?? '',
    )});process.exit(${bead.code ?? 0});`;
    const extra = options.receipt === true ? ['-o', '{receipt}'] : [];
    executors[`fake${index}`] = {
      command: [process.execPath, '-e', script, ...extra],
      ...(options.receiptVia === true ? { receiptVia: 'stdout' } : {}),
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

function ledgerLines(dir: string): Array<Record<string, unknown>> {
  const path = join(dir, QUOTA_LOG_RELATIVE);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function agentRunLines(dir: string): Array<Record<string, unknown>> {
  const path = join(dir, AGENT_RUN_LOG_RELATIVE);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function run(options: Partial<Parameters<typeof runTask>[0]> & { dir: string; modelsPath: string }): RunResult {
  return runTask({
    taskPath: TASK,
    profile: 'probe',
    cwd: ROOT,
    dryRun: false,
    ...options,
  } as Parameters<typeof runTask>[0]);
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
    '-o',
    join(dir, 'docs/engineering/tasks/交付-P0C-02.md'),
  ]);
  assert.equal(existsSync(join(dir, QUOTA_LOG_RELATIVE)), false, 'a dry run must not write the ledger');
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
  assert.equal(result.checkReturn?.exitCode, 1);
  assert.equal(result.checkReturn?.errors > 0, true);

  const noFlagsTask = writeTask(dir, {
    id: 'T-EMPTY-DELIVERY',
    title: 'empty delivery contract',
    role: 'builder',
    objective: 'Require the decision template for a present delivery block.',
    criteria: [{ id: 'K1', statement: 'Check the receipt.' }],
    delivery: {},
  });
  const noDecisionReceipt = receipt.replace(/## 需要决定[\s\S]*$/, '');
  const noDecisionModels = writeModels(dir, { beads: [{ stdout: noDecisionReceipt }], receiptVia: true });
  const noDecision = run({ dir, modelsPath: noDecisionModels, taskPath: noFlagsTask });
  assert.equal(noDecision.deliveryFailure, 'invalid_receipt');
  assert.match(noDecision.attempts[0]?.signal ?? '', /需要决定/);
});

test('quota failure falls back to the next candidate and writes two ledger rows on success', () => {
  const dir = tempDir();
  const models = writeModels(dir, {
    beads: [{ stderr: 'Error: 429 Too Many Requests\n', code: 1 }, { stdout: 'done\n' }],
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
    beads: [{ stderr: '429\n', code: 1 }, { stderr: '429\n', code: 1 }, { stdout: 'ok\n' }],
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

  const models = writeModels(dir, { beads: [{ stdout: 'done\n' }], profile: 'builder' });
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
    beads: [{ stdout: 'done\n' }],
    profile: 'fast-impl',
    roles: { builder: 'fast-impl' },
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
  const models = writeModels(dir, { beads: [{ stdout: 'final report\n' }], receiptVia: true });
  const result = run({ dir, modelsPath: models });

  assert.equal(result.ok, true);
  assert.equal(result.attempts[0]?.failure, 'none');
  const receipt = join(dir, result.receiptPath);
  assert.equal(existsSync(receipt), true);
  assert.equal(readFileSync(receipt, 'utf8'), 'final report\n');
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
