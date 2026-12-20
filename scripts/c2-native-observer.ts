import { createHash } from 'node:crypto'
import { isProxy } from 'node:util/types'
import { createCompletionEvidenceSink } from '../src/core/completion-evidence-sink.ts'
import type { CompletionEvidence } from '../src/core/completion-evidence-sink.ts'

export const NATIVE_REQUEST_MODEL = 'deepseek-v4-flash'
export const SESSION_DIGEST_DOMAIN = 'dsh-c2-session-v1'
export const MAX_REQUEST_BODY_BYTES = 4 * 1024 * 1024
export const MAX_RESPONSE_BODY_BYTES = 64 * 1024
export const MAX_EVIDENCE_BYTES = 128 * 1024 * 1024
export const CANONICAL_REQUEST_PREFIX = '{"model":"deepseek-v4-flash",'
export const EVIDENCE_LINE_PREFIX = '{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"'
export const EVIDENCE_LINE_SUFFIX = '","completionStatus":"validated-stream-terminal"}\n'
export const EVIDENCE_LINE_BYTES = 173

function wellFormedString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && Buffer.from(value, 'utf8').toString('utf8') === value
}

export function deriveNativeSessionDigest(session: unknown): string {
  if (!wellFormedString(session)) throw new Error('native session must be a non-empty well-formed string')
  return createHash('sha256')
    .update(Buffer.from(SESSION_DIGEST_DOMAIN, 'utf8'))
    .update(Buffer.from([0]))
    .update(Buffer.from(session, 'utf8'))
    .digest('hex')
}

export function makeCompletionEvidence(session: unknown): CompletionEvidence {
  const nativeSessionDigest = deriveNativeSessionDigest(session)
  return {
    requestModel: NATIVE_REQUEST_MODEL,
    nativeSessionDigest,
    completionStatus: 'validated-stream-terminal',
  }
}

export function canonicalEvidenceLine(record: CompletionEvidence): Buffer {
  return Buffer.from(
    EVIDENCE_LINE_PREFIX + record.nativeSessionDigest + EVIDENCE_LINE_SUFFIX,
    'utf8',
  )
}

export type JsonScan = {
  ok: boolean
  value: unknown
  duplicates: string[]
  errors: string[]
  topLevelKeys: string[]
  whitespaceCount: number
}

class JsonWalk {
  readonly text: string
  constructor(text: string) { this.text = text }
  index = 0
  duplicates: string[] = []
  errors: string[] = []
  depth = 0
  whitespaceCount = 0
  skipWs(): void { while (this.index < this.text.length && /[ \t\r\n]/.test(this.text[this.index]!)) { this.index += 1; this.whitespaceCount += 1 } }
  fail(code: string): never { this.errors.push(code); throw new Error('json_walk') }
  value(path: string, depth: number): unknown {
    if (depth > 256) this.fail('depth_limit')
    this.skipWs()
    const c = this.text[this.index]
    if (c === '{') return this.object(path, depth)
    if (c === '[') return this.array(path, depth)
    if (c === '"') return this.string()
    if (c === 't') return this.literal('true', true)
    if (c === 'f') return this.literal('false', false)
    if (c === 'n') return this.literal('null', null)
    return this.number()
  }
  literal(word: string, value: unknown): unknown {
    if (this.text.slice(this.index, this.index + word.length) !== word) this.fail('bad_literal')
    this.index += word.length
    return value
  }
  number(): number {
    const m = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(this.text.slice(this.index))
    if (!m) this.fail('bad_number')
    this.index += m[0].length
    const value = Number(m[0])
    if (!Number.isFinite(value)) this.fail('non_finite_number')
    return value
  }
  string(): string {
    if (this.text[this.index] !== '"') this.fail('expected_string')
    const start = this.index
    this.index += 1
    while (this.index < this.text.length) {
      const c = this.text[this.index]
      if (c === '"') { this.index += 1; try { return JSON.parse(this.text.slice(start, this.index)) as string } catch { this.fail('bad_string') } }
      if (c === '\\') { this.index += 2; continue }
      if (c !== undefined && c < ' ') this.fail('control_in_string')
      this.index += 1
    }
    this.fail('unterminated_string')
  }
  object(path: string, depth: number): Record<string, unknown> {
    this.index += 1
    this.skipWs()
    const out: Record<string, unknown> = {}
    const seen = new Set<string>()
    if (this.text[this.index] === '}') { this.index += 1; return out }
    while (true) {
      this.skipWs()
      const key = this.string()
      if (seen.has(key)) this.duplicates.push(path + '/' + JSON.stringify(key))
      seen.add(key)
      this.skipWs()
      if (this.text[this.index] !== ':') this.fail('expected_colon')
      this.index += 1
      const v = this.value(path + '/' + JSON.stringify(key), depth + 1)
      Object.defineProperty(out, key, { value: v, enumerable: true, writable: true, configurable: true })
      this.skipWs()
      const c = this.text[this.index]
      if (c === ',') { this.index += 1; continue }
      if (c === '}') { this.index += 1; return out }
      this.fail('expected_object_end')
    }
  }
  array(path: string, depth: number): unknown[] {
    this.index += 1
    this.skipWs()
    const out: unknown[] = []
    if (this.text[this.index] === ']') { this.index += 1; return out }
    while (true) {
      out.push(this.value(path + '/' + out.length, depth + 1))
      this.skipWs()
      const c = this.text[this.index]
      if (c === ',') { this.index += 1; continue }
      if (c === ']') { this.index += 1; return out }
      this.fail('expected_array_end')
    }
  }
}

export function scanJsonStrict(text: string): JsonScan {
  const walk = new JsonWalk(text)
  let value: unknown = undefined
  try {
    value = walk.value('', 0)
    walk.skipWs()
    if (walk.index !== text.length) walk.fail('trailing_tokens')
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'json_walk') {
      return { ok: false, value: undefined, duplicates: walk.duplicates, errors: ['scanner_failure'], topLevelKeys: [], whitespaceCount: walk.whitespaceCount }
    }
  }
  const ok = walk.errors.length === 0 && walk.duplicates.length === 0
  const topLevelKeys = value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value) : []
  return { ok, value, duplicates: walk.duplicates, errors: walk.errors, topLevelKeys, whitespaceCount: walk.whitespaceCount }
}

export type RequestBodyInspection = {
  ok: boolean
  reasons: string[]
  byteLength: number
  sha256: string
  prefix: boolean
  model: string | null
  stream: boolean | null
}

export function inspectNativeRequestBody(raw: Uint8Array | string): RequestBodyInspection {
  const bytes = typeof raw === 'string' ? Buffer.from(raw, 'utf8') : Buffer.from(raw)
  const reasons: string[] = []
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  if (bytes.length === 0) reasons.push('empty_body')
  if (bytes.length > MAX_REQUEST_BODY_BYTES) reasons.push('body_too_large')
  const prefix = bytes.length >= CANONICAL_REQUEST_PREFIX.length && bytes.subarray(0, CANONICAL_REQUEST_PREFIX.length).equals(Buffer.from(CANONICAL_REQUEST_PREFIX, 'ascii'))
  if (!prefix) reasons.push('request_prefix_mismatch')
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch {
    reasons.push('invalid_utf8')
    return { ok: false, reasons, byteLength: bytes.length, sha256, prefix, model: null, stream: null }
  }
  const parsed = scanJsonStrict(text)
  if (parsed.duplicates.length > 0) reasons.push('duplicate_json_key')
  if (parsed.errors.length > 0) reasons.push('invalid_json')
  if (parsed.whitespaceCount > 0) reasons.push('insignificant_whitespace')
  const obj = parsed.value
  const isObj = obj !== null && typeof obj === 'object' && !Array.isArray(obj)
  if (!isObj) reasons.push('top_level_not_object')
  let model: string | null = null
  let stream: boolean | null = null
  if (isObj) {
    const rec = obj as Record<string, unknown>
    if (typeof rec.model === 'string') model = rec.model
    if (rec.model !== NATIVE_REQUEST_MODEL) reasons.push('model_mismatch')
    if (typeof rec.stream === 'boolean') stream = rec.stream
    if (rec.stream !== true) reasons.push('stream_not_true')
    if (!Object.hasOwn(rec, 'model')) reasons.push('model_missing')
    if (!Object.hasOwn(rec, 'stream')) reasons.push('stream_missing')
    if (Object.hasOwn(rec, 'tools')) {
      if (!Array.isArray(rec.tools)) reasons.push('tools_not_array')
      else if (rec.tools.length > 0) reasons.push('tools_present')
    }
  }
  return { ok: reasons.length === 0, reasons, byteLength: bytes.length, sha256, prefix, model, stream }
}

export type SseClassification = 'complete' | 'eof_before_stop' | 'malformed' | 'empty' | 'refusal' | 'unsupported_stop' | 'invalid_utf8' | 'too_large' | 'invalid_frame'

export type SseInspection = {
  ok: boolean
  complete: boolean
  classification: SseClassification
  reasons: string[]
  eventTypes: string[]
  stopReason: string | null
  finishReasonKind: string | null
  text: string
  messageStartCount: number
  messageStopCount: number
  blocksClosed: boolean
  expectedTrajectory: string[]
  expectedErrorCode: string | null
}

function frameParse(raw: Uint8Array): { ok: boolean; frames: Array<{ event: string | null; data: string }>; reasons: string[] } {
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(raw) } catch { return { ok: false, frames: [], reasons: ['invalid_utf8'] } }
  if (text.length === 0) return { ok: true, frames: [], reasons: [] }
  const reasons: string[] = []
  if (!text.endsWith('\n\n')) reasons.push('unterminated_sse_frame')
  if (text.includes('\r')) reasons.push('carriage_return_not_allowed')
  const pieces = text.split('\n\n')
  if (pieces.at(-1) === '') pieces.pop()
  const frames: Array<{ event: string | null; data: string }> = []
  for (const piece of pieces) {
    if (piece.length === 0) { reasons.push('empty_sse_frame'); continue }
    let event: string | null = null
    const data: string[] = []
    for (const line of piece.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).replace(/^ /, '')
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
      else if (line.startsWith(':') || line.length === 0) continue
      else reasons.push('unknown_sse_field')
    }
    if (data.length === 0) { reasons.push('sse_frame_without_data'); continue }
    frames.push({ event, data: data.join('\n') })
  }
  return { ok: reasons.length === 0, frames, reasons }
}

export function inspectSseStream(raw: Uint8Array): SseInspection {
  const empty = (classification: SseClassification, reasons: string[]): SseInspection => ({
    ok: false, complete: false, classification, reasons, eventTypes: [], stopReason: null, finishReasonKind: null,
    text: '', messageStartCount: 0, messageStopCount: 0, blocksClosed: false, expectedTrajectory: [], expectedErrorCode: null,
  })
  if (raw.length > MAX_RESPONSE_BODY_BYTES) return empty('too_large', ['response_too_large'])
  const parsedFrames = frameParse(raw)
  if (parsedFrames.reasons.includes('invalid_utf8')) return empty('invalid_utf8', parsedFrames.reasons)
  if (parsedFrames.reasons.length > 0) return empty('invalid_frame', parsedFrames.reasons)
  if (parsedFrames.frames.length === 0) return empty('empty', ['no_sse_frames'])
  const events: Array<Record<string, any>> = []
  const reasons: string[] = []
  for (const frame of parsedFrames.frames) {
    const scan = scanJsonStrict(frame.data)
    if (!scan.ok) { reasons.push(scan.duplicates.length > 0 ? 'duplicate_sse_json_key' : 'invalid_sse_json'); break }
    const value = scan.value
    if (value === null || typeof value !== 'object' || Array.isArray(value)) { reasons.push('sse_json_not_object'); break }
    const ev = value as Record<string, any>
    if (typeof ev.type !== 'string') { reasons.push('sse_type_missing'); break }
    if (frame.event !== null && frame.event !== ev.type) { reasons.push('sse_event_type_mismatch'); break }
    events.push(ev)
  }
  const eventTypes = events.map((e) => String(e.type))
  let started = false; let reasonSeen = false; let stopReason: string | null = null; let refusal = false;
  let messageStartCount = 0; let messageStopCount = 0; let finishReasonKind: string | null = null;
  let expectedErrorCode: string | null = null;
  const expectedTrajectory: string[] = [];
  const blocks = new Map<number, { closed: boolean; type: string }>()
  let text = ''
  let malformedReason: string | null = null
  let sawStop = false
  for (const ev of events) {
    const type = String(ev.type)
    if (type === 'message_start') {
      if (started) { malformedReason = 'duplicate_message_start'; break }
      if (ev.message === null || typeof ev.message !== 'object') { malformedReason = 'message_start_shape'; break }
      started = true; messageStartCount += 1; continue
    }
    if (!['content_block_start','content_block_delta','content_block_stop','message_delta','message_stop'].includes(type)) continue
    if (!started) { malformedReason = 'event_before_message_start'; break }
    if (type === 'content_block_start') {
      const idx = ev.index
      if (!Number.isSafeInteger(idx) || idx < 0) { malformedReason = 'invalid_block_index'; break }
      if (blocks.has(idx) || reasonSeen) { malformedReason = 'block_after_settlement_or_duplicate'; break }
      const cb = ev.content_block
      if (cb === null || typeof cb !== 'object') { malformedReason = 'content_block_missing'; break }
      if (cb.type !== 'text' || typeof cb.text !== 'string') { malformedReason = 'non_text_block'; break }
      blocks.set(idx, { closed: false, type: 'text' })
      expectedTrajectory.push('block-start:text')
      if (cb.text.length > 0) { expectedTrajectory.push('text-delta'); text += cb.text }
    } else if (type === 'content_block_delta' || type === 'content_block_stop') {
      const idx = ev.index
      const block = blocks.get(idx)
      if (!block || block.closed) { malformedReason = 'delta_or_stop_without_open_block'; break }
      if (type === 'content_block_delta') {
        const delta = ev.delta
        if (delta === null || typeof delta !== 'object' || delta.type !== 'text_delta' || typeof delta.text !== 'string') { malformedReason = 'unsupported_delta'; break }
        expectedTrajectory.push('text-delta'); text += delta.text
      } else {
        block.closed = true; expectedTrajectory.push('block-end:text')
      }
    } else if (type === 'message_delta') {
      const delta = ev.delta
      if (delta === null || typeof delta !== 'object') { malformedReason = 'message_delta_shape'; break }
      if (delta.stop_reason === 'refusal') { refusal = true; stopReason = 'refusal' }
      else if (delta.stop_reason != null) {
        if (reasonSeen) { malformedReason = 'duplicate_stop_reason'; break }
        reasonSeen = true; stopReason = String(delta.stop_reason)
        if (['end_turn','stop_sequence'].includes(stopReason)) finishReasonKind = 'stop'
        else if (stopReason === 'max_tokens') finishReasonKind = 'max-tokens'
        else if (stopReason === 'tool_use') finishReasonKind = 'tool-calls'
        else { malformedReason = 'unsupported_stop_reason'; expectedErrorCode = 'MALFORMED_RESPONSE' }
      }
    } else {
      if (messageStopCount > 0) { malformedReason = 'duplicate_message_stop'; break }
      messageStopCount += 1; sawStop = true
      if (refusal) { expectedTrajectory.push('usage'); expectedErrorCode = 'CONTENT_REFUSED'; break }
      if (!reasonSeen || [...blocks.values()].some((b) => !b.closed)) { malformedReason = 'message_stop_without_settled_blocks_and_stop_reason'; expectedErrorCode = 'MALFORMED_RESPONSE'; break }
      expectedTrajectory.push('usage', 'finish:' + String(finishReasonKind))
      break
    }
  }
  const blocksClosed = blocks.size > 0 && [...blocks.values()].every((b) => b.closed)
  const base = { eventTypes, stopReason, finishReasonKind, text, messageStartCount, messageStopCount, blocksClosed, expectedTrajectory }
  if (reasons.length > 0) return { ...base, ok: false, complete: false, classification: 'invalid_frame', reasons, expectedErrorCode, }
  if (malformedReason !== null) {
    const classification: SseClassification = refusal ? 'refusal' : (expectedErrorCode === 'MALFORMED_RESPONSE' ? 'malformed' : 'invalid_frame')
    return { ...base, ok: false, complete: false, classification, reasons: [malformedReason], expectedErrorCode: expectedErrorCode ?? (classification === 'malformed' ? 'MALFORMED_RESPONSE' : null) }
  }
  if (!started) return { ...base, ok: false, complete: false, classification: 'invalid_frame', reasons: ['missing_message_start'], expectedErrorCode: null }
  if (!sawStop) return { ...base, ok: false, complete: false, classification: 'eof_before_stop', reasons: ['missing_message_stop'], expectedErrorCode: 'STREAM_CLOSED' }
  if (stopReason === 'refusal') return { ...base, ok: false, complete: false, classification: 'refusal', reasons: ['content_refused'], expectedErrorCode: 'CONTENT_REFUSED' }
  if (finishReasonKind === 'tool-calls' || finishReasonKind === null) return { ...base, ok: false, complete: false, classification: 'unsupported_stop', reasons: ['stop_reason_not_admissible'], expectedErrorCode: null }
  if (blocks.size === 0) return { ...base, ok: false, complete: false, classification: 'malformed', reasons: ['empty_content'], expectedErrorCode: 'EMPTY_RESPONSE' }
  if (text.length === 0) return { ...base, ok: false, complete: false, classification: 'malformed', reasons: ['no_text_delta'], expectedErrorCode: null }
  return { ...base, ok: true, complete: true, classification: 'complete', reasons: [], expectedErrorCode: null }
}

export interface LoaderObservation {
  version: 1
  windowId: string
  caseId: string
  pid: number
  attempt: number
  identityCount: number
  translateCount: number
  url: string
  method: string
  purposePresent: boolean
  purposeValue: string | null
  requestIdentitySessionId: unknown
  originalRequestIdentitySessionId: unknown
  sidObservation: null | { active: boolean; original: unknown; injected: unknown }
  optionsSessionIdAtSend: unknown
  optionsSessionIdAtFinish: unknown
  optionsSessionIdAtDone: unknown
  nativeHeaderSessionValues: unknown[]
  nativeFetchBodyKind: unknown
  nativeBodyLength: number
  nativeBodySha256: string
  fetchCount: number
  finishCount: number
  finishPulled: boolean
  finishReasonKind: string | null
  observedTrajectory: string[]
  candidateCount: number
  watcherError: string | null
  iteratorReturnedEarly: boolean
  iteratorThrew: boolean
  iteratorDone: boolean
  abortedAtSend: boolean
  abortedAtFinish: boolean | null
  abortedAtDone: boolean | null
  streamErrorCode: string | null
}

export interface AttemptMatchInput {
  expected: { windowId: string; caseId: string; pid: number; url: string; method: string }
  observation: LoaderObservation
  openingSessionId: unknown
  finalSession: { present: boolean; value: unknown }
  stub: { body: Uint8Array; headerSessionValues: unknown[] }
  rawSse: Uint8Array
}

export interface AttemptVerdict {
  admitted: boolean
  reasons: string[]
  session: string | null
  digest: string | null
  record: CompletionEvidence | null
  body: RequestBodyInspection
  sse: SseInspection
}

export function evaluateNativeAttempt(input: AttemptMatchInput): AttemptVerdict {
  const o = input.observation
  const e = input.expected
  const reasons: string[] = []
  const body = inspectNativeRequestBody(input.stub.body)
  const sse = inspectSseStream(input.rawSse)
  const bodyReasons = body.reasons
  if (!body.ok) reasons.push(...bodyReasons)
  if (o.windowId !== e.windowId) reasons.push('window_mismatch')
  if (o.caseId !== e.caseId) reasons.push('case_mismatch')
  if (o.pid !== e.pid) reasons.push('pid_mismatch')
  if (o.url !== e.url) reasons.push('url_mismatch')
  if (o.method !== e.method || e.method !== 'POST') reasons.push('method_mismatch')
  if (o.version !== 1) reasons.push('observation_version_mismatch')
  if (o.attempt !== 1) reasons.push('attempt_not_one')
  if (o.identityCount !== 1) reasons.push('identity_count_not_one')
  if (o.translateCount !== 1) reasons.push('translate_count_not_one')
  if (o.fetchCount !== 1) reasons.push('fetch_count_not_one')
  if (o.purposePresent) reasons.push('native_purpose_present')
  if (o.purposeValue !== null) reasons.push('native_purpose_value_present')
  const session = input.openingSessionId
  if (!wellFormedString(session)) reasons.push('opening_session_invalid')
  else {
    if (o.optionsSessionIdAtSend !== session) reasons.push('options_send_session_mismatch')
    if (o.optionsSessionIdAtFinish !== session) reasons.push('options_finish_session_mismatch')
    if (o.optionsSessionIdAtDone !== session) reasons.push('options_done_session_mismatch')
    if (o.originalRequestIdentitySessionId !== session) reasons.push('original_request_identity_mismatch')
    if (o.requestIdentitySessionId !== session) reasons.push('request_identity_session_mismatch')
    if (o.nativeHeaderSessionValues.length !== 1 || o.nativeHeaderSessionValues[0] !== session) reasons.push('native_header_session_mismatch')
    if (input.stub.headerSessionValues.length !== 1 || input.stub.headerSessionValues[0] !== session) reasons.push('stub_header_session_mismatch')
    if (input.finalSession.present && input.finalSession.value !== session) reasons.push('final_session_mismatch')
  }
  if (o.sidObservation && o.sidObservation.active) {
    if (o.sidObservation.original !== session) reasons.push('sid_original_session_mismatch')
    if (o.sidObservation.injected !== session + '-sid-observer-copy') reasons.push('sid_copy_shape_mismatch')
    if (o.sidObservation.original === o.sidObservation.injected) reasons.push('sid_copy_not_changed')
    if (o.originalRequestIdentitySessionId === o.requestIdentitySessionId) reasons.push('sid_request_identity_not_injected')
  } else if (o.sidObservation !== null) reasons.push('sid_observation_inconsistent')
  if (o.nativeFetchBodyKind !== 'string') reasons.push('native_body_not_string')
  if (o.nativeBodyLength !== input.stub.body.length || body.byteLength !== input.stub.body.length) reasons.push('body_length_mismatch')
  if (o.nativeBodySha256 !== body.sha256) reasons.push('native_body_digest_mismatch')
  if (o.watcherError !== null) reasons.push('watcher_error')
  if (o.iteratorReturnedEarly) reasons.push('iterator_returned_early')
  if (o.iteratorThrew) reasons.push('iterator_threw')
  if (o.abortedAtSend !== false) reasons.push('aborted_at_send')
  if (o.abortedAtFinish !== false) reasons.push('aborted_or_unknown_at_finish')
  if (o.abortedAtDone !== false) reasons.push('aborted_or_unknown_at_done')
  if (!o.finishPulled) reasons.push('finish_not_pulled')
  if (o.finishCount !== 1) reasons.push('finish_count_not_one')
  if (o.candidateCount !== 1) reasons.push('candidate_count_not_one')
  if (!o.finishPulled && (o.finishCount !== 0 || o.finishReasonKind !== null || o.optionsSessionIdAtFinish !== null || o.abortedAtFinish !== null)) {
    reasons.push('finish_contradiction_without_finish')
  }
  if (o.finishPulled && (o.finishCount <= 0 || o.finishReasonKind === null)) {
    reasons.push('finish_contradiction_with_finish')
  }
  if (o.finishReasonKind !== sse.finishReasonKind) reasons.push('finish_reason_kind_mismatch')
  if (JSON.stringify(o.observedTrajectory) !== JSON.stringify(sse.expectedTrajectory)) reasons.push('translation_trajectory_mismatch')
  if (!sse.ok) {
    if (sse.classification === 'refusal') reasons.push('sse_refusal')
    else if (sse.classification === 'unsupported_stop') reasons.push('finish_reason_not_admissible')
    else reasons.push('sse_' + sse.classification)
  }
  if (o.streamErrorCode !== null) reasons.push('stream_error_present')
  if (o.iteratorDone !== true) reasons.push('iterator_not_done')
  const admitted = reasons.length === 0
  let record: CompletionEvidence | null = null
  let digest: string | null = null
  if (admitted) {
    record = makeCompletionEvidence(session)
    digest = record.nativeSessionDigest
  }
  const unique = [...new Set(reasons)]
  return { admitted, reasons: unique, session: admitted ? String(session) : (wellFormedString(session) ? session : null), digest, record, body, sse }
}

export interface AdmissionGateOptions {
  windowId: string
  caseId?: string
  caseIds?: string[]
  pid?: number
  expectedUrl: string
  directory: string
}

export interface AdmissionCounts { evaluations: number; sinkCalls: number; sinkReturns: number; sinkFailures: number }

export interface AdmissionReceipt {
  admitted: boolean
  reasons: string[]
  sinkCalled: boolean
  sinkReturned: boolean
  record: CompletionEvidence | null
  digest: string | null
  counts: AdmissionCounts
}

export interface ObservationAdmissionGate {
  counts(): AdmissionCounts
  admit(input: AttemptMatchInput): AdmissionReceipt
}

export function createLiveAdmissionGate(options: AdmissionGateOptions): ObservationAdmissionGate {
  const allowedCases = options.caseIds ?? (options.caseId === undefined ? [] : [options.caseId])
  const validCases = allowedCases.length > 0 && allowedCases.every((id) => wellFormedString(id)) && new Set(allowedCases).size === allowedCases.length
  const validPid = options.pid === undefined || (Number.isSafeInteger(options.pid) && options.pid > 0)
  if (!wellFormedString(options.windowId) || !validCases || !validPid || !wellFormedString(options.expectedUrl)) throw new Error('invalid admission context')
  const sink = createCompletionEvidenceSink(options.directory)
  let evaluations = 0; let sinkCalls = 0; let sinkReturns = 0; let sinkFailures = 0
  return {
    counts: () => ({ evaluations, sinkCalls, sinkReturns, sinkFailures }),
    admit(input: AttemptMatchInput): AdmissionReceipt {
      evaluations += 1
      if (input.expected.windowId !== options.windowId || !allowedCases.includes(input.expected.caseId) || (options.pid !== undefined && input.expected.pid !== options.pid) || input.expected.url !== options.expectedUrl || !Number.isSafeInteger(input.expected.pid) || input.expected.pid <= 0) {
        return { admitted: false, reasons: ['gate_context_mismatch'], sinkCalled: false, sinkReturned: false, record: null, digest: null, counts: { evaluations, sinkCalls, sinkReturns, sinkFailures } }
      }
      const verdict = evaluateNativeAttempt(input)
      if (!verdict.admitted || verdict.record === null) return { admitted: false, reasons: verdict.reasons, sinkCalled: false, sinkReturned: false, record: null, digest: null, counts: { evaluations, sinkCalls, sinkReturns, sinkFailures } }
      const rec = verdict.record
      if (isProxy(rec)) throw new Error('observer produced a proxy record')
      sinkCalls += 1
      try {
        sink(rec)
      } catch (error) {
        sinkFailures += 1
        throw error
      }
      sinkReturns += 1
      return { admitted: true, reasons: [], sinkCalled: true, sinkReturned: true, record: rec, digest: verdict.digest, counts: { evaluations, sinkCalls, sinkReturns, sinkFailures } }
    },
  }
}

export interface ObserverHookSink {
  onError(error: unknown, phase?: string): void
}

export function guardObserverCall<T>(call: () => T, onError: (error: unknown) => void): T | undefined {
  // W19 F09: both a rejected observer callback AND a rejected async error
  // reporter are consumed here. No observer failure may become unhandledRejection.
  const report = (error: unknown): void => {
    try {
      const pending = onError(error)
      if (pending !== null && (typeof pending === 'object' || typeof pending === 'function') && typeof (pending as { then?: unknown }).then === 'function') {
        void Promise.resolve(pending).then(undefined, () => { /* observer failure is isolated */ })
      }
    } catch { /* observer failure is isolated */ }
  }
  try {
    const value = call()
    if (value !== null && (typeof value === 'object' || typeof value === 'function') && typeof (value as { then?: unknown }).then === 'function') {
      void Promise.resolve(value).then(undefined, report)
    }
    return value
  } catch (error) {
    report(error)
    return undefined
  }
}

export interface NativeIteratorHooks {
  onNextResult(result: any): void
  onObserverError(error: unknown, phase: string): void
  onReturn(value: unknown): void
  onThrow(error: unknown): void
}

export function wrapNativeIterator(iterator: any, hooks: NativeIteratorHooks): any {
  const observe = (phase: string, fn: () => unknown): void => {
    guardObserverCall(fn, (error) => (hooks as any).onObserverError(error, phase))
  }
  const after = (phase: string, result: any): any => {
    observe(phase, () => hooks.onNextResult(result))
    return result
  }
  const afterReject = (phase: string, error: unknown): never => {
    observe(phase, () => hooks.onThrow(error))
    throw error
  }
  const wrapper: any = {
    [Symbol.iterator]() { return this },
    [Symbol.asyncIterator]() { return this },
    next(...args: unknown[]) {
      let result: any
      try { result = Reflect.apply(iterator.next, iterator, args) } catch (error) { observe('next-throw', () => hooks.onThrow(error)); throw error }
      if (result !== null && (typeof result === 'object' || typeof result === 'function') && typeof result.then === 'function') {
        return result.then((value: any) => after('next-resolve', value), (error: unknown) => afterReject('next-reject', error))
      }
      return after('next-sync', result)
    },
    return(...args: unknown[]) {
      let result: any
      try { result = Reflect.apply(iterator.return, iterator, args) } catch (error) { observe('return-throw', () => hooks.onThrow(error)); throw error }
      if (result !== null && (typeof result === 'object' || typeof result === 'function') && typeof result.then === 'function') {
        return result.then((value: any) => { observe('return', () => hooks.onReturn(args[0])); return value }, (error: unknown) => { observe('return-reject', () => hooks.onThrow(error)); throw error })
      }
      observe('return', () => hooks.onReturn(args[0]))
      return result
    },
    throw(...args: unknown[]) {
      let result: any
      try { result = Reflect.apply(iterator.throw, iterator, args) } catch (error) { observe('throw', () => hooks.onThrow(error)); throw error }
      if (result !== null && (typeof result === 'object' || typeof result === 'function') && typeof result.then === 'function') return result.then((value: any) => after('throw-resolve', value), (error: unknown) => afterReject('throw-reject', error))
      return after('throw-sync', result)
    },
  }
  return wrapper
}

export function errorCodeOf(error: unknown): string | null {
  if (error !== null && typeof error === 'object') {
    const code = (error as { code?: unknown }).code
    if (typeof code === 'string') return code
    const name = (error as { name?: unknown }).name
    if (typeof name === 'string' && name.length > 0) return name
  }
  return null
}
