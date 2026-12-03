import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyDeliveryCommit } from '../src/core/delivery.ts';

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
