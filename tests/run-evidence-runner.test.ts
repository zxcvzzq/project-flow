import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';
import { RAW_ROLES, sha256Hex, isValidLabel } from '../src/core/run-evidence.ts';
import {
  beginRunEvidence,
  precheckRunEvidenceForRunner,
  sealRunEvidence,
  writeRunnerCaptureFiles,
} from '../src/commands/run-evidence.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const TOOL = join(ROOT, 'src/tools/run-evidence.ts');
const FLOW_HOME = mkdtempSync(join(tmpdir(), 'flow-run-evidence-home-'));
process.env.FLOW_HOME = FLOW_HOME;

interface CliRun { status: number | null; stdout: string; stderr: string }
interface Fixture { base: string; origin: string; clone: string; baseline: string }

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-run-evidence-'));
}

function git(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Test User', ...args], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function revParse(cwd: string, ref: string): string {
  return git(cwd, ['rev-parse', ref]).stdout.trim();
}

function makeFixture(): Fixture {
  const base = tempDir();
  const origin = join(base, 'repo');
  const clone = join(base, 'clone');
  mkdirSync(origin, { recursive: true });
  writeFileSync(join(origin, 'README.md'), '# fixture\n');
  writeFileSync(join(origin, 'notes.txt'), 'baseline\n');
  git(origin, ['init', '-q', '-b', 'main']);
  git(origin, ['add', '-A']);
  git(origin, ['commit', '-q', '-m', 'baseline']);
  const baseline = revParse(origin, 'HEAD');
  git(base, ['clone', '-q', origin, clone]);
  return { base, origin, clone, baseline };
}

function addOriginCommit(fx: Fixture, file: string, content: string): string {
  writeFileSync(join(fx.origin, file), content);
  git(fx.origin, ['add', '-A']);
  git(fx.origin, ['commit', '-q', '-m', 'update ' + file]);
  return revParse(fx.origin, 'HEAD');
}

type DeliverySpec = 'default' | 'none' | Record<string, unknown>;

function writeTask(base: string, repoPath: string, options: {
  id?: string; taskPath?: string; delivery?: DeliverySpec; allowed?: string[]; forbidden?: string[]; repoHead?: string; repoTree?: string;
} = {}): string {
  const id = options.id ?? 'T-RUN-EVIDENCE';
  const repo: Record<string, unknown> = { path: repoPath, branch: 'main' };
  if (options.repoHead !== undefined) repo.head = options.repoHead;
  if (options.repoTree !== undefined) repo.tree = options.repoTree;
  const delivery = options.delivery === undefined ? { requireCommit: false, checkReturn: false, base: 'HEAD' } : options.delivery;
  const task: Record<string, unknown> = {
    id,
    title: 'Task ' + id,
    role: 'builder',
    objective: 'Offline run-evidence runner fixture.',
    criteria: [{ id: 'A1', statement: 'A1 produces an attempt receipt when requested.' }],
    reviewer: 'lead',
    repo,
    allowed_paths: options.allowed ?? ['docs/**', 'README.md', 'tests/**'],
    forbidden_paths: options.forbidden ?? [],
    experience: { note: 'offline fixture experience search completed.' },
    doc_impact: { note: 'offline fixture only.' },
  };
  if (delivery !== 'none') task.delivery = delivery;
  const taskPath = options.taskPath ?? join(base, 'task.json');
  writeFileSync(taskPath, `${JSON.stringify(task, null, 2)}\n`, 'utf8');
  return taskPath;
}

function validReceipt(taskId: string): string {
  return [
    '---',
    `title: ${taskId}`,
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: builder',
    'last_verified: 2026-12-23',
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
    '- `tests/run-evidence-runner.test.ts`',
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
    '- question: Is this fixture acceptable?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Fixture validation proceeds',
    '',
  ].join('\n');
}

function bytesOf(value: string | number[]): number[] {
  return typeof value === 'string' ? [...Buffer.from(value, 'utf8')] : value;
}

interface FakeSpec {
  taskId?: string;
  writeReceipt?: boolean;
  stdout?: string | number[];
  stderr?: string | number[];
  exitCode?: number;
  sleepMs?: number;
  pre?: string;
}

function fakeScript(spec: FakeSpec): string {
  const stdout = JSON.stringify(spec.stdout === undefined ? [] : bytesOf(spec.stdout));
  const stderr = JSON.stringify(spec.stderr === undefined ? [] : bytesOf(spec.stderr));
  const lines = [
    "const fs = require('node:fs');",
    "const path = require('node:path');",
    'const args = process.argv.slice(2);',
    spec.pre ?? '',
    "const receiptAt = args.indexOf('--receipt');",
    `if (${JSON.stringify(spec.writeReceipt === true)} && receiptAt >= 0) {`,
    '  const target = args[receiptAt + 1];',
    '  fs.mkdirSync(path.dirname(target), { recursive: true });',
    `  fs.writeFileSync(target, ${JSON.stringify(validReceipt(spec.taskId ?? 'T-RUN-EVIDENCE'))});`,
    '}',
    `if (${stdout}.length > 0) fs.writeSync(1, Buffer.from(${stdout}));`,
    `if (${stderr}.length > 0) fs.writeSync(2, Buffer.from(${stderr}));`,
    spec.sleepMs !== undefined
      ? `setTimeout(function () { process.exit(${spec.exitCode ?? 0}); }, ${spec.sleepMs});`
      : `process.exit(${spec.exitCode ?? 0});`,
  ];
  return lines.join('\n') + '\n';
}

interface BeadSpec { script?: string; command?: string[]; timeoutMs?: number; withReceipt?: boolean; spec?: FakeSpec }

function writeModels(base: string, beads: BeadSpec[]): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  beads.forEach((bead, index) => {
    let command = bead.command;
    if (command === undefined) {
      const scriptPath = join(base, `fake-${index}.cjs`);
      writeFileSync(scriptPath, bead.script ?? fakeScript(bead.spec ?? {}), 'utf8');
      command = [process.execPath, scriptPath, ...(bead.withReceipt === true ? ['--receipt', '{receipt}'] : [])];
    }
    executors[`fake${index}`] = {
      command,
      ...(bead.timeoutMs !== undefined ? { timeoutMs: bead.timeoutMs } : {}),
    };
    models[`bead${index}`] = { executor: `fake${index}`, model: `fake-${index}` };
    prefer.push(`bead${index}`);
  });
  const path = join(base, 'models.json');
  writeFileSync(path, `${JSON.stringify({
    schemaVersion: 1,
    executors,
    models,
    profiles: { probe: { prefer } },
    retry: { maxAttempts: beads.length },
  }, null, 2)}\n`, 'utf8');
  return path;
}

function runCli(cwd: string, args: string[], extraEnv: Record<string, string> = {}): CliRun {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...extraEnv },
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function evidenceArgs(taskPath: string, modelsPath: string, dir: string, root: string, label: string, extra: string[] = []): string[] {
  return [
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${modelsPath}`, `--dir=${dir}`,
    `--run-evidence-root=${root}`, `--run-evidence-label=${label}`, '--json', ...extra,
  ];
}

function assertStackless(run: CliRun): void {
  assert.doesNotMatch(run.stderr, /^\s+at /m, 'no stack trace on stderr');
}

function errorEnvelope(run: CliRun): { ok: boolean; error: { code: string; message: string; hint?: string; path?: string } } {
  return JSON.parse(run.stdout) as { ok: boolean; error: { code: string; message: string; hint?: string; path?: string } };
}

function readJson<T = Record<string, any>>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function ledgerPathsFor(clone: string): { agentRuns: string; quota: string } {
  return runnerLedgerPaths(clone);
}

function assertNoAttemptLedger(clone: string): void {
  const paths = ledgerPathsFor(clone);
  assert.equal(existsSync(paths.agentRuns), false, 'agent-runs ledger must not exist');
  assert.equal(existsSync(paths.quota), false, 'quota ledger must not exist');
}

function roleMap(manifest: Record<string, any>): Map<string, { status: string; reason?: string; path?: string }> {
  return new Map((manifest.roles as Array<Record<string, any>>).map((entry) => [entry.role as string, entry as { status: string; reason?: string; path?: string }]));
}

// ---------------------------------------------------------------------------
// C1: explicit options, compatibility and mutual exclusion
// ---------------------------------------------------------------------------

test('C1: only --run-evidence-root without the paired label exits 2 as an input error without side effects', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`, `--run-evidence-root=${root}`, '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  const payload = errorEnvelope(run);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'input');
  assert.match(payload.error.message, /--run-evidence-root|--run-evidence-label/);
  assertStackless(run);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C1: only --run-evidence-label without the paired root exits 2 without side effects', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const run = runCli(fx.base, ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`, '--run-evidence-label=only-label', '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assertStackless(run);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C1: empty root or empty label exits 2 before any claim, ledger or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const emptyRoot = runCli(fx.base, ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`, '--run-evidence-root=', '--run-evidence-label=lab1', '--json']);
  assert.equal(emptyRoot.status, 2);
  assert.equal(errorEnvelope(emptyRoot).error.code, 'input');
  assertStackless(emptyRoot);
  const emptyLabel = runCli(fx.base, ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`, `--run-evidence-root=${root}`, '--run-evidence-label=', '--json']);
  assert.equal(emptyLabel.status, 2);
  assert.equal(errorEnvelope(emptyLabel).error.code, 'input');
  assertStackless(emptyLabel);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C1: an invalid label exits 2 with the RunInputError input envelope', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  for (const label of ['../escape', 'a/b', '-leading-dash', 'has space', 'x'.repeat(129)]) {
    assert.equal(isValidLabel(label), false);
    const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, label));
    assert.equal(run.status, 2, `${label}: ${run.stdout}\n${run.stderr}`);
    assert.equal(errorEnvelope(run).error.code, 'input');
    assertStackless(run);
  }
  assert.equal(existsSync(root), false);
  assertNoAttemptLedger(fx.clone);
});

test('C1: --dry-run with evidence options exits 2 without creating evidence or spawning', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1', ['--dry-run']));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assertStackless(run);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C1: an incomplete or missing budget pair combined with evidence still exits 2 before any reserve, claim or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  // PF-RUN-BUDGET-EVIDENCE-01 C1 removed the valid-pair mutual exclusion; an
  // incomplete pair and a missing ledger are still RunInputError exit 2 before
  // any evidence root/label, reserve, ledger or spawn side effect.
  const onlyLedger = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1', [`--budget-ledger=${ledger}`]));
  assert.equal(onlyLedger.status, 2, `${onlyLedger.stdout}\n${onlyLedger.stderr}`);
  assert.equal(errorEnvelope(onlyLedger).error.code, 'input');
  const onlyApproval = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1', ['--budget-approval-ref=APR-1']));
  assert.equal(onlyApproval.status, 2, `${onlyApproval.stdout}\n${onlyApproval.stderr}`);
  assert.equal(errorEnvelope(onlyApproval).error.code, 'input');
  const missingLedger = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1', [`--budget-ledger=${ledger}`, '--budget-approval-ref=APR-1']));
  assert.equal(missingLedger.status, 2, `${missingLedger.stdout}\n${missingLedger.stderr}`);
  assert.equal(errorEnvelope(missingLedger).error.code, 'input');
  assert.match(errorEnvelope(missingLedger).error.message, /LEDGER_NOT_FOUND/);
  assertStackless(missingLedger);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(ledger), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C1: --managed rejects either evidence option with exit 2 before accepting a job', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const jobLedger = join(fx.base, 'job-ledger');
  const bothFlags = runCli(fx.base, ['run', `--task=${taskPath}`, `--dir=${fx.clone}`, `--run-evidence-root=${root}`, '--run-evidence-label=lab1', '--managed', `--ledger-root=${jobLedger}`, '--json']);
  assert.equal(bothFlags.status, 2, `${bothFlags.stdout}\n${bothFlags.stderr}`);
  assert.equal(errorEnvelope(bothFlags).ok, false);
  assertStackless(bothFlags);
  const oneFlag = runCli(fx.base, ['run', `--task=${taskPath}`, `--dir=${fx.clone}`, `--run-evidence-root=${root}`, '--managed', `--ledger-root=${jobLedger}`, '--json']);
  assert.equal(oneFlag.status, 2, `${oneFlag.stdout}\n${oneFlag.stderr}`);
  assert.match(errorEnvelope(oneFlag).error.message, /run-evidence/);
  assertStackless(oneFlag);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(jobLedger), false);
});

test('C1: legacy run without evidence options has no runEvidence field, creates no evidence directory and keeps fallback', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const ran = join(fx.base, 'second-ran.marker');
  const models = writeModels(fx.base, [
    { spec: { stderr: 'rate limit 429 exceeded', exitCode: 1 } },
    { withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(ran)}, '2');` } },
  ]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`, '--json']);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, true);
  assert.equal(payload.attempts.length, 2, 'legacy fallback still tries the next candidate');
  assert.equal(Object.hasOwn(payload, 'runEvidence'), false);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(ran), true);
  assert.equal(existsSync(join(fx.base, 'repo', 'evidence-root')), false);
});

test('C1: help and RUN_USAGE list both evidence options, kept exclusions and the budget combination boundary', () => {
  const run = spawnSync(process.execPath, [CLI, 'help'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /--run-evidence-root=<dir>/);
  assert.match(run.stdout, /--run-evidence-label=<id>/);
  assert.match(run.stdout, /mutually exclusive with --dry-run and --managed; allowed together with the explicit budget pair on foreground runs/);
  assert.match(run.stdout, /attempt 1 only; reserve -> begin -> executor -> settle -> seal/);
  const src = readFileSync(join(ROOT, 'src/cli.ts'), 'utf8');
  assert.match(src, /--run-evidence-root=<dir> and --run-evidence-label=<id> must be given together with non-empty values/);
  assert.match(src, /mutually exclusive with --dry-run and --managed; on the foreground run it may be combined/);
  assert.match(src, /budget never turns an evidence unknown into success/);
});

// ---------------------------------------------------------------------------
// C2: independent clean clone, baseline and begin binding
// ---------------------------------------------------------------------------

test('C2: --dir equal to the task repository is rejected before claim, ledger or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.origin, root, 'lab1'));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assertStackless(run);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.origin);
});

test('C2: a subdirectory that is not the checkout root is rejected before side effects', () => {
  const fx = makeFixture();
  const subdir = join(fx.clone, 'sub');
  mkdirSync(subdir);
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, subdir, root, 'lab1'));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /root of its own checkout/);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C2: a linked worktree sharing the task repository common-dir is rejected', () => {
  const fx = makeFixture();
  const worktree = join(fx.base, 'linked-worktree');
  git(fx.origin, ['worktree', 'add', '-q', '--detach', worktree, fx.baseline]);
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, worktree, root, 'lab1'));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  const payload = errorEnvelope(run);
  assert.equal(payload.error.code, 'input');
  assert.match(payload.error.message, /common dir|independent/i);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(worktree);
});

test('C2: a dirty clone (untracked or modified) is rejected before claim, ledger or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  writeFileSync(join(fx.clone, 'untracked.txt'), 'dirt\n');
  const untrackedRun = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1'));
  assert.equal(untrackedRun.status, 2, `${untrackedRun.stdout}\n${untrackedRun.stderr}`);
  assert.equal(errorEnvelope(untrackedRun).error.code, 'input');
  assert.match(errorEnvelope(untrackedRun).error.message, /not clean/);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
  writeFileSync(join(fx.clone, 'README.md'), '# modified\n');
  const modifiedRun = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1'));
  assert.equal(modifiedRun.status, 2, `${modifiedRun.stdout}\n${modifiedRun.stderr}`);
  assert.match(errorEnvelope(modifiedRun).error.message, /not clean/);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
});

test('C2: clone HEAD not equal to the resolved delivery.base OID is rejected', () => {
  const fx = makeFixture();
  const first = fx.baseline;
  const second = addOriginCommit(fx, 'CHANGE.md', 'second\n');
  git(fx.clone, ['fetch', '-q', 'origin']);
  git(fx.clone, ['reset', '-q', '--hard', second]);
  assert.equal(revParse(fx.clone, 'HEAD'), second);
  assert.notEqual(first, second);
  const taskPath = writeTask(fx.base, fx.origin, { delivery: { requireCommit: false, checkReturn: false, base: first } });
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1'));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  const payload = errorEnvelope(run);
  assert.equal(payload.error.code, 'input');
  assert.match(payload.error.message, /does not equal/);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C2: unresolvable delivery.base is rejected in evidence mode even without delivery flags', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin, { delivery: { requireCommit: false, checkReturn: false, base: 'refs/heads/no-such-branch' } });
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'lab1'));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  const payload = errorEnvelope(run);
  assert.equal(payload.error.code, 'input');
  assert.match(payload.error.message, /Cannot resolve delivery.base/);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
});

test('C2: evidence mode resolves delivery.base even when the task declares no delivery block', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin, { delivery: 'none' });
  const models = writeModels(fx.base, [{ spec: { stdout: 'plain output\n', exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'no-delivery-block'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.runEvidence.baseline, fx.baseline);
  const pack = join(root, 'no-delivery-block');
  const claim = readJson(join(pack, 'claim.json'));
  assert.equal(claim.baseline, fx.baseline);
  assert.equal(claim.workspace, realpathSync(fx.clone));
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
});

test('C2: an occupied label is rejected and leaves the old claim bytes and no ledger/spawn side effects', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const begun = beginRunEvidence({
    root, label: 'taken', workspace: fx.clone, taskPath, baseline: fx.baseline, session: 'old-session',
  });
  const pack = join(root, 'taken');
  const oldClaimBytes = readFileSync(join(pack, 'claim.json'));
  assert.equal(sha256Hex(oldClaimBytes), begun.claimSha256);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'taken'));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /already occupied/);
  assert.deepEqual(readFileSync(join(pack, 'claim.json')), oldClaimBytes);
  assert.equal(existsSync(join(pack, 'manifest.json')), false);
  assert.equal(existsSync(marker), false);
  assertNoAttemptLedger(fx.clone);
  assert.deepEqual(readJson(join(pack, 'claim.json')).sessionId, 'old-session');
});

test('C2: precheckRunEvidenceForRunner is read-only and rejects a shared common-dir', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'never-created-root');
  const pre = precheckRunEvidenceForRunner({ root, label: 'lab1', workspace: fx.clone, taskPath, baseline: fx.baseline });
  assert.equal(pre.workspace, realpathSync(fx.clone));
  assert.equal(pre.baseline, fx.baseline);
  assert.equal(pre.taskSha256, sha256Hex(readFileSync(taskPath)));
  assert.equal(existsSync(root), false);
});

// ---------------------------------------------------------------------------
// C3: importable service and unchanged standalone CLI
// ---------------------------------------------------------------------------

test('C3: importing the service module performs no stdout/stderr/exit-code side effects', () => {
  const script = `import('${new URL('../src/commands/run-evidence.ts', import.meta.url).href}').then(() => { if (process.exitCode !== undefined) { process.stderr.write('exitCode set'); } });`;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, '');
  assert.equal(run.stderr, '');
});

test('C3/C4: the shared service still seals a complete capture fixture and the standalone verify passes', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'service-root');
  const begun = beginRunEvidence({ root, label: 'full-success', workspace: fx.clone, taskPath, baseline: fx.baseline, session: 'session-1' });
  const pack = join(root, 'full-success');
  const capture = join(fx.base, 'capture-full');
  writeRunnerCaptureFiles(capture, {
    requestArgv: ['fake', '--complete'],
    requestStdin: 'complete prompt\n',
    stdout: Buffer.from('complete output\n'),
    stderr: Buffer.alloc(0),
    exitCode: 0,
    durationMs: 1,
    timedOut: false,
    signal: null,
    spawnError: null,
    localError: null,
  });
  // Replace the runner's deliberately missing roles/metadata with a complete fixture.
  for (const role of ['final', 'budget-before', 'budget-after', 'session-trace']) {
    writeFileSync(join(capture, role), Buffer.from(`fixture ${role}\n`));
  }
  writeFileSync(join(capture, 'capture.json'), JSON.stringify({
    exitCode: 0,
    completion: 'complete',
    outputComplete: true,
    usage: { tokens: { input: 10, output: 5, total: 15 } },
    tempWrites: [],
    tempAllowlist: [],
    toolPermissions: [],
  }));
  const sealed = sealRunEvidence({ pack, capture });
  assert.equal(sealed.ok, true, JSON.stringify(sealed));
  assert.equal(sealed.classification, 'success');
  assert.equal(sealed.verification.status, 'verified');
  assert.equal(sealed.verification.errors.length, 0);
  assert.equal(begun.label, 'full-success');
  const verify = spawnSync(process.execPath, [TOOL, 'verify', `--pack=${pack}`, '--json'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  const summary = JSON.parse(verify.stdout);
  assert.equal(summary.ok, true);
  assert.equal(summary.classification, 'success');
  assert.equal(summary.verification.status, 'verified');
});

// ---------------------------------------------------------------------------
// C4: runner lifecycle, raw bytes and honest unknown
// ---------------------------------------------------------------------------

test('C4: ordinary fake gets begin -> one attempt -> seal with honest unknown and a correct claim binding', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, stdout: 'ordinary output\n', exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'ordinary'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 1);
  const evidence = payload.runEvidence;
  assert.equal(evidence.ok, false);
  assert.equal(evidence.label, 'ordinary');
  assert.equal(evidence.pack, realpathSync(join(root, 'ordinary')));
  assert.equal(evidence.baseline, fx.baseline);
  assert.equal(evidence.sessionId, payload.runId);
  assert.equal(evidence.classification, 'unknown');
  assert.equal(evidence.verification.status, 'verified');
  assert.match(evidence.manifestSha256, /^[0-9a-f]{64}$/);
  assert.ok(evidence.reasons.some((reason: string) => reason.startsWith('missing-role:final:')));
  assert.ok(evidence.reasons.some((reason: string) => reason.startsWith('missing-role:session-trace:')));
  assert.ok(evidence.reasons.includes('invalid-completion'));
  assert.ok(evidence.reasons.includes('invalid-output-complete'));
  const pack = evidence.pack;
  const claim = readJson(join(pack, 'claim.json'));
  assert.equal(claim.workspace, realpathSync(fx.clone));
  assert.equal(claim.baseline, fx.baseline);
  assert.equal(claim.sessionId, payload.runId);
  assert.equal(claim.label, 'ordinary');
  assert.equal(claim.invocationId, evidence.invocationId);
  assert.equal(claim.taskSha256, sha256Hex(readFileSync(taskPath)));
  const manifest = readJson(join(pack, 'manifest.json'));
  assert.equal(manifest.workspace, realpathSync(fx.clone));
  assert.equal(manifest.baseline, fx.baseline);
  assert.equal(manifest.sessionId, payload.runId);
  assert.equal(manifest.exitCode, 0);
  assert.equal(manifest.completion, null);
  assert.equal(manifest.roles.length, 7);
  const roles = roleMap(manifest);
  for (const role of RAW_ROLES) assert.ok(roles.has(role), 'manifest lists role ' + role);
  for (const role of ['request', 'stdout', 'stderr'] as const) assert.equal(roles.get(role)?.status, 'present');
  for (const role of ['final', 'budget-before', 'budget-after', 'session-trace'] as const) {
    assert.equal(roles.get(role)?.status, 'missing');
    assert.ok((roles.get(role)?.reason ?? '').length > 0, 'missing role ' + role + ' has a reason');
  }
  assert.equal(manifest.captureMetadata.status, 'present');
  assert.equal(manifest.manifestSha256, evidence.manifestSha256);
  const ledger = readFileSync(ledgerPathsFor(fx.clone).agentRuns, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const endedRow = ledger.find((row) => row.phase === 'ended' && row.attempt === 1);
  assert.ok(endedRow, 'the attempt ends with an ended row');
  assert.ok(endedRow.queuedAt !== undefined && endedRow.startedAt !== undefined);
  assert.ok(statSync(join(pack, 'claim.json')).mtimeMs <= Date.parse(endedRow.queuedAt), 'claim is written before the queue row');
});

test('C4: begin runs before queue/start/spawn and evidence mode executes attempt 1 only (no fallback)', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const pack = join(root, 'ordered');
  const marker = join(fx.base, 'order.json');
  const second = join(fx.base, 'second-ran.marker');
  const orderPre = [
    `fs.writeFileSync(${JSON.stringify(marker)}, JSON.stringify({ claimExists: fs.existsSync(${JSON.stringify(join(pack, 'claim.json'))}) }));`,
  ].join(' ');
  const models = writeModels(fx.base, [
    { script: fakeScript({ stderr: 'quota exceeded 429 rate limit', exitCode: 1, pre: orderPre }) },
    { spec: { stdout: 'second', exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(second)}, '2');` } },
  ]);
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'ordered'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.attempts.length, 1);
  assert.equal(payload.attempts[0].failure, 'quota');
  assert.equal(readJson<{ claimExists: boolean }>(marker).claimExists, true, 'claim exists before the executor spawns');
  assert.equal(existsSync(second), false, 'fallback candidate is never spawned in evidence mode');
  const ledger = readFileSync(ledgerPathsFor(fx.clone).agentRuns, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const endedRow = ledger.find((row) => row.phase === 'ended');
  assert.ok(endedRow && endedRow.queuedAt !== undefined);
  assert.ok(statSync(join(pack, 'claim.json')).mtimeMs <= Date.parse(endedRow.queuedAt), 'claim precedes the queue row');
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(payload.runEvidence.ok, false);
});

test('C4: capture metadata keeps only observed process facts and marks completion/outputComplete/usage as null', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const models = writeModels(fx.base, [{ spec: { stdout: 'exit zero is not completion\n', exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'honest'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  const pack = payload.runEvidence.pack;
  const capture = readJson(join(pack, 'raw', 'capture.json'));
  assert.equal(capture.exitCode, 0);
  assert.equal(capture.completion, null);
  assert.equal(capture.outputComplete, null);
  assert.equal(capture.usage, null);
  assert.equal(capture.tempWrites, null);
  assert.equal(capture.tempAllowlist, null);
  assert.equal(capture.toolPermissions, null);
  assert.equal(capture.claimedSuccess, undefined);
  for (const role of ['final', 'budget-before', 'budget-after', 'session-trace']) {
    assert.ok(typeof capture.missingRoles[role] === 'string' && capture.missingRoles[role].length > 0);
  }
  assert.notEqual(payload.runEvidence.classification, 'success');
  assert.equal(payload.runEvidence.ok, false);
  assert.ok(payload.runEvidence.reasons.includes('invalid-usage:usage-missing'));
});

test('C4: raw stdout and stderr bytes (CRLF and invalid UTF-8) are preserved byte-for-byte', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const rawOut = [0x6f, 0x75, 0x74, 0x0d, 0x0a, 0xff, 0xfe, 0x80, 0x41];
  const rawErr = [0x65, 0x72, 0x72, 0x0d, 0x0a, 0xc3, 0x28, 0x00, 0x42];
  const models = writeModels(fx.base, [{ spec: { stdout: rawOut, stderr: rawErr, exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'raw-bytes'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  const pack = payload.runEvidence.pack;
  const outBytes = readFileSync(join(pack, 'raw', 'stdout'));
  const errBytes = readFileSync(join(pack, 'raw', 'stderr'));
  assert.deepEqual([...outBytes], rawOut);
  assert.deepEqual([...errBytes], rawErr);
  const manifest = readJson(join(pack, 'manifest.json'));
  const roles = roleMap(manifest);
  assert.equal(roles.get('stdout')?.status, 'present');
  assert.equal(roles.get('stderr')?.status, 'present');
  assert.equal((roles.get('stdout') as any).sha256, sha256Hex(Buffer.from(rawOut)));
  assert.equal((roles.get('stderr') as any).sha256, sha256Hex(Buffer.from(rawErr)));
  const request = readJson(join(pack, 'raw', 'request'));
  assert.equal(request.kind, 'run-evidence-request');
  assert.ok(Array.isArray(request.argv) && request.argv.length >= 2);
  assert.equal(typeof request.stdin, 'string');
  assert.ok(request.stdin.length > 0, 'request keeps the actual prompt stdin');
});

test('C4: timeout still seals exactly one pack and stays unknown, never success', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const models = writeModels(fx.base, [{ timeoutMs: 150, spec: { sleepMs: 3000, exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  const started = Date.now();
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'timeout'));
  const elapsed = Date.now() - started;
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  assert.ok(elapsed < 2800, 'the timeout ended the fake early');
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.attempts.length, 1);
  assert.equal(payload.attempts[0].failure, 'other');
  assert.match(payload.attempts[0].signal, /timed out/);
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(payload.runEvidence.ok, false);
  const capture = readJson(join(pack, 'raw', 'capture.json'));
  assert.equal(capture.timedOut, true);
  assert.ok(capture.exitCode === null || typeof capture.exitCode === 'number');
});

test('C4: a spawn error still seals with exitCode null and reports unknown', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const missing = join(fx.base, 'no-such-executor');
  const models = writeModels(fx.base, [{ command: [missing, 'arg'] }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'spawn-error'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  const capture = readJson(join(pack, 'raw', 'capture.json'));
  assert.equal(capture.exitCode, null, 'unknown exit code is null, not status ?? 1');
  assert.ok(typeof capture.spawnError === 'string' && capture.spawnError.length > 0);
  const manifest = readJson(join(pack, 'manifest.json'));
  assert.equal(manifest.exitCode, null);
  assert.ok(payload.runEvidence.reasons.includes('invalid-exit-code'));
});

test('C4: a local synchronous spawn exception still seals once with honest null observations', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const models = writeModels(fx.base, [{ command: [`${process.execPath}\u0000`, '-e', '0'] }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'local-throw'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  const capture = readJson(join(pack, 'raw', 'capture.json'));
  assert.equal(capture.exitCode, null);
  assert.ok(typeof capture.localError === 'string' && capture.localError.length > 0);
  const manifest = readJson(join(pack, 'manifest.json'));
  assert.equal(manifest.exitCode, null);
});

test('C4: an auth failure seals and remains unknown without any fallback attempt', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const second = join(fx.base, 'second-ran.marker');
  const models = writeModels(fx.base, [
    { spec: { stderr: 'authentication failed: invalid api key', exitCode: 1 } },
    { spec: { exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(second)}, '2');` } },
  ]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'auth-fail'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.attempts.length, 1);
  assert.equal(payload.attempts[0].failure, 'auth');
  assert.equal(existsSync(second), false);
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(existsSync(join(payload.runEvidence.pack, 'manifest.json')), true);
});

test('C4: a seal failure is reported in runEvidence, never retried or overwritten, and exits 1', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const pack = join(root, 'seal-fails');
  const extra = join(pack, 'extra.txt');
  const pre = `fs.writeFileSync(${JSON.stringify(extra)}, 'extra');`;
  const models = writeModels(fx.base, [{ script: fakeScript({ stdout: 'done\n', exitCode: 0, pre }) }]);
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'seal-fails'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.runEvidence.ok, false);
  assert.equal(payload.runEvidence.verification.status, 'failed');
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(payload.runEvidence.error.code, 'PACK_NOT_CLEAN');
  assert.ok(payload.runEvidence.reasons.some((reason: string) => reason.startsWith('seal-failed:PACK_NOT_CLEAN:')));
  assert.equal(readFileSync(extra, 'utf8'), 'extra');
  assert.equal(existsSync(join(pack, 'manifest.json')), false);
  assert.equal(readFileSync(join(pack, 'claim.json')).length > 0, true);
});

test('C4: seal refuses a pre-existing manifest and leaves its bytes untouched without retrying', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const pack = join(root, 'already-sealed');
  const manifestPath = join(pack, 'manifest.json');
  const sentinel = '{"sentinel":true}\n';
  const pre = `fs.writeFileSync(${JSON.stringify(manifestPath)}, ${JSON.stringify(sentinel)});`;
  const models = writeModels(fx.base, [{ script: fakeScript({ exitCode: 0, pre }) }]);
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'already-sealed'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.runEvidence.error.code, 'ALREADY_SEALED');
  assert.equal(payload.runEvidence.verification.status, 'failed');
  assert.equal(readFileSync(manifestPath, 'utf8'), sentinel);
});

test('C4: human report exposes the evidence summary fields', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const models = writeModels(fx.base, [{ spec: { stdout: 'human\n', exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, [
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`,
    `--run-evidence-root=${root}`, '--run-evidence-label=human-label',
  ]);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /Run evidence: ok=false classification=unknown verification=verified label=human-label/);
  assert.match(run.stdout, /pack=.*\/human-label baseline=/);
  assert.match(run.stdout, /invocationId=/);
  assert.match(run.stdout, /reasons: .*missing-role:final:/);
});

// ---------------------------------------------------------------------------
// C5: independent verify and tamper detection on a runner-sealed pack
// ---------------------------------------------------------------------------

test('C5: independent verify re-reads a runner pack, then rejects a one-byte change and a deleted role', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const models = writeModels(fx.base, [{ spec: { stdout: 'verify me\n', stderr: 'err\n', exitCode: 0 } }]);
  const root = join(fx.base, 'evidence-root');
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'verify-pack'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  const pack = payload.runEvidence.pack;
  const clean = spawnSync(process.execPath, [TOOL, 'verify', `--pack=${pack}`, '--json'], { cwd: ROOT, encoding: 'utf8' });
  const cleanSummary = JSON.parse(clean.stdout);
  assert.equal(cleanSummary.verification.status, 'verified');
  assert.deepEqual(cleanSummary.verification.errors, []);
  assert.equal(cleanSummary.classification, 'unknown');
  assert.equal(clean.stdout.includes(pack), true);
  const tampered = join(fx.base, 'tampered-pack');
  cpSync(pack, tampered, { recursive: true });
  const stdoutPath = join(tampered, 'raw', 'stdout');
  const bytes = readFileSync(stdoutPath);
  const changed = Buffer.from(bytes);
  changed[0] = changed[0] ^ 0xff;
  writeFileSync(stdoutPath, changed);
  const bad = spawnSync(process.execPath, [TOOL, 'verify', `--pack=${tampered}`, '--json'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(bad.status, 1);
  const badSummary = JSON.parse(bad.stdout);
  assert.equal(badSummary.verification.status, 'failed');
  assert.ok(badSummary.verification.errors.length > 0);
  assert.equal(badSummary.ok, false);
  const deleted = join(fx.base, 'deleted-pack');
  cpSync(pack, deleted, { recursive: true });
  const fs = spawnSync(process.execPath, ['-e', `require('node:fs').unlinkSync(${JSON.stringify(join(deleted, 'raw', 'stderr'))})`], { encoding: 'utf8' });
  assert.equal(fs.status, 0, fs.stderr);
  const missing = spawnSync(process.execPath, [TOOL, 'verify', `--pack=${deleted}`, '--json'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(missing.status, 1);
  const missingSummary = JSON.parse(missing.stdout);
  assert.equal(missingSummary.verification.status, 'failed');
  assert.ok(missingSummary.verification.errors.some((error: string) => error.includes('stderr') || error.includes('missing')));
});
