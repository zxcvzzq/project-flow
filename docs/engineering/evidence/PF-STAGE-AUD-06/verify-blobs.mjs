import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-02';
const D='3b92d9ad2d5077a183834806b152b2da7243950b';
const S5='d4c47c09549aaedc3bf3c3c353fc703d82b90b0d';
const paths=[
'docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json',
'docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md',
'docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md',
...Array.from({length:6},(_,i)=>'docs/engineering/evidence/PF-RUN-EVIDENCE-02/C'+(i+1)+'.md'),
'src/cli.ts','src/commands/run-evidence.ts','src/commands/run.ts','src/tools/run-evidence.ts','tests/run-evidence.test.ts','tests/run-evidence-runner.test.ts'
];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=(args)=>execFileSync('git',['-C',WT,...args]);
let failed=false;
for(const rel of paths){
  let blobOid='',buf,s5Same=null;
  try{
    const ls=git(['ls-tree',D,'--',rel]).toString().trim();
    blobOid=ls?ls.split(/\s+/)[2]:'';
    buf=git(['show',D+':'+rel]);
    const wtBuf=fs.readFileSync(WT+'/'+rel);
    const wtOid=git(['hash-object',rel]).toString().trim();
    const wtSame=Buffer.compare(buf,wtBuf)===0 && wtOid===blobOid;
    if(!wtSame)failed=true;
    let s5Buf=null;try{s5Buf=git(['show',S5+':'+rel]);}catch{}
    if(s5Buf)s5Same=Buffer.compare(buf,s5Buf)===0;
    console.log(JSON.stringify({path:rel,blob_oid:blobOid,sha256_D:sha(buf),wt_blob_oid:wtOid,wt_sha256:sha(wtBuf),bytes:buf.length,D_equals_worktree:wtSame,S5_present:s5Buf!==null,S5_equals_D:s5Same}));
  }catch(e){failed=true;console.log(JSON.stringify({path:rel,error:String(e)}));}
}
if(failed)process.exit(1);
