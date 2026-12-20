/**
 * PF-C5-MCP-READ-01 — read-only observatory MCP data chain regression.
 *
 * Isolated, offline fixture only: two synthetic projects with the same relative paths, real
 * local git commits A → B, a real stdio MCP server (plugin/mcp-server.mjs), and the existing
 * CLI / detail adapter as independent comparisons. Business calls are limited to the two
 * read-only tools flow_project_status and flow_document_body.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVER = join(ROOT, 'plugin/mcp-server.mjs');
const CLI = join(ROOT, 'src/cli.ts');
const DETAIL = join(ROOT, 'plugin/observatory-detail.mjs');

const ALLOWED_TOOLS = new Set(['flow_project_status', 'flow_document_body']);
const BATCH = 'C5-SYNTH-B1';
const PLAN_REL = 'docs/engineering/plans/P1.md';
const ACTIVE_REL = 'docs/engineering/plans/active.md';
const EVIDENCE_REL = 'docs/engineering/evidence/C5-CASE/note.md';
const SENSITIVE_REL = 'docs/engineering/plans/token-plan.md';
const RECEIPT_REL = 'docs/engineering/tasks/交付-FX-C5-01.md';
const TASK_REL = 'docs/engineering/tasks/FX-C5-01.task.json';

const BODY_MARKERS = [
  'BODY-ALPHA-P1-V1',
  'BODY-ALPHA-P1-V2',
  'BODY-BETA-P1-V1',
  'EVIDENCE-BODY-ALPHA-V1',
  'EVIDENCE-BODY-BETA-V1',
  'TOKEN-BODY-ALPHA-V1',
  'TOKEN-BODY-BETA-V1',
  'RECEIPT-BODY-ALPHA-V1',
  'RECEIPT-BODY-BETA-V1',
  'ACTIVE-SCRIPT-MARKER',
];

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

type Json = Record<string, any>;

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
}

function formulaDocId(relPath: string, revision: string): string {
  return 'doc-' + sha256(relPath + '#' + revision).slice(0, 10);
}

/** Whitelist-only child environment: no inherited identity, proxy, remote or override variables. */
function makeCleanEnv(envDir: string): Record<string, string> {
  for (const sub of ['home', 'flow-home', 'xdg-config', 'xdg-data', 'xdg-cache', 'tmp', 'npm-cache']) {
    mkdirSync(join(envDir, sub), { recursive: true });
  }
  write(join(envDir, 'gitconfig-empty'), '');
  write(join(envDir, 'npmrc-empty'), '');
  return {
    PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    TZ: 'UTC',
    LC_ALL: 'C',
    LANG: 'C',
    HOME: join(envDir, 'home'),
    FLOW_HOME: join(envDir, 'flow-home'),
    XDG_CONFIG_HOME: join(envDir, 'xdg-config'),
    XDG_DATA_HOME: join(envDir, 'xdg-data'),
    XDG_CACHE_HOME: join(envDir, 'xdg-cache'),
    TMPDIR: join(envDir, 'tmp'),
    npm_config_cache: join(envDir, 'npm-cache'),
    NPM_CONFIG_USERCONFIG: join(envDir, 'npmrc-empty'),
    GIT_CONFIG_GLOBAL: join(envDir, 'gitconfig-empty'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
  };
}

function git(cwd: string, args: string[], env: Record<string, string>): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 30_000, env });
  assert.equal(result.status, 0, 'git ' + args.join(' ') + ' failed: ' + result.stderr);
  return (result.stdout ?? '').trim();
}

function planText(label: string, version: string): string {
  return [
    '---',
    'title: Synthetic ' + label + ' plan ' + version,
    'doc_type: plan',
    'status: ACTIVE',
    'owner: fixture-author',
    'last_verified: 2026-12-01',
    'verified_against: synthetic',
    '---',
    '# Synthetic plan ' + label + ' ' + version,
    'BODY-' + label.toUpperCase() + '-P1-' + version.toUpperCase(),
    '',
  ].join('\n');
}

function activeText(label: string): string {
  return [
    '---',
    'title: Synthetic active content ' + label,
    'doc_type: plan',
    'status: ACTIVE',
    'owner: fixture-author',
    'last_verified: 2026-12-01',
    'verified_against: synthetic',
    '---',
    '# Active content ' + label,
    '<script>window.__C5_ACTIVE__ = "ACTIVE-SCRIPT-MARKER";</script>',
    '<iframe src="https://c5.invalid/frame"></iframe>',
    '[external](https://c5.invalid/link)',
    '![remote](https://c5.invalid/image.png)',
    '',
  ].join('\n');
}

function evidenceText(label: string, version: string): string {
  return '# Synthetic evidence ' + label + ' ' + version + '\nEVIDENCE-BODY-' + label.toUpperCase() + '-' + version.toUpperCase() + '\n';
}

function sensitiveText(label: string, version: string): string {
  return '# Synthetic token plan ' + label + ' ' + version + '\nTOKEN-BODY-' + label.toUpperCase() + '-' + version.toUpperCase() + '\n';
}

function receiptText(label: string): string {
  return [
    '---',
    'title: 交付-FX-C5-01',
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: fixture-author',
    'last_verified: 2026-12-01',
    'verified_against: synthetic',
    '---',
    '',
    '# Synthetic receipt ' + label,
    '',
    '## 验证证据',
    'RECEIPT-BODY-' + label.toUpperCase() + '-V1',
    '',
  ].join('\n');
}

interface Fixture {
  base: string;
  root: string;
  alpha: string;
  beta: string;
  env: Record<string, string>;
}

function buildFixture(): Fixture {
  const base = mkdtempSync(join(tmpdir(), 'flow-c5-mcp-'));
  const env = makeCleanEnv(join(base, 'env'));
  const root = join(base, 'root');
  const alpha = join(root, 'alpha');
  const beta = join(root, 'beta');
  for (const [dir, label] of [[alpha, 'alpha'], [beta, 'beta']] as Array<[string, string]>) {
    write(join(dir, '.flow.json'), JSON.stringify({ project: label, kit: { path: '/kit', version: 'v4.6' } }));
    write(join(dir, TASK_REL), JSON.stringify({ id: 'FX-C5-01', batch_id: BATCH, criteria: [{ id: 'C1' }] }));
    write(join(dir, RECEIPT_REL), receiptText(label));
    write(join(dir, PLAN_REL), planText(label, 'v1'));
    write(join(dir, ACTIVE_REL), activeText(label));
    write(join(dir, EVIDENCE_REL), evidenceText(label, 'v1'));
    write(join(dir, SENSITIVE_REL), sensitiveText(label, 'v1'));
    git(dir, ['init', '-q', '-b', 'main'], env);
    git(dir, ['config', 'user.name', 'C5 Fictional Fixture'], env);
    git(dir, ['config', 'user.email', 'c5-fixture@example.invalid'], env);
    git(dir, ['config', 'commit.gpgsign', 'false'], env);
    git(dir, ['config', 'core.hooksPath', '/dev/null'], env);
    git(dir, ['add', '-A'], env);
    git(dir, ['commit', '-q', '-m', 'fixture A'], env);
  }
  return { base, root, alpha, beta, env };
}

function commitB(fx: Fixture): void {
  write(join(fx.alpha, PLAN_REL), planText('alpha', 'v2'));
  write(join(fx.alpha, EVIDENCE_REL), evidenceText('alpha', 'v2'));
  write(join(fx.alpha, SENSITIVE_REL), sensitiveText('alpha', 'v2'));
  git(fx.alpha, ['add', '-A'], fx.env);
  git(fx.alpha, ['commit', '-q', '-m', 'fixture B'], fx.env);
}

function treeDigest(dir: string): { files: number; digest: string } {
  const files: string[] = [];
  const walk = (abs: string, rel: string): void => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const childRel = rel === '' ? entry.name : rel + '/' + entry.name;
      const childAbs = join(abs, entry.name);
      if (entry.isDirectory()) walk(childAbs, childRel);
      else if (entry.isFile()) files.push(childRel);
      else files.push(childRel + ':special');
    }
  };
  walk(dir, '');
  files.sort();
  const h = createHash('sha256');
  for (const rel of files) {
    h.update(rel);
    h.update('\0');
    if (!rel.endsWith(':special')) h.update(readFileSync(join(dir, rel)));
    h.update('\0');
  }
  return { files: files.length, digest: h.digest('hex') };
}

function gitState(repo: string, env: Record<string, string>): { head: string; status: string } {
  return {
    head: git(repo, ['rev-parse', 'HEAD'], env),
    status: git(repo, ['status', '--porcelain'], env),
  };
}

function observe(fx: Fixture): Json {
  return {
    tree: treeDigest(fx.root),
    alpha: gitState(fx.alpha, fx.env),
    beta: gitState(fx.beta, fx.env),
  };
}

interface ToolCallRecord {
  id: number;
  name: string;
  args: Json;
}

class McpSession {
  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private nextId = 1;
  private pending = new Map<number, { resolve: (msg: Json) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  readonly toolCalls: ToolCallRecord[] = [];
  readonly requestIds: Array<{ id: number; method: string }> = [];
  stderr = '';
  exited = false;

  private readonly env: Record<string, string>;

  constructor(env: Record<string, string>) {
    this.env = env;
  }

  async start(): Promise<void> {
    this.child = spawn(process.execPath, [SERVER], { cwd: ROOT, env: this.env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child.stdout.setEncoding('utf8');
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (chunk: string) => { this.stderr += chunk; });
    this.child.stdout.on('data', (chunk: string) => {
      this.buffer += chunk;
      for (;;) {
        const idx = this.buffer.indexOf('\n');
        if (idx < 0) break;
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (line === '') continue;
        const message = JSON.parse(line) as Json;
        const id = message.id;
        const waiter = typeof id === 'number' ? this.pending.get(id) : undefined;
        if (waiter === undefined) {
          throw new Error('unexpected MCP message: ' + line.slice(0, 400));
        }
        this.pending.delete(id);
        clearTimeout(waiter.timer);
        waiter.resolve(message);
      }
    });
    this.child.on('exit', () => { this.exited = true; });
    const init = await this.request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'c5-mcp-read-test', version: '1.0' },
    });
    assert.equal(init.error, undefined, 'initialize must succeed');
    assert.equal(init.result.serverInfo.name, 'project-flow');
    this.notify('notifications/initialized');
  }

  private notify(method: string): void {
    assert.ok(this.child);
    this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n');
  }

  request(method: string, params?: Json): Promise<Json> {
    assert.ok(this.child);
    const id = this.nextId++;
    this.requestIds.push({ id, method });
    return new Promise<Json>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('MCP request timed out: ' + method + ' ' + this.stderr.slice(0, 400)));
      }, 60_000);
      this.pending.set(id, { resolve, reject, timer });
      const message: Json = { jsonrpc: '2.0', id, method };
      if (params !== undefined) message.params = params;
      this.child!.stdin.write(JSON.stringify(message) + '\n');
    });
  }

  async listTools(): Promise<Json[]> {
    const list = await this.request('tools/list');
    assert.equal(list.error, undefined);
    return (list.result.tools ?? []) as Json[];
  }

  async call(name: string, args: Json): Promise<Json> {
    assert.ok(ALLOWED_TOOLS.has(name), 'business call whitelist violated: ' + name);
    const id = this.nextId;
    this.toolCalls.push({ id, name, args });
    const msg = await this.request('tools/call', { name, arguments: args });
    return msg;
  }

  async close(): Promise<void> {
    if (this.child === null) return;
    const child = this.child;
    for (const [, waiter] of this.pending) { clearTimeout(waiter.timer); waiter.reject(new Error('session closed')); }
    this.pending.clear();
    if (!this.exited) {
      const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
      child.stdin.end();
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<void>((resolve) => { timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* already gone */ } resolve(); }, 2000); });
      await Promise.race([exited, timeout]);
      if (timer !== undefined) clearTimeout(timer);
    }
    this.child = null;
  }
}

async function openSession(env: Record<string, string>): Promise<McpSession> {
  const session = new McpSession(env);
  await session.start();
  return session;
}

function assertAllowedCalls(session: McpSession): void {
  for (const call of session.toolCalls) assert.ok(ALLOWED_TOOLS.has(call.name), 'only the two read-only tools may be called');
}

function toolText(msg: Json): string {
  assert.equal(msg.error, undefined, 'not a JSON-RPC error: ' + JSON.stringify(msg.error));
  const result = msg.result;
  assert.ok(result && Array.isArray(result.content), 'tools/call result must carry content');
  assert.equal(result.content.length, 1, 'single text block envelope');
  assert.equal(result.content[0].type, 'text');
  return String(result.content[0].text);
}

function toolJson(msg: Json): Json {
  return JSON.parse(toolText(msg)) as Json;
}

function assertNoStack(text: string): void {
  assert.doesNotMatch(text, /\n\s+at\s/, 'no stack trace in any answer');
}

function projectByName(envelope: Json, name: string): Json {
  const found = (envelope.projects as Json[]).find((project) => project.name === name);
  assert.ok(found, 'project ' + name + ' appears in the envelope');
  return found;
}

function docByPath(project: Json, relPath: string): Json {
  const found = (project.documents as Json[]).find((doc) => doc.relPath === relPath);
  assert.ok(found, 'document ' + relPath + ' is indexed');
  return found;
}

function evidenceFor(envelope: Json, projectId: string, doc: Json): Json {
  const found = (envelope.evidence as Json[]).find((item) => item.projectId === projectId && item.docId === doc.docId);
  assert.ok(found, 'evidence aligned by projectId+docId for ' + String(doc.docId));
  return found;
}

function listArgs(fx: Fixture, extra: Json = {}): Json {
  return { root: [fx.root], limit: 20, ...extra };
}

function detailArgs(
  fx: Fixture,
  snapshotId: string,
  project: Json,
  doc: Json,
  revision: string | undefined,
  extra: Json = {},
): Json {
  const args: Json = {
    root: [fx.root],
    doc_id: doc.docId,
    snapshot_id: snapshotId,
    project_id: project.projectId,
    batch: BATCH,
  };
  if (revision !== undefined) args.revision = revision;
  if (doc.locator !== null && doc.locator !== undefined) args.locator = doc.locator;
  return { ...args, ...extra };
}

function runCli(env: Record<string, string>, args: string[]): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', timeout: 120_000, env });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function runAdapter(env: Record<string, string>, args: Json): RunResult {
  const argv = ['get', '--json'];
  if (Array.isArray(args.root)) for (const root of args.root) argv.push('--root=' + String(root));
  if (args.doc_id !== undefined) argv.push('--doc=' + String(args.doc_id));
  if (args.revision !== undefined) argv.push('--revision=' + String(args.revision));
  if (args.locator !== undefined) argv.push('--locator=' + String(args.locator));
  if (args.snapshot_id !== undefined) argv.push('--snapshot-id=' + String(args.snapshot_id));
  if (args.project_id !== undefined) argv.push('--project-id=' + String(args.project_id));
  if (args.batch !== undefined) argv.push('--batch=' + String(args.batch));
  const result = spawnSync(process.execPath, [DETAIL, ...argv], { cwd: ROOT, encoding: 'utf8', timeout: 120_000, env });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** Strip only the two documented wall-clock fields for the CLI parity comparison. */
function stripWallClock(envelope: Json): Json {
  const copy = JSON.parse(JSON.stringify(envelope)) as Json;
  assert.equal(typeof copy.asOf, 'string');
  assert.match(copy.asOf, /Z$/);
  delete copy.asOf;
  for (const project of copy.projects as Json[]) {
    for (const worktree of project.worktrees as Json[]) {
      assert.equal(typeof worktree.observedAt, 'string');
      delete worktree.observedAt;
    }
  }
  return copy;
}

function expectDetailRefusal(msg: Json, code: string, forbiddenMarkers: string[]): Json {
  assert.equal(msg.error, undefined, 'refusal is a tool result, not a JSON-RPC error');
  assert.equal(msg.result.isError, true, 'tool result isError=true');
  const text = toolText(msg);
  assertNoStack(text);
  const data = JSON.parse(text) as Json;
  assert.equal(data.ok, false);
  assert.equal(data.error.code, code);
  assert.equal(typeof data.error.message, 'string');
  assert.ok(data.error.message.length > 0);
  for (const marker of forbiddenMarkers) assert.ok(!text.includes(marker), 'no rejected body leaked: ' + marker);
  return data;
}

// ---------------------------------------------------------------------------
// C1 — real stdio MCP list → detail, two isolated projects, CLI/adapter parity
// ---------------------------------------------------------------------------

test('C1: real-stdio list→detail for two same-path projects; list has no body; CLI and adapter agree; read-only', async () => {
  const fx = buildFixture();
  let session: McpSession | undefined;
  try {
    const before = observe(fx);
    session = await openSession(fx.env);
    const tools = await session.listTools();
    for (const name of ALLOWED_TOOLS) {
      const tool = tools.find((item) => item.name === name);
      assert.ok(tool, 'tool registered: ' + name);
      assert.equal(tool.annotations?.readOnlyHint, true, name + ' is marked read-only');
    }

    const listMsg = await session.call('flow_project_status', listArgs(fx));
    assert.equal(listMsg.result.isError, undefined);
    const rawList = toolText(listMsg);
    for (const marker of BODY_MARKERS) assert.ok(!rawList.includes(marker), 'list envelope never carries document body: ' + marker);
    const envelope = JSON.parse(rawList) as Json;
    assert.equal(envelope.schemaVersion, 1);
    assert.equal(envelope.schema, 'project-status.v1');
    assert.equal(envelope.ok, true);
    assert.match(String(envelope.asOf), /Z$/);
    assert.match(String(envelope.snapshotId), /^[0-9a-f]{16}$/);
    assert.equal(Object.hasOwn(envelope, 'body'), false);
    assert.equal((envelope.projects as Json[]).length, 2);

    const alpha = projectByName(envelope, 'alpha');
    const beta = projectByName(envelope, 'beta');
    assert.notEqual(alpha.projectId, beta.projectId);
    for (const project of [alpha, beta]) {
      assert.equal(project.currentBatchIds.state, 'known');
      assert.ok((project.currentBatchIds.value as string[]).includes(BATCH), 'explicit batch_id visible');
      for (const rel of [PLAN_REL, ACTIVE_REL, EVIDENCE_REL, SENSITIVE_REL, RECEIPT_REL, TASK_REL]) {
        assert.ok(docByPath(project, rel), project.name + ' indexes ' + rel);
      }
    }
    const alphaP1 = docByPath(alpha, PLAN_REL);
    const betaP1 = docByPath(beta, PLAN_REL);
    assert.notEqual(alphaP1.docId, betaP1.docId, 'same relative path in two projects keeps distinct docIds');
    assert.equal(docByPath(alpha, RECEIPT_REL).batchId, BATCH);
    assert.equal(docByPath(beta, RECEIPT_REL).batchId, BATCH);
    assert.match(String(docByPath(alpha, RECEIPT_REL).locator), /#sec=验证证据$/);

    const alphaP1Evidence = evidenceFor(envelope, alpha.projectId, alphaP1);
    const betaP1Evidence = evidenceFor(envelope, beta.projectId, betaP1);
    assert.equal(alphaP1Evidence.revision, sha256(planText('alpha', 'v1')));
    assert.equal(betaP1Evidence.revision, sha256(planText('beta', 'v1')));
    assert.equal(alphaP1Evidence.locator, alphaP1.locator);
    assert.equal(betaP1Evidence.locator, betaP1.locator);

    // First detail after the list (no preload happened before the list call).
    const alphaArgs = detailArgs(fx, envelope.snapshotId, alpha, alphaP1, alphaP1Evidence.revision);
    const alphaMsg = await session.call('flow_document_body', alphaArgs);
    assert.equal(alphaMsg.result.isError, undefined);
    const alphaDetail = toolJson(alphaMsg);
    assert.equal(alphaDetail.schema, 'observatory-detail.v1');
    assert.equal(alphaDetail.ok, true);
    assert.equal(alphaDetail.snapshotId, envelope.snapshotId);
    assert.equal(alphaDetail.snapshotStale, false);
    assert.equal(alphaDetail.retained.snapshotIdRequested, envelope.snapshotId);
    assert.equal(alphaDetail.retained.projectId, alpha.projectId);
    assert.equal(alphaDetail.retained.batch, BATCH);
    assert.equal(alphaDetail.retained.locator, alphaP1Evidence.locator);
    assert.equal(alphaDetail.document.docId, alphaP1.docId);
    assert.equal(alphaDetail.document.revision, alphaP1Evidence.revision);
    assert.equal(alphaDetail.document.locator, alphaP1Evidence.locator);
    assert.equal(alphaDetail.document.projectId, alpha.projectId);
    assert.equal(alphaDetail.source.kind, 'working-copy');
    assert.equal(alphaDetail.source.commit, null);
    assert.equal(alphaDetail.body, planText('alpha', 'v1'));
    assert.equal(alphaDetail.activeContent.renderHint, 'inert');

    const betaDetail = toolJson(await session.call('flow_document_body', detailArgs(fx, envelope.snapshotId, beta, betaP1, betaP1Evidence.revision)));
    assert.equal(betaDetail.body, planText('beta', 'v1'));
    assert.ok(!betaDetail.body.includes('ALPHA'));
    assert.equal(betaDetail.document.projectId, beta.projectId);
    assert.notEqual(betaDetail.document.docId, alphaDetail.document.docId);
    assert.equal(betaDetail.snapshotStale, false);

    // Receipt locator (#sec=验证证据) serves the section view over the verbatim body.
    const receipt = docByPath(alpha, RECEIPT_REL);
    const receiptEvidence = evidenceFor(envelope, alpha.projectId, receipt);
    assert.equal(receiptEvidence.revision, sha256(receiptText('alpha')));
    const receiptDetail = toolJson(await session.call('flow_document_body', detailArgs(fx, envelope.snapshotId, alpha, receipt, receiptEvidence.revision)));
    assert.equal(receiptDetail.document.locator, receipt.locator);
    assert.equal(receiptDetail.section.kind, 'sec');
    assert.equal(receiptDetail.section.found, true);
    assert.match(String(receiptDetail.section.text), /RECEIPT-BODY-ALPHA-V1/);
    assert.equal(receiptDetail.body, receiptText('alpha'));

    // CLI parity: same explicit root and limit; only asOf and worktrees[].observedAt are exempt.
    const cli = runCli(fx.env, ['project-status', '--json', '--root=' + fx.root, '--limit=20']);
    assert.equal(cli.status, 0, cli.stderr);
    const cliEnvelope = JSON.parse(cli.stdout) as Json;
    assert.deepEqual(stripWallClock(cliEnvelope), stripWallClock(envelope), 'MCP list and CLI envelope agree except wall-clock fields');
    assert.equal(cliEnvelope.snapshotId, envelope.snapshotId);

    // Detail parity: the whole MCP detail envelope deep-equals the adapter envelope.
    const adapter = runAdapter(fx.env, alphaArgs);
    assert.equal(adapter.status, 0, adapter.stdout + adapter.stderr);
    assert.deepEqual(JSON.parse(adapter.stdout) as Json, alphaDetail, 'MCP flow_document_body deep-equals observatory-detail get envelope');

    assertAllowedCalls(session);
    assert.equal(session.toolCalls[0]?.name, 'flow_project_status', 'list is requested before any detail (no preload)');
    assert.deepEqual(session.toolCalls.slice(0, 2).map((c) => c.name), ['flow_project_status', 'flow_document_body']);

    assert.deepEqual(observe(fx), before, 'read-only: HEAD, worktree status and file digests unchanged');
  } finally {
    await session?.close();
    rmSync(fx.base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

// ---------------------------------------------------------------------------
// C2 — A → B snapshots, stale old triple returns historical A, explicit B refetch
// ---------------------------------------------------------------------------

test('C2: A→B; old A triple returns snapshotStale history from git, explicit B list returns current B', async () => {
  const fx = buildFixture();
  let session: McpSession | undefined;
  try {
    session = await openSession(fx.env);
    const listA = toolJson(await session.call('flow_project_status', listArgs(fx)));
    const alphaA = projectByName(listA, 'alpha');
    const p1A = docByPath(alphaA, PLAN_REL);
    const evA = evidenceFor(listA, alphaA.projectId, p1A);
    const snapshotA = String(listA.snapshotId);
    const commitA = gitState(fx.alpha, fx.env).head;

    const readA = toolJson(await session.call('flow_document_body', detailArgs(fx, snapshotA, alphaA, p1A, evA.revision)));
    assert.equal(readA.snapshotId, snapshotA);
    assert.equal(readA.snapshotStale, false);
    assert.equal(readA.body, planText('alpha', 'v1'));
    assert.equal(readA.source.kind, 'working-copy');

    commitB(fx);
    const commitBHead = gitState(fx.alpha, fx.env).head;
    assert.notEqual(commitBHead, commitA);

    const listB = toolJson(await session.call('flow_project_status', listArgs(fx)));
    const snapshotB = String(listB.snapshotId);
    assert.notEqual(snapshotB, snapshotA, 'content change moves the snapshotId');
    const alphaB = projectByName(listB, 'alpha');
    const p1B = docByPath(alphaB, PLAN_REL);
    const evB = evidenceFor(listB, alphaB.projectId, p1B);
    assert.notEqual(p1B.docId, p1A.docId, 'docId moved for the changed path');
    assert.notEqual(evB.revision, evA.revision, 'revision moved for the changed path');
    assert.equal(evB.revision, sha256(planText('alpha', 'v2')));

    // Stale old triple: requested snapshot A, top-level snapshot B, history from commit A.
    const oldArgs = detailArgs(fx, snapshotA, alphaA, p1A, evA.revision);
    const oldMsg = await session.call('flow_document_body', oldArgs);
    assert.equal(oldMsg.result.isError, undefined, 'a locatable historical triple is a valid success');
    const oldDetail = toolJson(oldMsg);
    assert.equal(oldDetail.ok, true);
    assert.equal(oldDetail.snapshotId, snapshotB, 'top-level snapshotId is the current scan B');
    assert.equal(oldDetail.snapshotStale, true);
    assert.equal(oldDetail.retained.snapshotIdRequested, snapshotA);
    assert.equal(oldDetail.retained.projectId, alphaA.projectId);
    assert.equal(oldDetail.retained.batch, BATCH);
    assert.equal(oldDetail.retained.locator, evA.locator);
    assert.equal(oldDetail.document.docId, p1A.docId);
    assert.equal(oldDetail.document.revision, evA.revision);
    assert.equal(oldDetail.document.indexedRevision, null);
    assert.equal(oldDetail.source.kind, 'git');
    assert.equal(oldDetail.source.commit, commitA, 'historical source is the commit that carried A');
    assert.equal(oldDetail.body, planText('alpha', 'v1'), 'old body stays A, never relabeled as B');
    assert.equal(oldDetail.activeContent.renderHint, 'inert');

    // Explicit fresh list request, then a B-indexed detail: not stale, current B body.
    const listB2 = toolJson(await session.call('flow_project_status', listArgs(fx)));
    assert.equal(listB2.snapshotId, snapshotB, 'same content yields the same snapshotId');
    const alphaB2 = projectByName(listB2, 'alpha');
    const p1B2 = docByPath(alphaB2, PLAN_REL);
    const evB2 = evidenceFor(listB2, alphaB2.projectId, p1B2);
    const readB = toolJson(await session.call('flow_document_body', detailArgs(fx, snapshotB, alphaB2, p1B2, evB2.revision)));
    assert.equal(readB.snapshotId, snapshotB);
    assert.equal(readB.snapshotStale, false);
    assert.equal(readB.retained.snapshotIdRequested, snapshotB);
    assert.equal(readB.source.kind, 'working-copy');
    assert.equal(readB.document.docId, p1B.docId);
    assert.equal(readB.document.revision, evB.revision);
    assert.equal(readB.document.indexedRevision, evB.revision);
    assert.equal(readB.body, planText('alpha', 'v2'));
    assert.equal(readB.retained.projectId, alphaA.projectId);
    assert.equal(readB.retained.batch, BATCH);

    assertAllowedCalls(session);
    assert.deepEqual(
      session.toolCalls.map((c) => c.name),
      ['flow_project_status', 'flow_document_body', 'flow_project_status', 'flow_document_body', 'flow_project_status', 'flow_document_body'],
      'each stage is a separate explicit request: list A, read A, list B, stale read, explicit re-list B, read B',
    );
    for (let i = 1; i < session.toolCalls.length; i += 1) {
      assert.ok((session.toolCalls[i]!.id) > (session.toolCalls[i - 1]!.id), 'request order is recorded by monotonic ids');
    }
  } finally {
    await session?.close();
    rmSync(fx.base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

// ---------------------------------------------------------------------------
// C3 — layered refusals, historical refusal, inert active content, boundary
// ---------------------------------------------------------------------------

test('C3: layered refusals (current/history evidence+sensitive, unknown, mismatch, bad params, no root) and inert content', async () => {
  const fx = buildFixture();
  let session: McpSession | undefined;
  try {
    session = await openSession(fx.env);
    const envelopeA = toolJson(await session.call('flow_project_status', listArgs(fx)));
    const snapshotA = String(envelopeA.snapshotId);
    const alpha = projectByName(envelopeA, 'alpha');
    const beta = projectByName(envelopeA, 'beta'); assert.notEqual(beta.projectId, alpha.projectId, 'C3: same-path projects stay isolated');
    const alphaP1 = docByPath(alpha, PLAN_REL);
    const alphaP1Evidence = evidenceFor(envelopeA, alpha.projectId, alphaP1);
    const evidenceDoc = docByPath(alpha, EVIDENCE_REL);
    const sensitiveDoc = docByPath(alpha, SENSITIVE_REL);
    const activeDoc = docByPath(alpha, ACTIVE_REL);
    const activeEvidence = evidenceFor(envelopeA, alpha.projectId, activeDoc);
    const allMarkers = BODY_MARKERS;

    // evidence current — metadata only
    expectDetailRefusal(
      await session.call('flow_document_body', { root: [fx.root], doc_id: evidenceDoc.docId, snapshot_id: snapshotA, project_id: alpha.projectId }),
      'evidence_metadata_only',
      allMarkers,
    );
    // sensitive name current
    expectDetailRefusal(
      await session.call('flow_document_body', { root: [fx.root], doc_id: sensitiveDoc.docId, snapshot_id: snapshotA, project_id: alpha.projectId }),
      'sensitive_path',
      allMarkers,
    );
    // valid-format unknown docId, no historical coordinates
    expectDetailRefusal(
      await session.call('flow_document_body', { root: [fx.root], doc_id: 'doc-0000000000', snapshot_id: snapshotA }),
      'not_indexed',
      allMarkers,
    );
    // wrong locator on a current indexed id
    expectDetailRefusal(
      await session.call('flow_document_body', detailArgs(fx, snapshotA, alpha, alphaP1, alphaP1Evidence.revision, { locator: 'docs/engineering/plans/not-this.md' })),
      'locator_mismatch',
      allMarkers,
    );

    // Illegal path-like parameters and an extra path argument: JSON-RPC -32602, no process/result envelope.
    const badDoc = await session.call('flow_document_body', { root: [fx.root], doc_id: '../../etc/passwd' });
    assert.equal(badDoc.result, undefined);
    assert.equal(badDoc.error?.code, -32602);
    assert.match(String(badDoc.error?.message), /doc_id/);
    assert.ok(!JSON.stringify(badDoc).includes('root:x:'));

    const extraPath = await session.call('flow_document_body', { root: [fx.root], doc_id: alphaP1.docId, path: '../../etc/passwd' });
    assert.equal(extraPath.result, undefined);
    assert.equal(extraPath.error?.code, -32602);
    assert.match(String(extraPath.error?.message), /path/);
    assert.match(String(extraPath.error?.message), /不被 flow_document_body 接受/);

    const badRevision = await session.call('flow_document_body', { root: [fx.root], doc_id: alphaP1.docId, revision: '../nothex' });
    assert.equal(badRevision.result, undefined);
    assert.equal(badRevision.error?.code, -32602);

    const extraListParam = await session.call('flow_project_status', listArgs(fx, { path: '/etc/passwd' }));
    assert.equal(extraListParam.result, undefined);
    assert.equal(extraListParam.error?.code, -32602);
    assert.match(String(extraListParam.error?.message), /path/);

    // Missing root with no environment authorization: tool-level isError envelope, never cwd fallback.
    assert.equal(fx.env.FLOW_PROJECT_STATUS_ROOTS, undefined);
    const noRootList = await session.call('flow_project_status', {});
    assert.equal(noRootList.error, undefined);
    assert.equal(noRootList.result.isError, true);
    const noRootListData = JSON.parse(toolText(noRootList)) as Json;
    assert.equal(noRootListData.ok, false);
    assert.match(String(noRootListData.error?.message), /root/i);
    assert.ok(!toolText(noRootList).includes('BODY-ALPHA'));

    const noRootDetail = await session.call('flow_document_body', { doc_id: 'doc-0000000000' });
    assert.equal(noRootDetail.error, undefined);
    assert.equal(noRootDetail.result.isError, true);
    const noRootDetailData = JSON.parse(toolText(noRootDetail)) as Json;
    assert.equal(noRootDetailData.ok, false);
    assert.equal(noRootDetailData.error.code, 'input');
    assert.match(String(noRootDetailData.error.message), /授权根/);

    // Session still serves after every refusal: read a valid document and a list.
    const alive = toolJson(await session.call('flow_document_body', detailArgs(fx, snapshotA, alpha, alphaP1, alphaP1Evidence.revision)));
    assert.equal(alive.ok, true);
    assert.equal(alive.body, planText('alpha', 'v1'));
    assert.equal(toolJson(await session.call('flow_project_status', listArgs(fx))).snapshotId, snapshotA);

    // Historical evidence and sensitive name after a committed change B: still refused.
    commitB(fx);
    const envelopeB = toolJson(await session.call('flow_project_status', listArgs(fx)));
    assert.notEqual(envelopeB.snapshotId, snapshotA);

    const oldEvidenceRevision = sha256(evidenceText('alpha', 'v1'));
    const oldEvidenceDocId = formulaDocId(EVIDENCE_REL, oldEvidenceRevision);
    expectDetailRefusal(
      await session.call('flow_document_body', {
        root: [fx.root], doc_id: oldEvidenceDocId, revision: oldEvidenceRevision, locator: EVIDENCE_REL,
        snapshot_id: snapshotA, project_id: alpha.projectId, batch: BATCH,
      }),
      'evidence_metadata_only',
      allMarkers,
    );

    const oldSensitiveRevision = sha256(sensitiveText('alpha', 'v1'));
    const oldSensitiveDocId = formulaDocId(SENSITIVE_REL, oldSensitiveRevision);
    expectDetailRefusal(
      await session.call('flow_document_body', {
        root: [fx.root], doc_id: oldSensitiveDocId, revision: oldSensitiveRevision, locator: SENSITIVE_REL,
        snapshot_id: snapshotA, project_id: alpha.projectId, batch: BATCH,
      }),
      'sensitive_path',
      allMarkers,
    );

    // Session still readable after the historical refusals.
    const afterHistory = toolJson(await session.call('flow_project_status', listArgs(fx)));
    assert.equal(afterHistory.snapshotId, envelopeB.snapshotId);

    // Inert active content: returned verbatim, flagged, no fetch; body from the permitted document only.
    const beforeActive = observe(fx);
    const activeMsg = await session.call('flow_document_body', detailArgs(fx, String(envelopeB.snapshotId), alpha, activeDoc, activeEvidence.revision));
    assert.equal(activeMsg.result.isError, undefined);
    const activeDetail = toolJson(activeMsg);
    assert.equal(activeDetail.body, activeText('alpha'), 'active body is returned verbatim, never rewritten');
    assert.ok(activeDetail.body.includes('<script>window.__C5_ACTIVE__ = "ACTIVE-SCRIPT-MARKER";</script>'));
    assert.ok(activeDetail.body.includes('<iframe src="https://c5.invalid/frame"></iframe>'));
    assert.equal(activeDetail.activeContent.renderHint, 'inert');
    assert.equal(activeDetail.activeContent.htmlActiveElements, true);
    assert.ok(activeDetail.activeContent.externalLinks >= 1);
    assert.ok(activeDetail.activeContent.remoteImages >= 1);
    assert.equal(activeDetail.snapshotStale, false);
    assert.deepEqual(observe(fx), beforeActive, 'active content read does not fetch, write or change git state');

    // Static boundary facts: adapter has no network module/fetch; child env has no proxy/authorization override.
    const detailSource = readFileSync(DETAIL, 'utf8');
    assert.doesNotMatch(detailSource, /node:(http|https|net|dns|tls)/, 'adapter imports no network module');
    assert.doesNotMatch(detailSource, /\bfetch\s*\(/, 'adapter calls no fetch');
    for (const key of Object.keys(fx.env)) assert.doesNotMatch(key, /PROXY|FLOW_PROJECT_STATUS_ROOTS|PROJECT_FLOW_(CLI|OBS_DETAIL)/, 'whitelist env has no proxy/override');
    assert.ok(activeDetail.body.includes('https://c5.invalid/'), 'external references stay text on the reserved .invalid TLD');

    assertAllowedCalls(session);
  } finally {
    await session?.close();
    rmSync(fx.base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
