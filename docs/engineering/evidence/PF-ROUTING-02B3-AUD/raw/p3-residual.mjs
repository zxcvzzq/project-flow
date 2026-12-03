// PF-ROUTING-02B3-AUD · residual-close probe (A6: P2-2 / P3-2 / P3-3).
// Auditor-owned assertions against the real wiring API. Usage: node p3-residual.mjs <repoRoot>
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.argv[2];
const { ManagedLedger } = await import(pathToFileURL(join(ROOT, 'src/commands/managed-job.ts')).href);
const { JobJournal } = await import(pathToFileURL(join(ROOT, 'src/core/job-journal.ts')).href);
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} :: ${JSON.stringify(detail)}`); }
}
const dir = mkdtempSync(join(tmpdir(), 'pf-aud-02b3-residual-'));
try {
  // ---- P2-2: pure observations never advance the CAS version; one readable version ----
  {
    const ledger = new ManagedLedger(join(dir, 'p22'), 'pk-p22');
    ledger.commitState('RUN-V', 'TX-V1', [{ eventId: 'EV-V1', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', data: {} }]);
    check('P2-2 accept bumps to 1', ledger.runVersion('RUN-V') === 1, ledger.runVersion('RUN-V'));
    ledger.commitState('RUN-V', 'TX-V2', [{ eventId: 'EV-V2', ts: '2026-01-05T00:00:01Z', type: 'attempt_started', attempt: 1, data: { pid: 1 } }]);
    check('P2-2 attempt_started bumps to 2', ledger.runVersion('RUN-V') === 2, ledger.runVersion('RUN-V'));
    ledger.appendEvents('RUN-V', [
      { eventId: 'EV-V3', ts: '2026-01-05T00:00:02Z', type: 'attempt_process_observed', attempt: 1, data: { alive: true } },
      { eventId: 'EV-V4', ts: '2026-01-05T00:00:03Z', type: 'progress_reported', attempt: 1, data: { progressSeq: 1, kind: 'test_phase' } },
    ]);
    check('P2-2 observations keep version 2', ledger.runVersion('RUN-V') === 2, ledger.runVersion('RUN-V'));
    const rows = ledger.runEvents('RUN-V');
    const obs = rows.filter((r) => r.type === 'attempt_process_observed' || r.type === 'progress_reported');
    check('P2-2 observation rows version-neutral (null/null)', obs.every((r) => r.stateVersionBefore === null && r.stateVersionAfter === null), obs.map((r) => [r.stateVersionBefore, r.stateVersionAfter]));
    const maxV = Math.max(...rows.map((r) => (typeof r.stateVersionAfter === 'number' ? r.stateVersionAfter : 0)));
    check('P2-2 event-derived max version IS the only version', maxV === ledger.runVersion('RUN-V'), { maxV });
    // non-bump lifecycle events (revoke/reap/freeze/deadline) also version-neutral
    ledger.appendEvents('RUN-V', [
      { eventId: 'EV-V5', ts: '2026-01-05T00:01:00Z', type: 'deadline_soft', attempt: 1, data: {} },
      { eventId: 'EV-V6', ts: '2026-01-05T00:01:01Z', type: 'write_token_revoked', attempt: 1, data: {} },
    ]);
    check('P2-2 deadline/revoke append keeps version', ledger.runVersion('RUN-V') === 2, ledger.runVersion('RUN-V'));
  }

  // ---- P3-2: fsync sweep on every mutating call + crash-marker repair ----
  {
    const ledger = new ManagedLedger(join(dir, 'p32'), 'pk-p32');
    check('P3-2 fsyncCount starts 0', ledger.fsyncCount === 0, ledger.fsyncCount);
    ledger.commitState('RUN-F', 'TX-F1', [{ eventId: 'EV-F1', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', data: {} }]);
    const n1 = ledger.fsyncCount;
    check('P3-2 commitState sweeps fsync > 0', n1 > 0, n1);
    ledger.appendEvents('RUN-F', [{ eventId: 'EV-F2', ts: '2026-01-05T00:00:01Z', type: 'plan_frozen', data: { chain: ['x'], minutes: 30, extensionMinutes: 15 } }]);
    check('P3-2 appendEvents sweeps again', ledger.fsyncCount > n1, { n1, n2: ledger.fsyncCount });
    const n2 = ledger.fsyncCount;
    ledger.recoverJournal();
    check('P3-2 recoverJournal sweeps again', ledger.fsyncCount > n2, { n2, n3: ledger.fsyncCount });
    // crash exactly after the commit point: rows durable, outbox missing → rebuild exactly once
    const crashDir = join(dir, 'p32-crash');
    const journal = JobJournal.open(crashDir, 'pk-crash');
    journal.init();
    let threw = false;
    try {
      journal.commitTransition({
        runId: 'RUN-C', expectedStateVersion: 0, txId: 'TX-C', crashAfter: 'committed',
        events: [
          { eventId: 'EV-C1', ts: '2026-01-05T00:00:00Z', runId: 'RUN-C', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
          { eventId: 'EV-C2', ts: '2026-01-05T00:00:00Z', runId: 'RUN-C', type: 'notification_enqueued', payload: { notificationEventId: 'EV-C-N' } },
        ],
        notification: { rowEventId: 'EV-C2', notificationEventId: 'EV-C-N', ts: '2026-01-05T00:00:00Z', kind: 'terminal', payload: { notificationEventId: 'EV-C-N' } },
      });
    } catch (e) { threw = /Simulated crash/.test(String(e.message)); }
    check('P3-2 crashAfter:committed injects at the commit point', threw, threw);
    const healed = new ManagedLedger(crashDir, 'pk-crash');
    healed.recoverJournal();
    check('P3-2 repair rebuilds outbox exactly once', healed.outboxRecords().length === 1, healed.outboxRecords().length);
    check('P3-2 repair sweep fsynced', healed.fsyncCount > 0, healed.fsyncCount);
    healed.recoverJournal();
    check('P3-2 second repair does not duplicate outbox', healed.outboxRecords().length === 1, healed.outboxRecords().length);
  }

  // ---- P3-3: rowEventId wiring semantics + negative zero-write ----
  {
    const ledger = new ManagedLedger(join(dir, 'p33'), 'pk-p33');
    ledger.commitState('RUN-R', 'TX-ACCEPT', [{ eventId: 'EV-R1', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', data: {} }]);
    ledger.commitState('RUN-R', 'TX-R', [
      { eventId: 'EV-R2', ts: '2026-01-05T00:01:00Z', type: 'terminal_recorded', txId: 'TX-R', data: { finalState: 'cancelled' } },
      { eventId: 'EV-R3', ts: '2026-01-05T00:01:00Z', type: 'notification_enqueued', txId: 'TX-R', data: { notificationEventId: 'EV-R-N', kind: 'terminal' } },
    ]);
    const rec = ledger.outboxRecords().find((r) => r.notificationEventId === 'EV-R-N');
    check('P3-3 outbox record bound to terminal tx', rec !== undefined && rec.txId === 'TX-R', rec);
    const enq = ledger.runEvents('RUN-R').filter((e) => e.type === 'notification_enqueued');
    check('P3-3 rowEventId names the enqueued row of the same tx', enq.length === 1 && enq[0].eventId === 'EV-R3' && enq[0].txId === 'TX-R', enq.map((e) => e.eventId));
    // negative: enqueued without notificationEventId → refuse, ZERO writes
    const evFile = join(dir, 'p33', 'projects', 'pk-p33', 'events.jsonl');
    const before = readFileSync(evFile, 'utf8');
    const outboxBefore = ledger.outboxRecords().length;
    let refused = false;
    try {
      ledger.commitState('RUN-R2', 'TX-BAD', [
        { eventId: 'EV-BAD1', ts: '2026-01-05T00:00:00Z', type: 'terminal_recorded', txId: 'TX-BAD', data: { finalState: 'cancelled' } },
        { eventId: 'EV-BAD2', ts: '2026-01-05T00:00:00Z', type: 'notification_enqueued', txId: 'TX-BAD', data: {} },
      ]);
    } catch (e) { refused = /notificationEventId/.test(String(e.message)); }
    check('P3-3 missing notificationEventId refused', refused, refused);
    check('P3-3 refusal is zero-write (events bytes + outbox unchanged)', readFileSync(evFile, 'utf8') === before && ledger.outboxRecords().length === outboxBefore, { bytesEqual: readFileSync(evFile, 'utf8') === before });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`SUMMARY pass=${pass} fail=${fail}`);
process.exit(fail > 0 ? 1 : 0);
