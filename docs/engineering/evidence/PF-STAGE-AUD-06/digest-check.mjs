import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const ROOT='/Applications/My_everything/dsh/project-flow';
const WT=ROOT+'/.worktrees/pf-run-evidence-02';
const mod=await import(pathToFileURL(ROOT+'/src/core/authoring-source-evidence.ts').href);
const { canonicalAuthoringTaskBookDigest } = mod;
const S5='d4c47c09549aaedc3bf3c3c353fc703d82b90b0d';
const D='3b92d9ad2d5077a183834806b152b2da7243950b';
const taskRel='docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json';
const bookRel='docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md';
const sha=(b)=>crypto.createHash('sha256').update(b).digest('hex');
const readRev=(rev,rel)=>execFileSync('git',['-C',WT,'show',rev+':'+rel]);
const frontmatter=(s)=>s.split(/^---\s*$/m)[1] ?? '';
const getScalar=(fm,key)=>{const m=fm.match(new RegExp('^\\s*'+key+':\\s*(.+)$','m'));return m?m[1].trim().replace(/^["']|["']$/g,''):null;};
const rows=[];
for(const rev of [S5,D]){
  const taskBuf=readRev(rev,taskRel), bookBuf=readRev(rev,bookRel);
  const taskRaw=taskBuf.toString('utf8'), bookRaw=bookBuf.toString('utf8');
  const task=JSON.parse(taskRaw);
  const fm=frontmatter(bookRaw);
  const digest=canonicalAuthoringTaskBookDigest(taskRaw,bookRaw);
  rows.push({rev,task_sha256:sha(taskBuf),book_sha256:sha(bookBuf),digest,
    digest_matches_task:digest===task.authoring?.content_sha256,
    digest_matches_book:fm.includes('content_sha256: '+digest),
    task_authoring:task.authoring, waiver:task.waiver??null, authoring_waiver:task.authoring?.waiver??null,
    book_fm_excerpt:fm.trim().split('\n').slice(0,20)});
}
const wtTaskBuf=fs.readFileSync(WT+'/'+taskRel), wtBookBuf=fs.readFileSync(WT+'/'+bookRel);
const s5TaskBuf=readRev(S5,taskRel), s5BookBuf=readRev(S5,bookRel), dTaskBuf=readRev(D,taskRel), dBookBuf=readRev(D,bookRel);
const receipt=fs.readFileSync(WT+'/docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md','utf8');
const rfm=frontmatter(receipt);
const verified_against=getScalar(rfm,'verified_against');
const result={
  canonical_equals:'55d9138446a421a6ef789a701d3518738cf407e88ca3b1585cf7d3a97d1e1518',
  rows,
  s5_equals_D_task:Buffer.compare(s5TaskBuf,dTaskBuf)===0,
  s5_equals_D_book:Buffer.compare(s5BookBuf,dBookBuf)===0,
  worktree_task_equals_D:Buffer.compare(fs.readFileSync(WT+'/'+taskRel),dTaskBuf)===0,
  worktree_book_equals_D:Buffer.compare(fs.readFileSync(WT+'/'+bookRel),dBookBuf)===0,
  receipt_frontmatter:rfm.trim(),
  receipt_verified_against:verified_against,
  receipt_verified_against_is_I:verified_against==='e00901b20ffca12a405a503f8099af4d4fe53719',
  receipt_verified_against_is_D:verified_against===D,
  seat:rows[1].task_authoring?.seat, output_ref:rows[1].task_authoring?.output_ref,
  no_waiver_keys: rows.every(r=>r.waiver===null && r.authoring_waiver===null),
  all_digests_match:rows.every(r=>r.digest_matches_task&&r.digest_matches_book&&r.digest==='55d9138446a421a6ef789a701d3518738cf407e88ca3b1585cf7d3a97d1e1518')
};
console.log(JSON.stringify(result,null,2));
if(!result.all_digests_match||!result.s5_equals_D_task||!result.s5_equals_D_book||!result.receipt_verified_against_is_I) process.exit(1);