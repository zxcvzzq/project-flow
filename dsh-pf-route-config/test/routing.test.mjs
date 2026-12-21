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
    fixtureRaw.replace('"env": "synthetic-isolated",', '"env": "synthetic-isolated",\n    "hugeFloat": 9007199254740993000000000000000000000001.0,'),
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

  const lossyLiterals = ['1.0000000000000001', '9007199254740993', '9007199254740993.0', '9007199254740993000000000000000000000001.0', '1e-400', '1e400'];
  for (const lit of lossyLiterals) {
    const payload = fixtureRaw.replace('"env": "synthetic-isolated",', `"env": "synthetic-isolated",\n    "numProbe": ${lit},`);
    assert.throws(
      () => parseModelsConfigStrict(payload),
      (err) => err instanceof ModelsRoutingError && err.code === 'LOSSY_INPUT',
      `expected LOSSY_INPUT for ${lit}`,
    );
  }
});

// ============================================================================
// PF-ROUTE-CONFIG-02 · RC02 focused regressions (append-only; original 8 groups
// above are untouched). The reference oracle below is written independently in
// this test file and is never imported from production code.
// ============================================================================

function rc02PayloadWith(lit) {
  return fixtureRaw.replace('"env": "synthetic-isolated",', `"env": "synthetic-isolated",\n    "numProbe": ${lit},`);
}

function rc02Canonical(token) {
  const m = /^(-)?([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(token);
  if (!m) return null;
  const neg = Boolean(m[1]);
  const intPart = m[2];
  const all = intPart + (m[3] ?? '');
  const first = all.search(/[1-9]/);
  if (first === -1) return { zero: true, neg };
  const exp = m[4] ? Number.parseInt(m[4], 10) : 0;
  const sig = all.slice(first).replace(/0+$/, '');
  return { zero: false, neg, sig, exp10: exp + (intPart.length - first - 1) };
}

function rc02BinaryParts(num) {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, num, false);
  const bits = dv.getBigUint64(0, false);
  const e = Number((bits >> 52n) & 0x7ffn);
  if (e === 0x7ff) return null;
  const mant = bits & ((1n << 52n) - 1n);
  const sig = e === 0 ? mant : ((1n << 52n) | mant);
  return { sig, binExp: e === 0 ? -1074 : e - 1075 };
}

// Independent exact rational check: dSig * 10^dExp === sig * 2^binExp.
function rc02OracleExact(num, cp) {
  if (cp.zero) return num === 0;
  const bp = rc02BinaryParts(num);
  if (!bp || bp.sig === 0n) return false;
  const dExp = cp.exp10 - (cp.sig.length - 1);
  if (dExp < -1074 || dExp > 308) return false;
  const dSig = BigInt(cp.sig);
  const decNum = dSig * (dExp >= 0 ? 10n ** BigInt(dExp) : 1n);
  const decDen = dExp < 0 ? 10n ** BigInt(-dExp) : 1n;
  const binNum = bp.sig * (bp.binExp >= 0 ? 2n ** BigInt(bp.binExp) : 1n);
  const binDen = bp.binExp < 0 ? 2n ** BigInt(-bp.binExp) : 1n;
  return decNum * binDen === binNum * decDen;
}

function rc02OracleAccept(token) {
  const num = Number(token);
  if (!Number.isFinite(num)) return false;
  const cp = rc02Canonical(token);
  if (!cp) return false;
  if (cp.zero) return true;
  if (num === 0) return false;
  const js = rc02Canonical(String(num));
  const canonicalRoundTrip = Boolean(js) && js.neg === cp.neg && js.sig === cp.sig && js.exp10 === cp.exp10;
  return canonicalRoundTrip || rc02OracleExact(num, cp);
}

// Exact decimal expansion of a finite binary64, built with BigInt only.
function rc02ExactDecimalString(num) {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, num, false);
  const bits = dv.getBigUint64(0, false);
  const sign = bits >> 63n ? '-' : '';
  const e = Number((bits >> 52n) & 0x7ffn);
  if (e === 0x7ff) throw new Error('not finite');
  const mant = bits & ((1n << 52n) - 1n);
  const sig = e === 0 ? mant : ((1n << 52n) | mant);
  const binExp = e === 0 ? -1074 : e - 1075;
  let digits;
  let scale;
  if (binExp >= 0) {
    digits = sig << BigInt(binExp);
    scale = 0;
  } else {
    digits = sig * (5n ** BigInt(-binExp));
    scale = -binExp;
  }
  let s = digits.toString();
  if (scale > 0) {
    s = s.padStart(scale + 1, '0');
    s = `${s.slice(0, s.length - scale)}.${s.slice(s.length - scale)}`;
  }
  return sign + s;
}

test('RC02 C1: numeric union confined to routing.js — exports, strict guards, diagnostics and no new I/O', async () => {
  const mod = await import('../src/routing.js');
  for (const name of [
    'parseModelsConfigStrict', 'previewRouteChange', 'ModelsRoutingError',
    'isReadOnlyRoleOrProfileName', 'getReadOnlyConstrainedProfiles', 'sha256Hex',
    'VALID_MODES', 'VALID_TIERS', 'DANGEROUS_KEYS',
  ]) {
    assert.ok(mod[name] !== undefined, `public export missing: ${name}`);
  }

  // Non-numeric guards are unchanged: dangerous keys, duplicate keys, unpaired
  // surrogates and invalid syntax keep their original error codes.
  const guardCases = [
    ['{bad json', 'INVALID_JSON'],
    ['[1,]', 'INVALID_JSON'],
    ['{"__proto__":1}', 'DANGEROUS_KEY'],
    ['{"constructor":1}', 'DANGEROUS_KEY'],
    ['{"prototype":1}', 'DANGEROUS_KEY'],
    ['{"a":1,"a":2}', 'LOSSY_INPUT'],
    ['{"a":"\\uD800"}', 'LOSSY_INPUT'],
    ['{"a":"\\uDC00"}', 'LOSSY_INPUT'],
    ['{"a":01}', 'INVALID_JSON'],
  ];
  for (const [payload, code] of guardCases) {
    assert.throws(
      () => mod.parseModelsConfigStrict(payload),
      (err) => err instanceof mod.ModelsRoutingError && err.code === code,
      `guard changed for ${payload}`,
    );
  }

  // Behaviorally red on the frozen baseline: the old 42-character literal is
  // now accepted by the canonical-shortest-roundtrip branch and kept verbatim.
  const legacy = '9007199254740993000000000000000000000000.0';
  const payload = rc02PayloadWith(legacy);
  const parsed = mod.parseModelsConfigStrict(payload);
  assert.equal(Object.is(parsed.raw['x-custom-top']['numProbe'], Number(legacy)), true);
  const preview = mod.previewRouteChange(payload, { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
  assert.equal(preview.ok, true, `legacy literal must be accepted: ${preview.message ?? ''}`);
  assert.equal(preview.nextText.includes(`"numProbe": ${legacy},`), true, 'legacy literal must be byte-preserved');

  // Diagnostics must not claim precision loss for a value that is actually
  // rejected only because it is outside both acceptance branches.
  const rejected = '9007199254740993000000000000000000000001.0';
  assert.throws(
    () => mod.parseModelsConfigStrict(rc02PayloadWith(rejected)),
    (err) => {
      assert.equal(err.code, 'LOSSY_INPUT');
      assert.equal(/loses decimal precision|exceeds IEEE-754 decimal precision/.test(err.message), false);
      assert.match(err.message, /neither a canonical IEEE-754 round-trip nor an exact binary64 value/);
      return true;
    },
  );

  // No new I/O surface: routing.js still imports only node:crypto.
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'routing.js'), 'utf8');
  assert.match(src, /^import crypto from 'node:crypto';/);
  assert.equal(/node:fs|from 'fs'|require\(|\bfetch\s*\(/.test(src), false);
});

test('RC02 C2: A-or-B acceptance domain verified by an independent BigInt oracle (three-line comparison, full matrix)', async () => {
  const mod = await import('../src/routing.js');
  const aOnly = ['9007199254740993000000000000000000000000.0'];
  const bOnly = ['9007199254740993057810092162800527867904'];
  const doubleNegative = ['9007199254740993000000000000000000000001.0'];

  // Explicit three-row independent comparison for the same real Number.
  assert.equal(rc02OracleAccept(aOnly[0]), true);
  assert.equal(rc02OracleExact(Number(aOnly[0]), rc02Canonical(aOnly[0])), false, 'legacy token is A-only');
  assert.equal(rc02OracleAccept(bOnly[0]), true);
  assert.equal(rc02OracleExact(Number(bOnly[0]), rc02Canonical(bOnly[0])), true, 'exact token is B-only');
  assert.equal(rc02OracleAccept(doubleNegative[0]), false, 'last-digit-1 token is double-negative');
  assert.equal(rc02OracleExact(Number(doubleNegative[0]), rc02Canonical(doubleNegative[0])), false);

  const accepted = [
    // previously accepted canonical / shortest-roundtrip forms
    '0e5', '0.0e10', '-0e5', '-0', '1.0', '1e2', '1.5', '0.3', '1e300', '5e-324',
    '9007199254740992.0', '9007199254740992', '9007199254740994.0', '1e23',
    '1.5e20', '600000.0', '9e5', '1.0000000000000002',
    // 2^60 / 2^64 / 2^100, same-rounding neighbours, signed and long forms
    '1152921504606846976', '1152921504606846976.0', '1152921504606847000',
    '-1152921504606846976', '18446744073709551616', '18446744073709551616.0',
    '18446744073709552000', '1267650600228229401496703205376',
    '1267650600228229401496703205376.0', '99999999999999991611392',
    // normal / subnormal boundaries, max finite, exact decimal expansions
    '1.7976931348623157e308', '1.7976931348623157e+308', '2.2250738585072014e-308',
    '0.299999999999999988897769753748434595763683319091796875',
    '1.0000000000000002220446049250313080847263336181640625',
    ...aOnly, ...bOnly,
    rc02ExactDecimalString(Number.MAX_VALUE),
    rc02ExactDecimalString(Number.MIN_VALUE),
    rc02ExactDecimalString(2.2250738585072014e-308),
  ];
  const rejected = [
    ...doubleNegative, '1.0000000000000001', '9007199254740993', '9007199254740993.0',
    '1e-400', '1e400', '-1e400', '-1e-400', '1.00000000000000011',
    '9007199254740993000000000000000000000002',
  ];

  for (const lit of accepted) {
    const oracle = rc02OracleAccept(lit);
    assert.equal(oracle, true, `oracle must accept ${lit.slice(0, 48)}`);
    const parsed = mod.parseModelsConfigStrict(rc02PayloadWith(lit));
    assert.equal(Object.is(parsed.raw['x-custom-top']['numProbe'], Number(lit)), true, `value mismatch for ${lit.slice(0, 48)}`);
    const res = mod.previewRouteChange(rc02PayloadWith(lit), { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    assert.equal(res.ok, true, `preview must accept ${lit.slice(0, 48)}: ${res.message ?? ''}`);
    assert.equal(res.nextText.includes(`"numProbe": ${lit},`), true, `token not preserved: ${lit.slice(0, 48)}`);
  }
  for (const lit of rejected) {
    assert.equal(rc02OracleAccept(lit), false, `oracle must reject ${lit.slice(0, 48)}`);
    assert.throws(
      () => mod.parseModelsConfigStrict(rc02PayloadWith(lit)),
      (err) => err instanceof mod.ModelsRoutingError && err.code === 'LOSSY_INPUT',
      `expected LOSSY_INPUT for ${lit.slice(0, 48)}`,
    );
    const res = mod.previewRouteChange(rc02PayloadWith(lit), { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'LOSSY_INPUT');
  }
});

test('RC02 C3: preview preserves accepted numeric bytes (inside/outside target, mixed EOL, insert/delete/no-op) and rejects before issuance', async () => {
  const crypto = await import('node:crypto');
  const mod = await import('../src/routing.js');
  const tokens = [
    '9007199254740993000000000000000000000000.0',
    '9007199254740993057810092162800527867904',
    '1152921504606846976', '-0e5', '0.3', '5e-324',
  ];
  const req = { target: 'builder', prefer: ['gamma-fast', 'alpha-high'], mode: 'fixed' };
  for (const lit of tokens) {
    const payload = rc02PayloadWith(lit)
      .replace('"x-profile-tag": "keep-builder"', `"x-profile-tag": "keep-builder",\n      "x-num": ${lit}`);
    const res = mod.previewRouteChange(payload, req);
    assert.equal(res.ok, true, `preview failed for ${lit.slice(0, 40)}: ${res.message ?? ''}`);
    assert.equal(res.nextText.includes(`"numProbe": ${lit},`), true, 'outside-target token changed');
    assert.equal(res.nextText.includes(`"x-num": ${lit}`), true, 'inside-target token changed');
    assert.equal(Buffer.from(res.nextText, 'utf8').toString('utf8'), res.nextText, 'UTF-8 round-trip failed');
    const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
    assert.equal(res.beforeHash, hash(payload));
    assert.equal(res.afterHash, hash(res.nextText));
    assert.notEqual(res.beforeHash, res.afterHash);
    assert.equal(res.diff.isNoOp, false);
    assert.equal(res.diff.afterMode, 'fixed');
    const reparsed = JSON.parse(res.nextText);
    assert.equal(Object.is(reparsed['x-custom-top']['numProbe'], Number(lit)), true);
    assert.equal(Object.is(reparsed.profiles.builder['x-num'], Number(lit)), true);
    mod.parseModelsConfigStrict(res.nextText);

    // Mixed EOL: CRLF file must keep the numeric token and its EOLs verbatim.
    const crlf = payload.split('\n').join('\r\n');
    const crlfRes = mod.previewRouteChange(crlf, req);
    assert.equal(crlfRes.ok, true);
    assert.equal(crlfRes.nextText.includes(`"env": "synthetic-isolated",\r\n    "numProbe": ${lit},\r\n`), true);
    assert.equal(crlfRes.nextText.includes('\r\n'), true);
    mod.parseModelsConfigStrict(crlfRes.nextText);
  }

  // Insert / delete / modify are unchanged and never touch numeric tokens.
  const bsOld = [
    '    "builder-strong": {',
    '      "prefer": ["alpha-high", "beta-std"],',
    '      "note": "Synthetic builder-strong fixed pool"',
    '    },',
  ].join('\n');
  const bsWithNum = rc02PayloadWith('1.0000000000000002').replace(bsOld, bsOld.replace('"prefer"', '"n": 1.0000000000000002,\n      "prefer"'));
  const inserted = mod.previewRouteChange(bsWithNum, { target: 'builder-strong', prefer: ['beta-std', 'alpha-high'], mode: 'adaptive' });
  assert.equal(inserted.ok, true);
  assert.equal(inserted.nextText.includes('"n": 1.0000000000000002,'), true);
  const deleted = mod.previewRouteChange(bsWithNum, { target: 'builder-strong', prefer: ['beta-std'], mode: 'fixed' });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.nextText.includes('"n": 1.0000000000000002,'), true);

  // No-op produces the exact original bytes and identical hashes.
  const noopReq = { target: 'builder', prefer: ['alpha-high', 'beta-std', 'gamma-fast'], mode: 'weighted' };
  const noop = mod.previewRouteChange(fixtureRaw, noopReq);
  assert.equal(noop.ok, true);
  assert.equal(noop.diff.isNoOp, true);
  assert.equal(noop.nextText, fixtureRaw);
  assert.equal(noop.beforeHash, noop.afterHash);

  // Rejection happens before token issuance: no candidate, no nextText.
  for (const lit of ['9007199254740993000000000000000000000001.0', '9007199254740993', '1e-400', '1e400']) {
    const res = mod.previewRouteChange(rc02PayloadWith(lit), { target: 'builder', prefer: ['beta-std'], mode: 'fixed' });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'LOSSY_INPUT');
    assert.equal('nextText' in res, false);
    assert.equal('afterHash' in res, false);
  }

  // Static service consumption: service gates token issuance on preview.ok.
  const serviceSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'service.js'), 'utf8');
  assert.match(serviceSrc, /previewRouteChange/);
  assert.match(serviceSrc, /const preview = previewRouteChange\([\s\S]{0,200}?if \(!preview\.ok\)/);
});

test('RC02 C4: bounded exact-check survives hostile long digits, extreme exponents, malformed JSON and proves its caps', async () => {
  const hostile = [
    '1'.repeat(500000),
    '0.' + '0'.repeat(199998) + '1',
    '1e999999999',
    '1e-999999999',
    '0.' + '0'.repeat(200000) + '1' + '0'.repeat(200000),
    '9'.repeat(500000) + '.0',
  ];
  for (const lit of hostile) {
    const t0 = performance.now();
    assert.throws(
      () => parseModelsConfigStrict(rc02PayloadWith(lit)),
      (err) => {
        assert.equal(err instanceof ModelsRoutingError, true, 'must be ModelsRoutingError, not TypeError');
        assert.ok(err.code === 'LOSSY_INPUT' || err.code === 'INVALID_JSON', `unexpected code ${err.code}`);
        return true;
      },
      `hostile token of length ${lit.length} did not fail closed`,
    );
    assert.ok(performance.now() - t0 < 8000, `hostile token of length ${lit.length} took too long`);
  }

  const malformed = '{"schemaVersion":1,"executors":{"e":{"command":["x"]}},"models":{"m":{"executor":"e","model":"x"}},"profiles":{"p":{"prefer":["m"]}},"x":1' + '0'.repeat(500000);
  const tMalformed = performance.now();
  assert.throws(
    () => parseModelsConfigStrict(malformed),
    (err) => {
      assert.equal(err instanceof ModelsRoutingError, true);
      assert.ok(err.code === 'INVALID_JSON' || err.code === 'LOSSY_INPUT', `unexpected code ${err.code}`);
      return true;
    },
  );
  assert.ok(performance.now() - tMalformed < 8000);

  // Cap proof: for every boundary value and a deterministic sample of finite
  // doubles, the exact decimal expansion stays within dExp in [-1074, 308]
  // and significand length <= 1383, and the independent oracle accepts it.
  const samples = [
    Number.MAX_VALUE, Number.MIN_VALUE, 2.2250738585072014e-308,
    5e-324, 1, 0.3, 9007199254740992, 1e300, 1e-300, -0.3, -Number.MAX_VALUE,
  ];
  let seed = 0x12345678;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = 0; i < 300; i += 1) {
    const n = (next() * 2 - 1) * (10 ** (Math.floor(next() * 620) - 310));
    if (Number.isFinite(n) && n !== 0) samples.push(n);
  }
  let checked = 0;
  for (const n of samples) {
    const dec = rc02ExactDecimalString(n);
    const cp = rc02Canonical(dec);
    const dExp = cp.exp10 - (cp.sig.length - 1);
    assert.ok(dExp >= -1074 && dExp <= 308, `dExp out of bound: ${dExp}`);
    assert.ok(cp.sig.length <= 1383, `significand too long: ${cp.sig.length}`);
    assert.equal(rc02OracleAccept(dec), true, `exact decimal must be accepted: ${dec.slice(0, 40)}`);
    checked += 1;
  }
  assert.ok(checked >= 300);
});

// PF-ROUTE-CONFIG-02-REWORK-01 · AUD-F1: append-only worst-case regression.
// The F1 self-tests never exercised "long zero run followed by a nonzero
// digit" at the end of replace(/0+$/,''), which is quadratic on that shape.
// This case is RED on F1 source solely because of the 8000 ms timing bound;
// its semantic verdict (LOSSY_INPUT) is identical on both sources. Scales are
// measured individually and the worst case is asserted on its own, never via
// an average.
test('RC02 RW01 C4: worst-case trailing-zero strip — "1."+200000 zeros+"1" rejects LOSSY_INPUT under 8000 ms', () => {
  const scales = [1000, 10000, 200000];
  const timings = [];
  for (const zeros of scales) {
    const lit = `1.${'0'.repeat(zeros)}1`;
    const payload = rc02PayloadWith(lit);
    const t0 = performance.now();
    assert.throws(
      () => parseModelsConfigStrict(payload),
      (err) => {
        assert.equal(err instanceof ModelsRoutingError, true, 'must be ModelsRoutingError, not TypeError');
        assert.equal(err.code, 'LOSSY_INPUT', `unexpected code ${err.code}`);
        return true;
      },
      `scale ${zeros}: expected LOSSY_INPUT`,
    );
    const elapsed = performance.now() - t0;
    timings.push({ zeros, elapsedMs: Number(elapsed.toFixed(3)) });
    assert.ok(elapsed < 8000, `scale ${zeros} parse took ${elapsed.toFixed(1)} ms (must be < 8000 ms)`);
  }
  assert.equal(timings.length, scales.length);
  assert.equal(timings[timings.length - 1].zeros, 200000);
});
