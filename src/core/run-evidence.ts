/**
 * Offline run-evidence core (PF-RUN-EVIDENCE-01).
 *
 * Pure decision logic for one-shot label claims, raw-byte evidence packs,
 * recomputed manifests, write-scope evaluation and the conservative
 * success/failure/unknown classification. No filesystem, process or clock
 * access lives here: the independent CLI in src/tools/run-evidence.ts does all
 * I/O and reads git facts, then hands snapshots to these functions.
 *
 * Pack layout (relative to the pack directory):
 *   claim.json                 exclusive claim written once by begin
 *   manifest.json              exclusive manifest written once by seal
 *   raw/task.json              exact task-package bytes bound by the claim
 *   raw/capture.json           exact capture metadata bytes (optional)
 *   raw/<role>                 exact raw bytes for the seven roles
 *
 * Capture directory layout consumed by seal:
 *   capture.json               metadata (see evaluateCaptureMetadata)
 *   request, stdout, stderr, final, budget-before, budget-after, session-trace
 *                              raw files; a missing file is recorded as an
 *                              explicit missing role with a reason
 *
 * Classification is recomputed from the sealed raw bytes and the actual git
 * diff; capture fields such as claimedSuccess are never read. success only
 * describes the observed run, never task acceptance.
 */
import { createHash } from 'node:crypto';
import { findUnsupportedPathDeclarations, matchesAny } from './glob.ts';

export const RUN_EVIDENCE_SCHEMA_VERSION = 1;
export const CLAIM_FILE = 'claim.json';
export const MANIFEST_FILE = 'manifest.json';
export const RAW_DIR = 'raw';
export const CAPTURE_METADATA_FILE = 'capture.json';
export const SEAL_LOCK_FILE = '.seal-lock';

export const RAW_ROLES = [
  'request',
  'stdout',
  'stderr',
  'final',
  'budget-before',
  'budget-after',
  'session-trace',
] as const;
export type RawRole = (typeof RAW_ROLES)[number];

export type RunClassification = 'success' | 'failure' | 'unknown';
export type ScopeVerificationStatus = 'verified' | 'unverified';
export type TempWriteStatus = 'verified' | 'violation' | 'unknown';

export const ISOLATION_NOTE =
  'No OS-level enforcement evidence is collected: this pack is observation-only ' +
  '(enforced=false). Tool permission declarations are recorded observations and are not a security proof.';
export const ACCEPTANCE_NOTE =
  'classification success describes only the observed run; it is not task acceptance.';

const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const LABEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function sha256Hex(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Deterministic JSON (object keys sorted) used for the manifest self-digest and scope comparison. */
export function canonicalJson(value: unknown): string {
  return canonicalValue(value);
}

function canonicalValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map((item) => canonicalValue(item)).join(',') + ']';
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).filter((key) => record[key] !== undefined).sort();
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalValue(record[key])).join(',') + '}';
  }
  return 'null';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isSha256(value: unknown): value is string {
  return typeof value === 'string' && SHA256_PATTERN.test(value);
}

/** A label is one safe path segment: no slash, no dot segments, no backslash, bounded length. */
export function isValidLabel(label: string): boolean {
  return typeof label === 'string' && LABEL_PATTERN.test(label);
}

/** True only for a normalized repository-relative posix path that cannot escape its root. */
export function isSafeRelativePath(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (value.includes('\\') || value.includes('\0')) return false;
  if (value.startsWith('/') || value.startsWith('~')) return false;
  for (const segment of value.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') return false;
  }
  return true;
}

export interface RunEvidenceClaim {
  schemaVersion: 1;
  kind: 'run-evidence-claim';
  label: string;
  invocationId: string;
  sessionId: string;
  /** Absolute realpath of the clean, independent workspace copy. */
  workspace: string;
  baseline: string;
  taskSha256: string;
  taskPath: string;
  /** Exact task-package bytes (base64) so seal is self-contained and bound to the sha256. */
  taskBase64: string;
}

export function isRunEvidenceClaim(value: unknown): value is RunEvidenceClaim {
  if (!isRecord(value)) return false;
  return (
    value.schemaVersion === 1 &&
    value.kind === 'run-evidence-claim' &&
    typeof value.label === 'string' && isValidLabel(value.label) &&
    isNonEmptyString(value.invocationId) &&
    isNonEmptyString(value.sessionId) &&
    typeof value.workspace === 'string' && value.workspace.startsWith('/') &&
    isNonEmptyString(value.baseline) &&
    isSha256(value.taskSha256) &&
    typeof value.taskPath === 'string' &&
    typeof value.taskBase64 === 'string'
  );
}

export interface RolePresentEntry {
  role: RawRole;
  status: 'present';
  path: string;
  byteLength: number;
  sha256: string;
}

export interface RoleMissingEntry {
  role: RawRole;
  status: 'missing';
  reason: string;
}

export type RoleManifestEntry = RolePresentEntry | RoleMissingEntry;

export interface FileManifestEntry {
  kind: string;
  path: string;
  byteLength: number;
  sha256: string;
}

export type CaptureMetadataManifestEntry =
  | { status: 'present'; path: string; byteLength: number; sha256: string }
  | { status: 'missing'; reason: string };

export interface ScopeSnapshotChange {
  status: string;
  path: string;
}

export interface ScopeSnapshot {
  baseline: string;
  head: string;
  changes: ScopeSnapshotChange[];
}

export interface RunEvidenceManifest {
  schemaVersion: 1;
  kind: 'run-evidence-manifest';
  label: string;
  invocationId: string;
  sessionId: string;
  workspace: string;
  baseline: string;
  taskSha256: string;
  claimSha256: string;
  exitCode: number | null;
  completion: string | null;
  roles: RoleManifestEntry[];
  files: FileManifestEntry[];
  captureMetadata: CaptureMetadataManifestEntry;
  scope: ScopeSnapshot;
  /** sha256 of canonicalJson(manifest without this field). */
  manifestSha256: string;
}

export function computeManifestSha256(manifest: Record<string, unknown>): string {
  const without = { ...manifest };
  delete without.manifestSha256;
  return sha256Hex(canonicalJson(without));
}

export interface BuildManifestInput {
  claim: RunEvidenceClaim;
  claimSha256: string;
  exitCode: number | null;
  completion: string | null;
  roles: RoleManifestEntry[];
  files: FileManifestEntry[];
  captureMetadata: CaptureMetadataManifestEntry;
  scope: ScopeSnapshot;
}

export function buildRunEvidenceManifest(input: BuildManifestInput): RunEvidenceManifest {
  const base = {
    schemaVersion: 1 as const,
    kind: 'run-evidence-manifest' as const,
    label: input.claim.label,
    invocationId: input.claim.invocationId,
    sessionId: input.claim.sessionId,
    workspace: input.claim.workspace,
    baseline: input.claim.baseline,
    taskSha256: input.claim.taskSha256,
    claimSha256: input.claimSha256,
    exitCode: input.exitCode,
    completion: input.completion,
    roles: input.roles,
    files: input.files,
    captureMetadata: input.captureMetadata,
    scope: input.scope,
  };
  return { ...base, manifestSha256: computeManifestSha256(base) };
}

export interface RoleState {
  status: 'present' | 'missing';
  reason?: string;
}

export type RoleStateMap = Record<RawRole, RoleState>;

export function emptyRoleStates(reason = 'role manifest entry absent'): RoleStateMap {
  const states = {} as RoleStateMap;
  for (const role of RAW_ROLES) states[role] = { status: 'missing', reason };
  return states;
}

// ---------------------------------------------------------------------------
// Capture metadata evaluation
// ---------------------------------------------------------------------------

export interface CaptureMetadataEvaluation {
  present: boolean;
  errors: string[];
  exitCode: { valid: boolean; value: number | null };
  completion: { valid: boolean; value: 'complete' | 'incomplete' | null };
  outputComplete: { valid: boolean; value: boolean | null };
  usage: {
    valid: boolean;
    value: { input: number; output: number; total: number } | null;
    reason: string | null;
  };
  tempWrites: { valid: boolean; value: string[] | null };
  tempAllowlist: { valid: boolean; value: string[] | null };
  toolPermissions: {
    status: 'declared' | 'unknown';
    declared: string[] | null;
    claimedEnforcement: boolean;
    note: string;
  };
  missingReasons: Record<string, string>;
}

function countValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.length === 0) return null;
    out.push(item);
  }
  return out;
}

function unknownMetadata(present: boolean, errors: string[]): CaptureMetadataEvaluation {
  return {
    present,
    errors,
    exitCode: { valid: false, value: null },
    completion: { valid: false, value: null },
    outputComplete: { valid: false, value: null },
    usage: { valid: false, value: null, reason: 'usage-missing' },
    tempWrites: { valid: false, value: null },
    tempAllowlist: { valid: false, value: null },
    toolPermissions: { status: 'unknown', declared: null, claimedEnforcement: false, note: 'tool-permissions-unknown' },
    missingReasons: {},
  };
}

/**
 * Parse capture metadata without trusting any status claims. Missing or malformed fields
 * stay invalid/unknown; claimedSuccess is deliberately never read. `usage` is valid only
 * when tokens.input, tokens.output and tokens.total are explicit non-negative safe integers.
 */
export function evaluateCaptureMetadata(raw: Uint8Array | null | undefined): CaptureMetadataEvaluation {
  if (raw === null || raw === undefined) return unknownMetadata(false, ['capture-metadata-missing']);
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw).toString('utf8'));
  } catch {
    return unknownMetadata(true, ['capture-metadata-invalid-json']);
  }
  if (!isRecord(parsed)) return unknownMetadata(true, ['capture-metadata-not-object']);
  const meta = parsed;
  const evalResult = unknownMetadata(true, []);
  evalResult.errors = [];
  const exitValid = countValue(meta.exitCode);
  evalResult.exitCode = { valid: exitValid, value: exitValid ? (meta.exitCode as number) : null };
  const completion = meta.completion;
  const completionValid = completion === 'complete' || completion === 'incomplete';
  evalResult.completion = {
    valid: completionValid,
    value: completionValid ? (completion as 'complete' | 'incomplete') : null,
  };
  const outputCompleteValid = typeof meta.outputComplete === 'boolean';
  evalResult.outputComplete = {
    valid: outputCompleteValid,
    value: outputCompleteValid ? (meta.outputComplete as boolean) : null,
  };
  // usage
  if (isRecord(meta.usage) && isRecord(meta.usage.tokens)) {
    const tokens = meta.usage.tokens;
    let valid = countValue(tokens.input) && countValue(tokens.output) && countValue(tokens.total);
    let reason: string | null = valid ? null : 'usage-tokens-incomplete';
    for (const key of ['cacheRead', 'cacheWrite'] as const) {
      const value = tokens[key];
      if (value !== undefined && value !== null && !countValue(value)) {
        valid = false;
        reason = `usage-${key}-invalid`;
      }
    }
    const cacheAccounting = meta.usage.cacheAccounting;
    if (cacheAccounting !== undefined && !['included-in-input', 'separate-from-input', 'unknown'].includes(String(cacheAccounting))) {
      valid = false;
      reason = 'usage-cache-accounting-invalid';
    }
    evalResult.usage = {
      valid,
      value: valid
        ? { input: tokens.input as number, output: tokens.output as number, total: tokens.total as number }
        : null,
      reason,
    };
  } else {
    evalResult.usage = { valid: false, value: null, reason: isRecord(meta.usage) ? 'usage-tokens-missing' : 'usage-missing' };
  }
  const tempWrites = stringArray(meta.tempWrites);
  evalResult.tempWrites = { valid: tempWrites !== null, value: tempWrites };
  const tempAllowlist = stringArray(meta.tempAllowlist);
  evalResult.tempAllowlist = { valid: tempAllowlist !== null, value: tempAllowlist };
  // tool permissions: an explicit declaration array, or { declared: string[] }.
  let declared: string[] | null = null;
  let claimedEnforcement = false;
  if (Array.isArray(meta.toolPermissions)) {
    declared = stringArray(meta.toolPermissions);
  } else if (isRecord(meta.toolPermissions)) {
    declared = stringArray(meta.toolPermissions.declared);
    claimedEnforcement =
      meta.toolPermissions.enforced === true ||
      meta.toolPermissions.osEnforced === true ||
      meta.toolPermissions.osSandbox === true;
  }
  evalResult.toolPermissions = {
    status: declared !== null ? 'declared' : 'unknown',
    declared,
    claimedEnforcement,
    note:
      claimedEnforcement
        ? 'tool permission declaration claimed OS enforcement; declaration is not accepted as OS proof (observation-only)'
        : declared !== null
          ? 'declaration-only observation; no OS enforcement evidence is collected'
          : 'tool permissions missing or unknown',
  };
  if (isRecord(meta.missingRoles)) {
    for (const [role, reason] of Object.entries(meta.missingRoles)) {
      if (isNonEmptyString(reason)) evalResult.missingReasons[role] = reason;
    }
  }
  return evalResult;
}

// ---------------------------------------------------------------------------
// Scope evaluation (task allowed/forbidden + temp writes + tool permissions)
// ---------------------------------------------------------------------------

export interface ScopeChangeEntry {
  status: string;
  path: string;
  verdict: 'within-allowed' | 'forbidden' | 'outside-allowed';
}

export interface OutOfBoundsEntry {
  path: string;
  status: string;
  reason: 'forbidden-path' | 'outside-allowed-paths';
}

export interface TempWriteEntry {
  path: string;
  allowlisted: boolean;
}

export interface ScopeViolation {
  type: 'write-scope' | 'temp-write';
  path?: string;
  reason: string;
}

export interface ToolPermissionsObservation {
  status: 'declared' | 'unknown';
  declared: string[] | null;
  /** Always false: tool permission declarations are never OS enforcement proof. */
  enforced: false;
  claimedEnforcement: boolean;
  note: string;
}

export interface ScopeEvaluation {
  status: ScopeVerificationStatus;
  baseline: string;
  head: string | null;
  changes: ScopeChangeEntry[];
  outOfBounds: OutOfBoundsEntry[];
  tempWrites: {
    status: TempWriteStatus;
    allowlist: string[] | null;
    entries: TempWriteEntry[];
    violations: string[];
  };
  toolPermissions: ToolPermissionsObservation;
  violations: ScopeViolation[];
  errors: string[];
}

export function emptyScopeEvaluation(errors: readonly string[]): ScopeEvaluation {
  return {
    status: 'unverified',
    baseline: '',
    head: null,
    changes: [],
    outOfBounds: [],
    tempWrites: { status: 'unknown', allowlist: null, entries: [], violations: [] },
    toolPermissions: {
      status: 'unknown',
      declared: null,
      enforced: false,
      claimedEnforcement: false,
      note: 'scope unverified: tool permissions unknown',
    },
    violations: [],
    errors: [...errors],
  };
}

export interface ScopeEvaluationInput {
  allowedPaths: readonly string[];
  forbiddenPaths: readonly string[];
  baseline: string;
  head: string;
  changes: readonly ScopeSnapshotChange[];
  metadata: CaptureMetadataEvaluation;
}

export function evaluateScope(input: ScopeEvaluationInput): ScopeEvaluation {
  const errors: string[] = [];
  let verified = true;
  const changes: ScopeChangeEntry[] = [];
  const outOfBounds: OutOfBoundsEntry[] = [];
  const violations: ScopeViolation[] = [];

  const badTaskDeclarations = findUnsupportedPathDeclarations([...input.allowedPaths, ...input.forbiddenPaths]);
  if (badTaskDeclarations.length > 0) {
    errors.push('unsupported-task-path-declaration:' + badTaskDeclarations.join(','));
    verified = false;
  }

  for (const change of input.changes) {
    if (!isSafeRelativePath(change.path)) {
      errors.push('unsafe-changed-path:' + change.path);
      verified = false;
      changes.push({ status: change.status, path: change.path, verdict: 'outside-allowed' });
      outOfBounds.push({ path: change.path, status: change.status, reason: 'outside-allowed-paths' });
      continue;
    }
    if (badTaskDeclarations.length > 0) {
      changes.push({ status: change.status, path: change.path, verdict: 'outside-allowed' });
      continue;
    }
    let forbidden = false;
    let allowed = false;
    try {
      // Forbidden wins over allowed.
      forbidden = matchesAny(input.forbiddenPaths, change.path);
      allowed = matchesAny(input.allowedPaths, change.path);
    } catch (error) {
      errors.push('path-match-error:' + (error instanceof Error ? error.message : String(error)));
      verified = false;
      changes.push({ status: change.status, path: change.path, verdict: 'outside-allowed' });
      continue;
    }
    if (forbidden) {
      changes.push({ status: change.status, path: change.path, verdict: 'forbidden' });
      outOfBounds.push({ path: change.path, status: change.status, reason: 'forbidden-path' });
    } else if (!allowed) {
      changes.push({ status: change.status, path: change.path, verdict: 'outside-allowed' });
      outOfBounds.push({ path: change.path, status: change.status, reason: 'outside-allowed-paths' });
    } else {
      changes.push({ status: change.status, path: change.path, verdict: 'within-allowed' });
    }
  }
  for (const entry of outOfBounds) {
    violations.push({ type: 'write-scope', path: entry.path, reason: entry.reason });
  }

  // tempWrites / tempAllowlist: missing or unknown => unverified, never silently clean.
  const tempWritesValid = input.metadata.tempWrites.valid && input.metadata.tempWrites.value !== null;
  const tempAllowlistValid = input.metadata.tempAllowlist.valid && input.metadata.tempAllowlist.value !== null;
  const tempEntries: TempWriteEntry[] = [];
  const tempViolations: string[] = [];
  let tempStatus: TempWriteStatus = 'unknown';
  const tempAllowlist = tempAllowlistValid ? [...(input.metadata.tempAllowlist.value as string[])] : null;
  if (!tempWritesValid) {
    errors.push('temp-writes-unknown');
    verified = false;
  }
  if (!tempAllowlistValid) {
    errors.push('temp-allowlist-unknown');
    verified = false;
  }
  if (tempWritesValid && tempAllowlistValid) {
    const allowlist = input.metadata.tempAllowlist.value as string[];
    const badTempDeclarations = findUnsupportedPathDeclarations(allowlist);
    if (badTempDeclarations.length > 0) {
      errors.push('unsupported-temp-allowlist-declaration:' + badTempDeclarations.join(','));
      verified = false;
    } else {
      for (const path of input.metadata.tempWrites.value as string[]) {
        let allowlisted = false;
        try {
          allowlisted = matchesAny(allowlist, path);
        } catch {
          allowlisted = false;
        }
        tempEntries.push({ path, allowlisted });
        if (!allowlisted) tempViolations.push(path);
      }
      tempStatus = tempViolations.length > 0 ? 'violation' : 'verified';
      for (const path of tempViolations) {
        violations.push({ type: 'temp-write', path, reason: 'temp-write-not-allowlisted' });
      }
    }
  }

  const toolPermissions: ToolPermissionsObservation = {
    status: input.metadata.toolPermissions.status,
    declared: input.metadata.toolPermissions.declared,
    enforced: false,
    claimedEnforcement: input.metadata.toolPermissions.claimedEnforcement,
    note: input.metadata.toolPermissions.note,
  };
  if (toolPermissions.status !== 'declared') {
    errors.push('tool-permissions-unknown');
    verified = false;
  }

  return {
    status: verified ? 'verified' : 'unverified',
    baseline: input.baseline,
    head: input.head,
    changes,
    outOfBounds,
    tempWrites: {
      status: tempStatus,
      allowlist: tempAllowlist,
      entries: tempEntries,
      violations: tempViolations,
    },
    toolPermissions,
    violations,
    errors: [...new Set(errors)],
  };
}

// ---------------------------------------------------------------------------
// Conservative classification (shared by seal and verify)
// ---------------------------------------------------------------------------

export interface ClassificationInput {
  integrityOk: boolean;
  integrityErrors: readonly string[];
  roleStates: RoleStateMap;
  metadata: CaptureMetadataEvaluation;
  scope: ScopeEvaluation;
}

export interface ClassificationResult {
  classification: RunClassification;
  reasons: string[];
}

/**
 * success: integrity verified, all seven roles present, exitCode 0, completion complete,
 * outputComplete true, usage has explicit input/output/total, every temp write allowlisted,
 * tool permissions explicitly declared and no scope violation.
 * failure: evidence complete but exitCode nonzero, completion incomplete, output incomplete,
 * or a concrete write/temp scope violation.
 * unknown: every missing, malformed, unverified or inconsistent datum (never success).
 */
export function classifyRunEvidence(input: ClassificationInput): ClassificationResult {
  const reasons: string[] = [];
  if (!input.integrityOk) {
    for (const error of input.integrityErrors) reasons.push(`integrity:${error}`);
    if (reasons.length === 0) reasons.push('evidence-integrity-failed');
    return { classification: 'unknown', reasons };
  }
  let unknown = false;
  for (const role of RAW_ROLES) {
    const state = input.roleStates[role];
    if (!state || state.status !== 'present') {
      unknown = true;
      reasons.push(state?.reason ? `missing-role:${role}:${state.reason}` : `missing-role:${role}`);
    }
  }
  const metadata = input.metadata;
  if (!metadata.exitCode.valid) {
    unknown = true;
    reasons.push('invalid-exit-code');
  }
  if (!metadata.completion.valid) {
    unknown = true;
    reasons.push('invalid-completion');
  }
  if (!metadata.outputComplete.valid) {
    unknown = true;
    reasons.push('invalid-output-complete');
  }
  if (!metadata.usage.valid) {
    unknown = true;
    reasons.push('invalid-usage' + (metadata.usage.reason ? `:${metadata.usage.reason}` : ''));
  }
  if (input.scope.status !== 'verified') {
    unknown = true;
    for (const error of input.scope.errors) reasons.push(`scope-unverified:${error}`);
    if (input.scope.errors.length === 0) reasons.push('scope-unverified');
  }
  if (metadata.toolPermissions.claimedEnforcement) reasons.push('tool-permission-enforcement-claim-ignored');
  if (unknown) return { classification: 'unknown', reasons };

  let failure = false;
  if (metadata.exitCode.value !== 0) {
    failure = true;
    reasons.push(`exit-code-nonzero:${String(metadata.exitCode.value)}`);
  }
  if (metadata.completion.value !== 'complete') {
    failure = true;
    reasons.push('completion-incomplete');
  }
  if (metadata.outputComplete.value !== true) {
    failure = true;
    reasons.push('output-incomplete');
  }
  for (const violation of input.scope.violations) {
    failure = true;
    reasons.push(
      `scope-violation:${violation.type}:${violation.path ?? ''}:${violation.reason}`,
    );
  }
  if (failure) return { classification: 'failure', reasons };
  reasons.push('all-checks-passed');
  return { classification: 'success', reasons };
}

// ---------------------------------------------------------------------------
// Pack integrity (pure, over an enumerated snapshot of files)
// ---------------------------------------------------------------------------

export interface PackFileSnapshot {
  path: string;
  bytes: Uint8Array;
}

export interface PackSnapshot {
  /** Every regular file under the pack root, path relative to the pack root (posix). */
  files: PackFileSnapshot[];
  /** Every symlink or other non-regular entry (path relative to the pack root). */
  nonRegular: string[];
}

export interface PackIntegrityResult {
  ok: boolean;
  errors: string[];
  manifest: RunEvidenceManifest | null;
  manifestSha256: string | null;
  claim: RunEvidenceClaim | null;
  roleFiles: Partial<Record<RawRole, Uint8Array>>;
  roleStates: RoleStateMap;
  captureMetadataBytes: Uint8Array | null;
  captureMetadataState: 'present' | 'missing';
  taskBytes: Uint8Array | null;
}

function decode(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('utf8');
}

function validateManifestObject(raw: Record<string, unknown>, errors: string[]): RunEvidenceManifest | null {
  const fail = (message: string): null => {
    errors.push('manifest-invalid:' + message);
    return null;
  };
  if (raw.schemaVersion !== 1) return fail('schemaVersion');
  if (raw.kind !== 'run-evidence-manifest') return fail('kind');
  if (typeof raw.label !== 'string' || !isValidLabel(raw.label)) return fail('label');
  if (!isNonEmptyString(raw.invocationId)) return fail('invocationId');
  if (!isNonEmptyString(raw.sessionId)) return fail('sessionId');
  if (typeof raw.workspace !== 'string' || !raw.workspace.startsWith('/')) return fail('workspace');
  if (!isNonEmptyString(raw.baseline)) return fail('baseline');
  if (!isSha256(raw.taskSha256)) return fail('taskSha256');
  if (!isSha256(raw.claimSha256)) return fail('claimSha256');
  if (!isSha256(raw.manifestSha256)) return fail('manifestSha256');
  if (raw.exitCode !== null && !countValue(raw.exitCode)) return fail('exitCode');
  if (raw.completion !== null && !isNonEmptyString(raw.completion)) return fail('completion');
  if (!isRecord(raw.scope)) return fail('scope');
  const scopeRaw = raw.scope;
  if (typeof scopeRaw.baseline !== 'string' || !isNonEmptyString(scopeRaw.baseline)) return fail('scope.baseline');
  if (typeof scopeRaw.head !== 'string' || !isNonEmptyString(scopeRaw.head)) return fail('scope.head');
  if (!Array.isArray(scopeRaw.changes)) return fail('scope.changes');
  const scopeChanges: ScopeSnapshotChange[] = [];
  for (const item of scopeRaw.changes) {
    if (!isRecord(item) || typeof item.status !== 'string' || typeof item.path !== 'string') return fail('scope.changes.entry');
    if (!isSafeRelativePath(item.path)) {
      errors.push('manifest-invalid:scope.changes.path');
      return null;
    }
    scopeChanges.push({ status: item.status, path: item.path });
  }
  if (!Array.isArray(raw.roles)) return fail('roles');
  const roles: RoleManifestEntry[] = [];
  const seenRoles = new Set<string>();
  for (const item of raw.roles) {
    if (!isRecord(item) || typeof item.role !== 'string') return fail('roles.entry');
    if (!(RAW_ROLES as readonly string[]).includes(item.role)) return fail('roles.unknown-role:' + String(item.role));
    const role = item.role as RawRole;
    if (seenRoles.has(role)) return fail('roles.duplicate:' + role);
    seenRoles.add(role);
    if (item.status === 'present') {
      if (typeof item.path !== 'string' || !isSafeRelativePath(item.path) || !item.path.startsWith(RAW_DIR + '/')) {
        return fail('roles.path:' + role);
      }
      if (!countValue(item.byteLength)) return fail('roles.byteLength:' + role);
      if (!isSha256(item.sha256)) return fail('roles.sha256:' + role);
      roles.push({ role, status: 'present', path: item.path, byteLength: item.byteLength, sha256: item.sha256 });
    } else if (item.status === 'missing') {
      if (!isNonEmptyString(item.reason)) return fail('roles.reason:' + role);
      roles.push({ role, status: 'missing', reason: item.reason });
    } else {
      return fail('roles.status:' + role);
    }
  }
  for (const role of RAW_ROLES) {
    if (!seenRoles.has(role)) return fail('roles.missing-entry:' + role);
  }
  if (!Array.isArray(raw.files)) return fail('files');
  const files: FileManifestEntry[] = [];
  for (const item of raw.files) {
    if (!isRecord(item) || !isNonEmptyString(item.kind) || typeof item.path !== 'string') return fail('files.entry');
    if (!isSafeRelativePath(item.path)) return fail('files.path:' + item.kind);
    if (!countValue(item.byteLength)) return fail('files.byteLength:' + item.kind);
    if (!isSha256(item.sha256)) return fail('files.sha256:' + item.kind);
    files.push({ kind: item.kind, path: item.path, byteLength: item.byteLength, sha256: item.sha256 });
  }
  if (!isRecord(raw.captureMetadata)) return fail('captureMetadata');
  let captureMetadata: CaptureMetadataManifestEntry;
  if (raw.captureMetadata.status === 'present') {
    const cm = raw.captureMetadata;
    if (typeof cm.path !== 'string' || !isSafeRelativePath(cm.path)) return fail('captureMetadata.path');
    if (!countValue(cm.byteLength)) return fail('captureMetadata.byteLength');
    if (!isSha256(cm.sha256)) return fail('captureMetadata.sha256');
    captureMetadata = { status: 'present', path: cm.path, byteLength: cm.byteLength, sha256: cm.sha256 };
  } else if (raw.captureMetadata.status === 'missing') {
    if (!isNonEmptyString(raw.captureMetadata.reason)) return fail('captureMetadata.reason');
    captureMetadata = { status: 'missing', reason: raw.captureMetadata.reason };
  } else {
    return fail('captureMetadata.status');
  }
  return {
    schemaVersion: 1,
    kind: 'run-evidence-manifest',
    label: raw.label,
    invocationId: raw.invocationId,
    sessionId: raw.sessionId,
    workspace: raw.workspace,
    baseline: raw.baseline,
    taskSha256: raw.taskSha256,
    claimSha256: raw.claimSha256,
    exitCode: raw.exitCode as number | null,
    completion: raw.completion as string | null,
    roles,
    files,
    captureMetadata,
    scope: { baseline: scopeRaw.baseline, head: scopeRaw.head, changes: scopeChanges },
    manifestSha256: raw.manifestSha256,
  };
}

/**
 * Recompute every length, sha256 and the file set from the snapshot. Nothing is taken
 * from the manifest on trust: self-reported hashes, exit codes and completion are
 * compared against freshly read bytes. Path escapes, symlinks and unlisted files fail.
 */
export function verifyPackIntegrity(snapshot: PackSnapshot): PackIntegrityResult {
  const errors: string[] = [];
  const result: PackIntegrityResult = {
    ok: false,
    errors,
    manifest: null,
    manifestSha256: null,
    claim: null,
    roleFiles: {},
    roleStates: emptyRoleStates(),
    captureMetadataBytes: null,
    captureMetadataState: 'missing',
    taskBytes: null,
  };
  const finish = (): PackIntegrityResult => {
    result.errors = [...new Set(errors)];
    result.ok = result.errors.length === 0;
    return result;
  };
  for (const entry of snapshot.nonRegular) errors.push('non-regular-file:' + entry);
  const byPath = new Map<string, Uint8Array>();
  for (const file of snapshot.files) {
    if (!isSafeRelativePath(file.path)) {
      errors.push('unsafe-path:' + file.path);
      continue;
    }
    if (byPath.has(file.path)) {
      errors.push('duplicate-file:' + file.path);
      continue;
    }
    byPath.set(file.path, file.bytes);
  }
  const manifestBytes = byPath.get(MANIFEST_FILE);
  if (!manifestBytes) {
    errors.push('manifest-missing');
    return finish();
  }
  let manifestRaw: unknown;
  try {
    manifestRaw = JSON.parse(decode(manifestBytes));
  } catch {
    errors.push('manifest-invalid-json');
    return finish();
  }
  if (!isRecord(manifestRaw)) {
    errors.push('manifest-not-object');
    return finish();
  }
  const manifest = validateManifestObject(manifestRaw, errors);
  if (manifest === null) return finish();
  result.manifest = manifest;
  const computedDigest = computeManifestSha256(manifestRaw);
  result.manifestSha256 = computedDigest;
  if (computedDigest !== manifest.manifestSha256) errors.push('manifest-digest-mismatch');
  if (manifest.scope.baseline !== manifest.baseline) errors.push('scope-baseline-mismatch');

  // claim.json binding
  const claimBytes = byPath.get(CLAIM_FILE);
  let claim: RunEvidenceClaim | null = null;
  if (!claimBytes) {
    errors.push('claim-missing');
  } else {
    try {
      const claimRaw: unknown = JSON.parse(decode(claimBytes));
      if (isRunEvidenceClaim(claimRaw)) claim = claimRaw;
      else errors.push('claim-invalid-shape');
    } catch {
      errors.push('claim-invalid-json');
    }
  }
  result.claim = claim;
  if (claim) {
    const claimSha = sha256Hex(claimBytes as Uint8Array);
    if (claimSha !== manifest.claimSha256) errors.push('claim-sha256-mismatch');
    for (const field of ['label', 'invocationId', 'sessionId', 'workspace', 'baseline', 'taskSha256'] as const) {
      if (claim[field] !== manifest[field]) errors.push('claim-field-mismatch:' + field);
    }
  }

  // Build expected file set and recompute payloads.
  const expected = new Map<string, { kind: 'role' | 'file' | 'capture'; label: string; byteLength: number; sha256: string }>();
  expected.set(MANIFEST_FILE, { kind: 'file', label: 'manifest', byteLength: manifestBytes.length, sha256: '' });
  if (claimBytes) expected.set(CLAIM_FILE, { kind: 'file', label: 'claim', byteLength: claimBytes.length, sha256: '' });
  const addExpected = (
    path: string,
    kind: 'role' | 'file' | 'capture',
    label: string,
    byteLength: number,
    sha256: string,
  ): void => {
    if (expected.has(path)) {
      errors.push('duplicate-manifest-path:' + path);
      return;
    }
    expected.set(path, { kind, label, byteLength, sha256 });
  };
  const states = emptyRoleStates();
  for (const role of RAW_ROLES) {
    const entry = manifest.roles.find((item) => item.role === role);
    if (!entry) continue;
    if (entry.status === 'missing') {
      states[role] = { status: 'missing', reason: entry.reason };
      continue;
    }
    states[role] = { status: 'present' };
    addExpected(entry.path, 'role', role, entry.byteLength, entry.sha256);
    const bytes = byPath.get(entry.path);
    if (bytes === undefined) {
      errors.push('missing-file:' + entry.path);
    } else {
      result.roleFiles[role] = bytes;
      if (bytes.length !== entry.byteLength) errors.push(`role-file-mismatch:${role}:byteLength`);
      if (sha256Hex(bytes) !== entry.sha256) errors.push(`role-file-mismatch:${role}:sha256`);
    }
  }
  result.roleStates = states;
  for (const file of manifest.files) {
    addExpected(file.path, 'file', file.kind, file.byteLength, file.sha256);
    const bytes = byPath.get(file.path);
    if (bytes === undefined) {
      errors.push('missing-file:' + file.path);
    } else {
      if (bytes.length !== file.byteLength) errors.push(`file-mismatch:${file.kind}:byteLength`);
      if (sha256Hex(bytes) !== file.sha256) errors.push(`file-mismatch:${file.kind}:sha256`);
      if (file.kind === 'task') result.taskBytes = bytes;
    }
  }
  if (manifest.captureMetadata.status === 'present') {
    const cm = manifest.captureMetadata;
    result.captureMetadataState = 'present';
    addExpected(cm.path, 'capture', 'captureMetadata', cm.byteLength, cm.sha256);
    const bytes = byPath.get(cm.path);
    if (bytes === undefined) {
      errors.push('missing-file:' + cm.path);
    } else {
      result.captureMetadataBytes = bytes;
      if (bytes.length !== cm.byteLength) errors.push('capture-metadata-mismatch:byteLength');
      if (sha256Hex(bytes) !== cm.sha256) errors.push('capture-metadata-mismatch:sha256');
    }
  } else {
    result.captureMetadataState = 'missing';
  }
  for (const path of byPath.keys()) {
    if (!expected.has(path)) errors.push('unexpected-file:' + path);
  }
  for (const path of expected.keys()) {
    if (!byPath.has(path)) {
      if (!path.startsWith(RAW_DIR + '/') && path !== CLAIM_FILE && path !== MANIFEST_FILE) errors.push('missing-file:' + path);
    }
  }

  // Task binding
  const taskEntries = manifest.files.filter((file) => file.kind === 'task');
  if (taskEntries.length !== 1) errors.push('manifest-task-entry-invalid');
  const taskEntry = taskEntries[0];
  if (taskEntry && taskEntry.sha256 !== manifest.taskSha256) errors.push('task-sha256-mismatch');
  if (result.taskBytes) {
    const parsedTask = parseScopeTask(result.taskBytes);
    if (!parsedTask.ok) for (const error of parsedTask.errors) errors.push('task-invalid:' + error);
  }

  // capture metadata consistency with the manifest's recorded exitCode/completion
  const metadata = evaluateCaptureMetadata(result.captureMetadataBytes);
  const expectedExit = metadata.exitCode.valid ? metadata.exitCode.value : null;
  const expectedCompletion = metadata.completion.valid ? metadata.completion.value : null;
  if (manifest.exitCode !== expectedExit) errors.push('manifest-capture-mismatch:exitCode');
  if (manifest.completion !== expectedCompletion) errors.push('manifest-capture-mismatch:completion');
  return finish();
}

// ---------------------------------------------------------------------------
// Task-scope parsing and summary assembly
// ---------------------------------------------------------------------------

export interface ScopeTask {
  allowedPaths: string[];
  forbiddenPaths: string[];
}

export type ParseScopeTaskResult =
  | { ok: true; task: ScopeTask }
  | { ok: false; errors: string[] };

export function parseScopeTask(raw: Uint8Array | string): ParseScopeTaskResult {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(typeof raw === 'string' ? raw : decode(raw));
  } catch {
    return { ok: false, errors: ['task-invalid-json'] };
  }
  if (!isRecord(parsed)) return { ok: false, errors: ['task-not-object'] };
  const allowed = stringArray(parsed.allowed_paths);
  const forbidden = stringArray(parsed.forbidden_paths);
  if (allowed === null) errors.push('allowed-paths-invalid');
  if (forbidden === null) errors.push('forbidden-paths-invalid');
  if (errors.length > 0 || allowed === null || forbidden === null) return { ok: false, errors };
  const unsupported = findUnsupportedPathDeclarations([...allowed, ...forbidden]);
  if (unsupported.length > 0) {
    return { ok: false, errors: ['unsupported-path-declaration:' + unsupported.join(',')] };
  }
  return { ok: true, task: { allowedPaths: allowed, forbiddenPaths: forbidden } };
}

export interface RunEvidenceSummary {
  schemaVersion: 1;
  derived: true;
  command: 'seal' | 'verify';
  ok: boolean;
  classification: RunClassification;
  verification: {
    status: 'verified' | 'failed';
    manifestSha256: string | null;
    errors: string[];
    checks: Array<{ id: string; ok: boolean }>;
  };
  scope: ScopeEvaluation;
  isolation: {
    mode: 'observation-only';
    enforced: false;
    osSandbox: false;
    toolPermissions: ToolPermissionsObservation;
    note: string;
  };
  reasons: string[];
  manifestSha256: string | null;
  run: {
    exitCode: number | null;
    completion: string | null;
    outputComplete: boolean | null;
    usage: { input: number; output: number; total: number } | null;
  };
  note: string;
}

export interface SummaryInput {
  command: 'seal' | 'verify';
  verificationErrors: readonly string[];
  manifest: RunEvidenceManifest | null;
  manifestSha256: string | null;
  metadata: CaptureMetadataEvaluation;
  roleStates: RoleStateMap;
  scope: ScopeEvaluation;
}

export function assembleSummary(input: SummaryInput): RunEvidenceSummary {
  const integrityOk = input.verificationErrors.length === 0;
  const { classification, reasons } = classifyRunEvidence({
    integrityOk,
    integrityErrors: input.verificationErrors,
    roleStates: input.roleStates,
    metadata: input.metadata,
    scope: input.scope,
  });
  return {
    schemaVersion: 1,
    derived: true,
    command: input.command,
    ok: integrityOk && classification !== 'unknown',
    classification,
    verification: {
      status: integrityOk ? 'verified' : 'failed',
      manifestSha256: input.manifestSha256,
      errors: [...input.verificationErrors],
      checks: [
        { id: 'evidence-integrity', ok: integrityOk },
        { id: 'write-scope-verified', ok: input.scope.status === 'verified' },
        { id: 'raw-roles-present', ok: RAW_ROLES.every((role) => input.roleStates[role]?.status === 'present') },
        { id: 'classification-determined', ok: classification !== 'unknown' },
      ],
    },
    scope: input.scope,
    isolation: {
      mode: 'observation-only',
      enforced: false,
      osSandbox: false,
      toolPermissions: input.scope.toolPermissions,
      note: ISOLATION_NOTE,
    },
    reasons,
    manifestSha256: input.manifestSha256,
    run: {
      exitCode: input.metadata.exitCode.valid ? input.metadata.exitCode.value : null,
      completion: input.metadata.completion.valid ? input.metadata.completion.value : null,
      outputComplete: input.metadata.outputComplete.valid ? input.metadata.outputComplete.value : null,
      usage: input.metadata.usage.valid ? input.metadata.usage.value : null,
    },
    note: ACCEPTANCE_NOTE,
  };
}

export function scopeSnapshotsEqual(a: ScopeSnapshot, b: ScopeSnapshot): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

export function roleManifestEntryForMissing(role: RawRole, reason: string): RoleMissingEntry {
  return { role, status: 'missing', reason };
}

export function roleManifestEntryForPresent(
  role: RawRole,
  path: string,
  bytes: Uint8Array,
): RolePresentEntry {
  return { role, status: 'present', path, byteLength: bytes.length, sha256: sha256Hex(bytes) };
}

export function fileManifestEntryForPresent(kind: string, path: string, bytes: Uint8Array): FileManifestEntry {
  return { kind, path, byteLength: bytes.length, sha256: sha256Hex(bytes) };
}

export function captureMetadataManifestEntryForPresent(path: string, bytes: Uint8Array): CaptureMetadataManifestEntry {
  return { status: 'present', path, byteLength: bytes.length, sha256: sha256Hex(bytes) };
}

export function captureMetadataManifestEntryForMissing(reason: string): CaptureMetadataManifestEntry {
  return { status: 'missing', reason };
}

export function rolePath(role: RawRole): string {
  return `${RAW_DIR}/${role}`;
}

export function taskPathInPack(): string {
  return `${RAW_DIR}/task.json`;
}

export function captureMetadataPathInPack(): string {
  return `${RAW_DIR}/${CAPTURE_METADATA_FILE}`;
}

export function roleStateMapFromEntries(entries: readonly RoleManifestEntry[]): RoleStateMap {
  const states = emptyRoleStates();
  for (const entry of entries) {
    states[entry.role] = entry.status === 'present' ? { status: 'present' } : { status: 'missing', reason: entry.reason };
  }
  return states;
}
