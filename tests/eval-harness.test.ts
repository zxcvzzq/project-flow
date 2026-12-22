import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EvalHarnessError,
  aggregateArmRecords,
  armAccountingFromEvents,
  computeChargeEstimateU,
  computeReservationU,
  isLoopbackHostname,
  listArmMeterRecords,
  nextArmSeq,
  parseEvalHarnessConfig,
  parseLoopbackHttpUrl,
  parseUsageFromUpstream,
  readRegularFileBytes,
  sha256Hex,
  writeExclusiveOrVerify,
  writeMeterRecordExclusive,
} from '../src/core/eval-harness.ts';
import type { LedgerEvent } from '../src/core/budget-gate.ts';
import type { RawMeterRecord } from '../src/core/eval-harness.ts';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PROXY_CLI = join(REPO_ROOT, 'src/tools/eval-meter-proxy.ts');
const MATRIX_CLI = join(REPO_ROOT, 'src/tools/eval-matrix.ts');
const RATES = { inputMiss: 300, cacheHit: 6, cacheWrite: 300, output: 1200 };

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function baseConfig(root: string): Record<string, any> {
  const hash = 'a'.repeat(64);
  const tasks = ['T1', 'T2', 'T3', 'T4'].map((label, index) => ({
    label,
    taskPath: join(root, 'tasks', 't' + String(index) + '.json'),
    taskSha256: hash,
    bookPath: join(root, 'tasks', 'b' + String(index) + '.md'),
    bookSha256: hash,
  }));
  const arms: Record<string, any>[] = [];
  for (const task of tasks) {
    for (const kind of ['FULL_DISPATCH', 'ROLE_VIEW'] as const) {
      const key = task.label + (kind === 'FULL_DISPATCH' ? '-F' : '-V');
      const arm: Record<string, any> = {
        key,
        taskLabel: task.label,
        kind,
        clonePath: join(root, 'clones', key),
        runtimePath: join(root, 'runtimes', key + '.json'),
        promptPath: join(root, 'prompts', key + '.txt'),
        dispatchId: 'dispatch-' + key,
      };
      if (kind === 'ROLE_VIEW') {
        arm.contractPath = join(root, 'contracts', key + '.md');
        arm.viewPath = join(root, 'views', key + '.txt');
      }
      arms.push(arm);
    }
  }
  return {
    schemaVersion: 1,
    kind: 'pf-eval-harness-config',
    rootDir: root,
    sourceRepo: root,
    evalSourceBase: 'b'.repeat(40),
    approvalRef: 'APPROVAL-EXPLICIT-TEST',
    runtime: { approvedMinutes: 30, approvedExtensionMinutes: 15 },
    tasks,
    arms,
    runOrder: arms.map((arm) => arm.key),
    executor: { command: '/bin/echo', args: ['hello'], env: { PROXY_URL: '{proxyBaseUrl}' }, timeoutMs: 5000 },
    proxy: {
      listenHost: '127.0.0.1',
      listenPort: 0,
      requestPath: '/v1/messages',
      upstreamUrl: 'http://127.0.0.1:43123/v1/messages',
      model: 'fixture-model',
      approvalRef: 'APPROVAL-EXPLICIT-TEST',
      unit: 'u',
      totalCap: 2000000,
      perRequestCap: 400000,
      armSettledCapU: 1000000,
      armRequestCap: 8,
      upstreamTimeoutMs: 5000,
      maxResponseBytes: 1000000,
      ledgerPath: join(root, 'ledger.jsonl'),
      recordsDir: join(root, 'records'),
      rates: { ...RATES },
    },
    permissions: ['read-repository', 'write-allowed-paths'],
    frozenFiles: [{ label: 'model', path: join(root, 'frozen', 'model.json'), sha256: 'c'.repeat(64) }],
    runLabel: 'coretest',
    runEvidenceRoot: join(root, 'evidence'),
    captureRoot: join(root, 'captures'),
    isolationRoot: join(root, 'isolations'),
    resultsPath: join(root, 'results.json'),
    preparedManifestPath: join(root, 'prepared.json'),
    cloneMustNotContain: ['grader.mjs'],
  };
}

function parseOrThrow(config: Record<string, any>) {
  return parseEvalHarnessConfig(JSON.stringify(config), '/tmp/config.json');
}

function makeRecord(overrides: Partial<RawMeterRecord> & { id: string; arm: string; seq: number }): RawMeterRecord {
  return {
    schemaVersion: 1,
    kind: 'pf-eval-meter-record',
    requestPath: '/v1/messages',
    bodyBytes: 100,
    maxTokens: 64,
    model: 'fixture-model',
    reservationU: 100 * 300 + 64 * 1200,
    decision: 'forwarded',
    rejectReason: null,
    status: 200,
    error: null,
    usage: { input: 10, output: 4, cacheRead: 5, cacheWrite: 2 },
    usageSource: 'sse',
    usageComplete: true,
    completionMarker: true,
    usageErrors: [],
    chargeEstimateU: 10 * 300 + 5 * 6 + 2 * 300 + 4 * 1200,
    reservation: { requestId: overrides.id, reservedU: 400000, eventSeq: 2 },
    settle: { chargedU: 8430, eventSeq: 3, reason: 'complete-usage', complete: true, incomplete: false, usageU: 8430 },
    timings: { startedAt: '2026-12-23T00:00:00.000Z', reservedAt: null, forwardedAt: null, responseAt: null, settledAt: null, durationMs: 12 },
    globalStop: null,
    localEstimateAuthority: 'local-estimate-not-official-bill',
    ...overrides,
  };
}

test('config requires every explicit cap, rate, model, approvalRef and path (no defaults)', () => {
  const root = tempDir('pf-eval-core-');
  const config = baseConfig(root);
  const parsed = parseOrThrow(config);
  assert.equal(parsed.proxy.totalCap, 2000000);
  assert.equal(parsed.proxy.perRequestCap, 400000);
  assert.equal(parsed.proxy.armSettledCapU, 1000000);
  assert.equal(parsed.proxy.armRequestCap, 8);
  assert.deepEqual(parsed.proxy.rates, RATES);
  assert.equal(parsed.proxy.model, 'fixture-model');
  assert.equal(parsed.approvalRef, 'APPROVAL-EXPLICIT-TEST');
  for (const mutate of [
    (c: any) => { delete c.proxy.rates.output; },
    (c: any) => { delete c.proxy.totalCap; },
    (c: any) => { delete c.proxy.armSettledCapU; },
    (c: any) => { delete c.approvalRef; },
    (c: any) => { delete c.proxy.upstreamUrl; },
    (c: any) => { delete c.executor.timeoutMs; },
    (c: any) => { delete c.cloneMustNotContain; },
  ]) {
    const broken = baseConfig(root);
    mutate(broken);
    assert.throws(() => parseOrThrow(broken), (error: unknown) => error instanceof EvalHarnessError && error.code === 'CONFIG_INVALID' && error.exitCode === 2);
  }
});

test('config accepts only explicit loopback http upstream/listen values', () => {
  const root = tempDir('pf-eval-core-');
  assert.equal(isLoopbackHostname('127.0.0.1'), true);
  assert.equal(isLoopbackHostname('localhost'), true);
  assert.equal(isLoopbackHostname('example.com'), false);
  assert.equal(parseLoopbackHttpUrl('http://127.0.0.1:8080/v1', 'x').port, '8080');
  for (const bad of ['https://127.0.0.1:8080/v1', 'http://api.example.com/v1', 'http://user:pass@127.0.0.1:8080/v1', 'ftp://127.0.0.1/v1']) {
    assert.throws(() => parseLoopbackHttpUrl(bad, 'upstream'), (error: unknown) => error instanceof EvalHarnessError && error.code === 'CONFIG_INVALID');
  }
  for (const mutate of [
    (c: any) => { c.proxy.upstreamUrl = 'https://api.example.com/anthropic/v1/messages'; },
    (c: any) => { c.proxy.upstreamUrl = 'http://10.0.0.5:8080/v1'; },
    (c: any) => { c.proxy.listenHost = '0.0.0.0'; },
    (c: any) => { c.proxy.listenPort = 70000; },
    (c: any) => { c.proxy.perRequestCap = c.proxy.totalCap + 1; },
  ]) {
    const broken = baseConfig(root);
    mutate(broken);
    assert.throws(() => parseOrThrow(broken), (error: unknown) => error instanceof EvalHarnessError && error.code === 'CONFIG_INVALID');
  }
});

test('config rejects conflicting approvalRef, arm matrix drift and executable-input drift', () => {
  const root = tempDir('pf-eval-core-');
  const cases: Array<(c: any) => void> = [
    (c) => { c.proxy.approvalRef = 'OTHER-APPROVAL'; },
    (c) => { c.arms.splice(7, 1); },
    (c) => { c.arms[1].kind = 'FULL_DISPATCH'; delete c.arms[1].contractPath; delete c.arms[1].viewPath; },
    (c) => { c.arms[0].key = c.arms[1].key; },
    (c) => { c.runOrder = c.runOrder.slice(0, 7); },
    (c) => { c.runOrder[1] = c.runOrder[0]; },
    (c) => { c.runOrder[0] = 'unknown-arm'; },
    (c) => { c.cloneMustNotContain = ['grader/*']; },
    (c) => { c.cloneMustNotContain = []; },
    (c) => { c.frozenFiles = []; },
    (c) => { c.permissions = []; },
    (c) => { c.executor.env.HOME = '/tmp/override'; },
    (c) => { c.executor.env.BAD = '{unknownPlaceholder}'; },
    (c) => { c.arms[1].contractPath = c.arms[1].runtimePath; },
    (c) => { c.arms[0].contractPath = join(root, 'unexpected.md'); },
  ];
  for (const mutate of cases) {
    const broken = baseConfig(root);
    mutate(broken);
    assert.throws(() => parseOrThrow(broken), (error: unknown) => error instanceof EvalHarnessError && error.code === 'CONFIG_INVALID');
  }
});

test('reservation and charge estimates use only the explicit frozen rates and never default missing usage to zero', () => {
  assert.equal(computeReservationU(1000, 4096, RATES), 1000 * 300 + 4096 * 1200);
  assert.equal(computeChargeEstimateU({ input: 100, output: 80, cacheRead: 1000, cacheWrite: 50 }, RATES), 100 * 300 + 1000 * 6 + 50 * 300 + 80 * 1200);
  assert.throws(() => computeReservationU(-1, 10, RATES), (error: unknown) => error instanceof EvalHarnessError && error.code === 'INVALID_BODY_BYTES');
  assert.throws(() => computeReservationU(1, 1, { ...RATES, output: 0 }), (error: unknown) => error instanceof EvalHarnessError);
  assert.throws(() => computeChargeEstimateU({ input: 1, output: 1, cacheRead: 1, cacheWrite: undefined as unknown as number }, RATES), (error: unknown) => error instanceof EvalHarnessError && error.code === 'USAGE_INCOMPLETE');
  assert.throws(() => computeReservationU(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, RATES), (error: unknown) => error instanceof EvalHarnessError && error.code === 'RESERVATION_OVERFLOW');
});

test('SSE usage parser merges message_start/message_delta and requires message_stop plus all four readings', () => {
  const complete = [
    'event: message_start',
    'data: {"type":"message_start","message":{"usage":{"input_tokens":100,"cache_read_input_tokens":1000,"cache_creation_input_tokens":50,"output_tokens":0}}}',
    '',
    'event: message_delta',
    'data: {"type":"message_delta","usage":{"output_tokens":80}}',
    '',
    'event: message_stop',
    'data: {"type":"message_stop"}',
    '',
  ].join('\n');
  const parsed = parseUsageFromUpstream(200, 'text/event-stream', Buffer.from(complete));
  assert.equal(parsed.complete, true);
  assert.equal(parsed.source, 'sse');
  assert.equal(parsed.completionMarker, true);
  assert.deepEqual(parsed.usage, { input: 100, output: 80, cacheRead: 1000, cacheWrite: 50 });
  assert.equal(computeChargeEstimateU(parsed.usage!, RATES), 147000);
  const zeros = 'data: {"type":"message_start","message":{"usage":{"input_tokens":0,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"output_tokens":0}}}\n\ndata: {"type":"message_stop"}\n\n';
  const zeroParsed = parseUsageFromUpstream(200, 'text/event-stream', Buffer.from(zeros));
  assert.equal(zeroParsed.complete, true);
  assert.deepEqual(zeroParsed.usage, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
});

test('SSE parser treats missing reading, missing stop, error events and malformed JSON as incomplete/unknown', () => {
  const missingCacheWrite = 'data: {"type":"message_start","message":{"usage":{"input_tokens":1,"cache_read_input_tokens":2,"output_tokens":3}}}\n\ndata: {"type":"message_stop"}\n\n';
  const p1 = parseUsageFromUpstream(200, 'text/event-stream', Buffer.from(missingCacheWrite));
  assert.equal(p1.complete, false);
  assert.equal(p1.usage, null);
  assert.ok(p1.errors.some((e) => e.includes('cacheWrite')));
  const noStop = 'data: {"type":"message_start","message":{"usage":{"input_tokens":1,"cache_read_input_tokens":2,"cache_creation_input_tokens":3,"output_tokens":4}}}\n\n';
  const p2 = parseUsageFromUpstream(200, 'text/event-stream', Buffer.from(noStop));
  assert.equal(p2.complete, false);
  assert.equal(p2.usage, null);
  assert.ok(p2.errors.includes('sse-message-stop-missing'));
  const errorEvent = 'data: {"type":"error","error":{"type":"overloaded_error"}}\n\ndata: {"type":"message_start","message":{"usage":{"input_tokens":1,"cache_read_input_tokens":2,"cache_creation_input_tokens":3,"output_tokens":4}}}\n\ndata: {"type":"message_stop"}\n\n';
  const p3 = parseUsageFromUpstream(200, 'text/event-stream', Buffer.from(errorEvent));
  assert.equal(p3.complete, false);
  assert.equal(p3.errorEvent, true);
  const malformed = 'data: {"type":"message_start","message":{"usage":{"input_tokens":1,"cache_read_input_tokens":2,"cache_creation_input_tokens":3,"output_tokens":4}}}\ndata: {oops\n\nevent: message_stop\n\n';
  const p4 = parseUsageFromUpstream(200, 'text/event-stream', Buffer.from(malformed));
  assert.equal(p4.complete, false);
  assert.equal(p4.usage, null);
});

test('JSON usage parser accepts a complete explicit usage object and rejects non-2xx/incomplete bodies', () => {
  const ok = parseUsageFromUpstream(200, 'application/json', Buffer.from(JSON.stringify({ usage: { input_tokens: 10, output_tokens: 4, cache_read_input_tokens: 5, cache_creation_input_tokens: 2 } })));
  assert.equal(ok.complete, true);
  assert.equal(ok.source, 'json');
  assert.deepEqual(ok.usage, { input: 10, output: 4, cacheRead: 5, cacheWrite: 2 });
  const non2xx = parseUsageFromUpstream(500, 'application/json', Buffer.from(JSON.stringify({ usage: { input_tokens: 10, output_tokens: 4, cache_read_input_tokens: 5, cache_creation_input_tokens: 2 } })));
  assert.equal(non2xx.complete, false);
  assert.equal(non2xx.usage, null);
  assert.equal(non2xx.source, 'none');
  const missing = parseUsageFromUpstream(200, 'application/json', Buffer.from(JSON.stringify({ usage: { input_tokens: 10, output_tokens: 4 } })));
  assert.equal(missing.complete, false);
  assert.equal(missing.usage, null);
  assert.ok(missing.errors.some((e) => e.startsWith('usage-missing:')));
});

test('arm accounting and next sequence derive strictly from the shared ledger events plus write-once records', () => {
  const root = tempDir('pf-eval-core-');
  const events: LedgerEvent[] = [
    { v: 1, seq: 1, type: 'init', authority: 'local-only', approvalRef: 'A', unit: 'u', totalCap: 1000000, perRequestCap: 100000 },
    { v: 1, seq: 2, type: 'reserve', requestId: 'T1-F--1', reserved: 100000 },
    { v: 1, seq: 3, type: 'settle', requestId: 'T1-F--1', usage: 1000, complete: true, incomplete: false, charged: 1000, reason: 'complete-usage', exceeded: false },
    { v: 1, seq: 4, type: 'reserve', requestId: 'T1-V--1', reserved: 100000 },
    { v: 1, seq: 5, type: 'settle', requestId: 'T1-V--1', usage: null, complete: false, incomplete: true, charged: 100000, reason: 'incomplete', exceeded: false },
    { v: 1, seq: 6, type: 'reserve', requestId: 'T1-F--2', reserved: 100000 },
  ];
  assert.deepEqual(armAccountingFromEvents(events, 'T1-F'), { settledU: 1000, settleCount: 1, reserveCount: 2 });
  assert.deepEqual(armAccountingFromEvents(events, 'T1-V'), { settledU: 100000, settleCount: 1, reserveCount: 1 });
  assert.equal(nextArmSeq(events, join(root, 'no-records'), 'T1-F'), 3);
  assert.equal(nextArmSeq(events, join(root, 'no-records'), 'T2-F'), 1);
  const recordsDir = join(root, 'records');
  mkdirSync(recordsDir, { recursive: true });
  writeFileSync(join(recordsDir, 'T1-F--7.json'), '{}\n');
  assert.equal(nextArmSeq(events, recordsDir, 'T1-F'), 8);
});

test('raw meter records are write-once, never overwritten, and aggregation keeps unknown distinct from zero', () => {
  const root = tempDir('pf-eval-core-');
  const recordsDir = join(root, 'records');
  const first = makeRecord({ id: 'T1-F--1', arm: 'T1-F', seq: 1 });
  writeMeterRecordExclusive(recordsDir, first);
  const path = join(recordsDir, 'T1-F--1.json');
  const before = readFileSync(path, 'utf8');
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.throws(() => writeMeterRecordExclusive(recordsDir, { ...first, status: 500 }), (error: unknown) => error instanceof EvalHarnessError && error.code === 'RECORD_EXISTS');
  assert.equal(readFileSync(path, 'utf8'), before);
  const second = makeRecord({ id: 'T1-F--2', arm: 'T1-F', seq: 2, usage: null, usageComplete: false, chargeEstimateU: null, usageSource: 'sse', settle: { chargedU: 400000, eventSeq: 5, reason: 'incomplete', complete: false, incomplete: true, usageU: null } });
  writeMeterRecordExclusive(recordsDir, second);
  const rejected = makeRecord({ id: 'T1-F--3', arm: 'T1-F', seq: 3, decision: 'local_reject', rejectReason: 'arm_budget_truncated', status: null, usage: null, usageComplete: false, chargeEstimateU: null, settle: null, reservation: null });
  writeMeterRecordExclusive(recordsDir, rejected);
  const listed = listArmMeterRecords(recordsDir, 'T1-F');
  assert.deepEqual(listed.map((r) => r.id), ['T1-F--1', 'T1-F--2', 'T1-F--3']);
  const metrics = aggregateArmRecords(listed);
  assert.equal(metrics.forwarded, 2);
  assert.equal(metrics.localRejected, 1);
  assert.equal(metrics.localRejectReasons.arm_budget_truncated, 1);
  assert.equal(metrics.usageUnknownRequests, 1);
  assert.equal(metrics.tokens.status, 'unknown');
  assert.equal(metrics.tokens.input, null);
  assert.equal(metrics.chargeEstimateU, null);
  assert.equal(metrics.settleChargedU, 8430 + 400000);
  const known = aggregateArmRecords([first]);
  assert.equal(known.tokens.status, 'known');
  assert.equal(known.tokens.input, 10);
  assert.equal(known.chargeEstimateU, 8430);
  assert.equal(known.localEstimateAuthority, 'local-estimate-not-official-bill');
  const empty = aggregateArmRecords([]);
  assert.equal(empty.tokens.status, 'unknown');
  assert.equal(empty.chargeEstimateU, null);
});

test('write-exclusive-or-verify creates, verifies and rejects byte drift; regular-file reader rejects symlinks', () => {
  const root = tempDir('pf-eval-core-');
  const path = join(root, 'nested', 'file.bin');
  const bytes = Buffer.from('frozen bytes\n', 'utf8');
  assert.equal(writeExclusiveOrVerify(path, bytes, 'fixture'), 'created');
  assert.equal(writeExclusiveOrVerify(path, bytes, 'fixture'), 'verified');
  assert.throws(() => writeExclusiveOrVerify(path, Buffer.from('other\n'), 'fixture'), (error: unknown) => error instanceof EvalHarnessError && error.code === 'OUTPUT_DRIFT');
  assert.equal(readRegularFileBytes(path, 'READ_FAILED', 'fixture', sha256Hex(bytes)).toString('utf8'), 'frozen bytes\n');
  assert.throws(() => readRegularFileBytes(path, 'READ_FAILED', 'fixture', '0'.repeat(64)), (error: unknown) => error instanceof EvalHarnessError && error.code === 'FROZEN_FILE_DRIFT');
  const link = join(root, 'link.bin');
  symlinkSync(path, link);
  assert.throws(() => readRegularFileBytes(link, 'READ_FAILED', 'fixture'), (error: unknown) => error instanceof EvalHarnessError && error.code === 'READ_FAILED');
});

test('both tools expose help/usage and return JSON errors without stack traces at exit 2', () => {
  for (const cli of [PROXY_CLI, MATRIX_CLI]) {
    const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8', cwd: REPO_ROOT });
    assert.equal(help.status, 0);
    assert.match(help.stdout, /usage:/);
  }
  const proxyBad = spawnSync(process.execPath, [PROXY_CLI, 'serve', '--json'], { encoding: 'utf8', cwd: REPO_ROOT });
  assert.equal(proxyBad.status, 2);
  const proxyJson = JSON.parse(proxyBad.stdout);
  assert.equal(proxyJson.ok, false);
  assert.equal(proxyJson.error.code, 'USAGE');
  assert.ok(!proxyBad.stdout.includes('    at '));
  assert.ok(!proxyBad.stderr.includes('    at '));
  const matrixBad = spawnSync(process.execPath, [MATRIX_CLI, 'prepare', '--json'], { encoding: 'utf8', cwd: REPO_ROOT });
  assert.equal(matrixBad.status, 2);
  const matrixJson = JSON.parse(matrixBad.stdout);
  assert.equal(matrixJson.ok, false);
  assert.equal(matrixJson.error.code, 'USAGE');
  const matrixMissing = spawnSync(process.execPath, [MATRIX_CLI, 'prepare', '--config=' + join(tempDir('pf-eval-core-'), 'nope.json'), '--json'], { encoding: 'utf8', cwd: REPO_ROOT });
  assert.equal(matrixMissing.status, 2);
  const missingJson = JSON.parse(matrixMissing.stdout);
  assert.equal(missingJson.error.code, 'CONFIG_READ_FAILED');
});
