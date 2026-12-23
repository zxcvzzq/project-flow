
const fs=require('node:fs'); const path=require('node:path'); const cp=require('node:child_process');
const argv=Object.fromEntries(process.argv.slice(2).map(a=>{const m=a.match(/^--([^=]+)=(.*)$/);return m?[m[1],m[2]]:[a.replace(/^--/,''),'1'];}));
const rest=process.argv.slice(3);
const gen=cp.execFileSync(process.execPath,[path.join(__dirname,'fixture-c2.cjs'),...rest],{encoding:'utf8'});
const payload=JSON.parse(gen.trim().split('\n').pop());
const env={...process.env,FLOW_HOME:path.join(payload.root,'flow-home'),GIT_TERMINAL_PROMPT:'0'};
const cliArgs=[path.join(payload.cli,'src/cli.ts'),'dual-seat','run','--plan='+payload.planPath,'--state-dir='+payload.stateDir,'--models='+payload.modelsPath,'--json'];
const t0=Date.now();
const res=cp.spawnSync(process.execPath,cliArgs,{cwd:payload.root,encoding:'utf8',env,maxBuffer:20*1024*1024});
const durationMs=Date.now()-t0;
function readJson(p){try{return JSON.parse(fs.readFileSync(p,'utf8'));}catch{return null;}}
const events=fs.existsSync(payload.eventLog)?fs.readFileSync(payload.eventLog,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
const state=readJson(path.join(payload.stateDir,'state.json'));
const marker=fs.existsSync(path.join(payload.reviewerDir,'docs/engineering/evidence/DS-FAKE-REVIEW/review.md'));
const summary={
  case:argv.case||payload.label,
  cliCommit: path.basename(payload.cli),
  fixtureArgs: rest,
  cwd: payload.root,
  argv:[process.execPath,...cliArgs].map((s,i)=>i===1?path.relative(payload.root,s):s),
  exitCode:res.status,
  signal:res.signal,
  durationMs,
  builderEvents:events.filter(e=>e.seat==='builder').length,
  reviewerEvents:events.filter(e=>e.seat==='reviewer').length,
  reviewerMarkerExists:marker,
  stateStatus:state?state.status:null,
  stateFailure:state?null:undefined,
  stateFailedTop:state&&state.failed?state.failed:null,
  stateKeys:state?Object.keys(state):null,
  events,
  stdout:res.stdout,
  stderr:res.stderr,
};
fs.writeFileSync(path.join(payload.root,'result.json'),JSON.stringify(summary,null,2));
const outdir='/private/tmp/aud-rew-01/results'; fs.mkdirSync(outdir,{recursive:true});
fs.writeFileSync(path.join(outdir,summary.case+'.json'),JSON.stringify(summary,null,2));
console.log(JSON.stringify({case:summary.case,exitCode:summary.exitCode,durationMs,reviewerEvents:summary.reviewerEvents,builderEvents:summary.builderEvents,marker:summary.reviewerMarkerExists,status:summary.stateStatus,failed:summary.stateFailedTop&&{phase:summary.stateFailedTop.phase,code:summary.stateFailedTop.code,message:summary.stateFailedTop.message},stdoutTail:res.stdout.slice(-600),stderrTail:res.stderr.slice(-400)},null,1));
