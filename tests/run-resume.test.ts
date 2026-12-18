import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceExactResume, createExactResumeProjection } from '../src/core/role-session.ts';
import type { ExactResumeEvidence, ExactResumeProjection, ExactResumeRecord } from '../src/core/role-session.ts';

const sha = (s: string) => s.repeat(64);
const oid = (s: string) => s.repeat(40);
const binding = {
  taskId: 'C2-DEMO', role: 'builder', executor: 'dsh', model: 'deepseek-v4-flash',
  cwd: '/isolated/repo', sessionRef: 'session-c2', packageBlob: oid('a'), inputSha256: sha('b'),
};
const route = {
  provider: 'deepseek', requestedModel: binding.model, selectedModel: binding.model,
  profileSha256: sha('c'), observationSha256: sha('d'),
};
const record = {
  binding, route, repoKey: sha('e'), deliveryBase: oid('f'), approvedGeneration: 'approved-01',
};
const checkpointSha256 = sha('8');

function start(input: ExactResumeRecord = record): ExactResumeProjection {
  const state = createExactResumeProjection(input);
  assert.ok(state);
  return state;
}
function step(state: ExactResumeProjection, event: ExactResumeEvidence): ExactResumeProjection {
  const result = advanceExactResume(state, event);
  assert.equal(result.accepted, true, JSON.stringify(result));
  if (!result.accepted) throw new Error('unreachable');
  return result.state;
}
function deny(state: ExactResumeProjection, event: ExactResumeEvidence, reason: string): void {
  assert.deepEqual(advanceExactResume(state, event), { accepted: false, reason });
}

function request(state: ExactResumeProjection): Extract<ExactResumeEvidence, { kind: 'request-resume' }> {
  const observationSha256 = sha('9');
  return { kind: 'request-resume', request: binding, native: { state: 'available', binding, observationSha256 },
    route: { ...route, observationSha256: sha('0') }, checkpointSha256, lease: { id: 'lease-1', logicalKey: state.key, observationSha256 } };
}
function stop(): ExactResumeProjection {
  return step(start(), { kind: 'safe-stop', noSideEffects: true, evidenceSha256: checkpointSha256 });
}
function attach(r: ReturnType<typeof request>): Extract<ExactResumeEvidence, { kind: 'confirm-attach' }> {
  return { kind: 'confirm-attach', binding, route: { ...r.route, observationSha256: sha('1') },
    lease: r.lease, evidenceSha256: sha('2') };
}
const proof = { oid: oid('1'), receiptBlob: oid('2'), checkTargetOid: oid('1'),
  checkReceiptBlob: oid('2'), checkEvidenceSha256: sha('3'), successfulExit: true, checkPassed: true };
function resumed(): { state: ExactResumeProjection; resume: ReturnType<typeof request> } {
  const interrupted = stop(); const resume = request(interrupted);
  return { state: step(step(interrupted, resume), attach(resume)), resume };
}

test('stable delivery identity ignores native session ID and binds approval generation, package, role and clone', () => {
  assert.equal(start().key, start({ ...record, binding: { ...binding, sessionRef: 'session-other' } }).key);
  const variants = [{ ...record, approvedGeneration: 'approved-02' }, { ...record, repoKey: sha('1') },
    { ...record, deliveryBase: oid('1') }, { ...record, binding: { ...binding, packageBlob: oid('1') } },
    { ...record, binding: { ...binding, taskId: 'other' } }, { ...record, binding: { ...binding, inputSha256: sha('1') } },
    { ...record, binding: { ...binding, role: 'auditor' } }];
  for (const v of variants) assert.notEqual(start(v).key, start().key);
});

test('route absence or mismatched literal cannot create resume state', () => {
  assert.equal(createExactResumeProjection({ ...record, route: { ...route, selectedModel: 'deepseek-flash' } }), undefined);
  assert.equal(createExactResumeProjection({ ...record, route: { ...route, profileSha256: '' } }), undefined);
  assert.equal(createExactResumeProjection({ ...record, route: { ...route, observationSha256: 'profile alias' } }), undefined);
});

test('missing or unsafe checkpoint cannot queue same-session request', () => {
  const initial = start();
  deny(initial, request(initial), 'phase');
  deny(initial, { kind: 'safe-stop', noSideEffects: false, evidenceSha256: checkpointSha256 }, 'checkpoint');
  const interrupted = stop();
  deny(interrupted, { ...request(interrupted), checkpointSha256: sha('7') }, 'checkpoint');
});

test('wrong task, role, cwd, session, executor, input and package fail closed', () => {
  const interrupted = stop(); const resume = request(interrupted);
  for (const diff of [{taskId:'other'}, {role:'auditor'}, {cwd:'/isolated/other'}, {sessionRef:'session-other'},
     {executor:'other'}, {inputSha256:sha('7')}, {packageBlob:oid('7')}]) {
    deny(interrupted, {...resume,request:{...binding,...diff}}, 'binding');
  }
});

test('native availability, real-workspace snapshot and lease observation must agree', () => {
  const interrupted = stop(); const resume = request(interrupted);
  for (const state of ['in-use','unavailable','unknown']) {
    deny(interrupted,{...resume,native:{state,binding,observationSha256:resume.lease.observationSha256}},'binding');
  }
  deny(interrupted,{...resume,native:{state:'available',binding,observationSha256:sha('7')}},'lease');
  deny(interrupted,{...resume,native:{state:'available',binding:{...binding,cwd:'/isolated/other'},observationSha256:resume.lease.observationSha256}},'binding');
  deny(interrupted,{...resume,lease:{...resume.lease,logicalKey:sha('7')}},'lease');
});

test('requested attach is not proof of resume; profile, provider, literal or lease drift still fail', () => {
  const interrupted = stop(); const resume = request(interrupted);
  const phase = step(interrupted,resume);
  assert.equal(phase.resumeCount,0);
  deny(phase,resume,'phase');
  deny(phase,{...attach(resume),route:{...route,selectedModel:'deepseek-flash'}},'route');
  deny(phase,{...attach(resume),route:{...route,provider:'other'}},'route');
  deny(phase,{...attach(resume),route:{...route,profileSha256:sha('7')}},'route');
  deny(phase,{...attach(resume),binding:{...binding,sessionRef:'session-other'}},'binding');
  deny(phase,{...attach(resume),lease:{...resume.lease,id:'other-lease'}},'lease');
  const resumed = step(phase,attach(resume));
  assert.equal(resumed.resumeCount,1);
  deny(resumed,attach(resume),'phase');
});

test('unverified, stale or non-successful artifact cannot become a C2 delivery', () => {
  const {state,resume} = resumed();
  for (const diff of [{checkPassed:false},{successfulExit:false},{checkTargetOid:oid('7')},
    {checkReceiptBlob:oid('7')},{oid:record.deliveryBase,checkTargetOid:record.deliveryBase},{checkEvidenceSha256:''}]) {
    deny(state,{kind:'verify-delivery',lease:resume.lease,proof:{...proof,...diff}},'delivery');
  }
  deny(state,{kind:'verify-delivery',lease:{...resume.lease,id:'lost'},proof},'lease');
});

test('exact checked OID and receipt delivery replays without change; another output cannot fork', () => {
  const {state,resume} = resumed();
  const event = {kind:'verify-delivery',lease:resume.lease,proof} as const;
  const ended = step(state,event);
  assert.deepEqual(advanceExactResume(ended,event),{accepted:true,changed:false,state:ended});
  // Exact artifacts do not authorize replay under a different or malformed lease.
  for (const diff of [
    { id:'other-lease' }, { logicalKey:sha('7') }, { observationSha256:sha('7') },
    { id:'' }, { observationSha256:'' },
  ]) {
    deny(ended,{...event,lease:{...resume.lease,...diff}},'lease');
  }
  assert.deepEqual(advanceExactResume(ended,event),{accepted:true,changed:false,state:ended});
  deny(ended,{...event,proof:{...proof,receiptBlob:oid('7'),checkReceiptBlob:oid('7')}},'delivery');
  deny(ended,resume,'phase');
  assert.equal(ended.resumeCount,1);
});

test('ambiguous crash before or after native attach stops rather than retrying or registering delivery', () => {
  const interrupted = stop(); const resume = request(interrupted);
  const requested = step(interrupted,resume);
  for (const inFlight of [requested,step(requested,attach(resume))]) {
    const stopped = step(inFlight,{kind:'mark-uncertain'});
    deny(stopped,resume,'phase');
    deny(stopped,attach(resume),'phase');
    deny(stopped,{kind:'verify-delivery',lease:resume.lease,proof},'phase');
    assert.equal(stopped.resumeCount,inFlight.resumeCount);
  }
});
