import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { createHash } from 'node:crypto';
const ROOT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-aud';
const CLI=join(ROOT,'src','cli.ts');
const { formatDisplayTitle } = await import('file://'+join(ROOT,'src','core','progress.ts'));
const base=process.argv[2];
let n=0;
function project(label){ return mkdtempSync(join(base,label+'-')); }
function put(dir, rel, content){ const p=join(dir,rel); mkdirSync(dirname(p),{recursive:true}); writeFileSync(p,content); }
function pkg(dir,id,{title='Task '+id,role='auditor',dependsOn=[]}={}){ put(dir,'docs/engineering/tasks/'+id+'.task.json',JSON.stringify({id,title,role,depends_on_steps:dependsOn},null,2)+'\n'); }
function plan(dir,name,ids){ put(dir,'docs/engineering/plans/'+name+'/README.md',['# Plan '+name,'',...ids.map(id=>'- docs/engineering/tasks/'+id+'.task.json'),''].join('\n')); }
function receipt(dir,id,status,{date,conclusion}={}){ const a=['---','title: 交付记录 · '+id,'doc_type: delivery_receipt','status: '+status,'owner: fixture']; if(date!==null) a.push('last_verified: '+(date??'2026-01-02')); a.push('verified_against: '+'0'.repeat(40),'---','','# '+id,''); if(conclusion) a.push('## Review conclusion','',conclusion,''); put(dir,'docs/engineering/tasks/交付-'+id+'.md',a.join('\n')); }
function reviewFront(status,date,title='Review '+status){ const a=['---','title: '+title,'doc_type: review','status: '+status,'owner: lead']; if(date) a.push('last_verified: '+date); a.push('verified_against: '+'0'.repeat(40),'---','','# '+title,''); return a; }
function review(dir,subjectId,date,status,body=''){ const name='审查-'+subjectId+(date?'-'+date:'')+'.md'; put(dir,'docs/engineering/review/'+name,[...reviewFront(status,date),body,''].join('\n')); }
function decision(dir,name,status,date,body){ put(dir,'docs/engineering/review/'+name,[...reviewFront(status,date,'Decision '+name),body,''].join('\n')); }
function snapshot(root){ const rows=[]; const walk=d=>{ for(const name of readdirSync(d).sort()){ const p=join(d,name); const st=lstatSync(p); const rel=relative(root,p); if(st.isDirectory()){ rows.push('D '+rel); walk(p); } else if(st.isFile()) rows.push('F '+rel+' '+createHash('sha256').update(readFileSync(p)).digest('hex')); } }; walk(root); return createHash('sha256').update(rows.join('\n')).digest('hex'); }
function cli(args, dir){ const r=spawnSync(process.execPath,[CLI,...args,'--dir='+dir,'--json'],{cwd:ROOT,encoding:'utf8',env:{...process.env,FLOW_HOME:join(base,'flow-home')},maxBuffer:32*1024*1024,timeout:120000}); assert.equal(r.status,0,'exit='+r.status+' stderr='+r.stderr+' stdout='+r.stdout.slice(0,500)); assert.equal(r.stderr,'','stderr must be empty'); assert.equal(r.stdout.trim().split('\n').length,1,'stdout must be single-line JSON'); return JSON.parse(r.stdout); }
function ids(json,field){ return json.reviews[field].map(x=>x.taskId??x.subjectId); }
function enumerateKeys(value, path=''){ const out=[]; if(value && typeof value==='object'){ for(const k of Object.keys(value)){ out.push(path+k); if(!Array.isArray(value)&&k!=='reviews'&&k!=='recent'&&k!=='unadoptedAuditReceipts') out.push(...enumerateKeys(value[k],path+k+'.')); } } return out; }
// A: display title
assert.equal(formatDisplayTitle('离线调度器纯状态机、写集静态互斥与 12 类反馈路由核心（src/core/scheduler.ts & scheduler-router.ts）','T-1'),'离线调度器纯状态机、写集静态互斥与 12 类反馈路由核心');
assert.equal(formatDisplayTitle('审计任务（只读审计）','T-2'),'审计任务（只读审计）');
assert.equal(formatDisplayTitle('路径（@local/dsh-pf-route-config）尾巴','T-3'),'路径 尾巴');
assert.equal(formatDisplayTitle('T-4 · 修复标题（含回归）','T-4'),'修复标题（含回归）');
assert.equal(formatDisplayTitle('Task Brief - T-5 - 修复标题','T-5'),'修复标题');
assert.equal(formatDisplayTitle('长'.repeat(120),'T-6').length,100);
assert.equal(Array.from(formatDisplayTitle('长'.repeat(120),'T-6')).at(-1),'…');
console.log('A formatDisplayTitle: 7 assertions PASS');
// B: sorting, enrichment, limits; scope all control
{
 const dir=project('sort'); const ids7=['U-01','U-02','U-03','U-04','U-05','U-06','U-07'];
 for(const id of ids7) pkg(dir,id,{title:'任务'+id+'（src/core/'+id+'.ts）',role:'auditor',dependsOn:[]});
 plan(dir,'next-phase-20260710',ids7);
 const dates={'U-01':'2026-06-30','U-02':'2026-07-02','U-03':'2026-07-03','U-04':'2026-07-04','U-05':'2026-07-05','U-06':'2026-07-05','U-07':null};
 for(const id of ids7) receipt(dir,id,'AUDITED',{date:dates[id],conclusion:'ACCEPTED'});
 // seven decided formal reviews for recent list + one nonstandard decision doc that must not enter passRate
 const rids=['RV-01','RV-02','RV-03','RV-04','RV-05','RV-06','RV-07']; plan(dir,'next-phase-20260710',[...ids7,...rids]);
 // use separate plan scope membership only by review subject; include them in task packages, not the plan
 const rdates={'RV-01':'2026-05-01','RV-02':'2026-05-02','RV-03':'2026-05-03','RV-04':'2026-05-04','RV-05':'2026-05-05','RV-06':'2026-05-05','RV-07':null};
 for(const id of rids){ pkg(dir,id,{title:'审核单'+id+'（docs/engineering/review/x.md）',role:'builder'}); review(dir,id,rdates[id],'ACCEPTED'); }
 decision(dir,'LEAD-NOTE-2026-07-09.md','ACCEPTED','2026-07-09','This note is not a formal review.');
 const snapBefore=snapshot(dir); const a=cli(['progress','--review-scope=plan','--review-limit=5'],dir); assert.equal(snapshot(dir),snapBefore,'progress must not mutate fixture');
 assert.equal(a.plan.state,'known'); assert.equal(a.reviews.scope,'plan'); assert.equal(a.reviews.scoped,true);
 assert.equal(a.reviews.unadoptedTotalCount,7); assert.deepEqual(ids(a,'unadoptedAuditReceipts'),['U-05','U-06','U-04','U-03','U-02']);
 for(const e of a.reviews.unadoptedAuditReceipts){ assert.ok('date' in e && 'title' in e && 'displayTitle' in e && 'role' in e); assert.ok(!String(e.displayTitle).includes('src/core'),'displayTitle stripped code path'); assert.equal(e.role,'auditor'); }
 assert.deepEqual(ids(a,'recent'),['RV-05','RV-06','RV-04','RV-03','RV-02'],'plan-scoped recent also sorted desc and limited to 5'); for(const e of a.reviews.recent){ assert.ok('date' in e && 'title' in e && 'displayTitle' in e && 'role' in e); assert.equal(e.role,'builder'); }
 assert.equal(a.reviews.unadoptedAuditReceipts[0].date,'2026-07-05'); assert.equal(a.reviews.unadoptedAuditReceipts[0].dateSource,'frontmatter'); assert.equal(a.reviews.unadoptedAuditReceipts[0].displayTitle,'任务U-05');
 assert.ok(typeof a.reviews.unadoptedOrderNote==='string' && a.reviews.unadoptedOrderNote.length>0);
 // recent list in plan scope: review subjects are not in plan, so expected empty; now run all scope to verify all-time enriched recent
 const all=cli(['progress','--review-scope=all','--review-limit=5'],dir);
 assert.equal(all.reviews.unadoptedTotalCount,7); assert.deepEqual(ids(all,'recent'),['RV-05','RV-06','RV-04','RV-03','RV-02']);
 for(const e of all.reviews.recent){ assert.ok('date' in e && 'title' in e && 'displayTitle' in e && 'role' in e); assert.ok(!e.displayTitle.includes('docs/engineering'),'recent displayTitle stripped path'); assert.equal(e.role,'builder'); }
 assert.equal(all.reviews.recent[0].displayTitle,'审核单RV-05'); assert.equal(all.reviews.scannedReviewFiles,7);
 assert.equal(all.reviews.passRate.denominator,7,'nonstandard LEAD-NOTE must not enter passRate denominator');
 assert.deepEqual(ids(all,'unadoptedAuditReceipts'),['U-05','U-06','U-04','U-03','U-02']);
 const expanded=cli(['progress','--review-scope=plan','--review-limit=20'],dir); assert.equal(expanded.reviews.unadoptedAuditReceipts.length,7); assert.equal(expanded.reviews.unadoptedAuditReceipts[6].date,null); assert.equal(expanded.reviews.unadoptedAuditReceipts[6].dateSource,null);
 console.log('B enrichment/order/limit/passRate: PASS unadopted='+ids(a,'unadoptedAuditReceipts').join(',')+' recentPlan='+ids(a,'recent').join(',')+' recentAll='+ids(all,'recent').join(','));
}
// C: stage scope switch, all compatibility, unknown/ambiguous no fallback
{
 const dir=project('scope');
 for(const [id,title,role] of [['OLD','旧阶段任务（src/old.ts）','builder'],['OLD-AUD','旧审计（src/old-aud.ts）','auditor'],['NEW','当前任务（src/new.ts）','builder']]) pkg(dir,id,{title,role});
 plan(dir,'next-phase-20250901',['OLD','OLD-AUD']); plan(dir,'next-phase-20261201',['NEW']);
 receipt(dir,'OLD-AUD','AUDITED',{date:'2025-09-02',conclusion:'ACCEPTED'}); receipt(dir,'NEW','READY_FOR_REVIEW',{date:'2026-12-02'});
 review(dir,'OLD','2025-09-02','ACCEPTED'); review(dir,'NEW','2026-12-02','ACCEPTED');
 const p=cli(['progress','--review-scope=plan','--review-limit=5'],dir);
 assert.equal(p.plan.state,'known'); assert.deepEqual(p.plan.taskIds,['NEW']); assert.deepEqual(ids(p,'recent'),['NEW']); assert.deepEqual(ids(p,'unadoptedAuditReceipts'),[]); assert.equal(p.reviews.unadoptedTotalCount,0); assert.equal(p.reviews.passRate.denominator,1);
 const all=cli(['progress','--review-scope=all'],dir); assert.ok(ids(all,'recent').includes('OLD')); assert.ok(ids(all,'unadoptedAuditReceipts').includes('OLD-AUD'));
 const no=project('noplan'); pkg(no,'OLD',{role:'builder'}); receipt(no,'OLD-AUD','AUDITED',{date:'2026-01-01',conclusion:'ACCEPTED'}); review(no,'OLD','2026-01-01','ACCEPTED');
 const u=cli(['progress','--review-scope=plan'],no); assert.equal(u.plan.state,'unknown'); assert.equal(u.reviews.scoped,false); assert.deepEqual(u.reviews.recent,[]); assert.deepEqual(u.reviews.unadoptedAuditReceipts,[]); assert.equal(u.reviews.unadoptedTotalCount,0); assert.equal(u.reviews.passRate.state,'unknown'); assert.equal(u.reviews.passRate.reason,'plan_unknown');
 const amb=project('ambig'); pkg(amb,'T-A',{role:'builder'}); pkg(amb,'T-B',{role:'builder'}); plan(amb,'next-phase-20261202-a',['T-A']); plan(amb,'next-phase-20261202-b',['T-B']); receipt(amb,'A-AUD','AUDITED',{date:'2026-12-02',conclusion:'ACCEPTED'}); review(amb,'T-A','2026-12-02','ACCEPTED');
 const am=cli(['progress','--review-scope=plan'],amb); assert.equal(am.plan.state,'unknown'); assert.deepEqual(am.reviews.recent,[]); assert.deepEqual(am.reviews.unadoptedAuditReceipts,[]);
 console.log('C scope switch/unknown/ambiguous: PASS oldCleared=true unknown='+u.plan.state+'/'+u.plan.reason+' ambiguous='+am.plan.state+'/'+am.plan.reason);
}
// D: Rules A/B/C and negatives
{
 const dir=project('rules'); const a=['A-OK','A-BLOCK','A-EARLY','A-DRAFT','A-SUPERSEDED'];
 for(const id of a) pkg(dir,id,{role:'auditor'}); for(const id of a) receipt(dir,id,'AUDITED',{date:'2026-06-05',conclusion:'ACCEPTED'});
 review(dir,'A-OK','2026-06-06','CHANGES_REQUESTED'); review(dir,'A-BLOCK','2026-06-06','BLOCKED'); review(dir,'A-EARLY','2026-06-04','BLOCKED');
 // DRAFT/SUPERSEDED direct review file: same subject stem, non-adjudicating status
 put(dir,'docs/engineering/review/审查-A-DRAFT-2026-06-06.md',[...reviewFront('DRAFT','2026-06-06'),''].join('\n'));
 put(dir,'docs/engineering/review/审查-A-SUPERSEDED-2026-06-06.md',[...reviewFront('SUPERSEDED','2026-06-06'),''].join('\n'));
 // B fixtures
 const b=['B-EXPLICIT','B-TOKEN','B-FENCED','B-DRAFT','B-SUPERSEDED','B-BOUNDARY','B-STALE'];
 for(const id of b) pkg(dir,id,{role:'auditor'}); for(const id of b) receipt(dir,id,'AUDITED',{date:id==='B-STALE'?'2026-06-05':'2026-06-01',conclusion:'ACCEPTED'});
 decision(dir,'LEAD-DECISION-2026-06-02.md','ACCEPTED','2026-06-02','Lead accepts 交付-B-EXPLICIT.md and B-TOKEN.');
 decision(dir,'FENCED-2026-06-02.md','ACCEPTED','2026-06-02','```md\nB-FENCED\n```');
 decision(dir,'DRAFT-2026-06-02.md','DRAFT','2026-06-02','B-DRAFT mentioned in a draft.');
 decision(dir,'SUPERSEDED-2026-06-02.md','SUPERSEDED','2026-06-02','B-SUPERSEDED mentioned in superseded text.');
 decision(dir,'BOUNDARY-2026-06-02.md','ACCEPTED','2026-06-02','XB-BOUNDARYY is not a standalone token.');
 decision(dir,'STALE-2026-06-02.md','ACCEPTED','2026-06-02','B-STALE is older than the receipt.');
 // C fixtures
 for(const [id,role,deps] of [['CP-T1','builder',[]],['CP-T2','builder',[]],['CP-T3','builder',[]],['CP-T4','builder',[]],['CP-AUD','auditor',['CP-T1','CP-T2']],['CP-PARTIAL','auditor',['CP-T1','CP-T3']],['CP-NEG','auditor',['CP-T1']],['CP-OLD','auditor',['CP-T4']]]) pkg(dir,id,{role,dependsOn:deps});
 for(const id of ['CP-AUD','CP-PARTIAL','CP-OLD']) receipt(dir,id,'AUDITED',{date:'2026-06-10',conclusion:'ACCEPTED'});
 receipt(dir,'CP-NEG','AUDITED',{date:'2026-06-10',conclusion:'CHANGES_REQUESTED'});
 review(dir,'CP-T1','2026-06-11','ACCEPTED'); review(dir,'CP-T2','2026-06-11','ACCEPTED_WITH_LIMITATION'); review(dir,'CP-T4','2026-06-09','ACCEPTED');
 const allIds=[...a,...b,'CP-T1','CP-T2','CP-T3','CP-T4','CP-AUD','CP-PARTIAL','CP-NEG','CP-OLD']; plan(dir,'next-phase-20260620',allIds);
 const r=cli(['progress','--review-scope=plan','--review-limit=20'],dir);
 const got=ids(r,'unadoptedAuditReceipts');
 for(const x of ['A-OK','A-BLOCK','B-EXPLICIT','B-TOKEN','CP-AUD']) assert.ok(!got.includes(x),x+' must be adopted/removed, got='+got.join(','));
 for(const x of ['A-EARLY','A-DRAFT','A-SUPERSEDED','B-FENCED','B-DRAFT','B-SUPERSEDED','B-BOUNDARY','B-STALE','CP-PARTIAL','CP-NEG','CP-OLD']) assert.ok(got.includes(x),x+' must remain unadopted, got='+got.join(','));
 assert.equal(r.reviews.scannedReviewFiles,8,'all 审查-*.md files are scanned, including excluded DRAFT/SUPERSEDED; nonstandard decision docs excluded');
 assert.equal(r.reviews.passRate.denominator,6);
 console.log('D Rules A/B/C: PASS retained='+got.join(','));
 // Explicit single-side ACCEPTED with no lead action must stay unadopted
 const lone=project('lone'); pkg(lone,'LONE-AUD',{role:'auditor',dependsOn:[]}); plan(lone,'next-phase-20260621',['LONE-AUD']); receipt(lone,'LONE-AUD','AUDITED',{date:'2026-06-10',conclusion:'ACCEPTED'});
 const lr=cli(['progress','--review-scope=plan'],lone); assert.deepEqual(ids(lr,'unadoptedAuditReceipts'),['LONE-AUD']); assert.equal(lr.reviews.unadoptedAuditReceipts[0].awaitingLeadAdoption,true); assert.equal(lr.reviews.scannedReviewFiles,0);
 console.log('D lone single-side ACCEPTED: PASS retained with awaitingLeadAdoption=true');
}
console.log('C2 AUDIT SCRIPT PASS');