import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { canonicalAuthoringTaskBookDigest } from '/Applications/My_everything/dsh/project-flow/src/core/authoring-source-evidence.ts';
const S4='773b8f618f1f3efdde016c98a2396b8ce0a3d0e1';
const D='d5895a4607facd818103dab4c772ad8ebe0a226b';
const WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-01';
const taskPath='docs/engineering/tasks/PF-RUN-BUDGET-01.task.json';
const bookPath='docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md';
const sha=(b)=>createHash('sha256').update(b).digest('hex');
const show=(c,p)=>execFileSync('git',['-C',WT,'show',c+':'+p]);
const s4Task=show(S4,taskPath), s4Book=show(S4,bookPath), dTask=show(D,taskPath), dBook=show(D,bookPath);
const wTask=readFileSync(WT+'/'+taskPath), wBook=readFileSync(WT+'/'+bookPath);
const out={
  sha256:{s4Task:sha(s4Task),s4Book:sha(s4Book),dTask:sha(dTask),dBook:sha(dBook),worktreeTask:sha(wTask),worktreeBook:sha(wBook)},
  equal:{taskS4_D:sha(s4Task)===sha(dTask),bookS4_D:sha(s4Book)===sha(dBook),taskWorktree:sha(wTask)===sha(dTask),bookWorktree:sha(wBook)===sha(dBook)},
};
const t=JSON.parse(dTask.toString('utf8'));
out.authoring=t.authoring;
out.waiver=t.waiver; out.waivers=t.waivers;
out.bookFront=wBook.toString('utf8').split('---')[1];
out.canonical=canonicalAuthoringTaskBookDigest(dTask.toString('utf8'), dBook.toString('utf8'));
out.bookStrictLF=!dBook.toString('utf8').includes('\r');
console.log(JSON.stringify(out,null,2));