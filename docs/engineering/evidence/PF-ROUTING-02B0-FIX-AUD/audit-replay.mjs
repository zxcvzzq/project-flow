#!/usr/bin/env node
// PF-ROUTING-02B0-FIX-AUD 独立复算器（auditor 自建，不复用 builder replay.mjs 的实现）。
// 依据 contract.md §0–§5：按 (ts,seq) 归并 → 事件折叠计数 + 守卫检查 → 与 expected 逐字段比对 → 扰动反例。
// 用法: node audit-replay.mjs <events.json> <expected.json> <contract.md>
// 退出码: 0=全部一致; 1=发现不一致/守卫失败(逐条点名); 2=输入不可解析(仅提示,无堆栈)。
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const SIX = new Set(['missing_receipt', 'invalid_receipt', 'missing_commit', 'invalid_commit', 'verification_failed', 'infrastructure_failed']);
const FREEZE_FIELDS = ['base', 'head', 'committedChanges', 'stagedDiffHash', 'unstagedDiffHash', 'untracked', 'testsRun', 'verifiedCriteria', 'unverifiedCriteria', 'remaining', 'oldReceipt'];
const MIN = 60_000;
const ts = (e) => Date.parse(e.ts);
const hhmm = (e) => e.ts.slice(11, 16);

function fold(scenario, ctx) {
  const problems = [];
  const bad = (m) => problems.push(`${scenario.id}: ${m}`);
  const timeline = [...scenario.events].sort((a, b) => ts(a) - ts(b) || a.seq - b.seq);
  const T0 = Date.parse(ctx.T0);
  const softAt = T0 + ctx.estimate.minutes * MIN;
  const hardAt = softAt + ctx.estimate.extensionMinutes * MIN;
  const windowMs = Math.min(5, ctx.estimate.extensionMinutes / 2) * MIN;

  const s = {
    runState: 'queued', launches: 0, attempts: 0, outerDispatches: 0,
    progressSnapshots: 0, deadlineDecisions: 0, extensionsUsed: 0,
    terminalNotifications: 0, outboxDeliveries: 0, acks: 0,
    quarantined: 0, reruns: 0, duplicateEventsIgnored: 0,
    delivery: { delivered: null, ok: null, failure: null },
  };
  const applied = [];                 // 去重后的因果时间线
  const seen = new Set();
  const att = {};                     // attempt -> {start,exit,revoke,reap,reapFail,freeze,proof}
  const A = (n) => (att[n] ??= {});
  const progress = [];
  let quotaLeft = null, chain = null, park = null, terminal = null, enqueue = null, handoff = null;
  let notifId = null, ackCount = 0, redelivered = false, terminalTs = null;
  const pos = (pred) => applied.findIndex(pred);
  const before = (p1, p2) => p1 >= 0 && p2 >= 0 && p1 < p2;

  for (const e of timeline) {
    const d = e.data ?? {};
    if (e.type === 'duplicate_event_injected') {
      if (d.stateChanged !== false) bad('I6 duplicate changed state');
      s.duplicateEventsIgnored++; continue;
    }
    if (seen.has(e.eventId) && e.type !== 'notification_redelivered') { s.duplicateEventsIgnored++; continue; }
    seen.add(e.eventId);
    const i = applied.length; applied.push(e);
    const at = e.attempt;

    switch (e.type) {
      case 'job_submitted':
        s.outerDispatches = 1; break;                       // §1 受理即计首单
      case 'plan_frozen':
        chain = d.chain; quotaLeft = d.extensionQuota; break;
      case 'attempt_started': {
        if (A(at).start) bad(`I1 attempt ${at} started twice`);
        A(at).start = e; s.launches++; s.attempts++;
        if (at > 1) {
          s.outerDispatches++;                              // §1 新 attempt 派单 +1
          const p = A(at - 1);
          const conf = p.reap?.data.confirmed ? p.reap : p.exit;   // §4 自然退出=回收确认
          const okI9 = p.revoke && conf && p.freeze && handoff &&
            before(pos(x => x === p.revoke), i) && before(pos(x => x === conf), i) &&
            before(pos(x => x === p.freeze), i) && before(pos(x => x === handoff), i);
          if (!okI9) bad(`I9 attempt ${at} started without revoke+reap-confirm+freeze+handoff`);
          if (p.reap && !before(pos(x => x === p.revoke), pos(x => x === p.reap))) bad('§4 revoke must precede active reap');
          if (!p.reap && p.exit && !before(pos(x => x === p.exit), pos(x => x === p.revoke))) bad('§4 natural exit must precede revoke');
          if (e.data.fromBase !== p.freeze?.data.base) bad('§4 step4 new worktree must start from frozen base');
        }
        s.runState = 'running'; break;
      }
      case 'progress_reported':
        progress.push(e); break;                            // §2 上报只作证据
      case 'process_exit':
        A(at).exit = e;
        if (d.taskRerun === true) s.reruns++;
        break;
      case 'delivery_verified': {
        A(at).proof = e;
        const f = Object.hasOwn(d, 'failure') ? d.failure : null;   // §5 合成轨迹可省略无关字段，缺省=null
        if (f !== null && !SIX.has(f)) bad(`F2 out-of-contract failure ${f}`);
        s.delivery = { delivered: d.delivered, ok: d.ok, failure: f };
        if (d.delivered && s.launches > 1) s.delivery.deliveredByAttempt = at;
        break;
      }
      case 'deadline_soft': case 'deadline_soft_due_replayed': {
        s.deadlineDecisions++;                              // §3 每个到达的截止恰一次决策
        const due = e.type === 'deadline_soft' ? ts(e) : Date.parse(d.dueSince);
        if (due !== softAt) bad(`F3 soft deadline ${hhmm(e)} != T0+${ctx.estimate.minutes}`);
        const exit = A(at).exit;
        if (exit && ts(exit) === due) {                     // §2 同刻竞态先验交（决策规则，验交事件可在 seq 上随后）
          const proofSameTs = timeline.some(x => x.type === 'delivery_verified' && x.attempt === at && ts(x) === due);
          if (!proofSameTs) bad('tie rule: exit at soft deadline must verify delivery first');
          const superseded = timeline.some(x => x.type === 'deadline_decision_recorded' && x.attempt === at && x.data.result === 'superseded_by_exit');
          if (!superseded) bad('tie rule: superseded decision must be recorded');
        }
        break;
      }
      case 'deadline_decision_recorded':
        if (d.result !== 'superseded_by_exit') bad(`unexpected decision result ${d.result}`);
        break;                                              // 是 soft 决策的记录,不重复计数
      case 'supervisor_snapshot': {
        s.progressSnapshots++;
        const evid = progress.filter(p => p.attempt === at && ts(p) >= ts(e) - windowMs && ts(p) <= ts(e) && pos(x => x === p) < i);
        if (evid.length !== d.validEvidenceCount) bad(`snapshot evidence ${evid.length} != declared ${d.validEvidenceCount}`);
        if (d.extensionQuotaLeft !== quotaLeft) bad('snapshot quotaLeft mismatch');
        const grantLater = timeline.some(x => x.type === 'extension_granted' && x.attempt === at && ts(x) >= ts(e));
        const shouldGrant = d.alive && evid.length > 0 && quotaLeft > 0;
        if (shouldGrant !== grantLater) bad(`extension decision mismatch (shouldGrant=${shouldGrant})`);
        break;
      }
      case 'extension_granted':
        if (quotaLeft <= 0) bad('I2 extension over quota');
        quotaLeft--; s.extensionsUsed++;
        if (Date.parse(d.hardDeadline) !== hardAt) bad('F3 hardDeadline != soft+extensionMinutes');
        if (d.quotaLeftAfter !== quotaLeft) bad('quotaLeftAfter mismatch');
        s.runState = 'extended'; break;
      case 'deadline_hard':
        s.deadlineDecisions++;
        if (ts(e) !== hardAt) bad('F3 hard deadline != T0+45');
        break;
      case 'deadline_hard_due':
        s.deadlineDecisions++;
        if (d.result !== 'discarded_run_terminal' || !terminal) bad('hard-due discard requires prior terminal');
        break;
      case 'write_token_revoked':
        A(at).revoke = e; break;
      case 'process_group_reaped':
        A(at).reap = e;
        if (!d.confirmed) bad('reap not confirmed');
        break;
      case 'process_group_reap_check_failed':
        A(at).reapFail = e; break;
      case 'worktree_frozen': {
        A(at).freeze = e;
        const missing = FREEZE_FIELDS.filter(k => !Object.hasOwn(d, k));
        if (missing.length) bad(`F4 freeze missing ${missing.join(', ')}`);
        if (d.base !== ctx.setupSha) bad('freeze base != setupSha');
        const conf = A(at).reap?.data.confirmed ? A(at).reap : A(at).exit;
        if (!conf || !before(pos(x => x === conf), i)) bad('F1 freeze must follow confirmed reap / natural exit');
        if (!A(at).revoke || !before(pos(x => x === A(at).revoke), i)) bad('F5 freeze must follow revoke');
        if (A(at).reap && !before(pos(x => x === A(at).reap), i)) bad('F1 freeze must follow active reap');
        for (const u of d.untracked ?? []) if (!u.path || !u.sha256) bad('untracked entry needs path+sha256');
        break;
      }
      case 'handoff_planned': {
        handoff = e; s.runState = 'handoff';
        const p = A(Math.max(...Object.keys(att).map(Number)));
        const conf = p.reap?.data.confirmed ? p.reap : p.exit;
        if (!(p.revoke && conf && p.freeze)) bad('I9 handoff without revoke+confirm+freeze');
        if (d.a2SoftDeadline) {                             // F6 预算归属
          const cap = Date.parse(d.totalBudgetCap);
          if (cap !== T0 + 60 * MIN) bad('F6 totalBudgetCap != T0+60');
          if (Date.parse(d.a2SoftDeadline) !== T0 + 47 * MIN) bad('F3 a2SoftDeadline != T0+47');
          const terms = [...d.budgetFormula.matchAll(/(\d+)\(([^)]*)\)/g)].map(m => [Number(m[1]), m[2]]);
          const sum = terms.reduce((a, [n]) => a + n, 0);
          const owners = terms.map(([, o]) => o).join('|');
          if (sum !== 60 || terms.length !== 3 || !/a1/.test(terms[0]?.[1] ?? '') || !/a2/.test(terms[1]?.[1] ?? '') || !/run/.test(terms[2]?.[1] ?? '') || !/=60/.test(d.budgetFormula))
            bad(`F6 budgetFormula mislabeled: "${d.budgetFormula}" (terms=${owners}, sum=${sum})`);
        }
        break;
      }
      case 'needs_assignment_entered': {
        park = e; s.runState = 'needs_assignment';
        if (d.reason === 'candidates_exhausted_after_timeout') {
          const fz = applied.find(x => x.type === 'worktree_frozen');
          if (!fz || !before(pos(x => x === fz), i)) bad('F1 freeze must precede needs_assignment (candidates exhausted)');
          if (s.launches !== chain.length) bad('candidates exhausted but chain not fully launched');
        }
        if (d.reason === 'takeover_unsafe') {
          if (!applied.some(x => x.type === 'process_group_reap_check_failed')) bad('takeover_unsafe without reap-check failure');
          if (d.fallbackStarted !== false) bad('takeover_unsafe must not start fallback');
          if (applied.some(x => x.type === 'worktree_frozen')) bad('takeover_unsafe path must not freeze');
        }
        break;
      }
      case 'terminal_recorded':
        if (terminal) bad('I4 more than one terminal_recorded');
        terminal = e; terminalTs = ts(e); s.runState = d.finalState;
        if (terminalTs > T0 + 60 * MIN) bad('I10 terminal beyond T0+60 budget');
        break;
      case 'notification_enqueued':
        if (!terminal || e.txId !== terminal.txId) bad('I8 notification not atomic with terminal (txId)');
        enqueue = e; s.terminalNotifications++; notifId = d.notificationEventId;
        if (park && d.reason !== undefined && d.reason !== park.data.reason) bad('F2 notification reason != park reason');
        break;
      case 'notification_delivered':
        if (e.eventId !== notifId) bad('delivery eventId != notification eventId');
        s.outboxDeliveries++; break;
      case 'notification_redelivered':
        if (e.eventId !== notifId || d.sameEventId !== true) bad('I5 redelivery must reuse eventId');
        if (d.taskRerun !== false) bad('I5 redelivery must not rerun');
        redelivered = true; s.outboxDeliveries++; break;
      case 'notification_acked':
        if (d.notificationEventId !== notifId) bad('ACK for wrong notification');
        ackCount++; s.acks++;                               // §5 含重复 no-op
        if (ackCount > 1 && (d.duplicateAck !== true || d.stateChanged !== false)) bad('repeat ACK must be no-op');
        break;
      case 'late_artifact_quarantined':
        if (d.deliveredChanged !== false || d.attributionChanged !== false) bad('I7 quarantine changed delivery/attribution');
        if (!terminal && !handoff) bad('quarantine before terminal/handoff');
        s.quarantined++; break;
      case 'supervisor_crashed': case 'supervisor_restarted':
        break;                                              // 恢复不产生启动/派单
      default: bad(`unknown event type ${e.type}`);
    }
  }

  // 终态分类交叉验证（§2/§4），不依赖 terminal_recorded 的自述
  const lastAtt = Math.max(0, ...Object.keys(att).map(Number));
  const lastExit = A(lastAtt).exit;
  if (s.launches === 0) {
    if (s.runState !== 'queued') bad('S0-type: no attempt but not queued');
  } else if (lastExit?.data.authSignal) {
    if (s.runState !== 'stopped_auth') bad('auth signal must stop_auth');
    if (s.launches !== 1) bad('auth stop must not switch executor');
    s.delivery = { delivered: false, ok: false, failure: 'infrastructure_failed', reason: 'auth' };
  } else if (park) {
    if (s.runState !== 'needs_assignment') bad('park must land needs_assignment');
    if (!A(lastAtt).proof) s.delivery = { delivered: false, ok: false, failure: null, sealedAttempt: lastAtt };
  } else if (lastExit?.data.exitCode === 0 && s.delivery.delivered && s.delivery.ok) {
    if (s.runState !== 'succeeded') bad('verified exit0 must succeed');
  } else if (lastExit?.data.exitCode === 0 && lastExit.data.receiptFilePresent === false) {
    if (s.delivery.failure !== 'missing_receipt') bad('exit0 without receipt must be missing_receipt');
    if (park?.data.reason !== 'delivery_failed:missing_receipt' || park.data.autoRedispatch !== false) bad('missing_receipt must park without auto-redispatch');
  } else if (lastExit && lastExit.data.exitCode !== 0 && !lastExit.data.quotaSignal) {
    bad('unclassified non-zero exit');
  }
  if (redelivered && applied.some(x => x.type === 'attempt_started' && pos(y => y === x) > pos(y => y.type === 'notification_redelivered'))) bad('I5 redelivery caused new attempt');
  if (s.launches !== s.attempts) bad('I1 launches != attempts');
  if (s.extensionsUsed > 1) bad('I2 more than one extension');

  const projection = { finalRunState: s.runState, counts: {
    launches: s.launches, attempts: s.attempts, outerDispatches: s.outerDispatches,
    progressSnapshots: s.progressSnapshots, deadlineDecisions: s.deadlineDecisions, extensionsUsed: s.extensionsUsed,
    terminalNotifications: s.terminalNotifications, outboxDeliveries: s.outboxDeliveries, acks: s.acks,
    quarantined: s.quarantined, reruns: s.reruns,
  }, delivery: s.delivery };
  if (s.duplicateEventsIgnored) projection.counts.duplicateEventsIgnored = s.duplicateEventsIgnored;
  if (enqueue) {
    projection.notification = { eventId: notifId, txId: enqueue.txId, atomicWithTerminal: true };
    if (park) projection.notification.kind = 'intervention';
    const first = applied.find(x => x.type === 'notification_delivered');
    const retry = applied.find(x => x.type === 'notification_redelivered');
    const ack = applied.find(x => x.type === 'notification_acked');
    if (retry && ack) projection.notification.deliveryAttempts = [
      { ts: hhmm(first), ackReturned: first.data.ackReturned },
      { ts: hhmm(retry), acked: hhmm(ack) },
    ];
  }
  if (s.delivery.failure === 'missing_receipt') projection.v1Projection = { exitCode: lastExit.data.exitCode, failure: 'other', delivered: false, ok: false };
  return { projection, problems };
}

function checkContract(text) {
  const problems = [];
  const need = (re, label) => { if (!re.test(text)) problems.push(`contract: missing ${label}`); };
  need(/合成夹具统一用 `T0 \+ minutes`/, 'F3 fixture T0 anchor note');
  need(/attempt_started\.ts` 仅作顺序记账/, 'F3 attempt_started.ts ordering-only note');
  need(/实现仍从每次实际 `attempt_started` 持久化成功起算/, 'F3 real-implementation start anchor');
  need(/outerDispatches` 在受理成功时计首单 1/, 'F7 acceptance dispatch baseline');
  need(/acks` 计收到的 ACK，含重复 ACK 的 no-op/, 'F7 acks include no-op');
  need(/CAS 适用于写入或变更 run 投影的事务/, 'F7 CAS scope');
  need(/纯观察、重复事件、投递\/重投与 ACK .*不推进 run 版本/, 'F7 CAS exclusions');
  need(/回收确认后须冻结，即使候选用尽而停车/, 'F1 mandatory freeze after reap');
  need(/自然退出路径（S8）/, 'F5 natural-exit path');
  need(/`process_exit` 即回收确认，可先于写权撤销/, 'F5 exit precedes revoke');
  need(/delivery\.failure` 仅取 §0 冻结六类之一或 `null`/, 'F2 six-class closure');
  return problems;
}

function perturbations(fixture, base) {
  const out = [];
  const get = (id) => structuredClone(fixture.scenarios.find(x => x.id === id));
  const ctx = fixture.sharedContext;
  const run = (sc) => fold(sc, ctx);
  const swapSeq = (sc, t1, t2) => {
    const a = sc.events.find(e => e.type === t1), b = sc.events.find(e => e.type === t2);
    [a.seq, b.seq] = [b.seq, a.seq];
  };
  const expectSame = (label, sc, ref, allowDup = false) => {
    const { projection, problems } = run(sc);
    if (problems.length) { out.push(`FAIL ${label}: ${problems.join('; ')}`); return; }
    const p = structuredClone(projection), r = structuredClone(ref);
    if (allowDup) { delete p.counts.duplicateEventsIgnored; delete r.counts.duplicateEventsIgnored; }
    try { assert.deepEqual(p, r); out.push(`ok ${label}`); } catch { out.push(`FAIL ${label}: projection changed`); }
  };
  const expectReject = (label, sc) => {
    const { problems } = run(sc);
    out.push(problems.length ? `ok ${label} (rejected: ${problems[0]})` : `FAIL ${label}: violation NOT rejected`);
  };

  // 重复事件注入 → 终态与计数不变（I6）
  const dup = get('S1'); dup.events.push(structuredClone(dup.events.find(e => e.type === 'delivery_verified')));
  expectSame('P1 duplicate-injection S1', dup, base.S1, true);
  // 独立事件乱序（同 ts 的投递与隔离）→ 不变
  const reo = get('S5'); swapSeq(reo, 'notification_delivered', 'late_artifact_quarantined');
  expectSame('P2 independent-reorder S5', reo, base.S5);
  // S4 同刻竞态 tieSwap → 先验交结论不变
  const tie = get('S4'); swapSeq(tie, 'deadline_soft', 'process_exit');
  expectSame('P3 tieSwap S4', tie, base.S4);
  // 因果违序：S8 冻结先于撤权 → 必须拒绝
  const unsafe = get('S8'); swapSeq(unsafe, 'write_token_revoked', 'worktree_frozen');
  expectReject('P4 S8 freeze-before-revoke', unsafe);
  // F1 反例：删除 S5 冻结 → 必须拒绝
  const nofreeze = get('S5'); nofreeze.events = nofreeze.events.filter(e => e.type !== 'worktree_frozen');
  expectReject('P5 S5 missing freeze', nofreeze);
  // F4 反例：S8 冻结缺 stagedDiffHash → 必须拒绝
  const nofield = get('S8'); delete nofield.events.find(e => e.type === 'worktree_frozen').data.stagedDiffHash;
  expectReject('P6 S8 freeze missing stagedDiffHash', nofield);
  // F6 反例：旧错标预算公式 → 必须拒绝
  const mislabel = get('S3'); mislabel.events.find(e => e.type === 'handoff_planned').data.budgetFormula = '30+15(a1)+15(a2剩余)=60 ≤ 授权软时限和+1延期';
  expectReject('P7 S3 old mislabeled budgetFormula', mislabel);
  // ackLoss：删 ACK → acks=0；同 eventId 重投+补 ACK → 通知仍 1、不重跑
  const loss = get('S10');
  loss.events = loss.events.filter(e => e.type !== 'notification_acked');
  const lost = run(loss);
  if (lost.problems.length || lost.projection.counts.acks !== 0) out.push('FAIL P8a ackLoss: acks != 0');
  else {
    loss.events.push({ seq: 14, eventId: 'EV-S10-N1', ts: '2026-01-05T00:54:00Z', type: 'notification_redelivered', data: { sameEventId: true, taskRerun: false, receiverDedup: true } });
    loss.events.push({ seq: 15, eventId: 'EV-S10-15', ts: '2026-01-05T00:55:00Z', type: 'notification_acked', data: { notificationEventId: 'EV-S10-N1' } });
    const back = run(loss);
    const c = back.projection.counts;
    if (back.problems.length || c.terminalNotifications !== 1 || c.launches !== 1 || c.reruns !== 0 || c.acks !== 1 || c.outboxDeliveries !== 3)
      out.push(`FAIL P8b ackLoss-recovery: ${JSON.stringify(c)} ${back.problems.join(';')}`);
    else out.push('ok P8 ackLoss→redeliver→re-ACK (no new notification, no rerun)');
  }
  // lateReceipt：S3 终态后追加隔离 → quarantined+1、交付不变（I7）
  const late = get('S3');
  late.events.push({ seq: 20, eventId: 'EV-S3-20', ts: '2026-01-05T00:45:00Z', type: 'late_artifact_quarantined', attempt: 1, data: { path: 'syn/late.md', sha256: 'syn-late-x', deliveredChanged: false, attributionChanged: false } });
  const lp = run(late);
  if (lp.problems.length || lp.projection.counts.quarantined !== 1 || lp.projection.delivery.delivered !== true)
    out.push(`FAIL P9 lateReceipt: ${lp.problems.join(';')}`);
  else out.push('ok P9 lateReceipt quarantine (I7 holds)');
  return out;
}

function main() {
  const [evPath, exPath, ctPath, ...extra] = process.argv.slice(2);
  let fixture, expected, contract;
  try {
    if (!evPath || !exPath || !ctPath || extra.length) throw new Error('args');
    fixture = JSON.parse(readFileSync(evPath, 'utf8'));
    expected = JSON.parse(readFileSync(exPath, 'utf8'));
    contract = readFileSync(ctPath, 'utf8');
  } catch {
    console.error('Invalid fixture file or arguments (need: events.json expected.json contract.md)');
    return 2;
  }
  const problems = checkContract(contract);
  const projections = {};
  for (const sc of fixture.scenarios) {
    const { projection, problems: p } = fold(sc, fixture.sharedContext);
    projections[sc.id] = projection; problems.push(...p);
  }
  // F2 闭合：expected 侧的 failure 也检查
  for (const [id, sc] of Object.entries(expected.scenarios)) {
    const f = sc.delivery?.failure;
    if (f !== null && f !== undefined && !SIX.has(f)) problems.push(`F2 ${id}: expected out-of-contract failure ${f}`);
  }
  if (problems.length) { problems.forEach(p => console.error(p)); return 1; }
  // 逐字段比对 expected
  for (const [id, exp] of Object.entries(expected.scenarios)) {
    const act = projections[id];
    if (!act) { console.error(`missing projection ${id}`); return 1; }
    try {
      assert.equal(act.finalRunState, exp.finalRunState, `${id} finalRunState`);
      for (const [k, v] of Object.entries(exp.counts)) assert.equal(act.counts[k], v, `${id} counts.${k}`);
      for (const [k, v] of Object.entries(act.counts)) if (!(k in exp.counts)) assert.equal(v, 0, `${id} extra counts.${k}`);
      assert.deepEqual(act.delivery, exp.delivery, `${id} delivery`);
      if (exp.notification) {
        const { deliveryAttempts, ...core } = exp.notification;
        const { deliveryAttempts: actDA, ...actCore } = act.notification ?? {};
        assert.deepEqual(actCore, core, `${id} notification`);
        if (deliveryAttempts) assert.deepEqual(actDA, deliveryAttempts, `${id} deliveryAttempts`);
      }
      if (exp.v1Projection) assert.deepEqual(act.v1Projection, exp.v1Projection, `${id} v1Projection`);
    } catch (e) { console.error(`MISMATCH ${e.message}`); return 1; }
    console.log(id, JSON.stringify(act));
  }
  const pert = perturbations(fixture, projections);
  pert.forEach(l => console.log(l));
  if (pert.some(l => l.startsWith('FAIL'))) return 1;
  console.log('PASS: independent fold matches expected for 12 scenarios; contract anchors present; 9 perturbation checks ok');
  return 0;
}

try { process.exitCode = main(); }
catch (e) { console.error(e.message); process.exitCode = 1; }
