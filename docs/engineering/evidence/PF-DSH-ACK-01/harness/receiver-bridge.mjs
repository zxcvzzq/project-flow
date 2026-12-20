#!/usr/bin/env node
// PF --receiver-cmd bridge for the isolated C7 experiment.
// Reads one PF message from stdin, POSTs the exact bytes to the real DSH host plugin,
// and emits ONE ACK line only when the host itself returned a 2xx JSON ACK with the same eventId.
// It never dedupes locally and never fabricates an ACK. No third-party packages.
import fs from 'node:fs';
import http from 'node:http';

const NOTIFY_PATH = '/__pf_c7__/notify';
const DEFAULT_TIMEOUT_MS = 9000;
const MAX_STDIN_BYTES = 1024 * 1024;
const MAX_RESPONSE_BYTES = 64 * 1024;
let secretToken = '';

function redact(text) {
  let out = String(text);
  if (secretToken) out = out.split(secretToken).join('[redacted]');
  out = out.replace(/([?&](?:token|access_token|launch_token)=)[^&\s]+/g, '$1[redacted]');
  return out;
}

function writeFd(fd, text) {
  try { fs.writeSync(fd, text); } catch { /* stderr closed; nothing else to do */ }
}

function fail(message, code = 1) {
  writeFd(2, 'receiver-bridge: ' + redact(message) + '\n');
  process.exit(code);
}

function parseArgs(argv) {
  const opts = { endpoint: null, timeoutMs: DEFAULT_TIMEOUT_MS };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--endpoint') {
      opts.endpoint = argv[++i];
    } else if (arg.startsWith('--endpoint=')) {
      opts.endpoint = arg.slice('--endpoint='.length);
    } else if (arg === '--timeout-ms') {
      opts.timeoutMs = Number(argv[++i]);
    } else if (arg.startsWith('--timeout-ms=')) {
      opts.timeoutMs = Number(arg.slice('--timeout-ms='.length));
    } else {
      fail('usage: receiver-bridge.mjs --endpoint <endpoint.json> [--timeout-ms N]; unknown argument: ' + arg.slice(0, 80), 2);
    }
  }
  if (!opts.endpoint) fail('usage: receiver-bridge.mjs --endpoint <endpoint.json>; missing --endpoint', 2);
  if (!Number.isInteger(opts.timeoutMs) || opts.timeoutMs < 100 || opts.timeoutMs > 60000) {
    fail('--timeout-ms must be an integer in [100, 60000]', 2);
  }
  return opts;
}

function isLoopbackHost(hostname) {
  return hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
}

function readEndpoint(file) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    fail('cannot read endpoint file: ' + (err && err.code ? err.code : 'invalid JSON') + ' (path=' + file + ')', 2);
  }
  if (!parsed || typeof parsed !== 'object') fail('endpoint file is not a JSON object', 2);
  if (typeof parsed.token !== 'string' || parsed.token.length === 0) fail('endpoint file has no token', 2);
  secretToken = parsed.token;
  let url;
  try { url = new URL(parsed.origin); } catch { fail('endpoint file has an invalid origin', 2); }
  if (url.protocol !== 'http:' || !isLoopbackHost(url.hostname)) {
    fail('endpoint origin must be plain http on a loopback address', 2);
  }
  if (!url.port) fail('endpoint origin has no explicit port', 2);
  return { origin: url, token: parsed.token };
}

async function readStdin() {
  const chunks = [];
  let total = 0;
  for await (const chunk of process.stdin) {
    total += chunk.length;
    if (total > MAX_STDIN_BYTES) fail('stdin message exceeds ' + MAX_STDIN_BYTES + ' bytes', 2);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rawInput = await readStdin();
  let input;
  try {
    input = JSON.parse(rawInput.toString('utf8'));
  } catch {
    fail('stdin is not complete JSON', 2);
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('stdin JSON must be an object', 2);
  if (typeof input.notificationEventId !== 'string' || input.notificationEventId.length === 0) {
    fail('stdin JSON has no non-empty notificationEventId', 2);
  }
  const eventId = input.notificationEventId;
  const { origin, token } = readEndpoint(opts.endpoint);

  const target = new URL(NOTIFY_PATH, origin.origin);
  let settled = false;
  let timer = null;
  let req = null;
  const finish = (fn) => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    fn();
  };
  const failNetwork = (reason) => finish(() => {
    try { if (req) req.destroy(); } catch { /* ignore */ }
    fail(reason + ' (eventId=' + eventId.slice(0, 160) + '); no ACK emitted', 1);
  });

  timer = setTimeout(() => failNetwork('timeout after ' + opts.timeoutMs + 'ms'), opts.timeoutMs);

  req = http.request({
    protocol: 'http:',
    hostname: origin.hostname,
    port: origin.port,
    path: target.pathname,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': String(rawInput.length),
      authorization: 'Bearer ' + token,
    },
  });

  req.on('error', (err) => failNetwork('host request failed: ' + (err && err.code ? err.code + ' ' : '') + (err && err.message ? err.message : String(err))));
  req.on('timeout', () => failNetwork('socket timeout after ' + opts.timeoutMs + 'ms'));
  req.on('response', (res) => {
    const chunks = [];
    let total = 0;
    res.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_RESPONSE_BYTES) {
        failNetwork('host response exceeds ' + MAX_RESPONSE_BYTES + ' bytes');
        return;
      }
      chunks.push(chunk);
    });
    res.on('aborted', () => failNetwork('host response aborted before completion'));
    res.on('error', (err) => failNetwork('host response error: ' + (err && err.message ? err.message : String(err))));
    res.on('end', () => {
      if (settled) return;
      const status = res.statusCode ?? 0;
      const text = Buffer.concat(chunks).toString('utf8');
      if (status < 200 || status >= 300) {
        failNetwork('host returned HTTP ' + status + ' (body=' + JSON.stringify(text.slice(0, 300)) + ')');
        return;
      }
      let ack;
      try { ack = JSON.parse(text); } catch {
        failNetwork('host 2xx response is not JSON');
        return;
      }
      if (!ack || typeof ack !== 'object' || Array.isArray(ack)) {
        failNetwork('host 2xx response JSON is not an object');
        return;
      }
      if (typeof ack.notificationEventId !== 'string' || ack.notificationEventId !== eventId) {
        failNetwork('host ACK notificationEventId mismatch');
        return;
      }
      if (typeof ack.receivedAt !== 'string' || ack.receivedAt.length === 0) {
        failNetwork('host ACK has no receivedAt');
        return;
      }
      finish(() => {
        // Exactly one compact stdout line, and only from a real 2xx host ACK with matching eventId.
        writeFd(1, JSON.stringify({ notificationEventId: ack.notificationEventId, receivedAt: ack.receivedAt }) + '\n');
        process.exit(0);
      });
    });
  });
  // An early close before 'response'/'end' must not be mistaken for success.
  req.on('close', () => {
    if (!settled) setTimeout(() => failNetwork('host connection closed before a complete response'), 10);
  });

  req.end(rawInput);
}

main().catch((err) => fail('unexpected failure: ' + (err && err.message ? err.message : String(err)), 1));
