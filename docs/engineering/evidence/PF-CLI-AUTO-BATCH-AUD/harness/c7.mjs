import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const MAIN='/Applications/My_everything/dsh/project-flow';
const WT=join(MAIN,'.worktrees/pf-cli-auto-wave2');
const D='1528e24b68782064be8d921c2476e6e075880d4c'; const S='41516468a44798ece62f02f488a00a416d39df2d'; const SW2='376e85834cf0da4eb1a829e046251ff7a00a5b35'; const DTREE='686379a9e239104593bff1b0ff2ba09c245abefd';
const W1={delivery:'8f53f762773d9c995d70f3033fef2c44f03b7067',preflight:'1d77d910b843ad5d959b730976a0677ed36dbb2a',manifest:'103199f00d5126ba1b91486e6b2ce2c08262b319',adapters:'b79aa8949fbd8eda242b442ca66ad825e11b2e5d'};
const TASKS={delivery:'PF-CLI-AUTO-DELIVERY-01',preflight:'PF-CLI-AUTO-PREFLIGHT-01',manifest:'PF-CLI-AUTO-MANIFEST-01',adapters:'PF-CLI-AUTO-ADAPTERS-01',wiring:'PF-CLI-AUTO-WIRING-01'};
const WORK=mkdtempSync('/private/tmp/pf-aud-c7-'); const results=[]; let failed=0;
function sha(x){return createHash('sha256').update(x).digest('hex');}
function rec(ok,name,detail){results.push({name,ok:!!ok,detail}); console.log((ok?'PASS ':'FAIL ')+name+(ok?'':' '+JSON.stringify(detail).slice(0,1300))); if(!ok)failed++;}
function run(exe,args,cwd=MAIN){const r=spawnSync(exe,args,{cwd,encoding:'utf8',maxBuffer:64*1024*1024}); if(r.error)throw r.error; return {status:r.status,stdout:r.stdout??'',stderr:r.stderr??''};}
const git=(args,cwd=MAIN)=>run('git',args,cwd);
function gitOk(args,cwd=MAIN){const r=git(args,cwd); if(r.status!==0)throw new Error('git '+args.join(' ')+' failed '+r.stderr); return r.stdout;}
function parseNames(statusText){return statusText.split('\n').filter(Boolean).map(l=>{const m=l.match(/^(\S+)\t(.+)$/); if(!m)throw new Error('bad diff line '+l); return {code:m[1],path:m[2]};});}
function allowed(patterns,p){return patterns.some(pat=>pat.endsWith('/**')? p.startsWith(pat.slice(0,-3)+'/'):p===pat);}
// bound identity/tree and diff checks
const hs=gitOk(['-C',WT,'rev-parse','HEAD']).trim(); const ts=gitOk(['-C',WT,'rev-parse','HEAD^{tree}']).trim(); rec(hs===D&&ts===DTREE,'C7-1 D_BATCH HEAD/tree equal binding',{head:hs,tree:ts});
const names=parseNames(gitOk(['-c','core.quotePath=false','diff','--name-status','--no-renames',S,D]));
const taskPatterns={}; for(const [k,id] of Object.entries(TASKS)){const tp=join(WT,'docs/engineering/tasks',id+'.task.json'); const tj=JSON.parse(readFileSync(tp,'utf8')); taskPatterns[k]=tj.allowed_paths;}
const union=[...new Set(Object.values(taskPatterns).flat())]; const outsideBatch=names.filter(x=>!allowed(union,x.path)); rec(outsideBatch.length===0,'C7-2 every batch diff path inside union of allowed_paths',{outsideBatch});
const counts={}; for(const x of names)counts[x.code]=(counts[x.code]||0)+1; rec(Object.keys(counts).sort().join(',')==='A,M'&&names.every(x=>(x.code==='M'&&x.path==='src/cli.ts')||x.code==='A'),'C7-2 statuses only A plus M src/cli.ts (no delete/rename/submodule)',{counts,bad:names.filter(x=>x.code!=='A'&&x.path!=='src/cli.ts')});
const newCode=names.filter(x=>x.path.startsWith('src/')&&x.path!=='src/cli.ts').map(x=>x.path).sort(); const newTests=names.filter(x=>x.path.startsWith('tests/')).map(x=>x.path).sort(); const receipts=names.filter(x=>x.path.startsWith('docs/engineering/tasks/')).map(x=>x.path).sort(); const ev=names.filter(x=>x.path.startsWith('docs/engineering/evidence/')).map(x=>x.path);
const expectCode=['src/commands/delivery-check.ts','src/commands/evidence-manifest.ts','src/commands/exec-contract.ts','src/commands/receipt.ts','src/commands/task-preflight.ts','src/core/delivery-check.ts','src/core/evidence-manifest.ts','src/core/task-preflight.ts'];
const expectTests=['tests/cli-automation-wiring.test.ts','tests/delivery-check.test.ts','tests/evidence-manifest.test.ts','tests/exec-contract-cli.test.ts','tests/receipt-cli.test.ts','tests/task-preflight.test.ts'];
rec(JSON.stringify(newCode)===JSON.stringify(expectCode)&&JSON.stringify(newTests)===JSON.stringify(expectTests)&&receipts.length===5&&ev.length===83,'C7-2 exact counts: 8 new src, src/cli.ts modified, 6 new tests, 5 receipts, 83 evidence files',{newCode,newTests,receipts,evidenceCount:ev.length,total:names.length});
const raw=gitOk(['diff','--raw','--no-renames',S,D]).split('\n').filter(Boolean); const badModes=raw.filter(l=>{ if(/^:000000 100644 /.test(l)) return false; if(/^:100644 100644 /.test(l)) return false; if(/^:100755 100755 .* M\tsrc\/cli\.ts$/.test(l)) return false; return true;}); rec(raw.length===names.length&&badModes.length===0,'C7-2 no symlink/gitlink; only pre-existing src/cli.ts mode 100755 unchanged; additions 100644',{rawCount:raw.length,badModes:badModes.slice(0,5)});
const numstat=gitOk(['diff','--numstat','--no-renames',S,D]).split('\n').filter(Boolean); const binary=numstat.filter(l=>/^-\t-\t/.test(l)); rec(binary.length===0,'C7-2 no binary file changes',{binary});
const forbiddenDeps=git(['diff','--name-only',S,D,'--','package.json','package-lock.json']).stdout.trim(); rec(forbiddenDeps==='' ,'C7-2 no package.json/package-lock.json change',{forbiddenDeps});
const dc=git(['diff','--check',S,D]); rec(dc.status===0&&dc.stdout===''&&dc.stderr==='','C7-2 git diff --check S_BATCH..D_BATCH exit 0',{status:dc.status,stdout:dc.stdout,stderr:dc.stderr});
// per-wave-1 slices and wiring slice
const seen=new Set(); for(const [k,c] of Object.entries(W1)){const par=gitOk(['rev-parse',c+'^']).trim(); const cn=parseNames(gitOk(['-c','core.quotePath=false','diff','--name-status','--no-renames',c+'^',c])); const bad=cn.filter(x=>!allowed(taskPatterns[k],x.path)); const overlap=cn.filter(x=>seen.has(x.path)); cn.forEach(x=>seen.add(x.path)); rec(par===S&&bad.length===0&&overlap.length===0,'C7-3 Wave1 '+k+' parent=S_BATCH, slice strictly within own allowed_paths, zero overlap',{parent:par,bad,overlap,count:cn.length});}
const wpar=gitOk(['rev-parse',D+'^']).trim(); const wn=parseNames(gitOk(['-c','core.quotePath=false','diff','--name-status','--no-renames',SW2,D])); const wbad=wn.filter(x=>!allowed(taskPatterns.wiring,x.path)); rec(wpar===SW2&&wbad.length===0,'C7-3 Wave2 wiring parent=S_W2, slice strictly within wiring allowed_paths',{parent:wpar,bad:wbad,count:wn.length});
const unionSlices=new Set([...seen,...wn.map(x=>x.path)]); const sameSet=unionSlices.size===names.length&&names.every(x=>unionSlices.has(x.path)); rec(sameSet,'C7-3 five slices union equals entire batch diff exactly',{slicePaths:unionSlices.size,batchPaths:names.length});
// main head and status snapshot
const mainHead=gitOk(['rev-parse','HEAD']).trim(); const mainStatus=git(['status','--porcelain=v1']).stdout; rec(mainHead===S,'C7-1 main HEAD remains S_BATCH at C7 time',{mainHead});
// receipt checks via temp local clone
const clone=join(WORK,'clone'); const cl=run('git',['clone','-q','--shared','--no-checkout',MAIN,clone]); rec(cl.status===0,'C7-4 temp clone created in /private/tmp for builder snapshot checks',{status:cl.status,stderr:cl.stderr.slice(0,200)});
const DCLI=join(WT,'src/cli.ts');
const deliverReports={};
for(const [k,id] of Object.entries(TASKS)){
 const commit=k==='wiring'?D:W1[k]; const base=k==='wiring'?SW2:S;
 const co=git(['checkout','-q','--force','--detach',commit],clone); if(co.status!==0)throw new Error('checkout '+commit+' failed '+co.stderr);
 const taskRel='docs/engineering/tasks/'+id+'.task.json'; const receiptRel='docs/engineering/tasks/交付-'+id+'.md'; const receiptPath=join(clone,receiptRel); const taskPath=join(clone,taskRel);
 const text=readFileSync(receiptPath,'utf8'); const fm=text.match(/^---\n([\s\S]*?)\n---\n/); const fmText=fm?fm[1]:''; const status=fmText.match(/^status:\s*(.*)$/m)?.[1]?.trim(); const docType=fmText.match(/^doc_type:\s*(.*)$/m)?.[1]?.trim();
 const expectedSections=['一句话结果','变更文件','逐条判据结论','验证证据','未验证','自决记录','需要人工复核','需要决定','经验系统交付检查','本次发现']; const headingMatches=[...text.matchAll(/^## (.+)$/gm)].map(m=>m[1].trim()); const missing=expectedSections.filter(h=>!headingMatches.includes(h)); const dup=expectedSections.filter(h=>headingMatches.filter(x=>x===h).length!==1);
 rec(status==='READY_FOR_REVIEW'&&docType==='delivery_receipt'&&missing.length===0&&dup.length===0,'C7-4 '+id+' receipt frontmatter READY_FOR_REVIEW and exactly the ten required sections',{status,docType,missing,dup,headings:headingMatches});
 const tv=run(process.execPath,['src/cli.ts','task','validate','--task='+taskRel,'--json'],clone); let tvj=null;try{tvj=JSON.parse(tv.stdout);}catch{}; rec(tv.status===0&&tv.stderr===''&&tvj?.ok===true,'C7-4 '+id+' task validate exit 0 JSON',{status:tv.status,stderr:tv.stderr.slice(0,200),out:tv.stdout.slice(0,350)});
 const hc=run(process.execPath,['src/tools/receipt-helper.ts','check','--task='+taskRel,'--receipt='+receiptRel,'--json'],clone); let hcj=null;try{hcj=JSON.parse(hc.stdout);}catch{}; rec(hc.status===0&&hc.stderr===''&&hcj?.ok===true,'C7-4 '+id+' receipt-helper check exit 0 JSON',{status:hc.status,stderr:hc.stderr.slice(0,200),out:hc.stdout.slice(0,350)});
 const cr=run(process.execPath,['src/cli.ts','check-return','--task='+taskRel,'--receipt='+receiptRel,'--base='+base,'--json'],clone); let crj=null;try{crj=JSON.parse(cr.stdout);}catch{}; rec(cr.status===0&&cr.stderr===''&&crj?.ok===true,'C7-4 '+id+' check-return exit 0 JSON',{status:cr.status,stderr:cr.stderr.slice(0,200),out:cr.stdout.slice(0,500)});
 const dl=run(process.execPath,[DCLI,'delivery','check','--task='+taskRel,'--receipt='+receiptRel,'--base='+base,'--dir='+clone,'--json'],clone); let dlj=null;try{dlj=JSON.parse(dl.stdout);}catch{}; rec(dl.status===0&&dl.stderr===''&&dlj?.ok===true&&dlj?.boundary==='mechanical-preflight-only','C7-4 '+id+' D_BATCH flow delivery check exit 0 boundary mechanical-preflight-only',{status:dl.status,stderr:dl.stderr.slice(0,200),out:dl.stdout.slice(0,700)});
 deliverReports[id]={status:dl.status,json:dlj};
}
writeFileSync(join(WORK,'c7-results.json'),JSON.stringify({results,deliverReports},null,2));
console.log('SUMMARY '+JSON.stringify({total:results.length,failed})); console.log('WORK '+WORK); if(failed)process.exitCode=1;