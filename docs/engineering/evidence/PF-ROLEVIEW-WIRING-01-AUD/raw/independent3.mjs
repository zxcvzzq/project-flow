import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { compileRoleView } from '/Applications/My_everything/dsh/project-flow/.worktrees/pf-roleview-wiring-01/src/core/role-view.ts';
import { canonicalAuthoringTaskBookDigest } from '/Applications/My_everything/dsh/project-flow/.worktrees/pf-roleview-wiring-01/src/core/authoring-source-evidence.ts';
const T = '/private/tmp/pf-rv-aud-it';
const D = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-roleview-wiring-01';
const sha = (v) => createHash('sha256').update(v).digest('hex');
const results = [];
const rec = (name, pass, detail) => { results.push({name, pass, detail}); console.log((pass?'PASS ':'FAIL ')+name+' :: '+detail); };
const noStack = (s) => !/\n\s+at\s+\S+\s+\(/.test(s) && !/TypeError:|ReferenceError:|SyntaxError:/.test(s);
const P = '0'.repeat(64);
function makeFixture(root, id, role) {
  rmSync(root, {recursive:true, force:true});
  const dir = join(root, 'docs/engineering/tasks');
  mkdirSync(dir, {recursive:true});
  const base = { id, title:'Task '+id, plan_version:1, role, objective:'Independent audit fixture.', criteria:[{id:'C1',statement:'Fixture criterion.'}], reviewer:'lead', allowed_paths:['src/**'], forbidden_paths:[], experience:{note:'fixture search completed'}, doc_impact:{note:'Fixture only; no document changes.'} };
  const authoringBase = { seat:'Astra', output_ref:'session-01/'+id+'/v1', content_sha256:P };
  const draftRaw = JSON.stringify({...base, authoring:authoringBase}, null, 2)+'\n';
  const book = (s) => '---\ntitle: Task '+id+'\nplan_version: 1\nauthoring:\n  seat: Astra\n  output_ref: session-01/'+id+'/v1\n  content_sha256: '+s+'\n---\n\n# Task '+id+'\n\nFixture task book body.\n';
  const digest = canonicalAuthoringTaskBookDigest(draftRaw, book(P));
  const task = {...base, authoring:{...authoringBase, content_sha256:digest}};
  const taskRaw = JSON.stringify(task, null, 2)+'\n';
  const bookRaw = book(digest);
  const taskPath = join(dir, id+'.task.json');
  const bookPath = join(dir, '任务书-'+id+'.md');
  writeFileSync(taskPath, taskRaw); writeFileSync(bookPath, bookRaw);
  const contract = { schemaVersion:1, contractKind:'project-flow-exec-contract',
    task:{id,title:'Task '+id,plan_version:1,role,objective:'Independent audit fixture.'},
    sources:{ task:{sha256:sha(taskRaw),byteLength:Buffer.byteLength(taskRaw),scope:'complete raw task-package JSON bytes; no summarization'},
              book:{sha256:sha(bookRaw),byteLength:Buffer.byteLength(bookRaw),scope:'complete raw task-book Markdown bytes including frontmatter'},
              integrity:{algorithm:'sha256',digest_function:'canonicalAuthoringTaskBookDigest',joint_digest:digest,declared_digest:digest,planning_digest:'a'.repeat(64),planning_only_authority:false,legacy_planning_only_accepted:false,scope:'joint authority over task package and task book'} },
    criteria:[{id:'C1',statement:'Fixture criterion.'}], allowed_paths:['src/**'], forbidden_paths:[], non_goals:[], red_lines:[], self_check:[],
    experience:{note:'fixture search completed'}, doc_impact:null, output_schema:null, estimate:null, delivery:null,
    receipt_obligations:{receipt:'docs/engineering/tasks/交付-'+id+'.md',format:'markdown',required_sections:[],status_values:[],require_commit:false,require_check_return:false,delivery_base:null,obligations:['Write the receipt.']},
    authoring:{content_sha256:digest}, runtime:{taskId:id,planVersion:1,role}, stopping_rules:['Stop on any error.'] };
  const contractPath = join(root, 'contract.json');
  const contractRaw = JSON.stringify(contract, null, 2)+'\n';
  writeFileSync(contractPath, contractRaw);
  return {root, taskPath, bookPath, contractPath, contractRaw, taskRaw, bookRaw, digest, id, role, dir};
}
const run = (root, args, cwd, env={}) => {
  const r = spawnSync(process.execPath, [root + '/src/cli.ts', ...args], {cwd, env:{...process.env, ...env}, maxBuffer:64*1024*1024});
  return {status:r.status, stdout:r.stdout, stderr:r.stderr};
};
// A. all four roles compile/check via CLI
for (const role of ['builder','auditor','reviewer','ops']) {
  const f = makeFixture(T + '/roles/' + role, 'RV-ROLE-' + role.toUpperCase(), role);
  const viewPath = join(f.root, 'view.json');
  let r = run(D, ['role-view','compile','--contract='+f.contractPath,'--role='+role,'--out='+viewPath,'--json'], f.root);
  const expected = compileRoleView(f.contractRaw, role).view;
  let ok = r.status===0 && existsSync(viewPath) && readFileSync(viewPath).equals(Buffer.from(expected,'utf8'));
  if (ok) { const j = JSON.parse(r.stdout); ok = j.ok===true && j.command==='compile' && j.role===role && j.schemaVersion===1 && typeof j.contractSha256==='string' && j.viewSha256===sha(expected); }
  rec('C2 '+role+' compile exact core bytes + json fields', ok, 'exit='+r.status+' bytes='+(existsSync(viewPath)?readFileSync(viewPath).length:0)+' sha='+(existsSync(viewPath)?sha(readFileSync(viewPath)):'-')+' stderr='+r.stderr.toString().trim().slice(0,80));
  let rc = run(D, ['role-view','check','--contract='+f.contractPath,'--role='+role,'--view='+viewPath,'--json'], f.root);
  rec('C2 '+role+' check ok exit0', rc.status===0 && JSON.parse(rc.stdout).ok===true, 'exit='+rc.status+' ok='+(rc.stdout.length?JSON.parse(rc.stdout).ok:'-'));
  const tam = join(f.root, 'view-tamper.json');
  writeFileSync(tam, expected.replace('project-flow-role-view', 'project-flow-role-view-X'));
  let rt = run(D, ['role-view','check','--contract='+f.contractPath,'--role='+role,'--view='+tam,'--json'], f.root);
  rec('C2 '+role+' check rejects tampered view exit1', rt.status===1 && JSON.parse(rt.stdout).ok===false && JSON.parse(rt.stdout).findings.some(x=>x.code==='ROLE_VIEW_DRIFT'), 'exit='+rt.status+' codes='+JSON.parse(rt.stdout).findings.map(x=>x.code).join(','));
}
// B. dispatch/run binding negatives
const f = makeFixture(T + '/tamper', 'RV-TAMPER-01', 'builder');
const taskRel = 'docs/engineering/tasks/RV-TAMPER-01.task.json';
const c = JSON.parse(f.contractRaw);
const variants = [
  ['task sha mismatch', (o)=>{o.sources.task.sha256='f'.repeat(64);}],
  ['task length mismatch', (o)=>{o.sources.task.byteLength += 1;}],
  ['book sha mismatch', (o)=>{o.sources.book.sha256='e'.repeat(64);}],
  ['book length mismatch', (o)=>{o.sources.book.byteLength += 1;}],
  ['task id mismatch', (o)=>{o.task.id='OTHER';}],
  ['plan_version mismatch', (o)=>{o.task.plan_version=2;}],
  ['role mismatch', (o)=>{o.task.role='auditor'; o.runtime.role='auditor';}],
];
for (const [name, mutate] of variants) {
  const o = JSON.parse(JSON.stringify(c)); mutate(o);
  const cp = join(f.root, 'bad-'+name.replace(/\W+/g,'-')+'.json');
  writeFileSync(cp, JSON.stringify(o, null, 2));
  const out = join(f.root, 'sentinel-'+name.replace(/\W+/g,'-')+'.txt'); writeFileSync(out, 'KEEP\n');
  const r = run(D, ['dispatch','--task='+taskRel,'--prompt-format=role-view','--exec-contract='+cp,'--out='+out,'--force'], f.root);
  rec('C3 dispatch rejects '+name+' exit2 keeps out', r.status===2 && readFileSync(out,'utf8')==='KEEP\n' && r.stdout.length===0 && noStack(r.stderr.toString()), 'exit='+r.status+' err='+r.stderr.toString().trim().split('\n')[0].slice(0,110));
  const absent = join(f.root, 'absent-'+name.replace(/\W+/g,'-')+'.txt');
  const r2 = run(D, ['dispatch','--task='+taskRel,'--prompt-format=role-view','--exec-contract='+cp,'--out='+absent], f.root);
  rec('C3 dispatch rejects '+name+' creates no out', r2.status===2 && !existsSync(absent), 'exit='+r2.status+' exists='+existsSync(absent));
}
// legacy task without book
const legRoot = T + '/legacy'; rmSync(legRoot,{recursive:true,force:true}); mkdirSync(legRoot,{recursive:true});
const legacyPath = join(legRoot, 'legacy.task.json');
writeFileSync(legacyPath, JSON.stringify({id:'RV-LEGACY',title:'Task RV-LEGACY',role:'builder',objective:'Legacy task without authoring or book.',criteria:[{id:'C1',statement:'Legacy criterion.'}],reviewer:'lead',allowed_paths:['src/**'],forbidden_paths:[],experience:{note:'fixture search completed'},doc_impact:{note:'Fixture only; no document changes.'}}, null, 2)+'\n');
let rl = run(D, ['dispatch','--task='+legacyPath,'--prompt-format=role-view','--exec-contract='+f.contractPath,'--out='+join(legRoot,'out.txt')], legRoot);
rec('C3 dispatch rejects legacy task without book exit2 no out', rl.status===2 && !existsSync(join(legRoot,'out.txt')) && noStack(rl.stderr.toString()), 'exit='+rl.status+' err='+rl.stderr.toString().trim().split('\n')[0].slice(0,110));
// C. dry-run zero writes
const flowHome = T + '/flowhome3'; rmSync(flowHome,{recursive:true,force:true}); mkdirSync(flowHome,{recursive:true});
const models = join(f.root, 'models.json');
const sentinel = join(f.root, 'executor-started');
writeFileSync(models, JSON.stringify({schemaVersion:1, executors:{fake:{command:[process.execPath,'-e','require("node:fs").writeFileSync('+JSON.stringify(sentinel)+',"started")'],receiptVia:'stdout'}}, models:{fake:{executor:'fake',model:'fixture-model'}}, profiles:{probe:{prefer:['fake']}}}, null, 2)+'\n');
const ledgerRoot = join(f.root, 'ledger-root'); const evidenceRoot = join(f.root, 'evidence-root');
const listFiles = (dir) => { const outList=[]; if(!existsSync(dir)) return outList; const walk=(p)=>{ for(const n of readdirSync(p)){ const q=join(p,n); const st=statSync(q); if(st.isDirectory()) walk(q); else outList.push(q.slice(dir.length+1)+':'+st.size); } }; walk(dir); return outList.sort(); };
const before = listFiles(f.root);
const dry = run(D, ['run','--task='+taskRel,'--models='+models,'--profile=probe','--prompt-format=role-view','--exec-contract='+f.contractPath,'--dry-run'], f.root, {FLOW_HOME: flowHome});
const after = listFiles(f.root);
const newFiles = after.filter(x=>!before.includes(x));
rec('C4 dry-run role-view exit0 preview distinguishes full', dry.status===0 && /role-view/.test(dry.stdout.toString()) && /project-flow-role-view/.test(dry.stdout.toString()), 'exit='+dry.status+' outLen='+dry.stdout.length);
rec('C4 dry-run zero start and zero file/ledger/evidence writes', !existsSync(sentinel) && newFiles.length===0 && !existsSync(ledgerRoot) && !existsSync(evidenceRoot) && listFiles(flowHome).length===0, 'started='+existsSync(sentinel)+' newFiles='+JSON.stringify(newFiles)+' ledgerRoot='+existsSync(ledgerRoot)+' evidenceRoot='+existsSync(evidenceRoot)+' flowHomeFiles='+listFiles(flowHome).length);
// D. wrong contract + budget/evidence flags side-effect free
const c2 = JSON.parse(f.contractRaw); c2.task.role='auditor'; c2.runtime.role='auditor';
const badC = join(f.root, 'wrong-role.json'); writeFileSync(badC, JSON.stringify(c2,null,2));
const evRoot2 = join(f.root, 'evidence-root-2'); const budgetLedger = join(f.root, 'budget-ledger.jsonl');
const bi = spawnSync(process.execPath, [D + '/src/tools/budget-gate.ts', 'init', '--ledger=' + budgetLedger, '--approval-ref=aud-ref', '--total-cap=1000', '--per-request-cap=500', '--unit=tokens', '--json'], {cwd: f.root, encoding: 'utf8'});
const ledgerBefore = existsSync(budgetLedger) ? readFileSync(budgetLedger, 'utf8') : '';
const wr = run(D, ['run','--task='+taskRel,'--models='+models,'--profile=probe','--prompt-format=role-view','--exec-contract='+badC,'--budget-ledger='+budgetLedger,'--budget-approval-ref=aud-ref','--run-evidence-root='+evRoot2,'--run-evidence-label=aud'], f.root, {FLOW_HOME: flowHome});
rec('C4 wrong role-view contract with budget/evidence flags exit2 no writes', bi.status===0 && wr.status===2 && /not bound to the current task\/book\/role/.test(wr.stderr.toString()) && !existsSync(sentinel) && !existsSync(evRoot2) && readFileSync(budgetLedger,'utf8') === ledgerBefore, 'budgetInit='+bi.status+' exit='+wr.status+' err='+wr.stderr.toString().trim().split('\n')[0].slice(0,110)+' ev='+existsSync(evRoot2)+' ledgerUnchanged='+(readFileSync(budgetLedger,'utf8') === ledgerBefore));
// E. managed explicit full and exec-contract only
for (const [name, extra] of [['managed + explicit full', ['--prompt-format=full']], ['managed + contract only', ['--exec-contract='+f.contractPath]]]) {
  const lr = join(T, 'managed-ledger-'+Math.random().toString(36).slice(2,8));
  const mr = run(D, ['run','--task='+taskRel,'--managed',...extra,'--ledger-root='+lr], f.root, {FLOW_HOME: flowHome});
  rec('C4 '+name+' rejected exit2 no ledger', mr.status===2 && !existsSync(lr) && /managed/i.test(mr.stderr.toString()) && noStack(mr.stderr.toString()), 'exit='+mr.status+' ledger='+existsSync(lr)+' err='+mr.stderr.toString().trim().split('\n')[0].slice(0,100));
}
// F. run full + contract rejected, no side effects
const fr = run(D, ['run','--task='+taskRel,'--models='+models,'--profile=probe','--prompt-format=full','--exec-contract='+f.contractPath], f.root, {FLOW_HOME: flowHome});
rec('C4 run full + contract rejected exit2 before spawn', fr.status===2 && !existsSync(sentinel), 'exit='+fr.status+' err='+fr.stderr.toString().trim().split('\n')[0].slice(0,110));
const failed = results.filter(r=>!r.pass);
console.log('TOTAL '+results.length+' PASS '+(results.length-failed.length)+' FAIL '+failed.length);
process.exit(failed.length?1:0);
