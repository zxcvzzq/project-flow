/** Observational projection only: never launches, terminates, reroutes or delivers anything. */
import { createHash } from 'node:crypto';
import type { JournalEvent } from './job-journal.ts';

export const SUSPECTED_IDLE_MS = 30 * 60_000;
export const NOTICE_IDLE_MS = 60 * 60_000;
const observationTypes = new Set(['attempt_checkpoint', 'attempt_observed_stop', 'attempt_idle_notice']);
export function isObservationOnly(type: string): boolean {
  return observationTypes.has(type);
}

type Fact = { at: string; eventId: string };
type Outcome = 'exited' | 'quota' | 'auth' | 'timeout' | 'crash' | 'policy' | 'cancelled' | 'succeeded' | 'needs_assignment';
export interface AttemptObservation {
  attempt: number;
  source: 'managed_journal';
  queued: Fact | null;
  started: Fact | null;
  activity: Fact | null;
  processObserved: Fact | null;
  checkpoints: Array<Fact & { findingId: string; digestRef: string }>;
  finished: (Fact & { outcome: Outcome; evidenceRef?: string }) | null;
  suspectedIdle: boolean;
  idleSinceMs: number | null;
  notice: { eventId: string; state: 'due' | 'recorded' } | null;
}

const recognizedOutcomes = new Set<unknown>(['quota', 'auth', 'timeout', 'crash', 'policy', 'cancelled']);
const terminalOutcomes: Record<string, Outcome> = {
  stopped_auth: 'auth', cancelled: 'cancelled', succeeded: 'succeeded', needs_assignment: 'needs_assignment',
};
export function idleNoticeId(projectKey: string, runId: string, attempt: number): string {
  return 'attempt-idle-' + createHash('sha256').update(JSON.stringify([projectKey, runId, attempt])).digest('hex');
}

export function projectAttemptObservations(events: readonly JournalEvent[], nowMs: number): AttemptObservation[] {
  const rows = new Map<number, AttemptObservation>();
  const seen = new Set<string>();
  const recorded = new Set<number>();
  const revoked = new Set<number>();
  const hardDeadline = new Set<number>();
  let queued: Fact | null = null;
  let latestAttempt: number | null = null;
  const row = (attempt: number) => {
    let r = rows.get(attempt);
    if (r === undefined) {
      r = { attempt, source: 'managed_journal', queued: attempt === 1 ? queued : null, started: null, activity: null, processObserved: null,
        checkpoints: [], finished: null, suspectedIdle: false, idleSinceMs: null, notice: null };
      rows.set(attempt, r);
    }
    return r;
  };
  for (const e of events) {
    if (seen.has(e.eventId) || !Number.isFinite(Date.parse(e.ts)) || Date.parse(e.ts) > nowMs) continue;
    seen.add(e.eventId);
    const fact = { at: e.ts, eventId: e.eventId };
    if (e.type === 'job_submitted' && queued === null) { queued = fact; row(1).queued = fact; continue; }
    if (e.type === 'handoff_planned' && latestAttempt !== null) { row(latestAttempt + 1).queued ??= fact; continue; }
    const n: number | null = e.attempt ?? (e.type === 'terminal_recorded' ? latestAttempt : null);
    if (n === null || !Number.isSafeInteger(n) || n < 1) continue;
    if (e.type === 'attempt_started') {
      row(n).started ??= fact;
      latestAttempt = n;
      continue;
    }
    const r = rows.get(n);
    if (r === undefined || r.started === null || Date.parse(e.ts) < Date.parse(r.started.at)) continue;
    const payload = e.payload ?? {};
    if (e.type === 'attempt_idle_notice' && e.eventId === idleNoticeId(e.projectKey, e.runId, n)) {
      recorded.add(n);
      continue;
    }
    if (e.type === 'terminal_recorded' && typeof payload.finalState === 'string') {
      const terminal = Object.hasOwn(terminalOutcomes, payload.finalState) ? terminalOutcomes[payload.finalState] : undefined;
      if (terminal !== undefined && (r.finished === null || r.finished.outcome === 'exited')) r.finished = { ...fact, outcome: terminal };
      continue;
    }
    if (e.type === 'attempt_observed_stop' && recognizedOutcomes.has(payload.reason)) {
      const outcome = payload.reason as Outcome;
      if (outcome === 'policy' && (typeof e.digestRef !== 'string' || !/^[a-f0-9]{64}$/.test(e.digestRef))) continue;
      if (r.finished !== null && r.finished.outcome !== 'exited' && outcome !== 'policy') continue;
      r.finished = { ...fact, outcome, ...(e.digestRef === null ? {} : { evidenceRef: e.digestRef }) };
      continue;
    }
    if (r.finished !== null) continue;
    if (e.type === 'write_token_revoked') revoked.add(n);
    if (e.type === 'deadline_hard' || e.type === 'deadline_hard_due') hardDeadline.add(n);
    if (e.type === 'process_group_reaped' && payload.confirmed === true) {
      r.finished = { ...fact, outcome: hardDeadline.has(n) ? 'timeout' : 'exited' };
      continue;
    }
    if (e.type === 'attempt_process_observed') r.processObserved = fact;
    if (e.type === 'progress_reported' && !revoked.has(n) && payload.useful !== false && payload.intermediateReceipt !== true) {
      if (r.activity === null || Date.parse(r.activity.at) <= Date.parse(e.ts)) r.activity = fact;
    }
    if (e.type === 'attempt_checkpoint' && !revoked.has(n) && typeof payload.findingId === 'string' && payload.findingId.trim() !== '' &&
        typeof e.digestRef === 'string' && /^[a-f0-9]{64}$/.test(e.digestRef) &&
        !r.checkpoints.some((item) => item.findingId === payload.findingId)) {
      r.checkpoints.push({ ...fact, findingId: payload.findingId, digestRef: e.digestRef });
      if (r.activity === null || Date.parse(r.activity.at) <= Date.parse(e.ts)) r.activity = fact;
    }
    if (e.type === 'process_exit') {
      const outcome = payload.authSignal ? 'auth' : payload.quotaSignal ? 'quota' : 'exited';
      r.finished = { ...fact, outcome };
    }
  }
  const partition = events[0];
  for (const r of rows.values()) {
    if (recorded.has(r.attempt) && partition !== undefined) {
      r.notice = { eventId: idleNoticeId(partition.projectKey, partition.runId, r.attempt), state: 'recorded' };
    }
    if (r.started === null || r.finished !== null || r.attempt !== latestAttempt || revoked.has(r.attempt) || !Number.isFinite(nowMs)) continue;
    r.idleSinceMs = Math.max(0, nowMs - Date.parse(r.activity?.at ?? r.started.at));
    r.suspectedIdle = r.idleSinceMs >= SUSPECTED_IDLE_MS;
    if (r.notice === null && r.idleSinceMs >= NOTICE_IDLE_MS && partition !== undefined) {
      r.notice = { eventId: idleNoticeId(partition.projectKey, partition.runId, r.attempt), state: 'due' };
    }
  }
  return [...rows.values()].sort((a, b) => a.attempt - b.attempt);
}
