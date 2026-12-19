import {
  closeSync,
  constants,
  fstatSync,
  fsyncSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
  writeSync,
} from 'node:fs'
import type { Stats } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { isProxy } from 'node:util/types'

export type CompletionEvidence = Readonly<{
  requestModel: 'deepseek-v4-flash'
  nativeSessionDigest: string
  completionStatus: 'validated-stream-terminal'
}>

const REQUEST_MODEL = 'deepseek-v4-flash'
const COMPLETION_STATUS = 'validated-stream-terminal'
const EVIDENCE_FILE = 'completion-evidence.jsonl'
const LINE_PREFIX = '{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"'
const LINE_SUFFIX = '","completionStatus":"validated-stream-terminal"}\n'
const LINE_LENGTH = LINE_PREFIX.length + 64 + LINE_SUFFIX.length
const DIGEST_PATTERN = /^[0-9a-f]{64}$/
const MESSAGES = {
  record: 'Completion evidence rejected: invalid record',
  directory: 'Completion evidence rejected: invalid directory',
  target: 'Completion evidence rejected: invalid target',
  storage: 'Completion evidence rejected: storage failure',
  stopped: 'Completion evidence rejected: storage stopped after failure',
} as const

type TargetState =
  | { readonly kind: 'absent' }
  | { readonly kind: 'present'; readonly dev: number; readonly ino: number; readonly size: number }

type DataDescriptor = PropertyDescriptor & { value: unknown }

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

function requiredUid(): number | undefined {
  if (
    typeof process.getuid !== 'function' ||
    typeof constants.O_NOFOLLOW !== 'number' ||
    typeof constants.O_APPEND !== 'number' ||
    typeof constants.O_EXCL !== 'number'
  ) {
    return undefined
  }
  return process.getuid()
}

function isPrivateDirectory(info: Stats, uid: number): boolean {
  return info.isDirectory() && info.uid === uid && (info.mode & 0o7777) === 0o700
}

function isPrivateFile(info: Stats, uid: number): boolean {
  return (
    info.isFile() &&
    info.nlink === 1 &&
    info.uid === uid &&
    (info.mode & 0o7777) === 0o600
  )
}

function isEnumerableDataDescriptor(
  descriptor: PropertyDescriptor | undefined,
): descriptor is DataDescriptor {
  return descriptor !== undefined && descriptor.enumerable === true && 'value' in descriptor
}

function buildLine(digest: string): Buffer {
  return Buffer.from(LINE_PREFIX + digest + LINE_SUFFIX, 'utf8')
}

function isCanonicalLine(line: Buffer): boolean {
  if (line.length !== LINE_LENGTH) return false
  const digestStart = LINE_PREFIX.length
  const digestEnd = digestStart + 64
  for (let index = digestStart; index < digestEnd; index += 1) {
    const byte = line.readUInt8(index)
    const isLowerHex = (byte >= 0x30 && byte <= 0x39) || (byte >= 0x61 && byte <= 0x66)
    if (!isLowerHex) return false
  }
  const digest = line.subarray(digestStart, digestEnd).toString('ascii')
  return line.equals(buildLine(digest))
}

function validateRecord(record: unknown): string {
  if (typeof record !== 'object' || record === null) throw new Error(MESSAGES.record)
  if (isProxy(record)) throw new Error(MESSAGES.record)
  if (Object.getPrototypeOf(record) !== Object.prototype) throw new Error(MESSAGES.record)
  if (Reflect.ownKeys(record).length !== 3) throw new Error(MESSAGES.record)

  const model = Object.getOwnPropertyDescriptor(record, 'requestModel')
  const digest = Object.getOwnPropertyDescriptor(record, 'nativeSessionDigest')
  const status = Object.getOwnPropertyDescriptor(record, 'completionStatus')
  if (
    !isEnumerableDataDescriptor(model) ||
    !isEnumerableDataDescriptor(digest) ||
    !isEnumerableDataDescriptor(status)
  ) {
    throw new Error(MESSAGES.record)
  }

  const modelValue = model.value
  const digestValue = digest.value
  const statusValue = status.value
  if (typeof modelValue !== 'string' || modelValue !== REQUEST_MODEL) {
    throw new Error(MESSAGES.record)
  }
  if (typeof digestValue !== 'string' || !DIGEST_PATTERN.test(digestValue)) {
    throw new Error(MESSAGES.record)
  }
  if (typeof statusValue !== 'string' || statusValue !== COMPLETION_STATUS) {
    throw new Error(MESSAGES.record)
  }
  return digestValue
}

function statExisting(path: string, message: string): Stats | null {
  try {
    return lstatSync(path)
  } catch (error: unknown) {
    if (errorCode(error) === 'ENOENT') return null
    throw new Error(message)
  }
}

export function createCompletionEvidenceSink(directory: string): (record: CompletionEvidence) => void {
  const uid = requiredUid()
  if (uid === undefined) throw new Error(MESSAGES.directory)
  const ownerUid: number = uid
  if (
    typeof directory !== 'string' ||
    directory.length === 0 ||
    directory.includes('\0') ||
    !isAbsolute(directory)
  ) {
    throw new Error(MESSAGES.directory)
  }

  let resolvedDirectory: string
  try {
    resolvedDirectory = realpathSync(directory)
  } catch {
    throw new Error(MESSAGES.directory)
  }
  if (resolvedDirectory !== directory) throw new Error(MESSAGES.directory)

  let directoryInfo: Stats
  try {
    directoryInfo = lstatSync(directory)
  } catch {
    throw new Error(MESSAGES.directory)
  }
  if (!isPrivateDirectory(directoryInfo, ownerUid)) throw new Error(MESSAGES.directory)
  const boundDev = directoryInfo.dev
  const boundIno = directoryInfo.ino

  const targetPath = join(directory, EVIDENCE_FILE)
  const initialTarget = statExisting(targetPath, MESSAGES.directory)
  let state: TargetState
  if (initialTarget === null) {
    state = { kind: 'absent' }
  } else {
    if (!isPrivateFile(initialTarget, ownerUid)) throw new Error(MESSAGES.target)
    state = {
      kind: 'present',
      dev: initialTarget.dev,
      ino: initialTarget.ino,
      size: initialTarget.size,
    }
  }

  let failed = false

  function verifyDirectory(): void {
    let resolved: string
    try {
      resolved = realpathSync(directory)
    } catch {
      throw new Error(MESSAGES.storage)
    }
    if (resolved !== directory) throw new Error(MESSAGES.storage)
    let info: Stats
    try {
      info = lstatSync(directory)
    } catch {
      throw new Error(MESSAGES.storage)
    }
    if (!isPrivateDirectory(info, ownerUid) || info.dev !== boundDev || info.ino !== boundIno) {
      throw new Error(MESSAGES.storage)
    }
  }

  function verifyTail(fd: number, size: number): void {
    if (!Number.isSafeInteger(size) || size < 0 || size % LINE_LENGTH !== 0) {
      throw new Error(MESSAGES.storage)
    }
    if (size === 0) return
    const line = Buffer.alloc(LINE_LENGTH)
    const bytesRead = readSync(fd, line, 0, LINE_LENGTH, size - LINE_LENGTH)
    if (bytesRead !== LINE_LENGTH) throw new Error(MESSAGES.storage)
    if (!isCanonicalLine(line)) throw new Error(MESSAGES.storage)
  }

  function appendLine(fd: number, line: Buffer): void {
    const written = writeSync(fd, line, 0, line.length, null)
    if (written !== line.length) throw new Error(MESSAGES.storage)
    fsyncSync(fd)
  }

  return function completionEvidenceSink(record: CompletionEvidence): void {
    const digest = validateRecord(record)
    if (failed) throw new Error(MESSAGES.stopped)

    let fd: number | undefined
    let closeAttempted = false
    try {
      const line = buildLine(digest)
      verifyDirectory()
      const current = state
      if (current.kind === 'absent') {
        const appearance = statExisting(targetPath, MESSAGES.storage)
        if (appearance !== null) throw new Error(MESSAGES.storage)
        fd = openSync(
          targetPath,
          constants.O_RDWR |
            constants.O_APPEND |
            constants.O_CREAT |
            constants.O_EXCL |
            constants.O_NOFOLLOW,
          0o600,
        )
        const created = fstatSync(fd)
        if (!isPrivateFile(created, ownerUid) || created.size !== 0) {
          throw new Error(MESSAGES.storage)
        }
        appendLine(fd, line)
        closeAttempted = true
        closeSync(fd)
        fd = undefined
        state = { kind: 'present', dev: created.dev, ino: created.ino, size: line.length }
        return
      }

      const before = statExisting(targetPath, MESSAGES.storage)
      if (
        before === null ||
        !isPrivateFile(before, ownerUid) ||
        before.dev !== current.dev ||
        before.ino !== current.ino ||
        before.size !== current.size
      ) {
        throw new Error(MESSAGES.storage)
      }

      fd = openSync(targetPath, constants.O_RDWR | constants.O_APPEND | constants.O_NOFOLLOW)
      const opened = fstatSync(fd)
      if (
        !isPrivateFile(opened, ownerUid) ||
        opened.dev !== current.dev ||
        opened.ino !== current.ino ||
        opened.size !== current.size
      ) {
        throw new Error(MESSAGES.storage)
      }
      verifyTail(fd, opened.size)
      appendLine(fd, line)
      closeAttempted = true
      closeSync(fd)
      fd = undefined
      state = {
        kind: 'present',
        dev: current.dev,
        ino: current.ino,
        size: current.size + line.length,
      }
    } catch {
      failed = true
      if (fd !== undefined && !closeAttempted) {
        closeAttempted = true
        try {
          closeSync(fd)
        } catch {
          // The descriptor may or may not be released; it is neither reused nor retried.
        }
      }
      throw new Error(MESSAGES.storage)
    }
  }
}
