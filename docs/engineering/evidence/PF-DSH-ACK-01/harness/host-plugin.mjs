// Test-only DSH Host plugin for the isolated PF C7 receiver experiment.
// Runs inside the real DSH web host process (Host-only; no browser/UI code).
// Node built-ins only. Never logs the bearer token or request authorization header.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';

export const name = 'pf-c7-host-plugin';
export const inject = ['webServer'];

const NOTIFY_PATH = '/__pf_c7__/notify';
const STATUS_PATH = '/__pf_c7__/status';
const MAX_BODY_BYTES = 64 * 1024;
const MAX_EVENT_ID_CHARS = 512;
const ALLOWED_FIELDS = new Set([
  'notificationEventId', 'projectKey', 'runId', 'taskId', 'kind', 'payload', 'deliveredAt',
]);

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function isLoopbackPeer(address) {
  if (typeof address !== 'string') return false;
  const bare = address.startsWith('::ffff:') ? address.slice(7) : address;
  if (bare === '::1') return true;
  return net.isIPv4(bare) && bare.startsWith('127.');
}

function tokenMatches(authorization, expectedToken) {
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) return false;
  const supplied = authorization.slice('Bearer '.length);
  // Hash both sides to fixed-length digests so timingSafeEqual is length-independent.
  const a = crypto.createHash('sha256').update(supplied, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expectedToken, 'utf8').digest();
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.headersSent || res.writableEnded) { res.destroy(); return; }
  const bytes = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(bytes.length),
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(bytes);
}

function readBoundedBody(req) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      req.resume();
      resolve({ tooLarge: true });
      return;
    }
    const chunks = [];
    let total = 0;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('error', onError);
      req.removeListener('aborted', onAborted);
      resolve(value);
    };
    function onData(chunk) {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.removeListener('data', onData);
        req.resume();
        finish({ tooLarge: true });
        return;
      }
      chunks.push(chunk);
    }
    function onEnd() { finish({ buffer: Buffer.concat(chunks) }); }
    function onError(err) { if (!settled) { settled = true; reject(err); } }
    function onAborted() { if (!settled) { settled = true; reject(new Error('request_aborted')); } }
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    req.on('aborted', onAborted);
  });
}

function atomicWriteJson(filePath, value) {
  const dir = path.dirname(filePath);
  const tmp = path.join(dir, '.' + path.basename(filePath) + '.tmp-' + process.pid + '-' + crypto.randomBytes(4).toString('hex'));
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, filePath);
  try {
    const dfd = fs.openSync(dir, 'r');
    try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); }
  } catch (err) {
    // Directory fsync is unsupported on some filesystems; the file itself was fsynced.
    if (!['EINVAL', 'ENOTSUP', 'EBADF', 'EISDIR'].includes(err && err.code)) throw err;
  }
}

function appendLineDurable(filePath, line) {
  const fd = fs.openSync(filePath, 'a', 0o600);
  try {
    fs.writeSync(fd, line);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function createStore(stateDir, dropAckForNotificationEventId) {
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const inboxPath = path.join(stateDir, 'inbox.json');
  const effectsPath = path.join(stateDir, 'effects.jsonl');

  let state;
  if (fs.existsSync(inboxPath)) {
    state = JSON.parse(fs.readFileSync(inboxPath, 'utf8'));
    if (!isPlainObject(state) || state.schemaVersion !== 1 || !Array.isArray(state.events)) {
      throw new Error('pf-c7: malformed inbox.json in stateDir');
    }
  } else {
    state = { schemaVersion: 1, events: [] };
  }

  // effects.jsonl is the authoritative unique-effect ledger; inbox.json is the receipt state.
  const effects = new Map();
  let effectSeq = 0;
  if (fs.existsSync(effectsPath)) {
    const text = fs.readFileSync(effectsPath, 'utf8');
    for (const rawLine of text.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      const entry = JSON.parse(line);
      if (!isPlainObject(entry) || typeof entry.notificationEventId !== 'string') {
        throw new Error('pf-c7: malformed effects.jsonl in stateDir');
      }
      if (!effects.has(entry.notificationEventId)) effects.set(entry.notificationEventId, entry);
      if (Number.isInteger(entry.seq) && entry.seq > effectSeq) effectSeq = entry.seq;
    }
  }

  const byId = new Map();
  for (const record of state.events) {
    if (!isPlainObject(record) || typeof record.notificationEventId !== 'string') {
      throw new Error('pf-c7: malformed event record in inbox.json');
    }
    byId.set(record.notificationEventId, record);
  }

  function persist() { atomicWriteJson(inboxPath, state); }

  function ensureEffect(record, now) {
    const existing = effects.get(record.notificationEventId);
    if (existing) return existing;
    effectSeq += 1;
    const entry = {
      schemaVersion: 1,
      seq: effectSeq,
      effectId: record.effectId,
      notificationEventId: record.notificationEventId,
      createdAt: now,
      kind: 'pf-c7-unique-effect',
    };
    // Append + fsync, then remember in-process. A retry after a crash repairs a missing line
    // through this same check and therefore still creates at most one effect per eventId.
    appendLineDurable(effectsPath, JSON.stringify(entry) + '\n');
    effects.set(record.notificationEventId, entry);
    return entry;
  }

  function summary() {
    let attempts = 0, dedupeAcks = 0, droppedAcks = 0;
    for (const record of state.events) {
      attempts += Number(record.attempts) || 0;
      dedupeAcks += Number(record.dedupeAcks) || 0;
      droppedAcks += Number(record.droppedAcks) || 0;
    }
    return {
      eventCount: state.events.length,
      uniqueEventIds: byId.size,
      effectCount: effects.size,
      totalAttempts: attempts,
      dedupeAckCount: dedupeAcks,
      droppedAckCount: droppedAcks,
      events: state.events.map((r) => ({
        notificationEventId: r.notificationEventId,
        attempts: r.attempts,
        firstReceivedAt: r.firstReceivedAt,
        lastReceivedAt: r.lastReceivedAt,
        dedupeAcks: r.dedupeAcks,
        droppedAcks: r.droppedAcks,
        effectId: r.effectId,
      })),
    };
  }

  function receive(message, rawBodySha256, remoteAddress, now) {
    const id = message.notificationEventId;
    const existing = byId.get(id);
    const isFirst = !existing;

    if (isFirst) {
      const record = {
        notificationEventId: id,
        firstReceivedAt: now,
        lastReceivedAt: now,
        attempts: 1,
        dedupeAcks: 0,
        droppedAcks: 0,
        effectId: 'effect-' + id,
        payloadSha256: rawBodySha256,
        remoteAddress,
        message,
      };
      state.events.push(record);
      byId.set(id, record);
      // 1) durable receipt (atomic temp + fsync + rename + dir fsync)
      persist();
      // 2) unique effect, appended + fsynced, at most once per eventId
      ensureEffect(record, now);
      const dropRequested = typeof dropAckForNotificationEventId === 'string' &&
        dropAckForNotificationEventId === id;
      if (dropRequested) {
        record.droppedAcks = 1;
        record.lastDropAt = now;
        persist();
        console.log('[pf-c7-notify] ' + JSON.stringify({
          notificationEventId: id, dedupe: false, attempts: 1, effectCount: effects.size,
          outcome: 'ack_dropped_after_persist',
        }));
        return { drop: true, record, dedupe: false };
      }
      console.log('[pf-c7-notify] ' + JSON.stringify({
        notificationEventId: id, dedupe: false, attempts: 1, effectCount: effects.size, outcome: 'acked',
      }));
      return { drop: false, record, dedupe: false, now };
    }

    // Duplicate eventId: never create another effect; repair only if a prior crash left it missing.
    ensureEffect(existing, now);
    existing.attempts = (Number(existing.attempts) || 0) + 1;
    existing.lastReceivedAt = now;
    existing.lastPayloadSha256 = rawBodySha256;
    existing.dedupeAcks = (Number(existing.dedupeAcks) || 0) + 1;
    existing.lastAcknowledgedAt = now;
    persist();
    console.log('[pf-c7-notify] ' + JSON.stringify({
      notificationEventId: id, dedupe: true, attempts: existing.attempts, effectCount: effects.size, outcome: 'dedupe_acked',
    }));
    return { drop: false, record: existing, dedupe: true, now };
  }

  return { receive, summary, inboxPath, effectsPath };
}

export function apply(ctx, config = {}) {
  if (typeof config.token !== 'string' || config.token.length < 24) {
    throw new Error('pf-c7-host-plugin: config.token must be a random test token (>=24 chars)');
  }
  if (typeof config.stateDir !== 'string' || !path.isAbsolute(config.stateDir)) {
    throw new Error('pf-c7-host-plugin: config.stateDir must be an absolute path');
  }
  const dropAckForNotificationEventId = typeof config.dropAckForNotificationEventId === 'string'
    ? config.dropAckForNotificationEventId : null;
  const token = config.token;
  const store = createStore(config.stateDir, dropAckForNotificationEventId);
  const loadedAt = new Date().toISOString();
  const webServer = ctx.webServer;

  const handler = async (req, res) => {
    // The socket address, not a forwarded header, identifies the peer.
    if (!isLoopbackPeer(req.socket.remoteAddress)) {
      sendJson(res, 403, { ok: false, error: 'loopback_only' });
      return;
    }
    if (!tokenMatches(req.headers.authorization, token)) {
      sendJson(res, 401, { ok: false, error: 'unauthorized' }, { 'www-authenticate': 'Bearer' });
      return;
    }
    let pathname = '';
    try { pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname; } catch { /* fallthrough */ }

    if (pathname === STATUS_PATH) {
      if (req.method !== 'GET') { sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      sendJson(res, 200, {
        ok: true,
        plugin: name,
        pid: process.pid,
        loadedAt,
        now: new Date().toISOString(),
        stateDir: config.stateDir,
        dshHome: process.env.DSH_HOME ?? null,
        home: process.env.HOME ?? null,
        agentsHome: process.env.DSH_AGENTS_HOME ?? null,
        dropAckForNotificationEventId,
        ...store.summary(),
      });
      return;
    }

    if (pathname === NOTIFY_PATH) {
      if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      let body;
      try { body = await readBoundedBody(req); } catch {
        if (!res.headersSent) sendJson(res, 400, { ok: false, error: 'request_read_failed' });
        return;
      }
      if (body.tooLarge) { sendJson(res, 413, { ok: false, error: 'payload_too_large', maxBytes: MAX_BODY_BYTES }); return; }
      const raw = body.buffer;
      let message;
      try { message = JSON.parse(raw.toString('utf8')); } catch {
        sendJson(res, 400, { ok: false, error: 'invalid_json' }); return;
      }
      if (!isPlainObject(message)) { sendJson(res, 400, { ok: false, error: 'body_must_be_object' }); return; }
      for (const key of Object.keys(message)) {
        if (!ALLOWED_FIELDS.has(key)) { sendJson(res, 400, { ok: false, error: 'unexpected_field', field: key.slice(0, 64) }); return; }
      }
      if (typeof message.notificationEventId !== 'string' || message.notificationEventId.length === 0) {
        sendJson(res, 400, { ok: false, error: 'invalid_notificationEventId' }); return;
      }
      if (message.notificationEventId.length > MAX_EVENT_ID_CHARS) {
        sendJson(res, 400, { ok: false, error: 'notificationEventId_too_long' }); return;
      }
      if (!isPlainObject(message.payload)) { sendJson(res, 400, { ok: false, error: 'payload_must_be_object' }); return; }
      for (const key of ['projectKey', 'runId', 'kind', 'deliveredAt']) {
        if (key in message && typeof message[key] !== 'string') {
          sendJson(res, 400, { ok: false, error: 'invalid_field_type', field: key }); return;
        }
      }
      // PF's formal DSH message carries taskId: null for unallocated task identity; accept string|null.
      if ('taskId' in message && message.taskId !== null && typeof message.taskId !== 'string') {
        sendJson(res, 400, { ok: false, error: 'invalid_field_type', field: 'taskId' }); return;
      }
      const now = new Date().toISOString();
      let result;
      try {
        // No await inside receive(): synchronous fsync'd persistence is the critical section.
        result = store.receive(message, sha256Hex(raw), req.socket.remoteAddress ?? null, now);
      } catch (err) {
        console.error('[pf-c7-notify] state persistence failure: ' + (err && err.message ? err.message : err));
        sendJson(res, 500, { ok: false, error: 'state_persistence_failed' });
        return;
      }
      if (result.drop) {
        // Fault injection (test only): durable receipt + effect already exist; send no HTTP response.
        req.socket.destroy();
        return;
      }
      const record = result.record;
      sendJson(res, 200, {
        ok: true,
        plugin: name,
        hostPid: process.pid,
        notificationEventId: record.notificationEventId,
        receivedAt: record.firstReceivedAt,
        firstReceivedAt: record.firstReceivedAt,
        acknowledgedAt: now,
        dedupe: result.dedupe,
        attempts: record.attempts,
        effectId: record.effectId,
        effectCount: store.summary().effectCount,
      });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'not_found' });
  };

  ctx.effect(() => webServer.register({ kind: 'exact', path: NOTIFY_PATH, auth: 'anonymous', handler }), 'pf-c7: notify');
  ctx.effect(() => webServer.register({ kind: 'exact', path: STATUS_PATH, auth: 'anonymous', handler }), 'pf-c7: status');

  console.log('[pf-c7-ready] ' + JSON.stringify({
    plugin: name,
    pid: process.pid,
    ppid: process.ppid,
    loadedAt,
    stateDir: config.stateDir,
    home: process.env.HOME ?? null,
    dshHome: process.env.DSH_HOME ?? null,
    agentsHome: process.env.DSH_AGENTS_HOME ?? null,
    webServer: {
      host: webServer.host ?? null,
      port: webServer.port ?? null,
      origin: typeof webServer.getOrigin === 'function' ? webServer.getOrigin() : null,
    },
    routes: [NOTIFY_PATH, STATUS_PATH],
    dropAckForNotificationEventId,
    state: store.summary(),
  }));
}
