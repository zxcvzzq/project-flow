// PF-EFF-03 pre-fix divergence probe: rules-side (glob.ts) vs delivery-side (delivery.ts pathMatches).
// Reads-only against the repo source; the git fixture lives outside the repo.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SRC = '/Applications/My_everything/dsh/project-flow-eff-03/src/core';
const { matchGlob } = await import(`${SRC}/glob.ts`);
const { verifyDeliveryCommit } = await import(`${SRC}/delivery.ts`);

console.log('--- rules-side (src/core/glob.ts matchGlob) ---');
console.log('R5A matchGlob("tool*.ts", "toolfoo.ts") =', matchGlob('tool*.ts', 'toolfoo.ts'));
console.log(
  'R3  matchGlob("sql/*_validation_trials.sql", "sql/foo_validation_trials.sql") =',
  matchGlob('sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql'),
);

function git(repo, ...args) {
  return execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function fixture(changedFile) {
  const dir = mkdtempSync(join(tmpdir(), 'pf-eff-03-probe-'));
  git(dir, 'init', '--quiet');
  git(dir, 'config', 'user.name', 'probe');
  git(dir, 'config', 'user.email', 'probe@example.invalid');
  writeFileSync(join(dir, 'baseline.txt'), 'baseline\n');
  git(dir, 'add', 'baseline.txt');
  git(dir, 'commit', '--quiet', '-m', 'baseline');
  const base = git(dir, 'rev-parse', 'HEAD');
  writeFileSync(join(dir, 'receipt.md'), 'receipt body\n');
  if (changedFile.includes('/')) mkdirSync(join(dir, changedFile.split('/').slice(0, -1).join('/')), { recursive: true });
  writeFileSync(join(dir, changedFile), 'x\n');
  git(dir, 'add', 'receipt.md', changedFile);
  git(dir, 'commit', '--quiet', '-m', 'change');
  return { dir, base };
}

console.log('--- delivery-side (src/core/delivery.ts, private pathMatches) ---');
for (const [decl, file] of [
  ['tool*.ts', 'toolfoo.ts'],
  ['sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql'],
]) {
  const { dir, base } = fixture(file);
  const result = verifyDeliveryCommit({
    repo: dir,
    baseSha: base,
    receiptPath: 'receipt.md',
    receiptAbsolute: join(dir, 'receipt.md'),
    receiptText: 'receipt body\n',
    allowedPaths: ['receipt.md', decl],
    forbiddenPaths: [],
  });
  console.log(`declaration "${decl}" vs changed "${file}":`, JSON.stringify(result));
}
