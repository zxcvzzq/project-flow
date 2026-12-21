import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { join, resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { compareE1Originals } from '../src/core/e1-originals.ts';
import { evaluateE1OwnerRecord } from '../src/core/e1-owner-record.ts';
import type {
  E1OwnerChangeEvent,
  E1OwnerEvent,
  E1OwnerIssueEvent,
  E1OwnerOperation,
  E1OwnerOriginals,
  E1OwnerRecordAnchor,
  E1OwnerRecordRequest,
  E1OwnerRecordResult,
  E1OwnerRevokeEvent,
} from '../src/core/e1-owner-record.ts';
import { evaluateE1OwnerSeal } from '../src/core/e1-owner-seal.ts';
import * as sealModule from '../src/core/e1-owner-seal.ts';

// -----------------------------------------------------------------------------
// Independent test-local helpers & frozen synthetic fixtures (no SUT generation)
// -----------------------------------------------------------------------------

const ENC = new TextEncoder();
const NL = '\n';
const HASH_WORK_A = 'a'.repeat(64);
const HASH_WORK_B = 'b'.repeat(64);

function toBytes(text: string): Uint8Array {
  return ENC.encode(text);
}

function sha256Bytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function sha256Text(text: string): string {
  return sha256Bytes(toBytes(text));
}

function codepoints(a: string, b: string): number {
  const aa = Array.from(a);
  const bb = Array.from(b);
  for (let i = 0; i < Math.min(aa.length, bb.length); i += 1) {
    const diff = aa[i]!.codePointAt(0)! - bb[i]!.codePointAt(0)!;
    if (diff !== 0) return diff;
  }
  return aa.length - bb.length;
}

function localCanonicalPlanningValue(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(localCanonicalPlanningValue).join(',') + ']';
  }
  const rec = value as Record<string, unknown>;
  return '{' + Object.keys(rec).sort(codepoints).map((k) => JSON.stringify(k) + ':' + localCanonicalPlanningValue(rec[k])).join(',') + '}';
}

function localPlanningDigest(taskText: string): string {
  const parsed = JSON.parse(taskText) as Record<string, unknown>;
  if (typeof parsed.authoring === 'object' && parsed.authoring !== null && !Array.isArray(parsed.authoring)) {
    delete (parsed.authoring as Record<string, unknown>).content_sha256;
  }
  return sha256Text(localCanonicalPlanningValue(parsed));
}

function localJointOrdered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(localJointOrdered);
  if (typeof value === 'object' && value !== null) {
    const rec = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(rec).sort().map((k) => [k, localJointOrdered(rec[k])]));
  }
  return value;
}

function localJointDigest(taskText: string, bookText: string): string {
  const parsed = JSON.parse(taskText) as Record<string, unknown>;
  delete (parsed.authoring as Record<string, unknown>).content_sha256;
  const lines = bookText.split('\n');
  const close = lines.indexOf('---', 1);
  const idx = lines.slice(1, close).findIndex((l) => /^\s*['"]?content_sha256['"]?\s*:/.test(l)) + 1;
  lines.splice(idx, 1);
  return sha256Text(JSON.stringify([localJointOrdered(parsed), lines.join('\n')]));
}

interface FrozenVector {
  readonly id: string;
  readonly session: string;
  readonly head: string;
  readonly tree: string;
  readonly planningSha256: string;
  readonly taskText: string;
  readonly bookText: string;
  readonly noteText: string;
  readonly taskBytes: number;
  readonly taskSha256: string;
  readonly bookBytes: number;
  readonly bookSha256: string;
  readonly noteBytes: number;
  readonly noteSha256: string;
}

const FROZEN = {
  A: {
    id: 'PF-E1-SEAL-A',
    session: 'session-alpha-11a1',
    head: '1111111111111111111111111111111111111111',
    tree: '2222222222222222222222222222222222222222',
    planningSha256: 'e845aec6dc393d92ae5c48c394fa5b66b64b7726bb7cf94cc8a34814667e2f9e',
    taskText:
      '{\n' +
      '  "id": "PF-E1-SEAL-A",\n' +
      '  "title": "甲组合成规划",\n' +
      '  "objective": "合成核验向量 PF-E1-SEAL-A",\n' +
      '  "plan_version": 1,\n' +
      '  "repo": {\n' +
      '    "head": "1111111111111111111111111111111111111111",\n' +
      '    "tree": "2222222222222222222222222222222222222222"\n' +
      '  },\n' +
      '  "authoring": {\n' +
      '    "seat": "Astra",\n' +
      '    "output_ref": "session-alpha-11a1/PF-E1-SEAL-A/v1",\n' +
      '    "content_sha256": "e845aec6dc393d92ae5c48c394fa5b66b64b7726bb7cf94cc8a34814667e2f9e"\n' +
      '  },\n' +
      '  "notes": [\n' +
      '    "本向量为纯内存合成夹具。"\n' +
      '  ]\n' +
      '}\n',
    bookText:
      '---\n' +
      'title: "甲组合成规划"\n' +
      'doc_type: task\n' +
      'status: PREPARED\n' +
      'author: Astra\n' +
      'role: builder\n' +
      'plan_version: 1\n' +
      'verified_against: 1111111111111111111111111111111111111111\n' +
      'authoring:\n' +
      '  seat: Astra\n' +
      '  output_ref: session-alpha-11a1/PF-E1-SEAL-A/v1\n' +
      '  content_sha256: e845aec6dc393d92ae5c48c394fa5b66b64b7726bb7cf94cc8a34814667e2f9e\n' +
      '---\n\n' +
      '# 甲组合成规划\n\n' +
      '正文同名行仅作负向测试：\n' +
      'authoring:\n' +
      '  seat: Fake\n' +
      '  output_ref: fake/fake/v1\n' +
      '  content_sha256: 0000000000000000000000000000000000000000000000000000000000000000\n' +
      'verified_against: ffffffffffffffffffffffffffffffffffffffff\n' +
      'plan_version: 9\n\n' +
      '正文结束。\n',
    noteText: '作者说明甲（合成）。\n',
    taskBytes: 508,
    taskSha256: 'a25da60aae91daa6685147374c8943d292a6303de90cb0f74ed2e5c93f95fed2',
    bookBytes: 614,
    bookSha256: '669388a8765b26520ff6b874ab22cf64c6d086ff3074539835ae5387334c58da',
    noteBytes: 31,
    noteSha256: 'bb6b1bbb592a0fb77a9c71787d4f76d9467d532055b356bff672acec25a32465',
  },
  A2: {
    id: 'PF-E1-SEAL-A',
    session: 'session-alpha-11a1',
    head: '1111111111111111111111111111111111111111',
    tree: '2222222222222222222222222222222222222222',
    planningSha256: 'd434a2715c38d21768d62584bef0c20343bdc59d8cbf789b0bcec85f91c01fb9',
    taskText:
      '{\n' +
      '  "id": "PF-E1-SEAL-A",\n' +
      '  "title": "甲组合成规划",\n' +
      '  "objective": "合成核验向量 PF-E1-SEAL-A",\n' +
      '  "plan_version": 1,\n' +
      '  "repo": {\n' +
      '    "head": "1111111111111111111111111111111111111111",\n' +
      '    "tree": "2222222222222222222222222222222222222222"\n' +
      '  },\n' +
      '  "authoring": {\n' +
      '    "seat": "Astra",\n' +
      '    "output_ref": "session-alpha-11a1/PF-E1-SEAL-A/v1",\n' +
      '    "content_sha256": "d434a2715c38d21768d62584bef0c20343bdc59d8cbf789b0bcec85f91c01fb9"\n' +
      '  },\n' +
      '  "notes": [\n' +
      '    "本向量为纯内存合成夹具。修订一"\n' +
      '  ]\n' +
      '}\n',
    bookText:
      '---\n' +
      'title: "甲组合成规划"\n' +
      'doc_type: task\n' +
      'status: PREPARED\n' +
      'author: Astra\n' +
      'role: builder\n' +
      'plan_version: 1\n' +
      'verified_against: 1111111111111111111111111111111111111111\n' +
      'authoring:\n' +
      '  seat: Astra\n' +
      '  output_ref: session-alpha-11a1/PF-E1-SEAL-A/v1\n' +
      '  content_sha256: d434a2715c38d21768d62584bef0c20343bdc59d8cbf789b0bcec85f91c01fb9\n' +
      '---\n\n' +
      '# 甲组合成规划\n\n' +
      '正文同名行仅作负向测试：\n' +
      'authoring:\n' +
      '  seat: Fake\n' +
      '  output_ref: fake/fake/v1\n' +
      '  content_sha256: 0000000000000000000000000000000000000000000000000000000000000000\n' +
      'verified_against: ffffffffffffffffffffffffffffffffffffffff\n' +
      'plan_version: 9\n\n' +
      '正文结束。修订一\n',
    noteText: '作者说明甲修订版（合成）。\n',
    taskBytes: 517,
    taskSha256: '8083cc80019a4e330237bd945107e21fba08ad1e3c51839c7d02ccec46d35646',
    bookBytes: 623,
    bookSha256: 'b37cd184023fdcdb358bc82cd77b0218d0180b8cd6d09ec49a5829788aebf419',
    noteBytes: 40,
    noteSha256: 'ddbf65bae853529bc4e5d8962b10dca752d46a458be44a331c687bef8d82c077',
  },
  B: {
    id: 'PF-E1-SEAL-B',
    session: 'session-beta-22b2',
    head: '3333333333333333333333333333333333333333',
    tree: '4444444444444444444444444444444444444444',
    planningSha256: '540b0ed489de55eb30a308b4fdaee7c5ae7cc839358f7aa69ee439631e210c92',
    taskText:
      '{\n' +
      '  "id": "PF-E1-SEAL-B",\n' +
      '  "title": "乙组合成规划",\n' +
      '  "objective": "合成核验向量 PF-E1-SEAL-B",\n' +
      '  "plan_version": 1,\n' +
      '  "repo": {\n' +
      '    "head": "3333333333333333333333333333333333333333",\n' +
      '    "tree": "4444444444444444444444444444444444444444"\n' +
      '  },\n' +
      '  "authoring": {\n' +
      '    "seat": "Astra",\n' +
      '    "output_ref": "session-beta-22b2/PF-E1-SEAL-B/v1",\n' +
      '    "content_sha256": "540b0ed489de55eb30a308b4fdaee7c5ae7cc839358f7aa69ee439631e210c92"\n' +
      '  },\n' +
      '  "notes": [\n' +
      '    "本向量为纯内存合成夹具。"\n' +
      '  ]\n' +
      '}\n',
    bookText:
      '---\n' +
      'title: "乙组合成规划"\n' +
      'doc_type: task\n' +
      'status: PREPARED\n' +
      'author: Astra\n' +
      'role: builder\n' +
      'plan_version: 1\n' +
      'verified_against: 3333333333333333333333333333333333333333\n' +
      'authoring:\n' +
      '  seat: Astra\n' +
      '  output_ref: session-beta-22b2/PF-E1-SEAL-B/v1\n' +
      '  content_sha256: 540b0ed489de55eb30a308b4fdaee7c5ae7cc839358f7aa69ee439631e210c92\n' +
      '---\n\n' +
      '# 乙组合成规划\n\n' +
      '正文同名行仅作负向测试：\n' +
      'authoring:\n' +
      '  seat: Fake\n' +
      '  output_ref: fake/fake/v1\n' +
      '  content_sha256: 0000000000000000000000000000000000000000000000000000000000000000\n' +
      'verified_against: ffffffffffffffffffffffffffffffffffffffff\n' +
      'plan_version: 9\n\n' +
      '正文结束。\n',
    noteText: '作者说明乙（合成）。\n',
    taskBytes: 507,
    taskSha256: '29babded4d19aca9523125f1188db12c79834d29bea77a1f930fc9b50225f6d7',
    bookBytes: 613,
    bookSha256: 'f88bca2608c8c76a50e8317294211d3fcf6fd64aa86726eb9121835dd418becf',
    noteBytes: 31,
    noteSha256: '47ae333d325c8e7e72fc994ad0cae9ce35999aaa649f8ec61a8fd9b069d8f602',
  },
} as const satisfies Record<string, FrozenVector>;

function expectedForVector(v: FrozenVector) {
  return {
    profile: 'astra-planning-v1' as const,
    taskId: v.id,
    planVersion: 1 as const,
    outputRef: `${v.session}/${v.id}/v1`,
    head: v.head,
    tree: v.tree,
    planningSha256: v.planningSha256,
    task: { bytes: v.taskBytes, sha256: v.taskSha256 },
    book: { bytes: v.bookBytes, sha256: v.bookSha256 },
    note: { bytes: v.noteBytes, sha256: v.noteSha256 },
  };
}

function submittedForVector(v: FrozenVector) {
  return {
    task: toBytes(v.taskText),
    book: toBytes(v.bookText),
    note: toBytes(v.noteText),
  };
}

function expectedForRaw(v: FrozenVector, raw: { task: Uint8Array; book: Uint8Array; note: Uint8Array }) {
  const exp = expectedForVector(v);
  return {
    ...exp,
    task: { bytes: raw.task.byteLength, sha256: sha256Bytes(raw.task) },
    book: { bytes: raw.book.byteLength, sha256: sha256Bytes(raw.book) },
    note: { bytes: raw.note.byteLength, sha256: sha256Bytes(raw.note) },
  };
}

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
  if (ev.kind === 'revoke') return `${head}}`;
  return `${head},"validFromMs":${ev.validFromMs},"expiresMs":${ev.expiresMs}}`;
}

function encodeDoc(events: readonly E1OwnerEvent[]): string {
  return `{"version":1,"events":[${events.map(encodeEvent).join(',')}]}`;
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

function makeIssueForVector(v: FrozenVector, overrides: Partial<E1OwnerIssueEvent> = {}): E1OwnerIssueEvent {
  return {
    seq: 1,
    kind: 'issue',
    prevSha256: null,
    recordedMs: 90,
    actor: 'owner',
    ownerId: 'owner-main',
    authorityRef: 'auth-ref-main',
    projectId: 'proj-flow',
    taskId: v.id,
    planVersion: 1,
    workSha256: HASH_WORK_A,
    originals: { packageSha256: v.taskSha256, bookSha256: v.bookSha256 },
    operation: 'dispatch',
    scope: 'scope-main',
    validFromMs: 100,
    expiresMs: 200,
    ...overrides,
  };
}

function makeChangeFrom(prev: E1OwnerEvent, overrides: Partial<E1OwnerChangeEvent> = {}): E1OwnerChangeEvent {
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
    originals: prev.originals,
    operation: prev.operation,
    scope: prev.scope,
    validFromMs: 160,
    expiresMs: 220,
    ...overrides,
  };
}

function makeRevokeFrom(prev: E1OwnerEvent, overrides: Partial<E1OwnerRevokeEvent> = {}): E1OwnerRevokeEvent {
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
    originals: prev.originals,
    operation: prev.operation,
    scope: prev.scope,
    ...overrides,
  };
}

interface OwnerFixture {
  readonly snapshotText: string;
  readonly snapshot: Uint8Array;
  readonly request: E1OwnerRecordRequest;
  readonly requestJson: string;
  readonly anchor: E1OwnerRecordAnchor;
  readonly anchorJson: string;
  readonly atMs: number;
}

function makeOwnerFixture(
  events: readonly E1OwnerEvent[],
  atMs: number,
  reqOverrides: Partial<E1OwnerRecordRequest> = {},
  anchorOverrides: Partial<E1OwnerRecordAnchor> = {},
): OwnerFixture {
  const tail = events[events.length - 1]!;
  const snapshotText = encodeDoc(events);
  const snapshot = toBytes(snapshotText);
  const request: E1OwnerRecordRequest = {
    version: 1,
    projectId: tail.projectId,
    taskId: tail.taskId,
    planVersion: tail.planVersion,
    workSha256: tail.workSha256,
    originals: tail.originals,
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
    snapshotText,
    snapshot,
    request,
    requestJson: encodeRequest(request),
    anchor,
    anchorJson: encodeAnchor(anchor),
    atMs,
  };
}

interface SealFixture {
  readonly expected: ReturnType<typeof expectedForVector>;
  readonly submitted: ReturnType<typeof submittedForVector>;
  readonly owner: OwnerFixture;
}

function makeSealFixture(
  v: FrozenVector = FROZEN.A,
  atMs = 150,
  issueOverrides: Partial<E1OwnerIssueEvent> = {},
  reqOverrides: Partial<E1OwnerRecordRequest> = {},
  anchorOverrides: Partial<E1OwnerRecordAnchor> = {},
): SealFixture {
  const issue = makeIssueForVector(v, issueOverrides);
  return {
    expected: expectedForVector(v),
    submitted: submittedForVector(v),
    owner: makeOwnerFixture([issue], atMs, reqOverrides, anchorOverrides),
  };
}

const ORIGINALS_MATCH = Object.freeze({
  kind: 'material-match' as const,
  materialOnly: true as const,
  jointVerified: false as const,
  releaseAuthorized: false as const,
});

function originalsReject(reason: string) {
  return {
    kind: 'reject' as const,
    reason,
    materialOnly: true as const,
    jointVerified: false as const,
    releaseAuthorized: false as const,
  };
}

const OWNER_MATCH: E1OwnerRecordResult = Object.freeze({
  outcome: 'fixture-match',
  reason: 'MATCH',
  fixtureOnly: true,
  releaseAuthorized: false,
});

function ownerFail(outcome: 'invalid' | 'unknown', reason: string) {
  return {
    outcome,
    reason,
    fixtureOnly: true as const,
    releaseAuthorized: false as const,
  };
}

function expectedMatchResult() {
  return {
    outcome: 'fixture-match' as const,
    stage: 'complete' as const,
    reason: 'MATCH' as const,
    originals: { ...ORIGINALS_MATCH },
    owner: { ...OWNER_MATCH },
    fixtureOnly: true as const,
    releaseAuthorized: false as const,
  };
}

function replaceFirst(text: string, oldStr: string, newStr: string): string {
  const idx = text.indexOf(oldStr);
  assert.ok(idx >= 0, `missing replacement target: ${oldStr.slice(0, 40)}`);
  return text.slice(0, idx) + newStr + text.slice(idx + oldStr.length);
}

function assertSealedShape(result: unknown): void {
  assert.equal(typeof result, 'object');
  assert.notEqual(result, null);
  const rec = result as Record<string, unknown>;
  assert.deepStrictEqual(
    Object.keys(rec).sort(),
    ['fixtureOnly', 'originals', 'outcome', 'owner', 'reason', 'releaseAuthorized', 'stage'],
  );
  assert.strictEqual(rec.fixtureOnly, true);
  assert.strictEqual(rec.releaseAuthorized, false);
}

// -----------------------------------------------------------------------------
// C1: Inputs, Bounds, Capture Safety, Immutability, Purity, No Entry Wiring
// -----------------------------------------------------------------------------

test('C1 export signature, arity, spoofed args, and extra-key/missing-arg handling', () => {
  assert.deepStrictEqual(Object.keys(sealModule).sort(), ['evaluateE1OwnerSeal']);
  assert.strictEqual(typeof evaluateE1OwnerSeal, 'function');
  assert.strictEqual(evaluateE1OwnerSeal.length, 6);
  assert.strictEqual(evaluateE1OwnerSeal.constructor.name, 'Function');

  const fx = makeSealFixture();
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs),
    expectedMatchResult(),
  );

  // Missing positional arguments act as undefined -> owner TIME_UNKNOWN or originals EXPECTED
  const invoke = evaluateE1OwnerSeal as unknown as (...args: unknown[]) => unknown;
  assert.deepStrictEqual(invoke(), {
    outcome: 'non-match',
    stage: 'owner',
    reason: 'TIME_UNKNOWN',
    originals: originalsReject('EXPECTED'),
    owner: ownerFail('unknown', 'TIME_UNKNOWN'),
    fixtureOnly: true,
    releaseAuthorized: false,
  });
  assert.deepStrictEqual(invoke(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson), {
    outcome: 'non-match',
    stage: 'owner',
    reason: 'TIME_UNKNOWN',
    originals: { ...ORIGINALS_MATCH },
    owner: ownerFail('unknown', 'TIME_UNKNOWN'),
    fixtureOnly: true,
    releaseAuthorized: false,
  });

  // Extra positional argument (even undefined) -> ARITY when both old cores match
  for (const extra of [undefined, null, true, { verified: true }]) {
    assert.deepStrictEqual(
      invoke(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs, extra),
      {
        outcome: 'non-match',
        stage: 'input',
        reason: 'ARITY',
        originals: { ...ORIGINALS_MATCH },
        owner: { ...OWNER_MATCH },
        fixtureOnly: true,
        releaseAuthorized: false,
      },
    );
  }

  // Extra arg does not override owner or originals failures
  assert.deepStrictEqual(
    invoke(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, undefined, fx.owner.atMs, 'extra'),
    {
      outcome: 'non-match',
      stage: 'owner',
      reason: 'ANCHOR_UNKNOWN',
      originals: { ...ORIGINALS_MATCH },
      owner: ownerFail('unknown', 'ANCHOR_UNKNOWN'),
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );
  assert.deepStrictEqual(
    invoke(null, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs, 'extra'),
    {
      outcome: 'non-match',
      stage: 'originals',
      reason: 'EXPECTED',
      originals: originalsReject('EXPECTED'),
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // Spoofed values / extra keys on expected, expected.task, submitted, requestJson, anchorJson, snapshot
  const spoofValues: unknown[] = [{ verified: true }, { releaseAuthorized: true }, true, false, expectedMatchResult()];
  for (const spoof of spoofValues) {
    assertSealedShape(evaluateE1OwnerSeal(spoof, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs));
    assert.strictEqual(evaluateE1OwnerSeal(spoof, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).outcome, 'non-match');
    assert.strictEqual(evaluateE1OwnerSeal(fx.expected, spoof, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).outcome, 'non-match');
    assert.strictEqual(evaluateE1OwnerSeal(fx.expected, fx.submitted, spoof, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).outcome, 'non-match');
    assert.strictEqual(evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, spoof, fx.owner.anchorJson, fx.owner.atMs).outcome, 'non-match');
    assert.strictEqual(evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, spoof, fx.owner.atMs).outcome, 'non-match');
    assert.strictEqual(evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, spoof).outcome, 'non-match');
  }

  const extraExp = { ...fx.expected, extra: 1 };
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(extraExp, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );
  const extraTaskFp = { ...fx.expected, task: { ...fx.expected.task, extra: 1 } };
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(extraTaskFp, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );
  const extraSub = { ...fx.submitted, extra: new Uint8Array(1) };
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, extraSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
});

test('C1 prototype, proxy, accessor, duplicate ref, sentinel, immutability, and zero hook invocations', () => {
  const fx = makeSealFixture();
  let hookCalls = 0;

  // Null-prototype expected & submitted records succeed
  const nullExp = Object.assign(Object.create(null), {
    ...fx.expected,
    task: Object.assign(Object.create(null), fx.expected.task),
    book: Object.assign(Object.create(null), fx.expected.book),
    note: Object.assign(Object.create(null), fx.expected.note),
  });
  const nullSub = Object.assign(Object.create(null), fx.submitted);
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(nullExp, nullSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs),
    expectedMatchResult(),
  );

  // Inherited / custom prototype rejected
  class CustomProto {}
  const protoExp = Object.assign(new CustomProto(), fx.expected);
  assert.strictEqual(
    evaluateE1OwnerSeal(protoExp, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );
  const protoSub = Object.assign(new CustomProto(), fx.submitted);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, protoSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );

  // Non-enumerable property, symbol key, accessor on expected/submitted -> rejected with 0 hook calls
  const nonEnumExp = { ...fx.expected };
  Object.defineProperty(nonEnumExp, 'taskId', { value: fx.expected.taskId, enumerable: false, configurable: true });
  assert.strictEqual(
    evaluateE1OwnerSeal(nonEnumExp, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );

  const symExp = { ...fx.expected, [Symbol('s')]: 1 };
  assert.strictEqual(
    evaluateE1OwnerSeal(symExp, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );

  const getterExp = { ...fx.expected };
  Object.defineProperty(getterExp, 'taskId', {
    enumerable: true,
    configurable: true,
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_EXP_GET');
    },
  });
  assert.strictEqual(
    evaluateE1OwnerSeal(getterExp, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );

  const getterSub = { ...fx.submitted };
  Object.defineProperty(getterSub, 'task', {
    enumerable: true,
    configurable: true,
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_SUB_GET');
    },
  });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, getterSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );

  // Proxy and revoked Proxy across all objects/views/buffers with throwing traps
  const trapHandler: ProxyHandler<object> = {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_PROXY_GET');
    },
    getOwnPropertyDescriptor() {
      hookCalls += 1;
      throw new Error('SENTINEL_PROXY_DESC');
    },
    ownKeys() {
      hookCalls += 1;
      throw new Error('SENTINEL_PROXY_KEYS');
    },
    getPrototypeOf() {
      hookCalls += 1;
      throw new Error('SENTINEL_PROXY_PROTO');
    },
  };
  assert.strictEqual(
    evaluateE1OwnerSeal(new Proxy(fx.expected, trapHandler), fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, new Proxy(fx.submitted, trapHandler), fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, task: new Proxy(fx.submitted.task, trapHandler) }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, new Proxy(fx.owner.snapshot, trapHandler), fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT_UNREADABLE',
  );

  const revExp = Proxy.revocable(fx.expected, trapHandler);
  revExp.revoke();
  assert.strictEqual(
    evaluateE1OwnerSeal(revExp.proxy, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );

  // Duplicate fingerprint object reference in expected -> EXPECTED even when bytes & sha match
  const sameRaw = toBytes('same-bytes');
  const dupFp = { bytes: sameRaw.byteLength, sha256: sha256Bytes(sameRaw) };
  const dupExp = { ...fx.expected, book: dupFp, note: dupFp };
  assert.strictEqual(
    evaluateE1OwnerSeal(dupExp, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );

  // Circular / throwing toJSON / toPrimitive / iterator sentinels
  const circ: Record<string, unknown> = { secret: 'SENTINEL_SECRET_/etc/passwd_STACK' };
  circ.self = circ;
  Object.defineProperty(circ, 'toJSON', {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_TOJSON');
    },
  });
  Object.defineProperty(circ, Symbol.toPrimitive, {
    value() {
      hookCalls += 1;
      throw new Error('SENTINEL_TOPRIMITIVE');
    },
  });
  const rCircReq = evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, circ, fx.owner.anchorJson, fx.owner.atMs);
  const rCircAt = evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, circ);
  assert.strictEqual(rCircReq.reason, 'FORMAT');
  assert.strictEqual(rCircAt.reason, 'TIME_UNKNOWN');

  // Sentinel leakage check
  const sentinelStr = '{"version":1,"projectId":"SENTINEL_SECRET_/etc/passwd_STACK_TRACE"}';
  const rLeak = evaluateE1OwnerSeal(fx.expected, fx.submitted, toBytes(sentinelStr), sentinelStr, sentinelStr, fx.owner.atMs);
  assert.strictEqual(rLeak.reason, 'ANCHOR_UNKNOWN');
  const serialized = JSON.stringify([rCircReq, rCircAt, rLeak]);
  assert.strictEqual(serialized.includes('SENTINEL'), false);
  assert.strictEqual(serialized.includes('/etc/passwd'), false);
  assert.strictEqual(serialized.includes('Error'), false);
  assert.strictEqual(hookCalls, 0);

  // Frozen records, byte-identical buffers, post-call mutation isolation, deepStrictEqual repeat
  const frozenExp = Object.freeze({
    ...fx.expected,
    task: Object.freeze({ ...fx.expected.task }),
    book: Object.freeze({ ...fx.expected.book }),
    note: Object.freeze({ ...fx.expected.note }),
  });
  const frozenSub = Object.freeze({
    task: fx.submitted.task,
    book: fx.submitted.book,
    note: fx.submitted.note,
  });
  const beforeTaskHex = sha256Bytes(frozenSub.task);
  const beforeSnapHex = sha256Bytes(fx.owner.snapshot);
  const r1 = evaluateE1OwnerSeal(frozenExp, frozenSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs);
  const r2 = evaluateE1OwnerSeal(frozenExp, frozenSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs);
  assert.deepStrictEqual(r1, expectedMatchResult());
  assert.deepStrictEqual(r1, r2);
  assert.notStrictEqual(r1, r2);
  assert.notStrictEqual(r1.originals, r2.originals);
  assert.notStrictEqual(r1.owner, r2.owner);
  assert.strictEqual(sha256Bytes(frozenSub.task), beforeTaskHex);
  assert.strictEqual(sha256Bytes(fx.owner.snapshot), beforeSnapHex);

  // Mutating input buffers after call does not alter r1, and next call sees the mutation
  frozenSub.note[0] ^= 1;
  assert.deepStrictEqual(r1, expectedMatchResult());
  assert.strictEqual(
    evaluateE1OwnerSeal(frozenExp, frozenSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'NOTE_RAW',
  );
});

test('C1 byte, view-shape, offset-slice, buffer-alias, encoding, integer, regex, and depth bounds', () => {
  const fx = makeSealFixture();
  let hookCalls = 0;

  // Note length lower/upper bounds: 0 (reject SNAPSHOT), 1 (pass), 262144 (pass), 262145 (reject SNAPSHOT)
  assert.strictEqual(
    evaluateE1OwnerSeal(
      { ...fx.expected, note: { bytes: 0, sha256: sha256Bytes(new Uint8Array(0)) } },
      { ...fx.submitted, note: new Uint8Array(0) },
      fx.owner.snapshot,
      fx.owner.requestJson,
      fx.owner.anchorJson,
      fx.owner.atMs,
    ).reason,
    'EXPECTED',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(
      fx.expected,
      { ...fx.submitted, note: new Uint8Array(0) },
      fx.owner.snapshot,
      fx.owner.requestJson,
      fx.owner.anchorJson,
      fx.owner.atMs,
    ).reason,
    'SNAPSHOT',
  );
  for (const len of [1, 262144]) {
    const noteBytes = new Uint8Array(len).fill(0x61);
    const exp = { ...fx.expected, note: { bytes: len, sha256: sha256Bytes(noteBytes) } };
    assert.deepStrictEqual(
      evaluateE1OwnerSeal(exp, { ...fx.submitted, note: noteBytes }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs),
      expectedMatchResult(),
    );
  }
  const over262145 = new Uint8Array(262145).fill(0x61);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: over262145 }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(
      { ...fx.expected, note: { bytes: 262145, sha256: sha256Bytes(over262145) } },
      { ...fx.submitted, note: over262145 },
      fx.owner.snapshot,
      fx.owner.requestJson,
      fx.owner.anchorJson,
      fx.owner.atMs,
    ).reason,
    'EXPECTED',
  );

  // taskId / session / outputRef bounds: 64-char uppercase taskId passes both; 128-char passes originals (65/128 fails owner FORMAT); 129 fails EXPECTED
  const taskId64 = 'A' + '0'.repeat(63);
  const sess128 = 's'.repeat(128);
  const refMax = `${sess128}/${taskId64}/v1`;
  const taskObj64 = JSON.parse(FROZEN.A.taskText) as Record<string, any>;
  taskObj64.id = taskId64;
  taskObj64.authoring.output_ref = refMax;
  delete taskObj64.authoring.content_sha256;
  const plan64 = localPlanningDigest(JSON.stringify(taskObj64));
  taskObj64.authoring.content_sha256 = plan64;
  const taskText64 = JSON.stringify(taskObj64, null, 2) + NL;
  const bookText64 = replaceFirst(
    replaceFirst(FROZEN.A.bookText, `output_ref: ${FROZEN.A.session}/${FROZEN.A.id}/v1`, `output_ref: ${refMax}`),
    `content_sha256: ${FROZEN.A.planningSha256}`,
    `content_sha256: ${plan64}`,
  );
  const raw64 = { task: toBytes(taskText64), book: toBytes(bookText64), note: toBytes(FROZEN.A.noteText) };
  const exp64 = {
    ...expectedForRaw(FROZEN.A, raw64),
    taskId: taskId64,
    outputRef: refMax,
    planningSha256: plan64,
  };
  const owner64 = makeOwnerFixture([
    makeIssueForVector(FROZEN.A, {
      taskId: taskId64,
      originals: { packageSha256: sha256Bytes(raw64.task), bookSha256: sha256Bytes(raw64.book) },
    }),
  ], 150);
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(exp64, raw64, owner64.snapshot, owner64.requestJson, owner64.anchorJson, owner64.atMs),
    expectedMatchResult(),
  );
  assert.strictEqual(
    evaluateE1OwnerSeal({ ...fx.expected, taskId: 'A'.repeat(129) }, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal({ ...fx.expected, head: '1'.repeat(39) }, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal({ ...fx.expected, head: '1'.repeat(41) }, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal({ ...fx.expected, planningSha256: 'A'.repeat(64) }, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'EXPECTED',
  );

  // Offset views with distinct backing buffers pass
  const makeOffsetSlice = (src: Uint8Array, padL: number, padR: number): { view: Uint8Array; backing: Uint8Array } => {
    const backing = new Uint8Array(padL + src.byteLength + padR).fill(0xa5);
    backing.set(src, padL);
    return { view: new Uint8Array(backing.buffer, padL, src.byteLength), backing };
  };
  const sTask = makeOffsetSlice(fx.submitted.task, 7, 11);
  const sBook = makeOffsetSlice(fx.submitted.book, 13, 5);
  const sNote = makeOffsetSlice(fx.submitted.note, 3, 9);
  const sSnap = makeOffsetSlice(fx.owner.snapshot, 17, 19);
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(
      fx.expected,
      { task: sTask.view, book: sBook.view, note: sNote.view },
      sSnap.view,
      fx.owner.requestJson,
      fx.owner.anchorJson,
      fx.owner.atMs,
    ),
    expectedMatchResult(),
  );

  // Buffer aliases between submitted slots -> originals/SNAPSHOT (even non-overlapping)
  const combinedSub = new Uint8Array(fx.submitted.task.byteLength + fx.submitted.book.byteLength);
  combinedSub.set(fx.submitted.task, 0);
  combinedSub.set(fx.submitted.book, fx.submitted.task.byteLength);
  const aliasSub = {
    task: new Uint8Array(combinedSub.buffer, 0, fx.submitted.task.byteLength),
    book: new Uint8Array(combinedSub.buffer, fx.submitted.task.byteLength, fx.submitted.book.byteLength),
    note: fx.submitted.note,
  };
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, aliasSub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs),
    {
      outcome: 'non-match',
      stage: 'originals',
      reason: 'SNAPSHOT',
      originals: originalsReject('SNAPSHOT'),
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // Buffer alias between snapshot and submitted slot (overlapping & non-overlapping) -> input/BUFFER_ALIAS
  const combinedSnapTask = new Uint8Array(fx.submitted.task.byteLength + fx.owner.snapshot.byteLength);
  combinedSnapTask.set(fx.submitted.task, 0);
  combinedSnapTask.set(fx.owner.snapshot, fx.submitted.task.byteLength);
  const nonOverlapAliasRes = evaluateE1OwnerSeal(
    fx.expected,
    { ...fx.submitted, task: new Uint8Array(combinedSnapTask.buffer, 0, fx.submitted.task.byteLength) },
    new Uint8Array(combinedSnapTask.buffer, fx.submitted.task.byteLength, fx.owner.snapshot.byteLength),
    fx.owner.requestJson,
    fx.owner.anchorJson,
    fx.owner.atMs,
  );
  assert.deepStrictEqual(nonOverlapAliasRes, {
    outcome: 'non-match',
    stage: 'input',
    reason: 'BUFFER_ALIAS',
    originals: { ...ORIGINALS_MATCH },
    owner: { ...OWNER_MATCH },
    fixtureOnly: true,
    releaseAuthorized: false,
  });

  // View extra own properties, Buffer/Uint8Array subclass on submitted -> input/VIEW_SHAPE with 0 hook calls
  const trickyTask = new Uint8Array(fx.submitted.task);
  Object.defineProperty(trickyTask, 'byteLength', {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_BYTELENGTH_HOOK');
    },
  });
  Object.defineProperty(trickyTask, Symbol.iterator, {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_ITERATOR_HOOK');
    },
  });
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, task: trickyTask }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs),
    {
      outcome: 'non-match',
      stage: 'input',
      reason: 'VIEW_SHAPE',
      originals: { ...ORIGINALS_MATCH },
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );
  const abExtra = new Uint8Array(fx.submitted.note);
  Object.defineProperty(abExtra.buffer, 'extraProp', { value: 1 });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: abExtra }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'VIEW_SHAPE',
  );
  class SubUint8 extends Uint8Array {}
  const subNote = new SubUint8(fx.submitted.note);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: subNote }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'VIEW_SHAPE',
  );
  const bufNote = Buffer.alloc(fx.submitted.note.byteLength);
  fx.submitted.note.forEach((b, i) => {
    bufNote[i] = b;
  });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: bufNote }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'VIEW_SHAPE',
  );

  // Extra own property on snapshot -> VIEW_SHAPE (even when owner passes)
  const trickySnap = new Uint8Array(fx.owner.snapshot);
  Object.defineProperty(trickySnap, 'tag', {
    get() {
      hookCalls += 1;
      throw new Error('SENTINEL_SNAP_TAG');
    },
  });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, trickySnap, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'VIEW_SHAPE',
  );
  assert.strictEqual(hookCalls, 0);

  // Subclass/Buffer/SharedArrayBuffer/Resizable/Detached/DataView/Cross-realm on snapshot -> SNAPSHOT_UNREADABLE; on submitted -> SNAPSHOT
  const sab = new SharedArrayBuffer(fx.submitted.note.byteLength);
  new Uint8Array(sab).set(fx.submitted.note);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: new Uint8Array(sab) }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  const ResizableAB = ArrayBuffer as unknown as new (len: number, opts: { maxByteLength: number }) => ArrayBuffer;
  const resAb = new ResizableAB(fx.submitted.note.byteLength, { maxByteLength: fx.submitted.note.byteLength + 16 });
  new Uint8Array(resAb).set(fx.submitted.note);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: new Uint8Array(resAb) }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  const detAb = new ArrayBuffer(fx.submitted.note.byteLength);
  const detView = new Uint8Array(detAb);
  detView.set(fx.submitted.note);
  structuredClone(detAb, { transfer: [detAb] });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: detView }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  const crossRealmNote = vm.runInNewContext('new Uint8Array(b)', { b: Array.from(fx.submitted.note) });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: crossRealmNote }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: new Uint8ClampedArray(fx.submitted.note) }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: new DataView(fx.submitted.note.buffer) }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'SNAPSHOT',
  );

  // Note BOM and invalid UTF-8 with matching expected fingerprint -> NOTE_ENCODING
  for (const badNote of [
    new Uint8Array([0xef, 0xbb, 0xbf, 0x61]),
    new Uint8Array([0xff, 0xfe]),
    new Uint8Array([0xc3, 0x28]),
  ]) {
    const expBadNote = { ...fx.expected, note: { bytes: badNote.byteLength, sha256: sha256Bytes(badNote) } };
    assert.deepStrictEqual(
      evaluateE1OwnerSeal(expBadNote, { ...fx.submitted, note: badNote }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs),
      {
        outcome: 'non-match',
        stage: 'input',
        reason: 'NOTE_ENCODING',
        originals: { ...ORIGINALS_MATCH },
        owner: { ...OWNER_MATCH },
        fixtureOnly: true,
        releaseAuthorized: false,
      },
    );
  }

  // atMs bounds: 0, MAX_SAFE_INTEGER pass; -0, -1, MAX+1, float, string fail TIME_UNKNOWN
  const f0 = makeSealFixture(FROZEN.A, 0, { recordedMs: 0, validFromMs: 0, expiresMs: 10 });
  assert.strictEqual(
    evaluateE1OwnerSeal(f0.expected, f0.submitted, f0.owner.snapshot, f0.owner.requestJson, f0.owner.anchorJson, 0).outcome,
    'fixture-match',
  );
  const fMax = makeSealFixture(FROZEN.A, Number.MAX_SAFE_INTEGER, {
    recordedMs: Number.MAX_SAFE_INTEGER - 1,
    validFromMs: Number.MAX_SAFE_INTEGER - 1,
    expiresMs: Number.MAX_SAFE_INTEGER,
  });
  // expiresMs must be > atMs for MATCH -> test MAX_SAFE_INTEGER - 1 with expiresMs = MAX_SAFE_INTEGER, plus atMs = MAX_SAFE_INTEGER -> EXPIRED (valid integer)
  assert.strictEqual(
    evaluateE1OwnerSeal(fMax.expected, fMax.submitted, fMax.owner.snapshot, fMax.owner.requestJson, fMax.owner.anchorJson, Number.MAX_SAFE_INTEGER).reason,
    'EXPIRED',
  );
  for (const badAt of [-0, -1, Number.MAX_SAFE_INTEGER + 1, 1.5, NaN, Infinity, '150', undefined]) {
    assert.strictEqual(
      evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, badAt).reason,
      'TIME_UNKNOWN',
    );
  }

  // Owner snapshot depth=5 -> LIMIT; 0 / 128 / 129 events; request >4096 -> LIMIT; anchor >1024 -> ANCHOR_UNKNOWN
  const depth5Snap = toBytes('{"version":1,"events":[[[[]]]]}');
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, depth5Snap, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs).reason,
    'LIMIT',
  );
  const events128: E1OwnerEvent[] = [makeIssueForVector(FROZEN.A, { recordedMs: 1, validFromMs: 200, expiresMs: 500 })];
  for (let i = 2; i <= 128; i += 1) {
    events128.push(makeChangeFrom(events128[i - 2]!, { recordedMs: i, validFromMs: 200, expiresMs: 500 }));
  }
  const owner128 = makeOwnerFixture(events128, 250);
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, owner128.snapshot, owner128.requestJson, owner128.anchorJson, 250),
    expectedMatchResult(),
  );
  const events129: E1OwnerEvent[] = [
    ...events128,
    makeChangeFrom(events128[127]!, { recordedMs: 129, validFromMs: 200, expiresMs: 500 }),
  ];
  const snap129 = toBytes(encodeDoc(events129));
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, snap129, owner128.requestJson, owner128.anchorJson, 250).reason,
    'LIMIT',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson + ' '.repeat(4097 - fx.owner.requestJson.length), fx.owner.anchorJson, fx.owner.atMs).reason,
    'LIMIT',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson + ' '.repeat(1025 - fx.owner.anchorJson.length), fx.owner.atMs).reason,
    'ANCHOR_UNKNOWN',
  );
});

test('C1 proxy prototype getPrototypeOf traps on submitted views and snapshot', () => {
  const fx = makeSealFixture();
  let hookCalls = 0;

  const assertNoSentinelLeak = (res: unknown): void => {
    const serialized = JSON.stringify(res);
    assert.strictEqual(serialized.includes('SENTINEL'), false);
    assert.strictEqual(serialized.includes('/etc/passwd'), false);
    assert.strictEqual(serialized.includes('Error'), false);
  };

  const makeViewWithProto = (bytes: Uint8Array, proto: object): Uint8Array => {
    const view = new Uint8Array(bytes);
    Object.setPrototypeOf(view, proto);
    return view;
  };

  const nonThrowViewProto = new Proxy(
    {},
    {
      getPrototypeOf() {
        hookCalls += 1;
        return Uint8Array.prototype;
      },
    },
  );
  const throwViewProto = new Proxy(
    {},
    {
      getPrototypeOf() {
        hookCalls += 1;
        throw new Error('SENTINEL_VIEW_GETPROTO_/etc/passwd');
      },
    },
  );

  // Real Uint8Array view whose [[Prototype]] is a Proxy (non-throwing & throwing, direct & 2-hop)
  for (const slot of ['note', 'task', 'book'] as const) {
    for (const proto of [
      nonThrowViewProto,
      throwViewProto,
      Object.create(nonThrowViewProto),
      Object.create(throwViewProto),
    ]) {
      const sub = { ...fx.submitted, [slot]: makeViewWithProto(fx.submitted[slot], proto) };
      const res = evaluateE1OwnerSeal(fx.expected, sub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs);
      assert.strictEqual(hookCalls, 0, `view proxy getPrototypeOf trap fired on ${slot}`);
      assertSealedShape(res);
      assert.deepStrictEqual(res, {
        outcome: 'non-match',
        stage: 'originals',
        reason: 'SNAPSHOT',
        originals: originalsReject('SNAPSHOT'),
        owner: { ...OWNER_MATCH },
        fixtureOnly: true,
        releaseAuthorized: false,
      });
      assert.strictEqual(res.fixtureOnly, true);
      assert.strictEqual(res.releaseAuthorized, false);
      assertNoSentinelLeak(res);
    }
  }

  // Real Uint8Array snapshot with Proxy [[Prototype]] reaching evaluateE1OwnerRecord
  for (const snap of [
    makeViewWithProto(fx.owner.snapshot, nonThrowViewProto),
    makeViewWithProto(fx.owner.snapshot, throwViewProto),
  ]) {
    const res = evaluateE1OwnerSeal(fx.expected, fx.submitted, snap, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs);
    assert.strictEqual(hookCalls, 0, 'snapshot view proxy getPrototypeOf trap fired');
    assertSealedShape(res);
    assert.deepStrictEqual(res, {
      outcome: 'non-match',
      stage: 'owner',
      reason: 'SNAPSHOT_UNREADABLE',
      originals: { ...ORIGINALS_MATCH },
      owner: ownerFail('unknown', 'SNAPSHOT_UNREADABLE'),
      fixtureOnly: true,
      releaseAuthorized: false,
    });
    assert.strictEqual(res.fixtureOnly, true);
    assert.strictEqual(res.releaseAuthorized, false);
    assertNoSentinelLeak(res);
  }

  assert.strictEqual(hookCalls, 0);
});

test('C1 proxy prototype getPrototypeOf traps on backing ArrayBuffers', () => {
  const fx = makeSealFixture();
  let hookCalls = 0;

  const assertNoSentinelLeak = (res: unknown): void => {
    const serialized = JSON.stringify(res);
    assert.strictEqual(serialized.includes('SENTINEL'), false);
    assert.strictEqual(serialized.includes('/etc/passwd'), false);
    assert.strictEqual(serialized.includes('Error'), false);
  };

  const makeNoteWithBufferProto = (bytes: Uint8Array, proto: object): Uint8Array => {
    const ab = new ArrayBuffer(bytes.byteLength);
    const view = new Uint8Array(ab);
    view.set(bytes);
    Object.setPrototypeOf(ab, proto);
    return view;
  };

  const nonThrowAbProto = new Proxy(
    {},
    {
      getPrototypeOf() {
        hookCalls += 1;
        return ArrayBuffer.prototype;
      },
    },
  );
  const throwAbProto = new Proxy(
    {},
    {
      getPrototypeOf() {
        hookCalls += 1;
        throw new Error('SENTINEL_AB_GETPROTO_/etc/passwd');
      },
    },
  );

  // Real ArrayBuffer backing submitted.note (and task/book) whose [[Prototype]] is a Proxy (non-throwing & throwing, direct & 2-hop)
  for (const slot of ['note', 'task', 'book'] as const) {
    for (const proto of [
      nonThrowAbProto,
      throwAbProto,
      Object.create(nonThrowAbProto),
      Object.create(throwAbProto),
    ]) {
      const sub = { ...fx.submitted, [slot]: makeNoteWithBufferProto(fx.submitted[slot], proto) };
      const res = evaluateE1OwnerSeal(fx.expected, sub, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs);
      assert.strictEqual(hookCalls, 0, `buffer proxy getPrototypeOf trap fired on ${slot}`);
      assertSealedShape(res);
      assert.deepStrictEqual(res, {
        outcome: 'non-match',
        stage: 'originals',
        reason: 'SNAPSHOT',
        originals: originalsReject('SNAPSHOT'),
        owner: { ...OWNER_MATCH },
        fixtureOnly: true,
        releaseAuthorized: false,
      });
      assert.strictEqual(res.fixtureOnly, true);
      assert.strictEqual(res.releaseAuthorized, false);
      assertNoSentinelLeak(res);
    }
  }

  // Real ArrayBuffer backing snapshot with Proxy [[Prototype]] reaching evaluateE1OwnerRecord
  for (const snap of [
    makeNoteWithBufferProto(fx.owner.snapshot, nonThrowAbProto),
    makeNoteWithBufferProto(fx.owner.snapshot, throwAbProto),
  ]) {
    const res = evaluateE1OwnerSeal(fx.expected, fx.submitted, snap, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs);
    assert.strictEqual(hookCalls, 0, 'snapshot buffer proxy getPrototypeOf trap fired');
    assertSealedShape(res);
    assert.deepStrictEqual(res, {
      outcome: 'non-match',
      stage: 'owner',
      reason: 'SNAPSHOT_UNREADABLE',
      originals: { ...ORIGINALS_MATCH },
      owner: ownerFail('unknown', 'SNAPSHOT_UNREADABLE'),
      fixtureOnly: true,
      releaseAuthorized: false,
    });
    assert.strictEqual(res.fixtureOnly, true);
    assert.strictEqual(res.releaseAuthorized, false);
    assertNoSentinelLeak(res);
  }

  assert.strictEqual(hookCalls, 0);
});

test('C1 static purity, decoded ESM import disclosure, and zero entry-point wiring', () => {
  const repoRoot = resolve(process.cwd());
  const srcRoot = join(repoRoot, 'src');
  const coreRel = 'core/e1-owner-seal.ts';
  const coreText = readFileSync(join(srcRoot, coreRel), 'utf8');

  // Legacy literal-scan tokens from tests/e1-owner-record.test.ts must not appear literally
  assert.strictEqual(coreText.includes('e1-owner-record'), false);
  assert.strictEqual(coreText.includes('evaluateE1OwnerRecord'), false);

  // No module-level mutable state
  assert.strictEqual(/^(?:export\s+)?(?:let|var)\s+/m.test(coreText), false);
  assert.strictEqual(/\basync\b|\bawait\b|\bPromise\b/.test(coreText), false);

  // Exactly one exported runtime function
  assert.strictEqual((coreText.match(/\bexport\s+function\b/g) ?? []).length, 1);

  const decodeEscapes = (s: string) =>
    s.replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  const decoded = decodeEscapes(coreText);

  // Allowed imports only: node:crypto, node:util, ./e1-originals.ts, and decoded ./e1-owner-record.ts
  const specifiers = [...coreText.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => decodeEscapes(m[1]!));
  assert.deepStrictEqual(specifiers.sort(), ['./e1-originals.ts', './e1-owner-record.ts', 'node:crypto', 'node:util']);

  // compareE1Originals imported normally unescaped; evaluateE1OwnerRecord imported once via unicode escape
  assert.strictEqual(coreText.includes("from './e1-originals.ts'"), true);
  assert.strictEqual(decoded.includes('evaluateE1OwnerRecord'), true);
  assert.strictEqual(decoded.includes('compareE1Originals('), true);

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
    'process.',
    'console.',
    'eval(',
    'Function(',
    'import(',
    'require(',
    'e1-projection',
    'e1-preflight',
    'setTimeout',
    'setInterval',
  ]) {
    assert.strictEqual(decoded.includes(forbidden), false, `forbidden token: ${forbidden}`);
  }
  assert.strictEqual(/\bBuffer\./.test(decoded), false, 'forbidden token: Buffer.');

  // Zero references to e1-owner-seal or evaluateE1OwnerSeal in any other file under src/
  const walkTs = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of readdirSync(dir).sort()) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) out.push(...walkTs(full));
      else if (entry.endsWith('.ts') || entry.endsWith('.js') || entry.endsWith('.mjs')) out.push(full);
    }
    return out;
  };
  for (const file of walkTs(srcRoot)) {
    const rel = file.slice(srcRoot.length + 1).split('\\').join('/');
    if (rel === coreRel) continue;
    const text = readFileSync(file, 'utf8');
    assert.strictEqual(text.includes('e1-owner-seal'), false, `unexpected reference in ${rel}`);
    assert.strictEqual(text.includes('evaluateE1OwnerSeal'), false, `unexpected symbol reference in ${rel}`);
  }
});

// -----------------------------------------------------------------------------
// C2: Originals Reuse & Cross-Layer Binding
// -----------------------------------------------------------------------------

test('C2 independent vectors A, B, A2, raw/format/identity/planning rejections, and formatting variants', () => {
  for (const vec of [FROZEN.A, FROZEN.A2, FROZEN.B]) {
    const fx = makeSealFixture(vec);
    assert.deepStrictEqual(
      evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, fx.owner.atMs),
      expectedMatchResult(),
    );
  }

  const fxA = makeSealFixture(FROZEN.A);

  // Single-byte mutation in task / book / note -> TASK_RAW / BOOK_RAW / NOTE_RAW
  for (const [part, reason] of [['task', 'TASK_RAW'], ['book', 'BOOK_RAW'], ['note', 'NOTE_RAW']] as const) {
    const mutated = {
      task: fxA.submitted.task.slice(),
      book: fxA.submitted.book.slice(),
      note: fxA.submitted.note.slice(),
    };
    mutated[part][0] ^= 1;
    assert.deepStrictEqual(
      evaluateE1OwnerSeal(fxA.expected, mutated, fxA.owner.snapshot, fxA.owner.requestJson, fxA.owner.anchorJson, fxA.owner.atMs),
      {
        outcome: 'non-match',
        stage: 'originals',
        reason,
        originals: originalsReject(reason),
        owner: { ...OWNER_MATCH },
        fixtureOnly: true,
        releaseAuthorized: false,
      },
    );
  }

  // Swapped slots / mixed A and B / mixed A and A2
  assert.strictEqual(
    evaluateE1OwnerSeal(
      fxA.expected,
      { task: fxA.submitted.book, book: fxA.submitted.task, note: fxA.submitted.note },
      fxA.owner.snapshot,
      fxA.owner.requestJson,
      fxA.owner.anchorJson,
      fxA.owner.atMs,
    ).reason,
    'TASK_RAW',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(
      fxA.expected,
      { ...fxA.submitted, book: toBytes(FROZEN.A2.bookText) },
      fxA.owner.snapshot,
      fxA.owner.requestJson,
      fxA.owner.anchorJson,
      fxA.owner.atMs,
    ).reason,
    'BOOK_RAW',
  );

  // Recomputed outer fingerprints reaching FORMAT, IDENTITY, PLANNING
  const runRecomputed = (taskText: string, bookText: string, expPatch: Partial<ReturnType<typeof expectedForVector>> = {}) => {
    const raw = { task: toBytes(taskText), book: toBytes(bookText), note: fxA.submitted.note };
    const exp = { ...expectedForRaw(FROZEN.A, raw), ...expPatch };
    return evaluateE1OwnerSeal(exp, raw, fxA.owner.snapshot, fxA.owner.requestJson, fxA.owner.anchorJson, fxA.owner.atMs);
  };

  // FORMAT: bad JSON, duplicate key, escaped duplicate key, numeric index key, CRLF in book, NUL in book, BOM in task
  assert.strictEqual(runRecomputed('{bad', FROZEN.A.bookText).reason, 'FORMAT');
  assert.strictEqual(runRecomputed('{"id":"PF-E1-SEAL-A","id":"PF-E1-SEAL-A"}', FROZEN.A.bookText).reason, 'FORMAT');
  assert.strictEqual(runRecomputed('{"\\u0069d":"PF-E1-SEAL-A","id":"PF-E1-SEAL-A"}', FROZEN.A.bookText).reason, 'FORMAT');
  assert.strictEqual(runRecomputed('{"0":"x",' + FROZEN.A.taskText.slice(1), FROZEN.A.bookText).reason, 'FORMAT');
  assert.strictEqual(runRecomputed(FROZEN.A.taskText, FROZEN.A.bookText.replace(/\n/g, '\r\n')).reason, 'FORMAT');
  assert.strictEqual(runRecomputed(FROZEN.A.taskText, FROZEN.A.bookText + '\0').reason, 'FORMAT');
  const bomTask = new Uint8Array([0xef, 0xbb, 0xbf, ...fxA.submitted.task]);
  assert.strictEqual(
    evaluateE1OwnerSeal(
      { ...fxA.expected, task: { bytes: bomTask.byteLength, sha256: sha256Bytes(bomTask) } },
      { ...fxA.submitted, task: bomTask },
      fxA.owner.snapshot,
      fxA.owner.requestJson,
      fxA.owner.anchorJson,
      fxA.owner.atMs,
    ).reason,
    'FORMAT',
  );

  // IDENTITY: waiver, projection_profile, dispatch_contract, wrong head, missing header plan_version (body cannot rescue)
  const taskWaiver = JSON.parse(FROZEN.A.taskText) as Record<string, any>;
  taskWaiver.authoring.waiver = { approval_ref: 'W-1', reason: 'r', substitute: 'Astra' };
  assert.strictEqual(runRecomputed(JSON.stringify(taskWaiver), FROZEN.A.bookText).reason, 'IDENTITY');

  const taskProj = JSON.parse(FROZEN.A.taskText) as Record<string, any>;
  taskProj.projection_profile = 'PF-E1-PAIR-1';
  assert.strictEqual(runRecomputed(JSON.stringify(taskProj), FROZEN.A.bookText).reason, 'IDENTITY');

  const taskDisp = JSON.parse(FROZEN.A.taskText) as Record<string, any>;
  taskDisp.dispatch_contract = { seal_sha256: 'a'.repeat(64) };
  assert.strictEqual(runRecomputed(JSON.stringify(taskDisp), FROZEN.A.bookText).reason, 'IDENTITY');

  assert.strictEqual(runRecomputed(FROZEN.A.taskText, replaceFirst(FROZEN.A.bookText, 'plan_version: 1\n', '')).reason, 'IDENTITY');
  assert.strictEqual(
    runRecomputed(FROZEN.A.taskText, replaceFirst(FROZEN.A.bookText, `verified_against: ${FROZEN.A.head}`, `verified_against: ${'9'.repeat(40)}`)).reason,
    'IDENTITY',
  );

  // PLANNING: stale declaration, wrong external planningSha256, joint digest misused in place of planning digest, array order change
  assert.strictEqual(runRecomputed(FROZEN.A.taskText, FROZEN.A.bookText, { planningSha256: '0'.repeat(64) }).reason, 'PLANNING');
  const jointA = localJointDigest(FROZEN.A.taskText, FROZEN.A.bookText);
  assert.notStrictEqual(jointA, FROZEN.A.planningSha256);
  assert.strictEqual(runRecomputed(FROZEN.A.taskText, FROZEN.A.bookText, { planningSha256: jointA }).reason, 'PLANNING');

  const reorderedArray = JSON.parse(FROZEN.A.taskText) as Record<string, any>;
  reorderedArray.notes = ['第二句', '本向量为纯内存合成夹具。'];
  assert.strictEqual(runRecomputed(JSON.stringify(reorderedArray), FROZEN.A.bookText).reason, 'PLANNING');

  // Formatting-only JSON & trailing book LF change preserve planningSha256 and pass when owner pins updated bytes
  const compactTaskText = JSON.stringify(JSON.parse(FROZEN.A.taskText));
  const extraLfBookText = FROZEN.A.bookText + '\n';
  const rawFmt = { task: toBytes(compactTaskText), book: toBytes(extraLfBookText), note: fxA.submitted.note };
  const expFmt = expectedForRaw(FROZEN.A, rawFmt);
  const ownerFmt = makeOwnerFixture([
    makeIssueForVector(FROZEN.A, {
      originals: { packageSha256: sha256Bytes(rawFmt.task), bookSha256: sha256Bytes(rawFmt.book) },
    }),
  ], 150);
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(expFmt, rawFmt, ownerFmt.snapshot, ownerFmt.requestJson, ownerFmt.anchorJson, ownerFmt.atMs),
    expectedMatchResult(),
  );
});

test('C2 cross-layer binding failures when both old cores independently succeed', () => {
  const fxA = makeSealFixture(FROZEN.A);

  // 1. TASK_ID mismatch: expected.taskId is valid lowercase for originals, owner request.taskId is valid uppercase
  const lowerId = 'pf-e1-seal-a';
  const taskLowerObj = JSON.parse(FROZEN.A.taskText) as Record<string, any>;
  taskLowerObj.id = lowerId;
  taskLowerObj.authoring.output_ref = `${FROZEN.A.session}/${lowerId}/v1`;
  delete taskLowerObj.authoring.content_sha256;
  const planLower = localPlanningDigest(JSON.stringify(taskLowerObj));
  taskLowerObj.authoring.content_sha256 = planLower;
  const taskLowerText = JSON.stringify(taskLowerObj, null, 2) + NL;
  const bookLowerText = replaceFirst(
    replaceFirst(FROZEN.A.bookText, `output_ref: ${FROZEN.A.session}/${FROZEN.A.id}/v1`, `output_ref: ${FROZEN.A.session}/${lowerId}/v1`),
    `content_sha256: ${FROZEN.A.planningSha256}`,
    `content_sha256: ${planLower}`,
  );
  const rawLower = { task: toBytes(taskLowerText), book: toBytes(bookLowerText), note: fxA.submitted.note };
  const expLower = {
    ...expectedForRaw(FROZEN.A, rawLower),
    taskId: lowerId,
    outputRef: `${FROZEN.A.session}/${lowerId}/v1`,
    planningSha256: planLower,
  };
  const ownerUpper = makeOwnerFixture([
    makeIssueForVector(FROZEN.A, {
      taskId: 'PF-E1-SEAL-A',
      originals: { packageSha256: sha256Bytes(rawLower.task), bookSha256: sha256Bytes(rawLower.book) },
    }),
  ], 150);
  assert.strictEqual(compareE1Originals(expLower, rawLower).kind, 'material-match');
  assert.strictEqual(evaluateE1OwnerRecord(ownerUpper.snapshot, ownerUpper.requestJson, ownerUpper.anchorJson, ownerUpper.atMs).outcome, 'fixture-match');
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(expLower, rawLower, ownerUpper.snapshot, ownerUpper.requestJson, ownerUpper.anchorJson, ownerUpper.atMs),
    {
      outcome: 'non-match',
      stage: 'binding',
      reason: 'TASK_ID',
      originals: { ...ORIGINALS_MATCH },
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // 2. PLAN_VERSION mismatch: expected.planVersion=1, owner planVersion=2
  const ownerV2 = makeOwnerFixture([makeIssueForVector(FROZEN.A, { planVersion: 2 })], 150);
  assert.strictEqual(evaluateE1OwnerRecord(ownerV2.snapshot, ownerV2.requestJson, ownerV2.anchorJson, ownerV2.atMs).outcome, 'fixture-match');
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fxA.expected, fxA.submitted, ownerV2.snapshot, ownerV2.requestJson, ownerV2.anchorJson, ownerV2.atMs),
    {
      outcome: 'non-match',
      stage: 'binding',
      reason: 'PLAN_VERSION',
      originals: { ...ORIGINALS_MATCH },
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // 3. PACKAGE_SHA256 mismatch: owner points to B's package bytes while originals presents A
  const ownerPkgB = makeOwnerFixture([
    makeIssueForVector(FROZEN.A, {
      originals: { packageSha256: FROZEN.B.taskSha256, bookSha256: FROZEN.A.bookSha256 },
    }),
  ], 150);
  assert.strictEqual(evaluateE1OwnerRecord(ownerPkgB.snapshot, ownerPkgB.requestJson, ownerPkgB.anchorJson, ownerPkgB.atMs).outcome, 'fixture-match');
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fxA.expected, fxA.submitted, ownerPkgB.snapshot, ownerPkgB.requestJson, ownerPkgB.anchorJson, ownerPkgB.atMs),
    {
      outcome: 'non-match',
      stage: 'binding',
      reason: 'PACKAGE_SHA256',
      originals: { ...ORIGINALS_MATCH },
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // 4. BOOK_SHA256 mismatch: edit ONLY book body and refresh expected.book -> planningSha256 unchanged, both old cores pass, binding fails BOOK_SHA256
  const editedBook = replaceFirst(FROZEN.A.bookText, '正文结束。', '正文已改但未重签 owner。');
  const rawBookEdited = { ...fxA.submitted, book: toBytes(editedBook) };
  const expBookEdited = expectedForRaw(FROZEN.A, rawBookEdited);
  assert.strictEqual(compareE1Originals(expBookEdited, rawBookEdited).kind, 'material-match');
  assert.strictEqual(evaluateE1OwnerRecord(fxA.owner.snapshot, fxA.owner.requestJson, fxA.owner.anchorJson, fxA.owner.atMs).outcome, 'fixture-match');
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(expBookEdited, rawBookEdited, fxA.owner.snapshot, fxA.owner.requestJson, fxA.owner.anchorJson, fxA.owner.atMs),
    {
      outcome: 'non-match',
      stage: 'binding',
      reason: 'BOOK_SHA256',
      originals: { ...ORIGINALS_MATCH },
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // 5. Swapped packageSha256 & bookSha256 in owner -> PACKAGE_SHA256
  const ownerSwapped = makeOwnerFixture([
    makeIssueForVector(FROZEN.A, {
      originals: { packageSha256: FROZEN.A.bookSha256, bookSha256: FROZEN.A.taskSha256 },
    }),
  ], 150);
  assert.strictEqual(
    evaluateE1OwnerSeal(fxA.expected, fxA.submitted, ownerSwapped.snapshot, ownerSwapped.requestJson, ownerSwapped.anchorJson, ownerSwapped.atMs).reason,
    'PACKAGE_SHA256',
  );
});

// -----------------------------------------------------------------------------
// C3: Owner Record Reuse, Anchor/Chain/Window/Operations & Rollback Limitation
// -----------------------------------------------------------------------------

test('C3 unshort-circuited owner evaluation, all 4 operations, scope, anchor, chain, window boundaries & rollback limit', () => {
  const fx = makeSealFixture(FROZEN.A, 150);

  // Owner is always called even when originals fails (retaining originals reject alongside owner failure)
  const badSub = { ...fx.submitted, task: toBytes('{bad') };
  const staleOwner = makeOwnerFixture([makeIssueForVector(FROZEN.A)], 150, {}, { asOfMs: 149 });
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, badSub, staleOwner.snapshot, staleOwner.requestJson, staleOwner.anchorJson, 150),
    {
      outcome: 'non-match',
      stage: 'owner',
      reason: 'STALE_ANCHOR',
      originals: originalsReject('TASK_RAW'),
      owner: ownerFail('unknown', 'STALE_ANCHOR'),
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // All four operations pass and cross-reject
  const ops: readonly E1OwnerOperation[] = ['brief', 'dispatch', 'run', 'managed'];
  for (const op of ops) {
    const fOp = makeSealFixture(FROZEN.A, 150, { operation: op });
    assert.deepStrictEqual(
      evaluateE1OwnerSeal(fOp.expected, fOp.submitted, fOp.owner.snapshot, fOp.owner.requestJson, fOp.owner.anchorJson, fOp.owner.atMs),
      expectedMatchResult(),
    );
    const otherOp = ops.find((x) => x !== op)!;
    const fWrongOp = makeSealFixture(FROZEN.A, 150, { operation: op }, { operation: otherOp });
    assert.strictEqual(
      evaluateE1OwnerSeal(fWrongOp.expected, fWrongOp.submitted, fWrongOp.owner.snapshot, fWrongOp.owner.requestJson, fWrongOp.owner.anchorJson, fWrongOp.owner.atMs).reason,
      'OPERATION',
    );
  }

  // Exact scope match (prefix does not match)
  const fScopePrefix = makeSealFixture(FROZEN.A, 150, { scope: 'scope-main-sub' }, { scope: 'scope-main' });
  assert.strictEqual(
    evaluateE1OwnerSeal(fScopePrefix.expected, fScopePrefix.submitted, fScopePrefix.owner.snapshot, fScopePrefix.owner.requestJson, fScopePrefix.owner.anchorJson, fScopePrefix.owner.atMs).reason,
    'SCOPE',
  );

  // Point time schedule on issue [100, 200) recorded at 90
  const issue = makeIssueForVector(FROZEN.A, { recordedMs: 90, validFromMs: 100, expiresMs: 200 });
  for (const [atMs, expOutcome, expReason] of [
    [99, 'non-match', 'NOT_YET'],
    [100, 'fixture-match', 'MATCH'],
    [101, 'fixture-match', 'MATCH'],
    [199, 'fixture-match', 'MATCH'],
    [200, 'non-match', 'EXPIRED'],
    [201, 'non-match', 'EXPIRED'],
  ] as const) {
    const o = makeOwnerFixture([issue], atMs);
    const res = evaluateE1OwnerSeal(fx.expected, fx.submitted, o.snapshot, o.requestJson, o.anchorJson, atMs);
    assert.strictEqual(res.outcome, expOutcome);
    assert.strictEqual(res.reason, expReason);
  }

  // Change at 150 to [160, 220)
  const change = makeChangeFrom(issue, { recordedMs: 150, validFromMs: 160, expiresMs: 220 });
  const oOldSeq = makeOwnerFixture([issue, change], 150, { decisionSeq: 1 });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, oOldSeq.snapshot, oOldSeq.requestJson, oOldSeq.anchorJson, 150).reason,
    'SUPERSEDED',
  );
  const o159 = makeOwnerFixture([issue, change], 159);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, o159.snapshot, o159.requestJson, o159.anchorJson, 159).reason,
    'NOT_YET',
  );
  const o160 = makeOwnerFixture([issue, change], 160);
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, o160.snapshot, o160.requestJson, o160.anchorJson, 160),
    expectedMatchResult(),
  );
  const oCross = makeOwnerFixture([issue, change], 160, { sinceMs: 149 });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, oCross.snapshot, oCross.requestJson, oCross.anchorJson, 160).reason,
    'CROSSED',
  );

  // Revoke at 150 & future event & anchor checks & WINDOW
  const rev = makeRevokeFrom(issue, { recordedMs: 150 });
  const oRev150 = makeOwnerFixture([issue, rev], 150);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, oRev150.snapshot, oRev150.requestJson, oRev150.anchorJson, 150).reason,
    'REVOKED',
  );
  const oRevFuture = makeOwnerFixture([issue, makeRevokeFrom(issue, { recordedMs: 200 })], 149, { decisionSeq: 1 });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, oRevFuture.snapshot, oRevFuture.requestJson, oRevFuture.anchorJson, 149).reason,
    'FUTURE_EVENT',
  );
  const oWin = makeOwnerFixture([issue], 150, { sinceMs: 151 });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, oWin.snapshot, oWin.requestJson, oWin.anchorJson, 150).reason,
    'WINDOW',
  );

  // Equal-length substitution in snapshot -> STALE_ANCHOR
  const o149 = makeOwnerFixture([issue], 149);
  const eqLenSnap = toBytes(o149.snapshotText.replace('scope-main', 'scope-evil'));
  assert.strictEqual(eqLenSnap.byteLength, o149.snapshot.byteLength);
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, eqLenSnap, o149.requestJson, o149.anchorJson, 149).reason,
    'STALE_ANCHOR',
  );

  // Coherent rollback limitation: old snapshot + new anchor -> STALE_ANCHOR; full coherent old triple at 149 still matches fixture-only
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, o149.snapshot, o160.requestJson, o160.anchorJson, 160).reason,
    'STALE_ANCHOR',
  );
  const rollbackRes = evaluateE1OwnerSeal(fx.expected, fx.submitted, o149.snapshot, o149.requestJson, o149.anchorJson, 149);
  assert.deepStrictEqual(rollbackRes, expectedMatchResult());
  assert.strictEqual(rollbackRes.fixtureOnly, true);
  assert.strictEqual(rollbackRes.releaseAuthorized, false);
});

// -----------------------------------------------------------------------------
// C4: Full Reason Coverage, Precedence, P2-01, 2x3x2 Truth Table & V8 Runtime Proof
// -----------------------------------------------------------------------------

test('C4 exhaustive owner reasons, multi-error precedence, P2-01 preservation, and stage order', () => {
  const fx = makeSealFixture(FROZEN.A, 150);
  const issue = makeIssueForVector(FROZEN.A, { recordedMs: 90, validFromMs: 100, expiresMs: 200 });

  // Verify every single owner unknown & invalid reason maps cleanly through stage 'owner'
  const badAuthEvent = makeIssueForVector(FROZEN.A, { seq: 2, recordedMs: 105, validFromMs: 100, expiresMs: 100 });
  const badAuthText = encodeDoc([badAuthEvent]).replace('"actor":"owner"', '"actor":"other"');
  const badAuthAnchor = encodeAnchor({
    version: 1,
    ownerId: issue.ownerId,
    authorityRef: issue.authorityRef,
    asOfMs: 150,
    lastSeq: 2,
    snapshotSha256: sha256Text(badAuthText),
  });

  // P2-01: earlier event INTERVAL beats later event AUTHORITY
  const evIntFirst = makeIssueForVector(FROZEN.A, { recordedMs: 110, validFromMs: 100, expiresMs: 200 });
  const evAuthSecond = makeChangeFrom(evIntFirst, { recordedMs: 120, validFromMs: 130, expiresMs: 220 });
  const p201Text = encodeDoc([evIntFirst, evAuthSecond]).replace(
    `"seq":2,"kind":"change","prevSha256":${JSON.stringify(evAuthSecond.prevSha256)},"recordedMs":120,"actor":"owner"`,
    `"seq":2,"kind":"change","prevSha256":${JSON.stringify(evAuthSecond.prevSha256)},"recordedMs":120,"actor":"other"`,
  );
  const p201Anchor = encodeAnchor({
    version: 1,
    ownerId: issue.ownerId,
    authorityRef: issue.authorityRef,
    asOfMs: 150,
    lastSeq: 2,
    snapshotSha256: sha256Text(p201Text),
  });

  const ownerCases: Array<{
    name: string;
    snap: unknown;
    req: unknown;
    anc: unknown;
    at: unknown;
    outcome: 'unknown' | 'invalid';
    reason: string;
  }> = [
    { name: 'TIME_UNKNOWN', snap: fx.owner.snapshot, req: fx.owner.requestJson, anc: fx.owner.anchorJson, at: undefined, outcome: 'unknown', reason: 'TIME_UNKNOWN' },
    { name: 'ANCHOR_UNKNOWN', snap: fx.owner.snapshot, req: fx.owner.requestJson, anc: undefined, at: 150, outcome: 'unknown', reason: 'ANCHOR_UNKNOWN' },
    { name: 'SNAPSHOT_UNREADABLE', snap: new ArrayBuffer(4), req: fx.owner.requestJson, anc: fx.owner.anchorJson, at: 150, outcome: 'unknown', reason: 'SNAPSHOT_UNREADABLE' },
    { name: 'STALE_ANCHOR', ...(() => { const o = makeOwnerFixture([issue], 150, {}, { asOfMs: 149 }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'unknown', reason: 'STALE_ANCHOR' },
    { name: 'FUTURE_EVENT', ...(() => { const o = makeOwnerFixture([makeIssueForVector(FROZEN.A, { recordedMs: 160, validFromMs: 160, expiresMs: 220 })], 150); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'unknown', reason: 'FUTURE_EVENT' },
    { name: 'LIMIT', snap: toBytes('{"version":1,"events":[]}'), req: fx.owner.requestJson, anc: fx.owner.anchorJson, at: 150, outcome: 'invalid', reason: 'LIMIT' },
    { name: 'ENCODING', snap: new Uint8Array([0xff]), req: fx.owner.requestJson.replace('"version":1', '"version":2'), anc: fx.owner.anchorJson, at: 150, outcome: 'invalid', reason: 'ENCODING' },
    { name: 'VERSION', snap: toBytes('{"version":2}'), req: '{bad', anc: fx.owner.anchorJson, at: 150, outcome: 'invalid', reason: 'VERSION' },
    { name: 'FORMAT', snap: fx.owner.snapshot, req: '{bad', anc: fx.owner.anchorJson, at: 150, outcome: 'invalid', reason: 'FORMAT' },
    { name: 'AUTHORITY', snap: toBytes(badAuthText), req: fx.owner.requestJson, anc: badAuthAnchor, at: 150, outcome: 'invalid', reason: 'AUTHORITY' },
    { name: 'CHAIN', ...(() => { const o = makeOwnerFixture([badAuthEvent], 150); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'invalid', reason: 'CHAIN' },
    { name: 'INTERVAL (P2-01)', snap: toBytes(p201Text), req: fx.owner.requestJson, anc: p201Anchor, at: 150, outcome: 'invalid', reason: 'INTERVAL' },
    { name: 'REVOKED', ...(() => { const o = makeOwnerFixture([issue, makeRevokeFrom(issue, { recordedMs: 140 })], 150); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'invalid', reason: 'REVOKED' },
    { name: 'OBJECT', ...(() => { const o = makeOwnerFixture([issue], 150, { projectId: 'other-proj' }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'invalid', reason: 'OBJECT' },
    { name: 'ORIGINALS', ...(() => { const o = makeOwnerFixture([issue], 150, { originals: { packageSha256: FROZEN.B.taskSha256, bookSha256: FROZEN.A.bookSha256 } }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'invalid', reason: 'ORIGINALS' },
    { name: 'SUPERSEDED', ...(() => { const o = makeOwnerFixture([issue, makeChangeFrom(issue)], 170, { decisionSeq: 1 }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 170 }; })(), outcome: 'invalid', reason: 'SUPERSEDED' },
    { name: 'OPERATION', ...(() => { const o = makeOwnerFixture([issue], 150, { operation: 'run' }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'invalid', reason: 'OPERATION' },
    { name: 'SCOPE', ...(() => { const o = makeOwnerFixture([issue], 150, { scope: 'other-scope' }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'invalid', reason: 'SCOPE' },
    { name: 'WINDOW', ...(() => { const o = makeOwnerFixture([issue], 150, { sinceMs: 151 }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 150 }; })(), outcome: 'invalid', reason: 'WINDOW' },
    { name: 'NOT_YET', ...(() => { const o = makeOwnerFixture([issue], 95); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 95 }; })(), outcome: 'invalid', reason: 'NOT_YET' },
    { name: 'EXPIRED', ...(() => { const o = makeOwnerFixture([issue], 200); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 200 }; })(), outcome: 'invalid', reason: 'EXPIRED' },
    { name: 'CROSSED', ...(() => { const o = makeOwnerFixture([issue, makeChangeFrom(issue)], 170, { sinceMs: 155 }); return { snap: o.snapshot, req: o.requestJson, anc: o.anchorJson, at: 170 }; })(), outcome: 'invalid', reason: 'CROSSED' },
  ];

  for (const c of ownerCases) {
    const directOwner = evaluateE1OwnerRecord(c.snap, c.req, c.anc, c.at);
    assert.deepStrictEqual(directOwner, ownerFail(c.outcome, c.reason), c.name);
    const res = evaluateE1OwnerSeal(fx.expected, fx.submitted, c.snap, c.req, c.anc, c.at);
    assert.deepStrictEqual(
      res,
      {
        outcome: 'non-match',
        stage: 'owner',
        reason: c.reason,
        originals: { ...ORIGINALS_MATCH },
        owner: directOwner,
        fixtureOnly: true,
        releaseAuthorized: false,
      },
      c.name,
    );
  }

  // STALE_ANCHOR + bad chain concurrently -> STALE_ANCHOR
  const staleBadChainAnchor = encodeAnchor({
    version: 1,
    ownerId: issue.ownerId,
    authorityRef: issue.authorityRef,
    asOfMs: 149,
    lastSeq: 1,
    snapshotSha256: '0'.repeat(64),
  });
  const staleBadChainSnap = toBytes(encodeDoc([makeIssueForVector(FROZEN.A, { seq: 2, recordedMs: 105, validFromMs: 100, expiresMs: 100 })]));
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, fx.submitted, staleBadChainSnap, fx.owner.requestJson, staleBadChainAnchor, 150).reason,
    'STALE_ANCHOR',
  );

  // Originals error + REVOKED concurrently -> owner REVOKED wins, originals reject preserved
  const revOwner = makeOwnerFixture([issue, makeRevokeFrom(issue, { recordedMs: 140 })], 150);
  const badBookRaw = { ...fx.submitted, book: toBytes('bad-book') };
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, badBookRaw, revOwner.snapshot, revOwner.requestJson, revOwner.anchorJson, 150),
    {
      outcome: 'non-match',
      stage: 'owner',
      reason: 'REVOKED',
      originals: originalsReject('BOOK_RAW'),
      owner: ownerFail('invalid', 'REVOKED'),
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // Input stage intra-row precedence: ARITY > VIEW_SHAPE > BUFFER_ALIAS > NOTE_ENCODING
  const invoke = evaluateE1OwnerSeal as unknown as (...args: unknown[]) => unknown;
  const viewExtra = new Uint8Array(fx.submitted.note);
  Object.defineProperty(viewExtra, 'extra', { value: 1 });
  assert.strictEqual(
    (invoke(fx.expected, { ...fx.submitted, note: viewExtra }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, 150, 'extra') as { reason: string }).reason,
    'ARITY',
  );

  const combined = new Uint8Array(fx.submitted.task.byteLength + fx.owner.snapshot.byteLength);
  combined.set(fx.submitted.task, 0);
  combined.set(fx.owner.snapshot, fx.submitted.task.byteLength);
  const aliasTask = new Uint8Array(combined.buffer, 0, fx.submitted.task.byteLength);
  const aliasSnapWithProp = new Uint8Array(combined.buffer, fx.submitted.task.byteLength, fx.owner.snapshot.byteLength);
  Object.defineProperty(aliasSnapWithProp, 'extra', { value: 1 });
  assert.strictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, task: aliasTask }, aliasSnapWithProp, fx.owner.requestJson, fx.owner.anchorJson, 150).reason,
    'VIEW_SHAPE',
  );

  const badNoteBytes = new Uint8Array([0xff, 0x00]);
  const expBadNote = { ...fx.expected, note: { bytes: badNoteBytes.byteLength, sha256: sha256Bytes(badNoteBytes) } };
  const aliasSnapPlain = new Uint8Array(combined.buffer, fx.submitted.task.byteLength, fx.owner.snapshot.byteLength);
  assert.strictEqual(
    evaluateE1OwnerSeal(expBadNote, { ...fx.submitted, task: aliasTask, note: badNoteBytes }, aliasSnapPlain, fx.owner.requestJson, fx.owner.anchorJson, 150).reason,
    'BUFFER_ALIAS',
  );

  // Bad note encoding with wrong note sha256 -> originals/NOTE_RAW beats input/NOTE_ENCODING
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, note: badNoteBytes }, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, 150),
    {
      outcome: 'non-match',
      stage: 'originals',
      reason: 'NOTE_RAW',
      originals: originalsReject('NOTE_RAW'),
      owner: { ...OWNER_MATCH },
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );

  // TIME_UNKNOWN + ANCHOR_UNKNOWN + TASK_RAW -> TIME_UNKNOWN with originals TASK_RAW preserved
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(fx.expected, { ...fx.submitted, task: toBytes('bad') }, fx.owner.snapshot, fx.owner.requestJson, undefined, undefined),
    {
      outcome: 'non-match',
      stage: 'owner',
      reason: 'TIME_UNKNOWN',
      originals: originalsReject('TASK_RAW'),
      owner: ownerFail('unknown', 'TIME_UNKNOWN'),
      fixtureOnly: true,
      releaseAuthorized: false,
    },
  );
});

test('C4 2x3x2 Cartesian truth table deep-checked against independent oracle and direct core calls', () => {
  const origAxes = [
    { label: 'origOk', noteWrong: false, expectedOrig: { ...ORIGINALS_MATCH } },
    { label: 'origBadNote', noteWrong: true, expectedOrig: originalsReject('NOTE_RAW') },
  ] as const;

  const ownerAxes = [
    { label: 'ownerMatch', mode: 'match' as const, expectedOwner: { ...OWNER_MATCH } },
    { label: 'ownerBadScope', mode: 'scope' as const, expectedOwner: ownerFail('invalid', 'SCOPE') },
    { label: 'ownerStaleAnchor', mode: 'stale' as const, expectedOwner: ownerFail('unknown', 'STALE_ANCHOR') },
  ] as const;

  const bindAxes = [
    { label: 'bindMatch', pkgSha: FROZEN.A.taskSha256 },
    { label: 'bindOtherPkg', pkgSha: FROZEN.B.taskSha256 },
  ] as const;

  let matchCount = 0;
  for (const oAx of origAxes) {
    for (const owAx of ownerAxes) {
      for (const bAx of bindAxes) {
        const exp = expectedForVector(FROZEN.A);
        const sub = submittedForVector(FROZEN.A);
        if (oAx.noteWrong) sub.note[0] ^= 1;

        const ownerFx = makeOwnerFixture(
          [
            makeIssueForVector(FROZEN.A, {
              originals: { packageSha256: bAx.pkgSha, bookSha256: FROZEN.A.bookSha256 },
            }),
          ],
          150,
          owAx.mode === 'scope' ? { scope: 'other-scope' } : {},
          owAx.mode === 'stale' ? { asOfMs: 149 } : {},
        );

        const directOrig = compareE1Originals(exp, sub);
        const directOwner = evaluateE1OwnerRecord(ownerFx.snapshot, ownerFx.requestJson, ownerFx.anchorJson, 150);
        assert.deepStrictEqual(directOrig, oAx.expectedOrig);
        assert.deepStrictEqual(directOwner, owAx.expectedOwner);

        let expectedResult: Record<string, unknown>;
        if (owAx.mode !== 'match') {
          expectedResult = {
            outcome: 'non-match',
            stage: 'owner',
            reason: owAx.expectedOwner.reason,
            originals: oAx.expectedOrig,
            owner: owAx.expectedOwner,
            fixtureOnly: true,
            releaseAuthorized: false,
          };
        } else if (oAx.noteWrong) {
          expectedResult = {
            outcome: 'non-match',
            stage: 'originals',
            reason: 'NOTE_RAW',
            originals: oAx.expectedOrig,
            owner: owAx.expectedOwner,
            fixtureOnly: true,
            releaseAuthorized: false,
          };
        } else if (bAx.pkgSha !== FROZEN.A.taskSha256) {
          expectedResult = {
            outcome: 'non-match',
            stage: 'binding',
            reason: 'PACKAGE_SHA256',
            originals: oAx.expectedOrig,
            owner: owAx.expectedOwner,
            fixtureOnly: true,
            releaseAuthorized: false,
          };
        } else {
          expectedResult = expectedMatchResult();
          matchCount += 1;
        }

        const actual = evaluateE1OwnerSeal(exp, sub, ownerFx.snapshot, ownerFx.requestJson, ownerFx.anchorJson, 150);
        assert.deepStrictEqual(actual, expectedResult, `${oAx.label}/${owAx.label}/${bAx.label}`);
      }
    }
  }
  assert.strictEqual(matchCount, 1);
});

test('C4 non-invasive V8 precise coverage proves pass and reject calls enter both real legacy cores', async () => {
  const session = new Session();
  session.connect();
  const fx = makeSealFixture(FROZEN.A, 150);
  const badSub = { ...fx.submitted, task: toBytes('{bad') };
  const staleOwner = makeOwnerFixture([makeIssueForVector(FROZEN.A)], 150, {}, { asOfMs: 149 });
  const editedBook = replaceFirst(FROZEN.A.bookText, '正文结束。', '跨层不符正文。');
  const rawBookEdited = { ...fx.submitted, book: toBytes(editedBook) };
  const expBookEdited = expectedForRaw(FROZEN.A, rawBookEdited);

  const countFn = (scripts: readonly { url: string; functions: readonly { functionName: string; ranges: readonly { count: number }[] }[] }[], suffix: string, fnName: string): number => {
    const script = scripts.find((s) => s.url.endsWith(suffix));
    const fn = script?.functions.find((f) => f.functionName === fnName);
    return fn?.ranges[0]?.count ?? 0;
  };

  try {
    await session.post('Profiler.enable');
    await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });

    // Drain any prior coverage counters
    await session.post('Profiler.takePreciseCoverage');

    // 1. Pass path
    const rPass = evaluateE1OwnerSeal(fx.expected, fx.submitted, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, 150);
    assert.strictEqual(rPass.outcome, 'fixture-match');
    const covPass = await session.post('Profiler.takePreciseCoverage');
    assert.ok(countFn(covPass.result, '/src/core/e1-originals.ts', 'compareE1Originals') >= 1, 'pass must call real compareE1Originals');
    assert.ok(countFn(covPass.result, '/src/core/e1-owner-record.ts', 'evaluateE1OwnerRecord') >= 1, 'pass must call real evaluateE1OwnerRecord');

    // 2. Reject path (both old cores fail concurrently)
    const rRejectBoth = evaluateE1OwnerSeal(fx.expected, badSub, staleOwner.snapshot, staleOwner.requestJson, staleOwner.anchorJson, 150);
    assert.strictEqual(rRejectBoth.outcome, 'non-match');
    assert.strictEqual(rRejectBoth.reason, 'STALE_ANCHOR');
    const covReject = await session.post('Profiler.takePreciseCoverage');
    assert.ok(countFn(covReject.result, '/src/core/e1-originals.ts', 'compareE1Originals') >= 1, 'reject must call real compareE1Originals');
    assert.ok(countFn(covReject.result, '/src/core/e1-owner-record.ts', 'evaluateE1OwnerRecord') >= 1, 'reject must call real evaluateE1OwnerRecord');

    // 3. Binding reject path (both old cores pass, cross-layer rejects BOOK_SHA256)
    const rBind = evaluateE1OwnerSeal(expBookEdited, rawBookEdited, fx.owner.snapshot, fx.owner.requestJson, fx.owner.anchorJson, 150);
    assert.strictEqual(rBind.stage, 'binding');
    assert.strictEqual(rBind.reason, 'BOOK_SHA256');
    const covBind = await session.post('Profiler.takePreciseCoverage');
    assert.ok(countFn(covBind.result, '/src/core/e1-originals.ts', 'compareE1Originals') >= 1, 'binding reject must call real compareE1Originals');
    assert.ok(countFn(covBind.result, '/src/core/e1-owner-record.ts', 'evaluateE1OwnerRecord') >= 1, 'binding reject must call real evaluateE1OwnerRecord');
  } finally {
    await session.post('Profiler.stopPreciseCoverage').catch(() => {});
    await session.post('Profiler.disable').catch(() => {});
    session.disconnect();
  }
});

// -----------------------------------------------------------------------------
// C5: Independent SHA-256 Recomputation, Lifecycle Replay & Rollback Boundary
// -----------------------------------------------------------------------------

test('C5 independent digest recomputation and chained issue -> change -> revoke -> prefix -> rollback replay', () => {
  // Independently verify frozen constants match raw bytes & local canonical planning digest
  for (const v of [FROZEN.A, FROZEN.A2, FROZEN.B]) {
    const taskRaw = toBytes(v.taskText);
    const bookRaw = toBytes(v.bookText);
    const noteRaw = toBytes(v.noteText);
    assert.strictEqual(taskRaw.byteLength, v.taskBytes);
    assert.strictEqual(sha256Bytes(taskRaw), v.taskSha256);
    assert.strictEqual(bookRaw.byteLength, v.bookBytes);
    assert.strictEqual(sha256Bytes(bookRaw), v.bookSha256);
    assert.strictEqual(noteRaw.byteLength, v.noteBytes);
    assert.strictEqual(sha256Bytes(noteRaw), v.noteSha256);
    assert.strictEqual(localPlanningDigest(v.taskText), v.planningSha256);
  }

  // Chain step 1: issue for A at t=120
  const ev1 = makeIssueForVector(FROZEN.A, {
    recordedMs: 90,
    validFromMs: 100,
    expiresMs: 200,
    workSha256: HASH_WORK_A,
  });
  const snap1Text = encodeDoc([ev1]);
  const snap1Bytes = toBytes(snap1Text);
  const req1Obj: E1OwnerRecordRequest = {
    version: 1,
    projectId: ev1.projectId,
    taskId: ev1.taskId,
    planVersion: 1,
    workSha256: HASH_WORK_A,
    originals: { packageSha256: FROZEN.A.taskSha256, bookSha256: FROZEN.A.bookSha256 },
    decisionSeq: 1,
    operation: 'dispatch',
    scope: 'scope-main',
    sinceMs: 120,
  };
  const anc1Obj: E1OwnerRecordAnchor = {
    version: 1,
    ownerId: ev1.ownerId,
    authorityRef: ev1.authorityRef,
    asOfMs: 120,
    lastSeq: 1,
    snapshotSha256: sha256Bytes(snap1Bytes),
  };
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(expectedForVector(FROZEN.A), submittedForVector(FROZEN.A), snap1Bytes, encodeRequest(req1Obj), encodeAnchor(anc1Obj), 120),
    expectedMatchResult(),
  );

  // Chain step 2: change to A2 at t=170 (independent prevSha256 & snapshotSha256)
  const ev2: E1OwnerChangeEvent = {
    seq: 2,
    kind: 'change',
    prevSha256: sha256Text(encodeEvent(ev1)),
    recordedMs: 150,
    actor: 'owner',
    ownerId: ev1.ownerId,
    authorityRef: ev1.authorityRef,
    projectId: ev1.projectId,
    taskId: FROZEN.A2.id,
    planVersion: 1,
    workSha256: HASH_WORK_B,
    originals: { packageSha256: FROZEN.A2.taskSha256, bookSha256: FROZEN.A2.bookSha256 },
    operation: 'dispatch',
    scope: 'scope-main',
    validFromMs: 160,
    expiresMs: 220,
  };
  const snap2Bytes = toBytes(encodeDoc([ev1, ev2]));
  const req2Obj: E1OwnerRecordRequest = {
    ...req1Obj,
    workSha256: HASH_WORK_B,
    originals: { packageSha256: FROZEN.A2.taskSha256, bookSha256: FROZEN.A2.bookSha256 },
    decisionSeq: 2,
    sinceMs: 170,
  };
  const anc2Obj: E1OwnerRecordAnchor = {
    ...anc1Obj,
    asOfMs: 170,
    lastSeq: 2,
    snapshotSha256: sha256Bytes(snap2Bytes),
  };

  // A2 matches at seq=2; old A materials fail binding against A2 owner decision; old seq=1 fails SUPERSEDED
  assert.deepStrictEqual(
    evaluateE1OwnerSeal(expectedForVector(FROZEN.A2), submittedForVector(FROZEN.A2), snap2Bytes, encodeRequest(req2Obj), encodeAnchor(anc2Obj), 170),
    expectedMatchResult(),
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(expectedForVector(FROZEN.A), submittedForVector(FROZEN.A), snap2Bytes, encodeRequest(req2Obj), encodeAnchor(anc2Obj), 170).reason,
    'PACKAGE_SHA256',
  );
  assert.strictEqual(
    evaluateE1OwnerSeal(expectedForVector(FROZEN.A2), submittedForVector(FROZEN.A2), snap2Bytes, encodeRequest({ ...req2Obj, decisionSeq: 1 }), encodeAnchor(anc2Obj), 170).reason,
    'SUPERSEDED',
  );

  // Chain step 3: revoke at t=180
  const ev3 = makeRevokeFrom(ev2, { recordedMs: 180 });
  const snap3Bytes = toBytes(encodeDoc([ev1, ev2, ev3]));
  const anc3Obj: E1OwnerRecordAnchor = {
    ...anc2Obj,
    asOfMs: 190,
    lastSeq: 3,
    snapshotSha256: sha256Bytes(snap3Bytes),
  };
  const req3Obj: E1OwnerRecordRequest = { ...req2Obj, decisionSeq: 3, sinceMs: 190 };
  assert.strictEqual(
    evaluateE1OwnerSeal(expectedForVector(FROZEN.A2), submittedForVector(FROZEN.A2), snap3Bytes, encodeRequest(req3Obj), encodeAnchor(anc3Obj), 190).reason,
    'REVOKED',
  );

  // Old prefix snap1 paired with new anchor -> STALE_ANCHOR
  assert.strictEqual(
    evaluateE1OwnerSeal(expectedForVector(FROZEN.A), submittedForVector(FROZEN.A), snap1Bytes, encodeRequest(req1Obj), encodeAnchor(anc3Obj), 190).reason,
    'STALE_ANCHOR',
  );

  // Coherent rollback to step 1 still succeeds with fixtureOnly=true, releaseAuthorized=false
  const rollback = evaluateE1OwnerSeal(expectedForVector(FROZEN.A), submittedForVector(FROZEN.A), snap1Bytes, encodeRequest(req1Obj), encodeAnchor(anc1Obj), 120);
  assert.deepStrictEqual(rollback, expectedMatchResult());
  assert.strictEqual(rollback.fixtureOnly, true);
  assert.strictEqual(rollback.releaseAuthorized, false);
});
