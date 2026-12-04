// PF-EFF-03-AUD independent matcher probe (auditor-written, fresh inputs; not the builder's probe).
// Run: node docs/engineering/evidence/PF-EFF-03-AUD/probe-matcher.mjs
import assert from 'node:assert/strict';
import {
  UnsupportedPathDeclarationError,
  classifyPathDeclaration,
  findUnsupportedPathDeclarations,
  matchPathDeclaration,
  matchesAny,
  normalizePath,
} from '../../../../src/core/glob.ts';

let checks = 0;
const ok = (label, fn) => { fn(); checks += 1; console.log(`PASS ${label}`); };

// --- supported forms, fresh paths (V1: fresh exact path + accepted glob) ---
ok('exact: src/core/findings.ts == itself', () => {
  assert.equal(classifyPathDeclaration('src/core/findings.ts'), 'exact');
  assert.equal(matchPathDeclaration('src/core/findings.ts', 'src/core/findings.ts'), true);
  assert.equal(matchPathDeclaration('src/core/findings.ts', './src/core/findings.ts'), true);
  assert.equal(matchPathDeclaration('src/core/findings.ts', 'src/core/findingsx.ts'), false);
  assert.equal(matchPathDeclaration('src/core/findings.ts', 'src/core/sub/findings.ts'), false);
});
ok('recursive: docs/engineering/evidence/PF-EFF-03-AUD/**', () => {
  assert.equal(classifyPathDeclaration('docs/engineering/evidence/PF-EFF-03-AUD/**'), 'recursive');
  assert.equal(matchPathDeclaration('docs/engineering/evidence/PF-EFF-03-AUD/**', 'docs/engineering/evidence/PF-EFF-03-AUD/C1.md'), true);
  assert.equal(matchPathDeclaration('docs/engineering/evidence/PF-EFF-03-AUD/**', 'docs/engineering/evidence/PF-EFF-03-AUD'), true);
  assert.equal(matchPathDeclaration('docs/engineering/evidence/PF-EFF-03-AUD/**', 'docs/engineering/evidence/PF-EFF-03/C1.md'), false);
  assert.equal(matchPathDeclaration('docs/engineering/evidence/PF-EFF-03-AUD/**', 'docs/engineering/evidence/PF-EFF-03-AUDX/a.md'), false);
});
ok('children: tests/* one level only', () => {
  assert.equal(classifyPathDeclaration('tests/*'), 'children');
  assert.equal(matchPathDeclaration('tests/*', 'tests/glob.test.ts'), true);
  assert.equal(matchPathDeclaration('tests/*', 'tests/fixtures/a.ts'), false);
  assert.equal(matchPathDeclaration('tests/*', 'tests'), false);
});
ok('suffix: src/core/glob* stays inside the segment', () => {
  assert.equal(classifyPathDeclaration('src/core/glob*'), 'suffix');
  assert.equal(matchPathDeclaration('src/core/glob*', 'src/core/glob.ts'), true);
  assert.equal(matchPathDeclaration('src/core/glob*', 'src/core/globX.ts'), true);
  assert.equal(matchPathDeclaration('src/core/glob*', 'src/core/glob/deep.ts'), false);
  assert.equal(matchPathDeclaration('src/core/glob*', 'src/other/glob.ts'), false);
  assert.equal(matchPathDeclaration('*', 'README.md'), true);
  assert.equal(matchPathDeclaration('*', 'src/README.md'), false);
});
ok('normalization on both sides', () => {
  assert.equal(matchPathDeclaration('./src//core/**', 'src/core/glob.ts'), true);
  assert.equal(matchPathDeclaration('src/core/**', '.\\src\\core\\glob.ts'), true);
  assert.equal(normalizePath('./src/../src/cli.ts'), 'src/cli.ts');
});

// --- unsupported forms: throw, naming the declaration verbatim (C2, R5A/R3) ---
const unsupported = [
  'tool*.ts',                          // R5A
  'sql/*_validation_trials.sql',       // R3
  'src/*.ts',
  'tests/**/x.ts',
  'src/?.ts',
  '**',
  'src/**/*',
  'docs/engineering/tasks/*.task.json',
];
for (const declaration of unsupported) {
  ok(`unsupported rejected + named: ${declaration}`, () => {
    assert.equal(classifyPathDeclaration(declaration), 'unsupported');
    assert.throws(
      () => matchPathDeclaration(declaration, 'anything.ts'),
      (error) => error instanceof UnsupportedPathDeclarationError && error.message.includes(declaration),
    );
  });
}
ok('R5A pair: tool*.ts vs toolfoo.ts throws (never silently matched)', () => {
  assert.throws(() => matchPathDeclaration('tool*.ts', 'toolfoo.ts'), UnsupportedPathDeclarationError);
});
ok('R3 pair: sql/*_validation_trials.sql vs sql/foo_validation_trials.sql throws', () => {
  assert.throws(() => matchPathDeclaration('sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql'), UnsupportedPathDeclarationError);
});
ok('matchesAny rejects first unsupported when reached', () => {
  assert.equal(matchesAny(['a.md', 'src/**'], 'src/core/x.ts'), true);
  assert.equal(matchesAny(['a.md'], 'b.md'), false);
  assert.throws(() => matchesAny(['src/**', 'tool*.ts'], 'toolfoo.ts'), UnsupportedPathDeclarationError);
});
ok('matchesAny short-circuit nuance: earlier cover returns true before a later bad decl (entries must preflight)', () => {
  // Documented behavior of .some: a covering supported declaration short-circuits.
  // Both production entries preflight with findUnsupportedPathDeclarations, verified in probe-cross-entry.mjs.
  assert.equal(matchesAny(['src/**', 'tool*.ts'], 'src/x.ts'), true);
});
ok('findUnsupportedPathDeclarations verbatim and in order', () => {
  assert.deepEqual(
    findUnsupportedPathDeclarations(['src/**', 'tool*.ts', 'sql/*_validation_trials.sql', 'ok.ts']),
    ['tool*.ts', 'sql/*_validation_trials.sql'],
  );
});
console.log(`probe-matcher: ${checks} checks, all PASS`);
