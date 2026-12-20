import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRICE_VERSION,
  SNAPSHOT_SHA256,
  formatUAsCny,
  estimate,
  reserve,
  compare,
} from './deepseek-cost-fixture.mjs';

// ---------------------------------------------------------------------------
// Independent frozen reference constants (never derived from implementation)
// ---------------------------------------------------------------------------
const IND_PRICE_VERSION = 'DS-TEXT-20261221';
const IND_SNAPSHOT_SHA256 = 'c6d16c2e547d00dd07afa29ec566e606829c0b89e0667f587529324d36bb9b7b';

const IND_FIXED_VECTOR = { H: 1000, M: 2000, O: 500, Wc: 0, total: 3500 };
const IND_FIXED_EXPECTATIONS = {
  flashPeak: { u: '804000', cny: '0.00804' },
  flashOffpeak: { u: '402000', cny: '0.00402' },
  proPeak: { u: '3180000', cny: '0.0318' },
  proOffpeak: { u: '1590000', cny: '0.0159' },
};

const IND_SINGLE_TOKEN_EXPECTED_U = {
  'deepseek-flash': {
    peak: { H: '4', M: '200', O: '800' },
    offpeak: { H: '2', M: '100', O: '400' },
  },
  'deepseek-v4-pro': {
    peak: { H: '30', M: '900', O: '2700' },
    offpeak: { H: '15', M: '450', O: '1350' },
  },
};

// ---------------------------------------------------------------------------
// Synthetic test helpers (only construct plain JSON test inputs)
// ---------------------------------------------------------------------------
function makeExpectedEntry(overrides = {}) {
  return {
    attemptKey: 'att-1',
    eventId: 'evt-1',
    task: 'PF-COST-SYNTH',
    role: 'builder',
    session: 'syn-sess-1',
    turn: 1,
    step: 1,
    attempt: 1,
    retryOf: null,
    ...overrides,
  };
}

function makeRecord(overrides = {}) {
  const { bucketSources: bucketSourceOverrides, ...rest } = overrides;
  return {
    attemptKey: 'att-1',
    eventId: 'evt-1',
    task: 'PF-COST-SYNTH',
    role: 'builder',
    session: 'syn-sess-1',
    turn: 1,
    step: 1,
    attempt: 1,
    retryOf: null,
    kind: 'attempt-final',
    startEvent: true,
    endEvent: true,
    streamComplete: true,
    terminal: 'success',
    start: '2026-12-18T10:00:00+08:00',
    end: '2026-12-18T10:00:05+08:00',
    errorSec: 0,
    provider: 'deepseek',
    channel: 'official-text',
    model: 'deepseek-flash',
    extras: 'none',
    usageComplete: true,
    H: 1000,
    M: 2000,
    O: 500,
    Wc: 0,
    total: 3500,
    reasoning: 100,
    bucketSources: {
      H: 'reported',
      M: 'reported',
      O: 'reported',
      Wc: 'reported',
      reasoning: 'reported',
      total: 'reported',
      ...(bucketSourceOverrides ?? {}),
    },
    ...rest,
  };
}

function makeBatch(records, expected, overrides = {}) {
  return {
    priceVersion: IND_PRICE_VERSION,
    mode: 'exact',
    expected: expected ?? [makeExpectedEntry()],
    records: records ?? [makeRecord()],
    ...overrides,
  };
}

function makeGroup(overrides = {}) {
  return {
    priceVersion: IND_PRICE_VERSION,
    provider: 'deepseek',
    channel: 'official-text',
    model: 'deepseek-flash',
    extras: 'none',
    layer: 'send-layer',
    enforced: true,
    hiddenRetries: false,
    P: 3000,
    Q: 500,
    contextCap: 3500,
    outputCap: 500,
    maxRetries: 5,
    ...overrides,
  };
}

function makeBudget(overrides = {}) {
  return {
    layer: 'send-layer',
    unit: 'u',
    L: 6000401,
    C: 100,
    R: 200,
    T: 30,
    S: 70,
    tailKnown: true,
    cancelConfirmed: true,
    nowSec: 10,
    marginSec: 2,
    deadlineSec: 13,
    ...overrides,
  };
}

function assertRejected(res, expectedReasonOrPrefix) {
  assert.equal(res.status, 'UNKNOWN');
  assert.equal(res.syntheticOnly, true);
  assert.equal(res.sendAuthorized, false);
  assert.equal(typeof res.reason, 'string');
  assert.ok(res.reason.length > 0);
  if (expectedReasonOrPrefix) {
    assert.ok(
      res.reason.startsWith(expectedReasonOrPrefix),
      `Expected reason starting with "${expectedReasonOrPrefix}", got "${res.reason}"`,
    );
  }
  assert.equal('amountU' in res, false);
  assert.equal('attempts' in res, false);
  assert.equal('singleU' in res, false);
  assert.equal('totalU' in res, false);
}

// ---------------------------------------------------------------------------
// C1: Frozen unit prices & independent BigInt hand calculation
// ---------------------------------------------------------------------------
test('C1 frozen snapshot version and fixed vector across all 4 model-band pairs', () => {
  assert.equal(PRICE_VERSION, IND_PRICE_VERSION);
  assert.equal(SNAPSHOT_SHA256, IND_SNAPSHOT_SHA256);

  const cases = [
    {
      label: 'flashPeak',
      model: 'deepseek-flash',
      start: '2026-12-18T10:00:00+08:00',
      end: '2026-12-18T10:00:00+08:00',
      expectedBand: 'peak',
      expected: IND_FIXED_EXPECTATIONS.flashPeak,
    },
    {
      label: 'flashOffpeak',
      model: 'deepseek-flash',
      start: '2026-12-18T20:00:00+08:00',
      end: '2026-12-18T20:00:00+08:00',
      expectedBand: 'offpeak',
      expected: IND_FIXED_EXPECTATIONS.flashOffpeak,
    },
    {
      label: 'proPeak',
      model: 'deepseek-v4-pro',
      start: '2026-12-18T10:00:00+08:00',
      end: '2026-12-18T10:00:00+08:00',
      expectedBand: 'peak',
      expected: IND_FIXED_EXPECTATIONS.proPeak,
    },
    {
      label: 'proOffpeak',
      model: 'deepseek-v4-pro',
      start: '2026-12-18T20:00:00+08:00',
      end: '2026-12-18T20:00:00+08:00',
      expectedBand: 'offpeak',
      expected: IND_FIXED_EXPECTATIONS.proOffpeak,
    },
  ];

  for (const c of cases) {
    const res = estimate(
      makeBatch([
        makeRecord({
          model: c.model,
          start: c.start,
          end: c.end,
          H: IND_FIXED_VECTOR.H,
          M: IND_FIXED_VECTOR.M,
          O: IND_FIXED_VECTOR.O,
          Wc: IND_FIXED_VECTOR.Wc,
          total: IND_FIXED_VECTOR.total,
        }),
      ]),
    );
    assert.equal(res.status, 'ESTIMATED', c.label);
    assert.equal(res.syntheticOnly, true);
    assert.equal(res.sendAuthorized, false);
    assert.equal(res.amountU, c.expected.u, c.label);
    assert.equal(formatUAsCny(res.amountU), c.expected.cny, c.label);
    assert.equal(res.attempts[0].band, c.expectedBand, c.label);
  }
});

test('C1 single-token bucket isolation preserves 10^-8 CNY minimum unit without loss', () => {
  const times = {
    peak: '2026-12-18T09:30:00+08:00',
    offpeak: '2026-12-18T08:30:00+08:00',
  };
  for (const model of ['deepseek-flash', 'deepseek-v4-pro']) {
    for (const band of ['peak', 'offpeak']) {
      for (const bucket of ['H', 'M', 'O']) {
        const counts = { H: 0, M: 0, O: 0, Wc: 0, total: 1, reasoning: 0, [bucket]: 1 };
        const res = estimate(
          makeBatch([
            makeRecord({
              model,
              start: times[band],
              end: times[band],
              ...counts,
            }),
          ]),
        );
        assert.equal(res.status, 'ESTIMATED');
        assert.equal(res.amountU, IND_SINGLE_TOKEN_EXPECTED_U[model][band][bucket]);
      }
    }
  }
});

test('C1 MAX_SAFE_INTEGER output tokens use exact BigInt multiplication without Number precision loss', () => {
  // Independent BigInt products:
  // 9007199254740991 * 2700 = 24319437987800675700
  // 9007199254740991 * 800  = 7205759403792792800
  const maxSafe = 9007199254740991;
  const proRes = estimate(
    makeBatch([
      makeRecord({
        model: 'deepseek-v4-pro',
        start: '2026-12-18T10:00:00+08:00',
        end: '2026-12-18T10:00:00+08:00',
        H: 0,
        M: 0,
        O: maxSafe,
        Wc: 0,
        total: maxSafe,
        reasoning: 0,
      }),
    ]),
  );
  assert.equal(proRes.status, 'ESTIMATED');
  assert.equal(proRes.amountU, '24319437987800675700');
  assert.equal(formatUAsCny(proRes.amountU), '243194379878.006757');

  const flashRes = estimate(
    makeBatch([
      makeRecord({
        model: 'deepseek-flash',
        start: '2026-12-18T10:00:00+08:00',
        end: '2026-12-18T10:00:00+08:00',
        H: 0,
        M: 0,
        O: maxSafe,
        Wc: 0,
        total: maxSafe,
        reasoning: 0,
      }),
    ]),
  );
  assert.equal(flashRes.status, 'ESTIMATED');
  assert.equal(flashRes.amountU, '7205759403792792800');
  assert.equal(formatUAsCny(flashRes.amountU), '72057594037.927928');
  assert.equal(formatUAsCny('0'), '0');
  assert.equal(formatUAsCny('4'), '0.00000004');
});

// ---------------------------------------------------------------------------
// C2: Asia/Shanghai calendar, cutovers, UTC rollover, cross-band & errorSec
// ---------------------------------------------------------------------------
test('C2 four cutover boundaries (-1s, at, +1s) on 2026-12-18 Beijing time and UTC', () => {
  const cutovers = [
    // 09:00:00 Beijing == 01:00:00Z
    { ts: '2026-12-18T08:59:59+08:00', band: 'offpeak', u: '402000' },
    { ts: '2026-12-18T09:00:00+08:00', band: 'peak', u: '804000' },
    { ts: '2026-12-18T09:00:01+08:00', band: 'peak', u: '804000' },
    { ts: '2026-12-18T01:00:00Z', band: 'peak', u: '804000' },
    // 12:00:00 Beijing == 04:00:00Z
    { ts: '2026-12-18T11:59:59+08:00', band: 'peak', u: '804000' },
    { ts: '2026-12-18T12:00:00+08:00', band: 'offpeak', u: '402000' },
    { ts: '2026-12-18T12:00:01+08:00', band: 'offpeak', u: '402000' },
    { ts: '2026-12-18T04:00:00Z', band: 'offpeak', u: '402000' },
    // 14:00:00 Beijing == 06:00:00Z
    { ts: '2026-12-18T13:59:59+08:00', band: 'offpeak', u: '402000' },
    { ts: '2026-12-18T14:00:00+08:00', band: 'peak', u: '804000' },
    { ts: '2026-12-18T14:00:01+08:00', band: 'peak', u: '804000' },
    { ts: '2026-12-18T06:00:00Z', band: 'peak', u: '804000' },
    // 18:00:00 Beijing == 10:00:00Z
    { ts: '2026-12-18T17:59:59+08:00', band: 'peak', u: '804000' },
    { ts: '2026-12-18T18:00:00+08:00', band: 'offpeak', u: '402000' },
    { ts: '2026-12-18T18:00:01+08:00', band: 'offpeak', u: '402000' },
    { ts: '2026-12-18T10:00:00Z', band: 'offpeak', u: '402000' },
  ];

  for (const item of cutovers) {
    const res = estimate(
      makeBatch([makeRecord({ start: item.ts, end: item.ts, errorSec: 0 })]),
    );
    assert.equal(res.status, 'ESTIMATED', item.ts);
    assert.equal(res.amountU, item.u, item.ts);
    assert.equal(res.attempts[0].band, item.band, item.ts);
    assert.deepEqual(res.attempts[0].beijingDates, ['2026-12-18'], item.ts);
  }
});

test('C2 UTC day rollover, cross-day midnight, weekend, and 2026-01-01 holiday', () => {
  // 2026-12-17T16:00:00Z -> Beijing 2026-12-18 00:00:00
  const roll18 = estimate(
    makeBatch([makeRecord({ start: '2026-12-17T16:00:00Z', end: '2026-12-17T16:00:00Z', errorSec: 0 })]),
  );
  assert.equal(roll18.status, 'ESTIMATED');
  assert.deepEqual(roll18.attempts[0].beijingDates, ['2026-12-18']);
  assert.equal(roll18.attempts[0].band, 'offpeak');
  assert.equal(roll18.amountU, '402000');

  // 2026-12-18T16:00:00Z -> Beijing 2026-12-19 00:00:00
  const roll19 = estimate(
    makeBatch([makeRecord({ start: '2026-12-18T16:00:00Z', end: '2026-12-18T16:00:00Z', errorSec: 0 })]),
  );
  assert.equal(roll19.status, 'ESTIMATED');
  assert.deepEqual(roll19.attempts[0].beijingDates, ['2026-12-19']);
  assert.equal(roll19.attempts[0].band, 'offpeak');
  assert.equal(roll19.amountU, '402000');

  // Cross-day 2026-12-18 23:59:59 to 2026-12-19 00:00:01 -> both offpeak
  const crossDay = estimate(
    makeBatch([
      makeRecord({
        start: '2026-12-18T23:59:59+08:00',
        end: '2026-12-19T00:00:01+08:00',
        errorSec: 0,
      }),
    ]),
  );
  assert.equal(crossDay.status, 'ESTIMATED');
  assert.deepEqual(crossDay.attempts[0].beijingDates, ['2026-12-18', '2026-12-19']);
  assert.equal(crossDay.attempts[0].band, 'offpeak');
  assert.equal(crossDay.attempts[0].upperBound, false);
  assert.equal(crossDay.amountU, '402000');

  // 2026-01-01 (Thursday, New Year's Day holiday) 10:00 -> offpeak
  // 2026-12-19 (Saturday) 10:00 -> offpeak
  // 2026-12-20 (Sunday) 10:00 -> offpeak
  for (const [ts, date] of [
    ['2026-01-01T10:00:00+08:00', '2026-01-01'],
    ['2026-12-19T10:00:00+08:00', '2026-12-19'],
    ['2026-12-20T10:00:00+08:00', '2026-12-20'],
  ]) {
    const res = estimate(makeBatch([makeRecord({ start: ts, end: ts, errorSec: 0 })]));
    assert.equal(res.status, 'ESTIMATED', ts);
    assert.deepEqual(res.attempts[0].beijingDates, [date], ts);
    assert.equal(res.attempts[0].band, 'offpeak', ts);
    assert.equal(res.amountU, '402000', ts);
  }
});

test('C2 cross-band intervals and errorSec boundary touching (upper vs exact)', () => {
  const crossIntervals = [
    // Both endpoints peak, middle offpeak
    { label: 'lunch-gap', start: '2026-12-18T11:59:59+08:00', end: '2026-12-18T14:00:01+08:00', errorSec: 0 },
    // Both endpoints offpeak, middle peak
    { label: 'morning-wrap', start: '2026-12-18T08:59:00+08:00', end: '2026-12-18T12:01:00+08:00', errorSec: 0 },
    // Peak to cutover offpeak
    { label: 'noon-touch', start: '2026-12-18T11:59:59+08:00', end: '2026-12-18T12:00:00+08:00', errorSec: 0 },
    // 08:59:59 ± 1s extends into [08:59:58, 09:00:00] touching 09:00:00 peak
    { label: 'error-touch', start: '2026-12-18T08:59:59+08:00', end: '2026-12-18T08:59:59+08:00', errorSec: 1 },
  ];

  for (const ci of crossIntervals) {
    const upperRes = estimate(
      makeBatch(
        [makeRecord({ start: ci.start, end: ci.end, errorSec: ci.errorSec })],
        undefined,
        { mode: 'upper' },
      ),
    );
    assert.equal(upperRes.status, 'ESTIMATED', ci.label);
    assert.equal(upperRes.amountU, '804000', ci.label);
    assert.equal(upperRes.upperBound, true, ci.label);
    assert.equal(upperRes.upperBoundReason, 'CROSS_BAND', ci.label);
    assert.equal(upperRes.attempts[0].band, 'peak', ci.label);
    assert.equal(upperRes.attempts[0].upperBound, true, ci.label);

    const exactRes = estimate(
      makeBatch(
        [makeRecord({ start: ci.start, end: ci.end, errorSec: ci.errorSec })],
        undefined,
        { mode: 'exact' },
      ),
    );
    assertRejected(exactRes, 'BAND_');
  }

  // Batch summary upperBound=true propagates if one of two attempts is cross-band
  const mixedUpperBatch = estimate(
    makeBatch(
      [
        makeRecord({
          attemptKey: 'att-1',
          eventId: 'evt-1',
          attempt: 1,
          retryOf: null,
          start: '2026-12-18T20:00:00+08:00',
          end: '2026-12-18T20:00:01+08:00',
          errorSec: 0,
        }),
        makeRecord({
          attemptKey: 'att-2',
          eventId: 'evt-2',
          attempt: 2,
          retryOf: 'att-1',
          start: '2026-12-18T08:59:59+08:00',
          end: '2026-12-18T08:59:59+08:00',
          errorSec: 1,
        }),
      ],
      [
        makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
        makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
      ],
      { mode: 'upper' },
    ),
  );
  assert.equal(mixedUpperBatch.status, 'ESTIMATED');
  assert.equal(mixedUpperBatch.upperBound, true);
  assert.equal(mixedUpperBatch.upperBoundReason, 'CROSS_BAND');
  assert.equal(mixedUpperBatch.amountU, '1206000'); // 402000 + 804000
});

test('C2 rejects invalid timestamps, out-of-calendar dates, dayType conflict, and missing/unbounded time in both modes', () => {
  const badTimeRecords = [
    makeRecord({ start: '2026-12-18T10:00:00', end: '2026-12-18T10:00:00' }), // missing tz
    makeRecord({ start: '2026-12-18T10:00:00+09:00', end: '2026-12-18T10:00:00+09:00' }), // non-Z/+08:00
    makeRecord({ start: '2026-12-18T10:00:00.000Z', end: '2026-12-18T10:00:00.000Z' }), // fractional
    makeRecord({ start: '2026-02-29T10:00:00+08:00', end: '2026-02-29T10:00:00+08:00' }), // non-leap Feb 29
    makeRecord({ start: '2026-04-31T10:00:00+08:00', end: '2026-04-31T10:00:00+08:00' }), // Apr 31
    makeRecord({ start: '2026-12-18T10:00:05+08:00', end: '2026-12-18T10:00:00+08:00' }), // reverse interval
    makeRecord({ start: '2026-12-21T10:00:00+08:00', end: '2026-12-21T10:00:00+08:00' }), // outside frozen calendar
    makeRecord({ start: '2026-12-20T23:59:59+08:00', end: '2026-12-20T23:59:59+08:00', errorSec: 1 }), // errorSec spills to 12-21
    makeRecord({ start: '2026-01-01T10:00:00+08:00', end: '2026-01-01T10:00:00+08:00', dayType: 'workday' }), // conflicts with holiday
    makeRecord({ start: '2026-12-18T10:00:00+08:00', end: '2026-12-18T10:00:00+08:00', dayType: 'holiday' }), // conflicts with workday
    (() => {
      const r = makeRecord();
      delete r.start;
      return r;
    })(),
    (() => {
      const r = makeRecord();
      delete r.errorSec;
      return r;
    })(),
    makeRecord({ errorSec: Infinity }),
    makeRecord({ errorSec: -1 }),
  ];

  for (const mode of ['upper', 'exact']) {
    for (const rec of badTimeRecords) {
      const res = estimate(makeBatch([rec], undefined, { mode }));
      assertRejected(res);
      assert.ok(
        res.reason.startsWith('TIME_') || res.reason.startsWith('RANGE_') || res.reason.startsWith('SHAPE_'),
        `Unexpected reason for bad time: ${res.reason}`,
      );
    }
  }
});

// ---------------------------------------------------------------------------
// C3: Deduplication, conflicts, coverage, terminals, usage, route, extras, security
// ---------------------------------------------------------------------------
test('C3 exact replay deduplication, retry billing, mixed bands/models, and explicit all-zero', () => {
  // Exact replay with reordered object keys -> counted once
  const r1 = makeRecord();
  const r1Reordered = {
    total: 3500,
    reasoning: 100,
    Wc: 0,
    O: 500,
    M: 2000,
    H: 1000,
    bucketSources: {
      total: 'reported',
      reasoning: 'reported',
      Wc: 'reported',
      O: 'reported',
      M: 'reported',
      H: 'reported',
    },
    usageComplete: true,
    extras: 'none',
    model: 'deepseek-flash',
    channel: 'official-text',
    provider: 'deepseek',
    errorSec: 0,
    end: '2026-12-18T10:00:05+08:00',
    start: '2026-12-18T10:00:00+08:00',
    terminal: 'success',
    streamComplete: true,
    endEvent: true,
    startEvent: true,
    kind: 'attempt-final',
    retryOf: null,
    attempt: 1,
    step: 1,
    turn: 1,
    session: 'syn-sess-1',
    role: 'builder',
    task: 'PF-COST-SYNTH',
    eventId: 'evt-1',
    attemptKey: 'att-1',
  };
  const dedupRes = estimate(makeBatch([r1, r1Reordered], [makeExpectedEntry()]));
  assert.equal(dedupRes.status, 'ESTIMATED');
  assert.equal(dedupRes.dedupedCount, 1);
  assert.equal(dedupRes.amountU, '804000');

  // Failed + retry success = 2 * 804000 = 1608000 u
  const failRetry = estimate(
    makeBatch(
      [
        makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null, terminal: 'failed' }),
        makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1', terminal: 'success' }),
      ],
      [
        makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
        makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
      ],
    ),
  );
  assert.equal(failRetry.status, 'ESTIMATED');
  assert.equal(failRetry.dedupedCount, 2);
  assert.equal(failRetry.amountU, '1608000');

  // Rejected + cancelled + success = 3 * 804000 = 2412000 u
  const rejCancelRetry = estimate(
    makeBatch(
      [
        makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null, terminal: 'rejected' }),
        makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1', terminal: 'cancelled' }),
        makeRecord({ attemptKey: 'att-3', eventId: 'evt-3', attempt: 3, retryOf: 'att-2', terminal: 'success' }),
      ],
      [
        makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
        makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
        makeExpectedEntry({ attemptKey: 'att-3', eventId: 'evt-3', attempt: 3, retryOf: 'att-2' }),
      ],
    ),
  );
  assert.equal(rejCancelRetry.status, 'ESTIMATED');
  assert.equal(rejCancelRetry.dedupedCount, 3);
  assert.equal(rejCancelRetry.amountU, '2412000');

  // Peak + offpeak = 804000 + 402000 = 1206000 u
  const peakOffpeak = estimate(
    makeBatch(
      [
        makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null, start: '2026-12-18T10:00:00+08:00', end: '2026-12-18T10:00:00+08:00' }),
        makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1', start: '2026-12-18T20:00:00+08:00', end: '2026-12-18T20:00:00+08:00' }),
      ],
      [
        makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
        makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
      ],
    ),
  );
  assert.equal(peakOffpeak.status, 'ESTIMATED');
  assert.equal(peakOffpeak.amountU, '1206000');

  // Allocated different models per attempt: Flash peak (804000) + Pro peak (3180000) = 3984000 u
  const diffModels = estimate(
    makeBatch(
      [
        makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', step: 1, attempt: 1, retryOf: null, model: 'deepseek-flash' }),
        makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', step: 2, attempt: 1, retryOf: null, model: 'deepseek-v4-pro' }),
      ],
      [
        makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', step: 1, attempt: 1, retryOf: null }),
        makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', step: 2, attempt: 1, retryOf: null }),
      ],
    ),
  );
  assert.equal(diffModels.status, 'ESTIMATED');
  assert.equal(diffModels.amountU, '3984000');

  // Explicit all-zero with Wc notApplicable -> 0 u
  const allZero = estimate(
    makeBatch([
      makeRecord({
        H: 0,
        M: 0,
        O: 0,
        Wc: 0,
        total: 0,
        reasoning: 0,
        bucketSources: {
          H: 'reported',
          M: 'reported',
          O: 'reported',
          Wc: 'notApplicable',
          reasoning: 'reported',
          total: 'reported',
        },
      }),
    ]),
  );
  assert.equal(allZero.status, 'ESTIMATED');
  assert.equal(allZero.amountU, '0');
});

test('C3 rejects SHAPE & RANGE defects (prototype pollution, accessors, extra keys, bad numbers, overflow)', () => {
  const protoBatch = makeBatch();
  const polluted = JSON.parse('{"__proto__":{"polluted":true}}');
  protoBatch.records = [Object.assign(makeRecord(), polluted)];
  assertRejected(estimate(protoBatch), 'SHAPE_');

  const ctorObj = JSON.parse('{"constructor":{"x":1}}');
  assertRejected(estimate(makeBatch([Object.assign(makeRecord(), ctorObj)])), 'SHAPE_');

  const prototypeKeyObj = JSON.parse('{"prototype":{"x":1}}');
  assertRejected(estimate(makeBatch([Object.assign(makeRecord(), prototypeKeyObj)])), 'SHAPE_');

  // Custom prototype inheritance
  const customProto = Object.assign(Object.create({ H: 1000 }), makeRecord());
  assertRejected(estimate(makeBatch([customProto])), 'SHAPE_');

  // Getter accessor
  const getterRec = makeRecord();
  delete getterRec.H;
  Object.defineProperty(getterRec, 'H', { enumerable: true, get: () => 1000 });
  assertRejected(estimate(makeBatch([getterRec])), 'SHAPE_');

  // Extra unwhitelisted fields (e.g. prompt/account/secret)
  assertRejected(estimate(makeBatch([makeRecord({ prompt: 'secret' })])), 'SHAPE_');
  assertRejected(estimate(makeBatch([makeRecord({ apiKey: 'sk-test' })])), 'SHAPE_');

  // Sparse array
  const sparseRecords = [makeRecord()];
  sparseRecords.length = 2;
  assertRejected(estimate(makeBatch(sparseRecords)), 'SHAPE_');

  // Range defects: negative, float, unsafe integer, NaN, Infinity, string numeric
  for (const badVal of [-1, 1.5, 9007199254740992, NaN, Infinity, '1000']) {
    assertRejected(estimate(makeBatch([makeRecord({ H: badVal })])), 'RANGE_');
  }

  // Cumulative token overflow across two deduplicated attempts (> 9007199254740991)
  const overflowBatch = estimate(
    makeBatch(
      [
        makeRecord({
          attemptKey: 'att-1',
          eventId: 'evt-1',
          attempt: 1,
          retryOf: null,
          H: 0,
          M: 0,
          O: 9007199254740991,
          Wc: 0,
          total: 9007199254740991,
          reasoning: 0,
        }),
        makeRecord({
          attemptKey: 'att-2',
          eventId: 'evt-2',
          attempt: 2,
          retryOf: 'att-1',
          H: 0,
          M: 0,
          O: 1,
          Wc: 0,
          total: 1,
          reasoning: 0,
        }),
      ],
      [
        makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
        makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
      ],
    ),
  );
  assertRejected(overflowBatch, 'RANGE_');
});

test('C3 rejects CONFLICT & COVERAGE defects', () => {
  // Same attemptKey with modified usage AND synchronously modified total
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ H: 1000, total: 3500 }),
          makeRecord({ H: 1001, total: 3501 }),
        ],
        [makeExpectedEntry()],
      ),
    ),
    'CONFLICT_',
  );

  // Same eventId with different attemptKey
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeRecord({ attemptKey: 'att-2', eventId: 'evt-1', attempt: 2, retryOf: 'att-1' }),
        ],
        [
          makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
        ],
      ),
    ),
    'CONFLICT_',
  );

  // Same 6-tuple with different attemptKey
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1 }),
          makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 1 }),
        ],
        [
          makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1 }),
          makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 1 }),
        ],
      ),
    ),
    'CONFLICT_',
  );

  // Empty expected
  assertRejected(estimate(makeBatch([makeRecord()], [])), 'COVERAGE_');

  // Missing retryOf / orphan retry
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: null }),
        ],
        [
          makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: null }),
        ],
      ),
    ),
    'COVERAGE_',
  );

  // Wrong retry chain target
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-999' }),
        ],
        [
          makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-999' }),
        ],
      ),
    ),
    'COVERAGE_',
  );

  // Missing attempt (expected 2, got 1)
  assertRejected(
    estimate(
      makeBatch(
        [makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null })],
        [
          makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
        ],
      ),
    ),
    'COVERAGE_',
  );

  // Extra attempt (expected 1, got 2)
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', attempt: 2, retryOf: 'att-1' }),
        ],
        [makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null })],
      ),
    ),
    'COVERAGE_',
  );

  // Cumulative turn/session snapshot rejected
  assertRejected(estimate(makeBatch([makeRecord({ kind: 'turn-summary' })])), 'CONFLICT_');
  assertRejected(estimate(makeBatch([makeRecord({ kind: 'session-snapshot' })])), 'CONFLICT_');

  // Attempt number gap (1 -> 3) rejected
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeRecord({ attemptKey: 'att-3', eventId: 'evt-3', attempt: 3, retryOf: 'att-1' }),
        ],
        [
          makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', attempt: 1, retryOf: null }),
          makeExpectedEntry({ attemptKey: 'att-3', eventId: 'evt-3', attempt: 3, retryOf: 'att-1' }),
        ],
      ),
    ),
    'COVERAGE_',
  );

  // Cross-task / cross-session scope mismatch rejected
  assertRejected(
    estimate(
      makeBatch(
        [
          makeRecord({ attemptKey: 'att-1', eventId: 'evt-1', step: 1, attempt: 1, retryOf: null }),
          makeRecord({ attemptKey: 'att-2', eventId: 'evt-2', step: 2, attempt: 1, retryOf: null, task: 'OTHER-TASK' }),
        ],
        [
          makeExpectedEntry({ attemptKey: 'att-1', eventId: 'evt-1', step: 1, attempt: 1, retryOf: null }),
          makeExpectedEntry({ attemptKey: 'att-2', eventId: 'evt-2', step: 2, attempt: 1, retryOf: null }),
        ],
      ),
    ),
    'COVERAGE_',
  );
});

test('C3 rejects TERMINAL, USAGE, TOTAL, WRITE, ROUTE, EXTRA, and PRICE defects', () => {
  // TERMINAL
  assertRejected(estimate(makeBatch([makeRecord({ startEvent: false })])), 'TERMINAL_');
  assertRejected(estimate(makeBatch([makeRecord({ endEvent: false })])), 'TERMINAL_');
  assertRejected(estimate(makeBatch([makeRecord({ streamComplete: false })])), 'TERMINAL_');
  assertRejected(estimate(makeBatch([makeRecord({ terminal: 'running' })])), 'TERMINAL_');

  // USAGE
  assertRejected(estimate(makeBatch([makeRecord({ usageComplete: false })])), 'USAGE_');
  for (const field of ['H', 'M', 'O', 'total', 'reasoning']) {
    const r = makeRecord();
    delete r[field];
    assertRejected(estimate(makeBatch([r])), 'USAGE_');
  }
  assertRejected(estimate(makeBatch([makeRecord({ bucketSources: { M: 'projected' } })])), 'USAGE_');
  assertRejected(estimate(makeBatch([makeRecord({ bucketSources: { H: 'defaultZero' } })])), 'USAGE_');
  assertRejected(estimate(makeBatch([makeRecord({ bucketSources: { O: 'unknown' } })])), 'USAGE_');

  // TOTAL & WRITE
  assertRejected(estimate(makeBatch([makeRecord({ total: 3501 })])), 'TOTAL_');
  assertRejected(estimate(makeBatch([makeRecord({ reasoning: 501 })])), 'TOTAL_');
  // Wc > 0 rejected even when total matches H+M+O+Wc
  assertRejected(estimate(makeBatch([makeRecord({ Wc: 10, total: 3510 })])), 'WRITE_');
  const missingWc = makeRecord();
  delete missingWc.Wc;
  assertRejected(estimate(makeBatch([missingWc])), 'WRITE_');
  assertRejected(
    estimate(makeBatch([makeRecord({ Wc: 0, bucketSources: { Wc: 'unknown' } })])),
    'WRITE_',
  );

  // ROUTE
  const missingChannel = makeRecord();
  delete missingChannel.channel;
  assertRejected(estimate(makeBatch([missingChannel])), 'ROUTE_');
  const missingModel = makeRecord();
  delete missingModel.model;
  assertRejected(estimate(makeBatch([missingModel])), 'ROUTE_');
  assertRejected(estimate(makeBatch([makeRecord({ channel: 'mixed' })])), 'ROUTE_');
  assertRejected(
    estimate(
      makeBatch([
        makeRecord({
          routes: [
            { provider: 'deepseek', channel: 'official-text', model: 'deepseek-flash' },
            { provider: 'deepseek', channel: 'official-text', model: 'deepseek-v4-pro' },
          ],
        }),
      ]),
    ),
    'ROUTE_',
  );
  for (const legacyModel of ['deepseek-chat', 'deepseek-reasoner', 'deepseek-v3']) {
    assertRejected(estimate(makeBatch([makeRecord({ model: legacyModel })])), 'ROUTE_');
  }
  assertRejected(estimate(makeBatch([makeRecord({ provider: 'openai' })])), 'ROUTE_');
  for (const badChan of ['codex', 'agy', 'codebuddy', 'third-party']) {
    assertRejected(estimate(makeBatch([makeRecord({ channel: badChan })])), 'ROUTE_');
  }

  // EXTRA
  const missingExtras = makeRecord();
  delete missingExtras.extras;
  assertRejected(estimate(makeBatch([missingExtras])), 'EXTRA_');
  for (const badExtra of ['unknown', 'search', 'fetch', 'ocr', 'voice']) {
    assertRejected(estimate(makeBatch([makeRecord({ extras: badExtra })])), 'EXTRA_');
  }

  // PRICE
  assertRejected(estimate(makeBatch(undefined, undefined, { priceVersion: 'DS-TEXT-20260101' })), 'PRICE_');
});

test('C3 rejects missing, inherited, or non-reported reasoning/total bucketSources without leaking amounts', () => {
  // Missing reasoning source
  const missingReasoning = makeRecord();
  delete missingReasoning.bucketSources.reasoning;
  const resMissingReasoning = estimate(makeBatch([missingReasoning]));
  assertRejected(resMissingReasoning, 'USAGE_SOURCE_INVALID');
  assert.equal(resMissingReasoning.reason, 'USAGE_SOURCE_INVALID');

  // Missing total source
  const missingTotal = makeRecord();
  delete missingTotal.bucketSources.total;
  const resMissingTotal = estimate(makeBatch([missingTotal]));
  assertRejected(resMissingTotal, 'USAGE_SOURCE_INVALID');
  assert.equal(resMissingTotal.reason, 'USAGE_SOURCE_INVALID');

  // Missing both reasoning and total sources
  const missingBoth = makeRecord();
  delete missingBoth.bucketSources.reasoning;
  delete missingBoth.bucketSources.total;
  const resMissingBoth = estimate(makeBatch([missingBoth]));
  assertRejected(resMissingBoth, 'USAGE_SOURCE_INVALID');
  assert.equal(resMissingBoth.reason, 'USAGE_SOURCE_INVALID');

  // Inherited reasoning/total sources via prototype rejected
  const inheritedSources = Object.assign(
    Object.create({ reasoning: 'reported', total: 'reported' }),
    { H: 'reported', M: 'reported', O: 'reported', Wc: 'reported' },
  );
  const recInherited = makeRecord();
  recInherited.bucketSources = inheritedSources;
  assertRejected(estimate(makeBatch([recInherited])), 'SHAPE_');

  // Non-reported values for reasoning and total
  for (const badSource of ['unknown', 'notApplicable', '', 'projected', null]) {
    const badReasoningRes = estimate(
      makeBatch([makeRecord({ bucketSources: { reasoning: badSource } })]),
    );
    assertRejected(badReasoningRes, 'USAGE_SOURCE_INVALID');
    assert.equal(badReasoningRes.reason, 'USAGE_SOURCE_INVALID');

    const badTotalRes = estimate(
      makeBatch([makeRecord({ bucketSources: { total: badSource } })]),
    );
    assertRejected(badTotalRes, 'USAGE_SOURCE_INVALID');
    assert.equal(badTotalRes.reason, 'USAGE_SOURCE_INVALID');
  }
});

test('C3 rejects negative zero (-0) across estimate numeric fields and replays', () => {
  for (const field of ['H', 'M', 'O', 'Wc', 'total', 'reasoning', 'errorSec']) {
    const rec = makeRecord({ [field]: -0 });
    const res = estimate(makeBatch([rec]));
    assertRejected(res, 'RANGE_INVALID_INTEGER');
    assert.equal(res.reason, 'RANGE_INVALID_INTEGER');
  }

  // All-zero record using -0 must be rejected (never ESTIMATED 0)
  const negZeroAllZero = makeRecord({
    H: -0,
    M: 0,
    O: 0,
    Wc: 0,
    total: -0,
    reasoning: 0,
  });
  const resNegZeroAllZero = estimate(makeBatch([negZeroAllZero]));
  assertRejected(resNegZeroAllZero, 'RANGE_INVALID_INTEGER');
  assert.equal(resNegZeroAllZero.reason, 'RANGE_INVALID_INTEGER');

  // Replay of +0 followed by same-key -0 must reject as RANGE_INVALID_INTEGER (never ESTIMATED or CONFLICT_DUPLICATE_KEY)
  const posZeroRec = makeRecord({
    H: 0,
    M: 0,
    O: 0,
    Wc: 0,
    total: 0,
    reasoning: 0,
  });
  const replayNegZero = estimate(makeBatch([posZeroRec, negZeroAllZero], [makeExpectedEntry()]));
  assertRejected(replayNegZero, 'RANGE_INVALID_INTEGER');
  assert.equal(replayNegZero.reason, 'RANGE_INVALID_INTEGER');

  // attempt: -0 rejected
  const negZeroAttempt = estimate(
    makeBatch(
      [makeRecord({ attempt: -0 })],
      [makeExpectedEntry({ attempt: -0 })],
    ),
  );
  assertRejected(negZeroAttempt, 'RANGE_INVALID_INTEGER');
  assert.equal(negZeroAttempt.reason, 'RANGE_INVALID_INTEGER');
});

// ---------------------------------------------------------------------------
// C4: Worst-case reservation & strict < budget comparison
// ---------------------------------------------------------------------------
test('C4 reserve computes exact worst-case N for Flash (0 and 5 retries) and Pro', () => {
  const flash0 = reserve(makeGroup({ maxRetries: 0 }));
  assert.deepEqual(flash0, {
    status: 'RESERVED_MATH',
    syntheticOnly: true,
    sendAuthorized: false,
    attempts: 1,
    singleU: '1000000',
    totalU: '1000000',
  });

  const flash5 = reserve(makeGroup({ maxRetries: 5 }));
  assert.deepEqual(flash5, {
    status: 'RESERVED_MATH',
    syntheticOnly: true,
    sendAuthorized: false,
    attempts: 6,
    singleU: '1000000',
    totalU: '6000000',
  });

  const pro0 = reserve(makeGroup({ model: 'deepseek-v4-pro', maxRetries: 0 }));
  assert.deepEqual(pro0, {
    status: 'RESERVED_MATH',
    syntheticOnly: true,
    sendAuthorized: false,
    attempts: 1,
    singleU: '4050000',
    totalU: '4050000',
  });
});

test('C4 compare enforces strict C+R+N+T+S < L and nowSec+marginSec < deadlineSec', () => {
  const group = makeGroup({ model: 'deepseek-flash', maxRetries: 5 }); // N = 6000000

  // L = 6000401 -> BELOW
  const below = compare(makeBudget({ L: 6000401 }), group);
  assert.deepEqual(below, {
    status: 'BELOW',
    syntheticOnly: true,
    sendAuthorized: false,
  });

  // L = 6000400 -> STOP / EQUAL
  const equal = compare(makeBudget({ L: 6000400 }), group);
  assert.deepEqual(equal, {
    status: 'STOP',
    syntheticOnly: true,
    sendAuthorized: false,
    reason: 'EQUAL',
  });

  // L = 6000399 -> STOP / OVER
  const over = compare(makeBudget({ L: 6000399 }), group);
  assert.deepEqual(over, {
    status: 'STOP',
    syntheticOnly: true,
    sendAuthorized: false,
    reason: 'OVER',
  });

  // Deadline 12 and 11 -> STOP / EXPIRED (nowSec=10 + marginSec=2 = 12)
  for (const dl of [12, 11]) {
    const exp = compare(makeBudget({ deadlineSec: dl }), group);
    assert.deepEqual(exp, {
      status: 'STOP',
      syntheticOnly: true,
      sendAuthorized: false,
      reason: 'EXPIRED',
    });
  }
});

test('C4 rejects missing bounds, unenforceable/hidden retries, layer/cap violations, tail/cancel gaps, pollution, and overflow without wrap', () => {
  // BOUND rejections on reserve & compare
  assertRejected(reserve(makeGroup({ enforced: false })), 'BOUND_');
  assertRejected(reserve(makeGroup({ hiddenRetries: true })), 'BOUND_');
  assertRejected(reserve(makeGroup({ maxRetries: 6 })), 'BOUND_');
  assertRejected(reserve(makeGroup({ maxRetries: -1 })), 'RANGE_');
  assertRejected(reserve(makeGroup({ P: 0 })), 'BOUND_');
  assertRejected(reserve(makeGroup({ Q: 0 })), 'BOUND_');
  assertRejected(reserve(makeGroup({ P: 3001, Q: 500, contextCap: 3500 })), 'BOUND_');
  assertRejected(reserve(makeGroup({ Q: 501, outputCap: 500 })), 'BOUND_');
  assertRejected(reserve(makeGroup({ layer: 'session' })), 'BOUND_');
  assertRejected(
    reserve(makeGroup({ attemptBounds: [{ P: 3000, Q: 500 }, { P: 3001, Q: 500 }] })),
    'BOUND_',
  );

  for (const field of ['P', 'Q', 'contextCap', 'outputCap', 'maxRetries']) {
    const g = makeGroup();
    delete g[field];
    assertRejected(reserve(g), 'BOUND_');
  }

  // BUDGET & TAIL rejections on compare
  const validGroup = makeGroup();
  for (const field of ['L', 'C', 'R', 'S', 'nowSec', 'marginSec', 'deadlineSec']) {
    const b = makeBudget();
    delete b[field];
    assertRejected(compare(b, validGroup), 'BUDGET_');
  }

  assertRejected(compare(makeBudget({ tailKnown: false }), validGroup), 'TAIL_');
  assertRejected(compare(makeBudget({ cancelConfirmed: false }), validGroup), 'TAIL_');
  const missingT = makeBudget();
  delete missingT.T;
  assertRejected(compare(missingT, validGroup), 'TAIL_');

  // External N on budget rejected
  assertRejected(compare(makeBudget({ N: 1 }), validGroup), 'SHAPE_');

  // Prototype pollution on group & budget
  assertRejected(reserve(Object.assign(makeGroup(), JSON.parse('{"__proto__":{"x":1}}'))), 'SHAPE_');
  assertRejected(
    compare(Object.assign(makeBudget(), JSON.parse('{"__proto__":{"x":1}}')), validGroup),
    'SHAPE_',
  );

  // Huge safe integers must sum in BigInt and never wrap around to BELOW
  const noWrap = compare(
    makeBudget({ L: 9007199254740991, C: 9007199254740991, R: 9007199254740991, T: 0, S: 0 }),
    validGroup,
  );
  assert.deepEqual(noWrap, {
    status: 'STOP',
    syntheticOnly: true,
    sendAuthorized: false,
    reason: 'OVER',
  });

  // Unsafe integer rejected
  assertRejected(compare(makeBudget({ C: 9007199254740992 }), validGroup), 'RANGE_');
});

test('C4 rejects negative zero (-0) across reserve and compare numeric fields', () => {
  for (const field of ['P', 'Q', 'contextCap', 'outputCap', 'maxRetries']) {
    const res = reserve(makeGroup({ [field]: -0 }));
    assertRejected(res, 'RANGE_INVALID_INTEGER');
    assert.equal(res.reason, 'RANGE_INVALID_INTEGER');
  }

  for (const ab of [{ P: -0, Q: 1 }, { P: 1, Q: -0 }]) {
    const res = reserve(makeGroup({ attemptBounds: [ab] }));
    assertRejected(res, 'RANGE_INVALID_INTEGER');
    assert.equal(res.reason, 'RANGE_INVALID_INTEGER');
  }

  const validGroup = makeGroup();
  for (const field of ['L', 'C', 'R', 'T', 'S', 'nowSec', 'marginSec', 'deadlineSec']) {
    const res = compare(makeBudget({ [field]: -0 }), validGroup);
    assertRejected(res, 'RANGE_INVALID_INTEGER');
    assert.equal(res.reason, 'RANGE_INVALID_INTEGER');
  }
});
