import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateAuthoring} from '../src/core/authoring.ts';
import {compareE1Originals} from '../src/core/e1-originals.ts';
import {
  canonicalAuthoringTaskBookDigest,
  canonicalPlanningPackageDigest,
  checkSyntheticAuthoringSource,
} from '../src/core/authoring-source-evidence.ts';

const FREEZE = {
  "generatedAtUtc": "2026-12-20T12:35:58.583Z",
  "method": "independent node:crypto sha256; canonicalPlanningPackageDigest for planning; keys constructed in fixed order; no compareE1Originals call",
  "vectors": {
    "A": {
      "label": "A",
      "task": "{\n  \"id\": \"PF-E1-ORIGINALS-A\",\n  \"title\": \"甲组·历史 Astra 规划材料\",\n  \"objective\": \"用合成的历史规划书甲核对原始字节、规划自摘要与外部预期。\",\n  \"plan_version\": 1,\n  \"repo\": {\n    \"head\": \"ee2c67a2300b9a07b9e92901f11633e5393d32ef\",\n    \"tree\": \"d2e62ce152d5faa3d2f2592ca4f08c6db18e414a\"\n  },\n  \"authoring\": {\n    \"seat\": \"Astra\",\n    \"output_ref\": \"session-alpha-7f3c/PF-E1-ORIGINALS-A/v1\",\n    \"content_sha256\": \"ced4c6631d85f72083025b6f65e7adfe355b34ceaa1f9465ad7e58b30b9bd2e6\"\n  },\n  \"notes\": [\n    \"本包为自建合成向量，不是签发、受理或发布记录。\",\n    \"正文保留汉字、标点与换行，绝不由待测实现反填。\"\n  ]\n}\n",
      "book": "---\ntitle: \"甲组·历史 Astra 规划书\"\ndoc_type: task\nstatus: PREPARED\nauthor: Astra\nrole: builder\nplan_version: 1\nverified_against: ee2c67a2300b9a07b9e92901f11633e5393d32ef\nauthoring:\n  seat: Astra\n  output_ref: session-alpha-7f3c/PF-E1-ORIGINALS-A/v1\n  content_sha256: ced4c6631d85f72083025b6f65e7adfe355b34ceaa1f9465ad7e58b30b9bd2e6\n---\n\n# 甲组·历史 Astra 规划书\n\n本文件只服务 PF-E1-ORIGINALS-01 的合成测试，不是历史原件、签发、批准或发布记录。\n\n正文中的同名行不属于首块，不应参与 authoring 声明解析：\n\nauthoring:\n  seat: 正文同名值\n  output_ref: 正文/同名/引用\n  content_sha256: 0000000000000000000000000000000000000000000000000000000000000000\nverified_against: ffffffffffffffffffffffffffffffffffffffff\nplan_version: 9\n\n甲组结束，保留中文标点。\n",
      "note": "作者说明甲（合成）：只比对原始字节，不解释正文，也不是签发记录。\n",
      "expected": {
        "profile": "astra-planning-v1",
        "taskId": "PF-E1-ORIGINALS-A",
        "planVersion": 1,
        "outputRef": "session-alpha-7f3c/PF-E1-ORIGINALS-A/v1",
        "head": "ee2c67a2300b9a07b9e92901f11633e5393d32ef",
        "tree": "d2e62ce152d5faa3d2f2592ca4f08c6db18e414a",
        "planningSha256": "ced4c6631d85f72083025b6f65e7adfe355b34ceaa1f9465ad7e58b30b9bd2e6",
        "task": {
          "bytes": 696,
          "sha256": "f2f45bd87f2c1ed024326e3ab35169df7466fd0f61403a021bc7b8dc8676da09"
        },
        "book": {
          "bytes": 837,
          "sha256": "38b1505acaf7043130582dc8703bffb950ccb43049b3997e5675031c957957fb"
        },
        "note": {
          "bytes": 97,
          "sha256": "90db33f6d7eda583e613c0e1b69267eb86a6ef1ba4a469b73eca7a708d9a769d"
        }
      },
      "metadata": {
        "planningSha256": "ced4c6631d85f72083025b6f65e7adfe355b34ceaa1f9465ad7e58b30b9bd2e6",
        "jointSha256": "2ba1d8ccc316d576ce45ccd03867878eb4507234b0db3290a5fbc344ef01bcc2",
        "taskBytes": 696,
        "bookBytes": 837,
        "noteBytes": 97,
        "head": "ee2c67a2300b9a07b9e92901f11633e5393d32ef",
        "tree": "d2e62ce152d5faa3d2f2592ca4f08c6db18e414a",
        "session": "session-alpha-7f3c",
        "taskId": "PF-E1-ORIGINALS-A"
      }
    },
    "B": {
      "label": "B",
      "task": "{\n  \"id\": \"PF-E1-ORIGINALS-B\",\n  \"title\": \"乙组·历史 Astra 规划材料\",\n  \"objective\": \"用另一份合成的历史规划书乙核对不同会话、标题与起草基线。\",\n  \"plan_version\": 1,\n  \"repo\": {\n    \"head\": \"0f7e207d0dd0c772c71493419e793700ceb44e55\",\n    \"tree\": \"fb853a999cdeae8e8a28c40cbda71614d5043b9e\"\n  },\n  \"authoring\": {\n    \"seat\": \"Astra\",\n    \"output_ref\": \"session-beta-91d2/PF-E1-ORIGINALS-B/v1\",\n    \"content_sha256\": \"b1a875efa844e774c7c66ed5583ecef320eb6df8b30d1a05b7c67a69b4900782\"\n  },\n  \"notes\": [\n    \"乙组与甲组独立，不共享会话、标题、基线或中文正文。\",\n    \"此包本身不含任何真实任务或批准材料。\"\n  ]\n}\n",
      "book": "---\ntitle: \"乙组·历史 Astra 规划书\"\ndoc_type: task\nstatus: PREPARED\nauthor: Astra\nrole: builder\nplan_version: 1\nverified_against: 0f7e207d0dd0c772c71493419e793700ceb44e55\nauthoring:\n  seat: Astra\n  output_ref: session-beta-91d2/PF-E1-ORIGINALS-B/v1\n  content_sha256: b1a875efa844e774c7c66ed5583ecef320eb6df8b30d1a05b7c67a69b4900782\n---\n\n# 乙组·历史 Astra 规划书\n\n乙组正文与甲组不同：本文件同样是自建合成材料，而非任何历史批准。\n\n正文同名行仅作负向演示：\n\nplan_version: 2\nverified_against: eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee\nauthoring:\n  seat: 乙组正文\n  output_ref: 乙组/正文/引用\n  content_sha256: 1111111111111111111111111111111111111111111111111111111111111111\n\n乙组结束，中文正文另存。\n",
      "note": "作者说明乙（合成）：另一份独立说明，仅用于本次合成比对。\n",
      "expected": {
        "profile": "astra-planning-v1",
        "taskId": "PF-E1-ORIGINALS-B",
        "planVersion": 1,
        "outputRef": "session-beta-91d2/PF-E1-ORIGINALS-B/v1",
        "head": "0f7e207d0dd0c772c71493419e793700ceb44e55",
        "tree": "fb853a999cdeae8e8a28c40cbda71614d5043b9e",
        "planningSha256": "b1a875efa844e774c7c66ed5583ecef320eb6df8b30d1a05b7c67a69b4900782",
        "task": {
          "bytes": 686,
          "sha256": "a8d159ff7beed88adf346f6bdca1b43bf89e590d89969c2c9323b0be4f26c4fb"
        },
        "book": {
          "bytes": 778,
          "sha256": "20decbb9b8fc7f839f1e061d5d4d3403867b49bd842eafc5438837e8e5237b4b"
        },
        "note": {
          "bytes": 85,
          "sha256": "3de7516d6f500b1b2223207b2a361949ba551cbd70da7bfb953eaa74cd309411"
        }
      },
      "metadata": {
        "planningSha256": "b1a875efa844e774c7c66ed5583ecef320eb6df8b30d1a05b7c67a69b4900782",
        "jointSha256": "1dacad7969afe1e0c80f12a9b772d2b8f7d429efa206371242331683a3cbe1a4",
        "taskBytes": 686,
        "bookBytes": 778,
        "noteBytes": 85,
        "head": "0f7e207d0dd0c772c71493419e793700ceb44e55",
        "tree": "fb853a999cdeae8e8a28c40cbda71614d5043b9e",
        "session": "session-beta-91d2",
        "taskId": "PF-E1-ORIGINALS-B"
      }
    }
  }
} as const;
const FROZEN = FREEZE.vectors;
const VECTOR_KEYS = ['A', 'B'] as const;
type VectorKey = (typeof VECTOR_KEYS)[number];
type Vector = (typeof FROZEN)[VectorKey];

interface Expected {
  profile: string;
  taskId: string;
  planVersion: number;
  outputRef: string;
  head: string;
  tree: string;
  planningSha256: string;
  task: {bytes: number; sha256: string};
  book: {bytes: number; sha256: string};
  note: {bytes: number; sha256: string};
}
interface Raw {task: Uint8Array; book: Uint8Array; note: Uint8Array}
type Part = 'task' | 'book' | 'note';
type Outcome = ReturnType<typeof compareE1Originals>;

const MATCH = Object.freeze({
  kind: 'material-match' as const,
  materialOnly: true as const,
  jointVerified: false as const,
  releaseAuthorized: false as const,
});
function reject(reason: string) {
  return {
    kind: 'reject' as const,
    reason,
    materialOnly: true as const,
    jointVerified: false as const,
    releaseAuthorized: false as const,
  };
}
const PARTS: readonly Part[] = ['task', 'book', 'note'];
const ENC = new TextEncoder();
function textBytes(text: string): Uint8Array {return ENC.encode(text);}
function sha256Hex(bytes: Uint8Array): string {return createHash('sha256').update(bytes).digest('hex');}
function cloneExpected(value: Expected | Vector['expected']): Expected {return structuredClone(value) as unknown as Expected;}
function validRaw(v: Vector): Raw {return {task: textBytes(v.task), book: textBytes(v.book), note: textBytes(v.note)};}
function cloneRaw(raw: Raw): Raw {return {task: raw.task.slice(), book: raw.book.slice(), note: raw.note.slice()};}
function rawWith(v: Vector, part: Part, bytes: Uint8Array): Raw {return {...validRaw(v), [part]: bytes};}
function fingerprint(bytes: Uint8Array): {bytes: number; sha256: string} {
  return {bytes: bytes.byteLength, sha256: sha256Hex(bytes)};
}
function expectedForRaw(v: Vector, raw: Raw): Expected {
  const expected = cloneExpected(v.expected);
  expected.task = fingerprint(raw.task);
  expected.book = fingerprint(raw.book);
  expected.note = fingerprint(raw.note);
  return expected;
}
function rawReason(part: Part): string {
  return part === 'task' ? 'TASK_RAW' : part === 'book' ? 'BOOK_RAW' : 'NOTE_RAW';
}
function replaceFirst(text: string, oldText: string, newText: string): string {
  const at = text.indexOf(oldText);
  if (at < 0) throw new Error('fixture replacement missing: ' + JSON.stringify(oldText.slice(0, 48)));
  return text.slice(0, at) + newText + text.slice(at + oldText.length);
}
function editTask(v: Vector, edit: (task: Record<string, any>) => void): string {
  const task = JSON.parse(v.task) as Record<string, any>;
  edit(task);
  return JSON.stringify(task, null, 2) + '\n';
}
function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>).reverse();
    for (const key of keys) out[key] = reverseKeys((value as Record<string, unknown>)[key]);
    return out;
  }
  return value;
}
function appendByte(text: string, byte: number): Uint8Array {
  const base = textBytes(text);
  const out = new Uint8Array(base.length + 1);
  out.set(base);
  out[base.length] = byte;
  return out;
}
function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {out.set(part, offset); offset += part.length;}
  return out;
}

function fingerprintExpected(value: unknown): string {
  try {
    const json = JSON.stringify(value);
    return createHash('sha256').update(json === undefined ? 'undefined:' + String(value) : json).digest('hex');
  } catch {
    return 'unserializable';
  }
}
function fingerprintSubmitted(root: unknown): string {
  const hash = createHash('sha256');
  const seen = new WeakSet<object>();
  const feed = (value: unknown, depth: number): void => {
    if (depth > 8) {hash.update('[depth];'); return;}
    if (value === null) {hash.update('null;'); return;}
    const type = typeof value;
    if (type === 'string') {
      const str = value as string;
      hash.update('str:' + str.length + ':');
      hash.update(str);
      hash.update(';');
      return;
    }
    if (type === 'number' || type === 'bigint' || type === 'boolean' || type === 'undefined') {
      hash.update(type + ':' + String(value) + ';');
      return;
    }
    if (type === 'symbol' || type === 'function') {hash.update(type + ';'); return;}
    const object = value as object;
    if (seen.has(object)) {hash.update('[cycle];'); return;}
    seen.add(object);
    if (ArrayBuffer.isView(object)) {
      let viewHash = 'unreadable';
      let viewLen = -1;
      try {
        const record = object as unknown as Record<string, unknown>;
        const buffer = record.buffer as ArrayBufferLike;
        const byteOffset = record.byteOffset as number;
        const byteLength = record.byteLength as number;
        const view = new Uint8Array(buffer, byteOffset, byteLength);
        const copy = new Uint8Array(view.length);
        copy.set(view);
        viewLen = copy.length;
        viewHash = sha256Hex(copy);
      } catch {
        viewLen = -1;
      }
      hash.update('view:' + Object.prototype.toString.call(object) + ':' + viewLen + ':' + viewHash + ';');
      try {
        const record = object as unknown as Record<string, unknown>;
        const buffer = record.buffer as ArrayBufferLike;
        hash.update('buffer:' + Object.prototype.toString.call(buffer) + ':' + String((buffer as {byteLength: number}).byteLength) + ';');
      } catch {
        hash.update('buffer:unreadable;');
      }
      seen.delete(object);
      return;
    }
    if (Array.isArray(object)) {
      hash.update('arr:' + object.length + ';');
      for (let index = 0; index < object.length; index += 1) feed(object[index], depth + 1);
      seen.delete(object);
      return;
    }
    let keys: PropertyKey[];
    try {keys = Reflect.ownKeys(object);} catch {hash.update('ownKeysThrew;'); seen.delete(object); return;}
    hash.update('obj:' + Object.prototype.toString.call(object) + ':' + keys.length + ';');
    for (const key of keys) {
      hash.update('key:' + String(key) + ';');
      let descriptor: PropertyDescriptor | undefined;
      try {descriptor = Object.getOwnPropertyDescriptor(object, key);} catch {hash.update('descThrew;'); continue;}
      if (descriptor === undefined) {hash.update('none;'); continue;}
      if ('value' in descriptor) feed(descriptor.value, depth + 1); else hash.update('accessor;');
    }
    seen.delete(object);
  };
  feed(root, 0);
  return hash.digest('hex');
}
function stateFingerprint(expected: unknown, submitted: unknown): string {
  return fingerprintExpected(expected) + '|' + fingerprintSubmitted(submitted);
}
function assertOutcome(actual: unknown, reason: string | null): void {
  const keys = Object.keys(actual as Record<string, unknown>).sort();
  if (reason === null) {
    assert.deepStrictEqual(actual, MATCH);
    assert.deepStrictEqual(keys, ['jointVerified', 'kind', 'materialOnly', 'releaseAuthorized']);
  } else {
    assert.deepStrictEqual(actual, reject(reason));
    assert.deepStrictEqual(keys, ['jointVerified', 'kind', 'materialOnly', 'reason', 'releaseAuthorized']);
  }
  assert.equal(JSON.stringify(actual).includes('SENTINEL'), false, 'a reject echoed a sentinel');
}
function runCase(make: () => {expected: unknown; submitted: unknown}, reason: string | null): Outcome {
  const inputs = make();
  const before = stateFingerprint(inputs.expected, inputs.submitted);
  const first = compareE1Originals(inputs.expected, inputs.submitted);
  const afterFirst = stateFingerprint(inputs.expected, inputs.submitted);
  const second = compareE1Originals(inputs.expected, inputs.submitted);
  const afterSecond = stateFingerprint(inputs.expected, inputs.submitted);
  assertOutcome(first, reason);
  assert.deepStrictEqual(second, first, 'repeat result differed');
  assert.equal(afterFirst, before, 'first call changed input fingerprints');
  assert.equal(afterSecond, before, 'second call changed input fingerprints');
  return first;
}
interface Case {name: string; reason: string | null; make: () => {expected: unknown; submitted: unknown};}
function registerCases(cases: readonly Case[]): void {
  for (const entry of cases) test(entry.name, () => {runCase(entry.make, entry.reason);});
}

test('frozen vectors: independent lengths, hashes, planning and joint digests', () => {
  assert.equal(FREEZE.generatedAtUtc, '2026-12-20T12:35:58.583Z');
  assert.match(FREEZE.method, /independent node:crypto sha256/);
  for (const key of VECTOR_KEYS) {
    const v = FROZEN[key];
    const raw = validRaw(v);
    assert.equal(raw.task.byteLength, v.expected.task.bytes);
    assert.equal(raw.book.byteLength, v.expected.book.bytes);
    assert.equal(raw.note.byteLength, v.expected.note.bytes);
    assert.equal(sha256Hex(raw.task), v.expected.task.sha256);
    assert.equal(sha256Hex(raw.book), v.expected.book.sha256);
    assert.equal(sha256Hex(raw.note), v.expected.note.sha256);
    assert.equal(v.metadata.taskBytes, v.expected.task.bytes);
    assert.equal(v.metadata.bookBytes, v.expected.book.bytes);
    assert.equal(v.metadata.noteBytes, v.expected.note.bytes);
    assert.equal(v.metadata.head, v.expected.head);
    assert.equal(v.metadata.tree, v.expected.tree);
    assert.equal(v.metadata.taskId, v.expected.taskId);
    assert.equal(v.metadata.session + '/' + v.expected.taskId + '/v1', v.expected.outputRef);
    assert.equal(canonicalPlanningPackageDigest(v.task), v.expected.planningSha256);
    assert.equal(v.expected.planningSha256, v.metadata.planningSha256);
    const joint = canonicalAuthoringTaskBookDigest(v.task, v.book);
    assert.equal(joint, v.metadata.jointSha256);
    assert.notEqual(joint, v.expected.planningSha256);
    const parsed = JSON.parse(v.task) as {authoring: {content_sha256: string}};
    assert.equal(parsed.authoring.content_sha256, v.expected.planningSha256);
    assert.ok(v.book.includes('authoring:\n  seat: Astra\n  output_ref: ' + v.expected.outputRef + '\n  content_sha256: ' + v.expected.planningSha256 + '\n'));
    const body = v.book.slice(v.book.indexOf('\n---\n', 4) + 5);
    assert.ok(body.includes('authoring:\n  seat: '));
    assert.ok(body.includes('  output_ref: '));
    assert.ok(body.includes('  content_sha256: '));
    assert.ok(body.includes('verified_against: '));
    assert.ok(body.includes('plan_version: '));
  }
  assert.notEqual(FROZEN.A.expected.taskId, FROZEN.B.expected.taskId);
  assert.notEqual(FROZEN.A.metadata.session, FROZEN.B.metadata.session);
  assert.notEqual(FROZEN.A.expected.head, FROZEN.B.expected.head);
  assert.notEqual(FROZEN.A.expected.tree, FROZEN.B.expected.tree);
  assert.notEqual(FROZEN.A.expected.planningSha256, FROZEN.B.expected.planningSha256);
  assert.notEqual(FROZEN.A.metadata.jointSha256, FROZEN.B.metadata.jointSha256);
  assert.notEqual(FROZEN.A.task, FROZEN.B.task);
  assert.notEqual(FROZEN.A.book, FROZEN.B.book);
  assert.notEqual(FROZEN.A.note, FROZEN.B.note);
});
for (const key of VECTOR_KEYS) {
  test('positive ' + key + ': exact frozen fixture returns only the material verdict', () => {
    const v = FROZEN[key];
    const out = runCase(() => ({expected: cloneExpected(v.expected), submitted: validRaw(v)}), null);
    assert.equal(out.kind, 'material-match');
  });
}

test('positive: nonzero-offset views copy only effective ranges and preserve backings', () => {
  for (const key of VECTOR_KEYS) {
    const v = FROZEN[key];
    const base = validRaw(v);
    const padded: Uint8Array[] = [];
    const submitted = {} as Raw;
    for (const part of PARTS) {
      const pad = part === 'task' ? 11 : part === 'book' ? 17 : 5;
      const backing = new Uint8Array(pad + base[part].byteLength + 9);
      backing.fill(0xa5);
      backing.set(base[part], pad);
      padded.push(backing);
      submitted[part] = new Uint8Array(backing.buffer, pad, base[part].byteLength);
    }
    const before = padded.map((backing) => sha256Hex(backing));
    assert.deepStrictEqual(compareE1Originals(cloneExpected(v.expected), submitted), MATCH);
    assert.deepStrictEqual(submitted.task.byteOffset, 11);
    assert.deepStrictEqual(submitted.book.byteOffset, 17);
    assert.deepStrictEqual(submitted.note.byteOffset, 5);
    assert.deepStrictEqual(padded.map((backing) => sha256Hex(backing)), before);
    assert.deepStrictEqual(compareE1Originals(cloneExpected(v.expected), submitted), MATCH);
  }
});

test('positive: minimum 1 and maximum 262144 byte note boundaries are accepted', () => {
  const v = FROZEN.A;
  const one = new Uint8Array([0x5a]);
  const oneExpected = cloneExpected(v.expected);
  oneExpected.note = fingerprint(one);
  runCase(() => ({expected: oneExpected, submitted: rawWith(v, 'note', one)}), null);
  const max = new Uint8Array(262144);
  max.fill(0x42);
  const maxExpected = cloneExpected(v.expected);
  maxExpected.note = fingerprint(max);
  runCase(() => ({expected: maxExpected, submitted: rawWith(v, 'note', max)}), null);
  const maxTask = new Uint8Array(262144);
  maxTask.fill(0x31);
  runCase(() => ({expected: cloneExpected(v.expected), submitted: rawWith(v, 'task', maxTask)}), 'TASK_RAW');
  const overExpected = cloneExpected(v.expected);
  overExpected.note.bytes = 262145;
  runCase(() => ({expected: overExpected, submitted: validRaw(v)}), 'EXPECTED');
  runCase(() => ({expected: cloneExpected(v.expected), submitted: rawWith(v, 'note', new Uint8Array(262145))}), 'SNAPSHOT');
  runCase(() => ({expected: cloneExpected(v.expected), submitted: rawWith(v, 'note', new Uint8Array(0))}), 'SNAPSHOT');
});

test('positive: note is opaque bytes and is not UTF-8 decoded', () => {
  const v = FROZEN.A;
  const opaque = new Uint8Array([0xff, 0x00, 0xc3, 0x28, 0xfe]);
  const expected = cloneExpected(v.expected);
  expected.note = fingerprint(opaque);
  runCase(() => ({expected, submitted: rawWith(v, 'note', opaque)}), null);
});

const rawCases: Case[] = [];
for (const key of VECTOR_KEYS) {
  const v = FROZEN[key];
  for (const part of PARTS) {
    rawCases.push({name: 'RAW ' + key + ' one byte changed in ' + part, reason: rawReason(part), make: () => ({expected: cloneExpected(v.expected), submitted: rawWith(v, part, (() => {const b = textBytes(v[part]); const c = b.slice(); c[c.length - 1] = 0x21; return c;})())})});
    rawCases.push({name: 'RAW ' + key + ' trailing LF removed from ' + part, reason: rawReason(part), make: () => ({expected: cloneExpected(v.expected), submitted: rawWith(v, part, textBytes(v[part]).slice(0, -1))})});
    rawCases.push({name: 'RAW ' + key + ' trailing LF added to ' + part, reason: rawReason(part), make: () => ({expected: cloneExpected(v.expected), submitted: rawWith(v, part, appendByte(v[part], 0x0a))})});
    rawCases.push({name: 'RAW ' + key + ' expected byte length off by one for ' + part, reason: rawReason(part), make: () => {const e = cloneExpected(v.expected); e[part].bytes += 1; return {expected: e, submitted: validRaw(v)};}});
  }
  rawCases.push({name: 'RAW ' + key + ' swap task and book roles', reason: 'TASK_RAW', make: () => {const raw = validRaw(v); return {expected: cloneExpected(v.expected), submitted: {task: raw.book, book: raw.task, note: raw.note}};}});
  rawCases.push({name: 'RAW ' + key + ' missing note field', reason: 'SNAPSHOT', make: () => {const raw = validRaw(v); return {expected: cloneExpected(v.expected), submitted: {task: raw.task, book: raw.book}};}});
  rawCases.push({name: 'RAW ' + key + ' extra submitted field', reason: 'SNAPSHOT', make: () => ({expected: cloneExpected(v.expected), submitted: {...validRaw(v), extra: 'SENTINEL_EXTRA_SUBMITTED'}})});
  for (const part of PARTS) {
    const makeBad = (bad: unknown): (() => {expected: unknown; submitted: unknown}) => () => ({expected: cloneExpected(v.expected), submitted: {...validRaw(v), [part]: bad}});
    rawCases.push({name: 'SNAPSHOT ' + key + ' plain ArrayBuffer for ' + part, reason: 'SNAPSHOT', make: makeBad(new ArrayBuffer(4))});
    rawCases.push({name: 'SNAPSHOT ' + key + ' Uint8ClampedArray for ' + part, reason: 'SNAPSHOT', make: makeBad(new Uint8ClampedArray(4))});
    rawCases.push({name: 'SNAPSHOT ' + key + ' DataView for ' + part, reason: 'SNAPSHOT', make: makeBad(new DataView(new ArrayBuffer(4)))});
    rawCases.push({name: 'SNAPSHOT ' + key + ' plain array for ' + part, reason: 'SNAPSHOT', make: makeBad([1, 2, 3])});
  }
}
rawCases.push({name: 'RAW A only note body changed keeps planning digest but rejects', reason: 'NOTE_RAW', make: () => {const v = FROZEN.A; return {expected: cloneExpected(v.expected), submitted: rawWith(v, 'note', textBytes(replaceFirst(v.note, '只比对原始字节', '仅比对原始字节')))};}});
rawCases.push({name: 'RAW A only book body changed keeps planning digest but rejects', reason: 'BOOK_RAW', make: () => {const v = FROZEN.A; return {expected: cloneExpected(v.expected), submitted: rawWith(v, 'book', textBytes(replaceFirst(v.book, '甲组结束', '甲组收束')))};}});
rawCases.push({name: 'RAW A semantically equivalent JSON key reorder rejects without normalization', reason: 'TASK_RAW', make: () => {const v = FROZEN.A; const reordered = JSON.stringify(reverseKeys(JSON.parse(v.task))) + '\n'; return {expected: cloneExpected(v.expected), submitted: rawWith(v, 'task', textBytes(reordered))};}});
rawCases.push({name: 'RAW cross-group A task with B book and B note', reason: 'BOOK_RAW', make: () => ({expected: cloneExpected(FROZEN.A.expected), submitted: {task: textBytes(FROZEN.A.task), book: textBytes(FROZEN.B.book), note: textBytes(FROZEN.B.note)}})});
rawCases.push({name: 'RAW cross-group B task with A book and A note', reason: 'TASK_RAW', make: () => ({expected: cloneExpected(FROZEN.A.expected), submitted: {task: textBytes(FROZEN.B.task), book: textBytes(FROZEN.A.book), note: textBytes(FROZEN.A.note)}})});
rawCases.push({name: 'SNAPSHOT submitted record is an array', reason: 'SNAPSHOT', make: () => {const v = FROZEN.A; const raw = validRaw(v); return {expected: cloneExpected(v.expected), submitted: [raw.task, raw.book, raw.note]};}});
rawCases.push({name: 'SNAPSHOT submitted is null', reason: 'SNAPSHOT', make: () => ({expected: cloneExpected(FROZEN.A.expected), submitted: null})});
rawCases.push({name: 'SNAPSHOT submitted fields are inherited not own', reason: 'SNAPSHOT', make: () => {const v = FROZEN.A; const raw = validRaw(v); return {expected: cloneExpected(v.expected), submitted: Object.create({task: raw.task, book: raw.book, note: raw.note})};}});
rawCases.push({name: 'SNAPSHOT all submitted views share a SharedArrayBuffer', reason: 'SNAPSHOT', make: () => {const v = FROZEN.A; const raw = validRaw(v); const shared = (bytes: Uint8Array): Uint8Array => {const s = new SharedArrayBuffer(bytes.length); const copy = new Uint8Array(s); copy.set(bytes); return copy;}; return {expected: cloneExpected(v.expected), submitted: {task: shared(raw.task), book: shared(raw.book), note: shared(raw.note)}};}});
rawCases.push({name: 'SNAPSHOT detached ArrayBuffer view for note', reason: 'SNAPSHOT', make: () => {const v = FROZEN.A; const buffer = new ArrayBuffer(8); const view = new Uint8Array(buffer); view.set([1, 2, 3, 4, 5, 6, 7, 8]); structuredClone(buffer, {transfer: [buffer]}); assert.equal(view.byteLength, 0); return {expected: cloneExpected(v.expected), submitted: rawWith(v, 'note', view)};}});

test('RAW A only-note change: equal length/hash differs while planning digest is unchanged', () => {
  const v = FROZEN.A;
  const original = textBytes(v.note);
  const changed = textBytes(replaceFirst(v.note, '只比对原始字节', '仅比对原始字节'));
  assert.equal(changed.byteLength, original.byteLength);
  assert.notEqual(sha256Hex(changed), sha256Hex(original));
  assert.equal(canonicalPlanningPackageDigest(v.task), v.expected.planningSha256);
});
test('RAW A only-book body change: front declaration/planning digest unchanged', () => {
  const v = FROZEN.A;
  const changedText = replaceFirst(v.book, '甲组结束', '甲组收束');
  assert.equal(textBytes(changedText).byteLength, textBytes(v.book).byteLength);
  assert.notEqual(sha256Hex(textBytes(changedText)), sha256Hex(textBytes(v.book)));
  assert.equal(canonicalPlanningPackageDigest(v.task), v.expected.planningSha256);
  assert.ok(changedText.includes(v.expected.planningSha256));
});
test('RAW A equivalent JSON reorder: semantic and canonical digests same, raw rejected', () => {
  const v = FROZEN.A;
  const reordered = JSON.stringify(reverseKeys(JSON.parse(v.task))) + '\n';
  assert.deepStrictEqual(JSON.parse(reordered), JSON.parse(v.task));
  assert.notEqual(reordered, v.task);
  assert.equal(canonicalPlanningPackageDigest(reordered), v.expected.planningSha256);
  assert.equal(canonicalAuthoringTaskBookDigest(reordered, v.book), v.metadata.jointSha256);
  runCase(() => ({expected: cloneExpected(v.expected), submitted: rawWith(v, 'task', textBytes(reordered))}), 'TASK_RAW');
});
registerCases(rawCases);

const vE = FROZEN.A;
const EXPECTED_KEYS = ['profile', 'taskId', 'planVersion', 'outputRef', 'head', 'tree', 'planningSha256', 'task', 'book', 'note'];
const expectedCases: Case[] = [];
function expectedMutation(edit: (e: Record<string, any>) => void): () => {expected: unknown; submitted: unknown} {
  return () => {
    const e = cloneExpected(vE.expected) as unknown as Record<string, any>;
    edit(e);
    return {expected: e, submitted: validRaw(vE)};
  };
}
for (const key of EXPECTED_KEYS) {
  expectedCases.push({name: 'EXPECTED missing key ' + key, reason: 'EXPECTED', make: expectedMutation((e) => {delete e[key];})});
}
expectedCases.push({name: 'EXPECTED extra own key carries a sentinel', reason: 'EXPECTED', make: expectedMutation((e) => {e.extra = 'SENTINEL_EXPECTED_EXTRA';})});
expectedCases.push({name: 'EXPECTED null root', reason: 'EXPECTED', make: () => ({expected: null, submitted: validRaw(vE)})});
expectedCases.push({name: 'EXPECTED undefined root', reason: 'EXPECTED', make: () => ({expected: undefined, submitted: validRaw(vE)})});
expectedCases.push({name: 'EXPECTED array root containing a valid record', reason: 'EXPECTED', make: () => ({expected: ['SENTINEL_EXPECTED_ARRAY', cloneExpected(vE.expected)], submitted: validRaw(vE)})});
expectedCases.push({name: 'EXPECTED string root', reason: 'EXPECTED', make: () => ({expected: 'SENTINEL_EXPECTED_STRING', submitted: validRaw(vE)})});
expectedCases.push({name: 'EXPECTED all fields inherited instead of own', reason: 'EXPECTED', make: () => ({expected: Object.create(cloneExpected(vE.expected)), submitted: validRaw(vE)})});
const profileValues: unknown[] = ['', 'astra-planning-v2', 'Astra-planning-v1', 'astra-planning-v1 ', 1, null, true];
for (let i = 0; i < profileValues.length; i += 1) expectedCases.push({name: 'EXPECTED bad profile value #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e.profile = profileValues[i];})});
const taskIdValues: unknown[] = ['', 'bad/id', '中文任务', 'with space', '..', 'a'.repeat(129), 123, null];
for (let i = 0; i < taskIdValues.length; i += 1) expectedCases.push({name: 'EXPECTED bad taskId value #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e.taskId = taskIdValues[i];})});
const versionValues: unknown[] = [0, 2, -1, '1', NaN, Infinity, null];
for (let i = 0; i < versionValues.length; i += 1) expectedCases.push({name: 'EXPECTED bad planVersion value #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e.planVersion = versionValues[i];})});
const session129 = 's'.repeat(129);
const outputRefValues: unknown[] = [
  'session-alpha-7f3c/PF-E1-ORIGINALS-A/v2',
  'session-alpha-7f3c/PF-E1-ORIGINALS-B/v1',
  'session-alpha-7f3c/v1',
  'session-alpha-7f3c/PF-E1-ORIGINALS-A/v1/extra',
  '/PF-E1-ORIGINALS-A/v1',
  '../PF-E1-ORIGINALS-A/v1',
  session129 + '/PF-E1-ORIGINALS-A/v1',
  'session alpha/PF-E1-ORIGINALS-A/v1',
  'session.alpha/PF-E1-ORIGINALS-A/v1',
  'session-alpha-7f3c/PF-E1-ORIGINALS-A/v1 ',
  42, null, undefined,
];
for (let i = 0; i < outputRefValues.length; i += 1) expectedCases.push({name: 'EXPECTED bad outputRef value #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e.outputRef = outputRefValues[i];})});
const headValues: unknown[] = [vE.expected.head.toUpperCase(), 'a'.repeat(39), 'a'.repeat(41), 'g'.repeat(40), 7, null];
for (let i = 0; i < headValues.length; i += 1) expectedCases.push({name: 'EXPECTED bad head value #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e.head = headValues[i];})});
const treeValues: unknown[] = [vE.expected.tree.toUpperCase(), 'b'.repeat(39), 'b'.repeat(41), 'z'.repeat(40), {}, undefined];
for (let i = 0; i < treeValues.length; i += 1) expectedCases.push({name: 'EXPECTED bad tree value #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e.tree = treeValues[i];})});
const planningValues: unknown[] = [vE.expected.planningSha256.toUpperCase(), 'd'.repeat(63), 'd'.repeat(65), 'g'.repeat(64), '', 12, null];
for (let i = 0; i < planningValues.length; i += 1) expectedCases.push({name: 'EXPECTED bad planningSha256 value #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e.planningSha256 = planningValues[i];})});
for (const part of PARTS) {
  const bytesValues: unknown[] = [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, 262145, '97', null, NaN];
  for (let i = 0; i < bytesValues.length; i += 1) expectedCases.push({name: 'EXPECTED ' + part + ' bad bytes #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e[part].bytes = bytesValues[i];})});
  const shaValues: unknown[] = [vE.expected[part].sha256.toUpperCase(), '1'.repeat(63), '1'.repeat(65), 'z'.repeat(64), '', 123, null];
  for (let i = 0; i < shaValues.length; i += 1) expectedCases.push({name: 'EXPECTED ' + part + ' bad sha256 #' + i, reason: 'EXPECTED', make: expectedMutation((e) => {e[part].sha256 = shaValues[i];})});
  expectedCases.push({name: 'EXPECTED ' + part + ' fingerprint missing bytes', reason: 'EXPECTED', make: expectedMutation((e) => {delete e[part].bytes;})});
  expectedCases.push({name: 'EXPECTED ' + part + ' fingerprint missing sha256', reason: 'EXPECTED', make: expectedMutation((e) => {delete e[part].sha256;})});
  expectedCases.push({name: 'EXPECTED ' + part + ' fingerprint extra sentinel field', reason: 'EXPECTED', make: expectedMutation((e) => {e[part].extra = 'SENTINEL_FINGERPRINT';})});
  expectedCases.push({name: 'EXPECTED ' + part + ' fingerprint null', reason: 'EXPECTED', make: expectedMutation((e) => {e[part] = null;})});
  expectedCases.push({name: 'EXPECTED ' + part + ' fingerprint array', reason: 'EXPECTED', make: expectedMutation((e) => {e[part] = [1, 2, 3];})});
}
test('valid null-prototype expected record is accepted without mutation', () => {
  const v = FROZEN.A;
  const record = Object.assign(Object.create(null) as Record<string, unknown>, cloneExpected(v.expected));
  assert.deepStrictEqual(compareE1Originals(record, validRaw(v)), MATCH);
  assert.equal(Object.getPrototypeOf(record), null);
});
registerCases(expectedCases);

test('accessors are rejected without invoking getters; expected failure never touches submitted', () => {
  const v = FROZEN.A;
  let getterCalls = 0;
  const root = cloneExpected(v.expected) as unknown as Record<string, any>;
  Object.defineProperty(root, 'profile', {enumerable: true, configurable: true, get() {getterCalls += 1; return v.expected.profile;}});
  assert.deepStrictEqual(compareE1Originals(root, validRaw(v)), reject('EXPECTED'));
  assert.equal(getterCalls, 0);
  const nested = cloneExpected(v.expected);
  Object.defineProperty(nested.task, 'bytes', {enumerable: true, configurable: true, get() {getterCalls += 1; return v.expected.task.bytes;}});
  assert.deepStrictEqual(compareE1Originals(nested, validRaw(v)), reject('EXPECTED'));
  assert.equal(getterCalls, 0);
  const submitted = validRaw(v) as unknown as Record<string, any>;
  const originalTask = submitted.task;
  Object.defineProperty(submitted, 'task', {enumerable: true, configurable: true, get() {getterCalls += 1; return originalTask;}});
  assert.deepStrictEqual(compareE1Originals(cloneExpected(v.expected), submitted), reject('SNAPSHOT'));
  assert.equal(getterCalls, 0);
  let touched = 0;
  const watched = new Proxy(validRaw(v), {
    ownKeys(target) {touched += 1; return Reflect.ownKeys(target);},
    getOwnPropertyDescriptor(target, key) {touched += 1; return Reflect.getOwnPropertyDescriptor(target, key);},
    get(target, key, receiver) {touched += 1; return Reflect.get(target, key, receiver);},
  });
  const badExpected = cloneExpected(v.expected) as unknown as Record<string, any>;
  badExpected.profile = 'wrong';
  assert.deepStrictEqual(compareE1Originals(badExpected, watched), reject('EXPECTED'));
  assert.equal(touched, 0, 'submitted proxy was touched after expected already failed');
});

test('throwing proxies become typed rejects and no exception escapes', () => {
  const v = FROZEN.A;
  const badExpected = new Proxy(cloneExpected(v.expected), {
    ownKeys() {throw new Error('SENTINEL_PROXY_EXPECTED');},
  });
  assert.deepStrictEqual(compareE1Originals(badExpected, validRaw(v)), reject('EXPECTED'));
  let touched = 0;
  const badSubmitted = new Proxy(validRaw(v), {
    ownKeys() {touched += 1; throw new Error('SENTINEL_PROXY_SUBMITTED');},
  });
  assert.deepStrictEqual(compareE1Originals(cloneExpected(v.expected), badSubmitted), reject('SNAPSHOT'));
  assert.equal(touched, 1);
});

test('clean Proxy expected is read only through descriptors and never via get traps', () => {
  const v = FROZEN.A;
  const target = cloneExpected(v.expected);
  let ownKeys = 0;
  let descriptors = 0;
  let gets = 0;
  const watched = new Proxy(target, {
    ownKeys(t) {ownKeys += 1; return Reflect.ownKeys(t);},
    getOwnPropertyDescriptor(t, key) {descriptors += 1; return Reflect.getOwnPropertyDescriptor(t, key);},
    get(t, key, receiver) {gets += 1; return Reflect.get(t, key, receiver);},
  });
  assert.deepStrictEqual(compareE1Originals(watched, validRaw(v)), MATCH);
  assert.equal(ownKeys, 1);
  assert.equal(descriptors, 10);
  assert.equal(gets, 0);
});

const priorityCases: Case[] = [
  {name: 'PRIORITY EXPECTED before invalid submitted', reason: 'EXPECTED', make: () => {const e = cloneExpected(vE.expected) as unknown as Record<string, any>; e.profile = 'bad'; return {expected: e, submitted: null};}},
  {name: 'PRIORITY SNAPSHOT before TASK_RAW', reason: 'SNAPSHOT', make: () => {const raw = validRaw(vE); const task = raw.task.slice(); task[0] ^= 1; return {expected: cloneExpected(vE.expected), submitted: {task, book: raw.book}};}},
  {name: 'PRIORITY SNAPSHOT extra key before TASK_RAW', reason: 'SNAPSHOT', make: () => {const raw = validRaw(vE); const task = raw.task.slice(); task[0] ^= 1; return {expected: cloneExpected(vE.expected), submitted: {...raw, task, extra: 'SENTINEL_PRIORITY_EXTRA'}};}},
  {name: 'PRIORITY TASK_RAW before BOOK_RAW', reason: 'TASK_RAW', make: () => {const raw = validRaw(vE); const task = raw.task.slice(); const book = raw.book.slice(); task[0] ^= 1; book[0] ^= 1; return {expected: cloneExpected(vE.expected), submitted: {...raw, task, book}};}},
  {name: 'PRIORITY BOOK_RAW before NOTE_RAW', reason: 'BOOK_RAW', make: () => {const raw = validRaw(vE); const book = raw.book.slice(); const note = raw.note.slice(); book[0] ^= 1; note[0] ^= 1; return {expected: cloneExpected(vE.expected), submitted: {...raw, book, note}};}},
  {name: 'PRIORITY TASK_RAW before invalid UTF-8 FORMAT', reason: 'TASK_RAW', make: () => {const badBook = appendByte(vE.book, 0xff); const e = cloneExpected(vE.expected); e.book = fingerprint(badBook); const task = textBytes(vE.task).slice(); task[0] ^= 1; return {expected: e, submitted: {task, book: badBook, note: textBytes(vE.note)}};}},
  {name: 'PRIORITY NOTE_RAW before invalid UTF-8 FORMAT', reason: 'NOTE_RAW', make: () => {const badBook = appendByte(vE.book, 0xff); const e = cloneExpected(vE.expected); e.book = fingerprint(badBook); const note = textBytes(vE.note).slice(); note[0] ^= 1; return {expected: e, submitted: {task: textBytes(vE.task), book: badBook, note}};}},
  {name: 'PRIORITY FORMAT before IDENTITY', reason: 'FORMAT', make: () => {const task = editTask(vE, (t) => {t.id = 'wrong-id';}); const book = vE.book.replaceAll('\n', '\r\n'); const raw = {task: textBytes(task), book: textBytes(book), note: textBytes(vE.note)}; return {expected: expectedForRaw(vE, raw), submitted: raw};}},
  {name: 'PRIORITY IDENTITY before PLANNING', reason: 'IDENTITY', make: () => {const task = editTask(vE, (t) => {t.plan_version = 2;}); const raw = {task: textBytes(task), book: textBytes(vE.book), note: textBytes(vE.note)}; return {expected: expectedForRaw(vE, raw), submitted: raw};}},
];
registerCases(priorityCases);

const NL = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const CRLF = CR + NL;
const DQ = String.fromCharCode(34);
const BS = String.fromCharCode(92);
const lines = (...xs: string[]): string => xs.join(NL);
const A = FROZEN.A;
const aTask = A.task;
const aBook = A.book;
const aNote = A.note;
const aSha = A.expected.planningSha256;
const aHeaderBlock = lines('authoring:', '  seat: Astra', '  output_ref: ' + A.expected.outputRef, '  content_sha256: ' + aSha, '');
const aSeatLine = '  seat: Astra';
const aOutputLine = '  output_ref: ' + A.expected.outputRef;
const aShaLine = '  content_sha256: ' + aSha;
const verifiedLine = 'verified_against: ' + A.expected.head + NL;
const planLine = 'plan_version: 1' + NL;
interface InnerSpec {task?: string | Uint8Array; book?: string | Uint8Array; note?: string | Uint8Array; expected?: (e: Expected) => void;}
function inner(v: Vector, name: string, spec: InnerSpec, reason: string | null): Case {
  return {
    name: 'INNER ' + name,
    reason,
    make: () => {
      const choose = (given: string | Uint8Array | undefined, fallback: string): Uint8Array => {
        if (given === undefined) return textBytes(fallback);
        return typeof given === 'string' ? textBytes(given) : given.slice();
      };
      const raw: Raw = {task: choose(spec.task, v.task), book: choose(spec.book, v.book), note: choose(spec.note, v.note)};
      const expected = expectedForRaw(v, raw);
      if (spec.expected !== undefined) spec.expected(expected);
      return {expected, submitted: raw};
    },
  };
}

const badTaskInvalidJson = aTask.slice(0, -2);
const badTaskRootArray = '[]' + NL;
const badTaskAuthoringDeleted = editTask(A, (t) => {delete t.authoring;});
const badTaskAuthoringNull = editTask(A, (t) => {t.authoring = null;});
const badTaskAuthoringArray = editTask(A, (t) => {t.authoring = [];});
const dupPlainTask = aTask.slice(0, -2) + ',' + NL + '  ' + DQ + 'id' + DQ + ': ' + DQ + 'PF-E1-ORIGINALS-A' + DQ + NL + '}' + NL;
const escKey = BS + 'u0069d';
const dupEscapedTask = aTask.slice(0, -2) + ',' + NL + '  ' + DQ + escKey + DQ + ': ' + DQ + 'PF-E1-ORIGINALS-A' + DQ + NL + '}' + NL;
const bookCRLF = aBook.replaceAll(NL, CRLF);
const bookNul = aBook + String.fromCharCode(0);
const bookNoAuthoring = replaceFirst(aBook, 'authoring:' + NL, '');
const bookAuthoringInline = replaceFirst(aBook, aHeaderBlock, lines('authoring: Astra', 'content_sha256: ' + aSha, ''));
const bookQuotedAuthoring = replaceFirst(aBook, 'authoring:' + NL, DQ + 'authoring' + DQ + ':' + NL);
const bookExtraChild = replaceFirst(aBook, aHeaderBlock, aHeaderBlock + '  extra: SENTINEL_EXTRA_CHILD' + NL);
const bookDupAuthoring = replaceFirst(aBook, aHeaderBlock, aHeaderBlock + aHeaderBlock);
const bookDupSeat = replaceFirst(aBook, aSeatLine + NL, aSeatLine + NL + aSeatLine + NL);
const bookMissingSpaceSeat = replaceFirst(aBook, aSeatLine, '  seat:Astra');
const bookTrailingSpaceSeat = replaceFirst(aBook, aSeatLine + NL, aSeatLine + ' ' + NL);
const bookQuotedSeat = replaceFirst(aBook, aSeatLine, '  ' + DQ + 'seat' + DQ + ': Astra');
const bookEmptySeat = replaceFirst(aBook, aSeatLine + NL, '  seat: ' + NL);
const bookEmptyOutput = replaceFirst(aBook, aOutputLine + NL, '  output_ref: ' + NL);
const bookWrongFieldOrder = replaceFirst(aBook, lines(aSeatLine, aOutputLine), lines(aOutputLine, aSeatLine));
const bookIndentedSeat = replaceFirst(aBook, aSeatLine, '    seat: Astra');
const bookUppercaseSha = replaceFirst(aBook, aShaLine, aShaLine.toUpperCase());
const bookDupSha = replaceFirst(aBook, aShaLine + NL, aShaLine + NL + aShaLine + NL);
const bookNoSha = replaceFirst(aBook, aShaLine + NL, '');
const BOM_BYTES = new Uint8Array([0xef, 0xbb, 0xbf]);

const formatCases: Case[] = [
  inner(A, 'FORMAT invalid UTF-8 task bytes', {task: appendByte(aTask, 0xff)}, 'FORMAT'),
  inner(A, 'FORMAT invalid UTF-8 book bytes', {book: appendByte(aBook, 0xff)}, 'FORMAT'),
  inner(A, 'FORMAT task UTF-8 BOM prefix', {task: concatBytes(BOM_BYTES, textBytes(aTask))}, 'FORMAT'),
  inner(A, 'FORMAT book UTF-8 BOM prefix', {book: concatBytes(BOM_BYTES, textBytes(aBook))}, 'FORMAT'),
  inner(A, 'FORMAT invalid JSON task truncated', {task: badTaskInvalidJson}, 'FORMAT'),
  inner(A, 'FORMAT task JSON root is array', {task: badTaskRootArray}, 'FORMAT'),
  inner(A, 'FORMAT task authoring absent', {task: badTaskAuthoringDeleted}, 'FORMAT'),
  inner(A, 'FORMAT task authoring null', {task: badTaskAuthoringNull}, 'FORMAT'),
  inner(A, 'FORMAT task authoring array', {task: badTaskAuthoringArray}, 'FORMAT'),
  inner(A, 'FORMAT task duplicate decoded plain JSON key', {task: dupPlainTask}, 'FORMAT'),
  inner(A, 'FORMAT task duplicate decoded escaped JSON key', {task: dupEscapedTask}, 'FORMAT'),
  inner(A, 'FORMAT book CRLF line endings', {book: bookCRLF}, 'FORMAT'),
  inner(A, 'FORMAT book contains NUL', {book: bookNul}, 'FORMAT'),
  inner(A, 'FORMAT book authoring opening removed', {book: bookNoAuthoring}, 'FORMAT'),
  inner(A, 'FORMAT book inline authoring rather than narrow block', {book: bookAuthoringInline}, 'FORMAT'),
  inner(A, 'FORMAT book authoring key quoted', {book: bookQuotedAuthoring}, 'FORMAT'),
  inner(A, 'FORMAT book extra indented child under authoring', {book: bookExtraChild}, 'FORMAT'),
  inner(A, 'FORMAT book duplicate authoring block', {book: bookDupAuthoring}, 'FORMAT'),
  inner(A, 'FORMAT book duplicate seat line', {book: bookDupSeat}, 'FORMAT'),
  inner(A, 'FORMAT book seat missing colon space', {book: bookMissingSpaceSeat}, 'FORMAT'),
  inner(A, 'FORMAT book seat trailing whitespace', {book: bookTrailingSpaceSeat}, 'FORMAT'),
  inner(A, 'FORMAT book seat quoted key', {book: bookQuotedSeat}, 'FORMAT'),
  inner(A, 'FORMAT book seat empty value', {book: bookEmptySeat}, 'FORMAT'),
  inner(A, 'FORMAT book output_ref empty value', {book: bookEmptyOutput}, 'FORMAT'),
  inner(A, 'FORMAT book authoring fields wrong order', {book: bookWrongFieldOrder}, 'FORMAT'),
  inner(A, 'FORMAT book authoring seat wrong indentation', {book: bookIndentedSeat}, 'FORMAT'),
  inner(A, 'FORMAT book content_sha256 uppercase', {book: bookUppercaseSha}, 'FORMAT'),
  inner(A, 'FORMAT book duplicate content_sha256 line', {book: bookDupSha}, 'FORMAT'),
  inner(A, 'FORMAT book missing content_sha256 line', {book: bookNoSha}, 'FORMAT'),
];
registerCases(formatCases);

const otherRef = 'session-other-0001/' + A.expected.taskId + '/v1';
const wrongIdTask = editTask(A, (t) => {t.id = 'PF-E1-ORIGINALS-WRONG';});
const taskOtherRef = editTask(A, (t) => {t.authoring.output_ref = otherRef;});
const bookOtherRef = replaceFirst(aBook, aOutputLine, '  output_ref: ' + otherRef);
const taskSeatWriter = editTask(A, (t) => {t.authoring.seat = 'Writer';});
const bookSeatWriter = replaceFirst(aBook, aSeatLine, '  seat: Writer');
const taskSubstituteWriter = editTask(A, (t) => {
  t.authoring.seat = 'Writer';
  t.authoring.waiver = {approval_ref: 'SENTINEL-APPROVAL', reason: 'SENTINEL-REASON-FOR-WAIVER', substitute: 'Writer'};
});
const taskUnusedWaiver = editTask(A, (t) => {
  t.authoring.waiver = {approval_ref: 'SENTINEL-APPROVAL', reason: 'SENTINEL-REASON-FOR-WAIVER', substitute: 'Astra'};
});
const taskExtraAuthoring = editTask(A, (t) => {t.authoring.extra = 'SENTINEL_AUTHORING_EXTRA';});
const taskEmptyAuthoring = editTask(A, (t) => {t.authoring = {};});
const taskMissingSeat = editTask(A, (t) => {delete t.authoring.seat;});
const taskProjection = editTask(A, (t) => {t.projection_profile = 'SENTINEL_PROJECTION';});
const taskProjectionNull = editTask(A, (t) => {t.projection_profile = null;});
const taskDispatch = editTask(A, (t) => {t.dispatch_contract = {seal_sha256: 'a'.repeat(64)};});
const taskDispatchNull = editTask(A, (t) => {t.dispatch_contract = null;});
const taskRepoDeleted = editTask(A, (t) => {delete t.repo;});
const newHead = 'c'.repeat(40);
const newTree = 'e'.repeat(40);
const taskNewHead = editTask(A, (t) => {t.repo.head = newHead;});
const taskNewTree = editTask(A, (t) => {t.repo.tree = newTree;});
const bookNewHead = replaceFirst(aBook, verifiedLine, 'verified_against: ' + newHead + NL);
const bookPlanTwo = replaceFirst(aBook, planLine, 'plan_version: 2' + NL);
const bookPlanZero = replaceFirst(aBook, planLine, 'plan_version: 0' + NL);
const taskPlanZero = editTask(A, (t) => {t.plan_version = 0;});
const taskPlanTwo = editTask(A, (t) => {t.plan_version = 2;});
const bookPlanMissing = replaceFirst(aBook, planLine, '');
const bookPlanDuplicate = replaceFirst(aBook, planLine, planLine + planLine);
const bookPlanLeadingZero = replaceFirst(aBook, planLine, 'plan_version: 01' + NL);
const bookVerifiedMissing = replaceFirst(aBook, verifiedLine, '');
const bookVerifiedDuplicate = replaceFirst(aBook, verifiedLine, verifiedLine + verifiedLine);
const bookVerifiedWrong = replaceFirst(aBook, verifiedLine, 'verified_against: ' + 'f'.repeat(40) + NL);
const bookVerifiedUpper = replaceFirst(aBook, verifiedLine, 'verified_against: ' + A.expected.head.toUpperCase() + NL);
const bookBadOutputShape = replaceFirst(aBook, aOutputLine, '  output_ref: not-a-valid-output-ref');

const identityCases: Case[] = [
  inner(A, 'IDENTITY old version both task and book plan_version 0', {task: taskPlanZero, book: bookPlanZero}, 'IDENTITY'),
  inner(A, 'IDENTITY task plan_version 2 only', {task: taskPlanTwo}, 'IDENTITY'),
  inner(A, 'IDENTITY book plan_version 2 only', {book: bookPlanTwo}, 'IDENTITY'),
  inner(A, 'IDENTITY wrong task id', {task: wrongIdTask}, 'IDENTITY'),
  inner(A, 'IDENTITY task outputRef different safe session', {task: taskOtherRef}, 'IDENTITY'),
  inner(A, 'IDENTITY book outputRef different safe session', {book: bookOtherRef}, 'IDENTITY'),
  inner(A, 'IDENTITY book output_ref wrong shape', {book: bookBadOutputShape}, 'IDENTITY'),
  inner(A, 'IDENTITY task and book substituted seat Writer without waiver', {task: taskSeatWriter, book: bookSeatWriter}, 'IDENTITY'),
  inner(A, 'IDENTITY writer seat with matching waiver passed inside task', {task: taskSubstituteWriter, book: bookSeatWriter}, 'IDENTITY'),
  inner(A, 'IDENTITY Astra seat with unused waiver', {task: taskUnusedWaiver}, 'IDENTITY'),
  inner(A, 'IDENTITY authoring extra sentinel field', {task: taskExtraAuthoring}, 'IDENTITY'),
  inner(A, 'IDENTITY authoring object empty', {task: taskEmptyAuthoring}, 'IDENTITY'),
  inner(A, 'IDENTITY authoring seat missing', {task: taskMissingSeat}, 'IDENTITY'),
  inner(A, 'IDENTITY task has projection_profile', {task: taskProjection}, 'IDENTITY'),
  inner(A, 'IDENTITY task projection_profile is present but null', {task: taskProjectionNull}, 'IDENTITY'),
  inner(A, 'IDENTITY task has dispatch_contract seal', {task: taskDispatch}, 'IDENTITY'),
  inner(A, 'IDENTITY task dispatch_contract is present but null', {task: taskDispatchNull}, 'IDENTITY'),
  inner(A, 'IDENTITY task repo missing', {task: taskRepoDeleted}, 'IDENTITY'),
  inner(A, 'IDENTITY task repo head wrong only', {task: taskNewHead}, 'IDENTITY'),
  inner(A, 'IDENTITY book verified_against head wrong only', {book: bookNewHead}, 'IDENTITY'),
  inner(A, 'IDENTITY task and book both name a new coherent head but not expected', {task: taskNewHead, book: bookNewHead}, 'IDENTITY'),
  inner(A, 'IDENTITY task repo tree wrong', {task: taskNewTree}, 'IDENTITY'),
  inner(A, 'IDENTITY book plan_version missing', {book: bookPlanMissing}, 'IDENTITY'),
  inner(A, 'IDENTITY book plan_version duplicate', {book: bookPlanDuplicate}, 'IDENTITY'),
  inner(A, 'IDENTITY book plan_version has leading zero', {book: bookPlanLeadingZero}, 'IDENTITY'),
  inner(A, 'IDENTITY book verified_against missing', {book: bookVerifiedMissing}, 'IDENTITY'),
  inner(A, 'IDENTITY book verified_against duplicate', {book: bookVerifiedDuplicate}, 'IDENTITY'),
  inner(A, 'IDENTITY book verified_against different lowercase hex', {book: bookVerifiedWrong}, 'IDENTITY'),
  inner(A, 'IDENTITY book verified_against uppercase hex', {book: bookVerifiedUpper}, 'IDENTITY'),
];
registerCases(identityCases);

const wrongF = 'f'.repeat(64);
const wrongE = 'e'.repeat(64);
const wrongD = 'd'.repeat(64);
const wrongC = 'c'.repeat(64);
const wrongB = 'b'.repeat(64);
const taskDeclWrong = editTask(A, (t) => {t.authoring.content_sha256 = wrongF;});
const bookDeclWrong = replaceFirst(aBook, aShaLine + NL, '  content_sha256: ' + wrongE + NL);
const taskDeclWrongD = editTask(A, (t) => {t.authoring.content_sha256 = wrongD;});
const bookDeclWrongD = replaceFirst(aBook, aShaLine + NL, '  content_sha256: ' + wrongD + NL);
const taskDeclWrongC = editTask(A, (t) => {t.authoring.content_sha256 = wrongC;});
const bookDeclWrongC = replaceFirst(aBook, aShaLine + NL, '  content_sha256: ' + wrongC + NL);
const notesEditedTask = editTask(A, (t) => {t.notes.push('新增合成说明，改变规划正文。');});
const bookBodyEdited = replaceFirst(aBook, '甲组结束', '甲组收束');
const coherentPlanning = canonicalPlanningPackageDigest(notesEditedTask);
const coherentTaskObject = JSON.parse(notesEditedTask) as {authoring: {content_sha256: string}};
coherentTaskObject.authoring.content_sha256 = coherentPlanning;
const coherentTaskText = JSON.stringify(coherentTaskObject, null, 2) + NL;
const coherentBookText = replaceFirst(aBook, aShaLine + NL, '  content_sha256: ' + coherentPlanning + NL);

const planningCases: Case[] = [
  inner(A, 'PLANNING task declaration only wrong', {task: taskDeclWrong}, 'PLANNING'),
  inner(A, 'PLANNING book declaration only wrong', {book: bookDeclWrong}, 'PLANNING'),
  inner(A, 'PLANNING task and book declarations same wrong digest expected old', {task: taskDeclWrongD, book: bookDeclWrongD}, 'PLANNING'),
  inner(A, 'PLANNING task book expected all point to wrong digest while computed is original', {task: taskDeclWrongC, book: bookDeclWrongC, expected: (e) => {e.planningSha256 = wrongC;}}, 'PLANNING'),
  inner(A, 'PLANNING correct task and book but external expected planning digest wrong', {expected: (e) => {e.planningSha256 = wrongB;}}, 'PLANNING'),
  inner(A, 'PLANNING only task notes changed planning and declarations stale', {task: notesEditedTask}, 'PLANNING'),
  inner(A, 'PLANNING task notes and book body both edited declarations stale', {task: notesEditedTask, book: bookBodyEdited}, 'PLANNING'),
  inner(A, 'PLANNING task and book coherently rewritten with new internal digest but expected old', {task: coherentTaskText, book: coherentBookText}, 'PLANNING'),
];
registerCases(planningCases);

test('inner fixture anchors have the malformed properties under test', () => {
  assert.equal(editTask(A, () => {}), aTask);
  assert.throws(() => JSON.parse(badTaskInvalidJson));
  assert.equal(JSON.parse(dupPlainTask).id, A.expected.taskId);
  assert.ok(dupEscapedTask.includes(BS + 'u0069d'));
  assert.equal(JSON.parse(dupEscapedTask).id, A.expected.taskId);
  assert.ok(bookCRLF.includes(CRLF));
  assert.equal(bookDupSeat.split(aSeatLine).length - 1, 2);
  assert.equal(bookDupSha.split(aShaLine).length - 1, 2);
  assert.notEqual(coherentPlanning, aSha);
  assert.equal(canonicalPlanningPackageDigest(coherentTaskText), coherentPlanning);
  assert.equal(validateAuthoringOnly(taskSubstituteWriter), true);
});

function validateAuthoringOnly(taskText: string): boolean {
  const parsed = JSON.parse(taskText) as {id: string; plan_version: number; authoring: unknown};
  return validateAuthoring(parsed.authoring, {id: parsed.id, planVersion: parsed.plan_version, requireDeclaration: true}) !== undefined;
}

test('existing checkSyntheticAuthoringSource with valid synthetic-only catalogue refuses both planning fixtures as digest-mismatch', () => {
  const catalogue = {mode: 'synthetic-only', trustedFixtureSignerId: 'synthetic-signer', trustedFixtureOwnerId: 'synthetic-owner', originals: [], issuances: [], legacy: [], waivers: []} as const;
  for (const key of VECTOR_KEYS) {
    const v = FROZEN[key];
    const parsed = JSON.parse(v.task) as {authoring: {content_sha256: string}};
    const planning = canonicalPlanningPackageDigest(v.task);
    const joint = canonicalAuthoringTaskBookDigest(v.task, v.book);
    assert.equal(planning, parsed.authoring.content_sha256);
    assert.notEqual(joint, parsed.authoring.content_sha256);
    assert.deepStrictEqual(checkSyntheticAuthoringSource(v.task, catalogue, v.book), {outcome: 'refused', reason: 'digest-mismatch', releaseAuthorized: false});
    assert.deepStrictEqual(checkSyntheticAuthoringSource(v.task, catalogue, v.book), {outcome: 'refused', reason: 'digest-mismatch', releaseAuthorized: false});
  }
});

test('positive: 1 and 128 length safe taskId and session boundaries with recomputed coherent planning', () => {
  const cases: Array<[string, string]> = [['A_0-z', 'S_0-z'], ['a'.repeat(128), 's'.repeat(128)]];
  for (const [taskId, session] of cases) {
    const outputRef = session + '/' + taskId + '/v1';
    const changedTask = JSON.parse(A.task) as {id: string; authoring: {output_ref: string; content_sha256: string}};
    changedTask.id = taskId;
    changedTask.authoring.output_ref = outputRef;
    const baseTask = JSON.stringify(changedTask, null, 2) + NL;
    const newPlanning = canonicalPlanningPackageDigest(baseTask);
    changedTask.authoring.content_sha256 = newPlanning;
    const taskText = JSON.stringify(changedTask, null, 2) + NL;
    assert.equal(canonicalPlanningPackageDigest(taskText), newPlanning);
    const newBlock = lines('authoring:', '  seat: Astra', '  output_ref: ' + outputRef, '  content_sha256: ' + newPlanning, '');
    const bookText = replaceFirst(aBook, aHeaderBlock, newBlock);
    const raw: Raw = {task: textBytes(taskText), book: textBytes(bookText), note: textBytes(aNote)};
    const expected = expectedForRaw(A, raw);
    expected.taskId = taskId;
    expected.outputRef = outputRef;
    expected.planningSha256 = newPlanning;
    assert.equal(outputRef.length, session.length + 1 + taskId.length + 3);
    assert.deepStrictEqual(compareE1Originals(cloneExpected(expected), cloneRaw(raw)), MATCH);
    assert.deepStrictEqual(compareE1Originals(cloneExpected(expected), cloneRaw(raw)), MATCH);
    const rawBad = cloneRaw(raw);
    rawBad.task[0] ^= 1;
    assert.deepStrictEqual(compareE1Originals(cloneExpected(expected), rawBad), reject('TASK_RAW'));
  }
});
