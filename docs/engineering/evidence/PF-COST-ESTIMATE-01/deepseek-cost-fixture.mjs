/**
 * Offline synthetic DeepSeek cost estimation, worst-case reservation, and strict budget-comparison fixture.
 * Pure functions only: no I/O, no clock, no randomness, no environment access, no external modules, no input mutation.
 */

export const PRICE_VERSION = 'DS-TEXT-20261221';
export const SNAPSHOT_SHA256 = 'c6d16c2e547d00dd07afa29ec566e606829c0b89e0667f587529324d36bb9b7b';

const MAX_SAFE_INT_BIG = 9007199254740991n;
const BEIJING_OFFSET_SEC = 28800n;
const SECONDS_PER_DAY = 86400n;

// Frozen prices in fen (10^-2 CNY) per 1,000,000 tokens -> 1 token * 1 fen = 10^-8 CNY (1 u).
const FROZEN_PRICES_FEN = Object.freeze({
  'deepseek-flash': Object.freeze({
    peak: Object.freeze({ H: 4n, M: 200n, O: 800n }),
    offpeak: Object.freeze({ H: 2n, M: 100n, O: 400n }),
  }),
  'deepseek-v4-pro': Object.freeze({
    peak: Object.freeze({ H: 30n, M: 900n, O: 2700n }),
    offpeak: Object.freeze({ H: 15n, M: 450n, O: 1350n }),
  }),
});

const LEGACY_MODEL_ALIASES = new Set([
  'deepseek-chat',
  'deepseek-reasoner',
  'deepseek-v3',
  'deepseek-r1',
  'v3',
  'r1',
]);

// Synthetic frozen Asia/Shanghai calendar (only these 4 dates exist in the synthetic calendar).
const FROZEN_BEIJING_CALENDAR = Object.freeze({
  '2026-01-01': 'holiday',
  '2026-12-18': 'workday',
  '2026-12-19': 'weekend',
  '2026-12-20': 'weekend',
});

// Peak intervals on a Beijing workday in seconds of day: [09:00, 12:00) and [14:00, 18:00).
const PEAK_WINDOWS = [
  [32400, 43199],
  [50400, 64799],
];
const OFFPEAK_WINDOWS = [
  [0, 32399],
  [43200, 50399],
  [64800, 86399],
];

const TERMINAL_STATES = new Set(['success', 'failed', 'rejected', 'cancelled']);
const SUPPORTED_LAYERS = new Set(['send-layer']);

const BATCH_ALLOWED_KEYS = new Set(['priceVersion', 'mode', 'expected', 'records']);
const EXPECTED_ALLOWED_KEYS = new Set([
  'attemptKey',
  'eventId',
  'task',
  'role',
  'session',
  'turn',
  'step',
  'attempt',
  'retryOf',
]);
const RECORD_ALLOWED_KEYS = new Set([
  'attemptKey',
  'eventId',
  'task',
  'role',
  'session',
  'turn',
  'step',
  'attempt',
  'retryOf',
  'kind',
  'startEvent',
  'endEvent',
  'streamComplete',
  'terminal',
  'start',
  'end',
  'errorSec',
  'dayType',
  'provider',
  'channel',
  'model',
  'routes',
  'extras',
  'usageComplete',
  'H',
  'M',
  'O',
  'Wc',
  'total',
  'reasoning',
  'bucketSources',
]);
const BUCKET_SOURCE_ALLOWED_KEYS = new Set(['H', 'M', 'O', 'Wc', 'reasoning', 'total']);
const ROUTE_ENTRY_ALLOWED_KEYS = new Set(['provider', 'channel', 'model']);

const GROUP_ALLOWED_KEYS = new Set([
  'priceVersion',
  'provider',
  'channel',
  'model',
  'extras',
  'layer',
  'enforced',
  'hiddenRetries',
  'P',
  'Q',
  'contextCap',
  'outputCap',
  'maxRetries',
  'attemptBounds',
]);
const ATTEMPT_BOUND_ALLOWED_KEYS = new Set(['P', 'Q']);

const BUDGET_ALLOWED_KEYS = new Set([
  'layer',
  'unit',
  'L',
  'C',
  'R',
  'T',
  'S',
  'tailKnown',
  'cancelConfirmed',
  'nowSec',
  'marginSec',
  'deadlineSec',
]);

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function unknownResult(reason) {
  return {
    status: 'UNKNOWN',
    syntheticOnly: true,
    sendAuthorized: false,
    reason,
  };
}

function stopResult(reason) {
  return {
    status: 'STOP',
    syntheticOnly: true,
    sendAuthorized: false,
    reason,
  };
}

/**
 * Pure display-only formatter: converts an unsigned decimal integer string in 10^-8 CNY (u)
 * to a decimal CNY string by shifting the decimal point 8 digits left without floating-point math.
 */
export function formatUAsCny(uString) {
  if (typeof uString !== 'string' || !/^(?:0|[1-9][0-9]*)$/.test(uString)) {
    throw new TypeError('Expected unsigned decimal integer string for u');
  }
  if (uString === '0') return '0';
  const padded = uString.padStart(9, '0');
  const splitIdx = padded.length - 8;
  const intPart = padded.slice(0, splitIdx);
  const fracPart = padded.slice(splitIdx).replace(/0+$/, '');
  return fracPart === '' ? intPart : `${intPart}.${fracPart}`;
}

// ---------------------------------------------------------------------------
// Structural & numeric safety checks
// ---------------------------------------------------------------------------
function validatePlainJsonNode(value, seen, allowNonFiniteNumbers = true) {
  if (value === null) return null;
  const t = typeof value;
  if (t === 'string' || t === 'boolean') return null;
  if (t === 'number') {
    if (!allowNonFiniteNumbers && !Number.isFinite(value)) return 'SHAPE_NON_JSON';
    return null;
  }
  if (t !== 'object') {
    return 'SHAPE_NON_JSON';
  }

  if (seen.has(value)) return 'SHAPE_CIRCULAR';
  seen.add(value);

  if (Object.getOwnPropertySymbols(value).length > 0) {
    seen.delete(value);
    return 'SHAPE_UNSAFE_SYMBOL';
  }

  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      seen.delete(value);
      return 'SHAPE_UNSAFE_PROTOTYPE';
    }
    const ownNames = Object.getOwnPropertyNames(value);
    let indexCount = 0;
    for (const name of ownNames) {
      if (name === 'length') continue;
      if (DANGEROUS_KEYS.has(name)) {
        seen.delete(value);
        return 'SHAPE_POLLUTION';
      }
      const idx = Number(name);
      if (!Number.isInteger(idx) || idx < 0 || idx >= value.length || String(idx) !== name) {
        seen.delete(value);
        return 'SHAPE_SPARSE_OR_POLLUTED_ARRAY';
      }
      const desc = Object.getOwnPropertyDescriptor(value, name);
      if (!desc || !hasOwn(desc, 'value')) {
        seen.delete(value);
        return 'SHAPE_ACCESSOR';
      }
      indexCount += 1;
      const err = validatePlainJsonNode(desc.value, seen, allowNonFiniteNumbers);
      if (err !== null) {
        seen.delete(value);
        return err;
      }
    }
    if (indexCount !== value.length) {
      seen.delete(value);
      return 'SHAPE_SPARSE_OR_POLLUTED_ARRAY';
    }
    seen.delete(value);
    return null;
  }

  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    seen.delete(value);
    return 'SHAPE_UNSAFE_PROTOTYPE';
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (DANGEROUS_KEYS.has(key)) {
      seen.delete(value);
      return 'SHAPE_POLLUTION';
    }
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (!desc || !hasOwn(desc, 'value')) {
      seen.delete(value);
      return 'SHAPE_ACCESSOR';
    }
    const err = validatePlainJsonNode(desc.value, seen, allowNonFiniteNumbers);
    if (err !== null) {
      seen.delete(value);
      return err;
    }
  }
  seen.delete(value);
  return null;
}

function checkAllowedKeys(obj, allowedSet) {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
    return 'SHAPE_INVALID_ROOT';
  }
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (!allowedSet.has(key)) return 'SHAPE_UNKNOWN_KEY';
  }
  return null;
}

function isNonEmptyShortString(v) {
  return typeof v === 'string' && v.trim() !== '' && v.length <= 128;
}

function isValidTurnOrStep(v) {
  if (typeof v === 'number') return Number.isSafeInteger(v) && v >= 1;
  return isNonEmptyShortString(v);
}

function isNonNegSafeInt(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && !Object.is(v, -0);
}

function canonicalEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  const aArr = Array.isArray(a);
  const bArr = Array.isArray(b);
  if (aArr !== bArr) return false;
  if (aArr) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!canonicalEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const aKeys = Object.getOwnPropertyNames(a);
  const bKeys = Object.getOwnPropertyNames(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    if (!hasOwn(b, k)) return false;
    if (!canonicalEqual(a[k], b[k])) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Pure integer UTC / Asia/Shanghai calendar and band resolution
// ---------------------------------------------------------------------------
function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(y, m) {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  if (m === 4 || m === 6 || m === 9 || m === 11) return 30;
  return 31;
}

function daysFromCivil(y, m, d) {
  const yr = m <= 2 ? y - 1 : y;
  const era = Math.floor(yr / 400);
  const yoe = yr - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z) {
  const zz = z + 719468;
  const era = Math.floor((zz >= 0 ? zz : zz - 146096) / 146097);
  const doe = zz - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return [y + (m <= 2 ? 1 : 0), m, d];
}

function formatDayIndex(dayInt) {
  const [y, m, d] = civilFromDays(dayInt);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function floorDivBig(a, b) {
  const q = a / b;
  const r = a % b;
  return r < 0n ? q - 1n : q;
}

function parseStrictTimestampToUtcSec(ts) {
  if (typeof ts !== 'string') return { ok: false, reason: 'TIME_INVALID_FORMAT' };
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|\+08:00)$/.exec(ts);
  if (match === null) return { ok: false, reason: 'TIME_INVALID_FORMAT' };
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const hh = Number(match[4]);
  const mm = Number(match[5]);
  const ss = Number(match[6]);
  const tz = match[7];

  if (m < 1 || m > 12) return { ok: false, reason: 'TIME_INVALID_FORMAT' };
  if (d < 1 || d > daysInMonth(y, m)) return { ok: false, reason: 'TIME_INVALID_FORMAT' };
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) {
    return { ok: false, reason: 'TIME_INVALID_FORMAT' };
  }

  const dayCount = BigInt(daysFromCivil(y, m, d));
  const localSec = dayCount * SECONDS_PER_DAY + BigInt(hh * 3600 + mm * 60 + ss);
  const utcSec = tz === 'Z' ? localSec : localSec - BEIJING_OFFSET_SEC;
  return { ok: true, utcSec };
}

function intervalsOverlap(aLo, aHi, bLo, bHi) {
  return Math.max(aLo, bLo) <= Math.min(aHi, bHi);
}

function resolveTimeAndBand(record, mode) {
  if (!hasOwn(record, 'start') || !hasOwn(record, 'end') || !hasOwn(record, 'errorSec')) {
    return { ok: false, reason: 'TIME_MISSING' };
  }
  if (!isNonNegSafeInt(record.errorSec)) {
    return { ok: false, reason: 'RANGE_INVALID_INTEGER' };
  }
  const startParsed = parseStrictTimestampToUtcSec(record.start);
  if (!startParsed.ok) return startParsed;
  const endParsed = parseStrictTimestampToUtcSec(record.end);
  if (!endParsed.ok) return endParsed;

  if (endParsed.utcSec < startParsed.utcSec) {
    return { ok: false, reason: 'TIME_REVERSE_INTERVAL' };
  }

  const loBjSec = startParsed.utcSec + BEIJING_OFFSET_SEC - BigInt(record.errorSec);
  const hiBjSec = endParsed.utcSec + BEIJING_OFFSET_SEC + BigInt(record.errorSec);

  const loDay = floorDivBig(loBjSec, SECONDS_PER_DAY);
  const hiDay = floorDivBig(hiBjSec, SECONDS_PER_DAY);

  // Synthetic frozen calendar contains at most 3 consecutive days (2026-12-18..20).
  if (hiDay - loDay > 3n) {
    return { ok: false, reason: 'TIME_OUT_OF_CALENDAR' };
  }

  const hasDeclaredDayType = hasOwn(record, 'dayType');
  if (
    hasDeclaredDayType &&
    record.dayType !== 'workday' &&
    record.dayType !== 'weekend' &&
    record.dayType !== 'holiday'
  ) {
    return { ok: false, reason: 'TIME_CALENDAR_CONFLICT' };
  }

  const beijingDates = [];
  let hasPeak = false;
  let hasOffpeak = false;

  for (let day = loDay; day <= hiDay; day += 1n) {
    const dateStr = formatDayIndex(Number(day));
    if (!hasOwn(FROZEN_BEIJING_CALENDAR, dateStr)) {
      return { ok: false, reason: 'TIME_OUT_OF_CALENDAR' };
    }
    const calType = FROZEN_BEIJING_CALENDAR[dateStr];
    if (hasDeclaredDayType && record.dayType !== calType) {
      return { ok: false, reason: 'TIME_CALENDAR_CONFLICT' };
    }
    beijingDates.push(dateStr);

    const dayStartSec = day * SECONDS_PER_DAY;
    const dayEndSec = dayStartSec + SECONDS_PER_DAY - 1n;
    const secLo = loBjSec > dayStartSec ? Number(loBjSec - dayStartSec) : 0;
    const secHi = hiBjSec < dayEndSec ? Number(hiBjSec - dayStartSec) : 86399;

    if (calType === 'holiday' || calType === 'weekend') {
      hasOffpeak = true;
    } else {
      for (const [wLo, wHi] of PEAK_WINDOWS) {
        if (intervalsOverlap(secLo, secHi, wLo, wHi)) hasPeak = true;
      }
      for (const [wLo, wHi] of OFFPEAK_WINDOWS) {
        if (intervalsOverlap(secLo, secHi, wLo, wHi)) hasOffpeak = true;
      }
    }
  }

  if (hasPeak && hasOffpeak) {
    if (mode === 'exact') {
      return { ok: false, reason: 'BAND_AMBIGUOUS_EXACT' };
    }
    return {
      ok: true,
      beijingDates,
      band: 'peak',
      upperBound: true,
      upperBoundReason: 'CROSS_BAND',
    };
  }

  return {
    ok: true,
    beijingDates,
    band: hasPeak ? 'peak' : 'offpeak',
    upperBound: false,
    upperBoundReason: null,
  };
}

// ---------------------------------------------------------------------------
// Shared route & extras validation
// ---------------------------------------------------------------------------
function validateRouteAndExtras(obj) {
  if (!hasOwn(obj, 'provider') || obj.provider !== 'deepseek') {
    return 'ROUTE_UNKNOWN_PROVIDER';
  }
  if (!hasOwn(obj, 'channel') || obj.channel === null || obj.channel === undefined) {
    return 'ROUTE_MISSING_CHANNEL';
  }
  if (obj.channel === 'mixed') {
    return 'ROUTE_MIXED_UNSPLITTABLE';
  }
  if (obj.channel !== 'official-text') {
    return 'ROUTE_UNKNOWN_CHANNEL';
  }
  if (hasOwn(obj, 'routes')) {
    if (!Array.isArray(obj.routes) || obj.routes.length !== 1) {
      return 'ROUTE_MIXED_UNSPLITTABLE';
    }
    const r = obj.routes[0];
    const rKeyErr = checkAllowedKeys(r, ROUTE_ENTRY_ALLOWED_KEYS);
    if (rKeyErr !== null) return rKeyErr;
    if (r.provider !== 'deepseek' || r.channel !== 'official-text' || r.model !== obj.model) {
      return 'ROUTE_MIXED_UNSPLITTABLE';
    }
  }
  if (!hasOwn(obj, 'model') || obj.model === null || obj.model === undefined) {
    return 'ROUTE_MISSING_MODEL';
  }
  if (typeof obj.model !== 'string' || obj.model.trim() === '') {
    return 'ROUTE_MISSING_MODEL';
  }
  if (LEGACY_MODEL_ALIASES.has(obj.model)) {
    return 'ROUTE_LEGACY_ALIAS';
  }
  if (!hasOwn(FROZEN_PRICES_FEN, obj.model)) {
    return 'ROUTE_UNKNOWN_MODEL';
  }
  if (!hasOwn(obj, 'extras') || obj.extras === null || obj.extras === undefined) {
    return 'EXTRA_MISSING';
  }
  if (obj.extras !== 'none') {
    return 'EXTRA_CHARGED_OR_UNKNOWN';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Entry Point 1: estimate(batch)
// ---------------------------------------------------------------------------
function tupleKeyOf(item) {
  const turnTag = typeof item.turn === 'number' ? `n:${item.turn}` : `s:${item.turn}`;
  const stepTag = typeof item.step === 'number' ? `n:${item.step}` : `s:${item.step}`;
  return JSON.stringify([item.task, item.role, item.session, turnTag, stepTag, item.attempt]);
}

function stepGroupKeyOf(item) {
  const turnTag = typeof item.turn === 'number' ? `n:${item.turn}` : `s:${item.turn}`;
  const stepTag = typeof item.step === 'number' ? `n:${item.step}` : `s:${item.step}`;
  return JSON.stringify([item.task, item.role, item.session, turnTag, stepTag]);
}

function validateExpectedList(expected) {
  if (!Array.isArray(expected)) return { ok: false, reason: 'SHAPE_TYPE_ERROR' };
  if (expected.length === 0) return { ok: false, reason: 'COVERAGE_EMPTY_EXPECTED' };

  const expectedByKey = new Map();
  const seenEvents = new Set();
  const seenTuples = new Set();
  const stepGroups = new Map();

  let scopeTask = null;
  let scopeRole = null;
  let scopeSession = null;

  for (const item of expected) {
    const keyErr = checkAllowedKeys(item, EXPECTED_ALLOWED_KEYS);
    if (keyErr !== null) return { ok: false, reason: keyErr };

    if (
      !isNonEmptyShortString(item.attemptKey) ||
      !isNonEmptyShortString(item.eventId) ||
      !isNonEmptyShortString(item.task) ||
      !isNonEmptyShortString(item.role) ||
      !isNonEmptyShortString(item.session) ||
      !isValidTurnOrStep(item.turn) ||
      !isValidTurnOrStep(item.step)
    ) {
      return { ok: false, reason: 'COVERAGE_INVALID_EXPECTED' };
    }
    if (typeof item.attempt !== 'number' || !Number.isSafeInteger(item.attempt) || item.attempt < 1) {
      return { ok: false, reason: 'RANGE_INVALID_INTEGER' };
    }
    if (item.retryOf !== null && !isNonEmptyShortString(item.retryOf)) {
      return { ok: false, reason: 'COVERAGE_RETRY_ORPHAN' };
    }

    if (scopeTask === null) {
      scopeTask = item.task;
      scopeRole = item.role;
      scopeSession = item.session;
    } else if (item.task !== scopeTask || item.role !== scopeRole || item.session !== scopeSession) {
      return { ok: false, reason: 'COVERAGE_SCOPE_MISMATCH' };
    }

    if (expectedByKey.has(item.attemptKey)) {
      return { ok: false, reason: 'CONFLICT_DUPLICATE_KEY' };
    }
    if (seenEvents.has(item.eventId)) {
      return { ok: false, reason: 'CONFLICT_DUPLICATE_EVENT' };
    }
    const tKey = tupleKeyOf(item);
    if (seenTuples.has(tKey)) {
      return { ok: false, reason: 'CONFLICT_DUPLICATE_TUPLE' };
    }

    expectedByKey.set(item.attemptKey, item);
    seenEvents.add(item.eventId);
    seenTuples.add(tKey);

    const gKey = stepGroupKeyOf(item);
    if (!stepGroups.has(gKey)) stepGroups.set(gKey, []);
    stepGroups.get(gKey).push(item);
  }

  for (const group of stepGroups.values()) {
    group.sort((a, b) => a.attempt - b.attempt);
    for (let i = 0; i < group.length; i += 1) {
      const cur = group[i];
      const expectedAttempt = i + 1;
      if (cur.attempt !== expectedAttempt) {
        return { ok: false, reason: 'COVERAGE_ATTEMPT_GAP' };
      }
      if (cur.attempt === 1) {
        if (cur.retryOf !== null) return { ok: false, reason: 'COVERAGE_RETRY_MISMATCH' };
      } else {
        const prev = group[i - 1];
        if (cur.retryOf === null) return { ok: false, reason: 'COVERAGE_RETRY_ORPHAN' };
        if (cur.retryOf !== prev.attemptKey) return { ok: false, reason: 'COVERAGE_RETRY_MISMATCH' };
      }
    }
  }

  return { ok: true, expectedByKey, scopeTask, scopeRole, scopeSession };
}

function validateRecordIdentityAndKind(rec, scope) {
  if (
    !isNonEmptyShortString(rec.attemptKey) ||
    !isNonEmptyShortString(rec.eventId) ||
    !isNonEmptyShortString(rec.task) ||
    !isNonEmptyShortString(rec.role) ||
    !isNonEmptyShortString(rec.session) ||
    !isValidTurnOrStep(rec.turn) ||
    !isValidTurnOrStep(rec.step)
  ) {
    return 'COVERAGE_INVALID_RECORD';
  }
  if (typeof rec.attempt !== 'number' || !Number.isSafeInteger(rec.attempt) || rec.attempt < 1) {
    return 'RANGE_INVALID_INTEGER';
  }
  if (rec.retryOf !== null && !isNonEmptyShortString(rec.retryOf)) {
    return 'COVERAGE_RETRY_ORPHAN';
  }
  if (rec.task !== scope.scopeTask || rec.role !== scope.scopeRole || rec.session !== scope.scopeSession) {
    return 'COVERAGE_SCOPE_MISMATCH';
  }
  if (rec.kind === 'turn-summary' || rec.kind === 'session-snapshot') {
    return 'CONFLICT_CUMULATIVE_SNAPSHOT';
  }
  if (rec.kind !== 'attempt-final') {
    return 'TERMINAL_INVALID_KIND';
  }
  return null;
}

function validateRecordUsage(rec) {
  if (!hasOwn(rec, 'usageComplete') || rec.usageComplete !== true) {
    return 'USAGE_UNKNOWN';
  }

  for (const field of ['H', 'M', 'O', 'total', 'reasoning']) {
    if (!hasOwn(rec, field)) return 'USAGE_MISSING';
    if (!isNonNegSafeInt(rec[field])) return 'RANGE_INVALID_INTEGER';
  }

  if (!hasOwn(rec, 'Wc')) return 'WRITE_MISSING';
  if (!isNonNegSafeInt(rec.Wc)) return 'RANGE_INVALID_INTEGER';

  if (!hasOwn(rec, 'bucketSources')) return 'USAGE_SOURCE_MISSING';
  const bsKeyErr = checkAllowedKeys(rec.bucketSources, BUCKET_SOURCE_ALLOWED_KEYS);
  if (bsKeyErr !== null) return bsKeyErr;

  const bs = rec.bucketSources;
  for (const bucket of ['H', 'M', 'O']) {
    if (!hasOwn(bs, bucket)) return 'USAGE_SOURCE_MISSING';
    if (bs[bucket] !== 'reported') return 'USAGE_SOURCE_INVALID';
  }

  if (!hasOwn(bs, 'Wc') || (bs.Wc !== 'reported' && bs.Wc !== 'notApplicable')) {
    return 'WRITE_SOURCE_UNKNOWN';
  }
  if (!hasOwn(bs, 'reasoning') || bs.reasoning !== 'reported') return 'USAGE_SOURCE_INVALID';
  if (!hasOwn(bs, 'total') || bs.total !== 'reported') return 'USAGE_SOURCE_INVALID';

  if (rec.Wc > 0) return 'WRITE_NONZERO_UNSUPPORTED';
  if (rec.reasoning > rec.O) return 'TOTAL_REASONING_EXCEEDS_O';

  const sum = BigInt(rec.H) + BigInt(rec.M) + BigInt(rec.O) + BigInt(rec.Wc);
  if (sum !== BigInt(rec.total)) return 'TOTAL_MISMATCH';

  return null;
}

export function estimate(batch) {
  const shapeErr = validatePlainJsonNode(batch, new WeakSet(), true);
  if (shapeErr !== null) return unknownResult(shapeErr);

  const rootKeyErr = checkAllowedKeys(batch, BATCH_ALLOWED_KEYS);
  if (rootKeyErr !== null) return unknownResult(rootKeyErr);

  if (!hasOwn(batch, 'priceVersion') || batch.priceVersion !== PRICE_VERSION) {
    return unknownResult('PRICE_UNFROZEN');
  }
  if (!hasOwn(batch, 'mode') || (batch.mode !== 'upper' && batch.mode !== 'exact')) {
    return unknownResult('BAND_INVALID_MODE');
  }
  if (!hasOwn(batch, 'expected')) {
    return unknownResult('COVERAGE_EMPTY_EXPECTED');
  }

  const expectedInfo = validateExpectedList(batch.expected);
  if (!expectedInfo.ok) return unknownResult(expectedInfo.reason);

  if (!hasOwn(batch, 'records') || !Array.isArray(batch.records)) {
    return unknownResult('SHAPE_TYPE_ERROR');
  }

  const seenByKey = new Map();
  const seenByEvent = new Map();
  const seenByTuple = new Map();
  const evaluated = [];

  for (const rec of batch.records) {
    const recKeyErr = checkAllowedKeys(rec, RECORD_ALLOWED_KEYS);
    if (recKeyErr !== null) return unknownResult(recKeyErr);

    const idErr = validateRecordIdentityAndKind(rec, expectedInfo);
    if (idErr !== null) return unknownResult(idErr);

    const routeErr = validateRouteAndExtras(rec);
    if (routeErr !== null) return unknownResult(routeErr);

    if (rec.startEvent !== true || rec.endEvent !== true) {
      return unknownResult('TERMINAL_MISSING_BOUNDARY');
    }
    if (rec.streamComplete !== true) {
      return unknownResult('TERMINAL_INCOMPLETE_STREAM');
    }
    if (!TERMINAL_STATES.has(rec.terminal)) {
      return unknownResult('TERMINAL_INVALID_STATUS');
    }

    const usageErr = validateRecordUsage(rec);
    if (usageErr !== null) return unknownResult(usageErr);

    const timeBand = resolveTimeAndBand(rec, batch.mode);
    if (!timeBand.ok) return unknownResult(timeBand.reason);

    const tKey = tupleKeyOf(rec);
    if (seenByKey.has(rec.attemptKey)) {
      if (canonicalEqual(seenByKey.get(rec.attemptKey), rec)) {
        continue; // Exact replay: deduplicate without double-counting
      }
      return unknownResult('CONFLICT_DUPLICATE_KEY');
    }
    if (seenByEvent.has(rec.eventId)) {
      return unknownResult('CONFLICT_DUPLICATE_EVENT');
    }
    if (seenByTuple.has(tKey)) {
      return unknownResult('CONFLICT_DUPLICATE_TUPLE');
    }

    seenByKey.set(rec.attemptKey, rec);
    seenByEvent.set(rec.eventId, rec.attemptKey);
    seenByTuple.set(tKey, rec.attemptKey);
    evaluated.push({ rec, timeBand });
  }

  for (const [key, exp] of expectedInfo.expectedByKey.entries()) {
    if (!seenByKey.has(key)) {
      return unknownResult('COVERAGE_MISSING_ATTEMPT');
    }
    const rec = seenByKey.get(key);
    if (
      rec.eventId !== exp.eventId ||
      rec.task !== exp.task ||
      rec.role !== exp.role ||
      rec.session !== exp.session ||
      rec.turn !== exp.turn ||
      rec.step !== exp.step ||
      rec.attempt !== exp.attempt ||
      rec.retryOf !== exp.retryOf
    ) {
      return unknownResult('CONFLICT_IDENTITY_MISMATCH');
    }
  }

  if (seenByKey.size !== expectedInfo.expectedByKey.size) {
    return unknownResult('COVERAGE_EXTRA_RECORD');
  }

  let totalTokens = 0n;
  let totalAmountU = 0n;
  let batchUpperBound = false;
  const attempts = [];

  for (const { rec, timeBand } of evaluated) {
    totalTokens += BigInt(rec.total);
    if (totalTokens > MAX_SAFE_INT_BIG) {
      return unknownResult('RANGE_CUMULATIVE_TOKEN_OVERFLOW');
    }

    const prices = FROZEN_PRICES_FEN[rec.model][timeBand.band];
    const attemptU =
      BigInt(rec.H) * prices.H + BigInt(rec.M) * prices.M + BigInt(rec.O) * prices.O;
    totalAmountU += attemptU;
    if (timeBand.upperBound) batchUpperBound = true;

    attempts.push({
      attemptKey: rec.attemptKey,
      beijingDates: timeBand.beijingDates,
      band: timeBand.band,
      upperBound: timeBand.upperBound,
      upperBoundReason: timeBand.upperBoundReason,
      amountU: attemptU.toString(),
    });
  }

  return {
    status: 'ESTIMATED',
    syntheticOnly: true,
    sendAuthorized: false,
    priceVersion: PRICE_VERSION,
    mode: batch.mode,
    dedupedCount: attempts.length,
    amountU: totalAmountU.toString(),
    upperBound: batchUpperBound,
    upperBoundReason: batchUpperBound ? 'CROSS_BAND' : null,
    attempts,
  };
}

// ---------------------------------------------------------------------------
// Entry Point 2: reserve(group)
// ---------------------------------------------------------------------------
function evaluateReserveInternal(group) {
  const shapeErr = validatePlainJsonNode(group, new WeakSet(), true);
  if (shapeErr !== null) return { ok: false, reason: shapeErr };

  const keyErr = checkAllowedKeys(group, GROUP_ALLOWED_KEYS);
  if (keyErr !== null) return { ok: false, reason: keyErr };

  if (!hasOwn(group, 'priceVersion') || group.priceVersion !== PRICE_VERSION) {
    return { ok: false, reason: 'PRICE_UNFROZEN' };
  }
  const routeErr = validateRouteAndExtras(group);
  if (routeErr !== null) return { ok: false, reason: routeErr };

  if (!hasOwn(group, 'layer') || typeof group.layer !== 'string' || !SUPPORTED_LAYERS.has(group.layer)) {
    return { ok: false, reason: 'BOUND_UNSUPPORTED_LAYER' };
  }
  if (!hasOwn(group, 'enforced') || group.enforced !== true) {
    return { ok: false, reason: 'BOUND_NOT_ENFORCED' };
  }
  if (!hasOwn(group, 'hiddenRetries') || group.hiddenRetries !== false) {
    return { ok: false, reason: 'BOUND_HIDDEN_RETRIES' };
  }

  for (const field of ['P', 'Q', 'contextCap', 'outputCap', 'maxRetries']) {
    if (!hasOwn(group, field) || group[field] === null || group[field] === undefined) {
      return { ok: false, reason: 'BOUND_MISSING' };
    }
    if (!isNonNegSafeInt(group[field])) {
      return { ok: false, reason: 'RANGE_INVALID_INTEGER' };
    }
  }

  if (group.P <= 0 || group.Q <= 0 || group.contextCap <= 0 || group.outputCap <= 0) {
    return { ok: false, reason: 'BOUND_NON_POSITIVE' };
  }
  if (group.maxRetries > 5) {
    return { ok: false, reason: 'BOUND_RETRY_LIMIT_EXCEEDED' };
  }
  if (group.Q > group.outputCap || BigInt(group.P) + BigInt(group.Q) > BigInt(group.contextCap)) {
    return { ok: false, reason: 'BOUND_CAP_EXCEEDED' };
  }

  if (hasOwn(group, 'attemptBounds')) {
    if (!Array.isArray(group.attemptBounds)) return { ok: false, reason: 'SHAPE_TYPE_ERROR' };
    for (const ab of group.attemptBounds) {
      const abErr = checkAllowedKeys(ab, ATTEMPT_BOUND_ALLOWED_KEYS);
      if (abErr !== null) return { ok: false, reason: abErr };
      if (!hasOwn(ab, 'P') || !hasOwn(ab, 'Q')) return { ok: false, reason: 'BOUND_MISSING' };
      if (!isNonNegSafeInt(ab.P) || !isNonNegSafeInt(ab.Q)) {
        return { ok: false, reason: 'RANGE_INVALID_INTEGER' };
      }
      if (ab.P > group.P || ab.Q > group.Q) {
        return { ok: false, reason: 'BOUND_ATTEMPT_NOT_COVERED' };
      }
    }
  }

  const peakPrices = FROZEN_PRICES_FEN[group.model].peak;
  const singleU = BigInt(group.P) * peakPrices.M + BigInt(group.Q) * peakPrices.O;
  const attempts = 1 + group.maxRetries;
  const totalU = singleU * BigInt(attempts);

  return { ok: true, attempts, singleU, totalU };
}

export function reserve(group) {
  const res = evaluateReserveInternal(group);
  if (!res.ok) return unknownResult(res.reason);
  return {
    status: 'RESERVED_MATH',
    syntheticOnly: true,
    sendAuthorized: false,
    attempts: res.attempts,
    singleU: res.singleU.toString(),
    totalU: res.totalU.toString(),
  };
}

// ---------------------------------------------------------------------------
// Entry Point 3: compare(budget, group)
// ---------------------------------------------------------------------------
export function compare(budget, group) {
  const budgetShapeErr = validatePlainJsonNode(budget, new WeakSet(), true);
  if (budgetShapeErr !== null) return unknownResult(budgetShapeErr);

  const budgetKeyErr = checkAllowedKeys(budget, BUDGET_ALLOWED_KEYS);
  if (budgetKeyErr !== null) return unknownResult(budgetKeyErr);

  const reserved = evaluateReserveInternal(group);
  if (!reserved.ok) return unknownResult(reserved.reason);

  if (!hasOwn(budget, 'layer') || typeof budget.layer !== 'string' || budget.layer !== group.layer) {
    return unknownResult('BUDGET_LAYER_MISMATCH');
  }
  if (!hasOwn(budget, 'unit') || budget.unit !== 'u') {
    return unknownResult('BUDGET_UNIT_INVALID');
  }

  if (!hasOwn(budget, 'tailKnown') || budget.tailKnown !== true) {
    return unknownResult('TAIL_UNKNOWN');
  }
  if (!hasOwn(budget, 'cancelConfirmed') || budget.cancelConfirmed !== true) {
    return unknownResult('TAIL_CANCEL_UNCONFIRMED');
  }
  if (!hasOwn(budget, 'T') || budget.T === null || budget.T === undefined) {
    return unknownResult('TAIL_UNKNOWN');
  }
  if (!isNonNegSafeInt(budget.T)) {
    return unknownResult('RANGE_INVALID_INTEGER');
  }

  for (const field of ['L', 'C', 'R', 'S', 'nowSec', 'marginSec', 'deadlineSec']) {
    if (!hasOwn(budget, field) || budget[field] === null || budget[field] === undefined) {
      return unknownResult('BUDGET_MISSING');
    }
    if (!isNonNegSafeInt(budget[field])) {
      return unknownResult('RANGE_INVALID_INTEGER');
    }
  }

  const timeCheck = BigInt(budget.nowSec) + BigInt(budget.marginSec);
  const deadline = BigInt(budget.deadlineSec);
  if (timeCheck >= deadline) {
    return stopResult('EXPIRED');
  }

  const totalRequired =
    BigInt(budget.C) +
    BigInt(budget.R) +
    reserved.totalU +
    BigInt(budget.T) +
    BigInt(budget.S);
  const limit = BigInt(budget.L);

  if (totalRequired < limit) {
    return {
      status: 'BELOW',
      syntheticOnly: true,
      sendAuthorized: false,
    };
  }
  if (totalRequired === limit) {
    return stopResult('EQUAL');
  }
  return stopResult('OVER');
}
