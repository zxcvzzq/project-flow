
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalAuthoringTaskBookDigest } from '/Applications/My_everything/dsh/project-flow/src/core/authoring-source-evidence.ts';

const MAIN = '/Applications/My_everything/dsh/project-flow';
const WT = MAIN + '/.worktrees/pf-run-budget-02';
const S9 = '735161787ad170bc553649532a9416cc30f68cb3';
const D = '695edb7ad6a2c87bb5071fa62169a48adf57a406';
const TASK = 'docs/engineering/tasks/PF-RUN-BUDGET-02.task.json';
const BOOK = 'docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md';
const RECEIPT = 'docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md';
const sha = b => createHash('sha256').update(b).digest('hex');
const git = (cwd, args) => execFileSync('git', args, { cwd, maxBuffer: 1024*1024*100 });
const out = [];
const log = s => { out.push(s); };

log('## task/book bytes at S9 and D');
for (const [label, c, rev] of [['S9', MAIN, S9], ['D', WT, D]]) {
  for (const p of [TASK, BOOK, RECEIPT]) {
    try {
      const buf = git(c, ['show', rev + ':' + p]);
      log(label + ' ' + p + ' bytes=' + buf.length + ' sha256=' + sha(buf) + ' blob=' + git(c, ['rev-parse', rev + ':' + p]).toString().trim());
    } catch (e) { log(label + ' ' + p + ' ERROR ' + e.message.split('\n')[0]); }
  }
}
// worktree copies at D
for (const p of [TASK, BOOK, RECEIPT]) {
  const wpath = path.join(WT, p);
  if (fs.existsSync(wpath)) {
    const buf = fs.readFileSync(wpath);
    log('WT ' + p + ' bytes=' + buf.length + ' sha256=' + sha(buf));
  } else log('WT ' + p + ' MISSING');
}
const taskRawS9 = git(MAIN, ['show', S9 + ':' + TASK]).toString('utf8');
const bookRawS9 = git(MAIN, ['show', S9 + ':' + BOOK]).toString('utf8');
const taskRawD = git(WT, ['show', D + ':' + TASK]).toString('utf8');
const bookRawD = git(WT, ['show', D + ':' + BOOK]).toString('utf8');
const task = JSON.parse(taskRawD);
log('\n## authoring');
log('task.authoring=' + JSON.stringify(task.authoring));
const digestD = canonicalAuthoringTaskBookDigest(taskRawD, bookRawD);
const digestS9 = canonicalAuthoringTaskBookDigest(taskRawS9, bookRawS9);
log('canonical(S9)=' + digestS9);
log('canonical(D) =' + digestD);
log('task.authoring.content_sha256=' + (task.authoring && task.authoring.content_sha256));
const fm = bookRawD.match(/^---\n([\s\S]*?)\n---/);
const fmText = fm ? fm[1] : '';
log('book frontmatter:\n' + fmText);
log('task.authoring.seat=' + JSON.stringify(task.authoring && task.authoring.seat) + ' output_ref=' + JSON.stringify(task.authoring && task.authoring.output_ref) + ' waiver=' + JSON.stringify(task.authoring && task.authoring.waiver));
log('task.role=' + task.role + ' read_only=' + task.read_only + ' reviewer=' + task.reviewer + ' owner=' + task.owner + ' risk=' + task.risk);
log('\n## task allowed_paths (' + task.allowed_paths.length + ')');
for (const p of task.allowed_paths) log('  ' + p);
log('forum? forbidden ' + task.forbidden_paths.length);
log('\n## doc_impact: ' + JSON.stringify(task.doc_impact));
log('delivery: ' + JSON.stringify(task.delivery));
log('\n## receipt frontmatter at D');
const recRaw = git(WT, ['show', D + ':' + RECEIPT]).toString('utf8');
const m = recRaw.match(/^---\n([\s\S]*?)\n---/);
log(m ? m[1] : 'NO FRONTMATTER');
log('\n## 21 paths at D vs worktree');
const diff = git(WT, ['-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', S9 + '..' + D]).toString().trim().split('\n').filter(Boolean);
log('diff count=' + diff.length);
let mismatch = 0;
for (const p of diff) {
  const blob = git(WT, ['rev-parse', D + ':' + p]).toString().trim();
  const buf = git(WT, ['show', D + ':' + p]);
  const wpath = path.join(WT, p);
  const wbuf = fs.existsSync(wpath) ? fs.readFileSync(wpath) : null;
  const ok = wbuf && wbuf.equals(buf);
  if (!ok) mismatch++;
  log((ok ? 'OK ' : 'MISMATCH ') + p + ' blob=' + blob + ' sha256=' + sha(buf) + ' bytes=' + buf.length + ' wtMatch=' + ok);
}
log('mismatch=' + mismatch);
console.log(out.join('\n'));
