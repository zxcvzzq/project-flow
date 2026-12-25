import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { canonicalAuthoringTaskBookDigest, canonicalPlanningPackageDigest } from '../src/core/authoring-source-evidence.ts';
import { compileRoleView } from '../src/core/role-view.ts';

// Offline dual-entry parity tests for the thin product CLI adapter
// (src/commands/exec-contract.ts) against the accepted standalone tool
// (src/tools/exec-contract.ts). Only Node built-ins and a temporary git repo.

type JsonRecord = Record<string, any>;

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const TASK_PATH = join(ROOT, 'docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json');
const BOOK_PATH = join(ROOT, 'docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md');
const TOOL_PATH = join(ROOT, 'src/tools/exec-contract.ts');
const MODULE_PATH = join(ROOT, 'src/commands/exec-contract.ts');
const realTaskRaw = readFileSync(TASK_PATH, 'utf8');
const realBookRaw = readFileSync(BOOK_PATH, 'utf8');
const ZERO_HASH = '0'.repeat(64);

interface SignedFixture { task: JsonRecord; taskRaw: string; bookRaw: string; digest: string }
interface GitRepoFixture { dir: string; sourceHead: string; sourceTree: string; head: string; tree: string }
interface CliFiles { dir: string; taskPath: string; bookPath: string; runtimePath: string }
interface CliFixture extends CliFiles { repo: GitRepoFixture; task: JsonRecord; taskRaw: string; bookRaw: string; runtime: JsonRecord }
interface CliResult { status: number; stdout: string; stderr: string; json: JsonRecord | null }

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort for the OS temp area */ }
  }
});

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

function cloneRealTask(): JsonRecord {
  return JSON.parse(realTaskRaw) as JsonRecord;
}

function resign(task: JsonRecord, book: string): SignedFixture {
  const next = JSON.parse(JSON.stringify(task)) as JsonRecord;
  if (!next.authoring || typeof next.authoring !== 'object') throw new Error('fixture task has no authoring object');
  next.authoring.content_sha256 = ZERO_HASH;
  const markedBook = book.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + ZERO_HASH);
  if (!markedBook.includes(ZERO_HASH)) throw new Error('fixture book has no content_sha256 frontmatter line');
  const digest = canonicalAuthoringTaskBookDigest(JSON.stringify(next, null, 2), markedBook);
  next.authoring.content_sha256 = digest;
  const nextBook = book.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + digest);
  return { task: next, taskRaw: JSON.stringify(next, null, 2), bookRaw: nextBook, digest };
}

function makeRuntime(task: JsonRecord, overrides: JsonRecord = {}): JsonRecord {
  return {
    schemaVersion: 1,
    taskId: task.id,
    planVersion: task.plan_version,
    dispatchId: 'dispatch-fixture-001',
    role: task.role,
    workdir: '/tmp/pf-exec-contract-fixture',
    sourceHead: task.repo.head,
    sourceTree: task.repo.tree,
    baseline: task.repo.head,
    budget: { approvedMinutes: 120, approvedExtensionMinutes: 60, approvalRef: 'approval-fixture-001' },
    ...overrides,
  };
}

function runGit(dir: string, args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function makeGitRepo(): GitRepoFixture {
  const dir = makeTempDir('pf-contract-cli-repo-');
  runGit(dir, ['init', '-q', '-b', 'main']);
  runGit(dir, ['config', 'user.name', 'PF Contract CLI Test']);
  runGit(dir, ['config', 'user.email', 'pf-contract-cli-test@example.invalid']);
  runGit(dir, ['config', 'commit.gpgsign', 'false']);
  runGit(dir, ['config', 'maintenance.auto', 'false']);
  runGit(dir, ['config', 'maintenance.autoDetach', 'false']);
  runGit(dir, ['config', 'gc.auto', '0']);
  writeFileSync(join(dir, 'source.txt'), 'source\n');
  runGit(dir, ['add', 'source.txt']);
  runGit(dir, ['-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0', 'commit', '-q', '-m', 'source']);
  const sourceHead = runGit(dir, ['rev-parse', 'HEAD']);
  const sourceTree = runGit(dir, ['rev-parse', 'HEAD^{tree}']);
  writeFileSync(join(dir, 'advance.txt'), 'advance\n');
  runGit(dir, ['add', 'advance.txt']);
  runGit(dir, ['-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0', 'commit', '-q', '-m', 'advance']);
  const head = runGit(dir, ['rev-parse', 'HEAD']);
  const tree = runGit(dir, ['rev-parse', 'HEAD^{tree}']);
  return { dir, sourceHead, sourceTree, head, tree };
}

function fixtureForRepo(repo: GitRepoFixture, head = repo.sourceHead, tree = repo.sourceTree): { signed: SignedFixture; runtime: JsonRecord } {
  const task = cloneRealTask();
  task.repo = { ...task.repo, path: repo.dir, branch: 'main', head, tree };
  const signed = resign(task, realBookRaw);
  const runtime = makeRuntime(signed.task, { workdir: repo.dir, baseline: repo.sourceHead });
  return { signed, runtime };
}

function writeCliFiles(dir: string, signed: SignedFixture, runtime: JsonRecord): CliFiles {
  const taskPath = join(dir, 'task.json');
  const bookPath = join(dir, 'book.md');
  const runtimePath = join(dir, 'runtime.json');
  writeFileSync(taskPath, signed.taskRaw);
  writeFileSync(bookPath, signed.bookRaw);
  writeJson(runtimePath, runtime);
  return { dir, taskPath, bookPath, runtimePath };
}

function setupCliFixture(): CliFixture {
  const repo = makeGitRepo();
  const { signed, runtime } = fixtureForRepo(repo);
  const files = writeCliFiles(makeTempDir('pf-contract-cli-work-'), signed, runtime);
  return { ...files, repo, task: signed.task, taskRaw: signed.taskRaw, bookRaw: signed.bookRaw, runtime };
}

const RUNNER_FILE = join(makeTempDir('pf-contract-cli-runner-'), 'run-contract.mjs');
writeFileSync(RUNNER_FILE, [
  'import { runContract, CONTRACT_USAGE } from ' + JSON.stringify(pathToFileURL(MODULE_PATH).href) + ';',
  "if (process.argv[2] === '__usage__') { process.stdout.write(CONTRACT_USAGE); }",
  'else { process.exitCode = runContract(process.argv.slice(2)); }',
].join('\n') + '\n');

function runNode(script: string, args: string[], cwd: string, env?: Record<string, string>): CliResult {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: 'utf8',
    env: env === undefined ? process.env : { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });
  let json: JsonRecord | null = null;
  try {
    const parsed: unknown = JSON.parse(result.stdout);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) json = parsed as JsonRecord;
  } catch { json = null; }
  return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr, json };
}

function runNew(args: string[], cwd: string = ROOT, env?: Record<string, string>): CliResult {
  return runNode(RUNNER_FILE, args, cwd, env);
}

function runTool(args: string[], cwd: string = ROOT): CliResult {
  return runNode(TOOL_PATH, args, cwd);
}

function compileArgv(fix: CliFiles, outName: string, extra: string[] = []): string[] {
  const outPath = isAbsolute(outName) ? outName : join(fix.dir, outName);
  return ['compile', '--task=' + fix.taskPath, '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--out=' + outPath, ...extra];
}

function checkArgv(fix: CliFiles, contractName: string, extra: string[] = []): string[] {
  const contractPath = isAbsolute(contractName) ? contractName : join(fix.dir, contractName);
  return ['check', '--task=' + fix.taskPath, '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--contract=' + contractPath, ...extra];
}

function compileNew(fix: CliFiles, outName: string, extra: string[] = []): CliResult {
  return runNew([...compileArgv(fix, outName, extra), '--json'], fix.dir);
}

function compileTool(fix: CliFiles, outName: string, extra: string[] = []): CliResult {
  return runTool([...compileArgv(fix, outName, extra), '--json'], fix.dir);
}

function checkNew(fix: CliFiles, contractName: string, extra: string[] = []): CliResult {
  return runNew([...checkArgv(fix, contractName, extra), '--json'], fix.dir);
}

function checkTool(fix: CliFiles, contractName: string, extra: string[] = []): CliResult {
  return runTool([...checkArgv(fix, contractName, extra), '--json'], fix.dir);
}

function assertJsonLine(result: CliResult): JsonRecord {
  assert.ok(result.json !== null, 'stdout must be JSON (single line): ' + result.stdout.slice(0, 200));
  const lines = result.stdout.split('\n');
  assert.equal(lines.length, 2, 'stdout must be exactly one JSON line');
  assert.equal(lines[1], '');
  assert.equal(result.stderr, '');
  return result.json as JsonRecord;
}

function findingsOf(result: CliResult): JsonRecord[] {
  return Array.isArray(result.json?.findings) ? result.json.findings as JsonRecord[] : [];
}

function snapshotDir(dir: string): string[] {
  const rows: string[] = [];
  const walk = (current: string, rel: string): void => {
    const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = join(current, entry.name);
      const childRel = rel === '' ? entry.name : rel + '/' + entry.name;
      if (entry.isDirectory()) walk(full, childRel);
      else {
        const stat = statSync(full);
        rows.push(childRel + '|' + stat.size + '|' + sha256(readFileSync(full)) + '|' + stat.mtimeMs);
      }
    }
  };
  walk(dir, '');
  return rows;
}

// ---------------------------------------------------------------------------
// C1: exports, help, JSON channel and argument errors.
// ---------------------------------------------------------------------------

test('C1: exports CONTRACT_USAGE and runContract and all help forms print the usage with exit 0', async () => {
  const mod = await import('../src/commands/exec-contract.ts');
  assert.equal(typeof mod.runContract, 'function');
  assert.equal(typeof mod.CONTRACT_USAGE, 'string');
  assert.ok(mod.CONTRACT_USAGE.length > 0);
  assert.match(mod.CONTRACT_USAGE, /flow contract compile/);
  assert.match(mod.CONTRACT_USAGE, /flow contract check/);
  assert.match(mod.CONTRACT_USAGE, /--force/);
  assert.match(mod.CONTRACT_USAGE, /--json/);
  const usage = runNew(['__usage__']);
  assert.equal(usage.status, 0);
  assert.equal(usage.stdout, mod.CONTRACT_USAGE);
  const helpForms = [['--help'], ['-h'], ['help'], ['compile', '--help'], ['compile', '-h'], ['check', '--help'], ['check', '-h'], ['compile', 'help']];
  for (const args of helpForms) {
    const r = runNew(args);
    assert.equal(r.status, 0, args.join(' '));
    assert.equal(r.stderr, '');
    assert.equal(r.stdout, mod.CONTRACT_USAGE + '\n');
  }
});

test('C1: compile writes tool-identical bytes, a single-line JSON report and empty stderr', () => {
  const fix = setupCliFixture();
  const r = compileNew(fix, 'contract-new.md');
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const j = assertJsonLine(r);
  assert.equal(j.schemaVersion, 1);
  assert.equal(j.ok, true);
  assert.equal(j.command, 'contract');
  assert.equal(j.subcommand, 'compile');
  const text = readFileSync(join(fix.dir, 'contract-new.md'), 'utf8');
  assert.equal(j.contractSha256, sha256(text));
  assert.equal(j.expectedContractSha256, null);
  assert.deepEqual(j.findings, []);
  const t = compileTool(fix, 'contract-tool.md');
  assert.equal(t.status, 0, t.stderr || t.stdout);
  assert.deepEqual(readFileSync(join(fix.dir, 'contract-new.md')), readFileSync(join(fix.dir, 'contract-tool.md')));
  // Supplement inputs also produce byte-identical output.
  const sup = join(fix.dir, 'supplement.md');
  writeFileSync(sup, '补充夹具：not part of the frozen contract.\n');
  const rs = compileNew(fix, 'contract-new-sup.md', ['--supplement=' + sup]);
  assert.equal(rs.status, 0, rs.stderr || rs.stdout);
  const ts = compileTool(fix, 'contract-tool-sup.md', ['--supplement=' + sup]);
  assert.equal(ts.status, 0, ts.stderr || ts.stdout);
  assert.deepEqual(readFileSync(join(fix.dir, 'contract-new-sup.md')), readFileSync(join(fix.dir, 'contract-tool-sup.md')));
  const js = assertJsonLine(rs);
  assert.equal(js.supplementSha256, sha256(readFileSync(sup)));
});

test('C1: compile supports human output and is byte-stable across cwd and environment', () => {
  const fix = setupCliFixture();
  const human = runNew(compileArgv(fix, 'human.md'), fix.dir);
  assert.equal(human.status, 0, human.stderr || human.stdout);
  assert.equal(human.stderr, '');
  assert.match(human.stdout, /contract compiled:/);
  assert.equal(human.json, null);
  const text = readFileSync(join(fix.dir, 'human.md'));
  const otherCwd = makeTempDir('pf-contract-cli-cwd-');
  const envRun = runNew(compileArgv(fix, 'env.md'), otherCwd, { PF_BUDGET_MINUTES: '999', FLOW_BUDGET_MINUTES: '999', BUDGET_MINUTES: '999', FLOW_DEFAULT_BUDGET: '999' });
  assert.equal(envRun.status, 0, envRun.stderr || envRun.stdout);
  assert.deepEqual(readFileSync(join(fix.dir, 'env.md')), text);
  const tool = compileTool(fix, 'human-tool.md');
  assert.equal(tool.status, 0);
  assert.deepEqual(text, readFileSync(join(fix.dir, 'human-tool.md')));
});

test('C1: an existing --out without --force exits 2 with OUTPUT_EXISTS and leaves the file untouched', () => {
  const fix = setupCliFixture();
  const out = join(fix.dir, 'existing.md');
  writeFileSync(out, 'KEEP-ME\n');
  const r = compileNew(fix, 'existing.md');
  assert.equal(r.status, 2);
  const j = assertJsonLine(r);
  assert.equal(j.ok, false);
  assert.equal(j.command, 'contract');
  assert.equal(j.error.code, 'OUTPUT_EXISTS');
  assert.equal(j.error.path, out);
  assert.equal(readFileSync(out, 'utf8'), 'KEEP-ME\n');
  assert.deepEqual(readdirSync(fix.dir).filter((name) => name.includes('.tmp-')), []);
  const human = runNew(compileArgv(fix, 'existing.md'), fix.dir);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /OUTPUT_EXISTS/);
  assert.doesNotMatch(human.stderr, /^\s+at /m);
  assert.equal(readFileSync(out, 'utf8'), 'KEEP-ME\n');
});

test('C1: --force atomically replaces an existing contract and leaves no temp file', () => {
  const fix = setupCliFixture();
  const out = join(fix.dir, 'replace.md');
  writeFileSync(out, 'OLD-CONTENT\n');
  const r = compileNew(fix, 'replace.md', ['--force']);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assertJsonLine(r);
  const tool = compileTool(fix, 'replace-tool.md');
  assert.equal(tool.status, 0);
  assert.deepEqual(readFileSync(out), readFileSync(join(fix.dir, 'replace-tool.md')));
  assert.deepEqual(readdirSync(fix.dir).filter((name) => name.includes('.tmp-')), []);
});

test('C1: semantic compile failure exits 1, reports findings, writes nothing and never clobbers with --force', () => {
  const fix = setupCliFixture();
  writeFileSync(fix.bookPath, fix.bookRaw + '\nTAMPERED-BOOK-MARKER\n');
  const r = compileNew(fix, 'never.md');
  assert.equal(r.status, 1, r.stderr || r.stdout);
  const j = assertJsonLine(r);
  assert.equal(j.ok, false);
  assert.ok((j.findings as JsonRecord[]).some((finding) => finding.code === 'AUTHORING_DIGEST_MISMATCH'));
  assert.equal(existsSync(join(fix.dir, 'never.md')), false);
  const tool = compileTool(fix, 'tool-never.md');
  assert.equal(tool.status, 1);
  assert.deepEqual((j.findings as JsonRecord[]).map((finding) => finding.code), findingsOf(tool).map((finding) => finding.code));
  assert.equal(existsSync(join(fix.dir, 'tool-never.md')), false);
  const out = join(fix.dir, 'keep-force.md');
  writeFileSync(out, 'KEEP-FORCE\n');
  const forced = compileNew(fix, 'keep-force.md', ['--force']);
  assert.equal(forced.status, 1);
  assert.equal(readFileSync(out, 'utf8'), 'KEEP-FORCE\n');
});

test('C1: check passes on a compiled contract, reports expectedContractSha256 and is read-only', () => {
  const fix = setupCliFixture();
  assert.equal(compileNew(fix, 'base.md').status, 0);
  const before = snapshotDir(fix.dir);
  const r = checkNew(fix, 'base.md');
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const j = assertJsonLine(r);
  assert.equal(j.ok, true);
  assert.equal(j.command, 'contract');
  assert.equal(j.subcommand, 'check');
  assert.deepEqual(j.findings, []);
  const text = readFileSync(join(fix.dir, 'base.md'), 'utf8');
  assert.equal(j.contractSha256, sha256(text));
  assert.equal(j.expectedContractSha256, null);
  assert.deepEqual(snapshotDir(fix.dir), before);
  const human = runNew(checkArgv(fix, 'base.md'), fix.dir);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.match(human.stdout, /contract check: ok/);
  assert.deepEqual(snapshotDir(fix.dir), before);
});

test('C1: check flags a tampered contract as CONTRACT_DRIFT exit 1 with the same codes as the tool', () => {
  const fix = setupCliFixture();
  assert.equal(compileNew(fix, 'base.md').status, 0);
  const baseText = readFileSync(join(fix.dir, 'base.md'), 'utf8');
  const tampered = baseText.replace('src/core/exec-contract.ts', 'src/core/exec-contractX.ts');
  assert.notEqual(tampered, baseText);
  writeFileSync(join(fix.dir, 'tampered.md'), tampered);
  const before = snapshotDir(fix.dir);
  const r = checkNew(fix, 'tampered.md');
  const t = checkTool(fix, 'tampered.md');
  assert.equal(r.status, 1);
  assert.equal(t.status, 1);
  const j = assertJsonLine(r);
  assert.equal(j.ok, false);
  assert.deepEqual(findingsOf(r).map((finding) => finding.code), findingsOf(t).map((finding) => finding.code));
  assert.deepEqual(findingsOf(r).map((finding) => finding.code), ['CONTRACT_DRIFT']);
  assert.equal(j.contractSha256, sha256(tampered));
  assert.equal(j.expectedContractSha256, sha256(baseText));
  assert.deepEqual(snapshotDir(fix.dir), before);
  writeFileSync(join(fix.dir, 'newline.md'), baseText + '\n');
  const rn = checkNew(fix, 'newline.md');
  const tn = checkTool(fix, 'newline.md');
  assert.equal(rn.status, 1);
  assert.equal(tn.status, 1);
  assert.deepEqual(findingsOf(rn).map((finding) => finding.code), ['CONTRACT_DRIFT']);
  assert.deepEqual(findingsOf(rn).map((finding) => finding.code), findingsOf(tn).map((finding) => finding.code));
});

test('C1: check detects runtime drift by recompiling from source, identically to the tool', () => {
  const fix = setupCliFixture();
  assert.equal(compileNew(fix, 'base.md').status, 0);
  writeJson(fix.runtimePath, { ...fix.runtime, dispatchId: 'dispatch-fixture-002' });
  const r = checkNew(fix, 'base.md');
  const t = checkTool(fix, 'base.md');
  assert.equal(r.status, 1);
  assert.equal(t.status, 1);
  assert.deepEqual(findingsOf(r).map((finding) => finding.code), findingsOf(t).map((finding) => finding.code));
  assert.ok(findingsOf(r).some((finding) => finding.code === 'CONTRACT_DRIFT'));
  assert.notEqual(r.json?.expectedContractSha256, r.json?.contractSha256);
  writeJson(fix.runtimePath, { ...fix.runtime, sourceHead: 'f'.repeat(40) });
  const rr = checkNew(fix, 'base.md');
  const tt = checkTool(fix, 'base.md');
  assert.equal(rr.status, 1);
  assert.equal(tt.status, 1);
  assert.deepEqual(findingsOf(rr).map((finding) => finding.code), findingsOf(tt).map((finding) => finding.code));
  assert.ok(findingsOf(rr).some((finding) => finding.code === 'RUNTIME_DRIFT'));
});

test('C1: check rejects a planning-only authoring digest with the same codes as the tool', () => {
  const fix = setupCliFixture();
  const planning = canonicalPlanningPackageDigest(fix.taskRaw);
  const legacyTask = JSON.parse(fix.taskRaw) as JsonRecord;
  legacyTask.authoring.content_sha256 = planning;
  const legacyBook = fix.bookRaw.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + planning);
  assert.notEqual(legacyBook, fix.bookRaw);
  writeFileSync(fix.taskPath, JSON.stringify(legacyTask, null, 2));
  writeFileSync(fix.bookPath, legacyBook);
  const compiled = compileNew(fix, 'never-legacy.md');
  const toolCompiled = compileTool(fix, 'never-legacy-tool.md');
  assert.equal(compiled.status, 1);
  assert.equal(toolCompiled.status, 1);
  assert.deepEqual(findingsOf(compiled).map((finding) => finding.code), findingsOf(toolCompiled).map((finding) => finding.code));
  assert.ok(findingsOf(compiled).some((finding) => finding.code === 'LEGACY_PLANNING_DIGEST'));
  assert.ok(findingsOf(compiled).some((finding) => finding.code === 'AUTHORING_DIGEST_MISMATCH'));
  assert.equal(existsSync(join(fix.dir, 'never-legacy.md')), false);
  writeFileSync(join(fix.dir, 'placeholder.md'), '{}\n');
  const checked = checkNew(fix, 'placeholder.md');
  const toolChecked = checkTool(fix, 'placeholder.md');
  assert.equal(checked.status, 1);
  assert.equal(toolChecked.status, 1);
  assert.deepEqual(findingsOf(checked).map((finding) => finding.code), findingsOf(toolChecked).map((finding) => finding.code));
  assert.ok(findingsOf(checked).some((finding) => finding.code === 'LEGACY_PLANNING_DIGEST'));
});

test('C1: check reports missing, extra and edited supplements as CONTRACT_DRIFT like the tool', () => {
  const fix = setupCliFixture();
  assert.equal(compileNew(fix, 'plain.md').status, 0);
  const supp = join(fix.dir, 'supp.md');
  const original = 'supplement original bytes\n';
  writeFileSync(supp, original);
  assert.equal(compileNew(fix, 'with.md', ['--supplement=' + supp]).status, 0);
  const cases: Array<{ name: string; file: string; extra: string[] }> = [
    { name: 'missing', file: 'with.md', extra: [] },
    { name: 'extra', file: 'plain.md', extra: ['--supplement=' + supp] },
  ];
  for (const c of cases) {
    const r = checkNew(fix, c.file, c.extra);
    const t = checkTool(fix, c.file, c.extra);
    assert.equal(r.status, 1, c.name);
    assert.equal(t.status, 1, c.name);
    assert.deepEqual(findingsOf(r).map((finding) => finding.code), findingsOf(t).map((finding) => finding.code), c.name);
    assert.deepEqual(findingsOf(r).map((finding) => finding.code), ['CONTRACT_DRIFT'], c.name);
  }
  writeFileSync(supp, 'supplement edited bytes\n');
  const edited = checkNew(fix, 'with.md', ['--supplement=' + supp]);
  const editedTool = checkTool(fix, 'with.md', ['--supplement=' + supp]);
  assert.equal(edited.status, 1);
  assert.deepEqual(findingsOf(edited).map((finding) => finding.code), ['CONTRACT_DRIFT']);
  assert.deepEqual(findingsOf(edited).map((finding) => finding.code), findingsOf(editedTool).map((finding) => finding.code));
  writeFileSync(supp, original);
  assert.equal(checkNew(fix, 'with.md', ['--supplement=' + supp]).status, 0);
  assert.equal(checkNew(fix, 'plain.md').status, 0);
});

test('C1: unreadable, malformed and non-UTF-8 inputs exit 2 with a JSON error envelope and empty stderr', () => {
  const fix = setupCliFixture();
  assert.equal(compileNew(fix, 'base.md').status, 0);
  const badTask = join(fix.dir, 'bad-task.json');
  writeFileSync(badTask, '{ not json');
  const badRuntime = join(fix.dir, 'bad-runtime.json');
  writeFileSync(badRuntime, '{ not json');
  const badUtf8 = join(fix.dir, 'bad-utf8.md');
  writeFileSync(badUtf8, Buffer.from([0xff, 0xfe, 0x80]));
  const cases: Array<{ label: string; args: string[] }> = [
    { label: 'missing task', args: ['compile', '--task=' + join(fix.dir, 'nope.json'), '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--out=' + join(fix.dir, 'x1.md')] },
    { label: 'bad json task', args: ['compile', '--task=' + badTask, '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--out=' + join(fix.dir, 'x2.md')] },
    { label: 'bad json runtime', args: ['compile', '--task=' + fix.taskPath, '--book=' + fix.bookPath, '--runtime=' + badRuntime, '--out=' + join(fix.dir, 'x3.md')] },
    { label: 'non utf8 book', args: ['compile', '--task=' + fix.taskPath, '--book=' + badUtf8, '--runtime=' + fix.runtimePath, '--out=' + join(fix.dir, 'x4.md')] },
    { label: 'missing contract', args: ['check', '--task=' + fix.taskPath, '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--contract=' + join(fix.dir, 'nope.md')] },
  ];
  for (const c of cases) {
    const r = runNew([...c.args, '--json'], fix.dir);
    assert.equal(r.status, 2, c.label + ': ' + r.stdout.slice(0, 200));
    const j = assertJsonLine(r);
    assert.equal(j.ok, false, c.label);
    assert.equal(j.command, 'contract', c.label);
    assert.equal(j.schemaVersion, 1, c.label);
    assert.equal(typeof j.error.code, 'string', c.label);
    assert.equal(typeof j.error.message, 'string', c.label);
  }
  for (const name of ['x1.md', 'x2.md', 'x3.md', 'x4.md']) assert.equal(existsSync(join(fix.dir, name)), false, name);
  const human = runNew(['check', '--task=' + fix.taskPath, '--book=' + fix.bookPath, '--runtime=' + fix.runtimePath, '--contract=' + join(fix.dir, 'nope.md')], fix.dir);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.doesNotMatch(human.stderr, /^\s+at /m);
});

test('C1: usage errors exit 2 with a single-line JSON envelope (stderr empty) or a human hint', () => {
  const cases: string[][] = [
    ['--json'],
    ['unknown', '--json'],
    ['compile', '--json'],
    ['compile', '--task=x', '--book=y', '--runtime=z', '--json'],
    ['check', '--task=x', '--book=y', '--runtime=z', '--contract=c', '--out=o', '--json'],
    ['compile', '--task=a', '--book=b', '--runtime=c', '--out=d', '--bogus=1', '--json'],
    ['compile', '--task=', '--book=b', '--runtime=c', '--out=d', '--json'],
  ];
  for (const args of cases) {
    const r = runNew(args, ROOT);
    assert.equal(r.status, 2, args.join(' '));
    const j = assertJsonLine(r);
    assert.equal(j.ok, false);
    assert.equal(j.command, 'contract');
    assert.equal(j.error.code, 'USAGE_ERROR');
  }
  const human = runNew(['unknown'], ROOT);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /contract:/);
  assert.doesNotMatch(human.stderr, /^\s+at /m);
});

// ---------------------------------------------------------------------------
// C3: downstream interoperability with the accepted role-view core.
// ---------------------------------------------------------------------------

test('C3: contract bytes produced by runContract compile are accepted directly by compileRoleView', () => {
  const fix = setupCliFixture();
  const r = compileNew(fix, 'role-view-input.md');
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const contract = readFileSync(join(fix.dir, 'role-view-input.md'), 'utf8');
  const view = compileRoleView(contract, String(fix.task.role));
  assert.equal(view.ok, true, JSON.stringify(view.findings));
  assert.ok(view.view !== null && view.view.length > 0);
  assert.equal(view.contractSha256, sha256(contract));
  const parsedView = JSON.parse(view.view as string) as JsonRecord;
  assert.equal(parsedView.role, fix.task.role);
  assert.equal(parsedView.contractSha256, sha256(contract));
});

test('PF-CI-REPAIR-04 C2: makeGitRepo disables local git auto maintenance', () => {
  const repo = makeGitRepo();
  assert.equal(runGit(repo.dir, ['config', '--local', '--get', 'maintenance.auto']), 'false');
  assert.equal(runGit(repo.dir, ['config', '--local', '--get', 'maintenance.autoDetach']), 'false');
  assert.equal(runGit(repo.dir, ['config', '--local', '--get', 'gc.auto']), '0');
});
