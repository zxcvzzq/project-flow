import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = join(ROOT, 'tests', 'fixtures', 'gate-environment');
const DEFAULT_REPORT = join('docs', 'engineering', 'evidence', 'gate-latest.json');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface ReportStep {
  id: string;
  name: string;
  command: string;
  status: 'passed' | 'failed' | 'skipped';
  exitCode: number | null;
  durationMs: number;
  stdoutTail: string;
  stderrTail: string;
}

interface EnvironmentCheckResult {
  id: string;
  phase: string;
  status: 'passed' | 'failed';
  exitCode: number | null;
  durationMs: number;
  stdoutTail: string;
  stderrTail: string;
}

interface EnvironmentReport {
  id: string;
  status: 'passed' | 'failed';
  recheckBeforeEachStep: boolean;
  checks: EnvironmentCheckResult[];
}

interface Report {
  head?: string | null;
  worktreeHash?: string | null;
  worktreeDirty?: boolean;
  configHash?: string;
  ranAt?: string;
  ok: boolean;
  steps: ReportStep[];
  environment?: EnvironmentReport;
}

function tempDir(prefix = 'flow-gate-env-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function writeConfig(dir: string, config: unknown): void {
  writeFileSync(join(dir, 'gate.json'), JSON.stringify(config), 'utf8');
}

function gate(dir: string, env?: NodeJS.ProcessEnv): RunResult {
  const result = spawnSync(process.execPath, [CLI, 'gate', '--dir', dir, '--json'], {
    encoding: 'utf8',
    cwd: ROOT,
    ...(env !== undefined ? { env } : {}),
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function reportOf(dir: string): Report {
  return JSON.parse(readFileSync(join(dir, DEFAULT_REPORT), 'utf8')) as Report;
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr must not contain a stack trace');
}

function markerCommand(marker: string, stdout = 'ok'): string {
  return `node -e "require('node:fs').appendFileSync('${marker}', 'ran'); process.stdout.write('${stdout}')"`;
}

function sentinelStep(id: string): Record<string, unknown> {
  return {
    id,
    name: `${id} step`,
    command: `node -e "require('node:fs').writeFileSync('step-${id}.sentinel', 'ran')"`,
  };
}

function validEnvironment(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'pf-gate-env-fixture',
    inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
    vars: {},
    recheckBeforeEachStep: true,
    checks: [
      {
        id: 'probe',
        command: markerCommand('check.sentinel', 'ok'),
        expectContains: ['ok'],
        timeoutMs: 5000,
      },
    ],
    ...overrides,
  };
}

function identityCheckCommand(): string {
  return `node ${JSON.stringify(join(FIXTURES, 'identity-check.mjs'))}`;
}

const APPROVED_IDENTITY: Record<string, unknown> = {
  project: 'kie-e2e-td01',
  port: 8811,
  volume: 'kie_pgdata',
  database: 'kie_test',
  user: 'kie',
  dbPort: 8811,
};

function writeObservedTarget(dir: string, overrides: Record<string, unknown> = {}): void {
  writeFileSync(
    join(dir, '.observed-target.json'),
    JSON.stringify({ ...APPROVED_IDENTITY, ...overrides }),
    'utf8',
  );
}

function identityEnvironment(): Record<string, unknown> {
  return validEnvironment({
    checks: [
      {
        id: 'target-identity',
        command: identityCheckCommand(),
        expectContains: [
          'project="kie-e2e-td01"',
          'port="8811"',
          'volume="kie_pgdata"',
          'db="kie_test|kie|8811"',
        ],
        timeoutMs: 10000,
      },
    ],
  });
}

// C2: every malformed environment block is a config error (exit 2) and runs
// neither a configured check nor any step.
test('C2 strict environment validation: malformed blocks exit 2 before any check or step', () => {
  const step = sentinelStep('guarded');
  const cases: Array<{ label: string; environment: unknown }> = [
    { label: 'environment is a string', environment: 'not-an-object' },
    { label: 'environment is null', environment: null },
    { label: 'environment is an array', environment: [] },
    { label: 'environment is empty', environment: {} },
    { label: 'missing id', environment: { checks: validEnvironment().checks } },
    { label: 'empty id', environment: validEnvironment({ id: '   ' }) },
    { label: 'id with invalid characters', environment: validEnvironment({ id: 'bad id' }) },
    { label: 'id is not a string', environment: validEnvironment({ id: 42 }) },
    { label: 'unknown top-level field', environment: validEnvironment({ surprise: true }) },
    { label: 'checks is not an array', environment: validEnvironment({ checks: {} }) },
    { label: 'empty checks', environment: validEnvironment({ checks: [] }) },
    { label: 'check is not an object', environment: validEnvironment({ checks: ['probe'] }) },
    {
      label: 'unknown check field',
      environment: validEnvironment({
        checks: [{ ...(validEnvironment().checks as unknown[])[0] as object, surprise: true }],
      }),
    },
    {
      label: 'duplicate check ids',
      environment: validEnvironment({
        checks: [
          { id: 'probe', command: markerCommand('check.sentinel'), expectContains: ['ok'] },
          { id: 'probe', command: markerCommand('check.sentinel'), expectContains: ['ok'] },
        ],
      }),
    },
    {
      label: 'empty check id',
      environment: validEnvironment({
        checks: [{ id: '', command: markerCommand('check.sentinel'), expectContains: ['ok'] }],
      }),
    },
    {
      label: 'empty check command',
      environment: validEnvironment({ checks: [{ id: 'probe', command: '   ' }] }),
    },
    {
      label: 'expectContains is not an array',
      environment: validEnvironment({
        checks: [{ id: 'probe', command: markerCommand('check.sentinel'), expectContains: 'ok' }],
      }),
    },
    {
      label: 'expectContains item is not a string',
      environment: validEnvironment({
        checks: [{ id: 'probe', command: markerCommand('check.sentinel'), expectContains: ['ok', 7] }],
      }),
    },
    {
      label: 'expectNotContains empty string item',
      environment: validEnvironment({
        checks: [
          { id: 'probe', command: markerCommand('check.sentinel'), expectNotContains: [''] },
        ],
      }),
    },
    { label: 'vars is an array', environment: validEnvironment({ vars: [] }) },
    { label: 'non-string var value', environment: validEnvironment({ vars: { PF_X: 1 } }) },
    { label: 'null var value', environment: validEnvironment({ vars: { PF_X: null } }) },
    { label: 'timeout is zero', environment: validEnvironment({ checks: [{ id: 'probe', command: markerCommand('check.sentinel'), timeoutMs: 0 }] }) },
    { label: 'timeout is negative', environment: validEnvironment({ checks: [{ id: 'probe', command: markerCommand('check.sentinel'), timeoutMs: -5 }] }) },
    { label: 'timeout is fractional', environment: validEnvironment({ checks: [{ id: 'probe', command: markerCommand('check.sentinel'), timeoutMs: 1.5 }] }) },
    { label: 'timeout is a string', environment: validEnvironment({ checks: [{ id: 'probe', command: markerCommand('check.sentinel'), timeoutMs: '100' }] }) },
    { label: 'recheckBeforeEachStep is not boolean', environment: validEnvironment({ recheckBeforeEachStep: 'yes' }) },
    { label: 'inheritEnv is not an array', environment: validEnvironment({ inheritEnv: 'PATH' }) },
    { label: 'inheritEnv has an empty name', environment: validEnvironment({ inheritEnv: ['PATH', ''] }) },
    { label: 'inheritEnv has an invalid name', environment: validEnvironment({ inheritEnv: ['PATH', 'BAD-NAME'] }) },
    { label: 'no PATH source', environment: validEnvironment({ inheritEnv: ['HOME'], vars: {} }) },
  ];

  for (const testCase of cases) {
    const dir = tempDir();
    writeConfig(dir, { steps: [step], environment: testCase.environment });
    const result = gate(dir);
    assert.equal(result.status, 2, `${testCase.label}: must exit 2`);
    assert.equal(result.stderr, '', `${testCase.label}: JSON mode keeps stderr empty`);
    assertNoStack(result);
    const envelope = JSON.parse(result.stdout) as {
      ok: boolean;
      error: { code: string; message: string };
    };
    assert.equal(envelope.ok, false, `${testCase.label}: error envelope`);
    assert.equal(envelope.error.code, 'config', `${testCase.label}: config error code`);
    assert.notEqual(envelope.error.message, '', `${testCase.label}: message is present`);
    assert.equal(
      existsSync(join(dir, 'check.sentinel')),
      false,
      `${testCase.label}: no check command may run`,
    );
    assert.equal(
      existsSync(join(dir, 'step-guarded.sentinel')),
      false,
      `${testCase.label}: no step may run`,
    );
    assert.equal(
      existsSync(join(dir, DEFAULT_REPORT)),
      false,
      `${testCase.label}: a config error writes no report`,
    );
  }
});

// C3: with a valid environment block, all checks run before the first step in
// the sanitized environment; a passing run records id/status/check results and
// executes the steps in order. Expected-text matching is enforced.
test('C3 checks run before steps in the sanitized env and the report records every check', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '1'); process.stdout.write('step-one')"`,
      },
      {
        id: 'second',
        name: 'second step',
        command: `node -e "require('node:fs').appendFileSync('trace.txt', '2'); process.stdout.write('step-two')"`,
      },
    ],
    environment: validEnvironment({
      id: 'approved-env',
      vars: { PF_APPROVED: 'yes' },
      checks: [
        {
          id: 'check-a',
          command: `node -e "process.stdout.write('alpha ' + (process.env.PF_APPROVED ?? 'missing')); process.stderr.write('noise')"`,
          expectContains: ['alpha yes'],
          timeoutMs: 5000,
        },
        {
          id: 'check-b',
          command: `node -e "process.stdout.write('beta')"`,
          expectContains: ['beta'],
          timeoutMs: 5000,
        },
      ],
    }),
  });

  const result = gate(dir);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(readFileSync(join(dir, 'trace.txt'), 'utf8'), '12', 'steps must run in order');

  const report = reportOf(dir);
  assert.equal(report.ok, true);
  assert.deepEqual(
    report.steps.map((step) => step.id),
    ['first', 'second'],
  );
  assert.deepEqual(
    report.steps.map((step) => step.status),
    ['passed', 'passed'],
  );

  const environment = report.environment;
  assert.ok(environment !== undefined, 'a passing environment run records the environment block');
  assert.equal(environment.id, 'approved-env');
  assert.equal(environment.status, 'passed');
  assert.equal(environment.recheckBeforeEachStep, true);
  assert.deepEqual(
    environment.checks.map((check) => check.id),
    ['check-a', 'check-b', 'check-a', 'check-b'],
  );
  assert.deepEqual(
    environment.checks.map((check) => check.phase),
    ['pre', 'pre', 'before:second', 'before:second'],
  );
  assert.deepEqual(
    environment.checks.map((check) => check.status),
    ['passed', 'passed', 'passed', 'passed'],
  );
  for (const check of environment.checks) {
    assert.equal(check.exitCode, 0);
    assert.ok(check.durationMs >= 0);
  }
  assert.equal(environment.checks[0]?.stdoutTail, 'alpha yes');
  assert.equal(environment.checks[0]?.stderrTail, 'noise');
  assert.equal(environment.checks[1]?.stdoutTail, 'beta');
});

test('C3 expected-text mismatch and forbidden text fail the pre-check with exit 1 and no step', () => {
  const cases: Array<{ label: string; check: Record<string, unknown> }> = [
    {
      label: 'missing expected text',
      check: {
        id: 'missing-text',
        command: `node -e "process.stdout.write('observed')"`,
        expectContains: ['approved'],
      },
    },
    {
      label: 'forbidden text present',
      check: {
        id: 'forbidden-text',
        command: `node -e "process.stdout.write('observed forbidden-marker')"`,
        expectContains: ['observed'],
        expectNotContains: ['forbidden-marker'],
      },
    },
  ];

  for (const testCase of cases) {
    const dir = tempDir();
    writeConfig(dir, {
      steps: [sentinelStep('never')],
      environment: validEnvironment({ checks: [testCase.check] }),
    });
    const result = gate(dir);
    assert.equal(result.status, 1, `${testCase.label}: environment failure is exit 1, not 2`);
    assert.equal(result.stderr, '', `${testCase.label}: no usage error`);
    assertNoStack(result);
    assert.equal(existsSync(join(dir, 'step-never.sentinel')), false);

    const report = reportOf(dir);
    assert.equal(report.ok, false);
    assert.equal(report.environment?.status, 'failed');
    assert.equal(report.environment?.checks.length, 1, `${testCase.label}: stop at the first failing check`);
    assert.equal(report.environment?.checks[0]?.status, 'failed');
    assert.deepEqual(
      report.steps.map((step) => step.status),
      ['skipped'],
    );
  }
});

// C4: a wrong project, port, volume or database identity fails the pre-check;
// the gate exits 1, every step is skipped, no sentinel is written, and the
// observed target is not modified.
test('C4 wrong project/port/volume/database identity: exit 1, skipped steps, no sentinel, target untouched', () => {
  const cases: Array<{ label: string; observed: Record<string, unknown> }> = [
    { label: 'wrong project', observed: { project: 'kie-e2e-td02' } },
    { label: 'wrong port', observed: { port: 8812 } },
    { label: 'wrong volume', observed: { volume: 'kie_pgdata_other' } },
    { label: 'wrong database name', observed: { database: 'kie_test_other' } },
    { label: 'same database name on another port', observed: { dbPort: 8812 } },
  ];

  for (const testCase of cases) {
    const dir = tempDir();
    writeObservedTarget(dir, testCase.observed);
    const observedBefore = readFileSync(join(dir, '.observed-target.json'), 'utf8');
    writeConfig(dir, {
      steps: [sentinelStep('one'), sentinelStep('two'), sentinelStep('three')],
      environment: identityEnvironment(),
    });

    const result = gate(dir);
    assert.equal(result.status, 1, `${testCase.label}: observed identity must fail the gate`);
    assert.equal(result.stderr, '');
    assertNoStack(result);

    for (const id of ['one', 'two', 'three']) {
      assert.equal(
        existsSync(join(dir, `step-${id}.sentinel`)),
        false,
        `${testCase.label}: step ${id} must not run`,
      );
    }
    assert.equal(
      readFileSync(join(dir, '.observed-target.json'), 'utf8'),
      observedBefore,
      `${testCase.label}: the check must only observe, never repair the target`,
    );

    const report = reportOf(dir);
    assert.equal(report.ok, false);
    assert.equal(report.environment?.status, 'failed');
    assert.equal(report.environment?.checks.length, 1);
    assert.equal(report.environment?.checks[0]?.id, 'target-identity');
    assert.equal(report.environment?.checks[0]?.phase, 'pre');
    assert.equal(report.environment?.checks[0]?.status, 'failed');
    assert.deepEqual(
      report.steps.map((step) => step.status),
      ['skipped', 'skipped', 'skipped'],
    );
    for (const step of report.steps) {
      assert.equal(step.exitCode, null);
      assert.equal(step.durationMs, 0);
    }
  }
});

// C5: recheckBeforeEachStep re-runs the checks before every later step; a
// target swap after the first step stops the second step and keeps the first.
test('C5 recheck before each later step: drift after step one stops step two', () => {
  const dir = tempDir();
  writeObservedTarget(dir);
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').writeFileSync('step-first.sentinel', 'ran'); require('node:fs').writeFileSync('.observed-target.json', JSON.stringify({ project: 'kie-e2e-td01', port: 8899, volume: 'kie_pgdata', database: 'kie_test', user: 'kie', dbPort: 8899 }))"`,
      },
      sentinelStep('second'),
      sentinelStep('third'),
    ],
    environment: identityEnvironment(),
  });

  const result = gate(dir);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  assert.ok(existsSync(join(dir, 'step-first.sentinel')), 'the first step completed before drift');
  assert.equal(existsSync(join(dir, 'step-second.sentinel')), false);
  assert.equal(existsSync(join(dir, 'step-third.sentinel')), false);

  const report = reportOf(dir);
  assert.equal(report.ok, false);
  assert.equal(report.environment?.status, 'failed');
  assert.deepEqual(
    report.environment?.checks.map((check) => check.phase),
    ['pre', 'before:second'],
  );
  assert.deepEqual(
    report.environment?.checks.map((check) => check.status),
    ['passed', 'failed'],
  );
  assert.deepEqual(
    report.steps.map((step) => step.id),
    ['first', 'second', 'third'],
  );
  assert.deepEqual(
    report.steps.map((step) => step.status),
    ['passed', 'skipped', 'skipped'],
  );
});

test('C5 recheckBeforeEachStep false runs the checks only once before the first step', () => {
  const dir = tempDir();
  writeObservedTarget(dir);
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').writeFileSync('step-first.sentinel', 'ran'); require('node:fs').writeFileSync('.observed-target.json', JSON.stringify({ project: 'kie-e2e-td01', port: 8899, volume: 'kie_pgdata', database: 'kie_test', user: 'kie', dbPort: 8899 }))"`,
      },
      sentinelStep('second'),
    ],
    environment: validEnvironment({ recheckBeforeEachStep: false, checks: identityEnvironment().checks as unknown[] }),
  });

  const result = gate(dir);
  assert.equal(result.status, 0);
  assert.ok(existsSync(join(dir, 'step-first.sentinel')));
  assert.ok(existsSync(join(dir, 'step-second.sentinel')));
  const report = reportOf(dir);
  assert.equal(report.environment?.recheckBeforeEachStep, false);
  assert.deepEqual(
    report.environment?.checks.map((check) => check.phase),
    ['pre'],
  );
  assert.deepEqual(
    report.steps.map((step) => step.status),
    ['passed', 'passed'],
  );
});

// C6: the project .env and host variables outside inheritEnv never reach the
// checks or the steps; values from vars do.
test('C6 project .env and unlisted host variables are excluded; vars values reach checks and steps', () => {
  const dir = tempDir();
  writeFileSync(
    join(dir, '.env'),
    'DATABASE_URL=postgres://from-dotenv\nPF_HOST_SECRET=dotenv-leak\n',
    'utf8',
  );
  writeConfig(dir, {
    steps: [
      {
        id: 'print-env',
        name: 'print approved env',
        command: `node -e "process.stdout.write('DATABASE_URL=' + (process.env.DATABASE_URL ?? '') + '|HOST=' + (process.env.PF_HOST_SECRET ?? 'unset') + '|INHERITED=' + (process.env.PF_INHERITED_OK ?? 'unset'))"`,
      },
    ],
    environment: validEnvironment({
      inheritEnv: ['PATH', 'HOME', 'TMPDIR', 'PF_INHERITED_OK'],
      vars: { DATABASE_URL: 'postgres://approved' },
      checks: [
        {
          id: 'env-allowlist',
          command: `node -e "process.stdout.write('DATABASE_URL=' + (process.env.DATABASE_URL ?? '') + '|HOST=' + (process.env.PF_HOST_SECRET ?? 'unset') + '|INHERITED=' + (process.env.PF_INHERITED_OK ?? 'unset'))"`,
          expectContains: [
            'DATABASE_URL=postgres://approved',
            'HOST=unset',
            'INHERITED=yes',
          ],
          expectNotContains: ['from-dotenv', 'host-leak'],
        },
      ],
    }),
  });

  const result = gate(dir, {
    ...process.env,
    DATABASE_URL: 'postgres://host-bad',
    PF_HOST_SECRET: 'host-leak',
    PF_INHERITED_OK: 'yes',
  });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assertNoStack(result);

  const report = reportOf(dir);
  const step = report.steps[0];
  assert.equal(step?.status, 'passed');
  assert.equal(step?.stdoutTail, 'DATABASE_URL=postgres://approved|HOST=unset|INHERITED=yes');
  assert.doesNotMatch(step?.stdoutTail ?? '', /host-bad|from-dotenv|host-leak/);
  assert.deepEqual(
    report.environment?.checks.map((check) => check.status),
    ['passed'],
  );
});

test('C6 without an approved DATABASE_URL the step sees no value (project .env is not read)', () => {
  const dir = tempDir();
  writeFileSync(join(dir, '.env'), 'DATABASE_URL=postgres://from-dotenv\n', 'utf8');
  writeConfig(dir, {
    steps: [
      {
        id: 'print-db',
        name: 'print database url',
        command: `node -e "process.stdout.write('DATABASE_URL=' + (process.env.DATABASE_URL ?? ''))"`,
      },
    ],
    environment: validEnvironment({
      inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
      vars: {},
      checks: [
        {
          id: 'no-db',
          command: `node -e "process.stdout.write('DATABASE_URL=' + (process.env.DATABASE_URL ?? ''))"`,
          expectContains: ['DATABASE_URL='],
          expectNotContains: ['postgres'],
        },
      ],
    }),
  });

  const result = gate(dir, { ...process.env, DATABASE_URL: 'postgres://host-bad' });
  assert.equal(result.status, 0);
  assert.equal(reportOf(dir).steps[0]?.stdoutTail, 'DATABASE_URL=');
});

test('environment PATH can be supplied by vars when inheritEnv omits it', () => {
  const dir = tempDir();
  const hostPath = process.env.PATH ?? '';
  assert.notEqual(hostPath, '', 'the test host must provide PATH');
  writeConfig(dir, {
    steps: [sentinelStep('runs')],
    environment: validEnvironment({
      inheritEnv: ['HOME', 'TMPDIR'],
      vars: { PATH: hostPath },
      checks: [{ id: 'probe', command: `node -e "process.stdout.write('ok')"`, expectContains: ['ok'] }],
    }),
  });

  const result = gate(dir);
  assert.equal(result.status, 0);
  assert.ok(existsSync(join(dir, 'step-runs.sentinel')));
  assert.equal(reportOf(dir).environment?.status, 'passed');
});

test('--dry-run previews the environment block and runs no check or step', () => {
  const dir = tempDir();
  writeConfig(dir, {
    steps: [sentinelStep('never')],
    environment: validEnvironment({
      id: 'preview-env',
      checks: [{ id: 'probe', command: markerCommand('check.sentinel'), expectContains: ['ok'], timeoutMs: 4321 }],
    }),
  });

  const result = spawnSync(
    process.execPath,
    [CLI, 'gate', '--dir', dir, '--dry-run', '--json'],
    { encoding: 'utf8', cwd: ROOT },
  );
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  const plan = JSON.parse(result.stdout) as {
    dryRun: true;
    steps: unknown[];
    environment?: { id: string; recheckBeforeEachStep: boolean; checks: unknown[] };
  };
  assert.equal(plan.dryRun, true);
  assert.deepEqual(plan.environment, {
    id: 'preview-env',
    recheckBeforeEachStep: true,
    checks: [
      {
        id: 'probe',
        command: markerCommand('check.sentinel'),
        timeoutMs: 4321,
      },
    ],
  });
  assert.equal(existsSync(join(dir, 'check.sentinel')), false, 'dry-run must not run checks');
  assert.equal(existsSync(join(dir, 'step-never.sentinel')), false, 'dry-run must not run steps');
  assert.equal(existsSync(join(dir, DEFAULT_REPORT)), false, 'dry-run must not write a report');
});
