import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
const REPO='/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2';
const CLI=join(REPO,'src/cli.ts');
const WORK=mkdtempSync('/private/tmp/pf-aud-c4-');
const results=[];
function sha(x){return createHash('sha256').update(x).digest('hex');}
function run(args, opts={}){const r=spawnSync(process.execPath,[CLI,...args],{cwd:REPO,encoding:'utf8',env:process.env,maxBuffer:64*1024*1024,...opts}); if(r.error) throw r.error; return {status:r.status,stdout:r.stdout??'',stderr:r.stderr??''};}
function rec(cond,name,detail){results.push({name,ok:!!cond,detail}); console.log((cond?'PASS ':'FAIL ')+name+(cond?'':' '+JSON.stringify(detail).slice(0,1200)));}
function jout(r){try{return JSON.parse(r.stdout);}catch{return null;}}
function assertErr(r,code,label){const j=jout(r); const noStack=!/\n\s+at /.test(r.stdout+r.stderr); rec(r.status===2 && r.stderr==='' && j && j.ok===false && j.schemaVersion===1 && typeof j.error?.code==='string' && (code===null||j.error.code===code) && noStack,label,{status:r.status,stdout:r.stdout.slice(0,900),stderr:r.stderr.slice(0,300)});}
function writeF(root,rel,data){const p=join(root,rel); mkdirSync(dirname(p),{recursive:true}); writeFileSync(p,data);}
function snapshot(dir){const out={}; const walk=(d,pre)=>{for(const name of readdirSync(d).sort()){const p=join(d,name); const rel=pre?pre+'/'+name:name; const st=lstatSync(p); if(st.isDirectory()){out[rel]='/dir'; walk(p,rel);} else if(st.isSymbolicLink()) out[rel]='L:'+readFileSync(p).toString('hex')+':'+String(st.size); else out[rel]=sha(readFileSync(p));}}; walk(dir,''); return JSON.stringify(out);}
function mkTree(){const root=mkdtempSync(join(WORK,'tree-')); writeF(root,'a.txt','alpha\n'); writeF(root,'nested/b.txt','bravo\n'); writeF(root,'nested/deep/c.bin',Buffer.from([0,1,2,255,10])); mkdirSync(join(root,'empty'),{recursive:true}); writeF(root,'.hidden','dot file must stay\n'); writeF(root,'cache/x.txt','x\n'); writeF(root,'cache/sub/y.txt','y\n'); writeF(root,'keep/cache/z.txt','z\n'); writeF(root,'skipme.log','log\n'); return root;}
const base=mkTree();
const out=join(WORK,'baseline.json');
const c1=run(['evidence','manifest','create','--root='+base,'--out='+out,'--json']);
rec(c1.status===0 && c1.stderr==='' && jout(c1)?.ok===true,'C4-1a create baseline exit 0 JSON empty stderr',{status:c1.status,stdout:c1.stdout.slice(0,500),stderr:c1.stderr});
const raw1=readFileSync(out); const m=JSON.parse(raw1);
rec(m.schemaVersion===1 && m.kind==='project-flow-evidence-manifest' && m.selfExcluded===null,'C4-1b manifest identity schemaVersion=1 kind correct selfExcluded=null',{schemaVersion:m.schemaVersion,kind:m.kind,selfExcluded:m.selfExcluded});
const expectedPaths=['.hidden','a.txt','cache/sub/y.txt','cache/x.txt','keep/cache/z.txt','nested/b.txt','nested/deep/c.bin','skipme.log'];
rec(JSON.stringify(m.entries.map(e=>e.path))===JSON.stringify(expectedPaths) && m.fileCount===8 && m.totalBytes===m.entries.reduce((s,e)=>s+e.bytes,0),'C4-1c nested+empty+dotfile inventory sorted correct (8 files, empty excluded)',{paths:m.entries.map(e=>e.path),fileCount:m.fileCount,totalBytes:m.totalBytes});
const raw1s=raw1.toString('utf8');
rec(!raw1s.includes(WORK) && !/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw1s) && !m.entries.some(e=>Object.keys(e).some(k=>/mtime|ctime|atime|time/i.test(k))),'C4-1d no wall-clock/absolute path/mtime fields in manifest',{});
rec(m.entries.every(e=>e.sha256===sha(readFileSync(join(base,e.path)))),'C4-1e every entry sha256 matches independent hash',{});
const out2=join(WORK,'baseline2.json'); const c1b=run(['evidence','manifest','create','--root='+base,'--out='+out2,'--json']); rec(c1b.status===0 && readFileSync(out2).equals(raw1),'C4-1f two independent create runs byte-identical',{status:c1b.status});
// inside-root self exclusion
const tree2=mkTree(); const inOut=join(tree2,'nested','manifest.json');
const c2=run(['evidence','manifest','create','--root='+tree2,'--out='+inOut,'--json']); const j2=jout(c2); const m2=existsSync(inOut)?JSON.parse(readFileSync(inOut,'utf8')):null;
rec(c2.status===0 && c2.stderr==='' && m2?.selfExcluded==='nested/manifest.json' && !m2.entries.some(e=>e.path==='nested/manifest.json') && m2.fileCount===8,'C4-2a --out inside root selfExcluded set and excluded from entries',{status:c2.status,stderr:c2.stderr,json:j2&&{ok:j2.ok,selfExcluded:j2.selfExcluded,fileCount:j2.fileCount},selfExcluded:m2?.selfExcluded,count:m2?.fileCount});
const bytesInside=readFileSync(inOut); const c2b=run(['evidence','manifest','create','--root='+tree2,'--out='+inOut,'--json']); assertErr(c2b,'OUTPUT_EXISTS','C4-2b in-root existing out without --force exit 2'); rec(readFileSync(inOut).equals(bytesInside),'C4-2c original in-root manifest unchanged after refusal',{});
const c2c=run(['evidence','manifest','create','--root='+tree2,'--out='+inOut,'--force','--json']); rec(c2c.status===0 && readFileSync(inOut).equals(bytesInside),'C4-2d --force regenerates identical self-excluded manifest',{status:c2c.status,stderr:c2c.stderr});
const v2=run(['evidence','manifest','verify','--root='+tree2,'--manifest='+inOut,'--json']); rec(v2.status===0 && jout(v2)?.ok===true && jout(v2)?.findings?.length===0,'C4-2e verify in-root self-excluded manifest exit 0',{status:v2.status,stdout:v2.stdout.slice(0,500)});
// valid excludes + hidden dotfile
const tree3=mkTree(); const exOut=join(WORK,'excluded.json');
const c3=run(['evidence','manifest','create','--root='+tree3,'--out='+exOut,'--exclude=cache/**','--exclude=skipme.log','--exclude=keep/cache/*','--json']); const m3=JSON.parse(readFileSync(exOut,'utf8'));
const exPaths=m3.entries.map(e=>e.path); rec(c3.status===0 && JSON.stringify(exPaths)===JSON.stringify(['.hidden','a.txt','nested/b.txt','nested/deep/c.bin']) && m3.fileCount===4 && m3.excludes.length===3 && exPaths.includes('.hidden'),'C4-3a explicit excludes applied; hidden dotfile retained',{status:c3.status,exPaths,excludes:m3.excludes});
for(const [i,pat] of ['cache/*/x.txt','../outside','/abs/file','src/**.ts'].entries()){const o=join(WORK,'invalid-exclude-'+i+'.json'); const r=run(['evidence','manifest','create','--root='+tree3,'--out='+o,'--exclude='+pat,'--json']); assertErr(r,null,'C4-3b'+(i+1)+' invalid exclude '+pat+' exit 2'); rec(!existsSync(o),'C4-3b'+(i+1)+'z no output written after invalid exclude',{});}
// overwrite conflict / atomic force
const tree4=mkTree(); const out4=join(WORK,'overwrite.json'); writeFileSync(out4,'SENTINEL-OLD\n');
const c4=run(['evidence','manifest','create','--root='+tree4,'--out='+out4,'--json']); assertErr(c4,'OUTPUT_EXISTS','C4-3c existing --out no --force exit 2'); rec(readFileSync(out4,'utf8')==='SENTINEL-OLD\n','C4-3d existing --out unchanged',{});
const inoBefore=lstatSync(out4).ino; const forceDir=join(WORK,'force-dir'); mkdirSync(forceDir); const out5=join(forceDir,'m.json'); writeFileSync(out5,'OLD\n'); const inoBefore5=lstatSync(out5).ino; const c4b=run(['evidence','manifest','create','--root='+tree4,'--out='+out5,'--force','--json']); const listings=readdirSync(forceDir); const m5=JSON.parse(readFileSync(out5,'utf8'));
rec(c4b.status===0 && c4b.stderr==='' && JSON.stringify(listings)===JSON.stringify(['m.json']) && lstatSync(out5).ino!==inoBefore5 && m5.fileCount===8,'C4-3e --force atomically replaces and leaves no temp residue (new inode, dir only m.json)',{status:c4b.status,listings,inoChanged:lstatSync(out5).ino!==inoBefore5});
rec(!existsSync(join(forceDir,'.m.json.tmp')) && listings.filter(x=>/tmp|lock/i.test(x)).length===0,'C4-3f no tmp/lock remnants',{listings});
// symlink behavior
const tree5=mkTree(); const outSym=join(WORK,'symlink.json'); const linkTarget=join(tree5,'symlink-byte.txt'); writeFileSync(linkTarget,'link target\n'); symlinkSync('a.txt',join(tree5,'link'));
const c5=run(['evidence','manifest','create','--root='+tree5,'--out='+outSym,'--json']); const j5=jout(c5); assertErr(c5,'SYMLINK_NOT_ALLOWED','C4-4a symlink create exit 2 SYMLINK_NOT_ALLOWED'); rec(!existsSync(outSym),'C4-4b symlink refusal leaves no manifest',{});
const tree6=mkTree(); const out6=join(WORK,'baseline-for-verify.json'); const c6=run(['evidence','manifest','create','--root='+tree6,'--out='+out6,'--json']); rec(c6.status===0,'C4-4c baseline for verify created',{status:c6.status,stderr:c6.stderr});
const before6=snapshot(tree6); const manBefore6=sha(readFileSync(out6)); const vp=run(['evidence','manifest','verify','--root='+tree6,'--manifest='+out6,'--json']); const jp=jout(vp);
rec(vp.status===0 && vp.stderr==='' && jp?.ok===true && Array.isArray(jp?.findings) && jp.findings.length===0,'C4-5a verify clean exit 0 zero findings JSON empty stderr',{status:vp.status,stdout:vp.stdout.slice(0,700),stderr:vp.stderr});
rec(snapshot(tree6)===before6 && sha(readFileSync(out6))===manBefore6,'C4-5b verify before/after dir snapshot 0 diff and manifest unchanged',{});
function copyRoot(suffix){const d=join(WORK,'mut-'+suffix); cpSync(tree6,d,{recursive:true}); return d;}
function verifyCase(suffix,mutate,codes,label){const d=copyRoot(suffix); mutate(d); const snap=snapshot(d); const r=run(['evidence','manifest','verify','--root='+d,'--manifest='+out6,'--json']); const j=jout(r); const got=(j?.findings??j?.errors??[]).map(x=>x.code); const noStack=!/\n\s+at /.test(r.stdout+r.stderr); const passed=r.status===1 && r.stderr==='' && j && codes.every(c=>got.includes(c)) && noStack && snapshot(d)===snap; rec(passed,label,{status:r.status,stderr:r.stderr.slice(0,300),stdout:r.stdout.slice(0,1200),snapUnchanged:snapshot(d)===snap});}
verifyCase('missing',d=>rmSync(join(d,'nested/b.txt')),['MISSING_FILE'],'C4-5c missing file -> exit 1 MISSING_FILE');
verifyCase('extra',d=>writeFileSync(join(d,'extra.txt'),'extra\n'),['EXTRA_FILE'],'C4-5d extra file -> exit 1 EXTRA_FILE');
verifyCase('size',d=>writeFileSync(join(d,'a.txt'),'alpha plus more\n'),['SIZE_MISMATCH'],'C4-5e size change -> exit 1 SIZE_MISMATCH');
verifyCase('sha',d=>writeFileSync(join(d,'a.txt'),'alphA\n'),['SHA256_MISMATCH'],'C4-5f same-length content change -> exit 1 SHA256_MISMATCH');
verifyCase('symlink',d=>symlinkSync('a.txt',join(d,'newlink')),['SYMLINK_NOT_ALLOWED'],'C4-4d symlink introduced before verify -> exit 1 SYMLINK_NOT_ALLOWED');
const tamMan=join(WORK,'tampered-manifest.json'); const oldMan=readFileSync(out6,'utf8'); const mm=JSON.parse(oldMan); mm.entriesSha256=(mm.entriesSha256[0]==='0'?'1':'0')+mm.entriesSha256.slice(1); writeFileSync(tamMan,JSON.stringify(mm,null,2)); const tv=run(['evidence','manifest','verify','--root='+tree6,'--manifest='+tamMan,'--json']); const tj=jout(tv); rec(tv.status===1 && tv.stderr==='' && tj?.findings?.some(f=>f.code==='MANIFEST_DIGEST_MISMATCH'),'C4-5g tampered entriesSha256 -> exit 1 MANIFEST_DIGEST_MISMATCH',{status:tv.status,stdout:tv.stdout.slice(0,1000),stderr:tv.stderr});
for(const [i,bad] of ['{bad','[]','{"schemaVersion":2,"kind":"project-flow-evidence-manifest"}','{"schemaVersion":1,"kind":"wrong-kind"}'].entries()){const p=join(WORK,'badmanifest-'+i+'.json'); writeFileSync(p,bad); const r=run(['evidence','manifest','verify','--root='+tree6,'--manifest='+p,'--json']); assertErr(r,null,'C4-5h'+i+' malformed/schema invalid manifest exit 2 no stack');}
const errSum={total:results.length,failed:results.filter(x=>!x.ok).length}; console.log('SUMMARY '+JSON.stringify(errSum)); writeFileSync(join(WORK,'c4-results.json'),JSON.stringify(results,null,2)); if(errSum.failed) process.exitCode=1; console.log('WORK '+WORK);