import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as ownerRecordModule from '../src/core/e1-owner-record.ts';
import { evaluateE1OwnerRecord } from '../src/core/e1-owner-record.ts';
import { evaluateE1OwnerSeal } from '../src/core/e1-owner-seal.ts';
import type {
  E1OwnerChangeEvent,
  E1OwnerEvent,
  E1OwnerIssueEvent,
  E1OwnerOriginals,
  E1OwnerRecordAnchor,
  E1OwnerRecordDocument,
  E1OwnerRecordRequest,
  E1OwnerRevokeEvent,
} from '../src/core/e1-owner-record.ts';

const encoder = new TextEncoder();
const MAX_SAFE = 9007199254740991;
const BAD_UTF8_SCOPE_BYTES = [...encoder.encode('scope-'), 0xff, ...encoder.encode('main')];

function sha256Bytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function utf8Length(text: string): number {
  return encoder.encode(text).byteLength;
}

function bytesOf(text: string): Uint8Array {
  return encoder.encode(text);
}

function expectExact(actual: unknown, outcome: string, reason: string, label = ''): void {
  assert.deepStrictEqual(actual, { outcome, reason, fixtureOnly: true, releaseAuthorized: false }, label);
  const keys = Reflect.ownKeys(actual as object).map((key) => String(key)).sort();
  assert.deepStrictEqual(keys, ['fixtureOnly', 'outcome', 'reason', 'releaseAuthorized'], label + ' exact own keys');
}

function replaceFirst(text: string, from: string, to: string): string {
  const index = text.indexOf(from);
  assert.ok(index >= 0, 'missing mutation anchor: ' + from);
  const changed = text.slice(0, index) + to + text.slice(index + from.length);
  assert.notStrictEqual(changed, text, 'mutation must change text: ' + from);
  return changed;
}

function replaceFirstBytes(bytes: Uint8Array, from: string, to: readonly number[]): Uint8Array {
  const needle = encoder.encode(from);
  let where = -1;
  for (let i = 0; i + needle.length <= bytes.length; i += 1) {
    let same = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (bytes[i + j] !== needle[j]) {
        same = false;
        break;
      }
    }
    if (same) {
      where = i;
      break;
    }
  }
  assert.ok(where >= 0, 'missing byte mutation anchor: ' + from);
  const out = new Uint8Array(bytes.length - needle.length + to.length);
  out.set(bytes.subarray(0, where), 0);
  out.set(to, where);
  out.set(bytes.subarray(where + needle.length), where + to.length);
  return out;
}

function prependBomBytes(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length + 3);
  out.set([0xef, 0xbb, 0xbf], 0);
  out.set(bytes, 3);
  return out;
}

function encodeOriginals(o: E1OwnerOriginals): string {
  return '{"packageSha256":' + JSON.stringify(o.packageSha256) + ',"bookSha256":' + JSON.stringify(o.bookSha256) + '}';
}

function encodeEvent(ev: E1OwnerEvent): string {
  const head =
    '{"seq":' + ev.seq +
    ',"kind":' + JSON.stringify(ev.kind) +
    ',"prevSha256":' + (ev.prevSha256 === null ? 'null' : JSON.stringify(ev.prevSha256)) +
    ',"recordedMs":' + ev.recordedMs +
    ',"actor":' + JSON.stringify(ev.actor) +
    ',"ownerId":' + JSON.stringify(ev.ownerId) +
    ',"authorityRef":' + JSON.stringify(ev.authorityRef) +
    ',"projectId":' + JSON.stringify(ev.projectId) +
    ',"taskId":' + JSON.stringify(ev.taskId) +
    ',"planVersion":' + ev.planVersion +
    ',"workSha256":' + JSON.stringify(ev.workSha256) +
    ',"originals":' + encodeOriginals(ev.originals) +
    ',"operation":' + JSON.stringify(ev.operation) +
    ',"scope":' + JSON.stringify(ev.scope);
  if (ev.kind === 'revoke') return head + '}';
  return head + ',"validFromMs":' + ev.validFromMs + ',"expiresMs":' + ev.expiresMs + '}';
}

function encodeDoc(doc: E1OwnerRecordDocument): string {
  return '{"version":' + doc.version + ',"events":[' + doc.events.map(encodeEvent).join(',') + ']}';
}

function encodeRequest(req: E1OwnerRecordRequest): string {
  return (
    '{"version":' + req.version +
    ',"projectId":' + JSON.stringify(req.projectId) +
    ',"taskId":' + JSON.stringify(req.taskId) +
    ',"planVersion":' + req.planVersion +
    ',"workSha256":' + JSON.stringify(req.workSha256) +
    ',"originals":' + encodeOriginals(req.originals) +
    ',"decisionSeq":' + req.decisionSeq +
    ',"operation":' + JSON.stringify(req.operation) +
    ',"scope":' + JSON.stringify(req.scope) +
    ',"sinceMs":' + req.sinceMs + '}'
  );
}

function encodeAnchor(anchor: E1OwnerRecordAnchor): string {
  return (
    '{"version":' + anchor.version +
    ',"ownerId":' + JSON.stringify(anchor.ownerId) +
    ',"authorityRef":' + JSON.stringify(anchor.authorityRef) +
    ',"asOfMs":' + anchor.asOfMs +
    ',"lastSeq":' + anchor.lastSeq +
    ',"snapshotSha256":' + JSON.stringify(anchor.snapshotSha256) + '}'
  );
}

const HASH_WORK_A = sha256Text('synthetic-work-bytes-alpha-v1');
const HASH_PKG_A = sha256Text('synthetic-package-bytes-alpha-v1');
const HASH_BOOK_A = sha256Text('synthetic-book-bytes-alpha-v1');
const HASH_PKG_B = sha256Text('synthetic-package-bytes-beta-v2');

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
  return {
    seq: prev.seq + 1,
    kind: 'change',
    prevSha256: sha256Text(encodeEvent(prev)),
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
  return {
    seq: prev.seq + 1,
    kind: 'revoke',
    prevSha256: sha256Text(encodeEvent(prev)),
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
): { snapshot: Uint8Array; snapshotText: string; requestJson: string; anchorJson: string; atMs: number } {
  const snapshotText = encodeDoc({ version: 1, events });
  const snapshot = bytesOf(snapshotText);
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
  return { snapshot, snapshotText, requestJson: encodeRequest(req), anchorJson: encodeAnchor(anchor), atMs };
}

const BASE_FIXTURE = makeFixture([makeIssue()], 150);
const BASE_SNAPSHOT_TEXT = BASE_FIXTURE.snapshotText;
const BASE_REQUEST_TEXT = BASE_FIXTURE.requestJson;
const BASE_EVENT_JSON = BASE_SNAPSHOT_TEXT.slice(BASE_SNAPSHOT_TEXT.indexOf('"events":[') + 10, -2);
const BASE_EVENTS_JSON = '[' + BASE_EVENT_JSON + ']';

function snapshotRootParts(versionRaw: string | null, eventsJson: string, extra = ''): string {
  const head = versionRaw === null ? '{' : '{"version":' + versionRaw + ',';
  return head + '"events":' + eventsJson + extra + '}';
}

function snapshotWithVersion(versionRaw: string | null): string {
  if (versionRaw === null) return replaceFirst(BASE_SNAPSHOT_TEXT, '{"version":1,', '{');
  if (versionRaw === '1') return BASE_SNAPSHOT_TEXT;
  return replaceFirst(BASE_SNAPSHOT_TEXT, '"version":1', '"version":' + versionRaw);
}

function requestWithVersion(versionRaw: string | null): string {
  if (versionRaw === null) return replaceFirst(BASE_REQUEST_TEXT, '{"version":1,', '{');
  if (versionRaw === '1') return BASE_REQUEST_TEXT;
  return replaceFirst(BASE_REQUEST_TEXT, '"version":1', '"version":' + versionRaw);
}

function appendDepth5(text: string): string {
  assert.ok(text.endsWith('}'), 'object text expected');
  return text.slice(0, -1) + ',"x":[[[[0]]]]}';
}

function padTrailingSpacesToBytes(text: string, targetBytes: number): string {
  const need = targetBytes - utf8Length(text);
  assert.ok(need >= 0, 'target bytes below current length');
  const out = text + ' '.repeat(need);
  assert.strictEqual(utf8Length(out), targetBytes);
  return out;
}

function padJsonScopeToBytes(text: string, targetBytes: number): string {
  const marker = '"scope":"scope-main"';
  const index = text.indexOf(marker);
  assert.ok(index >= 0, 'scope marker expected');
  const need = targetBytes - utf8Length(text);
  assert.ok(need >= 2, 'scope padding room expected');
  const replacement = '"scope":"scope-main' + 'a'.repeat(need - 2) + 'é"';
  const out = text.slice(0, index) + replacement + text.slice(index + marker.length);
  assert.strictEqual(utf8Length(out), targetBytes);
  return out;
}

function badUtf8Snapshot(text: string): Uint8Array {
  return replaceFirstBytes(bytesOf(text), 'scope-main', BAD_UTF8_SCOPE_BYTES);
}

// =============================================================================
// C1: same-input first cause, independent evidence, parse early-exit recovery
// =============================================================================

test('C1 snapshot Row3 recovers hidden LIMIT and VERSION facts behind version or parse exits', () => {
  const fx = BASE_FIXTURE;
  const eventJson = BASE_EVENT_JSON;
  const seqZeroEvent = replaceFirst(eventJson, '"seq":1', '"seq":0');
  const planZeroEvent = replaceFirst(eventJson, '"planVersion":1', '"planVersion":0');
  const cases: Array<{ id: string; snapshot: Uint8Array; reason: string }> = [
    { id: 'version2-events-empty', snapshot: bytesOf(snapshotRootParts('2', '[]')), reason: 'LIMIT' },
    { id: 'version2-first-event-seq0', snapshot: bytesOf(snapshotRootParts('2', '[' + seqZeroEvent + ']')), reason: 'LIMIT' },
    { id: 'version2-planVersion0', snapshot: bytesOf(snapshotRootParts('2', '[' + planZeroEvent + ']')), reason: 'LIMIT' },
    { id: 'version1.5-events-empty', snapshot: bytesOf(snapshotRootParts('1.5', '[]')), reason: 'LIMIT' },
    { id: 'version1.5-seq0', snapshot: bytesOf(snapshotRootParts('1.5', '[' + seqZeroEvent + ']')), reason: 'LIMIT' },
    { id: 'version-null-events-null-seq0', snapshot: bytesOf('{"version":null,"events":[null,{"seq":0}]}'), reason: 'LIMIT' },
    { id: 'missing-version-seq0', snapshot: bytesOf(snapshotRootParts(null, '[' + seqZeroEvent + ']')), reason: 'LIMIT' },
    { id: 'version2-valid-events', snapshot: bytesOf(snapshotRootParts('2', '[' + eventJson + ']')), reason: 'VERSION' },
  ];
  for (const c of cases) {
    expectExact(evaluateE1OwnerRecord(c.snapshot, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', c.reason, 'C1 snapshot ' + c.id);
  }
});

test('C1 request Row3 recovers hidden LIMIT and VERSION facts behind version check or lexical exits', () => {
  const fx = BASE_FIXTURE;
  const dec0 = (text: string): string => replaceFirst(text, '"decisionSeq":1', '"decisionSeq":0');
  const cases: Array<{ id: string; request: string; reason: string }> = [
    { id: 'version2-decision0', request: dec0(requestWithVersion('2')), reason: 'LIMIT' },
    { id: 'version2-plan0', request: replaceFirst(requestWithVersion('2'), '"planVersion":1', '"planVersion":0'), reason: 'LIMIT' },
    { id: 'version2-since1.5', request: replaceFirst(requestWithVersion('2'), '"sinceMs":150', '"sinceMs":1.5'), reason: 'VERSION' },
    { id: 'version2-early-lexical', request: replaceFirst(requestWithVersion('2'), '"projectId":"project-flow"', '"projectId":1.5'), reason: 'VERSION' },
    { id: 'missing-version-decision0', request: dec0(requestWithVersion(null)), reason: 'LIMIT' },
    { id: 'missing-version-plan0', request: replaceFirst(requestWithVersion(null), '"planVersion":1', '"planVersion":0'), reason: 'LIMIT' },
    { id: 'version1.5-decision0', request: dec0(requestWithVersion('1.5')), reason: 'LIMIT' },
    { id: 'version-null-decision129', request: replaceFirst(requestWithVersion('null'), '"decisionSeq":1', '"decisionSeq":129'), reason: 'LIMIT' },
    { id: 'version1-lexical-then-limit', request: dec0(replaceFirst(requestWithVersion('1'), '"sinceMs":150', '"sinceMs":1.5')), reason: 'LIMIT' },
    { id: 'version1-lexical-only', request: replaceFirst(requestWithVersion('1'), '"sinceMs":150', '"sinceMs":1.5'), reason: 'FORMAT' },
    { id: 'version2-only', request: requestWithVersion('2'), reason: 'VERSION' },
    { id: 'version2-depth5', request: appendDepth5(requestWithVersion('2')), reason: 'LIMIT' },
  ];
  for (const c of cases) {
    expectExact(evaluateE1OwnerRecord(fx.snapshot, c.request, fx.anchorJson, fx.atMs), 'invalid', c.reason, 'C1 request ' + c.id);
  }
});

test('C1 ENCODING never hides independently provable LIMIT facts; encoding alone stays ENCODING', () => {
  const fx = BASE_FIXTURE;
  const seqZeroText = replaceFirst(fx.snapshotText, '"seq":1', '"seq":0');
  const nonAsciiSeqZero = replaceFirst(seqZeroText, 'scope-main', '范围');

  expectExact(
    evaluateE1OwnerRecord(prependBomBytes(bytesOf(snapshotRootParts('1', '[]'))), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'LIMIT', 'snapshot BOM + empty events');
  expectExact(
    evaluateE1OwnerRecord(prependBomBytes(bytesOf(appendDepth5(fx.snapshotText))), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'LIMIT', 'snapshot BOM + depth5');
  expectExact(
    evaluateE1OwnerRecord(bytesOf(nonAsciiSeqZero), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'LIMIT', 'snapshot non-ascii + seq0');
  expectExact(
    evaluateE1OwnerRecord(badUtf8Snapshot(seqZeroText), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'LIMIT', 'snapshot bad utf8 + seq0');
  expectExact(
    evaluateE1OwnerRecord(prependBomBytes(fx.snapshot), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'ENCODING', 'snapshot BOM only');
  expectExact(
    evaluateE1OwnerRecord(bytesOf(replaceFirst(fx.snapshotText, 'scope-main', '范围')), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'ENCODING', 'snapshot non-ascii only');
  expectExact(
    evaluateE1OwnerRecord(new Uint8Array([0xff]), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'ENCODING', 'snapshot 0xff only');
  expectExact(
    evaluateE1OwnerRecord(prependBomBytes(bytesOf(snapshotRootParts('2', '[' + BASE_EVENT_JSON + ']'))), fx.requestJson, fx.anchorJson, fx.atMs),
    'invalid', 'ENCODING', 'snapshot BOM beats VERSION');

  const decisionZero = replaceFirst(fx.requestJson, '"decisionSeq":1', '"decisionSeq":0');
  const decision129 = replaceFirst(fx.requestJson, '"decisionSeq":1', '"decisionSeq":129');
  const nonAsciiReq = replaceFirst(fx.requestJson, 'scope-main', '范围');
  const loneReq = replaceFirst(fx.requestJson, 'scope-main', 'a\uD800b');

  expectExact(evaluateE1OwnerRecord(fx.snapshot, '\uFEFF' + decisionZero, fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request BOM + decisionSeq0');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, '\uFEFF' + decision129, fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request BOM + decisionSeq129');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, '\uFEFF' + appendDepth5(fx.requestJson), fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request BOM + depth5');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(nonAsciiReq, '"decisionSeq":1', '"decisionSeq":129'), fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request non-ascii + decisionSeq129');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(loneReq, '"planVersion":1', '"planVersion":0'), fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request lone-surrogate + planVersion0');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(nonAsciiReq, '"sinceMs":150', '"sinceMs":-1'), fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request non-ascii + sinceMs-1');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, '\uFEFF' + fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'ENCODING', 'request BOM only');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, nonAsciiReq, fx.anchorJson, fx.atMs), 'invalid', 'ENCODING', 'request non-ascii only');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, loneReq, fx.anchorJson, fx.atMs), 'invalid', 'ENCODING', 'request lone surrogate only');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(requestWithVersion('2'), 'scope-main', '范围'), fx.anchorJson, fx.atMs), 'invalid', 'ENCODING', 'request non-ascii beats VERSION');
});

test('C1 independent evidence: numeric lexical, version canonicality, fake tokens and incomplete syntax', () => {
  const fx = BASE_FIXTURE;
  for (const token of ['-0', '01', '+1', '1.0', '1.5', '1e2']) {
    const snap = bytesOf(replaceFirst(fx.snapshotText, '"recordedMs":90', '"recordedMs":' + token));
    expectExact(evaluateE1OwnerRecord(snap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'snapshot recordedMs ' + token);
    const req = replaceFirst(fx.requestJson, '"sinceMs":150', '"sinceMs":' + token);
    expectExact(evaluateE1OwnerRecord(fx.snapshot, req, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'request sinceMs ' + token);
  }
  for (const token of ['-1', '9007199254740992']) {
    const snap = bytesOf(replaceFirst(fx.snapshotText, '"recordedMs":90', '"recordedMs":' + token));
    expectExact(evaluateE1OwnerRecord(snap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'snapshot recordedMs ' + token);
    const req = replaceFirst(fx.requestJson, '"sinceMs":150', '"sinceMs":' + token);
    expectExact(evaluateE1OwnerRecord(fx.snapshot, req, fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request sinceMs ' + token);
  }
  expectExact(
    evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, fx.anchorJson, fx.atMs),
    'fixture-match', 'MATCH', 'control unchanged recordedMs');

  for (const token of ['0', '2', '129', '128', '9007199254740991']) {
    expectExact(
      evaluateE1OwnerRecord(bytesOf(snapshotRootParts(token, BASE_EVENTS_JSON)), fx.requestJson, fx.anchorJson, fx.atMs),
      'invalid', 'VERSION', 'snapshot version ' + token);
    expectExact(
      evaluateE1OwnerRecord(fx.snapshot, requestWithVersion(token), fx.anchorJson, fx.atMs),
      'invalid', 'VERSION', 'request version ' + token);
  }
  for (const token of ['1.5', '-0', 'null', '"x"', '"129"', 'true', '[]', '{}']) {
    expectExact(
      evaluateE1OwnerRecord(bytesOf(snapshotRootParts(token, BASE_EVENTS_JSON)), fx.requestJson, fx.anchorJson, fx.atMs),
      'invalid', 'FORMAT', 'snapshot bad version ' + token);
    expectExact(
      evaluateE1OwnerRecord(fx.snapshot, requestWithVersion(token), fx.anchorJson, fx.atMs),
      'invalid', 'FORMAT', 'request bad version ' + token);
  }
  for (const token of ['-1', '9007199254740992']) {
    expectExact(
      evaluateE1OwnerRecord(bytesOf(snapshotRootParts(token, BASE_EVENTS_JSON)), fx.requestJson, fx.anchorJson, fx.atMs),
      'invalid', 'LIMIT', 'snapshot limiting version ' + token);
    expectExact(
      evaluateE1OwnerRecord(fx.snapshot, requestWithVersion(token), fx.anchorJson, fx.atMs),
      'invalid', 'LIMIT', 'request limiting version ' + token);
  }
  expectExact(evaluateE1OwnerRecord(bytesOf(snapshotRootParts(null, BASE_EVENTS_JSON)), fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'snapshot missing version');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, requestWithVersion(null), fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'request missing version');

  const dupSnap = bytesOf('{"version":2,"version":1,"events":' + BASE_EVENTS_JSON + '}');
  expectExact(evaluateE1OwnerRecord(dupSnap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'duplicate version 2 then 1');
  const dupSnapSame = bytesOf('{"version":2,"version":2,"events":' + BASE_EVENTS_JSON + '}');
  expectExact(evaluateE1OwnerRecord(dupSnapSame, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'duplicate version 2 then 2');
  const dupReq = replaceFirst(fx.requestJson, '"version":1', '"version":2,"version":1');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, dupReq, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'request duplicate version');

  const aliasSnap = bytesOf('{"v\\u0065rsion":2,"events":' + BASE_EVENTS_JSON + '}');
  expectExact(evaluateE1OwnerRecord(aliasSnap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'escaped version key alias');
  const aliasReq = replaceFirst(fx.requestJson, '"version":1', '"v\\u0065rsion":2');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, aliasReq, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'request escaped version key alias');
  const mixedSnap = bytesOf('{"version":2,"v\\u0065rsion":1,"events":' + BASE_EVENTS_JSON + '}');
  expectExact(evaluateE1OwnerRecord(mixedSnap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'canonical version plus escaped alias');

  const nestedSnap = bytesOf('{"nested":{"version":2},"events":' + BASE_EVENTS_JSON + '}');
  expectExact(evaluateE1OwnerRecord(nestedSnap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'nested version cannot create root VERSION');
  expectExact(evaluateE1OwnerRecord(bytesOf('{"version":2}'), fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'VERSION', 'bare unknown version object');
  expectExact(evaluateE1OwnerRecord(bytesOf('{"version":'), fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'incomplete version token');
  expectExact(evaluateE1OwnerRecord(bytesOf('{"version":2,"events":[null]}'), fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'VERSION', 'unknown version beats null event');
  expectExact(evaluateE1OwnerRecord(bytesOf('{"version":2,"x":"unterminated'), fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'VERSION', 'unknown version beats later unterminated string');

  const fake = '{"seq":0,"version":2,"events":[]}[[[[' + 'seq":0';
  const fakeSnap = bytesOf(replaceFirst(fx.snapshotText, '"scope":"scope-main"', '"scope":' + JSON.stringify(fake)));
  expectExact(evaluateE1OwnerRecord(fakeSnap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'fake keys and brackets inside snapshot string');
  const fakeReq = replaceFirst(fx.requestJson, '"projectId":"project-flow"', '"projectId":' + JSON.stringify(fake));
  expectExact(evaluateE1OwnerRecord(fx.snapshot, fakeReq, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'fake keys and brackets inside request string');
  const unterminatedSnap = bytesOf('{"version":1,"scope":"unterminated,"seq":0,"version":2');
  expectExact(evaluateE1OwnerRecord(unterminatedSnap, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'unterminated string hides fake fields');
  expectExact(evaluateE1OwnerRecord(bytesOf(replaceFirst(fx.snapshotText, '"seq":1', '"seq":"129"')), fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'string seq 129 is not LIMIT');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(fx.requestJson, '"decisionSeq":1', '"decisionSeq":"129"'), fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'string decisionSeq 129 is not LIMIT');
  for (const token of ['-1oops', '9007199254740992oops']) {
    const snapshot = bytesOf(replaceFirst(fx.snapshotText, '"recordedMs":90', '"recordedMs":' + token));
    const request = replaceFirst(fx.requestJson, '"sinceMs":150', '"sinceMs":' + token);
    expectExact(evaluateE1OwnerRecord(snapshot, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'snapshot numeric prefix ' + token);
    expectExact(evaluateE1OwnerRecord(fx.snapshot, request, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'request numeric prefix ' + token);
  }
  for (const token of ['"bad\\q"', '"bad\\u12"', '1e+']) {
    const snapshot = bytesOf('{"version":2,"extra":' + token + ',"events":[{"seq":0}]}');
    const request = '{"version":2,"extra":' + token + ',"decisionSeq":129}';
    expectExact(evaluateE1OwnerRecord(snapshot, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'snapshot limit after isolated bad token ' + token);
    expectExact(evaluateE1OwnerRecord(fx.snapshot, request, fx.anchorJson, fx.atMs), 'invalid', 'LIMIT', 'request limit after isolated bad token ' + token);
  }
  expectExact(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, fx.anchorJson, fx.atMs), 'fixture-match', 'MATCH', 'base fixture match');
});

// =============================================================================
// C2: full version x variant matrix, cross-side product, boundary controls
// =============================================================================

type SideReason = 'FORMAT' | 'ENCODING' | 'VERSION' | 'LIMIT';

interface ExpectedResult {
  readonly outcome: 'fixture-match' | 'invalid';
  readonly reason: string;
}

function higherReason(a: SideReason | null, b: SideReason | null): SideReason | null {
  const rank: Readonly<Record<SideReason, number>> = { LIMIT: 0, ENCODING: 1, VERSION: 2, FORMAT: 3 };
  if (a === null) return b;
  if (b === null) return a;
  return rank[a] <= rank[b] ? a : b;
}

function expectedFrom(base: 'MATCH' | SideReason, extra: SideReason | null): ExpectedResult {
  const winner = higherReason(base === 'MATCH' ? null : base, extra);
  if (winner === null) return { outcome: 'fixture-match', reason: 'MATCH' };
  return { outcome: 'invalid', reason: winner };
}

interface VersionCase {
  readonly id: string;
  readonly raw: string | null;
  readonly base: 'MATCH' | SideReason;
}

const VERSION_CASES: readonly VersionCase[] = [
  { id: 'v1', raw: '1', base: 'MATCH' },
  { id: 'v0', raw: '0', base: 'VERSION' },
  { id: 'v2', raw: '2', base: 'VERSION' },
  { id: 'v129', raw: '129', base: 'VERSION' },
  { id: 'vM', raw: '9007199254740991', base: 'VERSION' },
  { id: 'vneg1', raw: '-1', base: 'LIMIT' },
  { id: 'vMplus1', raw: '9007199254740992', base: 'LIMIT' },
  { id: 'v1p5', raw: '1.5', base: 'FORMAT' },
  { id: 'vneg0', raw: '-0', base: 'FORMAT' },
  { id: 'vnull', raw: 'null', base: 'FORMAT' },
  { id: 'vstringx', raw: '"x"', base: 'FORMAT' },
  { id: 'vmissing', raw: null, base: 'FORMAT' },
];

interface SnapshotVariant {
  readonly id: string;
  readonly extra: SideReason | null;
  readonly make: (versionedText: string, raw: string | null) => Uint8Array;
}

const SNAPSHOT_VARIANTS: readonly SnapshotVariant[] = [
  { id: 'blank', extra: null, make: (text) => bytesOf(text) },
  { id: 'F_events_object', extra: 'FORMAT', make: (text) => {
    const at = text.indexOf('"events":');
    assert.ok(at >= 0, 'events key expected');
    return bytesOf(text.slice(0, at + 9) + '{}' + '}');
  } },
  { id: 'F_item_null', extra: 'FORMAT', make: (_text, raw) => bytesOf(snapshotRootParts(raw, '[null]')) },
  { id: 'F_kind_wrong', extra: 'FORMAT', make: (text) => bytesOf(replaceFirst(text, '"kind":"issue"', '"kind":"bogus"')) },
  { id: 'F_wrong_key', extra: 'FORMAT', make: (text) => bytesOf(replaceFirst(text, '"kind":"issue"', '"knd":"issue"')) },
  { id: 'F_wrong_order', extra: 'FORMAT', make: (text) => bytesOf(replaceFirst(text, '"seq":1,"kind":"issue"', '"kind":"issue","seq":1')) },
  { id: 'F_seq_string', extra: 'FORMAT', make: (text) => bytesOf(replaceFirst(text, '"seq":1', '"seq":"1"')) },
  { id: 'F_recorded_type', extra: 'FORMAT', make: (text) => bytesOf(replaceFirst(text, '"recordedMs":90', '"recordedMs":"90"')) },
  { id: 'F_recorded_noninteger', extra: 'FORMAT', make: (text) => bytesOf(replaceFirst(text, '"recordedMs":90', '"recordedMs":90.5')) },
  { id: 'F_bad_originals', extra: 'FORMAT', make: (text) => bytesOf(replaceFirst(text, '"packageSha256":"' + HASH_PKG_A + '"', '"packageSha256":"' + 'z'.repeat(64) + '"')) },

  { id: 'E_bom', extra: 'ENCODING', make: (text) => prependBomBytes(bytesOf(text)) },
  { id: 'E_nonascii', extra: 'ENCODING', make: (text) => bytesOf(replaceFirst(text, 'scope-main', '范围')) },
  { id: 'E_bad_utf8', extra: 'ENCODING', make: (text) => badUtf8Snapshot(text) },

  { id: 'L_events_empty', extra: 'LIMIT', make: (_text, raw) => bytesOf(snapshotRootParts(raw, '[]')) },
  { id: 'L_events_129', extra: 'LIMIT', make: (_text, raw) => bytesOf(snapshotRootParts(raw, '[' + Array.from({ length: 129 }, () => BASE_EVENT_JSON).join(',') + ']')) },
  { id: 'L_seq_0', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(text, '"seq":1', '"seq":0')) },
  { id: 'L_seq_129', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(text, '"seq":1', '"seq":129')) },
  { id: 'L_planVersion_0', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(text, '"planVersion":1', '"planVersion":0')) },
  { id: 'L_recordedMs_neg1', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(text, '"recordedMs":90', '"recordedMs":-1')) },
  { id: 'L_recordedMs_Mplus1', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(text, '"recordedMs":90', '"recordedMs":9007199254740992')) },
  { id: 'L_validFromMs_neg1', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(text, '"validFromMs":100', '"validFromMs":-1')) },
  { id: 'L_expiresMs_Mplus1', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(text, '"expiresMs":200', '"expiresMs":9007199254740992')) },
  { id: 'L_overlong', extra: 'LIMIT', make: (text) => bytesOf(padTrailingSpacesToBytes(text, 262145)) },
  { id: 'L_depth5', extra: 'LIMIT', make: (text) => bytesOf(appendDepth5(text)) },

  { id: 'EL_nonascii_overlong', extra: 'LIMIT', make: (text) => bytesOf(padJsonScopeToBytes(text, 262145)) },
  { id: 'EL_nonascii_depth5', extra: 'LIMIT', make: (text) => bytesOf(appendDepth5(replaceFirst(text, 'scope-main', '范围'))) },
  { id: 'EL_nonascii_events_empty', extra: 'LIMIT', make: (_text, raw) => bytesOf(snapshotRootParts(raw, '[]', ',"note":"é"')) },
  { id: 'EL_nonascii_seq0', extra: 'LIMIT', make: (text) => bytesOf(replaceFirst(replaceFirst(text, 'scope-main', '范围'), '"seq":1', '"seq":0')) },
  { id: 'EL_bom_plan0', extra: 'LIMIT', make: (text) => prependBomBytes(bytesOf(replaceFirst(text, '"planVersion":1', '"planVersion":0'))) },
  { id: 'EL_badutf8_seq0', extra: 'LIMIT', make: (text) => badUtf8Snapshot(replaceFirst(text, '"seq":1', '"seq":0')) },
];

interface RequestVariant {
  readonly id: string;
  readonly extra: SideReason | null;
  readonly make: (versionedText: string) => string;
}

const REQUEST_VARIANTS: readonly RequestVariant[] = [
  { id: 'blank', extra: null, make: (text) => text },
  { id: 'F_since_string', extra: 'FORMAT', make: (text) => replaceFirst(text, '"sinceMs":150', '"sinceMs":"150"') },
  { id: 'F_since_null', extra: 'FORMAT', make: (text) => replaceFirst(text, '"sinceMs":150', '"sinceMs":null') },
  { id: 'F_since_decimal', extra: 'FORMAT', make: (text) => replaceFirst(text, '"sinceMs":150', '"sinceMs":150.5') },
  { id: 'F_decision_type', extra: 'FORMAT', make: (text) => replaceFirst(text, '"decisionSeq":1', '"decisionSeq":"1"') },
  { id: 'F_wrong_key', extra: 'FORMAT', make: (text) => replaceFirst(text, '"scope":"scope-main"', '"scop":"scope-main"') },
  { id: 'F_wrong_order', extra: 'FORMAT', make: (text) => replaceFirst(text, '"projectId":"project-flow","taskId":"PF-E1-TEST-01"', '"taskId":"PF-E1-TEST-01","projectId":"project-flow"') },
  { id: 'F_bad_originals', extra: 'FORMAT', make: (text) => replaceFirst(text, '"packageSha256":"' + HASH_PKG_A + '"', '"packageSha256":"' + 'z'.repeat(64) + '"') },

  { id: 'E_bom', extra: 'ENCODING', make: (text) => '\uFEFF' + text },
  { id: 'E_nonascii', extra: 'ENCODING', make: (text) => replaceFirst(text, 'scope-main', '范围') },
  { id: 'E_lone_surrogate', extra: 'ENCODING', make: (text) => replaceFirst(text, 'scope-main', 'a\uD800b') },

  { id: 'L_decisionSeq_0', extra: 'LIMIT', make: (text) => replaceFirst(text, '"decisionSeq":1', '"decisionSeq":0') },
  { id: 'L_decisionSeq_129', extra: 'LIMIT', make: (text) => replaceFirst(text, '"decisionSeq":1', '"decisionSeq":129') },
  { id: 'L_planVersion_0', extra: 'LIMIT', make: (text) => replaceFirst(text, '"planVersion":1', '"planVersion":0') },
  { id: 'L_sinceMs_neg1', extra: 'LIMIT', make: (text) => replaceFirst(text, '"sinceMs":150', '"sinceMs":-1') },
  { id: 'L_sinceMs_Mplus1', extra: 'LIMIT', make: (text) => replaceFirst(text, '"sinceMs":150', '"sinceMs":9007199254740992') },
  { id: 'L_overlong', extra: 'LIMIT', make: (text) => padTrailingSpacesToBytes(text, 4097) },
  { id: 'L_depth5', extra: 'LIMIT', make: (text) => appendDepth5(text) },

  { id: 'EL_nonascii_overlong', extra: 'LIMIT', make: (text) => padJsonScopeToBytes(text, 4097) },
  { id: 'EL_nonascii_depth5', extra: 'LIMIT', make: (text) => appendDepth5(replaceFirst(text, 'scope-main', '范围')) },
  { id: 'EL_nonascii_decision0', extra: 'LIMIT', make: (text) => replaceFirst(replaceFirst(text, 'scope-main', '范围'), '"decisionSeq":1', '"decisionSeq":0') },
  { id: 'EL_nonascii_plan0', extra: 'LIMIT', make: (text) => replaceFirst(replaceFirst(text, 'scope-main', '范围'), '"planVersion":1', '"planVersion":0') },
  { id: 'EL_bom_decision129', extra: 'LIMIT', make: (text) => '\uFEFF' + replaceFirst(text, '"decisionSeq":1', '"decisionSeq":129') },
  { id: 'EL_lone_since_neg1', extra: 'LIMIT', make: (text) => replaceFirst(replaceFirst(text, 'scope-main', 'a\uD800b'), '"sinceMs":150', '"sinceMs":-1') },
];

test('C2 snapshot full version x every F/E/L/E+L variant matrix', () => {
  let cells = 0;
  let matchCells = 0;
  for (const vc of VERSION_CASES) {
    const versioned = snapshotWithVersion(vc.raw);
    for (const variant of SNAPSHOT_VARIANTS) {
      const expected = expectedFrom(vc.base, variant.extra);
      const snapshot = variant.make(versioned, vc.raw);
      const actual = evaluateE1OwnerRecord(snapshot, BASE_FIXTURE.requestJson, BASE_FIXTURE.anchorJson, BASE_FIXTURE.atMs);
      expectExact(actual, expected.outcome, expected.reason, 'C2 snapshot ' + vc.id + ' ' + variant.id);
      cells += 1;
      if (expected.outcome === 'fixture-match') matchCells += 1;
    }
  }
  assert.strictEqual(cells, VERSION_CASES.length * SNAPSHOT_VARIANTS.length);
  assert.strictEqual(cells, 360, 'snapshot full matrix cell count');
  assert.strictEqual(matchCells, 1, 'only version=1 blank snapshot cell matches');
});

test('C2 request full version x every F/E/L/E+L variant matrix', () => {
  let cells = 0;
  let matchCells = 0;
  for (const vc of VERSION_CASES) {
    const versioned = requestWithVersion(vc.raw);
    for (const variant of REQUEST_VARIANTS) {
      const expected = expectedFrom(vc.base, variant.extra);
      const requestJson = variant.make(versioned);
      const actual = evaluateE1OwnerRecord(BASE_FIXTURE.snapshot, requestJson, BASE_FIXTURE.anchorJson, BASE_FIXTURE.atMs);
      expectExact(actual, expected.outcome, expected.reason, 'C2 request ' + vc.id + ' ' + variant.id);
      cells += 1;
      if (expected.outcome === 'fixture-match') matchCells += 1;
    }
  }
  assert.strictEqual(cells, VERSION_CASES.length * REQUEST_VARIANTS.length);
  assert.strictEqual(cells, 288, 'request full matrix cell count');
  assert.strictEqual(matchCells, 1, 'only version=1 blank request cell matches');
});

test('C2 cross-side 4x4 table, same-code pairs, non-string request, unknown-version plus limit over encoding', () => {
  const order: readonly SideReason[] = ['FORMAT', 'ENCODING', 'VERSION', 'LIMIT'];
  const snapErr: Record<SideReason, Uint8Array> = {
    FORMAT: bytesOf(BASE_SNAPSHOT_TEXT + '\n'),
    ENCODING: prependBomBytes(BASE_FIXTURE.snapshot),
    VERSION: bytesOf(replaceFirst(BASE_SNAPSHOT_TEXT, '"version":1', '"version":2')),
    LIMIT: bytesOf('{"version":1,"events":[]}'),
  };
  const reqErr: Record<SideReason, string> = {
    FORMAT: BASE_REQUEST_TEXT + '\n',
    ENCODING: '\uFEFF' + BASE_REQUEST_TEXT,
    VERSION: replaceFirst(BASE_REQUEST_TEXT, '"version":1', '"version":2'),
    LIMIT: replaceFirst(BASE_REQUEST_TEXT, '"decisionSeq":1', '"decisionSeq":0'),
  };
  for (const code of order) {
    expectExact(evaluateE1OwnerRecord(snapErr[code], BASE_REQUEST_TEXT, BASE_FIXTURE.anchorJson, 150), 'invalid', code, 'C2 snapshot single ' + code);
    expectExact(evaluateE1OwnerRecord(BASE_FIXTURE.snapshot, reqErr[code], BASE_FIXTURE.anchorJson, 150), 'invalid', code, 'C2 request single ' + code);
  }
  let cells = 0;
  for (const s of order) {
    for (const r of order) {
      const expected = expectedFrom(s, r);
      expectExact(evaluateE1OwnerRecord(snapErr[s], reqErr[r], BASE_FIXTURE.anchorJson, 150), expected.outcome, expected.reason, 'C2 cross ' + s + ' x ' + r);
      cells += 1;
    }
  }
  assert.strictEqual(cells, 16, 'cross-side 4x4 ordered product cells');

  const nonStrings: unknown[] = [null, undefined, 123, true, {}, [], Symbol('nonstring'), () => 1, new String(BASE_REQUEST_TEXT)];
  for (let i = 0; i < nonStrings.length; i += 1) {
    expectExact(evaluateE1OwnerRecord(BASE_FIXTURE.snapshot, nonStrings[i], BASE_FIXTURE.anchorJson, 150), 'invalid', 'FORMAT', 'non-string request ' + i);
  }
  expectExact(evaluateE1OwnerRecord(snapErr.FORMAT, nonStrings[0], BASE_FIXTURE.anchorJson, 150), 'invalid', 'FORMAT', 'snapshot FORMAT x non-string request FORMAT');
  expectExact(evaluateE1OwnerRecord(snapErr.VERSION, nonStrings[0], BASE_FIXTURE.anchorJson, 150), 'invalid', 'VERSION', 'snapshot VERSION x non-string request FORMAT');
  expectExact(evaluateE1OwnerRecord(snapErr.LIMIT, nonStrings[0], BASE_FIXTURE.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot LIMIT x non-string request FORMAT');
  expectExact(evaluateE1OwnerRecord(snapErr.ENCODING, nonStrings[0], BASE_FIXTURE.anchorJson, 150), 'invalid', 'ENCODING', 'snapshot ENCODING x non-string request FORMAT');

  const snapUnknownPlusLimit = bytesOf(snapshotRootParts('2', '[]'));
  expectExact(evaluateE1OwnerRecord(snapUnknownPlusLimit, reqErr.ENCODING, BASE_FIXTURE.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot unknown+limit paired with request ENCODING');
  const reqUnknownPlusLimit = replaceFirst(requestWithVersion('2'), '"decisionSeq":1', '"decisionSeq":0');
  expectExact(evaluateE1OwnerRecord(snapErr.ENCODING, reqUnknownPlusLimit, BASE_FIXTURE.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot ENCODING paired with request unknown+limit');
});

test('C2 byte, depth, count, seq, planVersion and time boundary controls', () => {
  const fx = BASE_FIXTURE;
  expectExact(evaluateE1OwnerRecord(new Uint8Array(0), fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot bytes 0');
  expectExact(evaluateE1OwnerRecord(bytesOf('['), fx.requestJson, fx.anchorJson, 150), 'invalid', 'FORMAT', 'snapshot bytes 1');
  expectExact(evaluateE1OwnerRecord(bytesOf('{'.repeat(262144)), fx.requestJson, fx.anchorJson, 150), 'invalid', 'FORMAT', 'snapshot bytes max FORMAT, no brace depth guess');
  expectExact(evaluateE1OwnerRecord(bytesOf('{'.repeat(262145)), fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot bytes max+1');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, '', fx.anchorJson, 150), 'invalid', 'LIMIT', 'request bytes 0');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, '{', fx.anchorJson, 150), 'invalid', 'FORMAT', 'request bytes 1');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, '{'.repeat(4096), fx.anchorJson, 150), 'invalid', 'FORMAT', 'request bytes max');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, '{'.repeat(4097), fx.anchorJson, 150), 'invalid', 'LIMIT', 'request bytes max+1');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, padTrailingSpacesToBytes(fx.requestJson, 4096), fx.anchorJson, 150), 'invalid', 'FORMAT', 'request padded to 4096 bytes');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, padTrailingSpacesToBytes(fx.requestJson, 4097), fx.anchorJson, 150), 'invalid', 'LIMIT', 'request padded to 4097 bytes');

  const multi4096 = padJsonScopeToBytes(fx.requestJson, 4096);
  const multi4097 = padJsonScopeToBytes(fx.requestJson, 4097);
  assert.ok(multi4096.length <= 4096 && multi4096.length < 4096, 'multi-byte 4096 uses fewer code units than bytes');
  assert.ok(multi4097.length <= 4096, 'multi-byte 4097 stays within 4096 UTF-16 code units');
  assert.strictEqual(utf8Length(multi4096), 4096);
  assert.strictEqual(utf8Length(multi4097), 4097);
  expectExact(evaluateE1OwnerRecord(fx.snapshot, multi4096, fx.anchorJson, 150), 'invalid', 'ENCODING', 'multi-byte request exactly 4096 bytes');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, multi4097, fx.anchorJson, 150), 'invalid', 'LIMIT', 'multi-byte request 4097 bytes');

  expectExact(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, fx.anchorJson, 150), 'fixture-match', 'MATCH', 'depth 4 fixture');
  expectExact(evaluateE1OwnerRecord(bytesOf(appendDepth5(fx.snapshotText)), fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot depth5');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, appendDepth5(fx.requestJson), fx.anchorJson, 150), 'invalid', 'LIMIT', 'request depth5');
  expectExact(evaluateE1OwnerRecord(bytesOf('{"version":1,"x":[[[[[0]]]]]}'), fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot depth6');

  const evs: E1OwnerEvent[] = [makeIssue({ recordedMs: 10, validFromMs: 10, expiresMs: 1000000 })];
  for (let i = 2; i <= 128; i += 1) {
    evs.push(makeChange(evs[evs.length - 1]!, { recordedMs: 10 + i, validFromMs: 10 + i, expiresMs: 1000000 }));
  }
  const f128 = makeFixture(evs, 500);
  expectExact(evaluateE1OwnerRecord(f128.snapshot, f128.requestJson, f128.anchorJson, 500), 'fixture-match', 'MATCH', 'events count 128');
  const ev129 = bytesOf(snapshotRootParts('1', '[' + Array.from({ length: 129 }, () => BASE_EVENT_JSON).join(',') + ']'));
  assert.ok(ev129.byteLength <= 262144, '129-event snapshot stays in byte limit');
  expectExact(evaluateE1OwnerRecord(ev129, fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'events count 129');

  const seq128Snap = bytesOf(replaceFirst(fx.snapshotText, '"seq":1', '"seq":128'));
  const seq128Anchor = encodeAnchor({ version: 1, ownerId: 'owner-alpha', authorityRef: 'auth-ref-01', asOfMs: 150, lastSeq: 128, snapshotSha256: sha256Bytes(seq128Snap) });
  expectExact(evaluateE1OwnerRecord(seq128Snap, fx.requestJson, seq128Anchor, 150), 'invalid', 'CHAIN', 'seq 128 passes LIMIT, then CHAIN');
  expectExact(evaluateE1OwnerRecord(bytesOf(replaceFirst(fx.snapshotText, '"seq":1', '"seq":0')), fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'seq 0');
  expectExact(evaluateE1OwnerRecord(bytesOf(replaceFirst(fx.snapshotText, '"seq":1', '"seq":129')), fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'seq 129');

  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(fx.requestJson, '"decisionSeq":1', '"decisionSeq":128'), fx.anchorJson, 150), 'invalid', 'SUPERSEDED', 'decisionSeq 128 passes LIMIT, then SUPERSEDED');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(fx.requestJson, '"decisionSeq":1', '"decisionSeq":0'), fx.anchorJson, 150), 'invalid', 'LIMIT', 'decisionSeq 0');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(fx.requestJson, '"decisionSeq":1', '"decisionSeq":129'), fx.anchorJson, 150), 'invalid', 'LIMIT', 'decisionSeq 129');

  const fPlanMax = makeFixture([makeIssue({ planVersion: MAX_SAFE })], 150);
  expectExact(evaluateE1OwnerRecord(fPlanMax.snapshot, fPlanMax.requestJson, fPlanMax.anchorJson, 150), 'fixture-match', 'MATCH', 'planVersion MAX_SAFE on both sides');
  expectExact(evaluateE1OwnerRecord(bytesOf(replaceFirst(fx.snapshotText, '"planVersion":1', '"planVersion":1.5')), fx.requestJson, fx.anchorJson, 150), 'invalid', 'FORMAT', 'snapshot planVersion 1.5 FORMAT');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(fx.requestJson, '"planVersion":1', '"planVersion":1.5'), fx.anchorJson, 150), 'invalid', 'FORMAT', 'request planVersion 1.5 FORMAT');
  expectExact(evaluateE1OwnerRecord(bytesOf(replaceFirst(fx.snapshotText, '"planVersion":1', '"planVersion":9007199254740992')), fx.requestJson, fx.anchorJson, 150), 'invalid', 'LIMIT', 'snapshot planVersion unsafe LIMIT');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, replaceFirst(fx.requestJson, '"planVersion":1', '"planVersion":9007199254740992'), fx.anchorJson, 150), 'invalid', 'LIMIT', 'request planVersion unsafe LIMIT');

  const timeIssue = makeIssue({ recordedMs: 0, validFromMs: 0, expiresMs: MAX_SAFE });
  const f0 = makeFixture([timeIssue], 0, { sinceMs: 0 });
  expectExact(evaluateE1OwnerRecord(f0.snapshot, f0.requestJson, f0.anchorJson, 0), 'fixture-match', 'MATCH', 'time 0 boundary match');
  const fMax = makeFixture([timeIssue], MAX_SAFE, { sinceMs: 0 });
  expectExact(evaluateE1OwnerRecord(fMax.snapshot, fMax.requestJson, fMax.anchorJson, MAX_SAFE), 'invalid', 'EXPIRED', 'time MAX_SAFE reaches EXPIRED');
  const fSinceMax = makeFixture([timeIssue], 0, { sinceMs: MAX_SAFE });
  expectExact(evaluateE1OwnerRecord(fSinceMax.snapshot, fSinceMax.requestJson, fSinceMax.anchorJson, 0), 'invalid', 'WINDOW', 'sinceMs MAX_SAFE reaches WINDOW');
});

test('C2 malformed combinations: bad first or later, reverse, same item, early lexical, missing keys', () => {
  const fx = BASE_FIXTURE;
  const seqZeroEvent = replaceFirst(BASE_EVENT_JSON, '"seq":1', '"seq":0');
  const cases: Array<{ id: string; snapshot?: Uint8Array; request?: string; reason: string }> = [
    { id: 'snapshot bad null first then seq0 later', snapshot: bytesOf(snapshotRootParts('1', '[null,' + seqZeroEvent + ']')), reason: 'LIMIT' },
    { id: 'snapshot seq0 first then bad null later', snapshot: bytesOf(snapshotRootParts('1', '[' + seqZeroEvent + ',null]')), reason: 'LIMIT' },
    { id: 'snapshot same item bad keys plus seq0', snapshot: bytesOf(snapshotRootParts('1', '[{"seq":0,"kind":"issue","odd":true}]')), reason: 'LIMIT' },
    { id: 'snapshot root extra key plus planVersion0 in event', snapshot: bytesOf(replaceFirst(fx.snapshotText, '"planVersion":1', '"planVersion":0').slice(0, -1) + ',"extra":1}'), reason: 'LIMIT' },
    { id: 'request planVersion 1.5 then decisionSeq 0', request: replaceFirst(replaceFirst(fx.requestJson, '"planVersion":1', '"planVersion":1.5'), '"decisionSeq":1', '"decisionSeq":0'), reason: 'LIMIT' },
    { id: 'request decisionSeq 0 then sinceMs 1.5', request: replaceFirst(replaceFirst(fx.requestJson, '"decisionSeq":1', '"decisionSeq":0'), '"sinceMs":150', '"sinceMs":1.5'), reason: 'LIMIT' },
    { id: 'request missing version plus decisionSeq 0', request: replaceFirst(requestWithVersion(null), '"decisionSeq":1', '"decisionSeq":0'), reason: 'LIMIT' },
    { id: 'request missing projectId plus decisionSeq 129', request: replaceFirst(replaceFirst(fx.requestJson, '"projectId":"project-flow",', ''), '"decisionSeq":1', '"decisionSeq":129'), reason: 'LIMIT' },
  ];
  for (const c of cases) {
    expectExact(
      evaluateE1OwnerRecord(c.snapshot ?? fx.snapshot, c.request ?? fx.requestJson, fx.anchorJson, 150),
      'invalid', c.reason, 'C2 malformed ' + c.id);
  }
});

// =============================================================================
// C3: only prior invalid Row3 changed; all other rows/order/consumer unchanged
// =============================================================================

test('C3 remaining rows and every other reason stay unchanged', () => {
  const fx = BASE_FIXTURE;
  const issue = makeIssue();
  expectExact(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, fx.anchorJson, fx.atMs), 'fixture-match', 'MATCH', 'C3 base MATCH');

  expectExact(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, fx.anchorJson, undefined), 'unknown', 'TIME_UNKNOWN', 'TIME_UNKNOWN');
  expectExact(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, undefined, 150), 'unknown', 'ANCHOR_UNKNOWN', 'ANCHOR_UNKNOWN');
  expectExact(evaluateE1OwnerRecord(new ArrayBuffer(4), fx.requestJson, fx.anchorJson, 150), 'unknown', 'SNAPSHOT_UNREADABLE', 'SNAPSHOT_UNREADABLE');

  const stale = makeFixture([issue], 150, {}, { asOfMs: 149 });
  expectExact(evaluateE1OwnerRecord(stale.snapshot, stale.requestJson, stale.anchorJson, 150), 'unknown', 'STALE_ANCHOR', 'STALE_ANCHOR');
  const future = makeFixture([makeIssue({ recordedMs: 160, validFromMs: 160, expiresMs: 220 })], 150);
  expectExact(evaluateE1OwnerRecord(future.snapshot, future.requestJson, future.anchorJson, 150), 'unknown', 'FUTURE_EVENT', 'FUTURE_EVENT');

  const fAuth = makeFixture([issue], 150, {}, { ownerId: 'owner-other' });
  expectExact(evaluateE1OwnerRecord(fAuth.snapshot, fAuth.requestJson, fAuth.anchorJson, 150), 'invalid', 'AUTHORITY', 'AUTHORITY');
  const e2Bad = makeChange(issue, { prevSha256: 'c'.repeat(64) });
  const fChain = makeFixture([issue, e2Bad], 170);
  expectExact(evaluateE1OwnerRecord(fChain.snapshot, fChain.requestJson, fChain.anchorJson, 170), 'invalid', 'CHAIN', 'CHAIN');
  const fInterval = makeFixture([makeIssue({ recordedMs: 101, validFromMs: 100, expiresMs: 200 })], 120);
  expectExact(evaluateE1OwnerRecord(fInterval.snapshot, fInterval.requestJson, fInterval.anchorJson, 120), 'invalid', 'INTERVAL', 'INTERVAL');

  const rev = makeRevoke(issue, { recordedMs: 140 });
  const fRevoked = makeFixture([issue, rev], 150);
  expectExact(evaluateE1OwnerRecord(fRevoked.snapshot, fRevoked.requestJson, fRevoked.anchorJson, 150), 'invalid', 'REVOKED', 'REVOKED');
  const fObject = makeFixture([issue], 150, { projectId: 'other-proj' });
  expectExact(evaluateE1OwnerRecord(fObject.snapshot, fObject.requestJson, fObject.anchorJson, 150), 'invalid', 'OBJECT', 'OBJECT');
  const fOriginals = makeFixture([issue], 150, { originals: { packageSha256: HASH_PKG_B, bookSha256: HASH_BOOK_A } });
  expectExact(evaluateE1OwnerRecord(fOriginals.snapshot, fOriginals.requestJson, fOriginals.anchorJson, 150), 'invalid', 'ORIGINALS', 'ORIGINALS');
  const fSuperseded = makeFixture([issue], 150, { decisionSeq: 2 });
  expectExact(evaluateE1OwnerRecord(fSuperseded.snapshot, fSuperseded.requestJson, fSuperseded.anchorJson, 150), 'invalid', 'SUPERSEDED', 'SUPERSEDED');
  const fOperation = makeFixture([issue], 150, { operation: 'run' });
  expectExact(evaluateE1OwnerRecord(fOperation.snapshot, fOperation.requestJson, fOperation.anchorJson, 150), 'invalid', 'OPERATION', 'OPERATION');
  const fScope = makeFixture([issue], 150, { scope: 'scope-other' });
  expectExact(evaluateE1OwnerRecord(fScope.snapshot, fScope.requestJson, fScope.anchorJson, 150), 'invalid', 'SCOPE', 'SCOPE');
  const fWindow = makeFixture([issue], 150, { sinceMs: 151 });
  expectExact(evaluateE1OwnerRecord(fWindow.snapshot, fWindow.requestJson, fWindow.anchorJson, 150), 'invalid', 'WINDOW', 'WINDOW');
  const fNotYet = makeFixture([issue], 95);
  expectExact(evaluateE1OwnerRecord(fNotYet.snapshot, fNotYet.requestJson, fNotYet.anchorJson, 95), 'invalid', 'NOT_YET', 'NOT_YET');
  const fExpired = makeFixture([issue], 200);
  expectExact(evaluateE1OwnerRecord(fExpired.snapshot, fExpired.requestJson, fExpired.anchorJson, 200), 'invalid', 'EXPIRED', 'EXPIRED');
  const change = makeChange(issue, { recordedMs: 150, validFromMs: 160, expiresMs: 220 });
  const fCrossed = makeFixture([issue, change], 170, { sinceMs: 155 });
  expectExact(evaluateE1OwnerRecord(fCrossed.snapshot, fCrossed.requestJson, fCrossed.anchorJson, 170), 'invalid', 'CROSSED', 'CROSSED');

  for (const [atMs, outcome, reason] of [
    [99, 'invalid', 'NOT_YET'],
    [100, 'fixture-match', 'MATCH'],
    [199, 'fixture-match', 'MATCH'],
    [200, 'invalid', 'EXPIRED'],
  ] as const) {
    const f = makeFixture([issue], atMs);
    expectExact(evaluateE1OwnerRecord(f.snapshot, f.requestJson, f.anchorJson, atMs), outcome, reason, 'C3 issue schedule at ' + atMs);
  }
  const f150OldSeq = makeFixture([issue, change], 150, { decisionSeq: 1 });
  expectExact(evaluateE1OwnerRecord(f150OldSeq.snapshot, f150OldSeq.requestJson, f150OldSeq.anchorJson, 150), 'invalid', 'SUPERSEDED', 'change schedule old seq');
  const f159 = makeFixture([issue, change], 159);
  expectExact(evaluateE1OwnerRecord(f159.snapshot, f159.requestJson, f159.anchorJson, 159), 'invalid', 'NOT_YET', 'change schedule not yet');
  const f160 = makeFixture([issue, change], 160);
  expectExact(evaluateE1OwnerRecord(f160.snapshot, f160.requestJson, f160.anchorJson, 160), 'fixture-match', 'MATCH', 'change schedule match');
  const f160Cross = makeFixture([issue, change], 160, { sinceMs: 149 });
  expectExact(evaluateE1OwnerRecord(f160Cross.snapshot, f160Cross.requestJson, f160Cross.anchorJson, 160), 'invalid', 'CROSSED', 'change schedule crossed');

  const fPreRevoke = makeFixture([issue], 149);
  expectExact(evaluateE1OwnerRecord(fPreRevoke.snapshot, fPreRevoke.requestJson, fPreRevoke.anchorJson, 149), 'fixture-match', 'MATCH', 'pre-revoke at 149 matches');
  const rev150 = makeRevoke(issue, { recordedMs: 150 });
  const fFutureRevoke = makeFixture([issue, rev150], 149);
  expectExact(evaluateE1OwnerRecord(fFutureRevoke.snapshot, fFutureRevoke.requestJson, fFutureRevoke.anchorJson, 149), 'unknown', 'FUTURE_EVENT', 'future revoke at 149');
  const fRevAt150 = makeFixture([issue, rev150], 150, { decisionSeq: 1 });
  expectExact(evaluateE1OwnerRecord(fRevAt150.snapshot, fRevAt150.requestJson, fRevAt150.anchorJson, 150), 'invalid', 'REVOKED', 'revoke at 150');
  const fRevAt151 = makeFixture([issue, rev150], 151);
  expectExact(evaluateE1OwnerRecord(fRevAt151.snapshot, fRevAt151.requestJson, fRevAt151.anchorJson, 151), 'invalid', 'REVOKED', 'revoke at 151');
  const fRevCross = makeFixture([issue, rev150], 151, { sinceMs: 149 });
  expectExact(evaluateE1OwnerRecord(fRevCross.snapshot, fRevCross.requestJson, fRevCross.anchorJson, 151), 'invalid', 'REVOKED', 'revoke crossed is REVOKED');

  const afterRevoke = makeChange(rev150, { recordedMs: 160, validFromMs: 160, expiresMs: 220 });
  const fAfter = makeFixture([issue, rev150, afterRevoke], 170);
  expectExact(evaluateE1OwnerRecord(fAfter.snapshot, fAfter.requestJson, fAfter.anchorJson, 170), 'invalid', 'CHAIN', 'append after revoke is CHAIN');
});

test('C3 Row5 event-major: earlier INTERVAL beats later AUTHORITY; same-event AUTHORITY > CHAIN > INTERVAL', () => {
  const fx = BASE_FIXTURE;
  const e1 = makeIssue({ recordedMs: 110, validFromMs: 100, expiresMs: 200 });
  const e2 = makeChange(e1, { recordedMs: 120, validFromMs: 130, expiresMs: 220 });
  const twoText = replaceFirst(
    encodeDoc({ version: 1, events: [e1, e2] }),
    '"seq":2,"kind":"change","prevSha256":' + JSON.stringify(e2.prevSha256) + ',"recordedMs":120,"actor":"owner"',
    '"seq":2,"kind":"change","prevSha256":' + JSON.stringify(e2.prevSha256) + ',"recordedMs":120,"actor":"other"',
  );
  const twoAnchor = encodeAnchor({ version: 1, ownerId: e1.ownerId, authorityRef: e1.authorityRef, asOfMs: 150, lastSeq: 2, snapshotSha256: sha256Text(twoText) });
  expectExact(evaluateE1OwnerRecord(bytesOf(twoText), fx.requestJson, twoAnchor, 150), 'invalid', 'INTERVAL', 'early INTERVAL beats late AUTHORITY');

  const badAllEvent: E1OwnerIssueEvent = {
    ...makeIssue(),
    seq: 2,
    prevSha256: 'a'.repeat(64) as unknown as null,
    recordedMs: 105,
    validFromMs: 100,
    expiresMs: 100,
  };
  const badAuthText = replaceFirst(encodeDoc({ version: 1, events: [badAllEvent] }), '"actor":"owner"', '"actor":"other"');
  const badAuthAnchor = encodeAnchor({ version: 1, ownerId: 'owner-alpha', authorityRef: 'auth-ref-01', asOfMs: 150, lastSeq: 2, snapshotSha256: sha256Text(badAuthText) });
  expectExact(evaluateE1OwnerRecord(bytesOf(badAuthText), fx.requestJson, badAuthAnchor, 150), 'invalid', 'AUTHORITY', 'same-event authority wins over chain and interval');
  const fBoth = makeFixture([badAllEvent], 150);
  expectExact(evaluateE1OwnerRecord(fBoth.snapshot, fBoth.requestJson, fBoth.anchorJson, 150), 'invalid', 'CHAIN', 'authority pass then CHAIN beats INTERVAL');
});

test('C3 real evaluateE1OwnerSeal consumes corrected LIMIT and VERSION reasons with full result shape', () => {
  const fx = BASE_FIXTURE;
  const originalsExpected = { kind: 'reject', reason: 'EXPECTED', materialOnly: true, jointVerified: false, releaseAuthorized: false };
  const snapUnknownLimit = bytesOf(snapshotRootParts('2', '[]'));
  const reqUnknownLimit = replaceFirst(requestWithVersion('2'), '"decisionSeq":1', '"decisionSeq":0');
  const snapUnknownOnly = bytesOf(snapshotRootParts('2', BASE_EVENTS_JSON));
  const reqUnknownOnly = requestWithVersion('2');
  const cases: Array<{ id: string; snapshot: Uint8Array; request: string; reason: string }> = [
    { id: 'snapshot unknown version plus empty events', snapshot: snapUnknownLimit, request: fx.requestJson, reason: 'LIMIT' },
    { id: 'request unknown version plus decisionSeq0', snapshot: fx.snapshot, request: reqUnknownLimit, reason: 'LIMIT' },
    { id: 'snapshot unknown version only', snapshot: snapUnknownOnly, request: fx.requestJson, reason: 'VERSION' },
    { id: 'request unknown version only', snapshot: fx.snapshot, request: reqUnknownOnly, reason: 'VERSION' },
  ];
  for (const c of cases) {
    expectExact(evaluateE1OwnerRecord(c.snapshot, c.request, fx.anchorJson, fx.atMs), 'invalid', c.reason, 'C3 seal direct ' + c.id);
    const seal = evaluateE1OwnerSeal(null, null, c.snapshot, c.request, fx.anchorJson, fx.atMs);
    assert.deepStrictEqual(seal, {
      outcome: 'non-match',
      stage: 'owner',
      reason: c.reason,
      originals: originalsExpected,
      owner: { outcome: 'invalid', reason: c.reason, fixtureOnly: true, releaseAuthorized: false },
      fixtureOnly: true,
      releaseAuthorized: false,
    }, 'C3 seal ' + c.id);
    assert.strictEqual(seal.fixtureOnly, true);
    assert.strictEqual(seal.releaseAuthorized, false);
    assert.ok(seal.owner !== null);
    assert.strictEqual(seal.owner.fixtureOnly, true);
    assert.strictEqual(seal.owner.releaseAuthorized, false);
    assert.deepStrictEqual(seal.originals, originalsExpected);
  }
});

test('C3 bad request crossed with unreadable snapshot, bad time and bad anchor keeps higher rows', () => {
  const fx = BASE_FIXTURE;
  const badRequests: Array<{ code: string; request: string }> = [
    { code: 'FORMAT', request: BASE_REQUEST_TEXT + '\n' },
    { code: 'ENCODING', request: '\uFEFF' + BASE_REQUEST_TEXT },
    { code: 'VERSION', request: requestWithVersion('2') },
    { code: 'LIMIT', request: replaceFirst(BASE_REQUEST_TEXT, '"decisionSeq":1', '"decisionSeq":0') },
  ];
  let cells = 0;
  for (const bad of badRequests) {
    expectExact(evaluateE1OwnerRecord(new ArrayBuffer(4), bad.request, fx.anchorJson, 150), 'unknown', 'SNAPSHOT_UNREADABLE', 'bad request ' + bad.code + ' x unreadable snapshot');
    expectExact(evaluateE1OwnerRecord(fx.snapshot, bad.request, fx.anchorJson, undefined), 'unknown', 'TIME_UNKNOWN', 'bad request ' + bad.code + ' x bad time');
    expectExact(evaluateE1OwnerRecord(fx.snapshot, bad.request, 'not-an-anchor', 150), 'unknown', 'ANCHOR_UNKNOWN', 'bad request ' + bad.code + ' x bad anchor');
    expectExact(evaluateE1OwnerRecord(new ArrayBuffer(4), bad.request, 'not-an-anchor', undefined), 'unknown', 'TIME_UNKNOWN', 'bad request ' + bad.code + ' x all three pruners');
    cells += 4;
  }
  assert.strictEqual(cells, 16, 'bad-request high-row cross cells');
});

// =============================================================================
// C4: hostile inputs inert, zero hooks, zero mutation/leak, static purity
// =============================================================================

test('C4 hostile inputs: proxies, hooks, buffers, views, mutation and leakage stay inert', () => {
  const fx = BASE_FIXTURE;
  const snapshotHashBefore = sha256Bytes(fx.snapshot);
  const results: unknown[] = [];
  let hooks = 0;
  const trap = (): never => {
    hooks += 1;
    throw new Error('SENTINEL_HOOK_EXECUTED');
  };

  const snapProxy = new Proxy(fx.snapshot, {
    get: trap,
    getPrototypeOf: trap,
    getOwnPropertyDescriptor: trap,
    has: trap,
    ownKeys: trap,
  });
  results.push(evaluateE1OwnerRecord(snapProxy, fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'ordinary proxy snapshot');

  const revocable = Proxy.revocable(fx.snapshot, { get: trap, getPrototypeOf: trap });
  revocable.revoke();
  results.push(evaluateE1OwnerRecord(revocable.proxy, fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'revoked proxy snapshot');

  const fakeProto = Object.create(Uint8Array.prototype) as Uint8Array;
  results.push(evaluateE1OwnerRecord(fakeProto, fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'fake typed array prototype');
  const wrongProto = new Uint8Array(fx.snapshot);
  Object.setPrototypeOf(wrongProto, Object.create(Uint8Array.prototype));
  results.push(evaluateE1OwnerRecord(wrongProto, fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'real view with replaced prototype');

  const trickyView = new Uint8Array(fx.snapshot);
  for (const prop of ['byteLength', 'byteOffset', 'buffer', 'length'] as const) {
    Object.defineProperty(trickyView, prop, { get: trap, configurable: true });
  }
  Object.defineProperty(trickyView, Symbol.iterator, { get: trap, configurable: true });
  results.push(evaluateE1OwnerRecord(trickyView, fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'fixture-match', 'MATCH', 'own throwing accessors on real view are not read');

  const reqProxy = new Proxy({}, {
    get: trap,
    getPrototypeOf: trap,
    getOwnPropertyDescriptor: trap,
    has: trap,
    ownKeys: trap,
  });
  results.push(evaluateE1OwnerRecord(fx.snapshot, reqProxy, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'invalid', 'FORMAT', 'proxy request');

  const reqAccessor: Record<string, unknown> = { secret: 'SENTINEL_REQ_SECRET' };
  Object.defineProperty(reqAccessor, 'toString', { get: trap, configurable: true });
  Object.defineProperty(reqAccessor, 'valueOf', { get: trap, configurable: true });
  Object.defineProperty(reqAccessor, 'toJSON', { get: trap, configurable: true });
  Object.defineProperty(reqAccessor, Symbol.toPrimitive, { get: trap, configurable: true });
  results.push(evaluateE1OwnerRecord(fx.snapshot, reqAccessor, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'invalid', 'FORMAT', 'accessor request');

  const boxedReq = new String(fx.requestJson) as unknown as Record<string, unknown>;
  Object.defineProperty(boxedReq, 'toString', { get: trap, configurable: true });
  Object.defineProperty(boxedReq, 'toJSON', { get: trap, configurable: true });
  Object.defineProperty(boxedReq, Symbol.toPrimitive, { get: trap, configurable: true });
  results.push(evaluateE1OwnerRecord(fx.snapshot, boxedReq, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'invalid', 'FORMAT', 'boxed String request');

  const circular: Record<string, unknown> = { secret: 'SENTINEL_SECRET_/etc/passwd_STACK_TRACE' };
  circular.self = circular;
  Object.defineProperty(circular, 'toJSON', { get: trap, configurable: true });
  Object.defineProperty(circular, Symbol.toPrimitive, { value: trap });

  results.push(evaluateE1OwnerRecord(fx.snapshot, circular, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'invalid', 'FORMAT', 'circular request with hooks');
  results.push(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, circular, 150));
  expectExact(results[results.length - 1], 'unknown', 'ANCHOR_UNKNOWN', 'circular anchor with hooks');
  results.push(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, fx.anchorJson, circular));
  expectExact(results[results.length - 1], 'unknown', 'TIME_UNKNOWN', 'circular atMs with hooks');
  results.push(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, new String(fx.anchorJson), 150));
  expectExact(results[results.length - 1], 'unknown', 'ANCHOR_UNKNOWN', 'boxed String anchor');
  results.push(evaluateE1OwnerRecord(fx.snapshot, fx.requestJson, fx.anchorJson, new Number(150)));
  expectExact(results[results.length - 1], 'unknown', 'TIME_UNKNOWN', 'boxed Number atMs');
  assert.deepStrictEqual(Object.keys(circular), ['secret', 'self']);

  const sab = new SharedArrayBuffer(fx.snapshot.byteLength);
  new Uint8Array(sab).set(fx.snapshot);
  results.push(evaluateE1OwnerRecord(new Uint8Array(sab), fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'shared array buffer view');
  const ResizableArrayBuffer = ArrayBuffer as unknown as new (byteLength: number, options: { maxByteLength: number }) => ArrayBuffer;
  const resizable = new ResizableArrayBuffer(fx.snapshot.byteLength, { maxByteLength: fx.snapshot.byteLength + 64 });
  new Uint8Array(resizable).set(fx.snapshot);
  results.push(evaluateE1OwnerRecord(new Uint8Array(resizable), fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'resizable array buffer view');
  const detachedBuffer = new ArrayBuffer(fx.snapshot.byteLength);
  const detachedView = new Uint8Array(detachedBuffer);
  detachedView.set(fx.snapshot);
  structuredClone(detachedBuffer, { transfer: [detachedBuffer] });
  results.push(evaluateE1OwnerRecord(detachedView, fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'detached array buffer view');

  class SubUint8 extends Uint8Array {}
  results.push(evaluateE1OwnerRecord(Buffer.from(fx.snapshot), fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'Buffer view');
  results.push(evaluateE1OwnerRecord(new SubUint8(fx.snapshot), fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'Uint8Array subclass view');
  const crossRealm = vm.runInNewContext('new Uint8Array(bytes)', { bytes: Array.from(fx.snapshot) });
  results.push(evaluateE1OwnerRecord(crossRealm, fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'cross-realm Uint8Array view');
  results.push(evaluateE1OwnerRecord(new Uint8ClampedArray(fx.snapshot), fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'Uint8ClampedArray wrong view');
  results.push(evaluateE1OwnerRecord(new DataView(fx.snapshot.buffer), fx.requestJson, fx.anchorJson, 150));
  expectExact(results[results.length - 1], 'unknown', 'SNAPSHOT_UNREADABLE', 'DataView wrong view');

  const padLeft = 17;
  const padRight = 19;
  const backing = new Uint8Array(padLeft + fx.snapshot.byteLength + padRight);
  backing.fill(0xa5);
  backing.set(fx.snapshot, padLeft);
  const backingHash = sha256Bytes(backing);
  const slicedView = new Uint8Array(backing.buffer, padLeft, fx.snapshot.byteLength);
  const first = evaluateE1OwnerRecord(slicedView, fx.requestJson, fx.anchorJson, fx.atMs);
  const second = evaluateE1OwnerRecord(slicedView, fx.requestJson, fx.anchorJson, fx.atMs);
  expectExact(first, 'fixture-match', 'MATCH', 'offset visible region');
  assert.deepStrictEqual(first, second);
  assert.notStrictEqual(first, second, 'each call returns a fresh result object');
  assert.strictEqual(sha256Bytes(backing), backingHash, 'input backing buffer unchanged');
  (first as unknown as { reason: string }).reason = 'TAMPERED';
  expectExact(second, 'fixture-match', 'MATCH', 'result objects do not share mutable state');
  expectExact(evaluateE1OwnerRecord(slicedView, fx.requestJson, fx.anchorJson, fx.atMs), 'fixture-match', 'MATCH', 'call after result tamper still fresh');
  backing[padLeft] = 0x20;
  expectExact(evaluateE1OwnerRecord(slicedView, fx.requestJson, fx.anchorJson, fx.atMs), 'invalid', 'FORMAT', 'change to backing buffer seen on next call');
  expectExact(second, 'fixture-match', 'MATCH', 'previous result remains unchanged after buffer mutation');

  const serialized = JSON.stringify(results);
  assert.ok(!serialized.includes('SENTINEL'), 'no sentinel, path or secret leakage');
  assert.ok(!serialized.includes('/etc/passwd'), 'no path leakage');
  assert.ok(!serialized.includes('Error'), 'no error or stack leakage');
  assert.ok(!serialized.includes('synthetic'), 'no input text leakage');
  assert.strictEqual(hooks, 0, 'zero user getter, proxy trap, iterator or coercion hook calls');
  assert.strictEqual(sha256Bytes(fx.snapshot), snapshotHashBefore, 'input snapshot unchanged overall');
});

test('C4 static purity, module surface and old gates byte-preserved', () => {
  const repoRoot = process.cwd();
  const src = readFileSync(join(repoRoot, 'src', 'core', 'e1-owner-record.ts'), 'utf8');
  const importSpecifiers = [...src.matchAll(/^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.ok(importSpecifiers.length > 0, 'imports parsed');
  for (const spec of importSpecifiers) {
    assert.ok(spec === 'node:crypto' || spec === 'node:util', 'disallowed import specifier: ' + String(spec));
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
    'new Date(',
    'Math.random',
    'process.env',
    'process.',
    'console.',
    'eval(',
    'Function(',
    'import(',
    'require(',
    'setTimeout',
    'setInterval',
    'e1-originals',
    'e1-projection',
    'e1-preflight',
    'e1-owner-seal',
    'evaluateE1OwnerSeal',
    'new Proxy',
    'Reflect.',
    '.toJSON',
  ]) {
    assert.strictEqual(src.includes(forbidden), false, 'forbidden token in core: ' + forbidden);
  }
  assert.strictEqual(/^(?:export\s+)?(?:let|var)\s+/m.test(src), false, 'no module-level mutable let/var');
  assert.strictEqual(/\basync\b|\bawait\b|\bPromise\b/.test(src), false, 'core remains synchronous without promises');
  assert.strictEqual((src.match(/\bexport\s+function\b/g) ?? []).length, 1, 'single runtime export function');
  assert.deepStrictEqual(Object.keys(ownerRecordModule), ['evaluateE1OwnerRecord']);
  assert.strictEqual(typeof evaluateE1OwnerRecord, 'function');
  assert.strictEqual(typeof evaluateE1OwnerSeal, 'function');

  const frozenOldGates: Array<[string, string]> = [
    ['tests/e1-owner-record.test.ts', 'f9a05e7b82ffc9188ff80f28c2867fbcfdb903eaf3aa895b6256f0e7cf767224'],
    ['tests/e1-owner-seal.test.ts', '93b0c8db80e477ba41763bdef1f91c4470e0aad31f4985fe2a1a4f36b62ea706'],
    ['tests/e1-originals.test.ts', '9d0ae487f1b220afac5fa166118a9de3ab401b318d43e8dfbe8682d07c617b13'],
    ['tests/e1-projection.test.ts', '49e402bf40509a94ec0db592f1d1dee17ed639635701c431235b6dc3b55b443f'],
    ['tests/e1-preflight.test.ts', '488463f782da44d2026cf5355be6e455930f6b78e7cdd69ff6b5125a4f3c4c73'],
  ];
  for (const [relativePath, expectedHash] of frozenOldGates) {
    const bytes = readFileSync(join(repoRoot, relativePath));
    assert.strictEqual(sha256Bytes(bytes), expectedHash, 'old gate unchanged: ' + relativePath);
  }
});
