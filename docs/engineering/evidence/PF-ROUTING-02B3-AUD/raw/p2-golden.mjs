// PF-ROUTING-02B3-AUD · independent golden replay probe (A2/A6).
// Drives the REAL merged stack (ManagedLedger + frozen B1 reducer + B2 sender),
// compares field-by-field against the FROZEN expected.json, and adds
// storage-side + notification-block + invariant checks the builder test omits.
// Usage: node p2-golden.mjs <repoRoot>
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.argv[2];
const { ManagedLedger, replayScenarioMerged } = await import(pathToFileURL(join(ROOT, 'src/commands/managed-job.ts')).href);
const { replayScenario } = await import(pathToFileURL(join(ROOT, 'src/core/managed-job.ts')).href);
const events = JSON.parse(readFileSync(join(ROOT, 'docs/engineering/plans/PF-ROUTING-02B0/events.json'), 'utf8'));
const expected = JSON.parse(readFileSync(join(ROOT, 'docs/engineering/plans/PF-ROUTING-02B0/expected.json'), 'utf8'));

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} :: ${JSON.stringify(detail)}`); }
}
const dir = mkdtempSync(join(tmpdir(), 'pf-aud-02b3-golden-'));
const toRows = (sc) => sc.events.map((e) => ({
  seq: e.seq, eventId: e.eventId, ts: e.ts, type: e.type,
  ...(e.attempt !== undefined ? { attempt: e.attempt } : {}),
  ...(e.txId !== undefined ? { txId: e.txId } : {}),
  runId: sc.runId, data: e.data ?? {},
}));

try {
  for (const sc of events.scenarios) {
    const exp = expected.scenarios[sc.id];
    const ledger = new ManagedLedger(join(dir, sc.id), String(events.sharedContext.projectKey));
    const { reducer, observed } = replayScenarioMerged(ledger, toRows(sc));
    const p = reducer.project();
    check(`${sc.id} finalRunState`, String(p.state) === exp.finalRunState, { got: String(p.state), want: exp.finalRunState });
    for (const [k, want] of Object.entries(exp.counts)) {
      const got = (k === 'outboxDeliveries' || k === 'acks' || k === 'duplicateEventsIgnored') ? observed[k] : p.counts[k];
      check(`${sc.id} counts.${k}`, got === want, { got, want });
    }
    for (const [k, want] of Object.entries(exp.delivery)) {
      check(`${sc.id} delivery.${k}`, p.delivery[k] === want, { got: p.delivery[k], want });
    }
    // --- storage-side independence (not the fixture-row counters) ---
    const records = ledger.sender().records();
    const storageDeliveries = records.reduce((n, r) => n + r.deliveries.length, 0);
    check(`${sc.id} STORAGE outboxDeliveries`, storageDeliveries === exp.counts.outboxDeliveries, { storageDeliveries, want: exp.counts.outboxDeliveries });
    const ackRows = ledger.journal.readAckLines();
    check(`${sc.id} STORAGE acks (incl duplicate no-ops)`, ackRows.length === exp.counts.acks, { ackRows: ackRows.length, want: exp.counts.acks });
    // --- notification block (builder test does not compare it) ---
    if (exp.notification !== undefined) {
      const rec = records.find((r) => r.notificationEventId === exp.notification.eventId);
      check(`${sc.id} notification.eventId in outbox`, rec !== undefined, { want: exp.notification.eventId, have: records.map((r) => r.notificationEventId) });
      check(`${sc.id} notification.txId binding`, rec?.txId === exp.notification.txId, { got: rec?.txId, want: exp.notification.txId });
      const rows = ledger.runEvents(sc.runId);
      const term = rows.filter((r) => r.type === 'terminal_recorded');
      const enq = rows.filter((r) => r.type === 'notification_enqueued');
      check(`${sc.id} I8 atomic pair shares txId`, term.length === 1 && enq.length === 1 && term[0].txId === enq[0].txId && term[0].txId === exp.notification.txId, { term: term.map((r) => r.txId), enq: enq.map((r) => r.txId) });
      check(`${sc.id} I4 terminal_recorded <= 1`, term.length <= 1, term.length);
    }
    // --- I1: one attempt_started per attempt, launches == attempts ---
    const rows = ledger.runEvents(sc.runId);
    const starts = rows.filter((r) => r.type === 'attempt_started');
    check(`${sc.id} I1 launches==attempts==attempt_started rows`, p.counts.launches === p.counts.attempts && starts.length === p.counts.launches, { launches: p.counts.launches, attempts: p.counts.attempts, starts: starts.length });
    check(`${sc.id} I2 extensionsUsed<=1`, p.counts.extensionsUsed <= 1, p.counts.extensionsUsed);
  }

  // --- I6 journal-level idempotent append (independent of fixture counters) ---
  {
    const ledger = new ManagedLedger(dir, 'pk-idem');
    ledger.commitState('RUN-I', 'TX-I1', [{ eventId: 'EV-I1', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', runId: 'RUN-I', data: {} }]);
    const before = ledger.journal.readEvents().length;
    const vBefore = ledger.runVersion('RUN-I');
    ledger.appendEvents('RUN-I', [{ eventId: 'EV-I1', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', runId: 'RUN-I', data: {} }]);
    check('I6 duplicate append writes no row, version unchanged', ledger.journal.readEvents().length === before && ledger.runVersion('RUN-I') === vBefore, { before, after: ledger.journal.readEvents().length });
  }

  // --- tieSwap: REAL seq rotation at the same instant, through BOTH entrypoints ---
  {
    const sc = events.scenarios.find((s) => s.id === 'S4');
    const base = toRows(sc);
    const exit = base.find((e) => e.type === 'process_exit');
    const instant = base.filter((e) => e.ts === exit.ts);
    const seqs = instant.map((e) => e.seq);
    const rotated = [...seqs.slice(1), seqs[0]];
    const swapped = base.map((e) => { const i = instant.indexOf(e); return i === -1 ? e : { ...e, seq: rotated[i] }; });
    check('tieSwap actually reorders the instant', JSON.stringify(instant.map((e) => e.seq)) !== JSON.stringify(swapped.filter((e) => e.ts === exit.ts).map((e) => e.seq)), { seqs, rotated });
    const ctx = { runId: sc.runId, taskId: String(events.sharedContext.taskId), projectKey: String(events.sharedContext.projectKey), minutes: 30, extensionMinutes: 15, setupSha: 'syn-setup' };
    const plain = (p) => JSON.stringify({ state: p.state, counts: p.counts, delivery: p.delivery, decisions: p.decisions.map((d) => ({ key: d.key, result: d.result })), notifications: p.notifications.map((n) => ({ eventId: n.eventId, kind: n.kind, state: n.state })) });
    const a = plain(replayScenario(base, ctx));
    const b = plain(replayScenario(swapped, ctx));
    check('tieSwap B1 replay identical', a === b, { a: a.slice(0, 200), b: b.slice(0, 200) });
    check('tieSwap decision superseded_by_exit', JSON.parse(a).decisions.some((d) => d.result === 'superseded_by_exit'), JSON.parse(a).decisions);
    // merged stack (the actual CLI wiring) under the swap
    const l1 = new ManagedLedger(dir, 'pk-tie-1');
    const l2 = new ManagedLedger(dir, 'pk-tie-2');
    const m1 = replayScenarioMerged(l1, base);
    const m2 = replayScenarioMerged(l2, swapped);
    check('tieSwap MERGED stack identical projection', plain(m1.reducer.project()) === plain(m2.reducer.project()), {});
    const d1 = l1.sender().records().reduce((n, r) => n + r.deliveries.length, 0);
    const d2 = l2.sender().records().reduce((n, r) => n + r.deliveries.length, 0);
    check('tieSwap MERGED storage deliveries identical', d1 === d2 && d1 === expected.scenarios.S4.counts.outboxDeliveries, { d1, d2 });
  }

  // --- ackLoss (S10): drop the ACK rows → still pending; re-ACK same id → no new terminal ---
  {
    const sc = events.scenarios.find((s) => s.id === 'S10');
    const rowsNoAck = toRows(sc).filter((r) => r.type !== 'notification_acked');
    const ledger = new ManagedLedger(dir, 'pk-ackloss');
    const { reducer } = replayScenarioMerged(ledger, rowsNoAck);
    const p = reducer.project();
    const rec = ledger.sender().records().find((r) => r.notificationEventId === expected.scenarios.S10.notification.eventId);
    check('ackLoss record keeps deliveries, no effective ack', rec.deliveries.length === 2 && ledger.journal.readAckLines().filter((l) => !l.duplicate).length === 0, { deliveries: rec.deliveries.length });
    check('ackLoss outbox still pending', ledger.sender().listPending().some((r) => r.notificationEventId === rec.notificationEventId), ledger.sender().listPending().map((r) => r.notificationEventId));
    const res = ledger.sender().submitAck({ notificationEventId: rec.notificationEventId, now: '2026-01-05T00:52:00Z' });
    const p2 = ledger.reducerFor(sc.runId).project();
    check('ackLoss re-ACK acked, terminal still 1, launches unchanged', res.status === 'acked' && p2.counts.terminalNotifications === 1 && p2.counts.launches === p.counts.launches, { res, c: p2.counts });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`SUMMARY pass=${pass} fail=${fail}`);
process.exit(fail > 0 ? 1 : 0);
