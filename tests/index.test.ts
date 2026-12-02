import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderIndex, scanEntries, syncIndex } from '../src/commands/index.ts';

function fixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flow-index-'));
  writeFileSync(join(dir, 'b.md'), '# Beta title\n\nBody\n', 'utf8');
  writeFileSync(join(dir, 'a.md'), '# Alpha title\n\nBody\n', 'utf8');
  writeFileSync(join(dir, 'no-heading.md'), 'document without a heading\n', 'utf8');
  writeFileSync(join(dir, 'README.md'), '# the index itself\n', 'utf8');
  return dir;
}

test('scan: excludes README, sorts by filename and falls back to the filename when H1 is missing', () => {
  const dir = fixture();
  const entries = scanEntries(dir);
  assert.deepEqual(entries.map((entry) => entry.file), ['a.md', 'b.md', 'no-heading.md']);
  assert.equal(entries[0]?.title, 'Alpha title');
  assert.equal(entries[2]?.title, 'no-heading');
});

test('render: only file and title columns, pipes in titles are escaped', () => {
  const text = renderIndex([{ file: 'a.md', title: 'A | B' }]);
  assert.match(text, /^\| File \| Title \|/);
  assert.match(text, /\[a\.md\]\(<a\.md>\)/);
  assert.match(text, /A \\\| B/);
});

test('syncIndex: --check detects a mismatch, --write makes it match', () => {
  const dir = fixture();
  const out = join(dir, 'index.md');
  writeFileSync(out, 'stale content\n', 'utf8');

  const check = syncIndex(dir, out, {});
  assert.equal(check.changed, true);

  const written = syncIndex(dir, out, { write: true });
  assert.equal(written.changed, true);
  assert.match(readFileSync(out, 'utf8'), /\[a\.md\]\(<a\.md>\)/);

  const again = syncIndex(dir, out, {});
  assert.equal(again.changed, false);
  assert.ok(existsSync(out));
});
