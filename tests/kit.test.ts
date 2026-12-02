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

test('defaultKitPath: FLOW_KIT unset returns undefined, never a personal fallback path', () => {
  withEnv(undefined, () => {
    assert.equal(defaultKitPath(), undefined);
  });
});

test('defaultKitPath: reads only FLOW_KIT; an empty value counts as unset', () => {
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

test('defaultKitPath: the source no longer hardcodes a personal kit path', () => {
  withEnv(undefined, () => {
    assert.notEqual(defaultKitPath(), HARDCODED);
  });
});
