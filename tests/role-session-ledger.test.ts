import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createExactResumeProjection, type ExactResumeRecord } from '../src/core/role-session.ts';
import {
  initializeLocalRoleSessionLedger, inspectLocalRoleSessionLedger, openLocalRoleSessionLedger, reviewLocalRoleSessionLedger,
} from '../src/core/role-session-ledger.ts';

const hash = (v: string) => v.repeat(64);
const oid = (v: string) => v.repeat(40);
const binding = {
  taskId:'LOCAL-C2',role:'builder',executor:'synthetic',model:'literal-demo',cwd:'/private/synthetic',
  sessionRef:'session-demo',packageBlob:oid('a'),inputSha256:hash('a'),
};
const route = {
  provider:'synthetic',requestedModel:binding.model,selectedModel:binding.model,
  profileSha256:hash('b'),observationSha256:hash('c'),
};
const row: ExactResumeRecord = {
  binding,route,repoKey:hash('d'),deliveryBase:oid('d'),approvedGeneration:'approved-test-only',
};
const key = createExactResumeProjection(row)!.key;
const lease = { id:'native-proof-fixture',logicalKey:key,observationSha256:hash('e') };
const safe = { kind:'safe-stop',noSideEffects:true,evidenceSha256:hash('1') } as const;
const request = {
  kind:'request-resume',request:binding,native:{state:'available',binding,observationSha256:lease.observationSha256},
  route,lease,checkpointSha256:safe.evidenceSha256,
} as const;
const attach = { kind:'confirm-attach',binding,route,lease,evidenceSha256:hash('2') } as const;
const finish = {
  kind:'verify-delivery',lease,proof:{oid:oid('2'),receiptBlob:oid('3'),checkTargetOid:oid('2'),
    checkReceiptBlob:oid('3'),checkEvidenceSha256:hash('3'),successfulExit:true,checkPassed:true},
} as const;
const moduleUrl = new URL('../src/core/role-session-ledger.ts', import.meta.url).href;
const database = 'pf-c2-role-session-v1.sqlite';

function fixture(init = true): string {
  const root = mkdtempSync(join(realpathSync(tmpdir()),'pf-c2-local-ledger-'));
  if (init) initializeLocalRoleSessionLedger(root);
  return root;
}

function startWorker(root:string, body:string) {
  const code = `
    const { openLocalRoleSessionLedger } = await import(${JSON.stringify(moduleUrl)});
    const [root, encoded] = process.argv.slice(1);
    const { row, safe, request, attach, finish } = JSON.parse(encoded);
    process.stdout.write("ready\\n");
    process.stdin.once("data", () => {
      const store = openLocalRoleSessionLedger(root);
      ${body}
    });
  `;
  const child = spawn(process.execPath,['--disable-warning=ExperimentalWarning','--input-type=module','-e',code,
    root,JSON.stringify({row,safe,request,attach,finish})], {stdio:['pipe','pipe','pipe']});
  let output = ''; let errors = '';
  child.stderr.on('data', b => { errors += b.toString(); });
  let markReady!: () => void;
  const ready = new Promise<void>(resolve => { markReady = resolve; });
  child.stdout.on('data', b => { output += b.toString(); if (output.startsWith('ready\n')) markReady(); });
  const exit = new Promise<{ status:number|null; output:string; errors:string }>((resolve,reject) => {
    child.on('error',reject);
    child.on('close',status => resolve({status,output,errors}));
  });
  // Refuse to hang if a child exits without reaching the barrier.
  return { ready:Promise.race([ready,exit.then(x => { if (!x.output.startsWith('ready\n')) throw new Error(x.errors); })]),
    start: () => child.stdin.end('go'), exit };
}

test('read/open never initialize a missing ledger; initialization is explicit and exclusive', () => {
  const root=fixture(false);
  assert.throws(()=>inspectLocalRoleSessionLedger(root,key),/ENOENT/);
  assert.throws(()=>openLocalRoleSessionLedger(root),/ENOENT/);
  initializeLocalRoleSessionLedger(root);
  assert.throws(()=>initializeLocalRoleSessionLedger(root),/EEXIST/);
  assert.equal(inspectLocalRoleSessionLedger(root,key),undefined);
  assert.deepEqual(reviewLocalRoleSessionLedger(root,key),{ disposition:'no-record',autoRestart:false });
});

test('owner-only canonical directory and approved filesystem required', () => {
  const root=fixture(false);
  const openDirectory=join(root,'open-directory');
  mkdirSync(openDirectory,{mode:0o700});
  // Only this disposable fixture: the rejection must not depend on process umask.
  chmodSync(openDirectory,0o755);
  assert.equal(statSync(openDirectory).mode & 0o777,0o755);
  assert.throws(()=>initializeLocalRoleSessionLedger(openDirectory),/owner-only directory/);
  assert.throws(()=>initializeLocalRoleSessionLedger(root+'/.'),/noncanonical/);
});

test('two separate ordinary writers racing one key allow only one accepted claim and delivery', async () => {
  const root=fixture();
  const body=`
    const claim = store.claim(row);
    if (claim.claimed) {
      for (const e of [safe,request,attach,finish]) {
        const next = store.append(claim.state.key, claim.owner, e);
        if (!next.accepted || !next.changed) throw new Error("transition failed");
      }
    }
    console.log(claim.claimed ? "delivered" : "denied");
    store.close();
  `;
  const a=startWorker(root,body), b=startWorker(root,body);
  await Promise.all([a.ready,b.ready]);
  a.start(); b.start();
  const results=await Promise.all([a.exit,b.exit]);
  assert.deepEqual(results.map(r=>r.status),[0,0],results.map(r=>r.errors).join('\n'));
  assert.deepEqual(results.map(r=>r.output.trim().split('\n').at(-1)).sort(),['delivered','denied']);
  const state=inspectLocalRoleSessionLedger(root,key)?.state;
  assert.equal(state?.phase.phase,'delivered');
  assert.equal(state?.resumeCount,1);
});

test('same logical key cannot be reclaimed by switching native session ID, and wrong owner cannot append', () => {
  const root=fixture(), store=openLocalRoleSessionLedger(root);
  try {
    const claim=store.claim(row); assert.ok(claim.claimed);
    assert.deepEqual(store.claim({...row,binding:{...binding,sessionRef:'session-other'}}),{claimed:false,key});
    assert.deepEqual(store.append(key,hash('f'),safe),{accepted:false,reason:'owner'});
    assert.equal(inspectLocalRoleSessionLedger(root,key)?.state.phase.phase,'started');
  } finally { store.close(); }
});

test('crash after reservation, attach, or terminal commit is inspected, never restarted or reclaimed', async () => {
  for (const [last,phase] of [[0,'started'],[2,'resume-requested'],[3,'resumed'],[4,'delivered']] as const) {
    const root=fixture();
    const worker=startWorker(root,`
      const claim=store.claim(row);
      if (!claim.claimed) throw new Error("claim");
      for(const e of [safe,request,attach,finish].slice(0,${last})) {
        if (!store.append(claim.state.key,claim.owner,e).accepted) throw new Error("append");
      }
      process.exit(77);
    `);
    await worker.ready; worker.start();
    const result=await worker.exit;
    assert.equal(result.status,77,result.errors);
    const actual=inspectLocalRoleSessionLedger(root,key)?.state;
    assert.equal(actual?.phase.phase,phase);
    const reopened=openLocalRoleSessionLedger(root);
    try { assert.deepEqual(reopened.claim(row),{claimed:false,key}); }
    finally { reopened.close(); }
    const before=readFileSync(join(root,database));
    const checked=reviewLocalRoleSessionLedger(root,key);
    assert.equal(checked.autoRestart,false);
    assert.equal(checked.disposition,phase==='delivered'?'recorded-delivery':'manual-review');
    assert.deepEqual(readFileSync(join(root,database)),before,'manual readback did not write');
  }
});

test('exact reconciliation evidence is only reviewable; conflicts and unproved terminal attempts do not publish', () => {
  const root=fixture(), store=openLocalRoleSessionLedger(root);
  try {
    const claim=store.claim(row); assert.ok(claim.claimed);
    for(const e of [safe,request]) assert.equal(store.append(key,claim.owner,e).accepted,true);
    assert.deepEqual(reviewLocalRoleSessionLedger(root,key,attach),
      {disposition:'manual-review',phase:'resume-requested',key,autoRestart:false,evidence:'reviewable'});
    assert.deepEqual(reviewLocalRoleSessionLedger(root,key,{...attach,binding:{...binding,sessionRef:'other'}}),
      {disposition:'manual-review',phase:'resume-requested',key,autoRestart:false,evidence:'shape-conflict'});
    assert.equal(inspectLocalRoleSessionLedger(root,key)?.state.resumeCount,0);
    assert.equal(store.append(key,claim.owner,attach).accepted,true);
    for (const invalid of [{successfulExit:false}, {checkPassed:false}, {checkReceiptBlob:oid('5')}, {checkTargetOid:oid('5')}]) {
      const event={...finish,proof:{...finish.proof,...invalid}};
      assert.deepEqual(store.append(key,claim.owner,event),{accepted:false,reason:'delivery'});
    }
    assert.equal(inspectLocalRoleSessionLedger(root,key)?.state.phase.phase,'resumed');
    assert.equal(store.append(key,claim.owner,finish).accepted,true);
    const before=readFileSync(join(root,database));
    const replay=store.append(key,claim.owner,finish);
    assert.ok(replay.accepted);
    assert.equal(replay.changed,false);
    assert.equal(replay.state.resumeCount,1);
    assert.deepEqual(readFileSync(join(root,database)),before,'exact replay did not persist another transaction payload');
    assert.deepEqual(store.append(key,claim.owner,{...finish,lease:{...lease,id:'wrong-native-lease'}}),
      {accepted:false,reason:'lease'});
  } finally { store.close(); }
});

test('interrupted uncommitted SQLite mutation does not promote a requested resume to attached', async () => {
  const root=fixture();
  const writer=openLocalRoleSessionLedger(root);
  try {
    const claim=writer.claim(row); assert.ok(claim.claimed);
    for(const e of [safe,request]) assert.equal(writer.append(key,claim.owner,e).accepted,true);
  } finally { writer.close(); }
  // Fault injection uses only the database this test just created. This is not a
  // write API, not a DSH mutation, and not a claim of simulated power-loss.
  const script=`
    import { DatabaseSync } from 'node:sqlite';
    const [file,key,event] = process.argv.slice(1);
    const db = new DatabaseSync(file);
    db.exec('BEGIN IMMEDIATE');
    const old = db.prepare('SELECT events FROM c2_delivery WHERE logical_key=?').get(key);
    db.prepare('UPDATE c2_delivery SET events=? WHERE logical_key=?')
      .run(JSON.stringify([...JSON.parse(old.events),JSON.parse(event)]),key);
    process.exit(79);
  `;
  const child=spawn(process.execPath,['--disable-warning=ExperimentalWarning','--input-type=module','-e',script,
    join(root,database),key,JSON.stringify(attach)],{stdio:['ignore','ignore','pipe']});
  let stderr='';
  child.stderr.on('data',b => { stderr += b.toString(); });
  const exit=await new Promise<number|null>((resolve,reject)=>{child.on('error',reject); child.on('close',resolve);});
  assert.equal(exit,79,stderr);
  const reopened=openLocalRoleSessionLedger(root);
  try { assert.deepEqual(reopened.claim(row),{claimed:false,key}); }
  finally { reopened.close(); }
  const result=reviewLocalRoleSessionLedger(root,key);
  assert.deepEqual(result,{disposition:'manual-review',phase:'resume-requested',key,autoRestart:false,evidence:'absent'});
  assert.equal(inspectLocalRoleSessionLedger(root,key)?.state.resumeCount,0);
});
