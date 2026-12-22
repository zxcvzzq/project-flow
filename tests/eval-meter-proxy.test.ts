import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EvalHarnessError,
  parseEvalHarnessConfig,
  readLedgerReplay,
} from '../src/core/eval-harness.ts';
import type { EvalHarnessConfig } from '../src/core/eval-harness.ts';
import { runBudgetReserve, runBudgetSettle } from '../src/core/budget-gate.ts';
import { startMeterProxy } from '../src/tools/eval-meter-proxy.ts';
import type { MeterProxyHandle } from '../src/tools/eval-meter-proxy.ts';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PROXY_CLI = join(REPO_ROOT, 'src/tools/eval-meter-proxy.ts');
const RATES = { inputMiss: 300, cacheHit: 6, cacheWrite: 300, output: 1200 };
const GOOD_BODY = { model: 'fixture-model', max_tokens: 64, messages: [{ role: 'user', content: 'fixture request' }] };

interface UsageInput {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

function sseBody(usage: UsageInput, stop = true): string {
  const start = { type: 'message_start', message: { usage: { input_tokens: usage.input, cache_read_input_tokens: usage.cacheRead, cache_creation_input_tokens: usage.cacheWrite, output_tokens: 0 } } };
  const delta = { type: 'message_delta', usage: { output_tokens: usage.output } };
  return 'event: message_start\ndata: ' + JSON.stringify(start) + '\n\nevent: message_delta\ndata: ' + JSON.stringify(delta) + '\n\n' + (stop ? 'event: message_stop\ndata: {"type":"message_stop"}\n\n' : '');
}

type Handler = (req: http.IncomingMessage, res: http.ServerResponse, body: Buffer, hit: number) => void;

interface ProxyFixture {
  root: string;
  config: EvalHarnessConfig;
  hits: Buffer[];
  authHeaders: string[];
  setHandler(handler: Handler): void;
  startArm(arm?: string, manageLedger?: boolean): Promise<MeterProxyHandle>;
  close(): Promise<void>;
}

function configObject(root: string, upstreamPort: number, proxyOverrides: Record<string, unknown> = {}): Record<string, any> {
  const hash = 'a'.repeat(64);
  const tasks = ['T1', 'T2', 'T3', 'T4'].map((label, index) => ({ label, taskPath: join(root, 't' + index + '.json'), taskSha256: hash, bookPath: join(root, 'b' + index + '.md'), bookSha256: hash }));
  const arms: Record<string, any>[] = [];
  for (const task of tasks) {
    for (const kind of ['FULL_DISPATCH', 'ROLE_VIEW'] as const) {
      const key = task.label + (kind === 'FULL_DISPATCH' ? '-F' : '-V');
      const arm: Record<string, any> = { key, taskLabel: task.label, kind, clonePath: join(root, 'clones', key), runtimePath: join(root, 'rt', key + '.json'), promptPath: join(root, 'pr', key + '.txt'), dispatchId: 'd-' + key };
      if (kind === 'ROLE_VIEW') { arm.contractPath = join(root, 'ct', key + '.md'); arm.viewPath = join(root, 'vw', key + '.txt'); }
      arms.push(arm);
    }
  }
  return {
    schemaVersion: 1,
    kind: 'pf-eval-harness-config',
    rootDir: root,
    sourceRepo: root,
    evalSourceBase: 'b'.repeat(40),
    approvalRef: 'APPROVAL-PROXY-TEST',
    runtime: { approvedMinutes: 10, approvedExtensionMinutes: 5 },
    tasks,
    arms,
    runOrder: arms.map((arm) => arm.key),
    executor: { command: '/bin/true', args: [], env: {}, timeoutMs: 1000 },
    proxy: {
      listenHost: '127.0.0.1',
      listenPort: 0,
      requestPath: '/v1/messages',
      upstreamUrl: 'http://127.0.0.1:' + String(upstreamPort) + '/v1/messages',
      model: 'fixture-model',
      approvalRef: 'APPROVAL-PROXY-TEST',
      unit: 'u',
      totalCap: 10000000,
      perRequestCap: 500000,
      armSettledCapU: 2000000,
      armRequestCap: 10,
      upstreamTimeoutMs: 1000,
      maxResponseBytes: 1000000,
      ledgerPath: join(root, 'ledger.jsonl'),
      recordsDir: join(root, 'records'),
      rates: { ...RATES },
      ...proxyOverrides,
    },
    permissions: ['read-repository'],
    frozenFiles: [{ label: 'model', path: join(root, 'model.json'), sha256: 'c'.repeat(64) }],
    runLabel: 'proxytest',
    runEvidenceRoot: join(root, 'evidence'),
    captureRoot: join(root, 'captures'),
    isolationRoot: join(root, 'isolations'),
    resultsPath: join(root, 'results.json'),
    preparedManifestPath: join(root, 'prepared.json'),
    cloneMustNotContain: ['grader.mjs'],
  };
}

async function makeProxyFixture(handler: Handler, proxyOverrides: Record<string, unknown> = {}): Promise<ProxyFixture> {
  const root = mkdtempSync(join(tmpdir(), 'pf-proxy-test-'));
  let current = handler;
  const hits: Buffer[] = [];
  const authHeaders: string[] = [];
  const upstream = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      hits.push(body);
      authHeaders.push(typeof req.headers.authorization === 'string' ? req.headers.authorization : '');
      current(req, res, body, hits.length);
    });
  });
  await new Promise<void>((done) => upstream.listen(0, '127.0.0.1', done));
  const address = upstream.address();
  if (address === null || typeof address === 'string') throw new Error('fake upstream did not bind');
  const parsed = parseEvalHarnessConfig(JSON.stringify(configObject(root, address.port, proxyOverrides)), join(root, 'config.json'));
  return {
    root,
    config: parsed,
    hits,
    authHeaders,
    setHandler: (next) => { current = next; },
    startArm: (arm = 'T1-F', manageLedger = true) => startMeterProxy({ config: parsed, arm, manageLedger }),
    close: async () => {
      await new Promise<void>((done) => { upstream.closeAllConnections(); upstream.close(() => done()); });
    },
  };
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; text: string; json: any }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await response.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: response.status, text, json };
}

function recordFor(fx: ProxyFixture, id: string): any {
  return JSON.parse(readFileSync(join(fx.root, 'records', id + '.json'), 'utf8'));
}

function allRecordText(fx: ProxyFixture): string {
  const dir = join(fx.root, 'records');
  if (!existsSync(dir)) return '';
  return readdirSync(dir).map((name) => readFileSync(join(dir, name), 'utf8')).join('\n');
}

test('complete SSE usage is metered per request: reserve-before-forward, conservative charge and immediate settle', async () => {
  let ledgerDuringForward: any = null;
  let activeDuringForward: string | null = null;
  const fx = await makeProxyFixture((_req, res) => {
    ledgerDuringForward = readLedgerReplay(join(fx.root, 'ledger.jsonl')).events;
    activeDuringForward = readLedgerReplay(join(fx.root, 'ledger.jsonl')).state.activeRequestId;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 100, output: 80, cacheRead: 1000, cacheWrite: 50 }));
  });
  const proxy = await fx.startArm('T1-F');
  try {
    const response = await post(proxy.requestUrl, GOOD_BODY, { authorization: 'Bearer TOP-SECRET-TOKEN' });
    assert.equal(response.status, 200);
    assert.match(response.text, /message_stop/);
    assert.equal(fx.hits.length, 1);
    assert.equal(fx.authHeaders[0], 'Bearer TOP-SECRET-TOKEN');
    const eventsDuring = ledgerDuringForward as Array<Record<string, any>>;
    assert.deepEqual(eventsDuring.map((event) => event.type), ['init', 'reserve']);
    assert.equal(eventsDuring[1].requestId, 'T1-F--1');
    assert.equal(eventsDuring[1].reserved, 500000);
    assert.equal(activeDuringForward, 'T1-F--1');
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.deepEqual(replay.events.map((event) => event.type), ['init', 'reserve', 'settle']);
    assert.equal(replay.state.active, null);
    const settle = replay.state.settlements[0];
    assert.equal(settle?.requestId, 'T1-F--1');
    assert.equal(settle?.charged, 147000);
    assert.equal(settle?.reason, 'complete-usage');
    const record = recordFor(fx, 'T1-F--1');
    const expectedBodyBytes = Buffer.byteLength(JSON.stringify(GOOD_BODY), 'utf8');
    assert.equal(record.decision, 'forwarded');
    assert.equal(record.bodyBytes, expectedBodyBytes);
    assert.equal(record.maxTokens, 64);
    assert.equal(record.reservationU, expectedBodyBytes * 300 + 64 * 1200);
    assert.deepEqual(record.usage, { input: 100, output: 80, cacheRead: 1000, cacheWrite: 50 });
    assert.equal(record.usageSource, 'sse');
    assert.equal(record.usageComplete, true);
    assert.equal(record.chargeEstimateU, 147000);
    assert.equal(record.settle.chargedU, 147000);
    assert.equal(record.settle.reason, 'complete-usage');
    assert.equal(record.settlement, undefined);
    assert.equal(record.globalStop, null);
    assert.ok(record.timings.startedAt && record.timings.reservedAt && record.timings.forwardedAt && record.timings.responseAt && record.timings.settledAt);
    assert.ok(typeof record.timings.durationMs === 'number' && record.timings.durationMs >= 0);
    assert.ok(!allRecordText(fx).includes('TOP-SECRET-TOKEN'));
    assert.ok(!readFileSync(join(fx.root, 'ledger.jsonl'), 'utf8').includes('TOP-SECRET-TOKEN'));
    assert.ok(!response.text.includes('TOP-SECRET-TOKEN'));
    const metrics = proxy.aggregate();
    assert.equal(metrics.forwarded, 1);
    assert.equal(metrics.tokens.status, 'known');
    assert.equal(metrics.tokens.input, 100);
    assert.equal(metrics.tokens.output, 80);
    assert.equal(metrics.tokens.cacheRead, 1000);
    assert.equal(metrics.tokens.cacheWrite, 50);
    assert.equal(metrics.chargeEstimateU, 147000);
    assert.equal(metrics.localEstimateAuthority, 'local-estimate-not-official-bill');
    assert.equal(proxy.getGlobalStop(), null);
  } finally {
    await proxy.close();
    await fx.close();
  }
});

test('charge uses whatever explicit frozen rates the config carries (no hardcoded D2 constants)', async () => {
  const rates = { inputMiss: 10, cacheHit: 2, cacheWrite: 20, output: 30 };
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 7, output: 11, cacheRead: 5, cacheWrite: 3 }));
  }, { rates });
  const proxy = await fx.startArm('T1-F');
  try {
    const response = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(response.status, 200);
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.equal(replay.state.settlements[0]?.charged, 7 * 10 + 5 * 2 + 3 * 20 + 11 * 30);
    const record = recordFor(fx, 'T1-F--1');
    assert.equal(record.reservationU, Buffer.byteLength(JSON.stringify(GOOD_BODY)) * 10 + 64 * 30);
    assert.equal(record.chargeEstimateU, 470);
  } finally {
    await proxy.close();
    await fx.close();
  }
});

test('missing usage settles the worst-case reservation (never zero) and keeps metrics unknown', async () => {
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 100, output: 80, cacheRead: 1000, cacheWrite: 0 }).replace('"cache_creation_input_tokens":0,', ''));
  });
  const proxy = await fx.startArm('T1-F');
  try {
    const response = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(response.status, 200);
    assert.equal(fx.hits.length, 1);
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.equal(replay.events.length, 3);
    assert.equal(replay.state.settlements[0]?.charged, 500000);
    assert.equal(replay.state.settlements[0]?.incomplete, true);
    assert.equal(replay.state.active, null);
    const record = recordFor(fx, 'T1-F--1');
    assert.equal(record.usage, null);
    assert.equal(record.usageComplete, false);
    assert.equal(record.chargeEstimateU, null);
    assert.equal(record.settle.chargedU, 500000);
    assert.ok(record.usageErrors.some((error: string) => error.includes('cacheWrite')));
    const metrics = proxy.aggregate();
    assert.equal(metrics.tokens.status, 'unknown');
    assert.equal(metrics.tokens.input, null);
    assert.equal(metrics.chargeEstimateU, null);
    assert.equal(metrics.usageUnknownRequests, 1);
    assert.equal(metrics.settleChargedU, 500000);
  } finally {
    await proxy.close();
    await fx.close();
  }
});

test('non-2xx, truncated SSE and upstream timeout settle worst-case, return an honest error status and never retry', async () => {
  // non-2xx
  {
    const fx = await makeProxyFixture((_req, res) => {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { type: 'api_error', message: 'boom' }, usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 1, cache_creation_input_tokens: 1 } }));
    });
    const proxy = await fx.startArm('T1-F');
    try {
      const response = await post(proxy.requestUrl, GOOD_BODY);
      assert.equal(response.status, 500);
      assert.match(response.text, /boom/);
      assert.equal(fx.hits.length, 1);
      const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
      assert.equal(replay.state.settlements[0]?.charged, 500000);
      assert.equal(replay.state.settlements[0]?.reason, 'incomplete');
      const record = recordFor(fx, 'T1-F--1');
      assert.equal(record.status, 500);
      assert.equal(record.usage, null);
      assert.equal(proxy.getGlobalStop(), null);
    } finally { await proxy.close(); await fx.close(); }
  }
  // truncated SSE (no message_stop)
  {
    const fx = await makeProxyFixture((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(sseBody({ input: 10, output: 10, cacheRead: 1, cacheWrite: 1 }, false));
    });
    const proxy = await fx.startArm('T1-F');
    try {
      const response = await post(proxy.requestUrl, GOOD_BODY);
      assert.equal(response.status, 200);
      assert.equal(fx.hits.length, 1);
      const record = recordFor(fx, 'T1-F--1');
      assert.equal(record.usageComplete, false);
      assert.equal(record.completionMarker, false);
      assert.ok(record.usageErrors.includes('sse-message-stop-missing'));
      const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
      assert.equal(replay.state.settlements[0]?.charged, 500000);
    } finally { await proxy.close(); await fx.close(); }
  }
  // timeout
  {
    const fx = await makeProxyFixture((_req, _res) => { /* never respond */ }, { upstreamTimeoutMs: 120 });
    const proxy = await fx.startArm('T1-F');
    try {
      const started = Date.now();
      const response = await post(proxy.requestUrl, GOOD_BODY);
      assert.equal(response.status, 504);
      assert.equal(response.json?.error?.code, 'upstream_timeout');
      assert.ok(Date.now() - started >= 90);
      assert.equal(fx.hits.length, 1);
      const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
      assert.equal(replay.state.active, null);
      assert.equal(replay.state.settlements[0]?.charged, 500000);
      const record = recordFor(fx, 'T1-F--1');
      assert.equal(record.status, null);
      assert.equal(record.error.code, 'upstream_timeout');
      assert.equal(record.usage, null);
      assert.equal(proxy.getGlobalStop(), null);
    } finally { await proxy.close(); await fx.close(); }
  }
});

test('global total cap refusal never forwards, returns a budget error and marks a global stop', async () => {
  // totalCap == perRequestCap: the first request settles 198,996u, leaving < perRequestCap for the next reserve.
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 100, output: 100, cacheRead: 666, cacheWrite: 150 }));
  }, { totalCap: 200000, perRequestCap: 200000 });
  const proxy = await fx.startArm('T1-F');
  try {
    const first = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(first.status, 200);
    const replayAfterFirst = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.equal(replayAfterFirst.state.settlements[0]?.charged, 198996);
    const second = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(second.status, 429);
    assert.equal(second.json?.error?.code, 'global_cap_exhausted');
    assert.equal(fx.hits.length, 1);
    assert.equal(proxy.getGlobalStop()?.reason, 'global_cap_exhausted');
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.deepEqual(replay.events.map((event) => event.type), ['init', 'reserve', 'settle']);
    const secondRecord = recordFor(fx, 'T1-F--2');
    assert.equal(secondRecord.decision, 'local_reject');
    assert.equal(secondRecord.rejectReason, 'global_cap_exhausted');
    assert.equal(secondRecord.reservation, null);
    assert.equal(secondRecord.settle, null);
    assert.equal(secondRecord.globalStop, 'global_cap_exhausted');
  } finally {
    await proxy.close();
    await fx.close();
  }
});

test('per-request computed reservation above the explicit cap rejects the arm without reserve or forward', async () => {
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 1, output: 1, cacheRead: 1, cacheWrite: 1 }));
  }, { perRequestCap: 100000 });
  const proxy = await fx.startArm('T1-F');
  try {
    const response = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(response.status, 429);
    assert.equal(response.json?.error?.code, 'arm_budget_truncated');
    assert.equal(fx.hits.length, 0);
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.deepEqual(replay.events.map((event) => event.type), ['init']);
    assert.equal(replay.state.spent, 0);
    const record = recordFor(fx, 'T1-F--1');
    assert.equal(record.decision, 'local_reject');
    assert.equal(record.rejectReason, 'arm_budget_truncated');
    assert.equal(record.error.code, 'PER_REQUEST_CAP_EXCEEDED');
    assert.equal(record.reservation, null);
    assert.equal(proxy.getGlobalStop(), null);
  } finally {
    await proxy.close();
    await fx.close();
  }
});

test('arm settled cap stops only that arm: later requests are denied locally and another arm can continue on the same ledger', async () => {
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 0, output: 100, cacheRead: 0, cacheWrite: 0 }));
  }, { armSettledCapU: 120000, perRequestCap: 500000 });
  const first = await fx.startArm('T1-F');
  try {
    const one = await post(first.requestUrl, GOOD_BODY);
    assert.equal(one.status, 200);
    const two = await post(first.requestUrl, GOOD_BODY);
    assert.equal(two.status, 429);
    assert.equal(two.json?.error?.code, 'arm_budget_truncated');
    assert.equal(fx.hits.length, 1);
    assert.equal(first.getGlobalStop(), null);
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.equal(replay.state.settlements.length, 1);
    assert.equal(replay.state.settlements[0]?.charged, 120000);
    const denied = recordFor(fx, 'T1-F--2');
    assert.equal(denied.decision, 'local_reject');
    assert.equal(denied.rejectReason, 'arm_budget_truncated');
    assert.equal(denied.error.code, 'ARM_SETTLED_CAP');
    const metrics = first.aggregate();
    assert.equal(metrics.forwarded, 1);
    assert.equal(metrics.localRejectReasons.arm_budget_truncated, 1);
  } finally { await first.close(); }
  const second = await fx.startArm('T1-V', false);
  try {
    const other = await post(second.requestUrl, GOOD_BODY);
    assert.equal(other.status, 200);
    assert.equal(fx.hits.length, 2);
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.deepEqual(replay.state.settlements.map((s) => s.requestId), ['T1-F--1', 'T1-V--1']);
    assert.equal(replay.state.active, null);
  } finally {
    await second.close();
    await fx.close();
  }
});

test('arm request cap stops after N settled requests and rejects the next without forwarding', async () => {
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 1, output: 1, cacheRead: 0, cacheWrite: 0 }));
  }, { armRequestCap: 2 });
  const proxy = await fx.startArm('T1-F');
  try {
    assert.equal((await post(proxy.requestUrl, GOOD_BODY)).status, 200);
    assert.equal((await post(proxy.requestUrl, GOOD_BODY)).status, 200);
    const third = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(third.status, 429);
    assert.equal(third.json?.error?.code, 'arm_budget_truncated');
    assert.equal(fx.hits.length, 2);
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.equal(replay.state.settlements.length, 2);
    const denied = recordFor(fx, 'T1-F--3');
    assert.equal(denied.rejectReason, 'arm_budget_truncated');
    assert.equal(denied.error.code, 'ARM_REQUEST_CAP');
    assert.equal(proxy.getGlobalStop(), null);
  } finally {
    await proxy.close();
    await fx.close();
  }
});

test('an unsettled active reservation blocks serving; a replayed request id is never double-charged', async () => {
  // active reservation: proxy refuses to start before listening
  {
    const fx = await makeProxyFixture((_req, res) => { res.writeHead(200); res.end('{}'); });
    try {
      const init = runBudgetReserve(join(fx.root, 'ledger.jsonl'), 'any'); // ledger absent -> local error outcome
      assert.notEqual(init.exitCode, 0);
      // Build a ledger with an active reservation using a direct init through the proxy CLI path: init then reserve.
      const { runBudgetInit } = await import('../src/core/budget-gate.ts');
      const created = runBudgetInit({ ledger: join(fx.root, 'ledger.jsonl'), approvalRef: 'APPROVAL-PROXY-TEST', unit: 'u', totalCap: '10000000', perRequestCap: '500000' });
      assert.equal(created.exitCode, 0);
      const reserved = runBudgetReserve(join(fx.root, 'ledger.jsonl'), 'T1-F--1');
      assert.equal(reserved.exitCode, 0);
      await assert.rejects(
        () => fx.startArm('T1-F', false),
        (error: unknown) => error instanceof EvalHarnessError && error.code === 'LEDGER_STATE',
      );
      assert.equal(fx.hits.length, 0);
    } finally { await fx.close(); }
  }
  // existing settled id: next id must skip it; repeated settle with same params is idempotent (no double charge)
  {
    const fx = await makeProxyFixture((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(sseBody({ input: 10, output: 10, cacheRead: 0, cacheWrite: 0 }));
    });
    try {
      const { runBudgetInit } = await import('../src/core/budget-gate.ts');
      assert.equal(runBudgetInit({ ledger: join(fx.root, 'ledger.jsonl'), approvalRef: 'APPROVAL-PROXY-TEST', unit: 'u', totalCap: '10000000', perRequestCap: '500000' }).exitCode, 0);
      assert.equal(runBudgetReserve(join(fx.root, 'ledger.jsonl'), 'T1-F--1').exitCode, 0);
      const settled = runBudgetSettle({ ledger: join(fx.root, 'ledger.jsonl'), requestId: 'T1-F--1', usage: '15000', complete: true });
      assert.equal(settled.exitCode, 0);
      const proxy = await fx.startArm('T1-F', false);
      try {
        const response = await post(proxy.requestUrl, GOOD_BODY);
        assert.equal(response.status, 200);
        const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
        assert.deepEqual(replay.events.map((event) => event.type), ['init', 'reserve', 'settle', 'reserve', 'settle']);
        assert.equal((replay.events[3] as any)?.requestId, 'T1-F--2');
        assert.equal(replay.state.settlements.length, 2);
        assert.equal(replay.state.spent, 15000 + 15000);
        const eventsBefore = replay.events.length;
        const repeat = runBudgetSettle({ ledger: join(fx.root, 'ledger.jsonl'), requestId: 'T1-F--2', usage: '15000', complete: true });
        assert.equal(repeat.exitCode, 0);
        const replayAgain = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
        assert.equal(replayAgain.events.length, eventsBefore);
        assert.equal(replayAgain.state.spent, 30000);
      } finally { await proxy.close(); }
    } finally { await fx.close(); }
  }
});

test('provider auth and quota statuses settle worst-case and mark a global stop; ordinary errors do not', async () => {
  for (const [status, expected] of [[401, 'provider_auth_failure'], [403, 'provider_auth_failure'], [429, 'provider_quota_failure'], [402, 'provider_quota_failure']] as const) {
    const fx = await makeProxyFixture((_req, res) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { type: 'provider_error', message: 'denied' } }));
    });
    const proxy = await fx.startArm('T1-F');
    try {
      const response = await post(proxy.requestUrl, GOOD_BODY);
      assert.equal(response.status, status);
      assert.equal(fx.hits.length, 1);
      assert.equal(proxy.getGlobalStop()?.reason, expected);
      const record = recordFor(fx, 'T1-F--1');
      assert.equal(record.globalStop, expected);
      assert.equal(record.settle.chargedU, 500000);
    } finally { await proxy.close(); await fx.close(); }
  }
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end('{"error":"bad gateway"}');
  });
  const proxy = await fx.startArm('T1-F');
  try {
    const response = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(response.status, 502);
    assert.equal(proxy.getGlobalStop(), null);
    assert.equal(recordFor(fx, 'T1-F--1').globalStop, null);
  } finally { await proxy.close(); await fx.close(); }
});

test('invalid requests are rejected locally without reserve or forward and still leave a raw record', async () => {
  const fx = await makeProxyFixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sseBody({ input: 1, output: 1, cacheRead: 1, cacheWrite: 1 }));
  });
  const proxy = await fx.startArm('T1-F');
  try {
    const wrongPath = await fetch('http://127.0.0.1:' + String(proxy.port) + '/other', { method: 'POST', body: '{}' });
    assert.equal(wrongPath.status, 404);
    const getResponse = await fetch(proxy.requestUrl, { method: 'GET' });
    assert.equal(getResponse.status, 404);
    const invalidJson = await post(proxy.requestUrl, '{not json');
    assert.equal(invalidJson.status, 400);
    assert.equal(invalidJson.json?.error?.code, 'invalid_json');
    const wrongModel = await post(proxy.requestUrl, { ...GOOD_BODY, model: 'other-model' });
    assert.equal(wrongModel.status, 400);
    assert.equal(wrongModel.json?.error?.code, 'model_mismatch');
    const noMax = await post(proxy.requestUrl, { model: 'fixture-model', messages: [] });
    assert.equal(noMax.status, 400);
    assert.equal(noMax.json?.error?.code, 'max_tokens_missing');
    assert.equal(fx.hits.length, 0);
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.deepEqual(replay.events.map((event) => event.type), ['init']);
    for (const id of ['T1-F--1', 'T1-F--2', 'T1-F--3']) {
      const record = recordFor(fx, id);
      assert.equal(record.decision, 'local_reject');
      assert.equal(record.reservation, null);
      assert.equal(record.settle, null);
    }
    assert.equal(recordFor(fx, 'T1-F--1').rejectReason, 'invalid_json');
    assert.equal(recordFor(fx, 'T1-F--2').rejectReason, 'model_mismatch');
    assert.equal(recordFor(fx, 'T1-F--3').rejectReason, 'max_tokens_missing');
    assert.equal(proxy.getGlobalStop(), null);
  } finally {
    await proxy.close();
    await fx.close();
  }
});

test('an unreachable upstream settles worst-case once and returns 502 without retrying', async () => {
  const fx = await makeProxyFixture((_req, res) => { res.writeHead(500); res.end(); });
  const upstreamPort = new URL(fx.config.proxy.upstreamUrl).port;
  // Close the upstream but keep a config pointing at its now-free port.
  await fx.close();
  const parsed = parseEvalHarnessConfig(JSON.stringify(configObject(fx.root, Number(upstreamPort))), join(fx.root, 'config2.json'));
  const proxy = await startMeterProxy({ config: parsed, arm: 'T1-F', manageLedger: true });
  try {
    const response = await post(proxy.requestUrl, GOOD_BODY);
    assert.equal(response.status, 502);
    assert.equal(response.json?.error?.code, 'upstream_error');
    const replay = readLedgerReplay(join(fx.root, 'ledger.jsonl'));
    assert.equal(replay.state.settlements.length, 1);
    assert.equal(replay.state.settlements[0]?.charged, 500000);
    assert.equal(replay.state.active, null);
    const record = recordFor(fx, 'T1-F--1');
    assert.equal(record.status, null);
    assert.equal(record.error.code, 'upstream_error');
    assert.equal(proxy.getGlobalStop(), null);
  } finally {
    await proxy.close();
  }
});

test('standalone serve CLI creates a fresh ledger, prints a loopback listening line and shuts down cleanly on SIGTERM', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pf-proxy-cli-'));
  const upstream = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(sseBody({ input: 1, output: 2, cacheRead: 3, cacheWrite: 4 }));
    });
  });
  await new Promise<void>((done) => upstream.listen(0, '127.0.0.1', done));
  const upAddress = upstream.address();
  if (upAddress === null || typeof upAddress === 'string') throw new Error('upstream did not bind');
  const configPath = join(root, 'config.json');
  writeFileSync(configPath, JSON.stringify(configObject(root, upAddress.port), null, 2) + '\n');
  const child = spawn(process.execPath, [PROXY_CLI, 'serve', '--config=' + configPath, '--arm=T1-F', '--json'], { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => { stdout += chunk; });
  child.stderr.on('data', (chunk: string) => { stderr += chunk; });
  try {
    const deadline = Date.now() + 15000;
    while (!stdout.includes('\n') && Date.now() < deadline) await new Promise((done) => setTimeout(done, 20));
    assert.ok(stdout.includes('\n'), 'proxy CLI did not announce listening: ' + stderr);
    const listening = JSON.parse(stdout.split('\n')[0] as string);
    assert.equal(listening.event, 'listening');
    assert.equal(listening.host, '127.0.0.1');
    assert.match(listening.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
    const response = await post(listening.requestUrl, GOOD_BODY);
    assert.equal(response.status, 200);
    assert.equal(existsSync(join(root, 'records', 'T1-F--1.json')), true);
    child.kill('SIGTERM');
    const exitCode = await new Promise<number | null>((done) => child.once('close', (code) => done(code)));
    assert.equal(exitCode, 0);
    assert.equal(readLedgerReplay(join(root, 'ledger.jsonl')).state.active, null);
  } finally {
    if (child.exitCode === null) child.kill('SIGKILL');
    upstream.closeAllConnections();
    await new Promise<void>((done) => upstream.close(() => done()));
  }
});

test('serve CLI refuses an existing ledger with exit 2 JSON and no stack', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pf-proxy-cli2-'));
  const upstream = http.createServer((req, res) => { req.resume(); res.end(); });
  await new Promise<void>((done) => upstream.listen(0, '127.0.0.1', done));
  const upAddress = upstream.address();
  if (upAddress === null || typeof upAddress === 'string') throw new Error('upstream did not bind');
  try {
    const configPath = join(root, 'config.json');
    writeFileSync(configPath, JSON.stringify(configObject(root, upAddress.port), null, 2) + '\n');
    writeFileSync(join(root, 'ledger.jsonl'), 'occupied\n');
    const result = spawnSync(process.execPath, [PROXY_CLI, 'serve', '--config=' + configPath, '--arm=T1-F', '--json'], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 15000 });
    assert.equal(result.status, 2);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error.code, 'LEDGER_EXISTS');
    assert.ok(!result.stdout.includes('    at '));
  } finally {
    upstream.closeAllConnections();
    await new Promise<void>((done) => upstream.close(() => done()));
  }
});
