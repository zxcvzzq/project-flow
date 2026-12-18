import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {canonicalPlanningPackageDigest, canonicalAuthoringTaskBookDigest, checkSyntheticAuthoringSource,type SyntheticSourceCatalogue} from '../src/core/authoring-source-evidence.ts';

const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const id='PF-E1-FIXTURE';
function catalogue():SyntheticSourceCatalogue {
 return {mode:'synthetic-only',trustedFixtureSignerId:'fixture-Dot',trustedFixtureOwnerId:'fixture-Owner',originals:[],issuances:[],legacy:[],waivers:[]};
}
function pretendAstra(mode:'astra'|'waiver'='astra'){
 const waiver=mode==='waiver'?{approval_ref:'owner-waiver-reference',reason:'synthetic test case',substitute:'fixture-Drafter'}:undefined;
 const authoring={seat:waiver?.substitute??'Astra',output_ref:'fixture/PF-E1-FIXTURE/v2',content_sha256:'',...(waiver?{waiver}:{})};
 const task={id,plan_version:2,title:'virtual task',authoring,check:{question:'plain fixture'}};
 const placeholder='0'.repeat(64);
 const bookTemplate='---\ntitle: synthetic task\nauthoring:\n  content_sha256: '+placeholder+'\n---\n# Approved fictional change\ncontent_sha256: literal body row\n';
 authoring.content_sha256=canonicalAuthoringTaskBookDigest(JSON.stringify(task),bookTemplate);
 const book=bookTemplate.replace(placeholder,authoring.content_sha256);
 const raw=JSON.stringify(task);
 const originalJson=JSON.stringify(task,null,2);
 const binding={taskId:id,planVersion:2,outputRef:authoring.output_ref,authorSeat:authoring.seat,canonicalSha256:authoring.content_sha256,packageBytesSha256:hash(raw),taskBookBytesSha256:hash(book)};
 const original={...binding,originalJson,originalBytesSha256:hash(originalJson),originalBook:book,originalBookBytesSha256:hash(book)};
 const issue={...binding,originalBytesSha256:original.originalBytesSha256,originalBookBytesSha256:original.originalBookBytesSha256,signerId:'fixture-Dot',approvalRef:'fixture-issuance-reference',status:'fixture-approved'} as const;
 const permit=waiver?{...binding,ownerId:'fixture-Owner',approvalRef:waiver.approval_ref,reason:waiver.reason,status:'fixture-approved'} as const:null;
 const c={...catalogue(),originals:[original],issuances:[issue],waivers:permit?[permit]:[]};
 return {raw,book,task,original,issue,permit,c};
}
const refused=(reason:string)=>({outcome:'refused',reason,releaseAuthorized:false});
const eligible=(classification:string)=>({outcome:'eligible-in-synthetic-check',classification,releaseAuthorized:false});
test('cross-language canonical fixture reference, nested order, integer-string keys, Chinese bytes and only authoring digest filtered',()=>{
 const raw='{"2":{"z":[4,null],"a":"汉字"},"id":"T-SYNTH","plan_version":1,"10":{"a":true},"authoring":{"seat":"Astra","output_ref":"fixture/T-SYNTH/v1","content_sha256":"ignored"}}';
 assert.equal(canonicalPlanningPackageDigest(raw),'28bd2c92807acd7b1340b453f155858c11571b86cc7cdaafff09239a5201f726');
 assert.notEqual(canonicalPlanningPackageDigest(raw),canonicalPlanningPackageDigest(raw.replace('"z":[4,null]','"z":[4,null],"content_sha256":"retained"')));
});
test('ordinary sourced/signed decisions are synthetic eligible only, never release',()=>{
 const x=pretendAstra();
 const decide=(raw:string,c:SyntheticSourceCatalogue)=>checkSyntheticAuthoringSource(raw,c,x.book);
 assert.deepEqual(decide(x.raw,x.c),eligible('astra'));
 assert.deepEqual(decide(x.raw,{...x.c,mode:'live' as 'synthetic-only'}),refused('synthetic-catalogue-required'));
});
test('package JSON invalid, unsafe version, mismatching use of authoring output version or changed canonical field rejects',()=>{
 const x=pretendAstra();
 const decide=(raw:string,c:SyntheticSourceCatalogue)=>checkSyntheticAuthoringSource(raw,c,x.book);
 assert.deepEqual(decide('[]',x.c),refused('invalid-task-json'));
 assert.deepEqual(decide(x.raw.replace('"plan_version":2','"plan_version":9007199254740994'),x.c),refused('invalid-task-version'));
 assert.deepEqual(decide(x.raw.replace('/v2','/v3'),x.c),refused('invalid-authoring'));
 assert.deepEqual(decide(x.raw.replace('virtual task','Virtual task'),x.c),refused('digest-mismatch'));
 assert.deepEqual(decide(x.raw.replace('"check":{','"unsupported":1.5,"check":{'),x.c),refused('canonical-shape-unsupported'));
});
test('real input byte change even equivalent JSON is not silently approved',()=>{
 const x=pretendAstra();
 const decide=(raw:string,c:SyntheticSourceCatalogue)=>checkSyntheticAuthoringSource(raw,c,x.book);
 assert.equal(canonicalPlanningPackageDigest(x.raw),canonicalPlanningPackageDigest(x.raw+'\n'));
 assert.deepEqual(decide(x.raw+'\n',x.c),refused('original-mismatch'));
});
test('original lookup requires exact object, byte hash, declaration digest and global one record',()=>{
 const x=pretendAstra();
 const decide=(raw:string,c:SyntheticSourceCatalogue)=>checkSyntheticAuthoringSource(raw,c,x.book);
 assert.deepEqual(decide(x.raw,{...x.c,originals:[]}),refused('original-unavailable'));
 assert.deepEqual(decide(x.raw,{...x.c,originals:[x.original,x.original]}),refused('ambiguous-original'));
 for(const bad of [
  {...x.original,taskId:'different task'},
  {...x.original,planVersion:3},
  {...x.original,originalJson:x.original.originalJson+'\n'},
  {...x.original,originalJson:'{}',originalBytesSha256:hash('{}')},
 ]) assert.deepEqual(decide(x.raw,{...x.c,originals:[bad]}),refused('original-mismatch'));
});
test('synthetic issued evidence requires exact independently designated signer and approved raw/draft object',()=>{
 const x=pretendAstra();
 const decide=(raw:string,c:SyntheticSourceCatalogue)=>checkSyntheticAuthoringSource(raw,c,x.book);
 assert.deepEqual(decide(x.raw,{...x.c,issuances:[]}),refused('issuance-unavailable'));
 assert.deepEqual(decide(x.raw,{...x.c,issuances:[x.issue,x.issue]}),refused('ambiguous-issuance'));
 for(const bad of [
  {...x.issue,signerId:'Astra'}, {...x.issue,approvalRef:' '}, {...x.issue,planVersion:3},
  {...x.issue,packageBytesSha256:hash('different')}, {...x.issue,originalBytesSha256:hash('different draft')},
 ]) assert.deepEqual(decide(x.raw,{...x.c,issuances:[bad]}),refused('issuance-mismatch'));
});
test('old package requires exact external approved list entry, not inferred from age or an in-band legacy flag',()=>{
 const c=catalogue();
 const raw=JSON.stringify({id,plan_version:2,legacy:true});
 const permit={taskId:id,planVersion:2,packageBytesSha256:hash(raw),ownerId:'fixture-Owner',approvalRef:'legacy-approval-1',status:'fixture-approved'} as const;
 assert.deepEqual(checkSyntheticAuthoringSource(raw,c),refused('missing-legacy-approval'));
 assert.deepEqual(checkSyntheticAuthoringSource(raw,{...c,legacy:[{...permit,planVersion:1}]}),refused('missing-legacy-approval'));
 assert.deepEqual(checkSyntheticAuthoringSource(raw,{...c,legacy:[permit,permit]}),refused('ambiguous-legacy-approval'));
 assert.deepEqual(checkSyntheticAuthoringSource(raw+' ',{...c,legacy:[permit]}),refused('invalid-legacy-approval'));
 assert.deepEqual(checkSyntheticAuthoringSource(raw,{...c,legacy:[{...permit,ownerId:'self-claimed'}]}),refused('invalid-legacy-approval'));
 assert.deepEqual(checkSyntheticAuthoringSource(raw,{...c,legacy:[permit]}),eligible('legacy'));
});
test('waiver must independently bind exact substitute, reason, approved object and authority',()=>{
 const x=pretendAstra('waiver');
 const decide=(raw:string,c:SyntheticSourceCatalogue)=>checkSyntheticAuthoringSource(raw,c,x.book);
 const permit=x.permit!;
 assert.deepEqual(decide(x.raw,x.c),eligible('waiver'));
 assert.deepEqual(decide(x.raw,{...x.c,waivers:[]}),refused('waiver-unavailable'));
 assert.deepEqual(decide(x.raw,{...x.c,waivers:[permit,permit]}),refused('ambiguous-waiver'));
 for(const bad of [
  {...permit,authorSeat:'someone else'}, {...permit,reason:'unapproved rationale'}, {...permit,ownerId:'fixture-Drafter'},
  {...permit,outputRef:'fixture/PF-E1-FIXTURE/v3'}, {...permit,packageBytesSha256:hash('different bytes')},
 ]) assert.deepEqual(decide(x.raw,{...x.c,waivers:[bad]}),refused('waiver-mismatch'));
});
test('malformed declared authoring is not a legacy opt-out despite a matching approved fixture entry',()=>{
 const raw=JSON.stringify({id,plan_version:2,authoring:null});
 const permit={taskId:id,planVersion:2,packageBytesSha256:hash(raw),ownerId:'fixture-Owner',approvalRef:'legacy-approval-1',status:'fixture-approved'} as const;
 assert.deepEqual(checkSyntheticAuthoringSource(raw,{...catalogue(),legacy:[permit]}),refused('invalid-authoring'));
});

test('historical committed pair contracts recompute both exact declarations, without consulting signer or trace',()=>{
 const contracts=[
  ['PF-AUTHOR-01A','d8187d9b228360ddf8256e1210ddc44d08f7457f9ba94fa45c137828a3ac28db'],
  ['PF-AUTHOR-01A-AUD','df9ce8754e4802a9ac19c9ddbc0ddaddce191094c547d18f9f67b63be03f7713'],
 ];
 for(const [taskId,expected] of contracts){
  const raw=readFileSync(new URL('../docs/engineering/tasks/'+taskId+'.task.json',import.meta.url),'utf8');
  const book=readFileSync(new URL('../docs/engineering/tasks/任务书-'+taskId+'.md',import.meta.url),'utf8');
  assert.equal(canonicalAuthoringTaskBookDigest(raw,book),expected);
  assert.notEqual(canonicalPlanningPackageDigest(raw),expected);
 }
});
test('ordinary matching task book passes, changing body or losing its binding stays refused',()=>{
 const x=pretendAstra();
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,x.c),refused('book-format-unsupported'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,x.c,x.book.replace('Approved fictional change','A different fictional change')),refused('digest-mismatch'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,x.c,x.book+'\n'),refused('digest-mismatch'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,x.c,x.book.replace(x.task.authoring.content_sha256,'0'.repeat(64))),refused('book-declaration-mismatch'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,originals:[{...x.original,originalBook:x.book+'\n'}]},x.book),refused('original-mismatch'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,issuances:[{...x.issue,originalBookBytesSha256:hash('unrelated')} ]},x.book),refused('issuance-mismatch'));
});
test('only the two named JSON self references and one leading-book digest line are excluded',()=>{
 const x=pretendAstra();
 const task={...x.task,dispatch_contract:{seal_sha256:'one seal',note:'ordinary body field'},source:{content_sha256:'other field'}};
 const first=canonicalAuthoringTaskBookDigest(JSON.stringify(task),x.book);
 const excluded={...task,authoring:{...task.authoring,content_sha256:'0'.repeat(64)},dispatch_contract:{...task.dispatch_contract,seal_sha256:'new seal'}};
 assert.equal(first,canonicalAuthoringTaskBookDigest(JSON.stringify(excluded),x.book.replace(x.task.authoring.content_sha256,'0'.repeat(64))));
 const differentNested={...task,source:{content_sha256:'a different nested field'}};
 assert.notEqual(first,canonicalAuthoringTaskBookDigest(JSON.stringify(differentNested),x.book));
 assert.notEqual(first,canonicalAuthoringTaskBookDigest(JSON.stringify(task),x.book.replace('content_sha256: literal body row','content_sha256: different body row')));
 assert.notEqual(first,canonicalAuthoringTaskBookDigest(JSON.stringify(task),x.book+'---\ncontent_sha256: appendix\n---\n'));
 assert.notEqual(first,canonicalAuthoringTaskBookDigest(JSON.stringify({...task,dispatch_contract:{...task.dispatch_contract,note:'changed ordinary field'}}),x.book));
});
test('task book unknown framing, ambiguous digest, CRLF and mixed-line endings refuse instead of normalizing',()=>{
 const x=pretendAstra();
 for(const book of [x.book.replaceAll('\n','\r\n'),x.book.replace('\n','\r\n'),'\uFEFF'+x.book,'preface\n'+x.book,
  x.book.replace('  content_sha256:','    content_sha256:'),
  x.book.replace('authoring:','unrelated:'),
  x.book.replace('title: synthetic task','title: synthetic task\ncontent_sha256: '+'0'.repeat(64)),
 ]) assert.deepEqual(checkSyntheticAuthoringSource(x.raw,x.c,book),refused('book-format-unsupported'));
});
test('planning-only digest cannot impersonate an authoritative bound pair',()=>{
 const x=pretendAstra();
 const planning=canonicalPlanningPackageDigest(x.raw);
 const translated=x.raw.replace(x.task.authoring.content_sha256,planning);
 const staleBook=x.book.replace(x.task.authoring.content_sha256,planning);
 assert.deepEqual(checkSyntheticAuthoringSource(translated,x.c,staleBook),refused('digest-mismatch'));
});
test('unsupported authoritative JSON lexical representations are rejected without rewriting',()=>{
 const x=pretendAstra();
 for(const unsupported of ['"second":1.0,','"second":1e0,','"second":-0,','"2":"numeric key",','"title":"virtual task",']){
  const raw=x.raw.replace('{','{'+unsupported);
  assert.deepEqual(checkSyntheticAuthoringSource(raw,x.c,x.book),refused('canonical-shape-unsupported'));
 }
});
