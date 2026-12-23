/**
 * PF-PLANNER-INTAKE-01: read-only deterministic projection of one explicit planner intake snapshot.
 *
 * Pure module: no fs, no process, no network, no clock and no model. The caller reads the snapshot
 * (see src/commands/planner-intake.ts); this file only validates its shape and compares declared facts.
 * Nothing here verifies an owner signature, an approval or a budget: the approval reference is a
 * caller-supplied string and the output flags say so explicitly.
 */

export const PLANNER_INTAKE_SCHEMA_VERSION = 1 as const;
export const PLANNER_INTAKE_AUTHORITY = 'advisory-reference-only' as const;
export const PLANNER_INTAKE_MAX_ITEMS = 1024;

export class PlannerIntakeError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'PlannerIntakeError';
    this.code = code;
  }
}

export interface PlannerRequirement {
  id: string;
  text: string;
  sourceRef: string;
}

export interface PlannerApproval {
  reference: string;
  approvedPlanSha256: string;
}

export interface PlannerPlan {
  id: string;
  sha256: string;
}

export interface PlannerBatchItem {
  id: string;
  requirementId: string;
  planSha256: string;
}

export interface PlannerForkItem {
  id: string;
  parentPlanSha256: string;
  sha256: string;
}

export interface PlannerIntakeSnapshot {
  schemaVersion: 1;
  requirements: PlannerRequirement[];
  approval: PlannerApproval;
  plan: PlannerPlan;
  batch: PlannerBatchItem[];
  forks: PlannerForkItem[];
}

export interface PlannerIntakeReason {
  code: string;
  subject: string;
  detail: string;
}

export interface PlannerBatchCheck {
  id: string;
  requirementId: string;
  planSha256: string;
  ok: boolean;
  reasons: PlannerIntakeReason[];
}

export interface PlannerForkCheck {
  id: string;
  parentPlanSha256: string;
  sha256: string;
  ok: boolean;
  reasons: PlannerIntakeReason[];
}

export interface PlannerIntakeReport {
  schemaVersion: 1;
  state: 'ready' | 'blocked';
  reasons: PlannerIntakeReason[];
  authority: typeof PLANNER_INTAKE_AUTHORITY;
  ownerConfirmationVerified: false;
  budgetAuthorized: false;
  mainPlanPreserved: true;
  approvalReference: string;
  approvalReferenceSource: 'caller-snapshot';
  plan: PlannerPlan;
  requirements: PlannerRequirement[];
  batchChecks: PlannerBatchCheck[];
  forkChecks: PlannerForkCheck[];
}

const invalid = (message: string): never => {
  throw new PlannerIntakeError('invalid_snapshot', message);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const record = (value: unknown, field: string): Record<string, unknown> =>
  isRecord(value) ? value : invalid(field + ' must be an object');

const text = (value: unknown, field: string): string =>
  typeof value === 'string' ? value : invalid(field + ' must be a string');

const hex = (value: unknown, field: string): string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
    ? value
    : invalid(field + ' must be 64 lowercase hexadecimal characters');

const list = (value: unknown, field: string): unknown[] => {
  if (!Array.isArray(value)) return invalid(field + ' must be an array');
  if (value.length > PLANNER_INTAKE_MAX_ITEMS) {
    return invalid(field + ' must contain at most ' + PLANNER_INTAKE_MAX_ITEMS + ' items');
  }
  return value;
};

/**
 * Validate the explicit schemaVersion=1 contract. Missing fields, wrong types, a bad top level,
 * a wrong schemaVersion and malformed digests throw PlannerIntakeError('invalid_snapshot').
 * Missing list entries and empty strings are NOT rejected here: they are semantic blocked reasons.
 */
export function parsePlannerIntakeSnapshot(value: unknown): PlannerIntakeSnapshot {
  const v = record(value, 'snapshot');
  if (v.schemaVersion !== 1) invalid('snapshot.schemaVersion must be 1');

  const requirements = list(v.requirements, 'snapshot.requirements').map((item, index): PlannerRequirement => {
    const field = 'snapshot.requirements[' + index + ']';
    const row = record(item, field);
    return {
      id: text(row.id, field + '.id'),
      text: text(row.text, field + '.text'),
      sourceRef: text(row.sourceRef, field + '.sourceRef'),
    };
  });

  const approvalRow = record(v.approval, 'snapshot.approval');
  const approval: PlannerApproval = {
    reference: text(approvalRow.reference, 'snapshot.approval.reference'),
    approvedPlanSha256: hex(approvalRow.approvedPlanSha256, 'snapshot.approval.approvedPlanSha256'),
  };

  const planRow = record(v.plan, 'snapshot.plan');
  const plan: PlannerPlan = {
    id: text(planRow.id, 'snapshot.plan.id'),
    sha256: hex(planRow.sha256, 'snapshot.plan.sha256'),
  };

  const batch = list(v.batch, 'snapshot.batch').map((item, index): PlannerBatchItem => {
    const field = 'snapshot.batch[' + index + ']';
    const row = record(item, field);
    return {
      id: text(row.id, field + '.id'),
      requirementId: text(row.requirementId, field + '.requirementId'),
      planSha256: hex(row.planSha256, field + '.planSha256'),
    };
  });

  const forks = list(v.forks, 'snapshot.forks').map((item, index): PlannerForkItem => {
    const field = 'snapshot.forks[' + index + ']';
    const row = record(item, field);
    return {
      id: text(row.id, field + '.id'),
      parentPlanSha256: hex(row.parentPlanSha256, field + '.parentPlanSha256'),
      sha256: hex(row.sha256, field + '.sha256'),
    };
  });

  return { schemaVersion: 1, requirements, approval, plan, batch, forks };
}

const blank = (value: string): boolean => value.trim().length === 0;

function duplicates(ids: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of ids) {
    if (blank(id)) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/**
 * Deterministic read-only projection. Same snapshot object in => identical report bytes out;
 * input order is preserved and reasons are emitted in a fixed scan order.
 */
export function projectPlannerIntake(snapshot: PlannerIntakeSnapshot): PlannerIntakeReport {
  const reasons: PlannerIntakeReason[] = [];
  const note = (code: string, subject: string, detail: string): void => {
    reasons.push({ code, subject, detail });
  };

  if (snapshot.requirements.length === 0) {
    note('requirements-empty', 'requirements', 'at least one requirement is required for ready');
  }
  snapshot.requirements.forEach((requirement, index) => {
    const subject = 'requirement:' + (blank(requirement.id) ? '#' + (index + 1) : requirement.id);
    if (blank(requirement.id)) note('requirement-id-empty', subject, 'requirements[' + index + '].id is empty');
    if (blank(requirement.text)) note('requirement-text-empty', subject, 'requirements[' + index + '].text is empty');
    if (blank(requirement.sourceRef)) note('requirement-source-ref-empty', subject, 'requirements[' + index + '].sourceRef is empty');
  });
  const requirementCounts = duplicates(snapshot.requirements.map(requirement => requirement.id));
  for (const [id, count] of requirementCounts) {
    if (count > 1) {
      note('duplicate-requirement-id', 'requirement:' + id, 'requirement id appears ' + count + ' times');
    }
  }

  if (blank(snapshot.approval.reference)) {
    note('approval-reference-missing', 'approval', 'approval.reference is empty; it is only a caller-supplied reference, not verified confirmation');
  }
  if (snapshot.approval.approvedPlanSha256 !== snapshot.plan.sha256) {
    note('approval-plan-mismatch', 'approval', 'approval.approvedPlanSha256 does not equal plan.sha256');
  }

  if (blank(snapshot.plan.id)) note('plan-id-empty', 'plan', 'plan.id is empty');

  const requirementIds = new Set(
    snapshot.requirements.filter(requirement => !blank(requirement.id)).map(requirement => requirement.id),
  );
  if (snapshot.batch.length === 0) {
    note('batch-empty', 'batch', 'batch must contain at least one item for ready');
  }
  const batchIdCounts = duplicates(snapshot.batch.map(item => item.id));
  const batchChecks: PlannerBatchCheck[] = snapshot.batch.map((item, index) => {
    const subject = 'batch:' + (blank(item.id) ? '#' + (index + 1) : item.id);
    const itemReasons: PlannerIntakeReason[] = [];
    const fail = (code: string, detail: string): void => {
      itemReasons.push({ code, subject, detail });
    };
    if (blank(item.id)) fail('batch-id-empty', 'batch[' + index + '].id is empty');
    if (blank(item.requirementId)) {
      fail('batch-unknown-requirement', 'batch[' + index + '].requirementId is empty and names no requirement');
    } else if (!requirementIds.has(item.requirementId)) {
      fail('batch-unknown-requirement', 'batch[' + index + '].requirementId does not name a requirement');
    }
    if (item.planSha256 !== snapshot.plan.sha256) {
      fail('batch-plan-mismatch', 'batch[' + index + '].planSha256 does not equal plan.sha256');
    }
    if (!blank(item.id) && (batchIdCounts.get(item.id) ?? 0) > 1) {
      fail('duplicate-batch-id', 'batch id ' + item.id + ' appears ' + (batchIdCounts.get(item.id) ?? 0) + ' times');
    }
    reasons.push(...itemReasons);
    return { ...item, ok: itemReasons.length === 0, reasons: itemReasons };
  });

  const forkIdCounts = duplicates(snapshot.forks.map(item => item.id));
  const forkChecks: PlannerForkCheck[] = snapshot.forks.map((item, index) => {
    const subject = 'fork:' + (blank(item.id) ? '#' + (index + 1) : item.id);
    const itemReasons: PlannerIntakeReason[] = [];
    const fail = (code: string, detail: string): void => {
      itemReasons.push({ code, subject, detail });
    };
    if (blank(item.id)) fail('fork-id-empty', 'forks[' + index + '].id is empty');
    if (item.parentPlanSha256 !== snapshot.plan.sha256) {
      fail('fork-parent-mismatch', 'forks[' + index + '].parentPlanSha256 does not equal plan.sha256');
    }
    if (!blank(item.id) && (forkIdCounts.get(item.id) ?? 0) > 1) {
      fail('duplicate-fork-id', 'fork id ' + item.id + ' appears ' + (forkIdCounts.get(item.id) ?? 0) + ' times');
    }
    reasons.push(...itemReasons);
    return { ...item, ok: itemReasons.length === 0, reasons: itemReasons };
  });

  return {
    schemaVersion: PLANNER_INTAKE_SCHEMA_VERSION,
    state: reasons.length === 0 ? 'ready' : 'blocked',
    reasons,
    authority: PLANNER_INTAKE_AUTHORITY,
    ownerConfirmationVerified: false,
    budgetAuthorized: false,
    mainPlanPreserved: true,
    approvalReference: snapshot.approval.reference,
    approvalReferenceSource: 'caller-snapshot',
    plan: { id: snapshot.plan.id, sha256: snapshot.plan.sha256 },
    requirements: snapshot.requirements.map(requirement => ({ ...requirement })),
    batchChecks,
    forkChecks,
  };
}
