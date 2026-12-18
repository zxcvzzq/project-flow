import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainRouteHealth } from '../src/core/model-routing.ts';
import type { RouteHealthInput, RouteHealthObservation } from '../src/core/model-routing.ts';

const asOf='2026-12-18T03:00:00.000Z';
const at='2026-12-18T02:59:00.000Z';
const ref=(id:string)=>({sourceRef:'fixture:'+id,observedAt:at});
const candidate=(alias:string,score:number,relativeWeight:number)=>({alias,score,relativeWeight,probability:0.2,contributions:[]});
const input=(overrides:Partial<RouteHealthInput>={}):RouteHealthInput=>({
  asOf, approvedAliases:['a','b','same-shell'], ownerSeat:'b',
  frozenExplain:{...ref('explain'),value:{policyVersion:'fixture/v1',order:['a','same-shell','outsider','b'],
    candidates:[candidate('a',8,8),candidate('same-shell',5,4),candidate('b',0,1),candidate('outsider',99,99)]}},
  observations:[
    {alias:'a',kind:'backend',...ref('a'),value:'backend-one'},
    {alias:'same-shell',kind:'backend',...ref('same'),value:'backend-one'},
    {alias:'b',kind:'backend',...ref('b'),value:'backend-two'},
    {alias:'a',kind:'balance',...ref('quota-a'),value:{remaining:0,resetAt:null}},
    {alias:'b',kind:'scorecard',...ref('scorecard-b'),value:'scorecard-frozen-item'},
    {alias:'outsider',kind:'failure',...ref('outside-no-scope'),value:'authorization'},
  ],
  ...overrides,
});

test('E2 deterministic passive ordering: explicit owner seat, preserved frozen weight, sourced balance, decision permission none',()=>{
 const frozen=input();
 const before=JSON.stringify(frozen);const a=explainRouteHealth(frozen); const b=explainRouteHealth(frozen);
 assert.deepEqual(a,b);assert.equal(JSON.stringify(frozen),before);
 assert.equal(a.state,'ADVISORY');
 assert.equal(a.authorization,'NONE');
 assert.deepEqual(a.suggestedOrder,['b','a','same-shell']);
 assert.equal(a.recommendation,'b');
 const seat=a.candidates.find(x=>x.alias==='a')!;
 assert.deepEqual(seat.balance,{remaining:0,resetAt:null,...ref('quota-a')});
 assert.equal(seat.frozenRouting?.relativeWeight,8);
 assert.ok(seat.rankingReasons.includes('frozen-explain-order'));
 assert.ok(a.candidates.find(x=>x.alias==='b')?.rankingReasons.includes('owner-preference'));
 assert.deepEqual(a.candidates.find(x=>x.alias==='b')?.scorecards,[{...ref('scorecard-b'),evidenceRef:'scorecard-frozen-item'}]);
 assert.equal(a.distinctKnownBackends,2);
 assert.deepEqual(a.backendGroups,[{backend:'backend-one',aliases:['a','same-shell']},{backend:'backend-two',aliases:['b']}]);
 assert.equal(a.candidates.some(x=>x.alias==='outsider'),false);
});

test('E2 no inferred allowance or reset: missing, invalid, future, and conflicting readings stay unknown',()=>{
 const observations:RouteHealthObservation[]=[
  {alias:'a',kind:'balance',...ref('x'),value:{remaining:22,resetAt:null}},
  {alias:'a',kind:'balance',...ref('y'),value:{remaining:23,resetAt:null}},
  {alias:'b',kind:'balance',...ref('bad'),value:{remaining:-1,resetAt:null}},
  {alias:'b',kind:'balance',...ref('future'),observedAt:'2026-12-18T03:01:00Z',value:{remaining:3,resetAt:null}},
 ];
 const out=explainRouteHealth(input({observations}));
 assert.deepEqual(out,explainRouteHealth(input({observations:[...observations].reverse()})));
 for(const seat of out.candidates) assert.deepEqual(seat.balance, seat.alias==='b'
   ? {remaining:null,resetAt:null,...ref('bad')} : {remaining:null,resetAt:null,sourceRef:null,observedAt:null});
 assert.equal(out.distinctKnownBackends,0);
 assert.deepEqual(out.unknownBackendAliases,['a','b','same-shell']);
});

test('E2 zero allowance may affect suggestions only under explicit health preference and never outranks the owner seat',()=>{
 const passive=explainRouteHealth(input({ownerSeat:null,allowQuotaDeprioritization:false}));
 assert.deepEqual(passive.suggestedOrder,['a','same-shell','b']);
 const advisory=explainRouteHealth(input({ownerSeat:null,allowQuotaDeprioritization:true}));
 assert.deepEqual(advisory.suggestedOrder,['same-shell','b','a']);
 const owner=explainRouteHealth(input({ownerSeat:'a',allowQuotaDeprioritization:true}));
 assert.deepEqual(owner.suggestedOrder,['a','same-shell','b']);
});

test('E2 auth/security/authorization/policy reports block recommendation; timeout and quota remain distinct passive facts',()=>{
 for(const value of ['auth','authentication','authorization','security','policy'] as const){
  const out=explainRouteHealth(input({observations:[{alias:'a',...ref('stop'),kind:'failure',value}]}));
  assert.equal(out.state,'BLOCKED');assert.equal(out.authorization,'NONE');assert.equal(out.recommendation,null);
  assert.deepEqual(out.suggestedOrder,[]);
  assert.equal(out.hardStops[0]?.outcome,value==='auth'?'authentication':value);
 }
 const out=explainRouteHealth(input({observations:[
  {alias:'a',kind:'failure',value:'timeout',...ref('timeout')},
  {alias:'b',kind:'failure',value:'quota',...ref('quota')},
 ]}));
 assert.equal(out.state,'ADVISORY');
 assert.deepEqual(out.candidates.slice(0,2).map(x=>x.failure?.outcome),['timeout','quota']);
});

test('E2 bad time and unapproved owner choice stop without widening approved seats; unsupported failure is explicit unknown',()=>{
 for(const options of [{asOf:'not-a-clock'},{ownerSeat:'outsider'}]){
  const out=explainRouteHealth(input(options));
  assert.equal(out.state,'BLOCKED');assert.deepEqual(out.suggestedOrder,[]);
  assert.equal(out.candidates.some(x=>x.alias==='outsider'),false);
 }
 const out=explainRouteHealth(input({observations:[{alias:'a',kind:'failure',value:'unknown',...ref('unknown')}]}));
 assert.equal(out.candidates[0]?.failure?.outcome,'unknown');
});
