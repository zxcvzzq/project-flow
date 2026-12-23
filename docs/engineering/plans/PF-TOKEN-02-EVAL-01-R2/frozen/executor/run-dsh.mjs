/**
 * PF-TOKEN-02-EVAL-01-R2 frozen DSH headless executor wrapper (setup operator, 2026-12-23).
 *
 * Pinned runtime: @deepseek-ai/dsh@0.2.2-rc.5 (the exact version scripts/executors/dsh-headless.sh
 * runs through npx). The package tree was copied from the verified local pinned tree into
 * /private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home/node_modules so the candidate is stable
 * and offline; the wrapper asserts package.json version === 0.2.2-rc.5 before starting.
 *
 * Trusted neutral transport only: writes the frozen headless profile patch into the
 * harness-provided fresh DSH_HOME and then execve()s node + pinned DSH lib/bin.js with the
 * script's headless arguments. It never reads, rewrites, appends to or echoes the task prompt:
 * fd 0 (the harness's raw prompt bytes) is inherited unchanged through execve and consumed by
 * DSH `-`. The API key is read only at runtime from PF_EVAL_KEY_FILE and passed only in the
 * child environment; it is never printed, logged or written to disk.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const NODE_BIN = '/usr/local/bin/node';
const DSH_PACKAGE_DIR = '/private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home/node_modules/@deepseek-ai/dsh';
const DSH_BIN_JS = DSH_PACKAGE_DIR + '/lib/bin.js';
const DSH_VERSION = '0.2.2-rc.5';
const PATCH_TEMPLATE = join(HERE, 'headless-profile.patch.yml');
const PLACEHOLDER = '__PF_EVAL_PROXY_BASE__';
const DSH_ARGS = ['headless', '--permission-mode', 'workspace-write', '--approval-policy', 'never', '-'];

function fail(message) {
  process.stderr.write('[pf-eval-executor] ' + message + '\n');
  process.exit(64);
}

const proxyBase = process.env.PF_EVAL_PROXY_BASE_URL ?? '';
let proxyUrl;
try { proxyUrl = new URL(proxyBase); } catch { fail('PF_EVAL_PROXY_BASE_URL must be the harness proxy base URL'); }
if (proxyUrl.protocol !== 'http:' || proxyUrl.hostname !== '127.0.0.1' || proxyUrl.username !== '' || proxyUrl.password !== '' || proxyUrl.search !== '' || proxyUrl.hash !== '' || (proxyUrl.pathname !== '/' && proxyUrl.pathname !== '')) {
  fail('PF_EVAL_PROXY_BASE_URL must be a plain http://127.0.0.1:<port> origin');
}
const baseURL = proxyUrl.origin; // the frozen profile template appends /anthropic (DSH appends /v1/messages)

const dshHome = process.env.DSH_HOME ?? '';
if (!isAbsolute(dshHome)) fail('DSH_HOME must be an absolute fresh directory provided by the harness');
const tmpDir = process.env.TMPDIR ?? '';
if (!isAbsolute(tmpDir)) fail('TMPDIR must be an absolute fresh directory provided by the harness');
const keyFile = process.env.PF_EVAL_KEY_FILE ?? '';
if (!isAbsolute(keyFile)) fail('PF_EVAL_KEY_FILE must be an absolute path to the runtime credential file');
if (!existsSync(NODE_BIN)) fail('node binary not found: ' + NODE_BIN);
if (!existsSync(DSH_BIN_JS)) fail('pinned @deepseek-ai/dsh@0.2.2-rc.5 lib/bin.js not found');
try {
  const pkg = JSON.parse(readFileSync(join(DSH_PACKAGE_DIR, 'package.json'), 'utf8'));
  if (pkg.name !== '@deepseek-ai/dsh' || pkg.version !== DSH_VERSION) fail('pinned DSH package identity/version mismatch: ' + String(pkg.version));
} catch (error) { fail('cannot verify pinned DSH package version'); }
if (!existsSync(PATCH_TEMPLATE)) fail('frozen headless profile patch template not found');

function readApiKey() {
  if (typeof process.env.DEEPSEEK_API_KEY === 'string' && process.env.DEEPSEEK_API_KEY.trim() !== '') return process.env.DEEPSEEK_API_KEY.trim();
  if (!existsSync(keyFile)) fail('runtime credential file not found: ' + keyFile);
  const text = readFileSync(keyFile, 'utf8');
  const found = new Map();
  for (const rawLine of text.split(/\r?\n/u)) {
    const m = /^\s*(?:export\s+)?(DEEPSEEK_API_KEY|KIE_LLM_API_KEY)\s*=\s*(.*)$/u.exec(rawLine);
    if (m === null) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (value !== '') found.set(m[1], value);
  }
  const key = found.get('DEEPSEEK_API_KEY') ?? found.get('KIE_LLM_API_KEY');
  if (key === undefined || key === '') fail('runtime credential file has no DEEPSEEK_API_KEY/KIE_LLM_API_KEY value');
  return key;
}

const apiKey = readApiKey();

const profileDir = join(dshHome, 'profiles', 'headless');
mkdirSync(profileDir, { recursive: true, mode: 0o700 });
const patch = readFileSync(PATCH_TEMPLATE, 'utf8');
if (!patch.includes(PLACEHOLDER)) fail('frozen headless profile patch template has no proxy placeholder');
writeFileSync(join(profileDir, 'cordis.patch.yml'), patch.split(PLACEHOLDER).join(baseURL), { encoding: 'utf8', mode: 0o600 });

const agentsHome = join(dshHome, 'agents');
const xdgCache = join(dshHome, 'xdg-cache');
const xdgConfig = join(dshHome, 'xdg-config');
const xdgData = join(dshHome, 'xdg-data');
for (const dir of [agentsHome, xdgCache, xdgConfig, xdgData]) mkdirSync(dir, { recursive: true, mode: 0o700 });

const childEnv = { ...process.env };
delete childEnv.NODE_OPTIONS;
delete childEnv.KIE_LLM_API_KEY;
delete childEnv.ELECTRON_RUN_AS_NODE;
Object.assign(childEnv, {
  DSH_HOME: dshHome,
  DSH_AGENTS_HOME: agentsHome,
  DSH_TELEMETRY_MODE: 'OFF',
  NODE_DISABLE_COMPILE_CACHE: '1',
  GIT_OPTIONAL_LOCKS: '0',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  XDG_CACHE_HOME: xdgCache,
  XDG_CONFIG_HOME: xdgConfig,
  XDG_DATA_HOME: xdgData,
  HTTP_PROXY: 'http://127.0.0.1:9',
  HTTPS_PROXY: 'http://127.0.0.1:9',
  ALL_PROXY: 'http://127.0.0.1:9',
  NO_PROXY: '127.0.0.1,localhost,::1',
  no_proxy: '127.0.0.1,localhost,::1',
  LANG: 'C.UTF-8',
  TZ: 'UTC',
  DEEPSEEK_API_KEY: apiKey,
});

try {
  process.execve(NODE_BIN, [NODE_BIN, DSH_BIN_JS, ...DSH_ARGS], childEnv);
} catch (error) {
  fail('execve of pinned DSH headless failed: ' + String(error && error.message ? error.message : error));
}
