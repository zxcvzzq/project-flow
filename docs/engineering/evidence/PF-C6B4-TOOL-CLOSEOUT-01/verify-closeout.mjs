import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const repo = process.cwd();
const base = 'docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01';
const fail = (message) => { throw new Error('PF-CLOSEOUT-CHECK FAILED: ' + message); };
const check = (condition, message) => { if (!condition) fail(message); };
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const read = (relative) => fs.readFileSync(path.join(repo, relative));
const json = (relative) => JSON.parse(read(relative).toString('utf8'));
const expected = [
  ['docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md', 11297, 'f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542'],
  ['docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md', 18948, '084e3f5d8a9f8fa5b58db431ac55038903f0cecb56a2efc2e8eb9084291e7ee6'],
  ['docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md', 11551, '86d7537388b85613df887374e0f50586eb059d3eb7641d96985bebfb7a22da31'],
  ['docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json', 10909, '7550c8a217f689ed3f9dfdb41ca1d0c7504ac54eb9e486d8f03cafde0b873b47'],
  ['docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md', 15832, '840a4629ef087bd2d63cd91f0e3978a20d3560dd7d0903c4c3c935812dc28009'],
  ['docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md', 4993, '7427d8c1604632fa799853bd137dc5bb424141825ba802011180a573d150b48d'],
  ['docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-SUMMARY.json', 873, '0a2da9bdce648e339c4ca1c44c26e66798851ecc3222d15c33b87d26ee716685'],
  ['docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-LEDGER.jsonl', 3985, 'd6abfb590b7b0096d7b49d2c872ea99a68ef1e240bf9bed9542692e7440a5e39'],
  [base + '/inputs/R2-FAILED-ATTEMPT-DISPOSITION.md', 5874, 'fc4fa29363cddc1ea35877e279ac3c47e64a375de99a7da05fd8a39687b3062c'],
  [base + '/inputs/R2-FAILURE-ROOT-CAUSE-VERIFICATION.json', 2555, '4de0472171e6dd59babe1335f092047a516bb7b4df6c85407acfe71a58ac91fa'],
  [base + '/inputs/R2-BUDGET-SUMMARY.json', 878, '36e20ae316b06c522cc806b1fc4b01c681a0ed683fa06505074b0632932f2886'],
  [base + '/inputs/R2-BUDGET-LEDGER.jsonl', 6523, '002bf67ca0e43132b5c5def86423c53609ed0be806261dbc7631f3c1e0967573'],
  [base + '/inputs/OWNER-AUTHORIZATION-R3.md', 2411, '0330b1216e6d6db6b4c5c057693149adeba1d297ca6cbf8811007c3addea059e'],
  [base + '/inputs/CLOSEOUT-INPUTS.md', 6650, 'd71d665caae3f8e01acb91f51249e31221192f158d15633209de5d8593e8323c'],
];
for (const [relative, bytes, digest] of expected) {
  const b = read(relative);
  check(b.length === bytes, 'size ' + relative + ' got ' + b.length);
  check(sha(b) === digest, 'sha256 ' + relative);
}
const R = (relative) => read(relative).toString('utf8');
check(R('docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md').includes('P0=0、P1=1、另有 6 项 P2'), 'pilot verdict text');
check(R('docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md').includes('ACCEPTED_WITH_FINDINGS'), 'pilot audit verdict');
check(R('docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md').includes('ACCEPTED_WITH_FINDINGS'), 'pilot acceptance verdict');
check(R('docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md').includes('CHANGES_REQUESTED'), 'first formal audit verdict');
const missing = [
  'docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt',
  'docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt',
  'docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R1.md',
  'docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt',
  'docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R2.md'
];
for (const relative of missing) check(!fs.existsSync(path.join(repo, relative)), 'must remain absent ' + relative);
const lines = (b) => b.toString('utf8').trimEnd().split('\n').map((line) => JSON.parse(line));
const sumCharge = (rows) => rows.reduce((sum, row) => sum + BigInt(row.chargeU), 0n);
const r1 = json('docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-SUMMARY.json');
const r1rows = lines(read('docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-LEDGER.jsonl'));
const r1a = r1rows.filter((row) => row.event === 'admit');
const r1f = r1rows.filter((row) => row.event === 'finalize');
const r1r = r1rows.filter((row) => row.event === 'reject');
check(r1rows.length === 15 && r1a.length === 7 && r1f.length === 7 && r1r.length === 1, 'R1 ledger shape');
check(r1.budgetU === '142093200' && r1.committedU === '82379600' && r1.remainingU === '59713600', 'R1 summary figures');
check(r1.admitted === 7 && r1.finalized === 7 && r1.rejected === 1 && r1.heldWorstCase === 0 && r1.overrun === false, 'R1 summary counts');
check(sumCharge(r1f) === 82379600n && sumCharge(r1f).toString() === r1.locallyComputedChargeEstimateU, 'R1 charge');
check(r1f.every((row) => row.status === 200 && row.stopSeen === true && row.overrun === false), 'R1 finalize flags');
check(r1r[0].reason === 'budget_exhausted' && r1r[0].status === 429 && r1r[0].reservationU === '65123200', 'R1 local rejection');
const r1short = 65123200n - 59713600n;
check(r1short === 5409600n, 'R1 shortfall');
const r2 = json(base + '/inputs/R2-BUDGET-SUMMARY.json');
const r2rows = lines(read(base + '/inputs/R2-BUDGET-LEDGER.jsonl'));
const r2a = r2rows.filter((row) => row.event === 'admit');
const r2f = r2rows.filter((row) => row.event === 'finalize');
const r2r = r2rows.filter((row) => row.event === 'reject');
check(r2rows.length === 24 && r2a.length === 12 && r2f.length === 12 && r2r.length === 0, 'R2 ledger shape');
check(r2.budgetU === '917620400' && r2.committedU === '218577600' && r2.remainingU === '699042800', 'R2 summary figures');
check(r2.admitted === 12 && r2.finalized === 12 && r2.rejected === 0 && r2.heldWorstCase === 0 && r2.overrun === false, 'R2 summary counts');
check(sumCharge(r2f) === 218577600n && sumCharge(r2f).toString() === r2.locallyComputedChargeEstimateU, 'R2 charge');
check(r2f.every((row) => row.status === 200 && row.stopSeen === true && row.overrun === false), 'R2 finalize flags');
let input = 0n, output = 0n, cacheRead = 0n, cacheCreate = 0n;
for (const row of r2f) { input += BigInt(row.usage.input_tokens); output += BigInt(row.usage.output_tokens); cacheRead += BigInt(row.usage.cache_read_input_tokens); cacheCreate += BigInt(row.usage.cache_creation_input_tokens); }
check(input === 53276n && output === 7804n && cacheRead === 461952n && cacheCreate === 0n, 'R2 token totals');
check((input + cacheRead + cacheCreate) * 400n + output * 1600n === 218577600n, 'R2 local charge formula');
const umbrella = 1000000000n;
const total = 82379600n + 218577600n;
check(total === 300957200n && umbrella - total === 699042800n, 'R3 envelope');
const git = (args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { cwd: repo, encoding: 'utf8' }).trim();
const head = git(['rev-parse', 'HEAD']);
const parent = git(['rev-parse', 'HEAD^']);
check(/^[a-f0-9]{40}$/.test(head), 'HEAD OID');
check(parent === 'e6313b0a53d3f733c2a9a5d104f4a76ae6cfdee8', 'S4 parent must be S3');
check(git(['diff', '--cached', '--name-only']) === '', 'no staged changes');
check(git(['diff', '--name-only', 'HEAD']) === '', 'no tracked changes');
const status = git(['status', '--porcelain=v1', '-uall']);
const allowed = new Set([base + '/CLOSEOUT.md', 'docs/engineering/tasks/交付-PF-C6B4-TOOL-CLOSEOUT-01.md']);
if (status !== '') for (const line of status.split('\n')) { check(line.startsWith('?? '), 'only untracked outputs permitted'); check(allowed.has(line.slice(3)), 'unexpected untracked ' + line.slice(3)); }
check(git(['diff', '--check']) === '', 'git diff --check');
const self = new URL(import.meta.url);
const scriptSha = sha(fs.readFileSync(self));
console.log([
  'PF-CLOSEOUT-CHECK status=OK',
  'head=' + head,
  'parent=' + parent,
  'scope=limited-isolated-tool-pilot-closeout-only',
  'readoutSha256=f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542',
  'pilotAudit=ACCEPTED_WITH_FINDINGS P0=0 P1=1 P2=6',
  'firstFormalAudit=CHANGES_REQUESTED P0=0 P1=2 P2=2 rejected',
  'r1=admitted:7 finalized:7 rejected:1 chargeU:82379600 remainingBeforeNextU:59713600 nextReservationU:65123200 shortfallU:5409600',
  'r2=admitted:12 finalized:12 rejected:0 chargeU:218577600 remainingU:699042800',
  'r3=budgetU:699042800 umbrellaU:1000000000 spentR1R2U:300957200 maxUpstreamRequests:32',
  'limits=local-upper-estimate,not-bill,not-served-model,not-full-C6-or-B4',
  'verifiedInputs=14 inputsVerified=true',
  'scriptSha256=' + scriptSha,
].join('\n'));
