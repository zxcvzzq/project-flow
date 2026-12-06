#!/usr/bin/env node
/**
 * Build the audit-side (unclosed) provenance inventory from the real external runner
 * ledger and the audit evidence. It never writes outside the audit evidence directory.
 * The manifest is intentionally `closed: false`; see ../provenance.md.
 *
 * Usage: node build-provenance.mjs <repo-root> <audit-evidence-dir>
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const repo = process.argv[2];
const aud = process.argv[3];
if (repo === undefined || aud === undefined) {
  console.error('usage: build-provenance.mjs <repo-root> <audit-evidence-dir>');
  process.exit(2);
}
const D = '907f9ec29892046ba874f83509ac45f09a16aae2';
const S = '5c7d3127f288110f6073771117db932a000651d9';
const ledger = '/Users/zhuzhaoqi/.project-flow/runner-ledger/projects/project-flow-618be4ea66ffff2f/docs/engineering/evidence/agent-runs.jsonl';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const write = (p, t) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, t, 'utf8'); };
const blob = (p) => execFileSync('git', ['-C', repo, 'rev-parse', `${D}:${p}`], { encoding: 'utf8' }).trim();

const srcRoot = join(aud, 'provenance', 'sources', 'PF-CHECK-01');
const rows = readFileSync(ledger, 'utf8').split('\n').filter((line) => line.includes('"taskId":"PF-CHECK-01"'));
if (rows.length !== 6) throw new Error(`expected 6 PF-CHECK-01 rows, got ${rows.length}`);
write(join(srcRoot, 'agent-runs-excerpt.jsonl'), rows.join('\n') + '\n');
const parsed = rows.map((line) => JSON.parse(line));
const tasks = JSON.parse(readFileSync(join(repo, 'docs/engineering/tasks/PF-CHECK-01.task.json'), 'utf8')).check_contract.checks;

for (const name of ['checks.md', 'matrix.md', 'quality.md', 'receipt-chain.md']) {
  copyFileSync(join(aud, name), join(srcRoot, `audit-${name}`));
}
const inventory = {
  schemaVersion: 1,
  note: 'Audit-side independent dispatch inventory. The six PF-CHECK-01 rows are the complete implementation-attempt scope; PF-CHECK-01-AUD is this audit. Other ledger task IDs are earlier batches and are not related attempts.',
  relatedTaskIds: ['PF-CHECK-01', 'PF-CHECK-01-AUD'],
  source: 'readAgentRunRecords(repo, true); external runner-ledger/projects/project-flow-618be4ea66ffff2f',
  capturedAt: '2026-12-06T08:40:00Z',
  implementationAttempts: parsed.map((r) => ({ taskId: r.taskId, runId: r.runId, attempt: r.attempt, executor: r.executor, modelName: r.modelName ?? null, exitCode: r.exitCode, failure: r.failure, delivered: r.delivered ?? null, ok: r.ok ?? null })),
};
write(join(srcRoot, 'dispatch-inventory.json'), JSON.stringify(inventory, null, 2) + '\n');
const auditSeat = {
  role: 'auditor',
  seat: 'lead',
  executor: 'dsh-subagent',
  principalRef: null,
  sessionRef: 'dsh:audit-pf-check-01-aud',
  parentSessionRef: null,
  actualModel: 'deepseek-v4-flash',
  blindInputRef: null,
  note: 'Self-declared DSH subagent session; no native session file. Not blind: the seat had read builder evidence before review.',
};
write(join(srcRoot, 'audit-seat.json'), JSON.stringify(auditSeat, null, 2) + '\n');

const sourceEntries = [
  ['ledger-excerpt', 'agent-runs-excerpt.jsonl'],
  ['dispatch-inventory', 'dispatch-inventory.json'],
  ['audit-seat', 'audit-seat.json'],
  ['audit-checks', 'audit-checks.md'],
  ['audit-matrix', 'audit-matrix.md'],
  ['audit-quality', 'audit-quality.md'],
  ['audit-receipt-chain', 'audit-receipt-chain.md'],
].map(([id, file]) => {
  const bytes = readFileSync(join(srcRoot, file));
  return { id, path: `sources/PF-CHECK-01/${file}`, sha256: sha(bytes) };
});

const attempts = parsed.map((r, i) => ({
  actorRef: `flow-run:${r.runId}:${r.attempt}`,
  kind: 'flow-run',
  taskId: r.taskId,
  role: 'builder',
  seat: 'unknown',
  executor: r.executor,
  principalRef: null,
  sessionRef: null,
  parentSessionRef: null,
  contextFrom: [],
  blindInputRef: null,
  sourceRef: 'ledger-excerpt',
  runId: r.runId,
  attempt: r.attempt,
  actualModel: r.modelName ?? null,
}));
attempts.push({
  actorRef: 'audit-seat-pf-check-01-aud',
  kind: 'session',
  taskId: 'PF-CHECK-01-AUD',
  role: 'auditor',
  seat: 'lead',
  executor: 'dsh-subagent',
  principalRef: null,
  sessionRef: 'dsh:audit-pf-check-01-aud',
  parentSessionRef: null,
  contextFrom: [],
  blindInputRef: null,
  sourceRef: 'audit-seat',
  actualModel: 'deepseek-v4-flash',
});

const obs = 'docs/engineering/evidence/PF-CHECK-01/observations.json';
const matrix = 'docs/engineering/evidence/PF-CHECK-01/matrix.md';
const quality = 'docs/engineering/evidence/PF-CHECK-01/quality.md';
const obsBlob = blob(obs);
const matrixBlob = blob(matrix);
const qualityBlob = blob(quality);
const evidenceFor = (checkId) => (checkId === 'MATRIX-CALIBRATION' ? { path: matrix, blob: matrixBlob, source: 'audit-matrix' } : checkId === 'QUALITY-SCOPE' ? { path: quality, blob: qualityBlob, source: 'audit-quality' } : { path: obs, blob: obsBlob, source: 'audit-checks' });
const decisions = {
  'INPUT-GUARD': 'confirm',
  'LEGACY-BYTES': 'confirm',
  'RESULT-MAP': 'confirm',
  'OBJECT-EVIDENCE': 'confirm',
  'REVIEW-RECORD': 'reject',
  'ATTEMPT-SCOPE': 'unverified',
  'MATRIX-CALIBRATION': 'confirm',
  'RECEIPT-CHAIN': 'confirm',
  'QUALITY-SCOPE': 'confirm',
};
const observed = {
  'INPUT-GUARD': 'Six entries (parser, brief, dispatch, run, managed, check-return) exit 2 naming evidenceMode with no prompt/output/executor/ledger side effect.',
  'LEGACY-BYTES': 'S and D produce byte-identical stdout/stderr/exit for legacy no-contract and valid dispatch-contract-only packages on brief, dispatch and check-return.',
  'RESULT-MAP': 'Wrong criterion, missing, duplicate, unknown, old plan and wrong object each exit 1 with CR-14 and the target check ID; a deleted worktree contract exits 2.',
  'OBJECT-EVIDENCE': 'A replaced counterexample caseId is CR-15 MISSING_COUNTEREXAMPLE_OBSERVATION; a wrong declared blob is FACT-05 and unverified.',
  'REVIEW-RECORD': 'Reject/missing/self/blob/template reviews are rejected, but an auditor seat mismatch returns exit 0 with independent/pass (F-01); this row is rejected.',
  'ATTEMPT-SCOPE': 'Failed-ancestor and same-session reviewers are CR-17 conflict; the real six-attempt inventory has no session/blind source and remains unclosed.',
  'MATRIX-CALIBRATION': 'All 22 B/G selectors pass in isolation; the B07 FALSE-GREEN stripped row is unverified; calibration scorer 3/0/3/0 and 2/1/2/1, non-blind.',
  'RECEIPT-CHAIN': 'Pending stage receipt exit 1; premature pass exit 1; closed review receipt-only exit 0; extra file after D exit 1 with FACT-03 naming it.',
  'QUALITY-SCOPE': 'typecheck, 73/73, 84/84, 1098/1098, docs:check, npm run check and git diff --check all exit 0; 16 S..D paths all allowed.',
};
const counter = {
  'INPUT-GUARD': 'Reject if any entry exits other than 2, fails to name evidenceMode, or creates a prompt/output/sentinel/ledger row.',
  'LEGACY-BYTES': 'Reject if any stdout/stderr/exit or prompt differs between S and D.',
  'RESULT-MAP': 'Reject if a wrong-criterion row is counted complete or the error does not name the check ID.',
  'OBJECT-EVIDENCE': 'Reject if a missing/changed counterexample or blob is still counted complete.',
  'REVIEW-RECORD': 'Reject if a non-contract seat, reject decision, wrong blob or template review is counted independent.',
  'ATTEMPT-SCOPE': 'Reject if a failed ancestor is not conflict, or a missing source is called independent.',
  'MATRIX-CALIBRATION': 'Reject if outer-suite green alone is treated as the inner result.',
  'RECEIPT-CHAIN': 'Reject if a pending or premature receipt exits 0, or a post-D non-receipt file is accepted.',
  'QUALITY-SCOPE': 'Reject if a command fails, a count is invented, or an S..D path is outside allowed_paths.',
};
const reviews = tasks.map((c) => {
  const e = evidenceFor(c.checkId);
  return {
    reviewRef: `audit-${c.checkId}`,
    checkId: c.checkId,
    criterionId: c.criterionId,
    caseId: c.counterexample.caseId,
    actorRef: 'audit-seat-pf-check-01-aud',
    evidencePath: e.path,
    evidenceBlob: e.blob,
    locator: `${e.path}#${c.checkId}`,
    observed: observed[c.checkId],
    counterEvidence: counter[c.checkId],
    decision: decisions[c.checkId],
    objectVersion: D,
    sourceRef: e.source,
  };
});

const manifest = {
  schemaVersion: 1,
  taskId: 'PF-CHECK-01',
  setupSha: S,
  planVersion: 1,
  objectVersion: D,
  inventoryRef: 'dispatch-inventory',
  closed: false,
  relatedTaskIds: ['PF-CHECK-01', 'PF-CHECK-01-AUD'],
  attempts,
  reviews,
  sources: sourceEntries,
};
write(join(aud, 'provenance', `${D}.json`), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ manifest: join(aud, 'provenance', `${D}.json`), sources: sourceEntries.length, reviews: reviews.length, attempts: attempts.length }, null, 2));
