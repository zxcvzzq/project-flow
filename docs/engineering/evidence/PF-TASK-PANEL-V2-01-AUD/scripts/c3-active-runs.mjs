import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { createHash } from 'node:crypto';
const ROOT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-aud';
const CLI=join(ROOT,'src','cli.ts');
const { runnerLedgerPaths } = await import('file://'+join(ROOT,'src','core','agent-runs.ts'));
const base=process.argv[2];
const repo=mkdtempSync(join(base,'c3-repo-')); const flowHome=mkdtempSync(join(base,'c3-home-')); const env={...process.env,FLOW_HOME:flowHome};
function put(root,rel,content){ const p=join(root,rel); mkdirSync(dirname(p),{recursive:true}); writeFileSync(p,content); }
const ids=['ACT-1','ACT-2','EXT-1','SCHED-1'];
for(const id of ids) put(repo,'docs/engineering/tasks/'+id+'.task.json',JSON.stringify({id,title:'Task '+id,role:'builder',depends_on_steps:[]},null,2)+'\n');
put(repo,'docs/engineering/plans/next-phase-20261010/README.md',['# Plan','',...ids.map(id=>'- docs/engineering/tasks/'+id+'.task.json'),''].join('\n'));
function git(args){ const r=spawnSync('git',args,{cwd:repo,encoding:'utf8'}); assert.equal(r.status,0,'git '+args.join(' ')+': '+r.stderr); return r.stdout.trim(); }
git(['init','-q']); git(['add','-A']); git(['-c','user.email=audit@example.invalid','-c','user.name=audit','commit','-q','-m','fixture']);
function snap(root,excludeGit=true){ const rows=[]; const walk=d=>{ for(const name of readdirSync(d).sort()){ if(excludeGit&&name==='.git') continue; const p=join(d,name); const st=lstatSync(p); const rel=relative(root,p); if(st.isDirectory()){ rows.push('D '+rel); walk(p); } else if(st.isFile()) rows.push('F '+rel+' '+createHash('sha256').update(readFileSync(p)).digest('hex')); } }; walk(root); return createHash('sha256').update(rows.join('\n')).digest('hex'); }
function run(args,{allowFail=false}={}){ const r=spawnSync(process.execPath,[CLI,...args,'--dir='+repo,'--json'],{cwd:ROOT,encoding:'utf8',env,maxBuffer:32*1024*1024,timeout:120000}); if(!allowFail){ assert.equal(r.status,0,'exit='+r.status+' out='+r.stdout.slice(0,600)+' err='+r.stderr); } assert.equal(r.stderr,'','stderr must be empty'); let j; try{ j=JSON.parse(r.stdout); }catch{ assert.fail('stdout is not JSON: '+r.stdout.slice(0,300)); } assert.equal(r.stdout.trim().split('\n').length,1,'single-line JSON'); return {status:r.status,stdout:r.stdout,stderr:r.stderr,json:j}; }
function taskOf(j,id){ const t=j.tasks.find(t=>t.id===id); assert.ok(t,'missing task '+id); return t; }
function note(s){ console.log(s); }
const before=snap(repo); const head0=git(['rev-parse','HEAD']); const agentRunsPath=join(repo,'docs/engineering/evidence/agent-runs.jsonl'); assert.equal(existsSync(agentRunsPath),false);
const startArgs=['task','active','start','--task=ACT-1','--role=builder','--runner=dsh-subagent','--session=sess-1','--now=2026-10-10T00:00:00Z'];
const started=run(startArgs); assert.equal(started.json.ok,true);
assert.equal(snap(repo),before,'active start must not change repo worktree'); assert.equal(git(['status','--porcelain']),''); assert.equal(existsSync(agentRunsPath),false,'active start must not write agent-runs.jsonl');
const activeLedgerFiles=[]; const walk= d=>{ if(!existsSync(d)) return; for(const n of readdirSync(d)){ const p=join(d,n); if(lstatSync(p).isDirectory()) walk(p); else activeLedgerFiles.push(relative(flowHome,p)); } }; walk(join(flowHome,'active-runs')); assert.ok(activeLedgerFiles.length>=1); note('start: exit=0; repoSha same='+before+'; ledger='+activeLedgerFiles.join(','));
const list1=run(['task','active','list']); assert.ok(list1.json.active.some(x=>x.taskId==='ACT-1')); note('list: active='+list1.json.active.map(x=>x.taskId+':'+x.runId).join(','));
const dup=run(startArgs,{allowFail:true}); assert.equal(dup.status,1); assert.equal(dup.json.ok,false); assert.equal(dup.json.error.code,'ACTIVE_RUN_EXISTS'); assert.ok(!dup.stdout.includes('\n    at ')); note('duplicate without force: exit=1 code='+dup.json.error.code);
const missing=run(['task','active','start','--task=NO-SUCH-TASK','--role=builder','--runner=dsh-subagent','--session=x','--now=2026-10-10T00:00:00Z'],{allowFail:true}); assert.equal(missing.status,2); assert.equal(missing.json.error.code,'TASK_PACKAGE_MISSING'); assert.ok(!missing.stdout.includes('\n    at ')); note('missing package: exit=2 code='+missing.json.error.code);
// progress: active marker source, clock-free byte-identical, strict read-only
let hs=snap(flowHome,false); let rs=snap(repo);
const p1=run(['progress']); const p2=run(['progress']); assert.equal(p1.stdout,p2.stdout,'clock-free repeated progress output must be byte-identical'); assert.equal(snap(flowHome,false),hs,'progress must not change FLOW_HOME'); assert.equal(snap(repo),rs,'progress must not change repo');
let t=taskOf(p1.json,'ACT-1'); assert.equal(t.status,'in_progress'); assert.equal(t.activeRunSource,'active_marker'); assert.equal(t.reason,'active_run_marker'); assert.equal(t.activeRunStartedAt,'2026-10-10T00:00:00.000Z'); assert.equal(t.activeRunSessionRef,'sess-1'); note('progress active marker: in_progress source='+t.activeRunSource+'; repeatedBytesEqual=true; readOnly=true');
// expired --now
const pe=run(['progress','--now=2026-10-10T02:01:00Z']); t=taskOf(pe.json,'ACT-1'); assert.equal(t.status,'ready'); assert.equal(t.activeRunSource,null); assert.ok(pe.json.diagnostics.some(d=>d.code==='active_run_expired'&&String(d.message).includes('ACT-1'))); note('TTL expiry: status='+t.status+'; diagnostic=active_run_expired');
// stop source ends active
const stop=run(['task','active','stop','--task=ACT-1','--now=2026-10-10T00:20:00Z','--reason=delivered']); assert.equal(stop.json.action,'stopped'); const list2=run(['task','active','list']); assert.equal(list2.json.active.length,0); const ps=run(['progress','--now=2026-10-10T00:21:00Z']); assert.equal(taskOf(ps.json,'ACT-1').activeRunSource,null); note('stop: exit=0; list active=0; progress source=null');
assert.equal(snap(repo),before,'active start/stop must not change repo worktree after stop'); assert.equal(git(['rev-parse','HEAD']),head0);
// receipt auto-exits in_progress
run(['task','active','start','--task=ACT-2','--role=builder','--runner=dsh-subagent','--session=sess-2','--now=2026-10-10T00:50:00Z']);
put(repo,'docs/engineering/tasks/交付-ACT-2.md',['---','title: 交付记录 · ACT-2','doc_type: delivery_receipt','status: READY_FOR_REVIEW','owner: fixture','last_verified: 2026-10-10','verified_against: '+'0'.repeat(40),'---','','# ACT-2',''].join('\n'));
const pr=run(['progress','--now=2026-10-10T00:55:00Z']); t=taskOf(pr.json,'ACT-2'); assert.equal(t.status,'in_review'); assert.equal(t.activeRunSource,null); note('receipt auto-exit: status='+t.status+' source='+t.activeRunSource);
// external PF-EFF-04 runner ledger source
const ext=runnerLedgerPaths(repo,{env,homeDir:()=>flowHome}); const now='2026-10-10T01:00:00Z'; const row={schemaVersion:1,at:now,queuedAt:now,role:'builder',profile:'p',model:'m',executor:'e',receiptPath:'docs/engineering/tasks/交付-EXT-1.md',phase:'started',startedAt:now,sessionRef:'sess-ext',runId:'ext-open',taskId:'EXT-1',attempt:1}; mkdirSync(dirname(ext.agentRuns),{recursive:true}); writeFileSync(ext.agentRuns,JSON.stringify(row)+'\n');
const pExt=run(['progress','--now=2026-10-10T01:05:00Z']); t=taskOf(pExt.json,'EXT-1'); assert.equal(t.status,'in_progress'); assert.equal(t.activeRunSource,'agent_runs'); assert.equal(t.activeRunSessionRef,'sess-ext'); assert.equal(t.openAttemptCount,1); note('external agent-runs: in_progress source='+t.activeRunSource+' session='+t.activeRunSessionRef+' path='+relative(flowHome,ext.agentRuns));
// optional sched claim lease source
const state=mkdtempSync(join(base,'c3-sched-')); put(state,'claims/SCHED-1.claim.json',JSON.stringify({schemaVersion:1,claimId:'claim-1',dispatchId:'d-1',taskId:'SCHED-1',ownerId:'owner-1',ownerPid:42,workdir:'/tmp/x',acquiredAt:'2026-10-10T00:00:00.000Z',renewedAt:'2026-10-10T00:00:00.000Z',leaseExpiresAt:'2026-10-10T01:00:00.000Z',token:'t'})+'\n');
const pSched=run(['progress','--sched-state-dir='+state,'--now=2026-10-10T00:30:00Z']); t=taskOf(pSched.json,'SCHED-1'); assert.equal(t.status,'in_progress'); assert.equal(t.activeRunSource,'sched_claim'); assert.equal(t.activeRunSessionRef,'claim-1'); note('sched claim: in_progress source='+t.activeRunSource+' session='+t.activeRunSessionRef);
const pSchedExp=run(['progress','--sched-state-dir='+state,'--now=2026-10-10T01:01:00Z']); t=taskOf(pSchedExp.json,'SCHED-1'); assert.equal(t.status,'ready'); assert.equal(t.activeRunSource,null); assert.ok(pSchedExp.json.diagnostics.some(d=>d.code==='sched_claim_expired')); note('sched claim expiry: status='+t.status+'; diagnostic=sched_claim_expired');
note('C3 AUDIT SCRIPT PASS');