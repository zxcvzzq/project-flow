import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildProjectStatus,
  computeSnapshotId,
  decideDocumentFreshness,
  decodeCursor,
  deriveProjectId,
  deriveWorktreeId,
  encodeCursor,
  extractDecisionEntries,
  extractOutcome,
  factKnown,
  factPartial,
  factUnknown,
  parseProvableVersionDate,
  pickLatestByVersionDate,
  renderProjectStatusText,
} from '../src/core/project-status.ts';
import type {
  ContentBlob,
  DocGitFacts,
  DocScanEntry,
  FreshnessInput,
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
    docs: [],
    gitFacts: {},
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
// PF-RUN-FACTS-01: lifecycle start/end facts, partial/conflict diagnostics,
// honest queued/observed/inferred/unknown semantics and legacy compatibility
// ---------------------------------------------------------------------------

function lifecycleEnded(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    phase: 'ended',
    at: '2026-12-02T10:01:00.000Z',
    project: 'facts-demo',
    projectKey: 'facts-clone-1234567890abcdef',
    cwd: '/tmp/facts-worktree',
    cwdId: 'facts-worktree-aaaa',
    sessionSource: 'ordinary-runner',
    sessionRef: null,
    queuedAt: '2026-12-02T10:00:00.000Z',
    startedAt: '2026-12-02T10:00:01.000Z',
    endedAt: '2026-12-02T10:01:00.000Z',
    runId: 'r-facts',
    taskId: 'T1',
    role: 'builder',
    profile: 'p',
    model: 'm',
    executor: 'e',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 59000,
    receiptPath: 'docs/engineering/tasks/交付-T1.md',
    delivered: true,
    ok: true,
    ...over,
  };
}

test('PF-RUN-FACTS-01 C2: queued/started-only rows project partial with run-partial and never guess completion or duration', () => {
  const queued = {
    schemaVersion: 1, phase: 'queued', at: '2026-12-02T10:00:00.000Z',
    project: 'facts-demo', projectKey: 'facts-clone-1234567890abcdef', cwd: '/tmp/facts-worktree',
    cwdId: 'facts-worktree-aaaa', sessionSource: 'ordinary-runner', sessionRef: null,
    queuedAt: '2026-12-02T10:00:00.000Z', runId: 'r-q', taskId: 'T1', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, receiptPath: 'docs/engineering/tasks/交付-T1.md',
  };
  const started = {
    ...queued, phase: 'started', at: '2026-12-02T10:00:01.000Z', startedAt: '2026-12-02T10:00:01.000Z', runId: 'r-s',
  };
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', [JSON.stringify(queued), JSON.stringify(started)].join('\n') + '\n')],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  const p = envelope.projects[0];
  assert.equal(p?.runs.state, 'partial');
  const partial = envelope.diagnostics.find((d) => d.code === 'run-partial');
  assert.equal(partial?.count, 2);
  const runs = p?.runs.value ?? [];
  const q = runs.find((r) => r.runId === 'r-q');
  const s = runs.find((r) => r.runId === 'r-s');
  assert.equal(q?.lifecyclePhase?.value, 'queued');
  assert.equal(q?.startSemantics?.value, 'queued');
  assert.equal(q?.startedAt.state, 'unknown');
  assert.equal(q?.endedAt.state, 'unknown');
  assert.equal(q?.durationMs?.state, 'unknown');
  assert.equal(q?.delivered.state, 'unknown');
  assert.equal(q?.delivered.value, null);
  assert.equal(q?.ok.state, 'unknown');
  assert.equal(s?.lifecyclePhase?.value, 'started');
  assert.equal(s?.startSemantics?.value, 'observed');
  assert.equal(s?.startedAt.value, '2026-12-02T10:00:01.000Z');
  assert.equal(s?.endedAt.state, 'unknown');
  assert.equal(s?.durationMs?.state, 'unknown');
  assert.equal(s?.delivered.state, 'unknown');
  assert.equal(s?.observedMinutes.state, 'unknown');
});

test('PF-RUN-FACTS-01 C2: same-key differing rows conflict and keep role ambiguity visible', () => {
  const mk = (over: Record<string, unknown> = {}) => JSON.stringify({
    schemaVersion: 1, at: '2026-12-02T10:00:00.000Z', runId: 'r-conflict', taskId: 'T1', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
    durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md', ...over,
  });
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', mk() + '\n' + mk({ role: 'auditor', exitCode: 1 }) + '\n')],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  const conflict = envelope.diagnostics.find((d) => d.code === 'run-key-conflict');
  assert.equal(conflict?.count, 1);
  const runs = envelope.projects[0]?.runs.value ?? [];
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0]?.roleCandidates?.value, ['auditor', 'builder']);
  assert.equal(runs[0]?.roleCandidates?.state, 'known');
});

test('PF-RUN-FACTS-01 C2: at of a legacy end row is the closing time; merged with an observed start it is not double-added', () => {
  const started = {
    schemaVersion: 1, phase: 'started', at: '2026-12-02T10:00:00.000Z',
    project: 'facts-demo', projectKey: 'facts-clone-1234567890abcdef', cwd: '/tmp/facts-worktree',
    cwdId: 'facts-worktree-aaaa', sessionSource: 'ordinary-runner', sessionRef: null,
    queuedAt: '2026-12-02T09:59:59.000Z', startedAt: '2026-12-02T10:00:00.000Z',
    runId: 'r-mix', taskId: 'T1', role: 'builder', profile: 'p', model: 'm', executor: 'e',
    attempt: 1, receiptPath: 'docs/engineering/tasks/交付-T1.md',
  };
  const legacyEnd = {
    schemaVersion: 1, at: '2026-12-02T10:01:00.000Z', runId: 'r-mix', taskId: 'T1', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
    // The legacy durationMs is the real 60s; at is the closing time. A buggy reader that
    // treats at as start and adds durationMs again would report endedAt 10:02:00 / 120000ms.
    durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md',
  };
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', JSON.stringify(started) + '\n' + JSON.stringify(legacyEnd) + '\n')],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  const runs = envelope.projects[0]?.runs.value ?? [];
  assert.equal(runs.length, 1, 'start + end of the same attempt merge into one attempt');
  const run = runs[0];
  assert.equal(envelope.diagnostics.find((d) => d.code === 'run-key-conflict'), undefined);
  assert.equal(run?.lifecyclePhase?.value, 'ended');
  assert.equal(run?.startSemantics?.value, 'observed');
  assert.equal(run?.startedAt.value, '2026-12-02T10:00:00.000Z');
  assert.equal(run?.endedAt.value, '2026-12-02T10:01:00.000Z');
  assert.equal(run?.durationMs?.value, 60000);
  assert.equal(run?.queuedAt?.value, '2026-12-02T09:59:59.000Z');
  assert.equal(run?.project?.value, 'facts-demo');
  assert.equal(run?.cwdId?.value, 'facts-worktree-aaaa');
  assert.equal(run?.sessionSource?.value, 'ordinary-runner');
});

test('PF-RUN-FACTS-01 repair: standalone legacy terminal at remains the end, even without a duration', () => {
  const terminal = {
    schemaVersion: 1, at: '2026-12-02T01:20:12.000Z', taskId: 'T1', runId: 'r-legacy-fixed',
    role: 'builder', profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0,
    failure: 'none', signal: '', receiptPath: 'docs/engineering/tasks/交付-T1.md',
  };
  for (const durationMs of [4000, undefined]) {
    const project = baseProject({
      ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', JSON.stringify({ ...terminal, durationMs }) + '\n')],
      ledgerMissingWorktrees: [],
    });
    const run = buildProjectStatus(scan([project])).projects[0]?.runs.value?.[0];
    assert.equal(run?.endedAt.value, terminal.at);
    assert.equal(run?.startSemantics?.value, durationMs === undefined ? 'unknown' : 'inferred');
    assert.equal(run?.startedAt.value, durationMs === undefined ? null : '2026-12-02T01:20:08.000Z');
    assert.equal(run?.durationMs?.value, durationMs ?? null);
  }
});

test('PF-RUN-FACTS-01 repair: explicit session or start disagreements do not produce observed merged duration', () => {
  const startedAt = '2026-12-02T01:20:08.000Z';
  const common = {
    schemaVersion: 1, taskId: 'T1', runId: 'r-conflict-fixed', role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, queuedAt: '2026-12-02T01:20:01.000Z',
    startedAt, sessionRef: 'synthetic-a', delivered: true,
    receiptPath: 'docs/engineering/tasks/交付-T1.md',
  };
  const end = { ...common, phase: 'ended', at: '2026-12-02T01:20:12.000Z', endedAt: '2026-12-02T01:20:12.000Z', durationMs: 4000, exitCode: 0, failure: 'none', signal: '' };
  for (const [field, value] of [['sessionRef', 'synthetic-b'], ['startedAt', '2026-12-02T01:20:02.000Z']]) {
    const start = { ...common, phase: 'started', at: startedAt, [field as string]: value };
    for (const ordered of [[start, end], [end, start]]) {
      const project = baseProject({
        ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', ordered.map((row) => JSON.stringify(row)).join('\n') + '\n')],
        ledgerMissingWorktrees: [],
      });
      const status = buildProjectStatus(scan([project]));
      const run = status.projects[0]?.runs.value?.[0];
      assert.equal(status.projects[0]?.runs.value?.length, 1);
      assert.equal(run?.endedAt.value, end.endedAt);
      assert.equal(run?.observedMinutes.state, 'conflict');
      assert.equal(run?.durationMs?.state, 'conflict');
      assert.equal(run?.delivered.state, 'conflict');
      const diag = status.diagnostics.find(({ code }) => code === 'run-key-conflict');
      assert.ok(diag?.reason.includes(String(field)) && diag.reason.includes('r-conflict-fixed'));
      assert.match(diag?.reason ?? "", /agent-runs\.jsonl:1.*agent-runs\.jsonl:2/);
    }
  }
});

test('PF-RUN-FACTS-01: an ended lifecycle row without startedAt is marked inferred from endedAt - durationMs', () => {
  const inferred = lifecycleEnded({
    runId: 'r-infer',
    queuedAt: '2026-12-02T10:00:00.000Z',
    endedAt: '2026-12-02T10:01:00.000Z',
    at: '2026-12-02T10:01:00.000Z',
    durationMs: 60000,
  });
  delete inferred.startedAt;
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', JSON.stringify(inferred) + '\n')],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  const run = envelope.projects[0]?.runs.value?.[0];
  assert.equal(run?.startSemantics?.value, 'inferred');
  assert.equal(run?.startedAt.state, 'partial');
  assert.equal(run?.startedAt.value, '2026-12-02T10:00:00.000Z');
  assert.equal(run?.endedAt.value, '2026-12-02T10:01:00.000Z');
  assert.equal(run?.durationMs?.value, 60000);
});

test('PF-RUN-FACTS-01: a lifecycle row with no usable start/end evidence stays startSemantics unknown', () => {
  const unknown = lifecycleEnded({
    runId: 'r-unknown',
    queuedAt: '2026-12-02T10:00:00.000Z',
    endedAt: 'not-a-time',
    at: '2026-12-02T10:01:00.000Z',
    durationMs: 60000,
  });
  delete unknown.startedAt;
  delete unknown.queuedAt;
  const project = baseProject({
    ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', JSON.stringify(unknown) + '\n')],
    ledgerMissingWorktrees: [],
  });
  const envelope = buildProjectStatus(scan([project]));
  const run = envelope.projects[0]?.runs.value?.[0];
  assert.equal(run?.startSemantics?.value, 'unknown');
  assert.equal(run?.startedAt.state, 'unknown');
  assert.equal(run?.endedAt.state, 'unknown');
  assert.equal(run?.durationMs?.state, 'unknown');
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
  // FOLLOWUP F1: both versions carry the same provable date (2026-11-30) -> tie: no version is
  // picked, the entry binds no sha, and a named diagnostic says why.
  assert.equal(entry?.status.state, 'conflict');
  assert.equal(entry?.status.value, null);
  assert.equal(entry?.sha256, null, 'an undecidable latest binds no version hash');
  assert.equal(entry?.conflictWith.length, 2, 'all candidate versions are listed while undecided');
  const diag = envelope.diagnostics.find((d) => d.code === 'latest-version-tie');
  assert.ok(diag, 'the tie is a named diagnostic, not only a fact state');
  assert.equal(diag?.count, 2);
  assert.match(diag?.reason ?? '', /2026-11-30/);
});

// ---------------------------------------------------------------------------
// FOLLOWUP F1 — latest is decided by provable dates, never by content hashes
// ---------------------------------------------------------------------------

test('F1 helper: front matter wins, filename token is the fallback, junk yields null', () => {
  assert.deepEqual(parseProvableVersionDate('docs/engineering/tasks/交付-T1.md', '2026-11-30'), { date: '2026-11-30', source: 'front-matter' });
  assert.deepEqual(parseProvableVersionDate('docs/engineering/tasks/交付-T1.md', '2026-12-01T08:30:00.000Z'), { date: '2026-12-01', source: 'front-matter' });
  assert.deepEqual(parseProvableVersionDate('docs/engineering/review/审查-X-2026-12-02.md', undefined), { date: '2026-12-02', source: 'file-name' });
  assert.deepEqual(parseProvableVersionDate('docs/engineering/review/审查-X-2026-12-02.md', 'HEAD'), { date: '2026-12-02', source: 'file-name' });
  assert.equal(parseProvableVersionDate('docs/engineering/tasks/交付-T1.md', ''), null);
  assert.equal(parseProvableVersionDate('docs/engineering/tasks/交付-T1.md', '2026-13-45'), null, 'invalid calendar date is not provable');
  assert.equal(parseProvableVersionDate('docs/engineering/plans/双日期-2026-11-01-2026-11-02.md', null), null, 'two different filename tokens give no single provable date');
});

test('F1 helper: pickLatestByVersionDate decides by the max date and refuses silent picks', () => {
  interface V { id: string; date: string | null }
  const get = (x: V) => (x.date === null ? null : { date: x.date, source: 'front-matter' as const });
  const single = pickLatestByVersionDate([{ id: 'a', date: null }], get);
  assert.equal(single.outcome, 'decided', 'one version: nothing to pick, no diagnostic');
  assert.equal(single.primary?.id, 'a');
  const decided = pickLatestByVersionDate([{ id: 'a', date: '2026-11-30' }, { id: 'b', date: '2026-12-01' }], get);
  assert.equal(decided.outcome, 'decided');
  assert.equal(decided.primary?.id, 'b');
  const tie = pickLatestByVersionDate([{ id: 'a', date: '2026-12-01' }, { id: 'b', date: '2026-12-01' }], get);
  assert.equal(tie.outcome, 'tie');
  assert.equal(tie.primary, null);
  assert.match(tie.reason ?? '', /2026-12-01/);
  const undated = pickLatestByVersionDate([{ id: 'a', date: '2026-12-01' }, { id: 'b', date: null }], get);
  assert.equal(undated.outcome, 'undated', 'a version with no date makes the whole set incomparable');
  assert.equal(undated.primary, null);
});

test('F1 latest: the newest provable date wins over content-hash order (cross-order fixture)', () => {
  const oldText = readFileSync(join(FIXTURES, 'cross-order', 'OLD.md'), 'utf8');
  const newText = readFileSync(join(FIXTURES, 'cross-order', 'NEW.md'), 'utf8');
  const relPath = 'docs/engineering/tasks/交付-CROSS.md';
  assert.ok(sha(oldText) < sha(newText), 'fixture lock: hash order is opposite to the date order');
  const project = baseProject({
    receipts: [blob(relPath, oldText, ['wt-a']), blob(relPath, newText, ['wt-b'])],
    worktrees: [
      { worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc', ref: 'main', gitError: null },
      { worktreeId: 'wt-b', path: '/tmp/demo-wt2', relPath: 'demo-wt2', head: 'def', ref: 'feat', gitError: null },
    ],
  });
  const envelope = buildProjectStatus(scan([project]));
  const entry = envelope.projects[0]?.latestReceipts.value?.find((r) => r.taskId === 'CROSS');
  assert.equal(entry?.sha256, sha(newText), 'latest binds the 2026-12-01 version, not the hash-min one');
  assert.equal(entry?.status.value, 'DONE', 'the date winner carries its own status');
  assert.equal(entry?.status.state, 'known', 'a date-decidable latest is known, not conflict');
  assert.deepEqual(entry?.conflictWith, [sha(oldText).slice(0, 7)]);
  assert.equal(envelope.projects[0]?.latestReceipts.state, 'known');
  assert.ok(!envelope.diagnostics.some((d) => d.code.startsWith('latest-version')), 'a decided pick emits no latest diagnostic');
});

test('F1 latest: verdict entries follow the same date rule (audit F2 f3 counterexample)', () => {
  const mkAudit = (lv: string, outcome: string, marker: string) => blob(
    'docs/engineering/tasks/交付-AUDIT-T1.md',
    [
      '---', 'title: 审核-T1', 'doc_type: delivery_receipt', 'status: AUDITED', 'owner: a',
      'last_verified: ' + lv, 'verified_against: abc123', '---', '', '## 结论', '',
      outcome + ' — ' + marker, '',
    ].join('\n'),
    ['wt-a'],
  );
  const main = mkAudit('2026-11-30', 'CHANGES_REQUESTED', 'main-version');
  const side = { ...mkAudit('2026-12-01', 'ACCEPTED', 'side-version'), worktreeIds: ['wt-b'] };
  const project = baseProject({
    receipts: [main, side],
    worktrees: [
      { worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc', ref: 'main', gitError: null },
      { worktreeId: 'wt-b', path: '/tmp/demo-wt2', relPath: 'demo-wt2', head: 'def', ref: 'feat', gitError: null },
    ],
  });
  const envelope = buildProjectStatus(scan([project]));
  const decision = (envelope.projects[0]?.latestDecisions.value ?? []).find((d) => d.taskId === 'AUDIT-T1');
  assert.equal(decision?.outcome.value, 'ACCEPTED', 'the side verdict (2026-12-01) is the latest, not the hash order');
  assert.equal(decision?.sha256, side.sha256);
  assert.equal(decision?.eventTime.value, '2026-12-01');
});

test('F1 latest: undecidable verdicts become conflict/unknown entries without a binding', () => {
  const mkAudit = (marker: string) => blob(
    'docs/engineering/tasks/交付-AUDIT-T2.md',
    [
      '---', 'title: 审核-T2', 'doc_type: delivery_receipt', 'status: AUDITED', 'owner: a',
      'last_verified: 2026-12-01', 'verified_against: abc123', '---', '', '## 结论', '',
      (marker === 'x' ? 'ACCEPTED' : 'CHANGES_REQUESTED') + ' — ' + marker, '',
    ].join('\n'),
    ['wt-a'],
  );
  const a = mkAudit('x');
  const b = { ...mkAudit('y'), sha256: 'abab' + a.sha256.slice(4), worktreeIds: ['wt-b'] };
  const project = baseProject({
    receipts: [a, b],
    worktrees: [
      { worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc', ref: 'main', gitError: null },
      { worktreeId: 'wt-b', path: '/tmp/demo-wt2', relPath: 'demo-wt2', head: 'def', ref: 'feat', gitError: null },
    ],
  });
  const envelope = buildProjectStatus(scan([project]));
  const decision = (envelope.projects[0]?.latestDecisions.value ?? []).find((d) => d.taskId === 'AUDIT-T2');
  assert.ok(decision, 'versions carrying verdict tokens still project as one entry');
  assert.equal(decision?.outcome.state, 'conflict');
  assert.equal(decision?.outcome.value, null);
  assert.equal(decision?.sha256, null);
  assert.ok(!(decision?.path ?? '').includes(':'), 'no verdict line is attributed while the latest is undecided');
});

test('F1 latest: a missing provable date yields unknown plus a named diagnostic', () => {
  const dated = blob('docs/engineering/tasks/交付-T2.md', [
    '---', 'title: t', 'doc_type: delivery_receipt', 'status: DONE', 'owner: o',
    'last_verified: 2026-11-30', 'verified_against: abc123', '---', '', '# r',
  ].join('\n'), ['wt-a']);
  const undated = blob('docs/engineering/tasks/交付-T2.md', [
    '---', 'title: t', 'doc_type: delivery_receipt', 'status: READY_FOR_REVIEW', 'owner: o',
    'verified_against: abc999', '---', '', '# r2',
  ].join('\n'), ['wt-b']);
  const project = baseProject({
    receipts: [dated, undated],
    worktrees: [
      { worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc', ref: 'main', gitError: null },
      { worktreeId: 'wt-b', path: '/tmp/demo-wt2', relPath: 'demo-wt2', head: 'def', ref: 'feat', gitError: null },
    ],
  });
  const envelope = buildProjectStatus(scan([project]));
  const entry = envelope.projects[0]?.latestReceipts.value?.find((r) => r.taskId === 'T2');
  assert.equal(entry?.status.state, 'unknown', 'comparable-with-nothing is unknown, not a silent pick');
  assert.equal(entry?.sha256, null);
  const diag = envelope.diagnostics.find((d) => d.code === 'latest-version-undated');
  assert.ok(diag);
  assert.equal(diag?.count, 2);
});

test('F1 latest: the filename date token is the fallback and still ties when shared', () => {
  const mk = (status: string) => blob(
    'docs/engineering/tasks/交付-T3-2026-12-01.md',
    [
      '---', 'title: t', 'doc_type: delivery_receipt', 'status: ' + status, 'owner: o',
      'verified_against: abc123', '---', '', '# r',
    ].join('\n'),
    ['wt-a'],
  );
  const project = baseProject({
    receipts: [mk('DONE'), { ...mk('READY_FOR_REVIEW'), sha256: 'cdcd' + mk('DONE').sha256.slice(4), worktreeIds: ['wt-b'] }],
    worktrees: [
      { worktreeId: 'wt-a', path: '/tmp/demo', relPath: 'demo', head: 'abc', ref: 'main', gitError: null },
      { worktreeId: 'wt-b', path: '/tmp/demo-wt2', relPath: 'demo-wt2', head: 'def', ref: 'feat', gitError: null },
    ],
  });
  const envelope = buildProjectStatus(scan([project]));
  // both versions fall back to the SAME filename token 2026-12-01 -> tie (not "undated")
  const tieDiag = envelope.diagnostics.find((d) => d.code === 'latest-version-tie');
  assert.ok(tieDiag, 'the filename fallback supplied a comparable date for both versions');
  assert.match(tieDiag?.reason ?? '', /2026-12-01/);
  assert.ok(!envelope.diagnostics.some((d) => d.code === 'latest-version-undated'));
  const entry = envelope.projects[0]?.latestReceipts.value?.find((r) => r.taskId === 'T3-2026-12-01');
  assert.equal(entry?.status.state, 'conflict');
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
    docs: (
      [['plans', 'docs/engineering/plans/PLAN-REF.md'],
       ['review', 'docs/engineering/review/REVIEW-OLD.md'],
       ['architecture', 'docs/architecture/ARCH-NOTE.md']] as Array<[DocScanEntry['category'], string]>
    ).map(([category, relPath]): DocScanEntry => {
      const text = read(relPath);
      return { category, relPath, text, sha256: sha(text), worktreeIds: ['wt-golden'], notRead: null };
    }).concat([
      {
        category: 'evidence',
        relPath: 'docs/engineering/evidence/summary-case.json',
        text: null,
        sha256: null,
        worktreeIds: ['wt-golden'],
        notRead: 'evidence content is summarized, not opened',
      },
      // FOLLOWUP F3: evidence/<TASK>/*.md joins documents[] via the one-level recursion
      // (metadata-only, same notRead reason, path-derived ids). The workspace fixture now
      // carries the matching files, including a same-basename pair across depths.
      {
        category: 'evidence',
        relPath: 'docs/engineering/evidence/child-note.md',
        text: null,
        sha256: null,
        worktreeIds: ['wt-golden'],
        notRead: 'evidence content is summarized, not opened',
      },
      {
        category: 'evidence',
        relPath: 'docs/engineering/evidence/d-evidence/child-note.md',
        text: null,
        sha256: null,
        worktreeIds: ['wt-golden'],
        notRead: 'evidence content is summarized, not opened',
      },
      {
        category: 'evidence',
        relPath: 'docs/engineering/evidence/d-evidence/second.md',
        text: null,
        sha256: null,
        worktreeIds: ['wt-golden'],
        notRead: 'evidence content is summarized, not opened',
      },
    ] as DocScanEntry[]),
    gitFacts: goldenGitFacts(),
  };
}

const GOLDEN_HEAD = '5cb766c0000000000000000000000000000000ab';
const GOLDEN_D1 = 'd1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1';
const GOLDEN_D2 = 'd2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2';

function goldenFacts(relPath: string, over: Partial<DocGitFacts>): DocGitFacts {
  return {
    targetHead: GOLDEN_HEAD,
    docCommit: GOLDEN_HEAD,
    docBlob: 'blob-' + relPath.length,
    dirty: false,
    untracked: false,
    verifiedCommit: null,
    blobAtVerified: null,
    ancestorOfTarget: null,
    scopeUnchanged: null,
    existsAtVerified: null,
    shallow: false,
    available: true,
    ...over,
  };
}

/**
 * Synthetic read-only git facts matching the fixture front matter: the delivery receipt is bound
 * to d1d1..., the audit verdict to d2d2..., the architecture note to HEAD itself, the review is
 * superseded and the plan's declared scope is unchanged. Injected here so the golden envelope is
 * byte-stable without a real git repository in the fixture.
 */
function goldenGitFacts(): Record<string, DocGitFacts> {
  const NUL = String.fromCharCode(0);
  const key = (relPath: string): string => 'wt-golden' + NUL + relPath;
  const facts: Record<string, DocGitFacts> = {};
  const current = (relPath: string, verified: string, blob: string): DocGitFacts => goldenFacts(relPath, {
    verifiedCommit: verified,
    blobAtVerified: blob,
    ancestorOfTarget: true,
    scopeUnchanged: true,
    existsAtVerified: true,
    docBlob: blob,
  });
  for (const id of ['T-A', 'T-B', 'T-C']) {
    facts[key('docs/engineering/tasks/' + id + '.task.json')] = goldenFacts('docs/engineering/tasks/' + id + '.task.json', {});
  }
  facts[key('docs/engineering/tasks/交付-T-A.md')] = current('docs/engineering/tasks/交付-T-A.md', GOLDEN_D1, 'blob-receipt-ta-v1');
  facts[key('docs/engineering/tasks/交付-T-C.md')] = goldenFacts('docs/engineering/tasks/交付-T-C.md', {});
  facts[key('docs/engineering/tasks/交付-AUDIT-TA.md')] = current('docs/engineering/tasks/交付-AUDIT-TA.md', GOLDEN_D2, 'blob-audit-ta-v1');
  facts[key('docs/engineering/plans/PLAN-REF.md')] = current('docs/engineering/plans/PLAN-REF.md', GOLDEN_D1, 'blob-plan-ref');
  facts[key('docs/engineering/review/REVIEW-OLD.md')] = current('docs/engineering/review/REVIEW-OLD.md', GOLDEN_D1, 'blob-review-old');
  facts[key('docs/architecture/ARCH-NOTE.md')] = current('docs/architecture/ARCH-NOTE.md', GOLDEN_HEAD, 'blob-arch-note');
  facts[key('docs/engineering/evidence/summary-case.json')] = goldenFacts('docs/engineering/evidence/summary-case.json', {});
  facts[key('docs/engineering/evidence/child-note.md')] = goldenFacts('docs/engineering/evidence/child-note.md', {});
  facts[key('docs/engineering/evidence/d-evidence/child-note.md')] = goldenFacts('docs/engineering/evidence/d-evidence/child-note.md', {});
  facts[key('docs/engineering/evidence/d-evidence/second.md')] = goldenFacts('docs/engineering/evidence/d-evidence/second.md', {});
  return facts;
}

test('golden: legacy timing amendments are confined to timing facts and the snapshot ID', () => {
  const envelope = buildProjectStatus(scan([goldenInput()]));
  const before = JSON.parse(readFileSync(join(FIXTURES, 'golden.json'), 'utf8')) as typeof envelope;
  const corrected = new Map<string, readonly [string | null, string | null, number]>([
    ['r-0001:1', ['2026-11-29T07:29:30.000Z', '2026-11-29T08:00:00.000Z', 1830000]],
    ['r-0002:1', ['2026-11-29T08:50:00.000Z', '2026-11-29T09:00:00.000Z', 600000]],
    ['r-0003:1', ['2026-11-29T09:55:00.000Z', '2026-11-29T10:00:00.000Z', 300000]],
    ['r-0003:2', ['2026-11-29T10:53:00.000Z', '2026-11-29T11:00:00.000Z', 420000]],
    ['r-0004:1', [null, null, 120000]],
  ]);
  const runs = before.projects[0]?.runs.value ?? [];
  assert.equal(runs.length, corrected.size);
  for (const run of runs) {
    const key = run.runId + ':' + run.attempt;
    const row = corrected.get(key);
    assert.ok(row, key);
    const [start, end, duration] = row;
    run.startedAt = start === null
      ? { ...run.startedAt, value: null, state: 'unknown', reason: 'no observed or inferable start timestamp' }
      : { ...run.startedAt, value: start, state: 'partial', reason: 'inferred from endedAt - durationMs (start not observed)' };
    run.endedAt = end === null
      ? { ...run.endedAt, value: null, state: 'unknown', reason: 'no parseable end event; end is unknown (duration is never stacked onto at)' }
      : { ...run.endedAt, value: end };
    run.durationMs = { value: duration, state: 'known', reason: null, evidenceIds: run.evidenceIds };
    run.startSemantics = { value: start === null ? 'unknown' : 'inferred', state: 'known', reason: null, evidenceIds: run.evidenceIds };
  }
  before.snapshotId = 'ff57f24dcbbb37c6';
  assert.equal(JSON.stringify(envelope), JSON.stringify(before));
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
  // documents[] over the fixed git fixture: current / expired / unknown all present (M2)
  const byPath = new Map(project.documents.map((d) => [d.relPath, d]));
  assert.equal(byPath.get('docs/engineering/plans/PLAN-REF.md')?.freshness.value, 'current');
  assert.equal(byPath.get('docs/engineering/review/REVIEW-OLD.md')?.freshness.value, 'expired');
  assert.equal(byPath.get('docs/engineering/evidence/summary-case.json')?.freshness.state, 'unknown', 'undecidable freshness reports state=unknown (F2 shape)');
  assert.equal(byPath.get('docs/engineering/evidence/summary-case.json')?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
  assert.match(String(byPath.get('docs/engineering/evidence/summary-case.json')?.reason ?? ''), /summarized/);
  // FOLLOWUP F3: one-level recursion entries project with stable, path-derived ids
  const subNote = byPath.get('docs/engineering/evidence/d-evidence/child-note.md');
  assert.ok(subNote, 'evidence/<TASK>/*.md enters documents[]');
  assert.equal(subNote?.category, 'evidence');
  assert.equal(subNote?.freshness.state, 'unknown', 'summary-only entries are never a silent current (F2 shape)');
  assert.equal(subNote?.freshness.value, null, 'undecidable summary entries carry no value (F2 shape)');
  assert.match(String(subNote?.freshness.reason ?? ''), /summarized/);
  const topNote = byPath.get('docs/engineering/evidence/child-note.md');
  assert.ok(topNote);
  assert.notEqual(topNote?.docId, subNote?.docId, 'a same-basename file at two depths keeps distinct ids');
  const secondNote = byPath.get('docs/engineering/evidence/d-evidence/second.md');
  assert.ok(secondNote);
  assert.equal(
    secondNote?.docId,
    'doc-' + sha('docs/engineering/evidence/d-evidence/second.md#evidence content is summarized, not opened').slice(0, 10),
    'ids are path-derived and stable, not hash-order dependent',
  );
  assert.equal(new Set(project.documents.map((d) => d.docId)).size, project.documents.length, 'doc ids never duplicate');
  assert.equal(byPath.get('docs/architecture/ARCH-NOTE.md')?.category, 'architecture');
  const recA = byPath.get('docs/engineering/tasks/交付-T-A.md');
  assert.equal(recA?.docBlob, 'blob-receipt-ta-v1');
  assert.equal(recA?.docCommit, GOLDEN_HEAD);
  assert.equal(recA?.targetHead, GOLDEN_HEAD);
  assert.equal(recA?.batchId, 'A');
  assert.equal(recA?.taskId, 'T-A');
  // receipt and verdict bind their OWN verifiedAgainst commit/blob (M3)
  const boundReceiptA = (project.latestReceipts.value ?? []).find((r) => r.taskId === 'T-A');
  assert.equal(boundReceiptA?.verifiedCommit, GOLDEN_D1);
  assert.equal(boundReceiptA?.verifiedBlob, 'blob-receipt-ta-v1');
  const auditDecision = (project.latestDecisions.value ?? []).find((d) => d.taskId === 'AUDIT-TA');
  assert.equal(auditDecision?.verifiedCommit, GOLDEN_D2);
  assert.equal(auditDecision?.verifiedBlob, 'blob-audit-ta-v1');
});

// ---------------------------------------------------------------------------
// documents[] — freshness state machine (shared pure function, L-002)
// ---------------------------------------------------------------------------

function fFacts(over: Partial<DocGitFacts> = {}): DocGitFacts {
  return {
    targetHead: 'h'.repeat(40),
    docCommit: 'h'.repeat(40),
    docBlob: 'b1',
    dirty: false,
    untracked: false,
    blobAtVerified: 'b1',
    verifiedCommit: 'h'.repeat(40),
    ancestorOfTarget: true,
    scopeUnchanged: true,
    existsAtVerified: true,
    shallow: false,
    available: true,
    ...over,
  };
}

function fInput(over: Partial<FreshnessInput> = {}): FreshnessInput {
  return {
    contentRead: true,
    notReadReason: null,
    hasFrontMatter: true,
    superseded: false,
    verifiedDeclared: true,
    declaredScope: true,
    replacementBinding: false,
    facts: fFacts(),
    ...over,
  };
}

test('freshness: verified-equal, ancestor-with-unchanged-scope and self-scope unchanged are all current', () => {
  assert.equal(decideDocumentFreshness(fInput()).freshness, 'current');
  assert.equal(decideDocumentFreshness(fInput({ declaredScope: false })).freshness, 'current');
  // HEAD advanced only (still ancestor, scope unchanged) — must NOT be expired
  assert.equal(decideDocumentFreshness(fInput({ facts: fFacts({ docCommit: 'c'.repeat(40) }) })).freshness, 'current');
});

test('freshness: superseded wins over position; changed scope without replacement is expired', () => {
  assert.equal(decideDocumentFreshness(fInput({ superseded: true })).freshness, 'expired');
  assert.equal(decideDocumentFreshness(fInput({ facts: fFacts({ scopeUnchanged: false }) })).freshness, 'expired');
  // changed scope but a newer version carries the binding: unknown, not expired
  const replaced = decideDocumentFreshness(fInput({ facts: fFacts({ scopeUnchanged: false }), replacementBinding: true }));
  assert.equal(replaced.freshness, 'unknown');
  assert.match(replaced.reason ?? '', /newer version/);
});

test('freshness: missing front matter, missing scope, missing object, shallow and dirty all land in unknown with a reason', () => {
  const noFm = decideDocumentFreshness(fInput({ hasFrontMatter: false }));
  assert.equal(noFm.freshness, 'unknown');
  assert.match(noFm.reason ?? '', /front matter/);
  const noScope = decideDocumentFreshness(fInput({ verifiedDeclared: false }));
  assert.equal(noScope.freshness, 'unknown');
  assert.match(noScope.reason ?? '', /verified_against/);
  const noObject = decideDocumentFreshness(fInput({ facts: fFacts({ verifiedCommit: null, shallow: true }) }));
  assert.equal(noObject.freshness, 'unknown');
  assert.match(noObject.reason ?? '', /resolv|object/i);
  assert.match(noObject.reason ?? '', /shallow/);
  const dirty = decideDocumentFreshness(fInput({ facts: fFacts({ dirty: true }) }));
  assert.equal(dirty.freshness, 'unknown');
  assert.match(dirty.reason ?? '', /uncommitted/);
  const diverged = decideDocumentFreshness(fInput({ facts: fFacts({ ancestorOfTarget: false }) }));
  assert.equal(diverged.freshness, 'unknown');
  assert.match(diverged.reason ?? '', /ancestor/);
  const selfMissing = decideDocumentFreshness(fInput({ declaredScope: false, facts: fFacts({ existsAtVerified: false }) }));
  assert.equal(selfMissing.freshness, 'unknown');
  const notRead = decideDocumentFreshness(fInput({ contentRead: false, notReadReason: 'file exceeds the read cap' }));
  assert.equal(notRead.freshness, 'unknown');
  assert.match(notRead.reason ?? '', /read cap/);
  const noGit = decideDocumentFreshness(fInput({ facts: null }));
  assert.equal(noGit.freshness, 'unknown');
});

test('F4 freshness: a status-capped worktree (statusTruncated) is conservatively unknown', () => {
  // FOLLOWUP F4: when the git status output exceeded the line cap the command layer cannot
  // observe dirty/untracked; facts stay "available" but the projection must never read that
  // as clean/current.
  const v = decideDocumentFreshness(fInput({ facts: fFacts({ statusTruncated: true }) }));
  assert.equal(v.freshness, 'unknown');
  assert.match(v.reason ?? '', /status|cap|not observable/i);
  // and only when the flag is set — an uncapped worktree keeps deciding normally
  assert.equal(decideDocumentFreshness(fInput({ facts: fFacts({ statusTruncated: false }) })).freshness, 'current');
});

// ---------------------------------------------------------------------------
// documents[] projection
// ---------------------------------------------------------------------------

function mdDoc(relPath: string, verifiedAgainst: string, extra: string[] = []): DocScanEntry {
  const text = [
    '---', 'title: doc ' + relPath, 'doc_type: plan', 'status: ACTIVE', 'owner: o',
    'last_verified: 2026-11-30', 'verified_against: ' + verifiedAgainst, ...extra, '---', '', '# body', '',
  ].join('\n');
  return { category: 'plans', relPath, text, sha256: sha(text), worktreeIds: ['wt-a'], notRead: null };
}

const HEAD = 'h'.repeat(40);

function docFacts(over: Partial<DocGitFacts> = {}): DocGitFacts {
  return {
    targetHead: HEAD,
    docCommit: HEAD,
    docBlob: 'blob-head',
    dirty: false,
    untracked: false,
    verifiedCommit: HEAD,
    blobAtVerified: 'blob-verified',
    ancestorOfTarget: true,
    scopeUnchanged: true,
    existsAtVerified: true,
    shallow: false,
    available: true,
    ...over,
  };
}

test('documents[]: five categories project with ids, facts and evidence references', () => {
  const plan = mdDoc('docs/engineering/plans/P1.md', HEAD, ['applies_to: src/a.ts']);
  const old = mdDoc('docs/engineering/plans/P2.md', HEAD);
  const sup: DocScanEntry = { ...old, text: old.text!.replace('status: ACTIVE', 'status: SUPERSEDED') };
  sup.sha256 = sha(sup.text!);
  const pkg = blob('docs/engineering/tasks/T1.task.json', JSON.stringify({ id: 'T1', batch_id: 'B1', criteria: [{ id: 'C1' }], repo: { head: HEAD }, allowed_paths: ['src/a.ts'] }));
  const tick = String.fromCharCode(96);
  const rec = blob('docs/engineering/tasks/交付-T1.md', [
    '---', 'title: r', 'doc_type: delivery_receipt', 'status: DONE', 'owner: o',
    'last_verified: 2026-11-30', 'verified_against: ' + HEAD, '---', '', '## 变更文件', '',
    '- ' + tick + 'src/a.ts' + tick, '',
  ].join('\n'));
  const ev: DocScanEntry = { category: 'evidence', relPath: 'docs/engineering/evidence/c.json', text: null, sha256: null, worktreeIds: ['wt-a'], notRead: 'evidence is summarized' };
  const nul = String.fromCharCode(0);
  const facts: Record<string, DocGitFacts> = {};
  for (const rp of [plan.relPath, sup.relPath, pkg.relPath, rec.relPath, ev.relPath]) {
    facts['wt-a' + nul + rp] = docFacts();
  }
  const envelope = buildProjectStatus(scan([baseProject({
    taskPackages: [pkg], receipts: [rec], docs: [plan, sup, ev], gitFacts: facts,
  })]));
  const docs = envelope.projects[0]!.documents;
  assert.equal(docs.length, 5);
  const byPath = new Map(docs.map((d) => [d.relPath, d]));
  assert.equal(byPath.get(plan.relPath)!.freshness.value, 'current');
  assert.equal(byPath.get(plan.relPath)!.freshness.state, 'known');
  assert.equal(byPath.get(sup.relPath)!.freshness.value, 'expired');
  assert.equal(byPath.get(sup.relPath)!.freshness.state, 'known', 'expired stays a decided known value, never downgraded (F2 red line)');
  assert.equal(byPath.get(sup.relPath)!.originalStatus, 'SUPERSEDED');
  assert.equal(byPath.get(plan.relPath)!.title, 'doc ' + plan.relPath);
  const pkgDoc = byPath.get(pkg.relPath)!;
  assert.equal(pkgDoc.category, 'tasks');
  assert.equal(pkgDoc.taskId, 'T1');
  assert.equal(pkgDoc.batchId, 'B1');
  assert.equal(pkgDoc.freshness.value, 'current', 'task package: repo.head + allowed_paths scope');
  const recDoc = byPath.get(rec.relPath)!;
  assert.equal(recDoc.freshness.value, 'current');
  assert.equal(recDoc.taskId, 'T1');
  assert.ok(recDoc.locator!.includes('#sec=变更文件'));
  assert.equal(recDoc.docBlob, 'blob-head');
  assert.equal(recDoc.targetHead, HEAD);
  const evDoc = byPath.get(ev.relPath)!;
  assert.equal(evDoc.freshness.state, 'unknown', 'undecidable freshness reports state=unknown (F2 shape)');
  assert.equal(evDoc.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
  assert.match(evDoc.reason ?? '', /summarized/);
  assert.equal(new Set(docs.map((d) => d.docId)).size, 5);
  const evIds = new Set(envelope.evidence.map((e) => e.id));
  for (const d of docs) {
    assert.ok(d.evidenceIds.length > 0);
    for (const id of d.evidenceIds) assert.ok(evIds.has(id), 'dangling evidence id');
  }
});

test('documents[]: two versions of one path coexist; broken front matter is a diagnostic not a dropped doc', () => {
  const nul = String.fromCharCode(0);
  const mkRec = (status: string, wt: string) => {
    const text = [
      '---', 'title: ' + status, 'doc_type: delivery_receipt', 'status: ' + status, 'owner: o',
      'last_verified: 2026-11-30', 'verified_against: ' + HEAD, '---', '', '## 变更文件', '', '- x', '',
    ].join('\n');
    return { ...blob('docs/engineering/tasks/交付-T1.md', text), worktreeIds: [wt] };
  };
  const brokenText = '---\ntitle: unclosed\n';
  const broken: DocScanEntry = { category: 'plans', relPath: 'docs/engineering/plans/B.md', text: brokenText, sha256: sha(brokenText), worktreeIds: ['wt-a'], notRead: null };
  const facts: Record<string, DocGitFacts> = {};
  const rp = 'docs/engineering/tasks/交付-T1.md';
  facts['wt-a' + nul + rp] = docFacts();
  facts['wt-b' + nul + rp] = docFacts();
  facts['wt-a' + nul + broken.relPath] = docFacts();
  const envelope = buildProjectStatus(scan([baseProject({
    receipts: [mkRec('DONE', 'wt-a'), mkRec('READY_FOR_REVIEW', 'wt-b')],
    docs: [broken], gitFacts: facts,
  })]));
  const versions = envelope.projects[0]!.documents.filter((d) => d.relPath === rp);
  assert.equal(versions.length, 2);
  assert.equal(new Set(versions.map((v) => v.docId)).size, 2);
  const brokenDoc = envelope.projects[0]!.documents.find((d) => d.relPath === broken.relPath)!;
  assert.equal(brokenDoc.freshness.state, 'unknown', 'undecidable freshness reports state=unknown (F2 shape)');
  assert.equal(brokenDoc.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
  assert.match(brokenDoc.reason ?? '', /front matter/);
  assert.ok(envelope.diagnostics.some((d) => d.code === 'doc-frontmatter-invalid'));
});

test('render: the documents line counts the same freshness states as the JSON (L-001)', () => {
  const nul = String.fromCharCode(0);
  const plan = mdDoc('docs/engineering/plans/P1.md', HEAD, ['applies_to: src/a.ts']);
  const ev: DocScanEntry = { category: 'evidence', relPath: 'docs/engineering/evidence/c.json', text: null, sha256: null, worktreeIds: ['wt-a'], notRead: 'file exceeds the read cap' };
  const facts: Record<string, DocGitFacts> = {};
  facts['wt-a' + nul + plan.relPath] = docFacts();
  facts['wt-a' + nul + ev.relPath] = docFacts();
  const envelope = buildProjectStatus(scan([baseProject({ docs: [plan, ev], gitFacts: facts })]));
  const text = renderProjectStatusText(envelope);
  assert.match(text, /documents: 2 \(current 1 \/ expired 0 \/ unknown 1\)/);
});
