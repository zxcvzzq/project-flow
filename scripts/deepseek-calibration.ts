#!/usr/bin/env node
/**
 * PF-CALIBRATION-GATE-01: Standalone real-transport CLI entrypoint.
 *
 * - Strictly isolated: uses Node 24 built-ins and calibration gate/ledger only.
 * - Resolves OS user's fixed private root purely via os.userInfo().homedir
 *   (unaffected by cwd, HOME, FLOW_HOME, XDG_*, or CLI flags).
 * - Zero test overrides, zero init/reset, zero redirects/retries/proxies.
 * - Importing this module performs zero env key reads, zero disk I/O, zero network.
 */

import { realpathSync } from 'node:fs';
import { request as httpsRequest } from 'node:https';
import { userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAX_REQUEST_DURATION_MS,
  checkTransparentResponseEncoding,
  evaluateSettlementTierProof,
  parseCalibrationCliArgs,
  runCalibrationCommand,
  validateCalibrationApiKey,
} from '../src/core/deepseek-calibration-gate.ts';
import type {
  CalibrationCommandOutput,
  CalibrationTransport,
  CalibrationTransportRequest,
  SettlementTierEvidence,
  TransportOutcome,
} from '../src/core/deepseek-calibration-gate.ts';
import {
  CAMPAIGN_ID,
  DEFAULT_LEDGER_IO,
  ENDPOINT_URL,
  LedgerIntegrityError,
  readTrustedPrivateFileBytes,
  scanStrictJsonBytes,
  verifyIdentityAndRootTrust,
} from '../src/core/deepseek-calibration-ledger.ts';
import type { LedgerIoAdapter } from '../src/core/deepseek-calibration-ledger.ts';

export const TIER_EVIDENCE_FILE_NAME = 'tier-evidence.json';
export const MAX_TIER_EVIDENCE_BYTES = 16 * 1024;

export interface ShippedCalibrationOverrides {
  readonly privateRoot?: string;
  readonly transport?: CalibrationTransport;
  readonly io?: LedgerIoAdapter;
  readonly nowMs?: () => number;
  readonly requestId?: string;
  readonly attemptId?: string;
  readonly requestTimeoutMs?: number;
}

export type OperatorTierEvidenceLoad =
  | { readonly ok: true; readonly evidence: SettlementTierEvidence }
  | { readonly ok: false; readonly errorCode: string };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Load the operator-preset declaration from the fixed path inside the private
 * campaign root. This is a local, private, owner-controlled input, not a
 * cryptographic attestation and not a substitute for verifying real prices,
 * clock or billing facts. It is read only on the live shipped path, before
 * reservation/lock/transport, and is never re-read after a response.
 */
export function loadOperatorTierEvidence(
  privateRoot: string,
  io: LedgerIoAdapter = DEFAULT_LEDGER_IO,
): OperatorTierEvidenceLoad {
  let euid: number;
  try {
    euid = verifyIdentityAndRootTrust(privateRoot, io);
  } catch (err) {
    return {
      ok: false,
      errorCode: err instanceof LedgerIntegrityError ? err.code : 'TIER_EVIDENCE_FILE_UNSAFE',
    };
  }
  let bytes: Uint8Array;
  try {
    bytes = readTrustedPrivateFileBytes(
      join(privateRoot, TIER_EVIDENCE_FILE_NAME),
      euid,
      io,
      MAX_TIER_EVIDENCE_BYTES,
    );
  } catch (err) {
    return {
      ok: false,
      errorCode: err instanceof LedgerIntegrityError ? err.code : 'TIER_EVIDENCE_FILE_UNSAFE',
    };
  }
  const scan = scanStrictJsonBytes(bytes, {
    requireAllNumbersCanonicalInt: true,
    maxBytes: MAX_TIER_EVIDENCE_BYTES,
  });
  if (!scan.ok) {
    const errorCode =
      scan.errorCode === 'JSON_DUPLICATE_KEY'
        ? 'TIER_EVIDENCE_DUPLICATE_KEY'
        : scan.errorCode === 'JSON_NON_CANONICAL_NUMBER'
          ? 'TIER_EVIDENCE_NON_CANONICAL_NUMBER'
          : scan.errorCode === 'JSON_TOO_LARGE'
            ? 'TIER_EVIDENCE_TOO_LARGE'
            : 'TIER_EVIDENCE_INVALID_JSON';
    return { ok: false, errorCode };
  }
  if (!isPlainRecord(scan.value)) {
    return { ok: false, errorCode: 'TIER_EVIDENCE_INVALID' };
  }
  const evaluated = evaluateSettlementTierProof(scan.value as unknown as SettlementTierEvidence);
  if (!evaluated.ok) {
    return { ok: false, errorCode: evaluated.reasonCode };
  }
  const raw = scan.value;
  const rawCalendar = raw['calendarDayTypes'];
  if (!isPlainRecord(rawCalendar)) {
    return { ok: false, errorCode: 'TIER_CALENDAR_INVALID_TYPE' };
  }
  const calendarCopy: Record<string, 'workday' | 'weekend' | 'holiday'> = Object.create(null);
  for (const key of Object.getOwnPropertyNames(rawCalendar)) {
    calendarCopy[key] = rawCalendar[key] as 'workday' | 'weekend' | 'holiday';
  }
  // Build a fresh closed copy: later file changes or response fields can never
  // mutate this validated in-memory declaration.
  const evidence: {
    priceVersion: string;
    snapshotSha256: string;
    sourceKind: string;
    tailChargesConfirmedZero: boolean;
    startUtc: string;
    endUtc: string;
    clockUncertaintySec: number;
    calendarDayTypes: Readonly<Record<string, 'workday' | 'weekend' | 'holiday'>>;
    declaredTier?: SettlementTierEvidence['declaredTier'];
  } = {
    priceVersion: raw['priceVersion'] as string,
    snapshotSha256: raw['snapshotSha256'] as string,
    sourceKind: raw['sourceKind'] as string,
    tailChargesConfirmedZero: raw['tailChargesConfirmedZero'] as boolean,
    startUtc: raw['startUtc'] as string,
    endUtc: raw['endUtc'] as string,
    clockUncertaintySec: raw['clockUncertaintySec'] as number,
    calendarDayTypes: Object.freeze(calendarCopy),
  };
  if (Object.prototype.hasOwnProperty.call(raw, 'declaredTier')) {
    evidence.declaredTier = raw['declaredTier'] as SettlementTierEvidence['declaredTier'];
  }
  return { ok: true, evidence: Object.freeze(evidence) };
}

export function resolveOsUserPrivateRoot(): string {
  const passwdHome = userInfo().homedir;
  if (typeof passwdHome !== 'string' || passwdHome.trim() === '' || !passwdHome.startsWith('/')) {
    throw new Error('UNRESOLVABLE_OS_USER_HOME');
  }
  return join(resolve(passwdHome), '.pf-calibration-gate', CAMPAIGN_ID);
}

function measureRawHeadersBytes(rawHeaders: readonly string[]): number {
  let total = 0;
  for (let i = 0; i < rawHeaders.length; i += 2) {
    const name = rawHeaders[i] ?? '';
    const value = rawHeaders[i + 1] ?? '';
    total += Buffer.byteLength(name, 'utf8') + 2 + Buffer.byteLength(value, 'utf8') + 2;
  }
  return total;
}

function createDirectHttpsTransport(): CalibrationTransport {
  return async (reqConfig: CalibrationTransportRequest): Promise<TransportOutcome> => {
    const parsedUrl = new URL(reqConfig.url);
    if (
      reqConfig.url !== ENDPOINT_URL ||
      parsedUrl.protocol !== 'https:' ||
      parsedUrl.hostname !== 'api.deepseek.com' ||
      parsedUrl.port !== '' ||
      parsedUrl.pathname !== '/chat/completions'
    ) {
      return { ok: false, reasonCode: 'TRANSPORT_INVALID_ENDPOINT' };
    }

    return await new Promise<TransportOutcome>((resolveOutcome) => {
      let settled = false;
      const finish = (outcome: TransportOutcome): void => {
        if (settled) return;
        settled = true;
        reqConfig.signal.removeEventListener('abort', onAbort);
        resolveOutcome(outcome);
      };

      const req = httpsRequest(
        {
          protocol: 'https:',
          hostname: 'api.deepseek.com',
          port: 443,
          path: '/chat/completions',
          method: 'POST',
          agent: false,
          servername: 'api.deepseek.com',
          rejectUnauthorized: true,
          headers: {
            ...reqConfig.headers,
            'content-length': String(reqConfig.bodyBytes.byteLength),
          },
          timeout: Math.min(reqConfig.timeoutMs, MAX_REQUEST_DURATION_MS),
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          const headerBytesLength = measureRawHeadersBytes(res.rawHeaders ?? []);
          // P1-07: capture the response representation at the real HTTPS
          // callback boundary. Only transparent representations are accepted:
          // absent, Content-Encoding identity, or Transfer-Encoding
          // chunked/identity (single HTTP token, case-insensitive). Node 24
          // legitimately surfaces Transfer-Encoding: chunked for a complete
          // de-chunked 200 JSON body, so rejecting header presence alone would
          // freeze the sole live attempt on a legal response. The closed
          // vocabulary is shared with the gate guard (no boundary drift);
          // unsupported/duplicate/contradictory values are refused before
          // body bytes are trusted or parsed. No claim is made about the real
          // provider's framing.
          const encodingVerdict = checkTransparentResponseEncoding(
            res.headers['content-encoding'],
            res.headers['transfer-encoding'],
          );
          if (!encodingVerdict.ok) {
            res.destroy();
            req.destroy();
            finish({
              ok: false,
              reasonCode: encodingVerdict.reasonCode,
              statusCode,
              headerBytesLength,
            });
            return;
          }

          if (headerBytesLength > reqConfig.maxHeaderBytes) {
            res.destroy();
            req.destroy();
            finish({ ok: false, reasonCode: 'TRANSPORT_HEADERS_TOO_LARGE', statusCode, headerBytesLength });
            return;
          }

          if (statusCode >= 300 && statusCode < 400) {
            res.destroy();
            req.destroy();
            finish({ ok: false, reasonCode: 'TRANSPORT_REDIRECT_FORBIDDEN', statusCode, headerBytesLength });
            return;
          }

          if (statusCode >= 100 && statusCode < 200) {
            res.destroy();
            req.destroy();
            finish({ ok: false, reasonCode: 'TRANSPORT_UPGRADE_FORBIDDEN', statusCode, headerBytesLength });
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;

          res.on('data', (chunk: Buffer) => {
            if (settled) return;
            totalBytes += chunk.byteLength;
            if (totalBytes > reqConfig.maxBodyBytes) {
              res.destroy();
              req.destroy();
              finish({ ok: false, reasonCode: 'TRANSPORT_BODY_TOO_LARGE', statusCode, headerBytesLength });
              return;
            }
            chunks.push(chunk);
          });

          res.on('aborted', () => {
            finish({
              ok: false,
              reasonCode: 'TRANSPORT_TRUNCATED_STREAM',
              statusCode,
              headerBytesLength,
              bodyBytes: Buffer.concat(chunks),
            });
          });

          res.on('end', () => {
            if (!res.complete) {
              finish({
                ok: false,
                reasonCode: 'TRANSPORT_TRUNCATED_STREAM',
                statusCode,
                headerBytesLength,
                bodyBytes: Buffer.concat(chunks),
              });
              return;
            }
            finish({
              ok: true,
              statusCode,
              headerBytesLength,
              bodyBytes: Buffer.concat(chunks),
              truncated: false,
            });
          });

          res.on('close', () => {
            if (!settled) {
              finish({
                ok: false,
                reasonCode: 'TRANSPORT_TRUNCATED_STREAM',
                statusCode,
                headerBytesLength,
                bodyBytes: Buffer.concat(chunks),
              });
            }
          });

          res.on('error', () => {
            finish({ ok: false, reasonCode: 'TRANSPORT_RESPONSE_ERROR', statusCode, headerBytesLength });
          });
        },
      );

      const onAbort = (): void => {
        req.destroy();
        finish({ ok: false, reasonCode: 'TRANSPORT_ABORTED' });
      };

      if (reqConfig.signal.aborted) {
        onAbort();
        return;
      }
      reqConfig.signal.addEventListener('abort', onAbort, { once: true });

      req.on('upgrade', (_res, socket) => {
        socket.destroy();
        req.destroy();
        finish({ ok: false, reasonCode: 'TRANSPORT_UPGRADE_FORBIDDEN' });
      });

      req.on('timeout', () => {
        req.destroy();
        finish({ ok: false, reasonCode: 'TRANSPORT_TIMEOUT' });
      });

      req.on('error', () => {
        finish({ ok: false, reasonCode: 'TRANSPORT_NETWORK_ERROR' });
      });

      req.end(reqConfig.bodyBytes);
    });
  };
}

export async function runShippedCalibrationCli(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  overrides: ShippedCalibrationOverrides = {},
): Promise<CalibrationCommandOutput> {
  const io = overrides.io ?? DEFAULT_LEDGER_IO;
  const parsed = parseCalibrationCliArgs(argv);
  // P1-06: the production root and the production HTTPS transport are an
  // inseparable pair. Any assembly that replaces the root, I/O or clock must
  // inject a synthetic transport and can never select the production one.
  const syntheticAssembly =
    overrides.privateRoot !== undefined ||
    overrides.io !== undefined ||
    overrides.nowMs !== undefined ||
    overrides.requestId !== undefined ||
    overrides.attemptId !== undefined ||
    overrides.requestTimeoutMs !== undefined;
  let privateRoot: string;
  try {
    privateRoot = overrides.privateRoot ?? resolveOsUserPrivateRoot();
  } catch {
    return {
      exitCode: 2,
      ok: false,
      mode: parsed.ok && parsed.mode !== undefined ? parsed.mode : 'invalid',
      payload: {
        ok: false,
        campaignId: CAMPAIGN_ID,
        errorCode: 'UNRESOLVABLE_OS_USER_HOME',
        sent: false,
      },
    };
  }
  if (parsed.ok && parsed.mode === 'live') {
    if (syntheticAssembly && typeof overrides.transport !== 'function') {
      return {
        exitCode: 2,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: 'SYNTHETIC_ASSEMBLY_REQUIRES_SYNTHETIC_TRANSPORT',
          sent: false,
        },
      };
    }
    // Preserve the established live CLI error ordering: missing/invalid operator
    // credentials fail with exit 2 before any disk/ledger/evidence access.
    if (!validateCalibrationApiKey(env).ok) {
      return await runCalibrationCommand({ argv, env, privateRoot, io });
    }
    // The operator-preset declaration is required on the shipped live path and
    // is validated before lock acquisition, reservation, or transport contact.
    const loaded = loadOperatorTierEvidence(privateRoot, io);
    if (!loaded.ok) {
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: loaded.errorCode,
          sent: false,
        },
      };
    }
    return await runCalibrationCommand({
      argv,
      env,
      privateRoot,
      io,
      transport: syntheticAssembly ? overrides.transport! : createDirectHttpsTransport(),
      nowMs: overrides.nowMs,
      requestId: overrides.requestId,
      attemptId: overrides.attemptId,
      requestTimeoutMs: overrides.requestTimeoutMs,
      tierEvidence: loaded.evidence,
    });
  }
  // Default, dry-run, status, and invalid argv never touch the tier file, API
  // key environment variable, ledger write helpers, or a network transport.
  return await runCalibrationCommand({
    argv,
    env,
    privateRoot,
    io,
    transport: overrides.transport,
    nowMs: overrides.nowMs,
    requestId: overrides.requestId,
    attemptId: overrides.attemptId,
    requestTimeoutMs: overrides.requestTimeoutMs,
  });
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let result: CalibrationCommandOutput;
  try {
    // No overrides: the real CLI path keeps the fixed OS-user root and the
    // production HTTPS transport bound together and unreachable from tests.
    result = await runShippedCalibrationCli(argv, process.env);
  } catch {
    process.stderr.write(
      `${JSON.stringify({ ok: false, campaignId: CAMPAIGN_ID, errorCode: 'CALIBRATION_COMMAND_FAILED', sent: false })}\n`,
    );
    process.exitCode = 1;
    return;
  }

  const line = `${JSON.stringify(result.payload)}\n`;
  if (result.exitCode === 0) {
    process.stdout.write(line);
  } else {
    process.stderr.write(line);
  }
  process.exitCode = result.exitCode;
}

function isExecutedAsMain(): boolean {
  const entry = process.argv[1];
  if (typeof entry !== 'string' || entry === '') return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isExecutedAsMain()) {
  void main();
}
