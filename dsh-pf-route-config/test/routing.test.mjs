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

test('C2-R1 (P1-02): preserves single-line layout, integer-like key order, string escapes, and -0/1.0/1e2 byte-for-byte outside target fields', () => {
  // 1. Single-line minified input stays single-line and preserves non-target substrings verbatim.
  const singleLine = JSON.stringify(JSON.parse(fixtureRaw));
  const singleRes = previewRouteChange(singleLine, {
    target: 'builder',
    prefer: ['gamma-fast', 'alpha-high'],
    mode: 'fixed',
  });
  assert.equal(singleRes.ok, true);
  assert.equal(singleRes.nextText.includes('\n'), false, 'single-line input must stay single-line');
  assert.equal(singleRes.nextText.includes('"preserveOrder":["first","second"]'), true);

  // 2. Integer-style keys ("2", "1", "10") keep source order both outside and inside target profile.
  const withIntKeys = fixtureRaw
    .replace(
      '"env": "synthetic-isolated",',
      '"2": "two",\n    "1": "one",\n    "10": "ten",\n    "env": "synthetic-isolated",',
    )
    .replace(
      '"x-profile-tag": "keep-builder"',
      '"2": "p-two",\n      "1": "p-one",\n      "10": "p-ten",\n      "x-profile-tag": "keep-builder"',
    );
  const intKeyRes = previewRouteChange(withIntKeys, {
    target: 'builder',
    prefer: ['beta-std', 'alpha-high'],
    mode: 'adaptive',
  });
  assert.equal(intKeyRes.ok, true);
  const topSnippet = '"2": "two",\n    "1": "one",\n    "10": "ten",\n    "env": "synthetic-isolated",';
  assert.equal(intKeyRes.nextText.includes(topSnippet), true, 'top-level integer-style key order must be preserved');
  const profSnippet = '"2": "p-two",\n      "1": "p-one",\n      "10": "p-ten",\n      "x-profile-tag": "keep-builder"';
  assert.equal(intKeyRes.nextText.includes(profSnippet), true, 'target-profile integer-style key order must be preserved');

  // 3. String escapes and non-canonical safe numbers (-0, 1.0, 1e2, 600000.0, 6e5) keep exact raw tokens & Object.is(-0, -0).
  const withLiterals = fixtureRaw
    .replace(
      '"env": "synthetic-isolated",',
      [
        '"env": "synthetic-isolated",',
        '    "minusZero": -0,',
        '    "onePointZero": 1.0,',
        '    "sci": 1e2,',
        '    "escaped": "caf\\u00e9\\/x",',
        '    "tab": "a\\u0009b",',
      ].join('\n'),
    )
    .replace('"timeoutMs": 600000,', '"timeoutMs": 600000.0,')
    .replace('"timeoutMs": 900000', '"timeoutMs": 9e5')
    .replace('"x-ext": "keep-exec-rw"', '"x-ext": "keep-exec-rw",\n      "minusZero": -0')
    .replace('"x-profile-tag": "keep-builder"', '"x-profile-tag": "keep-builder",\n      "x-minusZero": -0');

  const litRes = previewRouteChange(withLiterals, {
    target: 'builder',
    prefer: ['gamma-fast', 'alpha-high'],
    mode: 'fixed',
  });
  assert.equal(litRes.ok, true, `expected ok for PF-compatible literals: ${litRes.message ?? ''}`);
  for (const exactSub of [
    '"minusZero": -0,',
    '"onePointZero": 1.0,',
    '"sci": 1e2,',
    '"escaped": "caf\\u00e9\\/x",',
    '"tab": "a\\u0009b",',
    '"timeoutMs": 600000.0,',
    '"timeoutMs": 9e5',
    '"x-minusZero": -0',
  ]) {
    assert.equal(litRes.nextText.includes(exactSub), true, `literal lost or rewritten: ${exactSub}`);
  }
  const reparsed = JSON.parse(litRes.nextText);
  assert.equal(Object.is(reparsed['x-custom-top'].minusZero, -0), true, 'top-level -0 value must stay -0');
  assert.equal(Object.is(reparsed.executors['synth-rw'].minusZero, -0), true, 'executor -0 value must stay -0');
  assert.equal(Object.is(reparsed.profiles.builder['x-minusZero'], -0), true, 'target profile non-target -0 value must stay -0');

  // 4. Precision-losing numbers must fail closed with LOSSY_INPUT.
  const lossyPayloads = [
    fixtureRaw.replace('"env": "synthetic-isolated",', '"env": "synthetic-isolated",\n    "precise": 1.0000000000000001,'),
    fixtureRaw.replace('"env": "synthetic-isolated",', '"env": "synthetic-isolated",\n    "bigFloat": 9007199254740993.0,'),
    fixtureRaw.replace('"env": "synthetic-isolated",', '"env": "synthetic-isolated",\n    "hugeFloat": 9007199254740993000000000000000000000000.0,'),
    fixtureRaw.replace('"env": "synthetic-isolated",', '"env": "synthetic-isolated",\n    "underflow": 1e-400,'),
    fixtureRaw.replace('"env": "synthetic-isolated",', '"env": "synthetic-isolated",\n    "overflow": 1e400,'),
  ];
  for (const payload of lossyPayloads) {
    assert.throws(
      () => parseModelsConfigStrict(payload),
      (err) => err instanceof ModelsRoutingError && err.code === 'LOSSY_INPUT',
      'precision-losing number must throw LOSSY_INPUT',
    );
    const res = previewRouteChange(payload, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'LOSSY_INPUT');
  }
});

test('C2-R1 (P2-01): enforces readOnly===true across all auditor* and reviewer* wildcard names (auditor2, reviewers, reviewer2)', () => {
  const extended = JSON.parse(fixtureRaw);
  extended.profiles.auditor2 = { prefer: ['alpha-ro'] };
  extended.profiles.reviewer2 = { prefer: ['delta-ro'] };
  extended.roles.reviewers = 'custom-audit-target';
  const extendedRaw = JSON.stringify(extended, null, 2) + '\n';

  for (const target of ['auditor2', 'reviewer2', 'reviewers', 'auditorX']) {
    if (target === 'auditorX') {
      const withX = JSON.parse(extendedRaw);
      withX.profiles.auditorX = { prefer: ['alpha-ro'] };
      const res = previewRouteChange(JSON.stringify(withX, null, 2), {
        target: 'auditorX',
        prefer: ['beta-std'],
        mode: 'fixed',
      });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'READ_ONLY_EXECUTOR_REQUIRED');
      continue;
    }
    const res = previewRouteChange(extendedRaw, {
      target,
      prefer: ['alpha-high'],
      mode: 'fixed',
    });
    assert.equal(res.ok, false, `must reject writable executor for ${target}`);
    assert.equal(res.code, 'READ_ONLY_EXECUTOR_REQUIRED');
  }

  // Tampered existing config with writable executor on auditor2/reviewers must also fail parse.
  const tampered = JSON.parse(extendedRaw);
  tampered.profiles.auditor2.prefer = ['alpha-high'];
  assert.throws(
    () => parseModelsConfigStrict(JSON.stringify(tampered)),
    (err) => err instanceof ModelsRoutingError && err.code === 'READ_ONLY_EXECUTOR_REQUIRED',
  );
});

test('C2-R2 (P1-01): preserves non-target formatting verbatim inside target profile across blank lines, trailing spaces, irregular indents, same-line entries, comma spacing, and mixed EOLs', () => {
  const builderOld = [
    '    "builder": {',
    '      "prefer": ["alpha-high", "beta-std", "gamma-fast"],',
    '      "adaptive": true,',
    '      "strategy": "weighted",',
    '      "note": "Synthetic builder weighted pool",',
    '      "x-profile-tag": "keep-builder"',
    '    },',
  ].join('\n');

  const reqFixed = { target: 'builder', prefer: ['beta-std', 'alpha-high', 'gamma-fast'], mode: 'fixed' };
  const reqWeighted = { target: 'builder', prefer: ['beta-std', 'alpha-high', 'gamma-fast'], mode: 'weighted' };

  const cases = [
    {
      name: 'blankLineInside',
      inputBlock: [
        '    "builder": {',
        '      "prefer": ["alpha-high", "beta-std", "gamma-fast"],',
        '      "adaptive": true,',
        '      "strategy": "weighted",',
        '      "note": "Synthetic builder weighted pool",',
        '',
        '      "x-profile-tag": "keep-builder"',
        '    },',
      ].join('\n'),
      expectedFixedBlock: [
        '    "builder": {',
        '      "prefer": ["beta-std", "alpha-high", "gamma-fast"],',
        '      "note": "Synthetic builder weighted pool",',
        '',
        '      "x-profile-tag": "keep-builder"',
        '    },',
      ].join('\n'),
    },
    {
      name: 'trailingSpaces',
      inputBlock: [
        '    "builder": {' + '  ',
        '      "prefer": ["alpha-high", "beta-std", "gamma-fast"],' + '  ',
        '      "adaptive": true,',
        '      "strategy": "weighted",',
        '      "note": "Synthetic builder weighted pool",' + '   ',
        '      "x-profile-tag": "keep-builder"' + '  ',
        '    },' + '  ',
      ].join('\n'),
      expectedFixedBlock: [
        '    "builder": {' + '  ',
        '      "prefer": ["beta-std", "alpha-high", "gamma-fast"],' + '  ',
        '      "note": "Synthetic builder weighted pool",' + '   ',
        '      "x-profile-tag": "keep-builder"' + '  ',
        '    },' + '  ',
      ].join('\n'),
    },
    {
      name: 'irregularIndent',
      inputBlock: [
        '    "builder": {',
        '      "prefer": ["alpha-high", "beta-std", "gamma-fast"],',
        '    "adaptive": true,',
        '          "strategy": "weighted",',
        '            "note": "Synthetic builder weighted pool",',
        '  "x-profile-tag": "keep-builder"',
        '    },',
      ].join('\n'),
      expectedFixedBlock: [
        '    "builder": {',
        '      "prefer": ["beta-std", "alpha-high", "gamma-fast"],',
        '            "note": "Synthetic builder weighted pool",',
        '  "x-profile-tag": "keep-builder"',
        '    },',
      ].join('\n'),
    },
    {
      name: 'someEntriesSameLine',
      inputBlock: [
        '    "builder": {',
        '      "prefer": ["alpha-high", "beta-std", "gamma-fast"], "adaptive": true, "strategy": "weighted",',
        '      "note": "Synthetic builder weighted pool", "x-profile-tag": "keep-builder"',
        '    },',
      ].join('\n'),
      expectedFixedBlock: [
        '    "builder": {',
        '      "prefer": ["beta-std", "alpha-high", "gamma-fast"],',
        '      "note": "Synthetic builder weighted pool", "x-profile-tag": "keep-builder"',
        '    },',
      ].join('\n'),
    },
    {
      name: 'singleLineCommaSpacing',
      inputBlock:
        '    "builder": { "prefer": ["alpha-high", "beta-std", "gamma-fast"],"adaptive": true,   "strategy": "weighted","note": "Synthetic builder weighted pool",    "x-profile-tag": "keep-builder" },',
      expectedFixedBlock:
        '    "builder": { "prefer": ["beta-std", "alpha-high", "gamma-fast"],"note": "Synthetic builder weighted pool",    "x-profile-tag": "keep-builder" },',
    },
  ];

  for (const tc of cases) {
    const input = fixtureRaw.replace(builderOld, tc.inputBlock);
    assert.notEqual(input, fixtureRaw, `fixture replacement failed for ${tc.name}`);

    // Fixed mode (removes adaptive & strategy without touching non-target formatting)
    const fixedRes = previewRouteChange(input, reqFixed);
    assert.equal(fixedRes.ok, true, `${tc.name} fixed preview failed: ${fixedRes.message ?? ''}`);
    assert.equal(fixedRes.nextText, fixtureRaw.replace(builderOld, tc.expectedFixedBlock), `${tc.name} fixed output must preserve all non-target formatting verbatim`);

    // Weighted mode (updates prefer in-place, keeps adaptive/strategy & all non-target formatting)
    const weightedRes = previewRouteChange(input, reqWeighted);
    assert.equal(weightedRes.ok, true, `${tc.name} weighted preview failed: ${weightedRes.message ?? ''}`);
    const expectedWeightedBlock = tc.inputBlock.replace(
      '["alpha-high", "beta-std", "gamma-fast"]',
      '["beta-std", "alpha-high", "gamma-fast"]',
    );
    assert.equal(weightedRes.nextText, fixtureRaw.replace(builderOld, expectedWeightedBlock), `${tc.name} weighted output must preserve every non-target byte verbatim`);
  }

  // Mixed EOLs: CRLF target inside LF file, and LF target inside CRLF file
  const crlfTargetInput = fixtureRaw.replace(builderOld, builderOld.split('\n').join('\r\n'));
  const crlfFixedExpected = fixtureRaw.replace(
    builderOld,
    [
      '    "builder": {',
      '      "prefer": ["beta-std", "alpha-high", "gamma-fast"],',
      '      "note": "Synthetic builder weighted pool",',
      '      "x-profile-tag": "keep-builder"',
      '    },',
    ].join('\r\n'),
  );
  const crlfRes = previewRouteChange(crlfTargetInput, reqFixed);
  assert.equal(crlfRes.ok, true);
  assert.equal(crlfRes.nextText, crlfFixedExpected, 'CRLF target block inside LF file must preserve EOLs per-region');

  const crlfFile = fixtureRaw.replace(/\n/g, '\r\n');
  const lfInsideCrlfInput = crlfFile.replace(builderOld.replace(/\n/g, '\r\n'), builderOld);
  const lfInsideCrlfExpected = crlfFile.replace(
    builderOld.replace(/\n/g, '\r\n'),
    [
      '    "builder": {',
      '      "prefer": ["beta-std", "alpha-high", "gamma-fast"],',
      '      "note": "Synthetic builder weighted pool",',
      '      "x-profile-tag": "keep-builder"',
      '    },',
    ].join('\n'),
  );
  const lfInCrlfRes = previewRouteChange(lfInsideCrlfInput, reqFixed);
  assert.equal(lfInCrlfRes.ok, true);
  assert.equal(lfInCrlfRes.nextText, lfInsideCrlfExpected, 'LF target block inside CRLF file must preserve EOLs per-region');

  // Inserting adaptive/strategy into builder-strong with blank line & trailing spaces must preserve them
  const bsOld = [
    '    "builder-strong": {',
    '      "prefer": ["alpha-high", "beta-std"],',
    '      "note": "Synthetic builder-strong fixed pool"',
    '    },',
  ].join('\n');
  const bsCustom = [
    '    "builder-strong": {',
    '      "prefer": ["alpha-high", "beta-std"],' + '  ',
    '',
    '        "note": "Synthetic builder-strong fixed pool"' + '   ',
    '    },',
  ].join('\n');
  const bsInput = fixtureRaw.replace(bsOld, bsCustom);
  const bsRes = previewRouteChange(bsInput, { target: 'builder-strong', prefer: ['beta-std', 'alpha-high'], mode: 'adaptive' });
  assert.equal(bsRes.ok, true);
  assert.equal(bsRes.nextText.includes('\n\n        "note": "Synthetic builder-strong fixed pool"' + '   '), true, 'blank line, custom indent, and trailing spaces on note must survive insertion');
});

test('C2-R2 (P2-04): accepts lossless zero-exponent and exact binary64 literals (0e5, 0.0e10, 9007199254740992.0) while still rejecting lossy numbers', () => {
  const losslessLiterals = ['0e5', '0.0e10', '-0e5', '9007199254740992.0', '9007199254740992', '9007199254740994.0', '1.5e20', '1e300', '5e-324', '0.3'];
  for (const lit of losslessLiterals) {
    const payload = fixtureRaw.replace('"env": "synthetic-isolated",', `"env": "synthetic-isolated",\n    "numProbe": ${lit},`);
    parseModelsConfigStrict(payload);
    const res = previewRouteChange(payload, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    assert.equal(res.ok, true, `expected lossless acceptance for ${lit}: ${res.message ?? ''}`);
    assert.equal(res.nextText.includes(`"numProbe": ${lit},`), true, `literal ${lit} must be preserved verbatim`);
  }

  const lossyLiterals = ['1.0000000000000001', '9007199254740993', '9007199254740993.0', '9007199254740993000000000000000000000000.0', '1e-400', '1e400'];
  for (const lit of lossyLiterals) {
    const payload = fixtureRaw.replace('"env": "synthetic-isolated",', `"env": "synthetic-isolated",\n    "numProbe": ${lit},`);
    assert.throws(
      () => parseModelsConfigStrict(payload),
      (err) => err instanceof ModelsRoutingError && err.code === 'LOSSY_INPUT',
      `expected LOSSY_INPUT for ${lit}`,
    );
  }
});
