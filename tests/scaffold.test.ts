import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scaffold } from '../src/commands/scaffold.ts';

const MANAGED_ENTRIES = [
  'docs/engineering/evidence/gate-latest.json',
  'docs/engineering/evidence/runs.jsonl',
] as const;

function fakeKit(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flow-kit-'));
  writeFileSync(join(dir, '版本说明.md'), '# Kit version notes\n\n## V4.3 old\n\n## V4.4 new\n', 'utf8');
  return dir;
}

/** Ignore entries = non-empty, non-comment lines; order is preserved so tests can prove nothing was reordered. */
function ignoreEntries(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
}

function countOccurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

test('scaffold creates directories, records the kit version and copies no rule text', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  const result = scaffold({ target, name: 'demo project', kitDir: kit });

  assert.equal(result.kitVersion, 'v4.4');
  assert.ok(existsSync(join(target, 'docs/engineering/tasks')));
  assert.ok(existsSync(join(target, 'docs/engineering/evidence')));
  assert.ok(existsSync(join(target, 'docs/engineering/ledger')));

  const config = JSON.parse(readFileSync(join(target, '.flow.json'), 'utf8'));
  assert.equal(config.project, 'demo project');
  assert.equal(config.kit.version, 'v4.4');
  assert.equal(config.kit.path, kit);

  const readme = readFileSync(join(target, 'README.md'), 'utf8');
  assert.match(readme, /rules are not written here|not written here/i);
  assert.match(readme, /v4\.4/);
});

test('scaffold is idempotent: existing files are skipped, --force overwrites', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'README.md'), 'content I wrote', 'utf8');

  const first = scaffold({ target, kitDir: kit });
  assert.ok(first.skipped.includes('README.md'));
  assert.equal(readFileSync(join(target, 'README.md'), 'utf8'), 'content I wrote');

  const second = scaffold({ target, kitDir: kit, force: true });
  assert.ok(second.created.includes('README.md'));
  assert.match(readFileSync(join(target, 'README.md'), 'utf8'), /rules are not written here|not written here/i);
});

test('S1 target has no .gitignore: creates the managed block with exactly two entries', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  const result = scaffold({ target, kitDir: kit });

  const path = join(target, '.gitignore');
  assert.ok(existsSync(path));
  assert.ok(result.created.includes('.gitignore'));
  assert.equal(result.appended.includes('.gitignore'), false);

  const content = readFileSync(path, 'utf8');
  assert.match(content, /^#.*managed.*$/m);
  assert.deepEqual(ignoreEntries(content), [...MANAGED_ENTRIES]);
  assert.doesNotMatch(content, /\.scratch\/|^dist\//m);
});

test('S2 existing .gitignore: appends only missing entries, original content stays first byte for byte', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  const original = 'node_modules/\ndist/\n';
  writeFileSync(join(target, '.gitignore'), original, 'utf8');

  const result = scaffold({ target, kitDir: kit });

  const content = readFileSync(join(target, '.gitignore'), 'utf8');
  assert.ok(content.startsWith(original));
  assert.ok(result.appended.includes('.gitignore'));
  assert.equal(result.created.includes('.gitignore'), false);
  assert.deepEqual(ignoreEntries(content).slice(0, 2), ['node_modules/', 'dist/']);
  for (const entry of MANAGED_ENTRIES) assert.equal(countOccurrences(content, entry), 1);
});

test('S2 marker block present but one entry missing: adds only that entry, no duplicated entries or marker', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  const original = `node_modules/\n# project-flow: gate local artifacts (managed block; do not edit inside; put project-specific ignores outside)\n${MANAGED_ENTRIES[0]}\n`;
  writeFileSync(join(target, '.gitignore'), original, 'utf8');

  const result = scaffold({ target, kitDir: kit });

  const content = readFileSync(join(target, '.gitignore'), 'utf8');
  assert.ok(content.startsWith(original));
  assert.ok(result.appended.includes('.gitignore'));
  for (const entry of MANAGED_ENTRIES) assert.equal(countOccurrences(content, entry), 1);
  assert.equal(countOccurrences(content, 'managed block'), 1);
});

test('S2 both entries present (no marker): nothing is appended, the file stays byte for byte', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  const original = `${MANAGED_ENTRIES[1]}\ncustom/\n${MANAGED_ENTRIES[0]}\n`;
  writeFileSync(join(target, '.gitignore'), original, 'utf8');

  const result = scaffold({ target, kitDir: kit });

  assert.equal(readFileSync(join(target, '.gitignore'), 'utf8'), original);
  assert.equal(result.appended.includes('.gitignore'), false);
  assert.equal(result.created.includes('.gitignore'), false);
});

test('S2 two scaffolds in a row: the second does not touch .gitignore', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  const first = scaffold({ target, kitDir: kit });
  assert.ok(first.created.includes('.gitignore'));
  const afterFirst = readFileSync(join(target, '.gitignore'), 'utf8');

  const second = scaffold({ target, kitDir: kit });
  assert.equal(readFileSync(join(target, '.gitignore'), 'utf8'), afterFirst);
  assert.equal(second.appended.includes('.gitignore'), false);
  assert.equal(second.created.includes('.gitignore'), false);
});

test('S3 --force does not overwrite .gitignore (append-only) but still overwrites README', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  const original = 'my rules/\n';
  writeFileSync(join(target, '.gitignore'), original, 'utf8');
  writeFileSync(join(target, 'README.md'), 'hand-written README', 'utf8');

  const result = scaffold({ target, kitDir: kit, force: true });

  const content = readFileSync(join(target, '.gitignore'), 'utf8');
  assert.ok(content.startsWith(original));
  assert.equal(result.created.includes('.gitignore'), false);
  for (const entry of MANAGED_ENTRIES) assert.equal(countOccurrences(content, entry), 1);
  assert.ok(result.created.includes('README.md'));
  assert.match(readFileSync(join(target, 'README.md'), 'utf8'), /rules are not written here|not written here/i);
});

test('S4 generated docs/engineering/README.md carries the three before-dispatch / close-out tips', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  scaffold({ target, kitDir: kit });

  const readme = readFileSync(join(target, 'docs/engineering/README.md'), 'utf8');
  assert.match(readme, /## Before dispatch \/ close-out/);
  assert.match(readme, /baseline/);
  assert.match(readme, /`--base`/);
  assert.match(readme, /as_of/);
  assert.match(readme, /review package/);
  assert.match(readme, /gate-latest\.json/);
  assert.match(readme, /\.gitignore/);
  assert.match(readme, /Do not delete gate artifacts/);
});
