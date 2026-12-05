// Independent PF-GATE-01A audit harness.
//
// It does not import the environment module under audit: every behavioural probe
// spawns the real CLI with a generated fixture project in a throw-away temp dir.
// The only module import is parseGateConfig, used by C1 to observe the parsed
// shape directly. Nothing is written inside the repository.
//
// Usage:
//   node harness.mjs --cli=src/cli.ts --label=current
//   node harness.mjs --cli=/tmp/pf-audit/base/src/cli.ts --label=base-cb41783
//
// Exit 0 only when every check passes; exit 1 otherwise.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const options = new Map();
for (const raw of process.argv.slice(2)) {
  const split = raw.indexOf('=');
  if (split > 0) options.set(raw.slice(0, split), raw.slice(split + 1));
}
const CLI = resolve(options.get('--cli') ?? 'src/cli.ts');
const LABEL = options.get('--label') ?? 'current';
const FIXTURE = resolve(
  options.get('--fixture') ?? 'tests/fixtures/gate-environment/identity-check.mjs',
);
const REPORT_REL = join('docs', 'engineering', 'evidence', 'gate-latest.json');
const RUN_LOG_REL = join('docs', 'engineering', 'evidence', 'runs.jsonl');

const checks = [];
function record(id, ok, detail) {
  checks.push({ id, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${detail}`);
}
function expect(id, actual, expected, note = '') {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  record(id, ok, ok ? `= ${JSON.stringify(actual)} ${note}` : `got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)} ${note}`);
}
function truthy(id, value, detail) {
  record(id, Boolean(value), detail);
}

function tempDir(prefix) {
  return mkdtempSync(join(tmpdir(), `${prefix}-`));
}
function writeConfig(dir, config) {
  writeFileSync(join(dir, 'gate.json'), JSON.stringify(config), 'utf8');
}
function reportOf(dir) {
  return JSON.parse(readFileSync(join(dir, REPORT_REL), 'utf8'));
}
function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}
function runGate(dir, env) {
  const result = spawnSync(process.execPath, [CLI, 'gate', '--dir', dir, '--json'], {
    encoding: 'utf8',
    cwd: process.cwd(),
    ...(env !== undefined ? { env } : {}),
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
function parseEnvelope(result) {
  try {
    return JSON.parse(result.stdout);
  } catch {
    return null;
  }
}
function hasStack(text) {
  return /^\s+at\s+/m.test(text);
}

function markerCommand(marker, stdout = 'ok') {
  return `node -e "require('node:fs').appendFileSync('${marker}', 'ran'); process.stdout.write('${stdout}')"`;
}
function sentinelStep(id) {
  return {
    id,
    name: `${id} step`,
    command: `node -e "require('node:fs').writeFileSync('step-${id}.sentinel', 'ran')"`,
  };
}
function validEnvironment(overrides = {}) {
  return {
    id: 'audit-env',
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
function sideEffects(dir) {
  return {
    checkSentinel: existsSync(join(dir, 'check.sentinel')),
    stepGuard: existsSync(join(dir, 'step-guarded.sentinel')),
    report: existsSync(join(dir, REPORT_REL)),
    runLog: existsSync(join(dir, RUN_LOG_REL)),
  };
}

const APPROVED = {
  project: 'kie-e2e-td01',
  port: 8811,
  volume: 'kie_pgdata',
  database: 'kie_test',
  user: 'kie',
  dbPort: 8811,
};
function writeObserved(dir, overrides = {}) {
  writeFileSync(join(dir, '.observed-target.json'), JSON.stringify({ ...APPROVED, ...overrides }), 'utf8');
}
function identityEnvironment(overrides = {}) {
  return validEnvironment({
    checks: [
      {
        id: 'target-identity',
        command: `node ${JSON.stringify(FIXTURE)}`,
        expectContains: [
          'project="kie-e2e-td01"',
          'port="8811"',
          'volume="kie_pgdata"',
          'db="kie_test|kie|8811"',
        ],
        timeoutMs: 10000,
      },
    ],
    ...overrides,
  });
}

// ---------------------------------------------------------------- C1 legacy
{
  const dir = tempDir('aud-c1');
  writeConfig(dir, {
    steps: [
      {
        id: 'host-env',
        name: 'read host env',
        command: `node -e "process.stdout.write('MARK=' + (process.env.PF_AUD_MARK ?? 'unset'))"`,
      },
    ],
  });
  const result = runGate(dir, { ...process.env, PF_AUD_MARK: 'kept' });
  expect('C1.status', result.status, 0);
  const envelope = parseEnvelope(result);
  truthy('C1.parsed', envelope !== null, 'gate --json output parses');
  expect('C1.noEnvironmentKey', envelope !== null && Object.hasOwn(envelope, 'environment'), false);
  expect('C1.stepSeesHostEnv', envelope?.steps?.[0]?.stdoutTail, 'MARK=kept');
  truthy('C1.reportExists', existsSync(join(dir, REPORT_REL)), 'report written');
  truthy(
    'C1.reportHasNoEnvironmentText',
    !readFileSync(join(dir, REPORT_REL), 'utf8').includes('"environment"'),
    'written report contains no environment key text',
  );
  expect('C1.stderr', result.stderr, '');

  // Direct parse shape: a config without environment yields exactly {steps}.
  const modulePath = pathToFileURL(join(dirname(CLI), 'core', 'gate.ts')).href;
  const probe = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import {parseGateConfig} from ${JSON.stringify(modulePath)};
       const c = parseGateConfig(JSON.stringify({steps:[{id:'a',name:'a',command:'true'}]}));
       process.stdout.write(JSON.stringify({keys:Object.keys(c), hasEnv:Object.hasOwn(c,'environment')}));`,
    ],
    { encoding: 'utf8' },
  );
  const shape = JSON.parse(probe.stdout);
  expect('C1.parseKeys', shape.keys, ['steps']);
  expect('C1.parseHasEnvironment', shape.hasEnv, false);
}

// ------------------------------------------------- C2 strict config rejection
{
  const cases = [
    {
      id: 'C2.unknownField',
      environment: validEnvironment({ surprise: true }),
    },
    {
      id: 'C2.duplicateCheckId',
      environment: validEnvironment({
        checks: [
          { id: 'probe', command: markerCommand('check.sentinel', 'ok'), expectContains: ['ok'] },
          { id: 'probe', command: markerCommand('check.sentinel', 'ok'), expectContains: ['ok'] },
        ],
      }),
    },
    { id: 'C2.emptyChecks', environment: validEnvironment({ checks: [] }) },
    {
      id: 'C2.invalidTimeout',
      environment: validEnvironment({
        checks: [{ id: 'probe', command: markerCommand('check.sentinel', 'ok'), timeoutMs: 0 }],
      }),
    },
    {
      id: 'C2.missingPathSource',
      environment: validEnvironment({ inheritEnv: ['HOME', 'TMPDIR'], vars: {} }),
    },
    {
      id: 'C2.fractionalTimeout',
      environment: validEnvironment({
        checks: [{ id: 'probe', command: markerCommand('check.sentinel', 'ok'), timeoutMs: 1.5 }],
      }),
    },
  ];
  for (const testCase of cases) {
    const dir = tempDir('aud-c2');
    writeConfig(dir, { steps: [sentinelStep('guarded')], environment: testCase.environment });
    const result = runGate(dir);
    const envelope = parseEnvelope(result);
    expect(`${testCase.id}.exit`, result.status, 2);
    expect(`${testCase.id}.errorCode`, envelope?.error?.code, 'config');
    expect(`${testCase.id}.stderr`, result.stderr, '');
    truthy(`${testCase.id}.noStack`, !hasStack(result.stderr), 'no stack trace on stderr');
    const side = sideEffects(dir);
    expect(`${testCase.id}.sideEffects`, side, {
      checkSentinel: false,
      stepGuard: false,
      report: false,
      runLog: false,
    });
  }

  // Config names PATH, but the host process has no PATH: buildGateEnvironment
  // must reject it (exit 2) before any check or step, not run with an empty env.
  const noPathDir = tempDir('aud-c2-nopath');
  writeConfig(noPathDir, {
    steps: [sentinelStep('guarded')],
    environment: validEnvironment({ inheritEnv: ['PATH'], vars: {} }),
  });
  const noPath = runGate(noPathDir, { HOME: process.env.HOME ?? '/tmp' });
  expect('C2.runtimeMissingPath.exit', noPath.status, 2);
  expect('C2.runtimeMissingPath.errorCode', parseEnvelope(noPath)?.error?.code, 'config');
  const noPathSide = sideEffects(noPathDir);
  expect('C2.runtimeMissingPath.sideEffects', noPathSide, {
    checkSentinel: false,
    stepGuard: false,
    report: false,
    runLog: false,
  });
}

// ------------------------------------------------------ C3 order/report/text
{
  const dir = tempDir('aud-c3-pass');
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
      id: 'aud-approved',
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
  const result = runGate(dir);
  expect('C3.pass.exit', result.status, 0);
  expect('C3.pass.stepOrder', readFileSync(join(dir, 'trace.txt'), 'utf8'), '12');
  const report = reportOf(dir);
  expect('C3.pass.ok', report.ok, true);
  expect('C3.pass.env.id', report.environment?.id, 'aud-approved');
  expect('C3.pass.env.status', report.environment?.status, 'passed');
  expect('C3.pass.env.recheck', report.environment?.recheckBeforeEachStep, true);
  expect(
    'C3.pass.env.phases',
    report.environment?.checks.map((check) => check.phase),
    ['pre', 'pre', 'before:second', 'before:second'],
  );
  expect(
    'C3.pass.env.ids',
    report.environment?.checks.map((check) => check.id),
    ['check-a', 'check-b', 'check-a', 'check-b'],
  );
  const fieldSet = ['id', 'phase', 'status', 'exitCode', 'durationMs', 'stdoutTail', 'stderrTail'];
  const fieldsOk = (report.environment?.checks ?? []).every((check) =>
    fieldSet.every((field) => Object.hasOwn(check, field)),
  );
  truthy('C3.pass.env.fields', fieldsOk, `every attempt has ${fieldSet.join('/')}`);
  const exitsOk = (report.environment?.checks ?? []).every(
    (check) => check.exitCode === 0 && check.durationMs >= 0,
  );
  truthy('C3.pass.env.exits', exitsOk, 'every attempt exitCode=0 and durationMs>=0');
  expect('C3.pass.env.firstStdout', report.environment?.checks[0]?.stdoutTail, 'alpha yes');
  expect('C3.pass.env.firstStderr', report.environment?.checks[0]?.stderrTail, 'noise');

  const negatives = [
    {
      id: 'C3.missingText',
      check: {
        id: 'missing-text',
        command: `node -e "process.stdout.write('observed')"`,
        expectContains: ['approved'],
      },
    },
    {
      id: 'C3.forbiddenText',
      check: {
        id: 'forbidden-text',
        command: `node -e "process.stdout.write('observed forbidden-marker')"`,
        expectContains: ['observed'],
        expectNotContains: ['forbidden-marker'],
      },
    },
  ];
  for (const testCase of negatives) {
    const negDir = tempDir('aud-c3-neg');
    writeConfig(negDir, {
      steps: [sentinelStep('never')],
      environment: validEnvironment({ checks: [testCase.check] }),
    });
    const neg = runGate(negDir);
    expect(`${testCase.id}.exit`, neg.status, 1);
    expect(`${testCase.id}.stderr`, neg.stderr, '');
    expect(`${testCase.id}.sentinel`, existsSync(join(negDir, 'step-never.sentinel')), false);
    const negReport = reportOf(negDir);
    expect(`${testCase.id}.envStatus`, negReport.environment?.status, 'failed');
    expect(`${testCase.id}.attempts`, negReport.environment?.checks.length, 1);
    expect(
      `${testCase.id}.stepStatuses`,
      negReport.steps.map((step) => step.status),
      ['skipped'],
    );
  }

  // Runtime timeout: a check killed at its timeout reports exitCode null and a
  // failed attempt, and the guarded step stays skipped.
  const timeoutDir = tempDir('aud-c3-timeout');
  writeConfig(timeoutDir, {
    steps: [sentinelStep('never')],
    environment: validEnvironment({
      checks: [
        {
          id: 'slow-check',
          command: `node -e "setTimeout(() => process.stdout.write('late'), 5000)"`,
          timeoutMs: 250,
        },
      ],
    }),
  });
  const timedOut = runGate(timeoutDir);
  expect('C3.timeout.exit', timedOut.status, 1);
  const timeoutReport = reportOf(timeoutDir);
  expect('C3.timeout.envStatus', timeoutReport.environment?.status, 'failed');
  expect('C3.timeout.exitCode', timeoutReport.environment?.checks[0]?.exitCode, null);
  truthy(
    'C3.timeout.duration',
    (timeoutReport.environment?.checks[0]?.durationMs ?? 0) >= 200,
    `durationMs=${timeoutReport.environment?.checks[0]?.durationMs} >= 200`,
  );
  expect('C3.timeout.stepStatus', timeoutReport.steps.map((step) => step.status), ['skipped']);
  expect('C3.timeout.sentinel', existsSync(join(timeoutDir, 'step-never.sentinel')), false);

  // A check command the shell cannot resolve is a failed attempt with its shell
  // exit code, not a crash or a config error.
  const missingDir = tempDir('aud-c3-missingcmd');
  writeConfig(missingDir, {
    steps: [sentinelStep('never')],
    environment: validEnvironment({
      checks: [{ id: 'missing-command', command: 'pf-audit-command-that-does-not-exist' }],
    }),
  });
  const missing = runGate(missingDir);
  expect('C3.missingCommand.exit', missing.status, 1);
  const missingReport = reportOf(missingDir);
  expect('C3.missingCommand.exitCode', missingReport.environment?.checks[0]?.exitCode, 127);
  expect('C3.missingCommand.stepStatus', missingReport.steps.map((step) => step.status), ['skipped']);
}

// ---------------------------------------------------------- C4 wrong target
{
  const wrongTargets = [
    { id: 'C4.wrongProject', observed: { project: 'kie-e2e-td02' } },
    { id: 'C4.wrongPort', observed: { port: 8812 } },
    { id: 'C4.wrongVolume', observed: { volume: 'kie_pgdata_other' } },
    { id: 'C4.wrongDatabase', observed: { database: 'kie_test_other' } },
    { id: 'C4.sameDbOtherPort', observed: { dbPort: 8812 } },
  ];
  for (const testCase of wrongTargets) {
    const dir = tempDir('aud-c4');
    writeObserved(dir, testCase.observed);
    const observedPath = join(dir, '.observed-target.json');
    const before = sha256(observedPath);
    writeConfig(dir, {
      steps: [sentinelStep('one'), sentinelStep('two'), sentinelStep('three')],
      environment: identityEnvironment(),
    });
    const result = runGate(dir);
    expect(`${testCase.id}.exit`, result.status, 1);
    expect(`${testCase.id}.stderr`, result.stderr, '');
    const sentinels = ['one', 'two', 'three'].map((id) => existsSync(join(dir, `step-${id}.sentinel`)));
    expect(`${testCase.id}.sentinels`, sentinels, [false, false, false]);
    expect(`${testCase.id}.targetSha256`, sha256(observedPath), before);
    const report = reportOf(dir);
    expect(`${testCase.id}.envStatus`, report.environment?.status, 'failed');
    expect(`${testCase.id}.attempts`, report.environment?.checks.length, 1);
    expect(`${testCase.id}.phase`, report.environment?.checks[0]?.phase, 'pre');
    expect(
      `${testCase.id}.steps`,
      report.steps.map((step) => [step.status, step.exitCode, step.durationMs]),
      [
        ['skipped', null, 0],
        ['skipped', null, 0],
        ['skipped', null, 0],
      ],
    );
  }

  // Control: the same fixture with the approved identity passes and runs steps.
  const dir = tempDir('aud-c4-pass');
  writeObserved(dir);
  writeConfig(dir, {
    steps: [sentinelStep('runs')],
    environment: identityEnvironment(),
  });
  const control = runGate(dir);
  expect('C4.approved.exit', control.status, 0);
  expect('C4.approved.sentinel', existsSync(join(dir, 'step-runs.sentinel')), true);
}

// ----------------------------------------------------------- C5 recheck drift
{
  const dir = tempDir('aud-c5-true');
  writeObserved(dir);
  writeConfig(dir, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').writeFileSync('step-first.sentinel', 'ran'); require('node:fs').writeFileSync('.observed-target.json', JSON.stringify({ project: 'kie-e2e-td02', port: 8811, volume: 'kie_pgdata', database: 'kie_test', user: 'kie', dbPort: 8811 }))"`,
      },
      sentinelStep('second'),
      sentinelStep('third'),
    ],
    environment: identityEnvironment(),
  });
  const result = runGate(dir);
  expect('C5.true.exit', result.status, 1);
  expect('C5.true.firstSentinel', existsSync(join(dir, 'step-first.sentinel')), true);
  expect('C5.true.secondSentinel', existsSync(join(dir, 'step-second.sentinel')), false);
  expect('C5.true.thirdSentinel', existsSync(join(dir, 'step-third.sentinel')), false);
  const report = reportOf(dir);
  expect('C5.true.envStatus', report.environment?.status, 'failed');
  expect(
    'C5.true.phases',
    report.environment?.checks.map((check) => check.phase),
    ['pre', 'before:second'],
  );
  expect(
    'C5.true.checkStatuses',
    report.environment?.checks.map((check) => check.status),
    ['passed', 'failed'],
  );
  expect(
    'C5.true.stepStatuses',
    report.steps.map((step) => step.status),
    ['passed', 'skipped', 'skipped'],
  );

  const dirFalse = tempDir('aud-c5-false');
  writeObserved(dirFalse);
  writeConfig(dirFalse, {
    steps: [
      {
        id: 'first',
        name: 'first step',
        command: `node -e "require('node:fs').writeFileSync('step-first.sentinel', 'ran'); require('node:fs').writeFileSync('.observed-target.json', JSON.stringify({ project: 'kie-e2e-td02', port: 8811, volume: 'kie_pgdata', database: 'kie_test', user: 'kie', dbPort: 8811 }))"`,
      },
      sentinelStep('second'),
    ],
    environment: identityEnvironment({ recheckBeforeEachStep: false }),
  });
  const resultFalse = runGate(dirFalse);
  expect('C5.false.exit', resultFalse.status, 0);
  expect('C5.false.firstSentinel', existsSync(join(dirFalse, 'step-first.sentinel')), true);
  expect('C5.false.secondSentinel', existsSync(join(dirFalse, 'step-second.sentinel')), true);
  const reportFalse = reportOf(dirFalse);
  expect('C5.false.recheck', reportFalse.environment?.recheckBeforeEachStep, false);
  expect(
    'C5.false.phases',
    reportFalse.environment?.checks.map((check) => check.phase),
    ['pre'],
  );
  expect(
    'C5.false.stepStatuses',
    reportFalse.steps.map((step) => step.status),
    ['passed', 'passed'],
  );
}

// ------------------------------------------------------ C6 environment isolation
{
  const dir = tempDir('aud-c6-approved');
  writeFileSync(
    join(dir, '.env'),
    'DATABASE_URL=postgres://from-dotenv\nPF_HOST_SECRET=dotenv-leak\n',
    'utf8',
  );
  const printEnv = `node -e "process.stdout.write('DATABASE_URL=' + (process.env.DATABASE_URL ?? '') + '|HOST=' + (process.env.PF_HOST_SECRET ?? 'unset') + '|INHERITED=' + (process.env.PF_INHERITED_OK ?? 'unset'))"`;
  writeConfig(dir, {
    steps: [
      {
        id: 'print-env',
        name: 'print approved env',
        command: printEnv,
      },
    ],
    environment: validEnvironment({
      inheritEnv: ['PATH', 'HOME', 'TMPDIR', 'PF_INHERITED_OK'],
      vars: { DATABASE_URL: 'postgres://approved' },
      checks: [
        {
          id: 'env-allowlist',
          command: printEnv,
          expectContains: [
            'DATABASE_URL=postgres://approved',
            'HOST=unset',
            'INHERITED=yes',
          ],
          expectNotContains: ['from-dotenv', 'host-leak', 'host-bad'],
        },
      ],
    }),
  });
  const result = runGate(dir, {
    ...process.env,
    DATABASE_URL: 'postgres://host-bad',
    PF_HOST_SECRET: 'host-leak',
    PF_INHERITED_OK: 'yes',
  });
  expect('C6.approved.exit', result.status, 0);
  expect('C6.approved.stderr', result.stderr, '');
  const report = reportOf(dir);
  expect(
    'C6.approved.stepTail',
    report.steps[0]?.stdoutTail,
    'DATABASE_URL=postgres://approved|HOST=unset|INHERITED=yes',
  );
  truthy(
    'C6.approved.noHostLeak',
    !/host-bad|from-dotenv|host-leak/.test(report.steps[0]?.stdoutTail ?? ''),
    'step tail contains no host/dotenv value',
  );

  const dirAbsent = tempDir('aud-c6-absent');
  writeFileSync(join(dirAbsent, '.env'), 'DATABASE_URL=postgres://from-dotenv\n', 'utf8');
  writeConfig(dirAbsent, {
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
  const resultAbsent = runGate(dirAbsent, { ...process.env, DATABASE_URL: 'postgres://host-bad' });
  expect('C6.absent.exit', resultAbsent.status, 0);
  expect('C6.absent.stepTail', reportOf(dirAbsent).steps[0]?.stdoutTail, 'DATABASE_URL=');
}

const failed = checks.filter((check) => !check.ok);
console.log(
  JSON.stringify({ label: LABEL, cli: CLI, checks: checks.length, failed: failed.length }),
);
process.exit(failed.length === 0 ? 0 : 1);
