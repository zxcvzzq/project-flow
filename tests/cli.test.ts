import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface RunOptions {
  env?: NodeJS.ProcessEnv;
}

/** Invoke the CLI in a child process so tests exercise real exit codes and both output streams. */
function run(args: string[], options: RunOptions = {}): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    ...(options.env !== undefined ? { env: options.env } : {}),
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Explicitly clear FLOW_KIT so a developer-machine env var cannot distort the "no kit" cases. */
function envWithoutKit(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.FLOW_KIT;
  return env;
}

function readFlowConfig(target: string): { kit: { path: string; version: string } } {
  return JSON.parse(readFileSync(join(target, '.flow.json'), 'utf8')) as {
    kit: { path: string; version: string };
  };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-cli-'));
}

/** Minimal valid kit: the version file just needs a ## V4.4 heading. */
function fakeKit(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cli-kit-'));
  writeFileSync(join(dir, '版本说明.md'), '# 启动包版本说明\n\n## V4.4 测试启动包\n', 'utf8');
  return dir;
}

test('C1 index --check without --out: exits 2, stderr names --out, prints no index table', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');

  const result = run(['index', dir, '--check']);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--out/);
  assert.doesNotMatch(result.stdout, /\| File \| Title \|/);
});

test('C2 scaffold --kit (space form) points to a missing path: exits 2, target dir not created', () => {
  const base = tempDir();
  const target = join(base, 'new');

  const result = run(['scaffold', target, '--kit', '/nope']);

  assert.equal(result.status, 2);
  assert.equal(existsSync(target), false);
});

test('C3 index unknown flag: exits 2, stderr contains --nope', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');

  const result = run(['index', dir, '--nope']);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--nope/);
});

test('C4 index --write and --check are mutually exclusive: exits 2', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');
  const out = join(dir, 'index.md');

  const result = run(['index', dir, `--out=${out}`, '--write', '--check']);

  assert.equal(result.status, 2);
});

test('C5 version: exits 0 and prints the version', () => {
  const result = run(['version']);

  assert.equal(result.status, 0);
  assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('C5b version --json: schemaVersion 1 + name/version', () => {
  const result = run(['version', '--json']);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  const data = JSON.parse(result.stdout) as {
    schemaVersion: number;
    name: string;
    version: string;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.name, 'project-flow');
  assert.match(data.version, /^\d+\.\d+\.\d+$/);
});

test('C6 scaffold --kit=<valid kit>: exits 0, directory created', () => {
  const base = tempDir();
  const kit = fakeKit();
  const target = join(base, 'ok');

  const result = run(['scaffold', target, `--kit=${kit}`]);

  assert.equal(result.status, 0);
  assert.ok(existsSync(join(target, '.flow.json')));
});

test('C13 scaffold prints appended managed block, silent when idempotent, no false appended line on fresh create', () => {
  const base = tempDir();
  const kit = fakeKit();

  // Fresh create: covered by "created .gitignore"; no appended line may appear.
  const fresh = join(base, 'fresh');
  const created = run(['scaffold', fresh, `--kit=${kit}`]);
  assert.equal(created.status, 0, created.stdout + created.stderr);
  assert.match(created.stdout, /created\s+\.gitignore/);
  assert.doesNotMatch(created.stdout, /appended\s+\.gitignore/);

  // Existing .gitignore missing entries: print an appended line.
  const target = join(base, 'append');
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, '.gitignore'), 'node_modules/\n', 'utf8');
  const appended = run(['scaffold', target, `--kit=${kit}`]);
  assert.equal(appended.status, 0, appended.stdout + appended.stderr);
  assert.match(appended.stdout, /appended \.gitignore \(managed block\)/);
  assert.doesNotMatch(appended.stdout, /created\s+\.gitignore/);

  // Idempotent: both entries already present, so the second run appends nothing.
  const again = run(['scaffold', target, `--kit=${kit}`]);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.doesNotMatch(again.stdout, /appended \.gitignore \(managed block\)/);
});

test('C7 index --out --write then --check: both exit 0', () => {
  const base = tempDir();
  const dir = join(base, 'docs');
  mkdirSync(dir);
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');
  // Put the output file outside the scanned directory so the index does not pick it up.
  const out = join(base, 'index.md');

  const write = run(['index', dir, `--out=${out}`, '--write']);
  assert.equal(write.status, 0);

  const check = run(['index', dir, `--out=${out}`, '--check']);
  assert.equal(check.status, 0);
  assert.match(check.stdout, /Index matches/);
});

test('C8 scaffold without --kit or FLOW_KIT: exits 2, asks for the kit, creates no target dir', () => {
  const base = tempDir();
  const target = join(base, 'no-kit');

  const result = run(['scaffold', target], { env: envWithoutKit() });

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--kit/);
  assert.match(result.stderr, /FLOW_KIT/);
  assert.match(result.stderr, /no personal path is built in/);
  assert.equal(existsSync(target), false, 'must not create the target dir when the kit is unspecified');
  assert.deepEqual(readdirSync(base), [], 'no target dir content may appear under base');
});

test('C8 scaffold with empty FLOW_KIT: treated as unspecified, exits 2 and creates no dir', () => {
  const base = tempDir();
  const target = join(base, 'empty-kit');
  const env = { ...envWithoutKit(), FLOW_KIT: '' };

  const result = run(['scaffold', target], { env });

  assert.equal(result.status, 2);
  assert.equal(existsSync(target), false);
});

test('C9 FLOW_KIT / --kit: both work, explicit --kit wins over FLOW_KIT', () => {
  const base = tempDir();
  const envKit = fakeKit();
  const flagKit = fakeKit();
  const env = { ...envWithoutKit(), FLOW_KIT: envKit };

  const viaEnv = join(base, 'via-env');
  assert.equal(run(['scaffold', viaEnv], { env }).status, 0);
  assert.equal(readFlowConfig(viaEnv).kit.path, envKit);

  const viaFlag = join(base, 'via-flag');
  const flagResult = run(['scaffold', viaFlag, `--kit=${flagKit}`], { env });
  assert.equal(flagResult.status, 0);
  assert.equal(readFlowConfig(viaFlag).kit.path, flagKit);
});

test('C10 help documents scaffold --kit / FLOW_KIT and no built-in personal path', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /FLOW_KIT/);
  assert.match(result.stdout, /No personal path is built in/);
  assert.match(result.stdout, /flow scaffold <target-dir>/);
});

test('C11 help lists the review change-batch review pack and does not claim stage/phase exists', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow review --tasks=<ID\[,ID\]>/);
  assert.match(result.stdout, /change-batch review pack/);
  assert.match(result.stdout, /## Suggested next step \(human judgement\)/);
  assert.match(result.stdout, /Delivery self-decisions and review items/);
  assert.match(result.stdout, /needs-human-review/);
  assert.doesNotMatch(result.stdout, /phases\.json|stage close/);
});

test('C12 help lists guard/push and says the default guard is not a hard guarantee', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow guard install/);
  assert.match(result.stdout, /flow guard status/);
  assert.match(result.stdout, /flow push/);
  assert.match(result.stdout, /--now --reason/);
  assert.match(result.stdout, /default guard/);
  assert.match(result.stdout, /not a hard guarantee/);
  assert.match(result.stdout, /--no-verify/);
  assert.doesNotMatch(result.stdout, /phases\.json|stage close/);
});
