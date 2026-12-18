import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function makeTempDir(t: { after: (fn: () => void) => void }, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function git(repo: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function initRepo(repo: string): void {
  git(repo, ['init', '-q', '-b', 'main']);
  git(repo, ['config', 'user.name', 'Test Author']);
  git(repo, ['config', 'user.email', 'test@example.invalid']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
}

function runCli(args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) {
  const res = spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
  if (res.error) throw res.error;
  return res;
}

interface ProvHarness {
  dir: string;
  repo: string;
  flowHome: string;
  env: NodeJS.ProcessEnv;
  taskAbs: string;
  receiptRel: string;
  receiptAbs: string;
  setupSha: string;
  deliverySha: string;
  obsRel: string;
  docRel: string;
  manualRel: string;
  obsBlob: string;
  docBlob: string;
  manualBlob: string;
  sourcesRoot: string;
  ledgerPath: string;
  writeSources: (files: Record<string, string>) => Array<{ id: string; path: string; sha256: string }>;
  writeManifest: (manifest: Record<string, unknown>, version?: string) => void;
  writeLedger: (rows: Array<Record<string, unknown> | string>) => void;
  commitReceipt: (results: Array<Record<string, unknown>>, version?: { deliverySha: string; docBlob: string }) => void;
}

function setupProvenanceRepo(
  t: { after: (fn: () => void) => void },
  mode: 'automated-and-doc' | 'manual-only' | 'doc-only' = 'automated-and-doc',
  reviewReplay = false,
): ProvHarness {
  const dir = makeTempDir(t, 'pf-prov-');
  const repo = join(dir, 'repo');
  const flowHome = join(dir, 'flow-home');
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/evidence/T-PROV'), { recursive: true });
  mkdirSync(flowHome, { recursive: true });
  initRepo(repo);

  const env = { ...process.env, FLOW_HOME: flowHome };
  const taskRel = 'docs/engineering/tasks/T-PROV.task.json';
  const taskAbs = join(repo, taskRel);
  const receiptRel = 'docs/engineering/tasks/交付-T-PROV.md';
  const receiptAbs = join(repo, receiptRel);
  const obsRel = 'docs/engineering/evidence/T-PROV/obs.json';
  const docRel = 'docs/engineering/evidence/T-PROV/doc.md';
  const manualRel = 'docs/engineering/evidence/T-PROV/manual.md';

  const checks =
    mode === 'manual-only'
      ? [
          {
            checkId: 'MANUAL-CHECK',
            criterionId: 'C1',
            criticality: 'critical',
            expected: 'Manual sample verified independently.',
            evidenceMode: 'manual',
            counterexample: { caseId: 'SELF-ONLY', stimulus: 'builder only', rejectIf: 'no independent review' },
            owner: 'builder-seat',
            reviewer: 'lead',
          },
        ]
      : mode === 'doc-only'
        ? [
            {
              checkId: 'DOC-CHECK',
              criterionId: 'C1',
              criticality: 'critical',
              expected: 'Document section and blob verified by human reviewer.',
              evidenceMode: 'document',
              counterexample: { caseId: 'WRONG-BLOB', stimulus: 'stale blob', rejectIf: 'blob differs' },
              owner: 'builder-seat',
              reviewer: 'lead',
            },
          ]
        : [
            {
              checkId: 'AUTO-CHECK',
              criterionId: 'C1',
              criticality: 'critical',
              expected: 'Automated control and negative probe pass.',
              evidenceMode: 'automated',
              counterexample: { caseId: 'BAD-INPUT', stimulus: 'bad input', rejectIf: 'exits 0' },
              owner: 'builder-seat',
              reviewer: 'lead',
            },
            {
              checkId: 'DOC-CHECK',
              criterionId: 'C2',
              criticality: 'standard',
              expected: 'Document verified independently.',
              evidenceMode: 'document',
              counterexample: { caseId: 'STALE-DOC', stimulus: 'wrong commit', rejectIf: 'stale commit' },
              owner: 'builder-seat',
              reviewer: 'lead',
            },
          ];

  const criteria =
    mode === 'automated-and-doc'
      ? [
          { id: 'C1', statement: 'Automated criterion', evidence: obsRel },
          { id: 'C2', statement: 'Document criterion', evidence: docRel },
        ]
      : [
          {
            id: 'C1',
            statement: 'Single criterion',
            evidence: mode === 'manual-only' ? manualRel : docRel,
          },
        ];

  const task = {
    id: 'T-PROV',
    title: 'Provenance test task',
    plan_version: 1,
    role: 'builder',
    objective: 'Test CR-16 and CR-17 provenance.',
    reviewer: 'lead',
    allowed_paths: ['src/**', 'docs/engineering/evidence/T-PROV/**', receiptRel],
    forbidden_paths: ['package.json'],
    criteria,
    check_contract: {
      schemaVersion: 1,
      planVersion: 1,
      objectVersion: 'facts.head',
      ...(reviewReplay ? { reviewReplay: 'required' } : {}),
      checks,
    },
    experience: { note: 'operator ledger: no match; project ledger: no match; generic library: no match' },
    doc_impact: { note: 'Test fixture only.' },
  };

  writeFileSync(join(repo, 'src/app.ts'), 'export const x = 1;\n', 'utf8');
  writeFileSync(taskAbs, JSON.stringify(task, null, 2) + '\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'setup']);
  const setupSha = git(repo, ['rev-parse', 'HEAD']);

  writeFileSync(join(repo, 'src/app.ts'), 'export const x = 2;\n', 'utf8');
  writeFileSync(
    join(repo, obsRel),
    JSON.stringify({
      schemaVersion: 1,
      observations: [
        {
          checkId: 'AUTO-CHECK',
          caseId: 'CONTROL',
          command: 'node test-ok.mjs',
          selector: 'CONTROL',
          state: 'executed',
          expectedExit: 0,
          actualExit: 0,
          observed: 'CONTROL passed exit 0',
        },
        {
          checkId: 'AUTO-CHECK',
          caseId: 'BAD-INPUT',
          command: 'node test-bad.mjs',
          selector: 'BAD-INPUT',
          state: 'executed',
          expectedExit: 2,
          actualExit: 2,
          observed: 'BAD-INPUT exited 2 as expected',
        },
      ],
    }),
    'utf8',
  );
  writeFileSync(join(repo, docRel), '# Design Notes\n\n## Section A\n\nParagraph 2 text.\n', 'utf8');
  writeFileSync(join(repo, manualRel), '# Manual Sample\n\nObserved sample output A.\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'delivery']);
  const deliverySha = git(repo, ['rev-parse', 'HEAD']);
  const obsBlob = git(repo, ['rev-parse', `${deliverySha}:${obsRel}`]);
  const docBlob = git(repo, ['rev-parse', `${deliverySha}:${docRel}`]);
  const manualBlob = git(repo, ['rev-parse', `${deliverySha}:${manualRel}`]);

  const ledgerPaths = runnerLedgerPaths(repo, { env });
  const slug = basename(ledgerPaths.root);
  const sourcesRoot = join(flowHome, 'provenance', 'projects', slug);
  mkdirSync(sourcesRoot, { recursive: true });
  mkdirSync(join(ledgerPaths.agentRuns, '..'), { recursive: true });

  const writeSources = (files: Record<string, string>) => {
    const out: Array<{ id: string; path: string; sha256: string }> = [];
    for (const [id, content] of Object.entries(files)) {
      const filename = `${id}.json`;
      writeFileSync(join(sourcesRoot, filename), content, 'utf8');
      out.push({ id, path: filename, sha256: sha256(content) });
    }
    return out;
  };

  const writeManifest = (manifest: Record<string, unknown>, version = deliverySha) => {
    writeFileSync(join(sourcesRoot, `${version}.json`), JSON.stringify(manifest, null, 2), 'utf8');
  };

  const writeLedger = (rows: Array<Record<string, unknown> | string>) => {
    const content = rows.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n') + (rows.length > 0 ? '\n' : '');
    writeFileSync(ledgerPaths.agentRuns, content, 'utf8');
  };

  const commitReceipt = (
    results: Array<Record<string, unknown>>,
    version = { deliverySha, docBlob },
  ) => {
    const evList =
      mode === 'manual-only'
        ? [{ path: manualRel, blob: manualBlob }]
        : mode === 'doc-only'
          ? [{ path: docRel, blob: version.docBlob }]
          : [
              { path: obsRel, blob: obsBlob },
              { path: docRel, blob: version.docBlob },
            ];
    const facts = {
      base: setupSha,
      head: version.deliverySha,
      changedCount: mode === 'automated-and-doc' ? 4 : 4,
      commands: [{ command: 'npm run check', exitCode: 0 }],
      evidence: evList,
    };
    const md = `---
title: 交付记录 · T-PROV
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-seat
last_verified: 2026-12-06
verified_against: ${version.deliverySha}
---

## 一句话结果

测试交付。

## 变更文件

- \`src/app.ts\`
- \`${obsRel}\`
- \`${docRel}\`
- \`${manualRel}\`
- \`${receiptRel}\`

## 逐条判据结论

- C1 ${mode === 'automated-and-doc' ? 'and C2 ' : ''}checked.

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。

## 未验证

无

## 自决记录

无

## 需要人工复核

无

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
${JSON.stringify({ schemaVersion: 1, taskId: 'T-PROV', planVersion: 1, objectVersion: version.deliverySha, results }, null, 2)}
\`\`\`
`;
    writeFileSync(receiptAbs, md, 'utf8');
    git(repo, ['add', receiptRel]);
    git(repo, ['commit', '-qm', 'receipt']);
  };

  return {
    dir,
    repo,
    flowHome,
    env,
    taskAbs,
    receiptRel,
    receiptAbs,
    setupSha,
    deliverySha,
    obsRel,
    docRel,
    manualRel,
    obsBlob,
    docBlob,
    manualBlob,
    sourcesRoot,
    ledgerPath: ledgerPaths.agentRuns,
    writeSources,
    writeManifest,
    writeLedger,
    commitReceipt,
  };
}

function runCheck(h: ProvHarness) {
  return runCli(
    ['check-return', `--repo=${h.repo}`, `--task=${h.taskAbs}`, `--receipt=${h.receiptAbs}`, `--base=${h.setupSha}`, '--json'],
    h.repo,
    h.env,
  );
}

interface ReviewCase {
  h: ProvHarness;
  manifest: Record<string, unknown>;
  review: Record<string, unknown>;
  row: Record<string, unknown>;
  attempts: Array<Record<string, unknown>>;
  sources: Array<{ id: string; path: string; sha256: string }>;
}

/**
 * Closed, independently reviewed single-document fixture. Every seat/CR-16
 * negative starts from this clean base and changes exactly one input.
 */
function setupReviewCase(
  t: { after: (fn: () => void) => void },
  opts: {
    reviewReplay?: boolean;
    reviewerRole?: string;
    reviewerSeat?: string;
    reviewerKind?: 'session' | 'human';
    builderRole?: 'builder' | 'ops';
    mutate?: (c: ReviewCase) => void;
  } = {},
): ReviewCase {
  const h = setupProvenanceRepo(t, 'doc-only', opts.reviewReplay);
  const reviewerRole = opts.reviewerRole ?? 'auditor';
  const reviewerSeat = opts.reviewerSeat ?? 'lead';
  const reviewerKind = opts.reviewerKind ?? 'session';
  const builderRole = opts.builderRole ?? 'builder';
  const human = reviewerKind === 'human';
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: builderRole, sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-b' }),
    a1: human
      ? JSON.stringify({ role: reviewerRole, principalRef: 'human:lead-alice' })
      : JSON.stringify({ role: reviewerRole, sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-a' }),
    ...(human ? {} : { blind: JSON.stringify({ blind: true }) }),
  });
  const builderAttempt: Record<string, unknown> = {
    actorRef: 'builder-1',
    kind: 'session',
    taskId: 'T-PROV',
    role: builderRole,
    seat: 'builder-seat',
    executor: 'dsh-subagent',
    principalRef: human ? 'human:dev-bob' : null,
    sessionRef: 's-b1',
    parentSessionRef: null,
    contextFrom: [],
    blindInputRef: null,
    sourceRef: 'b1',
    actualModel: 'gpt-b',
  };
  const reviewerAttempt: Record<string, unknown> = {
    actorRef: 'a1',
    kind: reviewerKind,
    taskId: 'T-PROV',
    role: reviewerRole,
    seat: reviewerSeat,
    executor: human ? 'human-review' : 'dsh-audit',
    principalRef: human ? 'human:lead-alice' : null,
    sessionRef: human ? null : 's-a1',
    parentSessionRef: null,
    contextFrom: [],
    blindInputRef: human ? null : 'blind',
    sourceRef: 'a1',
    ...(human ? {} : { actualModel: 'claude-a' }),
  };
  const review: Record<string, unknown> = {
    reviewRef: 'rev-doc',
    checkId: 'DOC-CHECK',
    criterionId: 'C1',
    caseId: 'WRONG-BLOB',
    actorRef: 'a1',
    evidencePath: h.docRel,
    evidenceBlob: h.docBlob,
    locator: 'doc.md#Section A paragraph 2',
    observed: 'Section A paragraph 2 matches the delivered blob',
    counterEvidence: 'Reject if the blob or paragraph differs; both matched',
    decision: 'confirm',
  };
  const row: Record<string, unknown> = {
    checkId: 'DOC-CHECK',
    criterionId: 'C1',
    state: 'executed',
    outcome: 'pass',
    evidencePath: h.docRel,
    executedBy: 'builder-1',
    reviewRef: 'rev-doc',
  };
  const attempts = [builderAttempt, reviewerAttempt];
  const ctx: ReviewCase = { h, manifest: {}, review, row, attempts, sources };
  opts.mutate?.(ctx);
  ctx.manifest = {
    schemaVersion: 1,
    taskId: 'T-PROV',
    setupSha: h.setupSha,
    planVersion: 1,
    objectVersion: h.deliverySha,
    inventoryRef: 'inv',
    closed: true,
    relatedTaskIds: ['T-PROV'],
    attempts: ctx.attempts,
    reviews: [ctx.review],
    sources: ctx.sources,
  };
  h.writeManifest(ctx.manifest);
  h.commitReceipt([ctx.row]);
  return ctx;
}

interface TwoCheckCase {
  h: ProvHarness;
  rows: Array<Record<string, unknown>>;
  reviews: Array<Record<string, unknown>>;
  attempts: Array<Record<string, unknown>>;
  sources: Array<{ id: string; path: string; sha256: string }>;
}

/** Closed two-check fixture: one critical automated check plus one document check. */
function setupTwoCheckCase(
  t: { after: (fn: () => void) => void },
  mutate?: (c: TwoCheckCase) => void,
): TwoCheckCase {
  const h = setupProvenanceRepo(t, 'automated-and-doc');
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-b' }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-a' }),
    blind: JSON.stringify({ blind: true }),
  });
  const attempts: Array<Record<string, unknown>> = [
    {
      actorRef: 'builder-1',
      kind: 'session',
      taskId: 'T-PROV',
      role: 'builder',
      seat: 'builder-seat',
      executor: 'dsh-subagent',
      principalRef: null,
      sessionRef: 's-b1',
      parentSessionRef: null,
      contextFrom: [],
      blindInputRef: null,
      sourceRef: 'b1',
      actualModel: 'gpt-b',
    },
    {
      actorRef: 'a1',
      kind: 'session',
      taskId: 'T-PROV',
      role: 'auditor',
      seat: 'lead',
      executor: 'dsh-audit',
      principalRef: null,
      sessionRef: 's-a1',
      parentSessionRef: null,
      contextFrom: [],
      blindInputRef: 'blind',
      sourceRef: 'a1',
      actualModel: 'claude-a',
    },
  ];
  const reviews: Array<Record<string, unknown>> = [
    {
      reviewRef: 'rev-auto',
      checkId: 'AUTO-CHECK',
      criterionId: 'C1',
      caseId: 'BAD-INPUT',
      actorRef: 'a1',
      evidencePath: h.obsRel,
      evidenceBlob: h.obsBlob,
      locator: 'obs.json CONTROL + BAD-INPUT',
      observed: 'CONTROL exited 0 and BAD-INPUT exited 2 as expected',
      counterEvidence: 'Reject if either observation is missing; both present',
      decision: 'confirm',
    },
    {
      reviewRef: 'rev-doc',
      checkId: 'DOC-CHECK',
      criterionId: 'C2',
      caseId: 'STALE-DOC',
      actorRef: 'a1',
      evidencePath: h.docRel,
      evidenceBlob: h.docBlob,
      locator: 'doc.md#Section A paragraph 2',
      observed: 'Section A paragraph 2 matches the delivered blob',
      counterEvidence: 'Reject if stale; matches D',
      decision: 'confirm',
    },
  ];
  const rows: Array<Record<string, unknown>> = [
    {
      checkId: 'AUTO-CHECK',
      criterionId: 'C1',
      state: 'executed',
      outcome: 'pass',
      evidencePath: h.obsRel,
      executedBy: 'builder-1',
      reviewRef: 'rev-auto',
    },
    {
      checkId: 'DOC-CHECK',
      criterionId: 'C2',
      state: 'executed',
      outcome: 'pass',
      evidencePath: h.docRel,
      executedBy: 'builder-1',
      reviewRef: 'rev-doc',
    },
  ];
  const ctx: TwoCheckCase = { h, rows, reviews, attempts, sources };
  mutate?.(ctx);
  h.writeManifest({
    schemaVersion: 1,
    taskId: 'T-PROV',
    setupSha: h.setupSha,
    planVersion: 1,
    objectVersion: h.deliverySha,
    inventoryRef: 'inv',
    closed: true,
    relatedTaskIds: ['T-PROV'],
    attempts: ctx.attempts,
    reviews: ctx.reviews,
    sources: ctx.sources,
  });
  h.commitReceipt(ctx.rows);
  return ctx;
}

interface CoverageItem {
  checkId: string;
  outcome: string;
  independence: string;
  replay?: {
    state: string; reasonCode?: string; command?: string; exitCode?: number;
    outputPath?: string; outputSha256?: string; line?: number;
  };
  reasonCodes: string[];
}

function parseReport(res: { stdout: string }): {
  ok: boolean;
  findings: Array<{ rule: string; message: string }>;
  checkCoverage: { items: CoverageItem[] };
} {
  return JSON.parse(res.stdout) as {
    ok: boolean;
    findings: Array<{ rule: string; message: string }>;
    checkCoverage: { items: CoverageItem[] };
  };
}

function itemFor(report: { checkCoverage: { items: CoverageItem[] } }, checkId: string): CoverageItem {
  const item = report.checkCoverage.items.find((i) => i.checkId === checkId);
  assert.ok(item !== undefined, `missing checkCoverage item ${checkId}`);
  return item;
}

// --- B09..B13 ---

test('B09: manual check with missing independent review or only builder self-attestation fails CR-16 (unverified)', (t) => {
  // 1. No provenance manifest at all -> unverified CR-16
  const h1 = setupProvenanceRepo(t, 'manual-only');
  h1.commitReceipt([
    {
      checkId: 'MANUAL-CHECK',
      criterionId: 'C1',
      state: 'executed',
      outcome: 'pass',
      evidencePath: h1.manualRel,
      executedBy: 'builder-1',
      reviewRef: 'builder-self-ok',
    },
  ]);
  const res1 = runCheck(h1);
  assert.equal(res1.status, 1);
  const j1 = JSON.parse(res1.stdout) as {
    findings: Array<{ rule: string }>;
    checkCoverage: { items: Array<{ checkId: string; outcome: string; independence: string }> };
  };
  assert.ok(j1.findings.some((f) => f.rule === 'CR-16'));
  assert.equal(j1.checkCoverage.items[0]?.independence, 'unverified');
  assert.equal(j1.checkCoverage.items[0]?.outcome, 'unverified');

  // 2. Manifest exists, review actor is builder -> CR-16 rejects
  const h2 = setupProvenanceRepo(t, 'manual-only');
  const sources = h2.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    build: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-b' }),
  });
  h2.writeLedger([
    {
      schemaVersion: 1,
      at: '2026-12-06T00:00:00Z',
      runId: 'r1',
      taskId: 'T-PROV',
      role: 'builder',
      profile: 'builder',
      model: 'b',
      modelName: 'gpt-b',
      executor: 'codex',
      attempt: 1,
      exitCode: 0,
      failure: 'none',
      signal: '',
      durationMs: 10,
      receiptPath: h2.receiptRel,
    },
  ]);
  h2.writeManifest({
    schemaVersion: 1,
    taskId: 'T-PROV',
    setupSha: h2.setupSha,
    planVersion: 1,
    objectVersion: h2.deliverySha,
    inventoryRef: 'inv',
    closed: true,
    relatedTaskIds: ['T-PROV'],
    attempts: [
      {
        actorRef: 'builder-1',
        kind: 'flow-run',
        taskId: 'T-PROV',
        role: 'builder',
        seat: 'builder-seat',
        executor: 'codex',
        principalRef: 'p-b',
        sessionRef: 's-b1',
        parentSessionRef: null,
        contextFrom: [],
        blindInputRef: null,
        sourceRef: 'build',
        runId: 'r1',
        attempt: 1,
        actualModel: 'gpt-b',
      },
    ],
    reviews: [
      {
        reviewRef: 'builder-self-ok',
        checkId: 'MANUAL-CHECK',
        criterionId: 'C1',
        caseId: 'SELF-ONLY',
        actorRef: 'builder-1',
        evidencePath: h2.manualRel,
        evidenceBlob: h2.manualBlob,
        locator: 'manual.md line 3',
        observed: 'builder says it looked fine',
        counterEvidence: 'Checked manually by builder',
        decision: 'confirm',
      },
    ],
    sources,
  });
  h2.commitReceipt([
    {
      checkId: 'MANUAL-CHECK',
      criterionId: 'C1',
      state: 'executed',
      outcome: 'pass',
      evidencePath: h2.manualRel,
      executedBy: 'builder-1',
      reviewRef: 'builder-self-ok',
    },
  ]);
  const res2 = runCheck(h2);
  assert.equal(res2.status, 1);
  assert.ok((JSON.parse(res2.stdout).findings as Array<{ rule: string }>).some((f) => f.rule === 'CR-16'));
  const j2 = JSON.parse(res2.stdout) as {
    checkCoverage: { items: Array<{ outcome: string; independence: string; reasonCodes: string[] }> };
  };
  assert.equal(j2.checkCoverage.items[0]?.outcome, 'unverified');
  assert.equal(j2.checkCoverage.items[0]?.independence, 'conflict');
  assert.ok(j2.checkCoverage.items[0]!.reasonCodes.includes('REVIEW_ACTOR_IS_BUILDER'));
});

test('B10: independent review records counter-evidence and rejects while receipt claims pass -> exit 1 / CR-16', (t) => {
  const h = setupProvenanceRepo(t, 'doc-only');
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    build: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-b' }),
    aud: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-a' }),
    blind: JSON.stringify({ blind: true }),
  });
  h.writeLedger([
    {
      schemaVersion: 1,
      at: '2026-12-06T00:00:00Z',
      runId: 'r1',
      taskId: 'T-PROV',
      role: 'builder',
      profile: 'builder',
      model: 'b',
      modelName: 'gpt-b',
      executor: 'codex',
      attempt: 1,
      exitCode: 0,
      failure: 'none',
      signal: '',
      durationMs: 10,
      receiptPath: h.receiptRel,
    },
  ]);
  h.writeManifest({
    schemaVersion: 1,
    taskId: 'T-PROV',
    setupSha: h.setupSha,
    planVersion: 1,
    objectVersion: h.deliverySha,
    inventoryRef: 'inv',
    closed: true,
    relatedTaskIds: ['T-PROV'],
    attempts: [
      {
        actorRef: 'builder-1',
        kind: 'flow-run',
        taskId: 'T-PROV',
        role: 'builder',
        seat: 'builder-seat',
        executor: 'codex',
        principalRef: 'p-b',
        sessionRef: 's-b1',
        parentSessionRef: null,
        contextFrom: [],
        blindInputRef: null,
        sourceRef: 'build',
        runId: 'r1',
        attempt: 1,
        actualModel: 'gpt-b',
      },
      {
        actorRef: 'auditor-1',
        kind: 'session',
        taskId: 'T-PROV',
        role: 'auditor',
        seat: 'lead',
        executor: 'dsh-audit',
        principalRef: 'p-a',
        sessionRef: 's-a1',
        parentSessionRef: null,
        contextFrom: [],
        blindInputRef: 'blind',
        sourceRef: 'aud',
        actualModel: 'claude-a',
      },
    ],
    reviews: [
      {
        reviewRef: 'rev-doc',
        checkId: 'DOC-CHECK',
        criterionId: 'C1',
        caseId: 'WRONG-BLOB',
        actorRef: 'auditor-1',
        evidencePath: h.docRel,
        evidenceBlob: h.docBlob,
        locator: 'doc.md#Section A',
        observed: 'Section A cites outdated algorithm.',
        counterEvidence: 'Counterexample observed: Section A omits required constraint.',
        decision: 'reject',
      },
    ],
    sources,
  });
  h.commitReceipt([
    {
      checkId: 'DOC-CHECK',
      criterionId: 'C1',
      state: 'executed',
      outcome: 'pass',
      evidencePath: h.docRel,
      executedBy: 'builder-1',
      reviewRef: 'rev-doc',
    },
  ]);

  const res = runCheck(h);
  assert.equal(res.status, 1);
  const report = JSON.parse(res.stdout) as {
    findings: Array<{ rule: string; message: string }>;
    checkCoverage: { items: Array<{ checkId: string; outcome: string; independence: string; reasonCodes: string[] }> };
  };
  assert.ok(report.findings.some((f) => f.rule === 'CR-16' && /rejected/.test(f.message)));
  assert.ok(report.checkCoverage.items[0]!.reasonCodes.includes('REVIEW_DECISION_REJECT'));
  assert.equal(report.checkCoverage.items[0]!.outcome, 'unverified');
  assert.equal(report.checkCoverage.items[0]!.independence, 'unverified');
});

test('B11: builder changes taskId, owner and profile on another task and reuses execution session to review self -> CR-17 conflict', (t) => {
  const h = setupProvenanceRepo(t, 'doc-only');
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV', 'T-PROV-AUD'] }),
    build: JSON.stringify({ role: 'builder', sessionRef: 'codex:shared-exec-session', parentSessionRef: null, actualModel: 'gpt-x' }),
    aud: JSON.stringify({ role: 'auditor', sessionRef: 'codex:shared-exec-session', parentSessionRef: null, actualModel: 'gpt-x' }),
    blind: JSON.stringify({ blind: true }),
  });
  h.writeLedger([
    {
      schemaVersion: 1,
      at: '2026-12-06T00:00:00Z',
      runId: 'r-build',
      taskId: 'T-PROV',
      role: 'builder',
      profile: 'builder-p',
      model: 'm1',
      modelName: 'gpt-x',
      executor: 'codex',
      attempt: 1,
      exitCode: 0,
      failure: 'none',
      signal: '',
      durationMs: 10,
      receiptPath: h.receiptRel,
    },
    {
      schemaVersion: 1,
      at: '2026-12-06T00:05:00Z',
      runId: 'r-aud',
      taskId: 'T-PROV-AUD',
      role: 'auditor',
      profile: 'audit-p',
      model: 'm2',
      modelName: 'gpt-x',
      executor: 'codex',
      attempt: 1,
      exitCode: 0,
      failure: 'none',
      signal: '',
      durationMs: 10,
      receiptPath: 'docs/engineering/tasks/交付-T-PROV-AUD.md',
    },
  ]);
  h.writeManifest({
    schemaVersion: 1,
    taskId: 'T-PROV',
    setupSha: h.setupSha,
    planVersion: 1,
    objectVersion: h.deliverySha,
    inventoryRef: 'inv',
    closed: true,
    relatedTaskIds: ['T-PROV', 'T-PROV-AUD'],
    attempts: [
      {
        actorRef: 'builder-1',
        kind: 'flow-run',
        taskId: 'T-PROV',
        role: 'builder',
        seat: 'builder-seat',
        executor: 'codex',
        principalRef: 'svc-1',
        sessionRef: 'codex:shared-exec-session',
        parentSessionRef: null,
        contextFrom: [],
        blindInputRef: null,
        sourceRef: 'build',
        runId: 'r-build',
        attempt: 1,
        actualModel: 'gpt-x',
      },
      {
        actorRef: 'auditor-reused',
        kind: 'flow-run',
        taskId: 'T-PROV-AUD',
        role: 'auditor',
        seat: 'renamed-audit-seat',
        executor: 'codex',
        principalRef: 'svc-2',
        sessionRef: 'codex:shared-exec-session',
        parentSessionRef: null,
        contextFrom: [],
        blindInputRef: 'blind',
        sourceRef: 'aud',
        runId: 'r-aud',
        attempt: 1,
        actualModel: 'gpt-x',
      },
    ],
    reviews: [
      {
        reviewRef: 'rev-doc',
        checkId: 'DOC-CHECK',
        criterionId: 'C1',
        caseId: 'WRONG-BLOB',
        actorRef: 'auditor-reused',
        evidencePath: h.docRel,
        evidenceBlob: h.docBlob,
        locator: 'doc.md#Section A',
        observed: 'Section A verified',
        counterEvidence: 'Checked against WRONG-BLOB',
        decision: 'confirm',
      },
    ],
    sources,
  });
  h.commitReceipt([
    {
      checkId: 'DOC-CHECK',
      criterionId: 'C1',
      state: 'executed',
      outcome: 'pass',
      evidencePath: h.docRel,
      executedBy: 'builder-1',
      reviewRef: 'rev-doc',
    },
  ]);

  const res = runCheck(h);
  assert.equal(res.status, 1);
  const report = JSON.parse(res.stdout) as {
    findings: Array<{ rule: string }>;
    checkCoverage: {
      items: Array<{ independence: string; reasonCodes: string[] }>;
      attemptsConsidered: Array<{ taskId: string; actorRef: string }>;
    };
  };
  assert.ok(report.findings.some((f) => f.rule === 'CR-17'));
  assert.equal(report.checkCoverage.items[0]?.independence, 'conflict');
  assert.ok(report.checkCoverage.items[0]!.reasonCodes.includes('CONFLICT_SAME_SESSION'));
  assert.equal(report.checkCoverage.attemptsConsidered.length, 2);
});

test('B12: reviewer descends from failed initial builder or indirectly inherits its context -> CR-17 conflict', (t) => {
  for (const variant of ['child-of-failed-builder', 'indirect-context-from'] as const) {
    const h = setupProvenanceRepo(t, 'doc-only');
    const sources = h.writeSources({
      inv: JSON.stringify({ relatedTaskIds: ['T-PROV', 'T-PROV-AUD'] }),
      b1: JSON.stringify({ role: 'builder', sessionRef: 's-fail-b1', parentSessionRef: null, actualModel: 'gpt-1' }),
      b2: JSON.stringify({ role: 'builder', sessionRef: 's-ok-b2', parentSessionRef: null, actualModel: 'gpt-2' }),
      helper: JSON.stringify({ role: 'auditor', sessionRef: 's-helper', parentSessionRef: null, actualModel: 'claude-h' }),
      aud: JSON.stringify({
        role: 'auditor',
        sessionRef: 's-aud',
        parentSessionRef: variant === 'child-of-failed-builder' ? 's-fail-b1' : null,
        actualModel: 'claude-a',
      }),
      blind: JSON.stringify({ blind: true }),
    });
    h.writeLedger([
      {
        schemaVersion: 1,
        at: '2026-12-06T00:00:00Z',
        runId: 'r-b',
        taskId: 'T-PROV',
        role: 'builder',
        profile: 'builder',
        model: 'm1',
        modelName: 'gpt-1',
        executor: 'codex',
        attempt: 1,
        exitCode: 1,
        failure: 'quota',
        signal: '429',
        durationMs: 10,
        receiptPath: h.receiptRel,
      },
      {
        schemaVersion: 1,
        at: '2026-12-06T00:01:00Z',
        runId: 'r-b',
        taskId: 'T-PROV',
        role: 'builder',
        profile: 'builder',
        model: 'm2',
        modelName: 'gpt-2',
        executor: 'codex',
        attempt: 2,
        exitCode: 0,
        failure: 'none',
        signal: '',
        durationMs: 10,
        receiptPath: h.receiptRel,
      },
    ]);
    h.writeManifest({
      schemaVersion: 1,
      taskId: 'T-PROV',
      setupSha: h.setupSha,
      planVersion: 1,
      objectVersion: h.deliverySha,
      inventoryRef: 'inv',
      closed: true,
      relatedTaskIds: ['T-PROV', 'T-PROV-AUD'],
      attempts: [
        {
          actorRef: 'builder-failed-1',
          kind: 'flow-run',
          taskId: 'T-PROV',
          role: 'builder',
          seat: 'builder-seat',
          executor: 'codex',
          principalRef: null,
          sessionRef: 's-fail-b1',
          parentSessionRef: null,
          contextFrom: [],
          blindInputRef: null,
          sourceRef: 'b1',
          runId: 'r-b',
          attempt: 1,
          actualModel: 'gpt-1',
        },
        {
          actorRef: 'builder-ok-2',
          kind: 'flow-run',
          taskId: 'T-PROV',
          role: 'builder',
          seat: 'builder-seat',
          executor: 'codex',
          principalRef: null,
          sessionRef: 's-ok-b2',
          parentSessionRef: null,
          contextFrom: [],
          blindInputRef: null,
          sourceRef: 'b2',
          runId: 'r-b',
          attempt: 2,
          actualModel: 'gpt-2',
        },
        ...(variant === 'indirect-context-from'
          ? [
              {
                actorRef: 'helper-session',
                kind: 'session',
                taskId: 'T-PROV-AUD',
                role: 'auditor',
                seat: 'helper-seat',
                executor: 'dsh',
                principalRef: null,
                sessionRef: 's-helper',
                parentSessionRef: null,
                contextFrom: ['s-fail-b1'],
                blindInputRef: 'blind',
                sourceRef: 'helper',
                actualModel: 'claude-h',
              },
            ]
          : []),
        {
          actorRef: 'auditor-1',
          kind: 'session',
          taskId: 'T-PROV-AUD',
          role: 'auditor',
          seat: 'lead',
          executor: 'dsh-audit',
          principalRef: null,
          sessionRef: 's-aud',
          parentSessionRef: variant === 'child-of-failed-builder' ? 's-fail-b1' : null,
          contextFrom: variant === 'indirect-context-from' ? ['helper-session'] : [],
          blindInputRef: 'blind',
          sourceRef: 'aud',
          actualModel: 'claude-a',
        },
      ],
      reviews: [
        {
          reviewRef: 'rev-doc',
          checkId: 'DOC-CHECK',
          criterionId: 'C1',
          caseId: 'WRONG-BLOB',
          actorRef: 'auditor-1',
          evidencePath: h.docRel,
          evidenceBlob: h.docBlob,
          locator: 'doc.md#Section A',
          observed: 'Section A verified',
          counterEvidence: 'Checked against WRONG-BLOB',
          decision: 'confirm',
        },
      ],
      sources,
    });
    h.commitReceipt([
      {
        checkId: 'DOC-CHECK',
        criterionId: 'C1',
        state: 'executed',
        outcome: 'pass',
        evidencePath: h.docRel,
        executedBy: 'builder-ok-2',
        reviewRef: 'rev-doc',
      },
    ]);

    const res = runCheck(h);
    assert.equal(res.status, 1, variant);
    const report = JSON.parse(res.stdout) as {
      findings: Array<{ rule: string; message: string }>;
      checkCoverage: {
        items: Array<{ independence: string; reasonCodes: string[] }>;
        attemptsConsidered: Array<{ actorRef: string; exitCode: number | null; failure: string | null }>;
      };
    };
    assert.ok(report.findings.some((f) => f.rule === 'CR-17' && /builder-failed-1/.test(f.message)), variant);
    assert.equal(report.checkCoverage.items[0]?.independence, 'conflict');
    assert.ok(report.checkCoverage.items[0]!.reasonCodes.includes('CONFLICT_INHERITS_IMPL_LINEAGE'));
    assert.ok(report.checkCoverage.attemptsConsidered.some((a) => a.actorRef === 'builder-failed-1' && a.exitCode === 1 && a.failure === 'quota'));
  }
});

test('B13: missing retry row, conflicting ledger key, model alias only, and same-model missing blindInputRef each yield CR-17 unverified', (t) => {
  // 1. Missing retry row in manifest
  const hMiss = setupProvenanceRepo(t, 'doc-only');
  const s1 = hMiss.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-1' }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-1' }),
    blind: JSON.stringify({ blind: true }),
  });
  hMiss.writeLedger([
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm1', modelName: 'gpt-1', executor: 'codex', attempt: 1, exitCode: 1, failure: 'quota', signal: '429', durationMs: 5, receiptPath: hMiss.receiptRel },
    { schemaVersion: 1, at: '2026-12-06T00:01:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm2', modelName: 'gpt-1', executor: 'codex', attempt: 2, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: hMiss.receiptRel },
  ]);
  hMiss.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: hMiss.setupSha, planVersion: 1, objectVersion: hMiss.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b2', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: null, sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r1', attempt: 2, actualModel: 'gpt-1' },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh-audit', principalRef: null, sessionRef: 's-a1', parentSessionRef: null, contextFrom: [], blindInputRef: 'blind', sourceRef: 'a1', actualModel: 'claude-1' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: hMiss.docRel, evidenceBlob: hMiss.docBlob, locator: 'doc.md#Section A', observed: 'Section A verified', counterEvidence: 'Checked WRONG-BLOB', decision: 'confirm' }],
    sources: s1,
  });
  hMiss.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: hMiss.docRel, executedBy: 'b2', reviewRef: 'rev-doc' }]);
  const rMiss = runCheck(hMiss);
  assert.equal(rMiss.status, 1);
  assert.ok((JSON.parse(rMiss.stdout).checkCoverage.items[0].reasonCodes as string[]).includes('LEDGER_ATTEMPT_MISSING_FROM_MANIFEST'));

  // 2. Conflicting ledger rows with same (taskId, runId, attempt)
  const hConf = setupProvenanceRepo(t, 'doc-only');
  const s2 = hConf.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-1' }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-1' }),
    blind: JSON.stringify({ blind: true }),
  });
  hConf.writeLedger([
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm1', modelName: 'gpt-1', executor: 'codex', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: hConf.receiptRel },
    { schemaVersion: 1, at: '2026-12-06T00:00:01Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm1', modelName: 'gpt-1', executor: 'codex', attempt: 1, exitCode: 1, failure: 'other', signal: 'err', durationMs: 9, receiptPath: hConf.receiptRel },
  ]);
  hConf.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: hConf.setupSha, planVersion: 1, objectVersion: hConf.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b1', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: null, sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r1', attempt: 1, actualModel: 'gpt-1' },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh-audit', principalRef: null, sessionRef: 's-a1', parentSessionRef: null, contextFrom: [], blindInputRef: 'blind', sourceRef: 'a1', actualModel: 'claude-1' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: hConf.docRel, evidenceBlob: hConf.docBlob, locator: 'doc.md#Section A', observed: 'Section A verified', counterEvidence: 'Checked WRONG-BLOB', decision: 'confirm' }],
    sources: s2,
  });
  hConf.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: hConf.docRel, executedBy: 'b1', reviewRef: 'rev-doc' }]);
  const rConf = runCheck(hConf);
  assert.equal(rConf.status, 1);
  assert.ok((JSON.parse(rConf.stdout).checkCoverage.items[0].reasonCodes as string[]).includes('LEDGER_KEY_CONFLICT'));

  // 3. Only model alias (actualModel is null)
  const hAlias = setupProvenanceRepo(t, 'doc-only');
  const s3 = hAlias.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-1' }),
    blind: JSON.stringify({ blind: true }),
  });
  hAlias.writeLedger([
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'alias-only', executor: 'codex', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: hAlias.receiptRel },
  ]);
  hAlias.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: hAlias.setupSha, planVersion: 1, objectVersion: hAlias.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b1', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: null, sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r1', attempt: 1, actualModel: null },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh-audit', principalRef: null, sessionRef: 's-a1', parentSessionRef: null, contextFrom: [], blindInputRef: 'blind', sourceRef: 'a1', actualModel: 'claude-1' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: hAlias.docRel, evidenceBlob: hAlias.docBlob, locator: 'doc.md#Section A', observed: 'Section A verified', counterEvidence: 'Checked WRONG-BLOB', decision: 'confirm' }],
    sources: s3,
  });
  hAlias.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: hAlias.docRel, executedBy: 'b1', reviewRef: 'rev-doc' }]);
  const rAlias = runCheck(hAlias);
  assert.equal(rAlias.status, 1);
  assert.ok((JSON.parse(rAlias.stdout).checkCoverage.items[0].reasonCodes as string[]).includes('MISSING_ACTUAL_MODEL'));

  // 4. Same model without blindInputRef
  const hNoBlind = setupProvenanceRepo(t, 'doc-only');
  const s4 = hNoBlind.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-same' }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'gpt-same' }),
  });
  hNoBlind.writeLedger([
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm', modelName: 'gpt-same', executor: 'codex', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: hNoBlind.receiptRel },
  ]);
  hNoBlind.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: hNoBlind.setupSha, planVersion: 1, objectVersion: hNoBlind.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b1', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: null, sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r1', attempt: 1, actualModel: 'gpt-same' },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh-audit', principalRef: null, sessionRef: 's-a1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'a1', actualModel: 'gpt-same' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: hNoBlind.docRel, evidenceBlob: hNoBlind.docBlob, locator: 'doc.md#Section A', observed: 'Section A verified', counterEvidence: 'Checked WRONG-BLOB', decision: 'confirm' }],
    sources: s4,
  });
  hNoBlind.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: hNoBlind.docRel, executedBy: 'b1', reviewRef: 'rev-doc' }]);
  const rNoBlind = runCheck(hNoBlind);
  assert.equal(rNoBlind.status, 1);
  assert.ok((JSON.parse(rNoBlind.stdout).checkCoverage.items[0].reasonCodes as string[]).includes('MISSING_BLIND_INPUT'));
});

// --- G03..G06 ---

test('G03: same actualModel with two distinct non-nested sessions, verified blindInputRef and shared service principal -> exit 0 (independent)', (t) => {
  const h = setupProvenanceRepo(t, 'doc-only');
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 'codex:sess-b', parentSessionRef: null, actualModel: 'gpt-shared' }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 'codex:sess-a', parentSessionRef: null, actualModel: 'gpt-shared' }),
    blind: JSON.stringify({ blind: true, target: h.deliverySha }),
  });
  h.writeLedger([
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm1', modelName: 'gpt-shared', executor: 'codex', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: h.receiptRel },
  ]);
  h.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: h.setupSha, planVersion: 1, objectVersion: h.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b1', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: 'svc-shared-account', sessionRef: 'codex:sess-b', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r1', attempt: 1, actualModel: 'gpt-shared' },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'codex-ro', principalRef: 'svc-shared-account', sessionRef: 'codex:sess-a', parentSessionRef: null, contextFrom: [], blindInputRef: 'blind', sourceRef: 'a1', actualModel: 'gpt-shared' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: h.docRel, evidenceBlob: h.docBlob, locator: 'doc.md#Section A', observed: 'Verified Section A against D', counterEvidence: 'Reject if blob differs from D; matched', decision: 'confirm', objectVersion: h.deliverySha }],
    sources,
  });
  h.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: h.docRel, executedBy: 'b1', reviewRef: 'rev-doc' }]);
  const res = runCheck(h);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const report = JSON.parse(res.stdout) as { ok: boolean; checkCoverage: { items: Array<{ independence: string }> } };
  assert.equal(report.ok, true);
  assert.equal(report.checkCoverage.items[0]?.independence, 'independent');
});

test('G04: document check reviewed by independent human with blob, paragraph and counterEvidence (no fake model/command) -> exit 0', (t) => {
  const h = setupProvenanceRepo(t, 'doc-only');
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-b' }),
    h1: JSON.stringify({ role: 'reviewer', principalRef: 'human:lead-alice' }),
  });
  h.writeLedger([
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm1', modelName: 'gpt-b', executor: 'codex', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: h.receiptRel },
  ]);
  h.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: h.setupSha, planVersion: 1, objectVersion: h.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b1', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: 'human:dev-bob', sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r1', attempt: 1, actualModel: 'gpt-b' },
      { actorRef: 'human-lead', kind: 'human', taskId: 'T-PROV', role: 'reviewer', seat: 'lead', executor: 'human-review', principalRef: 'human:lead-alice', sessionRef: null, parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'h1' },
    ],
    reviews: [{ reviewRef: 'rev-human', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'human-lead', evidencePath: h.docRel, evidenceBlob: h.docBlob, locator: 'doc.md#Section A paragraph 2', observed: 'Human read paragraph 2 and matched blob', counterEvidence: 'Reject if blob differs from D; exact match verified', decision: 'confirm', objectVersion: h.deliverySha }],
    sources,
  });
  h.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: h.docRel, executedBy: 'human-lead', reviewRef: 'rev-human' }]);
  const res = runCheck(h);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const report = JSON.parse(res.stdout) as {
    ok: boolean;
    checkCoverage: { items: Array<{ outcome: string; independence: string; reasonCodes: string[] }> };
  };
  assert.equal(report.ok, true);
  assert.equal(report.checkCoverage.items[0]?.outcome, 'pass');
  assert.equal(report.checkCoverage.items[0]?.independence, 'independent');
  assert.deepEqual(report.checkCoverage.items[0]?.reasonCodes, []);
});

test('G05: initial quota failure then fallback seat succeeds; all attempts retained in attemptsConsidered -> exit 0', (t) => {
  const h = setupProvenanceRepo(t, 'doc-only');
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-primary' }),
    b2: JSON.stringify({ role: 'builder', sessionRef: 's-b2', parentSessionRef: null, actualModel: 'gemini-fallback' }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-auditor' }),
    blind: JSON.stringify({ blind: true }),
  });
  h.writeLedger([
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r-q', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm1', modelName: 'gpt-primary', executor: 'codex', attempt: 1, exitCode: 1, failure: 'quota', signal: '429', durationMs: 5, receiptPath: h.receiptRel },
    { schemaVersion: 1, at: '2026-12-06T00:01:00Z', runId: 'r-q', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm2', modelName: 'gemini-fallback', executor: 'agy', attempt: 2, exitCode: 0, failure: 'none', signal: '', durationMs: 20, receiptPath: h.receiptRel },
  ]);
  h.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: h.setupSha, planVersion: 1, objectVersion: h.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b-quota-fail', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: null, sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r-q', attempt: 1, actualModel: 'gpt-primary' },
      { actorRef: 'b-fallback-ok', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'agy', principalRef: null, sessionRef: 's-b2', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b2', runId: 'r-q', attempt: 2, actualModel: 'gemini-fallback' },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh-audit', principalRef: null, sessionRef: 's-a1', parentSessionRef: null, contextFrom: [], blindInputRef: 'blind', sourceRef: 'a1', actualModel: 'claude-auditor' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: h.docRel, evidenceBlob: h.docBlob, locator: 'doc.md#Section A', observed: 'Verified Section A', counterEvidence: 'Reject if stale; verified D', decision: 'confirm' }],
    sources,
  });
  h.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: h.docRel, executedBy: 'b-fallback-ok', reviewRef: 'rev-doc' }]);
  const res = runCheck(h);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const report = JSON.parse(res.stdout) as { ok: boolean; checkCoverage: { attemptsConsidered: Array<{ actorRef: string; failure: string | null }> } };
  assert.equal(report.ok, true);
  assert.ok(report.checkCoverage.attemptsConsidered.some((a) => a.actorRef === 'b-quota-fail' && a.failure === 'quota'));
});

test('G06: DSH native session audit without flow-run row keeps kind=session and passes with independent inventory', (t) => {
  const h = setupProvenanceRepo(t, 'automated-and-doc');
  const sources = h.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 'dsh:build-native', parentSessionRef: 'dsh:lead-dispatch', actualModel: 'hydrogen-high', dispatcherOnly: true, noImplContext: true }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 'dsh:audit-native', parentSessionRef: 'dsh:lead-dispatch', actualModel: 'deepseek-audit', dispatcherOnly: true, noImplContext: true }),
    blind: JSON.stringify({ blind: true }),
  });
  h.writeLedger([]); // No flow-run rows at all for DSH native sessions!
  h.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: h.setupSha, planVersion: 1, objectVersion: h.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'dsh-build', kind: 'session', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'dsh-subagent', principalRef: null, sessionRef: 'dsh:build-native', parentSessionRef: 'dsh:lead-dispatch', contextFrom: [], blindInputRef: null, sourceRef: 'b1', actualModel: 'hydrogen-high' },
      { actorRef: 'dsh-audit', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh-subagent', principalRef: null, sessionRef: 'dsh:audit-native', parentSessionRef: 'dsh:lead-dispatch', contextFrom: [], blindInputRef: 'blind', sourceRef: 'a1', actualModel: 'deepseek-audit' },
    ],
    reviews: [
      { reviewRef: 'rev-auto', checkId: 'AUTO-CHECK', criterionId: 'C1', caseId: 'BAD-INPUT', actorRef: 'dsh-audit', evidencePath: h.obsRel, evidenceBlob: h.obsBlob, locator: 'obs.json CONTROL + BAD-INPUT', observed: 'CONTROL=0 and BAD-INPUT=2', counterEvidence: 'Reject if missing BAD-INPUT; present', decision: 'confirm', objectVersion: h.deliverySha },
      { reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C2', caseId: 'STALE-DOC', actorRef: 'dsh-audit', evidencePath: h.docRel, evidenceBlob: h.docBlob, locator: 'doc.md#Section A', observed: 'Section A matches D', counterEvidence: 'Reject if stale; matches D', decision: 'confirm', objectVersion: h.deliverySha },
    ],
    sources,
  });
  h.commitReceipt([
    { checkId: 'AUTO-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: h.obsRel, executedBy: 'dsh-build', reviewRef: 'rev-auto' },
    { checkId: 'DOC-CHECK', criterionId: 'C2', state: 'executed', outcome: 'pass', evidencePath: h.docRel, executedBy: 'dsh-build', reviewRef: 'rev-doc' },
  ]);
  const res = runCheck(h);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const report = JSON.parse(res.stdout) as {
    ok: boolean;
    checkCoverage: { attemptsConsidered: Array<{ actorRef: string; kind: string }>; items: CoverageItem[] };
  };
  assert.equal(report.ok, true);
  assert.ok(report.checkCoverage.attemptsConsidered.some((a) => a.actorRef === 'dsh-audit' && a.kind === 'session'));
  for (const item of report.checkCoverage.items) {
    assert.equal(item.outcome, 'pass', item.checkId);
    assert.equal(item.independence, 'independent', item.checkId);
    assert.deepEqual(item.reasonCodes, [], item.checkId);
  }
});

const SEAT_ROLES = ['auditor', 'reviewer', 'lead', 'human'] as const;

for (const role of SEAT_ROLES) {
  test(`C1 SEAT-MATRIX ${role} with contract reviewer seat -> exit 0 / pass / independent`, (t) => {
    const c = setupReviewCase(t, {
      reviewerRole: role,
      reviewerSeat: 'lead',
      reviewerKind: role === 'human' ? 'human' : 'session',
    });
    const res = runCheck(c.h);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const report = parseReport(res);
    assert.equal(report.ok, true);
    const item = itemFor(report, 'DOC-CHECK');
    assert.equal(item.outcome, 'pass');
    assert.equal(item.independence, 'independent');
    assert.deepEqual(item.reasonCodes, []);
  });

  test(`C1 SEAT-MATRIX ${role} wrong seat AUDITOR-WRONG-SEAT -> exit 1 / CR-16 / unverified`, (t) => {
    const c = setupReviewCase(t, {
      reviewerRole: role,
      reviewerSeat: 'other-seat',
      reviewerKind: role === 'human' ? 'human' : 'session',
    });
    const res = runCheck(c.h);
    assert.equal(res.status, 1, `${role}: ${res.stdout}${res.stderr}`);
    const report = parseReport(res);
    assert.ok(report.findings.some((f) => f.rule === 'CR-16'), `${role} has no CR-16 finding`);
    const item = itemFor(report, 'DOC-CHECK');
    assert.ok(item.reasonCodes.includes('REVIEW_SEAT_MISMATCH'), `${role}: ${item.reasonCodes.join(',')}`);
    assert.equal(item.outcome, 'unverified', role);
    assert.equal(item.independence, 'unverified', role);
  });
}

for (const role of ['builder', 'ops'] as const) {
  test(`C1 SEAT-MATRIX ${role} as reviewer -> exit 1 / REVIEW_ACTOR_IS_BUILDER / conflict`, (t) => {
    const c = setupReviewCase(t, { reviewerRole: role, reviewerSeat: 'lead' });
    const res = runCheck(c.h);
    assert.equal(res.status, 1, `${role}: ${res.stdout}${res.stderr}`);
    const report = parseReport(res);
    assert.ok(report.findings.some((f) => f.rule === 'CR-16'));
    const item = itemFor(report, 'DOC-CHECK');
    assert.ok(item.reasonCodes.includes('REVIEW_ACTOR_IS_BUILDER'), `${role}: ${item.reasonCodes.join(',')}`);
    assert.equal(item.independence, 'conflict', role);
    assert.equal(item.outcome, 'unverified', role);
  });
}

test('C1 SEAT-MATRIX reviewer seat equals owner -> REVIEW_SEAT_MATCHES_OWNER / conflict', (t) => {
  const c = setupReviewCase(t, { reviewerSeat: 'builder-seat' });
  const res = runCheck(c.h);
  assert.equal(res.status, 1, res.stdout + res.stderr);
  const report = parseReport(res);
  const item = itemFor(report, 'DOC-CHECK');
  assert.ok(item.reasonCodes.includes('REVIEW_SEAT_MATCHES_OWNER'), item.reasonCodes.join(','));
  assert.equal(item.independence, 'conflict');
  assert.equal(item.outcome, 'unverified');
});

test('C1 SEAT-MATRIX wrong seat plus proven lineage conflict -> conflict wins', (t) => {
  const c = setupReviewCase(t, {
    reviewerSeat: 'other-seat',
    mutate: (ctx) => {
      ctx.attempts[1]!.contextFrom = ['builder-1'];
    },
  });
  const res = runCheck(c.h);
  assert.equal(res.status, 1, res.stdout + res.stderr);
  const report = parseReport(res);
  const item = itemFor(report, 'DOC-CHECK');
  assert.ok(item.reasonCodes.includes('REVIEW_SEAT_MISMATCH'), item.reasonCodes.join(','));
  assert.ok(item.reasonCodes.includes('CONFLICT_INHERITS_IMPL_LINEAGE'), item.reasonCodes.join(','));
  assert.equal(item.independence, 'conflict');
  assert.equal(item.outcome, 'unverified');
});

test('C2 CR16-ROW reject then missing reviewer actor keeps both codes (early return)', (t) => {
  const c = setupReviewCase(t, {
    mutate: (ctx) => {
      ctx.review.decision = 'reject';
      ctx.review.actorRef = 'ghost-auditor';
    },
  });
  const res = runCheck(c.h);
  assert.equal(res.status, 1, res.stdout + res.stderr);
  const report = parseReport(res);
  assert.ok(report.findings.some((f) => f.rule === 'CR-16'));
  const item = itemFor(report, 'DOC-CHECK');
  assert.ok(item.reasonCodes.includes('REVIEW_DECISION_REJECT'), item.reasonCodes.join(','));
  assert.ok(item.reasonCodes.includes('REVIEW_ACTOR_NOT_FOUND'), item.reasonCodes.join(','));
  assert.equal(item.outcome, 'unverified');
  assert.equal(item.independence, 'unverified');
});

test('C2 CR16-ROW REJECT-WITH-PASS: rejected row degrades, independent control stays pass/independent', (t) => {
  const c = setupTwoCheckCase(t, (ctx) => {
    ctx.reviews[1]!.decision = 'reject';
  });
  const res = runCheck(c.h);
  assert.equal(res.status, 1, res.stdout + res.stderr);
  const report = parseReport(res);
  assert.ok(report.findings.some((f) => f.rule === 'CR-16' && /rejected/.test(f.message)));
  const rejected = itemFor(report, 'DOC-CHECK');
  assert.ok(rejected.reasonCodes.includes('REVIEW_DECISION_REJECT'), rejected.reasonCodes.join(','));
  assert.equal(rejected.outcome, 'unverified');
  assert.equal(rejected.independence, 'unverified');
  const control = itemFor(report, 'AUTO-CHECK');
  assert.equal(control.outcome, 'pass');
  assert.equal(control.independence, 'independent');
  assert.deepEqual(control.reasonCodes, []);
});

const CR16_CODES = [
  'DUPLICATE_REVIEW_REF',
  'EXECUTED_BY_NOT_FOUND',
  'MISSING_REVIEW_RECORD',
  'REVIEW_ACTOR_NOT_FOUND',
  'REVIEW_CHECK_MISMATCH',
  'REVIEW_EVIDENCE_PATH_MISMATCH',
  'REVIEW_OBJECT_MISMATCH',
  'REVIEW_BLOB_MISMATCH',
  'REVIEW_SOURCE_UNVERIFIED',
  'REVIEW_TEMPLATE_OR_EMPTY',
  'REVIEW_LOCATOR_INCOMPLETE',
  'REVIEW_DECISION_REJECT',
  'REVIEW_DECISION_UNVERIFIED',
  'REVIEW_CONFIRM_ON_FAIL',
  'REVIEW_ACTOR_IS_BUILDER',
  'REVIEW_SEAT_MATCHES_OWNER',
  'REVIEW_SEAT_MISMATCH',
] as const;

interface Cr16CaseResult {
  h: ProvHarness;
  checkId: string;
  independence: 'unverified' | 'conflict';
  outcome: 'unverified' | 'fail';
}

function makeCr16Case(t: { after: (fn: () => void) => void }, code: (typeof CR16_CODES)[number]): Cr16CaseResult {
  const doc = (mutate: (c: ReviewCase) => void): Cr16CaseResult => ({
    h: setupReviewCase(t, { mutate }).h,
    checkId: 'DOC-CHECK',
    independence: 'unverified',
    outcome: 'unverified',
  });
  const docSeat = (
    seat: string,
    role = 'auditor',
    independence: 'unverified' | 'conflict' = 'unverified',
  ): Cr16CaseResult => ({
    h: setupReviewCase(t, { reviewerRole: role, reviewerSeat: seat }).h,
    checkId: 'DOC-CHECK',
    independence,
    outcome: 'unverified',
  });

  switch (code) {
    case 'DUPLICATE_REVIEW_REF': {
      const c = setupTwoCheckCase(t, (ctx) => {
        ctx.rows[1]!.reviewRef = 'rev-auto';
      });
      return { h: c.h, checkId: 'DOC-CHECK', independence: 'unverified', outcome: 'unverified' };
    }
    case 'REVIEW_LOCATOR_INCOMPLETE': {
      const c = setupTwoCheckCase(t, (ctx) => {
        ctx.reviews[0]!.locator = 'obs.json lines 1-2';
      });
      return { h: c.h, checkId: 'AUTO-CHECK', independence: 'unverified', outcome: 'unverified' };
    }
    case 'EXECUTED_BY_NOT_FOUND':
      return doc((ctx) => {
        ctx.row.executedBy = 'ghost-builder';
      });
    case 'MISSING_REVIEW_RECORD':
      return doc((ctx) => {
        ctx.row.reviewRef = 'ghost-review';
      });
    case 'REVIEW_ACTOR_NOT_FOUND':
      return doc((ctx) => {
        ctx.review.actorRef = 'ghost-auditor';
      });
    case 'REVIEW_CHECK_MISMATCH':
      return doc((ctx) => {
        ctx.review.checkId = 'OTHER-CHECK';
      });
    case 'REVIEW_EVIDENCE_PATH_MISMATCH':
      return doc((ctx) => {
        ctx.review.evidencePath = ctx.h.manualRel;
      });
    case 'REVIEW_OBJECT_MISMATCH':
      return doc((ctx) => {
        ctx.review.objectVersion = ctx.h.setupSha;
      });
    case 'REVIEW_BLOB_MISMATCH':
      return doc((ctx) => {
        ctx.review.evidenceBlob = ctx.h.setupSha;
      });
    case 'REVIEW_SOURCE_UNVERIFIED':
      return doc((ctx) => {
        ctx.review.sourceRef = 'missing-src';
      });
    case 'REVIEW_TEMPLATE_OR_EMPTY':
      return doc((ctx) => {
        ctx.review.observed = '已核验';
      });
    case 'REVIEW_DECISION_REJECT':
      return doc((ctx) => {
        ctx.review.decision = 'reject';
      });
    case 'REVIEW_DECISION_UNVERIFIED':
      return doc((ctx) => {
        ctx.review.decision = 'unverified';
      });
    case 'REVIEW_CONFIRM_ON_FAIL':
      return {
        h: setupReviewCase(t, {
          mutate: (ctx) => {
            ctx.row.outcome = 'fail';
          },
        }).h,
        checkId: 'DOC-CHECK',
        independence: 'unverified',
        outcome: 'fail',
      };
    case 'REVIEW_ACTOR_IS_BUILDER':
      return docSeat('lead', 'builder', 'conflict');
    case 'REVIEW_SEAT_MATCHES_OWNER':
      return docSeat('builder-seat', 'auditor', 'conflict');
    case 'REVIEW_SEAT_MISMATCH':
      return docSeat('other-seat', 'auditor', 'unverified');
    default: {
      const exhaustive: never = code;
      throw new Error(`unhandled CR-16 code ${String(exhaustive)}`);
    }
  }
}

for (const code of CR16_CODES) {
  test(`C2 CR16-ROW ${code}: target row degrades and keeps the code`, (t) => {
    const c = makeCr16Case(t, code);
    const res = runCheck(c.h);
    assert.equal(res.status, 1, `${code}: ${res.stdout}${res.stderr}`);
    const report = parseReport(res);
    assert.ok(report.findings.some((f) => f.rule === 'CR-16'), `${code} did not emit CR-16`);
    const item = itemFor(report, c.checkId);
    assert.ok(item.reasonCodes.includes(code), `${code} missing from ${item.reasonCodes.join(',')}`);
    assert.equal(item.independence, c.independence, `${code} independence`);
    assert.equal(item.outcome, c.outcome, `${code} outcome`);
  });
}

test('CR-17 rejects symlink source outside trust root and handles bounded vs unbounded invalid ledger lines', (t) => {
  // 1. Symlink escape in source file
  const hSym = setupProvenanceRepo(t, 'doc-only');
  const outsideFile = join(hSym.dir, 'outside-secret.json');
  writeFileSync(outsideFile, '{"role":"auditor"}', 'utf8');
  symlinkSync(outsideFile, join(hSym.sourcesRoot, 'escape.json'));
  const sources = hSym.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-b' }),
    blind: JSON.stringify({ blind: true }),
  });
  sources.push({ id: 'aud-sym', path: 'escape.json', sha256: sha256('{"role":"auditor"}') });
  hSym.writeLedger([]);
  hSym.writeManifest({
    schemaVersion: 1, taskId: 'T-PROV', setupSha: hSym.setupSha, planVersion: 1, objectVersion: hSym.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b1', kind: 'session', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'dsh', principalRef: null, sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', actualModel: 'gpt-b' },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh', principalRef: null, sessionRef: 's-a1', parentSessionRef: null, contextFrom: [], blindInputRef: 'blind', sourceRef: 'aud-sym', actualModel: 'claude-a' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: hSym.docRel, evidenceBlob: hSym.docBlob, locator: 'doc.md#Section A', observed: 'Section A', counterEvidence: 'Verified', decision: 'confirm' }],
    sources,
  });
  hSym.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: hSym.docRel, executedBy: 'b1', reviewRef: 'rev-doc' }]);
  const rSym = runCheck(hSym);
  assert.equal(rSym.status, 1);
  assert.ok((JSON.parse(rSym.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-17' && /symlink/.test(f.message)));

  // 2. Unbounded invalid ledger line -> exit 1 CR-17; bounded by unrelatedInvalidLedgerCount -> warning only, exit 0
  const hInv = setupProvenanceRepo(t, 'doc-only');
  const sInv = hInv.writeSources({
    inv: JSON.stringify({ relatedTaskIds: ['T-PROV'] }),
    b1: JSON.stringify({ role: 'builder', sessionRef: 's-b1', parentSessionRef: null, actualModel: 'gpt-b' }),
    a1: JSON.stringify({ role: 'auditor', sessionRef: 's-a1', parentSessionRef: null, actualModel: 'claude-a' }),
    blind: JSON.stringify({ blind: true }),
  });
  hInv.writeLedger([
    'CORRUPT JSON LINE',
    { schemaVersion: 1, at: '2026-12-06T00:00:00Z', runId: 'r1', taskId: 'T-PROV', role: 'builder', profile: 'b', model: 'm1', modelName: 'gpt-b', executor: 'codex', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: hInv.receiptRel },
  ]);
  const manifestObj: Record<string, unknown> = {
    schemaVersion: 1, taskId: 'T-PROV', setupSha: hInv.setupSha, planVersion: 1, objectVersion: hInv.deliverySha,
    inventoryRef: 'inv', closed: true, relatedTaskIds: ['T-PROV'],
    attempts: [
      { actorRef: 'b1', kind: 'flow-run', taskId: 'T-PROV', role: 'builder', seat: 'builder-seat', executor: 'codex', principalRef: null, sessionRef: 's-b1', parentSessionRef: null, contextFrom: [], blindInputRef: null, sourceRef: 'b1', runId: 'r1', attempt: 1, actualModel: 'gpt-b' },
      { actorRef: 'a1', kind: 'session', taskId: 'T-PROV', role: 'auditor', seat: 'lead', executor: 'dsh-audit', principalRef: null, sessionRef: 's-a1', parentSessionRef: null, contextFrom: [], blindInputRef: 'blind', sourceRef: 'a1', actualModel: 'claude-a' },
    ],
    reviews: [{ reviewRef: 'rev-doc', checkId: 'DOC-CHECK', criterionId: 'C1', caseId: 'WRONG-BLOB', actorRef: 'a1', evidencePath: hInv.docRel, evidenceBlob: hInv.docBlob, locator: 'doc.md#Section A', observed: 'Section A verified', counterEvidence: 'Checked WRONG-BLOB', decision: 'confirm' }],
    sources: sInv,
  };
  hInv.writeManifest(manifestObj);
  hInv.commitReceipt([{ checkId: 'DOC-CHECK', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: hInv.docRel, executedBy: 'b1', reviewRef: 'rev-doc' }]);
  const rUnbounded = runCheck(hInv);
  assert.equal(rUnbounded.status, 1);
  assert.ok((JSON.parse(rUnbounded.stdout).checkCoverage.items[0].reasonCodes as string[]).includes('LEDGER_INVALID_UNBOUNDED'));

  // Now bound the 1 unrelated invalid ledger line via the independent manifest
  manifestObj.unrelatedInvalidLedgerCount = 1;
  hInv.writeManifest(manifestObj);
  const rBounded = runCheck(hInv);
  assert.equal(rBounded.status, 0, rBounded.stdout + rBounded.stderr);
  const boundedJson = JSON.parse(rBounded.stdout) as { ok: boolean; findings: Array<{ rule: string; severity: string }> };
  assert.equal(boundedJson.ok, true);
  assert.ok(boundedJson.findings.some((f) => f.rule === 'CR-17' && f.severity === 'warning'));
});

function collectBenignReplay(c: ReviewCase, version: { deliverySha: string; docBlob: string }, tag: string) {
  const { h } = c;
  const commandArgs = [
    '-e',
    'const {execFileSync}=require("node:child_process");const s=execFileSync("git",["show",process.argv[1]+":"+process.argv[2]],{encoding:"utf8"}); console.log("replay header"); console.log("Observed "+s.split(/\\r?\\n/).filter(Boolean).at(-1));',
    version.deliverySha,
    h.docRel,
  ];
  // Capture a real, read-only command against this disposable Git fixture.
  const executed = spawnSync(process.execPath, commandArgs, { cwd: h.repo, env: h.env, encoding: 'utf8' });
  assert.equal(executed.status, 0, executed.stderr);
  const observed = executed.stdout.split(/\r?\n/)[1];
  assert.ok(observed?.startsWith('Observed'));
  const review: Record<string, unknown> = {
    ...c.review, evidenceBlob: version.docBlob, objectVersion: version.deliverySha, observed,
    sourceRef: 'execution-' + tag, locator: 'output-' + tag + '.json:2',
  };
  const commit = git(h.repo, ['rev-parse', 'HEAD']);
  const blob = git(h.repo, ['rev-parse', commit + ':' + h.receiptRel]);
  const record = {
    schemaVersion: 1, state: 'executed', taskId: 'T-PROV', planVersion: 1, base: h.setupSha,
    objectVersion: version.deliverySha, receiptCommit: commit, receiptPath: h.receiptRel, receiptBlob: blob,
    actorRef: review.actorRef, reviewRef: review.reviewRef, checkId: review.checkId, criterionId: review.criterionId,
    caseId: review.caseId, evidencePath: h.docRel, evidenceBlob: version.docBlob,
    command: JSON.stringify([process.execPath, ...commandArgs]), exitCode: executed.status,
    outputRef: 'output-' + tag, outputLine: 2, outputSha256: sha256(executed.stdout),
  };
  return { review, record, output: executed.stdout, commit, blob };
}

function publishBenignReplay(
  c: ReviewCase, tag: string, replay: ReturnType<typeof collectBenignReplay>,
  opts: { record?: unknown; output?: string | null; review?: typeof replay.review; version?: string } = {},
) {
  const files: Record<string, string> = { ['execution-' + tag]: JSON.stringify(opts.record ?? replay.record) };
  if (opts.output !== null) files['output-' + tag] = opts.output ?? replay.output;
  const sources = [...c.sources, ...c.h.writeSources(files)];
  const version = opts.version ?? replay.record.objectVersion;
  c.h.writeManifest({ ...c.manifest, objectVersion: version, reviews: [opts.review ?? replay.review], sources }, version);
}

test('A3 replay: same receipt path at D1 and D2 binds distinct versions, captured command and output line', (t) => {
  const c = setupReviewCase(t, { reviewReplay: true });
  const d1 = collectBenignReplay(c, c.h, 'one');
  publishBenignReplay(c, 'one', d1);
  const assertVerified = (r: ReturnType<typeof collectBenignReplay>) => {
    const before = git(c.h.repo, ['status', '--porcelain']);
    const raw = runCheck(c.h);
    assert.equal(raw.status, 0, raw.stdout + raw.stderr);
    const report = parseReport(raw);
    const item = itemFor(report, 'DOC-CHECK');
    assert.equal(item.outcome, 'pass');
    assert.equal(item.independence, 'independent');
    assert.equal(item.replay?.state, 'verified');
    assert.equal(item.replay?.command, r.record.command);
    assert.equal(item.replay?.exitCode, 0);
    assert.equal(item.replay?.outputSha256, sha256(r.output));
    assert.equal(item.replay?.line, 2);
    assert.equal(item.replay?.outputPath, r.record.outputRef + '.json');
    const binding = JSON.parse(raw.stdout).checkCoverage.binding;
    assert.equal(binding.receipt.commit, r.commit);
    assert.equal(binding.receipt.path, c.h.receiptRel);
    assert.equal(binding.receipt.blob, r.blob);
    assert.equal(binding.receipt.sha256, sha256(readFileSync(c.h.receiptAbs)));
    assert.equal(binding.objectVersion, r.record.objectVersion);
    assert.equal(git(c.h.repo, ['status', '--porcelain']), before);
    if (process.env.PF_A3_TRACE === '1') {
      console.log('A3 verified replay', JSON.stringify({
        objectVersion: binding.objectVersion, receipt: binding.receipt,
        evidenceBlob: r.record.evidenceBlob, checkId: item.checkId, replay: item.replay,
      }));
    }
  };
  assertVerified(d1);

  writeFileSync(join(c.h.repo, c.h.docRel), 'Observed sample in the second delivery\n');
  git(c.h.repo, ['add', c.h.docRel]);
  git(c.h.repo, ['commit', '-qm', 'second delivery content']);
  const second = {
    deliverySha: git(c.h.repo, ['rev-parse', 'HEAD']),
    docBlob: git(c.h.repo, ['rev-parse', 'HEAD:' + c.h.docRel]),
  };
  c.h.commitReceipt([c.row], second);
  const d2 = collectBenignReplay(c, second, 'two');
  assert.notEqual(d1.record.objectVersion, d2.record.objectVersion);
  assert.notEqual(d1.blob, d2.blob);
  assert.notEqual(d1.record.evidenceBlob, d2.record.evidenceBlob);
  assert.notEqual(d1.record.outputSha256, d2.record.outputSha256);
  publishBenignReplay(c, 'two', d2, { record: d1.record });
  const stale = runCheck(c.h);
  assert.equal(stale.status, 1, stale.stdout + stale.stderr);
  assert.ok(itemFor(parseReport(stale), 'DOC-CHECK').reasonCodes.includes('REPLAY_VERSION_OR_ID_MISMATCH'));
  publishBenignReplay(c, 'two', d2);
  assertVerified(d2);

  git(c.h.repo, ['checkout', '--quiet', '--detach', d1.commit]);
  assertVerified(d1);
  git(c.h.repo, ['checkout', '--quiet', '--detach', d2.commit]);
  assertVerified(d2);

  // Same facts.head and evidence, yet a later committed receipt is a new carrier.
  writeFileSync(c.h.receiptAbs, readFileSync(c.h.receiptAbs, 'utf8') + '\nReplacement receipt note.\n');
  git(c.h.repo, ['add', c.h.receiptRel]);
  git(c.h.repo, ['commit', '-qm', 'receipt-only update']);
  const oldCarrier = runCheck(c.h);
  assert.equal(oldCarrier.status, 1, oldCarrier.stdout + oldCarrier.stderr);
  assert.ok(itemFor(parseReport(oldCarrier), 'DOC-CHECK').reasonCodes.includes('REPLAY_VERSION_OR_ID_MISMATCH'));
});

test('A3 replay: absent or mismatched archived command and output do not confirm a check', (t) => {
  const c = setupReviewCase(t, { reviewReplay: true });
  const replay = collectBenignReplay(c, c.h, 'only');
  const bad: Array<[string, Parameters<typeof publishBenignReplay>[3]]> = [
    ['REPLAY_VERSION_OR_ID_MISMATCH', { record: { ...replay.record, receiptBlob: c.h.docBlob } }],
    ['REPLAY_VERSION_OR_ID_MISMATCH', { record: { ...replay.record, evidenceBlob: replay.blob } }],
    ['REPLAY_OUTPUT_DIGEST_MISMATCH', { record: { ...replay.record, outputSha256: sha256('different normal sample') } }],
    ['REPLAY_OUTPUT_LINE_MISMATCH', { record: { ...replay.record, outputLine: 1 } }],
    ['REPLAY_OUTPUT_UNAVAILABLE', { output: null }],
    ['REPLAY_COMMAND_OR_EXIT_INVALID', { record: { ...replay.record, command: '' } }],
    ['REPLAY_COMMAND_OR_EXIT_INVALID', { record: { ...replay.record, exitCode: 1 } }],
    ['REPLAY_EXECUTION_INVALID', { record: { exitCode: 0 } }],
    ['REPLAY_CHECK_CASE_MISMATCH', { review: { ...replay.review, caseId: 'DIFFERENT-CASE' },
      record: { ...replay.record, caseId: 'DIFFERENT-CASE' } }],
  ];
  for (const [code, options] of bad) {
    publishBenignReplay(c, 'only', replay, options);
    const raw = runCheck(c.h);
    assert.equal(raw.status, 1, raw.stdout + raw.stderr);
    const item = itemFor(parseReport(raw), 'DOC-CHECK');
    assert.equal(item.outcome, 'unverified', code);
    assert.equal(item.independence, 'unverified', code);
    assert.equal(item.replay?.reasonCode, code);
  }
  // A Builder's raw evidence can be traceable without becoming independent.
  const builderReview = { ...replay.review, actorRef: 'builder-1' };
  publishBenignReplay(c, 'only', replay, { review: builderReview, record: { ...replay.record, actorRef: 'builder-1' } });
  const builderOnly = runCheck(c.h);
  assert.equal(builderOnly.status, 1, builderOnly.stdout + builderOnly.stderr);
  const item = itemFor(parseReport(builderOnly), 'DOC-CHECK');
  assert.equal(item.replay?.state, 'verified');
  assert.equal(item.outcome, 'unverified');
  assert.equal(item.independence, 'conflict');
});

test('A3 replay: legacy provenance remains readable, but exact archived replay is not inferred', (t) => {
  const c = setupReviewCase(t);
  const raw = runCheck(c.h);
  assert.equal(raw.status, 0, raw.stdout + raw.stderr);
  const item = itemFor(parseReport(raw), 'DOC-CHECK');
  assert.equal(item.independence, 'independent', 'historical CR-16/17 evaluation stays readable');
  assert.equal(item.replay?.state, 'unverified');
  assert.equal(item.replay?.reasonCode, 'REVIEW_REPLAY_NOT_REQUIRED');
});
