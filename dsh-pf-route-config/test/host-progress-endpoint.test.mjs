import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { apply } from '../index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');

const tempDirs = [];
function mkdtemp(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  fs.chmodSync(dir, 0o700);
  return dir;
}
test.after(() => {
  for (const dir of tempDirs) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

function rawReport() {
  return {
    schemaVersion: 1,
    ok: true,
    command: 'progress',
    boundary: 'read-only-progress-projection',
    asOf: 'b'.repeat(40),
    plan: {
      state: 'known', source: 'auto-plan', taskIds: ['EP-1'],
      planPath: 'docs/engineering/plans/example/README.md', planDate: '2026-12-24', reason: null,
      candidates: ['docs/engineering/plans/example/README.md'],
    },
    tasks: [],
    waves: [{ wave: 1, taskIds: ['EP-1'], parallel: false, completedCount: 1, totalCount: 1 }],
    current: [],
    next: [],
    nextParallel: false,
    upcoming: [],
    summary: {
      plannedCount: 1, completedCount: 1, inReviewCount: 0, inProgressCount: 0, readyCount: 0, pendingCount: 0,
      changesRequestedCount: 0, blockedCount: 0, unknownCount: 0,
      completionRate: { state: 'known', value: 1, percent: 100, numerator: 1, denominator: 1, reason: null },
      nextParallel: false,
    },
    reviews: {
      scope: 'plan', scoped: false, totalReviewFiles: 0, scannedReviewFiles: 0, recent: [],
      unadoptedAuditReceipts: [],
      passRate: {
        state: 'unknown', value: null, percent: null, numerator: 0, denominator: 0,
        strictAcceptedCount: 0, acceptedWithLimitationCount: 0, changesRequestedCount: 0, blockedCount: 0,
        excludedCount: 0, unknownCount: 0, totalReviewFiles: 0, unknownFiles: [], reason: 'no_review_files_in_scope',
      },
      sameDateOrderNote: 'ordered by file name',
    },
    diagnostics: [],
  };
}

function makeConfig() {
  const root = mkdtemp('pf-prog-endpoint-');
  const projectDir = path.join(root, 'project');
  fs.mkdirSync(projectDir, { mode: 0o700 });
  fs.chmodSync(projectDir, 0o700);
  const binDir = path.join(root, 'bin');
  fs.mkdirSync(binDir, { mode: 0o700 });
  fs.chmodSync(binDir, 0o700);
  const cliEntry = path.join(binDir, 'cli.js');
  fs.writeFileSync(cliEntry, '// placeholder\n', { mode: 0o600 });
  fs.chmodSync(cliEntry, 0o600);
  const modelsDir = path.join(root, 'models');
  fs.mkdirSync(modelsDir, { mode: 0o700 });
  fs.chmodSync(modelsDir, 0o700);
  const modelsPath = path.join(modelsDir, 'models.json');
  fs.writeFileSync(modelsPath, fs.readFileSync(path.join(pkgRoot, 'test', 'fixtures', 'routes.json')), { mode: 0o600 });
  fs.chmodSync(modelsPath, 0o600);
  return { root, projectDir, binDir, cliEntry, modelsPath };
}

function installCli(cfg, report, scriptBody) {
  const logPath = path.join(cfg.binDir, 'argv.log');
  const lines = [
    "const fs = require('node:fs');",
    "fs.appendFileSync(" + JSON.stringify(logPath) + ", JSON.stringify(process.argv.slice(2)) + '\\n');",
  ];
  if (scriptBody === undefined) {
    lines.push("process.stdout.write(" + JSON.stringify(JSON.stringify(report) + '\n') + ");");
  } else {
    lines.push(scriptBody);
  }
  fs.writeFileSync(cfg.cliEntry, lines.join('\n'), { mode: 0o600 });
  fs.chmodSync(cfg.cliEntry, 0o600);
  return logPath;
}

function readArgv(logPath) {
  if (!fs.existsSync(logPath)) return [];
  const raw = fs.readFileSync(logPath, 'utf8').trim();
  if (raw === '') return [];
  return raw.split('\n').map((line) => JSON.parse(line));
}

function runWithEnv(env, fn) {
  const keys = ['PF_PROGRESS_PROJECT_DIR', 'PF_PROGRESS_CLI_ENTRY', 'PF_ROUTE_MODELS_PATH', 'PF_PROGRESS_SCHED_STATE_DIR'];
  const previous = {};
  for (const key of keys) previous[key] = process.env[key];
  try {
    for (const key of keys) {
      const value = env[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    let registration = null;
    let toolsTouched = false;
    const ctx = {
      inject(names, callback) {
        callback({ webServer: { protocol: 'http:', register(reg) { registration = reg; } } });
      },
      effect() {},
    };
    Object.defineProperty(ctx, 'tools', {
      get() { toolsTouched = true; throw new Error('ctx.tools must not be accessed'); },
    });
    apply(ctx);
    assert.ok(registration, 'plugin must register one webServer handler');
    return fn(registration, { get toolsTouched() { return toolsTouched; } });
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

function makeReq({ method = 'GET', url, headers = {}, body }) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(body, 'utf8')]);
  req.method = method;
  req.url = url;
  req.headers = headers;
  return req;
}

function makeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    writableEnded: false,
    destroyed: false,
    setHeader(name, value) { this.headers[String(name).toLowerCase()] = String(value); },
    writeHead(status, headers = {}) {
      this.statusCode = status;
      for (const [name, value] of Object.entries(headers)) this.headers[String(name).toLowerCase()] = String(value);
      return this;
    },
    end(chunk) {
      if (chunk !== undefined) this.body += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
      this.writableEnded = true;
      return this;
    },
  };
}

const OWNER_PEER = { id: 'owner-peer', principal: { kind: 'owner' }, signal: { aborted: false } };

function authHeaders(extra = {}) {
  return {
    host: '127.0.0.1:54508',
    cookie: 'dsh-auth-unit=ok',
    'x-pf-route-ui': 'conversation.input.dock',
    'sec-fetch-site': 'same-origin',
    ...extra,
  };
}

async function invoke(registration, options = {}) {
  const method = options.method ?? 'GET';
  const url = options.url ?? '/pf-route-config/progress';
  const headers = options.headers ?? authHeaders(method === 'POST' ? { origin: 'http://127.0.0.1:54508' } : {});
  const req = makeReq({ method, url, headers, body: options.body });
  const res = makeRes();
  await registration.handler(req, res, options.peer === undefined ? OWNER_PEER : options.peer);
  let json = null;
  try { json = JSON.parse(res.body); } catch { json = null; }
  return { status: res.statusCode, headers: res.headers, body: res.body, json };
}

test('registration: a single required prefix handler is registered and ctx.tools is never touched', async () => {
  const cfg = makeConfig();
  installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration, state) => {
    assert.equal(registration.kind, 'prefix');
    assert.equal(registration.path, '/pf-route-config');
    assert.equal(registration.auth, 'required');
    assert.equal(typeof registration.handler, 'function');
    assert.equal(state.toolsTouched, false);
  });
});

test('GET /progress defaults to plan/5 and returns the sanitized progress projection', async () => {
  const cfg = makeConfig();
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const response = await invoke(registration);
    assert.equal(response.status, 200);
    assert.equal(response.json.ok, true);
    assert.equal(response.json.progress.available, true);
    assert.equal(response.json.progress.boundary, 'read-only-progress-projection');
    assert.equal(response.json.progress.asOfShort, 'bbbbbbbbbbbb');
    assert.equal(response.json.progress.summary.completedCount, 1);
    assert.equal(response.json.progress.summary.plannedCount, 1);
    assert.equal(response.json.progress.reviews.passRate.percent, null);
    assert.equal(response.body.includes(cfg.projectDir), false);
    assert.equal(response.headers['cache-control'], 'no-store');
    const argv = readArgv(logPath);
    assert.equal(argv.length, 1);
    assert.equal(argv[0][0], 'progress');
    assert.equal(argv[0][1], `--dir=${cfg.projectDir}`);
    assert.equal(argv[0][2], '--review-scope=plan');
    assert.equal(argv[0][3], '--review-limit=5');
    assert.match(argv[0][4], /^--now=\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.equal(argv[0][5], '--json');
    assert.equal(argv[0].length, 6);
  });
});

test('GET /progress passes explicit plan scope and limit 20 through to the CLI', async () => {
  const cfg = makeConfig();
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const response = await invoke(registration, { url: '/pf-route-config/progress?reviewScope=plan&reviewLimit=20' });
    assert.equal(response.status, 200);
    assert.equal(response.json.ok, true);
    const argv = readArgv(logPath);
    assert.equal(argv[0][0], 'progress');
    assert.equal(argv[0][1], `--dir=${cfg.projectDir}`);
    assert.equal(argv[0][2], '--review-scope=plan');
    assert.equal(argv[0][3], '--review-limit=20');
    assert.match(argv[0][4], /^--now=\d{4}-\d{2}-\d{2}T/);
    assert.equal(argv[0][5], '--json');
    const min = await invoke(registration, { url: '/pf-route-config/progress?reviewScope=all&reviewLimit=1' });
    assert.equal(min.status, 200);
    assert.equal(readArgv(logPath)[1][2], '--review-scope=all');
  });
});

test('GET /progress rejects invalid reviewScope/reviewLimit with 400 and never invokes the CLI', async () => {
  const cfg = makeConfig();
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const badUrls = [
      '/pf-route-config/progress?reviewScope=bogus',
      '/pf-route-config/progress?reviewScope=PLAN',
      '/pf-route-config/progress?reviewScope=',
      '/pf-route-config/progress?reviewLimit=0',
      '/pf-route-config/progress?reviewLimit=21',
      '/pf-route-config/progress?reviewLimit=abc',
      '/pf-route-config/progress?reviewLimit=1.5',
      '/pf-route-config/progress?reviewLimit=-1',
      '/pf-route-config/progress?reviewLimit=',
    ];
    for (const url of badUrls) {
      const response = await invoke(registration, { url });
      assert.equal(response.status, 400, url);
      assert.equal(response.json.ok, false);
      assert.equal(response.json.code, 'INVALID_QUERY');
    }
    assert.deepEqual(readArgv(logPath), []);
  });
});

test('non-GET /progress returns 405 with Allow: GET and never invokes the CLI', async () => {
  const cfg = makeConfig();
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const response = await invoke(registration, {
        method,
        headers: authHeaders({ origin: 'http://127.0.0.1:54508', 'content-type': 'application/json' }),
        body: method === 'POST' ? '{}' : undefined,
      });
      assert.equal(response.status, 405, method);
      assert.equal(response.headers.allow, 'GET');
      assert.equal(response.json.ok, false);
      assert.equal(response.json.code, 'METHOD_NOT_ALLOWED');
    }
    assert.deepEqual(readArgv(logPath), []);
  });
});

test('unauthenticated progress requests return 401 before running the progress service', async () => {
  const cfg = makeConfig();
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const noPeer = await invoke(registration, { peer: null });
    assert.equal(noPeer.status, 401);
    assert.equal(noPeer.json.code, 'UNAUTHORIZED');
    const aborted = await invoke(registration, { peer: { ...OWNER_PEER, signal: { aborted: true } } });
    assert.equal(aborted.status, 401);
    const noCookie = await invoke(registration, {
      headers: authHeaders({ cookie: '' }),
    });
    assert.equal(noCookie.status, 401);
    assert.equal(noCookie.json.code, 'BROWSER_COOKIE_REQUIRED');
    assert.deepEqual(readArgv(logPath), []);
  });
});

test('cross-origin, wrong marker and non-owner progress requests return 403', async () => {
  const cfg = makeConfig();
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const noMarker = await invoke(registration, {
      headers: { host: '127.0.0.1:54508', cookie: 'dsh-auth-unit=ok', 'sec-fetch-site': 'same-origin' },
    });
    assert.equal(noMarker.status, 403);
    assert.equal(noMarker.json.code, 'FORBIDDEN_CALLER');
    const nonOwner = await invoke(registration, { peer: { ...OWNER_PEER, principal: { kind: 'guest' } } });
    assert.equal(nonOwner.status, 403);
    assert.equal(nonOwner.json.code, 'FORBIDDEN_CALLER');
    const crossSite = await invoke(registration, {
      headers: authHeaders({ 'sec-fetch-site': 'cross-site' }),
    });
    assert.equal(crossSite.status, 403);
    assert.equal(crossSite.json.code, 'CROSS_ORIGIN_REJECTED');
    assert.deepEqual(readArgv(logPath), []);
  });
});

test('missing progress env config returns 503 PROGRESS_DIR_MISSING without invoking the CLI', async () => {
  const cfg = makeConfig();
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: undefined,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const response = await invoke(registration);
    assert.equal(response.status, 503);
    assert.equal(response.json.ok, false);
    assert.equal(response.json.code, 'PROGRESS_DIR_MISSING');
    assert.equal(response.body.includes('/var/'), false);
    assert.deepEqual(readArgv(logPath), []);
  });
});

test('CLI failure through the endpoint returns 502 PROGRESS_CLI_FAILED with redacted message', async () => {
  const cfg = makeConfig();
  installCli(cfg, rawReport(), "process.stderr.write('boom at /Users/private/secret/file.ts\\n'); process.exit(1);");
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const response = await invoke(registration);
    assert.equal(response.status, 502);
    assert.equal(response.json.ok, false);
    assert.equal(response.json.code, 'PROGRESS_CLI_FAILED');
    assert.equal(response.json.message.includes('/Users/private'), false);
    assert.match(response.json.message, /\[path\]/);
  });
});

test('the existing seven routing endpoints still dispatch unchanged and work before/after a progress call', async () => {
  const cfg = makeConfig();
  installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const postHeaders = authHeaders({ origin: 'http://127.0.0.1:54508', 'content-type': 'application/json' });
    const state = await invoke(registration, { url: '/pf-route-config/state' });
    assert.equal(state.status, 200);
    assert.equal(state.json.ok, true);
    assert.ok(state.json.state && state.json.state.profiles && state.json.state.profiles.builder);

    const preview = await invoke(registration, {
      method: 'POST', url: '/pf-route-config/preview', headers: postHeaders,
      body: JSON.stringify({ target: 'builder', prefer: ['alpha-high'], mode: 'fixed' }),
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.json.ok, true);
    assert.equal(typeof preview.json.token, 'string');

    const progress = await invoke(registration);
    assert.equal(progress.status, 200);
    assert.equal(progress.json.ok, true);

    const cancel = await invoke(registration, {
      method: 'POST', url: '/pf-route-config/cancel', headers: postHeaders,
      body: JSON.stringify({ token: preview.json.token }),
    });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.json.ok, true);

    const rollbackPreview = await invoke(registration, {
      method: 'POST', url: '/pf-route-config/rollback-preview', headers: postHeaders, body: '{}',
    });
    assert.notEqual(rollbackPreview.status, 404);
    assert.equal(rollbackPreview.json.code !== 'NOT_FOUND', true);
    assert.equal(typeof rollbackPreview.json.ok, 'boolean');

    const rollbackCancel = await invoke(registration, {
      method: 'POST', url: '/pf-route-config/rollback-cancel', headers: postHeaders,
      body: JSON.stringify({ token: 'missing-token' }),
    });
    assert.equal(typeof rollbackCancel.json.ok, 'boolean');
    assert.equal(rollbackCancel.json.code !== 'NOT_FOUND', true);

    const apply = await invoke(registration, {
      method: 'POST', url: '/pf-route-config/apply', headers: postHeaders,
      body: JSON.stringify({ token: 'missing-token', confirm: true }),
    });
    assert.equal(typeof apply.json.ok, 'boolean');
    assert.equal(apply.json.code !== 'NOT_FOUND', true);

    const rollback = await invoke(registration, {
      method: 'POST', url: '/pf-route-config/rollback', headers: postHeaders,
      body: JSON.stringify({ token: 'missing-token', confirm: true }),
    });
    assert.equal(typeof rollback.json.ok, 'boolean');
    assert.equal(rollback.json.code !== 'NOT_FOUND', true);

    const after = await invoke(registration, { url: '/pf-route-config/state' });
    assert.equal(after.status, 200);
    assert.equal(after.json.ok, true);
  });
});

test('V2: GET /progress validates PF_PROGRESS_SCHED_STATE_DIR and passes it only when safe', async () => {
  const cfg = makeConfig();
  const schedDir = path.join(cfg.root, 'sched');
  fs.mkdirSync(schedDir, { mode: 0o700 });
  fs.chmodSync(schedDir, 0o700);
  const logPath = installCli(cfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
    PF_PROGRESS_SCHED_STATE_DIR: schedDir,
  }, async (registration) => {
    const ok = await invoke(registration);
    assert.equal(ok.status, 200);
    const argv = readArgv(logPath);
    assert.ok(argv[0].includes('--sched-state-dir=' + schedDir));
    assert.equal(argv[0][argv[0].length - 1], '--json');
  });
  const badCfg = makeConfig();
  const badLog = installCli(badCfg, rawReport());
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: badCfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: badCfg.cliEntry,
    PF_ROUTE_MODELS_PATH: badCfg.modelsPath,
    PF_PROGRESS_SCHED_STATE_DIR: 'relative/sched',
  }, async (registration) => {
    const bad = await invoke(registration);
    assert.equal(bad.status, 503);
    assert.equal(bad.json.ok, false);
    assert.equal(bad.json.code, 'PROGRESS_SCHED_DIR_UNSAFE');
    assert.equal(readArgv(badLog).length, 0);
  });
});

test('V2: GET /progress returns enriched displayTitle / active-run / review fields through the whitelist', async () => {
  const cfg = makeConfig();
  const report = rawReport();
  report.current = [{
    id: 'EP-1', title: '核心（src/core/a.ts）', displayTitle: '核心', role: 'builder', status: 'in_progress', wave: 1,
    receiptStatus: null, auditConclusion: null, awaitingLeadAdoption: false, reason: 'active_run_marker',
    activeRunSource: 'active_marker', activeRunStartedAt: '2026-12-24T00:00:00.000Z', activeRunSessionRef: 'sess-1',
    secretRawField: 'must not leak',
  }];
  report.reviews.recent = [{
    subjectId: 'EP-1', fileName: '审查-EP-1-2026-12-24.md', date: '2026-12-24', verdict: 'accepted', status: 'ACCEPTED',
    inPlanScope: true, title: '核心（src/core/a.ts）', displayTitle: '核心', role: 'builder', taskStatus: 'in_progress',
    rawText: 'must not leak',
  }];
  report.reviews.unadoptedAuditReceipts = [{
    taskId: 'EP-1', receiptPath: 'docs/engineering/tasks/交付-EP-1.md', auditConclusion: 'CHANGES_REQUESTED',
    awaitingLeadAdoption: true, date: '2026-12-24', dateSource: 'frontmatter', title: '核心（src/core/a.ts）',
    displayTitle: '核心', role: 'builder', inPlanScope: true, rawText: 'must not leak',
  }];
  report.reviews.unadoptedTotalCount = 1;
  installCli(cfg, report);
  await runWithEnv({
    PF_PROGRESS_PROJECT_DIR: cfg.projectDir,
    PF_PROGRESS_CLI_ENTRY: cfg.cliEntry,
    PF_ROUTE_MODELS_PATH: cfg.modelsPath,
  }, async (registration) => {
    const response = await invoke(registration);
    assert.equal(response.status, 200);
    const progress = response.json.progress;
    assert.equal(progress.current[0].displayTitle, '核心');
    assert.equal(progress.current[0].activeRunSource, 'active_marker');
    assert.equal(progress.current[0].activeRunStartedAt, '2026-12-24T00:00:00.000Z');
    assert.equal(progress.current[0].activeRunSessionRef, 'sess-1');
    assert.equal(Object.hasOwn(progress.current[0], 'secretRawField'), false);
    assert.equal(progress.reviews.recent[0].displayTitle, '核心');
    assert.equal(progress.reviews.recent[0].title, '核心（src/core/a.ts）');
    assert.equal(progress.reviews.recent[0].role, 'builder');
    assert.equal(progress.reviews.recent[0].taskStatus, 'in_progress');
    assert.equal(Object.hasOwn(progress.reviews.recent[0], 'rawText'), false);
    assert.equal(progress.reviews.unadoptedAuditReceipts[0].displayTitle, '核心');
    assert.equal(progress.reviews.unadoptedAuditReceipts[0].date, '2026-12-24');
    assert.equal(progress.reviews.unadoptedAuditReceipts[0].dateSource, 'frontmatter');
    assert.equal(progress.reviews.unadoptedAuditReceipts[0].role, 'builder');
    assert.equal(progress.reviews.unadoptedAuditReceipts[0].inPlanScope, true);
    assert.equal(progress.reviews.unadoptedTotalCount, 1);
    assert.equal(Object.hasOwn(progress.reviews.unadoptedAuditReceipts[0], 'rawText'), false);
  });
});
