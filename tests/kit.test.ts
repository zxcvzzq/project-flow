import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultKitPath } from '../src/kit.ts';

const HARDCODED = '/Applications/My_everything/dsh/多Agent动态并行工程启动包';

function withEnv(value: string | undefined, run: () => void): void {
  const previous = process.env.FLOW_KIT;
  if (value === undefined) delete process.env.FLOW_KIT;
  else process.env.FLOW_KIT = value;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.FLOW_KIT;
    else process.env.FLOW_KIT = previous;
  }
}

test('defaultKitPath：不设 FLOW_KIT 时返回 undefined，不回落个人路径', () => {
  withEnv(undefined, () => {
    assert.equal(defaultKitPath(), undefined);
  });
});

test('defaultKitPath：只读 FLOW_KIT；空值视为未设置', () => {
  withEnv('/tmp/我的启动包', () => {
    assert.equal(defaultKitPath(), '/tmp/我的启动包');
  });
  withEnv('', () => {
    assert.equal(defaultKitPath(), undefined);
  });
  withEnv('   ', () => {
    assert.equal(defaultKitPath(), undefined);
  });
});

test('defaultKitPath：源码不再硬编码个人启动包路径', () => {
  withEnv(undefined, () => {
    assert.notEqual(defaultKitPath(), HARDCODED);
  });
});
