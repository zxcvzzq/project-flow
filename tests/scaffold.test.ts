import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scaffold } from '../src/commands/scaffold.ts';

function fakeKit(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flow-kit-'));
  writeFileSync(join(dir, '版本说明.md'), '# 启动包版本说明\n\n## V4.3 旧\n\n## V4.4 新\n', 'utf8');
  return dir;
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
