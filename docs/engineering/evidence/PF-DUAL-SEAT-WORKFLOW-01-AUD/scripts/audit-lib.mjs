import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export function sha256(v){ return createHash('sha256').update(v).digest('hex'); }
export function git(cwd,args){ return execFileSync('git',args,{cwd,encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe']}).trim(); }
export function deliveryReceipt(id, changed){
  return ['---',`title: ${id}`,'doc_type: delivery_receipt','status: READY_FOR_REVIEW','owner: fixture','last_verified: 2026-12-23','verified_against: fixture-base','---','',`# Delivery ${id}`,'','Fixture receipt.','','## 验证证据','','- 先红: exit 1 (fixture)','- 后绿: exit 0 (fixture)','','## 逐条判据结论','','- C1: fixture criterion satisfied.','','## 变更文件','',...changed.map(c=>`- \`${c}\``),'','## 未验证','','Real model execution is not verified by this offline fixture.','','## 自决记录','','无','','## 需要人工复核','','无','','## 本次发现','','无新增','','## 经验系统交付检查','','无新增经验/知识/规则','','## 需要决定','','- needs: lead','- blocking: false','- question: Is the fixture ready?','- options: Accept or defer','- recommendation: Accept','- consequence: Fixture review can proceed','','## 派单预算','','- note: offline fixture only',''].join('\n');
}
export function reviewReceipt(id, changed, conclusion, style='next-line'){ const base=deliveryReceipt(id,changed); if(conclusion===null) return base; const section = style==='inline' ? [`## Review conclusion: ${conclusion}`,''] : ['## Review conclusion','',conclusion,'']; return base+'\n'+section.join('\n'); }
export function bookText(id, role){ return [`# Task book · ${id}`,'',`- Role: ${role}`,'','## Goal','','Offline fixture.','','## Acceptance criteria','','- C1: fixture.',''].join('\n'); }

export function buildFixture(opts={}){
  const root = mkdtempSync(join(tmpdir(),'pf-ds-audit-'));
  const flowHome = join(root,'flow-home'); mkdirSync(flowHome);
  const seed = join(root,'seed'); mkdirSync(seed);
  git(seed,['init','--quiet']); git(seed,['config','user.name','Fixture']); git(seed,['config','user.email','fixture@example.invalid']);
  writeFileSync(join(seed,'README.md'),'seed repository\n');
  mkdirSync(join(seed,'src'),{recursive:true});
  writeFileSync(join(seed,'src','feature.ts'),'export const feature = 1;\n');
  writeFileSync(join(seed,'.gitignore'),'node_modules\n');
  git(seed,['add','-A']); git(seed,['commit','--quiet','-m','seed baseline']);
  const baseSha = git(seed,['rev-parse','HEAD']);
  const builderDir = join(root,'builder');
  execFileSync('git',['clone','--quiet','--no-local',seed,builderDir],{env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
  git(builderDir,['config','user.name','Fake Builder']); git(builderDir,['config','user.email','builder@example.invalid']);
  const reviewerDir = join(root,'reviewer');
  const stateDir = join(root,'state');
  const eventLog = join(root,'events.jsonl');
  const builderId = opts.builderId ?? 'AUD-DS-BUILD';
  const reviewerId = opts.reviewerId ?? 'AUD-DS-REVIEW';
  const builderChanged = ['builder-change.txt', `docs/engineering/evidence/${builderId}/builder.md`];
  const reviewerChanged = [`docs/engineering/evidence/${reviewerId}/review.md`];
  const conclusion = opts.reviewerConclusion === undefined ? 'ACCEPTED_WITH_LIMITATION' : opts.reviewerConclusion;
  const builderReceipt = deliveryReceipt(builderId, builderChanged);
  const reviewerReceipt = reviewReceipt(reviewerId, reviewerChanged, conclusion, opts.reviewerConclusionStyle ?? 'next-line');
  const builderTaskPath = join(root,'builder-task.json');
  const reviewerTaskPath = join(root,'reviewer-task.json');
  const builderBookPath = join(root,'builder-book.md');
  const reviewerBookPath = join(root,'reviewer-book.md');
  const planPath = join(root,'plan.json');
  const plan = { schemaVersion:1, kind:'project-flow-dual-seat-plan', workflowId:'wf-'+builderId.toLowerCase(), baseSha,
    builder:{ seatId:'seat-builder', workdir:builderDir, taskPath:builderTaskPath, bookPath:builderBookPath },
    reviewer:{ seatId:'seat-reviewer', workdir:reviewerDir, taskPath:reviewerTaskPath, bookPath:reviewerBookPath } };
  const builderTask = { id:builderId, title:'Fixture builder '+builderId, role: opts.builderRole ?? 'builder', owner:'fixture', reviewer:'lead', risk:'L1', review_level:'L1',
    objective:'Create committed fixture change.', criteria:[{id:'C1',statement:'fixture'}],
    allowed_paths:[...builderChanged, `docs/engineering/evidence/${builderId}/**`, `docs/engineering/tasks/交付-${builderId}.md`],
    forbidden_paths:['src/**'], experience:{note:'Offline dual-seat fixture.'}, doc_impact:{note:'Fixture only.'},
    delivery:{ requireCommit:true, checkReturn:true, base:'HEAD' } };
  const reviewerTask = { id: opts.reviewerTaskId ?? reviewerId, title:'Fixture reviewer '+reviewerId, role: opts.reviewerRole ?? 'auditor', owner:'fixture', reviewer:'lead', risk:'L1', review_level:'L1', read_only:true,
    objective:'Review committed change.', criteria:[{id:'C1',statement:'fixture'}],
    allowed_paths:[...reviewerChanged, `docs/engineering/evidence/${reviewerId}/**`, `docs/engineering/tasks/交付-${reviewerId}.md`],
    forbidden_paths:['src/**'], experience:{note:'Offline dual-seat fixture.'}, doc_impact:{note:'Fixture only.'},
    delivery:{ requireCommit:false, checkReturn:true, base:'HEAD' } };
  const extra = opts.execPrelude ?? '';
  const sleepLine = opts.sleepMs ? `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,${opts.sleepMs});` : '';
  const builderLines = [
    "const fs=require('node:fs');const path=require('node:path');const cp=require('node:child_process');",
    'const receipt=process.argv[process.argv.length-1];',
    `const statePath=${JSON.stringify(join(stateDir,'state.json'))};`,
    "let stateStatus=null;try{stateStatus=JSON.parse(fs.readFileSync(statePath,'utf8')).status;}catch{}",
    sleepLine,
    `fs.appendFileSync(${JSON.stringify(eventLog)},JSON.stringify({seat:'builder',statusAtStart:stateStatus,cwd:process.cwd()})+'\\n');`,
    extra,
  ];
  const ba = opts.builderAction ?? 'commit';
  if(ba==='no-receipt'){ builderLines.push('process.exit(0);'); }
  else {
    builderLines.push(
      "fs.writeFileSync('builder-change.txt','built by fake builder\\n');",
      `fs.mkdirSync(${JSON.stringify('docs/engineering/evidence/'+builderId)},{recursive:true});`,
      `fs.writeFileSync(${JSON.stringify('docs/engineering/evidence/'+builderId+'/builder.md')},'builder evidence\\n');`,
      'fs.mkdirSync(path.dirname(receipt),{recursive:true});',
      `fs.writeFileSync(receipt,${JSON.stringify(builderReceipt)});`,
    );
    if(ba!=='write-no-commit'){
      builderLines.push("cp.execFileSync('git',['add','-A'],{stdio:'inherit'});","cp.execFileSync('git',['commit','--quiet','-m','builder fixture change'],{stdio:'inherit'});");
    }
    if(ba==='commit-then-dirty'){ builderLines.push("fs.writeFileSync('untracked.txt','dirty\\n');"); }
    builderLines.push(opts.builderTail ?? '');
  }
  const builderScript = builderLines.join('\n');
  const reviewerLines = [
    "const fs=require('node:fs');const path=require('node:path');const cp=require('node:child_process');",
    'const receipt=process.argv[process.argv.length-1];',
    `const statePath=${JSON.stringify(join(stateDir,'state.json'))};`,
    "let stateStatus=null;try{stateStatus=JSON.parse(fs.readFileSync(statePath,'utf8')).status;}catch{}",
    sleepLine,
    "let head='';try{head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}",
    "let seen='';try{seen=fs.readFileSync('builder-change.txt','utf8');}catch{}",
    "let common='';try{common=cp.execFileSync('git',['rev-parse','--git-common-dir'],{encoding:'utf8'}).trim();}catch{}",
    "const crypto=require('node:crypto');const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');",
    `let builderHead='';try{builderHead=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:${JSON.stringify(builderDir)},encoding:'utf8'}).trim();}catch{}`,
    `let builderReceiptSha='';try{builderReceiptSha=sha(${JSON.stringify(join(builderDir,'docs/engineering/tasks/交付-'+builderId+'.md'))});}catch{}`,
    `let builderResultSha='';try{builderResultSha=sha(${JSON.stringify(join(stateDir,'builder-result.json'))});}catch{}`,
    `fs.appendFileSync(${JSON.stringify(eventLog)},JSON.stringify({seat:'reviewer',statusAtStart:stateStatus,cwd:process.cwd(),head,seen:seen.trim(),common,builderHead,builderReceiptSha,builderResultSha})+'\\n');`,
  ];
  const ra = opts.reviewerAction ?? 'ok';
  if(ra==='ok' || ra==='write-source' || ra==='mutate-builder' || ra==='mutate-builder-result' || ra==='no-conclusion' || ra==='write-task-evidence-outside' || ra==='hang' || ra==='commit'){
    reviewerLines.push(
      `fs.mkdirSync(${JSON.stringify('docs/engineering/evidence/'+reviewerId)},{recursive:true});`,
      `fs.writeFileSync(${JSON.stringify('docs/engineering/evidence/'+reviewerId+'/review.md')},'head='+head+'\\nseen='+seen);`,
      'fs.mkdirSync(path.dirname(receipt),{recursive:true});',
      `fs.writeFileSync(receipt,${JSON.stringify(ra==='no-conclusion' ? deliveryReceipt(reviewerId, reviewerChanged) : reviewerReceipt)});`,
    );
  }
  if(ra==='write-source'){ reviewerLines.push("fs.writeFileSync('src/feature.ts','export const feature = 999;\\n');"); }
  if(ra==='delete-seed'){ reviewerLines.push("fs.unlinkSync('README.md');"); }
  if(ra==='write-other'){ reviewerLines.push("fs.writeFileSync('not-allowed.txt','x\\n');"); }
  if(ra==='mutate-builder'){ reviewerLines.push(`fs.writeFileSync(${JSON.stringify(join(builderDir,'tamper.txt'))},'tamper\\n');`); }
  if(ra==='mutate-builder-result'){ reviewerLines.push(`fs.writeFileSync(${JSON.stringify(join(stateDir,'builder-result.json'))},'{}','utf8');`); }
  if(ra==='commit'){ reviewerLines.push("cp.execFileSync('git',['-c','user.name=Fake Reviewer','-c','user.email=reviewer@example.invalid','add','-A'],{stdio:'inherit'});","cp.execFileSync('git',['-c','user.name=Fake Reviewer','-c','user.email=reviewer@example.invalid','commit','--quiet','-m','reviewer commits'],{stdio:'inherit'});"); }
  if(ra==='exit-nonzero'){ reviewerLines.push('process.exit(3);'); }
  if(ra==='hang'){ reviewerLines.push('Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,2000);'); }
  reviewerLines.push(opts.reviewerTail ?? '');
  const reviewerScript = reviewerLines.join('\n');
  const modelsPath = join(root, opts.modelsFileName ?? 'models.json');
  const modelsConfig = { schemaVersion:1,
    executors:{ 'builder-exec':{ command:[process.execPath,'-e',builderScript,'--','{receipt}'] },
      'reviewer-exec':{ command:[process.execPath,'-e',reviewerScript,'--','{receipt}'], ...(opts.reviewerReadOnly===false ? {} : {readOnly:true}) } },
    models:{ 'builder-model':{executor:'builder-exec',model:'fake-builder-model'}, 'reviewer-model':{executor:'reviewer-exec',model:'fake-reviewer-model'} },
    profiles:{ builder:{prefer:['builder-model']}, auditor:{prefer:['reviewer-model']}, reviewer:{prefer:['reviewer-model']} },
    roles:{ builder:'builder', auditor:'auditor', reviewer:'reviewer' }, retry:{maxAttempts:1} };
  writeFileSync(builderTaskPath, JSON.stringify(builderTask,null,2)+'\n');
  writeFileSync(reviewerTaskPath, JSON.stringify(reviewerTask,null,2)+'\n');
  writeFileSync(builderBookPath, bookText(builderId,'builder'));
  writeFileSync(reviewerBookPath, bookText(reviewerId,String(reviewerTask.role)));
  writeFileSync(planPath, JSON.stringify(plan,null,2)+'\n');
  writeFileSync(modelsPath, JSON.stringify(modelsConfig,null,2)+'\n');
  return { root, flowHome, seed, builderDir, reviewerDir, stateDir, eventLog, builderId, reviewerId, builderTaskPath, reviewerTaskPath, builderBookPath, reviewerBookPath, planPath, baseSha, plan, builderTask, reviewerTask, modelsPath, modelsConfig, builderChanged, reviewerChanged, builderReceipt, reviewerReceipt };
}

export function runCli(fx, cwd, args){ const cli=process.env.AUDIT_D_CLI; if(!cli) throw new Error('AUDIT_D_CLI missing'); const r=spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',env:{...process.env,FLOW_HOME:fx.flowHome, GIT_TERMINAL_PROMPT:'0'}}); return {exit:r.status,stdout:r.stdout,stderr:r.stderr}; }
export function events(fx){ if(!existsSync(fx.eventLog)) return []; return readFileSync(fx.eventLog,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)); }
export function snapshot(root){ const out={}; const walk=(d,b)=>{ for(const e of readdirSync(d,{withFileTypes:true}).sort((x,y)=>x.name.localeCompare(y.name))){ if(b===''&&e.name==='.git') continue; const a=join(d,e.name); const rel=b===''?e.name:b+'/'+e.name; const st=lstatSync(a); if(st.isSymbolicLink()) out[rel]='symlink:'+readFileSync(a,'utf8'); else if(st.isDirectory()) walk(a,rel); else if(st.isFile()) out[rel]=sha256(readFileSync(a)); else out[rel]='other'; } }; walk(root,''); return out; }
