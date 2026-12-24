import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync, cpSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  PATH_REGISTRY,
  LayoutPathError,
  LayoutLocatorError,
  generateLayoutPath,
  classifyLayoutPath,
  getLayoutEntry,
  listLayoutEntries,
  getLayoutPolicy,
  locateLayoutWorkspace,
  LAYOUT_GIT_TIMEOUT_MS,
  LAYOUT_GIT_MAX_BUFFER,
} from '../src/core/fixed-layout.ts';
import type { LayoutGitProbe, LayoutRegistryEntry } from '../src/core/fixed-layout.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';
import { deriveProjectKey } from '../src/core/job-journal.ts';

const repoRoot = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
// Historical PF-LAYOUT-01 baseline S01 was fe9446e924012c45ef198c2519c08fdb071712c9.
// C7 binds to the current clone's resolved commit/tree snapshot instead of S01.
const originalTmpdirReal = realpathSync(tmpdir());
const originalOwnerUid = typeof process.getuid === 'function' ? process.getuid() : null;
const changedEnvKeys = ['HOME', 'FLOW_HOME', 'TMPDIR', 'XDG_CACHE_HOME', 'GIT_CONFIG_NOSYSTEM', 'GIT_CONFIG_GLOBAL', 'GIT_TERMINAL_PROMPT'] as const;
const deletedEnvKeys = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG_COUNT'] as const;
const savedProcessEnv = new Map<string, string | undefined>();
for (const key of [...changedEnvKeys, ...deletedEnvKeys]) savedProcessEnv.set(key, process.env[key]);
const fixtureSandbox = mkdtempSync(join(originalTmpdirReal, 'pf-layout-01-test-'));
const sandboxInitStat = lstatSync(fixtureSandbox);
assert.equal(sandboxInitStat.isDirectory() && !sandboxInitStat.isSymbolicLink(), true);
assert.equal(realpathSync(fixtureSandbox), fixtureSandbox);
assert.equal(dirname(fixtureSandbox), originalTmpdirReal);
const isoHome = join(fixtureSandbox, 'home');
const isoFlow = join(fixtureSandbox, 'flow-home');
const isoCache = join(fixtureSandbox, 'cache');
for (const dir of [isoHome, isoFlow, isoCache]) mkdirSync(dir);
writeFileSync(join(isoFlow, 'sentinel.txt'), 'pf-layout-01 isolated FLOW_HOME sentinel\n');
const isoEnv: NodeJS.ProcessEnv = {
  ...process.env,
  HOME: isoHome,
  FLOW_HOME: isoFlow,
  TMPDIR: fixtureSandbox,
  XDG_CACHE_HOME: isoCache,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_TERMINAL_PROMPT: '0',
  LC_ALL: 'C',
};
for (const key of changedEnvKeys) {
  process.env[key] = isoEnv[key];
}
for (const key of deletedEnvKeys) {
  delete process.env[key];
}
const snapshotCommit = runGit(repoRoot, ['rev-parse', 'HEAD^{commit}']);
const snapshotTree = runGit(repoRoot, ['rev-parse', snapshotCommit + '^{tree}']);

after(() => {
  try {
    if (existsSync(fixtureSandbox)) {
      const st = lstatSync(fixtureSandbox);
      const valid = basename(fixtureSandbox).startsWith('pf-layout-01-test-')
        && st.isDirectory()
        && !st.isSymbolicLink()
        && realpathSync(fixtureSandbox) === fixtureSandbox
        && realpathSync(dirname(fixtureSandbox)) === originalTmpdirReal
        && Number(st.dev) === Number(sandboxInitStat.dev)
        && Number(st.ino) === Number(sandboxInitStat.ino)
        && (originalOwnerUid === null || st.uid === originalOwnerUid);
      if (!valid) {
        throw new Error('Refusing to clean pf-layout-01 sandbox: identity drift detected at ' + fixtureSandbox);
      }
      rmSync(fixtureSandbox, { recursive: true, force: true });
    }
  } finally {
    for (const [key, value] of savedProcessEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function runGit(cwd: string, args: string[], extraEnv: NodeJS.ProcessEnv = {}): string {
  const out = execFileSync('git', ['--no-optional-locks', '-c', 'core.quotePath=false', ...args], {
    cwd,
    env: { ...isoEnv, ...extraEnv },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  });
  return String(out).trimEnd();
}

function directGitProbe(): LayoutGitProbe {
  return (request) => {
    const out = execFileSync('git', [...request.args], {
      cwd: request.cwd,
      env: request.env,
      encoding: 'utf8',
      timeout: request.timeoutMs,
      maxBuffer: request.maxBuffer,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });
    return String(out);
  };
}

interface Fixture { root: string; mainRoot: string; linkedRoot: string; mainSub: string; linkedSub: string; }

function makeGitFixture(label: string): Fixture {
  const root = mkdtempSync(join(fixtureSandbox, label + '-'));
  const mainRoot = join(root, 'main 树 root');
  const linkedRoot = join(root, 'linked 工作树 root');
  const mainSub = join(mainRoot, '子目录 with spaces');
  const linkedSub = join(linkedRoot, '子目录 with spaces');
  mkdirSync(mainRoot);
  mkdirSync(mainSub, { recursive: true });
  writeFileSync(join(mainRoot, 'README fixture.md'), 'layout fixture\n');
  writeFileSync(join(mainSub, '工作笔记 01.md'), 'main tree content\n');
  runGit(mainRoot, ['init', '-q', '-b', 'main']);
  runGit(mainRoot, ['add', '-A']);
  runGit(mainRoot, ['-c', 'user.name=PF Layout Test', '-c', 'user.email=layout@example.test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fixture baseline']);
  runGit(mainRoot, ['worktree', 'add', '-q', '-b', 'linked-branch', linkedRoot, 'HEAD']);
  mkdirSync(linkedSub, { recursive: true });
  writeFileSync(join(linkedSub, 'linked note.txt'), 'linked tree untracked\n');
  return { root, mainRoot, linkedRoot, mainSub, linkedSub };
}

function treeEntries(root: string, skipTopGit = false): Array<{ path: string; type: string; size?: number; sha?: string }> {
  const out: Array<{ path: string; type: string; size?: number; sha?: string }> = [];
  const visit = (dir: string, prefix: string): void => {
    for (const name of readdirSync(dir).sort()) {
      if (prefix === '' && skipTopGit && name === '.git') continue;
      const full = join(dir, name);
      const rel = prefix === '' ? name : prefix + '/' + name;
      const st = lstatSync(full);
      if (st.isDirectory()) {
        out.push({ path: rel, type: 'dir' });
        visit(full, rel);
      } else if (st.isFile()) {
        const bytes = readFileSync(full);
        out.push({ path: rel, type: 'file', size: bytes.length, sha: sha256(bytes) });
      } else {
        out.push({ path: rel, type: 'other' });
      }
    }
  };
  visit(root, '');
  return out;
}

function fileMap(root: string): Map<string, { type: string; size?: number; sha?: string }> {
  const map = new Map<string, { type: string; size?: number; sha?: string }>();
  for (const item of treeEntries(root)) map.set(item.path, { type: item.type, size: item.size, sha: item.sha });
  return map;
}

function rawRegistryEntry(entry: LayoutRegistryEntry): Record<string, unknown> {
  const record = entry as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of ['id', 'root', 'template', 'owner', 'read', 'write', 'git', 'policy', 'state', 'constraint']) {
    if (Object.hasOwn(record, key)) out[key] = record[key];
  }
  return out;
}

function generateError(id: unknown, params: unknown): LayoutPathError {
  const call = generateLayoutPath as unknown as (a: unknown, b: unknown) => unknown;
  try {
    call(id, params);
  } catch (error) {
    assert.ok(error instanceof LayoutPathError, 'expected LayoutPathError, got ' + String(error));
    assert.ok(typeof error.code === 'string' && error.code.length > 0);
    assert.ok(typeof error.stage === 'string' && error.stage.length > 0);
    assert.ok(typeof error.message === 'string' && error.message.length > 0);
    assert.ok(error.message.includes(error.stage), 'message names stage: ' + error.message);
    assert.equal('path' in error, false);
    return error;
  }
  assert.fail('expected generation error for ' + String(id));
}

function locateError(startDir: string, options: Parameters<typeof locateLayoutWorkspace>[1] = {}): LayoutLocatorError {
  try {
    locateLayoutWorkspace(startDir, options);
  } catch (error) {
    assert.ok(error instanceof LayoutLocatorError, 'expected LayoutLocatorError, got ' + String(error));
    assert.ok(typeof error.code === 'string' && error.code.length > 0);
    assert.ok(typeof error.stage === 'string' && error.stage.length > 0);
    assert.ok(typeof error.reason === 'string' && error.reason.length > 0);
    assert.ok(error.message.includes(error.stage + ':'), 'message names stage: ' + error.message);
    return error;
  }
  assert.fail('expected locator error for ' + startDir);
}

test('C1 registry: 122 original rows, policy/role validation, 92 resolvable / 30 describe-only, copies and contract', () => {
  const registry = PATH_REGISTRY as any;
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.contract, 'PF-FIXED-LAYOUT-v2');
  assert.equal(registry.status, 'draft_unsigned');
  assert.equal(registry.entries.length, 122);
  assert.equal(Object.keys(registry.roots).length, 9);
  assert.equal(Object.keys(registry.roles).length, 12);
  assert.deepEqual(registry.policyFields, ['retention', 'backup', 'cleanup']);
  assert.equal(Object.keys(registry.policy).length, 8);
  for (const code of Object.keys(registry.policy)) {
    const triple = registry.policy[code];
    assert.equal(triple.length, 3, 'policy triple ' + code);
    for (const text of triple) assert.ok(typeof text === 'string' && text.length > 0);
  }
  const ids = new Set<string>();
  const counts: Record<string, number> = {};
  const states: Record<string, number> = {};
  let resolvable = 0;
  let describeOnly = 0;
  for (const entry of registry.entries) {
    assert.ok(typeof entry.id === 'string' && entry.id.length > 0);
    assert.equal(ids.has(entry.id), false, 'duplicate id ' + entry.id);
    ids.add(entry.id);
    counts[entry.root] = (counts[entry.root] ?? 0) + 1;
    states[entry.state] = (states[entry.state] ?? 0) + 1;
    assert.ok(Object.hasOwn(registry.roots, entry.root), entry.id + ' root');
    assert.ok(typeof entry.template === 'string' && entry.template.length > 0);
    assert.ok(Object.hasOwn(registry.roles, entry.owner), entry.id + ' owner');
    assert.ok(Array.isArray(entry.read));
    for (const role of entry.read) assert.ok(Object.hasOwn(registry.roles, role), entry.id + ' read role');
    if (entry.write !== 'none') {
      assert.ok(Array.isArray(entry.write), entry.id + ' write');
      for (const role of entry.write) assert.ok(Object.hasOwn(registry.roles, role), entry.id + ' write role');
    }
    assert.ok(['tracked', 'ignored', 'preserve', 'external', 'git-managed', 'transient'].includes(entry.git), entry.id + ' git');
    assert.ok(Object.hasOwn(registry.policy, entry.policy), entry.id + ' policy');
    assert.ok(['existing', 'proposed', 'legacy'].includes(entry.state), entry.id + ' state');
    assert.equal(entry.version, 1, entry.id + ' version');
    assert.ok(['resolvable', 'describe-only'].includes(entry.capability), entry.id + ' capability');
    assert.ok(typeof entry.note === 'string' && entry.note.length > 0, entry.id + ' note');
    if (entry.capability === 'resolvable') resolvable += 1;
    if (entry.capability === 'describe-only') {
      describeOnly += 1;
      assert.ok(typeof entry.rejectionReason === 'string' && entry.rejectionReason.length > 0, entry.id + ' rejectionReason');
    }
  }
  assert.deepEqual(counts, { C: 34, W: 50, H: 4, J: 13, R: 2, K: 9, G: 5, D: 4, O: 1 });
  assert.deepEqual(states, { existing: 65, proposed: 51, legacy: 6 });
  assert.equal(resolvable, 92);
  assert.equal(describeOnly, 30);
  assert.equal(sha256(JSON.stringify(registry.entries.map(rawRegistryEntry))), 'c2195785a1f29f1b1e8d12503764d95ba6829965e97c334749d037120f18e05e');
  for (const id of ['task', 'book', 'receipt', 'latest-gate', 'draft-task', 'issued-task', 'tree', 'attempt', 'operation', 'review-pack', 'runner', 'events']) {
    const entry = getLayoutEntry(id);
    assert.ok(entry, 'required template ' + id);
    assert.equal(entry.capability, 'resolvable', 'required template resolvable ' + id);
  }
  assert.equal(getLayoutEntry('does-not-exist'), undefined);
  assert.equal(listLayoutEntries().length, 122);
  assert.equal(listLayoutEntries('C').length, 34);
  assert.equal(getLayoutPolicy('V')?.retention.length! > 0, true);
  assert.equal(getLayoutPolicy('missing'), undefined);
  assert.ok(Object.isFrozen(registry));
  assert.ok(Object.isFrozen(registry.entries));
  assert.ok(Object.isFrozen(registry.entries[0]));
  const mutableEntry = getLayoutEntry('task') as any;
  mutableEntry.root = 'W';
  mutableEntry.read.push('__mutated__');
  assert.equal(getLayoutEntry('task')?.root, 'C');
  assert.equal(getLayoutEntry('task')?.read.includes('__mutated__'), false);
  const mutableList = listLayoutEntries('C') as any;
  mutableList.pop();
  assert.equal(listLayoutEntries('C').length, 34);
  const mutablePolicy = getLayoutPolicy('V') as any;
  mutablePolicy.retention = 'mutated';
  assert.notEqual(getLayoutPolicy('V')?.retention, 'mutated');
  const contract = readFileSync(join(repoRoot, 'docs/engineering/plans/PF-FIXED-LAYOUT.md'), 'utf8');
  assert.match(contract, /PF 固定布局合同 v2/);
  assert.match(contract, /E1/);
  assert.match(contract, /PF-LAYOUT-01/);
});

const SAMPLE: Record<string, string | number> = {
  file: 'sample-file.md', report: 'sample-report', taskId: 'PF-LAYOUT-01', runId: 'r-1', attempt: 2, n: 3,
  sourceId: 'source-1', sessionId: 'session-1', approvalId: 'approval-1', revisionId: 'revision-1', fixtureId: 'fixture-1',
  operationId: 'operation-1', batchId: 'batch-1', exportId: 'export-1', backupId: 'backup-1', kind: 'run', resourceId: 'resource-1',
  notificationEventId: 'notification-1', txId: 'tx-1', cloneKey: 'sample-project-0123456789abcdef', projectKey: 'a'.repeat(64),
  date: '2026-12-19', ext: 'md', topic: 'sample-topic',
};

function slotsOf(template: string): string[] {
  const result: string[] = [];
  for (const match of template.matchAll(/<([^>]+)>/g)) result.push(match[1]);
  return result;
}

function paramsFor(template: string): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  for (const slot of slotsOf(template)) {
    assert.ok(Object.hasOwn(SAMPLE, slot), 'test sample missing for slot ' + slot);
    params[slot] = SAMPLE[slot];
  }
  return params;
}

function expectedPath(template: string, params: Record<string, string | number>): string {
  let out = template;
  for (const [key, value] of Object.entries(params)) out = out.split('<' + key + '>').join(String(value));
  return out;
}

test('C2 positive paths: all 92 resolvable rows round-trip, stable repeats, boundaries and required examples', () => {
  const registryBefore = JSON.stringify(PATH_REGISTRY);
  for (const entry of PATH_REGISTRY.entries) {
    if (entry.capability !== 'resolvable') continue;
    const params = paramsFor(entry.template);
    const paramsBefore = JSON.stringify(params);
    const expected = expectedPath(entry.template, params);
    const location = generateLayoutPath(entry.id, params);
    assert.equal(location.id, entry.id, entry.id);
    assert.equal(location.root, entry.root, entry.id);
    assert.equal(location.template, entry.template, entry.id);
    assert.equal(location.path, expected, entry.id);
    assert.equal(location.kind, entry.template.endsWith('/') ? 'directory' : 'file', entry.id);
    assert.deepEqual(location.params, params, entry.id);
    assert.equal(JSON.stringify(params), paramsBefore, entry.id + ' input unchanged');
    assert.ok(Object.isFrozen(location), entry.id + ' result frozen');
    assert.ok(Object.isFrozen(location.params), entry.id + ' params frozen');
    assert.deepEqual(generateLayoutPath(entry.id, params), location, entry.id + ' repeat stable');
    const classified = classifyLayoutPath(entry.root, expected);
    assert.equal(classified.ok, true, entry.id + ' classify');
    if (!classified.ok) continue;
    assert.equal(classified.id, entry.id, entry.id);
    assert.equal(classified.root, entry.root, entry.id);
    assert.equal(classified.template, entry.template, entry.id);
    assert.equal(classified.path, expected, entry.id);
    assert.equal(classified.kind, location.kind, entry.id);
    assert.deepEqual(classified.params, params, entry.id);
    assert.ok(Object.isFrozen(classified), entry.id + ' classification frozen');
    const again = generateLayoutPath(classified.id, classified.params);
    assert.equal(again.path, expected, entry.id + ' round-trip regenerate');
  }
  const examples: Array<[string, Record<string, string | number>, string]> = [
    ['task', { taskId: 'PF-LAYOUT-01' }, 'docs/engineering/tasks/PF-LAYOUT-01.task.json'],
    ['book', { taskId: 'PF-LAYOUT-01' }, 'docs/engineering/tasks/任务书-PF-LAYOUT-01.md'],
    ['receipt', { taskId: 'PF-LAYOUT-01' }, 'docs/engineering/tasks/交付-PF-LAYOUT-01.md'],
    ['latest-gate', {}, 'docs/engineering/evidence/gate-latest.json'],
    ['draft-task', { sessionId: 'session-1', taskId: 'PF-LAYOUT-01', n: 2 }, '.pf/authoring/drafts/session-1/PF-LAYOUT-01/v2/PF-LAYOUT-01.task.json'],
    ['issued-task', { taskId: 'PF-LAYOUT-01', n: 3 }, '.pf/authoring/issued/PF-LAYOUT-01/v3/PF-LAYOUT-01.task.json'],
    ['tree', { runId: 'r-1', attempt: 2 }, '.pf/worktrees/r-1/2/'],
    ['attempt', { runId: 'r-1', attempt: 2 }, '.pf/runs/r-1/attempts/2/manifest.json'],
    ['operation', { operationId: 'operation-1' }, '.pf/operations/operation-1/manifest.json'],
    ['review-pack', { batchId: 'batch-1', exportId: 'export-1' }, '.pf/exports/batch-1/export-1/review.md'],
    ['runner', { cloneKey: 'sample-project-0123456789abcdef' }, 'runner-ledger/projects/sample-project-0123456789abcdef/docs/engineering/evidence/agent-runs.jsonl'],
    ['events', { projectKey: 'a'.repeat(64) }, 'projects/' + 'a'.repeat(64) + '/events.jsonl'],
  ];
  for (const [id, params, expected] of examples) {
    const request = { ...params };
    assert.equal(generateLayoutPath(id, request).path, expected, id);
    assert.deepEqual(request, params, id + ' params untouched');
  }
  const prefix = '.pf/authoring/drafts/session-1/PF-LAYOUT-01/v';
  for (const [taskId, n] of [['PF-LAYOUT-01', 2], ['pf_layout-01', 3]] as Array<[string, number]>) {
    const scope = taskId === 'PF-LAYOUT-01' ? 'session-1' : 'session-2';
    const target = '.pf/authoring/drafts/' + scope + '/' + taskId + '/v' + n + '/' + taskId + '.task.json';
    assert.equal(generateLayoutPath('draft-task', { sessionId: scope, taskId, n }).path, target);
    assert.ok(prefix.length > 0);
  }
  const maxInt = generateLayoutPath('draft-task', { sessionId: 'session-1', taskId: 'PF-LAYOUT-01', n: Number.MAX_SAFE_INTEGER });
  assert.equal(classifyLayoutPath('W', maxInt.path).ok, true);
  const leap = generateLayoutPath('evidence-flat', { topic: 'topic-1', date: '2024-02-29', ext: 'md' });
  assert.equal(classifyLayoutPath('C', leap.path).ok, true);
  const unicode = generateLayoutPath('design', { file: '中文-方案_v2.md' });
  assert.equal(unicode.path, 'docs/design/中文-方案_v2.md');
  assert.equal(classifyLayoutPath('C', unicode.path).ok, true);
  const keyOnly = generateLayoutPath('runner', { cloneKey: '0123456789abcdef' });
  assert.equal(classifyLayoutPath('H', keyOnly.path).ok, true);
  const cloneName = generateLayoutPath('runner', { cloneKey: 'Name.with_parts-0123456789abcdef' });
  assert.equal(classifyLayoutPath('H', cloneName.path).ok, true);
  assert.equal(classifyLayoutPath('C', 'docs/engineering/evidence/gate-latest.json').ok, true);
  assert.equal((classifyLayoutPath('C', 'docs/engineering/evidence/gate-latest.json') as any).id, 'latest-gate');
  assert.equal((classifyLayoutPath('C', 'docs/engineering/evidence/runs.jsonl') as any).id, 'command-log');
  assert.equal((classifyLayoutPath('W', '.pf/layout.json') as any).id, 'layout');
  assert.equal((classifyLayoutPath('W', '.pf/worktrees/r-1/2/') as any).id, 'tree');
  assert.equal((classifyLayoutPath('W', '.pf/tmp/operations/2/') as any).id, 'operation-tmp');
  assert.equal((classifyLayoutPath('W', '.pf/tmp/operations2/2/') as any).id, 'tmp');
  assert.equal((classifyLayoutPath('C', 'docs/engineering/evidence/model-feedback/r-1.json') as any).id, 'feedback');
  assert.equal((classifyLayoutPath('C', 'docs/engineering/evidence/model-feedback/r-1.events.jsonl') as any).id, 'feedback-events');
  assert.equal((classifyLayoutPath('C', 'docs/engineering/evidence/PF-LAYOUT-01/manifest.json') as any).id, 'task-manifest');
  for (const [root, path] of [
    ['W', 'docs/engineering/tasks/PF-LAYOUT-01.task.json'],
    ['C', '.pf/layout.json'],
    ['H', '.pf/worktrees/r-1/2/'],
    ['J', 'runner-ledger/projects/sample-project-0123456789abcdef/docs/engineering/evidence/agent-runs.jsonl'],
  ] as Array<[string, string]>) {
    assert.equal(classifyLayoutPath(root, path).ok, false, 'cross-root ' + root + ' ' + path);
  }
  for (const path of [
    '.pf/worktrees/r-1/2/deeper/file.txt', 'docs/engineering/evidence/PF-LAYOUT-01/other.json',
    'docs/engineering/evidence/PF-LAYOUT-01/sub/manifest.json', 'docs/kit/extra', '.pf/operations/operation-1/',
    '.pf/tmp/operations/2/extra.txt', 'docs/engineering/plans/sub/a.md', 'docs/design/a.md/extra',
  ]) {
    for (const root of ['C', 'W']) {
      const result = classifyLayoutPath(root, path);
      assert.equal(result.ok, false, 'outside registered boundary ' + path);
      if (!result.ok) assert.equal(result.reason, 'unknown', path);
    }
  }
  assert.equal(JSON.stringify(PATH_REGISTRY), registryBefore);
});

test('C3 generator negatives: raw invalid names, types, ranges, reserved slots and describe-only refusals', () => {
  const cases: Array<{ label: string; id: unknown; params: unknown; code: string }> = [];
  const add = (label: string, id: unknown, params: unknown, code: string): void => { cases.push({ label, id, params, code }); };
  add('non-string id', 42, {}, 'INVALID_TEMPLATE_ID');
  add('null id', null, {}, 'INVALID_TEMPLATE_ID');
  add('empty id', '', {}, 'INVALID_TEMPLATE_ID');
  add('blank id', '   ', {}, 'INVALID_TEMPLATE_ID');
  add('unknown id', 'not-a-template', {}, 'UNKNOWN_TEMPLATE');
  add('padded unknown id', ' task', {}, 'UNKNOWN_TEMPLATE');
  add('missing task param', 'task', {}, 'MISSING_PARAM');
  add('undefined params task', 'task', undefined, 'MISSING_PARAM');
  add('extra param', 'task', { taskId: 'PF-LAYOUT-01', extra: 'x' }, 'UNKNOWN_PARAM');
  add('null params', 'task', null, 'INVALID_PARAMS');
  add('array params', 'task', [], 'INVALID_PARAMS');
  add('string params', 'task', 'x', 'INVALID_PARAMS');
  add('number params', 'task', 4, 'INVALID_PARAMS');
  add('wrong taskId type', 'task', { taskId: 5 }, 'INVALID_PARAM_TYPE');
  add('wrong attempt type', 'tree', { runId: 'r-1', attempt: '2' }, 'INVALID_PARAM_TYPE');
  add('wrong numeric string type', 'draft-task', { sessionId: 'session-1', taskId: 'PF-LAYOUT-01', n: '2' }, 'INVALID_PARAM_TYPE');
  for (const bad of ['', 'has space', 'dot.name', '中文', 'a/b', 'a\\b', 'a'.repeat(129), 'a\u0000b']) {
    add('bad taskId ' + JSON.stringify(bad.slice(0, 24)), 'task', { taskId: bad }, 'INVALID_PARAM_VALUE');
  }
  for (const [label, value, code] of [
    ['zero', 0, 'INVALID_PARAM_VALUE'], ['negative', -1, 'INVALID_PARAM_VALUE'], ['negative zero', -0, 'INVALID_PARAM_VALUE'],
    ['fraction', 1.5, 'INVALID_PARAM_VALUE'], ['NaN', NaN, 'INVALID_PARAM_VALUE'], ['Infinity', Infinity, 'INVALID_PARAM_VALUE'],
    ['unsafe integer', Number.MAX_SAFE_INTEGER + 1, 'INVALID_PARAM_VALUE'], ['string', '2', 'INVALID_PARAM_TYPE'], ['boolean', true, 'INVALID_PARAM_TYPE'],
  ] as Array<[string, unknown, string]>) {
    add('draft n ' + label, 'draft-task', { sessionId: 'session-1', taskId: 'PF-LAYOUT-01', n: value }, code);
    add('tree attempt ' + label, 'tree', { runId: 'r-1', attempt: value }, code);
  }
  for (const date of ['', '2026-02-30', '2025-02-29', '0000-01-01', '2026-13-01', '2026-00-01', '2026-01-00', '2026-1-01', '2026/01/01', 'nineteen']) {
    add('bad date ' + date, 'evidence-flat', { topic: 'topic-1', date, ext: 'md' }, 'INVALID_PARAM_VALUE');
  }
  for (const badExt of ['', 'MD', '.md', 'm-d', 'a'.repeat(11), 'md/']) {
    add('bad ext ' + badExt, 'evidence-flat', { topic: 'topic-1', date: '2026-12-19', ext: badExt }, 'INVALID_PARAM_VALUE');
  }
  for (const badFile of ['', '.hidden', 'a/b', 'a..b', 'name.', 'has space', 'a'.repeat(129), 'a\u0000b', 'a\\b']) {
    add('bad filename ' + JSON.stringify(badFile.slice(0, 24)), 'design', { file: badFile }, 'INVALID_PARAM_VALUE');
    add('bad report ' + JSON.stringify(badFile.slice(0, 24)), 'audit-report', { report: badFile }, 'INVALID_PARAM_VALUE');
  }
  for (const badClone of ['', '0123456789abcde', '0123456789ABCDEF', 'bad name-0123456789abcdef', '-name-0123456789abcdef', 'a'.repeat(41) + '-0123456789abcdef', 'name-0123456789abcdeg', 'name.0123456789abcdef']) {
    add('bad cloneKey ' + JSON.stringify(badClone.slice(0, 24)), 'runner', { cloneKey: badClone }, 'INVALID_PARAM_VALUE');
  }
  for (const badKey of ['', 'a'.repeat(63), 'a'.repeat(65), 'A'.repeat(64), 'g'.repeat(64), 'a'.repeat(63) + '/']) {
    add('bad projectKey ' + JSON.stringify(badKey.slice(0, 24)), 'events', { projectKey: badKey }, 'INVALID_PARAM_VALUE');
  }
  add('reserved task-evidence', 'task-evidence', { taskId: 'model-feedback' }, 'RESERVED_NAME');
  add('reserved task-manifest', 'task-manifest', { taskId: 'model-feedback' }, 'RESERVED_NAME');
  add('reserved tmp', 'tmp', { runId: 'operations', attempt: 2 }, 'RESERVED_NAME');
  for (const entry of PATH_REGISTRY.entries) {
    if (entry.capability === 'describe-only') add('describe-only ' + entry.id, entry.id, {}, 'DESCRIBE_ONLY');
  }
  for (const item of cases) {
    const error = generateError(item.id, item.params);
    assert.equal(error.code, item.code, item.label + ': ' + error.message);
  }
});

test('C3 classifier negatives: raw checks before normalization, boundaries, reserved names and mismatch', () => {
  type Case = { label: string; root: unknown; path: unknown; code?: string; reason?: string };
  const cases: Case[] = [];
  const add = (label: string, root: unknown, path: unknown, code?: string, reason?: string): void => { cases.push({ label, root, path, code, reason }); };
  add('bad root', 'X', '.pf/layout.json', 'INVALID_ROOT', 'invalid');
  add('lowercase root', 'w', '.pf/layout.json', 'INVALID_ROOT', 'invalid');
  add('non-string root', null, '.pf/layout.json', 'INVALID_ROOT', 'invalid');
  add('non-string path', 'C', 42, 'INVALID_PATH', 'invalid');
  add('empty path', 'C', '', 'EMPTY_PATH', 'invalid');
  add('space', 'C', 'docs/engineering/plans/ bad.md', 'WHITESPACE_PATH', 'invalid');
  add('tab control', 'C', 'docs/engineering/plans/\ta.md', 'CONTROL_CHARACTER', 'invalid');
  add('newline', 'C', 'docs/engineering/plans/a.md\n', 'CONTROL_CHARACTER', 'invalid');
  add('NUL', 'C', 'docs/engineering/plans/a.md\u0000x', 'CONTROL_CHARACTER', 'invalid');
  add('backslash', 'C', 'docs\\engineering\\tasks\\PF-LAYOUT-01.task.json', 'BACKSLASH_PATH', 'invalid');
  add('absolute', 'C', '/private/tmp/repo/docs/engineering/plans/a.md', 'ABSOLUTE_PATH', 'invalid');
  add('drive', 'C', 'C:/repo/docs/engineering/plans/a.md', 'DRIVE_PATH', 'invalid');
  add('UNC', 'C', '//server/share/docs/engineering/plans/a.md', 'UNC_PATH', 'invalid');
  add('empty segment inner', 'C', 'docs//engineering/plans/a.md', 'EMPTY_SEGMENT', 'invalid');
  add('empty segment trailing double', 'W', '.pf/worktrees/r-1/2//', 'EMPTY_SEGMENT', 'invalid');
  add('dot segment', 'C', './docs/engineering/plans/a.md', 'DOT_SEGMENT', 'invalid');
  add('parent segment', 'C', 'docs/engineering/plans/../a.md', 'PARENT_SEGMENT', 'invalid');
  add('parent encoded is not normalized', 'C', 'docs/engineering/plans/%2e%2e.md', 'INVALID_PARAM_VALUE', 'invalid');
  add('unregistered parent segment', 'W', '.pf/worktrees/r-1/2/../../x', 'PARENT_SEGMENT', 'invalid');
  add('file trailing slash static', 'C', 'docs/engineering/README.md/', 'TRAILING_SLASH_FOR_FILE', 'invalid');
  add('file trailing slash dynamic', 'C', 'docs/engineering/plans/a.md/', 'TRAILING_SLASH_FOR_FILE', 'invalid');
  add('file trailing slash task', 'C', 'docs/engineering/tasks/PF-LAYOUT-01.task.json/', 'TRAILING_SLASH_FOR_FILE', 'invalid');
  add('dir missing slash static', 'C', 'docs/kit', 'MISSING_TRAILING_SLASH', 'invalid');
  add('dir missing slash dynamic', 'W', '.pf/worktrees/r-1/2', 'MISSING_TRAILING_SLASH', 'invalid');
  add('history dir missing slash', 'W', '.pf/authoring/history/source-1/originals', 'MISSING_TRAILING_SLASH', 'invalid');
  add('reserved task-evidence directory', 'C', 'docs/engineering/evidence/model-feedback/', 'RESERVED_NAME', 'invalid');
  add('leading zero attempt', 'W', '.pf/worktrees/r-1/02/', 'INVALID_PARAM_VALUE', 'invalid');
  add('zero attempt', 'W', '.pf/worktrees/r-1/0/', 'INVALID_PARAM_VALUE', 'invalid');
  add('unsafe attempt', 'W', '.pf/worktrees/r-1/9007199254740992/', 'INVALID_PARAM_VALUE', 'invalid');
  add('leading zero version', 'W', '.pf/authoring/issued/PF-LAYOUT-01/v02/PF-LAYOUT-01.task.json', 'INVALID_PARAM_VALUE', 'invalid');
  add('zero version', 'W', '.pf/authoring/issued/PF-LAYOUT-01/v0/PF-LAYOUT-01.task.json', 'INVALID_PARAM_VALUE', 'invalid');
  add('draft repeated task mismatch', 'W', '.pf/authoring/drafts/session-1/PF-A/v2/PF-B.task.json', 'DUPLICATE_SLOT_MISMATCH', 'invalid');
  add('issued repeated task mismatch', 'W', '.pf/authoring/issued/PF-LAYOUT-01/v2/PF-OTHER.task.json', 'DUPLICATE_SLOT_MISMATCH', 'invalid');
  add('invalid date classified', 'C', 'docs/engineering/evidence/an-evidence-2026-02-30.md', 'INVALID_PARAM_VALUE', 'invalid');
  add('invalid run id in template', 'W', '.pf/runs/bad.id/attempts/2/manifest.json', 'INVALID_PARAM_VALUE', 'invalid');
  add('invalid task id in template', 'C', 'docs/engineering/evidence/task.with.dot/', 'INVALID_PARAM_VALUE', 'invalid');
  add('invalid evidence ext', 'C', 'docs/engineering/evidence/an-evidence-2026-12-19.MD', undefined, 'unknown');
  add('unknown close prefix', 'W', '.pf-old/worktrees/r-1/2/', undefined, 'unknown');
  add('unknown old worktrees', 'W', '.worktrees/r-1/', undefined, 'unknown');
  add('unknown old scratch', 'W', '.scratch/x', undefined, 'unknown');
  add('unknown old backups', 'W', '.backups/backup-1/', undefined, 'unknown');
  add('unknown old runs', 'C', 'docs/engineering/evidence/old-runs/r.jsonl', undefined, 'unknown');
  add('unknown describe cache', 'W', '.pf/cache/kind/key', undefined, 'unknown');
  add('unknown describe receiver', 'R', 'seen.jsonl', undefined, 'unknown');
  add('unknown describe provenance', 'H', 'experience/provenance/x.json', undefined, 'unknown');
  add('unknown managed tree', 'J', 'runs/r-1/a2/tree/', undefined, 'unknown');
  add('unknown evidence other file', 'C', 'docs/engineering/evidence/PF-LAYOUT-01/other.json', undefined, 'unknown');
  add('unknown nested manifest', 'C', 'docs/engineering/evidence/PF-LAYOUT-01/sub/manifest.json', undefined, 'unknown');
  add('unknown nested tree', 'W', '.pf/worktrees/r-1/2/extra/', undefined, 'unknown');
  add('unknown kit child', 'C', 'docs/kit/extra', undefined, 'unknown');
  add('unknown no-date evidence', 'C', 'docs/engineering/evidence/no-date.md', undefined, 'unknown');
  add('unknown partial version prefix', 'W', '.pf/authoring/issued/PF-LAYOUT-01/v/PF-LAYOUT-01.task.json', undefined, 'unknown');
  add('wrong root task', 'W', 'docs/engineering/tasks/PF-LAYOUT-01.task.json', undefined, 'unknown');
  add('wrong root layout', 'C', '.pf/layout.json', undefined, 'unknown');
  add('wrong root events', 'H', 'projects/' + 'a'.repeat(64) + '/events.jsonl', undefined, 'unknown');
  add('wrong root runner', 'J', 'runner-ledger/projects/sample-project-0123456789abcdef/docs/engineering/evidence/agent-runs.jsonl', undefined, 'unknown');
  for (const item of cases) {
    const call = classifyLayoutPath as unknown as (root: unknown, path: unknown) => any;
    const result = call(item.root, item.path);
    assert.equal(result.ok, false, item.label);
    if (result.ok) continue;
    assert.equal('path' in result, false, item.label + ' no usable path');
    assert.equal('template' in result, false, item.label + ' no usable template');
    assert.equal('params' in result, false, item.label + ' no usable params');
    assert.ok(typeof result.message === 'string' && result.message.length > 0, item.label + ' message');
    assert.ok(typeof result.code === 'string' && result.code.length > 0, item.label + ' code');
    if (item.code !== undefined) assert.equal(result.code, item.code, item.label + ': ' + result.message);
    if (item.reason !== undefined) assert.equal(result.reason, item.reason, item.label + ': ' + result.message);
  }
  assert.equal((classifyLayoutPath as any)('C').ok, false, 'undefined path is invalid');
  assert.equal((classifyLayoutPath as any)('C', undefined).code, 'INVALID_PATH');
});

test('C3 matched directory negatives without trailing slash preserve invalid reasons', () => {
  type Case = { label: string; root: string; path: string; reason: 'invalid' | 'unknown'; code: string };
  const cases: Case[] = [
    { label: 'missing slash plus zero attempt', root: 'W', path: '.pf/worktrees/r-1/0', reason: 'invalid', code: 'INVALID_PARAM_VALUE' },
    { label: 'missing slash plus leading-zero attempt', root: 'W', path: '.pf/worktrees/r-1/02', reason: 'invalid', code: 'INVALID_PARAM_VALUE' },
    { label: 'missing slash plus reserved evidence task id', root: 'C', path: 'docs/engineering/evidence/model-feedback', reason: 'invalid', code: 'RESERVED_NAME' },
    { label: 'missing slash plus reserved tmp run id', root: 'W', path: '.pf/tmp/operations/2', reason: 'invalid', code: 'RESERVED_NAME' },
    { label: 'unmatched issued version without slash stays unknown', root: 'W', path: '.pf/authoring/issued/PF-LAYOUT-01/v02', reason: 'unknown', code: 'UNKNOWN_PATH' },
    { label: 'unmatched issued path with slash stays unknown', root: 'W', path: '.pf/authoring/issued/PF-LAYOUT-01/v02/', reason: 'unknown', code: 'UNKNOWN_PATH' },
    { label: 'dotted illegal attempt in worktrees', root: 'W', path: '.pf/worktrees/r-1/a.b', reason: 'invalid', code: 'INVALID_PARAM_VALUE' },
    { label: 'fractional attempt in worktrees', root: 'W', path: '.pf/worktrees/r-1/2.5', reason: 'invalid', code: 'INVALID_PARAM_VALUE' },
    { label: 'dotted illegal run id in tmp', root: 'W', path: '.pf/tmp/r-1/a.b', reason: 'invalid', code: 'INVALID_PARAM_VALUE' },
  ];
  for (const item of cases) {
    const result = classifyLayoutPath(item.root, item.path);
    assert.equal(result.ok, false, item.label);
    if (result.ok) continue;
    assert.equal(result.reason, item.reason, item.label + ': ' + result.message);
    assert.equal(result.code, item.code, item.label + ': ' + result.message);
    assert.equal('path' in result, false, item.label + ' no usable path');
    assert.equal('template' in result, false, item.label + ' no usable template');
    assert.equal('params' in result, false, item.label + ' no usable params');
  }
  const withSlash = classifyLayoutPath('W', '.pf/tmp/operations/2/');
  assert.equal(withSlash.ok, true, 'reserved generic run id is still usable through operation-tmp with its slash');
  if (withSlash.ok) assert.equal(withSlash.id, 'operation-tmp');
});

test('C4 real temp non-bare Git: four start positions, linked worktree identity and existing APIs', () => {
  const fx = makeGitFixture('C4');
  const mainRoot = realpathSync(fx.mainRoot);
  const linkedRoot = realpathSync(fx.linkedRoot);
  const mainSub = realpathSync(fx.mainSub);
  const linkedSub = realpathSync(fx.linkedSub);
  const expectedCheckout = new Map([[mainRoot, mainRoot], [mainSub, mainRoot], [linkedRoot, linkedRoot], [linkedSub, linkedRoot]]);
  const expectedLinked = new Map([[mainRoot, false], [mainSub, false], [linkedRoot, true], [linkedSub, true]]);
  const commonSet = new Set<string>();
  const gitDirs = new Set<string>();
  for (const start of [mainRoot, mainSub, linkedRoot, linkedSub]) {
    for (let repeat = 0; repeat < 3; repeat += 1) {
      const located = locateLayoutWorkspace(start);
      const directRoot = realpathSync(runGit(start, ['rev-parse', '--path-format=absolute', '--show-toplevel']).replace(/\r?\n$/, ''));
      const directGit = realpathSync(runGit(start, ['rev-parse', '--absolute-git-dir']).replace(/\r?\n$/, ''));
      const directCommon = realpathSync(runGit(start, ['rev-parse', '--path-format=absolute', '--git-common-dir']).replace(/\r?\n$/, ''));
      assert.equal(located.checkoutRoot, expectedCheckout.get(start), 'checkoutRoot ' + start);
      assert.equal(located.checkoutRoot, directRoot, 'direct checkout ' + start);
      assert.equal(located.workspaceRoot, mainRoot, 'workspaceRoot ' + start);
      assert.equal(located.gitDir, directGit, 'direct gitDir ' + start);
      assert.equal(located.commonDir, directCommon, 'direct commonDir ' + start);
      assert.equal(located.commonDir, realpathSync(join(mainRoot, '.git')), 'common is main git dir');
      assert.equal(located.isLinked, expectedLinked.get(start), 'isLinked ' + start);
      if (expectedLinked.get(start)) assert.notEqual(located.gitDir, located.commonDir);
      else assert.equal(located.gitDir, located.commonDir);
      assert.ok(Object.isFrozen(located));
      assert.deepEqual(locateLayoutWorkspace(start), located, 'stable repeat ' + start);
      commonSet.add(located.commonDir);
      gitDirs.add(located.gitDir);
    }
  }
  assert.equal(commonSet.size, 1);
  assert.equal(commonSet.has(realpathSync(join(mainRoot, '.git'))), true);
  assert.equal(gitDirs.size, 2);
  assert.equal(gitDirs.has(realpathSync(join(mainRoot, '.git'))), true);
  const listed = runGit(mainRoot, ['worktree', 'list', '--porcelain']).split(/\r?\n/)
    .filter((line) => line.startsWith('worktree ')).map((line) => realpathSync(line.slice('worktree '.length)));
  assert.ok(listed.includes(mainRoot), 'git lists main worktree');
  assert.ok(listed.includes(linkedRoot), 'git lists linked worktree');
  assert.equal(runGit(mainRoot, ['rev-parse', '--is-bare-repository']), 'false');
  const linkedDirect = locateLayoutWorkspace(fx.linkedSub, {
    env: {
      ...isoEnv, GIT_DIR: '/nonexistent/poison.git', GIT_WORK_TREE: '/nonexistent/poison-tree',
      GIT_COMMON_DIR: '/nonexistent/poison-common', GIT_INDEX_FILE: '/nonexistent/poison-index',
      GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.bare', GIT_CONFIG_VALUE_0: 'true',
    },
  });
  assert.equal(linkedDirect.checkoutRoot, linkedRoot);
  assert.equal(linkedDirect.workspaceRoot, mainRoot);
  assert.equal(linkedDirect.isLinked, true);
  assert.equal(linkedDirect.commonDir, realpathSync(join(mainRoot, '.git')));
  const runnerOptions = { env: { ...isoEnv, FLOW_HOME: isoFlow }, homeDir: () => isoHome };
  const runner = runnerLedgerPaths(mainRoot, runnerOptions);
  assert.equal(runner.inWorktree, false, 'runner external ledger uses repository root');
  assert.equal(runner.root.startsWith(join(isoFlow, 'runner-ledger', 'projects') + sep), true);
  assert.equal(/^([A-Za-z0-9._-]+-)?[0-9a-f]{16}$/.test(basename(runner.root)), true);
  const runnerPath = runner.agentRuns;
  assert.equal(runnerPath.startsWith(isoFlow + sep), true);
  const runnerRel = relative(isoFlow, runnerPath).split(sep).join('/');
  const runnerClassified = classifyLayoutPath('H', runnerRel);
  assert.equal(runnerClassified.ok, true, 'existing runner path is registered');
  if (runnerClassified.ok) assert.equal(runnerClassified.id, 'runner');
  assert.equal(generateLayoutPath('runner', { cloneKey: basename(runner.root) }).path, runnerRel);
  const quotaRel = relative(isoFlow, runner.quota).split(sep).join('/');
  assert.equal(generateLayoutPath('quota', { cloneKey: basename(runner.root) }).path, quotaRel);
  const projectKey = deriveProjectKey({ commonDirToplevel: mainRoot, project: 'PF-LAYOUT-01 fixture' });
  assert.match(projectKey, /^[0-9a-f]{64}$/);
  const eventsPath = generateLayoutPath('events', { projectKey }).path;
  assert.equal(eventsPath, 'projects/' + projectKey + '/events.jsonl');
  assert.equal(classifyLayoutPath('J', eventsPath).ok, true);
  const otherKey = deriveProjectKey({ commonDirToplevel: mainRoot, project: 'PF-LAYOUT-01 different fixture' });
  assert.notEqual(otherKey, projectKey);
});

test('C5 real failures and controllable probe doubles fail closed and name a stage and reason', () => {
  const fx = makeGitFixture('C5');
  const mainRoot = realpathSync(fx.mainRoot);
  const linkedRoot = realpathSync(fx.linkedRoot);
  const nonRepo = join(fx.root, 'not-a-repository');
  mkdirSync(nonRepo);
  const nonRepoError = locateError(nonRepo);
  assert.equal(nonRepoError.code, 'NOT_A_REPOSITORY');
  assert.ok(nonRepoError.message.includes('not a git repository') || nonRepoError.reason.length > 0);
  const bare = join(fx.root, 'bare-repository.git');
  execFileSync('git', ['init', '-q', '--bare', bare], { env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(locateError(bare).code, 'BARE_REPOSITORY');
  const corrupt = join(fx.root, 'corrupt-pointer');
  mkdirSync(corrupt);
  writeFileSync(join(corrupt, '.git'), 'gitdir: /nonexistent/pf-layout-01-missing-git-dir\n');
  const corruptError = locateError(corrupt);
  assert.equal(corruptError.code, 'NOT_A_REPOSITORY');
  assert.equal(locateError(fx.mainRoot, { env: { ...isoEnv, PATH: '/nonexistent/pf-layout-01-no-git' } }).code, 'GIT_UNAVAILABLE');
  assert.equal(locateError(join(fx.root, 'missing-start')).code, 'START_DIRECTORY_UNAVAILABLE');
  assert.equal(locateError(join(fx.mainRoot, 'README fixture.md')).code, 'NOT_A_DIRECTORY');
  const missingArgResult = (() => {
    try { locateLayoutWorkspace(undefined as any); } catch (error) { return error; }
    return null;
  })();
  assert.ok(missingArgResult instanceof LayoutLocatorError);
  assert.equal((missingArgResult as LayoutLocatorError).code, 'INVALID_START_DIRECTORY');
  const realProbe = directGitProbe();
  const fault = (mutator: (request: Parameters<LayoutGitProbe>[0], fallback: string) => string, stageContains?: string): LayoutLocatorError =>
    locateError(fx.mainRoot, {
      probe: (request) => {
        if (stageContains !== undefined && !request.args.join(' ').includes(stageContains)) return realProbe(request);
        return mutator(request, realProbe(request));
      },
    });
  const gitfileFatal = (message: string): LayoutLocatorError => fault(() => {
    const error = new Error('synthetic gitfile failure') as NodeJS.ErrnoException & { status?: number; stderr?: string };
    error.status = 128;
    error.stderr = message + '\n';
    throw error;
  });
  assert.equal(gitfileFatal('fatal: not a git repository: /nonexistent/pf-layout-01-missing-git-dir').code, 'NOT_A_REPOSITORY');
  assert.equal(gitfileFatal('fatal: gitfile does not point to a valid repository: /tmp/pf-layout-01-missing-git-dir/.git').code, 'NOT_A_REPOSITORY');
  const timeoutError = fault((request) => {
    const error: NodeJS.ErrnoException & { killed?: boolean; signal?: string } = new Error('synthetic timeout');
    error.code = 'ETIMEDOUT';
    error.killed = true;
    error.signal = 'SIGTERM';
    void request;
    throw error;
  });
  assert.equal(timeoutError.code, 'GIT_TIMEOUT');
  const nonzeroError = fault((request) => {
    const error: NodeJS.ErrnoException & { status?: number; signal?: string; stderr?: string } = new Error('synthetic nonzero');
    error.status = 128;
    error.signal = undefined;
    error.stderr = 'fatal: synthetic nonzero failure\n';
    void request;
    throw error;
  });
  assert.equal(nonzeroError.code, 'GIT_PROBE_FAILED');
  assert.ok(nonzeroError.reason.includes('128') || nonzeroError.reason.includes('synthetic nonzero failure'));
  const emptyError = fault(() => '', '--show-toplevel');
  assert.equal(emptyError.code, 'MALFORMED_GIT_OUTPUT');
  const malformedError = fault(() => 'two\nlines\n', '--show-toplevel');
  assert.equal(malformedError.code, 'MALFORMED_GIT_OUTPUT');
  const mainProbeError = locateError(linkedRoot, {
    probe: (request) => {
      if (request.cwd === mainRoot && request.args.includes('--absolute-git-dir')) {
        const error = new Error('synthetic main verification failure') as NodeJS.ErrnoException & { status?: number; stderr?: string };
        error.status = 1;
        error.stderr = 'fatal: synthetic main verification failure\n';
        throw error;
      }
      return realProbe(request);
    },
  });
  assert.equal(mainProbeError.code, 'MAIN_WORKTREE_UNPROVABLE');
  const contradiction = locateError(linkedRoot, {
    probe: (request) => {
      if (request.cwd === mainRoot && request.args.includes('--show-toplevel')) return linkedRoot + '\n';
      return realProbe(request);
    },
  });
  assert.equal(contradiction.code, 'IDENTITY_CONTRADICTION');
  assert.ok(mainProbeError.message.includes(mainProbeError.stage));
  assert.equal(LAYOUT_GIT_TIMEOUT_MS, 5000);
  assert.equal(LAYOUT_GIT_MAX_BUFFER, 1024 * 1024);
  assert.equal(locateLayoutWorkspace(fx.mainRoot).workspaceRoot, mainRoot);
});

function gitStateSnapshot(cwd: string): Record<string, unknown> {
  const gitDir = realpathSync(runGit(cwd, ['rev-parse', '--absolute-git-dir']).replace(/\r?\n$/, ''));
  const commonDir = realpathSync(runGit(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']).replace(/\r?\n$/, ''));
  const excludePath = join(commonDir, 'info', 'exclude');
  const indexPath = join(gitDir, 'index');
  return {
    tree: treeEntries(cwd, true),
    head: runGit(cwd, ['rev-parse', 'HEAD']),
    status: runGit(cwd, ['status', '--porcelain=v1', '-uall', '--ignored']),
    worktrees: runGit(cwd, ['worktree', 'list', '--porcelain']),
    config: runGit(cwd, ['config', '--local', '--list']),
    exclude: existsSync(excludePath) ? sha256(readFileSync(excludePath)) : null,
    index: existsSync(indexPath) ? sha256(readFileSync(indexPath)) : null,
    gitDirTree: treeEntries(gitDir),
    commonDirTree: treeEntries(commonDir),
  };
}

test('C6 isolation: pure import/locator leave trees, git metadata, sentinels and directories byte-identical', () => {
  const fx = makeGitFixture('C6');
  const mainRoot = realpathSync(fx.mainRoot);
  const linkedRoot = realpathSync(fx.linkedRoot);
  const before = {
    sandbox: treeEntries(fixtureSandbox),
    isoFlow: treeEntries(isoFlow),
    main: gitStateSnapshot(mainRoot),
    linked: gitStateSnapshot(linkedRoot),
    sentinel: readFileSync(join(isoFlow, 'sentinel.txt'), 'utf8'),
    flowListing: readdirSync(isoFlow).sort(),
  };
  assert.equal(before.isoFlow.some((item) => item.path === 'sentinel.txt'), true);
  assert.equal(before.sandbox.some((item) => item.path.split('/').includes('.pf')), false);
  const realProbe = directGitProbe();
  const starts = [mainRoot, fx.mainSub, linkedRoot, fx.linkedSub];
  for (const start of starts) {
    for (let repeat = 0; repeat < 2; repeat += 1) {
      const located = locateLayoutWorkspace(start);
      assert.equal(located.workspaceRoot, mainRoot);
    }
  }
  locateLayoutWorkspace(fx.linkedSub, {
    probe: realProbe,
    env: { ...isoEnv, GIT_DIR: '/nonexistent/poison.git', GIT_WORK_TREE: '/nonexistent/poison-tree', GIT_COMMON_DIR: '/nonexistent/poison-common', GIT_INDEX_FILE: '/nonexistent/poison-index' },
  });
  assert.equal(locateError(fx.mainRoot, {
    probe: () => {
      const error = Object.assign(new Error('synthetic recovery fault'), { code: 'ETIMEDOUT', killed: true });
      throw error;
    },
  }).code, 'GIT_TIMEOUT');
  assert.equal(locateLayoutWorkspace(mainRoot).workspaceRoot, mainRoot);
  const moduleUrl = pathToFileURL(join(repoRoot, 'src', 'core', 'fixed-layout.ts')).href;
  const imported = spawnSync(process.execPath, ['--input-type=module', '--eval', 'await import(' + JSON.stringify(moduleUrl) + ');'], {
    cwd: fixtureSandbox,
    env: isoEnv,
    encoding: 'utf8',
    timeout: 30000,
  });
  assert.equal(imported.status, 0, 'fresh import succeeded: ' + imported.stderr);
  assert.equal(locateError(mainRoot, {
    probe: () => { const error = Object.assign(new Error('synthetic second fault'), { code: 'ETIMEDOUT' }); throw error; },
  }).code, 'GIT_TIMEOUT');
  assert.equal(locateLayoutWorkspace(mainRoot).workspaceRoot, mainRoot);
  const after = {
    sandbox: treeEntries(fixtureSandbox),
    isoFlow: treeEntries(isoFlow),
    main: gitStateSnapshot(mainRoot),
    linked: gitStateSnapshot(linkedRoot),
    sentinel: readFileSync(join(isoFlow, 'sentinel.txt'), 'utf8'),
    flowListing: readdirSync(isoFlow).sort(),
  };
  assert.deepEqual(after.sandbox, before.sandbox);
  assert.deepEqual(after.isoFlow, before.isoFlow);
  assert.deepEqual(after.main, before.main);
  assert.deepEqual(after.linked, before.linked);
  assert.equal(after.sentinel, before.sentinel);
  assert.deepEqual(after.flowListing, before.flowListing);
  for (const state of [after.main, after.linked] as Array<Record<string, any>>) {
    assert.equal(state.tree.some((item: any) => item.path.split('/').includes('.pf')), false);
    assert.equal(state.tree.some((item: any) => item.path.endsWith('.lock')), false);
    assert.equal(state.gitDirTree.some((item: any) => item.path.endsWith('.lock')), false);
    assert.equal(state.commonDirTree.some((item: any) => item.path.endsWith('.lock')), false);
  }
});

test('C7 independent temp restore: removing only this slice leaves baseline S byte-identical', () => {
  assert.match(snapshotCommit, /^[0-9a-f]{40}$/);
  assert.match(snapshotTree, /^[0-9a-f]{40}$/);
  assert.equal(runGit(repoRoot, ['rev-parse', snapshotCommit + '^{commit}']), snapshotCommit);
  assert.equal(runGit(repoRoot, ['rev-parse', snapshotCommit + '^{tree}']), snapshotTree);

  const slicePaths = [
    'docs/engineering/plans/PF-FIXED-LAYOUT.md',
    'src/core/fixed-layout.ts',
    'tests/fixed-layout.test.ts',
    'docs/engineering/tasks/交付-PF-LAYOUT-01.md',
    'docs/engineering/evidence/PF-LAYOUT-01',
  ];
  const isInSlice = (relPath: string): boolean => slicePaths.some((item) =>
    item === 'docs/engineering/evidence/PF-LAYOUT-01'
      ? relPath === item || relPath.startsWith(item + '/')
      : relPath === item,
  );
  // Boundary self-check: sibling names with the same prefix are never part of the slice.
  assert.equal(isInSlice('docs/engineering/evidence/PF-LAYOUT-01'), true);
  assert.equal(isInSlice('docs/engineering/evidence/PF-LAYOUT-01/manifest.json'), true);
  assert.equal(isInSlice('docs/engineering/evidence/PF-LAYOUT-01-other/manifest.json'), false);
  assert.equal(isInSlice('docs/engineering/tasks/PF-LAYOUT-01.task.json'), false);

  // Independently derive the expected non-slice tree directly from Git objects and blobs.
  const rawTree = execFileSync('git', ['--no-optional-locks', '-C', repoRoot, '-c', 'core.quotePath=false', 'ls-tree', '-r', '-z', snapshotTree], {
    env: isoEnv, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const treeRecords = rawTree.toString('utf8').split('\0').filter(Boolean).map((entry) => {
    const tab = entry.indexOf('\t');
    assert.ok(tab > 0, 'valid ls-tree record');
    const meta = entry.slice(0, tab).split(' ');
    const path = entry.slice(tab + 1);
    return { mode: meta[0]!, kind: meta[1]!, oid: meta[2]!, path };
  });
  const matchedSlice = new Set<string>();
  const nonSliceRecords: typeof treeRecords = [];
  for (const record of treeRecords) {
    if (isInSlice(record.path)) {
      for (const item of slicePaths) {
        if (item === 'docs/engineering/evidence/PF-LAYOUT-01'
          ? record.path === item || record.path.startsWith(item + '/')
          : record.path === item) matchedSlice.add(item);
      }
      continue;
    }
    nonSliceRecords.push(record);
  }
  assert.deepEqual([...matchedSlice].sort(), [...slicePaths].sort(), 'all 5 original slice items must be present in snapshot');

  // Batch-read every non-slice Git blob once without extracting via the restore path.
  const batchInput = nonSliceRecords.map((r) => r.oid + '\n').join('');
  const batchBuf = execFileSync('git', ['--no-optional-locks', '-C', repoRoot, 'cat-file', '--batch'], {
    env: isoEnv, input: batchInput, maxBuffer: 128 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
  });
  const expected = new Map<string, { type: string; size?: number; sha?: string }>();
  let offset = 0;
  for (const record of nonSliceRecords) {
    const nl = batchBuf.indexOf(0x0a, offset);
    assert.ok(nl > offset, 'cat-file header newline');
    const header = batchBuf.subarray(offset, nl).toString('utf8');
    const parts = header.split(' ');
    assert.equal(parts[0], record.oid, 'cat-file oid order');
    assert.equal(parts[1], 'blob', 'expected blob object for ' + record.path);
    const size = Number(parts[2]);
    assert.ok(Number.isSafeInteger(size) && size >= 0, 'valid blob size for ' + record.path);
    const contentStart = nl + 1;
    const contentEnd = contentStart + size;
    const bytes = batchBuf.subarray(contentStart, contentEnd);
    assert.equal(batchBuf[contentEnd], 0x0a, 'cat-file trailing LF');
    offset = contentEnd + 1;
    // Track ancestor directories derived from expected non-slice files (matching git archive extraction).
    const segments = record.path.split('/');
    for (let i = 1; i < segments.length; i += 1) {
      const dirRel = segments.slice(0, i).join('/');
      if (!expected.has(dirRel)) expected.set(dirRel, { type: 'dir' });
    }
    if (record.mode === '120000') {
      expected.set(record.path, { type: 'other' });
    } else {
      expected.set(record.path, { type: 'file', size: bytes.length, sha: sha256(bytes) });
    }
  }
  assert.equal(offset, batchBuf.length, 'consumed full cat-file batch output');
  for (const keepPath of [
    'src/cli.ts',
    'docs/engineering/tasks/PF-LAYOUT-01.task.json',
    'docs/engineering/tasks/任务书-PF-LAYOUT-01.md',
    'src/core/fixed-layout-init.ts',
    'src/core/fixed-layout-custody.ts',
  ]) {
    assert.equal(expected.has(keepPath), true, 'non-slice path must remain in expected baseline: ' + keepPath);
  }

  const compareMaps = (exp: Map<string, { type: string; size?: number; sha?: string }>, act: Map<string, { type: string; size?: number; sha?: string }>): string[] => {
    const diffs: string[] = [];
    for (const key of new Set([...exp.keys(), ...act.keys()])) {
      const a = exp.get(key);
      const b = act.get(key);
      if (a === undefined) diffs.push('extra:' + key);
      else if (b === undefined) diffs.push('missing:' + key);
      else if (a.type !== b.type || a.size !== b.size || a.sha !== b.sha) diffs.push('changed:' + key);
    }
    return diffs.sort();
  };

  // Materialize the complete snapshot into an empty private copy, verify all 5 exist, then remove only those 5.
  const work = mkdtempSync(join(fixtureSandbox, 'C7-'));
  const tarPath = join(work, 'snapshot.tar');
  const copyDir = join(work, 'copy');
  mkdirSync(copyDir);
  // REWORK-02 F3: the repository archive now exceeds 64MiB because committed evidence grows the tree.
  // Keep the same byte-level snapshot comparison and raise only this archive capture buffer headroom.
  const archive = execFileSync('git', ['--no-optional-locks', '-C', repoRoot, 'archive', '--format=tar', snapshotCommit], {
    env: isoEnv, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
  writeFileSync(tarPath, archive);
  execFileSync('tar', ['-xf', tarPath, '-C', copyDir], { stdio: ['ignore', 'pipe', 'pipe'] });
  for (const path of slicePaths) {
    assert.equal(existsSync(join(copyDir, path)), true, 'slice item exists in materialized snapshot: ' + path);
  }
  for (const path of slicePaths) rmSync(join(copyDir, path), { recursive: true, force: true });

  const restored = fileMap(copyDir);
  assert.deepEqual(compareMaps(expected, restored), []);
  assert.equal(restored.has('src/core/fixed-layout.ts'), false);
  assert.equal(restored.has('tests/fixed-layout.test.ts'), false);
  assert.equal(restored.has('docs/engineering/plans/PF-FIXED-LAYOUT.md'), false);
  assert.equal(restored.has('docs/engineering/tasks/交付-PF-LAYOUT-01.md'), false);
  assert.equal(restored.has('docs/engineering/evidence/PF-LAYOUT-01'), false);

  // Negative checks on separate temporary copies: 1-byte edit, extra file, missing file, over-deleted neighbor.
  const makeMutated = (label: string, mutate: (dir: string) => void): string[] => {
    const dir = join(work, 'mut-' + label);
    cpSync(copyDir, dir, { recursive: true });
    mutate(dir);
    return compareMaps(expected, fileMap(dir));
  };
  const byteEditDiffs = makeMutated('byte-edit', (dir) => {
    const target = join(dir, 'src/cli.ts');
    const buf = Buffer.from(readFileSync(target));
    buf[0] = buf[0]! ^ 0x01;
    writeFileSync(target, buf);
  });
  assert.ok(byteEditDiffs.includes('changed:src/cli.ts'), JSON.stringify(byteEditDiffs));

  const extraFileDiffs = makeMutated('extra-file', (dir) => {
    writeFileSync(join(dir, 'unexpected-extra.txt'), 'extra\n');
  });
  assert.ok(extraFileDiffs.includes('extra:unexpected-extra.txt'), JSON.stringify(extraFileDiffs));

  const missingFileDiffs = makeMutated('missing-file', (dir) => {
    rmSync(join(dir, 'src/cli.ts'));
  });
  assert.ok(missingFileDiffs.includes('missing:src/cli.ts'), JSON.stringify(missingFileDiffs));

  const neighborDiffs = makeMutated('over-deleted-neighbor', (dir) => {
    rmSync(join(dir, 'docs/engineering/tasks/PF-LAYOUT-01.task.json'));
  });
  assert.ok(neighborDiffs.includes('missing:docs/engineering/tasks/PF-LAYOUT-01.task.json'), JSON.stringify(neighborDiffs));
});
