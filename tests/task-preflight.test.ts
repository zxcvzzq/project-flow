import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  canonicalAuthoringTaskBookDigest,
  canonicalPlanningPackageDigest,
} from '../src/core/authoring-source-evidence.ts';
import { validateTaskFile } from '../src/commands/task.ts';
import {
  TASK_PREFLIGHT_USAGE,
  preflightTaskPackage,
  runTaskPreflight,
} from '../src/commands/task-preflight.ts';

type JsonRecord = Record<string, any>;

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const COMMAND_PATH = join(ROOT, 'src/commands/task-preflight.ts');
const CORE_PATH = join(ROOT, 'src/core/task-preflight.ts');
const REAL_TASK_RAW = readFileSync(join(ROOT, 'docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json'), 'utf8');
const ZERO = '0'.repeat(64);

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best-effort temp cleanup */ }
  }
});

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

const RUNNER_DIR = makeTempDir('pf-task-preflight-runner-');
const RUNNER_PATH = join(RUNNER_DIR, 'runner.mjs');
writeFileSync(
  RUNNER_PATH,
  [`import { runTaskPreflight } from ${JSON.stringify(pathToFileURL(COMMAND_PATH).href)};`, 'process.exit(runTaskPreflight(process.argv.slice(2)));', ''].join('\n'),
);

interface CliResult { status: number; stdout: string; stderr: string; json: JsonRecord | null }

function runCli(args: string[], options: { cwd?: string } = {}): CliResult {
  const result = spawnSync(process.execPath, [RUNNER_PATH, ...args], {
    cwd: options.cwd ?? ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  let json: JsonRecord | null = null;
  try {
    const parsed: unknown = JSON.parse(result.stdout);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) json = parsed as JsonRecord;
  } catch { json = null; }
  return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr, json };
}

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function findingsOf(json: JsonRecord | null): JsonRecord[] {
  return Array.isArray(json?.findings) ? json.findings as JsonRecord[] : [];
}

function codesOf(json: JsonRecord | null): string[] {
  return findingsOf(json).map((finding) => String(finding.code));
}

function runGit(dir: string, args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function makeRepo(): { dir: string; head: string; tree: string } {
  const dir = makeTempDir('pf-task-preflight-repo-');
  runGit(dir, ['init', '-q', '-b', 'main']);
  runGit(dir, ['config', 'user.name', 'PF Task Preflight Test']);
  runGit(dir, ['config', 'user.email', 'pf-task-preflight-test@example.invalid']);
  runGit(dir, ['config', 'commit.gpgsign', 'false']);
  runGit(dir, ['config', 'maintenance.auto', 'false']);
  runGit(dir, ['config', 'maintenance.autoDetach', 'false']);
  runGit(dir, ['config', 'gc.auto', '0']);
  writeFileSync(join(dir, 'seed.txt'), 'seed\n');
  runGit(dir, ['add', 'seed.txt']);
  runGit(dir, ['-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0', 'commit', '-q', '-m', 'seed']);
  return { dir, head: runGit(dir, ['rev-parse', 'HEAD']), tree: runGit(dir, ['rev-parse', 'HEAD^{tree}']) };
}

interface Fixture {
  id: string;
  dir: string;
  head: string;
  task: JsonRecord;
  taskRaw: string;
  bookRaw: string;
  digest: string;
  taskPath: string;
  bookPath: string;
}

interface FixtureOptions {
  id?: string;
  patchTask?: (task: JsonRecord) => void;
  patchBook?: (book: string) => string;
  noAuthoring?: boolean;
  writeBook?: boolean;
}

function buildBook(task: JsonRecord, legacy: boolean): string {
  const lines = ['---', `title: ${JSON.stringify(task.title)}`, 'doc_type: task', 'status: READY'];
  if (!legacy) {
    lines.push(`plan_version: ${String(task.plan_version)}`);
    lines.push('authoring:');
    lines.push(`  seat: ${String(task.authoring.seat)}`);
    lines.push(`  output_ref: ${String(task.authoring.output_ref)}`);
    lines.push(`  content_sha256: ${ZERO}`);
  }
  lines.push('---');
  lines.push('');
  lines.push(`# Task book · ${task.id} ${task.title}`);
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  lines.push('正文说明：回执中写「待填」只是讨论文字，不是未替换的占位。');
  lines.push(`All evidence belongs under docs/engineering/evidence/${task.id}/.`);
  lines.push('');
  return lines.join('\n');
}

function signPair(
  task: JsonRecord,
  book: string,
): { task: JsonRecord; taskRaw: string; bookRaw: string; digest: string } {
  const draft = JSON.parse(JSON.stringify(task)) as JsonRecord;
  draft.authoring.content_sha256 = ZERO;
  const taskZeroRaw = JSON.stringify(draft, null, 2);
  if (!/^  content_sha256: [0-9a-f]{64}$/mu.test(book)) throw new Error('fixture book has no content_sha256 line');
  const zeroBook = book.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu, `$1${ZERO}`);
  const digest = canonicalAuthoringTaskBookDigest(taskZeroRaw, zeroBook);
  const signedTaskRaw = taskZeroRaw.replace(`"content_sha256": "${ZERO}"`, `"content_sha256": "${digest}"`);
  if (!signedTaskRaw.includes(digest)) throw new Error('could not inject digest into task JSON');
  const signedBook = book.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu, `$1${digest}`);
  return { task: JSON.parse(signedTaskRaw) as JsonRecord, taskRaw: signedTaskRaw, bookRaw: signedBook, digest };
}

function createFixture(options: FixtureOptions = {}): Fixture {
  const id = options.id ?? 'PF-TP-FIX-01';
  const repo = makeRepo();
  const task = JSON.parse(REAL_TASK_RAW) as JsonRecord;
  task.id = id;
  task.title = `Fixture task ${id}`;
  task.plan_version = 1;
  task.role = 'builder';
  task.read_only = false;
  task.repo = { ...task.repo, path: repo.dir, branch: 'main', head: repo.head, tree: repo.tree };
  task.allowed_paths = [
    'src/fixture-tool.ts',
    'tests/fixture-tool.test.ts',
    `docs/engineering/evidence/${id}/**`,
    `docs/engineering/tasks/交付-${id}.md`,
  ];
  task.forbidden_paths = ['.git/**', 'src/cli.ts'];
  task.required_reading = [
    { path: 'AGENTS.md', section: 'all' },
    { path: 'docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json', section: 'historical reference' },
  ];
  task.dependencies = ['Read-only historical context: PF-CLI-AUTO-DELIVERY-01.'];
  task.criteria = (task.criteria as JsonRecord[]).map((criterion, index) => ({
    ...criterion,
    evidence: `docs/engineering/evidence/${id}/C${index + 1}.md`,
  }));
  task.output_schema = { ...task.output_schema, receipt: `docs/engineering/tasks/交付-${id}.md` };
  task.authoring = {
    seat: 'builder-fixture-seat',
    output_ref: `builder-fixture-seat/${id}/v1`,
    content_sha256: ZERO,
    waiver: {
      approval_ref: 'fixture-approval',
      reason: 'fixture seat is covered by a recorded waiver',
      substitute: 'builder-fixture-seat',
    },
  };
  if (options.noAuthoring === true) delete task.authoring;
  if (options.patchTask !== undefined) options.patchTask(task);
  let book = buildBook(task, options.noAuthoring === true);
  if (options.patchBook !== undefined) book = options.patchBook(book);
  const signed = options.noAuthoring === true
    ? { task, taskRaw: JSON.stringify(task, null, 2), bookRaw: book, digest: '' }
    : signPair(task, book);
  const taskPath = join(repo.dir, 'task.json');
  const bookPath = join(repo.dir, `任务书-${id}.md`);
  writeFileSync(taskPath, signed.taskRaw);
  if (options.writeBook !== false) writeFileSync(bookPath, signed.bookRaw);
  return { id, dir: repo.dir, head: repo.head, task: signed.task, taskRaw: signed.taskRaw, bookRaw: signed.bookRaw, digest: signed.digest, taskPath, bookPath };
}

function rewriteTaskAndResign(fix: Fixture, mutate: (task: JsonRecord) => void): void {
  const task = JSON.parse(fix.taskRaw) as JsonRecord;
  mutate(task);
  const signed = signPair(task, fix.bookRaw);
  writeFileSync(fix.taskPath, signed.taskRaw);
  writeFileSync(fix.bookPath, signed.bookRaw);
  fix.task = signed.task;
  fix.taskRaw = signed.taskRaw;
  fix.bookRaw = signed.bookRaw;
  fix.digest = signed.digest;
}

function preflightCli(fix: Fixture, extra: string[] = []): CliResult {
  return runCli(['--task=' + fix.taskPath, '--dir=' + fix.dir, ...extra, '--json'], { cwd: fix.dir });
}

function assertInputError(result: CliResult, code?: string): void {
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.trim().split('\n').length, 1);
  assert.notEqual(result.json, null);
  assert.equal(result.json?.schemaVersion, 1);
  assert.equal(result.json?.ok, false);
  assert.equal(result.json?.command, 'task-preflight');
  assert.equal(typeof result.json?.error?.message, 'string');
  if (code !== undefined) assert.equal(result.json?.error?.code, code);
  assert.equal(/\bat .*:\d+:\d+/.test(result.stdout), false);
}

function snapshotDir(dir: string): string[] {
  const out: string[] = [];
  const walk = (relative: string): void => {
    const abs = relative === '' ? dir : join(dir, relative);
    const entries = readdirSync(abs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const childRelative = relative === '' ? entry.name : `${relative}/${entry.name}`;
      const childAbs = join(dir, childRelative);
      const stats = lstatSync(childAbs);
      if (stats.isSymbolicLink()) {
        out.push(`L ${childRelative}`);
      } else if (stats.isDirectory()) {
        out.push(`D ${childRelative}`);
        walk(childRelative);
      } else {
        out.push(`F ${childRelative} ${stats.size} ${sha256(readFileSync(childAbs))} ${stats.mtimeMs}`);
      }
    }
  };
  walk('');
  return out;
}

// ---------------------------------------------------------------------------
// C1: frozen export contract, help, argument and input error envelopes.
// ---------------------------------------------------------------------------

test('C1: exports, USAGE boundary and --help/-h/help exit 0', () => {
  assert.equal(typeof TASK_PREFLIGHT_USAGE, 'string');
  assert.match(TASK_PREFLIGHT_USAGE, /boundary: "author-preflight-only"/u);
  assert.match(TASK_PREFLIGHT_USAGE, /flow task preflight --task=<task\.json>/u);
  assert.ok(TASK_PREFLIGHT_USAGE.includes('runtime.json'));
  assert.equal(typeof runTaskPreflight, 'function');
  assert.equal(typeof preflightTaskPackage, 'function');
  const commandText = readFileSync(COMMAND_PATH, 'utf8');
  assert.match(commandText, /export const TASK_PREFLIGHT_USAGE: string/u);
  assert.match(commandText, /export function runTaskPreflight\(argv: string\[\]\): number/u);
  for (const args of [['--help'], ['-h'], ['help']]) {
    const result = runCli(args);
    assert.equal(result.status, 0, args.join(' '));
    assert.ok(result.stdout.includes('author-preflight-only'));
    assert.equal(result.stderr, '');
  }
});

test('C1: missing --task, unknown flag, duplicate flag, empty value and positionals exit 2', () => {
  assertInputError(runCli(['--json']), 'INVALID_ARGUMENTS');
  assertInputError(runCli(['--json', '--bogus=1']), 'INVALID_ARGUMENTS');
  assertInputError(runCli(['--json', '--task=a', '--task=b']), 'INVALID_ARGUMENTS');
  assertInputError(runCli(['--json', '--task=']), 'INVALID_ARGUMENTS');
  assertInputError(runCli(['--json', '--task', 'task.json', 'extra']), 'INVALID_ARGUMENTS');
  const human = runCli(['--bogus']);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /task preflight:/u);
  assert.equal(/\n\s+at /.test(human.stderr), false);
});

test('C1: missing, unreadable, non-UTF-8 and invalid-JSON task files exit 2 without stack', () => {
  const fix = createFixture();
  assertInputError(runCli(['--task=' + join(fix.dir, 'missing.json'), '--json']), 'TASK_NOT_FOUND');
  const badUtf8 = join(fix.dir, 'bad-utf8.json');
  writeFileSync(badUtf8, Buffer.from([0xff, 0xfe, 0xfd, 0x80]));
  assertInputError(runCli(['--task=' + badUtf8, '--json']), 'TASK_ENCODING_INVALID');
  const badJson = join(fix.dir, 'bad.json');
  writeFileSync(badJson, '{ not-valid-json');
  assertInputError(runCli(['--task=' + badJson, '--json']), 'TASK_JSON_INVALID');
  const dirAsTask = join(fix.dir, 'a-directory');
  mkdirSync(dirAsTask, { recursive: true });
  assertInputError(runCli(['--task=' + dirAsTask, '--json']), 'TASK_UNREADABLE');
  const human = runCli(['--task=' + join(fix.dir, 'missing.json')]);
  assert.equal(human.status, 2);
  assert.equal(/\n\s+at /.test(human.stderr), false);
});

test('C1: invalid --role and nonexistent --dir exit 2', () => {
  const fix = createFixture();
  assertInputError(runCli(['--task=' + fix.taskPath, '--role=wizard', '--json']), 'INVALID_ROLE');
  assertInputError(runCli(['--task=' + fix.taskPath, '--dir=' + join(fix.dir, 'no-such-dir'), '--json']), 'DIR_NOT_FOUND');
  const roleMismatch = runCli(['--task=' + fix.taskPath, '--dir=' + fix.dir, '--role=auditor', '--json']);
  assert.equal(roleMismatch.status, 1);
  assert.ok(codesOf(roleMismatch.json).includes('ROLE_MISMATCH'));
  const roleMatch = runCli(['--task=' + fix.taskPath, '--dir=' + fix.dir, '--role=builder', '--json']);
  assert.equal(roleMatch.status, 0, roleMatch.stdout);
});

test('C1: malformed --frozen-inputs files exit 2', () => {
  const fix = createFixture();
  assertInputError(runCli(['--task=' + fix.taskPath, '--frozen-inputs=' + join(fix.dir, 'missing.json'), '--json']), 'FROZEN_INPUTS_NOT_FOUND');
  const write = (name: string, value: string): string => {
    const path = join(fix.dir, name);
    writeFileSync(path, value);
    return path;
  };
  assertInputError(runCli(['--task=' + fix.taskPath, '--frozen-inputs=' + write('f1.json', '{bad'), '--json']), 'FROZEN_INPUTS_JSON_INVALID');
  assertInputError(runCli(['--task=' + fix.taskPath, '--frozen-inputs=' + write('f2.json', '[]'), '--json']), 'FROZEN_INPUTS_SCHEMA_INVALID');
  assertInputError(runCli(['--task=' + fix.taskPath, '--frozen-inputs=' + write('f3.json', '{"schemaVersion":2,"inputs":[]}'), '--json']), 'FROZEN_INPUTS_SCHEMA_INVALID');
  assertInputError(runCli(['--task=' + fix.taskPath, '--frozen-inputs=' + write('f4.json', '{"schemaVersion":1,"inputs":[{"path":"x"}]}'), '--json']), 'FROZEN_INPUTS_SCHEMA_INVALID');
  assertInputError(runCli(['--task=' + fix.taskPath, '--frozen-inputs=' + write('f5.json', '{"schemaVersion":1,"inputs":"x"}'), '--json']), 'FROZEN_INPUTS_SCHEMA_INVALID');
});

test('C1: core stays pure and no runtime.json or budget file is needed', () => {
  const coreText = readFileSync(CORE_PATH, 'utf8');
  assert.equal(/from\s+['"]node:/u.test(coreText), false);
  assert.equal(coreText.includes('process.env'), false);
  assert.equal(/\bDate\.now\b|new Date\(|Math\.random/u.test(coreText), false);
  const commandText = readFileSync(COMMAND_PATH, 'utf8');
  const specifiers = [...commandText.matchAll(/from\s+['"]([^'"]+)['"]/gu)].map((match) => match[1] ?? '');
  assert.ok(specifiers.length > 0);
  for (const specifier of specifiers) {
    assert.ok(specifier.startsWith('node:') || specifier.startsWith('./') || specifier.startsWith('../'), specifier);
  }
  const fix = createFixture();
  assert.equal(existsSync(join(fix.dir, 'runtime.json')), false);
  assert.equal(existsSync(join(fix.dir, 'quota.jsonl')), false);
  const result = preflightCli(fix);
  assert.equal(result.status, 0, result.stdout);
});

// ---------------------------------------------------------------------------
// C2: validate, placeholders, authoring digest, identity and stale ids.
// ---------------------------------------------------------------------------

test('C2: valid authoring+waiver package and paired book pass with the frozen report fields', () => {
  const fix = createFixture();
  const result = preflightCli(fix);
  assert.equal(result.status, 0, result.stdout);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.trim().split('\n').length, 1);
  const report = result.json as JsonRecord;
  assert.deepEqual(Object.keys(report), [
    'schemaVersion', 'ok', 'command', 'boundary', 'taskPath', 'bookPath', 'taskId', 'role',
    'planVersion', 'authoring', 'frozenInputs', 'findings', 'warnings',
  ]);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.ok, true);
  assert.equal(report.command, 'task-preflight');
  assert.equal(report.boundary, 'author-preflight-only');
  assert.equal(report.taskId, fix.id);
  assert.equal(report.role, 'builder');
  assert.equal(report.planVersion, 1);
  assert.equal(report.taskPath, fix.taskPath);
  assert.equal(report.bookPath, fix.bookPath);
  assert.equal(report.authoring.status, 'passed');
  assert.equal(report.authoring.waiver, true);
  assert.equal(report.authoring.declaredContentSha256, fix.digest);
  assert.equal(report.authoring.bookContentSha256, fix.digest);
  assert.equal(report.authoring.recomputedContentSha256, fix.digest);
  assert.deepEqual(report.frozenInputs, { status: 'skipped', reason: 'not_declared', checked: 0, items: [] });
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.warnings, []);
});

test('C2: a missing task book is an error finding (BOOK_MISSING) and fails authoring', () => {
  const fix = createFixture();
  rmSync(fix.bookPath);
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  assert.ok(codesOf(result.json).includes('BOOK_MISSING'));
  assert.equal(result.json?.authoring?.status, 'failed');
  const explicit = preflightCli(fix, ['--book=' + join(fix.dir, 'nowhere.md')]);
  assert.equal(explicit.status, 1);
  assert.ok(codesOf(explicit.json).includes('BOOK_MISSING'));
});

test('C2: CRLF and invalid UTF-8 task books are rejected with BOOK_ENCODING_INVALID', () => {
  const crlf = createFixture();
  writeFileSync(crlf.bookPath, crlf.bookRaw.replace(/\n/gu, '\r\n'));
  const crlfResult = preflightCli(crlf);
  assert.equal(crlfResult.status, 1);
  assert.ok(codesOf(crlfResult.json).includes('BOOK_ENCODING_INVALID'));
  const badUtf8 = createFixture();
  writeFileSync(badUtf8.bookPath, Buffer.from([0xff, 0xfe, 0x00]));
  const badResult = preflightCli(badUtf8);
  assert.equal(badResult.status, 1);
  assert.ok(codesOf(badResult.json).includes('BOOK_ENCODING_INVALID'));
});

test('C2: duplicate content_sha256 lines are rejected', () => {
  const fix = createFixture();
  const line = `  content_sha256: ${fix.digest}`;
  writeFileSync(fix.bookPath, fix.bookRaw.replace(line, `${line}\n${line}`));
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  assert.ok(codesOf(result.json).includes('BOOK_CONTENT_SHA256_DUPLICATE'));
});

test('C2: single-byte task book tampering breaks the canonical joint digest', () => {
  const fix = createFixture();
  const tampered = fix.bookRaw.replace('## Notes', '## Notez');
  assert.notEqual(tampered, fix.bookRaw);
  writeFileSync(fix.bookPath, tampered);
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  const mismatches = findingsOf(result.json).filter((finding) => finding.code === 'AUTHORING_DIGEST_MISMATCH');
  assert.ok(mismatches.some((finding) => finding.field === 'book.content_sha256'));
  assert.equal(result.json?.authoring?.status, 'failed');
});

test('C2: planning-only digest impersonation is rejected with LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE', () => {
  const fix = createFixture();
  const planning = canonicalPlanningPackageDigest(fix.taskRaw);
  assert.notEqual(planning, fix.digest);
  const task = JSON.parse(fix.taskRaw) as JsonRecord;
  task.authoring.content_sha256 = planning;
  writeFileSync(fix.taskPath, JSON.stringify(task, null, 2));
  writeFileSync(fix.bookPath, fix.bookRaw.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu, `$1${planning}`));
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  assert.ok(codesOf(result.json).includes('LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE'));
  assert.equal(result.json?.ok, false);
});

test('C2: authoring.output_ref version mismatch (v1 against plan_version 3) is a finding', () => {
  const fix = createFixture({ patchTask: (task) => { task.plan_version = 3; } });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  const authoringFinding = findingsOf(result.json).find((finding) => finding.code === 'AUTHORING_INVALID');
  assert.ok(authoringFinding !== undefined);
  assert.equal(authoringFinding?.field, 'authoring.output_ref');
  const validation = validateTaskFile({ taskPath: fix.taskPath, dir: fix.dir, cwd: process.cwd() });
  assert.equal(validation.ok, false);
});

test('C2: a read-only role with a source write path is rejected through task validate', () => {
  const fix = createFixture({ patchTask: (task) => { task.role = 'auditor'; task.read_only = true; } });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  assert.ok(codesOf(result.json).includes('ROLE_READ_ONLY_PATH'));
  const validation = validateTaskFile({ taskPath: fix.taskPath, dir: fix.dir, cwd: process.cwd() });
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((issue) => issue.code === 'ROLE_READ_ONLY_PATH' && issue.field === 'allowed_paths[0]'));
});

test('C2: double-brace placeholders in task JSON and raw task book text are rejected', () => {
  const fix = createFixture({
    patchTask: (task) => { task.objective = 'Objective placed in {{MODEL_SLOT}} before dispatch'; },
    patchBook: (book) => `${book}\nRun the {{BOOK_COMMAND}} exactly.\n`,
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  const placeholders = findingsOf(result.json).filter((finding) => finding.code === 'UNRESOLVED_PLACEHOLDER');
  assert.ok(placeholders.some((finding) => finding.field === 'task' && String(finding.message).includes('{{MODEL_SLOT}}')));
  assert.ok(placeholders.some((finding) => finding.field === 'book' && String(finding.message).includes('{{BOOK_COMMAND}}')));
});

test('C2: 待填 leaf and frontmatter values are rejected while prose mentions still pass', () => {
  const fix = createFixture({
    patchTask: (task) => { task.self_check = ['待填']; },
    patchBook: (book) => book.replace('status: READY', 'status: READY\nowner: 待填'),
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  const placeholders = findingsOf(result.json).filter((finding) => finding.code === 'UNRESOLVED_PLACEHOLDER');
  assert.ok(placeholders.some((finding) => finding.field === 'self_check[0]'));
  assert.ok(placeholders.some((finding) => finding.field === 'book.frontmatter.owner'));
  const clean = createFixture();
  assert.equal(clean.bookRaw.includes('待填'), true);
  assert.equal(preflightCli(clean).status, 0);
});

test('C2: stale other-task ids in criteria evidence and output_schema.receipt raise STALE_TASK_ID', () => {
  const fix = createFixture({
    patchTask: (task) => {
      task.criteria[0].evidence = 'docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C1.md';
      task.output_schema.receipt = 'docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md';
    },
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 1, result.stdout);
  const stale = findingsOf(result.json).filter((finding) => finding.code === 'STALE_TASK_ID');
  assert.ok(stale.some((finding) => finding.field === 'criteria[0].evidence'));
  assert.ok(stale.some((finding) => finding.field === 'output_schema.receipt'));
});

test('C2: a stale other-task id in allowed_paths is reported as STALE_TASK_ID', () => {
  const fix = createFixture({
    patchTask: (task) => { task.allowed_paths.push('docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/**'); },
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  assert.ok(findingsOf(result.json).some((finding) => finding.code === 'STALE_TASK_ID' && finding.field === 'allowed_paths[4]'));
});

test('C2: legal historical references in required_reading, forbidden_paths and dependencies are not flagged', () => {
  const fix = createFixture({
    patchTask: (task) => {
      task.forbidden_paths = ['.git/**', 'src/cli.ts', 'docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/**'];
      task.required_reading.push({ path: 'docs/engineering/tasks/任务书-PF-CLI-AUTO-DELIVERY-01.md', section: 'history' });
      task.dependencies.push('Read-only reference to PF-CLI-AUTO-MANIFEST-01 and PF-CLI-AUTO-ADAPTERS-01.');
    },
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 0, result.stdout);
  assert.equal(codesOf(result.json).includes('STALE_TASK_ID'), false);
});

test('C2: a legacy package without authoring is skipped (never passed) and needs no book', () => {
  const fix = createFixture({ noAuthoring: true });
  const result = preflightCli(fix);
  assert.equal(result.status, 0, result.stdout);
  assert.deepEqual(result.json?.authoring, { status: 'skipped', reason: 'authoring_not_declared' });
  rmSync(fix.bookPath);
  const noBook = preflightCli(fix);
  assert.equal(noBook.status, 0, noBook.stdout);
  assert.deepEqual(noBook.json?.authoring, { status: 'skipped', reason: 'authoring_not_declared' });
  assert.ok(Array.isArray(noBook.json?.warnings) && (noBook.json?.warnings as string[]).length >= 1);
});

test('C2: book frontmatter title, plan_version and authoring.output_ref must bind the task package', () => {
  const wrongTitle = createFixture({ patchBook: (book) => book.replace(/^title: .*$/mu, 'title: "Some other title"') });
  const titleResult = preflightCli(wrongTitle);
  assert.equal(titleResult.status, 1);
  assert.ok(findingsOf(titleResult.json).some((finding) => finding.code === 'BOOK_ID_MISMATCH' && finding.field === 'book.title'));
  const wrongPlan = createFixture({ patchBook: (book) => book.replace(/^plan_version: 1$/mu, 'plan_version: 2') });
  const planResult = preflightCli(wrongPlan);
  assert.equal(planResult.status, 1);
  assert.ok(findingsOf(planResult.json).some((finding) => finding.code === 'BOOK_ID_MISMATCH' && finding.field === 'book.plan_version'));
  const wrongRef = createFixture({ patchBook: (book) => book.replace(/^(  output_ref: ).*$/mu, `$1builder-fixture-seat/${'PF-TP-FIX-01'}/v9`) });
  const refResult = preflightCli(wrongRef);
  assert.equal(refResult.status, 1);
  assert.ok(findingsOf(refResult.json).some((finding) => finding.code === 'BOOK_ID_MISMATCH' && finding.field === 'book.authoring.output_ref'));
  const briefStyle = createFixture({ patchBook: (book) => book.replace(/^title: .*$/mu, `title: ${JSON.stringify('Task book · PF-TP-FIX-01')}`) });
  const briefResult = preflightCli(briefStyle);
  assert.equal(briefResult.status, 0, briefResult.stdout);
});

test('C2: H1 without the current task id and stale ids in book title/output_ref are rejected', () => {
  const badH1 = createFixture({ patchBook: (book) => book.replace(/^# Task book · .*$/mu, '# Task book · PF-CLI-AUTO-DELIVERY-01 Borrowed heading') });
  const h1Result = preflightCli(badH1);
  assert.equal(h1Result.status, 1);
  assert.ok(findingsOf(h1Result.json).some((finding) => finding.code === 'BOOK_ID_MISMATCH' && finding.field === 'book.h1'));
  const staleBook = createFixture({
    patchBook: (book) => book
      .replace(/^title: .*$/mu, 'title: "PF-CLI-AUTO-DELIVERY-01 borrowed title"')
      .replace(/^(  output_ref: ).*$/mu, '$1builder-fixture-seat/PF-CLI-AUTO-DELIVERY-01/v1'),
  });
  const staleResult = preflightCli(staleBook);
  assert.equal(staleResult.status, 1);
  const stale = findingsOf(staleResult.json).filter((finding) => finding.code === 'STALE_TASK_ID');
  assert.ok(stale.some((finding) => finding.field === 'book.title'));
  assert.ok(stale.some((finding) => finding.field === 'book.authoring.output_ref'));
});

// ---------------------------------------------------------------------------
// C3: optional frozen read-only inputs, merge/conflict and read-only behavior.
// ---------------------------------------------------------------------------

test('C3: task-declared frozen input with a matching sha256 passes and is never executed', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'fixtures'), { recursive: true });
  const script = '#!/bin/sh\ntouch FROZEN_EXECUTED_MARKER\n';
  writeFileSync(join(fix.dir, 'fixtures/frozen.sh'), script);
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/frozen.sh', sha256: sha256(script), note: 'frozen script' }];
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 0, result.stdout);
  const frozen = result.json?.frozenInputs as JsonRecord;
  assert.equal(frozen.status, 'passed');
  assert.equal(frozen.checked, 1);
  const items = frozen.items as JsonRecord[];
  assert.equal(items.length, 1);
  assert.equal(items[0].path, 'fixtures/frozen.sh');
  assert.equal(items[0].status, 'passed');
  assert.equal(items[0].actualSha256, sha256(script));
  assert.deepEqual(items[0].sources, ['task']);
  assert.equal(items[0].note, 'frozen script');
  assert.equal(existsSync(join(fix.dir, 'FROZEN_EXECUTED_MARKER')), false);
});

test('C3: --frozen-inputs file declarations pass and are merged/deduped from both sources', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'fixtures'), { recursive: true });
  const a = 'alpha\n';
  const b = 'bravo\n';
  writeFileSync(join(fix.dir, 'fixtures/a.txt'), a);
  writeFileSync(join(fix.dir, 'fixtures/b.txt'), b);
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/a.txt', sha256: sha256(a) }];
  });
  const inputsPath = join(fix.dir, 'frozen-inputs.json');
  writeFileSync(inputsPath, JSON.stringify({
    schemaVersion: 1,
    inputs: [
      { path: 'fixtures/a.txt', sha256: sha256(a) },
      { path: 'fixtures/b.txt', sha256: sha256(b), note: 'via cli' },
    ],
  }));
  const result = preflightCli(fix, ['--frozen-inputs=' + inputsPath]);
  assert.equal(result.status, 0, result.stdout);
  const frozen = result.json?.frozenInputs as JsonRecord;
  assert.equal(frozen.status, 'passed');
  assert.equal(frozen.checked, 2);
  const items = frozen.items as JsonRecord[];
  assert.equal(items.length, 2);
  assert.deepEqual(items[0].sources, ['task', 'cli']);
  assert.deepEqual(items[1].sources, ['cli']);
  assert.equal(items[1].note, 'via cli');
});

test('C3: conflicting sha256 declarations for one frozen path raise FROZEN_INPUT_CONFLICT', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'fixtures'), { recursive: true });
  const content = 'conflict content\n';
  writeFileSync(join(fix.dir, 'fixtures/a.txt'), content);
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/a.txt', sha256: sha256(content) }];
  });
  const inputsPath = join(fix.dir, 'frozen-inputs.json');
  writeFileSync(inputsPath, JSON.stringify({
    schemaVersion: 1,
    inputs: [{ path: 'fixtures/a.txt', sha256: sha256('different bytes\n') }],
  }));
  const result = preflightCli(fix, ['--frozen-inputs=' + inputsPath]);
  assert.equal(result.status, 1);
  assert.ok(codesOf(result.json).includes('FROZEN_INPUT_CONFLICT'));
  assert.equal((result.json?.frozenInputs as JsonRecord).status, 'failed');
});

test('C3: missing frozen inputs and one-byte tampering are rejected', () => {
  const missing = createFixture();
  rewriteTaskAndResign(missing, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/nope.bin', sha256: 'a'.repeat(64) }];
  });
  const missingResult = preflightCli(missing);
  assert.equal(missingResult.status, 1);
  assert.ok(codesOf(missingResult.json).includes('FROZEN_INPUT_MISSING'));
  const tampered = createFixture();
  mkdirSync(join(tampered.dir, 'fixtures'), { recursive: true });
  const original = 'AAAA';
  writeFileSync(join(tampered.dir, 'fixtures/data.bin'), original);
  rewriteTaskAndResign(tampered, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/data.bin', sha256: sha256(original) }];
  });
  writeFileSync(join(tampered.dir, 'fixtures/data.bin'), 'AAAB');
  const tamperedResult = preflightCli(tampered);
  assert.equal(tamperedResult.status, 1);
  assert.ok(codesOf(tamperedResult.json).includes('FROZEN_INPUT_SHA256_MISMATCH'));
});

test('C3: a symlinked frozen input is rejected and never followed', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'fixtures'), { recursive: true });
  const content = 'symlink target bytes\n';
  writeFileSync(join(fix.dir, 'fixtures/target.txt'), content);
  symlinkSync('target.txt', join(fix.dir, 'fixtures/link.txt'));
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/link.txt', sha256: sha256(content) }];
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  assert.ok(codesOf(result.json).includes('FROZEN_INPUT_SYMLINK'));
  assert.equal(codesOf(result.json).includes('FROZEN_INPUT_SHA256_MISMATCH'), false);
});

test('C3: unsafe frozen paths and malformed sha256 values are rejected', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'fixtures'), { recursive: true });
  writeFileSync(join(fix.dir, 'fixtures/ok.txt'), 'ok\n');
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [
      { path: '../escape.txt', sha256: 'a'.repeat(64) },
      { path: '/etc/passwd', sha256: 'a'.repeat(64) },
      { path: 'fixtures/a\u0000b', sha256: 'a'.repeat(64) },
      { path: 'fixtures/ok.txt', sha256: 'NOT-A-SHA256' },
    ];
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  const findings = findingsOf(result.json);
  const invalidPaths = findings.filter((finding) => finding.code === 'FROZEN_INPUT_PATH_INVALID');
  assert.equal(invalidPaths.length, 3);
  assert.deepEqual(invalidPaths.map((finding) => finding.field), [
    'frozen_inputs[0].path', 'frozen_inputs[1].path', 'frozen_inputs[2].path',
  ]);
  assert.ok(findings.some((finding) => finding.code === 'FROZEN_INPUT_SHA256_INVALID' && finding.field === 'frozen_inputs[3].sha256'));
});

test('C3: a frozen input covered by allowed_paths is rejected as FROZEN_INPUT_WRITABLE', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'src'), { recursive: true });
  const content = 'writable fixture bytes\n';
  writeFileSync(join(fix.dir, 'src/fixture-tool.ts'), content);
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'src/fixture-tool.ts', sha256: sha256(content) }];
  });
  const result = preflightCli(fix);
  assert.equal(result.status, 1);
  assert.ok(codesOf(result.json).includes('FROZEN_INPUT_WRITABLE'));
});

test('C3: frozen directories and paths resolving outside --dir via a symlinked parent are rejected', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'fixtures/adir'), { recursive: true });
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/adir', sha256: 'a'.repeat(64) }];
  });
  const dirResult = preflightCli(fix);
  assert.equal(dirResult.status, 1);
  assert.ok(codesOf(dirResult.json).includes('FROZEN_INPUT_NOT_REGULAR_FILE'));
  const outsideDir = makeTempDir('pf-task-preflight-outside-');
  const secret = 'outside bytes\n';
  writeFileSync(join(outsideDir, 'secret.txt'), secret);
  symlinkSync(outsideDir, join(fix.dir, 'linked-outside'));
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'linked-outside/secret.txt', sha256: sha256(secret) }];
  });
  const outsideResult = preflightCli(fix);
  assert.equal(outsideResult.status, 1);
  assert.ok(codesOf(outsideResult.json).includes('FROZEN_INPUT_OUTSIDE_DIR'));
});

test('C3: preflight has zero write side effects and leaves git status untouched', () => {
  const fix = createFixture();
  mkdirSync(join(fix.dir, 'fixtures'), { recursive: true });
  const content = 'readonly bytes\n';
  writeFileSync(join(fix.dir, 'fixtures/frozen.txt'), content);
  rewriteTaskAndResign(fix, (task) => {
    task.frozen_inputs = [{ path: 'fixtures/frozen.txt', sha256: sha256(content) }];
  });
  const beforeStatus = runGit(fix.dir, ['status', '--porcelain']);
  const beforeHead = runGit(fix.dir, ['rev-parse', 'HEAD']);
  const beforeSnapshot = snapshotDir(fix.dir);
  const result = preflightCli(fix);
  assert.equal(result.status, 0, result.stdout);
  assert.deepEqual(snapshotDir(fix.dir), beforeSnapshot);
  assert.equal(runGit(fix.dir, ['status', '--porcelain']), beforeStatus);
  assert.equal(runGit(fix.dir, ['rev-parse', 'HEAD']), beforeHead);
  writeFileSync(join(fix.dir, 'fixtures/frozen.txt'), 'tampered after snapshot\n');
  const failingStatus = runGit(fix.dir, ['status', '--porcelain']);
  const failingSnapshot = snapshotDir(fix.dir);
  const failing = preflightCli(fix);
  assert.equal(failing.status, 1);
  assert.deepEqual(snapshotDir(fix.dir), failingSnapshot);
  assert.equal(runGit(fix.dir, ['status', '--porcelain']), failingStatus);
});

// ---------------------------------------------------------------------------
// C4: cross-entry consistency with validateTaskFile (L-001) and output surface.
// ---------------------------------------------------------------------------

test('C4: preflight repeats validateTaskFile findings for the same package (L-001)', () => {
  const valid = createFixture();
  const validValidation = validateTaskFile({ taskPath: valid.taskPath, dir: valid.dir, cwd: process.cwd() });
  assert.equal(validValidation.ok, true);
  assert.equal(preflightCli(valid).status, 0);
  const broken = createFixture({ patchTask: (task) => { task.role = 'auditor'; task.read_only = true; } });
  const brokenValidation = validateTaskFile({ taskPath: broken.taskPath, dir: broken.dir, cwd: process.cwd() });
  assert.equal(brokenValidation.ok, false);
  const brokenResult = preflightCli(broken);
  assert.equal(brokenResult.status, 1);
  const preflightFindings = findingsOf(brokenResult.json);
  for (const issue of brokenValidation.errors) {
    assert.ok(
      preflightFindings.some((finding) => finding.code === issue.code && finding.field === issue.field && finding.message === issue.message),
      `missing validateTaskFile issue ${issue.code} at ${issue.field}`,
    );
  }
  const brokenCommit = createFixture({ patchTask: (task) => { task.repo.head = 'f'.repeat(40); } });
  const commitValidation = validateTaskFile({ taskPath: brokenCommit.taskPath, dir: brokenCommit.dir, cwd: process.cwd() });
  assert.equal(commitValidation.ok, false);
  const commitResult = preflightCli(brokenCommit);
  assert.equal(commitResult.status, 1);
  assert.ok(findingsOf(commitResult.json).some((finding) => finding.code === 'INVALID_COMMIT' && finding.field === 'repo.head'));
});

test('C4: human output names the boundary, JSON is a single deterministic line and stderr stays empty', () => {
  const fix = createFixture();
  const human = runCli(['--task=' + fix.taskPath, '--dir=' + fix.dir], { cwd: fix.dir });
  assert.equal(human.status, 0, human.stderr);
  assert.equal(human.stderr, '');
  assert.ok(human.stdout.includes('boundary: "author-preflight-only"'));
  assert.ok(human.stdout.includes('authoring: passed'));
  assert.ok(human.stdout.includes('frozenInputs: skipped (not_declared) checked=0'));
  const first = preflightCli(fix);
  const second = preflightCli(fix);
  assert.equal(first.status, 0);
  assert.equal(first.stdout, second.stdout);
  assert.equal(first.stdout.trim().split('\n').length, 1);
  assert.equal(first.stderr, '');
});

test('C4: human-mode input errors carry no stack trace and never leak to stdout', () => {
  const missing = runCli(['--task=' + join(ROOT, 'definitely-not-a-task.json')]);
  assert.equal(missing.status, 2);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /task preflight:/u);
  assert.equal(/\n\s+at /.test(missing.stderr), false);
  const badRole = runCli(['--task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json', '--role=nope']);
  assert.equal(badRole.status, 2);
  assert.equal(/\n\s+at /.test(badRole.stderr), false);
});

test('C4: the real batch task package passes preflight cleanly', () => {
  const result = runCli([
    '--task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json',
    '--json',
  ]);
  assert.equal(result.status, 0, result.stdout);
  assert.equal(result.json?.ok, true);
  assert.equal(result.json?.authoring?.status, 'passed');
  assert.equal(result.json?.taskId, 'PF-CLI-AUTO-PREFLIGHT-01');
});

test('PF-CI-REPAIR-04 C2: makeRepo disables local git auto maintenance', () => {
  const repo = makeRepo();
  assert.equal(runGit(repo.dir, ['config', '--local', '--get', 'maintenance.auto']), 'false');
  assert.equal(runGit(repo.dir, ['config', '--local', '--get', 'maintenance.autoDetach']), 'false');
  assert.equal(runGit(repo.dir, ['config', '--local', '--get', 'gc.auto']), '0');
});
