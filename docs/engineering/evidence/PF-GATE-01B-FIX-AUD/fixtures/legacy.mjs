/**
 * PF-GATE-01B-AUD · legacy (no formal block) byte/behaviour comparison A vs D.
 *
 * Both checkouts are exported from the frozen Git objects:
 *   A=/tmp/pf-audit/baseA  f64d604...
 *   D=/tmp/pf-audit/baseD  4ddff18...
 * The same fixture path, config bytes, environment, runId behaviour and initial
 * file state are rebuilt for each side. Only runId/ranAt/durationMs/ts and the
 * checkout prefix inside argv are masked; everything else is compared verbatim.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = '/tmp/pf-gate01b-fixaud.nQ4Ic8';
const OUT = '/tmp/pf-gate01b-fixaud.nQ4Ic8/legacy-out';
const BASE = '/tmp/pf-gate01b-fixaud.nQ4Ic8/legacy-fixture';
const REPO_DIR = join(BASE, 'repo');
const A = '/tmp/pf-gate01b-fixaud.nQ4Ic8/checkouts/d';
const D = '/tmp/pf-gate01b-fixaud.nQ4Ic8/checkouts/d_fix';
const RUN_LOG_REL = join('docs', 'engineering', 'evidence', 'runs.jsonl');
const REPORT_REL = join('docs', 'engineering', 'evidence', 'gate-latest.json');
const FIXED_DATE = '2020-01-01T00:00:00Z';

function git(dir, args) {
  const r = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: FIXED_DATE,
      GIT_COMMITTER_DATE: FIXED_DATE,
      GIT_TERMINAL_PROMPT: '0',
    },
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return (r.stdout ?? '').trim();
}

function stepCommand(trace, tag, exitCode, options = {}) {
  const parts = [
    'const fs=require("node:fs");',
    `fs.appendFileSync(${JSON.stringify(trace)},${JSON.stringify(tag + '\n')});`,
  ];
  if (options.mutate !== undefined) {
    parts.push(`fs.writeFileSync(${JSON.stringify(options.mutate)}, "drift\\n");`);
  }
  parts.push(`process.exit(${exitCode});`);
  return `node -e '${parts.join('')}'`;
}

function makeFixture(variant) {
  rmSync(BASE, { recursive: true, force: true });
  mkdirSync(join(BASE, 'repo'), { recursive: true });
  git(REPO_DIR, ['init', '-b', 'main']);
  git(REPO_DIR, ['config', 'user.name', 'legacy fixture']);
  git(REPO_DIR, ['config', 'user.email', 'legacy@example.invalid']);
  git(REPO_DIR, ['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(REPO_DIR, 'guard.txt'), 'guard-v1\n', 'utf8');
  writeFileSync(join(REPO_DIR, 'fixture.txt'), 'fixture\n', 'utf8');
  writeFileSync(join(REPO_DIR, '.gitignore'), 'target.txt\n', 'utf8');
  mkdirSync(join(REPO_DIR, 'docs', 'engineering', 'evidence'), { recursive: true });
  const checkSentinel = join(BASE, 'check.sentinel');
  const trace = join(BASE, 'trace.txt');
  const marker = join(BASE, 'drift.marker');
  const stepFail = variant === 'step-fail';
  const preFail = variant === 'pre-fail';
  const beforeDrift = variant === 'before-drift';
  const steps = [
    {
      id: 'first',
      name: 'first',
      command: stepCommand(trace, 'first', 0, beforeDrift ? { mutate: marker } : {}),
    },
    {
      id: 'second',
      name: 'second',
      command: stepCommand(trace, 'second', stepFail ? 1 : 0),
    },
  ];
  const checkBody = preFail
    ? 'const fs=require("node:fs");process.exit(1);'
    : beforeDrift
      ? `const fs=require("node:fs");if(fs.existsSync(${JSON.stringify(marker)}))process.exit(1);fs.appendFileSync(${JSON.stringify(checkSentinel)},"c");process.stdout.write("env-ok");`
      : `const fs=require("node:fs");fs.appendFileSync(${JSON.stringify(checkSentinel)},"c");process.stdout.write("env-ok");`;
  const config = {
    steps,
    environment: {
      id: 'legacy-env',
      inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
      vars: {},
      recheckBeforeEachStep: beforeDrift,
      checks: [
        {
          id: 'env-probe',
          command: `node -e '${checkBody}'`,
          expectContains: ['env-ok'],
          timeoutMs: 10000,
        },
      ],
    },
  };
  const configText = variant === 'bad-config' ? '{ not-json' : `${JSON.stringify(config, null, 2)}\n`;
  writeFileSync(join(REPO_DIR, 'gate.json'), configText, 'utf8');
  git(REPO_DIR, ['add', '-A']);
  git(REPO_DIR, ['commit', '-m', 'legacy fixture']);
  return {
    variant,
    head: git(REPO_DIR, ['rev-parse', 'HEAD']),
    configText,
    checkSentinel,
    trace,
    marker,
  };
}

function runCli(checkout, args) {
  const env = { ...process.env };
  delete env.FLOW_RUN_ID;
  const started = Date.now();
  const r = spawnSync(
    process.execPath,
    [join(checkout, 'src', 'cli.ts'), 'gate', '--dir', REPO_DIR, '--config', join(REPO_DIR, 'gate.json'), ...args],
    { cwd: REPO_DIR, encoding: 'utf8', env },
  );
  const reportPath = join(REPO_DIR, REPORT_REL);
  const logPath = join(REPO_DIR, RUN_LOG_REL);
  return {
    status: r.status,
    signal: r.signal,
    durationMs: Date.now() - started,
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    report: existsSync(reportPath) ? readFileSync(reportPath, 'utf8') : null,
    runLog: existsSync(logPath) ? readFileSync(logPath, 'utf8') : null,
    sentinels: {
      check: existsSync(join(BASE, 'check.sentinel')) ? readFileSync(join(BASE, 'check.sentinel'), 'utf8') : '',
      trace: existsSync(join(BASE, 'trace.txt')) ? readFileSync(join(BASE, 'trace.txt'), 'utf8') : '',
    },
  };
}

function mask(text, checkout) {
  if (text === null) return null;
  return text
    .replaceAll(checkout, '<CHECKOUT>')
    .replace(/"runId":\s*"[0-9a-f]{8}"/g, '"runId":"<RUNID>"')
    .replace(/"ranAt":\s*"[^"]*"/g, '"ranAt":"<RANAT>"')
    .replace(/"ts":\s*"[^"]*"/g, '"ts":"<TS>"')
    .replace(/"durationMs":\s*\d+/g, '"durationMs":0');
}

function compareField(name, left, right, checkout) {
  const a = mask(left, checkout);
  const b = mask(right, checkout);
  return { field: name, equal: a === b, a, b };
}

function stable(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
}

const cases = [
  { name: 'normal-human', args: [] },
  { name: 'normal-json', args: ['--json'] },
  { name: 'dry-run-json', args: ['--dry-run', '--json'] },
  { name: 'step-fail-json', variant: 'step-fail', args: ['--json'] },
  { name: 'pre-fail-json', variant: 'pre-fail', args: ['--json'] },
  { name: 'before-drift-json', variant: 'before-drift', args: ['--json'] },
  { name: 'bad-config-json', variant: 'bad-config', args: ['--json'] },
];

const results = [];
for (const testCase of cases) {
  const variant = testCase.variant ?? 'normal';
  const fixtureA = makeFixture(variant);
  const a = runCli(A, testCase.args);
  const fixtureD = makeFixture(variant);
  const d = runCli(D, testCase.args);
  const fields = [
    compareField('exit', String(a.status), String(d.status), A),
    compareField('stdout', a.stdout, d.stdout, A),
    compareField('stderr', a.stderr, d.stderr, A),
    compareField('report', a.report, d.report, A),
    compareField('runLog', a.runLog, d.runLog, A),
    compareField('checkSentinel', a.sentinels.check, d.sentinels.check, A),
    compareField('trace', a.sentinels.trace, d.sentinels.trace, A),
  ];
  // The D side was run from a different checkout; normalize its checkout prefix too.
  const normalized = fields.map((row) => {
    if (row.field === 'stdout' || row.field === 'stderr' || row.field === 'report' || row.field === 'runLog') {
      return {
        ...row,
        equal: row.a === mask(mask(row.b, D), A),
        b: mask(mask(row.b, D), A),
      };
    }
    return row;
  });
  const failed = normalized.filter((row) => !row.equal);
  results.push({
    case: testCase.name,
    variant,
    args: testCase.args,
    headA: fixtureA.head,
    headD: fixtureD.head,
    sameHead: fixtureA.head === fixtureD.head,
    a: { exit: a.status, signal: a.signal, stdout: a.stdout, stderr: a.stderr, report: a.report, runLog: a.runLog },
    d: { exit: d.status, signal: d.signal, stdout: d.stdout, stderr: d.stderr, report: d.report, runLog: d.runLog },
    fields: normalized,
    pass: failed.length === 0 && fixtureA.head === fixtureD.head,
    failedFields: failed.map((row) => row.field),
  });
}

// LEGACY-FIELD: the same comparator must notice an injected formal field.
const baseReport = results.find((row) => row.case === 'normal-json')?.d.report ?? null;
const parsed = baseReport === null ? null : JSON.parse(baseReport);
const mutated = parsed === null ? null : { ...parsed, formal: null };
const comparator = {
  field: 'formal',
  equalBefore: parsed !== null ? stable(parsed) === stable(parsed) : false,
  equalAfter: parsed !== null && mutated !== null ? stable(parsed) === stable(mutated) : true,
  verdict: parsed !== null && mutated !== null && stable(parsed) !== stable(mutated) ? 'detected' : 'missed',
};

const summary = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  checkouts: { A, D },
  maskRule: 'checkout prefix, "runId", "ranAt", "ts", "durationMs" only',
  cases: results.length,
  pass: results.filter((row) => row.pass).length,
  fail: results.filter((row) => !row.pass).length,
  comparator,
  failures: results.filter((row) => !row.pass),
};
writeFileSync(join(OUT, 'legacy-records.json'), `${JSON.stringify({ summary, results }, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ cases: summary.cases, pass: summary.pass, fail: summary.fail, comparator: summary.comparator, failures: summary.failures.map((row) => ({ case: row.case, failedFields: row.failedFields, sameHead: row.sameHead })) }, null, 2));
if (summary.fail > 0 || comparator.verdict !== 'detected') process.exitCode = 1;
