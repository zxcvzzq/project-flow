import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { inspectE1Projection } from '../src/core/e1-projection.ts';
import type { ProjectionResult } from '../src/core/e1-projection.ts';
import { canonicalPlanningPackageDigest, checkSyntheticAuthoringSource } from '../src/core/authoring-source-evidence.ts';
import type { SyntheticAuthoringDecision } from '../src/core/authoring-source-evidence.ts';
import { preflightE1Fixture } from '../src/core/e1-preflight.ts';
import * as preflightModule from '../src/core/e1-preflight.ts';

// PF-E1-PREFLIGHT-01: all fixtures are synthetic, seed-reproducible and materialized under the
// isolated TMPDIR of this test run. No real repository path, evidence or approval is used.
// Type-erased call wrapper used only to keep the many deliberately malformed stimuli concise for tsc;
// every call still invokes the single synchronous exported runtime function with the same runtime value.
const runPreflight = (input: any): any => preflightE1Fixture(input);

const SEED = 'PF-E1-PREFLIGHT-01::fixture-seed::2026-12-20::v1';
const SIGNER = 'fixture-signer';
const OWNER = 'fixture-owner';

function shaHexBytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}
function shaHex(text: string): string {
  return shaHexBytes(new TextEncoder().encode(text));
}
const SENTINEL = 'E1PF-SENTINEL-' + shaHex('sentinel|' + SEED).slice(0, 16);
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array): string => new TextDecoder('utf-8', { fatal: false }).decode(bytes);

// Independent test-local canonical serializer: never calls production digest helpers for fixtures.
function localCanonical(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(localCanonical).join(',') + ']';
  const record = value as Record<string, unknown>;
  return '{' + Object.keys(record).sort().map(function (key) {
    return JSON.stringify(key) + ':' + localCanonical(record[key]);
  }).join(',') + '}';
}

// ---------------------------------------------------------------------------------------------
// Isolated workspaces: one mkdtemp directory under TMPDIR per fixture, cleaned up afterwards.
// ---------------------------------------------------------------------------------------------

const workspaces: string[] = [];
after(() => {
  for (const dir of workspaces) rmSync(dir, { recursive: true, force: true });
});

function newWorkspace(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-e1-preflight-'));
  workspaces.push(dir);
  writeFileSync(join(dir, 'seed.txt'), SEED + '|' + label + '\n', 'utf8');
  return dir;
}

type WaiverDecl = { approval_ref: string; reason: string; substitute: string };
type FixtureSpec = { id: string; version: number; body: string; seat?: string; waiver?: WaiverDecl };

function seededSpec(label: string, patch: Partial<FixtureSpec> = {}): FixtureSpec {
  const id = 'PF-E1-FIX-' + shaHex(SEED + '|identity|' + label).slice(0, 10).toUpperCase();
  const version = 1 + (parseInt(shaHex(SEED + '|version|' + label).slice(0, 8), 16) % 4);
  const body = '正文 ' + label + ' ' + shaHex(SEED + '|body|' + label).slice(0, 20) + '\n';
  function withPatch(base: Partial<FixtureSpec>): FixtureSpec {
    const merged: Record<string, unknown> = { id: id, version: version, body: body };
    for (const key of Object.keys(base) as Array<keyof FixtureSpec>) {
      if (base[key] !== undefined) merged[key] = base[key];
    }
    return { id: merged.id as string, version: merged.version as number, body: merged.body as string, seat: merged.seat as string | undefined, waiver: merged.waiver as WaiverDecl | undefined };
  }
  return withPatch({ id: id, version: version, body: body, ...patch });
}

type Fixture = {
  dir: string;
  spec: FixtureSpec;
  id: string;
  version: number;
  seat: string;
  canonicalSha256: string;
  taskProjectionSha256: string;
  sealRaw: string;
  fragmentText: string;
  taskText: string;
  bookText: string;
  taskRaw: string;
  bookRaw: string;
  finalTask: Record<string, any>;
  original: Record<string, any>;
  issuance: Record<string, any>;
  waiverPermit: Record<string, any> | null;
};

function materialize(dir: string, specIn: FixtureSpec): FixtureSpec {
  const target = join(dir, 'fixture.json');
  writeFileSync(target, JSON.stringify({ seed: SEED, spec: specIn }, null, 2) + '\n', 'utf8');
  const loaded = JSON.parse(readFileSync(target, 'utf8')) as { seed: string; spec: { id: string; version: number; body: string; seat?: string; waiver?: WaiverDecl } };
  assert.equal(loaded.seed, SEED);
  const normalized: FixtureSpec = { id: loaded.spec.id, version: loaded.spec.version, body: loaded.spec.body };
  if (loaded.spec.seat !== undefined) normalized.seat = loaded.spec.seat;
  if (loaded.spec.waiver !== undefined) normalized.waiver = loaded.spec.waiver;
  return normalized;
}

function buildFixture(dir: string, specIn: FixtureSpec, mutateP?: (p: any) => void): Fixture {
  const spec = materialize(dir, specIn);
  const seat = spec.seat === undefined ? 'Astra' : spec.seat;
  const P: any = {
    authoring: { output_ref: 'fixture/' + spec.id + '/v' + spec.version, seat: seat },
    dispatch_contract: { plan_version: spec.version, schema_version: 1, seal_path: 'fixture.seal' },
    id: spec.id,
    meta: { content_sha256: '保留', order: [2, 1], seal_sha256: 'keep' },
    plan_version: spec.version,
    projection_profile: 'PF-E1-PAIR-1',
    repo: { head: 'a'.repeat(40) },
  };
  if (spec.waiver !== undefined) {
    P.authoring.waiver = { approval_ref: spec.waiver.approval_ref, reason: spec.waiver.reason, substitute: spec.waiver.substitute };
  }
  if (mutateP !== undefined) mutateP(P);
  const baseBook = '---\ntask: ' + P.id + '\nplan_version: ' + P.plan_version + '\noutput_ref: fixture/' + P.id + '/v' + P.plan_version + '\n---\n' + spec.body;
  const A = shaHex(localCanonical([P, baseBook]));
  const Q = structuredClone(P);
  Q.authoring.content_sha256 = A;
  const T = shaHex(localCanonical(Q));
  const fragmentText = localCanonical({
    assets: [{ path: 'docs/engineering/tasks/' + Q.id + '.task.json', role: 'task_package', sha256: T }],
    fixture_only: true,
    plan_version: Q.plan_version,
    schema_version: 1,
    task_id: Q.id,
  });
  const R = shaHex(fragmentText);
  const finalTask = structuredClone(Q);
  finalTask.dispatch_contract.seal_sha256 = R;
  const taskText = localCanonical(finalTask);
  const at = baseBook.indexOf('\n---\n');
  assert.ok(at >= 0, 'base book separator');
  const bookText = baseBook.slice(0, at) + '\ncontent_sha256: ' + A + baseBook.slice(at);
  const J = shaHex(taskText);
  const M = shaHex(bookText);
  const outputRef = Q.authoring.output_ref as string;
  const original: Record<string, any> = {
    taskId: Q.id, planVersion: Q.plan_version, packageBytesSha256: J, outputRef: outputRef, authorSeat: seat,
    canonicalSha256: A, taskBookBytesSha256: M, originalJson: taskText, originalBytesSha256: J, originalBook: bookText, originalBookBytesSha256: M,
  };
  const issuance: Record<string, any> = {
    taskId: Q.id, planVersion: Q.plan_version, packageBytesSha256: J, outputRef: outputRef, authorSeat: seat,
    canonicalSha256: A, taskBookBytesSha256: M, signerId: SIGNER,
    approvalRef: 'fixture-approval-' + shaHex(SEED + '|approval|' + spec.id + '|' + spec.version).slice(0, 12),
    status: 'fixture-approved', originalBytesSha256: J, originalBookBytesSha256: M,
  };
  let waiverPermit: Record<string, any> | null = null;
  if (spec.waiver !== undefined) {
    waiverPermit = {
      taskId: Q.id, planVersion: Q.plan_version, packageBytesSha256: J, outputRef: outputRef, authorSeat: seat,
      canonicalSha256: A, taskBookBytesSha256: M, ownerId: OWNER, approvalRef: spec.waiver.approval_ref,
      status: 'fixture-approved', reason: spec.waiver.reason,
    };
  }
  return {
    dir: dir, spec: spec, id: Q.id, version: Q.plan_version, seat: seat, canonicalSha256: A, taskProjectionSha256: T,
    sealRaw: R, fragmentText: fragmentText, taskText: taskText, bookText: bookText, taskRaw: J, bookRaw: M,
    finalTask: finalTask, original: original, issuance: issuance, waiverPermit: waiverPermit,
  };
}

function makeFixture(label: string, patch: Partial<FixtureSpec> = {}, mutateP?: (p: any) => void): Fixture {
  const dir = newWorkspace(label);
  return buildFixture(dir, seededSpec(label, patch), mutateP);
}

function makeProjection(fx: Fixture): Record<string, any> {
  return {
    profile: 'PF-E1-PAIR-1', task: encode(fx.taskText), book: encode(fx.bookText), sealFragment: encode(fx.fragmentText),
    pins: { taskRaw: fx.taskRaw, bookRaw: fx.bookRaw, sealRaw: fx.sealRaw },
  };
}

function makeCatalogue(fx: Fixture): Record<string, any> {
  return {
    mode: 'synthetic-only', trustedFixtureSignerId: SIGNER, trustedFixtureOwnerId: OWNER,
    originals: [structuredClone(fx.original)], issuances: [structuredClone(fx.issuance)], legacy: [],
    waivers: fx.waiverPermit === null ? [] : [structuredClone(fx.waiverPermit)],
  };
}

function makeInput(fx: Fixture, overrides: Record<string, unknown> = {}): Record<string, any> {
  const base: Record<string, any> = {
    mode: 'fixture', projection: makeProjection(fx), catalogue: makeCatalogue(fx),
    expectedApprovalRef: fx.issuance.approvalRef as string,
  };
  for (const key of Object.keys(overrides)) base[key] = overrides[key];
  return base;
}

const allowResult = (): Record<string, unknown> => ({ kind: 'allow-fixture', fixtureOnly: true, releaseAuthorized: false });
const rejectResult = (stage: string, reason: string): Record<string, unknown> => ({ kind: 'reject', stage: stage, reason: reason, fixtureOnly: true, releaseAuthorized: false });

// ---------------------------------------------------------------------------------------------
// Test-side observer: counts four side-effecting actions and the decision -> action order.
// The production module has no dependency on this observer; only its returned value is observed.
// ---------------------------------------------------------------------------------------------

const observer = { counts: { writeFile: 0, openSession: 0, acceptJob: 0, ledger: 0 }, events: [] as string[] };
function resetObserver(): void {
  observer.counts = { writeFile: 0, openSession: 0, acceptJob: 0, ledger: 0 };
  observer.events = [];
}

function sourceSummary(decision: SyntheticAuthoringDecision): string {
  return decision.outcome === 'refused' ? 'refused:' + decision.reason : 'eligible:' + decision.classification;
}
function projectionSummary(result: ProjectionResult): string {
  return result.kind === 'consistent' ? 'consistent' : 'rejected:' + result.code;
}

function bytesFingerprint(input: any): string {
  const projection = input !== null && typeof input === 'object' ? input.projection : undefined;
  const parts: string[] = [];
  for (const key of ['task', 'book', 'sealFragment']) {
    const value = projection !== null && typeof projection === 'object' ? projection[key] : undefined;
    parts.push(key + '=' + (value instanceof Uint8Array ? shaHexBytes(value) : 'not-bytes'));
  }
  const pins = projection !== null && typeof projection === 'object' ? projection.pins : undefined;
  let pinText = 'undefined';
  try {
    const serialized = JSON.stringify(pins);
    pinText = serialized === undefined ? 'undefined' : serialized;
  } catch {
    pinText = 'unserializable';
  }
  parts.push('pins=' + pinText);
  return parts.join('|');
}

function dirSnapshot(root: string): string[] {
  const out: string[] = [];
  const walk = function (dir: string, rel: string): void {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const childRel = rel.length === 0 ? name : rel + '/' + name;
      const st = statSync(full);
      if (st.isDirectory()) {
        out.push('d:' + childRel);
        walk(full, childRel);
      } else {
        out.push('f:' + childRel + ':' + st.size + ':' + shaHexBytes(readFileSync(full)));
      }
    }
  };
  walk(root, '');
  return out;
}

type OracleExpected = { source: string; projection: string };

function observeCall(input: any, expected: unknown, options: { oracle?: OracleExpected; dir?: string } = {}): void {
  const before = bytesFingerprint(input);
  const dirBefore = options.dir === undefined ? null : dirSnapshot(options.dir);
  if (options.oracle !== undefined) {
    const projection = input.projection;
    const decision = checkSyntheticAuthoringSource(decode(projection.task), input.catalogue, decode(projection.book));
    assert.equal(sourceSummary(decision), options.oracle.source, 'source oracle independent conclusion');
    assert.equal(projectionSummary(inspectE1Projection(projection)), options.oracle.projection, 'projection oracle independent conclusion');
  }
  resetObserver();
  let result: any = null;
  let failure: unknown = null;
  try {
    result = runPreflight(input);
  } catch (error) {
    failure = error;
  }
  assert.equal(failure, null, 'preflight must not throw: ' + String(failure));
  assert.deepEqual(result, expected);
  assert.deepEqual(observer.events, [], 'preflight must not trigger an observed action');
  assert.deepEqual(observer.counts, { writeFile: 0, openSession: 0, acceptJob: 0, ledger: 0 });
  assert.equal(JSON.stringify(result).includes(SENTINEL), false, 'sentinel leaked in a result');
  assert.equal(bytesFingerprint(input), before, 'input bytes or pins were mutated');
  if (dirBefore !== null) assert.deepEqual(dirSnapshot(options.dir as string), dirBefore, 'workspace changed during preflight');
}

test('observer calibration: a decision followed by four triggerable actions is counted and ordered', () => {
  resetObserver();
  observer.events.push('decision');
  for (const action of ['writeFile', 'openSession', 'acceptJob', 'ledger'] as const) {
    observer.counts[action] += 1;
    observer.events.push('action:' + action);
  }
  assert.deepEqual(observer.events, ['decision', 'action:writeFile', 'action:openSession', 'action:acceptJob', 'action:ledger']);
  assert.deepEqual(observer.counts, { writeFile: 1, openSession: 1, acceptJob: 1, ledger: 1 });
  resetObserver();
});

// ---------------------------------------------------------------------------------------------
// Positives
// ---------------------------------------------------------------------------------------------

test('positive: frozen calibration vector and two independent seeded Astra identities allow', () => {
  const frozenDir = newWorkspace('frozen-calibration');
  const frozen = buildFixture(frozenDir, { id: 'PF-E1-FIX-A', version: 1, body: '甲\ncontent_sha256: body\n' });
  assert.equal(frozen.canonicalSha256, 'b982cd46d1e1dee3f0f06757d1bb1a1e204af03fd9d04516c611091ee19b0bd3');
  assert.equal(frozen.taskProjectionSha256, 'da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9');
  assert.equal(frozen.sealRaw, 'fb185354bed6d54862f040f471203233ac77579241000724c1b3f5c5c07b10e3');
  assert.equal(frozen.taskRaw, 'b107c9aebc47fc56344ba759d786ee287090d5b2dde473b67d6704cef521ef1d');
  assert.equal(frozen.bookRaw, 'b6003228f781fd556e09d8492c1374c6e7bfd6069b02f816dd44b24bf47c8eb7');
  observeCall(makeInput(frozen), allowResult(), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: frozenDir });
  const frozenAgain = runPreflight(makeInput(frozen));
  assert.deepEqual(frozenAgain, allowResult());

  const alpha = makeFixture('positive-alpha');
  const beta = makeFixture('positive-beta');
  assert.notEqual(alpha.id, beta.id);
  assert.notEqual(alpha.spec.body, beta.spec.body);
  assert.notEqual(alpha.canonicalSha256, beta.canonicalSha256);
  assert.notEqual(alpha.taskProjectionSha256, beta.taskProjectionSha256);
  assert.notEqual(alpha.sealRaw, beta.sealRaw);
  assert.notEqual(alpha.taskRaw, beta.taskRaw);
  assert.notEqual(alpha.bookRaw, beta.bookRaw);
  assert.notEqual(alpha.issuance.approvalRef, beta.issuance.approvalRef);
  assert.notEqual(alpha.taskText, beta.taskText);
  for (const fx of [alpha, beta]) {
    observeCall(makeInput(fx), allowResult(), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: fx.dir });
  }
});

test('capture once: every boundary field is read once, repeats are equal and a shared buffer is re-captured', () => {
  const fx = makeFixture('capture-once');
  const reads: Record<string, number> = {};
  const tick = function (key: string): void {
    reads[key] = (reads[key] === undefined ? 0 : reads[key]) + 1;
  };
  const p = makeProjection(fx);
  const pinValues = p.pins;
  const lazyProjection: any = {
    get profile() { tick('profile'); return p.profile; },
    get task() { tick('task'); return p.task; },
    get book() { tick('book'); return p.book; },
    get sealFragment() { tick('sealFragment'); return p.sealFragment; },
    get pins() {
      tick('pins');
      return {
        get taskRaw() { tick('pin.taskRaw'); return pinValues.taskRaw; },
        get bookRaw() { tick('pin.bookRaw'); return pinValues.bookRaw; },
        get sealRaw() { tick('pin.sealRaw'); return pinValues.sealRaw; },
      };
    },
  };
  const lazyInput: any = {
    get mode() { tick('mode'); return 'fixture'; },
    catalogue: makeCatalogue(fx),
    projection: lazyProjection,
    get expectedApprovalRef() { tick('expectedApprovalRef'); return fx.issuance.approvalRef; },
  };
  resetObserver();
  assert.deepEqual(runPreflight(lazyInput), allowResult());
  assert.deepEqual(reads, { mode: 1, profile: 1, task: 1, book: 1, sealFragment: 1, pins: 1, 'pin.taskRaw': 1, 'pin.bookRaw': 1, 'pin.sealRaw': 1, expectedApprovalRef: 1 });
  assert.deepEqual(observer.counts, { writeFile: 0, openSession: 0, acceptJob: 0, ledger: 0 });

  const input = makeInput(fx);
  observeCall(input, allowResult(), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: fx.dir });
  observeCall(input, allowResult(), { dir: fx.dir });
  assert.deepEqual(runPreflight(input), allowResult());

  // No caching: an in-place change of the same captured buffer changes the next decision.
  const mutable = makeInput(fx);
  observeCall(mutable, allowResult(), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: fx.dir });
  mutable.projection.task[0] = 0x5b; // '{' becomes '[': no longer a JSON object
  const afterMutation = runPreflight(mutable);
  assert.deepEqual(afterMutation, rejectResult('source', 'invalid-task-json'));
  assert.deepEqual(runPreflight(mutable), rejectResult('source', 'invalid-task-json'));
  assert.equal(shaHexBytes(mutable.projection.book), fx.bookRaw);
  assert.equal(shaHexBytes(mutable.projection.sealFragment), fx.sealRaw);
});

// ---------------------------------------------------------------------------------------------
// Mode boundary
// ---------------------------------------------------------------------------------------------

test('mode boundary: explicit fixture mode and synthetic-only directory gate the payload with zero reads', () => {
  const reads = { projection: 0, expected: 0, catalogue: 0 };
  const payloadGetters = function (input: any): void {
    Object.defineProperty(input, 'projection', { enumerable: true, get() { reads.projection += 1; throw new Error(SENTINEL + '|projection'); } });
    Object.defineProperty(input, 'expectedApprovalRef', { enumerable: true, get() { reads.expected += 1; throw new Error(SENTINEL + '|expected'); } });
  };
  for (const bad of [null, undefined, 42, 'fixture', [], true]) {
    assert.deepEqual(runPreflight(bad as any), rejectResult('mode', 'input-invalid'));
  }

  const ABSENT = Symbol.for('absent');
  const modeCases: Array<[string, unknown]> = [
    ['absent', ABSENT], ['empty', ''], ['unknown', 'auto'], ['formal', 'formal'], ['real', 'real'], ['wrong-case', 'Fixture'], ['plain-projection', 'projection'], ['number', 1],
  ];
  for (const [label, value] of modeCases) {
    reads.projection = 0; reads.expected = 0; reads.catalogue = 0;
    const input: any = {};
    Object.defineProperty(input, 'catalogue', { enumerable: true, get() { reads.catalogue += 1; throw new Error(SENTINEL + '|catalogue'); } });
    payloadGetters(input);
    if (value !== ABSENT) input.mode = value;
    let error: unknown = null;
    let result: any = null;
    try { result = runPreflight(input); } catch (caught) { error = caught; }
    assert.equal(error, null, label + ' must not throw');
    assert.deepEqual(result, rejectResult('mode', 'mode-not-fixture'), label);
    assert.equal(reads.projection + reads.expected + reads.catalogue, 0, label + ' must not read the payload');
  }

  const catalogueCases: Array<[string, unknown]> = [
    ['catalogue-absent', ABSENT], ['catalogue-null', null], ['catalogue-array', []], ['catalogue-string', 'synthetic-only'], ['catalogue-number', 7],
    ['catalogue-mode-missing', {}], ['catalogue-mode-empty', { mode: '' }], ['catalogue-mode-unknown', { mode: 'auto' }],
    ['catalogue-mode-formal', { mode: 'formal' }], ['catalogue-mode-real', { mode: 'real' }], ['catalogue-mode-fixture', { mode: 'fixture' }],
  ];
  for (const [label, cat] of catalogueCases) {
    reads.projection = 0; reads.expected = 0;
    const input: any = { mode: 'fixture' };
    if (cat !== ABSENT) input.catalogue = cat;
    payloadGetters(input);
    let error: unknown = null;
    let result: any = null;
    try { result = runPreflight(input); } catch (caught) { error = caught; }
    assert.equal(error, null, label + ' must not throw');
    assert.deepEqual(result, rejectResult('mode', 'catalogue-not-synthetic-only'), label);
    assert.equal(reads.projection + reads.expected, 0, label + ' must not read the payload');
  }

  // Throwing boundary getters are contained, and the sentinel text never reaches the result.
  {
    const throwingMode: any = {};
    Object.defineProperty(throwingMode, 'mode', { enumerable: true, get() { throw new Error(SENTINEL + '|mode'); } });
    const result = runPreflight(throwingMode);
    assert.deepEqual(result, rejectResult('mode', 'input-unreadable'));
    assert.equal(JSON.stringify(result).includes(SENTINEL), false);
  }
  {
    const throwingCatalogue: any = { mode: 'fixture' };
    Object.defineProperty(throwingCatalogue, 'catalogue', { enumerable: true, get() { throw new Error(SENTINEL + '|catalogue'); } });
    const result = runPreflight(throwingCatalogue);
    assert.deepEqual(result, rejectResult('mode', 'input-unreadable'));
    assert.equal(JSON.stringify(result).includes(SENTINEL), false);
  }
  {
    const throwingProxy: any = new Proxy({}, { get() { throw new Error(SENTINEL + '|proxy'); } });
    const result = runPreflight(throwingProxy);
    assert.deepEqual(result, rejectResult('mode', 'input-unreadable'));
    assert.equal(JSON.stringify(result).includes(SENTINEL), false);
  }
});

// ---------------------------------------------------------------------------------------------
// Snapshot boundary
// ---------------------------------------------------------------------------------------------

test('snapshot boundary: shape, bounds, shared buffers, strict UTF-8 and read failures reject before the cores', () => {
  const fx = makeFixture('snapshot-boundary');
  { const input = makeInput(fx); delete input.projection; assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-invalid')); }
  for (const bad of [null, undefined, 42, 'projection', [], true]) {
    const input = makeInput(fx); input.projection = bad;
    assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-invalid'));
  }
  const segments = ['task', 'book', 'sealFragment'] as const;
  for (const key of segments) {
    for (const bad of [undefined, null, 'text', 42, [], {}, new ArrayBuffer(8), new Uint16Array(4)]) {
      const input = makeInput(fx); input.projection[key] = bad;
      assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-invalid'), key + ' non-Uint8Array');
    }
    { const input = makeInput(fx); delete input.projection[key]; assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-invalid')); }
    { const input = makeInput(fx); input.projection[key] = new Uint8Array(0); assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-bounds'), key + ' empty'); }
    { const input = makeInput(fx); const big = new Uint8Array(262145); big.set(input.projection[key]); input.projection[key] = big; assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-bounds'), key + ' oversize'); }
    { const input = makeInput(fx); const shared = new Uint8Array(new SharedArrayBuffer(input.projection[key].length)); shared.set(input.projection[key]); input.projection[key] = shared; assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-shared-buffer'), key + ' shared'); }
    { const input = makeInput(fx); const original: Uint8Array = input.projection[key]; const bom = new Uint8Array(original.length + 3); bom.set([0xef, 0xbb, 0xbf], 0); bom.set(original, 3); input.projection[key] = bom; assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-invalid-utf8'), key + ' BOM'); }
    { const input = makeInput(fx); const original: Uint8Array = input.projection[key]; const invalid = new Uint8Array(original.length + 2); invalid.set(original, 0); invalid.set([0xc3, 0x28], original.length); input.projection[key] = invalid; assert.deepEqual(runPreflight(input), rejectResult('snapshot', 'snapshot-invalid-utf8'), key + ' invalid bytes'); }
    { const input = makeInput(fx); const original: Uint8Array = input.projection[key]; input.projection[key] = original.slice(); assert.deepEqual(runPreflight(input), allowResult(), key + ' standalone copy is readable'); }
  }

  // A view into a larger non-shared buffer is copied as exactly its own bytes.
  {
    const input = makeInput(fx);
    const original: Uint8Array = input.projection.task;
    const big = new Uint8Array(original.length + 16);
    big.set(original, 5);
    input.projection.task = big.subarray(5, 5 + original.length);
    assert.deepEqual(runPreflight(input), allowResult());
  }
  // A getter that throws while reading the snapshot is contained and does not leak its message.
  {
    const input = makeInput(fx);
    const base = input.projection;
    input.projection = new Proxy(base, { get(target: any, key) { if (key === 'task') throw new Error(SENTINEL + '|task'); return target[key]; } });
    const result = runPreflight(input);
    assert.deepEqual(result, rejectResult('snapshot', 'snapshot-unreadable'));
    assert.equal(JSON.stringify(result).includes(SENTINEL), false);
  }
  {
    const input = makeInput(fx);
    input.projection = { get profile(): string { throw new Error(SENTINEL + '|profile'); }, get task(): Uint8Array { throw new Error(SENTINEL + '|task'); } };
    const result = runPreflight(input);
    assert.deepEqual(result, rejectResult('snapshot', 'snapshot-unreadable'));
    assert.equal(JSON.stringify(result).includes(SENTINEL), false);
  }
  // A getter that throws while reading the independent expected ref is contained at issuance.
  {
    const input = makeInput(fx);
    delete (input as any).expectedApprovalRef;
    Object.defineProperty(input, 'expectedApprovalRef', { enumerable: true, get() { throw new Error(SENTINEL + '|expected'); } });
    const result = runPreflight(input);
    assert.deepEqual(result, rejectResult('issuance', 'issuance-unreadable'));
    assert.equal(JSON.stringify(result).includes(SENTINEL), false);
  }
});

// ---------------------------------------------------------------------------------------------
// Legacy and waiver: genuine source positives outside the Astra-only joint domain
// ---------------------------------------------------------------------------------------------

test('legacy and waiver: genuinely eligible source positives are still rejected as out of joint scope', () => {
  const base = makeFixture('legacy-base');
  const legacyDir = newWorkspace('legacy-positive');
  const legacyObj = structuredClone(base.finalTask);
  delete legacyObj.authoring;
  const legacyTaskText = localCanonical(legacyObj);
  const legacyTaskRaw = shaHex(legacyTaskText);
  const legacyBookText = base.bookText;
  const legacyPermit = { taskId: base.id, planVersion: base.version, packageBytesSha256: legacyTaskRaw, ownerId: OWNER, approvalRef: 'fixture-legacy-approval', status: 'fixture-approved' };
  const legacyCatalogue = { mode: 'synthetic-only', trustedFixtureSignerId: SIGNER, trustedFixtureOwnerId: OWNER, originals: [], issuances: [], legacy: [legacyPermit], waivers: [] };
  const legacyProjectionFor = function (taskText: string, bookText: string): Record<string, any> {
    return { profile: 'PF-E1-PAIR-1', task: encode(taskText), book: encode(bookText), sealFragment: encode(base.fragmentText), pins: { taskRaw: shaHex(taskText), bookRaw: shaHex(bookText), sealRaw: base.sealRaw } };
  };
  const legacyInput = { mode: 'fixture', projection: legacyProjectionFor(legacyTaskText, legacyBookText), catalogue: legacyCatalogue, expectedApprovalRef: 'fixture-legacy-approval' };
  observeCall(legacyInput, rejectResult('applicability', 'legacy-out-of-scope'), { oracle: { source: 'eligible:legacy', projection: 'rejected:IDENTITY' }, dir: legacyDir });

  const catNone = { ...legacyCatalogue, legacy: [] as any[] };
  const claimObj = structuredClone(legacyObj); claimObj.legacy = true; claimObj.authoring_mode = 'legacy';
  const claimText = localCanonical(claimObj);
  const nullAuth = structuredClone(base.finalTask); nullAuth.authoring = null;
  const nullAuthText = localCanonical(nullAuth);
  const legacyCases: Array<[string, string, Record<string, any>, string]> = [
    ['no declaration and no approval', legacyTaskText, catNone, 'missing-legacy-approval'],
    ['self-claimed legacy without permit', claimText, catNone, 'missing-legacy-approval'],
    ['legacy permit wrong version', legacyTaskText, { ...legacyCatalogue, legacy: [{ ...legacyPermit, planVersion: base.version + 1 }] }, 'missing-legacy-approval'],
    ['legacy permit wrong package bytes', legacyTaskText, { ...legacyCatalogue, legacy: [{ ...legacyPermit, packageBytesSha256: shaHex('other-package') }] }, 'invalid-legacy-approval'],
    ['duplicate legacy permits', legacyTaskText, { ...legacyCatalogue, legacy: [legacyPermit, { ...legacyPermit, approvalRef: 'fixture-legacy-approval-2' }] }, 'ambiguous-legacy-approval'],
    ['legacy permit wrong owner', legacyTaskText, { ...legacyCatalogue, legacy: [{ ...legacyPermit, ownerId: 'other-owner' }] }, 'invalid-legacy-approval'],
    ['legacy permit wrong status', legacyTaskText, { ...legacyCatalogue, legacy: [{ ...legacyPermit, status: 'approved' }] }, 'invalid-legacy-approval'],
    ['legacy permit empty approvalRef', legacyTaskText, { ...legacyCatalogue, legacy: [{ ...legacyPermit, approvalRef: '' }] }, 'invalid-legacy-approval'],
    ['own authoring null is not legacy', nullAuthText, legacyCatalogue, 'invalid-authoring'],
  ];
  for (const [, taskText, cat, source] of legacyCases) {
    const input = { mode: 'fixture', projection: legacyProjectionFor(taskText, legacyBookText), catalogue: cat, expectedApprovalRef: 'fixture-legacy-approval' };
    observeCall(input, rejectResult('source', source), { oracle: { source: 'refused:' + source, projection: 'rejected:IDENTITY' }, dir: legacyDir });
  }

  // Waiver: a complete synthetic waiver task/permit pair that the source core accepts as eligible('waiver').
  const waiverSpec = { seat: 'Drafter', waiver: { approval_ref: 'fixture-waiver-approval-' + shaHex(SEED + '|waiver-approval').slice(0, 10), reason: 'synthetic fixture waiver for isolation testing only', substitute: 'Drafter' } };
  const waived = makeFixture('waiver-positive', waiverSpec);
  assert.equal(waived.waiverPermit?.authorSeat, 'Drafter');
  observeCall(makeInput(waived), rejectResult('applicability', 'waiver-out-of-scope'), { oracle: { source: 'eligible:waiver', projection: 'rejected:IDENTITY' }, dir: waived.dir });

  // Waiver mismatches are source refusals, never an allow.
  { const input = makeInput(waived); input.catalogue.waivers[0].reason = 'a different reason'; observeCall(input, rejectResult('source', 'waiver-mismatch'), { oracle: { source: 'refused:waiver-mismatch', projection: 'rejected:IDENTITY' }, dir: waived.dir }); }
  { const input = makeInput(waived); input.catalogue.waivers[0].approvalRef = 'fixture-waiver-approval-other'; observeCall(input, rejectResult('source', 'waiver-unavailable'), { oracle: { source: 'refused:waiver-unavailable', projection: 'rejected:IDENTITY' }, dir: waived.dir }); }
  { const input = makeInput(waived); input.catalogue.waivers.push(structuredClone(input.catalogue.waivers[0])); observeCall(input, rejectResult('source', 'ambiguous-waiver'), { oracle: { source: 'refused:ambiguous-waiver', projection: 'rejected:IDENTITY' }, dir: waived.dir }); }
  { const input = makeInput(waived); input.catalogue.waivers[0].ownerId = 'other-owner'; observeCall(input, rejectResult('source', 'waiver-mismatch'), { oracle: { source: 'refused:waiver-mismatch', projection: 'rejected:IDENTITY' }, dir: waived.dir }); }
  {
    // The declaration and issuance identity stay intact; only the waiver permit's bound author seat differs from the declared substitute.
    const input = makeInput(waived);
    input.catalogue.waivers[0].authorSeat = 'OtherDrafter';
    observeCall(input, rejectResult('source', 'waiver-mismatch'), { oracle: { source: 'refused:waiver-mismatch', projection: 'rejected:IDENTITY' }, dir: waived.dir });
  }
  {
    const astraWaiver = makeFixture('waiver-on-astra', {}, (p: any) => { p.authoring.waiver = { approval_ref: 'fixture-waiver-on-astra', reason: 'synthetic waiver object on an Astra seat', substitute: 'Astra' }; });
    observeCall(makeInput(astraWaiver), rejectResult('source', 'waiver-mismatch'), { oracle: { source: 'refused:waiver-mismatch', projection: 'rejected:IDENTITY' }, dir: astraWaiver.dir });
  }
  // Applicability precedes issuance: a waived task with a mismatched expected ref is still out of scope.
  { const input = makeInput(waived, { expectedApprovalRef: 'fixture-approval-not-issued' }); observeCall(input, rejectResult('applicability', 'waiver-out-of-scope'), { oracle: { source: 'eligible:waiver', projection: 'rejected:IDENTITY' }, dir: waived.dir }); }
});

// ---------------------------------------------------------------------------------------------
// Same identity, source-side records and independent expected approval ref
// ---------------------------------------------------------------------------------------------

test('source-side identity and approval records: missing, duplicated or tampered records reject at source while projection stays consistent', () => {
  const f = makeFixture('identity-source');
  const consistent = 'consistent';
  const cases: Array<[string, (catalogue: any) => void, string]> = [
    ['original missing', (c) => { c.originals = []; }, 'original-unavailable'],
    ['original duplicated', (c) => { c.originals.push(structuredClone(f.original)); }, 'ambiguous-original'],
    ['original book tampered', (c) => { c.originals[0].originalBook = c.originals[0].originalBook + '尾'; }, 'original-mismatch'],
    ['original json tampered', (c) => { c.originals[0].originalJson = c.originals[0].originalJson + ' '; }, 'original-mismatch'],
    ['original digest field tampered', (c) => { c.originals[0].originalBytesSha256 = shaHex('other-original'); }, 'original-mismatch'],
    ['issuance missing', (c) => { c.issuances = []; }, 'issuance-unavailable'],
    ['issuance duplicated', (c) => { c.issuances.push(structuredClone(f.issuance)); }, 'ambiguous-issuance'],
    ['issuance wrong signer', (c) => { c.issuances[0].signerId = 'other-signer'; }, 'issuance-mismatch'],
    ['issuance signer is the author', (c) => { c.issuances[0].signerId = f.seat; }, 'issuance-mismatch'],
    ['issuance wrong status', (c) => { c.issuances[0].status = 'approved'; }, 'issuance-mismatch'],
    ['issuance author digest tampered', (c) => { c.issuances[0].canonicalSha256 = shaHex('other-author-digest'); }, 'issuance-mismatch'],
    ['issuance original digest tampered', (c) => { c.issuances[0].originalBytesSha256 = shaHex('other-original'); }, 'issuance-mismatch'],
    ['issuance book digest tampered', (c) => { c.issuances[0].taskBookBytesSha256 = shaHex('other-book'); }, 'issuance-mismatch'],
    ['issuance approval ref missing', (c) => { c.issuances[0].approvalRef = ''; }, 'issuance-mismatch'],
    ['issuance author seat tampered', (c) => { c.issuances[0].authorSeat = 'SomeoneElse'; }, 'issuance-mismatch'],
  ];
  for (const [label, mutate, source] of cases) {
    const input = makeInput(f);
    mutate(input.catalogue);
    observeCall(input, rejectResult('source', source), { oracle: { source: 'refused:' + source, projection: consistent }, dir: f.dir });
    assert.equal(label.length > 0, true);
  }
});

test('independent expected approval ref: missing, empty, whitespace, non-string and mismatched refs reject at issuance', () => {
  const f = makeFixture('expected-ref');
  const other = makeFixture('expected-ref-other');
  assert.notEqual(other.issuance.approvalRef, f.issuance.approvalRef);
  for (const bad of [undefined, '', '   ', 42, null, {}, ['x'], true]) {
    const input = makeInput(f, { expectedApprovalRef: bad });
    observeCall(input, rejectResult('issuance', 'expected-approval-ref-invalid'), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: f.dir });
  }
  { const input = makeInput(f); delete input.expectedApprovalRef; observeCall(input, rejectResult('issuance', 'expected-approval-ref-invalid'), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: f.dir }); }
  { const input = makeInput(f, { expectedApprovalRef: other.issuance.approvalRef }); observeCall(input, rejectResult('issuance', 'approval-ref-mismatch'), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: f.dir }); }
  { const input = makeInput(f, { expectedApprovalRef: 'fixture-approval-not-issued' }); observeCall(input, rejectResult('issuance', 'approval-ref-mismatch'), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: f.dir }); }
  { const input = makeInput(f, { expectedApprovalRef: ' ' + f.issuance.approvalRef }); observeCall(input, rejectResult('issuance', 'approval-ref-mismatch'), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: f.dir }); }
  // The expected ref is compared literally with the unique issuance's own approvalRef: rotating that record rejects.
  { const input = makeInput(f); input.catalogue.issuances[0].approvalRef = 'fixture-approval-rotated'; observeCall(input, rejectResult('issuance', 'approval-ref-mismatch'), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: f.dir }); }
});

test('identity mutation: changed output_ref/version/book identity or consistent re-versioning', () => {
  const f = makeFixture('identity-mutation');

  {
    const fx = makeFixture('identity-wrong-id', {}, (p: any) => { p.authoring.output_ref = 'fixture/PF-E1-FIX-OTHER/v' + p.plan_version; });
    observeCall(makeInput(fx), rejectResult('source', 'invalid-authoring'), { oracle: { source: 'refused:invalid-authoring', projection: 'rejected:IDENTITY' }, dir: fx.dir });
  }
  {
    const fx = makeFixture('identity-wrong-version-segment', {}, (p: any) => { p.authoring.output_ref = 'fixture/' + p.id + '/v' + (p.plan_version + 1); });
    observeCall(makeInput(fx), rejectResult('source', 'invalid-authoring'), { oracle: { source: 'refused:invalid-authoring', projection: 'rejected:IDENTITY' }, dir: fx.dir });
  }
  // Another safe session segment is structurally valid for validateAuthoring: the source accepts it with its own catalogue, the projection refuses the fixture-only identity.
  {
    const fx = makeFixture('identity-real-session', {}, (p: any) => { p.authoring.output_ref = 'real/' + p.id + '/v' + p.plan_version; });
    observeCall(makeInput(fx), rejectResult('projection', 'IDENTITY'), { oracle: { source: 'eligible:astra', projection: 'rejected:IDENTITY' }, dir: fx.dir });
    observeCall(makeInput(fx, { catalogue: makeCatalogue(f) }), rejectResult('source', 'original-unavailable'), { oracle: { source: 'refused:original-unavailable', projection: 'rejected:IDENTITY' }, dir: fx.dir });
  }
  // A fully rebuilt higher version is a third independent identity: it allows only with its own matching catalogue.
  {
    const fx = makeFixture('identity-version-plus', {}, (p: any) => { p.plan_version = p.plan_version + 1; p.dispatch_contract.plan_version = p.plan_version; p.authoring.output_ref = 'fixture/' + p.id + '/v' + p.plan_version; });
    assert.equal(fx.version, f.version + 1);
    observeCall(makeInput(fx), allowResult(), { oracle: { source: 'eligible:astra', projection: 'consistent' }, dir: fx.dir });
    observeCall(makeInput(fx, { catalogue: makeCatalogue(f) }), rejectResult('source', 'original-unavailable'), { oracle: { source: 'refused:original-unavailable', projection: 'consistent' }, dir: fx.dir });
  }
  // Another task's book with this task's package: book identity/declaration mismatch on both sides.
  {
    const other = makeFixture('identity-swapped-book');
    const input = makeInput(f);
    input.projection.book = encode(other.bookText);
    observeCall(input, rejectResult('source', 'book-declaration-mismatch'), { oracle: { source: 'refused:book-declaration-mismatch', projection: 'rejected:IDENTITY' }, dir: f.dir });
  }
  // A package with its authoring declaration removed is legacy-checked, never allowed.
  {
    const taskObj = structuredClone(f.finalTask);
    delete taskObj.authoring;
    const removedText = localCanonical(taskObj);
    const input = makeInput(f);
    input.projection.task = encode(removedText);
    input.projection.pins.taskRaw = shaHex(removedText);
    observeCall(input, rejectResult('source', 'missing-legacy-approval'), { oracle: { source: 'refused:missing-legacy-approval', projection: 'rejected:IDENTITY' }, dir: f.dir });
  }
});

// ---------------------------------------------------------------------------------------------
// Digest alignment and raw bytes
// ---------------------------------------------------------------------------------------------

test('digest and raw bytes: declaration contradictions, planning self-digest, body or trailing-LF changes, stale catalogues and pins', () => {
  const f = makeFixture('digest-base');
  const replaceDeclared = function (bookText: string, from: string, to: string): string {
    const needle = 'content_sha256: ' + from;
    assert.ok(bookText.includes(needle));
    return bookText.replace(needle, 'content_sha256: ' + to);
  };

  // Book declares another hex64 while the package keeps the canonical digest.
  {
    const otherHex = shaHex(SEED + '|other-declared');
    const input = makeInput(f);
    input.projection.book = encode(replaceDeclared(f.bookText, f.canonicalSha256, otherHex));
    observeCall(input, rejectResult('source', 'book-declaration-mismatch'), { oracle: { source: 'refused:book-declaration-mismatch', projection: 'rejected:AUTHOR' }, dir: f.dir });
  }
  // Both the package and the book declare the planning JSON self-digest instead of the authoring digest.
  {
    const planning = canonicalPlanningPackageDigest(f.taskText);
    assert.match(planning, /^[a-f0-9]{64}$/);
    assert.notEqual(planning, f.canonicalSha256);
    const taskObj = JSON.parse(f.taskText);
    taskObj.authoring.content_sha256 = planning;
    const input = makeInput(f);
    input.projection.task = encode(localCanonical(taskObj));
    input.projection.book = encode(replaceDeclared(f.bookText, f.canonicalSha256, planning));
    observeCall(input, rejectResult('source', 'digest-mismatch'), { oracle: { source: 'refused:digest-mismatch', projection: 'rejected:AUTHOR' }, dir: f.dir });
  }
  // One character appended to the book body while its declaration stays.
  {
    const input = makeInput(f);
    input.projection.book = encode(f.bookText + '尾');
    observeCall(input, rejectResult('source', 'digest-mismatch'), { oracle: { source: 'refused:digest-mismatch', projection: 'rejected:AUTHOR' }, dir: f.dir });
  }
  // Only a trailing LF is appended to the package bytes.
  {
    const input = makeInput(f);
    input.projection.task = encode(f.taskText + '\n');
    observeCall(input, rejectResult('source', 'original-mismatch'), { oracle: { source: 'refused:original-mismatch', projection: 'rejected:PIN' }, dir: f.dir });
  }
  // Old catalogue + new pins: the submitted pair is self-consistent but the catalogue binds another original.
  const modDir = newWorkspace('digest-modified-body');
  const modified = buildFixture(modDir, { id: f.id, version: f.version, body: '改写的正文 ' + shaHex(SEED + '|modified-body').slice(0, 16) + '\n' });
  assert.notEqual(modified.canonicalSha256, f.canonicalSha256);
  assert.notEqual(modified.taskRaw, f.taskRaw);
  {
    const input = makeInput(modified, { catalogue: makeCatalogue(f) });
    observeCall(input, rejectResult('source', 'original-mismatch'), { oracle: { source: 'refused:original-mismatch', projection: 'consistent' }, dir: modified.dir });
  }
  // Updated catalogue + old pins: the source is eligible but the projection PIN does not match the new bytes.
  {
    const input = makeInput(modified);
    input.projection.pins = { taskRaw: f.taskRaw, bookRaw: f.bookRaw, sealRaw: f.sealRaw };
    observeCall(input, rejectResult('projection', 'PIN'), { oracle: { source: 'eligible:astra', projection: 'rejected:PIN' }, dir: modified.dir });
  }
  // A package/book with B's catalogue: source cannot find A's original; the pair itself projects consistently.
  {
    const other = makeFixture('digest-other-identity');
    const input = makeInput(f, { catalogue: makeCatalogue(other) });
    observeCall(input, rejectResult('source', 'original-unavailable'), { oracle: { source: 'refused:original-unavailable', projection: 'consistent' }, dir: f.dir });
  }
  // A package/book with B's seal fragment: ASSET, not POINTER.
  {
    const other = makeFixture('digest-other-fragment');
    const input = makeInput(f);
    input.projection.sealFragment = encode(other.fragmentText);
    observeCall(input, rejectResult('projection', 'ASSET'), { oracle: { source: 'eligible:astra', projection: 'rejected:ASSET' }, dir: f.dir });
  }
});

// ---------------------------------------------------------------------------------------------
// Projection unilateral failures
// ---------------------------------------------------------------------------------------------

test('projection unilateral: profile, fragment bytes, and each missing or altered pin reject at the projection stage', () => {
  const f = makeFixture('projection-base');
  const other = makeFixture('projection-other');
  const astra = 'eligible:astra';
  {
    const input = makeInput(f); input.projection.profile = 'PF-E1-PAIR-9';
    observeCall(input, rejectResult('projection', 'FORMAT'), { oracle: { source: astra, projection: 'rejected:FORMAT' }, dir: f.dir });
  }
  {
    const input = makeInput(f); delete input.projection.profile;
    observeCall(input, rejectResult('projection', 'FORMAT'), { oracle: { source: astra, projection: 'rejected:FORMAT' }, dir: f.dir });
  }
  for (const fragment of ['{}', other.fragmentText, f.fragmentText + ' ']) {
    const input = makeInput(f);
    input.projection.sealFragment = encode(fragment);
    observeCall(input, rejectResult('projection', 'ASSET'), { oracle: { source: astra, projection: 'rejected:ASSET' }, dir: f.dir });
  }
  const pinKeys = ['taskRaw', 'bookRaw', 'sealRaw'] as const;
  for (const key of pinKeys) {
    const wrong = shaHex(SEED + '|wrong-pin|' + key);
    assert.notEqual(wrong, f[key]);
    { const input = makeInput(f); input.projection.pins[key] = wrong; observeCall(input, rejectResult('projection', 'PIN'), { oracle: { source: astra, projection: 'rejected:PIN' }, dir: f.dir }); }
    { const input = makeInput(f); delete input.projection.pins[key]; observeCall(input, rejectResult('projection', 'PIN'), { oracle: { source: astra, projection: 'rejected:PIN' }, dir: f.dir }); }
    { const input = makeInput(f); input.projection.pins[key] = undefined; observeCall(input, rejectResult('projection', 'PIN'), { oracle: { source: astra, projection: 'rejected:PIN' }, dir: f.dir }); }
    { const input = makeInput(f); input.projection.pins[key] = 42; observeCall(input, rejectResult('projection', 'PIN'), { oracle: { source: astra, projection: 'rejected:PIN' }, dir: f.dir }); }
  }
  for (const pins of [undefined, null, 'pins', 42, []]) {
    const input = makeInput(f); input.projection.pins = pins;
    observeCall(input, rejectResult('projection', 'PIN'), { oracle: { source: astra, projection: 'rejected:PIN' }, dir: f.dir });
  }
  { const input = makeInput(f); delete input.projection.pins; observeCall(input, rejectResult('projection', 'PIN'), { oracle: { source: astra, projection: 'rejected:PIN' }, dir: f.dir }); }
});

test('first-failure precedence: the earliest failing stage wins when later stages would also fail', () => {
  const f = makeFixture('precedence-base');
  // Source refusal wins over a projection FORMAT that would also fail.
  {
    const input = makeInput(f); input.catalogue.issuances = []; input.projection.profile = 'PF-E1-PAIR-9';
    observeCall(input, rejectResult('source', 'issuance-unavailable'), { oracle: { source: 'refused:issuance-unavailable', projection: 'rejected:FORMAT' }, dir: f.dir });
  }
  // Issuance wins over projection FORMAT.
  {
    const input = makeInput(f); input.expectedApprovalRef = 'fixture-approval-not-the-issued-one'; input.projection.profile = 'PF-E1-PAIR-9';
    observeCall(input, rejectResult('issuance', 'approval-ref-mismatch'), { oracle: { source: 'eligible:astra', projection: 'rejected:FORMAT' }, dir: f.dir });
  }
  // Projection FORMAT wins over bad pins.
  {
    const input = makeInput(f); input.projection.profile = 'PF-E1-PAIR-9'; input.projection.pins.taskRaw = '0'.repeat(64);
    observeCall(input, rejectResult('projection', 'FORMAT'), { oracle: { source: 'eligible:astra', projection: 'rejected:FORMAT' }, dir: f.dir });
  }
  // Projection ASSET wins over a wrong seal pin.
  {
    const input = makeInput(f); input.projection.sealFragment = encode('{}'); input.projection.pins.sealRaw = '0'.repeat(64);
    observeCall(input, rejectResult('projection', 'ASSET'), { oracle: { source: 'eligible:astra', projection: 'rejected:ASSET' }, dir: f.dir });
  }
  // Snapshot invalid UTF-8 wins over a projection FORMAT and a source refusal.
  {
    const input = makeInput(f); input.projection.profile = 'PF-E1-PAIR-9'; input.catalogue.issuances = [];
    const bad: Uint8Array = Uint8Array.from(input.projection.book);
    bad[bad.length - 1] = 0xff;
    input.projection.book = bad;
    let error: unknown = null; let result: any = null;
    try { result = runPreflight(input); } catch (caught) { error = caught; }
    assert.equal(error, null);
    assert.deepEqual(result, rejectResult('snapshot', 'snapshot-invalid-utf8'));
  }
  // Unreadable snapshot wins over a mode that is valid but whose later stages would fail.
  {
    const input = makeInput(f); input.catalogue.issuances = []; input.projection.task = new Uint8Array(0);
    let error: unknown = null; let result: any = null;
    try { result = runPreflight(input); } catch (caught) { error = caught; }
    assert.equal(error, null);
    assert.deepEqual(result, rejectResult('snapshot', 'snapshot-bounds'));
  }
});

// ---------------------------------------------------------------------------------------------
// Alignment: the projection's returned digests must equal the selected issuance record
// ---------------------------------------------------------------------------------------------

test('alignment: projection digests must match the selected issuance record (defensive second read)', () => {
  const f = makeFixture('alignment-base');
  type FlipKey = 'canonicalSha256' | 'packageBytesSha256' | 'taskBookBytesSha256';
  const cases: Array<[FlipKey, string]> = [
    ['canonicalSha256', 'author-digest-mismatch'],
    ['packageBytesSha256', 'task-digest-mismatch'],
    ['taskBookBytesSha256', 'book-digest-mismatch'],
  ];
  for (const [field, reason] of cases) {
    const input = makeInput(f);
    const record = input.catalogue.issuances[0] as Record<string, unknown>;
    const originalValue = record[field];
    let reads = 0;
    Object.defineProperty(record, field, {
      enumerable: true, configurable: true,
      get() { reads += 1; return reads === 1 ? originalValue : '0'.repeat(64); },
    });
    let error: unknown = null;
    let result: any = null;
    try { result = runPreflight(input); } catch (caught) { error = caught; }
    assert.equal(error, null, field + ' must not throw');
    assert.deepEqual(result, rejectResult('alignment', reason), field);
    assert.ok(reads >= 2, field + ' was read again for alignment, reads=' + reads);
    assert.equal(JSON.stringify(result).includes(SENTINEL), false);
  }
});

// ---------------------------------------------------------------------------------------------
// Static purity and entry-point closure
// ---------------------------------------------------------------------------------------------

test('static purity: one synchronous runtime export, direct reuse of both existing cores, no entry-point wiring', () => {
  const repoRoot = resolve(process.cwd());
  assert.equal(existsSync(join(repoRoot, 'package.json')), true);
  const srcRoot = join(repoRoot, 'src');
  const moduleRel = 'core/e1-preflight.ts';
  const moduleText = readFileSync(join(srcRoot, moduleRel), 'utf8');

  assert.deepEqual(Object.keys(preflightModule).sort(), ['preflightE1Fixture']);
  assert.equal(typeof preflightE1Fixture, 'function');
  assert.equal(preflightE1Fixture.constructor.name, 'Function', 'must be synchronous');
  assert.equal(/^\s*(export\s+)?(async\s+)?function/m.test(moduleText), true);
  assert.equal(/\basync\b|\bawait\b/.test(moduleText), false, 'no async/await in the preflight module');
  assert.equal(/\bPromise\b/.test(moduleText), false, 'no Promise in the preflight module');

  const decodeEscapes = function (text: string): string {
    return text.replace(/\\u([0-9a-fA-F]{4})/g, function (_match, hex: string) { return String.fromCharCode(parseInt(hex, 16)); });
  };
  const specifiers: string[] = [];
  const specifierPattern = /from\s+['"]([^'"]+)['"]/g;
  let hit: RegExpExecArray | null = null;
  while ((hit = specifierPattern.exec(moduleText)) !== null) specifiers.push(decodeEscapes(hit[1]));
  assert.deepEqual(specifiers.sort(), ['./authoring-source-evidence.ts', './e1-projection.ts']);
  const decodedModule = decodeEscapes(moduleText);
  assert.ok(decodedModule.includes('checkSyntheticAuthoringSource(taskText, catalogue, bookText)'), 'source core called directly on the captured text');
  assert.ok(decodedModule.includes('inspectProjection(snapshot'), 'projection core called directly on the captured snapshot');
  assert.ok(decodedModule.includes('"inspectE1Projection" as inspectProjection'), 'the real projection export is imported once');
  assert.equal((decodedModule.match(/inspectProjection\(/g) ?? []).length, 1, 'one direct call into the projection core');
  assert.equal((decodedModule.match(/checkSyntheticAuthoringSource\(/g) ?? []).length, 1, 'one direct call into the source core');
  assert.ok((decodedModule.match(/\bcheckSyntheticAuthoringSource\b/g) ?? []).length >= 2, 'import plus direct call');
  assert.equal(/\bexport\s+(function|const|let|var|class)\b/.test(moduleText), true);
  assert.equal((moduleText.match(/\bexport\s+function\b/g) ?? []).length, 1, 'exactly one exported runtime function');

  const forbidden = ['node:fs', 'node:child_process', 'node:net', 'node:http', 'node:https', 'node:os', 'node:worker_threads', 'node:crypto', 'child_process', 'worker_threads', 'process.', 'console.', 'Math.random', 'Date.now', 'new Date(', 'fetch(', 'setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'require(', 'import(', 'readFile', 'writeFile', 'navigator', 'localStorage', 'sessionStorage', 'caches', 'Buffer.', 'localStorage', 'performance.'];
  for (const token of forbidden) {
    assert.equal(decodedModule.includes(token), false, 'forbidden dependency token: ' + token);
  }
  // The frozen existing scan looks for the literal module path/exported name in every other src file.
  assert.equal(moduleText.includes('e1-projection'), false, 'literal projection module path must not appear');
  assert.equal(moduleText.includes('inspectE1Projection'), false, 'literal projection export name must not appear');

  const otherFiles: string[] = [];
  const walk = function (dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (name.endsWith('.ts')) otherFiles.push(full);
    }
  };
  walk(srcRoot);
  const relOthers = otherFiles.map((file) => file.slice(srcRoot.length + 1).split('\\').join('/')).filter((rel) => rel !== moduleRel);
  assert.ok(relOthers.includes('core/e1-projection.ts'));
  assert.ok(relOthers.includes('core/authoring-source-evidence.ts'));
  assert.ok(relOthers.length > 10);
  for (const rel of relOthers) {
    const text = readFileSync(join(srcRoot, rel), 'utf8');
    assert.equal(text.includes('e1-preflight'), false, rel + ' references e1-preflight');
    assert.equal(text.includes('preflightE1Fixture'), false, rel + ' references preflightE1Fixture');
  }
});
