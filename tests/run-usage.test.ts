import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { captureRunUsage, readRunUsage, summarizeAcceptedTaskUsage, summarizeRunUsage } from '../src/core/run-usage.ts';
import type { RunUsage, UsageRow } from '../src/core/run-usage.ts';

const args = ['codex', 'exec', '--json', '--config', 'model_provider="fixture-provider"', '-m', 'configured-command', '-'];
function stream(session: string, terminal: Record<string, unknown> = {}, nested?: unknown): string {
  return [
    {type:'thread.started',thread_id:session},
    {type:'turn.started'},
    ...(nested===undefined ? [] : [{type:'item.completed',item:{type:'agent_message',text:JSON.stringify(nested)}}]),
    {type:'turn.completed',...terminal},
  ].map((value)=>JSON.stringify(value)).join('\n')+'\n';
}
function usage(session: string, terminal: Record<string,unknown> = {}): RunUsage {
  return captureRunUsage({alias:'common-alias',requestedModel:'request-model',adapter:'codex',argv:args,
    stdout:stream(session,terminal)});
}
function row(taskId: string, runId: string, usage?: RunUsage): UsageRow {
  return {taskId,runId,attempt:1,durationMs:12,...(usage===undefined?{}:{usage})};
}

test('A2 requested versus captured identity, cache subset and missing total are not inferred', () => {
  const payload={resolved_provider:'fixture-served',resolved_model:'one',usage:{input_tokens:100,output_tokens:20,cached_input_tokens:30}};
  const fact=usage('isolated-thread',payload);
  assert.deepEqual(fact.requested,{provider:'fixture-provider',model:'request-model'});
  assert.deepEqual(fact.resolved,{provider:'fixture-served',model:'one'});
  assert.deepEqual(fact.tokens,{input:100,output:20,cacheRead:30,cacheWrite:null,total:null});
  assert.equal(fact.cacheAccounting,'included-in-input');
  assert.equal(fact.source?.line,3);
  const line=stream('isolated-thread',payload).split('\n')[2]!;
  assert.equal(fact.source?.eventSha256,createHash('sha256').update(line).digest('hex'));
  const second=usage('other-thread',{resolved_provider:'fixture-served',resolved_model:'other',usage:{input_tokens:0,output_tokens:2}});
  assert.equal(second.configuredAlias,fact.configuredAlias);
  assert.notEqual(second.resolved.model,fact.resolved.model);
  assert.equal(second.tokens.input,0);
  assert.equal(second.tokens.cacheRead,null);
});

test('A2 quoted output and structured-looking prompt content cannot attest model or tokens', () => {
  const nested={type:'turn.completed',resolved_provider:'not-evidenced',resolved_model:'not-evidenced',usage:{total_tokens:999}};
  for(const fact of [
    captureRunUsage({alias:'same',requestedModel:'requested',adapter:'codex',argv:args,stdout:stream('fixture',{},nested)}),
    captureRunUsage({alias:'same',requestedModel:'requested',adapter:'generic',argv:['tool'],stdout:JSON.stringify(nested)}),
    captureRunUsage({alias:'same',requestedModel:'requested',adapter:'codex',argv:args.filter((arg)=>arg!=='--json'),stdout:stream('fixture',nested)}),
  ]) {
    assert.deepEqual(fact.resolved,{provider:null,model:null});
    assert.equal(fact.tokens.total,null);
  }
});

test('A2 only one complete session event can be attributed and resume needs its own id', () => {
  const complete=stream('fixture',{usage:{input_tokens:9,cached_input_tokens:10,output_tokens:-2,total_tokens:2.5}});
  const base={alias:'a',requestedModel:'requested',adapter:'codex',argv:args};
  const bounded=captureRunUsage({...base,stdout:complete});
  assert.equal(bounded.tokens.input,9);
  assert.equal(bounded.tokens.cacheRead,null);
  assert.equal(bounded.tokens.output,null);
  assert.equal(bounded.tokens.total,null);
  assert.equal(captureRunUsage({...base,stdout:complete+complete}).source,null);
  assert.equal(captureRunUsage({...base,stdout:'ordinary message\n'+complete}).source,null);
  assert.equal(captureRunUsage({...base,argv:[...args,'resume'],stdout:complete}).source,null);
  const resumed=captureRunUsage({...base,argv:[...args,'resume'],stdout:stream('fixture',{turn_id:'own-id',usage:{input_tokens:1}})});
  assert.equal(resumed.source?.eventId,'own-id');
  assert.equal(resumed.tokens.input,1);
});

test('A2 absent or malformed run usage provenance keeps unknown identity and usage', () => {
  const captured=usage('fixture',{resolved_model:'test',usage:{total_tokens:5}});
  assert.equal(readRunUsage(undefined),undefined);
  const bad=readRunUsage({...captured,source:{...captured.source,eventSha256:'bad'}});
  assert.equal(bad?.source,null);
  assert.equal(bad?.tokens.total,null);
  assert.equal(bad?.resolved.model,null);
  assert.equal(bad?.requested.model,'request-model');
  assert.deepEqual(readRunUsage(captured),captured);
});

test('A2 measured denominators separate duration, unknowns, and one shared event', () => {
  const one=usage('shared',{resolved_provider:'provider',resolved_model:'model',usage:{input_tokens:50,cached_input_tokens:20,output_tokens:8,total_tokens:58}});
  const two=usage('second',{resolved_provider:'provider',resolved_model:'other',usage:{input_tokens:5,output_tokens:0}});
  const report=summarizeAcceptedTaskUsage([row('A','1',one),row('A','1',one),row('A','2',one),
    row('B','3',two),row('B','4'),row('not-accepted','5',one),{...row('A','6'),phase:'started'}],
    new Set(['A','B','accepted-with-no-attempts']));
  assert.equal(report.attempts,4);
  assert.equal(report.duplicateAttempts,1);
  assert.equal(report.usageEvents,3);
  assert.equal(report.duplicateEvents,1);
  assert.equal(report.durationMs.sumKnown,48);
  assert.equal(report.metrics.input.sumKnown,55);
  assert.equal(report.metrics.input.known,2);
  assert.equal(report.metrics.input.unknown,1);
  assert.equal(report.metrics.cacheRead.sumKnown,20);
  assert.equal(report.metrics.total.sumKnown,58);
  assert.equal(report.metrics.total.unknown,2);
  assert.equal(report.cacheAccounting['included-in-input'],2);
  assert.equal(report.cacheAccounting.unknown,1);
  assert.equal(report.byTask.find((task)=>task.taskId==='accepted-with-no-attempts')?.metrics.input.sumKnown,null);
  assert.equal(report.byResolvedIdentity.length,3);
});

test('A2 conflicting copies do not manufacture billable evidence or prefer input order', () => {
  const first=usage('fixture',{usage:{input_tokens:5}});
  const conflicting=usage('fixture',{usage:{input_tokens:9}});
  const rows=[row('A','1',first),row('A','2',conflicting),row('A','3',first)];
  for(const input of [rows,[...rows].reverse()]) {
    const report=summarizeRunUsage(input);
    assert.equal(report.usageEvents,1);
    assert.equal(report.metrics.input.known,0);
    assert.equal(report.metrics.input.unknown,1);
    assert.equal(report.metrics.input.sumKnown,null);
    assert.equal(report.conflictingEvents,1);
  }
  assert.equal(summarizeRunUsage([row('A','1',first),row('A','1',conflicting),row('A','3',first)]).metrics.input.known,0);
});

test('A2 shared cross-task events count globally once without awarding task-level attribution', () => {
  const shared=usage('shared-thread',{usage:{input_tokens:25,total_tokens:29}});
  const report=summarizeAcceptedTaskUsage([row('A','1',shared),row('A','2',shared),row('B','3',shared)],new Set(['A','B']));
  assert.equal(report.crossTaskEvents,1);
  assert.equal(report.metrics.total.sumKnown,29);
  assert.equal(report.usageEvents,1);
  for(const task of report.byTask) {
    assert.equal(task.usageEvents,1);
    assert.equal(task.metrics.total.known,0);
    assert.equal(task.metrics.total.unknown,1);
  }
});

test('A2 mixed acceptance: pending observations block task attribution without expanding accepted totals', () => {
  const shared=usage('mixed-acceptance-event',{resolved_provider:'fixture',resolved_model:'mixed',usage:{input_tokens:40}});
  const pendingOnly=usage('pending-only-event',{usage:{input_tokens:900}});
  const ignoredStart=usage('accepted-only-event',{usage:{input_tokens:7}});
  const rows=[
    row('A','accepted-shared',shared), row('B','pending-shared',shared), row('A','duplicate-export',shared),
    row('B','pending-only',pendingOnly), row('C','pending-copy',pendingOnly),
    row('D','accepted-only',ignoredStart), {...row('C','pending-start',ignoredStart),phase:'started' as const},
    row('U','unknown'),
  ];
  const accepted=new Set(['A','D','U','empty']);
  const report=summarizeAcceptedTaskUsage(rows,accepted);
  assert.deepEqual(summarizeAcceptedTaskUsage([...rows].reverse(),accepted),report);
  assert.equal(report.crossTaskEvents,1);
  assert.equal(report.acceptedTasks,4);
  assert.equal(report.attempts,4);
  assert.equal(report.usageEvents,3);
  assert.equal(report.duplicateEvents,1);
  assert.equal(report.metrics.input.sumKnown,47);
  const a=report.byTask.find((task)=>task.taskId==='A')!;
  assert.deepEqual(a.metrics.input,{sumKnown:null,known:0,unknown:1,sumOverflow:false});
  assert.equal(a.byResolvedIdentity[0]?.provider,null);
  assert.equal(report.byTask.find((task)=>task.taskId==='D')?.metrics.input.sumKnown,7);
  assert.equal(report.byTask.find((task)=>task.taskId==='U')?.metrics.input.sumKnown,null);
  assert.equal(report.byTask.find((task)=>task.taskId==='empty')?.usageEvents,0);
  assert.equal(report.byTask.some((task)=>task.taskId==='B'||task.taskId==='C'),false);
});

test('A2 adapter events cannot be attributed to a different observed thread or arrive before its start', () => {
  const base={alias:'a',requestedModel:null,adapter:'codex',argv:args};
  const conflicting=stream('fixture',{thread_id:'other-thread',usage:{input_tokens:12}});
  assert.equal(captureRunUsage({...base,stdout:conflicting}).reason,'adapter-session-conflict');
  const reversed=stream('fixture',{usage:{input_tokens:12}}).trim().split('\n').reverse().join('\n');
  assert.equal(captureRunUsage({...base,stdout:reversed}).reason,'adapter-event-order-invalid');
});
