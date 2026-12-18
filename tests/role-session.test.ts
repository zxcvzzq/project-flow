import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRoleSession } from '../src/core/role-session.ts';

const binding = Object.freeze({
  taskId: 'PF-SYNTHETIC-01', role: 'builder', executor: 'fixture-executor',
  model: 'fixture-model', cwd: '/isolated/fixture', sessionRef: 'fixture-session-01',
  packageBlob: 'a'.repeat(40), inputSha256: 'b'.repeat(64),
});
const current = Object.freeze({ ...binding });
const saved = Object.freeze({ binding, schema: 'pf-role-session.v1', checkpoint: 'no-side-effects' });
const observed = Object.freeze({ binding: current, state: 'available' });

test('exact explicit binding yields a non-acting snapshot match only', () => {
  const result = checkRoleSession(saved, current, observed);
  assert.deepEqual(result, { ready: true, reason: 'exact-snapshot-match', mode: 'metadata-only' });
  assert.deepEqual(Object.keys(result), ['ready', 'reason', 'mode']);
});

test('each binding change independently blocks a metadata match', () => {
  for (const [field, value] of Object.entries({
    taskId: 'PF-SYNTHETIC-02', role: 'auditor', executor: 'other-fixture', model: 'other-model',
    cwd: '/isolated/different', sessionRef: 'fixture-session-02', packageBlob: 'c'.repeat(40),
    inputSha256: 'd'.repeat(64),
  })) {
    assert.deepEqual(checkRoleSession(saved, { ...current, [field]: value }, observed), {
      ready: false, reason: 'binding-changed', fields: [field], mode: 'metadata-only',
    }, field);
  }
});

test('missing, unavailable, or busy observation never serves as implicit fallback', () => {
  for (const [observation, reason] of [
    [undefined, 'observation-missing'], [{ ...observed, state: 'unavailable' }, 'session-unavailable'],
    [{ ...observed, state: 'in-use' }, 'session-in-use'], [{ ...observed, state: 'unknown' }, 'invalid-observation'],
  ] as const) {
    assert.deepEqual(checkRoleSession(saved, current, observation), { ready: false, reason, mode: 'metadata-only' });
  }
  assert.deepEqual(checkRoleSession(saved, current, {
    ...observed, binding: { ...binding, sessionRef: 'different-session' },
  }), { ready: false, reason: 'observation-binding-changed', fields: ['sessionRef'], mode: 'metadata-only' });
});

test('incomplete and noncanonical records fail closed', () => {
  for (const candidate of [null, { ...current, sessionRef: '' }, { ...current, sessionRef: '--last' },
    { ...current, inputSha256: 'short' }, { ...current, cwd: '/isolated/../fixture' },
    { ...current, cwd: 'relative' }, { ...current, cwd: '/isolated/fixture/' }]) {
    assert.equal(checkRoleSession(saved, candidate, observed).reason, 'invalid-request');
  }
  assert.equal(checkRoleSession(null, current, observed).reason, 'record-missing');
  assert.equal(checkRoleSession({ ...saved, schema: 'future' }, current, observed).reason, 'invalid-record');
  assert.equal(checkRoleSession({ ...saved, binding: {} }, current, observed).reason, 'invalid-record');
  assert.equal(checkRoleSession({ ...saved, checkpoint: 'unknown' }, current, observed).reason, 'checkpoint-unverified');
});
