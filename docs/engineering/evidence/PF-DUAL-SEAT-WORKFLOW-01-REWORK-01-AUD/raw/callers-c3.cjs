
// Independent C3 direct-caller fixture: flow run / flow model explain / flow dispatch.
// Usage: node callers-c3.cjs --cli=<root> --cmd=run|explain|dispatch|run-dry --case=<name> --role=auditor --readonly=0|1 --mixed=0|1 --estimate=0|1
const fs=require('node:fs'); const path=require('node:path'); const cp=require('node:child_process');
const argv=Object.fromEntries(process.argv.slice(2).map(a=>{const m=a.match(/^--([^=]+)=(.*)$/);return m?[m[1],m[2]]:[a.replace(/^--/,''),'1'];}));
const cliRoot=argv.cli, cmd=argv.cmd, role=argv.role||'auditor', readOnly=argv.readonly==='1', mixed=argv.mixed==='1', estimate=argv.estimate==='1';
const label=(argv.case||'run').replace(/[^a-z0-9-]/gi,'-');
const root=fs.mkdtempSync(path.join('/private/tmp/aud-rew-01/fixtures',label+'-'));
const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_ASKPASS:'true',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null'};
delete env.GIT_DIR; delete env.GIT_WORK_TREE;
const git=(cwd,a)=>cp.execFileSync('git',a,{cwd,encoding:'utf8',env}).trim();
const write=(p,s)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s);};
const repo=path.join(root,'repo'); fs.mkdirSync(repo);
git(repo,['init','--quiet']); git(repo,['config','user.name','Fixture']); git(repo,['config','user.email','fixture@example.invalid']);
write(path.join(repo,'README.md'),'caller fixture\n'); git(repo,['add','-A']); git(repo,['commit','--quiet','-m','seed']);
const eventLog=path.join(root,'events.jsonl');
const execScript="const fs=require('fs');fs.appendFileSync("+JSON.stringify(eventLog)+",JSON.stringify({argv:process.argv,cwd:process.cwd()})+'\\n');";
const executors={
  'aud-ro-exec':{command:[process.execPath,'-e',execScript],readOnly:true},
  'aud-rw-exec':{command:[process.execPath,'-e',execScript],...(readOnly?{readOnly:true}:{})},
};
const models={
  'aud-model':{executor:'aud-rw-exec',model:'fake-aud'},
  'aud-ro-model':{executor:'aud-ro-exec',model:'fake-aud-ro'},
};
const prefer=(mixed)?['aud-ro-model','aud-model']:['aud-model'];
const modelsConfig={schemaVersion:1,executors,models,profiles:{auditor:{prefer},reviewer:{prefer}},roles:{auditor:'auditor',reviewer:'reviewer'},retry:{maxAttempts:1}};
const task={
  id:'CALLER-'+role.toUpperCase(), title:'Caller fixture '+role, role, owner:'fixture', reviewer:'lead', risk:'L1', review_level:'L1', read_only:true,
  objective:'Fixture task for direct runTask callers.', criteria:[{id:'C1',statement:'Fixture criterion.'}],
  allowed_paths:['docs/engineering/tasks/交付-CALLER-'+role.toUpperCase()+'.md','docs/engineering/evidence/CALLER-'+role.toUpperCase()+'/**'], forbidden_paths:['src/**'],
  experience:{note:'Offline fixture.'}, doc_impact:{note:'Fixture only.'},
  delivery:{requireCommit:false,checkReturn:false,base:'HEAD'},
};
if (estimate) task.estimate={minutes:5,basis:'fixture',primary: mixed?'aud-ro-model':'aud-model'};
const taskPath=path.join(root,role+'-task.json'); const modelsPath=path.join(root,'models.json');
write(taskPath,JSON.stringify(task,null,2)); write(modelsPath,JSON.stringify(modelsConfig,null,2));
let args;
if (cmd==='run') args=['run','--task='+taskPath,'--models='+modelsPath,'--dir='+repo,'--json'];
else if (cmd==='run-dry') args=['run','--task='+taskPath,'--models='+modelsPath,'--dir='+repo,'--dry-run','--json'];
else if (cmd==='explain') args=['model','explain','--task='+taskPath,'--models='+modelsPath,'--dir='+repo,'--json'];
else if (cmd==='dispatch') args=['dispatch','--task='+taskPath];
else throw new Error('cmd');
const t0=Date.now();
const res=cp.spawnSync(process.execPath,[path.join(cliRoot,'src/cli.ts'),...args],{cwd:repo,encoding:'utf8',env:{...env,FLOW_HOME:path.join(root,'flow-home')},maxBuffer:20*1024*1024});
const durationMs=Date.now()-t0;
const events=fs.existsSync(eventLog)?fs.readFileSync(eventLog,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
const ledger=path.join(repo,'docs/engineering/evidence/agent-runs.jsonl');
const docsDirExists=fs.existsSync(path.join(repo,'docs'));
const summary={case:label,cliCommit:path.basename(cliRoot),cmd,role,readOnly,mixed,estimate,exitCode:res.status,signal:res.signal,durationMs,cwd:repo,
  argv:args,executorInvocations:events.length,events,ledgerExists:fs.existsSync(ledger),docsDirExists,
  stdout:res.stdout,stderr:res.stderr};
fs.writeFileSync(path.join(root,'result.json'),JSON.stringify(summary,null,2));
fs.mkdirSync('/private/tmp/aud-rew-01/results',{recursive:true});
fs.writeFileSync('/private/tmp/aud-rew-01/results/'+label+'.json',JSON.stringify(summary,null,2));
let parsed=null; try{parsed=JSON.parse(res.stdout.trim().split('\n').pop());}catch{}
console.log(JSON.stringify({case:label,exit:res.status,executorInvocations:events.length,ledger:fs.existsSync(ledger),docs:docsDirExists,ok:parsed?parsed.ok:null,error:parsed&&parsed.error?parsed.error.code:null,errorMessage:parsed&&parsed.error?parsed.error.message:null,dur:durationMs,tail:res.stdout.slice(0,400)+(res.stderr?(' | stderr='+res.stderr.slice(0,300)):'')},null,0));
