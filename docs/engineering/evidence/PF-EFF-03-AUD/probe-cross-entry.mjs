// PF-EFF-03-AUD independent cross-entry probe (auditor-written table; not the builder's 9 rows).
// Entries: rules CR-04 (checkChangedPaths), rules CR-12 (checkActualDiff), delivery (verifyDeliveryCommit).
// Run: node docs/engineering/evidence/PF-EFF-03-AUD/probe-cross-entry.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { verifyDeliveryCommit } from '../../../../src/core/delivery.ts';
import { checkChangedPaths, checkActualDiff } from '../../../../src/core/rules.ts';
import { parseReceipt } from '../../../../src/core/receipt.ts';

const FRONT = `---
title: t
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: o
last_verified: 2026-12-04
verified_against: head
---

# t

`;
const receiptWith = (lines) => parseReceipt(FRONT + '## 变更文件\n\n' + lines.map((p) => `- \`${p}\``).join('\n') + '\n');
const taskWith = (allowed) => ({ id: 'T-AUD', criteria: [], allowedPaths: allowed, forbiddenPaths: [], reviewer: 'r' });
const ctx = (task, receipt, actual) => ({
  task, receipt, receiptPath: 'receipt.md', fileFact: () => ({ state: 'ok', lineCount: 1 }),
  ...(actual === undefined ? {} : { actualChangedPaths: actual }),
});
const verdict = (findings) => {
  if (findings.some((f) => f.severity === 'error' && f.message.includes('unsupported path declaration'))) return 'rejected';
  return findings.some((f) => f.severity === 'error') ? 'outside' : 'covered';
};
const rulesCR04 = (declaration, path) => verdict(checkChangedPaths(ctx(taskWith([declaration]), receiptWith([path]))));
const rulesCR12 = (declaration, path) => verdict(checkActualDiff(ctx(taskWith(['receipt.md']), receiptWith([declaration]), [path])));

function git(repo, ...args) {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
}
function deliveryVerdict(declaration, changedFile) {
  const dir = mkdtempSync(join(tmpdir(), 'pf-eff-03-aud-x-'));
  try {
    git(dir, 'init', '--quiet');
    git(dir, 'config', 'user.name', 'Auditor');
    git(dir, 'config', 'user.email', 'auditor@example.invalid');
    writeFileSync(join(dir, 'baseline.txt'), 'baseline\n');
    git(dir, 'add', 'baseline.txt');
    git(dir, 'commit', '--quiet', '-m', 'baseline');
    const base = git(dir, 'rev-parse', 'HEAD');
    const body = 'receipt body\n';
    writeFileSync(join(dir, 'receipt.md'), body);
    if (changedFile.includes('/')) mkdirSync(join(dir, changedFile.split('/').slice(0, -1).join('/')), { recursive: true });
    writeFileSync(join(dir, changedFile), 'x\n');
    git(dir, 'add', 'receipt.md', changedFile);
    git(dir, 'commit', '--quiet', '-m', 'scope case');
    const result = verifyDeliveryCommit({
      repo: dir, baseSha: base, receiptPath: 'receipt.md', receiptAbsolute: join(dir, 'receipt.md'),
      receiptText: body, allowedPaths: ['receipt.md', declaration], forbiddenPaths: [],
    });
    if (!result.ok && result.message.includes('unsupported path declaration')) return 'rejected';
    return result.ok ? 'covered' : 'outside';
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Auditor's own table: fresh exact path, accepted glob, children/suffix boundaries, R5A, R3, extra unsupported forms.
const cases = [
  ['src/core/findings.ts', 'src/core/findings.ts', 'covered'],
  ['src/core/findings.ts', 'src/core/rules.ts', 'outside'],
  ['docs/engineering/evidence/PF-EFF-03-AUD/**', 'docs/engineering/evidence/PF-EFF-03-AUD/C2.md', 'covered'],
  ['docs/engineering/evidence/PF-EFF-03-AUD/**', 'docs/engineering/evidence/PF-EFF-03/C2.md', 'outside'],
  ['src/**', 'src', 'covered'],
  ['tests/*', 'tests/glob.test.ts', 'covered'],
  ['tests/*', 'tests/fixtures/a.ts', 'outside'],
  ['tests/*', 'tests', 'outside'],
  ['src/core/glob*', 'src/core/glob.ts', 'covered'],
  ['src/core/glob*', 'src/core/glob/deep.ts', 'outside'],
  ['src/core/glob*', 'src/other/glob.ts', 'outside'],
  ['*', 'README.md', 'covered'],
  ['*', 'src/README.md', 'outside'],
  ['tool*.ts', 'toolfoo.ts', 'rejected'],
  ['sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql', 'rejected'],
  ['src/*.ts', 'src/cli.ts', 'rejected'],
  ['**', 'anything.ts', 'rejected'],
];
console.log('| declaration | path | expected | rules CR-04 | rules CR-12 | delivery |');
console.log('|---|---|---|---|---|---|');
let mismatches = 0;
for (const [declaration, path, expected] of cases) {
  const a = rulesCR04(declaration, path);
  const b = rulesCR12(declaration, path);
  const c = deliveryVerdict(declaration, path);
  const agree = a === expected && b === expected && c === expected;
  if (!agree) mismatches += 1;
  console.log(`| \`${declaration}\` | \`${path}\` | ${expected} | ${a} | ${b} | ${c} |${agree ? '' : '  <-- MISMATCH'}`);
}
assert.equal(mismatches, 0, `${mismatches} cross-entry mismatches`);
console.log(`cross-entry table: ${cases.length} rows x 3 entries, 0 mismatches`);

// --- Preflight ordering: rejection must happen before ANY git command ---
const FAKEBIN = '/tmp/pf-eff-03-aud-20261204/fakebin';
const GITLOG = '/tmp/pf-eff-03-aud-20261204/git-calls.log';
const realPath = process.env.PATH;
const gitCalls = () => { try { return execFileSync('cat', [GITLOG], { encoding: 'utf8' }); } catch { return ''; } };
rmSync(GITLOG, { force: true });

// 1. delivery with a NON-git repo + unsupported declaration: preflight message, not "Cannot resolve HEAD".
const emptyDir = mkdtempSync(join(tmpdir(), 'pf-eff-03-aud-nongit-'));
const nonGit = verifyDeliveryCommit({
  repo: emptyDir, baseSha: '0'.repeat(40), receiptPath: 'receipt.md', receiptAbsolute: join(emptyDir, 'receipt.md'),
  receiptText: 'x', allowedPaths: ['tool*.ts'], forbiddenPaths: [],
});
assert.equal(nonGit.ok, false);
assert.match(nonGit.message, /Commit scope check not run: unsupported path declaration allowed_paths: `tool\*\.ts`/);
console.log(`PASS delivery preflight on non-git repo: ${nonGit.message}`);

// 2. delivery with fake git (exit 99 + log) + unsupported declaration: no git call at all.
process.env.PATH = `${FAKEBIN}:${realPath}`;
const withFakeGit = verifyDeliveryCommit({
  repo: emptyDir, baseSha: '0'.repeat(40), receiptPath: 'receipt.md', receiptAbsolute: join(emptyDir, 'receipt.md'),
  receiptText: 'x', allowedPaths: ['src/**', 'tool*.ts'], forbiddenPaths: [],
});
assert.equal(withFakeGit.ok, false);
assert.match(withFakeGit.message, /unsupported path declaration/);
assert.equal(gitCalls(), '', 'git must not be called before preflight rejection');
console.log('PASS delivery preflight with intercepting git: 0 git calls, declaration named (also covers matchesAny short-circuit guard: src/** before tool*.ts)');

// 3. contrast: supported declaration reaches git (fake git log non-empty).
rmSync(GITLOG, { force: true });
const supported = verifyDeliveryCommit({
  repo: emptyDir, baseSha: '0'.repeat(40), receiptPath: 'receipt.md', receiptAbsolute: join(emptyDir, 'receipt.md'),
  receiptText: 'x', allowedPaths: ['src/**'], forbiddenPaths: [],
});
assert.equal(supported.ok, false);
assert.notEqual(gitCalls(), '', 'supported declarations must reach git');
console.log(`PASS contrast: supported declaration reaches git (failure=${supported.failure}, message=${supported.message})`);
process.env.PATH = realPath;
rmSync(GITLOG, { force: true });
rmSync(emptyDir, { recursive: true, force: true });

// 4. rules CR-04 preflight also fires when a covering declaration precedes the bad one (short-circuit guard).
const guarded = checkChangedPaths(ctx(taskWith(['src/**', 'tool*.ts']), receiptWith(['src/x.ts'])));
assert.equal(verdict(guarded), 'rejected');
console.log('PASS rules CR-04 preflight rejects tool*.ts even though src/** would cover the declared path');
console.log('probe-cross-entry: ALL PASS');
