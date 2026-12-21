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
  runCalibrationCommand,
} from '../src/core/deepseek-calibration-gate.ts';
import type {
  CalibrationTransport,
  CalibrationTransportRequest,
  TransportOutcome,
} from '../src/core/deepseek-calibration-gate.ts';
import { CAMPAIGN_ID, ENDPOINT_URL } from '../src/core/deepseek-calibration-ledger.ts';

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

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let privateRoot = '';
  try {
    privateRoot = resolveOsUserPrivateRoot();
  } catch {
    process.stderr.write(`${JSON.stringify({ ok: false, campaignId: CAMPAIGN_ID, errorCode: 'UNRESOLVABLE_OS_USER_HOME' })}\n`);
    process.exitCode = 2;
    return;
  }

  const result = await runCalibrationCommand({
    argv,
    env: process.env,
    privateRoot,
    transport: createDirectHttpsTransport(),
  });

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
