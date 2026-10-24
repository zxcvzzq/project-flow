import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigError, loadFlowConfig } from '../src/core/config.ts';

function tempDir(prefix = 'flow-config-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function dirWithText(text: string): string {
  const dir = tempDir();
  writeFileSync(join(dir, '.flow.json'), text, 'utf8');
  return dir;
}

function dirWithConfig(config: unknown): string {
  return dirWithText(JSON.stringify(config, null, 2));
}

/** 只断言异常类型、消息关键词与路径，避免把实现文案写死。 */
function expectConfigError(fn: () => unknown, pattern: RegExp): ConfigError {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof ConfigError, `应抛 ConfigError，实际为：${String(error)}`);
    assert.match(error.message, pattern);
    assert.ok(error.path.endsWith('.flow.json'), `path 应指向 .flow.json，实际为：${error.path}`);
    assert.ok(error.path.startsWith('/'), 'path 应为绝对路径');
    return error;
  }
  assert.fail('应当抛 ConfigError，但没有抛');
}

const VALID_KIT = { path: '/tmp/kit-v4.4', version: 'v4.4' };

test('配置合法：返回 project、kit 与可选字段，忽略未知字段', () => {
  const dir = dirWithConfig({
    project: 'demo',
    kit: VALID_KIT,
    generator: 'project-flow 0.0.1',
    createdAt: '2026-10-24T00:00:00.000Z',
    schemaVersion: 1,
    unknown: { nested: true },
  });

  const config = loadFlowConfig(dir);

  assert.deepEqual(config, {
    project: 'demo',
    kit: { path: '/tmp/kit-v4.4', version: 'v4.4' },
    generator: 'project-flow 0.0.1',
    createdAt: '2026-10-24T00:00:00.000Z',
  });
});

test('配置合法：可选字段缺失时不补默认值', () => {
  const dir = dirWithConfig({ project: 'demo', kit: VALID_KIT });

  const config = loadFlowConfig(dir);

  assert.deepEqual(config, { project: 'demo', kit: VALID_KIT });
  assert.equal(config.generator, undefined);
  assert.equal(config.createdAt, undefined);
});

test('缺 .flow.json：抛 ConfigError，带绝对路径', () => {
  const dir = tempDir();
  const error = expectConfigError(() => loadFlowConfig(dir), /读取|不存在|ENOENT/);
  assert.equal(error.path, join(dir, '.flow.json'));
});

test('JSON 损坏：抛 ConfigError，消息指出 JSON 与路径', () => {
  const dir = dirWithText('{ not json');
  expectConfigError(() => loadFlowConfig(dir), /JSON/);
});

test('顶层不是对象（数组 / null / 字符串）：抛 ConfigError', () => {
  for (const raw of ['[]', 'null', '"text"', '42']) {
    const dir = dirWithText(raw);
    expectConfigError(() => loadFlowConfig(dir), /对象|object/i);
  }
});

test('缺 project：抛 ConfigError，消息指出 project', () => {
  const dir = dirWithConfig({ kit: VALID_KIT });
  expectConfigError(() => loadFlowConfig(dir), /project/);
});

test('缺 kit / kit 不是对象：抛 ConfigError，消息指出 kit', () => {
  expectConfigError(() => loadFlowConfig(dirWithConfig({ project: 'demo' })), /kit/);

  for (const kit of [null, 'v4.4', [], 42]) {
    const dir = dirWithConfig({ project: 'demo', kit });
    expectConfigError(() => loadFlowConfig(dir), /kit/);
  }
});

test('缺 kit.path / kit.version：抛 ConfigError，消息指出字段名', () => {
  const noPath = dirWithConfig({ project: 'demo', kit: { version: 'v4.4' } });
  expectConfigError(() => loadFlowConfig(noPath), /kit\.path/);

  const noVersion = dirWithConfig({ project: 'demo', kit: { path: '/tmp/kit' } });
  expectConfigError(() => loadFlowConfig(noVersion), /kit\.version/);
});

test('必填字段类型不对或为空：抛 ConfigError', () => {
  const badProject = dirWithConfig({ project: 42, kit: VALID_KIT });
  expectConfigError(() => loadFlowConfig(badProject), /project/);

  const emptyProject = dirWithConfig({ project: '   ', kit: VALID_KIT });
  expectConfigError(() => loadFlowConfig(emptyProject), /project/);

  const badPath = dirWithConfig({ project: 'demo', kit: { path: 42, version: 'v4.4' } });
  expectConfigError(() => loadFlowConfig(badPath), /kit\.path/);

  const emptyVersion = dirWithConfig({ project: 'demo', kit: { path: '/tmp/kit', version: '' } });
  expectConfigError(() => loadFlowConfig(emptyVersion), /kit\.version/);
});

test('可选字段存在但类型不对：抛 ConfigError（不静默）', () => {
  const badGenerator = dirWithConfig({ project: 'demo', kit: VALID_KIT, generator: 1 });
  expectConfigError(() => loadFlowConfig(badGenerator), /generator/);

  const badCreatedAt = dirWithConfig({ project: 'demo', kit: VALID_KIT, createdAt: null });
  expectConfigError(() => loadFlowConfig(badCreatedAt), /createdAt/);
});

test('子目录也能作为 dir 传入：按 dir/.flow.json 定位', () => {
  const root = tempDir();
  const nested = join(root, 'nested');
  mkdirSync(nested);
  writeFileSync(
    join(nested, '.flow.json'),
    JSON.stringify({ project: 'nested', kit: VALID_KIT }),
    'utf8',
  );

  assert.equal(loadFlowConfig(nested).project, 'nested');
});
