/**
 * CLI surface for PF-CLI-LOOP-01: flow loop init/record/status.
 * Everything here is local-file only and offline: no spawn, no model, no network.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import {
  LOOP_EVIDENCE_KINDS,
  LOOP_SCHEMA_VERSION,
  LoopError,
  initialSnapshot,
  parseJournalText,
  planLoopRecord,
  serializeInitLine,
  validateLoopLabels,
} from '../core/cli-loop.ts';
import type { LoopLabels } from '../core/cli-loop.ts';

export const LOOP_USAGE = [
  'Usage: flow loop init --journal=<file> --loop-id=<id> --task-id=<id> --builder=<id> --reviewer=<id> [--json]',
  'Usage: flow loop record --journal=<file> --event=<file> [--json]',
  'Usage: flow loop status --journal=<file> [--json]',
  '',
  'Offline explicit-event loop journal. init creates a new journal with exclusive create (never overwrites);',
  'record appends one explicit event file (JSON) and replays the state machine; status reads the journal only.',
  'It never spawns a process, calls a model, touches the network, or dispatches real work.',
  'builder and reviewer are different caller-supplied labels; they are not authenticated identities.',
  '',
  'Event contract: schemaVersion=1, eventId, kind, sourceRef, optional observedAt (ISO-8601 or null) / note.',
  '  process_exit      exitCode (integer or null; never inferred from other events)',
  '  delivery_received receiptRef',
  '  mechanical_check  outcome=pass|fail, reason',
  '  review_opinion    reviewer (must equal the init reviewer label), opinion=accepted|changes_requested',
  '  requester_receipt confirmationRef (never inferred from an accepted review)',
  'Evidence kinds are kept separate:', '  ' + LOOP_EVIDENCE_KINDS.join(', '),
  '',
  'Bounded states: awaiting_delivery -> awaiting_mechanical -> awaiting_review -> awaiting_requester_receipt -> closed;',
  'mechanical fail -> blocked; changes_requested -> returned_for_revision. Both are terminal in this one-round loop.',
  'review dispatch id: <loopId>:review:1; rework dispatch id: <loopId>:rework:1 (each emitted at most once).',
  'Re-recording the same eventId with the same content is idempotent (exit 0, journal unchanged, no new dispatch);',
  'the same eventId with different content, an out-of-order/repeated kind, or an invalid journal exits 2 without writing.',
  'status is read-only and never creates a journal or adds a dispatch. Input errors exit 2 with a structured error and no stack.',
].join('\n');

const INIT_FLAGS = ['journal', 'loop-id', 'task-id', 'builder', 'reviewer'] as const;
const RECORD_FLAGS = ['journal', 'event'] as const;
const STATUS_FLAGS = ['journal'] as const;

type ParsedFlags = { values: Record<string, string>; json: boolean };

function parseFlags(args: string[], allowed: readonly string[]): ParsedFlags {
  const values: Record<string, string> = {};
  let json = false;
  for (const arg of args) {
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      throw new LoopError('invalid_arguments', 'unexpected argument: ' + arg);
    }
    const eq = arg.indexOf('=');
    if (eq === -1) throw new LoopError('invalid_arguments', 'flag requires a value: ' + arg);
    const key = arg.slice(2, eq);
    if (!allowed.includes(key)) throw new LoopError('invalid_arguments', 'unknown flag: --' + key);
    if (Object.prototype.hasOwnProperty.call(values, key)) {
      throw new LoopError('invalid_arguments', 'duplicate flag: --' + key);
    }
    values[key] = arg.slice(eq + 1);
  }
  return { values, json };
}

function requireFlag(values: Record<string, string>, key: string): string {
  const value = values[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new LoopError('invalid_arguments', '--' + key + ' requires a non-empty value');
  }
  return value;
}

function emitJson(value: unknown): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function reportError(error: unknown, jsonMode: boolean): number {
  const code = error instanceof LoopError ? error.code : 'internal';
  const message = error instanceof Error ? error.message : String(error);
  if (jsonMode) {
    emitJson({ schemaVersion: LOOP_SCHEMA_VERSION, ok: false, error: { code, message } });
  } else {
    process.stderr.write('loop: ' + message + '\nCode: ' + code + '\n');
  }
  return 2;
}

function readEventText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new LoopError('event_unreadable', 'cannot read event file: ' + detail);
  }
}

function readJournalText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    const errno = (error as NodeJS.ErrnoException).code;
    const detail = error instanceof Error ? error.message : String(error);
    if (errno === 'ENOENT') throw new LoopError('journal_missing', 'journal not found: ' + path);
    throw new LoopError('journal_unreadable', 'cannot read journal: ' + detail);
  }
}

function runInit(args: string[]): number {
  const { values, json } = parseFlags(args, INIT_FLAGS);
  const journalPath = requireFlag(values, 'journal');
  const labelsInput = {
    loopId: requireFlag(values, 'loop-id'),
    taskId: requireFlag(values, 'task-id'),
    builder: requireFlag(values, 'builder'),
    reviewer: requireFlag(values, 'reviewer'),
  };
  const labels: LoopLabels = validateLoopLabels(labelsInput);
  const line = serializeInitLine(labels);
  try {
    writeFileSync(journalPath, line, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    const errno = (error as NodeJS.ErrnoException).code;
    if (errno === 'EEXIST') throw new LoopError('journal_exists', 'journal already exists: ' + journalPath);
    const detail = error instanceof Error ? error.message : String(error);
    throw new LoopError('journal_write_failed', 'cannot create journal: ' + detail);
  }
  const snapshot = initialSnapshot(labels);
  if (json) {
    emitJson({ ok: true, ...snapshot });
  } else {
    process.stdout.write('loop initialized: ' + journalPath + ' state=' + snapshot.state + ' reason=' + snapshot.reason.code + '\n');
  }
  return 0;
}

function runRecord(args: string[]): number {
  const { values, json } = parseFlags(args, RECORD_FLAGS);
  const journalPath = requireFlag(values, 'journal');
  const eventPath = requireFlag(values, 'event');
  const eventText = readEventText(eventPath);
  let rawEvent: unknown;
  try {
    rawEvent = JSON.parse(eventText);
  } catch {
    throw new LoopError('invalid_json', 'event file is not valid JSON: ' + eventPath);
  }
  const parsed = parseJournalText(readJournalText(journalPath));
  const plan = planLoopRecord(parsed, rawEvent);
  if (plan.action === 'recorded') {
    if (plan.line === null) throw new LoopError('internal', 'record plan has no journal line');
    try {
      appendFileSync(journalPath, plan.line, { encoding: 'utf8' });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new LoopError('journal_write_failed', 'cannot append journal: ' + detail);
    }
  }
  if (json) {
    emitJson({
      ok: true,
      ...plan.snapshot,
      action: plan.action,
      eventId: plan.eventId,
      addedDispatch: plan.addedDispatch,
    });
  } else {
    const snapshot = plan.snapshot;
    const action = plan.action === 'recorded' ? 'recorded' : 'idempotent (no write)';
    const dispatch = plan.addedDispatch === null ? '' : ' dispatch=' + plan.addedDispatch.dispatchId;
    process.stdout.write(action + ' ' + plan.eventId + ': state=' + snapshot.state + ' reason=' + snapshot.reason.code + dispatch + '\n');
  }
  return 0;
}

function runStatus(args: string[]): number {
  const { values, json } = parseFlags(args, STATUS_FLAGS);
  const journalPath = requireFlag(values, 'journal');
  const parsed = parseJournalText(readJournalText(journalPath));
  const snapshot = parsed.snapshot;
  if (json) {
    emitJson({ ok: true, ...snapshot });
  } else {
    process.stdout.write(
      'state=' + snapshot.state + ' reason=' + snapshot.reason.code +
      ' events=' + snapshot.eventCount + ' dispatches=' + snapshot.dispatches.length +
      ' missing=' + (snapshot.reason.missingFields.length === 0 ? 'none' : snapshot.reason.missingFields.join(',')) + '\n',
    );
  }
  return 0;
}

export function runLoop(args: string[]): number {
  const jsonMode = args.includes('--json');
  if (args.length === 0) {
    process.stderr.write(LOOP_USAGE + '\n');
    return 2;
  }
  const sub = args[0];
  if (sub === '--help' || sub === '-h' || sub === 'help') {
    process.stdout.write(LOOP_USAGE + '\n');
    return 0;
  }
  const rest = args.slice(1);
  try {
    if (sub === 'init') return runInit(rest);
    if (sub === 'record') return runRecord(rest);
    if (sub === 'status') return runStatus(rest);
    throw new LoopError('invalid_arguments', 'unknown loop subcommand: ' + String(sub));
  } catch (error) {
    return reportError(error, jsonMode);
  }
}
