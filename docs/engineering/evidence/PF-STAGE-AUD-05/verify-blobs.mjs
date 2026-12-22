import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync } from 'node:fs';
const S4='773b8f618f1f3efdde016c98a2396b8ce0a3d0e1', D='d5895a4607facd818103dab4c772ad8ebe0a226b';
const WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-01';
const sha=(b)=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',['-C',WT,...a],{encoding:'utf8'});
const t=JSON.parse(readFileSync(WT+'/docs/engineering/tasks/PF-RUN-BUDGET-01.task.json','utf8'));
const paths=git('-c','core.quotePath=false','diff','--name-only','--no-renames',S4+'..'+D).trim().split('\n');
const allow=(p)=>t.allowed_paths.some(a=>a.endsWith('/**')?p.startsWith(a.slice(0,-2)):p===a);
const forbid=(p)=>(t.forbidden_paths||[]).some(a=>a.endsWith('/**')?p.startsWith(a.slice(0,-2)):p===a);
const rows=[];
for(const p of paths){
  const buf=readFileSync(WT+'/'+p);
  const show=execFileSync('git',['-C',WT,'show',D+':'+p]);
  const blobOid=git('rev-parse',D+':'+p).trim();
  const st=lstatSync(WT+'/'+p);
  rows.push({path:p,status:git('-c','core.quotePath=false','diff','--name-status','--no-renames',S4+'..'+D,'--',p).trim().split('\t')[0],allowed:allow(p),forbidden:forbid(p),mode:(st.mode&0o111)?'100755':'100644',symlink:st.isSymbolicLink(),blobOid,blobOidMatches:blobOid===git('hash-object',WT+'/'+p).trim(),gitShowSha256:sha(show),worktreeSha256:sha(buf),match:Buffer.compare(show,buf)===0});
}
const fails=rows.filter(r=>!r.allowed||r.forbidden||!r.match||r.symlink||!r.blobOidMatches);
console.log(JSON.stringify({count:paths.length,allowedMatched:rows.every(r=>r.allowed),forbiddenHits:rows.filter(r=>r.forbidden).map(r=>r.path),allByteEqual:rows.every(r=>r.match),binaryFiles:paths.filter(p=>readFileSync(WT+'/'+p).includes(0)),fails:fails.map(f=>f.path),rows},null,2));
if(fails.length) process.exit(1);