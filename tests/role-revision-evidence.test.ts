import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateSyntheticRoleRevision } from '../src/core/role-revision-evidence.ts';

const hash = (s: string) => s.repeat(64);
const git = (s: string) => s.repeat(40);
const frozen = {taskId:'PF-C3-HANDOFF-DRY-01',packageBlob:git('a'),inputSha256:hash('b')};
const delivery1 = {oid:git('1'),receiptBlob:git('2')};
const audit1 = {oid:git('3'),receiptBlob:git('4')};
const delivery2 = {oid:git('5'),receiptBlob:git('6')};
const audit2 = {oid:git('7'),receiptBlob:git('8')};
const builder = {role:'builder',actor:'fixture-builder',sessionRef:'fixture-session-one',routeRef:hash('1')};
const auditor = {role:'auditor',actor:'fixture-auditor',sessionRef:'fixture-session-two',routeRef:hash('2')};

function fixture() {
  return structuredClone({
    mode:'synthetic-handoff-only',contract:frozen,
    first:{kind:'initial-delivery',by:builder,contract:frozen,eventSha256:hash('3'),delivery:delivery1},
    returned:{kind:'independent-return',by:auditor,contract:frozen,eventSha256:hash('4'),
      target:delivery1,audit:audit1,decision:'changes-requested',findings:['F1','F2']},
    revised:{kind:'revised-delivery',by:builder,contract:frozen,eventSha256:hash('5'),
      previous:delivery1,returnAudit:audit1,delivery:delivery2,addressed:['F2','F1'],
      lineage:{ancestorOid:delivery1.oid,resultOid:delivery2.oid,evidenceSha256:hash('6')}},
    checked:{kind:'independent-recheck',by:auditor,contract:frozen,eventSha256:hash('7'),
      target:delivery2,previousAudit:audit1,audit:audit2,decision:'checked',
      rerunPassed:['F1','F2'],impactRerunPassed:true},
  });
}
function reject(v: unknown, reason: string, args: { contract?: unknown; observed?: unknown } = {}) {
  const result=validateSyntheticRoleRevision('contract' in args?args.contract:frozen,v,'observed' in args?args.observed:[]);
  assert.deepEqual(result,{eligible:false,kind:'synthetic-evidence-shape-only',reason});
}

test('four distinct synthetic events link first candidate, return, revision and checked exact artifacts', () => {
  const p=fixture();
  const result=validateSyntheticRoleRevision(frozen,p,[]);
  assert.ok(result.eligible);
  assert.equal(result.kind,'synthetic-evidence-shape-only');
  assert.match(result.handoffKey,/^[a-f0-9]{64}$/);
  assert.deepEqual(result.closedFindings,['F1','F2']);
  assert.deepEqual(p,fixture(),'inputs unchanged');
});

test('requires explicit synthetic mode and the same frozen package/input in every stage', () => {
  const p=fixture();
  reject({...p,mode:'real'},'contract');
  reject(p,'contract',{contract:{...frozen,taskId:'actual-task'}});
  for(const stage of ['first','returned','revised','checked'] as const) {
    for(const diff of [{taskId:'different-task'},{packageBlob:git('9')},{inputSha256:hash('a')}]) {
      const item=fixture();
      item[stage].contract={...item[stage].contract,...diff};
      reject(item,'contract');
    }
  }
  reject(p,'shape',{observed:undefined});
});

test('complete stages and genuine-looking evidence IDs required; roles are never interchangeable', () => {
  const p=fixture();
  reject({...p,revised:undefined},'shape');
  reject({...p,returned:{...p.returned,eventSha256:'no-evidence'}},'shape');
  reject({...p,first:{...p.first,kind:'independent-return'}},'shape');
  reject({...p,checked:{...p.checked,by:builder}},'roles');
  reject({...p,returned:{...p.returned,by:{...auditor,actor:builder.actor}}},'roles');
  reject({...p,returned:{...p.returned,by:{...auditor,sessionRef:builder.sessionRef}}},'roles');
});

test('each role must independently reuse its own actor, exact session and route fact', () => {
  const p=fixture();
  for(const diff of [{sessionRef:'replacement'},{actor:'another'},{routeRef:hash('a')}]) {
    reject({...p,revised:{...p.revised,by:{...builder,...diff}}},'session');
    reject({...p,checked:{...p.checked,by:{...auditor,...diff}}},'session');
  }
});

test('rejects lookalike, old or different receipt blob for the same Git object', () => {
  const p=fixture();
  reject({...p,first:{...p.first,delivery:{...delivery1,receiptBlob:''}}},'version');
  reject({...p,returned:{...p.returned,target:{...delivery1,receiptBlob:git('9')}}},'audit-binding');
  reject({...p,revised:{...p.revised,returnAudit:{...audit1,receiptBlob:git('9')}}},'audit-binding');
  reject({...p,revised:{...p.revised,previous:delivery2}},'audit-binding');
  reject({...p,checked:{...p.checked,target:delivery1}},'audit-binding');
  reject({...p,checked:{...p.checked,target:{...delivery2,receiptBlob:git('9')}}},'audit-binding');
  reject({...p,checked:{...p.checked,previousAudit:{...audit1,oid:audit2.oid}}},'audit-binding');
  reject({...p,checked:{...p.checked,decision:'FORMAL_ACCEPTANCE'}},'audit-binding');
  reject({...p,revised:{...p.revised,lineage:{...p.revised.lineage,ancestorOid:git('9')}}},'lineage');
});

test('original findings all need revision and recheck; zero, missing, extra, duplicate and stale runs fail', () => {
  const p=fixture();
  reject({...p,returned:{...p.returned,findings:[]}},'findings');
  reject({...p,revised:{...p.revised,addressed:['F1','NEW']}},'findings');
  reject({...p,checked:{...p.checked,rerunPassed:['F1']}},'findings');
  reject({...p,checked:{...p.checked,rerunPassed:['F1','F1']}},'duplicate');
  reject({...p,checked:{...p.checked,rerunPassed:[,'F2']}},'findings');
  reject({...p,checked:{...p.checked,impactRerunPassed:false}},'findings');
});

test('rejects repeated evidence, unchanged result or audit, and replay under re-labelled corroboration', () => {
  const p=fixture();
  reject({...p,revised:{...p.revised,eventSha256:p.first.eventSha256}},'duplicate');
  reject({...p,revised:{...p.revised,delivery:delivery1}},'duplicate');
  reject({...p,checked:{...p.checked,audit:audit1}},'duplicate');
  const initial=validateSyntheticRoleRevision(frozen,p,[]);
  assert.ok(initial.eligible);
  reject(p,'duplicate',{observed:[initial.handoffKey]});
  reject(p,'duplicate',{observed:[hash('f'),hash('f')]});
  const relabel={...p,checked:{...p.checked,eventSha256:hash('d'),audit:{oid:git('9'),receiptBlob:git('0')}}};
  const renamed=validateSyntheticRoleRevision(frozen,relabel,[]);
  assert.ok(renamed.eligible);
  assert.equal(initial.handoffKey,renamed.handoffKey);
  reject(relabel,'duplicate',{observed:[initial.handoffKey]});
});
