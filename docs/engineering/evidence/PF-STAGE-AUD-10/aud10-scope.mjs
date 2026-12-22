
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const MAIN = '/Applications/My_everything/dsh/project-flow';
const WT = MAIN + '/.worktrees/pf-run-budget-02';
const S9 = '735161787ad170bc553649532a9416cc30f68cb3';
const D = '695edb7ad6a2c87bb5071fa62169a48adf57a406';
const task = JSON.parse(fs.readFileSync(WT + '/docs/engineering/tasks/PF-RUN-BUDGET-02.task.json', 'utf8'));
const diff = execFileSync('git', ['-c', 'core.quotePath=false', 'diff', '--name-status', '--no-renames', S9 + '..' + D], { cwd: WT }).toString().trim().split('\n');
function globToRe(g) {
  let out = '^';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i+1] === '*') { out += '.*'; i++; if (g[i+1] === '/') i++; }
    else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += c.replace(/[.+^$(){}|\\[\]]/g, '\\$&');
  }
  return new RegExp(out + '$');
}
const allowedRe = task.allowed_paths.map(globToRe);
const forbiddenRe = task.forbidden_paths.map(globToRe);
const out = [];
out.push('## diff entries ' + diff.length + ' (A/M)');
let a = 0, m = 0, badAllowed = 0, badForbidden = 0;
for (const line of diff) {
  const [st, p] = line.split('\t');
  if (st === 'A') a++; else m++;
  const al = allowedRe.some(r => r.test(p));
  const fo = forbiddenRe.some(r => r.test(p));
  if (!al) badAllowed++;
  if (fo) badForbidden++;
  out.push(st + ' | allowed=' + al + ' forbiddenMatch=' + fo + ' | ' + p);
}
out.push('A=' + a + ' M=' + m + ' notAllowed=' + badAllowed + ' forbiddenHit=' + badForbidden);
out.push('');
out.push('## receipt ## 变更文件 list');
const rec = fs.readFileSync(WT + '/docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md', 'utf8');
const sec = rec.split('## 变更文件')[1].split('\n## ')[0];
let inSec = false;
const listed = [];
for (const l of rec.split('\n')) {
  if (l.startsWith('## 变更文件')) { inSec = true; continue; }
  if (inSec && l.startsWith('## ')) break;
  if (inSec) {
    const m2 = l.match(/^- `([^`]+)`/);
    if (m2) listed.push(m2[1]);
  }
}
out.push('listed count=' + listed.length);
const diffPaths = diff.map(x => x.split('\t')[1]).filter(p => p !== 'docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md');
listed.sort(); diffPaths.sort();
out.push('diffMinusReceipt count=' + diffPaths.length);
out.push('missingFromReceipt=' + JSON.stringify(diffPaths.filter(p => !listed.includes(p))));
out.push('extraInReceipt=' + JSON.stringify(listed.filter(p => !diffPaths.includes(p))));
out.push('doc_impact keys=' + Object.keys(task.doc_impact || {}).join(',') + ' update=' + JSON.stringify(task.doc_impact?.update));
out.push('');
out.push('## suspicious checks');
for (const p of diff.map(x => x.split('\t')[1])) {
  const buf = execFileSync('git', ['show', D + ':' + p], { cwd: WT, maxBuffer: 1024*1024*100 });
  if (p.endsWith('.log')) continue;
  const binary = buf.includes(0);
  if (binary) out.push('BINARY ' + p);
}
const lsMode = execFileSync('git', ['ls-tree', D, ...diff.map(x => x.split('\t')[1])], { cwd: WT }).toString().trim().split('\n');
const modes = {};
for (const l of lsMode) { const mode = l.split(' ')[0]; modes[mode] = (modes[mode]||0)+1; }
out.push('ls-tree modes: ' + JSON.stringify(modes));
const which755 = lsMode.filter(l => l.startsWith('100755')).map(l => l.split('\t')[1]);
out.push('100755: ' + JSON.stringify(which755));
out.push('');
out.push('## protected untouched check');
for (const p of ['src/core/budget-gate.ts','src/core/managed-job.ts','src/commands/run.ts','src/commands/job-supervisor.ts','tests/managed-job-cli.test.ts','docs/DESIGN.md','AGENTS.md','package.json','package-lock.json','gate.json','models.json']) {
  const d = execFileSync('git', ['diff', '--name-only', S9 + '..' + D, '--', p], { cwd: WT }).toString().trim();
  out.push((d === '' ? 'UNCHANGED ' : 'CHANGED ' + d + ' ') + p);
}
console.log(out.join('\n'));
