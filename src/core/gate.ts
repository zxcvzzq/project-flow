/**
 * Pure functions for gate orchestration: config parsing, report types, worktree
 * hashing, human-readable rendering and output tail truncation.
 * No file reads, no command execution, no printing, no exits; execution and IO
 * live in the command layer.
 *
 * The gate implements no checks itself: every command comes from the local
 * `gate.json`, runs in order and stops at the first failure.
 */

import { createHash } from 'node:crypto';
import { isAbsolute, join, relative, sep } from 'node:path';
import {
  GateEnvironmentConfigError,
  parseGateEnvironment,
} from './environment.ts';
import type {
  GateEnvironmentConfig,
  GateEnvironmentDryRun,
  GateEnvironmentReport,
} from './environment.ts';

/** Default gate report location (relative to the project root); handoff reads it too. */
export const DEFAULT_GATE_REPORT_RELATIVE = join(
  'docs',
  'engineering',
  'evidence',
  'gate-latest.json',
);

/** Default `timeoutMs`; config may override it. */
export const DEFAULT_STEP_TIMEOUT_MS = 120_000;

/** Keep only the tail of stdout/stderr so long logs cannot blow up the report. */
export const GATE_TAIL_LIMIT = 4000;

export interface GateConfigStep {
  id: string;
  name: string;
  command: string;
  timeoutMs: number;
}

export interface GateConfig {
  steps: GateConfigStep[];
  /** Optional approved-environment contract; absent means legacy behavior. */
  environment?: GateEnvironmentConfig;
  /** Optional formal signing contract; only `--formal --approval` consumes it. */
  formal?: GateFormalConfig;
}

/** One approved case row: exactly the config step to run and its required exit code. */
export interface GateFormalCase {
  stepId: string;
  checkId: string;
  caseId: string;
  expectedExit: number;
}

/** `gate.json` `formal` block (schemaVersion 1). Paths are absolute and outside the repository. */
export interface GateFormalConfig {
  schemaVersion: 1;
  approvalPath: string;
  archiveDir: string;
  approver: string;
  custodian: string;
  cases: GateFormalCase[];
}

/** An approved repository-relative ordinary file and its raw byte digest. */
export interface GateApprovalObject {
  path: string;
  sha256: string;
}

/**
 * Single-use approval JSON (schemaVersion 1). The approval digest is the SHA-256
 * of the file's complete raw bytes; it is not embedded in the file.
 */
export interface GateApproval {
  schemaVersion: 1;
  runId: string;
  approver: string;
  custodian: string;
  executor: string;
  environmentId: string;
  head: string;
  configHash: string;
  cases: GateFormalCase[];
  objects: GateApprovalObject[];
}

/** A case as observed by this run; `status` is `passed` only when the exit code matched. */
export interface GateFormalReportCase extends GateFormalCase {
  actualExit: number | null;
  status: GateStepStatus;
}

/** Added to `GateReport` only by a formal signing run (never by the legacy path). */
export interface GateFormalReport {
  schemaVersion: 1;
  approvalSha256: string;
  environmentId: string;
  cases: GateFormalReportCase[];
}

/** Archived credential (schemaVersion 1); stored at `<archiveDir>/<runId>/credential.json`. */
export interface GateCredential {
  schemaVersion: 1;
  runId: string;
  issuedAt: string;
  ranAt: string;
  head: string;
  worktreeHash: string;
  worktreeDirty: false;
  configHash: string;
  approvalSha256: string;
  reportSha256: string;
  approver: string;
  custodian: string;
  executor: string;
  environmentId: string;
  reportPath: 'report.json';
  approvalPath: 'approval.json';
  /** Worktree exclusion used when the report was captured; needed to recompute the binding. */
  reportRelativePath: string;
  objects: GateApprovalObject[];
  cases: GateFormalReportCase[];
}

/** One append-only hash-chain row in `<archiveDir>/index.jsonl`. */
export interface GateIndexEntry {
  schemaVersion: 1;
  runId: string;
  issuedAt: string;
  credentialSha256: string;
  prevHash: string | null;
  entryHash: string;
}

export interface FormalCaseObservation {
  id: string;
  status: GateStepStatus;
  exitCode: number | null;
}

export type FormalCaseMismatchCode = 'missing' | 'extra' | 'identity' | 'status' | 'exit';

export interface FormalCaseMismatch {
  code: FormalCaseMismatchCode;
  index: number;
  stepId: string;
  message: string;
}

export interface FormalCaseReconciliation {
  ok: boolean;
  mismatches: FormalCaseMismatch[];
}

/** A `--dry-run` preview step: same shape as a config step, without execution results. */
export type GateDryRunStep = GateConfigStep;

/**
 * The `--dry-run` preview object; `dryRun` is always true so it cannot be
 * mistaken for an execution report. It has no head/ok/ranAt execution fields:
 * a preview runs nothing and reaches no conclusion.
 */
export interface GateDryRunPlan {
  dryRun: true;
  /** The config file actually read (absolute path). */
  configPath: string;
  /** Where the report would be written on a normal run; dry-run writes nothing. */
  reportPath: string;
  steps: GateDryRunStep[];
  /** Preview of the optional environment block; absent when the config has none. */
  environment?: GateEnvironmentDryRun;
}

export type GateStepStatus = 'passed' | 'failed' | 'skipped';

export interface GateStepReport {
  id: string;
  name: string;
  command: string;
  status: GateStepStatus;
  /** null when skipped, timed out, or killed by a signal. */
  exitCode: number | null;
  durationMs: number;
  stdoutTail: string;
  stderrTail: string;
}

export interface GateReport {
  /** Short run ID shared with the run log and error envelope. Older reports may omit it. */
  runId?: string;
  /** Full commit SHA; null when not a git repo or the read fails. */
  head: string | null;
  /** sha256 of raw `git status --porcelain` with report files excluded; null when not a git repo or the read fails. */
  worktreeHash: string | null;
  /** Whether the worktree changed after excluding report files; false when not a git repo or the read fails. */
  worktreeDirty: boolean;
  /** sha256 of the raw gate.json text (not the formatted object). */
  configHash: string;
  /** Version from the paired standard document title (such as v1.1); null when unreadable. */
  standardVersion: string | null;
  /** kit.version from `.flow.json` (the kit version); null when the read fails. */
  kitVersion: string | null;
  /** Execution start time, ISO-8601. */
  ranAt: string;
  ok: boolean;
  steps: GateStepReport[];
  /** Present only when gate.json declares an environment block. */
  environment?: GateEnvironmentReport;
  /** Present only on a formal signing run; legacy reports never carry it. */
  formal?: GateFormalReport;
}

/** Full sha256 hex (lowercase); an empty string is hashed as usual. */
export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Absolute path -> POSIX path relative to `fromDir`; aligns report paths with porcelain lines. */
export function toPosixRelative(fromDir: string, targetPath: string): string {
  return relative(fromDir, targetPath).split(sep).join('/');
}

/**
 * Path quoting as git produces with the default `core.quotePath=true` (non-ASCII
 * bytes written as octal UTF-8). Used only to compare report-file lines; this is
 * not a general porcelain parser.
 */
function quoteGitPath(path: string): string {
  let quoted = '"';
  for (const byte of Buffer.from(path, 'utf8')) {
    switch (byte) {
      case 0x07:
        quoted += '\\a';
        break;
      case 0x08:
        quoted += '\\b';
        break;
      case 0x09:
        quoted += '\\t';
        break;
      case 0x0a:
        quoted += '\\n';
        break;
      case 0x0b:
        quoted += '\\v';
        break;
      case 0x0c:
        quoted += '\\f';
        break;
      case 0x0d:
        quoted += '\\r';
        break;
      case 0x22:
        quoted += '\\"';
        break;
      case 0x5c:
        quoted += '\\\\';
        break;
      default:
        quoted +=
          byte < 0x20 || byte >= 0x7f
            ? `\\${byte.toString(8).padStart(3, '0')}`
            : String.fromCharCode(byte);
    }
  }
  return `${quoted}"`;
}

/** Whether a porcelain line points at `rel` (both sides of a rename; accepts git's quoted form). */
function porcelainLineMatches(line: string, rel: string): boolean {
  if (rel === '' || line.length < 4) return false;
  const body = line.slice(3);
  const paths = body.includes(' -> ') ? body.split(' -> ') : [body];
  const quoted = quoteGitPath(rel);
  return paths.some((entry) => entry === rel || entry === quoted);
}

/**
 * Remove the report file's own lines from raw `git status --porcelain` (all other
 * bytes and newlines are preserved). The report is a gate artifact; it must not
 * make the gate judge its own output as "worktree changed". When the report is
 * outside the repo, `reportRelativePath` starts with `..` and matches no porcelain line.
 */
export function excludeWorktreePath(
  statusText: string,
  reportRelativePath: string | null,
  extraRelativePath: string | null = null,
): string {
  const excluded = [reportRelativePath, extraRelativePath].filter(
    (item): item is string => item !== null && item !== '',
  );
  if (excluded.length === 0) return statusText;
  return statusText
    .split('\n')
    .filter((line) => !excluded.some((path) => porcelainLineMatches(line, path)))
    .join('\n');
}

export interface WorktreeSnapshot {
  /** Raw porcelain text with report files excluded. */
  status: string;
  hash: string;
  dirty: boolean;
}

/** Build a comparable worktree snapshot from raw porcelain text. */
export function worktreeSnapshot(
  statusText: string,
  reportRelativePath: string | null,
  extraRelativePath: string | null = null,
): WorktreeSnapshot {
  const status = excludeWorktreePath(statusText, reportRelativePath, extraRelativePath);
  return { status, hash: sha256Text(status), dirty: status.trim() !== '' };
}

/** Config format error; the command layer adds the config path and maps it to exit code 2. */
export class GateConfigError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'GateConfigError';
    this.hint = hint;
  }
}

function fail(message: string, hint: string): never {
  throw new GateConfigError(message, hint);
}

function requireNonEmptyString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    return fail(`Step field ${label} must be a non-empty string.`, `Set ${label} on every step; do not leave it empty.`);
  }
  return value;
}

/**
 * Parse `gate.json`: a non-empty `steps` array; each step's id/name/command is a
 * non-empty string; timeoutMs is optional (positive integer, default 120000).
 * Unknown fields are ignored.
 */
export function parseGateConfig(text: string): GateConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return fail(
      `gate config is not valid JSON: ${reason}`,
      'Check the quotes, commas and brackets in gate.json; comments are not allowed.',
    );
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('gate config top level must be an object.', 'Write the top level as {"steps": [...]}.');
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.steps)) {
    return fail('gate config is missing the steps array.', 'Add a steps array at the top level; each step needs id, name and command.');
  }
  if (record.steps.length === 0) {
    return fail('gate config steps must not be empty.', 'Add at least one step; otherwise the gate has nothing to run.');
  }

  const steps: GateConfigStep[] = [];
  for (let index = 0; index < record.steps.length; index += 1) {
    const rawStep: unknown = record.steps[index];
    if (rawStep === null || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
      return fail(
        `gate config step ${index + 1} must be an object.`,
        'Write each step as a {"id","name","command"} object.',
      );
    }
    const step = rawStep as Record<string, unknown>;
    const id = requireNonEmptyString(step, 'id', 'id');
    const name = requireNonEmptyString(step, 'name', 'name');
    const command = requireNonEmptyString(step, 'command', 'command');

    let timeoutMs = DEFAULT_STEP_TIMEOUT_MS;
    if (Object.hasOwn(step, 'timeoutMs')) {
      const value = step.timeoutMs;
      if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value <= 0
      ) {
        return fail(
          `gate config step ${index + 1} (${id}) timeoutMs must be a positive integer.`,
          'timeoutMs is in milliseconds, for example 120000; omit it to default to 120000.',
        );
      }
      timeoutMs = value;
    }

    steps.push({ id, name, command, timeoutMs });
  }

  let environment: GateEnvironmentConfig | undefined;
  if (Object.hasOwn(record, 'environment')) {
    try {
      environment = parseGateEnvironment(record.environment);
    } catch (error) {
      if (error instanceof GateEnvironmentConfigError) {
        return fail(error.message, error.hint);
      }
      throw error;
    }
  }

  let formal: GateFormalConfig | undefined;
  if (Object.hasOwn(record, 'formal')) {
    formal = parseGateFormal(record.formal, steps);
  }

  return {
    steps,
    ...(environment !== undefined ? { environment } : {}),
    ...(formal !== undefined ? { formal } : {}),
  };
}

const FORMAL_KEYS = ['schemaVersion', 'approvalPath', 'archiveDir', 'approver', 'custodian', 'cases'] as const;
const CASE_KEYS = ['stepId', 'checkId', 'caseId', 'expectedExit'] as const;
const APPROVAL_KEYS = [
  'schemaVersion',
  'runId',
  'approver',
  'custodian',
  'executor',
  'environmentId',
  'head',
  'configHash',
  'cases',
  'objects',
] as const;
const OBJECT_KEYS = ['path', 'sha256'] as const;
const CREDENTIAL_KEYS = [
  'schemaVersion',
  'runId',
  'issuedAt',
  'ranAt',
  'head',
  'worktreeHash',
  'worktreeDirty',
  'configHash',
  'approvalSha256',
  'reportSha256',
  'approver',
  'custodian',
  'executor',
  'environmentId',
  'reportPath',
  'approvalPath',
  'reportRelativePath',
  'objects',
  'cases',
] as const;
const INDEX_KEYS = ['schemaVersion', 'runId', 'issuedAt', 'credentialSha256', 'prevHash', 'entryHash'] as const;
const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const HEAD_PATTERN = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

function formalFail(message: string, hint: string): never {
  return fail(message, hint);
}

function asFormalRecord(value: unknown, label: string, hint: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return formalFail(`${label} must be an object.`, hint);
  }
  return value as Record<string, unknown>;
}

function assertFormalKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  for (const key of Object.keys(record)) {
    if (allowed.includes(key)) continue;
    formalFail(
      `${label} has unknown field "${key}".`,
      `Allowed ${label} fields: ${allowed.join(', ')}. Remove the unknown field or fix its spelling.`,
    );
  }
}

function requireFormalText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '' || value !== value.trim()) {
    return formalFail(`${label} must be a non-empty string without surrounding whitespace.`, `Set ${label} to its exact value.`);
  }
  return value;
}

function requireFormalSha256(value: unknown, label: string): string {
  if (typeof value !== 'string' || !SHA256_PATTERN.test(value)) {
    return formalFail(`${label} must be 64 lowercase hexadecimal characters.`, `Use the full lowercase SHA-256 hex digest for ${label}.`);
  }
  return value;
}

function requireFormalRunId(value: unknown): string {
  if (typeof value !== 'string' || !RUN_ID_PATTERN.test(value) || value.includes('..')) {
    return formalFail(
      'runId must be an opaque 1-64 character identifier using letters, digits, dot, underscore or hyphen.',
      'Do not derive runId from a user path: it names the archive directory. Use the runId allocated by the existing mechanism.',
    );
  }
  return value;
}

function requireFormalHead(value: unknown, label: string): string {
  if (typeof value !== 'string' || !HEAD_PATTERN.test(value)) {
    return formalFail(`${label} must be a full lowercase Git commit OID.`, 'Use the complete HEAD SHA, not an abbreviation.');
  }
  return value;
}

function parseFormalCase(value: unknown, label: string): GateFormalCase {
  const record = asFormalRecord(value, label, 'Write each case as {"stepId","checkId","caseId","expectedExit"}.');
  assertFormalKeys(record, CASE_KEYS, label);
  const stepId = requireFormalText(record.stepId, `${label}.stepId`);
  const checkId = requireFormalText(record.checkId, `${label}.checkId`);
  const caseId = requireFormalText(record.caseId, `${label}.caseId`);
  const expectedExit = record.expectedExit;
  if (
    typeof expectedExit !== 'number' ||
    !Number.isSafeInteger(expectedExit) ||
    expectedExit < 0 ||
    expectedExit > 255
  ) {
    return formalFail(
      `${label}.expectedExit must be an integer from 0 to 255.`,
      'expectedExit is the exact process exit code the approved case must observe.',
    );
  }
  return { stepId, checkId, caseId, expectedExit };
}

function parseFormalCases(value: unknown, label: string): GateFormalCase[] {
  if (!Array.isArray(value) || value.length === 0) {
    return formalFail(`${label} must be a non-empty array.`, 'Declare exactly one case row for every gate step, in config order.');
  }
  const cases: GateFormalCase[] = [];
  const stepIds = new Set<string>();
  const caseKeys = new Set<string>();
  for (let index = 0; index < value.length; index += 1) {
    const parsed = parseFormalCase(value[index], `${label}[${index}]`);
    if (stepIds.has(parsed.stepId)) {
      return formalFail(`${label} has duplicate stepId "${parsed.stepId}".`, 'One config step must have exactly one approved case row.');
    }
    stepIds.add(parsed.stepId);
    const caseKey = `${parsed.checkId}\u0000${parsed.caseId}`;
    if (caseKeys.has(caseKey)) {
      return formalFail(
        `${label} declares duplicate (checkId,caseId) "${parsed.checkId}/${parsed.caseId}".`,
        'checkId/caseId identify an observation and must be unique within the approval.',
      );
    }
    caseKeys.add(caseKey);
    cases.push(parsed);
  }
  return cases;
}

/**
 * Strictly parse the optional `formal` block and check it against the parsed
 * steps: exactly one case row per step, in the same order. A missing/extra/
 * reordered row makes the config unusable (exit 2) rather than silently
 * ignoring the approval mapping.
 */
export function parseGateFormal(raw: unknown, steps: readonly GateConfigStep[]): GateFormalConfig {
  const record = asFormalRecord(
    raw,
    'formal',
    'Write formal as {"schemaVersion":1,"approvalPath":...,"archiveDir":...,"approver":...,"custodian":...,"cases":[...]}.',
  );
  assertFormalKeys(record, FORMAL_KEYS, 'formal');
  if (record.schemaVersion !== 1) {
    return formalFail('formal.schemaVersion must be the integer 1.', 'Only schemaVersion 1 is supported.');
  }
  const approvalPath = requireFormalText(record.approvalPath, 'formal.approvalPath');
  const archiveDir = requireFormalText(record.archiveDir, 'formal.archiveDir');
  if (!isAbsolute(approvalPath)) {
    return formalFail('formal.approvalPath must be an absolute path outside the repository.', 'Relative approval paths are ambiguous; use an absolute custody path.');
  }
  if (!isAbsolute(archiveDir)) {
    return formalFail('formal.archiveDir must be an absolute path outside the repository.', 'Relative archive paths are ambiguous; use an absolute custodian path.');
  }
  const approver = requireFormalText(record.approver, 'formal.approver');
  const custodian = requireFormalText(record.custodian, 'formal.custodian');
  const cases = parseFormalCases(record.cases, 'formal.cases');

  if (cases.length !== steps.length) {
    const missing = steps.filter((step) => !cases.some((row) => row.stepId === step.id)).map((step) => step.id);
    const extra = cases.filter((row) => !steps.some((step) => step.id === row.stepId)).map((row) => row.stepId);
    return formalFail(
      `formal.cases has ${cases.length} row(s) but gate.json has ${steps.length} step(s); missing step(s): ${missing.length === 0 ? 'none' : missing.join(', ')}; unknown/extra step(s): ${extra.length === 0 ? 'none' : extra.join(', ')}.`,
      'Declare exactly one case row for every step; missing and extra rows are both rejected.',
    );
  }
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index] as GateConfigStep;
    const caseRow = cases[index] as GateFormalCase;
    if (caseRow.stepId !== step.id) {
      const hint =
        cases.some((row) => row.stepId === step.id)
          ? 'Keep the case rows in the same order as the steps; reordering is rejected.'
          : 'Every configured step needs a matching case row and case rows may not name unknown steps.';
      return formalFail(
        `formal.cases row ${index + 1} names stepId "${caseRow.stepId}" but config step ${index + 1} is "${step.id}".`,
        hint,
      );
    }
  }

  return { schemaVersion: 1, approvalPath, archiveDir, approver, custodian, cases };
}

/** Strictly parse single-use approval JSON; the digest is computed over the raw bytes by the caller. */
export function parseGateApproval(text: string): GateApproval {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return formalFail(`approval is not valid JSON: ${reason}`, 'Check the approval file bytes; it must be a single JSON object.');
  }
  const record = asFormalRecord(
    parsed,
    'approval',
    'Write the approval as {"schemaVersion":1,"runId",...,"cases":[...],"objects":[...]}.',
  );
  assertFormalKeys(record, APPROVAL_KEYS, 'approval');
  if (record.schemaVersion !== 1) {
    return formalFail('approval.schemaVersion must be the integer 1.', 'Only schemaVersion 1 is supported.');
  }
  const runId = requireFormalRunId(record.runId);
  const approver = requireFormalText(record.approver, 'approval.approver');
  const custodian = requireFormalText(record.custodian, 'approval.custodian');
  const executor = requireFormalText(record.executor, 'approval.executor');
  const environmentId = requireFormalText(record.environmentId, 'approval.environmentId');
  const head = requireFormalHead(record.head, 'approval.head');
  const configHash = requireFormalSha256(record.configHash, 'approval.configHash');
  const cases = parseFormalCases(record.cases, 'approval.cases');

  if (!Array.isArray(record.objects)) {
    return formalFail('approval.objects must be an array.', 'List every approved repository-relative file, or use [] when only the config is approved.');
  }
  const objects: GateApprovalObject[] = [];
  const paths = new Set<string>();
  for (let index = 0; index < record.objects.length; index += 1) {
    const label = `approval.objects[${index}]`;
    const rawObject = asFormalRecord(record.objects[index], label, 'Write each object as {"path","sha256"}.');
    assertFormalKeys(rawObject, OBJECT_KEYS, label);
    const objectPath = requireFormalText(rawObject.path, `${label}.path`);
    if (isAbsolute(objectPath) || objectPath.split('/').includes('..') || objectPath === '.') {
      return formalFail(
        `${label}.path must be a repository-relative path without "..".`,
        'Approved objects are read from the approved commit; absolute and escaping paths are rejected.',
      );
    }
    if (paths.has(objectPath)) {
      return formalFail(`${label}.path "${objectPath}" is listed more than once.`, 'Each approved object appears once.');
    }
    paths.add(objectPath);
    objects.push({ path: objectPath, sha256: requireFormalSha256(rawObject.sha256, `${label}.sha256`) });
  }

  return { schemaVersion: 1, runId, approver, custodian, executor, environmentId, head, configHash, cases, objects };
}

/** Serialize a formal artifact deterministically: two-space JSON plus one trailing newline. */
export function serializeFormalJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Canonical payload hashed by `entryHash`: fixed key order, UTF-8, no extra whitespace. */
export function gateIndexPayload(entry: Omit<GateIndexEntry, 'entryHash'>): string {
  return JSON.stringify({
    schemaVersion: entry.schemaVersion,
    runId: entry.runId,
    issuedAt: entry.issuedAt,
    credentialSha256: entry.credentialSha256,
    prevHash: entry.prevHash,
  });
}

export function gateIndexEntryHash(entry: Omit<GateIndexEntry, 'entryHash'>): string {
  return sha256Text(gateIndexPayload(entry));
}

/** One index line: compact JSON, fixed key order, one trailing newline. */
export function serializeGateIndexEntry(entry: GateIndexEntry): string {
  return `${JSON.stringify({
    schemaVersion: entry.schemaVersion,
    runId: entry.runId,
    issuedAt: entry.issuedAt,
    credentialSha256: entry.credentialSha256,
    prevHash: entry.prevHash,
    entryHash: entry.entryHash,
  })}\n`;
}

/**
 * Compare the approved case list with the observed steps in one direction and
 * the other: identity, order, count, status and actual exit code all have to
 * agree. `status === "passed"` is reserved for a normal exit equal to the
 * approved code (so an approved non-zero exit is a pass).
 */
export function reconcileFormalCases(
  expected: readonly GateFormalCase[],
  actual: readonly FormalCaseObservation[],
): FormalCaseReconciliation {
  const mismatches: FormalCaseMismatch[] = [];
  const rowCount = Math.max(expected.length, actual.length);
  for (let index = 0; index < rowCount; index += 1) {
    const approved = expected[index];
    const observed = actual[index];
    if (approved === undefined) {
      mismatches.push({
        code: 'extra',
        index,
        stepId: observed?.id ?? '',
        message: `observed step ${index + 1} "${observed?.id ?? ''}" is not in the approval.`,
      });
      continue;
    }
    if (observed === undefined) {
      mismatches.push({
        code: 'missing',
        index,
        stepId: approved.stepId,
        message: `approved step ${index + 1} "${approved.stepId}" was not observed.`,
      });
      continue;
    }
    if (observed.id !== approved.stepId) {
      mismatches.push({
        code: 'identity',
        index,
        stepId: approved.stepId,
        message: `position ${index + 1} expected step "${approved.stepId}" but observed "${observed.id}".`,
      });
      continue;
    }
    if (observed.status !== 'passed') {
      mismatches.push({
        code: 'status',
        index,
        stepId: approved.stepId,
        message: `step "${approved.stepId}" is ${observed.status}, not passed.`,
      });
      continue;
    }
    if (observed.exitCode !== approved.expectedExit) {
      mismatches.push({
        code: 'exit',
        index,
        stepId: approved.stepId,
        message: `step "${approved.stepId}" exited ${observed.exitCode === null ? 'null (timeout/signal/start failure)' : String(observed.exitCode)} but the approval requires ${approved.expectedExit}.`,
      });
    }
  }
  return { ok: mismatches.length === 0, mismatches };
}

function parseFormalReportCase(value: unknown, label: string): GateFormalReportCase {
  const record = asFormalRecord(value, label, 'Write each case as an approved row plus actualExit/status.');
  const base = parseFormalCase(
    {
      stepId: record.stepId,
      checkId: record.checkId,
      caseId: record.caseId,
      expectedExit: record.expectedExit,
    },
    label,
  );
  const actualExit = record.actualExit;
  if (
    actualExit !== null &&
    (typeof actualExit !== 'number' || !Number.isSafeInteger(actualExit) || actualExit < 0 || actualExit > 255)
  ) {
    return formalFail(`${label}.actualExit must be null or an integer from 0 to 255.`, 'actualExit is the observed process exit code.');
  }
  const status = record.status;
  if (status !== 'passed' && status !== 'failed' && status !== 'skipped') {
    return formalFail(`${label}.status must be passed, failed or skipped.`, 'status is the observed case verdict.');
  }
  return { ...base, actualExit, status };
}

function parseApprovalObjects(value: unknown, label: string): GateApprovalObject[] {
  if (!Array.isArray(value)) {
    return formalFail(`${label} must be an array.`, 'List approved objects or use [].');
  }
  const objects: GateApprovalObject[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < value.length; index += 1) {
    const item = asFormalRecord(value[index], `${label}[${index}]`, 'Write each object as {"path","sha256"}.');
    assertFormalKeys(item, OBJECT_KEYS, `${label}[${index}]`);
    const path = requireFormalText(item.path, `${label}[${index}].path`);
    if (isAbsolute(path) || path.split('/').includes('..') || path === '.') {
      return formalFail(`${label}[${index}].path must be a repository-relative path without "..".`, 'Approved objects are ordinary files inside the repository.');
    }
    if (seen.has(path)) return formalFail(`${label}[${index}].path "${path}" is listed more than once.`, 'Each approved object appears once.');
    seen.add(path);
    objects.push({ path, sha256: requireFormalSha256(item.sha256, `${label}[${index}].sha256`) });
  }
  return objects;
}

/** Strictly parse an archived credential; callers compare the raw-byte digest separately. */
export function parseGateCredential(text: string): GateCredential {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return formalFail(`credential is not valid JSON: ${reason}`, 'Read the credential artifact exactly as archived.');
  }
  const record = asFormalRecord(parsed, 'credential', 'Use the artifact written by `flow gate --formal`.');
  assertFormalKeys(record, CREDENTIAL_KEYS, 'credential');
  if (record.schemaVersion !== 1) {
    return formalFail('credential.schemaVersion must be the integer 1.', 'Only schemaVersion 1 credentials are supported.');
  }
  const runId = requireFormalRunId(record.runId);
  const issuedAt = requireFormalText(record.issuedAt, 'credential.issuedAt');
  const ranAt = requireFormalText(record.ranAt, 'credential.ranAt');
  if (!Number.isFinite(Date.parse(issuedAt)) || !Number.isFinite(Date.parse(ranAt))) {
    return formalFail('credential.issuedAt/ranAt must be ISO-8601 timestamps.', 'Use the timestamps written by the signing run.');
  }
  const head = requireFormalHead(record.head, 'credential.head');
  const worktreeHash = requireFormalSha256(record.worktreeHash, 'credential.worktreeHash');
  if (record.worktreeDirty !== false) {
    return formalFail('credential.worktreeDirty must be false.', 'Only a run started from a clean tree may be signed.');
  }
  const configHash = requireFormalSha256(record.configHash, 'credential.configHash');
  const approvalSha256 = requireFormalSha256(record.approvalSha256, 'credential.approvalSha256');
  const reportSha256 = requireFormalSha256(record.reportSha256, 'credential.reportSha256');
  const approver = requireFormalText(record.approver, 'credential.approver');
  const custodian = requireFormalText(record.custodian, 'credential.custodian');
  const executor = requireFormalText(record.executor, 'credential.executor');
  const environmentId = requireFormalText(record.environmentId, 'credential.environmentId');
  if (record.reportPath !== 'report.json') {
    return formalFail('credential.reportPath must be "report.json".', 'The archived report lives beside the credential.');
  }
  if (record.approvalPath !== 'approval.json') {
    return formalFail('credential.approvalPath must be "approval.json".', 'The archived approval lives beside the credential.');
  }
  const reportRelativePath = requireFormalText(record.reportRelativePath, 'credential.reportRelativePath');
  const objects = parseApprovalObjects(record.objects, 'credential.objects');
  if (!Array.isArray(record.cases) || record.cases.length === 0) {
    return formalFail('credential.cases must be a non-empty array.', 'Every observed case is recorded in the credential.');
  }
  const cases: GateFormalReportCase[] = [];
  const stepIds = new Set<string>();
  const caseKeys = new Set<string>();
  for (let index = 0; index < record.cases.length; index += 1) {
    const parsedCase = parseFormalReportCase(record.cases[index], `credential.cases[${index}]`);
    if (stepIds.has(parsedCase.stepId)) {
      return formalFail(`credential.cases declares stepId "${parsedCase.stepId}" more than once.`, 'One row per step.');
    }
    stepIds.add(parsedCase.stepId);
    const caseKey = `${parsedCase.checkId}\u0000${parsedCase.caseId}`;
    if (caseKeys.has(caseKey)) return formalFail('credential.cases has duplicate (checkId,caseId).', 'Case identities must be unique.');
    caseKeys.add(caseKey);
    cases.push(parsedCase);
  }
  return {
    schemaVersion: 1,
    runId,
    issuedAt,
    ranAt,
    head,
    worktreeHash,
    worktreeDirty: false,
    configHash,
    approvalSha256,
    reportSha256,
    approver,
    custodian,
    executor,
    environmentId,
    reportPath: 'report.json',
    approvalPath: 'approval.json',
    reportRelativePath,
    objects,
    cases,
  };
}

/** Strictly parse one index line (the chain itself is verified by the command layer). */
export function parseGateIndexEntry(text: string): GateIndexEntry {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return formalFail(`index line is not valid JSON: ${reason}`, 'The archive index is append-only JSON Lines; do not edit it.');
  }
  const record = asFormalRecord(parsed, 'index entry', 'Append entries written by `flow gate --formal`.');
  assertFormalKeys(record, INDEX_KEYS, 'index entry');
  if (record.schemaVersion !== 1) {
    return formalFail('index entry schemaVersion must be the integer 1.', 'Only schemaVersion 1 entries are supported.');
  }
  const runId = requireFormalRunId(record.runId);
  const issuedAt = requireFormalText(record.issuedAt, 'index entry issuedAt');
  if (!Number.isFinite(Date.parse(issuedAt))) {
    return formalFail('index entry issuedAt must be an ISO-8601 timestamp.', 'Use the credential timestamp.');
  }
  const credentialSha256 = requireFormalSha256(record.credentialSha256, 'index entry credentialSha256');
  const prevHash = record.prevHash;
  if (prevHash !== null && (typeof prevHash !== 'string' || !SHA256_PATTERN.test(prevHash))) {
    return formalFail('index entry prevHash must be null or 64 lowercase hexadecimal characters.', 'The first row uses null; later rows point at the previous entryHash.');
  }
  const entryHash = requireFormalSha256(record.entryHash, 'index entry entryHash');
  return { schemaVersion: 1, runId, issuedAt, credentialSha256, prevHash, entryHash };
}

/** Keep only the tail of the text; return it unchanged when its length is within the limit. */
export function tailText(text: string, limit = GATE_TAIL_LIMIT): string {
  if (text.length <= limit) return text;
  return text.slice(-limit);
}

/** Derive the report verdict from completed steps: ok only when all passed. */
export function isGateOk(steps: readonly GateStepReport[]): boolean {
  return steps.every((step) => step.status === 'passed');
}

/** Human-readable: one line per step plus a summary; skipped steps have no exit code and show `-`. */
export function renderGateHuman(report: GateReport): string[] {
  const lines: string[] = [];
  if (report.environment !== undefined) {
    lines.push(
      `Environment ${report.environment.id}: ${report.environment.status} (${report.environment.checks.length} check attempt(s), recheckBeforeEachStep=${report.environment.recheckBeforeEachStep})`,
    );
    for (const check of report.environment.checks) {
      const exit = check.exitCode === null ? '-' : String(check.exitCode);
      lines.push(`  [${check.status}] ${check.phase} ${check.id} (exit=${exit})`);
    }
  }
  for (const step of report.steps) {
    const exit = step.exitCode === null ? '-' : String(step.exitCode);
    lines.push(`[${step.status}] ${step.id} ${step.name} (exit=${exit})`);
  }

  let passed = 0;
  let failed = 0;
  let skipped = 0;
  for (const step of report.steps) {
    if (step.status === 'passed') passed += 1;
    else if (step.status === 'failed') failed += 1;
    else skipped += 1;
  }
  lines.push(
    `Steps: ${report.steps.length} (passed ${passed}, failed ${failed}, skipped ${skipped})`,
  );

  if (report.ok) {
    lines.push('Gate passed.');
  } else {
    const firstFailed = report.steps.find((step) => step.status === 'failed');
    lines.push(
      firstFailed === undefined
        ? 'Gate failed.'
        : `Gate failed: first failing step ${firstFailed.id} (${firstFailed.name}).`,
    );
  }
  return lines;
}

/**
 * Human-readable `--dry-run` preview.
 * The first and last lines both say nothing runs, so preview output is not
 * mistaken for a gate result.
 */
export function renderGateDryRunHuman(plan: GateDryRunPlan): string[] {
  const lines = [
    'dry-run: preview only; no step runs, gate-latest.json is not written, and runs.jsonl is not appended.',
    `config: ${plan.configPath}`,
    `report (not written): ${plan.reportPath}`,
  ];
  if (plan.environment !== undefined) {
    lines.push(
      `Environment checks that would run (${plan.environment.checks.length}) for ${plan.environment.id} (recheckBeforeEachStep=${plan.environment.recheckBeforeEachStep}):`,
    );
    for (const check of plan.environment.checks) {
      lines.push(`  [dry-run] ${check.id} (timeout=${check.timeoutMs}ms)`);
      lines.push(`    command: ${check.command}`);
    }
  }
  lines.push(`Steps that would run (${plan.steps.length}):`);
  for (const step of plan.steps) {
    lines.push(`  [dry-run] ${step.id} ${step.name} (timeout=${step.timeoutMs}ms)`);
    lines.push(`    command: ${step.command}`);
  }
  lines.push('This is only a preview; remove --dry-run to run the gate.');
  return lines;
}
