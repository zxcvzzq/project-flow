import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
const ROOT='/Applications/My_everything/dsh/project-flow';
const WT=ROOT+'/.worktrees/pf-run-evidence-02';
const S5='d4c47c09549aaedc3bf3c3c353fc703d82b90b0d';
const p=JSON.parse(fs.readFileSync(ROOT+'/docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json','utf8'));
const out=execFileSync('git',['-C',WT,'-c','core.quotePath=false','diff','--name-status','--no-renames',S5+'..HEAD'],{encoding:'utf8'});
const rows=out.trim().split('\n').filter(Boolean).map(l=>{const [status,...rest]=l.split('\t');return {status,path:rest.join('\t')};});
const globToRe=(g)=>{if(!g.includes('*'))return new RegExp('^'+g.replace(/[.]/g,'\\.')+'$');let s='';for(let i=0;i<g.length;i++){if(g[i]==='*')(++i,g[i]==='*')?s+='.*':s+='[^/]*';else s+=g[i].replace(/[.]/g,'\\.');}return new RegExp('^'+s+'$');};
const allowed=(path)=>p.allowed_paths.some(g=>g.endsWith('/**')?pathInside(path,g.slice(0,-3)):g===path);
function pathInside(path,base){return path===base||path.startsWith(base+'/');}
const forbidden=(path)=>p.forbidden_paths.some(g=>g.endsWith('/**')?pathInside(path,g.slice(0,-3)):g===path);
const check=rows.map(r=>({...r,allowed:allowed(r.path),forbidden:forbidden(r.path)}));
const expected=13;
const result={changed_count:rows.length,expected_count:expected,all_allowed:check.every(r=>r.allowed),none_forbidden:check.every(r=>!r.forbidden),rows:check,
  allowed_but_unchanged:p.allowed_paths.filter(g=>!g.endsWith('/**')).filter(g=>!rows.some(r=>r.path===g)),
  core_run_evidence_changed:rows.some(r=>r.path==='src/core/run-evidence.ts'),
  package_json_changed:rows.some(r=>r.path==='package.json'||r.path==='package-lock.json')};
console.log(JSON.stringify(result,null,2));
if(rows.length!==expected||!result.all_allowed||!result.none_forbidden||result.core_run_evidence_changed||result.package_json_changed)process.exit(1);