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
  writeFileSync(join(dir, '版本说明.md'), '# 启动包版本说明\n\n## V4.3 旧\n\n## V4.4 新\n', 'utf8');
  return dir;
}

/** 忽略项 = 非空且非注释行；顺序原样返回，便于断言“没重排”。 */
function ignoreEntries(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
}

function countOccurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

test('scaffold 铺目录、记录启动包版本、不复制规则正文', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  const result = scaffold({ target, name: '演示项目', kitDir: kit });

  assert.equal(result.kitVersion, 'v4.4');
  assert.ok(existsSync(join(target, 'docs/engineering/tasks')));
  assert.ok(existsSync(join(target, 'docs/engineering/evidence')));
  assert.ok(existsSync(join(target, 'docs/engineering/ledger')));

  const config = JSON.parse(readFileSync(join(target, '.flow.json'), 'utf8'));
  assert.equal(config.project, '演示项目');
  assert.equal(config.kit.version, 'v4.4');
  assert.equal(config.kit.path, kit);

  const readme = readFileSync(join(target, 'README.md'), 'utf8');
  assert.match(readme, /规则不写在这里/);
  assert.match(readme, /v4\.4/);
});

test('scaffold 幂等：已存在的文件跳过，--force 覆盖', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'README.md'), '我写过的内容', 'utf8');

  const first = scaffold({ target, kitDir: kit });
  assert.ok(first.skipped.includes('README.md'));
  assert.equal(readFileSync(join(target, 'README.md'), 'utf8'), '我写过的内容');

  const second = scaffold({ target, kitDir: kit, force: true });
  assert.ok(second.created.includes('README.md'));
  assert.match(readFileSync(join(target, 'README.md'), 'utf8'), /规则不写在这里/);
});

test('S1 目标没有 .gitignore：新建 managed 块，恰两条忽略项', () => {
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

test('S2 已有 .gitignore：只追加缺失项，原内容逐字保留在最前', () => {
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

test('S2 已有标记块但缺一条：只补缺的那条，不重复已有项与标记', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  const original = `node_modules/\n# project-flow：门禁本地产物（managed 块，块内勿手改；项目自己的忽略项写在块外）\n${MANAGED_ENTRIES[0]}\n`;
  writeFileSync(join(target, '.gitignore'), original, 'utf8');

  const result = scaffold({ target, kitDir: kit });

  const content = readFileSync(join(target, '.gitignore'), 'utf8');
  assert.ok(content.startsWith(original));
  assert.ok(result.appended.includes('.gitignore'));
  for (const entry of MANAGED_ENTRIES) assert.equal(countOccurrences(content, entry), 1);
  assert.equal(countOccurrences(content, 'managed 块'), 1);
});

test('S2 两条都在（无标记）：不重复追加，原文件逐字不变', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  const original = `${MANAGED_ENTRIES[1]}\n自定义/\n${MANAGED_ENTRIES[0]}\n`;
  writeFileSync(join(target, '.gitignore'), original, 'utf8');

  const result = scaffold({ target, kitDir: kit });

  assert.equal(readFileSync(join(target, '.gitignore'), 'utf8'), original);
  assert.equal(result.appended.includes('.gitignore'), false);
  assert.equal(result.created.includes('.gitignore'), false);
});

test('S2 连续两次 scaffold：第二次不再改动 .gitignore', () => {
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

test('S3 --force 不覆盖 .gitignore（append-only），README 仍按 --force 覆盖', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');
  mkdirSync(target, { recursive: true });
  const original = '我的规则/\n';
  writeFileSync(join(target, '.gitignore'), original, 'utf8');
  writeFileSync(join(target, 'README.md'), '手写 README', 'utf8');

  const result = scaffold({ target, kitDir: kit, force: true });

  const content = readFileSync(join(target, '.gitignore'), 'utf8');
  assert.ok(content.startsWith(original));
  assert.equal(result.created.includes('.gitignore'), false);
  for (const entry of MANAGED_ENTRIES) assert.equal(countOccurrences(content, entry), 1);
  assert.ok(result.created.includes('README.md'));
  assert.match(readFileSync(join(target, 'README.md'), 'utf8'), /规则不写在这里/);
});

test('S4 生成的 docs/engineering/README.md 含“派单前 / 收口”三条提示', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-proj-'));
  const kit = fakeKit();
  const target = join(base, 'demo');

  scaffold({ target, kitDir: kit });

  const readme = readFileSync(join(target, 'docs/engineering/README.md'), 'utf8');
  assert.match(readme, /## 派单前 \/ 收口/);
  assert.match(readme, /baseline/);
  assert.match(readme, /`--base`/);
  assert.match(readme, /as_of/);
  assert.match(readme, /复核包/);
  assert.match(readme, /gate-latest\.json/);
  assert.match(readme, /\.gitignore/);
  assert.match(readme, /不要靠删除/);
});
