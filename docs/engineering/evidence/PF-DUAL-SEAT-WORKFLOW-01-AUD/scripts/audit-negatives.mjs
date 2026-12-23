import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, readdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildFixture, runCli, events, sha256 } from './audit-lib.mjs';
const results = { preflight: [], plan: [], dryRun: null, writable: {}, models: null };
const D = process.env.AUDIT_D_CLI;
function noStack(r){ return !(/\n\s+at .*:\d+:\d+/.test(r.stdout+r.stderr) || /TypeError:|ReferenceError:|SyntaxError:|RangeError:/.test(r.stdout+r.stderr)); }
function cli(fx,args){ return runCli(fx, fx.root, args); }
function runArgs(fx, extra=[]){ return ['--plan='+fx.planPath,'--state-dir='+fx.stateDir,'--models='+fx.modelsPath,...extra,'--json']; }

function casePreflight(name, mutate, expectCode, opts={}){
  const fx = buildFixture(opts);
  mutate(fx);
  const r = cli(fx, ['dual-seat','run',...runArgs(fx)]);
  let j=null; try{ j=JSON.parse(r.stdout); }catch{}
  const stateExists = existsSync(fx.stateDir);
  results.preflight.push({ name, exit:r.exit, ok:j?.ok ?? null, code:j?.error?.code ?? null, expectCode, codeMatches: expectCode ? (j?.error?.code===expectCode) : (r.exit===2), stateDirExists: stateExists, stateJsonExists: existsSync(join(fx.stateDir,'state.json')), events: events(fx).length, noStack: noStack(r), message:(j?.error?.message??'').slice(0,160) });
}

// ---- plan-level negatives ----
const planCases = [
  ['bad-json', (fx)=>{ writeFileSync(fx.planPath, '{not json'); }],
  ['missing-field', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); delete p.reviewer; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['unknown-field', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.extra=1; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['schema-version-2', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.schemaVersion=2; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['wrong-kind', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.kind='other'; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['bad-sha-upper', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.baseSha=p.baseSha.toUpperCase(); writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['bad-sha-short', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.baseSha=p.baseSha.slice(0,39); writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['relative-workdir', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.workdir='builder'; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['relative-task', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.taskPath='builder-task.json'; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['missing-task-file', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.taskPath=join(fx.root,'nope.json'); writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['task-path-is-dir', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.taskPath=fx.root; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['empty-seat-id', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.seatId=''; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['same-seat-id', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.reviewer.seatId=p.builder.seatId; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['missing-workflow-id', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); delete p.workflowId; writeFileSync(fx.planPath, JSON.stringify(p)); }],
  ['builder-not-object', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder='x'; writeFileSync(fx.planPath, JSON.stringify(p)); }],
];
for(const [name, mutate] of planCases){ const fx=buildFixture(); mutate(fx); const r=cli(fx,['dual-seat','run',...runArgs(fx)]); let j=null; try{j=JSON.parse(r.stdout);}catch{} results.plan.push({ name, exit:r.exit, code:j?.error?.code??null, stateDirExists:existsSync(fx.stateDir), events:events(fx).length, noStack:noStack(r) }); }

// ---- preflight negatives ----
casePreflight('builder-workdir-missing', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.workdir=join(fx.root,'nope'); writeFileSync(fx.planPath, JSON.stringify(p)); }, 'builder_workdir_missing');
casePreflight('builder-not-git', (fx)=>{ const d=join(fx.root,'plain'); mkdirSync(d); const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.workdir=d; writeFileSync(fx.planPath, JSON.stringify(p)); }, 'builder_workdir_not_git');
casePreflight('builder-wrong-head', (fx)=>{ writeFileSync(join(fx.builderDir,'extra.txt'),'x\n'); execFileSync('git',['add','-A'],{cwd:fx.builderDir}); execFileSync('git',['commit','--quiet','-m','extra'],{cwd:fx.builderDir}); }, 'builder_head_mismatch');
casePreflight('builder-dirty', (fx)=>{ writeFileSync(join(fx.builderDir,'untracked.txt'),'x\n'); }, 'builder_workdir_dirty');
casePreflight('builder-workdir-symlink', (fx)=>{ const l=join(fx.root,'builder-link'); symlinkSync(fx.builderDir,l); const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.workdir=l; writeFileSync(fx.planPath, JSON.stringify(p)); }, 'builder_workdir_not_directory');
casePreflight('builder-workdir-not-root', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.builder.workdir=join(fx.builderDir,'src'); writeFileSync(fx.planPath, JSON.stringify(p)); }, 'builder_workdir_root_mismatch');
casePreflight('reviewer-workdir-exists', (fx)=>{ mkdirSync(fx.reviewerDir); }, 'reviewer_workdir_exists');
casePreflight('reviewer-parent-missing', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.reviewer.workdir=join(fx.root,'no-parent','reviewer'); writeFileSync(fx.planPath, JSON.stringify(p)); }, 'reviewer_workdir_parent_missing');
casePreflight('reviewer-parent-not-dir', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.reviewer.workdir=join(fx.planPath,'child'); writeFileSync(fx.planPath, JSON.stringify(p)); }, 'reviewer_workdir_parent_missing');
casePreflight('reviewer-overlaps-builder', (fx)=>{ const p=JSON.parse(readFileSync(fx.planPath,'utf8')); p.reviewer.workdir=join(fx.builderDir,'nested'); writeFileSync(fx.planPath, JSON.stringify(p)); }, 'workdir_overlap');

casePreflight('state-dir-inside-builder', (fx)=>{ fx.stateDir=join(fx.builderDir,'state'); }, 'state_dir_inside_workdir');
casePreflight('state-dir-exists', (fx)=>{ mkdirSync(fx.stateDir); }, 'state_dir_exists');
casePreflight('builder-role-invalid', (fx)=>{ const t=JSON.parse(readFileSync(fx.builderTaskPath,'utf8')); t.role='auditor'; writeFileSync(fx.builderTaskPath, JSON.stringify(t)); }, 'builder_role_invalid');
casePreflight('reviewer-role-invalid', (fx)=>{ const t=JSON.parse(readFileSync(fx.reviewerTaskPath,'utf8')); t.role='builder'; writeFileSync(fx.reviewerTaskPath, JSON.stringify(t)); }, 'reviewer_role_invalid');
casePreflight('same-task-id', (fx)=>{ const t=JSON.parse(readFileSync(fx.reviewerTaskPath,'utf8')); t.id=JSON.parse(readFileSync(fx.builderTaskPath,'utf8')).id; writeFileSync(fx.reviewerTaskPath, JSON.stringify(t)); }, 'task_id_not_distinct');
casePreflight('builder-task-malformed', (fx)=>{ writeFileSync(fx.builderTaskPath, '{bad'); }, 'builder_task_invalid');

// ---- dry-run read-only ----
{
  const fx = buildFixture();
  const r = cli(fx, ['dual-seat','run',...runArgs(fx),'--dry-run']);
  let j=null; try{j=JSON.parse(r.stdout);}catch{}
  results.dryRun = { exit:r.exit, ok:j?.ok, status:j?.status, dryRun:j?.dryRun, stateDirExists:existsSync(fx.stateDir), eventsFileExists:existsSync(fx.eventLog), flowHomeFiles: readdirSync(fx.flowHome), noStack:noStack(r), builderPreview: j?.builder, reviewerPreview: j?.reviewer };
}

// ---- writable reviewer: with estimate.primary vs without ----
{
  const fx1 = buildFixture({ reviewerReadOnly:false });
  const t1 = JSON.parse(readFileSync(fx1.reviewerTaskPath,'utf8')); t1.estimate = { minutes:10, basis:'fixture', primary:'reviewer-model' }; writeFileSync(fx1.reviewerTaskPath, JSON.stringify(t1));
  const r1 = cli(fx1, ['dual-seat','run',...runArgs(fx1)]);
  let j1=null; try{j1=JSON.parse(r1.stdout);}catch{}
  results.writable.withEstimate = { exit:r1.exit, code:j1?.error?.code??null, status:j1?.status??null, reviewerEvents: events(fx1).filter(x=>x.seat==='reviewer').length, message:j1?.error?.message };
  const fx2 = buildFixture({ reviewerReadOnly:false });
  const r2 = cli(fx2, ['dual-seat','run',...runArgs(fx2)]);
  let j2=null; try{j2=JSON.parse(r2.stdout);}catch{}
  results.writable.withoutEstimate = { exit:r2.exit, code:j2?.error?.code??null, status:j2?.status??null, ok:j2?.ok??null, reviewDecision:j2?.reviewDecision??null, reviewerEvents: events(fx2).filter(x=>x.seat==='reviewer').length, reviewerExecutorRan: events(fx2).some(x=>x.seat==='reviewer'), root:fx2.root };
}

// ---- models passthrough: default models.json invalid, pass alternate --models ----
{
  const fx = buildFixture();
  const alt = join(fx.root,'models-alt.json'); writeFileSync(alt, readFileSync(fx.modelsPath,'utf8'));
  writeFileSync(join(fx.root,'models.json'), '{invalid default');
  const r = cli(fx, ['dual-seat','run','--plan='+fx.planPath,'--state-dir='+fx.stateDir,'--models='+alt,'--json']);
  let j=null; try{j=JSON.parse(r.stdout);}catch{}
  results.models = { exit:r.exit, ok:j?.ok??null, status:j?.status??null, modelsPassedToBoth: j?.builder?.model ?? null, note:'models.json at cwd is invalid; alternate file passed via --models must be used for both seats' };
}

console.log(JSON.stringify(results,null,2));