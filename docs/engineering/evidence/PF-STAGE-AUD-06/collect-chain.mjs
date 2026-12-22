import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const S5='d4c47c09549aaedc3bf3c3c353fc703d82b90b0d';
const I='e00901b20ffca12a405a503f8099af4d4fe53719';
const D='3b92d9ad2d5077a183834806b152b2da7243950b';
const H='875de72d2497ae75a272ab32fc353bab921a4dad';
const WT=path.resolve('.worktrees/pf-run-evidence-02');
function git(args, cwd=WT){ const r=spawnSync('git',args,{cwd,encoding:'buffer'}); return {status:r.status, stdout:r.stdout, stderr:r.stderr}; }
function dec(r){ return {status:r.status, stdout:r.stdout.toString('utf8'), stderr:r.stderr.toString('utf8')}; }
function sha(b){ return createHash('sha256').update(b).digest('hex'); }
function blob(pathname, rev=D){ const rr=rev==='S5'?S5:(rev==='D'?D:rev); const r=git(['rev-parse',`${rr}:${pathname}`]); if(r.status!==0) return {status:r.status,error:r.stderr.toString()}; return {status:0,blob:r.stdout.toString().trim()}; }
function show(pathname, rev){ const rr=rev==='S5'?S5:(rev==='D'?D:rev); const r=git(['show',`${rr}:${pathname}`]); return {status:r.status, buffer:r.stdout, stderr:r.stderr.toString()}; }
const out=[];
function p(k,v){ const s=typeof v==='string'?v:JSON.stringify(v); out.push(`${k}: ${s}`); }
p('S5',S5); p('I',I); p('D',D); p('H',H);
for(const [name,oid] of [['S5',S5],['I',I],['D',D],['H',H]]){
  const t=dec(git(['cat-file','-t',oid])); const tr=dec(git(['rev-parse',`${oid}^{tree}`])); p(`${name}.type`,t); p(`${name}.tree`,tr);
}
p('branch_ref', dec(git(['show-ref','--verify','refs/heads/pf-run-evidence-02'])));
p('is_ancestor_S5_I', dec(git(['merge-base','--is-ancestor',S5,I])));
p('is_ancestor_I_D', dec(git(['merge-base','--is-ancestor',I,D])));
p('is_ancestor_S5_D', dec(git(['merge-base','--is-ancestor',S5,D])));
p('log_reverse', dec(git(['log','--reverse','--format=%H %P %s',`${S5}..${D}`])));
p('worktree_status', dec(git(['status','--porcelain','-uall'])));
p('worktree_head', dec(git(['rev-parse','HEAD'])));
const receiptPath='docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md';
const receipt = fs.readFileSync(path.join(WT,receiptPath),'utf8');
const rf = receipt.match(/^---\n([\s\S]*?)\n---/);
p('receipt_frontmatter', rf ? rf[1] : 'MISSING');
const va = rf && (rf[1].match(/^verified_against:\s*(\S+)/m)||[])[1];
p('receipt_verified_against', va||null);
p('receipt_verified_against_type', va ? dec(git(['cat-file','-t',va])) : null);
p('receipt_verified_against_reachable_from_D', va ? dec(git(['merge-base','--is-ancestor',va,D])) : null);
const taskPath='docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json';
const bookPath='docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md';
for(const rev of ['S5','D']) for(const f of [taskPath,bookPath]){ const b=show(f,rev); p(`${rev}:${f}:git_show_sha256`, b.status===0?sha(b.buffer):`ERR ${b.stderr}`); p(`${rev}:${f}:git_blob`, blob(f,rev)); }
const taskRawD=show(taskPath,D).buffer; const bookRawD=show(bookPath,D).buffer;
const taskRawS5=show(taskPath,'S5').buffer; const bookRawS5=show(bookPath,'S5').buffer;
const taskObj=JSON.parse(taskRawD.toString('utf8'));
for(const rev of ['S5','D']){
  for(const [f,abs] of [[taskPath,path.join(WT,taskPath)],[bookPath,path.join(WT,bookPath)]]){
    const b=fs.readFileSync(abs); p(`${rev}:${f}:worktree_sha256`, sha(b)); p(`${rev}:${f}:equals_worktree`, (rev==='D'? b.equals(show(f,D).buffer): b.equals(show(f,'S5').buffer)));
  }
}
p('task_equals_S5', taskRawD.equals(taskRawS5)); p('book_equals_S5', bookRawD.equals(bookRawS5));
const mod=await import(pathToFileURL(path.resolve(WT,'src/core/authoring-source-evidence.ts')).href);
const digest=mod.canonicalAuthoringTaskBookDigest(taskRawD.toString('utf8'),bookRawD.toString('utf8'));
p('canonical_digest', digest);
const bm=bookRawD.toString('utf8').match(/^---\n([\s\S]*?)\n---/); const fm=bm?bm[1]:'';
p('book_authoring_seat', (fm.match(/^\s*seat:\s*(\S+)/m)||[])[1]||null);
p('book_authoring_output_ref', (fm.match(/^\s*output_ref:\s*(\S+)/m)||[])[1]||null);
p('book_authoring_content_sha256', (fm.match(/^\s*content_sha256:\s*(\S+)/m)||[])[1]||null);
p('task_authoring', taskObj.authoring); p('task_waiver', taskObj.waiver??null);
p('digest_equal_task', digest===taskObj.authoring.content_sha256);
p('digest_equal_book', digest===((fm.match(/^\s*content_sha256:\s*(\S+)/m)||[])[1]||null));
const paths=[taskPath,bookPath,receiptPath,...[1,2,3,4,5,6].map(i=>`docs/engineering/evidence/PF-RUN-EVIDENCE-02/C${i}.md`),'src/commands/run-evidence.ts','tests/run-evidence-runner.test.ts','src/commands/run.ts','src/cli.ts','src/tools/run-evidence.ts','tests/run-evidence.test.ts'];
for(const f of paths){
  const d=show(f,D); const w=fs.readFileSync(path.join(WT,f)); const b=blob(f,D);
  p(`BIND ${f}`, {blob:b.blob||null, blob_status:b.status, git_show_status:d.status, git_show_sha256:d.status===0?sha(d.buffer):null, worktree_sha256:sha(w), equal:d.status===0&&d.buffer.equals(w)});
}
console.log(out.join('\n'));