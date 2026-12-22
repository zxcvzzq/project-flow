import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { canonicalAuthoringTaskBookDigest } from '/Applications/My_everything/dsh/project-flow/src/core/authoring-source-evidence.ts';
const MAIN = '/Applications/My_everything/dsh/project-flow';
const WT = MAIN + '/.worktrees/pf-run-budget-evidence-01';
const S10 = 'd39676f57e349778f9532d4392ddf762dc64bbe8';
const I = '28affa49c00d643607bfbd5dcd9151125ec6a1c0';
const D = '00c09437dd942e6d73636003fb38a5e8b1d881fa';
const TASK = 'docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json';
const BOOK = 'docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md';
const RECEIPT = 'docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const git = (cwd, args) => execFileSync('git', args, { cwd, maxBuffer: 1024 * 1024 * 100 });
const out = [];
const log = (s) => out.push(s);
log('## task/book/receipt bytes at S10 and D');
for (const [label, c, rev] of [['S10', MAIN, S10], ['D', WT, D]]) {
  for (const p of [TASK, BOOK, RECEIPT]) {
    try {
      const buf = git(c, ['show', rev + ':' + p]);
      log(label + ' ' + p + ' bytes=' + buf.length + ' sha256=' + sha(buf) + ' blob=' + git(c, ['rev-parse', rev + ':' + p]).toString().trim());
    } catch (e) { log(label + ' ' + p + ' ERROR ' + String(e.message).split('\n')[0]); }
  }
}
const taskS10 = git(MAIN, ['show', S10 + ':' + TASK]);
const taskD = git(WT, ['show', D + ':' + TASK]);
const bookS10 = git(MAIN, ['show', S10 + ':' + BOOK]);
const bookD = git(WT, ['show', D + ':' + BOOK]);
log('task S10==D bytes: ' + taskS10.equals(taskD));
log('book S10==D bytes: ' + bookS10.equals(bookD));
const task = JSON.parse(taskD.toString('utf8'));
const bookText = bookD.toString('utf8');
const fm = /content_sha256:\s*([0-9a-f]{64})/.exec(bookText.slice(0, 4000));
const canonical = canonicalAuthoringTaskBookDigest(taskD.toString('utf8'), bookText);
log('canonical digest: ' + canonical);
log('task.authoring.content_sha256: ' + task.authoring.content_sha256 + ' match=' + (canonical === task.authoring.content_sha256));
log('book frontmatter content_sha256: ' + (fm ? fm[1] : 'NOT_FOUND') + ' match=' + (fm ? canonical === fm[1] : false));
log('seat=' + task.authoring.seat + ' output_ref=' + task.authoring.output_ref);
log('waiver present in task JSON: ' + /waiver/i.test(taskD.toString('utf8')));
log('repo.head=' + task.repo.head + ' repo.tree=' + task.repo.tree);
log('S10=' + S10 + ' I=' + I + ' D=' + D);
log('book has verified_against: ' + (/verified_against:\s*(\S+)/.exec(bookText.slice(0, 2000)) || [])[1]);
log('');
log('## D:path blob/sha256 vs worktree at D for 19 paths');
const ns = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => l.split('\t'));
let mismatch = 0;
for (const row of ns) {
  const status = row[0]; const p = row[1];
  const buf = git(WT, ['show', D + ':' + p]);
  const blob = git(WT, ['rev-parse', D + ':' + p]).toString().trim();
  const wt = fs.readFileSync(WT + '/' + p);
  const wtMatch = buf.equals(wt);
  if (!wtMatch) mismatch += 1;
  log((wtMatch ? 'OK ' : 'MISMATCH ') + status + ' ' + p + ' blob=' + blob + ' sha256=' + sha(buf) + ' bytes=' + buf.length + ' wtMatch=' + wtMatch);
}
log('paths=' + ns.length + ' mismatch=' + mismatch);
fs.writeFileSync(process.argv[3], out.join('\n') + '\n');
console.log(out.filter((l) => l.startsWith('paths=') || l.startsWith('canonical') || l.startsWith('task S10') || l.startsWith('book S10') || l.startsWith('waiver') || l.startsWith('seat=') || l.startsWith('task.authoring') || l.startsWith('book frontmatter')).join('\n'));
