import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const MAIN = '/Applications/My_everything/dsh/project-flow';
const WT = MAIN + '/.worktrees/pf-run-budget-evidence-01';
const S10 = 'd39676f57e349778f9532d4392ddf762dc64bbe8';
const D = '00c09437dd942e6d73636003fb38a5e8b1d881fa';
const TASK = 'docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json';
const RECEIPT = 'docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md';
const task = JSON.parse(fs.readFileSync(WT + '/' + TASK, 'utf8'));
const diff = execFileSync('git', ['-c', 'core.quotePath=false', 'diff', '--name-status', '--no-renames', S10 + '..' + D], { cwd: WT }).toString().trim().split('\n');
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
out.push('task allowed_paths=' + JSON.stringify(task.allowed_paths));
out.push('task forbidden_paths count=' + task.forbidden_paths.length);
out.push('## diff entries ' + diff.length + ' (A/M)');
let a = 0, m = 0, badAllowed = 0, badForbidden = 0;
for (const line of diff) {
  const [st, p] = line.split('\t');
  if (st === 'A') a++; else if (st === 'M') m++;
  const al = allowedRe.some(r => r.test(p));
  const fo = forbiddenRe.some(r => r.test(p));
  if (!al) badAllowed++;
  if (fo) badForbidden++;
  out.push(st + ' | allowed=' + al + ' forbiddenMatch=' + fo + ' | ' + p);
}
out.push('A=' + a + ' M=' + m + ' notAllowed=' + badAllowed + ' forbiddenHit=' + badForbidden);
const summary = execFileSync('git', ['-c', 'core.quotePath=false', 'diff', '--summary', '--no-renames', S10 + '..' + D], { cwd: WT }).toString().trim();
out.push('## diff --summary'); out.push(summary === '' ? '(empty; no mode change/rename/symlink)' : summary);
const lsMode = execFileSync('git', ['ls-tree', D, ...diff.map(x => x.split('\t')[1])], { cwd: WT }).toString().trim().split('\n');
const modes = {};
for (const l of lsMode) { const mode = l.split(' ')[0]; modes[mode] = (modes[mode]||0)+1; }
out.push('ls-tree modes: ' + JSON.stringify(modes));
out.push('100755: ' + JSON.stringify(lsMode.filter(l => l.startsWith('100755')).map(l => l.split('\t')[1])));
out.push('');
out.push('## receipt ## 变更文件 list');
const rec = fs.readFileSync(WT + '/' + RECEIPT, 'utf8');
let inSec = false; const listed = [];
for (const l of rec.split('\n')) {
  if (l.startsWith('## 变更文件')) { inSec = true; continue; }
  if (inSec && l.startsWith('## ')) break;
  if (inSec) { const m2 = l.match(/^- `([^`]+)`/); if (m2) listed.push(m2[1]); }
}
out.push('listed count=' + listed.length);
const diffPaths = diff.map(x => x.split('\t')[1]).filter(p => p !== RECEIPT);
listed.sort(); diffPaths.sort();
out.push('diffMinusReceipt count=' + diffPaths.length);
out.push('missingFromReceipt=' + JSON.stringify(diffPaths.filter(p => !listed.includes(p))));
out.push('extraInReceipt=' + JSON.stringify(listed.filter(p => !diffPaths.includes(p))));
out.push('doc_impact keys=' + Object.keys(task.doc_impact || {}).join(',') + ' update=' + JSON.stringify(task.doc_impact?.update));
out.push('doc_impact.note=' + (task.doc_impact?.note || ''));
out.push('');
out.push('## binary check');
let binaryCount = 0;
for (const p of diff.map(x => x.split('\t')[1])) {
  const buf = execFileSync('git', ['show', D + ':' + p], { cwd: WT, maxBuffer: 1024*1024*100 });
  if (buf.includes(0)) { binaryCount++; out.push('BINARY ' + p); }
}
out.push('binaryCount=' + binaryCount);
out.push('');
out.push('## protected untouched check (git diff --name-only S10..D -- <path>)');
const protectedPaths = ['src/core/run-evidence.ts','src/core/run-budget.ts','src/core/budget-gate.ts','src/commands/run-budget.ts','src/commands/managed-job.ts','src/commands/job-supervisor.ts','src/core/run-continue.ts','docs/DESIGN.md','AGENTS.md','package.json','package-lock.json','gate.json','.flow.json','tsconfig.json','models.json','models.example.json','docs/kit','skills','docs/engineering/plans','docs/engineering/review','docs/engineering/ledger','docs/engineering/experience','docs/engineering/audit','docs/engineering/tasks/PF-RUN-BUDGET-01.task.json','docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md','docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md','docs/engineering/tasks/PF-RUN-BUDGET-02.task.json','docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md','docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md','docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json','docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md','docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md','docs/engineering/evidence/agent-runs.jsonl','docs/engineering/evidence/quota.jsonl','docs/engineering/evidence/runs.jsonl','docs/engineering/evidence/index.json','docs/engineering/evidence/gate-latest.json','docs/engineering/evidence/PF-RUN-BUDGET-01','docs/engineering/evidence/PF-RUN-BUDGET-02','docs/engineering/evidence/PF-RUN-EVIDENCE-01','docs/engineering/evidence/PF-RUN-EVIDENCE-02','docs/engineering/evidence/PF-RUN-CONTINUE-01'];
for (const p of protectedPaths) {
  const d = execFileSync('git', ['diff', '--name-only', S10 + '..' + D, '--', p], { cwd: WT }).toString().trim();
  out.push((d === '' ? 'UNCHANGED ' : 'CHANGED ' + d + ' ') + p);
}
console.log(out.join('\n'));
