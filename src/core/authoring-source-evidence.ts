import {createHash} from 'node:crypto';
import {AuthoringError, validateAuthoring} from './authoring.ts';

const MAX_FIXTURE_BYTES = 1024 * 1024;
const DIGEST = /^[a-f0-9]{64}$/u;
type RecordObject = Record<string,unknown>;

export interface SyntheticPackageBinding {
  taskId:string;
  planVersion:number;
  packageBytesSha256:string;
}
export interface SyntheticSourceBinding extends SyntheticPackageBinding {
  outputRef:string;
  authorSeat:string;
  canonicalSha256:string;
}
export interface SyntheticOriginal extends SyntheticSourceBinding {
  originalJson:string;
  originalBytesSha256:string;
}
export interface SyntheticIssuance extends SyntheticSourceBinding {
  signerId:string;
  approvalRef:string;
  status:'fixture-approved';
  originalBytesSha256:string;
}
export interface SyntheticLegacyApproval extends SyntheticPackageBinding {
  ownerId:string;
  approvalRef:string;
  status:'fixture-approved';
}
export interface SyntheticWaiverApproval extends SyntheticSourceBinding {
  ownerId:string;
  approvalRef:string;
  status:'fixture-approved';
  reason:string;
}

/** Externally supplied, in-memory *synthetic* witness set. Records are not signatures. */
export interface SyntheticSourceCatalogue {
  mode:'synthetic-only';
  trustedFixtureSignerId:string;
  trustedFixtureOwnerId:string;
  originals:readonly SyntheticOriginal[];
  issuances:readonly SyntheticIssuance[];
  legacy:readonly SyntheticLegacyApproval[];
  waivers:readonly SyntheticWaiverApproval[];
}

type Refusal = 'synthetic-catalogue-required'|'invalid-task-json'|'invalid-task-version'|
  'missing-legacy-approval'|'ambiguous-legacy-approval'|'invalid-legacy-approval'|
  'invalid-authoring'|'canonical-shape-unsupported'|'digest-mismatch'|
  'original-unavailable'|'ambiguous-original'|'original-mismatch'|
  'issuance-unavailable'|'ambiguous-issuance'|'issuance-mismatch'|
  'waiver-unavailable'|'ambiguous-waiver'|'waiver-mismatch';

export type SyntheticAuthoringDecision =
  | { outcome:'eligible-in-synthetic-check'; classification:'astra'|'waiver'|'legacy'; releaseAuthorized:false }
  | { outcome:'refused'; reason:Refusal; releaseAuthorized:false };

const wellFormed = (value:string) => !/[\uD800-\uDFFF]/u.test(value);
const hash = (text:string) => createHash('sha256').update(text,'utf8').digest('hex');
const object = (x:unknown):x is RecordObject => typeof x==='object' && x!==null && !Array.isArray(x);
const text = (x:unknown):x is string => typeof x==='string' && x.trim().length>0;
const refuse = (reason:Refusal):SyntheticAuthoringDecision => ({outcome:'refused',reason,releaseAuthorized:false});
const eligible = (classification:'astra'|'waiver'|'legacy'):SyntheticAuthoringDecision =>
  ({outcome:'eligible-in-synthetic-check',classification,releaseAuthorized:false});

function codepoints(a:string,b:string):number {
  const aa=Array.from(a), bb=Array.from(b);
  for(let i=0;i<Math.min(aa.length,bb.length);i++){
    const difference=aa[i]!.codePointAt(0)!-bb[i]!.codePointAt(0)!;
    if(difference!==0)return difference;
  }
  return aa.length-bb.length;
}

/** Narrow Astra-profile subset: ordinary parsed JSON and safe integer numbers only.
 * Numeric formats beyond that profile, explicit Unicode errors and unpaired
 * surrogate strings are not attested here. Exact bytes are bound separately.
 */
function canonicalValue(value:unknown,depth=0):string {
  if(depth>80)throw new TypeError('fixture nesting unsupported');
  if(value===null || typeof value==='boolean')return JSON.stringify(value);
  if(typeof value==='string'){
    if(!wellFormed(value))throw new TypeError('fixture Unicode unsupported');
    return JSON.stringify(value);
  }
  if(typeof value==='number' && Number.isSafeInteger(value))return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(v=>canonicalValue(v,depth+1)).join(',')+']';
  if(object(value))return '{'+Object.keys(value).sort(codepoints)
    .map(k=>canonicalValue(k,depth+1)+':'+canonicalValue(value[k],depth+1)).join(',')+'}';
  throw new TypeError('fixture JSON value unsupported');
}

function taskJson(raw:unknown):RecordObject|null {
  if(typeof raw!=='string'||!wellFormed(raw)||Buffer.byteLength(raw,'utf8')>MAX_FIXTURE_BYTES)return null;
  try { const value:unknown=JSON.parse(raw); return object(value)?value:null; }
  catch { return null; }
}

/** Canonical digest from JSON; removes only top-level authoring.content_sha256. */
export function canonicalAuthoringSourceDigest(raw:string):string {
  const task=taskJson(raw);
  if(task===null)throw new TypeError('invalid fixture task JSON');
  if(object(task.authoring)){delete task.authoring.content_sha256;}
  return hash(canonicalValue(task));
}

function bound(record:SyntheticPackageBinding,target:SyntheticPackageBinding):boolean {
  return record.taskId===target.taskId && record.planVersion===target.planVersion &&
    record.packageBytesSha256===target.packageBytesSha256;
}
function sourceBound(record:SyntheticSourceBinding,target:SyntheticSourceBinding):boolean {
  return bound(record,target) && record.outputRef===target.outputRef && record.authorSeat===target.authorSeat &&
    record.canonicalSha256===target.canonicalSha256;
}

/** Proposed shared decision data only; no entrypoint consumes it. In-memory fixtures
 * cannot establish authenticity of inputs. Every result denies release. No file,
 * process, cryptographic signature verification, network or environment access.
 */
export function checkSyntheticAuthoringSource(raw:string,catalogue:SyntheticSourceCatalogue):SyntheticAuthoringDecision {
  if(catalogue?.mode!=='synthetic-only'||!text(catalogue.trustedFixtureSignerId)||
    !text(catalogue.trustedFixtureOwnerId)||!Array.isArray(catalogue.originals)||
    !Array.isArray(catalogue.issuances)||!Array.isArray(catalogue.legacy)||!Array.isArray(catalogue.waivers)||
    [...catalogue.originals,...catalogue.issuances,...catalogue.legacy,...catalogue.waivers].some(r=>!object(r)))
    return refuse('synthetic-catalogue-required');
  const task=taskJson(raw);
  if(task===null)return refuse('invalid-task-json');
  const planVersion=task.plan_version;
  if(!text(task.id)||typeof planVersion!=='number'||!Number.isSafeInteger(planVersion)||planVersion<1)
    return refuse('invalid-task-version');
  const pkg={taskId:task.id,planVersion,packageBytesSha256:hash(raw)};
  if(!Object.hasOwn(task,'authoring')){
    const matches=catalogue.legacy.filter(r=>r.taskId===pkg.taskId&&r.planVersion===pkg.planVersion);
    if(matches.length===0)return refuse('missing-legacy-approval');
    if(matches.length!==1)return refuse('ambiguous-legacy-approval');
    const permit=matches[0]!;
    return bound(permit,pkg)&&permit.status==='fixture-approved'&&permit.ownerId===catalogue.trustedFixtureOwnerId&&text(permit.approvalRef)
      ? eligible('legacy') : refuse('invalid-legacy-approval');
  }
  let declaration;
  try { declaration=validateAuthoring(task.authoring,{id:pkg.taskId,planVersion,requireDeclaration:true}); }
  catch(e){ if(e instanceof AuthoringError)return refuse('invalid-authoring'); throw e; }
  if(declaration===undefined)return refuse('invalid-authoring');
  let canonicalSha256:string;
  try {canonicalSha256=canonicalAuthoringSourceDigest(raw);}
  catch {return refuse('canonical-shape-unsupported');}
  if(canonicalSha256!==declaration.contentSha256)return refuse('digest-mismatch');
  const identity={...pkg,canonicalSha256,outputRef:declaration.outputRef,authorSeat:declaration.seat};
  const originals=catalogue.originals.filter(r=>r.outputRef===identity.outputRef);
  if(originals.length===0)return refuse('original-unavailable');
  if(originals.length!==1)return refuse('ambiguous-original');
  const original=originals[0]!;
  try {
    if(!sourceBound(original,identity)||!DIGEST.test(original.originalBytesSha256)||
      hash(original.originalJson)!==original.originalBytesSha256||
      canonicalAuthoringSourceDigest(original.originalJson)!==identity.canonicalSha256)
      return refuse('original-mismatch');
  } catch {return refuse('original-mismatch');}
  const issued=catalogue.issuances.filter(r=>r.outputRef===identity.outputRef);
  if(issued.length===0)return refuse('issuance-unavailable');
  if(issued.length!==1)return refuse('ambiguous-issuance');
  const issue=issued[0]!;
  if(!sourceBound(issue,identity)||issue.status!=='fixture-approved'||issue.signerId!==catalogue.trustedFixtureSignerId||
    issue.signerId===identity.authorSeat||!text(issue.approvalRef)||issue.originalBytesSha256!==original.originalBytesSha256)
    return refuse('issuance-mismatch');
  const waiver=declaration.waiver;
  if(identity.authorSeat==='Astra')return waiver===undefined ? eligible('astra') : refuse('waiver-mismatch');
  if(waiver===undefined)return refuse('waiver-unavailable');
  const waivers=catalogue.waivers.filter(r=>r.approvalRef===waiver.approvalRef);
  if(waivers.length===0)return refuse('waiver-unavailable');
  if(waivers.length!==1)return refuse('ambiguous-waiver');
  const permit=waivers[0]!;
  if(!sourceBound(permit,identity)||permit.status!=='fixture-approved'||permit.ownerId!==catalogue.trustedFixtureOwnerId||
    permit.ownerId===identity.authorSeat||permit.authorSeat!==waiver.substitute||permit.reason!==waiver.reason)
    return refuse('waiver-mismatch');
  return eligible('waiver');
}
