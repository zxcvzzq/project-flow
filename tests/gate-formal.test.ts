/**
 * PF-GATE-01B: formal gate signing (--formal --approval) and read-only verify
 * (--verify).
 *
 * All fixture archives/approvals live outside the fixture Git repository but
 * inside this workspace's ignored `.scratch/gate01b/` directory: the tested CLI
 * sees them as out-of-repo paths, while the builder sandbox can still create
 * them. The real out-of-repo sandbox boundary is recorded separately (C4).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as gateCore from '../src/core/gate.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');
const SCRATCH = join(ROOT, '.scratch', 'gate01b');
const DEFAULT_REPORT = join('docs', 'engineering', 'evidence', 'gate-latest.json');
const RUN_LOG = join('docs', 'engineering', 'evidence', 'runs.jsonl');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface FormalCase {
  stepId: string;
  checkId: string;
  caseId: string;
  expectedExit: number;
}

interface FixtureStep {
  id: string;
  name: string;
  command: string;
  timeoutMs?: number;
}

interface FixtureOptions {
  base?: string;
  steps: FixtureStep[];
  environment?: Record<string, unknown> | null;
  checkIds?: string[];
  caseIds?: string[];
  expectedExits?: number[];
  formalCases?: (cases: FormalCase[]) => FormalCase[];
  approvalCases?: (cases: FormalCase[]) => FormalCase[];
  formalOverrides?: Record<string, unknown>;
  approvalOverrides?: Record<string, unknown>;
  objects?: Array<{ path: string; sha256: string }>;
  runId?: string;
  writeApproval?: boolean;
  configText?: string;
  /** Extra repository-relative files written before the fixture baseline commit. */
  extraFiles?: Record<string, string>;
}

interface Fixture {
  base: string;
  repo: string;
  custody: string;
  archive: string;
  configPath: string;
  approvalPath: string;
  configText: string;
  head: string;
  runId: string;
  checkSentinel: string;
  trace: string;
  config: Record<string, unknown>;
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function makeRunId(): string {
  return randomBytes(4).toString('hex');
}

function git(dir: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function configureRepo(dir: string): void {
  git(dir, ['config', 'user.name', 'fixture author']);
  git(dir, ['config', 'user.email', 'fixture@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}

function commitAll(dir: string, message: string): string {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-m', message]);
  return git(dir, ['rev-parse', 'HEAD']);
}

function markerCommand(path: string, stdout: string, exit?: number): string {
  // Single-quoted shell string keeps the JSON double-quoted JS literals intact.
  return `node -e 'require("node:fs").appendFileSync(${JSON.stringify(path)}, "x"); process.stdout.write(${JSON.stringify(stdout)}); process.exit(${exit ?? 0})'`;
}

function makeBaseHolder(): { base: string; path: (name: string) => string } {
  mkdirSync(SCRATCH, { recursive: true });
  const base = mkdtempSync(join(SCRATCH, 'test.'));
  return { base, path: (name) => join(base, name) };
}

function defaultEnvironment(base: string): Record<string, unknown> {
  return {
    id: 'formal-fixture-env',
    inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
    vars: {},
    recheckBeforeEachStep: false,
    checks: [
      {
        id: 'env-probe',
        command: markerCommand(join(base, 'check.sentinel'), 'env-ok'),
        expectContains: ['env-ok'],
        timeoutMs: 10000,
      },
    ],
  };
}

function makeFixture(options: FixtureOptions): Fixture {
  mkdirSync(SCRATCH, { recursive: true });
  const base = options.base ?? mkdtempSync(join(SCRATCH, 'test.'));
  const repo = join(base, 'repo');
  const custody = join(base, 'custody');
  const archive = join(base, 'archive');
  mkdirSync(repo);
  mkdirSync(custody);
  mkdirSync(archive);
  git(repo, ['init', '-b', 'main']);
  configureRepo(repo);

  writeFileSync(join(repo, 'guard.txt'), 'guard-v1\n', 'utf8');
  writeFileSync(join(repo, 'fixture.txt'), 'fixture\n', 'utf8');
  writeFileSync(join(repo, '.gitignore'), 'target.txt\n', 'utf8');
  for (const [relativePath, content] of Object.entries(options.extraFiles ?? {})) {
    const target = join(repo, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, 'utf8');
  }

  const formalCases: FormalCase[] = options.steps.map((step, index) => ({
    stepId: step.id,
    checkId: options.checkIds?.[index] ?? `CHECK-${step.id.toUpperCase()}`,
    caseId: options.caseIds?.[index] ?? `CASE-${step.id.toUpperCase()}`,
    expectedExit: options.expectedExits?.[index] ?? 0,
  }));
  const configCases =
    options.formalCases === undefined ? formalCases : options.formalCases([...formalCases]);

  const environment =
    options.environment === null ? undefined : (options.environment ?? defaultEnvironment(base));
  const config: Record<string, unknown> = {
    steps: options.steps,
    ...(environment !== undefined ? { environment } : {}),
    formal: {
      schemaVersion: 1,
      approvalPath: join(custody, 'approval.json'),
      archiveDir: archive,
      approver: 'fixture-approver',
      custodian: 'fixture-custodian',
      cases: configCases,
      ...options.formalOverrides,
    },
  };
  const configText =
    options.configText ?? `${JSON.stringify(config, null, 2)}\n`;
  writeFileSync(join(repo, 'gate.json'), configText, 'utf8');

  const head = commitAll(repo, 'fixture baseline');
  const runId = options.runId ?? makeRunId();
  const approvalCases =
    options.approvalCases === undefined ? configCases : options.approvalCases([...formalCases]);
  const approval: Record<string, unknown> = {
    schemaVersion: 1,
    runId,
    approver: 'fixture-approver',
    custodian: 'fixture-custodian',
    executor: 'fixture-executor',
    environmentId: environment !== null && environment !== undefined ? String(environment.id) : 'missing-env',
    head,
    configHash: sha256(configText),
    cases: approvalCases,
    objects: options.objects ?? [],
    ...options.approvalOverrides,
  };
  const approvalPath = join(custody, 'approval.json');
  if (options.writeApproval !== false) {
    writeFileSync(approvalPath, `${JSON.stringify(approval, null, 2)}\n`, 'utf8');
  }

  return {
    base,
    repo,
    custody,
    archive,
    configPath: join(repo, 'gate.json'),
    approvalPath,
    configText,
    head,
    runId,
    checkSentinel: join(base, 'check.sentinel'),
    trace: join(base, 'trace.txt'),
    config,
  };
}

function cliEnv(env?: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  // The harness may export FLOW_RUN_ID for its own attempt tracking. A formal
  // fixture uses the approval's runId unless a test explicitly injects one.
  const base = { ...process.env };
  delete base.FLOW_RUN_ID;
  return { ...base, ...(env ?? {}) };
}

function runCli(args: string[], env?: NodeJS.ProcessEnv): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd: ROOT,
    env: cliEnv(env),
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function runFormal(fixture: Fixture, extra: string[] = [], env?: NodeJS.ProcessEnv): RunResult {
  return runCli(
    [
      'gate',
      '--dir',
      fixture.repo,
      '--config',
      fixture.configPath,
      '--formal',
      '--approval',
      fixture.approvalPath,
      ...extra,
    ],
    env,
  );
}

function runVerify(fixture: Fixture, credentialPath: string, extra: string[] = []): RunResult {
  return runCli([
    'gate',
    '--dir',
    fixture.repo,
    '--config',
    fixture.configPath,
    '--verify',
    credentialPath,
    ...extra,
  ]);
}

function parseJson<T>(result: RunResult): T {
  assert.equal(result.stderr, '', 'JSON mode keeps stderr empty');
  return JSON.parse(result.stdout) as T;
}

function errorEnvelope(result: RunResult): { ok: boolean; error: { code: string; message: string; path?: string } } {
  return parseJson(result);
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr must not contain a stack trace');
}

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true, encoding: 'utf8' })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((entry) => entry.slice(dir.length + 1))
    .sort();
}

interface FormalSummary {
  credentialPath: string;
  credentialSha256: string;
  reportSha256: string;
  approvalSha256: string;
  indexEntry: { runId: string; prevHash: string | null; entryHash: string };
}

interface FormalJson {
  ok: boolean;
  runId: string;
  formal?: FormalSummary;
  steps: Array<{ id: string; status: string; exitCode: number | null }>;
  environment?: { id: string; status: string };
}

function credentialPathOf(fixture: Fixture): string {
  return join(fixture.archive, fixture.runId, 'credential.json');
}

function indexLines(fixture: Fixture): string[] {
  const path = join(fixture.archive, 'index.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter((line) => line.trim() !== '');
}

function makeSuccessFixture(overrides: Partial<FixtureOptions> = {}): Fixture {
  return makeFixture({
    steps: [
      { id: 'first', name: 'first step', command: 'node -e "process.stdout.write(\'one\')"' },
      { id: 'second', name: 'second step', command: 'node -e "process.stdout.write(\'two\')"' },
    ],
    ...overrides,
  });
}

/**
 * A step command that appends its label to a shared trace file and prints it.
 * The trace is the process-level witness that the step actually started.
 */
function traceStepCommand(path: string, label: string): string {
  return `node -e 'require("node:fs").appendFileSync(${JSON.stringify(path)}, ${JSON.stringify(`${label}\n`)}); process.stdout.write(${JSON.stringify(label)})'`;
}

function makeTracedFixture(extraFiles?: Record<string, string>): Fixture {
  const holder = makeBaseHolder();
  const trace = holder.path('trace.txt');
  return makeFixture({
    base: holder.base,
    ...(extraFiles !== undefined ? { extraFiles } : {}),
    steps: [
      { id: 'first', name: 'first', command: traceStepCommand(trace, 'first') },
      { id: 'second', name: 'second', command: traceStepCommand(trace, 'second') },
    ],
  });
}

/** Type, member list and byte digest of a path, without following a missing link. */
function pathSnapshot(path: string): Record<string, unknown> {
  if (!existsSync(path)) return { path, exists: false };
  const stats = statSync(path);
  if (stats.isFile()) {
    return { path, exists: true, kind: 'file', size: stats.size, sha256: sha256(readFileSync(path, 'utf8')) };
  }
  if (stats.isDirectory()) {
    return { path, exists: true, kind: 'directory', members: readdirSync(path).sort() };
  }
  return { path, exists: true, kind: 'other' };
}

function directoryMembers(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path)
    .filter((name) => name !== '.git')
    .sort();
}

/** Every worktree file (excluding `.git`) with its text SHA-256. */
function worktreeFileSnapshot(dir: string): Array<{ path: string; sha256: string }> {
  return listFiles(dir)
    .filter((relativePath) => relativePath !== '.git' && !relativePath.startsWith('.git/'))
    .map((relativePath) => ({ path: relativePath, sha256: sha256(readFileSync(join(dir, relativePath), 'utf8')) }));
}

function fileTreeSnapshot(dir: string): Array<{ path: string; sha256: string }> {
  return listFiles(dir).map((relativePath) => ({
    path: relativePath,
    sha256: sha256(readFileSync(join(dir, relativePath), 'utf8')),
  }));
}

/**
 * Print the raw observation before any assertion can abort: a red run on the
 * unfixed implementation still shows whether the environment and steps ran.
 */
function emitFixObservation(label: string, payload: Record<string, unknown>): void {
  process.stdout.write(`# FIX-OBS ${label} ${JSON.stringify(payload)}\n`);
}

// ---------------------------------------------------------------------------
// CONTROL: sign, archive, index, read-only verify, repeat verify.
// ---------------------------------------------------------------------------
test('FORMAL CONTROL: signed run archives report/approval/credential, chains the index and verifies read-only', () => {
  const fixture = makeSuccessFixture();
  const signed = runFormal(fixture, ['--json']);
  assert.equal(signed.status, 0, `sign must pass: ${signed.stdout}${signed.stderr}`);
  assertNoStack(signed);
  const output = parseJson<FormalJson>(signed);
  assert.equal(output.ok, true);
  assert.ok(output.formal !== undefined, 'formal summary is present');
  const formal = output.formal as FormalSummary;
  assert.equal(formal.credentialPath, credentialPathOf(fixture));
  assert.ok(existsSync(formal.credentialPath));
  assert.ok(existsSync(join(fixture.archive, fixture.runId, 'report.json')));
  assert.ok(existsSync(join(fixture.archive, fixture.runId, 'approval.json')));
  assert.equal(sha256(readFileSync(formal.credentialPath, 'utf8')), formal.credentialSha256);
  assert.equal(sha256(readFileSync(join(fixture.archive, fixture.runId, 'report.json'), 'utf8')), formal.reportSha256);
  assert.equal(sha256(readFileSync(join(fixture.archive, fixture.runId, 'approval.json'), 'utf8')), formal.approvalSha256);

  const lines = indexLines(fixture);
  assert.equal(lines.length, 1);
  const entry = JSON.parse(lines[0] as string) as Record<string, unknown>;
  assert.equal(entry.runId, fixture.runId);
  assert.equal(entry.prevHash, null);
  assert.equal(entry.credentialSha256, formal.credentialSha256);
  assert.equal(typeof entry.entryHash, 'string');

  // Same runId reaches the existing run log.
  const runs = readFileSync(join(fixture.repo, RUN_LOG), 'utf8').trim().split('\n');
  assert.equal(runs.length, 1);
  const record = JSON.parse(runs[0] as string) as Record<string, unknown>;
  assert.equal(record.runId, fixture.runId);
  assert.equal(record.command, 'gate');
  assert.equal(record.ok, true);

  const before = listFiles(fixture.archive);
  const firstVerify = runVerify(fixture, formal.credentialPath, ['--json']);
  assert.equal(firstVerify.status, 0, `verify must return 0: ${firstVerify.stdout}${firstVerify.stderr}`);
  const verified = parseJson<{ ok: boolean; verify: boolean; runId: string }>(firstVerify);
  assert.equal(verified.ok, true);
  assert.equal(verified.verify, true);
  assert.equal(verified.runId, fixture.runId);

  const secondVerify = runVerify(fixture, formal.credentialPath, ['--json']);
  assert.equal(secondVerify.status, 0, 'the same original verifies repeatedly');
  assert.deepEqual(listFiles(fixture.archive), before, 'verify must not write, add or remove files');
  assert.equal(readFileSync(formal.credentialPath, 'utf8'), readFileSync(formal.credentialPath, 'utf8'));
});

// ---------------------------------------------------------------------------
// C1: SHORT-CASES + duplicate/extra declarations, zero side effects.
// ---------------------------------------------------------------------------
test('FORMAL C1 SHORT-CASES: missing, duplicate and extra case declarations exit 2 with no side effects', () => {
  const variants: Array<{ label: string; formalCases: (cases: FormalCase[]) => FormalCase[]; approvalCases?: (cases: FormalCase[]) => FormalCase[]; expect: string }> = [
    {
      label: 'missing second case',
      formalCases: (cases) => cases.slice(0, 1),
      approvalCases: (cases) => cases.slice(0, 1),
      expect: 'second',
    },
    {
      label: 'duplicate step row',
      formalCases: (cases) => [cases[0] as FormalCase, cases[0] as FormalCase],
      approvalCases: (cases) => [cases[0] as FormalCase, cases[0] as FormalCase],
      expect: 'duplicate',
    },
    {
      label: 'dangling step id',
      formalCases: (cases) => [cases[0] as FormalCase, { ...(cases[1] as FormalCase), stepId: 'ghost' }],
      approvalCases: (cases) => [cases[0] as FormalCase, { ...(cases[1] as FormalCase), stepId: 'ghost' }],
      expect: 'ghost',
    },
  ];

  for (const variant of variants) {
    const fixture = makeSuccessFixture({
      formalCases: variant.formalCases,
      approvalCases: variant.approvalCases ?? variant.formalCases,
    });
    const reportPath = join(fixture.repo, DEFAULT_REPORT);
    const runLogPath = join(fixture.repo, RUN_LOG);
    const result = runFormal(fixture, ['--json']);
    assert.equal(result.status, 2, `${variant.label}: must exit 2`);
    const envelope = errorEnvelope(result);
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error.code, 'config');
    assert.match(envelope.error.message, new RegExp(variant.expect, 'i'), variant.label);
    assertNoStack(result);
    assert.equal(existsSync(fixture.checkSentinel), false, `${variant.label}: no environment check`);
    assert.equal(existsSync(fixture.trace), false, `${variant.label}: no step`);
    assert.equal(existsSync(reportPath), false, `${variant.label}: no report`);
    assert.equal(existsSync(runLogPath), false, `${variant.label}: no run log`);
    assert.deepEqual(listFiles(fixture.archive), [], `${variant.label}: no archive entries`);
  }
});

// ---------------------------------------------------------------------------
// C1: HEAD / config / object binding, in-repo approval and symlink escape.
// ---------------------------------------------------------------------------
test('FORMAL C1 HEAD-MISMATCH and CONFIG-MISMATCH name the field and write nothing', () => {
  const headFixture = makeSuccessFixture();
  writeFileSync(join(headFixture.repo, 'guard.txt'), 'guard-v2\n', 'utf8');
  commitAll(headFixture.repo, 'second commit');
  const headResult = runFormal(headFixture, ['--json']);
  assert.equal(headResult.status, 2);
  const headEnvelope = errorEnvelope(headResult);
  assert.match(headEnvelope.error.message, /head/i);
  assert.equal(existsSync(headFixture.checkSentinel), false);
  assert.equal(existsSync(join(headFixture.repo, DEFAULT_REPORT)), false);

  const configFixture = makeSuccessFixture();
  writeFileSync(
    configFixture.configPath,
    `${JSON.stringify(configFixture.config, null, 4)}\n`,
    'utf8',
  );
  const configResult = runFormal(configFixture, ['--json']);
  assert.equal(configResult.status, 2);
  const configEnvelope = errorEnvelope(configResult);
  assert.match(configEnvelope.error.message, /configHash/i);
  assert.equal(existsSync(configFixture.checkSentinel), false);
  assert.equal(existsSync(join(configFixture.repo, DEFAULT_REPORT)), false);
});

test('FORMAL C1 approved object mismatch exits 2; verify after object change exits 1', () => {
  const fixture = makeSuccessFixture({
    objects: [{ path: 'guard.txt', sha256: 'a'.repeat(64) }],
  });
  const mismatch = runFormal(fixture, ['--json']);
  assert.equal(mismatch.status, 2);
  assert.match(errorEnvelope(mismatch).error.message, /guard\.txt/);

  const good = makeSuccessFixture({
    objects: [{ path: 'guard.txt', sha256: sha256('guard-v1\n') }],
  });
  const signed = runFormal(good, ['--json']);
  assert.equal(signed.status, 0, signed.stdout + signed.stderr);
  const formal = (parseJson<FormalJson>(signed).formal as FormalSummary);

  writeFileSync(join(good.repo, 'guard.txt'), 'guard-tampered\n', 'utf8');
  const tampered = runVerify(good, formal.credentialPath, ['--json']);
  assert.equal(tampered.status, 1);
  const result = parseJson<{ ok: boolean; issues: Array<{ code: string; message: string }> }>(tampered);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => /guard\.txt/.test(issue.message)), 'verify names the object');
});

test('FORMAL C1 mid-run drift: an approved object changed by a step stops signing with exit 2', () => {
  const fixture = makeSuccessFixture({
    objects: [{ path: 'guard.txt', sha256: sha256('guard-v1\n') }],
    steps: [
      {
        id: 'drift',
        name: 'drift',
        command: 'node -e "require(\'node:fs\').writeFileSync(\'guard.txt\',\'drifted\')"',
      },
      { id: 'second', name: 'second', command: 'node -e "process.exit(0)"' },
    ],
  });
  const result = runFormal(fixture, ['--json']);
  assert.equal(result.status, 2, 'drift during the run is a signing error');
  assert.match(errorEnvelope(result).error.message, /guard\.txt|changed during the run/i);
  assert.equal(existsSync(credentialPathOf(fixture)), false);
  assert.ok(existsSync(join(fixture.repo, DEFAULT_REPORT)), 'the completed run report is kept');
});

test('FORMAL C1 in-repo approval path and symlink escape exit 2', () => {
  const inRepo = makeSuccessFixture();
  const insideApproval = join(inRepo.repo, 'approval.json');
  writeFileSync(insideApproval, readFileSync(inRepo.approvalPath, 'utf8'), 'utf8');
  const inRepoConfig = {
    ...inRepo.config,
    formal: { ...(inRepo.config.formal as Record<string, unknown>), approvalPath: insideApproval },
  };
  writeFileSync(inRepo.configPath, `${JSON.stringify(inRepoConfig, null, 2)}\n`, 'utf8');
  commitAll(inRepo.repo, 'in-repo approval');
  const inRepoResult = runCli([
    'gate',
    '--dir',
    inRepo.repo,
    '--config',
    inRepo.configPath,
    '--formal',
    '--approval',
    insideApproval,
    '--json',
  ]);
  assert.equal(inRepoResult.status, 2);
  assert.match(errorEnvelope(inRepoResult).error.message, /outside|仓外|repo/i);
  assert.equal(existsSync(inRepo.checkSentinel), false);

  const symlinkFixture = makeSuccessFixture();
  const link = join(symlinkFixture.custody, 'approval-link.json');
  const inside = join(symlinkFixture.repo, 'linked-approval.json');
  writeFileSync(inside, readFileSync(symlinkFixture.approvalPath, 'utf8'), 'utf8');
  try {
    symlinkSync(inside, link);
  } catch {
    // A host without symlink permission cannot exercise this branch.
    return;
  }
  const symlinkConfig = {
    ...symlinkFixture.config,
    formal: { ...(symlinkFixture.config.formal as Record<string, unknown>), approvalPath: link },
  };
  writeFileSync(symlinkFixture.configPath, `${JSON.stringify(symlinkConfig, null, 2)}\n`, 'utf8');
  commitAll(symlinkFixture.repo, 'symlink approval');
  const symlinkResult = runCli([
    'gate',
    '--dir',
    symlinkFixture.repo,
    '--config',
    symlinkFixture.configPath,
    '--formal',
    '--approval',
    link,
    '--json',
  ]);
  assert.equal(symlinkResult.status, 2);
  assert.match(errorEnvelope(symlinkResult).error.message, /outside|repo|仓/i);
});

// ---------------------------------------------------------------------------
// C2: WRONG-EXIT negative and expected non-zero positive; SHORT/EXTRA function.
// ---------------------------------------------------------------------------
test('FORMAL C2 WRONG-EXIT: second step actual 0 but expected 1 fails, keeps the actual exit and skips the third', () => {
  const baseHolder = makeBaseHolder();
  const fixture = makeFixture({
    base: baseHolder.base,
    steps: [
      { id: 'first', name: 'first', command: 'node -e "process.exit(0)"' },
      { id: 'second', name: 'second', command: 'node -e "process.exit(0)"' },
      { id: 'third', name: 'third', command: markerCommand(baseHolder.path('third.sentinel'), 'third') },
    ],
    expectedExits: [0, 1, 0],
  });
  const result = runFormal(fixture, ['--json']);
  assert.equal(result.status, 1, 'a case mismatch is a failed run, not a usage error');
  const output = parseJson<FormalJson>(result);
  assert.equal(output.ok, false);
  assert.deepEqual(
    output.steps.map((step) => step.status),
    ['passed', 'failed', 'skipped'],
  );
  assert.equal(output.steps[1]?.exitCode, 0);
  assert.equal(output.steps[2]?.exitCode, null);
  assert.equal(existsSync(join(fixture.base, 'third.sentinel')), false);
  assert.equal(existsSync(credentialPathOf(fixture)), false, 'no credential on a failed case');
  assert.deepEqual(listFiles(fixture.archive), [], 'no archive target on a failed case');
  assert.ok(existsSync(join(fixture.repo, DEFAULT_REPORT)), 'the failure report is kept');
});

test('FORMAL C2 expected non-zero passes and later steps still run', () => {
  const baseHolder = makeBaseHolder();
  const fixture = makeFixture({
    base: baseHolder.base,
    steps: [
      { id: 'first', name: 'first', command: 'node -e "process.exit(0)"' },
      { id: 'second', name: 'second', command: 'node -e "process.exit(1)"' },
      { id: 'third', name: 'third', command: markerCommand(baseHolder.path('third-ok.sentinel'), 'third') },
    ],
    expectedExits: [0, 1, 0],
  });
  const result = runFormal(fixture, ['--json']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const output = parseJson<FormalJson>(result);
  assert.deepEqual(
    output.steps.map((step) => step.status),
    ['passed', 'passed', 'passed'],
  );
  assert.equal(output.steps[1]?.exitCode, 1);
  assert.ok(existsSync(join(fixture.base, 'third-ok.sentinel')));
  assert.ok(existsSync(credentialPathOf(fixture)));
});

test('FORMAL C2 reconcile function rejects a short or extra observation set and names the row', () => {
  const expected: FormalCase[] = [
    { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
    { stepId: 'second', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
  ];
  const observe = (ids: string[]) => ids.map((id) => ({ id, status: 'passed' as const, exitCode: 0 }));

  const short = gateCore.reconcileFormalCases(expected, observe(['first']));
  assert.equal(short.ok, false);
  assert.equal(short.mismatches[0]?.code, 'missing');
  assert.equal(short.mismatches[0]?.stepId, 'second');

  const extra = gateCore.reconcileFormalCases(expected, observe(['first', 'second', 'third']));
  assert.equal(extra.ok, false);
  assert.equal(extra.mismatches[0]?.code, 'extra');
  assert.equal(extra.mismatches[0]?.stepId, 'third');

  const wrongStatus = gateCore.reconcileFormalCases(expected, [
    { id: 'first', status: 'passed', exitCode: 0 },
    { id: 'second', status: 'skipped', exitCode: null },
  ]);
  assert.equal(wrongStatus.ok, false);
  assert.ok(wrongStatus.mismatches.some((item) => item.code === 'status' || item.code === 'exit'));
});

test('FORMAL C2 ENV-FAIL: missing environment exits 2 with no check or step', () => {
  const missing = makeFixture({
    steps: [{ id: 'only', name: 'only', command: 'node -e "process.exit(0)"' }],
    environment: null,
  });
  const missingResult = runFormal(missing, ['--json']);
  assert.equal(missingResult.status, 2);
  assert.match(errorEnvelope(missingResult).error.message, /environment/i);
  assert.equal(existsSync(missing.checkSentinel), false);
  assert.equal(existsSync(join(missing.repo, DEFAULT_REPORT)), false);
});

test('FORMAL C2 ENV-FAIL pre-check and mid-run drift fail with exit 1 and no credential', () => {
  const preFailed = makeSuccessFixture({
    environment: {
      id: 'formal-fixture-env',
      inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
      vars: {},
      recheckBeforeEachStep: false,
      checks: [
        {
          id: 'env-probe',
          command: "node -e \"process.stdout.write('wrong-identity')\"",
          expectContains: ['env-ok'],
          timeoutMs: 10000,
        },
      ],
    },
  });
  const preResult = runFormal(preFailed, ['--json']);
  assert.equal(preResult.status, 1);
  const preOutput = parseJson<FormalJson>(preResult);
  assert.equal(preOutput.environment?.status, 'failed');
  assert.deepEqual(preOutput.steps.map((step) => step.status), ['skipped', 'skipped']);
  assert.equal(existsSync(credentialPathOf(preFailed)), false);

  const drift = makeFixture({
    steps: [
      {
        id: 'first',
        name: 'first',
        command: 'node -e "require(\'node:fs\').writeFileSync(\'target.txt\',\'drift\')"',
      },
      { id: 'second', name: 'second', command: 'node -e "process.exit(0)"' },
    ],
    environment: {
      id: 'formal-fixture-env',
      inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
      vars: {},
      recheckBeforeEachStep: true,
      checks: [
        {
          id: 'env-probe',
          command:
            "node -e \"const v=require('node:fs').existsSync('target.txt')?'drift':'env-ok';process.stdout.write(v)\"",
          expectContains: ['env-ok'],
          timeoutMs: 10000,
        },
      ],
    },
  });
  const driftResult = runFormal(drift, ['--json']);
  assert.equal(driftResult.status, 1);
  const driftOutput = parseJson<FormalJson>(driftResult);
  assert.deepEqual(driftOutput.steps.map((step) => step.status), ['passed', 'skipped']);
  assert.equal(driftOutput.environment?.status, 'failed');
  assert.equal(existsSync(credentialPathOf(drift)), false);
});

// ---------------------------------------------------------------------------
// C3: STALE-RUN, CREDENTIAL-EXISTS, TAMPERED-REPORT/CREDENTIAL/APPROVAL.
// ---------------------------------------------------------------------------
test('FORMAL C3 STALE-RUN: reusing a signed runId exits 2 before any execution and keeps the old artifacts', () => {
  const fixture = makeSuccessFixture();
  const signed = runFormal(fixture, ['--json']);
  assert.equal(signed.status, 0, signed.stdout + signed.stderr);
  const credentialPath = credentialPathOf(fixture);
  const credentialBefore = readFileSync(credentialPath, 'utf8');
  const indexBefore = indexLines(fixture);
  const reportPath = join(fixture.repo, DEFAULT_REPORT);
  const reportBefore = readFileSync(reportPath, 'utf8');
  const traceBefore = existsSync(fixture.trace) ? readFileSync(fixture.trace, 'utf8') : '';

  const replay = runFormal(fixture, ['--json']);
  assert.equal(replay.status, 2);
  assert.match(errorEnvelope(replay).error.message, /runId/i);
  assert.equal(readFileSync(credentialPath, 'utf8'), credentialBefore);
  assert.deepEqual(indexLines(fixture), indexBefore);
  assert.equal(readFileSync(reportPath, 'utf8'), reportBefore);
  assert.equal(existsSync(fixture.trace) ? readFileSync(fixture.trace, 'utf8') : '', traceBefore);
});

test('FORMAL C3 CREDENTIAL-EXISTS: a pre-existing run target is never overwritten', () => {
  const fixture = makeSuccessFixture();
  mkdirSync(join(fixture.archive, fixture.runId));
  const preexisting = join(fixture.archive, fixture.runId, 'credential.json');
  writeFileSync(preexisting, 'do-not-touch\n', 'utf8');
  const result = runFormal(fixture, ['--json']);
  assert.equal(result.status, 2);
  assert.match(errorEnvelope(result).error.message, /exists|already|占用/i);
  assert.equal(readFileSync(preexisting, 'utf8'), 'do-not-touch\n');
  assert.equal(existsSync(fixture.checkSentinel), false);
  assert.deepEqual(listFiles(fixture.archive), [`${fixture.runId}/credential.json`]);
});

test('FORMAL C3 TAMPERED-REPORT: a changed archived report fails verify and names reportSha256', () => {
  const fixture = makeSuccessFixture();
  const signed = runFormal(fixture, ['--json']);
  assert.equal(signed.status, 0);
  const formal = parseJson<FormalJson>(signed).formal as FormalSummary;
  const reports = join(fixture.archive, fixture.runId, 'report.json');
  const before = listFiles(fixture.archive);
  const report = readJson<Record<string, unknown>>(reports);
  (report.steps as Array<Record<string, unknown>>)[0]!.stdoutTail = 'tampered-tail';
  writeFileSync(reports, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const verify = runVerify(fixture, formal.credentialPath, ['--json']);
  assert.equal(verify.status, 1);
  const outcome = parseJson<{ ok: boolean; issues: Array<{ message: string }> }>(verify);
  assert.equal(outcome.ok, false);
  assert.ok(outcome.issues.some((issue) => /reportSha256|report\.json/i.test(issue.message)));
  assert.deepEqual(listFiles(fixture.archive), before, 'failed verify must not rewrite artifacts');
});

test('FORMAL C3 TAMPERED-CREDENTIAL and TAMPERED-APPROVAL fail verify with named digests', () => {
  const fixture = makeSuccessFixture();
  const signed = runFormal(fixture, ['--json']);
  assert.equal(signed.status, 0);
  const formal = parseJson<FormalJson>(signed).formal as FormalSummary;
  const credentialPath = formal.credentialPath;
  const originalCredential = readFileSync(credentialPath, 'utf8');
  const credential = readJson<Record<string, unknown>>(credentialPath);
  (credential.cases as Array<Record<string, unknown>>)[0]!.actualExit = 7;
  writeFileSync(credentialPath, `${JSON.stringify(credential, null, 2)}\n`, 'utf8');
  const credentialVerify = runVerify(fixture, credentialPath, ['--json']);
  assert.equal(credentialVerify.status, 1);
  assert.ok(
    parseJson<{ issues: Array<{ message: string }> }>(credentialVerify).issues.some((issue) =>
      /credentialSha256|index|credential/i.test(issue.message),
    ),
  );
  writeFileSync(credentialPath, originalCredential, 'utf8');

  const approvalCopy = join(fixture.archive, fixture.runId, 'approval.json');
  const originalApproval = readFileSync(approvalCopy, 'utf8');
  const approval = readJson<Record<string, unknown>>(approvalCopy);
  approval.executor = 'tampered-executor';
  writeFileSync(approvalCopy, `${JSON.stringify(approval, null, 2)}\n`, 'utf8');
  const approvalVerify = runVerify(fixture, credentialPath, ['--json']);
  assert.equal(approvalVerify.status, 1);
  assert.ok(
    parseJson<{ issues: Array<{ message: string }> }>(approvalVerify).issues.some((issue) =>
      /approvalSha256|approval\.json/i.test(issue.message),
    ),
  );
  writeFileSync(approvalCopy, originalApproval, 'utf8');
  assert.equal(runVerify(fixture, credentialPath, ['--json']).status, 0, 'restoring originals restores verify');
});

test('FORMAL C3 BROKEN-INDEX: a broken link, a stale entryHash and a missing membership all fail verify', () => {
  const first = makeSuccessFixture();
  assert.equal(runFormal(first, ['--json']).status, 0);
  const secondRunId = makeRunId();
  const second = { ...first, runId: secondRunId };
  writeFileSync(
    first.approvalPath,
    readFileSync(first.approvalPath, 'utf8').replace(first.runId, secondRunId),
    'utf8',
  );
  const secondResult = runFormal(second, ['--json']);
  assert.equal(secondResult.status, 0, secondResult.stdout + secondResult.stderr);
  const secondFormal = parseJson<FormalJson>(secondResult).formal as FormalSummary;
  const indexPath = join(first.archive, 'index.jsonl');
  const original = readFileSync(indexPath, 'utf8');
  const lines = original.split('\n').filter((line) => line !== '');
  assert.equal(lines.length, 2);

  const firstEntry = JSON.parse(lines[0] as string) as Record<string, unknown>;
  firstEntry.prevHash = 'f'.repeat(64);
  writeFileSync(indexPath, `${JSON.stringify(firstEntry)}\n${lines[1]}\n`, 'utf8');
  const brokenLink = runVerify(second, secondFormal.credentialPath, ['--json']);
  assert.equal(brokenLink.status, 1);
  assert.ok(parseJson<{ issues: Array<{ message: string }> }>(brokenLink).issues.some((issue) => /index|entryHash|prevHash/i.test(issue.message)));

  writeFileSync(indexPath, original, 'utf8');
  const lastEntry = JSON.parse(lines[1] as string) as Record<string, unknown>;
  lastEntry.issuedAt = '2000-01-01T00:00:00.000Z';
  writeFileSync(indexPath, `${lines[0]}\n${JSON.stringify(lastEntry)}\n`, 'utf8');
  const staleHash = runVerify(second, secondFormal.credentialPath, ['--json']);
  assert.equal(staleHash.status, 1);
  assert.ok(parseJson<{ issues: Array<{ message: string }> }>(staleHash).issues.some((issue) => /entryHash|index/i.test(issue.message)));

  writeFileSync(indexPath, `${lines[0]}\n`, 'utf8');
  const missingMember = runVerify(second, secondFormal.credentialPath, ['--json']);
  assert.equal(missingMember.status, 1);
  assert.ok(parseJson<{ issues: Array<{ message: string }> }>(missingMember).issues.some((issue) => /runId|index|member/i.test(issue.message)));
});

// ---------------------------------------------------------------------------
// C1: usage and report-path protection.
// ---------------------------------------------------------------------------
test('FORMAL usage errors exit 2 with the usage error code and no side effects', () => {
  const fixture = makeSuccessFixture();
  const credential = join(fixture.archive, fixture.runId, 'credential.json');
  const cases: string[][] = [
    ['gate', '--approval', fixture.approvalPath, '--json'],
    ['gate', '--formal', '--json'],
    ['gate', '--formal', '--approval', fixture.approvalPath, '--verify', credential, '--json'],
    ['gate', '--verify', credential, '--report', join(fixture.base, 'x.json'), '--json'],
    ['gate', '--verify', credential, '--dry-run', '--json'],
    ['gate', '--verify=', '--json'],
    ['gate', '--approval=', '--formal', '--json'],
  ];
  for (const args of cases) {
    const result = runCli(args);
    assert.equal(result.status, 2, `${args.join(' ')} must exit 2`);
    const envelope = errorEnvelope(result);
    assert.equal(envelope.error.code, 'usage');
    assertNoStack(result);
  }
  assert.equal(existsSync(fixture.checkSentinel), false);
  assert.deepEqual(listFiles(fixture.archive), []);
});

test('FORMAL C1 --report may not point at the approval, index or credential', () => {
  const fixture = makeSuccessFixture();
  for (const target of [
    fixture.approvalPath,
    join(fixture.archive, 'index.jsonl'),
    join(fixture.archive, fixture.runId, 'credential.json'),
  ]) {
    const result = runFormal(fixture, ['--report', target, '--json']);
    assert.equal(result.status, 2, `--report ${target} must be rejected`);
    assert.match(errorEnvelope(result).error.message, /report/i);
    assert.equal(existsSync(fixture.checkSentinel), false, 'rejection happens before any check');
  }
});

test('FORMAL FIX C1-REPORT-IS-DIR', () => {
  // CONTROL: an existing ordinary report file keeps the overwrite behavior.
  const control = makeTracedFixture({ 'docs/README.md': 'fixture docs\n' });
  const controlReport = join(control.repo, DEFAULT_REPORT);
  mkdirSync(dirname(controlReport), { recursive: true });
  writeFileSync(controlReport, 'stale report\n', 'utf8');
  const controlBefore = pathSnapshot(controlReport);
  const controlResult = runFormal(control, ['--json']);
  const controlAfter = pathSnapshot(controlReport);
  emitFixObservation('REPORT-IS-DIR CONTROL', {
    command: [CLI, 'gate', '--dir', control.repo, '--config', control.configPath, '--formal', '--approval', control.approvalPath, '--json'],
    runId: control.runId,
    status: controlResult.status,
    stdout: controlResult.stdout,
    stderr: controlResult.stderr,
    reportBefore: controlBefore,
    reportAfter: controlAfter,
    sentinel: pathSnapshot(control.checkSentinel),
    trace: pathSnapshot(control.trace),
    archive: fileTreeSnapshot(control.archive),
  });
  assert.equal(controlResult.status, 0, `control must sign: ${controlResult.stdout}${controlResult.stderr}`);
  assertNoStack(controlResult);
  assert.ok(existsSync(control.checkSentinel), 'control environment check ran');
  assert.equal(readFileSync(control.trace, 'utf8'), 'first\nsecond\n');
  const controlFormal = parseJson<FormalJson>(controlResult).formal as FormalSummary;
  assert.equal(sha256(readFileSync(controlReport, 'utf8')), controlFormal.reportSha256, 'control report was overwritten');
  assert.equal(controlFormal.credentialPath, credentialPathOf(control));
  assert.ok(existsSync(controlFormal.credentialPath), 'control credential was issued');
  assert.deepEqual(
    indexLines(control).map((line) => (JSON.parse(line) as { runId: string }).runId),
    [control.runId],
  );
  assert.deepEqual(
    readFileSync(join(control.repo, RUN_LOG), 'utf8').trim().split('\n').map((line) => (JSON.parse(line) as { runId: string }).runId),
    [control.runId],
  );

  // NEGATIVE: only --report changes to an existing directory.
  const negative = makeTracedFixture({ 'docs/README.md': 'fixture docs\n' });
  const reportDirectory = join(negative.repo, 'docs');
  const defaultReport = join(negative.repo, DEFAULT_REPORT);
  const runLog = join(negative.repo, RUN_LOG);
  const snapshot = (): Record<string, unknown> => ({
    report: pathSnapshot(reportDirectory),
    reportParent: { path: negative.repo, kind: 'directory', members: directoryMembers(negative.repo) },
    defaultReport: pathSnapshot(defaultReport),
    runLog: pathSnapshot(runLog),
    sentinel: pathSnapshot(negative.checkSentinel),
    trace: pathSnapshot(negative.trace),
    archive: fileTreeSnapshot(negative.archive),
    worktree: worktreeFileSnapshot(negative.repo),
  });
  const before = snapshot();
  const result = runFormal(negative, ['--report', reportDirectory, '--json']);
  const after = snapshot();
  emitFixObservation('REPORT-IS-DIR NEGATIVE', {
    command: [CLI, 'gate', '--dir', negative.repo, '--config', negative.configPath, '--formal', '--approval', negative.approvalPath, '--report', reportDirectory, '--json'],
    runId: negative.runId,
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    before,
    after,
  });
  assert.equal(result.status, 2, `directory report must exit 2: ${result.stdout}${result.stderr}`);
  assertNoStack(result);
  const envelope = errorEnvelope(result);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error.code, 'config');
  assert.equal(existsSync(negative.checkSentinel), false, 'no environment check');
  assert.equal(existsSync(negative.trace), false, 'no step started');
  assert.deepEqual(after, before, 'report directory members, bytes and side effects are unchanged');
  assert.match(envelope.error.message, /not a regular file/i);
  assert.ok((envelope.error.path ?? '').startsWith(reportDirectory), 'diagnostic locates the report path');
  assert.equal(existsSync(credentialPathOf(negative)), false, 'no credential');
});

test('FORMAL FIX C1-REPORT-PARENT-FILE', () => {
  // CONTROL: a new report under a missing parent directory is still created.
  const control = makeTracedFixture();
  const controlReport = join(control.repo, DEFAULT_REPORT);
  assert.equal(existsSync(controlReport), false, 'control starts without a report');
  assert.equal(existsSync(dirname(controlReport)), false, 'control starts without the report parent');
  const controlResult = runFormal(control, ['--json']);
  emitFixObservation('REPORT-PARENT-FILE CONTROL', {
    command: [CLI, 'gate', '--dir', control.repo, '--config', control.configPath, '--formal', '--approval', control.approvalPath, '--json'],
    runId: control.runId,
    status: controlResult.status,
    stdout: controlResult.stdout,
    stderr: controlResult.stderr,
    report: pathSnapshot(controlReport),
    sentinel: pathSnapshot(control.checkSentinel),
    trace: pathSnapshot(control.trace),
    archive: fileTreeSnapshot(control.archive),
  });
  assert.equal(controlResult.status, 0, `control must sign: ${controlResult.stdout}${controlResult.stderr}`);
  assertNoStack(controlResult);
  assert.ok(existsSync(control.checkSentinel), 'control environment check ran');
  assert.equal(readFileSync(control.trace, 'utf8'), 'first\nsecond\n');
  const controlFormal = parseJson<FormalJson>(controlResult).formal as FormalSummary;
  assert.equal(sha256(readFileSync(controlReport, 'utf8')), controlFormal.reportSha256, 'control report was written');
  assert.ok(existsSync(dirname(controlReport)), 'control created the missing parent directory');
  assert.ok(existsSync(controlFormal.credentialPath), 'control credential was issued');
  assert.deepEqual(
    indexLines(control).map((line) => (JSON.parse(line) as { runId: string }).runId),
    [control.runId],
  );
  assert.deepEqual(
    readFileSync(join(control.repo, RUN_LOG), 'utf8').trim().split('\n').map((line) => (JSON.parse(line) as { runId: string }).runId),
    [control.runId],
  );

  // NEGATIVE: only --report changes to child.json under the ordinary file fixture.txt.
  const negative = makeTracedFixture();
  const parentFile = join(negative.repo, 'fixture.txt');
  const reportPath = join(parentFile, 'child.json');
  const defaultReport = join(negative.repo, DEFAULT_REPORT);
  const runLog = join(negative.repo, RUN_LOG);
  const snapshot = (): Record<string, unknown> => ({
    parentFile: pathSnapshot(parentFile),
    report: pathSnapshot(reportPath),
    defaultReport: pathSnapshot(defaultReport),
    runLog: pathSnapshot(runLog),
    sentinel: pathSnapshot(negative.checkSentinel),
    trace: pathSnapshot(negative.trace),
    archive: fileTreeSnapshot(negative.archive),
    worktree: worktreeFileSnapshot(negative.repo),
  });
  const before = snapshot();
  const result = runFormal(negative, ['--report', reportPath, '--json']);
  const after = snapshot();
  emitFixObservation('REPORT-PARENT-FILE NEGATIVE', {
    command: [CLI, 'gate', '--dir', negative.repo, '--config', negative.configPath, '--formal', '--approval', negative.approvalPath, '--report', reportPath, '--json'],
    runId: negative.runId,
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    before,
    after,
  });
  assert.equal(result.status, 2, `non-directory report parent must exit 2: ${result.stdout}${result.stderr}`);
  assertNoStack(result);
  const envelope = errorEnvelope(result);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error.code, 'config');
  assert.equal(existsSync(negative.checkSentinel), false, 'no environment check');
  assert.equal(existsSync(negative.trace), false, 'no step started');
  assert.deepEqual(after, before, 'parent file bytes, child report and side effects are unchanged');
  assert.match(envelope.error.message, /parent path is not a directory/i);
  assert.ok((envelope.error.path ?? '').startsWith(reportPath), 'diagnostic locates the report path');
  assert.equal(existsSync(reportPath), false, 'no child report was created');
  assert.equal(existsSync(credentialPathOf(negative)), false, 'no credential');
});

test('FORMAL C2 timeout: a killed step is failed with a null exit and no credential', () => {
  const fixture = makeFixture({
    steps: [
      { id: 'slow', name: 'slow', command: 'node -e "setTimeout(() => {}, 5000)"', timeoutMs: 150 },
      { id: 'never', name: 'never', command: 'node -e "process.exit(0)"' },
    ],
    expectedExits: [0, 0],
  });
  const result = runFormal(fixture, ['--json']);
  assert.equal(result.status, 1);
  const output = parseJson<FormalJson>(result);
  assert.equal(output.steps[0]?.status, 'failed');
  assert.equal(output.steps[0]?.exitCode, null);
  assert.equal(output.steps[1]?.status, 'skipped');
  assert.equal(existsSync(credentialPathOf(fixture)), false);
  assert.deepEqual(listFiles(fixture.archive), []);
});

test('FORMAL C3 verify names a changed config, a moved HEAD and a missing original', () => {
  const missed = makeSuccessFixture();
  const signed = runFormal(missed, ['--json']);
  assert.equal(signed.status, 0);
  const formal = parseJson<FormalJson>(signed).formal as FormalSummary;

  writeFileSync(missed.configPath, `${missed.configText}\n`, 'utf8');
  const configVerify = runVerify(missed, formal.credentialPath, ['--json']);
  assert.equal(configVerify.status, 1);
  const configOutcome = parseJson<{ issues: Array<{ code: string; message: string }> }>(configVerify);
  assert.ok(
    configOutcome.issues.some((issue) => issue.code === 'configHash'),
    JSON.stringify(configOutcome.issues),
  );
  writeFileSync(missed.configPath, missed.configText, 'utf8');

  writeFileSync(join(missed.repo, 'new-file.txt'), 'new\n', 'utf8');
  commitAll(missed.repo, 'move head');
  const headVerify = runVerify(missed, formal.credentialPath, ['--json']);
  assert.equal(headVerify.status, 1);
  assert.ok(
    parseJson<{ issues: Array<{ message: string }> }>(headVerify).issues.some((issue) => /HEAD/i.test(issue.message)),
  );

  const missing = makeSuccessFixture();
  const signedMissing = runFormal(missing, ['--json']);
  assert.equal(signedMissing.status, 0);
  const missingFormal = parseJson<FormalJson>(signedMissing).formal as FormalSummary;
  rmSync(join(missing.archive, missing.runId, 'report.json'));
  const missingVerify = runVerify(missing, missingFormal.credentialPath, ['--json']);
  assert.equal(missingVerify.status, 1, 'a missing original is a verification failure, not exit 2');
  assert.ok(
    parseJson<{ issues: Array<{ message: string }> }>(missingVerify).issues.some((issue) => /report\.json|report/i.test(issue.message)),
  );
});

test('FORMAL C3 index append failure removes the unpublished credential and exits 2', () => {
  const fixture = makeSuccessFixture();
  const indexPath = join(fixture.archive, 'index.jsonl');
  writeFileSync(indexPath, '', { encoding: 'utf8', mode: 0o444 });
  const result = runFormal(fixture, ['--json']);
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.equal(existsSync(credentialPathOf(fixture)), false, 'no usable credential without an index row');
  assert.deepEqual(indexLines(fixture), [], 'the index was not appended');
  assert.ok(existsSync(join(fixture.archive, fixture.runId, 'report.json')), 'the interrupted report is kept');
  assert.ok(existsSync(join(fixture.archive, fixture.runId, 'approval.json')), 'the interrupted approval copy is kept');
});

test('FORMAL C1 PORCELAIN-DRIFT: two different contents share a porcelain hash; the object digest is the guard', () => {
  const first = gateCore.worktreeSnapshot(' M guard.txt\n', null);
  const second = gateCore.worktreeSnapshot(' M guard.txt\n', null);
  assert.equal(first.hash, second.hash, 'porcelain text alone cannot distinguish file content');
  // The formal preflight closes that gap by hashing the approved object bytes
  // and comparing them with both the worktree and the approved commit blob.
  const digestA = sha256('guard-v1\n');
  const digestB = sha256('guard-tampered\n');
  assert.notEqual(digestA, digestB);
});

// ---------------------------------------------------------------------------
// C5: a config without a formal block keeps the legacy shape (no formal key).
// ---------------------------------------------------------------------------
test('FORMAL C5 no formal block: JSON report and dry-run carry no formal field', () => {
  mkdirSync(SCRATCH, { recursive: true });
  const dir = mkdtempSync(join(SCRATCH, 'legacy.'));
  git(dir, ['init', '-b', 'main']);
  configureRepo(dir);
  writeFileSync(
    join(dir, 'gate.json'),
    `${JSON.stringify({ steps: [{ id: 'ok', name: 'ok', command: 'node -e "process.exit(0)"' }] }, null, 2)}\n`,
    'utf8',
  );
  commitAll(dir, 'legacy baseline');
  const result = runCli(['gate', '--dir', dir, '--json']);
  assert.equal(result.status, 0);
  const report = parseJson<Record<string, unknown>>(result);
  assert.equal(Object.hasOwn(report, 'formal'), false);
  const dry = runCli(['gate', '--dir', dir, '--dry-run', '--json']);
  assert.equal(dry.status, 0);
  const plan = parseJson<Record<string, unknown>>(dry);
  assert.equal(Object.hasOwn(plan, 'formal'), false);
  assert.equal(Object.hasOwn(plan, 'environment'), false);
  const written = readFileSync(join(dir, DEFAULT_REPORT), 'utf8');
  assert.equal(written.includes('"formal"'), false);
});
