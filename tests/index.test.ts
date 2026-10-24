import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderIndex, scanEntries, syncIndex } from '../src/commands/index.ts';

function fixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flow-index-'));
  writeFileSync(join(dir, 'b.md'), '# Beta 标题\n\n正文\n', 'utf8');
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n\n正文\n', 'utf8');
  writeFileSync(join(dir, 'no-heading.md'), '没有标题的文档\n', 'utf8');
  writeFileSync(join(dir, 'README.md'), '# 索引自己\n', 'utf8');
  return dir;
}

test('扫描：排除 README、按文件名排序、缺 H1 时回落文件名', () => {
  const dir = fixture();
  const entries = scanEntries(dir);
  assert.deepEqual(entries.map((entry) => entry.file), ['a.md', 'b.md', 'no-heading.md']);
  assert.equal(entries[0]?.title, 'Alpha 标题');
  assert.equal(entries[2]?.title, 'no-heading');
});

test('渲染：只出文件与标题两列，标题里的竖线转义', () => {
  const text = renderIndex([{ file: 'a.md', title: 'A | B' }]);
  assert.match(text, /^\| 文件 \| 标题 \|/);
  assert.match(text, /\[a\.md\]\(<a\.md>\)/);
  assert.match(text, /A \\\| B/);
});

test('syncIndex：--check 能发现不一致，--write 后一致', () => {
  const dir = fixture();
  const out = join(dir, 'index.md');
  writeFileSync(out, '旧内容\n', 'utf8');

  const check = syncIndex(dir, out, {});
  assert.equal(check.changed, true);

  const written = syncIndex(dir, out, { write: true });
  assert.equal(written.changed, true);
  assert.match(readFileSync(out, 'utf8'), /\[a\.md\]\(<a\.md>\)/);

  const again = syncIndex(dir, out, {});
  assert.equal(again.changed, false);
  assert.ok(existsSync(out));
});
