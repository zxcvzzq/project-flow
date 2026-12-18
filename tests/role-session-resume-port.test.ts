import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { createExactResumeProjection, type ExactResumeRecord } from '../src/core/role-session.ts';
import {
  initializeLocalRoleSessionLedger, inspectLocalRoleSessionLedger, matchesLocalRoleSessionOwner, reviewLocalRoleSessionLedger,
} from '../src/core/role-session-ledger.ts';
import {
  createOfflineResumeFixture, type OfflineSyntheticEvidence, type OfflineSyntheticExecutor, type OfflineSyntheticToken,
} from '../src/core/role-session-resume-port.ts';

const hash = (s: string) => s.repeat(64);
const oid = (s: string) => s.repeat(40);
const binding = {
  taskId:'PF-C2-OFFLINE-PORT-01',role:'builder',executor:'pf-test-double',model:'pf-only-synthetic-01',
  cwd:'/private/synthetic',sessionRef:'session-fixture-01',packageBlob:oid('a'),inputSha256:hash('b'),
};
const route = { provider:'pf-test-double',requestedModel:binding.model,selectedModel:binding.model,
  profileSha256:hash('c'),observationSha256:hash('d') };
const record: ExactResumeRecord = {
  binding,route,repoKey:hash('1'),deliveryBase:oid('f'),approvedGeneration:'offline-fixture-01',
};
const key=createExactResumeProjection(record)!.key;
const lease={id:'synthetic-exclusive',logicalKey:key,observationSha256:hash('e')};
const start={sessionRef:binding.sessionRef,eventSha256:hash('2')};
const output={attachEventSha256:hash('3'),oid:oid('2'),receiptBlob:oid('3'),successfulExit:true};
const before={eventSha256:start.eventSha256,binding,route,checkpointSha256:hash('4'),noSideEffects:true};
const ready={kind:'request-resume',request:binding,route:{...route,observationSha256:hash('5')},
  native:{state:'available',binding,observationSha256:lease.observationSha256},lease,checkpointSha256:before.checkpointSha256} as const;
const attached={eventSha256:output.attachEventSha256,attach:{kind:'confirm-attach',binding,
  route:{...route,observationSha256:hash('6')},lease,evidenceSha256:output.attachEventSha256}} as const;
const proof={receiptPath:'fixtures/c2-demo-receipt.md',descendantOfFrozenBase:true,exactApprovedWrites:true,
  delivery:{kind:'verify-delivery',lease,proof:{oid:output.oid,receiptBlob:output.receiptBlob,
    checkTargetOid:output.oid,checkReceiptBlob:output.receiptBlob,checkEvidenceSha256:hash('7'),successfulExit:true,checkPassed:true}}} as const;

function harness(options: { enabled?: boolean; initialize?: boolean; executor?: Partial<OfflineSyntheticExecutor>;
  witnesses?: Partial<OfflineSyntheticEvidence> } = {}) {
  const directory=mkdtempSync(join(realpathSync(tmpdir()),'pf-c2-offline-port-'));
  if (options.initialize!==false) initializeLocalRoleSessionLedger(directory);
  const calls: Array<{part:string; args:unknown}>=[];
  const evidence: OfflineSyntheticEvidence={
    readStart:first => options.witnesses?.readStart ? options.witnesses.readStart(first) : before,
    readResume:(session,k) => options.witnesses?.readResume ? options.witnesses.readResume(session,k) : ready,
    readAttach:result => options.witnesses?.readAttach ? options.witnesses.readAttach(result) : attached,
    readDelivery:result => options.witnesses?.readDelivery ? options.witnesses.readDelivery(result) : proof,
  };
  const instance=createOfflineResumeFixture({
    ...(options.enabled===false?{}:{mode:'synthetic-fixture-only'}),directory,evidence,
    executor:{
      startFixture:args=>{ calls.push({part:'start',args}); return options.executor?.startFixture?.(args) ?? start; },
      resumeFixture:args=>{ calls.push({part:'resume',args}); return options.executor?.resumeFixture?.(args) ?? output; },
    },
  });
  return {instance,directory,calls};
}

async function checkpoint(h: ReturnType<typeof harness>): Promise<OfflineSyntheticToken> {
  const result=await h.instance.startFixture(record);
  assert.equal(result.disposition,'checkpoint');
  if (result.disposition !== 'checkpoint') throw new Error('expected checkpoint');
  return result.token;
}

test('disabled is inert even without a database; actual-model fixture input denied at gate', async () => {
  const closed=harness({enabled:false,initialize:false});
  assert.deepEqual(await closed.instance.startFixture(record),{disposition:'disabled'});
  assert.deepEqual(await closed.instance.resumeFixture({key,owner:hash('0')}),{disposition:'disabled'});
  assert.deepEqual(closed.calls,[]);
  const live=harness();
  const db=join(live.directory,'pf-c2-role-session-v1.sqlite');
  const initial=readFileSync(db);
  assert.deepEqual(await live.instance.startFixture({...record,binding:{...binding,model:'deepseek-flash'}}),{disposition:'refused'});
  assert.deepEqual(await live.instance.startFixture({...record,route:{...route,selectedModel:'deepseek-v4-flash'}}),{disposition:'refused'});
  assert.deepEqual(live.calls,[]);
  assert.deepEqual(readFileSync(db),initial);
});

test('local synthetic entry starts once, resumes exactly original ID, independently checks and registers once', async () => {
  const h=harness(); const token=await checkpoint(h);
  assert.equal(inspectLocalRoleSessionLedger(h.directory,key)?.state.resumeCount,0);
  const result=await h.instance.resumeFixture(token);
  assert.deepEqual(result,{disposition:'fixture-delivery',key,oid:output.oid,receiptBlob:output.receiptBlob,resumeCount:1});
  assert.deepEqual(h.calls,[{part:'start',args:{taskId:binding.taskId,role:binding.role}},
    {part:'resume',args:{taskId:binding.taskId,role:binding.role,sessionRef:binding.sessionRef}}]);
  assert.equal(inspectLocalRoleSessionLedger(h.directory,key)?.state.phase.phase,'delivered');
  assert.deepEqual(await h.instance.resumeFixture(token),{disposition:'duplicate'});
  assert.deepEqual(await h.instance.startFixture(record),{disposition:'duplicate'});
  assert.equal(h.calls.length,2);
});

test('no first checkpoint from wrong session, mismatch, missing or unsafe evidence; claim never auto-forks', async () => {
  for(const options of [
    {executor:{startFixture:()=>({...start,sessionRef:'session-fixture-wrong'})}},
    {witnesses:{readStart:()=>undefined}},
    {witnesses:{readStart:()=>({...before,route:{...route,selectedModel:'unexpected'}})}},
    {witnesses:{readStart:()=>({...before,noSideEffects:false})}},
  ]) {
    const h=harness(options);
    assert.deepEqual(await h.instance.startFixture(record),{disposition:'manual-review',key});
    assert.deepEqual(await h.instance.startFixture(record),{disposition:'duplicate'});
    assert.equal(inspectLocalRoleSessionLedger(h.directory,key)?.state.phase.phase,'uncertain');
    assert.equal(h.calls.length,1);
  }
});

test('missing preflight, busy/unknown, missing lease and wrong identity refuse before resume call', async () => {
  const variants: OfflineSyntheticEvidence['readResume'][]=[
    ()=>undefined, ()=>({...ready,native:{...ready.native,state:'in-use'}}),
    ()=>({...ready,native:{...ready.native,state:'unavailable'}}),
    ()=>({...ready,lease:{...lease,observationSha256:''}}),
    ...[{sessionRef:'session-fixture-other'},{taskId:'other'},{role:'auditor'},{cwd:'/private/other'},
      {executor:'other'},{model:'other'},{packageBlob:oid('8')},{inputSha256:hash('8')}].map(diff =>
        ()=>({...ready,request:{...binding,...diff}})),
    ()=>({...ready,route:{...ready.route,provider:'other'}}),
    ()=>({...ready,route:{...ready.route,selectedModel:'deepseek-flash'}}),
    ()=>({...ready,route:{...ready.route,profileSha256:hash('9')}}),
    ()=>({...ready,route}),
  ];
  for (const readResume of variants) {
    const h=harness({witnesses:{readResume}});const token=await checkpoint(h);
    assert.deepEqual(await h.instance.resumeFixture(token),{disposition:'refused'});
    assert.equal(inspectLocalRoleSessionLedger(h.directory,key)?.state.phase.phase,'safe-interruption');
    assert.deepEqual(h.calls.map(c=>c.part),['start']);
  }
});

test('unowned tokens never read injected evidence, never mutate state and reveal no owner', async () => {
  let evidenceReads=0;
  const h=harness({ witnesses:{ readResume:()=>{ evidenceReads++; return ready; } } });
  const token=await checkpoint(h);
  const database=join(h.directory,'pf-c2-role-session-v1.sqlite');
  const before=readFileSync(database);
  assert.equal(matchesLocalRoleSessionOwner(h.directory,key,token.owner),true);
  assert.equal(matchesLocalRoleSessionOwner(h.directory,key,hash('0')),false);
  assert.equal(matchesLocalRoleSessionOwner(h.directory,hash('9'),token.owner),false);
  for (const wrong of [{...token,owner:hash('0')},{...token,owner:''},{...token,key:hash('9')}]) {
    const result=await h.instance.resumeFixture(wrong);
    assert.deepEqual(result,{disposition:'refused'});
    assert.ok(!JSON.stringify(result).includes(token.owner));
  }
  assert.equal(evidenceReads,0);
  assert.deepEqual(h.calls.map(c=>c.part),['start']);
  assert.deepEqual(readFileSync(database),before);
  assert.equal(inspectLocalRoleSessionLedger(h.directory,key)?.state.phase.phase,'safe-interruption');
  assert.equal((await h.instance.resumeFixture(token)).disposition,'fixture-delivery');
  assert.equal(evidenceReads,1,'matching owner may reach evidence; durable append still decides');
});

test('two simultaneous resume requests share one durable reservation and one synthetic callback; forged owner cannot act', async () => {
  const h=harness(); const token=await checkpoint(h);
  assert.deepEqual(await h.instance.resumeFixture({...token,owner:hash('0')}),{disposition:'refused'});
  const results=await Promise.all([h.instance.resumeFixture(token),h.instance.resumeFixture(token)]);
  assert.deepEqual(results.map(r=>r.disposition).sort(),['fixture-delivery','refused']);
  assert.deepEqual(h.calls.map(c=>c.part),['start','resume']);
  assert.equal(inspectLocalRoleSessionLedger(h.directory,key)?.state.resumeCount,1);
});

test('unknown exception after reservation stays manual and never attempts another attach', async () => {
  const h=harness({executor:{resumeFixture:()=>{throw new Error('synthetic process interrupted');}}});
  const token=await checkpoint(h);
  for(let i=0;i<2;i++) assert.deepEqual(await h.instance.resumeFixture(token),{disposition:'manual-review',key});
  const stored=inspectLocalRoleSessionLedger(h.directory,key)?.state;
  assert.equal(stored?.phase.phase,'uncertain');
  assert.equal(stored?.resumeCount,0);
  assert.deepEqual(h.calls.map(c=>c.part),['start','resume']);
  assert.equal(reviewLocalRoleSessionLedger(h.directory,key).autoRestart,false);
});

test('no attached count for stale/wrong source, reused model evidence or wrong original session', async () => {
  for(const readAttach of [
    ()=>undefined,
    ()=>({...attached,eventSha256:hash('8')}),
    ()=>({...attached,attach:{...attached.attach,binding:{...binding,sessionRef:'session-fixture-other'}}}),
    ()=>({...attached,attach:{...attached.attach,route:ready.route}}),
    ()=>({...attached,attach:{...attached.attach,lease:{...lease,id:'foreign'}}}),
  ]) {
    const h=harness({witnesses:{readAttach}}); const token=await checkpoint(h);
    assert.deepEqual(await h.instance.resumeFixture(token),{disposition:'manual-review',key});
    const state=inspectLocalRoleSessionLedger(h.directory,key)?.state;
    assert.equal(state?.phase.phase,'uncertain');
    assert.equal(state?.resumeCount,0);
  }
});

test('an exact attach without one independently checked successful result never publishes an unverified delivery', async () => {
  for(const options of [
    {executor:{resumeFixture:()=>({...output,successfulExit:false})}},
    {witnesses:{readDelivery:()=>undefined}},
    {witnesses:{readDelivery:()=>({...proof,receiptPath:'old/receipt.md'})}},
    {witnesses:{readDelivery:()=>({...proof,descendantOfFrozenBase:false})}},
    {witnesses:{readDelivery:()=>({...proof,exactApprovedWrites:false})}},
    {witnesses:{readDelivery:()=>({...proof,delivery:{...proof.delivery,proof:{...proof.delivery.proof,receiptBlob:oid('8')}}})}},
    {witnesses:{readDelivery:()=>({...proof,delivery:{...proof.delivery,proof:{...proof.delivery.proof,checkTargetOid:oid('8')}}})}},
    {witnesses:{readDelivery:()=>({...proof,delivery:{...proof.delivery,proof:{...proof.delivery.proof,checkPassed:false}}})}},
  ]) {
    const h=harness(options);const token=await checkpoint(h);
    assert.deepEqual(await h.instance.resumeFixture(token),{disposition:'manual-review',key});
    const state=inspectLocalRoleSessionLedger(h.directory,key)?.state;
    assert.equal(state?.phase.phase,'uncertain');
    assert.equal(state?.resumeCount,1);
  }
});
