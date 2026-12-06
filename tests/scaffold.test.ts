import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from '../src/commands/scaffold.ts';
import { renderIndex, scanEntries } from '../src/commands/index.ts';
import { buildAutoStatus } from '../src/commands/auto.ts';

const TASKS_INDEX_REL = 'docs/engineering/tasks/README.md';
const REPO_TASKS_INDEX = fileURLToPath(new URL('../docs/engineering/tasks/README.md', import.meta.url));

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

// --- PF-LINK-01: task index generation -------------------------------------

test('scaffold creates the task index (created) and it is byte-identical to the in-repo sample', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  const result = scaffold({ target, kitDir: kit });

  assert.ok(result.created.includes(TASKS_INDEX_REL), 'the index must be reported in created');
  assert.equal(readFileSync(join(target, TASKS_INDEX_REL), 'utf8'), readFileSync(REPO_TASKS_INDEX, 'utf8'));
});

test('task index has an empty formal table: only the seven-column header and the separator row', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  scaffold({ target, kitDir: kit });

  const index = readFileSync(join(target, TASKS_INDEX_REL), 'utf8');
  const tableLines = index.split('\n').filter((line) => line.startsWith('|'));
  assert.deepEqual(tableLines, [
    '| 任务 ID | 任务书 | 交付回执 | 产物/裁决 | 状态 | 尝试/版本 | 备注 |',
    '|---|---|---|---|---|---|---|',
  ]);
});

test('task index: default re-run preserves hand-edited bytes (skipped); --force restores the template', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  scaffold({ target, kitDir: kit });
  const indexPath = join(target, TASKS_INDEX_REL);
  const template = readFileSync(indexPath, 'utf8');
  const edited = `${template}\n<!-- hand-written note -->\n`;
  writeFileSync(indexPath, edited, 'utf8');

  const rerun = scaffold({ target, kitDir: kit });
  assert.ok(rerun.skipped.includes(TASKS_INDEX_REL));
  assert.equal(rerun.created.includes(TASKS_INDEX_REL), false);
  assert.equal(readFileSync(indexPath, 'utf8'), edited);

  const forced = scaffold({ target, kitDir: kit, force: true });
  assert.ok(forced.created.includes(TASKS_INDEX_REL));
  assert.equal(readFileSync(indexPath, 'utf8'), template);
});

test('scaffold creates only the index: no task-book/receipt placeholders and no evidence records', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  scaffold({ target, kitDir: kit });

  const tasksDir = join(target, 'docs/engineering/tasks');
  const evidenceDir = join(target, 'docs/engineering/evidence');
  assert.deepEqual(readdirSync(tasksDir), ['README.md']);
  assert.deepEqual(readdirSync(evidenceDir), []);
  assert.equal(
    readdirSync(tasksDir).some((name) => name.startsWith('任务书-') || name.startsWith('交付-')),
    false,
  );
});

test('scaffold adds no delivery/evidence count: auto receipt stays blocked, evidenceCount and index bytes unchanged', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  writeFileSync(
    join(target, '.flow.json'),
    `${JSON.stringify({ project: 'link-count', kit: { path: kit, version: 'v4.4' } }, null, 2)}\n`,
    'utf8',
  );
  const tasksDir = join(target, 'docs/engineering/tasks');
  mkdirSync(tasksDir, { recursive: true });
  writeFileSync(
    join(tasksDir, 'LINK-DEMO.task.json'),
    `${JSON.stringify(
      {
        id: 'LINK-DEMO',
        title: 'link count demo',
        role: 'builder',
        objective: 'verify scaffold adds no counts',
        read_only: false,
        allowed_paths: ['src/'],
        forbidden_paths: [],
        criteria: [{ id: 'C1', statement: 'scaffold adds no delivery or evidence count' }],
        reviewer: 'lead',
        review_level: 'L1',
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  const evidenceDir = join(target, 'docs/engineering/evidence');
  mkdirSync(evidenceDir, { recursive: true });
  const evidenceIndex = `${JSON.stringify([{ topic: 'existing-a' }, { topic: 'existing-b' }], null, 2)}\n`;
  writeFileSync(join(evidenceDir, 'index.json'), evidenceIndex, 'utf8');

  const before = buildAutoStatus({ cwd: target, dir: target, yes: false });
  assert.equal(before.steps.find((step) => step.id === 'receipt')?.status, 'blocked');
  assert.equal(before.evidenceCount, 2);
  const deliveryCountBefore = readdirSync(tasksDir).filter((name) => name.startsWith('交付-')).length;

  scaffold({ target, kitDir: kit });

  const after = buildAutoStatus({ cwd: target, dir: target, yes: false });
  assert.equal(after.steps.find((step) => step.id === 'receipt')?.status, 'blocked');
  assert.equal(after.evidenceCount, before.evidenceCount);
  assert.equal(readFileSync(join(evidenceDir, 'index.json'), 'utf8'), evidenceIndex);
  assert.equal(readdirSync(evidenceDir).length, 1);
  assert.equal(
    readdirSync(tasksDir).filter((name) => name.startsWith('交付-')).length,
    deliveryCountBefore,
  );
});

test('generic flow index output is byte-for-byte unchanged when the manual task README is added', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-generic-index-'));
  writeFileSync(join(dir, 'note.md'), '# Note title\n\nBody\n', 'utf8');
  const expected = '| File | Title |\n|---|---|\n| [note.md](<note.md>) | Note title |\n';

  const before = renderIndex(scanEntries(dir));
  assert.equal(before, expected);

  // The manual task index is a README, excluded by the generic scanner; adding it must not change the output.
  writeFileSync(join(dir, 'README.md'), '# Task index (manual)\n', 'utf8');
  const after = renderIndex(scanEntries(dir));
  assert.equal(after, before);
  assert.equal(after, expected);
});

test('task index documents link landings, four link states, the lifecycle and out-of-table fictional examples', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  scaffold({ target, kitDir: kit });

  const index = readFileSync(join(target, TASKS_INDEX_REL), 'utf8');
  for (const marker of [
    '任务书-<ID>.md',
    '交付-<ID>.md',
    'flow index',
    'index --write',
    'present',
    'missing',
    'failed',
    'cancelled',
    'pending',
    'delivered-pending-review',
    'accepted',
    'EXAMPLE-PROJECT / EXAMPLE-A / 尝试 1 / 无交付版本',
    'EXAMPLE-PROJECT / EXAMPLE-A / 尝试 2 / 示例版本 v2',
    'EXAMPLE-PROJECT / EXAMPLE-B / 尝试 1 / 无交付版本',
  ]) {
    assert.ok(index.includes(marker), `task index must document ${marker}`);
  }
  // The fictional examples live outside the formal table (indented code block, not a `|` row).
  assert.equal(index.split('\n').filter((line) => line.startsWith('|')).length, 2);
});
