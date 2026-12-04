import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyDeliveryCommit } from '../src/core/delivery.ts';
import { checkChangedPaths } from '../src/core/rules.ts';
import { parseReceipt } from '../src/core/receipt.ts';
import type { TaskPackageCommon } from '../src/core/task-package.ts';

const RECEIPT_BODY = 'receipt body\n';

/** Rules-side (CR-04) verdict for one declaration/path pair. */
function rulesVerdict(declaration: string, path: string): 'covered' | 'outside' | 'rejected' {
  const task = {
    id: 'T-SHARED',
    criteria: [],
    allowedPaths: ['receipt.md', declaration],
    forbiddenPaths: [],
    reviewer: 'r',
  } satisfies TaskPackageCommon;
  const text = `---
title: t
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: o
last_verified: 2026-12-04
verified_against: head
---

# t

## 变更文件

- \`${path}\`
`;
  const findings = checkChangedPaths({
    task,
    receipt: parseReceipt(text),
    receiptPath: 'receipt.md',
    fileFact: () => ({ state: 'ok', lineCount: 1 }),
  });
  if (findings.some((finding) => finding.message.includes('unsupported path declaration'))) {
    return 'rejected';
  }
  return findings.length === 0 ? 'covered' : 'outside';
}

function git(repo: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function repository(): { dir: string; base: string } {
  const dir = mkdtempSync(join(tmpdir(), 'flow-delivery-'));
  git(dir, 'init', '--quiet');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'config', 'user.email', 'test@example.invalid');
  writeFileSync(join(dir, 'baseline.txt'), 'baseline\n');
  git(dir, 'add', 'baseline.txt');
  git(dir, 'commit', '--quiet', '-m', 'baseline');
  return { dir, base: git(dir, 'rev-parse', 'HEAD') };
}

function verify(
  dir: string,
  baseSha: string,
  receiptText: string,
  allowedPaths: string[] = ['receipt.md'],
  forbiddenPaths: string[] = [],
) {
  return verifyDeliveryCommit({
    repo: dir,
    baseSha,
    receiptPath: 'receipt.md',
    receiptAbsolute: join(dir, 'receipt.md'),
    receiptText,
    allowedPaths,
    forbiddenPaths,
  });
}

test('delivery commit requires a new descendant and accepts only the exact committed receipt bytes', () => {
  const { dir, base } = repository();
  const missing = verify(dir, base, 'receipt\n');
  assert.equal(missing.failure, 'missing_commit');

  const receipt = 'receipt body\n';
  writeFileSync(join(dir, 'receipt.md'), receipt);
  git(dir, 'add', 'receipt.md');
  git(dir, 'commit', '--quiet', '-m', 'delivery receipt');

  assert.equal(verify(dir, base, receipt).ok, true);
  for (const mismatch of ['receipt body\n ', 'receipt body\n\n']) {
    const result = verify(dir, base, mismatch);
    assert.equal(result.ok, false);
    assert.equal(result.failure, 'invalid_commit');
    assert.match(result.message, /blob differs/);
  }
});

test('delivery commit rejects an unrelated HEAD as invalid_commit', () => {
  const { dir, base } = repository();
  git(dir, 'checkout', '--quiet', '--orphan', 'unrelated');
  git(dir, 'rm', '--quiet', '--force', 'baseline.txt');
  const receipt = 'receipt body\n';
  writeFileSync(join(dir, 'receipt.md'), receipt);
  git(dir, 'add', 'receipt.md');
  git(dir, 'commit', '--quiet', '-m', 'unrelated delivery');

  const result = verify(dir, base, receipt);
  assert.equal(result.ok, false);
  assert.equal(result.failure, 'invalid_commit');
  assert.match(result.message, /not an ancestor/);
});

test('delivery commit rejects changed paths outside allowed_paths', () => {
  const { dir, base } = repository();
  const receipt = 'receipt body\n';
  writeFileSync(join(dir, 'receipt.md'), receipt);
  writeFileSync(join(dir, 'unexpected.txt'), 'outside allowed paths\n');
  git(dir, 'add', 'receipt.md', 'unexpected.txt');
  git(dir, 'commit', '--quiet', '-m', 'extra path');

  const result = verify(dir, base, receipt);
  assert.equal(result.ok, false);
  assert.equal(result.failure, 'invalid_commit');
  assert.match(result.message, /extra path outside allowed_paths/);
});

test('delivery commit accepts non-ASCII receipt paths without git octal quoting', () => {
  const { dir, base } = repository();
  const receiptName = '交付-LFN-01.md';
  const receipt = 'receipt body\n';
  writeFileSync(join(dir, receiptName), receipt);
  git(dir, 'add', receiptName);
  git(dir, 'commit', '--quiet', '-m', 'non-ascii receipt');

  const result = verifyDeliveryCommit({
    repo: dir,
    baseSha: base,
    receiptPath: receiptName,
    receiptAbsolute: join(dir, receiptName),
    receiptText: receipt,
    allowedPaths: [receiptName],
    forbiddenPaths: [],
  });
  assert.equal(result.ok, true, result.message);
});

test('delivery commit rejects changed paths that are explicitly forbidden', () => {
  const { dir, base } = repository();
  const receipt = 'receipt body\n';
  writeFileSync(join(dir, 'receipt.md'), receipt);
  writeFileSync(join(dir, 'blocked.txt'), 'forbidden path\n');
  git(dir, 'add', 'receipt.md', 'blocked.txt');
  git(dir, 'commit', '--quiet', '-m', 'forbidden path');

  const result = verify(dir, base, receipt, ['receipt.md', 'blocked.txt'], ['blocked.txt']);
  assert.equal(result.ok, false);
  assert.equal(result.failure, 'invalid_commit');
  assert.match(result.message, /forbidden path: blocked\.txt/);
});

/** Commit the receipt plus one changed file, then run the delivery scope check. */
function deliveryVerdict(declaration: string, changedFile: string): 'covered' | 'outside' | 'rejected' {
  const { dir, base } = repository();
  writeFileSync(join(dir, 'receipt.md'), RECEIPT_BODY);
  if (changedFile.includes('/')) {
    mkdirSync(join(dir, changedFile.split('/').slice(0, -1).join('/')), { recursive: true });
  }
  writeFileSync(join(dir, changedFile), 'x\n');
  git(dir, 'add', 'receipt.md', changedFile);
  git(dir, 'commit', '--quiet', '-m', 'scope case');

  const result = verify(dir, base, RECEIPT_BODY, ['receipt.md', declaration]);
  if (!result.ok && result.message.includes('unsupported path declaration')) return 'rejected';
  return result.ok ? 'covered' : 'outside';
}

test('R5A regression: tool*.ts is rejected before commit matching and names the declaration', () => {
  const { dir, base } = repository();
  writeFileSync(join(dir, 'receipt.md'), RECEIPT_BODY);
  writeFileSync(join(dir, 'toolfoo.ts'), 'x\n');
  git(dir, 'add', 'receipt.md', 'toolfoo.ts');
  git(dir, 'commit', '--quiet', '-m', 'R5A shape');

  const result = verify(dir, base, RECEIPT_BODY, ['receipt.md', 'tool*.ts']);
  assert.equal(result.ok, false);
  assert.match(result.message, /unsupported path declaration/);
  assert.match(result.message, /tool\*\.ts/);
});

test('R3 regression: sql/*_validation_trials.sql is rejected, not silently exact-matched', () => {
  const { dir, base } = repository();
  writeFileSync(join(dir, 'receipt.md'), RECEIPT_BODY);
  mkdirSync(join(dir, 'sql'), { recursive: true });
  writeFileSync(join(dir, 'sql', 'foo_validation_trials.sql'), 'x\n');
  git(dir, 'add', 'receipt.md', 'sql/foo_validation_trials.sql');
  git(dir, 'commit', '--quiet', '-m', 'R3 shape');

  const result = verify(dir, base, RECEIPT_BODY, ['receipt.md', 'sql/*_validation_trials.sql']);
  assert.equal(result.ok, false);
  assert.match(result.message, /unsupported path declaration/);
  assert.match(result.message, /sql\/\*_validation_trials\.sql/);
});

test('delivery commit accepts the supported forms exact, dir/** and suffix *', () => {
  assert.equal(deliveryVerdict('a/b/c.ts', 'a/b/c.ts'), 'covered');
  assert.equal(deliveryVerdict('src/**', 'src/core/deep.ts'), 'covered');
  assert.equal(deliveryVerdict('src/config*', 'src/configX.ts'), 'covered');
  assert.equal(deliveryVerdict('src/*', 'src/cli.ts'), 'covered');
  assert.equal(deliveryVerdict('src/*', 'src/core/deep.ts'), 'outside');
  assert.equal(deliveryVerdict('src/config*', 'src/config/deep.ts'), 'outside');
  assert.equal(deliveryVerdict('a/b/c.ts', 'a/b/d.ts'), 'outside');
});

test('C3 cross-entry consistency: one declaration yields the same verdict in rules and delivery', () => {
  const cases: Array<[string, string, 'covered' | 'outside' | 'rejected']> = [
    ['a/b/c.ts', 'a/b/c.ts', 'covered'],
    ['a/b/c.ts', 'a/b/other.ts', 'outside'],
    ['src/**', 'src/core/deep.ts', 'covered'],
    ['src/*', 'src/cli.ts', 'covered'],
    ['src/*', 'src/core/deep.ts', 'outside'],
    ['src/config*', 'src/configX.ts', 'covered'],
    ['src/config*', 'src/config/deep.ts', 'outside'],
    ['tool*.ts', 'toolfoo.ts', 'rejected'],
    ['sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql', 'rejected'],
  ];
  for (const [declaration, path, expected] of cases) {
    assert.equal(rulesVerdict(declaration, path), expected, `rules side ${declaration} vs ${path}`);
    assert.equal(deliveryVerdict(declaration, path), expected, `delivery side ${declaration} vs ${path}`);
  }
});
