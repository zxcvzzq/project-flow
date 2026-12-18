/**
 * Pure `check_contract` schema validation and CR-14 / CR-15 formal verification rules.
 *
 * No filesystem, git or process access here; IO lives in the command layer.
 * Legacy task packages without `check_contract` never enter these rules.
 */

import { makeFinding } from './findings.ts';
import type { Finding } from './findings.ts';
import type {
  CheckResultOutcome,
  CheckResultRow,
  CommandFact,
  FormalCheckResultsParseOutput,
} from './receipt.ts';

export type CheckCriticality = 'critical' | 'standard';
export type CheckEvidenceMode = 'automated' | 'manual' | 'document';

export interface CheckCounterexample {
  caseId: string;
  stimulus: string;
  rejectIf: string;
  probeId?: string;
}

export interface CheckContractItem {
  checkId: string;
  criterionId: string;
  criticality: CheckCriticality;
  expected: string;
  evidenceMode: CheckEvidenceMode;
  counterexample: CheckCounterexample;
  owner: string;
  reviewer: string;
}

export interface CheckContract {
  schemaVersion: 1;
  planVersion: number;
  objectVersion: 'facts.head';
  /** Require a receipt-sealed external execution and its exact captured output line. */
  reviewReplay?: 'required';
  checks: CheckContractItem[];
}

export class CheckContractValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CheckContractValidationError';
  }
}

const UPPER_ID_PATTERN = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$/;
const CRITERION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

const CHECK_CONTRACT_KEYS = new Set(['schemaVersion', 'planVersion', 'objectVersion', 'reviewReplay', 'checks']);
const CHECK_ITEM_KEYS = new Set([
  'checkId',
  'criterionId',
  'criticality',
  'expected',
  'evidenceMode',
  'counterexample',
  'owner',
  'reviewer',
]);
const COUNTEREXAMPLE_KEYS = new Set(['caseId', 'stimulus', 'rejectIf', 'probeId']);

type JsonObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rejectUnknownKeys(record: JsonObject, allowed: ReadonlySet<string>, prefix: string): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      throw new CheckContractValidationError(`Task package field ${prefix}.${key} is unknown.`);
    }
  }
}

function requireStrictObject(value: unknown, field: string): JsonObject {
  if (!isPlainObject(value)) {
    throw new CheckContractValidationError(`Task package field ${field} must be an object.`);
  }
  return value;
}

function requireExactNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new CheckContractValidationError(`Task package field ${field} must be a string.`);
  }
  if (value.trim() === '') {
    throw new CheckContractValidationError(`Task package field ${field} must be a non-empty string.`);
  }
  if (value !== value.trim()) {
    throw new CheckContractValidationError(`Task package field ${field} must not have leading or trailing whitespace.`);
  }
  return value;
}

function requireNonBlankString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new CheckContractValidationError(`Task package field ${field} must be a string.`);
  }
  if (value.trim() === '') {
    throw new CheckContractValidationError(`Task package field ${field} must be a non-empty string.`);
  }
  return value.trim();
}

function requirePositiveSafeInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new CheckContractValidationError(`Task package field ${field} must be a positive safe integer.`);
  }
  return value;
}

export interface ParseCheckContractContext {
  rawCriteria: unknown;
  rawPlanVersion?: unknown;
  hasPlanVersion: boolean;
  reviewer?: string;
  dispatchContract?: {
    planVersion: number;
    probeIds: readonly string[];
  };
}

/**
 * Validate `check_contract` and the formal `criteria` invariants when `check_contract` is present.
 * Throws `CheckContractValidationError` naming the offending field and/or ID (mapped to exit 2).
 */
export function parseCheckContract(input: unknown, context: ParseCheckContractContext): CheckContract {
  const contractObj = requireStrictObject(input, 'check_contract');
  rejectUnknownKeys(contractObj, CHECK_CONTRACT_KEYS, 'check_contract');

  if (contractObj.schemaVersion !== 1) {
    throw new CheckContractValidationError('Task package field check_contract.schemaVersion must be 1.');
  }

  const planVersion = requirePositiveSafeInt(contractObj.planVersion, 'check_contract.planVersion');
  if (context.hasPlanVersion) {
    const topPlanVersion = requirePositiveSafeInt(context.rawPlanVersion, 'plan_version');
    if (topPlanVersion !== planVersion) {
      throw new CheckContractValidationError(
        `Task package field check_contract.planVersion (${planVersion}) must equal plan_version (${topPlanVersion}).`,
      );
    }
  }
  if (context.dispatchContract !== undefined && context.dispatchContract.planVersion !== planVersion) {
    throw new CheckContractValidationError(
      `Task package field check_contract.planVersion (${planVersion}) must equal dispatch_contract.plan_version (${context.dispatchContract.planVersion}).`,
    );
  }

  if (contractObj.objectVersion !== 'facts.head') {
    throw new CheckContractValidationError('Task package field check_contract.objectVersion must be "facts.head".');
  }

  if (Object.hasOwn(contractObj, 'reviewReplay') && contractObj.reviewReplay !== 'required') {
    throw new CheckContractValidationError('Task package field check_contract.reviewReplay must be "required" when present.');
  }

  // Validate formal criteria invariants strictly on raw values (no silent trimming or case folding).
  if (!Array.isArray(context.rawCriteria) || context.rawCriteria.length === 0) {
    throw new CheckContractValidationError('Task package field criteria must be a non-empty array.');
  }
  const criterionIds = new Set<string>();
  context.rawCriteria.forEach((rawCriterion, index) => {
    const critObj = requireStrictObject(rawCriterion, `criteria[${index}]`);
    const critId = requireExactNonEmptyString(critObj.id, `criteria[${index}].id`);
    if (!CRITERION_ID_PATTERN.test(critId)) {
      throw new CheckContractValidationError(
        `Task package field criteria[${index}].id "${critId}" must match ${CRITERION_ID_PATTERN.source}.`,
      );
    }
    if (criterionIds.has(critId)) {
      throw new CheckContractValidationError(`Task package field criteria[${index}].id duplicates criterion id "${critId}".`);
    }
    criterionIds.add(critId);
    requireNonBlankString(critObj.statement, `criteria[${index}].statement`);
  });

  if (context.reviewer === undefined || context.reviewer.trim() === '') {
    throw new CheckContractValidationError('Task package field reviewer is required when check_contract is present.');
  }
  const topReviewer = context.reviewer;

  if (!Array.isArray(contractObj.checks) || contractObj.checks.length === 0) {
    throw new CheckContractValidationError('Task package field check_contract.checks must be a non-empty array.');
  }

  const seenCheckIds = new Set<string>();
  const coveredCriteria = new Set<string>();
  const checks: CheckContractItem[] = [];

  contractObj.checks.forEach((rawCheck, index) => {
    const prefix = `check_contract.checks[${index}]`;
    const item = requireStrictObject(rawCheck, prefix);
    rejectUnknownKeys(item, CHECK_ITEM_KEYS, prefix);

    const checkId = requireExactNonEmptyString(item.checkId, `${prefix}.checkId`);
    if (!UPPER_ID_PATTERN.test(checkId)) {
      throw new CheckContractValidationError(
        `Task package field ${prefix}.checkId "${checkId}" must match ${UPPER_ID_PATTERN.source}.`,
      );
    }
    if (seenCheckIds.has(checkId)) {
      throw new CheckContractValidationError(`Task package field ${prefix}.checkId duplicates checkId "${checkId}".`);
    }
    seenCheckIds.add(checkId);

    const criterionId = requireExactNonEmptyString(item.criterionId, `${prefix}.criterionId`);
    if (!criterionIds.has(criterionId)) {
      throw new CheckContractValidationError(
        `Task package field ${prefix}.criterionId "${criterionId}" references unknown criterion id "${criterionId}".`,
      );
    }
    coveredCriteria.add(criterionId);

    if (item.criticality !== 'critical' && item.criticality !== 'standard') {
      throw new CheckContractValidationError(
        `Task package field ${prefix}.criticality must be "critical" or "standard".`,
      );
    }
    const criticality: CheckCriticality = item.criticality;

    const expected = requireNonBlankString(item.expected, `${prefix}.expected`);

    if (item.evidenceMode !== 'automated' && item.evidenceMode !== 'manual' && item.evidenceMode !== 'document') {
      throw new CheckContractValidationError(
        `Task package field ${prefix}.evidenceMode must be "automated", "manual" or "document".`,
      );
    }
    const evidenceMode: CheckEvidenceMode = item.evidenceMode;

    const cePrefix = `${prefix}.counterexample`;
    const ceObj = requireStrictObject(item.counterexample, cePrefix);
    rejectUnknownKeys(ceObj, COUNTEREXAMPLE_KEYS, cePrefix);

    const caseId = requireExactNonEmptyString(ceObj.caseId, `${cePrefix}.caseId`);
    if (!UPPER_ID_PATTERN.test(caseId)) {
      throw new CheckContractValidationError(
        `Task package field ${cePrefix}.caseId "${caseId}" must match ${UPPER_ID_PATTERN.source}.`,
      );
    }
    if (caseId === 'CONTROL') {
      throw new CheckContractValidationError(
        `Task package field ${cePrefix}.caseId cannot be "CONTROL" (reserved for positive control).`,
      );
    }

    const stimulus = requireNonBlankString(ceObj.stimulus, `${cePrefix}.stimulus`);
    const rejectIf = requireNonBlankString(ceObj.rejectIf, `${cePrefix}.rejectIf`);

    let probeId: string | undefined;
    if (Object.hasOwn(ceObj, 'probeId')) {
      probeId = requireExactNonEmptyString(ceObj.probeId, `${cePrefix}.probeId`);
      if (context.dispatchContract !== undefined && !context.dispatchContract.probeIds.includes(probeId)) {
        throw new CheckContractValidationError(
          `Task package field ${cePrefix}.probeId "${probeId}" is not in dispatch_contract.probe_ids.`,
        );
      }
    } else if (context.dispatchContract !== undefined && criticality === 'critical' && evidenceMode === 'automated') {
      throw new CheckContractValidationError(
        `Task package field ${cePrefix}.probeId is required for critical automated check "${checkId}" when dispatch_contract is present.`,
      );
    }

    const owner = requireExactNonEmptyString(item.owner, `${prefix}.owner`);
    const reviewer = requireExactNonEmptyString(item.reviewer, `${prefix}.reviewer`);
    if (owner.toLowerCase() === reviewer.toLowerCase()) {
      throw new CheckContractValidationError(
        `Task package field ${prefix}.owner and ${prefix}.reviewer must differ (got "${owner}").`,
      );
    }
    if (reviewer !== topReviewer) {
      throw new CheckContractValidationError(
        `Task package field ${prefix}.reviewer "${reviewer}" must equal top-level reviewer "${topReviewer}".`,
      );
    }

    checks.push({
      checkId,
      criterionId,
      criticality,
      expected,
      evidenceMode,
      counterexample: {
        caseId,
        stimulus,
        rejectIf,
        ...(probeId !== undefined ? { probeId } : {}),
      },
      owner,
      reviewer,
    });
  });

  for (const critId of criterionIds) {
    if (!coveredCriteria.has(critId)) {
      throw new CheckContractValidationError(
        `Task package field check_contract.checks does not cover criterion "${critId}".`,
      );
    }
  }

  return {
    schemaVersion: 1,
    planVersion,
    objectVersion: 'facts.head',
    ...(contractObj.reviewReplay === 'required' ? { reviewReplay: 'required' as const } : {}),
    checks,
  };
}

export function contractFinding(
  rule: string,
  message: string,
  hint: string,
  path: string,
  line?: number,
): Finding {
  return makeFinding(rule, 'error', message, hint, { path, ...(line !== undefined ? { line } : {}) });
}

// ---------------------------------------------------------------------------
// CR-14: `## 检查结果` mapping and version binding (pure).
// ---------------------------------------------------------------------------

export interface EvaluateCheckResultsArgs {
  contract: CheckContract;
  taskId: string;
  dispatchSealSha256?: string;
  factsHeadFullOid: string;
  receiptPath: string;
  parsed: FormalCheckResultsParseOutput;
}

export interface EvaluateCheckResultsOutput {
  findings: Finding[];
  rootValid: boolean;
  rowByCheckId: Map<string, CheckResultRow>;
  invalidCheckIds: Set<string>;
  reasonCodesByCheckId: Map<string, string[]>;
}

function addReason(map: Map<string, string[]>, checkId: string, code: string): void {
  const list = map.get(checkId);
  if (list === undefined) map.set(checkId, [code]);
  else if (!list.includes(code)) list.push(code);
}

/**
 * CR-14: verify `## 检查结果` structure, root bindings (taskId/planVersion/objectVersion/sealSha256)
 * and exact ID-based mapping for every check in `check_contract.checks`. Never pairs by array index.
 */
export function evaluateCheckResults(args: EvaluateCheckResultsArgs): EvaluateCheckResultsOutput {
  const findings: Finding[] = [];
  const invalidCheckIds = new Set<string>();
  const reasonCodesByCheckId = new Map<string, string[]>();
  const rowByCheckId = new Map<string, CheckResultRow>();
  const contractById = new Map(args.contract.checks.map((check) => [check.checkId, check]));
  const { parsed } = args;

  for (const issue of parsed.issues) {
    findings.push(contractFinding('CR-14', issue.message, issue.hint, args.receiptPath, issue.line));
    if (issue.checkId !== undefined && contractById.has(issue.checkId)) {
      invalidCheckIds.add(issue.checkId);
      addReason(reasonCodesByCheckId, issue.checkId, 'RESULT_ROW_INVALID');
    }
  }

  if (!parsed.rootValid || parsed.root === undefined) {
    return { findings, rootValid: false, rowByCheckId, invalidCheckIds, reasonCodesByCheckId };
  }

  const root = parsed.root;
  const line = parsed.blockLine;
  let rootValid = true;

  if (root.taskId !== args.taskId) {
    rootValid = false;
    findings.push(
      contractFinding(
        'CR-14',
        `## 检查结果 taskId "${root.taskId}" does not match task package id "${args.taskId}"`,
        'Ensure the receipt ## 检查结果 belongs to this task package.',
        args.receiptPath,
        line,
      ),
    );
  }

  if (root.planVersion !== args.contract.planVersion) {
    rootValid = false;
    findings.push(
      contractFinding(
        'CR-14',
        `## 检查结果 planVersion ${root.planVersion} does not match check_contract.planVersion ${args.contract.planVersion}`,
        'Update ## 检查结果 against the approved planVersion (replaying an older planVersion is rejected).',
        args.receiptPath,
        line,
      ),
    );
  }

  if (root.objectVersion !== args.factsHeadFullOid) {
    rootValid = false;
    findings.push(
      contractFinding(
        'CR-14',
        `## 检查结果 objectVersion "${root.objectVersion}" does not match facts.head "${args.factsHeadFullOid}"`,
        'Set ## 检查结果 objectVersion to the exact full lowercase commit OID of facts.head (replaying another object is rejected).',
        args.receiptPath,
        line,
      ),
    );
  }

  if (args.dispatchSealSha256 !== undefined) {
    if (root.sealSha256 === undefined) {
      rootValid = false;
      findings.push(
        contractFinding(
          'CR-14',
          '## 检查结果 is missing sealSha256 required by dispatch_contract',
          'Set sealSha256 in ## 检查结果 to match dispatch_contract.seal_sha256.',
          args.receiptPath,
          line,
        ),
      );
    } else if (root.sealSha256 !== args.dispatchSealSha256) {
      rootValid = false;
      findings.push(
        contractFinding(
          'CR-14',
          `## 检查结果 sealSha256 "${root.sealSha256}" does not match dispatch_contract.seal_sha256 "${args.dispatchSealSha256}"`,
          'Update ## 检查结果 against the current approved dispatch seal (replaying an old seal is rejected).',
          args.receiptPath,
          line,
        ),
      );
    }
  } else if (root.sealSha256 !== undefined) {
    rootValid = false;
    findings.push(
      contractFinding(
        'CR-14',
        `## 检查结果 declares sealSha256 "${root.sealSha256}" but the task package has no dispatch_contract`,
        'Omit sealSha256 in ## 检查结果 when the task package does not use dispatch_contract.',
        args.receiptPath,
        line,
      ),
    );
  }

  if (!rootValid) {
    return { findings, rootValid: false, rowByCheckId, invalidCheckIds, reasonCodesByCheckId };
  }

  const countByCheckId = new Map<string, number>();
  const rowsByCheckId = new Map<string, CheckResultRow[]>();
  const unknownIds: string[] = [];

  for (const entry of root.results) {
    const id = entry.rawCheckId;
    if (id === undefined) continue;
    countByCheckId.set(id, (countByCheckId.get(id) ?? 0) + 1);
    if (!contractById.has(id)) {
      unknownIds.push(id);
      continue;
    }
    if (entry.row !== undefined) {
      const list = rowsByCheckId.get(id);
      if (list === undefined) rowsByCheckId.set(id, [entry.row]);
      else list.push(entry.row);
    }
  }

  for (const unknownId of unknownIds) {
    findings.push(
      contractFinding(
        'CR-14',
        `## 检查结果 contains unknown checkId "${unknownId}"`,
        'Remove unknown checkIds or align with the approved check_contract.checks.',
        args.receiptPath,
        line,
      ),
    );
  }

  for (const check of args.contract.checks) {
    const count = countByCheckId.get(check.checkId) ?? 0;
    if (count === 0) {
      invalidCheckIds.add(check.checkId);
      addReason(reasonCodesByCheckId, check.checkId, 'RESULT_MISSING');
      findings.push(
        contractFinding(
          'CR-14',
          `## 检查结果 is missing result for checkId "${check.checkId}" (${check.criterionId})`,
          `Add one result entry for checkId "${check.checkId}" in ## 检查结果.`,
          args.receiptPath,
          line,
        ),
      );
      continue;
    }
    if (count > 1) {
      invalidCheckIds.add(check.checkId);
      addReason(reasonCodesByCheckId, check.checkId, 'RESULT_DUPLICATE');
      findings.push(
        contractFinding(
          'CR-14',
          `## 检查结果 contains duplicate result for checkId "${check.checkId}" (${count} entries)`,
          `Keep exactly one result entry for checkId "${check.checkId}".`,
          args.receiptPath,
          line,
        ),
      );
      continue;
    }
    const validRows = rowsByCheckId.get(check.checkId);
    if (validRows === undefined || validRows.length !== 1) continue;
    const row = validRows[0]!;
    if (row.criterionId !== check.criterionId) {
      invalidCheckIds.add(check.checkId);
      addReason(reasonCodesByCheckId, check.checkId, 'WRONG_CRITERION');
      findings.push(
        contractFinding(
          'CR-14',
          `## 检查结果 checkId "${row.checkId}" declares criterionId "${row.criterionId}", expected "${check.criterionId}"`,
          `Set criterionId to "${check.criterionId}" for checkId "${row.checkId}".`,
          args.receiptPath,
          line,
        ),
      );
      continue;
    }
    if (!invalidCheckIds.has(check.checkId)) {
      rowByCheckId.set(check.checkId, row);
    }
  }

  return { findings, rootValid: true, rowByCheckId, invalidCheckIds, reasonCodesByCheckId };
}

// ---------------------------------------------------------------------------
// CR-15: per-check execution and committed in-repo evidence verification (pure).
// ---------------------------------------------------------------------------

export interface EvidenceBlobSnapshot {
  path: string;
  inFactsEvidence: boolean;
  declaredBlob?: string;
  fact05Failed: boolean;
  gitState: 'ok' | 'missing' | 'symlink' | 'not-regular-file' | 'unreadable';
  actualBlob?: string;
  content?: string;
}

export interface AutomatedObservation {
  checkId: string;
  caseId: string;
  command: string;
  selector: string;
  state: string;
  expectedExit: number;
  actualExit: number;
  observed: string;
  probeId?: string;
}

export interface EvaluateCheckEvidenceArgs {
  contract: CheckContract;
  receiptPath: string;
  objectVersion: string;
  expectedOidLength: number;
  rowByCheckId: ReadonlyMap<string, CheckResultRow>;
  invalidCheckIds: ReadonlySet<string>;
  evidenceSnapshots: ReadonlyMap<string, EvidenceBlobSnapshot>;
  factsCommands: readonly CommandFact[];
  resultLine?: number;
}

export interface CheckEvidenceVerdict {
  outcome: CheckResultOutcome;
  reasonCodes: string[];
  evidenceBlob?: string;
}

export interface EvaluateCheckEvidenceOutput {
  findings: Finding[];
  verdicts: Map<string, CheckEvidenceVerdict>;
}

export function isCanonicalRepoRelativeFilePath(value: string): boolean {
  if (value === '' || value.includes('\0') || value.includes('\\')) return false;
  if (value.startsWith('/') || /^[A-Za-z]:/.test(value)) return false;
  if (value.endsWith('/') || value.includes('//')) return false;
  const parts = value.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) return false;
  return true;
}

const GENERIC_OBSERVED_VALUES = new Set(['ok', 'pass', 'passed', 'todo', 'tbd', 'n/a', 'na', 'none', '无']);

type ParsedAutomatedEvidenceFile =
  | {
      ok: true;
      byCheckId: Map<string, AutomatedObservation[]>;
    }
  | {
      ok: false;
      reason: string;
      code: string;
    };

function parseAutomatedObservationsFile(text: string): ParsedAutomatedEvidenceFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'evidence file is not valid JSON', code: 'EVIDENCE_INVALID_JSON' };
  }
  if (!isPlainObject(raw)) {
    return { ok: false, reason: 'evidence file must be a JSON object', code: 'EVIDENCE_BAD_SHAPE' };
  }
  if (raw.schemaVersion !== 1) {
    return { ok: false, reason: 'evidence schemaVersion must be 1', code: 'EVIDENCE_BAD_SCHEMA' };
  }
  if (!Array.isArray(raw.observations)) {
    return { ok: false, reason: 'evidence observations must be an array', code: 'EVIDENCE_BAD_SHAPE' };
  }

  const byCheckId = new Map<string, AutomatedObservation[]>();
  const seenKeys = new Set<string>();

  for (let index = 0; index < raw.observations.length; index += 1) {
    const entry = raw.observations[index];
    if (!isPlainObject(entry)) {
      return { ok: false, reason: `observations[${index}] must be an object`, code: 'EVIDENCE_BAD_OBSERVATION' };
    }
    const checkId = typeof entry.checkId === 'string' && entry.checkId.trim() !== '' && entry.checkId === entry.checkId.trim()
      ? entry.checkId
      : undefined;
    const caseId = typeof entry.caseId === 'string' && entry.caseId.trim() !== '' && entry.caseId === entry.caseId.trim()
      ? entry.caseId
      : undefined;
    const command = typeof entry.command === 'string' && entry.command.trim() !== '' ? entry.command.trim() : undefined;
    const selector = typeof entry.selector === 'string' && entry.selector.trim() !== '' ? entry.selector.trim() : undefined;
    const state = typeof entry.state === 'string' && entry.state.trim() !== '' ? entry.state.trim() : undefined;
    const expectedExit =
      typeof entry.expectedExit === 'number' && Number.isInteger(entry.expectedExit) && entry.expectedExit >= 0 && entry.expectedExit <= 255
        ? entry.expectedExit
        : undefined;
    const actualExit =
      typeof entry.actualExit === 'number' && Number.isInteger(entry.actualExit) && entry.actualExit >= 0 && entry.actualExit <= 255
        ? entry.actualExit
        : undefined;
    const observed = typeof entry.observed === 'string' && entry.observed.trim() !== '' ? entry.observed.trim() : undefined;

    if (
      checkId === undefined ||
      caseId === undefined ||
      command === undefined ||
      selector === undefined ||
      state === undefined ||
      expectedExit === undefined ||
      actualExit === undefined ||
      observed === undefined
    ) {
      return {
        ok: false,
        reason: `observations[${index}] is missing or has invalid required fields (checkId/caseId/command/selector/state/expectedExit/actualExit/observed)`,
        code: 'EVIDENCE_BAD_OBSERVATION',
      };
    }

    if (GENERIC_OBSERVED_VALUES.has(observed.toLowerCase())) {
      return {
        ok: false,
        reason: `observations[${index}] (${checkId}/${caseId}) has placeholder observed text "${observed}"`,
        code: 'EVIDENCE_PLACEHOLDER_OBSERVED',
      };
    }

    let probeId: string | undefined;
    if (Object.hasOwn(entry, 'probeId') && entry.probeId !== undefined) {
      if (typeof entry.probeId !== 'string' || entry.probeId.trim() === '' || entry.probeId !== entry.probeId.trim()) {
        return {
          ok: false,
          reason: `observations[${index}] (${checkId}/${caseId}) probeId must be a non-empty string`,
          code: 'EVIDENCE_BAD_OBSERVATION',
        };
      }
      probeId = entry.probeId;
    }

    const dupKey = `${checkId}\0${caseId}`;
    if (seenKeys.has(dupKey)) {
      return {
        ok: false,
        reason: `duplicate observation for (${checkId}, ${caseId})`,
        code: 'EVIDENCE_DUPLICATE_OBSERVATION',
      };
    }
    seenKeys.add(dupKey);

    const obs: AutomatedObservation = {
      checkId,
      caseId,
      command,
      selector,
      state,
      expectedExit,
      actualExit,
      observed,
      ...(probeId !== undefined ? { probeId } : {}),
    };
    const bucket = byCheckId.get(checkId);
    if (bucket === undefined) byCheckId.set(checkId, [obs]);
    else bucket.push(obs);
  }

  return { ok: true, byCheckId };
}

function commandContradictsFacts(obs: AutomatedObservation, factsCommands: readonly CommandFact[]): CommandFact | undefined {
  const obsCmd = obs.command.trim();
  return factsCommands.find(
    (fact) =>
      fact.command.trim() === obsCmd &&
      fact.exitCode !== undefined &&
      fact.exitCode !== obs.actualExit,
  );
}

/**
 * CR-15: verify per-check execution state, committed regular file & blob integrity at `objectVersion`,
 * automated CONTROL + critical counterexample observations, and non-contradiction with `facts.commands`.
 */
export function evaluateCheckEvidence(args: EvaluateCheckEvidenceArgs): EvaluateCheckEvidenceOutput {
  const findings: Finding[] = [];
  const verdicts = new Map<string, CheckEvidenceVerdict>();
  const parsedAutoCache = new Map<string, ParsedAutomatedEvidenceFile>();

  const failCheck = (
    checkId: string,
    outcome: CheckResultOutcome,
    code: string,
    message: string,
    hint: string,
  ): void => {
    findings.push(contractFinding('CR-15', message, hint, args.receiptPath, args.resultLine));
    verdicts.set(checkId, { outcome, reasonCodes: [code] });
  };

  for (const check of args.contract.checks) {
    if (args.invalidCheckIds.has(check.checkId)) {
      verdicts.set(check.checkId, { outcome: 'unverified', reasonCodes: ['CR14_MAPPING_ERROR'] });
      continue;
    }
    const row = args.rowByCheckId.get(check.checkId);
    if (row === undefined) {
      verdicts.set(check.checkId, { outcome: 'unverified', reasonCodes: ['CR14_MAPPING_ERROR'] });
      continue;
    }

    if (row.state === 'planned' || row.state === 'skipped' || row.state === 'pending_review') {
      failCheck(
        check.checkId,
        'unverified',
        `STATE_${row.state.toUpperCase()}`,
        `check "${check.checkId}" is ${row.state} (unverified): ${row.reason ?? 'no reason'}`,
        'Execute and verify the check before final check-return.',
      );
      continue;
    }

    if (row.state === 'executed' && row.outcome === 'fail') {
      failCheck(
        check.checkId,
        'fail',
        'CHECK_EXECUTED_FAIL',
        `check "${check.checkId}" executed with outcome=fail`,
        'Fix the failing check and re-verify before closing.',
      );
      continue;
    }

    const evidencePath = row.evidencePath ?? '';
    if (!isCanonicalRepoRelativeFilePath(evidencePath)) {
      failCheck(
        check.checkId,
        'unverified',
        'INVALID_EVIDENCE_PATH',
        `check "${check.checkId}" evidencePath "${evidencePath}" must be a canonical repo-relative file path`,
        'Use a normalized repo-relative POSIX file path without .. or absolute prefixes.',
      );
      continue;
    }

    const snap = args.evidenceSnapshots.get(evidencePath);
    if (snap === undefined || !snap.inFactsEvidence) {
      failCheck(
        check.checkId,
        'unverified',
        'EVIDENCE_NOT_IN_FACTS',
        `check "${check.checkId}" evidencePath "${evidencePath}" is not declared in ## 交付事实 evidence[]`,
        'Add the evidence path and its committed blob hash to ## 交付事实 evidence[].',
      );
      continue;
    }
    if (snap.declaredBlob === undefined || snap.declaredBlob.length !== args.expectedOidLength) {
      failCheck(
        check.checkId,
        'unverified',
        'EVIDENCE_BLOB_MISSING',
        `check "${check.checkId}" evidencePath "${evidencePath}" must declare a full ${args.expectedOidLength}-character blob hash in ## 交付事实`,
        'Set evidence[].blob to git rev-parse <objectVersion>:<path>.',
      );
      continue;
    }
    if (snap.fact05Failed) {
      // FACT-05 already emitted the authoritative error for this path (B08); keep the item unverified without duplicate CR-15 error.
      verdicts.set(check.checkId, {
        outcome: 'unverified',
        reasonCodes: ['FACT_05_EVIDENCE_MISMATCH'],
        ...(snap.actualBlob !== undefined ? { evidenceBlob: snap.actualBlob } : {}),
      });
      continue;
    }
    if (snap.gitState === 'symlink') {
      failCheck(
        check.checkId,
        'unverified',
        'EVIDENCE_SYMLINK',
        `check "${check.checkId}" evidencePath "${evidencePath}" at ${args.objectVersion} is a symlink`,
        'Commit a regular file for the evidence path instead of a symlink.',
      );
      continue;
    }
    if (snap.gitState !== 'ok' || snap.actualBlob === undefined || snap.content === undefined) {
      failCheck(
        check.checkId,
        'unverified',
        'EVIDENCE_NOT_COMMITTED',
        `check "${check.checkId}" evidencePath "${evidencePath}" could not be read as a regular file at ${args.objectVersion} (${snap.gitState})`,
        'Commit the regular evidence file in the delivery commit (facts.head).',
      );
      continue;
    }
    if (snap.actualBlob !== snap.declaredBlob) {
      failCheck(
        check.checkId,
        'unverified',
        'EVIDENCE_BLOB_MISMATCH',
        `check "${check.checkId}" evidencePath "${evidencePath}" blob ${snap.actualBlob} at ${args.objectVersion} differs from declared blob ${snap.declaredBlob}`,
        'Bind the exact blob hash at facts.head.',
      );
      continue;
    }

    if (check.evidenceMode === 'manual' || check.evidenceMode === 'document') {
      if (snap.content.trim() === '') {
        failCheck(
          check.checkId,
          'unverified',
          'EVIDENCE_EMPTY',
          `check "${check.checkId}" evidence file "${evidencePath}" is empty`,
          'Provide substantive committed evidence content.',
        );
        continue;
      }
      verdicts.set(check.checkId, {
        outcome: 'pass',
        reasonCodes: [],
        evidenceBlob: snap.actualBlob,
      });
      continue;
    }

    // Automated evidence mode
    let parsedAuto = parsedAutoCache.get(evidencePath);
    if (parsedAuto === undefined) {
      parsedAuto = parseAutomatedObservationsFile(snap.content);
      parsedAutoCache.set(evidencePath, parsedAuto);
    }
    if (!parsedAuto.ok) {
      failCheck(
        check.checkId,
        'unverified',
        parsedAuto.code,
        `check "${check.checkId}" automated evidence "${evidencePath}" is invalid: ${parsedAuto.reason}`,
        'Write {"schemaVersion":1,"observations":[...]} with all required per-check observation fields.',
      );
      continue;
    }

    const obsList = parsedAuto.byCheckId.get(check.checkId) ?? [];
    if (obsList.length === 0) {
      failCheck(
        check.checkId,
        'unverified',
        'MISSING_CHECK_OBSERVATION',
        `check "${check.checkId}" has no observation entry in "${evidencePath}"`,
        `Add per-check observations (checkId="${check.checkId}") to ${evidencePath}; observations for other checks cannot stand in.`,
      );
      continue;
    }

    const itemReasons: string[] = [];
    let itemOutcome: CheckResultOutcome = 'pass';

    const controlObs = obsList.find((obs) => obs.caseId === 'CONTROL');
    if (controlObs === undefined) {
      itemOutcome = 'unverified';
      itemReasons.push('MISSING_CONTROL_OBSERVATION');
      findings.push(
        contractFinding(
          'CR-15',
          `check "${check.checkId}" is missing positive control observation (caseId="CONTROL") in "${evidencePath}"`,
          'Record a CONTROL observation with state=executed and actualExit=0.',
          args.receiptPath,
          args.resultLine,
        ),
      );
    } else if (controlObs.state !== 'executed') {
      itemOutcome = 'unverified';
      itemReasons.push('CONTROL_NOT_EXECUTED');
      findings.push(
        contractFinding(
          'CR-15',
          `check "${check.checkId}" CONTROL observation has state="${controlObs.state}" (expected "executed")`,
          'Execute the positive control check and record state=executed.',
          args.receiptPath,
          args.resultLine,
        ),
      );
    } else {
      if (controlObs.expectedExit !== 0 || controlObs.actualExit !== 0) {
        itemOutcome = 'fail';
        itemReasons.push('CONTROL_NONZERO_EXIT');
        findings.push(
          contractFinding(
            'CR-15',
            `check "${check.checkId}" CONTROL observation exited ${controlObs.actualExit} (expected 0)`,
            'Fix the check so the positive control runs cleanly with exit 0.',
            args.receiptPath,
            args.resultLine,
          ),
        );
      }
      const conflictCmd = commandContradictsFacts(controlObs, args.factsCommands);
      if (conflictCmd !== undefined) {
        itemOutcome = 'fail';
        itemReasons.push('COMMAND_EXIT_CONTRADICTION');
        findings.push(
          contractFinding(
            'CR-15',
            `check "${check.checkId}" CONTROL command "${controlObs.command}" reports exit ${controlObs.actualExit}, contradicting ## 交付事实 commands[] exit ${conflictCmd.exitCode}`,
            'Ensure per-check command exit codes match ## 交付事实 commands[].',
            args.receiptPath,
            args.resultLine,
          ),
        );
      }
    }

    if (check.criticality === 'critical') {
      const ceCaseId = check.counterexample.caseId;
      const ceObs = obsList.find((obs) => obs.caseId === ceCaseId);
      if (ceObs === undefined) {
        if (itemOutcome === 'pass') itemOutcome = 'unverified';
        itemReasons.push('MISSING_COUNTEREXAMPLE_OBSERVATION');
        findings.push(
          contractFinding(
            'CR-15',
            `critical check "${check.checkId}" is missing contract counterexample observation (caseId="${ceCaseId}") in "${evidencePath}"`,
            `Run and record the contract counterexample "${ceCaseId}" for check "${check.checkId}".`,
            args.receiptPath,
            args.resultLine,
          ),
        );
      } else if (ceObs.state !== 'executed') {
        if (itemOutcome === 'pass') itemOutcome = 'unverified';
        itemReasons.push('COUNTEREXAMPLE_NOT_EXECUTED');
        findings.push(
          contractFinding(
            'CR-15',
            `critical check "${check.checkId}" counterexample "${ceCaseId}" has state="${ceObs.state}" (expected "executed")`,
            'Execute the counterexample probe and record state=executed.',
            args.receiptPath,
            args.resultLine,
          ),
        );
      } else {
        if (ceObs.actualExit !== ceObs.expectedExit) {
          itemOutcome = 'fail';
          itemReasons.push('COUNTEREXAMPLE_UNEXPECTED_EXIT');
          findings.push(
            contractFinding(
              'CR-15',
              `critical check "${check.checkId}" counterexample "${ceCaseId}" exited ${ceObs.actualExit}, expected ${ceObs.expectedExit}`,
              'Ensure the negative probe reproduces the expected rejection exit code.',
              args.receiptPath,
              args.resultLine,
            ),
          );
        }
        if (
          check.counterexample.probeId !== undefined &&
          ceObs.probeId !== undefined &&
          ceObs.probeId !== check.counterexample.probeId
        ) {
          itemOutcome = 'fail';
          itemReasons.push('PROBE_ID_MISMATCH');
          findings.push(
            contractFinding(
              'CR-15',
              `critical check "${check.checkId}" counterexample "${ceCaseId}" probeId "${ceObs.probeId}" does not match contract probeId "${check.counterexample.probeId}"`,
              'Bind the observation to the contract probeId.',
              args.receiptPath,
              args.resultLine,
            ),
          );
        }
        const conflictCmd = commandContradictsFacts(ceObs, args.factsCommands);
        if (conflictCmd !== undefined) {
          itemOutcome = 'fail';
          itemReasons.push('COMMAND_EXIT_CONTRADICTION');
          findings.push(
            contractFinding(
              'CR-15',
              `check "${check.checkId}" counterexample command "${ceObs.command}" reports exit ${ceObs.actualExit}, contradicting ## 交付事实 commands[] exit ${conflictCmd.exitCode}`,
              'Ensure per-check command exit codes match ## 交付事实 commands[].',
              args.receiptPath,
              args.resultLine,
            ),
          );
        }
      }
    }

    verdicts.set(check.checkId, {
      outcome: itemOutcome,
      reasonCodes: itemReasons,
      evidenceBlob: snap.actualBlob,
    });
  }

  return { findings, verdicts };
}
