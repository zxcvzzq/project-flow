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

import { isSupportedPathDeclaration, normalizePath } from './glob.ts';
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
