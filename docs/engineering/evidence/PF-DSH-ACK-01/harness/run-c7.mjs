#!/usr/bin/env node
// Isolated C7 builder experiment harness: real DSH host plugin + bridge + formal PF CLI fixtures.
// Test-only. Writes only below its own harness directory (work/<runId>, evidence/).
// Not a formal project-flow task artifact and not an independent audit.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HARNESS_ROOT = path.dirname(fileURLToPath(import.meta.url));
const HOST_PLUGIN = path.join(HARNESS_ROOT, 'host-plugin.mjs');
const BRIDGE = path.join(HARNESS_ROOT, 'receiver-bridge.mjs');
const WORK_ROOT = path.join(HARNESS_ROOT, 'work');
const EVIDENCE_ROOT = path.join(HARNESS_ROOT, 'evidence');

const PF_REPO = '/private/tmp/pf-real-cycle.UOL4YI/repo';
const PF_CLI = path.join(PF_REPO, 'src/cli.ts');
const PF_EXPECTED_HEAD = '2054f42019b688ba3e06ff8b0572d30ae60844e7';
const MAIN_REPO = '/Applications/My_everything/dsh/project-flow';
const MAIN_EXPECTED_HEAD = '1a682b60a2e49841a7cb8d91f397b1dea0b154f6';
const DSH_NODE = '/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT';
const DSH_ASAR = '/Applications/DSH NEXT.app/Contents/Resources/app.asar';
const DSH_BIN = DSH_ASAR + '/node_modules/@deepseek-ai/dsh/lib/bin.js';
const PROFILE_NAME = 'pf-c7-receiver';
const WORKSPACE_PROFILE_SOURCE = 'web';
const SHARED_DSH = '/Users/zhuzhaoqi/.dsh';
const SHARED_GROK = '/Users/zhuzhaoqi/.grok';

const WHICH_NODE = (spawnSync('/bin/sh', ['-c', 'command -v node'], { encoding: 'utf8' }).stdout || '').trim();
const NODE = WHICH_NODE || process.execPath;
const CLEAN_PATH = '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin';

const startedAt = new Date().toISOString();
const RUN_RANDOM = crypto.randomBytes(3).toString('hex');
const RUN_TAG = RUN_RANDOM.toUpperCase();
const RUN_ID = 'run-' + startedAt.replace(/[-:.TZ]/g, '').slice(0, 15) + '-' + RUN_RANDOM;
const WORK_DIR = path.join(WORK_ROOT, RUN_ID);
const EVID_DIR = path.join(EVIDENCE_ROOT, 'runs', RUN_ID);
const RUNTIME = path.join(WORK_DIR, 'runtime');
const ENDPOINT_PATH = path.join(RUNTIME, 'dsh-endpoint.json');

const ctx = {
  runId: RUN_ID,
  runTag: RUN_TAG,
  node: NODE,
  whichNode: WHICH_NODE,
  startedAt,
  workDir: WORK_DIR,
  evidDir: EVID_DIR,
  runtime: null,
  dshEnv: null,
  secrets: new Set(),
  checks: [],
  hosts: [],
  scenarios: {},
  scenarioOrder: [],
  fatal: null,
  preflight: null,
  postflight: null,
  probes: {},
  notes: [],
  warnings: [],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class HarnessError extends Error {}

function nowIso() { return new Date().toISOString(); }

function sha256Buffer(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function sha256File(file) { return sha256Buffer(fs.readFileSync(file)); }
function sha256Text(text) { return crypto.createHash('sha256').update(text).digest('hex'); }

function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
  }
  const j = JSON.stringify(value);
  return j === undefined ? 'null' : j;
}

function writeJsonFile(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function readJsonFile(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

function parseJsonOrNull(text) { try { return JSON.parse(text); } catch { return null; } }

function parseJsonLines(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* tolerate torn/irrelevant line */ }
  }
  return out;
}

function readLinesOrEmpty(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.length > 0);
}

function shellQuote(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
function commandLine(argv) { return argv.map(shellQuote).join(' '); }
function bridgeCommand() { return commandLine([NODE, BRIDGE, '--endpoint', ENDPOINT_PATH]); }
function safeName(s) { return String(s).replace(/[^A-Za-z0-9._-]/g, '_'); }
function addSecret(s) { if (typeof s === 'string' && s.length >= 16) ctx.secrets.add(s); }

function sanitizeText(input) {
  let out = String(input);
  for (const secret of ctx.secrets) {
    if (secret) out = out.split(secret).join('[REDACTED_TEST_SECRET]');
  }
  out = out.replace(/([?&](?:token|launch_token|access_token)=)[^&\s"']+/gi, '$1[REDACTED]');
  out = out.replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]{16,}=*/g, '$1[REDACTED]');
  return out;
}

function recordCheck(scope, name, passed, detail) {
  const entry = { scope: scope ? (typeof scope === 'string' ? scope : scope.name) : 'run', name, passed: Boolean(passed), detail: detail === undefined ? null : detail };
  ctx.checks.push(entry);
  if (scope && typeof scope === 'object' && Array.isArray(scope.checks)) scope.checks.push(entry);
  return entry.passed;
}

function requireCheck(scope, name, passed, detail) {
  if (!recordCheck(scope, name, passed, detail)) throw new HarnessError('CHECK_FAILED ' + name);
  return true;
}

function gitEnv(overrides) {
  return { PATH: CLEAN_PATH, HOME: overrides && overrides.HOME ? overrides.HOME : os.homedir(), TMPDIR: overrides && overrides.TMPDIR ? overrides.TMPDIR : os.tmpdir(), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LANG: 'C.UTF-8' };
}

function gitRead(repo, args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env: gitEnv(), timeout: 20000 });
  return { exitCode: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function gitState(repo) {
  const head = gitRead(repo, ['rev-parse', 'HEAD']);
  const branch = gitRead(repo, ['branch', '--show-current']);
  const status = gitRead(repo, ['status', '--porcelain=v1', '--untracked-files=all']);
  return {
    repo,
    head: head.stdout.trim(),
    branch: branch.stdout.trim(),
    statusText: status.stdout,
    statusLines: status.stdout.split('\n').filter((l) => l.length > 0),
    clean: status.stdout.trim() === '',
    capturedAt: nowIso(),
  };
}

function statFingerprint(p) {
  try {
    const st = fs.statSync(p, { bigint: true });
    return { path: p, exists: true, isDirectory: st.isDirectory(), size: st.size.toString(), mtimeNs: st.mtimeNs.toString(), ctimeNs: st.ctimeNs.toString(), ino: st.ino.toString() };
  } catch (err) {
    return { path: p, exists: false, code: err.code || 'ERR' };
  }
}

function sharedFingerprint() {
  return {
    dsh: statFingerprint(SHARED_DSH),
    dshProfiles: statFingerprint(path.join(SHARED_DSH, 'profiles')),
    grok: statFingerprint(SHARED_GROK),
  };
}

function probeSharedGrokWriters() {
  // Read-only diagnostic: when the shared user-level grok app is running concurrently, it may keep
  // writing its own ~/.grok state. Record which existing processes have those files open so a
  // fingerprint change is not silently treated as a clean byte-for-byte immutability proof.
  const targetPaths = ['logs/unified.jsonl', 'active_sessions.lock', 'active_sessions.json', 'sessions/session_search.sqlite'].map((f) => path.join(SHARED_GROK, f)).filter((p) => fs.existsSync(p));
  let r;
  try {
    r = spawnSync('lsof', ['-F', 'pcn', '--', ...targetPaths], { encoding: 'utf8', timeout: 6000, maxBuffer: 4 * 1024 * 1024 });
  } catch (err) {
    return { capturedAt: nowIso(), targetPaths, ok: false, error: String((err && err.message) || err), writers: [] };
  }
  const agg = new Map();
  const flush = (rec) => {
    if (!rec || !rec.pid || !rec.files || rec.files.length === 0) return;
    const key = rec.pid + '|' + (rec.command || '');
    if (!agg.has(key)) agg.set(key, { pid: rec.pid, command: rec.command || null, files: [] });
    for (const f of rec.files) { const dst = agg.get(key).files; if (!dst.includes(f) && f.startsWith(SHARED_GROK + path.sep)) dst.push(f); }
  };
  let cur = null;
  for (const line of String(r.stdout || '').split('\n')) {
    if (!line) continue;
    const kind = line[0]; const val = line.slice(1);
    if (kind === 'p') { flush(cur); cur = { pid: Number(val), command: null, files: [] }; }
    else if (kind === 'c' && cur) cur.command = val;
    else if (kind === 'n' && cur) cur.files.push(val);
  }
  flush(cur);
  const writers = [...agg.values()].filter((w) => w.files.length > 0);
  return { capturedAt: nowIso(), targetPaths, ok: r.status === 0 || (r.status === 1 && writers.length === 0), exitCode: r.status, error: r.error ? String(r.error.message || r.error) : null, stderr: (r.stderr || '').trim().slice(0, 500), writers };
}

function harnessCodeHashes() {
  return {
    'host-plugin.mjs': sha256File(path.join(HARNESS_ROOT, 'host-plugin.mjs')),
    'receiver-bridge.mjs': sha256File(path.join(HARNESS_ROOT, 'receiver-bridge.mjs')),
    'run-c7.mjs': sha256File(path.join(HARNESS_ROOT, 'run-c7.mjs')),
    'executor-ok.mjs': sha256File(path.join(HARNESS_ROOT, 'executor-ok.mjs')),
    'executor-noop.mjs': sha256File(path.join(HARNESS_ROOT, 'executor-noop.mjs')),
    'executor-auth.mjs': sha256File(path.join(HARNESS_ROOT, 'executor-auth.mjs')),
  };
}

function sourceKeyHashes() {
  const files = ['src/core/job-dsh-transport.ts', 'src/core/job-notifications.ts', 'src/core/managed-job.ts', 'src/commands/managed-job.ts', 'src/cli.ts', 'tests/managed-job-cli.test.ts'];
  const out = {};
  for (const rel of files) {
    const file = path.join(PF_REPO, rel);
    out[rel] = fs.existsSync(file) ? sha256File(file) : null;
  }
  return out;
}

function performPreflight() {
  const pf = gitState(PF_REPO);
  const main = gitState(MAIN_REPO);
  const sourceHashes = sourceKeyHashes();
  const mainStatusMatches = JSON.stringify(main.statusLines) === JSON.stringify(['?? HANDOFF.md']);
  const pre = {
    capturedAt: nowIso(),
    node: { whichNode: WHICH_NODE, execPath: process.execPath, version: process.version, versionOutput: (spawnSync(NODE, ['--version'], { encoding: 'utf8' }).stdout || '').trim() },
    dsh: { execPath: DSH_NODE, asar: DSH_ASAR, binPyPathInsideAsar: DSH_BIN, nodeStat: statFingerprint(DSH_NODE), asarStat: statFingerprint(DSH_ASAR) },
    source: { repo: PF_REPO, expectedHead: PF_EXPECTED_HEAD, ...pf, keyFileHashes: sourceHashes },
    main: { repo: MAIN_REPO, expectedHead: MAIN_EXPECTED_HEAD, expectedStatusLines: ['?? HANDOFF.md'], ...main },
    sharedBefore: sharedFingerprint(),
    sharedGrokWritersBefore: probeSharedGrokWriters(),
    harnessHashesBefore: harnessCodeHashes(),
    parentEnvFlags: { DSH_HOME: Object.prototype.hasOwnProperty.call(process.env, 'DSH_HOME'), FLOW_DSH_RECEIVER_CMD: Object.prototype.hasOwnProperty.call(process.env, 'FLOW_DSH_RECEIVER_CMD'), note: 'harness builds explicit clean environments and does not pass them through' },
  };
  pre.checks = [
    { name: 'pf source HEAD equals expected', passed: pf.head === PF_EXPECTED_HEAD, detail: { actual: pf.head, expected: PF_EXPECTED_HEAD } },
    { name: 'pf source branch equals expected', passed: pf.branch === 'layout/pf-dsh-ack-01-setup', detail: pf.branch },
    { name: 'pf source worktree clean', passed: pf.clean, detail: pf.statusLines },
    { name: 'main repo HEAD equals expected', passed: main.head === MAIN_EXPECTED_HEAD, detail: { actual: main.head, expected: MAIN_EXPECTED_HEAD } },
    { name: 'main repo status is only ?? HANDOFF.md', passed: mainStatusMatches, detail: main.statusLines },
    { name: 'node from command -v is v24', passed: pre.node.versionOutput === 'v24.14.1', detail: pre.node.versionOutput },
  ];
  pre.ok = pre.checks.every((c) => c.passed);
  for (const c of pre.checks) recordCheck('preflight', c.name, c.passed, c.detail);
  ctx.preflight = pre;
  if (!pre.ok) throw new HarnessError('PRECONDITION_FAILED: ' + pre.checks.filter((c) => !c.passed).map((c) => c.name).join('; '));
  return pre;
}

function setupRuntime() {
  for (const dir of ['home', 'tmp', 'dsh', 'agents', 'work', 'patches', 'host-state']) fs.mkdirSync(path.join(RUNTIME, dir), { recursive: true });
  fs.mkdirSync(path.join(WORK_DIR, 'scenarios'), { recursive: true });
  fs.mkdirSync(EVID_DIR, { recursive: true });
  ctx.runtime = {
    root: RUNTIME,
    home: path.join(RUNTIME, 'home'),
    tmp: path.join(RUNTIME, 'tmp'),
    dsh: path.join(RUNTIME, 'dsh'),
    agents: path.join(RUNTIME, 'agents'),
    work: path.join(RUNTIME, 'work'),
    patches: path.join(RUNTIME, 'patches'),
    hostStates: path.join(RUNTIME, 'host-state'),
    endpoint: ENDPOINT_PATH,
  };
  ctx.dshEnv = {
    HOME: ctx.runtime.home,
    PATH: CLEAN_PATH,
    TMPDIR: ctx.runtime.tmp,
    DSH_HOME: ctx.runtime.dsh,
    DSH_AGENTS_HOME: ctx.runtime.agents,
    DSH_INSTALL_DIR: DSH_ASAR,
    DSH_NODE_EXECUTABLE: DSH_NODE,
    ELECTRON_RUN_AS_NODE: '1',
    ELECTRON_NO_ATTACH_CONSOLE: '1',
    ELECTRON_ENABLE_LOGGING: '0',
    HTTP_PROXY: 'http://127.0.0.1:9',
    HTTPS_PROXY: 'http://127.0.0.1:9',
    ALL_PROXY: 'http://127.0.0.1:9',
    NO_PROXY: '127.0.0.1,localhost,::1',
    LANG: 'C.UTF-8',
  };
}

function createProfile() {
  const env = { ...ctx.dshEnv };
  const args = [DSH_BIN, '--profile', PROFILE_NAME, '--from-default-profile', WORKSPACE_PROFILE_SOURCE, '--dump-config'];
  const t0 = Date.now();
  const r = spawnSync(DSH_NODE, args, { cwd: ctx.runtime.work, env, encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
  const profileDir = path.join(ctx.runtime.dsh, 'profiles', PROFILE_NAME);
  const info = {
    command: [DSH_NODE, ...args],
    cwd: ctx.runtime.work,
    envKeys: Object.keys(env),
    exitCode: r.status,
    signal: r.signal,
    durationMs: Date.now() - t0,
    dumpStdoutBytes: (r.stdout || '').length,
    dumpStdoutSha256: sha256Text(r.stdout || ''),
    stderr: sanitizeText(r.stderr || '').slice(0, 2000),
    profileDir,
    profileDirExists: fs.existsSync(profileDir),
    profileFiles: fs.existsSync(profileDir) ? fs.readdirSync(profileDir).sort() : [],
    capturedAt: nowIso(),
  };
  if (fs.existsSync(profileDir)) {
    info.profileFileHashes = {};
    for (const f of info.profileFiles) {
      const p = path.join(profileDir, f);
      if (fs.statSync(p).isFile()) info.profileFileHashes[f] = sha256File(p);
    }
  }
  writeJsonFile(path.join(EVID_DIR, 'dsh-profile-creation.json'), info);
  recordCheck('setup', 'isolated DSH test profile created from shipped web template', r.status === 0 && info.profileDirExists && info.profileFiles.includes('cordis.yml'), { exitCode: r.status, profileDir, profileFiles: info.profileFiles });
  if (r.status !== 0 || !info.profileDirExists) throw new HarnessError('PROFILE_CREATION_FAILED exit=' + String(r.status));
  return info;
}

function prepareScenario(sc) {
  fs.mkdirSync(sc.dir, { recursive: true });
  for (const d of [sc.home, sc.flowHome, sc.ledger, sc.repo, sc.scripts, sc.tmp]) fs.mkdirSync(d, { recursive: true });
  fs.mkdirSync(sc.repo + '/docs/engineering/tasks', { recursive: true });
  for (const f of ['executor-ok.mjs', 'executor-noop.mjs', 'executor-auth.mjs']) {
    fs.copyFileSync(path.join(HARNESS_ROOT, f), path.join(sc.scripts, f));
    fs.chmodSync(path.join(sc.scripts, f), 0o755);
  }
  sc.git = [];
  sc.gitEnv = gitEnv({ HOME: sc.home, TMPDIR: sc.tmp });
  const g = (args) => {
    const r = spawnSync('git', ['-C', sc.repo, ...args], { encoding: 'utf8', env: sc.gitEnv, timeout: 20000 });
    sc.git.push({ argv: ['git', ...args], exitCode: r.status, stdout: r.stdout.slice(0, 2000), stderr: r.stderr.slice(0, 2000) });
    if (r.status !== 0) throw new HarnessError('git failed: git ' + args.join(' ') + ' :: ' + r.stderr.slice(0, 500));
    return r.stdout.trim();
  };
  g(['init', '--quiet', '-b', 'main']);
  g(['config', 'user.name', 'c7-harness']);
  g(['config', 'user.email', 'c7-harness@example.invalid']);
  g(['config', 'commit.gpgsign', 'false']);
  g(['config', 'core.autocrlf', 'false']);
  fs.writeFileSync(path.join(sc.repo, '.flow.json'), JSON.stringify({ project: 'pf-c7-harness-' + RUN_TAG, kit: { path: path.join(sc.dir, 'kit'), version: '0' } }, null, 2) + '\n');
  fs.writeFileSync(path.join(sc.repo, 'base.txt'), 'base\n');
  g(['add', '-A']);
  g(['commit', '--quiet', '-m', 'setup']);
  sc.baseSha = g(['rev-parse', 'HEAD']);
  sc.bridgeCmd = bridgeCommand();
  sc.setupAt = nowIso();
}

function newScenario(name, title) {
  const dir = path.join(WORK_DIR, 'scenarios', name);
  const sc = {
    name, title, dir,
    evDir: path.join(EVID_DIR, 'scenarios', name),
    home: path.join(dir, 'home'), flowHome: path.join(dir, 'flow-home'), ledger: path.join(dir, 'ledger'),
    repo: path.join(dir, 'repo'), scripts: path.join(dir, 'scripts'), tmp: path.join(dir, 'tmp'),
    status: 'pending', error: null, finalizeError: null, cleanupErrors: [],
    checks: [], cli: [], git: [], fixtures: [], snapshots: {}, rawSnapshots: {}, hostSnapshots: {},
    hostIds: [], probes: [], negativeProbes: [], startedAt: nowIso(),
  };
  fs.mkdirSync(sc.evDir, { recursive: true });
  return sc;
}

function cliEnvironment(sc) {
  return { PATH: CLEAN_PATH, HOME: sc.home, TMPDIR: sc.tmp, FLOW_HOME: sc.flowHome, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', LANG: 'C.UTF-8' };
}

function runCli(sc, label, args, options = {}) {
  const env = cliEnvironment(sc);
  const cwd = options.cwd || sc.repo;
  const timeoutMs = options.timeoutMs || 30000;
  const started = nowIso();
  const t0 = Date.now();
  const r = spawnSync(NODE, [PF_CLI, ...args], { cwd, env, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  const rec = {
    label, at: started, durationMs: Date.now() - t0,
    cwd, envSummary: { ...env, FLOW_DSH_RECEIVER_CMD: '<absent>', DSH_HOME: '<absent>', DSH_AGENTS_HOME: '<absent>' },
    argv: [NODE, PF_CLI, ...args],
    exitCode: r.status, signal: r.signal, timedOut: Boolean(r.error && r.error.code === 'ETIMEDOUT'),
    error: r.error ? String(r.error.message || r.error) : null,
    stdout: r.stdout || '', stderr: r.stderr || '',
  };
  try { rec.json = JSON.parse(rec.stdout); } catch { rec.json = null; }
  sc.cli.push(rec);
  return rec;
}

async function waitGroupGone(pid, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { process.kill(-pid, 0); } catch (err) { if (err.code === 'ESRCH') return true; }
    await sleep(40);
  }
  try { process.kill(-pid, 0); return false; } catch (err) { return err.code === 'ESRCH'; }
}

function projectPartitionDirs(sc) {
  const projectsDir = path.join(sc.ledger, 'projects');
  if (!fs.existsSync(projectsDir)) return [];
  return fs.readdirSync(projectsDir).filter((d) => fs.statSync(path.join(projectsDir, d)).isDirectory()).sort().map((d) => path.join(projectsDir, d));
}

function readPfRaw(sc) {
  const out = { projectDirs: [], outboxRecords: [], acks: [], ackRawLines: [], deliveries: [], deliveryRawLines: [], eventLines: [], eventCount: 0 };
  for (const proj of projectPartitionDirs(sc)) {
    out.projectDirs.push(proj);
    const outboxDir = path.join(proj, 'outbox');
    if (fs.existsSync(outboxDir)) {
      for (const f of fs.readdirSync(outboxDir).filter((x) => x.endsWith('.json')).sort()) {
        try { out.outboxRecords.push(readJsonFile(path.join(outboxDir, f))); } catch { /* report via raw presence separately */ }
      }
    }
    const ackLines = readLinesOrEmpty(path.join(proj, 'acks.jsonl'));
    for (const line of ackLines) { out.ackRawLines.push(line); const j = parseJsonOrNull(line); if (j) out.acks.push(j); }
    const dLines = readLinesOrEmpty(path.join(proj, 'dsh-transport', 'deliveries.jsonl'));
    for (const line of dLines) { out.deliveryRawLines.push(line); const j = parseJsonOrNull(line); if (j) out.deliveries.push(j); }
    const eLines = readLinesOrEmpty(path.join(proj, 'events.jsonl'));
    out.eventCount += eLines.length;
    for (const line of eLines) out.eventLines.push(line);
  }
  return out;
}

function pfSnapshot(sc, label, runId) {
  const rec = runCli(sc, 'status-' + label, ['job', 'status', '--run', runId, '--ledger-root', sc.ledger, '--json']);
  if (rec.exitCode !== 0 || !rec.json) throw new HarnessError('job status failed for ' + label + ': exit=' + String(rec.exitCode) + ' stderr=' + rec.stderr.slice(0, 300));
  const raw = readPfRaw(sc);
  const bundle = { label, capturedAt: nowIso(), runId, status: rec.json, raw };
  sc.snapshots[label] = rec.json;
  sc.rawSnapshots[label] = raw;
  writeJsonFile(path.join(sc.evDir, 'snapshots', safeName(label) + '.json'), bundle);
  return rec.json;
}

function emptyInitialHostState() {
  return { eventCount: 0, effectCount: 0, totalAttempts: 0, dedupeAckCount: 0, droppedAckCount: 0 };
}

function taskPackage(id) {
  return {
    id, title: 'C7 isolated harness fixture ' + id, role: 'builder', reviewer: 'lead',
    criteria: [{ id: 'C1', statement: 'a valid attempt-owned receipt exists' }],
    allowed_paths: ['docs/engineering/tasks/**', 'out.txt'],
    forbidden_paths: ['.flow.json'],
    estimate: { minutes: 1, extensionMinutes: 1, confidence: 'low', basis: 'test', source: 'package', primary: 'fake-1', fallback: ['fake-2'], calls: 1, tokens: null },
    delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
    doc_impact: { note: 'isolated C7 harness fixture only' },
  };
}

async function materializeFixture(sc, def) {
  const taskId = 'C7H-' + RUN_TAG + '-' + sc.name + '-' + def.key;
  const rel = 'docs/engineering/tasks/' + taskId + '.task.json';
  writeJsonFile(path.join(sc.repo, rel), taskPackage(taskId));
  const gitStep = (args) => {
    const r = spawnSync('git', ['-C', sc.repo, ...args], { encoding: 'utf8', env: sc.gitEnv, timeout: 20000 });
    sc.git.push({ argv: ['git', ...args], exitCode: r.status, stdout: r.stdout.slice(0, 2000), stderr: r.stderr.slice(0, 2000) });
    if (r.status !== 0) throw new HarnessError('git failed during fixture: ' + r.stderr.slice(0, 500));
    return r.stdout.trim();
  };
  gitStep(['add', rel]);
  gitStep(['commit', '--quiet', '-m', 'fixture package ' + taskId]);
  const executor = path.join(sc.scripts, 'executor-' + def.executor + '.mjs');
  const cmd = commandLine([NODE, executor]);
  const runRec = runCli(sc, 'run-' + def.key, ['run', '--managed', '--task', rel, '--cmd', cmd, '--ledger-root', sc.ledger, '--json'], { timeoutMs: 60000 });
  if (runRec.exitCode !== 0 || !runRec.json || !runRec.json.runId) throw new HarnessError('run --managed failed for ' + taskId + ': ' + runRec.stderr.slice(0, 500));
  const runId = runRec.json.runId;
  const executorPid = runRec.json.pid;
  const gone = await waitGroupGone(executorPid, 20000);
  requireCheck(sc, def.key + ': fixture executor process group exited', gone, { executorPid });
  const recover = runCli(sc, 'recover-' + def.key, ['job', 'recover', '--run', runId, '--ledger-root', sc.ledger, '--json'], { timeoutMs: 60000 });
  if (recover.exitCode !== 0 || !recover.json) throw new HarnessError('job recover failed for ' + taskId);
  const before = pfSnapshot(sc, 'before-' + def.key, runId);
  const fx = {
    key: def.key, kind: def.kind, expectedState: def.expectedState, executor: def.executor,
    taskId, taskRel: rel, taskFile: path.join(sc.repo, rel), taskFileSha256: sha256File(path.join(sc.repo, rel)),
    runId, jobId: runRec.json.jobId || null, executorPid, executorCommand: cmd,
    recover: { exitCode: recover.exitCode, state: recover.json.state, decided: recover.json.decided || null },
    eventId: before.notifications && before.notifications[0] ? before.notifications[0].eventId : null,
    initialOutbox: null,
  };
  const proj = projectPartitionDirs(sc)[0];
  const outboxFile = proj && fx.eventId ? path.join(proj, 'outbox', fx.eventId + '.json') : null;
  if (outboxFile && fs.existsSync(outboxFile)) fx.initialOutbox = readJsonFile(outboxFile);
  if (!fx.eventId) throw new HarnessError('no terminal notification eventId for ' + taskId);
  if (!fx.initialOutbox) throw new HarnessError('no outbox record for ' + fx.eventId);
  fx.initialPayloadSha256 = sha256Text(canonicalJson(fx.initialOutbox.payload));
  sc.fixtures.push(fx);
  return { fx, before };
}

function checkInitialFixture(sc, fx, before) {
  const st = before;
  requireCheck(sc, fx.key + ': initial job state is ' + fx.expectedState, st.state === fx.expectedState, st.state);
  requireCheck(sc, fx.key + ': recovery produced exactly one terminal notification record', st.counts.terminalNotifications === 1 && st.notifications.length === 1, { terminalNotifications: st.counts.terminalNotifications, notifications: st.notifications });
  requireCheck(sc, fx.key + ': initial notification kind is ' + fx.kind, st.notifications[0].kind === fx.kind, st.notifications[0].kind);
  requireCheck(sc, fx.key + ': initial notification pending with outboxPending true', st.notifications[0].state === 'pending' && st.notifications[0].outboxPending === true, st.notifications[0]);
  requireCheck(sc, fx.key + ': initial deliveries=0 acksEffective=0 counts.acks=0', st.counts.outboxDeliveries === 0 && st.journal.acksEffective === 0 && st.counts.acks === 0, { counts: st.counts, acksEffective: st.journal.acksEffective });
  requireCheck(sc, fx.key + ': initial journal.outboxPending holds the single eventId', Array.isArray(st.journal.outboxPending) && st.journal.outboxPending.length === 1 && st.journal.outboxPending[0] === fx.eventId, st.journal.outboxPending);
  if (fx.expectedState === 'succeeded') {
    requireCheck(sc, fx.key + ': succeeded delivery ok', st.delivery && st.delivery.delivered === true && st.delivery.ok === true, st.delivery);
  } else if (fx.expectedState === 'needs_assignment') {
    requireCheck(sc, fx.key + ': needs_assignment failure missing_receipt', st.delivery && st.delivery.failure === 'missing_receipt', st.delivery);
    requireCheck(sc, fx.key + ': needs_assignment reason mentions missing_receipt', typeof st.needsAssignmentReason === 'string' && st.needsAssignmentReason.includes('missing_receipt'), st.needsAssignmentReason);
  } else if (fx.expectedState === 'stopped_auth') {
    requireCheck(sc, fx.key + ': stopped_auth delivery failure infrastructure_failed/auth', st.delivery && st.delivery.failure === 'infrastructure_failed' && st.delivery.reason === 'auth', st.delivery);
  }
}

function hostDiskState(host) {
  const inboxPath = path.join(host.stateDir, 'inbox.json');
  const effectsPath = path.join(host.stateDir, 'effects.jsonl');
  const inbox = fs.existsSync(inboxPath) ? readJsonFile(inboxPath) : null;
  const effectsRawLines = readLinesOrEmpty(effectsPath);
  const effects = [];
  for (const line of effectsRawLines) { const j = parseJsonOrNull(line); if (j) effects.push(j); }
  return {
    stateDir: host.stateDir,
    inboxPath, effectsPath,
    inboxExists: fs.existsSync(inboxPath), effectsExists: fs.existsSync(effectsPath),
    inbox, effects, effectsRawLines,
    eventCount: inbox && Array.isArray(inbox.events) ? inbox.events.length : 0,
    effectCount: effects.length,
    inboxSha256: fs.existsSync(inboxPath) ? sha256File(inboxPath) : null,
    effectsSha256: fs.existsSync(effectsPath) ? sha256File(effectsPath) : null,
  };
}

function hostEvent(bundle, eventId) {
  const st = bundle.httpStatus || null;
  const disk = bundle.disk;
  const event = disk.inbox && Array.isArray(disk.inbox.events) ? disk.inbox.events.find((e) => e.notificationEventId === eventId) || null : null;
  const effects = disk.effects.filter((e) => e.notificationEventId === eventId);
  return { event, effects, statusEvent: st && Array.isArray(st.events) ? st.events.find((e) => e.notificationEventId === eventId) || null : null };
}

async function hostSnapshot(sc, host, label, options = {}) {
  let httpStatus = null;
  if (options.http !== false && host.running && !host.stopInfo) httpStatus = await host.apiStatus();
  const disk = hostDiskState(host);
  const bundle = { label, capturedAt: nowIso(), hostId: host.id, hostPid: host.pid || null, port: host.port || null, faultEventId: host.faultEventId || null, httpStatus, disk };
  sc.hostSnapshots[label] = bundle;
  writeJsonFile(path.join(sc.evDir, 'host-snapshots', safeName(label) + '.json'), bundle);
  return bundle;
}

function psInfo(pid) {
  // Observed in this sandbox: spawning Apple /bin/ps returns EPERM. Never treat an empty
  // stdout from a failed spawn as evidence that the process is gone (alive must be null).
  const r = spawnSync('/bin/ps', ['-o', 'pid=,ppid=,pgid=,stat=,etime=,comm=', '-p', String(pid)], { encoding: 'utf8', timeout: 5000 });
  const rFull = spawnSync('/bin/ps', ['-o', 'pid=,ppid=,pgid=,lstart=,command=', '-p', String(pid)], { encoding: 'utf8', timeout: 5000 });
  const stdout = (r.stdout || '').trim();
  const err = r.error ? { code: r.error.code || null, message: String(r.error.message || r.error) } : null;
  return { exitCode: r.status, stdout, lines: stdout ? stdout.split('\n') : [], alive: err ? null : Boolean(stdout), full: (rFull.stdout || '').trim(), stderr: (r.stderr || '').trim(), error: err };
}
function signalZeroInfo(pid) {
  try { process.kill(pid, 0); return { probe: 'process.kill(pid, 0)', pid, alive: true, error: null }; }
  catch (err) {
    if (err && err.code === 'ESRCH') return { probe: 'process.kill(pid, 0)', pid, alive: false, error: null };
    return { probe: 'process.kill(pid, 0)', pid, alive: null, error: err ? String(err.code || err.message || err) : 'unknown' };
  }
}

function lsofForPid(pid) {
  const r = spawnSync('lsof', ['-nP', '-a', '-p', String(pid), '-i'], { encoding: 'utf8', timeout: 8000 });
  const stdout = r.stdout || '';
  const lines = stdout.split('\n').filter((l) => l.trim().length > 0);
  const addresses = new Set();
  let onlyTcp = true;
  for (const line of lines.slice(1)) {
    const cols = line.trim().split(/\s+/);
    const nameField = cols[cols.length - 1] === '(LISTEN)' || cols[cols.length - 1] === '(ESTABLISHED)' || cols[cols.length - 1] === '(CLOSE_WAIT)' || cols[cols.length - 1] === '(FIN_WAIT_1)' || cols[cols.length - 1] === '(FIN_WAIT_2)' || cols[cols.length - 1] === '(TIME_WAIT)' ? cols[cols.length - 2] : cols[cols.length - 1];
    for (const m of nameField.matchAll(/(\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-fA-F:]+\]):(\d+)/g)) addresses.add(m[1]);
    if (cols.includes('TCP')) continue;
    if (cols.includes('UDP')) continue;
    onlyTcp = false;
  }
  const addressList = [...addresses];
  const loopbackOnly = addressList.length > 0 && addressList.every((a) => a === '127.0.0.1' || a === '[::1]');
  return { exitCode: r.status, stdout, lines, addresses: addressList, loopbackOnly, onlyTcp, stderr: (r.stderr || '').trim() };
}

function lsofListeningPort(port) {
  const r = spawnSync('lsof', ['-nP', '-iTCP:' + String(port), '-sTCP:LISTEN'], { encoding: 'utf8', timeout: 5000 });
  return { exitCode: r.status, stdout: (r.stdout || '').trim(), lines: (r.stdout || '').split('\n').filter((l) => l.trim().length > 0) };
}

async function waitPortClosed(port, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const open = await new Promise((resolve) => {
      const socket = net.connect({ host: '127.0.0.1', port });
      let done = false;
      const finish = (v) => { if (done) return; done = true; socket.destroy(); resolve(v); };
      socket.once('connect', () => finish(true));
      socket.once('error', () => finish(false));
      socket.setTimeout(500, () => finish(false));
    });
    if (!open) return true;
    await sleep(100);
  }
  return false;
}

function httpJson(port, pathName, options = {}) {
  return new Promise((resolve, reject) => {
    const method = options.method || 'GET';
    let payload = null;
    if (options.body !== undefined && options.body !== null) payload = Buffer.isBuffer(options.body) ? options.body : Buffer.from(String(options.body));
    const headers = {};
    if (options.token) headers.authorization = 'Bearer ' + options.token;
    if (payload) { headers['content-type'] = 'application/json'; headers['content-length'] = String(payload.length); }
    const req = http.request({ host: '127.0.0.1', port, path: pathName, method, headers, timeout: options.timeoutMs || 5000 }, (res) => {
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => { total += chunk.length; if (total > 1024 * 1024) { req.destroy(new Error('response too large')); return; } chunks.push(chunk); });
      res.on('end', () => { const text = Buffer.concat(chunks).toString('utf8'); resolve({ status: res.statusCode, text, json: parseJsonOrNull(text) }); });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('request timeout')));
    req.on('error', (err) => reject(new Error(err.code ? err.code + ': ' + err.message : err.message)));
    if (payload) req.write(payload);
    req.end();
  });
}

class Host {
  constructor(options) {
    this.id = options.id;
    this.scenario = options.scenario;
    this.stateDir = options.stateDir;
    this.faultEventId = options.faultEventId || null;
    this.expectedState = options.expectedState || null;
    this.patchPath = path.join(ctx.runtime.patches, this.id + '.patch.yml');
    this.patchEvidencePath = path.join(EVID_DIR, 'hosts', this.id + '.patch.redacted.yml');
    this.endpointEvidencePath = path.join(EVID_DIR, 'hosts', this.id + '.endpoint.redacted.json');
    this.metaPath = path.join(EVID_DIR, 'hosts', this.id + '.json');
    this.stdoutLog = path.join(EVID_DIR, 'hosts', this.id + '.stdout.log');
    this.stderrLog = path.join(EVID_DIR, 'hosts', this.id + '.stderr.log');
    this.token = null; this.pid = null; this.port = null; this.child = null; this.exitInfo = null;
    this.exitPromise = null; this.active = false; this.running = false; this.readyInfo = null;
    this.stdoutLineCount = 0; this.stderrLineCount = 0; this.stdoutLines = []; this.stderrLines = [];
    this.statusAtReady = null; this.processAtStart = null; this.stopInfo = null; this.startError = null;
    this.startedAt = null; this.flushFns = []; this.errors = []; this.spawnError = null;
  }

  buildMeta() {
    return {
      id: this.id, scenario: this.scenario, plugin: 'pf-c7-host-plugin',
      stateDir: this.stateDir, faultEventId: this.faultEventId, expectedState: this.expectedState,
      profile: PROFILE_NAME, dshHome: ctx.runtime.dsh, home: ctx.runtime.home, agentsHome: ctx.runtime.agents, cwd: ctx.runtime.work,
      command: [DSH_NODE, DSH_BIN, '--profile', PROFILE_NAME, '--patch', this.patchPath, '--no-open', '--host', '127.0.0.1', '--port', '0'],
      patchFile: this.patchPath, patchEvidence: this.patchEvidencePath,
      env: { ...ctx.dshEnv },
      startedAt: this.startedAt, endedAt: this.exitInfo ? this.exitInfo.at : null,
      pid: this.pid, ppid: this.pid ? (Number((spawnSync('/bin/ps', ['-o', 'ppid=', '-p', String(this.pid)], { encoding: 'utf8', timeout: 5000 }).stdout || '').trim()) || null) : null, port: this.port, readyElapsedMs: this.readyElapsedMs ?? null,
      origin: this.port ? 'http://127.0.0.1:' + this.port : null,
      readyLineNumber: this.readyInfo ? this.readyInfo.lineNumber : null,
      readyLineRedacted: this.port ? 'dsh web: http://127.0.0.1:' + this.port + '/?token=[REDACTED]' : null,
      endpointFile: { path: ENDPOINT_PATH, mode: this.endpointMode || null, origin: this.port ? 'http://127.0.0.1:' + this.port : null },
      endpointEvidence: this.endpointEvidencePath,
      statusAtReady: this.statusAtReady,
      processAtStart: this.processAtStart,
      stop: this.stopInfo,
      startError: this.startError,
      errors: this.errors,
      stdoutLineCount: this.stdoutLineCount, stderrLineCount: this.stderrLineCount,
      stdoutLog: path.relative(EVID_DIR, this.stdoutLog), stderrLog: path.relative(EVID_DIR, this.stderrLog),
    };
  }

  writeMeta() {
    try { writeJsonFile(this.metaPath, this.buildMeta()); } catch (err) { this.errors.push('writeMeta: ' + err.message); }
  }

  onLine(kind, rawLine) {
    let line = rawLine.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
    if (kind === 'stdout') {
      this.stdoutLineCount += 1;
      if (!this.readyInfo) {
        const m = line.match(/^dsh web: (http:\/\/127\.0\.0\.1:(\d+)\/\?token=(\S+))\s*$/);
        if (m) {
          addSecret(m[3]);
          this.readyInfo = { port: Number(m[2]), lineNumber: this.stdoutLineCount, at: nowIso() };
        }
      }
      const safe = sanitizeText(line);
      this.stdoutLines.push(safe);
      fs.appendFileSync(this.stdoutLog, safe + '\n');
    } else {
      this.stderrLineCount += 1;
      const safe = sanitizeText(line);
      this.stderrLines.push(safe);
      fs.appendFileSync(this.stderrLog, safe + '\n');
    }
  }

  attachStream(stream, kind) {
    let buf = '';
    let ended = false;
    const flush = () => {
      if (ended) return;
      ended = true;
      if (buf.length > 0) { const raw = buf; buf = ''; this.onLine(kind, raw.replace(/\r$/, '')); }
    };
    this.flushFns.push(flush);
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        this.onLine(kind, line);
      }
    });
    stream.on('end', flush);
    stream.on('error', (err) => { this.errors.push(kind + ' stream: ' + err.message); });
  }

  async apiStatus() {
    if (!this.port) throw new Error('host has no port');
    const r = await httpJson(this.port, '/__pf_c7__/status', { token: this.token, timeoutMs: 4000 });
    if (r.status !== 200 || !r.json || r.json.ok !== true) throw new Error('plugin status HTTP ' + r.status);
    return r.json;
  }

  writeEndpoint(origin) {
    const endpoint = { schemaVersion: 1, host: '127.0.0.1', port: this.port, origin, token: this.token, hostId: this.id, pid: this.pid, startedAt: nowIso() };
    const tmp = ENDPOINT_PATH + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(endpoint) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, ENDPOINT_PATH);
    fs.chmodSync(ENDPOINT_PATH, 0o600);
    this.endpointMode = '0' + (fs.statSync(ENDPOINT_PATH).mode & 0o777).toString(8);
    const redacted = { ...endpoint, token: '[REDACTED]', tokenRedacted: true, fileMode: this.endpointMode };
    writeJsonFile(this.endpointEvidencePath, redacted);
  }

  async start() {
    if (this.pid) throw new HarnessError('host already started: ' + this.id);
    fs.mkdirSync(this.stateDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(path.dirname(this.metaPath), { recursive: true });
    this.token = crypto.randomBytes(32).toString('hex');
    addSecret(this.token);
    const yamlLines = [
      '- insert:',
      '    - id: pf-c7-host-plugin',
      '      name: ' + JSON.stringify(HOST_PLUGIN),
      '      config:',
      '        token: ' + JSON.stringify(this.token),
      '        stateDir: ' + JSON.stringify(this.stateDir),
    ];
    if (this.faultEventId) yamlLines.push('        dropAckForNotificationEventId: ' + JSON.stringify(this.faultEventId));
    const patchText = yamlLines.join('\n') + '\n';
    fs.writeFileSync(this.patchPath, patchText, { mode: 0o600 });
    const redYaml = [...yamlLines];
    redYaml[redYaml.findIndex((l) => l.trim().startsWith('token:'))] = '        token: "[REDACTED_TEST_TOKEN]"';
    fs.writeFileSync(this.patchEvidencePath, redYaml.join('\n') + '\n', { mode: 0o644 });
    fs.writeFileSync(this.stdoutLog, '');
    fs.writeFileSync(this.stderrLog, '');
    this.startedAt = nowIso();
    const args = ['--profile', PROFILE_NAME, '--patch', this.patchPath, '--no-open', '--host', '127.0.0.1', '--port', '0'];
    const t0 = Date.now();
    this.child = spawn(DSH_NODE, [DSH_BIN, ...args], { cwd: ctx.runtime.work, env: ctx.dshEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    this.pid = this.child.pid;
    this.running = true;
    this.exitPromise = new Promise((resolve) => {
      this.child.once('exit', (code, signal) => { this.exitInfo = { code, signal, at: nowIso() }; resolve(this.exitInfo); });
    });
    this.child.once('error', (err) => { this.spawnError = String(err && err.message ? err.message : err); this.errors.push('spawn: ' + this.spawnError); });
    this.child.once('close', () => { for (const f of this.flushFns) f(); });
    this.attachStream(this.child.stdout, 'stdout');
    this.attachStream(this.child.stderr, 'stderr');

    try {
      const deadline = Date.now() + 45000;
      while (!this.readyInfo) {
        if (this.exitInfo) throw new HarnessError('DSH exited before ready: exit=' + JSON.stringify(this.exitInfo));
        if (this.spawnError) throw new HarnessError('DSH spawn error: ' + this.spawnError);
        if (Date.now() > deadline) throw new HarnessError('DSH ready timeout after 45000ms');
        await sleep(50);
      }
      this.port = this.readyInfo.port;
      let status = null; let lastErr = null;
      const statusDeadline = Date.now() + 12000;
      while (Date.now() < statusDeadline && !status) {
        if (this.exitInfo) throw new HarnessError('DSH exited before plugin status');
        try {
          const r = await httpJson(this.port, '/__pf_c7__/status', { token: this.token, timeoutMs: 2000 });
          if (r.status === 200 && r.json && r.json.ok === true) status = r.json;
          else lastErr = new HarnessError('plugin status HTTP ' + r.status);
        } catch (err) { lastErr = err; }
        if (!status) await sleep(100);
      }
      if (!status) throw new HarnessError('plugin /status never ready: ' + (lastErr ? lastErr.message : 'unknown'));
      this.statusAtReady = status;
      if (status.plugin !== 'pf-c7-host-plugin') throw new HarnessError('unexpected plugin identity in /status');
      if (status.pid !== this.pid) throw new HarnessError('plugin /status pid mismatch: ' + String(status.pid) + ' vs ' + String(this.pid));
      if (status.stateDir !== this.stateDir) throw new HarnessError('plugin /status stateDir mismatch');
      if (status.dshHome !== ctx.runtime.dsh) throw new HarnessError('plugin DSH_HOME is not the isolated test DSH_HOME');
      if (status.home !== ctx.runtime.home) throw new HarnessError('plugin HOME is not the isolated test HOME');
      if ((status.dropAckForNotificationEventId ?? null) !== this.faultEventId) throw new HarnessError('fault-injection config mismatch in status');
      if (this.expectedState) {
        for (const k of ['eventCount', 'effectCount', 'totalAttempts', 'dedupeAckCount', 'droppedAckCount']) {
          if (Object.prototype.hasOwnProperty.call(this.expectedState, k) && status[k] !== this.expectedState[k]) {
            throw new HarnessError('persisted host state mismatch for ' + k + ': got ' + String(status[k]) + ' expected ' + String(this.expectedState[k]));
          }
        }
      }
      this.writeEndpoint('http://127.0.0.1:' + this.port);
      const psAtStart = psInfo(this.pid);
      this.processAtStart = {
        capturedAt: nowIso(),
        signalZero: signalZeroInfo(this.pid),
        ps: psAtStart,
        psFull: psAtStart.full,
        lsofTcp: lsofForPid(this.pid),
      };
      this.readyElapsedMs = Date.now() - t0;
      this.active = true;
      this.writeMeta();
    } catch (err) {
      this.startError = sanitizeText(err && err.stack ? err.stack : String(err));
      try { await this.stop('start_failed'); } catch (e) { this.errors.push('stop after start failure: ' + String(e && e.message ? e.message : e)); }
      throw err;
    }
  }

  async stop(reason) {
    if (this.stopInfo) return this.stopInfo;
    const t0 = Date.now();
    const startedAtStop = nowIso();
    let signalSent = false;
    let forcedKill = false;
    let exit = this.exitInfo;
    const lsofBeforeStop = this.pid ? lsofForPid(this.pid) : null;
    if (this.child && !exit) {
      try { process.kill(this.pid, 'SIGTERM'); signalSent = true; } catch (err) { if (err.code !== 'ESRCH') this.errors.push('SIGTERM: ' + err.message); }
      exit = await Promise.race([this.exitPromise, sleep(8000).then(() => null)]);
      if (!exit) {
        try { process.kill(this.pid, 'SIGKILL'); forcedKill = true; } catch (err) { if (err.code !== 'ESRCH') this.errors.push('SIGKILL: ' + err.message); }
        exit = await Promise.race([this.exitPromise, sleep(3000).then(() => null)]);
      }
    }
    for (const f of this.flushFns) f();
    const portClosed = this.port ? await waitPortClosed(this.port, 5000) : null;
    const psAfter = this.pid ? psInfo(this.pid) : null;
    const signalZeroAfter = this.pid ? signalZeroInfo(this.pid) : null;
    const lsofAfter = this.port ? lsofListeningPort(this.port) : null;
    if (this.exitInfo && !exit) exit = this.exitInfo;
    this.stopInfo = {
      reason, at: nowIso(), startedAtStop, elapsedMs: Date.now() - t0,
      signal: 'SIGTERM', signalSent, forcedKill,
      exit: exit ? { code: exit.code, signal: exit.signal, at: exit.at } : null,
      lsofBeforeStop, portClosed, signalZeroAfter, psAfter, lsofAfterListening: lsofAfter,
    };
    this.active = false;
    this.running = false;
    this.writeMeta();
    return this.stopInfo;
  }
}


function runBridgeDirect(label, message, options = {}) {
  const t0 = Date.now();
  const env = { PATH: CLEAN_PATH, HOME: ctx.runtime.home, TMPDIR: ctx.runtime.tmp, LANG: 'C.UTF-8' };
  const r = spawnSync(NODE, [BRIDGE, '--endpoint', ENDPOINT_PATH], { input: JSON.stringify(message), encoding: 'utf8', timeout: options.timeoutMs || 16000, env });
  const stdout = r.stdout || '';
  const stdoutLines = stdout.split('\n').filter((l) => l.length > 0);
  const rec = {
    label, mode: 'direct bridge invocation (test probe)', at: nowIso(), durationMs: Date.now() - t0,
    argv: [NODE, BRIDGE, '--endpoint', ENDPOINT_PATH],
    inputEventId: message.notificationEventId,
    exitCode: r.status, signal: r.signal, timedOut: Boolean(r.error && r.error.code === 'ETIMEDOUT'),
    error: r.error ? String(r.error.message || r.error) : null,
    stdout, stderr: r.stderr || '', stdoutLineCount: stdoutLines.length,
    ack: stdoutLines.length === 1 ? parseJsonOrNull(stdoutLines[0]) : null,
  };
  sc_appendProbe(rec);
  return rec;
}
let currentScenarioForProbes = null;
function sc_appendProbe(rec) { if (currentScenarioForProbes) currentScenarioForProbes.probes.push(rec); }

function ackLinesFor(raw, eventId) {
  const all = raw.acks.filter((l) => l.notificationEventId === eventId);
  return { all, effective: all.filter((l) => l.duplicate === false), duplicates: all.filter((l) => l.duplicate === true) };
}
function deliveryAttemptRowsFor(raw, eventId) {
  // recover without a nominated receiver legitimately appends a `blocked` closure row.
  // Delivery attempts are in_flight/failed/acked rows; keep raw blocked rows in snapshots/digests.
  return raw.deliveries.filter((r) => r.notificationEventId === eventId && r.status !== 'blocked');
}
function deliveryBlockedRowsFor(raw, eventId) { return raw.deliveries.filter((r) => r.notificationEventId === eventId && r.status === 'blocked'); }
function outboxRecordFor(raw, eventId) { return raw.outboxRecords.find((r) => r.notificationEventId === eventId) || null; }

function assertStopNormal(sc, label, host, stop) {
  requireCheck(sc, label + ': SIGTERM was sent only to the owned child pid', stop.signalSent === true, { pid: host.pid, signalSent: stop.signalSent });
  requireCheck(sc, label + ': child exited without forced SIGKILL', stop.exit !== null && stop.forcedKill === false, stop.exit);
  requireCheck(sc, label + ': loopback listener port closed after exit', stop.portClosed === true, { port: host.port, portClosed: stop.portClosed });
  requireCheck(sc, label + ': process is gone after exit (kill(pid,0) ESRCH)', Boolean(stop.signalZeroAfter) && stop.signalZeroAfter.alive === false, stop.signalZeroAfter || null);
  requireCheck(sc, label + ': no listener remains for the port (lsof)', !stop.lsofAfterListening || !stop.lsofAfterListening.lines.some((l) => l.includes('(LISTEN)')), stop.lsofAfterListening || null);
  requireCheck(sc, label + ': host TCP sockets are loopback-only before stop', Boolean(stop.lsofBeforeStop) && stop.lsofBeforeStop.loopbackOnly === true, stop.lsofBeforeStop ? { addresses: stop.lsofBeforeStop.addresses, lines: stop.lsofBeforeStop.lines } : null);
  requireCheck(sc, label + ': endpoint file mode is 0600 at start', host.endpointMode === '0600', { endpointMode: host.endpointMode });
}

async function scenarioA() {
  const sc = newScenario('A', '正常投递：同一 ready DSH host 依次投递 OK / MISS / AUTH 三张终态通知');
  currentScenarioForProbes = sc;
  try {
    return await executeScenario(sc, async () => {
      const defs = [
        { key: 'OK', kind: 'terminal', expectedState: 'succeeded', executor: 'ok' },
        { key: 'MISS', kind: 'intervention', expectedState: 'needs_assignment', executor: 'noop' },
        { key: 'AUTH', kind: 'terminal', expectedState: 'stopped_auth', executor: 'auth' },
      ];
      for (const def of defs) await materializeFixture(sc, def);
      for (const fx of sc.fixtures) checkInitialFixture(sc, fx, sc.snapshots['before-' + fx.key]);

      const host = new Host({ id: 'A-host', scenario: 'A', stateDir: path.join(ctx.runtime.hostStates, 'A'), expectedState: emptyInitialHostState() });
      sc.hostIds.push(host.id);
      ctx.hosts.push(host);
      await host.start();
      const h0 = await hostSnapshot(sc, host, 'host-start');
      requireCheck(sc, 'A-host /status shows empty fresh host state', h0.httpStatus.eventCount === 0 && h0.httpStatus.effectCount === 0 && h0.httpStatus.totalAttempts === 0, { eventCount: h0.httpStatus.eventCount, effectCount: h0.httpStatus.effectCount, totalAttempts: h0.httpStatus.totalAttempts });
      requireCheck(sc, 'A-host TCP sockets are loopback only', host.processAtStart.lsofTcp.loopbackOnly === true, { addresses: host.processAtStart.lsofTcp.addresses });
      requireCheck(sc, 'A-host pid matches /status pid inside plugin', h0.httpStatus.pid === host.pid, { hostPid: host.pid, pluginPid: h0.httpStatus.pid });

      let idx = 0;
      for (const fx of sc.fixtures) {
        idx += 1;
        const notifyRec = runCli(sc, 'notify-' + fx.key, ['job', 'notify', '--run', fx.runId, '--ledger-root', sc.ledger, '--receiver-cmd', sc.bridgeCmd, '--json']);
        requireCheck(sc, fx.key + ': job notify exit code 0', notifyRec.exitCode === 0, { exitCode: notifyRec.exitCode, stderr: notifyRec.stderr.slice(0, 300) });
        const nj = notifyRec.json;
        requireCheck(sc, fx.key + ': notify JSON ok=true status=acked', Boolean(nj) && nj.ok === true && nj.status === 'acked', nj ? { ok: nj.ok, status: nj.status, results: nj.results } : null);
        requireCheck(sc, fx.key + ': notify returned one result', Boolean(nj) && Array.isArray(nj.results) && nj.results.length === 1, nj ? nj.results : null);
        const result = nj && nj.results ? nj.results.find((r) => r.eventId === fx.eventId) : null;
        requireCheck(sc, fx.key + ': notify result references the same original eventId as acked', Boolean(result) && result.status === 'acked', result);

        const after = pfSnapshot(sc, 'after-' + fx.key, fx.runId);
        const raw = sc.rawSnapshots['after-' + fx.key];
        requireCheck(sc, fx.key + ': job state unchanged (' + fx.expectedState + ') after notification', after.state === fx.expectedState, after.state);
        requireCheck(sc, fx.key + ': terminalNotifications still exactly 1', after.counts.terminalNotifications === 1, after.counts.terminalNotifications);
        requireCheck(sc, fx.key + ': notification state acked and outboxPending false', after.notifications.length === 1 && after.notifications[0].eventId === fx.eventId && after.notifications[0].state === 'acked' && after.notifications[0].outboxPending === false, after.notifications);
        requireCheck(sc, fx.key + ': PF counts deliveries=1 acks=1 and acksEffective=1', after.counts.outboxDeliveries === 1 && after.counts.acks === 1 && after.journal.acksEffective === 1, { outboxDeliveries: after.counts.outboxDeliveries, acks: after.counts.acks, acksEffective: after.journal.acksEffective });
        requireCheck(sc, fx.key + ': journal.outboxPending is empty after ACK', Array.isArray(after.journal.outboxPending) && after.journal.outboxPending.length === 0, after.journal.outboxPending);
        const ackSet = ackLinesFor(raw, fx.eventId);
        requireCheck(sc, fx.key + ': exactly one raw non-duplicate ACK line for eventId', ackSet.all.length === 1 && ackSet.effective.length === 1 && ackSet.duplicates.length === 0, { all: ackSet.all.length, effective: ackSet.effective.length, duplicate: ackSet.duplicates.length });
        requireCheck(sc, fx.key + ': outbox record removed after ACK', outboxRecordFor(raw, fx.eventId) === null, outboxRecordFor(raw, fx.eventId) !== null);
        const drows = deliveryAttemptRowsFor(raw, fx.eventId);
        requireCheck(sc, fx.key + ': raw transport log retains the recover blocked closure row', deliveryBlockedRowsFor(raw, fx.eventId).length >= 1, deliveryBlockedRowsFor(raw, fx.eventId).map((d) => d.status));
        requireCheck(sc, fx.key + ': transport attempt log is in_flight then acked', drows.length === 2 && drows[0].status === 'in_flight' && drows[1].status === 'acked', drows.map((d) => d.status));
        const ackLine = ackSet.effective[0] || null;
        requireCheck(sc, fx.key + ': raw ACK line carries receivedAt and record.receivedAt', Boolean(ackLine) && typeof ackLine.receivedAt === 'string' && Boolean(ackLine.record) && ackLine.record.receivedAt === ackLine.receivedAt, ackLine ? { receivedAt: ackLine.receivedAt, ackedAt: ackLine.ackedAt, recordReceivedAt: ackLine.record ? ackLine.record.receivedAt : null } : null);

        const hb = await hostSnapshot(sc, host, 'host-after-' + fx.key);
        const hs = hb.httpStatus;
        const he = hostEvent(hb, fx.eventId);
        requireCheck(sc, fx.key + ': host eventCount/effectCount/uniqueEventIds = ' + idx, hs.eventCount === idx && hs.uniqueEventIds === idx && hs.effectCount === idx, { eventCount: hs.eventCount, uniqueEventIds: hs.uniqueEventIds, effectCount: hs.effectCount });
        requireCheck(sc, fx.key + ': host totalAttempts = ' + idx + ', dedupeAcks=0, droppedAcks=0', hs.totalAttempts === idx && hs.dedupeAckCount === 0 && hs.droppedAckCount === 0, { totalAttempts: hs.totalAttempts, dedupeAckCount: hs.dedupeAckCount, droppedAckCount: hs.droppedAckCount });
        requireCheck(sc, fx.key + ': host disk inbox has ' + idx + ' records and effects has ' + idx + ' lines', hb.disk.eventCount === idx && hb.disk.effectCount === idx, { inbox: hb.disk.eventCount, effects: hb.disk.effectCount });
        requireCheck(sc, fx.key + ': host event has attempts=1 dedupeAcks=0 droppedAcks=0', Boolean(he.event) && he.event.attempts === 1 && he.event.dedupeAcks === 0 && he.event.droppedAcks === 0, he.event ? { attempts: he.event.attempts, dedupeAcks: he.event.dedupeAcks, droppedAcks: he.event.droppedAcks } : null);
        requireCheck(sc, fx.key + ': host has exactly one effect for this eventId', he.effects.length === 1 && he.effects[0].effectId === 'effect-' + fx.eventId && he.effects[0].notificationEventId === fx.eventId && he.event.effectId === 'effect-' + fx.eventId, he.effects);
        requireCheck(sc, fx.key + ': host event and effect preserve the same eventId as PF', Boolean(he.event) && he.event.notificationEventId === fx.eventId && he.effects.length === 1 && he.effects[0].notificationEventId === fx.eventId, { pf: fx.eventId, host: he.event ? he.event.notificationEventId : null, effect: he.effects[0] ? he.effects[0].notificationEventId : null });
        requireCheck(sc, fx.key + ': host payload object is verbatim (canonical hash equals outbox payload)', Boolean(he.event) && sha256Text(canonicalJson(he.event.message.payload)) === fx.initialPayloadSha256, { expected: fx.initialPayloadSha256, actual: he.event ? sha256Text(canonicalJson(he.event.message.payload)) : null });
        requireCheck(sc, fx.key + ': host message deliveredAt equals PF deliveredAt of attempt 1', Boolean(he.event) && he.event.message.deliveredAt === (ackLine.record.deliveries[0] || {}).deliveredAt, { host: he.event ? he.event.message.deliveredAt : null, pf: ackLine.record.deliveries[0].deliveredAt });
        requireCheck(sc, fx.key + ': PF ACK receivedAt equals host firstReceivedAt', Boolean(he.event) && ackLine.record.receivedAt === he.event.firstReceivedAt, { ackReceivedAt: ackLine.record.receivedAt, hostFirstReceivedAt: he.event.firstReceivedAt });
      }

      const stop = await host.stop('scenario A complete');
      assertStopNormal(sc, 'A-host stop', host, stop);
      const diskAfterStop = await hostSnapshot(sc, host, 'host-after-stop', { http: false });
      requireCheck(sc, 'A-host disk state survives stop: 3 events / 3 effects', diskAfterStop.disk.eventCount === 3 && diskAfterStop.disk.effectCount === 3, { events: diskAfterStop.disk.eventCount, effects: diskAfterStop.disk.effectCount });
      sc.hostStop = { hostId: host.id, pid: host.pid, port: host.port, stop };
    });
  } finally { currentScenarioForProbes = null; }
}

async function scenarioB() {
  const sc = newScenario('B', '宿主不可用 → 恢复：同一 run 的同一 eventId 重试（不重复 effect）');
  currentScenarioForProbes = sc;
  try {
    return await executeScenario(sc, async () => {
      await materializeFixture(sc, { key: 'B-OK', kind: 'terminal', expectedState: 'succeeded', executor: 'ok' });
      const fx = sc.fixtures[0];
      checkInitialFixture(sc, fx, sc.snapshots['before-' + fx.key]);
      const eventId = fx.eventId;

      // Optional no-nomination probe: blocked, no delivery, pending preserved.
      const noNom = runCli(sc, 'notify-without-nomination', ['job', 'notify', '--run', fx.runId, '--ledger-root', sc.ledger, '--json']);
      requireCheck(sc, 'B optional: no nomination -> job notify blocked exit 1', noNom.exitCode === 1 && noNom.json && noNom.json.ok === false && noNom.json.status === 'blocked', { exitCode: noNom.exitCode, status: noNom.json ? noNom.json.status : null });
      requireCheck(sc, 'B optional: no nomination result is blocked with eventId *', Boolean(noNom.json) && noNom.json.results.length === 1 && noNom.json.results[0].eventId === '*' && noNom.json.results[0].status === 'blocked', noNom.json ? noNom.json.results : null);
      const blocked = pfSnapshot(sc, 'no-nomination-blocked', fx.runId);
      requireCheck(sc, 'B optional: blocked leaves notification pending, deliveries 0, acksEffective 0, outboxPending true', blocked.state === fx.expectedState && blocked.notifications[0].state === 'pending' && blocked.notifications[0].outboxPending === true && blocked.counts.outboxDeliveries === 0 && blocked.journal.acksEffective === 0 && blocked.journal.outboxPending[0] === eventId, { notification: blocked.notifications[0], counts: blocked.counts, acksEffective: blocked.journal.acksEffective });

      const stateDirB = path.join(ctx.runtime.hostStates, 'B');
      const host1 = new Host({ id: 'B-host-1', scenario: 'B', stateDir: stateDirB, expectedState: emptyInitialHostState() });
      sc.hostIds.push(host1.id); ctx.hosts.push(host1);
      await host1.start();
      const h1start = await hostSnapshot(sc, host1, 'host1-start');
      requireCheck(sc, 'B-host-1 starts with fresh empty host state (no receipt before first attempt)', h1start.httpStatus.eventCount === 0 && h1start.httpStatus.effectCount === 0, { eventCount: h1start.httpStatus.eventCount, effectCount: h1start.httpStatus.effectCount });
      const stop1 = await host1.stop('B: make host unavailable before first delivery');
      assertStopNormal(sc, 'B-host-1 stop', host1, stop1);
      await hostSnapshot(sc, host1, 'host-after-stop-before-attempt', { http: false });

      const failed = runCli(sc, 'notify-host-down', ['job', 'notify', '--run', fx.runId, '--ledger-root', sc.ledger, '--receiver-cmd', sc.bridgeCmd, '--json']);
      requireCheck(sc, 'B: host-unavailable job notify exits non-zero', failed.exitCode !== 0 && failed.exitCode !== null, { exitCode: failed.exitCode, signal: failed.signal });
      requireCheck(sc, 'B: host-unavailable notify JSON ok=false status=failed', Boolean(failed.json) && failed.json.ok === false && failed.json.status === 'failed', failed.json ? { ok: failed.json.ok, status: failed.json.status } : null);
      requireCheck(sc, 'B: host-unavailable notify returned one failed result for the same eventId', Boolean(failed.json) && Array.isArray(failed.json.results) && failed.json.results.length === 1 && failed.json.results[0].eventId === eventId && failed.json.results[0].status === 'failed', failed.json ? failed.json.results : null);
      requireCheck(sc, 'B: host-unavailable failure detail is a receiver failure', Boolean(failed.json) && typeof failed.json.results[0].detail === 'string' && failed.json.results[0].detail.includes('receiver failed'), failed.json ? failed.json.results[0].detail : null);

      const afterFail = pfSnapshot(sc, 'after-failed', fx.runId);
      const rawFail = sc.rawSnapshots['after-failed'];
      const outboxFail = outboxRecordFor(rawFail, eventId);
      requireCheck(sc, 'B failed: notification state in_flight and outboxPending true', afterFail.notifications.length === 1 && afterFail.notifications[0].eventId === eventId && afterFail.notifications[0].state === 'in_flight' && afterFail.notifications[0].outboxPending === true, afterFail.notifications);
      requireCheck(sc, 'B failed: PF deliveries=1 acksEffective=0 counts.acks=0 terminalNotifications=1', afterFail.counts.outboxDeliveries === 1 && afterFail.journal.acksEffective === 0 && afterFail.counts.acks === 0 && afterFail.counts.terminalNotifications === 1, { counts: afterFail.counts, acksEffective: afterFail.journal.acksEffective });
      requireCheck(sc, 'B failed: journal.outboxPending still holds the original eventId', Array.isArray(afterFail.journal.outboxPending) && afterFail.journal.outboxPending.length === 1 && afterFail.journal.outboxPending[0] === eventId, afterFail.journal.outboxPending);
      requireCheck(sc, 'B failed: raw ack lines = 0 for eventId', ackLinesFor(rawFail, eventId).all.length === 0, ackLinesFor(rawFail, eventId).all.length);
      requireCheck(sc, 'B failed: outbox record still in_flight with 1 delivery', Boolean(outboxFail) && outboxFail.status === 'in_flight' && outboxFail.deliveries.length === 1, outboxFail ? { status: outboxFail.status, deliveries: outboxFail.deliveries } : null);
      requireCheck(sc, 'B failed: transport log is in_flight then failed', JSON.stringify(deliveryAttemptRowsFor(rawFail, eventId).map((d) => d.status)) === JSON.stringify(['in_flight', 'failed']), deliveryAttemptRowsFor(rawFail, eventId).map((d) => d.status));
      const hdiskFail = hostDiskState(host1);
      requireCheck(sc, 'B failed: host disk has no receipt and no effect (first attempt never reached host)', hdiskFail.eventCount === 0 && hdiskFail.effectCount === 0, { eventCount: hdiskFail.eventCount, effectCount: hdiskFail.effectCount });
      await hostSnapshot(sc, host1, 'host-after-failed-disk', { http: false });

      const downMessage = { notificationEventId: 'pf-c7-direct-probe-host-down-' + RUN_TAG, projectKey: 'pf-c7-direct-probe', runId: 'pf-c7-direct-probe', taskId: 'pf-c7-direct-probe', kind: 'probe', payload: { probe: 'host-down' }, deliveredAt: nowIso() };
      const downProbe = runBridgeDirect('bridge-when-host-down', downMessage);
      sc.negativeProbes.push(downProbe);
      requireCheck(sc, 'B probe: bridge with host down exits non-zero', downProbe.exitCode !== 0 && downProbe.exitCode !== null, { exitCode: downProbe.exitCode, signal: downProbe.signal });
      requireCheck(sc, 'B probe: bridge with host down writes NO stdout (no ACK line)', downProbe.stdout === '', { stdout: downProbe.stdout });
      requireCheck(sc, 'B probe: bridge with host down writes stderr diagnostic', typeof downProbe.stderr === 'string' && downProbe.stderr.length > 0, downProbe.stderr.slice(0, 500));

      const host2 = new Host({ id: 'B-host-2', scenario: 'B', stateDir: stateDirB, expectedState: emptyInitialHostState() });
      sc.hostIds.push(host2.id); ctx.hosts.push(host2);
      await host2.start();
      await hostSnapshot(sc, host2, 'host2-start');
      const retry = runCli(sc, 'notify-after-recovery', ['job', 'notify', '--run', fx.runId, '--ledger-root', sc.ledger, '--receiver-cmd', sc.bridgeCmd, '--json']);
      requireCheck(sc, 'B: retry after host recovery exits 0', retry.exitCode === 0, { exitCode: retry.exitCode, stderr: retry.stderr.slice(0, 300) });
      requireCheck(sc, 'B: retry notify JSON ok=true status=acked', Boolean(retry.json) && retry.json.ok === true && retry.json.status === 'acked', retry.json ? { ok: retry.json.ok, status: retry.json.status, results: retry.json.results } : null);
      requireCheck(sc, 'B: retry returned one acked result for the original eventId', Boolean(retry.json) && retry.json.results.length === 1 && retry.json.results[0].eventId === eventId && retry.json.results[0].status === 'acked', retry.json ? retry.json.results : null);

      const after = pfSnapshot(sc, 'after-recovered', fx.runId);
      const rawAfter = sc.rawSnapshots['after-recovered'];
      const ackSet = ackLinesFor(rawAfter, eventId);
      const ackLine = ackSet.effective[0] || null;
      requireCheck(sc, 'B recovered: job state still ' + fx.expectedState, after.state === fx.expectedState, after.state);
      requireCheck(sc, 'B recovered: notification acked and outboxPending false', after.notifications.length === 1 && after.notifications[0].eventId === eventId && after.notifications[0].state === 'acked' && after.notifications[0].outboxPending === false, after.notifications);
      requireCheck(sc, 'B recovered: PF deliveries=2 acks=1 acksEffective=1 terminalNotifications=1', after.counts.outboxDeliveries === 2 && after.counts.acks === 1 && after.journal.acksEffective === 1 && after.counts.terminalNotifications === 1, { counts: after.counts, acksEffective: after.journal.acksEffective });
      requireCheck(sc, 'B recovered: journal.outboxPending empty', after.journal.outboxPending.length === 0, after.journal.outboxPending);
      requireCheck(sc, 'B recovered: exactly one raw non-duplicate ACK line for the same eventId', ackSet.all.length === 1 && ackSet.effective.length === 1 && ackSet.duplicates.length === 0 && ackSet.effective[0].notificationEventId === eventId, { all: ackSet.all.length, effective: ackSet.effective.length, duplicates: ackSet.duplicates.length });
      requireCheck(sc, 'B recovered: ack record has 2 deliveries (first failed, second succeeded)', Boolean(ackLine) && Array.isArray(ackLine.record.deliveries) && ackLine.record.deliveries.length === 2, ackLine ? ackLine.record.deliveries : null);
      requireCheck(sc, 'B recovered: outbox record removed', outboxRecordFor(rawAfter, eventId) === null, outboxRecordFor(rawAfter, eventId) !== null);
      requireCheck(sc, 'B recovered: transport log is in_flight,failed,in_flight,acked', JSON.stringify(deliveryAttemptRowsFor(rawAfter, eventId).map((d) => d.status)) === JSON.stringify(['in_flight', 'failed', 'in_flight', 'acked']), deliveryAttemptRowsFor(rawAfter, eventId).map((d) => d.status));

      const hb = await hostSnapshot(sc, host2, 'host-after-recovered');
      const hs = hb.httpStatus;
      const he = hostEvent(hb, eventId);
      requireCheck(sc, 'B recovered: host has exactly 1 event, 1 effect, 1 attempt (first attempt never reached it)', hs.eventCount === 1 && hs.uniqueEventIds === 1 && hs.effectCount === 1 && hs.totalAttempts === 1 && hs.dedupeAckCount === 0 && hs.droppedAckCount === 0, { eventCount: hs.eventCount, effectCount: hs.effectCount, totalAttempts: hs.totalAttempts, dedupeAckCount: hs.dedupeAckCount });
      requireCheck(sc, 'B recovered: host event attempts=1, one effect for eventId', Boolean(he.event) && he.event.attempts === 1 && he.event.dedupeAcks === 0 && he.effects.length === 1 && he.effects[0].effectId === 'effect-' + eventId && he.event.notificationEventId === eventId, he.event ? { attempts: he.event.attempts, dedupeAcks: he.event.dedupeAcks, effects: he.effects } : null);
      requireCheck(sc, 'B recovered: PF ACK receivedAt equals host firstReceivedAt', Boolean(he.event) && ackLine.record.receivedAt === he.event.firstReceivedAt, { ackReceivedAt: ackLine.record.receivedAt, hostFirstReceivedAt: he.event.firstReceivedAt });
      requireCheck(sc, 'B recovered: host message deliveredAt equals PF second (successful) attempt deliveredAt', Boolean(he.event) && he.event.message.deliveredAt === ackLine.record.deliveries[1].deliveredAt, { host: he.event ? he.event.message.deliveredAt : null, pfSecond: ackLine.record.deliveries[1].deliveredAt });
      const retryPayloadSha256 = outboxFail ? sha256Text(canonicalJson(outboxFail.payload)) : null;
      const hostPayloadSha256 = he.event ? sha256Text(canonicalJson(he.event.message.payload)) : null;
      requireCheck(sc, 'B recovered: host payload equals the PF retry outbox payload (sent verbatim)', Boolean(he.event) && retryPayloadSha256 !== null && hostPayloadSha256 === retryPayloadSha256, { expectedRetryPayload: retryPayloadSha256, actual: hostPayloadSha256, initial: fx.initialPayloadSha256 });
      const changedPayloadKeys = outboxFail ? Object.keys({ ...fx.initialOutbox.payload, ...outboxFail.payload }).filter((k) => JSON.stringify(fx.initialOutbox.payload[k]) !== JSON.stringify(outboxFail.payload[k])) : [];
      requireCheck(sc, 'B recovery observed: PF retry payload differs from initial only by lastReceiver', Boolean(outboxFail) && JSON.stringify(changedPayloadKeys) === JSON.stringify(['lastReceiver']) && typeof outboxFail.payload.lastReceiver === 'string' && outboxFail.payload.lastReceiver.includes('receiver-bridge.mjs'), changedPayloadKeys);

      const stop2 = await host2.stop('scenario B complete');
      assertStopNormal(sc, 'B-host-2 stop', host2, stop2);
      sc.hostStop = { hostId: host2.id, pid: host2.pid, port: host2.port, stop: stop2 };
    });
  } finally { currentScenarioForProbes = null; }
}

async function scenarioC() {
  const sc = newScenario('C', '持久接收 + effect 之后、ACK 之前断连 → 正常重启同 stateDir 去重 ACK');
  currentScenarioForProbes = sc;
  try {
    return await executeScenario(sc, async () => {
      await materializeFixture(sc, { key: 'C-OK', kind: 'terminal', expectedState: 'succeeded', executor: 'ok' });
      const fx = sc.fixtures[0];
      checkInitialFixture(sc, fx, sc.snapshots['before-' + fx.key]);
      const eventId = fx.eventId;
      const stateDirC = path.join(ctx.runtime.hostStates, 'C');

      const host1 = new Host({ id: 'C-host-1', scenario: 'C', stateDir: stateDirC, faultEventId: eventId, expectedState: emptyInitialHostState() });
      sc.hostIds.push(host1.id); ctx.hosts.push(host1);
      await host1.start();
      const h1start = await hostSnapshot(sc, host1, 'host-start');
      requireCheck(sc, 'C: fault injection is armed in the real host /status for this eventId', h1start.httpStatus.dropAckForNotificationEventId === eventId && h1start.httpStatus.eventCount === 0, { dropAckForNotificationEventId: h1start.httpStatus.dropAckForNotificationEventId, eventCount: h1start.httpStatus.eventCount });
      requireCheck(sc, 'C: fault host started with fresh empty state/effectCount 0', h1start.httpStatus.effectCount === 0 && h1start.httpStatus.totalAttempts === 0, { effectCount: h1start.httpStatus.effectCount, totalAttempts: h1start.httpStatus.totalAttempts });

      const failed = runCli(sc, 'notify-ack-dropped', ['job', 'notify', '--run', fx.runId, '--ledger-root', sc.ledger, '--receiver-cmd', sc.bridgeCmd, '--json']);
      requireCheck(sc, 'C: ack-dropped job notify exits non-zero', failed.exitCode !== 0 && failed.exitCode !== null, { exitCode: failed.exitCode, signal: failed.signal });
      requireCheck(sc, 'C: ack-dropped notify JSON ok=false status=failed', Boolean(failed.json) && failed.json.ok === false && failed.json.status === 'failed', failed.json ? { ok: failed.json.ok, status: failed.json.status } : null);
      requireCheck(sc, 'C: ack-dropped notify returned one failed result for the same eventId', Boolean(failed.json) && Array.isArray(failed.json.results) && failed.json.results.length === 1 && failed.json.results[0].eventId === eventId && failed.json.results[0].status === 'failed', failed.json ? failed.json.results : null);
      requireCheck(sc, 'C: ack-dropped failure detail is a receiver failure', Boolean(failed.json) && typeof failed.json.results[0].detail === 'string' && failed.json.results[0].detail.includes('receiver failed'), failed.json ? failed.json.results[0].detail : null);

      const afterFail = pfSnapshot(sc, 'after-failed', fx.runId);
      const rawFail = sc.rawSnapshots['after-failed'];
      const outboxFail = outboxRecordFor(rawFail, eventId);
      requireCheck(sc, 'C failed: notification in_flight and outboxPending true', afterFail.notifications.length === 1 && afterFail.notifications[0].eventId === eventId && afterFail.notifications[0].state === 'in_flight' && afterFail.notifications[0].outboxPending === true, afterFail.notifications);
      requireCheck(sc, 'C failed: PF deliveries=1 acks=0 acksEffective=0 terminalNotifications=1', afterFail.counts.outboxDeliveries === 1 && afterFail.journal.acksEffective === 0 && afterFail.counts.acks === 0 && afterFail.counts.terminalNotifications === 1, { counts: afterFail.counts, acksEffective: afterFail.journal.acksEffective });
      requireCheck(sc, 'C failed: journal.outboxPending still holds the original eventId', afterFail.journal.outboxPending.length === 1 && afterFail.journal.outboxPending[0] === eventId, afterFail.journal.outboxPending);
      requireCheck(sc, 'C failed: raw ack lines = 0 for eventId', ackLinesFor(rawFail, eventId).all.length === 0, ackLinesFor(rawFail, eventId).all.length);
      requireCheck(sc, 'C failed: outbox record in_flight with 1 delivery', Boolean(outboxFail) && outboxFail.status === 'in_flight' && outboxFail.deliveries.length === 1, outboxFail ? { status: outboxFail.status, deliveries: outboxFail.deliveries } : null);
      requireCheck(sc, 'C failed: transport log is in_flight then failed', JSON.stringify(deliveryAttemptRowsFor(rawFail, eventId).map((d) => d.status)) === JSON.stringify(['in_flight', 'failed']), deliveryAttemptRowsFor(rawFail, eventId).map((d) => d.status));

      const hfail = await hostSnapshot(sc, host1, 'host-after-failed');
      const hs1 = hfail.httpStatus;
      const he1 = hostEvent(hfail, eventId);
      requireCheck(sc, 'C failed host: exactly 1 receipt, 1 unique effect, 1 attempt, 1 dropped ACK, 0 dedupe ACKs', hs1.eventCount === 1 && hs1.uniqueEventIds === 1 && hs1.effectCount === 1 && hs1.totalAttempts === 1 && hs1.droppedAckCount === 1 && hs1.dedupeAckCount === 0, { eventCount: hs1.eventCount, effectCount: hs1.effectCount, totalAttempts: hs1.totalAttempts, droppedAckCount: hs1.droppedAckCount, dedupeAckCount: hs1.dedupeAckCount });
      requireCheck(sc, 'C failed host: event attempts=1 droppedAcks=1 dedupeAcks=0 and one effect effectId=effect-<id>', Boolean(he1.event) && he1.event.attempts === 1 && he1.event.droppedAcks === 1 && he1.event.dedupeAcks === 0 && he1.effects.length === 1 && he1.effects[0].effectId === 'effect-' + eventId, he1.event ? { attempts: he1.event.attempts, droppedAcks: he1.event.droppedAcks, dedupeAcks: he1.event.dedupeAcks, effects: he1.effects } : null);
      requireCheck(sc, 'C failed host: disk inbox has 1 event and effects.jsonl has 1 line', hfail.disk.eventCount === 1 && hfail.disk.effectCount === 1 && hfail.disk.inbox.events[0].notificationEventId === eventId, { inbox: hfail.disk.eventCount, effects: hfail.disk.effectCount });
      requireCheck(sc, 'C failed host: plugin stdout shows ack_dropped_after_persist for eventId', host1.stdoutLines.some((l) => l.includes('ack_dropped_after_persist') && l.includes(eventId)), host1.stdoutLines.filter((l) => l.includes('pf-c7-notify')));
      const firstEffectCreatedAt = he1.effects[0] ? he1.effects[0].createdAt : null;
      const firstReceivedAt = he1.event ? he1.event.firstReceivedAt : null;

      const stop1 = await host1.stop('C: stop after durable receipt/effect and dropped ACK');
      assertStopNormal(sc, 'C-host-1 stop', host1, stop1);
      const hstop = await hostSnapshot(sc, host1, 'host-after-stop-disk', { http: false });
      requireCheck(sc, 'C: host disk still has 1 receipt and 1 effect after normal stop', hstop.disk.eventCount === 1 && hstop.disk.effectCount === 1, { inbox: hstop.disk.eventCount, effects: hstop.disk.effectCount });

      const host2 = new Host({ id: 'C-host-2', scenario: 'C', stateDir: stateDirC, faultEventId: eventId, expectedState: { eventCount: 1, effectCount: 1, totalAttempts: 1, dedupeAckCount: 0, droppedAckCount: 1 } });
      sc.hostIds.push(host2.id); ctx.hosts.push(host2);
      await host2.start();
      const h2start = await hostSnapshot(sc, host2, 'host2-start');
      const heRestart = hostEvent(h2start, eventId);
      requireCheck(sc, 'C restarted host: persisted state reloaded (1 event, 1 effect, attempts 1, dropped 1, dedupe 0)', h2start.httpStatus.eventCount === 1 && h2start.httpStatus.effectCount === 1 && h2start.httpStatus.totalAttempts === 1 && h2start.httpStatus.droppedAckCount === 1 && h2start.httpStatus.dedupeAckCount === 0, { eventCount: h2start.httpStatus.eventCount, effectCount: h2start.httpStatus.effectCount, totalAttempts: h2start.httpStatus.totalAttempts, droppedAckCount: h2start.httpStatus.droppedAckCount, dedupeAckCount: h2start.httpStatus.dedupeAckCount });
      requireCheck(sc, 'C restarted host: firstReceivedAt/effect createdAt unchanged across restart', Boolean(heRestart.event) && heRestart.event.firstReceivedAt === firstReceivedAt && heRestart.effects[0].createdAt === firstEffectCreatedAt, { firstReceivedAt, restartFirstReceivedAt: heRestart.event ? heRestart.event.firstReceivedAt : null, firstEffectCreatedAt, restartEffectCreatedAt: heRestart.effects[0] ? heRestart.effects[0].createdAt : null });

      const retry = runCli(sc, 'notify-retry-after-restart', ['job', 'notify', '--run', fx.runId, '--ledger-root', sc.ledger, '--receiver-cmd', sc.bridgeCmd, '--json']);
      requireCheck(sc, 'C: retry after same-stateDir host restart exits 0', retry.exitCode === 0, { exitCode: retry.exitCode, stderr: retry.stderr.slice(0, 300) });
      requireCheck(sc, 'C: retry notify JSON ok=true status=acked', Boolean(retry.json) && retry.json.ok === true && retry.json.status === 'acked', retry.json ? { ok: retry.json.ok, status: retry.json.status, results: retry.json.results } : null);
      requireCheck(sc, 'C: retry returned one acked result for the original eventId', Boolean(retry.json) && retry.json.results.length === 1 && retry.json.results[0].eventId === eventId && retry.json.results[0].status === 'acked', retry.json ? retry.json.results : null);

      const after = pfSnapshot(sc, 'after-recovered', fx.runId);
      const rawAfter = sc.rawSnapshots['after-recovered'];
      const ackSet = ackLinesFor(rawAfter, eventId);
      const ackLine = ackSet.effective[0] || null;
      requireCheck(sc, 'C recovered: job state still ' + fx.expectedState, after.state === fx.expectedState, after.state);
      requireCheck(sc, 'C recovered: notification acked and outboxPending false', after.notifications.length === 1 && after.notifications[0].eventId === eventId && after.notifications[0].state === 'acked' && after.notifications[0].outboxPending === false, after.notifications);
      requireCheck(sc, 'C recovered: PF deliveries=2 acks=1 acksEffective=1 terminalNotifications=1', after.counts.outboxDeliveries === 2 && after.counts.acks === 1 && after.journal.acksEffective === 1 && after.counts.terminalNotifications === 1, { counts: after.counts, acksEffective: after.journal.acksEffective });
      requireCheck(sc, 'C recovered: journal.outboxPending empty', after.journal.outboxPending.length === 0, after.journal.outboxPending);
      requireCheck(sc, 'C recovered: exactly one raw non-duplicate ACK line for the same eventId', ackSet.all.length === 1 && ackSet.effective.length === 1 && ackSet.duplicates.length === 0 && ackSet.effective[0].notificationEventId === eventId, { all: ackSet.all.length, effective: ackSet.effective.length, duplicates: ackSet.duplicates.length });
      requireCheck(sc, 'C recovered: ack record has 2 deliveries', Boolean(ackLine) && Array.isArray(ackLine.record.deliveries) && ackLine.record.deliveries.length === 2, ackLine ? ackLine.record.deliveries : null);
      requireCheck(sc, 'C recovered: outbox record removed', outboxRecordFor(rawAfter, eventId) === null, outboxRecordFor(rawAfter, eventId) !== null);
      requireCheck(sc, 'C recovered: transport log is in_flight,failed,in_flight,acked', JSON.stringify(deliveryAttemptRowsFor(rawAfter, eventId).map((d) => d.status)) === JSON.stringify(['in_flight', 'failed', 'in_flight', 'acked']), deliveryAttemptRowsFor(rawAfter, eventId).map((d) => d.status));

      const hb = await hostSnapshot(sc, host2, 'host-after-recovered');
      const hs = hb.httpStatus;
      const he = hostEvent(hb, eventId);
      requireCheck(sc, 'C recovered host: attempts 2, dedupe ACK 1, unique event 1, effect 1, dropped 1', hs.totalAttempts === 2 && hs.dedupeAckCount === 1 && hs.eventCount === 1 && hs.uniqueEventIds === 1 && hs.effectCount === 1 && hs.droppedAckCount === 1, { totalAttempts: hs.totalAttempts, dedupeAckCount: hs.dedupeAckCount, eventCount: hs.eventCount, effectCount: hs.effectCount, droppedAckCount: hs.droppedAckCount });
      requireCheck(sc, 'C recovered host: event attempts=2 dedupeAcks=1 droppedAcks=1 and effects length 1', Boolean(he.event) && he.event.attempts === 2 && he.event.dedupeAcks === 1 && he.event.droppedAcks === 1 && he.effects.length === 1 && he.effects[0].effectId === 'effect-' + eventId, he.event ? { attempts: he.event.attempts, dedupeAcks: he.event.dedupeAcks, droppedAcks: he.event.droppedAcks, effects: he.effects } : null);
      requireCheck(sc, 'C recovered host: inbox still has exactly 1 event and effects.jsonl 1 line', hb.disk.eventCount === 1 && hb.disk.effectCount === 1, { inbox: hb.disk.eventCount, effects: hb.disk.effectCount });
      requireCheck(sc, 'C recovered host: firstReceivedAt and effect createdAt unchanged after retry', Boolean(he.event) && he.event.firstReceivedAt === firstReceivedAt && he.effects[0].createdAt === firstEffectCreatedAt, { firstReceivedAt, now: he.event ? he.event.firstReceivedAt : null, firstEffectCreatedAt, nowEffect: he.effects[0] ? he.effects[0].createdAt : null });
      requireCheck(sc, 'C recovered host: plugin stdout shows a dedupe_acked line for eventId', host2.stdoutLines.some((l) => l.includes('dedupe_acked') && l.includes('"dedupe":true') && l.includes(eventId)), host2.stdoutLines.filter((l) => l.includes('pf-c7-notify')));
      requireCheck(sc, 'C recovered: PF ACK receivedAt equals host firstReceivedAt', Boolean(he.event) && ackLine.record.receivedAt === he.event.firstReceivedAt, { ackReceivedAt: ackLine.record.receivedAt, hostFirstReceivedAt: he.event.firstReceivedAt });
      requireCheck(sc, 'C recovered: host payload unchanged vs original outbox payload', Boolean(he.event) && sha256Text(canonicalJson(he.event.message.payload)) === fx.initialPayloadSha256, { expected: fx.initialPayloadSha256, actual: he.event ? sha256Text(canonicalJson(he.event.message.payload)) : null });

      const stop2 = await host2.stop('scenario C complete');
      assertStopNormal(sc, 'C-host-2 stop', host2, stop2);
      sc.hostStop = { hostId: host2.id, pid: host2.pid, port: host2.port, stop: stop2 };
    });
  } finally { currentScenarioForProbes = null; }
}

async function scenarioProbes() {
  const sc = newScenario('probes', '补充直连探针：真实桥在断连时 stdout 为空；重启同 stateDir 返回 dedupe ACK');
  currentScenarioForProbes = sc;
  try {
    return await executeScenario(sc, async () => {
      const probeId = 'pf-c7-direct-probe-disconnect-' + RUN_TAG;
      const message = { notificationEventId: probeId, projectKey: 'pf-c7-direct-probe', runId: 'pf-c7-direct-probe', taskId: 'pf-c7-direct-probe', kind: 'probe', payload: { probe: 'disconnect-after-persist' }, deliveredAt: nowIso() };
      const stateDirD = path.join(ctx.runtime.hostStates, 'probes-D');
      const host1 = new Host({ id: 'D-host-1', scenario: 'probes', stateDir: stateDirD, faultEventId: probeId, expectedState: emptyInitialHostState() });
      sc.hostIds.push(host1.id); ctx.hosts.push(host1);
      await host1.start();
      await hostSnapshot(sc, host1, 'D-host-start');
      const first = runBridgeDirect('disconnect-first-attempt', message);
      sc.negativeProbes.push(first);
      requireCheck(sc, 'probe: first direct bridge call on faulted eventId exits non-zero', first.exitCode !== 0 && first.exitCode !== null, { exitCode: first.exitCode, signal: first.signal });
      requireCheck(sc, 'probe: first direct bridge call emits NO stdout ACK line', first.stdout === '', { stdout: first.stdout, stdoutLineCount: first.stdoutLineCount });
      requireCheck(sc, 'probe: first direct bridge call emits stderr diagnostic and no ACK JSON', first.stderr.length > 0 && first.ack === null, first.stderr.slice(0, 500));
      const hAfter1 = await hostSnapshot(sc, host1, 'D-after-disconnect');
      const hs1 = hAfter1.httpStatus;
      const he1 = hostEvent(hAfter1, probeId);
      requireCheck(sc, 'probe host after disconnect: 1 receipt, 1 effect, 1 attempt, 1 dropped ACK', hs1.eventCount === 1 && hs1.effectCount === 1 && hs1.totalAttempts === 1 && hs1.droppedAckCount === 1 && hs1.dedupeAckCount === 0 && Boolean(he1.event) && he1.event.attempts === 1, { eventCount: hs1.eventCount, effectCount: hs1.effectCount, totalAttempts: hs1.totalAttempts, droppedAckCount: hs1.droppedAckCount });
      requireCheck(sc, 'probe host after disconnect: durable inbox eventId equals probe eventId', Boolean(he1.event) && he1.event.notificationEventId === probeId && he1.effects.length === 1 && he1.effects[0].effectId === 'effect-' + probeId, he1.events || (he1.event ? he1.event.notificationEventId : null));
      const firstReceivedAt = he1.event ? he1.event.firstReceivedAt : null;
      const firstEffectAt = he1.effects[0] ? he1.effects[0].createdAt : null;

      const stop1 = await host1.stop('probes: normal stop after dropped ACK');
      assertStopNormal(sc, 'D-host-1 stop', host1, stop1);

      const host2 = new Host({ id: 'D-host-2', scenario: 'probes', stateDir: stateDirD, faultEventId: probeId, expectedState: { eventCount: 1, effectCount: 1, totalAttempts: 1, dedupeAckCount: 0, droppedAckCount: 1 } });
      sc.hostIds.push(host2.id); ctx.hosts.push(host2);
      await host2.start();
      await hostSnapshot(sc, host2, 'D-host2-start');
      const second = runBridgeDirect('dedupe-after-restart', message);
      requireCheck(sc, 'probe: retry after restart exits 0', second.exitCode === 0, { exitCode: second.exitCode, stderr: second.stderr.slice(0, 300) });
      requireCheck(sc, 'probe: retry emits exactly one stdout ACK line with same eventId and receivedAt', second.stdoutLineCount === 1 && Boolean(second.ack) && second.ack.notificationEventId === probeId && typeof second.ack.receivedAt === 'string' && second.ack.receivedAt.length > 0 && second.stderr === '', { stdoutLineCount: second.stdoutLineCount, ack: second.ack, stderr: second.stderr });
      const hAfter2 = await hostSnapshot(sc, host2, 'D-after-restart-ack');
      const hs2 = hAfter2.httpStatus;
      const he2 = hostEvent(hAfter2, probeId);
      requireCheck(sc, 'probe host after retry: attempts 2, dedupe ACK 1, event 1, effect 1', hs2.totalAttempts === 2 && hs2.dedupeAckCount === 1 && hs2.eventCount === 1 && hs2.effectCount === 1 && hs2.droppedAckCount === 1 && Boolean(he2.event) && he2.event.attempts === 2 && he2.event.dedupeAcks === 1, { totalAttempts: hs2.totalAttempts, dedupeAckCount: hs2.dedupeAckCount, eventCount: hs2.eventCount, effectCount: hs2.effectCount });
      requireCheck(sc, 'probe host after retry: effect createdAt/firstReceivedAt unchanged, ACK receivedAt equals firstReceivedAt', Boolean(he2.event) && he2.effects.length === 1 && he2.effects[0].createdAt === firstEffectAt && he2.event.firstReceivedAt === firstReceivedAt && second.ack.receivedAt === firstReceivedAt, { firstReceivedAt, ackReceivedAt: second.ack ? second.ack.receivedAt : null, firstEffectAt, effectAt: he2.effects[0] ? he2.effects[0].createdAt : null });
      const stop2 = await host2.stop('probes complete');
      assertStopNormal(sc, 'D-host-2 stop', host2, stop2);
      sc.hostStop = { hostId: host2.id, pid: host2.pid, port: host2.port, stop: stop2 };
    });
  } finally { currentScenarioForProbes = null; }
}

function finalizeScenario(sc) {
  if (!fs.existsSync(sc.ledger)) return;
  try { sc.rawAtEnd = readPfRaw(sc); writeJsonFile(path.join(sc.evDir, 'pf-raw-at-end.json'), sc.rawAtEnd); } catch (err) { sc.rawAtEndError = String(err); }
  const raw = sc.rawAtEnd;
  if (raw) {
    const pfDir = path.join(sc.evDir, 'pf-files');
    fs.mkdirSync(pfDir, { recursive: true });
    for (const proj of raw.projectDirs) {
      for (const rel of ['events.jsonl', 'acks.jsonl', 'dsh-transport/deliveries.jsonl', 'projections/runs.json']) {
        const from = path.join(proj, rel);
        if (fs.existsSync(from)) {
          const to = path.join(pfDir, rel.replace(/\//g, '__'));
          fs.copyFileSync(from, to);
        }
      }
    }
    // exact copy of the complete ledger, including the outbox and run attempts
    try { fs.cpSync(sc.ledger, path.join(sc.evDir, 'ledger'), { recursive: true, force: true }); } catch (err) { sc.ledgerCopyError = String(err); }
  }
  const taskDir = path.join(sc.repo, 'docs', 'engineering', 'tasks');
  if (fs.existsSync(taskDir)) {
    const dst = path.join(sc.evDir, 'fixture-task-files');
    fs.mkdirSync(dst, { recursive: true });
    for (const f of fs.readdirSync(taskDir)) {
      if (f.endsWith('.task.json') || f.endsWith('.md')) {
        try { fs.copyFileSync(path.join(taskDir, f), path.join(dst, f)); } catch { /* ignore */ }
      }
    }
  }
  for (const f of ['.flow.json']) {
    const from = path.join(sc.repo, f);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(sc.evDir, 'fixture-' + f));
  }
  writeCliArtifacts(sc);
  writeJsonFile(path.join(sc.evDir, 'scenario.json'), JSON.parse(sanitizeText(JSON.stringify(sc))));
  writeJsonFile(path.join(EVID_DIR, 'scenarios', sc.name + '.summary.json'), JSON.parse(sanitizeText(JSON.stringify(summarizeScenario(sc)))));
}

async function executeScenario(sc, fn) {
  ctx.scenarios[sc.name] = sc;
  ctx.scenarioOrder.push(sc.name);
  try {
    sc.status = 'running';
    prepareScenario(sc);
    await fn(sc);
    const failed = sc.checks.filter((c) => !c.passed);
    if (failed.length > 0) throw new HarnessError('checks failed: ' + failed.map((c) => c.name).join(' | '));
    sc.status = 'all_checks_passed';
  } catch (err) {
    sc.status = 'failed';
    sc.error = sanitizeText(err && err.stack ? err.stack : String(err));
    ctx.fatal = ctx.fatal || { scope: sc.name, message: sanitizeText(err && err.message ? err.message : String(err)) };
  } finally {
    for (const h of ctx.hosts.filter((h) => h.scenario === sc.name)) {
      if (h.active) {
        try { await h.stop('scenario cleanup'); } catch (e) { sc.cleanupErrors.push(sanitizeText(String(e))); }
      }
    }
    sc.finishedAt = sc.finishedAt || nowIso();
    try { finalizeScenario(sc); } catch (e) { sc.finalizeError = sanitizeText(e && e.stack ? e.stack : String(e)); ctx.fatal = ctx.fatal || { scope: 'finalize-' + sc.name, message: sc.finalizeError }; }
  }
  if (sc.status !== 'all_checks_passed') throw new HarnessError('SCENARIO_' + sc.name + '_FAILED');
  return sc;
}

function writeCliArtifacts(sc) {
  const dir = path.join(sc.evDir, 'cli');
  fs.mkdirSync(dir, { recursive: true });
  const index = [];
  sc.cli.forEach((c, i) => {
    const seq = String(i + 1).padStart(2, '0');
    const base = seq + '-' + safeName(c.label);
    fs.writeFileSync(path.join(dir, base + '.stdout.txt'), sanitizeText(c.stdout || ''));
    fs.writeFileSync(path.join(dir, base + '.stderr.txt'), sanitizeText(c.stderr || ''));
    const meta = { seq: i + 1, label: c.label, at: c.at, durationMs: c.durationMs, cwd: c.cwd, argv: c.argv, envSummary: c.envSummary, exitCode: c.exitCode, signal: c.signal, timedOut: c.timedOut, error: c.error, json: c.json };
    writeJsonFile(path.join(dir, base + '.meta.json'), JSON.parse(sanitizeText(JSON.stringify(meta))));
    index.push({ seq: i + 1, label: c.label, exitCode: c.exitCode, signal: c.signal, timedOut: c.timedOut, stdoutFile: base + '.stdout.txt', stderrFile: base + '.stderr.txt', metaFile: base + '.meta.json' });
  });
  writeJsonFile(path.join(dir, 'index.json'), index);
}

function pickAckLine(a) {
  return {
    notificationEventId: a.notificationEventId ?? null, projectKey: a.projectKey ?? null,
    receivedAt: a.receivedAt ?? null, ackedAt: a.ackedAt ?? null, duplicate: a.duplicate ?? null,
    recordDeliveries: a.record && Array.isArray(a.record.deliveries) ? a.record.deliveries.map((d) => ({ seq: d.seq ?? null, deliveredAt: d.deliveredAt ?? null, ackReturned: d.ackReturned ?? null })) : null,
    recordReceivedAt: a.record ? (a.record.receivedAt ?? null) : null,
  };
}

function pickDeliveryRow(d) {
  const out = {};
  for (const k of ['at', 'notificationEventId', 'status', 'via', 'deliveries', 'receivedAt', 'detail', 'error', 'duplicate']) {
    if (Object.prototype.hasOwnProperty.call(d, k)) out[k] = d[k];
  }
  return out;
}

function snapshotDigest(st, raw) {
  if (!st) return null;
  const r = raw || {};
  return {
    ok: st.ok ?? null, state: st.state ?? null, stateVersion: st.stateVersion ?? null, runId: st.runId ?? null, taskId: st.taskId ?? null, projectKey: st.projectKey ?? null,
    counts: st.counts ?? null, delivery: st.delivery ?? null, notifications: st.notifications ?? null,
    journal: st.journal ? { events: st.journal.events ?? null, acksEffective: st.journal.acksEffective ?? null, outboxPending: st.journal.outboxPending ?? null, ledgerRoot: st.journal.ledgerRoot ?? null } : null,
    activePolls: st.activePolls ?? null,
    raw: {
      projectDirCount: Array.isArray(r.projectDirs) ? r.projectDirs.length : null,
      eventCount: r.eventCount ?? null,
      outboxRecords: (r.outboxRecords || []).map((o) => ({ notificationEventId: o.notificationEventId ?? null, kind: o.kind ?? null, status: o.status ?? null, deliveries: o.deliveries ?? null })),
      ackLines: (r.acks || []).map(pickAckLine),
      ackRawLineCount: Array.isArray(r.ackRawLines) ? r.ackRawLines.length : null,
      deliveries: (r.deliveries || []).map(pickDeliveryRow),
      deliveryRawLineCount: Array.isArray(r.deliveryRawLines) ? r.deliveryRawLines.length : null,
    },
  };
}

function eventDigest(e) {
  if (!e) return null;
  const msg = e.message || null;
  return {
    notificationEventId: e.notificationEventId ?? null, firstReceivedAt: e.firstReceivedAt ?? null, lastReceivedAt: e.lastReceivedAt ?? null, lastAcknowledgedAt: e.lastAcknowledgedAt ?? null,
    attempts: e.attempts ?? null, dedupeAcks: e.dedupeAcks ?? null, droppedAcks: e.droppedAcks ?? null, effectId: e.effectId ?? null, payloadSha256: e.payloadSha256 ?? null,
    message: msg ? { notificationEventId: msg.notificationEventId ?? null, runId: msg.runId ?? null, taskId: msg.taskId ?? null, kind: msg.kind ?? null, deliveredAt: msg.deliveredAt ?? null, payloadSha256: msg.payload && typeof msg.payload === 'object' ? sha256Text(canonicalJson(msg.payload)) : null } : null,
  };
}

function summarizeHostSnapshot(b) {
  const st = b.httpStatus || null;
  return {
    label: b.label, capturedAt: b.capturedAt, hostId: b.hostId, hostPid: b.hostPid, port: b.port, faultEventId: b.faultEventId || null,
    status: st ? { ok: st.ok, plugin: st.plugin, pid: st.pid, loadedAt: st.loadedAt ?? null, dropAckForNotificationEventId: st.dropAckForNotificationEventId ?? null, eventCount: st.eventCount, uniqueEventIds: st.uniqueEventIds, effectCount: st.effectCount, totalAttempts: st.totalAttempts, dedupeAckCount: st.dedupeAckCount, droppedAckCount: st.droppedAckCount, events: (st.events || []).map(eventDigest) } : null,
    disk: { eventCount: b.disk.eventCount, effectCount: b.disk.effectCount, inboxExists: b.disk.inboxExists, effectsExists: b.disk.effectsExists, inboxSha256: b.disk.inboxSha256, effectsSha256: b.disk.effectsSha256, events: ((b.disk.inbox && b.disk.inbox.events) || []).map(eventDigest), effects: b.disk.effects || [] },
  };
}

function summarizeHostMeta(id) {
  const f = path.join(EVID_DIR, 'hosts', id + '.json');
  if (!fs.existsSync(f)) return { id, missing: true };
  const m = readJsonFile(f);
  const s = m.statusAtReady || null;
  return {
    id: m.id, scenario: m.scenario, plugin: m.plugin, stateDir: m.stateDir, faultEventId: m.faultEventId || null, expectedState: m.expectedState || null,
    profile: m.profile, dshHome: m.dshHome, home: m.home, agentsHome: m.agentsHome, cwd: m.cwd, command: m.command, patchFile: m.patchFile, patchEvidence: m.patchEvidence, endpointEvidence: m.endpointEvidence,
    envKeys: m.env ? Object.keys(m.env).sort() : [], startedAt: m.startedAt, endedAt: m.endedAt, pid: m.pid, ppid: m.ppid ?? null, port: m.port, origin: m.origin, readyLineNumber: m.readyLineNumber, readyLineRedacted: m.readyLineRedacted, readyElapsedMs: m.readyElapsedMs ?? null,
    endpointFile: m.endpointFile, stdoutLog: m.stdoutLog, stderrLog: m.stderrLog, stdoutLineCount: m.stdoutLineCount, stderrLineCount: m.stderrLineCount,
    statusAtReady: s ? { ok: s.ok, plugin: s.plugin, pid: s.pid, loadedAt: s.loadedAt ?? null, stateDir: s.stateDir, dshHome: s.dshHome, home: s.home, agentsHome: s.agentsHome ?? null, dropAckForNotificationEventId: s.dropAckForNotificationEventId ?? null, eventCount: s.eventCount, uniqueEventIds: s.uniqueEventIds, effectCount: s.effectCount, totalAttempts: s.totalAttempts, dedupeAckCount: s.dedupeAckCount, droppedAckCount: s.droppedAckCount } : null,
    processAtStart: m.processAtStart ? { capturedAt: m.processAtStart.capturedAt, signalZero: m.processAtStart.signalZero, ps: m.processAtStart.ps, psFull: m.processAtStart.psFull, lsofTcp: m.processAtStart.lsofTcp ? { addresses: m.processAtStart.lsofTcp.addresses, loopbackOnly: m.processAtStart.lsofTcp.loopbackOnly, onlyTcp: m.processAtStart.lsofTcp.onlyTcp, lines: m.processAtStart.lsofTcp.lines } : null } : null,
    stop: m.stop ? { reason: m.stop.reason, at: m.stop.at, elapsedMs: m.stop.elapsedMs, signal: m.stop.signal, signalSent: m.stop.signalSent, forcedKill: m.stop.forcedKill, exit: m.stop.exit, portClosed: m.stop.portClosed, signalZeroAfter: m.stop.signalZeroAfter, psAfter: m.stop.psAfter, lsofBeforeStop: m.stop.lsofBeforeStop ? { addresses: m.stop.lsofBeforeStop.addresses, loopbackOnly: m.stop.lsofBeforeStop.loopbackOnly, onlyTcp: m.stop.lsofBeforeStop.onlyTcp } : null, lsofAfterListening: m.stop.lsofAfterListening } : null,
    startError: m.startError || null, errors: m.errors || [],
  };
}

function summarizeScenario(sc) {
  const failed = sc.checks.filter((c) => !c.passed);
  return {
    name: sc.name, title: sc.title, status: sc.status, error: sc.error, startedAt: sc.startedAt, finishedAt: sc.finishedAt || null,
    checkCounts: { total: sc.checks.length, passed: sc.checks.length - failed.length, failed: failed.length },
    checks: sc.checks,
    cli: sc.cli.map((c) => ({ label: c.label, exitCode: c.exitCode, signal: c.signal, timedOut: c.timedOut, ok: c.json ? (c.json.ok ?? null) : null, status: c.json ? (c.json.status ?? null) : null, state: c.json ? (c.json.state ?? null) : null, results: c.json && Array.isArray(c.json.results) ? c.json.results.map((r) => ({ eventId: r.eventId ?? null, status: r.status ?? null, detail: r.detail ?? null })) : null })),
    fixtures: sc.fixtures.map((fx) => ({ key: fx.key, kind: fx.kind, expectedState: fx.expectedState, executor: fx.executor, taskId: fx.taskId, taskRel: fx.taskRel, taskFileSha256: fx.taskFileSha256, runId: fx.runId, jobId: fx.jobId, executorPid: fx.executorPid, executorCommand: fx.executorCommand, recover: fx.recover, eventId: fx.eventId, initialPayloadSha256: fx.initialPayloadSha256 })),
    snapshots: Object.fromEntries(Object.entries(sc.snapshots).map(([k]) => [k, snapshotDigest(sc.snapshots[k], sc.rawSnapshots[k])])),
    hosts: sc.hostIds.map(summarizeHostMeta),
    hostSnapshots: Object.fromEntries(Object.entries(sc.hostSnapshots).map(([k, b]) => [k, summarizeHostSnapshot(b)])),
    probes: sc.probes, negativeProbes: sc.negativeProbes, hostStop: sc.hostStop || null,
    evidenceDirs: { scenarioJson: 'scenario.json', snapshots: 'snapshots/', hostSnapshots: 'host-snapshots/', cli: 'cli/', pfFiles: 'pf-files/', ledger: 'ledger/' },
  };
}

function checksSummary() {
  const failed = ctx.checks.filter((c) => !c.passed);
  return { total: ctx.checks.length, passed: ctx.checks.length - failed.length, failed: failed.length, failedNames: failed.map((c) => c.scope + ': ' + c.name), failedEntries: failed };
}

async function performPostflight() {
  const pf = gitState(PF_REPO); const main = gitState(MAIN_REPO); const pre = ctx.preflight || {};
  const sharedAfter = sharedFingerprint(); const hashesEnd = harnessCodeHashes(); const sourceKeyFileHashesEnd = sourceKeyHashes();
  const sharedBefore = pre.sharedBefore || null;
  const dshSame = Boolean(sharedBefore) && JSON.stringify({ dsh: sharedAfter.dsh, dshProfiles: sharedAfter.dshProfiles }) === JSON.stringify({ dsh: sharedBefore.dsh, dshProfiles: sharedBefore.dshProfiles });
  const grokSame = Boolean(sharedBefore) && JSON.stringify(sharedAfter.grok) === JSON.stringify(sharedBefore.grok);
  const sharedSame = dshSame && grokSame;
  const grokWriterProbeAfter = probeSharedGrokWriters();
  const grokWriterPidsBefore = new Set(((pre.sharedGrokWritersBefore && pre.sharedGrokWritersBefore.writers) || []).map((w) => w.pid + '|' + (w.command || '')));
  const persistentGrokWriters = (grokWriterProbeAfter.writers || []).filter((w) => grokWriterPidsBefore.has(w.pid + '|' + (w.command || '')));
  const grokDriftExplained = !grokSame && persistentGrokWriters.length > 0;
  if (grokDriftExplained) {
    ctx.warnings.push({
      kind: 'shared-grok-external-writer',
      message: '共享 ~/.grok 指纹在运行期间发生变化，同时运行前与运行后都存在同一个已打开 ~/.grok 文件的外部 grok 进程；不能把该目录视为字节不变，也不能将其归因于 harness。共享 ~/.dsh 指纹未变。',
      grokUnchanged: false, dshUnchanged: dshSame, persistentWriters: persistentGrokWriters,
    });
  }
  const harnessSame = JSON.stringify(hashesEnd) === JSON.stringify(pre.harnessHashesBefore || null);
  const sourceKeysSame = JSON.stringify(sourceKeyFileHashesEnd) === JSON.stringify((pre.source && pre.source.keyFileHashes) || null);
  const mainStatusMatches = JSON.stringify(main.statusLines) === JSON.stringify(['?? HANDOFF.md']);
  const checks = [
    { name: 'pf source HEAD remains expected', passed: pf.head === PF_EXPECTED_HEAD, detail: { head: pf.head } },
    { name: 'pf source branch remains expected', passed: pf.branch === 'layout/pf-dsh-ack-01-setup', detail: pf.branch },
    { name: 'pf source worktree remains clean', passed: pf.clean, detail: pf.statusLines },
    { name: 'pf key source files unchanged during run', passed: sourceKeysSame, detail: { unchanged: sourceKeysSame } },
    { name: 'main repo HEAD remains expected', passed: main.head === MAIN_EXPECTED_HEAD, detail: { head: main.head } },
    { name: 'main repo status remains only ?? HANDOFF.md', passed: mainStatusMatches, detail: main.statusLines },
    { name: 'shared ~/.dsh fingerprints unchanged', passed: dshSame, detail: { unchanged: dshSame } },
    { name: 'shared ~/.grok unchanged, or concurrent external writer explains observed drift', passed: grokSame || grokDriftExplained, detail: { grokUnchanged: grokSame, dshUnchanged: dshSame, driftExplainedByPersistentExternalWriter: grokDriftExplained, writersBefore: (pre.sharedGrokWritersBefore && pre.sharedGrokWritersBefore.writers) || [], writersAfter: grokWriterProbeAfter.writers || [] } },
    { name: 'harness code hashes unchanged during run', passed: harnessSame, detail: { unchanged: harnessSame } },
  ];
  const hostResidual = [];
  for (const h of ctx.hosts) {
    const sigZero = h.pid ? signalZeroInfo(h.pid) : null; const alive = sigZero ? sigZero.alive : null; const psProbe = h.pid ? psInfo(h.pid) : null;
    let portClosed = null; let listening = null;
    if (h.port) { portClosed = await waitPortClosed(h.port, 1500); listening = (lsofListeningPort(h.port).lines || []).filter((l) => l.includes('(LISTEN)')); }
    hostResidual.push({ id: h.id, pid: h.pid || null, port: h.port || null, active: Boolean(h.active), alive, signalZero: sigZero, portClosed, listening, psProbeError: psProbe ? psProbe.error : null });
    checks.push({ name: h.id + ': host not active and process not alive', passed: !h.active && (h.pid ? alive === false : true), detail: { pid: h.pid || null, active: Boolean(h.active), alive } });
    checks.push({ name: h.id + ': port closed and no LISTEN after run', passed: h.port ? (portClosed === true && listening.length === 0) : true, detail: { port: h.port || null, portClosed, listening } });
  }
  for (const c of checks) recordCheck('postflight', c.name, c.passed, c.detail);
  const ok = checks.every((c) => c.passed);
  const post = { capturedAt: nowIso(), source: { ...pf, keyFileHashes: sourceKeyFileHashesEnd }, main, sharedAfter, sharedUnchanged: sharedSame, sharedDshUnchanged: dshSame, sharedGrokUnchanged: grokSame, sharedGrokDriftExplained: grokDriftExplained, sharedGrokWritersAfter: grokWriterProbeAfter, harnessHashesEnd: hashesEnd, harnessHashesUnchanged: harnessSame, sourceKeyFileHashesUnchanged: sourceKeysSame, hosts: hostResidual, checks, warnings: ctx.warnings.slice(), ok };
  ctx.postflight = post;
  if (!ok && !ctx.fatal) ctx.fatal = { scope: 'postflight', message: 'postflight checks failed: ' + checks.filter((c) => !c.passed).map((c) => c.name).join(' | ') };
  return post;
}

function scrubWorkRuntime() {
  const scrubbedFiles = [];
  const rt = ctx.runtime;
  if (rt) {
    if (fs.existsSync(ENDPOINT_PATH)) {
      const ep = readJsonFile(ENDPOINT_PATH);
      if (ep && typeof ep.token === 'string') { ep.token = '[REDACTED_SCRUBBED]'; ep.tokenScrubbed = true; fs.writeFileSync(ENDPOINT_PATH, JSON.stringify(ep) + '\n', { mode: 0o600 }); scrubbedFiles.push(path.relative(HARNESS_ROOT, ENDPOINT_PATH)); }
    }
    if (fs.existsSync(rt.patches)) {
      for (const f of fs.readdirSync(rt.patches)) {
        if (!f.endsWith('.yml') && !f.endsWith('.yaml')) continue;
        const full = path.join(rt.patches, f); const txt = fs.readFileSync(full, 'utf8');
        const red = txt.replace(/^(\s*token:\s*).*$/mg, '$1"[REDACTED_SCRUBBED]"');
        if (red !== txt) { fs.writeFileSync(full, red, { mode: 0o600 }); scrubbedFiles.push(path.relative(HARNESS_ROOT, full)); }
      }
    }
  }
  const hits = []; let filesScanned = 0;
  const dshSelfDir = rt ? rt.dsh : null;
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (dshSelfDir && (full === dshSelfDir || full.startsWith(dshSelfDir + path.sep))) continue;
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        filesScanned += 1;
        const txt = fs.readFileSync(full, 'latin1');
        for (const s of ctx.secrets) if (s && txt.includes(s)) hits.push({ file: path.relative(WORK_DIR, full) });
      }
    }
  };
  walk(WORK_DIR);
  return { scrubbedFiles, scrubbedAt: nowIso(), filesScannedOutsideDshSelfDir: filesScanned, remainingSecretHits: hits, skippedDirs: ['runtime/dsh (DSH self-use; not read or copied)'] };
}

function scanEvidenceSecrets(targetDirs) {
  const literalHits = []; const patternHits = []; let filesScanned = 0; let bytes = 0;
  const patterns = [
    { name: 'query-token', re: /[?&]token=(?!\[REDACTED\])([^\s"'&#]+)/gi },
    { name: 'bearer', re: /Bearer\s+(?!\[REDACTED\])([A-Za-z0-9._~+\/-]{16,}=*)/gi },
  ];
  const scanFile = (full) => {
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return;
    const buf = fs.readFileSync(full); filesScanned += 1; bytes += buf.length; const txt = buf.toString('utf8');
    if (literalHits.some((h) => h.file === path.relative(HARNESS_ROOT, full))) return;
    for (const s of ctx.secrets) if (s && txt.includes(s)) { literalHits.push({ file: path.relative(HARNESS_ROOT, full), kind: 'captured-secret-literal' }); break; }
    for (const p of patterns) { p.re.lastIndex = 0; if (p.re.test(txt)) patternHits.push({ file: path.relative(HARNESS_ROOT, full), pattern: p.name }); }
  };
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) { if (dir === EVID_DIR && ent.name === 'harness') continue; walk(full); } else if (ent.isFile()) scanFile(full);
    }
  };
  for (const d of targetDirs) { if (fs.existsSync(d) && fs.statSync(d).isDirectory()) walk(d); else scanFile(d); }
  return { capturedAt: nowIso(), filesScanned, bytes, secretsCompared: ctx.secrets.size, literalHits, patternHits, pass: literalHits.length === 0 && patternHits.length === 0, method: 'compare every captured test/launch token literal and scan query-token/Bearer patterns in evidence files' };
}

function copyHarnessEvidence() {
  const dir = path.join(EVID_DIR, 'harness'); fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const f of fs.readdirSync(HARNESS_ROOT)) {
    const full = path.join(HARNESS_ROOT, f);
    if (f.endsWith('.mjs') && fs.statSync(full).isFile()) { fs.copyFileSync(full, path.join(dir, f)); files.push({ name: f, sha256: sha256File(full) }); }
  }
  writeJsonFile(path.join(dir, 'MANIFEST.json'), { copiedAt: nowIso(), files });
  return files;
}

function orDash(v) {
  if (v === undefined || v === null) return '-';
  if (Array.isArray(v)) return v.length ? v.join(', ') : '[]';
  return String(v);
}
function escCell(v) {
  const s = v === undefined || v === null ? '-' : (Array.isArray(v) ? (v.length ? v.join(', ') : '[]') : String(v));
  return s.split('|').join('/').split(String.fromCharCode(10)).join(' ');
}
function mdRow(cells) { return '| ' + cells.map(escCell).join(' | ') + ' |'; }
function mdTable(headers, rows) { return [mdRow(headers), mdRow(headers.map(() => '---'))].concat(rows.map(mdRow)).join('\n'); }

function buildReport(result, ctx) {
  const L = []; const P = (s) => L.push(s);
  const S = Object.fromEntries(result.scenarios.map((s) => [s.name, s]));
  const getSnap = (sc, label) => sc && sc.snapshots ? sc.snapshots[label] : null;
  const nf = (snap) => snap && Array.isArray(snap.notifications) && snap.notifications[0] ? snap.notifications[0] : null;
  const ackEff = (snap, eventId) => ((snap && snap.raw && snap.raw.ackLines) || []).find((a) => a.notificationEventId === eventId && a.duplicate === false) || null;
  const ackAll = (snap, eventId) => ((snap && snap.raw && snap.raw.ackLines) || []).filter((a) => a.notificationEventId === eventId);
  const drows = (snap, eventId) => ((snap && snap.raw && snap.raw.deliveries) || []).filter((d) => d.notificationEventId === eventId);
  const hEvent = (bundle, eventId) => { const evs = (bundle && bundle.disk && bundle.disk.events) || []; return evs.find((e) => e.notificationEventId === eventId) || null; };
  const hEffect = (bundle, eventId) => { const effs = (bundle && bundle.disk && bundle.disk.effects) || []; return effs.find((e) => e.notificationEventId === eventId) || null; };
  const rel = (p) => p && p.startsWith(HARNESS_ROOT + '/') ? p.slice(HARNESS_ROOT.length + 1) : p;
  const snapRow = (label, cli, snap) => { const n = nf(snap); return [label, cli ? cli.label : '-', cli ? orDash(cli.exitCode) : '-', cli ? orDash(cli.status) : '-', orDash(snap && snap.state), orDash(n && n.state), orDash(n && n.outboxPending), orDash(snap && snap.counts && snap.counts.outboxDeliveries), orDash(snap && snap.counts && snap.counts.acks), orDash(snap && snap.journal && snap.journal.acksEffective), orDash(snap && snap.counts && snap.counts.terminalNotifications), orDash(snap && snap.journal && snap.journal.outboxPending)]; };
  const f = result.preflight || {}; const post = result.postflight || {};
  P('# PF C7 隔离试验报告：真实 DSH 宿主 + 桥 + 正式 PF CLI');
  P('');
  P('## 结论');
  P('');
  P('- 状态：**' + result.status + '**（ok=' + result.ok + '）。');
  P('- 检查统计：' + result.checks.passed + '/' + result.checks.total + ' 通过，失败 ' + result.checks.failed + '。');
  if (result.checks.failedNames && result.checks.failedNames.length) P('- 失败项：' + result.checks.failedNames.join('；'));
  if (result.warnings && result.warnings.length) for (const w of result.warnings) P('- 环境警告（' + w.kind + '）：' + w.message);
  P('- 范围声明：' + result.disclaimer);
  P('- 场景状态：' + result.scenarios.map((s) => s.name + '=' + s.status + ' (' + s.checkCounts.passed + '/' + s.checkCounts.total + ')').join('；') + '。');
  if (result.errors && result.errors.fatal) P('- 中止/失败细节：' + orDash(result.errors.fatal.message));
  P('');
  P('## 环境与不可变边界');
  P('');
  P('- Run ID：' + result.runId + '（tag=' + result.runTag + '）；' + result.startedAt + ' → ' + result.finishedAt + '，' + result.durationMs + ' ms。');
  P('- Node：' + (f.node ? f.node.whichNode + ' / ' + f.node.versionOutput : '-') + '；未安装依赖、未使用真实模型调用。');
  P('- DSH 可执行文件：' + result.environment.dshExecutable);
  P('- DSH 入口（应用 asar 内）：' + result.environment.dshBin);
  P('- 测试 profile：' + result.environment.profile + '，从 shipped ' + result.environment.profileSource + ' 模板在隔离 DSH_HOME 中创建（非保留名）。');
  P('- 隔离目录：HOME=' + rel(result.environment.runtime && result.environment.runtime.home) + '；DSH_HOME=' + rel(result.environment.runtime && result.environment.runtime.dshHome) + '；DSH_AGENTS_HOME=' + rel(result.environment.runtime && result.environment.runtime.agentsHome) + '；TMPDIR=' + rel(result.environment.runtime && result.environment.runtime.tmp));
  P('- PF 只读源：' + result.source.repo + '；before HEAD=' + orDash(result.source.before && result.source.before.head) + '（branch=' + orDash(result.source.before && result.source.before.branch) + '，clean=' + orDash(result.source.before && result.source.before.clean) + '）；after HEAD=' + orDash(result.source.after && result.source.after.head) + '（clean=' + orDash(result.source.after && result.source.after.clean) + '）。');
  P('- 主仓：' + result.main.repo + '；before HEAD=' + orDash(result.main.before && result.main.before.head) + '；after HEAD=' + orDash(result.main.after && result.main.after.head) + '；after status=' + orDash(result.main.after && result.main.after.statusLines) + '。');
  P('- 共享 ~/.dsh 状态指纹 before==after：' + orDash(result.shared.dshUnchanged) + '；共享 ~/.grok 状态指纹 before==after：' + orDash(result.shared.grokUnchanged) + '（指纹 unchanged=' + orDash(result.shared.unchanged) + '）。');
  const fmtGrokWriters = (probe) => probe && Array.isArray(probe.writers) ? (probe.writers.length ? probe.writers.map((w) => 'pid ' + w.pid + ' command=' + orDash(w.command) + ' openFilesUnderGrok=' + w.files.length).join('; ') : '未观测到') + '（lsof exit=' + orDash(probe.exitCode) + '）' : '未采集';
  P('- 共享 ~/.grok 并发写者只读探测（lsof）：before=' + fmtGrokWriters(result.shared.writersBefore) + '；after=' + fmtGrokWriters(result.shared.writersAfter) + '。');
  if (result.shared.grokDriftExplained) P('- 上述外部写者在运行前后探测中均存在，且 ~/.grok 指纹发生变化；因此只能确认共享 ~/.dsh 未变与 harness 无写入该目录的路径，不能声称共享 ~/.grok 字节不变（也不据此归因）。');
  P('- 运行前 preflight：' + (f.ok ? '通过 ' + ((f.checks || []).length) + ' 项' : '未通过或未完成') + '；运行后 postflight：' + (post.ok ? '通过 ' + ((post.checks || []).length) + ' 项' : '未通过或未完成') + '。');
  P('');
  if (result.harness && result.harness.hashesAtEnd) P(mdTable(['脚本文件', 'sha256'], Object.entries(result.harness.hashesAtEnd).map(([k, v]) => [k, v])));
  P('');
  if (result.source.before && result.source.before.keyFileHashes) { P('PF 关键源文件 SHA-256（运行前后相等=' + orDash(post.sourceKeyFileHashesUnchanged) + '）：'); P(''); P(mdTable(['文件', 'sha256'], Object.entries(result.source.before.keyFileHashes).map(([k, v]) => [k, orDash(v)]))); P(''); }
  const scopeMap = {};
  for (const c of ctx.checks) { const k = c.scope || 'run'; if (!scopeMap[k]) scopeMap[k] = { passed: 0, total: 0 }; scopeMap[k].total += 1; if (c.passed) scopeMap[k].passed += 1; }
  P(mdTable(['检查范围', '通过', '总数'], Object.entries(scopeMap).map(([k, v]) => [k, v.passed, v.total])));
  P('');

  const A = S.A;
  if (A) {
    P('## 场景 A：三张终态通知正常投递（同一台已 ready 的真实宿主）');
    P('');
    P('- 场景状态：' + A.status + '；检查 ' + A.checkCounts.passed + '/' + A.checkCounts.total + '。');
    P('- 三张 fixture 共用同一台 A-host 和同一 PF ledger；每次 job notify 使用同一条 bridge 命令。');
    P('');
    P(mdTable(['fixture', 'kind', 'taskId', 'runId', 'eventId', '期望→最终 state', 'notify exit', 'notify status'], A.fixtures.map((fx) => { const c = A.cli.find((x) => x.label === 'notify-' + fx.key); const s = getSnap(A, 'after-' + fx.key); return [fx.key, fx.kind, fx.taskId, fx.runId, fx.eventId, fx.expectedState + '→' + orDash(s && s.state), c ? orDash(c.exitCode) : '-', c ? orDash(c.status) : '-']; })));
    P('');
    const aCountRows = [];
    for (const fx of A.fixtures) for (const phase of ['before', 'after']) { const s = getSnap(A, phase + '-' + fx.key); const n = nf(s); aCountRows.push([fx.key, phase, orDash(s && s.state), orDash(n && n.state), orDash(n && n.outboxPending), orDash(s && s.counts && s.counts.outboxDeliveries), orDash(s && s.journal && s.journal.acksEffective), orDash(s && s.counts && s.counts.acks), orDash(s && s.counts && s.counts.terminalNotifications), orDash(s && s.journal && s.journal.outboxPending)]); }
    P(mdTable(['fixture', '阶段', 'job state', 'notif.state', 'outboxPending', 'deliveries', 'acksEffective', 'counts.acks', 'terminalNotifications', 'journal.outboxPending'], aCountRows));
    P('');
    const aAckRows = A.fixtures.map((fx) => { const s = getSnap(A, 'after-' + fx.key); const ack = ackEff(s, fx.eventId); const rows = drows(s, fx.eventId); const all = ackAll(s, fx.eventId); const hb = A.hostSnapshots['host-after-' + fx.key]; const ev = hEvent(hb, fx.eventId); const eff = hEffect(hb, fx.eventId); return [fx.key, all.filter((a) => a.duplicate === false).length + ' / 重复 ' + all.filter((a) => a.duplicate === true).length, rows.map((d) => d.status + '@' + d.at).join(' ; '), orDash(ack && ack.recordDeliveries && ack.recordDeliveries[0] && ack.recordDeliveries[0].deliveredAt), orDash(ack && ack.recordReceivedAt), orDash(ack && ack.ackedAt), orDash(ev && ev.message && ev.message.deliveredAt), orDash(ev && ev.firstReceivedAt), orDash(ev && ev.lastAcknowledgedAt), orDash(ev && ev.attempts), orDash(ev && ev.dedupeAcks), eff ? 1 : 0, orDash(ev && ev.effectId)]; });
    P(mdTable(['fixture', 'PF 非重复/重复 ACK 行数', 'PF transport 日志(status@at)', 'PF deliveredAt', 'PF ACK receivedAt', 'PF ackedAt', 'host message.deliveredAt', 'host firstReceivedAt', 'host lastAcknowledgedAt', 'host attempts', 'host dedupeAcks', 'host effects', 'host effectId'], aAckRows));
    P('');
    const hLast = A.hostSnapshots['host-after-AUTH'] && A.hostSnapshots['host-after-AUTH'].status; const hStop = A.hostSnapshots['host-after-stop'];
    P('- 宿主累计（AUTH 后 /status）：eventCount=' + orDash(hLast && hLast.eventCount) + '，effectCount=' + orDash(hLast && hLast.effectCount) + '，totalAttempts=' + orDash(hLast && hLast.totalAttempts) + '，dedupeAckCount=' + orDash(hLast && hLast.dedupeAckCount) + '，droppedAckCount=' + orDash(hLast && hLast.droppedAckCount) + '。');
    P('- 正常停机后宿主磁盘：inbox=' + orDash(hStop && hStop.disk && hStop.disk.eventCount) + ' 条，effects.jsonl=' + orDash(hStop && hStop.disk && hStop.disk.effectCount) + ' 行。');
    P('- PF after 快照断言同时通过：ack 通知有效、outboxPending=false、outbox 记录移除、投递尝试 transport 记录 in_flight→acked；宿主 payload 规范 JSON 哈希与初始 outbox payload 相同，ACK.receivedAt == host.firstReceivedAt。');
    P('- 说明：`job recover` 未提名 receiver 时会向 deliveries.jsonl 追加 `status=blocked` 的闭包行（无接收端命名，保留 pending）。这些闭包行不是一次实际投递尝试。断言使用的尝试序列排除了 blocked 行；上方 transport 列、原始 deliveries.jsonl 副本与快照仍原样保留这些 blocked 行。');
    P('- 所有时间均按各自来源记录（PF ACK 行/transport 日志/宿主收据/宿主日志）；不据此推断 PF 与宿主时钟的严格先后。');
    P('');
  }

  const B = S.B;
  if (B) {
    const fx = B.fixtures[0]; const eventId = fx ? fx.eventId : null;
    P('## 场景 B：宿主不可用 → 恢复；同一 eventId 重试');
    P('');
    P('- 场景状态：' + B.status + '；检查 ' + B.checkCounts.passed + '/' + B.checkCounts.total + '。');
    if (fx) P('- fixture：taskId=' + fx.taskId + '，runId=' + fx.runId + '，eventId=' + fx.eventId + '。');
    P('');
    const cNo = B.cli.find((c) => c.label === 'notify-without-nomination'); const cFailB = B.cli.find((c) => c.label === 'notify-host-down'); const cRetryB = B.cli.find((c) => c.label === 'notify-after-recovery');
    P(mdTable(['阶段', 'CLI 标签', 'exit', 'CLI status', 'job state', 'notif.state', 'outboxPending', 'deliveries', 'counts.acks', 'acksEffective', 'terminalNotifications', 'journal.outboxPending'], [snapRow('初始', null, getSnap(B, 'before-' + (fx ? fx.key : 'B-OK'))), snapRow('无提名 blocked', cNo, getSnap(B, 'no-nomination-blocked')), snapRow('宿主不可用', cFailB, getSnap(B, 'after-failed')), snapRow('恢复后重试', cRetryB, getSnap(B, 'after-recovered'))]));
    P('');
    if (cNo && Array.isArray(cNo.results)) P('- 无提名结果：' + cNo.results.map((r) => 'eventId=' + r.eventId + ',status=' + r.status).join('；') + '；无 delivery，pending 保留。');
    if (cFailB && Array.isArray(cFailB.results)) P('- 宿主不可用失败详情：' + cFailB.results.map((r) => orDash(r.detail)).join('；'));
    if (fx) {
      P('- 失败后 transport 状态：' + drows(getSnap(B, 'after-failed'), eventId).map((d) => d.status).join(' → ') + '；恢复后：' + drows(getSnap(B, 'after-recovered'), eventId).map((d) => d.status).join(' → ') + '。');
      P('- 失败后 PF 原始 ACK 行数：' + ackAll(getSnap(B, 'after-failed'), eventId).length + '；恢复后非重复 ACK=' + ackAll(getSnap(B, 'after-recovered'), eventId).filter((a) => a.duplicate === false).length + '，重复 ACK=' + ackAll(getSnap(B, 'after-recovered'), eventId).filter((a) => a.duplicate === true).length + '；ACK 记录交次数=' + orDash((ackEff(getSnap(B, 'after-recovered'), eventId) || {}).recordDeliveries && (ackEff(getSnap(B, 'after-recovered'), eventId) || {}).recordDeliveries.length) + '。');
      const hbFail = B.hostSnapshots['host-after-failed-disk']; const hbRec = B.hostSnapshots['host-after-recovered']; const ev = hEvent(hbRec, eventId); const ack = ackEff(getSnap(B, 'after-recovered'), eventId);
      P('- 首次失败阶段宿主磁盘无收据/无 effect：inbox=' + orDash(hbFail && hbFail.disk && hbFail.disk.eventCount) + '，effects=' + orDash(hbFail && hbFail.disk && hbFail.disk.effectCount) + '；恢复后宿主 eventCount=' + orDash(hbRec && hbRec.disk && hbRec.disk.eventCount) + '，effectCount=' + orDash(hbRec && hbRec.disk && hbRec.disk.effectCount) + '，totalAttempts=' + orDash(hbRec && hbRec.status && hbRec.status.totalAttempts) + '，dedupeAckCount=' + orDash(hbRec && hbRec.status && hbRec.status.dedupeAckCount) + '。');
      P('- 恢复后宿主 event：attempts=' + orDash(ev && ev.attempts) + '，dedupeAcks=' + orDash(ev && ev.dedupeAcks) + '，firstReceivedAt=' + orDash(ev && ev.firstReceivedAt) + '，lastAcknowledgedAt=' + orDash(ev && ev.lastAcknowledgedAt) + '，effectId=' + orDash(ev && ev.effectId) + '；ACK.receivedAt == host.firstReceivedAt 已核。');
      P('- PF 重试对 outbox payload 的实测变化：初始 payload 只有 notificationEventId/kind；首次 receiver 失败后 PF 增加 lastReceiver（值含 receiver-bridge 命令）。恢复后宿主收据 payload 的规范 JSON 哈希等于重试时（after-failed）outbox payload；与初始 payload 相比仅多 lastReceiver。桥按 stdin 原样送出，未改写 payload。A/C 的宿主首次 payload 仍等于初始 outbox payload。');
      P('');
      P(mdTable(['时间/来源', '值'], [['PF 首次失败 deliveredAt', orDash(ack && ack.recordDeliveries && ack.recordDeliveries[0] && ack.recordDeliveries[0].deliveredAt)], ['PF 成功重试 deliveredAt', orDash(ack && ack.recordDeliveries && ack.recordDeliveries[1] && ack.recordDeliveries[1].deliveredAt)], ['PF ACK receivedAt', orDash(ack && ack.recordReceivedAt)], ['PF ACK ackedAt', orDash(ack && ack.ackedAt)], ['PF transport 日志', drows(getSnap(B, 'after-recovered'), eventId).map((d) => d.status + '@' + d.at).join(' ; ')], ['host message.deliveredAt', orDash(ev && ev.message && ev.message.deliveredAt)], ['host firstReceivedAt', orDash(ev && ev.firstReceivedAt)], ['host lastAcknowledgedAt', orDash(ev && ev.lastAcknowledgedAt)]]));
      P('');
    }
    const down = B.negativeProbes && B.negativeProbes[0];
    if (down) P('- 宿主停机时直连真实桥：exit=' + orDash(down.exitCode) + '，stdout 为空=' + (down.stdout === '') + '（长度 ' + orDash(down.stdout && down.stdout.length) + '），stderr 非空=' + Boolean(down.stderr && down.stderr.length) + '。');
    P('');
  }

  const C = S.C;
  if (C) {
    const fx = C.fixtures[0]; const eventId = fx ? fx.eventId : null;
    P('## 场景 C：持久接收 + effect 后、ACK 前断连 → 同 stateDir 重启去重');
    P('');
    P('- 场景状态：' + C.status + '；检查 ' + C.checkCounts.passed + '/' + C.checkCounts.total + '。');
    if (fx) P('- fixture：taskId=' + fx.taskId + '，runId=' + fx.runId + '，eventId=' + fx.eventId + '。');
    P('');
    const cFailC = C.cli.find((c) => c.label === 'notify-ack-dropped'); const cRetryC = C.cli.find((c) => c.label === 'notify-retry-after-restart');
    P(mdTable(['阶段', 'CLI 标签', 'exit', 'CLI status', 'job state', 'notif.state', 'outboxPending', 'deliveries', 'counts.acks', 'acksEffective', 'terminalNotifications', 'journal.outboxPending'], [snapRow('初始', null, getSnap(C, 'before-' + (fx ? fx.key : 'C-OK'))), snapRow('ACK 前断连后的失败态', cFailC, getSnap(C, 'after-failed')), snapRow('重启后重试', cRetryC, getSnap(C, 'after-recovered'))]));
    P('');
    const cHostRows = [['C-host-1 start', 'host-start', C.hostSnapshots['host-start']], ['C-host-1 ACK 前断连', 'host-after-failed', C.hostSnapshots['host-after-failed']], ['C-host-1 正常停后磁盘', 'host-after-stop-disk', C.hostSnapshots['host-after-stop-disk']], ['C-host-2 重启后初始', 'host2-start', C.hostSnapshots['host2-start']], ['C-host-2 重试后', 'host-after-recovered', C.hostSnapshots['host-after-recovered']]];
    P(mdTable(['宿主快照', 'label', 'inbox', 'effects', 'totalAttempts', 'dedupeAckCount', 'droppedAckCount', 'event.attempts', 'event.dedupeAcks', 'event.droppedAcks', 'firstReceivedAt', 'effect.createdAt', 'effectId'], cHostRows.map(([label, key, b]) => { const ev = hEvent(b, eventId); const ef = hEffect(b, eventId); const st = b && b.status; return [label, key, orDash(b && b.disk && b.disk.eventCount), orDash(b && b.disk && b.disk.effectCount), orDash(st && st.totalAttempts), orDash(st && st.dedupeAckCount), orDash(st && st.droppedAckCount), orDash(ev && ev.attempts), orDash(ev && ev.dedupeAcks), orDash(ev && ev.droppedAcks), orDash(ev && ev.firstReceivedAt), orDash(ef && ef.createdAt), orDash(ev && ev.effectId)]; })));
    P('');
    if (fx) {
      P('- 断连首次尝试 transport：' + drows(getSnap(C, 'after-failed'), eventId).map((d) => d.status).join(' → ') + '；重试后：' + drows(getSnap(C, 'after-recovered'), eventId).map((d) => d.status).join(' → ') + '。');
      const s = getSnap(C, 'after-recovered'); const ack = ackEff(s, eventId); const all = ackAll(s, eventId);
      P('- 恢复后 PF 原始 ACK：非重复=' + all.filter((a) => a.duplicate === false).length + '，重复=' + all.filter((a) => a.duplicate === true).length + '，counts.acks=' + orDash(s && s.counts && s.counts.acks) + '，acksEffective=' + orDash(s && s.journal && s.journal.acksEffective) + '；ACK 记录交次数=' + orDash(ack && ack.recordDeliveries && ack.recordDeliveries.length) + '。');
      const ev = hEvent(C.hostSnapshots['host-after-recovered'], eventId); const ef = hEffect(C.hostSnapshots['host-after-recovered'], eventId);
      P(mdTable(['时间/来源', '值'], [['PF 首次 attempt deliveredAt', orDash(ack && ack.recordDeliveries && ack.recordDeliveries[0] && ack.recordDeliveries[0].deliveredAt)], ['PF 第二次 attempt deliveredAt', orDash(ack && ack.recordDeliveries && ack.recordDeliveries[1] && ack.recordDeliveries[1].deliveredAt)], ['PF ACK receivedAt', orDash(ack && ack.recordReceivedAt)], ['PF ackedAt', orDash(ack && ack.ackedAt)], ['PF transport 日志', drows(s, eventId).map((d) => d.status + '@' + d.at).join(' ; ')], ['host firstReceivedAt', orDash(ev && ev.firstReceivedAt)], ['host lastAcknowledgedAt', orDash(ev && ev.lastAcknowledgedAt)], ['host message.deliveredAt', orDash(ev && ev.message && ev.message.deliveredAt)], ['host effect.createdAt', orDash(ef && ef.createdAt)]]));
      P('');
      P('- 已核不变性：host firstReceivedAt 与 effect.createdAt 在重启、重试前后一致；重试后的 ACK.receivedAt == host.firstReceivedAt；payload 与原始 outbox 一致；inbox 1 条、effects.jsonl 1 行。');
      P('- 宿主 stdout 中已核到 eventId 的 ack_dropped_after_persist 与 dedupe_acked / "dedupe":true 日志（完整行见 hosts/C-host-1.stdout.log 与 C-host-2.stdout.log）。');
    }
    P('');
  }

  const D = S.probes;
  if (D) {
    P('## 补充直连探针 D：真实桥的断连无 ACK 与重启 dedupe ACK');
    P('');
    P('- 场景状态：' + D.status + '；检查 ' + D.checkCounts.passed + '/' + D.checkCounts.total + '。');
    P('');
    P(mdTable(['尝试', 'exit', 'stdout 行数', 'stdout', 'stderr', 'ACK.eventId', 'ACK.receivedAt'], D.probes.map((p) => [p.label, orDash(p.exitCode), orDash(p.stdoutLineCount), p.stdout === '' ? '(empty)' : p.stdout.trim(), String(p.stderr || '').trim(), orDash(p.ack && p.ack.notificationEventId), orDash(p.ack && p.ack.receivedAt)])));
    P('');
    const d1 = D.hostSnapshots['D-after-disconnect'] && D.hostSnapshots['D-after-disconnect'].status; const d2 = D.hostSnapshots['D-after-restart-ack'] && D.hostSnapshots['D-after-restart-ack'].status;
    P('- 断连后宿主 /status：eventCount=' + orDash(d1 && d1.eventCount) + '，effectCount=' + orDash(d1 && d1.effectCount) + '，totalAttempts=' + orDash(d1 && d1.totalAttempts) + '，droppedAckCount=' + orDash(d1 && d1.droppedAckCount) + '；重启去重后：eventCount=' + orDash(d2 && d2.eventCount) + '，effectCount=' + orDash(d2 && d2.effectCount) + '，totalAttempts=' + orDash(d2 && d2.totalAttempts) + '，dedupeAckCount=' + orDash(d2 && d2.dedupeAckCount) + '。');
    P('');
  }

  P('## 负向与安全核验');
  P('');
  const loopChecks = ctx.checks.filter((c) => c.name.includes('loopback')); const modeChecks = ctx.checks.filter((c) => c.name.includes('endpoint file mode is 0600'));
  P('- loopback-only 检查：' + loopChecks.filter((c) => c.passed).length + '/' + loopChecks.length + ' 通过。');
  P('- endpoint 文件权限 0600 检查：' + modeChecks.filter((c) => c.passed).length + '/' + modeChecks.length + ' 通过。');
  P('- 宿主不可用时桥无 stdout ACK（见 B 的 negativeProbes）；ACK 前断连时桥无 stdout ACK（见 D 第一次）；无提名 job notify blocked 保留 pending 且 deliveries=0（见 B）。');
  if (result.secretScan) P('- 证据秘密扫描：pass=' + result.secretScan.pass + '，文件=' + result.secretScan.filesScanned + '，比较捕获 token 数=' + result.secretScan.secretsCompared + '，字面命中=' + result.secretScan.literalHits.length + '，模式命中=' + result.secretScan.patternHits.length + '。');
  if (result.workScrub) P('- 工作目录（不含 DSH 自用目录）清洗：文件=' + (result.workScrub.scrubbedFiles || []).map(rel).join('、') + '；剩余捕获 token 命中=' + ((result.workScrub.remainingSecretHits || []).length) + '；扫描文件数=' + orDash(result.workScrub.filesScannedOutsideDshSelfDir) + '。');
  P('');
  P('## 宿主真实进程与正常停机');
  P('');
  P(mdTable(['host', 'pid', 'ppid', 'port', 'stateDir（相对）', 'DSH_HOME（相对）', 'ready 行号', 'ready ms', '启动时 TCP loopback-only', 'plugin /status', 'ready 行（脱敏）'], result.hosts.map((h) => [h.id, orDash(h.pid), orDash(h.ppid), orDash(h.port), orDash(rel(h.stateDir)), orDash(rel(h.dshHome)), orDash(h.readyLineNumber), orDash(h.readyElapsedMs), orDash(h.processAtStart && h.processAtStart.lsofTcp && h.processAtStart.lsofTcp.loopbackOnly), orDash(h.statusAtReady && h.statusAtReady.plugin), orDash(h.readyLineRedacted)])));
  P('');
  P(mdTable(['host', 'signalSent', 'forcedKill', 'exit.code', 'exit.signal', 'exit.at', 'portClosed', 'kill(pid,0).alive after exit', 'stop 前 TCP loopback-only', 'stop 前地址'], result.hosts.map((h) => { const s = h.stop || {}; return [h.id, orDash(s.signalSent), orDash(s.forcedKill), orDash(s.exit && s.exit.code), orDash(s.exit && s.exit.signal), orDash(s.exit && s.exit.at), orDash(s.portClosed), orDash(s.signalZeroAfter && s.signalZeroAfter.alive), orDash(s.lsofBeforeStop && s.lsofBeforeStop.loopbackOnly), orDash(s.lsofBeforeStop && s.lsofBeforeStop.addresses)]; })));
  P('');
  if (result.postflight && Array.isArray(result.postflight.hosts)) P(mdTable(['postflight host', 'pid', 'port', 'active', 'alive(kill 0)', 'portClosed', 'LISTEN'], result.postflight.hosts.map((h) => [h.id, orDash(h.pid), orDash(h.port), orDash(h.active), orDash(h.alive), orDash(h.portClosed), orDash(h.listening && h.listening.length)])));
  P('');
  P('- 进程证据：启动时 lsof -nP -a -p <pid> -i 的 PID 行（含 LISTEN 127.0.0.1:<port>）与插件 /status 返回 pid==子进程 pid 交叉确认；停止只向该子 pid 发 SIGTERM，等待子进程 exit 事件，随后 process.kill(pid,0) 得 ESRCH，且端口连接失败、lsof LISTEN 为空（postflight 再核 alive/portClosed/LISTEN）。');
  P('- ps 说明：本执行环境 sandbox 直接执行 /bin/ps 返回 EPERM（spawnSync error），故 processAtStart.ps 与 stop.psAfter 的 alive=null 且带 error.code=EPERM，不能当作进程存活/死亡的依据；上述断言未使用 ps 结果，只保留原始错误字段。');
  P('');

  P('## 证据文件与复跑');
  P('');
  P('- 本次运行证据目录：' + result.evidence.runDir);
  P('- 最新汇总副本：' + result.evidence.latestResult + '、' + result.evidence.latestReport);
  P('- 目录内：RESULT.json、REPORT.md、preflight.json、postflight.json、dsh-profile-creation.json、harness/（脚本副本与 MANIFEST）、hosts/（脱敏 patch、脱敏 endpoint、日志、进程元数据）、scenarios/<name>/。');
  P('- 每个场景目录含：scenario.json（完整 sc：所有 CLI stdout/stderr/退出码、probes、快照、hostSnapshots）、cli/（每次 CLI 的 stdout/stderr/meta）、snapshots/（job status before/after/failed/recovered 完整与 raw）、host-snapshots/（inbox/effects 快照）、pf-files/（原始 deliveries.jsonl、acks.jsonl、events.jsonl、projections runs）、ledger/（完整 ledger 副本）、fixture-task-files/。');
  P('- 复跑：在 harness 根运行 node run-c7.mjs；每次生成新的 runId、work/<runId>、evidence/runs/<runId>，并刷新 evidence/RESULT.json、evidence/REPORT.md 为最近一次运行副本。');
  P('');
  P('## 未验证事项');
  P('');
  for (const u of result.unverified || []) P('- ' + u);
  P('');
  P('## 残留');
  P('');
  const stillAlive = (result.residuals && result.residuals.hostsStillAlive) || [];
  P('- 仍存活或端口未关的自建宿主：' + (stillAlive.length === 0 ? '无（postflight 检查全部自建 host 的 kill(pid,0)/端口均关闭）' : JSON.stringify(stillAlive)) + '。');
  P('- 保留的隔离工作目录：' + orDash(result.residuals && result.residuals.workDir) + '（临时端点/patch 的 token 字段已清洗；其余为测试夹具）。');
  P('- DSH 自用隔离目录：' + orDash(result.residuals && result.residuals.runtimeDshDir) + '；其中的 .anonymous-user-id/.credentials.yaml 未读取、未复制、未进入证据。');
  P('- ' + orDash(result.residuals && result.residuals.note));
  P('');
  return L.join('\n') + '\n';
}

function buildResult(extra) {
  const pre = ctx.preflight || null; const post = ctx.postflight || null; const rt = ctx.runtime || null;
  const summaries = ctx.scenarioOrder.map((n) => summarizeScenario(ctx.scenarios[n]));
  const failedScenarios = summaries.filter((s) => s.status !== 'all_checks_passed');
  const checks = checksSummary();
  let status = 'all_checks_passed';
  if (!pre || !pre.ok) status = 'blocked_preflight';
  else if (ctx.fatal || failedScenarios.length > 0 || checks.failed > 0 || !post || !post.ok) status = 'failed';
  const now = nowIso();
  const residualsHosts = ((post && post.hosts) || []).filter((h) => h.alive === true || h.active || h.portClosed === false || (Array.isArray(h.listening) && h.listening.length > 0)).map((h) => ({ id: h.id, pid: h.pid, port: h.port }));
  return {
    schemaVersion: 1,
    experiment: 'pf-c7-isolated-real-dsh-bridge-builder',
    runId: RUN_ID, runTag: RUN_TAG, startedAt, finishedAt: now, durationMs: Date.now() - Date.parse(startedAt),
    status, ok: status === 'all_checks_passed',
    disclaimer: 'builder 在隔离 harness 中完成的预任务试验实现与真宿主实测；不是正式 PF 任务回执，不宣称 C7 正式通过或已独立审计；仅本机 macOS、单机 loopback 运行。',
    scope: {
      writesOnlyUnder: HARNESS_ROOT, readOnlyPfSource: PF_REPO, mainRepoNotWritten: MAIN_REPO,
      sharedDshNotWritten: SHARED_DSH, sharedGrokNotWritten: SHARED_GROK,
      network: 'loopback 127.0.0.1 only; child proxies point to 127.0.0.1:9; no real model calls, no npm install, no internet dependency',
      approvalsUsed: false,
    },
    environment: {
      node: pre ? pre.node : { whichNode: WHICH_NODE, execPath: process.execPath, version: process.version },
      dshExecutable: DSH_NODE, dshAsar: DSH_ASAR, dshBin: DSH_BIN,
      profile: PROFILE_NAME, profileSource: WORKSPACE_PROFILE_SOURCE,
      runtime: rt ? { root: rt.root, home: rt.home, tmp: rt.tmp, dshHome: rt.dsh, agentsHome: rt.agents, work: rt.work, hostStateRoot: rt.hostStates, endpointPath: ENDPOINT_PATH } : null,
    },
    checks,
    preflight: pre, postflight: post,
    harness: { root: HARNESS_ROOT, hashesAtPreflight: pre ? pre.harnessHashesBefore : null, hashesAtEnd: post ? post.harnessHashesEnd : null, copyDir: 'harness/' },
    source: { repo: PF_REPO, expectedHead: PF_EXPECTED_HEAD, before: pre ? pre.source : null, after: post ? post.source : null },
    main: { repo: MAIN_REPO, expectedHead: MAIN_EXPECTED_HEAD, before: pre ? pre.main : null, after: post ? post.main : null },
    shared: { dsh: SHARED_DSH, grok: SHARED_GROK, before: pre ? pre.sharedBefore : null, after: post ? post.sharedAfter : null, unchanged: post ? post.sharedUnchanged : null, dshUnchanged: post ? post.sharedDshUnchanged : null, grokUnchanged: post ? post.sharedGrokUnchanged : null, grokDriftExplained: post ? post.sharedGrokDriftExplained : null, writersBefore: pre ? pre.sharedGrokWritersBefore : null, writersAfter: post ? post.sharedGrokWritersAfter : null },
    warnings: ctx.warnings.slice(),
    hosts: ctx.hosts.map((h) => summarizeHostMeta(h.id)),
    scenarios: summaries,
    workScrub: extra.workScrub || null,
    secretScan: null,
    errors: { runError: extra.runError || null, postflightError: extra.postflightError || null, fatal: ctx.fatal || null },
    residuals: {
      capturedAt: now,
      hostsStillAlive: residualsHosts,
      workDir: WORK_DIR, runtimeDshDir: rt ? rt.dsh : null,
      workDirRetained: fs.existsSync(WORK_DIR),
      note: '仅保留隔离工作目录与证据；所有自建 DSH 子进程已退出且端口已释放。runtime/dsh 是 DSH 自用临时目录，未读取/未复制，保留原位。临时测试 token 在端点文件和 patch 中已清洗为 [REDACTED_SCRUBBED]。',
    },
    unverified: [
      '这是隔离 builder 的预任务试验，未经过正式 PF 任务流程、独立 auditor 复核或 gate；不能当作 C7 正式通过。',
      '只验证单机 macOS + 单个隔离 DSH profile + 单宿主 stateDir；未测试多实例并发、文件系统崩溃一致性、TLS、非 loopback 网络或 Windows/Linux。',
      '未调用任何真实模型，也未验证真实用户 profile 的模型路径；DSH 自用目录中它自行生成的 .anonymous-user-id/.credentials.yaml 未读取、未复制、未作为证据。',
      '时间字段按来源记录（PF ACK 行、PF deliveries.jsonl、宿主收据、host stdout 日志），未做跨进程时钟先后推断。',
      'evidence 中临时测试 bearer token 与 DSH launch token 已脱敏/清洗；tokenScan pass 只说明扫描时未发现已捕获的 token 字面量或模式，不构成秘密不会泄露的绝对保证。',
      '进程行列示受限：本执行环境的 sandbox 直接执行 /bin/ps 返回 EPERM（spawnSync error）；host 进程存活/退出由子进程 exit 事件、process.kill(pid,0)（start 时存在、stop 后 ESRCH）、lsof PID/TCP 地址（127.0.0.1）与端口关闭/lsof LISTEN 检查交叉验证；未取得 ps 命令行/启动时间字段。',
      ...(post && post.sharedGrokDriftExplained ? ['共享 ~/.grok 在运行期间由已存在的外部 grok 进程持续改写，未做文件级写者归因；不能证明 ~/.grok 字节未变，只能确认共享 ~/.dsh 指纹未变、harness 自身代码与环境没有写 ~/.grok 的路径（见 warnings 与 shared 写者探测）。'] : []),
    ],
    evidence: {
      runDir: EVID_DIR, runDirRelative: path.relative(HARNESS_ROOT, EVID_DIR),
      latestResult: path.join(EVIDENCE_ROOT, 'RESULT.json'), latestReport: path.join(EVIDENCE_ROOT, 'REPORT.md'),
    },
  };
}

async function main() {
  const extra = { runError: null, postflightError: null, workScrub: null };
  fs.mkdirSync(WORK_DIR, { recursive: true });
  fs.mkdirSync(EVID_DIR, { recursive: true });
  try {
    performPreflight();
    writeJsonFile(path.join(EVID_DIR, 'preflight.json'), ctx.preflight);
    setupRuntime();
    createProfile();
    await scenarioA();
    await scenarioB();
    await scenarioC();
    await scenarioProbes();
  } catch (err) {
    extra.runError = sanitizeText(err && err.stack ? err.stack : String(err));
    if (!ctx.fatal) ctx.fatal = { scope: 'run', message: sanitizeText(err && err.message ? err.message : String(err)) };
  }
  if (ctx.preflight && !fs.existsSync(path.join(EVID_DIR, 'preflight.json'))) { try { writeJsonFile(path.join(EVID_DIR, 'preflight.json'), ctx.preflight); } catch { /* ignore */ } }
  try {
    const post = await performPostflight();
    writeJsonFile(path.join(EVID_DIR, 'postflight.json'), post);
  } catch (err) {
    extra.postflightError = sanitizeText(err && err.stack ? err.stack : String(err));
    ctx.fatal = ctx.fatal || { scope: 'postflight', message: sanitizeText(err && err.message ? err.message : String(err)) };
  }
  try {
    extra.workScrub = scrubWorkRuntime();
    writeJsonFile(path.join(EVID_DIR, 'work-scrub.json'), extra.workScrub);
  } catch (err) {
    extra.workScrub = { error: sanitizeText(err && err.message ? err.message : String(err)) };
    ctx.fatal = ctx.fatal || { scope: 'work-scrub', message: extra.workScrub.error };
  }
  recordCheck('final', 'work directory outside DSH self dir has no captured token literals', Boolean(extra.workScrub) && Array.isArray(extra.workScrub.remainingSecretHits) && extra.workScrub.remainingSecretHits.length === 0, extra.workScrub ? { filesScanned: extra.workScrub.filesScannedOutsideDshSelfDir, hits: (extra.workScrub.remainingSecretHits || []).length } : null);
  let result = buildResult(extra);
  try { copyHarnessEvidence(); } catch (err) { ctx.fatal = ctx.fatal || { scope: 'evidence-copy', message: sanitizeText(String(err)) }; result = buildResult(extra); }
  const sanitizeResult = (r) => JSON.parse(sanitizeText(JSON.stringify(r)));
  const resultPath = path.join(EVID_DIR, 'RESULT.json');
  const reportPath = path.join(EVID_DIR, 'REPORT.md');
  writeJsonFile(resultPath, sanitizeResult(result));
  fs.writeFileSync(reportPath, sanitizeText(buildReport(result, ctx)));
  fs.copyFileSync(resultPath, path.join(EVIDENCE_ROOT, 'RESULT.json'));
  fs.copyFileSync(reportPath, path.join(EVIDENCE_ROOT, 'REPORT.md'));
  const scan = scanEvidenceSecrets([EVID_DIR, path.join(EVIDENCE_ROOT, 'RESULT.json'), path.join(EVIDENCE_ROOT, 'REPORT.md')]);
  recordCheck('final', 'evidence contains no captured test token or DSH launch token literals/patterns', scan.pass, { filesScanned: scan.filesScanned, secretsCompared: scan.secretsCompared, literalHits: scan.literalHits.length, patternHits: scan.patternHits.length });
  result.secretScan = scan;
  result.checks = checksSummary();
  result.finishedAt = nowIso(); result.durationMs = Date.now() - Date.parse(startedAt);
  if (!scan.pass) { ctx.fatal = ctx.fatal || { scope: 'final', message: 'evidence secret scan found hits' }; result.errors.fatal = ctx.fatal; }
  if (result.checks.failed > 0 || ctx.fatal || (ctx.postflight && !ctx.postflight.ok)) {
    result.status = (!ctx.preflight || !ctx.preflight.ok) ? 'blocked_preflight' : 'failed'; result.ok = false;
  }
  writeJsonFile(resultPath, sanitizeResult(result));
  fs.writeFileSync(reportPath, sanitizeText(buildReport(result, ctx)));
  fs.copyFileSync(resultPath, path.join(EVIDENCE_ROOT, 'RESULT.json'));
  fs.copyFileSync(reportPath, path.join(EVIDENCE_ROOT, 'REPORT.md'));
  process.stdout.write(JSON.stringify({ runId: result.runId, status: result.status, ok: result.ok, checks: result.checks, evidenceDir: EVID_DIR }, null, 2) + '\n');
  process.exitCode = result.ok ? 0 : 1;
}

main().catch((err) => {
  try { process.stderr.write('pf-c7 harness fatal: ' + sanitizeText(err && err.stack ? err.stack : String(err)) + '\n'); } catch { /* ignore */ }
  process.exitCode = 1;
});
