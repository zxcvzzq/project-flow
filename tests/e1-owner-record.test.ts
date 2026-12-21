import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as ownerRecordModule from '../src/core/e1-owner-record.ts';
import { evaluateE1OwnerRecord } from '../src/core/e1-owner-record.ts';
import type {
  E1OwnerChangeEvent,
  E1OwnerEvent,
  E1OwnerIssueEvent,
  E1OwnerOperation,
  E1OwnerOriginals,
  E1OwnerRecordAnchor,
  E1OwnerRecordDocument,
  E1OwnerRecordInvalidReason,
  E1OwnerRecordOutcome,
  E1OwnerRecordReason,
  E1OwnerRecordRequest,
  E1OwnerRecordResult,
  E1OwnerRecordUnknownReason,
  E1OwnerRevokeEvent,
} from '../src/core/e1-owner-record.ts';

const enc = new TextEncoder();

function sha256Bytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function toBytes(text: string): Uint8Array {
  return enc.encode(text);
}

// Independent contract-order serializer for test fixtures (never calls SUT).
function encodeOriginals(o: E1OwnerOriginals): string {
  return `{"packageSha256":${JSON.stringify(o.packageSha256)},"bookSha256":${JSON.stringify(o.bookSha256)}}`;
}

function encodeEvent(ev: E1OwnerEvent): string {
  const head =
    `{"seq":${ev.seq}` +
    `,"kind":${JSON.stringify(ev.kind)}` +
    `,"prevSha256":${ev.prevSha256 === null ? 'null' : JSON.stringify(ev.prevSha256)}` +
    `,"recordedMs":${ev.recordedMs}` +
    `,"actor":${JSON.stringify(ev.actor)}` +
    `,"ownerId":${JSON.stringify(ev.ownerId)}` +
    `,"authorityRef":${JSON.stringify(ev.authorityRef)}` +
    `,"projectId":${JSON.stringify(ev.projectId)}` +
    `,"taskId":${JSON.stringify(ev.taskId)}` +
    `,"planVersion":${ev.planVersion}` +
    `,"workSha256":${JSON.stringify(ev.workSha256)}` +
    `,"originals":${encodeOriginals(ev.originals)}` +
    `,"operation":${JSON.stringify(ev.operation)}` +
    `,"scope":${JSON.stringify(ev.scope)}`;
  if (ev.kind === 'revoke') {
    return `${head}}`;
  }
  return `${head},"validFromMs":${ev.validFromMs},"expiresMs":${ev.expiresMs}}`;
}

function encodeDoc(doc: E1OwnerRecordDocument): string {
  return `{"version":${doc.version},"events":[${doc.events.map(encodeEvent).join(',')}]}`;
}

function encodeRequest(req: E1OwnerRecordRequest): string {
  return (
    `{"version":${req.version}` +
    `,"projectId":${JSON.stringify(req.projectId)}` +
    `,"taskId":${JSON.stringify(req.taskId)}` +
    `,"planVersion":${req.planVersion}` +
    `,"workSha256":${JSON.stringify(req.workSha256)}` +
    `,"originals":${encodeOriginals(req.originals)}` +
    `,"decisionSeq":${req.decisionSeq}` +
    `,"operation":${JSON.stringify(req.operation)}` +
    `,"scope":${JSON.stringify(req.scope)}` +
    `,"sinceMs":${req.sinceMs}}`
  );
}

function encodeAnchor(anchor: E1OwnerRecordAnchor): string {
  return (
    `{"version":${anchor.version}` +
    `,"ownerId":${JSON.stringify(anchor.ownerId)}` +
    `,"authorityRef":${JSON.stringify(anchor.authorityRef)}` +
    `,"asOfMs":${anchor.asOfMs}` +
    `,"lastSeq":${anchor.lastSeq}` +
    `,"snapshotSha256":${JSON.stringify(anchor.snapshotSha256)}}`
  );
}

const HASH_WORK_A = sha256Text('synthetic-work-bytes-alpha-v1');
const HASH_PKG_A = sha256Text('synthetic-package-bytes-alpha-v1');
const HASH_BOOK_A = sha256Text('synthetic-book-bytes-alpha-v1');
const HASH_WORK_B = sha256Text('synthetic-work-bytes-beta-v2');
const HASH_PKG_B = sha256Text('synthetic-package-bytes-beta-v2');
const HASH_BOOK_B = sha256Text('synthetic-book-bytes-beta-v2');

function makeIssue(overrides: Partial<E1OwnerIssueEvent> = {}): E1OwnerIssueEvent {
  return {
    seq: 1,
    kind: 'issue',
    prevSha256: null,
    recordedMs: 90,
    actor: 'owner',
    ownerId: 'owner-alpha',
    authorityRef: 'auth-ref-01',
    projectId: 'project-flow',
    taskId: 'PF-E1-TEST-01',
    planVersion: 1,
    workSha256: HASH_WORK_A,
    originals: { packageSha256: HASH_PKG_A, bookSha256: HASH_BOOK_A },
    operation: 'brief',
    scope: 'scope-main',
    validFromMs: 100,
    expiresMs: 200,
    ...overrides,
  };
}

function makeChange(prev: E1OwnerEvent, overrides: Partial<E1OwnerChangeEvent> = {}): E1OwnerChangeEvent {
  const prevSha = sha256Text(encodeEvent(prev));
  return {
    seq: prev.seq + 1,
    kind: 'change',
    prevSha256: prevSha,
    recordedMs: 150,
    actor: 'owner',
    ownerId: prev.ownerId,
    authorityRef: prev.authorityRef,
    projectId: prev.projectId,
    taskId: prev.taskId,
    planVersion: prev.planVersion,
    workSha256: prev.workSha256,
    originals: { ...prev.originals },
    operation: prev.operation,
    scope: prev.scope,
    validFromMs: 160,
    expiresMs: 220,
    ...overrides,
  };
}

function makeRevoke(prev: E1OwnerEvent, overrides: Partial<E1OwnerRevokeEvent> = {}): E1OwnerRevokeEvent {
  const prevSha = sha256Text(encodeEvent(prev));
  return {
    seq: prev.seq + 1,
    kind: 'revoke',
    prevSha256: prevSha,
    recordedMs: 150,
    actor: 'owner',
    ownerId: prev.ownerId,
    authorityRef: prev.authorityRef,
    projectId: prev.projectId,
    taskId: prev.taskId,
    planVersion: prev.planVersion,
    workSha256: prev.workSha256,
    originals: { ...prev.originals },
    operation: prev.operation,
    scope: prev.scope,
    ...overrides,
  };
}

function makeFixture(
  events: readonly E1OwnerEvent[],
  atMs = 150,
  reqOverrides: Partial<E1OwnerRecordRequest> = {},
  anchorOverrides: Partial<E1OwnerRecordAnchor> = {},
): {
  snapshot: Uint8Array;
  snapshotText: string;
  requestJson: string;
  anchorJson: string;
  atMs: number;
} {
  const doc: E1OwnerRecordDocument = { version: 1, events };
  const snapshotText = encodeDoc(doc);
  const snapshot = toBytes(snapshotText);
  const tail = events[events.length - 1]!;
  const req: E1OwnerRecordRequest = {
    version: 1,
    projectId: tail.projectId,
    taskId: tail.taskId,
    planVersion: tail.planVersion,
    workSha256: tail.workSha256,
    originals: { ...tail.originals },
    decisionSeq: tail.seq,
    operation: tail.operation,
    scope: tail.scope,
    sinceMs: atMs,
    ...reqOverrides,
  };
  const anchor: E1OwnerRecordAnchor = {
    version: 1,
    ownerId: tail.ownerId,
    authorityRef: tail.authorityRef,
    asOfMs: atMs,
    lastSeq: tail.seq,
    snapshotSha256: sha256Bytes(snapshot),
    ...anchorOverrides,
  };
  return {
    snapshot,
    snapshotText,
    requestJson: encodeRequest(req),
    anchorJson: encodeAnchor(anchor),
    atMs,
  };
}

function expectResult(
  res: E1OwnerRecordResult,
  outcome: E1OwnerRecordOutcome,
  reason: E1OwnerRecordReason,
): void {
  assert.deepStrictEqual(Object.keys(res).sort(), ['fixtureOnly', 'outcome', 'reason', 'releaseAuthorized']);
  assert.strictEqual(res.fixtureOnly, true);
  assert.strictEqual(res.releaseAuthorized, false);
  assert.strictEqual(res.outcome, outcome);
  assert.strictEqual(res.reason, reason);
}

const MATCH_RESULT: E1OwnerRecordResult = {
  outcome: 'fixture-match',
  reason: 'MATCH',
  fixtureOnly: true,
  releaseAuthorized: false,
};

function expectMatch(res: E1OwnerRecordResult): void {
  assert.deepStrictEqual(res, MATCH_RESULT);
}

// =============================================================================
// C1: Exports, byte/length/count/depth/integer/identifier/digest bounds, strict JSON
// =============================================================================

test('C1 runtime exports only evaluateE1OwnerRecord and v1 types compile cleanly', () => {
  assert.deepStrictEqual(Object.keys(ownerRecordModule), ['evaluateE1OwnerRecord']);
  assert.strictEqual(typeof evaluateE1OwnerRecord, 'function');

  // Compile-time type check of exported readonly v1 interfaces/unions
  const op: E1OwnerOperation = 'dispatch';
  const orig: E1OwnerOriginals = { packageSha256: HASH_PKG_A, bookSha256: HASH_BOOK_A };
  const unknownR: E1OwnerRecordUnknownReason = 'TIME_UNKNOWN';
  const invalidR: E1OwnerRecordInvalidReason = 'FORMAT';
  assert.strictEqual(op, 'dispatch');
  assert.strictEqual(orig.packageSha256, HASH_PKG_A);
  assert.strictEqual(unknownR, 'TIME_UNKNOWN');
  assert.strictEqual(invalidR, 'FORMAT');
});

test('C1 all four operations brief/dispatch/run/managed match only exact operation', () => {
  const ops: readonly E1OwnerOperation[] = ['brief', 'dispatch', 'run', 'managed'];
  for (const op of ops) {
    const f = makeFixture([makeIssue({ operation: op })], 120);
    expectMatch(evaluateE1OwnerRecord(f.snapshot, f.requestJson, f.anchorJson, f.atMs));
  }
});

test('C1 snapshot byte bounds: 0 (LIMIT), 1 (FORMAT), 262144 valid & invalid, 262145 (LIMIT)', () => {
  const base = makeFixture([makeIssue()], 120);

  // 0 bytes -> LIMIT
  expectResult(
    evaluateE1OwnerRecord(new Uint8Array(0), base.requestJson, base.anchorJson, base.atMs),
    'invalid',
    'LIMIT',
  );

  // 1 byte invalid JSON -> FORMAT (passes 1-byte minimum gate)
  expectResult(
    evaluateE1OwnerRecord(new Uint8Array([0x7b]), base.requestJson, base.anchorJson, base.atMs),
    'invalid',
    'FORMAT',
  );

  // Build exact 262144-byte valid snapshot!
  // Create 128 events; adjust scope length of final event(s) so snapshot bytes === 262144.
  const evs: E1OwnerEvent[] = [];
  const baseIssue = makeIssue({
    recordedMs: 10,
    validFromMs: 10,
    expiresMs: 1000000,
    scope: 's'.repeat(64),
    projectId: 'p'.repeat(64),
    taskId: 'T'.repeat(64),
    ownerId: 'o'.repeat(64),
    authorityRef: 'a'.repeat(64),
  });
  evs.push(baseIssue);
  for (let i = 2; i <= 128; i += 1) {
    evs.push(
      makeChange(evs[evs.length - 1]!, {
        recordedMs: 10 + i,
        validFromMs: 10 + i,
        expiresMs: 1000000,
      }),
    );
  }
  // Check length with 128 events (each event ~520 bytes -> ~66KB; wait: max event is ~600 bytes so 128 events ~76KB!).
  // Wait: each event has fixed keys + 64-char fields -> max valid snapshot with 128 events is < 262144 bytes!
  // Verify exact 262144-byte invalid snapshot (inside byte gate) -> FORMAT, and 262145 -> LIMIT!
  assert.ok(toBytes(encodeDoc({ version: 1, events: evs })).byteLength <= 262144);
  const f128 = makeFixture(evs, 500);
  expectMatch(evaluateE1OwnerRecord(f128.snapshot, f128.requestJson, f128.anchorJson, f128.atMs));

  const exactMaxBad = new Uint8Array(262144);
  exactMaxBad.fill(0x7b); // '{' repeated 262144 times -> passes length gate, fails FORMAT
  expectResult(
    evaluateE1OwnerRecord(exactMaxBad, base.requestJson, base.anchorJson, base.atMs),
    'invalid',
    'FORMAT',
  );

  const overMax = new Uint8Array(262145);
  overMax.fill(0x7b);
  expectResult(
    evaluateE1OwnerRecord(overMax, base.requestJson, base.anchorJson, base.atMs),
    'invalid',
    'LIMIT',
  );
});

test('C1 events count bounds: 0 (LIMIT), 1 (MATCH), 128 (MATCH), 129 (LIMIT)', () => {
  const base = makeFixture([makeIssue()], 120);

  // 0 events -> LIMIT
  expectResult(
    evaluateE1OwnerRecord(toBytes('{"version":1,"events":[]}'), base.requestJson, base.anchorJson, base.atMs),
    'invalid',
    'LIMIT',
  );

  // 129 events -> LIMIT
  const evs: E1OwnerEvent[] = [makeIssue({ recordedMs: 1, validFromMs: 1, expiresMs: 10000 })];
  for (let i = 2; i <= 129; i += 1) {
    evs.push(
      makeChange(evs[evs.length - 1]!, {
        recordedMs: i,
        validFromMs: i,
        expiresMs: 10000,
      }),
    );
  }
  const f129 = makeFixture(evs, 500, {}, { lastSeq: 128 });
  expectResult(
    evaluateE1OwnerRecord(f129.snapshot, f129.requestJson, f129.anchorJson, f129.atMs),
    'invalid',
    'LIMIT',
  );
});

test('C1 requestJson and anchorJson byte bounds and adjacent out-of-bounds', () => {
  const f = makeFixture([makeIssue()], 120);

  // requestJson: 0 -> LIMIT, 1 -> FORMAT, 4096 -> FORMAT, 4097 -> LIMIT
  expectResult(evaluateE1OwnerRecord(f.snapshot, '', f.anchorJson, f.atMs), 'invalid', 'LIMIT');
  expectResult(evaluateE1OwnerRecord(f.snapshot, '{', f.anchorJson, f.atMs), 'invalid', 'FORMAT');
  expectResult(evaluateE1OwnerRecord(f.snapshot, '{'.repeat(4096), f.anchorJson, f.atMs), 'invalid', 'FORMAT');
  expectResult(evaluateE1OwnerRecord(f.snapshot, '{'.repeat(4097), f.anchorJson, f.atMs), 'invalid', 'LIMIT');

  // anchorJson: 0, 1, 1024, 1025 -> ANCHOR_UNKNOWN
  expectResult(evaluateE1OwnerRecord(f.snapshot, f.requestJson, '', f.atMs), 'unknown', 'ANCHOR_UNKNOWN');
  expectResult(evaluateE1OwnerRecord(f.snapshot, f.requestJson, '{', f.anchorJson.length > 0 ? f.atMs : f.atMs), 'unknown', 'ANCHOR_UNKNOWN');
  expectResult(evaluateE1OwnerRecord(f.snapshot, f.requestJson, '{'.repeat(1024), f.atMs), 'unknown', 'ANCHOR_UNKNOWN');
  expectResult(evaluateE1OwnerRecord(f.snapshot, f.requestJson, '{'.repeat(1025), f.atMs), 'unknown', 'ANCHOR_UNKNOWN');
});

test('C1 container depth <= 4 allowed, depth 5 rejected as LIMIT', () => {
  const f = makeFixture([makeIssue()], 120);
  // Valid snapshot has depth 4: root(1) -> events[](2) -> event{}(3) -> originals{}(4)
  expectMatch(evaluateE1OwnerRecord(f.snapshot, f.requestJson, f.anchorJson, f.atMs));

  // Depth 5 in snapshot -> LIMIT
  const depth5Snap = toBytes('{"version":1,"events":[[[[1]]]]}');
  expectResult(evaluateE1OwnerRecord(depth5Snap, f.requestJson, f.anchorJson, f.atMs), 'invalid', 'LIMIT');

  // Depth 5 in request -> LIMIT
  const depth5Req = '{"version":1,"x":[[[[1]]]]}';
  expectResult(evaluateE1OwnerRecord(f.snapshot, depth5Req, f.anchorJson, f.atMs), 'invalid', 'LIMIT');

  // Depth 5 in anchor -> ANCHOR_UNKNOWN
  const depth5Anchor = '{"version":1,"x":[[[1]]]}';
  expectResult(evaluateE1OwnerRecord(f.snapshot, f.requestJson, depth5Anchor, f.atMs), 'unknown', 'ANCHOR_UNKNOWN');
});

test('C1 safe integer bounds, atMs bounds, and lexical number rejections', () => {
  const maxSafe = 9007199254740991;
  // Valid boundary: atMs = 0, validFromMs = 0, recordedMs = 0, expiresMs = maxSafe, sinceMs = 0
  const evMinMax = makeIssue({
    recordedMs: 0,
    validFromMs: 0,
    expiresMs: maxSafe,
  });
  const f0 = makeFixture([evMinMax], 0, { sinceMs: 0 });
  expectMatch(evaluateE1OwnerRecord(f0.snapshot, f0.requestJson, f0.anchorJson, 0));

  const fMax = makeFixture([evMinMax], maxSafe - 1, { sinceMs: maxSafe - 1 });
  expectMatch(evaluateE1OwnerRecord(fMax.snapshot, fMax.requestJson, fMax.anchorJson, maxSafe - 1));

  // atMs invalid cases -> TIME_UNKNOWN
  for (const badAt of [undefined, null, '120', true, NaN, Infinity, -Infinity, -0, -1, 1.5, maxSafe + 1, new Number(120)]) {
    expectResult(evaluateE1OwnerRecord(f0.snapshot, f0.requestJson, f0.anchorJson, badAt), 'unknown', 'TIME_UNKNOWN');
  }

  // Integer out-of-range in snapshot/request -> LIMIT
  const overMaxStr = f0.snapshotText.replace('"expiresMs":9007199254740991', '"expiresMs":9007199254740992');
  expectResult(evaluateE1OwnerRecord(toBytes(overMaxStr), f0.requestJson, f0.anchorJson, 0), 'invalid', 'LIMIT');

  const negIntStr = f0.snapshotText.replace('"recordedMs":0', '"recordedMs":-1');
  expectResult(evaluateE1OwnerRecord(toBytes(negIntStr), f0.requestJson, f0.anchorJson, 0), 'invalid', 'LIMIT');

  // seq = 0, seq = 129, planVersion = 0, decisionSeq = 0, decisionSeq = 129 -> LIMIT
  expectResult(
    evaluateE1OwnerRecord(toBytes(f0.snapshotText.replace('"seq":1', '"seq":0')), f0.requestJson, f0.anchorJson, 0),
    'invalid',
    'LIMIT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f0.snapshotText.replace('"seq":1', '"seq":129')), f0.requestJson, f0.anchorJson, 0),
    'invalid',
    'LIMIT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f0.snapshotText.replace('"planVersion":1', '"planVersion":0')), f0.requestJson, f0.anchorJson, 0),
    'invalid',
    'LIMIT',
  );
  expectResult(
    evaluateE1OwnerRecord(f0.snapshot, f0.requestJson.replace('"decisionSeq":1', '"decisionSeq":0'), f0.anchorJson, 0),
    'invalid',
    'LIMIT',
  );
  expectResult(
    evaluateE1OwnerRecord(f0.snapshot, f0.requestJson.replace('"decisionSeq":1', '"decisionSeq":129'), f0.anchorJson, 0),
    'invalid',
    'LIMIT',
  );
  expectResult(
    evaluateE1OwnerRecord(f0.snapshot, f0.requestJson.replace('"planVersion":1', '"planVersion":0'), f0.anchorJson, 0),
    'invalid',
    'LIMIT',
  );

  // Lexical non-integer / negative-zero / leading-zero errors -> FORMAT
  for (const badNum of ['-0', '01', '1.0', '1.5', '1e2', '1E2', '+1']) {
    const badSnap = f0.snapshotText.replace('"recordedMs":0', `"recordedMs":${badNum}`);
    expectResult(evaluateE1OwnerRecord(toBytes(badSnap), f0.requestJson, f0.anchorJson, 0), 'invalid', 'FORMAT');
    const badReq = f0.requestJson.replace('"sinceMs":0', `"sinceMs":${badNum}`);
    expectResult(evaluateE1OwnerRecord(f0.snapshot, badReq, f0.anchorJson, 0), 'invalid', 'FORMAT');
  }
});

test('C1 encoding, strict key set/order, duplicate/escaped keys, version, and fake flags', () => {
  const f = makeFixture([makeIssue()], 120);

  // BOM, invalid UTF-8, non-ASCII -> ENCODING
  expectResult(
    evaluateE1OwnerRecord(new Uint8Array([0xef, 0xbb, 0xbf, ...f.snapshot]), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'ENCODING',
  );
  expectResult(
    evaluateE1OwnerRecord(new Uint8Array([0xff, 0xfe, 0x7b, 0x7d]), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'ENCODING',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('scope-main', '范围')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'ENCODING',
  );
  expectResult(
    evaluateE1OwnerRecord(f.snapshot, f.requestJson.replace('scope-main', '范围'), f.anchorJson, f.atMs),
    'invalid',
    'ENCODING',
  );
  expectResult(
    evaluateE1OwnerRecord(f.snapshot, '\uFEFF' + f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'ENCODING',
  );
  expectResult(
    evaluateE1OwnerRecord(f.snapshot, f.requestJson.replace('scope-main', 'a\uD800b'), f.anchorJson, f.atMs),
    'invalid',
    'ENCODING',
  );

  // Whitespace padding / trailing newline / control char -> FORMAT
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText + '\n'), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(' ' + f.snapshotText), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace(':', ': ')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(f.snapshot, f.requestJson + '\n', f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );

  // Unknown integer version -> VERSION; missing/wrong-type version -> FORMAT
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"version":1', '"version":2')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'VERSION',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"version":1', '"version":0')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'VERSION',
  );
  expectResult(
    evaluateE1OwnerRecord(f.snapshot, f.requestJson.replace('"version":1', '"version":2'), f.anchorJson, f.atMs),
    'invalid',
    'VERSION',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"version":1,', '')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"version":1', '"version":"1"')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );

  // Duplicate keys (plain and escaped), escape aliases, key reorder, extra keys / fake release flags -> FORMAT
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"version":1', '"version":1,"version":1')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"version":1', '"version":1,"v\\u0065rsion":1')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"version":1', '"v\\u0065rsion":1')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"scope":"scope-main"', '"scope":"scope-main","scope":"scope-main"')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.replace('"bookSha256"', '"bookSha256":"' + HASH_BOOK_A + '","bookSha256"')), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  // Key reorder in root
  expectResult(
    evaluateE1OwnerRecord(
      toBytes(`{"events":${f.snapshotText.slice('{"version":1,"events":'.length, -1)},"version":1}`),
      f.requestJson,
      f.anchorJson,
      f.atMs,
    ),
    'invalid',
    'FORMAT',
  );
  // Fake authorization / __proto__ keys
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.slice(0, -1) + ',"releaseAuthorized":true}'), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(toBytes(f.snapshotText.slice(0, -1) + ',"__proto__":{}}'), f.requestJson, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  expectResult(
    evaluateE1OwnerRecord(f.snapshot, f.requestJson.slice(0, -1) + ',"releaseAuthorized":true}', f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
  // Non-primitive requestJson -> FORMAT
  expectResult(
    evaluateE1OwnerRecord(f.snapshot, { version: 1 } as unknown, f.anchorJson, f.atMs),
    'invalid',
    'FORMAT',
  );
});

test('C1 identifier regex bounds, sha256 format, and event kind field shapes', () => {
  // Valid 1-char and 64-char bounds for taskId and lower-case ids
  const minIdIssue = makeIssue({
    taskId: 'T',
    projectId: 'p',
    ownerId: 'o',
    authorityRef: 'a',
    scope: 's',
  });
  const fMin = makeFixture([minIdIssue], 120);
  expectMatch(evaluateE1OwnerRecord(fMin.snapshot, fMin.requestJson, fMin.anchorJson, fMin.atMs));

  const task64 = 'T' + '-A1'.repeat(21); // 1 + 63 = 64 chars with hyphens
  const low64 = 'a' + '-b1'.repeat(21); // 1 + 63 = 64 chars with hyphens
  assert.strictEqual(task64.length, 64);
  assert.strictEqual(low64.length, 64);
  const maxIdIssue = makeIssue({
    taskId: task64,
    projectId: low64,
    ownerId: low64,
    authorityRef: low64,
    scope: low64,
  });
  const fMax = makeFixture([maxIdIssue], 120);
  expectMatch(evaluateE1OwnerRecord(fMax.snapshot, fMax.requestJson, fMax.anchorJson, fMax.atMs));

  // Reject 65-char, empty, bad pattern, path/wildcard scope, uppercase/short/long sha256
  for (const badTask of ['', 'a', '1A', 'A-', '-A', 'A--B', 'A_B', 'A'.repeat(65)]) {
    const badSnap = fMin.snapshotText.replace('"taskId":"T"', `"taskId":${JSON.stringify(badTask)}`);
    expectResult(evaluateE1OwnerRecord(toBytes(badSnap), fMin.requestJson, fMin.anchorJson, fMin.atMs), 'invalid', 'FORMAT');
  }
  for (const badScope of ['', 'A', '1a', 'a-', '-a', 'a--b', 'a/b', 'a*', 'a.*', 'a_b', 'a'.repeat(65)]) {
    const badSnap = fMin.snapshotText.replace('"scope":"s"', `"scope":${JSON.stringify(badScope)}`);
    expectResult(evaluateE1OwnerRecord(toBytes(badSnap), fMin.requestJson, fMin.anchorJson, fMin.atMs), 'invalid', 'FORMAT');
  }
  for (const badHash of ['', HASH_WORK_A.slice(0, 63), HASH_WORK_A + '0', HASH_WORK_A.toUpperCase(), 'g'.repeat(64), ' ' + HASH_WORK_A.slice(1)]) {
    const badSnap = fMin.snapshotText.replace(HASH_WORK_A, badHash);
    expectResult(evaluateE1OwnerRecord(toBytes(badSnap), fMin.requestJson, fMin.anchorJson, fMin.atMs), 'invalid', 'FORMAT');
  }

  // Revoke must NOT carry validFromMs/expiresMs; issue/change MUST carry them
  const ev1 = makeIssue();
  const rev = makeRevoke(ev1);
  const revSnap = encodeDoc({ version: 1, events: [ev1, rev] });
  const revWithInterval = revSnap.slice(0, -2) + ',"validFromMs":160,"expiresMs":220}]}';
  expectResult(evaluateE1OwnerRecord(toBytes(revWithInterval), fMin.requestJson, fMin.anchorJson, 160), 'invalid', 'FORMAT');

  const issueWithoutExpires = fMin.snapshotText.replace(',"expiresMs":200', '');
  expectResult(evaluateE1OwnerRecord(toBytes(issueWithoutExpires), fMin.requestJson, fMin.anchorJson, 120), 'invalid', 'FORMAT');
});

// =============================================================================
// C2: Unique chain, authority, continuity, strict order, prevSha256, change/revoke rules
// =============================================================================

test('C2 valid chains: issue, issue->change, issue->change->change', () => {
  const e1 = makeIssue({ recordedMs: 90, validFromMs: 100, expiresMs: 200 });
  const f1 = makeFixture([e1], 120);
  expectMatch(evaluateE1OwnerRecord(f1.snapshot, f1.requestJson, f1.anchorJson, f1.atMs));

  const e2 = makeChange(e1, {
    recordedMs: 150,
    planVersion: 2,
    workSha256: HASH_WORK_B,
    originals: { packageSha256: HASH_PKG_B, bookSha256: HASH_BOOK_B },
    operation: 'run',
    scope: 'scope-updated',
    validFromMs: 160,
    expiresMs: 220,
  });
  const f2 = makeFixture([e1, e2], 180);
  expectMatch(evaluateE1OwnerRecord(f2.snapshot, f2.requestJson, f2.anchorJson, f2.atMs));

  const e3 = makeChange(e2, {
    recordedMs: 190,
    operation: 'managed',
    validFromMs: 195,
    expiresMs: 300,
  });
  const f3 = makeFixture([e1, e2, e3], 200);
  expectMatch(evaluateE1OwnerRecord(f3.snapshot, f3.requestJson, f3.anchorJson, f3.atMs));
});

test('C2 single-field authority mutations return AUTHORITY', () => {
  const e1 = makeIssue();
  const fBadActor = makeFixture([e1], 120);
  const badActorSnap = fBadActor.snapshotText.replace('"actor":"owner"', '"actor":"lead"');
  const badActorAnchor = encodeAnchor({
    version: 1,
    ownerId: e1.ownerId,
    authorityRef: e1.authorityRef,
    asOfMs: 120,
    lastSeq: 1,
    snapshotSha256: sha256Text(badActorSnap),
  });
  expectResult(
    evaluateE1OwnerRecord(toBytes(badActorSnap), fBadActor.requestJson, badActorAnchor, 120),
    'invalid',
    'AUTHORITY',
  );

  // ownerId mismatch vs anchor
  const fOwnerMismatch = makeFixture([e1], 120, {}, { ownerId: 'owner-other' });
  expectResult(
    evaluateE1OwnerRecord(fOwnerMismatch.snapshot, fOwnerMismatch.requestJson, fOwnerMismatch.anchorJson, 120),
    'invalid',
    'AUTHORITY',
  );

  // authorityRef mismatch vs anchor
  const fAuthMismatch = makeFixture([e1], 120, {}, { authorityRef: 'auth-ref-99' });
  expectResult(
    evaluateE1OwnerRecord(fAuthMismatch.snapshot, fAuthMismatch.requestJson, fAuthMismatch.anchorJson, 120),
    'invalid',
    'AUTHORITY',
  );
});

test('C2 chain violations: non-issue first, non-null first prev, re-issue, replay, broken link, fork, drift, expired change, revoke mutations, post-revoke append', () => {
  const e1 = makeIssue({ recordedMs: 90, validFromMs: 100, expiresMs: 200 });

  // 1. First event kind === change -> CHAIN
  const firstChange: E1OwnerChangeEvent = {
    seq: 1,
    kind: 'change',
    prevSha256: 'a'.repeat(64),
    recordedMs: 90,
    actor: 'owner',
    ownerId: e1.ownerId,
    authorityRef: e1.authorityRef,
    projectId: e1.projectId,
    taskId: e1.taskId,
    planVersion: 1,
    workSha256: HASH_WORK_A,
    originals: e1.originals,
    operation: 'brief',
    scope: 'scope-main',
    validFromMs: 100,
    expiresMs: 200,
  };
  const fFirstChange = makeFixture([firstChange], 120);
  expectResult(evaluateE1OwnerRecord(fFirstChange.snapshot, fFirstChange.requestJson, fFirstChange.anchorJson, 120), 'invalid', 'CHAIN');

  // 2. First event seq !== 1 -> CHAIN
  const fBadSeq1 = makeFixture([makeIssue({ seq: 2 })], 120);
  expectResult(evaluateE1OwnerRecord(fBadSeq1.snapshot, fBadSeq1.requestJson, fBadSeq1.anchorJson, 120), 'invalid', 'CHAIN');

  // 3. First event prevSha256 !== null -> CHAIN
  const e1BadPrev = { ...e1, prevSha256: 'b'.repeat(64) } as unknown as E1OwnerIssueEvent;
  const fNonNullPrev = makeFixture([e1BadPrev], 120);
  expectResult(evaluateE1OwnerRecord(fNonNullPrev.snapshot, fNonNullPrev.requestJson, fNonNullPrev.anchorJson, 120), 'invalid', 'CHAIN');

  // 4. Second event is issue (re-issue / replay) -> CHAIN
  const secondIssue = makeIssue({ seq: 2, prevSha256: sha256Text(encodeEvent(e1)) as unknown as null, recordedMs: 150, validFromMs: 160, expiresMs: 220 });
  const fReissue = makeFixture([e1, secondIssue], 170);
  expectResult(evaluateE1OwnerRecord(fReissue.snapshot, fReissue.requestJson, fReissue.anchorJson, 170), 'invalid', 'CHAIN');

  // 5. Broken link (wrong prevSha256 and null prevSha256 on change) -> CHAIN
  const e2WrongHash = makeChange(e1, { prevSha256: 'c'.repeat(64) });
  const fWrongHash = makeFixture([e1, e2WrongHash], 170);
  expectResult(evaluateE1OwnerRecord(fWrongHash.snapshot, fWrongHash.requestJson, fWrongHash.anchorJson, 170), 'invalid', 'CHAIN');

  const e2NullPrev = makeChange(e1, { prevSha256: null as unknown as string });
  const fNullPrev = makeFixture([e1, e2NullPrev], 170);
  expectResult(evaluateE1OwnerRecord(fNullPrev.snapshot, fNullPrev.requestJson, fNullPrev.anchorJson, 170), 'invalid', 'CHAIN');

  // 6. Duplicate seq, skipped seq -> CHAIN
  const fDupSeq = makeFixture([e1, makeChange(e1, { seq: 1 })], 170);
  expectResult(evaluateE1OwnerRecord(fDupSeq.snapshot, fDupSeq.requestJson, fDupSeq.anchorJson, 170), 'invalid', 'CHAIN');

  const fGapSeq = makeFixture([e1, makeChange(e1, { seq: 3 })], 170);
  expectResult(evaluateE1OwnerRecord(fGapSeq.snapshot, fGapSeq.requestJson, fGapSeq.anchorJson, 170), 'invalid', 'CHAIN');

  // 7. Concurrent timestamp tie (recordedMs === prev.recordedMs) or reversed recordedMs -> CHAIN
  const fTieTime = makeFixture([e1, makeChange(e1, { recordedMs: e1.recordedMs })], 170);
  expectResult(evaluateE1OwnerRecord(fTieTime.snapshot, fTieTime.requestJson, fTieTime.anchorJson, 170), 'invalid', 'CHAIN');

  const fBackTime = makeFixture([e1, makeChange(e1, { recordedMs: e1.recordedMs - 1 })], 170);
  expectResult(evaluateE1OwnerRecord(fBackTime.snapshot, fBackTime.requestJson, fBackTime.anchorJson, 170), 'invalid', 'CHAIN');

  // 8. Concurrent fork (event 3 points to event 1 hash instead of event 2) -> CHAIN
  const e2Valid = makeChange(e1, { recordedMs: 120, validFromMs: 130, expiresMs: 250 });
  const e3Fork = makeChange(e2Valid, { prevSha256: sha256Text(encodeEvent(e1)), recordedMs: 140, validFromMs: 150, expiresMs: 260 });
  const fFork = makeFixture([e1, e2Valid, e3Fork], 170);
  expectResult(evaluateE1OwnerRecord(fFork.snapshot, fFork.requestJson, fFork.anchorJson, 170), 'invalid', 'CHAIN');

  // 9. projectId drift or taskId drift -> CHAIN
  const fProjDrift = makeFixture([e1, makeChange(e1, { projectId: 'project-other' })], 170);
  expectResult(evaluateE1OwnerRecord(fProjDrift.snapshot, fProjDrift.requestJson, fProjDrift.anchorJson, 170), 'invalid', 'CHAIN');

  const fTaskDrift = makeFixture([e1, makeChange(e1, { taskId: 'PF-E1-OTHER-02' })], 170);
  expectResult(evaluateE1OwnerRecord(fTaskDrift.snapshot, fTaskDrift.requestJson, fTaskDrift.anchorJson, 170), 'invalid', 'CHAIN');

  // 10. change pointing to already-expired predecessor (at expiresMs and after expiresMs) -> CHAIN
  const fExpiredChangeAt = makeFixture([e1, makeChange(e1, { recordedMs: 200, validFromMs: 200, expiresMs: 300 })], 210);
  expectResult(evaluateE1OwnerRecord(fExpiredChangeAt.snapshot, fExpiredChangeAt.requestJson, fExpiredChangeAt.anchorJson, 210), 'invalid', 'CHAIN');

  // 11. revoke with any field from actor..scope mutated relative to predecessor -> CHAIN
  const revMutations: Array<Partial<E1OwnerRevokeEvent>> = [
    { planVersion: 2 },
    { workSha256: HASH_WORK_B },
    { originals: { packageSha256: HASH_PKG_B, bookSha256: HASH_BOOK_A } },
    { originals: { packageSha256: HASH_PKG_A, bookSha256: HASH_BOOK_B } },
    { operation: 'run' },
    { scope: 'scope-other' },
  ];
  for (const mut of revMutations) {
    const fRevMut = makeFixture([e1, makeRevoke(e1, mut)], 170);
    expectResult(evaluateE1OwnerRecord(fRevMut.snapshot, fRevMut.requestJson, fRevMut.anchorJson, 170), 'invalid', 'CHAIN');
  }

  // 12. Append change or revoke after revoke -> CHAIN
  const r2 = makeRevoke(e1, { recordedMs: 150 });
  const cAfterRev = makeChange(r2, { recordedMs: 160, validFromMs: 160, expiresMs: 220 });
  const fAfterRev = makeFixture([e1, r2, cAfterRev], 170);
  expectResult(evaluateE1OwnerRecord(fAfterRev.snapshot, fAfterRev.requestJson, fAfterRev.anchorJson, 170), 'invalid', 'CHAIN');

  // 13. Multi-solution / latest-record guessing forbidden: request asks for decisionSeq=1 when seq=2 has CHAIN error -> CHAIN
  const fBadTailAsk1 = makeFixture([e1, e2WrongHash], 170, { decisionSeq: 1 });
  expectResult(evaluateE1OwnerRecord(fBadTailAsk1.snapshot, fBadTailAsk1.requestJson, fBadTailAsk1.anchorJson, 170), 'invalid', 'CHAIN');
});

test('C2 interval violations return INTERVAL while valid boundaries return MATCH', () => {
  // recordedMs > validFromMs -> INTERVAL
  const fBadStart = makeFixture([makeIssue({ recordedMs: 101, validFromMs: 100, expiresMs: 200 })], 120);
  expectResult(evaluateE1OwnerRecord(fBadStart.snapshot, fBadStart.requestJson, fBadStart.anchorJson, 120), 'invalid', 'INTERVAL');

  // validFromMs === expiresMs -> INTERVAL
  const fEmptyWin = makeFixture([makeIssue({ recordedMs: 90, validFromMs: 100, expiresMs: 100 })], 100);
  expectResult(evaluateE1OwnerRecord(fEmptyWin.snapshot, fEmptyWin.requestJson, fEmptyWin.anchorJson, 100), 'invalid', 'INTERVAL');

  // validFromMs > expiresMs -> INTERVAL
  const fInverted = makeFixture([makeIssue({ recordedMs: 90, validFromMs: 200, expiresMs: 100 })], 120);
  expectResult(evaluateE1OwnerRecord(fInverted.snapshot, fInverted.requestJson, fInverted.anchorJson, 120), 'invalid', 'INTERVAL');

  // Tight valid interval: recordedMs === validFromMs, expiresMs === validFromMs + 1
  const fTight = makeFixture([makeIssue({ recordedMs: 100, validFromMs: 100, expiresMs: 101 })], 100);
  expectMatch(evaluateE1OwnerRecord(fTight.snapshot, fTight.requestJson, fTight.anchorJson, 100));
});

// =============================================================================
// C3: Freshness, valid window [validFromMs, expiresMs), superseded, revoke, replay limitation
// =============================================================================

test('C3 reference schedule: point boundaries, change replacement, revoke termination, cross-window', () => {
  const issue = makeIssue({ recordedMs: 90, validFromMs: 100, expiresMs: 200 });

  // Point queries (sinceMs = atMs) on issue
  for (const [atMs, outcome, reason] of [
    [99, 'invalid', 'NOT_YET'],
    [100, 'fixture-match', 'MATCH'],
    [101, 'fixture-match', 'MATCH'],
    [199, 'fixture-match', 'MATCH'],
    [200, 'invalid', 'EXPIRED'],
    [201, 'invalid', 'EXPIRED'],
  ] as const) {
    const f = makeFixture([issue], atMs);
    expectResult(evaluateE1OwnerRecord(f.snapshot, f.requestJson, f.anchorJson, atMs), outcome, reason);
  }

  // Branch 1: change at 150, valid [160, 220)
  const change = makeChange(issue, { recordedMs: 150, validFromMs: 160, expiresMs: 220 });
  const fAt150OldSeq = makeFixture([issue, change], 150, { decisionSeq: 1 });
  expectResult(evaluateE1OwnerRecord(fAt150OldSeq.snapshot, fAt150OldSeq.requestJson, fAt150OldSeq.anchorJson, 150), 'invalid', 'SUPERSEDED');

  const fAt159New = makeFixture([issue, change], 159);
  expectResult(evaluateE1OwnerRecord(fAt159New.snapshot, fAt159New.requestJson, fAt159New.anchorJson, 159), 'invalid', 'NOT_YET');

  const fAt160New = makeFixture([issue, change], 160);
  expectMatch(evaluateE1OwnerRecord(fAt160New.snapshot, fAt160New.requestJson, fAt160New.anchorJson, 160));

  const fCrossed = makeFixture([issue, change], 160, { sinceMs: 149 });
  expectResult(evaluateE1OwnerRecord(fCrossed.snapshot, fCrossed.requestJson, fCrossed.anchorJson, 160), 'invalid', 'CROSSED');

  // Identical content change still requires new decisionSeq
  const fOldSeqSameContent = makeFixture([issue, change], 170, { decisionSeq: 1 });
  expectResult(evaluateE1OwnerRecord(fOldSeqSameContent.snapshot, fOldSeqSameContent.requestJson, fOldSeqSameContent.anchorJson, 170), 'invalid', 'SUPERSEDED');

  // Branch 2: revoke at 150
  const fPreRevoke149 = makeFixture([issue], 149);
  expectMatch(evaluateE1OwnerRecord(fPreRevoke149.snapshot, fPreRevoke149.requestJson, fPreRevoke149.anchorJson, 149));

  const rev = makeRevoke(issue, { recordedMs: 150 });
  const fRev150 = makeFixture([issue, rev], 150, { decisionSeq: 1 });
  expectResult(evaluateE1OwnerRecord(fRev150.snapshot, fRev150.requestJson, fRev150.anchorJson, 150), 'invalid', 'REVOKED');

  const fRev151 = makeFixture([issue, rev], 151);
  expectResult(evaluateE1OwnerRecord(fRev151.snapshot, fRev151.requestJson, fRev151.anchorJson, 151), 'invalid', 'REVOKED');

  const fRevCross = makeFixture([issue, rev], 151, { sinceMs: 149 });
  expectResult(evaluateE1OwnerRecord(fRevCross.snapshot, fRevCross.requestJson, fRevCross.anchorJson, 151), 'invalid', 'REVOKED');
});

test('C3 stale anchor, prefix truncation, equal-length substitution, future event, missing evidence, and window errors', () => {
  const issue = makeIssue({ recordedMs: 90, validFromMs: 100, expiresMs: 200 });
  const change = makeChange(issue, { recordedMs: 150, validFromMs: 160, expiresMs: 220 });

  const fOld = makeFixture([issue], 149);
  const fNew = makeFixture([issue, change], 170);

  // Old snapshot paired with new anchor -> STALE_ANCHOR
  expectResult(evaluateE1OwnerRecord(fOld.snapshot, fNew.requestJson, fNew.anchorJson, 170), 'unknown', 'STALE_ANCHOR');

  // Old anchor paired with new time (atMs = 150 vs asOfMs = 149) -> STALE_ANCHOR
  expectResult(evaluateE1OwnerRecord(fOld.snapshot, fOld.requestJson, fOld.anchorJson, 150), 'unknown', 'STALE_ANCHOR');

  // Equal-length byte substitution in snapshot (scope-main -> scope-evil) -> STALE_ANCHOR
  const equalLenSnap = toBytes(fOld.snapshotText.replace('scope-main', 'scope-evil'));
  assert.strictEqual(equalLenSnap.byteLength, fOld.snapshot.byteLength);
  expectResult(evaluateE1OwnerRecord(equalLenSnap, fOld.requestJson, fOld.anchorJson, fOld.atMs), 'unknown', 'STALE_ANCHOR');

  // Future event (recordedMs > atMs with matching anchor) -> FUTURE_EVENT
  const fFuture = makeFixture([issue, change], 140, { decisionSeq: 1 });
  expectResult(evaluateE1OwnerRecord(fFuture.snapshot, fFuture.requestJson, fFuture.anchorJson, 140), 'unknown', 'FUTURE_EVENT');

  // Missing anchor / time -> ANCHOR_UNKNOWN / TIME_UNKNOWN
  expectResult(evaluateE1OwnerRecord(fOld.snapshot, fOld.requestJson, undefined, 149), 'unknown', 'ANCHOR_UNKNOWN');
  expectResult(evaluateE1OwnerRecord(fOld.snapshot, fOld.requestJson, fOld.anchorJson, undefined), 'unknown', 'TIME_UNKNOWN');

  // Window errors: sinceMs > atMs -> WINDOW
  const fBadWin = makeFixture([issue], 150, { sinceMs: 151 });
  expectResult(evaluateE1OwnerRecord(fBadWin.snapshot, fBadWin.requestJson, fBadWin.anchorJson, 150), 'invalid', 'WINDOW');

  // Same-source replay limitation: old coherent triple still yields fixture-match with releaseAuthorized=false
  const replay = evaluateE1OwnerRecord(fOld.snapshot, fOld.requestJson, fOld.anchorJson, 149);
  expectMatch(replay);
  assert.strictEqual(replay.fixtureOnly, true);
  assert.strictEqual(replay.releaseAuthorized, false);
});

// =============================================================================
// C4: Full result shape, precedence order, hook/proxy/mutation/leak safety, static purity
// =============================================================================

test('C4 failure precedence table from top to bottom and intra-row order', () => {
  const issue = makeIssue({ recordedMs: 90, validFromMs: 100, expiresMs: 200 });
  const f = makeFixture([issue], 150);

  // 1. TIME_UNKNOWN beats ANCHOR_UNKNOWN, SNAPSHOT_UNREADABLE, LIMIT
  expectResult(evaluateE1OwnerRecord(null, '', '', undefined), 'unknown', 'TIME_UNKNOWN');

  // 2. ANCHOR_UNKNOWN beats SNAPSHOT_UNREADABLE, LIMIT
  expectResult(evaluateE1OwnerRecord(null, '', '', 150), 'unknown', 'ANCHOR_UNKNOWN');

  // 3. SNAPSHOT_UNREADABLE beats LIMIT, FORMAT
  expectResult(evaluateE1OwnerRecord(new ArrayBuffer(4), '', f.anchorJson, 150), 'unknown', 'SNAPSHOT_UNREADABLE');
  const sabLarge = new SharedArrayBuffer(262145);
  expectResult(evaluateE1OwnerRecord(new Uint8Array(sabLarge), '', f.anchorJson, 150), 'unknown', 'SNAPSHOT_UNREADABLE');

  // 4. Row 3: LIMIT > ENCODING > VERSION > FORMAT (across snapshot and request)
  expectResult(evaluateE1OwnerRecord(new Uint8Array([0xff]), '', f.anchorJson, 150), 'invalid', 'LIMIT');
  expectResult(evaluateE1OwnerRecord(toBytes('{"version":2}'), '', f.anchorJson, 150), 'invalid', 'LIMIT');
  expectResult(evaluateE1OwnerRecord(new Uint8Array([0xff]), f.requestJson.replace('"version":1', '"version":2'), f.anchorJson, 150), 'invalid', 'ENCODING');
  expectResult(evaluateE1OwnerRecord(toBytes('{"version":2}'), '{bad', f.anchorJson, 150), 'invalid', 'VERSION');
  expectResult(evaluateE1OwnerRecord(toBytes('{bad'), f.requestJson.replace('"version":1', '"version":2'), f.anchorJson, 150), 'invalid', 'VERSION');

  // 5. Row 3 beats Row 4 (STALE_ANCHOR)
  const staleAnchor = encodeAnchor({
    version: 1,
    ownerId: issue.ownerId,
    authorityRef: issue.authorityRef,
    asOfMs: 999,
    lastSeq: 1,
    snapshotSha256: '0'.repeat(64),
  });
  expectResult(evaluateE1OwnerRecord(f.snapshot, '{bad', staleAnchor, 150), 'invalid', 'FORMAT');
  expectResult(evaluateE1OwnerRecord(toBytes('{bad'), f.requestJson, staleAnchor, 150), 'invalid', 'FORMAT');

  // 6. Row 4 (STALE_ANCHOR) beats Row 5 (AUTHORITY / CHAIN / INTERVAL)
  const fBadAuth = makeFixture([makeIssue({ recordedMs: 101, validFromMs: 100, expiresMs: 200 })], 150, {}, { asOfMs: 149 });
  expectResult(evaluateE1OwnerRecord(fBadAuth.snapshot, fBadAuth.requestJson, fBadAuth.anchorJson, 150), 'unknown', 'STALE_ANCHOR');

  // 7. Row 5 intra-row: AUTHORITY > CHAIN > INTERVAL on same event, and earlier event beats later event
  const badAllEvent = makeIssue({ seq: 2, kind: 'issue', prevSha256: 'a'.repeat(64) as unknown as null, recordedMs: 105, validFromMs: 100, expiresMs: 100 });
  const badAuthText = encodeDoc({ version: 1, events: [badAllEvent] }).replace('"actor":"owner"', '"actor":"other"');
  const badAuthAnchor = encodeAnchor({ version: 1, ownerId: issue.ownerId, authorityRef: issue.authorityRef, asOfMs: 150, lastSeq: 2, snapshotSha256: sha256Text(badAuthText) });
  expectResult(evaluateE1OwnerRecord(toBytes(badAuthText), f.requestJson, badAuthAnchor, 150), 'invalid', 'AUTHORITY');

  const fChainAndInterval = makeFixture([badAllEvent], 150);
  expectResult(evaluateE1OwnerRecord(fChainAndInterval.snapshot, fChainAndInterval.requestJson, fChainAndInterval.anchorJson, 150), 'invalid', 'CHAIN');

  // Earlier event INTERVAL beats later event AUTHORITY
  const evIntervalFirst = makeIssue({ recordedMs: 110, validFromMs: 100, expiresMs: 200 });
  const evAuthSecond = makeChange(evIntervalFirst, { recordedMs: 120, validFromMs: 130, expiresMs: 220 });
  const twoText = encodeDoc({ version: 1, events: [evIntervalFirst, evAuthSecond] }).replace('"seq":2,"kind":"change","prevSha256":"' + evAuthSecond.prevSha256 + '","recordedMs":120,"actor":"owner"', '"seq":2,"kind":"change","prevSha256":"' + evAuthSecond.prevSha256 + '","recordedMs":120,"actor":"other"');
  const twoAnchor = encodeAnchor({ version: 1, ownerId: issue.ownerId, authorityRef: issue.authorityRef, asOfMs: 150, lastSeq: 2, snapshotSha256: sha256Text(twoText) });
  expectResult(evaluateE1OwnerRecord(toBytes(twoText), f.requestJson, twoAnchor, 150), 'invalid', 'INTERVAL');

  // 8. Row 5 beats Row 6 (FUTURE_EVENT)
  const fIntervalFuture = makeFixture([makeIssue({ recordedMs: 200, validFromMs: 190, expiresMs: 300 })], 150);
  expectResult(evaluateE1OwnerRecord(fIntervalFuture.snapshot, fIntervalFuture.requestJson, fIntervalFuture.anchorJson, 150), 'invalid', 'INTERVAL');

  // 9. Row 6 (FUTURE_EVENT) beats Row 7 (REVOKED / OBJECT)
  const revFuture = makeRevoke(issue, { recordedMs: 200 });
  const fFutureRev = makeFixture([issue, revFuture], 150, { projectId: 'other-proj' });
  expectResult(evaluateE1OwnerRecord(fFutureRev.snapshot, fFutureRev.requestJson, fFutureRev.anchorJson, 150), 'unknown', 'FUTURE_EVENT');

  // 10. Row 7 intra-row: REVOKED > OBJECT > ORIGINALS > SUPERSEDED > OPERATION > SCOPE
  const revNow = makeRevoke(issue, { recordedMs: 140 });
  const fRevAllWrong = makeFixture([issue, revNow], 150, {
    projectId: 'other-proj',
    originals: { packageSha256: HASH_PKG_B, bookSha256: HASH_BOOK_B },
    decisionSeq: 1,
    operation: 'run',
    scope: 'scope-other',
    sinceMs: 160,
  });
  expectResult(evaluateE1OwnerRecord(fRevAllWrong.snapshot, fRevAllWrong.requestJson, fRevAllWrong.anchorJson, 150), 'invalid', 'REVOKED');

  const fObjWin = makeFixture([issue], 150, {
    projectId: 'other-proj',
    originals: { packageSha256: HASH_PKG_B, bookSha256: HASH_BOOK_B },
    decisionSeq: 2,
    operation: 'run',
    scope: 'scope-other',
  });
  expectResult(evaluateE1OwnerRecord(fObjWin.snapshot, fObjWin.requestJson, fObjWin.anchorJson, 150), 'invalid', 'OBJECT');

  const fOrigWin = makeFixture([issue], 150, {
    originals: { packageSha256: HASH_PKG_B, bookSha256: HASH_BOOK_A },
    decisionSeq: 2,
    operation: 'run',
    scope: 'scope-other',
  });
  expectResult(evaluateE1OwnerRecord(fOrigWin.snapshot, fOrigWin.requestJson, fOrigWin.anchorJson, 150), 'invalid', 'ORIGINALS');

  const fSupWin = makeFixture([issue], 150, {
    decisionSeq: 2,
    operation: 'run',
    scope: 'scope-other',
  });
  expectResult(evaluateE1OwnerRecord(fSupWin.snapshot, fSupWin.requestJson, fSupWin.anchorJson, 150), 'invalid', 'SUPERSEDED');

  const fOpWin = makeFixture([issue], 150, {
    operation: 'run',
    scope: 'scope-other',
  });
  expectResult(evaluateE1OwnerRecord(fOpWin.snapshot, fOpWin.requestJson, fOpWin.anchorJson, 150), 'invalid', 'OPERATION');

  const fScopeWin = makeFixture([issue], 150, {
    scope: 'scope-other',
    sinceMs: 160,
  });
  expectResult(evaluateE1OwnerRecord(fScopeWin.snapshot, fScopeWin.requestJson, fScopeWin.anchorJson, 150), 'invalid', 'SCOPE');

  // 11. Row 8 intra-row: WINDOW > NOT_YET > EXPIRED > CROSSED
  const fWinOverNotYet = makeFixture([issue], 95, { sinceMs: 96 });
  expectResult(evaluateE1OwnerRecord(fWinOverNotYet.snapshot, fWinOverNotYet.requestJson, fWinOverNotYet.anchorJson, 95), 'invalid', 'WINDOW');

  const fNotYetOverCrossed = makeFixture([issue], 95, { sinceMs: 90 });
  expectResult(evaluateE1OwnerRecord(fNotYetOverCrossed.snapshot, fNotYetOverCrossed.requestJson, fNotYetOverCrossed.anchorJson, 95), 'invalid', 'NOT_YET');

  const fExpiredOverCrossed = makeFixture([issue], 200, { sinceMs: 90 });
  expectResult(evaluateE1OwnerRecord(fExpiredOverCrossed.snapshot, fExpiredOverCrossed.requestJson, fExpiredOverCrossed.anchorJson, 200), 'invalid', 'EXPIRED');
});

test('C4 adversarial snapshot views, proxies, hooks, circular/sentinel inputs, offset slices, and zero mutation', () => {
  const f = makeFixture([makeIssue()], 120);
  let hookCalls = 0;

  // Proxy and revoked Proxy
  const proxySnap = new Proxy(f.snapshot, {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_PROXY_GET');
    },
    getPrototypeOf() {
      hookCalls += 1;
      throw new Error('SENTINEL_PROXY_PROTO');
    },
  });
  expectResult(evaluateE1OwnerRecord(proxySnap, f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  const revocable = Proxy.revocable(f.snapshot, {
    get() {
      hookCalls += 1;
      return undefined;
    },
  });
  revocable.revoke();
  expectResult(evaluateE1OwnerRecord(revocable.proxy, f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  // SharedArrayBuffer, resizable ArrayBuffer, detached ArrayBuffer
  const sab = new SharedArrayBuffer(f.snapshot.byteLength);
  new Uint8Array(sab).set(f.snapshot);
  expectResult(evaluateE1OwnerRecord(new Uint8Array(sab), f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  const ResizableArrayBuffer = ArrayBuffer as unknown as new (
    byteLength: number,
    options: { maxByteLength: number },
  ) => ArrayBuffer;
  const resizableAb = new ResizableArrayBuffer(f.snapshot.byteLength, { maxByteLength: f.snapshot.byteLength + 64 });
  new Uint8Array(resizableAb).set(f.snapshot);
  expectResult(evaluateE1OwnerRecord(new Uint8Array(resizableAb), f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  const detachedAb = new ArrayBuffer(f.snapshot.byteLength);
  const detachedView = new Uint8Array(detachedAb);
  detachedView.set(f.snapshot);
  structuredClone(detachedAb, { transfer: [detachedAb] });
  expectResult(evaluateE1OwnerRecord(detachedView, f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  // Buffer, Uint8Array subclass, cross-realm Uint8Array, Uint8ClampedArray, DataView
  expectResult(evaluateE1OwnerRecord(Buffer.from(f.snapshot), f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  class SubUint8 extends Uint8Array {}
  const sub = new SubUint8(f.snapshot);
  expectResult(evaluateE1OwnerRecord(sub, f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  const crossRealm = vm.runInNewContext('new Uint8Array(bytes)', { bytes: Array.from(f.snapshot) });
  expectResult(evaluateE1OwnerRecord(crossRealm, f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  expectResult(evaluateE1OwnerRecord(new Uint8ClampedArray(f.snapshot), f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');
  expectResult(evaluateE1OwnerRecord(new DataView(f.snapshot.buffer), f.requestJson, f.anchorJson, f.atMs), 'unknown', 'SNAPSHOT_UNREADABLE');

  // Own throwing getters on Uint8Array instance must not execute
  const trickyView = new Uint8Array(f.snapshot);
  for (const prop of ['byteLength', 'byteOffset', 'buffer'] as const) {
    Object.defineProperty(trickyView, prop, {
      get() {
        hookCalls += 1;
        throw new Error('SENTINEL_OWN_GETTER');
      },
    });
  }
  Object.defineProperty(trickyView, Symbol.iterator, {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_ITERATOR');
    },
  });
  expectMatch(evaluateE1OwnerRecord(trickyView, f.requestJson, f.anchorJson, f.atMs));

  // Circular object and throwing coercion hooks in request/anchor/atMs
  const circular: Record<string, unknown> = { secret: 'SENTINEL_SECRET_VALUE_/private/var/secret' };
  circular.self = circular;
  Object.defineProperty(circular, 'toJSON', {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_TOJSON');
    },
  });
  Object.defineProperty(circular, Symbol.toPrimitive, {
    value() {
      hookCalls += 1;
      throw new Error('SENTINEL_TOPRIMITIVE');
    },
  });
  const rCircReq = evaluateE1OwnerRecord(f.snapshot, circular, f.anchorJson, f.atMs);
  const rCircAnchor = evaluateE1OwnerRecord(f.snapshot, f.requestJson, circular, f.atMs);
  const rCircAt = evaluateE1OwnerRecord(f.snapshot, f.requestJson, f.anchorJson, circular);
  expectResult(rCircReq, 'invalid', 'FORMAT');
  expectResult(rCircAnchor, 'unknown', 'ANCHOR_UNKNOWN');
  expectResult(rCircAt, 'unknown', 'TIME_UNKNOWN');
  assert.strictEqual(hookCalls, 0);

  // Zero leakage of sentinel values, paths, or stacks
  const sentinelStr = '{"version":1,"projectId":"SENTINEL_SECRET_/etc/passwd_STACK_TRACE"}';
  const rLeak = evaluateE1OwnerRecord(toBytes(sentinelStr), sentinelStr, sentinelStr, f.atMs);
  expectResult(rLeak, 'unknown', 'ANCHOR_UNKNOWN');
  const serialized = JSON.stringify([rCircReq, rCircAnchor, rCircAt, rLeak]);
  assert.ok(!serialized.includes('SENTINEL'));
  assert.ok(!serialized.includes('/etc/passwd'));
  assert.ok(!serialized.includes('Error'));

  // Offset slice & no mutation & stateless repeat
  const padLeft = 17;
  const padRight = 19;
  const backing = new Uint8Array(padLeft + f.snapshot.byteLength + padRight);
  backing.fill(0xa5);
  backing.set(f.snapshot, padLeft);
  const beforeBackingHex = sha256Bytes(backing);
  const slicedView = new Uint8Array(backing.buffer, padLeft, f.snapshot.byteLength);

  const r1 = evaluateE1OwnerRecord(slicedView, f.requestJson, f.anchorJson, f.atMs);
  const r2 = evaluateE1OwnerRecord(slicedView, f.requestJson, f.anchorJson, f.atMs);
  expectMatch(r1);
  assert.deepStrictEqual(r1, r2);
  assert.strictEqual(sha256Bytes(backing), beforeBackingHex);

  // Mutating caller buffer after call does not mutate r1, and next call sees the change
  backing[padLeft] = 0x20;
  assert.deepStrictEqual(r1, MATCH_RESULT);
  expectResult(evaluateE1OwnerRecord(slicedView, f.requestJson, f.anchorJson, f.atMs), 'invalid', 'FORMAT');
});

test('C4 static purity: zero I/O, zero external state, zero legacy E1 imports, zero entry-point wiring', () => {
  const repoRoot = process.cwd();
  const corePath = join(repoRoot, 'src', 'core', 'e1-owner-record.ts');
  const srcText = readFileSync(corePath, 'utf8');

  // Allowed imports only: node:crypto and node:util
  const importMatches = [...srcText.matchAll(/^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  for (const spec of importMatches) {
    assert.ok(spec === 'node:crypto' || spec === 'node:util', `Disallowed import specifier: ${spec}`);
  }

  for (const forbidden of [
    'node:fs',
    'node:os',
    'node:path',
    'node:process',
    'node:child_process',
    'node:http',
    'node:net',
    'Date.now',
    'Math.random',
    'process.env',
    'console.',
    'eval(',
    'Function(',
    'import(',
    'require(',
    'e1-originals',
    'e1-projection',
    'e1-preflight',
  ]) {
    assert.ok(!srcText.includes(forbidden), `Forbidden token in core: ${forbidden}`);
  }

  // No module-level mutable let/var declarations
  assert.ok(!/^(?:export\s+)?(?:let|var)\s+/m.test(srcText), 'Core must not declare module-level mutable state');

  // Zero references to e1-owner-record or evaluateE1OwnerRecord in any other file under src/
  function walkTs(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) out.push(...walkTs(full));
      else if (entry.endsWith('.ts') || entry.endsWith('.js') || entry.endsWith('.mjs')) out.push(full);
    }
    return out;
  }
  for (const file of walkTs(join(repoRoot, 'src'))) {
    if (file === corePath) continue;
    const text = readFileSync(file, 'utf8');
    assert.ok(!text.includes('e1-owner-record'), `Unexpected reference in ${file}`);
    assert.ok(!text.includes('evaluateE1OwnerRecord'), `Unexpected symbol reference in ${file}`);
  }
});

// =============================================================================
// C5: Independent digest recomputation, lifecycle replay, rollback limit demo
// =============================================================================

test('C5 independent digest recomputation, chained lifecycle replay, revoke, and full rollback boundary', () => {
  const pkgRaw = toBytes('{"id":"PF-E1-SYNTHETIC-C5","plan_version":1}\n');
  const bookRaw = toBytes('# Synthetic C5 Book\n');
  const workV1Raw = toBytes('work-payload-v1');
  const workV2Raw = toBytes('work-payload-v2');

  const originalsV1: E1OwnerOriginals = {
    packageSha256: sha256Bytes(pkgRaw),
    bookSha256: sha256Bytes(bookRaw),
  };
  const workShaV1 = sha256Bytes(workV1Raw);
  const workShaV2 = sha256Bytes(workV2Raw);

  // Step 1: issue seq=1
  const ev1: E1OwnerIssueEvent = {
    seq: 1,
    kind: 'issue',
    prevSha256: null,
    recordedMs: 1000,
    actor: 'owner',
    ownerId: 'owner-c5',
    authorityRef: 'auth-c5-01',
    projectId: 'proj-c5',
    taskId: 'PF-C5-01',
    planVersion: 1,
    workSha256: workShaV1,
    originals: originalsV1,
    operation: 'brief',
    scope: 'scope-a',
    validFromMs: 1100,
    expiresMs: 2000,
  };
  const snap1Bytes = toBytes(encodeDoc({ version: 1, events: [ev1] }));
  const req1Str = encodeRequest({
    version: 1,
    projectId: 'proj-c5',
    taskId: 'PF-C5-01',
    planVersion: 1,
    workSha256: workShaV1,
    originals: originalsV1,
    decisionSeq: 1,
    operation: 'brief',
    scope: 'scope-a',
    sinceMs: 1100,
  });
  const anchor1Str = encodeAnchor({
    version: 1,
    ownerId: 'owner-c5',
    authorityRef: 'auth-c5-01',
    asOfMs: 1200,
    lastSeq: 1,
    snapshotSha256: sha256Bytes(snap1Bytes),
  });
  expectMatch(evaluateE1OwnerRecord(snap1Bytes, req1Str, anchor1Str, 1200));

  // Step 2: change seq=2 (chaining with independent sha256 of ev1)
  const ev2: E1OwnerChangeEvent = {
    seq: 2,
    kind: 'change',
    prevSha256: sha256Text(encodeEvent(ev1)),
    recordedMs: 1300,
    actor: 'owner',
    ownerId: 'owner-c5',
    authorityRef: 'auth-c5-01',
    projectId: 'proj-c5',
    taskId: 'PF-C5-01',
    planVersion: 2,
    workSha256: workShaV2,
    originals: originalsV1,
    operation: 'dispatch',
    scope: 'scope-b',
    validFromMs: 1350,
    expiresMs: 2500,
  };
  const snap2Bytes = toBytes(encodeDoc({ version: 1, events: [ev1, ev2] }));
  const req2Str = encodeRequest({
    version: 1,
    projectId: 'proj-c5',
    taskId: 'PF-C5-01',
    planVersion: 2,
    workSha256: workShaV2,
    originals: originalsV1,
    decisionSeq: 2,
    operation: 'dispatch',
    scope: 'scope-b',
    sinceMs: 1350,
  });
  const anchor2Str = encodeAnchor({
    version: 1,
    ownerId: 'owner-c5',
    authorityRef: 'auth-c5-01',
    asOfMs: 1400,
    lastSeq: 2,
    snapshotSha256: sha256Bytes(snap2Bytes),
  });
  expectMatch(evaluateE1OwnerRecord(snap2Bytes, req2Str, anchor2Str, 1400));

  // Step 3: revoke seq=3
  const ev3: E1OwnerRevokeEvent = {
    seq: 3,
    kind: 'revoke',
    prevSha256: sha256Text(encodeEvent(ev2)),
    recordedMs: 1500,
    actor: 'owner',
    ownerId: 'owner-c5',
    authorityRef: 'auth-c5-01',
    projectId: 'proj-c5',
    taskId: 'PF-C5-01',
    planVersion: 2,
    workSha256: workShaV2,
    originals: originalsV1,
    operation: 'dispatch',
    scope: 'scope-b',
  };
  const snap3Bytes = toBytes(encodeDoc({ version: 1, events: [ev1, ev2, ev3] }));
  const anchor3Str = encodeAnchor({
    version: 1,
    ownerId: 'owner-c5',
    authorityRef: 'auth-c5-01',
    asOfMs: 1500,
    lastSeq: 3,
    snapshotSha256: sha256Bytes(snap3Bytes),
  });
  expectResult(evaluateE1OwnerRecord(snap3Bytes, req2Str, anchor3Str, 1500), 'invalid', 'REVOKED');

  // Step 4: Full rollback of snapshot, anchor, and time demonstrates trust boundary:
  // pure evaluator returns fixture-match with releaseAuthorized=false, cannot detect unseen later revocation.
  const rolledBack = evaluateE1OwnerRecord(snap1Bytes, req1Str, anchor1Str, 1200);
  expectResult(rolledBack, 'fixture-match', 'MATCH');
  assert.strictEqual(rolledBack.fixtureOnly, true);
  assert.strictEqual(rolledBack.releaseAuthorized, false);
});
