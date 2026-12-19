/**
 * PF-LAYOUT-02 (PF-FIXED-LAYOUT-v2 section 6 slice 2b).
 *
 * Pure core for fixed-layout initialization: strict metadata, fixture capability
 * checks, exclusion planning, staged publication and compensation records.
 * This module performs no disk I/O on import. Effects go through the injected
 * LayoutInitIo port; only the test fixture supplies a real disk adapter.
 */
import { createHash, randomBytes } from 'node:crypto';
import { basename, posix } from 'node:path';
import {
  classifyLayoutPath,
  generateLayoutPath,
  getLayoutEntry,
} from './fixed-layout.ts';
import type { LayoutWorkspaceLocation } from './fixed-layout.ts';

export class FixedLayoutInitError extends Error {
  readonly code: string;
  readonly stage: string;
  readonly reason: string;
  constructor(code: string, stage: string, reason: string) {
    super(stage + ': ' + reason);
    this.name = 'FixedLayoutInitError';
    this.code = code;
    this.stage = stage;
    this.reason = reason;
  }
}

function fail(code: string, stage: string, reason: string): never {
  throw new FixedLayoutInitError(code, stage, reason);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function toFixedError(error: unknown, stage: string): FixedLayoutInitError {
  if (error instanceof FixedLayoutInitError) return error;
  return new FixedLayoutInitError('EFFECT_FAILED', stage, 'effect failed: ' + messageOf(error).slice(0, 240));
}

function sha256OfText(value: string): string {
  return createHash('sha256').update(Buffer.from(value, 'utf8')).digest('hex');
}

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || (code >= 0x80 && code <= 0x9f)) return true;
  }
  return false;
}

export const FIXED_LAYOUT_METADATA_MAX_BYTES = 16 * 1024;
export const FIXED_LAYOUT_LEGACY_MAX_BYTES = 64 * 1024;
export const FIXED_LAYOUT_UNTRACKED_SENTINEL = 'pf-layout-02-untracked-sentinel.txt';
export const FIXED_LAYOUT_LAYOUT_TEMP_PREFIX = '.layout.json.tmp-';
export const FIXED_LAYOUT_EXCLUSION_RULE = '/.pf/';
export const FIXED_LAYOUT_TARGET_RELATIVE = generateLayoutPath('layout', {}).path;

if (getLayoutEntry('layout')?.version !== 1) {
  throw new Error('PF-FIXED-LAYOUT contract mismatch: the layout template version is not 1');
}

// ---------------------------------------------------------------- metadata

export interface FixedLayoutMetadataFields {
  readonly workspaceRoot: string;
  readonly commonDir: string;
  readonly workspaceId: string;
  readonly project: string;
  readonly cloneKey: string;
  readonly projectKey: string;
}

export interface FixedLayoutMetadata extends FixedLayoutMetadataFields {
  readonly schemaVersion: 1;
  readonly layoutVersion: 1;
}

export const FIXED_LAYOUT_METADATA_FIELDS = [
  'schemaVersion',
  'layoutVersion',
  'workspaceRoot',
  'commonDir',
  'workspaceId',
  'project',
  'cloneKey',
  'projectKey',
] as const;

function isCanonicalAbsoluteRoot(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4096) return false;
  if (!value.startsWith('/') || value === '/' || value.endsWith('/')) return false;
  if (value.includes('//') || value.includes('\\') || value.includes(':') || hasControlCharacters(value)) return false;
  const normalized = value.normalize('NFC');
  if (normalized !== value) return false;
  return value.slice(1).split('/').every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}

function assertCanonicalRoot(value: unknown, field: string, stage: string): string {
  if (!isCanonicalAbsoluteRoot(value)) {
    fail('INVALID_BINDING', stage, field + ' must be a normalized absolute directory without dot segments, spelling aliases or forbidden characters');
  }
  return value;
}

export function isWithinDirectory(root: string, candidate: string): boolean {
  if (!isCanonicalAbsoluteRoot(root) || !isCanonicalAbsoluteRoot(candidate)) return false;
  const rootSegments = root.slice(1).split('/');
  const candidateSegments = candidate.slice(1).split('/');
  if (rootSegments.length > candidateSegments.length) return false;
  return rootSegments.every((segment, index) => segment === candidateSegments[index]);
}

function assertWorkspaceId(value: unknown, stage: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{32}$/.test(value)) fail('INVALID_BINDING', stage, 'workspaceId must be 32 lowercase hex characters');
  return value;
}

function assertProjectName(value: unknown, stage: string): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(value)) fail('INVALID_BINDING', stage, 'project must match [A-Za-z0-9_-]{1,64}');
  return value;
}

function assertProjectKey(value: unknown, stage: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) fail('INVALID_BINDING', stage, 'projectKey must be 64 lowercase hex characters');
  return value;
}

function assertCloneKey(value: unknown, stage: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 200) fail('INVALID_BINDING', stage, 'cloneKey must be a short non-empty string');
  if (value.includes('/') || value.includes('\\') || value.includes(':') || hasControlCharacters(value)) fail('INVALID_BINDING', stage, 'cloneKey contains forbidden characters');
  try {
    const generated = generateLayoutPath('runner', { cloneKey: value });
    const classified = classifyLayoutPath('H', generated.path);
    if (generated.id !== 'runner' || generated.root !== 'H' || !classified.ok || classified.id !== 'runner') {
      fail('INVALID_BINDING', stage, 'cloneKey is not accepted by the runner ledger template');
    }
  } catch (error) {
    if (error instanceof FixedLayoutInitError) throw error;
    fail('INVALID_BINDING', stage, 'cloneKey is not accepted by the runner ledger template');
  }
  return value;
}

function validateMetadataFields(input: Record<string, unknown>, stage: string): FixedLayoutMetadataFields {
  return Object.freeze({
    workspaceRoot: assertCanonicalRoot(input.workspaceRoot, 'workspaceRoot', stage),
    commonDir: assertCanonicalRoot(input.commonDir, 'commonDir', stage),
    workspaceId: assertWorkspaceId(input.workspaceId, stage),
    project: assertProjectName(input.project, stage),
    cloneKey: assertCloneKey(input.cloneKey, stage),
    projectKey: assertProjectKey(input.projectKey, stage),
  });
}

export function createFixedLayoutMetadata(fields: FixedLayoutMetadataFields): FixedLayoutMetadata {
  if (!isRecord(fields)) fail('INVALID_METADATA', 'metadata', 'metadata input must be an object');
  const validated = validateMetadataFields(fields as unknown as Record<string, unknown>, 'metadata');
  const metadata: FixedLayoutMetadata = {
    schemaVersion: 1,
    layoutVersion: 1,
    workspaceRoot: validated.workspaceRoot,
    commonDir: validated.commonDir,
    workspaceId: validated.workspaceId,
    project: validated.project,
    cloneKey: validated.cloneKey,
    projectKey: validated.projectKey,
  };
  return Object.freeze(metadata);
}

export function encodeFixedLayoutMetadata(metadata: FixedLayoutMetadata): string {
  const canonical = createFixedLayoutMetadata(metadata as FixedLayoutMetadataFields);
  return JSON.stringify(canonical) + '\n';
}

export function decodeFixedLayoutMetadata(input: unknown): FixedLayoutMetadata {
  if (typeof input !== 'string' && !(input instanceof Uint8Array)) fail('INVALID_METADATA', 'metadata', 'metadata bytes must be a string or Uint8Array');
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  if (bytes.byteLength === 0) fail('INVALID_METADATA', 'metadata', 'metadata is empty');
  if (bytes.byteLength > FIXED_LAYOUT_METADATA_MAX_BYTES) fail('METADATA_TOO_LARGE', 'metadata', 'metadata exceeds the 16KiB bound');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail('INVALID_METADATA_ENCODING', 'metadata', 'metadata is not valid UTF-8');
  }
  if (!text.endsWith('\n')) fail('NON_CANONICAL_METADATA', 'metadata', 'metadata must end with exactly one newline');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    fail('INVALID_METADATA_JSON', 'metadata', 'metadata is not valid JSON');
  }
  if (!isRecord(parsed)) fail('INVALID_METADATA', 'metadata', 'metadata must be a JSON object');
  const keys = Object.keys(parsed);
  if (keys.length !== FIXED_LAYOUT_METADATA_FIELDS.length) fail('NON_CANONICAL_METADATA', 'metadata', 'metadata fields are missing or unknown');
  for (let i = 0; i < keys.length; i += 1) {
    if (keys[i] !== FIXED_LAYOUT_METADATA_FIELDS[i]) fail('NON_CANONICAL_METADATA', 'metadata', 'metadata fields are missing, reordered or unknown');
  }
  if (parsed.schemaVersion !== 1) fail('UNSUPPORTED_VERSION', 'metadata', 'unsupported metadata schemaVersion');
  if (parsed.layoutVersion !== 1) fail('UNSUPPORTED_VERSION', 'metadata', 'unsupported metadata layoutVersion');
  const fields = validateMetadataFields(parsed, 'metadata');
  const canonical = createFixedLayoutMetadata(fields);
  if (encodeFixedLayoutMetadata(canonical) !== text) fail('NON_CANONICAL_METADATA', 'metadata', 'metadata is not in canonical encoding');
  return canonical;
}

export function metadataMatchesBinding(metadata: FixedLayoutMetadata, binding: LayoutBinding): boolean {
  return metadata.workspaceRoot === binding.workspaceRoot
    && metadata.commonDir === binding.commonDir
    && metadata.workspaceId === binding.workspaceId
    && metadata.project === binding.project
    && metadata.cloneKey === binding.cloneKey
    && metadata.projectKey === binding.projectKey;
}

// ---------------------------------------------------------------- authority

export type FixtureAction = 'inspect' | 'init' | 'rollback' | 'legacy';

export interface FixtureAuthority {
  readonly capabilityId: string;
  readonly rootPath: string;
  readonly device: string;
  readonly inode: string;
  readonly generation: number;
  readonly allowedRoots: readonly string[];
  readonly actions: readonly FixtureAction[];
  readonly expiresAt: number;
}

const FIXTURE_ACTIONS: readonly FixtureAction[] = Object.freeze(['inspect', 'init', 'rollback', 'legacy']);
const AUTHORITY_STATES = new WeakMap<object, { revoked: boolean }>();

export interface FixtureAuthoritySpec {
  readonly rootPath: string;
  readonly device: string;
  readonly inode: string;
  readonly generation: number;
  readonly allowedRoots: readonly string[];
  readonly actions: readonly FixtureAction[];
  readonly expiresAt: number;
}

export function createFixtureAuthority(spec: FixtureAuthoritySpec): FixtureAuthority {
  if (!isRecord(spec)) fail('INVALID_AUTHORITY', 'authority', 'authority spec must be an object');
  const rootPath = assertCanonicalRoot(spec.rootPath, 'rootPath', 'authority');
  if (typeof spec.device !== 'string' || !/^[0-9]+$/.test(spec.device)) fail('INVALID_AUTHORITY', 'authority', 'device must be a decimal string');
  if (typeof spec.inode !== 'string' || !/^[0-9]+$/.test(spec.inode)) fail('INVALID_AUTHORITY', 'authority', 'inode must be a decimal string');
  if (!Number.isSafeInteger(spec.generation) || spec.generation < 1) fail('INVALID_AUTHORITY', 'authority', 'generation must be a positive safe integer');
  if (!Array.isArray(spec.allowedRoots) || spec.allowedRoots.length === 0) fail('INVALID_AUTHORITY', 'authority', 'allowedRoots must be a non-empty array');
  const allowedRoots = spec.allowedRoots.map((root) => assertCanonicalRoot(root, 'allowedRoots', 'authority'));
  if (!Array.isArray(spec.actions) || spec.actions.length === 0) fail('INVALID_AUTHORITY', 'authority', 'actions must be a non-empty array');
  for (const action of spec.actions) {
    if (!FIXTURE_ACTIONS.includes(action)) fail('INVALID_AUTHORITY', 'authority', 'unknown fixture action');
  }
  if (!Number.isFinite(spec.expiresAt) || spec.expiresAt <= 0) fail('INVALID_AUTHORITY', 'authority', 'expiresAt must be a finite positive number');
  const authority: FixtureAuthority = Object.freeze({
    capabilityId: randomBytes(16).toString('hex'),
    rootPath,
    device: spec.device,
    inode: spec.inode,
    generation: spec.generation,
    allowedRoots: Object.freeze(allowedRoots),
    actions: Object.freeze([...spec.actions]),
    expiresAt: spec.expiresAt,
  });
  AUTHORITY_STATES.set(authority, { revoked: false });
  return authority;
}

export function revokeFixtureAuthority(authority: unknown): boolean {
  if (!isRecord(authority)) return false;
  const state = AUTHORITY_STATES.get(authority as object);
  if (state === undefined) return false;
  state.revoked = true;
  return true;
}

export interface AuthorityCheck {
  readonly now: number;
  readonly action: FixtureAction;
  readonly roots: readonly string[];
}

export function assertAuthority(authority: unknown, check: AuthorityCheck): asserts authority is FixtureAuthority {
  if (!isRecord(authority)) fail('CAPABILITY_REQUIRED', 'authority', 'a fixture authority capability is required');
  const candidate = authority as unknown as FixtureAuthority;
  const state = AUTHORITY_STATES.get(candidate);
  if (state === undefined) fail('CAPABILITY_REQUIRED', 'authority', 'the authority capability was not issued in this process');
  if (state.revoked) fail('CAPABILITY_REVOKED', 'authority', 'the authority capability has been revoked');
  if (!Number.isFinite(check.now) || !Number.isFinite(candidate.expiresAt) || check.now > candidate.expiresAt) fail('CAPABILITY_EXPIRED', 'authority', 'the authority capability is outside its validity window');
  if (!candidate.actions.includes(check.action)) fail('CAPABILITY_ACTION_DENIED', 'authority', 'the authority capability does not allow this action');
  for (const root of check.roots) {
    if (typeof root !== 'string' || !isCanonicalAbsoluteRoot(root)) fail('CAPABILITY_ROOT_DENIED', 'authority', 'a requested root is not a canonical directory covered by the authority');
    const covered = candidate.allowedRoots.some((allowed) => isWithinDirectory(allowed, root));
    if (!covered) fail('CAPABILITY_ROOT_DENIED', 'authority', 'a requested root is outside the authority allowlist');
  }
}

export function isFixtureAuthorityUsable(authority: unknown, check: AuthorityCheck): boolean {
  try {
    assertAuthority(authority, check);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- binding and observation

export interface LayoutBinding {
  readonly workspaceRoot: string;
  readonly commonDir: string;
  readonly linkedCheckoutRoot: string;
  readonly workspaceId: string;
  readonly project: string;
  readonly cloneKey: string;
  readonly projectKey: string;
}

export function assertLayoutBinding(binding: unknown): asserts binding is LayoutBinding {
  if (!isRecord(binding)) fail('INVALID_BINDING', 'binding', 'binding must be an object');
  const workspaceRoot = assertCanonicalRoot(binding.workspaceRoot, 'workspaceRoot', 'binding');
  const commonDir = assertCanonicalRoot(binding.commonDir, 'commonDir', 'binding');
  const linkedCheckoutRoot = assertCanonicalRoot(binding.linkedCheckoutRoot, 'linkedCheckoutRoot', 'binding');
  if (linkedCheckoutRoot === workspaceRoot || isWithinDirectory(workspaceRoot, linkedCheckoutRoot) || isWithinDirectory(linkedCheckoutRoot, workspaceRoot)) {
    fail('INVALID_BINDING', 'binding', 'the linked checkout must be a distinct tree outside the main tree');
  }
  assertWorkspaceId(binding.workspaceId, 'binding');
  assertProjectName(binding.project, 'binding');
  assertCloneKey(binding.cloneKey, 'binding');
  assertProjectKey(binding.projectKey, 'binding');
  if (commonDir === workspaceRoot) fail('INVALID_BINDING', 'binding', 'commonDir cannot equal workspaceRoot');
  if (isWithinDirectory(commonDir, linkedCheckoutRoot) || isWithinDirectory(linkedCheckoutRoot, commonDir)) {
    fail('INVALID_BINDING', 'binding', 'commonDir must not overlap the linked checkout root');
  }
}

export interface FixtureRootObservation {
  readonly rootPath: string;
  readonly device: string;
  readonly inode: string;
  readonly generation: number;
}

export interface ExcludeSnapshot {
  readonly exists: boolean;
  readonly bytes: string;
  readonly mode: number | null;
}

export interface ExcludeObservation extends ExcludeSnapshot {
  readonly path: string;
  readonly mainResolved: string;
  readonly linkedResolved: string;
}

export interface TreeObservation {
  readonly trackedPf: boolean;
  readonly stagedPf: boolean;
  readonly headPf: boolean;
  readonly pfExists: boolean;
  readonly pfMode: number | null;
  readonly pfEntryNames: readonly string[];
  readonly layoutExists: boolean;
  readonly layoutBytes: string | null;
  readonly layoutMode: number | null;
  readonly layoutNlink: number | null;
  readonly layoutIsFile: boolean;
  readonly layoutIsLink: boolean;
}

export interface LayoutInitObservation {
  readonly fixture: FixtureRootObservation;
  readonly workspaceId: string;
  readonly mainRoot: LayoutWorkspaceLocation;
  readonly mainSubdir: LayoutWorkspaceLocation;
  readonly linkedRoot: LayoutWorkspaceLocation;
  readonly linkedSubdir: LayoutWorkspaceLocation;
  readonly origin: string | null;
  readonly runnerLedgerRoot: string;
  readonly runnerLedgerInWorktree: boolean;
  readonly exclude: ExcludeObservation;
  readonly mainTree: TreeObservation;
  readonly linkedTree: TreeObservation;
}

function checkWorkspaceLocation(
  location: LayoutWorkspaceLocation,
  expected: { checkoutRoot: string; workspaceRoot: string; commonDir: string; isLinked: boolean; gitDir: string },
  label: string,
): void {
  if (!isRecord(location)) fail('INVALID_OBSERVATION', 'identity', label + ' is missing');
  if (location.checkoutRoot !== expected.checkoutRoot || location.workspaceRoot !== expected.workspaceRoot || location.commonDir !== expected.commonDir || location.isLinked !== expected.isLinked || location.gitDir !== expected.gitDir) {
    fail('WORKSPACE_BINDING_MISMATCH', 'identity', label + ' does not match the bound workspace');
  }
}

export function assertObservationIdentity(binding: LayoutBinding, authority: FixtureAuthority, observation: LayoutInitObservation): void {
  if (!isRecord(observation)) fail('INVALID_OBSERVATION', 'identity', 'observation is missing');
  const fixture = observation.fixture;
  if (!isRecord(fixture)) fail('INVALID_OBSERVATION', 'identity', 'fixture observation is missing');
  if (fixture.rootPath !== authority.rootPath || fixture.device !== authority.device || fixture.inode !== authority.inode || fixture.generation !== authority.generation) {
    fail('FIXTURE_IDENTITY_MISMATCH', 'identity', 'the observed fixture identity differs from the capability authority');
  }
  if (observation.workspaceId !== binding.workspaceId) fail('WORKSPACE_ID_MISMATCH', 'identity', 'the observed workspaceId differs from the bound workspace');
  const mainGitDir = binding.commonDir;
  checkWorkspaceLocation(observation.mainRoot, { checkoutRoot: binding.workspaceRoot, workspaceRoot: binding.workspaceRoot, commonDir: binding.commonDir, isLinked: false, gitDir: mainGitDir }, 'mainRoot');
  checkWorkspaceLocation(observation.mainSubdir, { checkoutRoot: binding.workspaceRoot, workspaceRoot: binding.workspaceRoot, commonDir: binding.commonDir, isLinked: false, gitDir: mainGitDir }, 'mainSubdir');
  const linkedGitDir = observation.linkedRoot?.gitDir;
  const linkedWorktreesRoot = binding.commonDir + '/worktrees';
  if (typeof linkedGitDir !== 'string' || !isCanonicalAbsoluteRoot(linkedGitDir) || linkedGitDir === linkedWorktreesRoot || !isWithinDirectory(linkedWorktreesRoot, linkedGitDir)) {
    fail('WORKSPACE_BINDING_MISMATCH', 'identity', 'the linked checkout gitDir is not a linked worktree gitdir under commonDir');
  }
  checkWorkspaceLocation(observation.linkedRoot, { checkoutRoot: binding.linkedCheckoutRoot, workspaceRoot: binding.workspaceRoot, commonDir: binding.commonDir, isLinked: true, gitDir: linkedGitDir }, 'linkedRoot');
  checkWorkspaceLocation(observation.linkedSubdir, { checkoutRoot: binding.linkedCheckoutRoot, workspaceRoot: binding.workspaceRoot, commonDir: binding.commonDir, isLinked: true, gitDir: linkedGitDir }, 'linkedSubdir');
  if (observation.origin !== null) fail('ORIGIN_PRESENT', 'identity', 'a git origin remote exists; projectKey is local-only and cannot be bound');
  if (observation.runnerLedgerInWorktree !== false) fail('RUNNER_LEDGER_UNBOUND', 'identity', 'runner ledger is not bound to an isolated non-worktree flow home');
  assertCanonicalRoot(observation.runnerLedgerRoot, 'runnerLedgerRoot', 'identity');
  if (basename(observation.runnerLedgerRoot) !== binding.cloneKey) fail('CLONE_KEY_MISMATCH', 'identity', 'runner ledger root basename differs from the bound cloneKey');
  if (isWithinDirectory(binding.workspaceRoot, observation.runnerLedgerRoot)) fail('CLONE_KEY_MISMATCH', 'identity', 'runner ledger root is inside the workspace');
  const excluded = observation.exclude;
  if (!isRecord(excluded)) fail('INVALID_OBSERVATION', 'identity', 'exclude observation is missing');
  if (excluded.path !== binding.commonDir + '/info/exclude') fail('EXCLUDE_PATH_MISMATCH', 'identity', 'the git exclude path is not under the bound commonDir');
  if (excluded.mainResolved !== excluded.path || excluded.linkedResolved !== excluded.path) fail('EXCLUDE_PATH_MISMATCH', 'identity', 'main and linked git exclude resolution do not agree with commonDir/info/exclude');
  if (excluded.exists === true) {
    if (typeof excluded.bytes !== 'string' || !Number.isInteger(excluded.mode)) fail('INVALID_OBSERVATION', 'identity', 'existing exclude snapshot has invalid bytes/mode');
  } else if (excluded.exists === false) {
    if (excluded.bytes !== '' || excluded.mode !== null) fail('INVALID_OBSERVATION', 'identity', 'missing exclude snapshot must have empty bytes and null mode');
  } else {
    fail('INVALID_OBSERVATION', 'identity', 'exclude.exists must be boolean');
  }
}

function observationStateDigest(observation: LayoutInitObservation): string {
  return JSON.stringify({
    fixture: observation.fixture,
    workspaceId: observation.workspaceId,
    exclude: { exists: observation.exclude.exists, bytes: observation.exclude.bytes, mode: observation.exclude.mode },
    mainTree: observation.mainTree,
    linkedTree: observation.linkedTree,
  });
}

// ---------------------------------------------------------------- exclusion planning

export interface ExcludePlanAppend {
  readonly action: 'append';
  readonly nextBytes: string;
  readonly ruleLine: number;
}
export interface ExcludePlanNone {
  readonly action: 'none';
  readonly nextBytes: string;
  readonly ruleLine: number;
}
export interface ExcludePlanRefuse {
  readonly action: 'refuse';
  readonly reason: string;
}
export type ExcludePlan = ExcludePlanAppend | ExcludePlanNone | ExcludePlanRefuse;

export function planExcludeEdit(text: string): ExcludePlan {
  if (typeof text !== 'string') return { action: 'refuse', reason: 'exclude content is not text' };
  if (Buffer.byteLength(text, 'utf8') > 64 * 1024) return { action: 'refuse', reason: 'existing exclude exceeds 64KiB' };
  const lfCount = (text.match(/\n/g) ?? []).length;
  const crlfCount = (text.match(/\r\n/g) ?? []).length;
  if (crlfCount > 0 && crlfCount !== lfCount) return { action: 'refuse', reason: 'existing exclude mixes line endings' };
  const eol = crlfCount > 0 ? '\r\n' : '\n';
  const rawLines = text.split('\n');
  let exact = 0;
  let exactLine = 0;
  for (let i = 0; i < rawLines.length; i += 1) {
    if (i === rawLines.length - 1 && rawLines[i] === '') continue;
    let line = rawLines[i];
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (line.includes('\r')) return { action: 'refuse', reason: 'existing exclude contains a bare carriage return' };
    if (line.trim() === '') continue;
    if (line.trimStart().startsWith('#')) continue;
    if (line === FIXED_LAYOUT_EXCLUSION_RULE) {
      exact += 1;
      exactLine = i + 1;
      if (exact > 1) return { action: 'refuse', reason: 'existing exclude contains the exact rule more than once' };
      continue;
    }
    // Any other existing pattern is preserved verbatim. Git is the authority:
    // the preflight check-ignore probes refuse a file that already hides .pf,
    // and the post-publication probes prove the appended anchored rule wins.
    continue;
  }
  if (exact === 1) return { action: 'none', nextBytes: text, ruleLine: exactLine };
  const separator = text.length === 0 ? '' : (text.endsWith('\n') ? '' : eol);
  const nextBytes = text + separator + FIXED_LAYOUT_EXCLUSION_RULE + eol;
  const ruleStart = nextBytes.length - eol.length - FIXED_LAYOUT_EXCLUSION_RULE.length;
  const ruleLine = nextBytes.slice(0, ruleStart).split('\n').length;
  return { action: 'append', nextBytes, ruleLine };
}

// ---------------------------------------------------------------- git observation helpers

export interface GitProbeResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
}

export interface CheckIgnoreHit {
  readonly source: string;
  readonly line: number;
  readonly pattern: string;
  readonly path: string;
}

export type ExcludeTree = 'main' | 'linked';

export function parseCheckIgnoreVerbose(stdout: string): CheckIgnoreHit[] {
  const hits: CheckIgnoreHit[] = [];
  for (const line of stdout.split('\n')) {
    if (line.length === 0) continue;
    const tab = line.indexOf('\t');
    if (tab === -1) fail('MALFORMED_GIT_OUTPUT', 'check-ignore', 'check-ignore verbose line has no path separator');
    const head = line.slice(0, tab);
    const path = line.slice(tab + 1);
    const match = /^(.*):([0-9]+):(.*)$/.exec(head);
    if (match === null) fail('MALFORMED_GIT_OUTPUT', 'check-ignore', 'check-ignore verbose line has no source, line and pattern');
    hits.push(Object.freeze({ source: match[1], line: Number(match[2]), pattern: match[3], path }));
  }
  return hits;
}

function verifyTreeExclusion(io: LayoutInitIo, observation: LayoutInitObservation, tree: ExcludeTree, relativePath: string, shouldHit: boolean, ruleLine: number): void {
  const result = io.checkIgnore(tree, relativePath);
  if (result.timedOut === true || result.status === null) fail('GIT_FAILED', 'exclude:verify', 'git check-ignore did not complete');
  if (shouldHit) {
    if (result.status !== 0) fail('EXCLUDE_NOT_EFFECTIVE', 'exclude:verify', 'git check-ignore did not match the required .pf rule for ' + relativePath);
    let hits: CheckIgnoreHit[];
    try {
      hits = parseCheckIgnoreVerbose(result.stdout);
    } catch (error) {
      if (error instanceof FixedLayoutInitError) throw new FixedLayoutInitError(error.code, 'exclude:verify', error.reason);
      throw error;
    }
    if (hits.length !== 1) fail('MALFORMED_GIT_OUTPUT', 'exclude:verify', 'git check-ignore returned an unexpected number of hitting rules');
    const hit = hits[0];
    if (hit.path !== relativePath) fail('MALFORMED_GIT_OUTPUT', 'exclude:verify', 'git check-ignore reported a different path');
    if (hit.line !== ruleLine) fail('EXCLUDE_SOURCE_MISMATCH', 'exclude:verify', 'the matching rule line differs from the recorded exclude line');
    if (hit.pattern !== FIXED_LAYOUT_EXCLUSION_RULE) fail('EXCLUDE_SOURCE_MISMATCH', 'exclude:verify', 'the matching rule is not the root-anchored /.pf/ pattern');
    const checkoutRoot = tree === 'main' ? observation.mainRoot.checkoutRoot : observation.linkedRoot.checkoutRoot;
    const source = hit.source.startsWith('/') ? posix.normalize(hit.source) : posix.resolve(checkoutRoot, hit.source);
    if (source !== observation.exclude.path) fail('EXCLUDE_SOURCE_MISMATCH', 'exclude:verify', 'git check-ignore source is not the bound commonDir/info/exclude');
  } else {
    if (result.status === 0) fail('EXCLUDE_OVERMATCH', 'exclude:verify', 'the .pf rule unexpectedly matched a path outside .pf: ' + relativePath);
    if (result.status !== 1) fail('GIT_FAILED', 'exclude:verify', 'git check-ignore failed for ' + relativePath);
    if (result.stdout.trim() !== '') fail('MALFORMED_GIT_OUTPUT', 'exclude:verify', 'a non-matching path returned rule output');
  }
}

function verifyStatus(io: LayoutInitIo): void {
  for (const tree of ['main', 'linked'] as const) {
    const result = io.status(tree);
    if (result.timedOut === true || result.status !== 0) fail('GIT_FAILED', 'status', 'git status failed in the ' + tree + ' checkout');
    const lines = result.stdout.split('\n').filter((line) => line.length > 0);
    let sentinelSeen = false;
    for (const line of lines) {
      const payload = line.length > 3 ? line.slice(3) : '';
      if (payload === '.pf' || payload.startsWith('.pf/')) fail('STATUS_SHOWS_PF', 'status', 'git status exposes a .pf path in the ' + tree + ' checkout');
      if (payload === FIXED_LAYOUT_UNTRACKED_SENTINEL) sentinelSeen = true;
    }
    if (!sentinelSeen) fail('STATUS_SENTINEL_MISSING', 'status', 'the untracked sentinel is not visible in git status for the ' + tree + ' checkout');
  }
}

function verifyExclusionNow(io: LayoutInitIo, observation: LayoutInitObservation, ruleLine: number): void {
  for (const tree of ['main', 'linked'] as const) {
    verifyTreeExclusion(io, observation, tree, '.pf/layout.json', true, ruleLine);
    verifyTreeExclusion(io, observation, tree, '.pf/probe', true, ruleLine);
    verifyTreeExclusion(io, observation, tree, '.pf-old/probe', false, ruleLine);
    verifyTreeExclusion(io, observation, tree, 'sub/.pf/probe', false, ruleLine);
  }
  verifyStatus(io);
}

function verifyNoExclusionBeforeAppend(io: LayoutInitIo): void {
  for (const tree of ['main', 'linked'] as const) {
    for (const relativePath of ['.pf/layout.json', '.pf/probe', '.pf-old/probe', 'sub/.pf/probe']) {
      const result = io.checkIgnore(tree, relativePath);
      if (result.timedOut === true || result.status === null) fail('GIT_FAILED', 'exclude-preflight', 'git check-ignore did not complete');
      if (result.status === 0) fail('EXCLUDE_CONFLICT', 'exclude-preflight', 'a path under .pf is already ignored before the single append');
      if (result.status !== 1) fail('GIT_FAILED', 'exclude-preflight', 'git check-ignore failed during exclusion preflight');
      if (result.stdout.trim() !== '') fail('MALFORMED_GIT_OUTPUT', 'exclude-preflight', 'a non-matching path returned rule output');
    }
  }
  verifyStatus(io);
}

// ---------------------------------------------------------------- port and step records

export interface StagedHandle {
  readonly token: string;
  readonly kind: 'exclude' | 'layout';
  readonly sha256: string;
  readonly bytes: number;
}

export interface LayoutInitIo {
  observe(authority: FixtureAuthority): LayoutInitObservation;
  stageExclude(input: { readonly nextBytes: string; readonly prior: ExcludeSnapshot }): StagedHandle;
  syncExclude(handle: StagedHandle): void;
  publishExclude(handle: StagedHandle): void;
  discardStaged(handle: StagedHandle): void;
  checkIgnore(tree: ExcludeTree, relativePath: string): GitProbeResult;
  status(tree: ExcludeTree): GitProbeResult;
  createPfDirectory(): void;
  stageLayout(bytes: string): StagedHandle;
  syncLayout(handle: StagedHandle): void;
  publishLayout(handle: StagedHandle): void;
  readLayout(): { readonly bytes: string; readonly mode: number; readonly nlink: number };
  removeLayout(expectedBytes: string): void;
  removePfDirectory(): void;
  restoreExclude(prior: ExcludeSnapshot): void;
}

export type LayoutStepOutcome = 'ok' | 'failed' | 'compensated' | 'compensation_failed' | 'skipped';

export interface LayoutStepEvent {
  readonly seq: number;
  readonly stage: string;
  readonly outcome: LayoutStepOutcome;
  readonly detail?: string;
}

function errorDetail(error: unknown): string {
  if (error instanceof FixedLayoutInitError) return error.code + ': ' + error.reason;
  return messageOf(error).slice(0, 240);
}

function attempt<T>(steps: LayoutStepEvent[], stage: string, fn: () => T): T {
  try {
    const value = fn();
    steps.push(Object.freeze({ seq: steps.length + 1, stage, outcome: 'ok' as const }));
    return value;
  } catch (error) {
    steps.push(Object.freeze({ seq: steps.length + 1, stage, outcome: 'failed' as const, detail: errorDetail(error) }));
    throw error;
  }
}

// ---------------------------------------------------------------- init planning

interface InitPlan {
  readonly binding: LayoutBinding;
  readonly observation: LayoutInitObservation;
  readonly metadata: FixedLayoutMetadata;
  readonly metadataBytes: string;
  readonly metadataSha256: string;
  readonly exclusion: ExcludePlanAppend | ExcludePlanNone;
  readonly alreadyApplied: boolean;
  readonly baselineDigest: string;
}

function buildInitPlan(binding: LayoutBinding, observation: LayoutInitObservation, io: LayoutInitIo): InitPlan {
  const metadata = createFixedLayoutMetadata({
    workspaceRoot: binding.workspaceRoot,
    commonDir: binding.commonDir,
    workspaceId: binding.workspaceId,
    project: binding.project,
    cloneKey: binding.cloneKey,
    projectKey: binding.projectKey,
  });
  const metadataBytes = encodeFixedLayoutMetadata(metadata);
  const metadataSha256 = sha256OfText(metadataBytes);
  const mainTree = observation.mainTree;
  const linkedTree = observation.linkedTree;
  if (mainTree.trackedPf || mainTree.stagedPf || mainTree.headPf || linkedTree.trackedPf || linkedTree.stagedPf || linkedTree.headPf) {
    fail('PF_IS_TRACKED', 'git-boundary', 'the .pf target has a tracked, staged or HEAD entry');
  }
  if (linkedTree.pfExists) fail('PF_IN_LINKED_CHECKOUT', 'git-boundary', 'the linked checkout contains a .pf directory; it is not a fixed-layout target');
  let alreadyApplied = false;
  if (mainTree.pfExists) {
    if (mainTree.pfEntryNames.length !== 1 || mainTree.pfEntryNames[0] !== 'layout.json') fail('UNEXPECTED_PF_CONTENTS', 'preflight', 'the existing .pf directory contains unexpected entries');
    if (!mainTree.layoutExists || !mainTree.layoutIsFile || mainTree.layoutIsLink) fail('UNEXPECTED_PF_CONTENTS', 'preflight', 'the existing layout target is not a regular file');
    if (mainTree.layoutNlink !== 1) fail('UNEXPECTED_LINK_COUNT', 'preflight', 'the existing layout target must have exactly one link');
    if (mainTree.layoutMode !== 0o600 || mainTree.pfMode !== 0o700) fail('UNSAFE_PERMISSIONS', 'preflight', 'existing layout permissions differ from file 0600 inside directory 0700');
    if (mainTree.layoutBytes !== metadataBytes) fail('EXISTING_METADATA_MISMATCH', 'preflight', 'existing layout metadata does not equal the canonical metadata for this binding');
    alreadyApplied = true;
  } else {
    if (mainTree.layoutExists || mainTree.layoutBytes !== null || mainTree.layoutMode !== null || mainTree.layoutNlink !== null || mainTree.layoutIsFile || mainTree.layoutIsLink) {
      fail('PF_STATE_CONTRADICTION', 'preflight', 'layout leaf state contradicts a missing .pf directory');
    }
    if (mainTree.pfMode !== null || mainTree.pfEntryNames.length !== 0) fail('PF_STATE_CONTRADICTION', 'preflight', '.pf directory state contradicts a missing directory');
  }
  const exclusion = planExcludeEdit(observation.exclude.bytes);
  if (exclusion.action === 'refuse') fail('EXCLUDE_CONFLICT', 'exclude-preflight', exclusion.reason);
  if (alreadyApplied && exclusion.action !== 'none') fail('EXISTING_LAYOUT_WITHOUT_EXCLUDE', 'exclude-preflight', 'an existing layout requires the existing exact /.pf/ exclude rule');
  if (exclusion.action === 'none') verifyExclusionNow(io, observation, exclusion.ruleLine);
  else verifyNoExclusionBeforeAppend(io);
  return {
    binding,
    observation,
    metadata,
    metadataBytes,
    metadataSha256,
    exclusion,
    alreadyApplied,
    baselineDigest: observationStateDigest(observation),
  };
}

function verifyLayoutReadback(io: LayoutInitIo, metadataBytes: string): void {
  const readback = io.readLayout();
  if (readback.bytes !== metadataBytes) fail('LAYOUT_READBACK_MISMATCH', 'layout:readback', 'readback bytes differ from the staged metadata');
  if (readback.mode !== 0o600) fail('LAYOUT_READBACK_MISMATCH', 'layout:readback', 'layout mode is not 0600');
  if (readback.nlink !== 1) fail('LAYOUT_READBACK_MISMATCH', 'layout:readback', 'layout does not have exactly one link');
}

function verifyFinalState(io: LayoutInitIo, authority: FixtureAuthority, plan: InitPlan): void {
  const observation = io.observe(authority);
  assertObservationIdentity(plan.binding, authority, observation);
  const mainTree = observation.mainTree;
  const expectedExclude = plan.exclusion.action === 'append' ? plan.exclusion.nextBytes : plan.observation.exclude.bytes;
  if (!mainTree.pfExists || mainTree.pfMode !== 0o700) fail('FINAL_STATE_MISMATCH', 'layout:final-check', 'the .pf directory is missing or has the wrong mode');
  if (mainTree.pfEntryNames.length !== 1 || mainTree.pfEntryNames[0] !== 'layout.json') fail('FINAL_STATE_MISMATCH', 'layout:final-check', 'the .pf directory has unexpected entries after publication');
  if (mainTree.layoutBytes !== plan.metadataBytes || mainTree.layoutMode !== 0o600 || mainTree.layoutNlink !== 1 || !mainTree.layoutIsFile || mainTree.layoutIsLink) {
    fail('FINAL_STATE_MISMATCH', 'layout:final-check', 'the published layout leaf does not match the staged metadata');
  }
  if (mainTree.trackedPf || mainTree.stagedPf || mainTree.headPf) fail('FINAL_STATE_MISMATCH', 'layout:final-check', 'a .pf path became tracked or staged during initialization');
  if (observation.linkedTree.pfExists) fail('FINAL_STATE_MISMATCH', 'layout:final-check', 'the linked checkout unexpectedly contains .pf');
  if (observation.exclude.exists !== true || observation.exclude.bytes !== expectedExclude) fail('FINAL_STATE_MISMATCH', 'layout:final-check', 'the exclude file does not equal the planned post-image');
}

// ---------------------------------------------------------------- init

export type InitState = 'refused' | 'unchanged' | 'planned' | 'applied' | 'rolled_back' | 'recovery_required';

export interface AppliedLayoutChange {
  readonly kind: 'fixed-layout-init-change';
  readonly workspaceRoot: string;
  readonly metadataSha256: string;
  readonly excludeChanged: boolean;
  readonly createdPfDirectory: boolean;
  readonly layoutCreated: boolean;
  readonly steps: readonly LayoutStepEvent[];
}

export interface LayoutInitOutcome {
  readonly state: InitState;
  readonly code: string | null;
  readonly stage: string | null;
  readonly reason: string | null;
  readonly steps: readonly LayoutStepEvent[];
  readonly metadataSha256: string | null;
  readonly change: AppliedLayoutChange | null;
  readonly differences?: readonly string[];
}

export interface LayoutInitOptions {
  readonly binding: LayoutBinding;
  readonly authority: FixtureAuthority;
  readonly now: number;
  readonly io: LayoutInitIo;
  readonly preview?: boolean;
}

interface ChangeInternal {
  readonly binding: LayoutBinding;
  readonly priorExclude: ExcludeSnapshot;
  readonly nextExcludeBytes: string;
  readonly exclusionChanged: boolean;
  readonly metadataBytes: string;
  readonly metadataSha256: string;
  readonly baselineDigest: string;
  readonly baselineLinkedTreeJson: string;
  status: 'issued' | 'rolling_back' | 'rolled_back' | 'recovery_required';
}

const CHANGE_INTERNAL = new WeakMap<object, ChangeInternal>();

function refusedOutcome(error: FixedLayoutInitError, steps: LayoutStepEvent[]): LayoutInitOutcome {
  return {
    state: 'refused',
    code: error.code,
    stage: error.stage,
    reason: error.reason,
    steps,
    metadataSha256: null,
    change: null,
  };
}

interface CompensationInput {
  readonly steps: LayoutStepEvent[];
  readonly binding: LayoutBinding;
  readonly authority: FixtureAuthority;
  readonly io: LayoutInitIo;
  readonly initial: LayoutInitObservation;
  readonly failure: FixedLayoutInitError;
  readonly priorExclude: ExcludeSnapshot;
  readonly nextExcludeBytes: string;
  readonly metadataBytes: string;
  readonly metadataSha256: string;
  readonly excludeToken: StagedHandle | null;
  readonly excludePublished: boolean;
  readonly pfCreated: boolean;
  readonly layoutToken: StagedHandle | null;
  readonly layoutPublished: boolean;
}

function compensationDifferences(input: CompensationInput, observation: LayoutInitObservation): string[] {
  const differences: string[] = [];
  const expectedExists = input.excludePublished ? true : input.priorExclude.exists;
  const expectedBytes = input.excludePublished ? input.nextExcludeBytes : input.priorExclude.bytes;
  const expectedMode = input.excludePublished ? (input.priorExclude.exists ? input.priorExclude.mode : 0o600) : input.priorExclude.mode;
  if (observation.exclude.exists !== expectedExists || observation.exclude.bytes !== expectedBytes || observation.exclude.mode !== expectedMode) {
    differences.push('exclude does not match the owned post-image');
  }
  const mainTree = observation.mainTree;
  if (input.layoutPublished) {
    if (!mainTree.pfExists || mainTree.pfMode !== 0o700 || mainTree.pfEntryNames.length !== 1 || mainTree.pfEntryNames[0] !== 'layout.json'
      || mainTree.layoutBytes !== input.metadataBytes || mainTree.layoutMode !== 0o600 || mainTree.layoutNlink !== 1 || !mainTree.layoutIsFile || mainTree.layoutIsLink) {
      differences.push('layout target does not match the owned post-image');
    }
  } else if (input.pfCreated) {
    const foreign = mainTree.pfEntryNames.filter((name) => !name.startsWith(FIXED_LAYOUT_LAYOUT_TEMP_PREFIX));
    const temps = mainTree.pfEntryNames.filter((name) => name.startsWith(FIXED_LAYOUT_LAYOUT_TEMP_PREFIX));
    if (!mainTree.pfExists || mainTree.pfMode !== 0o700 || mainTree.layoutExists || foreign.length !== 0 || temps.length > (input.layoutToken === null ? 0 : 1)) {
      differences.push('the created .pf directory contains unexpected content');
    }
    if (input.layoutToken === null && temps.length !== 0) differences.push('a layout staging file exists without an owned handle');
  } else if (JSON.stringify(mainTree) !== JSON.stringify(input.initial.mainTree)) {
    differences.push('main tree changed outside the recorded write set');
  }
  if (JSON.stringify(observation.linkedTree) !== JSON.stringify(input.initial.linkedTree)) differences.push('linked tree changed unexpectedly');
  return differences;
}

function recoveryOutcome(input: CompensationInput, differences: readonly string[], cause: FixedLayoutInitError): LayoutInitOutcome {
  return {
    state: 'recovery_required',
    code: cause.code,
    stage: cause.stage,
    reason: cause.reason,
    steps: input.steps,
    metadataSha256: input.metadataSha256,
    change: null,
    differences: Object.freeze([...differences]),
  };
}

function compensateInitFailure(input: CompensationInput): LayoutInitOutcome {
  const { steps, io, authority, binding } = input;
  let observed: LayoutInitObservation;
  try {
    observed = io.observe(authority);
    assertObservationIdentity(binding, authority, observed);
  } catch (error) {
    const err = toFixedError(error, 'rollback:observe');
    steps.push(Object.freeze({ seq: steps.length + 1, stage: 'rollback:observe', outcome: 'compensation_failed' as const, detail: errorDetail(error) }));
    return recoveryOutcome(input, ['post-failure observation failed'], err);
  }
  const differences = compensationDifferences(input, observed);
  if (differences.length > 0) return recoveryOutcome(input, differences, input.failure);
  try {
    if (input.layoutToken !== null && !input.layoutPublished) {
      attempt(steps, 'rollback:discard-layout', () => io.discardStaged(input.layoutToken as StagedHandle));
    }
    if (input.layoutPublished) attempt(steps, 'rollback:remove-layout', () => io.removeLayout(input.metadataBytes));
    if (input.pfCreated) attempt(steps, 'rollback:remove-pf-dir', () => io.removePfDirectory());
    if (input.excludeToken !== null && !input.excludePublished) {
      attempt(steps, 'rollback:discard-exclude', () => io.discardStaged(input.excludeToken as StagedHandle));
    }
    if (input.excludePublished) attempt(steps, 'rollback:restore-exclude', () => io.restoreExclude(input.priorExclude));
    attempt(steps, 'rollback:verify', () => {
      const restored = io.observe(authority);
      assertObservationIdentity(binding, authority, restored);
      if (observationStateDigest(restored) !== observationStateDigest(input.initial)) {
        fail('RESTORE_MISMATCH', 'rollback:verify', 'state after compensation differs from the baseline observation');
      }
    });
  } catch (error) {
    const err = toFixedError(error, 'rollback');
    return recoveryOutcome(input, ['compensation did not complete; manual recovery is required'], err);
  }
  return {
    state: 'rolled_back',
    code: input.failure.code,
    stage: input.failure.stage,
    reason: input.failure.reason,
    steps,
    metadataSha256: input.metadataSha256,
    change: null,
  };
}

export function initializeFixedLayout(options: LayoutInitOptions): LayoutInitOutcome {
  const steps: LayoutStepEvent[] = [];
  if (!isRecord(options)) return refusedOutcome(new FixedLayoutInitError('INVALID_OPTIONS', 'options', 'options must be an object'), steps);
  const rawBinding = options.binding as unknown;
  const roots: string[] = [];
  if (isRecord(rawBinding)) {
    if (typeof rawBinding.workspaceRoot === 'string') roots.push(rawBinding.workspaceRoot);
    if (typeof rawBinding.linkedCheckoutRoot === 'string') roots.push(rawBinding.linkedCheckoutRoot);
  }
  let plan: InitPlan;
  try {
    assertAuthority(options.authority, { now: options.now, action: 'init', roots });
    assertLayoutBinding(rawBinding);
    let observation: LayoutInitObservation;
    try {
      observation = options.io.observe(options.authority);
    } catch (error) {
      throw toFixedError(error, 'observe');
    }
    steps.push(Object.freeze({ seq: steps.length + 1, stage: 'observe', outcome: 'ok' as const }));
    assertObservationIdentity(rawBinding, options.authority, observation);
    plan = buildInitPlan(rawBinding, observation, options.io);
  } catch (error) {
    return refusedOutcome(toFixedError(error, 'preflight'), steps);
  }
  if (plan.alreadyApplied) {
    return { state: 'unchanged', code: null, stage: null, reason: null, steps, metadataSha256: plan.metadataSha256, change: null };
  }
  if (options.preview === true) {
    return { state: 'planned', code: null, stage: null, reason: null, steps, metadataSha256: plan.metadataSha256, change: null };
  }

  const binding = plan.binding;
  const priorExclude: ExcludeSnapshot = { exists: plan.observation.exclude.exists, bytes: plan.observation.exclude.bytes, mode: plan.observation.exclude.mode };
  const exclusionChanged = plan.exclusion.action === 'append';
  let excludeToken: StagedHandle | null = null;
  let excludePublished = false;
  let pfCreated = false;
  let layoutToken: StagedHandle | null = null;
  let layoutPublished = false;
  let currentStage = 'apply:start';

  try {
    if (plan.exclusion.action === 'append') {
      currentStage = 'exclude:stage';
      excludeToken = attempt(steps, 'exclude:stage', () => options.io.stageExclude({ nextBytes: (plan.exclusion as ExcludePlanAppend).nextBytes, prior: priorExclude }));
      currentStage = 'exclude:sync';
      attempt(steps, 'exclude:sync', () => options.io.syncExclude(excludeToken as StagedHandle));
      currentStage = 'exclude:publish';
      attempt(steps, 'exclude:publish', () => {
        options.io.publishExclude(excludeToken as StagedHandle);
        excludePublished = true;
      });
      currentStage = 'exclude:verify';
      attempt(steps, 'exclude:verify', () => verifyExclusionNow(options.io, plan.observation, plan.exclusion.ruleLine));
    }
    currentStage = 'layout:mkdir';
    attempt(steps, 'layout:mkdir', () => {
      options.io.createPfDirectory();
      pfCreated = true;
    });
    currentStage = 'layout:stage';
    layoutToken = attempt(steps, 'layout:stage', () => options.io.stageLayout(plan.metadataBytes));
    currentStage = 'layout:sync';
    attempt(steps, 'layout:sync', () => options.io.syncLayout(layoutToken as StagedHandle));
    currentStage = 'layout:publish';
    attempt(steps, 'layout:publish', () => {
      options.io.publishLayout(layoutToken as StagedHandle);
      layoutPublished = true;
    });
    currentStage = 'layout:readback';
    attempt(steps, 'layout:readback', () => verifyLayoutReadback(options.io, plan.metadataBytes));
    currentStage = 'layout:verify-exclude';
    attempt(steps, 'layout:verify-exclude', () => verifyExclusionNow(options.io, plan.observation, plan.exclusion.ruleLine));
    currentStage = 'layout:final-check';
    attempt(steps, 'layout:final-check', () => verifyFinalState(options.io, options.authority, plan));
  } catch (error) {
    const failure = toFixedError(error, currentStage);
    return compensateInitFailure({
      steps,
      binding,
      authority: options.authority,
      io: options.io,
      initial: plan.observation,
      failure,
      priorExclude,
      nextExcludeBytes: plan.exclusion.nextBytes,
      metadataBytes: plan.metadataBytes,
      metadataSha256: plan.metadataSha256,
      excludeToken,
      excludePublished,
      pfCreated,
      layoutToken,
      layoutPublished,
    });
  }

  const changeRecord: AppliedLayoutChange = Object.freeze({
    kind: 'fixed-layout-init-change' as const,
    workspaceRoot: binding.workspaceRoot,
    metadataSha256: plan.metadataSha256,
    excludeChanged: exclusionChanged,
    createdPfDirectory: true,
    layoutCreated: true,
    steps: Object.freeze([...steps]),
  });
  // The public change record is frozen; its private lifecycle record must stay
  // mutable so rollback can mark rolling_back, consumed, or recovery_required.
  CHANGE_INTERNAL.set(changeRecord, {
    binding,
    priorExclude,
    nextExcludeBytes: plan.exclusion.nextBytes,
    exclusionChanged,
    metadataBytes: plan.metadataBytes,
    metadataSha256: plan.metadataSha256,
    baselineDigest: plan.baselineDigest,
    baselineLinkedTreeJson: JSON.stringify(plan.observation.linkedTree),
    status: 'issued',
  });
  return { state: 'applied', code: null, stage: null, reason: null, steps, metadataSha256: plan.metadataSha256, change: changeRecord };
}

export function previewFixedLayoutInit(options: LayoutInitOptions): LayoutInitOutcome {
  return initializeFixedLayout({ ...options, preview: true });
}

// ---------------------------------------------------------------- rollback

export interface LayoutRollbackOptions {
  readonly change: AppliedLayoutChange | null;
  readonly authority: FixtureAuthority;
  readonly now: number;
  readonly io: LayoutInitIo;
}

function rollbackRefusal(code: string, stage: string, reason: string): LayoutInitOutcome {
  return { state: 'refused', code, stage, reason, steps: [], metadataSha256: null, change: null };
}

function rollbackPostImageDifferences(internal: ChangeInternal, observation: LayoutInitObservation): string[] {
  const differences: string[] = [];
  if (internal.exclusionChanged) {
    const expectedMode = internal.priorExclude.exists ? internal.priorExclude.mode : 0o600;
    if (!observation.exclude.exists || observation.exclude.bytes !== internal.nextExcludeBytes || observation.exclude.mode !== expectedMode) {
      differences.push('exclude is not the post-image recorded by this change record');
    }
  } else if (observation.exclude.exists !== internal.priorExclude.exists || observation.exclude.bytes !== internal.priorExclude.bytes || observation.exclude.mode !== internal.priorExclude.mode) {
    differences.push('exclude changed although this change record did not change it');
  }
  const mainTree = observation.mainTree;
  if (!mainTree.pfExists || mainTree.pfMode !== 0o700 || mainTree.pfEntryNames.length !== 1 || mainTree.pfEntryNames[0] !== 'layout.json'
    || mainTree.layoutBytes !== internal.metadataBytes || mainTree.layoutMode !== 0o600 || mainTree.layoutNlink !== 1 || !mainTree.layoutIsFile || mainTree.layoutIsLink) {
    differences.push('the layout target is not the post-image recorded by this change record');
  }
  if (JSON.stringify(observation.linkedTree) !== internal.baselineLinkedTreeJson) differences.push('linked tree changed since the change was issued');
  return differences;
}

export function rollbackFixedLayout(options: LayoutRollbackOptions): LayoutInitOutcome {
  const steps: LayoutStepEvent[] = [];
  if (!isRecord(options)) return rollbackRefusal('INVALID_OPTIONS', 'rollback', 'options must be an object');
  const rawChange = options.change as unknown;
  const internal = typeof rawChange === 'object' && rawChange !== null ? CHANGE_INTERNAL.get(rawChange) : undefined;
  if (internal === undefined) return rollbackRefusal('CHANGE_RECORD_REQUIRED', 'rollback', 'rollback requires the in-memory change record issued by this process');
  try {
    assertAuthority(options.authority, { now: options.now, action: 'rollback', roots: [internal.binding.workspaceRoot, internal.binding.linkedCheckoutRoot] });
  } catch (error) {
    const err = toFixedError(error, 'rollback');
    return rollbackRefusal(err.code, err.stage, err.reason);
  }
  if (internal.status === 'rolled_back') return rollbackRefusal('ROLLBACK_ALREADY_CONSUMED', 'rollback', 'this change record has already been rolled back');
  if (internal.status !== 'issued') return rollbackRefusal('ROLLBACK_NOT_AVAILABLE', 'rollback', 'this change record is not in a rollbackable state');
  let observation: LayoutInitObservation;
  try {
    observation = options.io.observe(options.authority);
    assertObservationIdentity(internal.binding, options.authority, observation);
  } catch (error) {
    const err = toFixedError(error, 'rollback:observe');
    internal.status = 'recovery_required';
    return { state: 'recovery_required', code: err.code, stage: err.stage, reason: err.reason, steps, metadataSha256: internal.metadataSha256, change: null, differences: ['post-image observation failed'] };
  }
  const differences = rollbackPostImageDifferences(internal, observation);
  if (differences.length > 0) {
    internal.status = 'recovery_required';
    return { state: 'recovery_required', code: 'STATE_DRIFT', stage: 'rollback:precheck', reason: 'the observed state differs from the issued change record', steps, metadataSha256: internal.metadataSha256, change: null, differences: Object.freeze(differences) };
  }
  internal.status = 'rolling_back';
  try {
    attempt(steps, 'rollback:remove-layout', () => options.io.removeLayout(internal.metadataBytes));
    attempt(steps, 'rollback:remove-pf-dir', () => options.io.removePfDirectory());
    if (internal.exclusionChanged) attempt(steps, 'rollback:restore-exclude', () => options.io.restoreExclude(internal.priorExclude));
    attempt(steps, 'rollback:verify', () => {
      const restored = options.io.observe(options.authority);
      assertObservationIdentity(internal.binding, options.authority, restored);
      if (observationStateDigest(restored) !== internal.baselineDigest) fail('RESTORE_MISMATCH', 'rollback:verify', 'state after rollback differs from the baseline observation');
    });
  } catch (error) {
    const err = toFixedError(error, 'rollback');
    internal.status = 'recovery_required';
    return { state: 'recovery_required', code: err.code, stage: err.stage, reason: err.reason, steps, metadataSha256: internal.metadataSha256, change: null, differences: ['rollback did not complete; manual recovery is required'] };
  }
  internal.status = 'rolled_back';
  return { state: 'rolled_back', code: null, stage: null, reason: null, steps, metadataSha256: internal.metadataSha256, change: null };
}

// ---------------------------------------------------------------- legacy references (read-only)

export type LegacyKind = 'old-runs' | 'old-quota' | 'old-worktrees' | 'old-scratch' | 'old-backups' | 'old-external';
export type LegacyRootKind = 'C' | 'W' | 'O';

export interface LegacyReferenceBinding {
  readonly kind: LegacyKind;
  readonly rootKind: LegacyRootKind;
  readonly rootIdentity: string;
  readonly projectKey: string;
  readonly workspaceId: string;
  readonly relativeFile: string;
  readonly bytes: number;
  readonly sha256: string;
}

export interface LegacyReadIo {
  readBoundFile(input: { readonly rootPath: string; readonly relativeFile: string; readonly maxBytes: number }): { readonly bytes: Uint8Array };
}

export interface LegacyReadInput {
  readonly binding: unknown;
  readonly identity: LayoutBinding;
  readonly rootKind: LegacyRootKind;
  readonly rootPath: string;
  readonly rootIdentity: string;
  readonly io: LegacyReadIo;
}

export interface LegacyReferenceRead {
  readonly kind: LegacyKind;
  readonly matched: true;
  readonly bytes: number;
  readonly sha256: string;
}

const LEGACY_KIND_ROOT: Record<LegacyKind, LegacyRootKind> = {
  'old-runs': 'C',
  'old-quota': 'C',
  'old-worktrees': 'W',
  'old-scratch': 'W',
  'old-backups': 'W',
  'old-external': 'O',
};

const LEGACY_KIND_W_PREFIX: Record<string, string> = {
  'old-worktrees': '.worktrees/',
  'old-scratch': '.scratch/',
  'old-backups': '.backups/',
};

const LEGACY_KIND_C_FILE: Record<string, string> = {
  'old-runs': 'docs/engineering/evidence/agent-runs.jsonl',
  'old-quota': 'docs/engineering/evidence/quota.jsonl',
};

export function readLegacyReference(input: LegacyReadInput): LegacyReferenceRead {
  if (!isRecord(input)) fail('LEGACY_REFUSED', 'legacy', 'legacy read input must be an object');
  const identity = input.identity as unknown;
  assertLayoutBinding(identity);
  const binding = input.binding as unknown;
  if (!isRecord(binding)) fail('LEGACY_UNBOUND', 'legacy', 'the legacy reference has no bound identity');
  const kind = binding.kind;
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(LEGACY_KIND_ROOT, kind)) fail('LEGACY_UNBOUND', 'legacy', 'the legacy reference kind is missing or unknown');
  const legacyKind = kind as LegacyKind;
  const expectedRootKind = LEGACY_KIND_ROOT[legacyKind];
  if (binding.rootKind !== expectedRootKind || input.rootKind !== expectedRootKind) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'the legacy reference root kind does not belong to its kind or observed root');
  if (binding.workspaceId !== identity.workspaceId) fail('LEGACY_IDENTITY_MISMATCH', 'legacy', 'the legacy reference workspaceId is not the bound workspace');
  if (binding.projectKey !== identity.projectKey) fail('LEGACY_IDENTITY_MISMATCH', 'legacy', 'the legacy reference projectKey is not the bound project');
  if (typeof input.rootIdentity !== 'string' || !/^[0-9]+:[0-9]+$/.test(input.rootIdentity)) fail('LEGACY_IDENTITY_MISMATCH', 'legacy', 'the observed root identity is not a device:inode identity');
  if (binding.rootIdentity !== input.rootIdentity) fail('LEGACY_IDENTITY_MISMATCH', 'legacy', 'the legacy reference root identity does not match the observed root');
  const boundBytes = binding.bytes;
  if (typeof boundBytes !== 'number' || !Number.isInteger(boundBytes) || boundBytes < 1 || boundBytes > FIXED_LAYOUT_LEGACY_MAX_BYTES) fail('LEGACY_SIZE_UNBOUND', 'legacy', 'the legacy reference byte length is missing or exceeds 64KiB');
  const boundDigest = binding.sha256;
  if (typeof boundDigest !== 'string' || !/^[0-9a-f]{64}$/.test(boundDigest)) fail('LEGACY_DIGEST_UNBOUND', 'legacy', 'the legacy reference sha256 is missing or malformed');
  const relativeFile = binding.relativeFile;
  if (typeof relativeFile !== 'string') fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'the legacy reference relative file is missing');
  assertSafeRelativeName(relativeFile, 'legacy:boundary');
  const rootPath = assertCanonicalRoot(input.rootPath, 'rootPath', 'legacy:boundary');
  if (expectedRootKind === 'C') {
    if (rootPath !== identity.workspaceRoot && rootPath !== identity.linkedCheckoutRoot) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'a C-domain legacy reference must bind the current checkout root');
    if (relativeFile !== LEGACY_KIND_C_FILE[legacyKind]) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'a C-domain runner/quota reference must name its exact evidence file');
  } else if (expectedRootKind === 'W') {
    if (rootPath !== identity.workspaceRoot) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'a W-domain legacy reference must bind the workspace root');
    const prefix = LEGACY_KIND_W_PREFIX[legacyKind];
    if (!relativeFile.startsWith(prefix) || relativeFile.length === prefix.length) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'a W-domain legacy reference must be a named file under its own legacy directory');
  } else {
    if (rootPath === identity.workspaceRoot || isWithinDirectory(identity.workspaceRoot, rootPath) || isWithinDirectory(rootPath, identity.workspaceRoot)) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'an O-domain legacy root must be outside the workspace tree');
    if (rootPath === identity.commonDir || isWithinDirectory(identity.commonDir, rootPath) || isWithinDirectory(rootPath, identity.commonDir)) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'an O-domain legacy root must be outside the current git directory');
    if (rootPath === identity.linkedCheckoutRoot || isWithinDirectory(identity.linkedCheckoutRoot, rootPath) || isWithinDirectory(rootPath, identity.linkedCheckoutRoot)) fail('LEGACY_DOMAIN_MISMATCH', 'legacy', 'an O-domain legacy root must be outside the linked checkout');
  }
  let observed: { readonly bytes: Uint8Array };
  try {
    observed = input.io.readBoundFile({ rootPath, relativeFile, maxBytes: FIXED_LAYOUT_LEGACY_MAX_BYTES });
  } catch (error) {
    if (error instanceof FixedLayoutInitError) throw error;
    fail('LEGACY_READ_REFUSED', 'legacy:read', 'the bound legacy file could not be read safely');
  }
  if (!(observed.bytes instanceof Uint8Array)) fail('LEGACY_READ_REFUSED', 'legacy:read', 'the legacy reader did not return bytes');
  if (observed.bytes.byteLength !== boundBytes) fail('LEGACY_SIZE_MISMATCH', 'legacy:read', 'the legacy file size differs from the bound size');
  const actualDigest = createHash('sha256').update(observed.bytes).digest('hex');
  if (actualDigest !== boundDigest) fail('LEGACY_DIGEST_MISMATCH', 'legacy:read', 'the legacy file digest differs from the bound digest');
  return Object.freeze({ kind: legacyKind, matched: true as const, bytes: observed.bytes.byteLength, sha256: actualDigest });
}

// ---------------------------------------------------------------- boundary helpers

export function assertSafeRelativeName(value: unknown, stage = 'boundary'): string {
  if (typeof value !== 'string' || value.length === 0) fail('BOUNDARY_REFUSED', stage, 'a relative name must be a non-empty string');
  if (value.length > 4096) fail('BOUNDARY_REFUSED', stage, 'a relative name exceeds the length limit');
  if (value.startsWith('/') || value.endsWith('/')) fail('BOUNDARY_REFUSED', stage, 'a relative name must not start or end with a slash');
  if (value.includes('\\') || value.includes(':')) fail('BOUNDARY_REFUSED', stage, 'a relative name must not contain a backslash or colon');
  for (let cp = 0; cp <= 0x1f; cp += 1) {
    if (value.includes(String.fromCodePoint(cp))) fail('BOUNDARY_REFUSED', stage, 'a relative name contains a C0 control character');
  }
  if (value.includes(String.fromCodePoint(0x7f))) fail('BOUNDARY_REFUSED', stage, 'a relative name contains a DEL control character');
  for (let cp = 0x80; cp <= 0x9f; cp += 1) {
    if (value.includes(String.fromCodePoint(cp))) fail('BOUNDARY_REFUSED', stage, 'a relative name contains a C1 control character U+' + cp.toString(16).padStart(4, '0'));
  }
  if (/\s/u.test(value)) fail('BOUNDARY_REFUSED', stage, 'a relative name contains whitespace');
  if (value.normalize('NFC') !== value) fail('BOUNDARY_REFUSED', stage, 'a relative name is not NFC normalized');
  for (const segment of value.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') fail('BOUNDARY_REFUSED', stage, 'a relative name contains an empty or dot segment');
  }
  return value;
}

export function assertFixedLayoutTarget(root: string, relativePath: string): void {
  if (root !== 'W') fail('BOUNDARY_REFUSED', 'boundary', 'only the W root may name the fixed layout target');
  assertSafeRelativeName(relativePath, 'boundary');
  const classification = classifyLayoutPath('W', relativePath);
  if (relativePath !== FIXED_LAYOUT_TARGET_RELATIVE || !classification.ok || classification.id !== 'layout' || classification.root !== 'W') {
    fail('BOUNDARY_REFUSED', 'boundary', 'the target is not the single fixed layout leaf .pf/layout.json');
  }
}
