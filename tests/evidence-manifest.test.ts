/**
 * Offline tests for the generic evidence-directory manifest (create / verify).
 * Only Node built-ins and fresh temporary directories: no network, no models,
 * no new dependencies. The CLI is exercised as a real child process via a tiny
 * runner module so exit codes and the stderr channel are observed for real.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const COMMAND_MODULE = join(ROOT, 'src', 'commands', 'evidence-manifest.ts');

interface TestContext {
  after(fn: () => void): void;
  skip(message?: string): void;
}

interface RunnerResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface Finding {
  code: string;
  path: string | null;
  message: string;
  expected?: string | number;
  actual?: string | number;
}

interface ManifestEntry {
  path: string;
  bytes: number;
  sha256: string;
}

interface ManifestFile {
  schemaVersion: number;
  kind: string;
  excludes: string[];
  selfExcluded: string | null;
  fileCount: number;
  totalBytes: number;
  entries: ManifestEntry[];
  entriesSha256: string;
}

const runnerDir = mkdtempSync(join(tmpdir(), 'flow-evidence-manifest-runner-'));
const runnerPath = join(runnerDir, 'runner.mjs');
writeFileSync(
  runnerPath,
  [
    'const { runEvidenceManifest } = await import(' + JSON.stringify(pathToFileURL(COMMAND_MODULE).href) + ');',
    'process.exitCode = runEvidenceManifest(process.argv.slice(2));',
    '',
  ].join('\n'),
);
process.on('exit', () => {
  try {
    rmSync(runnerDir, { recursive: true, force: true });
  } catch {
    // best effort cleanup of the temporary runner directory
  }
});

function runCli(args: string[], options: { cwd?: string } = {}): RunnerResult {
  const result = spawnSync(process.execPath, [runnerPath, ...args], {
    encoding: 'utf8',
    cwd: options.cwd ?? ROOT,
  });
  if (result.error !== undefined) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tmpDir(t: TestContext, prefix = 'flow-evidence-manifest-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function sha256(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

function writeTree(root: string, rel: string, content: string | Uint8Array): string {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  return path;
}

function readManifest(path: string): ManifestFile {
  return JSON.parse(readFileSync(path, 'utf8')) as ManifestFile;
}

function createArgs(root: string, out: string, extra: string[] = []): string[] {
  return ['create', '--root=' + root, '--out=' + out, ...extra];
}

function verifyArgs(root: string, manifest: string, extra: string[] = []): string[] {
  return ['verify', '--root=' + root, '--manifest=' + manifest, ...extra];
}

function assertNoStack(text: string): void {
  assert.doesNotMatch(text, /\n\s+at\s+\S+\s+\(/u, text);
  assert.doesNotMatch(text, /\b(TypeError|ReferenceError|SyntaxError|RangeError):/u, text);
}

function parseJsonLine(stdout: string): Record<string, any> {
  const lines = stdout.split('\n');
  assert.equal(lines[lines.length - 1], '', 'stdout must end with exactly one newline');
  const content = lines.slice(0, -1);
  assert.equal(content.length, 1, 'stdout must be exactly one JSON line: ' + JSON.stringify(stdout));
  return JSON.parse(content[0]) as Record<string, any>;
}

function parseErrorJson(result: RunnerResult): Record<string, any> {
  assert.equal(result.stderr, '', '--json failures must keep stderr empty');
  const envelope = parseJsonLine(result.stdout);
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.command, 'evidence-manifest');
  assert.equal(typeof envelope.error.code, 'string');
  assert.equal(typeof envelope.error.message, 'string');
  return envelope;
}

function parseVerifyJson(result: RunnerResult): Record<string, any> {
  assert.equal(result.stderr, '', '--json verify must keep stderr empty');
  const report = parseJsonLine(result.stdout);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.command, 'evidence-manifest');
  assert.equal(report.action, 'verify');
  assert.ok(Array.isArray(report.findings));
  return report;
}

function findingCodesFor(report: Record<string, any>, path: string): string[] {
  return (report.findings as Finding[])
    .filter((finding) => finding.path === path)
    .map((finding) => finding.code);
}

function snapshotTree(root: string): string {
  const rows: string[] = [];
  const walk = (relDir: string): void => {
    const absDir = relDir === '' ? root : join(root, relDir);
    for (const name of readdirSync(absDir).sort()) {
      const rel = relDir === '' ? name : relDir + '/' + name;
      const abs = join(root, rel);
      const stat = lstatSync(abs);
      if (stat.isSymbolicLink()) {
        rows.push('L ' + rel + ' -> ' + readlinkSync(abs));
      } else if (stat.isDirectory()) {
        rows.push('D ' + rel + ' ' + String(stat.mode));
        walk(rel);
      } else {
        rows.push(
          'F ' + rel + ' ' + String(stat.size) + ' ' + String(stat.mtimeMs) + ' ' +
            sha256(readFileSync(abs)),
        );
      }
    }
  };
  walk('');
  return rows.join('\n');
}

function makeFifo(t: TestContext, path: string): boolean {
  const result = spawnSync('mkfifo', [path], { encoding: 'utf8' });
  if (result.status !== 0) {
    t.skip('mkfifo is not available on this host');
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// C1: help and argument contract
// ---------------------------------------------------------------------------

test('help variants print usage with exit 0 and write nothing', (t) => {
  const cwd = tmpDir(t);
  const variants = [
    ['--help'],
    ['-h'],
    ['help'],
    ['create', '--help'],
    ['verify', '-h'],
    ['create', 'help'],
    ['verify', 'help'],
  ];
  for (const args of variants) {
    const result = runCli(args, { cwd });
    assert.equal(result.status, 0, JSON.stringify(args) + ': ' + result.stderr);
    assert.match(result.stdout, /Usage: flow evidence manifest create/);
    assert.match(result.stdout, /flow evidence manifest verify --root=<dir>/);
    assert.equal(result.stderr, '');
  }
  assert.deepEqual(readdirSync(cwd), []);
});

test('argument errors exit 2 without a stack trace', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  mkdirSync(root);
  const out = join(dir, 'm.json');
  const cases: string[][] = [
    [],
    ['wat'],
    ['create'],
    ['create', '--root=' + root],
    ['create', '--out=' + out],
    ['create', '--root=' + root, '--out=' + out, '--bogus'],
    ['create', '--root=' + root, '--root=' + root, '--out=' + out],
    ['create', '--root=' + root, '--out=' + out, '--out=' + out],
    ['create', '--root=', '--out=' + out],
    ['create', '--root=' + root, '--out='],
    ['create', '--root=' + root, '--out=' + out, 'extra'],
    ['create', '--root=' + root, '--out=' + out, '--exclude='],
    ['create', '--root=' + root, '--out=' + out, '--json=true'],
    ['verify', '--root=' + root],
    ['verify', '--manifest=' + out],
    ['verify', '--root=' + root, '--manifest=' + out, '--force'],
    ['verify', '--root=' + root, '--manifest=' + out, '--out=' + out],
    ['verify', '--root=' + root, '--root=' + root, '--manifest=' + out],
  ];
  for (const args of cases) {
    const result = runCli(args);
    assert.equal(result.status, 2, JSON.stringify(args) + ' -> ' + result.stderr);
    assert.equal(result.stdout, '', JSON.stringify(args));
    assert.match(result.stderr, /^evidence-manifest: [A-Z_]+: /);
    assertNoStack(result.stderr);
  }
  assert.equal(existsSync(out), false);
});

test('argument errors in --json mode print one JSON line and keep stderr empty', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  mkdirSync(root);
  const out = join(dir, 'm.json');
  const cases: string[][] = [
    ['--json'],
    ['wat', '--json'],
    ['create', '--root=' + root, '--out=' + out, '--json', '--bogus'],
    ['create', '--root=' + root, '--root=' + root, '--out=' + out, '--json'],
    ['create', '--root=' + root, '--out=', '--json'],
    ['verify', '--root=' + root, '--json'],
    ['verify', '--root=' + root, '--manifest=' + out, '--json', 'extra'],
  ];
  for (const args of cases) {
    const result = runCli(args);
    assert.equal(result.status, 2, JSON.stringify(args));
    const envelope = parseErrorJson(result);
    assert.ok(typeof envelope.error.code === 'string' && envelope.error.code.length > 0);
    assertNoStack(result.stdout + result.stderr);
  }
  assert.equal(existsSync(out), false);
});

test('nonexistent root and manifest exit 2 with stable codes', (t) => {
  const dir = tmpDir(t);
  const missingRoot = join(dir, 'nope');
  const root = join(dir, 'root');
  mkdirSync(root);
  const out = join(dir, 'm.json');

  let result = runCli(['create', '--root=' + missingRoot, '--out=' + out]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /ROOT_NOT_FOUND/);
  assertNoStack(result.stderr);
  assert.equal(existsSync(out), false);

  result = runCli(['verify', '--root=' + root, '--manifest=' + join(dir, 'nope.json'), '--json']);
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'MANIFEST_NOT_FOUND');

  result = runCli(createArgs(root, out));
  assert.equal(result.status, 0);
  result = runCli(['verify', '--root=' + missingRoot, '--manifest=' + out, '--json']);
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'ROOT_NOT_FOUND');

  result = runCli(['create', '--root=' + out, '--out=' + join(dir, 'other.json'), '--json']);
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'ROOT_NOT_DIRECTORY');
});

// ---------------------------------------------------------------------------
// C2: create determinism, exclusions, self-exclusion, atomic writes
// ---------------------------------------------------------------------------

test('create on an empty directory emits the exact deterministic empty manifest', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'empty');
  mkdirSync(root);
  const out1 = join(dir, 'm1.json');
  const out2 = join(dir, 'm2.json');

  let result = runCli(createArgs(root, out1, ['--json']));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const report = parseJsonLine(result.stdout);
  assert.deepEqual(Object.keys(report), [
    'schemaVersion', 'ok', 'command', 'action', 'out', 'fileCount', 'totalBytes',
    'entriesSha256', 'excludes', 'selfExcluded',
  ]);
  assert.equal(report.ok, true);
  assert.equal(report.action, 'create');
  assert.equal(report.fileCount, 0);
  assert.equal(report.totalBytes, 0);
  assert.deepEqual(report.excludes, []);
  assert.equal(report.selfExcluded, null);
  assert.equal(report.entriesSha256, sha256('[]'));

  const text = readFileSync(out1, 'utf8');
  const manifest = JSON.parse(text) as ManifestFile;
  assert.deepEqual(Object.keys(manifest), [
    'schemaVersion', 'kind', 'excludes', 'selfExcluded',
    'fileCount', 'totalBytes', 'entries', 'entriesSha256',
  ]);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.kind, 'project-flow-evidence-manifest');
  assert.deepEqual(manifest.excludes, []);
  assert.equal(manifest.selfExcluded, null);
  assert.equal(manifest.fileCount, 0);
  assert.equal(manifest.totalBytes, 0);
  assert.deepEqual(manifest.entries, []);
  assert.equal(manifest.entriesSha256, sha256('[]'));

  result = runCli(createArgs(root, out2));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(out1, 'utf8'), readFileSync(out2, 'utf8'));

  result = runCli(verifyArgs(root, out1, ['--json']));
  assert.equal(result.status, 0);
  const verified = parseVerifyJson(result);
  assert.equal(verified.ok, true);
  assert.deepEqual(verified.findings, []);
});

test('create sorts nested entries by codepoint and hashes exact bytes with no host paths or timestamps', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  mkdirSync(root);
  writeTree(root, '.dot', 'hidden');
  writeTree(root, 'Z.txt', 'Z');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'dir/sub/data.txt', 'data');
  writeTree(root, 'dir/z.txt', '');
  writeTree(root, 'zzz.bin', new Uint8Array([0, 255, 1, 2]));
  writeTree(root, '\uE000.txt', 'bmp-private');
  writeTree(root, '😀.txt', 'astral');
  const out = join(dir, 'manifest.json');

  const result = runCli(createArgs(root, out));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.deepEqual(
    manifest.entries.map((entry) => entry.path),
    ['.dot', 'Z.txt', 'a.txt', 'dir/sub/data.txt', 'dir/z.txt', 'zzz.bin', '\uE000.txt', '😀.txt'],
  );
  assert.equal(manifest.fileCount, 8);
  assert.equal(manifest.totalBytes, 6 + 1 + 5 + 4 + 0 + 4 + 11 + 6);
  for (const entry of manifest.entries) {
    const bytes = readFileSync(join(root, entry.path));
    assert.equal(entry.bytes, bytes.length);
    assert.equal(entry.sha256, sha256(bytes));
  }
  assert.equal(manifest.entriesSha256, sha256(JSON.stringify(manifest.entries)));

  const text = readFileSync(out, 'utf8');
  assert.ok(!text.includes(root), 'manifest must not contain the host absolute root path');
  assert.ok(!text.includes(tmpdir()), 'manifest must not contain the host temp directory');
  assert.doesNotMatch(text, /"(?:createdAt|generatedAt|timestamp|time|date)"/u);
  assert.doesNotMatch(text, /\b20\d\d-\d\d-\d\dT/u);
});

test('create is byte-identical across repeated runs and different output names', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'b/two.txt', 'two');
  writeTree(root, 'a.txt', 'one');
  const outA = join(dir, 'a.json');
  const outB = join(dir, 'b.json');

  assert.equal(runCli(createArgs(root, outA)).status, 0);
  assert.equal(runCli(createArgs(root, outB)).status, 0);
  const first = readFileSync(outA);
  assert.deepEqual(first, readFileSync(outB));

  const again = runCli(createArgs(root, outA, ['--force']));
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(first, readFileSync(outA));
});

test('--out inside --root records selfExcluded and never lists the manifest itself', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'sub/b.txt', 'bravo');
  mkdirSync(join(root, 'meta'));
  const out = join(root, 'manifest.json');

  let result = runCli(createArgs(root, out));
  assert.equal(result.status, 0, result.stderr);
  let manifest = readManifest(out);
  assert.equal(manifest.selfExcluded, 'manifest.json');
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['a.txt', 'sub/b.txt']);
  assert.ok(!manifest.entries.some((entry) => entry.path === 'manifest.json'));

  result = runCli(verifyArgs(root, out));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /findings=0/);

  const first = readFileSync(out);
  result = runCli(createArgs(root, out, ['--force']));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(first, readFileSync(out));

  const nested = join(root, 'meta', 'nested.json');
  result = runCli(createArgs(root, nested));
  assert.equal(result.status, 0, result.stderr);
  manifest = readManifest(nested);
  assert.equal(manifest.selfExcluded, 'meta/nested.json');
  assert.ok(!manifest.entries.some((entry) => entry.path === 'meta/nested.json'));
  assert.ok(manifest.entries.some((entry) => entry.path === 'manifest.json'));
});

test('--out outside --root records selfExcluded null', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'elsewhere', 'manifest.json');
  mkdirSync(dirname(out));
  const result = runCli(createArgs(root, out, ['--json']));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.equal(manifest.selfExcluded, null);
  assert.equal(parseJsonLine(result.stdout).selfExcluded, null);
});

test('--exclude exact path removes only that file', (t) => {
  const root = join(tmpDir(t), 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'b.txt', 'bravo');
  const out = join(tmpDir(t), 'm.json');
  const result = runCli(createArgs(root, out, ['--exclude=b.txt']));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.deepEqual(manifest.excludes, ['b.txt']);
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['a.txt']);
  assert.equal(runCli(verifyArgs(root, out)).status, 0);
});

test('--exclude dir/** removes the whole subtree and keeps siblings', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'logs/one.log', 'one');
  writeTree(root, 'logs/sub/two.log', 'two');
  writeTree(root, 'keep.txt', 'keep');
  const out = join(dir, 'm.json');
  const result = runCli(createArgs(root, out, ['--exclude=logs/**']));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.deepEqual(manifest.excludes, ['logs/**']);
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['keep.txt']);
  assert.equal(runCli(verifyArgs(root, out)).status, 0);
});

test('--exclude dir/* removes only direct children, not files deeper', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'logs/one.log', 'one');
  writeTree(root, 'logs/sub/two.log', 'two');
  writeTree(root, 'keep.txt', 'keep');
  const out = join(dir, 'm.json');
  const result = runCli(createArgs(root, out, ['--exclude=logs/*']));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['keep.txt', 'logs/sub/two.log']);
});

test('--exclude trailing-star suffix applies only in its own directory segment', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'out/a-evidence.txt', '1');
  writeTree(root, 'out/a-evidence-2.txt', '2');
  writeTree(root, 'out/sub/a-evidence.txt', '3');
  writeTree(root, 'out/other.txt', '4');
  const out = join(dir, 'm.json');
  const result = runCli(createArgs(root, out, ['--exclude=out/a-evidence*']));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.deepEqual(
    manifest.entries.map((entry) => entry.path),
    ['out/other.txt', 'out/sub/a-evidence.txt'],
  );
});

test('invalid --exclude patterns exit 2 before writing any output', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'm.json');
  const badPatterns = ['logs/*.log', '../escape', '/etc/passwd', 'a/../b', 'foo?.txt', '**'];
  for (const pattern of badPatterns) {
    const result = runCli(createArgs(root, out, ['--exclude=' + pattern, '--json']));
    assert.equal(result.status, 2, pattern + ' -> ' + result.stderr);
    assert.equal(parseErrorJson(result).error.code, 'INVALID_EXCLUDE_PATTERN', pattern);
    assert.equal(existsSync(out), false, pattern + ' must not create the output');
  }
  assert.deepEqual(readdirSync(dir), ['root']);
});

test('hidden dot files and dot directories are included, never silently skipped', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, '.env', 'SECRET=1');
  writeTree(root, '.hidden/deep/file.txt', 'deep');
  writeTree(root, 'visible.txt', 'v');
  const out = join(dir, 'm.json');
  const result = runCli(createArgs(root, out));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.deepEqual(
    manifest.entries.map((entry) => entry.path),
    ['.env', '.hidden/deep/file.txt', 'visible.txt'],
  );
  assert.equal(runCli(verifyArgs(root, out)).status, 0);
});

test('existing --out without --force is refused and left byte-identical', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'out', 'm.json');
  mkdirSync(dirname(out));
  writeFileSync(out, 'ORIGINAL-BYTES\n');
  const before = readFileSync(out);

  const result = runCli(createArgs(root, out, ['--json']));
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'OUTPUT_EXISTS');
  assert.deepEqual(readFileSync(out), before);
  assert.deepEqual(readdirSync(dirname(out)), ['m.json']);
});

test('--force replaces the manifest atomically and leaves no temp files behind', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'out', 'm.json');
  mkdirSync(dirname(out));
  assert.equal(runCli(createArgs(root, out)).status, 0);
  writeTree(root, 'b.txt', 'bravo');

  const result = runCli(createArgs(root, out, ['--force', '--json']));
  assert.equal(result.status, 0, result.stderr);
  const manifest = readManifest(out);
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['a.txt', 'b.txt']);
  const leftovers = readdirSync(dirname(out)).filter((name) => name.includes('.tmp-'));
  assert.deepEqual(leftovers, []);
  assert.deepEqual(readdirSync(dirname(out)), ['m.json']);
  assert.equal(runCli(verifyArgs(root, out)).status, 0);
});

test('create refuses a symlink with SYMLINK_NOT_ALLOWED, writes nothing, and keeps --force outputs intact', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(dir, 'outside.txt', 'outside');
  symlinkSync(join(dir, 'outside.txt'), join(root, 'link.txt'));
  const out = join(dir, 'out', 'm.json');
  mkdirSync(dirname(out));

  let result = runCli(createArgs(root, out, ['--json']));
  assert.equal(result.status, 2);
  const envelope = parseErrorJson(result);
  assert.equal(envelope.error.code, 'SYMLINK_NOT_ALLOWED');
  assert.equal(existsSync(out), false);
  assert.deepEqual(readdirSync(dirname(out)), []);

  // An excluded symlink is out of scope and must not fail the scan.
  result = runCli(createArgs(root, out, ['--exclude=link.txt']));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readManifest(out).entries.map((entry) => entry.path), ['a.txt']);

  // A later failing --force create must leave the previous manifest untouched.
  const before = readFileSync(out);
  symlinkSync(join(dir, 'outside.txt'), join(root, 'link2.txt'));
  result = runCli(createArgs(root, out, ['--force', '--json']));
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'SYMLINK_NOT_ALLOWED');
  assert.deepEqual(readFileSync(out), before);
  assert.deepEqual(readdirSync(dirname(out)), ['m.json']);
});

test('create refuses a non-regular file with NON_REGULAR_FILE and writes nothing', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  if (!makeFifo(t, join(root, 'pipe'))) return;
  const out = join(dir, 'm.json');
  const result = runCli(createArgs(root, out, ['--json']));
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'NON_REGULAR_FILE');
  assert.equal(existsSync(out), false);
});

// ---------------------------------------------------------------------------
// C3: verify findings and read-only behaviour
// ---------------------------------------------------------------------------

test('verify round trip with an --out inside --root exits 0 with empty findings', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'sub/b.txt', 'bravo');
  const out = join(root, 'manifest.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);

  const result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 0, result.stderr);
  const report = parseVerifyJson(result);
  assert.equal(report.ok, true);
  assert.deepEqual(report.findings, []);
  assert.equal(report.fileCount, 2);
  assert.equal(report.totalBytes, 10);
  assert.equal(report.selfExcluded, 'manifest.json');

  const human = runCli(verifyArgs(root, out));
  assert.equal(human.status, 0);
  assert.match(human.stdout, /findings=0/);
});

test('verify reports MISSING_FILE for a deleted file', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'b.txt', 'bravo');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  rmSync(join(root, 'a.txt'));

  const result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  const report = parseVerifyJson(result);
  assert.equal(report.ok, false);
  assert.deepEqual(report.findings.map((finding: Finding) => [finding.code, finding.path]), [['MISSING_FILE', 'a.txt']]);
});

test('verify reports EXTRA_FILE for a new file not in the manifest', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  writeTree(root, 'extra.txt', 'extra');

  const result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  const report = parseVerifyJson(result);
  assert.deepEqual(report.findings.map((finding: Finding) => [finding.code, finding.path]), [['EXTRA_FILE', 'extra.txt']]);
});

test('verify reports SIZE_MISMATCH when the byte size changes', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'b.txt', 'bravo');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  writeTree(root, 'a.txt', 'alpha-longer');

  const result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  const report = parseVerifyJson(result);
  assert.deepEqual(findingCodesFor(report, 'a.txt'), ['SIZE_MISMATCH']);
  assert.equal(report.findings.length, 1);
  const finding = report.findings[0] as Finding;
  assert.equal(finding.expected, 5);
  assert.equal(finding.actual, 12);
  assert.equal(result.stderr, '');
});

test('verify reports SHA256_MISMATCH for same-length content tampering', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'aaaa');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  const original = readManifest(out).entries[0].sha256;
  writeTree(root, 'a.txt', 'bbbb');

  const result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  const report = parseVerifyJson(result);
  assert.deepEqual(findingCodesFor(report, 'a.txt'), ['SHA256_MISMATCH']);
  const finding = report.findings[0] as Finding;
  assert.equal(finding.expected, original);
  assert.equal(finding.actual, sha256('bbbb'));
  assert.notEqual(finding.actual, finding.expected);
});

test('verify reports MANIFEST_DIGEST_MISMATCH when entriesSha256 is tampered', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  assert.equal(runCli(verifyArgs(root, out)).status, 0, 'sanity: original manifest must verify');
  const manifest = readManifest(out);
  manifest.entriesSha256 = '0'.repeat(64);
  writeFileSync(out, JSON.stringify(manifest, null, 2) + '\n');
  const before = readFileSync(out);

  const result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  const report = parseVerifyJson(result);
  assert.equal(report.ok, false);
  assert.deepEqual(report.findings.map((finding: Finding) => finding.code), ['MANIFEST_DIGEST_MISMATCH']);
  assert.deepEqual(readFileSync(out), before);
});

test('verify reports SYMLINK_NOT_ALLOWED for symlinks added or substituted after create', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(dir, 'outside.txt', 'outside');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);

  symlinkSync(join(dir, 'outside.txt'), join(root, 'added-link.txt'));
  let result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  let report = parseVerifyJson(result);
  assert.deepEqual(findingCodesFor(report, 'added-link.txt'), ['SYMLINK_NOT_ALLOWED']);

  rmSync(join(root, 'added-link.txt'));
  rmSync(join(root, 'a.txt'));
  symlinkSync(join(dir, 'outside.txt'), join(root, 'a.txt'));
  result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  report = parseVerifyJson(result);
  assert.deepEqual(findingCodesFor(report, 'a.txt'), ['MISSING_FILE', 'SYMLINK_NOT_ALLOWED']);
});

test('verify reports NON_REGULAR_FILE for a non-regular entry added after create', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  if (!makeFifo(t, join(root, 'pipe'))) return;

  const result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  const report = parseVerifyJson(result);
  assert.deepEqual(report.findings.map((finding: Finding) => [finding.code, finding.path]), [['NON_REGULAR_FILE', 'pipe']]);
});

test('verify rejects malformed JSON and invalid UTF-8 manifests with exit 2 and no stack', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  const out = join(dir, 'm.json');

  writeFileSync(out, '{ not json\n');
  let result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'MANIFEST_INVALID_JSON');
  assertNoStack(result.stdout);

  writeFileSync(out, new Uint8Array([0xff, 0xfe, 0xfd]));
  result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'MANIFEST_INVALID_JSON');

  writeFileSync(out, JSON.stringify([1, 2, 3]));
  result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 2);
  assert.equal(parseErrorJson(result).error.code, 'MANIFEST_INVALID_SCHEMA');

  writeFileSync(out, '{ not json\n');
  result = runCli(verifyArgs(root, out));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /MANIFEST_INVALID_JSON/);
  assertNoStack(result.stderr);
});

test('verify rejects malformed manifest schemas with exit 2', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'b.txt', 'bravo');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  assert.equal(runCli(verifyArgs(root, out)).status, 0);
  const base = readManifest(out);

  const variants: Array<[string, (manifest: ManifestFile) => unknown]> = [
    ['schemaVersion', (m) => ({ ...m, schemaVersion: 2 })],
    ['kind', (m) => ({ ...m, kind: 'wrong-kind' })],
    ['unsorted entries', (m) => ({ ...m, entries: [...m.entries].reverse() })],
    ['duplicate path', (m) => ({ ...m, entries: [m.entries[0], m.entries[0]] })],
    ['unsafe path', (m) => ({ ...m, entries: [{ ...m.entries[0], path: '../evil' }, m.entries[1]] })],
    ['absolute path', (m) => ({ ...m, entries: [{ ...m.entries[0], path: '/abs' }, m.entries[1]] })],
    ['uppercase sha256', (m) => ({ ...m, entries: [{ ...m.entries[0], sha256: m.entries[0].sha256.toUpperCase() }, m.entries[1]] })],
    ['negative bytes', (m) => ({ ...m, entries: [{ ...m.entries[0], bytes: -1 }, m.entries[1]] })],
    ['fileCount', (m) => ({ ...m, fileCount: 7 })],
    ['totalBytes', (m) => ({ ...m, totalBytes: 999 })],
    ['invalid excludes', (m) => ({ ...m, excludes: ['logs/*.log'] })],
    ['unsafe selfExcluded', (m) => ({ ...m, selfExcluded: '../x' })],
    ['entriesSha256 format', (m) => ({ ...m, entriesSha256: 'nothex' })],
    ['unknown top field', (m) => ({ ...m, generatedAt: '2026-01-01' })],
  ];
  for (const [label, mutate] of variants) {
    writeFileSync(out, JSON.stringify(mutate(base)) + '\n');
    const result = runCli(verifyArgs(root, out, ['--json']));
    assert.equal(result.status, 2, label + ': ' + result.stdout + result.stderr);
    const envelope = parseErrorJson(result);
    assert.equal(envelope.error.code, 'MANIFEST_INVALID_SCHEMA', label + ': ' + JSON.stringify(envelope.error));
    assertNoStack(result.stdout);
  }
});

test('verify reports all finding kinds together, deterministically, with exit 1', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'aaaa');
  writeTree(root, 'b.txt', 'bbbb');
  writeTree(root, 'c.txt', 'cccc');
  writeTree(root, 'd.txt', 'dddd');
  const out = join(dir, 'm.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);
  rmSync(join(root, 'c.txt'));
  writeTree(root, 'e.txt', 'eeee');
  writeTree(root, 'b.txt', 'bbbbb');
  writeTree(root, 'd.txt', 'DDDD');

  const first = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(first.status, 1);
  const report = parseVerifyJson(first);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.findings.map((finding: Finding) => [finding.code, finding.path]),
    [
      ['SIZE_MISMATCH', 'b.txt'],
      ['MISSING_FILE', 'c.txt'],
      ['SHA256_MISMATCH', 'd.txt'],
      ['EXTRA_FILE', 'e.txt'],
    ],
  );
  const second = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(second.status, 1);
  assert.equal(first.stdout, second.stdout);
});

test('verify is strictly read-only: before/after snapshots are identical', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'sub/b.txt', 'bravo');
  const out = join(root, 'manifest.json');
  assert.equal(runCli(createArgs(root, out)).status, 0);

  let before = snapshotTree(root);
  let result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 0);
  assert.equal(snapshotTree(root), before);

  writeTree(root, 'a.txt', 'changed!');
  before = snapshotTree(root);
  result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  assert.equal(snapshotTree(root), before);

  writeFileSync(join(root, 'a.txt'), new Uint8Array([0x61, 0x6c, 0x70, 0x68, 0x61]));
  before = snapshotTree(root);
  result = runCli(verifyArgs(root, out));
  assert.equal(result.status, 0);
  assert.equal(snapshotTree(root), before);
});

test('verify reuses manifest excludes and self-exclusion but still detects new in-scope files', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'keep.txt', 'keep');
  writeTree(root, 'skip/a.log', 'a');
  const out = join(root, 'manifest.json');
  const created = runCli(createArgs(root, out, ['--exclude=skip/**']));
  assert.equal(created.status, 0, created.stderr);
  assert.deepEqual(readManifest(out).excludes, ['skip/**']);
  assert.equal(runCli(verifyArgs(root, out)).status, 0);

  rmSync(join(root, 'skip/a.log'));
  writeTree(root, 'skip/b.log', 'b');
  writeTree(root, 'skip/deep/c.log', 'c');
  let result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 0, result.stdout);

  writeTree(root, 'new.txt', 'new');
  result = runCli(verifyArgs(root, out, ['--json']));
  assert.equal(result.status, 1);
  const report = parseVerifyJson(result);
  assert.deepEqual(report.findings.map((finding: Finding) => [finding.code, finding.path]), [['EXTRA_FILE', 'new.txt']]);
});

test('exclude patterns are normalized, deduplicated and sorted without changing manifest bytes', (t) => {
  const dir = tmpDir(t);
  const root = join(dir, 'root');
  writeTree(root, 'a.txt', 'alpha');
  writeTree(root, 'b.txt', 'bravo');
  writeTree(root, 'logs/x.log', 'x');
  const outA = join(dir, 'a.json');
  const outB = join(dir, 'b.json');

  let result = runCli(createArgs(root, outA, [
    '--exclude=./logs/**', '--exclude=b.txt', '--exclude=a.txt', '--exclude=b.txt',
  ]));
  assert.equal(result.status, 0, result.stderr);
  const manifestA = readManifest(outA);
  assert.deepEqual(manifestA.excludes, ['a.txt', 'b.txt', 'logs/**']);
  assert.deepEqual(manifestA.entries, []);

  result = runCli(createArgs(root, outB, ['--exclude=a.txt', '--exclude=b.txt', '--exclude=logs/**']));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readFileSync(outA), readFileSync(outB));
  assert.equal(runCli(verifyArgs(root, outA)).status, 0);
});
