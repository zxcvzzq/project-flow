/**
 * Notification delivery + ACK protocol (PF-ROUTING-02B2, contract §2/§5).
 *
 * The sender drives the outbox records that JobJournal committed atomically
 * with the terminal state: `pending → in_flight → acked`, with redelivery
 * keeping the same notification eventId (reconnect/rescan) and duplicate
 * ACKs recorded as no-ops. ACK and redelivery never advance the run's
 * stateVersion and never spawn attempts — they only touch the notification
 * record and the append-only `acks.jsonl`.
 *
 * The receiver half models an independent receiving process: dedup by
 * eventId in its own state directory. It is a protocol peer for tests only;
 * it does not stand in for the real DSH subscription (that closure lives in
 * PF-ROUTING-02B3 and stays unverified here).
 */

import { JournalError, type AckLine, type JobJournal, type OutboxRecord } from './job-journal.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireId(id: string): string {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new JournalError('invalid_input', 'notificationEventId must be a non-empty string.', 'Pass the id from the outbox record.');
  }
  return id.trim();
}

export class NotificationSender {
  private readonly journal: JobJournal;

  constructor(journal: JobJournal) {
    this.journal = journal;
  }

  /** Every notification the sender still owes an ACK for (pending or in_flight). */
  listPending(): OutboxRecord[] {
    return this.journal
      .readOutboxRecords()
      .filter((r) => r.status === 'pending' || r.status === 'in_flight')
      .sort((a, b) => a.notificationEventId.localeCompare(b.notificationEventId));
  }

  /** All known records: live outbox entries plus finalized (acked) snapshots. */
  records(): OutboxRecord[] {
    const out: OutboxRecord[] = [...this.journal.readOutboxRecords()];
    for (const line of this.journal.readAckLines()) {
      if (!line.duplicate && line.record !== undefined && !out.some((r) => r.notificationEventId === line.notificationEventId)) {
        out.push(line.record);
      }
    }
    return out.sort((a, b) => a.notificationEventId.localeCompare(b.notificationEventId));
  }

  notificationRecord(notificationEventId: string): OutboxRecord | null {
    return this.records().find((r) => r.notificationEventId === notificationEventId) ?? null;
  }

  /**
   * Deliver (or, after a reconnect, re-deliver) the same notification eventId.
   * `outboxDeliveries` counts every call including redeliveries; the terminal
   * record and the attempt set are untouched by construction (no journal CAS).
   */
  deliver(
    notificationEventId: string,
    options: { now: string; receivedAt?: string; ackReturned?: boolean; receiver?: string },
  ): OutboxRecord {
    const id = requireId(notificationEventId);
    return this.journal.exclusive(() => {
      const record = this.journal.readOutboxRecords().find((r) => r.notificationEventId === id);
      if (record === undefined) {
        throw new JournalError(
          'unknown_notification',
          `No pending outbox record for ${id}; refusing to invent a delivery.`,
          'List pending notifications first; delivery follows a committed terminal tx.',
        );
      }
      record.deliveries.push({
        seq: record.deliveries.length + 1,
        deliveredAt: options.now,
        ackReturned: options.ackReturned !== false,
      });
      record.status = 'in_flight';
      record.sentAt = record.sentAt ?? options.now;
      if (options.receivedAt !== undefined) record.receivedAt = options.receivedAt;
      if (options.receiver !== undefined) record.payload = { ...record.payload, lastReceiver: options.receiver };
      this.journal.writeOutboxRecord(record);
      return record;
    });
  }

  /**
   * Record an ACK. The first effective ACK advances pending/in_flight → acked
   * and leaves the outbox; any later ACK for the same eventId is a recorded
   * no-op. Neither path touches the run projection or stateVersion.
   */
  submitAck(input: { notificationEventId: string; projectKey?: string; receivedAt?: string; now: string }): {
    status: 'acked' | 'duplicate';
  } {
    const id = requireId(input.notificationEventId);
    return this.journal.exclusive(() => {
      const ackLines = this.journal.readAckLines();
      if (ackLines.some((l) => !l.duplicate && l.notificationEventId === id)) {
        const duplicateLine: AckLine = {
          notificationEventId: id,
          projectKey: input.projectKey ?? this.journal.projectKey,
          runId: null,
          txId: null,
          receivedAt: input.receivedAt ?? null,
          ackedAt: input.now,
          duplicate: true,
        };
        this.journal.appendAckLine(duplicateLine);
        return { status: 'duplicate' as const };
      }
      const record = this.journal.readOutboxRecords().find((r) => r.notificationEventId === id);
      if (record !== undefined) {
        record.status = 'acked';
        if (input.receivedAt !== undefined) record.receivedAt = input.receivedAt;
        record.ackedAt = input.now;
        const line: AckLine = {
          notificationEventId: id,
          projectKey: record.projectKey,
          runId: record.runId,
          txId: record.txId,
          receivedAt: record.receivedAt,
          ackedAt: record.ackedAt,
          duplicate: false,
          record,
        };
        this.journal.appendAckLine(line);
        this.journal.removeOutboxRecord(id);
        return { status: 'acked' as const };
      }
      // Outbox file missing but the notification event is committed → the ack
      // still finalizes the record (rebuild from the event, then close it out).
      const enqueued = this.journal
        .readEvents()
        .find((e) => e.type === 'notification_enqueued' && e.payload !== null && e.payload.notificationEventId === id);
      if (enqueued === undefined) {
        throw new JournalError(
          'unknown_notification',
          `No committed notification ${id} exists in this partition; refusing the ack.`,
          'Acks only reference notifications that share (projectKey, eventId).',
        );
      }
      const rebuilt: OutboxRecord = {
        notificationEventId: id,
        projectKey: this.journal.projectKey,
        runId: enqueued.runId,
        taskId: enqueued.taskId,
        txId: enqueued.txId ?? '',
        kind: enqueued.payload?.kind === 'intervention' ? 'intervention' : 'terminal',
        status: 'acked',
        payload: (enqueued.payload as Record<string, unknown>) ?? {},
        enqueuedAt: enqueued.ts,
        sentAt: null,
        receivedAt: input.receivedAt ?? null,
        ackedAt: input.now,
        deliveries: [],
      };
      const line: AckLine = {
        notificationEventId: id,
        projectKey: rebuilt.projectKey,
        runId: rebuilt.runId,
        txId: rebuilt.txId,
        receivedAt: rebuilt.receivedAt,
        ackedAt: input.now,
        duplicate: false,
        record: rebuilt,
      };
      this.journal.appendAckLine(line);
      return { status: 'acked' as const };
    });
  }
}

export interface ReceiverMessage {
  notificationEventId: string;
  projectKey?: string;
  payload?: Record<string, unknown>;
  deliveredAt?: string;
}

/**
 * Receiver-side dedup (contract §5: receiver ACKs only after eventId dedup).
 * State lives in its own directory so an independent process can run it.
 */
export class NotificationReceiver {
  private readonly dir: string;

  constructor(dir: string) {
    if (typeof dir !== 'string' || dir.trim() === '') {
      throw new JournalError('invalid_input', 'Receiver state directory must be non-empty.', 'Pass a dedicated receiver directory.');
    }
    this.dir = dir;
    mkdirSync(this.dir, { recursive: true });
  }

  private seenFile(): string {
    return join(this.dir, 'seen.json');
  }

  private logFile(): string {
    return join(this.dir, 'processed.jsonl');
  }

  private readSeen(): string[] {
    try {
      const parsed: unknown = JSON.parse(readFileSync(this.seenFile(), 'utf8'));
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  /** Process one delivery; the same eventId never produces a second effect. */
  process(message: ReceiverMessage, options: { now: string }): {
    status: 'processed' | 'deduped';
    ack: { notificationEventId: string; projectKey: string | null; receivedAt: string } | null;
  } {
    const id = requireId(message.notificationEventId);
    const seen = this.readSeen();
    if (seen.includes(id)) {
      appendFileSync(this.logFile(), `${JSON.stringify({ eventId: id, processed: false, dedup: true, receivedAt: options.now })}\n`, 'utf8');
      return { status: 'deduped', ack: null };
    }
    seen.push(id);
    mkdirSync(dirname(this.seenFile()), { recursive: true });
    writeFileSync(this.seenFile(), `${JSON.stringify(seen, null, 2)}\n`, 'utf8');
    appendFileSync(this.logFile(), `${JSON.stringify({ eventId: id, processed: true, receivedAt: options.now })}\n`, 'utf8');
    return {
      status: 'processed',
      ack: { notificationEventId: id, projectKey: message.projectKey ?? null, receivedAt: options.now },
    };
  }

  processedLog(): Array<{ eventId: string; processed: boolean; receivedAt?: string }> {
    if (!existsSync(this.logFile())) return [];
    const lines: Array<{ eventId: string; processed: boolean; receivedAt?: string }> = [];
    for (const line of readFileSync(this.logFile(), 'utf8').split('\n')) {
      if (line.trim() === '') continue;
      try {
        const parsed: unknown = JSON.parse(line);
        if (isRecord(parsed) && typeof parsed.eventId === 'string') {
          lines.push({ eventId: parsed.eventId, processed: parsed.processed === true, receivedAt: typeof parsed.receivedAt === 'string' ? parsed.receivedAt : undefined });
        }
      } catch {
        // Torn tail tolerated.
      }
    }
    return lines;
  }

  /** State fingerprint for before/after isolation checks. */
  digest(): string {
    return sha256Hex(JSON.stringify(this.readSeen()) + '\0' + (existsSync(this.logFile()) ? readFileSync(this.logFile(), 'utf8') : ''));
  }
}
