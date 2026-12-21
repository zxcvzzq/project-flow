import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseModelsConfigStrict,
  previewRouteChange,
  ModelsRoutingError,
} from '../src/routing.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, 'fixtures', 'routes.json');
const fixtureRaw = fs.readFileSync(fixturePath, 'utf8');

function deepEqualOrdered(a, b, pathStack = '$') {
  if (Object.is(a, b)) return;
  assert.equal(typeof a, typeof b, `type mismatch at ${pathStack}`);
  assert.notEqual(a, null, `null mismatch at ${pathStack}`);
  assert.notEqual(b, null, `null mismatch at ${pathStack}`);
  if (Array.isArray(a)) {
    assert.ok(Array.isArray(b), `array mismatch at ${pathStack}`);
    assert.equal(a.length, b.length, `array length mismatch at ${pathStack}`);
    for (let i = 0; i < a.length; i += 1) {
      deepEqualOrdered(a[i], b[i], `${pathStack}[${i}]`);
    }
    return;
  }
  assert.equal(Array.isArray(b), false, `unexpected array at ${pathStack}`);
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  assert.deepEqual(keysA, keysB, `key order or set mismatch at ${pathStack}`);
  for (const k of keysA) {
    deepEqualOrdered(a[k], b[k], `${pathStack}.${k}`);
  }
}

test('C2: parseModelsConfigStrict accepts synthetic fixture and summarizes all profiles and roles', () => {
  const parsed = parseModelsConfigStrict(fixtureRaw);
  assert.equal(parsed.schemaVersion, 1);
  assert.ok(Object.hasOwn(parsed.profiles, 'builder'));
  assert.ok(Object.hasOwn(parsed.profiles, 'custom-audit-target'));
  assert.equal(parsed.roles['auditor-custom'], 'custom-audit-target');
});

test('C2: supports fixed, adaptive, and weighted conversions across all 7 PF profiles while preserving extensions and key order', () => {
  const originalObj = JSON.parse(fixtureRaw);

  const cases = [
    { target: 'builder', prefer: ['beta-std', 'alpha-high'], mode: 'fixed' },
    { target: 'builder-strong', prefer: ['beta-std', 'alpha-high'], mode: 'adaptive' },
    { target: 'auditor', prefer: ['delta-ro', 'alpha-ro'], mode: 'weighted' },
    { target: 'auditor-strong', prefer: ['alpha-ro', 'delta-ro'], mode: 'fixed' },
    { target: 'reviewer', prefer: ['delta-ro'], mode: 'adaptive' },
    { target: 'ops', prefer: ['gamma-fast', 'beta-std'], mode: 'weighted' },
    { target: 'planner', prefer: ['alpha-ro', 'alpha-high'], mode: 'adaptive' },
  ];

  for (const tc of cases) {
    const res = previewRouteChange(fixtureRaw, tc);
    assert.equal(res.ok, true, `expected ok for ${tc.target} -> ${tc.mode}: ${res.message ?? ''}`);
    assert.equal(res.profileId, tc.target);

    const nextObj = JSON.parse(res.nextText);
    // Re-parse candidate through strict validator.
    parseModelsConfigStrict(res.nextText);

    // Top-level keys & order preserved.
    assert.deepEqual(Object.keys(nextObj), Object.keys(originalObj));
    for (const topKey of Object.keys(originalObj)) {
      if (topKey !== 'profiles') {
        deepEqualOrdered(nextObj[topKey], originalObj[topKey], `$.${topKey}`);
      }
    }

    // Other profiles & order preserved.
    assert.deepEqual(Object.keys(nextObj.profiles), Object.keys(originalObj.profiles));
    for (const profKey of Object.keys(originalObj.profiles)) {
      if (profKey !== tc.target) {
        deepEqualOrdered(nextObj.profiles[profKey], originalObj.profiles[profKey], `$.profiles.${profKey}`);
      }
    }

    // Target profile preserves note & custom extension fields, only mutating prefer/adaptive/strategy.
    const origProf = originalObj.profiles[tc.target];
    const nextProf = nextObj.profiles[tc.target];
    assert.deepEqual(nextProf.prefer, tc.prefer);
    if (tc.mode === 'fixed') {
      assert.equal(Object.hasOwn(nextProf, 'adaptive'), false);
      assert.equal(Object.hasOwn(nextProf, 'strategy'), false);
    } else if (tc.mode === 'adaptive') {
      assert.equal(nextProf.adaptive, true);
      assert.equal(Object.hasOwn(nextProf, 'strategy'), false);
    } else {
      assert.equal(nextProf.adaptive, true);
      assert.equal(nextProf.strategy, 'weighted');
    }
    for (const key of Object.keys(origProf)) {
      if (key !== 'prefer' && key !== 'adaptive' && key !== 'strategy') {
        deepEqualOrdered(nextProf[key], origProf[key], `$.profiles.${tc.target}.${key}`);
      }
    }
  }
});

test('C2: enforces readOnly===true across full prefer chain for auditor*, reviewer*, and role-mapped targets', () => {
  for (const target of ['auditor', 'auditor-strong', 'reviewer', 'auditor-custom', 'custom-audit-target']) {
    const res = previewRouteChange(fixtureRaw, {
      target,
      prefer: ['alpha-ro', 'alpha-high'], // alpha-high uses writable synth-rw
      mode: 'adaptive',
    });
    assert.equal(res.ok, false, `must reject writable model in ${target}`);
    assert.equal(res.code, 'READ_ONLY_EXECUTOR_REQUIRED');
  }

  // Also reject existing config if an auditor/reviewer profile has a non-readOnly executor.
  const tampered = JSON.parse(fixtureRaw);
  tampered.profiles['custom-audit-target'].prefer = ['alpha-high'];
  assert.throws(
    () => parseModelsConfigStrict(JSON.stringify(tampered)),
    (err) => err instanceof ModelsRoutingError && err.code === 'READ_ONLY_EXECUTOR_REQUIRED',
  );
});

test('C2: rejects malformed structures, dangerous keys, non-own/unknown refs, blank/duplicate aliases, invalid modes, and lossy inputs', () => {
  const invalidPayloads = [
    '{bad json',
    '[]',
    '{"schemaVersion":2,"executors":{},"models":{},"profiles":{}}',
    '{"schemaVersion":1,"executors":{"a":{"command":["x"],"receiptVia":"stdout","command2":["{receipt}"]}},"models":{},"profiles":{}}',
    '{"__proto__":{},"schemaVersion":1,"executors":{},"models":{},"profiles":{}}',
    fixtureRaw.replace('"note": "Synthetic builder weighted pool"', '"constructor": {"bad": 1}'),
    fixtureRaw.replace('"note": "Synthetic builder weighted pool"', '"prototype": {"bad": 1}'),
    // Duplicate key -> unclear losslessness
    fixtureRaw.replace('"maxAttempts": 2,', '"maxAttempts": 2,\n    "maxAttempts": 3,'),
    // Unsafe integer -> unclear losslessness
    fixtureRaw.replace('"timeoutMs": 600000,', '"timeoutMs": 9007199254740993,'),
    // Unpaired UTF-16 surrogate -> lossy round-trip
    fixtureRaw.replace('Synthetic builder weighted pool', 'Bad \\uD800 surrogate'),
  ];
  for (const payload of invalidPayloads) {
    assert.throws(() => parseModelsConfigStrict(payload), ModelsRoutingError);
  }

  // receiptVia=stdout with {receipt} in command
  const badReceiptExec = JSON.parse(fixtureRaw);
  badReceiptExec.executors['synth-ro-stdout'].command.push('{receipt}');
  assert.throws(() => parseModelsConfigStrict(JSON.stringify(badReceiptExec)), ModelsRoutingError);

  // strategy=weighted without adaptive=true
  const badWeighted = JSON.parse(fixtureRaw);
  delete badWeighted.profiles.builder.adaptive;
  assert.throws(() => parseModelsConfigStrict(JSON.stringify(badWeighted)), ModelsRoutingError);

  // Non-own ref like toString
  const badNonOwn = JSON.parse(fixtureRaw);
  badNonOwn.profiles.builder.prefer = ['toString'];
  assert.throws(() => parseModelsConfigStrict(JSON.stringify(badNonOwn)), ModelsRoutingError);

  // Preview rejections: unknown target, dangerous target, unknown model, non-own model, blank/padded/duplicate aliases, invalid mode
  const badPreviews = [
    { target: 'missing-profile', prefer: ['alpha-high'], mode: 'fixed' },
    { target: 'toString', prefer: ['alpha-high'], mode: 'fixed' },
    { target: '__proto__', prefer: ['alpha-high'], mode: 'fixed' },
    { target: 'builder', prefer: [], mode: 'fixed' },
    { target: 'builder', prefer: ['   '], mode: 'fixed' },
    { target: 'builder', prefer: [' alpha-high '], mode: 'fixed' },
    { target: 'builder', prefer: ['alpha-high', 'alpha-high'], mode: 'fixed' },
    { target: 'builder', prefer: ['unknown-model'], mode: 'fixed' },
    { target: 'builder', prefer: ['valueOf'], mode: 'fixed' },
    { target: 'builder', prefer: ['alpha-high'], mode: 'invalid-mode' },
  ];
  for (const req of badPreviews) {
    const res = previewRouteChange(fixtureRaw, req);
    assert.equal(res.ok, false, `expected failure for ${JSON.stringify(req)}`);
  }
});
