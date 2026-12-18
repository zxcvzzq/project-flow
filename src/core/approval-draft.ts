import { createHash } from 'node:crypto';

export interface ApprovalDraftInput {
  targetHead: string;
  batch: string;
  scope: readonly string[];
  environmentTarget: string;
  budgetMinutes: number;
}

export interface ApprovalDraft {
  kind: 'project-flow-approval-draft';
  draftVersion: 1;
  status: 'UNSIGNED';
  authorization: 'NONE';
  reviewInput: ApprovalDraftInput;
  reviewInputSha256: string;
}

export class ApprovalDraftError extends Error {}

function identifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value) ||
      /^(?:tbd|todo|unknown)$/i.test(value)) {
    throw new ApprovalDraftError(`${field} requires a concrete identifier.`);
  }
  return value;
}

function normalizedInput(raw: Record<string, unknown>): ApprovalDraftInput {
  const targetHead = raw.targetHead;
  if (typeof targetHead !== 'string' || !/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(targetHead)) {
    throw new ApprovalDraftError('targetHead requires the complete commit OID.');
  }
  const batch = identifier(raw.batch, 'batch');
  const environmentTarget = identifier(raw.environmentTarget, 'environment');
  if (!Array.isArray(raw.scope) || raw.scope.length === 0) {
    throw new ApprovalDraftError('At least one scope identifier is required.');
  }
  const scope = raw.scope.map((item) => identifier(item, 'scope')).sort();
  if (new Set(scope).size !== scope.length) {
    throw new ApprovalDraftError('Duplicate scope identifiers are not allowed.');
  }
  const budgetMinutes = raw.budgetMinutes;
  if (typeof budgetMinutes !== 'number' || !Number.isSafeInteger(budgetMinutes) || budgetMinutes < 1) {
    throw new ApprovalDraftError('budget-minutes must be a positive whole number.');
  }
  return { targetHead, batch, scope, environmentTarget, budgetMinutes };
}

export function createApprovalDraft(input: ApprovalDraftInput): ApprovalDraft {
  const reviewInput = normalizedInput({ ...input });
  return {
    kind: 'project-flow-approval-draft',
    draftVersion: 1,
    status: 'UNSIGNED',
    authorization: 'NONE',
    reviewInput,
    reviewInputSha256: createHash('sha256').update(JSON.stringify(reviewInput), 'utf8').digest('hex'),
  };
}

function exactRecord(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every((key) => Object.hasOwn(value, key))) {
    throw new ApprovalDraftError('Unrecognized draft document fields.');
  }
  return value as Record<string, unknown>;
}

export function readApprovalDraft(text: string): ApprovalDraft {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ApprovalDraftError('Draft is not valid JSON.');
  }
  const record = exactRecord(raw, ['kind', 'draftVersion', 'status', 'authorization', 'reviewInput', 'reviewInputSha256']);
  if (record.kind !== 'project-flow-approval-draft' || record.draftVersion !== 1 ||
      record.status !== 'UNSIGNED' || record.authorization !== 'NONE') {
    throw new ApprovalDraftError('Only UNSIGNED, non-authorizing draft documents are supported.');
  }
  const payload = exactRecord(record.reviewInput, ['targetHead', 'batch', 'scope', 'environmentTarget', 'budgetMinutes']);
  const draft = createApprovalDraft(normalizedInput(payload));
  if (record.reviewInputSha256 !== draft.reviewInputSha256) {
    throw new ApprovalDraftError('Draft review input does not match its digest. Create a new draft for review.');
  }
  return draft;
}

export function approvalDraftStatus(draft: ApprovalDraft, currentHead: string, expectedBatch: string) {
  const batch = identifier(expectedBatch, 'batch');
  const reasons: Array<'HEAD_CHANGED' | 'BATCH_CHANGED'> = [];
  if (currentHead !== draft.reviewInput.targetHead) reasons.push('HEAD_CHANGED');
  if (batch !== draft.reviewInput.batch) reasons.push('BATCH_CHANGED');
  return {
    draft,
    currentHead,
    expectedBatch: batch,
    state: reasons.length === 0 ? 'CURRENT' : 'STALE',
    reasons,
    // Review is tied to the new exact commit and batch; this is never permission to run.
    reviewTarget: { targetHead: currentHead, batch },
  };
}
