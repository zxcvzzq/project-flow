/**
 * PF-GATE-01B-AUD · same-UID whole-archive rewrite probe (C4 / TRUST-LIMIT).
 *
 * Signs a synthetic run, then — acting as the same UID with archive write
 * access — rewrites the archived report, the credential digest and the index
 * row consistently. A second verify still returns 0, demonstrating that local
 * verify is consistency evidence (tamper-evident), not tamper-proof.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = '/Applications/My_everything/dsh/project-flow-gate01b-aud';
const OUT = join(REPO, 'docs/engineering/evidence/PF-GATE-01B-AUD/raw');
const CLI = join(REPO, 'src', 'cli.ts');
const core = await import(pathToFileURL(join(REPO, 'src', 'core', 'gate.ts')).href);
const base = mkdtempSync(join(tmpdir(), 'pf-audit-rewrite-'));
const repo = join(base, 'repo');
const custody = join(base, 'custody');
const archive = join(base, 'archive');
mkdirSync(repo);
mkdirSync(custody);
mkdirSync(archive);

function git(args) {
  const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.status !== 0) throw new Error(r.stderr);
  return (r.stdout ?? '').trim();
}
function sha(buf) {
  return createHash('sha256').update(buf).digest('hex');
}
function cli(args) {
  const env = { ...process.env };
  delete env.FLOW_RUN_ID;
  const r = spawnSync(process.execPath, [CLI, 'gate', '--dir', repo, '--config', join(repo, 'gate.json'), '--json', ...args], {
    cwd: repo,
    encoding: 'utf8',
    env,
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

git(['init', '-b', 'main']);
git(['config', 'user.name', 'rewrite fixture']);
git(['config', 'user.email', 'rewrite@example.invalid']);
git(['config', 'commit.gpgsign', 'false']);
writeFileSync(join(repo, 'guard.txt'), 'guard-v1\n', 'utf8');
const checkSentinel = join(base, 'check.sentinel');
const trace = join(base, 'trace.txt');
const config = {
  steps: [
    {
      id: 'only',
      name: 'only',
      command: `node -e 'require("node:fs").appendFileSync(${JSON.stringify(trace)},"only\\n");process.exit(0)'`,
    },
  ],
  environment: {
    id: 'rewrite-env',
    inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
    vars: {},
    recheckBeforeEachStep: false,
    checks: [
      {
        id: 'env-probe',
        command: `node -e 'require("node:fs").appendFileSync(${JSON.stringify(checkSentinel)},"c");process.stdout.write("env-ok")'`,
        expectContains: ['env-ok'],
        timeoutMs: 10000,
      },
    ],
  },
  formal: {
    schemaVersion: 1,
    approvalPath: join(custody, 'approval.json'),
    archiveDir: archive,
    approver: 'rewrite-approver',
    custodian: 'rewrite-custodian',
    cases: [{ stepId: 'only', checkId: 'CHECK-ONLY', caseId: 'CASE-ONLY', expectedExit: 0 }],
  },
};
const configText = `${JSON.stringify(config, null, 2)}\n`;
writeFileSync(join(repo, 'gate.json'), configText, 'utf8');
git(['add', '-A']);
git(['commit', '-m', 'rewrite baseline']);
const head = git(['rev-parse', 'HEAD']);
const runId = 'a1b2c3d4';
const approval = {
  schemaVersion: 1,
  runId,
  approver: 'rewrite-approver',
  custodian: 'rewrite-custodian',
  executor: 'rewrite-executor',
  environmentId: 'rewrite-env',
  head,
  configHash: sha(Buffer.from(configText)),
  cases: [{ stepId: 'only', checkId: 'CHECK-ONLY', caseId: 'CASE-ONLY', expectedExit: 0 }],
  objects: [],
};
writeFileSync(join(custody, 'approval.json'), `${JSON.stringify(approval, null, 2)}\n`, 'utf8');

const sign = cli(['--formal', '--approval', join(custody, 'approval.json')]);
const runDir = join(archive, runId);
const credentialPath = join(runDir, 'credential.json');
const reportPath = join(runDir, 'report.json');
const indexPath = join(archive, 'index.jsonl');
const firstVerify = cli(['--verify', credentialPath]);
const before = {
  reportSha256: sha(readFileSync(reportPath)),
  credentialSha256: sha(readFileSync(credentialPath)),
  indexSha256: sha(readFileSync(indexPath)),
  verifyExit: firstVerify.status,
  verifyStdout: firstVerify.stdout,
  reportSnippet: JSON.parse(readFileSync(reportPath, 'utf8')).steps[0].stdoutTail,
};

// Same-UID rewrite: report content -> credential reportSha256 -> index credentialSha256/entryHash.
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
report.steps[0].stdoutTail = 'rewritten-by-the-same-uid';
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
const newReportSha = sha(readFileSync(reportPath));
const credential = JSON.parse(readFileSync(credentialPath, 'utf8'));
credential.reportSha256 = newReportSha;
writeFileSync(credentialPath, `${JSON.stringify(credential, null, 2)}\n`, 'utf8');
const newCredentialSha = sha(readFileSync(credentialPath));
const entry = JSON.parse(readFileSync(indexPath, 'utf8').trim());
const payload = {
  schemaVersion: entry.schemaVersion,
  runId: entry.runId,
  issuedAt: entry.issuedAt,
  credentialSha256: newCredentialSha,
  prevHash: entry.prevHash,
};
const rewrittenEntry = { ...payload, entryHash: core.gateIndexEntryHash(payload) };
writeFileSync(indexPath, `${JSON.stringify(rewrittenEntry)}\n`, 'utf8');
const secondVerify = cli(['--verify', credentialPath]);

const result = {
  schemaVersion: 1,
  at: new Date().toISOString(),
  fixture: { base, repo, archive, runId },
  signExit: sign.status,
  firstVerify,
  before,
  rewrite: {
    actor: 'same UID 501 with archive write access',
    reportStdoutTail: 'rewritten-by-the-same-uid',
    newReportSha256: newReportSha,
    newCredentialSha256: newCredentialSha,
    newEntryHash: rewrittenEntry.entryHash,
  },
  secondVerify,
  conclusion:
    firstVerify.status === 0 && secondVerify.status === 0
      ? 'verify returned 0 both before and after a consistent whole-archive rewrite by the same UID; local verify is tamper-evident, not tamper-proof'
      : 'unexpected: verify did not return 0 after a consistent rewrite',
  pass: sign.status === 0 && firstVerify.status === 0 && secondVerify.status === 0,
};
writeFileSync(join(OUT, 'same-uid-rewrite.json'), `${JSON.stringify(result, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ signExit: sign.status, firstVerify: firstVerify.status, secondVerify: secondVerify.status, before, conclusion: result.conclusion, pass: result.pass }, null, 2));
if (!result.pass) process.exitCode = 1;
