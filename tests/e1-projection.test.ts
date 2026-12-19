import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { inspectE1Projection } from '../src/core/e1-projection.ts';
import type { ProjectionResult } from '../src/core/e1-projection.ts';
import { canonicalPlanningPackageDigest } from '../src/core/authoring-source-evidence.ts';

// Frozen PF-E1-PAIR-1 vector lines (task book lines 132-134), each an independent JSON value.
const FROZEN_P_LINE = '{"authoring":{"output_ref":"fixture/PF-E1-FIX-A/v1","seat":"Astra"},"dispatch_contract":{"plan_version":1,"schema_version":1,"seal_path":"fixture.seal"},"id":"PF-E1-FIX-A","meta":{"content_sha256":"保留","order":[2,1],"seal_sha256":"keep"},"plan_version":1,"projection_profile":"PF-E1-PAIR-1","repo":{"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}';
const FROZEN_B_JSON = '"---\\ntask: PF-E1-FIX-A\\nplan_version: 1\\noutput_ref: fixture/PF-E1-FIX-A/v1\\n---\\n甲\\ncontent_sha256: body\\n"';
const FROZEN_B = JSON.parse(FROZEN_B_JSON) as string;
const FROZEN_E_LINE = '{"assets":[{"path":"docs/engineering/tasks/PF-E1-FIX-A.task.json","role":"task_package","sha256":"da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9"}],"fixture_only":true,"plan_version":1,"schema_version":1,"task_id":"PF-E1-FIX-A"}';

// Frozen expected constants (task book lines 141-146). Pinned as literals, never derived at runtime.
const A0 = 'b982cd46d1e1dee3f0f06757d1bb1a1e204af03fd9d04516c611091ee19b0bd3';
const T0 = 'da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9';
const R0 = 'fb185354bed6d54862f040f471203233ac77579241000724c1b3f5c5c07b10e3';
const J1 = 'b107c9aebc47fc56344ba759d786ee287090d5b2dde473b67d6704cef521ef1d';
const J2 = '882a5201290fee1beae829b2865f30bf928eea0920eb0b287a37c72f32a26b3d';
const M0 = 'b6003228f781fd556e09d8492c1374c6e7bfd6069b02f816dd44b24bf47c8eb7';

// Second transcription, local to this test: independent canonical serializer and hashing.
// It never calls the module under test or the production digest helpers for the vector recomputation.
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

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const shaBytes = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const shaText = (text: string): string => shaBytes(encode(text));

type Pins = { taskRaw: string; bookRaw: string; sealRaw: string };
type Input = { profile: string; task: Uint8Array; book: Uint8Array; sealFragment: Uint8Array; pins: Pins };
type Fx = {
  P: any; B: string; A: string; Q: any; T: string; E: string; R: string;
  taskText: string; bookText: string; J: string; M: string;
};

function insertDigest(bodyBook: string, digest: string): string {
  const lines = bodyBook.split('\n');
  const close = lines.indexOf('---', 1);
  assert.ok(close >= 2, 'book body needs a closing separator line');
  lines.splice(close, 0, 'content_sha256: ' + digest);
  return lines.join('\n');
}

function baseP(id = 'PF-E1-FIX-A', version = 1): any {
  return {
    authoring: { output_ref: 'fixture/' + id + '/v' + version, seat: 'Astra' },
    dispatch_contract: { plan_version: version, schema_version: 1, seal_path: 'fixture.seal' },
    id: id,
    meta: { content_sha256: '保留', order: [2, 1], seal_sha256: 'keep' },
    plan_version: version,
    projection_profile: 'PF-E1-PAIR-1',
    repo: { head: 'a'.repeat(40) },
  };
}

function baseBook(id = 'PF-E1-FIX-A', version = 1, body = '甲\ncontent_sha256: body\n'): string {
  return '---\ntask: ' + id + '\nplan_version: ' + version + '\noutput_ref: fixture/' + id + '/v' + version + '\n---\n' + body;
}

// Test-local fixture builder. A positive fixture always recomputes the whole A -> T -> R -> J/M chain.
function buildFx(P: any, B: string): Fx {
  const A = shaText(localCanonical([P, B]));
  const Q = structuredClone(P);
  Q.authoring.content_sha256 = A;
  const T = shaText(localCanonical(Q));
  const E = localCanonical({
    assets: [{ path: 'docs/engineering/tasks/' + Q.id + '.task.json', role: 'task_package', sha256: T }],
    fixture_only: true,
    plan_version: Q.plan_version,
    schema_version: 1,
    task_id: Q.id,
  });
  const R = shaText(E);
  const finalObj = structuredClone(Q);
  finalObj.dispatch_contract.seal_sha256 = R;
  const taskText = localCanonical(finalObj);
  const bookText = insertDigest(B, A);
  return { P: P, B: B, A: A, Q: Q, T: T, E: E, R: R, taskText: taskText, bookText: bookText, J: shaText(taskText), M: shaText(bookText) };
}

const FX = buildFx(baseP(), baseBook());

function baseInput(fx: Fx): Input {
  return {
    profile: 'PF-E1-PAIR-1',
    task: encode(fx.taskText),
    book: encode(fx.bookText),
    sealFragment: encode(fx.E),
    pins: { taskRaw: fx.J, bookRaw: fx.M, sealRaw: fx.R },
  };
}

function withText(fx: Fx, patch: { taskText?: string; bookText?: string; fragmentText?: string }): Input {
  const input = baseInput(fx);
  return {
    profile: input.profile,
    task: encode(patch.taskText === undefined ? fx.taskText : patch.taskText),
    book: encode(patch.bookText === undefined ? fx.bookText : patch.bookText),
    sealFragment: encode(patch.fragmentText === undefined ? fx.E : patch.fragmentText),
    pins: input.pins,
  };
}

function frozenInput(fx: Fx): Input {
  const pins = Object.freeze({ taskRaw: fx.J, bookRaw: fx.M, sealRaw: fx.R });
  return Object.freeze({ profile: 'PF-E1-PAIR-1', task: encode(fx.taskText), book: encode(fx.bookText), sealFragment: encode(fx.E), pins: pins });
}

function expectConsistent(result: ProjectionResult, fx: Fx, taskRaw = fx.J): void {
  assert.deepEqual(result, {
    kind: 'consistent', fixtureOnly: true, releaseAuthorized: false,
    authorSha256: fx.A, taskProjectionSha256: fx.T, sealRaw: fx.R, taskRaw: taskRaw, bookRaw: fx.M,
  });
}

function expectRejected(result: ProjectionResult, code: string): void {
  assert.deepEqual(result, { kind: 'rejected', fixtureOnly: true, releaseAuthorized: false, code: code });
  assert.deepEqual(Object.keys(result).sort(), ['code', 'fixtureOnly', 'kind', 'releaseAuthorized']);
}

// Guards every call: both markers are constant, and input bytes/pins are byte-identical before and after.
function inspectGuarded(input: Input): ProjectionResult {
  const beforeTask = Uint8Array.from(input.task);
  const beforeBook = Uint8Array.from(input.book);
  const beforeFragment = Uint8Array.from(input.sealFragment);
  const pins = input.pins as any;
  const beforePins = pins !== null && typeof pins === 'object' ? JSON.stringify(pins) : String(pins);
  const result = inspectE1Projection(input);
  assert.equal(result.fixtureOnly, true);
  assert.equal(result.releaseAuthorized, false);
  assert.deepEqual(Uint8Array.from(input.task), beforeTask);
  assert.deepEqual(Uint8Array.from(input.book), beforeBook);
  assert.deepEqual(Uint8Array.from(input.sealFragment), beforeFragment);
  const afterPins = pins !== null && typeof pins === 'object' ? JSON.stringify(pins) : String(pins);
  assert.equal(afterPins, beforePins);
  return result;
}

function taskMutation(fx: Fx, mutate: (o: any) => void): string {
  const o = JSON.parse(fx.taskText);
  mutate(o);
  return JSON.stringify(o);
}

test('frozen vectors: independent transcript matches A/T/R/J/M; V1 and V2 consistent; swapped J is PIN', () => {
  const P = JSON.parse(FROZEN_P_LINE);
  const B = JSON.parse(FROZEN_B_JSON) as string;
  assert.equal(B, FROZEN_B);
  assert.equal(localCanonical(P), FROZEN_P_LINE);
  assert.equal(localCanonical(JSON.parse(FROZEN_E_LINE)), FROZEN_E_LINE);
  assert.equal(encode(FROZEN_P_LINE).length, 354);
  assert.equal(encode(B).length, 102);
  assert.equal(encode(FROZEN_E_LINE).length, 246);

  // Independent transcript: A = H(C([P, B])); T from Q with A kept; E rebuilt then R; J/M from final bytes.
  const A = shaText(localCanonical([P, B]));
  const Q = structuredClone(P);
  Q.authoring.content_sha256 = A;
  const T = shaText(localCanonical(Q));
  const E = localCanonical({
    assets: [{ path: 'docs/engineering/tasks/PF-E1-FIX-A.task.json', role: 'task_package', sha256: T }],
    fixture_only: true, plan_version: 1, schema_version: 1, task_id: 'PF-E1-FIX-A',
  });
  assert.equal(E, FROZEN_E_LINE);
  const R = shaText(FROZEN_E_LINE);
  const finalP = structuredClone(Q);
  finalP.dispatch_contract.seal_sha256 = R;
  const taskV1 = localCanonical(finalP);
  const jV1 = shaText(taskV1);
  const jV2 = shaText(taskV1 + '\n');
  const bookFinal = insertDigest(B, A);
  const M = shaText(bookFinal);
  assert.deepEqual([A, T, R, jV1, jV2, M], [A0, T0, R0, J1, J2, M0]);
  assert.equal(encode(taskV1).length, 519);
  assert.equal(encode(bookFinal).length, 183);
  assert.equal(taskV1, FX.taskText);
  assert.equal(bookFinal, FX.bookText);
  assert.equal(FX.A, A0); assert.equal(FX.T, T0); assert.equal(FX.R, R0); assert.equal(FX.J, J1); assert.equal(FX.M, M0);

  // V1
  expectConsistent(inspectGuarded(baseInput(FX)), FX);
  // V2: exactly one extra 0x0A byte on the final package; M and R shared; its own J.
  const v2: Input = {
    profile: 'PF-E1-PAIR-1', task: encode(FX.taskText + '\n'), book: encode(FX.bookText), sealFragment: encode(FX.E),
    pins: { taskRaw: J2, bookRaw: M0, sealRaw: R0 },
  };
  expectConsistent(inspectGuarded(v2), FX, J2);
  assert.equal(v2.task[v2.task.length - 1], 0x0a);
  // Two distinct packages differ only by J; swapping pins rejects at PIN, never earlier.
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(FX.taskText + '\n'), book: encode(FX.bookText), sealFragment: encode(FX.E),
    pins: { taskRaw: J1, bookRaw: M0, sealRaw: R0 },
  }), 'PIN');
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(FX.taskText), book: encode(FX.bookText), sealFragment: encode(FX.E),
    pins: { taskRaw: J2, bookRaw: M0, sealRaw: R0 },
  }), 'PIN');
  // One more byte changes J only; the same V2 pins fail on a third variant.
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(FX.taskText + '\n\n'), book: encode(FX.bookText), sealFragment: encode(FX.E),
    pins: { taskRaw: J2, bookRaw: M0, sealRaw: R0 },
  }), 'PIN');
});

test('rebuilt positive with different id, version, body, extension fields and book trailing-LF variants', () => {
  const id = 'PF-E1-FIX-BETA-2';
  const n = 3;
  const P = baseP(id, n);
  P.repo.head = '0123456789abcdef0123456789abcdef01234567';
  P.extra = { note: ['x', 7], nested: { seal_sha256: 'keep', content_sha256: '保留' } };
  P.meta.order = [9, 1, 5];
  P.meta['01'] = 'leading-zero key is not a decimal index';
  (P as any)['01'] = 'top-level leading-zero key stays';
  const B = baseBook(id, n, '乙\ncontent_sha256: body\n\nsecond block\n---\ntail\n');
  const fx = buildFx(P, B);
  assert.notEqual(fx.A, A0);
  assert.notEqual(fx.T, T0);
  assert.notEqual(fx.R, R0);
  assert.notEqual(fx.J, J1);
  assert.notEqual(fx.M, M0);
  const result = inspectGuarded(frozenInput(fx));
  expectConsistent(result, fx);
  if (result.kind === 'consistent') {
    assert.equal(result.taskRaw, shaText(fx.taskText));
    assert.equal(result.bookRaw, shaText(fx.bookText));
    assert.equal(result.sealRaw, shaText(fx.E));
  }
  assert.ok(fx.E.includes('docs/engineering/tasks/' + id + '.task.json'));
  assert.ok(fx.E.includes('"plan_version":3'));
  assert.ok(fx.taskText.includes('"01":'));

  // Book with no trailing LF and with an extra trailing LF are both positive when the chain is rebuilt.
  const noTail = buildFx(P, B.slice(0, -1));
  expectConsistent(inspectGuarded(baseInput(noTail)), noTail);
  const extraTail = buildFx(P, B + '\n');
  expectConsistent(inspectGuarded(baseInput(extraTail)), extraTail);
  assert.notEqual(extraTail.M, noTail.M);
  assert.notEqual(extraTail.A, noTail.A);
});

test('FORMAT: profile, strict UTF-8, BOM, shared buffer, byte limits', () => {
  const base = baseInput(FX);
  expectRejected(inspectGuarded({ ...base, profile: 'PF-E1-PAIR-2' }), 'FORMAT');
  expectRejected(inspectGuarded({ ...base, profile: 'pf-e1-pair-1' }), 'FORMAT');
  expectRejected(inspectGuarded({ ...base, profile: '' }), 'FORMAT');

  // invalid UTF-8 in each of task, book and fragment
  for (const key of ['task', 'book', 'sealFragment'] as const) {
    const input = { ...base, [key]: Uint8Array.of(0x7b, 0xff, 0x7d) } as Input;
    expectRejected(inspectGuarded(input), 'FORMAT');
  }
  // BOM in each of task, book and fragment
  for (const key of ['task', 'book', 'sealFragment'] as const) {
    const original = base[key];
    const bytes = new Uint8Array(original.length + 3);
    bytes.set([0xef, 0xbb, 0xbf], 0);
    bytes.set(original, 3);
    expectRejected(inspectGuarded({ ...base, [key]: bytes } as Input), 'FORMAT');
  }
  // zero length and 262145 bytes in each input
  for (const key of ['task', 'book', 'sealFragment'] as const) {
    expectRejected(inspectGuarded({ ...base, [key]: new Uint8Array(0) } as Input), 'FORMAT');
    const text = key === 'task' ? FX.taskText : key === 'book' ? FX.bookText : FX.E;
    const over = encode(text + ' '.repeat(262145 - encode(text).length));
    assert.equal(over.length, 262145);
    expectRejected(inspectGuarded({ ...base, [key]: over } as Input), 'FORMAT');
  }
  // exactly 262144 bytes of task JSON whitespace padding is accepted (PIN carries its new J)
  const paddedText = FX.taskText + ' '.repeat(262144 - encode(FX.taskText).length);
  assert.equal(encode(paddedText).length, 262144);
  const paddedInput: Input = { ...base, task: encode(paddedText), pins: { ...base.pins, taskRaw: shaText(paddedText) } };
  expectConsistent(inspectGuarded(paddedInput), FX, shaText(paddedText));
  const overText = FX.taskText + ' '.repeat(262145 - encode(FX.taskText).length);
  expectRejected(inspectGuarded({ ...base, task: encode(overText), pins: { ...base.pins, taskRaw: shaText(overText) } }), 'FORMAT');

  // shared mutable backing buffer (SharedArrayBuffer) is rejected at FORMAT
  const sharedBytes = new Uint8Array(new SharedArrayBuffer(base.task.length));
  sharedBytes.set(base.task);
  expectRejected(inspectGuarded({ ...base, task: sharedBytes }), 'FORMAT');
});

test('FORMAT: narrow JSON lexeme, depth boundary, duplicates, index keys, surrogates, numbers', () => {
  const raw = FX.taskText;
  const injectTop = (s: string): string => raw.slice(0, 1) + s + ',' + raw.slice(1);
  const bad = (taskText: string): void => { expectRejected(inspectGuarded(withText(FX, { taskText: taskText })), 'FORMAT'); };

  bad('[]');
  bad(JSON.stringify(FROZEN_B));
  bad('null');
  bad(raw + ' x');
  bad(raw + '{}');
  bad('');
  bad('{"a":1,}');
  bad('{\'a\':1}');

  const injections = [
    '"id":"duplicate"',
    '"a":1,"\\u0061":2',
    '"bad":"\\uD800"',
    '"\\uDC00":1',
    '"neg":-0',
    '"frac":1.5',
    '"exp":1e2',
    '"big":9007199254740992',
    '"lead":01',
    '"plus":+1',
    '"badEscape":"\\q"',
    '"top":truefalse',
    '"1":2',
  ];
  for (const injection of injections) bad(injectTop(injection));
  // nested pure decimal index key and nested escaped duplicate key
  bad(raw.replace('"meta":{', '"meta":{"0":1,'));
  bad(raw.replace('"meta":{', '"meta":{"content_sha256":"dup",'));

  // depth: 14 arrays below the root object put the scalar at depth 16 (allowed);
  // 15 arrays put the scalar at depth 17 (rejected). Root object is level 1.
  let node: unknown = 1;
  for (let i = 0; i < 14; i += 1) node = [node];
  const P16 = baseP();
  (P16 as any).deep = node;
  const fx16 = buildFx(P16, baseBook());
  expectConsistent(inspectGuarded(baseInput(fx16)), fx16);
  const tooDeep = injectTop('"deep":' + '['.repeat(15) + '1' + ']'.repeat(15));
  bad(tooDeep);
  const tooDeepEmpty = injectTop('"deep":' + '['.repeat(16) + ']'.repeat(16));
  bad(tooDeepEmpty);
  // depth 16 valid even for an empty array at depth 16
  let emptyNode: unknown = [];
  for (let i = 0; i < 14; i += 1) emptyNode = [emptyNode];
  // root object(1) -> deep array at 2 ... outermost of 15 arrays is at 16 (empty), allowed
  const P16empty = baseP();
  (P16empty as any).deep = emptyNode;
  // 14 wrappers around [] gives 15 arrays deep; innermost [] sits at depth 16.
  const fx16e = buildFx(P16empty, baseBook());
  expectConsistent(inspectGuarded(baseInput(fx16e)), fx16e);
});

test('FORMAT: book front matter exactness and digest pointer presence/shape', () => {
  const fx = FX;
  const book = fx.bookText;
  const digestLine = 'content_sha256: ' + fx.A;
  const badBook = (bookText: string): void => { expectRejected(inspectGuarded(withText(fx, { bookText: bookText })), 'FORMAT'); };
  assert.ok(book.includes(digestLine + '\n'));

  // double digest line in front matter
  badBook(book.replace('---\n甲', digestLine + '\n---\n甲'));
  // CRLF and CR / NUL anywhere in the book
  badBook(book.split('\n').join('\r\n'));
  badBook(book + '\r');
  badBook(book + '\0');
  // no LF after the closing separator
  badBook(book.split('\n').slice(0, 6).join('\n'));
  // first-block line order changed
  badBook(book.replace('task: PF-E1-FIX-A\nplan_version: 1\n', 'plan_version: 1\ntask: PF-E1-FIX-A\n'));
  // trailing space on a front-matter line
  badBook(book.replace('task: PF-E1-FIX-A\n', 'task: PF-E1-FIX-A \n'));
  // extra line in the first block
  badBook(book.replace('plan_version: 1\n', 'plan_version: 1\nnote: extra\n'));
  // digest line removed from the first block
  badBook(book.replace(digestLine + '\n', ''));
  // digest shape wrong in the book
  badBook(book.replace(digestLine, 'content_sha256: ' + fx.A.toUpperCase()));
  badBook(book.replace(digestLine, 'content_sha256: ' + fx.A.slice(1)));
  badBook(book.replace(digestLine, 'content_sha256:' + fx.A));
  badBook(book.replace(digestLine, 'content_sha256: " ' + fx.A + ' "'));
  // leading junk, opening delimiter typo
  badBook('\n' + book);
  badBook(book.replace(/^---\n/, '--- \n'));
  // output_ref value outside fixture/<id>/v<n> grammar and non-canonical decimal
  badBook(book.replace('output_ref: fixture/PF-E1-FIX-A/v1', 'output_ref: else/PF-E1-FIX-A/v1'));
  badBook(book.replace('plan_version: 1\n', 'plan_version: 01\n'));

  // Package digest pointers: missing or malformed authoring.content_sha256 -> FORMAT
  const pkg = (mutate: (o: any) => void): void => {
    expectRejected(inspectGuarded(withText(fx, { taskText: taskMutation(fx, mutate) })), 'FORMAT');
  };
  pkg((o) => { delete o.authoring.content_sha256; });
  pkg((o) => { o.authoring.content_sha256 = fx.A.toUpperCase(); });
  pkg((o) => { o.authoring.content_sha256 = fx.A.slice(1); });
  pkg((o) => { o.authoring.content_sha256 = 123; });
  pkg((o) => { o.authoring.content_sha256 = null; });
  pkg((o) => { o.authoring.content_sha256 = fx.A + '0'; });
  // missing or malformed dispatch_contract.seal_sha256 -> FORMAT
  pkg((o) => { delete o.dispatch_contract.seal_sha256; });
  pkg((o) => { o.dispatch_contract.seal_sha256 = 'g'.repeat(64); });
  pkg((o) => { o.dispatch_contract.seal_sha256 = fx.R.slice(1); });
  pkg((o) => { o.dispatch_contract.seal_sha256 = fx.R.toUpperCase(); });
  pkg((o) => { o.dispatch_contract.seal_sha256 = false; });
  pkg((o) => { o.dispatch_contract.seal_sha256 = 42; });
});

test('IDENTITY: bindings, authoring, dispatch contract, book cross-binding', () => {
  const fx = FX;
  const mutate = (fn: (o: any) => void): void => {
    expectRejected(inspectGuarded(withText(fx, { taskText: taskMutation(fx, fn) })), 'IDENTITY');
  };

  mutate((o) => { o.projection_profile = 'PF-E1-PAIR-2'; });
  mutate((o) => { o.projection_profile = 'PF-E1-PAIR-1 '; });
  mutate((o) => { delete o.projection_profile; });
  mutate((o) => { o.id = 'PF-E1-FIX-a'; });
  mutate((o) => { o.id = 'PF-E1-FIX-'; });
  mutate((o) => { o.id = 'PF-E1-FIX-' + 'A'.repeat(118); }); // 129 characters
  mutate((o) => { o.id = 7; });
  mutate((o) => { o.plan_version = 0; });
  mutate((o) => { o.plan_version = -1; });
  mutate((o) => { o.plan_version = 2; });
  mutate((o) => { o.repo.head = 'a'.repeat(39); });
  mutate((o) => { o.repo.head = 'A'.repeat(40); });
  mutate((o) => { o.repo.head = 'g'.repeat(40); });
  mutate((o) => { delete o.repo; });
  mutate((o) => { o.repo = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'; });

  // legacy and authoring binding errors
  mutate((o) => { delete o.authoring; });
  mutate((o) => { delete o.authoring; o.legacy_fields = 1; });
  mutate((o) => { o.authoring = 'Astra'; });
  mutate((o) => { o.authoring = null; });
  mutate((o) => { o.authoring = []; });
  mutate((o) => { o.authoring.seat = 'Drafter'; });
  mutate((o) => { o.authoring.seat = ''; });
  mutate((o) => { o.authoring.output_ref = 'fixture/PF-E1-FIX-A/v2'; });
  mutate((o) => { o.authoring.output_ref = 'other/PF-E1-FIX-A/v1'; });
  mutate((o) => { o.authoring.output_ref = 'fixture/PF-E1-FIX-B/v1'; });
  mutate((o) => { o.authoring.output_ref = 42; });
  mutate((o) => { o.authoring.extra = 'x'; });
  mutate((o) => { o.authoring.waiver = { approval_ref: 'fixture-approval', reason: 'synthetic waiver', substitute: 'Astra' }; });
  mutate((o) => {
    o.authoring.seat = 'Drafter';
    o.authoring.waiver = { approval_ref: 'fixture-approval', reason: 'synthetic waiver', substitute: 'Drafter' };
  });

  // dispatch_contract binding errors (seal_sha256 presence/shape is already covered as FORMAT)
  mutate((o) => { o.dispatch_contract.seal_path = 'other.seal'; });
  mutate((o) => { o.dispatch_contract.seal_path = 'fixture.seal '; });
  mutate((o) => { o.dispatch_contract.seal_path = './fixture.seal'; });
  mutate((o) => { o.dispatch_contract.seal_path = 42; });
  mutate((o) => { o.dispatch_contract.schema_version = 2; });
  mutate((o) => { o.dispatch_contract.schema_version = 0; });
  mutate((o) => { o.dispatch_contract.plan_version = 2; });
  mutate((o) => { o.dispatch_contract.plan_version = 0; });
  mutate((o) => { delete o.dispatch_contract; });
  mutate((o) => { o.dispatch_contract = null; });
  mutate((o) => { o.dispatch_contract = []; });

  // book cross-binding errors (book syntax remains FORMAT-valid; only the binding differs)
  const badBook = (bookText: string): void => { expectRejected(inspectGuarded(withText(fx, { bookText: bookText })), 'IDENTITY'); };
  badBook(fx.bookText.replace('task: PF-E1-FIX-A', 'task: PF-E1-FIX-B'));
  badBook(fx.bookText.replace('plan_version: 1\n', 'plan_version: 2\n'));
  badBook(fx.bookText.replace('output_ref: fixture/PF-E1-FIX-A/v1', 'output_ref: fixture/PF-E1-FIX-A/v2'));
  badBook(fx.bookText.replace('output_ref: fixture/PF-E1-FIX-A/v1', 'output_ref: fixture/PF-E1-FIX-B/v1'));
  // unknown package version only (caller profile still matches): reaches IDENTITY, not FORMAT
  mutate((o) => { o.projection_profile = 'PF-E1-PAIR-1-X'; });
});

test('AUTHOR: unilateral/paired declarations, canonical coverage, planning digest substitution', () => {
  const fx = FX;
  const withPkg = (digest: string): Input => {
    const o = JSON.parse(fx.taskText);
    o.authoring.content_sha256 = digest;
    return withText(fx, { taskText: JSON.stringify(o) });
  };
  const withBook = (digest: string): Input => withText(fx, { bookText: fx.bookText.replace(fx.A, digest) });

  expectRejected(inspectGuarded(withPkg('0'.repeat(64))), 'AUTHOR');
  expectRejected(inspectGuarded(withBook('0'.repeat(64))), 'AUTHOR');
  expectRejected(inspectGuarded({
    task: encode(taskMutation(fx, (o) => { o.authoring.content_sha256 = '1'.repeat(64); })),
    book: encode(fx.bookText.replace(fx.A, '1'.repeat(64))),
    profile: 'PF-E1-PAIR-1',
    sealFragment: encode(fx.E),
    pins: baseInput(fx).pins,
  }), 'AUTHOR');

  expectRejected(inspectGuarded(withText(fx, { taskText: taskMutation(fx, (o) => { o.meta.order = [1, 2]; }) })), 'AUTHOR');
  expectRejected(inspectGuarded(withText(fx, { taskText: taskMutation(fx, (o) => { o.meta.content_sha256 = '保留2'; }) })), 'AUTHOR');
  expectRejected(inspectGuarded(withText(fx, { taskText: taskMutation(fx, (o) => { o.meta.seal_sha256 = 'kept'; }) })), 'AUTHOR');
  expectRejected(inspectGuarded(withText(fx, { bookText: fx.bookText.replace('content_sha256: body', 'content_sha256: BODY') })), 'AUTHOR');
  expectRejected(inspectGuarded(withText(fx, { bookText: fx.bookText + '---\nblock: two\n' })), 'AUTHOR');
  assert.ok(fx.bookText.endsWith('\n'));
  expectRejected(inspectGuarded(withText(fx, { bookText: fx.bookText.slice(0, -1) })), 'AUTHOR');
  expectRejected(inspectGuarded(withText(fx, { bookText: fx.bookText.replace('甲', '乙') })), 'AUTHOR');

  // Replace BOTH declarations with the planning self-digest: the pair still fails AUTHOR.
  const planning = canonicalPlanningPackageDigest(fx.taskText);
  assert.equal(planning.length, 64);
  assert.notEqual(planning, fx.A);
  expectRejected(inspectGuarded({
    task: encode(taskMutation(fx, (o) => { o.authoring.content_sha256 = planning; })),
    book: encode(fx.bookText.replace(fx.A, planning)),
    profile: 'PF-E1-PAIR-1',
    sealFragment: encode(fx.E),
    pins: baseInput(fx).pins,
  }), 'AUTHOR');
});

test('ASSET: recomputed A with stale asset rejects ASSET; refreshed fragment rejects POINTER; new pins consistent', () => {
  const P2 = baseP();
  P2.meta.order = [1, 2];
  const B = baseBook();
  const A2 = shaText(localCanonical([P2, B]));
  const Q2 = structuredClone(P2);
  Q2.authoring.content_sha256 = A2;
  const T2 = shaText(localCanonical(Q2));
  assert.notEqual(A2, A0);
  assert.notEqual(T2, T0);
  // Recompute A (package and book declarations updated) but keep the stale asset fragment (old T) and old pointer.
  const task2 = structuredClone(Q2);
  task2.dispatch_contract.seal_sha256 = R0;
  const book2 = insertDigest(B, A2);
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(localCanonical(task2)), book: encode(book2), sealFragment: encode(FROZEN_E_LINE),
    pins: baseInput(FX).pins,
  }), 'ASSET');

  // Updating the fragment asset digest to the new T gives canonical E2, but the old pointer still holds R0.
  const oldE = JSON.parse(FROZEN_E_LINE);
  const E2 = localCanonical({
    assets: [{ path: oldE.assets[0].path, role: oldE.assets[0].role, sha256: T2 }],
    fixture_only: true, plan_version: 1, schema_version: 1, task_id: 'PF-E1-FIX-A',
  });
  assert.notEqual(shaText(E2), R0);
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(localCanonical(task2)), book: encode(book2), sealFragment: encode(E2),
    pins: baseInput(FX).pins,
  }), 'POINTER');

  // Build the full new chain; old pins reject at PIN and the full new fixture is consistent.
  const fx2 = buildFx(P2, B);
  assert.equal(fx2.A, A2);
  assert.equal(fx2.T, T2);
  assert.equal(fx2.E, E2);
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(fx2.taskText), book: encode(fx2.bookText), sealFragment: encode(fx2.E),
    pins: { taskRaw: J1, bookRaw: M0, sealRaw: R0 },
  }), 'PIN');
  expectConsistent(inspectGuarded(baseInput(fx2)), fx2);
});

test('ASSET: fragment must be byte-exact canonical E (role/path/version/id/sha/count/extra/whitespace/duplicates)', () => {
  const base = baseInput(FX);
  const check = (fragmentText: string): void => {
    expectRejected(inspectGuarded({ ...base, sealFragment: encode(fragmentText) }), 'ASSET');
  };
  const mutated = (fn: (c: any) => void): string => {
    const c = JSON.parse(FROZEN_E_LINE);
    fn(c);
    return JSON.stringify(c);
  };

  check(mutated((c) => { c.assets[0].path = 'docs/engineering/tasks/PF-E1-FIX-B.task.json'; }));
  check(mutated((c) => { c.assets[0].path = '/docs/engineering/tasks/PF-E1-FIX-A.task.json'; }));
  check(mutated((c) => { c.assets[0].role = 'probe'; }));
  check(mutated((c) => { c.assets[0].role = 'task_book'; }));
  check(mutated((c) => { delete c.assets[0].role; }));
  check(mutated((c) => { c.plan_version = 2; }));
  check(mutated((c) => { c.task_id = 'PF-E1-FIX-B'; }));
  check(mutated((c) => { c.schema_version = 2; }));
  check(mutated((c) => { c.fixture_only = false; }));
  check(mutated((c) => { c.assets[0].sha256 = '0'.repeat(64); }));
  check(mutated((c) => { c.assets[0].sha256 = T0.slice(1); }));
  check(mutated((c) => { delete c.fixture_only; }));
  check(mutated((c) => { delete c.assets; }));
  check(mutated((c) => { c.assets = []; }));
  check(mutated((c) => { c.assets.push(structuredClone(c.assets[0])); }));
  check(mutated((c) => {
    const second = structuredClone(c.assets[0]);
    second.path = 'docs/engineering/tasks/extra.task.json';
    c.assets.push(second);
  }));
  check(mutated((c) => { c.assets[0].extra = true; }));
  check(mutated((c) => { delete c.assets[0].sha256; }));
  check(mutated((c) => { c.extra = 'x'; }));
  check(mutated((c) => { delete c.plan_version; }));

  // byte-level differences that still encode the same JSON value
  check(FROZEN_E_LINE + '\n');
  check(FROZEN_E_LINE + ' ');
  check(' ' + FROZEN_E_LINE);
  check(FROZEN_E_LINE.replace(':', ': '));
  check(FROZEN_E_LINE.replace(':', ' :'));
  check(FROZEN_E_LINE.replace('"fixture_only":true', '"fixture_only":true,"fixture_only":true'));
  check(FROZEN_E_LINE.replace('"plan_version":1', '"plan_version":1.0'));
  check(FROZEN_E_LINE.replace('docs/engineering', 'docs\\u002fengineering'));
  check(FROZEN_E_LINE + '\r\n');
  const c = JSON.parse(FROZEN_E_LINE);
  const reordered = JSON.stringify({
    task_id: c.task_id, schema_version: c.schema_version, plan_version: c.plan_version,
    fixture_only: c.fixture_only,
    assets: [{ sha256: c.assets[0].sha256, role: c.assets[0].role, path: c.assets[0].path }],
  });
  assert.notEqual(reordered, FROZEN_E_LINE);
  check(reordered);
  check('not json');
  check('{}');
  check('[]');
  check(FROZEN_B);
});

test('POINTER: pointer-only change rejects while A/T are independent of R; raw fragment change stops at ASSET', () => {
  const fx = FX;
  const tampered = JSON.parse(fx.taskText);
  tampered.dispatch_contract.seal_sha256 = '0'.repeat(64);
  const taskText = JSON.stringify(tampered);
  assert.notEqual(taskText, fx.taskText);
  assert.notEqual(shaText(taskText), J1);

  // Independent recomputation: A and T do not depend on the seal pointer.
  const P = JSON.parse(fx.taskText);
  delete P.authoring.content_sha256;
  delete P.dispatch_contract.seal_sha256;
  assert.equal(shaText(localCanonical([P, fx.B])), A0);
  const Q = JSON.parse(fx.taskText);
  delete Q.dispatch_contract.seal_sha256;
  assert.equal(shaText(localCanonical(Q)), T0);
  const Qbad = JSON.parse(taskText);
  delete Qbad.dispatch_contract.seal_sha256;
  assert.equal(shaText(localCanonical(Qbad)), T0);

  // Only the pointer changed: A, T and the canonical fragment are unchanged, so POINTER is the first failure.
  expectRejected(inspectGuarded(withText(fx, { taskText: taskText })), 'POINTER');
  // Restoring only the pointer returns the consistent original (the fragment still carries R0).
  const repaired = JSON.parse(taskText);
  repaired.dispatch_contract.seal_sha256 = shaText(FROZEN_E_LINE);
  assert.equal(JSON.stringify(repaired), fx.taskText);
  expectConsistent(inspectGuarded(withText(fx, { taskText: JSON.stringify(repaired) })), fx);
  // Another wrong 64-hex pointer is also POINTER.
  const tampered2 = JSON.parse(fx.taskText);
  tampered2.dispatch_contract.seal_sha256 = shaText('other seal pointer');
  expectRejected(inspectGuarded(withText(fx, { taskText: JSON.stringify(tampered2) })), 'POINTER');

  // Changing raw fragment bytes while A/T stay fixed: ASSET is byte-exact and precedes POINTER.
  expectRejected(inspectGuarded({ ...baseInput(fx), sealFragment: encode(FROZEN_E_LINE + '\n') }), 'ASSET');

  // A rebuilt chain with a different body and the OLD pointer in the package: fragment matches new T, so POINTER fails.
  const fxB = buildFx(baseP(), baseBook('PF-E1-FIX-A', 1, '乙\ncontent_sha256: body\n'));
  assert.notEqual(fxB.T, T0);
  assert.notEqual(fxB.R, R0);
  const stalePointer = JSON.parse(fxB.taskText);
  stalePointer.dispatch_contract.seal_sha256 = R0;
  expectRejected(inspectGuarded(withText(fxB, { taskText: JSON.stringify(stalePointer) })), 'POINTER');
  // With the matching pointer and pins the rebuilt fixture is consistent.
  expectConsistent(inspectGuarded(baseInput(fxB)), fxB);
});

test('PIN: independent pins, missing/invalid pins, key reorder, full-chain rebuild', () => {
  const fx = FX;
  const base = baseInput(fx);
  for (const field of ['taskRaw', 'bookRaw', 'sealRaw'] as const) {
    expectRejected(inspectGuarded({ ...base, pins: { ...base.pins, [field]: '0'.repeat(64) } }), 'PIN');
    expectRejected(inspectGuarded({ ...base, pins: { ...base.pins, [field]: 'Z'.repeat(64) } }), 'PIN');
    expectRejected(inspectGuarded({ ...base, pins: { ...base.pins, [field]: base.pins[field].toUpperCase() } }), 'PIN');
    expectRejected(inspectGuarded({ ...base, pins: { ...base.pins, [field]: base.pins[field] + '0' } }), 'PIN');
    const missing: any = { ...base.pins };
    delete missing[field];
    expectRejected(inspectGuarded({ ...base, pins: missing }), 'PIN');
  }
  expectRejected(inspectGuarded({ ...base, pins: undefined as any }), 'PIN');
  expectRejected(inspectGuarded({ ...base, pins: null as any }), 'PIN');
  expectRejected(inspectGuarded({ ...base, pins: {} as any }), 'PIN');
  expectRejected(inspectGuarded({ ...base, pins: [] as any }), 'PIN');
  const thrownPins: any = { profile: base.profile, task: base.task, book: base.book, sealFragment: base.sealFragment };
  Object.defineProperty(thrownPins, 'pins', { enumerable: true, get() { throw new Error('pins getter failure'); } });
  expectRejected(inspectE1Projection(thrownPins), 'PIN');

  // JSON key reordering: same canonical P/T, same fragment/R, different raw J -> only the retained J pin fails.
  const o = JSON.parse(fx.taskText);
  const reordered = JSON.stringify({
    repo: o.repo,
    projection_profile: o.projection_profile,
    plan_version: o.plan_version,
    meta: { order: o.meta.order, seal_sha256: o.meta.seal_sha256, content_sha256: o.meta.content_sha256 },
    id: o.id,
    dispatch_contract: {
      seal_path: o.dispatch_contract.seal_path,
      seal_sha256: o.dispatch_contract.seal_sha256,
      schema_version: o.dispatch_contract.schema_version,
      plan_version: o.dispatch_contract.plan_version,
    },
    authoring: { seat: o.authoring.seat, output_ref: o.authoring.output_ref, content_sha256: o.authoring.content_sha256 },
  });
  assert.notEqual(reordered, fx.taskText);
  const Pr = JSON.parse(reordered);
  delete Pr.authoring.content_sha256;
  delete Pr.dispatch_contract.seal_sha256;
  assert.equal(shaText(localCanonical([Pr, fx.B])), A0);
  const Qr = JSON.parse(reordered);
  delete Qr.dispatch_contract.seal_sha256;
  assert.equal(shaText(localCanonical(Qr)), T0);
  const Jre = shaText(reordered);
  assert.notEqual(Jre, J1);
  expectRejected(inspectGuarded(withText(fx, { taskText: reordered })), 'PIN');
  expectConsistent(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(reordered), book: encode(fx.bookText), sealFragment: encode(fx.E),
    pins: { ...base.pins, taskRaw: Jre },
  }), fx, Jre);

  // Body changed by one CJK character; redo the whole A -> T -> R -> J/M chain, reuse old pins.
  const fx2 = buildFx(baseP(), baseBook('PF-E1-FIX-A', 1, '乙\ncontent_sha256: body\n'));
  assert.notEqual(fx2.A, A0);
  assert.notEqual(fx2.T, T0);
  assert.notEqual(fx2.R, R0);
  assert.notEqual(fx2.J, J1);
  assert.notEqual(fx2.M, M0);
  expectRejected(inspectGuarded({ ...baseInput(fx2), pins: base.pins }), 'PIN');
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(fx2.taskText), book: encode(fx2.bookText), sealFragment: encode(fx2.E),
    pins: { taskRaw: fx2.J, bookRaw: M0, sealRaw: fx2.R },
  }), 'PIN');
  expectRejected(inspectGuarded({
    profile: 'PF-E1-PAIR-1', task: encode(fx2.taskText), book: encode(fx2.bookText), sealFragment: encode(fx2.E),
    pins: { taskRaw: fx2.J, bookRaw: fx2.M, sealRaw: R0 },
  }), 'PIN');
  expectConsistent(inspectGuarded(baseInput(fx2)), fx2);
});

test('result shapes and input discipline: exact keys, frozen/proxy inputs, no caching, pins read only at PIN', () => {
  const fx = FX;
  const ok = inspectE1Projection(frozenInput(fx));
  expectConsistent(ok, fx);
  assert.deepEqual(Object.keys(ok).sort(), ['authorSha256', 'bookRaw', 'fixtureOnly', 'kind', 'releaseAuthorized', 'sealRaw', 'taskProjectionSha256', 'taskRaw']);

  const writes: string[] = [];
  const proxy = new Proxy(frozenInput(fx), {
    set(_target, prop) { writes.push('set:' + String(prop)); throw new Error('attempted write'); },
    defineProperty(_target, prop) { writes.push('define:' + String(prop)); throw new Error('attempted define'); },
    deleteProperty(_target, prop) { writes.push('delete:' + String(prop)); throw new Error('attempted delete'); },
  });
  const viaProxy = inspectE1Projection(proxy);
  expectConsistent(viaProxy, fx);
  assert.deepEqual(writes, []);

  // No pins access before the PIN layer: a pins getter records access.
  const pinsReads = { count: 0 };
  const lazyInput = (taskText: string): Input => {
    const input = withText(fx, { taskText: taskText });
    pinsReads.count = 0;
    const copy: any = { profile: input.profile, task: input.task, book: input.book, sealFragment: input.sealFragment };
    Object.defineProperty(copy, 'pins', { enumerable: true, configurable: true, get() { pinsReads.count += 1; return input.pins; } });
    return copy;
  };
  // FORMAT (bad profile)
  const formatInput: any = lazyInput(fx.taskText);
  formatInput.profile = 'BAD';
  expectRejected(inspectE1Projection(formatInput), 'FORMAT');
  assert.equal(pinsReads.count, 0);
  // IDENTITY
  const identityTask = taskMutation(fx, (o) => { o.projection_profile = 'PF-E1-PAIR-2'; });
  expectRejected(inspectE1Projection(lazyInput(identityTask)), 'IDENTITY');
  assert.equal(pinsReads.count, 0);
  // AUTHOR
  const authorTask = taskMutation(fx, (o) => { o.authoring.content_sha256 = '0'.repeat(64); });
  expectRejected(inspectE1Projection(lazyInput(authorTask)), 'AUTHOR');
  assert.equal(pinsReads.count, 0);
  // ASSET
  const assetInput: any = lazyInput(fx.taskText);
  assetInput.sealFragment = encode('not json');
  expectRejected(inspectE1Projection(assetInput), 'ASSET');
  assert.equal(pinsReads.count, 0);
  // POINTER
  const pointerTask = taskMutation(fx, (o) => { o.dispatch_contract.seal_sha256 = '0'.repeat(64); });
  expectRejected(inspectE1Projection(lazyInput(pointerTask)), 'POINTER');
  assert.equal(pinsReads.count, 0);
  // PIN and success do read pins
  const pinTask = taskMutation(fx, (o) => { o.id = 'PF-E1-FIX-B'; });
  expectRejected(inspectE1Projection(lazyInput(pinTask)), 'IDENTITY');
  assert.equal(pinsReads.count, 0);
  expectConsistent(inspectE1Projection(lazyInput(fx.taskText)), fx);
  assert.ok(pinsReads.count >= 1);
  const badPinInput: any = lazyInput(fx.taskText);
  Object.defineProperty(badPinInput, 'pins', { enumerable: true, configurable: true, get() { pinsReads.count += 1; return { taskRaw: J2, bookRaw: fx.M, sealRaw: fx.R }; } });
  pinsReads.count = 0;
  expectRejected(inspectE1Projection(badPinInput), 'PIN');
  assert.ok(pinsReads.count >= 1);

  // No caching: the same array object reused after an in-place change must be re-read.
  const mutable = baseInput(fx);
  expectConsistent(inspectE1Projection(mutable), fx);
  mutable.task[0] = 0x20; // no longer starts with '{'
  const afterMutation = inspectE1Projection(mutable);
  expectRejected(afterMutation, 'FORMAT');
});

test('static purity: allowed imports only, no forbidden APIs or clock/env, and no entry references', () => {
  const sourceUrl = new URL('../src/core/e1-projection.ts', import.meta.url);
  const source = readFileSync(sourceUrl, 'utf8');
  const imports = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual(imports, ['node:crypto', './authoring.ts', './authoring-source-evidence.ts']);
  const forbidden = [
    'node:fs', 'node:child_process', 'child_process', 'node:net', 'node:http', 'node:https', 'node:os',
    'node:worker_threads', 'worker_threads', 'process.env', 'process.', 'console.', 'Date', 'Math.random',
    'fetch(', 'setTimeout', 'setInterval', 'require(', 'import(', 'readFile', 'writeFile', 'navigator',
  ];
  for (const token of forbidden) {
    assert.equal(source.includes(token), false, 'forbidden token in e1-projection.ts: ' + token);
  }
  const exportsFound = [...source.matchAll(/export\s+(?:type|interface|function|const|class)\s+([A-Za-z0-9_]+)/g)].map((m) => m[1]);
  assert.deepEqual(exportsFound.sort(), ['E1ProjectionInput', 'E1ProjectionRejectionCode', 'ProjectionResult', 'inspectE1Projection']);

  // No existing src file references the new module/function: it is not wired into any entry point.
  const srcUrl = new URL('../src/', import.meta.url);
  const entries = readdirSync(srcUrl, { recursive: true, encoding: 'utf8' });
  const hits: string[] = [];
  for (const entry of entries) {
    if (!entry.endsWith('.ts')) continue;
    if (entry === 'core/e1-projection.ts') continue;
    const text = readFileSync(new URL(entry, srcUrl), 'utf8');
    if (text.includes('e1-projection') || text.includes('inspectE1Projection')) hits.push(entry);
  }
  assert.deepEqual(hits, []);

  // The new module is not part of any CLI command file and no package.json script was changed for it.
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(JSON.stringify(pkg).includes('e1-projection'), false);
});
