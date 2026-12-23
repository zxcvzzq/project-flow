import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compileRoleView } from '/Applications/My_everything/dsh/project-flow/.worktrees/pf-roleview-wiring-01/src/core/role-view.ts';
const T = '/private/tmp/pf-rv-aud-it';
const D = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-roleview-wiring-01';
const S = T + '/S';
const proj = T + '/proj';
const taskRel = 'docs/engineering/tasks/RV-AUD-01.task.json';
const contractPath = proj + '/contract.json';
const contractRaw = readFileSync(contractPath, 'utf8');
const view = compileRoleView(contractRaw, 'builder').view;
const sha = (v) => createHash('sha256').update(v).digest('hex');
const results = [];
const flowHome = T + '/flowhome';
rmSync(flowHome, {recursive:true, force:true}); mkdirSync(flowHome,{recursive:true});
execFileSync('git', ['init','--quiet'], {cwd: proj});
const run = (cliRoot, args, cwd=proj) => {
  const r = spawnSync(process.execPath, [cliRoot + '/src/cli.ts', ...args], {cwd, env:{...process.env, FLOW_HOME: flowHome}, maxBuffer: 64*1024*1024});
  return {status:r.status, stdout:r.stdout, stderr:r.stderr};
};
const rec = (name, pass, detail) => { results.push({name, pass, detail}); console.log((pass?'PASS ':'FAIL ')+name+' :: '+detail); };
const noStack = (s) => !/\n\s+at\s+\S+\s+\(/.test(s) && !/TypeError:|ReferenceError:|SyntaxError:/.test(s);
const LEGACY = ['---','title: Legacy receipt','doc_type: delivery_receipt','---','','Existing legacy receipt body.',''].join('\n');
// 1 compile
let out = T + '/view.json'; try { rmSync(out); } catch {}
let r = run(D, ['role-view','compile',`--contract=${contractPath}`,'--role=builder',`--out=${out}`,'--json']);
rec('C2 compile exit0 + bytes equal core view', r.status===0 && readFileSync(out).equals(Buffer.from(view,'utf8')), 'exit='+r.status+' bytes='+readFileSync(out).length+' expected='+Buffer.byteLength(view)+' viewSha='+sha(readFileSync(out))+' json.ok='+JSON.parse(r.stdout).ok+' fields='+Object.keys(JSON.parse(r.stdout)).join(','));
// 2 check + tamper
r = run(D, ['role-view','check',`--contract=${contractPath}`,'--role=builder',`--view=${out}`,'--json']);
rec('C2 check valid exit0', r.status===0 && JSON.parse(r.stdout).ok===true, 'exit='+r.status+' out='+r.stdout.toString().trim().slice(0,160));
const tam = T + '/view-tamper.json'; writeFileSync(tam, view.replace('project-flow-role-view','project-flow-role-view-tampered'));
r = run(D, ['role-view','check',`--contract=${contractPath}`,'--role=builder',`--view=${tam}`,'--json']);
rec('C2 check tampered exit1 ROLE_VIEW_DRIFT', r.status===1 && JSON.parse(r.stdout).findings.some(f=>f.code==='ROLE_VIEW_DRIFT'), 'exit='+r.status+' findings='+JSON.parse(r.stdout).findings.map(f=>f.code).join(','));
// 3 error codes
const cases = [
 ['compile missing flag', ['role-view','compile','--role=builder',`--out=${T}/x.json`], 2],
 ['compile unknown flag', ['role-view','compile','--bogus=1',`--contract=${contractPath}`,'--role=builder',`--out=${T}/x.json`], 2],
 ['compile read failure', ['role-view','compile',`--contract=${T}/absent.json`,'--role=builder',`--out=${T}/x.json`], 2],
 ['compile bad role semantic', ['role-view','compile',`--contract=${contractPath}`,'--role=wizard',`--out=${T}/x.json`,'--json'], 1],
];
for (const [n,a,e] of cases) { const rr = run(D,a); rec('C2 '+n+' exit'+e+' no stack', rr.status===e && noStack(rr.stderr), 'exit='+rr.status+' stderr='+rr.stderr.toString().trim().slice(0,120)); }
const sent = T + '/sentinel.json'; writeFileSync(sent,'SENTINEL\n');
r = run(D, ['role-view','compile',`--contract=${contractPath}`,'--role=builder',`--out=${sent}`]);
rec('C2 overwrite refused exit2 no change', r.status===2 && readFileSync(sent,'utf8')==='SENTINEL\n', 'exit='+r.status+' unchanged='+(readFileSync(sent,'utf8')==='SENTINEL\n'));
const noOut = T + '/no-partial.json'; try{rmSync(noOut)}catch{}
r = run(D, ['role-view','compile',`--contract=${T}/absent.json`,'--role=builder',`--out=${noOut}`]);
rec('C2 failure leaves no partial out', r.status===2 && !existsSync(noOut), 'exit='+r.status+' exists='+existsSync(noOut));
// 4 dispatch full D vs S
r = run(D, ['dispatch',`--task=${taskRel}`]);
let rs = run(S, ['dispatch',`--task=${taskRel}`]);
rec('C3 dispatch full D==S bytes/stderr/exit', r.status===0 && rs.status===0 && r.stdout.equals(rs.stdout) && r.stderr.equals(rs.stderr), 'D.exit='+r.status+' S.exit='+rs.status+' D.sha='+sha(r.stdout)+' S.sha='+sha(rs.stdout)+' len='+r.stdout.length+' stderrEqual='+r.stderr.equals(rs.stderr));
r = run(D, ['dispatch',`--task=${taskRel}`,'--prompt-format=full',`--exec-contract=${T}/absent.json`]);
rec('C3 full + contract rejected exit2', r.status===2 && r.stdout.length===0 && noStack(r.stderr), 'exit='+r.status+' stderr='+r.stderr.toString().trim().slice(0,100));
// 5 dispatch role-view
r = run(D, ['dispatch',`--task=${taskRel}`,'--prompt-format=role-view',`--exec-contract=${contractPath}`]);
rec('C3 dispatch role-view stdout == core view', r.status===0 && r.stdout.equals(Buffer.from(view,'utf8')), 'exit='+r.status+' sha='+sha(r.stdout)+' expected='+sha(view));
const dout = T + '/dispatch-out.txt'; try{rmSync(dout)}catch{}
r = run(D, ['dispatch',`--task=${taskRel}`,'--prompt-format=role-view',`--exec-contract=${contractPath}`,`--out=${dout}`]);
rec('C3 dispatch role-view --out == stdout == view', r.status===0 && readFileSync(dout).equals(r.stdout) && r.stdout.equals(Buffer.from(view,'utf8')), 'exit='+r.status+' fileSha='+sha(readFileSync(dout)));
// 6 dispatch negatives
const cobj = JSON.parse(contractRaw); cobj.runtime.role='auditor'; cobj.task.role='auditor'; writeFileSync(T+'/wrong-role-contract.json', JSON.stringify(cobj,null,2));
const negs = [
 ['empty mode', ['dispatch',`--task=${taskRel}`,'--prompt-format=']],
 ['unknown mode', ['dispatch',`--task=${taskRel}`,'--prompt-format=zzz']],
 ['role-view missing contract', ['dispatch',`--task=${taskRel}`,'--prompt-format=role-view']],
 ['contract role mismatch', ['dispatch',`--task=${taskRel}`,'--prompt-format=role-view',`--exec-contract=${T}/wrong-role-contract.json`]],
];
for (const [n,a] of negs) {
  const o = T + '/neg-out-'+Math.random().toString(36).slice(2)+'.txt'; writeFileSync(o,'KEEP\n');
  r = run(D, [...a,`--out=${o}`]);
  rec('C3 '+n+' exit2 keeps out', r.status===2 && readFileSync(o,'utf8')==='KEEP\n' && noStack(r.stderr), 'exit='+r.status+' stderr='+r.stderr.toString().trim().slice(0,110));
}
const taskPath = proj + '/' + taskRel; const origTask = readFileSync(taskPath);
writeFileSync(taskPath, Buffer.concat([origTask, Buffer.from(' ')]));
const tout = T + '/tamper-out.txt'; writeFileSync(tout,'KEEP\n');
r = run(D, ['dispatch',`--task=${taskRel}`,'--prompt-format=role-view',`--exec-contract=${contractPath}`,`--out=${tout}`]);
rec('C3 tampered task bytes exit2 keeps out', r.status===2 && readFileSync(tout,'utf8')==='KEEP\n', 'exit='+r.status+' stderr='+r.stderr.toString().trim().slice(0,130));
writeFileSync(taskPath, origTask);
// 7 run dry-run role-view + full D vs S
const capture = T + '/stdin-capture.txt'; const sentinel = T + '/started-marker';
try{rmSync(capture)}catch{}; try{rmSync(sentinel)}catch{}
const models = T + '/models.json';
const script = 'const fs=require("node:fs");let data="";process.stdin.setEncoding("utf8");process.stdin.on("data",c=>data+=c);process.stdin.on("end",()=>{fs.writeFileSync('+JSON.stringify(capture)+',data,"utf8");process.stdout.write('+JSON.stringify(LEGACY)+');});';
writeFileSync(models, JSON.stringify({schemaVersion:1, executors:{fake:{command:[process.execPath,'-e',script], receiptVia:'stdout'}}, models:{fake:{executor:'fake',model:'fixture-model'}}, profiles:{probe:{prefer:['fake']}}}, null, 2));
rmSync(capture,{force:true});
r = run(D, ['run',`--task=${taskRel}`,`--models=${models}`,'--profile=probe','--prompt-format=role-view',`--exec-contract=${contractPath}`]);
rec('C4 run role-view fake stdin == exact view', r.status===0 && existsSync(capture) && readFileSync(capture).equals(Buffer.from(view,'utf8')), 'exit='+r.status+' captured='+(existsSync(capture)?readFileSync(capture).length:0)+' expected='+Buffer.byteLength(view)+' sha='+(existsSync(capture)?sha(readFileSync(capture)):'-')+' stderr='+r.stderr.toString().trim().slice(0,120));
r = run(D, ['run',`--task=${taskRel}`,`--models=${models}`,'--profile=probe','--prompt-format=role-view',`--exec-contract=${contractPath}`,'--dry-run']);
rec('C4 dry-run role-view exit0 preview zero-start', r.status===0 && r.stdout.includes('role-view') && r.stdout.includes('project-flow-role-view'), 'exit='+r.status+' hasRoleView='+r.stdout.includes('role-view')+' hasViewMarker='+r.stdout.includes('project-flow-role-view'));
r = run(D, ['run',`--task=${taskRel}`,`--models=${models}`,'--profile=probe','--dry-run']);
rs = run(S, ['run',`--task=${taskRel}`,`--models=${models}`,'--profile=probe','--dry-run']);
rec('C4 run full dry-run D==S bytes/stderr/exit', r.status===0 && rs.status===0 && r.stdout.equals(rs.stdout) && r.stderr.equals(rs.stderr), 'D.exit='+r.status+' S.exit='+rs.status+' D.sha='+sha(r.stdout)+' S.sha='+sha(rs.stdout));
// bad mode / missing contract / mismatch: no ledger/quota/attempt and no capture
const before = existsSync(capture) ? sha(readFileSync(capture)) : 'none';
for (const [n, a] of [
 ['bad mode', ['--prompt-format=bad',`--task=${taskRel}`,`--exec-contract=${contractPath}`]],
 ['missing contract', ['--prompt-format=role-view',`--task=${taskRel}`]],
 ['mismatch contract', ['--prompt-format=role-view',`--task=${taskRel}`,`--exec-contract=${T}/wrong-role-contract.json`]],
]) {
  try{rmSync(capture)}catch{}
  const lr = T + '/ledger-'+Math.random().toString(36).slice(2);
  const rr = run(D, ['run', ...a, `--models=${models}`, '--profile=probe', `--ledger-root=${lr}`]);
  const led = existsSync(lr);
  rec('C4 run '+n+' exit2 zero side effects', rr.status===2 && !existsSync(capture) && !led && noStack(rr.stderr), 'exit='+rr.status+' capture='+existsSync(capture)+' ledgerRoot='+led+' stderr='+rr.stderr.toString().trim().slice(0,110));
}
// managed rejects
const lr2 = T + '/managed-ledger';
r = run(D, ['run',`--task=${taskRel}`,'--managed','--prompt-format=role-view',`--exec-contract=${contractPath}`,`--ledger-root=${lr2}`]);
rec('C4 managed+prompt-format rejected exit2 no ledger', r.status===2 && !existsSync(lr2) && /managed/i.test(r.stderr) && noStack(r.stderr), 'exit='+r.status+' ledger='+existsSync(lr2)+' stderr='+r.stderr.toString().trim().slice(0,140));
// help
r = run(D, ['help']);
rec('C2 help discovers role-view & prompt-format', r.status===0 && /role-view/.test(r.stdout) && /prompt-format=full\|role-view/.test(r.stdout) && /exec-contract=<file>/.test(r.stdout), 'exit='+r.status+' roleview='+/role-view/.test(r.stdout));
const passed = results.filter(x=>x.pass).length;
console.log('TOTAL '+passed+'/'+results.length);
