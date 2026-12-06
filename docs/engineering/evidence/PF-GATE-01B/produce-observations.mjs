// PF-GATE-01B evidence producer: build isolated fixture repositories, drive the
// real CLI for the CONTROL and every contract counterexample, and write
// observations.json plus desensitized fixture samples. This is builder evidence,
// not an independent review.

import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reconcileFormalCases } from '../../../../src/core/gate.ts';

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');
const EVIDENCE = join(ROOT, 'docs', 'engineering', 'evidence', 'PF-GATE-01B');
const WORK = join(ROOT, '.scratch', 'gate01b', 'evidence-probe');
const DEFAULT_REPORT = join('docs', 'engineering', 'evidence', 'gate-latest.json');
const RUN_LOG = join('docs', 'engineering', 'evidence', 'runs.jsonl');

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function git(dir, args) {
  const result = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function cliEnv() {
  const env = { ...process.env };
  delete env.FLOW_RUN_ID;
  return env;
}

function runCli(args) {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd: ROOT, env: cliEnv() });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function marker(path, stdout, exit = 0) {
  return `node -e 'require("node:fs").appendFileSync(${JSON.stringify(path)}, "x"); process.stdout.write(${JSON.stringify(stdout)}); process.exit(${exit})'`;
}

const observations = [];
function observe({ checkId, caseId, command, selector, state = 'executed', expectedExit, actualExit, observed }) {
  observations.push({ checkId, caseId, command, selector, state, expectedExit, actualExit, observed });
}

function makeFixture(options = {}) {
  const base = mkdtempSync(join(WORK, 'case.'));
  const repo = join(base, 'repo');
  const custody = join(base, 'custody');
  const archive = options.archive ?? join(base, 'archive');
  mkdirSync(repo);
  mkdirSync(custody);
  mkdirSync(archive);
  git(repo, ['init', '-q', '-b', 'main']);
  git(repo, ['config', 'user.name', 'evidence fixture']);
  git(repo, ['config', 'user.email', 'evidence@example.com']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(repo, 'guard.txt'), 'guard-v1\n', 'utf8');
  writeFileSync(join(repo, '.gitignore'), 'target.txt\n', 'utf8');

  const steps = options.steps ?? [
    { id: 'first', name: 'first', command: 'node -e "process.exit(0)"' },
    { id: 'second', name: 'second', command: 'node -e "process.exit(0)"' },
  ];
  const environment = options.environment === null ? null : (options.environment ?? {
    id: 'formal-evidence-env',
    inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
    vars: {},
    recheckBeforeEachStep: false,
    checks: [
      {
        id: 'env-probe',
        command: marker(join(base, 'check.sentinel'), 'env-ok'),
        expectContains: ['env-ok'],
        timeoutMs: 10000,
      },
    ],
  });
  const cases = steps.map((step, index) => ({
    stepId: step.id,
    checkId: options.checkIds?.[index] ?? `CHECK-${step.id.toUpperCase()}`,
    caseId: options.caseIds?.[index] ?? `CASE-${step.id.toUpperCase()}`,
    expectedExit: options.expectedExits?.[index] ?? 0,
  }));
  const formalCases = options.formalCases ? options.formalCases([...cases]) : cases;
  const config = {
    steps,
    ...(environment !== null ? { environment } : {}),
    formal: {
      schemaVersion: 1,
      approvalPath: options.approvalPathInsideRepo ? join(repo, 'approval.json') : join(custody, 'approval.json'),
      archiveDir: archive,
      approver: 'evidence-approver',
      custodian: 'evidence-custodian',
      cases: formalCases,
    },
  };
  const configText = `${JSON.stringify(config, null, 2)}\n`;
  writeFileSync(join(repo, 'gate.json'), configText, 'utf8');
  const head = (() => {
    git(repo, ['add', '-A']);
    git(repo, ['commit', '-q', '-m', 'fixture baseline']);
    return git(repo, ['rev-parse', 'HEAD']);
  })();
  const runId = options.runId ?? randomBytes(4).toString('hex');
  const approval = {
    schemaVersion: 1,
    runId,
    approver: 'evidence-approver',
    custodian: 'evidence-custodian',
    executor: 'evidence-executor',
    environmentId: environment === null ? 'missing-env' : environment.id,
    head: options.head ?? head,
    configHash: options.configHash ?? sha256(Buffer.from(configText, 'utf8')),
    cases: options.approvalCases ? options.approvalCases([...cases]) : formalCases,
    objects: options.objects ?? [],
  };
  const approvalPath = options.approvalPathInsideRepo ? join(repo, 'approval.json') : join(custody, 'approval.json');
  writeFileSync(approvalPath, `${JSON.stringify(approval, null, 2)}\n`, 'utf8');
  return { base, repo, custody, archive, configPath: join(repo, 'gate.json'), approvalPath, configText, head, runId };
}

function sign(fixture, extra = []) {
  return runCli([
    'gate',
    '--dir',
    fixture.repo,
    '--config',
    fixture.configPath,
    '--formal',
    '--approval',
    fixture.approvalPath,
    ...extra,
    '--json',
  ]);
}

function verify(fixture, credential) {
  return runCli(['gate', '--dir', fixture.repo, '--config', fixture.configPath, '--verify', credential, '--json']);
}

function json(result) {
  return JSON.parse(result.stdout);
}

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });

// 1. CONTROL: a complete signed sample and read-only verification.
const control = makeFixture();
const controlSign = sign(control);
if (controlSign.status !== 0) throw new Error(`CONTROL signing failed: ${controlSign.stdout}${controlSign.stderr}`);
const controlJson = json(controlSign);
const controlFormal = controlJson.formal;
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'CONTROL',
  command: `flow gate --dir <fixture> --config <fixture>/gate.json --formal --approval <custody>/approval.json --json`,
  selector: 'formal preflight + environment + two approved steps',
  expectedExit: 0,
  actualExit: controlSign.status,
  observed: `credential=${controlFormal.credentialPath}; environment=${controlJson.environment.status}; steps=${controlJson.steps.map((step) => step.status).join(',')}; checkSentinel=${existsSync(join(control.base, 'check.sentinel'))}`,
});
observe({
  checkId: 'CASE-EXECUTION',
  caseId: 'CONTROL',
  command: 'same signing run',
  selector: 'executed steps first/second with expectedExit 0',
  expectedExit: 0,
  actualExit: controlSign.status,
  observed: `steps=${JSON.stringify(controlJson.steps.map((step) => ({ id: step.id, status: step.status, exitCode: step.exitCode })))}`,
});
const controlVerify = verify(control, controlFormal.credentialPath);
observe({
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'CONTROL',
  command: `flow gate --dir <fixture> --config <fixture>/gate.json --verify <archive>/<runId>/credential.json --json`,
  selector: 'read-only verify of the complete fixture sample',
  expectedExit: 0,
  actualExit: controlVerify.status,
  observed: `ok=${json(controlVerify).ok}; runId=${json(controlVerify).runId}; issues=${json(controlVerify).issues.length}; indexLength=${json(controlVerify).indexLength}`,
});
const repeatVerify = verify(control, controlFormal.credentialPath);
observe({
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'CONTROL-REPEAT',
  command: 'same verify command, second time',
  selector: 'same originals verify again without writes',
  expectedExit: 0,
  actualExit: repeatVerify.status,
  observed: `ok=${json(repeatVerify).ok}; issues=${json(repeatVerify).issues.length}`,
});

// Samples: success fixture (clearly labelled fixture) and failure reports.
const successSamples = join(EVIDENCE, 'samples', 'success-fixture');
mkdirSync(successSamples, { recursive: true });
for (const name of ['approval.json', 'report.json', 'credential.json']) {
  cpSync(join(control.archive, control.runId, name), join(successSamples, name));
}
cpSync(join(control.archive, 'index.jsonl'), join(successSamples, 'index.jsonl'));
writeFileSync(
  join(EVIDENCE, 'samples', 'README.md'),
  `# PF-GATE-01B fixture samples\n\nThese artifacts were produced by a local, isolated fixture repository\n(\`${control.base}\`). They are FIXTURE evidence, not a real target or a real\nproduction approval. The builder can create them because they live inside the\nworkspace; the real out-of-repo custody boundary is recorded in\n\`boundary.md\` / \`boundary-probe.txt\`.\n\n- \`success-fixture/\`: complete successful signing sample (approval, report,\n  credential, one-chain index row).\n- \`wrong-exit-fixture/report.json\`: failed formal run with the second step's\n  actual exit 0 against expected 1 and the third step skipped.\n- \`env-fail-fixture/report.json\`: environment pre-check failure with all steps\n  skipped.\n`,
  'utf8',
);

// 2. SHORT-CASES.
const shortCases = makeFixture({
  formalCases: (cases) => cases.slice(0, 1),
  approvalCases: (cases) => cases.slice(0, 1),
});
const shortResult = sign(shortCases);
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'SHORT-CASES',
  command: 'flow gate --formal --approval <approval with one of two cases> --json',
  selector: 'formal.cases and approval.cases both omit the second step',
  expectedExit: 2,
  actualExit: shortResult.status,
  observed: `error=${json(shortResult).error.message}; checkSentinel=${existsSync(join(shortCases.base, 'check.sentinel'))}; report=${existsSync(join(shortCases.repo, DEFAULT_REPORT))}; archive=${existsSync(join(shortCases.archive, shortCases.runId))}`,
});

// 3. WRONG-EXIT negative and expected non-zero positive.
const wrongExit = makeFixture({
  steps: [
    { id: 'first', name: 'first', command: 'node -e "process.exit(0)"' },
    { id: 'second', name: 'second', command: 'node -e "process.exit(0)"' },
    { id: 'third', name: 'third', command: 'node -e "process.exit(0)"' },
  ],
  expectedExits: [0, 1, 0],
});
const wrongResult = sign(wrongExit);
const wrongJson = json(wrongResult);
observe({
  checkId: 'CASE-EXECUTION',
  caseId: 'WRONG-EXIT',
  command: 'flow gate --formal --approval <step2 expectedExit=1, step2 actually exits 0> --json',
  selector: 'three-step run; second step mismatch',
  expectedExit: 1,
  actualExit: wrongResult.status,
  observed: `steps=${JSON.stringify(wrongJson.steps.map((step) => ({ id: step.id, status: step.status, exitCode: step.exitCode })))}; credentialExists=${existsSync(join(wrongExit.archive, wrongExit.runId, 'credential.json'))}`,
});
const wrongSamples = join(EVIDENCE, 'samples', 'wrong-exit-fixture');
mkdirSync(wrongSamples, { recursive: true });
cpSync(join(wrongExit.repo, DEFAULT_REPORT), join(wrongSamples, 'report.json'));

const nonZero = makeFixture({
  steps: [
    { id: 'first', name: 'first', command: 'node -e "process.exit(0)"' },
    { id: 'second', name: 'second', command: 'node -e "process.exit(1)"' },
    { id: 'third', name: 'third', command: 'node -e "process.exit(0)"' },
  ],
  expectedExits: [0, 1, 0],
});
const nonZeroResult = sign(nonZero);
observe({
  checkId: 'CASE-EXECUTION',
  caseId: 'EXPECTED-NONZERO',
  command: 'flow gate --formal --approval <step2 expectedExit=1, step2 actually exits 1> --json',
  selector: 'approved non-zero exit is a pass and the third step runs',
  expectedExit: 0,
  actualExit: nonZeroResult.status,
  observed: `steps=${JSON.stringify(json(nonZeroResult).steps.map((step) => ({ id: step.id, status: step.status, exitCode: step.exitCode })))}`,
});

// 4. Function-level SHORT-RUN / EXTRA-RUN.
const expected = [
  { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
  { stepId: 'second', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
];
const shortRun = reconcileFormalCases(expected, [{ id: 'first', status: 'passed', exitCode: 0 }]);
const extraRun = reconcileFormalCases(expected, [
  { id: 'first', status: 'passed', exitCode: 0 },
  { id: 'second', status: 'passed', exitCode: 0 },
  { id: 'third', status: 'passed', exitCode: 0 },
]);
observe({
  checkId: 'CASE-EXECUTION',
  caseId: 'SHORT-RUN',
  command: 'reconcileFormalCases(two approved rows, one observed row)',
  selector: 'function-level reconciliation, separate from the CLI run above',
  state: 'executed',
  expectedExit: 1,
  actualExit: shortRun.ok ? 0 : 1,
  observed: `ok=${shortRun.ok}; mismatches=${JSON.stringify(shortRun.mismatches)}`,
});
observe({
  checkId: 'CASE-EXECUTION',
  caseId: 'EXTRA-RUN',
  command: 'reconcileFormalCases(two approved rows, three observed rows)',
  selector: 'function-level reconciliation, separate from the CLI run above',
  state: 'executed',
  expectedExit: 1,
  actualExit: extraRun.ok ? 0 : 1,
  observed: `ok=${extraRun.ok}; mismatches=${JSON.stringify(extraRun.mismatches)}`,
});

// 5. ENV-FAIL.
const envFail = makeFixture({
  environment: {
    id: 'formal-evidence-env',
    inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
    vars: {},
    recheckBeforeEachStep: false,
    checks: [
      { id: 'env-probe', command: 'node -e "process.stdout.write(\'wrong-identity\')"', expectContains: ['env-ok'], timeoutMs: 10000 },
    ],
  },
});
const envFailResult = sign(envFail);
observe({
  checkId: 'CASE-EXECUTION',
  caseId: 'ENV-FAIL',
  command: 'flow gate --formal --approval <pre check prints wrong-identity> --json',
  selector: 'environment assertion failure before any step',
  expectedExit: 1,
  actualExit: envFailResult.status,
  observed: `environment=${json(envFailResult).environment.status}; steps=${json(envFailResult).steps.map((step) => step.status).join(',')}; credentialExists=${existsSync(join(envFail.archive, envFail.runId, 'credential.json'))}`,
});
const envSamples = join(EVIDENCE, 'samples', 'env-fail-fixture');
mkdirSync(envSamples, { recursive: true });
cpSync(join(envFail.repo, DEFAULT_REPORT), join(envSamples, 'report.json'));

// 6. HEAD-MISMATCH / CONFIG-MISMATCH.
const headFixture = makeFixture();
writeFileSync(join(headFixture.repo, 'guard.txt'), 'guard-v2\n', 'utf8');
git(headFixture.repo, ['add', '-A']);
git(headFixture.repo, ['commit', '-q', '-m', 'second commit']);
const headResult = sign(headFixture);
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'HEAD-MISMATCH',
  command: 'flow gate --formal --approval <approval head is the previous clean commit> --json',
  selector: 'HEAD moved after approval',
  expectedExit: 2,
  actualExit: headResult.status,
  observed: `error=${json(headResult).error.message}; checkSentinel=${existsSync(join(headFixture.base, 'check.sentinel'))}`,
});

const configFixture = makeFixture();
writeFileSync(configFixture.configPath, `${configFixture.configText}\n`, 'utf8');
const configResult = sign(configFixture);
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'CONFIG-MISMATCH',
  command: 'flow gate --formal --approval <approval configHash from the old bytes> --json',
  selector: 'config bytes changed after approval',
  expectedExit: 2,
  actualExit: configResult.status,
  observed: `error=${json(configResult).error.message}; checkSentinel=${existsSync(join(configFixture.base, 'check.sentinel'))}`,
});

// 7. IN-REPO-APPROVAL and object mismatch.
const inRepo = makeFixture({ approvalPathInsideRepo: true });
const inRepoResult = sign(inRepo);
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'IN-REPO-APPROVAL',
  command: 'flow gate --formal --approval <repo>/approval.json --json',
  selector: 'approval file inside the repository',
  expectedExit: 2,
  actualExit: inRepoResult.status,
  observed: `error=${json(inRepoResult).error.message}; checkSentinel=${existsSync(join(inRepo.base, 'check.sentinel'))}`,
});

const objectMismatch = makeFixture({ objects: [{ path: 'guard.txt', sha256: 'a'.repeat(64) }] });
const objectResult = sign(objectMismatch);
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'OBJECT-MISMATCH',
  command: 'flow gate --formal --approval <guard.txt sha256 is wrong> --json',
  selector: 'approved object digest mismatch on a clean HEAD',
  expectedExit: 2,
  actualExit: objectResult.status,
  observed: `error=${json(objectResult).error.message}; checkSentinel=${existsSync(join(objectMismatch.base, 'check.sentinel'))}`,
});

// 8. STALE-RUN and CREDENTIAL-EXISTS.
const staleResult = sign(control);
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'STALE-RUN',
  command: 'flow gate --formal --approval <already signed approval> --json',
  selector: 'same runId signed twice',
  expectedExit: 2,
  actualExit: staleResult.status,
  observed: `error=${json(staleResult).error.message}; indexRows=${readFileSync(join(control.archive, 'index.jsonl'), 'utf8').trim().split('\n').length}`,
});

const existsFixture = makeFixture({ runId: 'cafebabe' });
mkdirSync(join(existsFixture.archive, existsFixture.runId));
const preexisting = join(existsFixture.archive, existsFixture.runId, 'credential.json');
writeFileSync(preexisting, 'do-not-touch\n', 'utf8');
const existsResult = sign(existsFixture);
observe({
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'CREDENTIAL-EXISTS',
  command: 'flow gate --formal --approval <runId target already exists> --json',
  selector: 'exclusive archive target',
  expectedExit: 2,
  actualExit: existsResult.status,
  observed: `error=${json(existsResult).error.message}; preexistingBytes=${JSON.stringify(readFileSync(preexisting, 'utf8'))}`,
});

// 9. TAMPERED-REPORT / TAMPERED-CREDENTIAL / TAMPERED-APPROVAL / BROKEN-INDEX.
const tamper = makeFixture();
const tamperSign = sign(tamper);
const tamperFormal = json(tamperSign).formal;
const reportCopy = join(tamper.archive, tamper.runId, 'report.json');
const reportValue = JSON.parse(readFileSync(reportCopy, 'utf8'));
reportValue.steps[0].stdoutTail = 'tampered-tail';
writeFileSync(reportCopy, `${JSON.stringify(reportValue, null, 2)}\n`, 'utf8');
const tamperResult = verify(tamper, tamperFormal.credentialPath);
observe({
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'TAMPERED-REPORT',
  command: 'flow gate --verify <credential> after changing archived report stdoutTail --json',
  selector: 'archived report bytes differ from the credential reportSha256',
  expectedExit: 1,
  actualExit: tamperResult.status,
  observed: `ok=${json(tamperResult).ok}; issues=${JSON.stringify(json(tamperResult).issues.map((issue) => issue.code))}`,
});

const tamperCredential = makeFixture();
const credentialSign = sign(tamperCredential);
const credentialFormal = json(credentialSign).formal;
const credentialValue = JSON.parse(readFileSync(credentialFormal.credentialPath, 'utf8'));
credentialValue.cases[0].actualExit = 7;
writeFileSync(credentialFormal.credentialPath, `${JSON.stringify(credentialValue, null, 2)}\n`, 'utf8');
const credentialResult = verify(tamperCredential, credentialFormal.credentialPath);
observe({
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'TAMPERED-CREDENTIAL',
  command: 'flow gate --verify <edited credential case actualExit> --json',
  selector: 'credential bytes no longer match the index credentialSha256',
  expectedExit: 1,
  actualExit: credentialResult.status,
  observed: `ok=${json(credentialResult).ok}; issues=${JSON.stringify(json(credentialResult).issues.map((issue) => issue.code))}`,
});

const tamperApproval = makeFixture();
const approvalSign = sign(tamperApproval);
const approvalFormal = json(approvalSign).formal;
const approvalCopy = join(tamperApproval.archive, tamperApproval.runId, 'approval.json');
const approvalValue = JSON.parse(readFileSync(approvalCopy, 'utf8'));
approvalValue.executor = 'tampered-executor';
writeFileSync(approvalCopy, `${JSON.stringify(approvalValue, null, 2)}\n`, 'utf8');
const approvalResult = verify(tamperApproval, approvalFormal.credentialPath);
observe({
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'TAMPERED-APPROVAL',
  command: 'flow gate --verify <credential> after changing archived approval executor --json',
  selector: 'archived approval bytes differ from the credential approvalSha256',
  expectedExit: 1,
  actualExit: approvalResult.status,
  observed: `ok=${json(approvalResult).ok}; issues=${JSON.stringify(json(approvalResult).issues.map((issue) => issue.code))}`,
});

const broken = makeFixture();
const brokenFirst = sign(broken);
const brokenRunId = randomBytes(4).toString('hex');
const secondApproval = JSON.parse(readFileSync(broken.approvalPath, 'utf8'));
secondApproval.runId = brokenRunId;
writeFileSync(broken.approvalPath, `${JSON.stringify(secondApproval, null, 2)}\n`, 'utf8');
const brokenSecond = sign({ ...broken, runId: brokenRunId });
const brokenFormal = json(brokenSecond).formal;
const indexPath = join(broken.archive, 'index.jsonl');
const indexRows = readFileSync(indexPath, 'utf8').split('\n').filter((line) => line !== '');
const firstRow = JSON.parse(indexRows[0]);
firstRow.prevHash = 'f'.repeat(64);
writeFileSync(indexPath, `${JSON.stringify(firstRow)}\n${indexRows[1]}\n`, 'utf8');
const brokenResult = verify(broken, brokenFormal.credentialPath);
observe({
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'BROKEN-INDEX',
  command: 'flow gate --verify <second credential> after changing the first index prevHash --json',
  selector: 'broken hash chain',
  expectedExit: 1,
  actualExit: brokenResult.status,
  observed: `ok=${json(brokenResult).ok}; issues=${JSON.stringify(json(brokenResult).issues.map((issue) => issue.code))}`,
});

// 10. Timeout and mid-run object drift.
const timeoutFixture = makeFixture({
  steps: [
    { id: 'slow', name: 'slow', command: 'node -e "setTimeout(() => {}, 5000)"', timeoutMs: 150 },
    { id: 'never', name: 'never', command: 'node -e "process.exit(0)"' },
  ],
});
const timeoutResult = sign(timeoutFixture);
observe({
  checkId: 'CASE-EXECUTION',
  caseId: 'TIMEOUT',
  command: 'flow gate --formal --approval <first step timeoutMs=150> --json',
  selector: 'step killed by timeout',
  expectedExit: 1,
  actualExit: timeoutResult.status,
  observed: `steps=${JSON.stringify(json(timeoutResult).steps.map((step) => ({ id: step.id, status: step.status, exitCode: step.exitCode })))}; credentialExists=${existsSync(join(timeoutFixture.archive, timeoutFixture.runId, 'credential.json'))}`,
});

const driftFixture = makeFixture({
  objects: [{ path: 'guard.txt', sha256: sha256(Buffer.from('guard-v1\n', 'utf8')) }],
  steps: [
    { id: 'drift', name: 'drift', command: 'node -e "require(\'node:fs\').writeFileSync(\'guard.txt\',\'drifted\')"' },
    { id: 'second', name: 'second', command: 'node -e "process.exit(0)"' },
  ],
});
const driftResult = sign(driftFixture);
observe({
  checkId: 'APPROVAL-BINDING',
  caseId: 'MID-RUN-DRIFT',
  command: 'flow gate --formal --approval <guard.txt approved; first step rewrites it> --json',
  selector: 'pre-signing re-check of approved bytes',
  expectedExit: 2,
  actualExit: driftResult.status,
  observed: `error=${json(driftResult).error.message}; credentialExists=${existsSync(join(driftFixture.archive, driftFixture.runId, 'credential.json'))}`,
});

writeFileSync(join(EVIDENCE, 'observations.json'), `${JSON.stringify({ schemaVersion: 1, observations }, null, 2)}\n`, 'utf8');
console.log(`wrote ${observations.length} observations`);
