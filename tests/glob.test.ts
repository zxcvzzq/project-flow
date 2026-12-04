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
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import {
  UnsupportedPathDeclarationError,
  classifyPathDeclaration,
  findUnsupportedPathDeclarations,
  matchPathDeclaration,
  matchesAny,
  normalizePath,
  unsupportedPathDeclarationsMessage,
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

test('unsupportedPathDeclarationsMessage names every offending declaration verbatim', () => {
  const message = unsupportedPathDeclarationsMessage([
    { where: 'allowed_paths', declaration: 'tool*.ts' },
    { where: 'forbidden_paths', declaration: 'src/*.ts' },
  ]);
  assert.match(message, /allowed_paths: `tool\*\.ts`/);
  assert.match(message, /forbidden_paths: `src\/\*\.ts`/);
});

// ---------------------------------------------------------------------------
// PF-EFF-06 C1/C3 — single-writer static guards.
//
// These tests exist to fail the moment a future change reintroduces a second
// implementation. They scan the production sources directly; if they ever go
// red, the fix is to call the shared helpers, never to loosen the patterns.
// ---------------------------------------------------------------------------

const REPO = fileURLToPath(new URL('..', import.meta.url));

/** Every TypeScript file under src/ with its text. */
function productionSources(): Array<{ path: string; text: string }> {
  const files: Array<{ path: string; text: string }> = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const absolute = join(dir, name);
      if (statSync(absolute).isDirectory()) walk(absolute);
      else if (name.endsWith('.ts')) files.push({ path: absolute.slice(REPO.length), text: readFileSync(absolute, 'utf8') });
    }
  };
  walk(join(REPO, 'src'));
  return files;
}

test('PF-EFF-06 C1 regression: no file outside src/core/glob.ts implements path-declaration matching', () => {
  // A future duplicate matcher would define one of these names, keep the old
  // `pathMatches`/`globToRegExp` tokens alive, or parse a `*` suffix/prefix
  // against a path string outside the single matcher. Every pattern below is
  // checked against production sources only (src/**), comments included: a
  // second implementation hiding in a comment header is still a red flag to fix.
  const banned = [
    /\bpathMatches\b/,
    /\bglobToRegExp\b/,
    /\bfunction\s+(matchPathDeclaration|matchesAny|classifyPathDeclaration|findUnsupportedPathDeclarations|isSupportedPathDeclaration)\s*\(/,
    /\bconst\s+(matchPathDeclaration|matchesAny|classifyPathDeclaration|findUnsupportedPathDeclarations|isSupportedPathDeclaration)\s*=/,
    /\.endsWith\(\s*['"]\/?\*{1,2}['"]\s*\)/,
    /\.split\(\s*['"]\*['"]\s*\)/,
  ];
  for (const file of productionSources()) {
    if (file.path.replace(/\\/g, '/') === 'src/core/glob.ts') continue;
    for (const pattern of banned) {
      assert.ok(
        !pattern.test(file.text),
        `${file.path} re-implements path-declaration matching (pattern ${pattern}); call matchPathDeclaration/matchesAny from src/core/glob.ts instead`,
      );
    }
  }
});

test('PF-EFF-06 C1 wiring: run, dispatch and check-return all consume the single matcher', () => {
  for (const [file, needle] of [
    ['src/commands/run.ts', 'findUnsupportedPathDeclarations'],
    ['src/commands/dispatch.ts', 'findUnsupportedPathDeclarations'],
    ['src/commands/check-return.ts', 'findUnsupportedPathDeclarations'],
  ] as const) {
    const text = readFileSync(join(REPO, file), 'utf8');
    assert.ok(text.includes('../core/glob.ts'), `${file} must import from src/core/glob.ts`);
    assert.ok(text.includes(`${needle}(`), `${file} must call ${needle}() from the single matcher module`);
  }
});

test('PF-EFF-06 C3 wiring: committed-blob sealing lives in src/core/receipt.ts only', () => {
  const sealingNames = ['workingBlobSha', 'committedBlobSha', 'resolveCommitSha', 'readCommittedReceipt', 'isAncestorOrEqual'];
  const receipt = readFileSync(join(REPO, 'src/core/receipt.ts'), 'utf8');
  for (const name of sealingNames) {
    assert.match(receipt, new RegExp(`export function ${name}\\(`), `src/core/receipt.ts must export ${name}`);
  }
  const checkReturn = readFileSync(join(REPO, 'src/commands/check-return.ts'), 'utf8');
  for (const name of [...sealingNames, 'readCommittedCopy', 'gitIsAncestor']) {
    assert.ok(
      !new RegExp(`\\bfunction\\s+${name}\\s*\\(`).test(checkReturn),
      `src/commands/check-return.ts must not define ${name} locally (second parser); import it from src/core/receipt.ts`,
    );
  }
  assert.ok(!/\bconst\s+COMMIT_HEX\s*=\s*\//.test(checkReturn), 'check-return must reuse COMMIT_HEX from src/core/receipt.ts');
  for (const name of sealingNames) {
    assert.ok(checkReturn.includes(`${name}(`), `check-return must call ${name} from src/core/receipt.ts`);
  }
});

// ---------------------------------------------------------------------------
// PF-EFF-06 C1 — end-to-end: `flow dispatch` must refuse an unsupported
// declaration before producing any prompt or writing `--out` (red before the
// preflight existed: exit 0 with a rendered prompt). `run` shares this entry
// point; its own guard is pinned in tests/run.test.ts.
// ---------------------------------------------------------------------------

test('PF-EFF-06 C1: flow dispatch exits 2 naming tool*.ts and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-glob-dispatch-'));
  try {
    const taskPath = join(dir, 'bad-midwildcard.task.json');
    writeFileSync(
      taskPath,
      JSON.stringify({
        id: 'T-GLOB-PREFLIGHT',
        title: 'mid wildcard preflight',
        role: 'builder',
        objective: 'Prove dispatch stops before rendering.',
        criteria: [{ id: 'K1', statement: 'K1' }],
        reviewer: 'lead',
        allowed_paths: ['src/**', 'tool*.ts'],
        forbidden_paths: ['docs/kit/**'],
        experience: { note: 'project ledger: no match; generic library: no match' },
        doc_impact: { note: 'No document updated.' },
      }),
      'utf8',
    );
    const outPath = join(dir, 'prompt.md');
    const result = spawnSync(
      process.execPath,
      [join(REPO, 'src/cli.ts'), 'dispatch', `--task=${taskPath}`, `--out=${outPath}`],
      { encoding: 'utf8', cwd: dir },
    );
    assert.equal(result.status, 2, `${result.stdout}\n${result.stderr}`);
    assert.match(`${result.stdout}${result.stderr}`, /tool\*\.ts/, 'the offending declaration must be named verbatim');
    assert.equal(statSync(outPath, { throwIfNoEntry: false }), undefined, 'a rejected package must not produce an --out file');
    assert.doesNotMatch(result.stderr, /^\s+at\s+/m, 'exit-2 errors carry no stack trace');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
