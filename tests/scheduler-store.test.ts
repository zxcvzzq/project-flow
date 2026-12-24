import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  FULL_CHECK_LOCK_STALE_MS,
  SCHED_STORE_SCHEMA_VERSION,
  SchedulerStoreError,
  acquireFullCheckSlot,
  initSchedulerStore,
  inspectFullCheckSlot,
  openSchedulerStore,
  releaseFullCheckSlot,
  type FullCheckLockRecord,
  type SchedulerStoreErrorCode,
} from '../src/core/scheduler-store.ts';

const BASE_NOW = '2026-12-24T00:00:00.000Z';
const BASE_MS = Date.parse(BASE_NOW);

function tempDir(t: { after(fn: () => void): void }): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-sched-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function initStore(dir: string, opts: { initial?: boolean; stateDir?: string } = {}) {
  const initial = opts.initial !== false;
  return initSchedulerStore({
    stateDir: opts.stateDir ?? join(dir, 'state'),
    repoDir: join(dir, 'repo'),
    projectKey: 'test-project-key',
    config: { project: 'test-project', maxParallelBuilders: 2 },
    now: BASE_NOW,
    ...(initial ? { initialEvent: { eventId: 'evt-init', payload: { repoDir: join(dir, 'repo') } } } : {}),
  });
}

function expectStoreError(fn: () => unknown, code: SchedulerStoreErrorCode): SchedulerStoreError {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof SchedulerStoreError, `expected SchedulerStoreError, got ${String(error)}`);
    assert.equal(error.name, 'SchedulerStoreError');
    assert.equal(error.code, code, error.message);
    return error;
  }
  assert.fail(`expected SchedulerStoreError(${code}) but nothing was thrown`);
}

function append(store: ReturnType<typeof initStore>, eventId: string, expectedStateVersion: number, payload: Record<string, unknown> = { eventId }, at = BASE_NOW) {
  return store.appendEvent({ eventId, type: 'task_claimed', at, payload, expectedStateVersion });
}

function lockRecord(overrides: Partial<FullCheckLockRecord> = {}): FullCheckLockRecord {
  return {
    schemaVersion: 1,
    pid: 9100,
    uid: 501,
    ownerId: 'old-owner',
    taskId: 'T-OLD',
    token: 'old-token',
    acquiredAt: '2020-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function writeFullCheckLock(stateDir: string, record: FullCheckLockRecord): string {
  const dir = join(stateDir, 'locks');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'full-check.lock');
  writeFileSync(path, JSON.stringify(record) + '\n', { mode: 0o600 });
  return path;
}

interface ChildRun { code: number | null; stdout: string; stderr: string; }

function runChild(script: string, env: Record<string, string>): Promise<ChildRun> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [script], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolvePromise({ code, stdout, stderr }));
  });
}

function writeBarrierChild(dir: string, name: string, body: string): { script: string; ready: string } {
  const script = join(dir, `${name}.mjs`);
  const ready = join(dir, `${name}.ready`);
  const storePath = fileURLToPath(new URL('../src/core/scheduler-store.ts', import.meta.url));
  const storeUrl = pathToFileURL(resolve(storePath)).href;
  const content = [
    "import { existsSync, writeFileSync } from 'node:fs';",
    `import { openSchedulerStore, acquireFullCheckSlot, releaseFullCheckSlot } from ${JSON.stringify(storeUrl)};`,
    'const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);',
    'const ready = process.env.CHILD_READY;',
    'const go = process.env.CHILD_GO;',
    "writeFileSync(ready, '1');",
    'const deadline = Date.now() + 20000;',
    "while (!existsSync(go)) { if (Date.now() > deadline) { console.error('barrier timeout'); process.exit(3); } wait(5); }",
    body,
  ].join('\n');
  writeFileSync(script, content, 'utf8');
  return { script, ready };
}

async function waitForFiles(paths: string[], timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (paths.every((p) => existsSync(p))) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('children did not become ready before timeout');
}

// ---------------------------------------------------------------------------
// C1: append-only event journal, CAS, idempotency, corruption tolerance
// ---------------------------------------------------------------------------

test('C1 exports schema version, stale threshold and all 11 stable error codes', () => {
  assert.equal(SCHED_STORE_SCHEMA_VERSION, 1);
  assert.equal(FULL_CHECK_LOCK_STALE_MS, 300_000);
  const codes: SchedulerStoreErrorCode[] = [
    'STATE_DIR_ALREADY_EXISTS', 'STATE_DIR_NOT_INITIALIZED', 'CAS_CONFLICT', 'EVENT_CONFLICT',
    'CORRUPT_JOURNAL', 'LOCK_BUSY', 'LEASE_NOT_FOUND', 'LEASE_CONFLICT',
    'FULL_CHECK_CONTENDED', 'FULL_CHECK_LOCK_CORRUPT', 'INVALID_STORE_INPUT',
  ];
  for (const code of codes) {
    const error = new SchedulerStoreError(code, 'message');
    assert.ok(error instanceof Error);
    assert.equal(error.code, code);
    assert.equal(error.name, 'SchedulerStoreError');
  }
});

test('C1 initSchedulerStore writes meta.json and the optional initial event', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  const stateDir = join(dir, 'state');
  assert.ok(existsSync(join(stateDir, 'meta.json')));
  assert.ok(existsSync(join(stateDir, 'sched-events.jsonl')));
  const meta = store.readMeta();
  assert.equal(meta.schemaVersion, 1);
  assert.equal(meta.repoDir, join(dir, 'repo'));
  assert.equal(meta.projectKey, 'test-project-key');
  assert.deepEqual(meta.config, { project: 'test-project', maxParallelBuilders: 2 });
  assert.equal(meta.createdAt, BASE_NOW);
  const events = store.readEvents();
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], {
    schemaVersion: 1,
    eventId: 'evt-init',
    seq: 1,
    stateVersion: 1,
    at: BASE_NOW,
    type: 'scheduler_initialized',
    payload: { repoDir: join(dir, 'repo') },
  });
});

test('C1 initSchedulerStore without initialEvent creates an empty openable journal', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  assert.deepEqual(store.readEvents(), []);
  const reopened = openSchedulerStore(join(dir, 'state'));
  assert.deepEqual(reopened.readEvents(), []);
  assert.equal(reopened.readMeta().projectKey, 'test-project-key');
});

test('C1 initSchedulerStore twice rejects with STATE_DIR_ALREADY_EXISTS and preserves files', (t) => {
  const dir = tempDir(t);
  initStore(dir);
  const stateDir = join(dir, 'state');
  const metaBefore = readFileSync(join(stateDir, 'meta.json'), 'utf8');
  const eventsBefore = readFileSync(join(stateDir, 'sched-events.jsonl'), 'utf8');
  expectStoreError(() => initStore(dir), 'STATE_DIR_ALREADY_EXISTS');
  assert.equal(readFileSync(join(stateDir, 'meta.json'), 'utf8'), metaBefore);
  assert.equal(readFileSync(join(stateDir, 'sched-events.jsonl'), 'utf8'), eventsBefore);
});

test('C1 initSchedulerStore rejects a directory that already has only sched-events.jsonl', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(stateDir, 'sched-events.jsonl'), '');
  expectStoreError(() => initStore(dir), 'STATE_DIR_ALREADY_EXISTS');
  assert.equal(existsSync(join(stateDir, 'meta.json')), false);
});

test('C1 openSchedulerStore on a non-initialized directory throws STATE_DIR_NOT_INITIALIZED', (t) => {
  const dir = tempDir(t);
  expectStoreError(() => openSchedulerStore(join(dir, 'missing')), 'STATE_DIR_NOT_INITIALIZED');
  mkdirSync(join(dir, 'empty'));
  expectStoreError(() => openSchedulerStore(join(dir, 'empty')), 'STATE_DIR_NOT_INITIALIZED');
});

test('C1 appendEvent appends sequential events with seq === stateVersion and single-line JSON', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  const first = append(store, 'evt-1', 1, { b: 2, a: 1 });
  assert.equal(first.action, 'appended');
  assert.equal(first.stateVersion, 2);
  assert.equal(first.event.seq, 2);
  assert.equal(first.event.stateVersion, 2);
  assert.equal(first.event.type, 'task_claimed');
  assert.deepEqual(first.event.payload, { b: 2, a: 1 });
  const second = append(store, 'evt-2', 2);
  assert.equal(second.event.seq, 3);
  const events = store.readEvents();
  assert.deepEqual(events.map((e) => [e.eventId, e.seq, e.stateVersion]), [
    ['evt-init', 1, 1],
    ['evt-1', 2, 2],
    ['evt-2', 3, 3],
  ]);
  const raw = readFileSync(join(dir, 'state', 'sched-events.jsonl'), 'utf8');
  assert.ok(raw.endsWith('\n'));
  const lines = raw.slice(0, -1).split('\n');
  assert.equal(lines.length, 3);
  for (const line of lines) assert.ok(!line.includes('\n'));
  assert.equal(JSON.parse(lines[2]!).eventId, 'evt-2');
});

test('C1 appendEvent with the same eventId and canonical payload is idempotent and does not rewrite', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  const added = append(store, 'evt-idem', 1, { z: 1, nested: { b: 2, a: 1 } });
  const eventsPath = join(dir, 'state', 'sched-events.jsonl');
  const before = readFileSync(eventsPath, 'utf8');
  const retry = store.appendEvent({
    eventId: 'evt-idem',
    type: 'task_claimed',
    at: '2027-01-01T00:00:00.000Z',
    payload: { nested: { a: 1, b: 2 }, z: 1 },
    expectedStateVersion: 0,
  });
  assert.equal(retry.action, 'idempotent');
  assert.deepEqual(retry.event, added.event);
  assert.equal(retry.stateVersion, 2);
  assert.equal(readFileSync(eventsPath, 'utf8'), before);
  assert.equal(store.readEvents().length, 2);
});

test('C1 appendEvent with the same eventId and a different payload throws EVENT_CONFLICT', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  append(store, 'evt-conflict', 1, { value: 1 });
  const before = readFileSync(join(dir, 'state', 'sched-events.jsonl'), 'utf8');
  expectStoreError(
    () => append(store, 'evt-conflict', 2, { value: 2 }),
    'EVENT_CONFLICT',
  );
  assert.equal(readFileSync(join(dir, 'state', 'sched-events.jsonl'), 'utf8'), before);
});

test('C1 appendEvent with a stale expectedStateVersion throws CAS_CONFLICT without writing', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  append(store, 'evt-a', 1);
  const before = readFileSync(join(dir, 'state', 'sched-events.jsonl'), 'utf8');
  expectStoreError(() => append(store, 'evt-b', 1), 'CAS_CONFLICT');
  assert.equal(readFileSync(join(dir, 'state', 'sched-events.jsonl'), 'utf8'), before);
  expectStoreError(() => append(store, 'evt-b', 99), 'CAS_CONFLICT');
  assert.equal(store.readEvents().length, 2);
});

test('C1 readEvents reports a truncated tail line with its exact 1-based lineNumber', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  append(store, 'evt-1', 1);
  const eventsPath = join(dir, 'state', 'sched-events.jsonl');
  const raw = readFileSync(eventsPath, 'utf8');
  writeFileSync(eventsPath, raw.slice(0, raw.length - 7), 'utf8');
  const error = expectStoreError(() => store.readEvents(), 'CORRUPT_JOURNAL');
  assert.equal(error.lineNumber, 2);
  assert.ok(error.message.includes('2'));
  assert.equal(error.path, eventsPath);
});

test('C1 readEvents reports a corrupt interior JSON line with its exact lineNumber', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  append(store, 'evt-1', 1);
  append(store, 'evt-2', 2);
  const eventsPath = join(dir, 'state', 'sched-events.jsonl');
  const lines = readFileSync(eventsPath, 'utf8').trimEnd().split('\n');
  lines[1] = '{"schemaVersion":1,';
  writeFileSync(eventsPath, lines.join('\n') + '\n', 'utf8');
  const error = expectStoreError(() => store.readEvents(), 'CORRUPT_JOURNAL');
  assert.equal(error.lineNumber, 2);
});

test('C1 readEvents reports a seq discontinuity with the offending lineNumber', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  append(store, 'evt-1', 1);
  append(store, 'evt-2', 2);
  const eventsPath = join(dir, 'state', 'sched-events.jsonl');
  const lines = readFileSync(eventsPath, 'utf8').trimEnd().split('\n');
  const second = JSON.parse(lines[1]!) as Record<string, unknown>;
  second.seq = 5;
  second.stateVersion = 5;
  lines[1] = JSON.stringify(second);
  writeFileSync(eventsPath, lines.join('\n') + '\n', 'utf8');
  const error = expectStoreError(() => store.readEvents(), 'CORRUPT_JOURNAL');
  assert.equal(error.lineNumber, 2);
});

test('C1 appendEvent refuses to write into a corrupt journal and leaves bytes unchanged', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  append(store, 'evt-1', 1);
  const eventsPath = join(dir, 'state', 'sched-events.jsonl');
  writeFileSync(eventsPath, readFileSync(eventsPath, 'utf8') + '{"broken":', 'utf8');
  const before = readFileSync(eventsPath, 'utf8');
  const error = expectStoreError(() => append(store, 'evt-next', 2), 'CORRUPT_JOURNAL');
  assert.equal(error.lineNumber, 3);
  assert.equal(readFileSync(eventsPath, 'utf8'), before);
});

test('C1 writeStateSnapshot writes an atomic JSON cache that can be overwritten', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  const snapshot = { schemaVersion: 1, stateVersion: 2, tasks: ['T-1'], nested: { ok: true } };
  const path = store.writeStateSnapshot(snapshot);
  assert.equal(path, join(dir, 'state', 'state.json'));
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), snapshot);
  const next = { schemaVersion: 1, stateVersion: 3, tasks: [] };
  assert.equal(store.writeStateSnapshot(next), path);
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), next);
  const leftovers = readdirSync(join(dir, 'state')).filter((n) => n.includes('.tmp-'));
  assert.deepEqual(leftovers, []);
});

test('C1 writeEscalationFile writes atomically and rejects path traversal ids', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  const packet = { schemaVersion: 1, escalationId: 'ESC-1', summary: 'needs lead' };
  const path = store.writeEscalationFile('ESC-1', packet);
  assert.equal(path, join(dir, 'state', 'escalations', 'ESC-1.json'));
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), packet);
  const leftovers = readdirSync(join(dir, 'state', 'escalations')).filter((n) => n.includes('.tmp-'));
  assert.deepEqual(leftovers, []);
  expectStoreError(() => store.writeEscalationFile('../escape', { x: 1 }), 'INVALID_STORE_INPUT');
  assert.equal(existsSync(join(dir, 'state', 'escape.json')), false);
});

test('C1 appendEvent rejects invalid store inputs with INVALID_STORE_INPUT', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  expectStoreError(
    () => store.appendEvent({ eventId: '', type: 'x', at: BASE_NOW, payload: {}, expectedStateVersion: 1 }),
    'INVALID_STORE_INPUT',
  );
  expectStoreError(
    () => store.appendEvent({ eventId: 'e', type: 'x', at: 'not-a-date', payload: {}, expectedStateVersion: 1 }),
    'INVALID_STORE_INPUT',
  );
  expectStoreError(
    () => store.appendEvent({ eventId: 'e', type: 'x', at: BASE_NOW, payload: [] as unknown as Record<string, unknown>, expectedStateVersion: 1 }),
    'INVALID_STORE_INPUT',
  );
  expectStoreError(
    () => store.appendEvent({ eventId: 'e', type: 'x', at: BASE_NOW, payload: {}, expectedStateVersion: -1 }),
    'INVALID_STORE_INPUT',
  );
  expectStoreError(
    () => store.appendEvent({ eventId: 'e', type: 'x', at: BASE_NOW, payload: { n: 1 }, expectedStateVersion: 1.5 }),
    'INVALID_STORE_INPUT',
  );
  assert.equal(store.readEvents().length, 1);
});

test('C1 a fresh journal lock held by a live process maps to LOCK_BUSY', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir);
  const lockDir = join(dir, 'state', 'locks');
  mkdirSync(lockDir, { recursive: true });
  writeFileSync(
    join(lockDir, 'journal.lock'),
    JSON.stringify({ pid: process.pid, host: hostname(), startedAt: new Date().toISOString(), command: 'other', token: 'held-token' }),
  );
  expectStoreError(() => append(store, 'evt-blocked', 1), 'LOCK_BUSY');
  assert.equal(store.readEvents().length, 1);
});

// ---------------------------------------------------------------------------
// C2: claim / lease lifecycle and stale recovery inspection
// ---------------------------------------------------------------------------

function claimRecord(store: ReturnType<typeof initStore>, taskId: string, overrides: Record<string, unknown> = {}) {
  return store.claimTaskLease({
    claimId: `claim-${taskId}`,
    dispatchId: `dispatch-${taskId}`,
    taskId,
    ownerId: 'builder-a',
    ownerPid: 4242,
    workdir: '/tmp/worktree',
    now: BASE_NOW,
    leaseTtlMs: 60_000,
    ...overrides,
  });
}

test('C2 claimTaskLease writes a 0o600 claim file and listClaimLeases returns it', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  const claim = claimRecord(store, 'T-1');
  const path = join(dir, 'state', 'claims', 'T-1.claim.json');
  assert.ok(existsSync(path));
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.equal(claim.schemaVersion, 1);
  assert.equal(claim.taskId, 'T-1');
  assert.equal(claim.ownerPid, 4242);
  assert.equal(claim.acquiredAt, BASE_NOW);
  assert.equal(claim.renewedAt, BASE_NOW);
  assert.equal(claim.leaseExpiresAt, '2026-12-24T00:01:00.000Z');
  assert.ok(claim.token.length >= 16);
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), claim);
  assert.deepEqual(store.listClaimLeases(), [claim]);
});

test('C2 claimTaskLease on an already leased task throws LEASE_CONFLICT and keeps the first lease', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  claimRecord(store, 'T-1');
  const path = join(dir, 'state', 'claims', 'T-1.claim.json');
  const before = readFileSync(path, 'utf8');
  expectStoreError(() => claimRecord(store, 'T-1', { ownerId: 'builder-b' }), 'LEASE_CONFLICT');
  assert.equal(readFileSync(path, 'utf8'), before);
  assert.equal(store.listClaimLeases().length, 1);
});

test('C2 renewTaskLease rejects a wrong token and extends the expiry for the right token', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  const claim = claimRecord(store, 'T-1');
  const path = join(dir, 'state', 'claims', 'T-1.claim.json');
  const before = readFileSync(path, 'utf8');
  expectStoreError(
    () => store.renewTaskLease({ taskId: 'T-1', token: 'wrong-token', now: '2026-12-24T00:00:30.000Z', leaseTtlMs: 90_000 }),
    'LEASE_NOT_FOUND',
  );
  assert.equal(readFileSync(path, 'utf8'), before);
  const renewed = store.renewTaskLease({ taskId: 'T-1', token: claim.token, now: '2026-12-24T00:00:30.000Z', leaseTtlMs: 90_000 });
  assert.equal(renewed.token, claim.token);
  assert.equal(renewed.claimId, claim.claimId);
  assert.equal(renewed.acquiredAt, BASE_NOW);
  assert.equal(renewed.renewedAt, '2026-12-24T00:00:30.000Z');
  assert.equal(renewed.leaseExpiresAt, '2026-12-24T00:02:00.000Z');
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.deepEqual(store.listClaimLeases(), [renewed]);
});

test('C2 releaseTaskLease only deletes with the matching token', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  const claim = claimRecord(store, 'T-1');
  const path = join(dir, 'state', 'claims', 'T-1.claim.json');
  const before = readFileSync(path, 'utf8');
  assert.equal(store.releaseTaskLease({ taskId: 'T-1', token: 'wrong-token' }), false);
  assert.equal(readFileSync(path, 'utf8'), before);
  assert.equal(store.releaseTaskLease({ taskId: 'T-1', token: claim.token }), true);
  assert.equal(existsSync(path), false);
  assert.equal(store.releaseTaskLease({ taskId: 'T-1', token: claim.token }), false);
  assert.deepEqual(store.listClaimLeases(), []);
});

test('C2 inspectStaleClaims classifies dead, expired and both while never touching leases', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  claimRecord(store, 'T-LIVE', { ownerPid: 1001 });
  claimRecord(store, 'T-DEAD', { ownerPid: 1002 });
  claimRecord(store, 'T-EXPIRED', { ownerPid: 1003, leaseTtlMs: 1000 });
  claimRecord(store, 'T-BOTH', { ownerPid: 1004, leaseTtlMs: 1000 });
  const inspectNow = new Date(BASE_MS + 5000).toISOString();
  const stale = store.inspectStaleClaims({
    now: inspectNow,
    isPidAlive: (pid) => pid === 1001 || pid === 1003,
  });
  assert.deepEqual(stale.map((item) => item.claim.taskId), ['T-BOTH', 'T-DEAD', 'T-EXPIRED']);
  const reasons = Object.fromEntries(stale.map((item) => [item.claim.taskId, item.reason]));
  assert.equal(reasons['T-BOTH'], 'pid_dead_and_expired');
  assert.equal(reasons['T-DEAD'], 'pid_dead');
  assert.equal(reasons['T-EXPIRED'], 'lease_expired');
  for (const item of stale) {
    assert.deepEqual(item.steps, ['claim_revoked', 'process_reaped', 'worktree_frozen']);
    assert.equal(item.quarantineLateOutput, true);
  }
  assert.equal(store.listClaimLeases().length, 4);
  for (const id of ['T-LIVE', 'T-DEAD', 'T-EXPIRED', 'T-BOTH']) {
    assert.ok(existsSync(join(dir, 'state', 'claims', `${id}.claim.json`)));
  }
  const liveNow = new Date(BASE_MS + 1000).toISOString();
  const noneStale = store.inspectStaleClaims({ now: liveNow, isPidAlive: () => true });
  assert.deepEqual(noneStale.map((item) => item.claim.taskId), ['T-BOTH', 'T-EXPIRED']);
});

test('C2 claim, renew and release validate inputs and missing leases', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  expectStoreError(() => claimRecord(store, '../escape'), 'INVALID_STORE_INPUT');
  expectStoreError(() => claimRecord(store, 'T-1', { leaseTtlMs: -1 }), 'INVALID_STORE_INPUT');
  expectStoreError(() => claimRecord(store, 'T-1', { ownerPid: 0 }), 'INVALID_STORE_INPUT');
  expectStoreError(
    () => store.renewTaskLease({ taskId: 'T-MISSING', token: 't', now: BASE_NOW, leaseTtlMs: 1000 }),
    'LEASE_NOT_FOUND',
  );
  assert.equal(store.releaseTaskLease({ taskId: 'T-MISSING', token: 't' }), false);
  assert.deepEqual(store.listClaimLeases(), []);
});

test('C2 listClaimLeases sorts by taskId and ignores foreign files', (t) => {
  const dir = tempDir(t);
  const store = initStore(dir, { initial: false });
  assert.deepEqual(store.listClaimLeases(), []);
  claimRecord(store, 'T-B');
  claimRecord(store, 'T-A');
  writeFileSync(join(dir, 'state', 'claims', 'notes.txt'), 'ignore me');
  assert.deepEqual(store.listClaimLeases().map((c) => c.taskId), ['T-A', 'T-B']);
});

// ---------------------------------------------------------------------------
// C3: OP-008 full-check exclusive slot
// ---------------------------------------------------------------------------

test('C3 acquireFullCheckSlot creates a 0o600 lock, inspect reports it and release removes it', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const empty = inspectFullCheckSlot(stateDir, { nowMs: BASE_MS });
  assert.equal(empty.locked, false);
  assert.equal(empty.record, null);
  assert.equal(empty.corrupt, false);
  assert.equal(empty.pidAlive, null);
  assert.equal(empty.ageMs, null);
  const handle = acquireFullCheckSlot({
    stateDir,
    ownerId: 'owner-1',
    taskId: 'T-1',
    nowMs: BASE_MS,
    pid: 9001,
    uid: 501,
    isPidAlive: () => true,
    probeActiveTestProcs: () => [],
  });
  const lockPath = join(stateDir, 'locks', 'full-check.lock');
  assert.equal(handle.lockPath, lockPath);
  assert.equal(handle.reclaimedStale, null);
  assert.equal(statSync(lockPath).mode & 0o777, 0o600);
  assert.equal(handle.record.schemaVersion, 1);
  assert.equal(handle.record.pid, 9001);
  assert.equal(handle.record.uid, 501);
  assert.equal(handle.record.ownerId, 'owner-1');
  assert.equal(handle.record.taskId, 'T-1');
  assert.equal(handle.record.acquiredAt, BASE_NOW);
  assert.ok(handle.record.token.length >= 16);
  assert.deepEqual(JSON.parse(readFileSync(lockPath, 'utf8')), handle.record);
  const inspected = inspectFullCheckSlot(stateDir, { nowMs: BASE_MS + 1500, isPidAlive: () => true });
  assert.equal(inspected.locked, true);
  assert.equal(inspected.corrupt, false);
  assert.equal(inspected.pidAlive, true);
  assert.equal(inspected.ageMs, 1500);
  assert.deepEqual(inspected.record, handle.record);
  assert.deepEqual(releaseFullCheckSlot(handle), { released: true });
  assert.equal(existsSync(lockPath), false);
  const again = releaseFullCheckSlot(handle);
  assert.equal(again.released, false);
  assert.ok(typeof again.reason === 'string' && again.reason.length > 0);
});

test('C3 a live same-UID lock is contended even when old', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const existing = lockRecord({ uid: 501, pid: 9100 });
  const path = writeFullCheckLock(stateDir, existing);
  const before = readFileSync(path, 'utf8');
  expectStoreError(
    () => acquireFullCheckSlot({
      stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
      isPidAlive: (pid) => pid === 9100, probeActiveTestProcs: () => [],
    }),
    'FULL_CHECK_CONTENDED',
  );
  assert.equal(readFileSync(path, 'utf8'), before);
});

test('C3 a dead lock from a different UID is contended and never reclaimed', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const existing = lockRecord({ uid: 999, pid: 9100 });
  const path = writeFullCheckLock(stateDir, existing);
  expectStoreError(
    () => acquireFullCheckSlot({
      stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
      isPidAlive: () => false, probeActiveTestProcs: () => [],
    }),
    'FULL_CHECK_CONTENDED',
  );
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), existing);
});

test('C3 a dead same-UID lock younger than 300s is contended and untouched', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const existing = lockRecord({ uid: 501, acquiredAt: new Date(BASE_MS - 299_999).toISOString() });
  const path = writeFullCheckLock(stateDir, existing);
  expectStoreError(
    () => acquireFullCheckSlot({
      stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
      isPidAlive: () => false, probeActiveTestProcs: () => [],
    }),
    'FULL_CHECK_CONTENDED',
  );
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), existing);
});

test('C3 a dead same-UID lock aged >= 300s is reclaimed once and recorded in reclaimedStale', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const existing = lockRecord({ uid: 501, acquiredAt: new Date(BASE_MS - FULL_CHECK_LOCK_STALE_MS).toISOString() });
  const path = writeFullCheckLock(stateDir, existing);
  const handle = acquireFullCheckSlot({
    stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
    isPidAlive: () => false, probeActiveTestProcs: () => [],
  });
  assert.deepEqual(handle.reclaimedStale, existing);
  assert.notEqual(handle.record.token, existing.token);
  assert.equal(handle.record.ownerId, 'owner-2');
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), handle.record);
  assert.deepEqual(releaseFullCheckSlot(handle), { released: true });
});

test('C3 a corrupt lock throws FULL_CHECK_LOCK_CORRUPT and is never deleted', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  mkdirSync(join(stateDir, 'locks'), { recursive: true });
  const path = join(stateDir, 'locks', 'full-check.lock');
  writeFileSync(path, '{"schemaVersion":1,', 'utf8');
  expectStoreError(
    () => acquireFullCheckSlot({
      stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
      isPidAlive: () => false, probeActiveTestProcs: () => [],
    }),
    'FULL_CHECK_LOCK_CORRUPT',
  );
  assert.equal(readFileSync(path, 'utf8'), '{"schemaVersion":1,');
  writeFileSync(path, JSON.stringify({ schemaVersion: 2, pid: 1 }), 'utf8');
  expectStoreError(
    () => acquireFullCheckSlot({
      stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
      isPidAlive: () => false, probeActiveTestProcs: () => [],
    }),
    'FULL_CHECK_LOCK_CORRUPT',
  );
  assert.equal(existsSync(path), true);
});

test('C3 active external test processes are rejected before a lock file is created', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  let probed = 0;
  expectStoreError(
    () => acquireFullCheckSlot({
      stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
      isPidAlive: () => true,
      probeActiveTestProcs: () => { probed += 1; return ['4242 node --test tests/other.test.ts']; },
    }),
    'FULL_CHECK_CONTENDED',
  );
  assert.equal(probed, 1);
  assert.equal(existsSync(join(stateDir, 'locks', 'full-check.lock')), false);
  const handle = acquireFullCheckSlot({
    stateDir, ownerId: 'owner-2', taskId: 'T-2', nowMs: BASE_MS, pid: 9002, uid: 501,
    isPidAlive: () => true, probeActiveTestProcs: () => [],
  });
  assert.deepEqual(releaseFullCheckSlot(handle), { released: true });
});

test('C3 releaseFullCheckSlot refuses a wrong token and preserves the lock', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const handle = acquireFullCheckSlot({
    stateDir, ownerId: 'owner-1', taskId: 'T-1', nowMs: BASE_MS, pid: 9001, uid: 501,
    isPidAlive: () => true, probeActiveTestProcs: () => [],
  });
  const tampered = { ...handle, record: { ...handle.record, token: 'someone-elses-token' } };
  const refused = releaseFullCheckSlot(tampered);
  assert.equal(refused.released, false);
  assert.equal(refused.reason, 'token_mismatch');
  assert.deepEqual(JSON.parse(readFileSync(handle.lockPath, 'utf8')), handle.record);
  assert.deepEqual(releaseFullCheckSlot(handle), { released: true });
});

test('C3 inspectFullCheckSlot reports missing, valid and corrupt locks', (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const missing = inspectFullCheckSlot(stateDir, { nowMs: BASE_MS });
  assert.equal(missing.locked, false);
  assert.equal(missing.record, null);
  assert.equal(missing.corrupt, false);
  const record = lockRecord({ uid: 501, acquiredAt: new Date(BASE_MS - 12_345).toISOString() });
  const path = writeFullCheckLock(stateDir, record);
  const valid = inspectFullCheckSlot(stateDir, { nowMs: BASE_MS, isPidAlive: (pid) => pid === 9100 });
  assert.equal(valid.locked, true);
  assert.equal(valid.corrupt, false);
  assert.equal(valid.pidAlive, true);
  assert.equal(valid.ageMs, 12_345);
  assert.deepEqual(valid.record, record);
  writeFileSync(path, 'not-json', 'utf8');
  const corrupt = inspectFullCheckSlot(stateDir, { nowMs: BASE_MS, isPidAlive: () => true });
  assert.equal(corrupt.locked, true);
  assert.equal(corrupt.corrupt, true);
  assert.equal(corrupt.record, null);
  assert.equal(corrupt.pidAlive, null);
  assert.equal(corrupt.ageMs, null);
});

test('C3 two real child processes race for the full-check slot: exactly one acquires it', async (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const goPath = join(dir, 'go');
  const count = 2;
  const children = Array.from({ length: count }, (_, i) => writeBarrierChild(dir, `slot-${i}`, [
    'try {',
    `  const handle = acquireFullCheckSlot({ stateDir: ${JSON.stringify(stateDir)}, ownerId: 'child-' + process.env.CHILD_INDEX, taskId: 'T-RACE', nowMs: ${BASE_MS}, probeActiveTestProcs: () => [] });`,
    '  console.log(JSON.stringify({ won: true }));',
    '  wait(600);',
    '  console.log(JSON.stringify({ released: releaseFullCheckSlot(handle) }));',
    '} catch (error) {',
    '  console.log(JSON.stringify({ won: false, code: error && error.code ? error.code : String(error) }));',
    '}',
  ].join('\n')));
  const runs = children.map((child, i) => runChild(child.script, {
    CHILD_READY: child.ready, CHILD_GO: goPath, CHILD_INDEX: String(i),
  }));
  await waitForFiles(children.map((c) => c.ready));
  writeFileSync(goPath, 'go');
  const results = await Promise.all(runs);
  for (const result of results) assert.equal(result.code, 0, result.stderr);
  const lines = results.flatMap((r) => r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>));
  const winners = lines.filter((l) => l.won === true);
  const losers = lines.filter((l) => l.won === false);
  assert.equal(winners.length, 1, JSON.stringify(lines));
  assert.equal(losers.length, 1, JSON.stringify(lines));
  assert.equal(losers[0]!.code, 'FULL_CHECK_CONTENDED');
  assert.ok(lines.some((l) => l.released !== undefined && (l.released as { released?: boolean }).released === true));
  assert.equal(existsSync(join(stateDir, 'locks', 'full-check.lock')), false);
});

// ---------------------------------------------------------------------------
// C4: real multi-process CAS contention and zero cross-import guard
// ---------------------------------------------------------------------------

test('C4 real multi-process appendEvent CAS race has one winner, N-1 CAS_CONFLICT and zero corruption', async (t) => {
  const dir = tempDir(t);
  const stateDir = join(dir, 'state');
  const store = initStore(dir, { initial: false });
  const goPath = join(dir, 'go');
  const count = 6;
  const children = Array.from({ length: count }, (_, i) => writeBarrierChild(dir, `cas-${i}`, [
    'try {',
    `  const store = openSchedulerStore(${JSON.stringify(stateDir)});`,
    "  const result = store.appendEvent({ eventId: 'race-' + process.env.CHILD_INDEX, type: 'task_claimed', at: '2026-12-24T00:00:01.000Z', payload: { child: process.env.CHILD_INDEX }, expectedStateVersion: 0 });",
    '  console.log(JSON.stringify({ ok: true, action: result.action, stateVersion: result.stateVersion }));',
    '} catch (error) {',
    '  console.log(JSON.stringify({ ok: false, code: error && error.code ? error.code : String(error) }));',
    '}',
  ].join('\n')));
  const runs = children.map((child, i) => runChild(child.script, {
    CHILD_READY: child.ready, CHILD_GO: goPath, CHILD_INDEX: String(i),
  }));
  await waitForFiles(children.map((c) => c.ready));
  writeFileSync(goPath, 'go');
  const results = await Promise.all(runs);
  for (const result of results) assert.equal(result.code, 0, result.stderr);
  const parsed = results.map((r) => JSON.parse(r.stdout.trim().split('\n').pop()!) as { ok: boolean; code?: string; action?: string; stateVersion?: number });
  const winners = parsed.filter((p) => p.ok === true);
  assert.equal(winners.length, 1, JSON.stringify(parsed));
  assert.equal(winners[0]!.action, 'appended');
  assert.equal(winners[0]!.stateVersion, 1);
  assert.equal(parsed.filter((p) => p.ok === false && p.code === 'CAS_CONFLICT').length, count - 1, JSON.stringify(parsed));
  const events = store.readEvents();
  assert.equal(events.length, 1);
  assert.equal(events[0]!.stateVersion, 1);
  assert.equal(events[0]!.seq, 1);
  const raw = readFileSync(join(stateDir, 'sched-events.jsonl'), 'utf8');
  assert.equal(raw.trimEnd().split('\n').length, 1);
  assert.ok(raw.endsWith('\n'));
});

test('C4 scheduler-store.ts imports only node builtins and the three allowed local helpers', () => {
  const sourcePath = fileURLToPath(new URL('../src/core/scheduler-store.ts', import.meta.url));
  const source = readFileSync(sourcePath, 'utf8');
  const specifiers = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);
  const allowed = new Set([
    'node:fs', 'node:path', 'node:crypto', 'node:child_process',
    './lock.ts', './atomic.ts', './job-journal.ts',
  ]);
  assert.ok(specifiers.length >= 3, 'expected explicit ESM imports');
  for (const specifier of specifiers) {
    assert.ok(allowed.has(specifier), `unexpected import in scheduler-store.ts: ${specifier}`);
  }
  for (const banned of ['scheduler.ts', 'scheduler-router.ts', 'scheduler-bridge.ts', 'scheduler-exec.ts']) {
    assert.ok(!specifiers.some((s) => s === `./${banned}` || s.endsWith(`/${banned}`)), banned);
  }
  assert.ok(!/import\s*\(/.test(source), 'no dynamic imports allowed');
  assert.ok(source.includes("from './lock.ts'") && source.includes('withLock'));
  assert.ok(source.includes("from './atomic.ts'") && source.includes('writeFileAtomic'));
  assert.ok(source.includes("from './job-journal.ts'"));
});
