/**
 * PF-EFF-03: the one exported path-declaration matcher shared by check-return rules
 * (src/core/rules.ts) and delivery commit scope checks (src/core/delivery.ts).
 *
 * Supported forms are exactly: an exact path, a `<dir>` + double-star suffix, a
 * `<dir>` + single-star suffix and a trailing star (not crossing `/`). Anything
 * else — middle wildcards like `tool*.ts`, `sql/*_validation_trials.sql`,
 * `src/*.ts`, an embedded double-star segment, a bare double-star, or a question
 * mark — is an unsupported declaration and must be rejected with the offending
 * declaration named, never matched silently.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UnsupportedPathDeclarationError,
  classifyPathDeclaration,
  findUnsupportedPathDeclarations,
  matchPathDeclaration,
  matchesAny,
  normalizePath,
} from '../src/core/glob.ts';

test('exact declarations match only the identical normalized path', () => {
  assert.equal(classifyPathDeclaration('package.json'), 'exact');
  assert.equal(matchPathDeclaration('package.json', 'package.json'), true);
  assert.equal(matchPathDeclaration('package.json', './package.json'), true);
  assert.equal(matchPathDeclaration('package.json', 'sub/package.json'), false);
  assert.equal(matchPathDeclaration('package.json', 'package.jsonx'), false);
  assert.equal(matchPathDeclaration('src/core/glob.ts', 'src/core/glob.ts'), true);
  assert.equal(matchPathDeclaration('src/core/glob.ts', 'src/core/globx.ts'), false);
});

test('<dir>/** covers the directory itself and every path below it', () => {
  assert.equal(classifyPathDeclaration('src/**'), 'recursive');
  assert.equal(matchPathDeclaration('src/**', 'src'), true);
  assert.equal(matchPathDeclaration('src/**', 'src/cli.ts'), true);
  assert.equal(matchPathDeclaration('src/**', 'src/core/x.ts'), true);
  assert.equal(matchPathDeclaration('src/**', 'srcx/a.ts'), false);
  assert.equal(matchPathDeclaration('src/**', 'other/src/a.ts'), false);
});

test('<dir>/* matches direct children only', () => {
  assert.equal(classifyPathDeclaration('src/*'), 'children');
  assert.equal(matchPathDeclaration('src/*', 'src/cli.ts'), true);
  assert.equal(matchPathDeclaration('src/*', 'src/core/x.ts'), false);
  assert.equal(matchPathDeclaration('src/*', 'src'), false);
});

test('suffix * stays inside one path segment', () => {
  assert.equal(classifyPathDeclaration('src/config*'), 'suffix');
  assert.equal(matchPathDeclaration('src/config*', 'src/config.ts'), true);
  assert.equal(matchPathDeclaration('src/config*', 'src/configX.ts'), true);
  assert.equal(matchPathDeclaration('src/config*', 'src/config/deep.ts'), false);
  assert.equal(matchPathDeclaration('src/config*', 'src/other.ts'), false);
  assert.equal(matchPathDeclaration('*', 'README.md'), true);
  assert.equal(matchPathDeclaration('*', 'src/README.md'), false);
});

test('normalization is applied to both sides before matching', () => {
  assert.equal(matchPathDeclaration('./src//core/**', 'src/core/glob.ts'), true);
  assert.equal(matchPathDeclaration('src/core/**', '.\\src\\core\\glob.ts'), true);
  assert.equal(normalizePath('./src/../src/cli.ts'), 'src/cli.ts');
});

test('R5A regression: tool*.ts is an unsupported middle wildcard, named in the error', () => {
  assert.equal(classifyPathDeclaration('tool*.ts'), 'unsupported');
  assert.deepEqual(findUnsupportedPathDeclarations(['tool*.ts']), ['tool*.ts']);
  assert.throws(
    () => matchPathDeclaration('tool*.ts', 'toolfoo.ts'),
    (error: unknown) =>
      error instanceof UnsupportedPathDeclarationError && error.message.includes('tool*.ts'),
  );
});

test('R3 regression: sql/*_validation_trials.sql is unsupported, not a suffix match', () => {
  assert.equal(classifyPathDeclaration('sql/*_validation_trials.sql'), 'unsupported');
  assert.throws(
    () => matchPathDeclaration('sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql'),
    (error: unknown) =>
      error instanceof UnsupportedPathDeclarationError &&
      error.message.includes('sql/*_validation_trials.sql'),
  );
});

test('other unsupported forms are rejected, not matched: middle **, ?, bare **, nested star', () => {
  for (const declaration of [
    'src/*.ts',
    'tests/**/x.ts',
    'src/?.ts',
    '**',
    'src/**/*',
    'docs/engineering/tasks/*.task.json',
  ]) {
    assert.equal(classifyPathDeclaration(declaration), 'unsupported', declaration);
    assert.throws(() => matchPathDeclaration(declaration, 'anything'), UnsupportedPathDeclarationError, declaration);
  }
  assert.equal(classifyPathDeclaration('sql/**'), 'recursive');
});

test('matchesAny delegates to the single matcher and rejects the first unsupported declaration', () => {
  assert.equal(matchesAny(['a.md', 'src/**'], 'src/core/x.ts'), true);
  assert.equal(matchesAny(['a.md'], 'b.md'), false);
  assert.throws(() => matchesAny(['src/**', 'tool*.ts'], 'toolfoo.ts'), UnsupportedPathDeclarationError);
});

test('findUnsupportedPathDeclarations lists every offending declaration verbatim', () => {
  assert.deepEqual(
    findUnsupportedPathDeclarations(['src/**', 'tool*.ts', 'sql/*_validation_trials.sql', 'ok.ts']),
    ['tool*.ts', 'sql/*_validation_trials.sql'],
  );
});
