import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  FlowHomeError,
  operatorExperienceDir,
  operatorLedgerPath,
  resolveFlowHome,
} from '../src/core/home.ts';

function homeOf(value: string | undefined): Record<string, string | undefined> {
  return value === undefined ? {} : { FLOW_HOME: value };
}

test('H1 未设置 FLOW_HOME：用 homedir()/.project-flow，纯路径不建目录', () => {
  const fakeHome = join('/tmp', 'flow-home-test', 'nobody');
  const path = resolveFlowHome({ env: {}, homeDir: () => fakeHome });

  assert.equal(path, join(fakeHome, '.project-flow'));
  assert.equal(existsSync(fakeHome), false, '解析阶段不得创建目录');
});

test('H1 显式 FLOW_HOME 优先；绝对路径原样规范化为绝对路径', () => {
  const explicit = join('/tmp', 'flow-home-test', 'custom');
  const path = resolveFlowHome({
    env: homeOf(`${explicit}/`),
    homeDir: () => '/tmp/flow-home-test/unused',
  });

  assert.equal(path, explicit);
  assert.equal(existsSync(explicit), false);
});

test('H1 开头 ~ 展开：~ 与 ~/子目录都用注入的 homedir', () => {
  const fakeHome = join('/tmp', 'flow-home-test', 'alice');
  assert.equal(
    resolveFlowHome({ env: homeOf('~'), homeDir: () => fakeHome }),
    fakeHome,
  );
  assert.equal(
    resolveFlowHome({ env: homeOf('~/work/flow-home'), homeDir: () => fakeHome }),
    join(fakeHome, 'work', 'flow-home'),
  );
  assert.equal(
    resolveFlowHome({ env: homeOf('  ~/work/flow-home  '), homeDir: () => fakeHome }),
    join(fakeHome, 'work', 'flow-home'),
  );
});

test('H1 FLOW_HOME 为空/全空白：抛 FlowHomeError，点名变量，不建目录', () => {
  for (const value of ['', '   ']) {
    assert.throws(
      () => resolveFlowHome({ env: homeOf(value), homeDir: () => '/tmp/unused-home' }),
      (error: unknown) => {
        assert.ok(error instanceof FlowHomeError);
        assert.match(error.message, /FLOW_HOME/);
        assert.match(error.message, /为空/);
        assert.match(error.hint, /绝对路径/);
        return true;
      },
    );
  }
});

test('H1 FLOW_HOME 相对路径：抛 FlowHomeError，点名变量并给修法', () => {
  assert.throws(
    () => resolveFlowHome({ env: homeOf('relative/home'), homeDir: () => '/tmp/unused-home' }),
    (error: unknown) => {
      assert.ok(error instanceof FlowHomeError);
      assert.match(error.message, /FLOW_HOME/);
      assert.match(error.message, /绝对路径/);
      assert.match(error.message, /relative\/home/);
      assert.match(error.hint, /export FLOW_HOME/);
      return true;
    },
  );
});

test('H1 不支持 ~user，也不回落默认目录', () => {
  assert.throws(
    () => resolveFlowHome({ env: homeOf('~alice/flow'), homeDir: () => '/tmp/unused-home' }),
    (error: unknown) => {
      assert.ok(error instanceof FlowHomeError);
      assert.match(error.message, /FLOW_HOME/);
      assert.match(error.message, /~user/);
      return true;
    },
  );
});

test('H1 homedir 为空且未设置 FLOW_HOME：抛 FlowHomeError 并点名变量', () => {
  assert.throws(
    () => resolveFlowHome({ env: {}, homeDir: () => '  ' }),
    (error: unknown) => {
      assert.ok(error instanceof FlowHomeError);
      assert.match(error.message, /FLOW_HOME/);
      return true;
    },
  );
});

test('H2 操作者路径固定：$FLOW_HOME/experience/ledger.md', () => {
  const home = join('/tmp', 'flow-home-test', 'home');
  assert.equal(operatorExperienceDir(home), join(home, 'experience'));
  assert.equal(operatorLedgerPath(home), join(home, 'experience', 'ledger.md'));
});
