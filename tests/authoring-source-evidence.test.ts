import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {canonicalAuthoringSourceDigest, checkSyntheticAuthoringSource,type SyntheticSourceCatalogue} from '../src/core/authoring-source-evidence.ts';

const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const id='PF-E1-FIXTURE';
function catalogue():SyntheticSourceCatalogue {
 return {mode:'synthetic-only',trustedFixtureSignerId:'fixture-Dot',trustedFixtureOwnerId:'fixture-Owner',originals:[],issuances:[],legacy:[],waivers:[]};
}
function pretendAstra(mode:'astra'|'waiver'='astra'){
 const waiver=mode==='waiver'?{approval_ref:'owner-waiver-reference',reason:'synthetic test case',substitute:'fixture-Drafter'}:undefined;
 const authoring={seat:waiver?.substitute??'Astra',output_ref:'fixture/PF-E1-FIXTURE/v2',content_sha256:'',...(waiver?{waiver}:{})};
 const task={id,plan_version:2,title:'virtual task',authoring,check:{question:'plain fixture'}};
 authoring.content_sha256=canonicalAuthoringSourceDigest(JSON.stringify(task));
 const raw=JSON.stringify(task);
 const originalJson=JSON.stringify(task,null,2);
 const binding={taskId:id,planVersion:2,outputRef:authoring.output_ref,authorSeat:authoring.seat,canonicalSha256:authoring.content_sha256,packageBytesSha256:hash(raw)};
 const original={...binding,originalJson,originalBytesSha256:hash(originalJson)};
 const issue={...binding,originalBytesSha256:original.originalBytesSha256,signerId:'fixture-Dot',approvalRef:'fixture-issuance-reference',status:'fixture-approved'} as const;
 const permit=waiver?{...binding,ownerId:'fixture-Owner',approvalRef:waiver.approval_ref,reason:waiver.reason,status:'fixture-approved'} as const:null;
 const c={...catalogue(),originals:[original],issuances:[issue],waivers:permit?[permit]:[]};
 return {raw,task,original,issue,permit,c};
}
const refused=(reason:string)=>({outcome:'refused',reason,releaseAuthorized:false});
const eligible=(classification:string)=>({outcome:'eligible-in-synthetic-check',classification,releaseAuthorized:false});
test('cross-language canonical fixture reference, nested order, integer-string keys, Chinese bytes and only authoring digest filtered',()=>{
 const raw='{"2":{"z":[4,null],"a":"汉字"},"id":"T-SYNTH","plan_version":1,"10":{"a":true},"authoring":{"seat":"Astra","output_ref":"fixture/T-SYNTH/v1","content_sha256":"ignored"}}';
 assert.equal(canonicalAuthoringSourceDigest(raw),'28bd2c92807acd7b1340b453f155858c11571b86cc7cdaafff09239a5201f726');
 assert.notEqual(canonicalAuthoringSourceDigest(raw),canonicalAuthoringSourceDigest(raw.replace('"z":[4,null]','"z":[4,null],"content_sha256":"retained"')));
});
test('ordinary sourced/signed decisions are synthetic eligible only, never release',()=>{
 const x=pretendAstra();
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,x.c),eligible('astra'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,mode:'live' as 'synthetic-only'}),refused('synthetic-catalogue-required'));
});
test('package JSON invalid, unsafe version, mismatching use of authoring output version or changed canonical field rejects',()=>{
 const x=pretendAstra();
 assert.deepEqual(checkSyntheticAuthoringSource('[]',x.c),refused('invalid-task-json'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw.replace('"plan_version":2','"plan_version":9007199254740994'),x.c),refused('invalid-task-version'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw.replace('/v2','/v3'),x.c),refused('invalid-authoring'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw.replace('virtual task','Virtual task'),x.c),refused('digest-mismatch'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw.replace('"check":{','"unsupported":1.5,"check":{'),x.c),refused('canonical-shape-unsupported'));
});
test('real input byte change even equivalent JSON is not silently approved',()=>{
 const x=pretendAstra();
 assert.equal(canonicalAuthoringSourceDigest(x.raw),canonicalAuthoringSourceDigest(x.raw+'\n'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw+'\n',x.c),refused('original-mismatch'));
});
test('original lookup requires exact object, byte hash, declaration digest and global one record',()=>{
 const x=pretendAstra();
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,originals:[]}),refused('original-unavailable'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,originals:[x.original,x.original]}),refused('ambiguous-original'));
 for(const bad of [
  {...x.original,taskId:'different task'},
  {...x.original,planVersion:3},
  {...x.original,originalJson:x.original.originalJson+'\n'},
  {...x.original,originalJson:'{}',originalBytesSha256:hash('{}')},
 ]) assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,originals:[bad]}),refused('original-mismatch'));
});
test('synthetic issued evidence requires exact independently designated signer and approved raw/draft object',()=>{
 const x=pretendAstra();
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,issuances:[]}),refused('issuance-unavailable'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,issuances:[x.issue,x.issue]}),refused('ambiguous-issuance'));
 for(const bad of [
  {...x.issue,signerId:'Astra'}, {...x.issue,approvalRef:' '}, {...x.issue,planVersion:3},
  {...x.issue,packageBytesSha256:hash('different')}, {...x.issue,originalBytesSha256:hash('different draft')},
 ]) assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,issuances:[bad]}),refused('issuance-mismatch'));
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
 const permit=x.permit!;
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,x.c),eligible('waiver'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,waivers:[]}),refused('waiver-unavailable'));
 assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,waivers:[permit,permit]}),refused('ambiguous-waiver'));
 for(const bad of [
  {...permit,authorSeat:'someone else'}, {...permit,reason:'unapproved rationale'}, {...permit,ownerId:'fixture-Drafter'},
  {...permit,outputRef:'fixture/PF-E1-FIXTURE/v3'}, {...permit,packageBytesSha256:hash('different bytes')},
 ]) assert.deepEqual(checkSyntheticAuthoringSource(x.raw,{...x.c,waivers:[bad]}),refused('waiver-mismatch'));
});
test('malformed declared authoring is not a legacy opt-out despite a matching approved fixture entry',()=>{
 const raw=JSON.stringify({id,plan_version:2,authoring:null});
 const permit={taskId:id,planVersion:2,packageBytesSha256:hash(raw),ownerId:'fixture-Owner',approvalRef:'legacy-approval-1',status:'fixture-approved'} as const;
 assert.deepEqual(checkSyntheticAuthoringSource(raw,{...catalogue(),legacy:[permit]}),refused('invalid-authoring'));
});
