/**
 * PF-ROUTING-02B3 · DSH completion-notification transport (contract §5/§6).
 *
 * Fail-closed bridge between the managed-job outbox (PF-ROUTING-02B2
 * `NotificationSender`) and a *named* receiver endpoint. Contract §6 records
 * that no DSH receiver owner or entry point was ever named for this package,
 * and plan-56 states "真实接收端不可用只阻塞 B3" — so `probeReceiver()` must
 * report unavailable unless the operator explicitly points this process at a
 * receiver command, and the command layer then records M3 as BLOCKED instead
 * of pretending notifications were sent. A fake in-process sink is never
 * allowed to substitute for a real receiver (red line).
 *
 * A nominated receiver is any local command following the wire contract:
 *   stdin  = one JSON message {notificationEventId, projectKey, payload, ...}
 *   stdout = one JSON line   {notificationEventId, receivedAt?}  (the ACK)
 * This is the protocol peer from B2 — useful for reconnect/redelivery
 * regression tests, and explicitly *not* presented as the real DSH host.
 *
 * No timers, no polling loop, no network: `activePolls` is 0 by construction
 * (delivery happens only on an event commit or an explicit operator call),
 * which is what M3's "中层主动轮询数为 0" meter reads.
 */

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { NotificationSender } from './job-notifications.ts';
import type { OutboxRecord } from './job-journal.ts';

export const DSH_RECEIVER_ENV = 'FLOW_DSH_RECEIVER_CMD';

/** Ports 8787/8812 are forbidden by the task red lines; this module never opens sockets. */
export const FORBIDDEN_HOST_PORTS = [8787, 8812] as const;

export interface ReceiverNomination {
  /** 'command' = local stdin/stdout wire peer; there is no other receiver kind yet. */
  kind: 'command';
  command: string;
  /** Where the nomination came from, for honest evidence trails. */
  via: '--receiver-cmd' | 'env:FLOW_DSH_RECEIVER_CMD';
}

export interface ProbeResult {
  available: boolean;
  label: string;
  reason: string;
  via: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Resolve the nomination: explicit flag wins, then the env var, then nothing. */
export function resolveNomination(explicit: string | undefined, env: NodeJS.ProcessEnv = process.env): ReceiverNomination | null {
  const fromFlag = typeof explicit === 'string' ? explicit.trim() : '';
  if (fromFlag !== '') return { kind: 'command', command: fromFlag, via: '--receiver-cmd' };
  const fromEnv = typeof env[DSH_RECEIVER_ENV] === 'string' ? (env[DSH_RECEIVER_ENV] as string).trim() : '';
  if (fromEnv !== '') return { kind: 'command', command: fromEnv, via: 'env:FLOW_DSH_RECEIVER_CMD' };
  return null;
}

/**
 * Availability probe. This is deliberately conservative: without a named
 * receiver there is nothing to prove, so the only honest answer is
 * "unavailable" (M3 → BLOCKED). The probe starts no process and touches no
 * port; it only inspects the nomination.
 */
export function probeReceiver(nomination: ReceiverNomination | null): ProbeResult {
  if (nomination === null) {
    return {
      available: false,
      label: 'unnamed',
      reason:
        'No DSH receiver was named for this package (contract §6 owner unconfirmed; ports 8787/8812 forbidden by red lines). Notification closure stays BLOCKED; the outbox keeps the record pending.',
      via: 'none',
    };
  }
  return {
    available: true,
    label: `command:${nomination.command.slice(0, 120)}`,
    reason: 'Protocol-level command receiver nominated by the operator; it is a wire peer, not the real DSH host.',
    via: nomination.via,
  };
}

export interface DeliverResult {
  status: 'delivered' | 'acked' | 'blocked' | 'failed';
  notificationEventId: string;
  detail: string;
  ackReceivedAt?: string;
}

/**
 * Drive the outbox records that the journal committed atomically with the
 * terminal state. Reconnect/redelivery reuses the SAME notification eventId
 * (contract §5 I5); a blocked probe records nothing in the receiver log and
 * never touches the run projection.
 */
export class DshNotifyTransport {
  /** Meter for "middle-layer polling": this class starts no timers, so it stays 0. */
  activePolls = 0;
  private readonly nomination: ReceiverNomination | null;
  private readonly logDir: string;

  constructor(ledgerRoot: string, projectKey: string, nomination: ReceiverNomination | null) {
    this.nomination = nomination;
    this.logDir = join(ledgerRoot, 'projects', projectKey, 'dsh-transport');
  }

  probe(): ProbeResult {
    return probeReceiver(this.nomination);
  }

  /** Sender-side transcript (one JSON line per delivery attempt or block). */
  private appendLog(record: Record<string, unknown>): void {
    mkdirSync(this.logDir, { recursive: true });
    appendFileSync(join(this.logDir, 'deliveries.jsonl'), `${JSON.stringify(record)}\n`, 'utf8');
  }

  readLog(): Array<Record<string, unknown>> {
    const file = join(this.logDir, 'deliveries.jsonl');
    if (!existsSync(file)) return [];
    const lines: Array<Record<string, unknown>> = [];
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line.trim() === '') continue;
      try {
        const parsed: unknown = JSON.parse(line);
        if (isRecord(parsed)) lines.push(parsed);
      } catch {
        // torn tail tolerated
      }
    }
    return lines;
  }

  /**
   * Deliver one record (first send or redelivery — the sender already keeps
   * the same eventId) and, when the wire peer answers, submit the ACK.
   */
  deliver(sender: NotificationSender, record: OutboxRecord, options: { now: string }): DeliverResult {
    const probe = this.probe();
    if (!probe.available) {
      this.appendLog({ at: options.now, notificationEventId: record.notificationEventId, status: 'blocked', reason: probe.reason });
      return { status: 'blocked', notificationEventId: record.notificationEventId, detail: probe.reason };
    }
    const nomination = this.nomination as ReceiverNomination;
    const message = {
      notificationEventId: record.notificationEventId,
      projectKey: record.projectKey,
      runId: record.runId,
      taskId: record.taskId,
      kind: record.kind,
      payload: record.payload,
      deliveredAt: options.now,
    };
    const started = sender.deliver(record.notificationEventId, { now: options.now, receiver: nomination.command });
    this.appendLog({ at: options.now, notificationEventId: record.notificationEventId, status: 'in_flight', via: nomination.via, deliveries: started.deliveries.length });
    const run = spawnSync('/bin/sh', ['-c', nomination.command], {
      input: JSON.stringify(message),
      encoding: 'utf8',
      timeout: 15_000,
    });
    if (run.status !== 0) {
      const detail = (run.stderr ?? run.stdout ?? '').trim().slice(0, 400) || `receiver exited ${String(run.status)}`;
      this.appendLog({ at: options.now, notificationEventId: record.notificationEventId, status: 'failed', detail });
      return { status: 'failed', notificationEventId: record.notificationEventId, detail: `receiver failed: ${detail}` };
    }
    let ack: { notificationEventId?: unknown; receivedAt?: unknown } | null = null;
    for (const line of (run.stdout ?? '').split('\n').reverse()) {
      if (line.trim() === '') continue;
      try {
        const parsed: unknown = JSON.parse(line);
        if (isRecord(parsed)) {
          ack = parsed as { notificationEventId?: unknown; receivedAt?: unknown };
          break;
        }
      } catch {
        // scan for the last JSON line
      }
    }
    if (ack === null || ack.notificationEventId !== record.notificationEventId) {
      this.appendLog({ at: options.now, notificationEventId: record.notificationEventId, status: 'failed', detail: 'receiver returned no matching ACK' });
      return { status: 'failed', notificationEventId: record.notificationEventId, detail: 'receiver returned no ACK for the same eventId; record stays in_flight for redelivery.' };
    }
    const receivedAt = typeof ack.receivedAt === 'string' ? ack.receivedAt : options.now;
    const result = sender.submitAck({ notificationEventId: record.notificationEventId, receivedAt, now: options.now });
    this.appendLog({ at: options.now, notificationEventId: record.notificationEventId, status: result.status, receivedAt });
    return {
      status: result.status === 'acked' ? 'acked' : 'delivered',
      notificationEventId: record.notificationEventId,
      detail: result.status,
      ackReceivedAt: receivedAt,
    };
  }

  /**
   * Reconnect path: rescan the pending outbox (the "cursor" is exactly the
   * set of un-acked records) and re-deliver each under its SAME eventId.
   * Idempotent by (projectKey, eventId); a receiver that already saw the id
   * dedups on its side. Never reruns a task, never enqueues a new terminal
   * notification.
   */
  rescan(sender: NotificationSender, options: { now: string }): DeliverResult[] {
    const results: DeliverResult[] = [];
    for (const record of sender.listPending()) results.push(this.deliver(sender, record, options));
    return results;
  }
}

/** Persist a receiver-side cursor for tests/ops (never used to fake delivery). */
export function writeTransportCursor(dir: string, value: Record<string, unknown>): void {
  mkdirSync(dirname(dir), { recursive: true });
  writeFileSync(dir, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}
