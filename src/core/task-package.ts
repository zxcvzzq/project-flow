/**
 * One task package model: flat top-level fields are canonical; legacy `access.*` / `review.*`
 * nesting is migration input only. `brief` and `check-return` both normalize here.
 *
 * Pure functions: no file reads, printing or exits. Legacy input still works (no hard failure) but returns
 * `Warning:` migration/conflict text that the command layer writes to stderr verbatim, never silently ignored.
 *
 * `doc_impact` parsing and type checking live only here (L-002 / LESSON-GEN-017):
 * `brief` rendering and DOC-01 in `check-return` read the same `TaskPackageCommon.docImpact`.
 */

import {
  classifyPathDeclaration,
  isSupportedPathDeclaration,
  matchPathDeclaration,
  normalizePath,
} from './glob.ts';
import { CheckContractValidationError, parseCheckContract } from './check-contract.ts';
import { AuthoringError, validateAuthoring } from './authoring.ts';
import type { CheckContract } from './check-contract.ts';
import type { TaskPackageAuthoring } from './authoring.ts';

/** Experience budget: a task package may inject at most this many candidates (a 4th is an input error). */
export const MAX_EXPERIENCE_CANDIDATES = 3;

export interface TaskPackageCriterion {
  id: string;
  statement?: string;
  /** Evidence pointer used by `brief`; `check-return` ignores it, but the shared parser still type-checks it. */
  evidence?: string;
}

/**
 * Document impact declared by the task package: `update` holds repo-relative paths, `note` explains a no-update.
 * Absent means undeclared; at least one subfield is non-empty (guaranteed by the parser).
 */
export interface TaskPackageDocImpact {
  update?: string[];
  note?: string;
}

export interface TaskPackageEstimate {
  minutes: number;
  extensionMinutes: number;
  confidence: 'low' | 'medium' | 'high';
  basis: string;
  source: 'package' | 'default';
  primary?: string;
  agent?: string;
  model?: string;
  effort?: string | null;
  fallback: string[];
  calls: number | null;
  tokens: number | null;
}

export interface TaskPackageDelivery {
  requireCommit: boolean;
  checkReturn: boolean;
  base: string;
}

export interface TaskPackageDispatchContract {
  schemaVersion: 1;
  planVersion: number;
  approvalRef: string;
  sealPath: string;
  sealSha256: string;
  protectedPaths: string[];
  probeIds: string[];
}

/** One injected experience candidate; all five fields are optional trimmed strings. */
export interface TaskPackageExperienceCandidate {
  id?: string;
  hit?: string;
  rule?: string;
  why?: string;
  evidence?: string;
}

/** A rejected or added experience entry; both fields are optional trimmed strings. */
export interface TaskPackageExperienceDecision {
  id?: string;
  reason?: string;
}

/**
 * Optional `experience` record written by the main session before dispatch.
 * Absent means undeclared (legacy packages keep their exact parse/render); present must be an object.
 */
export interface TaskPackageExperience {
  note?: string;
  candidates?: TaskPackageExperienceCandidate[];
  rejected?: TaskPackageExperienceDecision[];
  added?: TaskPackageExperienceDecision[];
}

export interface TaskPackageCommon {
  id: string;
  title?: string;
  criteria: TaskPackageCriterion[];
  allowedPaths?: string[];
  forbiddenPaths?: string[];
  reviewer?: string;
  readOnly?: boolean;
  reviewLevel?: string;
  docImpact?: TaskPackageDocImpact;
  estimate?: TaskPackageEstimate;
  /** Shared parse of the optional `experience`; `brief`, `dispatch` and `check-return` all read this one object. */
  experience?: TaskPackageExperience;
  /** Undefined for legacy packages; a present contract is preserved even when both flags are false. */
  delivery?: TaskPackageDelivery;
  dispatchContract?: TaskPackageDispatchContract;
  checkContract?: CheckContract;
  /** Loose `plan_version` exposed only together with `authoring`; `output_ref` binds to it. */
  planVersion?: number;
  /**
   * Optional drafting-source declaration, shape-parsed and semantically checked before every other
   * optional field. Undefined for legacy packages; `brief` / `dispatch` / `run` re-run the same
   * `assertAuthoringDeclaration` on this one snapshot.
   */
  authoring?: TaskPackageAuthoring;
}

export interface TaskPackageParseResult {
  task: TaskPackageCommon;
  warnings: string[];
  /** Raw JSON object; lets `brief` parse its own fields from the same JSON.parse. */
  raw: Record<string, unknown>;
}

export class TaskPackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskPackageError';
  }
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function has(record: JsonObject, key: string): boolean {
  return Object.hasOwn(record, key);
}

function requireObject(value: unknown, field: string): JsonObject {
  if (!isObject(value)) {
    throw new TaskPackageError(`Task package field ${field} must be an object.`);
  }
  return value;
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new TaskPackageError(`Task package field ${field} must be a string.`);
  }
  if (value.trim() === '') {
    throw new TaskPackageError(`Task package field ${field} must be a non-empty string.`);
  }
  return value.trim();
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new TaskPackageError(`Task package field ${field} must be a string.`);
  }
  return value.trim();
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new TaskPackageError(`Task package field ${field} must be a boolean.`);
  }
  return value;
}

function requireStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new TaskPackageError(`Task package field ${field} must be an array of strings.`);
  }
  return value.map((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new TaskPackageError(`Task package field ${field}[${index}] must be a non-empty string.`);
    }
    return item.trim();
  });
}

/** `doc_impact.update` entry: non-empty repo-relative posix path; rejects absolute paths and `..` segments. */
function requireRepoRelativePath(value: unknown, field: string): string {
  const text = requireNonEmptyString(value, field);
  const unix = text.replace(/\\/g, '/');
  if (unix.startsWith('/') || /^[A-Za-z]:\//.test(unix)) {
    throw new TaskPackageError(`Task package field ${field} must be a repo-relative path, not an absolute path.`);
  }
  if (unix.split('/').includes('..')) {
    throw new TaskPackageError(`Task package field ${field} must not contain .. segments.`);
  }
  const normalized = normalizePath(unix);
  if (normalized === '') {
    throw new TaskPackageError(`Task package field ${field} must be a non-empty string.`);
  }
  return normalized;
}

/**
 * Parse optional `doc_impact`: an object with `update` (non-empty repo-relative path array) and/or `note`
 * (non-empty string); at least one. Present but empty/wrong-typed throws TaskPackageError (exit 2).
 */
function parseDocImpact(value: unknown): TaskPackageDocImpact {
  const record = requireObject(value, 'doc_impact');
  const docImpact: TaskPackageDocImpact = {};
  let declared = false;

  if (has(record, 'update')) {
    if (!Array.isArray(record.update)) {
      throw new TaskPackageError('Task package field doc_impact.update must be an array of strings.');
    }
    if (record.update.length === 0) {
      throw new TaskPackageError('Task package field doc_impact.update must not be empty; use note when no update is needed.');
    }
    docImpact.update = record.update.map((item, index) =>
      requireRepoRelativePath(item, `doc_impact.update[${index}]`),
    );
    declared = true;
  }

  if (has(record, 'note')) {
    docImpact.note = requireNonEmptyString(record.note, 'doc_impact.note');
    declared = true;
  }

  if (!declared) {
    throw new TaskPackageError('Task package field doc_impact needs at least one non-empty update or note.');
  }
  return docImpact;
}

const EXPERIENCE_CANDIDATE_KEYS = ['id', 'hit', 'rule', 'why', 'evidence'] as const;
const EXPERIENCE_DECISION_KEYS = ['id', 'reason'] as const;

/** One experience list element: a non-null object whose known fields are optional trimmed strings. */
function parseExperienceItem(
  value: unknown,
  field: string,
  keys: readonly string[],
): Record<string, string> {
  const record = requireObject(value, field);
  const item: Record<string, string> = {};
  for (const key of keys) {
    if (!has(record, key)) continue;
    const text = optionalString(record[key], `${field}.${key}`);
    if (text !== undefined) item[key] = text;
  }
  return item;
}

/** An experience list: a real array of objects; empty arrays are legal. */
function parseExperienceList(
  value: unknown,
  field: string,
  keys: readonly string[],
): Record<string, string>[] {
  if (!Array.isArray(value)) {
    throw new TaskPackageError(`Task package field ${field} must be an array.`);
  }
  return value.map((item, index) => parseExperienceItem(item, `${field}[${index}]`, keys));
}

/**
 * Parse optional `experience`: a non-null, non-array object.
 *
 * `note` is an optional string; `candidates` / `rejected` / `added` are optional arrays of objects
 * whose known fields are optional strings. A fourth candidate is an input error (no truncation).
 * Omitting the whole field keeps legacy parsing and rendering byte-identical.
 */
function parseExperience(value: unknown): TaskPackageExperience {
  const record = requireObject(value, 'experience');
  const experience: TaskPackageExperience = {};

  if (has(record, 'note')) {
    const note = optionalString(record.note, 'experience.note');
    if (note !== undefined) experience.note = note;
  }
  if (has(record, 'candidates')) {
    const candidates = parseExperienceList(record.candidates, 'experience.candidates', EXPERIENCE_CANDIDATE_KEYS);
    if (candidates.length > MAX_EXPERIENCE_CANDIDATES) {
      throw new TaskPackageError(
        `Task package field experience.candidates must contain at most ${MAX_EXPERIENCE_CANDIDATES} entries.`,
      );
    }
    experience.candidates = candidates as TaskPackageExperienceCandidate[];
  }
  if (has(record, 'rejected')) {
    experience.rejected = parseExperienceList(
      record.rejected,
      'experience.rejected',
      EXPERIENCE_DECISION_KEYS,
    ) as TaskPackageExperienceDecision[];
  }
  if (has(record, 'added')) {
    experience.added = parseExperienceList(
      record.added,
      'experience.added',
      EXPERIENCE_DECISION_KEYS,
    ) as TaskPackageExperienceDecision[];
  }
  return experience;
}

function parseCriteria(value: unknown): TaskPackageCriterion[] {
  if (!Array.isArray(value)) {
    throw new TaskPackageError('Task package field criteria must be an array.');
  }
  if (value.length === 0) {
    throw new TaskPackageError('Task package field criteria must not be empty.');
  }
  return value.map((item, index) => {
    if (!isObject(item)) {
      throw new TaskPackageError(`Task package field criteria[${index}] must be an object.`);
    }
    const criterion: TaskPackageCriterion = {
      id: requireNonEmptyString(item.id, `criteria[${index}].id`),
    };
    const statement = optionalString(item.statement, `criteria[${index}].statement`);
    if (statement !== undefined) criterion.statement = statement;
    const evidence = optionalString(item.evidence, `criteria[${index}].evidence`);
    if (evidence !== undefined) criterion.evidence = evidence;
    return criterion;
  });
}

function positiveInteger(value: unknown, field: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
      throw new TaskPackageError(`Task package field ${field} must be a positive integer.`);
    }
    return value;
  }

  /** Parse the routing estimate contract; absent means the legacy 30-minute default. */
  export function parseTaskPackageEstimate(raw: JsonObject): TaskPackageEstimate {
    if (!has(raw, 'estimate')) {
      return {
        minutes: 30,
        extensionMinutes: 15,
        confidence: 'medium',
        basis: 'default estimate',
        source: 'default',
        fallback: [],
        calls: null,
        tokens: null,
      };
    }
    const value = requireObject(raw.estimate, 'estimate');
    const minutes = positiveInteger(value.minutes, 'estimate.minutes');
    const basis = requireNonEmptyString(value.basis, 'estimate.basis');
    const extensionMinutes = has(value, 'extensionMinutes')
      ? positiveInteger(value.extensionMinutes, 'estimate.extensionMinutes')
      : Math.ceil(minutes * 0.5);
    let confidence: 'low' | 'medium' | 'high' = 'medium';
    if (has(value, 'confidence')) {
      if (value.confidence !== 'low' && value.confidence !== 'medium' && value.confidence !== 'high') {
        throw new TaskPackageError('Task package field estimate.confidence must be low, medium or high.');
      }
      confidence = value.confidence;
    }
    let primary: string | undefined;
    if (has(value, 'primary')) primary = requireNonEmptyString(value.primary, 'estimate.primary');
    let agent: string | undefined;
    if (has(value, 'agent')) agent = requireNonEmptyString(value.agent, 'estimate.agent');
    let model: string | undefined;
    if (has(value, 'model')) model = requireNonEmptyString(value.model, 'estimate.model');
    let effort: string | null | undefined;
    if (has(value, 'effort')) {
      if (value.effort === null) effort = null;
      else effort = requireNonEmptyString(value.effort, 'estimate.effort');
    }
    let fallback: string[] = [];
    if (has(value, 'fallback')) {
      fallback = requireStringArray(value.fallback, 'estimate.fallback');
      if (fallback.length === 0) {
        throw new TaskPackageError('Task package field estimate.fallback must contain at least one non-empty alias.');
      }
    }
    let calls: number | null = null;
    if (has(value, 'calls')) {
      if (value.calls === null) calls = null;
      else calls = positiveInteger(value.calls, 'estimate.calls');
    }
    let tokens: number | null = null;
    if (has(value, 'tokens')) {
      if (value.tokens === null) tokens = null;
      else tokens = positiveInteger(value.tokens, 'estimate.tokens');
    }
    return {
      minutes,
      extensionMinutes,
      confidence,
      basis,
      source: 'package',
      ...(primary !== undefined ? { primary } : {}),
      ...(agent !== undefined ? { agent } : {}),
      ...(model !== undefined ? { model } : {}),
      ...(effort !== undefined ? { effort } : {}),
      fallback,
      calls,
      tokens,
    };
  }

/** Parse the terminal delivery contract; undefined preserves absence for legacy packages. */
export function parseTaskPackageDelivery(raw: JsonObject): TaskPackageDelivery | undefined {
  if (!has(raw, 'delivery')) return undefined;
  const value = requireObject(raw.delivery, 'delivery');
  const requireCommit = has(value, 'requireCommit')
    ? requireBoolean(value.requireCommit, 'delivery.requireCommit')
    : false;
  const checkReturn = has(value, 'checkReturn')
    ? requireBoolean(value.checkReturn, 'delivery.checkReturn')
    : false;
  const base = has(value, 'base')
    ? requireNonEmptyString(value.base, 'delivery.base')
    : 'HEAD';
  return { requireCommit, checkReturn, base };
}

function parseDispatchContract(input: unknown): TaskPackageDispatchContract {
  const value = requireObject(input, 'dispatch_contract');
  if (value.schema_version !== 1) {
    throw new TaskPackageError('Task package field dispatch_contract.schema_version must be 1.');
  }
  const planVersion = positiveInteger(value.plan_version, 'dispatch_contract.plan_version');
  const approvalRef = requireNonEmptyString(value.approval_ref, 'dispatch_contract.approval_ref');
  const sealPath = requireNonEmptyString(value.seal_path, 'dispatch_contract.seal_path');
  if (sealPath.includes('\0')) {
    throw new TaskPackageError('Task package field dispatch_contract.seal_path must not contain NUL.');
  }
  const sealSha256 = value.seal_sha256;
  if (typeof sealSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(sealSha256) || sealSha256.length !== 64) {
    throw new TaskPackageError('Task package field dispatch_contract.seal_sha256 must be 64 lowercase hexadecimal characters.');
  }
  const paths = requireStringArray(value.protected_paths, 'dispatch_contract.protected_paths');
  const protectedPaths = paths.map((path, index) => {
    const field = `dispatch_contract.protected_paths[${index}]`;
    const declaration = requireRepoRelativePath(path, field);
    if (!isSupportedPathDeclaration(declaration) || declaration.includes('\0') || /^[A-Za-z]:/u.test(declaration)) {
      throw new TaskPackageError(`Task package field ${field} has an unsupported path declaration: ${path}.`);
    }
    return declaration;
  });
  const probeIds = requireStringArray(value.probe_ids, 'dispatch_contract.probe_ids');
  if (new Set(probeIds).size !== probeIds.length) {
    throw new TaskPackageError('Task package field dispatch_contract.probe_ids must contain unique IDs.');
  }
  return { schemaVersion: 1, planVersion, approvalRef, sealPath, sealSha256, protectedPaths, probeIds };
}

/** Optional `plan_version` read for authoring binding; malformed values stay undefined for legacy behavior. */
function readPlanVersion(raw: JsonObject): number | undefined {
  if (!has(raw, 'plan_version')) return undefined;
  const value = raw.plan_version;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function migrationWarning(legacyField: string, flatField: string): string {  return `Warning: task package uses legacy nested field ${legacyField}; normalized to top-level ${flatField}. Migrate the task package to the flat top-level model (see flow help for fields).`;
}

function conflictWarning(flatField: string, legacyField: string): string {
  return `Warning: task package field conflict: top-level ${flatField} and legacy nested ${legacyField} are both set; top-level wins and ${legacyField} is ignored. Remove the legacy nested field.`;
}

/**
 * Parse one migratable field: read the top level when present; otherwise fall back to legacy nesting with a warning.
 * When both exist the top level wins with a conflict warning; the ignored nested value is not type-checked.
 */
function resolveField<T>(
  raw: JsonObject,
  warnings: string[],
  flatKey: string,
  legacyContainerKey: string,
  legacyKey: string,
  legacyRecord: JsonObject | undefined,
  parse: (value: unknown, field: string) => T,
): T | undefined {
  const legacyField = `${legacyContainerKey}.${legacyKey}`;
  const hasLegacy = legacyRecord !== undefined && has(legacyRecord, legacyKey);

  if (has(raw, flatKey)) {
    const value = parse(raw[flatKey], flatKey);
    if (hasLegacy) warnings.push(conflictWarning(flatKey, legacyField));
    return value;
  }
  if (hasLegacy) {
    const value = parse(legacyRecord[legacyKey], legacyField);
    warnings.push(migrationWarning(legacyField, flatKey));
    return value;
  }
  return undefined;
}

/** Parse JSON and normalize shared fields; `raw` lets callers parse their own extensions. */
export function parseTaskPackageJson(text: string): TaskPackageParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new TaskPackageError(`Failed to parse task package JSON: ${reason}`);
  }
  if (!isObject(raw)) {
    throw new TaskPackageError('Task package must be a JSON object.');
  }

  const warnings: string[] = [];
  const id = requireNonEmptyString(raw.id, 'id');

  // Loose read only: a malformed plan_version is still rejected by `brief` (and by authoring when declared),
  // so legacy packages that never carried the field keep their exact behavior.
  const planVersion = readPlanVersion(raw);
  let authoring: TaskPackageAuthoring | undefined;
  if (has(raw, 'authoring')) {
    try {
      authoring = validateAuthoring(raw.authoring, { id, planVersion });
    } catch (error) {
      if (error instanceof AuthoringError) throw new TaskPackageError(error.message);
      throw error;
    }
  }

  const criteria = parseCriteria(raw.criteria);
  const delivery = parseTaskPackageDelivery(raw);

  const task: TaskPackageCommon = {
    id,
    criteria,
    estimate: parseTaskPackageEstimate(raw),
    // Expose the binding version only with a declaration, so a legacy package's shared parse shape
    // stays exactly as before (C1 compatibility boundary).
    ...(authoring !== undefined && planVersion !== undefined ? { planVersion, authoring } : {}),
    ...(delivery !== undefined ? { delivery } : {}),
  };

  const title = optionalString(raw.title, 'title');
  if (title !== undefined) task.title = title;

  // A malformed legacy container is still a hard error; adoption is decided by the top-level-wins rule.
  const access = has(raw, 'access') ? requireObject(raw.access, 'access') : undefined;
  const review = has(raw, 'review') ? requireObject(raw.review, 'review') : undefined;

  const readOnly = resolveField(
    raw,
    warnings,
    'read_only',
    'access',
    'read_only',
    access,
    requireBoolean,
  );
  if (readOnly !== undefined) task.readOnly = readOnly;

  const allowedPaths = resolveField(
    raw,
    warnings,
    'allowed_paths',
    'access',
    'allowed_paths',
    access,
    requireStringArray,
  );
  if (allowedPaths !== undefined) task.allowedPaths = allowedPaths;

  const forbiddenPaths = resolveField(
    raw,
    warnings,
    'forbidden_paths',
    'access',
    'forbidden_paths',
    access,
    requireStringArray,
  );
  if (forbiddenPaths !== undefined) task.forbiddenPaths = forbiddenPaths;

  const reviewer = resolveField(
    raw,
    warnings,
    'reviewer',
    'review',
    'reviewer',
    review,
    requireNonEmptyString,
  );
  if (reviewer !== undefined) task.reviewer = reviewer;

  const reviewLevel = resolveField(
    raw,
    warnings,
    'review_level',
    'review',
    'level',
    review,
    requireNonEmptyString,
  );
  if (reviewLevel !== undefined) task.reviewLevel = reviewLevel;

  if (has(raw, 'experience')) task.experience = parseExperience(raw.experience);
  if (has(raw, 'doc_impact')) task.docImpact = parseDocImpact(raw.doc_impact);
  if (has(raw, 'dispatch_contract')) task.dispatchContract = parseDispatchContract(raw.dispatch_contract);
  if (has(raw, 'check_contract')) {
    try {
      task.checkContract = parseCheckContract(raw.check_contract, {
        rawCriteria: raw.criteria,
        rawPlanVersion: raw.plan_version,
        hasPlanVersion: has(raw, 'plan_version'),
        reviewer: task.reviewer,
        ...(task.dispatchContract !== undefined
          ? {
              dispatchContract: {
                planVersion: task.dispatchContract.planVersion,
                probeIds: task.dispatchContract.probeIds,
              },
            }
          : {}),
      });
    } catch (error) {
      if (error instanceof CheckContractValidationError) {
        throw new TaskPackageError(error.message);
      }
      throw error;
    }
  }

  return { task, warnings, raw };
}

/**
 * Shared `brief` / `check-return` test for whether a task package declares doc_impact.
 *
 * The parser guarantees a declaration is non-empty; this only checks presence, and both entry points call it
 * so an empty object cannot count as declared in one entry point and undeclared in the other (L-002 / LESSON-GEN-017).
 */
export function hasDocImpactDeclaration(docImpact: TaskPackageDocImpact | undefined): boolean {
  return docImpact !== undefined;
}

/** Minimal shared parse entry for both commands; warning text can be written to stderr line by line. */
export function parseTaskPackageCommon(text: string): {
  task: TaskPackageCommon;
  warnings: string[];
} {
  const { task, warnings } = parseTaskPackageJson(text);
  return { task, warnings };
}

// ---------------------------------------------------------------------------
// PF-TASK-TOOLS-01: role-bound task package contract (`flow task new` / `flow task validate`)
// Pure validation helpers. File IO, git commit resolution and writes live in `src/commands/task.ts`.
// ---------------------------------------------------------------------------

/** Roles accepted by the task-package contract (kept in sync with `brief`'s ROLE_VALUES). */
export const TASK_ROLE_VALUES = ['auditor', 'builder', 'reviewer', 'ops'] as const;
export type TaskRole = (typeof TASK_ROLE_VALUES)[number];

/** Receipt path bound to this task id (same location for every role; role changes only permissions). */
export function taskReceiptPath(id: string): string {
  return `docs/engineering/tasks/交付-${id}.md`;
}

/** Evidence directory prefix owned by this task/role. */
export function taskEvidenceDir(id: string): string {
  return `docs/engineering/evidence/${id}/`;
}

/** Recursive evidence write declaration for this task/role. */
export function taskEvidenceGlob(id: string): string {
  return `docs/engineering/evidence/${id}/**`;
}

/** True for roles whose task package is read-only (may declare only its own receipt and evidence). */
export function isReadOnlyTaskRole(role: TaskRole): boolean {
  return role === 'auditor' || role === 'reviewer';
}

/** One field-level validation finding for `flow task validate` / `flow task new`. */
export interface TaskContractIssue {
  severity: 'error' | 'warning';
  code: string;
  /** Dotted/bracketed field path, e.g. `doc_impact.update[0]` or `allowed_paths[2]`. */
  field: string;
  message: string;
  /** Concrete field-level repair example (or repair method). */
  fix: string;
}

function contractError(code: string, field: string, message: string, fix: string): TaskContractIssue {
  return { severity: 'error', code, field, message, fix };
}

/** Field-level repair example derived from a shared-parser error message. */
export function diagnoseTaskPackageParseError(message: string): { field: string; fix: string } {
  const match = /Task package field ([^\s]+)/.exec(message);
  const field = match?.[1] ?? '(root)';
  return { field, fix: fixForTaskField(field, message) };
}

/** Concrete repair examples for the most common malformed fields. */
export function fixForTaskField(field: string, detail = ''): string {
  if (field === 'acceptance' || field === 'acceptance_criteria') {
    return '"criteria": [{"id": "C1", "statement": "可验证的结果描述", "evidence": "docs/engineering/evidence/<task-id>/positive.md"}]';
  }
  if (field === 'experience' || field.startsWith('experience.')) {
    if (field === 'experience.candidates') {
      return '"experience": {"candidates": [{"id": "LESSON-GEN-000", "hit": "kit/06-通用经验", "rule": "...", "why": "...", "evidence": "..."}]} (object with a candidates array of objects, at most 3)';
    }
    if (field === 'experience.rejected' || field === 'experience.added') {
      return `"experience": {"${field.slice('experience.'.length)}": [{"id": "OP-000", "reason": "..."}]} (object with an array of objects)`;
    }
    return '"experience": {"note": "三源检索结论", "candidates": [{"id": "LESSON-GEN-000", "hit": "kit/06-通用经验", "rule": "...", "why": "...", "evidence": "..."}], "rejected": [], "added": []}';
  }
  if (field === 'doc_impact') {
    return '"doc_impact": {"update": ["docs/DESIGN.md"], "note": "..."} (object with a non-empty update array or note string)';
  }
  if (field === 'doc_impact.update') {
    return '"doc_impact": {"update": ["docs/DESIGN.md"]} (non-empty array of repository-relative file paths)';
  }
  if (field.startsWith('doc_impact.update[')) {
    return '"doc_impact": {"update": ["docs/DESIGN.md"]} (use a concrete repository-relative path, not an absolute path, `..`, or a wildcard)';
  }
  if (field === 'doc_impact.note') {
    return '"doc_impact": {"note": "说明为什么不需要更新文档"} (non-empty string)';
  }
  if (field === 'criteria') {
    return '"criteria": [{"id": "C1", "statement": "...", "evidence": "..."}] (non-empty array)';
  }
  if (field.startsWith('criteria[')) {
    return '"criteria": [{"id": "C1", "statement": "...", "evidence": "..."}]';
  }
  if (field === 'allowed_paths' || field === 'forbidden_paths' || field.startsWith('allowed_paths[') || field.startsWith('forbidden_paths[')) {
    return `"${field.split('[')[0]}": ["src/commands/task.ts", "docs/engineering/tasks/交付-<task-id>.md", "docs/engineering/evidence/<task-id>/**"] (array of non-empty path strings)`;
  }
  if (field === 'id') return '"id": "TASK-01" (non-empty filename-safe string: letters, digits, `_`, `-`)';
  if (field === 'role') return '"role": "builder" (one of auditor, builder, reviewer, ops)';
  if (field === 'objective') return '"objective": "写出一句可验证的目标"';
  if (field === 'title') return '"title": "任务标题"';
  if (field === 'reviewer') return '"reviewer": "Dot"';
  if (field === 'repo.head') return '"repo": {"path": "<repo-dir>", "head": "<git rev-parse --verify HEAD^{commit}>"}';
  if (field === 'delivery.base') return '"delivery": {"base": "<existing commit OID>"}';
  if (field === 'delivery') return '"delivery": {"requireCommit": true, "checkReturn": true, "base": "<existing commit OID>"}';
  if (field === 'read_only') return '"read_only": true';
  if (field === 'authoring' || field.startsWith('authoring.')) {
    return '"authoring": {"seat": "Astra", "output_ref": "<session>/<task-id>/v1", "content_sha256": "<64 lowercase hex>"}';
  }
  if (field === 'estimate' || field.startsWith('estimate.')) {
    return '"estimate": {"minutes": 25, "extensionMinutes": 5, "confidence": "medium", "basis": "单次时间盒"}';
  }
  if (field === 'check_contract' || field.startsWith('check_contract.')) {
    return '"check_contract": {"schema_version": 1, "plan_version": 1, ...} (see docs/engineering/plans/PF-CHECK-01-SCHEMA.md)';
  }
  if (field === 'dispatch_contract' || field.startsWith('dispatch_contract.')) {
    return '"dispatch_contract": {"schema_version": 1, "plan_version": 1, "approval_ref": "...", "seal_path": "...", "seal_sha256": "<64 lowercase hex>", "protected_paths": ["..."], "probe_ids": ["..."]}';
  }
  if (field === '(root)') {
    return 'Provide one JSON object, e.g. {"id": "TASK-01", "role": "builder", "objective": "...", "criteria": [{"id": "C1", "statement": "...", "evidence": "..."}], "allowed_paths": ["docs/engineering/tasks/交付-TASK-01.md", "docs/engineering/evidence/TASK-01/**"]}';
  }
  const suffix = detail === '' ? '' : ` (${detail})`;
  return `Fix field \`${field}\`${suffix} to match the flat task-package model, e.g. see flow help "task package"`;
}

const PLACEHOLDER_TOKEN = /(?:^|[^A-Za-z0-9_])(TBD|TODO)(?:$|[^A-Za-z0-9_])/;
// Commit refs must use the same placeholder policy before static and Git validation.
const COMMIT_PLACEHOLDER_TOKEN = new RegExp(PLACEHOLDER_TOKEN.source, 'i');

function placeholderFix(field: string): string {
  if (field === 'repo.head' || field.endsWith('.head')) {
    return '"repo": {"head": "<run git rev-parse --verify HEAD^{commit}>"} (a real existing commit)';
  }
  if (field === 'delivery.base' || field.endsWith('.base')) {
    return '"delivery": {"base": "<run git rev-parse --verify HEAD^{commit}>"} (a real existing commit)';
  }
  if (field === 'reviewer') return '"reviewer": "Dot" (a concrete reviewer, not TBD/TODO)';
  if (field === 'objective') return '"objective": "写出一句具体、可验证的目标，不要用 TBD/TODO 占位"';
  if (field === 'title') return '"title": "具体任务标题"';
  if (field === 'id') return '"id": "TASK-01" (not TBD/TODO)';
  if (field.startsWith('criteria[')) {
    const rest = field.slice('criteria'.length);
    return `"criteria"${rest}.statement/evidence: 写入可验证的结果和证据路径，不要用 TBD/TODO 占位`;
  }
  if (field.startsWith('allowed_paths[') || field.startsWith('forbidden_paths[')) {
    return `"${field.split('[')[0]}": ["<具体的仓库相对路径>"] (remove TBD/TODO placeholder)`;
  }
  if (field.startsWith('doc_impact')) {
    return '"doc_impact": {"update": ["docs/DESIGN.md"], "note": "具体说明，不要用 TBD/TODO 占位"}';
  }
  return `"${field}": "replace TBD/TODO with concrete, verifiable content"`;
}

/** Recursively reject TBD/TODO placeholder strings anywhere in the declared package. */
function collectPlaceholderIssues(value: unknown, path: string, issues: TaskContractIssue[]): void {
  if (typeof value === 'string') {
    const isCommitField = path === 'repo.head' || path === 'delivery.base';
    const match = (isCommitField ? COMMIT_PLACEHOLDER_TOKEN : PLACEHOLDER_TOKEN).exec(value);
    if (match !== null) {
      const field = path === '' ? '(root)' : path;
      issues.push(
        contractError(
          'PLACEHOLDER_NOT_ALLOWED',
          field,
          `field \`${field}\` contains unresolved placeholder \`${match[1]}\``,
          placeholderFix(field),
        ),
      );
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectPlaceholderIssues(item, `${path}[${index}]`, issues));
    return;
  }
  if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      collectPlaceholderIssues(item, path === '' ? key : `${path}.${key}`, issues);
    }
  }
}

function hasOutsidePathSegment(declaration: string, normalized: string): boolean {
  const unix = declaration.trim().replace(/\\/g, '/');
  return (
    unix === '' ||
    unix.startsWith('/') ||
    /^[A-Za-z]:\//.test(unix) ||
    unix.split('/').includes('..') ||
    normalized === '' ||
    normalized.startsWith('/') ||
    normalized === '..' ||
    normalized.startsWith('../')
  );
}

function concreteSample(declaration: string): string {
  const normalized = normalizePath(declaration);
  const kind = classifyPathDeclaration(normalized);
  if (kind === 'recursive') return `${normalized.slice(0, -3)}/__probe__`;
  if (kind === 'children') return `${normalized.slice(0, -2)}/__probe__`;
  if (kind === 'suffix') return `${normalized.slice(0, -1)}__probe__`;
  return normalized;
}

/** Conservative overlap check between two supported path declarations. */
function declarationsMayOverlap(left: string, right: string): boolean {
  const a = normalizePath(left);
  const b = normalizePath(right);
  const kindA = classifyPathDeclaration(a);
  const kindB = classifyPathDeclaration(b);
  if (kindA === 'unsupported' || kindB === 'unsupported') return false;
  if (kindA === 'exact' && kindB === 'exact') return a === b;
  if (kindA === 'exact') return matchPathDeclaration(b, a);
  if (kindB === 'exact') return matchPathDeclaration(a, b);
  return matchPathDeclaration(b, concreteSample(a)) || matchPathDeclaration(a, concreteSample(b));
}

function isTasksArea(normalized: string): boolean {
  return normalized === 'docs/engineering/tasks' || normalized.startsWith('docs/engineering/tasks/');
}

function isEvidenceArea(normalized: string): boolean {
  return normalized === 'docs/engineering/evidence' || normalized.startsWith('docs/engineering/evidence/');
}

/** Report legacy field names independently of whether the rest of the package parses. */
export function validateTaskPackageLegacyFields(raw: JsonObject): TaskContractIssue[] {
  const issues: TaskContractIssue[] = [];
  // Wrong/legacy acceptance field name: always name it and point at the canonical `criteria`.
  for (const legacy of ['acceptance', 'acceptance_criteria']) {
    if (has(raw, legacy)) {
      issues.push(
        contractError(
          'FIELD_UNSUPPORTED',
          legacy,
          `field \`${legacy}\` is not a supported task-package field; acceptance criteria live in \`criteria\` as a non-empty array of {id, statement, evidence}`,
          fixForTaskField('criteria'),
        ),
      );
    }
  }

  return issues;
}

/**
 * Static role-bound contract validation on a parsed task package snapshot.
 *
 * Covers the frozen PF-TASK-TOOLS-01 negative cases without mutating or widening the write set:
 * - unsupported legacy field names (`acceptance`, `acceptance_criteria`) point at `criteria`;
 * - unresolved `TBD`/`TODO` placeholders name their field;
 * - path declarations must be supported forms and repository-relative;
 * - allowed paths only explicitly declare this task/role's receipt and evidence directory,
 *   never another task/role's receipt/evidence or an area overlapping forbidden_paths;
 * - auditor/reviewer packages are read-only and may only declare their own receipt/evidence;
 * - `doc_impact.update` entries must be concrete files (no wildcards).
 */
export function validateTaskPackageRoleContract(
  raw: JsonObject,
  task: TaskPackageCommon,
  role: TaskRole,
): TaskContractIssue[] {
  const issues = validateTaskPackageLegacyFields(raw);
  const id = task.id;

  // Placeholder scan covers every declared string, including repo.head and delivery.base.
  collectPlaceholderIssues(raw, '', issues);

  const receipt = taskReceiptPath(id);
  const evidenceDir = taskEvidenceDir(id);
  const evidenceGlob = taskEvidenceGlob(id);
  const readOnlyRole = isReadOnlyTaskRole(role);

  const allowed = task.allowedPaths ?? [];
  const forbidden = task.forbiddenPaths ?? [];
  const allowedNormalized: string[] = [];
  const forbiddenNormalized: string[] = [];

  const checkPathList = (
    declarations: readonly string[],
    fieldBase: 'allowed_paths' | 'forbidden_paths',
    normalizedOut: string[],
  ): void => {
    declarations.forEach((declaration, index) => {
      const field = `${fieldBase}[${index}]`;
      const normalized = normalizePath(declaration);
      normalizedOut.push(normalized);
      if (hasOutsidePathSegment(declaration, normalized)) {
        issues.push(
          contractError(
            'PATH_OUTSIDE_REPO',
            field,
            `path declaration \`${declaration}\` must be a repository-relative path without \`..\` segments or absolute prefixes`,
            `"${fieldBase}": ["docs/engineering/tasks/交付-${id}.md", "docs/engineering/evidence/${id}/**"] (use concrete repository-relative paths)`,
          ),
        );
        return;
      }
      const kind = classifyPathDeclaration(declaration);
      if (kind === 'unsupported') {
        issues.push(
          contractError(
            'UNSUPPORTED_PATH_DECLARATION',
            field,
            `unsupported path declaration \`${declaration}\`: middle wildcards such as \`tool*.ts\` or \`src/*.ts\` are never matched; use an exact path, \`<dir>/**\`, \`<dir>/*\` or a trailing \`*\``,
            `"${fieldBase}": ["src/commands/task.ts"] or ["docs/engineering/evidence/${id}/**"] (replace the middle wildcard \`${declaration}\` with a supported form)`,
          ),
        );
        return;
      }
      if (fieldBase !== 'allowed_paths') return;

      // Binding and role rules apply only to allowed_paths (the write set).
      if (normalized === receipt) return;
      if (isTasksArea(normalized)) {
        issues.push(
          contractError(
            'CROSS_ROLE_WRITE_PATH',
            field,
            `allowed path \`${declaration}\` is not this role's receipt bound to task ${id} (\`${receipt}\`); only the explicitly bound receipt and this task's evidence directory may be declared`,
            `"allowed_paths": ["${receipt}", "${evidenceGlob}"]`,
          ),
        );
        return;
      }
      if (normalized.startsWith(evidenceDir)) return;
      if (isEvidenceArea(normalized)) {
        issues.push(
          contractError(
            'CROSS_ROLE_WRITE_PATH',
            field,
            `allowed path \`${declaration}\` is a cross-role/other-task evidence path or broad evidence root; only this task's evidence directory \`${evidenceGlob}\` may be declared`,
            `"allowed_paths": ["${receipt}", "${evidenceGlob}"]`,
          ),
        );
        return;
      }
      if (readOnlyRole) {
        issues.push(
          contractError(
            'ROLE_READ_ONLY_PATH',
            field,
            `role ${role} is read-only and may declare only its own receipt \`${receipt}\` and evidence \`${evidenceGlob}\`; \`${declaration}\` would expand the write set outside the role contract`,
            `"allowed_paths": ["${receipt}", "${evidenceGlob}"] (remove \`${declaration}\`; auditor/reviewer source trees stay read-only)`,
          ),
        );
      }
    });
  };

  checkPathList(allowed, 'allowed_paths', allowedNormalized);
  checkPathList(forbidden, 'forbidden_paths', forbiddenNormalized);

  // Receipt/evidence binding must be explicit in allowed_paths.
  if (!allowedNormalized.includes(receipt)) {
    issues.push(
      contractError(
        'RECEIPT_BINDING_MISSING',
        'allowed_paths',
        `this role's receipt \`${receipt}\` is not explicitly declared in allowed_paths`,
        `"allowed_paths": [${readOnlyRole ? '' : '"<task-specific path>", '}"${receipt}", "${evidenceGlob}"]`,
      ),
    );
  }
  if (!allowedNormalized.some((path) => path.startsWith(evidenceDir))) {
    issues.push(
      contractError(
        'EVIDENCE_BINDING_MISSING',
        'allowed_paths',
        `this task's evidence directory \`docs/engineering/evidence/${id}/\` (\`${evidenceGlob}\`) is not explicitly declared in allowed_paths`,
        `"allowed_paths": [${readOnlyRole ? '' : '"<task-specific path>", '}"${receipt}", "${evidenceGlob}"]`,
      ),
    );
  }

  if (readOnlyRole && task.readOnly !== true) {
    issues.push(
      contractError(
        'ROLE_READ_ONLY_REQUIRED',
        'read_only',
        `role ${role} requires top-level \`read_only: true\``,
        '"read_only": true',
      ),
    );
  }

  // Refuse declarations that overlap forbidden_paths (no write-set expansion or ambiguous scope).
  allowed.forEach((allowedDecl, allowedIndex) => {
    for (const forbiddenDecl of forbidden) {
      if (!declarationsMayOverlap(allowedDecl, forbiddenDecl)) continue;
      issues.push(
        contractError(
          'WRITE_SET_EXPANSION',
          `allowed_paths[${allowedIndex}]`,
          `allowed declaration \`${allowedDecl}\` overlaps forbidden declaration \`${forbiddenDecl}\`; validation refuses to expand or leave ambiguous the write set`,
          `narrow allowed_paths[${allowedIndex}] to a concrete path that does not match \`${forbiddenDecl}\`, or remove the conflicting declaration`,
        ),
      );
      break;
    }
  });

  // doc_impact.update must name concrete files; wildcards never match DOC-01 exactly.
  (task.docImpact?.update ?? []).forEach((updatePath, index) => {
    const kind = classifyPathDeclaration(updatePath);
    if (kind !== 'exact') {
      issues.push(
        contractError(
          'UNSUPPORTED_PATH_DECLARATION',
          `doc_impact.update[${index}]`,
          `doc_impact.update entry \`${updatePath}\` must be a concrete repository-relative file path (no wildcard)`,
          `"doc_impact": {"update": ["docs/DESIGN.md"]} (replace \`${updatePath}\` with the exact file)`,
        ),
      );
    }
  });

  return issues;
}

/** Build the default forbidden-path baseline for a generated minimal role package. */
export function defaultForbiddenPathsForRole(id: string, role: TaskRole): string[] {
  const common = [
    '.flow.json',
    'gate.json',
    'package.json',
    'package-lock.json',
    'models.json',
    'models.example.json',
    'docs/kit/**',
    'docs/engineering/plans/**',
    `docs/engineering/tasks/${id}.task.json`,
    'docs/engineering/evidence/agent-runs.jsonl',
    'docs/engineering/evidence/quota.jsonl',
  ];
  if (isReadOnlyTaskRole(role)) {
    common.push('src/**', 'tests/**', 'plugin/**', 'scripts/**');
  }
  return common;
}
