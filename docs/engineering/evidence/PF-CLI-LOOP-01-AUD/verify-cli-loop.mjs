import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, chmodSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CLI = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-loop-01/src/cli.ts';
const ROOT = process.argv[2];
if (!ROOT) throw new Error('usage: node verify-cli-loop.mjs <external-root>');
mkdirSync(ROOT, { recursive: true });
const KINDS = ['process_exit','delivery_received','mechanical_check','review_opinion','requester_receipt'];
let failures = 0, checks = 0, scenarioCount = 0;
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const quote = (s) => /^[A-Za-z0-9_./:=+@,-]+$/.test(s) ? s : JSON.stringify(s);
function out(s) { process.stdout.write(s + '\n'); }
function cleanSnap() { return { scenario: null, dir: null }; }
const ctx = cleanSnap();
function check(cond, message) { checks++; if (!cond) throw new Error('CHECK FAILED: ' + message); }
function eq(actual, expected, message) { checks++; try { assert.deepEqual(actual, expected); } catch (e) { throw new Error('CHECK FAILED: ' + message + '\nactual=' + JSON.stringify(actual) + '\nexpected=' + JSON.stringify(expected)); } }
function event(name, obj) { writeFileSync(join(ctx.dir, name + '.json'), JSON.stringify(obj)); return name + '.json'; }
function bytes(name = 'loop.jsonl') { return readFileSync(join(ctx.dir, name)); }
function list() { return readdirSync(ctx.dir).sort(); }
function hasStack(s) { return /\n\s+at\s/.test(s) || /^Error:/.test(s); }
function logRun(r, extra = '') {
  out('  cwd=' + ctx.dir);
  out('  exit=' + r.status + ' signal=' + r.signal + (extra ? ' ' + extra : ''));
  out('  stdout=' + JSON.stringify(r.stdout));
  out('  stderr=' + JSON.stringify(r.stderr));
  out('  stack=' + hasStack(String(r.stdout) + String(r.stderr)));
}
function cli(args) {
  const cmd = 'node ' + CLI + ' ' + args.map(quote).join(' ');
  out('$ ' + cmd);
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: ctx.dir, encoding: 'utf8' });
  logRun(r);
  return r;
}
function okJson(args, expectedStatus = 0) {
  const r = cli(args);
  eq(r.status, expectedStatus, 'exit code for ' + args.join(' '));
  eq(r.signal, null, 'no signal');
  eq(r.stderr, '', 'stderr empty in json mode');
  const lines = String(r.stdout).trimEnd().split('\n');
  eq(lines.length, 1, 'one JSON line');
  const parsed = JSON.parse(String(r.stdout));
  eq(parsed.schemaVersion, 1, 'snapshot schemaVersion=1');
  return parsed;
}
function failJson(args, code, beforeGuard) {
  const before = beforeGuard?.();
  const r = cli(args);
  eq(r.status, 2, 'error exit 2');
  eq(r.signal, null, 'no signal');
  eq(r.stderr, '', 'json error stderr empty');
  const raw = String(r.stdout);
  eq(raw.trimEnd().split('\n').length, 1, 'json error single line');
  check(!/\n\s+at\s/.test(raw), 'no stack trace');
  const p = JSON.parse(raw);
  eq(p.schemaVersion, 1, 'error schemaVersion=1');
  eq(p.ok, false, 'error ok=false');
  eq(p.error?.code, code, 'stable error code');
  check(typeof p.error?.message === 'string' && p.error.message.length > 0, 'nonempty error message');
  if (beforeGuard) {
    const after = beforeGuard();
    eq(after, before, 'state unchanged after rejected command (' + code + ')');
  }
  return p;
}
function journalGuard(name = 'loop.jsonl') {
  const beforeBytes = existsSync(join(ctx.dir, name)) ? readFileSync(join(ctx.dir, name)) : null;
  const beforeList = list();
  return () => {
    const afterBytes = existsSync(join(ctx.dir, name)) ? readFileSync(join(ctx.dir, name)) : null;
    eq(afterList, list(), 'directory listing unchanged');
    if (beforeBytes === null) eq(afterBytes, null, 'file remains absent');
    else check(afterBytes !== null && beforeBytes.equals(afterBytes), 'journal bytes unchanged');
    return beforeBytes === null ? null : { sha256: sha(beforeBytes), len: beforeBytes.length };
  };
}
function snapshotForGuard() { return journalGuard()(); }
function record(name, obj) {
  event(name, obj);
  return okJson(['loop','record','--journal=loop.jsonl','--event=' + name + '.json','--json']);
}
function recordErr(name, obj, code) {
  event(name, obj);
  const guard = journalGuard();
  const g = () => snapshotForGuard();
  // compare inside failJson callback using a closure over the original buffer
  const beforeBytes = bytes();
  const beforeList = list();
  failJson(['loop','record','--journal=loop.jsonl','--event=' + name + '.json','--json'], code, undefined);
  check(beforeBytes.equals(bytes()), 'journal bytes unchanged after ' + name);
  eq(beforeList, list(), 'listing unchanged after ' + name);
  void guard; void g;
}
function assertAbsent(snap, presentKinds, label) {
  for (const kind of KINDS) {
    const e = snap.evidence[kind];
    if (presentKinds.includes(kind)) {
      eq(e.present, true, label + ' ' + kind + ' present');
      eq(e.missingReason, null, label + ' ' + kind + ' no missingReason');
    } else {
      eq(e.present, false, label + ' ' + kind + ' absent');
      eq(e.eventId, null, label + ' ' + kind + ' eventId null');
      eq(e.sourceRef, null, label + ' ' + kind + ' sourceRef null');
      eq(e.observedAt, null, label + ' ' + kind + ' observedAt null');
      eq(e.value, null, label + ' ' + kind + ' value null');
      eq(e.missingReason, 'not_recorded', label + ' ' + kind + ' reason');
    }
  }
}
const H = {schemaVersion:1, record:'init', loopId:'aud-loop', taskId:'aud-task', builder:'builder-label', reviewer:'reviewer-label'};
const D = (id, over = {}) => ({schemaVersion:1,eventId:id,kind:'delivery_received',sourceRef:'inbox:audit',receiptRef:'receipt:'+id,...over});
const P = (id, exitCode = 0, over = {}) => ({schemaVersion:1,eventId:id,kind:'process_exit',sourceRef:'process:audit',exitCode,...over});
const M = (id, outcome = 'pass', over = {}) => ({schemaVersion:1,eventId:id,kind:'mechanical_check',sourceRef:'ci:audit',outcome,reason:'audit fixture',...over});
const R = (id, opinion = 'accepted', reviewer = 'reviewer-label', over = {}) => ({schemaVersion:1,eventId:id,kind:'review_opinion',sourceRef:'review:audit',reviewer,opinion,...over});
const Q = (id, over = {}) => ({schemaVersion:1,eventId:id,kind:'requester_receipt',sourceRef:'requester:audit',confirmationRef:'ack:'+id,...over});
function init(loopId='aud-loop') { return okJson(['loop','init','--journal=loop.jsonl','--loop-id='+loopId,'--task-id=aud-task','--builder=builder-label','--reviewer=reviewer-label','--json']); }
function scenario(name, fn) {
  scenarioCount++; ctx.scenario = name; ctx.dir = mkdtempSync(join(ROOT, 's-'));
  out(''); out('=== ' + name + ' ==='); out('scenario_dir=' + ctx.dir);
  try { fn(); out('RESULT: PASS'); } catch (e) { failures++; out('RESULT: FAIL'); out(String(e.stack || e)); }
}

scenario('S1 help usage and registration', () => {
  const top = cli(['help']); eq(top.status, 0, 'help exit0'); eq(top.stderr, '', 'help stderr empty');
  for (const s of ['loop       Explicit offline event journal','flow loop init --journal=<file>','flow loop record --journal=<file>','flow loop status --journal=<file>','process_exit','delivery_received','mechanical_check','review_opinion','requester_receipt','<loopId>:review:1','<loopId>:rework:1']) check(top.stdout.includes(s), 'help contains '+s);
  const usage = cli(['loop','--help']); eq(usage.status, 0, 'loop --help exit0');
  for (const s of ['Usage: flow loop init --journal=<file>','Usage: flow loop record --journal=<file>','Usage: flow loop status --journal=<file>','caller-supplied labels; they are not authenticated','observedAt (ISO-8601 or null)','review dispatch id: <loopId>:review:1','rework dispatch id: <loopId>:rework:1','idempotent','status is read-only']) check(usage.stdout.includes(s), 'usage contains '+s);
  const helph = cli(['loop','help']); eq(helph.status, 0, 'loop help exit0'); check(helph.stdout === usage.stdout, 'loop help identical usage');
  const before = list(); const bare = cli(['loop']); eq(bare.status, 2, 'bare loop exit2'); eq(bare.stdout, '', 'bare loop stdout empty'); check(bare.stderr.startsWith('Usage: flow loop init'), 'bare loop prints usage'); eq(list(), before, 'help/bare created no files'); eq(list(), [], 'help dir stayed empty');
  const unknown = cli(['loop','nope','--json']); eq(unknown.status, 2, 'unknown subcommand exit2'); const p = JSON.parse(unknown.stdout); eq(p.error.code, 'invalid_arguments', 'unknown subcommand code');
});

scenario('S2 init status real CLI and readonly snapshot', () => {
  const beforeList = list(); eq(beforeList, [], 'clean temp dir');
  const snap = init('aud-loop');
  eq(snap.ok, true, 'init ok'); eq(snap.state, 'awaiting_delivery', 'initial state'); eq(snap.reason.code, 'awaiting_delivery', 'initial reason'); eq(snap.reason.missingFields, KINDS, 'initial missingFields');
  eq(snap.loop, {loopId:'aud-loop',taskId:'aud-task',builder:'builder-label',reviewer:'reviewer-label',identity:'caller-supplied-labels-not-authenticated'}, 'labels plus unauthenticated identity');
  assertAbsent(snap, [], 'initial'); eq(snap.dispatches, [], 'no initial dispatch'); eq(snap.eventCount, 0, 'eventCount 0');
  const afterList = list(); eq(afterList, ['loop.jsonl'], 'only explicit journal created');
  const buf = bytes(); const lines = buf.toString('utf8').split('\n'); eq(lines.length, 2, 'one header line plus final newline'); eq(lines[1], '', 'trailing newline'); eq(JSON.parse(lines[0]), H, 'header exact');
  const h0 = sha(buf); out('  SHA256 after init=' + h0 + ' bytes=' + buf.length);
  for (let i=0;i<2;i++) { const st = okJson(['loop','status','--journal=loop.jsonl','--json']); eq(st, snap, 'status equals init snapshot'); check(bytes().equals(buf), 'status leaves bytes'); eq(list(), afterList, 'status leaves listing'); out('  after status #'+(i+1)+' sha256='+sha(bytes())+' unchanged=true'); }
  const txt = cli(['loop','status','--journal=loop.jsonl']); eq(txt.status, 0, 'text status exit0'); check(txt.stdout.includes('state=awaiting_delivery'), 'text status state');
});

scenario('S3 accepted path evidence independence and requester guard', () => {
  let s = init('loop-accepted'); eq(s.state, 'awaiting_delivery', 'init state');
  const e1 = D('e-delivery', {observedAt:'2026-12-23T10:00:00+08:00',note:'caller asserted'});
  s = record('e-delivery', e1); eq(s.action, 'recorded', 'delivery recorded'); eq(s.state, 'awaiting_mechanical', 'delivery state'); eq(s.reason.code, 'awaiting_mechanical', 'delivery reason'); eq(s.reason.missingFields, ['process_exit','mechanical_check','review_opinion','requester_receipt'], 'delivery missing');
  assertAbsent(s, ['delivery_received'], 'after delivery'); eq(s.evidence.delivery_received.eventId, 'e-delivery', 'delivery eventId'); eq(s.evidence.delivery_received.sourceRef, 'inbox:audit', 'delivery sourceRef'); eq(s.evidence.delivery_received.receiptRef, 'receipt:e-delivery', 'delivery receiptRef'); eq(s.evidence.delivery_received.observedAt, '2026-12-23T10:00:00+08:00', 'delivery observedAt preserved'); eq(s.evidence.delivery_received.note, 'caller asserted', 'note preserved'); eq(s.dispatches, [], 'delivery no dispatch');
  const e2 = M('e-mech-pass'); s = record('e-mech-pass', e2); eq(s.state, 'awaiting_review', 'pass state'); eq(s.reason.code, 'awaiting_review', 'pass reason'); eq(s.reason.missingFields, ['process_exit','review_opinion','requester_receipt'], 'pass missing'); eq(s.dispatches, [{dispatchId:'loop-accepted:review:1',kind:'review',triggerEventId:'e-mech-pass'}], 'one review dispatch'); assertAbsent(s, ['delivery_received','mechanical_check'], 'after pass'); eq(s.evidence.mechanical_check.outcome, 'pass', 'outcome pass'); eq(s.evidence.mechanical_check.reason, 'audit fixture', 'reason retained');
  const bufAfterDispatch = bytes(); const dispHash = sha(bufAfterDispatch);
  const e3 = R('e-review-accepted'); s = record('e-review-accepted', e3); eq(s.state, 'awaiting_requester_receipt', 'accepted state'); eq(s.reason.code, 'missing_process_exit', 'accepted reason missing exit'); eq(s.reason.missingFields, ['process_exit','requester_receipt'], 'accepted missing fields'); assertAbsent(s, ['delivery_received','mechanical_check','review_opinion'], 'after accepted'); eq(s.evidence.review_opinion.reviewer, 'reviewer-label', 'reviewer saved'); eq(s.evidence.review_opinion.opinion, 'accepted', 'opinion saved'); eq(s.evidence.review_opinion.value, 'accepted', 'value opinion'); eq(s.evidence.requester_receipt.present, false, 'accepted does not invent requester'); eq(s.evidence.process_exit.present, false, 'accepted does not invent process exit'); eq(s.dispatches.length, 1, 'accepted adds no dispatch');
  event('e-requester-too-early', Q('e-requester-too-early'));
  const beforeGuard = bytes(); const beforeList = list();
  failJson(['loop','record','--journal=loop.jsonl','--event=e-requester-too-early.json','--json'], 'missing_process_exit');
  check(beforeGuard.equals(bytes()), 'missing_process_exit leaves bytes'); eq(list(), beforeList, 'missing_process_exit leaves listing');
  const gst = okJson(['loop','status','--journal=loop.jsonl','--json']); eq(gst.state, 'awaiting_requester_receipt', 'still awaiting requester'); eq(gst.reason.code, 'missing_process_exit', 'still missing exit reason'); eq(gst.reason.missingFields, ['process_exit','requester_receipt'], 'still lists both missing'); eq(gst.evidence.requester_receipt.present, false, 'still requester absent');
  out('  SHA256 after accepted=' + sha(bytes()) + ' review_dispatch_sha_before_review=' + dispHash + ' dispatches=' + gst.dispatches.length);
  void bufAfterDispatch;
  s = record('e-exit-null', P('e-exit-null', null)); eq(s.state, 'awaiting_requester_receipt', 'exit fact changes no stage'); eq(s.reason.code, 'awaiting_requester_receipt', 'with exit reason awaiting requester'); eq(s.reason.missingFields, ['requester_receipt'], 'only requester missing'); eq(s.evidence.process_exit.present, true, 'exit present'); eq(s.evidence.process_exit.exitCode, null, 'exitCode null'); eq(s.evidence.process_exit.value, null, 'exit value null'); eq(s.evidence.process_exit.missingReason, null, 'exit missingReason null'); eq(s.dispatches.length, 1, 'exit adds no dispatch'); assertAbsent(s, ['delivery_received','mechanical_check','review_opinion','process_exit'], 'after exit');
  s = record('e-requester', Q('e-requester')); eq(s.state, 'closed', 'closed state'); eq(s.reason.code, 'closed', 'closed reason'); eq(s.reason.missingFields, [], 'closed missing none'); eq(s.dispatches.length, 1, 'still one dispatch'); for (const k of KINDS) { eq(s.evidence[k].present, true, 'all evidence '+k+' present'); } eq(new Set(KINDS.map(k=>s.evidence[k].eventId)).size, 5, 'five eventIds distinct'); eq(s.eventCount, 5, 'eventCount five');
  const closedBytes = bytes(); const closedList = list();
  const reopen = recordErr('e-terminal-new-delivery', D('e-terminal-new-delivery'), 'terminal_state');
  check(closedBytes.equals(bytes()), 'terminal new event does not write');
  const g = okJson(['loop','status','--journal=loop.jsonl','--json']); eq(g.state, 'closed', 'status closed'); eq(g.dispatches.length, 1, 'status never repeats dispatch'); check(closedBytes.equals(bytes()), 'status closed bytes');
  const again = record('e-review-accepted-copy', e3); eq(again.action, 'idempotent', 'existing accepted event duplicate idempotent in closed'); eq(again.addedDispatch, null, 'duplicate adds nothing'); eq(again.dispatches.length, 1, 'duplicate no new dispatch'); check(closedBytes.equals(bytes()), 'duplicate closed bytes');
});

scenario('S4 mechanical fail is terminal with no review', () => {
  init('loop-fail'); record('f-delivery', D('f-delivery'));
  const s = record('f-mech', M('f-mech','fail',{reason:'typecheck failed'})); eq(s.state, 'blocked', 'blocked'); eq(s.reason.code, 'mechanical_check_failed', 'blocked reason'); eq(s.dispatches, [], 'no review dispatch on fail'); eq(s.evidence.mechanical_check.outcome, 'fail', 'fail outcome'); eq(s.evidence.mechanical_check.reason, 'typecheck failed', 'fail reason'); eq(s.evidence.review_opinion.present, false, 'no review evidence');
  recordErr('f-terminal-review', R('f-terminal-review'), 'terminal_state');
  recordErr('f-terminal-exit', P('f-terminal-exit',1), 'terminal_state');
  recordErr('f-terminal-delivery', D('f-terminal-delivery'), 'terminal_state');
});

scenario('S5 changes_requested emits one review and one rework only', () => {
  init('loop-rework'); record('r-delivery', D('r-delivery')); const pass = record('r-mech-pass', M('r-mech-pass')); eq(pass.state, 'awaiting_review', 'review stage'); eq(pass.dispatches.length, 1, 'review only');
  const ex = record('r-exit', P('r-exit', 9)); eq(ex.state, 'awaiting_review', 'process exit fact keeps awaiting_review'); eq(ex.dispatches.length, 1, 'exit no dispatch'); eq(ex.evidence.process_exit.exitCode, 9, 'exit code 9');
  const ret = record('r-review-changes', R('r-review-changes','changes_requested')); eq(ret.state, 'returned_for_revision', 'returned'); eq(ret.reason.code, 'changes_requested', 'returned reason'); eq(ret.reason.missingFields, ['requester_receipt'], 'requester missing'); eq(ret.dispatches, [ {dispatchId:'loop-rework:review:1',kind:'review',triggerEventId:'r-mech-pass'}, {dispatchId:'loop-rework:rework:1',kind:'rework',triggerEventId:'r-review-changes'} ], 'deterministic review and rework each once');
  const b = bytes(); const h = sha(b); for (let i=0;i<3;i++) { const st=okJson(['loop','status','--journal=loop.jsonl','--json']); eq(st.dispatches.length,2,'status replay dispatch count2'); check(bytes().equals(b),'status replay bytes'); }
  recordErr('r-terminal-accepted-review', R('r-terminal-accepted-review'), 'terminal_state'); recordErr('r-terminal-requester', Q('r-terminal-requester'), 'terminal_state'); recordErr('r-terminal-new-exit', P('r-terminal-new-exit',0), 'terminal_state'); check(bytes().equals(b),'all terminal rejections leave bytes'); out('  SHA256 terminal=' + h + ' after=' + sha(bytes()) + ' unchanged=true dispatches=2');
  const dup = record('r-review-dup', R('r-review-changes','changes_requested')); eq(dup.action, 'idempotent', 'terminal replay idempotent'); eq(dup.addedDispatch, null, 'replay adds none'); eq(dup.dispatches.length,2,'replay dispatch count2'); check(bytes().equals(b),'terminal replay bytes');
});

scenario('S6 process_exit is a fact in every nonterminal stage', () => {
  const stages = [];
  for (const stage of ['awaiting_delivery','awaiting_mechanical','awaiting_review','awaiting_requester_receipt']) {
    const d = mkdtempSync(join(ROOT, 'pe-'+stage+'-')); const prev = ctx.dir; ctx.dir = d;
    try {
      init('pe-'+stage); if (stage !== 'awaiting_delivery') record('p-delivery', D('p-delivery'));
      if (stage === 'awaiting_review' || stage === 'awaiting_requester_receipt') { record('p-mech', M('p-mech','pass')); }
      if (stage === 'awaiting_requester_receipt') record('p-review', R('p-review','accepted'));
      const pre = okJson(['loop','status','--journal=loop.jsonl','--json']); eq(pre.state, stage, 'prepared stage '+stage);
      const post = record('p-exit', P('p-exit', null)); eq(post.state, stage, 'process_exit keeps '+stage); eq(post.evidence.process_exit.present, true, 'process_exit present in '+stage); eq(post.evidence.process_exit.exitCode, null, 'exit null in '+stage); eq(post.dispatches.length, pre.dispatches.length, 'process_exit adds no dispatch in '+stage); assertAbsent(post, KINDS.filter(k => post.evidence[k].present), 'post-exit '+stage);
      if (stage === 'awaiting_requester_receipt') { const close = record('p-requester', Q('p-requester')); eq(close.state, 'closed', 'requester closes after accepted+exit'); }
      stages.push(stage + ':same,dispatch=' + post.dispatches.length);
    } finally { ctx.dir = prev; }
  }
  out('  stages verified=' + stages.join(' | '));
});

scenario('S7 out-of-order and duplicate-kind reject without writes', () => {
  init('loop-order');
  const b0=bytes(); recordErr('o-mech', M('o-mech'), 'out_of_order'); recordErr('o-review', R('o-review'), 'out_of_order'); recordErr('o-requester', Q('o-requester'), 'out_of_order'); check(b0.equals(bytes()),'out-of-order leaves init bytes');
  record('o-exit', P('o-exit', 0)); const b1=bytes(); recordErr('o-exit-dup', P('o-exit-dup', 0), 'duplicate_kind'); check(b1.equals(bytes()),'duplicate process_exit leaves bytes');
  record('o-delivery', D('o-delivery')); const b2=bytes(); recordErr('o-delivery-dup', D('o-delivery-dup',{receiptRef:'receipt:other'}), 'duplicate_kind'); check(b2.equals(bytes()),'duplicate delivery leaves bytes'); recordErr('o-review2', R('o-review2'), 'out_of_order'); check(b2.equals(bytes()),'review before mechanical leaves bytes');
  record('o-mech-pass', M('o-mech-pass','pass')); const b3=bytes(); recordErr('o-mech-dup', M('o-mech-dup','fail'), 'duplicate_kind'); check(b3.equals(bytes()),'duplicate kind canonicalized code');
  recordErr('o-review-wrong-person', R('o-review-wrong-person','accepted','someone-else'), 'reviewer_mismatch'); recordErr('o-review-bad-opinion', R('o-review-bad-opinion','maybe'), 'invalid_event'); check(b3.equals(bytes()),'bad review leaves bytes');
});

scenario('S8 append-only cross-process idempotency/conflict and restart dispatches', () => {
  init('loop-idem');
  let prev = bytes(); const d = D('idem-delivery', {observedAt:null, note:'same'});
  const first = record('idem-delivery', d); eq(first.action, 'recorded', 'first action recorded'); eq(first.state, 'awaiting_mechanical', 'delivery state'); let cur = bytes(); check(cur.length > prev.length && cur.subarray(0,prev.length).equals(prev), 'init is byte prefix of delivery journal'); eq(cur.toString().split('\n').filter(Boolean).length, prev.toString().split('\n').filter(Boolean).length + 1, 'exactly one line appended'); prev = cur;
  const h1 = sha(prev); out('  SHA256 after delivery=' + h1 + ' bytes=' + prev.length);
  const dup = record('idem-delivery-copy', d); eq(dup.action, 'idempotent', 'same id same content idempotent'); eq(dup.addedDispatch, null, 'idempotent no dispatch'); eq(dup.eventCount, 1, 'eventCount unchanged'); check(bytes().equals(prev), 'idempotent bytes identical'); eq(sha(bytes()), h1, 'idempotent hash identical');
  const reordered = {note:'same',observedAt:null,receiptRef:'receipt:idem-delivery',sourceRef:'inbox:audit',kind:'delivery_received',eventId:'idem-delivery',schemaVersion:1};
  const dupReorder = record('idem-delivery-reordered', reordered); eq(dupReorder.action, 'idempotent', 'same event different key order canonical idempotent'); check(bytes().equals(prev), 'canonical idempotent bytes');
  for (let i=0;i<2;i++) { okJson(['loop','status','--journal=loop.jsonl','--json']); check(bytes().equals(prev),'restart status bytes'); }
  recordErr('idem-delivery-conflict', D('idem-delivery',{receiptRef:'receipt:changed'}), 'event_conflict'); check(bytes().equals(prev),'conflict bytes unchanged');
  const m = record('idem-mech', M('idem-mech','pass')); eq(m.addedDispatch, {dispatchId:'loop-idem:review:1',kind:'review',triggerEventId:'idem-mech'}, 'trigger adds deterministic review dispatch'); eq(m.dispatches.length,1,'one dispatch'); cur=bytes(); check(cur.length>prev.length && cur.subarray(0,prev.length).equals(prev),'previous journal is exact byte prefix'); prev=cur;
  const h2=sha(prev); out('  SHA256 after mechanical pass=' + h2 + ' bytes=' + prev.length);
  const mdup = record('idem-mech-copy', M('idem-mech','pass')); eq(mdup.action,'idempotent','dispatch replay idempotent'); eq(mdup.addedDispatch,null,'dispatch replay addedDispatch null'); eq(mdup.dispatches.length,1,'dispatch replay count1'); check(bytes().equals(prev),'dispatch replay bytes'); eq(sha(bytes()),h2,'dispatch replay hash');
  const nx = record('idem-exit', P('idem-exit',4)); eq(nx.dispatches.length,1,'non-trigger event keeps dispatch count'); eq(nx.state,'awaiting_review','non-trigger event keeps state'); cur=bytes(); check(cur.length>prev.length && cur.subarray(0,prev.length).equals(prev),'non-trigger appends prefix'); prev=cur;
  const rev = record('idem-review', R('idem-review','changes_requested')); eq(rev.dispatches.length,2,'review dispatch plus rework'); eq(rev.addedDispatch.dispatchId,'loop-idem:rework:1','rework deterministic id'); cur=bytes(); check(cur.length>prev.length && cur.subarray(0,prev.length).equals(prev),'rework appends prefix'); prev=cur;
  const revdup = record('idem-review-copy', R('idem-review','changes_requested')); eq(revdup.action,'idempotent','rework replay idempotent'); eq(revdup.dispatches.length,2,'no duplicate rework'); eq(revdup.addedDispatch,null,'rework replay added null'); check(bytes().equals(prev),'rework replay bytes');
  const st = okJson(['loop','status','--journal=loop.jsonl','--json']); eq(st.state,'returned_for_revision','restart sees terminal'); eq(st.dispatches.length,2,'restart dispatches 2'); check(bytes().equals(prev),'final status bytes'); out('  final sha256=' + sha(bytes()) + ' lines=' + prev.toString().split('\n').filter(Boolean).length + ' unchanged_after_status=true');
});

scenario('S9 invalid args events and I/O reject exit2 no stack no write', () => {
  const emptyList=list(); eq(emptyList,[],'clean start');
  failJson(['loop','init','--journal=no1.jsonl','--loop-id=l','--task-id=t','--builder=b','--json'], 'invalid_arguments'); eq(list(),[],'missing reviewer created nothing');
  failJson(['loop','init','--journal=no2.jsonl','--loop-id=l','--task-id=t','--builder=b','--reviewer=r','--bogus=1','--json'], 'invalid_arguments'); eq(list(),[],'unknown init flag created nothing');
  failJson(['loop','init','--journal=no3.jsonl','--loop-id=','--task-id=t','--builder=b','--reviewer=r','--json'], 'invalid_arguments'); eq(list(),[],'empty id created nothing');
  failJson(['loop','init','--journal=no4.jsonl','--loop-id=l','--task-id=t','--builder=same','--reviewer=same','--json'], 'invalid_arguments'); eq(list(),[],'same labels created nothing');
  const textErr = cli(['loop','init','--journal=no5.jsonl','--loop-id=l','--task-id=t','--builder=b']); eq(textErr.status,2,'text mode missing arg exit2'); eq(textErr.stdout,'','text error stdout empty'); check(textErr.stderr.includes('Code: invalid_arguments'),'text error code'); check(!hasStack(textErr.stderr),'text error no stack'); eq(list(),[],'text mode failure created nothing');
  failJson(['loop','init','--journal=missing-parent/loop.jsonl','--loop-id=l','--task-id=t','--builder=b','--reviewer=r','--json'], 'journal_write_failed'); eq(existsSync(join(ctx.dir,'missing-parent')),false,'write failure did not create parent');
  failJson(['loop','status','--journal=missing-status.jsonl','--json'], 'journal_missing'); eq(existsSync(join(ctx.dir,'missing-status.jsonl')),false,'missing status did not create journal');
  init('loop-errors'); const base=bytes(); const baseList=list(); const h=sha(base); out('  baseline journal sha256=' + h + ' bytes=' + base.length);
  // init exclusive on existing journal
  const bl=list(); failJson(['loop','init','--journal=loop.jsonl','--loop-id=other','--task-id=t','--builder=b','--reviewer=r','--json'],'journal_exists'); check(bytes().equals(base),'init existing leaves bytes'); eq(list(),bl,'init existing leaves listing');
  // missing and malformed event files
  failJson(['loop','record','--journal=loop.jsonl','--event=absent-event.json','--json'],'event_unreadable'); check(bytes().equals(base),'missing event leaves bytes');
  writeFileSync(join(ctx.dir,'malformed-event.json'),'{not json'); const l1=list(); failJson(['loop','record','--journal=loop.jsonl','--event=malformed-event.json','--json'],'invalid_json'); check(bytes().equals(base),'bad json leaves bytes'); eq(list(),l1,'bad json leaves listing');
  const badEvents = [
    ['schemaVersion', D('bad-1',{schemaVersion:2}), 'invalid_event'],
    ['missing sourceRef', (()=>{const x=D('bad-2');delete x.sourceRef;return x;})(), 'invalid_event'],
    ['blank eventId', D('   '), 'invalid_event'],
    ['unknown kind', {...D('bad-4'),kind:'mystery'}, 'invalid_event'],
    ['unknown field', D('bad-5',{extra:true}), 'invalid_event'],
    ['string exitCode', P('bad-6','0'), 'invalid_event'],
    ['fractional exitCode', P('bad-7',1.5), 'invalid_event'],
    ['missing exitCode', (()=>{const x=P('bad-8',0);delete x.exitCode;return x;})(), 'invalid_event'],
    ['missing receiptRef', (()=>{const x=D('bad-9');delete x.receiptRef;return x;})(), 'invalid_event'],
    ['mechanical bad outcome', M('bad-10','maybe'), 'invalid_event'],
    ['mechanical missing reason', (()=>{const x=M('bad-11','pass');delete x.reason;return x;})(), 'invalid_event'],
    ['reviewer mismatch', R('bad-12','accepted','someone-else'), 'reviewer_mismatch'],
    ['review bad opinion', R('bad-13','maybe'), 'invalid_event'],
    ['requester missing confirmationRef', (()=>{const x=Q('bad-14');delete x.confirmationRef;return x;})(), 'invalid_event'],
    ['observedAt yesterday', D('bad-15',{observedAt:'yesterday'}), 'invalid_event'],
    ['observedAt impossible date', D('bad-16',{observedAt:'2026-02-30T10:00:00Z'}), 'invalid_event'],
    ['observedAt without offset', D('bad-17',{observedAt:'2026-12-23T10:00:00'}), 'invalid_event'],
    ['bad note', D('bad-18',{note:7}), 'invalid_event'],
  ];
  for (const [label,obj,code] of badEvents) {
    const name='bad-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-'); writeFileSync(join(ctx.dir,name+'.json'),JSON.stringify(obj)); const pb=bytes(); const pl=list();
    out('  CASE ' + label); failJson(['loop','record','--journal=loop.jsonl','--event='+name+'.json','--json'], code); check(pb.equals(bytes()), label+' leaves bytes'); eq(pl,list(),label+' leaves listing');
  }
  out('  final baseline sha256=' + sha(bytes()) + ' unchanged=' + (h === sha(bytes())));
});

scenario('S10 bad journals and IO failure fail closed without repair', () => {
  init('loop-bad'); record('b-delivery', D('b-delivery')); const good=bytes(); const goodText=good.toString('utf8'); const header=goodText.split('\n')[0]; const goodEvent=goodText.split('\n')[1];
  const variants = {
    'empty': '',
    'no-trailing-newline': goodText.slice(0,-1),
    'bad-json': header + '\n{oops\n',
    'blank-line': header + '\n\n' + goodEvent + '\n',
    'duplicate-event-id': header + '\n' + goodEvent + '\n' + goodEvent + '\n',
    'duplicate-kind': header + '\n' + JSON.stringify(P('x1')) + '\n' + JSON.stringify(P('x2')) + '\n',
    'out-of-order': header + '\n' + JSON.stringify(M('x3')) + '\n',
    'bad-header': JSON.stringify({schemaVersion:1,record:'init',loopId:'x',builder:'b',reviewer:'r'}) + '\n' + goodEvent + '\n',
  };
  event('valid-fresh', D('fresh-event'));
  for (const [label,content] of Object.entries(variants)) {
    const name='bad-'+label+'.jsonl'; writeFileSync(join(ctx.dir,name),content); const before=readFileSync(join(ctx.dir,name)); const beforeList=list();
    out('  BAD JOURNAL ' + label);
    failJson(['loop','status','--journal='+name,'--json'], 'invalid_journal'); check(before.equals(readFileSync(join(ctx.dir,name))), label+' status leaves bytes'); eq(beforeList,list(),label+' status leaves listing');
    failJson(['loop','record','--journal='+name,'--event=valid-fresh.json','--json'], 'invalid_journal'); check(before.equals(readFileSync(join(ctx.dir,name))), label+' record leaves bytes'); eq(beforeList,list(),label+' record leaves listing');
  }
  // permission-based append failure
  writeFileSync(join(ctx.dir,'readonly.jsonl'), good); writeFileSync(join(ctx.dir,'ro-mech.json'), JSON.stringify(M('ro-mech','pass'))); chmodSync(join(ctx.dir,'readonly.jsonl'),0o444); const ro=bytes('readonly.jsonl'); const roList=list();
  out('  CASE readonly append failure (uid=' + (typeof process.getuid==='function'?process.getuid():'n/a') + ')');
  const rr = cli(['loop','record','--journal=readonly.jsonl','--event=ro-mech.json','--json']);
  if (rr.status === 2) { const p=JSON.parse(rr.stdout); eq(p.error.code,'journal_write_failed','readonly append error code'); check(!/\n\s+at\s/.test(rr.stdout+rr.stderr),'readonly no stack'); check(ro.equals(bytes('readonly.jsonl')),'readonly bytes unchanged'); eq(roList,list(),'readonly listing unchanged'); } else if (rr.status === 0) { out('  ENVIRONMENT LIMITATION: chmod 444 append did not fail; status=' + rr.status); } else { throw new Error('unexpected readonly status ' + rr.status); }
  chmodSync(join(ctx.dir,'readonly.jsonl'),0o644);
});

scenario('S11 spec ordering process_exit early and null/observedAt exact', () => {
  init('loop-facts'); let s=record('early-exit', P('early-exit',7)); eq(s.state,'awaiting_delivery','early exit state'); eq(s.evidence.process_exit.present,true,'early exit present'); eq(s.evidence.process_exit.value,7,'early exit value'); assertAbsent(s,['process_exit'],'early exit independence'); eq(s.dispatches.length,0,'early exit no dispatch');
  s=record('explicit-null-obs', D('explicit-null-obs',{observedAt:null})); eq(s.evidence.delivery_received.observedAt,null,'explicit observedAt null');
  s=record('mech-pass', M('mech-pass')); eq(s.dispatches.length,1,'one review');
  s=record('accepted', R('accepted','accepted')); eq(s.reason.missingFields,['requester_receipt'],'exit already recorded, only requester missing');
  s=record('closed-by-requester', Q('closed-by-requester')); eq(s.reason.missingFields,[],'all five present'); eq(s.eventCount,5,'five events');
  const lines=bytes().toString('utf8').trimEnd().split('\n'); eq(lines.length,6,'init + five events'); const first=JSON.parse(lines[0]); eq(first.record,'init','init record'); for (const line of lines.slice(1)) { const e=JSON.parse(line); for (const k of ['schemaVersion','eventId','kind','sourceRef']) check(Object.hasOwn(e,k),'journal line explicit '+k); check(!Object.hasOwn(e,'record'),'event line has no record field'); }
});

out(''); out('SUMMARY scenarios=' + scenarioCount + ' checks=' + checks + ' failures=' + failures);
process.exitCode = failures === 0 ? 0 : 1;
