import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { errorCodeOf, wrapNativeIterator } from './c2-native-observer.ts'

const INSTALLED_RUNTIME = '/Applications/DSH NEXT.app/Contents/Resources/app.asar/node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js'
const EXPECTED_CORE_REL_SUFFIX = '/node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js'
const EXPECTED_API_KEY_SIBLING_REL_SUFFIX = '/node_modules/@deepseek-ai/dsh-llm-deepseek-api-key/lib/index.js'
const EXPECTED_RUNTIME_SHA = '01957ea15b98476d67b8c4e1f8bd1c48682ffdb6bc184e4afe42289a120a8782'
const IDENTITY_ANCHOR = "\t\t\t\tconst requestIdentity = {\n\t\t\t\t\tsignal: live,\n\t\t\t\t\t...options.sessionId === void 0 ? {} : { sessionId: String(options.sessionId) },\n\t\t\t\t\t...options.purpose === void 0 ? {} : { purpose: options.purpose }\n\t\t\t\t};"
const FETCH_ANCHOR = "\t\t\t\tconst response = await fetch(messagesURL, {"
const TRANSLATE_ANCHOR = "\t\t\t\tyield* translate(parseSse(response.body, activity), options.model);"
const HOOK_SYMBOL = Symbol.for('pf.c2.native.hook.v1')
const ACTIVE_CASES = new Set(['A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK'])

function sha256Bytes(value) { return createHash('sha256').update(value).digest('hex') }
function countOccurrences(source, needle) {
  let count = 0; let from = 0
  while (true) { const at = source.indexOf(needle, from); if (at < 0) break; count += 1; from = at + needle.length }
  return count
}
export function planNativeTransform(source) {
  if (typeof source !== 'string' || source.length === 0) throw new Error('PF_C2_TRANSFORM_INPUT')
  if (source.includes('__pfC2Hook')) throw new Error('PF_C2_TRANSFORM_ALREADY_PRESENT')
  const anchorCounts = {
    identity: countOccurrences(source, IDENTITY_ANCHOR),
    fetch: countOccurrences(source, FETCH_ANCHOR),
    translate: countOccurrences(source, TRANSLATE_ANCHOR),
  }
  if (anchorCounts.identity !== 1 || anchorCounts.fetch !== 1 || anchorCounts.translate !== 1) throw new Error('PF_C2_ANCHOR_DRIFT')
  let transformed = source.replace(IDENTITY_ANCHOR, IDENTITY_ANCHOR + '\n\t\t\t\t__pfC2Hook.captureIdentity(requestIdentity, options);')
  transformed = transformed.replace(FETCH_ANCHOR, '\t\t\t\tconst response = await __pfC2Hook.fetch(messagesURL, {')
  transformed = transformed.replace(TRANSLATE_ANCHOR, '\t\t\t\tyield* __pfC2Hook.wrapTranslate(translate(parseSse(response.body, activity), options.model), options);')
  transformed += '\nconst __pfC2Hook = globalThis[Symbol.for("pf.c2.native.hook.v1")];\n'
  if (countOccurrences(transformed, '__pfC2Hook') !== 4) throw new Error('PF_C2_TRANSFORM_INCOMPLETE')
  return { transformed, anchorCounts, originalBytes: Buffer.byteLength(source, 'utf8'), transformedBytes: Buffer.byteLength(transformed, 'utf8'), originalSha256: sha256Bytes(Buffer.from(source, 'utf8')), transformedSha256: sha256Bytes(Buffer.from(transformed, 'utf8')) }
}

export function writeBoundedObservation(fd, text, maxBytes) {
  try {
    if (!Number.isInteger(fd) || !Number.isInteger(maxBytes) || maxBytes <= 0) return { ok: false, code: 'invalid_argument' }
    const bytes = Buffer.isBuffer(text) ? text : Buffer.from(String(text), 'utf8')
    if (bytes.length > maxBytes) return { ok: false, code: 'oversize' }
    let offset = 0
    while (offset < bytes.length) {
      let written
      try { written = fs.writeSync(fd, bytes, offset, bytes.length - offset) } catch (error) { return { ok: false, code: errorCodeOf(error) ?? 'write_error' } }
      if (!(written > 0)) return { ok: false, code: 'short_write' }
      offset += written
    }
    return { ok: true, bytes: offset }
  } catch (error) { return { ok: false, code: errorCodeOf(error) ?? 'write_error' } }
}

const state = {
  active: false, cfg: null, configPath: null, configSha256: null, runtimeUrl: null,
  loadedCount: 0, loadedUrl: null, originalSha256: null, loadedSha256: null, anchorCounts: null,
  runtimeLoaded: false, fetchGuardInstalled: false,
  hits: { identity: 0, fetch: 0, translate: 0 },
  identityCount: 0, fetchCount: 0, translateCount: 0, candidateCount: 0, finishCount: 0,
  finishPulled: false, finishReasonKind: null, observedTrajectory: [],
  requestIdentitySessionId: null, originalRequestIdentitySessionId: null, sidObservation: null,
  optionsAtSend: null, optionsAtFinish: null, optionsAtDone: null, optionsRef: null,
  finishSampleCount: 0, doneSampleCount: 0,
  nativeHeaderSessionValues: [], nativeFetchBodyKind: null, nativeBodyLength: -1, nativeBodySha256: '',
  watcherError: null, iteratorReturnedEarly: false, iteratorThrew: false, iteratorDone: false,
  abortedAtSend: null, abortedAtFinish: null, abortedAtDone: null, streamErrorCode: null, sendSignal: null,
  protocolViolation: null, channelError: null, observationSent: false, helloOk: false,
}
export function loaderColdState() { return { active: state.active } }

// W21-R3: derive the single canonical file:// URL of the official sibling entry
// (.../node_modules/@deepseek-ai/dsh-llm-deepseek-api-key/lib/index.js) from the active
// expected core runtime URL in the exact same install layout. Returns null whenever
// runtimeUrl is not a clean canonical core entry path (no query/hash/credentials/traversal).
export function deriveAllowedOfficialSiblingUrl(runtimeUrl) {
  if (typeof runtimeUrl !== 'string' || runtimeUrl.length === 0) return null
  let parsed
  try { parsed = new URL(runtimeUrl) } catch { return null }
  if (parsed.protocol !== 'file:' || parsed.hostname !== '' || parsed.search !== '' || parsed.hash !== '' || parsed.username !== '' || parsed.password !== '') return null
  let runtimeFsPath
  try { runtimeFsPath = fileURLToPath(parsed) } catch { return null }
  const normalizedRuntimePath = path.posix.normalize(runtimeFsPath)
  if (normalizedRuntimePath !== runtimeFsPath || pathToFileURL(normalizedRuntimePath).href !== runtimeUrl || !normalizedRuntimePath.endsWith(EXPECTED_CORE_REL_SUFFIX)) return null
  const installRoot = normalizedRuntimePath.slice(0, normalizedRuntimePath.length - EXPECTED_CORE_REL_SUFFIX.length)
  if (installRoot.length === 0) return null
  return pathToFileURL(installRoot + EXPECTED_API_KEY_SIBLING_REL_SUFFIX).href
}

function normalizedUrlCandidatesForMismatch(url) {
  const candidates = [url.toLowerCase()]
  try { candidates.push(decodeURIComponent(url).toLowerCase()) } catch {}
  try {
    const parsed = new URL(url)
    candidates.push(parsed.pathname.toLowerCase())
    try { candidates.push(decodeURIComponent(parsed.pathname).toLowerCase()) } catch {}
  } catch {}
  return candidates
}

// W21-R3: classify a module URL against the active expected core runtime URL.
// Only exact canonical runtimeUrl ('expected_runtime') and exact canonical same-root
// official sibling ('allowed_official_sibling') are permitted for dsh-llm-deepseek* URLs;
// any query/fragment/percent-encoding/case/traversal/prefix/suffix/wrong-core variant is 'mismatch'.
export function classifyRuntimeLoadUrl(url, runtimeUrl) {
  if (typeof url !== 'string') return 'passthrough'
  if (url === runtimeUrl) return 'expected_runtime'
  const allowedSiblingUrl = deriveAllowedOfficialSiblingUrl(runtimeUrl)
  if (allowedSiblingUrl !== null && url === allowedSiblingUrl) return 'allowed_official_sibling'
  const candidates = normalizedUrlCandidatesForMismatch(url)
  if (candidates.some((c) => c.includes('dsh-llm-deepseek'))) return 'mismatch'
  return 'passthrough'
}

function scalar(value) {
  if (value === undefined) return null
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : 'nonfinite_number'
  return 'nonstring:' + typeof value
}
function errorLabel(error) {
  try { const code = errorCodeOf(error); if (typeof code === 'string' && code.length > 0) return code; if (error && typeof error.message === 'string') return error.message.slice(0, 160) } catch {}
  return 'observer_error'
}
function recordObserverFailure(error) { if (state.watcherError === null) state.watcherError = errorLabel(error) }

function headerSessionValues(headers, wanted) {
  const out = []; const lower = wanted.toLowerCase()
  const add = (name, value) => { if (String(name).toLowerCase() !== lower) return; if (Array.isArray(value)) { for (const item of value) out.push(String(item)) } else out.push(String(value)) }
  try {
    if (Array.isArray(headers)) { for (const pair of headers) { if (Array.isArray(pair) && pair.length >= 2) add(pair[0], pair[1]) } }
    else if (headers && typeof headers.forEach === 'function') { headers.forEach((value, name) => add(name, value)) }
    else if (headers && typeof headers.entries === 'function') { for (const pair of headers.entries()) add(pair[0], pair[1]) }
    else if (headers && typeof headers === 'object') { for (const name of Object.keys(headers)) add(name, headers[name]) }
  } catch (error) { recordObserverFailure(error) }
  return out
}
function abortReading(signal) {
  try {
    if (signal && typeof signal === 'object' && typeof signal.aborted === 'boolean') return { known: true, aborted: signal.aborted, threw: false, error: null }
    return { known: false, aborted: null, threw: false, error: null }
  } catch (error) {
    return { known: false, aborted: null, threw: true, error }
  }
}

function buildObservation() {
  return {
    version: 1, windowId: state.cfg.windowId, caseId: state.cfg.caseId, pid: process.pid, attempt: 1,
    url: state.cfg.expectedUrl, method: 'POST',
    purposePresent: state.purposePresent === true, purposeValue: state.purposeValue ?? null,
    requestIdentitySessionId: state.requestIdentitySessionId, originalRequestIdentitySessionId: state.originalRequestIdentitySessionId,
    sidObservation: state.sidObservation,
    optionsSessionIdAtSend: state.optionsAtSend, optionsSessionIdAtFinish: state.optionsAtFinish, optionsSessionIdAtDone: state.optionsAtDone,
    nativeHeaderSessionValues: state.nativeHeaderSessionValues, nativeFetchBodyKind: state.nativeFetchBodyKind,
    nativeBodyLength: state.nativeBodyLength, nativeBodySha256: state.nativeBodySha256,
    fetchCount: state.fetchCount, finishCount: state.finishCount, finishPulled: state.finishPulled,
    finishReasonKind: state.finishReasonKind, observedTrajectory: state.observedTrajectory,
    candidateCount: state.candidateCount, watcherError: state.watcherError,
    iteratorReturnedEarly: state.iteratorReturnedEarly, iteratorThrew: state.iteratorThrew, iteratorDone: state.iteratorDone,
    abortedAtSend: state.abortedAtSend, abortedAtFinish: state.abortedAtFinish, abortedAtDone: state.abortedAtDone, streamErrorCode: state.streamErrorCode,
    identityCount: state.identityCount, translateCount: state.translateCount,
  }
}
function telemetry() {
  return {
    loaderUrl: import.meta.url, runtimeUrl: state.runtimeUrl, loadedUrl: state.loadedUrl, loadedCount: state.loadedCount,
    originalSha256: state.originalSha256, loadedSha256: state.loadedSha256, anchorCounts: state.anchorCounts,
    hookHits: { identity: state.hits.identity, fetch: state.hits.fetch, translate: state.hits.translate },
    identityCount: state.identityCount, fetchCount: state.fetchCount, translateCount: state.translateCount,
    configSha256: state.configSha256, protocolViolation: state.protocolViolation, channelError: state.channelError,
  }
}
function emitFrame(frame, maxBytes) {
  let text
  try { text = JSON.stringify(frame) + '\n' } catch (error) { state.channelError = 'serialize:' + errorLabel(error); return { ok: false, code: state.channelError } }
  const result = writeBoundedObservation(state.cfg.channelFd, text, maxBytes ?? state.cfg.maxObservationBytes)
  if (!result.ok) { state.channelError = String(result.code); try { fs.writeSync(2, 'PF_C2_CHANNEL_ERROR ' + state.channelError + '\n') } catch {} return result }
  return result
}
function finalize(reason) {
  if (!state.active || state.observationSent) return
  state.observationSent = true
  // Finalization is observational only: first-finish and done samples are never rewritten here.
  emitFrame({ v: 1, kind: 'observation', reason, observation: buildObservation(), telemetry: telemetry() })
}

export function activate(cfg, configPath, configSha256, runtimeOverride = null) {
  state.cfg = cfg; state.configPath = configPath; state.configSha256 = configSha256
  const runtime = runtimeOverride ?? { path: INSTALLED_RUNTIME, url: pathToFileURL(INSTALLED_RUNTIME).href, sha256: EXPECTED_RUNTIME_SHA }
  state.runtimeUrl = runtime.url
  if (cfg.runtimePath !== runtime.path || cfg.runtimeSha256 !== runtime.sha256) throw Object.assign(new Error('PF_C2_CONFIG_RUNTIME_MISMATCH'), { code: 'PF_C2_CONFIG_RUNTIME_MISMATCH' })
  state.active = true
  const hello = emitFrame({ v: 1, kind: 'hello', windowId: cfg.windowId, caseId: cfg.caseId, pid: process.pid, ppid: process.ppid, node: process.versions.node, execPath: process.execPath, loaderUrl: import.meta.url, runtimeUrl: state.runtimeUrl, configSha256 })
  if (!hello.ok) { state.active = false; throw Object.assign(new Error('PF_C2_CHANNEL_UNAVAILABLE'), { code: 'PF_C2_CHANNEL_UNAVAILABLE' }) }
  state.helloOk = true

  const originalFetch = globalThis.fetch
  if (typeof originalFetch !== 'function') throw Object.assign(new Error('PF_C2_FETCH_UNAVAILABLE'), { code: 'PF_C2_FETCH_UNAVAILABLE' })
  if (globalThis[HOOK_SYMBOL] !== undefined) throw Object.assign(new Error('PF_C2_HOOK_COLLISION'), { code: 'PF_C2_HOOK_COLLISION' })

  // W20 F05: in managed active mode, replace globalThis.fetch with a fail-closed guard
  // so no uninstrumented module (or mismatched runtime URL) can ever bypass __pfC2Hook.fetch
  // and reach originalFetch directly.
  const managedGlobalFetch = () => {
    state.protocolViolation = state.protocolViolation ?? 'uninstrumented_fetch'
    recordObserverFailure(Object.assign(new Error('PF_C2_UNINSTRUMENTED_FETCH_BLOCKED'), { code: 'PF_C2_UNINSTRUMENTED_FETCH_BLOCKED' }))
    try { finalize('uninstrumented_fetch') } catch {}
    throw Object.assign(new Error('PF_C2_UNINSTRUMENTED_FETCH_BLOCKED'), { code: 'PF_C2_UNINSTRUMENTED_FETCH_BLOCKED' })
  }
  try { globalThis.fetch = managedGlobalFetch } catch (error) {
    state.active = false
    throw Object.assign(new Error('PF_C2_FETCH_GUARD_INSTALL_FAILED'), { code: 'PF_C2_FETCH_GUARD_INSTALL_FAILED', cause: error })
  }
  if (globalThis.fetch !== managedGlobalFetch) {
    state.active = false
    throw Object.assign(new Error('PF_C2_FETCH_GUARD_INSTALL_FAILED'), { code: 'PF_C2_FETCH_GUARD_INSTALL_FAILED' })
  }
  state.fetchGuardInstalled = true

  const captureIdentity = (requestIdentity, options) => {
    try {
      state.hits.identity += 1; state.identityCount += 1; state.optionsRef = options
      const observerCopy = { ...requestIdentity }
      state.originalRequestIdentitySessionId = scalar(observerCopy.sessionId)
      state.purposePresent = options.purpose !== undefined
      state.purposeValue = state.purposePresent ? scalar(options.purpose) : null
      if (cfg.caseId === 'SID') {
        const original = observerCopy.sessionId
        const injected = typeof original === 'string' && original.length > 0 ? original + '-sid-observer-copy' : '__pf_c2_sid_injected__'
        observerCopy.sessionId = injected
        state.sidObservation = { active: true, original: scalar(original), injected: scalar(injected) }
      } else state.sidObservation = null
      state.requestIdentitySessionId = scalar(observerCopy.sessionId)
    } catch (error) { recordObserverFailure(error) }
  }

  const fetchHook = (...args) => {
    state.fetchCount += 1
    state.hits.fetch += 1
    let guardError = null
    try {
      const urlArg = args[0]; const init = args[1]
      const initIsObject = init !== null && typeof init === 'object' && !Array.isArray(init)
      const url = typeof urlArg === 'string' ? urlArg : (urlArg && typeof urlArg.toString === 'function' ? String(urlArg.toString()) : '')
      const method = initIsObject && typeof init.method === 'string' ? init.method : (initIsObject && init.method !== undefined ? String(init.method) : 'GET')
      const preFetchSafe = state.active === true && state.helloOk === true && state.runtimeLoaded === true && state.loadedCount === 1 && state.fetchGuardInstalled === true && state.watcherError === null && state.identityCount === 1 && state.translateCount === 0 && initIsObject && url === cfg.expectedUrl && method === 'POST' && state.fetchCount === 1
      if (!preFetchSafe) {
        state.protocolViolation = 'fetch_guard'
        state.watcherError = state.watcherError ?? 'PF_C2_FETCH_GUARD'
        try { finalize('fetch_guard') } catch {}
        guardError = Object.assign(new Error('PF_C2_FETCH_GUARD'), { code: 'PF_C2_FETCH_GUARD' })
      } else {
        state.optionsAtSend = scalar(state.optionsRef.sessionId)
        state.sendSignal = init.signal !== undefined ? init.signal : null
        const aborted = abortReading(state.sendSignal)
        if (aborted.threw) recordObserverFailure(aborted.error)
        state.abortedAtSend = aborted.known ? aborted.aborted : true
        state.nativeHeaderSessionValues = headerSessionValues(init.headers, 'x-deepseek-harness-session-id')
        const body = init.body
        state.nativeFetchBodyKind = typeof body
        if (typeof body === 'string') { const bytes = Buffer.from(body, 'utf8'); state.nativeBodyLength = bytes.length; state.nativeBodySha256 = sha256Bytes(bytes) }
        else { state.nativeBodyLength = -1; state.nativeBodySha256 = '' }
        if (state.watcherError !== null) { state.protocolViolation = 'fetch_observer_error'; state.watcherError = state.watcherError ?? 'PF_C2_FETCH_OBSERVER_ERROR'; try { finalize('observer_error') } catch {} ; guardError = Object.assign(new Error('PF_C2_FETCH_OBSERVER_ERROR'), { code: 'PF_C2_FETCH_OBSERVER_ERROR' }) }
      }
    } catch (error) { recordObserverFailure(error); state.protocolViolation = 'fetch_observer_error'; try { finalize('observer_error') } catch {} ; guardError = Object.assign(new Error('PF_C2_FETCH_OBSERVER_ERROR'), { code: 'PF_C2_FETCH_OBSERVER_ERROR' }) }
    if (guardError !== null) throw guardError
    return Reflect.apply(originalFetch, globalThis, args)
  }

  const wrapTranslate = (iterator, options) => {
    state.hits.translate += 1; state.translateCount += 1
    if (state.translateCount !== 1) { recordObserverFailure('PF_C2_MULTIPLE_TRANSLATE'); finalize('multiple_translate') }
    const sampleFinish = () => {
      if (state.finishSampleCount !== 0) return
      state.finishSampleCount += 1
      state.optionsAtFinish = scalar(options.sessionId)
      const ab = abortReading(state.sendSignal); state.abortedAtFinish = ab.known ? ab.aborted : null
    }
    const sampleDone = () => {
      if (state.doneSampleCount !== 0) return
      state.doneSampleCount += 1
      state.optionsAtDone = scalar(options.sessionId)
      const ab = abortReading(state.sendSignal); state.abortedAtDone = ab.known ? ab.aborted : null
    }
    const hooks = {
      onNextResult(result) {
        if (!result || typeof result !== 'object') return
        if (result.done === true) { state.iteratorDone = true; sampleDone(); finalize('done'); return }
        const value = result.value
        if (!value || typeof value !== 'object') return
        let label = String(value.type)
        if (value.type === 'block-start') label = 'block-start:' + String(value.blockType)
        else if (value.type === 'block-end') label = 'block-end:' + String(value.block && value.block.type)
        else if (value.type === 'finish') label = 'finish:' + String(value.reason && value.reason.kind)
        state.observedTrajectory.push(label)
        if (value.type === 'finish') {
          state.finishPulled = true; state.finishCount += 1
          state.finishReasonKind = value.reason && typeof value.reason.kind === 'string' ? value.reason.kind : null
          sampleFinish()
          if (cfg.caseId === 'WATCH' && state.finishCount === 1) throw Object.assign(new Error('PF_C2_WATCH_CONTROLLED'), { code: 'PF_C2_WATCH_CONTROLLED' })
          state.candidateCount += 1
        }
      },
      onObserverError(error, phase) { recordObserverFailure(error) },
      onReturn(value) { if (!state.iteratorDone && !state.iteratorThrew) { state.iteratorReturnedEarly = true; sampleDone(); finalize('return') } },
      onThrow(error) { state.iteratorThrew = true; state.iteratorDone = true; state.streamErrorCode = errorCodeOf(error) ?? 'ERROR'; sampleDone(); finalize('throw') },
    }
    try { return wrapNativeIterator(iterator, hooks) } catch (error) { recordObserverFailure(error); finalize('observer_error'); return iterator }
  }

  const hook = Object.freeze({ captureIdentity, fetch: fetchHook, wrapTranslate })
  globalThis[HOOK_SYMBOL] = hook
  const allowedSiblingUrl = deriveAllowedOfficialSiblingUrl(state.runtimeUrl)
  const rejectRuntimeUrlMismatch = (url) => {
    state.protocolViolation = 'runtime_url_mismatch'
    recordObserverFailure(Object.assign(new Error('PF_C2_RUNTIME_URL_MISMATCH'), { code: 'PF_C2_RUNTIME_URL_MISMATCH' }))
    try { emitFrame({ v: 1, kind: 'loader-error', windowId: cfg.windowId, caseId: cfg.caseId, pid: process.pid, error: 'PF_C2_RUNTIME_URL_MISMATCH', url }) } catch {}
    throw Object.assign(new Error('PF_C2_RUNTIME_URL_MISMATCH'), { code: 'PF_C2_RUNTIME_URL_MISMATCH' })
  }
  try {
    registerHooks({
      resolve(specifier, context, nextResolve) {
        const resolved = nextResolve(specifier, context)
        if (typeof specifier === 'string' && specifier.toLowerCase().startsWith('file:') && resolved && typeof resolved.url === 'string') {
          if ((resolved.url === state.runtimeUrl || (allowedSiblingUrl !== null && resolved.url === allowedSiblingUrl)) && specifier !== resolved.url) {
            rejectRuntimeUrlMismatch(specifier)
          }
        }
        return resolved
      },
      load(url, context, nextLoad) {
        if (url !== state.runtimeUrl) {
          if (allowedSiblingUrl !== null && url === allowedSiblingUrl) return nextLoad(url, context)
          if (classifyRuntimeLoadUrl(url, state.runtimeUrl) === 'mismatch') rejectRuntimeUrlMismatch(url)
          return nextLoad(url, context)
        }
        const result = nextLoad(url, context)
        state.loadedCount += 1
        if (state.loadedCount !== 1) throw Object.assign(new Error('PF_C2_RUNTIME_LOADED_TWICE'), { code: 'PF_C2_RUNTIME_LOADED_TWICE' })
        if (result.format !== 'module') throw Object.assign(new Error('PF_C2_RUNTIME_FORMAT_DRIFT'), { code: 'PF_C2_RUNTIME_FORMAT_DRIFT' })
        const source = typeof result.source === 'string' ? result.source : (result.source === undefined || result.source === null ? '' : Buffer.from(result.source).toString('utf8'))
        const oracle = sha256Bytes(Buffer.from(source, 'utf8'))
        if (oracle !== cfg.runtimeSha256) throw Object.assign(new Error('PF_C2_RUNTIME_DIGEST_DRIFT'), { code: 'PF_C2_RUNTIME_DIGEST_DRIFT' })
        const planned = planNativeTransform(source)
        state.loadedUrl = url; state.originalSha256 = planned.originalSha256; state.loadedSha256 = planned.transformedSha256; state.anchorCounts = planned.anchorCounts
        const loadedFrameResult = emitFrame({ v: 1, kind: 'loaded', windowId: cfg.windowId, caseId: cfg.caseId, pid: process.pid, url, originalSha256: planned.originalSha256, loadedSha256: planned.transformedSha256, anchorCounts: planned.anchorCounts })
        if (!loadedFrameResult.ok) throw Object.assign(new Error('PF_C2_CHANNEL_UNAVAILABLE'), { code: 'PF_C2_CHANNEL_UNAVAILABLE' })
        state.runtimeLoaded = true
        return { format: 'module', source: planned.transformed, shortCircuit: true }
      },
    })
  } catch (error) {
    try { emitFrame({ v: 1, kind: 'loader-error', windowId: cfg.windowId, caseId: cfg.caseId, pid: process.pid, error: errorLabel(error) }) } catch {}
    state.active = false
    throw error
  }
  process.on('exit', () => { finalize('exit') })
}

const candidateConfigPath = process.env.PF_C2_LOADER_CONFIG
// W20 F05: without the managed variable import is inert. Once defined (even empty),
// every discovery/config/runtime/guard/register error is fatal before any original fetch.
if (candidateConfigPath !== undefined) {
  const failClosed = (detail) => { throw Object.assign(new Error('PF_C2_LOADER_CONFIG_REJECTED: ' + detail), { code: 'PF_C2_LOADER_CONFIG_REJECTED' }) }
  if (typeof candidateConfigPath !== 'string' || candidateConfigPath.length === 0 || !path.isAbsolute(candidateConfigPath)) failClosed('path')
  let cfg = null; let configSha256 = null; let admissible = false
  try {
    const stat = fs.lstatSync(candidateConfigPath)
    if (stat.isFile() && !stat.isSymbolicLink() && typeof process.getuid === 'function' && stat.uid === process.getuid() && (stat.mode & 0o077) === 0) {
      const raw = fs.readFileSync(candidateConfigPath, 'utf8'); cfg = JSON.parse(raw); configSha256 = sha256Bytes(Buffer.from(raw, 'utf8'))
      admissible = cfg !== null && typeof cfg === 'object' && !Array.isArray(cfg) && cfg.version === 1 && typeof cfg.windowId === 'string' && cfg.windowId.length > 0 && cfg.windowId.length <= 256 && ACTIVE_CASES.has(cfg.caseId) && cfg.parentPid === process.ppid && cfg.runtimePath === INSTALLED_RUNTIME && cfg.runtimeSha256 === EXPECTED_RUNTIME_SHA && typeof cfg.expectedUrl === 'string' && /^http:\/\/127\.0\.0\.1:[0-9]+\/v1\/messages$/.test(cfg.expectedUrl) && cfg.channelFd === 3 && Number.isSafeInteger(cfg.maxObservationBytes) && cfg.maxObservationBytes >= 1024 && cfg.maxObservationBytes <= 1048576 && typeof cfg.nonce === 'string' && /^[0-9a-f]{64}$/.test(cfg.nonce)
    }
  } catch (error) { failClosed(error && error.code ? String(error.code) : 'config_unreadable') }
  if (!admissible) failClosed('config_rejected')
  activate(cfg, candidateConfigPath, configSha256)
}
