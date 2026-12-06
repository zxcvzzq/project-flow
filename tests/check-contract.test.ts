import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseTaskPackageJson, TaskPackageError } from '../src/core/task-package.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';
import { acceptManagedRun, ManagedJobInputError } from '../src/commands/managed-job.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(Reflect.get(value, k))).join(',') + '}';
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

function validFormalTask(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'T-CHK-01',
    title: 'Formal check_contract baseline',
    plan_version: 1,
    role: 'builder',
    objective: 'Verify formal check_contract parsing, rendering, and check-return.',
    reviewer: 'lead',
    allowed_paths: [
      'src/**',
      'docs/engineering/evidence/T-CHK-01/**',
      'docs/engineering/tasks/交付-T-CHK-01.md',
    ],
    forbidden_paths: ['package.json'],
    criteria: [
      { id: 'C1', statement: 'First criterion statement', evidence: 'docs/engineering/evidence/T-CHK-01/obs.json' },
      { id: 'C2', statement: 'Second criterion statement', evidence: 'docs/engineering/evidence/T-CHK-01/doc.md' },
    ],
    check_contract: {
      schemaVersion: 1,
      planVersion: 1,
      objectVersion: 'facts.head',
      checks: [
        {
          checkId: 'AUTO-CHECK',
          criterionId: 'C1',
          criticality: 'critical',
          expected: 'Automated check passes and rejects bad input.',
          evidenceMode: 'automated',
          counterexample: {
            caseId: 'BAD-INPUT',
            stimulus: 'Pass invalid input to command.',
            rejectIf: 'Command returns 0 instead of 2.',
          },
          owner: 'builder-seat',
          reviewer: 'lead',
        },
        {
          checkId: 'DOC-CHECK',
          criterionId: 'C2',
          criticality: 'standard',
          expected: 'Document check is independently verified.',
          evidenceMode: 'document',
          counterexample: {
            caseId: 'STALE-DOC',
            stimulus: 'Provide a review pointing to another commit.',
            rejectIf: 'Reviewer accepts stale commit.',
          },
          owner: 'builder-seat',
          reviewer: 'lead',
        },
      ],
    },
    experience: {
      note: 'operator ledger: no match; project ledger: no match; generic library: no match',
    },
    doc_impact: {
      note: 'Test fixture only.',
    },
    ...overrides,
  };
}

interface CleanFormalHarness {
  dir: string;
  repo: string;
  flowHome: string;
  env: NodeJS.ProcessEnv;
  taskRel: string;
  taskAbs: string;
  receiptRel: string;
  receiptAbs: string;
  setupSha: string;
  deliverySha: string;
  obsRel: string;
  docRel: string;
  obsBlob: string;
  docBlob: string;
  sourcesRoot: string;
  task: Record<string, unknown>;
  writeReceiptAndCommit: (
    resultsBody: Record<string, unknown>,
    factsOverrides?: Record<string, unknown>,
    receiptStatus?: string,
  ) => void;
  writeProvenance: (overrideManifest?: (m: Record<string, unknown>) => void) => void;
}

function setupFormalRepo(
  t: { after: (fn: () => void) => void },
  options: {
    taskMutator?: (task: Record<string, unknown>) => void;
    obsMutator?: (obs: Record<string, unknown>) => void;
    withDispatchSeal?: boolean;
  } = {},
): CleanFormalHarness {
  const dir = makeTempDir(t, 'pf-formal-');
  const repo = join(dir, 'repo');
  const flowHome = join(dir, 'flow-home');
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/evidence/T-CHK-01'), { recursive: true });
  mkdirSync(join(repo, 'probes'), { recursive: true });
  mkdirSync(flowHome, { recursive: true });
  initRepo(repo);

  const env = { ...process.env, FLOW_HOME: flowHome };
  const taskRel = 'docs/engineering/tasks/T-CHK-01.task.json';
  const taskAbs = join(repo, taskRel);
  const receiptRel = 'docs/engineering/tasks/交付-T-CHK-01.md';
  const receiptAbs = join(repo, receiptRel);
  const obsRel = 'docs/engineering/evidence/T-CHK-01/obs.json';
  const docRel = 'docs/engineering/evidence/T-CHK-01/doc.md';

  const task = validFormalTask();
  if (options.withDispatchSeal) {
    writeFileSync(join(repo, 'gate.json'), '{"steps":[]}\n', 'utf8');
    writeFileSync(join(repo, 'package.json'), '{"name":"t"}\n', 'utf8');
    writeFileSync(join(repo, 'probes/p1.txt'), 'probe-p1\n', 'utf8');
    const checks = (task.check_contract as { checks: Array<Record<string, unknown>> }).checks;
    (checks[0]!.counterexample as Record<string, unknown>).probeId = 'PROBE-1';
    task.dispatch_contract = {
      schema_version: 1,
      plan_version: 1,
      approval_ref: 'APP-1',
      seal_path: join(dir, 'seal.json'),
      seal_sha256: '0'.repeat(64),
      protected_paths: ['probes/**'],
      probe_ids: ['PROBE-1'],
    };
  }
  if (options.taskMutator) options.taskMutator(task);

  if (options.withDispatchSeal && task.dispatch_contract !== undefined) {
    // Commit non-task assets first so seal can reference HEAD blobs for gate/package/probe.
    writeFileSync(join(repo, 'src/app.ts'), 'export const v = 1;\n', 'utf8');
    git(repo, ['add', '-A']);
    git(repo, ['commit', '-qm', 'pre-setup']);
    const dc = task.dispatch_contract as Record<string, unknown>;
    const { seal_sha256: _ignored, ...dcProj } = dc;
    const projection = sha256(canonical({ ...task, dispatch_contract: dcProj }));
    const sealObj = {
      schema_version: 1,
      task_id: task.id,
      plan_version: dc.plan_version,
      approval: { ref: dc.approval_ref, approver: 'owner', approved_at: '2026-12-06', scope: task.id },
      criteria_sha256: sha256(canonical(task.criteria)),
      assets: [
        { role: 'task_package', path: taskRel, sha256: projection },
        { role: 'gate', path: 'gate.json', sha256: sha256(readFileSync(join(repo, 'gate.json'))) },
        { role: 'package_manifest', path: 'package.json', sha256: sha256(readFileSync(join(repo, 'package.json'))) },
      ],
      probes: [
        {
          probe_id: 'PROBE-1',
          author: 'auditor-1',
          custodian: 'ops-1',
          handoff_ref: 'H-1',
          path: 'probes/p1.txt',
          sha256: sha256(readFileSync(join(repo, 'probes/p1.txt'))),
        },
      ],
    };
    const sealBytes = Buffer.from(JSON.stringify(sealObj, null, 2) + '\n', 'utf8');
    writeFileSync(dc.seal_path as string, sealBytes);
    dc.seal_sha256 = sha256(sealBytes);
  } else {
    writeFileSync(join(repo, 'src/app.ts'), 'export const v = 1;\n', 'utf8');
  }

  writeFileSync(taskAbs, JSON.stringify(task, null, 2) + '\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'setup']);
  const setupSha = git(repo, ['rev-parse', 'HEAD']);

  // Delivery commit D
  writeFileSync(join(repo, 'src/app.ts'), 'export const v = 2;\n', 'utf8');
  const obsPayload: Record<string, unknown> = {
    schemaVersion: 1,
    observations: [
      {
        checkId: 'AUTO-CHECK',
        caseId: 'CONTROL',
        command: 'node --test tests/auto.test.ts --test-name-pattern=CONTROL',
        selector: 'CONTROL positive check',
        state: 'executed',
        expectedExit: 0,
        actualExit: 0,
        observed: '1/1 passed: CONTROL returned exit 0',
      },
      {
        checkId: 'AUTO-CHECK',
        caseId: 'BAD-INPUT',
        ...(options.withDispatchSeal ? { probeId: 'PROBE-1' } : {}),
        command: 'node cli.ts --bad',
        selector: 'BAD-INPUT negative probe',
        state: 'executed',
        expectedExit: 2,
        actualExit: 2,
        observed: 'exit 2 naming invalid input field',
      },
    ],
  };
  if (options.obsMutator) options.obsMutator(obsPayload);
  writeFileSync(join(repo, obsRel), JSON.stringify(obsPayload, null, 2) + '\n', 'utf8');
  writeFileSync(join(repo, docRel), '# Doc Evidence\n\n## Section 1\n\nVerified content line.\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'delivery D']);
  const deliverySha = git(repo, ['rev-parse', 'HEAD']);
  const obsBlob = git(repo, ['rev-parse', `${deliverySha}:${obsRel}`]);
  const docBlob = git(repo, ['rev-parse', `${deliverySha}:${docRel}`]);

  const slug = basename(runnerLedgerPaths(repo, { env }).root);
  const sourcesRoot = options.withDispatchSeal
    ? `${(task.dispatch_contract as Record<string, unknown>).seal_path as string}.sources`
    : join(flowHome, 'provenance', 'projects', slug);

  const writeProvenance = (overrideManifest?: (m: Record<string, unknown>) => void) => {
    mkdirSync(sourcesRoot, { recursive: true });
    const invBytes = JSON.stringify({ relatedTaskIds: [task.id] });
    const buildSrcBytes = JSON.stringify({ role: 'builder', sessionRef: 'codex:build-1', parentSessionRef: null, actualModel: 'gpt-builder' });
    const auditSrcBytes = JSON.stringify({ role: 'auditor', sessionRef: 'claude:audit-1', parentSessionRef: null, actualModel: 'claude-auditor' });
    const blindBytes = JSON.stringify({ blind: true, target: deliverySha });
    writeFileSync(join(sourcesRoot, 'inv.json'), invBytes);
    writeFileSync(join(sourcesRoot, 'build-src.json'), buildSrcBytes);
    writeFileSync(join(sourcesRoot, 'audit-src.json'), auditSrcBytes);
    writeFileSync(join(sourcesRoot, 'blind.json'), blindBytes);

    // Record the flow-run attempt in the real external runner ledger for build-1
    const ledgerPath = runnerLedgerPaths(repo, { env }).agentRuns;
    mkdirSync(join(ledgerPath, '..'), { recursive: true });
    const ledgerRow = {
      schemaVersion: 1,
      at: '2026-12-06T00:00:00.000Z',
      runId: 'run-build-1',
      taskId: task.id,
      role: 'builder',
      reviewer: 'lead',
      profile: 'builder',
      model: 'alias-b',
      modelName: 'gpt-builder',
      executor: 'codex',
      attempt: 1,
      exitCode: 0,
      failure: 'none',
      signal: '',
      durationMs: 100,
      receiptPath: receiptRel,
    };
    writeFileSync(ledgerPath, JSON.stringify(ledgerRow) + '\n', 'utf8');

    const manifest: Record<string, unknown> = {
      schemaVersion: 1,
      taskId: task.id,
      setupSha,
      planVersion: 1,
      ...(options.withDispatchSeal ? { sealSha256: (task.dispatch_contract as Record<string, unknown>).seal_sha256 } : {}),
      objectVersion: deliverySha,
      inventoryRef: 'src-inv',
      closed: true,
      relatedTaskIds: [task.id],
      attempts: [
        {
          actorRef: 'attempt-build-1',
          kind: 'flow-run',
          taskId: task.id,
          role: 'builder',
          seat: 'builder-seat',
          executor: 'codex',
          principalRef: 'user-b',
          sessionRef: 'codex:build-1',
          parentSessionRef: null,
          contextFrom: [],
          blindInputRef: null,
          sourceRef: 'src-build',
          runId: 'run-build-1',
          attempt: 1,
          actualModel: 'gpt-builder',
        },
        {
          actorRef: 'audit-session-1',
          kind: 'session',
          taskId: task.id,
          role: 'auditor',
          seat: 'lead',
          executor: 'dsh-audit',
          principalRef: 'user-a',
          sessionRef: 'claude:audit-1',
          parentSessionRef: null,
          contextFrom: [],
          blindInputRef: 'src-blind',
          sourceRef: 'src-audit',
          actualModel: 'claude-auditor',
        },
      ],
      reviews: [
        {
          reviewRef: 'rev-auto',
          checkId: 'AUTO-CHECK',
          criterionId: 'C1',
          caseId: 'BAD-INPUT',
          actorRef: 'audit-session-1',
          evidencePath: obsRel,
          evidenceBlob: obsBlob,
          locator: 'obs.json CONTROL + BAD-INPUT',
          observed: 'CONTROL exit 0 and BAD-INPUT exit 2 verified on delivery D',
          counterEvidence: 'Reject if CONTROL != 0 or BAD-INPUT observation missing.',
          decision: 'confirm',
          objectVersion: deliverySha,
        },
        {
          reviewRef: 'rev-doc',
          checkId: 'DOC-CHECK',
          criterionId: 'C2',
          caseId: 'STALE-DOC',
          actorRef: 'audit-session-1',
          evidencePath: docRel,
          evidenceBlob: docBlob,
          locator: 'doc.md#Section 1',
          observed: 'Document blob and Section 1 match delivery commit D.',
          counterEvidence: 'Reject if review cites a stale commit; confirmed against D.',
          decision: 'confirm',
          objectVersion: deliverySha,
        },
      ],
      sources: [
        { id: 'src-inv', path: 'inv.json', sha256: sha256(invBytes) },
        { id: 'src-build', path: 'build-src.json', sha256: sha256(buildSrcBytes) },
        { id: 'src-audit', path: 'audit-src.json', sha256: sha256(auditSrcBytes) },
        { id: 'src-blind', path: 'blind.json', sha256: sha256(blindBytes) },
      ],
    };
    if (overrideManifest) overrideManifest(manifest);
    writeFileSync(join(sourcesRoot, `${deliverySha}.json`), JSON.stringify(manifest, null, 2), 'utf8');
  };

  const writeReceiptAndCommit = (
    resultsBody: Record<string, unknown>,
    factsOverrides: Record<string, unknown> = {},
    receiptStatus = 'READY_FOR_REVIEW',
  ) => {
    const facts = {
      base: setupSha,
      head: deliverySha,
      changedCount: 3,
      commands: [{ command: 'npm run check', exitCode: 0, total: 10, passed: 10, failed: 0 }],
      evidence: [
        { path: obsRel, blob: obsBlob },
        { path: docRel, blob: docBlob },
      ],
      ...factsOverrides,
    };
    const md = `---
title: 交付记录 · ${String(task.id)}
doc_type: delivery_receipt
status: ${receiptStatus}
owner: builder-seat
last_verified: 2026-12-06
verified_against: ${deliverySha}
---

# 交付记录：${String(task.id)}

## 一句话结果

完成检查项实现。

## 变更文件

- \`src/app.ts\`
- \`${obsRel}\`
- \`${docRel}\`
- \`${receiptRel}\`

## 逐条判据结论

- C1: 已验证 AUTO-CHECK
- C2: 已验证 DOC-CHECK

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。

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
    taskRel,
    taskAbs,
    receiptRel,
    receiptAbs,
    setupSha,
    deliverySha,
    obsRel,
    docRel,
    obsBlob,
    docBlob,
    sourcesRoot,
    task,
    writeReceiptAndCommit,
    writeProvenance,
  };
}

function cleanResultsBody(h: CleanFormalHarness): Record<string, unknown> {
  return {
    schemaVersion: 1,
    taskId: h.task.id,
    planVersion: 1,
    ...(h.task.dispatch_contract !== undefined
      ? { sealSha256: (h.task.dispatch_contract as Record<string, unknown>).seal_sha256 }
      : {}),
    objectVersion: h.deliverySha,
    results: [
      {
        checkId: 'AUTO-CHECK',
        criterionId: 'C1',
        state: 'executed',
        outcome: 'pass',
        evidencePath: h.obsRel,
        executedBy: 'attempt-build-1',
        reviewRef: 'rev-auto',
      },
      {
        checkId: 'DOC-CHECK',
        criterionId: 'C2',
        state: 'executed',
        outcome: 'pass',
        evidencePath: h.docRel,
        executedBy: 'attempt-build-1',
        reviewRef: 'rev-doc',
      },
    ],
  };
}

// --- C1 tests ---

test('C1 shared parser accepts valid check_contract and exposes checkContract on TaskPackageCommon', () => {
  const parsed = parseTaskPackageJson(JSON.stringify(validFormalTask()));
  assert.ok(parsed.task.checkContract !== undefined);
  assert.equal(parsed.task.checkContract.schemaVersion, 1);
  assert.equal(parsed.task.checkContract.planVersion, 1);
  assert.equal(parsed.task.checkContract.objectVersion, 'facts.head');
  assert.equal(parsed.task.checkContract.checks.length, 2);
});

test('C1 cross-entry consistency: bad check_contract (evidenceMode: auto) exits 2 with zero side effects across all entries', (t) => {
  const dir = makeTempDir(t, 'pf-c1-bad-mode-');
  const repo = join(dir, 'repo');
  const flowHome = join(dir, 'flow-home');
  mkdirSync(repo, { recursive: true });
  mkdirSync(flowHome, { recursive: true });
  initRepo(repo);
  writeFileSync(join(repo, 'README.md'), 'init\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'init']);

  const task = validFormalTask();
  ((task.check_contract as Record<string, unknown>).checks as Array<Record<string, unknown>>)[0]!.evidenceMode = 'auto';
  const taskPath = join(repo, 'bad.task.json');
  writeFileSync(taskPath, JSON.stringify(task, null, 2), 'utf8');

  const receiptPath = join(repo, 'receipt.md');
  writeFileSync(receiptPath, '---\ntitle: r\ndoc_type: delivery_receipt\nstatus: READY\nowner: b\nlast_verified: 2026-12-06\nverified_against: HEAD\n---\n', 'utf8');

  const sentinel = join(dir, 'executor-started');
  const modelsPath = join(dir, 'models.json');
  writeFileSync(modelsPath, JSON.stringify({
    schemaVersion: 1,
    executors: { local: { command: [process.execPath, '-e', `require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'started')`] } },
    models: { probe: { executor: 'local', model: 'fixture' } },
    profiles: { probe: { prefer: ['probe'] } },
    retry: { maxAttempts: 1 },
  }), 'utf8');

  const env = { ...process.env, FLOW_HOME: flowHome };

  assert.throws(
    () => parseTaskPackageJson(readFileSync(taskPath, 'utf8')),
    (err: unknown) => err instanceof TaskPackageError && /evidenceMode/.test(err.message),
  );

  const briefOut = join(dir, 'brief.md');
  const briefRes = runCli(['brief', `--task=${taskPath}`, `--out=${briefOut}`], repo, env);
  assert.equal(briefRes.status, 2);
  assert.match(briefRes.stderr, /evidenceMode/);
  assert.equal(briefRes.stdout, '');
  assert.equal(existsSync(briefOut), false);

  const promptOut = join(dir, 'prompt.md');
  const dispRes = runCli(['dispatch', `--task=${taskPath}`, `--out=${promptOut}`], repo, env);
  assert.equal(dispRes.status, 2);
  assert.match(dispRes.stderr, /evidenceMode/);
  assert.equal(dispRes.stdout, '');
  assert.equal(existsSync(promptOut), false);

  const runRes = runCli(['run', `--dir=${repo}`, `--task=${taskPath}`, `--models=${modelsPath}`, '--profile=probe'], repo, env);
  assert.equal(runRes.status, 2);
  assert.match(runRes.stderr, /evidenceMode/);
  assert.equal(runRes.stdout, '');
  assert.equal(existsSync(sentinel), false);
  assert.equal(existsSync(join(flowHome, 'runner-ledger')), false);
  assert.equal(existsSync(join(repo, 'docs/engineering/evidence/agent-runs.jsonl')), false);
  assert.equal(existsSync(join(repo, 'docs/engineering/evidence/quota.jsonl')), false);

  const ledgerRoot = join(dir, 'job-ledger');
  assert.throws(
    () => acceptManagedRun({ dir: repo, taskPath, ledgerRoot }),
    (err: unknown) => err instanceof ManagedJobInputError && /evidenceMode/.test(err.message),
  );
  assert.equal(existsSync(join(ledgerRoot, 'runs')), false);

  const crRes = runCli(['check-return', `--repo=${repo}`, `--task=${taskPath}`, `--receipt=${receiptPath}`, '--base=HEAD'], repo, env);
  assert.equal(crRes.status, 2);
  assert.match(crRes.stderr, /evidenceMode/);
  assert.equal(crRes.stdout, '');
});

test('C1 formal brief preserves contract order, expected, counterexample, evidenceMode and seats deterministically', (t) => {
  const dir = makeTempDir(t, 'pf-c1-brief-');
  const taskPath = join(dir, 'task.json');
  writeFileSync(taskPath, JSON.stringify(validFormalTask(), null, 2), 'utf8');
  const r1 = runCli(['brief', `--task=${taskPath}`], ROOT);
  const r2 = runCli(['brief', `--task=${taskPath}`], ROOT);
  assert.equal(r1.status, 0, r1.stderr);
  assert.equal(r1.stdout, r2.stdout, 'formal brief must be deterministic');
  assert.match(r1.stdout, /## Check contract/);
  const idxAuto = r1.stdout.indexOf('### AUTO-CHECK (C1)');
  const idxDoc = r1.stdout.indexOf('### DOC-CHECK (C2)');
  assert.ok(idxAuto > 0 && idxDoc > idxAuto, 'contract checks must appear in contract order');
  assert.match(r1.stdout, /- Evidence mode: automated/);
  assert.match(r1.stdout, /BAD-INPUT/);
  assert.match(r1.stdout, /owner=builder-seat, reviewer=lead/);
});

// --- B01..B03, B16 (input validation, exit 2) ---

test('B01: criterion C2 with no check referencing it exits 2 and names C2', () => {
  const task = validFormalTask();
  const cc = task.check_contract as { checks: Array<Record<string, unknown>> };
  cc.checks = [cc.checks[0]!]; // only C1 mapped, C2 unmapped
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(task)),
    (err: unknown) => err instanceof TaskPackageError && /\bC2\b/.test(err.message),
  );
});

test('B02: duplicate checkId and duplicate formal criterion id each exit 2 naming the duplicate key', () => {
  const dupCheck = validFormalTask();
  const checks = (dupCheck.check_contract as { checks: Array<Record<string, unknown>> }).checks;
  checks[1]!.checkId = 'AUTO-CHECK';
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(dupCheck)),
    (err: unknown) => err instanceof TaskPackageError && /AUTO-CHECK/.test(err.message),
  );

  const dupCrit = validFormalTask();
  (dupCrit.criteria as Array<Record<string, unknown>>)[1]!.id = 'C1';
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(dupCrit)),
    (err: unknown) => err instanceof TaskPackageError && /\bC1\b/.test(err.message),
  );
});

test('B03: dangling criterionId C9 and unknown probeId in sealed fixture each exit 2 naming the dangling ID', () => {
  const badCrit = validFormalTask();
  ((badCrit.check_contract as { checks: Array<Record<string, unknown>> }).checks[0]!).criterionId = 'C9';
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(badCrit)),
    (err: unknown) => err instanceof TaskPackageError && /\bC9\b/.test(err.message),
  );

  const badProbe = validFormalTask({
    dispatch_contract: {
      schema_version: 1,
      plan_version: 1,
      approval_ref: 'APP-1',
      seal_path: '/tmp/nonexistent-seal.json',
      seal_sha256: '0'.repeat(64),
      protected_paths: ['probes/**'],
      probe_ids: ['PROBE-1'],
    },
  });
  (((badProbe.check_contract as { checks: Array<Record<string, unknown>> }).checks[0]!).counterexample as Record<string, unknown>).probeId = 'PROBE-UNKNOWN';
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(badProbe)),
    (err: unknown) => err instanceof TaskPackageError && /PROBE-UNKNOWN/.test(err.message),
  );
});

test('B16: criticality typo, evidenceMode auto, and manual check missing rejectIf each exit 2 naming the field', () => {
  const badCrit = validFormalTask();
  ((badCrit.check_contract as { checks: Array<Record<string, unknown>> }).checks[0]!).criticality = 'critcal';
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(badCrit)),
    (err: unknown) => err instanceof TaskPackageError && /criticality/.test(err.message),
  );

  const badMode = validFormalTask();
  ((badMode.check_contract as { checks: Array<Record<string, unknown>> }).checks[0]!).evidenceMode = 'auto';
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(badMode)),
    (err: unknown) => err instanceof TaskPackageError && /evidenceMode/.test(err.message),
  );

  const missingRejectIf = validFormalTask();
  const c1 = ((missingRejectIf.check_contract as { checks: Array<Record<string, unknown>> }).checks[1]!);
  c1.evidenceMode = 'manual';
  delete (c1.counterexample as Record<string, unknown>).rejectIf;
  assert.throws(
    () => parseTaskPackageJson(JSON.stringify(missingRejectIf)),
    (err: unknown) => err instanceof TaskPackageError && /rejectIf/.test(err.message),
  );
});

// --- B04..B08, B14..B15, G01..G02 ---

test('B04: body covers all criteria C1..C2 but ## 检查结果 misses DOC-CHECK -> exit 1 / CR-14 naming DOC-CHECK', (t) => {
  const h = setupFormalRepo(t);
  h.writeProvenance();
  const body = cleanResultsBody(h);
  body.results = (body.results as Array<Record<string, unknown>>).slice(0, 1);
  h.writeReceiptAndCommit(body);

  const res = runCli(
    ['check-return', `--repo=${h.repo}`, `--task=${h.taskAbs}`, `--receipt=${h.receiptAbs}`, `--base=${h.setupSha}`, '--json'],
    h.repo,
    h.env,
  );
  assert.equal(res.status, 1, res.stdout + res.stderr);
  const report = JSON.parse(res.stdout) as { ok: boolean; findings: Array<{ rule: string; message: string }> };
  assert.equal(report.ok, false);
  assert.ok(report.findings.some((f) => f.rule === 'CR-14' && /DOC-CHECK/.test(f.message)));
});

test('B05: duplicate result, unknown checkId, and wrong criterionId each fail with exit 1 / CR-14', (t) => {
  // 1. Duplicate result
  const hDup = setupFormalRepo(t);
  hDup.writeProvenance();
  const bodyDup = cleanResultsBody(hDup);
  const rowsDup = bodyDup.results as Array<Record<string, unknown>>;
  rowsDup.push({ ...rowsDup[0]! });
  hDup.writeReceiptAndCommit(bodyDup);
  const resDup = runCli(['check-return', `--repo=${hDup.repo}`, `--task=${hDup.taskAbs}`, `--receipt=${hDup.receiptAbs}`, `--base=${hDup.setupSha}`, '--json'], hDup.repo, hDup.env);
  assert.equal(resDup.status, 1);
  assert.ok((JSON.parse(resDup.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-14' && /duplicate.*AUTO-CHECK/.test(f.message)));

  // 2. Unknown checkId
  const hUnk = setupFormalRepo(t);
  hUnk.writeProvenance();
  const bodyUnk = cleanResultsBody(hUnk);
  (bodyUnk.results as Array<Record<string, unknown>>).push({
    checkId: 'EXTRA-UNKNOWN',
    criterionId: 'C1',
    state: 'executed',
    outcome: 'pass',
    evidencePath: hUnk.obsRel,
    executedBy: 'attempt-build-1',
    reviewRef: 'rev-auto',
  });
  hUnk.writeReceiptAndCommit(bodyUnk);
  const resUnk = runCli(['check-return', `--repo=${hUnk.repo}`, `--task=${hUnk.taskAbs}`, `--receipt=${hUnk.receiptAbs}`, `--base=${hUnk.setupSha}`, '--json'], hUnk.repo, hUnk.env);
  assert.equal(resUnk.status, 1);
  assert.ok((JSON.parse(resUnk.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-14' && /EXTRA-UNKNOWN/.test(f.message)));

  // 3. Wrong criterionId (WRONG-CRITERION)
  const hWrong = setupFormalRepo(t);
  hWrong.writeProvenance();
  const bodyWrong = cleanResultsBody(hWrong);
  ((bodyWrong.results as Array<Record<string, unknown>>)[0]!).criterionId = 'C2';
  hWrong.writeReceiptAndCommit(bodyWrong);
  const resWrong = runCli(['check-return', `--repo=${hWrong.repo}`, `--task=${hWrong.taskAbs}`, `--receipt=${hWrong.receiptAbs}`, `--base=${hWrong.setupSha}`, '--json'], hWrong.repo, hWrong.env);
  assert.equal(resWrong.status, 1);
  const wrongJson = JSON.parse(resWrong.stdout) as {
    findings: Array<{ rule: string; message: string }>;
    checkCoverage: { items: Array<{ checkId: string; reasonCodes: string[] }> };
  };
  assert.ok(wrongJson.findings.some((f) => f.rule === 'CR-14' && /AUTO-CHECK/.test(f.message) && /C2/.test(f.message)));
  assert.ok(wrongJson.checkCoverage.items[0]!.reasonCodes.includes('WRONG_CRITERION'));
});

test('B06: outer suite exit 0 with missing critical observation, and skipped critical check each exit 1 / CR-15 (unverified)', (t) => {
  // 1. Missing observation in obs.json
  const hMiss = setupFormalRepo(t, {
    obsMutator: (obs) => {
      obs.observations = [];
    },
  });
  hMiss.writeProvenance();
  hMiss.writeReceiptAndCommit(cleanResultsBody(hMiss));
  const resMiss = runCli(['check-return', `--repo=${hMiss.repo}`, `--task=${hMiss.taskAbs}`, `--receipt=${hMiss.receiptAbs}`, `--base=${hMiss.setupSha}`, '--json'], hMiss.repo, hMiss.env);
  assert.equal(resMiss.status, 1);
  const missJson = JSON.parse(resMiss.stdout) as {
    findings: Array<{ rule: string }>;
    checkCoverage: { items: Array<{ checkId: string; outcome: string }> };
  };
  assert.ok(missJson.findings.some((f) => f.rule === 'CR-15'));
  assert.equal(missJson.checkCoverage.items.find((i) => i.checkId === 'AUTO-CHECK')?.outcome, 'unverified');

  // 2. Skipped state
  const hSkip = setupFormalRepo(t);
  hSkip.writeProvenance();
  const bodySkip = cleanResultsBody(hSkip);
  (bodySkip.results as Array<Record<string, unknown>>)[0] = {
    checkId: 'AUTO-CHECK',
    criterionId: 'C1',
    state: 'skipped',
    outcome: 'unverified',
    reason: 'skipped for speed',
  };
  hSkip.writeReceiptAndCommit(bodySkip);
  const resSkip = runCli(['check-return', `--repo=${hSkip.repo}`, `--task=${hSkip.taskAbs}`, `--receipt=${hSkip.receiptAbs}`, `--base=${hSkip.setupSha}`, '--json'], hSkip.repo, hSkip.env);
  assert.equal(resSkip.status, 1);
  const skipJson = JSON.parse(resSkip.stdout) as {
    findings: Array<{ rule: string }>;
    checkCoverage: { items: Array<{ checkId: string; outcome: string }> };
  };
  assert.ok(skipJson.findings.some((f) => f.rule === 'CR-15'));
  assert.equal(skipJson.checkCoverage.items.find((i) => i.checkId === 'AUTO-CHECK')?.outcome, 'unverified');
});

test('B07: critical check with CONTROL only, or wrong counterexample caseId each exit 1 / CR-15', (t) => {
  const hOnlyCtrl = setupFormalRepo(t, {
    obsMutator: (obs) => {
      obs.observations = (obs.observations as Array<Record<string, unknown>>).filter((o) => o.caseId === 'CONTROL');
    },
  });
  hOnlyCtrl.writeProvenance();
  hOnlyCtrl.writeReceiptAndCommit(cleanResultsBody(hOnlyCtrl));
  const resCtrl = runCli(['check-return', `--repo=${hOnlyCtrl.repo}`, `--task=${hOnlyCtrl.taskAbs}`, `--receipt=${hOnlyCtrl.receiptAbs}`, `--base=${hOnlyCtrl.setupSha}`, '--json'], hOnlyCtrl.repo, hOnlyCtrl.env);
  assert.equal(resCtrl.status, 1);
  assert.ok((JSON.parse(resCtrl.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-15' && /BAD-INPUT/.test(f.message)));

  const hWrongCe = setupFormalRepo(t, {
    obsMutator: (obs) => {
      const list = obs.observations as Array<Record<string, unknown>>;
      list[1]!.caseId = 'OTHER-NEG';
    },
  });
  hWrongCe.writeProvenance();
  hWrongCe.writeReceiptAndCommit(cleanResultsBody(hWrongCe));
  const resWrongCe = runCli(['check-return', `--repo=${hWrongCe.repo}`, `--task=${hWrongCe.taskAbs}`, `--receipt=${hWrongCe.receiptAbs}`, `--base=${hWrongCe.setupSha}`, '--json'], hWrongCe.repo, hWrongCe.env);
  assert.equal(resWrongCe.status, 1);
  assert.ok((JSON.parse(resWrongCe.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-15' && /BAD-INPUT/.test(f.message)));
});

test('B08: evidence path lacking per-check observation fails CR-15; wrong declared blob fails FACT-05 and stays unverified', (t) => {
  const hNoObs = setupFormalRepo(t, {
    obsMutator: (obs) => {
      const list = obs.observations as Array<Record<string, unknown>>;
      for (const item of list) item.checkId = 'SOME-OTHER-CHECK';
    },
  });
  hNoObs.writeProvenance();
  hNoObs.writeReceiptAndCommit(cleanResultsBody(hNoObs));
  const resNoObs = runCli(['check-return', `--repo=${hNoObs.repo}`, `--task=${hNoObs.taskAbs}`, `--receipt=${hNoObs.receiptAbs}`, `--base=${hNoObs.setupSha}`, '--json'], hNoObs.repo, hNoObs.env);
  assert.equal(resNoObs.status, 1);
  assert.ok((JSON.parse(resNoObs.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-15' && /AUTO-CHECK/.test(f.message)));

  const hWrongBlob = setupFormalRepo(t);
  hWrongBlob.writeProvenance();
  hWrongBlob.writeReceiptAndCommit(cleanResultsBody(hWrongBlob), {
    evidence: [
      { path: hWrongBlob.obsRel, blob: 'f'.repeat(40) },
      { path: hWrongBlob.docRel, blob: hWrongBlob.docBlob },
    ],
  });
  const resWrongBlob = runCli(['check-return', `--repo=${hWrongBlob.repo}`, `--task=${hWrongBlob.taskAbs}`, `--receipt=${hWrongBlob.receiptAbs}`, `--base=${hWrongBlob.setupSha}`, '--json'], hWrongBlob.repo, hWrongBlob.env);
  assert.equal(resWrongBlob.status, 1);
  const blobJson = JSON.parse(resWrongBlob.stdout) as {
    findings: Array<{ rule: string }>;
    checkCoverage: { items: Array<{ checkId: string; outcome: string }> };
  };
  assert.ok(blobJson.findings.some((f) => f.rule === 'FACT-05'));
  assert.equal(blobJson.checkCoverage.items.find((i) => i.checkId === 'AUTO-CHECK')?.outcome, 'unverified');
});

test('B14: replaying another objectVersion, old planVersion, or old sealSha256 each fail CR-14', (t) => {
  // 1. Another objectVersion
  const hObj = setupFormalRepo(t);
  hObj.writeProvenance();
  const bodyObj = cleanResultsBody(hObj);
  bodyObj.objectVersion = hObj.setupSha;
  hObj.writeReceiptAndCommit(bodyObj);
  const resObj = runCli(['check-return', `--repo=${hObj.repo}`, `--task=${hObj.taskAbs}`, `--receipt=${hObj.receiptAbs}`, `--base=${hObj.setupSha}`, '--json'], hObj.repo, hObj.env);
  assert.equal(resObj.status, 1);
  assert.ok((JSON.parse(resObj.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-14' && /objectVersion/.test(f.message)));

  // 2. Old planVersion (task upgraded to planVersion=2, receipt replays planVersion=1)
  const hPlan = setupFormalRepo(t, {
    taskMutator: (task) => {
      task.plan_version = 2;
      (task.check_contract as Record<string, unknown>).planVersion = 2;
    },
  });
  hPlan.writeProvenance((m) => {
    m.planVersion = 2;
  });
  const bodyPlan = cleanResultsBody(hPlan);
  bodyPlan.planVersion = 1;
  hPlan.writeReceiptAndCommit(bodyPlan);
  const resPlan = runCli(['check-return', `--repo=${hPlan.repo}`, `--task=${hPlan.taskAbs}`, `--receipt=${hPlan.receiptAbs}`, `--base=${hPlan.setupSha}`, '--json'], hPlan.repo, hPlan.env);
  assert.equal(resPlan.status, 1);
  assert.ok((JSON.parse(resPlan.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-14' && /planVersion/.test(f.message)));

  // 3. Old sealSha256 on sealed task
  const hSeal = setupFormalRepo(t, { withDispatchSeal: true });
  hSeal.writeProvenance();
  const bodySeal = cleanResultsBody(hSeal);
  bodySeal.sealSha256 = 'c'.repeat(64);
  hSeal.writeReceiptAndCommit(bodySeal);
  const resSeal = runCli(['check-return', `--repo=${hSeal.repo}`, `--task=${hSeal.taskAbs}`, `--receipt=${hSeal.receiptAbs}`, `--base=${hSeal.setupSha}`, '--json'], hSeal.repo, hSeal.env);
  assert.equal(resSeal.status, 1);
  assert.ok((JSON.parse(resSeal.stdout).findings as Array<{ rule: string; message: string }>).some((f) => f.rule === 'CR-14' && /sealSha256/.test(f.message)));
});

test('B15: deleting check_contract + ## 检查结果 in worktree exits 2 (setup mismatch); deleting ## 交付事实 in worktree receipt fires FACT-02', (t) => {
  // 1. Delete check_contract from worktree task and ## 检查结果 from receipt while verifying against setup S
  const h1 = setupFormalRepo(t);
  h1.writeProvenance();
  h1.writeReceiptAndCommit(cleanResultsBody(h1));
  const strippedTask = { ...h1.task };
  delete strippedTask.check_contract;
  writeFileSync(h1.taskAbs, JSON.stringify(strippedTask, null, 2), 'utf8');
  const receiptText = readFileSync(h1.receiptAbs, 'utf8');
  writeFileSync(h1.receiptAbs, receiptText.slice(0, receiptText.indexOf('\n## 检查结果')) + '\n', 'utf8');
  const res1 = runCli(['check-return', `--repo=${h1.repo}`, `--task=${h1.taskAbs}`, `--receipt=${h1.receiptAbs}`, `--base=${h1.setupSha}`, '--json'], h1.repo, h1.env);
  assert.equal(res1.status, 2);
  assert.match(res1.stdout, /check_contract/);

  // 2. Delete only ## 交付事实 from working-tree receipt after committing it
  const h2 = setupFormalRepo(t);
  h2.writeProvenance();
  h2.writeReceiptAndCommit(cleanResultsBody(h2));
  const committedText = readFileSync(h2.receiptAbs, 'utf8');
  const factsIdx = committedText.indexOf('\n## 交付事实');
  const resultsIdx = committedText.indexOf('\n## 检查结果');
  writeFileSync(h2.receiptAbs, committedText.slice(0, factsIdx) + committedText.slice(resultsIdx), 'utf8');
  const res2 = runCli(['check-return', `--repo=${h2.repo}`, `--task=${h2.taskAbs}`, `--receipt=${h2.receiptAbs}`, `--base=${h2.setupSha}`, '--json'], h2.repo, h2.env);
  assert.equal(res2.status, 1);
  const json2 = JSON.parse(res2.stdout) as { findings: Array<{ rule: string }> };
  assert.ok(json2.findings.some((f) => f.rule === 'FACT-02'));
  assert.ok(!json2.findings.some((f) => f.rule === 'CR-15'), 'derived checks skip when FACT-02 fails');
});

test('G01: legacy packages (no contract, and dispatch_contract-only) keep exact legacy JSON shape without checkCoverage', (t) => {
  // 1. Legacy good fixture
  const res1 = runCli(
    ['check-return', '--task=tests/fixtures/check-return/good/task.json', '--receipt=tests/fixtures/check-return/good/receipt.md', '--json'],
    ROOT,
  );
  assert.equal(res1.status, 0, res1.stdout + res1.stderr);
  const parsed1 = JSON.parse(res1.stdout) as Record<string, unknown>;
  assert.deepEqual(Object.keys(parsed1).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(Object.hasOwn(parsed1, 'checkCoverage'), false);

  // LEGACY-EXTRA-FIELD counterexample: strict comparison detects an injected checkCoverage field
  assert.throws(() => {
    assert.deepEqual(Object.keys({ ...parsed1, checkCoverage: {} }).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  });

  // 2. Legacy package with ONLY dispatch_contract (no check_contract)
  const dir = makeTempDir(t, 'pf-g01-sealed-legacy-');
  const taskFile = join(dir, 'task.json');
  const receiptFile = join(dir, 'receipt.md');
  writeFileSync(
    taskFile,
    JSON.stringify({
      id: 'T-LEG-SEAL',
      role: 'builder',
      criteria: [{ id: 'C1', statement: 'legacy sealed' }],
      allowed_paths: ['src/**'],
      forbidden_paths: [],
      reviewer: 'lead',
      dispatch_contract: {
        schema_version: 1,
        plan_version: 1,
        approval_ref: 'A-1',
        seal_path: join(dir, 'seal.json'),
        seal_sha256: 'a'.repeat(64),
        protected_paths: ['probes/**'],
        probe_ids: ['P1'],
      },
    }),
    'utf8',
  );
  writeFileSync(
    receiptFile,
    `---
title: 交付记录 · T-LEG-SEAL
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-06
verified_against: HEAD
---

## 变更文件

- \`src/app.ts\`

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 C1 通过。

## 未验证

无

## 自决记录

无

## 需要人工复核

无

## 本次发现

无

## 经验系统交付检查

无新增
`,
    'utf8',
  );
  const res2 = runCli(['check-return', `--task=${taskFile}`, `--receipt=${receiptFile}`, '--json'], ROOT);
  assert.equal(res2.status, 0, res2.stdout + res2.stderr);
  const parsed2 = JSON.parse(res2.stdout) as Record<string, unknown>;
  assert.deepEqual(Object.keys(parsed2).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(Object.hasOwn(parsed2, 'checkCoverage'), false);
});

test('G02: one criterion with two automated checks sharing one evidence file, inner counterexample exit 1 and CONTROL exit 0 -> exit 0', (t) => {
  const h = setupFormalRepo(t, {
    taskMutator: (task) => {
      task.criteria = [{ id: 'C1', statement: 'Shared file two checks', evidence: 'docs/engineering/evidence/T-CHK-01/obs.json' }];
      task.check_contract = {
        schemaVersion: 1,
        planVersion: 1,
        objectVersion: 'facts.head',
        checks: [
          {
            checkId: 'CHECK-ONE',
            criterionId: 'C1',
            criticality: 'critical',
            expected: 'First check passes control and catches negative exit 1.',
            evidenceMode: 'automated',
            counterexample: { caseId: 'NEG-ONE', stimulus: 'bad 1', rejectIf: 'returns 0' },
            owner: 'builder-seat',
            reviewer: 'lead',
          },
          {
            checkId: 'CHECK-TWO',
            criterionId: 'C1',
            criticality: 'standard',
            expected: 'Second check passes control in the same file.',
            evidenceMode: 'automated',
            counterexample: { caseId: 'NEG-TWO', stimulus: 'bad 2', rejectIf: 'fails' },
            owner: 'builder-seat',
            reviewer: 'lead',
          },
        ],
      };
    },
    obsMutator: (obs) => {
      obs.observations = [
        {
          checkId: 'CHECK-ONE',
          caseId: 'CONTROL',
          command: 'node test1.mjs',
          selector: 'CHECK-ONE CONTROL',
          state: 'executed',
          expectedExit: 0,
          actualExit: 0,
          observed: 'CHECK-ONE control exit 0',
        },
        {
          checkId: 'CHECK-ONE',
          caseId: 'NEG-ONE',
          command: 'node test1-neg.mjs',
          selector: 'CHECK-ONE NEG-ONE',
          state: 'executed',
          expectedExit: 1,
          actualExit: 1,
          observed: 'CHECK-ONE negative probe exited 1 as expected',
        },
        {
          checkId: 'CHECK-TWO',
          caseId: 'CONTROL',
          command: 'node test2.mjs',
          selector: 'CHECK-TWO CONTROL',
          state: 'executed',
          expectedExit: 0,
          actualExit: 0,
          observed: 'CHECK-TWO control exit 0',
        },
      ];
    },
  });

  h.writeProvenance((m) => {
    m.reviews = [
      {
        reviewRef: 'rev-1',
        checkId: 'CHECK-ONE',
        criterionId: 'C1',
        caseId: 'NEG-ONE',
        actorRef: 'audit-session-1',
        evidencePath: h.obsRel,
        evidenceBlob: h.obsBlob,
        locator: 'obs.json CHECK-ONE CONTROL + NEG-ONE',
        observed: 'CHECK-ONE CONTROL=0, NEG-ONE=1 verified',
        counterEvidence: 'Reject if NEG-ONE returns 0.',
        decision: 'confirm',
        objectVersion: h.deliverySha,
      },
      {
        reviewRef: 'rev-2',
        checkId: 'CHECK-TWO',
        criterionId: 'C1',
        caseId: 'NEG-TWO',
        actorRef: 'audit-session-1',
        evidencePath: h.obsRel,
        evidenceBlob: h.obsBlob,
        locator: 'obs.json CHECK-TWO CONTROL',
        observed: 'CHECK-TWO CONTROL=0 verified independently',
        counterEvidence: 'Reject if CHECK-TWO observation missing.',
        decision: 'confirm',
        objectVersion: h.deliverySha,
      },
    ];
  });
  h.writeReceiptAndCommit(
    {
      schemaVersion: 1,
      taskId: h.task.id,
      planVersion: 1,
      objectVersion: h.deliverySha,
      results: [
        { checkId: 'CHECK-ONE', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: h.obsRel, executedBy: 'attempt-build-1', reviewRef: 'rev-1' },
        { checkId: 'CHECK-TWO', criterionId: 'C1', state: 'executed', outcome: 'pass', evidencePath: h.obsRel, executedBy: 'attempt-build-1', reviewRef: 'rev-2' },
      ],
    },
    { evidence: [{ path: h.obsRel, blob: h.obsBlob }] },
  );

  const res = runCli(['check-return', `--repo=${h.repo}`, `--task=${h.taskAbs}`, `--receipt=${h.receiptAbs}`, `--base=${h.setupSha}`, '--json'], h.repo, h.env);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const report = JSON.parse(res.stdout) as {
    ok: boolean;
    checkCoverage: { items: Array<{ checkId: string; outcome: string; independence: string; reasonCodes: string[] }> };
  };
  assert.equal(report.ok, true);
  assert.equal(report.checkCoverage.items.length, 2);
  assert.deepEqual(report.checkCoverage.items.map((i) => [i.checkId, i.outcome, i.independence, i.reasonCodes]), [
    ['CHECK-ONE', 'pass', 'independent', []],
    ['CHECK-TWO', 'pass', 'independent', []],
  ]);
});

test('C5 RECEIPT-CHAIN: pending stage receipt exits 1, complete independent sources with a receipt-only commit exit 0, and a non-receipt commit after D is blocked', (t) => {
  const h = setupFormalRepo(t);

  // Stage 1 — builder's pending_review receipt is committed after D; no independent sources exist yet.
  h.writeReceiptAndCommit(
    {
      schemaVersion: 1,
      taskId: h.task.id,
      planVersion: 1,
      objectVersion: h.deliverySha,
      results: [
        { checkId: 'AUTO-CHECK', criterionId: 'C1', state: 'pending_review', outcome: 'unverified', reason: 'independent review pending' },
        { checkId: 'DOC-CHECK', criterionId: 'C2', state: 'pending_review', outcome: 'unverified', reason: 'independent review pending' },
      ],
    },
    {},
    'READY_FOR_REVIEW',
  );

  const stageRes = runCli(
    ['check-return', `--repo=${h.repo}`, `--task=${h.taskAbs}`, `--receipt=${h.receiptAbs}`, `--base=${h.setupSha}`, '--json'],
    h.repo,
    h.env,
  );
  assert.equal(stageRes.status, 1, stageRes.stdout + stageRes.stderr);
  const stageReport = JSON.parse(stageRes.stdout) as {
    ok: boolean;
    findings: Array<{ rule: string; message: string }>;
    checkCoverage: { items: Array<{ checkId: string; state: string; outcome: string; independence: string }> };
  };
  assert.equal(stageReport.ok, false);
  assert.ok(
    stageReport.findings.some((f) => f.rule === 'CR-15' || f.rule === 'CR-16'),
    'a pending_review stage receipt must be blocked by the formal evidence/review layer',
  );
  assert.deepEqual(
    stageReport.checkCoverage.items.map((i) => [i.checkId, i.state, i.outcome, i.independence]),
    [
      ['AUTO-CHECK', 'pending_review', 'unverified', 'unverified'],
      ['DOC-CHECK', 'pending_review', 'unverified', 'unverified'],
    ],
  );

  // Stage 2 — independent sources are complete; only the receipt changes after D.
  h.writeProvenance();
  h.writeReceiptAndCommit(cleanResultsBody(h));

  const finalRes = runCli(
    ['check-return', `--repo=${h.repo}`, `--task=${h.taskAbs}`, `--receipt=${h.receiptAbs}`, `--base=${h.setupSha}`, '--json'],
    h.repo,
    h.env,
  );
  assert.equal(finalRes.status, 0, finalRes.stdout + finalRes.stderr);
  const finalReport = JSON.parse(finalRes.stdout) as {
    ok: boolean;
    summary: { errors: number };
    checkCoverage: { items: Array<{ checkId: string; outcome: string; independence: string }> };
  };
  assert.equal(finalReport.ok, true);
  assert.equal(finalReport.summary.errors, 0);
  assert.deepEqual(finalReport.checkCoverage.items.map((i) => [i.checkId, i.outcome, i.independence]), [
    ['AUTO-CHECK', 'pass', 'independent'],
    ['DOC-CHECK', 'pass', 'independent'],
  ]);

  // Stage 3 — any committed non-receipt path after D must block the final completion.
  writeFileSync(join(h.repo, 'src/extra.ts'), 'export const extra = 1;\n', 'utf8');
  git(h.repo, ['add', 'src/extra.ts']);
  git(h.repo, ['commit', '-qm', 'extra change after delivery D']);

  const staleRes = runCli(
    ['check-return', `--repo=${h.repo}`, `--task=${h.taskAbs}`, `--receipt=${h.receiptAbs}`, `--base=${h.setupSha}`, '--json'],
    h.repo,
    h.env,
  );
  assert.equal(staleRes.status, 1, staleRes.stdout + staleRes.stderr);
  const staleReport = JSON.parse(staleRes.stdout) as { ok: boolean; findings: Array<{ rule: string; message: string }> };
  assert.equal(staleReport.ok, false);
  assert.ok(
    staleReport.findings.some((f) => f.rule === 'FACT-03' && /src\/extra\.ts/.test(f.message)),
    'a non-receipt change committed after D must be reported by FACT-03',
  );
});
