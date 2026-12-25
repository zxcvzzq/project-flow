import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideE1Admission } from '../src/core/e1-admission.ts';
import { canonicalAuthoringTaskBookDigest } from '../src/core/authoring-source-evidence.ts';
import { generateBrief } from '../src/commands/brief.ts';
import { buildDispatchPrompt } from '../src/commands/dispatch.ts';
import { captureE1Admission } from '../src/commands/e1-admission.ts';
import { runTask } from '../src/commands/run.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const PLUGIN = join(ROOT, 'plugin/mcp-server.mjs');
const PLACEHOLDER = '0'.repeat(64);
const OTHER_SHA = 'f'.repeat(64);

interface CliResult { status: number | null; stdout: string; stderr: string; }

function tempDir(t: { after: (fn: () => void) => void }, prefix = 'flow-e1-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string'
    || (typeof value === 'number' && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map((key) => JSON.stringify(key) + ':' + canonicalJson(record[key])).join(',') + '}';
  }
  throw new TypeError('unsupported JSON value');
}

function runCli(
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv = {},
): CliResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd,
    env: { ...process.env, ...env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function treeSnapshot(root: string): string[] {
  if (!existsSync(root)) return [];
  const out: string[] = [];
  const walk = (dir: string, rel: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absolute = join(dir, entry.name);
      const key = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        out.push(`D ${key}`);
        walk(absolute, key);
      } else if (entry.isSymbolicLink()) {
        out.push(`L ${key} ${readlinkSync(absolute)}`);
      } else if (entry.isFile()) {
        out.push(`F ${key} ${sha256(readFileSync(absolute))}`);
      } else {
        out.push(`O ${key}`);
      }
    }
  };
  walk(root, '');
  return out;
}

function initGit(dir: string): void {
  mkdirSync(dir, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'maintenance.auto', 'false'], { cwd: dir });
  execFileSync('git', ['config', 'maintenance.autoDetach', 'false'], { cwd: dir });
  execFileSync('git', ['config', 'gc.auto', '0'], { cwd: dir });
  writeFileSync(join(dir, 'baseline.txt'), 'baseline\n');
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0', 'commit', '-qm', 'baseline'], { cwd: dir });
}

function writeModels(dir: string, marker?: string): string {
  const script = marker === undefined
    ? 'process.stdout.write(\"\")'
    : `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started');`;
  const path = join(dir, 'models.json');
  writeFileSync(path, `${JSON.stringify({
    schemaVersion: 1,
    executors: { fake: { command: [process.execPath, '-e', script] } },
    models: { fake: { executor: 'fake', model: 'fixture-model' } },
    profiles: { builder: { prefer: ['fake'] } },
  }, null, 2)}\n`, 'utf8');
  return path;
}

interface FixtureOptions {
  id?: string;
  task?: Record<string, unknown>;
  authoring?: Record<string, unknown>;
  taskPath?: string;
  bookPath?: string;
  writeBook?: boolean;
  writeTask?: boolean;
  bookText?: (canonicalDigest: string) => string;
  taskDeclaredSha?: string;
  bookDeclaredSha?: string;
}

interface Fixture {
  dir: string;
  taskPath: string;
  bookPath: string;
  task: Record<string, unknown>;
  digest: string;
  taskRaw: string;
  bookRaw: string;
}

function defaultBook(id: string, sha: string): string {
  return `---\ntitle: Task ${id}\nplan_version: 1\nauthoring:\n  seat: Astra\n  output_ref: session-01/${id}/v1\n  content_sha256: ${sha}\n---\n\n# Task ${id}\n\nFixture task book body.\n`;
}

function writeFixture(t: { after: (fn: () => void) => void }, options: FixtureOptions = {}): Fixture {
  const dir = tempDir(t);
  const id = options.id ?? 'E1-FIX';
  const task: Record<string, unknown> = {
    id,
    title: `Task ${id}`,
    role: 'builder',
    objective: 'Verify shared E1-A admission at a real entry point.',
    criteria: [{ id: 'C1', statement: 'Fixture criterion.' }],
    reviewer: 'lead',
    allowed_paths: ['src/**'],
    forbidden_paths: [],
    experience: { note: 'fixture experience search completed' },
    doc_impact: { note: 'Fixture only; no document changes.' },
    plan_version: 1,
    ...(options.task ?? {}),
    authoring: {
      seat: 'Astra',
      output_ref: `session-01/${id}/v1`,
      content_sha256: PLACEHOLDER,
      ...(options.authoring ?? {}),
    },
  };
  const taskPath = options.taskPath ?? join(dir, `${id}.task.json`);
  const bookPath = options.bookPath ?? join(dir, `任务书-${id}.md`);
  const placeholderBook = defaultBook(id, PLACEHOLDER);
  const draftRaw = `${JSON.stringify(task, null, 2)}\n`;
  let digest = '';
  try {
    digest = canonicalAuthoringTaskBookDigest(draftRaw, placeholderBook);
  } catch {
    // Shape-error fixtures still let the pure decision report authoring validation first.
  }
  const authoring = task.authoring as Record<string, unknown>;
  if (digest !== '' && !(options.authoring !== undefined && Object.hasOwn(options.authoring, 'content_sha256'))) {
    authoring.content_sha256 = options.taskDeclaredSha ?? digest;
  }
  const taskRaw = `${JSON.stringify(task, null, 2)}\n`;
  const canonicalBook = defaultBook(id, options.bookDeclaredSha ?? (digest !== '' ? digest : PLACEHOLDER));
  const bookRaw = options.bookText !== undefined ? options.bookText(digest) : canonicalBook;
  if (options.writeTask !== false) writeFileSync(taskPath, taskRaw, 'utf8');
  if (options.writeBook !== false) writeFileSync(bookPath, bookRaw, 'utf8');
  return { dir, taskPath, bookPath, task, digest, taskRaw, bookRaw };
}

function writeRawFixture(t: { after: (fn: () => void) => void }, mutate: (book: string, task: string, digest: string) => { book?: string; task?: string }): { taskRaw: string; bookRaw: string; digest: string } {
  const dir = tempDir(t);
  const id = 'E1-RAW';
  const task: Record<string, unknown> = {
    id,
    title: 'Raw fixture',
    role: 'builder',
    objective: 'Pure snapshot.',
    criteria: [{ id: 'C1', statement: 'criterion' }],
    allowed_paths: ['src/**'],
    forbidden_paths: [],
    experience: { note: 'fixture' },
    doc_impact: { note: 'fixture' },
    plan_version: 1,
    authoring: { seat: 'Astra', output_ref: `session-01/${id}/v1`, content_sha256: PLACEHOLDER },
  };
  const draft = `${JSON.stringify(task, null, 2)}\n`;
  const bookPlaceholder = defaultBook(id, PLACEHOLDER);
  const digest = canonicalAuthoringTaskBookDigest(draft, bookPlaceholder);
  (task.authoring as Record<string, unknown>).content_sha256 = digest;
  let taskRaw = `${JSON.stringify(task, null, 2)}\n`;
  let bookRaw = defaultBook(id, digest);
  const mutated = mutate(bookRaw, taskRaw, digest);
  if (mutated.book !== undefined) bookRaw = mutated.book;
  if (mutated.task !== undefined) taskRaw = mutated.task;
  void dir;
  return { taskRaw, bookRaw, digest };
}

interface SealedFixture {
  root: string;
  repo: string;
  taskPath: string;
  bookPath: string;
  sealPath: string;
  modelsPath: string;
}

function writeSealedFixture(
  t: { after: (fn: () => void) => void },
  options: { canonicalWrong?: boolean; corruptSeal?: boolean } = {},
): SealedFixture {
  const root = tempDir(t, 'flow-e1-seal-');
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'probes'), { recursive: true });
  const id = 'E1-SEAL';
  const sealPath = join(root, 'seal.json');
  const task: Record<string, unknown> = {
    id,
    title: `Task ${id}`,
    role: 'builder',
    objective: 'Sealed fixture.',
    criteria: [{ id: 'C1', statement: 'Sealed criterion.' }],
    reviewer: 'lead',
    allowed_paths: ['src/**'],
    forbidden_paths: [],
    experience: { note: 'fixture' },
    doc_impact: { note: 'fixture' },
    plan_version: 1,
    authoring: { seat: 'Astra', output_ref: `session-01/${id}/v1`, content_sha256: PLACEHOLDER },
    dispatch_contract: {
      schema_version: 1,
      plan_version: 1,
      approval_ref: 'OWNER-1',
      seal_path: sealPath,
      seal_sha256: PLACEHOLDER,
      protected_paths: ['probes/**'],
      probe_ids: ['P1'],
    },
  };
  const placeholderBook = defaultBook(id, PLACEHOLDER);
  const draft = `${JSON.stringify(task, null, 2)}\n`;
  const digest = canonicalAuthoringTaskBookDigest(draft, placeholderBook);
  (task.authoring as Record<string, unknown>).content_sha256 = options.canonicalWrong === true ? 'a'.repeat(64) : digest;
  const bookRaw = defaultBook(id, digest);
  writeFileSync(join(repo, 'gate.json'), '{"gate":true}\n');
  writeFileSync(join(repo, 'package.json'), '{"name":"fixture"}\n');
  writeFileSync(join(repo, 'probes', 'p1.txt'), 'probe body\n');
  const contract = task.dispatch_contract as Record<string, unknown>;
  const { seal_sha256: _ignored, ...rest } = contract;
  const projection = sha256(canonicalJson({ ...task, dispatch_contract: rest }));
  const seal = {
    schema_version: 1,
    task_id: id,
    plan_version: 1,
    approval: { ref: 'OWNER-1', approver: 'owner', approved_at: '2026-12-05', scope: id },
    criteria_sha256: sha256(canonicalJson(task.criteria)),
    assets: [
      { role: 'task_package', path: 'task.json', sha256: projection },
      { role: 'gate', path: 'gate.json', sha256: sha256(readFileSync(join(repo, 'gate.json'))) },
      { role: 'package_manifest', path: 'package.json', sha256: sha256(readFileSync(join(repo, 'package.json'))) },
    ],
    probes: [{
      probe_id: 'P1', author: 'auditor', custodian: 'ops', handoff_ref: 'handoff-1',
      path: 'probes/p1.txt', sha256: sha256(readFileSync(join(repo, 'probes', 'p1.txt'))),
    }],
  };
  const sealBytes = Buffer.from(`${JSON.stringify(seal, null, 2)}\n`);
  writeFileSync(sealPath, sealBytes);
  contract.seal_sha256 = sha256(sealBytes);
  const taskRaw = `${JSON.stringify(task, null, 2)}\n`;
  writeFileSync(join(repo, 'task.json'), taskRaw, 'utf8');
  const bookPath = join(repo, `任务书-${id}.md`);
  writeFileSync(bookPath, bookRaw, 'utf8');
  if (options.corruptSeal === true) writeFileSync(sealPath, Buffer.from(`${sealBytes.toString('utf8')} `));
  execFileSync('git', ['init', '-q'], { cwd: repo });
  execFileSync('git', ['config', 'maintenance.auto', 'false'], { cwd: repo });
  execFileSync('git', ['config', 'maintenance.autoDetach', 'false'], { cwd: repo });
  execFileSync('git', ['config', 'gc.auto', '0'], { cwd: repo });
  execFileSync('git', ['add', '-A'], { cwd: repo });
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0', 'commit', '-qm', 'fixture'], { cwd: repo });
  const modelsPath = writeModels(root);
  return { root, repo, taskPath: join(repo, 'task.json'), bookPath, sealPath, modelsPath };
}

function errorCodeOf(text: string): string {
  try {
    const parsed = JSON.parse(text) as { error?: { message?: string } };
    return parsed.error?.message ?? '';
  } catch {
    return text;
  }
}

function assertGitMaintenanceDisabled(repo: string): void {
  const local = (key: string): string => execFileSync('git', ['config', '--local', '--get', key], { cwd: repo, encoding: 'utf8' }).trim();
  assert.equal(local('maintenance.auto'), 'false');
  assert.equal(local('maintenance.autoDetach'), 'false');
  assert.equal(local('gc.auto'), '0');
  const raw = readFileSync(join(repo, '.git', 'config'), 'utf8');
  assert.match(raw, /\[maintenance\][^[]*\bauto\s*=\s*false/);
  assert.match(raw, /\[maintenance\][^[]*\bautoDetach\s*=\s*false/);
  assert.match(raw, /\[gc\][^[]*\bauto\s*=\s*0/);
}

test('CI3 git fixtures disable background maintenance and treeSnapshot still covers .git internals', (t) => {
  const repo = tempDir(t, 'flow-e1-git-');
  initGit(repo);
  assertGitMaintenanceDisabled(repo);
  assert.equal(existsSync(join(repo, '.git', 'objects', 'maintenance.lock')), false);
  assert.equal(existsSync(join(repo, '.git', 'gc.pid')), false);

  const before = treeSnapshot(repo);
  assert.ok(before.some((entry) => entry.startsWith('F .git/config ')));
  const added = join(repo, '.git', 'objects', 'ci3-tree-snapshot-probe');
  writeFileSync(added, 'new object\n');
  const afterAdd = treeSnapshot(repo);
  assert.notDeepEqual(afterAdd, before);
  assert.ok(afterAdd.some((entry) => entry.startsWith('F .git/objects/ci3-tree-snapshot-probe ')));

  const configPath = join(repo, '.git', 'config');
  writeFileSync(configPath, readFileSync(configPath, 'utf8') + '# ci3 rewrite probe\n');
  const afterRewrite = treeSnapshot(repo);
  assert.notDeepEqual(afterRewrite, afterAdd);
  const configBefore = before.find((entry) => entry.startsWith('F .git/config '));
  const configAfter = afterRewrite.find((entry) => entry.startsWith('F .git/config '));
  assert.ok(configBefore !== undefined && configAfter !== undefined && configBefore !== configAfter);

  const sealed = writeSealedFixture(t);
  assertGitMaintenanceDisabled(sealed.repo);
  assert.equal(existsSync(join(sealed.repo, '.git', 'objects', 'maintenance.lock')), false);
  assert.equal(existsSync(join(sealed.repo, '.git', 'gc.pid')), false);
});

test('C5 pure decision: legacy allow and authoring allow require both canonical digests', (t) => {
  const { taskRaw, bookRaw, digest } = writeRawFixture(t, () => ({}));
  const allowed = decideE1Admission({ taskRaw, bookRaw });
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.outcome, 'allowed');
  assert.equal(allowed.policy, 'authoring');
  assert.equal(allowed.reason, 'authoring-canonical-verified');
  assert.equal(digest.length, 64);
  const legacy = JSON.stringify({ id: 'LEGACY', role: 'builder', plan_version: 1 });
  const legacyDecision = decideE1Admission({ taskRaw: legacy });
  assert.equal(legacyDecision.allowed, true);
  assert.equal(legacyDecision.policy, 'legacy');
  assert.equal(legacyDecision.reason, 'legacy-no-authoring');
});

test('C2/C5 pure decision: missing, unreadable, CRLF, wrong declaration, wrong task digest and bad shape have distinct stable codes', (t) => {
  const { taskRaw, bookRaw } = writeRawFixture(t, () => ({}));
  const expected: Array<[Parameters<typeof decideE1Admission>[0], string]> = [
    [{ taskRaw, bookRaw: null, bookAvailability: 'missing' }, 'book-missing'],
    [{ taskRaw, bookRaw: null, bookAvailability: 'unreadable' }, 'book-unreadable'],
    [{ taskRaw, bookRaw: bookRaw.replace('\n', '\r\n') }, 'book-crlf-not-lf'],
    [{ taskRaw, bookRaw: bookRaw.replace(/content_sha256: [a-f0-9]{64}/u, `content_sha256: ${OTHER_SHA}`) }, 'book-declaration-digest-mismatch'],
    [{ taskRaw: taskRaw.replace(/"content_sha256": "[a-f0-9]{64}"/u, `"content_sha256": "${OTHER_SHA}"`), bookRaw }, 'task-authoring-digest-mismatch'],
    [{ taskRaw, bookRaw: bookRaw.replace(/^[ \t]*content_sha256:[^\n]*\n/mu, '') }, 'book-declaration-missing'],
    [{ taskRaw, bookRaw: bookRaw.replace(/(content_sha256: [a-f0-9]{64})/u, '$1\n  content_sha256: ' + OTHER_SHA) }, 'book-declaration-ambiguous'],
    [{ taskRaw, bookRaw: bookRaw.replace('content_sha256: ', 'content_sha256:') }, 'book-declaration-invalid'],
    [{ taskRaw, bookRaw: '---\r\ntitle: x\r\n---\r\n' }, 'book-crlf-not-lf'],
    [{ taskRaw: taskRaw.replace('"seat": "Astra"', '"seat": "nobody"'), bookRaw }, 'authoring-declaration-invalid'],
  ];
  for (const [input, reason] of expected) {
    const decision = decideE1Admission(input);
    assert.equal(decision.allowed, false, reason);
    assert.equal(decision.outcome, 'refused', reason);
    assert.equal(decision.reason, reason);
    assert.equal(decision.policy, 'authoring');
    assert.ok(decision.message.length > 0);
  }
});

test('C5 pure decision: no cache — allow then one changed byte immediately refuses, then restoring allows again in any order', (t) => {
  const { taskRaw, bookRaw } = writeRawFixture(t, () => ({}));
  assert.equal(decideE1Admission({ taskRaw, bookRaw }).allowed, true);
  const changedBook = `${bookRaw.slice(0, -2)}X\n`;
  const refused = decideE1Admission({ taskRaw, bookRaw: changedBook });
  assert.equal(refused.allowed, false);
  assert.equal(refused.reason, 'book-declaration-digest-mismatch');
  assert.equal(decideE1Admission({ taskRaw, bookRaw }).allowed, true);
  const changedTask = taskRaw.replace('"title": "Raw fixture"', '"title": "Raw fixturE"');
  const refusedTask = decideE1Admission({ taskRaw: changedTask, bookRaw });
  assert.equal(refusedTask.allowed, false);
  assert.equal(refusedTask.reason, 'book-declaration-digest-mismatch');
  for (let round = 0; round < 3; round++) {
    assert.equal(decideE1Admission({ taskRaw, bookRaw }).allowed, true);
    assert.equal(decideE1Admission({ taskRaw, bookRaw: changedBook }).allowed, false);
  }
});

test('C5 source check: pure core has no IO/clock/process, four command modules do not call canonical digest or exec-contract', () => {
  const core = readFileSync(join(ROOT, 'src/core/e1-admission.ts'), 'utf8');
  assert.doesNotMatch(core, /from 'node:(fs|child_process|http|https|net)'/u);
  assert.doesNotMatch(core, /\bDate\b|Math\.random|process\.env/u);
  assert.match(core, /canonicalAuthoringTaskBookDigest/u);
  assert.match(core, /validateAuthoring/u);
  assert.match(core, /assertAuthoringDeclaration/u);
  assert.doesNotMatch(core, /exec-contract/u);
  for (const rel of ['src/commands/brief.ts', 'src/commands/dispatch.ts', 'src/commands/run.ts', 'src/commands/managed-job.ts']) {
    const source = readFileSync(join(ROOT, rel), 'utf8');
    assert.doesNotMatch(source, /canonicalAuthoringTaskBookDigest|canonicalPlanningPackageDigest/u, rel);
    assert.doesNotMatch(source, /exec-contract/u, rel);
    assert.match(source, /from '\.\/e1-admission\.ts'/u, rel);
  }
});

test('C2 brief: valid authoring task/book succeeds by default and explicit --book; legacy plus --book stays unchanged', (t) => {
  const f = writeFixture(t, { id: 'E1-BRIEF' });
  const ok = runCli(['brief', `--task=${f.taskPath}`], f.dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Task E1-BRIEF/);
  assert.doesNotMatch(ok.stdout, /canonical digest verified/u);
  const movedBook = join(f.dir, 'elsewhere-book.md');
  writeFileSync(movedBook, f.bookRaw, 'utf8');
  rmSync(f.bookPath);
  const explicit = runCli(['brief', `--task=${f.taskPath}`, `--book=${movedBook}`], f.dir);
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.match(explicit.stdout, /Task E1-BRIEF/);
  const legacyDir = tempDir(t);
  const legacyPath = join(legacyDir, 'legacy.json');
  writeFileSync(legacyPath, `${JSON.stringify({
    id: 'E1-LEGACY', title: 'Legacy', role: 'builder', objective: 'Legacy unchanged.',
    criteria: [{ id: 'C1', statement: 'legacy' }], allowed_paths: ['src/**'], forbidden_paths: [],
    experience: { note: 'fixture' }, doc_impact: { note: 'fixture' },
  })}\n`, 'utf8');
  const legacy = runCli(['brief', `--task=${legacyPath}`, `--book=${join(legacyDir, 'does-not-exist.md')}`], legacyDir);
  assert.equal(legacy.status, 0, legacy.stderr);
  assert.match(legacy.stdout, /Legacy/);
  assert.doesNotMatch(legacy.stdout + legacy.stderr, /authoring/i);
});

test('C3 brief rejection: missing book or CRLF writes nothing and preserves --out sentinel', (t) => {
  const missing = writeFixture(t, { id: 'E1-BMISS', writeBook: false });
  const sentinel = join(missing.dir, 'out.md');
  writeFileSync(sentinel, 'sentinel bytes\n');
  for (const args of [
    ['brief', `--task=${missing.taskPath}`, `--out=${sentinel}`, '--force'],
    ['brief', `--task=${missing.taskPath}`],
  ]) {
    const before = treeSnapshot(missing.dir);
    const result = runCli(args, missing.dir);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /book-missing/);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /^\s+at\s+/m);
    assert.deepEqual(treeSnapshot(missing.dir), before);
    assert.equal(readFileSync(sentinel, 'utf8'), 'sentinel bytes\n');
  }
  const crlf = writeFixture(t, { id: 'E1-CRLF', bookText: (digest) => defaultBook('E1-CRLF', digest).replace(/\n/g, '\r\n') });
  const out = join(crlf.dir, 'new-out.md');
  const result = runCli(['brief', `--task=${crlf.taskPath}`, `--out=${out}`], crlf.dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /book-crlf-not-lf/);
  assert.equal(existsSync(out), false);
  assert.doesNotMatch(result.stderr, /^\s+at\s+/m);
});

test('C2/C4 dispatch: valid authoring task/book renders prompt; legacy unchanged; explicit --book works', (t) => {
  const f = writeFixture(t, { id: 'E1-DISP' });
  const ok = runCli(['dispatch', `--task=${f.taskPath}`], f.dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Task E1-DISP/);
  assert.match(ok.stdout, /Role playbook|playbook/u);
  const legacyDir = tempDir(t);
  const legacyPath = join(legacyDir, 'legacy.json');
  writeFileSync(legacyPath, `${JSON.stringify({
    id: 'E1-DLEG', title: 'Dispatch Legacy', role: 'builder', objective: 'Legacy dispatch.',
    criteria: [{ id: 'C1', statement: 'legacy' }], allowed_paths: ['src/**'], forbidden_paths: [],
    experience: { note: 'fixture' }, doc_impact: { note: 'fixture' },
  })}\n`, 'utf8');
  const legacy = runCli(['dispatch', `--task=${legacyPath}`], legacyDir);
  assert.equal(legacy.status, 0, legacy.stderr);
  assert.match(legacy.stdout, /Dispatch Legacy/);
});

test('C3 dispatch rejection: canonical mismatch and book mismatch leave existing --out untouched and stdout empty', (t) => {
  const f = writeFixture(t, { id: 'E1-DBAD', taskDeclaredSha: OTHER_SHA });
  const out = join(f.dir, 'prompt.md');
  writeFileSync(out, 'sentinel prompt\n');
  const before = treeSnapshot(f.dir);
  const result = runCli(['dispatch', `--task=${f.taskPath}`, `--out=${out}`, '--force'], f.dir);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /task-authoring-digest-mismatch/);
  assert.doesNotMatch(result.stderr, /^\s+at\s+/m);
  assert.deepEqual(treeSnapshot(f.dir), before);
  assert.equal(readFileSync(out, 'utf8'), 'sentinel prompt\n');
});

test('C2 canonical correct but old dispatch seal wrong: dispatch still verifies seal and rejects', (t) => {
  const f = writeSealedFixture(t, { corruptSeal: true });
  const out = join(f.root, 'prompt.md');
  const result = runCli(['dispatch', '--task=task.json', `--out=${out}`], f.repo);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /seal_sha256|seal_path|seal/u);
  assert.doesNotMatch(result.stderr, /E1 admission refused/u);
  assert.equal(existsSync(out), false);
});

test('C2 old dispatch seal correct but canonical wrong: admission refuses canonical before seal', (t) => {
  const f = writeSealedFixture(t, { canonicalWrong: true });
  const out = join(f.root, 'prompt.md');
  const result = runCli(['dispatch', '--task=task.json', `--out=${out}`], f.repo);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /task-authoring-digest-mismatch/);
  assert.doesNotMatch(result.stderr, /seal_sha256 does not match/u);
  assert.equal(existsSync(out), false);
});

test('C2 sealed dispatch with canonical correct and intact seal succeeds (old seal remains an independent check)', (t) => {
  const f = writeSealedFixture(t);
  const result = runCli(['dispatch', '--task=task.json'], f.repo);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Task E1-SEAL/);
});

test('C2 foreground run: canonical correct + bad seal rejects seal; canonical wrong + good seal rejects canonical', (t) => {
  const badSeal = writeSealedFixture(t, { corruptSeal: true });
  const first = runCli([
    'run', '--task=task.json', `--models=${badSeal.modelsPath}`, `--dir=${badSeal.repo}`, '--dry-run', '--json',
  ], badSeal.repo, { FLOW_HOME: join(badSeal.root, 'home') });
  assert.equal(first.status, 2, first.stdout + first.stderr);
  assert.match(errorCodeOf(first.stdout || first.stderr), /seal/u);
  assert.equal(existsSync(join(badSeal.root, 'home')), false);
  const wrongCanon = writeSealedFixture(t, { canonicalWrong: true });
  const second = runCli([
    'run', '--task=task.json', `--models=${wrongCanon.modelsPath}`, `--dir=${wrongCanon.repo}`, '--dry-run', '--json',
  ], wrongCanon.repo, { FLOW_HOME: join(wrongCanon.root, 'home') });
  assert.equal(second.status, 2, second.stdout + second.stderr);
  assert.match(errorCodeOf(second.stdout || second.stderr), /task-authoring-digest-mismatch/);
  assert.equal(existsSync(join(wrongCanon.root, 'home')), false);
});

test('C2 managed run: canonical correct + bad seal rejects; canonical wrong + good seal rejects before ledger or stateDir', (t) => {
  const badSeal = writeSealedFixture(t, { corruptSeal: true });
  const ledger1 = join(badSeal.root, 'ledger');
  const first = runCli(['run', '--managed', '--task=task.json', `--dir=${badSeal.repo}`, `--ledger-root=${ledger1}`, '--json'], badSeal.repo);
  assert.equal(first.status, 2, first.stdout + first.stderr);
  assert.match(errorCodeOf(first.stdout || first.stderr), /seal/u);
  assert.equal(existsSync(ledger1), false);
  const wrongCanon = writeSealedFixture(t, { canonicalWrong: true });
  const ledger2 = join(wrongCanon.root, 'ledger');
  const second = runCli(['run', '--managed', '--task=task.json', `--dir=${wrongCanon.repo}`, `--ledger-root=${ledger2}`, '--json'], wrongCanon.repo);
  assert.equal(second.status, 2, second.stdout + second.stderr);
  assert.match(errorCodeOf(second.stdout || second.stderr), /task-authoring-digest-mismatch/);
  assert.equal(existsSync(ledger2), false);
});

test('C1/C2 all four real entries give the identical stable reason code for one failing snapshot', (t) => {
  const f = writeFixture(t, { id: 'E1-FOUR-BAD', taskDeclaredSha: OTHER_SHA });
  const repo = join(f.dir, 'repo');
  initGit(repo);
  const models = writeModels(f.dir);
  const results: Array<[string, CliResult]> = [
    ['brief', runCli(['brief', `--task=${f.taskPath}`], f.dir)],
    ['dispatch', runCli(['dispatch', `--task=${f.taskPath}`], f.dir)],
    ['run', runCli(['run', `--task=${f.taskPath}`, `--models=${models}`, `--dir=${repo}`, '--dry-run'], f.dir, { FLOW_HOME: join(f.dir, 'home') })],
    ['managed', runCli(['run', '--managed', `--task=${f.taskPath}`, `--dir=${repo}`, `--ledger-root=${join(f.dir, 'ledger')}`, '--json'], f.dir)],
  ];
  for (const [label, result] of results) {
    assert.equal(result.status, 2, `${label}: ${result.stdout}\n${result.stderr}`);
    const text = label === 'managed' ? errorCodeOf(result.stdout) : result.stderr;
    assert.match(text, /E1 admission refused \(task-authoring-digest-mismatch\)/u, label);
    assert.doesNotMatch(result.stderr, /^\s+at\s+/m, label);
  }
});

test('C3 foreground run rejection: canonical mismatch and missing book create no runId, ledger row, worktree, attempt or marker', (t) => {
  for (const mode of ['mismatch', 'missing-book']) {
    const f = writeFixture(t, {
      id: `E1-RUN-${mode === 'mismatch' ? 'MISMATCH' : 'BOOK'}`,
      ...(mode === 'mismatch' ? { taskDeclaredSha: OTHER_SHA } : { writeBook: false }),
    });
    const repo = join(f.dir, 'repo');
    initGit(repo);
    const marker = join(f.dir, 'executor-started');
    const models = writeModels(f.dir, marker);
    const home = join(f.dir, 'home');
    writeFileSync(join(repo, 'baseline.txt'), 'baseline\n');
    const before = treeSnapshot(f.dir);
    const result = runCli([
      'run', `--task=${f.taskPath}`, `--models=${models}`, `--dir=${repo}`, '--json',
    ], f.dir, { FLOW_HOME: home });
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.equal(result.stderr, '');
    const parsed = JSON.parse(result.stdout) as { ok?: boolean; error?: { code?: string; message?: string } };
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error?.code, 'input');
    assert.match(parsed.error?.message ?? '', mode === 'mismatch' ? /task-authoring-digest-mismatch/u : /book-missing/u);
    assert.doesNotMatch(result.stdout + result.stderr, /^\s+at\s+/m);
    assert.equal(existsSync(marker), false);
    assert.equal(existsSync(home), false);
    assert.deepEqual(treeSnapshot(f.dir), before);
    const text = runCli([
      'run', `--task=${f.taskPath}`, `--models=${models}`, `--dir=${repo}`, '--dry-run',
    ], f.dir, { FLOW_HOME: home });
    assert.equal(text.status, 2);
    assert.equal(text.stdout, '');
    assert.match(text.stderr, mode === 'mismatch' ? /task-authoring-digest-mismatch/u : /book-missing/u);
    assert.deepEqual(treeSnapshot(f.dir), before);
  }
});

test('C3 managed rejection: canonical mismatch and missing book write no ledger/stateDir/runId/PID and never call --cmd', (t) => {
  for (const mode of ['mismatch', 'missing-book']) {
    const f = writeFixture(t, {
      id: `E1-MGD-${mode === 'mismatch' ? 'MISMATCH' : 'BOOK'}`,
      ...(mode === 'mismatch' ? { taskDeclaredSha: OTHER_SHA } : { writeBook: false }),
    });
    const repo = join(f.dir, 'repo');
    initGit(repo);
    const ledger = join(f.dir, 'ledger');
    const marker = join(f.dir, 'cmd-ran');
    const cmd = `${process.execPath} -e 'require("node:fs").writeFileSync(${JSON.stringify(marker)}, "started")'`;
    const before = treeSnapshot(f.dir);
    const result = runCli([
      'run', '--managed', `--task=${f.taskPath}`, `--dir=${repo}`, `--ledger-root=${ledger}`, `--cmd=${cmd}`, '--json',
    ], f.dir);
    assert.equal(result.status, 2, result.stdout + result.stderr);
    const parsed = JSON.parse(result.stdout) as { ok?: boolean; error?: { code?: string; message?: string } };
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error?.code, 'input');
    assert.match(parsed.error?.message ?? '', mode === 'mismatch' ? /task-authoring-digest-mismatch/u : /book-missing/u);
    assert.doesNotMatch(result.stdout + result.stderr, /^\s+at\s+/m);
    assert.equal(existsSync(ledger), false);
    assert.equal(existsSync(marker), false);
    assert.deepEqual(treeSnapshot(f.dir), before);
  }
});

test('C4 brief and dispatch positive: --out writes the task book and dispatch prompt', (t) => {
  const f = writeFixture(t, { id: 'E1-OUT' });
  const bookOut = join(f.dir, 'rendered-book.md');
  const brief = runCli(['brief', `--task=${f.taskPath}`, `--out=${bookOut}`], f.dir);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(readFileSync(bookOut, 'utf8'), /Task E1-OUT/);
  const promptOut = join(f.dir, 'dispatch.md');
  const dispatch = runCli(['dispatch', `--task=${f.taskPath}`, `--out=${promptOut}`], f.dir);
  assert.equal(dispatch.status, 0, dispatch.stderr);
  assert.match(readFileSync(promptOut, 'utf8'), /## 2\. Task brief/u);
});

test('C4 foreground run positive with valid authoring/book: dry-run completes the original run path', (t) => {
  const f = writeFixture(t, { id: 'E1-RUN-OK' });
  const repo = join(f.dir, 'repo');
  initGit(repo);
  const marker = join(f.dir, 'executor-started');
  const models = writeModels(f.dir, marker);
  const home = join(f.dir, 'home');
  const result = runCli([
    'run', `--task=${f.taskPath}`, `--models=${models}`, `--dir=${repo}`, '--dry-run', '--json',
  ], f.dir, { FLOW_HOME: home });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const parsed = JSON.parse(result.stdout) as { ok?: boolean; taskId?: string; dryRun?: boolean };
  assert.equal(parsed.ok, true);
  assert.equal(parsed.taskId, 'E1-RUN-OK');
  assert.equal(existsSync(marker), false);
});

test('C4 managed run positive with valid authoring/book: accepts into temp ledger with no --cmd and no process', (t) => {
  const f = writeFixture(t, {
    id: 'E1-MGD-OK',
    task: { estimate: { minutes: 5, basis: 'fixture', primary: 'fake' } },
  });
  const repo = join(f.dir, 'repo');
  initGit(repo);
  const ledger = join(f.dir, 'ledger');
  const result = runCli([
    'run', '--managed', `--task=${f.taskPath}`, `--dir=${repo}`, `--ledger-root=${ledger}`, '--json',
  ], f.dir);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const parsed = JSON.parse(result.stdout) as { ok?: boolean; accepted?: boolean; state?: string; launched?: boolean; pid?: number | null; runId?: string };
  assert.equal(parsed.ok, true);
  assert.equal(parsed.accepted, true);
  assert.equal(parsed.launched, false);
  assert.equal(parsed.pid, null);
  assert.equal(typeof parsed.runId, 'string');
  assert.equal(parsed.state, 'queued');
  const ledgerFiles = treeSnapshot(ledger);
  assert.ok(ledgerFiles.some((line) => line.startsWith('F ') && line.includes('events.jsonl')));
});

test('C4 alias MCP flow_brief: same brief CLI argv (--task/optional --role-card) works positively and refuses book missing', (t) => {
  const plugin = readFileSync(PLUGIN, 'utf8');
  assert.match(plugin, /case 'flow_brief':[\s\S]*?argv\.push\('brief', `--task=\$\{requireString\(args, 'task'\)\}`\);[\s\S]*?--role-card=/u);
  const f = writeFixture(t, { id: 'E1-MCP' });
  const roleCard = join(f.dir, 'role-card.md');
  writeFileSync(roleCard, '---\ntitle: Role card\ndoc_type: role_card\n---\n\n# Builder role card\n');
  const ok = runCli(['brief', `--task=${f.taskPath}`], f.dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Task E1-MCP/);
  const withCard = runCli(['brief', `--task=${f.taskPath}`, `--role-card=${roleCard}`], f.dir);
  assert.equal(withCard.status, 0, withCard.stderr);
  const missing = writeFixture(t, { id: 'E1-MCP-MISS', writeBook: false });
  const refused = runCli(['brief', `--task=${missing.taskPath}`], missing.dir);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /book-missing/);
});

test('C4 alias auto next: real brief branch refuses an authoring task without book and writes nothing; generateBrief with auto options shape allows valid fixture', (t) => {
  const dir = tempDir(t, 'flow-e1-auto-');
  const kit = join(dir, 'kit');
  mkdirSync(join(kit, '08-角色卡'), { recursive: true });
  writeFileSync(join(kit, '08-角色卡', 'builder.md'), '---\ntitle: builder\ndoc_type: role_card\n---\n\n# Builder\n');
  writeFileSync(join(dir, '.flow.json'), `${JSON.stringify({ project: 'e1-auto', kit: { path: kit, version: 'v4.5' } })}\n`);
  const tasks = join(dir, 'docs/engineering/tasks');
  mkdirSync(tasks, { recursive: true });
  const id = 'E1-AUTO';
  const task = {
    id, title: 'Auto fixture', role: 'builder', objective: 'Auto brief alias.',
    criteria: [{ id: 'C1', statement: 'auto' }], allowed_paths: ['src/**'], forbidden_paths: [],
    experience: { note: 'fixture' }, doc_impact: { note: 'fixture' }, plan_version: 1,
    authoring: { seat: 'Astra', output_ref: `session-01/${id}/v1`, content_sha256: PLACEHOLDER },
  };
  const bookTemplate = defaultBook(id, PLACEHOLDER);
  const digest = canonicalAuthoringTaskBookDigest(`${JSON.stringify(task, null, 2)}\n`, bookTemplate);
  (task.authoring as Record<string, unknown>).content_sha256 = digest;
  const taskPath = join(tasks, `${id}.task.json`);
  writeFileSync(taskPath, `${JSON.stringify(task, null, 2)}\n`);
  const before = treeSnapshot(dir);
  const next = runCli(['auto', 'next', '--dir', dir, '--json'], dir);
  assert.equal(next.status, 0, next.stderr);
  const parsed = JSON.parse(next.stdout) as { action?: string; performed?: boolean; message?: string };
  assert.equal(parsed.action, 'brief');
  assert.equal(parsed.performed, false);
  assert.match(parsed.message ?? '', /book-missing/u);
  assert.deepEqual(treeSnapshot(dir), before);
  const bookPath = join(tasks, `任务书-${id}.md`);
  writeFileSync(bookPath, defaultBook(id, digest));
  const outPath = join(tasks, 'rendered-alias.md');
  const direct = generateBrief({ taskPath, outPath, force: false, cwd: dir });
  assert.equal(direct.taskId, id);
  assert.match(readFileSync(outPath, 'utf8'), /Auto fixture/u);
  assert.match(direct.markdown, /Auto fixture/u);
});

test('C4 alias model explain: dryRun through runTask allows valid authoring and refuses canonical mismatch with shared code', (t) => {
  const f = writeFixture(t, { id: 'E1-EXPLAIN' });
  const repo = join(f.dir, 'repo');
  initGit(repo);
  const models = writeModels(f.dir);
  const ok = runCli(['model', 'explain', `--task=${f.taskPath}`, `--models=${models}`, `--dir=${repo}`, '--json'], f.dir);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  const parsed = JSON.parse(ok.stdout) as { ok?: boolean; taskId?: string };
  assert.equal(parsed.ok, true);
  assert.equal(parsed.taskId, 'E1-EXPLAIN');
  const bad = writeFixture(t, { id: 'E1-EXPLAIN-BAD', taskDeclaredSha: OTHER_SHA });
  const badRepo = join(bad.dir, 'repo');
  initGit(badRepo);
  const badModels = writeModels(bad.dir);
  const refused = runCli(['model', 'explain', `--task=${bad.taskPath}`, `--models=${badModels}`, `--dir=${badRepo}`, '--json'], bad.dir);
  assert.equal(refused.status, 2, refused.stdout + refused.stderr);
  assert.match(errorCodeOf(refused.stdout), /task-authoring-digest-mismatch/u);
});

test('C2 one snapshot: after capture, overwriting task and book on disk does not change brief/dispatch/run results', (t) => {
  const f = writeFixture(t, { id: 'E1-SNAP' });
  const snapshot = captureE1Admission({ cwd: f.dir, taskPath: f.taskPath });
  assert.equal(snapshot.decision.allowed, true);
  assert.equal(snapshot.bookAvailability, 'read');
  const originalTask = readFileSync(f.taskPath, 'utf8');
  const originalBook = readFileSync(f.bookPath, 'utf8');
  writeFileSync(f.taskPath, '{ broken json');
  writeFileSync(f.bookPath, 'corrupted\r\n');
  const brief = generateBrief({ taskPath: f.taskPath, force: false, cwd: f.dir, snapshot });
  assert.equal(brief.taskId, 'E1-SNAP');
  const dispatch = buildDispatchPrompt({ taskPath: f.taskPath, force: false, cwd: f.dir, snapshot });
  assert.equal(dispatch.taskId, 'E1-SNAP');
  assert.match(dispatch.prompt, /E1-SNAP/);
  const repo = join(f.dir, 'repo');
  initGit(repo);
  const models = writeModels(f.dir);
  const injected = runTask({
    taskPath: f.taskPath, modelsPath: models, dir: repo, dryRun: true, cwd: f.dir, snapshot,
  });
  assert.equal(injected.taskId, 'E1-SNAP');
  assert.equal(injected.ok, true);
  const dry = runCli(['run', `--task=${f.taskPath}`, `--models=${models}`, `--dir=${repo}`, '--dry-run', '--json'], f.dir, { FLOW_HOME: join(f.dir, 'home') });
  // The CLI has no injected snapshot: it must re-read the now-broken files and refuse.
  assert.equal(dry.status, 2);
  writeFileSync(f.taskPath, originalTask);
  writeFileSync(f.bookPath, originalBook);
  const fresh = captureE1Admission({ cwd: f.dir, taskPath: f.taskPath });
  assert.equal(fresh.decision.allowed, true);
});

test('C5 one snapshot: capture reads default book beside the task and explicit book path overrides it', (t) => {
  const f = writeFixture(t, { id: 'E1-PATH' });
  const first = captureE1Admission({ cwd: f.dir, taskPath: f.taskPath });
  assert.equal(first.bookAbsolute, f.bookPath);
  assert.equal(first.decision.allowed, true);
  const alt = join(f.dir, 'nested', 'alt-book.md');
  mkdirSync(dirname(alt), { recursive: true });
  writeFileSync(alt, f.bookRaw, 'utf8');
  rmSync(f.bookPath);
  const missingDefault = captureE1Admission({ cwd: f.dir, taskPath: f.taskPath });
  assert.equal(missingDefault.decision.reason, 'book-missing');
  const explicit = captureE1Admission({ cwd: f.dir, taskPath: f.taskPath, bookPath: alt });
  assert.equal(explicit.decision.allowed, true);
  assert.equal(explicit.bookAbsolute, alt);
});

test('C2 same task/book snapshot: task raw bytes and book raw bytes are reused, not path strings', (t) => {
  const f = writeFixture(t, { id: 'E1-BYTES' });
  const snapshot = captureE1Admission({ cwd: f.dir, taskPath: f.taskPath });
  assert.equal(snapshot.taskRaw, f.taskRaw);
  assert.equal(snapshot.bookRaw, f.bookRaw);
  assert.equal(sha256(snapshot.taskBytes), sha256(f.taskRaw));
  assert.equal(sha256(snapshot.bookBytes ?? Buffer.alloc(0)), sha256(f.bookRaw));
  assert.equal(snapshot.decision.allowed, true);
});

test('C2/C4 explicit --book=<file> works at all four real entry points without a default-name book', (t) => {
  const f = writeFixture(t, {
    id: 'E1-BOOKOPT',
    task: { estimate: { minutes: 5, basis: 'fixture', primary: 'fake' } },
  });
  const alt = join(f.dir, 'elsewhere', 'selected-book.md');
  mkdirSync(dirname(alt), { recursive: true });
  writeFileSync(alt, f.bookRaw, 'utf8');
  rmSync(f.bookPath);
  const repo = join(f.dir, 'repo');
  initGit(repo);
  const models = writeModels(f.dir);
  const brief = runCli(['brief', `--task=${f.taskPath}`, `--book=${alt}`], f.dir);
  assert.equal(brief.status, 0, brief.stderr);
  const dispatch = runCli(['dispatch', `--task=${f.taskPath}`, `--book=${alt}`], f.dir);
  assert.equal(dispatch.status, 0, dispatch.stderr);
  const run = runCli(['run', `--task=${f.taskPath}`, `--book=${alt}`, `--models=${models}`, `--dir=${repo}`, '--dry-run', '--json'], f.dir, { FLOW_HOME: join(f.dir, 'home') });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const managed = runCli(['run', '--managed', `--task=${f.taskPath}`, `--book=${alt}`, `--dir=${repo}`, `--ledger-root=${join(f.dir, 'ledger')}`, '--json'], f.dir);
  assert.equal(managed.status, 0, managed.stdout + managed.stderr);
  const parsed = JSON.parse(managed.stdout) as { accepted?: boolean };
  assert.equal(parsed.accepted, true);
});
