import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildProjectStatus,
  computeSnapshotId,
  decodeCursor,
  deriveProjectId,
  deriveWorktreeId,
  encodeCursor,
  extractDecisionEntries,
  extractOutcome,
  factKnown,
  factPartial,
  factUnknown,
  renderProjectStatusText,
} from '../src/core/project-status.ts';
import type {
  ContentBlob,
  ProjectInput,
  ScanInput,
} from '../src/core/project-status.ts';
import { parseReceipt } from '../src/core/receipt.ts';
import type { Receipt } from '../src/core/receipt.ts';

const FIXTURES = fileURLToPath(new URL('fixtures/project-status/', import.meta.url));

function sha(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function blob(relPath: string, text: string, worktreeIds: string[] = ['wt-a']): ContentBlob {
  return { relPath, sha256: sha(text), text, worktreeIds };
}

function baseProject(over: Partial<ProjectInput> = {}): ProjectInput {
  return {
    projectId: 'prj-test000001',
    name: 'demo',
    config: { project: 'demo', kit: { path: '/kit', version: 'v4.6' } },
    configError: null,
    configBlob: { relPath: '.flow.json', sha256: sha('{}') },
    primaryWorktreeId: 'wt-a',
    worktrees: [{ worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc1234567890', ref: 'main', gitError: null }],
    taskPackages: [],
    receipts: [],
    ledgers: [],
    ledgerMissingWorktrees: ['wt-a'],
    ledgerReceiptPresence: {},
    unreadableDirs: [],
    oversizedFiles: [],
    dirsComplete: true,
    ...over,
  };
}

function scan(projects: ProjectInput[], over: Partial<ScanInput> = {}): ScanInput {
  return { asOf: '2026-12-01T00:00:00.000Z', roots: ['/tmp/workspace'], truncated: false, projects, scanDiagnostics: [], ...over };
}

// ---------------------------------------------------------------------------
// Fact helpers: unknown/conflict never carry a value (red/green lock, L-002)
// ---------------------------------------------------------------------------

test('facts: unknown and conflict carry value=null with a visible reason; known keeps the value', () => {
  const u = factUnknown<string>('no ledger');
  assert.equal(u.value, null);
  assert.equal(u.state, 'unknown');
  assert.equal(u.reason, 'no ledger');
  const k = factKnown(0, []);
  assert.equal(k.state, 'known');
  assert.equal(k.value, 0);
  const p = factPartial([], 'truncated', []);
  assert.equal(p.state, 'partial');
  assert.deepEqual(p.value, []);
});

// ---------------------------------------------------------------------------
// Verdict / decision parsing (shared extractors used by the projection)
// ---------------------------------------------------------------------------

test('extractOutcome: line-leading token wins, inline 结论 works, code fences are ignored', () => {
  const fenced = [
    '---',
    'title: t',
    'doc_type: delivery_receipt',
    'status: AUDITED',
    'owner: o',
    'last_verified: 2026-12-01',
    'verified_against: deadbeef',
    '---',
    '',
    '```text',
    'CHANGES_REQUESTED inside a fence must not count',
    '```',
    '',
    'ACCEPTED — 独立复跑全部通过。',
  ].join('\n');
  const receipt: Receipt = parseReceipt(fenced);
  const outcome = extractOutcome(receipt);
  assert.equal(outcome?.outcome, 'ACCEPTED');

  const inline = fenced.replace('ACCEPTED — 独立复跑全部通过。', '一句话结果：结论 ACCEPTED，无 P0/P1。');
  assert.equal(extractOutcome(parseReceipt(inline))?.outcome, 'ACCEPTED');

  const none = fenced.replace('ACCEPTED — 独立复跑全部通过。', '普通段落，无判据 token。');
  assert.equal(extractOutcome(parseReceipt(none)), null);
});

test('extractDecisionEntries: parses needs/blocking/question per entry', () => {
  const text = [
    '---',
    'title: t',
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: o',
    'last_verified: 2026-12-01',
    'verified_against: abc',
    '---',
    '',
    '## 需要决定',
    '',
    '- needs: lead',
    '- blocking: true',
    '- question: 是否接受该口径？',
    '- options: 接受 / 退回。',
    '- recommendation: 接受。',
    '- consequence: 进入 gate。',
    '',
    '待你决定（1 项）',
  ].join('\n');
  const entries = extractDecisionEntries(parseReceipt(text));
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.needs, 'lead');
  assert.equal(entries[0]?.blocking, true);
  assert.equal(entries[0]?.question, '是否接受该口径？');
});

// ---------------------------------------------------------------------------
// Unknown vs 0 (the core red line)
// ---------------------------------------------------------------------------

test('missing ledger projects runs as unknown (not zero); an empty existing ledger is known []', () => {
  const missing = buildProjectStatus(scan([baseProject({ ledgers: [], ledgerMissingWorktrees: ['wt-a'] })]));
  const project = missing.projects[0];
  assert.ok(project);
  assert.equal(project.runs.state, 'unknown');
  assert.equal(project.runs.value, null);
  assert.match(project.runs.reason ?? '', /unknown, never zero/);

  const empty = buildProjectStatus(scan([baseProject({ ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', '')], ledgerMissingWorktrees: [] })]));
  assert.equal(empty.projects[0]?.runs.state, 'known');
  assert.deepEqual(empty.projects[0]?.runs.value, []);
});

test('legacy ledger lines without delivered/ok/modelName parse fine and project unknown facts', () => {
  const line = JSON.stringify({
    schemaVersion: 1,
    at: '2026-11-30T10:00:00.000Z',
    runId: 'r-legacy',
    taskId: 'T1',
    role: 'builder',
    profile: 'p1',
    model: 'alias-x',
    executor: 'sh',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 120000,
    receiptPath: 'docs/engineering/tasks/交付-T1.md',
  });
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', line + '\n')],
    ledgerMissingWorktrees: [],
    taskPackages: [blob('docs/engineering/tasks/T1.task.json', JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }))],
  });
  const envelope = buildProjectStatus(scan([project]));
  const runs = envelope.projects[0]?.runs.value ?? [];
  assert.equal(runs.length, 1);
  const run = runs[0];
  assert.equal(run?.requestedModel.state, 'unknown');
  assert.equal(run?.delivered.state, 'unknown');
  assert.equal(run?.ok.state, 'unknown');
  assert.equal(run?.observedMinutes.value, 2);
  // exit 0 without receipt evidence: delivery still unknown, not true
  assert.equal(run?.delivered.value, null);
});

test('bad ledger lines are counted, valid ones still project, runs become partial', () => {
  const good = JSON.stringify({
    schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
    durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md', delivered: true, ok: true,
  });
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', 'not json\n' + good + '\n{"schemaVersion":2}\n')],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  const p = envelope.projects[0];
  assert.equal(p?.runs.state, 'partial');
  assert.equal(p?.runs.value?.length, 1);
  const diag = envelope.diagnostics.find((d) => d.code === 'ledger-invalid-lines');
  assert.equal(diag?.count, 2);
});

test('same runId/attempt collapses duplicates and keeps one entry; conflicting copies are counted', () => {
  const mk = (over: Record<string, unknown> = {}) => JSON.stringify({
    schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
    durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md', ...over,
  });
  const ledger = mk() + '\n' + mk() + '\n' + mk({ exitCode: 1, at: '2026-11-30T09:00:00.000Z' }) + '\n';
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', ledger)],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  const runs = envelope.projects[0]?.runs.value ?? [];
  assert.equal(runs.length, 1, 'identical run/attempt appears once');
  const conflict = envelope.diagnostics.find((d) => d.code === 'run-key-conflict');
  assert.equal(conflict?.count, 1);
});

// ---------------------------------------------------------------------------
// Stages / batches: parallel batches, planned-but-unstarted, no mtime guessing
// ---------------------------------------------------------------------------

test('explicit batch_id projects parallel batches; without batch_id the batch list is unknown', () => {
  const t1 = blob('docs/engineering/tasks/T1.task.json', JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }], batch_id: 'B1' }));
  const t2 = blob('docs/engineering/tasks/T2.task.json', JSON.stringify({ id: 'T2', criteria: [{ id: 'C1' }], batch_id: 'B2' }));
  const withBatches = buildProjectStatus(scan([baseProject({ taskPackages: [t1, t2] })]));
  assert.deepEqual(withBatches.projects[0]?.currentBatchIds.value, ['B1', 'B2']);
  assert.equal(withBatches.projects[0]?.currentBatchIds.state, 'known');
  assert.equal((withBatches.projects[0]?.stages ?? []).length, 3, 'B1, B2 and unassigned');

  const t3 = blob('docs/engineering/tasks/T3.task.json', JSON.stringify({ id: 'T3', criteria: [{ id: 'C1' }] }));
  const noBatches = buildProjectStatus(scan([baseProject({ taskPackages: [t3] })]));
  assert.equal(noBatches.projects[0]?.currentBatchIds.state, 'unknown');
  assert.equal(noBatches.projects[0]?.currentBatchIds.value, null);
  assert.equal(noBatches.projects[0]?.stages[0]?.plannedCount.value, 1);
  assert.equal(noBatches.projects[0]?.stages[0]?.acceptedCount.state, 'partial', 'no verdict and no receipt: not claimed accepted-0 known');
});

test('planned-but-unstarted task: planned known, delivered 0 known when receipts are complete', () => {
  const t = blob('docs/engineering/tasks/T1.task.json', JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
  const envelope = buildProjectStatus(scan([baseProject({ taskPackages: [t], receipts: [], ledgerMissingWorktrees: [] })]));
  const stage = envelope.projects[0]?.stages.find((s) => s.id === 'unassigned');
  assert.equal(stage?.plannedCount.state, 'known');
  assert.equal(stage?.plannedCount.value, 1);
  assert.equal(stage?.deliveredCount.state, 'known');
  assert.equal(stage?.deliveredCount.value, 0);
});

// ---------------------------------------------------------------------------
// Cross-worktree dedup and receipt version conflict
// ---------------------------------------------------------------------------

test('one blob seen in two worktrees counts the run once', () => {
  const line = JSON.stringify({
    schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
    durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md',
  });
  const shared = { ...blob('docs/engineering/evidence/agent-runs.jsonl', line + '\n'), worktreeIds: ['wt-a', 'wt-b'] };
  const project = baseProject({
    worktrees: [
      { worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc', ref: 'main', gitError: null },
      { worktreeId: 'wt-b', path: '/tmp/demo-wt2', relPath: 'demo-wt2', head: 'def', ref: 'feat', gitError: null },
    ],
    ledgers: [shared],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  assert.equal(envelope.projects[0]?.runs.value?.length, 1);
});

test('two different receipt versions for one task yield a conflict fact, not a silent pick', () => {
  const mkReceipt = (status: string) => blob(
    'docs/engineering/tasks/交付-T1.md',
    [
      '---', 'title: t', 'doc_type: delivery_receipt', 'status: ' + status, 'owner: o',
      'last_verified: 2026-11-30', 'verified_against: abc123', '---', '', '# r',
    ].join('\n'),
    ['wt-a'],
  );
  const second = { ...mkReceipt('DONE'), sha256: 'ffff' + mkReceipt('DONE').sha256.slice(4), text: mkReceipt('READY_FOR_REVIEW').text };
  const project = baseProject({
    receipts: [mkReceipt('DONE'), { ...second, worktreeIds: ['wt-b'] }],
    worktrees: [
      { worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc', ref: 'main', gitError: null },
      { worktreeId: 'wt-b', path: '/tmp/demo-wt2', relPath: 'demo-wt2', head: 'def', ref: 'feat', gitError: null },
    ],
  });
  const envelope = buildProjectStatus(scan([project]));
  const entry = envelope.projects[0]?.latestReceipts.value?.find((r) => r.taskId === 'T1');
  assert.equal(entry?.status.state, 'conflict');
  assert.equal(entry?.status.value, null);
  assert.equal(entry?.conflictWith.length, 1);
});

// ---------------------------------------------------------------------------
// Snapshot binding and cursor
// ---------------------------------------------------------------------------

test('same input renders byte-identical envelopes; different input changes snapshotId', () => {
  const t = blob('docs/engineering/tasks/T1.task.json', JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
  const a = buildProjectStatus(scan([baseProject({ taskPackages: [t] })]));
  const b = buildProjectStatus(scan([baseProject({ taskPackages: [t] })]));
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = buildProjectStatus(scan([baseProject({ taskPackages: [t, blob('docs/engineering/tasks/T2.task.json', JSON.stringify({ id: 'T2', criteria: [{ id: 'C1' }] }))] })]));
  assert.notEqual(a.snapshotId, c.snapshotId);
});

test('ids: project/worktree ids are stable, path-sensitive and root-sensitive', () => {
  assert.equal(deriveProjectId(0, 'alpha'), deriveProjectId(0, 'alpha'));
  assert.notEqual(deriveProjectId(0, 'alpha'), deriveProjectId(0, 'beta'));
  assert.notEqual(deriveProjectId(0, 'alpha'), deriveProjectId(1, 'alpha'));
  assert.notEqual(deriveWorktreeId('prj-x', 'a'), deriveWorktreeId('prj-x', 'b'));
  assert.match(deriveProjectId(0, 'alpha'), /^prj-[0-9a-f]{10}$/);
});

test('cursor round-trips and rejects malformed payloads', () => {
  const cur = encodeCursor({ v: 1, snapshotId: 'abcd1234', offset: 20 });
  const back = decodeCursor(cur);
  assert.deepEqual(back, { v: 1, snapshotId: 'abcd1234', offset: 20 });
  assert.equal(decodeCursor('%%%not base64%%%'), null);
  assert.equal(decodeCursor(Buffer.from(JSON.stringify({ v: 2, snapshotId: 'x', offset: -1 })).toString('base64url')), null);
});

test('computeSnapshotId ignores asOf but binds content', () => {
  const t = blob('docs/engineering/tasks/T1.task.json', JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
  const one = buildProjectStatus(scan([baseProject({ taskPackages: [t] })], { asOf: '2026-12-01T00:00:00.000Z' }));
  const two = buildProjectStatus(scan([baseProject({ taskPackages: [t] })], { asOf: '2026-12-02T05:00:00.000Z' }));
  assert.equal(one.snapshotId, two.snapshotId);
  assert.notEqual(computeSnapshotId([], [], []), one.snapshotId);
});

// ---------------------------------------------------------------------------
// Human rendering shows unknowns, never fake zeros
// ---------------------------------------------------------------------------

test('render: unknown facts print "unknown (reason)"; partial prints the value with a scope', () => {
  const envelope = buildProjectStatus(scan([baseProject({ taskPackages: [blob('docs/engineering/tasks/T1.task.json', JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }))] })]));
  const text = renderProjectStatusText(envelope);
  assert.match(text, /runs: unknown \(.*unknown, never zero.*\)/);
  assert.match(text, /batches: unknown \(/);
  assert.doesNotMatch(text, /runs: 0/);
});

// ---------------------------------------------------------------------------
// Golden fixture: fixed workspace -> byte-identical envelope
// ---------------------------------------------------------------------------

function goldenInput(): ProjectInput {
  const ws = join(FIXTURES, 'workspace');
  const read = (p: string): string => readFileSync(join(ws, p), 'utf8');
  const configText = read('.flow.json');
  return {
    projectId: 'prj-golden0001',
    name: 'golden-proj',
    config: JSON.parse(configText) as ProjectInput['config'],
    configError: null,
    configBlob: { relPath: '.flow.json', sha256: sha(configText) },
    primaryWorktreeId: 'wt-golden',
    worktrees: [{ worktreeId: 'wt-golden', path: '/fixture/workspace', relPath: 'workspace', head: '5cb766c0000000000000000000000000000000ab', ref: 'main', gitError: null }],
    taskPackages: ['T-A', 'T-B', 'T-C'].map((id) => blob('docs/engineering/tasks/' + id + '.task.json', read('docs/engineering/tasks/' + id + '.task.json'), ['wt-golden'])),
    receipts: ['T-A', 'T-C', 'AUDIT-TA'].map((id) => blob('docs/engineering/tasks/交付-' + id + '.md', read('docs/engineering/tasks/交付-' + id + '.md'), ['wt-golden'])),
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', read('docs/engineering/evidence/agent-runs.jsonl'), ['wt-golden'])],
    ledgerMissingWorktrees: [],
    ledgerReceiptPresence: {
      'wt-golden::docs/engineering/tasks/交付-T-A.md': 'present',
      'wt-golden::docs/engineering/tasks/交付-T-B.md': 'missing',
      'wt-golden::docs/engineering/tasks/交付-T-C.md': 'present',
    },
    unreadableDirs: [],
    oversizedFiles: [],
    dirsComplete: true,
  };
}

test('golden: the fixture workspace projects byte-identically against the committed golden.json', () => {
  const envelope = buildProjectStatus(scan([goldenInput()]));
  const text = JSON.stringify(envelope, null, 2) + '\n';
  const goldenPath = join(FIXTURES, 'golden.json');
  if (process.env.FLOW_REGOLDEN === '1') {
    // regeneration hook used once when the fixture changes; the committed file is the contract
    writeFileSync(goldenPath, text, 'utf8');
  }
  const golden = readFileSync(goldenPath, 'utf8');
  assert.equal(text, golden, 'golden JSON drifted; rerun with FLOW_REGOLDEN=1 only for intentional contract changes');
});

test('golden: unknown vs zero semantics on the committed fixture', () => {
  const envelope = buildProjectStatus(scan([goldenInput()]));
  const project = envelope.projects[0];
  assert.ok(project);
  // T-A delivered/ok known from the ledger; duplicate collapsed to one run
  const runs = project.runs.value ?? [];
  assert.equal(runs.filter((r) => r.runId === 'r-0001').length, 1);
  const r1 = runs.find((r) => r.runId === 'r-0001');
  assert.equal(r1?.delivered.state, 'known');
  assert.equal(r1?.ok.value, true);
  // T-B exit 0 without delivered field and missing receipt -> unknown, never true/0-verdict
  const r2 = runs.find((r) => r.runId === 'r-0002');
  assert.equal(r2?.delivered.state, 'unknown');
  assert.equal(r2?.delivered.value, null);
  assert.equal(r2?.receiptPresence.value, 'missing');
  // T-C two attempts, kept separately; legacy line has unknown requested model
  const tcr = runs.filter((r) => r.taskId === 'T-C');
  assert.deepEqual(tcr.map((r) => r.attempt).sort(), [1, 2]);
  assert.equal(tcr.find((r) => r.attempt === 1)?.requestedModel.state, 'unknown');
  // unparseable at -> startedAt/endedAt unknown but duration known (fact values, not guesses)
  const r4 = runs.find((r) => r.runId === 'r-0004');
  assert.equal(r4?.startedAt.state, 'unknown');
  assert.equal(r4?.observedMinutes.value, 2);
  // runs partial because of the bad lines; invalid ledger count in diagnostics
  assert.equal(project.runs.state, 'partial');
  const invalid = envelope.diagnostics.find((d) => d.code === 'ledger-invalid-lines');
  assert.equal(invalid?.count, 2);
  // budget: T-A explicit estimate known; T-B/T-C default source known; cost unknown
  const budgetA = (project.budget.value ?? []).find((b) => b.scope.taskId === 'T-A');
  assert.equal(budgetA?.softMinutes.value, 40);
  assert.equal(budgetA?.hardMinutes.value, 60);
  assert.equal(budgetA?.cost.state, 'unknown');
  assert.equal(budgetA?.tokensPlanned.state, 'unknown');
  const budgetB = (project.budget.value ?? []).find((b) => b.scope.taskId === 'T-B');
  assert.equal(budgetB?.source, 'default');
  assert.equal(budgetB?.actualMinutes.value, 10 + 2);
  // parallel batches A and B declared explicitly
  assert.deepEqual(project.currentBatchIds.value, ['A', 'B']);
  // receipts and verdicts bind different versions
  const receiptA = (project.latestReceipts.value ?? []).find((r) => r.taskId === 'T-A');
  const decision = (project.latestDecisions.value ?? []).find((d) => d.taskId === 'AUDIT-TA');
  assert.equal(receiptA?.verifiedAgainst.value, 'd1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1');
  assert.equal(decision?.outcome.value, 'ACCEPTED');
  assert.equal(decision?.verifiedAgainst.value, 'd2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2');
  // T-C receipt is unparsable -> coverage gaps, never silently missing
  assert.ok(project.latestReceipts.value && project.latestReceipts.value.length >= 2);
});
