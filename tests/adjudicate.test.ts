import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const bookkeepingOnly = process.env.PF_D2_BOOKKEEPING_ONLY === '1';
const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

function fixture(t: { after: (cleanup: () => void) => void }, includeWaiver = !bookkeepingOnly) {
  const root = mkdtempSync(join(tmpdir(), 'd2-adjudicate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo');
  mkdirSync(repo);
  const home = join(root, 'home');
  mkdirSync(home);
  const env = {
    ...process.env, HOME: home, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_AUTHOR_DATE: '2026-12-18T00:00:00Z', GIT_COMMITTER_DATE: '2026-12-18T00:00:00Z', GIT_OPTIONAL_LOCKS: '0',
  };
  const gitBytes = (...args: string[]) => execFileSync('git', args, { cwd: repo, env });
  const git = (...args: string[]) => gitBytes(...args).toString('utf8').trim();
  const save = (path: string, value: object | string) => writeFileSync(join(repo,path), typeof value === 'string' ? value : JSON.stringify(value));
  const commit = (message: string) => { git('add','--all'); git('commit','-qm',message); return git('rev-parse','HEAD'); };
  const pin = (object: string, path: string) => ({ commit: object, path,
    blob: git('rev-parse', object + ':' + path), sha256: sha(gitBytes('show', object + ':' + path)) });
  git('init','-q');
  git('config','user.name','Fixture');
  git('config','user.email','fixture@example.invalid');
  save('fictional.txt','first candidate\n');
  const candidate = commit('first candidate');
  save('fictional.txt','second candidate\n');
  const fixCommit = commit('second candidate');
  save('audit.md','# Synthetic independent review\n\nOriginal finding observations.\n');
  save('followup.json',{ id: 'FOLLOW-2' });
  if (includeWaiver) save('waiver.json',{ schema:'pf-waiver-reference.v1', taskId:'FIXTURE-D2', candidate, findingId:'F-2', issuerId:'synthetic-owner' });
  const source = commit('fixture originals');
  const nextTask = { taskId: 'FOLLOW-2', source: pin(source, 'followup.json') };
  const waiver = includeWaiver ? pin(source, 'waiver.json') : undefined;
  save('audit-index.json',{
    schema:'pf-finding-audit.v1', taskId:'FIXTURE-D2', candidate, role:'auditor', reviewerId:'synthetic-auditor',
    original:pin(source,'audit.md'), findings:[{id:'F-3',criterionId:'C2'},{id:'F-1',criterionId:'C1'},{id:'F-2',criterionId:'C1'}],
  });
  const audit = pin(commit('fixture index'),'audit-index.json');
  const ledger = join(root,'adjudications.json');
  const input = join(root,'decision.json');
  const base = { taskId:'FIXTURE-D2', candidate, findingId:'F-1', sequence:1, at:'2026-12-18T01:00:00.000Z',
    disposition:'fixed', reason:'Synthetic finding now has a later revision.', audit, fixCommit,
    actor:{ id:'synthetic-owner', role:'owner', ref:'fixture-note-only' },
  };
  const run = (action: string, args: string[]) => spawnSync(process.execPath,
    [CLI,'adjudicate',action,'--dir='+repo,'--ledger='+ledger,...args], { cwd:repo, env, encoding:'utf8' });
  const record = (data: object) => { writeFileSync(input,JSON.stringify(data)); return run('record',['--record='+input,'--json']); };
  const show = (version = candidate, human = false) => run('show',['--task=FIXTURE-D2','--candidate='+version, ...(human ? [] : ['--json'])]);
  return { repo, git, pin, save, commit, candidate, fixCommit, base, nextTask, waiver, record, show, ledger };
}

function json(result: ReturnType<ReturnType<typeof fixture>['show']>, exit: number) {
  assert.equal(result.status, exit, result.stdout + result.stderr);
  return JSON.parse(result.stdout);
}

test('D2 CLI pins fixed, accepted and deferred findings with exact coverage and history, never authorization', (t) => {
  const f = fixture(t);
  const state = f.git('status','--porcelain');
  const head = f.git('rev-parse','HEAD');
  assert.equal(json(f.show(),0).state,'unrecorded');
  assert.equal(existsSync(f.ledger), false);
  assert.equal(json(f.record(f.base),0).recordCount,1);
  const coverage = json(f.show(),0).coverage;
  assert.deepEqual(coverage,[{findingId:'F-1',recorded:true},{findingId:'F-2',recorded:false},{findingId:'F-3',recorded:false}]);
  const { fixCommit: _ignored, ...plain } = f.base;
  for (const input of [
    { ...plain, findingId:'F-2', disposition:'accepted', ...(f.waiver ? { waiver:f.waiver } : {}) },
    { ...plain, findingId:'F-3', disposition:'deferred', nextTask:f.nextTask },
    { ...plain, findingId:'F-3', sequence:2, at:'2026-12-18T01:00:01.000Z', disposition:'deferred',
      reason:'Preserve the initial decision and update the follow-up note.', nextTask:f.nextTask },
  ]) assert.equal(json(f.record(input),0).releaseAuthorization,'not-issued');
  const before = readFileSync(f.ledger);
  assert.equal(json(f.record(f.base),0).replayed,true);
  const run = f.show();
  const result = json(run,0);
  assert.equal(f.show().stdout, run.stdout, 'deterministic exact-candidate reads');
  assert.deepEqual(readFileSync(f.ledger),before,'idempotent writes and reads preserve ledger bytes');
  assert.equal(result.actorIdentity,'unverified-metadata');
  assert.equal(result.releaseAuthorization,'not-issued');
  assert.deepEqual(result.coverage,[{findingId:'F-1',recorded:true},{findingId:'F-2',recorded:true},{findingId:'F-3',recorded:true}]);
  assert.deepEqual(result.current.map((r: {disposition:string})=>r.disposition),['fixed','accepted','deferred']);
  assert.equal(result.current[0].fixCommit,f.fixCommit);
  if (f.waiver) assert.equal(result.current[1].waiver.blob, f.waiver.blob);
  else assert.equal(result.current[1].waiver, undefined);
  assert.equal(result.current[2].nextTask.source.blob,f.nextTask.source.blob);
  assert.deepEqual(result.history.map((r: {sequence:number})=>r.sequence),[1,1,1,2]);
  assert.equal(result.history[0].auditDetails.reviewerId,'synthetic-auditor');
  assert.equal(result.history[0].auditDetails.original.path,'audit.md');
  assert.equal(result.history[0].auditDetails.originalCandidateBinding,'not-verified');
  assert.equal(result.history[0].actor.id,'synthetic-owner');
  assert.match(f.show(f.candidate,true).stdout,/audit .*:audit\.md/);
  assert.equal(f.git('rev-parse','HEAD'),head);
  assert.equal(f.git('status','--porcelain'),state);
  if (process.env.PF_D2_TRACE === '1') console.log('D2 local bookkeeping result', JSON.stringify(result));
});

test('D2 CLI rejects unsupported, stale and conflicting dispositions without rewriting ledger bytes', (t) => {
  const f = fixture(t);
  const { fixCommit: _ignored, ...plain } = f.base;
  assert.equal(json(f.record(f.base),0).replayed,false);
  const baseline = readFileSync(f.ledger);
  const failures = [
    { record:{...f.base,findingId:'MISSING'}, exit:1, error:/finding absent/ },
    { record:{...plain,findingId:'F-2',disposition:'deferred'}, exit:2, error:/nextTask.*required/ },
    ...(f.waiver ? [
      { record:{...plain,findingId:'F-2',disposition:'accepted',waiver:{...f.waiver, path:'missing.json'}}, exit:1,error:/committed file\/blob/ },
      { record:{...plain,findingId:'F-2',disposition:'accepted',waiver:'not-a-source'}, exit:2,error:/waiver.*object/ },
    ] : []),
    { record:{...f.base,reason:'different content at same key'}, exit:1,error:/Conflicting decision/ },
    { record:{...f.base,sequence:3}, exit:1,error:/advance by one/ },
    { record:{...f.base,sequence:2,at:'2026-12-18T00:00:01.000Z'}, exit:1,error:/moving backward/ },
    { record:{...f.base,actor:{...f.base.actor,role:'auditor'}}, exit:2,error:/auditor opinion alone/ },
    { record:{...plain,candidate:f.fixCommit,disposition:'accepted'}, exit:1,error:/match the task, candidate/ },
  ];
  for (const item of failures) {
    const rejected = json(f.record(item.record),item.exit);
    assert.match(rejected.error.message,item.error);
    assert.deepEqual(readFileSync(f.ledger),baseline);
  }
  const latest = json(f.show(f.fixCommit),0);
  assert.equal(latest.releaseAuthorization,'not-issued');
  assert.equal(latest.state,'unrecorded');
  assert.deepEqual(latest.history,[]);
  assert.deepEqual(readFileSync(f.ledger),baseline);
});

test('D2 CLI binds the pinned Markdown declaration to the selected candidate before bookkeeping', (t) => {
  const f = fixture(t, false);
  const { fixCommit: candidate, ...previous } = f.base;
  const index = (report: string) => {
    f.save('new-review.md', report);
    const source = f.commit('exact fictional review');
    f.save('new-index.json', {
      schema: 'pf-finding-audit.v1', taskId: previous.taskId, candidate, role: 'auditor',
      reviewerId: 'synthetic-auditor', original: f.pin(source, 'new-review.md'),
      findings: ['F-1', 'F-2', 'F-3', 'F-4', 'F-5'].map((id) => ({ id, criterionId: 'C1' })),
    });
    return f.pin(f.commit('exact fictional index'), 'new-index.json');
  };
  const report = (declaration: string) => '---\n' + declaration + '\n---\n# Independent fictional review\n';
  const accepted = { ...previous, candidate, disposition: 'accepted' };
  const old = { ...accepted, audit: index(report('verified_against: ' + f.candidate)) };
  const pristine = f.record(old);
  assert.equal(pristine.status, 1, pristine.stdout + pristine.stderr);
  assert.match(JSON.parse(pristine.stdout).error.message, /original.*candidate/i);
  assert.equal(existsSync(f.ledger), false);
  const current = { ...accepted, audit: index(report('verified_against: "' + candidate + '" # exact candidate')) };
  const stored = json(f.record(current), 0);
  assert.equal(stored.releaseAuthorization, 'not-issued');
  assert.equal(stored.actorIdentity, 'unverified-metadata');
  assert.equal(stored.auditDetails.originalCandidateBinding, 'verified');
  assert.equal(json(f.record(current), 0).replayed, true);
  const before = readFileSync(f.ledger);
  for (const decl of [
    'verified_against: ' + f.candidate,
    'verified_against: ' + f.candidate + '\nverified_against: ' + candidate,
  ]) {
    assert.equal(f.record({ ...old, audit: index(report(decl + '\ntitle: another report')) }).status, 1);
    assert.deepEqual(readFileSync(f.ledger), before);
  }
  for (const [i, declaration] of [
    'title: absent',
    'verified_against: ' + candidate + '\nverified_against: ' + candidate,
    'verified_against: ' + candidate.slice(0, 12),
    'verified_against:',
  ].entries()) {
    const unknown = json(f.record({
      ...accepted, findingId: 'F-' + (i + 2), audit: index(report(declaration)),
    }), 0);
    assert.equal(unknown.releaseAuthorization, 'not-issued');
    assert.equal(unknown.auditDetails.originalCandidateBinding, 'not-verified');
  }
  const selected = json(f.show(candidate), 0);
  assert.equal(selected.releaseAuthorization, 'not-issued');
  assert.deepEqual(selected.history.map((row: { auditDetails: { originalCandidateBinding: string } }) =>
    row.auditDetails.originalCandidateBinding), ['verified', 'not-verified', 'not-verified', 'not-verified', 'not-verified']);
});

// Fixture-only metadata. These local records cannot issue or verify authorization.
function alignedOriginalCase(t: Parameters<typeof fixture>[0], declaration: (a: string, b: string) => string) {
  const f=fixture(t,false);
  const {fixCommit:candidate,...context}=f.base;
  const text='\uFEFF\r\n---\r\n'+declaration(f.candidate,candidate)+'\r\n---\r\n# Fictional observation\r\n';
  f.save('aligned-review.md',text);
  const source=f.commit('metadata-only review');
  f.save('aligned-index.json',{
    schema:'pf-finding-audit.v1',taskId:context.taskId,candidate,role:'auditor',reviewerId:'fixture-reviewer',
    original:f.pin(source,'aligned-review.md'),findings:[{id:'F-1',criterionId:'C1'}],
  });
  const audit=f.pin(f.commit('local bookkeeping metadata only'),'aligned-index.json');
  const head=f.git('rev-parse','HEAD');
  const status=f.git('status','--porcelain');
  return { f, record:()=>f.record({...context,candidate,audit,disposition:'accepted'}), head, status };
}

test('D2 margin: aligned flat matching original is verified, without authorizing anything',(t)=>{
  const x=alignedOriginalCase(t,(_old,candidate)=>'  title: fictional\r\n# note\r\n  verified_against: "'+candidate+'" # original');
  const value=json(x.record(),0);
  assert.equal(value.auditDetails.originalCandidateBinding,'verified');
  assert.equal(value.releaseAuthorization,'not-issued');
  assert.equal(value.actorIdentity,'unverified-metadata');
  assert.equal(x.f.git('rev-parse','HEAD'),x.head);
  assert.equal(x.f.git('status','--porcelain'),x.status);
});

test('D2 margin: aligned flat old candidate refuses append even with a current index',(t)=>{
  const x=alignedOriginalCase(t,(old)=>'  title: fictional\r\n  verified_against: '+old);
  assert.match(json(x.record(),1).error.message,/original.*candidate/i);
  assert.equal(existsSync(x.f.ledger),false);
  assert.equal(x.f.git('rev-parse','HEAD'),x.head);
  assert.equal(x.f.git('status','--porcelain'),x.status);
});

test('D2 margin: nested, multiline, duplicate and short controls stay unverified',(t)=>{
  for(const decl of [
    (old:string)=>'  audit:\r\n    verified_against: '+old+'\r\n  title: fictional',
    (old:string)=>'  note: |\r\n    verified_against: '+old+'\r\n  title: fictional',
    (_old:string,candidate:string)=>'  title: fictional\r\n  verified_against: '+candidate+'\r\n  verified_against: '+candidate,
    (_old:string,candidate:string)=>'  title: fictional\r\n  verified_against: '+candidate.slice(0,12),
  ]){
   const x=alignedOriginalCase(t,decl);
   const value=json(x.record(),0);
   assert.equal(value.auditDetails.originalCandidateBinding,'not-verified');
   assert.equal(value.releaseAuthorization,'not-issued');
   assert.equal(value.actorIdentity,'unverified-metadata');
  }
});
