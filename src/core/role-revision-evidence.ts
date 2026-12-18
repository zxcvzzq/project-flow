import { createHash } from 'node:crypto';

const TASK = 'PF-C3-HANDOFF-DRY-01';
const oidPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const hashPattern = /^[a-f0-9]{64}$/;
const labelPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

type RecordValue = Record<string, unknown>;
type Binding = { taskId: string; packageBlob: string; inputSha256: string };
type Identity = { role: 'builder' | 'auditor'; actor: string; sessionRef: string; routeRef: string };
type Artifact = { oid: string; receiptBlob: string };
type Refusal = 'shape' | 'contract' | 'roles' | 'session' | 'version' | 'audit-binding' |
  'findings' | 'lineage' | 'duplicate';

export type SyntheticRoleRevisionResult =
  | { eligible: true; kind: 'synthetic-evidence-shape-only'; handoffKey: string; closedFindings: readonly string[] }
  | { eligible: false; kind: 'synthetic-evidence-shape-only'; reason: Refusal };

function object(v: unknown): RecordValue | undefined {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? v as RecordValue : undefined;
}
function word(v: unknown, pattern = labelPattern): v is string {
  return typeof v === 'string' && pattern.test(v);
}
function contract(v: unknown): Binding | undefined {
  const r = object(v);
  if (!r || r.taskId !== TASK || !word(r.packageBlob, oidPattern) || !word(r.inputSha256, hashPattern)) return;
  return { taskId: r.taskId, packageBlob: r.packageBlob, inputSha256: r.inputSha256 };
}
function sameContract(a: Binding, b: Binding | undefined): boolean {
  return !!b && a.taskId === b.taskId && a.packageBlob === b.packageBlob && a.inputSha256 === b.inputSha256;
}
function identity(v: unknown): Identity | undefined {
  const r = object(v);
  if (!r || (r.role !== 'builder' && r.role !== 'auditor') ||
      !word(r.actor) || !word(r.sessionRef) || !word(r.routeRef, hashPattern)) return;
  return { role: r.role, actor: r.actor, sessionRef: r.sessionRef, routeRef:r.routeRef };
}
function sameIdentity(a: Identity, b: Identity): boolean {
  return a.role === b.role && a.actor === b.actor && a.sessionRef === b.sessionRef && a.routeRef === b.routeRef;
}
function artifact(v: unknown): Artifact | undefined {
  const r = object(v);
  if (!r || !word(r.oid, oidPattern) || !word(r.receiptBlob, oidPattern) ||
      r.oid.length !== r.receiptBlob.length) return;
  return { oid:r.oid, receiptBlob:r.receiptBlob };
}
function sameArtifact(a: Artifact, b: Artifact | undefined): boolean {
  return !!b && a.oid === b.oid && a.receiptBlob === b.receiptBlob;
}
function names(v: unknown, max: number, pattern = labelPattern): string[] | undefined {
  if (!Array.isArray(v) || v.length > max || !v.every(x => word(x, pattern))) return;
  // Array.every skips a sparse array's missing members. Require its dense form.
  const values = [...v] as unknown[];
  if (!values.every(x => word(x, pattern))) return;
  return values as string[];
}
function decline(reason: Refusal): SyntheticRoleRevisionResult {
  return { eligible:false, kind:'synthetic-evidence-shape-only', reason };
}
function unique(refs: readonly string[]): boolean {
  return new Set(refs).size === refs.length;
}

/**
 * Check synthetic witness linkage only. Does not verify Git objects, routes,
 * session ownership, independence, proof provenance, checkout lineage, or a
 * real Gate. No adapter, external I/O, receipts, deployment or state writes.
 * Observed keys are an explicit supplied snapshot, not authoritative dedup.
 */
export function validateSyntheticRoleRevision(
  frozen: unknown,
  packet: unknown,
  observedKeys: unknown,
): SyntheticRoleRevisionResult {
  const expected = contract(frozen);
  const root = object(packet);
  if (!expected || !root || root.mode !== 'synthetic-handoff-only') return decline('contract');
  if (!sameContract(expected, contract(root.contract))) return decline('contract');
  const history = names(observedKeys, 128, hashPattern);
  if (!history) return decline('shape');
  if (!unique(history)) return decline('duplicate');
  const first = object(root.first);
  const returned = object(root.returned);
  const revised = object(root.revised);
  const checked = object(root.checked);
  if (!first || !returned || !revised || !checked ||
      first.kind !== 'initial-delivery' || returned.kind !== 'independent-return' ||
      revised.kind !== 'revised-delivery' || checked.kind !== 'independent-recheck') return decline('shape');
  const stages = [first, returned, revised, checked];
  if (!stages.every(r => sameContract(expected, contract(r.contract)))) return decline('contract');
  const events = stages.map(r => r.eventSha256);
  if (!events.every(e => word(e, hashPattern))) return decline('shape');
  if (!unique(events as string[])) return decline('duplicate');
  const builder1 = identity(first.by);
  const reviewer1 = identity(returned.by);
  const builder2 = identity(revised.by);
  const reviewer2 = identity(checked.by);
  if (!builder1 || !reviewer1 || !builder2 || !reviewer2 ||
      builder1.role !== 'builder' || builder2.role !== 'builder' ||
      reviewer1.role !== 'auditor' || reviewer2.role !== 'auditor' ||
      builder1.actor === reviewer1.actor || builder1.sessionRef === reviewer1.sessionRef) return decline('roles');
  // Fixture labels can be equal by chance; only the proposed within-role chain
  // is compared here, and no route alias or alternate role is substituted.
  if (!sameIdentity(builder1, builder2) || !sameIdentity(reviewer1, reviewer2)) return decline('session');
  const d1 = artifact(first.delivery);
  const d2 = artifact(revised.delivery);
  const a1 = artifact(returned.audit);
  const a2 = artifact(checked.audit);
  if (!d1 || !d2 || !a1 || !a2) return decline('version');
  if (![d2,a1,a2].every(a => a.oid.length === d1.oid.length) || d1.oid.length !== expected.packageBlob.length) return decline('version');
  if (!unique([d1.oid,d2.oid,a1.oid,a2.oid]) ||
      !unique([d1.receiptBlob,d2.receiptBlob,a1.receiptBlob,a2.receiptBlob])) return decline('duplicate');
  if (!sameArtifact(d1, artifact(returned.target)) ||
      !sameArtifact(d1, artifact(revised.previous)) ||
      !sameArtifact(a1, artifact(revised.returnAudit)) ||
      !sameArtifact(d2, artifact(checked.target)) ||
      !sameArtifact(a1, artifact(checked.previousAudit))) return decline('audit-binding');
  if (returned.decision !== 'changes-requested' || checked.decision !== 'checked') return decline('audit-binding');
  const lineage = object(revised.lineage);
  if (!lineage || lineage.ancestorOid !== d1.oid || lineage.resultOid !== d2.oid ||
      !word(lineage.evidenceSha256, hashPattern) || events.includes(lineage.evidenceSha256)) return decline('lineage');
  const required = names(returned.findings, 64);
  const addressed = names(revised.addressed, 64);
  const closed = names(checked.rerunPassed, 64);
  if (!required || !addressed || !closed || required.length === 0 ||
      checked.impactRerunPassed !== true || required.length !== addressed.length ||
      required.length !== closed.length) return decline('findings');
  if (![required,addressed,closed].every(unique)) return decline('duplicate');
  if (!required.every(f => addressed.includes(f) && closed.includes(f))) return decline('findings');

  // Keep candidate-level identity stable across re-labelled audit evidence.
  const handoffKey = createHash('sha256').update(JSON.stringify([
    'pf-c3-synthetic-handoff.v1', expected.taskId, expected.packageBlob, expected.inputSha256,
    d1.oid, d1.receiptBlob, d2.oid, d2.receiptBlob,
  ])).digest('hex');
  if (history.includes(handoffKey)) return decline('duplicate');
  return { eligible:true, kind:'synthetic-evidence-shape-only', handoffKey, closedFindings: Object.freeze([...closed].sort()) };
}
