#!/usr/bin/env node
/**
 * Independent PF-CHECK-01 audit harness (C2 RESULT-MAP, C3 OBJECT-EVIDENCE /
 * REVIEW-RECORD). It builds the formal fixture from scratch and spawns the real
 * CLI; it never imports product modules. Every scenario starts from the same
 * green CONTROL and changes one condition.
 *
 * Usage: node rebuild-formal.mjs <path-to-cli.ts> <out-dir>
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const CLI = process.argv[2];
const OUT = process.argv[3];
if (CLI === undefined || OUT === undefined) {
  console.error('usage: rebuild-formal.mjs <cli.ts> <out-dir>');
  process.exit(2);
}
mkdirSync(join(OUT, 'raw'), { recursive: true });

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const canonical = (v) => {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
};
const git = (repo, args) =>
  execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
const run = (repo, args, env) => {
  const res = spawnSync(process.execPath, [CLI, ...args], { cwd: repo, env, encoding: 'utf8' });
  if (res.error) throw res.error;
  return res;
};
const write = (p, text) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, text, 'utf8'); };
const results = [];
const record = (id, res, extra = {}) => {
  const out = { id, status: res.status, stdout: res.stdout, stderr: res.stderr, ...extra };
  write(join(OUT, 'raw', `c2c3-${id}.json`), JSON.stringify(out, null, 2) + '\n');
  let parsed;
  try { parsed = JSON.parse(res.stdout); } catch { parsed = undefined; }
  results.push({ id, status: res.status, rules: parsed?.findings?.map((f) => f.rule), coverage: parsed?.checkCoverage });
  console.log(`${id}: exit=${res.status} rules=${JSON.stringify(parsed?.findings?.map((f) => f.rule) ?? [])}`);
  return { res, parsed };
};

function initRepo(repo) {
  git(repo, ['init', '-q', '-b', 'main']);
  git(repo, ['config', 'user.name', 'Audit Fixture']);
  git(repo, ['config', 'user.email', 'audit@example.invalid']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
}

const task = {
  id: 'AUD-CHK-01',
  title: 'Audit formal rebuild',
  plan_version: 1,
  role: 'builder',
  objective: 'Independent CR-14/CR-15/CR-16 rebuild',
  reviewer: 'lead',
  allowed_paths: ['src/**', 'docs/engineering/evidence/AUD-CHK-01/**', 'docs/engineering/tasks/交付-AUD-CHK-01.md'],
  forbidden_paths: ['package.json'],
  criteria: [
    { id: 'C1', statement: 'automated criterion', evidence: 'docs/engineering/evidence/AUD-CHK-01/obs.json' },
    { id: 'C2', statement: 'document criterion', evidence: 'docs/engineering/evidence/AUD-CHK-01/doc.md' },
  ],
  check_contract: {
    schemaVersion: 1,
    planVersion: 1,
    objectVersion: 'facts.head',
    checks: [
      {
        checkId: 'AUTO-CHECK', criterionId: 'C1', criticality: 'critical',
        expected: 'CONTROL exits 0 and BAD-INPUT exits 2.',
        evidenceMode: 'automated',
        counterexample: { caseId: 'BAD-INPUT', stimulus: 'bad input', rejectIf: 'exit 0' },
        owner: 'builder-seat', reviewer: 'lead',
      },
      {
        checkId: 'DOC-CHECK', criterionId: 'C2', criticality: 'standard',
        expected: 'document reviewed at D.',
        evidenceMode: 'document',
        counterexample: { caseId: 'STALE-DOC', stimulus: 'stale object', rejectIf: 'accepted stale' },
        owner: 'builder-seat', reviewer: 'lead',
      },
    ],
  },
  experience: { note: 'operator: no match; project: no match; kit: no match' },
  doc_impact: { note: 'fixture only' },
};

function buildBase() {
  const dir = mkdtempSync(join(tmpdir(), 'pf-audit-formal-'));
  const repo = join(dir, 'repo');
  const flowHome = join(dir, 'flow-home');
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/evidence/AUD-CHK-01'), { recursive: true });
  mkdirSync(flowHome, { recursive: true });
  initRepo(repo);
  const taskRel = 'docs/engineering/tasks/AUD-CHK-01.task.json';
  const receiptRel = 'docs/engineering/tasks/交付-AUD-CHK-01.md';
  const obsRel = 'docs/engineering/evidence/AUD-CHK-01/obs.json';
  const docRel = 'docs/engineering/evidence/AUD-CHK-01/doc.md';
  write(join(repo, taskRel), JSON.stringify(task, null, 2) + '\n');
  write(join(repo, 'src/app.ts'), 'export const v = 1;\n');
  write(join(repo, 'README.md'), 'fixture\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'setup']);
  const setupSha = git(repo, ['rev-parse', 'HEAD']);

  write(join(repo, 'src/app.ts'), 'export const v = 2;\n');
  write(join(repo, obsRel), JSON.stringify({
    schemaVersion: 1,
    observations: [
      { checkId: 'AUTO-CHECK', caseId: 'CONTROL', command: 'node --test tests/auto.test.ts --test-name-pattern=CONTROL', selector: 'CONTROL', state: 'executed', expectedExit: 0, actualExit: 0, observed: '1/1 passed: CONTROL exit 0' },
      { checkId: 'AUTO-CHECK', caseId: 'BAD-INPUT', command: 'node cli.ts --bad', selector: 'BAD-INPUT', state: 'executed', expectedExit: 2, actualExit: 2, observed: 'exit 2 naming the invalid field' },
    ],
  }, null, 2) + '\n');
  write(join(repo, docRel), '# Doc\n\n## Section 1\n\nSubstantive document content.\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'delivery D']);
  const deliverySha = git(repo, ['rev-parse', 'HEAD']);
  const obsBlob = git(repo, ['rev-parse', `${deliverySha}:${obsRel}`]);
  const docBlob = git(repo, ['rev-parse', `${deliverySha}:${docRel}`]);

  const env = { ...process.env, FLOW_HOME: flowHome };
  const slug = basename(git(repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']).replace(/\/.git$/u, ''));
  // runnerLedgerPaths uses dirname(commonDir) as clone root; mirror it here.
  const common = git(repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const root = common.endsWith('/.git') ? common.slice(0, -5) : common;
  const ledgerSlug = basename(root) + '-' + createHash('sha256').update(`runner-ledger\0${root}`, 'utf8').digest('hex').slice(0, 16);
  const sourcesRoot = join(flowHome, 'provenance', 'projects', ledgerSlug);

  const cleanResults = {
    schemaVersion: 1,
    taskId: task.id,
    planVersion: 1,
    objectVersion: deliverySha,
    results: [
      { checkId: 'AUTO-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: obsRel, executedBy: 'attempt-build-1', reviewRef: 'rev-auto' },
      { checkId: 'DOC-CHECK', criterionId: 'C2', state: 'executed', outcome: 'pass', evidencePath: docRel, executedBy: 'attempt-build-1', reviewRef: 'rev-doc' },
    ],
  };

  const writeReceipt = (resultsBody = cleanResults, factsOverride = {}, sectionExtra = '', commit = true, verifiedOverride = undefined) => {
    const facts = {
      base: setupSha,
      head: deliverySha,
      changedCount: 3,
      commands: [{ command: 'npm run check', exitCode: 0, total: 10, passed: 10, failed: 0 }],
      evidence: [{ path: obsRel, blob: obsBlob }, { path: docRel, blob: docBlob }],
      ...factsOverride,
    };
    const md = `---
title: delivery AUD-CHK-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-seat
last_verified: 2026-12-06
verified_against: ${verifiedOverride ?? deliverySha}
---

## 变更文件

- \`src/app.ts\`
- \`${obsRel}\`
- \`${docRel}\`
- \`${receiptRel}\`

## 逐条判据结论

- C1 / AUTO-CHECK
- C2 / DOC-CHECK

## 验证证据

red-before-green: exit 1 then exit 0.

## 未验证

无。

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
${JSON.stringify(facts, null, 2)}
\`\`\`

## 检查结果

\`\`\`json
${JSON.stringify(resultsBody, null, 2)}
\`\`\`
${sectionExtra}`;
    write(join(repo, receiptRel), md);
    if (commit) {
      git(repo, ['add', receiptRel]);
      git(repo, ['commit', '-qm', 'receipt']);
    }
  };

  const writeProvenance = (mutate) => {
    mkdirSync(sourcesRoot, { recursive: true });
    const invBytes = JSON.stringify({ relatedTaskIds: [task.id] });
    const buildBytes = JSON.stringify({ role: 'builder', sessionRef: 'codex:build-1', parentSessionRef: null, actualModel: 'gpt-builder' });
    const auditBytes = JSON.stringify({ role: 'auditor', sessionRef: 'claude:audit-1', parentSessionRef: null, actualModel: 'claude-auditor' });
    const blindBytes = JSON.stringify({ blind: true, target: deliverySha });
    write(join(sourcesRoot, 'inv.json'), invBytes);
    write(join(sourcesRoot, 'build.json'), buildBytes);
    write(join(sourcesRoot, 'audit.json'), auditBytes);
    write(join(sourcesRoot, 'blind.json'), blindBytes);
    const ledgerPath = join(flowHome, 'runner-ledger', 'projects', ledgerSlug, 'docs/engineering/evidence/agent-runs.jsonl');
    mkdirSync(join(ledgerPath, '..'), { recursive: true });
    write(ledgerPath, JSON.stringify({
      schemaVersion: 1, at: '2026-12-06T00:00:00.000Z', runId: 'run-build-1', taskId: task.id,
      role: 'builder', reviewer: 'lead', profile: 'builder', model: 'alias-b', modelName: 'gpt-builder',
      executor: 'codex', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 100, receiptPath: receiptRel,
    }) + '\n');
    const manifest = {
      schemaVersion: 1, taskId: task.id, setupSha, planVersion: 1, objectVersion: deliverySha,
      inventoryRef: 'src-inv', closed: true, relatedTaskIds: [task.id],
      attempts: [
        { actorRef: 'attempt-build-1', kind: 'flow-run', taskId: task.id, role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: 'user-b', sessionRef: 'codex:build-1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'src-build', runId: 'run-build-1', attempt: 1, actualModel: 'gpt-builder' },
        { actorRef: 'audit-session-1', kind: 'session', taskId: task.id, role: 'auditor', seat: 'lead', executor: 'dsh-audit', principalRef: 'user-a', sessionRef: 'claude:audit-1', parentSessionRef: null, contextFrom: [], blindInputRef: 'src-blind', sourceRef: 'src-audit', actualModel: 'claude-auditor' },
      ],
      reviews: [
        { reviewRef: 'rev-auto', checkId: 'AUTO-CHECK', criterionId: 'C1', caseId: 'BAD-INPUT', actorRef: 'audit-session-1', evidencePath: obsRel, evidenceBlob: obsBlob, locator: 'obs.json CONTROL + BAD-INPUT', observed: 'CONTROL exit 0 and BAD-INPUT exit 2 at delivery D', counterEvidence: 'reject if CONTROL != 0 or BAD-INPUT missing', decision: 'confirm', objectVersion: deliverySha },
        { reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C2', caseId: 'STALE-DOC', actorRef: 'audit-session-1', evidencePath: docRel, evidenceBlob: docBlob, locator: 'doc.md## Section 1', observed: 'document blob and Section 1 match delivery D', counterEvidence: 'reject if the review cites a stale object', decision: 'confirm', objectVersion: deliverySha },
      ],
      sources: [
        { id: 'src-inv', path: 'inv.json', sha256: sha256(invBytes) },
        { id: 'src-build', path: 'build.json', sha256: sha256(buildBytes) },
        { id: 'src-audit', path: 'audit.json', sha256: sha256(auditBytes) },
        { id: 'src-blind', path: 'blind.json', sha256: sha256(blindBytes) },
      ],
    };
    if (mutate) mutate(manifest);
    write(join(sourcesRoot, `${deliverySha}.json`), JSON.stringify(manifest, null, 2));
  };

  return { dir, repo, flowHome, env, taskRel, receiptRel, obsRel, docRel, setupSha, deliverySha, cleanResults, writeReceipt, writeProvenance, sourcesRoot };
}

function check(h, extra = []) {
  return run(h.repo, ['check-return', `--repo=${h.repo}`, `--task=${h.taskRel}`, `--receipt=${h.receiptRel}`, `--base=${h.setupSha}`, '--json', ...extra], h.env);
}

// ---- Green CONTROL ----
{
  const h = buildBase();
  h.writeProvenance();
  h.writeReceipt();
  const { res, parsed } = record('CONTROL', check(h));
  if (res.status !== 0) {
    console.error('CONTROL did not pass; aborting scenarios');
    console.error(res.stdout);
    console.error(res.stderr);
    process.exit(1);
  }
  if (parsed.summary.errors !== 0) process.exit(1);

  // C2: wrong criterion (one row only changes criterionId)
  {
    const body = structuredClone(h.cleanResults);
    body.results[0].criterionId = 'C2';
    h.writeReceipt(body);
    record('WRONG-CRITERION', check(h));
  }
  // C2: missing row
  {
    const body = structuredClone(h.cleanResults);
    body.results = body.results.slice(0, 1);
    h.writeReceipt(body);
    record('MISSING-ROW', check(h));
  }
  // C2: duplicate row
  {
    const body = structuredClone(h.cleanResults);
    body.results.push(structuredClone(body.results[0]));
    h.writeReceipt(body);
    record('DUPLICATE-ROW', check(h));
  }
  // C2: unknown row
  {
    const body = structuredClone(h.cleanResults);
    body.results.push({ ...structuredClone(body.results[0]), checkId: 'UNKNOWN-CHECK' });
    h.writeReceipt(body);
    record('UNKNOWN-ROW', check(h));
  }
  // C2: duplicate section
  {
    h.writeReceipt(structuredClone(h.cleanResults), {}, `\n## 检查结果\n\n\`\`\`json\n${JSON.stringify(h.cleanResults)}\n\`\`\`\n`);
    record('DUPLICATE-SECTION', check(h));
  }
  // C2: old planVersion
  {
    const body = structuredClone(h.cleanResults);
    body.planVersion = 2;
    h.writeReceipt(body);
    record('OLD-PLAN', check(h));
  }
  // C2: wrong objectVersion
  {
    const body = structuredClone(h.cleanResults);
    body.objectVersion = h.setupSha;
    h.writeReceipt(body);
    record('WRONG-OBJECT', check(h));
  }
  // C2: worktree deletes contract + results (B15)
  {
    const before = readFileSync(join(h.repo, h.taskRel), 'utf8');
    const raw = JSON.parse(before);
    delete raw.check_contract;
    write(join(h.repo, h.taskRel), JSON.stringify(raw, null, 2) + '\n');
    const md = readFileSync(join(h.repo, h.receiptRel), 'utf8');
    const cut = md.split('## 检查结果')[0];
    write(join(h.repo, h.receiptRel), cut);
    record('DELETED-CONTRACT-WORKTREE', check(h));
    write(join(h.repo, h.taskRel), before);
    h.writeReceipt();
  }

  // C3: OBJECT-EVIDENCE missing negative (replace caseId, re-bind blob)
  {
    const obsPath = join(h.repo, h.obsRel);
    const obs = JSON.parse(readFileSync(obsPath, 'utf8'));
    obs.observations[1].caseId = 'OTHER-NEG';
    write(obsPath, JSON.stringify(obs, null, 2) + '\n');
    git(h.repo, ['add', '-A']);
    git(h.repo, ['commit', '-qm', 'obs replace']);
    const newD = git(h.repo, ['rev-parse', 'HEAD']);
    const newBlob = git(h.repo, ['rev-parse', `${newD}:${h.obsRel}`]);
    // The receipt's facts.head must be the new object; the receipt is receipt-only after it.
    const body = structuredClone(h.cleanResults);
    body.objectVersion = newD;
    h.writeReceipt(body, { head: newD, evidence: [{ path: h.obsRel, blob: newBlob }, { path: h.docRel, blob: git(h.repo, ['rev-parse', `${newD}:${h.docRel}`]) }] }, '', true, newD);
    // The provenance manifest is not needed for the CR-15 verdict.
    record('MISSING-NEGATIVE', check(h));
  }
}

write(join(OUT, 'c2c3-summary.json'), JSON.stringify(results, null, 2) + '\n');

// ---- C3 REVIEW-RECORD / ATTEMPT-SCOPE scenarios (fresh base each) ----
{
  // REVIEW-REJECTS: review observes the contract counter-evidence and rejects; receipt claims pass.
  const h = buildBase();
  h.writeProvenance((m) => { m.reviews[0].decision = 'reject'; m.reviews[0].counterEvidence = 'observed BAD-INPUT exit 0, contract requires 2'; });
  h.writeReceipt();
  record('REVIEW-REJECTS', check(h));
}
{
  // REVIEW-MISSING: no independent record for the automated check.
  const h = buildBase();
  h.writeProvenance((m) => { m.reviews = m.reviews.filter((r) => r.reviewRef !== 'rev-auto'); });
  h.writeReceipt();
  record('REVIEW-MISSING', check(h));
}
{
  // REVIEW-SELF: builder attempt is reused as the reviewer.
  const h = buildBase();
  h.writeProvenance((m) => { m.reviews[0].actorRef = 'attempt-build-1'; });
  h.writeReceipt();
  record('REVIEW-SELF', check(h));
}
{
  // FAILED-ANCESTOR: reviewer session is a child of the failed first builder session.
  const h = buildBase();
  h.writeProvenance((m) => {
    m.attempts.push({
      actorRef: 'attempt-build-failed', kind: 'session', taskId: task.id, role: 'builder', seat: 'builder-seat',
      executor: 'dsh', principalRef: 'user-b', sessionRef: 'codex:build-failed', parentSessionRef: null,
      contextFrom: [], blindInputRef: null, sourceRef: 'src-build', actualModel: 'gpt-builder',
    });
    const reviewer = m.attempts.find((a) => a.actorRef === 'audit-session-1');
    reviewer.parentSessionRef = 'codex:build-failed';
  });
  h.writeReceipt();
  record('FAILED-ANCESTOR', check(h));
}
{
  // SAME-SESSION: reviewer reuses the successful builder execution session.
  const h = buildBase();
  h.writeProvenance((m) => {
    const reviewer = m.attempts.find((a) => a.actorRef === 'audit-session-1');
    reviewer.sessionRef = 'codex:build-1';
  });
  h.writeReceipt();
  record('SAME-SESSION', check(h));
}
{
  // REVIEW-BAD-BLOB: review record binds a different evidence blob.
  const h = buildBase();
  h.writeProvenance((m) => { m.reviews[0].evidenceBlob = 'f'.repeat(40); });
  h.writeReceipt();
  record('REVIEW-BAD-BLOB', check(h));
}

write(join(OUT, 'c2c3-summary.json'), JSON.stringify(results, null, 2) + '\n');
{
  // REVIEW-SEAT-MISMATCH: reviewer role is valid but the seat is not the contract reviewer.
  const h = buildBase();
  h.writeProvenance((m) => {
    const reviewer = m.attempts.find((a) => a.actorRef === 'audit-session-1');
    reviewer.seat = 'other-seat';
  });
  h.writeReceipt();
  record('REVIEW-SEAT-MISMATCH', check(h));
}
{
  // REVIEW-TEMPLATE: locator/observed/counterEvidence are template-only.
  const h = buildBase();
  h.writeProvenance((m) => {
    m.reviews[0].locator = 'ok';
    m.reviews[0].observed = 'pass';
    m.reviews[0].counterEvidence = 'none';
  });
  h.writeReceipt();
  record('REVIEW-TEMPLATE', check(h));
}
{
  // FACT-05: the receipt binds a wrong blob for the delivered evidence object.
  const h = buildBase();
  h.writeProvenance();
  h.writeReceipt(h.cleanResults, { evidence: [{ path: h.obsRel, blob: 'f'.repeat(40) }, { path: h.docRel, blob: 'e'.repeat(40) }] });
  record('FACT05-BLOB', check(h));
}
