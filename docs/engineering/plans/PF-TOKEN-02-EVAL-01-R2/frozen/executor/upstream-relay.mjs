/**
 * PF-TOKEN-02-EVAL-01 frozen local HTTP -> HTTPS upstream relay.
 *
 * The accepted harness metering proxy only allows an explicit loopback http:// upstreamUrl.
 * This relay listens on 127.0.0.1 and forwards ONLY POST /anthropic/v1/messages to
 * https://api.deepseek.com/anthropic/v1/messages (the provider endpoint used by the old pilot).
 * Body bytes and response bytes (including SSE streaming) are piped unchanged; the body is
 * never parsed, persisted, echoed to stdout or logged. Headers are forwarded to the provider
 * unchanged apart from Host/Content-Length / hop-by-hop handling; the relay never logs
 * request headers, so the Authorization credential is never printed or written.
 * No retry, no redirect following, no other host or path.
 */
import http from 'node:http';
import https from 'node:https';

const LISTEN_HOST = '127.0.0.1';
const DEFAULT_PORT = 58321;
const UPSTREAM_HOST = 'api.deepseek.com';
const UPSTREAM_PORT = 443;
const ALLOWED_PATH = '/anthropic/v1/messages';
const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'proxy-connection']);

function usage() {
  process.stdout.write('usage: node upstream-relay.mjs [--port=<1024-65535>]   (default ' + String(DEFAULT_PORT) + ', always 127.0.0.1)\n');
}

let port = DEFAULT_PORT;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i];
  if (arg === '--help' || arg === '-h') { usage(); process.exit(0); }
  if (arg.startsWith('--port=')) port = Number(arg.slice('--port='.length));
  else if (arg === '--port') { i += 1; port = Number(argv[i]); }
  else { process.stderr.write('upstream-relay: unknown argument\n'); usage(); process.exit(2); }
}
if (!Number.isInteger(port) || port < 1024 || port > 65535) { process.stderr.write('upstream-relay: port must be an integer 1024..65535\n'); process.exit(2); }

const agent = new https.Agent({ keepAlive: true, maxSockets: 4 });

const server = http.createServer((req, res) => {
  const requestPath = req.url ?? '';
  if (req.method === 'GET' && requestPath === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'pf-eval-upstream-relay', listen: LISTEN_HOST + ':' + String(port), upstream: 'https://' + UPSTREAM_HOST + ALLOWED_PATH }) + '\n');
    return;
  }
  if (req.method !== 'POST' || requestPath !== ALLOWED_PATH) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end('{"error":"not_found"}\n');
    req.resume();
    return;
  }
  const headers = {};
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    const lower = name.toLowerCase();
    if (HOP_BY_HOP.has(lower) || lower === 'host') continue;
    headers[lower] = value;
  }
  headers['host'] = UPSTREAM_HOST;
  if (typeof req.headers['content-length'] === 'string') headers['content-length'] = req.headers['content-length'];
  let responded = false;
  const upstreamRequest = https.request({
    host: UPSTREAM_HOST,
    port: UPSTREAM_PORT,
    path: ALLOWED_PATH,
    method: 'POST',
    headers,
    agent,
  });
  upstreamRequest.on('response', (upstreamResponse) => {
    responded = true;
    res.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
    upstreamResponse.on('error', () => { res.destroy(); });
    upstreamResponse.on('aborted', () => { res.destroy(); });
    upstreamResponse.pipe(res);
  });
  upstreamRequest.on('error', () => {
    if (!responded && !res.headersSent) {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end('{"type":"error","error":{"type":"api_error","message":"upstream relay request failed"}}\n');
    } else {
      res.destroy();
    }
  });
  res.on('close', () => { if (!res.writableEnded) upstreamRequest.destroy(); });
  req.on('aborted', () => { upstreamRequest.destroy(); });
  req.on('error', () => { upstreamRequest.destroy(); });
  req.pipe(upstreamRequest);
});

server.requestTimeout = 0;
server.headersTimeout = 60000;
server.on('error', (error) => { process.stderr.write('upstream-relay: server error ' + String(error && error.code ? error.code : 'unknown') + '\n'); process.exit(1); });
server.listen(port, LISTEN_HOST, () => {
  process.stdout.write('pf-eval-upstream-relay listening http://' + LISTEN_HOST + ':' + String(port) + ' POST ' + ALLOWED_PATH + ' -> https://' + UPSTREAM_HOST + ALLOWED_PATH + '\n');
});

function shutdown() {
  server.close(() => { agent.destroy(); process.exit(0); });
  setTimeout(() => { agent.destroy(); process.exit(0); }, 2000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
