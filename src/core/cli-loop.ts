/**
 * PF-CLI-LOOP-01: bounded, offline, explicit-event loop journal.
 *
 * The journal is append-only JSONL. The first line is the init record; every
 * following line is one explicit evidence event. State, dispatches and every
 * evidence slot are a pure replay of the journal. Nothing here spawns an
 * executor, touches the network, calls a model, or verifies an identity: the
 * builder and reviewer are caller-supplied labels only.
 */
export const LOOP_SCHEMA_VERSION = 1 as const;

export const LOOP_EVIDENCE_KINDS = [
  'process_exit',
  'delivery_received',
  'mechanical_check',
  'review_opinion',
  'requester_receipt',
] as const;
export type LoopEvidenceKind = (typeof LOOP_EVIDENCE_KINDS)[number];

export type LoopState =
  | 'awaiting_delivery'
  | 'awaiting_mechanical'
  | 'awaiting_review'
  | 'awaiting_requester_receipt'
  | 'returned_for_revision'
  | 'blocked'
  | 'closed';

export const LOOP_TERMINAL_STATES: readonly LoopState[] = ['blocked', 'returned_for_revision', 'closed'];

export const LOOP_IDENTITY_NOTE = 'caller-supplied-labels-not-authenticated' as const;

export type LoopErrorCode =
  | 'invalid_arguments'
  | 'invalid_event'
  | 'invalid_json'
  | 'reviewer_mismatch'
  | 'event_conflict'
  | 'terminal_state'
  | 'duplicate_kind'
  | 'out_of_order'
  | 'missing_process_exit'
  | 'journal_missing'
  | 'journal_exists'
  | 'invalid_journal'
  | 'event_unreadable'
  | 'journal_unreadable'
  | 'journal_write_failed'
  | 'internal';

export class LoopError extends Error {
  readonly code: LoopErrorCode;

  constructor(code: LoopErrorCode, message: string) {
    super(message);
    this.name = 'LoopError';
    this.code = code;
  }
}

export type LoopLabels = {
  loopId: string;
  taskId: string;
  builder: string;
  reviewer: string;
};

export type LoopInitRecord = LoopLabels & {
  schemaVersion: 1;
  record: 'init';
};

export type LoopEvent = {
  schemaVersion: 1;
  eventId: string;
  kind: LoopEvidenceKind;
  sourceRef: string;
  observedAt?: string | null;
  note?: string;
  exitCode?: number | null;
  receiptRef?: string;
  outcome?: 'pass' | 'fail';
  reason?: string;
  reviewer?: string;
  opinion?: 'accepted' | 'changes_requested';
  confirmationRef?: string;
};

export type LoopEvidenceEntry = {
  present: boolean;
  eventId: string | null;
  sourceRef: string | null;
  observedAt: string | null;
  value: unknown;
  missingReason: string | null;
} & Record<string, unknown>;

export type LoopDispatch = {
  dispatchId: string;
  kind: 'review' | 'rework';
  triggerEventId: string;
};

export type LoopReason = {
  code: string;
  missingFields: LoopEvidenceKind[];
};

export type LoopSnapshot = {
  schemaVersion: 1;
  loop: LoopLabels & { identity: string };
  state: LoopState;
  reason: LoopReason;
  evidence: Record<LoopEvidenceKind, LoopEvidenceEntry>;
  dispatches: LoopDispatch[];
  eventCount: number;
};

export type ParsedJournal = {
  init: LoopInitRecord;
  events: LoopEvent[];
  snapshot: LoopSnapshot;
};

export type LoopRecordPlan = {
  action: 'recorded' | 'idempotent';
  eventId: string;
  addedDispatch: LoopDispatch | null;
  line: string | null;
  snapshot: LoopSnapshot;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function requireLabels(raw: Record<string, unknown>, code: LoopErrorCode): LoopLabels {
  const fields = ['loopId', 'taskId', 'builder', 'reviewer'] as const;
  for (const field of fields) {
    if (!isNonEmptyString(raw[field])) {
      throw new LoopError(code, field + ' must be a non-empty string');
    }
  }
  const labels: LoopLabels = {
    loopId: raw.loopId as string,
    taskId: raw.taskId as string,
    builder: raw.builder as string,
    reviewer: raw.reviewer as string,
  };
  if (labels.builder.trim() === labels.reviewer.trim()) {
    throw new LoopError(code, 'builder and reviewer must be different non-empty labels');
  }
  return labels;
}

export function validateLoopLabels(raw: unknown): LoopLabels {
  if (!isPlainObject(raw)) throw new LoopError('invalid_arguments', 'loop labels must be an object');
  return requireLabels(raw, 'invalid_arguments');
}

export function createInitRecord(labels: LoopLabels): LoopInitRecord {
  return {
    schemaVersion: LOOP_SCHEMA_VERSION,
    record: 'init',
    loopId: labels.loopId,
    taskId: labels.taskId,
    builder: labels.builder,
    reviewer: labels.reviewer,
  };
}

export function serializeInitLine(labels: LoopLabels): string {
  return JSON.stringify(createInitRecord(labels)) + '\n';
}

function absentEvidence(): LoopEvidenceEntry {
  return {
    present: false,
    eventId: null,
    sourceRef: null,
    observedAt: null,
    value: null,
    missingReason: 'not_recorded',
  };
}

function emptyEvidence(): Record<LoopEvidenceKind, LoopEvidenceEntry> {
  return {
    process_exit: absentEvidence(),
    delivery_received: absentEvidence(),
    mechanical_check: absentEvidence(),
    review_opinion: absentEvidence(),
    requester_receipt: absentEvidence(),
  };
}

function computeReason(
  state: LoopState,
  evidence: Record<LoopEvidenceKind, LoopEvidenceEntry>,
): LoopReason {
  let code: string;
  switch (state) {
    case 'awaiting_delivery':
      code = 'awaiting_delivery';
      break;
    case 'awaiting_mechanical':
      code = 'awaiting_mechanical';
      break;
    case 'awaiting_review':
      code = 'awaiting_review';
      break;
    case 'awaiting_requester_receipt':
      code = evidence.process_exit.present ? 'awaiting_requester_receipt' : 'missing_process_exit';
      break;
    case 'blocked':
      code = 'mechanical_check_failed';
      break;
    case 'returned_for_revision':
      code = 'changes_requested';
      break;
    case 'closed':
      code = 'closed';
      break;
  }
  const missingFields = LOOP_EVIDENCE_KINDS.filter(kind => !evidence[kind].present);
  return { code, missingFields };
}

export function initialSnapshot(labels: LoopLabels): LoopSnapshot {
  const evidence = emptyEvidence();
  const state: LoopState = 'awaiting_delivery';
  return {
    schemaVersion: LOOP_SCHEMA_VERSION,
    loop: {
      loopId: labels.loopId,
      taskId: labels.taskId,
      builder: labels.builder,
      reviewer: labels.reviewer,
      identity: LOOP_IDENTITY_NOTE,
    },
    state,
    reason: computeReason(state, evidence),
    evidence,
    dispatches: [],
    eventCount: 0,
  };
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?([Zz]|[+-](\d{2}):(\d{2}))$/;

function isValidIso(value: string): boolean {
  const match = ISO_RE.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const monthLengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > monthLengths[month - 1]!) return false;
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (match[7] !== undefined && match[7].length === 0) return false;
  const zone = match[8]!.toUpperCase();
  if (zone !== 'Z') {
    const zoneHour = Number(match[9]);
    const zoneMinute = Number(match[10]);
    if (zoneHour > 23 || zoneMinute > 59) return false;
  }
  return Number.isFinite(Date.parse(value));
}

const COMMON_EVENT_FIELDS = ['schemaVersion', 'eventId', 'kind', 'sourceRef', 'observedAt', 'note'];
const KIND_EVENT_FIELDS: Record<LoopEvidenceKind, readonly string[]> = {
  process_exit: ['exitCode'],
  delivery_received: ['receiptRef'],
  mechanical_check: ['outcome', 'reason'],
  review_opinion: ['reviewer', 'opinion'],
  requester_receipt: ['confirmationRef'],
};

function isEvidenceKind(value: unknown): value is LoopEvidenceKind {
  return typeof value === 'string' && (LOOP_EVIDENCE_KINDS as readonly string[]).includes(value);
}

export function validateEvent(
  raw: unknown,
  init: LoopLabels,
  code: 'invalid_event' | 'invalid_journal' = 'invalid_event',
): LoopEvent {
  if (!isPlainObject(raw)) throw new LoopError(code, 'event must be a JSON object');
  if (raw.schemaVersion !== LOOP_SCHEMA_VERSION) {
    throw new LoopError(code, 'event schemaVersion must be 1');
  }
  if (!isEvidenceKind(raw.kind)) {
    throw new LoopError(code, 'event kind is not one of the five evidence kinds');
  }
  const kind = raw.kind;
  if (!isNonEmptyString(raw.eventId)) throw new LoopError(code, 'eventId must be a non-empty string');
  if (!isNonEmptyString(raw.sourceRef)) throw new LoopError(code, 'sourceRef must be a non-empty string');
  if (hasOwn(raw, 'observedAt') && raw.observedAt !== null) {
    if (typeof raw.observedAt !== 'string' || !isValidIso(raw.observedAt)) {
      throw new LoopError(code, 'observedAt must be null or a valid ISO-8601 date-time with offset');
    }
  }
  if (hasOwn(raw, 'note') && !isNonEmptyString(raw.note)) {
    throw new LoopError(code, 'note must be a non-empty string when present');
  }
  const allowed = new Set<string>([...COMMON_EVENT_FIELDS, ...KIND_EVENT_FIELDS[kind]]);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) throw new LoopError(code, 'unknown event field: ' + key);
  }
  const event: LoopEvent = {
    schemaVersion: LOOP_SCHEMA_VERSION,
    eventId: raw.eventId,
    kind,
    sourceRef: raw.sourceRef,
  };
  if (hasOwn(raw, 'observedAt')) event.observedAt = raw.observedAt as string | null;
  if (hasOwn(raw, 'note')) event.note = raw.note as string;
  switch (kind) {
    case 'process_exit': {
      if (!hasOwn(raw, 'exitCode')) throw new LoopError(code, 'process_exit requires exitCode (integer or null)');
      const exitCode = raw.exitCode;
      if (exitCode !== null && (typeof exitCode !== 'number' || !Number.isInteger(exitCode))) {
        throw new LoopError(code, 'process_exit exitCode must be an integer or null');
      }
      event.exitCode = exitCode;
      break;
    }
    case 'delivery_received': {
      if (!isNonEmptyString(raw.receiptRef)) throw new LoopError(code, 'delivery_received requires non-empty receiptRef');
      event.receiptRef = raw.receiptRef;
      break;
    }
    case 'mechanical_check': {
      if (raw.outcome !== 'pass' && raw.outcome !== 'fail') {
        throw new LoopError(code, 'mechanical_check outcome must be pass or fail');
      }
      if (!isNonEmptyString(raw.reason)) throw new LoopError(code, 'mechanical_check requires a non-empty reason');
      event.outcome = raw.outcome;
      event.reason = raw.reason;
      break;
    }
    case 'review_opinion': {
      if (!isNonEmptyString(raw.reviewer)) throw new LoopError(code, 'review_opinion requires a non-empty reviewer label');
      if (raw.reviewer !== init.reviewer) {
        throw new LoopError(code === 'invalid_event' ? 'reviewer_mismatch' : 'invalid_journal', 'review_opinion reviewer must equal the init reviewer label');
      }
      if (raw.opinion !== 'accepted' && raw.opinion !== 'changes_requested') {
        throw new LoopError(code, 'review_opinion opinion must be accepted or changes_requested');
      }
      event.reviewer = raw.reviewer;
      event.opinion = raw.opinion;
      break;
    }
    case 'requester_receipt': {
      if (!isNonEmptyString(raw.confirmationRef)) {
        throw new LoopError(code, 'requester_receipt requires non-empty confirmationRef');
      }
      event.confirmationRef = raw.confirmationRef;
      break;
    }
  }
  return event;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (isPlainObject(value)) {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function evidenceFor(event: LoopEvent): LoopEvidenceEntry {
  let value: unknown = null;
  const entry: LoopEvidenceEntry = {
    present: true,
    eventId: event.eventId,
    sourceRef: event.sourceRef,
    observedAt: event.observedAt ?? null,
    value: null,
    missingReason: null,
  };
  switch (event.kind) {
    case 'process_exit': {
      const exitCode = event.exitCode ?? null;
      entry.exitCode = exitCode;
      value = exitCode;
      break;
    }
    case 'delivery_received': {
      entry.receiptRef = event.receiptRef as string;
      value = event.receiptRef;
      break;
    }
    case 'mechanical_check': {
      entry.outcome = event.outcome as string;
      entry.reason = event.reason as string;
      value = event.outcome;
      break;
    }
    case 'review_opinion': {
      entry.reviewer = event.reviewer as string;
      entry.opinion = event.opinion as string;
      value = event.opinion;
      break;
    }
    case 'requester_receipt': {
      entry.confirmationRef = event.confirmationRef as string;
      value = event.confirmationRef;
      break;
    }
  }
  entry.value = value;
  if (event.note !== undefined) entry.note = event.note;
  return entry;
}

function dispatchFor(init: LoopLabels, event: LoopEvent): LoopDispatch | null {
  if (event.kind === 'mechanical_check' && event.outcome === 'pass') {
    return { dispatchId: init.loopId + ':review:1', kind: 'review', triggerEventId: event.eventId };
  }
  if (event.kind === 'review_opinion' && event.opinion === 'changes_requested') {
    return { dispatchId: init.loopId + ':rework:1', kind: 'rework', triggerEventId: event.eventId };
  }
  return null;
}

function applyRecordedEvent(
  init: LoopLabels,
  previous: LoopSnapshot,
  event: LoopEvent,
): { snapshot: LoopSnapshot; addedDispatch: LoopDispatch | null } {
  const state = previous.state;
  if (LOOP_TERMINAL_STATES.includes(state)) {
    throw new LoopError('terminal_state', 'state ' + state + ' is terminal; no further events are accepted');
  }
  if (previous.evidence[event.kind].present) {
    throw new LoopError('duplicate_kind', 'event kind ' + event.kind + ' was already recorded');
  }
  let nextState: LoopState = state;
  switch (event.kind) {
    case 'process_exit':
      // A fact only: never changes the stage and never implies delivery.
      break;
    case 'delivery_received':
      if (state !== 'awaiting_delivery') {
        throw new LoopError('out_of_order', 'delivery_received is only accepted in awaiting_delivery');
      }
      nextState = 'awaiting_mechanical';
      break;
    case 'mechanical_check':
      if (state !== 'awaiting_mechanical') {
        throw new LoopError('out_of_order', 'mechanical_check is only accepted in awaiting_mechanical');
      }
      nextState = event.outcome === 'pass' ? 'awaiting_review' : 'blocked';
      break;
    case 'review_opinion':
      if (state !== 'awaiting_review') {
        throw new LoopError('out_of_order', 'review_opinion is only accepted in awaiting_review');
      }
      nextState = event.opinion === 'accepted' ? 'awaiting_requester_receipt' : 'returned_for_revision';
      break;
    case 'requester_receipt':
      if (state !== 'awaiting_requester_receipt') {
        throw new LoopError('out_of_order', 'requester_receipt is only accepted in awaiting_requester_receipt');
      }
      if (!previous.evidence.process_exit.present) {
        throw new LoopError('missing_process_exit', 'requester_receipt cannot close the loop before process_exit is recorded');
      }
      nextState = 'closed';
      break;
  }
  const addedDispatch = dispatchFor(init, event);
  const evidence: Record<LoopEvidenceKind, LoopEvidenceEntry> = {
    ...previous.evidence,
    [event.kind]: evidenceFor(event),
  };
  const dispatches = addedDispatch === null ? previous.dispatches : [...previous.dispatches, addedDispatch];
  const snapshot: LoopSnapshot = {
    schemaVersion: LOOP_SCHEMA_VERSION,
    loop: previous.loop,
    state: nextState,
    reason: computeReason(nextState, evidence),
    evidence,
    dispatches,
    eventCount: previous.eventCount + 1,
  };
  return { snapshot, addedDispatch };
}

function parseInitLine(raw: unknown): LoopInitRecord {
  if (!isPlainObject(raw)) throw new LoopError('invalid_journal', 'journal init line must be an object');
  if (raw.schemaVersion !== LOOP_SCHEMA_VERSION || raw.record !== 'init') {
    throw new LoopError('invalid_journal', 'journal first line must be schemaVersion 1 record=init');
  }
  const allowed = new Set(['schemaVersion', 'record', 'loopId', 'taskId', 'builder', 'reviewer']);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) throw new LoopError('invalid_journal', 'unknown init field: ' + key);
  }
  const labels = requireLabels(raw, 'invalid_journal');
  return createInitRecord(labels);
}

export function parseJournalText(text: string): ParsedJournal {
  if (typeof text !== 'string' || text.length === 0 || !text.endsWith('\n')) {
    throw new LoopError('invalid_journal', 'journal must be non-empty JSONL ending with a newline');
  }
  const lines = text.slice(0, -1).split('\n');
  if (lines.some(line => line.length === 0)) {
    throw new LoopError('invalid_journal', 'journal contains an empty line');
  }
  let header: unknown;
  try {
    header = JSON.parse(lines[0]!);
  } catch {
    throw new LoopError('invalid_journal', 'journal init line is not valid JSON');
  }
  const init = parseInitLine(header);
  const events: LoopEvent[] = [];
  const seenIds = new Set<string>();
  const seenKinds = new Set<string>();
  let snapshot = initialSnapshot(init);
  for (let index = 1; index < lines.length; index++) {
    let raw: unknown;
    try {
      raw = JSON.parse(lines[index]!);
    } catch {
      throw new LoopError('invalid_journal', 'journal line ' + (index + 1) + ' is not valid JSON');
    }
    if (isPlainObject(raw) && hasOwn(raw, 'record')) {
      throw new LoopError('invalid_journal', 'journal evidence line must not carry a record field');
    }
    const event = validateEvent(raw, init, 'invalid_journal');
    if (seenIds.has(event.eventId)) {
      throw new LoopError('invalid_journal', 'journal repeats eventId ' + event.eventId);
    }
    if (seenKinds.has(event.kind)) {
      throw new LoopError('invalid_journal', 'journal repeats event kind ' + event.kind);
    }
    seenIds.add(event.eventId);
    seenKinds.add(event.kind);
    try {
      snapshot = applyRecordedEvent(init, snapshot, event).snapshot;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new LoopError('invalid_journal', 'journal replay rejected line ' + (index + 1) + ': ' + message);
    }
    events.push(event);
  }
  return { init, events, snapshot };
}

export function planLoopRecord(parsed: ParsedJournal, rawEvent: unknown): LoopRecordPlan {
  const event = validateEvent(rawEvent, parsed.init, 'invalid_event');
  const existing = parsed.events.find(candidate => candidate.eventId === event.eventId);
  if (existing !== undefined) {
    if (canonicalJson(existing) !== canonicalJson(event)) {
      throw new LoopError('event_conflict', 'eventId ' + event.eventId + ' already exists with different content');
    }
    return {
      action: 'idempotent',
      eventId: event.eventId,
      addedDispatch: null,
      line: null,
      snapshot: parsed.snapshot,
    };
  }
  const next = applyRecordedEvent(parsed.init, parsed.snapshot, event);
  return {
    action: 'recorded',
    eventId: event.eventId,
    addedDispatch: next.addedDispatch,
    line: JSON.stringify(event) + '\n',
    snapshot: next.snapshot,
  };
}

export function loopSnapshotView(snapshot: LoopSnapshot): LoopSnapshot & { ok: true } {
  return { ok: true, ...snapshot };
}
