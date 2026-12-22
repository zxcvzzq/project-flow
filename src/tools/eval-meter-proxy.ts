/**
 * Loopback metering proxy for the offline evaluation harness (PF-TOKEN-02-EVAL-HARNESS-01).
 *
 * For every matched POST:
 *   1. read the complete request body and explicit max_tokens/model,
 *   2. enforce the per-arm settled cap / per-arm request cap / per-request cap
 *      from the shared ledger's own settle events,
 *   3. reserve through the accepted PF-BUDGET-GATE-01 ledger before any forward,
 *   4. forward exactly once to the explicit loopback upstream (no retry, no fallback),
 *   5. parse upstream usage/cache from the response and settle immediately with the
 *      same request id: complete usage -> conservative charge estimate; any missing
 *      reading / non-2xx / timeout / disconnect -> worst-case reservation settle.
 *
 * Credentials and request/response bodies are never written to records or echoed.
 */
import { mkdirSync, realpathSync } from 'node:fs';
import http from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EvalHarnessError,
  LOCAL_ESTIMATE_AUTHORITY,
  aggregateArmRecords,
  armAccountingFromEvents,
  assertLedgerMatchesProxyConfig,
  computeChargeEstimateU,
  computeReservationU,
  errorMessage,
  evalError,
  initEvalLedger,
  listArmMeterRecords,
  loadEvalHarnessConfig,
  nextArmSeq,
  parseUsageFromUpstream,
  readLedgerReplay,
  requestIdForArm,
  writeMeterRecordExclusive,
} from '../core/eval-harness.ts';
import type { ArmMetrics, EvalHarnessConfig, ParsedUsage, RawMeterRecord } from '../core/eval-harness.ts';
import { runBudgetReserve, runBudgetSettle } from '../core/budget-gate.ts';

export interface MeterProxyOptions {
  config: EvalHarnessConfig;
  arm: string;
  /** true: create a new ledger (standalone serve); false: use the existing ledger created by the matrix run. */
  manageLedger: boolean;
}

export interface MeterProxyGlobalStop {
  reason: string;
  detail: string | null;
}

export interface MeterProxyHandle {
  readonly host: '127.0.0.1';
  readonly port: number;
  readonly baseUrl: string;
  readonly requestUrl: string;
  readonly arm: string;
  getGlobalStop(): MeterProxyGlobalStop | null;
  drain(): Promise<void>;
  close(): Promise<void>;
  stats(): { forwarded: number; localRejected: number };
  aggregate(): ArmMetrics;
}

const ARM_KEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const HOP_BY_HOP = new Set(['host', 'content-length', 'connection', 'transfer-encoding', 'keep-alive', 'proxy-connection', 'upgrade', 'te', 'accept-encoding']);

function isoNow(): string {
  return new Date().toISOString();
}

function safeJson(res: http.ServerResponse, status: number, value: unknown): void {
  const body = Buffer.from(JSON.stringify(value) + '\n', 'utf8');
  if (!res.headersSent) {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': String(body.length) });
  }
  if (!res.destroyed) res.end(body);
}

function sendError(res: http.ServerResponse, status: number, code: string, message: string): void {
  safeJson(res, status, { schemaVersion: 1, ok: false, error: { type: 'eval_meter_proxy_error', code, message } });
}

interface BodyRead {
  buffer: Buffer;
  totalBytes: number;
  exceeded: boolean;
}

function readRequestBody(req: http.IncomingMessage, maxStoredBytes: number): Promise<BodyRead> {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let exceeded = false;
    let finished = false;
    req.on('data', (chunk: Buffer) => {
      if (finished) return;
      totalBytes += chunk.length;
      if (exceeded) return;
      if (totalBytes > maxStoredBytes) {
        exceeded = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (finished) return;
      finished = true;
      resolvePromise({ buffer: exceeded ? Buffer.alloc(0) : Buffer.concat(chunks), totalBytes, exceeded });
    });
    req.on('error', (error) => {
      if (finished) return;
      finished = true;
      rejectPromise(error);
    });
    req.on('aborted', () => {
      if (finished) return;
      finished = true;
      rejectPromise(new Error('client_aborted_request'));
    });
  });
}

interface UpstreamResult {
  status: number | null;
  contentType: string | null;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  error: { code: string; message: string } | null;
}

function forwardOnce(config: EvalHarnessConfig, body: Buffer, incomingHeaders: http.IncomingHttpHeaders): Promise<UpstreamResult> {
  const proxy = config.proxy;
  return new Promise((resolvePromise) => {
    const url = new URL(proxy.upstreamUrl);
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(incomingHeaders)) {
      if (HOP_BY_HOP.has(key.toLowerCase())) continue;
      if (value === undefined) continue;
      headers[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value;
    }
    headers['content-length'] = String(body.length);
    headers['accept-encoding'] = 'identity';
    let settled = false;
    let timer: NodeJS.Timeout | null = null;
    const finish = (result: UpstreamResult): void => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      resolvePromise(result);
    };
    const request = http.request(
      {
        hostname: url.hostname,
        port: url.port === '' ? 80 : Number(url.port),
        path: url.pathname + url.search,
        method: 'POST',
        headers,
      },
      (response) => {
        const chunks: Buffer[] = [];
        let bytes = 0;
        let aborted = false;
        response.on('data', (chunk: Buffer) => {
          if (aborted) return;
          bytes += chunk.length;
          if (bytes > proxy.maxResponseBytes) {
            aborted = true;
            finish({
              status: null,
              contentType: null,
              headers: {},
              body: Buffer.alloc(0),
              error: { code: 'upstream_response_too_large', message: 'upstream response exceeded explicit maxResponseBytes' },
            });
            response.destroy();
            request.destroy();
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => {
          if (aborted) return;
          finish({
            status: response.statusCode ?? 0,
            contentType: typeof response.headers['content-type'] === 'string' ? response.headers['content-type'] : null,
            headers: response.headers,
            body: Buffer.concat(chunks),
            error: null,
          });
        });
        response.on('aborted', () => {
          if (aborted) return;
          aborted = true;
          finish({
            status: null,
            contentType: null,
            headers: {},
            body: Buffer.alloc(0),
            error: { code: 'upstream_response_aborted', message: 'upstream response was aborted before completion' },
          });
        });
        response.on('error', (error) => {
          if (aborted) return;
          aborted = true;
          finish({
            status: null,
            contentType: null,
            headers: {},
            body: Buffer.alloc(0),
            error: { code: 'upstream_response_error', message: 'upstream response error: ' + errorMessage(error) },
          });
        });
      },
    );
    timer = setTimeout(() => {
      finish({
        status: null,
        contentType: null,
        headers: {},
        body: Buffer.alloc(0),
        error: { code: 'upstream_timeout', message: 'upstream did not complete within explicit upstreamTimeoutMs' },
      });
      request.destroy();
    }, proxy.upstreamTimeoutMs);
    request.on('error', (error) => {
      finish({
        status: null,
        contentType: null,
        headers: {},
        body: Buffer.alloc(0),
        error: { code: 'upstream_error', message: 'upstream request error: ' + errorMessage(error) },
      });
    });
    request.end(body);
  });
}

function providerStopReason(status: number | null): string | null {
  if (status === 401 || status === 403) return 'provider_auth_failure';
  if (status === 402 || status === 429) return 'provider_quota_failure';
  return null;
}

function initialRecord(config: EvalHarnessConfig, arm: string, id: string, seq: number, startedAt: string): RawMeterRecord {
  return {
    schemaVersion: 1,
    kind: 'pf-eval-meter-record',
    id,
    arm,
    seq,
    requestPath: config.proxy.requestPath,
    bodyBytes: 0,
    maxTokens: null,
    model: null,
    reservationU: null,
    decision: 'local_reject',
    rejectReason: null,
    status: null,
    error: null,
    usage: null,
    usageSource: 'none',
    usageComplete: false,
    completionMarker: false,
    usageErrors: [],
    chargeEstimateU: null,
    reservation: null,
    settle: null,
    timings: {
      startedAt,
      reservedAt: null,
      forwardedAt: null,
      responseAt: null,
      settledAt: null,
      durationMs: 0,
    },
    globalStop: null,
    localEstimateAuthority: LOCAL_ESTIMATE_AUTHORITY,
  };
}

export async function startMeterProxy(options: MeterProxyOptions): Promise<MeterProxyHandle> {
  const config = options.config;
  const proxy = config.proxy;
  const arm = options.arm;
  if (!ARM_KEY.test(arm)) evalError('USAGE', 'arm must match ' + String(ARM_KEY));
  if (options.manageLedger) {
    initEvalLedger(proxy);
  }
  mkdirSync(proxy.recordsDir, { recursive: true });
  const initialReplay = readLedgerReplay(proxy.ledgerPath);
  assertLedgerMatchesProxyConfig(initialReplay.state, proxy);
  if (initialReplay.state.active !== null) {
    evalError('LEDGER_STATE', 'ledger has an unsettled active reservation ' + String(initialReplay.state.active.requestId) + '; refusing to start a proxy that would continue past it');
  }
  if (initialReplay.state.exceeded) {
    evalError('LEDGER_STATE', 'ledger is already exceeded; refusing to start a proxy with no reservable budget');
  }

  let globalStop: MeterProxyGlobalStop | null = null;
  const inFlight = new Set<Promise<void>>();
  const counters = { forwarded: 0, localRejected: 0 };

  const setGlobalStop = (reason: string, detail: string | null): void => {
    if (globalStop === null) globalStop = { reason, detail };
  };

  const handle = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    const remote = req.socket.remoteAddress ?? '';
    if (!(remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1')) {
      sendError(res, 403, 'NON_LOOPBACK_CLIENT', 'only loopback clients are allowed');
      return;
    }
    if (req.method !== 'POST' || req.url !== proxy.requestPath) {
      sendError(res, 404, 'PATH_NOT_ALLOWED', 'only POST ' + proxy.requestPath + ' is proxied');
      return;
    }
    const startedMs = Date.now();
    const startedAt = isoNow();
    let seq = 1;
    try {
      const preReplay = readLedgerReplay(proxy.ledgerPath);
      seq = nextArmSeq(preReplay.events, proxy.recordsDir, arm);
    } catch (error) {
      setGlobalStop('ledger_unreadable', errorMessage(error));
      sendError(res, 500, 'LEDGER_UNREADABLE', 'cannot read the shared budget ledger');
      return;
    }
    const id = requestIdForArm(arm, seq);
    const record = initialRecord(config, arm, id, seq, startedAt);
    const maxStoredBytes = Math.floor(proxy.perRequestCap / proxy.rates.inputMiss) + 1;

    const finish = (statusCode: number, responseBody: unknown, responseContentType?: string, responseHeaders?: http.IncomingHttpHeaders): void => {
      record.timings.durationMs = Math.max(0, Date.now() - startedMs);
      record.globalStop = record.globalStop ?? globalStop?.reason ?? null;
      try {
        writeMeterRecordExclusive(proxy.recordsDir, record);
      } catch (error) {
        setGlobalStop('record_integrity_failure', errorMessage(error));
        sendError(res, 500, (error instanceof EvalHarnessError ? error.code : 'RECORD_WRITE_FAILED'), 'raw meter record could not be written');
        return;
      }
      if (responseBody instanceof Buffer) {
        if (!res.headersSent) {
          const headers: Record<string, string> = { 'content-type': responseContentType ?? 'application/octet-stream', 'content-length': String(responseBody.length) };
          if (responseHeaders !== undefined) {
            for (const [key, value] of Object.entries(responseHeaders)) {
              const lower = key.toLowerCase();
              if (HOP_BY_HOP.has(lower) || lower === 'set-cookie' || value === undefined) continue;
              if (lower === 'content-type' || lower === 'content-length') continue;
              headers[lower] = Array.isArray(value) ? value.join(', ') : value;
            }
          }
          res.writeHead(statusCode, headers);
        }
        if (!res.destroyed) res.end(responseBody);
        return;
      }
      safeJson(res, statusCode, responseBody);
    };

    const localReject = (message: string, httpStatus: number, reason: string, errorCode: string): void => {
      record.decision = 'local_reject';
      record.rejectReason = reason;
      record.error = { code: errorCode, message };
      counters.localRejected += 1;
      finish(httpStatus, { schemaVersion: 1, ok: false, error: { type: 'eval_meter_proxy_error', code: reason, message } });
    };

    let bodyRead: BodyRead;
    try {
      bodyRead = await readRequestBody(req, maxStoredBytes);
    } catch (error) {
      record.error = { code: 'REQUEST_READ_FAILED', message: errorMessage(error) };
      record.timings.durationMs = Math.max(0, Date.now() - startedMs);
      try {
        writeMeterRecordExclusive(proxy.recordsDir, record);
      } catch {
        /* best effort: the request was not readable or recordable */
      }
      if (!res.headersSent && !res.destroyed) sendError(res, 400, 'REQUEST_READ_FAILED', 'request body could not be read');
      return;
    }
    record.bodyBytes = bodyRead.totalBytes;
    if (bodyRead.exceeded) {
      localReject('request body is too large to fit under the explicit per-request reservation cap', 429, 'arm_budget_truncated', 'PER_REQUEST_CAP_EXCEEDED');
      return;
    }
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(bodyRead.buffer.toString('utf8'));
    } catch {
      localReject('request body must be valid JSON', 400, 'invalid_json', 'INVALID_JSON');
      return;
    }
    if (!isRecord(parsedBody)) {
      localReject('request body must be a JSON object', 400, 'invalid_json', 'INVALID_JSON');
      return;
    }
    record.model = typeof parsedBody.model === 'string' ? parsedBody.model : null;
    const rawMax = parsedBody.max_tokens;
    record.maxTokens = typeof rawMax === 'number' && Number.isSafeInteger(rawMax) && rawMax > 0 ? rawMax : null;
    if (record.model !== proxy.model) {
      localReject('request model does not equal the explicit frozen config.proxy.model', 400, 'model_mismatch', 'MODEL_MISMATCH');
      return;
    }
    if (record.maxTokens === null) {
      localReject('request must carry an explicit positive integer max_tokens', 400, 'max_tokens_missing', 'MAX_TOKENS_MISSING');
      return;
    }
    const reservationU = computeReservationU(record.bodyBytes, record.maxTokens, proxy.rates);
    record.reservationU = reservationU;

    let events;
    try {
      const replay = readLedgerReplay(proxy.ledgerPath);
      events = replay.events;
    } catch (error) {
      setGlobalStop('ledger_unreadable', errorMessage(error));
      localReject('cannot read the shared budget ledger', 500, 'ledger_unreadable', 'LEDGER_READ_FAILED');
      return;
    }
    const accounting = armAccountingFromEvents(events, arm);
    if (accounting.settledU >= proxy.armSettledCapU) {
      localReject('arm settled total already reached the explicit arm settled cap', 429, 'arm_budget_truncated', 'ARM_SETTLED_CAP');
      return;
    }
    if (accounting.settleCount >= proxy.armRequestCap) {
      localReject('arm already reached the explicit arm request cap', 429, 'arm_budget_truncated', 'ARM_REQUEST_CAP');
      return;
    }
    if (reservationU > proxy.perRequestCap) {
      localReject('computed request reservation exceeds the explicit per-request cap', 429, 'arm_budget_truncated', 'PER_REQUEST_CAP_EXCEEDED');
      return;
    }

    const reserveOutcome = runBudgetReserve(proxy.ledgerPath, id);
    if (reserveOutcome.exitCode !== 0 || reserveOutcome.body.ok !== true) {
      const gateCode = reserveOutcome.body.error?.code ?? 'RESERVE_FAILED';
      if (gateCode === 'INSUFFICIENT_REMAINING' || gateCode === 'EXCEEDED') {
        record.globalStop = 'global_cap_exhausted';
        setGlobalStop('global_cap_exhausted', gateCode);
        localReject('budget gate refused the reservation: global remaining budget is insufficient', 429, 'global_cap_exhausted', gateCode);
        return;
      }
      if (gateCode === 'ACTIVE_REQUEST_EXISTS') {
        localReject('ledger already has an unsettled active reservation', 409, 'active_request_exists', gateCode);
        return;
      }
      if (gateCode === 'DUPLICATE_REQUEST') {
        localReject('request id already exists in the ledger; refusing a duplicate reservation', 409, 'duplicate_request', gateCode);
        return;
      }
      localReject('budget gate refused the reservation', 500, 'reserve_rejected', gateCode);
      return;
    }
    const afterReserve = readLedgerReplay(proxy.ledgerPath);
    const reserveEvent = [...afterReserve.events].reverse().find((event) => event.type === 'reserve' && event.requestId === id);
    record.decision = 'forwarded';
    record.rejectReason = null;
    record.reservation = {
      requestId: id,
      reservedU: reserveEvent !== undefined && reserveEvent.type === 'reserve' ? reserveEvent.reserved : proxy.perRequestCap,
      eventSeq: reserveEvent?.seq ?? afterReserve.state.events,
    };
    record.timings.reservedAt = isoNow();

    // Reserved: from here every exit path settles exactly once with the same request id.
    let upstream: UpstreamResult;
    try {
      record.timings.forwardedAt = isoNow();
      upstream = await forwardOnce(config, bodyRead.buffer, req.headers);
    } catch (error) {
      upstream = {
        status: null,
        contentType: null,
        headers: {},
        body: Buffer.alloc(0),
        error: { code: 'proxy_forward_exception', message: errorMessage(error) },
      };
    }
    record.timings.responseAt = isoNow();
    if (upstream.error !== null) {
      record.status = null;
      record.error = upstream.error;
    } else {
      record.status = upstream.status;
    }

    let usage: ParsedUsage | null = null;
    let complete = false;
    let charge: number | null = null;
    if (upstream.error === null && upstream.status !== null) {
      const parsed = parseUsageFromUpstream(upstream.status, upstream.contentType, upstream.body);
      record.usageSource = parsed.source;
      record.usageComplete = parsed.complete;
      record.completionMarker = parsed.completionMarker;
      record.usageErrors = parsed.errors;
      if (parsed.complete && parsed.usage !== null) {
        try {
          charge = computeChargeEstimateU(parsed.usage, proxy.rates);
          usage = parsed.usage;
          complete = true;
        } catch (error) {
          record.usageErrors = [...record.usageErrors, 'charge-failed:' + errorMessage(error)];
          complete = false;
          charge = null;
        }
      }
    } else {
      record.usageSource = 'none';
      record.usageComplete = false;
      record.usageErrors = [upstream.error?.code ?? 'no-upstream-response'];
    }
    record.usage = usage;
    record.usageComplete = complete;
    record.chargeEstimateU = charge;

    const stopReason = providerStopReason(upstream.error === null ? upstream.status : null);
    if (stopReason !== null) {
      record.globalStop = stopReason;
      setGlobalStop(stopReason, 'upstream status ' + String(upstream.status));
    }

    const settleOutcome = complete && charge !== null
      ? runBudgetSettle({ ledger: proxy.ledgerPath, requestId: id, usage: String(charge), complete: true })
      : runBudgetSettle({ ledger: proxy.ledgerPath, requestId: id, incomplete: true });
    if (settleOutcome.exitCode !== 0 || settleOutcome.body.ok !== true) {
      const settleCode = settleOutcome.body.error?.code ?? 'SETTLE_FAILED';
      record.error = record.error ?? { code: settleCode, message: 'budget gate settle failed: ' + settleCode };
      record.globalStop = 'budget_settle_failure';
      setGlobalStop('budget_settle_failure', settleCode);
      counters.forwarded += 1;
      finish(500, { schemaVersion: 1, ok: false, error: { type: 'eval_meter_proxy_error', code: 'budget_settle_failure', message: 'budget gate settle failed' } });
      return;
    }
    const afterSettle = readLedgerReplay(proxy.ledgerPath);
    const settlement = afterSettle.state.settlements.find((entry) => entry.requestId === id);
    if (settlement !== undefined) {
      record.settle = {
        chargedU: settlement.charged,
        eventSeq: settlement.seq,
        reason: settlement.reason,
        complete: settlement.complete,
        incomplete: settlement.incomplete,
        usageU: settlement.usage,
      };
    }
    record.timings.settledAt = isoNow();
    counters.forwarded += 1;

    if (upstream.error !== null) {
      const errorCode = upstream.error.code;
      const statusCode = errorCode === 'upstream_timeout' ? 504 : 502;
      finish(statusCode, { schemaVersion: 1, ok: false, error: { type: 'eval_meter_proxy_error', code: errorCode, message: upstream.error.message } });
      return;
    }
    if (upstream.status === null) {
      finish(502, { schemaVersion: 1, ok: false, error: { type: 'eval_meter_proxy_error', code: 'upstream_error', message: 'upstream returned no status' } });
      return;
    }
    finish(upstream.status, upstream.body, upstream.contentType ?? 'application/octet-stream', upstream.headers);
  };

  const server = http.createServer((req, res) => {
    const task = handle(req, res).catch((error) => {
      setGlobalStop('proxy_internal_error', errorMessage(error));
      if (!res.headersSent && !res.destroyed) sendError(res, 500, 'PROXY_INTERNAL_ERROR', 'metering proxy internal error');
      else if (!res.destroyed) res.end();
    });
    const tracked = task.finally(() => {
      inFlight.delete(tracked);
    });
    inFlight.add(tracked);
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(proxy.listenPort, proxy.listenHost, () => {
      server.removeListener('error', rejectListen);
      resolveListen();
    });
  }).catch((error) => {
    throw new EvalHarnessError('PROXY_LISTEN_FAILED', 'cannot listen on explicit loopback address: ' + errorMessage(error));
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    server.close();
    throw new EvalHarnessError('PROXY_LISTEN_FAILED', 'metering proxy did not bind a TCP port');
  }
  const port = address.port;
  const baseUrl = 'http://127.0.0.1:' + String(port);
  const requestUrl = baseUrl + proxy.requestPath;

  const drain = async (): Promise<void> => {
    while (inFlight.size > 0) {
      await Promise.allSettled([...inFlight]);
      if (inFlight.size > 0) await new Promise((done) => setTimeout(done, 5));
    }
  };
  const close = async (): Promise<void> => {
    server.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await drain();
  };

  return {
    host: '127.0.0.1',
    port,
    baseUrl,
    requestUrl,
    arm,
    getGlobalStop: () => globalStop,
    drain,
    close,
    stats: () => ({ ...counters }),
    aggregate: () => aggregateArmRecords(listArmMeterRecords(proxy.recordsDir, arm)),
  };
}

export function substituteExecutorEnv(template: Record<string, string>, values: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, raw] of Object.entries(template)) {
    result[key] = raw.replace(/\{([A-Za-z0-9_]+)\}/gu, (match, name: string) => {
      const replacement = values[name];
      if (replacement === undefined) throw new EvalHarnessError('CONFIG_INVALID', 'executor.env.' + key + ' has unknown placeholder ' + match);
      return replacement;
    });
  }
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const USAGE = [
  'usage:',
  '  node src/tools/eval-meter-proxy.ts serve --config=<config.json> --arm=<arm-key> [--json]',
  '  node src/tools/eval-meter-proxy.ts --help',
  '',
  'Loopback-only per-request metering proxy. Every cap, rate, upstream URL, model,',
  'approvalRef and path comes from the explicit frozen config; there are no defaults.',
  'serve creates a NEW ledger at config.proxy.ledgerPath (existing ledgers are refused)',
  'and prints one JSON listening line {event:"listening", baseUrl, requestUrl, ...} on stdout.',
  '',
  'exit codes: exit 0 clean shutdown; exit 2 argument/config/IO error (JSON error with --json, no stack).',
].join('\n');

function parseCli(argv: string[]): { help: boolean; configPath: string; arm: string; json: boolean } {
  if (argv.length === 0) throw new EvalHarnessError('USAGE', 'missing command; ' + USAGE);
  if (argv.includes('--help') || argv.includes('-h') || argv[0] === 'help') return { help: true, configPath: '', arm: '', json: false };
  if (argv[0] !== 'serve') throw new EvalHarnessError('USAGE', 'unknown command ' + JSON.stringify(argv[0]) + '; ' + USAGE);
  let configPath = '';
  let arm = '';
  let json = false;
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (arg === '--json') {
      if (json) throw new EvalHarnessError('USAGE', 'duplicate option --json');
      json = true;
      continue;
    }
    if (!arg.startsWith('--') || !arg.includes('=')) throw new EvalHarnessError('USAGE', 'unknown or malformed argument ' + JSON.stringify(arg) + '; ' + USAGE);
    const body = arg.slice(2);
    const eq = body.indexOf('=');
    const name = body.slice(0, eq);
    const value = body.slice(eq + 1);
    if (value === '') throw new EvalHarnessError('USAGE', 'option --' + name + ' requires a non-empty value');
    if (name === 'config') {
      if (configPath !== '') throw new EvalHarnessError('USAGE', 'duplicate option --config');
      configPath = value;
    } else if (name === 'arm') {
      if (arm !== '') throw new EvalHarnessError('USAGE', 'duplicate option --arm');
      arm = value;
    } else {
      throw new EvalHarnessError('USAGE', 'unknown option --' + name + '; ' + USAGE);
    }
  }
  if (configPath === '') throw new EvalHarnessError('USAGE', 'missing required option --config=<config.json>; ' + USAGE);
  if (arm === '') throw new EvalHarnessError('USAGE', 'missing required option --arm=<arm-key>; ' + USAGE);
  return { help: false, configPath, arm, json };
}

export async function runMeterProxyCli(argv: string[]): Promise<number> {
  let json = argv.includes('--json');
  try {
    const parsed = parseCli(argv);
    json = parsed.json;
    if (parsed.help) {
      process.stdout.write(USAGE + '\n');
      return 0;
    }
    const loaded = loadEvalHarnessConfig(parsed.configPath);
    const proxy = await startMeterProxy({ config: loaded.config, arm: parsed.arm, manageLedger: true });
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: true,
      event: 'listening',
      host: proxy.host,
      port: proxy.port,
      baseUrl: proxy.baseUrl,
      requestUrl: proxy.requestUrl,
      arm: proxy.arm,
    }) + '\n');
    await new Promise<void>((resolveShutdown) => {
      const shutdown = (): void => {
        process.removeListener('SIGINT', shutdown);
        process.removeListener('SIGTERM', shutdown);
        void proxy.close().then(() => resolveShutdown());
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    });
    return 0;
  } catch (error) {
    const code = error instanceof EvalHarnessError ? error.code : 'UNEXPECTED_ERROR';
    const exitCode = error instanceof EvalHarnessError ? error.exitCode : 1;
    const message = errorMessage(error);
    if (json) process.stdout.write(JSON.stringify({ schemaVersion: 1, ok: false, command: 'eval-meter-proxy', error: { code, message } }) + '\n');
    else process.stderr.write('eval-meter-proxy: ' + code + ': ' + message + '\n');
    return exitCode;
  }
}

function isEntryPoint(): boolean {
  const arg = process.argv[1];
  if (arg === undefined || arg === '') return false;
  try {
    return realpathSync(resolve(arg)) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  void runMeterProxyCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
