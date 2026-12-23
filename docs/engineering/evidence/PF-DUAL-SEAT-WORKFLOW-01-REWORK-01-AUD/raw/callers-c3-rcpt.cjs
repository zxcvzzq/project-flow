
// Independent C3 flow run readOnly positive-control fixture (writes a delivery receipt).
const fs=require('node:fs'); const path=require('node:path'); const cp=require('node:child_process');
const argv=Object.fromEntries(process.argv.slice(2).map(a=>{const m=a.match(/^--([^=]+)=(.*)$/);return m?[m[1],m[2]]:[a.replace(/^--/,''),'1'];}));
const cliRoot=argv.cli, role=argv.role||'auditor';
const label=(argv.case||'run-rcpt').replace(/[^a-z0-9-]/gi,'-');
const root=fs.mkdtempSync(path.join('/private/tmp/aud-rew-01/fixtures',label+'-'));
const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_ASKPASS:'true',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null'};
delete env.GIT_DIR; delete env.GIT_WORK_TREE;
const git=(cwd,a)=>cp.execFileSync('git',a,{cwd,encoding:'utf8',env}).trim();
const write=(p,s)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s);};
const repo=path.join(root,'repo'); fs.mkdirSync(repo);
git(repo,['init','--quiet']); git(repo,['config','user.name','Fixture']); git(repo,['config','user.email','fixture@example.invalid']);
write(path.join(repo,'README.md'),'caller fixture\n'); git(repo,['add','-A']); git(repo,['commit','--quiet','-m','seed']);
const eventLog=path.join(root,'events.jsonl');
const id='CALLER-'+role.toUpperCase();
const receiptText=['---','title: '+id,'doc_type: delivery_receipt','status: READY_FOR_REVIEW','owner: fixture','last_verified: 2026-12-23','verified_against: fixture','---','',
 '# Delivery '+id,'','## 一句话结果','','fixture','','## 验证证据','','- 先红: exit 1 (fixture placeholder)','- 后绿: exit 0 (fixture placeholder)','','## 逐条判据结论','','- C1: fixture satisfied.','','## 变更文件','','- \`docs/engineering/tasks/交付-'+id+'.md\`','',
 '## 未验证','','fixture','','## 自决记录','','无','','## 需要人工复核','','无','','## 本次发现','','无新增','','## 经验系统交付检查','','无新增','','## 需要决定','','- needs: lead','- blocking: false','- question: fixture?','- options: a','- recommendation: a','- consequence: fixture','','## 派单预算','','- note: offline fixture only','','## Review conclusion','','ACCEPTED','','fixture conclusion',''].join('\n');
const fakeExec = [
 "const fs=require('fs');const path=require('path');",
 "fs.appendFileSync("+JSON.stringify(eventLog)+",JSON.stringify({argv:process.argv,cwd:process.cwd()})+'\\n');",
 "fs.mkdirSync('docs/engineering/tasks',{recursive:true});",
 "fs.writeFileSync("+JSON.stringify('docs/engineering/tasks/交付-'+id+'.md')+","+JSON.stringify(receiptText)+");",
].join('\n');
const fakeExecPath=path.join(root,'fake-exec.cjs');
write(fakeExecPath,fakeExec);
const modelsConfig={schemaVersion:1,
 executors:{'aud-ro-exec':{command:[process.execPath,fakeExecPath],readOnly:true}},
 models:{'aud-model':{executor:'aud-ro-exec',model:'fake-aud-ro'}},
 profiles:{auditor:{prefer:['aud-model']},reviewer:{prefer:['aud-model']}},
 roles:{auditor:'auditor',reviewer:'reviewer'},retry:{maxAttempts:1}};
const task={id,title:'Caller fixture '+role,role,owner:'fixture',reviewer:'lead',risk:'L1',review_level:'L1',read_only:true,
 objective:'Fixture task for direct flow run caller.',criteria:[{id:'C1',statement:'Fixture criterion.'}],
 allowed_paths:['docs/engineering/tasks/交付-'+id+'.md'],forbidden_paths:['src/**'],
 experience:{note:'Offline fixture.'},doc_impact:{note:'Fixture only.'},
 delivery:{requireCommit:false,checkReturn:true,base:'HEAD'}};
const taskPath=path.join(root,role+'-task.json'); const modelsPath=path.join(root,'models.json');
write(taskPath,JSON.stringify(task,null,2)); write(modelsPath,JSON.stringify(modelsConfig,null,2));
const args=['run','--task='+taskPath,'--models='+modelsPath,'--dir='+repo,'--json'];
const t0=Date.now();
const res=cp.spawnSync(process.execPath,[path.join(cliRoot,'src/cli.ts'),...args],{cwd:repo,encoding:'utf8',env:{...env,FLOW_HOME:path.join(root,'flow-home')},maxBuffer:20*1024*1024});
const durationMs=Date.now()-t0;
const events=fs.existsSync(eventLog)?fs.readFileSync(eventLog,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
const summary={case:label,cliCommit:path.basename(cliRoot),cmd:'run',role,exitCode:res.status,durationMs,cwd:repo,argv:args,executorInvocations:events.length,events,stdout:res.stdout,stderr:res.stderr};
fs.writeFileSync(path.join(root,'result.json'),JSON.stringify(summary,null,2));
fs.writeFileSync('/private/tmp/aud-rew-01/results/'+label+'.json',JSON.stringify(summary,null,2));
let parsed=null; try{parsed=JSON.parse(res.stdout.trim().split('\n').pop());}catch{}
console.log(JSON.stringify({case:label,exit:res.status,executorInvocations:events.length,ok:parsed?parsed.ok:null,delivered:parsed?parsed.delivered:null,error:parsed&&parsed.error?parsed.error.code:null,tail:res.stdout.slice(-500)}));
