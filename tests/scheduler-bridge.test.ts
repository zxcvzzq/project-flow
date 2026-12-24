import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBudgetInit, runBudgetReserve, runBudgetSettle, runBudgetStatus } from '../src/core/budget-gate.ts';
import {
  SCHED_BRIDGE_ENV,
  SCHED_BRIDGE_MAX_SNIPPET_BYTES,
  SCHED_BRIDGE_PROTOCOL,
  SchedulerBridgeError,
  assertBridgeCommandSafe,
  parseBridgeAck,
  parseDispatchOutcome,
  runBridgeCommand,
  validateDispatchEnvelope,
  writeManualBridgeOutbox,
} from '../src/core/scheduler-bridge.ts';
import type { BridgeAck, DispatchEnvelope, DispatchOutcome } from '../src/core/scheduler-bridge.ts';
import {
  assertAllAuditorsReadOnly,
  executeScheduledDispatch,
  prepareAuditorReadOnlyClone,
  prepareBuilderWorktree,
  runEnqueuePreflightChecks,
  runPostBuilderMechanicalCheck,
  verifyAuditorReadOnlyClone,
} from '../src/commands/scheduler-exec.ts';
import { gitCommonDirOf, gitHeadOf, sha256Bytes, snapshotDigest, snapshotWorktree } from '../src/core/dual-seat.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FLOW_HOME = mkdtempSync(join(tmpdir(), 'flow-sched-bridge-home-'));
process.env.FLOW_HOME = FLOW_HOME;

function tempDir(prefix = 'flow-sched-bridge-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function git(cwd: string, args: string[]): string {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function initRepo(): { repo: string; setup: string } {
  const repo = tempDir('flow-sched-bridge-repo-');
  git(repo, ['init', '--quiet']);
  git(repo, ['config', 'user.name', 'Fixture']);
  git(repo, ['config', 'user.email', 'fixture@example.invalid']);
  writeFileSync(join(repo, 'README.md'), 'seed\n');
  mkdirSync(join(repo, 'src'), { recursive: true });
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 1;\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'setup']);
  return { repo, setup: git(repo, ['rev-parse', 'HEAD']) };
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function baseTask(id: string, role: 'builder' | 'ops' | 'auditor' | 'reviewer' = 'builder', extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    title: `Task ${id}`,
    plan_version: 1,
    role,
    objective: `Exercise scheduler bridge fixtures for ${id}`,
    criteria: [{ id: 'C1', statement: 'The fixture is valid.' }],
    reviewer: 'lead',
    read_only: role === 'auditor' || role === 'reviewer',
    depends_on_steps: [],
    allowed_paths: ['src/**', 'docs/engineering/tasks/**', 'docs/engineering/evidence/**'],
    forbidden_paths: [],
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No documentation changes are required.' },
    delivery: { requireCommit: false, checkReturn: false },
    ...extra,
  };
}

function writeTaskFile(repo: string, id: string, task: Record<string, unknown>): { taskPath: string; taskRel: string } {
  const taskRel = `docs/engineering/tasks/${id}.task.json`;
  const taskPath = join(repo, taskRel);
  writeJson(taskPath, task);
  return { taskPath, taskRel };
}

function validReceipt(taskId: string): string {
  return [
    '---',
    `title: ${taskId}`,
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: builder',
    'last_verified: 2026-12-24',
    'verified_against: test-base',
    '---',
    '',
    `# Delivery ${taskId}`,
    '',
    'C1 receipt evidence.',
    '',
    '## 验证证据',
    '',
    '- 先红: exit 1; 后绿: exit 0.',
    '',
    '## 变更文件',
    '',
    '- `tests/scheduler-bridge.test.ts`',
    '',
    '## 未验证',
    '',
    '无',
    '',
    '## 本次发现',
    '',
    '无新增',
    '',
    '## 经验系统交付检查',
    '',
    '无新增经验/知识/规则',
    '',
    '## 需要决定',
    '',
    '- needs: lead',
    '- blocking: false',
    '- question: Is this ready?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Review can proceed',
    '',
  ].join('\n');
}

function receiptScript(taskId: string): string {
  return [
    "const fs=require('node:fs');",
    "const path=require('node:path');",
    'const target=process.argv[process.argv.length-1];',
    'fs.mkdirSync(path.dirname(target),{recursive:true});',
    `fs.writeFileSync(target,${JSON.stringify(validReceipt(taskId))});`,
  ].join('');
}

interface Bead {
  script?: string;
  stdout?: string;
  stderr?: string;
  code?: number;
  readOnly?: boolean;
  receipt?: boolean;
}

function writeModels(repo: string, options: { beads: Bead[]; maxAttempts?: number; profile?: string; roles?: Record<string, string> }): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  options.beads.forEach((bead, index) => {
    const id = `bead${index}`;
    const script = bead.script ?? `process.stdout.write(${JSON.stringify(bead.stdout ?? '')});process.stderr.write(${JSON.stringify(bead.stderr ?? '')});process.exit(${bead.code ?? 0});`;
    const command = [process.execPath, '-e', script, ...(bead.receipt === true ? ['--', '-o', '{receipt}'] : [])];
    executors[`fake${index}`] = { command, ...(bead.readOnly === true ? { readOnly: true } : {}) };
    models[id] = { executor: `fake${index}`, model: `model-${index}` };
    prefer.push(id);
  });
  const path = join(repo, 'models.json');
  writeJson(path, {
    schemaVersion: 1,
    executors,
    models,
    profiles: { [options.profile ?? 'probe']: { prefer } },
    ...(options.roles !== undefined ? { roles: options.roles } : {}),
    retry: { maxAttempts: options.maxAttempts ?? 3 },
  });
  return path;
}

function makeEnvelope(overrides: Partial<DispatchEnvelope> = {}): DispatchEnvelope {
  return {
    schemaVersion: 1,
    protocol: SCHED_BRIDGE_PROTOCOL,
    dispatchId: 'dispatch-1',
    batchId: 'batch-1',
    taskId: 'T-1',
    role: 'builder',
    readOnly: false,
    workdir: '/tmp/workdir',
    setupCommit: 'a'.repeat(40),
    taskPath: 'docs/engineering/tasks/T-1.task.json',
    bookPath: 'docs/engineering/tasks/任务书-T-1.md',
    promptPath: 'prompts/dispatch-1.md',
    promptSha256: 'b'.repeat(64),
    receiptPath: 'docs/engineering/tasks/交付-T-1.md',
    profile: 'probe',
    modelHint: null,
    resumeSessionId: null,
    timeoutMs: 5000,
    maxFullCheckExclusive: false,
    ...overrides,
  };
}

function makeOutcome(overrides: Partial<DispatchOutcome> = {}): DispatchOutcome {
  return {
    schemaVersion: 1,
    dispatchId: 'dispatch-1',
    transport: 'bridge-command',
    executorLabel: 'mock-bridge',
    modelServed: null,
    sessionId: null,
    exitCode: 0,
    signal: '',
    timedOut: false,
    failureKind: 'none',
    stdoutSnippet: 'ok',
    stderrSnippet: '',
    receiptPresent: false,
    deliveryCommit: null,
    usage: null,
    ...overrides,
  };
}

function initLedger(ledger: string, options: Partial<{ approvalRef: string; unit: string; totalCap: number; perRequestCap: number }> = {}): void {
  const outcome = runBudgetInit({
    ledger,
    approvalRef: options.approvalRef ?? 'APR-1',
    unit: options.unit ?? 'tokens',
    totalCap: String(options.totalCap ?? 100),
    perRequestCap: String(options.perRequestCap ?? 50),
  });
  assert.equal(outcome.exitCode, 0, JSON.stringify(outcome.body));
}

function ledgerState(ledger: string) {
  const outcome = runBudgetStatus(ledger);
  assert.equal(outcome.exitCode, 0, JSON.stringify(outcome.body));
  const state = outcome.body.state;
  assert.ok(state !== undefined);
  return state;
}

function bridgeScript(mode: 'sync' | 'async'): string {
  const ack = mode === 'sync'
    ? "JSON.stringify({schemaVersion:1,protocol:'pf-sched-bridge.v1',dispatchId:msg.dispatchId,accepted:true,mode:'sync',outcome:{schemaVersion:1,dispatchId:msg.dispatchId,transport:'bridge-command',executorLabel:'mock-bridge',modelServed:'mock-model',sessionId:'sess-1',exitCode:0,signal:'',timedOut:false,failureKind:'none',stdoutSnippet:'mock ok',stderrSnippet:'',receiptPresent:true,deliveryCommit:null,usage:{elapsedMs:5,tokens:10,turns:1}}})"
    : "JSON.stringify({schemaVersion:1,protocol:'pf-sched-bridge.v1',dispatchId:msg.dispatchId,accepted:true,mode:'async',sessionRef:'sess-async'})";
  return `const fs=require('node:fs');const msg=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(${ack}+'\\n');`;
}

function nodeCommand(script: string): string {
  return `${JSON.stringify(process.execPath)} -e ${JSON.stringify(script)}`;
}

// ---------------------------------------------------------------------------
// C1 protocol / outbox / red-line guards
// ---------------------------------------------------------------------------

test('C1: validateDispatchEnvelope accepts a complete builder envelope and rejects audit readOnly=false', () => {
  const valid = validateDispatchEnvelope(makeEnvelope());
  assert.equal(valid.protocol, SCHED_BRIDGE_PROTOCOL);
  assert.equal(valid.dispatchId, 'dispatch-1');
  assert.throws(
    () => validateDispatchEnvelope(makeEnvelope({ role: 'auditor', readOnly: false })),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_ENVELOPE',
  );
  assert.throws(
    () => validateDispatchEnvelope(makeEnvelope({ role: 'reviewer', readOnly: false })),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_ENVELOPE',
  );
  assert.equal(validateDispatchEnvelope(makeEnvelope({ role: 'auditor', readOnly: true })).readOnly, true);
});

test('C1: validateDispatchEnvelope rejects bad protocol, commit OID and prompt digest', () => {
  for (const bad of [
    makeEnvelope({ protocol: 'pf-sched-bridge.v2' as unknown as DispatchEnvelope['protocol'] }),
    makeEnvelope({ setupCommit: 'abc123' }),
    makeEnvelope({ promptSha256: 'xyz' }),
    makeEnvelope({ timeoutMs: 0 }),
    makeEnvelope({ dispatchId: '../escape' }),
  ]) {
    assert.throws(
      () => validateDispatchEnvelope(bad),
      (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_ENVELOPE',
    );
  }
});

test('C1: parseBridgeAck checks sync outcome, async sessionRef and dispatchId consistency', () => {
  const envelope = makeEnvelope();
  const sync: BridgeAck = {
    schemaVersion: 1,
    protocol: SCHED_BRIDGE_PROTOCOL,
    dispatchId: envelope.dispatchId,
    accepted: true,
    mode: 'sync',
    outcome: makeOutcome(),
  };
  assert.equal(parseBridgeAck(sync, envelope.dispatchId).outcome?.transport, 'bridge-command');
  assert.throws(
    () => parseBridgeAck(sync, 'other-dispatch'),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_BRIDGE_ACK',
  );
  assert.throws(
    () => parseBridgeAck({ schemaVersion: 1, protocol: SCHED_BRIDGE_PROTOCOL, dispatchId: 'dispatch-1', accepted: true, mode: 'sync' }),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_BRIDGE_ACK',
  );
  assert.throws(
    () => parseBridgeAck({ schemaVersion: 1, protocol: SCHED_BRIDGE_PROTOCOL, dispatchId: 'dispatch-1', accepted: true, mode: 'async' }),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_BRIDGE_ACK',
  );
  const asyncAck = parseBridgeAck({ schemaVersion: 1, protocol: SCHED_BRIDGE_PROTOCOL, dispatchId: 'dispatch-1', accepted: true, mode: 'async', sessionRef: 'sess-9' });
  assert.equal(asyncAck.sessionRef, 'sess-9');
});

test('C1: parseDispatchOutcome truncates oversized snippets to 4096 UTF-8 bytes', () => {
  const long = '汉'.repeat(3000);
  const parsed = parseDispatchOutcome(makeOutcome({ stdoutSnippet: long, stderrSnippet: 'err'.repeat(5000) }));
  assert.ok(Buffer.byteLength(parsed.stdoutSnippet, 'utf8') <= SCHED_BRIDGE_MAX_SNIPPET_BYTES);
  assert.ok(Buffer.byteLength(parsed.stderrSnippet, 'utf8') <= SCHED_BRIDGE_MAX_SNIPPET_BYTES);
  assert.equal(parsed.stdoutSnippet, '汉'.repeat(1365));
  assert.throws(
    () => parseDispatchOutcome(makeOutcome({ transport: 'bogus' as DispatchOutcome['transport'] })),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_DISPATCH_OUTCOME',
  );
  assert.throws(
    () => parseDispatchOutcome(makeOutcome(), 'different-dispatch'),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_DISPATCH_OUTCOME',
  );
});

test('C1: assertBridgeCommandSafe refuses host-port probes but allows ordinary commands', () => {
  assert.doesNotThrow(() => assertBridgeCommandSafe('node bridge.mjs --dispatch'));
  for (const command of ['curl http://127.0.0.1:8787/x', 'nc localhost 8812', 'echo :8787', 'open --port=8812']) {
    assert.throws(
      () => assertBridgeCommandSafe(command),
      (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'FORBIDDEN_BRIDGE_PORT',
    );
  }
  assert.throws(
    () => assertBridgeCommandSafe('   '),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'BRIDGE_BLOCKED',
  );
});

test('C1: writeManualBridgeOutbox writes an atomic outbox file with its digest and no agent-runs ledger', () => {
  const stateDir = join(tempDir(), 'state');
  const envelope = makeEnvelope();
  const result = writeManualBridgeOutbox(stateDir, envelope);
  const expectedPath = join(stateDir, 'outbox', 'dispatch-dispatch-1.json');
  assert.equal(result.outboxPath, expectedPath);
  assert.ok(existsSync(expectedPath));
  const bytes = readFileSync(expectedPath);
  assert.equal(result.envelopeSha256, sha256Bytes(bytes));
  assert.deepEqual(JSON.parse(bytes.toString('utf8')), envelope);
  assert.equal(existsSync(join(stateDir, 'agent-runs.jsonl')), false);
  assert.equal(existsSync(join(stateDir, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl')), false);
  assert.equal(JSON.parse(readFileSync(result.outboxPath, 'utf8')).protocol, SCHED_BRIDGE_PROTOCOL);
});

test('C1: runBridgeCommand fail-closed blocked when no bridge command is named', () => {
  const envelope = makeEnvelope();
  const result = runBridgeCommand({ envelope, env: {} });
  assert.equal(result.status, 'blocked');
  if (result.status === 'blocked') {
    assert.equal(result.outcome.failureKind, 'bridge_blocked');
    assert.equal(result.outcome.exitCode, null);
    assert.equal(result.outcome.dispatchId, envelope.dispatchId);
  }
  assert.equal(JSON.stringify(result).includes('agent-runs'), false);
});

test('C1: runBridgeCommand reads FLOW_SCHED_BRIDGE_CMD env and returns a sync outcome', () => {
  const envelope = makeEnvelope();
  const result = runBridgeCommand({
    envelope,
    env: { ...process.env, [SCHED_BRIDGE_ENV]: nodeCommand(bridgeScript('sync')) },
  });
  assert.equal(result.status, 'sync_outcome');
  if (result.status === 'sync_outcome') {
    assert.equal(result.outcome.dispatchId, envelope.dispatchId);
    assert.equal(result.outcome.failureKind, 'none');
    assert.equal(result.ack.mode, 'sync');
  }
});

test('C1: runBridgeCommand supports async acceptance with a session ref', () => {
  const envelope = makeEnvelope({ dispatchId: 'dispatch-async' });
  const result = runBridgeCommand({ envelope, bridgeCmd: nodeCommand(bridgeScript('async')) });
  assert.equal(result.status, 'async_accepted');
  if (result.status === 'async_accepted') assert.equal(result.sessionRef, 'sess-async');
});

test('C1: runBridgeCommand rejects malformed JSON, multi-line output and mismatched dispatchId', () => {
  const envelope = makeEnvelope();
  for (const stdout of ['not-json', '{"a":1}\n{"b":2}', JSON.stringify({ schemaVersion: 1, protocol: SCHED_BRIDGE_PROTOCOL, dispatchId: 'wrong', accepted: false, mode: 'sync' })]) {
    const script = `process.stdout.write(${JSON.stringify(stdout)});`;
    assert.throws(
      () => runBridgeCommand({ envelope, bridgeCmd: nodeCommand(script) }),
      (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'INVALID_BRIDGE_ACK',
    );
  }
});

test('C1: forbidden port bridge command throws before any child script runs', () => {
  const sentinel = join(tempDir(), 'spawned');
  const script = `require('node:fs').writeFileSync(${JSON.stringify(sentinel)},'x');`;
  assert.throws(
    () => runBridgeCommand({ envelope: makeEnvelope(), bridgeCmd: `${nodeCommand(script)} --port=8787` }),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'FORBIDDEN_BRIDGE_PORT',
  );
  assert.equal(existsSync(sentinel), false);
});

test('C1: a bridge process exiting non-zero is BRIDGE_EXEC_FAILED, never a fake success', () => {
  assert.throws(
    () => runBridgeCommand({ envelope: makeEnvelope(), bridgeCmd: nodeCommand("process.stderr.write('boom');process.exit(3);") }),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'BRIDGE_EXEC_FAILED',
  );
});

// ---------------------------------------------------------------------------
// C2 read-only gate, worktree, clone and mechanical check
// ---------------------------------------------------------------------------

test('C2: assertAllAuditorsReadOnly rejects a writable auditor/reviewer candidate without estimate', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{ readOnly: true }, { readOnly: false }], roles: { auditor: 'probe', reviewer: 'probe' } });
  for (const role of ['auditor', 'reviewer']) {
    const gate = assertAllAuditorsReadOnly(models, role);
    assert.equal(gate.ok, false);
    if (!gate.ok) assert.equal(gate.code, 'AUDITOR_NOT_READONLY');
  }
});

test('C2: assertAllAuditorsReadOnly accepts all-readOnly pools, role mapping and profile overrides', () => {
  const dir = tempDir();
  const models = writeModels(dir, { beads: [{ readOnly: true }, { readOnly: true }], roles: { auditor: 'probe', reviewer: 'probe' } });
  const gate = assertAllAuditorsReadOnly(models, 'auditor');
  assert.deepEqual(gate, { ok: true, profile: 'probe', candidates: ['bead0', 'bead1'] });
  assert.equal(assertAllAuditorsReadOnly(models, 'reviewer', 'probe').ok, true);
  assert.equal(assertAllAuditorsReadOnly(models, 'builder').ok, true);
  const missing = assertAllAuditorsReadOnly(join(dir, 'missing.json'), 'auditor');
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.code, 'MODELS_CONFIG_ERROR');
});

test('C2: prepareBuilderWorktree creates a detached worktree at setupCommit without moving main HEAD', () => {
  const { repo, setup } = initRepo();
  const branchBefore = git(repo, ['symbolic-ref', '--short', 'HEAD']);
  const stateDir = tempDir();
  const prepared = prepareBuilderWorktree({ repoDir: repo, stateDir, taskId: 'T-1', claimId: 'claim-abcdef123', setupCommit: setup });
  assert.equal(prepared.workdir, join(stateDir, 'worktrees', 'T-1-claim-ab'));
  assert.equal(prepared.head, setup);
  assert.equal(gitHeadOf(prepared.workdir), setup);
  assert.equal(git(repo, ['symbolic-ref', '--short', 'HEAD']), branchBefore);
  assert.equal(gitHeadOf(repo), setup);
  assert.equal(snapshotDigest(snapshotWorktree(prepared.workdir)), prepared.baselineSnapshotDigest);
  let detached = false;
  try {
    git(prepared.workdir, ['symbolic-ref', '-q', 'HEAD']);
  } catch {
    detached = true;
  }
  assert.equal(detached, true, 'builder worktree HEAD must be detached');
  writeFileSync(join(prepared.workdir, 'README.md'), 'only in worktree\n');
  assert.equal(readFileSync(join(repo, 'README.md'), 'utf8'), 'seed\n');
});

test('C2: prepareAuditorReadOnlyClone makes an independent clone at targetCommit with a snapshot baseline', () => {
  const { repo, setup } = initRepo();
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'delivery']);
  const target = git(repo, ['rev-parse', 'HEAD']);
  const stateDir = tempDir();
  const clone = prepareAuditorReadOnlyClone({ repoDir: repo, stateDir, taskId: 'T-1', claimId: 'claim-abcdef123', targetCommit: target });
  assert.equal(clone.workdir, join(stateDir, 'clones', 'T-1-claim-ab'));
  assert.equal(clone.head, target);
  assert.equal(clone.targetCommit, target);
  assert.notEqual(gitCommonDirOf(clone.workdir), gitCommonDirOf(repo));
  assert.equal(clone.baselineSnapshotDigest, snapshotDigest(clone.baselineSnapshot));
  assert.notEqual(target, setup);
  assert.equal(readFileSync(join(clone.workdir, 'src', 'app.ts'), 'utf8'), 'export const value = 2;\n');
});

test('C2: verifyAuditorReadOnlyClone detects tampering and HEAD movement, accepts allowed writes and a valid conclusion', () => {
  const { repo } = initRepo();
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 3;\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'delivery']);
  const target = git(repo, ['rev-parse', 'HEAD']);
  const stateDir = tempDir();
  const clone = prepareAuditorReadOnlyClone({ repoDir: repo, stateDir, taskId: 'T-1', claimId: 'claim-1', targetCommit: target });
  const receiptRel = 'docs/engineering/tasks/交付-T-1.md';
  const receiptAbs = join(clone.workdir, receiptRel);
  mkdirSync(dirname(receiptAbs), { recursive: true });
  writeFileSync(receiptAbs, '---\ntitle: audit\ndoc_type: delivery_receipt\n---\n\n## Review conclusion\nACCEPTED_WITH_LIMITATION\n', 'utf8');
  const accepted = verifyAuditorReadOnlyClone({ clone, allowedPaths: ['docs/engineering/tasks/**'], receiptAbsPath: receiptAbs });
  assert.equal(accepted.ok, true, JSON.stringify(accepted));
  assert.equal(accepted.headUnchanged, true);
  assert.equal(accepted.auditConclusion, 'ACCEPTED_WITH_LIMITATION');
  assert.deepEqual(accepted.unexpectedChanges, []);
  writeFileSync(join(clone.workdir, 'tamper.txt'), 'tampered\n');
  const tampered = verifyAuditorReadOnlyClone({ clone, allowedPaths: ['docs/engineering/tasks/**'], receiptAbsPath: receiptAbs });
  assert.equal(tampered.ok, false);
  assert.deepEqual(tampered.unexpectedChanges, [{ path: 'tamper.txt', kind: 'added' }]);
  git(clone.workdir, ['config', 'user.name', 'Fixture']);
  git(clone.workdir, ['config', 'user.email', 'fixture@example.invalid']);
  writeFileSync(join(clone.workdir, 'docs', 'engineering', 'tasks', '交付-T-1.md'), '---\ntitle: audit\ndoc_type: delivery_receipt\n---\n\n## Review conclusion\nACCEPTED_WITH_LIMITATION\n\nchange\n', 'utf8');
  git(clone.workdir, ['add', '-A']);
  git(clone.workdir, ['commit', '--quiet', '-m', 'move head']);
  const moved = verifyAuditorReadOnlyClone({ clone, allowedPaths: ['docs/engineering/tasks/**'], receiptAbsPath: receiptAbs });
  assert.equal(moved.headUnchanged, false);
  assert.equal(moved.ok, false);
});

test('C2: verifyAuditorReadOnlyClone reports a missing or malformed review conclusion', () => {
  const { repo } = initRepo();
  const target = gitHeadOf(repo) as string;
  const stateDir = tempDir();
  const clone = prepareAuditorReadOnlyClone({ repoDir: repo, stateDir, taskId: 'T-1', claimId: 'claim-2', targetCommit: target });
  const receiptAbs = join(stateDir, 'audit-receipt.md');
  writeFileSync(receiptAbs, 'no review conclusion here\n', 'utf8');
  const bad = verifyAuditorReadOnlyClone({ clone, allowedPaths: ['docs/**'], receiptAbsPath: receiptAbs });
  assert.equal(bad.ok, false);
  assert.equal(bad.auditConclusion, null);
  assert.ok(bad.conclusionError !== undefined && bad.conclusionError.length > 0);
  const missing = verifyAuditorReadOnlyClone({ clone, allowedPaths: ['docs/**'], receiptAbsPath: join(stateDir, 'missing.md') });
  assert.equal(missing.ok, false);
  assert.ok(missing.conclusionError?.includes('cannot read audit receipt'));
});

test('C2: runPostBuilderMechanicalCheck rejects a non-descendant commit and a dirty worktree, and invokes delivery check', () => {
  const { repo, setup } = initRepo();
  const task = baseTask('T-MECH');
  const { taskRel } = writeTaskFile(repo, 'T-MECH', task);
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'task fixture']);
  const headBefore = gitHeadOf(repo) as string;
  const receiptRel = 'docs/engineering/tasks/交付-T-MECH.md';
  writeFileSync(join(repo, receiptRel), validReceipt('T-MECH'), 'utf8');
  // HEAD == setupCommit: no strict descendant
  const equal = runPostBuilderMechanicalCheck({ workdir: repo, taskPath: taskRel, receiptPath: receiptRel, setupCommit: headBefore });
  assert.equal(equal.ok, false);
  assert.equal(equal.exitCode, 1);
  assert.ok(equal.rawReport !== undefined, 'runDeliveryCheck must still be invoked');
  assert.ok(equal.findings.some((finding) => finding.code === 'DELIVERY_NOT_DESCENDANT'));
  // Strict descendant but dirty worktree
  const clean = runPostBuilderMechanicalCheck({ workdir: repo, taskPath: taskRel, receiptPath: receiptRel, setupCommit: setup });
  assert.equal(clean.worktreeClean, false);
  assert.equal(clean.ok, false);
  assert.ok(clean.findings.some((finding) => finding.code === 'WORKTREE_DIRTY'));
  assert.ok(clean.rawReport !== undefined);
});

// ---------------------------------------------------------------------------
// C3 preflight, budget lifecycle, dry-run and backend dispatch
// ---------------------------------------------------------------------------

function writePreflightFixture(options: { readOnlyAuditor?: boolean } = {}): { repo: string; setup: string; taskIds: string[]; auditPairs: Array<{ auditorTaskId: string; targetTaskIds: string[] }>; planPath: string } {
  const { repo, setup: initialHead } = initRepo();
  writeTaskFile(repo, 'T-FIX', baseTask('T-FIX', 'builder', {
    repo: { path: repo, head: initialHead },
    allowed_paths: ['src/**', 'docs/engineering/evidence/T-FIX/**', 'docs/engineering/tasks/交付-T-FIX.md'],
  }));
  writeTaskFile(repo, 'T-AUD', baseTask('T-AUD', 'auditor', {
    repo: { path: repo, head: initialHead },
    read_only: options.readOnlyAuditor ?? true,
    depends_on_steps: ['T-FIX'],
    allowed_paths: ['docs/engineering/evidence/T-AUD/**', 'docs/engineering/tasks/交付-T-AUD.md'],
  }));
  const planPath = 'docs/engineering/plans/plan.md';
  mkdirSync(dirname(join(repo, planPath)), { recursive: true });
  writeFileSync(join(repo, planPath), [
    '# Plan',
    '',
    '- docs/engineering/tasks/T-FIX.task.json',
    '- docs/engineering/tasks/T-AUD.task.json',
    '',
  ].join('\n'), 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'tasks and plan']);
  return {
    repo,
    setup: git(repo, ['rev-parse', 'HEAD']),
    taskIds: ['T-FIX', 'T-AUD'],
    auditPairs: [{ auditorTaskId: 'T-AUD', targetTaskIds: ['T-FIX'] }],
    planPath,
  };
}

function preflightManifest(fixture: ReturnType<typeof writePreflightFixture>) {
  return {
    batchId: 'batch-preflight',
    approvalRef: 'APR-1',
    approvedPlanSha256: sha256Bytes(readFileSync(join(fixture.repo, fixture.planPath))),
    setupCommit: fixture.setup,
    planPath: fixture.planPath,
    taskIds: fixture.taskIds,
    auditPairs: fixture.auditPairs,
  };
}

test('C3: runEnqueuePreflightChecks passes all five checks for a consistent plan and audit pair', () => {
  const fixture = writePreflightFixture();
  const result = runEnqueuePreflightChecks({ repoDir: fixture.repo, manifest: preflightManifest(fixture) });
  assert.equal(result.ok, true, JSON.stringify(result.checks, null, 2));
  assert.deepEqual(new Set(result.checks.map((check) => check.check)), new Set(['approval_and_plan_hash', 'intake_snapshot', 'setup_commit', 'task_preflight', 'audit_pair_coverage']));
  assert.equal(result.checks.every((check) => check.ok), true);
  const builder = result.taskDescriptors.find((descriptor) => descriptor.id === 'T-FIX');
  assert.equal(builder?.role, 'builder');
  const auditor = result.taskDescriptors.find((descriptor) => descriptor.id === 'T-AUD');
  assert.deepEqual(auditor?.auditTargets, ['T-FIX']);
  assert.deepEqual(auditor?.dependsOn, ['T-FIX']);
});

test('C3: runEnqueuePreflightChecks rejects a plan hash mismatch and uncovered plan refs', () => {
  const fixture = writePreflightFixture();
  const wrongHash = runEnqueuePreflightChecks({ repoDir: fixture.repo, manifest: { ...preflightManifest(fixture), approvedPlanSha256: '0'.repeat(64) } });
  assert.equal(wrongHash.ok, false);
  assert.ok(wrongHash.checks.some((check) => check.check === 'approval_and_plan_hash' && !check.ok && check.code === 'PLAN_HASH_MISMATCH'));
  const planAbs = join(fixture.repo, fixture.planPath);
  writeFileSync(planAbs, readFileSync(planAbs, 'utf8') + '- docs/engineering/tasks/T-EXTRA.task.json\n', 'utf8');
  const uncovered = runEnqueuePreflightChecks({ repoDir: fixture.repo, manifest: preflightManifest(fixture) });
  assert.equal(uncovered.ok, false);
  assert.ok(uncovered.checks.some((check) => check.check === 'approval_and_plan_hash' && !check.ok && check.code === 'PLAN_TASK_REFS_UNCOVERED'));
});

test('C3: runEnqueuePreflightChecks rejects a writable auditor, missing depends_on target and drifted task files', () => {
  const fixture = writePreflightFixture({ readOnlyAuditor: false });
  const writable = runEnqueuePreflightChecks({ repoDir: fixture.repo, manifest: preflightManifest(fixture) });
  assert.equal(writable.ok, false);
  assert.ok(writable.checks.some((check) => check.check === 'audit_pair_coverage' && !check.ok && check.code === 'AUDITOR_NOT_READONLY'));
  const fixture2 = writePreflightFixture();
  const audPath = join(fixture2.repo, 'docs/engineering/tasks/T-AUD.task.json');
  const aud = JSON.parse(readFileSync(audPath, 'utf8'));
  aud.depends_on_steps = [];
  writeJson(audPath, aud);
  const noDepend = runEnqueuePreflightChecks({ repoDir: fixture2.repo, manifest: preflightManifest(fixture2) });
  assert.equal(noDepend.ok, false);
  assert.ok(noDepend.checks.some((check) => check.check === 'setup_commit' && !check.ok && check.code === 'TASK_BOOK_DRIFT'));
  assert.ok(noDepend.checks.some((check) => check.check === 'audit_pair_coverage' && !check.ok && check.code === 'AUDIT_DEPENDS_MISSING'));
});

test('C3: executeScheduledDispatch dry-run has zero worktree, budget, process or outbox side effects', () => {
  const root = tempDir();
  const stateDir = join(root, 'state');
  const ledger = join(root, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const sentinel = join(root, 'synthetic-called');
  const result = executeScheduledDispatch({
    backend: 'manual-bridge',
    repoDir: root,
    stateDir,
    envelope: makeEnvelope({ dispatchId: 'dry-1' }),
    budgetLedger: ledger,
    budgetApprovalRef: 'APR-1',
    dryRun: true,
    syntheticRunner: () => {
      writeFileSync(sentinel, 'called');
      return makeOutcome({ dispatchId: 'dry-1' });
    },
  });
  assert.equal(result.status, 'dry_run');
  assert.equal(existsSync(stateDir), false);
  assert.equal(existsSync(sentinel), false);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(existsSync(join(root, 'outbox')), false);
});

test('C3: executeScheduledDispatch manual-bridge writes prompt and outbox and never writes agent-runs.jsonl', () => {
  const { repo, setup } = initRepo();
  writeTaskFile(repo, 'T-1', baseTask('T-1'));
  const stateDir = join(tempDir(), 'state');
  const envelope = makeEnvelope({ setupCommit: setup, workdir: repo });
  const result = executeScheduledDispatch({ backend: 'manual-bridge', repoDir: repo, stateDir, envelope });
  assert.equal(result.status, 'manual_outbox');
  assert.equal(result.outboxPath, join(stateDir, 'outbox', 'dispatch-dispatch-1.json'));
  assert.ok(existsSync(result.outboxPath as string));
  assert.ok(existsSync(join(stateDir, 'prompts', 'dispatch-1.md')));
  assert.equal(existsSync(join(stateDir, 'agent-runs.jsonl')), false);
  const tree = readdirSync(join(stateDir, 'outbox'));
  assert.deepEqual(tree, ['dispatch-dispatch-1.json']);
});

test('C3: executeScheduledDispatch bridge-command returns a completed sync outcome', () => {
  const { repo, setup } = initRepo();
  writeTaskFile(repo, 'T-1', baseTask('T-1'));
  const stateDir = join(tempDir(), 'state');
  const envelope = makeEnvelope({ setupCommit: setup, workdir: repo });
  const result = executeScheduledDispatch({
    backend: 'bridge-command',
    repoDir: repo,
    stateDir,
    envelope,
    bridgeCmd: nodeCommand(bridgeScript('sync')),
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.outcome?.transport, 'bridge-command');
  assert.equal(result.outcome?.failureKind, 'none');
  assert.ok(existsSync(join(stateDir, 'prompts', 'dispatch-1.md')));
});

test('C3: executeScheduledDispatch budget reserve denial starts no process and writes no prompt/outbox', () => {
  const root = tempDir();
  const stateDir = join(root, 'state');
  const ledger = join(root, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 60 });
  assert.equal(runBudgetReserve(ledger, 'prior-request').exitCode, 0);
  assert.equal(runBudgetSettle({ ledger, requestId: 'prior-request', usage: '60', complete: true }).exitCode, 0);
  const before = readFileSync(ledger, 'utf8');
  const sentinel = join(root, 'synthetic-called');
  const result = executeScheduledDispatch({
    backend: 'synthetic-fixture',
    repoDir: root,
    stateDir,
    envelope: makeEnvelope({ dispatchId: 'budget-deny' }),
    budgetLedger: ledger,
    budgetApprovalRef: 'APR-1',
    syntheticRunner: () => {
      writeFileSync(sentinel, 'called');
      return makeOutcome({ dispatchId: 'budget-deny' });
    },
  });
  assert.equal(result.status, 'budget_denied');
  assert.equal(result.budgetError?.code, 'INSUFFICIENT_REMAINING');
  assert.equal(existsSync(sentinel), false);
  assert.equal(existsSync(stateDir), false);
  assert.equal(readFileSync(ledger, 'utf8'), before);
});

test('C3: executeScheduledDispatch settles worst-case when the backend throws after reserve', () => {
  const root = tempDir();
  const ledger = join(root, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 60 });
  assert.throws(
    () => executeScheduledDispatch({
      backend: 'synthetic-fixture',
      repoDir: root,
      stateDir: join(root, 'state'),
      envelope: makeEnvelope({ dispatchId: 'budget-throw' }),
      budgetLedger: ledger,
      budgetApprovalRef: 'APR-1',
      syntheticRunner: () => { throw new Error('boom after reserve'); },
    }),
    /boom after reserve/,
  );
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.settlements.length, 1);
  assert.equal(state.settlements[0].requestId, 'pf-budget:budget-throw:attempt:1');
  assert.equal(state.settlements[0].charged, 60);
});

test('C3: executeScheduledDispatch cli-run-task switches candidates on quota and stops on auth', () => {
  const { repo, setup } = initRepo();
  const taskId = 'T-CLI-1';
  writeTaskFile(repo, taskId, baseTask(taskId));
  const stateDir = join(tempDir(), 'state');
  const envelope = makeEnvelope({ dispatchId: 'cli-1', taskId, taskPath: `docs/engineering/tasks/${taskId}.task.json`, bookPath: `docs/engineering/tasks/任务书-${taskId}.md`, setupCommit: setup, workdir: repo, receiptPath: `docs/engineering/tasks/交付-${taskId}.md` });
  const quotaModels = writeModels(repo, {
    beads: [
      { stderr: 'rate limit exceeded', code: 1 },
      { script: receiptScript(taskId), receipt: true },
    ],
    maxAttempts: 2,
  });
  const ok = executeScheduledDispatch({ backend: 'cli-run-task', repoDir: repo, stateDir, envelope, modelsPath: quotaModels });
  assert.equal(ok.status, 'completed');
  assert.equal(ok.outcome?.failureKind, 'none');
  assert.equal(ok.outcome?.exitCode, 0);
  assert.equal(ok.outcome?.transport, 'cli-run-task');
  assert.ok(existsSync(join(repo, 'docs/engineering/tasks', `交付-${taskId}.md`)));
  const authTaskId = 'T-CLI-2';
  writeTaskFile(repo, authTaskId, baseTask(authTaskId));
  const authSentinel = join(repo, 'auth-second-candidate-called');
  const authModels = writeModels(repo, {
    beads: [
      { stderr: 'invalid api key', code: 1 },
      { script: `require('node:fs').writeFileSync(${JSON.stringify(authSentinel)},'x');` + receiptScript(authTaskId), receipt: true },
    ],
    maxAttempts: 2,
  });
  const envelope2 = makeEnvelope({ dispatchId: 'cli-2', taskId: authTaskId, taskPath: `docs/engineering/tasks/${authTaskId}.task.json`, bookPath: `docs/engineering/tasks/任务书-${authTaskId}.md`, setupCommit: setup, workdir: repo, receiptPath: `docs/engineering/tasks/交付-${authTaskId}.md` });
  const auth = executeScheduledDispatch({ backend: 'cli-run-task', repoDir: repo, stateDir, envelope: envelope2, modelsPath: authModels });
  assert.equal(auth.status, 'completed');
  assert.equal(auth.outcome?.failureKind, 'auth');
  assert.equal(existsSync(authSentinel), false, 'auth failure must stop immediately without trying the next candidate');
});

test('C3: executeScheduledDispatch blocks writable auditor pools before any synthetic executor call', () => {
  const root = tempDir();
  const models = writeModels(root, { beads: [{ readOnly: false }] });
  const called = join(root, 'called');
  const envelope = makeEnvelope({ dispatchId: 'audit-1', role: 'auditor', readOnly: true });
  const result = executeScheduledDispatch({
    backend: 'synthetic-fixture',
    repoDir: root,
    stateDir: join(root, 'state'),
    envelope,
    modelsPath: models,
    syntheticRunner: () => {
      writeFileSync(called, 'x');
      return makeOutcome({ dispatchId: 'audit-1' });
    },
  });
  assert.equal(result.status, 'blocked');
  assert.match(result.outcome?.stderrSnippet ?? '', /AUDITOR_NOT_READONLY/);
  assert.equal(existsSync(called), false);
});

test('C3: executeScheduledDispatch passes a controlled synthetic-fixture outcome, and refuses a missing runner', () => {
  const root = tempDir();
  const envelope = makeEnvelope({ dispatchId: 'synth-1' });
  const result = executeScheduledDispatch({
    backend: 'synthetic-fixture',
    repoDir: root,
    stateDir: join(root, 'state'),
    envelope,
    syntheticRunner: (seen) => { assert.equal(seen.dispatchId, 'synth-1'); return makeOutcome({ dispatchId: 'synth-1' }); },
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.outcome?.dispatchId, 'synth-1');
  assert.throws(
    () => executeScheduledDispatch({ backend: 'synthetic-fixture', repoDir: root, stateDir: join(root, 'state'), envelope }),
    (error: unknown) => error instanceof SchedulerBridgeError && error.code === 'BRIDGE_EXEC_FAILED',
  );
});

// ---------------------------------------------------------------------------
// C4 static guard
// ---------------------------------------------------------------------------

test('C4: Wave 1C modules never import Wave 1A/1B scheduler modules', () => {
  for (const rel of ['src/core/scheduler-bridge.ts', 'src/commands/scheduler-exec.ts']) {
    const text = readFileSync(join(ROOT, rel), 'utf8');
    const specifiers = [...text.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1] as string);
    for (const specifier of specifiers) {
      assert.equal(/scheduler(?:-router|-store)?\.ts$/.test(specifier), false, `${rel} must not import ${specifier}`);
      assert.equal(/scheduler-router\.ts$|scheduler-store\.ts$/.test(specifier), false, `${rel} must not import ${specifier}`);
    }
  }
  const bridgeText = readFileSync(join(ROOT, 'src/core/scheduler-bridge.ts'), 'utf8');
  const bridgeSpecifiers = [...bridgeText.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1] as string);
  for (const specifier of bridgeSpecifiers) {
    const allowed = specifier.startsWith('node:') || specifier === '../core/atomic.ts' || specifier === '../core/job-dsh-transport.ts';
    assert.equal(allowed, true, `scheduler-bridge.ts has an unexpected dependency: ${specifier}`);
  }
});
