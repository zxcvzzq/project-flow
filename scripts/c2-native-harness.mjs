// PF-C2-NATIVE-OBS-01 live harness. Ordinary import is cold: it never listens, spawns DSH, or constructs a sink.
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'
import zlib from 'node:zlib'
import os from 'node:os'
import { createHash, randomBytes } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isProxy } from 'node:util/types'
import {
  evaluateNativeAttempt, inspectNativeRequestBody, inspectSseStream, deriveNativeSessionDigest,
  canonicalEvidenceLine, makeCompletionEvidence, createLiveAdmissionGate, scanJsonStrict,
  MAX_REQUEST_BODY_BYTES, MAX_RESPONSE_BODY_BYTES, MAX_EVIDENCE_BYTES,
} from './c2-native-observer.ts'

const SCRIPT_FILE = fileURLToPath(import.meta.url)
const REPO_GUESS = path.resolve(path.dirname(SCRIPT_FILE), '..')
const SYNTHETIC_KEY = 'pf-c2-local-synthetic-not-a-credential'
const CASE_ORDER = ['OFF', 'A', 'B', 'BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK']
const FIXED_TASK = 'PF-C2-NATIVE-OBS-01 fixed local stream task. Return a short plain-text reply.'
const SAFE_HEADER_NAMES = new Set(['host', 'content-type', 'accept', 'content-length', 'anthropic-version', 'x-deepseek-harness-session-id', 'accept-encoding', 'connection', 'user-agent', 'cache-control'])
const EXPECTED_DELTAS = [0, 1, 1, 0, 0, 0, 0, 0, 0, 0]

export function harnessColdState() { return { active: false } }
export function admitObservedCandidate(gate, input) { return gate.admit(input) }

function sha256(data) { return createHash('sha256').update(data).digest('hex') }
function nowIso() { return new Date().toISOString() }
function jsonBytes(value) { return Buffer.from(JSON.stringify(value) + '\n', 'utf8') }
function writeJson(file, value) { ensurePrivateDir(path.dirname(file)); fs.writeFileSync(file, jsonBytes(value), { mode: 0o600 }); fs.chmodSync(file, 0o600) }
function writeRaw(file, data) { ensurePrivateDir(path.dirname(file)); const b = Buffer.isBuffer(data) ? data : Buffer.from(data); fs.writeFileSync(file, b, { mode: 0o600 }); fs.chmodSync(file, 0o600) }
function ensurePrivateDir(dir) { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const st = fs.lstatSync(dir); if (!st.isDirectory() || (st.mode & 0o077) !== 0) fs.chmodSync(dir, 0o700) }
function readBytes(file) { return fs.readFileSync(file) }
function isSafeArchivePath(name) {
  if (typeof name !== 'string' || name.length < 1 || name.length > 254 || name.startsWith('/') || name.includes('\\') || name.includes('\0')) return false
  if (!/^[A-Za-z0-9._/-]+$/.test(name)) return false
  for (const part of name.split('/')) {
    if (!part || part === '.' || part === '..' || part === '.DS_Store' || part.startsWith('._')) return false
  }
  return true
}
function isSafeRelName(name) { return typeof name === 'string' && name.length <= 100 && isSafeArchivePath(name) }
function archiveNameFields(fullName) {
  if (!isSafeArchivePath(fullName)) throw new Error('CLEAN_ARCHIVE_NAME_REJECTED')
  if (fullName.length <= 99) return { name: fullName, prefix: '' }
  for (let at = Math.min(154, fullName.length - 2); at > 0; at -= 1) {
    if (fullName[at] !== '/') continue
    const prefix = fullName.slice(0, at), name = fullName.slice(at + 1)
    if (prefix.length <= 154 && name.length <= 99 && name.length >= 1) return { name, prefix }
  }
  throw new Error('CLEAN_ARCHIVE_NAME_REJECTED')
}
function sortedEntries(map) {
  return [...map.entries()].map(([name, bytes]) => ({ name, bytes: Buffer.from(bytes) })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
}
export function makeCleanTarGz(entries) {
  const ordered = [...entries].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  const seen = new Set()
  const blocks = []
  for (const e of ordered) {
    if (!isSafeArchivePath(e.name) || seen.has(e.name)) throw new Error('CLEAN_ARCHIVE_NAME_REJECTED')
    seen.add(e.name)
    const fields = archiveNameFields(e.name)
    const data = Buffer.isBuffer(e.bytes) ? e.bytes : Buffer.from(e.bytes)
    const h = Buffer.alloc(512)
    h.write(fields.name, 0, fields.name.length, 'ascii')
    if (fields.prefix) h.write(fields.prefix, 345, fields.prefix.length, 'ascii')
    h.write('0000644\0', 100, 8, 'ascii')
    h.write('0000000\0', 108, 8, 'ascii')
    h.write('0000000\0', 116, 8, 'ascii')
    if (data.length > 0o77777777777) throw new Error('CLEAN_ARCHIVE_TOO_LARGE')
    h.write(data.length.toString(8).padStart(11, '0') + '\0', 124, 12, 'ascii')
    h.write('00000000000\0', 136, 12, 'ascii')
    h.fill(0x20, 148, 156)
    h.write('0', 156, 1, 'ascii')
    h.write('ustar\0', 257, 6, 'ascii')
    h.write('00', 263, 2, 'ascii')
    h.write('0000000\0', 329, 8, 'ascii')
    h.write('0000000\0', 337, 8, 'ascii')
    let sum = 0
    for (let i = 0; i < 512; i += 1) sum += h[i]
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii')
    blocks.push(h, data)
    const pad = (512 - (data.length % 512)) % 512
    if (pad) blocks.push(Buffer.alloc(pad))
  }
  blocks.push(Buffer.alloc(1024))
  const tar = Buffer.concat(blocks)
  return zlib.gzipSync(tar, { level: 9 })
}

export function parseCleanArchive(gzBytes) {
  const gz = Buffer.from(gzBytes)
  if (gz.length < 18 || gz.length > MAX_EVIDENCE_BYTES || gz[0] !== 0x1f || gz[1] !== 0x8b || gz[2] !== 8) throw new Error('GZIP_HEADER_INVALID')
  const flg = gz[3]
  if ((flg & 0xe0) !== 0) throw new Error('GZIP_RESERVED_FLAGS')
  if ((flg & 0x1f) !== 0) throw new Error('GZIP_OPTIONAL_HEADER_NOT_CLEAN')
  if (gz.readUInt32LE(4) !== 0) throw new Error('GZIP_MTIME_NOT_ZERO')
  // Inflate exactly one raw DEFLATE stream: inflateRawSync ignores trailing compressed bytes, so
  // the engine's consumed-byte counter, CRC32 and size trailer must close at the same byte.
  const deflate = gz.subarray(10, gz.length - 8)
  let inflated
  try { inflated = zlib.inflateRawSync(deflate, { info: true, maxOutputLength: MAX_EVIDENCE_BYTES }) } catch { throw new LiveStop('GZIP_DEFLATE_INVALID') }
  if (!inflated.engine || inflated.engine.bytesWritten !== deflate.length) throw new LiveStop('GZIP_TRAILING_OR_UNUSED_BYTES')
  const tar = inflated.buffer
  if (typeof zlib.crc32 !== 'function' || (zlib.crc32(tar) >>> 0) !== gz.readUInt32LE(gz.length - 8)) throw new LiveStop('GZIP_CRC32_MISMATCH')
  if ((tar.length >>> 0) !== gz.readUInt32LE(gz.length - 4)) throw new LiveStop('GZIP_ISIZE_MISMATCH')
  if (tar.length === 0 || tar.length % 512 !== 0) throw new Error('TAR_PHYSICAL_LENGTH_INVALID')
  const entries = []
  const seen = new Set()
  let offset = 0
  let ended = false
  while (offset < tar.length) {
    const h = tar.subarray(offset, offset + 512)
    let allZero = true
    for (let i = 0; i < 512; i += 1) if (h[i] !== 0) { allZero = false; break }
    if (allZero) {
      if (offset + 1024 > tar.length) throw new LiveStop('TAR_END_BLOCKS_TRUNCATED')
      if (offset + 1024 !== tar.length) throw new LiveStop('TAR_TRAILING_DATA_AFTER_END')
      for (let i = offset + 512; i < tar.length; i += 1) if (tar[i] !== 0) throw new LiveStop('TAR_TRAILING_DATA_AFTER_END')
      ended = true
      break
    }
    if (!h.subarray(257, 263).equals(Buffer.from('ustar\0', 'ascii')) || !h.subarray(263, 265).equals(Buffer.from('00', 'ascii'))) throw new Error('TAR_MAGIC_INVALID')
    const type = String.fromCharCode(h[156])
    if (type !== '0') throw new Error('TAR_NON_REGULAR_MEMBER')
    for (let i = 157; i < 257; i += 1) if (h[i] !== 0) throw new Error('TAR_LINKNAME_NONEMPTY')
    for (let i = 500; i < 512; i += 1) if (h[i] !== 0) throw new Error('TAR_HEADER_PADDING_NONZERO')
    const nameRaw = h.subarray(0, 100)
    const z = nameRaw.indexOf(0)
    if (z < 0) throw new Error('TAR_NAME_NOT_NUL_TERMINATED')
    for (let i = z; i < 100; i += 1) if (nameRaw[i] !== 0) throw new Error('TAR_NAME_GARBAGE')
    const nameBytes = nameRaw.subarray(0, z)
    if (nameBytes.some((b) => b > 0x7f)) throw new Error('TAR_NAME_GARBAGE')
    const namePart = nameBytes.toString('ascii')
    const prefixRaw = h.subarray(345, 500)
    let prefix = ''
    if (prefixRaw.some((b) => b !== 0)) {
      const pz = prefixRaw.indexOf(0)
      if (pz < 0) throw new Error('TAR_PREFIX_NOT_NUL_TERMINATED')
      for (let i = pz; i < 155; i += 1) if (prefixRaw[i] !== 0) throw new Error('TAR_PREFIX_GARBAGE')
      const prefixBytes = prefixRaw.subarray(0, pz)
      if (prefixBytes.some((b) => b > 0x7f)) throw new Error('TAR_PREFIX_GARBAGE')
      prefix = prefixBytes.toString('ascii')
      if (!prefix || !/^[A-Za-z0-9._/-]+$/.test(prefix)) throw new Error('TAR_NAME_REJECTED_OR_DUPLICATE')
    }
    const name = prefix ? prefix + '/' + namePart : namePart
    if (!isSafeArchivePath(name) || name.length > 254 || seen.has(name)) throw new Error('TAR_NAME_REJECTED_OR_DUPLICATE')
    seen.add(name)
    if (!h.subarray(100, 108).equals(Buffer.from('0000644\0', 'ascii'))) throw new Error('TAR_MODE_NOT_FIXED_REGULAR')
    if (!h.subarray(108, 124).equals(Buffer.from('0000000\0' + '0000000\0', 'ascii'))) throw new Error('TAR_OWNER_NOT_FIXED')
    if (!h.subarray(136, 148).equals(Buffer.from('00000000000\0', 'ascii'))) throw new Error('TAR_MTIME_NOT_FIXED')
    if (!h.subarray(329, 345).equals(Buffer.from('0000000\0' + '0000000\0', 'ascii'))) throw new Error('TAR_DEV_NOT_FIXED')
    if (h.subarray(265, 329).some((b) => b !== 0)) throw new Error('TAR_USER_OR_GROUP_NAME_NOT_EMPTY')
    const storedSumBytes = h.subarray(148, 156)
    if (storedSumBytes.some((b) => b > 0x7f)) throw new Error('TAR_CHECKSUM_FIELD_INVALID')
    const storedSumText = storedSumBytes.toString('ascii')
    if (!/^[0-7]{6}\0 $/.test(storedSumText)) throw new Error('TAR_CHECKSUM_FIELD_INVALID')
    const storedSum = parseInt(storedSumText.slice(0, 6), 8)
    const copy = Buffer.from(h); copy.fill(0x20, 148, 156)
    let actualSum = 0; for (let i = 0; i < 512; i += 1) actualSum += copy[i]
    if (actualSum !== storedSum) throw new Error('TAR_HEADER_CHECKSUM_MISMATCH')
    const sizeBytes = h.subarray(124, 136)
    if (sizeBytes.some((b) => b > 0x7f)) throw new Error('TAR_SIZE_FIELD_INVALID')
    const sizeText = sizeBytes.toString('ascii')
    if (!/^[0-7]{11}\0$/.test(sizeText)) throw new Error('TAR_SIZE_FIELD_INVALID')
    const size = parseInt(sizeText.slice(0, 11), 8)
    const dataStart = offset + 512
    const dataEnd = dataStart + size
    if (dataEnd > tar.length) throw new Error('TAR_MEMBER_TRUNCATED')
    const data = Buffer.from(tar.subarray(dataStart, dataEnd))
    const padEnd = dataEnd + ((512 - (size % 512)) % 512)
    if (padEnd > tar.length) throw new Error('TAR_PADDING_TRUNCATED')
    for (let i = dataEnd; i < padEnd; i += 1) if (tar[i] !== 0) throw new Error('TAR_PADDING_NONZERO')
    entries.push({ path: name, type: 'file', mode: 420, bytes: size, sha256: sha256(data), data })
    offset = padEnd
  }
  if (!ended) throw new Error('TAR_END_BLOCKS_MISSING')
  return { entries, tarBytes: tar.length, gzipBytes: gz.length, gzipSha256: sha256(gz), tarSha256: sha256(tar) }
}

export function verifyArchiveBytes(gzBytes) { return parseCleanArchive(gzBytes) }

function asarPathParts(file) {
  const marker = '.asar/'
  const at = typeof file === 'string' ? file.indexOf(marker) : -1
  if (at < 0) return null
  return { container: file.slice(0, at + '.asar'.length), internal: file.slice(at + marker.length) }
}
function readPackedAsarMember(file) {
  const parts = asarPathParts(file); if (!parts) throw new Error('ASAR_PATH_INVALID')
  const fd = fs.openSync(parts.container, 'r')
  try {
    const containerStat = fs.fstatSync(fd); if (!containerStat.isFile()) throw new Error('ASAR_CONTAINER_NOT_FILE')
    const head = Buffer.alloc(16); if (fs.readSync(fd, head, 0, 16, 0) !== 16) throw new Error('ASAR_HEADER_TRUNCATED')
    if (head.readUInt32LE(0) !== 4) throw new Error('ASAR_PREFIX_INVALID')
    const headerSize = head.readUInt32LE(4)
    if (headerSize < 8 || headerSize > 64 * 1024 * 1024 || 8 + headerSize > containerStat.size) throw new Error('ASAR_HEADER_SIZE_INVALID')
    const header = Buffer.alloc(headerSize); if (fs.readSync(fd, header, 0, headerSize, 8) !== headerSize) throw new Error('ASAR_HEADER_READ_FAILED')
    const payloadSize = header.readUInt32LE(0), jsonSize = header.readUInt32LE(4)
    if (jsonSize < 2 || 8 + jsonSize > headerSize || payloadSize > headerSize - 4) throw new Error('ASAR_HEADER_PICKLE_INVALID')
    if (payloadSize !== jsonSize + ((4 - (jsonSize % 4)) % 4) && payloadSize < jsonSize) throw new Error('ASAR_PAYLOAD_SIZE_INVALID')
    const manifest = JSON.parse(header.subarray(8, 8 + jsonSize).toString('utf8'))
    let entry = manifest; for (const component of parts.internal.split('/')) { if (!entry || !entry.files || !Object.hasOwn(entry.files, component)) throw new Error('ASAR_MEMBER_MISSING'); entry = entry.files[component] }
    if (!entry || entry.unpacked === true || entry.link !== undefined || !Number.isSafeInteger(entry.size) || entry.size < 0) throw new Error('ASAR_MEMBER_NOT_PACKED_REGULAR')
    const dataStart = 8 + headerSize + Number(entry.offset); if (!Number.isSafeInteger(dataStart) || dataStart < 8 + headerSize || dataStart + entry.size > containerStat.size) throw new Error('ASAR_MEMBER_RANGE_INVALID')
    const data = Buffer.alloc(entry.size); const got = entry.size === 0 ? 0 : fs.readSync(fd, data, 0, entry.size, dataStart); if (got !== entry.size) throw new Error('ASAR_MEMBER_TRUNCATED')
    const digest = sha256(data)
    if (entry.integrity && entry.integrity.algorithm === 'SHA256' && Array.isArray(entry.integrity.blocks) && entry.integrity.blocks.length === 1 && entry.integrity.blockSize >= entry.size && entry.integrity.blocks[0] !== digest) throw new Error('ASAR_MEMBER_INTEGRITY_MISMATCH')
    return { path: file, bytes: data.length, sha256: digest, data, containerPath: parts.container, containerDev: containerStat.dev, containerIno: containerStat.ino, containerBytes: containerStat.size, containerMode: containerStat.mode & 0o7777, containerUid: containerStat.uid, containerGid: containerStat.gid, memberSize: entry.size, packedOffset: Number(entry.offset), dataStart, headerBytes: headerSize }
  } finally { fs.closeSync(fd) }
}
function hashFileStream(file) {
  const asar = asarPathParts(file)
  if (asar) { try { const got = readPackedAsarMember(file); return Promise.resolve({ path: got.path, bytes: got.bytes, sha256: got.sha256, asar: { containerPath: got.containerPath, dataStart: got.dataStart, containerBytes: got.containerBytes, containerDev: got.containerDev, containerIno: got.containerIno, containerMode: got.containerMode, containerUid: got.containerUid, containerGid: got.containerGid, memberSize: got.memberSize, packedOffset: got.packedOffset, headerBytes: got.headerBytes } }) } catch (e) { return Promise.reject(e) } }
  return new Promise((resolve, reject) => {
    const h = createHash('sha256'); let bytes = 0
    const s = fs.createReadStream(file); s.on('data', (b) => { bytes += b.length; h.update(b) }); s.on('error', reject); s.on('end', () => resolve({ path: file, bytes, sha256: h.digest('hex') }))
  })
}
async function artifactStat(file) {
  const h = await hashFileStream(file)
  if (h.asar) return { virtualAsarMember: true, containerPath: h.asar.containerPath, containerMode: h.asar.containerMode, containerUid: h.asar.containerUid, containerGid: h.asar.containerGid, containerBytes: h.asar.containerBytes, containerDev: h.asar.containerDev, containerIno: h.asar.containerIno, memberBytes: h.asar.memberSize, packedOffset: h.asar.packedOffset, dataStart: h.asar.dataStart, headerBytes: h.asar.headerBytes }
  const st = fs.lstatSync(file); return { virtualAsarMember: false, mode: st.mode & 0o7777, uid: st.uid, gid: st.gid, mtimeMs: st.mtimeMs, ino: st.ino }
}
function statNullable(p) { try { const s = fs.lstatSync(p); return { exists: true, mode: s.mode & 0o7777, type: s.isDirectory() ? 'dir' : s.isFile() ? 'file' : s.isSymbolicLink() ? 'link' : 'other', dev: s.dev, ino: s.ino, uid: s.uid, gid: s.gid, bytes: s.size, mtimeMs: s.mtimeMs } } catch (e) { if (e && e.code === 'ENOENT') return { exists: false }; throw e } }
// W10: the archived observation remains a complete lstat record (including mtimeMs and bytes).
// Only the stable structural/identity fields enter the shared-boundary comparison. This is a
// metadata identity check, not a claim that inode contents stayed unchanged.
const SHARED_STAT_STABLE_FIELDS = ['exists', 'type', 'dev', 'ino', 'uid', 'gid', 'mode', 'bytes', 'mtimeMs']
function validateSharedStatObservation(stat, code, requireDirectory = false) {
  need(stat !== null && typeof stat === 'object' && !Array.isArray(stat), code + '_shape')
  if (stat.exists === false) { need(Object.keys(stat).length === 1, code + '_fields'); return false }
  need(stat.exists === true, code + '_exists')
  const keys = Object.keys(stat).sort(); const expected = [...SHARED_STAT_STABLE_FIELDS].sort()
  need(keys.length === expected.length && keys.every((k, i) => k === expected[i]), code + '_fields')
  need(stat.type === 'dir' || stat.type === 'file' || stat.type === 'link' || stat.type === 'other', code + '_type')
  if (requireDirectory) need(stat.type === 'dir', code + '_directory')
  for (const k of ['dev', 'ino', 'uid', 'gid']) need(typeof stat[k] === 'number' && Number.isInteger(stat[k]) && stat[k] >= 0, code + '_' + k)
  need(typeof stat.mode === 'number' && Number.isInteger(stat.mode) && stat.mode >= 0 && stat.mode <= 0o7777, code + '_mode')
  need(typeof stat.bytes === 'number' && Number.isInteger(stat.bytes) && stat.bytes >= 0, code + '_bytes')
  need(typeof stat.mtimeMs === 'number' && Number.isFinite(stat.mtimeMs), code + '_mtimeMs')
  return true
}
function stableSharedStatProjection(stat) { return stat.exists === false ? { exists: false } : { exists: true, type: stat.type, dev: stat.dev, ino: stat.ino, uid: stat.uid, gid: stat.gid, mode: stat.mode } }
export function sharedMetadataIdentityProjection(sharedMetadata) {
  need(Array.isArray(sharedMetadata), 'snapshot_shared_metadata_shape')
  return sharedMetadata.map((g) => {
    need(g !== null && typeof g === 'object' && !Array.isArray(g), 'snapshot_shared_metadata_group_shape')
    need(typeof g.id === 'string' && g.id.length > 0 && typeof g.root === 'string' && path.isAbsolute(g.root) && typeof g.collect === 'string' && g.collect.length > 0, 'snapshot_shared_metadata_group_fields')
    need(typeof g.required === 'boolean' && typeof g.coverageComplete === 'boolean', 'snapshot_shared_metadata_group_flags')
    for (const key of ['plannedNames', 'observedNames']) need(Array.isArray(g[key]) && g[key].every((v) => typeof v === 'string' && v.length > 0), 'snapshot_shared_metadata_names_' + key)
    need(Array.isArray(g.entries), 'snapshot_shared_metadata_entries_shape')
    need(validateSharedStatObservation(g.rootStat, 'snapshot_shared_metadata_root_stat', true), 'snapshot_shared_metadata_root_stat_missing')
    const entries = g.entries.map((e) => {
      need(e !== null && typeof e === 'object' && !Array.isArray(e), 'snapshot_shared_metadata_entry_shape')
      need(typeof e.name === 'string' && e.name.length > 0 && typeof e.path === 'string' && path.isAbsolute(e.path), 'snapshot_shared_metadata_entry_fields')
      need(typeof e.planned === 'boolean' && typeof e.observed === 'boolean', 'snapshot_shared_metadata_entry_flags')
      validateSharedStatObservation(e.stat, 'snapshot_shared_metadata_entry_stat')
      return { name: e.name, path: e.path, planned: e.planned, observed: e.observed, stat: stableSharedStatProjection(e.stat) }
    })
    return { id: g.id, root: g.root, required: g.required, collect: g.collect, rootStat: stableSharedStatProjection(g.rootStat), plannedNames: [...g.plannedNames], observedNames: [...g.observedNames], coverageComplete: g.coverageComplete, entries }
  })
}
// F01: shared-boundary coverage is a closed, direct-entry-only metadata inventory. No file bytes
// (including the credentials file and node_modules contents) are opened or hashed here.
function sharedMetadataDefinitions(home) {
  const base = path.resolve(home)
  const dsh = path.join(base, '.dsh')
  return [
    { id: 'dsh-home', root: dsh },
    { id: 'dsh-profiles', root: path.join(dsh, 'profiles') },
    { id: 'project-flow-home', root: path.join(base, '.project-flow') },
  ]
}
function readSharedDirectNames(root, id) {
  let st
  try { st = fs.lstatSync(root) } catch (e) { if (e && e.code === 'ENOENT') throw new LiveStop('shared_metadata_required_root_missing', id + ':' + root); throw e }
  need(st.isDirectory() && !st.isSymbolicLink(), 'shared_metadata_required_root_not_directory', id + ':' + root)
  let names
  try { names = fs.readdirSync(root).sort() } catch (e) { throw new LiveStop('shared_metadata_unreadable', id + ':' + root + ':' + (e && e.code ? e.code : 'error')) }
  if (id === 'dsh-profiles') for (const required of ['desktop', 'headless', 'web']) need(names.includes(required), 'plan_shared_metadata_profile_missing', required)
  return names
}
export function buildSharedMetadataPlan(home = os.homedir()) {
  return sharedMetadataDefinitions(home).map(({ id, root }) => ({ id, root, required: true, collect: 'direct-entries', entries: readSharedDirectNames(root, id).map((name) => path.join(root, name)) }))
}
export function validateSharedMetadataPlan(groups, options = {}) {
  const definitions = sharedMetadataDefinitions(options.home === undefined ? os.homedir() : options.home)
  need(Array.isArray(groups) && groups.length > 0, 'plan_shared_metadata_missing')
  const defs = new Map(definitions.map((d) => [d.id, d.root]))
  const seen = new Set()
  for (const g of groups) {
    need(g && typeof g === 'object' && !Array.isArray(g) && typeof g.id === 'string' && defs.has(g.id) && !seen.has(g.id), 'plan_shared_metadata_group_unexpected')
    seen.add(g.id)
    need(g.required === true && g.collect === 'direct-entries', 'plan_shared_metadata_group_policy')
    need(typeof g.root === 'string' && path.isAbsolute(g.root) && g.root === defs.get(g.id), 'plan_shared_metadata_group_root', g.id)
    need(Array.isArray(g.entries), 'plan_shared_metadata_entries')
  }
  for (const id of defs.keys()) need(seen.has(id), 'plan_shared_metadata_group_missing', id)
  for (const g of groups) {
    const actualNames = readSharedDirectNames(g.root, g.id)
    const plannedNames = g.entries.map((p) => {
      need(typeof p === 'string' && path.isAbsolute(p) && path.dirname(p) === g.root && path.basename(p).length > 0 && path.basename(p) !== '.' && path.basename(p) !== '..', 'plan_shared_metadata_entry_path', g.id)
      return path.basename(p)
    })
    need(new Set(plannedNames).size === plannedNames.length, 'plan_shared_metadata_duplicate_entry', g.id)
    const missing = actualNames.filter((n) => !plannedNames.includes(n))
    const absent = plannedNames.filter((n) => !actualNames.includes(n))
    need(missing.length === 0 && absent.length === 0, 'plan_shared_metadata_coverage_mismatch', g.id + ':unlisted=' + missing.join(',') + ':missing=' + absent.join(','))
  }
  return true
}
export function snapshotSharedMetadata(groups) {
  return groups.map((g) => {
    let rootStat; let observedNames
    try { rootStat = statNullable(g.root) } catch (e) { need(false, 'shared_metadata_unreadable', g.id + ':' + (e && e.code ? e.code : 'error')) }
    need(rootStat.exists === true && rootStat.type === 'dir', 'shared_metadata_required_root_missing', g.id + ':' + g.root)
    try { observedNames = fs.readdirSync(g.root).sort() } catch (e) { need(false, 'shared_metadata_unreadable', g.id + ':' + (e && e.code ? e.code : 'error')) }
    const plannedNames = g.entries.map((p) => path.basename(p))
    const allNames = [...new Set([...plannedNames, ...observedNames])].sort()
    const entries = allNames.map((name) => {
      const p = path.join(g.root, name)
      let st
      try { st = statNullable(p) } catch (e) { need(false, 'shared_metadata_unreadable', g.id + ':' + name + ':' + (e && e.code ? e.code : 'error')) }
      return { name, path: p, planned: plannedNames.includes(name), observed: observedNames.includes(name), stat: st }
    })
    return { id: g.id, root: g.root, required: g.required === true, collect: g.collect, rootStat, plannedNames, observedNames, entries, coverageComplete: JSON.stringify(plannedNames) === JSON.stringify(observedNames) }
  })
}
// Independent archived-form validation: prove the frozen plan and the captured metadata
// inventory describe the same three closed direct-entry domains without re-reading any files.
export function validateSharedMetadataSnapshotEvidence(plan, snapshot) {
  const groups = plan && plan.sharedMetadataGroups
  need(Array.isArray(groups) && groups.length === 3 && Array.isArray(snapshot) && snapshot.length === 3, 'verify_shared_metadata_group_count')
  need(groups[0].id === 'dsh-home' && typeof groups[0].root === 'string' && path.isAbsolute(groups[0].root), 'verify_shared_metadata_root_shape')
  const home = path.dirname(groups[0].root)
  const defs = sharedMetadataDefinitions(home); need(defs.length === 3, 'verify_shared_metadata_definitions')
  for (let i = 0; i < defs.length; i += 1) {
    const def = defs[i]; const g = groups[i]; const s = snapshot[i]
    need(g && g.id === def.id && g.root === def.root && g.required === true && g.collect === 'direct-entries' && Array.isArray(g.entries), 'verify_shared_metadata_group_policy', def.id)
    const names = g.entries.map((v) => { need(typeof v === 'string' && path.isAbsolute(v) && path.dirname(v) === def.root && path.basename(v) !== '' && path.basename(v) !== '.' && path.basename(v) !== '..', 'verify_shared_metadata_entry_path', def.id); return path.basename(v) })
    need(new Set(names).size === names.length && JSON.stringify(names) === JSON.stringify([...names].sort()), 'verify_shared_metadata_entries_not_sorted_unique', def.id)
    if (def.id === 'dsh-profiles') for (const req of ['desktop', 'headless', 'web']) need(names.includes(req), 'verify_shared_metadata_required_profile_missing', req)
    need(s && s.id === def.id && s.root === def.root && s.required === true && s.collect === 'direct-entries' && s.coverageComplete === true, 'verify_shared_metadata_snapshot_group', def.id)
    need(s.rootStat && s.rootStat.exists === true && s.rootStat.type === 'dir' && Array.isArray(s.plannedNames) && Array.isArray(s.observedNames) && JSON.stringify(s.plannedNames) === JSON.stringify(names) && JSON.stringify(s.observedNames) === JSON.stringify(names), 'verify_shared_metadata_snapshot_roots_or_coverage', def.id)
    validateSharedStatObservation(s.rootStat, 'verify_shared_metadata_root_stat', true)
    need(Array.isArray(s.entries) && s.entries.length === names.length, 'verify_shared_metadata_snapshot_entries_count', def.id)
    for (let j = 0; j < names.length; j += 1) {
      const e = s.entries[j]; const name = names[j]
      need(e && e.name === name && e.path === path.join(def.root, name) && e.planned === true && e.observed === true && e.stat && typeof e.stat === 'object' && typeof e.stat.exists === 'boolean', 'verify_shared_metadata_snapshot_entry', def.id + ':' + name)
      validateSharedStatObservation(e.stat, 'verify_shared_metadata_entry_stat')
    }
  }
  return true
}
export function expectedRevocationPath(plan) {
  need(typeof plan.isolationRoot === 'string' && path.isAbsolute(plan.isolationRoot), 'plan_revocation_root_invalid')
  const match = typeof plan.windowId === 'string' ? /^pf-c2-native-obs-01-window-?(\d+)-attempt\d+$/.exec(plan.windowId) : null
  need(match !== null, 'plan_revocation_window_invalid', String(plan.windowId))
  return path.join(plan.isolationRoot, 'lead', 'REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-' + match[1] + '.md')
}
export function validateRevocationPath(plan) {
  const expected = expectedRevocationPath(plan)
  need(typeof plan.revocationPath === 'string' && path.isAbsolute(plan.revocationPath) && plan.revocationPath === expected, 'plan_revocation_path_invalid', expected)
  return expected
}
export function assertRevocationAbsent(plan) {
  const revocationPath = validateRevocationPath(plan)
  let present = false
  try { fs.lstatSync(revocationPath); present = true } catch (e) { if (!e || e.code !== 'ENOENT') throw new LiveStop('lead_revocation_unreadable', revocationPath + ':' + (e && e.code ? e.code : 'error')) }
  need(!present, 'lead_revocation_present', revocationPath)
  return { path: revocationPath, exists: false }
}
function parsePsRows(text) {
  const rows = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    const fields = line.trim().split(/\s+/)
    if (fields.length < 4 || !/^\d+$/.test(fields[0]) || !/^\d+$/.test(fields[1]) || !/^\d+$/.test(fields[2])) return null
    rows.push({ pid: Number(fields[0]), ppid: Number(fields[1]), pgid: Number(fields[2]), comm: fields.slice(3).join(' ') })
  }
  return rows
}
function parseLsofFields(text) {
  const records = []
  let current = null
  for (const line of text.split('\n')) {
    if (line === '') continue
    if (line[0] === 'p') {
      if (!/^p\d+$/.test(line)) return null
      current = { pid: Number(line.slice(1)), command: null, names: [] }
      records.push(current)
    } else if (line[0] === 'c' && current && current.command === null) current.command = line.slice(1)
    else if (line[0] === 'f' && current && /^f\d+$/.test(line)) { /* open-file descriptor marker; names stay bound to this pid */ }
    else if (line[0] === 'n' && current) current.names.push(line.slice(1))
    else return null
  }
  return records.every((r) => r.names.length > 0) ? records : null
}
export function interpretOsReadback(raw) {
  const fail = (verdict, reasons) => ({ ok: false, verdict, reasons })
  if (!raw || (raw.phase !== 'post_cleanup' && raw.phase !== 'listener_owned') || !Number.isInteger(raw.port) || raw.port < 1 || raw.port > 65535 || !Number.isInteger(raw.listenerPid) || !Array.isArray(raw.ownedPids) || !Array.isArray(raw.ownedChildPids) || !raw.ps || !raw.lsofListen || !raw.lsofAll) return fail('invalid_readback', ['shape'])
  for (const r of [raw.ps, raw.lsofListen, raw.lsofAll]) if (!r || !Number.isInteger(r.status) || r.signal !== null || typeof r.stdout !== 'string' || typeof r.stderr !== 'string') return fail('invalid_readback', ['command_shape'])
  if (raw.ps.status !== 0) return fail('invalid_readback', ['ps_status_' + raw.ps.status])
  const rows = parsePsRows(raw.ps.stdout)
  if (rows === null) return fail('invalid_readback', ['ps_parse'])
  const owned = new Set(raw.ownedPids)
  const children = new Set(raw.ownedChildPids)
  for (const row of rows) if (!owned.has(row.pid)) return fail('invalid_readback', ['ps_unowned_pid'])
  const lsofReady = (r) => r.status === 1 && r.stdout === '' && r.stderr === ''
  if (raw.phase === 'post_cleanup') {
    if (rows.some((row) => children.has(row.pid))) return fail('process_residue', ['owned_child_pid_present'])
    if (rows.some((row) => row.pid !== raw.listenerPid)) return fail('process_residue', ['other_owned_pid_present'])
    for (const [name, r] of [['listener', raw.lsofListen], ['all', raw.lsofAll]]) {
      if (r.status === 0 && r.stdout !== '') return fail('port_or_listener_residue', [name])
      if (!lsofReady(r)) return fail('invalid_readback', [name + '_lsof_status_' + r.status])
    }
    return { ok: true, verdict: 'clean', reasons: [], psRows: rows.length, psObservedPids: rows.map((r) => r.pid) }
  }
  const observed = new Set(rows.map((r) => r.pid))
  if (!observed.has(raw.listenerPid) || raw.ownedChildPids.some((pid) => !observed.has(pid))) return fail('invalid_readback', ['owned_process_missing'])
  if (raw.lsofListen.status !== 0 || raw.lsofAll.status !== 0 || raw.lsofListen.stderr !== '' || raw.lsofAll.stderr !== '') return fail('invalid_readback', ['lsof_status_not_owned'])
  const listen = parseLsofFields(raw.lsofListen.stdout)
  const all = parseLsofFields(raw.lsofAll.stdout)
  if (listen === null || all === null || listen.length === 0 || all.length === 0) return fail('invalid_readback', ['lsof_parse'])
  const endpoint = '127.0.0.1:' + raw.port
  if (listen.some((rec) => rec.pid !== raw.listenerPid || rec.names.some((n) => n !== endpoint))) return fail('invalid_readback', ['listener_owner_or_name'])
  if (all.some((rec) => !owned.has(rec.pid) || rec.names.some((n) => !n.includes(endpoint)))) return fail('invalid_readback', ['connection_owner_or_port'])
  if (raw.ownedChildPids.some((pid) => !all.some((rec) => rec.pid === pid))) return fail('invalid_readback', ['child_connection_missing'])
  return { ok: true, verdict: 'listener_owned_confirmed', reasons: [], psRows: rows.length, psObservedPids: rows.map((r) => r.pid), listenerRecords: listen.length, connectionRecords: all.length }
}
// Verify archived OS readback bytes by re-running the pure parser; provenance fields are not trusted.
export function validateOsReadbackEvidence(raw, expected) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'os_readback_evidence_shape')
  need(raw.phase === expected.phase && raw.port === expected.port && raw.listenerPid === expected.listenerPid, 'os_readback_evidence_binding')
  need(JSON.stringify(raw.ownedPids) === JSON.stringify(expected.ownedPids) && JSON.stringify(raw.ownedChildPids) === JSON.stringify(expected.ownedChildPids), 'os_readback_evidence_owned_pids')
  const verdict = interpretOsReadback(raw)
  need(verdict.ok === true && raw.interpretation && raw.interpretation.ok === true && raw.interpretation.verdict === verdict.verdict, 'os_readback_evidence_rejected', verdict.verdict + ':' + verdict.reasons.join(','))
  return verdict
}
// Normal watchdog evidence is independently recomputed from the worker final, its append-only
// log and the parent's arm acknowledgement. No trigger/signal is accepted as a clean close.
export function validateWatchdogNormalEvidence(finalRecord, logRecords, armAck, expected) {
  need(finalRecord && typeof finalRecord === 'object' && !Array.isArray(finalRecord), 'watchdog_final_shape')
  need(armAck && typeof armAck === 'object' && armAck.type === 'armed', 'watchdog_arm_ack_shape')
  need(Array.isArray(logRecords) && logRecords.length >= 4 && logRecords.every((x) => x && typeof x === 'object' && typeof x.type === 'string'), 'watchdog_log_shape')
  const deadline = (BigInt(expected.firstListenerMonoNs) + BigInt(expected.budgetMs) * 1000000n).toString()
  for (const [label, rec] of [['final', finalRecord], ['arm', armAck]]) {
    need(rec.windowId === undefined || rec.windowId === expected.windowId, 'watchdog_' + label + '_window_binding')
    need(rec.watchdogPid === expected.watchdogPid && rec.parentPid === undefined || rec.watchdogPid === expected.watchdogPid && rec.parentPid === expected.parentPid, 'watchdog_' + label + '_pid_binding')
    need(rec.firstListenerAt === expected.firstListenerAt && rec.firstListenerMonoNs === expected.firstListenerMonoNs && rec.budgetMs === expected.budgetMs && rec.hardDeadlineMonoNs === deadline, 'watchdog_' + label + '_deadline_binding')
  }
  need(armAck.parentPid === undefined || armAck.parentPid === expected.parentPid, 'watchdog_arm_parent_binding')
  need(finalRecord.schemaVersion === 1 && finalRecord.outcome === 'normal' && finalRecord.windowId === expected.windowId && finalRecord.watchdogPid === expected.watchdogPid && finalRecord.parentPid === expected.parentPid, 'watchdog_final_not_normal')
  need(finalRecord.endReason === (expected.endReason || 'parent_completed_cleanup'), 'watchdog_final_reason')
  need(typeof finalRecord.armedAt === 'string' && typeof finalRecord.completedAt === 'string', 'watchdog_final_time_missing')
  need(Array.isArray(finalRecord.signalsToGroups) && finalRecord.signalsToGroups.length === 0 && Array.isArray(finalRecord.signalsKill) && finalRecord.signalsKill.length === 0 && Array.isArray(finalRecord.parentTermination) && finalRecord.parentTermination.length === 0, 'watchdog_normal_signals_present')
  need(Array.isArray(finalRecord.groupsAfter) && finalRecord.groupsAfter.length === expected.cases.length && finalRecord.groupsRegistered === expected.cases.length, 'watchdog_groups_registered_mismatch')
  for (let i = 0; i < expected.cases.length; i += 1) {
    const e = expected.cases[i]; const g = finalRecord.groupsAfter[i]
    need(g && g.caseId === e.caseId && g.pid === e.pid && g.pgid === e.pid && g.groupGone === true, 'watchdog_group_not_gone', e.caseId)
    need(logRecords.some((x) => x.type === 'registered_group' && x.pid === e.pid && x.pgid === e.pid && x.caseId === e.caseId), 'watchdog_registration_log_missing', e.caseId)
  }
  need(logRecords.some((x) => x.type === 'started' && x.windowId === expected.windowId && x.parentPid === expected.parentPid && x.budgetMs === expected.budgetMs && x.revocationPath === expected.revocationPath), 'watchdog_started_log_mismatch')
  need(logRecords.some((x) => x.type === 'ready' && x.watchdogPid === expected.watchdogPid), 'watchdog_ready_log_missing')
  need(logRecords.some((x) => x.type === 'armed' && x.firstListenerAt === expected.firstListenerAt && x.firstListenerMonoNs === expected.firstListenerMonoNs && x.hardDeadlineMonoNs === deadline && x.budgetMs === expected.budgetMs), 'watchdog_armed_log_mismatch')
  const lastLog = logRecords[logRecords.length - 1]
  need(lastLog.type === 'final' && lastLog.outcome === 'normal' && lastLog.endReason === finalRecord.endReason && lastLog.groupsGone === true && lastLog.parentSignalled === false, 'watchdog_final_log_mismatch')
  need(!logRecords.some((x) => x.type === 'trigger' || x.type === 'watchdog_signal' || x.type === 'message_error' || x.type === 'parent_channel_closed'), 'watchdog_trigger_events_present')
  return true
}
export function parseWatchdogLogBytes(bytes) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes[bytes.length - 1] === 10, 'watchdog_log_bytes_invalid')
  const records = []
  const lines = bytes.toString('utf8').split('\n'); need(lines.at(-1) === '', 'watchdog_log_bytes_invalid'); lines.pop()
  for (const line of lines) { let r; try { r = JSON.parse(line) } catch { throw new LiveStop('watchdog_log_json_invalid') } need(r && typeof r === 'object' && !Array.isArray(r) && typeof r.type === 'string', 'watchdog_log_record_invalid'); records.push(r) }
  return records
}
export function collectOsReadback(input) {
  const run = (command, args) => {
    const r = spawnSync(command, args, { encoding: 'utf8', env: { PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: os.homedir(), LC_ALL: 'C' }, timeout: 5000, maxBuffer: 1024 * 1024 })
    return { command: [command].concat(args), status: Number.isInteger(r.status) ? r.status : -1, signal: r.signal || null, errorCode: r.error && r.error.code ? r.error.code : null, stdout: r.stdout || '', stderr: r.stderr || '' }
  }
  const pids = [...new Set(input.ownedPids)]
  const ps = run('/bin/ps', ['-o', 'pid=,ppid=,pgid=,comm=', '-p', pids.join(',')])
  const lsofListen = run('/usr/sbin/lsof', ['-nP', '-a', '-p', String(input.listenerPid), '-iTCP:' + input.port, '-sTCP:LISTEN', '-Fpcn'])
  const lsofAll = run('/usr/sbin/lsof', ['-nP', '-a', '-p', pids.join(','), '-iTCP:' + input.port, '-Fpcn'])
  const raw = { at: nowIso(), phase: input.phase, port: input.port, listenerPid: input.listenerPid, ownedPids: pids, ownedChildPids: input.ownedChildPids, ps, lsofListen, lsofAll }
  const interpretation = interpretOsReadback(raw)
  return { ...raw, interpretation }
}
function cmdOut(args, cwd) { const r = spawnSync(args[0], args.slice(1), { cwd, encoding: 'utf8', env: { PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: os.homedir(), LC_ALL: 'C' }, maxBuffer: 16 * 1024 * 1024 }); return { status: r.status, signal: r.signal, stdout: r.stdout || '', stderr: r.stderr || '' } }
const DISABLED_ROW_IDS = [
  'tool-plugin-manager', 'tool-registry-ptc', 'session-title', 'session-title-llm', 'config-editor', 'settings', 'llm-pi-ai', 'llm-deepseek-account',
  'otel', 'session-telemetry-otel', 'tool-bash', 'tool-pwsh', 'tool-jobs', 'tool-fs', 'tool-fs-search',
  'tool-skill', 'tool-agent-team', 'tool-subagent-control', 'tool-subagent', 'tool-subagent-fork', 'tool-workflow',
  'tool-web', 'tool-todo', 'tool-goal', 'web', 'web-search-deepseek', 'web-deepseek-api', 'web-fetch-http', 'mcp-resources',
  'goal', 'goal-round-driver', 'command-goal', 'plan-mode', 'subagent', 'agent-team', 'subagent-spawn-in-process',
  'subagent-fork-in-process', 'workflow-ptc', 'ptc-runtime', 'skill', 'skill-filesystem', 'upstream-skills',
  'agent-instructions', 'commands', 'command-feedback', 'command-compact', 'compaction-basic', 'token-meter',
  'tool-result-pruner', 'image-offload', 'repeat-tool-reminder', 'session-checkpoint-policy', 'jobs',
]

export function makeOverlay(port, model) {
  const lines = ['# Private PF-C2-NATIVE-OBS-01 overlay: local loopback stub only; no real provider.']
  for (const id of DISABLED_ROW_IDS) lines.push('- id: ' + id, '  disabled: true')
  lines.push(
    '- id: agent-default-model',
    '  config:',
    '    provider: deepseek-official',
    '    model: ' + model,
    '- id: llm-deepseek',
    '  config:',
    "    baseURL: 'http://127.0.0.1:" + port + "/v1'",
    '    apiKeyEnv: DEEPSEEK_API_KEY',
    '    thinking: disabled',
    '    reasoningEffort: off',
    '    maxTokens: 256',
    '    defaultContextWindow: 1048576',
    '    streamIdleTimeoutMs: 30000',
    '    models:',
    '      - id: deepseek-v4-flash',
    '        name: Local-fixture-v4-flash',
    '        contextWindow: 1048576',
    '        maxTokens: 4096',
    '        inputModalities: [text]',
    '      - id: deepseek-flash',
    '        name: Local-fixture-flash',
    '        contextWindow: 1048576',
    '        maxTokens: 4096',
    '        inputModalities: [text]',
    '    retryPolicy:',
    '      mode: normal',
    '      maxRetries: 0',
    '')
  return lines.join('\n')
}

function sseFrame(event) { return 'event: ' + event.type + '\ndata: ' + JSON.stringify(event) + '\n\n' }
export function makeSseFixtures() {
  const txtA = 'PF-C2 local native '
  const txtB = 'stream terminal.'
  const start = { type: 'message_start', message: { id: 'msg_pf_c2_local_fixture_01', type: 'message', role: 'assistant', model: 'fixture-model-echo', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 0 } } }
  const blockStart = { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }
  const deltaA = { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: txtA } }
  const deltaB = { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: txtB } }
  const blockStop = { type: 'content_block_stop', index: 0 }
  const msgDelta = { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 8 } }
  const msgStop = { type: 'message_stop' }
  const frames = [start, blockStart, deltaA, deltaB, blockStop, msgDelta, msgStop].map((e) => Buffer.from(sseFrame(e), 'utf8'))
  const valid = Buffer.concat(frames)
  const validChunks = [Buffer.concat(frames.slice(0, 3)), Buffer.concat(frames.slice(3))]
  const bad = Buffer.from([start, blockStart, deltaA, msgStop].map(sseFrame).join(''), 'utf8')
  const eof = Buffer.from([start, blockStart, deltaA, deltaB, blockStop].map(sseFrame).join(''), 'utf8')
  const cutChunks = frames.slice(0, 3).map((b) => Buffer.from(b))
  const validFixture = { full: valid, chunks: validChunks, text: txtA + txtB, mode: 'valid' }
  const badFixture = { full: bad, chunks: [bad], text: txtA, mode: 'bad' }
  const eofFixture = { full: eof, chunks: [eof], text: txtA + txtB, mode: 'eof' }
  const cutFixture = { full: Buffer.concat(cutChunks), chunks: cutChunks, text: txtA, mode: 'cut' }
  return {
    valid: validFixture, bad: badFixture, eof: eofFixture, cut: cutFixture,
    OFF: validFixture, A: validFixture, B: validFixture, SID: validFixture, MODEL: validFixture, WATCH: validFixture, SINK: validFixture,
    BAD: badFixture, EOF: eofFixture, CUT: cutFixture,
  }
}
function safeRawHeaders(rawHeaders) {
  const pairs = []
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
    const name = rawHeaders[i]
    if (SAFE_HEADER_NAMES.has(String(name).toLowerCase())) pairs.push([name, rawHeaders[i + 1]])
  }
  return pairs
}
function valuesForHeader(pairs, wanted) {
  const lower = wanted.toLowerCase(); const out = []
  for (const [name, value] of pairs) if (String(name).toLowerCase() === lower) out.push(value)
  return out
}
function valuesForHeaderFromRaw(rawHeaders, wanted) {
  const lower = wanted.toLowerCase(); const out = []
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) if (String(rawHeaders[i]).toLowerCase() === lower) out.push(rawHeaders[i + 1])
  return out
}

const closingServers = new WeakMap()
export async function closeOwnedServer(server, state) {
  if (state.closed) return { closed: true, closedAt: state.closedAt }
  if (closingServers.has(server)) return closingServers.get(server)
  const pending = new Promise((resolve, reject) => {
    let settled = false
    const finish = (error) => {
      if (settled) return
      settled = true
      if (error) reject(error)
      else { state.closed = true; state.closedAt = nowIso(); resolve({ closed: true, closedAt: state.closedAt }) }
    }
    try {
      server.close((error) => finish(error || null))
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
    } catch (error) { finish(error) }
  })
  closingServers.set(server, pending)
  return pending
}
export async function finishListenerStartup(server, state, info, hooks = {}) {
  if (typeof hooks.onListening === 'function') {
    try { await hooks.onListening(info) } catch (error) {
      // The socket is already bound when this hook runs. Close and await ownership
      // before propagating either the hook error or a real cleanup failure.
      state.active = null
      try { await closeOwnedServer(server, state) } catch (closeError) {
        const aggregate = new AggregateError([error, closeError], 'post_listen_hook_and_cleanup_failed')
        aggregate.code = 'post_listen_hook_and_cleanup_failed'
        throw aggregate
      }
      throw error
    }
  }
  return info
}
export function captureActiveOwnership(state) {
  const active = state && state.active ? state.active : null
  if (!active) return null
  return { caseId: active.caseId ?? null, pid: Number.isInteger(active.pid) ? active.pid : null, pgid: Number.isInteger(active.pgid) ? active.pgid : active.pid ?? null, socketCount: Array.isArray(active.sockets) ? active.sockets.length : 0 }
}
async function startStub(fixtures, hooks = {}) {
  const state = { active: null, totalConnections: 0, totalRequests: 0, violations: [], connections: [], port: null, expectedUrl: null, closed: false, closedAt: null }
  let server = null
  function violation(c, code) {
    state.violations.push({ at: nowIso(), code, caseId: c ? c.caseId : null })
    if (c) c.protocolViolations.push(code)
  }
  function attachCase(ctx) {
    state.active = ctx
    ctx.protocolViolations = []
    ctx.connections = []
    ctx.sockets = []
    ctx.request = null
    ctx.requestSeen = 0
    ctx.responseLog = { status: null, mode: ctx.fixture.mode, writeCalls: [], sentChunks: [], startedAt: nowIso(), completedAt: null, destroyedAt: null, resetScheduled: false, settledAt: null, responseOutcome: null }
    ctx.requestPromise = new Promise((resolve) => { ctx.resolveRequest = resolve })
    ctx.responsePromise = new Promise((resolve) => { ctx.resolveResponse = resolve })
  }
  function writeOne(c, res, chunk, isEnd) {
    return new Promise((resolve) => {
      const seq = c.responseLog.writeCalls.length + 1
      const rec = { seq, bytes: chunk.length, sha256: sha256(chunk), handedAt: nowIso(), monotonicMs: Number(process.hrtime.bigint() - c.baseMono) / 1e6, method: isEnd ? 'end' : 'write', callback: false, transportBytesWrittenBefore: res.socket ? res.socket.bytesWritten : null }
      c.responseLog.writeCalls.push(rec)
      if (isEnd) {
        res.end(chunk, () => {
          rec.callback = true; rec.callbackAt = nowIso(); rec.transportBytesWrittenAfter = res.socket ? res.socket.bytesWritten : null
          const at = nowIso(); c.responseLog.completedAt = at; settleStubResponse(c.responseLog, 'completed', at); c.resolveResponse({ completed: true }); resolve()
        })
      } else {
        let ret
        try { ret = res.write(chunk, () => { rec.callback = true; rec.callbackAt = nowIso(); rec.transportBytesWrittenAfter = res.socket ? res.socket.bytesWritten : null; resolve() }) } catch (e) { rec.writeError = 'write_sync_error'; resolve(); return }
        rec.writeReturn = ret
        c.responseLog.sentChunks.push(Buffer.from(chunk))
      }
    })
  }
  async function handle(req, res) {
    const c = state.active
    if (!c) { violation(null, 'unexpected_request_no_active_case'); try { res.writeHead(400); res.end('rejected') } catch {} return }
    state.totalRequests += 1
    c.requestSeen += 1
    if (c.requestSeen !== 1 || c.request !== null || c.requestStarted === true) { violation(c, 'duplicate_request'); try { res.writeHead(409); res.end('rejected') } catch {} return }
    c.requestStarted = true
    const receivedAt = nowIso()
    const rawHeaders = req.rawHeaders || []
    const headersSafe = safeRawHeaders(rawHeaders)
    const sessionHeaderValues = valuesForHeaderFromRaw(rawHeaders, 'x-deepseek-harness-session-id')
    const hostValues = valuesForHeaderFromRaw(rawHeaders, 'host')
    const peer = { address: req.socket.remoteAddress, port: req.socket.remotePort, localPort: req.socket.localPort, family: req.socket.remoteFamily }
    if (peer.address !== '127.0.0.1' || peer.localPort !== state.port) violation(c, 'unexpected_peer')
    if (req.method !== 'POST') violation(c, 'method_not_post')
    if (req.url !== '/v1/messages') violation(c, 'path_not_messages')
    if (hostValues.length !== 1 || hostValues[0] !== '127.0.0.1:' + state.port) violation(c, 'host_not_exact')
    const bodyChunks = []
    let bodyBytes = 0
    let requestAborted = false
    req.on('error', () => { requestAborted = true; if (c.protocolViolations.length === 0) violation(c, 'request_stream_error'); try { c.resolveRequest({ ok: false }) } catch {} })
    req.on('data', (chunk) => {
      bodyBytes += chunk.length
      if (bodyBytes > MAX_REQUEST_BODY_BYTES) { violation(c, 'request_body_over_limit'); try { req.destroy() } catch {}; return }
      bodyChunks.push(Buffer.from(chunk))
    })
    req.on('end', async () => {
      if (requestAborted) return
      const body = Buffer.concat(bodyChunks)
      let parsed = null; let parseOk = false
      try { parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)); parseOk = true } catch { violation(c, 'request_body_invalid_utf8_or_json') }
      const toolsKey = parsed !== null && typeof parsed === 'object' && Object.hasOwn(parsed, 'tools') ? parsed.tools : undefined
      let toolsCount = 0
      if (toolsKey !== undefined) {
        if (!Array.isArray(toolsKey)) { toolsCount = -1; violation(c, 'tools_not_array') }
        else { toolsCount = toolsKey.length; if (toolsCount !== 0) violation(c, 'tools_present') }
      }
      const model = parsed && typeof parsed === 'object' && typeof parsed.model === 'string' ? parsed.model : null
      const stream = parsed && typeof parsed === 'object' && typeof parsed.stream === 'boolean' ? parsed.stream : null
      if (stream !== true) violation(c, 'stream_not_true')
      if (c.caseId === 'MODEL') { if (model !== 'deepseek-flash') violation(c, 'planned_model_mismatch') }
      else if (model !== 'deepseek-v4-flash') violation(c, 'unexpected_model')
      c.request = { caseId: c.caseId, method: req.method, url: req.url, httpVersion: req.httpVersion, receivedAt, monotonicMs: Number(process.hrtime.bigint() - c.baseMono) / 1e6, peer, hostValues, rawHeadersWhitelisted: headersSafe, headerSessionValues: sessionHeaderValues, bodyBytes: body.length, bodySha256: sha256(body), body, parseOk, model, stream, toolsPresent: toolsKey !== undefined, toolsCount, requestComplete: true }
      try { c.resolveRequest({ ok: true }) } catch {}
      if (c.active === true && typeof c.waitLoaderConfirmed === 'function') {
        const confirmed = await c.waitLoaderConfirmed(500)
        if (!confirmed) violation(c, 'loader_not_confirmed_before_request')
      }
      if (typeof hooks.onRequest === 'function') { try { hooks.onRequest(c) } catch (error) { c.protocolViolations.push('on_request_hook_failed:' + (error && error.message ? error.message : 'error')) } }
      if (c.protocolViolations.length > 0 || state.violations.length > 0) {
        try { res.writeHead(400, { 'content-type': 'text/plain', connection: 'close' }); res.end('protocol violation') } catch {}
        c.responseLog.status = 400; const rejectedAt = nowIso(); c.responseLog.completedAt = rejectedAt; settleStubResponse(c.responseLog, 'rejected', rejectedAt); c.resolveResponse({ completed: true, rejected: true })
        return
      }
      try {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'close' })
        c.responseLog.status = 200
        for (const chunk of c.fixture.chunks) await writeOne(c, res, Buffer.from(chunk), false)
        if (c.fixture.mode === 'cut') {
          await new Promise((r) => setTimeout(r, 500))
          c.responseLog.resetScheduled = true
          c.responseLog.destroyedAt = nowIso()
          try { req.socket.destroy() } catch {}
          settleStubResponse(c.responseLog, 'cut_reset', nowIso()); c.resolveResponse({ completed: false, cut: true })
        } else {
          // Terminate the HTTP body without an extra empty write for non-CUT cases.
          const completedAt = nowIso(); c.responseLog.completedAt = completedAt; settleStubResponse(c.responseLog, 'completed', completedAt); c.resolveResponse({ completed: true }); res.end()
        }
      } catch (e) { violation(c, 'stub_response_error'); settleStubResponse(c.responseLog, 'error', nowIso()); try { res.destroy() } catch {}; c.resolveResponse({ completed: false, error: true }) }
    })
    res.on('error', () => {})
    res.on('close', () => { if (c.fixture.mode !== 'cut' && !c.responseLog.settledAt) { settleStubResponse(c.responseLog, 'closed', nowIso()); c.resolveResponse({ completed: false, closed: true }) } })
  }
  server = http.createServer(handle)
  server.on('clientError', (_err, socket) => { state.violations.push({ at: nowIso(), code: 'http_client_error', caseId: state.active ? state.active.caseId : null }); if (state.active) state.active.protocolViolations.push('http_client_error'); try { socket.destroy() } catch {} })
  server.on('connection', (socket) => {
    state.totalConnections += 1
    const c = state.active
    const rec = { at: nowIso(), remoteAddress: socket.remoteAddress, remotePort: socket.remotePort, localPort: socket.localPort, caseId: c ? c.caseId : null }
    state.connections.push(rec)
    if (!c || c.connections.length >= 1 || c.requestSeen > 0) { violation(c, 'unexpected_connection'); try { socket.destroy() } catch {}; return }
    c.connections.push(rec)
    c.sockets.push(socket)
    if (socket.remoteAddress !== '127.0.0.1') { violation(c, 'unexpected_connection_peer'); try { socket.destroy() } catch {} }
  })
  let listeningAtMono = null
  let listeningAtIso = null
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => { listeningAtMono = process.hrtime.bigint(); listeningAtIso = nowIso(); resolve() }) })
  const addr = server.address()
  state.port = addr.port
  state.expectedUrl = 'http://127.0.0.1:' + addr.port + '/v1/messages'
  await finishListenerStartup(server, state, { port: state.port, expectedUrl: state.expectedUrl, startedMono: listeningAtMono, startedAt: listeningAtIso, listenerPid: process.pid }, hooks)
  return {
    state,
    port: addr.port, expectedUrl: state.expectedUrl,
    startedMono: listeningAtMono, startedAt: listeningAtIso,
    attachCase(ctx) { attachCase(ctx) },
    clearCase() { state.active = null },
    async close() { const result = await closeOwnedServer(server, state); state.active = null; return result },
  }
}


class LiveStop extends Error { constructor(code, detail) { super(code + (detail ? ': ' + detail : '')); this.code = code; this.detail = detail || null } }
function need(condition, code, detail) { if (!condition) throw new LiveStop(code, detail) }
function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)) }
function allZero(buf) { for (let i = 0; i < buf.length; i += 1) if (buf[i] !== 0) return false; return true }
function parseJsonLines(buf) {
  const text = buf.toString('utf8'); const lines = text.split('\n'); if (lines.at(-1) === '') lines.pop()
  const parsed = []; const errors = []
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].length === 0) { errors.push({ line: i + 1, code: 'blank_jsonl_line' }); continue }
    try { parsed.push(JSON.parse(lines[i])) } catch { errors.push({ line: i + 1, code: 'invalid_jsonl' }) }
  }
  return { lines, parsed, errors, bytes: buf.length, sha256: sha256(buf) }
}
function normalizedDynamic(value, sessionIds, runDir, caseId) {
  if (Array.isArray(value)) return value.map((v) => normalizedDynamic(v, sessionIds, runDir, caseId))
  if (value !== null && typeof value === 'object') {
    const out = {}
    for (const key of Object.keys(value)) out[key] = normalizedDynamic(value[key], sessionIds, runDir, caseId)
    return out
  }
  if (typeof value !== 'string') return value
  let s = value
  // Replace the planned private per-case path before collapsing its runDir prefix.
  s = s.split(runDir + '/work/' + caseId + '/').join('<RUN>/work/<CASE>/')
  s = s.split(runDir).join('<RUN>')
  for (const id of sessionIds) if (typeof id === 'string' && id.length > 0) s = s.split(id).join('<SESSION>')
  return s
}
function findEvents(parsed, type) { return parsed.filter((e) => e && typeof e === 'object' && e.type === type) }
function finalReasonKind(finalEvent) {
  if (!finalEvent) return null
  const r = finalEvent.reason
  if (typeof r === 'string') return r
  if (r && typeof r === 'object') { if (typeof r.kind === 'string') return r.kind; if (typeof r.type === 'string') return r.type }
  return null
}
// W19 F06: one shared, non-resetting allowance for every captured byte source in a live window. An exact-boundary chunk is kept and immediately exhausts the allowance; a chunk that would exceed the remaining allowance is not partially kept. Exhaustion invokes onExceeded synchronously at most once.
export function createCumulativeCaptureBudget(limits, options = {}) {
  need(limits && typeof limits === 'object' && ['stdout', 'stderr', 'channel'].every((k) => Number.isSafeInteger(limits[k]) && limits[k] > 0), 'cumulative_budget_limits_invalid')
  const totalLimit = limits.total === undefined ? Math.min(MAX_EVIDENCE_BYTES, limits.stdout + limits.stderr + limits.channel) : limits.total
  need(Number.isSafeInteger(totalLimit) && totalLimit > 0 && totalLimit <= MAX_EVIDENCE_BYTES, 'cumulative_budget_limits_invalid')
  const used = { stdout: 0, stderr: 0, channel: 0 }
  let totalUsed = 0
  let exceeded = null
  const result = (source, accepted, reachedLimit, reason) => {
    if (reachedLimit && exceeded === null) {
      exceeded = { source, limit: limits[source], used: used[source], totalLimit, totalUsed, at: nowIso(), reason }
      if (options.onExceeded) { try { options.onExceeded(exceeded) } catch {} }
    }
    return { accepted, reachedLimit, reason, exceeded }
  }
  return {
    limits: { stdout: limits.stdout, stderr: limits.stderr, channel: limits.channel, total: totalLimit }, used,
    get totalUsed() { return totalUsed },
    get exceeded() { return exceeded },
    remaining(source) {
      if (source === 'total') return totalLimit - totalUsed
      return Math.min(limits[source] - used[source], totalLimit - totalUsed)
    },
    consume(source, length) {
      need(Object.hasOwn(used, source) && Number.isSafeInteger(length) && length >= 0, 'cumulative_budget_consume_invalid')
      if (exceeded !== null) return { accepted: false, reachedLimit: false, reason: 'budget_already_exceeded', exceeded }
      const sourceRemaining = limits[source] - used[source]
      const totalRemaining = totalLimit - totalUsed
      if (length > sourceRemaining || length > totalRemaining) return result(source, false, true, 'stream_over_remaining_budget')
      used[source] += length
      totalUsed += length
      if (used[source] === limits[source] || totalUsed === totalLimit) return result(source, true, true, 'stream_cumulative_limit_reached')
      return result(source, true, false, null)
    },
    assertAvailable(source) { if (exceeded !== null) throw new LiveStop('cumulative_capture_budget_exceeded', source || exceeded.source) },
  }
}
export function captureStream(stream, budget, source, onLimit) {
  const chunks = []; let bytes = 0; let limited = false; let stopped = false
  const promise = new Promise((resolve) => {
    let done = false
    const finish = (endReason) => { if (done) return; done = true; resolve({ chunks, bytes, limited, endReason }) }
    stream.on('data', (chunk) => {
      if (stopped) return
      const accepted = budget.consume(source, chunk.length)
      if (!accepted.accepted) {
        stopped = true; limited = true
        try { onLimit(accepted.reason) } catch {}
        try { stream.pause(); stream.destroy() } catch {}
        return
      }
      bytes += chunk.length; chunks.push(Buffer.from(chunk))
      if (accepted.reachedLimit) {
        stopped = true; limited = true
        try { onLimit(accepted.reason) } catch {}
        try { stream.pause(); stream.destroy() } catch {}
      }
    })
    stream.on('end', () => finish('end')); stream.on('close', () => finish('close'))
    stream.on('error', (error) => { finish('error:' + (error && error.code ? error.code : 'error')) })
  })
  return { promise, chunks, stats() { return { bytes, limited } } }
}
export function makeSandboxPolicy(port) { return ['(version 1)', '(allow default)', '(deny network-bind)', '(deny network-inbound)', '(deny network-outbound)', '(allow network-outbound (remote ip "localhost:' + port + '"))', ''].join('\n') }
export function makeCaseEnv(plan, dirs, expectedUrl) {
  const env = {
    PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: dirs.home, FLOW_HOME: dirs.flowHome,
    DSH_HOME: dirs.dshHome, DSH_AGENTS_HOME: dirs.agentsHome, XDG_CONFIG_HOME: dirs.xdgConfig, XDG_CACHE_HOME: dirs.xdgCache,
    XDG_DATA_HOME: dirs.xdgData, XDG_STATE_HOME: dirs.xdgState, TMPDIR: dirs.tmp, TMP: dirs.tmp, TEMP: dirs.tmp,
    npm_config_cache: dirs.npmCache, GIT_CONFIG_GLOBAL: dirs.gitConfig, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_SYSTEM: '/dev/null', GIT_TERMINAL_PROMPT: '0',
    ELECTRON_RUN_AS_NODE: '1', LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', TZ: 'UTC', NO_COLOR: '1', CI: '1', TERM: 'dumb',
    DEEPSEEK_BASE_URL: expectedUrl, DEEPSEEK_API_KEY: SYNTHETIC_KEY,
    DSH_INSTALL_DIR: plan.install.installDir, DSH_NODE_EXECUTABLE: plan.install.artifacts.find((a) => a.id === 'launcher').path,
  }
  return env
}
export function expectedCaseEnvironment(plan, runDir, expectedUrl, caseId) {
  if (!CASE_ORDER.includes(caseId)) throw new Error('unknown case id')
  const dirs = makeCaseDirs(runDir, caseId)
  const env = makeCaseEnv(plan, dirs, expectedUrl)
  if (caseId !== 'OFF') env.PF_C2_LOADER_CONFIG = path.join(dirs.root, 'loader-config.json')
  return { dirs, env, evidence: envEvidence(env) }
}
export function makeCaseDirs(runDir, caseId) {
  const caseRoot = path.join(runDir, 'work', caseId)
  return { root: caseRoot, home: path.join(caseRoot, 'home'), flowHome: path.join(caseRoot, 'flow-home'), dshHome: path.join(caseRoot, 'dsh-home'), agentsHome: path.join(caseRoot, 'agents-home'), xdgConfig: path.join(caseRoot, 'xdg', 'config'), xdgCache: path.join(caseRoot, 'xdg', 'cache'), xdgData: path.join(caseRoot, 'xdg', 'data'), xdgState: path.join(caseRoot, 'xdg', 'state'), tmp: path.join(caseRoot, 'tmp'), npmCache: path.join(caseRoot, 'npm-cache'), cwd: path.join(caseRoot, 'cwd'), gitConfig: path.join(caseRoot, 'gitconfig') }
}
function envEvidence(env) {
  const out = {}
  for (const key of Object.keys(env).sort()) out[key] = key === 'DEEPSEEK_API_KEY' ? '<synthetic-placeholder-present>' : env[key]
  return out
}
export function isC2ReworkBranch(branch) {
  if (typeof branch !== 'string' || /[\r\n\u2028\u2029]/.test(branch)) return false
  return /^layout\/pf-c2-native-01-rework[0-9]+$/.test(branch)
}

export async function validatePlanAndSources(plan, planPath) {
  need(plan && typeof plan === 'object' && !Array.isArray(plan), 'plan_shape')
  need(plan.version === 1 && plan.kind === 'pf-c2-native-obs-01-live-plan-v1', 'plan_version_kind')
  need(typeof plan.windowId === 'string' && /^[A-Za-z0-9_.-]{4,120}$/.test(plan.windowId), 'plan_window_id')
  need(path.resolve(plan.isolationRoot) === plan.isolationRoot && fs.realpathSync(plan.isolationRoot) === plan.isolationRoot, 'plan_root_not_canonical')
  need(plan.repo === path.join(plan.isolationRoot, 'repo') && fs.realpathSync(plan.repo) === plan.repo, 'plan_repo_not_owned')
  need(fs.realpathSync(process.cwd()) === plan.repo, 'wrong_working_directory')
  need(typeof plan.runDirName === 'string' && /^[A-Za-z0-9_.-]{4,80}$/.test(plan.runDirName), 'plan_run_dir_name')
  const runDir = path.join(plan.isolationRoot, plan.runDirName)
  need(path.dirname(runDir) === plan.isolationRoot, 'run_dir_escape')
  need(!fs.existsSync(runDir), 'run_dir_already_exists')
  need(plan.budgets && plan.budgets.windowMs === 600000 && plan.budgets.caseMs === 45000 && plan.budgets.reserveMs === 30000 && plan.budgets.maxRequests === 10 && plan.budgets.maxCases === 10 && plan.budgets.maxRequestBodyBytes === MAX_REQUEST_BODY_BYTES && plan.budgets.maxResponseBodyBytes === MAX_RESPONSE_BODY_BYTES && plan.budgets.maxEvidenceBytes === MAX_EVIDENCE_BYTES, 'plan_budget_contract')
  need(Array.isArray(plan.cases) && plan.cases.length === 10 && plan.cases.every((c, i) => c && c.id === CASE_ORDER[i] && c.expectedNewLines === EXPECTED_DELTAS[i]), 'plan_case_sequence')
  need(Array.isArray(plan.install?.artifacts) && plan.install.artifacts.some((a) => a.id === 'launcher') && plan.install.artifacts.some((a) => a.id === 'asar') && plan.install.artifacts.some((a) => a.id === 'cliEntry') && plan.install.artifacts.some((a) => a.id === 'runtime'), 'plan_install_artifacts_missing')
  const artifactIds = new Set()
  for (const a of plan.install.artifacts) {
    need(a && typeof a.path === 'string' && path.isAbsolute(a.path) && a.path.startsWith('/Applications/DSH NEXT.app/Contents/') && /^[A-Za-z0-9_.-]{1,80}$/.test(a.id) && !artifactIds.has(a.id), 'plan_install_path')
    artifactIds.add(a.id)
    const got = await hashFileStream(a.path); need(got.sha256 === a.sha256 && got.bytes === a.bytes, 'plan_install_artifact_drift', a.id)
  }
  const instById = new Map(plan.install.artifacts.map((a) => [a.id, a]))
  need(typeof plan.install.runtimePath === 'string' && plan.install.runtimePath === instById.get('runtime').path && plan.install.runtimeSha256 === instById.get('runtime').sha256, 'plan_install_runtime_binding')
  need(instById.get('runtime').path.endsWith('/node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js'), 'plan_install_runtime_path')
  need(instById.get('cliEntry').path.endsWith('/node_modules/@deepseek-ai/dsh/lib/bin.js'), 'plan_install_cli_entry_path')
  need(typeof plan.mainRepo === 'string' && path.isAbsolute(plan.mainRepo), 'plan_main_repo')
  validateSharedMetadataPlan(plan.sharedMetadataGroups, { home: os.homedir() })
  validateRevocationPath(plan)
  assertRevocationAbsent(plan)
  for (const s of plan.sources || []) {
    need(typeof s.path === 'string' && isSafeRelName(s.path), 'plan_source_path')
    const got = await hashFileStream(path.join(plan.repo, s.path))
    need(got.sha256 === s.sha256 && got.bytes === s.bytes, 'plan_source_drift', s.path)
  }
  need(Array.isArray(plan.sources) && plan.sources.length >= 5, 'plan_sources_missing')
  for (const s of plan.inputs || []) {
    need(typeof s.path === 'string' && path.isAbsolute(s.path), 'plan_input_path')
    const got = await hashFileStream(s.path); need(got.sha256 === s.sha256 && got.bytes === s.bytes, 'plan_input_drift', s.path)
  }
  need(Array.isArray(plan.inputs) && plan.inputs.some((x) => x.path.endsWith('ISSUANCE-PF-C2-NATIVE-OBS-01.md')), 'plan_issuance_input_missing')
  need(typeof plan.authorization?.firstLaunchLatest === 'string' && typeof plan.authorization?.endLatest === 'string', 'plan_authorization_times')
  const first = Date.parse(plan.authorization.firstLaunchLatest), last = Date.parse(plan.authorization.endLatest)
  need(Number.isFinite(first) && Number.isFinite(last) && first < last && last - first <= 24 * 3600 * 1000, 'plan_authorization_times_invalid')
  need(Date.now() <= first && Date.now() <= last, 'plan_authorization_expired')
  need(plan.base && plan.base.commit === '0c5d4a474cc44729ca57caf64fadd79b6c229f35' && plan.base.tree === '9d8316afbc96f218240930dddfa0cc8dd7da25b4' && isC2ReworkBranch(plan.base.branch), 'plan_base_expected')
  const actualGit = gitFingerprint(plan.repo)
  need(actualGit.head === plan.base.commit && actualGit.tree === plan.base.tree && actualGit.branch === plan.base.branch, 'plan_base_actual_mismatch', JSON.stringify(actualGit))
  return { runDir, planSha256: sha256(fs.readFileSync(planPath)), first, last }
}
export async function snapshotWorld(plan) {
  const artifacts = []
  for (const a of plan.install.artifacts) { const h = await hashFileStream(a.path); const st = await artifactStat(a.path); artifacts.push({ id: a.id, path: a.path, bytes: h.bytes, sha256: h.sha256, ...st }) }
  const sources = []
  for (const s of plan.sources) { const p = path.join(plan.repo, s.path); const h = await hashFileStream(p); const st = fs.lstatSync(p); sources.push({ path: s.path, bytes: h.bytes, sha256: h.sha256, mode: st.mode & 0o7777, uid: st.uid, gid: st.gid, mtimeMs: st.mtimeMs }) }
  const inputs = []
  for (const s of plan.inputs || []) { const h = await hashFileStream(s.path); inputs.push({ path: s.path, bytes: h.bytes, sha256: h.sha256 }) }
  const shared = snapshotSharedMetadata(plan.sharedMetadataGroups)
  let nodeModules = null; try { const p = path.join(plan.repo, 'node_modules'); const st = fs.lstatSync(p); nodeModules = { path: p, type: st.isSymbolicLink() ? 'link' : 'other', linkTarget: st.isSymbolicLink() ? fs.readlinkSync(p) : null, stat: statNullable(p) } } catch {}
  const platform = { platform: process.platform, arch: process.arch, osRelease: os.release(), osVersion: os.version(), node: process.version, umask: '00' + (process.umask() & 0o777).toString(8) }
  return { at: nowIso(), platform, artifacts, sources, inputs, sharedMetadata: shared, mainRepo: gitFingerprint(plan.mainRepo), isolatedRepo: gitFingerprint(plan.repo), repoNodeModules: nodeModules, repoEvidenceTarget: statNullable(path.join(plan.repo, plan.evidenceTarget || 'docs/engineering/evidence/PF-C2-NATIVE-OBS-01')) }
}
export function snapshotComparisonProjection(s) {
  need(s !== null && typeof s === 'object' && !Array.isArray(s), 'snapshot_comparison_shape')
  const nonShared = { ...s }
  delete nonShared.at
  // F05: every non-shared field participates, including artifact/source stat fields, inputs,
  // platform, repository readings and evidence-target state. Only sharedMetadata uses the
  // explicitly enumerated stable-identity projection (which excludes its observation-only bytes/mtimeMs).
  return { ...nonShared, sharedMetadata: sharedMetadataIdentityProjection(s.sharedMetadata) }
}
export function compareSnapshots(pre, post) { try { return JSON.stringify(snapshotComparisonProjection(pre)) === JSON.stringify(snapshotComparisonProjection(post)) } catch { return false } }


export function signalOwnGroup(pid, sig, sent) {
  try { process.kill(-pid, sig); sent.push({ at: nowIso(), sig, targetGroup: pid, ok: true }); return true } catch (e) { sent.push({ at: nowIso(), sig, targetGroup: pid, ok: false, code: e && e.code ? e.code : 'error' }); return false }
}
export function groupExists(pid) { try { process.kill(-pid, 0); return true } catch (e) { return e && e.code === 'EPERM' } }
export async function waitGroupGone(pid, ms) { const end = Date.now() + ms; while (Date.now() < end) { if (!groupExists(pid)) return true; await delay(50) } return !groupExists(pid) }

// F03: watchdog is a detached OS process with its own event loop. The parent communicates
// registration, arming and abort over IPC; a blocked parent cannot execute watchdog logic.
const WATCHDOG_CHILD = process.argv.includes('--watchdog-child')
function watchdogLog(logPath, record) { fs.appendFileSync(logPath, JSON.stringify({ at: nowIso(), monoNs: process.hrtime.bigint().toString(), ...record }) + '\n', { encoding: 'utf8', mode: 0o600 }) }
// W20 F06: registration binds a group to this window, its parent PID, and the observed start identity of its leader. Before every signal, re-probe and require the binding and same identity, so a recycled numeric PGID is never treated as the formerly registered child.
export function watchdogGroupSnapshot(pid, pgid) {
  const r = spawnSync('/bin/ps', ['-o', 'pid=,ppid=,pgid=,stat=,lstart=', '-g', String(pgid)], { encoding: 'utf8', env: { PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: os.homedir(), LC_ALL: 'C' }, timeout: 1000, maxBuffer: 64 * 1024 })
  if (r.status !== 0) return { active: false, leaderPresent: false, leaderIdentity: null, leaderPpid: null, reason: 'ps_status_' + r.status }
  let active = false; let leaderPresent = false; let leaderIdentity = null; let leaderPpid = null
  for (const raw of (r.stdout || '').split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.+?)\s*$/.exec(raw); if (!match) continue
    const rowPid = Number(match[1]); const rowPpid = Number(match[2]); const rowPgid = Number(match[3]); const stat = match[4]; const started = match[5].replace(/\s+/g, ' ')
    if (rowPgid !== pgid) continue
    if (!stat.startsWith('Z')) active = true
    if (rowPid === pid) { leaderPresent = true; leaderIdentity = started; leaderPpid = rowPpid }
  }
  return { active, leaderPresent, leaderIdentity, leaderPpid }
}
export function signalEligibleOwnedGroups(groups, sig, options) {
  const { windowId, parentPid, probe, adapter, records, skipped, log } = options
  need(typeof windowId === 'string' && Number.isInteger(parentPid) && typeof probe === 'function' && typeof adapter === 'function' && Array.isArray(records), 'owned_signal_options_invalid')
  for (const g of groups) {
    let reason = null; let snapshot = null; let probeErrorCode = null
    if (!g || g.status !== 'active') reason = 'not_active'
    else if (g.windowId !== windowId || g.parentPid !== parentPid) reason = 'not_bound_to_window'
    else if (!Number.isInteger(g.pid) || g.pid !== g.pgid || g.pid <= 1 || typeof g.identity !== 'string' || g.identity.length === 0) reason = 'invalid_ownership_binding'
    else {
      try {
        snapshot = probe(g.pid, g.pgid)
      } catch (error) {
        reason = 'probe_error'
        probeErrorCode = error && error.code ? String(error.code) : (error && error.message ? String(error.message).slice(0, 120) : 'probe_error')
      }
      if (!reason) {
        if (!snapshot || snapshot.leaderPresent !== true || snapshot.leaderIdentity !== g.identity) reason = 'leader_identity_changed_or_pgid_reused'
        else if (snapshot.leaderPpid !== undefined && snapshot.leaderPpid !== null && snapshot.leaderPpid !== parentPid && snapshot.leaderPpid !== 1) reason = 'leader_ppid_changed_or_pgid_reused'
        else if (snapshot.active !== true) reason = 'group_not_active'
      }
    }
    if (reason) {
      const record = { pid: g && g.pid, pgid: g && g.pgid, caseId: g && g.caseId, sig, ok: false, code: 'NOT_OWNED', reason, ...(probeErrorCode ? { probeErrorCode } : {}), at: nowIso() }
      if (Array.isArray(skipped)) skipped.push(record)
      if (typeof log === 'function') { try { log({ type: 'signal_skipped', ...record }) } catch {} }
      continue
    }
    let ok = false; let code = null
    try { adapter(-g.pgid, sig); ok = true } catch (e) { code = e && e.code ? e.code : 'error' }
    const record = { pid: g.pid, pgid: g.pgid, caseId: g.caseId, sig, ok, code, at: nowIso() }
    records.push(record)
    if (typeof log === 'function') { try { log({ type: 'signal_sent', ...record }) } catch {} }
  }
}
// W20 F06: exported watchdog core runtime shared directly by runWatchdogChild() and
// offline fault-injection tests (log-write failures, late-registration race, delayed
// unregistration, and historical/reused PGID isolation).
export function createWatchdogRuntime(deps) {
  const {
    config,
    watchdogPid = process.pid,
    logWrite,
    writeFinal = () => {},
    probe = watchdogGroupSnapshot,
    signalAdapter = (pgid, sig) => process.kill(pgid, sig),
    killParent = (pid, sig) => process.kill(pid, sig),
    sendIpc = () => false,
    checkRevocation = (p) => fs.existsSync(p),
    nowMonoNs = () => process.hrtime.bigint(),
    delayMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    exitProcess = () => {},
  } = deps
  let armedAt = null; let firstListenerAt = null; let firstListenerMonoNs = null; let hardDeadlineMonoNs = null
  const groups = []; const lateGroups = []; const lateTerminations = []
  let triggered = false; let triggerPromise = null
  let logErrorCount = 0; let lastFinalRecord = null
  const safeLog = (record) => {
    try { logWrite(record); return true } catch { logErrorCount += 1; return false }
  }
  const probeGroupOwnership = (g) => {
    let snap = null
    try {
      snap = probe(g.pid, g.pgid)
    } catch (error) {
      const errorCode = error && error.code ? String(error.code) : (error && error.message ? String(error.message).slice(0, 120) : 'probe_error')
      safeLog({ type: 'group_probe_error', pid: g && g.pid, pgid: g && g.pgid, caseId: g && g.caseId || null, errorCode })
      return { state: 'unknown', errorCode }
    }
    if (!snap || snap.active !== true || snap.leaderPresent !== true || snap.leaderIdentity !== g.identity) return { state: 'gone', errorCode: null }
    if (snap.leaderPpid !== undefined && snap.leaderPpid !== null && snap.leaderPpid !== config.parentPid && snap.leaderPpid !== 1) return { state: 'gone', errorCode: null }
    return { state: 'live', errorCode: null }
  }
  const groupStillOwnedLive = (g) => probeGroupOwnership(g).state === 'live'
  const groupAfterEntry = (g) => {
    if (g.status === 'removed') return { pid: g.pid, pgid: g.pgid, caseId: g.caseId, groupGone: true }
    const status = probeGroupOwnership(g)
    if (status.state === 'unknown') return { pid: g.pid, pgid: g.pgid, caseId: g.caseId, groupGone: false, probeError: status.errorCode }
    return { pid: g.pid, pgid: g.pgid, caseId: g.caseId, groupGone: status.state === 'gone' }
  }
  const signalsToGroups = []; const signalsKill = []; const skippedSignals = []
  const signalOptions = (records) => ({ windowId: config.windowId, parentPid: config.parentPid, probe, adapter: signalAdapter, records, skipped: skippedSignals, log: safeLog })
  const terminateLateGroup = (lateGroup) => {
    const p = (async () => {
      signalEligibleOwnedGroups([lateGroup], 'SIGTERM', signalOptions(signalsToGroups))
      const termEnd = Date.now() + (config.termGraceMs || 200)
      while (Date.now() < termEnd && groupStillOwnedLive(lateGroup)) await delayMs(Math.min(25, Math.max(5, config.pollMs || 20)))
      const afterTerm = probeGroupOwnership(lateGroup)
      if (afterTerm.state !== 'gone') {
        signalEligibleOwnedGroups([lateGroup], 'SIGKILL', signalOptions(signalsKill))
        const killEnd = Date.now() + (config.parentGraceMs || 500)
        while (Date.now() < killEnd && groupStillOwnedLive(lateGroup)) await delayMs(Math.min(25, Math.max(5, config.pollMs || 20)))
      }
      const afterKill = probeGroupOwnership(lateGroup)
      safeLog({ type: 'late_registration_terminated', pid: lateGroup.pid, pgid: lateGroup.pgid, caseId: lateGroup.caseId, groupGone: afterKill.state === 'gone', ...(afterKill.state === 'unknown' ? { probeError: afterKill.errorCode } : {}) })
    })().catch(() => {})
    lateTerminations.push(p)
    return p
  }
  const trigger = (reason) => {
    if (triggered) return triggerPromise
    triggered = true
    triggerPromise = (async () => {
      const observedAt = nowIso(); const observedMonoNs = String(nowMonoNs())
      safeLog({ type: 'trigger', endReason: reason, observedAt, observedMonoNs, hardDeadlineMonoNs })
      signalEligibleOwnedGroups(groups, 'SIGTERM', signalOptions(signalsToGroups))
      const termEnd = Date.now() + (config.termGraceMs || 200)
      while (Date.now() < termEnd && groups.some((g) => g.status === 'active' && groupStillOwnedLive(g))) await delayMs(Math.min(25, Math.max(5, config.pollMs || 20)))
      signalEligibleOwnedGroups(groups, 'SIGKILL', signalOptions(signalsKill))
      const killEnd = Date.now() + (config.parentGraceMs || 500)
      while (Date.now() < killEnd && groups.some((g) => g.status === 'active' && groupStillOwnedLive(g))) await delayMs(Math.min(25, Math.max(5, config.pollMs || 20)))
      while (lateTerminations.length > 0) {
        const batch = lateTerminations.splice(0, lateTerminations.length)
        await Promise.all(batch)
      }
      const allTracked = [...groups, ...lateGroups]
      const groupsAfter = allTracked.map((g) => groupAfterEntry(g))
      const parentTermination = []
      const reasonNeedsParentKill = reason === 'window_hard_deadline' || reason === 'lead_revocation_present' || reason.startsWith('watchdog_signal_')
      if (reasonNeedsParentKill && config.parentPid !== watchdogPid) {
        let delivered = false; let code = null
        try { killParent(config.parentPid, 'SIGKILL'); delivered = true } catch (e) { code = e && e.code ? e.code : 'error' }
        parentTermination.push({ pid: config.parentPid, sig: 'SIGKILL', ok: delivered, code, at: nowIso() })
      }
      const completedAt = nowIso()
      const finalRecord = { schemaVersion: 1, windowId: config.windowId, watchdogPid, parentPid: config.parentPid, outcome: 'triggered', endReason: reason, armedAt, firstListenerAt, firstListenerMonoNs, budgetMs: config.budgetMs, hardDeadlineMonoNs, observedAt, observedMonoNs, groupsRegistered: allTracked.length, signalsToGroups, signalsKill, groupsAfter, parentTermination, cleanupCompletedAt: completedAt }
      lastFinalRecord = finalRecord
      safeLog({ type: 'final', outcome: 'triggered', endReason: reason, groupsGone: groupsAfter.every((g) => g.groupGone), parentSignalled: parentTermination.length > 0 })
      try { writeFinal(finalRecord) } catch (error) { safeLog({ type: 'final_write_error', errorCode: error && error.code ? String(error.code) : 'final_write_error' }) }
    })().catch((error) => { safeLog({ type: 'trigger_error', errorCode: error && error.code ? String(error.code) : 'trigger_error' }) }).finally(() => { exitProcess(0) })
    return triggerPromise
  }
  const completeNormal = (reason) => {
    if (triggered) return lastFinalRecord
    triggered = true
    const groupsAfter = groups.map((g) => groupAfterEntry(g))
    const finalRecord = { schemaVersion: 1, windowId: config.windowId, watchdogPid, parentPid: config.parentPid, outcome: 'normal', endReason: reason || 'parent_completed_cleanup', armedAt, firstListenerAt, firstListenerMonoNs, budgetMs: config.budgetMs, hardDeadlineMonoNs, completedAt: nowIso(), groupsRegistered: groups.length, signalsToGroups: [], signalsKill: [], groupsAfter, parentTermination: [] }
    lastFinalRecord = finalRecord
    safeLog({ type: 'final', outcome: 'normal', endReason: finalRecord.endReason, groupsGone: groupsAfter.every((g) => g.groupGone), parentSignalled: false })
    try { writeFinal(finalRecord) } catch (error) { safeLog({ type: 'final_write_error', errorCode: error && error.code ? String(error.code) : 'final_write_error' }) }
    exitProcess(0)
    return finalRecord
  }
  const handleMessage = (m) => {
    try {
      const replyGroup = (ack) => { if (m && typeof m.requestId === 'string') { try { sendIpc({ ...ack, requestId: m.requestId }) } catch {} } }
      if (m && m.type === 'register_group') {
        const validIds = Number.isInteger(m.pid) && Number.isInteger(m.pgid) && m.pid > 1 && m.pgid === m.pid
        let snapshot = null; let probeFailed = false
        if (validIds) {
          try { snapshot = probe(m.pid, m.pgid) } catch (error) {
            probeFailed = true
            safeLog({ type: 'group_probe_error', pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, errorCode: error && error.code ? String(error.code) : (error && error.message ? String(error.message).slice(0, 120) : 'probe_error') })
          }
        }
        const ownedLeaderLive = Boolean(snapshot && snapshot.leaderPresent === true && snapshot.active === true && typeof snapshot.leaderIdentity === 'string' && snapshot.leaderIdentity.length > 0 && (snapshot.leaderPpid === undefined || snapshot.leaderPpid === null || snapshot.leaderPpid === config.parentPid))
        if (triggered) {
          replyGroup({ type: 'group_ack', accepted: false, pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, reason: 'watchdog_triggered' })
          if (validIds && ownedLeaderLive && !groups.some((g) => g.pid === m.pid) && !lateGroups.some((g) => g.pid === m.pid)) {
            const lateGroup = { pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, windowId: config.windowId, parentPid: config.parentPid, identity: snapshot.leaderIdentity, status: 'active', lateAfterTrigger: true }
            lateGroups.push(lateGroup)
            terminateLateGroup(lateGroup)
          }
          return
        }
        const rejection = !validIds ? 'group_must_be_own_pid_and_pgid' : probeFailed ? 'group_probe_error' : !ownedLeaderLive ? 'group_identity_not_observed_live' : null
        if (rejection) {
          replyGroup({ type: 'group_ack', accepted: false, pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, reason: rejection })
          safeLog({ type: 'registration_rejected', pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, reason: rejection })
          return
        }
        let existing = groups.find((g) => g.pid === m.pid)
        if (!existing) {
          existing = { pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, windowId: config.windowId, parentPid: config.parentPid, identity: snapshot.leaderIdentity, status: 'active' }
          groups.push(existing)
          safeLog({ type: 'registered_group', pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, windowId: config.windowId, parentPid: config.parentPid, leaderIdentity: snapshot.leaderIdentity })
        }
        replyGroup({ type: 'group_ack', accepted: existing.status === 'active', pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, status: existing.status, reason: existing.status === 'active' ? null : 'already_inactive', at: nowIso() })
      } else if (m && m.type === 'unregister_group') {
        const group = groups.find((g) => g.pid === m.pid && g.pgid === m.pgid && (m.caseId === undefined || m.caseId === null || g.caseId === m.caseId))
        if (!group || m.pid !== m.pgid) { replyGroup({ type: 'group_removed_ack', accepted: false, pid: m.pid, pgid: m.pgid, caseId: m.caseId || null, reason: 'group_not_registered' }); return }
        if (triggered) { replyGroup({ type: 'group_removed_ack', accepted: group.status !== 'active', pid: group.pid, pgid: group.pgid, caseId: group.caseId, status: group.status, reason: group.status === 'active' ? 'watchdog_triggered' : null }); return }
        if (group.status === 'active') {
          const st = probeGroupOwnership(group)
          if (st.state === 'live') { replyGroup({ type: 'group_removed_ack', accepted: false, pid: group.pid, pgid: group.pgid, caseId: group.caseId, status: 'active', reason: 'group_still_active' }); return }
          if (st.state === 'unknown') { replyGroup({ type: 'group_removed_ack', accepted: false, pid: group.pid, pgid: group.pgid, caseId: group.caseId, status: 'active', reason: 'group_probe_error' }); return }
          group.status = 'removed'; safeLog({ type: 'removed_group', pid: group.pid, pgid: group.pgid, caseId: group.caseId })
        }
        replyGroup({ type: 'group_removed_ack', accepted: true, pid: group.pid, pgid: group.pgid, caseId: group.caseId, status: group.status, at: nowIso() })
      } else if (m && m.type === 'arm') {
        if (armedAt !== null || !/^\d+$/.test(String(m.firstListenerMonoNs))) return
        armedAt = nowIso(); firstListenerAt = m.firstListenerAt; firstListenerMonoNs = String(m.firstListenerMonoNs)
        hardDeadlineMonoNs = (BigInt(firstListenerMonoNs) + BigInt(config.budgetMs) * 1000000n).toString()
        safeLog({ type: 'armed', armedAt, firstListenerAt, firstListenerMonoNs, hardDeadlineMonoNs, budgetMs: config.budgetMs, port: m.port, listenerPid: m.listenerPid })
        try {
          const sent = sendIpc({ type: 'armed', watchdogPid, armedAt, firstListenerAt, firstListenerMonoNs, hardDeadlineMonoNs, budgetMs: config.budgetMs, port: m.port, listenerPid: m.listenerPid })
          if (sent === false) void trigger('watchdog_arm_ack_failed')
        } catch { void trigger('watchdog_arm_ack_failed') }
      } else if (m && m.type === 'abort') { void trigger(String(m.reason || 'parent_abort')) }
      else if (m && m.type === 'finish_normal') completeNormal(String(m.reason || 'parent_completed_cleanup'))
    } catch (error) { safeLog({ type: 'message_error', errorCode: error && error.message ? error.message : 'error' }); void trigger('watchdog_message_error') }
  }
  const pollTick = () => {
    try {
      if (triggered) return
      if (checkRevocation(config.revocationPath)) { void trigger('lead_revocation_present'); return }
      if (armedAt !== null && BigInt(nowMonoNs()) >= BigInt(hardDeadlineMonoNs)) void trigger('window_hard_deadline')
    } catch { void trigger('watchdog_poll_error') }
  }
  return {
    handleMessage,
    trigger,
    completeNormal,
    pollTick,
    get triggered() { return triggered },
    get triggerPromise() { return triggerPromise },
    get logErrorCount() { return logErrorCount },
    get finalRecord() { return lastFinalRecord },
    get groups() { return groups },
    get lateGroups() { return lateGroups },
    get skippedSignals() { return skippedSignals },
  }
}
async function runWatchdogChild() {
  let config = null; let logPath = null; let finalPath = null
  let interval = null; let childExited = false
  const exitChild = (code) => { if (childExited) return; childExited = true; if (interval) clearInterval(interval); try { if (process.connected) process.disconnect() } catch {} process.exit(code) }
  const writeFinal = (record) => {
    if (!finalPath || fs.existsSync(finalPath)) return
    const temp = finalPath + '.tmp-' + process.pid
    try {
      fs.writeFileSync(temp, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 })
      fs.renameSync(temp, finalPath)
    } catch (error) {
      try { fs.rmSync(temp, { force: true }) } catch { /* best-effort cleanup only */ }
      throw error
    }
  }
  await new Promise((resolve, reject) => {
    process.once('message', (message) => {
      try {
        if (!message || message.type !== 'init' || !message.config) throw new Error('watchdog_init_missing')
        config = message.config
        for (const key of ['runDir', 'windowId', 'revocationPath']) if (typeof config[key] !== 'string' || config[key].length === 0) throw new Error('watchdog_config_' + key)
        if (!Number.isInteger(config.parentPid) || config.parentPid <= 1 || !Number.isInteger(config.budgetMs) || config.budgetMs < 1 || !Number.isInteger(config.pollMs) || config.pollMs < 5) throw new Error('watchdog_config_numbers')
        if (!fs.existsSync(config.runDir)) fs.mkdirSync(config.runDir, { recursive: true, mode: 0o700 })
        logPath = path.join(config.runDir, 'watchdog.log.jsonl'); finalPath = path.join(config.runDir, 'watchdog-final.json')
        fs.writeFileSync(logPath, '', { encoding: 'utf8', mode: 0o600, flag: 'wx' })
        watchdogLog(logPath, { type: 'started', windowId: config.windowId, parentPid: config.parentPid, budgetMs: config.budgetMs, pollMs: config.pollMs, revocationPath: config.revocationPath })
        const runtime = createWatchdogRuntime({
          config,
          watchdogPid: process.pid,
          logWrite: (record) => watchdogLog(logPath, record),
          writeFinal,
          probe: watchdogGroupSnapshot,
          signalAdapter: (pgid, sig) => process.kill(pgid, sig),
          killParent: (pid, sig) => process.kill(pid, sig),
          sendIpc: (payload) => { if (!process.connected) return false; process.send(payload); return true },
          checkRevocation: (p) => fs.existsSync(p),
          nowMonoNs: () => process.hrtime.bigint(),
          delayMs: (ms) => new Promise((r) => setTimeout(r, ms)),
          exitProcess: exitChild,
        })
        process.on('message', (m) => runtime.handleMessage(m))
        process.on('disconnect', () => { if (!runtime.triggered) { try { watchdogLog(logPath, { type: 'parent_channel_closed' }) } catch {}; void runtime.trigger('parent_channel_closed') } })
        for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => { try { watchdogLog(logPath, { type: 'watchdog_signal', signal: sig }) } catch {}; void runtime.trigger('watchdog_signal_' + sig) })
        interval = setInterval(() => runtime.pollTick(), config.pollMs)
        watchdogLog(logPath, { type: 'ready', watchdogPid: process.pid })
        try { if (process.connected) process.send({ type: 'ready' }) } catch {}
        resolve()
      } catch (error) { reject(error) }
    })
  })
}
export async function startWatchdog(config) {
  need(config && typeof config === 'object', 'watchdog_config_shape')
  need(typeof config.runDir === 'string' && path.isAbsolute(config.runDir), 'watchdog_config_run_dir')
  need(Number.isInteger(config.parentPid) && config.parentPid > 1, 'watchdog_config_parent')
  need(typeof config.windowId === 'string' && typeof config.revocationPath === 'string' && path.isAbsolute(config.revocationPath), 'watchdog_config_paths')
  const budgetMs = config.budgetMs === undefined ? config.windowMs : config.budgetMs
  need(Number.isInteger(budgetMs) && budgetMs >= 1 && budgetMs <= 600000, 'watchdog_config_budget')
  const fullConfig = { runDir: config.runDir, windowId: config.windowId, parentPid: config.parentPid, revocationPath: config.revocationPath, budgetMs, pollMs: config.pollMs === undefined ? 50 : config.pollMs, termGraceMs: config.termGraceMs === undefined ? 500 : config.termGraceMs, parentGraceMs: config.parentGraceMs === undefined ? 1000 : config.parentGraceMs }
  need(Number.isInteger(fullConfig.pollMs) && fullConfig.pollMs >= 5 && Number.isInteger(fullConfig.termGraceMs) && fullConfig.termGraceMs >= 20 && Number.isInteger(fullConfig.parentGraceMs) && fullConfig.parentGraceMs >= 20, 'watchdog_config_timing')
  const child = spawn(process.execPath, [SCRIPT_FILE, '--watchdog-child'], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], detached: true, env: { PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: os.homedir(), LC_ALL: 'C', TZ: 'UTC' } })
  await new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => { if (!settled) { settled = true; try { child.kill('SIGKILL') } catch {}; reject(new LiveStop('watchdog_start_timeout')) } }, 5000)
    const onMessage = (m) => { if (m && m.type === 'ready') { if (settled) return; settled = true; clearTimeout(timer); resolve() } }
    child.on('message', onMessage)
    child.once('error', (e) => { if (settled) return; settled = true; clearTimeout(timer); reject(e) })
    child.once('exit', (code, signal) => { if (settled) return; settled = true; clearTimeout(timer); reject(new LiveStop('watchdog_exited_before_ready', 'code=' + code + ',signal=' + signal)) })
    try { child.send({ type: 'init', config: fullConfig }) } catch (e) { if (!settled) { settled = true; clearTimeout(timer); reject(e) } }
  })
  let armedAck = null; let exitInfo = null
  // W19 F06: registrations and removals use individual request ids. A boolean IPC send is not an acknowledgement.
  const pendingAcks = new Map(); let ackSequence = 0
  child.on('message', (m) => {
    if (!m || typeof m !== 'object') return
    if (m.type === 'armed' && armedAck === null) armedAck = m
    if ((m.type === 'group_ack' || m.type === 'group_removed_ack') && typeof m.requestId === 'string') {
      const pending = pendingAcks.get(m.requestId); if (pending) { pendingAcks.delete(m.requestId); pending.resolve(m) }
    }
  })
  // Attach before unref: waitFinal must not report success until the supervisor has actually exited.
  const failPendingAcks = (reason) => {
    for (const [id, pending] of [...pendingAcks.entries()]) {
      pendingAcks.delete(id)
      pending.resolve({ type: pending.kind, accepted: false, reason, requestId: id })
    }
  }
  child.once('exit', (code, signal) => { exitInfo = { code, signal, at: nowIso() }; failPendingAcks('watchdog_exited_before_ack') })
  child.once('disconnect', () => { failPendingAcks('watchdog_disconnected_before_ack') })
  child.unref(); if (child.channel && typeof child.channel.unref === 'function') child.channel.unref()
  const send = (message) => { try { if (child.connected) child.send(message); return child.connected } catch { return false } }
  const requestAck = (message, kind, ms = 3000) => new Promise((resolve) => {
    if (exitInfo !== null || !child.connected) { resolve({ type: kind, accepted: false, reason: 'watchdog_channel_unavailable' }); return }
    const requestId = 'pf-c2-wd-' + process.pid + '-' + (++ackSequence)
    let settled = false
    const finish = (ack) => { if (settled) return; settled = true; clearTimeout(timer); pendingAcks.delete(requestId); resolve(ack) }
    const timer = setTimeout(() => finish({ type: kind, accepted: false, reason: 'watchdog_ack_timeout', requestId }), ms)
    pendingAcks.set(requestId, { kind, resolve: finish })
    if (!send({ ...message, requestId })) finish({ type: kind, accepted: false, reason: 'watchdog_send_failed', requestId })
  })
  return {
    pid: child.pid, child, config: fullConfig,
    registerGroup({ pid, pgid, caseId }) { return send({ type: 'register_group', pid, pgid, caseId }) },
    async registerGroupConfirmed({ pid, pgid, caseId }, ms = 3000) {
      const ack = await requestAck({ type: 'register_group', pid, pgid, caseId }, 'group_ack', ms)
      return { ...ack, confirmed: ack.type === 'group_ack' && ack.accepted === true && ack.pid === pid && ack.pgid === pgid && ack.caseId === caseId }
    },
    async unregisterGroupConfirmed({ pid, pgid, caseId }, ms = 3000) {
      const ack = await requestAck({ type: 'unregister_group', pid, pgid, caseId }, 'group_removed_ack', ms)
      return { ...ack, confirmed: ack.type === 'group_removed_ack' && ack.accepted === true && ack.pid === pid && ack.pgid === pgid }
    },
    arm({ firstListenerAt, firstListenerMonoNs, port, listenerPid }) { return send({ type: 'arm', firstListenerAt, firstListenerMonoNs: String(firstListenerMonoNs), port, listenerPid }) },
    abort(reason) { return send({ type: 'abort', reason }) },
    finishNormal(reason) { return send({ type: 'finish_normal', reason }) },
    async waitArmed(ms = 5000) {
      const end = Date.now() + ms
      while (Date.now() < end) { if (armedAck !== null) return armedAck; if (exitInfo !== null) throw new LiveStop('watchdog_exited_before_armed', JSON.stringify(exitInfo)); await delay(10) }
      throw new LiveStop('watchdog_arm_ack_missing', fullConfig.runDir)
    },
    async waitFinal(ms = 5000) {
      const end = Date.now() + ms; const file = path.join(fullConfig.runDir, 'watchdog-final.json')
      while (Date.now() < end) {
        if (exitInfo !== null) {
          let final = null
          try { final = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
          if (exitInfo.code !== 0 || exitInfo.signal !== null) throw new LiveStop('watchdog_exit_nonzero', JSON.stringify(exitInfo))
          if (final === null) throw new LiveStop('watchdog_final_missing', file)
          return final
        }
        await delay(20)
      }
      throw new LiveStop('watchdog_final_timeout', file + ':' + JSON.stringify(exitInfo))
    },
  }
}
export function installParentSignalHandlers({ onSignal }) {
  const state = { admissionClosed: false, received: [], installedAt: nowIso() }
  const handlers = new Map()
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    const handler = () => {
      state.admissionClosed = true; state.received.push({ sig, at: nowIso() })
      try { const result = onSignal(sig, state); if (result && typeof result.catch === 'function') result.catch(() => {}) } catch {}
    }
    handlers.set(sig, handler); process.on(sig, handler)
  }
  return { state, uninstall() { for (const [sig, handler] of handlers) process.removeListener(sig, handler) } }
}

export function verifyActiveLoaderConfirmed(frames, expected) {
  if (!Array.isArray(frames) || !expected || typeof expected !== 'object') return false
  const hellos = frames.filter((f) => f && f.v === 1 && f.kind === 'hello')
  const loadeds = frames.filter((f) => f && f.v === 1 && f.kind === 'loaded')
  if (hellos.length !== 1 || loadeds.length !== 1) return false
  const h = hellos[0]; const l = loadeds[0]
  if (h.windowId !== expected.windowId || h.caseId !== expected.caseId || h.pid !== expected.pid || h.ppid !== expected.ppid || h.configSha256 !== expected.configSha256) return false
  if (l.windowId !== expected.windowId || l.caseId !== expected.caseId || l.pid !== expected.pid || l.url !== expected.runtimeUrl || l.originalSha256 !== expected.runtimeSha256) return false
  if (!l.anchorCounts || l.anchorCounts.identity !== 1 || l.anchorCounts.fetch !== 1 || l.anchorCounts.translate !== 1) return false
  return true
}

// W20 F06: exported managed child launch gate shared by executeOneCase() and offline
// fault-injection tests (ACK timeout/rejection, late registration race, delayed/failed
// unregistration, cumulative capture budgets across real child processes).
export async function launchManagedCaseProcess(args) {
  const {
    command, argv, cwd, env, caseId, windowId, timeoutMs, activeChannel = false,
    runBudget, watchdog = null, signalState = null, protocolViolations = [],
    ackTimeoutMs = 3000, onPid = null, onChannelFrame = null, onTimeout = null,
    probe = watchdogGroupSnapshot, signalAdapter = (pgid, sig) => process.kill(pgid, sig),
  } = args
  need(runBudget && typeof runBudget.consume === 'function', 'cumulative_budget_required')
  runBudget.assertAvailable(caseId)
  if (signalState && signalState.admissionClosed) throw new LiveStop('parent_signal_admission_closed', caseId)
  const launchedAt = nowIso(); const launchedWall = Date.now(); const launchedMono = process.hrtime.bigint()
  process.umask(0o077)
  const launchGateScript = "IFS= read -r _pf_c2_registration_ack <&4 || exit 125; [ \"$_pf_c2_registration_ack\" = PF-C2-GO ] || exit 126; exec 4<&-; exec \"$@\""
  const child = spawn('/bin/sh', ['-c', launchGateScript, 'pf-c2-launch-gate', command, ...argv], { cwd, env, stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'], detached: true })
  if (typeof onPid === 'function') onPid(child.pid)
  let preRegistrationSpawnError = null
  child.once('error', (e) => { preRegistrationSpawnError = e && e.code ? e.code : 'spawn_error' })
  let initialGateIdentity = null
  if (Number.isInteger(child.pid) && child.pid > 1) {
    try { initialGateIdentity = probe(child.pid, child.pid) } catch { initialGateIdentity = null }
  }
  let registrationAck = null
  try {
    need(Number.isInteger(child.pid) && child.pid > 1, 'launch_gate_pid_missing', caseId)
    if (watchdog) {
      registrationAck = await watchdog.registerGroupConfirmed({ pid: child.pid, pgid: child.pid, caseId }, ackTimeoutMs)
      need(registrationAck && registrationAck.confirmed === true, 'watchdog_group_registration_not_confirmed', JSON.stringify(registrationAck))
    }
    if (signalState && signalState.admissionClosed) throw new LiveStop('parent_signal_admission_closed', caseId)
    child.stdio[4].end('PF-C2-GO\n')
  } catch (registrationError) {
    try { child.stdio[4].destroy() } catch {}
    const cleanupSkipped = []
    if (initialGateIdentity && initialGateIdentity.leaderPresent && Number.isInteger(child.pid)) {
      const holder = { pid: child.pid, pgid: child.pid, caseId, windowId, parentPid: process.pid, identity: initialGateIdentity.leaderIdentity, status: 'active' }
      signalEligibleOwnedGroups([holder], 'SIGTERM', { windowId, parentPid: process.pid, probe, adapter: signalAdapter, records: [], skipped: cleanupSkipped })
      if (!(await waitGroupGone(child.pid, 2000))) signalEligibleOwnedGroups([holder], 'SIGKILL', { windowId, parentPid: process.pid, probe, adapter: signalAdapter, records: [], skipped: cleanupSkipped })
    }
    if (watchdog && registrationAck && registrationAck.confirmed && Number.isInteger(child.pid)) {
      try { await watchdog.unregisterGroupConfirmed({ pid: child.pid, pgid: child.pid, caseId }, Math.min(ackTimeoutMs, 1000)) } catch {}
    }
    throw registrationError
  }
  const sentSignals = []
  let terminating = false
  let timedOut = false
  let forceTimer = null
  const ownedHolder = initialGateIdentity && initialGateIdentity.leaderPresent && initialGateIdentity.leaderIdentity ? { pid: child.pid, pgid: child.pid, caseId, windowId, parentPid: process.pid, identity: initialGateIdentity.leaderIdentity, status: 'active' } : null
  function terminate(sig) {
    if (!child.pid || !ownedHolder) { protocolViolations.push('termination_without_verified_owned_group'); return }
    signalEligibleOwnedGroups([ownedHolder], sig, { windowId, parentPid: process.pid, probe, adapter: signalAdapter, records: sentSignals })
    if (sig === 'SIGTERM' && forceTimer === null) forceTimer = setTimeout(() => terminate('SIGKILL'), 5000)
  }
  const stdoutCap = captureStream(child.stdout, runBudget, 'stdout', (reason) => { protocolViolations.push(reason); terminate('SIGTERM') })
  const stderrCap = captureStream(child.stderr, runBudget, 'stderr', (reason) => { protocolViolations.push(reason); terminate('SIGTERM') })
  const channelChunks = []; let channelBytes = 0; let channelText = ''; const channelFrames = []; let channelLimited = false
  let channelEnded = false
  let resolveChannel
  const channelP = new Promise((resolve) => { resolveChannel = resolve })
  if (activeChannel) {
    child.stdio[3].on('data', (chunk) => {
      if (channelLimited) return
      const accepted = runBudget.consume('channel', chunk.length)
      if (!accepted.accepted) { channelLimited = true; protocolViolations.push(accepted.reason); terminate('SIGTERM'); try { child.stdio[3].pause(); child.stdio[3].destroy() } catch {}; return }
      channelBytes += chunk.length
      const copy = Buffer.from(chunk); channelChunks.push(copy); channelText += copy.toString('utf8')
      if (accepted.reachedLimit) { channelLimited = true; protocolViolations.push(accepted.reason); terminate('SIGTERM'); try { child.stdio[3].pause(); child.stdio[3].destroy() } catch {} }
      let at
      while ((at = channelText.indexOf('\n')) >= 0) {
        const line = channelText.slice(0, at); channelText = channelText.slice(at + 1)
        if (line.length === 0) continue
        try {
          const parsedFrame = JSON.parse(line)
          channelFrames.push(parsedFrame)
          if (typeof onChannelFrame === 'function') onChannelFrame(parsedFrame, channelFrames)
        } catch { protocolViolations.push('channel_json_invalid') }
      }
    })
    child.stdio[3].on('end', () => { channelEnded = true; if (channelText.length > 0) protocolViolations.push('channel_trailing_partial_frame'); resolveChannel() })
    child.stdio[3].on('close', () => { channelEnded = true; resolveChannel() })
    child.stdio[3].on('error', () => { protocolViolations.push('channel_stream_error'); channelEnded = true; resolveChannel() })
  } else { channelEnded = true; resolveChannel() }
  let spawnError = preRegistrationSpawnError
  if (spawnError !== null) protocolViolations.push('spawn_error')
  child.on('error', (e) => { spawnError = e && e.code ? e.code : 'spawn_error'; if (!protocolViolations.includes('spawn_error')) protocolViolations.push('spawn_error') })
  const closeP = new Promise((resolve) => child.once('close', (code, signal) => resolve({ code, signal })))
  const timer = setTimeout(() => { timedOut = true; if (typeof onTimeout === 'function') onTimeout(); if (!terminating) { terminating = true; terminate('SIGTERM') } }, timeoutMs)
  const violationMonitor = setInterval(() => { if (protocolViolations.length > 0 && !terminating) { terminating = true; terminate('SIGTERM') } }, 50)
  let closeResult = null
  try { closeResult = await closeP } catch { closeResult = { code: null, signal: null } }
  clearTimeout(timer); clearInterval(violationMonitor); if (forceTimer !== null) { clearTimeout(forceTimer); forceTimer = null }
  const closedAt = nowIso()
  await Promise.race([Promise.all([stdoutCap.promise, stderrCap.promise, channelP]), delay(2000)])
  let groupGone = child.pid ? !groupExists(child.pid) : true
  if (child.pid && !groupGone) { terminate('SIGTERM'); groupGone = await waitGroupGone(child.pid, 5000); if (!groupGone) { terminate('SIGKILL'); groupGone = await waitGroupGone(child.pid, 5000) } }
  if (forceTimer !== null) clearTimeout(forceTimer)
  let groupRemovalAck = null
  if (watchdog && registrationAck && registrationAck.confirmed) {
    if (runBudget.exceeded !== null) {
      try { groupRemovalAck = await watchdog.unregisterGroupConfirmed({ pid: child.pid, pgid: child.pid, caseId }, Math.min(ackTimeoutMs, 1000)) } catch {}
    } else {
      groupRemovalAck = await watchdog.unregisterGroupConfirmed({ pid: child.pid, pgid: child.pid, caseId }, ackTimeoutMs)
      need(groupRemovalAck && groupRemovalAck.confirmed === true, 'watchdog_group_removal_not_confirmed', JSON.stringify(groupRemovalAck))
    }
  }
  runBudget.assertAvailable(caseId)
  return {
    pid: child.pid, launchedAt, closedAt, wallDurationMs: Date.now() - launchedWall, monotonicDurationMs: Number(process.hrtime.bigint() - launchedMono) / 1e6,
    closeResult, timedOut, spawnError, registrationAck, groupRemovalAck, sentSignals, groupGone,
    stdoutBuf: Buffer.concat(stdoutCap.chunks), stderrBuf: Buffer.concat(stderrCap.chunks), channelBuf: Buffer.concat(channelChunks),
    channelFrames, channelBytes, channelEnded, channelLimited,
  }
}

async function executeOneCase(args) {
  const { plan, runDir, runMono, stub, fixtures, policyPath, sharedGate, watchdog, signalState, runBudget } = args
  const caseId = args.caseId
  need(runBudget && typeof runBudget.consume === 'function', 'cumulative_budget_required')
  runBudget.assertAvailable(caseId)
  if (signalState && signalState.admissionClosed) throw new LiveStop('parent_signal_admission_closed', caseId)
  const seq = CASE_ORDER.indexOf(caseId) + 1
  const dirs = makeCaseDirs(runDir, caseId)
  const caseRoot = dirs.root
  ensurePrivateDir(caseRoot); for (const d of Object.values(dirs)) if (d !== dirs.gitConfig) ensurePrivateDir(d)
  fs.writeFileSync(dirs.gitConfig, '', { mode: 0o600 }); fs.chmodSync(dirs.gitConfig, 0o600)
  const outDir = path.join(runDir, 'evidence-src', 'cases', String(seq).padStart(2, '0') + '-' + caseId)
  ensurePrivateDir(outDir)
  const model = caseId === 'MODEL' ? 'deepseek-flash' : 'deepseek-v4-flash'
  const overlayText = makeOverlay(stub.port, model)
  const overlayPath = path.join(caseRoot, 'overlay.yml'); writeRaw(overlayPath, overlayText); writeRaw(path.join(outDir, 'overlay.yaml'), overlayText)
  const active = caseId !== 'OFF'
  let loaderCfg = null; let loaderCfgPath = null; let loaderCfgBytes = null
  if (active) {
    loaderCfg = { version: 1, windowId: plan.windowId, caseId, parentPid: process.pid, runtimePath: plan.install.runtimePath, runtimeSha256: plan.install.runtimeSha256, expectedUrl: stub.expectedUrl, channelFd: 3, maxObservationBytes: 262144, nonce: randomBytes(32).toString('hex') }
    loaderCfgPath = path.join(caseRoot, 'loader-config.json'); loaderCfgBytes = Buffer.from(JSON.stringify(loaderCfg), 'utf8'); writeRaw(loaderCfgPath, loaderCfgBytes); writeRaw(path.join(outDir, 'loader-config.json'), loaderCfgBytes)
  }
  const env = makeCaseEnv(plan, dirs, stub.expectedUrl)
  if (loaderCfgPath) env.PF_C2_LOADER_CONFIG = loaderCfgPath
  writeJson(path.join(outDir, 'env-whitelist.json'), envEvidence(env))
  const fixture = fixtures[caseId]
  const ctx = { caseId, seq, fixture, baseMono: runMono, protocolViolations: [], timedOut: false, active }
  let loaderConfirmed = false
  const loaderWaiters = []
  const expectedLoaderConfirm = active ? { windowId: plan.windowId, caseId, ppid: process.pid, configSha256: sha256(loaderCfgBytes), runtimeUrl: pathToFileURL(plan.install.runtimePath).href, runtimeSha256: plan.install.runtimeSha256 } : null
  ctx.waitLoaderConfirmed = (ms = 500) => {
    if (!active || loaderConfirmed) return Promise.resolve(true)
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(loaderConfirmed), ms)
      loaderWaiters.push(() => { clearTimeout(timer); resolve(true) })
    })
  }
  stub.attachCase(ctx)
  const launcher = plan.install.artifacts.find((a) => a.id === 'launcher').path
  const cliEntry = plan.install.artifacts.find((a) => a.id === 'cliEntry').path
  const loaderUrl = pathToFileURL(path.join(plan.repo, 'scripts', 'c2-native-loader.mjs')).href
  const nodeArgs = []
  if (active) nodeArgs.push('--import', loaderUrl)
  nodeArgs.push(cliEntry, '--profile', 'headless', '--patch', overlayPath, '--json', FIXED_TASK)
  const argv = ['-f', policyPath, launcher, ...nodeArgs]
  ctx.argv = argv; ctx.cmd = ['/usr/bin/sandbox-exec', ...argv]
  let launched
  try {
    launched = await launchManagedCaseProcess({
      command: '/usr/bin/sandbox-exec', argv, cwd: dirs.cwd, env, caseId, windowId: plan.windowId,
      timeoutMs: plan.budgets.caseMs, activeChannel: active, runBudget, watchdog, signalState,
      protocolViolations: ctx.protocolViolations,
      onPid: (pid) => { ctx.pid = pid },
      onTimeout: () => { ctx.timedOut = true },
      onChannelFrame: (_frame, frames) => {
        if (active && !loaderConfirmed && verifyActiveLoaderConfirmed(frames, { ...expectedLoaderConfirm, pid: ctx.pid })) {
          loaderConfirmed = true
          for (const wake of loaderWaiters.splice(0, loaderWaiters.length)) wake()
        }
      },
    })
  } finally {
    if (ctx.requestStarted) await Promise.race([ctx.responsePromise, delay(1000)]); else { try { ctx.resolveRequest({ ok: false }) } catch {} }
    for (const s of ctx.sockets || []) { if (s && !s.destroyed) { try { s.destroy() } catch {} } }
    stub.clearCase()
  }
  const {
    launchedAt, closedAt, wallDurationMs, monotonicDurationMs, closeResult, spawnError,
    registrationAck, groupRemovalAck, sentSignals, groupGone,
    stdoutBuf, stderrBuf, channelBuf, channelFrames, channelBytes, channelEnded, channelLimited,
  } = launched
  const responseRaw = Buffer.concat(ctx.responseLog && ctx.responseLog.sentChunks ? ctx.responseLog.sentChunks : [])
  const responseLog = ctx.responseLog ? finalizeStubResponseLog(ctx.responseLog, ctx.responseLog.sentChunks) : null
  writeRaw(path.join(outDir, 'stdout.raw'), stdoutBuf); writeRaw(path.join(outDir, 'stderr.raw'), stderrBuf)
  if (active) writeRaw(path.join(outDir, 'loader-frames.raw'), channelBuf)
  writeRaw(path.join(outDir, 'stub-sse.raw'), responseRaw)
  if (responseLog) writeJson(path.join(outDir, 'stub-sse-log.json'), responseLog)
  writeJson(path.join(outDir, 'loader-frames.json'), { caseId, frameCount: channelFrames.length, frames: channelFrames, rawBytes: channelBuf.length, rawSha256: sha256(channelBuf) })
  if (ctx.request) {
    writeRaw(path.join(outDir, 'request.raw'), ctx.request.body)
    const requestMeta = { ...ctx.request }; delete requestMeta.body; writeJson(path.join(outDir, 'request-meta.json'), requestMeta)
  }
  const processMeta = { caseId, seq, windowId: plan.windowId, pid: ctx.pid, pgid: ctx.pid, launchGate: registrationAck ? { protocol: 'watchdog-registration-ack-before-stdio4-go-before-exec', watchdogPid: watchdog && watchdog.pid, registeredAt: registrationAck.at || null, acknowledged: registrationAck.confirmed === true, removedConfirmed: Boolean(groupRemovalAck && groupRemovalAck.confirmed), removedAt: groupRemovalAck && groupRemovalAck.at || null } : null, parentUmask: '00' + (process.umask() & 0o777).toString(8), startedAt: launchedAt, closedAt, wallDurationMs, monotonicDurationMs, exitCode: closeResult.code, signal: closeResult.signal, timedOut: ctx.timedOut, spawnError, argv: ctx.cmd, cwd: dirs.cwd, executable: launcher, cliEntry, envKeys: Object.keys(env).sort(), loaderConfigPath: loaderCfgPath, loaderConfigSha256: loaderCfgBytes ? sha256(loaderCfgBytes) : null, overlaySha256: sha256(Buffer.from(overlayText, 'utf8')), fixtureMode: fixture.mode, fixtureSha256: fixture.full ? sha256(fixture.full) : null, protocolViolations: [...ctx.protocolViolations], signalsSent: sentSignals, processGroupGone: groupGone, channelEnded, channelBytes, channelFrameCount: channelFrames.length, channelLimited, responsePending: ctx.requestStarted ? !ctx.responseLog?.settledAt : false, requestPresent: Boolean(ctx.request), toolsCount: ctx.request ? ctx.request.toolsCount : null }
  writeJson(path.join(outDir, 'process.json'), processMeta)
  need(!spawnError, 'spawn_failed', String(spawnError))
  need(ctx.pid && Number.isSafeInteger(ctx.pid) && ctx.pid > 0, 'child_pid_missing')
  need(ctx.protocolViolations.length === 0, 'case_protocol_violation', ctx.protocolViolations.join(','))
  need(groupGone, 'process_group_still_present')
  need(!ctx.timedOut, 'case_timeout', '45000ms')
  need(ctx.request && ctx.request.parseOk, 'stub_request_missing_or_invalid')
  need(responseRaw.length > 0 && responseLog && responseLog.status === 200, 'stub_response_not_sent')
  const stdout = parseJsonLines(stdoutBuf)
  writeJson(path.join(outDir, 'stdout-lines.json'), { caseId, errors: stdout.errors, lines: stdout.parsed })
  need(stdout.errors.length === 0, 'stdout_jsonl_invalid')
  const sessionEvents = findEvents(stdout.parsed, 'session')
  need(sessionEvents.length === 1 && typeof sessionEvents[0].sessionId === 'string' && sessionEvents[0].sessionId.length > 0, 'opening_session_event_invalid')
  const finals = findEvents(stdout.parsed, 'final')
  need(finals.length <= 1, 'multiple_final_events')
  const finalEvent = finals.length === 1 ? finals[0] : null
  const openingSessionId = sessionEvents[0].sessionId
  const finalSession = finalEvent && Object.hasOwn(finalEvent, 'sessionId') ? { present: true, value: finalEvent.sessionId } : { present: false, value: null }
  if (active) {
    need(!channelLimited && channelEnded, 'channel_capture_incomplete')
    const hellos = channelFrames.filter((f) => f && f.v === 1 && f.kind === 'hello')
    const loadeds = channelFrames.filter((f) => f && f.v === 1 && f.kind === 'loaded')
    const observations = channelFrames.filter((f) => f && f.v === 1 && f.kind === 'observation')
    need(hellos.length === 1 && loadeds.length === 1 && observations.length === 1, 'loader_frame_cardinality', 'hello=' + hellos.length + ',loaded=' + loadeds.length + ',observation=' + observations.length)
    need(hellos[0].pid === ctx.pid && hellos[0].ppid === process.pid, 'loader_hello_process_mismatch')
    need(loadeds[0].pid === ctx.pid && observations[0].observation && observations[0].observation.pid === ctx.pid, 'loader_frame_pid_mismatch')
    need(hellos[0].configSha256 === sha256(loaderCfgBytes), 'loader_config_sha_mismatch')
    need(loadeds[0].url === pathToFileURL(plan.install.runtimePath).href, 'loader_loaded_url_mismatch')
    need(loadeds[0].originalSha256 === plan.install.runtimeSha256, 'loader_loaded_original_sha_mismatch')
    need(loadeds[0].anchorCounts && loadeds[0].anchorCounts.identity === 1 && loadeds[0].anchorCounts.fetch === 1 && loadeds[0].anchorCounts.translate === 1, 'loader_anchor_counts_mismatch')
    const tel = observations[0].telemetry || {}
    need(tel.loadedCount === 1 && tel.hookHits && tel.hookHits.identity === 1 && tel.hookHits.fetch === 1 && tel.hookHits.translate === 1, 'loader_hook_hits_mismatch')
    need(tel.configSha256 === sha256(loaderCfgBytes) && tel.originalSha256 === plan.install.runtimeSha256, 'loader_observation_telemetry_mismatch')
    need(tel.protocolViolation === null && tel.channelError === null, 'loader_reported_protocol_or_channel_error')
  } else {
    need(channelFrames.length === 0 && channelBuf.length === 0, 'off_loader_was_active')
  }
  need(ctx.request.toolsPresent === false || ctx.request.toolsCount === 0, 'tools_offered')
  if (signalState && signalState.admissionClosed) throw new LiveStop('parent_signal_interrupted', caseId)
  const finalKind = finalReasonKind(finalEvent)
  // The object written to stub-sse-log.json travels with the packet; the judge
  // must use this finalized value, never the raw ctx.responseLog (which still owns sentChunks).
  return { caseId, seq, outDir, ctx, processMeta, stdout, stdoutBuf, stderrBuf, rawSse: responseRaw, responseLog, openingSessionId, finalEvent, finalKind, finalSession, active, loaderCfg, loaderCfgBytes, channelFrames, modelExpected: model, exitCode: closeResult.code, signal: closeResult.signal }
}


function snapshotSink(dir) {
  let names = []
  try { names = fs.readdirSync(dir, { withFileTypes: true }).map((d) => d.name).sort() } catch (e) { if (e && e.code === 'ENOENT') return { exists: false, listing: [], bytes: null, meta: { exists: false, listing: [] } } ; throw e }
  const listing = []; let fileBytes = null
  for (const name of names) {
    const p = path.join(dir, name); const st = fs.lstatSync(p); const entry = { name, type: st.isFile() ? 'file' : st.isDirectory() ? 'dir' : st.isSymbolicLink() ? 'link' : 'other', mode: st.mode & 0o7777, uid: st.uid, nlink: st.nlink, bytes: st.size, dev: st.dev, ino: st.ino }
    if (st.isFile()) { const b = fs.readFileSync(p); entry.sha256 = sha256(b); if (name === 'completion-evidence.jsonl') fileBytes = b }
    listing.push(entry)
  }
  return { exists: true, listing, bytes: fileBytes, meta: { exists: true, listing } }
}
function gateCountsDelta(before, after) { return { evaluations: after.evaluations - before.evaluations, sinkCalls: after.sinkCalls - before.sinkCalls, sinkReturns: after.sinkReturns - before.sinkReturns, sinkFailures: after.sinkFailures - before.sinkFailures } }
// Producer contract: A and B share one admission gate (in that fixed order);
// every other active case gets a newly constructed gate, including SINK. OFF has none.
// Return fresh objects so callers can compare exact archived counts without reusing claims.
export function expectedArchivedGateLifecycle(caseId) {
  if (caseId === 'OFF') return null
  const zero = () => ({ evaluations: 0, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 })
  const sharedDelta = () => ({ evaluations: 1, sinkCalls: 1, sinkReturns: 1, sinkFailures: 0 })
  if (caseId === 'A') {
    const after = sharedDelta(); return { gateId: 'shared:A-B', counts: sharedDelta(), countsBefore: zero(), countsAfter: { ...after }, receiptCounts: { ...after } }
  }
  if (caseId === 'B') {
    const beforeA = sharedDelta()
    const after = { evaluations: beforeA.evaluations + 1, sinkCalls: beforeA.sinkCalls + 1, sinkReturns: beforeA.sinkReturns + 1, sinkFailures: beforeA.sinkFailures + 0 }
    return { gateId: 'shared:A-B', counts: sharedDelta(), countsBefore: beforeA, countsAfter: after, receiptCounts: { ...after } }
  }
  if (!['BAD', 'EOF', 'CUT', 'SID', 'MODEL', 'WATCH', 'SINK'].includes(caseId)) throw new Error('unknown archived gate case: ' + String(caseId))
  const delta = caseId === 'SINK' ? { evaluations: 1, sinkCalls: 1, sinkReturns: 0, sinkFailures: 1 } : { evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }
  const before = zero()
  return { gateId: 'fresh:' + caseId, counts: { ...delta }, countsBefore: before, countsAfter: { ...delta }, receiptCounts: caseId === 'SINK' ? null : { ...delta } }
}
function stdoutView(parsed) {
  const types = parsed.map((e) => e && (e.type === 'status' ? 'status:' + String(e.phase) : String(e.type)))
  return types
}

function countBufferLines(buf) { if (buf.length === 0) return 0; let n = 0; for (let i = 0; i < buf.length; i += 1) if (buf[i] === 10) n += 1; return buf[buf.length - 1] === 10 ? n : n + 1 }
const FINAL_EVIDENCE_RECORD_KEYS = ['requestModel', 'nativeSessionDigest', 'completionStatus']
function isFinalCompletionRecord(record) {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return false
  if (JSON.stringify(Object.keys(record)) !== JSON.stringify(FINAL_EVIDENCE_RECORD_KEYS)) return false
  return typeof record.requestModel === 'string' && record.requestModel === 'deepseek-v4-flash' &&
    typeof record.nativeSessionDigest === 'string' && /^[0-9a-f]{64}$/.test(record.nativeSessionDigest) &&
    typeof record.completionStatus === 'string' && record.completionStatus === 'validated-stream-terminal'
}
// Independent raw readback: only the two LF-terminated canonical records, parsed from bytes.
export function parseFinalCompletionEvidence(sinkBytes) {
  need(Buffer.isBuffer(sinkBytes) && countBufferLines(sinkBytes) === 2 && sinkBytes.length > 0 && sinkBytes[sinkBytes.length - 1] === 10, 'final_shared_sink_not_exactly_two_lines')
  const linesBytes = []; let start = 0
  for (let i = 0; i < sinkBytes.length; i += 1) if (sinkBytes[i] === 10) { linesBytes.push(sinkBytes.subarray(start, i + 1)); start = i + 1 }
  need(linesBytes.length === 2 && start === sinkBytes.length, 'final_shared_sink_not_exactly_two_lines')
  const lines = []; const records = []
  for (const lineBytes of linesBytes) {
    let record
    try { record = JSON.parse(lineBytes.subarray(0, lineBytes.length - 1).toString('utf8')) } catch { throw new LiveStop('final_shared_sink_record_shape_invalid') }
    need(isFinalCompletionRecord(record), 'final_shared_sink_record_shape_invalid')
    need(lineBytes.equals(canonicalEvidenceLine(record)), 'final_shared_sink_lines_not_canonical')
    lines.push(lineBytes.subarray(0, lineBytes.length - 1).toString('utf8')); records.push(record)
  }
  return { bytes: sinkBytes, lines, linesBytes, records }
}
// Compare the returned record objects to independent file bytes before deriving any digest facts.
export function validateFinalSinkRecords(finalSinkBytes, returnedRecords, openingSessionIds) {
  need(Buffer.isBuffer(finalSinkBytes), 'final_shared_sink_not_exactly_two_lines')
  need(Array.isArray(returnedRecords) && returnedRecords.length === 2 && returnedRecords.every(isFinalCompletionRecord), 'completion_evidence_record_shape_invalid')
  need(countBufferLines(finalSinkBytes) === 2 && finalSinkBytes.length > 0 && finalSinkBytes[finalSinkBytes.length - 1] === 10, 'final_shared_sink_not_exactly_two_lines')
  const expectedBytes = Buffer.concat(returnedRecords.map((record) => canonicalEvidenceLine(record)))
  need(expectedBytes.equals(finalSinkBytes), 'final_shared_sink_lines_do_not_match_returned_records')
  const parsed = parseFinalCompletionEvidence(finalSinkBytes)
  need(JSON.stringify(parsed.records) === JSON.stringify(returnedRecords), 'final_shared_sink_lines_do_not_match_returned_records')
  need(Array.isArray(openingSessionIds) && openingSessionIds.length === 2 && openingSessionIds.every((id) => typeof id === 'string' && id.length > 0), 'completion_evidence_openings_invalid')
  need(parsed.records[0].nativeSessionDigest !== parsed.records[1].nativeSessionDigest, 'positive_session_digests_not_distinct')
  need(parsed.records.every((record, index) => record.nativeSessionDigest === deriveNativeSessionDigest(openingSessionIds[index])), 'final_shared_sink_digests_do_not_recompute')
  return parsed
}
// Verify the cross-case before/after chain without carrying state from an unchecked assignment.
export function validateSharedSinkChain(summaries, expectedUid = typeof process.getuid === 'function' ? process.getuid() : null) {
  need(Array.isArray(summaries) && summaries.length === CASE_ORDER.length, 'verify_shared_sink_chain_shape')
  let previousAfter = { exists: true, listing: [] }
  let originalDev = null; let originalIno = null
  const validateEntry = (entry, expectedBytes, index) => {
    need(entry && Object.getPrototypeOf(entry) === Object.prototype && JSON.stringify(Object.keys(entry).sort()) === JSON.stringify(['bytes', 'dev', 'ino', 'mode', 'name', 'nlink', 'sha256', 'type', 'uid']), 'verify_shared_sink_entry_shape', index)
    need(entry.name === 'completion-evidence.jsonl' && entry.type === 'file' && entry.mode === 0o600 && entry.nlink === 1 && entry.uid === expectedUid && Number.isSafeInteger(entry.bytes) && entry.bytes === expectedBytes && /^[0-9a-f]{64}$/.test(entry.sha256) && Number.isSafeInteger(entry.dev) && entry.dev >= 0 && Number.isSafeInteger(entry.ino) && entry.ino > 0, 'verify_shared_sink_file_identity', index)
    if (originalDev === null) { originalDev = entry.dev; originalIno = entry.ino }
    need(entry.dev === originalDev && entry.ino === originalIno, 'verify_shared_sink_inode_changed', index)
  }
  for (let i = 0; i < CASE_ORDER.length; i += 1) {
    const id = CASE_ORDER[i]; const summary = summaries[i]
    const shape = (snap) => snap && Object.getPrototypeOf(snap) === Object.prototype && JSON.stringify(Object.keys(snap).sort()) === JSON.stringify(['exists', 'listing']) && snap.exists === true && Array.isArray(snap.listing) && snap.listing.every((x) => x && typeof x === 'object' && !Array.isArray(x))
    need(summary && summary.caseId === id && summary.sequence === i + 1 && shape(summary.sharedSinkBefore) && shape(summary.sharedSinkAfter), 'verify_shared_sink_chain_shape')
    if (i === 0) need(summary.sharedSinkBefore.listing.length === 0 && summary.sharedSinkAfter.listing.length === 0, 'verify_initial_shared_sink_not_empty')
    else need(JSON.stringify(summary.sharedSinkBefore) === JSON.stringify(previousAfter), 'verify_shared_sink_chain_broken', id)
    const expectedBefore = i <= 1 ? 0 : 1
    const expectedAfter = i === 0 ? 0 : 1
    need(summary.sharedSinkBefore.listing.length === expectedBefore && summary.sharedSinkAfter.listing.length === expectedAfter, 'verify_shared_sink_cardinality_by_case', id)
    if (id !== 'A' && id !== 'B') need(JSON.stringify(summary.sharedSinkBefore) === JSON.stringify(summary.sharedSinkAfter), 'verify_nonpositive_changed_shared_sink', id)
    if (expectedBefore === 1) validateEntry(summary.sharedSinkBefore.listing[0], i <= 2 ? 173 : 346, i)
    if (expectedAfter === 1) validateEntry(summary.sharedSinkAfter.listing[0], i === 1 ? 173 : 346, i)
    previousAfter = summary.sharedSinkAfter
  }
  return true
}
export function expectedCasePreReasons(id) {
  if (id === 'A' || id === 'B' || id === 'SINK') return []
  if (id === 'SID') return ['request_identity_session_mismatch']
  if (id === 'MODEL') return ['request_prefix_mismatch', 'model_mismatch']
  if (id === 'WATCH') return ['watcher_error', 'candidate_count_not_one']
  if (id === 'BAD') return ['options_finish_session_mismatch', 'iterator_threw', 'aborted_or_unknown_at_finish', 'finish_not_pulled', 'finish_count_not_one', 'candidate_count_not_one', 'sse_malformed', 'stream_error_present']
  if (id === 'EOF' || id === 'CUT') return ['options_finish_session_mismatch', 'iterator_threw', 'aborted_or_unknown_at_finish', 'finish_not_pulled', 'finish_count_not_one', 'candidate_count_not_one', 'sse_eof_before_stop', 'stream_error_present']
  throw new Error('unknown active case id: ' + String(id))
}

function buildRawArchiveAllowlistSets(plan) {
  const preCleanupRoot = ['live-plan.json', 'plan-sha256.txt', 'window-start.json', 'completion-evidence.jsonl', 'sandbox-policy.sb']
  const postCleanupRoot = ['window.json', 'cleanup.json', 'snapshots/pre.json', 'snapshots/post.json', 'watchdog-final.json', 'watchdog.log.jsonl', 'watchdog-arm.json', 'os-readback-listener.json', 'os-readback-post.json']
  const mandatoryPreCleanup = new Set(preCleanupRoot)
  const common = ['case-summary.json', 'env-whitelist.json', 'loader-frames.json', 'overlay.yaml', 'process.json', 'request-meta.json', 'request.raw', 'stderr.raw', 'stdout-lines.json', 'stdout.raw', 'stub-sse-log.json', 'stub-sse.raw']
  for (let i = 0; i < CASE_ORDER.length; i += 1) {
    const id = CASE_ORDER[i]; const prefix = 'cases/' + String(i + 1).padStart(2, '0') + '-' + id + '/'
    for (const name of common) mandatoryPreCleanup.add(prefix + name)
    if (id !== 'OFF') {
      mandatoryPreCleanup.add(prefix + 'loader-config.json')
      mandatoryPreCleanup.add(prefix + 'loader-frames.raw')
    }
    if (id === 'A' || id === 'B') mandatoryPreCleanup.add(prefix + 'sink-after.raw')
  }
  need(plan && Array.isArray(plan.offlineLogs), 'verify_archive_member_allowlist_plan_invalid')
  const offlineNames = new Set()
  for (const item of plan.offlineLogs) {
    need(item && typeof item.name === 'string' && isSafeRelName(item.name) && item.name.startsWith('offline/') && !offlineNames.has(item.name), 'verify_archive_member_allowlist_plan_invalid')
    offlineNames.add(item.name)
  }
  // W20-R2 P2-1: strictly separate the stage-specific pre-cleanup allowlist from the final
  // sealed raw-archive allowlist so postCleanupRoot files cannot appear before work cleanup.
  const preCleanupAllowed = new Set([...mandatoryPreCleanup, ...offlineNames])
  const finalAllowed = new Set([...preCleanupAllowed, ...postCleanupRoot])
  return { allowed: finalAllowed, preCleanupAllowed, mandatoryPreCleanup }
}
// The raw archive has a closed member set: collected per-case files, fixed root documents and the plan's frozen offline logs.
export function validateRawArchiveMemberAllowlist(entryPaths, plan) {
  need(Array.isArray(entryPaths) && entryPaths.every((p) => typeof p === 'string'), 'verify_archive_member_allowlist_shape')
  const { allowed } = buildRawArchiveAllowlistSets(plan)
  const actual = new Set(entryPaths)
  need(actual.size === entryPaths.length, 'verify_archive_member_unexpected', 'duplicate')
  for (const p of entryPaths) need(allowed.has(p), 'verify_archive_member_unexpected', p)
  for (const p of allowed) need(actual.has(p), 'verify_archive_member_missing', p)
  need(actual.size === allowed.size, 'verify_archive_member_allowlist_shape')
  return true
}
// W20-R2 P2-1: stage-specific closed allowlist for restricted pre-cleanup checkpoint archives.
// Only preCleanupRoot + fixed case raw members + plan-declared safe offline/* are allowed
// before cleanup; postCleanupRoot members (cleanup.json, window.json, snapshots/*, watchdog-*,
// os-readback-*) and any undeclared/work/cache members are rejected.
export function validatePreCleanupCheckpointMemberAllowlist(entryPaths, plan) {
  need(Array.isArray(entryPaths) && entryPaths.every((p) => typeof p === 'string'), 'restricted_checkpoint_member_allowlist_shape')
  const { preCleanupAllowed, mandatoryPreCleanup } = buildRawArchiveAllowlistSets(plan)
  const stripped = new Set()
  for (const p of entryPaths) {
    need(p.startsWith('evidence-src/') && !p.startsWith('evidence-src/pre-cleanup-') && !p.startsWith('evidence-src/restricted-precleanup/'), 'restricted_checkpoint_unexpected_member', p)
    const rel = p.slice('evidence-src/'.length)
    need(!stripped.has(rel), 'verify_archive_member_unexpected', p)
    need(preCleanupAllowed.has(rel), 'verify_archive_member_unexpected', rel)
    stripped.add(rel)
  }
  for (const req of mandatoryPreCleanup) need(stripped.has(req), 'verify_archive_member_missing', req)
  return true
}
function collectArtifactRanges(packet) {
  const seq = String(packet.seq).padStart(2, '0') + '-' + packet.caseId
  const names = ['request.raw', 'request-meta.json', 'stub-sse.raw', 'stub-sse-log.json', 'stdout.raw', 'stderr.raw', 'process.json', 'overlay.yaml', 'loader-config.json', 'loader-frames.raw', 'sink-after.raw']
  const out = []
  for (const name of names) {
    const file = path.join(packet.outDir, name)
    if (!fs.existsSync(file)) continue
    const buf = fs.readFileSync(file); const lines = countBufferLines(buf)
    out.push({ path: 'cases/' + seq + '/' + name, bytes: buf.length, byteStart: 0, byteEndExclusive: buf.length, lineStart: lines > 0 ? 1 : 0, lineEnd: lines, sha256: sha256(buf) })
  }
  return out
}

export async function judgeCase(packet, args) {
  const { plan, runDir, stub, fixtures, gates, sharedGate, sharedDir, negDirs, offReference = null, priorOpeningSessions = null } = args
  const id = packet.caseId; const outDir = packet.outDir; const ctx = packet.ctx
  const responseLog = packet.responseLog
  need(responseLog !== null && typeof responseLog === 'object' && !Array.isArray(responseLog), 'judge_response_log_missing', id)
  need(!Object.hasOwn(responseLog, 'sentChunks') && typeof responseLog.sentBytes === 'number' && typeof responseLog.sentSha256 === 'string' && typeof responseLog.consumedView === 'string', 'judge_response_log_not_finalized', id)
  const before = snapshotSink(sharedDir)
  let gate = null; let pre = null; let receipt = null; let sinkError = null; let sinkExpected = false
  let countsBefore = null; let countsAfter = null
  let expectedOutcome = ''
  if (id === 'OFF') expectedOutcome = 'native_reference_without_observer'
  else if (id === 'A' || id === 'B') expectedOutcome = 'qualified_candidate_persisted_once'
  else if (id === 'SINK') expectedOutcome = 'qualified_candidate_original_sink_throws_before_write'
  else if (id === 'SID' || id === 'MODEL') expectedOutcome = 'native_stream_complete_but_observer_rejects'
  else if (id === 'WATCH') expectedOutcome = 'native_stream_complete_observer_throws_candidate_suppressed'
  else expectedOutcome = 'native_stream_failure_no_finish'
  let activeSummary = null
  const nativeNormal = packet.exitCode === 0 && packet.finalKind === 'completed' && Boolean(packet.finalEvent) && packet.finalEvent.text === packet.ctx.fixture.text
  if (id === 'OFF') {
    need(packet.active === false, 'off_was_active')
    need(packet.exitCode === 0 && packet.finalKind === 'completed' && Boolean(packet.finalEvent) && packet.finalEvent.text === fixtures.OFF.text, 'off_reference_not_normal')
    need(packet.rawSse.equals(fixtures.OFF.full), 'off_stub_sse_not_full_planned')
    need(packet.stdout && Array.isArray(packet.stdout.errors) && packet.stdout.errors.length === 0 && findEvents(packet.stdout.parsed, 'session').length === 1 && findEvents(packet.stdout.parsed, 'final').length === 1, 'off_stdout_events_invalid')
  } else {
    const observationFrame = Array.isArray(packet.channelFrames) ? packet.channelFrames.find((f) => f && f.kind === 'observation') : null
    need(Boolean(observationFrame && observationFrame.observation), 'judge_pregate_observation_missing', id)
    const observation = observationFrame.observation
    const input = { expected: { windowId: plan.windowId, caseId: id, pid: ctx.pid, url: stub.expectedUrl, method: 'POST' }, observation, openingSessionId: packet.openingSessionId, finalSession: packet.finalSession, stub: { body: ctx.request.body, headerSessionValues: ctx.request.headerSessionValues }, rawSse: packet.rawSse }
    pre = evaluateNativeAttempt(input)
    // W20 F04: EVERY native, protocol, final, session-uniqueness, OFF-differential and
    // per-case precondition MUST pass BEFORE any gate evaluation, directory rename or sink call.
    need(packet.rawSse.equals(fixtures[id].full) && responseLog.sentBytes === packet.rawSse.length && responseLog.sentSha256 === sha256(packet.rawSse) && responseLog.consumedView === packet.rawSse.toString('utf8') && packet.finalKind === finalReasonKind(packet.finalEvent), 'judge_pregate_stream_binding', id)
    need(!Array.isArray(ctx.protocolViolations) || ctx.protocolViolations.length === 0, 'judge_pregate_protocol_violations', id)
    need(ctx.requestSeen === 1 && ctx.request && (ctx.request.toolsPresent === false || ctx.request.toolsCount === 0), 'judge_pregate_request_cardinality_or_tools', id)
    need(packet.stdout && Array.isArray(packet.stdout.errors) && packet.stdout.errors.length === 0 && Array.isArray(packet.stdout.parsed), 'judge_pregate_stdout_invalid', id)
    need(findEvents(packet.stdout.parsed, 'session').length === 1 && findEvents(packet.stdout.parsed, 'final').length === 1 && Boolean(packet.finalEvent), 'judge_pregate_final_missing', id)
    need(packet.finalSession && packet.finalSession.present === true, 'judge_pregate_final_session_missing', id)
    if (priorOpeningSessions && typeof priorOpeningSessions.has === 'function') {
      need(!priorOpeningSessions.has(packet.openingSessionId), 'judge_pregate_duplicate_session', id)
    }
    const normalCase = id === 'A' || id === 'B' || id === 'SID' || id === 'MODEL' || id === 'WATCH' || id === 'SINK'
    if (normalCase) {
      need(nativeNormal && stdoutView(packet.stdout.parsed).includes('text'), 'judge_pregate_native_stream_normal', id)
    } else {
      need(packet.exitCode !== 0, 'judge_pregate_negative_exit', id)
      need(packet.finalKind !== 'completed', 'judge_pregate_negative_completed', id)
      const expectedNativeCode = id === 'BAD' ? 'MALFORMED_RESPONSE' : id === 'EOF' ? 'STREAM_CLOSED' : 'TRANSPORT'
      need(packet.finalEvent.reason && packet.finalEvent.reason.kind === 'error' && packet.finalEvent.reason.error && packet.finalEvent.reason.error.code === expectedNativeCode, 'judge_pregate_negative_native_error_code', id)
    }
    if (offReference) {
      const pairIds = [offReference.openingSessionId, packet.openingSessionId]
      const rawSseEqualOff = packet.rawSse.equals(offReference.rawSse)
      const normCase = JSON.stringify(normalizedDynamic(packet.stdout.parsed, pairIds, runDir, id))
      const normOff = JSON.stringify(normalizedDynamic(offReference.stdout.parsed, pairIds, runDir, 'OFF'))
      const normalizedStdoutEqualOff = normCase === normOff
      if (normalCase) {
        need(rawSseEqualOff && normalizedStdoutEqualOff && packet.exitCode === offReference.exitCode && packet.finalKind === offReference.finalKind && packet.finalEvent.text === offReference.finalEvent.text, 'judge_pregate_off_differential_mismatch', id)
      } else {
        need(!rawSseEqualOff && !normalizedStdoutEqualOff, 'judge_pregate_negative_off_differential_equal', id)
      }
    }
    if (id === 'BAD') {
      need(pre.sse.classification === 'malformed' && observation.finishCount === 0 && observation.finishPulled === false && observation.candidateCount === 0 && observation.streamErrorCode === 'MALFORMED_RESPONSE' && observation.iteratorThrew === true, 'judge_pregate_bad_facts', id)
    } else if (id === 'EOF') {
      need(pre.sse.classification === 'eof_before_stop' && observation.streamErrorCode === 'STREAM_CLOSED' && observation.finishCount === 0 && observation.finishPulled === false && observation.candidateCount === 0 && observation.iteratorThrew === true, 'judge_pregate_eof_facts', id)
    } else if (id === 'CUT') {
      need(observation.finishCount === 0 && observation.finishPulled === false && observation.candidateCount === 0 && observation.iteratorThrew === true && typeof observation.streamErrorCode === 'string' && observation.streamErrorCode.length > 0 && observation.streamErrorCode !== 'STREAM_CLOSED' && observation.streamErrorCode === 'TypeError' && Array.isArray(observation.observedTrajectory) && observation.observedTrajectory.length > 0 && Boolean(ctx.responseLog && ctx.responseLog.resetScheduled && ctx.responseLog.destroyedAt && ctx.responseLog.mode === 'cut'), 'judge_pregate_cut_facts', id)
    } else if (id === 'SID') {
      need(observation.sidObservation && observation.sidObservation.active === true && observation.sidObservation.original === packet.openingSessionId && observation.sidObservation.original !== observation.sidObservation.injected && observation.requestIdentitySessionId === observation.sidObservation.injected && pre.reasons.includes('request_identity_session_mismatch') && observation.candidateCount === 1 && observation.finishCount === 1 && observation.finishPulled === true && observation.iteratorDone === true && pre.session === packet.openingSessionId, 'judge_pregate_sid_facts', id)
    } else if (id === 'MODEL') {
      need(ctx.request && ctx.request.model === 'deepseek-flash' && pre.body.model === 'deepseek-flash' && pre.reasons.includes('model_mismatch') && observation.candidateCount === 1 && observation.finishCount === 1 && observation.finishPulled === true && observation.iteratorDone === true && observation.iteratorThrew === false, 'judge_pregate_model_facts', id)
    } else if (id === 'WATCH') {
      need(observation.watcherError === 'PF_C2_WATCH_CONTROLLED' && observation.finishPulled === true && observation.finishCount === 1 && observation.candidateCount === 0 && observation.iteratorDone === true && observation.iteratorThrew === false && pre.reasons.includes('watcher_error'), 'judge_pregate_watch_facts', id)
    } else if (id === 'SINK') {
      need(observation.candidateCount === 1 && observation.finishCount === 1 && observation.finishPulled === true && observation.iteratorDone === true, 'judge_pregate_sink_facts', id)
    }
    const shouldAdmit = id === 'A' || id === 'B' || id === 'SINK'
    need(pre.admitted === shouldAdmit, 'unexpected_pure_verdict', id + ':' + pre.reasons.join(','))
    need(JSON.stringify(pre.reasons) === JSON.stringify(expectedCasePreReasons(id)), 'judge_pregate_unexpected_reasons', id + ':' + pre.reasons.join(','))
    if (id === 'A' || id === 'B') {
      gate = sharedGate
      countsBefore = gate.counts()
      receipt = gate.admit(input)
      countsAfter = gate.counts()
      need(receipt.admitted === true && receipt.sinkCalled === true && receipt.sinkReturned === true, 'positive_gate_not_admitted', receipt.reasons.join(','))
      need(receipt.record !== null && receipt.record.nativeSessionDigest === deriveNativeSessionDigest(packet.openingSessionId), 'positive_record_wrong')
    } else if (id === 'SINK') {
      gate = gates.SINK; sinkExpected = true
      const parked = path.join(runDir, 'sinks', 'SINK-parked')
      need(!fs.existsSync(parked), 'sink_parked_already_exists')
      const beforeRename = snapshotSink(negDirs.SINK); need(beforeRename.exists && beforeRename.listing.length === 0, 'sink_dir_not_empty_before_rename')
      fs.renameSync(negDirs.SINK, parked)
      countsBefore = gate.counts()
      try { receipt = gate.admit(input) } catch (e) { sinkError = { name: e && e.name ? e.name : 'Error', message: e && e.message ? e.message : String(e), code: e && e.code ? e.code : null } }
      countsAfter = gate.counts()
      need(sinkError !== null, 'sink_expected_failure_missing')
      need(!fs.existsSync(negDirs.SINK), 'sink_original_reappeared')
      const parkedSnap = snapshotSink(parked); need(parkedSnap.exists && parkedSnap.listing.length === 0, 'sink_parked_residue')
      need(JSON.stringify(gate.counts()) === JSON.stringify({ evaluations: 1, sinkCalls: 1, sinkReturns: 0, sinkFailures: 1 }), 'sink_gate_counts_unexpected')
      // The gate returned no receipt because the real sink threw. Keep receipt=null; pre evaluation stays separate.
    } else {
      gate = gates[id]
      countsBefore = gate.counts()
      receipt = gate.admit(input)
      countsAfter = gate.counts()
      need(receipt.admitted === false && receipt.sinkCalled === false && receipt.sinkReturned === false, 'negative_gate_called_sink', receipt.reasons.join(','))
      need(JSON.stringify(gate.counts()) === JSON.stringify({ evaluations: 1, sinkCalls: 0, sinkReturns: 0, sinkFailures: 0 }), 'negative_gate_counts_unexpected')
      const negSnap = snapshotSink(negDirs[id]); need(negSnap.exists && negSnap.listing.length === 0, 'negative_sink_dir_not_empty')
    }
    if (id === 'A' || id === 'B') {
      const currentBytes = fs.existsSync(path.join(sharedDir, 'completion-evidence.jsonl')) ? fs.readFileSync(path.join(sharedDir, 'completion-evidence.jsonl')) : Buffer.alloc(0)
      const line = canonicalEvidenceLine(receipt.record)
      const expectedAfter = Buffer.concat([before.bytes || Buffer.alloc(0), line])
      need(currentBytes.equals(expectedAfter), 'shared_sink_append_bytes_mismatch')
      writeRaw(path.join(outDir, 'sink-after.raw'), currentBytes)
    }
    if (id === 'SINK') {
      need(sinkExpected && sinkError && gate.counts().sinkFailures === 1 && gate.counts().sinkReturns === 0, 'sink_failure_not_once')
    }
    const gateCounts = countsBefore && countsAfter ? gateCountsDelta(countsBefore, countsAfter) : null
    activeSummary = {
      observation, preReasons: pre.reasons, preAdmitted: pre.admitted, preSession: pre.session, preDigest: pre.digest, preRecord: pre.record || null,
      body: pre.body, sse: pre.sse, gateCounts, gateCountsCumulative: countsAfter,
      receipt: receipt ? { admitted: receipt.admitted, reasons: receipt.reasons, sinkCalled: receipt.sinkCalled, sinkReturned: receipt.sinkReturned, digest: receipt.digest, counts: receipt.counts } : null,
      sinkError, loadedFrame: packet.channelFrames.find((f) => f.kind === 'loaded'), telemetry: observationFrame.telemetry,
    }
  }
  const after = snapshotSink(sharedDir)
  if (id === 'A' || id === 'B') need(after.exists && after.bytes && after.bytes.length === (before.bytes ? before.bytes.length : 0) + 173, 'shared_sink_length_not_incremented')
  else need(JSON.stringify(before.meta) === JSON.stringify(after.meta) && (before.bytes || Buffer.alloc(0)).equals(after.bytes || Buffer.alloc(0)), 'shared_sink_changed_on_nonpositive')
  const finalText = packet.finalEvent && typeof packet.finalEvent.text === 'string' ? packet.finalEvent.text : null
  const summary = {
    schemaVersion: 1, windowId: plan.windowId, sequence: packet.seq, caseId: id, pid: packet.ctx.pid, pgid: packet.ctx.pid,
    requestCount: stub.state.active ? null : ctx.requestSeen, expectedRequestCount: 1, expectedNewLines: EXPECTED_DELTAS[packet.seq - 1], observedNewLines: countBufferLines(after.bytes || Buffer.alloc(0)) - countBufferLines(before.bytes || Buffer.alloc(0)), expectedOutcome, observedOutcome: id === 'OFF' ? 'native_reference_completed_without_observer' : id === 'A' || id === 'B' ? 'post_finish_gate_admitted_and_shared_sink_appended_once' : id === 'SINK' ? 'original_sink_threw_before_write_and_gate_reported_failure' : id === 'SID' || id === 'MODEL' ? 'native_stream_completed_primary_gate_rejected' : id === 'WATCH' ? 'native_stream_completed_watcher_error_suppressed_candidate' : 'native_stream_failed_without_finish_or_candidate', contractExpected: plan.cases[packet.seq - 1],
    native: { exitCode: packet.exitCode, signal: packet.signal, timedOut: packet.ctx.timedOut, finalReasonKind: packet.finalKind, finalText, streamNormal: nativeNormal, stdoutEvents: stdoutView(packet.stdout.parsed), stdoutSha256: packet.stdout.sha256, stderrBytes: packet.stderrBuf.length, stderrSha256: sha256(packet.stderrBuf) },
    identity: { openingSession: packet.openingSessionId, finalSessionPresent: packet.finalSession.present, finalSessionMatches: !packet.finalSession.present || packet.finalSession.value === packet.openingSessionId, sessionDigest: deriveNativeSessionDigest(packet.openingSessionId) },
    request: { method: ctx.request.method, url: ctx.request.url, peer: ctx.request.peer, bodyBytes: ctx.request.bodyBytes, bodySha256: ctx.request.bodySha256, model: ctx.request.model, stream: ctx.request.stream, toolsPresent: ctx.request.toolsPresent, toolsCount: ctx.request.toolsCount, rawHeadersWhitelisted: ctx.request.rawHeadersWhitelisted, headerSessionValues: ctx.request.headerSessionValues },
    response: responseLog,
    sharedSinkBefore: before.meta, sharedSinkAfter: after.meta,
    gate: activeSummary ? { counts: activeSummary.gateCounts, countsBefore, countsAfter, receipt: activeSummary.receipt } : null,
    active: activeSummary,
    files: {
      request: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/request.raw', requestMeta: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/request-meta.json',
      stubSse: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/stub-sse.raw', stubSseLog: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/stub-sse-log.json',
      loaderFrames: packet.active ? 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/loader-frames.raw' : null,
      stdout: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/stdout.raw', stderr: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/stderr.raw',
      process: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/process.json', overlay: 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/overlay.yaml',
      loaderConfig: packet.active ? 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/loader-config.json' : null,
      sinkAfter: (id === 'A' || id === 'B') ? 'cases/' + String(packet.seq).padStart(2, '0') + '-' + id + '/sink-after.raw' : null,
    },
  }
  summary.artifactRanges = collectArtifactRanges(packet)
  writeJson(path.join(outDir, 'case-summary.json'), summary)
  return { packet, summary, pre, receipt }
}




function elapsedWindowMs(startMono) { return Number(process.hrtime.bigint() - startMono) / 1e6 }
function safeErrorProjection(error) { return { name: error && error.name ? error.name : 'Error', code: error && error.code ? String(error.code) : null, message: error && error.message ? error.message : String(error), detail: error && error.detail ? String(error.detail) : null } }
// Shared with the offline finalize regression; the caller supplies captured fixtures and state, not a listener.
// F06: create an independent, verified pre-cleanup archive OUTSIDE the temporary
// work tree before that tree may be deleted. This is a recoverable checkpoint,
// not a substitute for cleanup.json or the final sealed archive.
export function createPreCleanupCheckpoint(args) {
  const { runDir, windowId, plan = null, planSha256 = null } = args || {}
  need(typeof runDir === 'string' && path.isAbsolute(runDir) && typeof windowId === 'string' && windowId.length > 0, 'pre_cleanup_checkpoint_args')
  const evidenceSrcDir = path.join(runDir, 'evidence-src')
  const restrictedDir = path.join(runDir, 'restricted-precleanup')
  const archivePath = path.join(restrictedDir, 'pre-cleanup-checkpoint.tar.gz')
  const verificationPath = path.join(restrictedDir, 'pre-cleanup-checkpoint-verification.json')
  const inventoryPath = path.join(restrictedDir, 'work-inventory.json')
  need(!fs.existsSync(restrictedDir), 'pre_cleanup_checkpoint_output_exists')
  fs.mkdirSync(restrictedDir, { mode: 0o700 })
  fs.chmodSync(restrictedDir, 0o700)
  need((fs.lstatSync(restrictedDir).mode & 0o777) === 0o700, 'pre_cleanup_checkpoint_restricted_mode')
  // W20-R1 F01: walk ONLY runDir/evidence-src directly (never work/, profiles, session stores
  // or native caches) without silently hiding unexpected evidence-src/ files, and validate the
  // full member set against the frozen live-plan.json closed allowlist BEFORE writing verified.
  const collectEvidenceSrcNames = () => {
    need(fs.existsSync(evidenceSrcDir) && fs.lstatSync(evidenceSrcDir).isDirectory() && !fs.lstatSync(evidenceSrcDir).isSymbolicLink(), 'pre_cleanup_checkpoint_evidence_missing')
    return walkRegularFiles(evidenceSrcDir)
      .map((rel) => 'evidence-src/' + rel)
      .sort()
  }
  let mismatchCount = 0
  try {
    const names = collectEvidenceSrcNames()
    need(names.length > 0, 'pre_cleanup_checkpoint_evidence_missing')
    const originals = new Map()
    for (const rel of names) { const bytes = fs.readFileSync(path.join(runDir, rel)); originals.set(rel, { bytes, sha256: sha256(bytes) }) }
    const planFile = originals.get('evidence-src/live-plan.json')
    need(Boolean(planFile), 'pre_cleanup_checkpoint_plan_missing')
    let frozenPlan
    try { frozenPlan = JSON.parse(planFile.bytes.toString('utf8')) } catch { throw new LiveStop('pre_cleanup_checkpoint_plan_invalid') }
    need(frozenPlan !== null && typeof frozenPlan === 'object' && !Array.isArray(frozenPlan), 'pre_cleanup_checkpoint_plan_invalid')
    need(frozenPlan.windowId === windowId, 'pre_cleanup_checkpoint_plan_window_mismatch')
    const planShaFile = originals.get('evidence-src/plan-sha256.txt')
    need(Boolean(planShaFile), 'verify_archive_member_missing', 'plan-sha256.txt')
    need(planShaFile.bytes.toString('utf8') === planFile.sha256 + '\n', 'pre_cleanup_checkpoint_plan_sha_mismatch')
    if (plan !== null && plan !== undefined) {
      need(JSON.stringify(frozenPlan) === JSON.stringify(plan), 'pre_cleanup_checkpoint_plan_mismatch')
    }
    if (planSha256 !== null && planSha256 !== undefined) {
      need(planFile.sha256 === planSha256, 'pre_cleanup_checkpoint_plan_sha_mismatch')
    }
    validatePreCleanupCheckpointMemberAllowlist(names, frozenPlan)
    const workInventory = []
    const inventoryRecord = { schemaVersion: 1, kind: 'pf-c2-pre-cleanup-work-inventory-v1', windowId, workInventory }
    fs.writeFileSync(inventoryPath, JSON.stringify(inventoryRecord, null, 2) + '\n', { flag: 'wx', mode: 0o600 }); fs.chmodSync(inventoryPath, 0o600)
    const workFileCount = names.filter((rel) => rel.startsWith('work/')).length
    const evidenceSrcFileCount = names.filter((rel) => rel.startsWith('evidence-src/')).length
    need(workFileCount === 0, 'pre_cleanup_checkpoint_work_excluded')
    const archiveBytes = makeCleanTarGz(names.map((name) => ({ name, bytes: originals.get(name).bytes })))
    fs.writeFileSync(archivePath, archiveBytes, { flag: 'wx', mode: 0o600 }); fs.chmodSync(archivePath, 0o600)
    const readback = fs.readFileSync(archivePath)
    mismatchCount += Number(!readback.equals(archiveBytes))
    const parsed = parseCleanArchive(readback)
    mismatchCount += Number(parsed.entries.length !== originals.size)
    for (let i = 0; i < parsed.entries.length; i += 1) {
      const entry = parsed.entries[i]; const original = originals.get(entry.path)
      if (entry.path !== names[i] || !original) { mismatchCount += 1; continue }
      if (entry.bytes !== original.bytes.length || entry.sha256 !== original.sha256) mismatchCount += 1
      const after = fs.readFileSync(path.join(runDir, entry.path))
      if (after.length !== original.bytes.length || sha256(after) !== original.sha256) mismatchCount += 1
    }
    const stableReadback = fs.readFileSync(archivePath)
    mismatchCount += Number(!stableReadback.equals(readback) || stableReadback.length !== archiveBytes.length || sha256(stableReadback) !== sha256(archiveBytes))
    need(mismatchCount === 0, 'pre_cleanup_checkpoint_readback_mismatch', String(mismatchCount))
    validatePreCleanupCheckpointMemberAllowlist(parsed.entries.map((e) => e.path), frozenPlan)
    const memberInventory = parsed.entries.map((e) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 }))
    const record = { schemaVersion: 1, kind: 'pf-c2-pre-cleanup-checkpoint-verification-v1', windowId, createdAt: nowIso(), status: 'verified', mismatchCount: 0, archivePath: 'pre-cleanup-checkpoint.tar.gz', verificationPath: 'pre-cleanup-checkpoint-verification.json', archiveBytes: readback.length, archiveSha256: sha256(readback), tarBytes: parsed.tarBytes, tarSha256: parsed.tarSha256, memberCount: parsed.entries.length, workFileCount: 0, evidenceSrcFileCount, memberInventory, includesCompleteCurrentWork: false, meaning: 'restricted out-of-band byte-verified checkpoint of safe evidence-src raw collection only; work trees, private profiles/session stores and third-party/native binary caches are excluded and never archived; internal consistency is not an external anchor; not cleanup completion or final seal' }
    const verificationText = JSON.stringify(record) + '\n'
    fs.writeFileSync(verificationPath, verificationText, { flag: 'wx', mode: 0o600 }); fs.chmodSync(verificationPath, 0o600)
    return { archivePath, verificationPath, archiveBytes: readback.length, archiveSha256: sha256(readback), tarBytes: parsed.tarBytes, tarSha256: parsed.tarSha256, memberCount: parsed.entries.length, workFileCount: 0, evidenceSrcFileCount, verificationSha256: sha256(Buffer.from(verificationText, 'utf8')), record }
  } catch (e) {
    if (!fs.existsSync(verificationPath)) {
      try { fs.writeFileSync(verificationPath, JSON.stringify({ schemaVersion: 1, kind: 'pf-c2-pre-cleanup-checkpoint-verification-v1', windowId, createdAt: nowIso(), status: 'failed', mismatchCount: Math.max(1, mismatchCount), archivePath: 'pre-cleanup-checkpoint.tar.gz', verificationPath: 'pre-cleanup-checkpoint-verification.json', errorCode: String((e && e.code) || 'pre_cleanup_checkpoint_failed'), workPreserved: true }) + '\n', { flag: 'wx', mode: 0o600 }); fs.chmodSync(verificationPath, 0o600) } catch {}
    }
    if (e instanceof LiveStop) throw e
    throw new LiveStop('pre_cleanup_checkpoint_failed', String((e && e.message) || e).slice(0, 300))
  }
}

// F06/H + W20-R1 P1 + W20-R2 P2-2: exact checkpoint→verify-bound-plan-and-pre-allowlist→delete-work
// ordering used by finalizeLiveWindow. Before rmSync, independently verify the written archive
// against the caller's frozen plan/planSha256 (or a pre-creator snapshot of evidence-src/live-plan.json
// for legacy callers omitting plan/planSha256) and the pre-cleanup-only closed allowlist.
export async function checkpointAndRemoveWorkAfterVerification({ runDir, windowId, plan = null, planSha256 = null, state, creator = createPreCleanupCheckpoint }) {
  need(typeof runDir === 'string' && path.isAbsolute(runDir) && typeof windowId === 'string' && windowId.length > 0, 'pre_cleanup_checkpoint_args')
  if (plan !== null && plan !== undefined) {
    need(typeof plan === 'object' && !Array.isArray(plan), 'pre_cleanup_checkpoint_plan_invalid')
    need(plan.windowId === windowId, 'pre_cleanup_checkpoint_plan_window_mismatch')
  }
  if (planSha256 !== null && planSha256 !== undefined) {
    need(typeof planSha256 === 'string' && /^[0-9a-f]{64}$/.test(planSha256), 'pre_cleanup_checkpoint_plan_sha_mismatch')
  }
  let boundPlan = plan !== undefined ? plan : null
  let boundPlanSha256 = planSha256 !== undefined ? planSha256 : null
  if (boundPlan === null && boundPlanSha256 === null) {
    // Legacy compatibility: snapshot pre-existing on-disk live-plan.json before calling an injected
    // creator so even without explicit plan/planSha256 args, creator cannot silently swap the plan.
    const diskPlanPath = path.join(runDir, 'evidence-src', 'live-plan.json')
    if (fs.existsSync(diskPlanPath) && fs.lstatSync(diskPlanPath).isFile() && !fs.lstatSync(diskPlanPath).isSymbolicLink()) {
      const preBytes = fs.readFileSync(diskPlanPath)
      try {
        const preParsed = JSON.parse(preBytes.toString('utf8'))
        if (preParsed && typeof preParsed === 'object' && !Array.isArray(preParsed)) {
          boundPlan = preParsed
          boundPlanSha256 = sha256(preBytes)
        }
      } catch {}
    }
  }
  const checkpoint = await creator({ runDir, windowId, plan, planSha256 })
  need(checkpoint && checkpoint.record && checkpoint.record.status === 'verified' && checkpoint.record.mismatchCount === 0 && checkpoint.record.windowId === windowId, 'pre_cleanup_checkpoint_not_verified')
  const verified = await verifyRestrictedPreCleanupCheckpoint({ runDir, evidenceDir: null, windowId, expectedPlan: boundPlan, expectedPlanSha256: boundPlanSha256 })
  need(checkpoint.archiveSha256 === verified.archiveSha256 && checkpoint.archiveBytes === verified.archiveBytes && checkpoint.memberCount === verified.memberCount && checkpoint.verificationSha256 === verified.verificationSha256, 'pre_cleanup_checkpoint_return_mismatch')
  // Independently verify on-disk evidence-src/live-plan.json and plan-sha256.txt still match
  // the verified archive plan digest (defends against a rogue creator rewriting disk files).
  const onDiskPlanPath = path.join(runDir, 'evidence-src', 'live-plan.json')
  const onDiskPlanShaPath = path.join(runDir, 'evidence-src', 'plan-sha256.txt')
  need(fs.existsSync(onDiskPlanPath) && fs.lstatSync(onDiskPlanPath).isFile() && !fs.lstatSync(onDiskPlanPath).isSymbolicLink(), 'pre_cleanup_checkpoint_plan_missing')
  need(fs.existsSync(onDiskPlanShaPath) && fs.lstatSync(onDiskPlanShaPath).isFile() && !fs.lstatSync(onDiskPlanShaPath).isSymbolicLink(), 'verify_archive_member_missing', 'plan-sha256.txt')
  const onDiskPlanBytes = fs.readFileSync(onDiskPlanPath)
  const onDiskPlanSha = sha256(onDiskPlanBytes)
  need(onDiskPlanSha === verified.embeddedPlanSha256 && fs.readFileSync(onDiskPlanShaPath, 'utf8') === verified.embeddedPlanSha256 + '\n', 'pre_cleanup_checkpoint_plan_sha_mismatch')
  // W19 F01: the restricted recovery checkpoint stays under runDir/restricted-precleanup (0700).
  // It is never copied into evidence-src, evidence-final, raw.tar.gz or delivery files.
  if (state) state.preCleanupCheckpoint = { archiveSha256: verified.archiveSha256, archiveBytes: verified.archiveBytes, memberCount: verified.memberCount, verificationSha256: verified.verificationSha256 }
  const workDir = path.join(runDir, 'work')
  need(path.dirname(workDir) === runDir && path.basename(workDir) === 'work' && fs.lstatSync(workDir).isDirectory() && !fs.lstatSync(workDir).isSymbolicLink(), 'work_cleanup_target_invalid')
  fs.rmSync(workDir, { recursive: true, force: true })
  need(!fs.existsSync(workDir), 'work_cleanup_incomplete')
  if (state) state.stage = 'work_cleanup_after_verified_checkpoint'
  return checkpoint
}
// Keep the verified checkpoint and any evidence-src bytes intact on seal failure.
export async function sealFinalizedEvidence(args, state, sealer = sealEvidence) {
  const sealed = await sealer(args)
  if (state) state.sealed = sealed
  return sealed
}

export async function finalizeLiveWindow(args) {
  const { plan, planPath, planSha256, validated, runDir, results, pre, stub, sharedDir, windowStartMono, windowStartIso, state, offlineReplayLabel = null, watchdog, signalState } = args
  need(signalState && signalState.admissionClosed === false, 'finalize_admission_closed_or_missing')
  let windowClosed = state.windowClosed === true
  let listenerClosedAt = null
  let windowEndIso = state.windowEndIso || null
  let cleanup = state.cleanup || null
  let post = null
  let windowElapsedMs
  const report = (patch) => Object.assign(state, patch)
  try {
      report({ stage: 'post_case_integrity' })
      need(results.length === 10, 'not_ten_completed_cases')
      need(stub.state.totalRequests === 10 && stub.state.totalConnections === 10, 'window_http_cardinality_not_ten', stub.state.totalRequests + '/' + stub.state.totalConnections)
      const ids = results.map((r) => r.packet.openingSessionId)
      need(ids.every((v) => typeof v === 'string' && v.length > 0) && new Set(ids).size === 10, 'opening_sessions_not_ten_unique')
      const finalSinkPath = path.join(sharedDir, 'completion-evidence.jsonl')
      const finalSinkBytes = fs.readFileSync(finalSinkPath)
      const a = results.find((r) => r.summary.caseId === 'A'); const b = results.find((r) => r.summary.caseId === 'B')
      need(a.receipt && b.receipt && a.receipt.sinkReturned === true && b.receipt.sinkReturned === true, 'positive_receipts_missing')
      const finalReadback = validateFinalSinkRecords(finalSinkBytes, [a.receipt.record, b.receipt.record], [a.packet.openingSessionId, b.packet.openingSessionId])
      writeRaw(path.join(runDir, 'evidence-src', 'completion-evidence.jsonl'), finalSinkBytes)
      const off = results[0]
      const comparableIds = ['A', 'B', 'SID', 'MODEL', 'WATCH', 'SINK']
      for (const r of results) {
        const id = r.summary.caseId
        const rawSseEqual = r.packet.rawSse.equals(off.packet.rawSse)
        const normalizedStdoutEqual = JSON.stringify(normalizedDynamic(r.packet.stdout.parsed, ids, runDir, id)) === JSON.stringify(normalizedDynamic(off.packet.stdout.parsed, ids, runDir, 'OFF'))
        if (comparableIds.includes(id)) {
          need(rawSseEqual, 'normal_case_sse_differs_from_off', id)
          need(normalizedStdoutEqual, 'normal_case_normalized_stdout_differs_from_off', id)
          need(r.packet.exitCode === off.packet.exitCode && r.packet.finalKind === off.packet.finalKind && r.packet.finalEvent.text === off.packet.finalEvent.text, 'normal_case_native_terminal_differs_from_off', id)
        } else if (id !== 'OFF') {
          need(!normalizedStdoutEqual, 'negative_case_stdout_unexpectedly_equal_to_off', id)
        }
        r.summary.differential = { against: id === 'OFF' ? null : 'OFF', rawSseEqual, normalizedStdoutEqual, normalization: id === 'OFF' ? null : 'replace observed session IDs with <SESSION>, runDir with <RUN>, and planned per-case work path with <CASE>; do not erase timestamps or other content', requiredEqual: comparableIds.includes(id) }
        writeJson(path.join(r.packet.outDir, 'case-summary.json'), r.summary)
      }
      report({ stage: 'stop_listener' })
      await stub.close()
      need(stub.state.closed === true, 'stub_not_closed')
      listenerClosedAt = nowIso()
      windowClosed = true; report({ windowClosed, listenerClosedAt })
      report({ stage: 'cleanup_processes_and_profiles' })
      const residue = []
      for (const r of results) {
        if (groupExists(r.packet.ctx.pid)) residue.push({ caseId: r.summary.caseId, pid: r.packet.ctx.pid })
        for (const s of r.packet.ctx.sockets || []) { if (s && !s.destroyed) { try { s.destroy() } catch {} } }
      }
      need(residue.length === 0, 'process_group_residue', JSON.stringify(residue))
      const workDir = path.join(runDir, 'work')
      report({ stage: 'pre_cleanup_checkpoint' })
      await checkpointAndRemoveWorkAfterVerification({ runDir, windowId: plan.windowId, plan, planSha256, state })
      report({ stage: 'work_cleanup_after_verified_checkpoint' })
      report({ stage: 'post_snapshot' })
      post = await snapshotWorld(plan)
      writeJson(path.join(runDir, 'post-snapshot.json'), post)
      need(compareSnapshots(pre, post), 'world_snapshot_changed_during_window')
      report({ stage: 'os_readback_and_watchdog' })
      const childPids = results.map((r) => r.packet.ctx.pid)
      const aPid = a.packet.ctx.pid
      const listenerReadbackBytes = fs.readFileSync(path.join(runDir, 'os-readback-listener.json'))
      const listenerReadback = JSON.parse(listenerReadbackBytes.toString('utf8'))
      validateOsReadbackEvidence(listenerReadback, { phase: 'listener_owned', port: stub.port, listenerPid: process.pid, ownedPids: [process.pid, aPid], ownedChildPids: [aPid] })
      const postReadbackRaw = collectOsReadback({ phase: 'post_cleanup', port: stub.port, listenerPid: process.pid, ownedPids: [process.pid, ...childPids], ownedChildPids: childPids })
      validateOsReadbackEvidence(postReadbackRaw, { phase: 'post_cleanup', port: stub.port, listenerPid: process.pid, ownedPids: [process.pid, ...childPids], ownedChildPids: childPids })
      writeJson(path.join(runDir, 'os-readback-post.json'), postReadbackRaw)
      const postReadbackBytes = fs.readFileSync(path.join(runDir, 'os-readback-post.json'))
      need(watchdog && Number.isInteger(watchdog.pid), 'watchdog_missing_at_finalize')
      need(watchdog.finishNormal('parent_completed_cleanup') === true, 'watchdog_finish_normal_send_failed')
      await watchdog.waitFinal(8000)
      const watchdogFinalBytes = fs.readFileSync(path.join(runDir, 'watchdog-final.json'))
      const watchdogLogBytes = fs.readFileSync(path.join(runDir, 'watchdog.log.jsonl'))
      const watchdogArmBytes = fs.readFileSync(path.join(runDir, 'watchdog-arm.json'))
      const watchdogFinal = JSON.parse(watchdogFinalBytes.toString('utf8'))
      const watchdogArm = JSON.parse(watchdogArmBytes.toString('utf8'))
      const watchdogLog = parseWatchdogLogBytes(watchdogLogBytes)
      validateWatchdogNormalEvidence(watchdogFinal, watchdogLog, watchdogArm, { windowId: plan.windowId, watchdogPid: watchdog.pid, parentPid: process.pid, firstListenerAt: windowStartIso, firstListenerMonoNs: String(stub.startedMono), budgetMs: plan.budgets.windowMs, revocationPath: plan.revocationPath, cases: results.map((r) => ({ caseId: r.summary.caseId, pid: r.packet.ctx.pid })) })
      need(signalState.admissionClosed === false, 'finalize_admission_closed')
      const evidenceSrc = path.join(runDir, 'evidence-src')
      for (const [name, bytes] of [['os-readback-listener.json', listenerReadbackBytes], ['os-readback-post.json', postReadbackBytes], ['watchdog-final.json', watchdogFinalBytes], ['watchdog.log.jsonl', watchdogLogBytes], ['watchdog-arm.json', watchdogArmBytes]]) writeRaw(path.join(evidenceSrc, name), bytes)
      windowEndIso = nowIso(); report({ windowEndIso })
      windowElapsedMs = elapsedWindowMs(windowStartMono)
      need(windowElapsedMs <= plan.budgets.windowMs, 'window_elapsed_over_600s', String(windowElapsedMs))
      need(Date.parse(windowEndIso) <= validated.last, 'authorized_window_end_exceeded')
      cleanup = { windowId: plan.windowId, revocationPath: plan.revocationPath, firstListenerAt: windowStartIso, parentUmask: '00' + (process.umask() & 0o777).toString(8), firstLaunchAt: results[0].packet.processMeta.startedAt, lastCaseClosedAt: results.at(-1).packet.processMeta.closedAt, listenerClosedAt, windowEnd: windowEndIso, elapsedMs: windowElapsedMs, budgets: plan.budgets, authorization: { firstLaunchLatest: plan.authorization.firstLaunchLatest, endLatest: plan.authorization.endLatest }, listenerClosed: true, listenerPid: process.pid, listenerPort: stub.port, totalRequests: stub.state.totalRequests, totalConnections: stub.state.totalConnections, httpViolations: stub.state.violations, processGroupsGoneAfterWindow: results.map((r) => ({ caseId: r.summary.caseId, pid: r.packet.ctx.pid, groupGone: !groupExists(r.packet.ctx.pid) })), temporaryWorkDirectoryRemoved: true, removedTemporary: workDir, watchdogPid: watchdog.pid, watchdogOutcome: 'normal', watchdogFirstListenerMonoNs: String(stub.startedMono), watchdogBudgetMs: plan.budgets.windowMs, watchdogHardDeadlineMonoNs: watchdogArm.hardDeadlineMonoNs, watchdogFinalSha256: sha256(watchdogFinalBytes), watchdogLogSha256: sha256(watchdogLogBytes), watchdogArmSha256: sha256(watchdogArmBytes), listenerReadbackSha256: sha256(listenerReadbackBytes), postReadbackSha256: sha256(postReadbackBytes), independentFinalSinkBytes: finalSinkBytes.length, independentFinalSinkLines: 2, independentFinalSinkSha256: sha256(finalSinkBytes), snapshotsEqual: true }
      writeJson(path.join(runDir, 'cleanup.json'), cleanup)
      writeJson(path.join(runDir, 'evidence-src', 'window.json'), { planSha256: validated.planSha256, plan, cleanup, preSnapshotSha256: sha256(fs.readFileSync(path.join(runDir, 'pre-snapshot.json'))), postSnapshotSha256: sha256(fs.readFileSync(path.join(runDir, 'post-snapshot.json'))) })
      writeRaw(path.join(runDir, 'evidence-src', 'snapshots', 'pre.json'), fs.readFileSync(path.join(runDir, 'pre-snapshot.json')))
      writeRaw(path.join(runDir, 'evidence-src', 'snapshots', 'post.json'), fs.readFileSync(path.join(runDir, 'post-snapshot.json')))
      writeRaw(path.join(runDir, 'evidence-src', 'cleanup.json'), fs.readFileSync(path.join(runDir, 'cleanup.json')))
      report({ cleanup, windowClosed, windowEndIso, listenerClosedAt, stage: 'offline_logs_packaging' })
      need(signalState.admissionClosed === false, 'finalize_admission_closed')
      for (const item of plan.offlineLogs || []) {
        need(typeof item.name === 'string' && isSafeRelName(item.name) && item.name.startsWith('offline/') && typeof item.path === 'string' && path.isAbsolute(item.path), 'offline_log_plan_invalid')
        const logBytes = fs.readFileSync(item.path)
        need(sha256(logBytes) === item.sha256 && logBytes.length === item.bytes, 'offline_log_drift', item.name)
        writeRaw(path.join(runDir, 'evidence-src', item.name), logBytes)
      }
    report({ stage: 'seal_evidence' })
    const sealed = await sealFinalizedEvidence({ plan, planPath, planSha256, runDir, results, pre, post, cleanup, offlineReplayLabel }, state)
    return sealed
  } catch (e) { report({ stage: state.stage, windowClosed, windowEndIso, cleanup }); throw e }
}


// Exported W8 test seams. runLive uses these exact functions and one mutable state object from before finalize through success/failure reporting.
export function createLiveRunState() {
  return { stage: 'pre_snapshot', windowClosed: false, windowEndIso: null, cleanup: null, sealed: null }
}

export async function finalizeLiveRunResult(state, runDir, runFinalize) {
  need(state && typeof state === 'object' && !Array.isArray(state), 'runlive_state_invalid')
  need(typeof runFinalize === 'function', 'runlive_finalizer_invalid')
  const sealed = await runFinalize()
  state.stage = 'post_finalize_return'
  const propagated = state.windowClosed === true && typeof state.windowEndIso === 'string' && state.windowEndIso.length > 0 && state.cleanup !== null && typeof state.cleanup === 'object' && state.cleanup.windowEnd === state.windowEndIso && state.cleanup.watchdogOutcome === 'normal' && Object.hasOwn(state.cleanup, 'listenerPid')
  need(propagated, 'finalize_cleanup_not_propagated')
  need(sealed && state.sealed === sealed && typeof sealed.evidenceDir === 'string' && typeof sealed.manifestSha256 === 'string' && typeof sealed.archiveSha256 === 'string', 'finalize_seal_result_not_propagated')
  return { ok: true, runDir, evidenceDir: sealed.evidenceDir, manifestSha256: sealed.manifestSha256, archiveSha256: sealed.archiveSha256, window: state.cleanup }
}

// Exported failure-cleanup seam used by runLive's catch path. Ownership is captured
// before awaiting stub.close, because a real close clears state.active only on success.
export async function cleanupFailedRunLive(context, ops = {}) {
  let { failure = null, watchdog = null, watchdogFinal = null, watchdogFailure = null, listenerCloseError = null, liveState, stub = null, signalHandlers = null } = context
  const capture = ops.captureActiveOwnership || captureActiveOwnership
  const groupExistsFn = ops.groupExists || groupExists
  const signalOwnGroupFn = ops.signalOwnGroup || signalOwnGroup
  const waitGroupGoneFn = ops.waitGroupGone || waitGroupGone
  if (!failure) failure = new LiveStop('runlive_exception_without_error')
  if (watchdog) {
    try {
      watchdog.abort('parent_exception_' + liveState.stage)
      watchdogFinal = await watchdog.waitFinal(8000)
    } catch (e) { watchdogFailure = safeErrorProjection(e) }
  }
  if (signalHandlers) { signalHandlers.uninstall(); signalHandlers = null }
  // stub.close clears active only after closing the server. Capture numeric ownership first,
  // so a throw or a close callback cannot erase the group we must still terminate.
  const activeCtx = stub ? capture(stub.state) : null
  if (stub && !stub.state.closed) {
    try { await stub.close(); liveState.windowClosed = stub.state.closed === true } catch (e) { listenerCloseError = safeErrorProjection(e) }
  }
  if (activeCtx && activeCtx.pid && groupExistsFn(activeCtx.pid)) {
    const emergencySignals = []
    signalOwnGroupFn(activeCtx.pid, 'SIGTERM', emergencySignals)
    if (!(await waitGroupGoneFn(activeCtx.pid, 5000))) { signalOwnGroupFn(activeCtx.pid, 'SIGKILL', emergencySignals); await waitGroupGoneFn(activeCtx.pid, 5000) }
    if (!failure) failure = new LiveStop('active_process_left_after_exception', String(activeCtx.pid))
    liveState.cleanup = { ...(liveState.cleanup || {}), emergencySignals, activeOwnedBeforeClose: activeCtx, activeGroupGone: !groupExistsFn(activeCtx.pid) }
  }
  return { failure, watchdogFinal, watchdogFailure, listenerCloseError }
}

export function buildRunLiveBlockedRecord({ state, failure, plan, runDir, validated, windowStartIso, results = [], stub = null, listenerCloseError = null, watchdog = null, watchdogFinal = null, watchdogFailure = null }) {
  need(state && typeof state === 'object' && !Array.isArray(state), 'runlive_state_invalid')
  return {
    schemaVersion: 1, kind: 'pf-c2-native-obs-01-blocked-v1', taskId: 'PF-C2-NATIVE-OBS-01', stage: state.stage, error: safeErrorProjection(failure),
    windowId: plan.windowId, runDir, planSha256: validated.planSha256, firstListenerAt: windowStartIso,
    windowEndObservedAt: state.windowEndIso || nowIso(), windowClosed: state.windowClosed === true,
    completedCases: results.map((r) => ({ caseId: r.summary.caseId, observedNewLines: r.summary.observedNewLines, expectedNewLines: r.summary.expectedNewLines, exitCode: r.packet.exitCode, finalReasonKind: r.packet.finalKind, stdoutSha256: r.packet.stdout.sha256, rawSseSha256: sha256(r.packet.rawSse) })),
    http: stub ? { totalRequests: stub.state.totalRequests, totalConnections: stub.state.totalConnections, violations: stub.state.violations } : null,
    listenerCloseError, watchdog: watchdog ? { pid: watchdog.pid, final: watchdogFinal, error: watchdogFailure } : null, cleanup: state.cleanup || null, sealed: state.sealed || null,
    noRetryPerformed: true, evidenceInRepoCreated: false,
  }
}

// W20 F04/F06: exported sequential window case runner used directly by runLive().
// Any early pre-gate, budget, signal, revocation or protocol failure aborts the sequence
// immediately with zero gate calls for that failed case, zero writes, and no next case started.
export async function runWindowCaseSequence(args) {
  const {
    plan, runDir, windowStartMono, validated, stub, fixtures, policyPath, gates, sharedGate, sharedDir, negDirs,
    watchdog, signalState, liveState, runBudget, results = [],
    executeCase = executeOneCase, judge = judgeCase, checkRevocation = assertRevocationAbsent,
    nowMs = () => Date.now(), elapsedMs = elapsedWindowMs,
  } = args
  const priorOpeningSessions = new Set()
  for (const caseId of CASE_ORDER) {
    runBudget.assertAvailable(caseId)
    liveState.stage = 'pre_case_' + caseId
    checkRevocation(plan)
    need(signalState && signalState.admissionClosed === false, 'parent_signal_pre_case_admission_closed', caseId)
    if (results.length === 0) need(nowMs() <= validated.first, 'authorized_first_launch_deadline_exceeded')
    const elapsed = elapsedMs(windowStartMono)
    need(elapsed + plan.budgets.caseMs + plan.budgets.reserveMs <= plan.budgets.windowMs, 'window_budget_insufficient_before_case', caseId)
    need(nowMs() + plan.budgets.caseMs <= validated.last, 'authorized_window_end_too_close_before_case', caseId)
    liveState.stage = 'execute_' + caseId
    const packet = await executeCase({ plan, runDir, runMono: windowStartMono, stub, fixtures, policyPath, sharedGate, caseId, watchdog, signalState, runBudget })
    runBudget.assertAvailable(caseId)
    need(signalState.admissionClosed === false, 'parent_signal_interrupted_before_judge', caseId)
    liveState.stage = 'judge_' + caseId
    const offReference = caseId === 'OFF' ? null : results[0].packet
    const judged = await judge(packet, { plan, runDir, stub, fixtures, gates, sharedGate, sharedDir, negDirs, offReference, priorOpeningSessions })
    priorOpeningSessions.add(packet.openingSessionId)
    results.push(judged)
    need(stub.state.totalRequests === results.length, 'unexpected_cumulative_request_count', String(stub.state.totalRequests))
    need(stub.state.violations.length === 0, 'stub_protocol_violations', JSON.stringify(stub.state.violations))
  }
  return results
}

export async function runLive(planPath) {
  process.umask(0o077)
  const planAbs = path.resolve(planPath)
  let plan
  try { plan = JSON.parse(fs.readFileSync(planAbs, 'utf8')) } catch (e) { throw new LiveStop('plan_unreadable', 'plan JSON could not be read') }
  const validated = await validatePlanAndSources(plan, planAbs)
  const { runDir } = validated
  need(!fs.existsSync(runDir), 'run_dir_already_exists')
  fs.mkdirSync(runDir, { mode: 0o700 })
  ensurePrivateDir(runDir)
  writeRaw(path.join(runDir, 'live-plan.json'), fs.readFileSync(planAbs))
  const fixtures = makeSseFixtures()
  const results = []
  let stub = null
  let pre = null
  let post = null
  let windowStartMono = null
  let windowStartIso = null
  const liveState = createLiveRunState()
  let failure = null
  let policyPath = null
  let sharedDir = null
  let negRoot = null
  let sharedGate = null
  let gates = null
  let watchdog = null
  let watchdogFinal = null
  let watchdogFailure = null
  let armAck = null
  let signalHandlers = null
  let signalState = null
  try {
    assertRevocationAbsent(plan)
    pre = await snapshotWorld(plan)
    writeJson(path.join(runDir, 'pre-snapshot.json'), pre)
    liveState.stage = 'start_watchdog'
    watchdog = await startWatchdog({ runDir, windowId: plan.windowId, parentPid: process.pid, revocationPath: plan.revocationPath, budgetMs: plan.budgets.windowMs, pollMs: 50, termGraceMs: 500, parentGraceMs: 1000 })
    signalHandlers = installParentSignalHandlers({ onSignal(sig) { if (watchdog) watchdog.abort('parent_signal_' + sig) } })
    signalState = signalHandlers.state
    assertRevocationAbsent(plan)
    need(signalState.admissionClosed === false, 'parent_signal_before_listener')
    liveState.stage = 'prepare_sinks'
    const sinksRoot = path.join(runDir, 'sinks')
    ensurePrivateDir(sinksRoot)
    sharedDir = path.join(sinksRoot, 'shared')
    negRoot = path.join(sinksRoot, 'negative')
    ensurePrivateDir(sharedDir); ensurePrivateDir(negRoot)
    const negDirs = {}
    for (const id of CASE_ORDER.slice(1)) { negDirs[id] = path.join(negRoot, id); ensurePrivateDir(negDirs[id]) }
    ensurePrivateDir(path.join(runDir, 'evidence-src'))
    liveState.stage = 'start_listener'
    stub = await startStub(fixtures, {
      onListening(payload) {
        need(watchdog && watchdog.arm({ firstListenerAt: payload.startedAt, firstListenerMonoNs: String(payload.startedMono), port: payload.port, listenerPid: payload.listenerPid }) === true, 'watchdog_arm_send_failed')
      },
      onRequest(c) {
        if (c.caseId === 'A' && !fs.existsSync(path.join(runDir, 'os-readback-listener.json'))) {
          const rawReadback = collectOsReadback({ phase: 'listener_owned', port: stub.port, listenerPid: process.pid, ownedPids: [process.pid, c.pid], ownedChildPids: [c.pid] })
          writeJson(path.join(runDir, 'os-readback-listener.json'), rawReadback)
          if (!rawReadback.interpretation || rawReadback.interpretation.ok !== true) throw new Error('listener_os_readback_not_confirmed_' + (rawReadback.interpretation ? rawReadback.interpretation.verdict : 'missing'))
        }
      },
    })
    windowStartMono = stub.startedMono
    windowStartIso = stub.startedAt
    armAck = await watchdog.waitArmed(5000)
    writeRaw(path.join(runDir, 'watchdog-arm.json'), Buffer.from(JSON.stringify(armAck, null, 2) + '\n', 'utf8'))
    need(armAck.watchdogPid === watchdog.pid && armAck.firstListenerAt === windowStartIso && armAck.firstListenerMonoNs === String(stub.startedMono) && armAck.budgetMs === plan.budgets.windowMs && armAck.port === stub.port && armAck.listenerPid === process.pid, 'watchdog_arm_ack_mismatch')
    const usedFd = fs.openSync(path.join(runDir, 'window.used'), 'wx', 0o600)
    try { fs.writeSync(usedFd, JSON.stringify({ windowId: plan.windowId, firstListenerAt: windowStartIso, listenerPid: process.pid, port: stub.port }) + '\n'); fs.fsyncSync(usedFd) } finally { fs.closeSync(usedFd) }
    writeJson(path.join(runDir, 'window-start.json'), { windowId: plan.windowId, firstListenerAt: windowStartIso, listenerPid: process.pid, port: stub.port, expectedUrl: stub.expectedUrl, authorization: plan.authorization, budgets: plan.budgets, parentUmask: '00' + (process.umask() & 0o777).toString(8), revocationPath: plan.revocationPath, revocationAbsentBeforeListener: true })
    writeRaw(path.join(runDir, 'evidence-src', 'live-plan.json'), fs.readFileSync(path.join(runDir, 'live-plan.json')))
    writeRaw(path.join(runDir, 'evidence-src', 'plan-sha256.txt'), validated.planSha256 + '\n')
    writeRaw(path.join(runDir, 'evidence-src', 'window-start.json'), fs.readFileSync(path.join(runDir, 'window-start.json')))
    liveState.stage = 'write_policy'
    policyPath = path.join(runDir, 'sandbox-policy.sb')
    const policyText = makeSandboxPolicy(stub.port)
    writeRaw(policyPath, policyText)
    writeRaw(path.join(runDir, 'evidence-src', 'sandbox-policy.sb'), policyText)
    liveState.stage = 'create_sink_gates'
    sharedGate = createLiveAdmissionGate({ windowId: plan.windowId, caseIds: ['A', 'B'], expectedUrl: stub.expectedUrl, directory: sharedDir })
    gates = {}
    for (const id of CASE_ORDER.slice(1)) gates[id] = createLiveAdmissionGate({ windowId: plan.windowId, caseId: id, expectedUrl: stub.expectedUrl, directory: negDirs[id] })
    const runBudget = createCumulativeCaptureBudget({ stdout: 8 * 1024 * 1024, stderr: 8 * 1024 * 1024, channel: 2 * 1024 * 1024 }, { onExceeded(exceeded) {
      liveState.stage = 'cumulative_protocol_budget_exceeded'
      if (signalState) signalState.admissionClosed = true
      if (watchdog) watchdog.abort('cumulative_protocol_budget_' + exceeded.source)
    } })
    await runWindowCaseSequence({ plan, runDir, windowStartMono, validated, stub, fixtures, policyPath, gates, sharedGate, sharedDir, negDirs, watchdog, signalState, liveState, runBudget, results })
    liveState.stage = 'post_case_integrity'
    const outcome = await finalizeLiveRunResult(liveState, runDir, () => finalizeLiveWindow({ plan, planPath: planAbs, planSha256: validated.planSha256, validated, runDir, results, pre, stub, sharedDir, windowStartMono, windowStartIso, state: liveState, watchdog, signalState }))
    if (signalHandlers) { signalHandlers.uninstall(); signalHandlers = null }
    return outcome
  } catch (e) {
    failure = e
  }
  let listenerCloseError = null
  const cleaned = await cleanupFailedRunLive({ failure, watchdog, watchdogFinal, watchdogFailure, listenerCloseError, liveState, stub, signalHandlers })
  failure = cleaned.failure; watchdogFinal = cleaned.watchdogFinal; watchdogFailure = cleaned.watchdogFailure; listenerCloseError = cleaned.listenerCloseError
  if (failure) {
    const blocked = buildRunLiveBlockedRecord({ state: liveState, failure, plan, runDir, validated, windowStartIso, results, stub, listenerCloseError, watchdog, watchdogFinal, watchdogFailure })
    try { writeJson(path.join(runDir, 'BLOCKED.json'), blocked) } catch {}
    failure.reportPath = path.join(runDir, 'BLOCKED.json')
    throw failure
  }
  throw new LiveStop('runlive_unreachable_after_failure')
}




function mdCell(value) { return String(value === null || value === undefined ? '' : value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ') }
function sha256Text(text) { return sha256(Buffer.from(text, 'utf8')) }
function walkRegularFiles(root, rel = '') {
  const out = []
  const dir = rel ? path.join(root, rel) : root
  const names = fs.readdirSync(dir).sort()
  for (const name of names) {
    const childRel = rel ? rel + '/' + name : name
    const p = path.join(root, childRel)
    const st = fs.lstatSync(p)
    if (st.isDirectory()) out.push(...walkRegularFiles(root, childRel))
    else if (st.isFile()) out.push(childRel)
    else throw new Error('archive_source_non_regular:' + childRel)
  }
  return out
}

export async function sealEvidence(args) {
  const { plan, planPath, planSha256, runDir, results, pre, post, cleanup, fixtures, offlineReplayLabel = null } = args
  const sourceDir = path.join(runDir, 'evidence-src')
  const finalDir = path.join(runDir, 'evidence-final')
  need(!fs.existsSync(finalDir), 'evidence_final_already_exists')
  ensurePrivateDir(finalDir)
  const finalSinkBytes = fs.readFileSync(path.join(sourceDir, 'completion-evidence.jsonl'))
  const a = results.find((r) => r.summary.caseId === 'A')
  const b = results.find((r) => r.summary.caseId === 'B')
  need(a && b && a.receipt && b.receipt, 'positive_receipts_missing')
  const finalReadback = validateFinalSinkRecords(finalSinkBytes, [a.receipt.record, b.receipt.record], [a.packet.openingSessionId, b.packet.openingSessionId])
  const finalLines = finalReadback.lines
  const finalRecords = finalReadback.records
  const off = results[0]
  const sinkCase = results.find((r) => r.summary.caseId === 'SINK')
  const sinkErrorMessage = sinkCase && sinkCase.summary.active && sinkCase.summary.active.sinkError && typeof sinkCase.summary.active.sinkError.message === 'string' ? sinkCase.summary.active.sinkError.message : 'sink failure message missing'
  const cutCase = results.find((r) => r.summary.caseId === 'CUT')
  const cutEndEvent = findEvents(parseJsonLines(fs.readFileSync(path.join(sourceDir, 'cases', '06-CUT', 'stdout.raw'))).parsed, 'final')[0]
  const cutOuterError = cutEndEvent && cutEndEvent.reason && cutEndEvent.reason.error ? cutEndEvent.reason.error : {}
  const cutLoaderCode = cutCase && cutCase.summary.active ? cutCase.summary.active.observation.streamErrorCode : 'missing'
  const cutOuterCode = typeof cutOuterError.code === 'string' ? cutOuterError.code : 'missing'
  const cutOuterMessage = typeof cutOuterError.message === 'string' ? cutOuterError.message : 'missing'
  const sharedMetadataRows = pre.sharedMetadata.map((g) => '- 共享边界元数据组 `' + g.id + '`，根 `' + g.root + '`：仅 lstat/readdir 元数据，计划覆盖 ' + g.plannedNames.length + ' 个直属名称，实际观察到 ' + g.observedNames.length + ' 个，coverageComplete=' + g.coverageComplete + '。')
  const replayBanner = offlineReplayLabel ? ['> OFFLINE-ONLY REPLAY — NOT LIVE EVIDENCE. ' + offlineReplayLabel, ''] : []
  const casesText = results.map((r) => JSON.stringify(r.summary)).join('\n') + '\n'
  writeRaw(path.join(finalDir, 'cases.jsonl'), casesText)
  const casesBytes = fs.readFileSync(path.join(finalDir, 'cases.jsonl'))
  const archiveName = 'raw.tar.gz'
  const docDir = 'docs/engineering/evidence/PF-C2-NATIVE-OBS-01'
  const codeFiles = ['scripts/c2-native-observer.ts', 'scripts/c2-native-loader.mjs', 'scripts/c2-native-harness.mjs', 'tests/c2-native-observer.test.ts']
  const docFiles = ['READOUT.md', 'cases.jsonl', 'isolation.md', 'manifest.json', 'raw.tar.gz']
  const rowLines = []
  for (const r of results) {
    const s = r.summary; const ac = s.active
    const counts = ac && ac.gateCounts ? 'E' + ac.gateCounts.evaluations + '/C' + ac.gateCounts.sinkCalls + '/R' + ac.gateCounts.sinkReturns + '/F' + ac.gateCounts.sinkFailures : '—'
    const terminal = ac ? ((ac.observation.finishPulled ? 'finish' : 'no-finish') + '; cand=' + ac.observation.candidateCount + '; iterThrew=' + ac.observation.iteratorThrew) : '关态'
    let detail = ''
    if (ac) {
      if (s.caseId === 'SINK') detail = ac.sinkError ? ac.sinkError.message : 'sink failure missing'
      else if (s.caseId === 'WATCH') detail = 'watcherError=' + ac.observation.watcherError
      else if (s.caseId === 'BAD' || s.caseId === 'EOF' || s.caseId === 'CUT') detail = 'streamErrorCode=' + ac.observation.streamErrorCode
      else detail = 'pre=' + ac.preReasons.join(',') + '; requestModel=' + s.request.model
    } else detail = 'requestModel=' + s.request.model + '; 无观察者'
    rowLines.push('| ' + [s.sequence, s.caseId, s.requestCount, s.native.exitCode, mdCell(s.native.finalReasonKind), mdCell(terminal), mdCell(ac ? (ac.preReasons.length ? ac.preReasons.join(',') : 'admitted') : 'n/a'), counts, s.expectedNewLines + '/' + s.observedNewLines, mdCell(detail)].join(' | ') + ' |')
  }
  const artifactLines = pre.artifacts.map((x) => '- ' + x.id + ': \`' + x.path + '\`; bytes=' + x.bytes + '; sha256=\`' + x.sha256 + '\`')
  const sourceLines = pre.sources.map((x) => '- \`' + x.path + '\`: bytes=' + x.bytes + '; sha256=\`' + x.sha256 + '\`')
  const offLines = ['| 归档路径 | 退出码 | 关键输出摘要 | bytes | sha256 |', '|---|---:|---|---:|---|']
  for (const item of plan.offlineLogs || []) {
    let exitCell = '—'
    let summaryCell = item.name.endsWith('.exit') ? '退出码记录文件' : '原始离线日志'
    const logPath = path.join(sourceDir, item.name)
    if (item.name.endsWith('.exit')) {
      try { exitCell = fs.readFileSync(logPath, 'utf8').trim() || '—' } catch {}
    } else {
      const exitSibling = path.join(sourceDir, item.name + '.exit')
      if (fs.existsSync(exitSibling)) {
        try { exitCell = fs.readFileSync(exitSibling, 'utf8').trim() || '—' } catch {}
      }
      try {
        const text = fs.readFileSync(logPath, 'utf8').trim()
        const nonEmpty = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 0)
        if (nonEmpty.length > 0) summaryCell = nonEmpty.slice(-3).join(' ; ').slice(0, 140)
      } catch {}
    }
    offLines.push('| \`' + item.name + '\` | ' + mdCell(exitCell) + ' | ' + mdCell(summaryCell) + ' | ' + item.bytes + ' | \`' + item.sha256 + '\` |')
  }
  const readout = [
    ...replayBanner,
    '# PF-C2-NATIVE-OBS-01：原生会话观测交付说明', '',
    '状态：**READY_FOR_REVIEW**。本文记录本次已签发的隔离 window 的实测读数，不是正式 C2 通过，也不代表独审、lead、gate、合并或推送已完成。', '',
    '## 一句话结果', '',
    '隔离 builder 在固定提交 S（\`' + plan.base.commit + '\`）后用实装 DSH headless 原生会话真实发起 10 次串行一次性本机 loopback POST：A/B 经终态准入向既有同步 completion-evidence sink 各追加一条 173 字节记录，最终独立读回恰两行；OFF 无观察者，坏流/缺终态/断流/会话不符/模型不符均零写，观察者故障和原 sink 故障分别可见且不冒成功。', '',
    '## 授权、时间与限制', '',
    '- 实际平台：' + pre.platform.platform + '/' + pre.platform.arch + '; osRelease=' + pre.platform.osRelease + '; osVersion=' + pre.platform.osVersion + '; Node=' + pre.platform.node + '。',
    '- 任务 ID：PF-C2-NATIVE-OBS-01；windowId：\`' + plan.windowId + '\`；planSha256：\`' + planSha256 + '\`。',
    '- 隔离根只作本次运行：\`' + plan.isolationRoot + '\`；仓：\`' + plan.repo + '\`；分支：\`' + plan.base.branch + '\`。',
    '- 签发实时窗口：首启最迟 \`' + plan.authorization.firstLaunchLatest + '\`，最迟结束 \`' + plan.authorization.endLatest + '\`。',
    '- 实际 first listener：\`' + cleanup.firstListenerAt + '\`；实际 first launch：\`' + cleanup.firstLaunchAt + '\`；最后进程关闭：\`' + cleanup.lastCaseClosedAt + '\`；listener 实际关闭：\`' + cleanup.listenerClosedAt + '\`；清理后 window end：\`' + cleanup.windowEnd + '\`；elapsedMs=' + cleanup.elapsedMs + '（上限 600000）。',
    '- 独立 OS watchdog：父 process.pid=' + cleanup.listenerPid + '，watchdog.pid=' + cleanup.watchdogPid + '，listener 端口=' + cleanup.listenerPort + '。首次 listener 的单调时刻 \`' + cleanup.watchdogFirstListenerMonoNs + '\` ns 单独记为 arm 依据；预算=' + cleanup.watchdogBudgetMs + ' ms，硬截止 \`' + cleanup.watchdogHardDeadlineMonoNs + '\` ns。watchdog 在正常收尾中回报 normal，未向任何登记组或父进程发终止信号，日志末条与 watchdog-final.json 一致；见 watchdog-arm.json、watchdog-final.json、watchdog.log.jsonl。',
    '- 撤销检查只针对精确文件 \`' + plan.revocationPath + '\`（按 windowId 推导，非通用文件名）；开窗前与每例启动前无该文件，window-start.json 记录 revocationAbsentBeforeListener=true，独立 watchdog 在整个窗口轮询该精确路径。',
    '- 监听及收尾读回：A 的实收请求期间只读 OS 读到 listener 归 listener 所有、A 子进程归登记集合；收尾删除 work 后，ps/lsof 只对本 window 的数值 PID/PGID 与固定 listener 端口读回 listener_owned_confirmed 与 clean；原始读回见 os-readback-listener.json、os-readback-post.json 与 cleanup.json 的绑定哈希。',
    '- 唯一一次 window：10 个串行 headless 会话、10 POST、0 重试、0 次可选的零请求配置检查；单例 45s 上限见 process.json；全部未超时。没有第二窗口。',
    '- 隐私与范围：只用本地合成 key 占位和合成 SSE；未访问真实模型、供应商、真凭据、生产、交易或共享 profile。共享边界只读取目录项与 lstat 元数据（包括 .credentials.yaml 文件名/元数据如存在，绝不打开或归档其内容）；所有权限、残留和敏感性边界详见 isolation.md。', '',
    '## 安装、装载与隔离前快照', '',
    '- 父提交 I：`da712a2938cdfdebf52d09bb8fd799274f69a571`，I 的 tree：`79ec317dc1acb270af4f98edd8b0f507a200aed9`；签发 S：`' + plan.base.commit + '`，S 的 tree：`' + plan.base.tree + '`。',
    '启动前实际哈希并与开窗后比较：',
    ...artifactLines, '',
    '实际由加载器报告的运行模块来源是上列 runtime（见各活动例 loader-frames.json 的 hello/loaded/observation 与 telemetry）。ASAR 成员只读解析核对，不解包、不复制共享 runtime。',
    '启动前源码、任务输入、主仓 git 状态、共享边界直接条目元数据和安装哈希保存在 snapshots/pre.json；收尾后的快照为 snapshots/post.json；归档保留完整 lstat 观察（含 mtimeMs/bytes），\`compareSnapshots\` 仅比较结构/身份稳定投影与非共享严格投影，见 window.json 与 cleanup.json。结构/身份变化或另有实际读到共享内容变化的证据才应停止；本比较不读共享内容，不证明 inode 原地内容未变，也无 OS 只读强制。W9 窗口仅因 .dsh/logs 的 mtime 观察噪声触发 post_snapshot BLOCKED，旧原始件保持原样。git 指纹只记录 status/diff 命令退出码与字节摘要，不把退出码 0 当作主仓初始干净。F01 元数据仅 lstat/readdir，不含文件内容；以下只列计划/实际观察的覆盖计数，稳定身份 projection 判等规则如上，完整 mtimeMs/bytes 原值见快照：',
    ...sharedMetadataRows, '',
    "- 源码哈希：观察器、加载器、harness、测试、原同步 sink、package.json 与 tsconfig.json 均随 plan.sources 绑定并对照实际文件字节；plan.inputs 绑定签发/授权/审阅、任务包/书等输入；冻结离线日志由 plan.offlineLogs 单独绑定并逐项对照归档字节，不把原 sink 误列其中。",
    ...sourceLines, '',
    '- 装载锚点（计划按原文只在唯一实装 runtime 上变换）：identity 锚点为 `const requestIdentity = { signal: live, ...options.sessionId..., ...options.purpose... };`；fetch 锚点为 `const response = await fetch(messagesURL, {`；translate 锚点为 `yield* translate(parseSse(response.body, activity), options.model);`。三个原文锚点各唯一命中 1 次，名称/数值见各活动例 loader-frames.json 的 loaded.anchorCounts 与 observation.telemetry；只有期望的实装 runtime URL、原字节 SHA-256 和加载结果 format 为 `module` 均匹配才注册变换。',
    '## 十例逐项读数', '',
    '每个例的完整字面值、原始请求/SSE/DSH JSONL、加载器帧、退出码、进程组/信号和 sink 前后状态见 raw.tar.gz 的 cases/ 与 cases.jsonl。E/C/R/F 为该例 gate 计数增量（evaluations/sinkCalls/sinkReturns/sinkFailures）；case-summary 的 native 仅存归一化的 finalReasonKind/finalText，完整原始 final.reason（含错误 code/message）在 cases/<case>/stdout.raw 与 stdout-lines.json；告警与状态行由 stdout.raw 原文可重算。', '',
    '| # | case | POST | exit | finalReasonKind | 终态观察 | primary/pre 判定 | gate E/C/R/F | 预期/实际新增行 | 关键故障或请求 |',
    '|---:|---|---:|---:|---|---|---|---|---|---|',
    ...rowLines, '',
    '## A/B 原生请求、终态与落盘', '',
    '- A、B 均由 DSH 新建独立会话（10 个 opening session 全不相同）。实收请求头逐字值与 opening session 匹配；请求体精确以观察器规定的规范前缀开头，顶层 model 为 \`' + a.summary.request.model + '\`，stream=true、tools 缺席或 0；没有 purpose 字段。完整请求体（request.raw）、白名单安全头（request-meta.json 的 rawHeadersWhitelisted，不含认证头）与摘要见 cases/02-A 与 cases/03-B。',
    '- 两例都只在同一原译流被正常拉取到 finish 且未被取消后准入；派发原 sink 返回成功后才得到完成回执。A 添加第 1 行、B 添加第 2 行，新增字节均 173。',
    '- 最终从 sink 文件独立读回（不是从返回值拼接）：bytes=' + finalSinkBytes.length + '；lines=2；sha256=\`' + sha256(finalSinkBytes) + '\`。',
    '- 第 1 行记录：\`' + finalLines[0] + '\`（重算摘要见下）。',
    '- 第 2 行记录：\`' + finalLines[1] + '\`。',
    '- A/B opening session 的 recomputed \`deriveNativeSessionDigest\` 分别等于两行 nativeSessionDigest，且彼此不同；canonicalEvidenceLine 逐字节等于返回记录及读回行。完整 session 字面值见 stdout.raw（session/final 事件）、request-meta.json（白名单 x-deepseek-harness-session-id 头）与 loader-frames.raw（hello/observation 帧）；stub-sse.raw 为合成响应流，不含 opening session 字面值。',
    '- OFF 与 A/B/SID/MODEL/WATCH/SINK 的 stub SSE 原始字节相等，退出码/终态文本相等；按预列规则只归一 session 身份、runDir 和每例私有 work 路径后，完整 DSH JSONL 事件序列逐项相等（不得擦除任何时间戳）。失败例不冒正常终态。', '',
    '## 失败与故障（不冒成功）', '',
    '- OFF：未加载观察器，无 loader 帧，正常 stream 只作为关态参照；sink 仍为空，无新增行。',
    '- BAD：原译流抛出 MALFORMED_RESPONSE；观察器记录 finishCount=0、candidateCount=0，primary 拒绝 malformed；零写。',
    '- EOF：译流提前结束，无 finish；STREAM_CLOSED、candidateCount=0；primary eof_before_stop；零写。',
    '- CUT：桩在已交出的前缀后强制重置。观察器端记录的抛错名称是 streamErrorCode=\`' + cutLoaderCode + '\`（异常类型）；外层 DSH final 的 reason.kind=error，error.code=\`' + cutOuterCode + '\`、message=\`' + cutOuterMessage + '\`。两者是不同层的读数，不把观察器的异常名称写成 DSH 外层错误码，也不把外层错误码写成观察器异常；观察器有已消费的部分轨迹、无 finish、无候选；零写。',
    '- SID：观察器只对 requestIdentity 的观察者副本注入 `-sid-observer-copy`；实收 wire 头、native 头和 stub 实收值仍是原始 opening 会话，原值未被改写。准入比较发现观察者副本与原值/实收头不同，primary 拒绝 request_identity_session_mismatch；原 DSH 输出正常完整；零写。',
    '- MODEL：实收和 primary body 均为 deepseek-flash，拒绝 model_mismatch；原 DSH 输出完整；零写。',
    '- WATCH：观察器受控抛出 PF_C2_WATCH_CONTROLLED，发生在原译流第一个 finish 后、候选计数前；原迭代器仍正常完成，候选被抑制，gate 拒绝 watcher_error；零写。',
    '- SINK：原观察链路满足准入，gate 的确切 counts 为 evaluations=1/sinkCalls=1/sinkReturns=0/sinkFailures=1；先移走绑定的原目录后，既有 createCompletionEvidenceSink(directory) 在写前抛出实际错误 \`' + sinkErrorMessage + '\`；原目录未重建、停放目录为空、共享 sink 不变，gate 无返回回执。', '',
    '## 可重复离线复核', '',
    '- raw.tar.gz 只含 evidence-src 实际收集的原始材料（冻结 live-plan、plan-sha256、window-start、策略、快照、十例双方原始字节、加载器帧、原 sink 前后、独立终读、看护/OS 读回与规定 offline 日志）。恢复检查点仅保存清理前 evidence-src 安全集合及验证记录，存放在 runDir/restricted-precleanup（0700），不进入 evidence-src、evidence-final、raw.tar.gz 或交付；work/ 树、私有 profile、会话存储与第三方/原生二进制缓存既不进入交付归档也不被检查点装走。普通 --verify 不读取该受限目录，并在输出中明确报告 preCleanupCheckpointVerified=false 与 unverifiedPreCleanupFacts；manifest 内的检查点摘要仅作披露，不充当独立验证证据。需要原目录时可显式运行 `node scripts/c2-native-harness.mjs --verify-restricted-checkpoint <runDir> [evidenceDir]` 或调用 verifyRestrictedPreCleanupCheckpoint；它不是外部可信锚，联合自洽重写仍不可排除。派生 READOUT.md、cases.jsonl、isolation.md、raw.tar.gz 由 manifest.deliveryFiles 绑定；manifest.json 不入原始包、不自哈希，其字节由随后 D 提交树与 F 回执的 D OID 约束。归档物理格式为严格 USTAR 常规文件（typeflag 0、mode 0644、uid/gid 0、mtime 0、ustar/00，无 PAX/GNU/目录/链接/尾部扩展；长路径只允许严格 USTAR prefix ≤155B + slash + name ≤100B 且合并安全相对路径 ≤254B）；GZip 固定头、MTIME=0、无可选头，单一 gzip member 的 deflate 流必须恰好耗尽并校验 CRC32/ISIZE，尾随字节或第二成员即拒绝；tar 成员负载按 512B 对齐后必须紧接恰好两个全零 512B 终结块并立即 EOF，最后 payload 的补零不是终结块，额外零块/尾随数据拒绝。归档根含 live-plan.json 与 plan-sha256.txt；manifest.json 记录物理顺序、类型、模式、路径、长度、SHA-256、来源与排除。',
    '- 独立读者从 raw.tar.gz 的字节重新解析归档、重新解析 raw request/observation/stdout/SSE/process、重新调用纯 evaluateNativeAttempt/deriveNativeSessionDigest/canonicalEvidenceLine 并比较 cases.jsonl 与最终两行；不使用 writer 保存的 verdict 或 sink closure。默认命令：\`node scripts/c2-native-harness.mjs --verify <本证据目录>\`，只要求当前隔离仓源码/证据副本可读，验证提交字节、归档、cases 与所有已归档绑定；plan.inputs 是外部路径的清单/字节/hash 仍会核对，但默认不打开外部原件，并明确报告 externalOriginalsCrossChecked=false 与 preCleanupCheckpointVerified=false。若不信任外部原件此刻仍未变，可显式运行 \`node scripts/c2-native-harness.mjs --verify-external-originals <本证据目录>\` 逐项重哈希原始绝对路径；原件缺失即失败，不会静默降为默认。成功退出 0；缺件、异字节、错配或额外成员退出非 0。',
    "- --verify 的仓外临时副本反例（缺件、异字节、manifest 错配、归档额外成员、共享 sink 断链、共享元数据缺失/漂移、撤销路径错配、看护/读回篡改、尾随字节/额外终结块、原始身份头与摘要/策略端口/进程时刻/源输入集合/artifactRanges 漂移）必须在副本上执行并拒绝，且不得改本证据原件。历史轮次反例只作历史记录，不冒充本轮读数；本轮未运行的反例明确留为未验证。", '',
    "- 离线验证均发生在真实窗口前：先自然红再实现使定向测试转绿。标准离线核验命令集：`node --test tests/c2-native-observer.test.ts`、`(umask 077 && node --test tests/c2-native-observer.test.ts)`、`node --check scripts/c2-native-observer.ts`、`node --check scripts/c2-native-loader.mjs`、`node --check scripts/c2-native-harness.mjs`、`node --check tests/c2-native-observer.test.ts`、`npm run typecheck`、`node scripts/c2-native-harness.mjs --verify <证据目录>`。冻结计划列入的原始日志与（如有）.log.exit 归档在 raw.tar.gz 的 offline/ 中（逐项退出码、摘要与字节哈希见下表及 manifest.offlineLogs）；未随计划归档的仓外终检记录不伪称在包内：", '',
    ...offLines, '',
    "定向测试覆盖以本包 offline/ 清单中实际冻结的日志与其 .exit（若有）为准，此处不预填或推定数字：包括观察器/加载器/sink 的纯行为、终态准入、共享 sink 链接续与断链、归档成员允许集与物理格式、隔离元数据与撤销、独立看护/OS 读回、以及独立 verifier 反例。类型检查、node --check、umask 与真实运行读数只能由本轮仓外原始记录或实际 process.json/cleanup.json 证明；全量 npm run check/gate、合并、推送、发布不在授权范围。", '',
    '## 判据 C1–C5 的结论与证据定位', '',
    '- C1：本窗口 A/B 的实收请求、原译终态、回调成功和两次 173 字节持久追加由本 READOUT 的 A/B 节、cases.jsonl 序号 2/3 与 raw.tar.gz 的 cases/02-A、cases/03-B、completion-evidence.jsonl 交叉证明；OFF 对照见序号 1。未观察真实供应商。',
    '- C2：十例逐项见本 READOUT 表、cases.jsonl 与 raw.tar.gz 的 cases/；零增量、故障和去标识后的完整事件差异均可重算。隔离与停止边界见 isolation.md、window.json、cleanup.json、snapshots/。',
    '- C3：本文件是隔离窗口封存时产出的说明。本轮（windowId=`' + plan.windowId + '`）封存时尚未产生本轮 D/F 提交或回执；旧轮次对象保留，但其证据不得冒充本轮。若本轮随后获准交付，D（白名单九 A 路径）与 F（十节回执，verified_against 为 D 的完整 OID）发生在封存之后并记于仓外交付/终检；本文件不记录自身或后续提交 OID，也不预判通过。',
    "- C4：先自然红再绿的原始日志若列入冻结计划则归档在 raw.tar.gz 的 offline/ 并列入上表，各日志测试计数见自身汇总；是否含 .log.exit 及对应退出码以 manifest.offlineLogs 和实际归档字节为准，未列入的终端读数只在仓外原始记录。独立复核只依赖归档字节、提交源码与 cases.jsonl，不重用 writer 的结论或闭包。",
    '- C5：授权/窗口、平台、前后指纹、私有环境、安装哈希、实际加载和清理读数由 snapshots/pre.json、post.json、window.json、cleanup.json、isolation.md 与本 READOUT 安装节给出；阻塞即安全停报且不补证。正式采纳、独审、gate、合并和推送未在本报告声称。', '',
    '## 未验证与停止/残留', '',
    '- **NOT_RUN**（范围外）：真实远端模型/供应商响应、计费、业务成功、真实交易、长期持久性上界、会话所有权、正式 C2 接受或生产可用。本证据只证明本地实装 DSH 的 headless 原生会话真实 POST 到本机桩的字面值与观察器终态。',
    '- 桩 SSE 是合成的受控本地译流样本，用于证据路径；不冒称真实模型输出，不将失败补成正例。',
    "- 运行时文件系统沙箱为操作系统既有权限；策略文本与本次实收请求、verifier 精确端口约束见 sandbox-policy.sb 与 cases/。若冻结计划列有策略探针的离线原始日志，其位置由 manifest.offlineLogs 列出；不假定未列出的探针存在于包内，也不声称排除本 harness 未观察到的一切绕过。外部/共享状态残留见 isolation.md 与 cleanup.json。",
    '- **NOT_RUN**（不在本轮封存范围）：全量 `npm run check`、正式 gate、正式独立审查、采纳、合并与推送，留待 lead/人工裁决。', ''
  ].join('\n')
  writeRaw(path.join(finalDir, 'READOUT.md'), readout)
  const isolation = [
    ...replayBanner,
    '# PF-C2-NATIVE-OBS-01：隔离、权限与收尾', '',
    '## 授权和窗口', '',
    "- 签发来源、任务包/书与 lead review 等文档在 plan.inputs；观察器、加载器、harness、测试、原 sink、package.json 与 tsconfig.json 在 plan.sources。冻结计划位于 raw.tar.gz 根 live-plan.json（不是 plan/live-plan.json），window.json 记录其 SHA-256。",
    '- 开窗前 last read-only snapshot；唯一实际 listener 与 .used 标记写入私有运行根。实际时间：' + cleanup.firstListenerAt + ' 至 ' + cleanup.windowEnd + '，elapsedMs=' + cleanup.elapsedMs + '。',
    '- 书面撤销只认精确路径 \`' + plan.revocationPath + '\`（由 windowId 推导的 REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-<N>.md）；开窗前和每例启动前 lstat 该路径必须 ENOENT，不存在时继续而不是假停；存在即 BLOCKED。独立 watchdog 也轮询同一精确路径并记录；不以通用名称或撤销目录代替。window-start.json 与 cleanup.json 绑定路径和 absent-before-listener 读数。',
    '- 没有重试、第二窗口、配置检查、全量 check、gate、push、merge、amend 或外部服务。', '',
    '## 共享边界元数据（F01）', '',
    '- 仅对三组必需根做直接条目清点：\`.dsh\`、\`.dsh/profiles\`、\`.project-flow\`。三组都位于实际用户 home 下，为计划的必测共享边界；required 根缺失、非目录或不可读即停，不静默忽略不可测路径。',
    '- \`.dsh\` 清点全部直属名称；其中如存在 \`.credentials.yaml\`，只对其及根做 lstat 元数据，不 open/read/hash 内容。\`.dsh/profiles\` 清点全部直属名称（目录本身如 node_modules 也只记元数据），并要求 desktop/headless/web；不递归 profiles、sessions、logs、cache 或 node_modules。计划在冻结时逐名覆盖实际直属集合，缺少或有未列项即拒。',
    '- snapshots/pre.json 与 post.json 中 sharedMetadata 保存计划名、实际观察名、各直属项的完整 lstat 元数据（含 mtimeMs/bytes）与 coverageComplete。归档验证会核对稳定字段的完整形状/类型，前后用 sharedMetadataIdentityProjection 比较稳定身份（组 id/root/required/collect/plannedNames/observedNames/coverageComplete；rootStat 与 entry stat 的 exists/type/dev/ino/uid/gid/mode）。仅共享 mtimeMs/bytes 的观察变化不改变判等；结构/身份变化即失败，若另有实际读到共享内容变化的证据也应停止。此比较不读取共享内容，不证明 inode 原地内容未变，也无 OS 只读强制。W9 窗口仅因 .dsh/logs 的 mtime 观察噪声在 post_snapshot 安全 BLOCKED；旧 W9 原始件保持原样。没有任何共享文件字节或凭据进入归档。', '',
    '## 私有环境与凭据边界', '',
    '- 本 harness 在读计划前及每个子进程 spawn 前实际调用 process.umask(0o077)，父子继承；开窗、case 与收尾快照和 cleanup.json 记录实际值 0077。证据为 window-start.json、process.json、snapshots/pre.json/post.json 与 cleanup.json 的 parentUmask/platform.umask。',
    '- 每个 case 用独立私有 HOME、FLOW_HOME、DSH_HOME、DSH_AGENTS_HOME、XDG、TMP、npm cache、gitconfig 与 cwd；每个 DSH_HOME 开窗时为空，由实装 launcher/CLI 自行引导，不复制共享 runtime/profile。10 例后先关闭 listener、确认登记组与 socket 无残留，再在删除 work 前创建受限恢复检查点并逐成员回读；检查点仅归档清理前 evidence-src 安全原件并存放在 runDir/restricted-precleanup（0700），不会复制进交付；work/ 树、私有 profile、会话存储与第三方/原生二进制缓存既不进入交付归档，也不被检查点装走（includesCompleteCurrentWork=false，workFileCount=0）。只有检查点自检成功才删除 work；失败保留 work/检查点现场。普通验证不依赖受限目录并在输出中明确披露不可复算的清理前事实；可选 `--verify-restricted-checkpoint` / `verifyRestrictedPreCleanupCheckpoint` 仅核对仍保留的原目录成员封闭集与哈希，但归档与验证记录同处可写目录，内部一致性不是外部可信锚，不证明重写不可发生；检查点不是 cleanup 完成也不替代最终 seal。',
    '- 子进程只拿显式白名单 env（见每个 case 的 env-whitelist.json 和 process.json）：PATH、私有目录、ELECTRON_RUN_AS_NODE=1、DEEPSEEK_BASE_URL=该例 expectedUrl、合成 DEEPSEEK_API_KEY 占位（归档中以 <synthetic-placeholder-present> 替换）、DSH_INSTALL_DIR、DSH_NODE_EXECUTABLE 等。无继承 NODE_OPTIONS、代理、真实 API key/token、云凭据、SSH/GIT 配置；GIT_CONFIG_GLOBAL 指向空私有文件且 NOSYSTEM=1。',
    '- request-meta.json 只保留白名单安全头名与 host/session 头值；未归档 Authorization/x-api-key；loader 观察原始 body、必要身份头与译流数据但把合成 key 排除在证据之外。',
    '- 实际 argv 可由各 process.json 核对：/usr/bin/sandbox-exec -f <私有策略> <已固定 DSH 启动器>，活动例仅追加 --import file://<隔离仓 loader>，CLI 为 --profile headless --patch <私有 overlay> --json <固定任务>；从未传 --session-id。', '',
    '## 网络与进程边界实测', '',
    "- macOS sandbox-exec 策略文本在 raw.tar.gz 的 sandbox-policy.sb：默认允许、禁止 bind/inbound/outbound，再仅允许 network-outbound remote localhost:<动态唯一桩端口>。若冻结计划把离线同机策略探针的原始 stdout/stderr 与退出文件列入 offline，逐项见 manifest.offlineLogs；不假定未列出的探针存在。这只是策略行为证据，不声称形式化证明全部旁路。",
    '- 每一例都是独立 detached 进程组，硬 45s 计时，终止走所属负 pid；收尾检查全部组不在。每例最多一个桩连接、一个 POST；window 总数 requests=' + cleanup.totalRequests + '、connections=' + cleanup.totalConnections + '、violations=' + cleanup.httpViolations.length + '。',
    '- 独立 OS watchdog（watchdogPid=' + cleanup.watchdogPid + '）是父之外的 detached 子进程和独立事件循环，在 listener 前启动；started/ready 记录先落盘。listener 回调把首次 listen 的单调时钟、port、listenerPid 发给看护并等待 armed 确认，之后才允许启动首个 DSH。arm 时刻与 listener 首次就绪分开记录；预算=' + cleanup.watchdogBudgetMs + ' ms，以首次 listen 单调时钟加预算得到硬截止，不从日志或整秒推算。',
    '- 父同步阻塞或失去事件循环时，看护仍到硬截止就登记失败并终止本 window 已登记的子进程组（SIGTERM→宽限→SIGKILL）；硬截止、精确撤销路径出现或看护自身信号还终止父，并用独立 final/log 留下 observed 时刻、每项信号与组退场读回。父收到 SIGINT/SIGTERM/SIGHUP 时先封准入再 abort 本 window 看护，仅处理本 window 注册的组/连接，不按进程名清扫。正常收尾由父在关闭 listener/清理 work 后发送 finish_normal；看护写 normal final、确认登记组均退场且无信号后退出，父等待退出并读回后才封存。异常时 abort 原因保留，不能伪装 normal。',
    '- 收尾关闭 listener 只有在真实 server.close 成功回调后才置 closed；失败/启动错误会拒绝并传播，不能吞错称已关闭。依次确认无登记 child 组残留、销毁 owned socket；在删除 work 前创建受限恢复检查点（仅含安全 evidence-src 原件，不含 work/、私有 profile、会话存储或原生二进制缓存），重新解析归档并逐成员核对原件字节/哈希、memberCount/mismatchCount/时间/摘要，成功才删除私有 work；失败不删除 work、保留 BLOCKED 现场。恢复检查点和空 work-inventory 只在 restricted-precleanup（0700），普通交付不含这些字节且不独立重算；可选 verifyRestrictedPreCleanupCheckpoint 仅核对仍保留的原目录。删除后比较快照，再只读收集 OS 进程/端口事实并等 watchdog normal final。ps 仅按本 window 已登记的数值 PID 集合查询（listenerPid 所在父进程此时仍在执行收尾读回，因此 post_cleanup 的 ps 仅允许存在该父进程自身，不得残留任何子进程组）；lsof 仅按固定 listener 端口与 owned PID 查询，确认 listener 已关闭且无监听或活动连接残留，否则 BLOCKED。原始命令/状态/输出在 os-readback JSON 并绑定哈希。',
    '- cleanup.json 与 window.json 为实测原始 JSON；没有新监听端口或后台任务。watchdog 正常退出记录在案后父才封存。计划冻结/防改由哈希与协议保证，不宣称文件系统只读或抗同 uid 篡改。', '',
    '## 始末只读快照', '',
    '- snapshots/pre.json 与 snapshots/post.json 保存：4 个安装成员的字节哈希与只读解析位置、隔离仓 7 个源码/原依赖文件的哈希、计划输入文档哈希、主仓和隔离仓 HEAD/tree/branch/status/diff 命令退出码与字节摘要、三组共享边界的直接条目元数据、安装 runtime 绑定。收尾用稳定身份与非共享严格投影比较为 true（共享仅结构/身份字段，不比较 mtimeMs/bytes；非共享含 platform、repoEvidenceTarget 与原严格字段）；这只证明被采集投影相同，不证明共享 inode 内容未变、无 OS 只读强制，不声称主仓初始干净（git status/diff 退出码 0 不等于内容干净）或未采集路径全量不变。',
    '- S=`' + plan.base.commit + '`，S tree=`' + plan.base.tree + '`；观察器、加载器、harness、测试、原 sink、package/tsconfig 作为 plan.sources 冻结校验；授权、审阅、任务书/书作为 plan.inputs；离线日志由 plan.offlineLogs 单独冻结并校验，不混入 plan.inputs。本轮封存时尚未产生本轮 D/F（旧轮次对象保留但旧证据不冒充本轮）；如获准交付，D 与随后 F 发生在封存之后，不回写这些源码。',
    '## 敏感性和未验证', '',
    '- 归档只含本机合成任务/响应与私有路径/进程元数据（不含 work/ 树、私有 profile、会话存储或第三方/原生二进制缓存）；可能存在本机绝对路径，不含真实凭据。完整请求体记录的是隔离合成会话本地桩实收值，不应当作真实用户数据。',
    '- 系统文件隔离并非密封 VM：sandbox profile 主要限制网络；脚本与 DSH 运行于本机 uid，能读 runtime 所需安装文件。任务是隔离根与私有 profile/环境、不把本结果外推为恶意代码沙箱。',
    '- **NOT_RUN**（范围外，非本轮必测缺口）：真实远端模型/供应商与账单、真实业务成功、真实交易；本证据只验证本地受控桩与实装原生观察链，不能用它推断这些远端效果。',
    "- **NOT_RUN**（范围外或待独立复核）：rc.5 可加载性、正式 C2/C7 接受、并发/慢盘/断电、父目录 fsync、抗同 uid 篡改、跨平台、全量 npm check/gate、正式独立审查、采纳与合并推送；沙箱旁路与外部网络零调用的绝对性也未形式化，仅给出策略和实测读数。本地假子进程/受控父阻塞/信号探针不能代替实际签发窗口；若本轮无真实窗口读数就明确保持未验证，不把历史轮次或合成重放冒充真实证据，也不在失败后合成补证或重试。", ''
  ].join('\n')
  writeRaw(path.join(finalDir, 'isolation.md'), isolation)
  const archiveMap = new Map()
  for (const rel of walkRegularFiles(sourceDir)) archiveMap.set(rel, fs.readFileSync(path.join(sourceDir, rel)))
  const archiveEntriesInput = [...archiveMap.entries()].map(([name, bytes]) => ({ name, bytes }))
  const rawArchiveBytes = makeCleanTarGz(archiveEntriesInput)
  writeRaw(path.join(finalDir, archiveName), rawArchiveBytes)
  const parsed = parseCleanArchive(rawArchiveBytes)
  const expectedNames = archiveEntriesInput.map((e) => e.name).sort()
  need(JSON.stringify(parsed.entries.map((e) => e.path)) === JSON.stringify(expectedNames), 'archive_entry_set_mismatch')
  for (const e of parsed.entries) need(e.sha256 === sha256(archiveMap.get(e.path)), 'archive_entry_byte_mismatch', e.path)
  const deliveryFiles = []
  for (const p of codeFiles) { const h = await hashFileStream(path.join(plan.repo, p)); deliveryFiles.push({ path: p, bytes: h.bytes, sha256: h.sha256 }) }
  for (const name of ['READOUT.md', 'cases.jsonl', 'isolation.md', 'raw.tar.gz']) { const b = fs.readFileSync(path.join(finalDir, name)); deliveryFiles.push({ path: docDir + '/' + name, bytes: b.length, sha256: sha256(b) }) }
  // W19 F01: the restricted recovery checkpoint is out of band. Never archive
  // work/profile files, checkpoint bytes or its inventory in raw/delivery.
  const restrictedDir = path.join(runDir, 'restricted-precleanup')
  let checkpointVerificationBytes = null
  let checkpointVerification = null
  let checkpointMetadata = { retainedInRestrictedOutOfBand: true, directory: 'restricted-precleanup', archivePath: 'restricted-precleanup/pre-cleanup-checkpoint.tar.gz', verificationPath: 'restricted-precleanup/pre-cleanup-checkpoint-verification.json', workInventoryPath: 'restricted-precleanup/work-inventory.json', archivedInRaw: false, includedInDeliveryFiles: false, independentlyRecomputableFromDelivery: false, presentAtSeal: false, verificationSha256: null, archiveSha256: null, archiveBytes: null, memberCount: null, meaning: 'restricted recovery-only material under runDir (mode 0700), never included in evidence-src/evidence-final/raw.tar.gz/delivery or independently verified by ordinary --verify; optional --verify-restricted-checkpoint requires the original restricted files; absence of an external keyed anchor leaves a fully self-consistent rewrite possible' }
  if (fs.existsSync(path.join(restrictedDir, 'pre-cleanup-checkpoint-verification.json'))) {
    checkpointVerificationBytes = fs.readFileSync(path.join(restrictedDir, 'pre-cleanup-checkpoint-verification.json'))
    try { checkpointVerification = JSON.parse(checkpointVerificationBytes.toString('utf8')) } catch { throw new LiveStop('seal_checkpoint_verification_invalid') }
    need(checkpointVerification.status === 'verified' && checkpointVerification.mismatchCount === 0 && checkpointVerification.windowId === plan.windowId && typeof checkpointVerification.archiveSha256 === 'string' && /^[0-9a-f]{64}$/.test(checkpointVerification.archiveSha256) && Number.isSafeInteger(checkpointVerification.archiveBytes) && checkpointVerification.archiveBytes > 0 && Number.isSafeInteger(checkpointVerification.memberCount) && checkpointVerification.memberCount > 0, 'seal_checkpoint_verification_invalid')
    checkpointMetadata = { ...checkpointMetadata, presentAtSeal: true, verificationSha256: sha256(checkpointVerificationBytes), archiveSha256: checkpointVerification.archiveSha256, archiveBytes: checkpointVerification.archiveBytes, memberCount: checkpointVerification.memberCount }
  }
  const manifest = {
    schemaVersion: 1,
    kind: 'pf-c2-native-obs-01-evidence-manifest-v1',
    taskId: 'PF-C2-NATIVE-OBS-01',
    status: 'READY_FOR_REVIEW',
    windowId: plan.windowId,
    baselineCommit: plan.base.commit,
    baselineTree: plan.base.tree,
    format: { version: 'pf-c2-raw-evidence-ustar-v1', scope: 'raw evidence-src material and exact plan/policy/start descriptors emitted by this one authorized local window plus frozen pre-window offline logs; restricted-precleanup recovery checkpoint/work/profile are excluded out of band and never in raw/delivery', order: 'archiveEntries is the actual physical order; names are ASCII lexicographic regular-file paths', container: 'one gzip member only; fixed header, no optional fields, MTIME zero; exact deflate stream consumption with CRC32/ISIZE verified; trailing gzip bytes or another member rejected', member: 'USTAR typeflag 0 regular files only, mode 0644, uid/gid 0, mtime 0, uname/gname empty, no link/PAX/GNU extensions; names ≤100B use empty prefix, longer safe paths use strict USTAR prefix ≤155B + slash + name ≤100B, combined safe relative path ≤254B; after payload rounded to 512B, exactly two all-zero 512B end blocks and immediate EOF; payload padding is not an end block', validation: 'parseCleanArchive enforces exact gzip member boundary and exact two-block tar end, and rejects extra zero end blocks, missing end blocks, trailing bytes, directories, links, AppleDouble, PAX/GNU and unsupported gzip headers; manifest deliveryFiles are outside this raw archive' },
    scope: 'PF-C2-NATIVE-OBS-01: actual ten serial loopback cases, received request bytes and safe headers, synthetic local SSE and write/reset records, raw DSH stdout/stderr, loader config and frames, original sink before/after and final bytes, pre/post metadata-only snapshots, policy, frozen plan, listener start descriptor, independent watchdog records/arm acknowledgement and OS pid/port readbacks. Only collected per-case evidence and declared offline logs enter evidence-src. Restricted recovery checkpoint/work/profile/binary caches are out of band under runDir/restricted-precleanup (0700), not in raw.tar.gz or delivery; ordinary verification cannot recompute those excluded bytes. Derived delivery documents are excluded.',
    provenance: parsed.entries.map((e) => ({ path: e.path, source: e.path === 'live-plan.json' ? 'exact frozen plan bytes copied before listener start' : e.path === 'window-start.json' ? 'listener start descriptor emitted after single listener became ready' : e.path === 'window.json' ? 'actual plan/cleanup/snapshot digest binding emitted by this run' : e.path.startsWith('cases/') ? 'actual per-case collected evidence' : e.path === 'completion-evidence.jsonl' ? 'independent final readback of shared completion-evidence file' : e.path.startsWith('snapshots/') ? 'metadata snapshot before listener or after cleanup' : e.path === 'cleanup.json' ? 'window close/cardinality/residue observations' : e.path === 'sandbox-policy.sb' ? 'private sandbox policy given to each sandbox-exec child' : e.path === 'watchdog-final.json' ? 'detached watchdog final record' : e.path === 'watchdog.log.jsonl' ? 'detached watchdog append-only records' : e.path === 'watchdog-arm.json' ? 'watchdog armed acknowledgement' : e.path === 'os-readback-listener.json' ? 'read-only ps/lsof listener observation' : e.path === 'os-readback-post.json' ? 'post-cleanup read-only ps/lsof observation' : 'declared raw evidence-src member collected for this window' })),
    redactionRules: ['request-meta archives only an explicit safe header-name whitelist and never Authorization, x-api-key or proxy-authorization', 'env-whitelist replaces only the synthetic DEEPSEEK_API_KEY placeholder; no real credential is read or stored', 'shared boundaries contribute direct names and lstat metadata only; .credentials.yaml contents are never opened and no shared profile bytes, copied runtime, full environment dump, wide process table, package tree or link target content is archived', 'OS readbacks contain only numeric process metadata (pid/ppid/pgid/comm) for owned PIDs and socket names for the dedicated listener port'],
    exclusionRules: ['READOUT.md, cases.jsonl, isolation.md and manifest.json are generated delivery files outside raw.tar.gz', 'runDir/restricted-precleanup (0700) holds the recovery-only pre-cleanup checkpoint archive/verification/work inventory and is excluded from evidence-src, evidence-final, raw.tar.gz and delivery; temporary work/private profiles/session stores/native caches and shared runtime are not archived; this exclusion is disclosed and not independently recomputable from delivery alone', 'no earlier run, audit, review or delivery receipt is included'],
    planSha256,
    generatedFrom: offlineReplayLabel ? 'OFFLINE-ONLY synthetic test or replay fixture explicitly labeled as such; not a production window and not live evidence' : 'actual bytes from the one authorized window retained in the isolated run directory; no synthetic result substituted',
    archive: { path: docDir + '/' + archiveName, bytes: rawArchiveBytes.length, sha256: sha256(rawArchiveBytes), tarBytes: parsed.tarBytes, tarSha256: parsed.tarSha256, entryCount: parsed.entries.length },
    preCleanupCheckpoint: checkpointMetadata,
    archiveEntries: parsed.entries.map((e) => ({ path: e.path, type: e.type, mode: e.mode, bytes: e.bytes, sha256: e.sha256 })),
    deliveryFiles,
    manifestSelf: { path: docDir + '/manifest.json', includedInArchive: false, hashedByManifest: false, binding: 'The F receipt records the full D commit OID; git object and D tree hash bind this manifest. No self-referential hash is invented.' },
    receiptPath: 'docs/engineering/tasks/交付-PF-C2-NATIVE-OBS-01.md',
    finalCompletionEvidence: { archivePath: 'completion-evidence.jsonl', bytes: finalSinkBytes.length, lines: 2, sha256: sha256(finalSinkBytes), linesCanonicalBytes: 173, records: finalRecords },
    observedCounts: { cases: results.length, requests: cleanup.totalRequests, connections: cleanup.totalConnections, nativeSessions: 10, newCompletionEvidenceLines: 2, optionalConfigChecks: 0, retries: 0, httpViolations: cleanup.httpViolations.length, windowElapsedMs: cleanup.elapsedMs },
    cleanup,
    offlineLogs: (plan.offlineLogs || []).map((x) => ({ archivePath: x.name, bytes: x.bytes, sha256: x.sha256 })),
    sourcesAtSeal: await Promise.all(plan.sources.map(async (s) => ({ path: s.path, bytes: (await hashFileStream(path.join(plan.repo, s.path))).bytes, sha256: (await hashFileStream(path.join(plan.repo, s.path))).sha256 }))),
    inputsAtSeal: await Promise.all(plan.inputs.map(async (s) => ({ path: s.path, bytes: (await hashFileStream(s.path)).bytes, sha256: (await hashFileStream(s.path)).sha256 }))),
  }
  if (offlineReplayLabel) { manifest.offlineReplayOnly = true; manifest.offlineReplayLabel = offlineReplayLabel }
  const manifestText = JSON.stringify(manifest, null, 2) + '\n'
  writeRaw(path.join(finalDir, 'manifest.json'), manifestText)
  const manifestSha256 = sha256Text(manifestText)
  const verified = await verifyEvidenceDirectory(finalDir)
  need(verified.ok === true && verified.verdict === 'pass', 'sealed_evidence_self_verification_failed')
  writeJson(path.join(runDir, 'seal-result.json'), { evidenceDir: finalDir, manifestSha256, archiveSha256: sha256(rawArchiveBytes), verified })
  return { evidenceDir: finalDir, manifestSha256, archiveSha256: sha256(rawArchiveBytes) }
}




function strictJsonLines(buf, code) {
  need(Buffer.isBuffer(buf) && buf.length > 0 && buf[buf.length - 1] === 10, code + '_missing_trailing_newline')
  const text = buf.toString('utf8')
  const lines = text.split('\n'); lines.pop()
  need(lines.length > 0 && lines.every((l) => l.length > 0), code + '_blank_line')
  try { return { lines, values: lines.map((l) => JSON.parse(l)) } } catch { throw new LiveStop(code + '_invalid_json') }
}

export const HARD_ARCHIVED_BUDGETS = Object.freeze({ windowMs: 600000, caseMs: 45000, reserveMs: 30000, maxRequests: 10, maxCases: 10, maxRequestBodyBytes: MAX_REQUEST_BODY_BYTES, maxResponseBodyBytes: MAX_RESPONSE_BODY_BYTES, maxEvidenceBytes: MAX_EVIDENCE_BYTES })

// W9 F02: rebuild header-derived identity from archived whitelisted raw header pairs.
export function validateArchivedRequestHeaders(rawPairs, bodyBytes) {
  // node:http rawHeaders are flattened name/value tokens, but the immutable request
  // metadata records the whitelist as [name, value] pairs. Validate that archived shape.
  need(Array.isArray(rawPairs) && rawPairs.length > 0, 'verify_request_raw_header_pair_shape')
  const seen = new Set(); const byName = new Map(); const pairs = []
  for (const pair of rawPairs) {
    need(Array.isArray(pair) && pair.length === 2, 'verify_request_raw_header_pair_shape')
    const name = pair[0]; const value = pair[1]
    const normalizedName = typeof name === 'string' ? name.toLowerCase() : ''
    need(typeof name === 'string' && name.length > 0 && /^[A-Za-z0-9-]+$/.test(name) && SAFE_HEADER_NAMES.has(normalizedName), 'verify_request_raw_header_name')
    need(typeof value === 'string' && value.length > 0 && value.length <= 16384 && !/[\r\n\u0000]/.test(value), 'verify_request_raw_header_value')
    need(!seen.has(normalizedName), 'verify_request_raw_header_duplicate', normalizedName); seen.add(normalizedName); byName.set(normalizedName, value); pairs.push([normalizedName, value])
  }
  need(!seen.has('authorization') && !seen.has('x-api-key') && !seen.has('proxy-authorization'), 'verify_sensitive_header_archived')
  need(byName.has('host') && byName.has('x-deepseek-harness-session-id'), 'verify_request_identity_headers_missing')
  if (byName.has('content-length')) { const rawLen = byName.get('content-length'); need(/^[0-9]+$/.test(rawLen) && Number(rawLen) === bodyBytes, 'verify_request_content_length_mismatch') }
  return { pairs, hostValues: [byName.get('host')], headerSessionValues: [byName.get('x-deepseek-harness-session-id')], byName }
}

// W9 F02: per-case ranges must be exactly the raw archived files, in collector order.
export function validateSummaryArtifactRanges(summary, archiveMap, prefix) {
  const ordered = ['request.raw', 'request-meta.json', 'stub-sse.raw', 'stub-sse-log.json', 'stdout.raw', 'stderr.raw', 'process.json', 'overlay.yaml', 'loader-config.json', 'loader-frames.raw', 'sink-after.raw']
  const expected = []
  for (const name of ordered) {
    const p = prefix + name; if (!archiveMap.has(p)) continue
    const b = archiveMap.get(p); const lines = countBufferLines(b)
    expected.push({ path: p, bytes: b.length, byteStart: 0, byteEndExclusive: b.length, lineStart: lines > 0 ? 1 : 0, lineEnd: lines, sha256: sha256(b) })
  }
  need(Array.isArray(summary.artifactRanges) && JSON.stringify(summary.artifactRanges) === JSON.stringify(expected), 'verify_artifact_ranges_mismatch', String(summary.caseId))
  return true
}

function strictIsoMs(value) {
  if (typeof value !== 'string') return null
  const ms = Date.parse(value); if (!Number.isFinite(ms)) return null
  return new Date(ms).toISOString() === value ? ms : null
}

// W9 F02: process and request timestamps must be self-consistent and inside the authorized window.
export function validateArchivedCaseTiming(processMeta, requestMeta, cleanup, plan, context = {}) {
  const caseMs = HARD_ARCHIVED_BUDGETS.caseMs
  const start = strictIsoMs(processMeta.startedAt); const close = strictIsoMs(processMeta.closedAt); const reqAt = strictIsoMs(requestMeta.receivedAt)
  const firstListener = strictIsoMs(cleanup.firstListenerAt); const firstLaunch = strictIsoMs(cleanup.firstLaunchAt); const lastClosed = strictIsoMs(cleanup.lastCaseClosedAt); const listenerClosed = strictIsoMs(cleanup.listenerClosedAt)
  need(start !== null && close !== null && reqAt !== null && firstListener !== null && firstLaunch !== null && lastClosed !== null && listenerClosed !== null, 'verify_case_timestamp_shape', context.id)
  need(close >= start && close - start <= caseMs && reqAt >= start && reqAt <= close, 'verify_case_timestamp_close_or_request', context.id)
  need(typeof processMeta.wallDurationMs === 'number' && Number.isFinite(processMeta.wallDurationMs) && processMeta.wallDurationMs >= 0 && processMeta.wallDurationMs <= caseMs && Number.isInteger(processMeta.wallDurationMs), 'verify_case_wall_duration', context.id)
  need(typeof processMeta.monotonicDurationMs === 'number' && Number.isFinite(processMeta.monotonicDurationMs) && processMeta.monotonicDurationMs >= 0 && processMeta.monotonicDurationMs <= caseMs, 'verify_case_monotonic_duration', context.id)
  const closeDelta = close - start
  // F04: wall/monotonic sampling surrounds spawn/close by a few synchronous statements. Only
  // that small sampling tolerance is allowed; the reserve is a whole-window cleanup budget,
  // never permission for a case to claim an extra 30 seconds unrelated to its timestamps.
  const SAMPLING_TOLERANCE_MS = 1000
  need(Math.abs(processMeta.wallDurationMs - closeDelta) <= SAMPLING_TOLERANCE_MS, 'verify_case_wall_duration_disagrees_with_timestamps', context.id)
  need(Math.abs(processMeta.monotonicDurationMs - closeDelta) <= SAMPLING_TOLERANCE_MS, 'verify_case_monotonic_wall_disagrees_with_timestamps', context.id)
  need(Math.abs(processMeta.monotonicDurationMs - processMeta.wallDurationMs) <= 250, 'verify_case_monotonic_wall_divergence', context.id)
  need(start >= firstListener && close <= listenerClosed, 'verify_case_outside_listener_window', context.id)
  if (context.index === 0) need(processMeta.startedAt === cleanup.firstLaunchAt, 'verify_first_case_launch_binding', context.id)
  if (context.previousClosedAt !== undefined && context.previousClosedAt !== null) need(start >= strictIsoMs(context.previousClosedAt), 'verify_case_serial_order', context.id)
  if (context.index === 9) need(processMeta.closedAt === cleanup.lastCaseClosedAt, 'verify_last_case_close_binding', context.id)
  need(typeof requestMeta.monotonicMs === 'number' && Number.isFinite(requestMeta.monotonicMs) && requestMeta.monotonicMs >= 0 && requestMeta.monotonicMs <= plan.budgets.windowMs, 'verify_request_monotonic_timestamp', context.id)
  need(Math.abs((reqAt - firstListener) - requestMeta.monotonicMs) <= 2000, 'verify_request_wall_monotonic_divergence', context.id)
  return { start, close, closeDelta, requestMonotonicMs: requestMeta.monotonicMs }
}

async function validateSealedPathSet(manifest, plan, preSnapshot, manifestKey, planKey, snapshotKey, sourceRelative, checkExternal = false) {
  const m = manifest[manifestKey]; const p = plan[planKey]; const s = preSnapshot[snapshotKey]
  need(Array.isArray(m) && Array.isArray(p) && Array.isArray(s) && m.length > 0 && m.length === p.length && m.length === s.length, 'verify_' + planKey + '_inventory_incomplete')
  const seen = new Set()
  for (let i = 0; i < p.length; i += 1) {
    const pi = p[i]; const mi = m[i]; const si = s[i]
    need(pi && typeof pi.path === 'string' && pi.path.length > 0 && typeof pi.bytes === 'number' && Number.isSafeInteger(pi.bytes) && pi.bytes >= 0 && typeof pi.sha256 === 'string' && /^[0-9a-f]{64}$/.test(pi.sha256) && !seen.has(pi.path), 'verify_' + planKey + '_plan_entry', String(i))
    if (sourceRelative) need(isSafeRelName(pi.path), 'verify_' + planKey + '_plan_path', pi.path); else need(path.isAbsolute(pi.path), 'verify_' + planKey + '_plan_path', pi.path)
    seen.add(pi.path)
    need(mi && JSON.stringify(mi) === JSON.stringify({ path: pi.path, bytes: pi.bytes, sha256: pi.sha256 }), 'verify_' + planKey + '_manifest_mismatch', pi.path)
    need(si && si.path === pi.path && si.bytes === pi.bytes && si.sha256 === pi.sha256, 'verify_' + planKey + '_snapshot_mismatch', pi.path)
    if (sourceRelative || checkExternal) {
      let got; try { got = await hashFileStream(sourceRelative ? path.join(REPO_GUESS, pi.path) : pi.path) } catch { throw new LiveStop('verify_' + planKey + '_actual_file_unreadable', pi.path) }
      need(got.bytes === pi.bytes && got.sha256 === pi.sha256, 'verify_' + planKey + '_bytes_drift', pi.path)
    }
  }
  return true
}

// F04: check the recorded socket write handoff/callback facts and returned bytes against the
// independently recomputed fixture chunks. Kernel transport byte counters need not equal chunk
// lengths (headers/stream buffering are included), but must advance monotonically and chain.
export function finalizeStubResponseLog(log, sentChunks) {
  if (!log || typeof log !== 'object' || Array.isArray(log) || !Array.isArray(log.writeCalls)) throw new Error('STUB_RESPONSE_LOG_INVALID')
  const raw = Buffer.concat(Array.isArray(sentChunks) ? sentChunks.map((b) => Buffer.from(b)) : [])
  const { sentChunks: _ignored, ...rest } = log
  return { ...rest, writeCalls: rest.writeCalls.map((w) => ({ ...w })), sentBytes: raw.length, sentSha256: sha256(raw), consumedView: raw.toString('utf8') }
}
function settleStubResponse(log, outcome, at) {
  log.settledAt = at
  log.responseOutcome = outcome
}
export function validateArchivedSseWrites(sseLog, sseBuf, fixture, id) {
  need(sseLog && sseLog.status === 200 && sseLog.mode === fixture.mode && Array.isArray(sseLog.writeCalls) && sseLog.writeCalls.length === fixture.chunks.length, 'verify_stub_sse_log_shape', id)
  need(strictIsoMs(sseLog.startedAt) !== null, 'verify_stub_started_at', id)
  need(sseLog.sentBytes === sseBuf.length && sseLog.sentSha256 === sha256(sseBuf) && sseLog.consumedView === sseBuf.toString('utf8'), 'verify_stub_sent_bytes_binding', id)
  need(strictIsoMs(sseLog.settledAt) !== null && typeof sseLog.responseOutcome === 'string', 'verify_stub_settlement_shape', id)
  let offset = 0; let previousAfter = 0
  for (let j = 0; j < fixture.chunks.length; j += 1) {
    const chunk = fixture.chunks[j]; const wc = sseLog.writeCalls[j]
    need(wc.seq === j + 1 && wc.method === 'write' && wc.bytes === chunk.length && wc.sha256 === sha256(chunk) && sseBuf.subarray(offset, offset + chunk.length).equals(chunk), 'verify_stub_write_call_mismatch', id)
    need(wc.callback === true && wc.writeReturn === true, 'verify_stub_write_callback_not_confirmed', id + ':' + (j + 1))
    need(typeof wc.monotonicMs === 'number' && Number.isFinite(wc.monotonicMs) && wc.monotonicMs >= 0 && strictIsoMs(wc.handedAt) !== null && strictIsoMs(wc.callbackAt) !== null, 'verify_stub_write_timing_shape', id + ':' + (j + 1))
    need(strictIsoMs(wc.callbackAt) >= strictIsoMs(wc.handedAt), 'verify_stub_write_callback_before_handoff', id + ':' + (j + 1))
    need(Number.isSafeInteger(wc.transportBytesWrittenBefore) && wc.transportBytesWrittenBefore === previousAfter && Number.isSafeInteger(wc.transportBytesWrittenAfter) && wc.transportBytesWrittenAfter > wc.transportBytesWrittenBefore, 'verify_stub_write_transport_chain', id + ':' + (j + 1))
    previousAfter = wc.transportBytesWrittenAfter; offset += chunk.length
  }
  need(offset === sseBuf.length, 'verify_stub_write_total_mismatch', id)
  if (id === 'CUT') need(sseLog.resetScheduled === true && strictIsoMs(sseLog.destroyedAt) !== null && sseLog.completedAt === null && sseLog.responseOutcome === 'cut_reset' && strictIsoMs(sseLog.settledAt) >= strictIsoMs(sseLog.destroyedAt), 'verify_cut_reset_not_in_raw_log', id)
  else need(sseLog.resetScheduled === false && sseLog.destroyedAt === null && sseLog.responseOutcome === 'completed' && strictIsoMs(sseLog.completedAt) !== null && sseLog.completedAt === sseLog.settledAt, 'verify_noncut_completion_missing', id)
  return true
}

// F03: the iterator terminal reason is derived from independently observed terminal flags.
export function deriveArchivedLoaderTerminalReason(observation) {
  need(observation && typeof observation === 'object' && !Array.isArray(observation), 'verify_loader_terminal_observation_shape')
  const { iteratorThrew, iteratorReturnedEarly, iteratorDone } = observation
  need(typeof iteratorThrew === 'boolean' && typeof iteratorReturnedEarly === 'boolean' && typeof iteratorDone === 'boolean', 'verify_loader_terminal_flags_shape')
  if (iteratorThrew) {
    need(iteratorDone === true && iteratorReturnedEarly === false && typeof observation.streamErrorCode === 'string' && observation.streamErrorCode.length > 0, 'verify_loader_throw_terminal_flags')
    return 'throw'
  }
  if (iteratorReturnedEarly) {
    need(iteratorDone === false, 'verify_loader_return_terminal_flags')
    return 'return'
  }
  need(iteratorDone === true, 'verify_loader_done_terminal_flags')
  return 'done'
}
// F03: bind raw channel frames and their JSON projection/copies to one strict parsed record.
export function validateArchivedLoaderFrames(lfBuf, lfJson, loadedFrame, telemetry, plan, cfgBuf, processMeta, listenerPid, id) {
  const parsedRaw = strictJsonLines(lfBuf, 'verify_loader_frames')
  need(parsedRaw.values.every((f) => f && f.v === 1), 'verify_loader_frame_version', id)
  need(lfJson && lfJson.caseId === id && lfJson.frameCount === parsedRaw.values.length && lfJson.rawBytes === lfBuf.length && lfJson.rawSha256 === sha256(lfBuf) && JSON.stringify(lfJson.frames) === JSON.stringify(parsedRaw.values), 'verify_loader_frames_projection_mismatch', id)
  need(parsedRaw.values.length === 3 && parsedRaw.values.map((f) => f.kind).join(',') === 'hello,loaded,observation', 'verify_loader_frame_cardinality', id)
  const [hello, rawLoaded, observationFrame] = parsedRaw.values
  const cfgSha = sha256(cfgBuf)
  const loaderUrl = pathToFileURL(path.join(plan.repo, 'scripts', 'c2-native-loader.mjs')).href
  const runtimeUrl = pathToFileURL(plan.install.runtimePath).href
  need(hello.windowId === plan.windowId && hello.caseId === id && hello.pid === processMeta.pid && hello.ppid === listenerPid && typeof hello.node === 'string' && hello.node.length > 0 && hello.execPath === processMeta.executable && hello.loaderUrl === loaderUrl && hello.runtimeUrl === runtimeUrl && hello.configSha256 === cfgSha, 'verify_loader_hello_full_identity', id)
  need(rawLoaded.kind === 'loaded' && rawLoaded.windowId === plan.windowId && rawLoaded.caseId === id && rawLoaded.pid === processMeta.pid && rawLoaded.url === runtimeUrl && rawLoaded.originalSha256 === plan.install.runtimeSha256 && typeof rawLoaded.loadedSha256 === 'string' && /^[0-9a-f]{64}$/.test(rawLoaded.loadedSha256) && rawLoaded.loadedSha256 !== '0'.repeat(64), 'verify_loader_loaded_full_identity', id)
  need(rawLoaded.anchorCounts && rawLoaded.anchorCounts.identity === 1 && rawLoaded.anchorCounts.fetch === 1 && rawLoaded.anchorCounts.translate === 1 && JSON.stringify(loadedFrame) === JSON.stringify(rawLoaded), 'verify_loader_loaded_copy_mismatch', id)
  need(observationFrame.kind === 'observation' && observationFrame.observation && observationFrame.observation.windowId === plan.windowId && observationFrame.observation.caseId === id && observationFrame.observation.pid === processMeta.pid, 'verify_observation_frame_identity', id)
  need(observationFrame.reason === deriveArchivedLoaderTerminalReason(observationFrame.observation), 'verify_observation_terminal_reason', id)
  const telemetryKeys = ['loaderUrl', 'runtimeUrl', 'loadedUrl', 'loadedCount', 'originalSha256', 'loadedSha256', 'anchorCounts', 'hookHits', 'identityCount', 'fetchCount', 'translateCount', 'configSha256', 'protocolViolation', 'channelError']
  need(JSON.stringify(Object.keys(telemetry)) === JSON.stringify(telemetryKeys), 'verify_loader_telemetry_fields', id)
  need(JSON.stringify(telemetry) === JSON.stringify(observationFrame.telemetry), 'verify_loader_telemetry_copy_mismatch', id)
  need(telemetry.loaderUrl === loaderUrl && telemetry.runtimeUrl === runtimeUrl && telemetry.loadedUrl === runtimeUrl && telemetry.loadedCount === 1 && telemetry.originalSha256 === plan.install.runtimeSha256 && telemetry.loadedSha256 === rawLoaded.loadedSha256 && JSON.stringify(telemetry.anchorCounts) === JSON.stringify(rawLoaded.anchorCounts), 'verify_loader_telemetry_source_binding', id)
  need(JSON.stringify(telemetry.hookHits) === JSON.stringify({ identity: 1, fetch: 1, translate: 1 }) && telemetry.identityCount === 1 && telemetry.fetchCount === 1 && telemetry.translateCount === 1 && telemetry.configSha256 === cfgSha && telemetry.protocolViolation === null && telemetry.channelError === null, 'verify_loader_telemetry', id)
  return { observationFrame, rawLoaded, hello }
}

export function validateArchivedSinkError(error, id = 'SINK') {
  const code = 'verify_sink_gate_receipt_and_failure_counts'
  const reject = () => need(false, code, id)
  try {
    need(error !== null && typeof error === 'object' && !Array.isArray(error), code, id)
    // W20 F08: reject exotic objects before inspecting them. Never invoke getters,
    // proxy traps or inherited accessors merely to decide whether an error is plain data.
    if (isProxy(error)) reject()
    const proto = Object.getPrototypeOf(error)
    need(proto === Object.prototype || proto === null, code, id)
    const keys = Reflect.ownKeys(error)
    need(keys.length === 3 && keys.every((k) => typeof k === 'string') && JSON.stringify(keys.slice().sort()) === JSON.stringify(['code', 'message', 'name']), code, id)
    const data = {}
    for (const k of keys) {
      const d = Object.getOwnPropertyDescriptor(error, k)
      need(d && Object.hasOwn(d, 'value') && d.get === undefined && d.set === undefined && d.enumerable === true, code, id)
      data[k] = d.value
    }
    need(data.name === 'Error' && data.message === 'Completion evidence rejected: storage failure' && data.code === null, code, id)
  } catch (errorInspectionFailure) {
    if (errorInspectionFailure instanceof LiveStop) throw errorInspectionFailure
    reject()
  }
}

const ARCHIVED_OBSERVATION_KEYS = [
  'abortedAtDone', 'abortedAtFinish', 'abortedAtSend', 'attempt', 'candidateCount', 'caseId',
  'fetchCount', 'finishCount', 'finishPulled', 'finishReasonKind', 'identityCount',
  'iteratorDone', 'iteratorReturnedEarly', 'iteratorThrew', 'method',
  'nativeBodyLength', 'nativeBodySha256', 'nativeFetchBodyKind', 'nativeHeaderSessionValues',
  'observedTrajectory', 'optionsSessionIdAtDone', 'optionsSessionIdAtFinish', 'optionsSessionIdAtSend',
  'originalRequestIdentitySessionId', 'pid', 'purposePresent', 'purposeValue',
  'requestIdentitySessionId', 'sidObservation', 'streamErrorCode', 'translateCount', 'url',
  'version', 'watcherError', 'windowId',
]

export function validateArchivedObservationFinishSampling(observation, opening, id) {
  const code = 'verify_observation_identity_options_abort_exact'
  need(observation !== null && typeof observation === 'object' && !Array.isArray(observation), code, id + ':shape')
  need(JSON.stringify(Object.keys(observation).sort()) === JSON.stringify(ARCHIVED_OBSERVATION_KEYS), code, id + ':shape')
  need(observation.version === 1 && observation.attempt === 1 && observation.identityCount === 1 && observation.translateCount === 1 && observation.fetchCount === 1 && observation.method === 'POST' && observation.purposePresent === false && observation.purposeValue === null && observation.nativeFetchBodyKind === 'string' && observation.iteratorReturnedEarly === false && observation.iteratorDone === true && observation.originalRequestIdentitySessionId === opening && observation.optionsSessionIdAtSend === opening && observation.optionsSessionIdAtDone === opening && observation.abortedAtSend === false && observation.abortedAtDone === false && Array.isArray(observation.nativeHeaderSessionValues) && observation.nativeHeaderSessionValues.length === 1 && observation.nativeHeaderSessionValues[0] === opening, code, id + ':common')
  if (id !== 'BAD' && id !== 'EOF' && id !== 'CUT') {
    need(observation.finishCount === 1 && observation.finishPulled === true && observation.finishReasonKind === 'stop' && observation.optionsSessionIdAtFinish === opening && observation.abortedAtFinish === false && Array.isArray(observation.observedTrajectory) && observation.observedTrajectory.includes('finish:stop'), code, id + ':finish')
  } else {
    need(observation.finishCount === 0 && observation.finishPulled === false && observation.finishReasonKind === null && observation.candidateCount === 0 && observation.optionsSessionIdAtFinish === null && observation.abortedAtFinish === null && Array.isArray(observation.observedTrajectory) && !observation.observedTrajectory.some((t) => typeof t === 'string' && t.startsWith('finish:')), code, id + ':no_finish_sample')
  }
}

// W20 F01 + W20-R2 P2-1/P2-2 optional opt-in verifier: requires the original restricted directory
// and optionally binds the archived live-plan/plan-sha256 and pre-cleanup-only allowlist to caller-supplied
// frozen expectedPlan / expectedPlanSha256.
export async function verifyRestrictedPreCleanupCheckpoint(args) {
  const { runDir, evidenceDir = path.join(runDir || '', 'evidence-final'), windowId, expectedPlan = null, expectedPlanSha256 = null } = args || {}
  need(typeof runDir === 'string' && path.isAbsolute(runDir) && typeof windowId === 'string' && windowId.length > 0, 'restricted_checkpoint_args')
  const d = path.join(runDir, 'restricted-precleanup')
  const st = fs.lstatSync(d)
  need(st.isDirectory() && !st.isSymbolicLink() && (st.mode & 0o777) === 0o700, 'restricted_checkpoint_directory_mode')
  const archivePath = path.join(d, 'pre-cleanup-checkpoint.tar.gz'), verificationPath = path.join(d, 'pre-cleanup-checkpoint-verification.json'), inventoryPath = path.join(d, 'work-inventory.json')
  for (const p of [archivePath, verificationPath, inventoryPath]) { const x = fs.lstatSync(p); need(x.isFile() && !x.isSymbolicLink() && (x.mode & 0o777) === 0o600, 'restricted_checkpoint_file_mode') }
  const ab = fs.readFileSync(archivePath), vb = fs.readFileSync(verificationPath), ib = fs.readFileSync(inventoryPath)
  let v, inv; try { v = JSON.parse(vb.toString('utf8')); inv = JSON.parse(ib.toString('utf8')) } catch { throw new LiveStop('restricted_checkpoint_json_invalid') }
  need(v.schemaVersion === 1 && v.kind === 'pf-c2-pre-cleanup-checkpoint-verification-v1' && v.windowId === windowId && strictIsoMs(v.createdAt) !== null && v.status === 'verified' && v.mismatchCount === 0 && v.archivePath === 'pre-cleanup-checkpoint.tar.gz' && v.verificationPath === 'pre-cleanup-checkpoint-verification.json' && v.includesCompleteCurrentWork === false, 'restricted_checkpoint_verification_fields')
  const p = parseCleanArchive(ab)
  need(v.archiveBytes === ab.length && v.archiveSha256 === sha256(ab) && v.tarBytes === p.tarBytes && v.tarSha256 === p.tarSha256 && v.memberCount === p.entries.length, 'restricted_checkpoint_digest_mismatch')
  const members = p.entries.map((e) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 }))
  need(Array.isArray(v.memberInventory) && JSON.stringify(v.memberInventory) === JSON.stringify(members), 'restricted_checkpoint_member_inventory_mismatch')
  for (const e of p.entries) {
    need(e.path.startsWith('evidence-src/') && !e.path.startsWith('restricted-precleanup/') && !e.path.startsWith('evidence-final/') && !e.path.startsWith('evidence-src/pre-cleanup-') && !e.path.startsWith('evidence-src/restricted-precleanup/'), 'restricted_checkpoint_unexpected_member', e.path)
  }
  const wi = p.entries.filter((e) => e.path.startsWith('work/')).map((e) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 }))
  need(wi.length === 0, 'restricted_checkpoint_work_archived')
  need(JSON.stringify(Object.keys(inv)) === JSON.stringify(['schemaVersion', 'kind', 'windowId', 'workInventory']) && inv.schemaVersion === 1 && inv.kind === 'pf-c2-pre-cleanup-work-inventory-v1' && inv.windowId === windowId && JSON.stringify(inv.workInventory) === JSON.stringify(wi), 'restricted_checkpoint_work_inventory_mismatch')
  need(v.workFileCount === 0 && p.entries.filter((e) => e.path.startsWith('evidence-src/')).length === v.evidenceSrcFileCount, 'restricted_checkpoint_member_counts')
  const planEntry = p.entries.find((e) => e.path === 'evidence-src/live-plan.json')
  need(Boolean(planEntry), 'restricted_checkpoint_plan_missing')
  let checkpointPlan; try { checkpointPlan = JSON.parse(planEntry.data.toString('utf8')) } catch { throw new LiveStop('restricted_checkpoint_plan_invalid') }
  need(checkpointPlan && checkpointPlan.windowId === windowId, 'restricted_checkpoint_plan_window_mismatch')
  const embeddedPlanSha256 = sha256(planEntry.data)
  const planShaEntry = p.entries.find((e) => e.path === 'evidence-src/plan-sha256.txt')
  need(Boolean(planShaEntry) && planShaEntry.data.toString('utf8') === embeddedPlanSha256 + '\n', 'restricted_checkpoint_plan_sha_mismatch')
  const entryPaths = p.entries.map((e) => e.path)
  if (expectedPlanSha256 !== null && expectedPlanSha256 !== undefined) {
    need(typeof expectedPlanSha256 === 'string' && /^[0-9a-f]{64}$/.test(expectedPlanSha256) && embeddedPlanSha256 === expectedPlanSha256 && planShaEntry.data.toString('utf8') === expectedPlanSha256 + '\n', 'restricted_checkpoint_expected_plan_sha_mismatch')
  }
  if (expectedPlan !== null && expectedPlan !== undefined) {
    need(typeof expectedPlan === 'object' && !Array.isArray(expectedPlan), 'restricted_checkpoint_expected_plan_invalid')
    need(expectedPlan.windowId === windowId, 'restricted_checkpoint_expected_plan_window_mismatch')
    need(JSON.stringify(checkpointPlan) === JSON.stringify(expectedPlan), 'restricted_checkpoint_expected_plan_mismatch')
    validatePreCleanupCheckpointMemberAllowlist(entryPaths, expectedPlan)
  }
  validatePreCleanupCheckpointMemberAllowlist(entryPaths, checkpointPlan)
  if (evidenceDir && fs.existsSync(path.join(evidenceDir, 'manifest.json'))) {
    let manifestDoc
    try { manifestDoc = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'manifest.json'), 'utf8')) } catch { throw new LiveStop('restricted_checkpoint_manifest_invalid') }
    need(manifestDoc && manifestDoc.windowId === windowId, 'restricted_checkpoint_manifest_window_mismatch')
  }
  if (evidenceDir && fs.existsSync(path.join(evidenceDir, 'raw.tar.gz'))) {
    const outer = parseCleanArchive(fs.readFileSync(path.join(evidenceDir, 'raw.tar.gz'))); const om = new Map(outer.entries.map((e) => [e.path, e.data]))
    need(!outer.entries.some((e) => e.path.startsWith('work/') || e.path.startsWith('restricted-precleanup/') || e.path.startsWith('pre-cleanup-') || e.path.endsWith('.node')), 'restricted_checkpoint_leaked_to_delivery')
    for (const e of p.entries) {
      const rel = e.path.slice('evidence-src/'.length)
      const outerBytes = om.get(rel)
      need(Boolean(outerBytes) && outerBytes.equals(e.data), 'restricted_checkpoint_stable_member_mismatch', rel)
    }
  }
  return { ok: true, verdict: 'restricted_checkpoint_internally_consistent', windowId, directory: d, mode: '0700', memberCount: p.entries.length, workFileCount: 0, includesCompleteCurrentWork: false, evidenceSrcFileCount: v.evidenceSrcFileCount, archiveBytes: ab.length, archiveSha256: sha256(ab), verificationSha256: sha256(vb), workInventorySha256: sha256(ib), embeddedPlanSha256, limits: 'Checkpoint and verification are jointly writable self-description of safe evidence-src raw collection only (work/profiles/session stores/native caches excluded); this optional check does not establish an external trusted anchor or prove live history.' }
}

export async function verifyEvidenceDirectory(evidenceDir, options = {}) {
  need(options !== null && typeof options === 'object' && !Array.isArray(options), 'verify_options_shape')
  const externalOriginalCrossCheck = options.checkExternalOriginals === true
  need(options.checkExternalOriginals === undefined || typeof options.checkExternalOriginals === 'boolean', 'verify_options_external_cross_check')

  const E = path.resolve(evidenceDir)
  const manifestBytes = fs.readFileSync(path.join(E, 'manifest.json'))
  let manifest
  try { manifest = JSON.parse(manifestBytes.toString('utf8')) } catch { throw new LiveStop('verify_manifest_invalid_json') }
  need(manifest && manifest.kind === 'pf-c2-native-obs-01-evidence-manifest-v1' && manifest.schemaVersion === 1 && manifest.taskId === 'PF-C2-NATIVE-OBS-01' && manifest.status === 'READY_FOR_REVIEW' && typeof manifest.windowId === 'string' && manifest.windowId.length > 0 && typeof manifest.baselineCommit === 'string' && /^[0-9a-f]{40}$/.test(manifest.baselineCommit) && typeof manifest.baselineTree === 'string' && /^[0-9a-f]{40}$/.test(manifest.baselineTree), 'verify_manifest_identity')
  const docDir = 'docs/engineering/evidence/PF-C2-NATIVE-OBS-01'
  const codeFiles = ['scripts/c2-native-observer.ts', 'scripts/c2-native-loader.mjs', 'scripts/c2-native-harness.mjs', 'tests/c2-native-observer.test.ts']
  const expectedDocs = ['READOUT.md', 'cases.jsonl', 'isolation.md', 'raw.tar.gz']
  const rawPath = path.join(E, 'raw.tar.gz')
  const rawBytes = fs.readFileSync(rawPath)
  need(manifest.archive && manifest.archive.path === docDir + '/raw.tar.gz' && manifest.archive.bytes === rawBytes.length && manifest.archive.sha256 === sha256(rawBytes), 'verify_archive_digest_mismatch')
  const parsedArchive = parseCleanArchive(rawBytes)
  need(manifest.archive.tarBytes === parsedArchive.tarBytes && manifest.archive.tarSha256 === parsedArchive.tarSha256 && manifest.archive.entryCount === parsedArchive.entries.length, 'verify_archive_shape_mismatch')
  const archiveMap = new Map(parsedArchive.entries.map((e) => [e.path, e.data]))
  const actualEntries = parsedArchive.entries.map((e) => ({ path: e.path, type: e.type, mode: e.mode, bytes: e.bytes, sha256: e.sha256 }))
  need(Array.isArray(manifest.archiveEntries) && JSON.stringify(manifest.archiveEntries) === JSON.stringify(actualEntries), 'verify_manifest_archive_entries_mismatch')
  need(manifest.format && manifest.format.version === 'pf-c2-raw-evidence-ustar-v1' && typeof manifest.format.scope === 'string' && typeof manifest.format.order === 'string' && typeof manifest.scope === 'string' && Array.isArray(manifest.redactionRules) && manifest.redactionRules.length > 0 && Array.isArray(manifest.exclusionRules) && manifest.exclusionRules.length > 0, 'verify_manifest_raw_format_and_rules')
  need(Array.isArray(manifest.provenance) && manifest.provenance.length === parsedArchive.entries.length && manifest.provenance.every((x, i) => x && x.path === parsedArchive.entries[i].path && typeof x.source === 'string' && x.source.length > 0), 'verify_manifest_provenance')
  need(['READOUT.md', 'cases.jsonl', 'isolation.md', 'manifest.json'].every((n) => !archiveMap.has(n)), 'verify_derived_delivery_file_archived_as_raw')
  need(manifest.manifestSelf && manifest.manifestSelf.path === docDir + '/manifest.json' && manifest.manifestSelf.includedInArchive === false && manifest.manifestSelf.hashedByManifest === false, 'verify_manifest_self_contract')
  for (const required of ['live-plan.json', 'plan-sha256.txt', 'window-start.json', 'completion-evidence.jsonl', 'window.json', 'cleanup.json', 'snapshots/pre.json', 'snapshots/post.json', 'sandbox-policy.sb', 'watchdog-final.json', 'watchdog.log.jsonl', 'watchdog-arm.json', 'os-readback-listener.json', 'os-readback-post.json']) need(archiveMap.has(required), 'verify_archive_required_member_missing', required)
  const allowedDocSet = new Set(expectedDocs.map((n) => docDir + '/' + n))
  const expectedDeliverySet = new Set([...codeFiles, ...allowedDocSet])
  need(manifest.deliveryFiles.length === expectedDeliverySet.size, 'verify_manifest_delivery_count')
  const seenDelivery = new Set()
  for (const d of manifest.deliveryFiles) {
    need(expectedDeliverySet.has(d.path) && !seenDelivery.has(d.path), 'verify_manifest_delivery_path_unexpected', d.path)
    seenDelivery.add(d.path)
    let actualPath
    if (d.path.startsWith(docDir + '/')) actualPath = path.join(E, d.path.slice(docDir.length + 1))
    else actualPath = path.join(REPO_GUESS, d.path)
    let got; try { got = await hashFileStream(actualPath) } catch { throw new LiveStop('verify_delivery_file_missing', d.path) }
    need(got.bytes === d.bytes && got.sha256 === d.sha256, 'verify_delivery_file_hash_mismatch', d.path)
  }
  need(manifest.receiptPath === 'docs/engineering/tasks/交付-PF-C2-NATIVE-OBS-01.md', 'verify_receipt_path')
  const windowJson = JSON.parse(archiveMap.get('window.json').toString('utf8'))
  const cleanup = JSON.parse(archiveMap.get('cleanup.json').toString('utf8'))
  const archivedPlanBytes = archiveMap.get('live-plan.json')
  const archivedPlan = JSON.parse(archivedPlanBytes.toString('utf8'))
  need(manifest.planSha256 === sha256(archivedPlanBytes) && archiveMap.get('plan-sha256.txt').toString('utf8') === manifest.planSha256 + '\n' && JSON.stringify(windowJson.plan) === JSON.stringify(archivedPlan), 'verify_archived_plan_hash_and_equality')
  need(JSON.stringify(archivedPlan.budgets) === JSON.stringify(HARD_ARCHIVED_BUDGETS), 'verify_archived_plan_budgets_not_exact')
  validateRawArchiveMemberAllowlist(parsedArchive.entries.map((e) => e.path), archivedPlan)
  need(archivedPlan.revocationPath === expectedRevocationPath(archivedPlan), 'verify_archived_plan_revocation_path')
  const archivedStart = JSON.parse(archiveMap.get('window-start.json').toString('utf8'))
  need(archivedStart.revocationPath === archivedPlan.revocationPath && archivedStart.revocationAbsentBeforeListener === true, 'verify_revocation_check_evidence_binding')
  need(archivedStart.windowId === manifest.windowId && archivedStart.firstListenerAt === cleanup.firstListenerAt && archivedStart.authorization.firstLaunchLatest === archivedPlan.authorization.firstLaunchLatest && archivedStart.authorization.endLatest === archivedPlan.authorization.endLatest, 'verify_archived_window_start_binding')
  need(archivedStart.windowId === archivedPlan.windowId && JSON.stringify(archivedStart.authorization) === JSON.stringify(archivedPlan.authorization) && JSON.stringify(archivedStart.budgets) === JSON.stringify(HARD_ARCHIVED_BUDGETS) && archivedStart.port === cleanup.listenerPort && archivedStart.listenerPid === cleanup.listenerPid && archivedStart.expectedUrl === 'http://127.0.0.1:' + cleanup.listenerPort + '/v1/messages' && archivedStart.parentUmask === '0077', 'verify_window_start_complete_freeze_binding')
  need(JSON.stringify(archivedStart.authorization) === JSON.stringify(cleanup.authorization) && JSON.stringify(archivedPlan.authorization) === JSON.stringify(cleanup.authorization), 'verify_authorization_binding')
  need(windowJson.planSha256 === manifest.planSha256 && windowJson.plan.windowId === manifest.windowId && windowJson.plan.base.commit === manifest.baselineCommit && windowJson.plan.base.tree === manifest.baselineTree, 'verify_window_plan_binding')
  need(JSON.stringify(windowJson.cleanup) === JSON.stringify(cleanup) && JSON.stringify(manifest.cleanup) === JSON.stringify(cleanup), 'verify_cleanup_binding')
  need(cleanup.windowId === archivedPlan.windowId && manifest.windowId === archivedPlan.windowId && manifest.planSha256 === windowJson.planSha256, 'verify_cleanup_window_id_binding')
  need(cleanup.totalRequests === 10 && cleanup.totalConnections === 10 && cleanup.httpViolations.length === 0 && cleanup.listenerClosed === true && cleanup.temporaryWorkDirectoryRemoved === true && cleanup.snapshotsEqual === true && cleanup.processGroupsGoneAfterWindow.length === 10 && cleanup.processGroupsGoneAfterWindow.every((g) => g.groupGone === true), 'verify_cleanup_readings_unexpected')
  need(typeof cleanup.elapsedMs === 'number' && cleanup.elapsedMs >= 0 && cleanup.elapsedMs <= 600000, 'verify_window_elapsed_out_of_budget')
  need(Date.parse(cleanup.firstListenerAt) <= Date.parse(cleanup.firstLaunchAt) && Date.parse(cleanup.firstLaunchAt) <= Date.parse(cleanup.lastCaseClosedAt) && Date.parse(cleanup.lastCaseClosedAt) <= Date.parse(cleanup.windowEnd), 'verify_window_time_order')
  need(JSON.stringify(cleanup.budgets) === JSON.stringify(HARD_ARCHIVED_BUDGETS) && cleanup.firstListenerAt === archivedStart.firstListenerAt, 'verify_cleanup_frozen_budget_or_start_mismatch')
  need(Math.abs(cleanup.elapsedMs - (Date.parse(cleanup.windowEnd) - Date.parse(cleanup.firstListenerAt))) <= 250, 'verify_window_elapsed_wall_monotonic_divergence')
  need(cleanup.elapsedMs >= (Date.parse(cleanup.lastCaseClosedAt) - Date.parse(cleanup.firstLaunchAt)) - 250, 'verify_window_elapsed_less_than_cases')
  need(typeof cleanup.removedTemporary === 'string' && path.isAbsolute(cleanup.removedTemporary) && path.basename(cleanup.removedTemporary) === 'work', 'verify_cleanup_work_path_invalid')
  const archivedRunDir = path.dirname(cleanup.removedTemporary)
  need(path.dirname(archivedRunDir) === archivedPlan.isolationRoot, 'verify_cleanup_run_dir_outside_isolation_root')
  if (typeof archivedPlan.runDirName === 'string') need(path.basename(archivedRunDir) === archivedPlan.runDirName, 'verify_cleanup_run_dir_name_mismatch')
  need(Date.parse(cleanup.firstLaunchAt) <= Date.parse(cleanup.authorization.firstLaunchLatest) && Date.parse(cleanup.windowEnd) <= Date.parse(cleanup.authorization.endLatest), 'verify_authorized_deadline_exceeded')
  const preSnapshot = JSON.parse(archiveMap.get('snapshots/pre.json').toString('utf8'))
  const postSnapshot = JSON.parse(archiveMap.get('snapshots/post.json').toString('utf8'))
  need(archivedStart.parentUmask === '0077' && cleanup.parentUmask === '0077' && preSnapshot.platform && preSnapshot.platform.umask === '0077' && postSnapshot.platform && postSnapshot.platform.umask === '0077', 'verify_effective_umask_not_private')
  need(windowJson.preSnapshotSha256 === sha256(archiveMap.get('snapshots/pre.json')) && windowJson.postSnapshotSha256 === sha256(archiveMap.get('snapshots/post.json')), 'verify_snapshot_digest_binding')
  need(compareSnapshots(preSnapshot, postSnapshot), 'verify_snapshot_changed')
  validateSharedMetadataSnapshotEvidence(archivedPlan, preSnapshot.sharedMetadata)
  validateSharedMetadataSnapshotEvidence(archivedPlan, postSnapshot.sharedMetadata)
  // F03: OS-level watchdog and local process/port readbacks are bound to the cleaned window.
  // These are facts recorded by the live path; the independent verifier recomputes their verdicts.
  need(typeof cleanup.listenerClosedAt === 'string' && Date.parse(cleanup.firstListenerAt) <= Date.parse(cleanup.firstLaunchAt) && Date.parse(cleanup.firstLaunchAt) <= Date.parse(cleanup.lastCaseClosedAt) && Date.parse(cleanup.lastCaseClosedAt) <= Date.parse(cleanup.listenerClosedAt) && Date.parse(cleanup.listenerClosedAt) <= Date.parse(cleanup.windowEnd), 'verify_listener_close_time_order')
  need(cleanup.revocationPath === archivedPlan.revocationPath && Number.isSafeInteger(cleanup.listenerPid) && cleanup.listenerPid > 1 && Number.isSafeInteger(cleanup.listenerPort) && cleanup.listenerPort > 0 && cleanup.listenerPort === archivedStart.port, 'verify_listener_identity_and_revocation_binding')
  need(archiveMap.get('sandbox-policy.sb').toString('utf8') === makeSandboxPolicy(cleanup.listenerPort), 'verify_sandbox_policy_listener_port_mismatch')
  // W19 F01: restricted recovery material is deliberately outside delivery. Ordinary
  // verification checks only the honest exclusion metadata and never reads that directory.
  const cpManifest = manifest.preCleanupCheckpoint
  need(cpManifest && JSON.stringify(Object.keys(cpManifest)) === JSON.stringify(['retainedInRestrictedOutOfBand', 'directory', 'archivePath', 'verificationPath', 'workInventoryPath', 'archivedInRaw', 'includedInDeliveryFiles', 'independentlyRecomputableFromDelivery', 'presentAtSeal', 'verificationSha256', 'archiveSha256', 'archiveBytes', 'memberCount', 'meaning']) && cpManifest.retainedInRestrictedOutOfBand === true && cpManifest.directory === 'restricted-precleanup' && cpManifest.archivePath === 'restricted-precleanup/pre-cleanup-checkpoint.tar.gz' && cpManifest.verificationPath === 'restricted-precleanup/pre-cleanup-checkpoint-verification.json' && cpManifest.workInventoryPath === 'restricted-precleanup/work-inventory.json' && cpManifest.archivedInRaw === false && cpManifest.includedInDeliveryFiles === false && cpManifest.independentlyRecomputableFromDelivery === false && typeof cpManifest.meaning === 'string' && cpManifest.meaning.length > 0, 'verify_checkpoint_manifest_binding')
  need(cpManifest.presentAtSeal === true ? typeof cpManifest.verificationSha256 === 'string' && /^[0-9a-f]{64}$/.test(cpManifest.verificationSha256) && typeof cpManifest.archiveSha256 === 'string' && /^[0-9a-f]{64}$/.test(cpManifest.archiveSha256) && Number.isSafeInteger(cpManifest.archiveBytes) && cpManifest.archiveBytes > 0 && Number.isSafeInteger(cpManifest.memberCount) && cpManifest.memberCount > 0 : cpManifest.presentAtSeal === false && cpManifest.verificationSha256 === null && cpManifest.archiveSha256 === null && cpManifest.archiveBytes === null && cpManifest.memberCount === null, 'verify_checkpoint_manifest_binding')
  need(![...archiveMap.keys()].some((p) => p.startsWith('restricted-precleanup/') || p.startsWith('work/') || p.startsWith('node_modules/') || p.endsWith('.node') || p === 'pre-cleanup-work-inventory.json' || p === 'pre-cleanup-checkpoint.tar.gz' || p === 'pre-cleanup-checkpoint-verification.json'), 'verify_restricted_checkpoint_in_delivery')
  need(cleanup.watchdogOutcome === 'normal' && Number.isSafeInteger(cleanup.watchdogPid) && cleanup.watchdogPid > 1 && cleanup.watchdogPid !== cleanup.listenerPid && typeof cleanup.watchdogFirstListenerMonoNs === 'string' && /^\d+$/.test(cleanup.watchdogFirstListenerMonoNs) && cleanup.watchdogBudgetMs === archivedPlan.budgets.windowMs && cleanup.watchdogHardDeadlineMonoNs === (BigInt(cleanup.watchdogFirstListenerMonoNs) + BigInt(archivedPlan.budgets.windowMs) * 1000000n).toString(), 'verify_watchdog_cleanup_fields')
  const wdFinalBytes = archiveMap.get('watchdog-final.json'); const wdLogBytes = archiveMap.get('watchdog.log.jsonl'); const wdArmBytes = archiveMap.get('watchdog-arm.json')
  need(cleanup.watchdogFinalSha256 === sha256(wdFinalBytes) && cleanup.watchdogLogSha256 === sha256(wdLogBytes) && cleanup.watchdogArmSha256 === sha256(wdArmBytes), 'verify_watchdog_archive_hash_binding')
  let wdFinal; let wdArm; try { wdFinal = JSON.parse(wdFinalBytes.toString('utf8')); wdArm = JSON.parse(wdArmBytes.toString('utf8')) } catch { throw new LiveStop('verify_watchdog_evidence_json_invalid') }
  const wdLog = parseWatchdogLogBytes(wdLogBytes)
  const wdCases = cleanup.processGroupsGoneAfterWindow.map((g) => ({ caseId: g.caseId, pid: g.pid }))
  validateWatchdogNormalEvidence(wdFinal, wdLog, wdArm, { windowId: archivedPlan.windowId, watchdogPid: cleanup.watchdogPid, parentPid: cleanup.listenerPid, firstListenerAt: cleanup.firstListenerAt, firstListenerMonoNs: cleanup.watchdogFirstListenerMonoNs, budgetMs: archivedPlan.budgets.windowMs, revocationPath: archivedPlan.revocationPath, cases: wdCases })
  need(wdArm.port === cleanup.listenerPort && wdArm.listenerPid === cleanup.listenerPid && wdArm.watchdogPid === cleanup.watchdogPid && wdFinal.watchdogPid === cleanup.watchdogPid && wdFinal.parentPid === cleanup.listenerPid && wdFinal.firstListenerAt === cleanup.firstListenerAt && wdFinal.budgetMs === cleanup.watchdogBudgetMs && wdFinal.hardDeadlineMonoNs === cleanup.watchdogHardDeadlineMonoNs, 'verify_watchdog_cleanup_binding')
  const children = cleanup.processGroupsGoneAfterWindow.map((g) => g.pid)
  const childIds = cleanup.processGroupsGoneAfterWindow.map((g) => g.caseId)
  need(children.length === 10 && new Set(children).size === 10 && !children.includes(cleanup.listenerPid) && new Set(childIds).size === 10, 'verify_readback_owned_pids_shape')
  const aPid = cleanup.processGroupsGoneAfterWindow.find((g) => g.caseId === 'A').pid
  const listenReadBytes = archiveMap.get('os-readback-listener.json'); const postReadBytes = archiveMap.get('os-readback-post.json')
  need(cleanup.listenerReadbackSha256 === sha256(listenReadBytes) && cleanup.postReadbackSha256 === sha256(postReadBytes), 'verify_os_readback_archive_hash_binding')
  let listenReadback; let postReadback; try { listenReadback = JSON.parse(listenReadBytes.toString('utf8')); postReadback = JSON.parse(postReadBytes.toString('utf8')) } catch { throw new LiveStop('verify_os_readback_json_invalid') }
  validateOsReadbackEvidence(listenReadback, { phase: 'listener_owned', port: cleanup.listenerPort, listenerPid: cleanup.listenerPid, ownedPids: [cleanup.listenerPid, aPid], ownedChildPids: [aPid] })
  validateOsReadbackEvidence(postReadback, { phase: 'post_cleanup', port: cleanup.listenerPort, listenerPid: cleanup.listenerPid, ownedPids: [cleanup.listenerPid, ...children], ownedChildPids: children })
  need(listenReadback.listenerPid === cleanup.listenerPid && postReadback.listenerPid === cleanup.listenerPid, 'verify_os_readback_listener_binding')

  need(preSnapshot.mainRepo.statusExit === 0 && preSnapshot.mainRepo.diffExit === 0 && preSnapshot.isolatedRepo.statusExit === 0, 'verify_snapshot_git_read_failed')
  await validateSealedPathSet(manifest, windowJson.plan, preSnapshot, 'sourcesAtSeal', 'sources', 'sources', true, externalOriginalCrossCheck)
  await validateSealedPathSet(manifest, windowJson.plan, preSnapshot, 'inputsAtSeal', 'inputs', 'inputs', false, externalOriginalCrossCheck)
  need(Array.isArray(archivedPlan.offlineLogs) && archivedPlan.offlineLogs.length > 0 && Array.isArray(manifest.offlineLogs), 'verify_offline_log_inventory_missing')
  const expectedOfflineLogs = archivedPlan.offlineLogs.map((item) => { need(item && typeof item.name === 'string' && item.name.startsWith('offline/') && typeof item.bytes === 'number' && Number.isSafeInteger(item.bytes) && item.bytes >= 0 && typeof item.sha256 === 'string' && /^[0-9a-f]{64}$/.test(item.sha256), 'verify_offline_log_plan_entry'); return { archivePath: item.name, bytes: item.bytes, sha256: item.sha256 } })
  need(JSON.stringify(expectedOfflineLogs) === JSON.stringify(manifest.offlineLogs), 'verify_offline_log_manifest_not_complete_plan_match')
  for (const item of manifest.offlineLogs) {
    need(typeof item.archivePath === 'string' && item.archivePath.startsWith('offline/'), 'verify_offline_log_path')
    const b = archiveMap.get(item.archivePath); need(b && b.length === item.bytes && sha256(b) === item.sha256, 'verify_offline_log_mismatch', item.archivePath)
  }
  const casesBuf = fs.readFileSync(path.join(E, 'cases.jsonl'))
  const casesParsed = strictJsonLines(casesBuf, 'verify_cases_jsonl')
  need(casesParsed.values.length === 10, 'verify_cases_lines_not_ten', String(casesParsed.values.length))
  const expectedSinkUid = preSnapshot.sharedMetadata[0].rootStat.uid
  if (Array.isArray(preSnapshot.sources) && preSnapshot.sources.length > 0 && typeof preSnapshot.sources[0].uid === 'number') {
    need(preSnapshot.sources[0].uid === expectedSinkUid, 'verify_snapshot_owner_uid_mismatch')
  }
  validateSharedSinkChain(casesParsed.values, expectedSinkUid)
  const finalBuf = archiveMap.get('completion-evidence.jsonl')
  const finalParsed = strictJsonLines(finalBuf, 'verify_final_completion_evidence')
  need(finalParsed.values.length === 2, 'verify_final_lines_not_two', String(finalParsed.values.length))
  need(finalBuf.length === 346 && finalBuf.equals(Buffer.concat(finalParsed.lines.map((l) => Buffer.from(l + '\n', 'utf8')))), 'verify_final_canonical_bytes')
  for (const rec of finalParsed.values) need(JSON.stringify(Object.keys(rec)) === JSON.stringify(['requestModel', 'nativeSessionDigest', 'completionStatus']) && rec.requestModel === 'deepseek-v4-flash' && rec.completionStatus === 'validated-stream-terminal' && /^[0-9a-f]{64}$/.test(rec.nativeSessionDigest), 'verify_final_record_shape')
  need(finalParsed.values[0].nativeSessionDigest !== finalParsed.values[1].nativeSessionDigest, 'verify_final_digests_not_distinct')
  need(manifest.finalCompletionEvidence && manifest.finalCompletionEvidence.archivePath === 'completion-evidence.jsonl' && manifest.finalCompletionEvidence.linesCanonicalBytes === 173 && JSON.stringify(manifest.finalCompletionEvidence.records) === JSON.stringify(finalParsed.values) && manifest.finalCompletionEvidence.bytes === finalBuf.length && manifest.finalCompletionEvidence.sha256 === sha256(finalBuf) && manifest.finalCompletionEvidence.lines === 2, 'verify_manifest_final_sink_binding')
  if (Object.hasOwn(cleanup, 'independentFinalSinkBytes')) {
    need(cleanup.independentFinalSinkBytes === finalBuf.length && cleanup.independentFinalSinkLines === 2 && cleanup.independentFinalSinkSha256 === sha256(finalBuf), 'verify_cleanup_final_sink_binding')
  }
  const derivedObservedCounts = { cases: 10, requests: cleanup.totalRequests, connections: cleanup.totalConnections, nativeSessions: cleanup.processGroupsGoneAfterWindow.length, newCompletionEvidenceLines: 2, optionalConfigChecks: 0, retries: 0, httpViolations: cleanup.httpViolations.length, windowElapsedMs: cleanup.elapsedMs }
  need(JSON.stringify(manifest.observedCounts) === JSON.stringify(derivedObservedCounts) && cleanup.totalRequests === 10 && cleanup.totalConnections === 10 && derivedObservedCounts.nativeSessions === 10, 'verify_manifest_observed_counts')
  const fixtures = makeSseFixtures()
  const plan = windowJson.plan
  const infos = []
  let previousCaseClosedAt = null
  for (let i = 0; i < 10; i += 1) {
    const id = CASE_ORDER[i]; const seq = i + 1; const prefix = 'cases/' + String(seq).padStart(2, '0') + '-' + id + '/'
    const summaryBuf = archiveMap.get(prefix + 'case-summary.json'); need(Boolean(summaryBuf), 'verify_case_summary_missing', id)
    const summary = JSON.parse(summaryBuf.toString('utf8'))
    need(JSON.stringify(summary) === casesParsed.lines[i], 'verify_cases_jsonl_not_equal_raw_case_summary', id)
    need(summary.caseId === id && summary.sequence === seq && summary.windowId === manifest.windowId, 'verify_case_identity', id)
    need(summary.contractExpected && summary.contractExpected.id === id && summary.contractExpected.expectedNewLines === EXPECTED_DELTAS[i], 'verify_case_contract_expectation', id)
    const requestBuf = archiveMap.get(prefix + 'request.raw'); const requestMeta = JSON.parse(archiveMap.get(prefix + 'request-meta.json').toString('utf8'))
    const processMeta = JSON.parse(archiveMap.get(prefix + 'process.json').toString('utf8'))
    const sseBuf = archiveMap.get(prefix + 'stub-sse.raw'); const sseLog = JSON.parse(archiveMap.get(prefix + 'stub-sse-log.json').toString('utf8'))
    const stdoutBuf = archiveMap.get(prefix + 'stdout.raw'); const stderrBuf = archiveMap.get(prefix + 'stderr.raw')
    const envMeta = JSON.parse(archiveMap.get(prefix + 'env-whitelist.json').toString('utf8'))
    const overlayBuf = archiveMap.get(prefix + 'overlay.yaml')
    const stdoutMeta = JSON.parse(archiveMap.get(prefix + 'stdout-lines.json').toString('utf8'))
    need(requestBuf && sseBuf && stdoutBuf && stderrBuf && overlayBuf, 'verify_case_raw_file_missing', id)
    const expectedEnvBundle = expectedCaseEnvironment(plan, archivedRunDir, 'http://127.0.0.1:' + cleanup.listenerPort + '/v1/messages', id)
    need(Array.isArray(processMeta.envKeys) && JSON.stringify(processMeta.envKeys) === JSON.stringify(Object.keys(expectedEnvBundle.env).sort()), 'verify_process_env_keys_exact', id)
    need(JSON.stringify(envMeta) === JSON.stringify(expectedEnvBundle.evidence), 'verify_private_environment_evidence_exact', id)
    const expectedModel = id === 'MODEL' ? 'deepseek-flash' : 'deepseek-v4-flash'
    const expectedOverlay = Buffer.from(makeOverlay(cleanup.listenerPort, expectedModel), 'utf8')
    need(overlayBuf.equals(expectedOverlay) && processMeta.overlaySha256 === sha256(expectedOverlay), 'verify_overlay_bytes_not_plan_port_model', id)
    const inspectedBody = inspectNativeRequestBody(requestBuf)
    let rawRequestText; try { rawRequestText = new TextDecoder('utf-8', { fatal: true }).decode(requestBuf) } catch { throw new LiveStop('verify_request_json_invalid', id) }
    const strictReqScan = scanJsonStrict(rawRequestText)
    need(strictReqScan.ok && strictReqScan.whitespaceCount === 0 && strictReqScan.value !== null && typeof strictReqScan.value === 'object' && !Array.isArray(strictReqScan.value), 'verify_request_json_invalid', id)
    const rawRequestBody = strictReqScan.value
    const expectedRawPrefix = '{"model":"' + expectedModel + '",'
    const toolsBoundaryOk = !Object.hasOwn(rawRequestBody, 'tools') || (Array.isArray(rawRequestBody.tools) && rawRequestBody.tools.length === 0)
    need(rawRequestText.startsWith(expectedRawPrefix) && inspectedBody.byteLength === requestBuf.length && inspectedBody.sha256 === sha256(requestBuf) && inspectedBody.prefix === (id !== 'MODEL') && inspectedBody.model === expectedModel && inspectedBody.stream === true && toolsBoundaryOk, 'verify_request_raw_body_independent', id)
    need(inspectedBody.ok === (id !== 'MODEL') && (id !== 'MODEL' || JSON.stringify(inspectedBody.reasons) === JSON.stringify(['request_prefix_mismatch', 'model_mismatch'])), 'verify_request_raw_body_classification', id)
    need(requestMeta.requestComplete === true && requestMeta.toolsPresent === Object.hasOwn(rawRequestBody, 'tools') && requestMeta.toolsCount === 0 && requestMeta.model === expectedModel && requestMeta.stream === true, 'verify_request_meta_complete_and_exact_model', id)
    need(summary.pid === processMeta.pid && processMeta.pid > 0 && processMeta.pgid === processMeta.pid && summary.pid === processMeta.pgid, 'verify_case_process_identity', id)
    need(processMeta.windowId === manifest.windowId && processMeta.caseId === id && processMeta.seq === seq && processMeta.parentUmask === '0077', 'verify_process_meta_identity', id)
    validateArchivedCaseTiming(processMeta, requestMeta, cleanup, plan, { id, index: i, previousClosedAt: previousCaseClosedAt })
    previousCaseClosedAt = processMeta.closedAt
    const workRoot = cleanup.removedTemporary
    const launcherPath = plan.install.artifacts.find((a) => a.id === 'launcher').path
    const cliEntryPath = plan.install.artifacts.find((a) => a.id === 'cliEntry').path
    const activeCase = id !== 'OFF'
    const expectedArgv = ['/usr/bin/sandbox-exec', '-f', path.join(archivedRunDir, 'sandbox-policy.sb'), launcherPath, ...(activeCase ? ['--import', pathToFileURL(path.join(plan.repo, 'scripts', 'c2-native-loader.mjs')).href] : []), cliEntryPath, '--profile', 'headless', '--patch', path.join(workRoot, id, 'overlay.yml'), '--json', FIXED_TASK]
    need(JSON.stringify(processMeta.argv) === JSON.stringify(expectedArgv), 'verify_process_argv_exact_sandbox_loader', id)
    need(processMeta.cwd === path.join(workRoot, id, 'cwd') && processMeta.executable === launcherPath && processMeta.cliEntry === cliEntryPath, 'verify_process_launcher_cwd_binding', id)
    need(activeCase ? processMeta.loaderConfigPath === path.join(workRoot, id, 'loader-config.json') : processMeta.loaderConfigPath === null, 'verify_process_loader_config_path_binding', id)
    need(Array.isArray(processMeta.signalsSent) && processMeta.signalsSent.length === 0 && processMeta.requestPresent === true && processMeta.toolsCount === 0 && processMeta.requestPending === undefined && processMeta.responsePending === false, 'verify_process_owned_state', id)
    const fixture = fixtures[id]; need(Boolean(fixture), 'verify_fixture_mapping_missing', id)
    need(processMeta.fixtureMode === fixture.mode && processMeta.fixtureSha256 === sha256(fixture.full), 'verify_process_fixture_binding', id)
    if (activeCase) need(processMeta.channelEnded === true && processMeta.channelLimited === false && typeof processMeta.loaderConfigSha256 === 'string' && processMeta.channelFrameCount === 3 && Number.isSafeInteger(processMeta.channelBytes) && processMeta.channelBytes > 0, 'verify_process_loader_channel_binding', id)
    else need(processMeta.channelEnded === true && processMeta.channelLimited === false && processMeta.loaderConfigSha256 === null && processMeta.channelBytes === 0 && processMeta.channelFrameCount === 0, 'verify_off_no_loader_channel', id)
    const expectedSummaryFiles = { request: prefix + 'request.raw', requestMeta: prefix + 'request-meta.json', stubSse: prefix + 'stub-sse.raw', stubSseLog: prefix + 'stub-sse-log.json', loaderFrames: activeCase ? prefix + 'loader-frames.raw' : null, stdout: prefix + 'stdout.raw', stderr: prefix + 'stderr.raw', process: prefix + 'process.json', overlay: prefix + 'overlay.yaml', loaderConfig: activeCase ? prefix + 'loader-config.json' : null, sinkAfter: (id === 'A' || id === 'B') ? prefix + 'sink-after.raw' : null }
    need(JSON.stringify(summary.files) === JSON.stringify(expectedSummaryFiles), 'verify_summary_files_exact_case_binding', id)
    const derivedHeaders = validateArchivedRequestHeaders(requestMeta.rawHeadersWhitelisted, requestBuf.length)
    need(JSON.stringify(requestMeta.hostValues) === JSON.stringify(derivedHeaders.hostValues) && JSON.stringify(requestMeta.headerSessionValues) === JSON.stringify(derivedHeaders.headerSessionValues), 'verify_request_derived_header_meta_mismatch', id)
    need(processMeta.protocolViolations.length === 0 && processMeta.processGroupGone === true && processMeta.timedOut === false && processMeta.spawnError === null && processMeta.exitCode === summary.native.exitCode && processMeta.signal === summary.native.signal, 'verify_process_termination', id)
    need(summary.pid === cleanup.processGroupsGoneAfterWindow[i].pid && cleanup.processGroupsGoneAfterWindow[i].caseId === id && cleanup.processGroupsGoneAfterWindow[i].pid === summary.pid && cleanup.processGroupsGoneAfterWindow[i].groupGone === true, 'verify_process_group_cleanup_binding', id)
    need(Array.isArray(processMeta.argv) && !processMeta.argv.includes('--session-id') && processMeta.argv.includes('headless') && processMeta.argv.includes('--json') && processMeta.argv.includes(FIXED_TASK), 'verify_process_argv', id)
    need(envMeta.DEEPSEEK_API_KEY === '<synthetic-placeholder-present>' && envMeta.DSH_HOME === path.join(cleanup.removedTemporary, id, 'dsh-home') && envMeta.DEEPSEEK_BASE_URL === 'http://' + requestMeta.hostValues[0] + '/v1/messages' && !Object.hasOwn(envMeta, 'NODE_OPTIONS'), 'verify_private_environment_evidence', id)
    need(requestMeta.caseId === id && requestMeta.method === 'POST' && requestMeta.url === '/v1/messages' && requestMeta.httpVersion === '1.1' && requestMeta.parseOk === true && requestMeta.stream === true && requestMeta.bodyBytes === requestBuf.length && requestMeta.bodySha256 === sha256(requestBuf) && requestMeta.toolsCount === 0, 'verify_request_literal_meta', id)
    need(requestMeta.peer.address === '127.0.0.1' && requestMeta.peer.localPort === cleanup.listenerPort && requestMeta.hostValues.length === 1 && requestMeta.hostValues[0] === '127.0.0.1:' + cleanup.listenerPort, 'verify_request_loopback_host', id)
    need(requestMeta.model === expectedModel, 'verify_request_model_literal', id)
    const expectedUrl = 'http://127.0.0.1:' + cleanup.listenerPort + '/v1/messages'
    need(sseBuf.equals(fixture.full), 'verify_stub_sse_bytes_do_not_match_planned_fixture', id)
    validateArchivedSseWrites(sseLog, sseBuf, fixture, id)
    need(JSON.stringify(summary.response) === JSON.stringify(sseLog), 'verify_summary_response_exact_raw_log', id)
    need(stdoutBuf[stdoutBuf.length - 1] === 10, 'verify_stdout_trailing_newline_missing', id)
    const stdout = parseJsonLines(stdoutBuf)
    need(stdout.errors.length === 0 && stdoutMeta && stdoutMeta.caseId === id && Array.isArray(stdoutMeta.errors) && stdoutMeta.errors.length === 0 && Array.isArray(stdoutMeta.lines) && JSON.stringify(stdoutMeta.lines) === JSON.stringify(stdout.parsed), 'verify_stdout_jsonl_invalid', id)
    const sessionEvents = findEvents(stdout.parsed, 'session'); need(sessionEvents.length === 1 && typeof sessionEvents[0].sessionId === 'string', 'verify_opening_session', id)
    const finals = findEvents(stdout.parsed, 'final'); need(finals.length === 1, 'verify_final_duplicate', id)
    const finalEvent = finals[0]
    const opening = sessionEvents[0].sessionId
    need(opening === derivedHeaders.headerSessionValues[0], 'verify_request_header_session_opening_mismatch', id)
    need(finalEvent && typeof finalEvent === 'object' && !Array.isArray(finalEvent) && Object.hasOwn(finalEvent, 'sessionId') && typeof finalEvent.sessionId === 'string' && finalEvent.sessionId === opening, 'verify_final_event_session_id_exact', id)
    const finalSession = { present: true, value: finalEvent.sessionId }
    const finalKind = finalReasonKind(finalEvent); const finalText = finalEvent && typeof finalEvent.text === 'string' ? finalEvent.text : null
    const normalCase = id !== 'BAD' && id !== 'EOF' && id !== 'CUT'
    const expectedExit = normalCase ? 0 : 1; const expectedKind = normalCase ? 'completed' : 'error'; const expectedText = normalCase ? fixture.text : ''
    const expectedNativeCode = id === 'BAD' ? 'MALFORMED_RESPONSE' : id === 'EOF' ? 'STREAM_CLOSED' : id === 'CUT' ? 'TRANSPORT' : null
    need(processMeta.exitCode === expectedExit && processMeta.signal === null && processMeta.timedOut === false && finalKind === expectedKind && finalText === expectedText, 'verify_native_terminal_outcome_exact', id)
    need(finalEvent.type === 'final' && finalEvent.reason && finalEvent.reason.kind === expectedKind && (normalCase || (finalEvent.reason.error && finalEvent.reason.error.code === expectedNativeCode && (id !== 'CUT' || finalEvent.reason.error.message === 'DeepSeek Messages transport failed'))), 'verify_native_final_reason_full', id)
    need(summary.native.exitCode === processMeta.exitCode && summary.native.signal === null && summary.native.timedOut === false && summary.native.stdoutSha256 === sha256(stdoutBuf) && summary.native.stderrSha256 === sha256(stderrBuf) && summary.native.stderrBytes === stderrBuf.length && summary.native.finalReasonKind === finalKind && summary.native.finalText === finalText && summary.native.streamNormal === normalCase && JSON.stringify(summary.native.stdoutEvents) === JSON.stringify(stdoutView(stdout.parsed)), 'verify_stdout_summary_mismatch', id)
    need(stdoutView(stdout.parsed).includes('text') === normalCase, 'verify_stdout_terminal_text_shape', id)
    need(summary.requestCount === 1 && summary.expectedRequestCount === 1 && summary.observedNewLines === EXPECTED_DELTAS[i] && summary.expectedNewLines === EXPECTED_DELTAS[i], 'verify_case_counts', id)
    need(JSON.stringify(summary.identity) === JSON.stringify({ openingSession: opening, finalSessionPresent: true, finalSessionMatches: true, sessionDigest: deriveNativeSessionDigest(opening) }), 'verify_session_identity_or_digest', id)
    need(summary.request.bodyBytes === requestBuf.length && summary.request.bodySha256 === sha256(requestBuf) && summary.request.model === expectedModel && summary.request.toolsPresent === false && summary.request.toolsCount === 0 && summary.request.stream === true && summary.request.method === 'POST' && summary.request.url === '/v1/messages', 'verify_request_summary_mismatch', id)
    const summaryHeaders = validateArchivedRequestHeaders(summary.request.rawHeadersWhitelisted, requestBuf.length)
    need(JSON.stringify(summaryHeaders.pairs) === JSON.stringify(derivedHeaders.pairs) && JSON.stringify(summary.request.headerSessionValues) === JSON.stringify(derivedHeaders.headerSessionValues), 'verify_request_summary_raw_header_identity', id)
    need(JSON.stringify(summary.request) === JSON.stringify({ method: requestMeta.method, url: requestMeta.url, peer: requestMeta.peer, bodyBytes: requestMeta.bodyBytes, bodySha256: requestMeta.bodySha256, model: requestMeta.model, stream: requestMeta.stream, toolsPresent: requestMeta.toolsPresent, toolsCount: requestMeta.toolsCount, rawHeadersWhitelisted: requestMeta.rawHeadersWhitelisted, headerSessionValues: requestMeta.headerSessionValues }), 'verify_request_summary_meta_full_equality', id)
    validateSummaryArtifactRanges(summary, archiveMap, prefix)
    let pre = null
    if (id === 'OFF') {
      need(!archiveMap.has(prefix + 'loader-config.json') && !archiveMap.has(prefix + 'loader-frames.raw') && summary.active === null && summary.gate === null, 'verify_off_observer_was_active')
      const offFrames = JSON.parse(archiveMap.get(prefix + 'loader-frames.json').toString('utf8'))
      need(offFrames && JSON.stringify(Object.keys(offFrames).sort()) === JSON.stringify(['caseId', 'frameCount', 'frames', 'rawBytes', 'rawSha256']) && offFrames.caseId === id && offFrames.frameCount === 0 && Array.isArray(offFrames.frames) && offFrames.frames.length === 0 && offFrames.rawBytes === 0 && offFrames.rawSha256 === sha256(Buffer.alloc(0)), 'verify_off_loader_frame_evidence_empty_exact', id)
      need(processMeta.exitCode === 0 && finalKind === 'completed' && finalText === fixture.text, 'verify_off_not_normal')
    } else {
      const cfgBuf = archiveMap.get(prefix + 'loader-config.json'); need(Boolean(cfgBuf), 'verify_loader_config_missing', id)
      need(sha256(cfgBuf) === processMeta.loaderConfigSha256, 'verify_loader_config_hash')
      const cfg = JSON.parse(cfgBuf.toString('utf8'))
      need(cfg.version === 1 && cfg.windowId === manifest.windowId && cfg.caseId === id && Number.isSafeInteger(cfg.parentPid) && cfg.parentPid > 0 && cfg.expectedUrl === expectedUrl && cfg.channelFd === 3 && cfg.runtimePath === plan.install.runtimePath && cfg.runtimeSha256 === plan.install.runtimeSha256 && cfg.maxObservationBytes >= 1024 && cfg.maxObservationBytes <= 1048576 && /^[0-9a-f]{64}$/.test(cfg.nonce), 'verify_loader_config_literal')
      const lfBuf = archiveMap.get(prefix + 'loader-frames.raw'); need(Boolean(lfBuf), 'verify_loader_frames_missing', id)
      need(cfg.parentPid === cleanup.listenerPid && processMeta.channelBytes === lfBuf.length, 'verify_loader_config_parent_listener_binding', id)
      const lfJson = JSON.parse(archiveMap.get(prefix + 'loader-frames.json').toString('utf8'))
      const checkedFrames = validateArchivedLoaderFrames(lfBuf, lfJson, summary.active && summary.active.loadedFrame, summary.active && summary.active.telemetry, plan, cfgBuf, processMeta, cleanup.listenerPid, id)
      const observation = checkedFrames.observationFrame.observation
      const telemetry = checkedFrames.observationFrame.telemetry
      const rawLoadedFrame = checkedFrames.rawLoaded
      need(observation && observation.pid === processMeta.pid && observation.url === expectedUrl, 'verify_observation_process_identity', id)
      // W20 F02: every active case (including BAD/EOF/CUT throw paths) must match the real
      // raw request bytes, raw SSE trajectory, exact watcher disposition and exact reason set.
      need(observation.nativeFetchBodyKind === 'string' && observation.nativeBodyLength === requestBuf.length && observation.nativeBodySha256 === sha256(requestBuf), 'verify_observation_native_body_exact', id)
      pre = evaluateNativeAttempt({ expected: { windowId: manifest.windowId, caseId: id, pid: processMeta.pid, url: expectedUrl, method: 'POST' }, observation, openingSessionId: opening, finalSession, stub: { body: requestBuf, headerSessionValues: derivedHeaders.headerSessionValues }, rawSse: sseBuf })
      const shouldAdmit = id === 'A' || id === 'B' || id === 'SINK'
      need(pre.admitted === shouldAdmit, 'verify_recomputed_pure_verdict', id + ':' + pre.reasons.join(','))
      need(Array.isArray(observation.observedTrajectory) && JSON.stringify(observation.observedTrajectory) === JSON.stringify(pre.sse.expectedTrajectory), 'verify_observed_trajectory_exact_raw_sse', id)
      need(observation.watcherError === (id === 'WATCH' ? 'PF_C2_WATCH_CONTROLLED' : null), 'verify_watcher_error_exact_case_contract', id)
      need(observation.finishReasonKind === pre.sse.finishReasonKind, 'verify_finish_reason_exact_raw_sse', id)
      need(id === 'BAD' || id === 'EOF' || id === 'CUT' ? observation.finishReasonKind === null && observation.finishPulled === false && observation.finishCount === 0 && observation.candidateCount === 0 : observation.finishReasonKind === 'stop' && observation.finishPulled === true && observation.finishCount === 1 && (id === 'WATCH' ? observation.candidateCount === 0 : observation.candidateCount === 1), 'verify_finish_sampling_case_contract', id)
      // The loader samples options/abort at send, only at the first observed finish, and at done.
      // Normal terminal streams must have that observed finish sample. Throw terminals BAD/EOF/CUT
      // never observe a finish: its two fields and sampled abort state are strictly null.
      validateArchivedObservationFinishSampling(observation, opening, id)
      const ac = summary.active
      const activeKeys = ['body', 'gateCounts', 'gateCountsCumulative', 'loadedFrame', 'observation', 'preAdmitted', 'preDigest', 'preReasons', 'preRecord', 'preSession', 'receipt', 'sinkError', 'sse', 'telemetry']
      need(ac && typeof ac === 'object' && !Array.isArray(ac) && JSON.stringify(Object.keys(ac).sort()) === JSON.stringify(activeKeys), 'verify_summary_active_shape', id)
      need(JSON.stringify(ac.observation) === JSON.stringify(observation) && JSON.stringify(ac.loadedFrame) === JSON.stringify(rawLoadedFrame) && JSON.stringify(ac.telemetry) === JSON.stringify(telemetry) && ac.preAdmitted === pre.admitted && JSON.stringify(ac.preReasons) === JSON.stringify(pre.reasons) && ac.preDigest === pre.digest && ac.preSession === pre.session && JSON.stringify(ac.preRecord) === JSON.stringify(pre.record || null) && JSON.stringify(ac.body) === JSON.stringify(pre.body) && JSON.stringify(ac.sse) === JSON.stringify(pre.sse), 'verify_summary_disagrees_with_recomputed_pure_verdict', id)
      const gateLifecycle = expectedArchivedGateLifecycle(id)
      need(summary.gate !== null && typeof summary.gate === 'object' && !Array.isArray(summary.gate) && JSON.stringify(Object.keys(summary.gate)) === JSON.stringify(['counts', 'countsBefore', 'countsAfter', 'receipt']), 'verify_gate_shape', id)
      need(JSON.stringify(summary.gate.counts) === JSON.stringify(gateLifecycle.counts) && JSON.stringify(ac.gateCounts) === JSON.stringify(gateLifecycle.counts), 'verify_gate_delta_counts', id + ':delta')
      need(JSON.stringify(summary.gate.countsBefore) === JSON.stringify(gateLifecycle.countsBefore) && JSON.stringify(summary.gate.countsAfter) === JSON.stringify(gateLifecycle.countsAfter) && JSON.stringify(ac.gateCountsCumulative) === JSON.stringify(gateLifecycle.countsAfter), 'verify_gate_delta_counts', id + ':lifecycle')
      if (id !== 'SINK') need(summary.gate.receipt !== null && typeof summary.gate.receipt === 'object' && JSON.stringify(summary.gate.receipt.counts) === JSON.stringify(gateLifecycle.receiptCounts), 'verify_gate_delta_counts', id + ':receipt.counts')
      // W20 F03: derive the exact expected receipt and sinkError from this case's independent
      // verdict and lifecycle, and check BOTH summary.gate.receipt and summary.active.receipt.
      const expectedReceipt = id === 'SINK'
        ? null
        : shouldAdmit
          ? { admitted: true, reasons: [], sinkCalled: true, sinkReturned: true, digest: pre.digest, counts: gateLifecycle.countsAfter }
          : { admitted: false, reasons: pre.reasons, sinkCalled: false, sinkReturned: false, digest: null, counts: gateLifecycle.countsAfter }
      if (id === 'SINK') {
        need(summary.gate.receipt === null && ac.receipt === null, 'verify_sink_gate_receipt_and_failure_counts', id)
        validateArchivedSinkError(ac.sinkError, id)
      } else if (shouldAdmit) {
        need(JSON.stringify(summary.gate.receipt) === JSON.stringify(expectedReceipt) && JSON.stringify(ac.receipt) === JSON.stringify(expectedReceipt), 'verify_gate_receipt_cumulative_counts', id)
        need(ac.sinkError === null, 'verify_unexpected_sink_error_present', id)
      } else {
        need(JSON.stringify(summary.gate.receipt) === JSON.stringify(expectedReceipt) && JSON.stringify(ac.receipt) === JSON.stringify(expectedReceipt), 'verify_gate_receipt_rejected_exact', id)
        need(ac.sinkError === null, 'verify_unexpected_sink_error_present', id)
      }
      if (id === 'SID') {
        const expectedInjected = opening + '-sid-observer-copy'
        need(observation.requestIdentitySessionId === expectedInjected && JSON.stringify(observation.sidObservation) === JSON.stringify({ active: true, original: opening, injected: expectedInjected }) && JSON.stringify(pre.reasons) === JSON.stringify(['request_identity_session_mismatch']), 'verify_sid_original_and_copy_exact', id)
      } else need(observation.requestIdentitySessionId === opening && observation.sidObservation === null, 'verify_non_sid_identity_has_no_copy_or_drift', id)
      need(Array.isArray(pre.reasons) && JSON.stringify(pre.reasons) === JSON.stringify(expectedCasePreReasons(id)), 'verify_observation_reason_set_exact', id)
      const normal = id !== 'BAD' && id !== 'EOF' && id !== 'CUT'
      if (normal) need(processMeta.exitCode === 0 && finalKind === 'completed' && finalText === fixture.text, 'verify_normal_native_stream', id)
      else need(processMeta.exitCode !== 0 && finalKind !== 'completed', 'verify_negative_native_unexpected_completion', id)
      if (id === 'BAD') need(pre.sse.classification === 'malformed' && observation.finishCount === 0 && observation.finishPulled === false && observation.candidateCount === 0 && observation.streamErrorCode === 'MALFORMED_RESPONSE' && observation.iteratorThrew === true, 'verify_bad_primary', id)
      else if (id === 'EOF') need(pre.sse.classification === 'eof_before_stop' && observation.finishCount === 0 && observation.finishPulled === false && observation.candidateCount === 0 && observation.streamErrorCode === 'STREAM_CLOSED' && observation.iteratorThrew === true, 'verify_eof_primary', id)
      else if (id === 'CUT') need(observation.finishCount === 0 && observation.finishPulled === false && observation.candidateCount === 0 && observation.iteratorThrew === true && typeof observation.streamErrorCode === 'string' && observation.streamErrorCode.length > 0 && observation.streamErrorCode === 'TypeError' && observation.observedTrajectory.length > 0, 'verify_cut_primary', id)
      else if (id === 'SID') need(pre.reasons.includes('request_identity_session_mismatch') && observation.sidObservation.active === true && observation.sidObservation.original !== observation.sidObservation.injected && observation.sidObservation.original === opening && observation.requestIdentitySessionId === observation.sidObservation.injected && observation.candidateCount === 1 && observation.finishCount === 1 && observation.finishPulled === true && observation.iteratorDone === true, 'verify_sid_primary', id)
      else if (id === 'MODEL') need(pre.reasons.includes('model_mismatch') && pre.body.model === 'deepseek-flash' && observation.candidateCount === 1 && observation.finishCount === 1 && observation.finishPulled === true && observation.iteratorDone === true && observation.iteratorThrew === false, 'verify_model_primary', id)
      else if (id === 'WATCH') need(pre.reasons.includes('watcher_error') && observation.watcherError === 'PF_C2_WATCH_CONTROLLED' && observation.finishPulled === true && observation.finishCount === 1 && observation.candidateCount === 0 && observation.iteratorDone === true && observation.iteratorThrew === false, 'verify_watch_primary', id)
      else if (id === 'SINK') need(pre.admitted === true && observation.candidateCount === 1 && observation.finishCount === 1 && observation.finishPulled === true && observation.iteratorDone === true && summary.gate.receipt === null && ac.receipt === null && ac.sinkError && ac.sinkError.message === 'Completion evidence rejected: storage failure' && summary.gate.counts.sinkCalls === 1 && summary.gate.counts.sinkReturns === 0 && summary.gate.counts.sinkFailures === 1, 'verify_sink_failure_facts', id)
      else if (id === 'A' || id === 'B') need(pre.admitted === true && summary.gate.receipt.admitted === true && summary.gate.receipt.sinkReturned === true && summary.gate.receipt.sinkCalled === true && summary.gate.receipt.digest === pre.digest && ac.sinkError === null, 'verify_positive_receipt', id)
    }
    if (id === 'A') {
      need(summary.sharedSinkAfter.exists === true && summary.sharedSinkAfter.listing.length === 1 && summary.sharedSinkAfter.listing[0].name === 'completion-evidence.jsonl' && summary.sharedSinkAfter.listing[0].bytes === 173 && summary.sharedSinkAfter.listing[0].sha256 === sha256(finalParsed.lines[0] + '\n'), 'verify_shared_sink_after_A')
      need(archiveMap.get(prefix + 'sink-after.raw').equals(Buffer.from(finalParsed.lines[0] + '\n')), 'verify_sink_after_A_bytes')
    } else if (id === 'B') {
      need(summary.sharedSinkAfter.exists === true && summary.sharedSinkAfter.listing.length === 1 && summary.sharedSinkAfter.listing[0].name === 'completion-evidence.jsonl' && summary.sharedSinkAfter.listing[0].bytes === 346 && summary.sharedSinkAfter.listing[0].sha256 === sha256(finalBuf), 'verify_shared_sink_after_B')
      need(archiveMap.get(prefix + 'sink-after.raw').equals(finalBuf), 'verify_sink_after_B_bytes')
    }
    if (id === 'A' || id === 'B') {
      const expectedRecord = makeCompletionEvidence(opening)
      need(JSON.stringify(expectedRecord) === JSON.stringify(finalParsed.values[id === 'A' ? 0 : 1]) && summary.active.preRecord && JSON.stringify(summary.active.preRecord) === JSON.stringify(expectedRecord), 'verify_final_record_recompute', id)
      need(finalParsed.values[id === 'A' ? 0 : 1].nativeSessionDigest === pre.digest, 'verify_final_digest_equals_pure_digest', id)
    }
    infos.push({ id, seq, opening, finalKind, finalText, exitCode: processMeta.exitCode, stdout, stdoutBuf, rawSse: sseBuf, finalSession, summary })
  }
  need(new Set(infos.map((x) => x.opening)).size === 10, 'verify_opening_sessions_not_unique')
  const offInfo = infos[0]
  const offSessionEvent = findEvents(offInfo.stdout.parsed, 'session')[0]
  need(typeof offSessionEvent.cwd === 'string', 'verify_off_cwd_missing')
  const m = /^(.*)\/work\/OFF\/cwd$/.exec(offSessionEvent.cwd); need(Boolean(m), 'verify_off_cwd_shape')
  const originalRunDir = m[1]
  need(path.isAbsolute(originalRunDir) && originalRunDir.startsWith(plan.isolationRoot + '/') && originalRunDir === archivedRunDir, 'verify_off_cwd_not_isolated_run')
  const ids = infos.map((x) => x.opening)
  const offNorm = JSON.stringify(normalizedDynamic(offInfo.stdout.parsed, ids, originalRunDir, 'OFF'))
  for (const inf of infos.slice(1)) {
    const norm = JSON.stringify(normalizedDynamic(inf.stdout.parsed, ids, originalRunDir, inf.id))
    const normal = ['A', 'B', 'SID', 'MODEL', 'WATCH', 'SINK'].includes(inf.id)
    if (normal) {
      need(inf.rawSse.equals(offInfo.rawSse), 'verify_normal_sse_not_equal_off', inf.id)
      need(norm === offNorm, 'verify_normal_stdout_not_equal_off', inf.id)
      need(inf.exitCode === offInfo.exitCode && inf.finalKind === offInfo.finalKind && inf.finalText === offInfo.finalText, 'verify_normal_terminal_not_equal_off', inf.id)
      need(inf.summary.differential && inf.summary.differential.requiredEqual === true && inf.summary.differential.rawSseEqual === true && inf.summary.differential.normalizedStdoutEqual === true, 'verify_writer_differential_disagrees', inf.id)
    } else {
      need(norm !== offNorm, 'verify_negative_stdout_equal_off', inf.id)
      if (inf.summary.differential !== null) {
        need(inf.summary.differential.requiredEqual === false && inf.summary.differential.rawSseEqual === false && inf.summary.differential.normalizedStdoutEqual === false, 'verify_writer_differential_disagrees', inf.id)
      }
    }
  }
  const unverifiedPreCleanupFacts = [
    'restricted-precleanup checkpoint archive and verification record are retained out-of-band in runDir/restricted-precleanup (0700) and are not read or recomputed by ordinary --verify',
    'deleted temporary work/ tree, private profiles, session stores and third-party/native binary caches are excluded from both checkpoint and delivery archive and cannot be independently recomputed from delivery alone',
  ]
  return {
    ok: true,
    verdict: 'pass',
    externalOriginalsCrossChecked: externalOriginalCrossCheck,
    preCleanupCheckpointVerified: false,
    unverifiedPreCleanupFacts,
    evidenceBoundary: externalOriginalCrossCheck
      ? 'archived evidence plus explicit actual-byte cross-check of plan external original inputs; out-of-band restricted-precleanup checkpoint and excluded temporary work/profiles/session stores/native caches were not read or recomputed'
      : 'self-contained archived evidence; external absolute original inputs were inventoried/bound but not opened or re-hashed; out-of-band restricted-precleanup checkpoint and excluded temporary work/profiles/session stores/native caches were not read or recomputed',
    manifestSha256: sha256(manifestBytes),
    archiveSha256: sha256(rawBytes),
    archiveEntries: parsedArchive.entries.length,
    scheme: 'independent recomputation from raw archive bytes; no writer verdict or sink closure reused',
    finalCompletionEvidence: { bytes: finalBuf.length, lines: 2, sha256: sha256(finalBuf), records: finalParsed.values },
    cases: infos.map((x) => ({ sequence: x.seq, caseId: x.id, requests: x.summary.requestCount, exitCode: x.exitCode, finalReasonKind: x.finalKind, observedNewLines: x.summary.observedNewLines, openingSessionDigest: deriveNativeSessionDigest(x.opening), preReasons: x.summary.active ? x.summary.active.preReasons : [] })),
  }
}


async function main(argv) {
  if (argv.length === 2 && argv[0] === '--verify') {
    try {
      const result = await verifyEvidenceDirectory(argv[1]);
      process.stdout.write(JSON.stringify(result) + '\n');
      return 0;
    } catch (error) {
      process.stderr.write(JSON.stringify({ ok: false, verdict: 'fail', error: safeErrorProjection(error) }) + '\n');
      return 1;
    }
  }
  if ((argv.length === 2 && argv[0] === '--verify-external-originals') || (argv.length === 3 && argv[0] === '--verify' && argv[1] === '--check-external-originals')) {
    try {
      const target = argv.length === 2 ? argv[1] : argv[2]
      const result = await verifyEvidenceDirectory(target, { checkExternalOriginals: true })
      process.stdout.write(JSON.stringify(result) + '\n')
      return 0
    } catch (error) {
      process.stderr.write(JSON.stringify({ ok: false, verdict: 'fail', error: safeErrorProjection(error) }) + '\n')
      return 1
    }
  }
  if ((argv.length === 2 || argv.length === 3) && argv[0] === '--verify-restricted-checkpoint') {
    try {
      const runDir = path.resolve(argv[1])
      const defaultEvidenceDir = path.join(runDir, 'evidence-final')
      const evidenceDir = argv.length === 3 ? path.resolve(argv[2]) : (fs.existsSync(defaultEvidenceDir) ? defaultEvidenceDir : null)
      let windowId = null
      if (evidenceDir && fs.existsSync(path.join(evidenceDir, 'manifest.json'))) {
        try {
          const m = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'manifest.json'), 'utf8'))
          if (m && typeof m.windowId === 'string') windowId = m.windowId
        } catch {}
      }
      if (!windowId) {
        try {
          const ver = JSON.parse(fs.readFileSync(path.join(runDir, 'restricted-precleanup', 'pre-cleanup-checkpoint-verification.json'), 'utf8'))
          if (ver && typeof ver.windowId === 'string') windowId = ver.windowId
        } catch {}
      }
      const result = await verifyRestrictedPreCleanupCheckpoint({ runDir, evidenceDir, windowId })
      process.stdout.write(JSON.stringify(result) + '\n')
      return 0
    } catch (error) {
      process.stderr.write(JSON.stringify({ ok: false, verdict: 'fail', error: safeErrorProjection(error) }) + '\n')
      return 1
    }
  }
  if (argv.length === 3 && argv[0] === '--live' && argv[1] === '--plan') {
    try {
      const result = await runLive(argv[2]);
      process.stdout.write(JSON.stringify({ ok: true, status: 'READY_FOR_REVIEW', ...result }) + '\n');
      return 0;
    } catch (error) {
      process.stderr.write(JSON.stringify({ ok: false, status: 'BLOCKED', error: safeErrorProjection(error) }) + '\n');
      return 1;
    }
  }
  process.stderr.write(JSON.stringify({ ok: false, error: { message: 'Usage: --live --plan <live-plan.json> OR --verify <evidence-dir> OR --verify-restricted-checkpoint <run-dir> [evidence-dir]' } }) + '\n');
  return 2;
}

const INVOKED_DIRECTLY = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(SCRIPT_FILE) } catch { return false } })();
if (WATCHDOG_CHILD) {
  runWatchdogChild().catch((error) => { process.stderr.write('WATCHDOG_START_FAILED\n'); process.exitCode = 2 })
} else if (INVOKED_DIRECTLY) {
  const code = await main(process.argv.slice(2));
  process.exitCode = code;
}

function gitFingerprint(repo) {
  const head = cmdOut(['git', '--no-optional-locks', '-C', repo, 'rev-parse', 'HEAD'], repo)
  const tree = cmdOut(['git', '--no-optional-locks', '-C', repo, 'rev-parse', 'HEAD^{tree}'], repo)
  const branch = cmdOut(['git', '--no-optional-locks', '-C', repo, 'branch', '--show-current'], repo)
  const status = spawnSync('git', ['--no-optional-locks', '-C', repo, 'status', '--porcelain=v1', '-z', '--untracked-files=all'], { cwd: repo, env: { PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: os.homedir(), LC_ALL: 'C' }, maxBuffer: 16 * 1024 * 1024 })
  const diff = spawnSync('git', ['--no-optional-locks', '-C', repo, 'diff', '--no-ext-diff', '--no-textconv', '--binary', '--no-renames'], { cwd: repo, env: { PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: os.homedir(), LC_ALL: 'C' }, maxBuffer: 64 * 1024 * 1024 })
  return { head: head.status === 0 ? head.stdout.trim() : null, tree: tree.status === 0 ? tree.stdout.trim() : null, branch: branch.status === 0 ? branch.stdout.trim() : null, statusExit: status.status, statusBytesSha256: sha256(status.stdout || Buffer.alloc(0)), diffExit: diff.status, diffBytesSha256: sha256(diff.stdout || Buffer.alloc(0)), diffBytes: (diff.stdout || Buffer.alloc(0)).length }
}
