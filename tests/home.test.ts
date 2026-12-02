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

test('H1 FLOW_HOME unset: uses homedir()/.project-flow, path only, no directory created', () => {
  const fakeHome = join('/tmp', 'flow-home-test', 'nobody');
  const path = resolveFlowHome({ env: {}, homeDir: () => fakeHome });

  assert.equal(path, join(fakeHome, '.project-flow'));
  assert.equal(existsSync(fakeHome), false, 'resolving must not create directories');
});

test('H1 explicit FLOW_HOME wins; an absolute path is normalized in place', () => {
  const explicit = join('/tmp', 'flow-home-test', 'custom');
  const path = resolveFlowHome({
    env: homeOf(`${explicit}/`),
    homeDir: () => '/tmp/flow-home-test/unused',
  });

  assert.equal(path, explicit);
  assert.equal(existsSync(explicit), false);
});

test('H1 leading ~ expands: ~ and ~/subdir both use the injected homedir', () => {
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

test('H1 FLOW_HOME empty/blank: throws FlowHomeError, names the variable, creates nothing', () => {
  for (const value of ['', '   ']) {
    assert.throws(
      () => resolveFlowHome({ env: homeOf(value), homeDir: () => '/tmp/unused-home' }),
      (error: unknown) => {
        assert.ok(error instanceof FlowHomeError);
        assert.match(error.message, /FLOW_HOME/);
        assert.match(error.message, /empty/i);
        assert.match(error.hint, /absolute path/i);
        return true;
      },
    );
  }
});

test('H1 FLOW_HOME relative: throws FlowHomeError, names the variable and hints', () => {
  assert.throws(
    () => resolveFlowHome({ env: homeOf('relative/home'), homeDir: () => '/tmp/unused-home' }),
    (error: unknown) => {
      assert.ok(error instanceof FlowHomeError);
      assert.match(error.message, /FLOW_HOME/);
      assert.match(error.message, /absolute path/i);
      assert.match(error.message, /relative\/home/);
      assert.match(error.hint, /export FLOW_HOME/);
      return true;
    },
  );
});

test('H1 does not support ~user and does not fall back to the default directory', () => {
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

test('H1 homedir empty and FLOW_HOME unset: throws FlowHomeError naming the variable', () => {
  assert.throws(
    () => resolveFlowHome({ env: {}, homeDir: () => '  ' }),
    (error: unknown) => {
      assert.ok(error instanceof FlowHomeError);
      assert.match(error.message, /FLOW_HOME/);
      return true;
    },
  );
});

test('H2 operator path is fixed: $FLOW_HOME/experience/ledger.md', () => {
  const home = join('/tmp', 'flow-home-test', 'home');
  assert.equal(operatorExperienceDir(home), join(home, 'experience'));
  assert.equal(operatorLedgerPath(home), join(home, 'experience', 'ledger.md'));
});
