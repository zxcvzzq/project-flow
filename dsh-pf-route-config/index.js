import { createRouteConfigService, RouteServiceAuthError } from './src/service.js';
import { createProgressService } from './src/progress-service.js';

export const name = 'pf-route-config';

const PREFIX = '/pf-route-config';
const MAX_BODY_BYTES = 64 * 1024;

function sendJson(res, status, payload) {
  if (res.writableEnded || res.destroyed) return;
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const ct = String(req.headers['content-type'] ?? '').toLowerCase();
  if (!ct.startsWith('application/json')) {
    throw new RouteServiceAuthError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  }
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new RouteServiceAuthError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds size limit.');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new RouteServiceAuthError(400, 'INVALID_JSON_BODY', 'Request body is not valid JSON.');
  }
}

function verifySameOriginBrowserCaller(req, peer, expectedProtocol) {
  if (!peer || peer.signal?.aborted) {
    throw new RouteServiceAuthError(401, 'UNAUTHORIZED', 'Active authenticated session required.');
  }
  if (peer.principal?.kind !== 'owner' || typeof peer.id !== 'string' || peer.id.trim() === '') {
    throw new RouteServiceAuthError(403, 'FORBIDDEN_CALLER', 'Only the authenticated owner web panel may access routing controls.');
  }
  const host = req.headers.host;
  if (typeof host !== 'string' || host.trim() === '') {
    throw new RouteServiceAuthError(403, 'CROSS_ORIGIN_REJECTED', 'Missing Host header.');
  }
  const secFetchSite = req.headers['sec-fetch-site'];
  if (typeof secFetchSite === 'string' && secFetchSite !== 'same-origin') {
    throw new RouteServiceAuthError(403, 'CROSS_ORIGIN_REJECTED', 'Cross-site requests are forbidden.');
  }
  const origin = req.headers.origin;
  if (req.method === 'POST' && typeof origin !== 'string') {
    throw new RouteServiceAuthError(403, 'CROSS_ORIGIN_REJECTED', 'Origin header is required for state-changing requests.');
  }
  if (typeof origin === 'string') {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new RouteServiceAuthError(403, 'CROSS_ORIGIN_REJECTED', 'Invalid Origin header.');
    }
    if (parsedOrigin.host !== host || parsedOrigin.protocol !== expectedProtocol) {
      throw new RouteServiceAuthError(403, 'CROSS_ORIGIN_REJECTED', 'Origin mismatch.');
    }
  }
  if (req.headers['x-pf-route-ui'] !== 'conversation.input.dock') {
    throw new RouteServiceAuthError(403, 'FORBIDDEN_CALLER', 'Missing Web panel marker header.');
  }
  const cookieHeader = String(req.headers.cookie ?? '');
  if (!/(?:^|;\s*)dsh-auth-[A-Za-z0-9_-]+=/.test(cookieHeader)) {
    throw new RouteServiceAuthError(401, 'BROWSER_COOKIE_REQUIRED', 'Authenticated browser session cookie required.');
  }
  return {
    callerId: peer.id,
    authenticated: true,
    active: !peer.signal.aborted,
    sameOrigin: true,
    principalKind: peer.principal.kind,
  };
}

/**
 * Host plugin entrypoint for @local/dsh-pf-route-config.
 * Registers the single Host routing service on the authenticated WebServer only.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.inject(['webServer'], (webCtx) => {
    const service = createRouteConfigService({
      modelsPath: process.env.PF_ROUTE_MODELS_PATH,
    });
    const progressService = createProgressService({
      projectDir: process.env.PF_PROGRESS_PROJECT_DIR,
      cliEntry: process.env.PF_PROGRESS_CLI_ENTRY,
      schedStateDir: process.env.PF_PROGRESS_SCHED_STATE_DIR,
    });

    webCtx.webServer.register({
      kind: 'prefix',
      path: PREFIX,
      auth: 'required',
      handler: async (req, res, peer) => {
        try {
          const caller = verifySameOriginBrowserCaller(req, peer, webCtx.webServer.protocol);
          const pathname = new URL(req.url ?? PREFIX, 'http://127.0.0.1').pathname;
          const subpath = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : pathname;

          if (subpath === '/progress') {
            if (req.method !== 'GET') {
              res.setHeader('Allow', 'GET');
              sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Progress endpoint is read-only.' });
              return;
            }
            const query = new URL(req.url ?? PREFIX, 'http://127.0.0.1').searchParams;
            const scopeValues = query.getAll('reviewScope');
            if (scopeValues.length > 1) {
              sendJson(res, 400, { ok: false, code: 'INVALID_QUERY', message: 'reviewScope must be all or plan.' });
              return;
            }
            const reviewScope = scopeValues.length === 0 ? 'plan' : scopeValues[0];
            if (reviewScope !== 'all' && reviewScope !== 'plan') {
              sendJson(res, 400, { ok: false, code: 'INVALID_QUERY', message: 'reviewScope must be all or plan.' });
              return;
            }
            const limitValues = query.getAll('reviewLimit');
            if (limitValues.length > 1) {
              sendJson(res, 400, { ok: false, code: 'INVALID_QUERY', message: 'reviewLimit must be an integer between 1 and 20.' });
              return;
            }
            const limitRaw = limitValues.length === 0 ? '5' : limitValues[0];
            if (!/^[0-9]+$/.test(limitRaw)) {
              sendJson(res, 400, { ok: false, code: 'INVALID_QUERY', message: 'reviewLimit must be an integer between 1 and 20.' });
              return;
            }
            const reviewLimit = Number(limitRaw);
            if (!Number.isInteger(reviewLimit) || reviewLimit < 1 || reviewLimit > 20) {
              sendJson(res, 400, { ok: false, code: 'INVALID_QUERY', message: 'reviewLimit must be an integer between 1 and 20.' });
              return;
            }
            const result = await progressService.getProgress(caller, { reviewScope, reviewLimit });
            if (result.ok && result.status === 200 && result.progress) {
              sendJson(res, 200, { ok: true, progress: result.progress });
            } else {
              sendJson(res, result.status ?? 500, {
                ok: false,
                code: result.code || 'PROGRESS_ERROR',
                message: result.message || 'Progress request failed.',
              });
            }
            return;
          }

          if (req.method === 'GET' && subpath === '/state') {
            const state = await service.getState(caller);
            sendJson(res, 200, { ok: true, state });
            return;
          }
          if (req.method === 'POST' && subpath === '/preview') {
            const body = await readJsonBody(req);
            const result = await service.preview(caller, body);
            sendJson(res, result.ok ? 200 : (result.status ?? 400), result);
            return;
          }
          if (req.method === 'POST' && subpath === '/cancel') {
            const body = await readJsonBody(req);
            const result = await service.cancelPreview(caller, body);
            sendJson(res, result.ok ? 200 : (result.status ?? 400), result);
            return;
          }
          if (req.method === 'POST' && subpath === '/rollback-cancel') {
            const body = await readJsonBody(req);
            const result = await service.cancelRollback(caller, body);
            sendJson(res, result.ok ? 200 : (result.status ?? 400), result);
            return;
          }
          if (req.method === 'POST' && subpath === '/apply') {
            const body = await readJsonBody(req);
            const result = await service.apply(caller, body);
            sendJson(res, result.ok ? 200 : (result.status ?? 400), result);
            return;
          }
          if (req.method === 'POST' && subpath === '/rollback-preview') {
            await readJsonBody(req);
            const result = await service.previewRollback(caller);
            sendJson(res, result.ok ? 200 : (result.status ?? 400), result);
            return;
          }
          if (req.method === 'POST' && subpath === '/rollback') {
            const body = await readJsonBody(req);
            const result = await service.rollback(caller, body);
            sendJson(res, result.ok ? 200 : (result.status ?? 400), result);
            return;
          }

          sendJson(res, 404, { ok: false, code: 'NOT_FOUND', message: 'Unknown route endpoint.' });
        } catch (err) {
          if (err instanceof RouteServiceAuthError) {
            sendJson(res, err.status, { ok: false, code: err.code, message: err.message });
            return;
          }
          sendJson(res, 500, { ok: false, code: 'INTERNAL_ERROR', message: 'Unexpected Host route service error.' });
        }
      },
    });
  });
}
