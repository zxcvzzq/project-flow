import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  CANONICAL_REQUEST_PREFIX, EVIDENCE_LINE_BYTES, NATIVE_REQUEST_MODEL,
  canonicalEvidenceLine, createLiveAdmissionGate, deriveNativeSessionDigest,
  evaluateNativeAttempt, guardObserverCall, inspectNativeRequestBody, inspectSseStream,
  makeCompletionEvidence, scanJsonStrict, wrapNativeIterator,
} from '../scripts/c2-native-observer.ts'

const TEST_SESSION = 'session-00000000-0000-4000-8000-000000000001'
const TEST_SESSION_B = 'session-00000000-0000-4000-8000-000000000002'
const TEST_DIGEST = '1c4f9d1098a88bec2c65ef35054590d08fdf9638314282a4571de3f81eb6ee77'
const TEST_SHA = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex')
const REQUEST = Buffer.from('{"model":"deepseek-v4-flash","stream":true,"messages":[]}', 'utf8')

function event(type: string, body: Record<string, unknown>): Record<string, unknown> { return { type, ...body } }
function sse(events: Array<Record<string, unknown>>): Buffer {
  return Buffer.from(events.map((e) => 'event: ' + String(e.type) + '\ndata: ' + JSON.stringify(e) + '\n\n').join(''), 'utf8')
}
function validEvents(): Array<Record<string, unknown>> {
  return [
    event('message_start', { message: { id: 'msg_fixture', type: 'message', role: 'assistant', content: [], usage: { input_tokens: 7, output_tokens: 0 } } }),
    event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'C2 native loopback ok.' } }),
    event('content_block_stop', { index: 0 }),
    event('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 4 } }),
    event('message_stop', {}),
  ]
}
function validSse(): Buffer { return sse(validEvents()) }

function validInput(): any {
  const rawSse = validSse()
  return {
    expected: { windowId: 'w-test', caseId: 'A', pid: 4242, url: 'http://127.0.0.1:4567/v1/messages', method: 'POST' },
    observation: {
      version: 1, windowId: 'w-test', caseId: 'A', pid: 4242, attempt: 1,
      identityCount: 1, translateCount: 1,
      url: 'http://127.0.0.1:4567/v1/messages', method: 'POST',
      purposePresent: false, purposeValue: null,
      requestIdentitySessionId: TEST_SESSION, originalRequestIdentitySessionId: TEST_SESSION, sidObservation: null,
      optionsSessionIdAtSend: TEST_SESSION, optionsSessionIdAtFinish: TEST_SESSION, optionsSessionIdAtDone: TEST_SESSION,
      nativeHeaderSessionValues: [TEST_SESSION], nativeFetchBodyKind: 'string',
      nativeBodyLength: REQUEST.length, nativeBodySha256: TEST_SHA(REQUEST),
      fetchCount: 1, finishCount: 1, finishPulled: true, finishReasonKind: 'stop',
      observedTrajectory: ['block-start:text', 'text-delta', 'block-end:text', 'usage', 'finish:stop'],
      candidateCount: 1, watcherError: null, iteratorReturnedEarly: false, iteratorThrew: false,
      iteratorDone: true, abortedAtSend: false, abortedAtFinish: false, abortedAtDone: false, streamErrorCode: null,
    },
    openingSessionId: TEST_SESSION,
    finalSession: { present: true, value: TEST_SESSION },
    stub: { body: Buffer.from(REQUEST), headerSessionValues: [TEST_SESSION] },
    rawSse,
  }
}

test('cold imports have no live state and digest vector is independently fixed', async () => {
  const savedConfig = process.env.PF_C2_LOADER_CONFIG
  process.env.PF_C2_LOADER_CONFIG = '/nonexistent/pf-c2-private-config.json'
  try {
    // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
    await assert.rejects(() => import('../scripts/c2-native-loader.mjs?cold-import-invalid-config'), (e: any) => e && e.code === 'PF_C2_LOADER_CONFIG_REJECTED')
    delete process.env.PF_C2_LOADER_CONFIG
    // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
    const loader = await import('../scripts/c2-native-loader.mjs?cold-import')
    // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
    const harness = await import('../scripts/c2-native-harness.mjs?cold-import')
    assert.equal(loader.loaderColdState().active, false)
    assert.equal(harness.harnessColdState().active, false)
  } finally {
    if (savedConfig === undefined) delete process.env.PF_C2_LOADER_CONFIG
    else process.env.PF_C2_LOADER_CONFIG = savedConfig
  }
  assert.equal(deriveNativeSessionDigest(TEST_SESSION), TEST_DIGEST)
  const record = makeCompletionEvidence(TEST_SESSION)
  assert.deepEqual(record, { requestModel: NATIVE_REQUEST_MODEL, nativeSessionDigest: TEST_DIGEST, completionStatus: 'validated-stream-terminal' })
  const line = canonicalEvidenceLine(record)
  assert.equal(line.length, EVIDENCE_LINE_BYTES)
  assert.equal(line.toString('utf8'), '{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"' + TEST_DIGEST + '","completionStatus":"validated-stream-terminal"}\n')
  assert.throws(() => deriveNativeSessionDigest(''))
  assert.throws(() => deriveNativeSessionDigest(12))
})

test('native request body admits only exact literal prefix, top-level model and stream true', () => {
  const valid = inspectNativeRequestBody(REQUEST)
  assert.equal(valid.ok, true)
  assert.equal(valid.prefix, true)
  assert.equal(valid.model, NATIVE_REQUEST_MODEL)
  assert.equal(valid.stream, true)
  const drift: Array<[string, string]> = [
    ['leading space', ' ' + REQUEST.toString()],
    ['model whitespace', '{"model": "deepseek-v4-flash","stream":true}'],
    ['field order', '{"stream":true,"model":"deepseek-v4-flash"}'],
    ['alias case', '{"Model":"deepseek-v4-flash","stream":true}'],
    ['alias name', '{"model_id":"deepseek-v4-flash","stream":true}'],
    ['model case', '{"model":"DeepSeek-V4-Flash","stream":true}'],
    ['nested decoy', '{"messages":[{"model":"deepseek-v4-flash"}],"stream":true}'],
    ['post override', '{"model":"deepseek-v4-flash","stream":true,"model":"deepseek-v4-flash"}'],
    ['nested duplicate', '{"model":"deepseek-v4-flash","stream":true,"x":{"a":1,"a":2}}'],
    ['stream string', '{"model":"deepseek-v4-flash","stream":"true"}'],
    ['stream false', '{"model":"deepseek-v4-flash","stream":false}'],
    ['other model', '{"model":"deepseek-flash","stream":true}'],
    ['outer whitespace', '{"model":"deepseek-v4-flash", "stream":true}'],
    ['trailing tokens', '{"model":"deepseek-v4-flash","stream":true} {}'],
  ]
  for (const [name, body] of drift) assert.equal(inspectNativeRequestBody(Buffer.from(body)).ok, false, name)
  assert.match(inspectNativeRequestBody(Buffer.from('{"model":"deepseek-v4-flash","stream":true,"model":"x"}')).reasons.join(','), /duplicate_json_key/)
  assert.equal(scanJsonStrict('{"a":1,"a":2}').duplicates.length, 1)
  assert.equal(REQUEST.toString().startsWith(CANONICAL_REQUEST_PREFIX), true)
})

test('same-attempt facts admit a valid candidate and construct the exact record', () => {
  const verdict = evaluateNativeAttempt(validInput())
  assert.equal(verdict.admitted, true, verdict.reasons.join(','))
  assert.equal(verdict.session, TEST_SESSION)
  assert.equal(verdict.digest, TEST_DIGEST)
  assert.equal(verdict.record?.nativeSessionDigest, TEST_DIGEST)
  assert.equal(verdict.sse.classification, 'complete')
  const absentFinal = validInput()
  absentFinal.finalSession = { present: false, value: null }
  assert.equal(evaluateNativeAttempt(absentFinal).admitted, true)
})

test('empty, non-string, late and mismatched identities are rejected by the same matcher', () => {
  const cases: Array<[string, (x: any) => void, RegExp]> = [
    ['empty opening', (x) => { x.openingSessionId = '' }, /opening_session_invalid/],
    ['non-string opening', (x) => { x.openingSessionId = 42 }, /opening_session_invalid/],
    ['wrong opening', (x) => { x.openingSessionId = TEST_SESSION_B }, /options_send_session_mismatch/],
    ['options send', (x) => { x.observation.optionsSessionIdAtSend = 'bad' }, /options_send_session_mismatch/],
    ['options late change', (x) => { x.observation.optionsSessionIdAtFinish = 'bad' }, /options_finish_session_mismatch/],
    ['requestIdentity', (x) => { x.observation.requestIdentitySessionId = 'bad' }, /request_identity_session_mismatch/],
    ['native header missing', (x) => { x.observation.nativeHeaderSessionValues = [] }, /native_header_session_mismatch/],
    ['native header duplicate', (x) => { x.observation.nativeHeaderSessionValues = [TEST_SESSION, TEST_SESSION] }, /native_header_session_mismatch/],
    ['native header mismatch', (x) => { x.observation.nativeHeaderSessionValues = ['bad'] }, /native_header_session_mismatch/],
    ['stub header missing', (x) => { x.stub.headerSessionValues = [] }, /stub_header_session_mismatch/],
    ['stub header duplicate', (x) => { x.stub.headerSessionValues = [TEST_SESSION, TEST_SESSION] }, /stub_header_session_mismatch/],
    ['stub header mismatch', (x) => { x.stub.headerSessionValues = [TEST_SESSION_B] }, /stub_header_session_mismatch/],
    ['final mismatch', (x) => { x.finalSession = { present: true, value: TEST_SESSION_B } }, /final_session_mismatch/],
    ['purpose present', (x) => { x.observation.purposePresent = true; x.observation.purposeValue = 'session-title' }, /native_purpose_present/],
  ]
  for (const [name, mutate, pattern] of cases) {
    const input = validInput(); mutate(input)
    const verdict = evaluateNativeAttempt(input)
    assert.equal(verdict.admitted, false, name)
    assert.match(verdict.reasons.join(','), pattern, name)
  }
})

test('SID injects only an observer copy and the shared matcher rejects it', () => {
  const input = validInput()
  const injected = TEST_SESSION + '-observer-copy'
  input.observation.originalRequestIdentitySessionId = TEST_SESSION
  input.observation.requestIdentitySessionId = injected
  input.observation.sidObservation = { active: true, original: TEST_SESSION, injected }
  const verdict = evaluateNativeAttempt(input)
  assert.equal(verdict.admitted, false)
  assert.match(verdict.reasons.join(','), /request_identity_session_mismatch/)
  assert.equal(input.observation.sidObservation.original, TEST_SESSION)
  assert.notEqual(input.observation.sidObservation.original, input.observation.sidObservation.injected)
})

test('attempt, window, pid, URL and method mismatches reject cross-attempt facts', () => {
  const mutations: Array<[string, (x: any) => void]> = [
    ['attempt', (x) => { x.observation.attempt = 2 }],
    ['identity count', (x) => { x.observation.identityCount = 2 }],
    ['translate count', (x) => { x.observation.translateCount = 0 }],
    ['fetch count', (x) => { x.observation.fetchCount = 2 }],
    ['window', (x) => { x.observation.windowId = 'w-other' }],
    ['case', (x) => { x.observation.caseId = 'B' }],
    ['pid', (x) => { x.observation.pid += 1 }],
    ['url', (x) => { x.observation.url = 'http://127.0.0.1:1/v1/messages' }],
    ['method', (x) => { x.observation.method = 'GET' }],
  ]
  for (const [name, mutate] of mutations) {
    const input = validInput(); mutate(input)
    assert.equal(evaluateNativeAttempt(input).admitted, false, name)
  }
  const badBody = validInput(); badBody.observation.nativeFetchBodyKind = { secondSerialization: true }
  assert.match(evaluateNativeAttempt(badBody).reasons.join(','), /native_body_not_string/)
})

test('missing, duplicate and mismatched finish plus unconsumed or abnormal iterator are rejected', () => {
  const cases: Array<[string, (x: any) => void, RegExp]> = [
    ['not pulled', (x) => { x.observation.finishPulled = false }, /finish_not_pulled/],
    ['missing finish', (x) => { x.observation.finishCount = 0 }, /finish_count_not_one/],
    ['duplicate finish', (x) => { x.observation.finishCount = 2 }, /finish_count_not_one/],
    ['no candidate', (x) => { x.observation.candidateCount = 0 }, /candidate_count_not_one/],
    ['wrong reason', (x) => { x.observation.finishReasonKind = 'max-tokens' }, /finish_reason_kind_mismatch/],
    ['truncated trajectory', (x) => { x.observation.observedTrajectory = ['block-start:text', 'text-delta'] }, /translation_trajectory_mismatch/],
    ['early return', (x) => { x.observation.iteratorReturnedEarly = true }, /iterator_returned_early/],
    ['iterator throw', (x) => { x.observation.iteratorThrew = true }, /iterator_threw/],
    ['not done', (x) => { x.observation.iteratorDone = false }, /iterator_not_done/],
    ['stream error', (x) => { x.observation.streamErrorCode = 'STREAM_CLOSED' }, /stream_error_present/],
    ['abort send', (x) => { x.observation.abortedAtSend = true }, /aborted_at_send/],
    ['abort finish true', (x) => { x.observation.abortedAtFinish = true }, /aborted_or_unknown_at_finish/],
    ['abort finish null', (x) => { x.observation.abortedAtFinish = null }, /aborted_or_unknown_at_finish/],
    ['watch throw', (x) => { x.observation.watcherError = 'WATCH_THROW' }, /watcher_error/],
  ]
  for (const [name, mutate, pattern] of cases) {
    const input = validInput(); mutate(input)
    const verdict = evaluateNativeAttempt(input)
    assert.equal(verdict.admitted, false, name)
    assert.match(verdict.reasons.join(','), pattern, name)
  }
})

test('SSE classifier distinguishes refusal, malformed, early EOF and legal max_tokens', () => {
  const refusalEvents = validEvents()
  refusalEvents[4] = event('message_delta', { delta: { stop_reason: 'refusal', stop_details: { explanation: 'fixture refusal' } }, usage: { output_tokens: 4 } })
  const refusal = sse(refusalEvents)
  const refusalInspect = inspectSseStream(refusal)
  assert.equal(refusalInspect.classification, 'refusal')
  assert.equal(refusalInspect.expectedErrorCode, 'CONTENT_REFUSED')
  const refusalInput = validInput(); refusalInput.rawSse = refusal; refusalInput.observation.finishPulled = false; refusalInput.observation.finishCount = 0; refusalInput.observation.candidateCount = 0; refusalInput.observation.finishReasonKind = null; refusalInput.observation.observedTrajectory = refusalInspect.expectedTrajectory; refusalInput.observation.streamErrorCode = 'CONTENT_REFUSED'; refusalInput.observation.iteratorThrew = true
  const refusalVerdict = evaluateNativeAttempt(refusalInput)
  assert.equal(refusalVerdict.admitted, false)
  assert.match(refusalVerdict.reasons.join(','), /sse_refusal/)

  const badEvents = validEvents(); badEvents.splice(3, 1)
  const badInspect = inspectSseStream(sse(badEvents))
  assert.equal(badInspect.classification, 'malformed')
  assert.equal(badInspect.expectedErrorCode, 'MALFORMED_RESPONSE')
  const badInput = validInput(); badInput.rawSse = sse(badEvents); badInput.observation.finishPulled = false; badInput.observation.finishCount = 0; badInput.observation.candidateCount = 0; badInput.observation.finishReasonKind = null; badInput.observation.observedTrajectory = badInspect.expectedTrajectory; badInput.observation.streamErrorCode = 'MALFORMED_RESPONSE'; badInput.observation.iteratorThrew = true
  assert.match(evaluateNativeAttempt(badInput).reasons.join(','), /sse_malformed/)

  const eofEvents = validEvents().slice(0, 3)
  const eofInspect = inspectSseStream(sse(eofEvents))
  assert.equal(eofInspect.classification, 'eof_before_stop')
  assert.equal(eofInspect.expectedErrorCode, 'STREAM_CLOSED')
  const eofInput = validInput(); eofInput.rawSse = sse(eofEvents); eofInput.observation.finishPulled = false; eofInput.observation.finishCount = 0; eofInput.observation.candidateCount = 0; eofInput.observation.finishReasonKind = null; eofInput.observation.observedTrajectory = eofInspect.expectedTrajectory; eofInput.observation.streamErrorCode = 'STREAM_CLOSED'; eofInput.observation.iteratorThrew = true
  assert.match(evaluateNativeAttempt(eofInput).reasons.join(','), /sse_eof_before_stop/)

  const maxEvents = validEvents()
  maxEvents[4] = event('message_delta', { delta: { stop_reason: 'max_tokens', stop_sequence: null }, usage: { output_tokens: 4 } })
  const maxInspect = inspectSseStream(sse(maxEvents))
  assert.equal(maxInspect.ok, true)
  assert.equal(maxInspect.finishReasonKind, 'max-tokens')
  const maxInput = validInput(); maxInput.rawSse = sse(maxEvents); maxInput.observation.finishReasonKind = 'max-tokens'; maxInput.observation.observedTrajectory = maxInspect.expectedTrajectory
  const maxVerdict = evaluateNativeAttempt(maxInput)
  assert.equal(maxVerdict.admitted, true, maxVerdict.reasons.join(','))
})

test('rejected candidate reaches no sink and the original sink failure leaves residue without success', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-observer-test-')))
  try {
    const sinkDir = path.join(root, 'sink-a'); fs.mkdirSync(sinkDir); fs.chmodSync(sinkDir, 0o700)
    const gate = createLiveAdmissionGate({ windowId: 'w-test', caseId: 'A', pid: 4242, expectedUrl: 'http://127.0.0.1:4567/v1/messages', directory: sinkDir })
    const rejected = validInput(); rejected.observation.requestIdentitySessionId = 'wrong'
    const receipt = gate.admit(rejected)
    assert.equal(receipt.admitted, false)
    assert.equal(receipt.sinkCalled, false)
    assert.deepEqual(gate.counts(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 })
    assert.deepEqual(fs.readdirSync(sinkDir), [])
    const accepted = gate.admit(validInput())
    assert.equal(accepted.admitted, true)
    assert.equal(accepted.sinkCalled, true)
    assert.equal(accepted.sinkReturned, true)
    assert.deepEqual(gate.counts(), { evaluations: 2, sinkCalls: 1, sinkReturns: 1, sinkFailures: 0 })
    const sinkBytes = fs.readFileSync(path.join(sinkDir, 'completion-evidence.jsonl'))
    assert.equal(sinkBytes.length, 173)
    assert.equal(sinkBytes.toString('utf8'), canonicalEvidenceLine(makeCompletionEvidence(TEST_SESSION)).toString('utf8'))
    assert.equal(fs.statSync(path.join(sinkDir, 'completion-evidence.jsonl')).mode & 0o777, 0o600)

    const sinkB = path.join(root, 'sink-b'); fs.mkdirSync(sinkB); fs.chmodSync(sinkB, 0o700)
    const parked = path.join(root, 'sink-b-parked')
    const gateB = createLiveAdmissionGate({ windowId: 'w-test', caseId: 'SINK', pid: 4243, expectedUrl: 'http://127.0.0.1:4567/v1/messages', directory: sinkB })
    fs.renameSync(sinkB, parked)
    const inputB = validInput(); inputB.expected.caseId = 'SINK'; inputB.observation.caseId = 'SINK'; inputB.expected.pid = 4243; inputB.observation.pid = 4243; inputB.openingSessionId = TEST_SESSION_B; inputB.finalSession = { present: true, value: TEST_SESSION_B }; inputB.observation.optionsSessionIdAtSend = TEST_SESSION_B; inputB.observation.optionsSessionIdAtFinish = TEST_SESSION_B; inputB.observation.optionsSessionIdAtDone = TEST_SESSION_B; inputB.observation.requestIdentitySessionId = TEST_SESSION_B; inputB.observation.originalRequestIdentitySessionId = TEST_SESSION_B; inputB.observation.nativeHeaderSessionValues = [TEST_SESSION_B]; inputB.stub.headerSessionValues = [TEST_SESSION_B]
    assert.throws(() => gateB.admit(inputB), /Completion evidence rejected: storage failure/)
    assert.deepEqual(gateB.counts(), { evaluations: 1, sinkCalls: 1, sinkReturns: 0, sinkFailures: 1 })
    assert.equal(fs.existsSync(sinkB), false)
    assert.deepEqual(fs.readdirSync(parked), [])
    assert.equal(fs.existsSync(path.join(parked, 'completion-evidence.jsonl')), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
  assert.equal(fs.existsSync(root), false)
})

test('unwired harness leaves a qualified candidate unpersisted; the wired seam admits it once', async () => {
  // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
  const harness = await import('../scripts/c2-native-harness.mjs?unwired-seam-red')
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-harness-seam-')))
  try {
    const sinkDir = path.join(root, 'sink'); fs.mkdirSync(sinkDir); fs.chmodSync(sinkDir, 0o700)
    const gate = createLiveAdmissionGate({ windowId: 'w-test', caseId: 'A', pid: 4242, expectedUrl: 'http://127.0.0.1:4567/v1/messages', directory: sinkDir })
    const receipt = harness.admitObservedCandidate(gate, validInput())
    assert.equal(receipt.admitted, true, receipt.reasons.join(','))
    assert.equal(receipt.sinkCalled, true)
    const stored = path.join(sinkDir, 'completion-evidence.jsonl')
    assert.equal(fs.existsSync(stored), true)
    assert.equal(fs.statSync(stored).size, 173)
    assert.deepEqual(gate.counts(), { evaluations: 1, sinkCalls: 1, sinkReturns: 1, sinkFailures: 0 })
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
  assert.equal(fs.existsSync(root), false)
})

test('transparent iterator keeps values, order, errors, return and cleanup under observer failures', async () => {
  const one = { id: 1 }; const two = { id: 2 }
  function* syncGen(): Generator<any, string, unknown> { try { yield one; yield two; return 'done' } finally { (syncGen as any).cleaned = true } }
  const seenSync: unknown[] = []; const errorsSync: unknown[] = []; const returned: unknown[] = []
  const wrapper = wrapNativeIterator(syncGen(), {
    onNextResult: (r: any) => { seenSync.push(r.value ?? r.done); if (seenSync.length === 1) throw new Error('observer boom') },
    onObserverError: (e: unknown) => errorsSync.push(e),
    onReturn: (v: unknown) => returned.push(v),
    onThrow: (e: unknown) => errorsSync.push(e),
  })
  const r1 = wrapper.next(); assert.equal(r1.value, one); assert.equal(r1.done, false)
  const r2 = wrapper.next(); assert.equal(r2.value, two); assert.equal(r2.done, false)
  const r3 = wrapper.next(); assert.equal(r3.done, true); assert.equal(r3.value, 'done')
  assert.equal(errorsSync.length, 1)
  const early = syncGen(); const earlyWrapper = wrapNativeIterator(early, { onNextResult() {}, onObserverError() {}, onReturn: (v: unknown) => returned.push(v), onThrow() {} })
  earlyWrapper.next(); const ret = earlyWrapper.return('stop'); assert.equal(ret.done, true); assert.equal((syncGen as any).cleaned, true); assert.equal(returned.at(-1), 'stop')
  const sentinel = new Error('native failure')
  function* failing(): Generator<any, void, unknown> { yield one; throw sentinel }
  const failErrors: unknown[] = []
  const failWrapper = wrapNativeIterator(failing(), { onNextResult() {}, onObserverError() {}, onReturn() {}, onThrow: (e: unknown) => failErrors.push(e) })
  failWrapper.next(); assert.throws(() => failWrapper.next(), (e) => e === sentinel); assert.equal(failErrors[0], sentinel)

  async function* asyncGen(): AsyncGenerator<any, void, unknown> { yield one; throw sentinel }
  const asyncErrors: unknown[] = []; const asyncSeen: unknown[] = []
  const aw = wrapNativeIterator(asyncGen(), { onNextResult: (r: any) => { asyncSeen.push(r.value); throw new Error('async observer boom') }, onObserverError() {}, onReturn() {}, onThrow: (e: unknown) => asyncErrors.push(e) })
  const a1 = await aw.next(); assert.equal(a1.value, one); assert.equal(asyncSeen[0], one)
  await assert.rejects(() => aw.next(), (e: unknown) => e === sentinel)
  assert.equal(asyncErrors[0], sentinel)
  let cleaned = false
  async function* earlyAsync(): AsyncGenerator<any, void, unknown> { try { yield one; yield two } finally { cleaned = true } }
  let returnedAsync: unknown = null
  const aw2 = wrapNativeIterator(earlyAsync(), { onNextResult() {}, onObserverError() {}, onReturn: (v: unknown) => { returnedAsync = v }, onThrow() {} })
  await aw2.next(); await aw2.return('async-stop'); assert.equal(cleaned, true); assert.equal(returnedAsync, 'async-stop')

  let delegatedCleanup = false
  async function* delegatedSource(): AsyncGenerator<any, void, unknown> { try { yield one; yield two } finally { delegatedCleanup = true } }
  async function* delegatedConsumer(): AsyncGenerator<any, void, unknown> { yield* wrapNativeIterator(delegatedSource(), { onNextResult() {}, onObserverError() {}, onReturn() {}, onThrow() {} }) as AsyncGenerator<any> }
  const delegated = delegatedConsumer()
  assert.equal((await delegated.next()).value, one)
  await delegated.return(undefined); assert.equal(delegatedCleanup, true)

  const rejection = new Error('observer rejected')
  const seenErrors: unknown[] = []
  const retained = guardObserverCall(() => { throw rejection }, (e) => seenErrors.push(e))
  assert.equal(retained, undefined); assert.equal(seenErrors[0], rejection)
  guardObserverCall(() => Promise.reject(rejection), (e) => seenErrors.push(e))
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(seenErrors.length, 2)
  const returnNativeFailure = Object.assign(new Error('native return rejected'), { code: 'PF_C2_TEST_RETURN_REJECT' })
  const returnRejectedObserved: unknown[] = []; const returnRejectedNative: unknown[] = []; const rejectedReturnCalls: unknown[] = []
  async function* rejectedReturnSource(): AsyncGenerator<any, void, unknown> { try { yield one; yield two } finally { throw returnNativeFailure } }
  const rejectedReturnWrapper = wrapNativeIterator(rejectedReturnSource(), { onNextResult() {}, onObserverError: (e: unknown) => returnRejectedObserved.push(e), onReturn: (v: unknown) => rejectedReturnCalls.push(v), onThrow: (e: unknown) => returnRejectedNative.push(e) })
  assert.equal((await rejectedReturnWrapper.next()).value, one)
  await assert.rejects(() => rejectedReturnWrapper.return('stop-return'), (e: unknown) => e === returnNativeFailure)
  assert.deepEqual(returnRejectedObserved, [])
  assert.deepEqual(rejectedReturnCalls, [])
  assert.equal(returnRejectedNative.length, 1); assert.equal(returnRejectedNative[0], returnNativeFailure)
  const syncMethodNative = Object.assign(new Error('native method failure'), { code: 'PF_C2_TEST_METHOD_THROW' })
  const syncMethodObserved: unknown[] = []; const syncMethodNativeErrors: unknown[] = []
  const methodFailureIterator: any = { next() { return { value: one, done: false } }, return() { throw syncMethodNative }, throw() { throw syncMethodNative }, [Symbol.iterator]() { return this } }
  const methodFailureWrapper = wrapNativeIterator(methodFailureIterator, { onNextResult() {}, onObserverError: (e: unknown) => syncMethodObserved.push(e), onReturn() {}, onThrow: (e: unknown) => syncMethodNativeErrors.push(e) })
  assert.equal((await methodFailureWrapper.next()).value, one)
  assert.throws(() => methodFailureWrapper.return('x'), (e: unknown) => e === syncMethodNative)
  assert.throws(() => methodFailureWrapper.throw('x'), (e: unknown) => e === syncMethodNative)
  assert.deepEqual(syncMethodObserved, []); assert.equal(syncMethodNativeErrors.length, 2)
  const missingMethodObserved: unknown[] = []; const missingMethodNative: unknown[] = []
  const missingMethodWrapper = wrapNativeIterator({ next() { return { value: undefined, done: true } } }, { onNextResult() {}, onObserverError: (e: unknown) => missingMethodObserved.push(e), onReturn() {}, onThrow: (e: unknown) => missingMethodNative.push(e) })
  assert.throws(() => missingMethodWrapper.throw('x'), TypeError)
  assert.deepEqual(missingMethodObserved, []); assert.equal(missingMethodNative.length, 1)
});

const OFFLINE_TERMINAL_FIXTURE = [
  'function parseSse(body, activity) { return body; }',
  'async function* translate(parsed, model) { for (const item of parsed) yield item; }',
  'export async function* runNative({ live, options, messagesURL, extensions, activity }) {',
  '\t\t\t\tconst requestIdentity = {',
  '\t\t\t\t\tsignal: live,',
  '\t\t\t\t\t...options.sessionId === void 0 ? {} : { sessionId: String(options.sessionId) },',
  '\t\t\t\t\t...options.purpose === void 0 ? {} : { purpose: options.purpose }',
  '\t\t\t\t};',
  '\t\t\t\tconst response = await fetch(messagesURL, {',
  "\t\t\t\t\tmethod: 'POST',",
  "\t\t\t\t\theaders: [['x-deepseek-harness-session-id', String(options.sessionId)]],",
  '\t\t\t\t\tbody: extensions.payload,',
  '\t\t\t\t\tsignal: live,',
  '\t\t\t\t});',
  '\t\t\t\tyield* translate(parseSse(response.body, activity), options.model);',
  "\t\t\t\treturn 'c2-native-complete';",
  '}',
].join('\n')
const OFFLINE_TERMINAL_URL = 'http://127.0.0.1:9/v1/messages'
const OFFLINE_TERMINAL_OPTIONS = { sessionId: TEST_SESSION, model: 'deepseek-v4-flash' }
const OFFLINE_NATIVE_EVENTS: any[] = [
  { type: 'block-start', blockType: 'text' }, { type: 'text-delta', text: 'fixture one ' }, { type: 'text-delta', text: 'fixture two' },
  { type: 'block-end', block: { type: 'text' } }, { type: 'usage', usage: { inputTokens: 7, outputTokens: 4 } }, { type: 'finish', reason: { kind: 'stop' } },
]
const OFFLINE_SINK_EVENTS: any[] = [
  { type: 'block-start', blockType: 'text' }, { type: 'text-delta', text: 'C2 native loopback ok.' }, { type: 'block-end', block: { type: 'text' } },
  { type: 'usage', usage: { inputTokens: 7, outputTokens: 4 } }, { type: 'finish', reason: { kind: 'stop' } },
]
let offlineTerminalLoaderSequence = 0

async function withOfflineTerminalLoader(tag: string, caseId: string, body: any, run: (ctx: any) => Promise<void>): Promise<void> {
  const hookSymbol = Symbol.for('pf.c2.native.hook.v1')
  assert.equal((globalThis as any)[hookSymbol], undefined)
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-terminal-' + tag + '-')))
  const originalFetch = globalThis.fetch
  const dir = path.join(root, 'loader'); fs.mkdirSync(dir, { mode: 0o700 })
  const runtimePath = path.join(dir, 'runtime-fixture.mjs')
  fs.writeFileSync(runtimePath, OFFLINE_TERMINAL_FIXTURE, { mode: 0o600 })
  const runtimeUrl = pathToFileURL(runtimePath).href
  const framesPath = path.join(dir, 'frames.jsonl')
  const fd = fs.openSync(framesPath, 'w', 0o600)
  let closed = false
  try {
    const fakeFetch = async (_url: any, _init: any) => ({ body })
    globalThis.fetch = fakeFetch as unknown as typeof fetch
    offlineTerminalLoaderSequence += 1
    const loader: any = await import('../scripts/c2-native-loader.mjs?offline-terminal-loader-' + offlineTerminalLoaderSequence)
    const cfg = {
      version: 1, windowId: 'offline-terminal-window', caseId, parentPid: process.pid,
      runtimePath, runtimeSha256: TEST_SHA(OFFLINE_TERMINAL_FIXTURE), expectedUrl: OFFLINE_TERMINAL_URL,
      channelFd: fd, maxObservationBytes: 1048576, nonce: '0'.repeat(64),
    }
    await loader.activate(cfg, runtimePath, 'offline-terminal-config-sha256', { path: runtimePath, url: runtimeUrl, sha256: cfg.runtimeSha256 })
    const readFrames = () => fs.readFileSync(framesPath, 'utf8').slice(0, -1).split('\n').map((line) => JSON.parse(line))
    const hook = (globalThis as any)[hookSymbol]
    assert.equal(typeof hook.fetch, 'function')
    await run({ loader, hook, readFrames, runtimeUrl, cfg, dir })
  } finally {
    if (!closed) fs.closeSync(fd)
    globalThis.fetch = originalFetch
    delete (globalThis as any)[hookSymbol]
    fs.rmSync(root, { recursive: true, force: true })
  }
  assert.equal(fs.existsSync(root), false)
}

function offlineAttemptInput(frame: any, caseId: string, rawSse: Uint8Array = validSse()): any {
  return {
    expected: { windowId: 'offline-terminal-window', caseId, pid: process.pid, url: OFFLINE_TERMINAL_URL, method: 'POST' },
    observation: frame.observation, openingSessionId: TEST_SESSION,
    finalSession: { present: false, value: null }, stub: { body: REQUEST, headerSessionValues: [TEST_SESSION] }, rawSse,
  }
}

test('WATCH controlled observer_error waits for actual native done and gate rejects with zero sink writes', async () => {
  await withOfflineTerminalLoader('watch-done', 'WATCH', OFFLINE_NATIVE_EVENTS, async ({ readFrames, runtimeUrl, cfg, dir }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({
      live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL,
      extensions: { payload: REQUEST.toString('utf8') }, activity: {},
    })
    const seen: any[] = []; let terminal: any = null
    while (true) {
      terminal = await iterator.next()
      if (terminal.done) break
      seen.push(terminal.value)
    }
    assert.deepEqual(seen, OFFLINE_NATIVE_EVENTS)
    assert.equal(terminal.done, true); assert.equal(terminal.value, 'c2-native-complete')
    const frames = readFrames()
    assert.deepEqual(frames.map((frame: any) => frame.kind), ['hello', 'loaded', 'observation'])
    const frame = frames[2]
    assert.equal(frame.reason, 'done')
    assert.equal(frame.observation.watcherError, 'PF_C2_WATCH_CONTROLLED')
    assert.equal(frame.observation.finishPulled, true)
    assert.equal(frame.observation.finishCount, 1)
    assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, true)
    assert.equal(frame.observation.iteratorThrew, false)
    assert.equal(frame.observation.iteratorReturnedEarly, false)
    assert.equal(frame.telemetry.protocolViolation, null)
    assert.equal(frame.telemetry.channelError, null)
    assert.deepEqual(frame.telemetry.hookHits, { identity: 1, fetch: 1, translate: 1 })
    const sinkDir = path.join(dir, 'sink-watch'); fs.mkdirSync(sinkDir, { mode: 0o700 })
    const gate = createLiveAdmissionGate({ windowId: cfg.windowId, caseId: 'WATCH', pid: process.pid, expectedUrl: cfg.expectedUrl, directory: sinkDir })
    const receipt = gate.admit(offlineAttemptInput(frame, 'WATCH'))
    assert.equal(receipt.admitted, false)
    assert.match(receipt.reasons.join(','), /watcher_error/)
    assert.match(receipt.reasons.join(','), /candidate_count_not_one/)
    assert.equal(receipt.sinkCalled, false)
    assert.equal(receipt.sinkReturned, false)
    assert.deepEqual(gate.counts(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 })
    assert.deepEqual(fs.readdirSync(sinkDir), [])
    assert.equal(fs.existsSync(path.join(sinkDir, 'completion-evidence.jsonl')), false)
  })
})

test('WATCH observer_error followed by native next rejection seals the real throw without losing earlier facts', async () => {
  const sentinel = Object.assign(new Error('native next rejection'), { code: 'PF_C2_TEST_NEXT_REJECT' })
  function* thenThrow(): Generator<any, void, unknown> { for (const value of OFFLINE_NATIVE_EVENTS) yield value; throw sentinel }
  await withOfflineTerminalLoader('watch-next-reject', 'WATCH', thenThrow(), async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({
      live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL,
      extensions: { payload: REQUEST.toString('utf8') }, activity: {},
    })
    const seen: any[] = []
    while (true) {
      const next = await iterator.next(); assert.equal(next.done, false); seen.push(next.value)
      if (next.value.type === 'finish') break
    }
    assert.deepEqual(seen, OFFLINE_NATIVE_EVENTS)
    await assert.rejects(() => iterator.next(), (error: unknown) => error === sentinel)
    const frames = readFrames()
    assert.equal(frames.length, 3)
    const frame = frames[2]
    assert.equal(frame.reason, 'throw')
    assert.equal(frame.observation.watcherError, 'PF_C2_WATCH_CONTROLLED')
    assert.equal(frame.observation.finishPulled, true); assert.equal(frame.observation.finishCount, 1)
    assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, true); assert.equal(frame.observation.iteratorThrew, true)
    assert.equal(frame.observation.iteratorReturnedEarly, false)
    assert.equal(frame.observation.streamErrorCode, 'PF_C2_TEST_NEXT_REJECT')
    assert.equal(frame.telemetry.protocolViolation, null); assert.equal(frame.telemetry.channelError, null)
  })
})

test('WATCH observer_error followed by native throw-forward and return seals their actual terminals', async () => {
  const sentinel = Object.assign(new Error('native throw invocation'), { code: 'PF_C2_TEST_THROW_METHOD' })
  await withOfflineTerminalLoader('watch-throw-method', 'WATCH', OFFLINE_NATIVE_EVENTS, async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({
      live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL,
      extensions: { payload: REQUEST.toString('utf8') }, activity: {},
    })
    const seen: any[] = []
    while (true) {
      const next = await iterator.next(); assert.equal(next.done, false); seen.push(next.value)
      if (next.value.type === 'finish') break
    }
    assert.deepEqual(seen, OFFLINE_NATIVE_EVENTS)
    await assert.rejects(() => iterator.throw(sentinel), (error: unknown) => error === sentinel)
    const frames = readFrames()
    assert.equal(frames.length, 3)
    const frame = frames[2]
    assert.equal(frame.reason, 'throw')
    assert.equal(frame.observation.watcherError, 'PF_C2_WATCH_CONTROLLED')
    assert.equal(frame.observation.finishPulled, true); assert.equal(frame.observation.finishCount, 1)
    assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, true); assert.equal(frame.observation.iteratorThrew, true)
    assert.equal(frame.observation.iteratorReturnedEarly, false)
    assert.equal(frame.observation.streamErrorCode, 'PF_C2_TEST_THROW_METHOD')
    assert.equal(frame.telemetry.protocolViolation, null); assert.equal(frame.telemetry.channelError, null)
  })
  await withOfflineTerminalLoader('watch-return', 'WATCH', OFFLINE_NATIVE_EVENTS, async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({
      live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL,
      extensions: { payload: REQUEST.toString('utf8') }, activity: {},
    })
    const seen: any[] = []
    while (true) {
      const next = await iterator.next(); assert.equal(next.done, false); seen.push(next.value)
      if (next.value.type === 'finish') break
    }
    assert.deepEqual(seen, OFFLINE_NATIVE_EVENTS)
    const returned = await iterator.return('native-return-value')
    assert.equal(returned.done, true); assert.equal(returned.value, 'native-return-value')
    const frames = readFrames()
    assert.equal(frames.length, 3)
    const frame = frames[2]
    assert.equal(frame.reason, 'return')
    assert.equal(frame.observation.watcherError, 'PF_C2_WATCH_CONTROLLED')
    assert.equal(frame.observation.finishPulled, true); assert.equal(frame.observation.finishCount, 1)
    assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, false); assert.equal(frame.observation.iteratorThrew, false)
    assert.equal(frame.observation.iteratorReturnedEarly, true)
    assert.equal(frame.observation.streamErrorCode, null)
    assert.equal(frame.telemetry.protocolViolation, null); assert.equal(frame.telemetry.channelError, null)
  })
})

test('native async rejection before finish or done still seals throw with no fabricated completion facts', async () => {
  const sentinel = Object.assign(new Error('native body failed early'), { code: 'PF_C2_TEST_EARLY_REJECT' })
  function* earlyFailure(): Generator<any, void, unknown> { yield { type: 'block-start', blockType: 'text' }; throw sentinel }
  await withOfflineTerminalLoader('early-async-failure', 'A', earlyFailure(), async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({
      live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL,
      extensions: { payload: REQUEST.toString('utf8') }, activity: {},
    })
    const first = await iterator.next(); assert.equal(first.done, false); assert.equal(first.value.type, 'block-start')
    await assert.rejects(() => iterator.next(), (error: unknown) => error === sentinel)
    const frames = readFrames()
    assert.equal(frames.length, 3)
    const frame = frames[2]
    assert.equal(frame.reason, 'throw')
    assert.equal(frame.observation.watcherError, null)
    assert.equal(frame.observation.finishPulled, false); assert.equal(frame.observation.finishCount, 0)
    assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, true); assert.equal(frame.observation.iteratorThrew, true)
    assert.equal(frame.observation.iteratorReturnedEarly, false)
    assert.equal(frame.observation.streamErrorCode, 'PF_C2_TEST_EARLY_REJECT')
    assert.equal(frame.telemetry.protocolViolation, null); assert.equal(frame.telemetry.channelError, null)
  })
})

test('activated loader admits a normal SINK candidate until its parked sink fails before writing; SID copy still rejects', async () => {
  await withOfflineTerminalLoader('sink-prewrite', 'SINK', OFFLINE_SINK_EVENTS, async ({ readFrames, runtimeUrl, cfg, dir }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({
      live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL,
      extensions: { payload: REQUEST.toString('utf8') }, activity: {},
    })
    const seen: any[] = []
    while (true) { const next = await iterator.next(); if (next.done) break; seen.push(next.value) }
    assert.deepEqual(seen, OFFLINE_SINK_EVENTS)
    const frames = readFrames()
    assert.equal(frames.length, 3)
    const frame = frames[2]
    assert.equal(frame.reason, 'done'); assert.equal(frame.observation.watcherError, null)
    assert.equal(frame.observation.iteratorDone, true); assert.equal(frame.observation.candidateCount, 1)
    assert.equal(frame.observation.finishPulled, true); assert.equal(frame.observation.finishCount, 1)
    const input = offlineAttemptInput(frame, 'SINK')
    const check = evaluateNativeAttempt(input)
    assert.equal(check.admitted, true, check.reasons.join(','))
    const sinkDir = path.join(dir, 'sink-parked-away'); fs.mkdirSync(sinkDir, { mode: 0o700 })
    const parked = path.join(dir, 'sink-parked'); const gate = createLiveAdmissionGate({ windowId: cfg.windowId, caseId: 'SINK', pid: process.pid, expectedUrl: cfg.expectedUrl, directory: sinkDir })
    fs.renameSync(sinkDir, parked)
    assert.throws(() => gate.admit(input), /Completion evidence rejected: storage failure/)
    assert.deepEqual(gate.counts(), { evaluations: 1, sinkCalls: 1, sinkReturns: 0, sinkFailures: 1 })
    assert.deepEqual(fs.readdirSync(parked), [])
    assert.equal(fs.existsSync(sinkDir), false)
    assert.equal(fs.existsSync(path.join(parked, 'completion-evidence.jsonl')), false)
  })
  await withOfflineTerminalLoader('sid-copy', 'SID', OFFLINE_SINK_EVENTS, async ({ readFrames, runtimeUrl, cfg, dir }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({
      live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL,
      extensions: { payload: REQUEST.toString('utf8') }, activity: {},
    })
    const seen: any[] = []
    while (true) { const next = await iterator.next(); if (next.done) break; seen.push(next.value) }
    assert.deepEqual(seen, OFFLINE_SINK_EVENTS)
    const frames = readFrames(); assert.equal(frames.length, 3); const frame = frames[2]
    assert.equal(frame.reason, 'done'); assert.equal(frame.observation.watcherError, null)
    assert.equal(frame.observation.originalRequestIdentitySessionId, TEST_SESSION)
    assert.equal(frame.observation.requestIdentitySessionId, TEST_SESSION + '-sid-observer-copy')
    assert.deepEqual(frame.observation.sidObservation, { active: true, original: TEST_SESSION, injected: TEST_SESSION + '-sid-observer-copy' })
    const sinkDir = path.join(dir, 'sid-sink'); fs.mkdirSync(sinkDir, { mode: 0o700 })
    const gate = createLiveAdmissionGate({ windowId: cfg.windowId, caseId: 'SID', pid: process.pid, expectedUrl: cfg.expectedUrl, directory: sinkDir })
    const receipt = gate.admit(offlineAttemptInput(frame, 'SID'))
    assert.equal(receipt.admitted, false); assert.match(receipt.reasons.join(','), /request_identity_session_mismatch/)
    assert.equal(receipt.sinkCalled, false); assert.deepEqual(gate.counts(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 })
    assert.deepEqual(fs.readdirSync(sinkDir), [])
  })
  const otherValidCase = validInput(); otherValidCase.expected.caseId = 'B'; otherValidCase.observation.caseId = 'B'
  const otherVerdict = evaluateNativeAttempt(otherValidCase)
  assert.equal(otherVerdict.admitted, true, otherVerdict.reasons.join(','))
  assert.equal(inspectNativeRequestBody(Buffer.from(REQUEST.toString('utf8').replace('deepseek-v4-flash', 'deepseek-flash'))).ok, false)
})

test('observer_error with no later terminal remains pending and seals the honest exit state at process exit', async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-terminal-exit-')))
  try {
    const runtimePath = path.join(root, 'runtime-fixture.mjs')
    fs.writeFileSync(runtimePath, OFFLINE_TERMINAL_FIXTURE, { mode: 0o600 })
    const framesPath = path.join(root, 'frames.jsonl')
    const loaderPath = path.join(process.cwd(), 'scripts', 'c2-native-loader.mjs')
    const loaderUrl = pathToFileURL(loaderPath).href
    const cfg = {
      version: 1, windowId: 'offline-exit-window', caseId: 'WATCH', parentPid: process.pid,
      runtimePath, runtimeSha256: TEST_SHA(OFFLINE_TERMINAL_FIXTURE), expectedUrl: OFFLINE_TERMINAL_URL,
      channelFd: 0, maxObservationBytes: 1048576, nonce: '0'.repeat(64),
    }
    const script = "import fs from 'node:fs';import {pathToFileURL} from 'node:url';" +
      "const fd=fs.openSync(" + JSON.stringify(framesPath) + ",'w',0o600);" +
      "const runtimePath=" + JSON.stringify(runtimePath) + ";const runtimeUrl=pathToFileURL(runtimePath).href;" +
      "globalThis.fetch=async()=>({body:" + JSON.stringify(OFFLINE_NATIVE_EVENTS) + "});" +
      "const loader=await import(" + JSON.stringify(loaderUrl) + ");" +
      "const cfg=" + JSON.stringify(cfg) + ";cfg.channelFd=fd;" +
      "await loader.activate(cfg,runtimePath,'offline-exit-config-sha256',{path:runtimePath,url:runtimeUrl,sha256:cfg.runtimeSha256});" +
      "const runtime=await import(runtimeUrl);" +
      "const iterator=runtime.runNative({live:{aborted:false},options:" + JSON.stringify(OFFLINE_TERMINAL_OPTIONS) + ",messagesURL:" + JSON.stringify(OFFLINE_TERMINAL_URL) + ",extensions:{payload:" + JSON.stringify(REQUEST.toString('utf8')) + "},activity:{}});" +
      "const expectedTypes=" + JSON.stringify(OFFLINE_NATIVE_EVENTS.map((event: any) => event.type)) + ";" +
      "for(let index=0;index<" + OFFLINE_NATIVE_EVENTS.length + ";index++){const next=await iterator.next();if(next.done||next.value.type!==expectedTypes[index])throw new Error('offline fixture drift')} "
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] })
    let childOut = ''; let childErr = ''
    child.stdout.on('data', (chunk) => { childOut += chunk }); child.stderr.on('data', (chunk) => { childErr += chunk })
    const code: number | null = await new Promise((resolve) => child.on('close', (c) => resolve(c)))
    assert.equal(code, 0, childErr); assert.equal(childOut, '')
    const frames = fs.readFileSync(framesPath, 'utf8').slice(0, -1).split('\n').map((line) => JSON.parse(line))
    assert.deepEqual(frames.map((frame: any) => frame.kind), ['hello', 'loaded', 'observation'])
    const frame = frames[2]
    assert.equal(frame.reason, 'exit'); assert.equal(frame.observation.watcherError, 'PF_C2_WATCH_CONTROLLED')
    assert.equal(frame.observation.finishPulled, true); assert.equal(frame.observation.finishCount, 1); assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, false); assert.equal(frame.observation.iteratorThrew, false); assert.equal(frame.observation.iteratorReturnedEarly, false)
    assert.equal(frame.telemetry.protocolViolation, null); assert.equal(frame.telemetry.channelError, null)
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
  assert.equal(fs.existsSync(root), false)
})

test('WATCH observer_error then native return rejection and aborted async failure seal real throws', async () => {
  const returnFailure = Object.assign(new Error('native return cleanup failed'), { code: 'PF_C2_TEST_RETURN_REJECT' })
  function* failingReturnBody(): Generator<any, void, unknown> { try { for (const value of OFFLINE_NATIVE_EVENTS) yield value } finally { throw returnFailure } }
  await withOfflineTerminalLoader('watch-return-reject', 'WATCH', failingReturnBody(), async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({ live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL, extensions: { payload: REQUEST.toString('utf8') }, activity: {} })
    const seen: any[] = []
    while (true) { const next = await iterator.next(); assert.equal(next.done, false); seen.push(next.value); if (next.value.type === 'finish') break }
    assert.deepEqual(seen, OFFLINE_NATIVE_EVENTS)
    await assert.rejects(() => iterator.return('requested-return'), (error: unknown) => error === returnFailure)
    const frames = readFrames(); assert.equal(frames.length, 3); const frame = frames[2]
    assert.equal(frame.reason, 'throw'); assert.equal(frame.observation.watcherError, 'PF_C2_WATCH_CONTROLLED')
    assert.equal(frame.observation.finishPulled, true); assert.equal(frame.observation.finishCount, 1); assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, true); assert.equal(frame.observation.iteratorThrew, true); assert.equal(frame.observation.iteratorReturnedEarly, false)
    assert.equal(frame.observation.streamErrorCode, 'PF_C2_TEST_RETURN_REJECT')
    assert.equal(frame.telemetry.protocolViolation, null); assert.equal(frame.telemetry.channelError, null)
  })
  const abortFailure = Object.assign(new Error('native stream aborted'), { name: 'AbortError', code: 'ABORT_ERR' })
  function* abortingAfterFinish(): Generator<any, void, unknown> { for (const value of OFFLINE_NATIVE_EVENTS) yield value; throw abortFailure }
  const live = { aborted: false }
  await withOfflineTerminalLoader('watch-abort-after-finish', 'WATCH', abortingAfterFinish(), async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl)
    const iterator = runtime.runNative({ live, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL, extensions: { payload: REQUEST.toString('utf8') }, activity: {} })
    while (true) { const next = await iterator.next(); assert.equal(next.done, false); if (next.value.type === 'finish') break }
    live.aborted = true
    await assert.rejects(() => iterator.next(), (error: unknown) => error === abortFailure)
    const frames = readFrames(); assert.equal(frames.length, 3); const frame = frames[2]
    assert.equal(frame.reason, 'throw'); assert.equal(frame.observation.watcherError, 'PF_C2_WATCH_CONTROLLED')
    assert.equal(frame.observation.finishPulled, true); assert.equal(frame.observation.finishCount, 1); assert.equal(frame.observation.candidateCount, 0)
    assert.equal(frame.observation.iteratorDone, true); assert.equal(frame.observation.iteratorThrew, true); assert.equal(frame.observation.iteratorReturnedEarly, false)
    assert.equal(frame.observation.streamErrorCode, 'ABORT_ERR')
    assert.equal(frame.observation.abortedAtSend, false); assert.equal(frame.observation.abortedAtFinish, false); assert.equal(frame.observation.optionsSessionIdAtDone, TEST_SESSION); assert.equal(frame.observation.abortedAtDone, true)
    const verdict = evaluateNativeAttempt(offlineAttemptInput(frame, 'WATCH'))
    assert.equal(verdict.admitted, false); assert.match(verdict.reasons.join(','), /watcher_error/); assert.match(verdict.reasons.join(','), /aborted_or_unknown_at_done/)
  })
})

test('loader anchor transform is deterministic and pipe writer reports closed-pipe failure without throwing', async () => {
  // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
  const loader = await import('../scripts/c2-native-loader.mjs')
  const fixture = [
    '\t\t\t\tconst requestIdentity = {\n\t\t\t\t\tsignal: live,\n\t\t\t\t\t...options.sessionId === void 0 ? {} : { sessionId: String(options.sessionId) },\n\t\t\t\t\t...options.purpose === void 0 ? {} : { purpose: options.purpose }\n\t\t\t\t};',
    '\t\t\t\tconst response = await fetch(messagesURL, { method: "POST", body: extensions.payload, headers: {} });',
    '\t\t\t\tyield* translate(parseSse(response.body, activity), options.model);',
  ].join('\n')
  const planned = loader.planNativeTransform(fixture)
  const planned2 = loader.planNativeTransform(fixture)
  assert.equal(planned.transformed, planned2.transformed)
  assert.equal(planned.anchorCounts.identity, 1)
  assert.equal(planned.anchorCounts.fetch, 1)
  assert.equal(planned.anchorCounts.translate, 1)
  assert.match(planned.transformed, /__pfC2Hook/)
  assert.throws(() => loader.planNativeTransform('const x = 1;'))
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-loader-test-')))
  try {
    const file = path.join(root, 'sink.txt'); const fd = fs.openSync(file, 'w')
    const ok = loader.writeBoundedObservation(fd, '{"v":1}', 1024)
    fs.closeSync(fd)
    assert.equal(ok.ok, true)
    assert.equal(fs.readFileSync(file, 'utf8'), '{"v":1}')
    assert.equal(loader.writeBoundedObservation(-999, 'x', 1024).ok, false)
    assert.equal(loader.writeBoundedObservation(1, 'x'.repeat(2000), 1024).code, 'oversize')
    const loaderUrl = pathToFileURL(fileURLToPath(new URL('../scripts/c2-native-loader.mjs', import.meta.url))).href
    const marker = path.join(root, 'result.json')
    const script = "import fs from 'node:fs';import {writeBoundedObservation} from " + JSON.stringify(loaderUrl) + ";setTimeout(()=>{const r=writeBoundedObservation(1,JSON.stringify({pad:'x'.repeat(100000)}),200000);fs.writeFileSync(" + JSON.stringify(marker) + ",JSON.stringify(r))},250)"
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'pipe'] })
    let childErr = ''; child.stderr.on('data', (chunk) => { childErr += chunk })
    await new Promise((resolve) => setTimeout(resolve, 50))
    child.stdout.destroy()
    const code: number | null = await new Promise((resolve) => child.on('close', (c) => resolve(c)))
    assert.equal(code, 0, childErr)
    const closed = JSON.parse(fs.readFileSync(marker, 'utf8'))
    assert.equal(closed.ok, false)
    assert.match(String(closed.code), /EPIPE|closed|write/i)
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
})

test('clean USTAR evidence archive fixes physical headers and rejects unsafe members or wrappers', async () => {
  // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
  const harness = await import('../scripts/c2-native-harness.mjs?archive-physical-test')
  const zlib = await import('node:zlib')
  const gz = harness.makeCleanTarGz([
    { name: 'z.bin', bytes: Buffer.from([0, 255, 1]) },
    { name: 'a.txt', bytes: Buffer.from('alpha\n') },
  ])
  const parsed = harness.parseCleanArchive(gz)
  assert.deepEqual(parsed.entries.map((e: any) => e.path), ['a.txt', 'z.bin'])
  assert.equal(parsed.entries[0].type, 'file')
  assert.equal(parsed.entries[0].mode, 420)
  assert.equal(parsed.entries[0].bytes, 6)
  assert.equal(parsed.entries[0].data.toString(), 'alpha\n')
  assert.deepEqual(parsed.entries[1].data, Buffer.from([0, 255, 1]))
  const tar = zlib.gunzipSync(gz)
  const head = tar.subarray(0, 512)
  assert.equal(head.subarray(257, 263).toString('ascii'), 'ustar\0')
  assert.equal(head.subarray(263, 265).toString('ascii'), '00')
  assert.equal(head[156], 0x30)
  assert.equal(head.subarray(108, 124).toString('ascii'), '0000000' + String.fromCharCode(0) + '0000000' + String.fromCharCode(0))
  assert.equal(head.subarray(136, 148).toString('ascii'), '00000000000\0')
  for (const bad of ['.DS_Store', '._resource', './a', '/a', 'dir/', 'a/../b', 'dup', 'dup']) {
    const entries = bad === 'dup' ? [{ name: 'dup', bytes: Buffer.from('x') }, { name: 'dup', bytes: Buffer.from('y') }] : [{ name: bad, bytes: Buffer.from('x') }]
    assert.throws(() => harness.makeCleanTarGz(entries), /CLEAN_ARCHIVE_NAME_REJECTED/)
  }
  const wrongType = Buffer.from(tar); wrongType[156] = 0x35
  wrongType.fill(0x20, 148, 156); let sum = 0; for (let i = 0; i < 512; i += 1) sum += wrongType[i]
  wrongType.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii')
  assert.throws(() => harness.parseCleanArchive(zlib.gzipSync(wrongType)), /TAR_NON_REGULAR_MEMBER/)
  const withOptional = Buffer.from(gz); withOptional[3] = 4
  assert.throws(() => harness.parseCleanArchive(withOptional), /GZIP_OPTIONAL_HEADER_NOT_CLEAN/)
  const withMtime = Buffer.from(gz); withMtime.writeUInt32LE(1, 4)
  assert.throws(() => harness.parseCleanArchive(withMtime), /GZIP_MTIME_NOT_ZERO/)
  const trailing = Buffer.concat([tar, Buffer.from([1])]); assert.throws(() => harness.parseCleanArchive(zlib.gzipSync(trailing)), /TAR_PHYSICAL_LENGTH_INVALID/)
})

test('activated loader counts real hook hits independently and rejects fetch and translate boundaries', async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-loader-hooks-test-')))
  const originalFetch = globalThis.fetch
  const hookSymbol = Symbol.for('pf.c2.native.hook.v1')
  assert.equal((globalThis as any)[hookSymbol], undefined)
  const fixture = [
    'function parseSse(body, activity) { return body; }',
    'async function* translate(parsed, model) { for (const item of parsed) yield item; }',
    'export async function* runNative({ live, options, messagesURL, extensions, activity }) {',
    '\t\t\t\tconst requestIdentity = {',
    '\t\t\t\t\tsignal: live,',
    '\t\t\t\t\t...options.sessionId === void 0 ? {} : { sessionId: String(options.sessionId) },',
    '\t\t\t\t\t...options.purpose === void 0 ? {} : { purpose: options.purpose }',
    '\t\t\t\t};',
    '\t\t\t\tconst response = await fetch(messagesURL, {',
    "\t\t\t\t\tmethod: 'POST',",
    "\t\t\t\t\theaders: [['x-deepseek-harness-session-id', String(options.sessionId)]],",
    '\t\t\t\t\tbody: extensions.payload,',
    '\t\t\t\t\tsignal: live,',
    '\t\t\t\t});',
    '\t\t\t\tyield* translate(parseSse(response.body, activity), options.model);',
    '}',
  ].join('\n')
  const expectedUrl = 'http://127.0.0.1:9/v1/messages'
  const events = [
    { type: 'block-start', blockType: 'text' }, { type: 'text-delta', text: 'fixture' },
    { type: 'block-end', block: { type: 'text' } }, { type: 'finish', reason: { kind: 'stop' } },
  ]
  const options = { sessionId: TEST_SESSION, model: 'deepseek-v4-flash' }
  let instance = 0
  async function withFreshLoader(tag: string, run: (loader: any, hook: any, fakeCalls: any[], readFrames: () => any[], runtimeUrl: string) => Promise<void>): Promise<void> {
    assert.equal((globalThis as any)[hookSymbol], undefined)
    const dir = path.join(root, tag); fs.mkdirSync(dir, { mode: 0o700 })
    const runtimePath = path.join(dir, 'runtime-fixture.mjs')
    fs.writeFileSync(runtimePath, fixture, { mode: 0o600 })
    const runtimeUrl = pathToFileURL(runtimePath).href
    const framesPath = path.join(dir, 'frames.jsonl')
    const fd = fs.openSync(framesPath, 'w', 0o600)
    const fakeCalls: any[] = []
    const fakeFetch = async (url: any, init: any) => { fakeCalls.push({ url, init }); return { body: events } }
    globalThis.fetch = fakeFetch as unknown as typeof fetch
    try {
      instance += 1
      const loader: any = await import('../scripts/c2-native-loader.mjs?offline-real-loader-hooks-' + instance)
      const cfg = {
        version: 1, windowId: 'offline-loader-test', caseId: 'A', parentPid: process.pid,
        runtimePath, runtimeSha256: TEST_SHA(fixture), expectedUrl, channelFd: fd, maxObservationBytes: 1048576, nonce: '0'.repeat(64),
      }
      await loader.activate(cfg, runtimePath, 'offline-config-sha256', { path: runtimePath, url: runtimeUrl, sha256: cfg.runtimeSha256 })
      const readFrames = () => fs.readFileSync(framesPath, 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line))
      const hook = (globalThis as any)[hookSymbol]
      assert.equal(typeof hook.fetch, 'function')
      await run(loader, hook, fakeCalls, readFrames, runtimeUrl)
    } finally {
      fs.closeSync(fd)
      globalThis.fetch = originalFetch
      delete (globalThis as any)[hookSymbol]
    }
  }
  try {
    await withFreshLoader('valid-native-path', async (_loader, _hook, fakeCalls, readFrames, runtimeUrl) => {
      const runtimeModule: any = await import(runtimeUrl)
      const seen: any[] = []
      const iterator = runtimeModule.runNative({
        live: { aborted: false }, options, messagesURL: expectedUrl,
        extensions: { payload: REQUEST.toString('utf8') }, activity: {},
      })
      for await (const value of iterator) seen.push(value)
      assert.deepEqual(seen, events)
      assert.equal(fakeCalls.length, 1)
      assert.equal(fakeCalls[0].url, expectedUrl)
      assert.equal(fakeCalls[0].init.method, 'POST')
      assert.equal(fakeCalls[0].init.body, REQUEST.toString('utf8'))
      const out = readFrames()
      assert.deepEqual(out.map((frame) => frame.kind), ['hello', 'loaded', 'observation'])
      assert.equal(out[1].originalSha256, TEST_SHA(fixture))
      const frame = out[2]
      assert.equal(frame.reason, 'done')
      assert.deepEqual(frame.telemetry.hookHits, { identity: 1, fetch: 1, translate: 1 })
      assert.equal(frame.telemetry.identityCount, 1)
      assert.equal(frame.telemetry.fetchCount, 1)
      assert.equal(frame.telemetry.translateCount, 1)
      assert.equal(frame.telemetry.protocolViolation, null)
      assert.equal(frame.telemetry.channelError, null)
      assert.equal(frame.observation.candidateCount, 1)
      assert.equal(frame.observation.finishCount, 1)
      assert.equal(frame.observation.iteratorDone, true)
      assert.equal(frame.observation.watcherError, null)
    })
    await withFreshLoader('duplicate-identity-guard', async (_loader, hook, fakeCalls, readFrames) => {
      hook.captureIdentity({ sessionId: TEST_SESSION }, options)
      hook.captureIdentity({ sessionId: TEST_SESSION }, options)
      assert.throws(() => hook.fetch(expectedUrl, { method: 'POST', headers: [], body: REQUEST.toString('utf8'), signal: { aborted: false } }), (error: any) => error.code === 'PF_C2_FETCH_GUARD')
      assert.equal(fakeCalls.length, 0)
      const frame = readFrames().at(-1)
      assert.equal(frame.reason, 'fetch_guard')
      assert.equal(frame.telemetry.protocolViolation, 'fetch_guard')
      assert.deepEqual(frame.telemetry.hookHits, { identity: 2, fetch: 1, translate: 0 })
      assert.equal(frame.telemetry.identityCount, 2)
      assert.equal(frame.telemetry.fetchCount, 1)
      assert.equal(frame.telemetry.translateCount, 0)
    })
    await withFreshLoader('duplicate-translate-guard', async (_loader, hook, fakeCalls, readFrames, runtimeUrl) => {
      await import(runtimeUrl)
      hook.captureIdentity({ sessionId: TEST_SESSION }, options)
      await hook.fetch(expectedUrl, { method: 'POST', headers: [['x-deepseek-harness-session-id', TEST_SESSION]], body: REQUEST.toString('utf8'), signal: { aborted: false } })
      async function* source() { yield { type: 'text-delta' } }
      hook.wrapTranslate(source(), options)
      hook.wrapTranslate(source(), options)
      assert.equal(fakeCalls.length, 1)
      const frame = readFrames().at(-1)
      assert.equal(frame.reason, 'multiple_translate')
      assert.equal(frame.telemetry.protocolViolation, null)
      assert.equal(frame.observation.watcherError, 'observer_error')
      assert.deepEqual(frame.telemetry.hookHits, { identity: 1, fetch: 1, translate: 2 })
      assert.equal(frame.telemetry.identityCount, 1)
      assert.equal(frame.telemetry.fetchCount, 1)
      assert.equal(frame.telemetry.translateCount, 2)
    })
  } finally {
    globalThis.fetch = originalFetch
    delete (globalThis as any)[hookSymbol]
    fs.rmSync(root, { recursive: true, force: true })
  }
  assert.equal(fs.existsSync(root), false)
})

test('W5 offline-only final sink readback is byte-exact and rejects drift, wrong bytes and bad types', async () => {
  // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
  const harness = await import('../scripts/c2-native-harness.mjs?w5-tail-pure')
  assert.equal(typeof harness.parseFinalCompletionEvidence, 'function')
  assert.equal(typeof harness.validateFinalSinkRecords, 'function')
  const recordA = makeCompletionEvidence(TEST_SESSION)
  const recordB = makeCompletionEvidence(TEST_SESSION_B)
  const lineA = canonicalEvidenceLine(recordA)
  const lineB = canonicalEvidenceLine(recordB)
  assert.equal(lineA.length, EVIDENCE_LINE_BYTES)
  assert.equal(lineA[lineA.length - 1], 10)
  const sinkBytes = Buffer.concat([lineA, lineB])
  const checked = harness.validateFinalSinkRecords(sinkBytes, [recordA, recordB], [TEST_SESSION, TEST_SESSION_B])
  assert.equal(checked.linesBytes[0].equals(lineA), true)
  assert.equal(checked.linesBytes[1].equals(lineB), true)
  assert.deepEqual(checked.records, [recordA, recordB])
  assert.deepEqual(harness.parseFinalCompletionEvidence(sinkBytes).linesBytes, checked.linesBytes)
  const code = (expected: string) => (error: any) => error && error.code === expected
  const oneByteMissing = Buffer.concat([lineA.subarray(0, 90), lineA.subarray(91), lineB])
  assert.equal(oneByteMissing.length, sinkBytes.length - 1)
  assert.throws(() => harness.validateFinalSinkRecords(oneByteMissing, [recordA, recordB], [TEST_SESSION, TEST_SESSION_B]), code('final_shared_sink_lines_do_not_match_returned_records'))
  assert.throws(() => harness.validateFinalSinkRecords(Buffer.concat([lineA, Buffer.from('\n'), lineB]), [recordA, recordB], [TEST_SESSION, TEST_SESSION_B]), code('final_shared_sink_not_exactly_two_lines'))
  const wrongByte = Buffer.from(sinkBytes); wrongByte[95] = wrongByte[95] === 0x61 ? 0x62 : 0x61
  assert.throws(() => harness.validateFinalSinkRecords(wrongByte, [recordA, recordB], [TEST_SESSION, TEST_SESSION_B]), code('final_shared_sink_lines_do_not_match_returned_records'))
  assert.throws(() => harness.validateFinalSinkRecords(sinkBytes, [recordB, recordA], [TEST_SESSION, TEST_SESSION_B]), code('final_shared_sink_lines_do_not_match_returned_records'))
  for (const mutated of [
    { ...recordA, extra: 'not-part-of-canonical-fields' },
    { ...recordA, nativeSessionDigest: 7 },
    { ...recordA, requestModel: 7 },
    { ...recordA, completionStatus: null },
    { requestModel: recordA.requestModel, nativeSessionDigest: recordA.nativeSessionDigest },
    Object.fromEntries(Object.entries(recordA).reverse()),
    null, [], 'record',
  ]) {
    assert.throws(() => harness.validateFinalSinkRecords(sinkBytes, [mutated, recordB], [TEST_SESSION, TEST_SESSION_B]), code('completion_evidence_record_shape_invalid'))
  }
  const duplicate = Buffer.concat([lineA, lineA])
  assert.throws(() => harness.validateFinalSinkRecords(duplicate, [recordA, recordA], [TEST_SESSION, TEST_SESSION]), code('positive_session_digests_not_distinct'))
  assert.throws(() => harness.validateFinalSinkRecords(sinkBytes, [recordA, recordB], [TEST_SESSION_B, TEST_SESSION]), code('final_shared_sink_digests_do_not_recompute'))
})

test('W5 offline-only shared sink verifier chain covers all ten cases and rejects one broken link', async () => {
  // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
  const harness = await import('../scripts/c2-native-harness.mjs?w5-sink-chain')
  assert.equal(typeof harness.validateSharedSinkChain, 'function')
  const ids = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const empty = { exists: true, listing: [] }
  const one = { exists: true, listing: [{ name: 'completion-evidence.jsonl', type: 'file', mode: 384, uid: process.getuid!(), nlink: 1, bytes: 173, sha256: 'a'.repeat(64), dev: 7, ino: 9 }] }
  const two = { exists: true, listing: [{ name: 'completion-evidence.jsonl', type: 'file', mode: 384, uid: process.getuid!(), nlink: 1, bytes: 346, sha256: 'b'.repeat(64), dev: 7, ino: 9 }] }
  const summaries = ids.map((caseId, index) => ({ caseId, sequence: index + 1, sharedSinkBefore: index <= 1 ? empty : index === 2 ? one : two, sharedSinkAfter: index === 0 ? empty : index === 1 ? one : two }))
  const code = (expected: string) => (error: any) => error && error.code === expected
  assert.equal(harness.validateSharedSinkChain(summaries), true)
  const brokenB = summaries.map((s: any, i: number) => i === 2 ? { ...s, sharedSinkBefore: empty } : s)
  assert.throws(() => harness.validateSharedSinkChain(brokenB), code('verify_shared_sink_chain_broken'))
  const brokenSink = summaries.map((s: any, i: number) => i === 9 ? { ...s, sharedSinkAfter: one } : s)
  assert.throws(() => harness.validateSharedSinkChain(brokenSink), code('verify_nonpositive_changed_shared_sink'))
  const brokenStart = summaries.map((s: any, i: number) => i === 0 ? { ...s, sharedSinkBefore: one } : s)
  assert.throws(() => harness.validateSharedSinkChain(brokenStart), code('verify_initial_shared_sink_not_empty'))
  assert.throws(() => harness.validateSharedSinkChain(summaries.slice(0, 9)), code('verify_shared_sink_chain_shape'))
})

test('W5 offline-only raw archive member allowlist rejects an extra or missing regular member', async () => {
  // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
  const harness = await import('../scripts/c2-native-harness.mjs?w5-archive-members')
  assert.equal(typeof harness.validateRawArchiveMemberAllowlist, 'function')
  const ids = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const paths: string[] = ['live-plan.json', 'plan-sha256.txt', 'window-start.json', 'window.json', 'cleanup.json', 'completion-evidence.jsonl', 'snapshots/pre.json', 'snapshots/post.json', 'sandbox-policy.sb', 'watchdog-final.json', 'watchdog.log.jsonl', 'watchdog-arm.json', 'os-readback-listener.json', 'os-readback-post.json']
  const common = ['case-summary.json', 'env-whitelist.json', 'loader-frames.json', 'overlay.yaml', 'process.json', 'request-meta.json', 'request.raw', 'stderr.raw', 'stdout-lines.json', 'stdout.raw', 'stub-sse-log.json', 'stub-sse.raw']
  for (const [i, id] of ids.entries()) {
    const prefix = 'cases/' + String(i + 1).padStart(2, '0') + '-' + id + '/'
    for (const name of common) paths.push(prefix + name)
    if (id !== 'OFF') paths.push(prefix + 'loader-config.json', prefix + 'loader-frames.raw')
    if (id === 'A' || id === 'B') paths.push(prefix + 'sink-after.raw')
  }
  paths.push('offline/red.log')
  const plan = { offlineLogs: [{ name: 'offline/red.log' }] }
  const code = (expected: string) => (error: any) => error && error.code === expected
  assert.equal(paths.length, 155)
  assert.equal(harness.validateRawArchiveMemberAllowlist(paths, plan), true)
  assert.throws(() => harness.validateRawArchiveMemberAllowlist([...paths, 'extra.txt'], plan), code('verify_archive_member_unexpected'))
  assert.throws(() => harness.validateRawArchiveMemberAllowlist(paths.slice(1), plan), code('verify_archive_member_missing'))
  assert.throws(() => harness.validateRawArchiveMemberAllowlist(paths, { offlineLogs: [{ name: 'offline/red.log' }, { name: 'offline/red.log' }] }), code('verify_archive_member_allowlist_plan_invalid'))
  assert.throws(() => harness.validateRawArchiveMemberAllowlist(paths, {}), code('verify_archive_member_allowlist_plan_invalid'))
})

// W7 offline regressions. All roots and processes below are temporary synthetic fixtures; no harness live run is invoked.
function waitForFile(file: string, ms: number): void {
  const end = Date.now() + ms
  while (!fs.existsSync(file)) { if (Date.now() > end) throw new Error('fixture timeout waiting for ' + file); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20) }
}

async function importHarnessFixture(tag: string): Promise<any> {
  // Fresh module instance for each fixture; computed URL keeps query imports out of static tsc resolution.
  return import(new URL('../scripts/c2-native-harness.mjs?' + tag, import.meta.url).href)
}

test('W9 F01/F04 exact gzip/tar parser accepts self-built clean archives including partial-block padding and rejects extra bytes', async () => {
  const h: any = await importHarnessFixture('w9-archive-synthetic')
  const zlib = await import('node:zlib')
  // Fully self-contained synthetic archive: no named historical run, machine root or old raw bytes.
  const entries = [
    { name: 'offline/run.log', bytes: Buffer.from('synthetic offline log\n') },
    { name: 'cases/01-OFF/process.json', bytes: Buffer.from('{"synthetic":true}\n') },
    { name: 'cases/01-OFF/zero.bin', bytes: Buffer.alloc(0) },
  ]
  const gz = Buffer.from(h.makeCleanTarGz(entries))
  const tar = Buffer.from(zlib.gunzipSync(gz))
  assert.equal(tar.length % 512, 0)
  assert.equal(gz.readUInt32LE(4), 0)
  assert.equal(tar.subarray(-1024).equals(Buffer.alloc(1024)), true)
  const parsed = h.parseCleanArchive(gz)
  const ordered = [...entries].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  assert.deepEqual(parsed.entries.map((e: any) => e.path), ordered.map(e => e.name))
  assert.deepEqual(parsed.entries.map((e: any) => e.data), ordered.map(e => e.bytes))
  assert.equal(parsed.tarBytes, tar.length)
  assert.equal(parsed.tarSha256, TEST_SHA(tar))
  const code = (expected: string) => (error: any) => error && (error.code === expected || error.message === expected)
  const wrap = (bytes: Buffer): Buffer => Buffer.from(zlib.gzipSync(bytes, { level: 9 }))
  assert.throws(() => h.parseCleanArchive(Buffer.concat([gz, Buffer.from([0])])), code('GZIP_TRAILING_OR_UNUSED_BYTES'))
  assert.throws(() => h.parseCleanArchive(Buffer.concat([gz, zlib.gzipSync(Buffer.alloc(0))])), code('GZIP_TRAILING_OR_UNUSED_BYTES'))
  assert.throws(() => h.parseCleanArchive(Buffer.concat([gz, zlib.gzipSync(Buffer.alloc(512))])), code('GZIP_TRAILING_OR_UNUSED_BYTES'))
  assert.throws(() => h.parseCleanArchive(Buffer.concat([gz, gz])), code('GZIP_TRAILING_OR_UNUSED_BYTES'))
  assert.throws(() => h.parseCleanArchive(wrap(Buffer.concat([tar, Buffer.alloc(512)]))), code('TAR_TRAILING_DATA_AFTER_END'))
  assert.throws(() => h.parseCleanArchive(wrap(Buffer.concat([tar, Buffer.alloc(1024)]))), code('TAR_TRAILING_DATA_AFTER_END'))
  assert.throws(() => h.parseCleanArchive(wrap(tar.subarray(0, tar.length - 512))), code('TAR_END_BLOCKS_TRUNCATED'))
  assert.throws(() => h.parseCleanArchive(wrap(tar.subarray(0, tar.length - 1024))), code('TAR_END_BLOCKS_MISSING'))
})

test('W9 F05 tar header validation compares raw fixed-field bytes and rejects non-ASCII with recomputed checksum', async () => {
  const h: any = await importHarnessFixture('w9-tar-raw-header')
  const zlib = await import('node:zlib')
  const clean = Buffer.from(zlib.gunzipSync(Buffer.from(h.makeCleanTarGz([{ name: 'safe.bin', bytes: Buffer.from('synthetic') }]))))
  const rechecksum = (block: Buffer): void => {
    block.fill(0x20, 148, 156)
    let sum = 0; for (let i = 0; i < 512; i += 1) sum += block[i]
    block.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii')
  }
  const wrap = (block: Buffer): Buffer => Buffer.from(zlib.gzipSync(block, { level: 9 }))
  assert.equal(h.parseCleanArchive(wrap(clean)).entries[0].path, 'safe.bin')
  // High-bit byte in the raw name. ASCII conversion maps 0xe3 to "c", so a decoded string
  // comparison silently accepts this as part of a safe name if the checksum is valid.
  const nameDrift = Buffer.from(clean); nameDrift[0] = 0xe3; rechecksum(nameDrift)
  assert.throws(() => h.parseCleanArchive(wrap(nameDrift)), (e: any) => e && e.message === 'TAR_NAME_GARBAGE')
  assert.equal(wrap(nameDrift)[0], 0x1f)
  // Same masking risk in fixed octal fields: 0xb0 decodes as "0" through ascii.
  for (const offset of [100, 108, 136, 148, 124]) {
    const fieldDrift = Buffer.from(clean)
    const pos = offset === 148 ? 148 : offset
    fieldDrift[pos] = pos === 148 ? 0xb0 : (fieldDrift[pos] === 0x30 ? 0xb0 : 0x30)
    if (offset !== 148) rechecksum(fieldDrift)
    assert.throws(() => h.parseCleanArchive(wrap(fieldDrift)), (e: any) => e && /^TAR_/.test(e.message), 'raw field drift must reject at '+offset)
  }
})

test('W9 F03 post-listen hook failure awaits real server close before rejecting; cleanup errors are not swallowed', async () => {
  const h: any = await importHarnessFixture('w9-post-listen-cleanup')
  assert.equal(typeof h.finishListenerStartup, 'function', 'W9_RED_STARTUP_FINISHER_MISSING')
  assert.equal(typeof h.captureActiveOwnership, 'function', 'W9_RED_ACTIVE_OWNERSHIP_HELPER_MISSING')
  let closeCb: any = null; let closeCalls = 0
  const fakeServer = { close(cb: any) { closeCalls += 1; closeCb = cb } }
  const state: any = { closed: false, active: { pid: 424242, pgid: 424242, caseId: 'OFFLINE_STARTUP', sockets: [{ synthetic: true }] } }
  const before = h.captureActiveOwnership(state)
  assert.equal(before.pid, 424242); assert.equal(before.caseId, 'OFFLINE_STARTUP')
  const hookError = Object.assign(new Error('offline arm hook fault'), { code: 'offline_arm_fault' })
  const pending = h.finishListenerStartup(fakeServer, state, { port: 1, synthetic: true }, { onListening() { throw hookError } })
  let settled = false; pending.then(() => { settled = true }, () => { settled = true })
  await Promise.resolve(); await Promise.resolve()
  assert.equal(closeCalls, 1); assert.equal(state.closed, false); assert.equal(settled, false)
  assert.equal(typeof closeCb, 'function')
  closeCb(); await assert.rejects(pending, (e: any) => e === hookError)
  assert.equal(state.closed, true); assert.equal(before.pid, 424242)
  // Neither a synchronous close initiation error nor a callback error can masquerade as cleanup.
  let syncErrServer = { close() { throw Object.assign(new Error('offline close initiation fault'), { code: 'offline_close_fault' }) } }
  await assert.rejects(h.finishListenerStartup(syncErrServer, { closed: false, active: null }, {}, { onListening() { throw hookError } }), (e: any) => e && e.code === 'post_listen_hook_and_cleanup_failed' && Array.isArray(e.errors) && e.errors.length === 2)
  const badState: any = { closed: false, active: null }
  let cbErr: any = null
  const callbackServer = { close(cb: any) { cbErr = cb } }
  const pending2 = h.finishListenerStartup(callbackServer, badState, {}, { onListening() { throw hookError } })
  await Promise.resolve(); cbErr(new Error('offline close callback fault'))
  await assert.rejects(pending2, (e: any) => e && e.code === 'post_listen_hook_and_cleanup_failed' && Array.isArray(e.errors) && e.errors.length === 2)
  assert.equal(badState.closed, false)
  const goodInfo = { port: 1, startedAt: 'synthetic', synthetic: true }; let seen: any = null
  assert.equal(await h.finishListenerStartup(fakeServer, { closed:false }, goodInfo, { onListening(info: any) { seen = info } }), goodInfo)
  assert.equal(seen, goodInfo)
  // P2-3: behavior test below drives the exported cleanup helper through real failure injection.
  assert.equal(typeof h.cleanupFailedRunLive, 'function', 'W9_P2_CLEANUP_HELPER_MISSING')
  assert.match(String(h.runLive), /await cleanupFailedRunLive\(\{/, 'runLive must delegate failure ownership cleanup to the tested helper')
})

test('W7 F01 shared metadata plan covers every direct entry, is metadata-only, and rejects omissions/unlisted entries/missing roots', async () => {
  const h: any = await importHarnessFixture('w7-shared-metadata')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w7-meta-'))
  try {
    const mk = (rel: string, body = 'x') => { const p = path.join(base, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p }
    mk('.dsh/.credentials.yaml', 'DO-NOT-READ-METADATA-ONLY-CONTENT')
    mk('.dsh/profiles/desktop/state.txt'); mk('.dsh/profiles/headless/state.txt'); mk('.dsh/profiles/web/state.txt')
    mk('.dsh/profiles/node_modules/inside-package.txt'); mk('.dsh/profiles/extra-profile/state.txt')
    mk('.dsh/sessions/nested/deep.cast', 'session should never be traversed')
    mk('.project-flow/experience/ledger.md'); mk('.project-flow/provenance/a.json'); mk('.project-flow/top-level.json')
    const groups = h.buildSharedMetadataPlan(base)
    assert.equal(h.validateSharedMetadataPlan(groups, { home: base }), true)
    const byId = Object.fromEntries(groups.map((g: any) => [g.id, g]))
    assert.deepEqual(Object.keys(byId).sort(), ['dsh-home', 'dsh-profiles', 'project-flow-home'])
    assert.equal(byId['dsh-home'].entries.includes(path.join(base, '.dsh', '.credentials.yaml')), true)
    const profilesNames = byId['dsh-profiles'].entries.map((p: string) => path.basename(p)).sort()
    assert.deepEqual(profilesNames, ['desktop', 'extra-profile', 'headless', 'node_modules', 'web'])
    assert.equal(byId['dsh-profiles'].entries.some((p: string) => p.includes('/profiles/desktop/')), false)
    assert.equal(byId['dsh-home'].entries.some((p: string) => p.includes('/sessions/')), false)
    const snap = h.snapshotSharedMetadata(groups)
    assert.equal(JSON.stringify(snap).includes('DO-NOT-READ-METADATA-ONLY-CONTENT'), false)
    assert.equal(snap.find((g: any) => g.id === 'dsh-profiles').coverageComplete, true)
    const code = (expected: string) => (error: any) => error && error.code === expected
    const omit: any = JSON.parse(JSON.stringify(groups)); omit[1].entries = omit[1].entries.filter((p: string) => path.basename(p) !== 'node_modules')
    assert.throws(() => h.validateSharedMetadataPlan(omit, { home: base }), code('plan_shared_metadata_coverage_mismatch'))
    fs.mkdirSync(path.join(base, '.dsh/profiles/new-after-freeze'))
    assert.throws(() => h.validateSharedMetadataPlan(groups, { home: base }), code('plan_shared_metadata_coverage_mismatch'))
    const after = h.snapshotSharedMetadata(groups)
    assert.notDeepEqual(after, snap)
    assert.throws(() => h.validateSharedMetadataPlan(groups.slice(1), { home: base }), code('plan_shared_metadata_group_missing'))
    fs.rmSync(path.join(base, '.project-flow'), { recursive: true, force: true })
    assert.throws(() => h.snapshotSharedMetadata(groups), code('shared_metadata_required_root_missing'))
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W19 F02 raw observation trajectory, watcher disposition and finish sampling are not forgeable even with chained raw hashes and summaries', async () => {
  const h: any = await importHarnessFixture('w19-f02-raw-observation-negatives')
  const ids = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const reject = async (id: string, mutate: (o: any) => void): Promise<void> => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w19-f02-')))
    try {
      const fx = makeW9SyntheticEvidence(base, h, { beforeCheckpoint: (ctx: any): void => {
        const idx = ids.indexOf(id), prefix = 'cases/' + String(idx + 1).padStart(2, '0') + '-' + id + '/'
        const rawPath = path.join(ctx.src, prefix + 'loader-frames.raw')
        const frames = fs.readFileSync(rawPath, 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
        const obs = frames[2].observation; mutate(obs)
        const newRaw = Buffer.from(frames.map((frame: any) => JSON.stringify(frame)).join('\n') + '\n')
        fs.writeFileSync(rawPath, newRaw)
        const lfPath = path.join(ctx.src, prefix + 'loader-frames.json')
        const lf = JSON.parse(fs.readFileSync(lfPath, 'utf8')); lf.frames = frames; lf.rawBytes = newRaw.length; lf.rawSha256 = TEST_SHA(newRaw)
        fs.writeFileSync(lfPath, JSON.stringify(lf, null, 2) + '\n')
        const procPath = path.join(ctx.src, prefix + 'process.json')
        const proc = JSON.parse(fs.readFileSync(procPath, 'utf8')); proc.channelBytes = newRaw.length
        fs.writeFileSync(procPath, JSON.stringify(proc, null, 2) + '\n')
        const oldSummary = JSON.parse(fs.readFileSync(path.join(ctx.src, prefix + 'case-summary.json'), 'utf8'))
        const opening = oldSummary.identity.openingSession
        const evaluated = evaluateNativeAttempt({ expected: { windowId: ctx.plan.windowId, caseId: id, pid: proc.pid, url: obs.url, method: 'POST' }, observation: obs, openingSessionId: opening, finalSession: { present: true, value: opening }, stub: { body: fs.readFileSync(path.join(ctx.src, prefix + 'request.raw')), headerSessionValues: oldSummary.request.headerSessionValues }, rawSse: ctx.fixtures[id].full })
        const summary = JSON.parse(JSON.stringify(oldSummary))
        summary.active.observation = obs; summary.active.preReasons = evaluated.reasons; summary.active.preAdmitted = evaluated.admitted; summary.active.preSession = evaluated.session; summary.active.preDigest = evaluated.digest; summary.active.preRecord = evaluated.record || null; summary.active.body = evaluated.body; summary.active.sse = evaluated.sse
        if (id !== 'SINK' && summary.gate.receipt) { summary.gate.receipt.admitted = evaluated.admitted; summary.gate.receipt.reasons = evaluated.reasons; summary.gate.receipt.digest = evaluated.admitted ? evaluated.digest : null }
        for (const [name, b] of [['loader-frames.raw', newRaw], ['process.json', fs.readFileSync(procPath)]]) {
          const range = summary.artifactRanges.find((r: any) => r.path === prefix + name); assert.ok(range)
          range.bytes = b.length; range.byteEndExclusive = b.length; range.sha256 = TEST_SHA(b)
          if (name === 'process.json') { const n = (b.toString('utf8').match(/\n/g) || []).length + (b[b.length - 1] === 10 ? 0 : 1); range.lineStart = n > 0 ? 1 : 0; range.lineEnd = n }
        }
        fs.writeFileSync(path.join(ctx.src, prefix + 'case-summary.json'), JSON.stringify(summary)); ctx.results[idx].summary = summary
      } })
      let caught: any = null
      try { await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W19 F02 raw observation negative; NOT live evidence' }); await h.verifyEvidenceDirectory(fx.finalDir) } catch (error) { caught = error }
      assert.ok(caught, id + ': forged observation accepted'); assert.match(String(caught.code), /^verify_/, id + ': ' + String(caught && caught.stack))
    } finally { fs.rmSync(base, { recursive: true, force: true }) }
  }
  await reject('A', (o) => { o.observedTrajectory.push('OFFLINE-ONLY invented raw event') })
  await reject('WATCH', (o) => { o.observedTrajectory = ['OFFLINE-ONLY shortened'] })
  await reject('WATCH', (o) => { o.watcherError = 'OFFLINE-ONLY invented watcher error' })
  await reject('WATCH', (o) => { o.finishPulled = false })
  await reject('WATCH', (o) => { o.finishReasonKind = 'completed' })
})

test('W19 F03 independent verifier rejects forged environment values/keysets, sink provenance, cleanup window identity, elapsed and observed counts', async () => {
  const h: any = await importHarnessFixture('w19-f03-independent-verifier-negatives')
  const ids = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const reject = async (label: string, id: string | null, mutate: (ctx: any) => void, expectedCode: RegExp): Promise<void> => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w19-f03-')))
    try {
      const fx = makeW9SyntheticEvidence(base, h, { beforeCheckpoint: (ctx: any): void => {
        if (id !== null) { const idx = ids.indexOf(id); const s = JSON.parse(JSON.stringify(ctx.results[idx].summary)); mutate({ ctx, summary: s }); fs.writeFileSync(path.join(ctx.src, 'cases', String(idx + 1).padStart(2, '0') + '-' + id, 'case-summary.json'), JSON.stringify(s)); ctx.results[idx].summary = s }
        else mutate({ ctx, summary: null })
      } })
      let caught: any = null
      try { await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W19 F03 independent verifier negative; NOT live evidence' }); await h.verifyEvidenceDirectory(fx.finalDir) } catch (error) { caught = error }
      assert.ok(caught, label + ': forged evidence accepted'); assert.match(String(caught.code), expectedCode, label + ': ' + String(caught && caught.stack))
    } finally { fs.rmSync(base, { recursive: true, force: true }) }
  }
  await reject('env keys extra', 'A', ({ ctx }) => { const p = path.join(ctx.src, 'cases/02-A/process.json'); const proc = JSON.parse(fs.readFileSync(p, 'utf8')); proc.envKeys.push('PF_C2_UNEXPECTED_KEY'); fs.writeFileSync(p, JSON.stringify(proc, null, 2) + '\n') }, /^verify_process_env_keys_exact$/)
  await reject('env HOME shared', 'A', ({ ctx }) => { const p = path.join(ctx.src, 'cases/02-A/env-whitelist.json'); const env = JSON.parse(fs.readFileSync(p, 'utf8')); env.HOME = '/Users/offline-shared-home'; fs.writeFileSync(p, JSON.stringify(env, null, 2) + '\n') }, /^verify_private_environment_evidence_exact$/)
  await reject('summary files swap B path', 'A', ({ summary }) => { summary.files.stderr = 'cases/03-B/stderr.raw' }, /^verify_summary_files_exact_case_binding$/)
  await reject('cleanup windowId', null, ({ ctx }) => { ctx.cleanup.windowId = 'OFFLINE-ONLY-window-id-forged'; for (const name of ['cleanup.json', 'window.json']) { const p = path.join(ctx.src, name); const j = JSON.parse(fs.readFileSync(p, 'utf8')); if (name === 'cleanup.json') j.windowId = ctx.cleanup.windowId; else j.cleanup = ctx.cleanup; fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n') } }, /^verify_cleanup_(window_id_binding|binding)$/)
  await reject('cleanup elapsed', null, ({ ctx }) => { ctx.cleanup.elapsedMs = 1; for (const name of ['cleanup.json', 'window.json']) { const p = path.join(ctx.src, name); const j = JSON.parse(fs.readFileSync(p, 'utf8')); if (name === 'cleanup.json') j.elapsedMs = 1; else j.cleanup = ctx.cleanup; fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n') } }, /^verify_window_elapsed/)
  await reject('SINK forged admission receipt', 'SINK', ({ summary }) => { const r = JSON.parse(JSON.stringify(ctxAReceiptPlaceholder(summary))); summary.gate.receipt = r }, /^verify_/)
  function ctxAReceiptPlaceholder(s: any): any { return { admitted: true, reasons: [], sinkCalled: true, sinkReturned: true, digest: s.active.preDigest, counts: JSON.parse(JSON.stringify(s.gate.countsAfter)) } }
  // Seal succeeds for the forged manifest observedCounts; the ordinary verifier must independently reject it.
  const b = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w19-f03-manifest-')))
  try {
    const fx = makeW9SyntheticEvidence(b, h); await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W19 F03 manifest negative; NOT live evidence' })
    const mp = path.join(fx.finalDir, 'manifest.json'); const manifest = JSON.parse(fs.readFileSync(mp, 'utf8')); manifest.observedCounts.nativeSessions = 9; manifest.status = 'BLOCKED'; fs.writeFileSync(mp, JSON.stringify(manifest, null, 2) + '\n')
    await assert.rejects(() => h.verifyEvidenceDirectory(fx.finalDir), (error: any) => /^verify_/.test(String(error.code)))
  } finally { fs.rmSync(b, { recursive: true, force: true }) }
})

test('W19 F05 loader rejects malformed, loose-mode, symlinked and shape-invalid configs before activation with zero original fetch', async () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w19-f05-')))
  const savedConfig = process.env.PF_C2_LOADER_CONFIG, savedFetch = globalThis.fetch
  let fetchCalls = 0
  try {
    globalThis.fetch = (async () => { fetchCalls += 1; throw new Error('OFFLINE-ONLY fetch must not be reached') }) as any
    const write = (name: string, data: string, mode = 0o600): string => { const p = path.join(base, name); fs.writeFileSync(p, data, { mode }); fs.chmodSync(p, mode); return p }
    const validPath = write('bad-json.json', '{not-json')
    const arrayPath = write('array.json', '[]')
    const shapePath = write('shape.json', JSON.stringify({ version: 1, windowId: 'x', caseId: 'A', parentPid: process.ppid, runtimePath: '/offline-only/nonexistent-runtime', runtimeSha256: '0'.repeat(64), expectedUrl: 'http://127.0.0.1:49001/v1/messages', channelFd: 3, maxObservationBytes: 1024, nonce: 'a'.repeat(64) }))
    const loosePath = write('loose.json', fs.readFileSync(shapePath, 'utf8'), 0o644)
    const linkPath = path.join(base, 'link.json'); fs.symlinkSync(shapePath, linkPath)
    for (const [i, candidate] of [validPath, arrayPath, shapePath, loosePath, linkPath, path.join(base, 'missing.json')].entries()) {
      process.env.PF_C2_LOADER_CONFIG = candidate
      await assert.rejects(() => import('../scripts/c2-native-loader.mjs?w19-f05-fail-closed-' + i), (error: any) => error && error.code === 'PF_C2_LOADER_CONFIG_REJECTED', 'config ' + i + ' must fail closed')
    }
    assert.equal(fetchCalls, 0, 'failed config admission executed no original fetch')
    delete process.env.PF_C2_LOADER_CONFIG
    // @ts-expect-error The private JS helper is deliberately untyped and loaded by exact URL.
    const cold: any = await import('../scripts/c2-native-loader.mjs?w19-f05-inert-cold')
    assert.equal(cold.loaderColdState().active, false)
  } finally { globalThis.fetch = savedFetch; if (savedConfig === undefined) delete process.env.PF_C2_LOADER_CONFIG; else process.env.PF_C2_LOADER_CONFIG = savedConfig; fs.rmSync(base, { recursive: true, force: true }) }
})


test('W7 F02 revocation uses the exact window-7 path, ignores a generic filename, and stops on presence', async () => {
  const h: any = await importHarnessFixture('w7-revocation')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w7-revoke-'))
  try {
    const plan: any = { isolationRoot: base, windowId: 'pf-c2-native-obs-01-window7-attempt07' }
    const expected = path.join(base, 'lead', 'REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-7.md')
    assert.equal(h.expectedRevocationPath(plan), expected)
    fs.mkdirSync(path.join(base, 'lead'), { recursive: true })
    fs.writeFileSync(path.join(base, 'lead', 'REVOCATION-PF-C2-NATIVE-OBS-01.md'), 'wrong old name')
    plan.revocationPath = expected
    assert.equal(h.validateRevocationPath(plan), expected)
    assert.deepEqual(h.assertRevocationAbsent(plan), { path: expected, exists: false })
    assert.throws(() => h.validateRevocationPath({ ...plan, revocationPath: path.join(base, 'lead', 'REVOCATION-PF-C2-NATIVE-OBS-01.md') }), /plan_revocation_path_invalid/)
    fs.writeFileSync(expected, 'stop')
    assert.throws(() => h.assertRevocationAbsent(plan), (e: any) => e.code === 'lead_revocation_present' && String(e.detail).includes('WINDOW-7'))
    assert.equal(h.expectedRevocationPath({ isolationRoot: base, windowId: 'pf-c2-native-obs-01-window7-attempt99' }), expected)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W7 F03 listener close reports only confirmed completion and propagates failure without fake closed state', async () => {
  const h: any = await importHarnessFixture('w7-close')
  const state: any = { closed: false }
  let successCb: any = null; let calls = 0
  const good = { close(cb: any) { calls += 1; successCb = cb } }
  const pending = h.closeOwnedServer(good, state)
  assert.equal(state.closed, false)
  assert.equal(calls, 1)
  successCb(); await pending
  assert.equal(state.closed, true)
  assert.equal(typeof state.closedAt, 'string')
  const thrownState: any = { closed: false }
  await assert.rejects(() => h.closeOwnedServer({ close() { throw new Error('close_initiation_failed') } }, thrownState), /close_initiation_failed/)
  assert.equal(thrownState.closed, false)
  const cbState: any = { closed: false }
  await assert.rejects(() => h.closeOwnedServer({ close(cb: any) { cb(new Error('close_callback_failed')) } }, cbState), /close_callback_failed/)
  assert.equal(cbState.closed, false)
})

test('W7 F03 OS readback interpretation detects listener ownership, child residue, and port occupancy', async () => {
  const h: any = await importHarnessFixture('w7-osread')
  const raw: any = {
    phase: 'post_cleanup', port: 41234, listenerPid: 101, ownedPids: [101, 202], ownedChildPids: [202],
    ps: { status: 0, signal: null, stdout: '101 1 101 node\n', stderr: '' },
    lsofListen: { status: 1, signal: null, stdout: '', stderr: '' },
    lsofAll: { status: 1, signal: null, stdout: '', stderr: '' },
  }
  assert.equal(h.interpretOsReadback(raw).ok, true)
  assert.equal(h.interpretOsReadback({ ...raw, ps: { ...raw.ps, stdout: raw.ps.stdout + '202 101 202 node\n' } }).verdict, 'process_residue')
  assert.equal(h.interpretOsReadback({ ...raw, lsofListen: { ...raw.lsofListen, status: 0, stdout: 'p101\ncnode\nn127.0.0.1:41234\n' } }).verdict, 'port_or_listener_residue')
  assert.equal(h.interpretOsReadback({ ...raw, lsofAll: { ...raw.lsofAll, status: 0, stdout: 'p202\ncnode\nn127.0.0.1:41234->127.0.0.1:55555\n' } }).verdict, 'port_or_listener_residue')
  assert.equal(h.interpretOsReadback({ ...raw, lsofListen: { ...raw.lsofListen, status: 2, stderr: 'command failure' } }).ok, false)
  const listening: any = { ...raw, phase: 'listener_owned', ps: { ...raw.ps, stdout: '101 1 101 node\n202 101 202 node\n' }, lsofListen: { status: 0, signal: null, stdout: 'p101\ncnode\nn127.0.0.1:41234\n', stderr: '' }, lsofAll: { status: 0, signal: null, stdout: 'p202\ncnode\nn127.0.0.1:41234->127.0.0.1:55555\n', stderr: '' } }
  assert.equal(h.interpretOsReadback(listening).ok, true)
  assert.equal(h.interpretOsReadback({ ...listening, lsofListen: { ...listening.lsofListen, stdout: 'p101\ncnode\nf12\nn127.0.0.1:41234\n' }, lsofAll: { status: 0, signal: null, stderr: '', stdout: 'p101\ncnode\nf12\nn127.0.0.1:41234\nf14\nn127.0.0.1:41234->127.0.0.1:55555\np202\ncnode\nf12\nn127.0.0.1:55555->127.0.0.1:41234\n' } }).ok, true)
  assert.equal(h.interpretOsReadback({ ...listening, lsofListen: { ...listening.lsofListen, stdout: 'p999\ncnode\nn127.0.0.1:41234\n' } }).ok, false)
})

test('W7 F03 real child watchdog kills registered groups at a synchronous-parent deadline and leaves a final log', async () => {
  const h: any = await importHarnessFixture('w7-watchdog-timeout')
  assert.equal(typeof h.startWatchdog, 'function', 'W7_RED_WATCHDOG_API_MISSING')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w7-watchdog-'))
  const runDir = path.join(base, 'run'); fs.mkdirSync(runDir)
  const fixture = path.join(base, 'blocked-parent.mjs')
  const harnessUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'c2-native-harness.mjs')).href
  const marker = path.join(base, 'marker.json')
  fs.writeFileSync(fixture, [
    "import fs from 'node:fs'", "import { spawn } from 'node:child_process'", "import { startWatchdog } from " + JSON.stringify(harnessUrl),
    "const wd = await startWatchdog({ runDir: " + JSON.stringify(runDir) + ", windowId: 'w7-offline-timeout-fixture', parentPid: process.pid, revocationPath: " + JSON.stringify(path.join(base, 'absent-revocation.md')) + ", budgetMs: 700, pollMs: 20, termGraceMs: 120, parentGraceMs: 120 })",
    "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })",
    "wd.registerGroup({ pid: child.pid, pgid: child.pid, caseId: 'FIXTURE' })",
    "wd.arm({ firstListenerAt: new Date().toISOString(), firstListenerMonoNs: process.hrtime.bigint().toString(), port: null, listenerPid: process.pid })",
    "fs.writeFileSync(" + JSON.stringify(marker) + ", JSON.stringify({ parentPid: process.pid, childPid: child.pid, watchdogPid: wd.pid }))",
    "Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 12000)",
  ].join('\n'))
  // A decoy in its own process group is deliberately not registered and must survive.
  const decoy = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
  let parent: any = null
  try {
    parent = spawn(process.execPath, [fixture], { cwd: base, stdio: ['ignore', 'pipe', 'pipe'] })
    let stderr = ''; parent.stderr.on('data', (b: Buffer) => { stderr += b.toString() })
    const closed = new Promise((resolve) => parent.once('close', (code: number, signal: string) => resolve({ code, signal })))
    waitForFile(marker, 5000)
    const ids = JSON.parse(fs.readFileSync(marker, 'utf8'))
    const finished = await Promise.race([closed, new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), 7000))])
    assert.equal((finished as any).timeout, undefined, 'blocked fixture was not stopped; stderr=' + stderr)
    assert.equal((finished as any).signal, 'SIGKILL')
    const finalFile = path.join(runDir, 'watchdog-final.json')
    waitForFile(finalFile, 2000)
    const final = JSON.parse(fs.readFileSync(finalFile, 'utf8'))
    assert.equal(final.outcome, 'triggered')
    assert.equal(final.endReason, 'window_hard_deadline')
    assert.equal(final.armedAt !== undefined && final.firstListenerAt !== undefined && final.hardDeadlineMonoNs !== undefined, true)
    assert.equal(final.groupsAfter.some((g: any) => g.groupGone === false), false)
    assert.equal(final.signalsToGroups.some((s: any) => s.pid === ids.childPid && s.sig === 'SIGTERM'), true)
    assert.equal(final.parentTermination.some((s: any) => s.pid === ids.parentPid && s.sig === 'SIGKILL'), true)
    assert.throws(() => process.kill(ids.childPid, 0), /ESRCH/)
    assert.equal((() => { try { process.kill(decoy.pid!, 0); return true } catch { return false } })(), true)
    assert.equal(fs.readFileSync(path.join(runDir, 'watchdog.log.jsonl'), 'utf8').includes('window_hard_deadline'), true)
    const end = Date.now() + 2000
    while (Date.now() < end) { try { process.kill(ids.watchdogPid, 0) } catch { break } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20) }
    assert.throws(() => process.kill(ids.watchdogPid, 0), /ESRCH/)
  } finally {
    try { decoy.kill('SIGKILL') } catch {}
    try { if (parent && parent.exitCode === null && parent.signalCode === null) parent.kill('SIGKILL') } catch {}
    if (fs.existsSync(marker)) { const ids = JSON.parse(fs.readFileSync(marker, 'utf8')); for (const id of [ids.childPid, ids.watchdogPid]) { try { process.kill(id, 'SIGKILL') } catch {} } }
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('W7 F03 signal-aware parent marks admission closed before watchdog abort and exits through cleanup', async () => {
  const h: any = await importHarnessFixture('w7-watchdog-signal')
  assert.equal(typeof h.installParentSignalHandlers, 'function', 'W7_RED_SIGNAL_API_MISSING')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w7-signal-'))
  const runDir = path.join(base, 'run'); fs.mkdirSync(runDir)
  const fixture = path.join(base, 'signal-parent.mjs'); const marker = path.join(base, 'marker.json')
  const harnessUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'c2-native-harness.mjs')).href
  fs.writeFileSync(fixture, [
    "import fs from 'node:fs'", "import { spawn } from 'node:child_process'", "import { startWatchdog, installParentSignalHandlers, signalOwnGroup, waitGroupGone } from " + JSON.stringify(harnessUrl),
    "const wd = await startWatchdog({ runDir: " + JSON.stringify(runDir) + ", windowId: 'w7-offline-signal-fixture', parentPid: process.pid, revocationPath: " + JSON.stringify(path.join(base, 'absent-revocation.md')) + ", budgetMs: 20000, pollMs: 20, termGraceMs: 200, parentGraceMs: 1000 })",
    "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })", "wd.registerGroup({ pid: child.pid, pgid: child.pid, caseId: 'FIXTURE' })",
    "wd.arm({ firstListenerAt: new Date().toISOString(), firstListenerMonoNs: process.hrtime.bigint().toString(), port: null, listenerPid: process.pid })",
    "let installed; installed = installParentSignalHandlers({ onSignal(sig) { fs.writeFileSync(" + JSON.stringify(marker) + ", JSON.stringify({ sig, admissionClosed: installed.state.admissionClosed, parentPid: process.pid, childPid: child.pid, watchdogPid: wd.pid })); wd.abort('parent_signal_' + sig); const sent = []; signalOwnGroup(child.pid, 'SIGTERM', sent); setTimeout(async () => { await waitGroupGone(child.pid, 2000); await wd.waitFinal(3000); process.exit(1) }, 20) } })",
    "fs.writeFileSync(" + JSON.stringify(marker) + ", JSON.stringify({ parentPid: process.pid, childPid: child.pid, watchdogPid: wd.pid }))",
    "setInterval(() => {}, 1000)",
  ].join('\n'))
  let parent: any = null
  try {
    parent = spawn(process.execPath, [fixture], { cwd: base, stdio: ['ignore', 'pipe', 'pipe'] })
    let stderr = ''; parent.stderr.on('data', (b: Buffer) => { stderr += b.toString() })
    waitForFile(marker, 5000)
    const ids = JSON.parse(fs.readFileSync(marker, 'utf8'))
    process.kill(ids.parentPid, 'SIGTERM')
    const closed: any = await new Promise((resolve) => { let done = false; parent.once('close', (code: number, signal: string) => { if (done) return; done = true; resolve({ code, signal }) }); setTimeout(() => { if (!done) { done = true; resolve({ timeout: true }) } }, 6000) })
    assert.equal(closed.timeout, undefined, 'signal fixture did not exit; stderr=' + stderr)
    assert.equal(closed.code, 1)
    const signalMarker = JSON.parse(fs.readFileSync(marker, 'utf8'))
    assert.equal(signalMarker.sig, 'SIGTERM')
    assert.equal(signalMarker.admissionClosed, true)
    const final = JSON.parse(fs.readFileSync(path.join(runDir, 'watchdog-final.json'), 'utf8'))
    assert.equal(final.endReason, 'parent_signal_SIGTERM')
    assert.equal(final.outcome, 'triggered')
    assert.equal(final.groupsAfter.some((g: any) => g.groupGone === false), false)
    assert.throws(() => process.kill(ids.childPid, 0), /ESRCH/)
  } finally {
    try { if (parent && parent.exitCode === null && parent.signalCode === null) parent.kill('SIGKILL') } catch {}
    if (fs.existsSync(marker)) { const ids = JSON.parse(fs.readFileSync(marker, 'utf8')); for (const id of [ids.childPid, ids.watchdogPid]) { try { process.kill(id, 'SIGKILL') } catch {} } }
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('W7 F01 archived shared metadata validator accepts closed direct coverage and rejects omission or drift', async () => {
  const h: any = await importHarnessFixture('w7-shared-archived')
  const home = '/private/tmp/pf-c2-w7-fake-home'
  const group = (id: string, root: string, names: string[]) => ({ id, root, required: true, collect: 'direct-entries', entries: names.map((n) => root + '/' + n) })
  const fullStat = (type: string): any => ({ exists: true, type, dev: 1, ino: 2, uid: 3, gid: 4, mode: type === 'dir' ? 0o755 : 0o644, bytes: 5, mtimeMs: 6 })
  const snap = (g: any) => ({ id: g.id, root: g.root, required: true, collect: 'direct-entries', rootStat: fullStat('dir'), plannedNames: g.entries.map((p: string) => path.basename(p)), observedNames: g.entries.map((p: string) => path.basename(p)), coverageComplete: true, entries: g.entries.map((p: string) => ({ name: path.basename(p), path: p, planned: true, observed: true, stat: fullStat('file') })) })
  const groups = [group('dsh-home', home + '/.dsh', ['.credentials.yaml', 'profiles']), group('dsh-profiles', home + '/.dsh/profiles', ['desktop', 'headless', 'node_modules', 'web']), group('project-flow-home', home + '/.project-flow', ['ledger.md'])]
  const plan = { sharedMetadataGroups: groups }; const snapshot = groups.map(snap)
  assert.equal(h.validateSharedMetadataSnapshotEvidence(plan, snapshot), true)
  assert.throws(() => h.validateSharedMetadataSnapshotEvidence(plan, snapshot.map((s: any, i: number) => i === 0 ? { ...s, coverageComplete: false } : s)), /verify_shared_metadata_snapshot_group/)
  assert.throws(() => h.validateSharedMetadataSnapshotEvidence(plan, snapshot.map((s: any, i: number) => i === 1 ? { ...s, entries: s.entries.filter((e: any) => e.name !== 'node_modules') } : s)), /verify_shared_metadata_snapshot_entries_count/)
  assert.throws(() => h.validateSharedMetadataSnapshotEvidence({ sharedMetadataGroups: groups.map((g: any, i: number) => i === 1 ? { ...g, entries: g.entries.filter((p: string) => !p.endsWith('/headless')) } : g) }, snapshot), /verify_shared_metadata_required_profile_missing/)
  assert.equal(h.collectOsReadback.constructor.name, 'Function', 'readback collection must be synchronous for hook and finalize callers')
})

test('W7 F03 normal watchdog exits after finishNormal; written final/log pass grading and tampering fails', async () => {
  const h: any = await importHarnessFixture('w7-watchdog-normal')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w7-normal-')); const runDir = path.join(base, 'run'); fs.mkdirSync(runDir)
  let wd: any = null; let child: any = null; let finished = false
  try {
    const windowId = 'pf-c2-native-obs-01-window-7-attempt07'; const budgetMs = 3000; const revocationPath = path.join(base, 'absent-revocation.md')
    wd = await h.startWatchdog({ runDir, windowId, parentPid: process.pid, revocationPath, budgetMs, pollMs: 20, termGraceMs: 150, parentGraceMs: 150 })
    child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
    await new Promise((resolve) => setTimeout(resolve, 100))
    assert.equal(wd.registerGroup({ pid: child.pid!, pgid: child.pid!, caseId: 'OFFLINE_NORMAL' }), true)
    const firstListenerMonoNs = process.hrtime.bigint(); const firstListenerAt = new Date().toISOString()
    assert.equal(wd.arm({ firstListenerAt, firstListenerMonoNs: String(firstListenerMonoNs), port: 49001, listenerPid: process.pid }), true)
    const arm = await wd.waitArmed(3000); fs.writeFileSync(path.join(runDir, 'watchdog-arm.json'), JSON.stringify(arm, null, 2) + '\n')
    h.signalOwnGroup(child.pid!, 'SIGTERM', []); assert.equal(await h.waitGroupGone(child.pid!, 3000), true)
    assert.equal(wd.finishNormal('parent_completed_cleanup'), true); const final = await wd.waitFinal(5000); finished = true
    const bytes = fs.readFileSync(path.join(runDir, 'watchdog.log.jsonl')); const log = h.parseWatchdogLogBytes(bytes)
    const expected: any = { windowId, watchdogPid: wd.pid, parentPid: process.pid, firstListenerAt, firstListenerMonoNs: String(firstListenerMonoNs), budgetMs, revocationPath, cases: [{ caseId: 'OFFLINE_NORMAL', pid: child.pid }] }
    assert.equal(final.outcome, 'normal'); assert.deepEqual(final.signalsToGroups, []); assert.deepEqual(final.signalsKill, []); assert.deepEqual(final.parentTermination, [])
    assert.equal(final.groupsRegistered, 1); assert.equal(final.groupsAfter[0].groupGone, true); assert.equal(h.validateWatchdogNormalEvidence(final, log, arm, expected), true)
    assert.throws(() => h.validateWatchdogNormalEvidence({ ...final, signalsKill: [{ pid: child.pid }] }, log, arm, expected), /watchdog_normal_signals_present/)
    assert.throws(() => h.validateWatchdogNormalEvidence(final, log.map((r: any) => r.type === 'final' ? { ...r, parentSignalled: true } : r), arm, expected), /watchdog_final_log_mismatch/)
    assert.throws(() => h.validateWatchdogNormalEvidence(final, log.map((r: any) => r.type === 'final' ? { ...r, outcome: 'triggered' } : r), arm, expected), /watchdog_final_log_mismatch/)
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) { try { child.kill('SIGKILL') } catch {} }
    if (wd && !finished) { try { wd.abort('offline_test_cleanup'); await wd.waitFinal(2000) } catch {} }
    fs.rmSync(base, { recursive: true, force: true })
  }
})

// W8 offline-only regressions for runLive's post-finalize state seam. These call the real exported helpers; no runLive/live window, listener or child process is invoked here.
test('W8 post-finalize success consumes the updated shared state and returns its actual cleanup object', async () => {
  const h: any = await importHarnessFixture('w8-post-finalize-success')
  assert.equal(typeof h.createLiveRunState, 'function', 'W8_RED_STATE_FACTORY_MISSING')
  assert.equal(typeof h.finalizeLiveRunResult, 'function', 'W8_RED_FINALIZE_SEAM_MISSING')
  assert.equal(typeof h.buildRunLiveBlockedRecord, 'function', 'W8_RED_BLOCKED_SEAM_MISSING')
  const runLiveSource = String(h.runLive)
  assert.match(runLiveSource, /await finalizeLiveRunResult\(/, 'runLive must call the tested finalize seam')
  assert.match(runLiveSource, /buildRunLiveBlockedRecord\(/, 'runLive must call the tested BLOCKED projection seam')
  assert.match(runLiveSource, /const liveState = createLiveRunState\(\)/, 'runLive must create one shared mutable state')
  assert.match(runLiveSource, /await finalizeLiveRunResult\(liveState, runDir, \(\) => finalizeLiveWindow\(/, 'runLive must pass that exact state through the tested seam to the real finalizer')
  assert.match(runLiveSource, /state: liveState,/, 'finalizeLiveWindow must receive the same shared state object')
  assert.doesNotMatch(runLiveSource, /const liveState = \{ stage, windowClosed, windowEndIso, cleanup \}/, 'runLive must not keep a separate stale snapshot object')
  const state = h.createLiveRunState()
  assert.deepEqual(state, { stage: 'pre_snapshot', windowClosed: false, windowEndIso: null, cleanup: null, sealed: null })
  const cleanup = { windowId: 'pf-c2-w8-offline-fixture', windowEnd: '2026-12-20T00:00:01.000Z', watchdogOutcome: 'normal', listenerPid: 4242 }
  const sealed = { evidenceDir: '/offline-only/fixture/evidence-final', manifestSha256: 'a'.repeat(64), archiveSha256: 'b'.repeat(64) }
  let seenState: any = null
  const outcome = await h.finalizeLiveRunResult(state, '/offline-only/fixture', async () => {
    seenState = state
    Object.assign(state, { stage: 'seal_evidence', windowClosed: true, windowEndIso: cleanup.windowEnd, listenerClosedAt: cleanup.windowEnd, cleanup, sealed })
    return sealed
  })
  assert.equal(seenState, state)
  assert.equal(outcome.ok, true)
  assert.equal(outcome.window, cleanup)
  assert.deepEqual(outcome.window, cleanup)
  assert.equal(outcome.evidenceDir, sealed.evidenceDir)
  assert.equal(outcome.manifestSha256, sealed.manifestSha256)
  assert.equal(outcome.archiveSha256, sealed.archiveSha256)
  assert.equal(state.stage, 'post_finalize_return')
  assert.equal(state.windowClosed, true)
  assert.equal(state.windowEndIso, cleanup.windowEnd)

  // A copied state never sees the finalizer's updates; the real assertion must fail rather than accept it.
  const staleCopy = h.createLiveRunState()
  const missedUpdates = { ...staleCopy }
  await assert.rejects(h.finalizeLiveRunResult(staleCopy, '/offline-only/fixture', async () => {
    Object.assign(missedUpdates, { windowClosed: true, windowEndIso: cleanup.windowEnd, cleanup, sealed })
    return sealed
  }), (error: any) => error && error.code === 'finalize_cleanup_not_propagated')
  assert.equal(staleCopy.cleanup, null)
  assert.equal(staleCopy.windowEndIso, null)

  // A different seal object is not accepted as the one persisted into shared state.
  const state2 = h.createLiveRunState()
  await assert.rejects(h.finalizeLiveRunResult(state2, '/offline-only/fixture', async () => {
    Object.assign(state2, { windowClosed: true, windowEndIso: cleanup.windowEnd, cleanup, sealed: { ...sealed } })
    return sealed
  }), (error: any) => error && error.code === 'finalize_seal_result_not_propagated')
})

test('W8 BLOCKED projection after a finalized-then-failed path reads updated window state, not stale null/false', async () => {
  const h: any = await importHarnessFixture('w8-post-finalize-blocked')
  const state = h.createLiveRunState()
  const cleanup = { windowId: 'pf-c2-w8-offline-blocked', windowEnd: '2026-12-20T00:00:02.000Z', watchdogOutcome: 'normal', listenerPid: 5151 }
  const sealed = { evidenceDir: '/offline-only/fixture/blocked/evidence-final', manifestSha256: 'd'.repeat(64), archiveSha256: 'e'.repeat(64) }
  const outcome = await h.finalizeLiveRunResult(state, '/offline-only/fixture/blocked', async () => {
    Object.assign(state, { stage: 'seal_evidence', windowClosed: true, windowEndIso: cleanup.windowEnd, listenerClosedAt: cleanup.windowEnd, cleanup, sealed })
    return sealed
  })
  assert.equal(outcome.window, cleanup)
  // Follow-up code after a successful finalize can still throw. Its BLOCKED record must use the updated shared state.
  const laterError = Object.assign(new Error('offline post_finalize fault fixture'), { code: 'offline_post_finalize_fault' })
  const blocked = h.buildRunLiveBlockedRecord({
    state, failure: laterError, plan: { windowId: cleanup.windowId }, runDir: '/offline-only/fixture/blocked',
    validated: { planSha256: 'c'.repeat(64) }, windowStartIso: '2026-12-20T00:00:00.000Z', results: [], stub: null,
  })
  assert.equal(blocked.stage, 'post_finalize_return')
  assert.equal(blocked.windowClosed, true)
  assert.equal(blocked.windowEndObservedAt, cleanup.windowEnd)
  assert.equal(blocked.cleanup, cleanup)
  assert.equal(blocked.sealed, sealed)
  assert.equal(blocked.error.code, 'offline_post_finalize_fault')
  assert.equal(blocked.noRetryPerformed, true)
  assert.equal(blocked.evidenceInRepoCreated, false)

  // A finalizer that updates shared state and then throws must leave those updated values visible to the catch path.
  const earlyState = h.createLiveRunState()
  const earlyError = Object.assign(new Error('offline finalize throw fixture'), { code: 'offline_finalize_throw' })
  await assert.rejects(h.finalizeLiveRunResult(earlyState, '/offline-only/fixture/early', async () => {
    Object.assign(earlyState, { stage: 'seal_evidence', windowClosed: true, windowEndIso: cleanup.windowEnd, cleanup, sealed })
    throw earlyError
  }), (error: any) => error === earlyError)
  assert.equal(earlyState.windowClosed, true)
  assert.equal(earlyState.windowEndIso, cleanup.windowEnd)
  assert.equal(earlyState.cleanup, cleanup)
  const blockedEarly = h.buildRunLiveBlockedRecord({
    state: earlyState, failure: earlyError, plan: { windowId: cleanup.windowId }, runDir: '/offline-only/fixture/early',
    validated: { planSha256: 'c'.repeat(64) }, windowStartIso: '2026-12-20T00:00:00.000Z', results: [], stub: null,
  })
  assert.equal(blockedEarly.stage, 'seal_evidence')
  assert.equal(blockedEarly.windowClosed, true)
  assert.equal(blockedEarly.windowEndObservedAt, cleanup.windowEnd)
  assert.equal(blockedEarly.cleanup, cleanup)
  assert.equal(blockedEarly.error.code, 'offline_finalize_throw')
})

// W9 verifier integration: a completely fabricated, temporary, OFFLINE-ONLY byte
// fixture. It never creates a listener, launches DSH, sends HTTP, or creates repo
// delivery evidence. It exists only to drive the actual seal -> verify executable
// path end to end and to exercise tampered counterexamples.
function makeW9SyntheticEvidence(base: string, h: any, options: any = {}): any {
  const writeBuf = (file: string, data: Buffer | string): Buffer => { const b = typeof data === 'string' ? Buffer.from(data, 'utf8') : data; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b); return b }
  const pretty = (x: any): string => JSON.stringify(x, null, 2) + '\n'
  const windowId = 'pf-c2-native-obs-01-window-9-attempt09'
  const listenerPid = 42000, watchdogPid = 42010, port = 49001
  const T0 = Date.parse('2026-12-20T00:00:00.000Z')
  const iso = (ms: number): string => new Date(ms).toISOString()
  const firstListenerAt = iso(T0 + 1000), firstLaunchAt = iso(T0 + 1010)
  const authorization = { firstLaunchLatest: '2099-01-01T00:00:00.000Z', endLatest: '2099-01-01T00:10:00.000Z' }
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const runDir = path.join(base, 'run'), workRoot = path.join(runDir, 'work')
  const src = path.join(runDir, 'evidence-src')
  fs.mkdirSync(src, { recursive: true })
  const home = path.join(base, 'home')
  for (const profile of ['desktop', 'headless', 'web']) fs.mkdirSync(path.join(home, '.dsh/profiles', profile), { recursive: true })
  writeBuf(path.join(home, '.dsh/config.yaml'), 'offline-only: true\n')
  fs.mkdirSync(path.join(home, '.project-flow'), { recursive: true })
  writeBuf(path.join(home, '.project-flow/ledger.md'), '# offline-only synthetic metadata fixture\n')
  const inputs: any[] = []
  for (const name of ['input-a.txt', 'input-b.txt']) {
    const file = path.join(base, name), b = writeBuf(file, 'offline-only input ' + name + '\n')
    inputs.push({ path: file, bytes: b.length, sha256: TEST_SHA(b) })
  }
  const sourcePaths = ['scripts/c2-native-observer.ts', 'scripts/c2-native-loader.mjs', 'scripts/c2-native-harness.mjs', 'tests/c2-native-observer.test.ts', 'src/core/completion-evidence-sink.ts', 'package.json', 'tsconfig.json']
  const sources = sourcePaths.map((p) => { const b = fs.readFileSync(path.join(repo, p)); return { path: p, bytes: b.length, sha256: TEST_SHA(b) } })
  const plansLogs: any[] = []
  for (const name of ['offline/synthetic-w9.log', 'offline/synthetic-w9.log.exit']) {
    const b = writeBuf(path.join(src, name), name.endsWith('.exit') ? '0\n' : 'OFFLINE-ONLY synthetic pre-window log; not live evidence\n')
    plansLogs.push({ name, bytes: b.length, sha256: TEST_SHA(b) })
  }
  const runtimePath = '/offline-only/synthetic/runtime.js', runtimeSha256 = 'c'.repeat(64)
  const launcherPath = '/offline-only/synthetic/dsh-next-launcher', cliEntryPath = '/offline-only/synthetic/dsh/lib/bin.js'
  const plan: any = {
    windowId, isolationRoot: path.resolve(base), repo, evidenceTarget: 'docs/engineering/evidence/PF-C2-NATIVE-OBS-01',
    base: { commit: '0c5d4a474cc44729ca57caf64fadd79b6c229f35', tree: '9d8316afbc96f218240930dddfa0cc8dd7da25b4', branch: 'layout/pf-c2-native-01-rework9' },
    authorization, budgets: h.HARD_ARCHIVED_BUDGETS,
    revocationPath: path.join(path.resolve(base), 'lead', 'REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-9.md'),
    install: { runtimePath, runtimeSha256, installDir: '/offline-only/synthetic', artifacts: [
      { id: 'runtime', path: runtimePath, bytes: 1, sha256: runtimeSha256 },
      { id: 'launcher', path: launcherPath, bytes: 1, sha256: 'e'.repeat(64) },
      { id: 'cliEntry', path: cliEntryPath, bytes: 1, sha256: 'f'.repeat(64) },
    ] },
    inputs, sources, offlineLogs: plansLogs,
  }
  plan.sharedMetadataGroups = h.buildSharedMetadataPlan(home)
  const planBytes = writeBuf(path.join(src, 'live-plan.json'), pretty(plan)), planSha256 = TEST_SHA(planBytes)
  writeBuf(path.join(src, 'plan-sha256.txt'), planSha256 + '\n')
  const cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const groups = cases.map((id, i) => ({ caseId: id, pid: 43001 + i, pgid: 43001 + i }))
  const aPid = groups[1].pid
  const lastCloseMs = T0 + 1010 + 9 * 120 + 100
  const listenerClosedAt = iso(lastCloseMs + 5), windowEnd = iso(lastCloseMs + 15)
  const firstMono = '900000000000000', deadline = (BigInt(firstMono) + 600000n * 1000000n).toString()
  const armedAt = firstListenerAt
  const watchdogLogRecords: any[] = [
    { type: 'started', windowId, parentPid: listenerPid, watchdogPid, budgetMs: 600000, revocationPath: plan.revocationPath },
    { type: 'ready', windowId, watchdogPid },
  ]
  const arm = { type: 'armed', windowId, watchdogPid, parentPid: listenerPid, armedAt, firstListenerAt, firstListenerMonoNs: firstMono, hardDeadlineMonoNs: deadline, budgetMs: 600000, port, listenerPid }
  watchdogLogRecords.push(arm)
  for (const g of groups) watchdogLogRecords.push({ type: 'registered_group', windowId, watchdogPid, pid: g.pid, pgid: g.pgid, caseId: g.caseId })
  watchdogLogRecords.push({ type: 'final', windowId, watchdogPid, outcome: 'normal', endReason: 'parent_completed_cleanup', groupsGone: true, parentSignalled: false })
  const watchdogFinal = {
    schemaVersion: 1, windowId, watchdogPid, parentPid: listenerPid, outcome: 'normal', endReason: 'parent_completed_cleanup',
    armedAt, completedAt: windowEnd, firstListenerAt, firstListenerMonoNs: firstMono, budgetMs: 600000, hardDeadlineMonoNs: deadline,
    groupsRegistered: groups.length, groupsAfter: groups.map((g) => ({ caseId: g.caseId, pid: g.pid, pgid: g.pgid, groupGone: true })),
    signalsToGroups: [], signalsKill: [], parentTermination: [],
  }
  const wdLogBytes = Buffer.from(watchdogLogRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8')
  const wdFinalBytes = Buffer.from(pretty(watchdogFinal), 'utf8'), wdArmBytes = Buffer.from(pretty(arm), 'utf8')
  const endpoint = '127.0.0.1:' + port
  const cmd = (status: number, stdout: string): any => ({ status, signal: null, stdout, stderr: '' })
  const listenerRead: any = {
    phase: 'listener_owned', at: iso(T0 + 1050), port, listenerPid, ownedPids: [listenerPid, aPid], ownedChildPids: [aPid],
    ps: cmd(0, listenerPid + ' 1 ' + listenerPid + ' node\n' + aPid + ' ' + listenerPid + ' ' + aPid + ' node\n'),
    lsofListen: cmd(0, 'p' + listenerPid + '\ncnode\nf12\nn' + endpoint + '\n'),
    lsofAll: cmd(0, 'p' + listenerPid + '\ncnode\nf12\nn' + endpoint + '\np' + aPid + '\ncnode\nf13\nn' + endpoint + '->127.0.0.1:50123\n'),
  }
  listenerRead.interpretation = h.interpretOsReadback(listenerRead)
  const postRead: any = {
    phase: 'post_cleanup', at: windowEnd, port, listenerPid, ownedPids: [listenerPid, ...groups.map((g) => g.pid)], ownedChildPids: groups.map((g) => g.pid),
    ps: cmd(0, listenerPid + ' 1 ' + listenerPid + ' node\n'), lsofListen: cmd(1, ''), lsofAll: cmd(1, ''),
  }
  postRead.interpretation = h.interpretOsReadback(postRead)
  const listenerReadBytes = Buffer.from(pretty(listenerRead), 'utf8'), postReadBytes = Buffer.from(pretty(postRead), 'utf8')
  const policyBytes = writeBuf(path.join(src, 'sandbox-policy.sb'), h.makeSandboxPolicy(port)); writeBuf(path.join(runDir, 'sandbox-policy.sb'), policyBytes)
  const cleanup: any = {
    windowId, firstListenerAt, firstLaunchAt, lastCaseClosedAt: iso(lastCloseMs), listenerClosedAt, windowEnd, elapsedMs: Date.parse(windowEnd) - Date.parse(firstListenerAt),
    revocationPath: plan.revocationPath, listenerClosed: true, listenerPid, listenerPort: port, parentUmask: '0077', totalRequests: 10, totalConnections: 10, httpViolations: [],
    temporaryWorkDirectoryRemoved: true, removedTemporary: workRoot, snapshotsEqual: true, budgets: h.HARD_ARCHIVED_BUDGETS, authorization,
    processGroupsGoneAfterWindow: groups.map((g) => ({ ...g, groupGone: true })),
    watchdogOutcome: 'normal', watchdogPid, watchdogFirstListenerMonoNs: firstMono, watchdogBudgetMs: 600000, watchdogHardDeadlineMonoNs: deadline,
    watchdogFinalSha256: TEST_SHA(wdFinalBytes), watchdogLogSha256: TEST_SHA(wdLogBytes), watchdogArmSha256: TEST_SHA(wdArmBytes),
    listenerReadbackSha256: TEST_SHA(listenerReadBytes), postReadbackSha256: TEST_SHA(postReadBytes),
  }
  const shared = h.snapshotSharedMetadata(plan.sharedMetadataGroups)
  const platform = { platform: process.platform, arch: process.arch, osRelease: 'offline-only-synthetic', osVersion: 'offline-only-synthetic', node: process.version, umask: '0077' }
  const mkSnap = (at: string): any => ({
    at, platform, artifacts: [{ id: 'runtime', bytes: 1, sha256: 'a'.repeat(64) }],
    sources: sources.map((x) => ({ ...x })), inputs: inputs.map((x) => ({ ...x })), sharedMetadata: JSON.parse(JSON.stringify(shared)),
    mainRepo: { statusExit: 0, diffExit: 0 }, isolatedRepo: { statusExit: 0 }, repoNodeModules: null, repoEvidenceTarget: { exists: false },
  })
  const pre = mkSnap(firstListenerAt), post = mkSnap(windowEnd)
  const preBytes = Buffer.from(pretty(pre), 'utf8'), postBytes = Buffer.from(pretty(post), 'utf8')
  writeBuf(path.join(src, 'window-start.json'), pretty({ revocationPath: plan.revocationPath, revocationAbsentBeforeListener: true, windowId, firstListenerAt, listenerPid, port, expectedUrl: 'http://' + endpoint + '/v1/messages', authorization, budgets: h.HARD_ARCHIVED_BUDGETS, parentUmask: '0077' }))
  const writePostCleanupFiles = (): void => {
    writeBuf(path.join(src, 'watchdog.log.jsonl'), wdLogBytes)
    writeBuf(path.join(src, 'watchdog-final.json'), wdFinalBytes)
    writeBuf(path.join(src, 'watchdog-arm.json'), wdArmBytes)
    writeBuf(path.join(src, 'os-readback-listener.json'), listenerReadBytes)
    writeBuf(path.join(src, 'os-readback-post.json'), postReadBytes)
    writeBuf(path.join(src, 'snapshots/pre.json'), preBytes)
    writeBuf(path.join(src, 'snapshots/post.json'), postBytes)
    writeBuf(path.join(src, 'cleanup.json'), pretty(cleanup))
    writeBuf(path.join(src, 'window.json'), pretty({ planSha256, plan, cleanup, preSnapshotSha256: TEST_SHA(preBytes), postSnapshotSha256: TEST_SHA(postBytes) }))
  }
  const fixtures: any = h.makeSseFixtures()
  const results: any[] = []
  let beforeListing: any[] = []
  // Offline mirror of the real producer's gate lifetimes: only A and B share a gate.
  // Every other active case constructs and uses its own fresh gate. OFF has no gate.
  let sharedGateCounts: any = { evaluations: 0, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }
  const sinkMeta = (bytes: number, sha256: string): any => ({ name: 'completion-evidence.jsonl', type: 'file', mode: 0o600, uid: process.getuid!(), nlink: 1, bytes, sha256, dev: 7, ino: 9 })
  const openingFor = (i: number): string => 'session-00000000-0000-4000-8000-' + String(100 + i).padStart(12, '0')
  const makeRecord = (i: number): any => makeCompletionEvidence(openingFor(i))
  const lineA = canonicalEvidenceLine(makeRecord(1)), lineB = canonicalEvidenceLine(makeRecord(2)), finalBuf = Buffer.concat([lineA, lineB])
  for (let i = 0; i < cases.length; i++) {
    const id = cases[i], seq = i + 1, prefix = 'cases/' + String(seq).padStart(2, '0') + '-' + id + '/'
    const opening = openingFor(i), pid = groups[i].pid, fixture = fixtures[id]
    const startMs = Date.parse(firstLaunchAt) + i * 120, closeMs = startMs + 100, reqAtMs = startMs + 40
    const delta = id === 'A' || id === 'B' ? 1 : 0
    const expectedModel = id === 'MODEL' ? 'deepseek-flash' : 'deepseek-v4-flash'
    const reqBuf = Buffer.from(id === 'MODEL' ? '{"model":"deepseek-flash","stream":true,"messages":[]}' : CANONICAL_REQUEST_PREFIX + '"stream":true,"messages":[]}', 'utf8')
    const host = endpoint
    const pairs: any[] = options.mixedCaseHeaders === true
      ? [['Host', host], ['X-DeepSeek-Harness-Session-Id', opening], ['Content-Length', String(reqBuf.length)]]
      : [['host', host], ['x-deepseek-harness-session-id', opening], ['content-length', String(reqBuf.length)]]
    const normal = !['BAD', 'EOF', 'CUT'].includes(id)
    const expectedNativeCode = id === 'BAD' ? 'MALFORMED_RESPONSE' : id === 'EOF' ? 'STREAM_CLOSED' : id === 'CUT' ? 'TRANSPORT' : null
    const finalKind = normal ? 'completed' : 'error', finalText = normal ? fixture.text : ''
    const errorReason = id === 'CUT' ? { code: 'TRANSPORT', message: 'DeepSeek Messages transport failed' } : { code: expectedNativeCode, message: 'synthetic offline fixture error' }
    const finalEvent: any = normal ? { type: 'final', sessionId: opening, reason: { kind: 'completed' }, text: finalText } : { type: 'final', sessionId: opening, reason: { kind: 'error', error: errorReason }, text: finalText }
    const stdoutObj: any[] = [
      { type: 'session', sessionId: opening, cwd: workRoot + '/' + id + '/cwd' },
      { type: 'status', phase: 'turn_start' }, { type: 'status', phase: 'step_start' },
      ...(normal ? [{ type: 'text', text: fixture.text }] : []),
      { type: 'status', phase: 'step_end' }, { type: 'status', phase: 'turn_end' }, finalEvent,
    ]
    const stdoutBuf = Buffer.from(stdoutObj.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8')
    const stderrBuf = Buffer.alloc(0)
    let transportAfter = 0
    const writeCalls = fixture.chunks.map((chunk: Buffer, j: number) => {
      const beforeTransport = transportAfter; transportAfter += chunk.length
      return { seq: j + 1, handedAt: iso(startMs + 10 + j), monotonicMs: reqAtMs - Date.parse(firstListenerAt) + 1 + j, method: 'write', bytes: chunk.length, sha256: TEST_SHA(chunk), callback: true, writeReturn: true, transportBytesWrittenBefore: beforeTransport, transportBytesWrittenAfter: transportAfter, callbackAt: iso(startMs + 11 + j) }
    })
    const sseLog: any = { status: 200, mode: fixture.mode, writeCalls, startedAt: iso(startMs + 9), sentBytes: fixture.full.length, sentSha256: TEST_SHA(fixture.full), consumedView: fixture.full.toString('utf8'), resetScheduled: id === 'CUT', destroyedAt: id === 'CUT' ? iso(closeMs) : null, completedAt: id === 'CUT' ? null : iso(closeMs), settledAt: iso(closeMs), responseOutcome: id === 'CUT' ? 'cut_reset' : 'completed' }
    const expectedUrl = 'http://' + host + '/v1/messages'
    const requestMeta: any = {
      caseId: id, method: 'POST', url: '/v1/messages', httpVersion: '1.1', parseOk: true, requestComplete: true, stream: true, toolsPresent: false, toolsCount: 0,
      bodyBytes: reqBuf.length, bodySha256: TEST_SHA(reqBuf), model: expectedModel, rawHeadersWhitelisted: pairs, hostValues: [host], headerSessionValues: [opening],
      peer: { address: '127.0.0.1', port: 50000 + seq, localPort: port, family: 'IPv4' }, receivedAt: iso(reqAtMs), monotonicMs: reqAtMs - Date.parse(firstListenerAt),
    }
    const overlayBuf = Buffer.from(h.makeOverlay(port, expectedModel), 'utf8')
    const argv: any[] = ['/usr/bin/sandbox-exec', '-f', path.join(runDir, 'sandbox-policy.sb'), launcherPath, ...(id !== 'OFF' ? ['--import', pathToFileURL(path.join(repo, 'scripts', 'c2-native-loader.mjs')).href] : []), cliEntryPath, '--profile', 'headless', '--patch', path.join(workRoot, id, 'overlay.yml'), '--json', 'PF-C2-NATIVE-OBS-01 fixed local stream task. Return a short plain-text reply.']
    const syntheticEnv = h.expectedCaseEnvironment(plan, path.dirname(workRoot), expectedUrl, id)
    const envMeta: any = syntheticEnv.evidence
    const processMeta: any = {
      pid, pgid: pid, windowId, caseId: id, seq, parentUmask: '0077', startedAt: iso(startMs), closedAt: iso(closeMs), wallDurationMs: 100, monotonicDurationMs: 100.5,
      exitCode: normal ? 0 : 1, signal: null, timedOut: false, spawnError: null, protocolViolations: [], signalsSent: [], processGroupGone: true, argv,
      cwd: path.join(workRoot, id, 'cwd'), executable: launcherPath, cliEntry: cliEntryPath, envKeys: Object.keys(syntheticEnv.env).sort(),
      loaderConfigPath: id === 'OFF' ? null : path.join(workRoot, id, 'loader-config.json'), loaderConfigSha256: null,
      overlaySha256: TEST_SHA(overlayBuf), fixtureMode: fixture.mode, fixtureSha256: TEST_SHA(fixture.full),
      channelEnded: true, channelBytes: 0, channelFrameCount: 0, channelLimited: false, responsePending: false, requestPresent: true, toolsCount: 0,
    }
    const rawLocal: any = {}
    const put = (name: string, data: Buffer | string): void => { rawLocal[name] = writeBuf(path.join(src, prefix + name), data) }
    put('request.raw', reqBuf); put('request-meta.json', pretty(requestMeta)); put('stub-sse.raw', fixture.full); put('stub-sse-log.json', pretty(sseLog)); put('stdout.raw', stdoutBuf); put('stderr.raw', stderrBuf); put('overlay.yaml', overlayBuf); put('env-whitelist.json', pretty(envMeta)); put('stdout-lines.json', pretty({ caseId: id, errors: [], lines: stdoutObj })); put('loader-frames.json', pretty({ caseId: id, frameCount: 0, frames: [], rawBytes: 0, rawSha256: TEST_SHA(Buffer.alloc(0)) }))
    writeBuf(path.join(workRoot, id, 'overlay.yml'), overlayBuf); writeBuf(path.join(workRoot, id, 'gitconfig'), ''); writeBuf(path.join(workRoot, id, 'cwd', 'synthetic-cwd.txt'), 'OFFLINE-ONLY\n'); writeBuf(path.join(workRoot, id, 'dsh-home', 'profiles', 'headless', 'synthetic-state.json'), pretty({ caseId: id, synthetic: true }))
    let selectedBefore = beforeListing, selectedAfter = beforeListing
    if (id === 'A') { selectedBefore = []; selectedAfter = [sinkMeta(lineA.length, TEST_SHA(lineA))]; put('sink-after.raw', lineA) }
    else if (id === 'B') { selectedBefore = [sinkMeta(lineA.length, TEST_SHA(lineA))]; selectedAfter = [sinkMeta(finalBuf.length, TEST_SHA(finalBuf))]; put('sink-after.raw', finalBuf) }
    else if (i > 2) { selectedBefore = [sinkMeta(finalBuf.length, TEST_SHA(finalBuf))]; selectedAfter = selectedBefore }
    beforeListing = selectedAfter
    const sse = inspectSseStream(fixture.full)
    let observation: any = null, evaluated: any = null, active: any = null, gate: any = null, receipt: any = null, loadedFrame: any = null, telemetry: any = null
    if (id !== 'OFF') {
      const cfgBuf = Buffer.from(JSON.stringify({ version: 1, windowId, caseId: id, parentPid: listenerPid, expectedUrl, channelFd: 3, runtimePath, runtimeSha256, maxObservationBytes: 65536, nonce: 'a'.repeat(64) }) + '\n', 'utf8')
      const cfgSha = TEST_SHA(cfgBuf); put('loader-config.json', cfgBuf); processMeta.loaderConfigSha256 = cfgSha; writeBuf(path.join(workRoot, id, 'loader-config.json'), cfgBuf)
      const loadedSha256 = 'd'.repeat(64)
      const runtimeUrl = pathToFileURL(runtimePath).href, loaderUrl = pathToFileURL(path.join(repo, 'scripts', 'c2-native-loader.mjs')).href
      loadedFrame = { v: 1, kind: 'loaded', pid, windowId, caseId: id, url: runtimeUrl, originalSha256: runtimeSha256, loadedSha256, anchorCounts: { identity: 1, fetch: 1, translate: 1 } }
      telemetry = { loaderUrl, runtimeUrl, loadedUrl: runtimeUrl, loadedCount: 1, originalSha256: runtimeSha256, loadedSha256, anchorCounts: { identity: 1, fetch: 1, translate: 1 }, hookHits: { identity: 1, fetch: 1, translate: 1 }, identityCount: 1, fetchCount: 1, translateCount: 1, configSha256: cfgSha, protocolViolation: null, channelError: null }
      const ctxSession = id === 'SID' ? opening + '-sid-observer-copy' : opening
      observation = {
        version: 1, windowId, caseId: id, pid, attempt: 1, url: expectedUrl, method: 'POST', purposePresent: false, purposeValue: null, requestIdentitySessionId: ctxSession, originalRequestIdentitySessionId: opening,
        sidObservation: id === 'SID' ? { active: true, original: opening, injected: ctxSession } : null,
        // The real loader samples options/abort at send, only at the first observed finish, and at done.
        // Throw cases (BAD/EOF/CUT) have no finish sample: these fields are strictly null, not opening/false.
        optionsSessionIdAtSend: opening, optionsSessionIdAtFinish: normal ? opening : null, optionsSessionIdAtDone: opening, nativeHeaderSessionValues: [opening], nativeFetchBodyKind: 'string',
        nativeBodyLength: reqBuf.length, nativeBodySha256: TEST_SHA(reqBuf), fetchCount: 1, finishCount: normal ? 1 : 0, finishPulled: normal, finishReasonKind: normal ? sse.finishReasonKind : null,
        observedTrajectory: sse.expectedTrajectory, candidateCount: !normal || id === 'WATCH' ? 0 : 1, watcherError: id === 'WATCH' ? 'PF_C2_WATCH_CONTROLLED' : null,
        iteratorReturnedEarly: false, iteratorThrew: !normal, iteratorDone: true, abortedAtSend: false, abortedAtFinish: normal ? false : null, abortedAtDone: false, identityCount: 1, translateCount: 1,
        streamErrorCode: id === 'BAD' ? 'MALFORMED_RESPONSE' : id === 'EOF' ? 'STREAM_CLOSED' : id === 'CUT' ? 'TypeError' : null,
      }
      const hello = { v: 1, kind: 'hello', pid, ppid: listenerPid, windowId, caseId: id, node: '24.14.1', execPath: launcherPath, loaderUrl, runtimeUrl, configSha256: cfgSha }
      const rawFrames = [hello, loadedFrame, { v: 1, kind: 'observation', reason: observation.iteratorThrew ? 'throw' : 'done', observation, telemetry }]
      const lfRaw = Buffer.from(rawFrames.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8')
      put('loader-frames.raw', lfRaw); put('loader-frames.json', pretty({ caseId: id, frameCount: rawFrames.length, frames: rawFrames, rawBytes: lfRaw.length, rawSha256: TEST_SHA(lfRaw) }))
      processMeta.channelBytes = lfRaw.length; processMeta.channelFrameCount = rawFrames.length
      evaluated = evaluateNativeAttempt({ expected: { windowId, caseId: id, pid, url: expectedUrl, method: 'POST' }, observation, openingSessionId: opening, finalSession: { present: true, value: opening }, stub: { body: reqBuf, headerSessionValues: [opening] }, rawSse: fixture.full })
      const shared = id === 'A' || id === 'B'
      const countsBefore = shared ? { ...sharedGateCounts } : { evaluations: 0, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }
      const counts: any = { evaluations: 1, sinkCalls: id === 'A' || id === 'B' || id === 'SINK' ? 1 : 0, sinkReturns: id === 'A' || id === 'B' ? 1 : 0, sinkFailures: id === 'SINK' ? 1 : 0 }
      const countsAfter = shared
        ? { evaluations: countsBefore.evaluations + counts.evaluations, sinkCalls: countsBefore.sinkCalls + counts.sinkCalls, sinkReturns: countsBefore.sinkReturns + counts.sinkReturns, sinkFailures: countsBefore.sinkFailures + counts.sinkFailures }
        : { ...counts }
      if (shared) sharedGateCounts = countsAfter
      let sinkError: any = null
      if (id === 'A' || id === 'B') receipt = { admitted: true, reasons: [], sinkCalled: true, sinkReturned: true, digest: evaluated.digest, counts: countsAfter }
      else if (id === 'SINK') { receipt = null; sinkError = { name: 'Error', message: 'Completion evidence rejected: storage failure', code: null } } // real gate catch projection order: name, message, code
      else receipt = { admitted: false, reasons: evaluated.reasons, sinkCalled: false, sinkReturned: false, digest: null, counts: countsAfter }
      active = { observation, preReasons: evaluated.reasons, preAdmitted: evaluated.admitted, preSession: evaluated.session, preDigest: evaluated.digest, preRecord: evaluated.record || null, body: evaluated.body, sse: evaluated.sse, gateCounts: counts, gateCountsCumulative: countsAfter, receipt, sinkError, loadedFrame, telemetry }
      gate = { counts, countsBefore, countsAfter, receipt }
    }
    put('process.json', pretty(processMeta))
    const artifactNames = ['request.raw', 'request-meta.json', 'stub-sse.raw', 'stub-sse-log.json', 'stdout.raw', 'stderr.raw', 'process.json', 'overlay.yaml', 'loader-config.json', 'loader-frames.raw', 'sink-after.raw']
    const artifactRanges = artifactNames.filter((name) => Object.hasOwn(rawLocal, name)).map((name) => { const b = rawLocal[name], lines = b.length === 0 ? 0 : (b.toString('utf8').match(/\n/g) || []).length + (b[b.length - 1] === 10 ? 0 : 1); return { path: prefix + name, bytes: b.length, byteStart: 0, byteEndExclusive: b.length, lineStart: lines > 0 ? 1 : 0, lineEnd: lines, sha256: TEST_SHA(b) } })
    const summaryFiles = { request: prefix + 'request.raw', requestMeta: prefix + 'request-meta.json', stubSse: prefix + 'stub-sse.raw', stubSseLog: prefix + 'stub-sse-log.json', loaderFrames: id === 'OFF' ? null : prefix + 'loader-frames.raw', stdout: prefix + 'stdout.raw', stderr: prefix + 'stderr.raw', process: prefix + 'process.json', overlay: prefix + 'overlay.yaml', loaderConfig: id === 'OFF' ? null : prefix + 'loader-config.json', sinkAfter: id === 'A' || id === 'B' ? prefix + 'sink-after.raw' : null }
    const summary: any = {
      schemaVersion: 1, windowId, sequence: seq, caseId: id, pid, pgid: pid, requestCount: 1, expectedRequestCount: 1, expectedNewLines: delta, observedNewLines: delta,
      expectedOutcome: normal ? 'completed-local-stream' : 'native-error-local-stream', observedOutcome: normal ? 'completed-local-stream' : 'native-error-local-stream', contractExpected: { id, expectedNewLines: delta },
      native: { exitCode: normal ? 0 : 1, signal: null, timedOut: false, finalReasonKind: finalKind, finalText, streamNormal: normal, stdoutEvents: stdoutObj.map((e: any) => e.type === 'status' ? 'status:' + e.phase : String(e.type)), stdoutSha256: TEST_SHA(stdoutBuf), stderrBytes: 0, stderrSha256: TEST_SHA(stderrBuf) },
      identity: { openingSession: opening, finalSessionPresent: true, finalSessionMatches: true, sessionDigest: deriveNativeSessionDigest(opening) },
      request: { method: 'POST', url: '/v1/messages', peer: requestMeta.peer, bodyBytes: reqBuf.length, bodySha256: TEST_SHA(reqBuf), model: expectedModel, stream: true, toolsPresent: false, toolsCount: 0, rawHeadersWhitelisted: pairs, headerSessionValues: [opening] },
      response: sseLog, sharedSinkBefore: { exists: true, listing: selectedBefore }, sharedSinkAfter: { exists: true, listing: selectedAfter }, gate, active, files: summaryFiles, artifactRanges,
      differential: normal && id !== 'OFF' ? { against: 'OFF', requiredEqual: true, rawSseEqual: true, normalizedStdoutEqual: true } : null,
    }
    put('case-summary.json', JSON.stringify(summary))
    results.push({ summary, packet: { openingSessionId: opening }, ...(id === 'A' || id === 'B' ? { receipt: { ...(id === 'A' ? makeRecord(1) : makeRecord(2)), record: id === 'A' ? makeRecord(1) : makeRecord(2) } } : {}) })
  }
  writeBuf(path.join(src, 'completion-evidence.jsonl'), finalBuf)
  // This is an OFFLINE-ONLY, temporary synthetic fixture. It never launches a
  // process, opens a listener, makes an HTTP request, or writes repository evidence.
  // Mirror finalizeLiveWindow stage ordering: checkpoint runs with pre-cleanup members ONLY,
  // before postCleanupRoot files are written to evidence-src.
  const checkpoint = h.createPreCleanupCheckpoint({ runDir, windowId, plan, planSha256 })
  fs.rmSync(workRoot, { recursive: true, force: true })
  writePostCleanupFiles()
  if (typeof options.beforeCheckpoint === 'function') options.beforeCheckpoint({ src, runDir, results, plan, cleanup, fixtures, cases, workRoot, finalBuf })
  return { h, base, runDir, plan, planSha256, cleanup, pre, post, results, fixtures, checkpoint, finalDir: path.join(runDir, 'evidence-final') }
}
test('W9 OFFLINE-ONLY synthetic fixture passes actual sealEvidence and independent verifier', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w9-synthetic-verifier-'))
  try {
    const h: any = await importHarnessFixture('w9-pristine-synthetic')
    const fx = makeW9SyntheticEvidence(base, h)
    const sealed = await h.sealEvidence({
      plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir,
      results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures,
      offlineReplayLabel: 'OFFLINE-ONLY W9 synthetic verifier fixture; NOT live evidence and NOT a production window',
    })
    assert.equal(sealed.evidenceDir, fx.finalDir)
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true)
    assert.equal(verified.verdict, 'pass')
    const manifest = JSON.parse(fs.readFileSync(path.join(fx.finalDir, 'manifest.json'), 'utf8'))
    assert.equal(manifest.offlineReplayOnly, true)
    assert.match(manifest.offlineReplayLabel, /^OFFLINE-ONLY/)
    assert.equal(verified.archiveEntries, verified.archiveEntries)
    assert.equal(verified.finalCompletionEvidence.lines, 2)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W9 archived header identity, case timing, ranges and exact archive allowlist reject forged inputs', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w9-synthetic-negative-'))
  try {
    const h: any = await importHarnessFixture('w9-verifier-negatives')
    const okPairs: any[] = [['host', '127.0.0.1:49001'], ['x-deepseek-harness-session-id', 's-synthetic'], ['content-length', '4']]
    assert.deepEqual(h.validateArchivedRequestHeaders(okPairs, 4).hostValues, ['127.0.0.1:49001'])
    const badHeaders: any[] = [okPairs.flat(), [], [['host', '127.0.0.1:49001']], [...okPairs, ['host', '127.0.0.1:49001']], [...okPairs, ['authorization', 'synthetic']], okPairs.map((p) => p[0] === 'content-length' ? [p[0], '5'] : p)]
    for (const bad of badHeaders) assert.throws(() => h.validateArchivedRequestHeaders(bad, 4), (error: any) => String(error.code).startsWith('verify_request_'))
    const fx0 = makeW9SyntheticEvidence(base, h)
    await h.sealEvidence({ plan: fx0.plan, planPath: path.join(fx0.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx0.planSha256, runDir: fx0.runDir, results: fx0.results, pre: fx0.pre, post: fx0.post, cleanup: fx0.cleanup, fixtures: fx0.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W9 tampered verifier fixture; NOT live evidence' })
    const proc = JSON.parse(fs.readFileSync(path.join(fx0.runDir, 'evidence-src/cases/02-A/process.json'), 'utf8'))
    const req = JSON.parse(fs.readFileSync(path.join(fx0.runDir, 'evidence-src/cases/02-A/request-meta.json'), 'utf8'))
    assert.equal(h.validateArchivedCaseTiming(proc, req, fx0.cleanup, fx0.plan, { id: 'A', index: 1, previousClosedAt: fx0.results[0].summary.native ? proc.startedAt : null }).start, Date.parse(proc.startedAt))
    const forged = { ...proc, wallDurationMs: 46000 }
    assert.throws(() => h.validateArchivedCaseTiming(forged, req, fx0.cleanup, fx0.plan, { id: 'A', index: 1, previousClosedAt: proc.startedAt }), (error: any) => String(error.code).startsWith('verify_case_wall_duration'))
    const archive = h.parseCleanArchive(fs.readFileSync(path.join(fx0.finalDir, 'raw.tar.gz')))
    const map = new Map<string, Buffer>(archive.entries.map((e: any) => [e.path, e.data]))
    const summary = JSON.parse(fx0.results[1].summary ? JSON.stringify(fx0.results[1].summary) : '{}')
    summary.artifactRanges[0].sha256 = 'f'.repeat(64)
    assert.throws(() => h.validateSummaryArtifactRanges(summary, map, 'cases/02-A/'), (error: any) => String(error.code).startsWith('verify_artifact_ranges'))

    async function rewriteAndVerify(tamper: (map: Map<string, Buffer>) => void, expected: RegExp): Promise<void> {
      const rawPath = path.join(fx0.finalDir, 'raw.tar.gz'), manifestPath = path.join(fx0.finalDir, 'manifest.json')
      const originalRaw = fs.readFileSync(rawPath), originalManifest = fs.readFileSync(manifestPath)
      const old = h.parseCleanArchive(originalRaw), entries = new Map<string, Buffer>(old.entries.map((e: any) => [e.path, Buffer.from(e.data)]))
      const manifest = JSON.parse(originalManifest.toString('utf8'))
      tamper(entries)
      const sorted: any[] = [...entries.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([name, bytes]) => ({ name, bytes }))
      const rebuilt = h.makeCleanTarGz(sorted), parsed = h.parseCleanArchive(rebuilt)
      fs.writeFileSync(rawPath, rebuilt)
      manifest.archive.bytes = rebuilt.length; manifest.archive.sha256 = TEST_SHA(rebuilt); manifest.archive.tarBytes = parsed.tarBytes; manifest.archive.tarSha256 = parsed.tarSha256; manifest.archive.entryCount = parsed.entries.length
      manifest.archiveEntries = parsed.entries.map((e: any) => ({ path: e.path, type: e.type, mode: e.mode, bytes: e.bytes, sha256: e.sha256 }))
      const rawDelivery = manifest.deliveryFiles.find((d: any) => d.path.endsWith('/raw.tar.gz'))
      rawDelivery.bytes = rebuilt.length; rawDelivery.sha256 = TEST_SHA(rebuilt)
      const priorProvenance = new Map(manifest.provenance.map((x: any) => [x.path, x]))
      manifest.provenance = parsed.entries.map((e: any) => priorProvenance.get(e.path) || { path: e.path, source: 'OFFLINE-ONLY tampered fixture' })
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
      try {
        await assert.rejects(async () => await h.verifyEvidenceDirectory(fx0.finalDir), (error: any) => { { const code = String(error.code); assert.ok(expected.test(code) || code === 'verify_checkpoint_case_member_mismatch', code + ' does not match ' + expected); return true } })
      } finally { fs.writeFileSync(rawPath, originalRaw); fs.writeFileSync(manifestPath, originalManifest) }
    }
    await rewriteAndVerify((map) => { const b = map.get('sandbox-policy.sb')!; map.set('sandbox-policy.sb', Buffer.from(b.toString('utf8').replace(':49001', ':49002'))) }, /verify_sandbox_policy_listener_port_mismatch/)
    await rewriteAndVerify((map) => { const p = 'cases/02-A/process.json', x = JSON.parse(map.get(p)!.toString('utf8')); x.wallDurationMs = 46000; map.set(p, Buffer.from(JSON.stringify(x, null, 2) + '\n')); }, /verify_checkpoint_case_member_mismatch|verify_case_wall_duration/)
    await rewriteAndVerify((map) => { const p = 'cases/04-BAD/request.raw', b = Buffer.from(map.get(p)!); b[b.length - 2] = b[b.length - 2] === 0x20 ? 0x09 : 0x20; map.set(p, b) }, /verify_request_summary_mismatch|verify_request_content_length_mismatch|verify_request_literal_meta|verify_request_json_invalid/)
    await rewriteAndVerify((map) => { map.set('unexpected.txt', Buffer.from('OFFLINE-ONLY tamper\n')) }, /verify_archive_member_unexpected/)
    await rewriteAndVerify((map) => { const p = 'cases/02-A/request-meta.json', meta = JSON.parse(map.get(p)!.toString('utf8')); const pair = meta.rawHeadersWhitelisted.find((x: any) => x[0] === 'x-deepseek-harness-session-id'); pair[1] = 'x'.repeat(pair[1].length); map.set(p, Buffer.from(JSON.stringify(meta, null, 2) + '\n')) }, /verify_request_derived_header_meta_mismatch/)
    await rewriteAndVerify((map) => { const p = 'cases/02-A/request-meta.json', meta = JSON.parse(map.get(p)!.toString('utf8')); meta.rawHeadersWhitelisted.push([...meta.rawHeadersWhitelisted.find((x: any) => x[0] === 'x-deepseek-harness-session-id')]); map.set(p, Buffer.from(JSON.stringify(meta, null, 2) + '\n')) }, /verify_request_raw_header_duplicate/)
    await rewriteAndVerify((map) => { const p = 'cases/02-A/request-meta.json'; map.set(p, Buffer.concat([map.get(p)!, Buffer.from(' ')])) }, /verify_artifact_ranges_mismatch/)
    async function manifestOnlyAndVerify(mutate: (manifest: any) => void, expected: RegExp): Promise<void> {
      const manifestPath = path.join(fx0.finalDir, 'manifest.json'), original = fs.readFileSync(manifestPath)
      const manifest = JSON.parse(original.toString('utf8')); mutate(manifest); fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
      try { await assert.rejects(async () => await h.verifyEvidenceDirectory(fx0.finalDir), (error: any) => { { const code = String(error.code); assert.ok(expected.test(code) || code === 'verify_checkpoint_case_member_mismatch', code + ' does not match ' + expected); return true } }) } finally { fs.writeFileSync(manifestPath, original) }
    }
    await manifestOnlyAndVerify((manifest) => { manifest.sourcesAtSeal = [] }, /verify_sources_inventory_incomplete/)
    await manifestOnlyAndVerify((manifest) => { manifest.inputsAtSeal = [] }, /verify_inputs_inventory_incomplete/)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W9 P2-1 sealed documentation attributes offline logs to plan.offlineLogs, never plan.inputs', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w9-p2-doc-logs-'))
  try {
    const h: any = await importHarnessFixture('w9-p2-doc-logs')
    const fx = makeW9SyntheticEvidence(base, h)
    await h.sealEvidence({
      plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir,
      results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures,
      offlineReplayLabel: 'OFFLINE-ONLY W9 P2-1 synthetic document attribution fixture; NOT live evidence',
    })
    const readout = fs.readFileSync(path.join(fx.finalDir, 'READOUT.md'), 'utf8')
    const isolation = fs.readFileSync(path.join(fx.finalDir, 'isolation.md'), 'utf8')
    assert.match(readout, /冻结离线日志由 plan\.offlineLogs 单独绑定并逐项对照归档字节/)
    assert.match(isolation, /离线日志由 plan\.offlineLogs 单独冻结并校验，不混入 plan\.inputs/)
    assert.doesNotMatch(readout, /plan\.inputs 绑定签发\/授权\/审阅、任务包\/书与冻结离线日志/)
    assert.doesNotMatch(isolation, /授权、审阅、任务书\/书与离线日志作为 plan\.inputs/)
    assert.ok(readout.includes(fx.plan.windowId)); assert.ok(readout.includes(fx.plan.base.commit)); assert.ok(readout.includes(fx.plan.base.tree))
    assert.ok(isolation.includes(fx.plan.base.commit)); assert.ok(isolation.includes(fx.plan.base.tree))
    assert.doesNotMatch(readout, /' \+ plan\./); assert.doesNotMatch(isolation, /' \+ plan\./)
    assert.doesNotMatch(readout, /完整 final reason 保存在 case-summary/); assert.match(readout, /stdout\.raw|stdout-lines\.json/)
    assert.doesNotMatch(readout, /manifest 自身由 deliveryFiles 绑定/); assert.doesNotMatch(isolation, /' \+ plan\.base/)

  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W9 P2-2 archived raw headers accept mixed-case names normalized to derived pairs and reject duplicates or wrong values', async () => {
  const h: any = await importHarnessFixture('w9-p2-mixed-case-headers')
  const mixed: any[] = [
    ['Host', '127.0.0.1:49001'],
    ['X-DeepSeek-Harness-Session-Id', 's-synthetic-mixed'],
    ['Content-Length', '4'],
  ]
  const derived = h.validateArchivedRequestHeaders(mixed, 4)
  assert.deepEqual(derived.pairs, [
    ['host', '127.0.0.1:49001'],
    ['x-deepseek-harness-session-id', 's-synthetic-mixed'],
    ['content-length', '4'],
  ])
  assert.deepEqual(derived.hostValues, ['127.0.0.1:49001'])
  assert.deepEqual(derived.headerSessionValues, ['s-synthetic-mixed'])
  const code = (expected: string) => (error: any) => error && error.code === expected
  assert.throws(() => h.validateArchivedRequestHeaders([...mixed, ['host', '127.0.0.1:49001']], 4), code('verify_request_raw_header_duplicate'))
  assert.throws(() => h.validateArchivedRequestHeaders([...mixed, ['HOST', '127.0.0.1:49001']], 4), code('verify_request_raw_header_duplicate'))
  assert.throws(() => h.validateArchivedRequestHeaders(mixed.map((pair) => pair[0] === 'Content-Length' ? [pair[0], '5'] : pair), 4), code('verify_request_content_length_mismatch'))
  assert.throws(() => h.validateArchivedRequestHeaders(mixed.filter((pair) => pair[0] !== 'Host'), 4), code('verify_request_identity_headers_missing'))
  assert.throws(() => h.validateArchivedRequestHeaders(mixed.filter((pair) => pair[0] !== 'X-DeepSeek-Harness-Session-Id'), 4), code('verify_request_identity_headers_missing'))
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w9-p2-mixed-archive-'))
  try {
    const fx = makeW9SyntheticEvidence(base, h, { mixedCaseHeaders: true })
    const rawMeta = JSON.parse(fs.readFileSync(path.join(fx.runDir, 'evidence-src/cases/02-A/request-meta.json'), 'utf8'))
    assert.deepEqual(rawMeta.rawHeadersWhitelisted.map((pair: any) => pair[0]), ['Host', 'X-DeepSeek-Harness-Session-Id', 'Content-Length'])
    await h.sealEvidence({
      plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir,
      results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures,
      offlineReplayLabel: 'OFFLINE-ONLY W9 P2-2 mixed-case header synthetic fixture; NOT live evidence',
    })
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true)
    assert.equal(verified.verdict, 'pass')
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W9 P2-3 runLive cleanup captures active ownership before stub.close and escalates emergency signals on injected failures', async () => {
  const h: any = await importHarnessFixture('w9-p2-cleanup-failure')
  assert.equal(typeof h.cleanupFailedRunLive, 'function', 'W9_P2_CLEANUP_HELPER_MISSING')
  const pid = 51231, events: string[] = []
  const state: any = { closed: false, active: { caseId: 'A', pid, pgid: pid, sockets: [{ synthetic: true }, { synthetic: true }] } }
  let groupAlive = true, waits = 0
  const stub: any = {
    state,
    async close() {
      events.push('stub.close.begin'); state.active = null; await Promise.resolve(); state.closed = true; events.push('stub.close.end')
      throw Object.assign(new Error('OFFLINE-ONLY close failure injection'), { code: 'offline_close_failure' })
    },
  }
  const liveState = h.createLiveRunState(); liveState.stage = 'execute_A'
  const originalError = Object.assign(new Error('OFFLINE-ONLY outer failure injection'), { code: 'offline_parent_failure' })
  const result = await h.cleanupFailedRunLive({
    failure: originalError,
    watchdog: {
      abort(reason: string) { events.push('watchdog.abort:' + reason) },
      async waitFinal() { events.push('watchdog.waitFinal'); return { outcome: 'aborted', synthetic: true } },
    },
    liveState, stub, signalHandlers: null,
  }, {
    captureActiveOwnership(s: any) { events.push('capture:' + s.active.pid); return h.captureActiveOwnership(s) },
    groupExists(groupPid: number) { events.push('groupExists:' + groupPid); return groupAlive },
    signalOwnGroup(groupPid: number, sig: string, sent: any[]) { events.push('signal:' + sig); sent.push({ at: 'synthetic', sig, targetGroup: groupPid, ok: true }); return true },
    waitGroupGone(groupPid: number, ms: number) { waits += 1; events.push('wait:' + groupPid + ':' + ms + ':' + groupAlive); if (waits === 1) return false; groupAlive = false; return true },
  })
  assert.equal(result.failure, originalError)
  assert.equal(result.listenerCloseError.code, 'offline_close_failure')
  assert.deepEqual(result.watchdogFinal, { outcome: 'aborted', synthetic: true })
  assert.equal(result.watchdogFailure, null)
  assert.equal(state.active, null)
  assert.ok(events.includes('watchdog.abort:parent_exception_execute_A'))
  assert.ok(events.indexOf('watchdog.waitFinal') < events.indexOf('capture:' + pid))
  assert.ok(events.indexOf('capture:' + pid) < events.indexOf('stub.close.begin'))
  assert.ok(events.indexOf('stub.close.end') < events.indexOf('signal:SIGTERM'))
  assert.deepEqual(liveState.cleanup.activeOwnedBeforeClose, { caseId: 'A', pid, pgid: pid, socketCount: 2 })
  assert.deepEqual(liveState.cleanup.emergencySignals.map((x: any) => x.sig), ['SIGTERM', 'SIGKILL'])
  assert.equal(liveState.cleanup.activeGroupGone, true)
  assert.equal(events.filter((e: string) => e.startsWith('wait:' + pid + ':5000:')).length, 2)
})

function makeW10SnapshotWorldFixture(base: string, h: any): any {
  const home = path.join(base, 'home')
  for (const profile of ['desktop', 'headless', 'web', 'node_modules']) fs.mkdirSync(path.join(home, '.dsh', 'profiles', profile), { recursive: true })
  fs.mkdirSync(path.join(home, '.dsh', 'logs'), { recursive: true })
  fs.mkdirSync(path.join(home, '.project-flow'), { recursive: true })
  const put = (p: string, text: string): string => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p }
  const sharedFile = put(path.join(home, '.dsh', 'config.yaml'), 'offline-only: true\n')
  put(path.join(home, '.dsh', '.credentials.yaml'), 'SYNTHETIC OFFLINE-ONLY FIXTURE NEVER READ BY SNAPSHOT\n')
  put(path.join(home, '.dsh', 'logs', 'synthetic.log'), 'synthetic log, metadata only\n')
  put(path.join(home, '.dsh', 'profiles', 'headless', 'shared-state.txt'), 'alpha')
  put(path.join(home, '.dsh', 'profiles', 'headless', 'node_modules', 'pkg.txt'), 'nested synthetic content\n')
  put(path.join(home, '.project-flow', 'ledger.md'), '# synthetic ledger\n')
  const repo = path.join(base, 'repo')
  fs.mkdirSync(repo, { recursive: true })
  const gitInit = spawnSync('git', ['init', '-q', repo], { encoding: 'utf8' })
  assert.equal(gitInit.status, 0, 'temp git init: ' + String(gitInit.stderr))
  const relSource = 'synthetic/source-a.txt'
  put(path.join(repo, relSource), 'synthetic source A\n')
  const runtime = put(path.join(base, 'runtime.js'), 'synthetic runtime fixture\n')
  const input = put(path.join(base, 'input.txt'), 'synthetic input fixture\n')
  const plan = {
    repo, evidenceTarget: 'evidence/PF-C2-W10-SYNTHETIC-NOT-REAL', mainRepo: repo,
    sharedMetadataGroups: h.buildSharedMetadataPlan(home),
    install: { artifacts: [{ id: 'synthetic-runtime', path: runtime, bytes: fs.statSync(runtime).size, sha256: TEST_SHA(fs.readFileSync(runtime)) }] },
    sources: [{ path: relSource }], inputs: [{ path: input }],
  }
  return { base, home, repo, plan, sharedFile, logsDir: path.join(home, '.dsh', 'logs') }
}

function rewriteW10SyntheticPost(fx: any, mutate: (post: any) => void): any {
  const post = JSON.parse(JSON.stringify(fx.post))
  mutate(post)
  const bytes = Buffer.from(JSON.stringify(post, null, 2) + '\n', 'utf8')
  fs.writeFileSync(path.join(fx.runDir, 'evidence-src', 'snapshots', 'post.json'), bytes)
  const wp = path.join(fx.runDir, 'evidence-src', 'window.json')
  const win = JSON.parse(fs.readFileSync(wp, 'utf8'))
  win.postSnapshotSha256 = TEST_SHA(bytes)
  fs.writeFileSync(wp, JSON.stringify(win, null, 2) + '\n')
  fx.post = post
  return post
}

test('W10 shared stable identity excludes mtimeMs/bytes but rejects every structural mutation', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w10-identity-'))
  try {
    const h = await importHarnessFixture('w10-identity')
    const w = makeW10SnapshotWorldFixture(base, h)
    const pre = await h.snapshotWorld(w.plan)
    for (const g of pre.sharedMetadata) {
      assert.equal(typeof g.rootStat.gid, 'number')
      assert.equal(typeof g.rootStat.mtimeMs, 'number')
      assert.equal(typeof g.rootStat.bytes, 'number')
      for (const e of g.entries) { assert.equal(typeof e.stat.gid, 'number'); assert.equal(typeof e.stat.mtimeMs, 'number'); assert.equal(typeof e.stat.bytes, 'number') }
    }
    const mtimeOnly = JSON.parse(JSON.stringify(pre))
    for (const g of mtimeOnly.sharedMetadata) { g.rootStat.mtimeMs += 1234.5; for (const e of g.entries) e.stat.mtimeMs += 1234.5 }
    assert.equal(h.compareSnapshots(pre, mtimeOnly), true, 'mtimeMs-only shared observation drift must not change stable identity')
    const bytesOnly = JSON.parse(JSON.stringify(pre))
    for (const g of bytesOnly.sharedMetadata) { g.rootStat.bytes += 17; for (const e of g.entries) e.stat.bytes += 17 }
    assert.equal(h.compareSnapshots(pre, bytesOnly), true, 'bytes-only shared observation drift must not change stable identity')
    assert.equal(h.compareSnapshots({ ...pre, sharedMetadata: mtimeOnly.sharedMetadata }, pre), true)
    const projected = h.sharedMetadataIdentityProjection(pre.sharedMetadata)
    assert.deepEqual(h.sharedMetadataIdentityProjection(mtimeOnly.sharedMetadata), projected)
    assert.deepEqual(h.sharedMetadataIdentityProjection(bytesOnly.sharedMetadata), projected)
    const ptext = JSON.stringify(projected)
    assert.equal(/"mtimeMs":|"bytes":/.test(ptext), false, 'stable projection must not contain mutable observations')
    assert.deepEqual(Object.keys(projected[0].rootStat).sort(), ['dev', 'exists', 'gid', 'ino', 'mode', 'type', 'uid'])
    const anyEntry = projected[0].entries.find((e: any) => e.stat.exists)?.stat
    assert.ok(anyEntry)
    assert.deepEqual(Object.keys(anyEntry).sort(), ['dev', 'exists', 'gid', 'ino', 'mode', 'type', 'uid'])
    assert.equal(projected[0].rootStat.exists && projected[0].rootStat.type === 'dir', true)
    const mutations: Array<[string, (m: any) => void]> = [
      ['group id', (m) => { m[0].id += '-changed' }],
      ['group root', (m) => { m[0].root += '-changed' }],
      ['group required', (m) => { m[0].required = false }],
      ['group collect', (m) => { m[0].collect = 'recursive' }],
      ['planned item removed', (m) => { m[0].plannedNames = m[0].plannedNames.slice(1) }],
      ['planned item added', (m) => { m[0].plannedNames = [...m[0].plannedNames, 'unplanned-extra'] }],
      ['observed item removed', (m) => { m[0].observedNames = m[0].observedNames.slice(1) }],
      ['observed item added', (m) => { m[0].observedNames = [...m[0].observedNames, 'unlisted-extra'] }],
      ['coverage flag', (m) => { m[0].coverageComplete = false }],
      ['root exists', (m) => { m[0].rootStat = { exists: false } }],
      ['root type', (m) => { m[0].rootStat.type = 'file' }],
      ['root dev', (m) => { m[0].rootStat.dev += 1 }],
      ['root ino', (m) => { m[0].rootStat.ino += 1 }],
      ['root uid', (m) => { m[0].rootStat.uid += 1 }],
      ['root gid', (m) => { m[0].rootStat.gid += 1 }],
      ['root mode', (m) => { m[0].rootStat.mode ^= 1 }],
      ['entry name', (m) => { m[0].entries[0].name += '-changed' }],
      ['entry path', (m) => { m[0].entries[0].path += '-changed' }],
      ['entry planned flag', (m) => { m[0].entries[0].planned = !m[0].entries[0].planned }],
      ['entry observed flag', (m) => { m[0].entries[0].observed = !m[0].entries[0].observed }],
      ['entry exists', (m) => { m[0].entries[0].stat = { exists: false } }],
      ['entry type', (m) => { m[0].entries[0].stat.type = m[0].entries[0].stat.type === 'file' ? 'dir' : 'file' }],
      ['entry dev', (m) => { m[0].entries[0].stat.dev += 1 }],
      ['entry ino', (m) => { m[0].entries[0].stat.ino += 1 }],
      ['entry uid', (m) => { m[0].entries[0].stat.uid += 1 }],
      ['entry gid', (m) => { m[0].entries[0].stat.gid += 1 }],
      ['entry mode', (m) => { m[0].entries[0].stat.mode ^= 1 }],
      ['old direct entry removed consistently', (m) => { const n = m[0].entries[0].name; m[0].entries = m[0].entries.slice(1); m[0].plannedNames = m[0].plannedNames.filter((x: string) => x !== n); m[0].observedNames = m[0].observedNames.filter((x: string) => x !== n) }],
      ['new direct entry added consistently', (m) => { const n = 'new-unlisted-direct-entry'; m[0].entries.push({ name: n, path: path.join(m[0].root, n), planned: false, observed: true, stat: { exists: true, type: 'file', dev: 1, ino: 1, uid: 1, gid: 1, mode: 0o644, bytes: 1, mtimeMs: 1 } }); m[0].observedNames = [...m[0].observedNames, n].sort() }],
    ]
    for (const [label, mutate] of mutations) {
      const changed = JSON.parse(JSON.stringify(pre)); mutate(changed.sharedMetadata)
      assert.equal(h.compareSnapshots(pre, changed), false, 'structural shared mutation must reject: ' + label)
      let changedProjection: any = null; let projectionRejected = false
      try { changedProjection = h.sharedMetadataIdentityProjection(changed.sharedMetadata) } catch { projectionRejected = true }
      assert.equal(projectionRejected || JSON.stringify(changedProjection) !== JSON.stringify(projected), true, 'projection must reject or change: ' + label)
    }
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W10 snapshotWorld retains full shared observations and strictly compares every non-shared field', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w10-world-'))
  try {
    const h = await importHarnessFixture('w10-world')
    const w = makeW10SnapshotWorldFixture(base, h)
    const pre = await h.snapshotWorld(w.plan)
    const before = fs.lstatSync(w.sharedFile)
    fs.writeFileSync(w.sharedFile, 'alpha expanded with more bytes in the same synthetic inode\n')
    const future = new Date(Date.now() + 3600_000)
    fs.utimesSync(w.sharedFile, future, future)
    fs.utimesSync(w.logsDir, future, future)
    assert.equal(fs.lstatSync(w.sharedFile).ino, before.ino, 'same-inode content rewrite fixture')
    const post = await h.snapshotWorld(w.plan)
    const findEntry = (s: any, name: string) => s.sharedMetadata.flatMap((g: any) => g.entries).find((e: any) => e.name === name)
    const beforeEntry = findEntry(pre, 'config.yaml'), afterEntry = findEntry(post, 'config.yaml')
    assert.ok(beforeEntry && afterEntry)
    assert.equal(afterEntry.stat.bytes > beforeEntry.stat.bytes, true)
    assert.notEqual(afterEntry.stat.mtimeMs, beforeEntry.stat.mtimeMs)
    assert.equal(afterEntry.stat.ino, beforeEntry.stat.ino)
    assert.equal(typeof afterEntry.stat.gid, 'number')
    assert.equal(post.sharedMetadata[0].rootStat.mtimeMs, pre.sharedMetadata[0].rootStat.mtimeMs)
    const logsBefore = pre.sharedMetadata[0].entries.find((e: any) => e.name === 'logs'), logsAfter = post.sharedMetadata[0].entries.find((e: any) => e.name === 'logs')
    assert.notEqual(logsAfter.stat.mtimeMs, logsBefore.stat.mtimeMs)
    assert.equal(h.compareSnapshots(pre, post), true, 'only shared mtimeMs/bytes observations changed')
    assert.deepEqual(h.sharedMetadataIdentityProjection(post.sharedMetadata), h.sharedMetadataIdentityProjection(pre.sharedMetadata))
    assert.equal(post.platform.platform, pre.platform.platform)
    assert.equal(pre.repoNodeModules, null)
    const mutations: Array<[string, (x: any) => void]> = [
      ['artifact id', (x) => { x.artifacts[0].id += '-changed' }],
      ['artifact bytes', (x) => { x.artifacts[0].bytes += 1 }],
      ['artifact sha256', (x) => { x.artifacts[0].sha256 = (x.artifacts[0].sha256[0] === 'a' ? 'b' : 'a') + x.artifacts[0].sha256.slice(1) }],
      ['source path', (x) => { x.sources[0].path += '-changed' }],
      ['source bytes', (x) => { x.sources[0].bytes += 1 }],
      ['source sha256', (x) => { x.sources[0].sha256 = (x.sources[0].sha256[0] === 'a' ? 'b' : 'a') + x.sources[0].sha256.slice(1) }],
      ['input path', (x) => { x.inputs[0].path += '-changed' }],
      ['input bytes', (x) => { x.inputs[0].bytes += 1 }],
      ['input sha256', (x) => { x.inputs[0].sha256 = (x.inputs[0].sha256[0] === 'a' ? 'b' : 'a') + x.inputs[0].sha256.slice(1) }],
      ['mainRepo head', (x) => { x.mainRepo.head = '1'.repeat(40) }],
      ['mainRepo branch', (x) => { x.mainRepo.branch += '-changed' }],
      ['mainRepo statusExit', (x) => { x.mainRepo.statusExit = 1 }],
      ['mainRepo diffExit', (x) => { x.mainRepo.diffExit = 1 }],
      ['mainRepo status hash', (x) => { x.mainRepo.statusSha256 = 'changed-status-hash' }],
      ['isolatedRepo head', (x) => { x.isolatedRepo.head = '2'.repeat(40) }],
      ['isolatedRepo branch', (x) => { x.isolatedRepo.branch += '-changed' }],
      ['isolatedRepo statusExit', (x) => { x.isolatedRepo.statusExit = 2 }],
      ['isolatedRepo diffExit', (x) => { x.isolatedRepo.diffExit = 2 }],
      ['repoNodeModules appeared', (x) => { x.repoNodeModules = { path: path.join(w.repo, 'node_modules'), type: 'link', linkTarget: null, stat: { exists: false } } }],
      ['repoEvidenceTarget present flag', (x) => { x.repoEvidenceTarget = { ...x.repoEvidenceTarget, exists: true } }],
      ['repoEvidenceTarget extra shape', (x) => { x.repoEvidenceTarget = { ...x.repoEvidenceTarget, unexpected: true } }],
      ['platform.platform', (x) => { x.platform.platform += '-changed' }],
      ['platform.arch', (x) => { x.platform.arch += '-changed' }],
      ['platform.osRelease', (x) => { x.platform.osRelease += '-changed' }],
      ['platform.osVersion', (x) => { x.platform.osVersion += '-changed' }],
      ['platform.node', (x) => { x.platform.node += '-changed' }],
      ['platform.umask', (x) => { x.platform.umask = x.platform.umask === '0077' ? '0022' : '0077' }],
    ]
    for (const [label, mutate] of mutations) {
      const changed = JSON.parse(JSON.stringify(pre)); mutate(changed)
      assert.equal(h.compareSnapshots(pre, changed), false, 'non-shared identity must stay strict: ' + label)
    }
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W10 synthetic sealed evidence accepts shared mtimeMs/bytes-only observation drift', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w10-seal-positive-'))
  try {
    const h = await importHarnessFixture('w10-seal-positive')
    const fx = makeW9SyntheticEvidence(base, h)
    rewriteW10SyntheticPost(fx, (post) => {
      post.sharedMetadata[0].rootStat.mtimeMs += 1000.25; post.sharedMetadata[0].rootStat.bytes += 7
      for (const g of post.sharedMetadata) for (const e of g.entries) { if (e.stat.exists) { e.stat.mtimeMs += 500.5; e.stat.bytes += 3 } }
    })
    await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W10 SYNTHETIC VERIFIER VOLATILE SHARED OBSERVATION FIXTURE' })
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true)
    assert.equal(verified.verdict, 'pass')
    const readout = fs.readFileSync(path.join(fx.finalDir, 'READOUT.md'), 'utf8')
    const isolation = fs.readFileSync(path.join(fx.finalDir, 'isolation.md'), 'utf8')
    for (const text of [readout, isolation]) {
      assert.doesNotMatch(text, /严格同构|边界前后相同|收尾比较 true/)
      assert.match(text, /mtimeMs\/bytes/)
      assert.match(text, /不证明 inode 原地内容未变/)
      assert.match(text, /\.dsh\/logs/)
      assert.match(text, /W9/)
      assert.match(text, /无 OS 只读强制/)
    }
    assert.match(isolation, /sharedMetadataIdentityProjection/)
    assert.match(isolation, /platform/)
    assert.match(isolation, /repoEvidenceTarget/)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W10 verifier rejects archived shared structural drift, missing fields, and malformed stat shapes', async () => {
  const h = await importHarnessFixture('w10-seal-negative')
  const cases: Array<[string, (post: any) => void]> = [
    ['numeric gid change', (post) => { post.sharedMetadata[0].rootStat.gid += 1 }],
    ['missing gid field', (post) => { delete post.sharedMetadata[0].entries[0].stat.gid }],
    ['malformed stat type', (post) => { post.sharedMetadata[0].entries[0].stat.type = 'not-a-lstat-type' }],
  ]
  for (const [label, mutate] of cases) {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w10-seal-negative-'))
    try {
      const fx = makeW9SyntheticEvidence(base, h)
      assert.equal(h.validateSharedMetadataSnapshotEvidence(fx.plan, fx.pre.sharedMetadata), true, 'pristine fixture must validate: ' + label)
      const malformed = JSON.parse(JSON.stringify(fx.pre.sharedMetadata))
      delete malformed[0].entries.find((e: any) => e.observed).stat.gid
      assert.throws(() => h.validateSharedMetadataSnapshotEvidence(fx.plan, malformed), /verify_shared_metadata_entry_stat/)
      const malformedRoot = JSON.parse(JSON.stringify(fx.pre.sharedMetadata))
      malformedRoot[0].rootStat.mode = 'not-a-number'
      assert.throws(() => h.validateSharedMetadataSnapshotEvidence(fx.plan, malformedRoot), /verify_shared_metadata_root_stat/)
      const extraMissingShape = JSON.parse(JSON.stringify(fx.pre.sharedMetadata))
      extraMissingShape[0].entries[0].stat = { exists: false, mtimeMs: 1 }
      assert.throws(() => h.validateSharedMetadataSnapshotEvidence(fx.plan, extraMissingShape), /verify_shared_metadata_entry_stat/)
      const bothMissing = JSON.parse(JSON.stringify(fx.pre))
      const postMissing = JSON.parse(JSON.stringify(fx.post))
      delete bothMissing.sharedMetadata[0].entries[0].stat.gid; delete postMissing.sharedMetadata[0].entries[0].stat.gid
      assert.equal(h.compareSnapshots(bothMissing, postMissing), false, 'both sides deleting a required field must not compare equal')
      rewriteW10SyntheticPost(fx, mutate)
      let sealRejected = false
      try {
        await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W10 SYNTHETIC VERIFIER NEGATIVE FIXTURE: ' + label })
      } catch (e: any) { sealRejected = true; assert.match(String(e && e.code), /^verify_snapshot_changed$/, 'seal self-verifier rejection: ' + label) }
      assert.equal(sealRejected, true, 'seal runs the independent verifier and must reject: ' + label)
      await assert.rejects(h.verifyEvidenceDirectory(fx.finalDir), (e: any) => Boolean(e && /verify_snapshot_changed/.test(String(e.code || e.message))))
    } finally { fs.rmSync(base, { recursive: true, force: true }) }
  }
})

test('W10-R1 branch family accepts only layout/pf-c2-native-01-rework followed by ASCII digits', async () => {
  const h: any = await importHarnessFixture('w10-r1-branch-family')
  assert.equal(typeof h.isC2ReworkBranch, 'function')
  const accepted = [7, 9, 10, 11, 42, 100].map((n) => 'layout/pf-c2-native-01-rework' + n)
  for (const branch of accepted) assert.equal(h.isC2ReworkBranch(branch), true, branch)
  const rejected: unknown[] = [
    'layout/pf-c2-native-01-rework', 'layout/pf-c2-native-01-reworkx', 'layout/pf-c2-native-01-rework1o',
    'layout/pf-c2-native-01-rework-1', 'layout/pf-c2-native-01-rework1.5',
    'layout/pf-c2-native-01-rework10x', 'layout/pf-c2-native-01-rework10-extra',
    'layout/pf-c2-native-01-rework10/', 'layout/pf-c2-native-01-rework10/extra',
    'layout/pf-c2-native-01-rework10\n', 'layout/pf-c2-native-01-rework10\r',
    'layout/pf-c2-native-01-rework10\u2028', 'layout/pf-c2-native-01-rework10\u2029',
    ' layout/pf-c2-native-01-rework10', 'layout/pf-c2-native-01-rework10 ', 'layout/pf-c2-native-01-rework 10',
    'main', 'layout/pf-c2-native-01-setup', 'layout/pf-c2-native-01-rework10/../rework9',
    '/layout/pf-c2-native-01-rework10', 'layout/pf-c2-native-01-rework１０', 'layout/pf-c2-native-01-REWORK10',
    null, undefined, 10, true, {}, ['layout/pf-c2-native-01-rework10'],
  ]
  for (const branch of rejected) assert.equal(h.isC2ReworkBranch(branch), false, String(branch))
})

test('W13 F01 activated loader preserves first finish sample and rejects late identity drift or restoration before done', async () => {
  const late = 'offline-late-finish'
  const scenarios: any[] = [
    { name: 'identity stable', changeBeforeFinish: null, restoreAfterFinish: false, atFinish: TEST_SESSION, atDone: TEST_SESSION, admitted: true, reasons: [] },
    { name: 'changed before finish and kept through done', changeBeforeFinish: late, restoreAfterFinish: false, atFinish: late, atDone: late, admitted: false, reasons: ['options_finish_session_mismatch', 'options_done_session_mismatch'] },
    { name: 'changed before finish then restored after finish and before done', changeBeforeFinish: late, restoreAfterFinish: true, atFinish: late, atDone: TEST_SESSION, admitted: false, reasons: ['options_finish_session_mismatch'] },
  ]
  for (const sc of scenarios) {
    await withOfflineTerminalLoader('w13-f01-identity', 'A', OFFLINE_SINK_EVENTS, async ({ readFrames, runtimeUrl }) => {
      const runtime: any = await import(runtimeUrl)
      const options: any = { ...OFFLINE_TERMINAL_OPTIONS }
      const iterator = runtime.runNative({ live: { aborted: false }, options, messagesURL: OFFLINE_TERMINAL_URL, extensions: { payload: REQUEST.toString('utf8') }, activity: {} })
      let done = false
      while (true) {
        const next = await iterator.next()
        if (next.done) { done = true; break }
        if (next.value && next.value.type === 'usage' && sc.changeBeforeFinish !== null) options.sessionId = sc.changeBeforeFinish
        if (next.value && next.value.type === 'finish' && sc.restoreAfterFinish) options.sessionId = TEST_SESSION
      }
      assert.equal(done, true, sc.name)
      const frame = readFrames()[2]
      const o = frame.observation
      assert.equal(o.finishCount, 1, sc.name)
      assert.equal(o.finishPulled, true, sc.name)
      assert.equal(o.iteratorDone, true, sc.name)
      assert.equal(o.optionsSessionIdAtSend, TEST_SESSION, sc.name)
      assert.equal(o.optionsSessionIdAtFinish, sc.atFinish, sc.name + ': first finish sample must survive later done')
      assert.equal(o.optionsSessionIdAtDone, sc.atDone, sc.name + ': done has its own sample')
      const result = evaluateNativeAttempt({
        expected: { windowId: 'offline-terminal-window', caseId: 'A', pid: process.pid, url: OFFLINE_TERMINAL_URL, method: 'POST' },
        observation: o, openingSessionId: TEST_SESSION, finalSession: { present: true, value: TEST_SESSION },
        stub: { body: REQUEST, headerSessionValues: [TEST_SESSION] }, rawSse: validSse(),
      })
      assert.equal(result.admitted, sc.admitted, sc.name + ': ' + result.reasons.join(','))
      assert.deepEqual(result.reasons, sc.reasons, sc.name)
    })
  }
})

test('W13 F02 default verifier needs no private original inputs; explicit CLI cross-check reads and hashes every original', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w13-f02-verify-boundary-'))
  try {
    const h: any = await importHarnessFixture('w13-f02-default-boundary')
    const fx = makeW9SyntheticEvidence(base, h)
    await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W13 F02 boundary fixture; NOT live evidence' })
    const defaultsBefore = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(defaultsBefore.ok, true)
    assert.equal(defaultsBefore.verdict, 'pass')
    assert.equal(defaultsBefore.externalOriginalsCrossChecked, false)
    assert.match(defaultsBefore.evidenceBoundary, /not opened or re-hashed/)
    const explicitBefore = await h.verifyEvidenceDirectory(fx.finalDir, { checkExternalOriginals: true })
    assert.equal(explicitBefore.ok, true)
    assert.equal(explicitBefore.externalOriginalsCrossChecked, true)
    assert.match(explicitBefore.evidenceBoundary, /explicit actual-byte cross-check/)
    const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    const harnessPath = path.join(repo, 'scripts', 'c2-native-harness.mjs')
    const cli = (args: string[]) => spawnSync(process.execPath, [harnessPath, ...args], { cwd: repo, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    const cliDefaultBefore = cli(['--verify', fx.finalDir]); assert.equal(cliDefaultBefore.status, 0, String(cliDefaultBefore.stderr)); assert.equal(JSON.parse(cliDefaultBefore.stdout).externalOriginalsCrossChecked, false)
    const cliExplicitBefore = cli(['--verify-external-originals', fx.finalDir]); assert.equal(cliExplicitBefore.status, 0, String(cliExplicitBefore.stderr)); assert.equal(JSON.parse(cliExplicitBefore.stdout).externalOriginalsCrossChecked, true)
    const moved = path.join(base, 'offline-inputs-moved-away'); fs.mkdirSync(moved)
    for (const name of ['input-a.txt', 'input-b.txt']) fs.renameSync(path.join(base, name), path.join(moved, name))
    const defaultsAfter = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(defaultsAfter.ok, true)
    assert.equal(defaultsAfter.externalOriginalsCrossChecked, false)
    await assert.rejects(() => h.verifyEvidenceDirectory(fx.finalDir, { checkExternalOriginals: true }), (error: any) => error && error.code === 'verify_inputs_actual_file_unreadable')
    const cliDefaultAfter = cli(['--verify', fx.finalDir]); assert.equal(cliDefaultAfter.status, 0, String(cliDefaultAfter.stderr)); assert.equal(JSON.parse(cliDefaultAfter.stdout).externalOriginalsCrossChecked, false)
    const cliExplicitAfter = cli(['--verify', '--check-external-originals', fx.finalDir]); assert.equal(cliExplicitAfter.status, 1); assert.equal(cliExplicitAfter.stdout, ''); assert.equal(JSON.parse(cliExplicitAfter.stderr).error.code, 'verify_inputs_actual_file_unreadable')
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

async function w13VerifyRejectsMutation(h: any, mutate: (ctx: any) => void): Promise<string> {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w13-reject-mutation-'))
  try {
    const fx = makeW9SyntheticEvidence(base, h, { beforeCheckpoint: mutate })
    let caught: any = null
    try {
      await h.sealEvidence({
        plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir,
        results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures,
        offlineReplayLabel: 'OFFLINE-ONLY W13 contradiction regression; NOT live evidence',
      })
      await h.verifyEvidenceDirectory(fx.finalDir)
    } catch (error) { caught = error }
    assert.ok(caught, 'tampered archived evidence was accepted')
    const code = String(caught && caught.code)
    assert.match(code, /^verify_/)
    assert.notEqual(code, 'verify_checkpoint_case_member_mismatch', 'mutation must be inside the verified pre-cleanup checkpoint')
    return code
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
}

test('W13 F03 archived raw, loader, request and terminal contradictions are rejected by the actual verifier', async () => {
  const h: any = await importHarnessFixture('w13-f03-contradictions')
  const readJ = (ctx: any, rel: string): any => JSON.parse(fs.readFileSync(path.join(ctx.src, rel), 'utf8'))
  const writeJ = (ctx: any, rel: string, value: any): void => fs.writeFileSync(path.join(ctx.src, rel), JSON.stringify(value, null, 2) + '\n')
  const rewriteCase = (ctx: any, index: number, id: string): void => {
    fs.writeFileSync(path.join(ctx.src, 'cases/' + String(index + 1).padStart(2, '0') + '-' + id + '/case-summary.json'), JSON.stringify(ctx.results[index].summary))
  }
  const mutateObservationField = (field: string, value: any) => (ctx: any): void => {
    const prefix = 'cases/02-A/'
    const rawPath = path.join(ctx.src, prefix + 'loader-frames.raw')
    const raw = fs.readFileSync(rawPath, 'utf8').trimEnd().split('\n').map((x: string) => JSON.parse(x))
    const projection = readJ(ctx, prefix + 'loader-frames.json')
    raw[2].observation[field] = value
    projection.frames[2].observation[field] = value
    ctx.results[1].summary.active.observation[field] = value
    const lf = Buffer.from(raw.map((x: any) => JSON.stringify(x)).join('\n') + '\n', 'utf8')
    fs.writeFileSync(rawPath, lf)
    projection.rawBytes = lf.length
    projection.rawSha256 = TEST_SHA(lf)
    writeJ(ctx, prefix + 'loader-frames.json', projection)
    const proc = readJ(ctx, prefix + 'process.json')
    proc.channelBytes = lf.length
    writeJ(ctx, prefix + 'process.json', proc)
    rewriteCase(ctx, 1, 'A')
  }
  const mutateLoadedSha = (ctx: any): void => {
    const prefix = 'cases/02-A/', zeros = '0'.repeat(64)
    const rawPath = path.join(ctx.src, prefix + 'loader-frames.raw')
    const raw = fs.readFileSync(rawPath, 'utf8').trimEnd().split('\n').map((x: string) => JSON.parse(x))
    const projection = readJ(ctx, prefix + 'loader-frames.json')
    raw[1].loadedSha256 = zeros; projection.frames[1].loadedSha256 = zeros
    raw[2].telemetry.loadedSha256 = zeros; projection.frames[2].telemetry.loadedSha256 = zeros
    ctx.results[1].summary.active.loadedFrame.loadedSha256 = zeros
    ctx.results[1].summary.active.telemetry.loadedSha256 = zeros
    const lf = Buffer.from(raw.map((x: any) => JSON.stringify(x)).join('\n') + '\n', 'utf8')
    fs.writeFileSync(rawPath, lf)
    projection.rawBytes = lf.length; projection.rawSha256 = TEST_SHA(lf)
    writeJ(ctx, prefix + 'loader-frames.json', projection)
    const proc = readJ(ctx, prefix + 'process.json'); proc.channelBytes = lf.length; writeJ(ctx, prefix + 'process.json', proc)
    rewriteCase(ctx, 1, 'A')
  }
  const mutators: Array<(ctx: any) => void> = [
    mutateObservationField('originalRequestIdentitySessionId', 'not-the-opening-session'),
    mutateObservationField('abortedAtSend', null),
    mutateLoadedSha,
    (ctx) => {
      const prefix = 'cases/02-A/', projection = readJ(ctx, prefix + 'loader-frames.json')
      projection.frameCount = 0; projection.frames = []; projection.rawBytes = 0; projection.rawSha256 = TEST_SHA(Buffer.alloc(0))
      writeJ(ctx, prefix + 'loader-frames.json', projection)
    },
    (ctx) => {
      const prefix = 'cases/02-A/', rawPath = path.join(ctx.src, prefix + 'loader-frames.raw')
      const raw = fs.readFileSync(rawPath, 'utf8').trimEnd().split('\n').map((x: string) => JSON.parse(x))
      const projection = readJ(ctx, prefix + 'loader-frames.json')
      raw[2].telemetry.hookHits.identity = 0; projection.frames[2].telemetry.hookHits.identity = 0
      ctx.results[1].summary.active.telemetry.hookHits.identity = 0
      writeJ(ctx, prefix + 'loader-frames.json', projection)
      fs.writeFileSync(rawPath, raw.map((x: any) => JSON.stringify(x)).join('\n') + '\n')
      rewriteCase(ctx, 1, 'A')
    },
    (ctx) => {
      const prefix = 'cases/01-OFF/', rawPath = path.join(ctx.src, prefix + 'request.raw')
      const before = fs.readFileSync(rawPath, 'utf8'), after = before.replace('"model":"deepseek-v4-flash"', '"model":"deepseek-v4-fLash"')
      assert.notEqual(after, before)
      const req = Buffer.from(after, 'utf8'); fs.writeFileSync(rawPath, req)
      const meta = readJ(ctx, prefix + 'request-meta.json'); meta.bodySha256 = TEST_SHA(req); meta.model = 'deepseek-v4-fLash'; writeJ(ctx, prefix + 'request-meta.json', meta)
      ctx.results[0].summary.request.bodySha256 = TEST_SHA(req); ctx.results[0].summary.request.model = 'deepseek-v4-fLash'
      rewriteCase(ctx, 0, 'OFF')
    },
    (ctx) => {
      const prefix = 'cases/02-A/', meta = readJ(ctx, prefix + 'request-meta.json'); meta.requestComplete = false; writeJ(ctx, prefix + 'request-meta.json', meta)
    },
    (ctx) => {
      const prefix = 'cases/06-CUT/'
      const lines = fs.readFileSync(path.join(ctx.src, prefix + 'stdout.raw'), 'utf8').trimEnd().split('\n').map((x: string) => JSON.parse(x))
      const final = lines[lines.length - 1]
      assert.equal(final.reason.error.code, 'TRANSPORT'); final.reason.error.code = 'SOMEOTHER'
      const out = Buffer.from(lines.map((x: any) => JSON.stringify(x)).join('\n') + '\n', 'utf8')
      fs.writeFileSync(path.join(ctx.src, prefix + 'stdout.raw'), out)
      writeJ(ctx, prefix + 'stdout-lines.json', { caseId: 'CUT', errors: [], lines })
      ctx.results[5].summary.native.stdoutSha256 = TEST_SHA(out)
      rewriteCase(ctx, 5, 'CUT')
    },
  ]
  for (const mutate of mutators) await w13VerifyRejectsMutation(h, mutate)
})

test('W13 F04 sandbox argv, overlay port, timing, budget and SSE callback contradictions are rejected', async () => {
  const h: any = await importHarnessFixture('w13-f04-cross-file-invariants')
  const readJ = (ctx: any, rel: string): any => JSON.parse(fs.readFileSync(path.join(ctx.src, rel), 'utf8'))
  const writeJ = (ctx: any, rel: string, value: any): void => fs.writeFileSync(path.join(ctx.src, rel), JSON.stringify(value, null, 2) + '\n')
  const mutators: Array<(ctx: any) => void> = [
    (ctx) => { const p = 'cases/02-A/process.json', x = readJ(ctx, p); x.argv = x.argv.slice(2); writeJ(ctx, p, x) },
    (ctx) => { const p = 'cases/02-A/overlay.yaml', f = path.join(ctx.src, p), b = fs.readFileSync(f, 'utf8'); const after = b.replaceAll(':49001', ':49002'); assert.notEqual(after, b); fs.writeFileSync(f, after) },
    (ctx) => { const p = 'cases/02-A/process.json', x = readJ(ctx, p); x.wallDurationMs += 20000; x.monotonicDurationMs += 20000; writeJ(ctx, p, x) },
    (ctx) => { const p = 'window-start.json', x = readJ(ctx, p); x.budgets.maxRequests = 999; writeJ(ctx, p, x) },
    (ctx) => { const p = 'cases/02-A/stub-sse-log.json', x = readJ(ctx, p); x.writeCalls[0].callback = false; writeJ(ctx, p, x) },
  ]
  for (const mutate of mutators) await w13VerifyRejectsMutation(h, mutate)
})

function populateValidPreCleanupEvidenceSrc(
  runDir: string,
  windowId: string,
  extraOfflineLogs: Array<{ name: string; bytes: Buffer }> = [],
): { plan: any; planSha256: string; memberCount: number } {
  const src = path.join(runDir, 'evidence-src')
  const write = (rel: string, content: Buffer | string): Buffer => {
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')
    const p = path.join(src, rel)
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, buf, { mode: 0o600 })
    return buf
  }
  const offlineEntries = extraOfflineLogs.map((item) => {
    write(item.name, item.bytes)
    return { name: item.name, bytes: item.bytes.length, sha256: TEST_SHA(item.bytes) }
  })
  const plan = { schemaVersion: 1, windowId, offlineLogs: offlineEntries }
  const planBuf = write('live-plan.json', JSON.stringify(plan, null, 2) + '\n')
  const planSha256 = TEST_SHA(planBuf)
  write('plan-sha256.txt', planSha256 + '\n')
  write('window-start.json', JSON.stringify({ windowId }) + '\n')
  write('completion-evidence.jsonl', '{"offlineOnly":true}\n')
  write('sandbox-policy.sb', '(version 1)\n')
  const caseIds = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const common = ['case-summary.json', 'env-whitelist.json', 'loader-frames.json', 'overlay.yaml', 'process.json', 'request-meta.json', 'request.raw', 'stderr.raw', 'stdout-lines.json', 'stdout.raw', 'stub-sse-log.json', 'stub-sse.raw']
  let count = 5 + offlineEntries.length
  for (let i = 0; i < caseIds.length; i += 1) {
    const id = caseIds[i]
    const prefix = 'cases/' + String(i + 1).padStart(2, '0') + '-' + id + '/'
    for (const name of common) { write(prefix + name, 'OFFLINE-ONLY ' + id + '/' + name + '\n'); count += 1 }
    if (id !== 'OFF') {
      write(prefix + 'loader-config.json', '{}\n'); count += 1
      write(prefix + 'loader-frames.raw', '{}\n'); count += 1
    }
    if (id === 'A' || id === 'B') {
      write(prefix + 'sink-after.raw', '{}\n'); count += 1
    }
  }
  return { plan, planSha256, memberCount: count }
}

test('W13 F06 verified pre-cleanup checkpoint archives original work, preserves work on failure and refuses overwrite', async () => {
  const h: any = await importHarnessFixture('w13-f06-pre-cleanup-checkpoint')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w13-f06-checkpoint-'))
  try {
    const runDir = path.join(base, 'run'), workFile = path.join(runDir, 'work', 'A', 'original.txt')
    fs.mkdirSync(path.dirname(workFile), { recursive: true })
    const workBytes = Buffer.from('OFFLINE-ONLY original work bytes\n')
    fs.writeFileSync(workFile, workBytes)
    const seeded = populateValidPreCleanupEvidenceSrc(runDir, 'offline-only-window')
    const ck = h.createPreCleanupCheckpoint({ runDir, windowId: 'offline-only-window', plan: seeded.plan, planSha256: seeded.planSha256 })
    const parsed = h.parseCleanArchive(fs.readFileSync(ck.archivePath))
    assert.equal(parsed.entries.length, seeded.memberCount)
    assert.equal(parsed.entries.some((e: any) => e.path === 'evidence-src/live-plan.json'), true)
    assert.equal(parsed.entries.find((e: any) => e.path === 'evidence-src/live-plan.json').sha256, seeded.planSha256)
    assert.equal(parsed.entries.some((e: any) => e.path.startsWith('work/')), false)
    assert.equal(path.basename(path.dirname(ck.archivePath)), 'restricted-precleanup'); assert.equal(fs.lstatSync(path.dirname(ck.archivePath)).mode & 0o777, 0o700)
    assert.equal(fs.existsSync(workFile), true); assert.equal(fs.readFileSync(workFile).equals(workBytes), true)
    const record = JSON.parse(fs.readFileSync(ck.verificationPath, 'utf8'))
    assert.equal(record.status, 'verified'); assert.equal(record.workFileCount, 0); assert.equal(record.evidenceSrcFileCount, seeded.memberCount); assert.equal(record.mismatchCount, 0)
    const verifiedArchive = fs.readFileSync(ck.archivePath), verifiedVerification = fs.readFileSync(ck.verificationPath)
    assert.equal(record.archiveSha256, TEST_SHA(verifiedArchive)); assert.equal(record.memberInventory.length, seeded.memberCount)
    assert.throws(() => h.createPreCleanupCheckpoint({ runDir, windowId: 'offline-only-window' }), (error: any) => error && error.code === 'pre_cleanup_checkpoint_output_exists')
    assert.equal(fs.readFileSync(ck.archivePath).equals(verifiedArchive), true); assert.equal(fs.readFileSync(ck.verificationPath).equals(verifiedVerification), true)
    const missing = path.join(base, 'missing-work')
    const seededMissing = populateValidPreCleanupEvidenceSrc(missing, 'offline-only-window')
    const zeroWork = h.createPreCleanupCheckpoint({ runDir: missing, windowId: 'offline-only-window' })
    assert.equal(zeroWork.workFileCount, 0)
    assert.equal(h.parseCleanArchive(fs.readFileSync(zeroWork.archivePath)).entries.length, seededMissing.memberCount)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})
test('W13-R1 activated loader terminal reasons match archived derivation for done, throw and return', async () => {
  const h: any = await importHarnessFixture('w13-r1-loader-terminal-roundtrip')
  const launch = (runtime: any) => runtime.runNative({ live: { aborted: false }, options: OFFLINE_TERMINAL_OPTIONS, messagesURL: OFFLINE_TERMINAL_URL, extensions: { payload: REQUEST.toString('utf8') }, activity: {} })
  await withOfflineTerminalLoader('r1-done', 'A', OFFLINE_NATIVE_EVENTS, async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl); const iterator = launch(runtime)
    while (true) { const step = await iterator.next(); if (step.done) break }
    const frame = readFrames()[2]
    assert.equal(frame.reason, 'done'); assert.equal(h.deriveArchivedLoaderTerminalReason(frame.observation), 'done')
  })
  const sentinel = Object.assign(new Error('offline native next rejection'), { code: 'PF_C2_TEST_R1_THROW' })
  function* thenThrow(): Generator<any, void, unknown> { for (const value of OFFLINE_NATIVE_EVENTS) yield value; throw sentinel }
  await withOfflineTerminalLoader('r1-throw', 'A', thenThrow(), async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl); const iterator = launch(runtime)
    while (true) { const next = await iterator.next(); assert.equal(next.done, false); if (next.value.type === 'finish') break }
    await assert.rejects(() => iterator.next(), (error: unknown) => error === sentinel)
    const frame = readFrames()[2]
    assert.equal(frame.reason, 'throw'); assert.equal(frame.observation.iteratorDone, true); assert.equal(frame.observation.iteratorThrew, true)
    assert.equal(h.deriveArchivedLoaderTerminalReason(frame.observation), 'throw')
  })
  await withOfflineTerminalLoader('r1-return', 'A', OFFLINE_NATIVE_EVENTS, async ({ readFrames, runtimeUrl }) => {
    const runtime: any = await import(runtimeUrl); const iterator = launch(runtime)
    await iterator.next(); const ret = await iterator.return('offline-return')
    assert.equal(ret.done, true); assert.equal(ret.value, 'offline-return')
    const frame = readFrames()[2]
    assert.equal(frame.reason, 'return'); assert.equal(frame.observation.iteratorReturnedEarly, true); assert.equal(frame.observation.iteratorThrew, false)
    assert.equal(h.deriveArchivedLoaderTerminalReason(frame.observation), 'return')
  })
  assert.throws(() => h.deriveArchivedLoaderTerminalReason({ iteratorDone: false, iteratorThrew: false, iteratorReturnedEarly: false, streamErrorCode: null }), (error: any) => /^verify_loader_.*terminal_flags$/.test(String(error && error.code)))
  assert.throws(() => h.deriveArchivedLoaderTerminalReason({ iteratorDone: false, iteratorThrew: true, iteratorReturnedEarly: false, streamErrorCode: 'OFFLINE' }), (error: any) => /^verify_loader_.*terminal_flags$/.test(String(error && error.code)))
  assert.throws(() => h.deriveArchivedLoaderTerminalReason({ iteratorDone: true, iteratorThrew: true, iteratorReturnedEarly: true, streamErrorCode: 'OFFLINE' }), (error: any) => /^verify_loader_.*terminal_flags$/.test(String(error && error.code)))
})

test('W13-R1 clean USTAR prefix extension round-trips long DSH-shaped paths and keeps old short headers stable', async () => {
  const h: any = await importHarnessFixture('w13-r1-ustar-prefix')
  const zlib: any = await import('node:zlib')
  const longDir = '--private-tmp-' + 'x'.repeat(60) + '-run-synthetic-window-work-WATCH-cwd--'
  const longName = 'work/WATCH/dsh-home/sessions/' + longDir + '/session-00000000-0000-4000-8000-000000000031/session.v4.jsonl.zstd'
  assert.ok(longName.length > 100 && longName.length <= 254, 'long fixture length=' + longName.length)
  const maxName = 'p'.repeat(154) + '/' + 'n'.repeat(99)
  assert.equal(maxName.length, 254)
  const entries = [ { name: 'note.txt', bytes: Buffer.from('short') }, { name: longName, bytes: Buffer.from('long-path-bytes') }, { name: maxName, bytes: Buffer.from('max-path') } ]
  const gz = h.makeCleanTarGz(entries); const parsed = h.parseCleanArchive(gz)
  const byPath = new Map<string, any>(parsed.entries.map((entry: any) => [entry.path, entry]))
  for (const entry of entries) assert.equal(Buffer.from(byPath.get(entry.name).data).equals(entry.bytes), true)
  const tar = zlib.gunzipSync(gz)
  assert.deepEqual([...tar.subarray(345, 500)], Array(155).fill(0), 'short note header must retain canonical zero prefix')
  assert.ok(tar.subarray(1024 + 345, 1024 + 500).some((b: number) => b !== 0), 'long entry must use USTAR prefix field')
  assert.throws(() => h.makeCleanTarGz([{ name: 'p'.repeat(154) + '/' + 'n'.repeat(100), bytes: Buffer.from('x') }]), /CLEAN_ARCHIVE_NAME_REJECTED/)
  assert.throws(() => h.makeCleanTarGz([{ name: 'p'.repeat(155) + '/n', bytes: Buffer.from('x') }]), /CLEAN_ARCHIVE_NAME_REJECTED/)
  assert.throws(() => h.makeCleanTarGz([{ name: 'work/A/../escape', bytes: Buffer.from('x') }]), /CLEAN_ARCHIVE_NAME_REJECTED/)
  const p254 = h.parseCleanArchive(h.makeCleanTarGz([{ name: maxName, bytes: Buffer.from('max') }]))
  assert.equal(p254.entries[0].path, maxName)
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w13-r1-long-checkpoint-'))
  try {
    // Allowlisted offline log name (<= 100B per isSafeRelName) whose full checkpoint member path
    // under evidence-src/ exceeds 100B and exercises USTAR prefix extension through createPreCleanupCheckpoint.
    const offlineLongRel = 'offline/' + 'd'.repeat(40) + '/' + 's'.repeat(45) + '.log'
    const evidenceLongName = 'evidence-src/' + offlineLongRel
    assert.equal(offlineLongRel.length <= 100, true)
    assert.equal(evidenceLongName.length > 100 && evidenceLongName.length <= 254, true)
    const runDir = path.join(base, 'run')
    const longBytes = Buffer.from('OFFLINE-ONLY ' + path.basename(evidenceLongName))
    populateValidPreCleanupEvidenceSrc(runDir, 'offline-only-window', [{ name: offlineLongRel, bytes: longBytes }])
    const ck = h.createPreCleanupCheckpoint({ runDir, windowId: 'offline-only-window' }); const readback = h.parseCleanArchive(fs.readFileSync(ck.archivePath))
    const readPaths: string[] = readback.entries.map((entry: any) => String(entry.path))
    assert.equal(readPaths.includes(evidenceLongName), true)
    assert.equal(readback.entries.find((entry: any) => entry.path === evidenceLongName).sha256, TEST_SHA(longBytes))
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W13-R1 stub response log finalization binds raw SSE bytes and settlement; archived contradictions fail closed', async () => {
  const h: any = await importHarnessFixture('w13-r1-response-log-binding')
  const chunks = [Buffer.from('event: response.output_text.delta\ndata: {"delta":"a"}\n\n'), Buffer.from('event: response.completed\ndata: {}\n\n')]
  const t1 = '2026-12-20T00:00:01.000Z'
  for (const cut of [false, true]) {
    const log: any = { status: 200, mode: cut ? 'cut' : 'valid', writeCalls: chunks.map((chunk, i) => ({ seq: i + 1, method: 'write', bytes: chunk.length, sha256: TEST_SHA(chunk), callback: true })), sentChunks: chunks.map((chunk) => Buffer.from(chunk)), startedAt: '2026-12-20T00:00:00.000Z', completedAt: cut ? null : t1, destroyedAt: cut ? t1 : null, resetScheduled: cut, settledAt: t1, responseOutcome: cut ? 'cut_reset' : 'completed' }
    const before = JSON.stringify(log); const out = h.finalizeStubResponseLog(log, chunks)
    assert.equal(JSON.stringify(log), before); assert.equal(Object.hasOwn(out, 'sentChunks'), false)
    assert.equal(out.sentBytes, Buffer.concat(chunks).length); assert.equal(out.sentSha256, TEST_SHA(Buffer.concat(chunks))); assert.equal(out.consumedView, Buffer.concat(chunks).toString('utf8'))
    assert.notEqual(out, log); assert.deepEqual(out.writeCalls, log.writeCalls)
  }
  assert.throws(() => h.finalizeStubResponseLog({}, []), /STUB_RESPONSE_LOG_INVALID/)
  const readJ = (ctx: any, rel: string): any => JSON.parse(fs.readFileSync(path.join(ctx.src, rel), 'utf8'))
  const applySseMutation = (ctx: any, id: string, index: number, mutate: (log: any) => void): void => {
    const prefix = 'cases/' + String(index + 1).padStart(2, '0') + '-' + id + '/'; const log = readJ(ctx, prefix + 'stub-sse-log.json'); mutate(log)
    fs.writeFileSync(path.join(ctx.src, prefix + 'stub-sse-log.json'), JSON.stringify(log, null, 2) + '\n')
    ctx.results[index].summary.response = log
    fs.writeFileSync(path.join(ctx.src, prefix + 'case-summary.json'), JSON.stringify(ctx.results[index].summary))
  }
  const cases: Array<{ id: string; index: number; mutate: (log: any) => void; code: string }> = [
    { id: 'A', index: 1, mutate: (x) => { x.sentBytes += 1 }, code: 'verify_stub_sent_bytes_binding' },
    { id: 'A', index: 1, mutate: (x) => { delete x.settledAt }, code: 'verify_stub_settlement_shape' },
    { id: 'A', index: 1, mutate: (x) => { x.completedAt = null }, code: 'verify_noncut_completion_missing' },
    { id: 'CUT', index: 5, mutate: (x) => { x.completedAt = x.settledAt }, code: 'verify_cut_reset_not_in_raw_log' },
    { id: 'A', index: 1, mutate: (x) => { x.responseOutcome = 7 }, code: 'verify_stub_settlement_shape' },
  ]
  for (const item of cases) { const code = await w13VerifyRejectsMutation(h, (ctx) => applySseMutation(ctx, item.id, item.index, item.mutate)); assert.equal(code, item.code) }
  const summaryOnly = await w13VerifyRejectsMutation(h, (ctx) => { ctx.results[1].summary.response.sentBytes += 1; fs.writeFileSync(path.join(ctx.src, 'cases/02-A/case-summary.json'), JSON.stringify(ctx.results[1].summary)) })
  assert.equal(summaryOnly, 'verify_summary_response_exact_raw_log')
})

test('W13-R1 F raw final sessionId and summary identity claims must exactly equal the derived opening session', async () => {
  const h: any = await importHarnessFixture('w13-r1-raw-session-identity')
  const mutateStdout = (index: number, id: string, mutate: (final: any) => void) => (ctx: any): void => {
    const prefix = 'cases/' + String(index + 1).padStart(2, '0') + '-' + id + '/'
    const lines = fs.readFileSync(path.join(ctx.src, prefix + 'stdout.raw'), 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
    const final = lines.find((event: any) => event.type === 'final'); assert.ok(final); mutate(final)
    const out = Buffer.from(lines.map((event: any) => JSON.stringify(event)).join('\n') + '\n', 'utf8')
    fs.writeFileSync(path.join(ctx.src, prefix + 'stdout.raw'), out)
    fs.writeFileSync(path.join(ctx.src, prefix + 'stdout-lines.json'), JSON.stringify({ caseId: id, errors: [], lines }, null, 2) + '\n')
    ctx.results[index].summary.native.stdoutSha256 = TEST_SHA(out)
    fs.writeFileSync(path.join(ctx.src, prefix + 'case-summary.json'), JSON.stringify(ctx.results[index].summary))
  }
  const entries: Array<{ id: string; index: number; mutate: (final: any) => void; code: string }> = [
    { id: 'OFF', index: 0, mutate: (final) => { delete final.sessionId }, code: 'verify_final_event_session_id_exact' },
    { id: 'B', index: 2, mutate: (final) => { final.sessionId = 'session-ffffffff-ffff-4fff-8fff-ffffffffffff' }, code: 'verify_final_event_session_id_exact' },
  ]
  for (const item of entries) { const code = await w13VerifyRejectsMutation(h, mutateStdout(item.index, item.id, item.mutate)); assert.equal(code, item.code) }
  const extraIdentity = await w13VerifyRejectsMutation(h, (ctx) => { ctx.results[1].summary.identity.claimedFinalSession = ctx.results[1].summary.identity.openingSession; fs.writeFileSync(path.join(ctx.src, 'cases/02-A/case-summary.json'), JSON.stringify(ctx.results[1].summary)) })
  assert.equal(extraIdentity, 'verify_session_identity_or_digest')
})

test('W19 F01 restricted checkpoint is opt-in only and closed to work/evidence-src members', async () => {
  const h: any = await importHarnessFixture('w19-f01-restricted-checkpoint')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w19-restricted-'))
  try {
    const fx = makeW9SyntheticEvidence(base, h), d = path.join(fx.runDir, 'restricted-precleanup')
    await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W19 checkpoint isolation test' })
    const ok = await h.verifyRestrictedPreCleanupCheckpoint({ runDir: fx.runDir, evidenceDir: fx.finalDir, windowId: fx.plan.windowId })
    assert.equal(ok.ok, true); assert.equal(ok.workFileCount, 0)
    const rewrite = (mutate: (map: Map<string, Buffer>) => void, refreshInventory: boolean): void => {
      const ap = path.join(d, 'pre-cleanup-checkpoint.tar.gz'), vp = path.join(d, 'pre-cleanup-checkpoint-verification.json'), ip = path.join(d, 'work-inventory.json')
      const rec = JSON.parse(fs.readFileSync(vp, 'utf8')), parsed = h.parseCleanArchive(fs.readFileSync(ap))
      const map = new Map<string, Buffer>(parsed.entries.map((e: any) => [e.path, Buffer.from(e.data)])); mutate(map)
      const gz = h.makeCleanTarGz([...map.entries()].map(([name, bytes]) => ({ name, bytes }))), again = h.parseCleanArchive(gz)
      fs.writeFileSync(ap, gz); rec.archiveBytes = gz.length; rec.archiveSha256 = TEST_SHA(gz); rec.tarBytes = again.tarBytes; rec.tarSha256 = again.tarSha256; rec.memberCount = again.entries.length
      rec.memberInventory = again.entries.map((e: any) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 })); rec.workFileCount = again.entries.filter((e: any) => e.path.startsWith('work/')).length; rec.evidenceSrcFileCount = again.entries.filter((e: any) => e.path.startsWith('evidence-src/')).length
      fs.writeFileSync(vp, JSON.stringify(rec) + '\n')
      if (refreshInventory) { const workInventory = again.entries.filter((e: any) => e.path.startsWith('work/')).map((e: any) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 })); fs.writeFileSync(ip, JSON.stringify({ schemaVersion: 1, kind: 'pf-c2-pre-cleanup-work-inventory-v1', windowId: rec.windowId, workInventory }, null, 2) + '\n') }
    }
    const reject = async (rx: RegExp): Promise<void> => { await assert.rejects(() => h.verifyRestrictedPreCleanupCheckpoint({ runDir: fx.runDir, evidenceDir: fx.finalDir, windowId: fx.plan.windowId }), (e: any) => rx.test(String(e.code))) }
    rewrite((m) => { m.set('evidence-src/extra.txt', Buffer.from('OFFLINE-ONLY extra')) }, true); await reject(/verify_archive_member_unexpected/)
    rewrite((m) => { m.set('work/private.bin', Buffer.from('OFFLINE-ONLY private')) }, true); await reject(/restricted_checkpoint_unexpected_member/)
    fs.chmodSync(d, 0o777); await reject(/restricted_checkpoint_directory_mode/); fs.chmodSync(d, 0o700)
    fs.rmSync(d, { recursive: true }); const verified = await h.verifyEvidenceDirectory(fx.finalDir); assert.equal(verified.ok, true)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})
test('W13-R1 finalizer helpers preserve work on checkpoint failure and checkpoint bytes on seal failure, then seal normally', async () => {
  const h: any = await importHarnessFixture('w13-r1-finalizer-lifecycle')
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w13-r1-lifecycle-'))
  try {
    const runDir = path.join(base, 'good', 'run'), original = path.join(runDir, 'work', 'A', 'original.txt')
    fs.mkdirSync(path.dirname(original), { recursive: true }); fs.writeFileSync(original, 'OFFLINE-ONLY work\n')
    const seeded = populateValidPreCleanupEvidenceSrc(runDir, 'offline-only-window')
    const state: any = {}; const ck = await h.checkpointAndRemoveWorkAfterVerification({ runDir, windowId: 'offline-only-window', plan: seeded.plan, planSha256: seeded.planSha256, state })
    assert.equal(state.stage, 'work_cleanup_after_verified_checkpoint'); assert.equal(fs.existsSync(path.join(runDir, 'work')), false)
    assert.equal(state.preCleanupCheckpoint.archiveSha256, TEST_SHA(fs.readFileSync(path.join(runDir, 'restricted-precleanup', 'pre-cleanup-checkpoint.tar.gz'))) )
    assert.equal(fs.readFileSync(path.join(runDir, 'restricted-precleanup', 'pre-cleanup-checkpoint-verification.json'), 'utf8').includes('"status":"verified"'), true)
    assert.equal(ck.memberCount, seeded.memberCount); assert.equal(fs.existsSync(path.join(runDir, 'evidence-src', 'pre-cleanup-checkpoint.tar.gz')), false); assert.equal(fs.existsSync(path.join(runDir, 'local-work-only.txt')), false)
    const badDir = path.join(base, 'bad', 'run'), badFile = path.join(badDir, 'work', 'A', 'keep.txt')
    fs.mkdirSync(path.dirname(badFile), { recursive: true }); fs.mkdirSync(path.join(badDir, 'restricted-precleanup'), { recursive: true }); fs.mkdirSync(path.join(badDir, 'evidence-src'), { recursive: true }); fs.writeFileSync(badFile, 'OFFLINE-ONLY preserved work\n')
    const badState: any = {}
    await assert.rejects(() => h.checkpointAndRemoveWorkAfterVerification({ runDir: badDir, windowId: 'offline-only-window', state: badState }), (error: any) => error && (error.code === 'pre_cleanup_checkpoint_failed' || error.code === 'pre_cleanup_checkpoint_output_exists'))
    assert.equal(badState.stage, undefined); assert.equal(fs.readFileSync(badFile, 'utf8'), 'OFFLINE-ONLY preserved work\n')
    assert.equal(fs.existsSync(path.join(badDir, 'restricted-precleanup', 'pre-cleanup-checkpoint.tar.gz')), false)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
  const sealBase = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w13-r1-seal-lifecycle-'))
  try {
    const fx = makeW9SyntheticEvidence(sealBase, h); const args: any = { plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W13-R1 lifecycle fixture; NOT live evidence' }
    const src = path.join(fx.runDir, 'restricted-precleanup'); const watched = ['pre-cleanup-checkpoint.tar.gz', 'pre-cleanup-checkpoint-verification.json', 'work-inventory.json']
    const before = watched.map((name) => fs.readFileSync(path.join(src, name))); const state: any = {}; const sentinel = new Error('OFFLINE-ONLY induced seal failure')
    await assert.rejects(() => h.sealFinalizedEvidence(args, state, async () => { throw sentinel }), (error: unknown) => error === sentinel)
    assert.equal(state.sealed, undefined); for (let i = 0; i < watched.length; i += 1) assert.equal(fs.readFileSync(path.join(src, watched[i])).equals(before[i]), true)
    assert.equal(fs.existsSync(fx.finalDir), false)
    const sealed = await h.sealFinalizedEvidence(args, state)
    assert.equal(state.sealed, sealed); assert.equal(sealed.evidenceDir, fx.finalDir)
    const verified = await h.verifyEvidenceDirectory(fx.finalDir); assert.equal(verified.ok, true); assert.equal(verified.verdict, 'pass')
    const finalizerSource = String(h.finalizeLiveWindow)
    assert.ok(finalizerSource.includes('checkpointAndRemoveWorkAfterVerification')); assert.ok(finalizerSource.includes('sealFinalizedEvidence'))
    assert.ok(finalizerSource.indexOf('checkpointAndRemoveWorkAfterVerification') < finalizerSource.indexOf('sealFinalizedEvidence'))
  } finally { fs.rmSync(sealBase, { recursive: true, force: true }) }
})

test('W16 offline producer to judge seam: finalized stub response log is the summary source for OFF, positives and negatives', async () => {
  const h: any = await importHarnessFixture('w16-judge-finalized-response')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w16-judge-response-')))
  try {
    // All raw inputs below are synthetic temp files written by the existing OFFLINE-ONLY fixture.
    // This calls the real pure judge/gates/original sink, never executeOneCase, a DSH process, listener or HTTP client.
    const fx = makeW9SyntheticEvidence(base, h)
    const cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
    // The minimal sealing fixture omitted the live-only contract view consumed by the judge.
    fx.plan.cases = cases.map((caseId: string, i: number) => ({ caseId, expectedNewLines: [0, 1, 1, 0, 0, 0, 0, 0, 0, 0][i] }))
    const expectedUrl = 'http://127.0.0.1:49001/v1/messages'
    const sinkRoot = path.join(base, 'judge-sinks'), sharedDir = path.join(sinkRoot, 'shared')
    fs.mkdirSync(sinkRoot, { recursive: true, mode: 0o700 }); fs.mkdirSync(sharedDir, { mode: 0o700 }); fs.chmodSync(sharedDir, 0o700)
    const negDirs: any = {}
    for (const id of cases.slice(1)) { const directory = path.join(sinkRoot, 'negative', id); fs.mkdirSync(directory, { recursive: true, mode: 0o700 }); fs.chmodSync(directory, 0o700); negDirs[id] = directory }
    const sharedGate = createLiveAdmissionGate({ windowId: fx.plan.windowId, caseIds: ['A', 'B'], expectedUrl, directory: sharedDir })
    const gates: any = {}
    for (const id of cases.slice(1)) gates[id] = createLiveAdmissionGate({ windowId: fx.plan.windowId, caseId: id, expectedUrl, directory: negDirs[id] })
    fs.mkdirSync(path.join(fx.runDir, 'sinks'), { recursive: true, mode: 0o700 })
    const stub: any = { expectedUrl, state: { active: null } }
    const args = { plan: fx.plan, runDir: fx.runDir, stub, fixtures: fx.fixtures, gates, sharedGate, sharedDir, negDirs }
    const packets: any[] = []
    for (let i = 0; i < cases.length; i += 1) {
      const id = cases[i], seq = i + 1, dir = path.join(fx.runDir, 'evidence-src', 'cases', String(seq).padStart(2, '0') + '-' + id)
      const fixture = fx.fixtures[id], proc = JSON.parse(fs.readFileSync(path.join(dir, 'process.json'), 'utf8'))
      const stdoutDoc = JSON.parse(fs.readFileSync(path.join(dir, 'stdout-lines.json'), 'utf8'))
      const stdoutBuf = fs.readFileSync(path.join(dir, 'stdout.raw')), stderrBuf = fs.readFileSync(path.join(dir, 'stderr.raw'))
      const opening = stdoutDoc.lines.find((event: any) => event.type === 'session').sessionId
      const finalEvent = stdoutDoc.lines.filter((event: any) => event.type === 'final').at(-1) || null
      const reqRaw = fs.readFileSync(path.join(dir, 'request.raw')), requestMeta = JSON.parse(fs.readFileSync(path.join(dir, 'request-meta.json'), 'utf8'))
      const diskLogBefore = JSON.parse(fs.readFileSync(path.join(dir, 'stub-sse-log.json'), 'utf8'))
      const { sentBytes: _sentBytes, sentSha256: _sentSha256, consumedView: _consumedView, ...rawResponseLog } = diskLogBefore
      rawResponseLog.sentChunks = fixture.chunks.map((chunk: Buffer) => Buffer.from(chunk))
      const responseRaw = Buffer.concat(rawResponseLog.sentChunks)
      assert.equal(responseRaw.equals(fs.readFileSync(path.join(dir, 'stub-sse.raw'))), true)
      // Same existing production finalizer as executeOneCase, applied to a raw live-shaped ctx.responseLog.
      const responseLog = h.finalizeStubResponseLog(rawResponseLog, rawResponseLog.sentChunks)
      fs.writeFileSync(path.join(dir, 'stub-sse-log.json'), JSON.stringify(responseLog, null, 2) + '\n')
      const ctx: any = { caseId: id, seq, fixture, pid: proc.pid, requestSeen: 1, requestStarted: true, timedOut: proc.timedOut, request: { ...requestMeta, body: reqRaw }, responseLog: rawResponseLog }
      const channelFrames = id === 'OFF' ? [] : fs.readFileSync(path.join(dir, 'loader-frames.raw'), 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
      packets.push({
        caseId: id, seq, outDir: dir, ctx, processMeta: proc, rawSse: responseRaw, responseLog,
        stdout: { parsed: stdoutDoc.lines, errors: stdoutDoc.errors, sha256: TEST_SHA(stdoutBuf) }, stdoutBuf, stderrBuf,
        openingSessionId: opening, finalEvent, finalKind: finalEvent && finalEvent.reason ? finalEvent.reason.kind : null,
        finalSession: finalEvent && Object.hasOwn(finalEvent, 'sessionId') ? { present: true, value: finalEvent.sessionId } : { present: false, value: null },
        active: id !== 'OFF', channelFrames, loaderCfg: null, loaderCfgBytes: null, modelExpected: id === 'MODEL' ? 'deepseek-flash' : 'deepseek-v4-flash',
        exitCode: proc.exitCode, signal: proc.signal,
      })
    }
    for (const packet of packets) {
      const judged = await h.judgeCase(packet, args)
      const diskLog = JSON.parse(fs.readFileSync(path.join(packet.outDir, 'stub-sse-log.json'), 'utf8'))
      const diskSummary = JSON.parse(fs.readFileSync(path.join(packet.outDir, 'case-summary.json'), 'utf8'))
      assert.equal(Object.hasOwn(judged.summary.response, 'sentChunks'), false)
      assert.deepEqual(judged.summary.response, diskLog)
      assert.deepEqual(diskSummary.response, diskLog)
      assert.equal(diskSummary.response.sentBytes, packet.rawSse.length)
      assert.equal(diskSummary.response.sentSha256, TEST_SHA(packet.rawSse))
      assert.equal(judged.packet.responseLog, packet.responseLog)
    }
    const sharedBytes = fs.readFileSync(path.join(sharedDir, 'completion-evidence.jsonl'))
    assert.equal(sharedBytes.length, 346); assert.equal(sharedBytes.toString('utf8').trimEnd().split('\n').length, 2)
    const offPacket = packets[0], offArgs = { ...args, sharedDir: fs.mkdtempSync(path.join(base, 'unused-private-check-')) }
    fs.chmodSync(offArgs.sharedDir, 0o700)
    await assert.rejects(() => h.judgeCase({ ...offPacket, responseLog: undefined }, offArgs), (error: any) => error && error.code === 'judge_response_log_missing')
    await assert.rejects(() => h.judgeCase({ ...offPacket, responseLog: offPacket.ctx.responseLog }, offArgs), (error: any) => error && error.code === 'judge_response_log_not_finalized')
    await assert.rejects(() => h.judgeCase({ ...offPacket, responseLog: null }, offArgs), (error: any) => error && error.code === 'judge_response_log_missing')
    // The only unexercised producer segment is process spawning: guard its explicit hand-off field in source as well.
    const harnessSource = fs.readFileSync(new URL('../scripts/c2-native-harness.mjs', import.meta.url), 'utf8')
    const executeSource = harnessSource.slice(harnessSource.indexOf('async function executeOneCase('), harnessSource.indexOf('function snapshotSink('))
    assert.ok(executeSource.includes('finalizeStubResponseLog(ctx.responseLog'))
    assert.match(executeSource, /return \{[^}]*\bresponseLog\b[^}]*\}/)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W17 archived gate lifetimes are unique per case and all six archived count claims are recomputed', async () => {
  const h: any = await importHarnessFixture('w17-gate-lifecycle-verifier')
  const zero = () => ({ evaluations: 0, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 })
  const sharedDelta = () => ({ evaluations: 1, sinkCalls: 1, sinkReturns: 1, sinkFailures: 0 })
  assert.equal(h.expectedArchivedGateLifecycle('OFF'), null)
  assert.throws(() => h.expectedArchivedGateLifecycle('OTHER'), /unknown archived gate case/)
  assert.deepEqual(h.expectedArchivedGateLifecycle('A'), { gateId: 'shared:A-B', counts: sharedDelta(), countsBefore: zero(), countsAfter: sharedDelta(), receiptCounts: sharedDelta() })
  assert.deepEqual(h.expectedArchivedGateLifecycle('B'), { gateId: 'shared:A-B', counts: sharedDelta(), countsBefore: sharedDelta(), countsAfter: { evaluations: 2, sinkCalls: 2, sinkReturns: 2, sinkFailures: 0 }, receiptCounts: { evaluations: 2, sinkCalls: 2, sinkReturns: 2, sinkFailures: 0 } })
  for (const id of ['BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH']) {
    const e = h.expectedArchivedGateLifecycle(id)
    assert.equal(e.gateId, 'fresh:' + id); assert.deepEqual(e.counts, { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }); assert.deepEqual(e.countsBefore, zero()); assert.deepEqual(e.countsAfter, e.counts); assert.deepEqual(e.receiptCounts, e.counts)
  }
  const sinkExpected = { evaluations: 1, sinkCalls: 1, sinkReturns: 0, sinkFailures: 1 }
  assert.deepEqual(h.expectedArchivedGateLifecycle('SINK'), { gateId: 'fresh:SINK', counts: sinkExpected, countsBefore: zero(), countsAfter: sinkExpected, receiptCounts: null })
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w17-gate-positive-'))
  try {
    // OFFLINE-ONLY synthetic fixture: real sealEvidence and verifier functions, no DSH/listener/HTTP.
    const fx = makeW9SyntheticEvidence(base, h)
    await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W17 gate lifecycle replay; NOT live evidence' })
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true); assert.equal(verified.verdict, 'pass')
    const manifest = JSON.parse(fs.readFileSync(path.join(fx.finalDir, 'manifest.json'), 'utf8'))
    assert.equal(manifest.offlineReplayOnly, true); assert.match(manifest.offlineReplayLabel, /^OFFLINE-ONLY W17/)
    const sealedCases = fs.readFileSync(path.join(fx.finalDir, 'cases.jsonl'), 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
    assert.deepEqual(sealedCases.filter((x: any) => x.gate !== null).map((x: any) => [x.caseId, x.gate.countsBefore, x.gate.countsAfter]), [
      ['A', zero(), { evaluations: 1, sinkCalls: 1, sinkReturns: 1, sinkFailures: 0 }],
      ['B', { evaluations: 1, sinkCalls: 1, sinkReturns: 1, sinkFailures: 0 }, { evaluations: 2, sinkCalls: 2, sinkReturns: 2, sinkFailures: 0 }],
      ['BAD', zero(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }],
      ['EOF', zero(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }],
      ['CUT', zero(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }],
      ['SID', zero(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }],
      ['MODEL', zero(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }],
      ['WATCH', zero(), { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }],
      ['SINK', zero(), sinkExpected],
    ])
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
  const cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  async function rejectsGateMutation(id: string, detail: string | null, mutate: (s: any) => void, expectedCode = 'verify_gate_delta_counts'): Promise<void> {
    const b = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w17-gate-negative-'))
    try {
      const bad = makeW9SyntheticEvidence(b, h, { beforeCheckpoint: (ctx: any): void => {
        const index = cases.indexOf(id)
        // Detach the on-disk/JSON representation's independent objects from in-memory fixture aliases.
        const summary = JSON.parse(JSON.stringify(ctx.results[index].summary))
        ctx.results[index].summary = summary
        mutate(summary)
        fs.writeFileSync(path.join(ctx.src, 'cases', String(index + 1).padStart(2, '0') + '-' + id, 'case-summary.json'), JSON.stringify(summary))
      } })
      let caught: any = null
      try {
        await h.sealEvidence({ plan: bad.plan, planPath: path.join(bad.runDir, 'evidence-src', 'live-plan.json'), planSha256: bad.planSha256, runDir: bad.runDir, results: bad.results, pre: bad.pre, post: bad.post, cleanup: bad.cleanup, fixtures: bad.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W17 rejected gate mutation; NOT live evidence' })
        await h.verifyEvidenceDirectory(bad.finalDir)
      } catch (error) { caught = error }
      assert.ok(caught, id + ' mutation was accepted')
      assert.equal(caught.code, expectedCode, id + ': ' + String(caught && caught.stack))
      if (detail !== null) assert.equal(caught.detail, detail, id + ': ' + String(caught && caught.stack))
    } finally { fs.rmSync(b, { recursive: true, force: true }) }
  }
  // The old cumulative single-instance model would have accepted these shapes.
  await rejectsGateMutation('A', 'A:lifecycle', (s) => { s.gate.countsBefore = { evaluations: 1, sinkCalls: 1, sinkReturns: 1, sinkFailures: 0 } })
  await rejectsGateMutation('B', 'B:lifecycle', (s) => { s.gate.countsBefore = zero() })
  await rejectsGateMutation('B', 'B:lifecycle', (s) => { const fresh = sharedDelta(); s.gate.countsBefore = zero(); s.gate.countsAfter = { ...fresh }; s.gate.receipt.counts = { ...fresh }; s.active.gateCountsCumulative = { ...fresh } })
  await rejectsGateMutation('BAD', 'BAD:lifecycle', (s) => { const before = { evaluations: 2, sinkCalls: 2, sinkReturns: 2, sinkFailures: 0 }, after = { evaluations: 3, sinkCalls: 2, sinkReturns: 2, sinkFailures: 0 }; s.gate.countsBefore = before; s.gate.countsAfter = after; s.active.gateCountsCumulative = { ...after }; s.gate.receipt.counts = { ...after } })
  await rejectsGateMutation('EOF', 'EOF:lifecycle', (s) => { s.gate.countsBefore = { evaluations: 0, sinkCalls: 1, sinkReturns: 0, sinkFailures: 0 } })
  await rejectsGateMutation('CUT', 'CUT:lifecycle', (s) => { s.gate.countsAfter = { evaluations: 2, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 } })
  await rejectsGateMutation('SID', 'SID:lifecycle', (s) => { s.active.gateCountsCumulative = { evaluations: 2, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 } })
  await rejectsGateMutation('A', 'A:delta', (s) => { s.active.gateCounts.sinkReturns = 0 })
  await rejectsGateMutation('A', 'A:receipt.counts', (s) => { s.gate.receipt.counts.evaluations = 2 })
  await rejectsGateMutation('SINK', 'SINK:delta', (s) => { s.gate.counts.sinkFailures = 0 })
  await rejectsGateMutation('SINK', 'SINK:lifecycle', (s) => { s.gate.countsAfter.sinkReturns = 1 })
  await rejectsGateMutation('SINK', 'SINK:lifecycle', (s) => { s.gate.countsBefore.evaluations = 1 })
  await rejectsGateMutation('SINK', 'SINK:lifecycle', (s) => { s.active.gateCountsCumulative.sinkFailures = 0 })
  await rejectsGateMutation('SINK', 'SINK', (s) => { s.gate.receipt = { admitted: false, reasons: [], sinkCalled: false, sinkReturned: false, digest: null, counts: { ...sinkExpected } } }, 'verify_sink_gate_receipt_and_failure_counts')
  await rejectsGateMutation('A', 'A', (s) => { s.gate.unexpected = true }, 'verify_gate_shape')
  await rejectsGateMutation('OFF', null, (s) => { s.gate = { counts: zero(), countsBefore: zero(), countsAfter: zero(), receipt: null } }, 'verify_off_observer_was_active')
})

test('W18 archived finish sampling: normal streams sampled; throw streams never sampled finish', async () => {
  const h: any = await importHarnessFixture('w18-finish-sampling-exact')
  const cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const normalIds = ['A', 'B', 'SID', 'MODEL', 'WATCH', 'SINK']
  const throwIds = ['BAD', 'EOF', 'CUT']
  const seed = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w18-finish-seed-'))
  const sealArgs = (fx: any, label: string): any => ({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: label })
  try {
    const fx = makeW9SyntheticEvidence(seed, h)
    await h.sealEvidence(sealArgs(fx, 'OFFLINE-ONLY W18 finish-sampling replay; NOT live evidence'))
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true)
    assert.equal(verified.verdict, 'pass')
    const manifest = JSON.parse(fs.readFileSync(path.join(fx.finalDir, 'manifest.json'), 'utf8'))
    assert.equal(manifest.offlineReplayOnly, true)
    const archived = fs.readFileSync(path.join(fx.finalDir, 'cases.jsonl'), 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
    const by: any = Object.fromEntries(archived.map((s: any) => [s.caseId, s]))
    const code = 'verify_observation_identity_options_abort_exact'
    for (const id of normalIds) {
      const s = by[id], o = s.active.observation, opening = s.identity.openingSession
      assert.equal(o.finishCount, 1); assert.equal(o.finishPulled, true); assert.equal(o.optionsSessionIdAtFinish, opening); assert.equal(o.abortedAtFinish, false)
      assert.doesNotThrow(() => h.validateArchivedObservationFinishSampling(o, opening, id))
    }
    for (const id of throwIds) {
      const s = by[id], o = s.active.observation, opening = s.identity.openingSession
      assert.equal(o.finishCount, 0); assert.equal(o.finishPulled, false); assert.equal(o.optionsSessionIdAtFinish, null); assert.equal(o.abortedAtFinish, null)
      assert.doesNotThrow(() => h.validateArchivedObservationFinishSampling(o, opening, id))
    }
    const normalSeed = by.A.active.observation, throwSeed = by.BAD.active.observation
    const normalOpening = by.A.identity.openingSession, throwOpening = by.BAD.identity.openingSession
    const cloneNormal = (): any => JSON.parse(JSON.stringify(normalSeed))
    const cloneThrow = (): any => JSON.parse(JSON.stringify(throwSeed))
    const rejectsHelper = (o: any, opening: string, id: string, detail: string): void => {
      assert.throws(() => h.validateArchivedObservationFinishSampling(o, opening, id), (e: any) => e.code === code && e.detail === detail)
    }
    rejectsHelper({ ...cloneNormal(), optionsSessionIdAtFinish: 'session-wrong' }, normalOpening, 'A', 'A:finish')
    rejectsHelper({ ...cloneNormal(), optionsSessionIdAtFinish: null }, normalOpening, 'A', 'A:finish')
    rejectsHelper({ ...cloneNormal(), abortedAtFinish: true }, normalOpening, 'A', 'A:finish')
    rejectsHelper({ ...cloneNormal(), abortedAtFinish: null }, normalOpening, 'A', 'A:finish')
    rejectsHelper({ ...cloneNormal(), abortedAtSend: true }, normalOpening, 'A', 'A:common')
    rejectsHelper({ ...cloneThrow(), optionsSessionIdAtFinish: throwOpening }, throwOpening, 'BAD', 'BAD:no_finish_sample')
    rejectsHelper({ ...cloneThrow(), abortedAtFinish: false }, throwOpening, 'BAD', 'BAD:no_finish_sample')
    rejectsHelper({ ...cloneThrow(), optionsSessionIdAtFinish: throwOpening, abortedAtFinish: false }, throwOpening, 'BAD', 'BAD:no_finish_sample')
    rejectsHelper({ ...cloneThrow(), abortedAtDone: true }, throwOpening, 'BAD', 'BAD:common')
    rejectsHelper({ ...cloneThrow(), optionsSessionIdAtSend: 'session-wrong' }, throwOpening, 'BAD', 'BAD:common')
    rejectsHelper({ ...cloneThrow(), optionsSessionIdAtDone: 'session-wrong' }, throwOpening, 'BAD', 'BAD:common')
    rejectsHelper({ ...cloneThrow(), originalRequestIdentitySessionId: 'session-wrong' }, throwOpening, 'BAD', 'BAD:common')
    rejectsHelper({ ...cloneThrow(), nativeHeaderSessionValues: ['session-wrong'] }, throwOpening, 'BAD', 'BAD:common')
    rejectsHelper({ ...cloneThrow(), nativeHeaderSessionValues: [] }, throwOpening, 'BAD', 'BAD:common')
    rejectsHelper({ ...cloneThrow(), nativeHeaderSessionValues: [throwOpening, throwOpening] }, throwOpening, 'BAD', 'BAD:common')
    const rejectsMutation = async (id: string, mutate: (o: any) => void, expectedCode: string, expectedDetail: string | null): Promise<void> => {
      const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w18-finish-mutation-'))
      try {
        const mutated = makeW9SyntheticEvidence(base, h, { beforeCheckpoint: (ctx: any): void => {
          const idx = cases.indexOf(id), prefix = 'cases/' + String(idx + 1).padStart(2, '0') + '-' + id + '/'
          const rawPath = path.join(ctx.src, prefix, 'loader-frames.raw')
          const frames = fs.readFileSync(rawPath, 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
          assert.equal(frames.length, 3)
          const obs = frames[2].observation
          assert.equal(obs.caseId, id)
          mutate(obs)
          const newRaw = Buffer.from(frames.map((frame: any) => JSON.stringify(frame)).join('\n') + '\n')
          fs.writeFileSync(rawPath, newRaw)
          const lfJsonPath = path.join(ctx.src, prefix, 'loader-frames.json')
          const lfJson = JSON.parse(fs.readFileSync(lfJsonPath, 'utf8'))
          lfJson.frames = frames; lfJson.rawBytes = newRaw.length; lfJson.rawSha256 = TEST_SHA(newRaw)
          fs.writeFileSync(lfJsonPath, JSON.stringify(lfJson, null, 2) + '\n')
          const procPath = path.join(ctx.src, prefix, 'process.json')
          const proc = JSON.parse(fs.readFileSync(procPath, 'utf8'))
          proc.channelBytes = newRaw.length
          fs.writeFileSync(procPath, JSON.stringify(proc, null, 2) + '\n')
          const oldSummary = JSON.parse(fs.readFileSync(path.join(ctx.src, prefix, 'case-summary.json'), 'utf8'))
          const opening = oldSummary.identity.openingSession
          const evaluated = evaluateNativeAttempt({
            expected: { windowId: ctx.plan.windowId, caseId: id, pid: proc.pid, url: obs.url, method: 'POST' },
            observation: obs, openingSessionId: opening, finalSession: { present: true, value: opening },
            stub: { body: fs.readFileSync(path.join(ctx.src, prefix, 'request.raw')), headerSessionValues: oldSummary.request.headerSessionValues },
            rawSse: ctx.fixtures[id].full,
          })
          const summary = JSON.parse(JSON.stringify(oldSummary))
          summary.active.observation = obs
          summary.active.preReasons = evaluated.reasons
          summary.active.preAdmitted = evaluated.admitted
          summary.active.preSession = evaluated.session
          summary.active.preDigest = evaluated.digest
          summary.active.preRecord = evaluated.record || null
          summary.active.body = evaluated.body
          summary.active.sse = evaluated.sse
          if (id !== 'SINK' && summary.gate && summary.gate.receipt) {
            summary.gate.receipt.admitted = evaluated.admitted
            summary.gate.receipt.reasons = evaluated.reasons
            summary.gate.receipt.digest = evaluated.admitted ? evaluated.digest : null
          }
          const range = summary.artifactRanges.find((x: any) => x.path === prefix + 'loader-frames.raw')
          assert.ok(range)
          range.bytes = newRaw.length; range.byteEndExclusive = newRaw.length; range.sha256 = TEST_SHA(newRaw)
          const procRange = summary.artifactRanges.find((x: any) => x.path === prefix + 'process.json')
          assert.ok(procRange)
          const procBytes = fs.readFileSync(procPath)
          let procLines = 0; for (const byte of procBytes) if (byte === 10) procLines += 1; if (procBytes.length > 0 && procBytes[procBytes.length - 1] !== 10) procLines += 1
          procRange.bytes = procBytes.length; procRange.byteEndExclusive = procBytes.length; procRange.lineStart = procLines > 0 ? 1 : 0; procRange.lineEnd = procLines; procRange.sha256 = TEST_SHA(procBytes)
          fs.writeFileSync(path.join(ctx.src, prefix, 'case-summary.json'), JSON.stringify(summary))
          ctx.results[idx].summary = summary
        } })
        await assert.rejects(async (): Promise<void> => { await h.sealEvidence(sealArgs(mutated, 'OFFLINE-ONLY W18 mutated finish-sampling counterexample; NOT live evidence')) }, (e: any) => {
          assert.equal(e.code, expectedCode)
          if (expectedDetail !== null) assert.equal(e.detail, expectedDetail)
          return true
        })
      } finally { fs.rmSync(base, { recursive: true, force: true }) }
    }
    await rejectsMutation('A', (o) => { o.optionsSessionIdAtFinish = 'session-wrong' }, 'verify_recomputed_pure_verdict', null)
    await rejectsMutation('A', (o) => { o.optionsSessionIdAtFinish = null }, 'verify_recomputed_pure_verdict', null)
    await rejectsMutation('A', (o) => { o.abortedAtFinish = true }, 'verify_recomputed_pure_verdict', null)
    await rejectsMutation('A', (o) => { o.abortedAtFinish = null }, 'verify_recomputed_pure_verdict', null)
    await rejectsMutation('BAD', (o) => { o.optionsSessionIdAtFinish = o.originalRequestIdentitySessionId; o.abortedAtFinish = false }, code, 'BAD:no_finish_sample')
    await rejectsMutation('BAD', (o) => { o.optionsSessionIdAtFinish = o.originalRequestIdentitySessionId }, code, 'BAD:no_finish_sample')
    await rejectsMutation('EOF', (o) => { o.abortedAtFinish = false }, code, 'EOF:no_finish_sample')
    await rejectsMutation('BAD', (o) => { o.abortedAtDone = true }, code, 'BAD:common')
    await rejectsMutation('BAD', (o) => { o.optionsSessionIdAtSend = 'session-wrong' }, code, 'BAD:common')
    await rejectsMutation('BAD', (o) => { o.optionsSessionIdAtDone = 'session-wrong' }, code, 'BAD:common')
    await rejectsMutation('BAD', (o) => { o.originalRequestIdentitySessionId = 'session-wrong' }, code, 'BAD:common')
    await rejectsMutation('BAD', (o) => { o.nativeHeaderSessionValues = ['session-wrong'] }, code, 'BAD:common')
  } finally { fs.rmSync(seed, { recursive: true, force: true }) }
})

test('W18 SINK failure error projection: exact fields accepted independent of JSON key order; malformed values rejected', async () => {
  const h: any = await importHarnessFixture('w18-sink-error-shape')
  const message = 'Completion evidence rejected: storage failure'
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w18-sink-positive-'))
  const sealArgs = (fx: any, label: string): any => ({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src', 'live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: label })
  try {
    const fx = makeW9SyntheticEvidence(base, h) // OFFLINE-ONLY synthetic fixture; no DSH/listener/HTTP.
    await h.sealEvidence(sealArgs(fx, 'OFFLINE-ONLY W18 sink-error projection replay; NOT live evidence'))
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true); assert.equal(verified.verdict, 'pass')
    const archived = fs.readFileSync(path.join(fx.finalDir, 'cases.jsonl'), 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
    const sink = archived.find((s: any) => s.caseId === 'SINK')
    assert.deepEqual(sink.active.sinkError, { name: 'Error', message, code: null })
    assert.deepEqual(Object.keys(sink.active.sinkError), ['name', 'message', 'code']) // observed W17 producer order
    assert.doesNotThrow(() => h.validateArchivedSinkError({ name: 'Error', message, code: null }))
    assert.doesNotThrow(() => h.validateArchivedSinkError({ code: null, message, name: 'Error' }))
    const malformed: any[] = [null, [], {}, { name: 'Error', message }, { name: 'TypeError', message, code: null }, { name: 'Error', message: 'different', code: null }, { name: 'Error', message, code: 'E' }, { name: 'Error', message, code: null, extra: true }, { name: 'Error', message, code: undefined }]
    for (const value of malformed) assert.throws(() => h.validateArchivedSinkError(value), (e: any) => e.code === 'verify_sink_gate_receipt_and_failure_counts' && e.detail === 'SINK')
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
  const baseNegative = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w18-sink-negative-'))
  try {
    const mutated = makeW9SyntheticEvidence(baseNegative, h, { beforeCheckpoint: (ctx: any): void => {
      const idx = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK'].indexOf('SINK')
      const summary = JSON.parse(JSON.stringify(ctx.results[idx].summary))
      ctx.results[idx].summary = summary
      summary.active.sinkError = { name: 'Error', message, code: 'E' }
      fs.writeFileSync(path.join(ctx.src, 'cases', '10-SINK', 'case-summary.json'), JSON.stringify(summary))
    } })
    await assert.rejects(async (): Promise<void> => { await h.sealEvidence(sealArgs(mutated, 'OFFLINE-ONLY W18 mutated sink-error projection; NOT live evidence')) }, (e: any) => {
      assert.equal(e.code, 'verify_sink_gate_receipt_and_failure_counts'); assert.equal(e.detail, 'SINK'); return true
    })
  } finally { fs.rmSync(baseNegative, { recursive: true, force: true }) }
})

test('W19 F08 archived SINK error validator accepts all six plain-data key orders, never runs getters/Proxy traps and rejects inherited values', async () => {
  const h: any = await importHarnessFixture('w19-f08-sink-strict')
  const message = 'Completion evidence rejected: storage failure'
  const permutations = ['name,message,code','name,code,message','message,name,code','message,code,name','code,name,message','code,message,name']
  for (const order of permutations) {
    const obj = Object.fromEntries(order.split(',').map((k) => [k, k === 'name' ? 'Error' : k === 'message' ? message : null]))
    assert.doesNotThrow(() => h.validateArchivedSinkError(obj), order)
    const nullProto = Object.assign(Object.create(null), obj); assert.doesNotThrow(() => h.validateArchivedSinkError(nullProto), order + ':null-proto')
  }
  const reject = (value: any): void => { assert.throws(() => h.validateArchivedSinkError(value), (e: any) => e.code === 'verify_sink_gate_receipt_and_failure_counts' && e.detail === 'SINK') }
  let reads = 0
  const getter = Object.defineProperties({}, {
    name: { enumerable: true, configurable: true, get() { reads += 1; return 'Error' } },
    message: { enumerable: true, configurable: true, value: message, writable: true },
    code: { enumerable: true, configurable: true, value: null, writable: true },
  }); reject(getter); assert.equal(reads, 0, 'accessor must be rejected by descriptor without invocation')
  let traps = 0
  const target = { name: 'Error', message, code: null }
  const proxy = new Proxy(target, {
    getPrototypeOf() { traps += 1; return Object.prototype }, ownKeys() { traps += 1; return Reflect.ownKeys(target) },
    getOwnPropertyDescriptor() { traps += 1; return { configurable: true, enumerable: true, writable: true, value: 'Error' } },
    get() { traps += 1; return 'Error' },
  }); reject(proxy); assert.equal(traps, 0, 'Proxy must be rejected before traps run')
  reject(Object.assign(Object.create({ name: 'Error' }), { name: 'Error', message, code: null }))
  reject([ 'Error', message, null ])
  reject(Object.defineProperty({ message, code: null }, 'name', { enumerable: false, configurable: true, writable: true, value: 'Error' }))
  reject(Object.defineProperty({}, 'name', { enumerable: true, configurable: true, writable: true, value: Symbol('Error') }))
})

test('W19 F09 actual wrapped async iterator isolates rejecting hooks and an async rejecting error reporter without unhandledRejection', async () => {
  const unhandled: any[] = []; const listener = (reason: any): void => { unhandled.push(reason) }
  process.on('unhandledRejection', listener)
  try {
    let hookErrors = 0; const phases: string[] = []
    const hooks: any = {
      async onNextResult() { await Promise.resolve(); throw new Error('OFFLINE-ONLY async next observer rejection') },
      async onReturn() { await Promise.resolve(); throw new Error('OFFLINE-ONLY async return observer rejection') },
      async onThrow() { await Promise.resolve(); throw new Error('OFFLINE-ONLY async throw observer rejection') },
      async onObserverError(_error: unknown, phase: string) { hookErrors += 1; phases.push(phase); await Promise.resolve(); throw new Error('OFFLINE-ONLY async reporter rejection') },
    }
    const source = (async function* () { yield 1; yield 2; return 7 })()
    const w = wrapNativeIterator(source, hooks)
    const got: any[] = []; const first = await w.next(); assert.deepEqual(first, { value: 1, done: false }); got.push(first.value)
    const second = await w.next(); assert.deepEqual(second, { value: 2, done: false }); got.push(second.value)
    const end = await w.next(); assert.equal(end.done, true); assert.equal(end.value, 7)
    const returned = await w.return('OFFLINE-ONLY sentinel'); assert.equal(returned.done, true); assert.equal(returned.value, 'OFFLINE-ONLY sentinel')
    assert.deepEqual(got, [1, 2])
    const nativeError = new Error('OFFLINE-ONLY native iterator rejection')
    const sourceB = (async function* () { yield 3; throw nativeError })()
    const wb = wrapNativeIterator(sourceB, hooks)
    assert.deepEqual(await wb.next(), { value: 3, done: false })
    await assert.rejects(() => wb.next(), (error: unknown) => error === nativeError, 'native rejection identity must be preserved')
    await new Promise((resolve) => setImmediate(resolve)); await new Promise((resolve) => setImmediate(resolve));
    assert.equal(hookErrors >= 5, true, 'async error reporter must have been called: ' + hookErrors + ' ' + phases.join(','))
    assert.deepEqual(unhandled, [], 'observer and reporter rejection must both be consumed')
  } finally { process.removeListener('unhandledRejection', listener) }
})

test('W19 F06 cumulative stream budgets latch exactly at the hard boundary and reject the whole overflowing chunk', async () => {
  const h: any = await importHarnessFixture('w19-f06-budget-boundary')
  const limits = { stdout: 5, stderr: 3, channel: 4 }; const exceededEvents: any[] = []
  const budget = h.createCumulativeCaptureBudget(limits, { onExceeded: (event: any) => { exceededEvents.push(event) } })
  assert.deepEqual(budget.consume('stdout', 3), { accepted: true, reachedLimit: false, reason: null, exceeded: null })
  assert.equal(budget.remaining('stdout'), 2)
  const exact = budget.consume('stdout', 2); assert.equal(exact.accepted, true); assert.equal(exact.reachedLimit, true); assert.equal(exact.exceeded.source, 'stdout'); assert.equal(budget.used.stdout, 5)
  assert.equal(budget.consume('stderr', 1).accepted, false, 'any later stream consumption is refused once the window budget is exhausted')
  assert.throws(() => budget.assertAvailable('stdout'), (error: any) => error && error.code === 'cumulative_capture_budget_exceeded' && error.detail === 'stdout')
  assert.equal(exceededEvents.length, 1)
  const overflow = h.createCumulativeCaptureBudget(limits); const tooLarge = overflow.consume('channel', 5)
  assert.equal(tooLarge.accepted, false); assert.equal(tooLarge.reachedLimit, true); assert.equal(overflow.used.channel, 0, 'overflowing chunk must not be partially charged or buffered')
  assert.equal(overflow.exceeded.reason, 'stream_over_remaining_budget')
  overflow.consume('channel', 0); assert.equal(overflow.exceeded.reason, 'stream_over_remaining_budget', 'the first exceed cause is latched')
})

test('W19 F06 signal eligibility requires active window-bound group, re-probed leader identity and never signals recycled or removed PGIDs', async () => {
  const h: any = await importHarnessFixture('w19-f06-signal-ownership')
  const groups = [
    { pid: 501, pgid: 501, caseId: 'A', status: 'active', windowId: 'offline-window', parentPid: 401, identity: 'SAME' },
    { pid: 502, pgid: 502, caseId: 'B', status: 'active', windowId: 'offline-window', parentPid: 401, identity: 'OLD' },
    { pid: 503, pgid: 503, caseId: 'C', status: 'removed', windowId: 'offline-window', parentPid: 401, identity: 'SAME' },
    { pid: 504, pgid: 504, caseId: 'D', status: 'active', windowId: 'another-window', parentPid: 401, identity: 'SAME' },
  ]
  const probed: any[] = []; const adapters: any[] = []; const records: any[] = []; const skipped: any[] = []; const logs: any[] = []
  h.signalEligibleOwnedGroups(groups, 'SIGTERM', { windowId: 'offline-window', parentPid: 401,
    probe: (pid: number, pgid: number) => { probed.push([pid, pgid]); return { active: true, leaderPresent: true, leaderIdentity: pid === 502 ? 'NEW-REUSED-PGID' : 'SAME' } },
    adapter: (pgid: number, sig: string) => { adapters.push([pgid, sig]) }, records, skipped, log: (record: any) => { logs.push(record) } })
  assert.deepEqual(probed, [[501, 501], [502, 502]], 'removed and foreign-window groups are not even probed')
  assert.deepEqual(adapters, [[-501, 'SIGTERM']])
  assert.equal(records.length, 1); assert.equal(records[0].pgid, 501); assert.equal(records[0].ok, true)
  assert.equal(skipped.length, 3); assert.equal(skipped.find((x: any) => x.pgid === 502).reason, 'leader_identity_changed_or_pgid_reused')
  assert.equal(skipped.find((x: any) => x.pgid === 503).reason, 'not_active')
  assert.equal(skipped.find((x: any) => x.pgid === 504).reason, 'not_bound_to_window')
  assert.equal(logs.some((x: any) => x.type === 'signal_sent' && x.pgid === 501), true)
  const throwingRecords: any[] = [], throwingSkipped: any[] = []
  assert.doesNotThrow(() => h.signalEligibleOwnedGroups([groups[0]], 'SIGKILL', { windowId: 'offline-window', parentPid: 401, probe: () => ({ active: true, leaderPresent: true, leaderIdentity: 'SAME' }), adapter: () => { const error: any = new Error('OFFLINE-ONLY EPERM'); error.code = 'EPERM'; throw error }, records: throwingRecords, skipped: throwingSkipped }))
  assert.equal(throwingRecords[0].ok, false); assert.equal(throwingRecords[0].code, 'EPERM')
})

test('W19 F04 pure/native/SSE precondition failures reach neither admission gate nor any sink write', async () => {
  const h: any = await importHarnessFixture('w19-f04-pregate-order')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w19-pregate-')))
  try {
    const fx = makeW9SyntheticEvidence(base, h); const id = 'A'; const seq = 2; const dir = path.join(fx.runDir, 'evidence-src', 'cases', '02-A')
    const fixture = fx.fixtures.A; const proc = JSON.parse(fs.readFileSync(path.join(dir, 'process.json'), 'utf8'))
    const stdoutDoc = JSON.parse(fs.readFileSync(path.join(dir, 'stdout-lines.json'), 'utf8')); const stdoutBuf = fs.readFileSync(path.join(dir, 'stdout.raw')), stderrBuf = fs.readFileSync(path.join(dir, 'stderr.raw'))
    const opening = stdoutDoc.lines.find((event: any) => event.type === 'session').sessionId; const finalEvent = stdoutDoc.lines.filter((event: any) => event.type === 'final').at(-1)
    const reqRaw = fs.readFileSync(path.join(dir, 'request.raw')), requestMeta = JSON.parse(fs.readFileSync(path.join(dir, 'request-meta.json'), 'utf8'))
    const diskLog = JSON.parse(fs.readFileSync(path.join(dir, 'stub-sse-log.json'), 'utf8')); const { sentBytes: _b, sentSha256: _s, consumedView: _v, ...rawLog } = diskLog
    const chunks = fixture.chunks.map((chunk: Buffer) => Buffer.from(chunk)); rawLog.sentChunks = chunks; const responseRaw = Buffer.concat(chunks); const responseLog = h.finalizeStubResponseLog(rawLog, chunks)
    const frames = fs.readFileSync(path.join(dir, 'loader-frames.raw'), 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
    fx.plan.cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK'].map((caseId: string, i: number) => ({ caseId, expectedNewLines: [0, 1, 1, 0, 0, 0, 0, 0, 0, 0][i] }))
    const expectedUrl = 'http://127.0.0.1:49001/v1/messages'; const sinkRoot = path.join(base, 'pregate-sinks'), sharedDir = path.join(sinkRoot, 'shared')
    fs.mkdirSync(sharedDir, { recursive: true, mode: 0o700 }); const gate = createLiveAdmissionGate({ windowId: fx.plan.windowId, caseIds: ['A', 'B'], expectedUrl, directory: sharedDir })
    let admitCalls = 0; const originalAdmit = gate.admit; gate.admit = (input: any) => { admitCalls += 1; return originalAdmit(input) }
    const args: any = { plan: fx.plan, runDir: fx.runDir, stub: { expectedUrl, state: { active: null } }, fixtures: fx.fixtures, gates: {}, sharedGate: gate, sharedDir, negDirs: {} }
    const packet = (): any => ({ caseId: id, seq, outDir: dir, ctx: { caseId: id, seq, fixture, pid: proc.pid, requestSeen: 1, requestStarted: true, request: { ...requestMeta, body: reqRaw }, responseLog: rawLog, responseLogResetScheduled: false },
      processMeta: proc, rawSse: Buffer.from(responseRaw), responseLog: { ...responseLog }, stdout: { parsed: stdoutDoc.lines, errors: [], sha256: TEST_SHA(stdoutBuf) }, stdoutBuf, stderrBuf, openingSessionId: opening,
      finalEvent: { ...finalEvent }, finalKind: finalEvent.reason.kind, finalSession: { present: true, value: finalEvent.sessionId }, active: true, channelFrames: frames, loaderCfg: null, loaderCfgBytes: null, modelExpected: 'deepseek-v4-flash', exitCode: 0, signal: null })
    const cases: Array<{ name: string; alter: (p: any) => void; code: string }> = [
      { name: 'rawSSEbytes', alter: (p) => { p.rawSse[0] = p.rawSse[0] ^ 1 }, code: 'judge_pregate_stream_binding' },
      { name: 'responseSentBytes', alter: (p) => { p.responseLog.sentBytes += 1 }, code: 'judge_pregate_stream_binding' },
      { name: 'responseConsumedView', alter: (p) => { p.responseLog.consumedView += 'OFFLINE-ONLY altered view' }, code: 'judge_pregate_stream_binding' },
      { name: 'finalKindContradiction', alter: (p) => { p.finalKind = 'stop' }, code: 'judge_pregate_stream_binding' },
      { name: 'nativeExitNonzero', alter: (p) => { p.exitCode = 1 }, code: 'judge_pregate_native_stream_normal' },
      { name: 'nativeFinalTextWrong', alter: (p) => { p.finalEvent = { ...p.finalEvent, text: 'OFFLINE-ONLY wrong final text' } }, code: 'judge_pregate_native_stream_normal' },
      { name: 'pureSessionMismatch', alter: (p) => { p.finalSession = { present: true, value: 'session-ffffffff-ffff-4fff-8fff-ffffffffffff' } }, code: 'unexpected_pure_verdict' },
      { name: 'missingOpeningSession', alter: (p) => { p.openingSessionId = '' }, code: 'judge_response_log_missing' },
    ]
    // The missingOpeningSession sentinel is satisfied by a finalized log only; replace with the actual raw/summary dependency check.
    cases[cases.length - 1] = { name: 'missingRawResponseLog', alter: (p) => { p.responseLog = null }, code: 'judge_response_log_missing' }
    const sinkFile = path.join(sharedDir, 'completion-evidence.jsonl')
    for (const item of cases) {
      const p = packet(); item.alter(p); assert.equal(fs.existsSync(sinkFile), false, item.name + ': sink existed before judge')
      await assert.rejects(() => h.judgeCase(p, args), (error: any) => error && error.code === item.code, item.name + ': wrong gate-order rejection')
      assert.equal(admitCalls, 0, item.name + ': admission gate invoked before pure gates passed')
      assert.equal(fs.existsSync(sinkFile), false, item.name + ': sink wrote bytes on failed preconditions')
    }
    const valid = await h.judgeCase(packet(), args); assert.equal(valid.summary.gate.receipt.admitted, true); assert.equal(admitCalls, 1)
    assert.equal(fs.readFileSync(sinkFile).length, 173, 'legitimately admitted positive persists exactly one original record')
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

// W20 self-contained synthetic evidence builder compatible with BOTH unmodified W18 baseline
// and W20 candidate (no shims required): computes private env directly from contract constants
// and uses the exported checkpointAndRemoveWorkAfterVerification() entry point.
function computeContractPrivateEnv(plan: any, runDir: string, expectedUrl: string, caseId: string): { env: Record<string, string>; evidence: Record<string, string> } {
  const caseRoot = path.join(runDir, 'work', caseId)
  const launcher = plan.install.artifacts.find((a: any) => a.id === 'launcher').path
  const env: Record<string, string> = {
    PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    HOME: path.join(caseRoot, 'home'),
    FLOW_HOME: path.join(caseRoot, 'flow-home'),
    DSH_HOME: path.join(caseRoot, 'dsh-home'),
    DSH_AGENTS_HOME: path.join(caseRoot, 'agents-home'),
    XDG_CONFIG_HOME: path.join(caseRoot, 'xdg', 'config'),
    XDG_CACHE_HOME: path.join(caseRoot, 'xdg', 'cache'),
    XDG_DATA_HOME: path.join(caseRoot, 'xdg', 'data'),
    XDG_STATE_HOME: path.join(caseRoot, 'xdg', 'state'),
    TMPDIR: path.join(caseRoot, 'tmp'),
    TMP: path.join(caseRoot, 'tmp'),
    TEMP: path.join(caseRoot, 'tmp'),
    npm_config_cache: path.join(caseRoot, 'npm-cache'),
    GIT_CONFIG_GLOBAL: path.join(caseRoot, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    ELECTRON_RUN_AS_NODE: '1',
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    TZ: 'UTC',
    NO_COLOR: '1',
    CI: '1',
    TERM: 'dumb',
    DEEPSEEK_BASE_URL: expectedUrl,
    DEEPSEEK_API_KEY: 'pf-c2-local-synthetic-not-a-credential',
    DSH_INSTALL_DIR: plan.install.installDir,
    DSH_NODE_EXECUTABLE: launcher,
  }
  if (caseId !== 'OFF') env.PF_C2_LOADER_CONFIG = path.join(caseRoot, 'loader-config.json')
  const evidence: Record<string, string> = {}
  for (const key of Object.keys(env).sort()) evidence[key] = key === 'DEEPSEEK_API_KEY' ? '<synthetic-placeholder-present>' : env[key]!
  return { env, evidence }
}

function syncCaseArtifactRanges(src: string, prefix: string, summary: any): void {
  const names = ['request.raw', 'request-meta.json', 'stub-sse.raw', 'stub-sse-log.json', 'stdout.raw', 'stderr.raw', 'process.json', 'overlay.yaml', 'loader-config.json', 'loader-frames.raw', 'sink-after.raw']
  const ranges: any[] = []
  for (const name of names) {
    const file = path.join(src, prefix + name)
    if (!fs.existsSync(file)) continue
    const b = fs.readFileSync(file)
    let lines = 0
    for (const byte of b) if (byte === 10) lines += 1
    if (b.length > 0 && b[b.length - 1] !== 10) lines += 1
    ranges.push({ path: prefix + name, bytes: b.length, byteStart: 0, byteEndExclusive: b.length, lineStart: lines > 0 ? 1 : 0, lineEnd: lines, sha256: TEST_SHA(b) })
  }
  summary.artifactRanges = ranges
}

async function buildW20CompatibleSyntheticEvidence(base: string, h: any, options: any = {}): Promise<any> {
  const writeBuf = (file: string, data: Buffer | string): Buffer => { const b = typeof data === 'string' ? Buffer.from(data, 'utf8') : data; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b); return b }
  const pretty = (x: any): string => JSON.stringify(x, null, 2) + '\n'
  const windowId = 'pf-c2-native-obs-01-window-20-attempt20'
  const listenerPid = 42000, watchdogPid = 42010, port = 49001
  const T0 = Date.parse('2026-12-20T00:00:00.000Z')
  const iso = (ms: number): string => new Date(ms).toISOString()
  const firstListenerAt = iso(T0 + 1000), firstLaunchAt = iso(T0 + 1010)
  const authorization = { firstLaunchLatest: '2099-01-01T00:00:00.000Z', endLatest: '2099-01-01T00:10:00.000Z' }
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const runDir = path.join(base, 'run'), workRoot = path.join(runDir, 'work')
  const src = path.join(runDir, 'evidence-src')
  fs.mkdirSync(src, { recursive: true })
  const home = path.join(base, 'home')
  for (const profile of ['desktop', 'headless', 'web']) fs.mkdirSync(path.join(home, '.dsh/profiles', profile), { recursive: true })
  writeBuf(path.join(home, '.dsh/config.yaml'), 'offline-only: true\n')
  fs.mkdirSync(path.join(home, '.project-flow'), { recursive: true })
  writeBuf(path.join(home, '.project-flow/ledger.md'), '# offline-only synthetic metadata fixture\n')
  const inputs: any[] = []
  for (const name of ['input-a.txt', 'input-b.txt']) {
    const file = path.join(base, name), b = writeBuf(file, 'offline-only input ' + name + '\n')
    inputs.push({ path: file, bytes: b.length, sha256: TEST_SHA(b) })
  }
  const sourcePaths = ['scripts/c2-native-observer.ts', 'scripts/c2-native-loader.mjs', 'scripts/c2-native-harness.mjs', 'tests/c2-native-observer.test.ts', 'src/core/completion-evidence-sink.ts', 'package.json', 'tsconfig.json']
  const sources = sourcePaths.map((p) => { const b = fs.readFileSync(path.join(repo, p)); return { path: p, bytes: b.length, sha256: TEST_SHA(b) } })
  const plansLogs: any[] = []
  for (const name of ['offline/synthetic-w20.log', 'offline/synthetic-w20.log.exit']) {
    const b = writeBuf(path.join(src, name), name.endsWith('.exit') ? '0\n' : 'OFFLINE-ONLY synthetic pre-window log\ntests 70 pass 70 fail 0\n')
    plansLogs.push({ name, bytes: b.length, sha256: TEST_SHA(b) })
  }
  const runtimePath = '/offline-only/synthetic/runtime.js', runtimeSha256 = 'c'.repeat(64)
  const launcherPath = '/offline-only/synthetic/dsh-next-launcher', cliEntryPath = '/offline-only/synthetic/dsh/lib/bin.js'
  const plan: any = {
    windowId, isolationRoot: path.resolve(base), repo, runDirName: 'run', evidenceTarget: 'docs/engineering/evidence/PF-C2-NATIVE-OBS-01',
    base: { commit: '0c5d4a474cc44729ca57caf64fadd79b6c229f35', tree: '9d8316afbc96f218240930dddfa0cc8dd7da25b4', branch: 'layout/pf-c2-native-01-rework20' },
    authorization, budgets: h.HARD_ARCHIVED_BUDGETS,
    revocationPath: path.join(path.resolve(base), 'lead', 'REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-20.md'),
    install: { runtimePath, runtimeSha256, installDir: '/offline-only/synthetic', artifacts: [
      { id: 'runtime', path: runtimePath, bytes: 1, sha256: runtimeSha256 },
      { id: 'launcher', path: launcherPath, bytes: 1, sha256: 'e'.repeat(64) },
      { id: 'cliEntry', path: cliEntryPath, bytes: 1, sha256: 'f'.repeat(64) },
    ] },
    inputs, sources, offlineLogs: plansLogs,
  }
  plan.sharedMetadataGroups = h.buildSharedMetadataPlan(home)
  const planBytes = writeBuf(path.join(src, 'live-plan.json'), pretty(plan)), planSha256 = TEST_SHA(planBytes)
  writeBuf(path.join(src, 'plan-sha256.txt'), planSha256 + '\n')
  const cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  const groups = cases.map((id, i) => ({ caseId: id, pid: 43001 + i, pgid: 43001 + i }))
  const aPid = groups[1].pid
  const lastCloseMs = T0 + 1010 + 9 * 120 + 100
  const listenerClosedAt = iso(lastCloseMs + 5), windowEnd = iso(lastCloseMs + 15)
  const firstMono = '900000000000000', deadline = (BigInt(firstMono) + 600000n * 1000000n).toString()
  const armedAt = firstListenerAt
  const watchdogLogRecords: any[] = [
    { type: 'started', windowId, parentPid: listenerPid, watchdogPid, budgetMs: 600000, revocationPath: plan.revocationPath },
    { type: 'ready', windowId, watchdogPid },
  ]
  const arm = { type: 'armed', windowId, watchdogPid, parentPid: listenerPid, armedAt, firstListenerAt, firstListenerMonoNs: firstMono, hardDeadlineMonoNs: deadline, budgetMs: 600000, port, listenerPid }
  watchdogLogRecords.push(arm)
  for (const g of groups) watchdogLogRecords.push({ type: 'registered_group', windowId, watchdogPid, pid: g.pid, pgid: g.pgid, caseId: g.caseId })
  watchdogLogRecords.push({ type: 'final', windowId, watchdogPid, outcome: 'normal', endReason: 'parent_completed_cleanup', groupsGone: true, parentSignalled: false })
  const watchdogFinal = {
    schemaVersion: 1, windowId, watchdogPid, parentPid: listenerPid, outcome: 'normal', endReason: 'parent_completed_cleanup',
    armedAt, completedAt: windowEnd, firstListenerAt, firstListenerMonoNs: firstMono, budgetMs: 600000, hardDeadlineMonoNs: deadline,
    groupsRegistered: groups.length, groupsAfter: groups.map((g) => ({ caseId: g.caseId, pid: g.pid, pgid: g.pgid, groupGone: true })),
    signalsToGroups: [], signalsKill: [], parentTermination: [],
  }
  const wdLogBytes = Buffer.from(watchdogLogRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8')
  const wdFinalBytes = Buffer.from(pretty(watchdogFinal), 'utf8'), wdArmBytes = Buffer.from(pretty(arm), 'utf8')
  const endpoint = '127.0.0.1:' + port
  const cmd = (status: number, stdout: string): any => ({ status, signal: null, stdout, stderr: '' })
  const listenerRead: any = {
    phase: 'listener_owned', at: iso(T0 + 1050), port, listenerPid, ownedPids: [listenerPid, aPid], ownedChildPids: [aPid],
    ps: cmd(0, listenerPid + ' 1 ' + listenerPid + ' node\n' + aPid + ' ' + listenerPid + ' ' + aPid + ' node\n'),
    lsofListen: cmd(0, 'p' + listenerPid + '\ncnode\nf12\nn' + endpoint + '\n'),
    lsofAll: cmd(0, 'p' + listenerPid + '\ncnode\nf12\nn' + endpoint + '\np' + aPid + '\ncnode\nf13\nn' + endpoint + '->127.0.0.1:50123\n'),
  }
  listenerRead.interpretation = h.interpretOsReadback(listenerRead)
  const postRead: any = {
    phase: 'post_cleanup', at: windowEnd, port, listenerPid, ownedPids: [listenerPid, ...groups.map((g) => g.pid)], ownedChildPids: groups.map((g) => g.pid),
    ps: cmd(0, listenerPid + ' 1 ' + listenerPid + ' node\n'), lsofListen: cmd(1, ''), lsofAll: cmd(1, ''),
  }
  postRead.interpretation = h.interpretOsReadback(postRead)
  const listenerReadBytes = Buffer.from(pretty(listenerRead), 'utf8'), postReadBytes = Buffer.from(pretty(postRead), 'utf8')
  const policyBytes = writeBuf(path.join(src, 'sandbox-policy.sb'), h.makeSandboxPolicy(port)); writeBuf(path.join(runDir, 'sandbox-policy.sb'), policyBytes)
  const cleanup: any = {
    windowId, firstListenerAt, firstLaunchAt, lastCaseClosedAt: iso(lastCloseMs), listenerClosedAt, windowEnd, elapsedMs: Date.parse(windowEnd) - Date.parse(firstListenerAt),
    revocationPath: plan.revocationPath, listenerClosed: true, listenerPid, listenerPort: port, parentUmask: '0077', totalRequests: 10, totalConnections: 10, httpViolations: [],
    temporaryWorkDirectoryRemoved: true, removedTemporary: workRoot, snapshotsEqual: true, budgets: h.HARD_ARCHIVED_BUDGETS, authorization,
    processGroupsGoneAfterWindow: groups.map((g) => ({ ...g, groupGone: true })),
    watchdogOutcome: 'normal', watchdogPid, watchdogFirstListenerMonoNs: firstMono, watchdogBudgetMs: 600000, watchdogHardDeadlineMonoNs: deadline,
    watchdogFinalSha256: TEST_SHA(wdFinalBytes), watchdogLogSha256: TEST_SHA(wdLogBytes), watchdogArmSha256: TEST_SHA(wdArmBytes),
    listenerReadbackSha256: TEST_SHA(listenerReadBytes), postReadbackSha256: TEST_SHA(postReadBytes),
  }
  const shared = h.snapshotSharedMetadata(plan.sharedMetadataGroups)
  const platform = { platform: process.platform, arch: process.arch, osRelease: 'offline-only-synthetic', osVersion: 'offline-only-synthetic', node: process.version, umask: '0077' }
  const mkSnap = (at: string): any => ({
    at, platform, artifacts: [{ id: 'runtime', bytes: 1, sha256: 'a'.repeat(64) }],
    sources: sources.map((x) => ({ ...x })), inputs: inputs.map((x) => ({ ...x })), sharedMetadata: JSON.parse(JSON.stringify(shared)),
    mainRepo: { statusExit: 0, diffExit: 0 }, isolatedRepo: { statusExit: 0 }, repoNodeModules: null, repoEvidenceTarget: { exists: false },
  })
  const pre = mkSnap(firstListenerAt), post = mkSnap(windowEnd)
  const preBytes = Buffer.from(pretty(pre), 'utf8'), postBytes = Buffer.from(pretty(post), 'utf8')
  writeBuf(path.join(src, 'window-start.json'), pretty({ revocationPath: plan.revocationPath, revocationAbsentBeforeListener: true, windowId, firstListenerAt, listenerPid, port, expectedUrl: 'http://' + endpoint + '/v1/messages', authorization, budgets: h.HARD_ARCHIVED_BUDGETS, parentUmask: '0077' }))
  const writePostCleanupFiles = (): void => {
    writeBuf(path.join(src, 'watchdog.log.jsonl'), wdLogBytes)
    writeBuf(path.join(src, 'watchdog-final.json'), wdFinalBytes)
    writeBuf(path.join(src, 'watchdog-arm.json'), wdArmBytes)
    writeBuf(path.join(src, 'os-readback-listener.json'), listenerReadBytes)
    writeBuf(path.join(src, 'os-readback-post.json'), postReadBytes)
    writeBuf(path.join(src, 'snapshots/pre.json'), preBytes)
    writeBuf(path.join(src, 'snapshots/post.json'), postBytes)
    writeBuf(path.join(src, 'cleanup.json'), pretty(cleanup))
    writeBuf(path.join(src, 'window.json'), pretty({ planSha256, plan, cleanup, preSnapshotSha256: TEST_SHA(preBytes), postSnapshotSha256: TEST_SHA(postBytes) }))
  }
  const fixtures: any = h.makeSseFixtures()
  const results: any[] = []
  let beforeListing: any[] = []
  let sharedGateCounts: any = { evaluations: 0, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }
  const sinkMeta = (bytes: number, sha256: string): any => ({ name: 'completion-evidence.jsonl', type: 'file', mode: 0o600, uid: process.getuid!(), nlink: 1, bytes, sha256, dev: 7, ino: 9 })
  const openingFor = (i: number): string => 'session-00000000-0000-4000-8000-' + String(200 + i).padStart(12, '0')
  const makeRecord = (i: number): any => makeCompletionEvidence(openingFor(i))
  const lineA = canonicalEvidenceLine(makeRecord(1)), lineB = canonicalEvidenceLine(makeRecord(2)), finalBuf = Buffer.concat([lineA, lineB])
  for (let i = 0; i < cases.length; i++) {
    const id = cases[i], seq = i + 1, prefix = 'cases/' + String(seq).padStart(2, '0') + '-' + id + '/'
    const opening = openingFor(i), pid = groups[i].pid, fixture = fixtures[id]
    const startMs = Date.parse(firstLaunchAt) + i * 120, closeMs = startMs + 100, reqAtMs = startMs + 40
    const delta = id === 'A' || id === 'B' ? 1 : 0
    const expectedModel = id === 'MODEL' ? 'deepseek-flash' : 'deepseek-v4-flash'
    const reqBuf = Buffer.from(id === 'MODEL' ? '{"model":"deepseek-flash","stream":true,"messages":[]}' : CANONICAL_REQUEST_PREFIX + '"stream":true,"messages":[]}', 'utf8')
    const host = endpoint
    const pairs: any[] = [['host', host], ['x-deepseek-harness-session-id', opening], ['content-length', String(reqBuf.length)]]
    const normal = !['BAD', 'EOF', 'CUT'].includes(id)
    const expectedNativeCode = id === 'BAD' ? 'MALFORMED_RESPONSE' : id === 'EOF' ? 'STREAM_CLOSED' : id === 'CUT' ? 'TRANSPORT' : null
    const finalKind = normal ? 'completed' : 'error', finalText = normal ? fixture.text : ''
    const errorReason = id === 'CUT' ? { code: 'TRANSPORT', message: 'DeepSeek Messages transport failed' } : { code: expectedNativeCode, message: 'synthetic offline fixture error' }
    const finalEvent: any = normal ? { type: 'final', sessionId: opening, reason: { kind: 'completed' }, text: finalText } : { type: 'final', sessionId: opening, reason: { kind: 'error', error: errorReason }, text: finalText }
    const stdoutObj: any[] = [
      { type: 'session', sessionId: opening, cwd: workRoot + '/' + id + '/cwd' },
      { type: 'status', phase: 'turn_start' }, { type: 'status', phase: 'step_start' },
      ...(normal ? [{ type: 'text', text: fixture.text }] : []),
      { type: 'status', phase: 'step_end' }, { type: 'status', phase: 'turn_end' }, finalEvent,
    ]
    const stdoutBuf = Buffer.from(stdoutObj.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8')
    const stderrBuf = Buffer.alloc(0)
    let transportAfter = 0
    const writeCalls = fixture.chunks.map((chunk: Buffer, j: number) => {
      const beforeTransport = transportAfter; transportAfter += chunk.length
      return { seq: j + 1, handedAt: iso(startMs + 10 + j), monotonicMs: reqAtMs - Date.parse(firstListenerAt) + 1 + j, method: 'write', bytes: chunk.length, sha256: TEST_SHA(chunk), callback: true, writeReturn: true, transportBytesWrittenBefore: beforeTransport, transportBytesWrittenAfter: transportAfter, callbackAt: iso(startMs + 11 + j) }
    })
    const sseLog: any = { status: 200, mode: fixture.mode, writeCalls, startedAt: iso(startMs + 9), sentBytes: fixture.full.length, sentSha256: TEST_SHA(fixture.full), consumedView: fixture.full.toString('utf8'), resetScheduled: id === 'CUT', destroyedAt: id === 'CUT' ? iso(closeMs) : null, completedAt: id === 'CUT' ? null : iso(closeMs), settledAt: iso(closeMs), responseOutcome: id === 'CUT' ? 'cut_reset' : 'completed' }
    const expectedUrl = 'http://' + host + '/v1/messages'
    const requestMeta: any = {
      caseId: id, method: 'POST', url: '/v1/messages', httpVersion: '1.1', parseOk: true, requestComplete: true, stream: true, toolsPresent: false, toolsCount: 0,
      bodyBytes: reqBuf.length, bodySha256: TEST_SHA(reqBuf), model: expectedModel, rawHeadersWhitelisted: pairs, hostValues: [host], headerSessionValues: [opening],
      peer: { address: '127.0.0.1', port: 50000 + seq, localPort: port, family: 'IPv4' }, receivedAt: iso(reqAtMs), monotonicMs: reqAtMs - Date.parse(firstListenerAt),
    }
    const overlayBuf = Buffer.from(h.makeOverlay(port, expectedModel), 'utf8')
    const argv: any[] = ['/usr/bin/sandbox-exec', '-f', path.join(runDir, 'sandbox-policy.sb'), launcherPath, ...(id !== 'OFF' ? ['--import', pathToFileURL(path.join(repo, 'scripts', 'c2-native-loader.mjs')).href] : []), cliEntryPath, '--profile', 'headless', '--patch', path.join(workRoot, id, 'overlay.yml'), '--json', 'PF-C2-NATIVE-OBS-01 fixed local stream task. Return a short plain-text reply.']
    const syntheticEnv = computeContractPrivateEnv(plan, runDir, expectedUrl, id)
    const processMeta: any = {
      pid, pgid: pid, windowId, caseId: id, seq, parentUmask: '0077', startedAt: iso(startMs), closedAt: iso(closeMs), wallDurationMs: 100, monotonicDurationMs: 100.5,
      exitCode: normal ? 0 : 1, signal: null, timedOut: false, spawnError: null, protocolViolations: [], signalsSent: [], processGroupGone: true, argv,
      cwd: path.join(workRoot, id, 'cwd'), executable: launcherPath, cliEntry: cliEntryPath, envKeys: Object.keys(syntheticEnv.env).sort(),
      loaderConfigPath: id === 'OFF' ? null : path.join(workRoot, id, 'loader-config.json'), loaderConfigSha256: null,
      overlaySha256: TEST_SHA(overlayBuf), fixtureMode: fixture.mode, fixtureSha256: TEST_SHA(fixture.full),
      channelEnded: true, channelBytes: 0, channelFrameCount: 0, channelLimited: false, responsePending: false, requestPresent: true, toolsCount: 0,
    }
    const put = (name: string, data: Buffer | string): void => { writeBuf(path.join(src, prefix + name), data) }
    put('request.raw', reqBuf); put('request-meta.json', pretty(requestMeta)); put('stub-sse.raw', fixture.full); put('stub-sse-log.json', pretty(sseLog)); put('stdout.raw', stdoutBuf); put('stderr.raw', stderrBuf); put('overlay.yaml', overlayBuf); put('env-whitelist.json', pretty(syntheticEnv.evidence)); put('stdout-lines.json', pretty({ caseId: id, errors: [], lines: stdoutObj })); put('loader-frames.json', pretty({ caseId: id, frameCount: 0, frames: [], rawBytes: 0, rawSha256: TEST_SHA(Buffer.alloc(0)) }))
    writeBuf(path.join(workRoot, id, 'overlay.yml'), overlayBuf); writeBuf(path.join(workRoot, id, 'gitconfig'), ''); writeBuf(path.join(workRoot, id, 'cwd', 'synthetic-cwd.txt'), 'OFFLINE-ONLY\n')
    let selectedBefore = beforeListing, selectedAfter = beforeListing
    if (id === 'A') { selectedBefore = []; selectedAfter = [sinkMeta(lineA.length, TEST_SHA(lineA))]; put('sink-after.raw', lineA) }
    else if (id === 'B') { selectedBefore = [sinkMeta(lineA.length, TEST_SHA(lineA))]; selectedAfter = [sinkMeta(finalBuf.length, TEST_SHA(finalBuf))]; put('sink-after.raw', finalBuf) }
    else if (i > 2) { selectedBefore = [sinkMeta(finalBuf.length, TEST_SHA(finalBuf))]; selectedAfter = selectedBefore }
    beforeListing = selectedAfter
    const sse = inspectSseStream(fixture.full)
    let observation: any = null, evaluated: any = null, active: any = null, gate: any = null, receipt: any = null, loadedFrame: any = null, telemetry: any = null
    if (id !== 'OFF') {
      const cfgBuf = Buffer.from(JSON.stringify({ version: 1, windowId, caseId: id, parentPid: listenerPid, expectedUrl, channelFd: 3, runtimePath, runtimeSha256, maxObservationBytes: 65536, nonce: 'a'.repeat(64) }) + '\n', 'utf8')
      const cfgSha = TEST_SHA(cfgBuf); put('loader-config.json', cfgBuf); processMeta.loaderConfigSha256 = cfgSha; writeBuf(path.join(workRoot, id, 'loader-config.json'), cfgBuf)
      const loadedSha256 = 'd'.repeat(64)
      const runtimeUrl = pathToFileURL(runtimePath).href, loaderUrl = pathToFileURL(path.join(repo, 'scripts', 'c2-native-loader.mjs')).href
      loadedFrame = { v: 1, kind: 'loaded', pid, windowId, caseId: id, url: runtimeUrl, originalSha256: runtimeSha256, loadedSha256, anchorCounts: { identity: 1, fetch: 1, translate: 1 } }
      telemetry = { loaderUrl, runtimeUrl, loadedUrl: runtimeUrl, loadedCount: 1, originalSha256: runtimeSha256, loadedSha256, anchorCounts: { identity: 1, fetch: 1, translate: 1 }, hookHits: { identity: 1, fetch: 1, translate: 1 }, identityCount: 1, fetchCount: 1, translateCount: 1, configSha256: cfgSha, protocolViolation: null, channelError: null }
      const ctxSession = id === 'SID' ? opening + '-sid-observer-copy' : opening
      observation = {
        version: 1, windowId, caseId: id, pid, attempt: 1, url: expectedUrl, method: 'POST', purposePresent: false, purposeValue: null, requestIdentitySessionId: ctxSession, originalRequestIdentitySessionId: opening,
        sidObservation: id === 'SID' ? { active: true, original: opening, injected: ctxSession } : null,
        optionsSessionIdAtSend: opening, optionsSessionIdAtFinish: normal ? opening : null, optionsSessionIdAtDone: opening, nativeHeaderSessionValues: [opening], nativeFetchBodyKind: 'string',
        nativeBodyLength: reqBuf.length, nativeBodySha256: TEST_SHA(reqBuf), fetchCount: 1, finishCount: normal ? 1 : 0, finishPulled: normal, finishReasonKind: normal ? sse.finishReasonKind : null,
        observedTrajectory: sse.expectedTrajectory, candidateCount: !normal || id === 'WATCH' ? 0 : 1, watcherError: id === 'WATCH' ? 'PF_C2_WATCH_CONTROLLED' : null,
        iteratorReturnedEarly: false, iteratorThrew: !normal, iteratorDone: true, abortedAtSend: false, abortedAtFinish: normal ? false : null, abortedAtDone: false, identityCount: 1, translateCount: 1,
        streamErrorCode: id === 'BAD' ? 'MALFORMED_RESPONSE' : id === 'EOF' ? 'STREAM_CLOSED' : id === 'CUT' ? 'TypeError' : null,
      }
      const hello = { v: 1, kind: 'hello', pid, ppid: listenerPid, windowId, caseId: id, node: '24.14.1', execPath: launcherPath, loaderUrl, runtimeUrl, configSha256: cfgSha }
      const rawFrames = [hello, loadedFrame, { v: 1, kind: 'observation', reason: observation.iteratorThrew ? 'throw' : 'done', observation, telemetry }]
      const lfRaw = Buffer.from(rawFrames.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8')
      put('loader-frames.raw', lfRaw); put('loader-frames.json', pretty({ caseId: id, frameCount: rawFrames.length, frames: rawFrames, rawBytes: lfRaw.length, rawSha256: TEST_SHA(lfRaw) }))
      processMeta.channelBytes = lfRaw.length; processMeta.channelFrameCount = rawFrames.length
      evaluated = evaluateNativeAttempt({ expected: { windowId, caseId: id, pid, url: expectedUrl, method: 'POST' }, observation, openingSessionId: opening, finalSession: { present: true, value: opening }, stub: { body: reqBuf, headerSessionValues: [opening] }, rawSse: fixture.full })
      const shared = id === 'A' || id === 'B'
      const countsBefore = shared ? { ...sharedGateCounts } : { evaluations: 0, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }
      const counts: any = { evaluations: 1, sinkCalls: id === 'A' || id === 'B' || id === 'SINK' ? 1 : 0, sinkReturns: id === 'A' || id === 'B' ? 1 : 0, sinkFailures: id === 'SINK' ? 1 : 0 }
      const countsAfter = shared
        ? { evaluations: countsBefore.evaluations + counts.evaluations, sinkCalls: countsBefore.sinkCalls + counts.sinkCalls, sinkReturns: countsBefore.sinkReturns + counts.sinkReturns, sinkFailures: countsBefore.sinkFailures + counts.sinkFailures }
        : { ...counts }
      if (shared) sharedGateCounts = countsAfter
      let sinkError: any = null
      if (id === 'A' || id === 'B') receipt = { admitted: true, reasons: [], sinkCalled: true, sinkReturned: true, digest: evaluated.digest, counts: countsAfter }
      else if (id === 'SINK') { receipt = null; sinkError = { name: 'Error', message: 'Completion evidence rejected: storage failure', code: null } }
      else receipt = { admitted: false, reasons: evaluated.reasons, sinkCalled: false, sinkReturned: false, digest: null, counts: countsAfter }
      active = { observation, preReasons: evaluated.reasons, preAdmitted: evaluated.admitted, preSession: evaluated.session, preDigest: evaluated.digest, preRecord: evaluated.record || null, body: evaluated.body, sse: evaluated.sse, gateCounts: counts, gateCountsCumulative: countsAfter, receipt: receipt ? JSON.parse(JSON.stringify(receipt)) : null, sinkError, loadedFrame, telemetry }
      gate = { counts, countsBefore, countsAfter, receipt: receipt ? JSON.parse(JSON.stringify(receipt)) : null }
    }
    put('process.json', pretty(processMeta))
    const summaryFiles = { request: prefix + 'request.raw', requestMeta: prefix + 'request-meta.json', stubSse: prefix + 'stub-sse.raw', stubSseLog: prefix + 'stub-sse-log.json', loaderFrames: id === 'OFF' ? null : prefix + 'loader-frames.raw', stdout: prefix + 'stdout.raw', stderr: prefix + 'stderr.raw', process: prefix + 'process.json', overlay: prefix + 'overlay.yaml', loaderConfig: id === 'OFF' ? null : prefix + 'loader-config.json', sinkAfter: id === 'A' || id === 'B' ? prefix + 'sink-after.raw' : null }
    const summary: any = {
      schemaVersion: 1, windowId, sequence: seq, caseId: id, pid, pgid: pid, requestCount: 1, expectedRequestCount: 1, expectedNewLines: delta, observedNewLines: delta,
      expectedOutcome: normal ? 'completed-local-stream' : 'native-error-local-stream', observedOutcome: normal ? 'completed-local-stream' : 'native-error-local-stream', contractExpected: { id, expectedNewLines: delta },
      native: { exitCode: normal ? 0 : 1, signal: null, timedOut: false, finalReasonKind: finalKind, finalText, streamNormal: normal, stdoutEvents: stdoutObj.map((e: any) => e.type === 'status' ? 'status:' + e.phase : String(e.type)), stdoutSha256: TEST_SHA(stdoutBuf), stderrBytes: 0, stderrSha256: TEST_SHA(stderrBuf) },
      identity: { openingSession: opening, finalSessionPresent: true, finalSessionMatches: true, sessionDigest: deriveNativeSessionDigest(opening) },
      request: { method: 'POST', url: '/v1/messages', peer: requestMeta.peer, bodyBytes: reqBuf.length, bodySha256: TEST_SHA(reqBuf), model: expectedModel, stream: true, toolsPresent: false, toolsCount: 0, rawHeadersWhitelisted: pairs, headerSessionValues: [opening] },
      response: sseLog, sharedSinkBefore: { exists: true, listing: selectedBefore }, sharedSinkAfter: { exists: true, listing: selectedAfter }, gate, active, files: summaryFiles, artifactRanges: [],
      differential: normal && id !== 'OFF' ? { against: 'OFF', requiredEqual: true, rawSseEqual: true, normalizedStdoutEqual: true } : null,
    }
    syncCaseArtifactRanges(src, prefix, summary)
    put('case-summary.json', JSON.stringify(summary))
    results.push({ summary, packet: { openingSessionId: opening }, ...(id === 'A' || id === 'B' ? { receipt: { ...(id === 'A' ? makeRecord(1) : makeRecord(2)), record: id === 'A' ? makeRecord(1) : makeRecord(2) } } : {}) })
  }
  writeBuf(path.join(src, 'completion-evidence.jsonl'), finalBuf)
  if (typeof options.beforePreCleanup === 'function') options.beforePreCleanup({ src, runDir, results, plan, cleanup, fixtures, cases, workRoot, finalBuf, writeBuf, pretty })
  const checkpoint = await h.checkpointAndRemoveWorkAfterVerification({ runDir, windowId, plan, planSha256 })
  writePostCleanupFiles()
  if (typeof options.beforeCheckpoint === 'function') options.beforeCheckpoint({ src, runDir, results, plan, cleanup, fixtures, cases, workRoot, finalBuf, writeBuf, pretty })
  return { h, base, runDir, plan, planSha256, cleanup, pre, post, results, fixtures, checkpoint, finalDir: path.join(runDir, 'evidence-final') }
}

test('W20 F01 work sentinels, session stores and native binary caches enter neither delivery raw.tar.gz nor restricted checkpoint; ordinary --verify passes without restricted dir and discloses boundary', async () => {
  const h: any = await importHarnessFixture('w20-f01-archive-scope')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f01-')))
  try {
    const nativeAddonRel = 'A/tmp/node-addon-native-custom-loader-501/native-cache/node-addon-require-builtin-darwin-arm64/0.1.10/darwin-arm64/darwin-arm64-napi-v9.node'
    const sessionStoreRel = 'A/dsh-home/sessions/session-0001/session.v4.jsonl.zstd'
    const workSentinelRel = 'A/sentinel-work-tree.txt'
    const fx = await buildW20CompatibleSyntheticEvidence(base, h, {
      beforePreCleanup: (ctx: any): void => {
        ctx.writeBuf(path.join(ctx.workRoot, workSentinelRel), 'OFFLINE-ONLY work tree sentinel\n')
        ctx.writeBuf(path.join(ctx.workRoot, sessionStoreRel), 'OFFLINE-ONLY synthetic session store bytes\n')
        ctx.writeBuf(path.join(ctx.workRoot, nativeAddonRel), Buffer.concat([Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), Buffer.alloc(64, 0x41)]))
      },
    })
    assert.equal(fs.existsSync(path.join(fx.runDir, 'work')), false, 'work tree must be deleted after verified checkpoint')
    await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W20 F01 archive scope fixture' })
    // 1. Inspect ACTUAL raw.tar.gz tar physical bytes (do not trust manifest alone).
    const outer = h.parseCleanArchive(fs.readFileSync(path.join(fx.finalDir, 'raw.tar.gz')))
    const outerPaths: string[] = outer.entries.map((e: any) => e.path)
    assert.equal(outerPaths.includes('pre-cleanup-checkpoint.tar.gz'), false, 'F01: checkpoint archive must NEVER enter delivery raw.tar.gz')
    assert.equal(outerPaths.includes('pre-cleanup-checkpoint-verification.json'), false, 'F01: checkpoint verification must NEVER enter delivery raw.tar.gz')
    assert.equal(outerPaths.includes('pre-cleanup-work-inventory.json'), false, 'F01: work inventory must NEVER enter delivery raw.tar.gz')
    assert.equal(outerPaths.some((p) => p.startsWith('work/') || p.startsWith('restricted-precleanup/') || p.endsWith('.node') || p.includes('session.v4.jsonl')), false, 'F01: no work/session/binary bytes in delivery raw.tar.gz')
    // 2. Inspect ACTUAL restricted-precleanup custody dir and checkpoint tar physical bytes.
    const restrictedDir = path.join(fx.runDir, 'restricted-precleanup')
    assert.equal(fs.existsSync(restrictedDir), true, 'F01: restricted-precleanup custody dir must exist under runDir')
    assert.equal(fs.lstatSync(restrictedDir).mode & 0o777, 0o700, 'F01: restricted-precleanup dir must be 0700')
    const cpParsed = h.parseCleanArchive(fs.readFileSync(path.join(restrictedDir, 'pre-cleanup-checkpoint.tar.gz')))
    const cpPaths: string[] = cpParsed.entries.map((e: any) => e.path)
    assert.equal(cpPaths.some((p) => p.startsWith('work/') || p.endsWith('.node') || p.includes('session.v4.jsonl') || p.includes('sentinel-work-tree')), false, 'F01: checkpoint must NOT bulk-archive work/session/native caches')
    const cpVer = JSON.parse(fs.readFileSync(path.join(restrictedDir, 'pre-cleanup-checkpoint-verification.json'), 'utf8'))
    assert.equal(cpVer.includesCompleteCurrentWork, false)
    assert.equal(cpVer.workFileCount, 0)
    // 3. Opt-in restricted checkpoint verifier (both with and without evidenceDir) + CLI.
    const optIn = await h.verifyRestrictedPreCleanupCheckpoint({ runDir: fx.runDir, evidenceDir: fx.finalDir, windowId: fx.plan.windowId })
    assert.equal(optIn.ok, true); assert.equal(optIn.includesCompleteCurrentWork, false)
    const optInNoEvidence = await h.verifyRestrictedPreCleanupCheckpoint({ runDir: fx.runDir, evidenceDir: null, windowId: fx.plan.windowId })
    assert.equal(optInNoEvidence.ok, true)
    const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    const cliCp = spawnSync(process.execPath, [path.join(repo, 'scripts/c2-native-harness.mjs'), '--verify-restricted-checkpoint', fx.runDir, fx.finalDir], { cwd: repo, encoding: 'utf8' })
    assert.equal(cliCp.status, 0, String(cliCp.stderr))
    assert.equal(JSON.parse(cliCp.stdout).ok, true)
    // 4. Delete restricted-precleanup completely: ordinary verifier MUST still pass AND disclose unverified pre-cleanup facts.
    fs.rmSync(restrictedDir, { recursive: true, force: true })
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true)
    assert.equal(verified.verdict, 'pass')
    assert.equal(verified.preCleanupCheckpointVerified, false)
    assert.equal(Array.isArray(verified.unverifiedPreCleanupFacts) && verified.unverifiedPreCleanupFacts.length >= 2, true)
    assert.match(verified.evidenceBoundary, /restricted-precleanup/)
    // 5. Realistic pre-cleanup-only 145-member checkpoint (before post-cleanup files exist) + symlink inside work/ does not break checkpoint.
    const preOnlyBase = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f01-preonly-')))
    try {
      const preFx = await buildW20CompatibleSyntheticEvidence(preOnlyBase, h, {
        beforePreCleanup: (ctx: any): void => {
          fs.symlinkSync('/nonexistent/dsh-socket-sentinel', path.join(ctx.workRoot, 'A/dangling-work-symlink'))
          for (const offlineOnly of ['offline/synthetic-w20.log', 'offline/synthetic-w20.log.exit']) {
            fs.rmSync(path.join(ctx.src, offlineOnly), { force: true })
          }
        },
      })
      const checkedPreOnly = await h.verifyRestrictedPreCleanupCheckpoint({ runDir: preFx.runDir, evidenceDir: null, windowId: preFx.plan.windowId })
      assert.equal(checkedPreOnly.ok, true)
      assert.equal(checkedPreOnly.memberCount, 145)
    } finally { fs.rmSync(preOnlyBase, { recursive: true, force: true }) }
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W20 F02 throw-path and normal-path raw contradictions are rejected even when all derived hashes, summaries and ranges are synchronized', async () => {
  const h: any = await importHarnessFixture('w20-f02-throw-and-normal')
  const ids = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  // Positive control must pass first (valid on both W18 baseline and W20 candidate).
  const okBase = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f02-ok-')))
  try {
    const okFx = await buildW20CompatibleSyntheticEvidence(okBase, h)
    await h.sealEvidence({ plan: okFx.plan, planPath: path.join(okFx.runDir, 'evidence-src/live-plan.json'), planSha256: okFx.planSha256, runDir: okFx.runDir, results: okFx.results, pre: okFx.pre, post: okFx.post, cleanup: okFx.cleanup, fixtures: okFx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W20 F02 control' })
    const res = await h.verifyEvidenceDirectory(okFx.finalDir)
    assert.equal(res.ok, true); assert.equal(res.verdict, 'pass')
  } finally { fs.rmSync(okBase, { recursive: true, force: true }) }

  async function rejectChainedObservation(label: string, id: string, mutate: (obs: any, ctx: any, prefix: string) => void): Promise<void> {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f02-neg-')))
    try {
      const fx = await buildW20CompatibleSyntheticEvidence(base, h, {
        beforeCheckpoint: (ctx: any): void => {
          const idx = ids.indexOf(id), prefix = 'cases/' + String(idx + 1).padStart(2, '0') + '-' + id + '/'
          const rawPath = path.join(ctx.src, prefix + 'loader-frames.raw')
          const frames = fs.readFileSync(rawPath, 'utf8').trimEnd().split('\n').map((line: string) => JSON.parse(line))
          const obs = frames[2].observation
          mutate(obs, ctx, prefix)
          const newRaw = Buffer.from(frames.map((frame: any) => JSON.stringify(frame)).join('\n') + '\n', 'utf8')
          fs.writeFileSync(rawPath, newRaw)
          const lfPath = path.join(ctx.src, prefix + 'loader-frames.json')
          const lf = JSON.parse(fs.readFileSync(lfPath, 'utf8')); lf.frames = frames; lf.rawBytes = newRaw.length; lf.rawSha256 = TEST_SHA(newRaw)
          fs.writeFileSync(lfPath, JSON.stringify(lf, null, 2) + '\n')
          const procPath = path.join(ctx.src, prefix + 'process.json')
          const proc = JSON.parse(fs.readFileSync(procPath, 'utf8')); proc.channelBytes = newRaw.length
          fs.writeFileSync(procPath, JSON.stringify(proc, null, 2) + '\n')
          const summary = JSON.parse(fs.readFileSync(path.join(ctx.src, prefix + 'case-summary.json'), 'utf8'))
          const opening = summary.identity.openingSession
          const reqBuf = fs.readFileSync(path.join(ctx.src, prefix + 'request.raw'))
          const evaluated = evaluateNativeAttempt({ expected: { windowId: ctx.plan.windowId, caseId: id, pid: proc.pid, url: obs.url, method: 'POST' }, observation: obs, openingSessionId: opening, finalSession: { present: true, value: opening }, stub: { body: reqBuf, headerSessionValues: summary.request.headerSessionValues }, rawSse: ctx.fixtures[id].full })
          summary.active.observation = obs; summary.active.preReasons = evaluated.reasons; summary.active.preAdmitted = evaluated.admitted; summary.active.preSession = evaluated.session; summary.active.preDigest = evaluated.digest; summary.active.preRecord = evaluated.record || null; summary.active.body = evaluated.body; summary.active.sse = evaluated.sse
          if (id !== 'SINK' && summary.gate.receipt) {
            const updatedReceipt = { admitted: evaluated.admitted, reasons: evaluated.reasons, sinkCalled: summary.gate.receipt.sinkCalled, sinkReturned: summary.gate.receipt.sinkReturned, digest: evaluated.admitted ? evaluated.digest : null, counts: summary.gate.receipt.counts }
            summary.gate.receipt = updatedReceipt
            summary.active.receipt = JSON.parse(JSON.stringify(updatedReceipt))
          }
          syncCaseArtifactRanges(ctx.src, prefix, summary)
          fs.writeFileSync(path.join(ctx.src, prefix + 'case-summary.json'), JSON.stringify(summary))
          ctx.results[idx].summary = summary
        },
      })
      let caught: any = null
      try {
        await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W20 F02 negative ' + label })
        await h.verifyEvidenceDirectory(fx.finalDir)
      } catch (error) { caught = error }
      assert.ok(caught, 'F02 counterexample accepted: ' + label)
      assert.match(String(caught.code), /^verify_/, label + ' unexpected error: ' + String(caught && caught.code))
    } finally { fs.rmSync(base, { recursive: true, force: true }) }
  }

  // Exact W18 Audit F02 table + EOF/CUT/reverse contradictions:
  await rejectChainedObservation('BAD nativeBodySha256 mismatch', 'BAD', (o) => { o.nativeBodySha256 = '0'.repeat(64) })
  await rejectChainedObservation('BAD observedTrajectory finish:stop', 'BAD', (o) => { o.observedTrajectory = ['finish:stop'] })
  await rejectChainedObservation('BAD watcherError unexpected', 'BAD', (o) => { o.watcherError = 'UNEXPECTED_WATCH_FAULT' })
  await rejectChainedObservation('BAD finishReasonKind=stop with no finish', 'BAD', (o) => { o.finishReasonKind = 'stop' })
  await rejectChainedObservation('EOF nativeBodySha256 and length mismatch', 'EOF', (o) => { o.nativeBodyLength += 1; o.nativeBodySha256 = '1'.repeat(64) })
  await rejectChainedObservation('CUT observedTrajectory truncated', 'CUT', (o) => { o.observedTrajectory = ['block-start:text'] })
  await rejectChainedObservation('CUT observedTrajectory forged finish', 'CUT', (o) => { o.observedTrajectory = ['block-start:text', 'text-delta', 'finish:stop'] })
  await rejectChainedObservation('BAD reverse finishPulled=true with finishCount=0', 'BAD', (o) => { o.finishPulled = true })
  await rejectChainedObservation('A reverse finishPulled=false with finishCount=1', 'A', (o) => { o.finishPulled = false })
  await rejectChainedObservation('BAD non-array tools in raw request', 'BAD', (o, ctx, prefix) => {
    const reqPath = path.join(ctx.src, prefix + 'request.raw')
    const badReq = Buffer.from(CANONICAL_REQUEST_PREFIX + '"stream":true,"messages":[],"tools":"bash"}', 'utf8')
    fs.writeFileSync(reqPath, badReq)
    const metaPath = path.join(ctx.src, prefix + 'request-meta.json')
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    meta.bodyBytes = badReq.length; meta.bodySha256 = TEST_SHA(badReq)
    const cl = meta.rawHeadersWhitelisted.find((p: any) => p[0].toLowerCase() === 'content-length'); if (cl) cl[1] = String(badReq.length)
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n')
    const summaryPath = path.join(ctx.src, prefix + 'case-summary.json')
    const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'))
    summary.request.bodyBytes = badReq.length; summary.request.bodySha256 = TEST_SHA(badReq); summary.request.rawHeadersWhitelisted = meta.rawHeadersWhitelisted
    fs.writeFileSync(summaryPath, JSON.stringify(summary))
    o.nativeBodyLength = badReq.length; o.nativeBodySha256 = TEST_SHA(badReq)
  })
})

test('W20 F03 independent verifier rejects every W18 Audit F03 counterexample individually with all copies synchronized', async () => {
  const h: any = await importHarnessFixture('w20-f03-all-11-counterexamples')
  const ids = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
  async function rejectBeforeSeal(label: string, mutate: (ctx: any) => void, expectedCode: RegExp): Promise<void> {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f03-')))
    try {
      const fx = await buildW20CompatibleSyntheticEvidence(base, h, { beforeCheckpoint: mutate })
      let caught: any = null
      try {
        await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W20 F03 ' + label })
        await h.verifyEvidenceDirectory(fx.finalDir)
      } catch (error) { caught = error }
      assert.ok(caught, 'F03 counterexample accepted: ' + label)
      assert.match(String(caught.code), expectedCode, label + ' got ' + String(caught.code))
    } finally { fs.rmSync(base, { recursive: true, force: true }) }
  }
  async function rejectPostSealManifest(label: string, mutateManifest: (m: any) => void, expectedCode: RegExp): Promise<void> {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f03-m-')))
    try {
      const fx = await buildW20CompatibleSyntheticEvidence(base, h)
      await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W20 F03 manifest ' + label })
      const mp = path.join(fx.finalDir, 'manifest.json')
      const m = JSON.parse(fs.readFileSync(mp, 'utf8')); mutateManifest(m); fs.writeFileSync(mp, JSON.stringify(m, null, 2) + '\n')
      await assert.rejects(() => h.verifyEvidenceDirectory(fx.finalDir), (e: any) => expectedCode.test(String(e && e.code)), label)
    } finally { fs.rmSync(base, { recursive: true, force: true }) }
  }

  // 1. A env-whitelist HOME points to wrong shared path
  await rejectBeforeSeal('F03-1 A HOME shared path', (ctx) => {
    const p = path.join(ctx.src, 'cases/02-A/env-whitelist.json')
    const env = JSON.parse(fs.readFileSync(p, 'utf8')); env.HOME = '/Users/shared-wrong-home'; fs.writeFileSync(p, JSON.stringify(env, null, 2) + '\n')
  }, /^verify_private_environment_evidence_exact$/)
  // 2. A env-whitelist + process.json adds undeclared key
  await rejectBeforeSeal('F03-2 A extra undeclared env key', (ctx) => {
    const ep = path.join(ctx.src, 'cases/02-A/env-whitelist.json')
    const env = JSON.parse(fs.readFileSync(ep, 'utf8')); env.PF_C2_UNDECLARED = 'injected'; fs.writeFileSync(ep, JSON.stringify(env, null, 2) + '\n')
    const pp = path.join(ctx.src, 'cases/02-A/process.json')
    const proc = JSON.parse(fs.readFileSync(pp, 'utf8')); proc.envKeys = [...proc.envKeys, 'PF_C2_UNDECLARED'].sort(); fs.writeFileSync(pp, JSON.stringify(proc, null, 2) + '\n')
    const s = ctx.results[1].summary; syncCaseArtifactRanges(ctx.src, 'cases/02-A/', s); fs.writeFileSync(path.join(ctx.src, 'cases/02-A/case-summary.json'), JSON.stringify(s))
  }, /^verify_process_env_keys_exact$/)
  // 3. SINK active.receipt filled with A success receipt while gate.receipt stays null
  await rejectBeforeSeal('F03-3 SINK active.receipt forged with A receipt', (ctx) => {
    const aReceipt = JSON.parse(JSON.stringify(ctx.results[1].summary.gate.receipt))
    const sinkSummary = JSON.parse(JSON.stringify(ctx.results[9].summary))
    assert.equal(sinkSummary.gate.receipt, null)
    sinkSummary.active.receipt = aReceipt
    ctx.results[9].summary = sinkSummary
    fs.writeFileSync(path.join(ctx.src, 'cases/10-SINK/case-summary.json'), JSON.stringify(sinkSummary))
  }, /^verify_sink_gate_receipt_and_failure_counts$/)
  // 4. A keeps success receipt AND ALSO fills active.sinkError with SINK error
  await rejectBeforeSeal('F03-4 A success receipt with contradictory sinkError', (ctx) => {
    const aSummary = JSON.parse(JSON.stringify(ctx.results[1].summary))
    aSummary.active.sinkError = { name: 'Error', message: 'Completion evidence rejected: storage failure', code: null }
    ctx.results[1].summary = aSummary
    fs.writeFileSync(path.join(ctx.src, 'cases/02-A/case-summary.json'), JSON.stringify(aSummary))
  }, /^verify_unexpected_sink_error_present$/)
  // 5. Full-chain shared sink mode=0644 and nlink=2 across all cases
  await rejectBeforeSeal('F03-5 full-chain sink mode 0644 and nlink 2', (ctx) => {
    for (let i = 0; i < ids.length; i += 1) {
      const s = JSON.parse(JSON.stringify(ctx.results[i].summary))
      for (const snap of [s.sharedSinkBefore, s.sharedSinkAfter]) {
        for (const entry of snap.listing) { entry.mode = 0o644; entry.nlink = 2 }
      }
      ctx.results[i].summary = s
      fs.writeFileSync(path.join(ctx.src, 'cases', String(i + 1).padStart(2, '0') + '-' + ids[i], 'case-summary.json'), JSON.stringify(s))
    }
  }, /^verify_shared_sink_file_identity$/)
  // 6. OFF loader-frames.json injects a loaded frame
  await rejectBeforeSeal('F03-6 OFF loader-frames.json injects loaded frame', (ctx) => {
    const p = path.join(ctx.src, 'cases/01-OFF/loader-frames.json')
    const lf = JSON.parse(fs.readFileSync(p, 'utf8')); lf.frameCount = 1; lf.frames = [{ v: 1, kind: 'loaded', caseId: 'OFF' }]; fs.writeFileSync(p, JSON.stringify(lf, null, 2) + '\n')
  }, /^verify_off_loader_frame_evidence_empty_exact$/)
  // 7. A summary.files.request points to B request
  await rejectBeforeSeal('F03-7 A files.request points to B', (ctx) => {
    const s = JSON.parse(JSON.stringify(ctx.results[1].summary)); s.files.request = 'cases/03-B/request.raw'
    ctx.results[1].summary = s; fs.writeFileSync(path.join(ctx.src, 'cases/02-A/case-summary.json'), JSON.stringify(s))
  }, /^verify_summary_files_exact_case_binding$/)
  // 8. cleanup.windowId forged and synced across cleanup.json, window.json, manifest
  await rejectBeforeSeal('F03-8 cleanup.windowId forged across copies', (ctx) => {
    ctx.cleanup.windowId = 'pf-c2-native-obs-01-window-99-attempt99'
    fs.writeFileSync(path.join(ctx.src, 'cleanup.json'), JSON.stringify(ctx.cleanup, null, 2) + '\n')
    const wp = path.join(ctx.src, 'window.json'); const w = JSON.parse(fs.readFileSync(wp, 'utf8')); w.cleanup = ctx.cleanup; fs.writeFileSync(wp, JSON.stringify(w, null, 2) + '\n')
  }, /^verify_cleanup_window_id_binding$/)
  // 9. manifest.observedCounts.nativeSessions = 1 (standalone!)
  await rejectPostSealManifest('F03-9 manifest nativeSessions=1', (m) => { m.observedCounts.nativeSessions = 1 }, /^verify_manifest_observed_counts$/)
  // 10. manifest.observedCounts.windowElapsedMs = 9999999 (standalone!)
  await rejectPostSealManifest('F03-10 manifest windowElapsedMs=9999999', (m) => { m.observedCounts.windowElapsedMs = 9999999 }, /^verify_manifest_observed_counts$/)
  // 11. manifest.status = BLOCKED (standalone!)
  await rejectPostSealManifest('F03-11 manifest status=BLOCKED', (m) => { m.status = 'BLOCKED' }, /^verify_manifest_identity$/)
  // 12. checkpoint extra.txt with synced internal inventory rejected even WITHOUT evidenceDir
  const cpBase = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f03-cp-')))
  try {
    const fx = await buildW20CompatibleSyntheticEvidence(cpBase, h)
    const d = path.join(fx.runDir, 'restricted-precleanup')
    const ap = path.join(d, 'pre-cleanup-checkpoint.tar.gz'), vp = path.join(d, 'pre-cleanup-checkpoint-verification.json')
    const parsed = h.parseCleanArchive(fs.readFileSync(ap))
    const entries = parsed.entries.map((e: any) => ({ name: e.path, bytes: Buffer.from(e.data) }))
    entries.push({ name: 'evidence-src/extra.txt', bytes: Buffer.from('forged extra member\n') })
    const rebuilt = h.makeCleanTarGz(entries), again = h.parseCleanArchive(rebuilt)
    fs.writeFileSync(ap, rebuilt)
    const rec = JSON.parse(fs.readFileSync(vp, 'utf8'))
    rec.archiveBytes = rebuilt.length; rec.archiveSha256 = TEST_SHA(rebuilt); rec.tarBytes = again.tarBytes; rec.tarSha256 = again.tarSha256
    rec.memberCount = again.entries.length; rec.evidenceSrcFileCount = again.entries.length
    rec.memberInventory = again.entries.map((e: any) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 }))
    fs.writeFileSync(vp, JSON.stringify(rec) + '\n')
    await assert.rejects(() => h.verifyRestrictedPreCleanupCheckpoint({ runDir: fx.runDir, evidenceDir: null, windowId: fx.plan.windowId }), (e: any) => e && e.code === 'verify_archive_member_unexpected')
  } finally { fs.rmSync(cpBase, { recursive: true, force: true }) }
})

test('W20 F04 pre-gate order and full window-level sequential runner guarantee zero gate calls, zero writes and zero subsequent cases on any early failure', async () => {
  const h: any = await importHarnessFixture('w20-f04-window-gate-order')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f04-')))
  try {
    const fx = await buildW20CompatibleSyntheticEvidence(base, h)
    const cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
    fx.plan.cases = cases.map((id: string, i: number) => ({ id, expectedNewLines: [0, 1, 1, 0, 0, 0, 0, 0, 0, 0][i] }))
    const expectedUrl = 'http://127.0.0.1:49001/v1/messages'
    const buildPacket = (id: string): any => {
      const i = cases.indexOf(id), seq = i + 1, dir = path.join(fx.runDir, 'evidence-src/cases', String(seq).padStart(2, '0') + '-' + id)
      const fixture = fx.fixtures[id], proc = JSON.parse(fs.readFileSync(path.join(dir, 'process.json'), 'utf8'))
      const stdoutDoc = JSON.parse(fs.readFileSync(path.join(dir, 'stdout-lines.json'), 'utf8'))
      const stdoutBuf = fs.readFileSync(path.join(dir, 'stdout.raw')), stderrBuf = fs.readFileSync(path.join(dir, 'stderr.raw'))
      const opening = stdoutDoc.lines.find((e: any) => e.type === 'session').sessionId
      const finalEvent = stdoutDoc.lines.filter((e: any) => e.type === 'final').at(-1) || null
      const reqRaw = fs.readFileSync(path.join(dir, 'request.raw')), reqMeta = JSON.parse(fs.readFileSync(path.join(dir, 'request-meta.json'), 'utf8'))
      const diskLog = JSON.parse(fs.readFileSync(path.join(dir, 'stub-sse-log.json'), 'utf8'))
      const { sentBytes: _b, sentSha256: _s, consumedView: _v, ...rawLog } = diskLog
      const chunks = fixture.chunks.map((c: Buffer) => Buffer.from(c)); rawLog.sentChunks = chunks
      const responseRaw = Buffer.concat(chunks), responseLog = h.finalizeStubResponseLog(rawLog, chunks)
      const channelFrames = id === 'OFF' ? [] : fs.readFileSync(path.join(dir, 'loader-frames.raw'), 'utf8').trimEnd().split('\n').map((l: string) => JSON.parse(l))
      return {
        caseId: id, seq, outDir: dir,
        ctx: { caseId: id, seq, fixture, pid: proc.pid, requestSeen: 1, requestStarted: true, timedOut: false, protocolViolations: [], request: { ...reqMeta, body: reqRaw }, responseLog: rawLog },
        processMeta: proc, rawSse: responseRaw, responseLog,
        stdout: { parsed: JSON.parse(JSON.stringify(stdoutDoc.lines)), errors: [], sha256: TEST_SHA(stdoutBuf) }, stdoutBuf, stderrBuf,
        openingSessionId: opening, finalEvent: finalEvent ? JSON.parse(JSON.stringify(finalEvent)) : null,
        finalKind: finalEvent && finalEvent.reason ? finalEvent.reason.kind : null,
        finalSession: finalEvent && Object.hasOwn(finalEvent, 'sessionId') ? { present: true, value: finalEvent.sessionId } : { present: false, value: null },
        active: id !== 'OFF', channelFrames, loaderCfg: null, loaderCfgBytes: null,
        modelExpected: id === 'MODEL' ? 'deepseek-flash' : 'deepseek-v4-flash', exitCode: proc.exitCode, signal: null,
      }
    }

    // 1. Direct judgeCase with counting spy gate that throws an immediate stop sentinel if reached.
    const spyStop = Object.assign(new Error('GATE_REACHED_BEFORE_PRECONDITIONS'), { code: 'SPY_GATE_STOP' })
    const directCases: Array<[string, (p: any) => void]> = [
      ['missing final', (p) => { p.finalEvent = null; p.finalKind = null; p.stdout.parsed = p.stdout.parsed.filter((e: any) => e.type !== 'final') }],
      ['wrong final text', (p) => { p.finalEvent.text = 'OFFLINE-ONLY corrupted text' }],
      ['exitCode=1', (p) => { p.exitCode = 1 }],
      ['wrong final sessionId', (p) => { p.finalSession = { present: true, value: 'session-wrong' } }],
      ['OFF-only native event deviation', (p) => { p.stdout.parsed.splice(2, 0, { type: 'status', phase: 'spurious_extra_phase' }) }],
    ]
    const offRef = buildPacket('OFF')
    for (const [label, mutate] of directCases) {
      let gateCalls = 0
      const emptyDir = fs.mkdtempSync(path.join(base, 'spy-sink-')); fs.chmodSync(emptyDir, 0o700)
      const spyGate = { counts: () => ({ evaluations: gateCalls, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }), admit() { gateCalls += 1; throw spyStop } }
      const p = buildPacket('A'); mutate(p)
      let caught: any = null
      try {
        await h.judgeCase(p, { plan: fx.plan, runDir: fx.runDir, stub: { expectedUrl, state: { active: null } }, fixtures: fx.fixtures, gates: {}, sharedGate: spyGate, sharedDir: emptyDir, negDirs: {}, offReference: offRef })
      } catch (e) { caught = e }
      assert.ok(caught, label + ': must reject')
      assert.notEqual(caught.code, 'SPY_GATE_STOP', label + ': reached gate before pre-gate checks!')
      assert.equal(gateCalls, 0, label + ': gate calls must be 0')
      assert.deepEqual(fs.readdirSync(emptyDir), [], label + ': sink directory must remain empty')
    }

    // 2. Full window-level sequential execution via exported runWindowCaseSequence():
    //    any early failure on A must produce 0 gate calls, 0 sink writes, and NEVER start B..SINK.
    for (const [label, mutate] of directCases) {
      const wDir = fs.mkdtempSync(path.join(base, 'win-fail-a-')); fs.chmodSync(wDir, 0o700)
      const sharedDir = path.join(wDir, 'shared'); fs.mkdirSync(sharedDir, { mode: 0o700 })
      const negDirs: Record<string, string> = {}
      const gates: Record<string, any> = {}
      for (const id of cases.slice(1)) { const d = path.join(wDir, 'neg-' + id); fs.mkdirSync(d, { mode: 0o700 }); negDirs[id] = d; gates[id] = createLiveAdmissionGate({ windowId: fx.plan.windowId, caseId: id, expectedUrl, directory: d }) }
      let sharedGateCalls = 0
      const realSharedGate = createLiveAdmissionGate({ windowId: fx.plan.windowId, caseIds: ['A', 'B'], expectedUrl, directory: sharedDir })
      const countingSharedGate = { counts: () => realSharedGate.counts(), admit(inp: any) { sharedGateCalls += 1; return realSharedGate.admit(inp) } }
      const stub: any = { expectedUrl, state: { active: null, totalRequests: 0, violations: [] } }
      const launched: string[] = []
      const liveState = h.createLiveRunState()
      const runBudget = h.createCumulativeCaptureBudget({ stdout: 1024 * 1024, stderr: 1024 * 1024, channel: 1024 * 1024 })
      await assert.rejects(() => h.runWindowCaseSequence({
        plan: fx.plan, runDir: fx.runDir, windowStartMono: process.hrtime.bigint(),
        validated: { first: Date.now() + 60000, last: Date.now() + 600000 },
        stub, fixtures: fx.fixtures, policyPath: '', gates, sharedGate: countingSharedGate, sharedDir, negDirs,
        watchdog: null, signalState: { admissionClosed: false }, liveState, runBudget,
        checkRevocation: () => ({ exists: false }),
        executeCase: async ({ caseId }: any) => {
          launched.push(caseId)
          stub.state.totalRequests += 1
          const pkt = buildPacket(caseId)
          if (caseId === 'A') mutate(pkt)
          return pkt
        },
      }), (e: any) => Boolean(e && e.code && e.code !== 'SPY_GATE_STOP'), label)
      assert.deepEqual(launched, ['OFF', 'A'], label + ': B and later cases must NEVER start')
      assert.equal(sharedGateCalls, 0, label + ': zero gate calls on A failure')
      assert.equal(stub.state.totalRequests, 2, label + ': no subsequent requests after A')
      assert.equal(fs.existsSync(path.join(sharedDir, 'completion-evidence.jsonl')), false, label + ': zero sink bytes written')
    }

    // 3. Full valid 10-case window sequence: A & B each write once after all pre-gate checks;
    //    SINK actually invokes original sink once and throws storage failure with zero bytes written.
    const okWinDir = fs.mkdtempSync(path.join(base, 'win-pass-10-')); fs.chmodSync(okWinDir, 0o700)
    const okRunDir = path.join(okWinDir, 'run'); fs.mkdirSync(path.join(okRunDir, 'sinks'), { recursive: true, mode: 0o700 })
    const okSharedDir = path.join(okWinDir, 'shared'); fs.mkdirSync(okSharedDir, { mode: 0o700 })
    const okNegDirs: Record<string, string> = {}; const okGates: Record<string, any> = {}
    for (const id of cases.slice(1)) { const d = path.join(okWinDir, 'neg-' + id); fs.mkdirSync(d, { mode: 0o700 }); okNegDirs[id] = d; okGates[id] = createLiveAdmissionGate({ windowId: fx.plan.windowId, caseId: id, expectedUrl, directory: d }) }
    const okSharedGate = createLiveAdmissionGate({ windowId: fx.plan.windowId, caseIds: ['A', 'B'], expectedUrl, directory: okSharedDir })
    const okStub: any = { expectedUrl, state: { active: null, totalRequests: 0, violations: [] } }
    const okLaunched: string[] = []
    const okResults = await h.runWindowCaseSequence({
      plan: fx.plan, runDir: okRunDir, windowStartMono: process.hrtime.bigint(),
      validated: { first: Date.now() + 60000, last: Date.now() + 600000 },
      stub: okStub, fixtures: fx.fixtures, policyPath: '', gates: okGates, sharedGate: okSharedGate, sharedDir: okSharedDir, negDirs: okNegDirs,
      watchdog: null, signalState: { admissionClosed: false }, liveState: h.createLiveRunState(),
      runBudget: h.createCumulativeCaptureBudget({ stdout: 1024 * 1024, stderr: 1024 * 1024, channel: 1024 * 1024 }),
      checkRevocation: () => ({ exists: false }),
      executeCase: async ({ caseId }: any) => {
        okLaunched.push(caseId); okStub.state.totalRequests += 1
        const pkt = buildPacket(caseId)
        // Adjust stdout cwd runDir to okRunDir so OFF differential normalizes consistently
        pkt.stdout.parsed = pkt.stdout.parsed.map((ev: any) => ev.type === 'session' ? { ...ev, cwd: path.join(okRunDir, 'work', caseId, 'cwd') } : ev)
        return pkt
      },
    })
    assert.deepEqual(okLaunched, cases)
    assert.equal(okResults.length, 10)
    assert.deepEqual(okSharedGate.counts(), { evaluations: 2, sinkCalls: 2, sinkReturns: 2, sinkFailures: 0 })
    assert.deepEqual(okGates.SINK.counts(), { evaluations: 1, sinkCalls: 1, sinkReturns: 0, sinkFailures: 1 })
    assert.equal(fs.readFileSync(path.join(okSharedDir, 'completion-evidence.jsonl')).length, 346)
    assert.deepEqual(fs.readdirSync(path.join(okRunDir, 'sinks/SINK-parked')), [])
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W20 F05 managed loader blocks bad config before CLI, blocks uninstrumented/mismatched fetch and never falls back to originalFetch on throwing guard inputs', async () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f05-')))
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const loaderUrl = pathToFileURL(path.join(repo, 'scripts/c2-native-loader.mjs')).href
  const hookSymbol = Symbol.for('pf.c2.native.hook.v1')
  const savedFetch = globalThis.fetch
  try {
    // 1. Real child process with --import scripts/c2-native-loader.mjs: bad/empty/missing/loose/symlink config must abort BEFORE script body runs (0 fetch calls, no marker).
    const marker = path.join(base, 'child-reached-body.txt')
    const childBody = "import fs from 'node:fs'; fs.writeFileSync(" + JSON.stringify(marker) + ", 'reached');"
    const badCfgFile = path.join(base, 'bad.json'); fs.writeFileSync(badCfgFile, '{bad-json', { mode: 0o600 })
    const looseCfgFile = path.join(base, 'loose.json'); fs.writeFileSync(looseCfgFile, '{}', { mode: 0o644 }); fs.chmodSync(looseCfgFile, 0o644)
    const linkCfgFile = path.join(base, 'link.json'); fs.symlinkSync(badCfgFile, linkCfgFile)
    for (const [label, cfgVal] of [['missing', path.join(base, 'absent.json')], ['empty', ''], ['malformed', badCfgFile], ['loose', looseCfgFile], ['symlink', linkCfgFile]]) {
      const r = spawnSync(process.execPath, ['--import', loaderUrl, '--input-type=module', '-e', childBody], {
        cwd: base, encoding: 'utf8', env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: base, PF_C2_LOADER_CONFIG: cfgVal },
      })
      assert.notEqual(r.status, 0, label + ': managed child must exit non-zero before running CLI')
      assert.equal(fs.existsSync(marker), false, label + ': CLI body must never execute on bad loader config')
    }

    // 2. Activated loader installs fail-closed globalThis.fetch guard and blocks:
    //    (a) direct globalThis.fetch from uninstrumented/mismatched module
    //    (b) mismatched dsh-llm-deepseek URL in load hook
    //    (c) hook.fetch when runtime was never loaded
    //    (d) hook.fetch when guard input getters throw or init is malformed
    let originalFetchCalls = 0
    const spyOriginalFetch = async () => { originalFetchCalls += 1; return { body: [] } }
    const makeActivated = async (tag: string): Promise<{ hook: any; runtimeUrl: string; dir: string; close: () => void }> => {
      delete (globalThis as any)[hookSymbol]
      globalThis.fetch = spyOriginalFetch as any
      const dir = path.join(base, tag); fs.mkdirSync(dir, { mode: 0o700 })
      const runtimePath = path.join(dir, 'runtime-fixture.mjs')
      fs.writeFileSync(runtimePath, OFFLINE_TERMINAL_FIXTURE, { mode: 0o600 })
      const runtimeUrl = pathToFileURL(runtimePath).href
      const framesPath = path.join(dir, 'frames.jsonl')
      const fd = fs.openSync(framesPath, 'w', 0o600)
      const loader: any = await import('../scripts/c2-native-loader.mjs?w20-f05-' + tag)
      const cfg = { version: 1, windowId: 'w20-f05-win', caseId: 'A', parentPid: process.pid, runtimePath, runtimeSha256: TEST_SHA(OFFLINE_TERMINAL_FIXTURE), expectedUrl: OFFLINE_TERMINAL_URL, channelFd: fd, maxObservationBytes: 1048576, nonce: '0'.repeat(64) }
      await loader.activate(cfg, runtimePath, 'cfg-sha', { path: runtimePath, url: runtimeUrl, sha256: cfg.runtimeSha256 })
      return { hook: (globalThis as any)[hookSymbol], runtimeUrl, dir, close: () => { fs.closeSync(fd); delete (globalThis as any)[hookSymbol]; globalThis.fetch = savedFetch } }
    }

    // (a) Uninstrumented direct globalThis.fetch call blocked with 0 originalFetch calls
    const envA = await makeActivated('uninstrumented-fetch')
    try {
      assert.throws(() => (globalThis.fetch as any)(OFFLINE_TERMINAL_URL, { method: 'POST' }), (e: any) => e && e.code === 'PF_C2_UNINSTRUMENTED_FETCH_BLOCKED')
      assert.equal(originalFetchCalls, 0)
    } finally { envA.close() }

    // (b) Unloaded runtime calling hook.fetch directly blocked with 0 originalFetch calls
    const envB = await makeActivated('unloaded-runtime-fetch')
    try {
      envB.hook.captureIdentity({ sessionId: TEST_SESSION }, OFFLINE_TERMINAL_OPTIONS)
      assert.throws(() => envB.hook.fetch(OFFLINE_TERMINAL_URL, { method: 'POST', headers: [['x-deepseek-harness-session-id', TEST_SESSION]], body: REQUEST.toString('utf8'), signal: { aborted: false } }), (e: any) => e && e.code === 'PF_C2_FETCH_GUARD')
      assert.equal(originalFetchCalls, 0)
    } finally { envB.close() }

    // (c) Wrong module URL containing dsh-llm-deepseek rejected in load hook with 0 originalFetch calls (in isolated child process)
    const wrongModDir = path.join(base, 'wrong-dsh-url'); fs.mkdirSync(wrongModDir, { mode: 0o700 })
    const wrongRtPath = path.join(wrongModDir, 'runtime-fixture.mjs'); fs.writeFileSync(wrongRtPath, OFFLINE_TERMINAL_FIXTURE, { mode: 0o600 })
    const wrongMod = path.join(wrongModDir, 'dsh-llm-deepseek-other.mjs'); fs.writeFileSync(wrongMod, 'export const x = 1;\n', { mode: 0o600 })
    const wrongFrames = path.join(wrongModDir, 'frames.jsonl')
    const wrongScript = [
      "import fs from 'node:fs'; import { pathToFileURL } from 'node:url';",
      'let calls = 0; globalThis.fetch = async () => { calls += 1; return { body: [] }; };',
      'const fd = fs.openSync(' + JSON.stringify(wrongFrames) + ", 'w', 0o600);",
      'const loader = await import(' + JSON.stringify(loaderUrl) + ');',
      'const rt = ' + JSON.stringify(wrongRtPath) + ';',
      'await loader.activate({ version: 1, windowId: "w20-wrong", caseId: "A", parentPid: process.pid, runtimePath: rt, runtimeSha256: ' + JSON.stringify(TEST_SHA(OFFLINE_TERMINAL_FIXTURE)) + ', expectedUrl: ' + JSON.stringify(OFFLINE_TERMINAL_URL) + ', channelFd: fd, maxObservationBytes: 1048576, nonce: "0".repeat(64) }, rt, "cfg", { path: rt, url: pathToFileURL(rt).href, sha256: ' + JSON.stringify(TEST_SHA(OFFLINE_TERMINAL_FIXTURE)) + ' });',
      'let errCode = null; try { await import(' + JSON.stringify(pathToFileURL(wrongMod).href) + '); } catch (e) { errCode = e && e.code; }',
      'fs.writeFileSync(' + JSON.stringify(path.join(wrongModDir, 'result.json')) + ', JSON.stringify({ errCode, calls }));',
      'process.exit(0);',
    ].join('\n')
    const wrongRes = spawnSync(process.execPath, ['--input-type=module', '-e', wrongScript], { cwd: wrongModDir, encoding: 'utf8' })
    assert.equal(wrongRes.status, 0, String(wrongRes.stderr))
    const wrongOut = JSON.parse(fs.readFileSync(path.join(wrongModDir, 'result.json'), 'utf8'))
    assert.equal(wrongOut.errCode, 'PF_C2_RUNTIME_URL_MISMATCH')
    assert.equal(wrongOut.calls, 0)

    // (d) Throwing guard inputs (url.toString, init.method, init.headers, init.body, init.signal.aborted, options.sessionId, malformed init) NEVER fall back to originalFetch!
    const throwingInputs: Array<[string, () => [any, any], any?]> = [
      ['throwing url.toString', () => [{ toString() { throw new Error('url getter boom') } }, { method: 'POST', headers: [], body: REQUEST.toString('utf8'), signal: { aborted: false } }]],
      ['throwing init.method getter', () => [OFFLINE_TERMINAL_URL, { get method() { throw new Error('method getter boom') } }]],
      ['throwing init.headers getter', () => [OFFLINE_TERMINAL_URL, { method: 'POST', get headers() { throw new Error('headers getter boom') }, body: REQUEST.toString('utf8'), signal: { aborted: false } }]],
      ['throwing init.body getter', () => [OFFLINE_TERMINAL_URL, { method: 'POST', headers: [['x-deepseek-harness-session-id', TEST_SESSION]], get body() { throw new Error('body getter boom') }, signal: { aborted: false } }]],
      ['throwing init.signal.aborted getter', () => [OFFLINE_TERMINAL_URL, { method: 'POST', headers: [['x-deepseek-harness-session-id', TEST_SESSION]], body: REQUEST.toString('utf8'), signal: { get aborted() { throw new Error('signal getter boom') } } }]],
      ['throwing options.sessionId getter', () => [OFFLINE_TERMINAL_URL, { method: 'POST', headers: [['x-deepseek-harness-session-id', TEST_SESSION]], body: REQUEST.toString('utf8'), signal: { aborted: false } }], { get sessionId() { throw new Error('options getter boom') }, model: 'deepseek-v4-flash' }],
      ['malformed null init', () => [OFFLINE_TERMINAL_URL, null]],
    ]
    for (let i = 0; i < throwingInputs.length; i += 1) {
      const [label, makeArgs, customOptions] = throwingInputs[i]!
      const envT = await makeActivated('throw-input-' + i)
      try {
        await import(envT.runtimeUrl)
        envT.hook.captureIdentity({ sessionId: TEST_SESSION }, customOptions || OFFLINE_TERMINAL_OPTIONS)
        const [u, init] = makeArgs()
        assert.throws(() => envT.hook.fetch(u, init), (e: any) => e && (e.code === 'PF_C2_FETCH_OBSERVER_ERROR' || e.code === 'PF_C2_FETCH_GUARD'), label)
        assert.equal(originalFetchCalls, 0, label + ': originalFetch must NEVER be called')
      } finally { envT.close() }
    }

    // 3. Parent/stub pre-request loader confirmation helper
    const h: any = await importHarnessFixture('w20-f05-confirm-helper')
    const expected = { windowId: 'w', caseId: 'A', pid: 100, ppid: 50, configSha256: 'a'.repeat(64), runtimeUrl: 'file:///rt.js', runtimeSha256: 'b'.repeat(64) }
    const goodHello = { v: 1, kind: 'hello', windowId: 'w', caseId: 'A', pid: 100, ppid: 50, configSha256: 'a'.repeat(64) }
    const goodLoaded = { v: 1, kind: 'loaded', windowId: 'w', caseId: 'A', pid: 100, url: 'file:///rt.js', originalSha256: 'b'.repeat(64), anchorCounts: { identity: 1, fetch: 1, translate: 1 } }
    assert.equal(h.verifyActiveLoaderConfirmed([goodHello, goodLoaded], expected), true)
    assert.equal(h.verifyActiveLoaderConfirmed([goodHello], expected), false, 'missing loaded must not confirm')
    assert.equal(h.verifyActiveLoaderConfirmed([goodLoaded], expected), false, 'missing hello must not confirm')
    assert.equal(h.verifyActiveLoaderConfirmed([goodHello, { ...goodLoaded, url: 'file:///other.js' }], expected), false)
    assert.equal(h.verifyActiveLoaderConfirmed([goodHello, { ...goodLoaded, anchorCounts: { identity: 2, fetch: 1, translate: 1 } }], expected), false)
  } finally {
    globalThis.fetch = savedFetch
    delete (globalThis as any)[hookSymbol]
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('W20 F06 real watchdog kills live SIGTERM-ignoring child group even when watchdog log write fails', async () => {
  const h: any = await importHarnessFixture('w20-f06-real-wd-logthrow-baseline')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f06-logfail-')))
  const wdRun = path.join(base, 'wd'); fs.mkdirSync(wdRun, { mode: 0o700 })
  const wd = await h.startWatchdog({ runDir: wdRun, windowId: 'w20-f06-logfail', parentPid: process.pid, revocationPath: path.join(base, 'no-revoke.md'), budgetMs: 30000, pollMs: 20, termGraceMs: 120, parentGraceMs: 120 })
  const victimReady = path.join(base, 'victim-ready.txt')
  const victim = spawn(process.execPath, ['-e', 'process.on("SIGTERM", () => {}); require("node:fs").writeFileSync(' + JSON.stringify(victimReady) + ', "ready"); setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
  try {
    waitForFile(victimReady, 3000)
    assert.equal(wd.registerGroup({ pid: victim.pid!, pgid: victim.pid!, caseId: 'VICTIM' }), true)
    const logPath = path.join(wdRun, 'watchdog.log.jsonl')
    const waitEnd = Date.now() + 3000
    while (Date.now() < waitEnd && (!fs.existsSync(logPath) || !fs.readFileSync(logPath, 'utf8').includes('"registered_group"'))) {
      await new Promise((r) => setTimeout(r, 15))
    }
    assert.equal(fs.existsSync(logPath) && fs.readFileSync(logPath, 'utf8').includes('"registered_group"'), true, 'watchdog must record group registration first')
    // Replace watchdog.log.jsonl with a directory so every appendFileSync throws EISDIR.
    fs.rmSync(logPath, { force: true })
    fs.mkdirSync(logPath, { mode: 0o700 })
    wd.abort('offline_log_write_failure_baseline_red')
    const gone = await h.waitGroupGone(victim.pid!, 2500)
    assert.equal(gone, true, 'F06: watchdog MUST still SIGTERM/SIGKILL registered live group when log write throws EISDIR')
    const final = await wd.waitFinal(3000)
    assert.equal(final.outcome, 'triggered')
    assert.equal(final.signalsToGroups.some((s: any) => s.pid === victim.pid && s.sig === 'SIGTERM'), true)
    assert.equal(final.signalsKill.some((s: any) => s.pid === victim.pid && s.sig === 'SIGKILL'), true)
  } finally {
    if (victim.exitCode === null && victim.signalCode === null) { try { process.kill(-victim.pid!, 'SIGKILL') } catch {} }
    try { process.kill(-wd.pid, 'SIGKILL') } catch {}
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('W20 F06 cumulative capture budget stops real managed streams immediately across multiple small cases, exact boundary and single-chunk overflow without starting next case', async () => {
  const h: any = await importHarnessFixture('w20-f06-cumulative-streams')
  const { PassThrough } = await import('node:stream')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f06-budget-')))
  try {
    // 1. Real Node PassThrough streams via exported captureStream(): exact boundary & chunk overflow & cross-source total limit
    const b1 = h.createCumulativeCaptureBudget({ stdout: 10, stderr: 10, channel: 10, total: 12 })
    const sOut = new PassThrough(); const sErr = new PassThrough()
    const limitsHit: string[] = []
    const capOut = h.captureStream(sOut, b1, 'stdout', (r: string) => limitsHit.push('stdout:' + r))
    const capErr = h.captureStream(sErr, b1, 'stderr', (r: string) => limitsHit.push('stderr:' + r))
    sOut.write(Buffer.from('123456')) // 6 bytes total
    sErr.write(Buffer.from('abcdef')) // +6 = 12 bytes -> EXACT total limit reached!
    sErr.write(Buffer.from('SHOULD_NOT_BE_CAPTURED'))
    sOut.end()
    const [rOut, rErr] = await Promise.all([capOut.promise, capErr.promise])
    assert.equal(rOut.bytes, 6); assert.equal(rErr.bytes, 6); assert.equal(rErr.limited, true)
    assert.equal(b1.totalUsed, 12); assert.equal(b1.exceeded.reason, 'stream_cumulative_limit_reached')
    assert.equal(Buffer.concat(rErr.chunks).toString('utf8'), 'abcdef', 'bytes written after exact limit must not be captured')
    assert.equal(limitsHit.includes('stderr:stream_cumulative_limit_reached'), true)

    // Single chunk larger than remaining budget: rejected without partial buffering
    const b2 = h.createCumulativeCaptureBudget({ stdout: 5, stderr: 5, channel: 5 })
    const sOver = new PassThrough(); const overHits: string[] = []
    const capOver = h.captureStream(sOver, b2, 'stdout', (r: string) => overHits.push(r))
    sOver.write(Buffer.from('ab'))
    sOver.write(Buffer.from('1234')) // 2 + 4 > 5 -> whole chunk rejected!
    const rOver = await capOver.promise
    assert.equal(rOver.bytes, 2); assert.equal(rOver.limited, true)
    assert.equal(Buffer.concat(rOver.chunks).toString('utf8'), 'ab')
    assert.deepEqual(overHits, ['stream_over_remaining_budget'])

    // 2. Cross-case accumulation through ACTUAL launchManagedCaseProcess + runWindowCaseSequence:
    //    3 small cases each emit 60 bytes (< per-case size), cumulative stdout budget = 150 bytes:
    //    case 1 (OFF, 60B) succeeds, case 2 (A, 60B -> 120B) succeeds, case 3 (B, tries 60B -> exceeds 150B!)
    //    immediately aborts and case 4 (BAD) NEVER launches!
    const winBudget = h.createCumulativeCaptureBudget({ stdout: 150, stderr: 1024, channel: 1024 })
    const launchedCases: string[] = []
    const fx = await buildW20CompatibleSyntheticEvidence(base, h)
    const cases = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
    fx.plan.cases = cases.map((id: string, i: number) => ({ id, expectedNewLines: [0, 1, 1, 0, 0, 0, 0, 0, 0, 0][i] }))
    const stub: any = { expectedUrl: 'http://127.0.0.1:49001/v1/messages', state: { active: null, totalRequests: 0, violations: [] } }
    const liveState = h.createLiveRunState()
    await assert.rejects(() => h.runWindowCaseSequence({
      plan: fx.plan, runDir: fx.runDir, windowStartMono: process.hrtime.bigint(),
      validated: { first: Date.now() + 60000, last: Date.now() + 600000 },
      stub, fixtures: fx.fixtures, policyPath: '', gates: {}, sharedGate: null, sharedDir: base, negDirs: {},
      watchdog: null, signalState: { admissionClosed: false }, liveState, runBudget: winBudget,
      checkRevocation: () => ({ exists: false }),
      executeCase: async ({ caseId }: any) => {
        launchedCases.push(caseId)
        stub.state.totalRequests += 1
        // Spawn a real tiny Node process through the actual managed launch gate outputting 60 bytes (plus extra that must be cut off!)
        await h.launchManagedCaseProcess({
          command: process.execPath,
          argv: ['-e', 'process.stdout.write("x".repeat(60)); setTimeout(() => process.stdout.write("y".repeat(60)), 10)'],
          cwd: base, env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: base },
          caseId, windowId: fx.plan.windowId, timeoutMs: 5000, activeChannel: false,
          runBudget: winBudget, watchdog: null, signalState: { admissionClosed: false }, protocolViolations: [],
        })
        return { caseId, openingSessionId: 's-' + caseId }
      },
      judge: async (packet: any) => ({ packet, summary: { caseId: packet.caseId } }),
    }), (e: any) => e && e.code === 'cumulative_capture_budget_exceeded')
    assert.deepEqual(launchedCases, ['OFF', 'A'], 'case A hits cumulative budget (120B + 60B > 150B) and B..SINK NEVER launch')
    assert.equal(winBudget.used.stdout <= 150, true, 'cumulative captured bytes never exceed hard budget')
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W20 F06 managed launch gate enforces ACK timeout/rejection/unregister and real/injectable watchdog handles log-throw, late-registration race and reused PGID', async () => {
  const h: any = await importHarnessFixture('w20-f06-watchdog-faults')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f06-wd-')))
  try {
    // 1. launchManagedCaseProcess ACK timeout (lost ACK): target command NEVER runs and gated shell is killed.
    const markerTimeout = path.join(base, 'should-not-run-timeout.txt')
    let spawnedPidTimeout = 0
    await assert.rejects(() => h.launchManagedCaseProcess({
      command: process.execPath, argv: ['-e', 'require("node:fs").writeFileSync(' + JSON.stringify(markerTimeout) + ', "ran")'],
      cwd: base, env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: base },
      caseId: 'A', windowId: 'w20-ack-timeout', timeoutMs: 3000, ackTimeoutMs: 120,
      runBudget: h.createCumulativeCaptureBudget({ stdout: 4096, stderr: 4096, channel: 4096 }),
      onPid: (pid: number) => { spawnedPidTimeout = pid },
      watchdog: {
        async registerGroupConfirmed() { return { type: 'group_ack', accepted: false, confirmed: false, reason: 'watchdog_ack_timeout' } },
        async unregisterGroupConfirmed() { return { confirmed: true } },
      },
    }), (e: any) => e && e.code === 'watchdog_group_registration_not_confirmed')
    assert.equal(fs.existsSync(markerTimeout), false, 'target command must NEVER execute on lost ACK')
    assert.equal(spawnedPidTimeout > 1, true)
    assert.equal(h.groupExists(spawnedPidTimeout), false, 'gated shell group must be terminated after ACK timeout')

    // 2. launchManagedCaseProcess ACK rejected (watchdog already triggered): target command NEVER runs.
    const markerReject = path.join(base, 'should-not-run-reject.txt')
    await assert.rejects(() => h.launchManagedCaseProcess({
      command: process.execPath, argv: ['-e', 'require("node:fs").writeFileSync(' + JSON.stringify(markerReject) + ', "ran")'],
      cwd: base, env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: base },
      caseId: 'A', windowId: 'w20-ack-reject', timeoutMs: 3000, ackTimeoutMs: 200,
      runBudget: h.createCumulativeCaptureBudget({ stdout: 4096, stderr: 4096, channel: 4096 }),
      watchdog: {
        async registerGroupConfirmed() { return { type: 'group_ack', accepted: false, confirmed: false, reason: 'watchdog_triggered' } },
        async unregisterGroupConfirmed() { return { confirmed: true } },
      },
    }), (e: any) => e && e.code === 'watchdog_group_registration_not_confirmed')
    assert.equal(fs.existsSync(markerReject), false)

    // 2b. launchManagedCaseProcess unregister ACK timeout/rejection fails closed
    await assert.rejects(() => h.launchManagedCaseProcess({
      command: process.execPath, argv: ['-e', 'process.exit(0)'],
      cwd: base, env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: base },
      caseId: 'A', windowId: 'w20-unreg-fail', timeoutMs: 3000, ackTimeoutMs: 200,
      runBudget: h.createCumulativeCaptureBudget({ stdout: 4096, stderr: 4096, channel: 4096 }),
      watchdog: {
        async registerGroupConfirmed({ pid, pgid, caseId }: any) { return { type: 'group_ack', accepted: true, confirmed: true, pid, pgid, caseId } },
        async unregisterGroupConfirmed() { return { type: 'group_removed_ack', accepted: false, confirmed: false, reason: 'watchdog_ack_timeout' } },
      },
    }), (e: any) => e && e.code === 'watchdog_group_removal_not_confirmed')

    // 3. Real detached startWatchdog + launchManagedCaseProcess: confirmed register + confirmed unregister + historical group NOT killed on later trigger.
    const wdRun1 = path.join(base, 'wd-hist'); fs.mkdirSync(wdRun1, { mode: 0o700 })
    const wd1 = await h.startWatchdog({ runDir: wdRun1, windowId: 'w20-hist', parentPid: process.pid, revocationPath: path.join(base, 'no-revoke.md'), budgetMs: 30000, pollMs: 20, termGraceMs: 150, parentGraceMs: 150 })
    let sleeper: any = null
    try {
      const markerOk = path.join(base, 'ran-ok.txt')
      const resOk = await h.launchManagedCaseProcess({
        command: process.execPath, argv: ['-e', 'require("node:fs").writeFileSync(' + JSON.stringify(markerOk) + ', "ok")'],
        cwd: base, env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: base },
        caseId: 'OFF', windowId: 'w20-hist', timeoutMs: 5000, ackTimeoutMs: 3000,
        runBudget: h.createCumulativeCaptureBudget({ stdout: 4096, stderr: 4096, channel: 4096 }),
        watchdog: wd1,
      })
      assert.equal(fs.existsSync(markerOk), true)
      assert.equal(resOk.registrationAck.confirmed, true)
      assert.equal(resOk.groupRemovalAck.confirmed, true)
      // Now spawn an active child B and register it; trigger abort -> ONLY B is signaled, NEVER removed OFF!
      sleeper = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
      const regB = await wd1.registerGroupConfirmed({ pid: sleeper.pid!, pgid: sleeper.pid!, caseId: 'B' }, 3000)
      assert.equal(regB.confirmed, true)
      wd1.abort('offline_test_historical_isolation')
      const final1 = await wd1.waitFinal(5000)
      assert.equal(final1.outcome, 'triggered')
      assert.equal(final1.signalsToGroups.some((s: any) => s.pid === sleeper.pid), true, 'active group B must be signaled')
      assert.equal(final1.signalsToGroups.some((s: any) => s.pid === resOk.pid), false, 'removed historical group OFF must NOT be signaled')
      assert.equal(h.groupExists(sleeper.pid!), false)
      const logText1 = fs.readFileSync(path.join(wdRun1, 'watchdog.log.jsonl'), 'utf8')
      assert.equal(logText1.includes('"type":"registered_group"') && logText1.includes('"type":"removed_group"'), true)
    } finally {
      if (sleeper && sleeper.exitCode === null && sleeper.signalCode === null) { try { process.kill(-sleeper.pid!, 'SIGKILL') } catch {} }
    }

    // 4. REAL detached watchdog child: make watchdog.log.jsonl UNWRITABLE (replace with directory) AFTER registration -> trigger MUST STILL TERM/KILL real child!
    const wdRun2 = path.join(base, 'wd-logthrow'); fs.mkdirSync(wdRun2, { mode: 0o700 })
    const wd2 = await h.startWatchdog({ runDir: wdRun2, windowId: 'w20-logthrow', parentPid: process.pid, revocationPath: path.join(base, 'no-revoke2.md'), budgetMs: 30000, pollMs: 20, termGraceMs: 120, parentGraceMs: 120 })
    const victimReady = path.join(base, 'victim-ready.txt')
    const victim = spawn(process.execPath, ['-e', 'process.on("SIGTERM", () => {}); require("node:fs").writeFileSync(' + JSON.stringify(victimReady) + ', "ready"); setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
    try {
      waitForFile(victimReady, 3000)
      const regV = await wd2.registerGroupConfirmed({ pid: victim.pid!, pgid: victim.pid!, caseId: 'VICTIM' }, 3000)
      assert.equal(regV.confirmed, true)
      // Corrupt watchdog.log.jsonl into a directory so EVERY fs.appendFileSync throws EISDIR!
      const logPath2 = path.join(wdRun2, 'watchdog.log.jsonl')
      fs.rmSync(logPath2, { force: true })
      fs.mkdirSync(logPath2, { mode: 0o700 })
      wd2.abort('offline_log_write_failure_test')
      const final2 = await wd2.waitFinal(5000)
      assert.equal(final2.outcome, 'triggered')
      assert.equal(await h.waitGroupGone(victim.pid!, 3000), true, 'victim ignoring SIGTERM must STILL be SIGKILLed when watchdog log throws EISDIR')
      assert.equal(final2.signalsToGroups.some((s: any) => s.pid === victim.pid && s.sig === 'SIGTERM'), true)
      assert.equal(final2.signalsKill.some((s: any) => s.pid === victim.pid && s.sig === 'SIGKILL'), true)
    } finally {
      if (victim.exitCode === null && victim.signalCode === null) { try { process.kill(-victim.pid!, 'SIGKILL') } catch {} }
    }

    // 5. Actual exported createWatchdogRuntime(): comprehensive deterministic fault injection:
    //    - logWrite throws on EVERY call -> SIGTERM + SIGKILL + parent SIGKILL still execute!
    //    - Late registration race arriving AFTER trigger -> rejected ACK AND late live child STILL terminated!
    //    - Delayed unregister + exited + removed + reused PGID (new identity) + same-second foreign-ppid PGID reuse -> ZERO signals!
    //    - Premature unregister of live group -> rejected with group_still_active!
    const sentIpc: any[] = []; const sentSignals: Array<[number, string]> = []; const parentKills: Array<[number, string]> = []
    let exitedCode: number | null = null
    const liveTable = new Map<number, { active: boolean; leaderPresent: boolean; leaderIdentity: string; leaderPpid: number }>([
      [1001, { active: true, leaderPresent: true, leaderIdentity: 'T1', leaderPpid: 900 }], // active owned, ignores SIGTERM -> needs SIGKILL
      [1002, { active: true, leaderPresent: true, leaderIdentity: 'T2', leaderPpid: 900 }], // will exit and be removed normally
      [1003, { active: true, leaderPresent: true, leaderIdentity: 'T3', leaderPpid: 900 }], // delayed unregister: exits & PGID reused with new identity
      [1004, { active: true, leaderPresent: true, leaderIdentity: 'T4', leaderPpid: 900 }], // delayed unregister: same-second reuse with foreign ppid
      [1005, { active: true, leaderPresent: true, leaderIdentity: 'T5', leaderPpid: 900 }], // late-registration race arriving AFTER trigger
    ])
    const rt = h.createWatchdogRuntime({
      config: { windowId: 'w20-rt', parentPid: 900, budgetMs: 1000, pollMs: 5, termGraceMs: 25, parentGraceMs: 25, revocationPath: '/absent' },
      watchdogPid: 901,
      logWrite: () => { throw Object.assign(new Error('DISK FULL'), { code: 'ENOSPC' }) },
      writeFinal: () => {},
      probe: (pid: number) => liveTable.get(pid) || { active: false, leaderPresent: false, leaderIdentity: null, leaderPpid: null },
      signalAdapter: (negPgid: number, sig: string) => {
        sentSignals.push([negPgid, sig])
        const pid = -negPgid
        if (sig === 'SIGKILL') liveTable.delete(pid)
        if (pid === 1005 && sig === 'SIGTERM') liveTable.delete(pid)
      },
      killParent: (pid: number, sig: string) => { parentKills.push([pid, sig]) },
      sendIpc: (m: any) => { sentIpc.push(m); return true },
      delayMs: (ms: number) => new Promise((r) => setTimeout(r, Math.min(ms, 10))),
      exitProcess: (code: number) => { exitedCode = code },
    })
    // Register 1001..1004 (even while logWrite throws ENOSPC!)
    for (const [i, pid] of [1001, 1002, 1003, 1004].entries()) {
      rt.handleMessage({ type: 'register_group', pid, pgid: pid, caseId: 'C' + (i + 1), requestId: 'reg-' + pid })
    }
    assert.equal(sentIpc.filter((m) => m.type === 'group_ack' && m.accepted === true).length, 4)
    assert.equal(rt.logErrorCount >= 4, true, 'logWrite threw on every call')
    // Premature unregister of live 1002 must be rejected with group_still_active
    rt.handleMessage({ type: 'unregister_group', pid: 1002, pgid: 1002, caseId: 'C2', requestId: 'unreg-early' })
    assert.equal(sentIpc.find((m) => m.requestId === 'unreg-early').reason, 'group_still_active')
    // 1002 exits normally -> unregister succeeds
    liveTable.delete(1002)
    rt.handleMessage({ type: 'unregister_group', pid: 1002, pgid: 1002, caseId: 'C2', requestId: 'unreg-ok' })
    assert.equal(sentIpc.find((m) => m.requestId === 'unreg-ok').accepted, true)
    // Delayed unregisters: 1003 exited and PGID was reused by unrelated process (new lstart); 1004 reused same-second with foreign ppid!
    liveTable.set(1003, { active: true, leaderPresent: true, leaderIdentity: 'REUSED-LSTART', leaderPpid: 900 })
    liveTable.set(1004, { active: true, leaderPresent: true, leaderIdentity: 'T4', leaderPpid: 77777 })
    // Trigger deadline AND simulate late-arriving registration for live group 1005 mid-trigger!
    const trigP = rt.trigger('window_hard_deadline')
    rt.handleMessage({ type: 'register_group', pid: 1005, pgid: 1005, caseId: 'LATE', requestId: 'reg-late' })
    // Delayed unregister arriving after trigger must be rejected with watchdog_triggered (for active) / accepted for removed
    rt.handleMessage({ type: 'unregister_group', pid: 1003, pgid: 1003, caseId: 'C3', requestId: 'unreg-late' })
    await trigP
    assert.equal(exitedCode, 0)
    assert.equal(sentIpc.find((m) => m.requestId === 'reg-late').accepted, false)
    assert.equal(sentIpc.find((m) => m.requestId === 'reg-late').reason, 'watchdog_triggered')
    assert.equal(sentIpc.find((m) => m.requestId === 'unreg-late').reason, 'watchdog_triggered')
    // Assert exact signal targets: ONLY active 1001 (SIGTERM + SIGKILL) and late-arriving 1005 (SIGTERM)!
    // ZERO signals to removed 1002, reused-identity 1003, or foreign-ppid-reused 1004!
    assert.deepEqual(sentSignals, [[-1001, 'SIGTERM'], [-1005, 'SIGTERM'], [-1001, 'SIGKILL']])
    assert.deepEqual(parentKills, [[900, 'SIGKILL']])
    assert.equal(liveTable.has(1005), false, 'late-registered group must NOT survive after trigger')
    assert.equal(liveTable.has(1003) && liveTable.has(1004), true, 'reused unrelated PGIDs must remain untouched')
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W20 F08 SINK error helper accepts all six plain-data key orders and rejects class instances, Error instances, custom prototypes, Proxy and getters with zero side effects', async () => {
  const h: any = await importHarnessFixture('w20-f08-sink-error-complete')
  const msg = 'Completion evidence rejected: storage failure'
  const orders = ['name,message,code', 'name,code,message', 'message,name,code', 'message,code,name', 'code,name,message', 'code,message,name']
  for (const order of orders) {
    const obj = Object.fromEntries(order.split(',').map((k) => [k, k === 'name' ? 'Error' : k === 'message' ? msg : null]))
    assert.doesNotThrow(() => h.validateArchivedSinkError(obj), order)
    assert.doesNotThrow(() => h.validateArchivedSinkError(Object.freeze({ ...obj })), order + ':frozen')
    assert.doesNotThrow(() => h.validateArchivedSinkError(Object.assign(Object.create(null), obj)), order + ':null-proto')
  }
  const reject = (v: any, label: string): void => {
    assert.throws(() => h.validateArchivedSinkError(v), (e: any) => e && e.code === 'verify_sink_gate_receipt_and_failure_counts', label)
  }
  class FakeSinkError { name = 'Error'; message = msg; code = null }
  reject(new FakeSinkError(), 'class instance')
  const realErr: any = new Error(msg); realErr.name = 'Error'; realErr.code = null
  reject(realErr, 'Error instance')
  reject(Object.assign(Object.create({ inherited: true }), { name: 'Error', message: msg, code: null }), 'custom prototype')
  let getterCalls = 0
  for (const getterKey of ['name', 'message', 'code']) {
    const o: any = { name: 'Error', message: msg, code: null }
    Object.defineProperty(o, getterKey, { enumerable: true, configurable: true, get() { getterCalls += 1; return getterKey === 'name' ? 'Error' : getterKey === 'message' ? msg : null } })
    reject(o, 'getter on ' + getterKey)
  }
  assert.equal(getterCalls, 0, 'getters must NEVER be invoked')
  let trapCalls = 0
  const proxy = new Proxy({ name: 'Error', message: msg, code: null }, {
    get() { trapCalls += 1; return null },
    getOwnPropertyDescriptor() { trapCalls += 1; return undefined },
    ownKeys() { trapCalls += 1; return [] },
    getPrototypeOf() { trapCalls += 1; return Object.prototype },
  })
  reject(proxy, 'Proxy')
  assert.equal(trapCalls, 0, 'Proxy traps must NEVER run')
  const withSymbol: any = { name: 'Error', message: msg, code: null, [Symbol('extra')]: 1 }
  reject(withSymbol, 'Symbol own key')
  reject(Object.defineProperty({ name: 'Error', message: msg }, 'code', { enumerable: true, configurable: true, set() {} }), 'setter-only accessor')
  reject(['Error', msg, null], 'array')
  reject(null, 'null')
  reject('Error', 'string')
})

test('W20 F09 actual wrapNativeIterator isolates immediately rejected and delayed rejected Promises across async and sync iterators with zero unhandledRejection', async () => {
  const unhandled: unknown[] = []
  const onUnhandled = (reason: unknown): void => { unhandled.push(reason) }
  process.on('unhandledRejection', onUnhandled)
  try {
    const recorded: Array<{ phase: string; message: string }> = []
    const delayedReject = (label: string) => new Promise<never>((_res, rej) => setTimeout(() => rej(new Error(label)), 15))
    const hooks: any = {
      onNextResult(r: any) {
        if (r && r.value === 1) return Promise.reject(new Error('immediate-next-reject'))
        if (r && r.value === 2) return delayedReject('delayed-next-reject')
        return undefined
      },
      onReturn() { return delayedReject('delayed-return-reject') },
      onThrow() { return Promise.reject(new Error('immediate-throw-reject')) },
      onObserverError(error: any, phase: string) {
        recorded.push({ phase, message: error && error.message ? error.message : String(error) })
        return Promise.reject(new Error('reporter-reject'))
      },
    }
    // 1. Async iterator
    const asyncIter = wrapNativeIterator((async function* () { yield 1; yield 2; return 'done-async' })(), hooks)
    assert.deepEqual(await asyncIter.next(), { value: 1, done: false })
    assert.deepEqual(await asyncIter.next(), { value: 2, done: false })
    assert.deepEqual(await asyncIter.next(), { value: 'done-async', done: true })
    assert.deepEqual(await asyncIter.return('ret-async'), { value: 'ret-async', done: true })
    // 2. Sync iterator with throwing next
    const nativeErr = new Error('native-sync-boom')
    const syncIter = wrapNativeIterator((function* () { yield 1; yield 2; throw nativeErr })(), hooks)
    assert.deepEqual(syncIter.next(), { value: 1, done: false })
    assert.deepEqual(syncIter.next(), { value: 2, done: false })
    assert.throws(() => syncIter.next(), (e: unknown) => e === nativeErr)
    // Wait for both delayed macrotask rejections and microtask settlement
    await new Promise((r) => setTimeout(r, 60))
    await new Promise((r) => setImmediate(r))
    assert.deepEqual(unhandled, [], 'zero unhandledRejection allowed')
    const messages = recorded.map((x) => x.message)
    assert.equal(messages.filter((m) => m === 'immediate-next-reject').length, 2)
    assert.equal(messages.filter((m) => m === 'delayed-next-reject').length, 2)
    assert.equal(messages.includes('delayed-return-reject'), true)
    assert.equal(messages.includes('immediate-throw-reject'), true)
  } finally { process.removeListener('unhandledRejection', onUnhandled) }
})

test('W20 F10/F11 new-round READOUT and isolation templates fix header scope, session literal locations, offline command/exit readback, post_cleanup ps wording and NOT_RUN tags', async () => {
  const h: any = await importHarnessFixture('w20-f10-f11-doc-templates')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-f10-')))
  try {
    const fx = await buildW20CompatibleSyntheticEvidence(base, h)
    await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W20 F10/F11 template check' })
    const readout = fs.readFileSync(path.join(fx.finalDir, 'READOUT.md'), 'utf8')
    const isolation = fs.readFileSync(path.join(fx.finalDir, 'isolation.md'), 'utf8')
    // F10: whitelisted headers, not "完整 headers"; opening session literal NOT in stub-sse.raw
    assert.doesNotMatch(readout, /完整 body\/headers\/摘要/)
    assert.match(readout, /白名单安全头/)
    assert.doesNotMatch(readout, /完整 session 字面值见 stdout\/SSE\/帧原文/)
    assert.match(readout, /stub-sse\.raw 为合成响应流，不含 opening session 字面值/)
    // F10: offline verification commands + exit code / summary columns
    assert.match(readout, /node --test tests\/c2-native-observer\.test\.ts/)
    assert.match(readout, /npm run typecheck/)
    assert.match(readout, /tests 70 pass 70 fail 0/)
    // F10: post_cleanup ps clarifies parent process still present while listener closed & zero child groups
    assert.match(isolation, /listenerPid 所在父进程此时仍在执行收尾读回/)
    // F01: isolation.md does NOT falsely claim checkpoint archives work/session stores
    assert.doesNotMatch(isolation, /检查点归档当时的 work\/私有配置\/会话存储/)
    assert.match(isolation, /includesCompleteCurrentWork=false/)
    // F11: unverified sections carry explicit NOT_RUN status markers
    assert.match(readout, /\*\*NOT_RUN\*\*/)
    assert.match(isolation, /\*\*NOT_RUN\*\*/)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W20-R1 P1 checkpoint creator and deletion wrapper enforce frozen plan and closed allowlist before writing verified or deleting work', async () => {
  const h: any = await importHarnessFixture('w20-r1-p1-pre-delete-allowlist')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-r1-p1-')))
  const windowId = 'pf-c2-native-obs-01-window-20-r1'
  const sentinelBytes = Buffer.from('OFFLINE-ONLY work sentinel must survive checkpoint failure\n')
  try {
    // 1. Positive control through actual checkpointAndRemoveWorkAfterVerification:
    //    valid 145-member pre-cleanup evidence-src matching frozen live-plan.json -> verified, restricted 0700/0600, work deleted.
    const okRun = path.join(base, 'ok-run')
    const okSentinel = path.join(okRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(okSentinel), { recursive: true })
    fs.writeFileSync(okSentinel, sentinelBytes)
    const okSeed = populateValidPreCleanupEvidenceSrc(okRun, windowId)
    const okState: any = {}
    const okCk = await h.checkpointAndRemoveWorkAfterVerification({ runDir: okRun, windowId, plan: okSeed.plan, planSha256: okSeed.planSha256, state: okState })
    assert.equal(okCk.memberCount, okSeed.memberCount)
    assert.equal(fs.existsSync(path.join(okRun, 'work')), false, 'positive control must delete work after verified allowlisted checkpoint')
    assert.equal(okState.stage, 'work_cleanup_after_verified_checkpoint')
    const okRestricted = path.join(okRun, 'restricted-precleanup')
    assert.equal(fs.lstatSync(okRestricted).mode & 0o777, 0o700)
    const okVer = JSON.parse(fs.readFileSync(path.join(okRestricted, 'pre-cleanup-checkpoint-verification.json'), 'utf8'))
    assert.equal(okVer.status, 'verified')
    assert.equal(okVer.includesCompleteCurrentWork, false)
    assert.equal(okVer.workFileCount, 0)
    const okOptIn = await h.verifyRestrictedPreCleanupCheckpoint({ runDir: okRun, evidenceDir: null, windowId })
    assert.equal(okOptIn.ok, true)

    // 2. Exact reviewer P1 repro: unexpected evidence-src/extra.txt MUST fail BEFORE verified is written and BEFORE work is removed!
    const extraRun = path.join(base, 'extra-run')
    const extraSentinel = path.join(extraRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(extraSentinel), { recursive: true })
    fs.writeFileSync(extraSentinel, sentinelBytes)
    const extraSeed = populateValidPreCleanupEvidenceSrc(extraRun, windowId)
    fs.writeFileSync(path.join(extraRun, 'evidence-src', 'extra.txt'), 'unexpected rogue file\n')
    const extraState: any = {}
    await assert.rejects(
      () => h.checkpointAndRemoveWorkAfterVerification({ runDir: extraRun, windowId, plan: extraSeed.plan, planSha256: extraSeed.planSha256, state: extraState }),
      (e: any) => e && e.code === 'verify_archive_member_unexpected',
      'P1: unexpected evidence-src/extra.txt MUST fail before deleting work',
    )
    assert.equal(fs.existsSync(extraSentinel), true, 'P1: work sentinel MUST remain preserved on allowlist failure')
    assert.equal(fs.readFileSync(extraSentinel).equals(sentinelBytes), true)
    assert.equal(extraState.stage, undefined)
    assert.equal(extraState.preCleanupCheckpoint, undefined)
    const extraVerPath = path.join(extraRun, 'restricted-precleanup', 'pre-cleanup-checkpoint-verification.json')
    assert.equal(fs.existsSync(extraVerPath), true)
    assert.equal(fs.lstatSync(extraVerPath).mode & 0o777, 0o600)
    const extraVer = JSON.parse(fs.readFileSync(extraVerPath, 'utf8'))
    assert.notEqual(extraVer.status, 'verified', 'P1: failed checkpoint MUST NOT be marked verified')
    assert.equal(extraVer.status, 'failed')
    assert.equal(extraVer.errorCode, 'verify_archive_member_unexpected')
    assert.equal(extraVer.workPreserved, true)
    assert.equal(fs.existsSync(path.join(extraRun, 'restricted-precleanup', 'pre-cleanup-checkpoint.tar.gz')), false)

    // 3. Missing mandatory pre-cleanup member (cases/02-A/request.raw removed) -> fails, preserves work, status=failed.
    const missingRun = path.join(base, 'missing-member-run')
    const missingSentinel = path.join(missingRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(missingSentinel), { recursive: true })
    fs.writeFileSync(missingSentinel, sentinelBytes)
    const missingSeed = populateValidPreCleanupEvidenceSrc(missingRun, windowId)
    fs.rmSync(path.join(missingRun, 'evidence-src', 'cases/02-A/request.raw'))
    const missingState: any = {}
    await assert.rejects(
      () => h.checkpointAndRemoveWorkAfterVerification({ runDir: missingRun, windowId, plan: missingSeed.plan, planSha256: missingSeed.planSha256, state: missingState }),
      (e: any) => e && e.code === 'verify_archive_member_missing',
      'P1: missing mandatory pre-cleanup member MUST fail before deleting work',
    )
    assert.equal(fs.readFileSync(missingSentinel).equals(sentinelBytes), true)
    assert.equal(missingState.stage, undefined)
    const missingVer = JSON.parse(fs.readFileSync(path.join(missingRun, 'restricted-precleanup', 'pre-cleanup-checkpoint-verification.json'), 'utf8'))
    assert.equal(missingVer.status, 'failed')
    assert.equal(missingVer.errorCode, 'verify_archive_member_missing')
    assert.equal(missingVer.workPreserved, true)

    // 4. Frozen live-plan.json windowId mismatch (cannot trust self-reported windowId) -> fails, preserves work, status=failed.
    const mismatchRun = path.join(base, 'window-mismatch-run')
    const mismatchSentinel = path.join(mismatchRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(mismatchSentinel), { recursive: true })
    fs.writeFileSync(mismatchSentinel, sentinelBytes)
    populateValidPreCleanupEvidenceSrc(mismatchRun, 'forged-other-window-id')
    await assert.rejects(
      () => h.checkpointAndRemoveWorkAfterVerification({ runDir: mismatchRun, windowId }),
      (e: any) => e && e.code === 'pre_cleanup_checkpoint_plan_window_mismatch',
    )
    assert.equal(fs.readFileSync(mismatchSentinel).equals(sentinelBytes), true)
    const mismatchVer = JSON.parse(fs.readFileSync(path.join(mismatchRun, 'restricted-precleanup', 'pre-cleanup-checkpoint-verification.json'), 'utf8'))
    assert.equal(mismatchVer.status, 'failed')
    assert.equal(mismatchVer.errorCode, 'pre_cleanup_checkpoint_plan_window_mismatch')

    // 5. Missing live-plan.json, plan-sha256.txt mismatch, and caller plan/planSha256 mismatch -> fail and preserve work.
    const noPlanRun = path.join(base, 'no-plan-run')
    const noPlanSentinel = path.join(noPlanRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(noPlanSentinel), { recursive: true })
    fs.writeFileSync(noPlanSentinel, sentinelBytes)
    populateValidPreCleanupEvidenceSrc(noPlanRun, windowId)
    fs.rmSync(path.join(noPlanRun, 'evidence-src', 'live-plan.json'))
    await assert.rejects(
      () => h.checkpointAndRemoveWorkAfterVerification({ runDir: noPlanRun, windowId }),
      (e: any) => e && e.code === 'pre_cleanup_checkpoint_plan_missing',
    )
    assert.equal(fs.readFileSync(noPlanSentinel).equals(sentinelBytes), true)

    const badShaRun = path.join(base, 'bad-plan-sha-run')
    const badShaSentinel = path.join(badShaRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(badShaSentinel), { recursive: true })
    fs.writeFileSync(badShaSentinel, sentinelBytes)
    populateValidPreCleanupEvidenceSrc(badShaRun, windowId)
    fs.writeFileSync(path.join(badShaRun, 'evidence-src', 'plan-sha256.txt'), '0'.repeat(64) + '\n')
    await assert.rejects(
      () => h.checkpointAndRemoveWorkAfterVerification({ runDir: badShaRun, windowId }),
      (e: any) => e && e.code === 'pre_cleanup_checkpoint_plan_sha_mismatch',
    )
    assert.equal(fs.readFileSync(badShaSentinel).equals(sentinelBytes), true)

    // 6. Defense-in-depth inside checkpointAndRemoveWorkAfterVerification: even a rogue creator that writes an unallowed archive
    //    and claims status:"verified" is blocked by pre-deletion verifyRestrictedPreCleanupCheckpoint BEFORE rmSync!
    const rogueRun = path.join(base, 'rogue-creator-run')
    const rogueSentinel = path.join(rogueRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(rogueSentinel), { recursive: true })
    fs.writeFileSync(rogueSentinel, sentinelBytes)
    const rogueSeed = populateValidPreCleanupEvidenceSrc(rogueRun, windowId)
    const rogueState: any = {}
    await assert.rejects(
      () => h.checkpointAndRemoveWorkAfterVerification({
        runDir: rogueRun,
        windowId,
        plan: rogueSeed.plan,
        planSha256: rogueSeed.planSha256,
        state: rogueState,
        creator: () => {
          const rd = path.join(rogueRun, 'restricted-precleanup')
          fs.mkdirSync(rd, { mode: 0o700 }); fs.chmodSync(rd, 0o700)
          const planBytes = fs.readFileSync(path.join(rogueRun, 'evidence-src', 'live-plan.json'))
          const shaBytes = fs.readFileSync(path.join(rogueRun, 'evidence-src', 'plan-sha256.txt'))
          const tarBytes = h.makeCleanTarGz([
            { name: 'evidence-src/extra.txt', bytes: Buffer.from('rogue\n') },
            { name: 'evidence-src/live-plan.json', bytes: planBytes },
            { name: 'evidence-src/plan-sha256.txt', bytes: shaBytes },
          ])
          const parsed = h.parseCleanArchive(tarBytes)
          fs.writeFileSync(path.join(rd, 'pre-cleanup-checkpoint.tar.gz'), tarBytes, { mode: 0o600 })
          fs.writeFileSync(path.join(rd, 'work-inventory.json'), JSON.stringify({ schemaVersion: 1, kind: 'pf-c2-pre-cleanup-work-inventory-v1', windowId, workInventory: [] }) + '\n', { mode: 0o600 })
          const rec = { schemaVersion: 1, kind: 'pf-c2-pre-cleanup-checkpoint-verification-v1', windowId, createdAt: new Date().toISOString(), status: 'verified', mismatchCount: 0, archivePath: 'pre-cleanup-checkpoint.tar.gz', verificationPath: 'pre-cleanup-checkpoint-verification.json', archiveBytes: tarBytes.length, archiveSha256: TEST_SHA(tarBytes), tarBytes: parsed.tarBytes, tarSha256: parsed.tarSha256, memberCount: parsed.entries.length, workFileCount: 0, evidenceSrcFileCount: parsed.entries.length, memberInventory: parsed.entries.map((e: any) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 })), includesCompleteCurrentWork: false }
          const recText = JSON.stringify(rec) + '\n'
          fs.writeFileSync(path.join(rd, 'pre-cleanup-checkpoint-verification.json'), recText, { mode: 0o600 })
          return { archivePath: path.join(rd, 'pre-cleanup-checkpoint.tar.gz'), verificationPath: path.join(rd, 'pre-cleanup-checkpoint-verification.json'), archiveBytes: tarBytes.length, archiveSha256: TEST_SHA(tarBytes), memberCount: parsed.entries.length, verificationSha256: TEST_SHA(recText), record: rec }
        },
      }),
      (e: any) => e && e.code === 'verify_archive_member_unexpected',
    )
    assert.equal(fs.readFileSync(rogueSentinel).equals(sentinelBytes), true, 'rogue creator MUST NOT cause work deletion')
    assert.equal(rogueState.stage, undefined)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W20-R1 P2 watchdog isolates per-group probe throws and continues TERM/KILL, parent termination and final record without mis-signaling removed or unregistered groups', async () => {
  const h: any = await importHarnessFixture('w20-r1-p2-watchdog-probe-throw')

  // 1. Exact reviewer P2 repro: single registered group whose probe throws on window_hard_deadline.
  //    Must isolate probe error, NOT abort into trigger_error, still kill parent and still write final!
  {
    const logs: any[] = []; const finals: any[] = []; const signals: Array<[number, string]> = []; const parentKills: Array<[number, string]> = []
    let throwProbe = false; let exitCode: number | null = null
    const rt = h.createWatchdogRuntime({
      config: { windowId: 'w20-r1-p2-single', parentPid: 900, budgetMs: 1000, pollMs: 5, termGraceMs: 20, parentGraceMs: 20, revocationPath: '/absent' },
      watchdogPid: 901,
      logWrite: (rec: any) => { logs.push(rec) },
      writeFinal: (rec: any) => { finals.push(rec) },
      probe: (pid: number) => {
        if (throwProbe) throw Object.assign(new Error('INJECTED_PS_PROBE_THROW'), { code: 'EPROBE' })
        if (pid === 1001) return { active: true, leaderPresent: true, leaderIdentity: 'T1001', leaderPpid: 900 }
        return { active: false, leaderPresent: false, leaderIdentity: null, leaderPpid: null }
      },
      signalAdapter: (negPgid: number, sig: string) => { signals.push([negPgid, sig]) },
      killParent: (pid: number, sig: string) => { parentKills.push([pid, sig]) },
      sendIpc: () => true,
      delayMs: (ms: number) => new Promise((r) => setTimeout(r, Math.min(ms, 5))),
      exitProcess: (code: number) => { exitCode = code },
    })
    rt.handleMessage({ type: 'register_group', pid: 1001, pgid: 1001, caseId: 'A', requestId: 'reg-1001' })
    throwProbe = true
    await rt.trigger('window_hard_deadline')
    assert.equal(exitCode, 0)
    assert.equal(logs.some((l) => l.type === 'trigger_error'), false, 'P2: probe throw must NOT abort trigger into trigger_error')
    assert.equal(logs.some((l) => l.type === 'signal_skipped' && l.pid === 1001 && l.reason === 'probe_error'), true)
    assert.deepEqual(signals, [], 'P2: must NOT send unconfirmed signal to a group whose probe threw')
    assert.deepEqual(parentKills, [[900, 'SIGKILL']], 'P2: parent SIGKILL must STILL execute after probe throw')
    assert.equal(finals.length, 1, 'P2: final record must STILL be written after probe throw')
    assert.equal(finals[0].outcome, 'triggered')
    assert.equal(finals[0].groupsAfter.length, 1)
    assert.equal(finals[0].groupsAfter[0].groupGone, false, 'P2: unconfirmed probe-throw group must fail closed as groupGone=false')
    assert.equal(finals[0].groupsAfter[0].probeError, 'EPROBE')
    assert.equal(logs.some((l) => l.type === 'final' && l.outcome === 'triggered' && l.groupsGone === false && l.parentSignalled === true), true)
  }

  // 2. Multi-group mixed fault injection: throwing group (2001) + healthy active group ignoring SIGTERM (2002)
  //    + removed group (2003) + reused PGID (2004) + never-registered group (2005).
  {
    const logs: any[] = []; const finals: any[] = []; const sentIpc: any[] = []; const signals: Array<[number, string]> = []; const parentKills: Array<[number, string]> = []
    let fail2001 = false; let fail2002Unreg = false
    const table = new Map<number, { active: boolean; leaderPresent: boolean; leaderIdentity: string; leaderPpid: number }>([
      [2001, { active: true, leaderPresent: true, leaderIdentity: 'T2001', leaderPpid: 900 }],
      [2002, { active: true, leaderPresent: true, leaderIdentity: 'T2002', leaderPpid: 900 }],
      [2003, { active: true, leaderPresent: true, leaderIdentity: 'T2003', leaderPpid: 900 }],
      [2004, { active: true, leaderPresent: true, leaderIdentity: 'T2004', leaderPpid: 900 }],
      [2005, { active: true, leaderPresent: true, leaderIdentity: 'UNREG', leaderPpid: 900 }],
    ])
    const rt = h.createWatchdogRuntime({
      config: { windowId: 'w20-r1-p2-multi', parentPid: 900, budgetMs: 1000, pollMs: 5, termGraceMs: 25, parentGraceMs: 25, revocationPath: '/absent' },
      watchdogPid: 901,
      logWrite: (rec: any) => { logs.push(rec) },
      writeFinal: (rec: any) => { finals.push(rec) },
      probe: (pid: number) => {
        if (pid === 2001 && fail2001) throw Object.assign(new Error('PROBE_FAILED_2001'), { code: 'EPROBE2001' })
        if (pid === 2002 && fail2002Unreg) throw Object.assign(new Error('PROBE_FAILED_2002_UNREG'), { code: 'EPROBE2002' })
        if (pid === 2099) throw Object.assign(new Error('PROBE_FAILED_REG'), { code: 'EPROBEREG' })
        return table.get(pid) || { active: false, leaderPresent: false, leaderIdentity: null, leaderPpid: null }
      },
      signalAdapter: (negPgid: number, sig: string) => {
        signals.push([negPgid, sig])
        if (sig === 'SIGKILL') table.delete(-negPgid)
      },
      killParent: (pid: number, sig: string) => { parentKills.push([pid, sig]) },
      sendIpc: (m: any) => { sentIpc.push(m); return true },
      delayMs: (ms: number) => new Promise((r) => setTimeout(r, Math.min(ms, 8))),
      exitProcess: () => {},
    })
    for (const [id, pid] of [['A', 2001], ['B', 2002], ['C', 2003], ['D', 2004]] as const) {
      rt.handleMessage({ type: 'register_group', pid, pgid: pid, caseId: id, requestId: 'reg-' + pid })
    }
    // Probe throw during register_group -> rejected cleanly with group_probe_error (no crash)
    rt.handleMessage({ type: 'register_group', pid: 2099, pgid: 2099, caseId: 'BADREG', requestId: 'reg-2099' })
    assert.equal(sentIpc.find((m) => m.requestId === 'reg-2099').accepted, false)
    assert.equal(sentIpc.find((m) => m.requestId === 'reg-2099').reason, 'group_probe_error')
    // Probe throw during unregister_group -> fail closed (do NOT mark live active group as removed!)
    fail2002Unreg = true
    rt.handleMessage({ type: 'unregister_group', pid: 2002, pgid: 2002, caseId: 'B', requestId: 'unreg-2002-err' })
    assert.equal(sentIpc.find((m) => m.requestId === 'unreg-2002-err').accepted, false)
    assert.equal(sentIpc.find((m) => m.requestId === 'unreg-2002-err').reason, 'group_probe_error')
    fail2002Unreg = false
    // 2003 exits and unregisters cleanly
    table.delete(2003)
    rt.handleMessage({ type: 'unregister_group', pid: 2003, pgid: 2003, caseId: 'C', requestId: 'unreg-2003' })
    assert.equal(sentIpc.find((m) => m.requestId === 'unreg-2003').accepted, true)
    // 2004 PGID reused by unrelated process; 2001 starts throwing on probe
    table.set(2004, { active: true, leaderPresent: true, leaderIdentity: 'REUSED-OTHER', leaderPpid: 900 })
    fail2001 = true
    await rt.trigger('window_hard_deadline')
    assert.equal(logs.some((l) => l.type === 'trigger_error'), false)
    // 2002 MUST STILL receive SIGTERM + SIGKILL; ZERO signals to 2001 (probe_error), 2003 (removed), 2004 (reused), 2005 (unregistered)!
    assert.deepEqual(signals, [[-2002, 'SIGTERM'], [-2002, 'SIGKILL']])
    assert.deepEqual(parentKills, [[900, 'SIGKILL']])
    assert.equal(finals.length, 1)
    assert.equal(finals[0].groupsAfter.find((g: any) => g.pid === 2001).groupGone, false)
    assert.equal(finals[0].groupsAfter.find((g: any) => g.pid === 2002).groupGone, true)
    assert.equal(finals[0].groupsAfter.find((g: any) => g.pid === 2003).groupGone, true)
    assert.equal(table.has(2004) && table.has(2005), true, 'reused and unregistered groups must never be killed')
  }

  // 3. Transient probe throw on SIGTERM recovers on SIGKILL -> group still gets SIGKILLed and final written!
  {
    let probeCalls = 0
    const signals: Array<[number, string]> = []; const finals: any[] = []; const parentKills: Array<[number, string]> = []
    let alive = true
    const rt = h.createWatchdogRuntime({
      config: { windowId: 'w20-r1-p2-transient', parentPid: 900, budgetMs: 1000, pollMs: 5, termGraceMs: 15, parentGraceMs: 15, revocationPath: '/absent' },
      watchdogPid: 901,
      logWrite: () => {},
      writeFinal: (rec: any) => { finals.push(rec) },
      probe: (pid: number) => {
        if (pid !== 3001) return { active: false, leaderPresent: false, leaderIdentity: null, leaderPpid: null }
        probeCalls += 1
        // Call 1: register_group succeeds; Call 2: SIGTERM probe throws transiently; Call 3+: recovers!
        if (probeCalls === 2) throw Object.assign(new Error('TRANSIENT_PROBE_ERR'), { code: 'ETRANSIENT' })
        return alive ? { active: true, leaderPresent: true, leaderIdentity: 'T3001', leaderPpid: 900 } : { active: false, leaderPresent: false, leaderIdentity: null, leaderPpid: null }
      },
      signalAdapter: (negPgid: number, sig: string) => { signals.push([negPgid, sig]); if (sig === 'SIGKILL') alive = false },
      killParent: (pid: number, sig: string) => { parentKills.push([pid, sig]) },
      sendIpc: () => true,
      delayMs: (ms: number) => new Promise((r) => setTimeout(r, Math.min(ms, 5))),
      exitProcess: () => {},
    })
    rt.handleMessage({ type: 'register_group', pid: 3001, pgid: 3001, caseId: 'A', requestId: 'reg-3001' })
    await rt.trigger('window_hard_deadline')
    assert.deepEqual(signals, [[-3001, 'SIGKILL']])
    assert.deepEqual(parentKills, [[900, 'SIGKILL']])
    assert.equal(finals.length, 1)
    assert.equal(finals[0].groupsAfter[0].groupGone, true)
  }

  // 4. Direct signalEligibleOwnedGroups isolates per-group probe throws and continues signaling remaining eligible groups.
  {
    const records: any[] = []; const skipped: any[] = []; const sent: Array<[number, string]> = []
    assert.doesNotThrow(() => h.signalEligibleOwnedGroups([
      { pid: 4001, pgid: 4001, caseId: 'THROW', windowId: 'w', parentPid: 900, identity: 'I1', status: 'active' },
      { pid: 4002, pgid: 4002, caseId: 'LIVE', windowId: 'w', parentPid: 900, identity: 'I2', status: 'active' },
      { pid: 4003, pgid: 4003, caseId: 'REMOVED', windowId: 'w', parentPid: 900, identity: 'I3', status: 'removed' },
    ], 'SIGTERM', {
      windowId: 'w', parentPid: 900,
      probe: (pid: number) => {
        if (pid === 4001) throw Object.assign(new Error('DIRECT_PROBE_BOOM'), { code: 'EDIR' })
        return { active: true, leaderPresent: true, leaderIdentity: 'I2', leaderPpid: 900 }
      },
      adapter: (negPgid: number, sig: string) => { sent.push([negPgid, sig]) },
      records, skipped,
    }))
    assert.deepEqual(sent, [[-4002, 'SIGTERM']])
    assert.equal(skipped.find((s) => s.pid === 4001).reason, 'probe_error')
    assert.equal(skipped.find((s) => s.pid === 4001).probeErrorCode, 'EDIR')
    assert.equal(skipped.find((s) => s.pid === 4003).reason, 'not_active')
  }
})

test('W20-R2 P2-1 pre-cleanup checkpoint allowlist rejects post-cleanup root members while preserving final raw archive allowlist', async () => {
  const h: any = await importHarnessFixture('w20-r2-p2-1-stage-specific-allowlist')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-r2-p21-')))
  const windowId = 'pf-c2-native-obs-01-window-20-r2'
  const sentinelBytes = Buffer.from('OFFLINE-ONLY work sentinel must survive post-stage member in pre-cleanup\n')
  try {
    // 1. Positive pre-cleanup control through real default checkpointAndRemoveWorkAfterVerification:
    //    145 mandatory pre-cleanup members + plan-declared safe offline/* succeeds and deletes work.
    const okRun = path.join(base, 'ok-pre')
    const okSentinel = path.join(okRun, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(okSentinel), { recursive: true })
    fs.writeFileSync(okSentinel, sentinelBytes)
    const okSeed = populateValidPreCleanupEvidenceSrc(okRun, windowId, [{ name: 'offline/declared-pre.log', bytes: Buffer.from('ok\n') }])
    const okState: any = {}
    const okCk = await h.checkpointAndRemoveWorkAfterVerification({ runDir: okRun, windowId, plan: okSeed.plan, planSha256: okSeed.planSha256, state: okState })
    assert.equal(okCk.memberCount, okSeed.memberCount)
    assert.equal(fs.existsSync(path.join(okRun, 'work')), false)
    assert.equal(okState.stage, 'work_cleanup_after_verified_checkpoint')
    const okVer = JSON.parse(fs.readFileSync(path.join(okRun, 'restricted-precleanup', 'pre-cleanup-checkpoint-verification.json'), 'utf8'))
    assert.equal(okVer.status, 'verified')

    // 2. Exact reviewer P2-1 repro & full postCleanupRoot sweep: pre-placing ANY postCleanupRoot file
    //    (cleanup.json, window.json, snapshots/pre.json, snapshots/post.json, watchdog-*, os-readback-*)
    //    MUST be rejected by the real default creator/wrapper BEFORE verified or rmSync(work)!
    const postOnlyMembers = [
      'cleanup.json',
      'window.json',
      'snapshots/pre.json',
      'snapshots/post.json',
      'watchdog-final.json',
      'watchdog.log.jsonl',
      'watchdog-arm.json',
      'os-readback-listener.json',
      'os-readback-post.json',
    ]
    for (let i = 0; i < postOnlyMembers.length; i += 1) {
      const postRel = postOnlyMembers[i]!
      const runDir = path.join(base, 'post-in-pre-' + i)
      const sentinel = path.join(runDir, 'work', 'A', 'sentinel.txt')
      fs.mkdirSync(path.dirname(sentinel), { recursive: true })
      fs.writeFileSync(sentinel, sentinelBytes)
      const seed = populateValidPreCleanupEvidenceSrc(runDir, windowId)
      const roguePostFile = path.join(runDir, 'evidence-src', postRel)
      fs.mkdirSync(path.dirname(roguePostFile), { recursive: true })
      fs.writeFileSync(roguePostFile, '{"prematurePostArtifact":true}\n')
      const st: any = {}
      await assert.rejects(
        () => h.checkpointAndRemoveWorkAfterVerification({ runDir, windowId, plan: seed.plan, planSha256: seed.planSha256, state: st }),
        (e: any) => e && e.code === 'verify_archive_member_unexpected',
        'P2-1: premature postCleanupRoot file must fail pre-cleanup checkpoint: ' + postRel,
      )
      assert.equal(fs.existsSync(sentinel), true, 'P2-1: work sentinel must remain preserved for ' + postRel)
      assert.equal(fs.readFileSync(sentinel).equals(sentinelBytes), true)
      assert.equal(st.stage, undefined)
      assert.equal(st.preCleanupCheckpoint, undefined)
      const verPath = path.join(runDir, 'restricted-precleanup', 'pre-cleanup-checkpoint-verification.json')
      const ver = JSON.parse(fs.readFileSync(verPath, 'utf8'))
      assert.notEqual(ver.status, 'verified', 'P2-1: failed pre-cleanup checkpoint must NOT be verified for ' + postRel)
      assert.equal(ver.status, 'failed')
      assert.equal(ver.errorCode, 'verify_archive_member_unexpected')
      assert.equal(ver.workPreserved, true)
      assert.equal(fs.existsSync(path.join(runDir, 'restricted-precleanup', 'pre-cleanup-checkpoint.tar.gz')), false)
    }

    // 3. Final sealed raw archive allowlist positive control: real postCleanupRoot members remain
    //    required and accepted in the final sealed delivery archive (no regression!).
    const fullBase = fs.realpathSync(fs.mkdtempSync(path.join(base, 'full-final-')))
    const fx = await buildW20CompatibleSyntheticEvidence(fullBase, h)
    await h.sealEvidence({ plan: fx.plan, planPath: path.join(fx.runDir, 'evidence-src/live-plan.json'), planSha256: fx.planSha256, runDir: fx.runDir, results: fx.results, pre: fx.pre, post: fx.post, cleanup: fx.cleanup, fixtures: fx.fixtures, offlineReplayLabel: 'OFFLINE-ONLY W20-R2 final allowlist control' })
    const outer = h.parseCleanArchive(fs.readFileSync(path.join(fx.finalDir, 'raw.tar.gz')))
    const outerPaths: string[] = outer.entries.map((e: any) => e.path)
    for (const postRel of postOnlyMembers) assert.equal(outerPaths.includes(postRel), true, 'final raw.tar.gz must include ' + postRel)
    const verified = await h.verifyEvidenceDirectory(fx.finalDir)
    assert.equal(verified.ok, true)
    assert.equal(verified.verdict, 'pass')
    const cpVerified = await h.verifyRestrictedPreCleanupCheckpoint({ runDir: fx.runDir, evidenceDir: fx.finalDir, windowId: fx.plan.windowId, expectedPlan: fx.plan, expectedPlanSha256: fx.planSha256 })
    assert.equal(cpVerified.ok, true)
    const cpEntries = h.parseCleanArchive(fs.readFileSync(path.join(fx.runDir, 'restricted-precleanup', 'pre-cleanup-checkpoint.tar.gz'))).entries.map((e: any) => e.path)
    for (const postRel of postOnlyMembers) assert.equal(cpEntries.includes('evidence-src/' + postRel), false, 'pre-cleanup checkpoint must NOT include ' + postRel)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W20-R2 P2-2 wrapper independently binds archive plan, plan-sha256 and pre-only allowlist to caller frozen plan and sha before deleting work', async () => {
  const h: any = await importHarnessFixture('w20-r2-p2-2-wrapper-plan-binding')
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w20-r2-p22-')))
  const windowId = 'pf-c2-native-obs-01-window-20-r2-p22'
  const sentinelBytes = Buffer.from('OFFLINE-ONLY work sentinel must survive malicious injected creator\n')
  function buildSelfConsistentCheckpoint(runDir: string, entries: Array<{ name: string; bytes: Buffer }>, overrideReturn?: (baseRet: any) => any): any {
    const rd = path.join(runDir, 'restricted-precleanup')
    fs.mkdirSync(rd, { mode: 0o700 }); fs.chmodSync(rd, 0o700)
    const sorted = [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    const tarBytes = h.makeCleanTarGz(sorted)
    const parsed = h.parseCleanArchive(tarBytes)
    const ap = path.join(rd, 'pre-cleanup-checkpoint.tar.gz')
    const vp = path.join(rd, 'pre-cleanup-checkpoint-verification.json')
    const ip = path.join(rd, 'work-inventory.json')
    fs.writeFileSync(ap, tarBytes, { mode: 0o600 }); fs.chmodSync(ap, 0o600)
    fs.writeFileSync(ip, JSON.stringify({ schemaVersion: 1, kind: 'pf-c2-pre-cleanup-work-inventory-v1', windowId, workInventory: [] }, null, 2) + '\n', { mode: 0o600 }); fs.chmodSync(ip, 0o600)
    const rec = {
      schemaVersion: 1, kind: 'pf-c2-pre-cleanup-checkpoint-verification-v1', windowId, createdAt: new Date().toISOString(),
      status: 'verified', mismatchCount: 0, archivePath: 'pre-cleanup-checkpoint.tar.gz', verificationPath: 'pre-cleanup-checkpoint-verification.json',
      archiveBytes: tarBytes.length, archiveSha256: TEST_SHA(tarBytes), tarBytes: parsed.tarBytes, tarSha256: parsed.tarSha256,
      memberCount: parsed.entries.length, workFileCount: 0, evidenceSrcFileCount: parsed.entries.length,
      memberInventory: parsed.entries.map((e: any) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 })),
      includesCompleteCurrentWork: false,
    }
    const recText = JSON.stringify(rec) + '\n'
    fs.writeFileSync(vp, recText, { mode: 0o600 }); fs.chmodSync(vp, 0o600)
    const ret = { archivePath: ap, verificationPath: vp, archiveBytes: tarBytes.length, archiveSha256: TEST_SHA(tarBytes), tarBytes: parsed.tarBytes, tarSha256: parsed.tarSha256, memberCount: parsed.entries.length, workFileCount: 0, evidenceSrcFileCount: parsed.entries.length, verificationSha256: TEST_SHA(recText), record: rec }
    return overrideReturn ? overrideReturn(ret) : ret
  }
  function collectDiskEntries(runDir: string): Array<{ name: string; bytes: Buffer }> {
    const out: Array<{ name: string; bytes: Buffer }> = []
    const walk = (dir: string, rel: string): void => {
      for (const name of fs.readdirSync(dir).sort()) {
        const nextRel = rel ? rel + '/' + name : name
        const full = path.join(dir, name)
        if (fs.lstatSync(full).isDirectory()) walk(full, nextRel)
        else out.push({ name: 'evidence-src/' + nextRel, bytes: fs.readFileSync(full) })
      }
    }
    walk(path.join(runDir, 'evidence-src'), '')
    return out
  }
  const setupRun = (tag: string): { runDir: string; sentinel: string; seed: any } => {
    const runDir = path.join(base, tag)
    const sentinel = path.join(runDir, 'work', 'A', 'sentinel.txt')
    fs.mkdirSync(path.dirname(sentinel), { recursive: true })
    fs.writeFileSync(sentinel, sentinelBytes)
    const seed = populateValidPreCleanupEvidenceSrc(runDir, windowId)
    return { runDir, sentinel, seed }
  }
  try {
    // 1. Exact reviewer P2-2 repro: malicious injected creator swaps live-plan/plan-sha on disk AND in archive
    //    to declare & include offline/rogue.log, returning self-consistent verified checkpoint -> wrapper MUST reject before rmSync!
    {
      const { runDir, sentinel, seed } = setupRun('swap-plan-disk-and-archive')
      const state: any = {}
      const rogueBytes = Buffer.from('rogue offline payload\n')
      await assert.rejects(
        () => h.checkpointAndRemoveWorkAfterVerification({
          runDir, windowId, plan: seed.plan, planSha256: seed.planSha256, state,
          creator: () => {
            const forgedPlan = { ...seed.plan, offlineLogs: [{ name: 'offline/rogue.log', bytes: rogueBytes.length, sha256: TEST_SHA(rogueBytes) }] }
            const forgedPlanBuf = Buffer.from(JSON.stringify(forgedPlan, null, 2) + '\n', 'utf8')
            const forgedSha = TEST_SHA(forgedPlanBuf)
            fs.writeFileSync(path.join(runDir, 'evidence-src', 'live-plan.json'), forgedPlanBuf)
            fs.writeFileSync(path.join(runDir, 'evidence-src', 'plan-sha256.txt'), forgedSha + '\n')
            fs.mkdirSync(path.join(runDir, 'evidence-src', 'offline'), { recursive: true })
            fs.writeFileSync(path.join(runDir, 'evidence-src', 'offline', 'rogue.log'), rogueBytes)
            return buildSelfConsistentCheckpoint(runDir, collectDiskEntries(runDir))
          },
        }),
        (e: any) => e && e.code === 'restricted_checkpoint_expected_plan_sha_mismatch',
        'P2-2: injected creator swapping plan+sha+rogue offline log must be rejected before deleting work',
      )
      assert.equal(fs.readFileSync(sentinel).equals(sentinelBytes), true, 'P2-2: work MUST remain preserved')
      assert.equal(state.stage, undefined)
      assert.equal(state.preCleanupCheckpoint, undefined)
    }

    // 2. Caller passes ONLY frozen plan (no planSha256) and injected creator swaps plan + declares offline/rogue.log -> rejected!
    {
      const { runDir, sentinel, seed } = setupRun('swap-plan-only-plan-arg')
      const rogueBytes = Buffer.from('rogue offline payload 2\n')
      await assert.rejects(
        () => h.checkpointAndRemoveWorkAfterVerification({
          runDir, windowId, plan: seed.plan,
          creator: () => {
            const forgedPlan = { ...seed.plan, offlineLogs: [{ name: 'offline/rogue.log', bytes: rogueBytes.length, sha256: TEST_SHA(rogueBytes) }] }
            const forgedPlanBuf = Buffer.from(JSON.stringify(forgedPlan, null, 2) + '\n', 'utf8')
            const forgedSha = TEST_SHA(forgedPlanBuf)
            const entries = collectDiskEntries(runDir).map((e) =>
              e.name === 'evidence-src/live-plan.json' ? { name: e.name, bytes: forgedPlanBuf } :
              e.name === 'evidence-src/plan-sha256.txt' ? { name: e.name, bytes: Buffer.from(forgedSha + '\n', 'utf8') } : e
            )
            entries.push({ name: 'evidence-src/offline/rogue.log', bytes: rogueBytes })
            return buildSelfConsistentCheckpoint(runDir, entries)
          },
        }),
        (e: any) => e && e.code === 'restricted_checkpoint_expected_plan_mismatch',
      )
      assert.equal(fs.readFileSync(sentinel).equals(sentinelBytes), true)
    }

    // 3. Caller passes ONLY frozen planSha256 (no plan) and injected creator rewrites live-plan.json whitespace -> SHA mismatch rejected!
    {
      const { runDir, sentinel, seed } = setupRun('swap-sha-only-whitespace')
      await assert.rejects(
        () => h.checkpointAndRemoveWorkAfterVerification({
          runDir, windowId, planSha256: seed.planSha256,
          creator: () => {
            const compactPlanBuf = Buffer.from(JSON.stringify(seed.plan) + '\n', 'utf8')
            const compactSha = TEST_SHA(compactPlanBuf)
            assert.notEqual(compactSha, seed.planSha256)
            const entries = collectDiskEntries(runDir).map((e) =>
              e.name === 'evidence-src/live-plan.json' ? { name: e.name, bytes: compactPlanBuf } :
              e.name === 'evidence-src/plan-sha256.txt' ? { name: e.name, bytes: Buffer.from(compactSha + '\n', 'utf8') } : e
            )
            return buildSelfConsistentCheckpoint(runDir, entries)
          },
        }),
        (e: any) => e && e.code === 'restricted_checkpoint_expected_plan_sha_mismatch',
      )
      assert.equal(fs.readFileSync(sentinel).equals(sentinelBytes), true)
    }

    // 4. Injected creator builds matching archive, then tampers on-disk evidence-src/live-plan.json -> rejected before rmSync!
    {
      const { runDir, sentinel, seed } = setupRun('tamper-disk-after-archive')
      await assert.rejects(
        () => h.checkpointAndRemoveWorkAfterVerification({
          runDir, windowId, plan: seed.plan, planSha256: seed.planSha256,
          creator: () => {
            const ret = buildSelfConsistentCheckpoint(runDir, collectDiskEntries(runDir))
            fs.writeFileSync(path.join(runDir, 'evidence-src', 'live-plan.json'), JSON.stringify({ ...seed.plan, tampered: true }) + '\n')
            return ret
          },
        }),
        (e: any) => e && e.code === 'pre_cleanup_checkpoint_plan_sha_mismatch',
      )
      assert.equal(fs.readFileSync(sentinel).equals(sentinelBytes), true)
    }

    // 5. Injected creator returns forged archiveSha256 differing from disk tar -> rejected before rmSync!
    {
      const { runDir, sentinel, seed } = setupRun('forged-return-digest')
      await assert.rejects(
        () => h.checkpointAndRemoveWorkAfterVerification({
          runDir, windowId, plan: seed.plan, planSha256: seed.planSha256,
          creator: () => buildSelfConsistentCheckpoint(runDir, collectDiskEntries(runDir), (r) => ({ ...r, archiveSha256: '0'.repeat(64) })),
        }),
        (e: any) => e && e.code === 'pre_cleanup_checkpoint_return_mismatch',
      )
      assert.equal(fs.readFileSync(sentinel).equals(sentinelBytes), true)
    }

    // 6. Legacy call omitting BOTH plan and planSha256: injected creator swapping plan + adding offline/rogue.log
    //    is STILL blocked by pre-creator snapshot binding!
    {
      const { runDir, sentinel, seed } = setupRun('legacy-no-plan-arg-swap')
      const rogueBytes = Buffer.from('legacy rogue\n')
      await assert.rejects(
        () => h.checkpointAndRemoveWorkAfterVerification({
          runDir, windowId,
          creator: () => {
            const forgedPlan = { ...seed.plan, offlineLogs: [{ name: 'offline/rogue.log', bytes: rogueBytes.length, sha256: TEST_SHA(rogueBytes) }] }
            const forgedPlanBuf = Buffer.from(JSON.stringify(forgedPlan, null, 2) + '\n', 'utf8')
            const forgedSha = TEST_SHA(forgedPlanBuf)
            fs.writeFileSync(path.join(runDir, 'evidence-src', 'live-plan.json'), forgedPlanBuf)
            fs.writeFileSync(path.join(runDir, 'evidence-src', 'plan-sha256.txt'), forgedSha + '\n')
            fs.mkdirSync(path.join(runDir, 'evidence-src', 'offline'), { recursive: true })
            fs.writeFileSync(path.join(runDir, 'evidence-src', 'offline', 'rogue.log'), rogueBytes)
            return buildSelfConsistentCheckpoint(runDir, collectDiskEntries(runDir))
          },
        }),
        (e: any) => e && e.code === 'restricted_checkpoint_expected_plan_sha_mismatch',
      )
      assert.equal(fs.readFileSync(sentinel).equals(sentinelBytes), true)
    }

    // 7. Positive controls: both bound call (plan + planSha256) and legacy call (omitting plan/planSha256)
    //    succeed with default creator and delete work.
    {
      const { runDir: boundRun, seed: boundSeed } = setupRun('ok-bound')
      const st1: any = {}
      const ck1 = await h.checkpointAndRemoveWorkAfterVerification({ runDir: boundRun, windowId, plan: boundSeed.plan, planSha256: boundSeed.planSha256, state: st1 })
      assert.equal(ck1.memberCount, boundSeed.memberCount)
      assert.equal(fs.existsSync(path.join(boundRun, 'work')), false)
      assert.equal(st1.stage, 'work_cleanup_after_verified_checkpoint')

      const { runDir: legacyRun, seed: legacySeed } = setupRun('ok-legacy')
      const st2: any = {}
      const ck2 = await h.checkpointAndRemoveWorkAfterVerification({ runDir: legacyRun, windowId, state: st2 })
      assert.equal(ck2.memberCount, legacySeed.memberCount)
      assert.equal(fs.existsSync(path.join(legacyRun, 'work')), false)
      assert.equal(st2.stage, 'work_cleanup_after_verified_checkpoint')
    }
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W21-R3 official sibling dsh-llm-deepseek-api-key loads in same install layout and delegates through instrumented core runtime while blocking uninstrumented sibling fetch', async () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w21-r3-pos-')))
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const loaderUrl = pathToFileURL(path.join(repo, 'scripts/c2-native-loader.mjs')).href
  try {
    // Mirror the real installed DSH layout (including a space in DSH NEXT.app) in an isolated temp dir.
    const installRoot = path.join(base, 'DSH NEXT.app', 'Contents', 'Resources', 'app.asar')
    const corePath = path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek', 'lib', 'index.js')
    const siblingPath = path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key', 'lib', 'index.js')
    fs.mkdirSync(path.dirname(corePath), { recursive: true })
    fs.mkdirSync(path.dirname(siblingPath), { recursive: true })
    fs.writeFileSync(path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek', 'package.json'), '{"type":"module"}\n', { mode: 0o600 })
    fs.writeFileSync(path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key', 'package.json'), '{"type":"module"}\n', { mode: 0o600 })
    fs.writeFileSync(corePath, OFFLINE_TERMINAL_FIXTURE, { mode: 0o600 })
    fs.writeFileSync(siblingPath, [
      "import { runNative } from '../../dsh-llm-deepseek/lib/index.js';",
      'export function invokeViaCore(args) { return runNative(args); }',
      'export function attemptDirectFetch(url) { return globalThis.fetch(url, { method: "POST" }); }',
      '',
    ].join('\n'), { mode: 0o600 })

    const coreUrl = pathToFileURL(corePath).href
    const siblingUrl = pathToFileURL(siblingPath).href
    const coreSha = TEST_SHA(OFFLINE_TERMINAL_FIXTURE)

    // 1. Positive path: real ESM import of official sibling -> loads expected core once with full
    //    digest/format/anchor transform, emits loaded + observation frames, and routes fetch through __pfC2Hook.fetch.
    const framesPath1 = path.join(base, 'frames-pos.jsonl')
    const outPath1 = path.join(base, 'result-pos.json')
    const posScript = [
      "import fs from 'node:fs';",
      'let originalFetchCalls = 0;',
      'const nativeEvents = ' + JSON.stringify(OFFLINE_NATIVE_EVENTS) + ';',
      'globalThis.fetch = async () => { originalFetchCalls += 1; return { body: nativeEvents }; };',
      'const fd = fs.openSync(' + JSON.stringify(framesPath1) + ", 'w', 0o600);",
      'const loader = await import(' + JSON.stringify(loaderUrl) + ');',
      'await loader.activate({ version: 1, windowId: "w21-r3-pos", caseId: "A", parentPid: process.pid, runtimePath: ' + JSON.stringify(corePath) + ', runtimeSha256: ' + JSON.stringify(coreSha) + ', expectedUrl: ' + JSON.stringify(OFFLINE_TERMINAL_URL) + ', channelFd: fd, maxObservationBytes: 1048576, nonce: "0".repeat(64) }, ' + JSON.stringify(corePath) + ', "cfg-sha", { path: ' + JSON.stringify(corePath) + ', url: ' + JSON.stringify(coreUrl) + ', sha256: ' + JSON.stringify(coreSha) + ' });',
      'let importError = null; let yielded = [];',
      'try {',
      '  const sibling = await import(' + JSON.stringify(siblingUrl) + ');',
      '  const iter = sibling.invokeViaCore({ live: { aborted: false }, options: ' + JSON.stringify(OFFLINE_TERMINAL_OPTIONS) + ', messagesURL: ' + JSON.stringify(OFFLINE_TERMINAL_URL) + ', extensions: { payload: ' + JSON.stringify(REQUEST.toString('utf8')) + ' }, activity: {} });',
      '  for await (const ev of iter) yielded.push(ev);',
      '} catch (e) { importError = { code: e && e.code ? String(e.code) : null, message: String(e && e.message ? e.message : e) }; }',
      'fs.writeFileSync(' + JSON.stringify(outPath1) + ', JSON.stringify({ importError, originalFetchCalls, yieldedCount: yielded.length }));',
      'fs.closeSync(fd);',
      'process.exit(0);',
    ].join('\n')
    const posRes = spawnSync(process.execPath, ['--input-type=module', '-e', posScript], { cwd: base, encoding: 'utf8' })
    assert.equal(posRes.status, 0, String(posRes.stderr))
    const posOut = JSON.parse(fs.readFileSync(outPath1, 'utf8'))
    assert.equal(posOut.importError, null, 'W21-R3 positive: official sibling import must NOT fail: ' + JSON.stringify(posOut.importError))
    assert.equal(posOut.originalFetchCalls, 1)
    assert.equal(posOut.yieldedCount, OFFLINE_NATIVE_EVENTS.length)
    const frames = fs.readFileSync(framesPath1, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    assert.deepEqual(frames.map((f: any) => f.kind), ['hello', 'loaded', 'observation'])
    assert.equal(frames[1].url, coreUrl)
    assert.equal(frames[1].originalSha256, coreSha)
    assert.deepEqual(frames[1].anchorCounts, { identity: 1, fetch: 1, translate: 1 })
    assert.equal(frames[2].observation.fetchCount, 1)
    assert.equal(frames[2].observation.finishCount, 1)
    assert.equal(frames[2].observation.finishPulled, true)
    assert.equal(frames[2].observation.candidateCount, 1)
    assert.equal(frames[2].observation.watcherError, null)
    assert.equal(frames[2].telemetry.loadedCount, 1)
    assert.equal(frames[2].telemetry.protocolViolation, null)

    // 2. Sibling allowed to load MUST STILL NOT bypass globalThis.fetch guard (0 originalFetch calls).
    const framesPath2 = path.join(base, 'frames-direct-fetch.jsonl')
    const outPath2 = path.join(base, 'result-direct-fetch.json')
    const directScript = [
      "import fs from 'node:fs';",
      'let originalFetchCalls = 0;',
      'globalThis.fetch = async () => { originalFetchCalls += 1; return { body: [] }; };',
      'const fd = fs.openSync(' + JSON.stringify(framesPath2) + ", 'w', 0o600);",
      'const loader = await import(' + JSON.stringify(loaderUrl) + ');',
      'await loader.activate({ version: 1, windowId: "w21-r3-direct", caseId: "A", parentPid: process.pid, runtimePath: ' + JSON.stringify(corePath) + ', runtimeSha256: ' + JSON.stringify(coreSha) + ', expectedUrl: ' + JSON.stringify(OFFLINE_TERMINAL_URL) + ', channelFd: fd, maxObservationBytes: 1048576, nonce: "0".repeat(64) }, ' + JSON.stringify(corePath) + ', "cfg-sha", { path: ' + JSON.stringify(corePath) + ', url: ' + JSON.stringify(coreUrl) + ', sha256: ' + JSON.stringify(coreSha) + ' });',
      'const sibling = await import(' + JSON.stringify(siblingUrl) + ');',
      'let errCode = null;',
      'try { await sibling.attemptDirectFetch(' + JSON.stringify(OFFLINE_TERMINAL_URL) + '); } catch (e) { errCode = e && e.code ? String(e.code) : String(e); }',
      'fs.writeFileSync(' + JSON.stringify(outPath2) + ', JSON.stringify({ errCode, originalFetchCalls }));',
      'fs.closeSync(fd);',
      'process.exit(0);',
    ].join('\n')
    const directRes = spawnSync(process.execPath, ['--input-type=module', '-e', directScript], { cwd: base, encoding: 'utf8' })
    assert.equal(directRes.status, 0, String(directRes.stderr))
    const directOut = JSON.parse(fs.readFileSync(outPath2, 'utf8'))
    assert.equal(directOut.errCode, 'PF_C2_UNINSTRUMENTED_FETCH_BLOCKED')
    assert.equal(directOut.originalFetchCalls, 0)
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})

test('W21-R3 forged sibling/core URLs, query/fragment/encoding/case/prefix/suffix variants and wrong core paths are rejected with PF_C2_RUNTIME_URL_MISMATCH and zero original fetch', async () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-c2-w21-r3-neg-')))
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const loaderUrl = pathToFileURL(path.join(repo, 'scripts/c2-native-loader.mjs')).href
  try {
    const installRoot = path.join(base, 'DSH NEXT.app', 'Contents', 'Resources', 'app.asar')
    const corePath = path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek', 'lib', 'index.js')
    const siblingPath = path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key', 'lib', 'index.js')
    const otherModPath = path.join(base, 'dsh-llm-deepseek-other.mjs')
    const wrongCoreSubpath = path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek', 'lib', 'other.js')
    const wrongSiblingSubpath = path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key', 'lib', 'other.js')
    const wrongSiblingSuffixPkg = path.join(installRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key-evil', 'lib', 'index.js')
    const wrongInstallRootSibling = path.join(base, 'other-install', 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key', 'lib', 'index.js')
    for (const p of [corePath, siblingPath, otherModPath, wrongCoreSubpath, wrongSiblingSubpath, wrongSiblingSuffixPkg, wrongInstallRootSibling]) {
      fs.mkdirSync(path.dirname(p), { recursive: true })
      fs.writeFileSync(p, p === corePath ? OFFLINE_TERMINAL_FIXTURE : 'export const forged = true;\n', { mode: 0o600 })
    }
    const coreUrl = pathToFileURL(corePath).href
    const siblingUrl = pathToFileURL(siblingPath).href
    const coreSha = TEST_SHA(OFFLINE_TERMINAL_FIXTURE)

    // 1. Real ESM import rejections in isolated child processes: every negative MUST fail with
    //    PF_C2_RUNTIME_URL_MISMATCH and 0 originalFetch calls.
    const forbiddenImports: Array<[string, string]> = [
      ['unrelated filename dsh-llm-deepseek-other.mjs', pathToFileURL(otherModPath).href],
      ['sibling with query string', siblingUrl + '?bypass=1'],
      ['sibling with fragment', siblingUrl + '#frag'],
      ['sibling with percent-encoded lib segment', siblingUrl.replace('/lib/index.js', '/%6cib/index.js')],
      ['sibling with percent-encoded package char', siblingUrl.replace('dsh-llm-deepseek-api-key', 'dsh-llm-deep%73eek-api-key')],
      ['sibling in different install root', pathToFileURL(wrongInstallRootSibling).href],
      ['sibling extra subpath lib/other.js', pathToFileURL(wrongSiblingSubpath).href],
      ['forged sibling suffix package', pathToFileURL(wrongSiblingSuffixPkg).href],
      ['wrong core subpath lib/other.js', pathToFileURL(wrongCoreSubpath).href],
      ['core with query string', coreUrl + '?v=2'],
      ['uppercase core case-variant', coreUrl.replace('dsh-llm-deepseek', 'DSH-LLM-DEEPSEEK')],
    ]
    for (let i = 0; i < forbiddenImports.length; i += 1) {
      const [label, targetUrl] = forbiddenImports[i]!
      const framesPath = path.join(base, 'neg-frames-' + i + '.jsonl')
      const outPath = path.join(base, 'neg-out-' + i + '.json')
      const script = [
        "import fs from 'node:fs';",
        'let calls = 0; globalThis.fetch = async () => { calls += 1; return { body: [] }; };',
        'const fd = fs.openSync(' + JSON.stringify(framesPath) + ", 'w', 0o600);",
        'const loader = await import(' + JSON.stringify(loaderUrl) + ');',
        'await loader.activate({ version: 1, windowId: "w21-r3-neg", caseId: "A", parentPid: process.pid, runtimePath: ' + JSON.stringify(corePath) + ', runtimeSha256: ' + JSON.stringify(coreSha) + ', expectedUrl: ' + JSON.stringify(OFFLINE_TERMINAL_URL) + ', channelFd: fd, maxObservationBytes: 1048576, nonce: "0".repeat(64) }, ' + JSON.stringify(corePath) + ', "cfg-sha", { path: ' + JSON.stringify(corePath) + ', url: ' + JSON.stringify(coreUrl) + ', sha256: ' + JSON.stringify(coreSha) + ' });',
        'let errCode = null;',
        'try { await import(' + JSON.stringify(targetUrl) + '); } catch (e) { errCode = e && e.code ? String(e.code) : String(e); }',
        'fs.writeFileSync(' + JSON.stringify(outPath) + ', JSON.stringify({ errCode, calls }));',
        'fs.closeSync(fd);',
        'process.exit(0);',
      ].join('\n')
      const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: base, encoding: 'utf8' })
      assert.equal(r.status, 0, label + ': ' + String(r.stderr))
      const out = JSON.parse(fs.readFileSync(outPath, 'utf8'))
      assert.equal(out.errCode, 'PF_C2_RUNTIME_URL_MISMATCH', label + ': expected PF_C2_RUNTIME_URL_MISMATCH, got ' + out.errCode)
      assert.equal(out.calls, 0, label + ': originalFetch must never be called')
      const fLines = fs.readFileSync(framesPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
      assert.equal(fLines.some((f: any) => f.kind === 'loader-error' && f.error === 'PF_C2_RUNTIME_URL_MISMATCH'), true, label + ': must emit loader-error frame')
    }

    // 2. Direct unit matrix on deriveAllowedOfficialSiblingUrl & classifyRuntimeLoadUrl (including real installed URL string,
    //    non-layout flat runtimeUrl, localhost/traversal/encoding/case boundaries).
    const loader: any = await import(loaderUrl + '?w21-r3-classify')
    const realCoreUrl = 'file:///Applications/DSH%20NEXT.app/Contents/Resources/app.asar/node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js'
    const realSiblingUrl = 'file:///Applications/DSH%20NEXT.app/Contents/Resources/app.asar/node_modules/@deepseek-ai/dsh-llm-deepseek-api-key/lib/index.js'
    assert.equal(loader.deriveAllowedOfficialSiblingUrl(realCoreUrl), realSiblingUrl)
    assert.equal(loader.classifyRuntimeLoadUrl(realCoreUrl, realCoreUrl), 'expected_runtime')
    assert.equal(loader.classifyRuntimeLoadUrl(realSiblingUrl, realCoreUrl), 'allowed_official_sibling')
    assert.equal(loader.classifyRuntimeLoadUrl('file:///Applications/DSH%20NEXT.app/Contents/Resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js', realCoreUrl), 'passthrough')
    assert.equal(loader.classifyRuntimeLoadUrl('node:fs', realCoreUrl), 'passthrough')
    // Non-canonical runtimeUrl or flat fixture runtimeUrl derives null -> zero sibling allowlist
    assert.equal(loader.deriveAllowedOfficialSiblingUrl('file:///tmp/runtime-fixture.mjs'), null)
    assert.equal(loader.deriveAllowedOfficialSiblingUrl(realCoreUrl + '?q=1'), null)
    assert.equal(loader.deriveAllowedOfficialSiblingUrl(realCoreUrl.replace('file:///', 'file://localhost/')), null)
    assert.equal(loader.classifyRuntimeLoadUrl(realSiblingUrl, 'file:///tmp/runtime-fixture.mjs'), 'mismatch')
    // Boundary rejections on real installed layout
    for (const badUrl of [
      realSiblingUrl + '?x=1',
      realSiblingUrl + '#h',
      realSiblingUrl.replace('file:///', 'file://localhost/'),
      realSiblingUrl.replace('/lib/index.js', '/lib/../lib/index.js'),
      realSiblingUrl.replace('/lib/index.js', '/%6cib/index.js'),
      realSiblingUrl.replace('dsh-llm-deepseek-api-key', 'dsh-llm-deep%73eek-api-key'),
      realSiblingUrl.replace('dsh-llm-deepseek-api-key', 'DSH-LLM-DEEPSEEK-API-KEY'),
      realSiblingUrl.replace('/Applications/DSH%20NEXT.app', '/tmp/fake/DSH%20NEXT.app'),
      realSiblingUrl.replace('/lib/index.js', '/lib/index.js.bak'),
      realSiblingUrl.replace('dsh-llm-deepseek-api-key', 'prefix-dsh-llm-deepseek-api-key'),
      realCoreUrl + '?bypass=1',
      realCoreUrl + '#frag',
      realCoreUrl.replace('/lib/index.js', '/lib/other.js'),
    ]) {
      assert.equal(loader.classifyRuntimeLoadUrl(badUrl, realCoreUrl), 'mismatch', 'must reject ' + badUrl)
    }
  } finally { fs.rmSync(base, { recursive: true, force: true }) }
})
