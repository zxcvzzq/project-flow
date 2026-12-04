// PF-EFF-03 post-unification probe: one matcher (src/core/glob.ts), both entry points agree.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SRC = '/Applications/My_everything/dsh/project-flow-eff-03/src/core';
const glob = await import(`${SRC}/glob.ts`);
const { verifyDeliveryCommit } = await import(`${SRC}/delivery.ts`);
const { checkChangedPaths } = await import(`${SRC}/rules.ts`);
const { parseReceipt } = await import(`${SRC}/receipt.ts`);

console.log('--- single matcher: middle wildcards throw and name the declaration ---');
for (const [decl, file] of [
  ['tool*.ts', 'toolfoo.ts'],
  ['sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql'],
]) {
  try {
    glob.matchPathDeclaration(decl, file);
    console.log(`${decl}: NOT REJECTED (bad)`);
    process.exitCode = 1;
  } catch (error) {
    console.log(`${decl}: ${error.name} -> ${error.message}`);
  }
}
console.log('positives:', JSON.stringify({
  exact: glob.matchPathDeclaration('a/b/c.ts', 'a/b/c.ts'),
  recursive: glob.matchPathDeclaration('src/**', 'src/core/x.ts'),
  children: [glob.matchPathDeclaration('src/*', 'src/x.ts'), glob.matchPathDeclaration('src/*', 'src/core/x.ts')],
  suffix: [glob.matchPathDeclaration('src/config*', 'src/configX.ts'), glob.matchPathDeclaration('src/config*', 'src/config/deep.ts')],
}));

function git(repo, ...args) {
  return execFileSync('git', args, {
    cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function fixture(decl, changedFile) {
  const dir = mkdtempSync(join(tmpdir(), 'pf-eff-03-after-'));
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

console.log('--- both entry points, same declaration ---');
for (const [decl, file] of [
  ['tool*.ts', 'toolfoo.ts'],
  ['sql/*_validation_trials.sql', 'sql/foo_validation_trials.sql'],
  ['src/**', 'src/core/deep.ts'],
]) {
  const { dir, base } = fixture(decl, file);
  const delivery = verifyDeliveryCommit({
    repo: dir, baseSha: base, receiptPath: 'receipt.md',
    receiptAbsolute: join(dir, 'receipt.md'), receiptText: 'receipt body\n',
    allowedPaths: ['receipt.md', decl], forbiddenPaths: [],
  });
  const receiptText = `---\ntitle: t\ndoc_type: delivery_receipt\nstatus: READY_FOR_REVIEW\nowner: o\nlast_verified: 2026-12-04\nverified_against: head\n---\n\n# t\n\n## 变更文件\n\n- \`${file}\`\n`;
  const findings = checkChangedPaths({
    task: { id: 'T', criteria: [], allowedPaths: ['receipt.md', decl], forbiddenPaths: [], reviewer: 'r' },
    receipt: parseReceipt(receiptText),
    receiptPath: 'receipt.md',
    fileFact: () => ({ state: 'ok', lineCount: 1 }),
  });
  const rulesVerdict = findings.some((f) => /unsupported path declaration/.test(f.message))
    ? 'rejected'
    : findings.length === 0 ? 'covered' : 'outside';
  const deliveryVerdict = !delivery.ok && /unsupported path declaration/.test(delivery.message)
    ? 'rejected'
    : delivery.ok ? 'covered' : 'outside';
  console.log(`decl=${decl} file=${file}: rules=${rulesVerdict} delivery=${deliveryVerdict} agree=${rulesVerdict === deliveryVerdict}`);
  console.log(`  delivery message: ${delivery.message}`);
  if (findings[0] !== undefined) console.log(`  rules message: ${findings[0].message}`);
  if (rulesVerdict !== deliveryVerdict) process.exitCode = 1;
}
