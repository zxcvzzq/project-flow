#!/usr/bin/env node
/**
 * PF-OBS-01A4V fixture generator (evidence artifact, single writer: builder sub-session).
 *
 * Builds six static-preview scenarios by feeding synthetic ProjectInput objects into the FROZEN
 * pure projector `buildProjectStatus` from src/core/project-status.ts (read-only import; nothing
 * under src/** is modified). Because the real projector produces every envelope, the fixtures are
 * contract-faithful by construction: field sets, fact states, diagnostics codes and snapshotIds
 * (content hash, asOf/observedAt stripped) all come from the same code the CLI/MCP emit.
 *
 * The bad-doc scenario then injects ONE declared corruption (a dangling evidenceId) and recomputes
 * the snapshotId with the exported `computeSnapshotId` so the envelope stays self-consistent.
 *
 * Deterministic: fixed asOf strings, fixed texts, no clock, no fs reads beyond the module graph.
 * Regenerate with:
 *   node docs/engineering/evidence/PF-OBS-01A4V/generate-fixtures.mjs \
 *     > docs/engineering/plans/PF-OBS-01A4V/fixtures.json
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  buildProjectStatus,
  computeSnapshotId,
  STATUS_SCAN_CAPS,
} from '../../../../src/core/project-status.ts';

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

// ---------------------------------------------------------------------------
// Input builders (shape mirrors src/core/project-status.ts ProjectInput)
// ---------------------------------------------------------------------------

function taskPackageText(id, { batchId, role, title, estimate }) {
  const pkg = {
    id,
    title: title ?? `合成任务 ${id}`,
    role,
    reviewer: 'lead',
    risk: 'L2',
    criteria: [{ id: 'C1', statement: '合成判据：仅用于静态预演展示。', evidence: `docs/engineering/evidence/${id}/C1.md` }],
    allowed_paths: ['docs/engineering/**'],
  };
  if (batchId !== undefined) pkg.batch_id = batchId;
  if (estimate !== undefined) pkg.estimate = estimate;
  return JSON.stringify(pkg, null, 2) + '\n';
}

function receiptText(taskId, { status, owner, lastVerified, verifiedAgainst, review, decision, verdict }) {
  const lines = [
    '---',
    `title: 交付-${taskId}`,
    'doc_type: delivery_receipt',
    `status: ${status}`,
    `owner: ${owner}`,
    `last_verified: ${lastVerified}`,
    `verified_against: ${verifiedAgainst}`,
    '---',
    '',
    `# 交付-${taskId}（合成样例）`,
    '',
    '## 需要人工复核',
    review,
    '',
    '## 需要决定',
    decision,
  ];
  if (verdict !== undefined) {
    lines.push('', '## 裁决标记', '', verdict);
  }
  return lines.join('\n') + '\n';
}

function ledgerLine(o) {
  return JSON.stringify({
    schemaVersion: 1,
    at: o.at,
    runId: o.runId,
    taskId: o.taskId,
    role: o.role,
    profile: o.profile,
    model: o.model,
    ...(o.modelName !== undefined ? { modelName: o.modelName } : {}),
    ...(o.agent !== undefined ? { agent: o.agent } : {}),
    ...(o.effort !== undefined ? { effort: o.effort } : {}),
    executor: o.executor ?? 'node fake',
    attempt: o.attempt,
    exitCode: o.exitCode,
    failure: o.failure ?? 'none',
    signal: o.signal ?? '',
    durationMs: o.durationMs,
    receiptPath: o.receiptPath,
    ...(o.delivered !== undefined ? { delivered: o.delivered } : {}),
    ...(o.ok !== undefined ? { ok: o.ok } : {}),
    ...(o.deliveryFailure !== undefined ? { deliveryFailure: o.deliveryFailure } : {}),
  });
}

function blob(relPath, text, worktreeIds) {
  return { relPath, sha256: sha256(text), text, worktreeIds };
}

function input(o) {
  return {
    projectId: o.projectId,
    name: o.name,
    config: o.config ?? { project: o.name },
    configError: o.configError ?? null,
    configBlob: o.configBlob ?? { relPath: '.flow.json', sha256: sha256(`synthetic-config:${o.projectId}`) },
    primaryWorktreeId: o.worktrees[0].worktreeId,
    worktrees: o.worktrees,
    taskPackages: o.taskPackages ?? [],
    receipts: o.receipts ?? [],
    ledgers: o.ledgers ?? [],
    ledgerMissingWorktrees: o.ledgerMissingWorktrees ?? [],
    ledgerReceiptPresence: o.ledgerReceiptPresence ?? {},
    unreadableDirs: o.unreadableDirs ?? [],
    oversizedFiles: o.oversizedFiles ?? [],
    dirsComplete: o.dirsComplete ?? true,
  };
}

function wt(worktreeId, relPath, head, ref, gitError = null) {
  return { worktreeId, path: `/fixture/workspace/${relPath}`, relPath, head, ref, gitError };
}

// ---------------------------------------------------------------------------
// Scenario 1 · normal — 批次/进度/run/预算/阻塞/回执/裁决全景
// ---------------------------------------------------------------------------

function scanNormal() {
  const t1 = taskPackageText('T1', {
    batchId: 'B1',
    role: 'builder',
    title: '合成：批次 B1 交付任务',
    estimate: {
      minutes: 40, extensionMinutes: 20, confidence: 'high',
      basis: '合成样例：单任务静态预演', source: 'package',
      agent: 'claude', calls: 1, tokens: null,
    },
  });
  const t2 = taskPackageText('T2', { batchId: 'B1', role: 'builder', title: '合成：批次 B1 替补任务' });
  const t3 = taskPackageText('T3', {
    batchId: 'B2',
    role: 'builder',
    title: '合成：批次 B2 进行中任务',
    estimate: { minutes: 25, extensionMinutes: 10, confidence: 'medium', basis: '合成样例', fallback: ['alt-profile'] },
  });
  const t4 = taskPackageText('T4', { batchId: 'B2', role: 'auditor', title: '合成：批次 B2 只读复核任务' });
  const rT1 = receiptText('T1', {
    status: 'DONE_WITH_UNVERIFIED', owner: 'builder', lastVerified: '2026-12-02',
    verifiedAgainst: 'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1',
    review: '- 确认预算口径是否按批聚合（合成示例）。',
    decision: '- needs: lead\n- blocking: false\n- question: 合成示例问题一\n- options: 甲/乙\n- recommendation: 甲\n- consequence: 影响展示口径',
  });
  const rT2 = receiptText('T2', {
    status: 'DONE_WITH_UNVERIFIED', owner: 'builder', lastVerified: '2026-12-02',
    verifiedAgainst: 'b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2',
    review: '无', decision: '无',
  });
  const rAudit = receiptText('AUDIT-T1', {
    status: 'AUDITED', owner: 'auditor', lastVerified: '2026-12-02T10:00:00Z',
    verifiedAgainst: 'c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3',
    review: '无', decision: '无', verdict: 'ACCEPTED',
  });
  const ledger = [
    ledgerLine({ at: '2026-12-02T08:00:00Z', runId: 'r-101', taskId: 'T1', role: 'builder', profile: 'cc-build', model: 'alias-build', modelName: 'synthetic-model-a', agent: 'claude', effort: 'high', attempt: 1, exitCode: 0, durationMs: 1_830_000, receiptPath: 'docs/engineering/tasks/交付-T1.md', delivered: true, ok: true }),
    ledgerLine({ at: '2026-12-02T09:00:00Z', runId: 'r-102', taskId: 'T2', role: 'builder', profile: 'cc-build', model: 'alias-build', attempt: 1, exitCode: 1, failure: 'quota', durationMs: 300_000, receiptPath: 'docs/engineering/tasks/交付-T2.md' }),
    ledgerLine({ at: '2026-12-02T09:20:00Z', runId: 'r-102', taskId: 'T2', role: 'builder', profile: 'codex-build', model: 'alias-alt', modelName: 'synthetic-model-b', agent: 'codex', effort: 'medium', attempt: 2, exitCode: 0, durationMs: 450_000, receiptPath: 'docs/engineering/tasks/交付-T2.md', delivered: true, ok: true }),
    ledgerLine({ at: '2026-12-02T10:00:00Z', runId: 'r-103', taskId: 'T3', role: 'builder', profile: 'cc-build', model: 'alias-build', attempt: 1, exitCode: 0, durationMs: 180_000, receiptPath: 'docs/engineering/tasks/交付-T3.md' }),
  ].join('\n') + '\n';
  return {
    asOf: '2026-12-02T12:00:00.000Z',
    roots: ['/fixture/roots/demo'],
    truncated: false,
    projects: [input({
      projectId: 'prj-a4v00001',
      name: 'demo-alpha',
      worktrees: [wt('wt-a4v1', 'demo-alpha', '1111a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1', 'obs-demo')],
      taskPackages: [
        blob('docs/engineering/tasks/T1.task.json', t1, ['wt-a4v1']),
        blob('docs/engineering/tasks/T2.task.json', t2, ['wt-a4v1']),
        blob('docs/engineering/tasks/T3.task.json', t3, ['wt-a4v1']),
        blob('docs/engineering/tasks/T4.task.json', t4, ['wt-a4v1']),
      ],
      receipts: [
        blob('docs/engineering/tasks/交付-T1.md', rT1, ['wt-a4v1']),
        blob('docs/engineering/tasks/交付-T2.md', rT2, ['wt-a4v1']),
        blob('docs/engineering/tasks/交付-AUDIT-T1.md', rAudit, ['wt-a4v1']),
      ],
      ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', ledger, ['wt-a4v1'])],
      ledgerReceiptPresence: {
        'wt-a4v1::docs/engineering/tasks/交付-T1.md': 'present',
        'wt-a4v1::docs/engineering/tasks/交付-T2.md': 'present',
        'wt-a4v1::docs/engineering/tasks/交付-T3.md': 'missing',
      },
    })],
    scanDiagnostics: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 2 · known-zero — 完整枚举后的“已知零”，必须与“未知”区分
// ---------------------------------------------------------------------------

function scanKnownZero() {
  const ka = taskPackageText('KA', { batchId: 'K1', role: 'builder', title: '合成：已知零场景任务 A' });
  const kb = taskPackageText('KB', { batchId: 'K1', role: 'builder', title: '合成：已知零场景任务 B' });
  const rKa = receiptText('KA', {
    status: 'DONE_WITH_UNVERIFIED', owner: 'builder', lastVerified: '2026-11-28',
    verifiedAgainst: 'd4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4',
    review: '无', decision: '无', verdict: '结论：CHANGES_REQUESTED',
  });
  const rKb = receiptText('KB', {
    status: 'BLOCKED', owner: 'builder', lastVerified: '2026-11-28',
    verifiedAgainst: 'e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5',
    review: '无', decision: '无', verdict: 'BLOCKED',
  });
  const ledger = [
    ledgerLine({ at: '2026-11-28T08:00:00Z', runId: 'r-201', taskId: 'KA', role: 'builder', profile: 'cc-build', model: 'alias-build', attempt: 1, exitCode: 1, failure: 'other', durationMs: 240_000, receiptPath: 'docs/engineering/tasks/交付-KA.md', delivered: true, ok: false }),
  ].join('\n') + '\n';
  return {
    asOf: '2026-11-28T12:00:00.000Z',
    roots: ['/fixture/roots/zero'],
    truncated: false,
    projects: [input({
      projectId: 'prj-a4v00002',
      name: 'zero-proj',
      worktrees: [wt('wt-a4v2', 'zero-proj', '2222b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2', 'main')],
      taskPackages: [
        blob('docs/engineering/tasks/KA.task.json', ka, ['wt-a4v2']),
        blob('docs/engineering/tasks/KB.task.json', kb, ['wt-a4v2']),
      ],
      receipts: [
        blob('docs/engineering/tasks/交付-KA.md', rKa, ['wt-a4v2']),
        blob('docs/engineering/tasks/交付-KB.md', rKb, ['wt-a4v2']),
      ],
      ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', ledger, ['wt-a4v2'])],
      ledgerReceiptPresence: { 'wt-a4v2::docs/engineering/tasks/交付-KA.md': 'present' },
    })],
    scanDiagnostics: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 3 · unknown — 无台账/无任务包/HEAD 不可读：一切缺证都是未知而非 0
// ---------------------------------------------------------------------------

function scanUnknown() {
  return {
    asOf: '2026-11-30T00:00:00.000Z',
    roots: ['/fixture/roots/silent'],
    truncated: false,
    projects: [input({
      projectId: 'prj-a4v00003',
      name: 'silent-proj',
      config: null,
      configError: '.flow.json is unreadable or invalid (synthetic)',
      configBlob: null,
      worktrees: [
        wt('wt-a4v3', 'silent-proj', '3333c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3', 'main'),
        wt('wt-a4v3x', 'silent-proj-wt2', null, null, 'git HEAD/ref unreadable in sandbox (synthetic)'),
      ],
      ledgers: [],
      ledgerMissingWorktrees: ['wt-a4v3', 'wt-a4v3x'],
    })],
    scanDiagnostics: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 4 · partial-budget — 台账坏行/缺观测：预算只显示已知量，不虚报剩余
// ---------------------------------------------------------------------------

function scanPartialBudget() {
  const p1 = taskPackageText('PB1', {
    batchId: 'P1', role: 'builder', title: '合成：部分预算任务 1',
    estimate: { minutes: 20, extensionMinutes: 10, confidence: 'medium', basis: '合成样例', agent: 'claude', model: 'synthetic-model-a', calls: 2, tokens: null },
  });
  const p2 = taskPackageText('PB2', { batchId: 'P1', role: 'builder', title: '合成：部分预算任务 2（无 estimate）' });
  const rP1 = receiptText('PB1', {
    status: 'DONE_WITH_UNVERIFIED', owner: 'builder', lastVerified: '2026-12-01',
    verifiedAgainst: 'f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6',
    review: '无', decision: '无',
  });
  const ledger = [
    ledgerLine({ at: '2026-12-01T08:00:00Z', runId: 'r-301', taskId: 'PB1', role: 'builder', profile: 'cc-build', model: 'alias-build', attempt: 1, exitCode: 0, durationMs: 1_350_000, receiptPath: 'docs/engineering/tasks/交付-PB1.md', delivered: true, ok: true }),
    '{"schemaVersion":2,"at":"2026-12-01T09:00:00Z","runId":"r-302","taskId":"PB2","role":"builder","profile":"x","model":"x","executor":"x","attempt":1,"exitCode":0,"failure":"none","signal":"","durationMs":60000,"receiptPath":"docs/engineering/tasks/交付-PB2.md"}',
  ].join('\n') + '\n';
  return {
    asOf: '2026-12-01T12:00:00.000Z',
    roots: ['/fixture/roots/budget'],
    truncated: false,
    projects: [input({
      projectId: 'prj-a4v00004',
      name: 'budget-proj',
      worktrees: [wt('wt-a4v4', 'budget-proj', '4444d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4', 'obs-budget')],
      taskPackages: [
        blob('docs/engineering/tasks/PB1.task.json', p1, ['wt-a4v4']),
        blob('docs/engineering/tasks/PB2.task.json', p2, ['wt-a4v4']),
      ],
      receipts: [blob('docs/engineering/tasks/交付-PB1.md', rP1, ['wt-a4v4'])],
      ledgers: [blob('docs/engineering/evidence/agent-runs.jsonl', ledger, ['wt-a4v4'])],
      ledgerReceiptPresence: { 'wt-a4v4::docs/engineering/tasks/交付-PB1.md': 'present' },
    })],
    scanDiagnostics: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 5 · bad-doc — 坏任务包/坏回执/超大文件 + 注入一条悬空 evidenceId
// ---------------------------------------------------------------------------

function scanBadDoc() {
  const bd1 = taskPackageText('BD1', { batchId: 'D1', role: 'builder', title: '合成：坏文档场景正常任务' });
  const bd3 = taskPackageText('BD3', { batchId: 'D1', role: 'builder', title: '合成：坏文档场景无回执任务' });
  const bd2Broken = '{ "id": "BD2", "criteria": [ 这个 JSON 故意损坏（合成样例）';
  const rBd1 = receiptText('BD1', {
    status: 'DONE_WITH_UNVERIFIED', owner: 'builder', lastVerified: '2026-12-03',
    verifiedAgainst: 'a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7',
    review: '- 需要 lead 确认坏回执 BD2 是否重建（合成示例）。',
    decision: '- needs: user\n- blocking: true\n- question: 合成示例：是否撤回坏任务包 BD2\n- options: 撤回/修复\n- recommendation: 修复\n- consequence: 影响批次 D1 计数',
  });
  const rBd2NoFm = '# 交付-BD2（合成样例）\n\n这份回执故意缺少 front matter，用于演示 receipt-invalid 诊断。\n';
  const oddName = '# delivery-odd.md（合成样例）\n\n文件名不符合 交付-<taskId>.md，应被忽略并产生 receipt-name-ignored 诊断。\n';
  return {
    asOf: '2026-12-03T12:00:00.000Z',
    roots: ['/fixture/roots/damaged'],
    truncated: false,
    projects: [input({
      projectId: 'prj-a4v00005',
      name: 'damaged-proj',
      worktrees: [wt('wt-a4v5', 'damaged-proj', '5555e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5', 'obs-damaged')],
      taskPackages: [
        blob('docs/engineering/tasks/BD1.task.json', bd1, ['wt-a4v5']),
        blob('docs/engineering/tasks/BD2.task.json', bd2Broken, ['wt-a4v5']),
        blob('docs/engineering/tasks/BD3.task.json', bd3, ['wt-a4v5']),
      ],
      receipts: [
        blob('docs/engineering/tasks/交付-BD1.md', rBd1, ['wt-a4v5']),
        blob('docs/engineering/tasks/交付-BD2.md', rBd2NoFm, ['wt-a4v5']),
        blob('docs/engineering/tasks/delivery-odd.md', oddName, ['wt-a4v5']),
      ],
      oversizedFiles: [{ relPath: 'docs/engineering/tasks/交付-BD4.md', worktreeId: 'wt-a4v5' }],
      ledgerMissingWorktrees: ['wt-a4v5'],
    })],
    scanDiagnostics: [],
  };
}

// ---------------------------------------------------------------------------
// Assemble
// ---------------------------------------------------------------------------

const GHOST_EVIDENCE_ID = 'ev-prj-a4v00005-ghost-999';

function buildScenarios() {
  const normal = buildProjectStatus(scanNormal());
  const knownZero = buildProjectStatus(scanKnownZero());
  const unknown = buildProjectStatus(scanUnknown());
  const partial = buildProjectStatus(scanPartialBudget());
  const badDoc = buildProjectStatus(scanBadDoc());

  // Declared corruption for M3 "错误局限在对应组件": a decision blocker gets one dangling
  // evidenceId that no evidence[] entry can resolve. The snapshotId is then recomputed with the
  // frozen computeSnapshotId so the corrupted envelope remains self-consistent.
  const blocker = badDoc.projects[0].blockers.value.find((b) => b.source === 'decision');
  const corruption = [];
  if (blocker !== undefined) {
    blocker.evidenceIds = [...blocker.evidenceIds, GHOST_EVIDENCE_ID];
    corruption.push({
      where: 'projects[0].blockers.value[source=decision].evidenceIds',
      injectedId: GHOST_EVIDENCE_ID,
      why: '模拟坏文档里的悬空证据引用，验证详情页证据弹窗对该组件局部报错、其余组件不受影响。',
      snapshotRecomputed: true,
    });
    badDoc.snapshotId = computeSnapshotId(badDoc.projects, badDoc.evidence, badDoc.diagnostics);
  }

  const entryUnavailable = {
    schemaVersion: 1,
    ok: false,
    error: 'flow_project_status 入口不可用：宿主未注册该 MCP 工具或页面插件被禁用（合成模拟，对应计划 §三.3 宿主懒加载失败）',
  };

  return [
    {
      id: 'normal',
      title: '正常全景（批次/进度/run/预算/阻塞/回执/裁决）',
      covers: 'M2',
      payload: normal,
    },
    {
      id: 'known-zero',
      title: '已知为零（枚举完整的 0，必须与未知区分）',
      covers: 'M3',
      payload: knownZero,
    },
    {
      id: 'unknown',
      title: '未知（缺台账/缺配置/HEAD 不可读 → unknown，绝不换算成 0）',
      covers: 'M3',
      payload: unknown,
    },
    {
      id: 'partial-budget',
      title: '部分预算（坏台账行 + 未开工任务：只显示已知量与覆盖）',
      covers: 'M3',
      payload: partial,
    },
    {
      id: 'bad-doc',
      title: '坏文档（解析失败/名称不符/超大文件 + 悬空证据引用）',
      covers: 'M3',
      payload: badDoc,
      corruption,
    },
    {
      id: 'entry-unavailable',
      title: '入口不可用（ok:false 错误信封；错误只落在数据区，筛选/头部仍可用）',
      covers: 'M3',
      payload: entryUnavailable,
    },
  ];
}

const scenarios = buildScenarios();

const fixtures = {
  kind: 'pf-obs-01a4v.static-preview-fixtures',
  contract: 'project-status.v1',
  source: {
    repo: '/Applications/My_everything/dsh/project-flow-obs-a4v',
    planBaseHead: '72bf928d7d0bafecd482a0ebe68460436fb10c22',
    setupHead: '12094138c46acd3b71aec7fdf3b571eb14906e8b',
    contractCommit: 'eae3c412d25885aa37cfc66925abc7a01e5d67f1',
    contractFile: 'src/core/project-status.ts',
    contractFileSha256: sha256(
      // read the frozen source once, only to record its digest; the projector import already pins semantics
      readFileSync(new URL('../../../../src/core/project-status.ts', import.meta.url), 'utf8'),
    ),
    goldenFixture: 'tests/fixtures/project-status/golden.json',
    goldenFixtureSha256: sha256(
      readFileSync(new URL('../../../../tests/fixtures/project-status/golden.json', import.meta.url), 'utf8'),
    ),
    scanCaps: STATUS_SCAN_CAPS,
  },
  generator: 'docs/engineering/evidence/PF-OBS-01A4V/generate-fixtures.mjs',
  generatedAtNote: '内容哈希 snapshotId 与 asOf 均为固定合成值；同一输入重跑本脚本输出逐字节相同。',
  a3Placeholder: {
    note: 'A3（文档有效性 documents[]/freshness）在本包范围外未实现；预览页“文档有效性”卡片固定渲染以下未知事实占位，不得显示为 0 或“当前有效”。',
    fact: {
      value: null,
      state: 'unknown',
      reason: 'A3 未实现：project-status.v1 尚无 documents/freshness 字段（本包 non-goal）',
      evidenceIds: [],
    },
  },
  scenarios: scenarios.map((s) => ({
    ...s,
    inputDigest: {
      payloadSha256: sha256(JSON.stringify(s.payload, null, 2) + '\n'),
      asOf: s.payload.asOf ?? null,
      snapshotId: s.payload.snapshotId ?? null,
    },
    evidenceSamples: evidenceSamplesFor(s),
  })),
};

function evidenceSamplesFor(scenario) {
  const out = {};
  const payload = scenario.payload;
  if (payload.ok !== true || !Array.isArray(payload.evidence)) return out;
  for (const ev of payload.evidence) {
    if (ev.kind === 'receipt' || ev.kind === 'task-package' || ev.kind === 'agent-run') {
      out[ev.id] = {
        label: `${ev.kind} · ${ev.docId ?? ev.runId ?? '—'}`,
        snippet:
          ev.kind === 'receipt'
            ? '（合成样例摘录）\n- needs: …\n- blocking: …\n（完整正文只存在于本包，详情页不外链真实仓库文件）'
            : ev.kind === 'task-package'
              ? `（合成样例）id=${ev.docId}，判据 1 条，仅用于展示。`
              : `（合成台账行）runId=${ev.runId} attempt=${ev.attempt}，loc=${ev.locator}`,
      };
    }
  }
  return out;
}

process.stdout.write(JSON.stringify(fixtures, null, 2) + '\n');
