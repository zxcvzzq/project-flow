#!/usr/bin/env node
/**
 * Independent C5 RECEIPT-CHAIN exercise. A real Git repo, the real CLI, an
 * isolated FLOW_HOME and synthetic (clearly labelled) reviewers.
 *
 * 1 pending receipt -> exit 1
 * 2 receipt claims pass without an independent review -> exit 1
 * 3 external manifest + review, receipt-only commit -> exit 0
 * 4 a non-receipt file committed after D -> exit 1 / FACT-03 naming it
 *
 * Usage: node rebuild-chain.mjs <path-to-cli.ts> <out-dir>
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const CLI = process.argv[2];
const OUT = process.argv[3];
mkdirSync(join(OUT, 'raw'), { recursive: true });
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const git = (repo, args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const run = (repo, args, env) => spawnSync(process.execPath, [CLI, ...args], { cwd: repo, env, encoding: 'utf8' });
const write = (p, t) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, t, 'utf8'); };

const dir = mkdtempSync(join(tmpdir(), 'pf-audit-chain-'));
const repo = join(dir, 'chain');
const flowHome = join(dir, 'flow-home');
const sourcesRootBase = join(flowHome, 'provenance', 'projects');
mkdirSync(join(repo, 'src'), { recursive: true });
mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
mkdirSync(join(repo, 'docs/engineering/evidence/CHAIN-01'), { recursive: true });
mkdirSync(flowHome, { recursive: true });
git(repo, ['init', '-q', '-b', 'main']);
git(repo, ['config', 'user.name', 'Audit Chain']);
git(repo, ['config', 'user.email', 'chain@example.invalid']);
git(repo, ['config', 'commit.gpgsign', 'false']);

const taskRel = 'docs/engineering/tasks/CHAIN-01.task.json';
const receiptRel = 'docs/engineering/tasks/交付-CHAIN-01.md';
const obsRel = 'docs/engineering/evidence/CHAIN-01/obs.json';
const task = {
  id: 'CHAIN-01',
  title: 'receipt chain fixture',
  plan_version: 1,
  role: 'builder',
  objective: 'chain fixture',
  reviewer: 'lead',
  allowed_paths: ['src/**', 'docs/engineering/evidence/CHAIN-01/**', 'docs/engineering/tasks/交付-CHAIN-01.md'],
  forbidden_paths: ['package.json'],
  criteria: [{ id: 'C1', statement: 'one automated check', evidence: obsRel }],
  check_contract: {
    schemaVersion: 1, planVersion: 1, objectVersion: 'facts.head',
    checks: [{
      checkId: 'AUTO-CHECK', criterionId: 'C1', criticality: 'critical',
      expected: 'CONTROL 0 and BAD-INPUT 2', evidenceMode: 'automated',
      counterexample: { caseId: 'BAD-INPUT', stimulus: 'bad', rejectIf: 'exit 0' },
      owner: 'builder-seat', reviewer: 'lead',
    }],
  },
  experience: { note: 'operator: no match; project: no match; kit: no match' },
  doc_impact: { note: 'fixture only' },
};
write(join(repo, taskRel), JSON.stringify(task, null, 2) + '\n');
write(join(repo, 'src/app.ts'), 'export const v = 1;\n');
git(repo, ['add', '-A']);
git(repo, ['commit', '-qm', 'setup S']);
const setupSha = git(repo, ['rev-parse', 'HEAD']);

write(join(repo, 'src/app.ts'), 'export const v = 2;\n');
write(join(repo, obsRel), JSON.stringify({
  schemaVersion: 1,
  observations: [
    { checkId: 'AUTO-CHECK', caseId: 'CONTROL', command: 'node check.mjs CONTROL', selector: 'CONTROL', state: 'executed', expectedExit: 0, actualExit: 0, observed: 'CONTROL exit 0' },
    { checkId: 'AUTO-CHECK', caseId: 'BAD-INPUT', command: 'node check.mjs BAD', selector: 'BAD-INPUT', state: 'executed', expectedExit: 2, actualExit: 2, observed: 'BAD-INPUT exit 2' },
  ],
}, null, 2) + '\n');
git(repo, ['add', '-A']);
git(repo, ['commit', '-qm', 'delivery D']);
const deliverySha = git(repo, ['rev-parse', 'HEAD']);
const obsBlob = git(repo, ['rev-parse', `${deliverySha}:${obsRel}`]);

const common = git(repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
const root = common.endsWith('/.git') ? common.slice(0, -5) : common;
const ledgerSlug = basename(root) + '-' + createHash('sha256').update(`runner-ledger\0${root}`, 'utf8').digest('hex').slice(0, 16);
const sourcesRoot = join(sourcesRootBase, ledgerSlug);
const env = { ...process.env, FLOW_HOME: flowHome };

const receipt = ({ results, status }) => `---
title: delivery CHAIN-01
doc_type: delivery_receipt
status: ${status}
owner: builder-seat
last_verified: 2026-12-06
verified_against: ${deliverySha}
---

## 变更文件

- \`src/app.ts\`
- \`${obsRel}\`
- \`${receiptRel}\`

## 逐条判据结论

- C1 / AUTO-CHECK

## 验证证据

red-before-green: exit 1 then exit 0.

## 未验证

${status === 'READY_FOR_REVIEW' ? '- independent review pending' : '无。'}

## 自决记录

无。

## 需要人工复核

无。

## 本次发现

无新增

## 经验系统交付检查

无新增

## 需要决定

无

## 交付事实

\`\`\`json
{
  "base": "${setupSha}",
  "head": "${deliverySha}",
  "changedCount": 2,
  "commands": [{ "command": "npm run check", "exitCode": 0 }],
  "evidence": [{ "path": "${obsRel}", "blob": "${obsBlob}" }]
}
\`\`\`

## 检查结果

\`\`\`json
${JSON.stringify(results, null, 2)}
\`\`\`
`;

const pendingResults = {
  schemaVersion: 1, taskId: task.id, planVersion: 1, objectVersion: deliverySha,
  results: [{ checkId: 'AUTO-CHECK', criterionId: 'C1', state: 'pending_review', outcome: 'unverified', reason: 'independent review pending' }],
};
const passResults = {
  schemaVersion: 1, taskId: task.id, planVersion: 1, objectVersion: deliverySha,
  results: [{ checkId: 'AUTO-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: obsRel, executedBy: 'attempt-build-1', reviewRef: 'rev-auto' }],
};

const check = () => run(repo, ['check-return', '--repo=.', `--task=${taskRel}`, `--receipt=${receiptRel}`, `--base=${setupSha}`, '--json'], env);
const record = (id, res) => {
  write(join(OUT, 'raw', `c5-${id}.json`), JSON.stringify({ status: res.status, stdout: res.stdout, stderr: res.stderr }, null, 2) + '\n');
  let p; try { p = JSON.parse(res.stdout); } catch { p = undefined; }
  console.log(`${id}: exit=${res.status} errors=${p?.summary?.errors} warnings=${p?.summary?.warnings} rules=${JSON.stringify(p?.findings?.map((f) => f.rule) ?? [])}`);
  return p;
};

// 1. Pending stage receipt.
write(join(repo, receiptRel), receipt({ results: pendingResults, status: 'READY_FOR_REVIEW' }));
git(repo, ['add', receiptRel]);
git(repo, ['commit', '-qm', 'pending receipt']);
record('PENDING', check());

// 2. Receipt claims pass, but no external manifest/review exists.
write(join(repo, receiptRel), receipt({ results: passResults, status: 'READY_FOR_REVIEW' }));
git(repo, ['add', receiptRel]);
git(repo, ['commit', '-qm', 'premature pass receipt']);
record('PASS-WITHOUT-REVIEW', check());

// 3. Owner-side external manifest + independent review; receipt-only commit.
mkdirSync(sourcesRoot, { recursive: true });
const inv = JSON.stringify({ relatedTaskIds: [task.id] });
const build = JSON.stringify({ role: 'builder', sessionRef: 'synthetic:build', parentSessionRef: null, actualModel: 'synthetic-builder' });
const audit = JSON.stringify({ role: 'auditor', sessionRef: 'synthetic:audit', parentSessionRef: null, actualModel: 'synthetic-auditor' });
const blind = JSON.stringify({ blind: true, target: deliverySha });
write(join(sourcesRoot, 'inv.json'), inv);
write(join(sourcesRoot, 'build.json'), build);
write(join(sourcesRoot, 'audit.json'), audit);
write(join(sourcesRoot, 'blind.json'), blind);
const ledgerPath = join(flowHome, 'runner-ledger', 'projects', ledgerSlug, 'docs/engineering/evidence/agent-runs.jsonl');
mkdirSync(join(ledgerPath, '..'), { recursive: true });
write(ledgerPath, JSON.stringify({
  schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'run-chain-build', taskId: task.id,
  role: 'builder', reviewer: 'lead', profile: 'builder', model: 'synthetic-alias', modelName: 'synthetic-builder',
  executor: 'synthetic', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 1, receiptPath: receiptRel,
}) + '\n');
const manifest = {
  schemaVersion: 1, taskId: task.id, setupSha, planVersion: 1, objectVersion: deliverySha,
  inventoryRef: 'src-inv', closed: true, relatedTaskIds: [task.id],
  attempts: [
    { actorRef: 'attempt-build-1', kind: 'flow-run', taskId: task.id, role: 'builder', seat: 'builder-seat', executor: 'synthetic', principalRef: 'synthetic:builder', sessionRef: 'synthetic:build', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'src-build', runId: 'run-chain-build', attempt: 1, actualModel: 'synthetic-builder' },
    { actorRef: 'audit-session-1', kind: 'session', taskId: task.id, role: 'auditor', seat: 'lead', executor: 'synthetic-audit', principalRef: 'synthetic:auditor', sessionRef: 'synthetic:audit', parentSessionRef: null, contextFrom: [], blindInputRef: 'src-blind', sourceRef: 'src-audit', actualModel: 'synthetic-auditor' },
  ],
  reviews: [{
    reviewRef: 'rev-auto', checkId: 'AUTO-CHECK', criterionId: 'C1', caseId: 'BAD-INPUT',
    actorRef: 'audit-session-1', evidencePath: obsRel, evidenceBlob: obsBlob,
    locator: 'obs.json CONTROL + BAD-INPUT', observed: 'CONTROL exit 0, BAD-INPUT exit 2 at D',
    counterEvidence: 'reject if either observation is missing or has a different exit', decision: 'confirm', objectVersion: deliverySha,
  }],
  sources: [
    { id: 'src-inv', path: 'inv.json', sha256: sha256(inv) },
    { id: 'src-build', path: 'build.json', sha256: sha256(build) },
    { id: 'src-audit', path: 'audit.json', sha256: sha256(audit) },
    { id: 'src-blind', path: 'blind.json', sha256: sha256(blind) },
  ],
};
write(join(sourcesRoot, `${deliverySha}.json`), JSON.stringify(manifest, null, 2));
// Receipt content is already the pass content; only its bytes/commit may change.
write(join(repo, receiptRel), receipt({ results: passResults, status: 'READY_FOR_REVIEW' }).replace('independent review pending', 'independent review complete'));
git(repo, ['add', receiptRel]);
git(repo, ['commit', '-qm', 'receipt-only close-out']);
record('GREEN', check());

// 4. Non-receipt file after D.
write(join(repo, 'extra.txt'), 'stray change\n');
git(repo, ['add', 'extra.txt']);
git(repo, ['commit', '-qm', 'stray non-receipt file']);
record('STRAY-FILE', check());

console.log(`chain repo: ${repo}`);
