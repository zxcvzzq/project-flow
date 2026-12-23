/**
 * Pure core for the evidence-directory manifest (flow evidence manifest).
 *
 * A manifest lists every regular file below a root with its real byte size and
 * raw-byte sha256, sorted by POSIX relative path in Unicode codepoint order,
 * plus entriesSha256 over the canonical entries array. Output depends only on
 * the scan result and the options: no wall clock, no host absolute path.
 *
 * This module touches no filesystem, child_process, clock or environment state
 * of its own. Every read and the single write go through the injected
 * EvidenceManifestIo adapter (the command layer supplies the Node adapter).
 * All failures are structured EvidenceManifestError values with a stable code.
 */

import { createHash } from 'node:crypto';
import { isAbsolute, relative, sep } from 'node:path';
import { classifyPathDeclaration, matchesAny, normalizePath } from './glob.ts';

export const EVIDENCE_MANIFEST_SCHEMA_VERSION = 1 as const;
export const EVIDENCE_MANIFEST_KIND = 'project-flow-evidence-manifest' as const;

export interface EvidenceManifestEntry {
  path: string;
  bytes: number;
  sha256: string;
}

export interface EvidenceManifest {
  schemaVersion: 1;
  kind: typeof EVIDENCE_MANIFEST_KIND;
  excludes: string[];
  selfExcluded: string | null;
  fileCount: number;
  totalBytes: number;
  entries: EvidenceManifestEntry[];
  entriesSha256: string;
}

export type EvidenceManifestFindingCode =
  | 'MANIFEST_DIGEST_MISMATCH'
  | 'MISSING_FILE'
  | 'EXTRA_FILE'
  | 'SIZE_MISMATCH'
  | 'SHA256_MISMATCH'
  | 'SYMLINK_NOT_ALLOWED'
  | 'NON_REGULAR_FILE';

export interface EvidenceManifestFinding {
  code: EvidenceManifestFindingCode;
  path: string | null;
  message: string;
  expected?: string | number;
  actual?: string | number;
}

export type EvidenceManifestErrorCode =
  | 'INVALID_EXCLUDE_PATTERN'
  | 'ROOT_NOT_FOUND'
  | 'ROOT_NOT_DIRECTORY'
  | 'OUTPUT_EXISTS'
  | 'OUTPUT_NOT_REGULAR'
  | 'IO_ERROR'
  | 'WRITE_FAILED'
  | 'MANIFEST_NOT_FOUND'
  | 'MANIFEST_READ_FAILED'
  | 'MANIFEST_INVALID_JSON'
  | 'MANIFEST_INVALID_SCHEMA'
  | 'SYMLINK_NOT_ALLOWED'
  | 'NON_REGULAR_FILE';

export interface EvidenceManifestViolation {
  path: string;
  code: 'SYMLINK_NOT_ALLOWED' | 'NON_REGULAR_FILE';
}

export interface EvidenceManifestScan {
  entries: EvidenceManifestEntry[];
  violations: EvidenceManifestViolation[];
}

/** Minimal stat view the core needs (a Node lstatSync result satisfies it). */
export interface EvidenceManifestStat {
  isSymbolicLink(): boolean;
  isDirectory(): boolean;
  isFile(): boolean;
}

/** Everything the core reads or writes goes through this adapter. */
export interface EvidenceManifestIo {
  lstat(path: string): EvidenceManifestStat;
  readdir(path: string): string[];
  readFile(path: string): Uint8Array;
  writeFileAtomic(path: string, content: string, options?: { force?: boolean }): void;
}

/** Stable, structured failure raised by the pure core (never a stack leak). */
export class EvidenceManifestError extends Error {
  readonly code: EvidenceManifestErrorCode;
  readonly violations: EvidenceManifestViolation[] | undefined;

  constructor(code: EvidenceManifestErrorCode, message: string, violations?: EvidenceManifestViolation[]) {
    super(message);
    this.name = 'EvidenceManifestError';
    this.code = code;
    this.violations = violations;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isErrno(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === code
  );
}

/** Compare strings by Unicode codepoint order (not UTF-16 code units). */
export function compareCodePoints(a: string, b: string): number {
  const left = a[Symbol.iterator]();
  const right = b[Symbol.iterator]();
  for (;;) {
    const l = left.next();
    const r = right.next();
    if (l.done === true && r.done === true) return 0;
    if (l.done === true) return -1;
    if (r.done === true) return 1;
    const lc = l.value.codePointAt(0) as number;
    const rc = r.value.codePointAt(0) as number;
    if (lc !== rc) return lc < rc ? -1 : 1;
  }
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Canonical entries digest: sha256 of the compact JSON of the entries mapped to
 * exactly {path, bytes, sha256} in that key order (UTF-8, no whitespace).
 */
export function computeEntriesSha256(entries: readonly EvidenceManifestEntry[]): string {
  const canonical = entries.map((entry) => ({
    path: entry.path,
    bytes: entry.bytes,
    sha256: entry.sha256,
  }));
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

/** Safe relative POSIX path: no absolute path, no backslash, no ., .. or empty segment. */
export function isSafeManifestPath(value: unknown): value is string {
  if (typeof value !== 'string' || value === '') return false;
  if (value.includes('\0') || value.includes('\\')) return false;
  if (value.startsWith('/')) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  const segments = value.split('/');
  for (const segment of segments) {
    if (segment === '' || segment === '.' || segment === '..') return false;
  }
  return true;
}

/** Relative POSIX path of target below root, or null when target is outside root. */
export function computeSelfExcluded(root: string, target: string): string | null {
  const rel = relative(root, target);
  if (rel === '' || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return null;
  const posix = rel.split(sep).join('/');
  return isSafeManifestPath(posix) ? posix : null;
}

/** Validate and normalize one explicit --exclude pattern using the shared glob rules. */
export function normalizeExcludePattern(pattern: string): string {
  if (typeof pattern !== 'string') {
    throw new EvidenceManifestError('INVALID_EXCLUDE_PATTERN', 'exclude pattern must be a string');
  }
  const trimmed = pattern.trim();
  if (trimmed === '') {
    throw new EvidenceManifestError('INVALID_EXCLUDE_PATTERN', 'exclude pattern must not be empty');
  }
  if (trimmed.includes('\0')) {
    throw new EvidenceManifestError('INVALID_EXCLUDE_PATTERN', 'exclude pattern must not contain a NUL byte');
  }
  const slashed = trimmed.replace(/\\/g, '/');
  if (slashed.startsWith('/') || /^[A-Za-z]:\//.test(slashed)) {
    throw new EvidenceManifestError(
      'INVALID_EXCLUDE_PATTERN',
      'absolute exclude patterns are not allowed: ' + pattern,
    );
  }
  if (slashed.split('/').some((segment) => segment === '..')) {
    throw new EvidenceManifestError(
      'INVALID_EXCLUDE_PATTERN',
      'exclude patterns must not contain .. segments: ' + pattern,
    );
  }
  const normalized = normalizePath(trimmed);
  if (normalized === '') {
    throw new EvidenceManifestError('INVALID_EXCLUDE_PATTERN', 'exclude pattern must not be empty');
  }
  if (classifyPathDeclaration(normalized) === 'unsupported') {
    throw new EvidenceManifestError(
      'INVALID_EXCLUDE_PATTERN',
      'unsupported exclude pattern "' + pattern + '": supported forms are an exact path, <dir>/**, <dir>/* and a trailing *; middle wildcards, ?, absolute paths and .. are rejected',
    );
  }
  return normalized;
}

/** Validate, normalize, deduplicate and sort explicit exclude patterns. */
export function canonicalizeExcludePatterns(patterns: readonly string[] = []): string[] {
  const normalized = patterns.map((pattern) => normalizeExcludePattern(pattern));
  return [...new Set(normalized)].sort(compareCodePoints);
}

/** Build a deterministic manifest from scanned entries (entries are sorted by codepoint). */
export function buildEvidenceManifest(input: {
  entries: readonly EvidenceManifestEntry[];
  excludes?: readonly string[];
  selfExcluded?: string | null;
}): EvidenceManifest {
  const entries = input.entries.map((entry) => ({
    path: entry.path,
    bytes: entry.bytes,
    sha256: entry.sha256,
  }));
  entries.sort((a, b) => compareCodePoints(a.path, b.path));
  for (let index = 1; index < entries.length; index += 1) {
    if (entries[index - 1].path === entries[index].path) {
      throw new EvidenceManifestError('IO_ERROR', 'duplicate file path during manifest build: ' + entries[index].path);
    }
  }
  let totalBytes = 0;
  for (const entry of entries) totalBytes += entry.bytes;
  return {
    schemaVersion: 1,
    kind: EVIDENCE_MANIFEST_KIND,
    excludes: canonicalizeExcludePatterns(input.excludes ?? []),
    selfExcluded: input.selfExcluded ?? null,
    fileCount: entries.length,
    totalBytes,
    entries,
    entriesSha256: computeEntriesSha256(entries),
  };
}

/** Fixed field order and pretty JSON with one trailing newline: byte-deterministic. */
export function stringifyEvidenceManifest(manifest: EvidenceManifest): string {
  const ordered = {
    schemaVersion: manifest.schemaVersion,
    kind: manifest.kind,
    excludes: manifest.excludes,
    selfExcluded: manifest.selfExcluded,
    fileCount: manifest.fileCount,
    totalBytes: manifest.totalBytes,
    entries: manifest.entries.map((entry) => ({
      path: entry.path,
      bytes: entry.bytes,
      sha256: entry.sha256,
    })),
    entriesSha256: manifest.entriesSha256,
  };
  return JSON.stringify(ordered, null, 2) + '\n';
}

function schemaError(message: string): never {
  throw new EvidenceManifestError('MANIFEST_INVALID_SCHEMA', message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const SHA256_HEX = /^[0-9a-f]{64}$/;
const TOP_LEVEL_FIELDS = new Set([
  'schemaVersion',
  'kind',
  'excludes',
  'selfExcluded',
  'fileCount',
  'totalBytes',
  'entries',
  'entriesSha256',
]);
const ENTRY_FIELDS = new Set(['path', 'bytes', 'sha256']);

/** Strict structural validation; returns the normalized manifest or throws MANIFEST_INVALID_SCHEMA. */
export function validateEvidenceManifest(value: unknown): EvidenceManifest {
  if (!isRecord(value)) schemaError('manifest must be a JSON object');
  for (const key of Object.keys(value)) {
    if (!TOP_LEVEL_FIELDS.has(key)) schemaError('unknown manifest field "' + key + '"');
  }
  if (value.schemaVersion !== EVIDENCE_MANIFEST_SCHEMA_VERSION) schemaError('schemaVersion must be 1');
  if (value.kind !== EVIDENCE_MANIFEST_KIND) schemaError('kind must be "' + EVIDENCE_MANIFEST_KIND + '"');

  if (!Array.isArray(value.excludes)) schemaError('excludes must be an array');
  const excludes: string[] = [];
  for (const item of value.excludes) {
    if (typeof item !== 'string') schemaError('excludes must contain only strings');
    try {
      excludes.push(normalizeExcludePattern(item));
    } catch (error) {
      schemaError('invalid exclude pattern in manifest: ' + errorMessage(error));
    }
  }
  const canonicalExcludes = [...new Set(excludes)].sort(compareCodePoints);

  const selfValue = value.selfExcluded;
  if (selfValue !== null && !isSafeManifestPath(selfValue)) {
    schemaError('selfExcluded must be null or a safe relative POSIX path');
  }
  const selfExcluded: string | null = selfValue === null ? null : (selfValue as string);

  if (!Array.isArray(value.entries)) schemaError('entries must be an array');
  const entries: EvidenceManifestEntry[] = [];
  for (let index = 0; index < value.entries.length; index += 1) {
    const raw = value.entries[index];
    if (!isRecord(raw)) schemaError('entries[' + index + '] must be an object');
    for (const key of Object.keys(raw)) {
      if (!ENTRY_FIELDS.has(key)) schemaError('entries[' + index + '] has unknown field "' + key + '"');
    }
    const path = raw.path;
    if (!isSafeManifestPath(path)) {
      schemaError('entries[' + index + '].path must be a safe relative POSIX path');
    }
    const bytes = raw.bytes;
    if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 0) {
      schemaError('entries[' + index + '].bytes must be a non-negative integer');
    }
    const sha256 = raw.sha256;
    if (typeof sha256 !== 'string' || !SHA256_HEX.test(sha256)) {
      schemaError('entries[' + index + '].sha256 must be 64 lowercase hex characters');
    }
    const entry: EvidenceManifestEntry = { path, bytes: bytes as number, sha256 };
    if (entries.length > 0 && compareCodePoints(entries[entries.length - 1].path, entry.path) >= 0) {
      schemaError('entries must be unique and sorted by codepoint ascending path');
    }
    entries.push(entry);
  }

  let total = 0;
  for (const entry of entries) total += entry.bytes;
  if (typeof value.fileCount !== 'number' || !Number.isSafeInteger(value.fileCount) || value.fileCount !== entries.length) {
    schemaError('fileCount must equal entries.length');
  }
  if (typeof value.totalBytes !== 'number' || !Number.isSafeInteger(value.totalBytes) || value.totalBytes !== total) {
    schemaError('totalBytes must equal the sum of entry bytes');
  }
  if (typeof value.entriesSha256 !== 'string' || !SHA256_HEX.test(value.entriesSha256)) {
    schemaError('entriesSha256 must be 64 lowercase hex characters');
  }

  return {
    schemaVersion: 1,
    kind: EVIDENCE_MANIFEST_KIND,
    excludes: canonicalExcludes,
    selfExcluded,
    fileCount: entries.length,
    totalBytes: total,
    entries,
    entriesSha256: value.entriesSha256,
  };
}

export function parseEvidenceManifestText(text: string): EvidenceManifest {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new EvidenceManifestError('MANIFEST_INVALID_JSON', 'manifest is not valid JSON: ' + errorMessage(error));
  }
  return validateEvidenceManifest(value);
}

export function decodeEvidenceManifestBytes(bytes: Uint8Array): EvidenceManifest {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new EvidenceManifestError('MANIFEST_INVALID_JSON', 'manifest is not valid UTF-8');
  }
  return parseEvidenceManifestText(text);
}

function lstatOrNull(io: EvidenceManifestIo, path: string): EvidenceManifestStat | null {
  try {
    return io.lstat(path);
  } catch (error) {
    if (isErrno(error, 'ENOENT') || isErrno(error, 'ENOTDIR')) return null;
    throw new EvidenceManifestError('IO_ERROR', 'cannot stat "' + path + '": ' + errorMessage(error));
  }
}

/** Root must exist and be a real directory; a symbolic-link root is rejected (never followed). */
export function assertRootDirectory(io: EvidenceManifestIo, root: string): void {
  const stat = lstatOrNull(io, root);
  if (stat === null) throw new EvidenceManifestError('ROOT_NOT_FOUND', 'root directory does not exist: ' + root);
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new EvidenceManifestError(
      'ROOT_NOT_DIRECTORY',
      'root must be a real directory (symbolic links are not followed): ' + root,
    );
  }
}

/**
 * Recursive lstat-only scan. Directories are always traversed; exclude patterns
 * are matched against each scanned leaf path (file or disallowed entry), so
 * <dir>/* keeps deep files while <dir>/** covers the whole subtree.
 */
export function scanEvidenceRoot(input: {
  io: EvidenceManifestIo;
  root: string;
  excludes: readonly string[];
  selfExcluded: string | null;
}): EvidenceManifestScan {
  const { io, root, excludes, selfExcluded } = input;
  const entries: EvidenceManifestEntry[] = [];
  const violations: EvidenceManifestViolation[] = [];

  const isExcluded = (rel: string): boolean => matchesAny(excludes, rel);

  const visit = (absDir: string, relDir: string): void => {
    let names: string[];
    try {
      names = io.readdir(absDir);
    } catch (error) {
      throw new EvidenceManifestError('IO_ERROR', 'cannot read directory "' + absDir + '": ' + errorMessage(error));
    }
    names = [...names].sort(compareCodePoints);
    for (const name of names) {
      const rel = relDir === '' ? name : relDir + '/' + name;
      if (selfExcluded !== null && rel === selfExcluded) continue;
      const abs = absDir.endsWith('/') ? absDir + name : absDir + '/' + name;
      let stat: EvidenceManifestStat;
      try {
        stat = io.lstat(abs);
      } catch (error) {
        if (isErrno(error, 'ENOENT')) continue;
        throw new EvidenceManifestError('IO_ERROR', 'cannot stat "' + rel + '": ' + errorMessage(error));
      }
      if (stat.isDirectory()) {
        visit(abs, rel);
        continue;
      }
      if (stat.isSymbolicLink()) {
        if (!isExcluded(rel)) violations.push({ path: rel, code: 'SYMLINK_NOT_ALLOWED' });
        continue;
      }
      if (!stat.isFile()) {
        if (!isExcluded(rel)) violations.push({ path: rel, code: 'NON_REGULAR_FILE' });
        continue;
      }
      if (isExcluded(rel)) continue;
      let bytes: Uint8Array;
      try {
        bytes = io.readFile(abs);
      } catch (error) {
        throw new EvidenceManifestError('IO_ERROR', 'cannot read file "' + rel + '": ' + errorMessage(error));
      }
      entries.push({ path: rel, bytes: bytes.length, sha256: sha256Hex(bytes) });
    }
  };

  visit(root, '');
  entries.sort((a, b) => compareCodePoints(a.path, b.path));
  violations.sort((a, b) => compareCodePoints(a.path, b.path));
  return { entries, violations };
}

function sortFindings(findings: EvidenceManifestFinding[]): EvidenceManifestFinding[] {
  const order: Record<EvidenceManifestFindingCode, number> = {
    MANIFEST_DIGEST_MISMATCH: 0,
    MISSING_FILE: 1,
    EXTRA_FILE: 2,
    SIZE_MISMATCH: 3,
    SHA256_MISMATCH: 4,
    SYMLINK_NOT_ALLOWED: 5,
    NON_REGULAR_FILE: 6,
  };
  return [...findings].sort((a, b) => {
    if (a.path === null && b.path !== null) return -1;
    if (a.path !== null && b.path === null) return 1;
    if (a.path !== null && b.path !== null) {
      const byPath = compareCodePoints(a.path, b.path);
      if (byPath !== 0) return byPath;
    }
    return order[a.code] - order[b.code];
  });
}

export function evaluateEvidenceManifest(
  manifest: EvidenceManifest,
  scan: EvidenceManifestScan,
): EvidenceManifestFinding[] {
  const findings: EvidenceManifestFinding[] = [];
  const recomputed = computeEntriesSha256(manifest.entries);
  if (recomputed !== manifest.entriesSha256) {
    findings.push({
      code: 'MANIFEST_DIGEST_MISMATCH',
      path: null,
      message: 'entriesSha256 does not match the canonical entries digest',
      expected: recomputed,
      actual: manifest.entriesSha256,
    });
  }
  const diskByPath = new Map(scan.entries.map((entry) => [entry.path, entry]));
  const expectedPaths = new Set(manifest.entries.map((entry) => entry.path));
  for (const entry of manifest.entries) {
    const actual = diskByPath.get(entry.path);
    if (actual === undefined) {
      findings.push({
        code: 'MISSING_FILE',
        path: entry.path,
        message: 'file is listed in the manifest but missing on disk',
        expected: entry.bytes,
      });
      continue;
    }
    if (actual.bytes !== entry.bytes) {
      findings.push({
        code: 'SIZE_MISMATCH',
        path: entry.path,
        message: 'byte size differs from the manifest',
        expected: entry.bytes,
        actual: actual.bytes,
      });
      continue;
    }
    if (actual.sha256 !== entry.sha256) {
      findings.push({
        code: 'SHA256_MISMATCH',
        path: entry.path,
        message: 'file content differs from the manifest (same byte size)',
        expected: entry.sha256,
        actual: actual.sha256,
      });
    }
  }
  for (const entry of scan.entries) {
    if (!expectedPaths.has(entry.path)) {
      findings.push({
        code: 'EXTRA_FILE',
        path: entry.path,
        message: 'file is present on disk but not listed in the manifest',
        actual: entry.bytes,
      });
    }
  }
  for (const violation of scan.violations) {
    findings.push({
      code: violation.code,
      path: violation.path,
      message:
        violation.code === 'SYMLINK_NOT_ALLOWED'
          ? 'symbolic links are not allowed in the scan scope'
          : 'non-regular files are not allowed in the scan scope',
    });
  }
  return sortFindings(findings);
}

export interface CreateEvidenceManifestOptions {
  /** Absolute directory to scan. */
  root: string;
  /** Absolute manifest path to write. */
  out: string;
  excludes?: readonly string[];
  force?: boolean;
  io: EvidenceManifestIo;
}

export interface CreateEvidenceManifestResult {
  manifest: EvidenceManifest;
  text: string;
  out: string;
  selfExcluded: string | null;
}

export function createEvidenceManifest(options: CreateEvidenceManifestOptions): CreateEvidenceManifestResult {
  const { io } = options;
  const { root, out } = options;
  const excludes = canonicalizeExcludePatterns(options.excludes ?? []);
  assertRootDirectory(io, root);

  const existing = lstatOrNull(io, out);
  if (existing !== null) {
    if (existing.isSymbolicLink() || !existing.isFile()) {
      throw new EvidenceManifestError('OUTPUT_NOT_REGULAR', 'refusing to write the manifest over a non-regular file: ' + out);
    }
    if (options.force !== true) {
      throw new EvidenceManifestError('OUTPUT_EXISTS', 'output already exists; pass --force to replace it: ' + out);
    }
  }

  const selfExcluded = computeSelfExcluded(root, out);
  const scan = scanEvidenceRoot({ io, root, excludes, selfExcluded });
  if (scan.violations.length > 0) {
    const first = scan.violations[0];
    const detail = scan.violations.map((item) => item.path + ' (' + item.code + ')').join(', ');
    const label =
      first.code === 'SYMLINK_NOT_ALLOWED'
        ? 'symbolic link is not allowed in the scan scope: '
        : 'non-regular file is not allowed in the scan scope: ';
    throw new EvidenceManifestError(first.code, label + detail, scan.violations);
  }

  const manifest = buildEvidenceManifest({ entries: scan.entries, excludes, selfExcluded });
  const text = stringifyEvidenceManifest(manifest);
  try {
    io.writeFileAtomic(out, text, { force: options.force === true });
  } catch (error) {
    if (isErrno(error, 'EEXIST')) {
      throw new EvidenceManifestError('OUTPUT_EXISTS', 'output already exists; pass --force to replace it: ' + out);
    }
    throw new EvidenceManifestError('WRITE_FAILED', 'cannot write manifest "' + out + '": ' + errorMessage(error));
  }
  return { manifest, text, out, selfExcluded };
}

function readManifestFile(io: EvidenceManifestIo, manifestPath: string): EvidenceManifest {
  let bytes: Uint8Array;
  try {
    bytes = io.readFile(manifestPath);
  } catch (error) {
    if (isErrno(error, 'ENOENT') || isErrno(error, 'ENOTDIR')) {
      throw new EvidenceManifestError('MANIFEST_NOT_FOUND', 'manifest file does not exist: ' + manifestPath);
    }
    if (isErrno(error, 'EISDIR')) {
      throw new EvidenceManifestError('MANIFEST_READ_FAILED', 'cannot read manifest (is a directory): ' + manifestPath);
    }
    throw new EvidenceManifestError('MANIFEST_READ_FAILED', 'cannot read manifest "' + manifestPath + '": ' + errorMessage(error));
  }
  return decodeEvidenceManifestBytes(bytes);
}

export interface VerifyEvidenceManifestOptions {
  /** Absolute directory to scan. */
  root: string;
  /** Absolute manifest file path. */
  manifest: string;
  io: EvidenceManifestIo;
}

export interface VerifyEvidenceManifestResult {
  ok: boolean;
  manifest: EvidenceManifest;
  findings: EvidenceManifestFinding[];
  selfExcluded: string | null;
}

export function verifyEvidenceManifest(options: VerifyEvidenceManifestOptions): VerifyEvidenceManifestResult {
  const { io } = options;
  const manifest = readManifestFile(io, options.manifest);
  assertRootDirectory(io, options.root);
  const selfExcluded = computeSelfExcluded(options.root, options.manifest);
  const scan = scanEvidenceRoot({ io, root: options.root, excludes: manifest.excludes, selfExcluded });
  const findings = evaluateEvidenceManifest(manifest, scan);
  return { ok: findings.length === 0, manifest, findings, selfExcluded };
}