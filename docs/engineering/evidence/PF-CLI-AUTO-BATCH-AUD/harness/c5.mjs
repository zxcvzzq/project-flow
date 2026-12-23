import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, lstatSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
const WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2';
const OLD='/private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c5-oldcode';
const CLI_NEW=join(WT,'src/cli.ts'); const CLI_OLD=join(OLD,'src/cli.ts');
const WORK=mkdtempSync('/private/tmp/pf-aud-c5-');
const FLOW_HOME=join(WORK,'flow-home'); mkdirSync(FLOW_HOME);
const results=[]; let failed=0;
function sha(x){return createHash('sha256').update(x).digest('hex');}
function rec(ok,name,detail){results.push({name,ok:!!ok,detail}); console.log((ok?'PASS ':'FAIL ')+name+(ok?'':' '+JSON.stringify(detail).slice(0,1600))); if(!ok)failed++;}
function run(cli,args,cwd=WT,extraEnv={}){const r=spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',env:{...process.env,FLOW_HOME,...extraEnv},maxBuffer:64*1024*1024}); if(r.error)throw r.error; return {status:r.status,stdout:r.stdout??'',stderr:r.stderr??''};}
const n=(args,cwd=WT)=>run(CLI_NEW,args,cwd); const o=(args,cwd=WT)=>run(CLI_OLD,args,cwd);
function git(dir,args){const r=spawnSync('git',args,{cwd:dir,encoding:'utf8'}); if(r.status!==0)throw new Error('git '+args.join(' ')+' failed: '+r.stderr); return r.stdout.trim();}
function pairRead(label,args,cwd,expectStatus){const a=n(args,cwd), b=o(args,cwd); const same=a.status===b.status&&a.stdout===b.stdout&&a.stderr===b.stderr; rec(same,label,{new:{status:a.status,stdout:a.stdout.slice(0,250),stderr:a.stderr.slice(0,250)},old:{status:b.status,stdout:b.stdout.slice(0,250),stderr:b.stderr.slice(0,250)}}); if(expectStatus!==undefined) rec(a.status===expectStatus,label+' expected exit '+expectStatus,{status:a.status,stdout:a.stdout.slice(0,300),stderr:a.stderr.slice(0,300)}); return a;}
function snapshot(dir){const rows=[]; const walk=(d,rel)=>{for(const name of readdirSync(d).sort()){if(!rel && name==='.git') continue; const p=join(d,name), r=rel?rel+'/'+name:name; const st=lstatSync(p); if(st.isDirectory()){rows.push(r+'|dir'); walk(p,r);} else if(st.isSymbolicLink()) rows.push(r+'|link|'+readFileSync(p).toString('hex')); else rows.push(r+'|'+st.size+'|'+sha(readFileSync(p)));}}; walk(dir,''); return rows;}
function writeF(root,rel,data){const p=join(root,rel); mkdirSync(dirname(p),{recursive:true}); writeFileSync(p,data);}
// ---------- fixture built via legacy task new; compare old/new execution ----------
const repo=mkdtempSync(join(WORK,'repo-'));
git(repo,['init','-q','-b','main']); git(repo,['config','user.name','PF Auditor']); git(repo,['config','user.email','auditor@example.invalid']); git(repo,['config','commit.gpgsign','false']);
writeF(repo,'seed.txt','seed\n'); git(repo,['add','seed.txt']); git(repo,['commit','-q','-m','seed']);
const taskId='PF-C5-FIX'; const taskRel='docs/engineering/tasks/'+taskId+'.task.json'; const taskPath=join(repo,taskRel);
const tnArgs=['task','new','--id='+taskId,'--role=builder','--commit=HEAD','--dir='+repo,'--json'];
const tnNew=n(tnArgs,repo); const newTaskBytes=existsSync(taskPath)?readFileSync(taskPath):null;
rec(tnNew.status===0&&tnNew.stderr===''&&newTaskBytes!==null,'C5-new task new exit 0 JSON empty stderr writes task',{status:tnNew.status,stderr:tnNew.stderr,stdout:tnNew.stdout.slice(0,300)});
if(existsSync(taskPath))rmSync(taskPath);
const tnOld=o(tnArgs,repo); const oldTaskBytes=existsSync(taskPath)?readFileSync(taskPath):null;
rec(tnOld.status===tnNew.status&&tnOld.stdout===tnNew.stdout&&tnOld.stderr===tnNew.stderr&&newTaskBytes?.equals(oldTaskBytes),'C5-1 task new default JSON output/exit and file bytes identical S_W2 vs D_BATCH',{nStatus:tnNew.status,oStatus:tnOld.status,nOut:tnNew.stdout.slice(0,250),oOut:tnOld.stdout.slice(0,250),nErr:tnNew.stderr,oErr:tnOld.stderr});
if(newTaskBytes!==null) writeFileSync(taskPath,newTaskBytes);
git(repo,['add','-A']); git(repo,['commit','-q','-m','setup task package']); const base2=git(repo,['rev-parse','HEAD']);
if(!existsSync(taskPath))throw new Error('task file missing after task new');
pairRead('C5-2 task validate default human output/exit equal',['task','validate','--task='+taskPath,'--dir='+repo],repo,0);
pairRead('C5-2 task validate --json output/exit equal',['task','validate','--task='+taskPath,'--dir='+repo,'--json'],repo,0);
const srcFile=join(WORK,'fixture-source.md'); writeFileSync(srcFile,'evidence fixture content\n');
const eaArgs=['evidence','add','--from='+srcFile,'--topic=fixture','--date=2026-12-23','--command=fixture','--dir='+repo,'--json'];
const eaNew=n(eaArgs,repo); const snapNew=snapshot(repo);
rec(eaNew.status===0&&eaNew.stderr===''&&snapNew.some(x=>x.includes('fixture-2026-12-23')),'C5-3 evidence add new exit 0 and writes entry',{status:eaNew.status,stderr:eaNew.stderr,stdout:eaNew.stdout.slice(0,400)});
git(repo,['reset','--hard',base2]); git(repo,['clean','-fd']);
const eaOld=o(eaArgs,repo); const snapOld=snapshot(repo);
rec(eaOld.status===eaNew.status&&eaOld.stdout===eaNew.stdout&&eaOld.stderr===eaNew.stderr&&JSON.stringify(snapOld)===JSON.stringify(snapNew),'C5-3 evidence add default JSON output/exit/files identical S_W2 vs D_BATCH',{nStatus:eaNew.status,oStatus:eaOld.status,nOut:eaNew.stdout.slice(0,300),oOut:eaOld.stdout.slice(0,300),nErr:eaNew.stderr,oErr:eaOld.stderr});
git(repo,['reset','--hard',base2]); git(repo,['clean','-fd']); const eaNew2=n(eaArgs,repo); if(eaNew2.status!==0) throw new Error('restore evidence add failed '+eaNew2.stdout);
pairRead('C5-4 evidence list --json equal',['evidence','list','--dir='+repo,'--json'],repo,0);
pairRead('C5-4 evidence list default human equal',['evidence','list','--dir='+repo],repo,0);
pairRead('C5-5 evidence verify --json equal',['evidence','verify','--dir='+repo,'--json'],repo,0);
pairRead('C5-5 evidence verify default human equal',['evidence','verify','--dir='+repo],repo,0);
// receipt fixture for check-return: reset after evidence-add comparisons, then add one allowed file
const receiptRel='docs/engineering/tasks/交付-'+taskId+'.md'; const receiptPath=join(repo,receiptRel);
git(repo,['reset','--hard',base2]); git(repo,['clean','-fd']);
const allowedNoteRel='docs/engineering/evidence/'+taskId+'/note.md'; writeF(repo,allowedNoteRel,'audit regression fixture note\n'); const changed=[allowedNoteRel];
const sections=[['一句话结果','fixture 交付记录，仅用于既有 check-return 回归。'],['变更文件',changed.map(p=>'- `'+p+'`').join('\n')],['逐条判据结论','| Criterion | Verdict | Evidence |\n|---|---|---|\n| C1 | met | fixture evidence |'],['验证证据','先红 exit 1；修正夹具后后绿 exit 0。'],['未验证','无'],['自决记录','无'],['需要人工复核','无'],['需要决定','无'],['经验系统交付检查','采纳 fixture note。'],['本次发现','无新增']];
let receipt='---\ntitle: 交付夹具 '+taskId+'\ndoc_type: delivery_receipt\nstatus: READY_FOR_REVIEW\nowner: builder-fixture\nlast_verified: 2026-12-23\nverified_against: '+base2+'\n---\n\n'; for(const [h,b] of sections) receipt+='## '+h+'\n'+b+'\n\n'; writeFileSync(receiptPath,receipt);
const crArgs=['check-return','--task='+taskPath,'--receipt='+receiptPath,'--repo='+repo,'--base='+base2,'--json'];
const crNew=pairRead('C5-6 check-return --json output/exit equal',crArgs,repo,0);
pairRead('C5-6 check-return default human output/exit equal',['check-return','--task='+taskPath,'--receipt='+receiptPath,'--repo='+repo,'--base='+base2],repo,0);
pairRead('C5-7 brief default output/exit equal',['brief','--task='+taskPath],repo,0);
pairRead('C5-8 dispatch default full output/exit equal',['dispatch','--task='+taskPath],repo,0);
// ---------- role-view with a compiled contract fixture (compile by D_BATCH, then compare old/new commands) ----------
const { canonicalAuthoringTaskBookDigest } = await import(pathToFileURL(join(WT,'src/core/authoring-source-evidence.ts')).href);
const ZERO='0'.repeat(64);
function signPair(task,book){const draft=JSON.parse(JSON.stringify(task)); draft.authoring.content_sha256=ZERO; const taskZeroRaw=JSON.stringify(draft,null,2); if(!/^  content_sha256: [0-9a-f]{64}$/mu.test(book))throw new Error('book has no digest line'); const zeroBook=book.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu,'$1'+ZERO); const digest=canonicalAuthoringTaskBookDigest(taskZeroRaw,zeroBook); const taskRaw=taskZeroRaw.replace('\"content_sha256\": \"'+ZERO+'\"','\"content_sha256\": \"'+digest+'\"'); const bookRaw=zeroBook.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu,'$1'+digest); return {task:JSON.parse(taskRaw),taskRaw,bookRaw,digest};}
const cfRepo=mkdtempSync(join(WORK,'cfrepo-')); git(cfRepo,['init','-q','-b','main']); git(cfRepo,['config','user.name','PF Auditor']); git(cfRepo,['config','user.email','auditor@example.invalid']); git(cfRepo,['config','commit.gpgsign','false']); writeF(cfRepo,'source.txt','source\n'); git(cfRepo,['add','source.txt']); git(cfRepo,['commit','-q','-m','source']); const sourceHead=git(cfRepo,['rev-parse','HEAD']); const sourceTree=git(cfRepo,['rev-parse','HEAD^{tree}']); writeF(cfRepo,'advance.txt','advance\n'); git(cfRepo,['add','advance.txt']); git(cfRepo,['commit','-q','-m','advance']);
const exTask=JSON.parse(readFileSync(join(WT,'docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json'),'utf8')); exTask.repo={...exTask.repo,path:cfRepo,branch:'main',head:sourceHead,tree:sourceTree}; const exSigned=signPair(exTask,readFileSync(join(WT,'docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md'),'utf8'));
const runtime={schemaVersion:1,taskId:exSigned.task.id,planVersion:exSigned.task.plan_version,dispatchId:'dispatch-c5-aud-001',role:exSigned.task.role,workdir:cfRepo,sourceHead,sourceTree,baseline:sourceHead,budget:{approvedMinutes:120,approvedExtensionMinutes:60,approvalRef:'approval-c5-aud-001'}};
const cfDir=mkdtempSync(join(WORK,'cfwork-')); const cfTask=join(cfDir,'task.json'), cfBook=join(cfDir,'book.md'), cfRuntime=join(cfDir,'runtime.json'), cfContract=join(cfDir,'contract.md'), cfView=join(cfDir,'view.json'); writeFileSync(cfTask,exSigned.taskRaw); writeFileSync(cfBook,exSigned.bookRaw); writeFileSync(cfRuntime,JSON.stringify(runtime,null,2)+'\n');
const cc=n(['contract','compile','--task='+cfTask,'--book='+cfBook,'--runtime='+cfRuntime,'--out='+cfContract,'--json'],cfDir); rec(cc.status===0&&cc.stderr==='', 'C5 fixture contract compile via D_BATCH exit 0',{status:cc.status,stdout:cc.stdout.slice(0,400),stderr:cc.stderr});
function rvPair(json){const missing=existsSync(cfView); if(missing)rmSync(cfView); const args=['role-view','compile','--contract='+cfContract,'--role=builder','--out='+cfView]; if(json)args.push('--json'); const a=n(args,cfDir); const va=existsSync(cfView)?readFileSync(cfView):null; if(existsSync(cfView))rmSync(cfView); const b=o(args,cfDir); const vb=existsSync(cfView)?readFileSync(cfView):null; const same=a.status===b.status&&a.stdout===b.stdout&&a.stderr===b.stderr&&va!==null&&vb!==null&&va.equals(vb); rec(same,'C5-9 role-view compile '+(json?'json':'default human')+' output/exit/file bytes equal',{nStatus:a.status,oStatus:b.status,nOut:a.stdout.slice(0,250),oOut:b.stdout.slice(0,250),nErr:a.stderr.slice(0,250),oErr:b.stderr.slice(0,250),nLen:va?.length,oLen:vb?.length}); if(!vb||!va) throw new Error('role-view view missing'); if(va&&vb&&!va.equals(vb)) writeFileSync(cfView,vb); }
rvPair(false); rvPair(true);
if(!existsSync(cfView)) throw new Error('role-view view missing after compare');
pairRead('C5-9b role-view check --json equal',['role-view','check','--contract='+cfContract,'--role=builder','--view='+cfView,'--json'],cfDir,0);
pairRead('C5-8b dispatch default full on authoring fixture equal',['dispatch','--task='+cfTask,'--book='+cfBook],cfDir,0);
pairRead('C5-10 dual-seat status --json equal',['dual-seat','status','--state-dir='+join(WORK,'dual-empty'),'--json'],WT);
pairRead('C5-10 dual-seat status default human equal',['dual-seat','status','--state-dir='+join(WORK,'dual-empty')],WT);
pairRead('C5-11 version --json equal',['version','--json'],WT,0);
pairRead('C5-11 version default human equal',['version'],WT,0);
// ---------- C5 error contract for all 5 new CLI capabilities ----------
function errCase(label,args,forbiddenOut){const r=n(args,WT); const noStack=!/\n\s+at\s/.test(r.stdout+r.stderr)&&!/\bTypeError:|\bReferenceError:|\bSyntaxError:/.test(r.stdout+r.stderr); let j=null;try{j=JSON.parse(r.stdout.trim());}catch{}; const ok=r.status===2&&r.stderr===''&&j?.schemaVersion===1&&j?.ok===false&&typeof j?.error?.code==='string'&&noStack&&(!forbiddenOut||!existsSync(forbiddenOut)); rec(ok,label,{status:r.status,stderr:r.stderr.slice(0,250),stdout:r.stdout.slice(0,500),forbiddenOutExists:forbiddenOut?existsSync(forbiddenOut):undefined});}
const badJson=join(WORK,'bad.json'); writeFileSync(badJson,'{not-json\n'); const missing=join(WORK,'does-not-exist.json');
// delivery check
errCase('C5-E1 delivery missing required flags exit2 JSON empty stderr',['delivery','check','--json']);
errCase('C5-E1 delivery unknown flag exit2',['delivery','check','--task='+taskPath,'--receipt='+receiptPath,'--base='+base2,'--json','--unknown-flag']);
errCase('C5-E1 delivery empty value exit2',['delivery','check','--task=','--receipt='+receiptPath,'--base='+base2,'--json']);
errCase('C5-E1 delivery bad/missing file exit2',['delivery','check','--task='+missing,'--receipt='+receiptPath,'--base='+base2,'--json']);
errCase('C5-E1 delivery invalid JSON exit2',['delivery','check','--task='+badJson,'--receipt='+receiptPath,'--base='+base2,'--json']);
// task preflight
errCase('C5-E2 preflight missing required flags exit2 JSON empty stderr',['task','preflight','--json']);
errCase('C5-E2 preflight unknown flag exit2',['task','preflight','--task='+taskPath,'--json','--unknown-flag']);
errCase('C5-E2 preflight empty value exit2',['task','preflight','--task=','--json']);
errCase('C5-E2 preflight bad/missing file exit2',['task','preflight','--task='+missing,'--json']);
errCase('C5-E2 preflight invalid JSON exit2',['task','preflight','--task='+badJson,'--json']);
// evidence manifest: create & verify
errCase('C5-E3 manifest create missing required flags exit2 JSON empty stderr',['evidence','manifest','create','--json']);
const eUnknownOut=join(WORK,'unknown-exclude-out.json'); errCase('C5-E3 manifest create unknown flag exit2',['evidence','manifest','create','--root='+repo,'--out='+eUnknownOut,'--json','--unknown-flag'],eUnknownOut);
const eEmptyOut=join(WORK,'empty-root-out.json'); errCase('C5-E3 manifest create empty value exit2',['evidence','manifest','create','--root=','--out='+eEmptyOut,'--json'],eEmptyOut);
errCase('C5-E3 manifest verify missing required flags exit2',['evidence','manifest','verify','--json']);
errCase('C5-E3 manifest verify bad/missing file exit2',['evidence','manifest','verify','--root='+repo,'--manifest='+missing,'--json']);
errCase('C5-E3 manifest verify invalid JSON exit2',['evidence','manifest','verify','--root='+repo,'--manifest='+badJson,'--json']);
errCase('C5-E3 manifest verify unknown flag exit2',['evidence','manifest','verify','--root='+repo,'--manifest='+badJson,'--json','--unknown-flag']);
errCase('C5-E3 manifest verify empty value exit2',['evidence','manifest','verify','--root=','--manifest='+badJson,'--json']);
// contract compile & check
errCase('C5-E4 contract missing required flags exit2 JSON empty stderr',['contract','compile','--json']);
const cUnknownOut=join(WORK,'contract-unknown.ct'); errCase('C5-E4 contract unknown flag exit2',['contract','compile','--task='+cfTask,'--book='+cfBook,'--runtime='+cfRuntime,'--out='+cUnknownOut,'--json','--unknown-flag'],cUnknownOut);
const cEmptyOut=join(WORK,'contract-empty.ct'); errCase('C5-E4 contract empty value exit2',['contract','compile','--task=','--book='+cfBook,'--runtime='+cfRuntime,'--out='+cEmptyOut,'--json'],cEmptyOut);
const cMissingOut=join(WORK,'contract-missing.ct'); errCase('C5-E4 contract bad/missing file exit2',['contract','compile','--task='+missing,'--book='+cfBook,'--runtime='+cfRuntime,'--out='+cMissingOut,'--json'],cMissingOut);
const cBadOut=join(WORK,'contract-badjson.ct'); errCase('C5-E4 contract invalid JSON exit2',['contract','compile','--task='+badJson,'--book='+cfBook,'--runtime='+cfRuntime,'--out='+cBadOut,'--json'],cBadOut);
errCase('C5-E4 contract check missing required flags exit2',['contract','check','--json']);
// receipt skeleton & check
errCase('C5-E5 receipt missing required flags exit2 JSON empty stderr',['receipt','skeleton','--json']);
const rUnknownOut=join(WORK,'receipt-unknown.md'); errCase('C5-E5 receipt unknown flag exit2',['receipt','skeleton','--task='+taskPath,'--out='+rUnknownOut,'--json','--unknown-flag'],rUnknownOut);
const rEmptyOut=join(WORK,'receipt-empty.md'); errCase('C5-E5 receipt empty value exit2',['receipt','skeleton','--task=','--out='+rEmptyOut,'--json'],rEmptyOut);
const rMissingOut=join(WORK,'receipt-missing.md'); errCase('C5-E5 receipt bad/missing file exit2',['receipt','skeleton','--task='+missing,'--out='+rMissingOut,'--json'],rMissingOut);
const rBadOut=join(WORK,'receipt-badjson.md'); errCase('C5-E5 receipt invalid JSON exit2',['receipt','skeleton','--task='+badJson,'--out='+rBadOut,'--json'],rBadOut);
errCase('C5-E5 receipt check missing required flags exit2',['receipt','check','--json']);
console.log('SUMMARY '+JSON.stringify({total:results.length,failed})); writeFileSync(join(WORK,'c5-results.json'),JSON.stringify(results,null,2)); if(failed)process.exitCode=1; console.log('WORK '+WORK);