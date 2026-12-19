import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import * as sinkModule from '../src/core/completion-evidence-sink.ts'
import { createCompletionEvidenceSink } from '../src/core/completion-evidence-sink.ts'
import type { CompletionEvidence } from '../src/core/completion-evidence-sink.ts'

type Rc5Record = Readonly<{
  requestModel: 'deepseek-v4-flash'
  nativeSessionDigest: string
  completionStatus: 'validated-stream-terminal'
}>

type Rc5Sink = (record: Rc5Record) => void | Promise<void>

const SENTINEL = 'PF_C2_FAKE_SENTINEL_7c1f'
const DIGEST_A = 'a'.repeat(64)
const DIGEST_B = 'b'.repeat(64)
const DIGEST_HEX = '0123456789abcdef'.repeat(4)
const DIGEST_ZERO = '0'.repeat(64)
const EVIDENCE_FILE = 'completion-evidence.jsonl'
const tempBase = fs.realpathSync(tmpdir())
const createdRoots: string[] = []
let idCounter = 0

type UnknownRecord = Record<string, unknown>

function newRoot(): string {
  const root = fs.mkdtempSync(join(tempBase, 'pf-c2-sink-'))
  fs.chmodSync(root, 0o700)
  createdRoots.push(root)
  return root
}

function subdir(parent: string, mode: number = 0o700, name?: string): string {
  idCounter += 1
  const dir = join(parent, name ?? 'dir-' + String(idCounter))
  fs.mkdirSync(dir, { mode })
  fs.chmodSync(dir, mode)
  assert.equal(fs.lstatSync(dir).mode & 0o7777, mode, 'directory mode readback')
  return dir
}

function modeOf(path: string): number {
  return fs.lstatSync(path).mode & 0o7777
}

function expectedLine(digest: string): string {
  return '{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"' + digest + '","completionStatus":"validated-stream-terminal"}\n'
}

const LINE_BYTES = Buffer.byteLength(expectedLine(DIGEST_A), 'utf8')

function makeEvidence(digest: string): CompletionEvidence {
  return {
    requestModel: 'deepseek-v4-flash',
    nativeSessionDigest: digest,
    completionStatus: 'validated-stream-terminal',
  }
}

function plainRecord(): UnknownRecord {
  return {
    requestModel: 'deepseek-v4-flash',
    nativeSessionDigest: DIGEST_A,
    completionStatus: 'validated-stream-terminal',
  }
}

function withoutKey(key: string): UnknownRecord {
  const copy = plainRecord()
  delete copy[key]
  return copy
}

function withField(field: string, value: unknown): UnknownRecord {
  const copy = plainRecord()
  copy[field] = value
  return copy
}

function invoke(sink: (record: CompletionEvidence) => void, record: unknown): void {
  Reflect.apply(sink, undefined, [record])
}

let recording = false

function invokeRecorded(sink: (record: CompletionEvidence) => void, record: unknown): void {
  recording = true
  try {
    invoke(sink, record)
  } finally {
    recording = false
  }
}

function logPath(dir: string): string {
  return join(dir, EVIDENCE_FILE)
}

function writeFixture(dir: string, content: string | Buffer): string {
  const target = logPath(dir)
  fs.writeFileSync(target, content)
  fs.chmodSync(target, 0o600)
  assert.equal(modeOf(target), 0o600, 'fixture mode readback')
  return target
}

type PathSnapshot = {
  kind: 'file' | 'dir' | 'symlink' | 'other'
  bytes: Buffer | null
  mode: number
  ino: number
  nlink: number
}

function snapshotPath(path: string): PathSnapshot {
  const info = fs.lstatSync(path)
  const kind: PathSnapshot['kind'] = info.isSymbolicLink()
    ? 'symlink'
    : info.isFile()
      ? 'file'
      : info.isDirectory()
        ? 'dir'
        : 'other'
  return {
    kind,
    bytes: info.isFile() ? fs.readFileSync(path) : null,
    mode: info.mode & 0o7777,
    ino: info.ino,
    nlink: info.nlink,
  }
}

function assertRefused(operation: () => unknown, forbidden: readonly string[] = []): Error {
  let caught: unknown
  try {
    operation()
  } catch (error: unknown) {
    caught = error
  }
  assert.ok(caught instanceof Error, 'expected a synchronous controlled Error')
  assert.match(caught.message, /^Completion evidence rejected: /)
  assert.equal(caught.message.includes('\n'), false, 'error message must be single-line')
  assert.equal(Object.getOwnPropertyDescriptor(caught, 'cause'), undefined, 'error must not expose a cause')
  for (const value of [SENTINEL, tempBase, ...forbidden]) {
    if (value.length > 0) {
      assert.equal(caught.message.includes(value), false, 'error message must not echo input or path values')
    }
  }
  return caught
}

function assertClosedFd(fd: number): void {
  assert.throws(
    () => {
      fs.fstatSync(fd)
    },
    (error: unknown): boolean => {
      if (typeof error !== 'object' || error === null) return false
      return (error as { code?: unknown }).code === 'EBADF'
    },
    'descriptor must be closed',
  )
}

after(() => {
  for (const root of createdRoots) {
    try {
      fs.rmSync(root, { recursive: true, force: true })
    } catch {
      // best-effort cleanup of isolated fixtures
    }
  }
})

type FsMethod = (...args: unknown[]) => unknown
type FsWrapper = (original: FsMethod, args: unknown[]) => unknown

function fsTable(): Record<string, unknown> {
  return fs as unknown as Record<string, unknown>
}

function wrapFs(name: string, wrapper: FsWrapper): () => void {
  const table = fsTable()
  const original = table[name] as FsMethod
  table[name] = function (...args: unknown[]): unknown {
    return wrapper(original, args)
  }
  syncBuiltinESMExports()
  let restored = false
  return () => {
    if (restored) return
    restored = true
    table[name] = original
    syncBuiltinESMExports()
  }
}

function restoreAll(restorers: Array<() => void>): void {
  for (let index = restorers.length - 1; index >= 0; index -= 1) {
    restorers[index]?.()
  }
}

function trackTargetOpens(
  targetPath: string,
  fds: Set<number>,
  onOpen?: (fd: number) => void,
): () => void {
  return wrapFs('openSync', (original, args) => {
    const result = Reflect.apply(original, fs, args)
    if (args[0] === targetPath && typeof result === 'number') {
      fds.add(result)
      if (onOpen !== undefined) onOpen(result)
    }
    return result
  })
}

function seededSink(): { dir: string; target: string; sink: (record: CompletionEvidence) => void } {
  const dir = subdir(newRoot(), 0o700, 'private')
  const sink = createCompletionEvidenceSink(dir)
  sink(makeEvidence(DIGEST_A))
  return { dir, target: logPath(dir), sink }
}

class FakeEvidence {
  requestModel = 'deepseek-v4-flash'
  nativeSessionDigest = DIGEST_A
  completionStatus = 'validated-stream-terminal'
}

type InvalidCase = {
  name: string
  make: () => { value: unknown; verify?: () => void; forbidden?: string[] }
}

function proxyInvalidCase(revoked: boolean): InvalidCase {
  return {
    name: revoked ? 'revoked Proxy' : 'live Proxy',
    make: () => {
      const traps: string[] = []
      const handler: ProxyHandler<UnknownRecord> = {
        get(target, property, receiver) {
          traps.push('get')
          return Reflect.get(target, property, receiver)
        },
        getPrototypeOf(target) {
          traps.push('getPrototypeOf')
          return Reflect.getPrototypeOf(target)
        },
        ownKeys(target) {
          traps.push('ownKeys')
          return Reflect.ownKeys(target)
        },
        getOwnPropertyDescriptor(target, property) {
          traps.push('getOwnPropertyDescriptor')
          return Reflect.getOwnPropertyDescriptor(target, property)
        },
        has(target, property) {
          traps.push('has')
          return Reflect.has(target, property)
        },
      }
      const revocable = Proxy.revocable(plainRecord(), handler)
      if (revoked) revocable.revoke()
      return {
        value: revocable.proxy,
        verify: () => assert.deepEqual(traps, []),
      }
    },
  }
}

const shapeCases: InvalidCase[] = [
  { name: 'null', make: () => ({ value: null }) },
  { name: 'undefined', make: () => ({ value: undefined }) },
  { name: 'number', make: () => ({ value: 42 }) },
  { name: 'bigint', make: () => ({ value: 10n }) },
  { name: 'boolean', make: () => ({ value: true }) },
  { name: 'string', make: () => ({ value: JSON.stringify(plainRecord()) }) },
  { name: 'symbol', make: () => ({ value: Symbol('evidence') }) },
  { name: 'function', make: () => ({ value: () => undefined }) },
  { name: 'array', make: () => ({ value: Object.assign([], plainRecord()) }) },
  { name: 'date object', make: () => ({ value: new Date(0) }) },
  { name: 'map object', make: () => ({ value: new Map() }) },
  { name: 'missing requestModel', make: () => ({ value: withoutKey('requestModel') }) },
  { name: 'missing nativeSessionDigest', make: () => ({ value: withoutKey('nativeSessionDigest') }) },
  { name: 'missing completionStatus', make: () => ({ value: withoutKey('completionStatus') }) },
  { name: 'all fields inherited', make: () => ({ value: Object.create(plainRecord()) }) },
  {
    name: 'inherited extra rawSession',
    make: () => ({ value: Object.assign(Object.create({ rawSession: SENTINEL }), plainRecord()) }),
  },
  { name: 'null prototype', make: () => ({ value: Object.assign(Object.create(null), plainRecord()) }) },
  { name: 'class instance', make: () => ({ value: new FakeEvidence() }) },
  {
    name: 'extra enumerable rawSession',
    make: () => ({ value: Object.assign(plainRecord(), { rawSession: SENTINEL }) }),
  },
  {
    name: 'extra non-enumerable string key',
    make: () => {
      const value = plainRecord()
      Object.defineProperty(value, 'hidden', { value: SENTINEL, enumerable: false })
      return { value }
    },
  },
  {
    name: 'extra non-enumerable Symbol key',
    make: () => {
      const value = plainRecord()
      Object.defineProperty(value, Symbol('hidden'), { value: SENTINEL, enumerable: false })
      return { value }
    },
  },
  {
    name: 'three own keys with Symbol replacing completionStatus',
    make: () => {
      const value: UnknownRecord = {
        requestModel: 'deepseek-v4-flash',
        nativeSessionDigest: DIGEST_A,
        [Symbol('completionStatus')]: 'validated-stream-terminal',
      }
      return { value }
    },
  },
  {
    name: 'non-enumerable requestModel',
    make: () => {
      const value = plainRecord()
      Object.defineProperty(value, 'requestModel', { value: 'deepseek-v4-flash', enumerable: false })
      return { value }
    },
  },
  {
    name: 'non-enumerable nativeSessionDigest',
    make: () => {
      const value = plainRecord()
      Object.defineProperty(value, 'nativeSessionDigest', { value: DIGEST_A, enumerable: false })
      return { value }
    },
  },
  {
    name: 'non-enumerable completionStatus',
    make: () => {
      const value = plainRecord()
      Object.defineProperty(value, 'completionStatus', { value: 'validated-stream-terminal', enumerable: false })
      return { value }
    },
  },
  {
    name: 'getter requestModel is not invoked',
    make: () => {
      let calls = 0
      const value: UnknownRecord = {
        nativeSessionDigest: DIGEST_A,
        completionStatus: 'validated-stream-terminal',
      }
      Object.defineProperty(value, 'requestModel', {
        enumerable: true,
        get() {
          calls += 1
          return 'deepseek-v4-flash'
        },
      })
      return { value, verify: () => assert.equal(calls, 0) }
    },
  },
  {
    name: 'throwing getter nativeSessionDigest is not invoked',
    make: () => {
      let calls = 0
      const value: UnknownRecord = {
        requestModel: 'deepseek-v4-flash',
        completionStatus: 'validated-stream-terminal',
      }
      Object.defineProperty(value, 'nativeSessionDigest', {
        enumerable: true,
        get() {
          calls += 1
          throw new Error(SENTINEL)
        },
      })
      return { value, verify: () => assert.equal(calls, 0) }
    },
  },
  {
    name: 'throwing getter completionStatus is not invoked',
    make: () => {
      let calls = 0
      const value: UnknownRecord = {
        requestModel: 'deepseek-v4-flash',
        nativeSessionDigest: DIGEST_A,
      }
      Object.defineProperty(value, 'completionStatus', {
        enumerable: true,
        get() {
          calls += 1
          throw new Error(SENTINEL)
        },
      })
      return { value, verify: () => assert.equal(calls, 0) }
    },
  },
  {
    name: 'extra getter rawSession is not invoked',
    make: () => {
      let calls = 0
      const value = plainRecord()
      Object.defineProperty(value, 'rawSession', {
        enumerable: true,
        get() {
          calls += 1
          return SENTINEL
        },
      })
      return { value, verify: () => assert.equal(calls, 0) }
    },
  },
  {
    name: 'toJSON is never called',
    make: () => {
      let calls = 0
      const value = plainRecord()
      Object.defineProperty(value, 'toJSON', {
        enumerable: false,
        value() {
          calls += 1
          return SENTINEL
        },
      })
      return { value, verify: () => assert.equal(calls, 0) }
    },
  },
  proxyInvalidCase(false),
  proxyInvalidCase(true),
]

function runInvalidRecordCases(cases: InvalidCase[]): void {
  for (const entry of cases) {
    const root = newRoot()
    const emptyDir = subdir(root, 0o700, 'empty')
    const existingDir = subdir(root, 0o700, 'existing')
    const emptySink = createCompletionEvidenceSink(emptyDir)
    const existingSeed = createCompletionEvidenceSink(existingDir)
    existingSeed(makeEvidence(DIGEST_A))
    const existingSink = createCompletionEvidenceSink(existingDir)
    const existingLog = logPath(existingDir)
    const existingBefore = snapshotPath(existingLog)
    const prepared = entry.make()
    const forbidden = [emptyDir, existingDir, ...(prepared.forbidden ?? [])]

    const emptyError = assertRefused(() => invoke(emptySink, prepared.value), forbidden)
    assert.equal(emptyError.message, 'Completion evidence rejected: invalid record', entry.name)
    assert.deepEqual(fs.readdirSync(emptyDir), [], entry.name + ' must not create a file')
    assert.equal(fs.existsSync(logPath(emptyDir)), false, entry.name)

    const existingError = assertRefused(() => invoke(existingSink, prepared.value), forbidden)
    assert.equal(existingError.message, 'Completion evidence rejected: invalid record', entry.name)
    assert.deepEqual(fs.readdirSync(existingDir).sort(), [EVIDENCE_FILE], entry.name)
    assert.deepEqual(snapshotPath(existingLog), existingBefore, entry.name)

    if (prepared.verify !== undefined) prepared.verify()
  }
}

function addCoercionCase(cases: InvalidCase[], field: string, forbiddenValue: string): void {
  cases.push({
    name: field + ' coercion trap object',
    make: () => {
      let calls = 0
      const trapped: UnknownRecord = {
        toString() {
          calls += 1
          return forbiddenValue
        },
        valueOf() {
          calls += 1
          return forbiddenValue
        },
        toJSON() {
          calls += 1
          return forbiddenValue
        },
        [Symbol.toPrimitive]() {
          calls += 1
          return forbiddenValue
        },
      }
      return {
        value: withField(field, trapped),
        verify: () => assert.equal(calls, 0),
        forbidden: [forbiddenValue],
      }
    },
  })
}

function literalInvalidCases(): InvalidCase[] {
  const cases: InvalidCase[] = []

  const modelStrings = [
    '',
    ' ',
    'deepseek-v4-flash ',
    ' deepseek-v4-flash',
    'DeepSeek-v4-flash',
    'DEEPSEEK-V4-FLASH',
    'deepseek-v4-flash\n',
    'deepseek-v4-flash\0',
    'deepseek-v4-flash-latest',
    'deepseek-v4-flashx',
    'deepseek-v4-flas',
    'deepseek-v4–flash',
    'deepseek_v4_flash',
    'deepseek-v4-flash full',
  ]
  for (const value of modelStrings) {
    cases.push({
      name: 'requestModel literal ' + JSON.stringify(value),
      make: () => ({
        value: withField('requestModel', value),
        forbidden: value.trim().length >= 4 ? [value] : [],
      }),
    })
  }

  const statusStrings = [
    '',
    ' ',
    'validated-stream-terminal ',
    ' validated-stream-terminal',
    'Validated-stream-terminal',
    'validated-stream-terminal\n',
    'validated-stream-terminal\0',
    'validated_stream_terminal',
    'validated-stream-termina',
    'validated-stream-terminalx',
    'validated-stream-terminal extra',
    'validated-stream-terminal\u00a0',
  ]
  for (const value of statusStrings) {
    cases.push({
      name: 'completionStatus literal ' + JSON.stringify(value),
      make: () => ({
        value: withField('completionStatus', value),
        forbidden: value.trim().length >= 4 ? [value] : [],
      }),
    })
  }

  const digestStrings = [
    '',
    ' ',
    'a'.repeat(63),
    'a'.repeat(65),
    'A'.repeat(64),
    'a'.repeat(63) + 'A',
    'G'.repeat(64),
    'g'.repeat(64),
    'a'.repeat(63) + ' ',
    ' ' + 'a'.repeat(64),
    'a'.repeat(64) + '\n',
    '\n' + 'a'.repeat(64),
    'a'.repeat(64) + '\0',
    '0x' + 'a'.repeat(62),
    'a'.repeat(63) + '-',
    'a'.repeat(60) + 'ABCD',
    'a'.repeat(62) + 'é',
    'ａ'.repeat(64),
  ]
  for (const value of digestStrings) {
    cases.push({
      name: 'nativeSessionDigest literal ' + JSON.stringify(value),
      make: () => ({
        value: withField('nativeSessionDigest', value),
        forbidden: value.trim().length >= 4 ? [value] : [],
      }),
    })
  }

  cases.push(
    { name: 'requestModel number', make: () => ({ value: withField('requestModel', 7) }) },
    { name: 'requestModel null', make: () => ({ value: withField('requestModel', null) }) },
    { name: 'requestModel undefined', make: () => ({ value: withField('requestModel', undefined) }) },
    {
      name: 'requestModel boxed String',
      make: () => ({
        value: withField('requestModel', new String('deepseek-v4-flash')),
        forbidden: ['deepseek-v4-flash'],
      }),
    },
    { name: 'requestModel array', make: () => ({ value: withField('requestModel', ['deepseek-v4-flash']) }) },
    { name: 'completionStatus number', make: () => ({ value: withField('completionStatus', 7) }) },
    { name: 'completionStatus null', make: () => ({ value: withField('completionStatus', null) }) },
    { name: 'completionStatus undefined', make: () => ({ value: withField('completionStatus', undefined) }) },
    {
      name: 'completionStatus boxed String',
      make: () => ({
        value: withField('completionStatus', new String('validated-stream-terminal')),
        forbidden: ['validated-stream-terminal'],
      }),
    },
    {
      name: 'completionStatus array',
      make: () => ({ value: withField('completionStatus', ['validated-stream-terminal']) }),
    },
    { name: 'nativeSessionDigest number', make: () => ({ value: withField('nativeSessionDigest', 123) }) },
    { name: 'nativeSessionDigest null', make: () => ({ value: withField('nativeSessionDigest', null) }) },
    { name: 'nativeSessionDigest undefined', make: () => ({ value: withField('nativeSessionDigest', undefined) }) },
    {
      name: 'nativeSessionDigest boxed String',
      make: () => ({ value: withField('nativeSessionDigest', new String(DIGEST_A)), forbidden: [DIGEST_A] }),
    },
    {
      name: 'nativeSessionDigest Buffer',
      make: () => ({ value: withField('nativeSessionDigest', Buffer.from(DIGEST_A)), forbidden: [DIGEST_A] }),
    },
    {
      name: 'nativeSessionDigest array',
      make: () => ({ value: withField('nativeSessionDigest', [DIGEST_A]), forbidden: [DIGEST_A] }),
    },
  )

  addCoercionCase(cases, 'requestModel', 'deepseek-v4-flash')
  addCoercionCase(cases, 'completionStatus', 'validated-stream-terminal')
  addCoercionCase(cases, 'nativeSessionDigest', DIGEST_A)
  return cases
}

test('C1 factory is the only runtime export and returns the synchronous rc.5-assignable sink', () => {
  assert.deepEqual(Object.keys(sinkModule).sort(), ['createCompletionEvidenceSink'])
  assert.equal(typeof sinkModule.createCompletionEvidenceSink, 'function')
  assert.equal(createCompletionEvidenceSink.length, 1)
  const dir = subdir(newRoot(), 0o700, 'private')
  const sink = createCompletionEvidenceSink(dir)
  const rc5Sink: Rc5Sink = sink
  const syncSink: (record: Rc5Record) => void = sink
  assert.equal(typeof rc5Sink, 'function')
  const rc5Result: unknown = rc5Sink(makeEvidence(DIGEST_A))
  assert.equal(rc5Result, undefined)
  assert.equal(typeof rc5Result, 'undefined')
  assert.deepEqual(fs.readFileSync(logPath(dir)), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
  syncSink(makeEvidence(DIGEST_B))
  assert.deepEqual(
    fs.readFileSync(logPath(dir)),
    Buffer.from(expectedLine(DIGEST_A) + expectedLine(DIGEST_B), 'utf8'),
  )
})

test('C1 cold first import has no filesystem side effects', async () => {
  const moduleFile = fs.realpathSync(fileURLToPath(new URL('../src/core/completion-evidence-sink.ts', import.meta.url)))
  const calls: Array<{ name: string; args: unknown[] }> = []
  const restorers: Array<() => void> = []
  const names = [
    'openSync',
    'open',
    'readFileSync',
    'writeFileSync',
    'appendFileSync',
    'mkdirSync',
    'mkdir',
    'rmSync',
    'unlinkSync',
    'renameSync',
    'chmodSync',
    'symlinkSync',
    'linkSync',
    'copyFileSync',
    'statSync',
    'lstatSync',
    'accessSync',
    'existsSync',
    'realpathSync',
    'readdirSync',
    'opendirSync',
    'createReadStream',
    'createWriteStream',
    'truncateSync',
  ]
  try {
    for (const name of names) {
      restorers.push(
        wrapFs(name, (original, args) => {
          calls.push({ name, args })
          return Reflect.apply(original, fs, args)
        }),
      )
    }
    const cold = await import(
      new URL('../src/core/completion-evidence-sink.ts?pf-c2-cold-import', import.meta.url).href
    )
    assert.equal(typeof cold.createCompletionEvidenceSink, 'function')
  } finally {
    restoreAll(restorers)
  }
  const pathOf = (value: unknown): string | undefined => {
    if (typeof value === 'string') return value
    if (value instanceof URL) return fileURLToPath(value)
    return undefined
  }
  const readsOfModuleSource = new Set(['readFileSync', 'openSync', 'open', 'statSync', 'realpathSync'])
  const businessCalls = calls.filter((call) => {
    const source = pathOf(call.args[0])
    const loaderRead = readsOfModuleSource.has(call.name) && source !== undefined && fs.realpathSync(source) === moduleFile
    return !loaderRead
  })
  assert.deepEqual(businessCalls.map((call) => call.name), [])
})

test('C1/C6 no default path or environment unlock; only the constructed directory is written', () => {
  const root = newRoot()
  const dir = subdir(root, 0o700, 'private')
  const envDir = subdir(root, 0o700, 'env-target')
  const envSentinel = join(envDir, 'sentinel')
  fs.writeFileSync(envSentinel, SENTINEL)
  fs.chmodSync(envSentinel, 0o600)
  const envSentinelBefore = snapshotPath(envSentinel)
  const envDirBefore = fs.readdirSync(envDir).sort()
  const cwdDefault = join(process.cwd(), EVIDENCE_FILE)
  const cwdHadDefault = fs.existsSync(cwdDefault)
  assert.equal(cwdHadDefault, false, 'cwd must not already contain a default evidence file')
  const original = new Map<string, string | undefined>()
  const variables = [
    'FLOW_HOME',
    'COMPLETION_EVIDENCE_SINK_DIR',
    'PF_COMPLETION_EVIDENCE_SINK',
    'DSH_COMPLETION_EVIDENCE_SINK',
  ]
  for (const name of variables) {
    original.set(name, process.env[name])
    process.env[name] = envDir
  }
  try {
    const sink = createCompletionEvidenceSink(dir)
    assertRefused(() => invokeRecorded(sink, Object.assign(plainRecord(), { rawSession: SENTINEL })), [dir])
    assert.deepEqual(fs.readdirSync(dir), [])
    assert.deepEqual(fs.readdirSync(envDir).sort(), envDirBefore)
    assert.deepEqual(snapshotPath(envSentinel), envSentinelBefore)
    sink(makeEvidence(DIGEST_A))
    const otherDir = subdir(root, 0o700, 'other')
    const otherSink = createCompletionEvidenceSink(otherDir)
    otherSink(makeEvidence(DIGEST_B))
    assert.deepEqual(fs.readdirSync(dir), [EVIDENCE_FILE])
    assert.deepEqual(fs.readdirSync(otherDir), [EVIDENCE_FILE])
    assert.deepEqual(fs.readFileSync(logPath(dir)), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
    assert.deepEqual(fs.readFileSync(logPath(otherDir)), Buffer.from(expectedLine(DIGEST_B), 'utf8'))
    assert.deepEqual(fs.readdirSync(envDir).sort(), envDirBefore)
    assert.deepEqual(snapshotPath(envSentinel), envSentinelBefore)
    assert.equal(fs.existsSync(cwdDefault), false)
  } finally {
    for (const name of variables) {
      const value = original.get(name)
      if (value === undefined) {
        delete process.env[name]
      } else {
        process.env[name] = value
      }
    }
  }
})

test('C2 invalid record shapes fail closed without getters, toJSON, Proxy traps, or writes', () => {
  runInvalidRecordCases(shapeCases)
})

test('C2 invalid field literals and non-string values fail closed without writes', () => {
  runInvalidRecordCases(literalInvalidCases())
})

test('C2 accepts frozen plain records in any key order with lowercase hex digests', () => {
  const reordered: Rc5Record = {
    completionStatus: 'validated-stream-terminal',
    nativeSessionDigest: DIGEST_B,
    requestModel: 'deepseek-v4-flash',
  }
  const variants: Array<{ name: string; digest: string; record: CompletionEvidence }> = [
    { name: 'frozen record', digest: DIGEST_A, record: Object.freeze(makeEvidence(DIGEST_A)) },
    { name: 'reordered keys', digest: DIGEST_B, record: reordered },
    { name: 'all-zero hex digest', digest: DIGEST_ZERO, record: makeEvidence(DIGEST_ZERO) },
    { name: 'mixed lowercase hex digest', digest: DIGEST_HEX, record: makeEvidence(DIGEST_HEX) },
  ]
  for (const variant of variants) {
    const dir = subdir(newRoot(), 0o700, 'private')
    const sink = createCompletionEvidenceSink(dir)
    const result = sink(variant.record)
    assert.equal(result, undefined, variant.name)
    assert.deepEqual(fs.readFileSync(logPath(dir)), Buffer.from(expectedLine(variant.digest), 'utf8'), variant.name)
  }
})

test('C3 factory rejects missing, relative, aliased, symlinked, or non-0700 directories without side effects', () => {
  const container = newRoot()
  const goodDir = subdir(container, 0o700, 'good')
  const symlinkPath = join(container, 'symlink-to-good')
  fs.symlinkSync(goodDir, symlinkPath)
  const filePath = join(container, 'not-a-directory')
  fs.writeFileSync(filePath, SENTINEL)
  fs.chmodSync(filePath, 0o600)
  assert.equal(modeOf(filePath), 0o600)
  const badModeDirs: string[] = []
  for (const mode of [0o755, 0o750, 0o770]) {
    badModeDirs.push(subdir(container, mode, 'mode-' + mode.toString(8)))
  }
  const missing = join(container, 'missing')
  const fixturePaths = [goodDir, symlinkPath, filePath, ...badModeDirs]
  const beforeListing = fs.readdirSync(container).sort()
  const beforeSnapshots = new Map(fixturePaths.map((path) => [path, snapshotPath(path)]))

  const badValues: Array<{ label: string; value: unknown }> = [
    { label: 'empty string', value: '' },
    { label: 'relative dot', value: '.' },
    { label: 'relative path', value: 'relative/path' },
    { label: 'non-string number', value: 42 },
    { label: 'non-string null', value: null },
    { label: 'non-string undefined', value: undefined },
    { label: 'non-string object', value: {} },
    { label: 'non-string array', value: [goodDir] },
    { label: 'NUL byte', value: goodDir + '\0' },
    { label: 'trailing slash alias', value: goodDir + '/' },
    { label: 'dot segment alias', value: goodDir + '/.' },
    { label: 'inner dot segment', value: goodDir + '/./' },
    { label: 'double slash alias', value: container + '//' + basename(goodDir) },
    {
      label: 'parent dotdot alias',
      value: container + '/../' + basename(container) + '/' + basename(goodDir),
    },
    { label: 'missing directory', value: missing },
    { label: 'symlink directory', value: symlinkPath },
    { label: 'regular file path', value: filePath },
    ...badModeDirs.map((value) => ({ label: 'non-0700 directory', value })),
  ]

  for (const entry of badValues) {
    const forbidden = typeof entry.value === 'string' && entry.value.length >= 4 ? [entry.value] : []
    const error = assertRefused(
      () => Reflect.apply(createCompletionEvidenceSink, undefined, [entry.value]),
      forbidden,
    )
    assert.equal(error.message, 'Completion evidence rejected: invalid directory', entry.label)
    assert.deepEqual(fs.readdirSync(container).sort(), beforeListing, entry.label + ' must not change entries')
    for (const path of fixturePaths) {
      assert.deepEqual(snapshotPath(path), beforeSnapshots.get(path), entry.label + ' must not modify ' + path)
    }
    assert.equal(fs.existsSync(missing), false, 'missing directory must not be created')
  }
  assert.equal(modeOf(goodDir), 0o700)
  assert.deepEqual(fs.readdirSync(goodDir), [])
  const sink = createCompletionEvidenceSink(goodDir)
  assert.equal(typeof sink, 'function')
  assert.deepEqual(fs.readdirSync(goodDir), [], 'factory must not create the log eagerly')
})

test('C3 lazy exclusive creation writes only the fixed 0600 log and rejects unexpected appearance', () => {
  const root = newRoot()
  const dir = subdir(root, 0o700, 'private')
  const siblingDir = subdir(root, 0o700, 'sibling')
  const siblingSentinel = join(siblingDir, 'sentinel.txt')
  fs.writeFileSync(siblingSentinel, SENTINEL)
  fs.chmodSync(siblingSentinel, 0o600)
  const siblingBefore = snapshotPath(siblingSentinel)
  const externalRoot = newRoot()
  const externalDir = subdir(externalRoot, 0o700, 'external')
  const externalSentinel = join(externalDir, 'sentinel.txt')
  fs.writeFileSync(externalSentinel, SENTINEL)
  fs.chmodSync(externalSentinel, 0o600)
  const externalBefore = snapshotPath(externalSentinel)
  const externalListing = fs.readdirSync(externalDir).sort()

  const sink = createCompletionEvidenceSink(dir)
  assert.deepEqual(fs.readdirSync(dir), [])
  assertRefused(() => invokeRecorded(sink, Object.assign(plainRecord(), { rawSession: SENTINEL })), [dir])
  assert.deepEqual(fs.readdirSync(dir), [])
  const result: unknown = sink(makeEvidence(DIGEST_A))
  assert.equal(result, undefined)
  assert.deepEqual(fs.readdirSync(dir), [EVIDENCE_FILE])
  const target = logPath(dir)
  const info = fs.lstatSync(target)
  assert.equal(info.isFile(), true)
  assert.equal(info.isSymbolicLink(), false)
  assert.equal(info.nlink, 1)
  assert.equal(modeOf(target), 0o600)
  assert.equal(info.uid, process.getuid?.())
  assert.equal(fs.lstatSync(dir).mode & 0o7777, 0o700)
  assert.deepEqual(fs.readFileSync(target), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
  assert.deepEqual(snapshotPath(siblingSentinel), siblingBefore)
  assert.deepEqual(fs.readdirSync(siblingDir).sort(), ['sentinel.txt'])
  assert.deepEqual(snapshotPath(externalSentinel), externalBefore)
  assert.deepEqual(fs.readdirSync(externalDir).sort(), externalListing)

  const unexpectedRoot = newRoot()
  const unexpectedDir = subdir(unexpectedRoot, 0o700, 'private')
  const unexpectedSink = createCompletionEvidenceSink(unexpectedDir)
  const unexpectedTarget = logPath(unexpectedDir)
  fs.writeFileSync(unexpectedTarget, expectedLine(DIGEST_A))
  fs.chmodSync(unexpectedTarget, 0o600)
  assert.equal(modeOf(unexpectedTarget), 0o600)
  const appearedBefore = snapshotPath(unexpectedTarget)
  assertRefused(() => invoke(unexpectedSink, makeEvidence(DIGEST_B)), [unexpectedDir, unexpectedTarget])
  assert.deepEqual(snapshotPath(unexpectedTarget), appearedBefore)
  assert.deepEqual(fs.readdirSync(unexpectedDir), [EVIDENCE_FILE])
  assertRefused(() => invoke(unexpectedSink, makeEvidence(DIGEST_B)), [unexpectedDir])
  assert.deepEqual(snapshotPath(unexpectedTarget), appearedBefore)
  const adopted = createCompletionEvidenceSink(unexpectedDir)
  adopted(makeEvidence(DIGEST_B))
  assert.deepEqual(
    fs.readFileSync(unexpectedTarget),
    Buffer.concat([appearedBefore.bytes ?? Buffer.alloc(0), Buffer.from(expectedLine(DIGEST_B), 'utf8')]),
  )
})

test('C3 existing target attributes and identity are enforced at factory creation', () => {
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    writeFixture(dir, '')
    const sink = createCompletionEvidenceSink(dir)
    sink(makeEvidence(DIGEST_A))
    assert.deepEqual(fs.readFileSync(logPath(dir)), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
    assert.equal(modeOf(logPath(dir)), 0o600)
  }
  for (const badMode of [0o644, 0o400, 0o700]) {
    const dir = subdir(newRoot(), 0o700, 'private')
    const target = writeFixture(dir, expectedLine(DIGEST_A))
    fs.chmodSync(target, badMode)
    assert.equal(modeOf(target), badMode, 'bad-mode fixture readback')
    const before = snapshotPath(target)
    assertRefused(() => createCompletionEvidenceSink(dir), [dir, target])
    assert.deepEqual(snapshotPath(target), before)
  }
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    const external = subdir(newRoot(), 0o700, 'external')
    const sentinelFile = join(external, 'sentinel.jsonl')
    fs.writeFileSync(sentinelFile, expectedLine(DIGEST_B))
    fs.chmodSync(sentinelFile, 0o600)
    const sentinelBefore = snapshotPath(sentinelFile)
    fs.symlinkSync(sentinelFile, logPath(dir))
    const linkBefore = snapshotPath(logPath(dir))
    assert.equal(linkBefore.kind, 'symlink')
    assertRefused(() => createCompletionEvidenceSink(dir), [dir, sentinelFile, logPath(dir)])
    assert.deepEqual(snapshotPath(sentinelFile), sentinelBefore)
    assert.deepEqual(snapshotPath(logPath(dir)), linkBefore)
  }
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    fs.mkdirSync(logPath(dir), { mode: 0o700 })
    fs.chmodSync(logPath(dir), 0o700)
    assert.equal(modeOf(logPath(dir)), 0o700)
    const before = snapshotPath(logPath(dir))
    assertRefused(() => createCompletionEvidenceSink(dir), [dir])
    assert.deepEqual(snapshotPath(logPath(dir)), before)
    assert.deepEqual(fs.readdirSync(logPath(dir)), [])
  }
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    const target = writeFixture(dir, expectedLine(DIGEST_A))
    const alias = join(dir, 'alias.jsonl')
    fs.linkSync(target, alias)
    assert.equal(fs.lstatSync(target).nlink, 2)
    const targetBefore = snapshotPath(target)
    const aliasBefore = snapshotPath(alias)
    assertRefused(() => createCompletionEvidenceSink(dir), [dir, target, alias])
    assert.deepEqual(snapshotPath(target), targetBefore)
    assert.deepEqual(snapshotPath(alias), aliasBefore)
  }
})

test('C3 target replacement, disappearance, symlink, hard link, and mode or length drift are rejected without side effects', () => {
  {
    const { dir, target, sink } = seededSink()
    const originalBytes = fs.readFileSync(target)
    const moved = join(dir, 'original.bak')
    fs.renameSync(target, moved)
    fs.writeFileSync(target, originalBytes)
    fs.chmodSync(target, 0o600)
    assert.equal(modeOf(target), 0o600)
    const movedBefore = snapshotPath(moved)
    const replacementBefore = snapshotPath(target)
    assert.notEqual(movedBefore.ino, replacementBefore.ino)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target, moved])
    assert.deepEqual(snapshotPath(moved), movedBefore)
    assert.deepEqual(snapshotPath(target), replacementBefore)
  }
  {
    const { dir, target, sink } = seededSink()
    const external = subdir(newRoot(), 0o700, 'external')
    const sentinelFile = join(external, 'sentinel')
    fs.writeFileSync(sentinelFile, expectedLine(DIGEST_B))
    fs.chmodSync(sentinelFile, 0o600)
    const sentinelBefore = snapshotPath(sentinelFile)
    const moved = join(dir, 'original.bak')
    fs.renameSync(target, moved)
    const movedBefore = snapshotPath(moved)
    fs.symlinkSync(sentinelFile, target)
    assert.equal(fs.lstatSync(target).isSymbolicLink(), true)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_A)), [dir, target, sentinelFile])
    assert.deepEqual(snapshotPath(sentinelFile), sentinelBefore)
    assert.deepEqual(snapshotPath(moved), movedBefore)
    assert.equal(fs.lstatSync(target).isSymbolicLink(), true)
  }
  {
    const { dir, target, sink } = seededSink()
    fs.unlinkSync(target)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
    assert.equal(fs.existsSync(target), false)
    assert.deepEqual(fs.readdirSync(dir), [])
  }
  {
    const { dir, target, sink } = seededSink()
    const alias = join(dir, 'alias.jsonl')
    fs.linkSync(target, alias)
    assert.equal(fs.lstatSync(target).nlink, 2)
    const targetBefore = snapshotPath(target)
    const aliasBefore = snapshotPath(alias)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target, alias])
    assert.deepEqual(snapshotPath(target), targetBefore)
    assert.deepEqual(snapshotPath(alias), aliasBefore)
  }
  {
    const { dir, target, sink } = seededSink()
    fs.chmodSync(target, 0o644)
    assert.equal(modeOf(target), 0o644)
    const before = snapshotPath(target)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
    assert.deepEqual(snapshotPath(target), before)
    assert.equal(modeOf(target), 0o644)
  }
  {
    const { dir, target, sink } = seededSink()
    fs.chmodSync(dir, 0o755)
    assert.equal(modeOf(dir), 0o755)
    const logBefore = snapshotPath(target)
    const dirBefore = snapshotPath(dir)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
    assert.deepEqual(snapshotPath(target), logBefore)
    assert.deepEqual(snapshotPath(dir), dirBefore)
  }
  {
    const { dir, sink } = seededSink()
    const parent = dirname(dir)
    const movedDir = join(parent, 'moved-private')
    const movedLog = join(movedDir, EVIDENCE_FILE)
    fs.renameSync(dir, movedDir)
    fs.mkdirSync(dir, { mode: 0o700 })
    fs.chmodSync(dir, 0o700)
    assert.equal(modeOf(dir), 0o700)
    const replacementLog = logPath(dir)
    fs.writeFileSync(replacementLog, expectedLine(DIGEST_A))
    fs.chmodSync(replacementLog, 0o600)
    assert.equal(modeOf(replacementLog), 0o600)
    const movedBefore = snapshotPath(movedLog)
    const replacementBefore = snapshotPath(replacementLog)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [parent, dir, movedDir, movedLog])
    assert.deepEqual(snapshotPath(movedLog), movedBefore)
    assert.deepEqual(snapshotPath(replacementLog), replacementBefore)
  }
  {
    const { dir, target, sink } = seededSink()
    const parent = dirname(dir)
    const movedDir = join(parent, 'moved-private')
    const movedLog = join(movedDir, EVIDENCE_FILE)
    const logBefore = snapshotPath(target)
    fs.renameSync(dir, movedDir)
    fs.symlinkSync(movedDir, dir)
    assert.equal(fs.lstatSync(dir).isSymbolicLink(), true)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [parent, dir, movedDir, target])
    assert.deepEqual(snapshotPath(movedLog), logBefore)
    assert.equal(fs.lstatSync(dir).isSymbolicLink(), true)
  }
  {
    const { dir, target, sink } = seededSink()
    fs.appendFileSync(target, expectedLine(DIGEST_B))
    const before = snapshotPath(target)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_HEX)), [dir, target])
    assert.deepEqual(snapshotPath(target), before)
  }
  {
    const { dir, target, sink } = seededSink()
    fs.truncateSync(target, Math.floor(LINE_BYTES / 2))
    const before = snapshotPath(target)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
    assert.deepEqual(snapshotPath(target), before)
  }
})

test('C3 empty files are accepted and only the last complete line is validated', () => {
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    writeFixture(dir, '')
    const sink = createCompletionEvidenceSink(dir)
    sink(makeEvidence(DIGEST_A))
    assert.deepEqual(fs.readFileSync(logPath(dir)), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
  }
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    const garbage = Buffer.alloc(LINE_BYTES, 0x78)
    const validLast = Buffer.from(expectedLine(DIGEST_B), 'utf8')
    writeFixture(dir, Buffer.concat([garbage, validLast]))
    assert.equal(fs.lstatSync(logPath(dir)).size, 2 * LINE_BYTES)
    const sink = createCompletionEvidenceSink(dir)
    sink(makeEvidence(DIGEST_A))
    assert.deepEqual(
      fs.readFileSync(logPath(dir)),
      Buffer.concat([garbage, validLast, Buffer.from(expectedLine(DIGEST_A), 'utf8')]),
    )
  }
})

test('C3 bad tail bytes of every kind stop appends and remain untouched', () => {
  const lineA = expectedLine(DIGEST_A)
  const base = Buffer.from(lineA, 'utf8')
  const digestOffset = base.indexOf(Buffer.from(DIGEST_A, 'utf8'))
  const modelOffset = base.indexOf(Buffer.from('deepseek-v4-flash', 'utf8'))
  assert.ok(digestOffset > 0)
  assert.ok(modelOffset > 0)
  const mutated = (index: number, value: number): Buffer => {
    const copy = Buffer.from(base)
    copy[index] = value
    return copy
  }
  const garbage = Buffer.alloc(LINE_BYTES, 0x78)
  garbage[LINE_BYTES - 1] = 0x0a
  const invalidUtf8 = Buffer.alloc(LINE_BYTES, 0xff)
  invalidUtf8[LINE_BYTES - 1] = 0x0a
  const reorderedLine =
    '{"nativeSessionDigest":"' +
    DIGEST_A +
    '","requestModel":"deepseek-v4-flash","completionStatus":"validated-stream-terminal"}\n'
  assert.equal(Buffer.byteLength(reorderedLine, 'utf8'), LINE_BYTES)

  const fixtures: Array<{ name: string; content: Buffer }> = [
    { name: 'one partial byte', content: Buffer.from('{', 'utf8') },
    { name: 'truncated tail', content: base.subarray(0, 23) },
    { name: 'valid line with LF removed', content: base.subarray(0, LINE_BYTES - 1) },
    { name: 'LF replaced by space (same length)', content: mutated(LINE_BYTES - 1, 0x20) },
    { name: 'extra partial byte after valid line', content: Buffer.concat([base, Buffer.from('x', 'utf8')]) },
    { name: 'extra LF after valid line', content: Buffer.concat([base, Buffer.from('\n', 'utf8')]) },
    { name: 'same length digest with uppercase', content: mutated(digestOffset, 0x41) },
    { name: 'same length wrong status field', content: mutated(LINE_BYTES - 4, 0x78) },
    { name: 'same length wrong requestModel field', content: mutated(modelOffset, 0x44) },
    { name: 'same length reordered keys', content: Buffer.from(reorderedLine, 'utf8') },
    { name: 'garbage with LF', content: garbage },
    { name: 'invalid UTF-8 with LF', content: invalidUtf8 },
    {
      name: 'valid line followed by wrong tail',
      content: Buffer.concat([base, Buffer.from(reorderedLine, 'utf8')]),
    },
  ]

  for (const fixture of fixtures) {
    const dir = subdir(newRoot(), 0o700, 'private')
    const target = writeFixture(dir, fixture.content)
    const before = snapshotPath(target)
    const sink = createCompletionEvidenceSink(dir)
    const forbidden = [dir, target]
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), forbidden)
    assert.deepEqual(snapshotPath(target), before, fixture.name)
    assert.deepEqual(fs.readdirSync(dir), [EVIDENCE_FILE], fixture.name)
    assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), forbidden)
    assert.deepEqual(snapshotPath(target), before, fixture.name + ' after poison')
  }
})

test('C4 writes one compact line with fixed key order and a single LF, synchronously visible', () => {
  const dir = subdir(newRoot(), 0o700, 'private')
  const sink = createCompletionEvidenceSink(dir)
  const returned: unknown = sink(makeEvidence(DIGEST_A))
  assert.equal(returned, undefined)
  const target = logPath(dir)
  const bytes = fs.readFileSync(target)
  const text = bytes.toString('utf8')
  assert.equal(text, expectedLine(DIGEST_A))
  assert.equal(text.endsWith('\n'), true)
  assert.equal(text.endsWith('\n\n'), false)
  assert.equal(text.includes('\r'), false)
  assert.equal(bytes[0], 0x7b)
  assert.equal(bytes[bytes.length - 1], 0x0a)
  assert.equal(bytes.indexOf(0x0a), bytes.length - 1)
  assert.equal(bytes.length, Buffer.byteLength(expectedLine(DIGEST_A), 'utf8'))
  const parsed: unknown = JSON.parse(text.slice(0, -1))
  assert.ok(typeof parsed === 'object' && parsed !== null)
  assert.deepEqual(Object.keys(parsed as Record<string, unknown>), [
    'requestModel',
    'nativeSessionDigest',
    'completionStatus',
  ])
  assert.equal(JSON.stringify(parsed) + '\n', text)
  assert.deepEqual(parsed, {
    requestModel: 'deepseek-v4-flash',
    nativeSessionDigest: DIGEST_A,
    completionStatus: 'validated-stream-terminal',
  })
})

test('C4 keeps duplicate observations and appends after reopening without truncation', () => {
  const dir = subdir(newRoot(), 0o700, 'private')
  const sink = createCompletionEvidenceSink(dir)
  sink(makeEvidence(DIGEST_A))
  sink(makeEvidence(DIGEST_A))
  sink(makeEvidence(DIGEST_B))
  const target = logPath(dir)
  const inoAfterCreate = fs.lstatSync(target).ino
  const reopened = createCompletionEvidenceSink(dir)
  assert.equal(reopened(makeEvidence(DIGEST_A)), undefined)
  const expected = expectedLine(DIGEST_A) + expectedLine(DIGEST_A) + expectedLine(DIGEST_B) + expectedLine(DIGEST_A)
  assert.deepEqual(fs.readFileSync(target), Buffer.from(expected, 'utf8'))
  assert.equal(fs.lstatSync(target).ino, inoAfterCreate)
  assert.equal(modeOf(target), 0o600)
  assert.equal(fs.lstatSync(target).nlink, 1)
  const lines = fs.readFileSync(target, 'utf8').split('\n')
  assert.equal(lines.length, 5)
  assert.equal(lines[4], '')
  assert.equal(lines[0], lines[1])
})

test('C4 a record is one Buffer writeSync, then one fsyncSync, then one closeSync before return', () => {
  const dir = subdir(newRoot(), 0o700, 'private')
  const targetPath = logPath(dir)
  const sink = createCompletionEvidenceSink(dir)
  const targetFds = new Set<number>()
  const events: string[] = []
  const writes: Array<{ buffer: unknown; offset: unknown; length: unknown; position: unknown }> = []
  const writeResults: unknown[] = []
  let fsyncCalls = 0
  let closeCalls = 0
  const restorers: Array<() => void> = []
  restorers.push(trackTargetOpens(targetPath, targetFds))
  restorers.push(
    wrapFs('writeSync', (original, args) => {
      const fd = args[0]
      const isTarget = typeof fd === 'number' && targetFds.has(fd)
      if (isTarget) {
        events.push('write')
        writes.push({ buffer: args[1], offset: args[2], length: args[3], position: args[4] })
      }
      const result = Reflect.apply(original, fs, args)
      if (isTarget) writeResults.push(result)
      return result
    }),
  )
  restorers.push(
    wrapFs('fsyncSync', (original, args) => {
      const fd = args[0]
      if (typeof fd === 'number' && targetFds.has(fd)) {
        fsyncCalls += 1
        events.push('fsync')
      }
      return Reflect.apply(original, fs, args)
    }),
  )
  restorers.push(
    wrapFs('closeSync', (original, args) => {
      const fd = args[0]
      if (typeof fd === 'number' && targetFds.has(fd)) {
        closeCalls += 1
        events.push('close')
      }
      return Reflect.apply(original, fs, args)
    }),
  )
  try {
    const first: unknown = sink(makeEvidence(DIGEST_A))
    assert.equal(first, undefined)
    assert.deepEqual(events, ['write', 'fsync', 'close'])
    assert.equal(writes.length, 1)
    assert.equal(writeResults.length, 1)
    assert.equal(fsyncCalls, 1)
    assert.equal(closeCalls, 1)
    const write = writes[0]
    assert.ok(write !== undefined)
    assert.equal(Buffer.isBuffer(write.buffer), true)
    assert.equal(write.offset, 0)
    assert.equal(write.length, LINE_BYTES)
    assert.equal(write.position, null)
    assert.deepEqual(Buffer.from(write.buffer as Buffer), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
    assert.equal(writeResults[0], LINE_BYTES)
    assert.deepEqual(fs.readFileSync(targetPath), Buffer.from(expectedLine(DIGEST_A), 'utf8'))

    events.length = 0
    writes.length = 0
    writeResults.length = 0
    fsyncCalls = 0
    closeCalls = 0
    sink(makeEvidence(DIGEST_B))
    assert.deepEqual(events, ['write', 'fsync', 'close'])
    assert.equal(writes.length, 1)
    assert.equal(writeResults[0], LINE_BYTES)
    assert.equal(fsyncCalls, 1)
    assert.equal(closeCalls, 1)
    assert.deepEqual(
      fs.readFileSync(targetPath),
      Buffer.from(expectedLine(DIGEST_A) + expectedLine(DIGEST_B), 'utf8'),
    )
  } finally {
    restoreAll(restorers)
  }
})

test('C5 write, fsync, and close failures poison the instance without retry or rollback', () => {
  {
    const { dir, target, sink } = seededSink()
    const originalContent = fs.readFileSync(target)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) writeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) {
          fsyncCalls += 1
          throw new Error(SENTINEL)
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      const withLine = Buffer.concat([originalContent, Buffer.from(expectedLine(DIGEST_B), 'utf8')])
      assert.deepEqual(fs.readFileSync(target), withLine, 'the complete line survives an fsync failure')
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 1)
      assert.equal(closeCalls, 1)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_HEX)), [dir, target])
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 1)
      assert.equal(closeCalls, 1)
      assert.deepEqual(fs.readFileSync(target), withLine)
    } finally {
      restoreAll(restorers)
    }
  }
  {
    const { dir, target, sink } = seededSink()
    const originalContent = fs.readFileSync(target)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) writeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) {
          closeCalls += 1
          Reflect.apply(original, fs, args)
          throw new Error(SENTINEL)
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      const withLine = Buffer.concat([originalContent, Buffer.from(expectedLine(DIGEST_B), 'utf8')])
      assert.deepEqual(fs.readFileSync(target), withLine, 'the complete line survives a close failure')
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 1)
      assert.equal(closeCalls, 1)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_HEX)), [dir, target])
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 1)
      assert.equal(closeCalls, 1)
      assert.deepEqual(fs.readFileSync(target), withLine)
    } finally {
      restoreAll(restorers)
    }
  }
  {
    const { dir, target, sink } = seededSink()
    const originalContent = fs.readFileSync(target)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) {
          writeCalls += 1
          throw new Error(SENTINEL)
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.deepEqual(fs.readFileSync(target), originalContent)
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      const fd = Array.from(fds)[0]
      assert.ok(fd !== undefined)
      assertClosedFd(fd)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_HEX)), [dir, target])
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      assert.deepEqual(fs.readFileSync(target), originalContent)
    } finally {
      restoreAll(restorers)
    }
  }
})

test('C5 short writes, zero writes, and creation-phase partial writes leave exact residuals and no retry', () => {
  {
    const { dir, target, sink } = seededSink()
    const originalContent = fs.readFileSync(target)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        const fd = args[0]
        if (recording && typeof fd === 'number' && fds.has(fd)) {
          writeCalls += 1
          const buffer = args[1] as Buffer
          return Reflect.apply(original, fs, [fd, buffer, 0, 17, null])
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      const residual = Buffer.concat([
        originalContent,
        Buffer.from(expectedLine(DIGEST_B), 'utf8').subarray(0, 17),
      ])
      assert.deepEqual(fs.readFileSync(target), residual)
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_HEX)), [dir, target])
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      assert.deepEqual(fs.readFileSync(target), residual)
    } finally {
      restoreAll(restorers)
    }
    const fresh = createCompletionEvidenceSink(dir)
    assertRefused(() => invoke(fresh, makeEvidence(DIGEST_HEX)), [dir, target])
    assert.deepEqual(
      fs.readFileSync(target),
      Buffer.concat([originalContent, Buffer.from(expectedLine(DIGEST_B), 'utf8').subarray(0, 17)]),
    )
  }
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    const target = logPath(dir)
    const sink = createCompletionEvidenceSink(dir)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        const fd = args[0]
        if (recording && typeof fd === 'number' && fds.has(fd)) {
          writeCalls += 1
          const buffer = args[1] as Buffer
          return Reflect.apply(original, fs, [fd, buffer, 0, 11, null])
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_A)), [dir, target])
      const residual = Buffer.from(expectedLine(DIGEST_A), 'utf8').subarray(0, 11)
      assert.deepEqual(fs.readdirSync(dir), [EVIDENCE_FILE])
      assert.equal(modeOf(target), 0o600)
      assert.deepEqual(fs.readFileSync(target), residual)
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      const fresh = createCompletionEvidenceSink(dir)
      assertRefused(() => invoke(fresh, makeEvidence(DIGEST_A)), [dir, target])
      assert.deepEqual(fs.readFileSync(target), residual)
    } finally {
      restoreAll(restorers)
    }
  }
  {
    const { dir, target, sink } = seededSink()
    const before = snapshotPath(target)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        const fd = args[0]
        if (recording && typeof fd === 'number' && fds.has(fd)) {
          writeCalls += 1
          return 0
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.deepEqual(snapshotPath(target), before)
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_HEX)), [dir, target])
      assert.equal(writeCalls, 1)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      assert.deepEqual(snapshotPath(target), before)
    } finally {
      restoreAll(restorers)
    }
  }
})

test('C5 post-open identity, tail, and read failures close once without writing; open and creation failures leave declared residue', () => {
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    const badLine = expectedLine(DIGEST_A).replace(DIGEST_A, 'A' + DIGEST_A.slice(1))
    const target = writeFixture(dir, badLine)
    const before = snapshotPath(target)
    const sink = createCompletionEvidenceSink(dir)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) writeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.deepEqual(snapshotPath(target), before)
      assert.equal(writeCalls, 0)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      const fd = Array.from(fds)[0]
      assert.ok(fd !== undefined)
      assertClosedFd(fd)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.equal(writeCalls, 0)
      assert.equal(closeCalls, 1)
      assert.deepEqual(snapshotPath(target), before)
    } finally {
      restoreAll(restorers)
    }
  }
  {
    const { dir, target, sink } = seededSink()
    const before = snapshotPath(target)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let readCalls = 0
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('readSync', (original, args) => {
        const fd = args[0]
        if (recording && typeof fd === 'number' && fds.has(fd)) {
          readCalls += 1
          const buffer = args[1] as Buffer
          return Reflect.apply(original, fs, [fd, buffer, 0, 7, args[4]])
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) writeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.deepEqual(snapshotPath(target), before)
      assert.equal(readCalls, 1)
      assert.equal(writeCalls, 0)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      const fd = Array.from(fds)[0]
      assert.ok(fd !== undefined)
      assertClosedFd(fd)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.equal(readCalls, 1)
      assert.equal(writeCalls, 0)
      assert.equal(closeCalls, 1)
      assert.deepEqual(snapshotPath(target), before)
    } finally {
      restoreAll(restorers)
    }
  }
  {
    const { dir, target, sink } = seededSink()
    const moved = join(dir, 'moved.jsonl')
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let swapped = false
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('lstatSync', (original, args) => {
        const result = Reflect.apply(original, fs, args)
        if (!swapped && args[0] === target) {
          swapped = true
          fs.renameSync(target, moved)
          fs.writeFileSync(target, expectedLine(DIGEST_A))
          fs.chmodSync(target, 0o600)
        }
        return result
      }),
    )
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) writeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target, moved])
      assert.equal(swapped, true)
      assert.equal(writeCalls, 0)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      assert.equal(modeOf(target), 0o600)
      assert.deepEqual(fs.readFileSync(target), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
      assert.deepEqual(fs.readFileSync(moved), Buffer.from(expectedLine(DIGEST_A), 'utf8'))
      const fd = Array.from(fds)[0]
      assert.ok(fd !== undefined)
      assertClosedFd(fd)
    } finally {
      restoreAll(restorers)
    }
  }
  {
    const dir = subdir(newRoot(), 0o700, 'private')
    const target = logPath(dir)
    const sink = createCompletionEvidenceSink(dir)
    const fds = new Set<number>()
    const restorers: Array<() => void> = []
    let fstatFaults = 0
    let writeCalls = 0
    let fsyncCalls = 0
    let closeCalls = 0
    restorers.push(trackTargetOpens(target, fds))
    restorers.push(
      wrapFs('fstatSync', (original, args) => {
        const fd = args[0]
        if (recording && typeof fd === 'number' && fds.has(fd) && fstatFaults === 0) {
          fstatFaults += 1
          throw new Error(SENTINEL)
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('writeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) writeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('fsyncSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) fsyncCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording && typeof args[0] === 'number' && fds.has(args[0])) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_A)), [dir, target])
      assert.equal(fstatFaults, 1)
      assert.deepEqual(fs.readdirSync(dir), [EVIDENCE_FILE])
      assert.equal(fs.lstatSync(target).size, 0)
      assert.equal(modeOf(target), 0o600)
      assert.equal(writeCalls, 0)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      const fd = Array.from(fds)[0]
      assert.ok(fd !== undefined)
      assertClosedFd(fd)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_A)), [dir, target])
      assert.equal(fstatFaults, 1)
      assert.equal(writeCalls, 0)
      assert.equal(fsyncCalls, 0)
      assert.equal(closeCalls, 1)
      assert.equal(fs.lstatSync(target).size, 0)
    } finally {
      restoreAll(restorers)
    }
    assert.equal(fs.lstatSync(target).size, 0)
    const fresh = createCompletionEvidenceSink(dir)
    fresh(makeEvidence(DIGEST_B))
    assert.deepEqual(fs.readFileSync(target), Buffer.from(expectedLine(DIGEST_B), 'utf8'))
  }
  {
    const { dir, target, sink } = seededSink()
    const before = snapshotPath(target)
    const restorers: Array<() => void> = []
    let openFaults = 0
    let closeCalls = 0
    restorers.push(
      wrapFs('openSync', (original, args) => {
        if (args[0] === target && openFaults === 0) {
          openFaults += 1
          throw new Error(SENTINEL)
        }
        return Reflect.apply(original, fs, args)
      }),
    )
    restorers.push(
      wrapFs('closeSync', (original, args) => {
        if (recording) closeCalls += 1
        return Reflect.apply(original, fs, args)
      }),
    )
    try {
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.equal(openFaults, 1)
      assert.equal(closeCalls, 0)
      assert.deepEqual(snapshotPath(target), before)
      assertRefused(() => invokeRecorded(sink, makeEvidence(DIGEST_B)), [dir, target])
      assert.equal(openFaults, 1)
      assert.equal(closeCalls, 0)
      assert.deepEqual(snapshotPath(target), before)
    } finally {
      restoreAll(restorers)
    }
  }
})

test('C5 errors are constant, leak no paths or causes, and storage failure poisons only the affected instance', () => {
  const root = newRoot()
  const badDir = subdir(root, 0o700, 'bad')
  const goodDir = subdir(root, 0o700, 'good')
  const badSink = createCompletionEvidenceSink(badDir)
  const goodSink = createCompletionEvidenceSink(goodDir)
  badSink(makeEvidence(DIGEST_A))
  fs.chmodSync(badDir, 0o755)
  assert.equal(modeOf(badDir), 0o755)
  const badLog = logPath(badDir)
  const badLogBefore = snapshotPath(badLog)
  const firstError = assertRefused(() => invoke(badSink, makeEvidence(DIGEST_B)), [root, badDir, badLog])
  assert.equal(firstError.message, 'Completion evidence rejected: storage failure')
  assert.equal(Object.prototype.hasOwnProperty.call(firstError, 'cause'), false)
  assert.deepEqual(snapshotPath(badLog), badLogBefore)

  goodSink(makeEvidence(DIGEST_B))
  assert.deepEqual(fs.readFileSync(logPath(goodDir)), Buffer.from(expectedLine(DIGEST_B), 'utf8'))

  fs.chmodSync(badDir, 0o700)
  assert.equal(modeOf(badDir), 0o700)
  const poisonedError = assertRefused(() => invoke(badSink, makeEvidence(DIGEST_HEX)), [root, badDir, badLog])
  assert.equal(poisonedError.message, 'Completion evidence rejected: storage stopped after failure')
  assert.deepEqual(snapshotPath(badLog), badLogBefore)
  goodSink(makeEvidence(DIGEST_A))
  assert.deepEqual(
    fs.readFileSync(logPath(goodDir)),
    Buffer.from(expectedLine(DIGEST_B) + expectedLine(DIGEST_A), 'utf8'),
  )
})

test('C6 implementation and test depend only on Node built-ins and the module under test', () => {
  const implementationPath = fileURLToPath(
    new URL('../src/core/completion-evidence-sink.ts', import.meta.url),
  )
  const testPath = fileURLToPath(new URL('./completion-evidence-sink.test.ts', import.meta.url))
  const implementation = fs.readFileSync(implementationPath, 'utf8')
  const testSource = fs.readFileSync(testPath, 'utf8')
  const importPattern = /from\s+['"]([^'"]+)['"]/g
  const implementationImports = Array.from(implementation.matchAll(importPattern)).map((match) => match[1])
  assert.deepEqual(Array.from(new Set(implementationImports)).sort(), ['node:fs', 'node:path', 'node:util/types'])
  const testImports = Array.from(testSource.matchAll(importPattern)).map((match) => match[1])
  const allowedTestImports = [
    '../src/core/completion-evidence-sink.ts',
    'node:assert/strict',
    'node:fs',
    'node:module',
    'node:os',
    'node:path',
    'node:test',
    'node:url',
  ]
  for (const specifier of testImports) {
    assert.equal(allowedTestImports.includes(specifier), true, 'unexpected test import ' + String(specifier))
  }
  const forbiddenTokens = [
    'node:' + 'http',
    'node:' + 'https',
    'node:' + 'net',
    'node:' + 'tls',
    'node:' + 'dns',
    'node:' + 'dgram',
    'node:' + 'child_process',
    'node:' + 'worker_threads',
    'node:' + 'timers',
    'con' + 'sole.',
    'set' + 'Timeout(',
    'set' + 'Interval(',
    'fetc' + 'h(',
  ]
  for (const token of forbiddenTokens) {
    assert.equal(implementation.includes(token), false, 'implementation contains ' + token)
    assert.equal(testSource.includes(token), false, 'test contains ' + token)
  }
  assert.equal(implementation.includes('process.env'), false)
  assert.equal(implementation.includes('Math.random'), false)
})
