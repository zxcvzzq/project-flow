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

/** Assert only the error type, message keywords and path, never exact wording. */
function expectConfigError(fn: () => unknown, pattern: RegExp): ConfigError {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof ConfigError, `expected ConfigError, got: ${String(error)}`);
    assert.match(error.message, pattern);
    assert.ok(error.path.endsWith('.flow.json'), `path must point at .flow.json, got: ${error.path}`);
    assert.ok(error.path.startsWith('/'), 'path must be absolute');
    return error;
  }
  assert.fail('expected ConfigError, but nothing was thrown');
}

const VALID_KIT = { path: '/tmp/kit-v4.4', version: 'v4.4' };

test('valid config: returns project, kit and optional fields, ignores unknown fields', () => {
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

test('valid config: missing optional fields are not defaulted', () => {
  const dir = dirWithConfig({ project: 'demo', kit: VALID_KIT });

  const config = loadFlowConfig(dir);

  assert.deepEqual(config, { project: 'demo', kit: VALID_KIT });
  assert.equal(config.generator, undefined);
  assert.equal(config.createdAt, undefined);
});

test('missing .flow.json: throws ConfigError with an absolute path', () => {
  const dir = tempDir();
  const error = expectConfigError(() => loadFlowConfig(dir), /read|missing|ENOENT/i);
  assert.equal(error.path, join(dir, '.flow.json'));
});

test('corrupt JSON: throws ConfigError naming JSON and the path', () => {
  const dir = dirWithText('{ not json');
  expectConfigError(() => loadFlowConfig(dir), /JSON/);
});

test('top level is not an object (array / null / string): throws ConfigError', () => {
  for (const raw of ['[]', 'null', '"text"', '42']) {
    const dir = dirWithText(raw);
    expectConfigError(() => loadFlowConfig(dir), /object/i);
  }
});

test('missing project: throws ConfigError naming project', () => {
  const dir = dirWithConfig({ kit: VALID_KIT });
  expectConfigError(() => loadFlowConfig(dir), /project/);
});

test('missing kit / kit is not an object: throws ConfigError naming kit', () => {
  expectConfigError(() => loadFlowConfig(dirWithConfig({ project: 'demo' })), /kit/);

  for (const kit of [null, 'v4.4', [], 42]) {
    const dir = dirWithConfig({ project: 'demo', kit });
    expectConfigError(() => loadFlowConfig(dir), /kit/);
  }
});

test('missing kit.path / kit.version: throws ConfigError naming the field', () => {
  const noPath = dirWithConfig({ project: 'demo', kit: { version: 'v4.4' } });
  expectConfigError(() => loadFlowConfig(noPath), /kit\.path/);

  const noVersion = dirWithConfig({ project: 'demo', kit: { path: '/tmp/kit' } });
  expectConfigError(() => loadFlowConfig(noVersion), /kit\.version/);
});

test('required field has the wrong type or is empty: throws ConfigError', () => {
  const badProject = dirWithConfig({ project: 42, kit: VALID_KIT });
  expectConfigError(() => loadFlowConfig(badProject), /project/);

  const emptyProject = dirWithConfig({ project: '   ', kit: VALID_KIT });
  expectConfigError(() => loadFlowConfig(emptyProject), /project/);

  const badPath = dirWithConfig({ project: 'demo', kit: { path: 42, version: 'v4.4' } });
  expectConfigError(() => loadFlowConfig(badPath), /kit\.path/);

  const emptyVersion = dirWithConfig({ project: 'demo', kit: { path: '/tmp/kit', version: '' } });
  expectConfigError(() => loadFlowConfig(emptyVersion), /kit\.version/);
});

test('optional field present with the wrong type: throws ConfigError (never silent)', () => {
  const badGenerator = dirWithConfig({ project: 'demo', kit: VALID_KIT, generator: 1 });
  expectConfigError(() => loadFlowConfig(badGenerator), /generator/);

  const badCreatedAt = dirWithConfig({ project: 'demo', kit: VALID_KIT, createdAt: null });
  expectConfigError(() => loadFlowConfig(badCreatedAt), /createdAt/);
});

test('a subdirectory works as dir: resolves dir/.flow.json', () => {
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
