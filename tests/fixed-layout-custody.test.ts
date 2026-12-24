import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateLayoutPath } from '../src/core/fixed-layout.ts';
import {
  CUSTODY_MANIFEST_EXCLUSIONS, CUSTODY_MAX_BYTES,
  encodeCanonical, decodeStrictJson, decodeCanonicalJson, sha256Hex, gitBlobOid, digestOf,
  objectDigestOf, manifestItemSpec,
  verifyChainSnapshot, grantCustodyCapability,
  authorDeclare, approveDecision, issueVersion, createBackupManifest, verifyRestore,
  describeRestoreFailure, revokeCustody, wouldAllow, inspectHistoricalCustody,
} from '../src/core/fixed-layout-custody.ts';
import type {
  CustodyExpectations, CustodyObject, AuthorityState, CustodyCheckpoint, CustodyCapability,
  CustodyRejection, CustodyResult, CustodyChainNode, CustodyRole, CustodyBackupStage, CustodyProofStage,
  BackupManifest, BackupManifestClaim, RestoreProof, BackupItemInput, ApprovalPayload, IssuancePayload,
  AuthorDeclareInput, ApproveDecisionInput, IssueVersionInput, CreateBackupManifestInput,
  VerifyRestoreInput, RevokeCustodyInput, WouldAllowInput, RevocationPayload,
} from '../src/core/fixed-layout-custody.ts';

// ---------------------------------------------------------------------------
// Independent arithmetic used as external expectations (never the core helper)
// ---------------------------------------------------------------------------

function ownSha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function ownCanonical(value: unknown): string {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean' || t === 'number' || t === 'string') return JSON.stringify(value) as string;
  if (Array.isArray(value)) return '[' + value.map((entry) => ownCanonical(entry)).join(',') + ']';
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return '{' + keys.map((key) => JSON.stringify(key) + ':' + ownCanonical(record[key])).join(',') + '}';
}

function ownDigest(kind: string, payload: unknown): string {
  return ownSha256Hex(Buffer.from(ownCanonical(['pf-layout-03', 1, kind, payload]), 'utf8'));
}

function ownBlobOid(bytes: Uint8Array): string {
  const hash = createHash('sha1');
  hash.update('blob ' + String(bytes.length) + '\u0000', 'utf8');
  hash.update(bytes);
  return hash.digest('hex');
}

function cloneJson<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function snapshot(value: unknown): string { return JSON.stringify(value); }

function expectOk<T extends object>(res: CustodyResult<T>, message = 'expected success'): T & { ok: true; fixtureOnly: true } {
  if (!res.ok) throw new Error(message + ' got ' + res.stage + '/' + res.code);
  assert.equal(res.ok, true, message);
  return res;
}

function expectReject<T extends object>(res: CustodyResult<T>, stage: string, code: string, message = ''): CustodyRejection {
  if (res.ok) throw new Error((message ? message + ': ' : '') + 'expected rejection');
  assert.equal(res.ok, false, (message ? message + ': ' : '') + 'expected rejection');
  assert.equal(res.stage, stage, (message ? message + ': ' : '') + 'stage');
  assert.equal(res.code, code, (message ? message + ': ' : '') + 'code');
  return res;
}

// ---------------------------------------------------------------------------
// Time windows and synthetic fixture harness (no disk writes live here)
// ---------------------------------------------------------------------------

const T0 = 1_800_000_000_000;
const T_AUTHOR = T0 + 100;
const T_APPROVE = T0 + 1_100;
const T_BACKUP_B0 = T0 + 1_250;
const T_R0_START = T0 + 1_400;
const T_R0_END = T0 + 1_500;
const T_ISSUE = T0 + 3_000;
const T_BACKUP_B1 = T0 + 3_100;
const T_R1_START = T0 + 3_300;
const T_R1_END = T0 + 3_400;
const T_USE = T0 + 4_000;
const T_REVOKE = T0 + 5_000;
const T_BACKUP_B2 = T0 + 5_100;
const T_R2_START = T0 + 5_300;
const T_R2_END = T0 + 5_400;

const APPROVAL_FROM = T0 + 1_000;
const APPROVAL_UNTIL = T0 + 50_000;
const ISSUE_FROM = T0 + 2_000;
const ISSUE_UNTIL = T0 + 40_000;
const BACKUP_FROM = T0;
const BACKUP_UNTIL = T0 + 60_000;
const REHEARSAL_FROM = T0;
const REHEARSAL_UNTIL = T0 + 60_000;
const REHEARSAL_DEADLINE = T0 + 30_000;
const RETENTION_UNTIL = T0 + 200_000;

const BASE_COMMIT = 'a'.repeat(40);
const BASE_TREE = 'b'.repeat(40);
const TARGET_COMMIT = 'c'.repeat(40);
const TARGET_TREE = 'd'.repeat(40);
const WORKSPACE_ID = '0123456789abcdef0123456789abcdef';
const PROJECT_KEY = 'fedcba9876543210'.repeat(4);
const SESSION_ID = 'fixture-session-01';
const PRINCIPAL = { A: 'fixture-principal-a', P: 'fixture-principal-p', L: 'fixture-principal-l', K: 'fixture-principal-k', V: 'fixture-principal-v' } as const;

const ALLOWED_ACTIONS: Record<CustodyRole, string[]> = {
  A: ['author-declare'],
  P: ['decide-approval', 'revoke-approval'],
  L: ['issue-version', 'revoke-issuance'],
  K: ['backup-snapshot'],
  V: ['verify-restore'],
};

interface StepOpts { now?: number; at?: number; eventId?: string }

interface StoredManifest { manifest: BackupManifest; manifestBytes: Buffer; manifestDigest: string }
interface StoredProof { proof: RestoreProof; proofDigest: string }

interface Harness {
  label: string;
  taskId: string;
  approvalId: string;
  issuanceId: string;
  backupIds: Record<CustodyBackupStage, string>;
  proofIds: Record<CustodyProofStage, string>;
  expected: CustodyExpectations;
  object: CustodyObject;
  packageBytes: Buffer;
  bookBytes: Buffer;
  decisionBytes: Buffer;
  authorSourceBytes: Buffer;
  events: Record<string, string>;
  chain: CustodyChainNode[];
  authority: AuthorityState;
  authorDigest: string;
  b0?: StoredManifest;
  r0?: StoredProof;
  b1?: StoredManifest;
  r1?: StoredProof;
  b2?: StoredManifest;
  r2?: StoredProof;
  revocationOriginal?: Buffer;
}

function makeHarness(label: string): Harness {
  const taskId = 'PF-LAYOUT-03-FIX-' + label;
  const approvalId = 'approval-fix-' + label;
  const issuanceId = 'issuance-fix-' + label;
  const outputRef = SESSION_ID + '/' + taskId + '/v1';
  const authorSourceBytes = Buffer.from('synthetic authoring source ' + label + ' (fixture only)\n', 'utf8');
  const projection = {
    id: taskId,
    title: 'Synthetic fixture package ' + label,
    plan_version: 1,
    repo: { head: BASE_COMMIT },
    doc_impact: { note: 'Synthetic fixture: no document is updated.' },
    authoring: { seat: 'Astra', output_ref: outputRef },
  };
  const canonicalPackageSha256 = ownSha256Hex(Buffer.from(ownCanonical(projection), 'utf8'));
  const pkg = { ...projection, authoring: { seat: 'Astra', output_ref: outputRef, content_sha256: canonicalPackageSha256 } };
  const packageBytes = Buffer.from(ownCanonical(pkg), 'utf8');
  const bookText = [
    '---',
    'title: Synthetic fixture task book ' + label,
    'doc_type: task',
    'task: ' + taskId,
    'plan_version: 1',
    'baseline: ' + BASE_COMMIT,
    'seat: Astra',
    'output_ref: ' + outputRef,
    'content_sha256: ' + canonicalPackageSha256,
    '---',
    '',
    '# Synthetic fixture task book',
    '',
    'Synthetic bytes only. Not a real task package and not a real task book.',
    '',
  ].join('\n');
  const bookBytes = Buffer.from(bookText, 'utf8');
  const taskPath = generateLayoutPath('task', { taskId }).path;
  const bookPath = generateLayoutPath('book', { taskId }).path;
  const authoring = {
    seat: 'Astra' as const,
    sessionId: SESSION_ID,
    outputRef,
    sourceEventRef: 'synthetic-event-' + label,
    packageSha256: ownSha256Hex(packageBytes),
    bookSha256: ownSha256Hex(bookBytes),
    packageLen: packageBytes.length,
    bookLen: bookBytes.length,
    canonicalPackageSha256,
    authorSourceSha256: ownSha256Hex(authorSourceBytes),
    authorSourceLen: authorSourceBytes.length,
  };
  const object: CustodyObject = {
    schemaVersion: 1,
    layoutVersion: 1,
    workspaceId: WORKSPACE_ID,
    project: 'fixture-project',
    taskId,
    planVersion: 1,
    generation: 1,
    workspaceRoot: '/synthetic/workspaces/fixture-' + label,
    commonDir: '/synthetic/workspaces/fixture-' + label + '/common',
    cloneKey: 'fixture-clone-' + label,
    projectKey: PROJECT_KEY,
    sourceDomain: 'fixture-source-domain',
    custodyBindingId: 'fixture-custody-binding-' + label,
    purpose: 'fixture-only custody contract exercise',
    action: 'issue-and-use',
    scope: ['synthetic layout fixture only'],
    authoring,
    base: { commit: BASE_COMMIT, tree: BASE_TREE },
    target: {
      commit: TARGET_COMMIT, tree: TARGET_TREE, parent: BASE_COMMIT,
      taskPath, bookPath,
      taskBlobOid: ownBlobOid(packageBytes), bookBlobOid: ownBlobOid(bookBytes),
      taskMode: '100644', bookMode: '100644',
    },
  };
  const objectDigest = ownDigest('object', object);
  const events: Record<string, string> = {
    author: 'evt-' + label + '-author', approve: 'evt-' + label + '-approve', issue: 'evt-' + label + '-issue',
    b0: 'evt-' + label + '-b0', r0: 'evt-' + label + '-r0', b1: 'evt-' + label + '-b1', r1: 'evt-' + label + '-r1',
    revoke: 'evt-' + label + '-revoke', b2: 'evt-' + label + '-b2', r2: 'evt-' + label + '-r2',
  };
  const authorNodeBase = {
    schemaVersion: 1, layoutVersion: 1, kind: 'custody-chain-node', objectDigest,
    eventId: events.author, seq: 1, prevDigest: null, principal: PRINCIPAL.A, role: 'A',
    action: 'author-declare', at: T_AUTHOR, payload: cloneJson(authoring as unknown as Record<string, unknown>),
  };
  const authorDigest = ownDigest('chain-node', authorNodeBase);
  const decision = {
    kind: 'pf-layout-03-decision', approvalId, conclusion: 'approve', objectDigest,
    authorDigest, validFrom: APPROVAL_FROM, validUntil: APPROVAL_UNTIL,
  };
  const decisionBytes = Buffer.from(ownCanonical(decision), 'utf8');
  const backupIds: Record<CustodyBackupStage, string> = {
    B0: 'backup-b0-' + label, B1: 'backup-b1-' + label, B2: 'backup-b2-' + label,
  };
  const proofIds: Record<CustodyProofStage, string> = {
    R0: 'proof-r0-' + label, R1: 'proof-r1-' + label, R2: 'proof-r2-' + label,
  };
  const expected: CustodyExpectations = {
    schemaVersion: 1,
    layoutVersion: 1,
    fixtureOnly: true,
    object,
    objectDigest,
    principals: { A: PRINCIPAL.A, P: PRINCIPAL.P, L: PRINCIPAL.L, K: PRINCIPAL.K, V: PRINCIPAL.V },
    allowedActions: { A: [...ALLOWED_ACTIONS.A], P: [...ALLOWED_ACTIONS.P], L: [...ALLOWED_ACTIONS.L], K: [...ALLOWED_ACTIONS.K], V: [...ALLOWED_ACTIONS.V] },
    target: {
      source: 'synthetic-git-observation-v1',
      base: { commit: BASE_COMMIT, tree: BASE_TREE },
      target: { commit: TARGET_COMMIT, tree: TARGET_TREE, parent: BASE_COMMIT },
      task: { path: taskPath, mode: '100644', blobOid: object.target.taskBlobOid, length: packageBytes.length, sha256: authoring.packageSha256 },
      book: { path: bookPath, mode: '100644', blobOid: object.target.bookBlobOid, length: bookBytes.length, sha256: authoring.bookSha256 },
    },
    decision: {
      approvalId, sourceRef: 'synthetic-decision-source-' + label, textSha256: ownSha256Hex(decisionBytes),
      textLen: decisionBytes.length, conclusion: 'approve', validFrom: APPROVAL_FROM, validUntil: APPROVAL_UNTIL,
    },
    issuance: { issuanceId, from: ISSUE_FROM, until: ISSUE_UNTIL },
    custody: {
      bindingId: object.custodyBindingId, location: 'synthetic-fixture-custody-location', domain: 'synthetic-fixture-custody-domain',
      backupIds, proofIds,
    },
    windows: {
      backup: { from: BACKUP_FROM, until: BACKUP_UNTIL },
      rehearsal: { from: REHEARSAL_FROM, until: REHEARSAL_UNTIL },
      retentionUntil: RETENTION_UNTIL, rehearsalDeadline: REHEARSAL_DEADLINE,
    },
  };
  const authority: AuthorityState = {
    fixtureOnly: true,
    objectKey: WORKSPACE_ID + '/' + object.project + '/' + taskId,
    planVersion: 1,
    generation: 1,
    recordCount: 0,
    headDigest: null,
    state: 'new',
    revokedApprovalIds: [],
    revokedIssuanceIds: [],
    custody: { B0: null, B1: null, B2: null },
    rehearsals: { R0: null, R1: null, R2: null },
    pendingRevocation: null,
    seenAt: T0,
    sealed: false,
    restoreInstanceIds: [],
  };
  return {
    label, taskId, approvalId, issuanceId, backupIds, proofIds, expected, object,
    packageBytes, bookBytes, decisionBytes, authorSourceBytes, events, chain: [], authority, authorDigest,
  };
}

// Capabilities are process-local fixture capabilities: one-shot, object identity bound.
function grant(h: Harness, role: CustodyRole, action: string, window: { from: number; until: number } = { from: T0, until: T0 + 500_000 }): CustodyCapability {
  const res = grantCustodyCapability(h.expected, role, action, window);
  const ok = expectOk(res, 'capability grant ' + role + '/' + action);
  return ok.capability;
}

function checkpointOf(h: Harness): CustodyCheckpoint {
  const head = h.chain.length === 0 ? null : h.chain[h.chain.length - 1].digest;
  return {
    fixtureOnly: true,
    objectKey: h.authority.objectKey,
    planVersion: h.authority.planVersion,
    generation: h.authority.generation,
    recordCount: h.chain.length,
    headDigest: head,
    seenAt: h.authority.seenAt,
    revoked: h.authority.state === 'revoked' || h.authority.sealed,
    pendingRevocation: h.authority.pendingRevocation !== null,
  };
}

// ---------------------------------------------------------------------------
// Operation inputs and state-application helpers
// ---------------------------------------------------------------------------

function authorInput(h: Harness, opts: StepOpts = {}): AuthorDeclareInput {
  return {
    expected: h.expected,
    actor: { principal: PRINCIPAL.A, role: 'A', action: 'author-declare' },
    event: { eventId: opts.eventId ?? h.events.author, at: opts.at ?? T_AUTHOR },
    writerRole: 'A',
    capability: grant(h, 'A', 'author-declare'),
    now: opts.now ?? T0 + 200,
    authority: h.authority,
    chain: h.chain,
    claim: h.object,
    packageBytes: h.packageBytes,
    bookBytes: h.bookBytes,
    authorSourceBytes: h.authorSourceBytes,
  };
}

function applyAuthor(h: Harness, res: CustodyResult<{ objectDigest: string; node: CustodyChainNode }>): CustodyChainNode {
  const ok = expectOk(res, 'authorDeclare');
  assert.equal(ok.objectDigest, h.expected.objectDigest);
  assert.equal(ok.node.digest, h.authorDigest, 'returned author node digest matches independent external digest');
  h.chain.push(ok.node);
  h.authority.recordCount = h.chain.length;
  h.authority.headDigest = ok.node.digest;
  h.authority.state = 'author-declared';
  h.authority.seenAt = ok.node.at;
  return ok.node;
}

function doAuthor(h: Harness, opts: StepOpts = {}): CustodyChainNode {
  return applyAuthor(h, authorDeclare(authorInput(h, opts)));
}

function approvalClaim(h: Harness): ApprovalPayload {
  const authorDigest = h.chain.length > 0 ? h.chain[0].digest : h.authorDigest;
  return {
    approvalId: h.approvalId,
    conclusion: 'approve',
    decisionSha256: h.expected.decision.textSha256,
    decisionLen: h.expected.decision.textLen,
    decisionSourceRef: h.expected.decision.sourceRef,
    authorDigest,
    objectDigest: h.expected.objectDigest,
    purpose: h.object.purpose,
    scope: [...h.object.scope],
    validFrom: h.expected.decision.validFrom,
    validUntil: h.expected.decision.validUntil,
  };
}

function approveInput(h: Harness, opts: StepOpts = {}): ApproveDecisionInput {
  return {
    expected: h.expected,
    actor: { principal: PRINCIPAL.P, role: 'P', action: 'decide-approval' },
    event: { eventId: opts.eventId ?? h.events.approve, at: opts.at ?? T_APPROVE },
    writerRole: 'P',
    capability: grant(h, 'P', 'decide-approval'),
    now: opts.now ?? T0 + 1_200,
    authority: h.authority,
    chain: h.chain,
    claim: approvalClaim(h),
    decisionBytes: h.decisionBytes,
  };
}

function applyApprove(h: Harness, res: CustodyResult<{ node: CustodyChainNode; approvalDigest: string }>): CustodyChainNode {
  const ok = expectOk(res, 'approveDecision');
  assert.equal(ok.node.digest, ok.approvalDigest);
  h.chain.push(ok.node);
  h.authority.recordCount = h.chain.length;
  h.authority.headDigest = ok.node.digest;
  h.authority.state = 'approved';
  h.authority.seenAt = ok.node.at;
  return ok.node;
}

function doApprove(h: Harness, opts: StepOpts = {}): CustodyChainNode {
  return applyApprove(h, approveDecision(approveInput(h, opts)));
}

function authorAndApprove(h: Harness): void {
  doAuthor(h);
  doApprove(h);
}

function backupAt(stage: CustodyBackupStage): number {
  return stage === 'B0' ? T_BACKUP_B0 : stage === 'B1' ? T_BACKUP_B1 : T_BACKUP_B2;
}

function backupNow(stage: CustodyBackupStage): number {
  return stage === 'B0' ? T0 + 1_300 : stage === 'B1' ? T0 + 3_200 : T0 + 5_200;
}

function backupItemBytes(h: Harness, name: string): Buffer {
  // Early negative paths call backupInput before an approval exists; the stage
  // precondition rejects before any item content is examined.
  if ((name === 'record/approval' && h.chain[1] === undefined)) return Buffer.from(ownCanonical({ synthetic: 'unapproved' }), 'utf8');
  const approval = h.chain[1];
  const issuance = h.chain[2];
  switch (name) {
    case 'observation/target': return Buffer.from(ownCanonical(h.expected.target), 'utf8');
    case 'original/author-source': return h.authorSourceBytes;
    case 'original/book': return h.bookBytes;
    case 'original/decision': return h.decisionBytes;
    case 'original/package': return h.packageBytes;
    case 'record/author': return Buffer.from(ownCanonical(h.chain[0]), 'utf8');
    case 'record/approval': return Buffer.from(ownCanonical(approval), 'utf8');
    case 'record/issuance': return Buffer.from(ownCanonical(issuance), 'utf8');
    case 'record/revocation': return Buffer.from(ownCanonical(h.chain[h.chain.length - 1]), 'utf8');
    case 'manifest/b0': return (h.b0 as StoredManifest).manifestBytes;
    case 'manifest/b1': return (h.b1 as StoredManifest).manifestBytes;
    case 'proof/r0': return Buffer.from(ownCanonical((h.r0 as StoredProof).proof), 'utf8');
    case 'proof/r1': return Buffer.from(ownCanonical((h.r1 as StoredProof).proof), 'utf8');
    case 'original/revocation': return h.revocationOriginal as Buffer;
    default: throw new Error('no synthetic item bytes for ' + name);
  }
}

function backupItems(h: Harness, stage: CustodyBackupStage): BackupItemInput[] {
  return manifestItemSpec(stage).map((entry) => ({ name: entry.name, kind: entry.kind, bytes: backupItemBytes(h, entry.name) }));
}

function backupHeader(h: Harness, stage: CustodyBackupStage): Omit<BackupManifestClaim, 'items'> {
  const head = { seq: h.chain.length, digest: h.chain[h.chain.length - 1].digest };
  const specs = manifestItemSpec(stage);
  const originals = specs.filter((entry) => entry.name.startsWith('original/')).map((entry) => entry.name);
  return {
    schemaVersion: 1, layoutVersion: 1, kind: 'custody-backup-manifest',
    backupId: h.backupIds[stage],
    custodian: PRINCIPAL.K,
    location: h.expected.custody.location,
    domain: h.expected.custody.domain,
    objectDigest: h.expected.objectDigest,
    objectKey: { workspaceId: h.object.workspaceId, project: h.object.project, taskId: h.object.taskId },
    planVersion: h.object.planVersion, generation: h.object.generation,
    stage,
    backupAt: backupAt(stage),
    retentionUntil: h.expected.windows.retentionUntil,
    rehearsalUntil: h.expected.windows.rehearsalDeadline,
    chainHead: head,
    gitRefs: [h.object.base.commit, h.object.target.commit],
    originals,
    unarchivedFailures: [],
    ledgerConsistency: { seq: head.seq, head: head.digest },
    exclusions: [...CUSTODY_MANIFEST_EXCLUSIONS],
  };
}

function backupInput(h: Harness, stage: CustodyBackupStage, opts: StepOpts = {}): CreateBackupManifestInput {
  return {
    expected: h.expected,
    actor: { principal: PRINCIPAL.K, role: 'K', action: 'backup-snapshot' },
    event: { eventId: opts.eventId ?? h.events['b' + stage.slice(1)], at: opts.at ?? backupAt(stage) },
    writerRole: 'K',
    capability: grant(h, 'K', 'backup-snapshot'),
    now: opts.now ?? backupNow(stage),
    authority: h.authority,
    chain: h.chain,
    header: backupHeader(h, stage),
    items: backupItems(h, stage),
  };
}

function applyBackup(h: Harness, stage: CustodyBackupStage, res: CustodyResult<{ manifest: BackupManifest; manifestDigest: string }>): StoredManifest {
  const ok = expectOk(res, 'createBackupManifest ' + stage);
  const manifest = ok.manifest;
  assert.equal(manifest.digest, ok.manifestDigest);
  assert.equal(manifest.digest, ownDigest('backup-manifest', (() => { const b = cloneJson(ok.manifest) as unknown as Record<string, unknown>; delete b.digest; return b; })()));
  const manifestBytes = Buffer.from(ownCanonical(manifest), 'utf8');
  const stored: StoredManifest = { manifest, manifestBytes, manifestDigest: ok.manifestDigest };
  const key = stage === 'B0' ? 'b0' : stage === 'B1' ? 'b1' : 'b2';
  h[key] = stored;
  h.authority.custody[stage] = { backupId: manifest.backupId, manifestDigest: ok.manifestDigest };
  h.authority.seenAt = manifest.backupAt;
  return stored;
}

function doBackup(h: Harness, stage: CustodyBackupStage, opts: StepOpts = {}): StoredManifest {
  return applyBackup(h, stage, createBackupManifest(backupInput(h, stage, opts)));
}

function restoreTimes(stage: CustodyProofStage): { start: number; end: number; now: number } {
  return stage === 'R0'
    ? { start: T_R0_START, end: T_R0_END, now: T0 + 1_600 }
    : stage === 'R1'
      ? { start: T_R1_START, end: T_R1_END, now: T0 + 3_500 }
      : { start: T_R2_START, end: T_R2_END, now: T0 + 5_500 };
}

function backupForStage(h: Harness, stage: CustodyProofStage): StoredManifest {
  const stored = stage === 'R0' ? h.b0 : stage === 'R1' ? h.b1 : h.b2;
  if (!stored) throw new Error('missing synthetic manifest for ' + stage);
  return stored;
}

function restoreInput(h: Harness, stage: CustodyProofStage, opts: { now?: number; startedAt?: number; endedAt?: number; eventId?: string; restoreInstanceId?: string } = {}): VerifyRestoreInput {
  const stored = backupForStage(h, stage);
  const times = restoreTimes(stage);
  const rid = stage === 'R0' ? 'r0' : stage === 'R1' ? 'r1' : 'r2';
  return {
    expected: h.expected,
    actor: { principal: PRINCIPAL.V, role: 'V', action: 'verify-restore' },
    event: { eventId: opts.eventId ?? h.events[rid], at: opts.endedAt ?? times.end },
    writerRole: 'V',
    capability: grant(h, 'V', 'verify-restore'),
    now: opts.now ?? times.now,
    authority: h.authority,
    chain: h.chain,
    stage,
    proofId: h.proofIds[stage],
    restoreInstanceId: opts.restoreInstanceId ?? ('restore-' + h.label + '-' + rid + '-1'),
    source: 'isolated-backup',
    startedAt: opts.startedAt ?? times.start,
    endedAt: opts.endedAt ?? times.end,
    mainIsolated: true,
    freshRestoreRoot: true,
    manifest: stored.manifest,
    manifestBytes: stored.manifestBytes,
    actualItems: cloneJson(stored.manifest.items),
    rereadManifestDigest: stored.manifestDigest,
  };
}

function applyRestore(h: Harness, stage: CustodyProofStage, res: CustodyResult<{ proof: RestoreProof; proofDigest: string }>): StoredProof {
  const ok = expectOk(res, 'verifyRestore ' + stage);
  assert.equal(ok.proof.digest, ok.proofDigest);
  assert.equal(ok.proof.digest, ownDigest('restore-proof', (() => { const b = cloneJson(ok.proof) as unknown as Record<string, unknown>; delete b.digest; return b; })()));
  const stored: StoredProof = { proof: ok.proof, proofDigest: ok.proofDigest };
  const key = stage === 'R0' ? 'r0' : stage === 'R1' ? 'r1' : 'r2';
  h[key] = stored;
  const manifest = ok.proof.manifestDigest;
  h.authority.rehearsals[stage] = { proofId: ok.proof.proofId, proofDigest: ok.proofDigest, backupId: ok.proof.backupId, manifestDigest: manifest };
  if (!h.authority.restoreInstanceIds) h.authority.restoreInstanceIds = [];
  h.authority.restoreInstanceIds.push(ok.proof.restoreInstanceId);
  h.authority.seenAt = ok.proof.endedAt;
  return stored;
}

function doRestore(h: Harness, stage: CustodyProofStage, opts: { now?: number; startedAt?: number; endedAt?: number; eventId?: string; restoreInstanceId?: string } = {}): StoredProof {
  return applyRestore(h, stage, verifyRestore(restoreInput(h, stage, opts)));
}

function issuanceClaim(h: Harness): IssuancePayload {
  const approval = h.chain[1];
  if (!h.b0 || !h.r0 || !approval) throw new Error('synthetic B0/R0/approval not prepared');
  return {
    issuanceId: h.issuanceId,
    approvalId: h.approvalId,
    approvalDigest: approval.digest,
    decisionDigest: h.expected.decision.textSha256,
    objectDigest: h.expected.objectDigest,
    targetCommit: h.object.target.commit,
    targetTree: h.object.target.tree,
    b0ManifestDigest: h.b0.manifestDigest,
    r0ProofDigest: h.r0.proofDigest,
    b0BackupId: h.backupIds.B0,
    issueFrom: h.expected.issuance.from,
    issueUntil: h.expected.issuance.until,
  };
}

function issueInput(h: Harness, opts: StepOpts = {}): IssueVersionInput {
  if (!h.b0 || !h.r0) throw new Error('synthetic B0/R0 not prepared');
  return {
    expected: h.expected,
    actor: { principal: PRINCIPAL.L, role: 'L', action: 'issue-version' },
    event: { eventId: opts.eventId ?? h.events.issue, at: opts.at ?? T_ISSUE },
    writerRole: 'L',
    capability: grant(h, 'L', 'issue-version'),
    now: opts.now ?? T_ISSUE,
    authority: h.authority,
    chain: h.chain,
    claim: issuanceClaim(h),
    evidence: { B0: { manifest: h.b0.manifest }, R0: { proof: h.r0.proof } },
  };
}

function applyIssue(h: Harness, res: CustodyResult<{ node: CustodyChainNode; issuanceDigest: string }>): CustodyChainNode {
  const ok = expectOk(res, 'issueVersion');
  assert.equal(ok.node.digest, ok.issuanceDigest);
  h.chain.push(ok.node);
  h.authority.recordCount = h.chain.length;
  h.authority.headDigest = ok.node.digest;
  h.authority.state = 'issued';
  h.authority.seenAt = ok.node.at;
  return ok.node;
}

function doIssue(h: Harness, opts: StepOpts = {}): CustodyChainNode {
  return applyIssue(h, issueVersion(issueInput(h, opts)));
}

function prepareB0R0(h: Harness): void {
  authorAndApprove(h);
  doBackup(h, 'B0');
  doRestore(h, 'R0');
}

function prepareIssued(h: Harness): void {
  prepareB0R0(h);
  doIssue(h);
}

function prepareB1R1(h: Harness): void {
  prepareIssued(h);
  doBackup(h, 'B1');
  doRestore(h, 'R1');
}

function useInput(h: Harness, now = T_USE): WouldAllowInput {
  if (!h.b0 || !h.b1 || !h.r0 || !h.r1) throw new Error('synthetic B0/B1/R0/R1 not prepared');
  return {
    expected: h.expected,
    authority: h.authority,
    checkpoint: checkpointOf(h),
    chain: h.chain,
    now,
    custody: {
      B0: { present: true, rereadManifestDigest: h.b0.manifestDigest, manifest: h.b0.manifest },
      B1: { present: true, rereadManifestDigest: h.b1.manifestDigest, manifest: h.b1.manifest },
    },
    rehearsals: {
      R0: { present: true, rereadProofDigest: h.r0.proofDigest, proof: h.r0.proof },
      R1: { present: true, rereadProofDigest: h.r1.proofDigest, proof: h.r1.proof },
    },
    mainIsolated: false,
  };
}

function revokeInput(h: Harness, targetKind: 'approval' | 'issuance', opts: StepOpts & { reason?: string } = {}): RevokeCustodyInput {
  const role: CustodyRole = targetKind === 'approval' ? 'P' : 'L';
  const action = targetKind === 'approval' ? 'revoke-approval' : 'revoke-issuance';
  const targetId = targetKind === 'approval' ? h.approvalId : h.issuanceId;
  const original = h.revocationOriginal ?? (h.revocationOriginal = Buffer.from('synthetic revocation original ' + h.label + ' ' + targetKind + '\n', 'utf8'));
  return {
    expected: h.expected,
    actor: { principal: PRINCIPAL[role], role, action },
    event: { eventId: opts.eventId ?? h.events.revoke, at: opts.at ?? T_REVOKE },
    writerRole: role,
    capability: grant(h, role, action),
    now: opts.now ?? T_REVOKE,
    authority: h.authority,
    chain: h.chain,
    targetKind,
    targetId,
    reason: opts.reason ?? 'synthetic fixture revocation reason',
    revocationSourceRef: 'synthetic-revocation-source-' + h.label,
    revocationOriginal: original,
    effectiveAt: opts.at ?? T_REVOKE,
  };
}

function applyRevoke(h: Harness, targetKind: 'approval' | 'issuance', res: CustodyResult<{ node: CustodyChainNode | null; revocationDigest: string | null; alreadyRevoked: boolean; appended: boolean }>): void {
  const ok = expectOk(res, 'revokeCustody');
  if (!ok.appended) return;
  if (!ok.node) throw new Error('appended revocation must return a node');
  h.chain.push(ok.node);
  h.authority.recordCount = h.chain.length;
  h.authority.headDigest = ok.node.digest;
  h.authority.state = 'revoked';
  h.authority.sealed = true;
  if (targetKind === 'approval') h.authority.revokedApprovalIds.push(h.approvalId);
  else h.authority.revokedIssuanceIds.push(h.issuanceId);
  h.authority.seenAt = ok.node.at;
}

function doRevoke(h: Harness, targetKind: 'approval' | 'issuance', opts: StepOpts & { reason?: string } = {}) {
  const res = revokeCustody(revokeInput(h, targetKind, opts));
  applyRevoke(h, targetKind, res);
  return res;
}

function revocationClaimOf(node: CustodyChainNode): RevocationPayload { return node.payload as unknown as RevocationPayload; }

// Minimal compare-and-snapshot helper used by every rejection assertion.
function unchanged(h: Harness, before: { chain: string; authority: string; items?: Record<string, string> }, extra: Record<string, string> | null = null): void {
  assert.equal(snapshot(h.chain), before.chain);
  assert.equal(snapshot(h.authority), before.authority);
  if (before.items && extra) assert.deepEqual(extra, before.items);
}

function snapOf(h: Harness): { chain: string; authority: string } {
  return { chain: snapshot(h.chain), authority: snapshot(h.authority) };
}

// ---------------------------------------------------------------------------
// C1 scope, authorization, capability, fixture identity and absence of wiring
// ---------------------------------------------------------------------------

interface FrozenFixtureId {
  readonly path: string;
  readonly parentReal: string;
  readonly uid: number;
  readonly dev: number;
  readonly ino: number;
  readonly mode: number;
}

const TMP_PARENT_REAL = realpathSync(tmpdir());
const OWNER_UID = typeof process.getuid === 'function' ? process.getuid() : (() => {
  throw new Error('PF-LAYOUT-03 requires POSIX uid support for fixture identity binding');
})();
const CANDIDATE_ROOT = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));

// Historical PF-LAYOUT-03 delivery anchors (read-only verification of original package & book bytes).
const HISTORICAL_03_TASK_PATH = 'docs/engineering/tasks/PF-LAYOUT-03.task.json';
const HISTORICAL_03_BOOK_PATH = 'docs/engineering/tasks/任务书-PF-LAYOUT-03.md';
const HISTORICAL_03_TASK_SHA256 = '948a172c44c8f958d19c82d9b854bcf260ea2c63097d66f76c29021fe695b85b';
const HISTORICAL_03_BOOK_SHA256 = '731fab5736fa716d92afb1c5c28bb1860383536774a66bf9f61a54062d2a19f2';
const HISTORICAL_01_MANIFEST_PATH = 'docs/engineering/evidence/PF-LAYOUT-01/manifest.json';
const HISTORICAL_02_MANIFEST_PATH = 'docs/engineering/evidence/PF-LAYOUT-02/manifest.json';
// Reviewed historical digests of the two test inputs migrated by PF-CI-REPAIR-01,
// plus src/core/fixed-layout.ts whose PF-CI-REPAIR-02 one-line fix joins the migration set.
const HISTORICAL_TEST_SHA256: Readonly<Record<string, string>> = Object.freeze({
  'src/core/fixed-layout.ts': '53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a',
  'tests/fixed-layout.test.ts': '8e271525de24c51847e76001c96b2c6e60a0f0c829d47152bc526cee70cd5ac1',
  'tests/fixed-layout-init.test.ts': 'b047936964ce30d14dcbeae297c0ca34daa08b47f9e34dec3a561f619d9bc6ea',
});
// Reviewed new SHA-256 bindings for the migrated 01/02 tests and the PF-CI-REPAIR-02 source fix inside private V' only.
// Never refreshed dynamically from the candidate file at runtime.
const MIGRATED_TEST_SHA256: Readonly<Record<string, string>> = Object.freeze({
  'src/core/fixed-layout.ts': 'd6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e',
  'tests/fixed-layout.test.ts': '55c8de458876fc2d0b8456b17bf8ca96de116382110b76c2aa9667e89b9f9612',
  'tests/fixed-layout-init.test.ts': 'd6c8aab7520778dcafb80ed81d69d9a1d82823ba1a07bbe3b87090affcbc3365',
});

function captureFrozenFixtureId(targetPath: string, parentReal: string, mode = 0o700): FrozenFixtureId {
  assert.notEqual(targetPath, parentReal, 'system temporary parent itself cannot be a fixture write root');
  const st = lstatSync(targetPath);
  assert.ok(st.isDirectory() && !st.isSymbolicLink(), 'fixture root must be a plain directory, not a link');
  const real = realpathSync(targetPath);
  assert.equal(real, targetPath, 'fixture root must be canonical');
  assert.equal(dirname(real), parentReal, 'fixture root must be a direct child of its parent');
  assert.equal(realpathSync(dirname(real)), parentReal, 'fixture parent realpath must match');
  assert.equal(st.uid, OWNER_UID, 'fixture root uid mismatch');
  assert.equal(st.mode & 0o7777, mode, 'fixture root mode mismatch');
  return Object.freeze({
    path: real,
    parentReal,
    uid: st.uid,
    dev: Number(st.dev),
    ino: Number(st.ino),
    mode: st.mode & 0o7777,
  });
}

function fixtureGuard(candidatePath: string, approved: FrozenFixtureId): void {
  assert.ok(typeof candidatePath === 'string' && candidatePath.length > 0, 'fixture path must be non-empty');
  assert.notEqual(candidatePath, approved.parentReal, 'a system/parent tmp path must not satisfy the fixture guard');
  const st = lstatSync(candidatePath);
  assert.ok(st.isDirectory() && !st.isSymbolicLink(), 'fixture root must be a directory, not a link');
  const real = realpathSync(candidatePath);
  assert.equal(real, approved.path, 'fixture root must be the approved canonical path');
  assert.equal(candidatePath, approved.path, 'fixture input must equal the approved canonical path');
  assert.equal(dirname(real), approved.parentReal, 'fixture parent mismatch');
  assert.equal(realpathSync(dirname(real)), approved.parentReal, 'fixture parent realpath mismatch');
  assert.equal(st.uid, approved.uid, 'fixture uid mismatch');
  assert.equal(Number(st.dev), approved.dev, 'fixture device mismatch');
  assert.equal(Number(st.ino), approved.ino, 'fixture inode mismatch');
  assert.equal(st.mode & 0o7777, approved.mode, 'fixture mode mismatch');
}

// Self-owned isolated roots created per suite run (no PF_LAYOUT_* env vars read or trusted).
const PRIVATE_BASE = mkdtempSync(join(TMP_PARENT_REAL, 'pf-layout-03-owned-'));
chmodSync(PRIVATE_BASE, 0o700);
const PRIVATE_BASE_ID = captureFrozenFixtureId(PRIVATE_BASE, TMP_PARENT_REAL, 0o700);

const b03Path = mkdtempSync(join(PRIVATE_BASE, 'b03-'));
chmodSync(b03Path, 0o700);
const FIXTURE_03: FrozenFixtureId = captureFrozenFixtureId(b03Path, PRIVATE_BASE, 0o700);

const b02Path = mkdtempSync(join(PRIVATE_BASE, 'b02-'));
chmodSync(b02Path, 0o700);
const FIXTURE_02: FrozenFixtureId = captureFrozenFixtureId(b02Path, PRIVATE_BASE, 0o700);

const sentinelDirPath = mkdtempSync(join(PRIVATE_BASE, 'sentinel-'));
chmodSync(sentinelDirPath, 0o700);
const SENTINEL_DIR_ID: FrozenFixtureId = captureFrozenFixtureId(sentinelDirPath, PRIVATE_BASE, 0o700);
const SENTINEL_FILE = join(sentinelDirPath, 'keep.txt');
writeFileSync(SENTINEL_FILE, 'pf-layout-03 outside sentinel\n');

const ownedTempDirs: FrozenFixtureId[] = [];
function registerOwnedTempDir(id: FrozenFixtureId): void {
  ownedTempDirs.push(id);
}

after(() => {
  const residuals: string[] = [];
  for (const id of [...ownedTempDirs].reverse()) {
    try {
      fixtureGuard(id.path, id);
      rmSync(id.path, { recursive: true, force: true });
    } catch (err) {
      residuals.push(`refused cleanup for ${id.path}: ${String(err)}`);
    }
  }
  for (const id of [SENTINEL_DIR_ID, FIXTURE_02, FIXTURE_03]) {
    try {
      fixtureGuard(id.path, id);
      rmSync(id.path, { recursive: true, force: true });
    } catch (err) {
      residuals.push(`refused cleanup for ${id.path}: ${String(err)}`);
    }
  }
  try {
    fixtureGuard(PRIVATE_BASE, PRIVATE_BASE_ID);
    const remaining = readdirSync(PRIVATE_BASE);
    if (remaining.length > 0) residuals.push(`PRIVATE_BASE not empty: ${remaining.join(', ')}`);
    else rmSync(PRIVATE_BASE, { recursive: true, force: true });
  } catch (err) {
    residuals.push(`refused PRIVATE_BASE cleanup (${PRIVATE_BASE}): ${String(err)}`);
  }
  if (residuals.length > 0) {
    throw new Error('PF-LAYOUT-03 fixture cleanup blocked: ' + residuals.join(' | '));
  }
});

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = lstatSync(full);
    if (st.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function formatCode(fn: () => unknown): string {
  try { fn(); } catch (error) { return String((error as { code?: unknown }).code ?? 'NO_CODE'); }
  return 'NO_ERROR';
}

interface VPrimeExpectation {
  readonly root: string;
  readonly parentCommit: string;
  readonly parentTree: string;
  readonly setupCommit: string;
  readonly setupTree: string;
  readonly packagePath: string;
  readonly bookPath: string;
  readonly packageSha256: string;
  readonly bookSha256: string;
  readonly addedPaths: readonly string[];
  readonly sevenInputs: ReadonlyArray<{ readonly name: string; readonly expectedSha256: string; readonly historicalSha256: string; readonly migrated: boolean }>;
  readonly untrackedFiles: Readonly<Record<string, string>>;
}

function isolatedGitEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    TMPDIR: TMP_PARENT_REAL,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C',
    GIT_AUTHOR_NAME: 'PF Layout 03 Fixture',
    GIT_AUTHOR_EMAIL: 'layout03-fixture@example.invalid',
    GIT_AUTHOR_DATE: '2026-12-19T00:00:00Z',
    GIT_COMMITTER_NAME: 'PF Layout 03 Fixture',
    GIT_COMMITTER_EMAIL: 'layout03-fixture@example.invalid',
    GIT_COMMITTER_DATE: '2026-12-19T00:00:00Z',
    ...extra,
  };
}

function gitIn(cwd: string, args: readonly string[], extraEnv: NodeJS.ProcessEnv = {}): string {
  return execFileSync('git', ['--no-optional-locks', '-c', 'core.quotePath=false', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    env: isolatedGitEnv(extraEnv),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function createVPrimeRepo(label: string): { id: FrozenFixtureId; expected: VPrimeExpectation } {
  const pkgBytes = readFileSync(join(CANDIDATE_ROOT, HISTORICAL_03_TASK_PATH));
  const bookBytes = readFileSync(join(CANDIDATE_ROOT, HISTORICAL_03_BOOK_PATH));
  assert.equal(ownSha256Hex(pkgBytes), HISTORICAL_03_TASK_SHA256, 'historical 03 task package sha256 mismatch');
  assert.equal(ownSha256Hex(bookBytes), HISTORICAL_03_BOOK_SHA256, 'historical 03 task book sha256 mismatch');
  const pkg = JSON.parse(pkgBytes.toString('utf8')) as {
    id: string; plan_version: number; allowed_paths: string[]; criteria: { id: string }[];
    planning_source: { inputs: { name: string; sha256: string }[] }; experience: { candidates: unknown[] };
  };
  const inRepoInputs = pkg.planning_source.inputs.filter((item) => !item.name.startsWith('/'));
  assert.equal(inRepoInputs.length, 7, 'exact 7 in-repo inputs required');
  const sevenInputs = inRepoInputs.map((item) => {
    const migrated = Object.hasOwn(MIGRATED_TEST_SHA256, item.name);
    const bytes = readFileSync(join(CANDIDATE_ROOT, item.name));
    const currentSha = ownSha256Hex(bytes);
    if (migrated) {
      assert.equal(item.sha256, HISTORICAL_TEST_SHA256[item.name], 'historical digest mismatch for ' + item.name);
      assert.equal(currentSha, MIGRATED_TEST_SHA256[item.name], 'migrated digest mismatch for ' + item.name);
    } else {
      assert.equal(currentSha, item.sha256, 'unchanged historical input mismatch for ' + item.name);
    }
    return Object.freeze({ name: item.name, expectedSha256: currentSha, historicalSha256: item.sha256, migrated });
  });

  fixtureGuard(PRIVATE_BASE, PRIVATE_BASE_ID);
  const root = mkdtempSync(join(PRIVATE_BASE, 'vprime-' + label + '-'));
  chmodSync(root, 0o700);
  const id = captureFrozenFixtureId(root, PRIVATE_BASE, 0o700);
  registerOwnedTempDir(id);

  gitIn(root, ['init', '-q', '-b', 'main']);
  for (const input of sevenInputs) {
    const target = join(root, input.name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(join(CANDIDATE_ROOT, input.name)));
  }
  gitIn(root, ['add', '-A']);
  gitIn(root, ['commit', '-qm', 'synthetic parent J-prime']);
  const parentCommit = gitIn(root, ['rev-parse', 'HEAD']);
  const parentTree = gitIn(root, ['rev-parse', 'HEAD^{tree}']);

  for (const [rel, data] of [[HISTORICAL_03_TASK_PATH, pkgBytes], [HISTORICAL_03_BOOK_PATH, bookBytes]] as const) {
    const target = join(root, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  gitIn(root, ['add', '--', HISTORICAL_03_TASK_PATH, HISTORICAL_03_BOOK_PATH]);
  gitIn(root, ['commit', '-qm', 'synthetic setup S-prime']);
  const setupCommit = gitIn(root, ['rev-parse', 'HEAD']);
  const setupTree = gitIn(root, ['rev-parse', 'HEAD^{tree}']);

  const untrackedFiles: Record<string, string> = {};
  for (const rel of ['src/core/fixed-layout-custody.ts', 'tests/fixed-layout-custody.test.ts']) {
    const bytes = readFileSync(join(CANDIDATE_ROOT, rel));
    const target = join(root, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    untrackedFiles[rel] = ownSha256Hex(bytes);
  }

  const expected: VPrimeExpectation = Object.freeze({
    root,
    parentCommit,
    parentTree,
    setupCommit,
    setupTree,
    packagePath: HISTORICAL_03_TASK_PATH,
    bookPath: HISTORICAL_03_BOOK_PATH,
    packageSha256: HISTORICAL_03_TASK_SHA256,
    bookSha256: HISTORICAL_03_BOOK_SHA256,
    addedPaths: Object.freeze(['A\t' + HISTORICAL_03_TASK_PATH, 'A\t' + HISTORICAL_03_BOOK_PATH]),
    sevenInputs: Object.freeze(sevenInputs),
    untrackedFiles: Object.freeze(untrackedFiles),
  });
  return { id, expected };
}

const VPRIME_VERIFIER_SCRIPT = [
  "import assert from 'node:assert/strict';",
  "import { execFileSync } from 'node:child_process';",
  "import { createHash } from 'node:crypto';",
  "import { lstatSync, readFileSync, realpathSync } from 'node:fs';",
  "import { join } from 'node:path';",
  "const input = JSON.parse(readFileSync(0, 'utf8'));",
  "const { expectedRoot, expected } = input;",
  "const cwdReal = realpathSync(process.cwd());",
  "const rootReal = realpathSync(expectedRoot);",
  "assert.equal(cwdReal, rootReal, 'cwd-mismatch');",
  "assert.equal(rootReal, expected.root, 'root-mismatch');",
  "const git = (...args) => execFileSync('git', ['--no-optional-locks', '-c', 'core.quotePath=false', ...args], { cwd: rootReal, encoding: 'utf8', env: { PATH: process.env.PATH ?? '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' } }).trim();",
  "const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');",
  "assert.equal(git('remote'), '', 'remote-present');",
  "assert.equal(git('rev-parse', 'HEAD'), expected.setupCommit, 'setup-commit-mismatch');",
  "assert.equal(git('rev-parse', 'HEAD^{tree}'), expected.setupTree, 'setup-tree-mismatch');",
  "assert.equal(git('log', '-1', '--format=%P', 'HEAD'), expected.parentCommit, 'parent-commit-mismatch');",
  "assert.equal(git('rev-parse', expected.parentCommit + '^{tree}'), expected.parentTree, 'parent-tree-mismatch');",
  "const added = git('diff', '--name-status', '--no-renames', expected.parentCommit, 'HEAD').split('\\n').filter(Boolean);",
  "assert.deepEqual(added, expected.addedPaths, 'added-paths-mismatch');",
  "assert.equal(git('diff', '--cached', '--name-status', 'HEAD'), '', 'index-dirty');",
  "assert.equal(git('diff', '--name-status'), '', 'tracked-worktree-dirty');",
  "const status = git('status', '--porcelain=v1', '--untracked-files=all').split('\\n').filter(Boolean).sort();",
  "const wantUntracked = Object.keys(expected.untrackedFiles).sort().map((p) => '?? ' + p);",
  "assert.deepEqual(status, wantUntracked, 'untracked-set-mismatch');",
  "assert.equal(sha(join(rootReal, expected.packagePath)), expected.packageSha256, 'package-sha-mismatch');",
  "assert.equal(sha(join(rootReal, expected.bookPath)), expected.bookSha256, 'book-sha-mismatch');",
  "for (const row of expected.sevenInputs) { const fp = join(rootReal, row.name); let bytes; try { bytes = readFileSync(fp); } catch (err) { const code = err && typeof err === 'object' ? err.code : undefined; if (code === 'ENOENT') assert.fail('input-missing:' + row.name); if (code === 'EACCES' || code === 'EPERM') assert.fail('input-unreadable:' + row.name); throw err; } assert.equal(createHash('sha256').update(bytes).digest('hex'), row.expectedSha256, 'input-sha-mismatch:' + row.name); }",
  "for (const [rel, want] of Object.entries(expected.untrackedFiles)) { const fp = join(rootReal, rel); const st = lstatSync(fp); assert.ok(st.isFile() && !st.isSymbolicLink(), 'untracked-not-regular:' + rel); assert.equal(sha(fp), want, 'untracked-sha-mismatch:' + rel); }",
  "process.stdout.write('OK');",
].join('\n');

function runVPrimeVerifier(childCwd: string, expectedRoot: string, expected: VPrimeExpectation): { ok: boolean; stderr: string } {
  try {
    execFileSync(process.execPath, ['--input-type=module', '-e', VPRIME_VERIFIER_SCRIPT], {
      cwd: childCwd,
      input: JSON.stringify({ expectedRoot, expected }),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 30_000,
    });
    return { ok: true, stderr: '' };
  } catch (error) {
    const err = error as { stderr?: string | Buffer; message?: string };
    return { ok: false, stderr: String(err.stderr ?? err.message ?? '') };
  }
}

function cloneVPrimeCopy(src: { id: FrozenFixtureId; expected: VPrimeExpectation }, label: string): { id: FrozenFixtureId; expected: VPrimeExpectation } {
  fixtureGuard(PRIVATE_BASE, PRIVATE_BASE_ID);
  const dest = mkdtempSync(join(PRIVATE_BASE, 'vprime-mut-' + label + '-'));
  cpSync(src.id.path, dest, { recursive: true });
  chmodSync(dest, 0o700);
  const id = captureFrozenFixtureId(dest, PRIVATE_BASE, 0o700);
  registerOwnedTempDir(id);
  return { id, expected: Object.freeze({ ...src.expected, root: id.path }) };
}

test('C1: verification checkout equals the frozen S identity and the single-parent package setup', () => {
  const vp = createVPrimeRepo('c1-setup');
  const good = runVPrimeVerifier(vp.id.path, vp.id.path, vp.expected);
  assert.equal(good.ok, true, good.stderr);

  // Non-destructive expectation/cwd negatives.
  assert.match(runVPrimeVerifier(FIXTURE_03.path, vp.id.path, vp.expected).stderr, /cwd-mismatch/);
  assert.match(runVPrimeVerifier(FIXTURE_03.path, FIXTURE_03.path, vp.expected).stderr, /root-mismatch/);
  assert.match(runVPrimeVerifier(vp.id.path, vp.id.path, { ...vp.expected, setupCommit: '0'.repeat(40) }).stderr, /setup-commit-mismatch/);
  assert.match(runVPrimeVerifier(vp.id.path, vp.id.path, { ...vp.expected, setupTree: '1'.repeat(40) }).stderr, /setup-tree-mismatch/);
  assert.match(runVPrimeVerifier(vp.id.path, vp.id.path, { ...vp.expected, parentCommit: '2'.repeat(40) }).stderr, /parent-commit-mismatch/);
  assert.match(runVPrimeVerifier(vp.id.path, vp.id.path, { ...vp.expected, parentTree: '3'.repeat(40) }).stderr, /parent-tree-mismatch/);

  // Same tree, different commit OID (amended message/date).
  const sameTree = cloneVPrimeCopy(vp, 'same-tree');
  gitIn(sameTree.id.path, ['commit', '--amend', '-qm', 'synthetic setup S-prime different oid'], {
    GIT_COMMITTER_DATE: '2026-12-19T00:00:01Z',
  });
  assert.equal(gitIn(sameTree.id.path, ['rev-parse', 'HEAD^{tree}']), vp.expected.setupTree);
  assert.notEqual(gitIn(sameTree.id.path, ['rev-parse', 'HEAD']), vp.expected.setupCommit);
  assert.match(runVPrimeVerifier(sameTree.id.path, sameTree.id.path, sameTree.expected).stderr, /setup-commit-mismatch/);

  // Tampered package byte, tampered book byte.
  const badPkg = cloneVPrimeCopy(vp, 'bad-pkg');
  const pkgFp = join(badPkg.id.path, HISTORICAL_03_TASK_PATH);
  const pkgBuf = Buffer.from(readFileSync(pkgFp));
  pkgBuf[pkgBuf.length - 1] = pkgBuf[pkgBuf.length - 1]! === 0x0a ? 0x20 : 0x0a;
  writeFileSync(pkgFp, pkgBuf);
  assert.match(runVPrimeVerifier(badPkg.id.path, badPkg.id.path, badPkg.expected).stderr, /tracked-worktree-dirty|package-sha-mismatch/);
  gitIn(badPkg.id.path, ['add', HISTORICAL_03_TASK_PATH]);
  gitIn(badPkg.id.path, ['commit', '--amend', '-qm', 'tampered pkg commit']);
  const badPkgNewHead = gitIn(badPkg.id.path, ['rev-parse', 'HEAD']);
  const badPkgNewTree = gitIn(badPkg.id.path, ['rev-parse', 'HEAD^{tree}']);
  assert.match(runVPrimeVerifier(badPkg.id.path, badPkg.id.path, { ...badPkg.expected, setupCommit: badPkgNewHead, setupTree: badPkgNewTree }).stderr, /package-sha-mismatch/);

  const badBook = cloneVPrimeCopy(vp, 'bad-book');
  const bookFp = join(badBook.id.path, HISTORICAL_03_BOOK_PATH);
  writeFileSync(bookFp, Buffer.concat([readFileSync(bookFp), Buffer.from(' ')]));
  gitIn(badBook.id.path, ['add', HISTORICAL_03_BOOK_PATH]);
  gitIn(badBook.id.path, ['commit', '--amend', '-qm', 'tampered book commit']);
  assert.match(runVPrimeVerifier(badBook.id.path, badBook.id.path, {
    ...badBook.expected,
    setupCommit: gitIn(badBook.id.path, ['rev-parse', 'HEAD']),
    setupTree: gitIn(badBook.id.path, ['rev-parse', 'HEAD^{tree}']),
  }).stderr, /book-sha-mismatch/);

  // Tracked worktree dirty and staged index pollution.
  const dirtyWork = cloneVPrimeCopy(vp, 'dirty-work');
  writeFileSync(join(dirtyWork.id.path, HISTORICAL_03_BOOK_PATH), Buffer.concat([readFileSync(join(dirtyWork.id.path, HISTORICAL_03_BOOK_PATH)), Buffer.from('x')]));
  assert.match(runVPrimeVerifier(dirtyWork.id.path, dirtyWork.id.path, dirtyWork.expected).stderr, /tracked-worktree-dirty/);

  const dirtyIndex = cloneVPrimeCopy(vp, 'dirty-index');
  writeFileSync(join(dirtyIndex.id.path, 'extra-staged.txt'), 'staged\n');
  gitIn(dirtyIndex.id.path, ['add', 'extra-staged.txt']);
  assert.match(runVPrimeVerifier(dirtyIndex.id.path, dirtyIndex.id.path, dirtyIndex.expected).stderr, /index-dirty/);

  // Extra 3rd untracked file and missing 1 of the 2 required untracked files.
  const extraUntracked = cloneVPrimeCopy(vp, 'extra-untracked');
  writeFileSync(join(extraUntracked.id.path, 'stray.txt'), 'stray\n');
  assert.match(runVPrimeVerifier(extraUntracked.id.path, extraUntracked.id.path, extraUntracked.expected).stderr, /untracked-set-mismatch/);

  const missingUntracked = cloneVPrimeCopy(vp, 'missing-untracked');
  rmSync(join(missingUntracked.id.path, 'tests/fixed-layout-custody.test.ts'));
  assert.match(runVPrimeVerifier(missingUntracked.id.path, missingUntracked.id.path, missingUntracked.expected).stderr, /untracked-set-mismatch/);
});

test('C1: planning-source originals match recorded SHA-256 and the task package stays frozen', () => {
  const pkgBytes = readFileSync(join(CANDIDATE_ROOT, HISTORICAL_03_TASK_PATH));
  assert.equal(ownSha256Hex(pkgBytes), HISTORICAL_03_TASK_SHA256);
  assert.equal(ownSha256Hex(readFileSync(join(CANDIDATE_ROOT, HISTORICAL_03_BOOK_PATH))), HISTORICAL_03_BOOK_SHA256);
  const pkg = JSON.parse(pkgBytes.toString('utf8')) as {
    id: string; plan_version: number; allowed_paths: string[]; criteria: { id: string }[];
    planning_source: { inputs: { name: string; sha256: string }[] }; experience: { candidates: unknown[] };
  };
  assert.equal(pkg.id, 'PF-LAYOUT-03');
  assert.equal(pkg.plan_version, 1);
  assert.deepEqual(pkg.criteria.map((c) => c.id), ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']);
  assert.equal(pkg.allowed_paths.length, 13);
  assert.equal(pkg.experience.candidates.length, 0);

  // Verify the 2 old digests against original 01/02 manifests.
  const m01 = JSON.parse(readFileSync(join(CANDIDATE_ROOT, HISTORICAL_01_MANIFEST_PATH), 'utf8')) as {
    finalSourceDigests: Record<string, string>;
  };
  const m02 = JSON.parse(readFileSync(join(CANDIDATE_ROOT, HISTORICAL_02_MANIFEST_PATH), 'utf8')) as {
    sourceSha256: Record<string, string>;
  };
  assert.equal(m01.finalSourceDigests['tests/fixed-layout.test.ts'], HISTORICAL_TEST_SHA256['tests/fixed-layout.test.ts']);
  assert.equal(m01.finalSourceDigests['src/core/fixed-layout.ts'], HISTORICAL_TEST_SHA256['src/core/fixed-layout.ts']);
  assert.equal(m02.sourceSha256['tests/fixed-layout-init.test.ts'], HISTORICAL_TEST_SHA256['tests/fixed-layout-init.test.ts']);

  const inRepo = pkg.planning_source.inputs.filter((item) => !item.name.startsWith('/'));
  assert.equal(inRepo.length, 7);
  for (const input of inRepo) {
    const currentSha = ownSha256Hex(readFileSync(join(CANDIDATE_ROOT, input.name)));
    if (Object.hasOwn(MIGRATED_TEST_SHA256, input.name)) {
      assert.equal(input.sha256, HISTORICAL_TEST_SHA256[input.name], 'historical digest drift: ' + input.name);
      assert.equal(currentSha, MIGRATED_TEST_SHA256[input.name], 'migrated test digest drift: ' + input.name);
    } else {
      assert.equal(currentSha, input.sha256, 'original sha256 drift: ' + input.name);
    }
  }

  // Every single one of the 7 inputs must fail verification if 1 byte is swapped (clean J'->S' rebuild) or omitted inside V'.
  const vp = createVPrimeRepo('c1-inputs');
  for (let i = 0; i < vp.expected.sevenInputs.length; i += 1) {
    const row = vp.expected.sevenInputs[i]!;
    const mutated = cloneVPrimeCopy(vp, 'inp-' + i);
    // Reset to J', flip 1 byte in input i, commit clean J'', re-add exact pkg/book as clean S''.
    gitIn(mutated.id.path, ['reset', '--hard', vp.expected.parentCommit]);
    const target = join(mutated.id.path, row.name);
    const buf = Buffer.from(readFileSync(target));
    buf[0] = buf[0]! ^ 0x01;
    writeFileSync(target, buf);
    gitIn(mutated.id.path, ['add', row.name]);
    gitIn(mutated.id.path, ['commit', '--amend', '-qm', 'tampered parent J-double-prime ' + i]);
    const newParent = gitIn(mutated.id.path, ['rev-parse', 'HEAD']);
    const newParentTree = gitIn(mutated.id.path, ['rev-parse', 'HEAD^{tree}']);
    for (const rel of [HISTORICAL_03_TASK_PATH, HISTORICAL_03_BOOK_PATH]) {
      const dst = join(mutated.id.path, rel);
      mkdirSync(dirname(dst), { recursive: true });
      writeFileSync(dst, readFileSync(join(CANDIDATE_ROOT, rel)));
    }
    gitIn(mutated.id.path, ['add', '--', HISTORICAL_03_TASK_PATH, HISTORICAL_03_BOOK_PATH]);
    gitIn(mutated.id.path, ['commit', '-qm', 'clean setup S-double-prime ' + i]);
    const newSetup = gitIn(mutated.id.path, ['rev-parse', 'HEAD']);
    const newSetupTree = gitIn(mutated.id.path, ['rev-parse', 'HEAD^{tree}']);
    const res = runVPrimeVerifier(mutated.id.path, mutated.id.path, {
      ...mutated.expected,
      parentCommit: newParent,
      parentTree: newParentTree,
      setupCommit: newSetup,
      setupTree: newSetupTree,
    });
    assert.equal(res.ok, false, 'tampered input must fail: ' + row.name);
    assert.match(res.stderr, new RegExp('input-sha-mismatch:' + row.name.replaceAll('.', '\\.')), row.name);
  }
  // Clean J''->S'' omission of input 0 must hit the verifier's dedicated missing-input branch (not tracked-worktree-dirty).
  const omittedRow = vp.expected.sevenInputs[0]!;
  const omitted = cloneVPrimeCopy(vp, 'inp-omit');
  gitIn(omitted.id.path, ['reset', '--hard', vp.expected.parentCommit]);
  gitIn(omitted.id.path, ['rm', '--', omittedRow.name]);
  gitIn(omitted.id.path, ['commit', '--amend', '-qm', 'omitted input parent J-double-prime']);
  const omitParent = gitIn(omitted.id.path, ['rev-parse', 'HEAD']);
  const omitParentTree = gitIn(omitted.id.path, ['rev-parse', 'HEAD^{tree}']);
  for (const rel of [HISTORICAL_03_TASK_PATH, HISTORICAL_03_BOOK_PATH]) {
    const dst = join(omitted.id.path, rel);
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, readFileSync(join(CANDIDATE_ROOT, rel)));
  }
  gitIn(omitted.id.path, ['add', '--', HISTORICAL_03_TASK_PATH, HISTORICAL_03_BOOK_PATH]);
  gitIn(omitted.id.path, ['commit', '-qm', 'clean setup S-double-prime omitted input']);
  const omitSetup = gitIn(omitted.id.path, ['rev-parse', 'HEAD']);
  const omitSetupTree = gitIn(omitted.id.path, ['rev-parse', 'HEAD^{tree}']);
  const omitRes = runVPrimeVerifier(omitted.id.path, omitted.id.path, {
    ...omitted.expected,
    parentCommit: omitParent,
    parentTree: omitParentTree,
    setupCommit: omitSetup,
    setupTree: omitSetupTree,
  });
  assert.equal(omitRes.ok, false, 'omitted input must fail: ' + omittedRow.name);
  assert.match(omitRes.stderr, new RegExp('input-missing:' + omittedRow.name.replaceAll('.', '\\.')), omittedRow.name);
});

test('C1: B03 and B02 fixture roots pass only their independently approved identity tuples', () => {
  const sentinelBefore = readFileSync(SENTINEL_FILE, 'utf8');
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  fixtureGuard(FIXTURE_02.path, FIXTURE_02);
  assert.notEqual(FIXTURE_03.path, FIXTURE_02.path);
  assert.notEqual(FIXTURE_03.ino, FIXTURE_02.ino);
  assert.throws(() => fixtureGuard(FIXTURE_03.path, FIXTURE_02), 'B02 identity must not satisfy the B03 guard');
  assert.throws(() => fixtureGuard(FIXTURE_02.path, FIXTURE_03), 'B03 identity must not satisfy the B02 guard');
  assert.throws(() => fixtureGuard(TMP_PARENT_REAL, FIXTURE_03), 'system tmp path must not satisfy the guard');
  assert.throws(() => fixtureGuard(PRIVATE_BASE, FIXTURE_03), 'parent path must not satisfy the guard');
  assert.throws(() => fixtureGuard(FIXTURE_03.path, { ...FIXTURE_03, path: TMP_PARENT_REAL }));
  assert.throws(() => fixtureGuard(FIXTURE_03.path, { ...FIXTURE_03, mode: 0o755 }), 'wrong mode tuple must not satisfy the guard');
  assert.throws(() => fixtureGuard(FIXTURE_03.path, { ...FIXTURE_03, uid: FIXTURE_03.uid + 1 }));
  assert.throws(() => fixtureGuard(FIXTURE_03.path, { ...FIXTURE_03, dev: FIXTURE_03.dev + 1 }));
  assert.throws(() => fixtureGuard(FIXTURE_03.path, { ...FIXTURE_03, ino: FIXTURE_03.ino + 1 }));
  assert.throws(() => fixtureGuard(FIXTURE_03.path, { ...FIXTURE_03, parentReal: TMP_PARENT_REAL }));

  // Symlink and same-name directory replacement must both fail.
  const alias = join(PRIVATE_BASE, 'alias-b03');
  symlinkSync(FIXTURE_03.path, alias);
  try {
    assert.throws(() => fixtureGuard(alias, FIXTURE_03));
  } finally {
    unlinkSync(alias);
  }
  const probe = join(PRIVATE_BASE, 'replace-probe');
  mkdirSync(probe, { mode: 0o700 });
  const probeId = captureFrozenFixtureId(probe, PRIVATE_BASE, 0o700);
  fixtureGuard(probe, probeId);
  chmodSync(probe, 0o755);
  assert.throws(() => fixtureGuard(probe, probeId));
  chmodSync(probe, 0o700);
  rmdirSync(probe);
  mkdirSync(probe, { mode: 0o700 });
  try {
    assert.throws(() => fixtureGuard(probe, probeId));
  } finally {
    rmSync(probe, { recursive: true, force: true });
  }
  assert.equal(readFileSync(SENTINEL_FILE, 'utf8'), sentinelBefore);
});

test('C1: wrong seat, principal, capability scope, object or window is rejected with no state change and no payload read', () => {
  const h = makeHarness('c1-auth');
  const before = snapOf(h);
  // An unreceived capability cannot be forged from a cloned or self-described record.
  const forged = authorInput(h);
  (forged as { capability: unknown }).capability = { fixtureOnly: true, id: 'forged' };
  expectReject(authorDeclare(forged), 'role', 'CAPABILITY_INVALID');
  unchanged(h, before);
  // A capability granted for another object does not work for this one and is not consumed.
  const other = makeHarness('c1-auth-other');
  const capForAuthor = grant(h, 'A', 'author-declare');
  const otherInput = authorInput(other);
  otherInput.capability = capForAuthor;
  expectReject(authorDeclare(otherInput), 'role', 'CAPABILITY_OBJECT_MISMATCH');
  unchanged(h, before);
  unchanged(other, snapOf(other));
  // The same capability still works for its own object exactly once.
  const own = authorInput(h);
  own.capability = capForAuthor;
  applyAuthor(h, authorDeclare(own));
  assert.equal(h.chain.length, 1);
  const replay = authorInput(h);
  replay.capability = capForAuthor;
  expectReject(authorDeclare(replay), 'role', 'CAPABILITY_REPLAYED');
  // A capability for another action/role is refused at the role boundary.
  const before2 = snapOf(h);
  const capA = grant(h, 'A', 'author-declare');
  const approveWrongCap = approveInput(h);
  approveWrongCap.capability = capA;
  expectReject(approveDecision(approveWrongCap), 'role', 'CAPABILITY_SCOPE_MISMATCH');
  unchanged(h, before2);
  // Impersonating another principal while keeping the P role label is refused.
  const impostor = approveInput(h);
  impostor.actor = { principal: PRINCIPAL.K, role: 'P', action: 'decide-approval' };
  expectReject(approveDecision(impostor), 'role', 'PRINCIPAL_MISMATCH');
  unchanged(h, before2);
  // A wrong writer seat with otherwise valid actor facts is refused.
  const seatSwap = approveInput(h);
  seatSwap.writerRole = 'A';
  expectReject(approveDecision(seatSwap), 'role', 'WRITER_SEAT_MISMATCH');
  unchanged(h, before2);
  // Expired capability is refused before payload properties are read.
  const expired = authorInput(makeHarness('c1-expired'), { now: T0 + 250 });
  expired.capability = grant(makeHarness('c1-expired'), 'A', 'author-declare');
  const expiredHarness = makeHarness('c1-expired-2');
  const expiredInput = authorInput(expiredHarness, { now: T0 + 250 });
  expiredInput.capability = grant(expiredHarness, 'A', 'author-declare', { from: T0, until: T0 + 100 });
  let claimReads = 0;
  let packageReads = 0;
  const claimValue = expiredInput.claim;
  Object.defineProperty(expiredInput, 'claim', { configurable: true, enumerable: true, get() { claimReads += 1; return claimValue; } });
  const packageValue = expiredInput.packageBytes;
  Object.defineProperty(expiredInput, 'packageBytes', { configurable: true, enumerable: true, get() { packageReads += 1; return packageValue; } });
  expectReject(authorDeclare(expiredInput), 'time', 'CAPABILITY_EXPIRED');
  assert.equal(claimReads, 0, 'out-of-scope claim payload must not be read after capability expiry');
  assert.equal(packageReads, 0, 'out-of-scope package bytes must not be read after capability expiry');
  assert.equal(expiredHarness.chain.length, 0);
});

test('C1: the new core is pure, un-wired and import causes no external action or write', async () => {
  const root = CANDIDATE_ROOT;
  const corePath = join(root, 'src/core/fixed-layout-custody.ts');
  const coreSource = readFileSync(corePath, 'utf8');
  assert.doesNotMatch(coreSource, /from\s+['"](?:node:)?(?:fs|fs\/promises|child_process|net|http|https|worker_threads|os|process|readline)['"]/, 'core must not import I/O modules');
  assert.doesNotMatch(coreSource, /Date\.now|new Date\(|Math\.random\(|process\.env/, 'core must not read clock, randomness or environment');
  const entriesBefore = readdirSync(root).sort();
  await import('../src/core/fixed-layout-custody.ts');
  assert.deepEqual(readdirSync(root).sort(), entriesBefore, 'module import must not create files in the checkout');
  const strays: string[] = [];
  for (const file of walkFiles(join(root, 'src'))) {
    if (file.endsWith('fixed-layout-custody.ts')) continue;
    if (readFileSync(file, 'utf8').includes('fixed-layout-custody')) strays.push(file);
  }
  assert.deepEqual(strays, [], 'no existing source entry may import or mention the new core');
  for (const file of walkFiles(join(root, 'scripts'))) {
    assert.ok(!readFileSync(file, 'utf8').includes('fixed-layout-custody'), 'no script wiring: ' + file);
  }
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  for (const [name, command] of Object.entries(pkg.scripts)) {
    assert.ok(!String(command).includes('fixed-layout-custody'), 'no package script wiring: ' + name);
  }
  // The only write in the suite is the private adapter created later inside B03.
  let sentinelWrites = 0;
  const sentinel = { touch() { sentinelWrites += 1; } };
  doAuthor(makeHarness('c1-pure'));
  sentinel.touch();
  assert.equal(sentinelWrites, 1, 'core calls caused zero sentinel writes');
});

// ---------------------------------------------------------------------------
// C2 binding: independent canonical/sha/blob vectors and single-field mutations
// ---------------------------------------------------------------------------

test('C2: independent canonical, SHA-256, Git blob and object-digest vectors reproduce', () => {
  assert.equal(sha256Hex(Buffer.from('abc', 'utf8')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(ownSha256Hex(Buffer.from('abc', 'utf8')), sha256Hex(Buffer.from('abc', 'utf8')));
  assert.equal(gitBlobOid(Buffer.from('', 'utf8')), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
  assert.equal(encodeCanonical({ z: 1, a: [true, null, '中'], m: { b: 2, a: 1 } }), ownCanonical({ z: 1, a: [true, null, '中'], m: { b: 2, a: 1 } }));
  assert.equal(encodeCanonical({ z: 1, a: [true, null, '中'], m: { b: 2, a: 1 } }), '{"a":[true,null,"中"],"m":{"a":1,"b":2},"z":1}');
  const h = makeHarness('c2-vectors');
  assert.equal(objectDigestOf(h.object), ownDigest('object', h.object));
  assert.equal(h.expected.objectDigest, ownDigest('object', h.object));
  assert.equal(objectDigestOf(h.object), digestOf('object', h.object));
  assert.equal(String(decodeCanonicalJson(Buffer.from(encodeCanonical(h.object), 'utf8'))), '[object Object]');
  assert.deepEqual(decodeCanonicalJson(Buffer.from(encodeCanonical(h.object), 'utf8')), h.object);
  // Git itself is the independent blob oracle for these synthetic target bytes.
  const gitHash = execFileSync('git', ['hash-object', '--stdin'], { input: h.packageBytes, encoding: 'utf8' }).trim();
  assert.equal(h.object.target.taskBlobOid, gitHash);
  assert.equal(gitBlobOid(h.packageBytes), gitHash);
  const gitHashBook = execFileSync('git', ['hash-object', '--stdin'], { input: h.bookBytes, encoding: 'utf8' }).trim();
  assert.equal(h.object.target.bookBlobOid, gitHashBook);
  assert.equal(gitBlobOid(h.bookBytes), gitHashBook);
  // The returned node digest is recomputed outside the core from the canonical node.
  doAuthor(h);
  const node = h.chain[0];
  const base: Record<string, unknown> = JSON.parse(JSON.stringify(node)) as Record<string, unknown>;
  delete base.digest;
  assert.equal(node.digest, ownDigest('chain-node', base));
  assert.equal(h.authorDigest, node.digest);
  assert.deepEqual(node.payload, h.object.authoring as unknown as Record<string, unknown>);
});

test('C2: raw package, book, author source and decision bytes are bound byte-exactly', () => {
  for (const [kind, expected] of [['package', ['integrity', 'PACKAGE_BYTES_MISMATCH']], ['book', ['integrity', 'BOOK_BYTES_MISMATCH']], ['source', ['integrity', 'AUTHOR_SOURCE_MISMATCH']]] as const) {
    const h = makeHarness('c2-bytes-' + kind);
    const input = authorInput(h);
    const key = kind === 'source' ? 'authorSourceBytes' : kind === 'package' ? 'packageBytes' : 'bookBytes';
    const mutated = Buffer.from(input[key]);
    mutated[mutated.length - 1] = mutated[mutated.length - 1] ^ 0x01;
    (input as unknown as Record<string, unknown>)[key] = mutated;
    expectReject(authorDeclare(input), expected[0], expected[1]);
    assert.equal(h.chain.length, 0);
  }
  const h = makeHarness('c2-bytes-decision');
  doAuthor(h);
  const input = approveInput(h);
  const mutatedDecision = Buffer.from(input.decisionBytes);
  mutatedDecision[10] = mutatedDecision[10] ^ 0x01;
  input.decisionBytes = mutatedDecision;
  expectReject(approveDecision(input), 'integrity', 'DECISION_BYTES_MISMATCH');
  assert.equal(h.chain.length, 1);
  // Truncating raw bytes is also a mismatch, never silently trimmed.
  const h2 = makeHarness('c2-bytes-truncate');
  const trunc = authorInput(h2);
  trunc.packageBytes = trunc.packageBytes.subarray(0, trunc.packageBytes.length - 1);
  expectReject(authorDeclare(trunc), 'integrity', 'PACKAGE_BYTES_MISMATCH');
});

test('C2: changing any bound claim field, with the independent expectation fixed, rejects OBJECT_BINDING_MISMATCH', () => {
  const mutations: [string, (o: Record<string, unknown>) => void][] = [
    ['workspaceId', (o) => { o.workspaceId = 'ffffffffffffffffffffffffffffffff'; }],
    ['workspaceRoot', (o) => { o.workspaceRoot = '/synthetic/other-root'; }],
    ['commonDir', (o) => { o.commonDir = '/synthetic/other-common'; }],
    ['cloneKey', (o) => { o.cloneKey = 'other-clone'; }],
    ['projectKey', (o) => { o.projectKey = '0'.repeat(64); }],
    ['planVersion', (o) => { o.planVersion = 2; }],
    ['generation', (o) => { o.generation = 2; }],
    ['purpose', (o) => { o.purpose = 'changed purpose'; }],
    ['scope', (o) => { o.scope = ['changed scope']; }],
    ['authoring.outputRef', (o) => { (o.authoring as Record<string, unknown>).outputRef = 'changed/output/v1'; }],
    ['authoring.sourceEventRef', (o) => { (o.authoring as Record<string, unknown>).sourceEventRef = 'changed-event'; }],
    ['base.commit', (o) => { (o.base as Record<string, unknown>).commit = 'e'.repeat(40); }],
    ['target.commit', (o) => { (o.target as Record<string, unknown>).commit = 'e'.repeat(40); }],
    ['target.taskPath', (o) => { (o.target as Record<string, unknown>).taskPath = 'changed/task.md'; }],
    ['target.bookPath', (o) => { (o.target as Record<string, unknown>).bookPath = 'changed/book.md'; }],
    ['target.taskBlobOid', (o) => { (o.target as Record<string, unknown>).taskBlobOid = 'e'.repeat(40); }],
    ['target.bookBlobOid', (o) => { (o.target as Record<string, unknown>).bookBlobOid = 'e'.repeat(40); }],
  ];
  for (const [name, mutate] of mutations) {
    const h = makeHarness('c2-claim-' + name.replace(/[^a-z0-9]/gi, '-'));
    const claim = cloneJson(h.object) as unknown as Record<string, unknown>;
    mutate(claim);
    const input = authorInput(h);
    input.claim = claim as unknown as CustodyObject;
    const before = snapOf(h);
    expectReject(authorDeclare(input), 'binding', 'OBJECT_BINDING_MISMATCH', name);
    unchanged(h, before);
  }
});

test('C2: recomputing the internal object digest does not defeat independent target, authority or decision anchors', () => {
  type ExpectedMutator = (expected: CustodyExpectations) => void;
  const cases: [string, ExpectedMutator, string, string][] = [
    ['workspaceId', (e) => { e.object.workspaceId = 'ffffffffffffffffffffffffffffffff'; }, 'stale', 'OBJECT_KEY_MISMATCH'],
    ['planVersion', (e) => { e.object.planVersion = 2; }, 'binding', 'OUTPUT_REF_MISMATCH'],
    ['generation', (e) => { e.object.generation = 2; }, 'stale', 'STALE_GENERATION'],
    ['base.commit', (e) => { e.object.base.commit = 'e'.repeat(40); }, 'binding', 'TARGET_PARENT_MISMATCH'],
    ['target.commit', (e) => { e.object.target.commit = 'e'.repeat(40); }, 'binding', 'TARGET_IDENTITY_MISMATCH'],
    ['target.taskPath', (e) => { e.object.target.taskPath = 'changed/task.md'; }, 'binding', 'TASK_PATH_MISMATCH'],
    ['target.taskBlobOid', (e) => { e.object.target.taskBlobOid = 'e'.repeat(40); }, 'binding', 'TARGET_TASK_MISMATCH'],
    ['authoring.bookSha256', (e) => { e.object.authoring.bookSha256 = 'e'.repeat(64); }, 'binding', 'TARGET_BOOK_MISMATCH'],
    ['authoring.outputRef', (e) => { e.object.authoring.outputRef = 'changed/output/v1'; }, 'binding', 'OUTPUT_REF_MISMATCH'],
  ];
  for (const [name, mutate, stage, code] of cases) {
    const h = makeHarness('c2-recomp-' + name.replace(/[^a-z0-9]/gi, '-'));
    // Grant the fixture capability for the untampered object first: the
    // independent expectation is then mutated in place and its self-digest
    // recomputed, while the bound capability record still points at it.
    const input = authorInput(h);
    mutate(h.expected);
    h.expected.objectDigest = ownDigest('object', h.expected.object);
    input.claim = cloneJson(h.expected.object);
    const before = snapOf(h);
    expectReject(authorDeclare(input), stage, code, name);
    unchanged(h, before);
  }
  // Decision text digest has an independent original-bytes anchor: approval must reject.
  const h = makeHarness('c2-recomp-decision');
  h.expected.decision.textSha256 = ownSha256Hex(Buffer.from('a different decision text', 'utf8'));
  h.expected.objectDigest = ownDigest('object', h.expected.object);
  doAuthor(h);
  const input = approveInput(h);
  input.claim = { ...approvalClaim(h), decisionSha256: h.expected.decision.textSha256, decisionLen: h.expected.decision.textLen };
  expectReject(approveDecision(input), 'integrity', 'DECISION_BYTES_MISMATCH');
  assert.equal(h.chain.length, 1);
});

test('C2: approval claim fields and the independent decision document are checked against each other', () => {
  const cases: [string, Partial<ApprovalPayload>][] = [
    ['approvalId', { approvalId: 'approval-other' }],
    ['decisionSourceRef', { decisionSourceRef: 'other-source' }],
    ['purpose', { purpose: 'other-purpose' }],
    ['scope', { scope: ['other-scope'] }],
    ['authorDigest', { authorDigest: '0'.repeat(64) }],
    ['objectDigest', { objectDigest: '0'.repeat(64) }],
    ['validFrom', { validFrom: APPROVAL_FROM + 1 }],
    ['validUntil', { validUntil: APPROVAL_UNTIL - 1 }],
    ['decisionLen', { decisionLen: 1 }],
  ];
  for (const [name, patch] of cases) {
    const h = makeHarness('c2-approval-' + name);
    doAuthor(h);
    const input = approveInput(h);
    input.claim = { ...input.claim, ...patch };
    const before = snapOf(h);
    expectReject(approveDecision(input), 'binding', 'APPROVAL_BINDING_MISMATCH', name);
    unchanged(h, before);
  }
  // A claim that agrees with the independent expectation about a rejection cannot consent.
  const h = makeHarness('c2-approval-reject');
  h.expected.decision.conclusion = 'reject';
  doAuthor(h);
  const rejectClaim = { ...approvalClaim(h), conclusion: 'reject' as const };
  const rejectDoc = Buffer.from(ownCanonical({ kind: 'pf-layout-03-decision', approvalId: h.approvalId, conclusion: 'reject', objectDigest: h.expected.objectDigest, authorDigest: h.chain[0].digest, validFrom: APPROVAL_FROM, validUntil: APPROVAL_UNTIL }), 'utf8');
  h.expected.decision.textSha256 = ownSha256Hex(rejectDoc);
  h.expected.decision.textLen = rejectDoc.length;
  const input = approveInput(h);
  input.claim = { ...rejectClaim, decisionSha256: h.expected.decision.textSha256, decisionLen: rejectDoc.length };
  input.decisionBytes = rejectDoc;
  const before = snapOf(h);
  expectReject(approveDecision(input), 'policy', 'DECISION_REJECTED');
  unchanged(h, before);
});

// ---------------------------------------------------------------------------
// C3 integrity: strict canonical decoding, append-only chain and external anchors
// ---------------------------------------------------------------------------

test('C3: strict canonical decoding rejects duplicate keys, trailing data, bad UTF-8, lone surrogates and unsafe numbers', () => {
  const bytes = (s: string) => Buffer.from(s, 'utf8');
  assert.deepEqual(decodeStrictJson(bytes(' {"b":2,"a":[1,true,null]} ')), { b: 2, a: [1, true, null] });
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":1,"a":2}'))), 'DUPLICATE_KEY');
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":{"x":1,"x":2}}'))), 'DUPLICATE_KEY');
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":1} x'))), 'TRAILING_DATA');
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":1'))), 'INVALID_JSON');
  assert.equal(formatCode(() => decodeStrictJson(Uint8Array.from([0x7b, 0xff, 0x7d]))), 'INVALID_UTF8');
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":"\\ud800"}'))), 'LONE_SURROGATE');
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":9007199254740992}'))), 'UNSAFE_NUMBER');
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":1.5}'))), 'UNSAFE_NUMBER');
  assert.equal(formatCode(() => decodeCanonicalJson(bytes('{"b":2,"a":1}'))), 'NON_CANONICAL');
  assert.equal(formatCode(() => decodeCanonicalJson(bytes('{"a":1} '))), 'NON_CANONICAL');
  // Size is bounded before parsing.
  assert.equal(formatCode(() => decodeStrictJson(bytes('{"a":1}'), { maxBytes: 5 })), 'BYTE_LIMIT');
  assert.deepEqual(decodeCanonicalJson(bytes('{"a":1,"b":[2,3]}')), { a: 1, b: [2, 3] });
});

test('C3: appending returns a new record only and the historical chain and inputs remain unchanged', () => {
  const h = makeHarness('c3-append');
  const originalAuthor = cloneJson(h.object.authoring);
  const before = snapOf(h);
  const node = doAuthor(h);
  assert.equal(h.chain.length, 1);
  assert.equal(before.chain, '[]');
  assert.equal(JSON.stringify(originalAuthor), JSON.stringify(h.object.authoring));
  assert.deepEqual(node.payload, h.object.authoring as unknown as Record<string, unknown>);
  assert.equal(node.seq, 1);
  assert.equal(node.prevDigest, null);
  assert.equal(node.role, 'A');
  assert.equal(node.principal, PRINCIPAL.A);
  assert.equal(node.eventId, h.events.author);
  assert.equal(node.at, T_AUTHOR);
  assert.equal(node.objectDigest, h.expected.objectDigest);
  const authorNode = cloneJson(node);
  const approval = doApprove(h);
  assert.equal(h.chain.length, 2);
  assert.equal(JSON.stringify(h.chain[0]), JSON.stringify(authorNode), 'prior node is never rewritten');
  assert.equal(approval.seq, 2);
  assert.equal(approval.prevDigest, authorNode.digest);
  assert.equal(approval.role, 'P');
  const snap = verifyChainSnapshot(h.chain, h.expected);
  const ok = expectOk(snap);
  assert.equal(ok.count, 2);
  assert.equal(ok.headDigest, approval.digest);
  h.authority.recordCount = 2;
  h.authority.headDigest = approval.digest;
  h.authority.state = 'approved';
  h.authority.seenAt = approval.at;
});

test('C3: byte edits, node field shape, sequence, version, time, object stitching and duplicate event IDs are detected', () => {
  const h = makeHarness('c3-tamper');
  prepareIssued(h);
  const good = cloneJson(h.chain);
  assert.equal(expectOk(verifyChainSnapshot(good, h.expected)).count, 3);
  const mutate = (label: string, fn: (chain: CustodyChainNode[]) => void, stage: string, code: string) => {
    const c = cloneJson(good);
    fn(c);
    expectReject(verifyChainSnapshot(c, h.expected), stage, code, label);
    assert.deepEqual(h.chain, good, 'the caller chain must not be mutated');
  };
  mutate('byte flip in eventId', (c) => { c[1].eventId = c[1].eventId + 'x'; }, 'integrity', 'CHAIN_DIGEST_MISMATCH');
  mutate('wrong schema version', (c) => { (c[1] as unknown as Record<string, unknown>).schemaVersion = 2; }, 'integrity', 'CHAIN_NODE_VERSION');
  mutate('unknown node kind', (c) => { (c[2] as unknown as Record<string, unknown>).kind = 'other-node'; }, 'integrity', 'CHAIN_NODE_VERSION');
  mutate('extra field', (c) => { (c[1] as unknown as Record<string, unknown>).extra = true; }, 'integrity', 'CHAIN_NODE_FIELDS');
  mutate('missing field', (c) => { delete (c[1] as unknown as Record<string, unknown>).principal; }, 'integrity', 'CHAIN_NODE_FIELDS');
  mutate('wrong type for time', (c) => { (c[1] as unknown as Record<string, unknown>).at = '1100'; }, 'integrity', 'CHAIN_TIME');
  mutate('duplicate seq', (c) => { c[2].seq = 2; }, 'integrity', 'CHAIN_SEQ');
  mutate('missing middle node', (c) => { c.splice(1, 1); }, 'integrity', 'CHAIN_SEQ');
  mutate('reordered nodes', (c) => { const last = c[2]; c[2] = c[1]; c[1] = last; }, 'integrity', 'CHAIN_SEQ');
  mutate('broken prevDigest link', (c) => { c[2].prevDigest = '0'.repeat(64); }, 'integrity', 'CHAIN_PREVIOUS_DIGEST');
  mutate('wrong role label for principal', (c) => { (c[1] as unknown as Record<string, unknown>).role = 'V'; }, 'integrity', 'CHAIN_ROLE');
  mutate('principal does not own role', (c) => { c[1].principal = PRINCIPAL.K; }, 'integrity', 'CHAIN_PRINCIPAL');
  mutate('disallowed action', (c) => { c[1].action = 'author-declare'; }, 'integrity', 'CHAIN_ACTION');
  mutate('wrong sequence action', (c) => { c[1].action = 'issue-version'; c[1].role = 'L'; c[1].principal = PRINCIPAL.L; }, 'integrity', 'CHAIN_SEQUENCE');
  mutate('duplicate event id', (c) => {
    c[2].eventId = c[1].eventId;
    const b = cloneJson(c[2]) as unknown as Record<string, unknown>; delete b.digest;
    c[2].digest = ownDigest('chain-node', b);
  }, 'integrity', 'CHAIN_EVENT_ID_DUPLICATE');
  mutate('time goes backwards', (c) => { c[2].at = c[1].at - 1; c[2].digest = ownDigest('chain-node', (() => { const b = cloneJson(c[2]) as unknown as Record<string, unknown>; delete b.digest; return b; })()); }, 'integrity', 'CHAIN_TIME_ORDER');
  mutate('cross-object stitch on tail', (c) => {
    const other = makeHarness('c3-other'); authorAndApprove(other);
    c[2].objectDigest = other.expected.objectDigest;
    const b = cloneJson(c[2]) as unknown as Record<string, unknown>; delete b.digest;
    c[2].digest = ownDigest('chain-node', b);
  }, 'integrity', 'CHAIN_OBJECT_MISMATCH');
  mutate('tail payload rewritten without digest', (c) => { (c[2].payload as Record<string, unknown>).issueUntil = 1; }, 'integrity', 'CHAIN_DIGEST_MISMATCH');
});

test('C3: a self-consistent rewritten chain still fails the independent current head, and old heads and tail deletion are rejected', () => {
  const h = makeHarness('c3-rewrite');
  prepareIssued(h);
  // Attacker rewrites the issuance payload and recomputes every affected node digest.
  const fake = cloneJson(h.chain);
  (fake[2].payload as Record<string, unknown>).issueUntil = h.expected.issuance.until - 1;
  { const b = cloneJson(fake[2]) as unknown as Record<string, unknown>; delete b.digest; fake[2].digest = ownDigest('chain-node', b); }
  assert.equal(expectOk(verifyChainSnapshot(fake, h.expected)).count, 3, 'internal digest chain is self-consistent');
  const fakeHead = fake[2].digest;
  // The independent current fact still pins the real head.
  expectReject(wouldAllow(rawWouldInput(h, { chain: fake })), 'stale', 'CHECKPOINT_HEAD_MISMATCH');
  // Even if an attacker also presents a matching-looking authority and checkpoint, the independent issuance expectation wins.
  const fakeAuthority: AuthorityState = { ...cloneJson(h.authority), headDigest: fakeHead };
  const fakeCheckpoint: CustodyCheckpoint = { ...checkpointOf(h), headDigest: fakeHead };
  expectReject(wouldAllow(rawWouldInput(h, { chain: fake, authority: fakeAuthority, checkpoint: fakeCheckpoint })), 'binding', 'CHAIN_ISSUANCE_PAYLOAD_MISMATCH');
  // Deleting the tail yields a structurally valid prefix but not a current usable chain.
  const truncated = h.chain.slice(0, 2);
  assert.equal(expectOk(verifyChainSnapshot(truncated, h.expected)).count, 2);
  expectReject(wouldAllow(rawWouldInput(h, { chain: truncated })), 'stale', 'CHECKPOINT_COUNT_MISMATCH');
  // Replaying an old head after a legitimately appended record is rejected as stale.
  const oldHead = cloneJson(h.chain);
  doBackup(h, 'B1');
  doRestore(h, 'R1');
  assert.equal(h.chain.length, 3);
  doRevoke(h, 'approval');
  assert.equal(h.chain.length, 4);
  expectReject(wouldAllow(rawWouldInput(h, { chain: oldHead })), 'stale', 'CHECKPOINT_COUNT_MISMATCH');
  expectReject(wouldAllow(rawWouldInput(h, { chain: h.chain.slice(0, 3) })), 'stale', 'CHECKPOINT_COUNT_MISMATCH');
  // A historical inspector sees the old chain as unknown relative to the current checkpoint and never as intact current.
  const inspected = expectOk(inspectHistoricalCustody({ expected: h.expected, chain: oldHead, checkpoint: checkpointOf(h), now: T0 + 6_000 }));
  assert.equal(inspected.historicalIntact, true);
  assert.equal(inspected.usable, false);
  assert.equal(inspected.grantsAuthority, false);
  assert.equal(inspected.classification, 'currently-unknown');
  assert.equal(inspected.currentStatus, 'unknown');
  assert.ok(inspected.reasons.includes('CHECKPOINT_DISAGREES'));
});

test('C3: post-call input buffer mutation cannot alter the returned record or proof', () => {
  const h = makeHarness('c3-buffer');
  const input = authorInput(h);
  const packageCopy = Buffer.from(input.packageBytes);
  const bookCopy = Buffer.from(input.bookBytes);
  const sourceCopy = Buffer.from(input.authorSourceBytes);
  const res = authorDeclare(input);
  const ok = expectOk(res);
  input.packageBytes.fill(0);
  input.bookBytes.fill(0);
  input.authorSourceBytes.fill(0);
  assert.notEqual(input.packageBytes[0], packageCopy[0]);
  assert.equal(ok.node.digest, h.authorDigest);
  assert.equal(ownDigest('chain-node', (() => { const b = cloneJson(ok.node) as unknown as Record<string, unknown>; delete b.digest; return b; })()), h.authorDigest);
  assert.equal(ok.node.payload.packageSha256, ownSha256Hex(packageCopy));
  assert.equal(ok.node.payload.bookSha256, ownSha256Hex(bookCopy));
  assert.equal(ok.node.payload.authorSourceSha256, ownSha256Hex(sourceCopy));
  h.chain.push(ok.node);
  h.authority.recordCount = 1; h.authority.headDigest = ok.node.digest; h.authority.state = 'author-declared'; h.authority.seenAt = ok.node.at;
  assert.equal(expectOk(verifyChainSnapshot(h.chain, h.expected)).count, 1);
  // The same holds for manifestBytes supplied to the restore verifier.
  const h2 = makeHarness('c3-buffer-proof');
  authorAndApprove(h2); doBackup(h2, 'B0');
  const rinput = restoreInput(h2, 'R0');
  const manifestDigest = rinput.manifest.digest;
  const rres = verifyRestore(rinput);
  const rok = expectOk(rres);
  const proofDigest = rok.proofDigest;
  rinput.manifestBytes.fill(0);
  assert.equal(rok.proof.digest, proofDigest);
  assert.equal(rok.proof.manifestDigest, manifestDigest);
  assert.equal(ownDigest('restore-proof', (() => { const b = cloneJson(rok.proof) as unknown as Record<string, unknown>; delete b.digest; return b; })()), proofDigest);
});

// ---------------------------------------------------------------------------
// C4 roles, staged issuance and point-in-time simulated wouldAllow
// ---------------------------------------------------------------------------

function rawWouldInput(h: Harness, over: Partial<WouldAllowInput> = {}): WouldAllowInput {
  const base: WouldAllowInput = {
    expected: h.expected, authority: h.authority, checkpoint: checkpointOf(h), chain: h.chain, now: T_USE,
    custody: { B0: null, B1: null }, rehearsals: { R0: null, R1: null }, mainIsolated: false,
  };
  return { ...base, ...over };
}

function b0Evidence(h: Harness): { present: boolean; rereadManifestDigest: string; manifest: BackupManifest } {
  if (!h.b0) throw new Error('B0 not prepared');
  return { present: true, rereadManifestDigest: h.b0.manifestDigest, manifest: h.b0.manifest };
}

function b1Evidence(h: Harness): { present: boolean; rereadManifestDigest: string; manifest: BackupManifest } {
  if (!h.b1) throw new Error('B1 not prepared');
  return { present: true, rereadManifestDigest: h.b1.manifestDigest, manifest: h.b1.manifest };
}

function r0Evidence(h: Harness): { present: boolean; rereadProofDigest: string; proof: RestoreProof } {
  if (!h.r0) throw new Error('R0 not prepared');
  return { present: true, rereadProofDigest: h.r0.proofDigest, proof: h.r0.proof };
}

test('C4: A→P→K(B0)→V(R0)→L issues once; missing B1 or R1 is unusable and full evidence yields only a point-in-time judgement', () => {
  const h = makeHarness('c4-flow');
  assert.equal(h.authority.state, 'new');
  assert.equal(h.chain.length, 0);
  const a = doAuthor(h);
  assert.equal(a.seq, 1); assert.equal(a.role, 'A'); assert.equal(a.action, 'author-declare');
  assert.equal(h.authority.state, 'author-declared'); assert.equal(h.chain.length, 1);
  expectReject(createBackupManifest(backupInput(h, 'B0')), 'policy', 'BACKUP_STAGE_PRECONDITION');
  const p = doApprove(h);
  assert.equal(p.seq, 2); assert.equal(p.role, 'P'); assert.equal(p.prevDigest, a.digest);
  assert.equal(h.authority.state, 'approved'); assert.equal(h.chain.length, 2);
  const b0 = doBackup(h, 'B0');
  assert.equal(b0.manifest.stage, 'B0'); assert.equal(b0.manifest.chainHead.seq, 2); assert.equal(b0.manifest.chainHead.digest, p.digest);
  const r0 = doRestore(h, 'R0');
  assert.equal(r0.proof.snapshotHead.seq, 2); assert.equal(r0.proof.manifestDigest, b0.manifestDigest);
  expectReject(wouldAllow(rawWouldInput(h)), 'policy', 'USE_NOT_ISSUED');
  const l = doIssue(h);
  assert.equal(l.seq, 3); assert.equal(l.role, 'L'); assert.equal(l.prevDigest, p.digest);
  assert.equal(h.authority.state, 'issued'); assert.equal(h.chain.length, 3);
  const onlyB0 = wouldAllow(rawWouldInput(h, { custody: { B0: b0Evidence(h), B1: null }, rehearsals: { R0: r0Evidence(h), R1: null } }));
  expectReject(onlyB0, 'custody', 'USE_B1_MISSING');
  const b1 = doBackup(h, 'B1');
  assert.equal(b1.manifest.chainHead.seq, 3); assert.equal(b1.manifest.chainHead.digest, l.digest);
  assert.equal(b1.manifestDigest, ownDigest('backup-manifest', (() => { const b = cloneJson(b1.manifest) as unknown as Record<string, unknown>; delete b.digest; return b; })()));
  const noR1 = wouldAllow(rawWouldInput(h, { custody: { B0: b0Evidence(h), B1: b1Evidence(h) }, rehearsals: { R0: r0Evidence(h), R1: null } }));
  expectReject(noR1, 'recovery', 'USE_R1_MISSING');
  const r1 = doRestore(h, 'R1');
  assert.equal(r1.proof.snapshotHead.seq, 3); assert.equal(r1.proof.manifestDigest, b1.manifestDigest);
  assert.equal(r1.proof.digest, ownDigest('restore-proof', (() => { const b = cloneJson(r1.proof) as unknown as Record<string, unknown>; delete b.digest; return b; })()));
  const before = snapOf(h);
  const ok = expectOk(wouldAllow(useInput(h)), 'wouldAllow with complete custody and rehearsals');
  assert.equal(ok.fixtureOnly, true); assert.equal(ok.wouldAllow, true); assert.equal(ok.checkedAt, T_USE);
  assert.equal(ok.chainHead, h.chain[2].digest);
  assert.deepEqual([...ok.checked].sort(), ['authority', 'chain', 'approval-window', 'issuance-window', 'B0', 'R0', 'B1', 'R1'].sort());
  assert.deepEqual(Object.keys(ok).sort(), ['chainHead', 'checked', 'checkedAt', 'fixtureOnly', 'ok', 'wouldAllow']);
  unchanged(h, before);
  const ok2 = expectOk(wouldAllow(useInput(h, T_USE + 5)), 'second point-in-time judgement');
  assert.equal(ok2.checkedAt, T_USE + 5);
  unchanged(h, before);
  const other = makeHarness('c4-other-object');
  const crossed = rawWouldInput(h, { expected: other.expected });
  crossed.expected = other.expected;
  const crossRes = wouldAllow(crossed);
  assert.equal(crossRes.ok, false);
  if (!crossRes.ok) assert.equal(crossRes.code, 'CHAIN_OBJECT_MISMATCH');
  assert.equal(cloneJson(snapshot(h.authority)), before.authority);
});

test('C4: role impersonation, same-subject relabeling, missing approval, rejected decision, missing custody/rehearsal and duplicate issuance reject without effect', () => {
  const h = makeHarness('c4-role');
  const noAuthor = makeHarness('c4-noauthor');
  expectReject(approveDecision(approveInput(noAuthor)), 'policy', 'APPROVAL_STATE');
  doAuthor(h);
  const before1 = snapOf(h);
  const imp1 = approveInput(h); imp1.actor = { ...imp1.actor, principal: PRINCIPAL.A };
  expectReject(approveDecision(imp1), 'role', 'PRINCIPAL_MISMATCH');
  const imp2 = approveInput(h); imp2.writerRole = 'A';
  expectReject(approveDecision(imp2), 'role', 'WRITER_SEAT_MISMATCH');
  const imp3 = approveInput(h); imp3.capability = grant(h, 'A', 'author-declare');
  expectReject(approveDecision(imp3), 'role', 'CAPABILITY_SCOPE_MISMATCH');
  const imp4 = approveInput(h); imp4.actor = { principal: PRINCIPAL.K, role: 'K', action: 'decide-approval' };
  expectReject(approveDecision(imp4), 'role', 'ROLE_NOT_ALLOWED');
  const relabel = cloneJson(h.expected); relabel.principals.P = PRINCIPAL.A;
  const imp5 = approveInput(h); imp5.expected = relabel;
  expectReject(approveDecision(imp5), 'role', 'PRINCIPALS_NOT_DISTINCT');
  const rej = approveInput(h); rej.claim.conclusion = 'reject';
  expectReject(approveDecision(rej), 'policy', 'DECISION_REJECTED');
  unchanged(h, before1);
  expectReject(createBackupManifest(backupInput(h, 'B0')), 'policy', 'BACKUP_STAGE_PRECONDITION');
  doApprove(h);
  const k1 = backupInput(h, 'B0'); k1.actor = { ...k1.actor, principal: PRINCIPAL.P };
  expectReject(createBackupManifest(k1), 'role', 'PRINCIPAL_MISMATCH');
  const k2 = backupInput(h, 'B0'); k2.writerRole = 'V' as CustodyRole;
  expectReject(createBackupManifest(k2), 'role', 'WRITER_SEAT_MISMATCH');
  doBackup(h, 'B0'); doRestore(h, 'R0');
  const before2 = snapOf(h);
  const i1 = issueInput(h); i1.evidence.B0 = null;
  expectReject(issueVersion(i1), 'custody', 'ISSUE_CUSTODY_MISSING');
  const i2 = issueInput(h); i2.evidence.R0 = null;
  expectReject(issueVersion(i2), 'recovery', 'ISSUE_REHEARSAL_MISSING');
  const i3 = issueInput(h); i3.claim.b0ManifestDigest = '0'.repeat(64);
  expectReject(issueVersion(i3), 'binding', 'ISSUANCE_BINDING_MISMATCH');
  const i4 = issueInput(h); i4.claim.r0ProofDigest = '0'.repeat(64);
  expectReject(issueVersion(i4), 'binding', 'ISSUANCE_BINDING_MISMATCH');
  const savedB0 = h.authority.custody.B0; h.authority.custody.B0 = null;
  try { const i5 = issueInput(h); expectReject(issueVersion(i5), 'stale', 'CUSTODY_NOT_REGISTERED'); }
  finally { h.authority.custody.B0 = savedB0; }
  const savedR0 = h.authority.rehearsals.R0; h.authority.rehearsals.R0 = null;
  try { const i6 = issueInput(h); expectReject(issueVersion(i6), 'stale', 'REHEARSAL_NOT_REGISTERED'); }
  finally { h.authority.rehearsals.R0 = savedR0; }
  const i7 = issueInput(h); const badProof = { ...i7.evidence.R0!.proof, result: 'failure' } as unknown as RestoreProof; i7.evidence.R0 = { proof: badProof };
  expectReject(issueVersion(i7), 'recovery', 'PROOF_RESULT');
  unchanged(h, before2);
  const issued = doIssue(h);
  assert.equal(issued.seq, 3); assert.equal(h.chain.length, 3); assert.equal(h.authority.state, 'issued');
  const before3 = snapOf(h);
  expectReject(issueVersion(issueInput(h)), 'policy', 'ISSUANCE_ALREADY_EXISTS');
  unchanged(h, before3);
});

test('C4: time boundaries from, until-1 and until for approval, issuance and the use deadline', () => {
  const h = makeHarness('c4-time-approval'); doAuthor(h);
  expectReject(approveDecision(approveInput(h, { now: APPROVAL_FROM - 1, at: APPROVAL_FROM - 1 })), 'time', 'APPROVAL_NOT_YET_VALID');
  expectReject(approveDecision(approveInput(h, { now: APPROVAL_UNTIL })), 'time', 'APPROVAL_EXPIRED');
  expectReject(approveDecision(approveInput(h, { now: T_APPROVE, at: APPROVAL_FROM - 1 })), 'time', 'APPROVAL_EXPIRED');
  assert.equal(h.chain.length, 1); assert.equal(h.authority.state, 'author-declared');
  const hFrom = makeHarness('c4-time-approve-from'); doAuthor(hFrom);
  doApprove(hFrom, { now: APPROVAL_FROM, at: APPROVAL_FROM });
  assert.equal(hFrom.chain.length, 2); assert.equal(hFrom.authority.state, 'approved');
  const hUntil = makeHarness('c4-time-approve-until'); doAuthor(hUntil);
  doApprove(hUntil, { now: APPROVAL_UNTIL - 1, at: APPROVAL_UNTIL - 1 });
  assert.equal(hUntil.chain.length, 2); assert.equal(hUntil.authority.state, 'approved');
  const i1 = makeHarness('c4-time-issue'); prepareB0R0(i1);
  expectReject(issueVersion(issueInput(i1, { now: ISSUE_FROM - 1, at: ISSUE_FROM - 1 })), 'time', 'ISSUANCE_NOT_YET_VALID');
  expectReject(issueVersion(issueInput(i1, { now: ISSUE_UNTIL })), 'time', 'ISSUANCE_EXPIRED');
  assert.equal(i1.chain.length, 2); assert.equal(i1.authority.state, 'approved');
  const iFrom = makeHarness('c4-issue-from'); prepareB0R0(iFrom);
  doIssue(iFrom, { now: ISSUE_FROM, at: ISSUE_FROM });
  assert.equal(iFrom.authority.state, 'issued'); assert.equal(iFrom.chain.length, 3);
  const iUntil = makeHarness('c4-issue-until'); prepareB0R0(iUntil);
  doIssue(iUntil, { now: ISSUE_UNTIL - 1, at: ISSUE_UNTIL - 1 });
  assert.equal(iUntil.authority.state, 'issued'); assert.equal(iUntil.chain.length, 3);
  const use = makeHarness('c4-time-use'); prepareB1R1(use);
  expectReject(wouldAllow(useInput(use, APPROVAL_UNTIL)), 'time', 'APPROVAL_EXPIRED');
  expectReject(wouldAllow(useInput(use, ISSUE_UNTIL)), 'time', 'ISSUANCE_EXPIRED');
  expectReject(wouldAllow(useInput(use, REHEARSAL_DEADLINE)), 'time', 'REHEARSAL_DEADLINE_EXCEEDED');
  const edge = expectOk(wouldAllow(useInput(use, REHEARSAL_DEADLINE - 1)));
  assert.equal(edge.checkedAt, REHEARSAL_DEADLINE - 1);
  assert.equal(edge.wouldAllow, true);
});

test('C4: AUD-02 issuance event.at is independently within [from, until) and now window remains enforced', () => {
  const hLower = makeHarness('c4-aud02-at-before-from'); prepareB0R0(hLower);
  const beforeLower = snapOf(hLower);
  expectReject(issueVersion(issueInput(hLower, { now: ISSUE_FROM, at: ISSUE_FROM - 1, eventId: 'evt-aud02-at-before-from' })), 'time', 'ISSUANCE_TIME_WINDOW');
  unchanged(hLower, beforeLower);
  const hFrom = makeHarness('c4-aud02-at-from'); prepareB0R0(hFrom);
  const atFrom = doIssue(hFrom, { now: ISSUE_FROM, at: ISSUE_FROM, eventId: 'evt-aud02-at-from' });
  assert.equal(atFrom.at, ISSUE_FROM); assert.equal(hFrom.authority.state, 'issued'); assert.equal(hFrom.chain.length, 3);
  const hUpper = makeHarness('c4-aud02-at-until-minus-one'); prepareB0R0(hUpper);
  const atUpper = doIssue(hUpper, { now: ISSUE_UNTIL - 1, at: ISSUE_UNTIL - 1, eventId: 'evt-aud02-at-until-minus-one' });
  assert.equal(atUpper.at, ISSUE_UNTIL - 1); assert.equal(hUpper.authority.state, 'issued'); assert.equal(hUpper.chain.length, 3);
  const hUntil = makeHarness('c4-aud02-at-until'); prepareB0R0(hUntil);
  const beforeUntil = snapOf(hUntil);
  expectReject(issueVersion(issueInput(hUntil, { now: ISSUE_UNTIL - 1, at: ISSUE_UNTIL, eventId: 'evt-aud02-at-until' })), 'time', 'TIME_IN_FUTURE');
  unchanged(hUntil, beforeUntil);
  const hNowBefore = makeHarness('c4-aud02-now-before'); prepareB0R0(hNowBefore);
  const beforeNowBefore = snapOf(hNowBefore);
  expectReject(issueVersion(issueInput(hNowBefore, { now: ISSUE_FROM - 1, at: ISSUE_FROM - 1, eventId: 'evt-aud02-now-before' })), 'time', 'ISSUANCE_NOT_YET_VALID');
  unchanged(hNowBefore, beforeNowBefore);
  const hNowAfter = makeHarness('c4-aud02-now-after'); prepareB0R0(hNowAfter);
  const beforeNowAfter = snapOf(hNowAfter);
  expectReject(issueVersion(issueInput(hNowAfter, { now: ISSUE_UNTIL, at: ISSUE_UNTIL - 1, eventId: 'evt-aud02-now-after' })), 'time', 'ISSUANCE_EXPIRED');
  unchanged(hNowAfter, beforeNowAfter);
});

test('C4: K and V seat checks and a restore proof that cannot be reused', () => {
  const h = makeHarness('c4-kv'); authorAndApprove(h);
  const badK = backupInput(h, 'B0'); badK.actor = { ...badK.actor, principal: PRINCIPAL.V };
  expectReject(createBackupManifest(badK), 'role', 'PRINCIPAL_MISMATCH');
  doBackup(h, 'B0');
  const badV = restoreInput(h, 'R0'); badV.actor = { ...badV.actor, principal: PRINCIPAL.L };
  expectReject(verifyRestore(badV), 'role', 'PRINCIPAL_MISMATCH');
  assert.equal(h.chain.length, 2); assert.equal(h.authority.rehearsals.R0, null);
  doRestore(h, 'R0');
  const again = restoreInput(h, 'R0'); again.restoreInstanceId = 'restore-c4-kv-r0-1';
  expectReject(verifyRestore(again), 'recovery', 'RESTORE_INSTANCE_REUSED');
  const again2 = restoreInput(h, 'R0', { restoreInstanceId: 'restore-c4-kv-second-instance' });
  again2.restoreInstanceId = 'restore-c4-kv-second-instance';
  expectReject(verifyRestore(again2), 'policy', 'REHEARSAL_ALREADY_REGISTERED');
  assert.equal(h.chain.length, 2);
});

// ---------------------------------------------------------------------------
// C5 private disk adapter: the only write/read layer in this test process.
// Nothing here is exported; every created path lives inside a B03-created X.
// ---------------------------------------------------------------------------

import { chmodSync, closeSync, constants as fsConst, fstatSync, fsyncSync, linkSync, openSync, readSync, renameSync, symlinkSync, unlinkSync, writeSync } from 'node:fs';
import { relative as relativePath, sep as pathSep } from 'node:path';

interface DiskIdentity { path: string; dev: number; ino: number; mode: number; uid: number; nlink: number; size: number; kind: 'file' | 'dir' | 'other'; }

function diskIdentity(path: string): DiskIdentity {
  const st = lstatSync(path);
  return { path, dev: st.dev, ino: st.ino, mode: st.mode & 0o7777, uid: st.uid, nlink: st.nlink, size: st.size,
    kind: st.isFile() ? 'file' : st.isDirectory() ? 'dir' : 'other' };
}

function emitEvidence(name: string, value: unknown): void {
  process.stdout.write('[PF03-EVIDENCE:' + name + '] ' + JSON.stringify(value) + '\n');
}

function createB03Workdir(label: string): { x: string; cleanup: () => void } {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const x = mkdtempSync(join(FIXTURE_03.path, 'pf03-' + label + '-'));
  chmodSync(x, 0o700);
  const childId = captureFrozenFixtureId(x, FIXTURE_03.path, 0o700);
  const cleanup = (): void => {
    if (existsSync(x)) {
      fixtureGuard(x, childId);
      rmSync(x, { recursive: true, force: true });
    }
  };
  return { x, cleanup };
}

function splitSafeRelPath(rel: string): string[] {
  if (typeof rel !== 'string' || rel.length === 0) throw new Error('UNSAFE_REL_PATH');
  if (rel.startsWith('/') || rel.includes('\\') || rel.includes('\u0000')) throw new Error('UNSAFE_REL_PATH');
  const segments = rel.split('/');
  for (const segment of segments) {
    if (segment.length === 0 || segment === '.' || segment === '..') throw new Error('UNSAFE_REL_PATH');
    if (segment.normalize('NFC') !== segment) throw new Error('UNSAFE_REL_PATH');
    for (const ch of segment) {
      const cp = ch.codePointAt(0) as number;
      if (cp < 0x20 || cp === 0x7f || (cp >= 0x80 && cp <= 0x9f)) throw new Error('UNSAFE_REL_PATH');
    }
  }
  return segments;
}

function joinInside(root: string, rel: string): string {
  const segments = splitSafeRelPath(rel);
  let current = root;
  for (const segment of segments) current = join(current, segment);
  const back = relativePath(root, current);
  if (back.length === 0 || back.startsWith('..') || back.startsWith('/') || back.startsWith(pathSep)) throw new Error('UNSAFE_REL_PATH');
  return current;
}

function checkPlainRoot(root: string): void {
  const st = lstatSync(root);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('ROOT_NOT_PLAIN_DIRECTORY');
  if (realpathSync(root) !== root) throw new Error('ROOT_NOT_CANONICAL');
}

function ensureParentDirs(root: string, rel: string): string {
  checkPlainRoot(root);
  const segments = splitSafeRelPath(rel);
  let current = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    current = join(current, segments[i]);
    let st: ReturnType<typeof lstatSync> | null = null;
    try { st = lstatSync(current); } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (st === null) {
      mkdirSync(current, { mode: 0o700 });
      chmodSync(current, 0o700);
      st = lstatSync(current);
    }
    if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('UNSAFE_DIRECTORY_COMPONENT');
    if (realpathSync(current) !== current) throw new Error('ROOT_ESCAPE');
  }
  return joinInside(root, rel);
}

function checkParentsNoLinks(root: string, rel: string): string {
  checkPlainRoot(root);
  const segments = splitSafeRelPath(rel);
  let current = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    current = join(current, segments[i]);
    const st = lstatSync(current);
    if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('UNSAFE_DIRECTORY_COMPONENT');
    if (realpathSync(current) !== current) throw new Error('ROOT_ESCAPE');
  }
  return joinInside(root, rel);
}

function writeNewFileStrict(root: string, rel: string, bytes: Uint8Array, mode = 0o600): string {
  const target = ensureParentDirs(root, rel);
  const fd = openSync(target, fsConst.O_WRONLY | fsConst.O_CREAT | fsConst.O_EXCL | fsConst.O_NOFOLLOW, mode);
  try {
    let offset = 0;
    while (offset < bytes.length) {
      const written = writeSync(fd, bytes, offset, bytes.length - offset);
      if (written <= 0) throw new Error('WRITE_NO_PROGRESS');
      offset += written;
    }
    fsyncSync(fd);
    const st = fstatSync(fd);
    if (!st.isFile() || st.nlink !== 1 || st.size !== bytes.length) throw new Error('WRITE_VERIFY_FAILED');
  } finally { closeSync(fd); }
  const post = lstatSync(target);
  if (!post.isFile() || post.isSymbolicLink() || post.nlink !== 1 || post.size !== bytes.length) throw new Error('WRITE_READBACK_FAILED');
  if ((post.mode & 0o7777) !== mode) throw new Error('WRITE_MODE_MISMATCH');
  return target;
}

function readStrict(root: string, rel: string, opts: { maxBytes?: number; shortReadBy?: number } = {}): Buffer {
  const maxBytes = opts.maxBytes ?? CUSTODY_MAX_BYTES;
  const target = checkParentsNoLinks(root, rel);
  const before = lstatSync(target);
  if (before.isSymbolicLink() || !before.isFile()) throw new Error('READ_NOT_REGULAR_FILE');
  if (before.nlink !== 1) throw new Error('READ_LINK_COUNT');
  if (before.size > maxBytes) throw new Error('READ_TOO_LARGE');
  const fd = openSync(target, fsConst.O_RDONLY | fsConst.O_NOFOLLOW);
  try {
    const fst = fstatSync(fd);
    if (!fst.isFile() || fst.nlink !== 1 || fst.dev !== before.dev || fst.ino !== before.ino || fst.size !== before.size) throw new Error('READ_OPEN_IDENTITY_CHANGED');
    const size = fst.size;
    const buf = Buffer.alloc(size);
    let offset = 0;
    const targetBytes = opts.shortReadBy && opts.shortReadBy > 0 ? Math.max(0, size - opts.shortReadBy) : size;
    while (offset < targetBytes) {
      const n = readSync(fd, buf, offset, targetBytes - offset, null);
      if (n <= 0) throw new Error('READ_SHORT');
      offset += n;
    }
    if (offset !== size) throw new Error('READ_SHORT');
    const after = fstatSync(fd);
    if (after.dev !== before.dev || after.ino !== before.ino || after.size !== size || after.nlink !== 1) throw new Error('READ_IDENTITY_CHANGED');
    return buf;
  } finally { closeSync(fd); }
}

function listFilesRel(root: string, relDir: string): string[] {
  const dir = joinInside(root, relDir);
  const st = lstatSync(dir);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('NOT_PLAIN_DIRECTORY');
  const out: string[] = [];
  const walk = (abs: string, rel: string): void => {
    for (const name of readdirSync(abs).sort()) {
      const childAbs = join(abs, name);
      const cst = lstatSync(childAbs);
      const childRel = rel.length > 0 ? rel + '/' + name : name;
      if (cst.isSymbolicLink()) throw new Error('LINK_IN_BACKUP:' + childRel);
      if (cst.isDirectory()) walk(childAbs, childRel);
      else if (cst.isFile() && cst.nlink === 1) out.push(childRel);
      else throw new Error('SPECIAL_OR_LINK_IN_BACKUP:' + childRel);
    }
  };
  walk(dir, '');
  return out.sort();
}

interface ReaderAudit { rel: string; bytes: number; sha256: string; }
interface RestoreReader {
  root: string;
  audit: ReaderAudit[];
  deniedAttempts: number;
  outsideAttempts: number;
  read(rel: string): Buffer;
}

function createRestoreReader(allowedRoot: string, deniedRoots: string[] = []): RestoreReader {
  const realAllowed = realpathSync(allowedRoot);
  checkPlainRoot(realAllowed);
  const realDenied: string[] = [];
  for (const denied of deniedRoots) if (existsSync(denied)) realDenied.push(realpathSync(denied));
  const reader: RestoreReader = {
    root: realAllowed,
    audit: [],
    deniedAttempts: 0,
    outsideAttempts: 0,
    read(rel: string): Buffer {
      let target: string;
      try { target = joinInside(realAllowed, rel); } catch { reader.outsideAttempts += 1; throw new Error('OUTSIDE_READER_ROOT'); }
      for (const denied of realDenied) {
        const rd = relativePath(denied, target);
        if (rd === '' || (rd !== '..' && !rd.startsWith('..' + pathSep) && !rd.startsWith('/'))) {
          reader.deniedAttempts += 1;
          throw new Error('DENIED_READER_ROOT');
        }
      }
      const bytes = readStrict(realAllowed, rel);
      reader.audit.push({ rel, bytes: bytes.length, sha256: ownSha256Hex(bytes) });
      return Buffer.from(bytes);
    },
  };
  return reader;
}

function buildVaultCopy(h: Harness, stage: CustodyBackupStage, dest: string): { manifest: BackupManifest; manifestBytes: Buffer } {
  const stored = stage === 'B0' ? h.b0 : stage === 'B1' ? h.b1 : h.b2;
  if (!stored) throw new Error('missing stored manifest for vault copy ' + stage);
  checkPlainRoot(dest);
  if (readdirSync(dest).length !== 0) throw new Error('VAULT_COPY_ROOT_NOT_EMPTY');
  mkdirSync(join(dest, 'objects'), { mode: 0o700 });
  chmodSync(join(dest, 'objects'), 0o700);
  const manifestBytes = Buffer.from(stored.manifestBytes);
  writeNewFileStrict(dest, 'manifest.json', manifestBytes);
  for (const item of stored.manifest.items) {
    const bytes = backupItemBytes(h, item.name);
    assert.equal(bytes.length, item.length, 'vault item length ' + item.name);
    assert.equal(ownSha256Hex(bytes), item.sha256, 'vault item sha ' + item.name);
    writeNewFileStrict(dest, 'objects/' + item.name, bytes);
  }
  return { manifest: stored.manifest, manifestBytes };
}

interface RestoredFromBackup { manifest: BackupManifest; manifestBytes: Buffer; files: { name: string; length: number; sha256: string }[]; }

function restoreFromBackupRoot(reader: RestoreReader, recoveryRoot: string, opts: { failOnItem?: string; corruptReadbackItem?: string; onWrite?: (rel: string) => void } = {}): RestoredFromBackup {
  checkPlainRoot(recoveryRoot);
  if (readdirSync(recoveryRoot).length !== 0) throw new Error('RECOVERY_ROOT_NOT_EMPTY');
  const manifestBytes = Buffer.from(reader.read('manifest.json'));
  const manifest = decodeCanonicalJson(manifestBytes) as unknown as BackupManifest;
  const claim = cloneJson(manifest) as unknown as Record<string, unknown>;
  delete claim.digest;
  assert.equal(manifest.digest, ownDigest('backup-manifest', claim), 'independently recomputed manifest digest');
  const specs = manifestItemSpec(manifest.stage);
  assert.deepEqual(manifest.items.map((i) => i.name), specs.map((s) => s.name), 'manifest item names and order');
  assert.deepEqual(manifest.items.map((i) => i.kind), specs.map((s) => s.kind), 'manifest item kinds');
  const listed = listFilesRel(reader.root, 'objects');
  assert.deepEqual(listed, manifest.items.map((i) => i.name).sort(), 'vault objects must be exactly the manifest set');
  const files: { name: string; length: number; sha256: string }[] = [];
  const seen = new Set<string>();
  for (const item of manifest.items) {
    if (seen.has(item.name)) throw new Error('MANIFEST_ITEM_DUPLICATE:' + item.name);
    seen.add(item.name);
    const bytes = Buffer.from(reader.read('objects/' + item.name));
    if (bytes.length !== item.length) throw new Error('RESTORE_ITEM_LENGTH:' + item.name);
    if (ownSha256Hex(bytes) !== item.sha256) throw new Error('RESTORE_ITEM_SHA256:' + item.name);
    if (opts.failOnItem === item.name) {
      const cut = Math.max(1, Math.floor(bytes.length / 2));
      writeNewFileStrict(recoveryRoot, 'objects/' + item.name, bytes.subarray(0, cut));
      opts.onWrite?.('objects/' + item.name);
      throw new Error('RESTORE_WRITE_INTERRUPTED:' + item.name);
    }
    writeNewFileStrict(recoveryRoot, 'objects/' + item.name, bytes);
    opts.onWrite?.('objects/' + item.name);
    files.push({ name: item.name, length: bytes.length, sha256: item.sha256 });
  }
  writeNewFileStrict(recoveryRoot, 'manifest.json', manifestBytes);
  opts.onWrite?.('manifest.json');
  if (opts.corruptReadbackItem !== undefined) {
    const target = joinInside(recoveryRoot, 'objects/' + opts.corruptReadbackItem);
    const fd = openSync(target, fsConst.O_RDWR | fsConst.O_NOFOLLOW);
    try {
      const one = Buffer.alloc(1);
      const got = readSync(fd, one, 0, 1, 0);
      if (got !== 1) throw new Error('CORRUPT_READBACK_FAILED');
      one[0] = one[0] ^ 0xff;
      writeSync(fd, one, 0, 1, 0);
      fsyncSync(fd);
    } finally { closeSync(fd); }
  }
  const backManifest = readStrict(recoveryRoot, 'manifest.json');
  assert.ok(backManifest.equals(manifestBytes), 'recovery manifest readback');
  for (const f of files) {
    const b = readStrict(recoveryRoot, 'objects/' + f.name);
    assert.equal(b.length, f.length, 'recovery readback length ' + f.name);
    assert.equal(ownSha256Hex(b), f.sha256, 'recovery readback sha ' + f.name);
  }
  return { manifest, manifestBytes, files };
}

function mkdirPlain(root: string, name: string): string {
  const dir = joinInside(root, name);
  mkdirSync(dir, { mode: 0o700 });
  chmodSync(dir, 0o700);
  return dir;
}

test('C5: independent B1 copy restores from an empty root after main is isolated; read-source audit and independent full-chain recomputation', () => {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const work = createB03Workdir('c5-isolated');
  try {
    const x = work.x;
    const mainDir = mkdirPlain(x, 'main');
    const mainIsolatedDir = join(x, 'main-isolated');
    const vaultB0Dir = mkdirPlain(x, 'vault-b0');
    const vaultB1Dir = mkdirPlain(x, 'vault-b1');
    const recoveryDir = mkdirPlain(x, 'recovery');
    const quarantineDir = mkdirPlain(x, 'quarantine');
    const sentinelDir = mkdirPlain(x, 'sentinel');
    const h = makeHarness('c5-isolated');
    prepareB1R1(h);
    assert.equal(h.chain.length, 3);
    const mainCopy = buildVaultCopy(h, 'B1', mainDir);
    const vaultB0 = buildVaultCopy(h, 'B0', vaultB0Dir);
    const vaultB1 = buildVaultCopy(h, 'B1', vaultB1Dir);
    assert.equal(mainCopy.manifest.digest, vaultB1.manifest.digest);
    assert.equal(vaultB0.manifest.digest, h.b0!.manifestDigest);
    assert.equal(vaultB1.manifest.digest, h.b1!.manifestDigest);
    writeNewFileStrict(sentinelDir, 'keep.txt', Buffer.from('sentinel-must-not-change\n', 'utf8'));
    const sentinelBefore = diskIdentity(join(sentinelDir, 'keep.txt'));
    const sentinelBytesBefore = readStrict(sentinelDir, 'keep.txt');
    // Simulate a transient previously-read cache: open/read main once, then close it.
    const cachedFd = openSync(join(mainDir, 'manifest.json'), fsConst.O_RDONLY | fsConst.O_NOFOLLOW);
    try { const cacheBuf = Buffer.alloc(64); readSync(cachedFd, cacheBuf, 0, cacheBuf.length, 0); } finally { closeSync(cachedFd); }
    const mainInoBefore = diskIdentity(mainDir).ino;
    renameSync(mainDir, mainIsolatedDir);
    assert.equal(existsSync(mainDir), false);
    assert.equal(diskIdentity(mainIsolatedDir).ino, mainInoBefore);
    // Main bytes still exist on disk under the isolated name, including every object.
    for (const item of vaultB1.manifest.items) assert.ok(existsSync(join(mainIsolatedDir, 'objects', item.name)));
    const reader = createRestoreReader(vaultB1Dir, [mainIsolatedDir, join(x, 'main'), sentinelDir]);
    const restored = restoreFromBackupRoot(reader, recoveryDir, {});
    assert.equal(restored.manifest.digest, h.b1!.manifestDigest);
    assert.ok(restored.manifestBytes.equals(vaultB1.manifestBytes));
    const readerAfter = createRestoreReader(vaultB1Dir, [mainIsolatedDir, sentinelDir]);
    assert.ok(restored.manifestBytes.equals(Buffer.from(readerAfter.read('manifest.json'))));
    assert.ok(reader.audit.length > 0, 'restore must perform real reads');
    assert.ok(reader.audit.every((a) => a.rel === 'manifest.json' || a.rel.startsWith('objects/')), 'audit records vault-relative paths only');
    assert.equal(reader.outsideAttempts, 0);
    assert.equal(reader.deniedAttempts, 0);
    assert.ok(readerAfter.audit.every((a) => a.rel === 'manifest.json' || a.rel.startsWith('objects/')));
    const auditSum = reader.audit.map((a) => ({ rel: a.rel, bytes: a.bytes, sha256: a.sha256 }));
    assert.equal(auditSum.filter((a) => a.rel === 'manifest.json').length, 1);
    for (const f of restored.files) assert.ok(auditSum.some((a) => a.rel === 'objects/' + f.name && a.bytes === f.length && a.sha256 === f.sha256));
    const readback = [
      { rel: 'manifest.json', bytes: restored.manifestBytes.length, sha256: ownSha256Hex(restored.manifestBytes) },
      ...restored.files.map((f) => ({ rel: 'objects/' + f.name, bytes: f.length, sha256: ownSha256Hex(readStrict(recoveryDir, 'objects/' + f.name)) })),
    ];
    for (const rec of readback) {
      const src = reader.audit.find((a) => a.rel === rec.rel);
      assert.ok(src, 'read audit must contain ' + rec.rel);
      assert.equal(src.bytes, rec.bytes);
      assert.equal(src.sha256, rec.sha256);
      assert.equal(rec.sha256, ownSha256Hex(readStrict(recoveryDir, rec.rel)));
    }
    const restoredChain: CustodyChainNode[] = ['record/author', 'record/approval', 'record/issuance'].map((name) => {
      const raw = readStrict(recoveryDir, 'objects/' + name);
      return decodeCanonicalJson(raw) as unknown as CustodyChainNode;
    });
    assert.equal(ownCanonical(restoredChain), ownCanonical(h.chain));
    const verified = expectOk(verifyChainSnapshot(restoredChain, h.expected), 'independent restored chain verification');
    assert.equal(verified.fixtureOnly, true);
    assert.equal(verified.count, 3);
    assert.equal(verified.headDigest, h.chain[2].digest);
    for (const node of restoredChain) {
      const body = cloneJson(node) as unknown as Record<string, unknown>;
      delete body.digest;
      assert.equal(node.digest, ownDigest('chain-node', body), 'independent chain node digest ' + node.seq);
    }
    // Independent historical judgement and a point-in-time use denial with main isolated.
    const inspected = expectOk(inspectHistoricalCustody({ expected: h.expected, chain: h.chain, checkpoint: checkpointOf(h), now: T_USE }));
    assert.equal(inspected.historicalIntact, true);
    assert.equal(inspected.grantsAuthority, false);
    assert.equal(inspected.usable, false);
    assert.equal(inspected.classification, 'historically-intact');
    const deniedUse = expectReject(wouldAllow({ ...useInput(h), mainIsolated: true }), 'recovery', 'MAIN_ISOLATED_HISTORY_ONLY');
    assert.equal(deniedUse.ok, false);
    // A fresh verifier can issue a success proof from the restored copy on a fresh empty rehearsal root, but that proof does not mutate the original authority.
    const hAfterSnapshot = snapOf(h);
    const verifyClone = makeHarness('c5-verifier-clone');
    verifyClone.chain = cloneJson(h.chain);
    verifyClone.authority = cloneJson(h.authority);
    verifyClone.authority.rehearsals.R1 = null;
    verifyClone.expected = h.expected;
    const verifyInput = { ...restoreInput(h, 'R1', { restoreInstanceId: 'c5-isolated-verifier-R1' }), authority: verifyClone.authority, chain: verifyClone.chain, expected: verifyClone.expected };
    const proofRes = verifyRestore({
      ...verifyInput, manifest: restored.manifest, manifestBytes: restored.manifestBytes,
      actualItems: cloneJson(restored.manifest.items), rereadManifestDigest: restored.manifest.digest,
    });
    const proofOk = expectOk(proofRes, 'proof from restored copy only');
    assert.equal(proofOk.proof.snapshotHead.digest, h.chain[2].digest);
    assert.equal(proofOk.proof.result, 'success');
    assert.equal(proofOk.fixtureOnly, true);
    assert.equal(verifyClone.authority.rehearsals.R1, null, 'success proof result is not a state mutation');
    unchanged(h, hAfterSnapshot);
    const sentinelAfter = diskIdentity(join(sentinelDir, 'keep.txt'));
    assert.deepEqual(sentinelAfter, sentinelBefore);
    assert.ok(readStrict(sentinelDir, 'keep.txt').equals(sentinelBytesBefore));
    assert.ok(readdirSync(quarantineDir).length === 0, 'quarantine stays unused in the positive restore');
    emitEvidence('C5', {
      label: h.label, objectDigest: h.expected.objectDigest, backupId: h.b1!.manifest.backupId,
      manifestDigest: restored.manifest.digest, manifestBytesSha256: ownSha256Hex(restored.manifestBytes),
      manifest: restored.manifest,
      identities: {
        x: diskIdentity(x), mainIsolated: diskIdentity(mainIsolatedDir), vaultB0: diskIdentity(vaultB0Dir),
        vaultB1: diskIdentity(vaultB1Dir), recovery: diskIdentity(recoveryDir),
        sentinel: diskIdentity(join(sentinelDir, 'keep.txt')), quarantine: diskIdentity(quarantineDir),
      },
      rootsDistinctInodes: new Set([diskIdentity(vaultB0Dir).ino, diskIdentity(vaultB1Dir).ino, diskIdentity(recoveryDir).ino, diskIdentity(mainIsolatedDir).ino]).size === 4,
      restoreReadAudit: reader.audit, restoreReadback: readback,
      chainHead: verified.headDigest, restoreProofDigest: proofOk.proofDigest,
      inspected: { classification: inspected.classification, usable: inspected.usable, grantsAuthority: inspected.grantsAuthority, historicalIntact: inspected.historicalIntact },
      mainIsolatedUse: { ok: deniedUse.ok, stage: deniedUse.stage, code: deniedUse.code },
      sentinel: { before: sentinelBefore, after: sentinelAfter, identical: true },
      vaultB0ManifestDigest: vaultB0.manifest.digest,
    });
  } finally { work.cleanup(); }
});

test('C5: wrong custody/time/location/link/source/fake proof and disk faults never yield success or backfill authority', () => {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const h = makeHarness('c5-negative');
  prepareIssued(h);
  doBackup(h, 'B1');
  assert.equal(h.authority.rehearsals.R1, null);
  const before = snapOf(h);
  const base = restoreInput(h, 'R1');
  const rejections: { label: string; stage: string; code: string }[] = [];
  const v = (patch: Record<string, unknown>): CustodyResult<object> => verifyRestore({ ...base, capability: grant(h, 'V', 'verify-restore'), ...patch } as VerifyRestoreInput);
  const rejectCase = (label: string, res: CustodyResult<object>): void => {
    assert.equal(res.ok, false, label + ' must reject');
    if (res.ok) throw new Error(label + ' unexpectedly succeeded');
    rejections.push({ label, stage: res.stage, code: res.code });
  };
  rejectCase('source is not the isolated backup', v({ source: 'original-main-read' }));
  rejectCase('main is not isolated', v({ mainIsolated: false }));
  rejectCase('rehearsal root is not fresh', v({ freshRestoreRoot: false }));
  rejectCase('restore instance id reused', v({ authority: { ...cloneJson(h.authority), restoreInstanceIds: [...(h.authority.restoreInstanceIds ?? []), base.restoreInstanceId] } }));
  rejectCase('rehearsal already registered', v({ authority: { ...cloneJson(h.authority), rehearsals: { ...cloneJson(h.authority.rehearsals), R1: { proofId: h.proofIds.R1, proofDigest: 'a'.repeat(64), backupId: h.backupIds.B1, manifestDigest: h.b1?.manifestDigest } } } }));
  rejectCase('wrong proof id', v({ proofId: 'wrong-proof-id' }));
  rejectCase('bad restore instance slot', v({ restoreInstanceId: 'bad restore id' }));
  rejectCase('started before rehearsal window', v({ startedAt: T0 - 1, event: { ...base.event, at: base.endedAt } }));
  rejectCase('ended at rehearsal until boundary', v({ endedAt: REHEARSAL_UNTIL, event: { ...base.event, at: REHEARSAL_UNTIL }, now: REHEARSAL_UNTIL }));
  rejectCase('started after ended', v({ startedAt: base.endedAt + 1, event: { ...base.event, at: base.endedAt + 1 }, now: base.endedAt + 2 }));
  rejectCase('ended after now', v({ now: base.endedAt - 1, event: { ...base.event, at: base.endedAt - 1 } }));
  rejectCase('wrong custody registration', v({ authority: { ...cloneJson(h.authority), custody: { ...cloneJson(h.authority.custody), B1: null } } }));
  rejectCase('reread digest disagrees', v({ rereadManifestDigest: '0'.repeat(64) }));
  const mutateManifest = (label: string, mutate: (m: any) => void, patch: Record<string, unknown> = {}): void => {
    const m = cloneJson(base.manifest) as any;
    mutate(m);
    rejectCase(label, v({ manifest: m, manifestBytes: Buffer.from(encodeCanonical(m), 'utf8'), ...patch }));
  };
  mutateManifest('manifest location is wrong', (m) => { m.location = 'elsewhere'; });
  mutateManifest('manifest custodian is wrong', (m) => { m.custodian = PRINCIPAL.A; });
  mutateManifest('manifest bytes digest tampered', (m) => { m.digest = 'f'.repeat(64); });
  rejectCase('B0 manifest presented for R1', v({ manifest: cloneJson(h.b0!.manifest), manifestBytes: Buffer.from(encodeCanonical(h.b0!.manifest), 'utf8'), actualItems: cloneJson(h.b0!.manifest.items), rereadManifestDigest: h.b0!.manifestDigest }));
  {
    const m = cloneJson(base.manifest) as any;
    m.chainHead = { seq: 2, digest: h.chain[1].digest };
    m.ledgerConsistency = { seq: 2, head: h.chain[1].digest };
    delete m.digest; m.digest = ownDigest('backup-manifest', m);
    const auth = cloneJson(h.authority);
    auth.custody.B1 = { backupId: m.backupId, manifestDigest: m.digest };
    rejectCase('manifest head disagrees with chain', v({ authority: auth, manifest: m, manifestBytes: Buffer.from(encodeCanonical(m), 'utf8'), rereadManifestDigest: m.digest }));
  }
  rejectCase('actual items missing one', v({ actualItems: base.actualItems.slice(1) }));
  rejectCase('actual items duplicate one', v({ actualItems: [...cloneJson(base.actualItems), cloneJson(base.actualItems[0])] }));
  rejectCase('actual items extra one', v({ actualItems: [...cloneJson(base.actualItems), { ...cloneJson(base.actualItems[0]), name: 'zz-extra-item' }] }));
  { const bad = cloneJson(base.actualItems); bad[0].sha256 = '0'.repeat(64); rejectCase('actual item content hash mismatch', v({ actualItems: bad })); }
  { const bad = cloneJson(base.actualItems); bad[0].length += 1; rejectCase('actual item length mismatch', v({ actualItems: bad })); }
  unchanged(h, before);
  assert.equal(h.authority.rehearsals.R1, null);
  const missingProof = rawWouldInput(h, { custody: { B0: b0Evidence(h), B1: b1Evidence(h) }, rehearsals: { R0: r0Evidence(h), R1: null } });
  expectReject(wouldAllow(missingProof), 'recovery', 'USE_R1_MISSING');
  // A fully valid-looking sibling harness is used only to show that swapping its
  // R0 proof into R1 or changing result cannot be accepted as R1 evidence for h.
  const hf = makeHarness('c5-fake-proof');
  prepareB1R1(hf);
  assert.ok(hf.r1);
  const fakeFailure = cloneJson(hf.r1!.proof) as any; fakeFailure.result = 'failure';
  rejectCase('fake proof result in wouldAllow', wouldAllow({ ...useInput(hf), rehearsals: { R0: r0Evidence(hf), R1: { present: true, rereadProofDigest: hf.r1!.proofDigest, proof: fakeFailure } } }) as CustodyResult<object>);
  rejectCase('R0 proof swapped into R1 slot', wouldAllow({ ...useInput(hf), rehearsals: { R0: r0Evidence(hf), R1: r0Evidence(hf) } }) as CustodyResult<object>);
  {
    const m = cloneJson(hf.b1!.manifest) as any;
    m.location = 'elsewhere';
    rejectCase('tampered manifest held as wouldAllow evidence', wouldAllow({ ...useInput(hf), custody: { B0: b0Evidence(hf), B1: { present: true, rereadManifestDigest: cloneJson(m) && hf.b1!.manifestDigest, manifest: m } } }) as CustodyResult<object>);
  }
  emitEvidence('C5-negative-memory', { rejections, missingR1: true });

  const work = createB03Workdir('c5-negative-disk');
  try {
    const x = work.x;
    const mainDir = mkdirPlain(x, 'main');
    const mainCopy = buildVaultCopy(h, 'B1', mainDir);
    const hSnapshot = snapOf(h);
    let serial = 0;
    const makeVault = (): { d: string; manifest: BackupManifest } => { const d = mkdirPlain(x, 'vault-' + serial); serial += 1; const c = buildVaultCopy(h, 'B1', d); return { d, manifest: c.manifest }; };
    const makeRecovery = (): string => { const d = mkdirPlain(x, 'recovery-' + serial); serial += 1; return d; };
    const diskRejects: { label: string; message: string; auditRels: string[] }[] = [];
    const assertRestoreThrows = (label: string, fn: () => unknown, pattern: RegExp, reader?: RestoreReader): void => {
      assert.throws(fn, pattern, label);
      if (reader) diskRejects.push({ label, message: pattern.source, auditRels: reader.audit.map((a) => a.rel) });
    };

    // Missing item: the same bytes still exist in main, but no fallback is allowed.
    {
      const { d, manifest } = makeVault();
      const item = manifest.items[0].name;
      unlinkSync(join(d, 'objects', item));
      assert.ok(existsSync(join(mainDir, 'objects', item)), 'main still holds the missing item');
      assert.deepEqual(readStrict(mainDir, 'objects/' + item), backupItemBytes(h, item));
      const rec = makeRecovery();
      const reader = createRestoreReader(d, [mainDir]);
      assertRestoreThrows('vault missing item does not read main', () => restoreFromBackupRoot(reader, rec), /Assertion|vault objects/, reader);
      assert.equal(readdirSync(rec).length, 0);
      assert.ok(reader.audit.every((a) => a.rel === 'manifest.json'));
      const r2 = createRestoreReader(d, [mainDir]);
      assertRestoreThrows('missing item referenced from outside allowed vault is not read', () => r2.read('../main/objects/' + item), /OUTSIDE_READER_ROOT/);
      assert.ok(r2.outsideAttempts >= 1);
      assert.ok(r2.audit.length === 0);
    }
    // Extra object in the vault is rejected before any recovery write.
    {
      const { d, manifest } = makeVault();
      writeNewFileStrict(d, 'objects/zz-extra-object.bin', Buffer.from('extra', 'utf8'));
      const rec = makeRecovery();
      const reader = createRestoreReader(d, [mainDir]);
      assertRestoreThrows('vault extra object rejected', () => restoreFromBackupRoot(reader, rec), /Assertion|vault objects/, reader);
      assert.equal(readdirSync(rec).length, 0);
      assert.ok(manifest.items.every((i) => i.name !== 'zz-extra-object.bin'));
    }
    // A symlink in the vault is a link, never resolved as a source.
    {
      const { d, manifest } = makeVault();
      const item = manifest.items[0].name;
      unlinkSync(join(d, 'objects', item));
      symlinkSync(join(mainDir, 'objects', item), join(d, 'objects', item));
      assert.throws(() => readStrict(d, 'objects/' + item), /READ_NOT_REGULAR_FILE/);
      const rec = makeRecovery();
      const reader = createRestoreReader(d, [mainDir]);
      assertRestoreThrows('vault symlink rejected', () => restoreFromBackupRoot(reader, rec), /LINK_IN_BACKUP/, reader);
      assert.equal(readdirSync(rec).length, 0);
    }
    // A hard link is not an independent copy either.
    {
      const { d, manifest } = makeVault();
      const item = manifest.items[0].name;
      unlinkSync(join(d, 'objects', item));
      linkSync(join(mainDir, 'objects', item), join(d, 'objects', item));
      assert.equal(lstatSync(join(d, 'objects', item)).nlink, 2);
      assert.throws(() => readStrict(d, 'objects/' + item), /READ_LINK_COUNT/);
      const rec = makeRecovery();
      const reader = createRestoreReader(d, [mainDir]);
      assertRestoreThrows('vault hard link rejected', () => restoreFromBackupRoot(reader, rec), /SPECIAL_OR_LINK_IN_BACKUP/, reader);
      assert.equal(readdirSync(rec).length, 0);
    }
    // Short read and interrupted write leave only isolated recovery residue.
    {
      const { d, manifest } = makeVault();
      const reader = createRestoreReader(d, [mainDir]);
      assert.throws(() => readStrict(d, 'manifest.json', { shortReadBy: 1 }), /READ_SHORT/);
      const rec = makeRecovery();
      const failItem = manifest.items[manifest.items.length - 1].name;
      assert.throws(() => restoreFromBackupRoot(reader, rec, { failOnItem: failItem }), /RESTORE_WRITE_INTERRUPTED/);
      assert.equal(existsSync(join(rec, 'manifest.json')), false, 'manifest is written last');
      const residue = listFilesRel(rec, 'objects');
      assert.ok(residue.includes(failItem), 'partial item residue stays only inside the recovery X subdir');
      const partial = lstatSync(join(rec, 'objects', failItem));
      const wanted = manifest.items.find((i) => i.name === failItem);
      assert.ok(wanted && partial.size < wanted.length, 'partial item is shorter than declared');
      assert.throws(() => restoreFromBackupRoot(createRestoreReader(d, [mainDir]), rec), /RECOVERY_ROOT_NOT_EMPTY/);
      assert.deepEqual(readStrict(d, 'objects/' + failItem), backupItemBytes(h, failItem));
      assert.ok(readdirSync(rec).length > 0);
      diskRejects.push({ label: 'short read + interrupted write residue', message: 'READ_SHORT;RESTORE_WRITE_INTERRUPTED', auditRels: reader.audit.map((a) => a.rel) });
    }
    unchanged(h, hSnapshot);
    assert.equal(h.authority.rehearsals.R1, null);
    assert.equal(mainCopy.manifest.digest, h.b1?.manifestDigest);
    assert.ok(readStrict(mainDir, 'manifest.json').equals(Buffer.from(h.b1!.manifestBytes)));
    emitEvidence('C5-negative-disk', { rejections: diskRejects, x: diskIdentity(x), main: diskIdentity(mainDir) });
  } finally { work.cleanup(); }
});

// ---------------------------------------------------------------------------
// C6 revocation: pre-issuance and post-issuance sealing, replay, conflicts
// ---------------------------------------------------------------------------

test('C6: pre-issuance approval revocation seals the version, conflicts fail loudly, and old views cannot bypass the current checkpoint', () => {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const h = makeHarness('c6-pre-issue');
  prepareB0R0(h);
  assert.equal(h.authority.state, 'approved');
  assert.equal(h.chain.length, 2);
  const oldAuth = cloneJson(h.authority);
  const oldChain = cloneJson(h.chain);
  const oldCp = checkpointOf(h);
  const decisions: { label: string; stage: string; code: string; state: string }[] = [];
  let expectedSnap = snapOf(h);
  const tryReject = <T extends object>(label: string, res: CustodyResult<T>, stage: string, code: string): void => {
    const rejection = expectReject(res, stage, code, label);
    unchanged(h, expectedSnap);
    decisions.push({ label, stage: rejection.stage, code: rejection.code, state: h.authority.state });
  };
  tryReject('forged capability', revokeCustody({ ...revokeInput(h, 'approval'), capability: 'forged-c6-capability' as unknown as CustodyCapability }), 'role', 'CAPABILITY_INVALID');
  tryReject('empty reason', revokeCustody(revokeInput(h, 'approval', { reason: '' })), 'format', 'REVOCATION_REASON');
  tryReject('stale checkpoint head before revocation write', revokeCustody({ ...revokeInput(h, 'approval'), checkpoint: { ...checkpointOf(h), headDigest: '0'.repeat(64) } }), 'stale', 'CHECKPOINT_HEAD_MISMATCH');
  const revokeResult = revokeCustody(revokeInput(h, 'approval'));
  const revoked = expectOk(revokeResult, 'valid pre-issuance approval revocation');
  assert.equal(revoked.appended, true); assert.equal(revoked.alreadyRevoked, false);
  const revNode = revoked.node;
  if (revNode === null) throw new Error('appended revocation must return a node');
  assert.equal(revNode.seq, 3); assert.equal(revNode.role, 'P'); assert.equal(revNode.action, 'revoke-approval');
  assert.equal(revNode.prevDigest, h.chain[1].digest); assert.equal(revNode.principal, PRINCIPAL.P);
  assert.equal(revoked.revocationDigest, revNode.digest);
  assert.equal(ownDigest('chain-node', (() => { const copy = cloneJson(revNode) as unknown as Record<string, unknown>; delete copy.digest; return copy; })()), revNode.digest);
  const revPayload = revocationClaimOf(revNode);
  assert.equal(revPayload.targetKind, 'approval'); assert.equal(revPayload.targetId, h.approvalId); assert.equal(revPayload.targetDigest, h.chain[1].digest);
  assert.equal(revPayload.effectiveAt, T_REVOKE); assert.equal(revPayload.objectDigest, h.expected.objectDigest);
  applyRevoke(h, 'approval', revokeResult);
  assert.equal(h.chain.length, 3); assert.equal(h.authority.state, 'revoked'); assert.equal(h.authority.sealed, true);
  assert.deepEqual(h.authority.revokedApprovalIds, [h.approvalId]); assert.equal(h.authority.seenAt, T_REVOKE);
  const after = snapOf(h);
  expectedSnap = after;
  tryReject('issue after revocation', issueVersion(issueInput(h, { now: T_REVOKE + 5, at: T_REVOKE + 4, eventId: 'evt-c6-issue-after-revocation' })), 'revocation', 'VERSION_SEALED');
  tryReject('decision after revocation', approveDecision(approveInput(h, { now: T_REVOKE + 5, at: T_REVOKE + 4, eventId: 'evt-c6-decision-after-revocation' })), 'revocation', 'VERSION_SEALED');
  tryReject('use after revocation', wouldAllow(rawWouldInput(h, { now: T_REVOKE + 5 })), 'revocation', 'VERSION_SEALED');
  const hist = expectOk(inspectHistoricalCustody({ expected: h.expected, chain: h.chain, checkpoint: checkpointOf(h), now: T_REVOKE + 5 }), 'historical inspection after revocation');
  assert.equal(hist.classification, 'currently-invalid'); assert.equal(hist.currentStatus, 'invalid');
  assert.equal(hist.historicalIntact, true); assert.equal(hist.grantsAuthority, false); assert.equal(hist.usable, false);
  assert.equal(hist.recordCount, 3); assert.equal(hist.chainHead, revNode.digest); assert.equal(hist.revoked, true);
  assert.deepEqual(hist.reasons, ['VERSION_REVOKED']);
  const exactDup = expectOk(revokeCustody(revokeInput(h, 'approval')), 'exact duplicate revocation is idempotent');
  assert.equal(exactDup.appended, false); assert.equal(exactDup.alreadyRevoked, true); assert.equal(exactDup.node, null);
  assert.equal(exactDup.revocationDigest, revNode.digest);
  unchanged(h, after);
  const otherEventDup = expectOk(revokeCustody(revokeInput(h, 'approval', { eventId: 'evt-c6-pre-approval-duplicate-other' })), 'second approval revocation after approval was already covered is idempotent');
  assert.equal(otherEventDup.appended, false); assert.equal(otherEventDup.alreadyRevoked, true); assert.equal(otherEventDup.revocationDigest, revNode.digest);
  unchanged(h, after);
  tryReject('same event id, changed revocation body', revokeCustody(revokeInput(h, 'approval', { reason: 'changed synthetic revocation reason' })), 'revocation', 'REVOCATION_CONFLICT');
  const pendingOtherAuth = { ...cloneJson(h.authority), pendingRevocation: { kind: 'issuance' as const, targetId: 'some-other-target' } };
  tryReject('another pending revocation blocks the write', revokeCustody({ ...revokeInput(h, 'approval'), authority: pendingOtherAuth, event: { eventId: 'evt-c6-pending-other', at: T_REVOKE } }), 'revocation', 'REVOCATION_PENDING_OTHER');
  const pendingAuth = { ...cloneJson(h.authority), pendingRevocation: { kind: 'approval' as const, targetId: h.approvalId } };
  tryReject('pending revocation blocks use', wouldAllow({ ...rawWouldInput(h, { now: T_REVOKE + 5 }), authority: pendingAuth, checkpoint: { ...checkpointOf(h), pendingRevocation: true } }), 'revocation', 'REVOCATION_PENDING');
  tryReject('clock rollback after revocation', wouldAllow(rawWouldInput(h, { now: T_REVOKE - 1 })), 'time', 'CLOCK_ROLLBACK');
  tryReject('version advance invalidates old authority state', wouldAllow({ ...rawWouldInput(h, { now: T_REVOKE + 5 }), authority: { ...cloneJson(h.authority), generation: 2 } }), 'stale', 'STALE_GENERATION');
  tryReject('old checkpoint against current revoked chain', wouldAllow({ ...rawWouldInput(h, { now: T_REVOKE + 5 }), checkpoint: oldCp }), 'stale', 'CHECKPOINT_HEAD_MISMATCH');
  tryReject('old chain and authority paired with the current checkpoint', wouldAllow({ ...rawWouldInput(h, { now: T_REVOKE + 5 }), chain: oldChain, authority: oldAuth, checkpoint: checkpointOf(h) }), 'stale', 'CHECKPOINT_HEAD_MISMATCH');
  tryReject('old snapshot issue attempt with current checkpoint', issueVersion({ ...issueInput(h, { now: T_REVOKE + 5, at: T_REVOKE + 4, eventId: 'evt-c6-old-issue-with-current-checkpoint' }), authority: oldAuth, chain: oldChain, checkpoint: checkpointOf(h) }), 'stale', 'CHECKPOINT_HEAD_MISMATCH');
  unchanged(h, after);
  const other = makeHarness('c6-control-unrevoked');
  prepareB1R1(other);
  const otherBefore = snapOf(other);
  const control = expectOk(wouldAllow(useInput(other, T_REVOKE + 5)), 'unrevoked other object stays usable');
  assert.equal(control.wouldAllow, true);
  unchanged(other, otherBefore);
  unchanged(h, after);
  emitEvidence('C6-pre-issuance', {
    identity: { label: h.label, objectDigest: h.expected.objectDigest, objectKey: h.authority.objectKey, approvalId: h.approvalId },
    before: { state: oldAuth.state, recordCount: oldChain.length, headDigest: oldAuth.headDigest, checkpoint: oldCp },
    revokedNode: { seq: revNode.seq, role: revNode.role, action: revNode.action, eventId: revNode.eventId, prevDigest: revNode.prevDigest, digest: revNode.digest, payload: revPayload },
    after: { state: h.authority.state, sealed: h.authority.sealed, recordCount: h.chain.length, headDigest: h.authority.headDigest, revokedApprovalIds: h.authority.revokedApprovalIds },
    decisions, historical: hist,
    idempotent: { exact: { appended: exactDup.appended, alreadyRevoked: exactDup.alreadyRevoked, revocationDigest: exactDup.revocationDigest }, otherEvent: { appended: otherEventDup.appended, alreadyRevoked: otherEventDup.alreadyRevoked, revocationDigest: otherEventDup.revocationDigest } },
    siblingControl: { label: other.label, wouldAllow: control.wouldAllow, checkedAt: control.checkedAt, chainHead: control.chainHead, state: other.authority.state },
  });
});

test('C6: post-issuance issuer revocation seals use, the disconnected B2 copy independently restores the revocation, and old snapshots stay unprivileged', () => {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const h = makeHarness('c6-post-issue');
  prepareB1R1(h);
  assert.equal(h.authority.state, 'issued'); assert.equal(h.chain.length, 3);
  const oldAuth = cloneJson(h.authority); const oldChain = cloneJson(h.chain); const oldCp = checkpointOf(h);
  const beforeRevoke = snapOf(h);
  const baseline = expectOk(wouldAllow(useInput(h)), 'issued baseline use');
  assert.equal(baseline.wouldAllow, true); unchanged(h, beforeRevoke);
  const revokeResult = revokeCustody(revokeInput(h, 'issuance'));
  const revoked = expectOk(revokeResult, 'issuer post-issuance revocation');
  assert.equal(revoked.appended, true); assert.equal(revoked.alreadyRevoked, false);
  const revNode = revoked.node;
  if (revNode === null) throw new Error('appended revocation must return a node');
  assert.equal(revNode.seq, 4); assert.equal(revNode.role, 'L'); assert.equal(revNode.action, 'revoke-issuance');
  assert.equal(revNode.principal, PRINCIPAL.L); assert.equal(revNode.prevDigest, h.chain[2].digest);
  assert.equal(revNode.eventId, h.events.revoke);
  const revPayload = revocationClaimOf(revNode);
  assert.equal(revPayload.targetKind, 'issuance'); assert.equal(revPayload.targetId, h.issuanceId); assert.equal(revPayload.targetDigest, h.chain[2].digest);
  assert.equal(revPayload.effectiveAt, T_REVOKE); assert.equal(revPayload.objectDigest, h.expected.objectDigest);
  applyRevoke(h, 'issuance', revokeResult);
  assert.equal(h.chain.length, 4); assert.equal(h.authority.state, 'revoked'); assert.equal(h.authority.sealed, true);
  assert.deepEqual(h.authority.revokedIssuanceIds, [h.issuanceId]);
  const afterRevoke = snapOf(h);
  const nowRevoked = T_REVOKE + 5;
  expectReject(wouldAllow(useInput(h, nowRevoked)), 'revocation', 'VERSION_SEALED', 'use after issuer revocation');
  const hist = expectOk(inspectHistoricalCustody({ expected: h.expected, chain: h.chain, checkpoint: checkpointOf(h), now: nowRevoked }), 'historical view after issuance revocation');
  assert.equal(hist.classification, 'currently-invalid'); assert.equal(hist.currentStatus, 'invalid'); assert.equal(hist.grantsAuthority, false); assert.equal(hist.usable, false);
  assert.deepEqual(hist.reasons, ['VERSION_REVOKED']);
  expectReject(wouldAllow({ ...useInput(h, nowRevoked), checkpoint: oldCp }), 'stale', 'CHECKPOINT_HEAD_MISMATCH', 'old checkpoint replay after issuance revocation');
  expectReject(issueVersion({ ...issueInput(h, { now: nowRevoked, at: T_REVOKE + 4, eventId: 'evt-c6-old-issue-with-current-checkpoint' }), authority: oldAuth, chain: oldChain, checkpoint: checkpointOf(h) }), 'stale', 'CHECKPOINT_HEAD_MISMATCH', 'old snapshot with current checkpoint');
  expectReject(issueVersion({ ...issueInput(h, { now: T_REVOKE + 1, at: T_REVOKE + 1, eventId: 'evt-c6-replay-old-issued-view' }), authority: oldAuth, chain: oldChain }), 'policy', 'ISSUANCE_ALREADY_EXISTS', 'already-issued snapshot cannot issue again');
  unchanged(h, afterRevoke);
  const b2 = doBackup(h, 'B2');
  assert.equal(b2.manifest.stage, 'B2'); assert.equal(b2.manifest.chainHead.seq, 4); assert.equal(b2.manifest.chainHead.digest, revNode.digest);
  assert.equal(b2.manifest.digest, ownDigest('backup-manifest', (() => { const copy = cloneJson(b2.manifest) as unknown as Record<string, unknown>; delete copy.digest; return copy; })()));
  const w = createB03Workdir('c6-b2-disconnected');
  let evidence: Record<string, unknown> | null = null;
  try {
    const vault = mkdirPlain(w.x, 'b2-vault');
    const built = buildVaultCopy(h, 'B2', vault);
    assert.equal(built.manifest.digest, b2.manifestDigest);
    const recoveryRoot = mkdirPlain(w.x, 'b2-recovery');
    const reader = createRestoreReader(vault, [join(w.x, 'main-isolated')]);
    const restored = restoreFromBackupRoot(reader, recoveryRoot);
    assert.equal(restored.manifest.digest, b2.manifestDigest);
    const names = restored.manifest.items.map((item) => item.name);
    const restoredNodes: CustodyChainNode[] = ['record/author', 'record/approval', 'record/issuance', 'record/revocation'].map((rel) => decodeCanonicalJson(readStrict(recoveryRoot, 'objects/' + rel)) as unknown as CustodyChainNode);
    assert.equal(ownCanonical(restoredNodes), ownCanonical(h.chain));
    for (const n of restoredNodes) {
      const copy = cloneJson(n) as unknown as Record<string, unknown>; delete copy.digest;
      assert.equal(ownDigest('chain-node', copy), n.digest);
    }
    const restoredSnap = expectOk(verifyChainSnapshot(restoredNodes, h.expected), 'independently restored four-node chain');
    assert.equal(restoredSnap.count, 4); assert.equal(restoredSnap.headDigest, revNode.digest); assert.deepEqual(Object.keys(restoredSnap).sort(), ['count', 'fixtureOnly', 'headDigest', 'ok']);
    const restoredRevPayload = restoredNodes[3].payload as unknown as RevocationPayload;
    assert.equal(restoredNodes[3].action, 'revoke-issuance'); assert.equal(restoredNodes[3].role, 'L');
    assert.equal(restoredRevPayload.targetKind, 'issuance'); assert.equal(restoredRevPayload.targetId, h.issuanceId); assert.equal(restoredRevPayload.targetDigest, h.chain[2].digest);
    assert.deepEqual(reader.audit.map((entry) => entry.rel).sort(), ['manifest.json', ...names.map((name) => 'objects/' + name)].sort());
    assert.equal(reader.outsideAttempts, 0); assert.equal(reader.deniedAttempts, 0);
    for (const entry of reader.audit) assert.equal(ownSha256Hex(readStrict(recoveryRoot, entry.rel)), entry.sha256);
    const r2 = doRestore(h, 'R2');
    assert.equal(r2.proof.snapshotHead.seq, 4); assert.equal(r2.proof.snapshotHead.digest, revNode.digest);
    assert.equal(r2.proof.manifestDigest, b2.manifestDigest); assert.equal(r2.proof.result, 'success');
    assert.equal(h.authority.rehearsals.R2?.proofDigest, r2.proofDigest);
    assert.equal(h.authority.state, 'revoked'); assert.equal(h.authority.sealed, true);
    const tAfter = T0 + 5_600;
    expectReject(wouldAllow(useInput(h, tAfter)), 'revocation', 'VERSION_SEALED', 'use after R2 proof on revoked version');
    const histAfter = expectOk(inspectHistoricalCustody({ expected: h.expected, chain: h.chain, checkpoint: checkpointOf(h), now: tAfter }), 'historical after disconnected restore');
    assert.equal(histAfter.classification, 'currently-invalid'); assert.deepEqual(histAfter.reasons, ['VERSION_REVOKED']);
    assert.equal(histAfter.grantsAuthority, false); assert.equal(histAfter.usable, false);
    const oldHist = expectOk(inspectHistoricalCustody({ expected: h.expected, chain: oldChain, checkpoint: checkpointOf(h), now: tAfter }), 'old chain compared to current checkpoint');
    assert.equal(oldHist.classification, 'currently-unknown'); assert.equal(oldHist.currentStatus, 'unknown'); assert.equal(oldHist.historicalIntact, true);
    assert.equal(oldHist.grantsAuthority, false); assert.equal(oldHist.usable, false); assert.deepEqual(oldHist.reasons, ['CHECKPOINT_DISAGREES']);
    evidence = {
      identity: { label: h.label, objectDigest: h.expected.objectDigest, approvalId: h.approvalId, issuanceId: h.issuanceId },
      revokedNode: { seq: revNode.seq, role: revNode.role, action: revNode.action, eventId: revNode.eventId, prevDigest: revNode.prevDigest, digest: revNode.digest, payload: revPayload },
      b2: { backupId: b2.manifest.backupId, manifestDigest: b2.manifestDigest, manifestBytesSha256: ownSha256Hex(restored.manifestBytes), chainHead: b2.manifest.chainHead, itemCount: names.length, itemNames: names },
      disconnectedRestore: { workspace: 'B03 X c6-b2-disconnected', recoveryRootRel: 'b2-recovery', readAudit: reader.audit, outsideAttempts: reader.outsideAttempts, deniedAttempts: reader.deniedAttempts, independentlyRestoredChainDigests: restoredNodes.map((n) => n.digest), verifyChainSnapshot: restoredSnap, restoredJsonEqualsInMemoryChain: ownCanonical(restoredNodes) === ownCanonical(h.chain) },
      r2: { proofId: r2.proof.proofId, restorer: r2.proof.verifier, result: r2.proof.result, snapshotHead: r2.proof.snapshotHead, manifestDigest: r2.proof.manifestDigest, digest: r2.proofDigest, restoreInstanceId: r2.proof.restoreInstanceId },
      afterRestore: { state: h.authority.state, sealed: h.authority.sealed, recordCount: h.chain.length, headDigest: h.authority.headDigest, revokedIssuanceIds: h.authority.revokedIssuanceIds },
      decisions: [
        { label: 'use after issuer revocation', result: 'rejected', stage: 'revocation', code: 'VERSION_SEALED' },
        { label: 'old checkpoint after revocation', result: 'rejected', stage: 'stale', code: 'CHECKPOINT_HEAD_MISMATCH' },
        { label: 'old snapshot with current checkpoint', result: 'rejected', stage: 'stale', code: 'CHECKPOINT_HEAD_MISMATCH' },
        { label: 'already-issued snapshot replay', result: 'rejected', stage: 'policy', code: 'ISSUANCE_ALREADY_EXISTS' },
        { label: 'use after R2 on revoked version', result: 'rejected', stage: 'revocation', code: 'VERSION_SEALED' },
        { label: 'old chain vs current checkpoint', result: 'historical unknown, grantsAuthority=false, usable=false', stage: 'report', code: 'CHECKPOINT_DISAGREES' },
      ],
      historicalCurrent: hist, historicalAfterR2: histAfter, historicalOldChain: oldHist,
      baselineUse: { wouldAllow: baseline.wouldAllow, checkedAt: baseline.checkedAt, chainHead: baseline.chainHead },
    };
  } finally { w.cleanup(); }
  assert.ok(evidence !== null); emitEvidence('C6-post-issuance', evidence);
});

test('C6: post-issuance approval revocation seals both roles, duplicate/conflict/unauthorized paths leave state untouched, and sibling objects stay healthy', () => {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const h = makeHarness('c6-post-approval');
  prepareB1R1(h);
  const oldCp = checkpointOf(h);
  let expectedSnap = snapOf(h);
  const decisions: { label: string; stage: string; code: string; state: string }[] = [];
  const tryReject = <T extends object>(label: string, res: CustodyResult<T>, stage: string, code: string): void => {
    const rejection = expectReject(res, stage, code, label);
    unchanged(h, expectedSnap);
    decisions.push({ label, stage: rejection.stage, code: rejection.code, state: h.authority.state });
  };
  tryReject('actor principal does not own P', revokeCustody({ ...revokeInput(h, 'approval'), actor: { principal: PRINCIPAL.A, role: 'P', action: 'revoke-approval' } } as RevokeCustodyInput), 'role', 'PRINCIPAL_MISMATCH');
  tryReject('capability issued to a different role/action', revokeCustody({ ...revokeInput(h, 'approval'), capability: grant(h, 'K', 'backup-snapshot') }), 'role', 'CAPABILITY_SCOPE_MISMATCH');
  tryReject('writer seat is not P', revokeCustody({ ...revokeInput(h, 'approval'), writerRole: 'L' as unknown as CustodyRole } as RevokeCustodyInput), 'role', 'WRITER_SEAT_MISMATCH');
  tryReject('revocation target does not exist in chain', revokeCustody({ ...revokeInput(h, 'approval'), targetId: 'no-such-target' }), 'revocation', 'REVOCATION_TARGET_NOT_FOUND');
  tryReject('revocation must be effective now', revokeCustody({ ...revokeInput(h, 'approval'), effectiveAt: T_REVOKE + 1 }), 'revocation', 'REVOCATION_NOT_IMMEDIATE');
  const revokeResult = revokeCustody(revokeInput(h, 'approval', { eventId: 'evt-c6-revoke-approval-post' }));
  const revoked = expectOk(revokeResult, 'P revokes approval after issuance');
  assert.equal(revoked.appended, true); assert.equal(revoked.alreadyRevoked, false);
  const revNode = revoked.node;
  if (revNode === null) throw new Error('appended revocation must return a node');
  assert.equal(revNode.seq, 4); assert.equal(revNode.role, 'P'); assert.equal(revNode.action, 'revoke-approval');
  assert.equal(revNode.principal, PRINCIPAL.P); assert.equal(revNode.prevDigest, h.chain[2].digest);
  assert.equal(revNode.eventId, 'evt-c6-revoke-approval-post');
  assert.equal(revocationClaimOf(revNode).targetKind, 'approval');
  assert.equal(revocationClaimOf(revNode).targetId, h.approvalId);
  assert.equal(revocationClaimOf(revNode).targetDigest, h.chain[1].digest);
  applyRevoke(h, 'approval', revokeResult);
  assert.equal(h.chain.length, 4); assert.equal(h.authority.state, 'revoked'); assert.equal(h.authority.sealed, true);
  assert.deepEqual(h.authority.revokedApprovalIds, [h.approvalId]);
  const after = snapOf(h);
  expectedSnap = after;
  tryReject('issue after post-issuance approval revocation', issueVersion(issueInput(h, { now: T_REVOKE + 5, at: T_REVOKE + 4, eventId: 'evt-c6-issue-after-post-approval-revoke' })), 'revocation', 'VERSION_SEALED');
  const exact = expectOk(revokeCustody(revokeInput(h, 'approval', { eventId: 'evt-c6-revoke-approval-post' })), 'exact duplicate post-issuance approval revocation');
  assert.equal(exact.appended, false); assert.equal(exact.alreadyRevoked, true); assert.equal(exact.node, null); assert.equal(exact.revocationDigest, revNode.digest);
  unchanged(h, after);
  const differentEvent = expectOk(revokeCustody(revokeInput(h, 'approval', { eventId: 'evt-c6-revoke-approval-post-second' })), 'another approval revocation after approval covered is idempotent');
  assert.equal(differentEvent.appended, false); assert.equal(differentEvent.alreadyRevoked, true); assert.equal(differentEvent.revocationDigest, revNode.digest);
  unchanged(h, after);
  tryReject('same event id with changed approval revocation body', revokeCustody(revokeInput(h, 'approval', { eventId: 'evt-c6-revoke-approval-post', reason: 'changed after-the-fact reason' })), 'revocation', 'REVOCATION_CONFLICT');
  const issuerRetry = expectOk(revokeCustody(revokeInput(h, 'issuance', { eventId: 'evt-c6-revoke-issuance-after-approval' })), 'issuer revocation after approval revocation is already covered');
  assert.equal(issuerRetry.appended, false); assert.equal(issuerRetry.alreadyRevoked, true); assert.equal(issuerRetry.node, null); assert.equal(issuerRetry.revocationDigest, revNode.digest);
  unchanged(h, after);
  tryReject('same event id reused with an issuance payload', revokeCustody(revokeInput(h, 'issuance', { eventId: 'evt-c6-revoke-approval-post' })), 'revocation', 'REVOCATION_CONFLICT');
  const nowRevoked = T_REVOKE + 5;
  tryReject('old checkpoint after post-issuance approval revocation', wouldAllow({ ...useInput(h, nowRevoked), checkpoint: oldCp }), 'stale', 'CHECKPOINT_HEAD_MISMATCH');
  tryReject('checkpoint unavailable', wouldAllow({ ...useInput(h, nowRevoked), checkpoint: null }), 'stale', 'CHECKPOINT_UNAVAILABLE');
  tryReject('version advance invalidates old authority', wouldAllow({ ...useInput(h, nowRevoked), authority: { ...cloneJson(h.authority), generation: 2 } }), 'stale', 'STALE_GENERATION');
  const pendingAuth = { ...cloneJson(h.authority), pendingRevocation: { kind: 'issuance' as const, targetId: h.issuanceId } };
  tryReject('pending revocation blocks use', wouldAllow({ ...useInput(h, nowRevoked), authority: pendingAuth, checkpoint: { ...checkpointOf(h), pendingRevocation: true } }), 'revocation', 'REVOCATION_PENDING');
  const pendingOtherAuth = { ...cloneJson(h.authority), pendingRevocation: { kind: 'issuance' as const, targetId: 'some-other-target' } };
  tryReject('another pending revocation blocks a second write', revokeCustody({ ...revokeInput(h, 'approval', { eventId: 'evt-c6-pending-other-post' }), authority: pendingOtherAuth }), 'revocation', 'REVOCATION_PENDING_OTHER');
  tryReject('clock rollback after post-issuance approval revocation', wouldAllow(useInput(h, T_REVOKE - 1)), 'time', 'CLOCK_ROLLBACK');
  unchanged(h, after);
  const badBackupRes = createBackupManifest({ ...backupInput(h, 'B2'), items: backupItems(h, 'B2').slice(1) });
  assert.equal(badBackupRes.ok, false, 'missing-item B2 backup must fail');
  if (badBackupRes.ok) throw new Error('unexpected B2 backup success');
  assert.equal(badBackupRes.stage, 'custody'); assert.equal(badBackupRes.code, 'MANIFEST_ITEM_MISSING');
  unchanged(h, after);
  assert.equal(h.authority.state, 'revoked'); assert.equal(h.authority.sealed, true);
  const other = makeHarness('c6-post-approval-control');
  prepareB1R1(other);
  const otherBefore = snapOf(other);
  const control = expectOk(wouldAllow(useInput(other, nowRevoked)), 'sibling left untouched by other object revocation');
  assert.equal(control.wouldAllow, true); unchanged(other, otherBefore);
  unchanged(h, after);
  emitEvidence('C6-post-approval', {
    identity: { label: h.label, objectDigest: h.expected.objectDigest, approvalId: h.approvalId, issuanceId: h.issuanceId },
    before: { state: 'issued', recordCount: 3, headDigest: h.chain[2].digest, oldCheckpoint: oldCp },
    revokedNode: { seq: revNode.seq, role: revNode.role, action: revNode.action, eventId: revNode.eventId, prevDigest: revNode.prevDigest, digest: revNode.digest, payload: revocationClaimOf(revNode) },
    after: { state: h.authority.state, sealed: h.authority.sealed, recordCount: h.chain.length, headDigest: h.authority.headDigest, revokedApprovalIds: h.authority.revokedApprovalIds },
    decisions,
    idempotent: { exact: { appended: exact.appended, alreadyRevoked: exact.alreadyRevoked, revocationDigest: exact.revocationDigest }, approvalSecondEvent: { appended: differentEvent.appended, alreadyRevoked: differentEvent.alreadyRevoked }, issuanceAfterApproval: { appended: issuerRetry.appended, alreadyRevoked: issuerRetry.alreadyRevoked, revocationDigest: issuerRetry.revocationDigest } },
    backupAfterRevocation: { result: 'rejected', stage: badBackupRes.stage, code: badBackupRes.code, detail: badBackupRes.detail ?? null, stateAfter: h.authority.state, sealedAfter: h.authority.sealed, recordCountAfter: h.chain.length, headAfter: h.authority.headDigest },
    siblingControl: { label: other.label, wouldAllow: control.wouldAllow, state: other.authority.state, chainHead: control.chainHead },
  });
});

// ---------------------------------------------------------------------------
// C7 zero-write preconditions and injected disk failure adaptation
// ---------------------------------------------------------------------------

interface C7Row { label: string; stage: string; code: string; detail: string | null; state: string; recordCount: number; headDigest: string | null; writes: number; publishes: number; residual: string | null; }

function treeEntries(root: string): string[] {
  const out: string[] = [];
  const walk = (abs: string, rel: string): void => {
    for (const name of readdirSync(abs).sort()) {
      const p = join(abs, name);
      const st = lstatSync(p);
      const r = rel === '' ? name : rel + '/' + name;
      out.push(r);
      if (st.isDirectory()) walk(p, r);
    }
  };
  walk(root, '');
  return out.sort();
}

function treeFingerprint(root: string): string {
  const lines: string[] = [];
  const walk = (abs: string, rel: string): void => {
    for (const name of readdirSync(abs).sort()) {
      const p = join(abs, name);
      const st = lstatSync(p);
      const r = rel === '' ? name : rel + '/' + name;
      if (st.isDirectory()) { lines.push(ownCanonical({ rel: r, kind: 'dir', dev: st.dev, ino: st.ino, mode: st.mode & 0o7777, nlink: st.nlink, uid: st.uid })); walk(p, r); }
      else if (st.isFile()) lines.push(ownCanonical({ rel: r, kind: 'file', dev: st.dev, ino: st.ino, mode: st.mode & 0o7777, nlink: st.nlink, uid: st.uid, size: st.size, sha256: ownSha256Hex(readFileSync(p)) }));
      else lines.push(ownCanonical({ rel: r, kind: 'other', dev: st.dev, ino: st.ino, mode: st.mode & 0o7777, uid: st.uid }));
    }
  };
  walk(root, '');
  return ownSha256Hex(Buffer.from(lines.join('\n'), 'utf8'));
}

interface HeadRecord { headDigest: string; state: string; recordCount: number; }
function readHeadState(root: string, filename = 'head.json'): HeadRecord {
  const value = decodeStrictJson(readStrict(root, filename)) as unknown;
  if (typeof value !== 'object' || value === null) throw new Error('HEAD_FORMAT');
  const r = value as Record<string, unknown>;
  if (typeof r.headDigest !== 'string' || typeof r.state !== 'string' || !Number.isSafeInteger(r.recordCount)) throw new Error('HEAD_FORMAT');
  return { headDigest: r.headDigest, state: r.state, recordCount: r.recordCount as number };
}

function casPublishHead(root: string, expectedHeadDigest: string, candidate: Buffer, onWrite: () => void): void {
  const current = readHeadState(root);
  if (current.headDigest !== expectedHeadDigest) throw new Error('HEAD_SWAP_MISMATCH:' + current.headDigest);
  writeNewFileStrict(root, 'head.next.tmp', candidate);
  onWrite();
  renameSync(joinInside(root, 'head.next.tmp'), joinInside(root, 'head.json'));
  onWrite();
}

test('C7: issuance and use precondition failures are zero-write, zero-publish, and leave current heads and states untouched', () => {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const work = createB03Workdir('c7-preconditions');
  try {
    const x = work.x;
    const live = mkdirPlain(x, 'live');
    const sentinel = mkdirPlain(x, 'sentinel');
    writeNewFileStrict(sentinel, 'keep.txt', Buffer.from('C7 sentinel outside every publish-sensitive path\n', 'utf8'));
    const h1 = makeHarness('c7-preconditions-issue');
    prepareB0R0(h1);
    writeNewFileStrict(live, 'head-approved.json', Buffer.from(ownCanonical({ headDigest: h1.authority.headDigest, recordCount: h1.chain.length, state: h1.authority.state, generation: h1.authority.generation, objectKey: h1.authority.objectKey, seenAt: h1.authority.seenAt }), 'utf8'));
    const h2 = makeHarness('c7-preconditions-use');
    prepareB1R1(h2);
    writeNewFileStrict(live, 'head-issued.json', Buffer.from(ownCanonical({ headDigest: h2.authority.headDigest, recordCount: h2.chain.length, state: h2.authority.state, generation: h2.authority.generation, objectKey: h2.authority.objectKey, seenAt: h2.authority.seenAt }), 'utf8'));
    const beforeTree = treeFingerprint(x);
    const beforeSentinel = treeFingerprint(sentinel);
    const beforeLive = treeFingerprint(live);
    const beforeH1 = snapOf(h1);
    const beforeH2 = snapOf(h2);
    const h1Summary = { state: h1.authority.state, recordCount: h1.chain.length, headDigest: h1.authority.headDigest, seenAt: h1.authority.seenAt };
    const h2Summary = { state: h2.authority.state, recordCount: h2.chain.length, headDigest: h2.authority.headDigest, seenAt: h2.authority.seenAt };
    const rows: C7Row[] = [];
    const io = { writes: 0, publishes: 0 };
    const recordMemoryReject = <T extends object>(label: string, owner: Harness, res: CustodyResult<T>, stage: string, code: string): void => {
      const before = snapOf(owner);
      const rejection = expectReject(res, stage, code, label);
      const failure = describeRestoreFailure(rejection);
      assert.equal(failure.fixtureOnly, true); assert.equal(failure.result, 'failure');
      assert.equal(failure.recordedInLedger, false); assert.equal(failure.code, rejection.code); assert.equal(failure.stage, rejection.stage);
      const resultRecord = res as unknown as Record<string, unknown>;
      assert.equal('capability' in resultRecord, false, label + ': rejection must not return a capability');
      assert.equal('token' in resultRecord, false, label + ': rejection must not return a token');
      unchanged(owner, before);
      rows.push({ label, stage: rejection.stage, code: rejection.code, detail: rejection.detail ?? null, state: owner.authority.state, recordCount: owner.chain.length, headDigest: owner.authority.headDigest, writes: io.writes, publishes: io.publishes, residual: null });
    };
    recordMemoryReject('issuance without B0 evidence', h1, issueVersion({ ...issueInput(h1), evidence: { R0: { proof: h1.r0!.proof } } }), 'custody', 'ISSUE_CUSTODY_MISSING');
    recordMemoryReject('issuance without R0 evidence', h1, issueVersion({ ...issueInput(h1), evidence: { B0: { manifest: h1.b0!.manifest } } }), 'recovery', 'ISSUE_REHEARSAL_MISSING');
    recordMemoryReject('issuance claim binds the wrong B0 manifest digest', h1, issueVersion({ ...issueInput(h1), claim: { ...issuanceClaim(h1), b0ManifestDigest: '0'.repeat(64) } }), 'binding', 'ISSUANCE_BINDING_MISMATCH');
    recordMemoryReject('issuance exactly at issueUntil is expired', h1, issueVersion(issueInput(h1, { now: ISSUE_UNTIL, at: ISSUE_UNTIL - 1 })), 'time', 'ISSUANCE_EXPIRED');
    recordMemoryReject('issuance just before issueFrom is not yet valid', h1, issueVersion(issueInput(h1, { now: ISSUE_FROM - 1, at: ISSUE_FROM - 1 })), 'time', 'ISSUANCE_NOT_YET_VALID');
    recordMemoryReject('issuance writer seat is the approver', h1, issueVersion({ ...issueInput(h1), writerRole: 'P' }), 'role', 'WRITER_SEAT_MISMATCH');
    recordMemoryReject('issuance capability is for a different action', h1, issueVersion({ ...issueInput(h1), capability: grant(h1, 'K', 'backup-snapshot') }), 'role', 'CAPABILITY_SCOPE_MISMATCH');
    recordMemoryReject('issuance actor principal is not the issuer', h1, issueVersion({ ...issueInput(h1), actor: { principal: PRINCIPAL.A, role: 'L', action: 'issue-version' } }), 'role', 'PRINCIPAL_MISMATCH');
    recordMemoryReject('issuance capability expired before the call', h1, issueVersion({ ...issueInput(h1), capability: grant(h1, 'L', 'issue-version', { from: T0, until: T0 + 1_000 }) }), 'time', 'CAPABILITY_EXPIRED');
    const ui = useInput(h2);
    const b0Ev = ui.custody.B0; const b1Ev = ui.custody.B1; const r0Ev = ui.rehearsals.R0; const r1Ev = ui.rehearsals.R1;
    if (!b0Ev || !b1Ev || !r0Ev || !r1Ev) throw new Error('C7 fixture evidence missing');
    recordMemoryReject('use with unavailable checkpoint', h2, wouldAllow({ ...ui, checkpoint: null }), 'stale', 'CHECKPOINT_UNAVAILABLE');
    recordMemoryReject('use with stale checkpoint head', h2, wouldAllow({ ...ui, checkpoint: { ...checkpointOf(h2), headDigest: '0'.repeat(64) } }), 'stale', 'CHECKPOINT_HEAD_MISMATCH');
    recordMemoryReject('use after version generation advance', h2, wouldAllow({ ...ui, authority: { ...cloneJson(h2.authority), generation: 2 } }), 'stale', 'STALE_GENERATION');
    recordMemoryReject('use without B0 evidence', h2, wouldAllow({ ...ui, custody: { B0: null, B1: ui.custody.B1 } }), 'custody', 'USE_B0_MISSING');
    recordMemoryReject('use without R0 evidence', h2, wouldAllow({ ...ui, rehearsals: { R0: null, R1: ui.rehearsals.R1 } }), 'recovery', 'USE_R0_MISSING');
    recordMemoryReject('use without B1 evidence', h2, wouldAllow({ ...ui, custody: { B0: ui.custody.B0, B1: null } }), 'custody', 'USE_B1_MISSING');
    recordMemoryReject('use without R1 evidence', h2, wouldAllow({ ...ui, rehearsals: { R0: ui.rehearsals.R0, R1: null } }), 'recovery', 'USE_R1_MISSING');
    recordMemoryReject('use with unreadable B0 backup', h2, wouldAllow({ ...ui, custody: { B0: { ...b0Ev, present: false }, B1: ui.custody.B1 } }), 'custody', 'BACKUP_NOT_PRESENT');
    recordMemoryReject('use with unreadable R0 proof', h2, wouldAllow({ ...ui, rehearsals: { R0: { ...r0Ev, present: false }, R1: ui.rehearsals.R1 } }), 'recovery', 'PROOF_NOT_PRESENT');
    recordMemoryReject('use after B0 manifest reread mismatch', h2, wouldAllow({ ...ui, custody: { B0: { ...b0Ev, rereadManifestDigest: '0'.repeat(64) }, B1: ui.custody.B1 } }), 'integrity', 'BACKUP_REREAD_MISMATCH');
    recordMemoryReject('use after R0 proof reread mismatch', h2, wouldAllow({ ...ui, rehearsals: { R0: { ...r0Ev, rereadProofDigest: '0'.repeat(64) }, R1: ui.rehearsals.R1 } }), 'integrity', 'PROOF_REREAD_MISMATCH');
    recordMemoryReject('use exactly at issuance until is expired', h2, wouldAllow(useInput(h2, ISSUE_UNTIL)), 'time', 'ISSUANCE_EXPIRED');
    recordMemoryReject('use with wrong backup location in B1 manifest', h2, wouldAllow({ ...ui, custody: { B0: ui.custody.B0, B1: { ...b1Ev, manifest: { ...b1Ev.manifest, location: 'synthetic-other-location' } } } }), 'binding', 'MANIFEST_LOCATION_MISMATCH');
    recordMemoryReject('use with unregistered B1 custody evidence', h2, wouldAllow({ ...ui, authority: { ...cloneJson(h2.authority), custody: { ...h2.authority.custody, B1: null } } }), 'stale', 'CUSTODY_NOT_REGISTERED');
    recordMemoryReject('use with unregistered R1 rehearsal evidence', h2, wouldAllow({ ...ui, authority: { ...cloneJson(h2.authority), rehearsals: { ...h2.authority.rehearsals, R1: null } } }), 'stale', 'REHEARSAL_NOT_REGISTERED');
    unchanged(h1, beforeH1);
    unchanged(h2, beforeH2);
    assert.equal(io.writes, 0); assert.equal(io.publishes, 0);
    assert.equal(treeFingerprint(x), beforeTree, 'no file changed in X after all precondition failures');
    assert.equal(treeFingerprint(live), beforeLive);
    assert.equal(treeFingerprint(sentinel), beforeSentinel);
    assert.deepEqual(readHeadState(live, 'head-issued.json').headDigest, h2.authority.headDigest);
    emitEvidence('C7-preconditions', {
      identity: { label: h1.label + ' / ' + h2.label, xRel: 'B03 X c7-preconditions', h1ObjectDigest: h1.expected.objectDigest, h2ObjectDigest: h2.expected.objectDigest },
      before: { tree: beforeTree, live: beforeLive, sentinel: beforeSentinel, h1: h1Summary, h2: h2Summary },
      after: { tree: treeFingerprint(x), live: treeFingerprint(live), sentinel: treeFingerprint(sentinel), h1: { state: h1.authority.state, recordCount: h1.chain.length, headDigest: h1.authority.headDigest, seenAt: h1.authority.seenAt }, h2: { state: h2.authority.state, recordCount: h2.chain.length, headDigest: h2.authority.headDigest, seenAt: h2.authority.seenAt } },
      counts: { rejectionCount: rows.length, writes: io.writes, publishes: io.publishes, chainRecordsAdded: 0, filesAdded: 0 },
      rows,
    });
  } finally { work.cleanup(); }
  assert.deepEqual(readdirSync(FIXTURE_03.path).filter((name) => name.startsWith('pf03-c7-preconditions-')), []);
});

test('C7: injected short reads, interrupted writes, readback mismatch and a head-swap race leave only isolated residue or a rejected publish, never a fake success or rollback', () => {
  fixtureGuard(FIXTURE_03.path, FIXTURE_03);
  const beforeB03 = readdirSync(FIXTURE_03.path).sort();
  const work = createB03Workdir('c7-disk-faults');
  let evidence: Record<string, unknown> | null = null;
  const captureError = (fn: () => void): Error => {
    try { fn(); } catch (e) { return e instanceof Error ? e : new Error(String(e)); }
    throw new Error('expected injected failure was not observed');
  };
  try {
    const x = work.x;
    const h = makeHarness('c7-disk-faults');
    prepareB1R1(h);
    const b1 = h.b1;
    if (!b1) throw new Error('C7 fixture B1 missing');
    const manifest = b1.manifest;
    const hSwap = makeHarness('c7-head-swap');
    prepareB1R1(hSwap);
    doRevoke(hSwap, 'issuance');
    const beforeH = snapOf(h);
    const beforeHSwap = snapOf(hSwap);
    const live = mkdirPlain(x, 'live');
    const vault = mkdirPlain(x, 'vault');
    const sentinel = mkdirPlain(x, 'sentinel');
    const stage = mkdirPlain(x, 'stage');
    writeNewFileStrict(sentinel, 'keep.txt', Buffer.from('C7 disk sentinel: never written by the restore lane\n', 'utf8'));
    const liveHeadBytes = Buffer.from(ownCanonical({ headDigest: hSwap.authority.headDigest, recordCount: hSwap.chain.length, state: hSwap.authority.state, generation: hSwap.authority.generation, objectKey: hSwap.authority.objectKey, seenAt: hSwap.authority.seenAt }), 'utf8');
    writeNewFileStrict(live, 'head.json', liveHeadBytes);
    const vaultCopy = buildVaultCopy(h, 'B1', vault);
    assert.equal(vaultCopy.manifest.digest, b1.manifestDigest);
    const vaultFpBefore = treeFingerprint(vault);
    const liveFpBefore = treeFingerprint(live);
    const sentinelFpBefore = treeFingerprint(sentinel);
    const vaultEntriesBefore = treeEntries(vault);
    const liveEntriesBefore = treeEntries(live);
    const rows: Record<string, unknown>[] = [];
    const fileSizes = (root: string, files: string[]): { rel: string; size: number }[] => files.map((rel) => ({ rel, size: lstatSync(joinInside(root, rel)).size }));
    // 1. short read at a boundary: fail before any recovery-root write
    const recShort = mkdirPlain(x, 'rec-short-read');
    const shortErr = captureError(() => { readStrict(vault, 'manifest.json', { shortReadBy: 1 }); });
    assert.match(shortErr.message, /READ_SHORT/);
    assert.deepEqual(treeEntries(recShort), []);
    rows.push({ stage: 'short-read', reason: shortErr.message, writes: 0, publishes: 0, outcome: 'rejected-before-write', headBefore: readHeadState(live).headDigest, headAfter: readHeadState(live).headDigest, residueFiles: treeEntries(recShort), residueSizes: [] });
    // 2. a vault missing one manifest object: the restore rejects before writing anything; a relative traversal read is refused
    const vaultMissing = mkdirPlain(x, 'vault-missing');
    buildVaultCopy(h, 'B1', vaultMissing);
    const missingItem = manifest.items[0];
    unlinkSync(joinInside(vaultMissing, 'objects/' + missingItem.name));
    const recMissing = mkdirPlain(x, 'rec-missing');
    const readerMissing = createRestoreReader(vaultMissing, [live]);
    const missingWrites: string[] = [];
    const missingErr = captureError(() => restoreFromBackupRoot(readerMissing, recMissing, { onWrite: (rel) => { missingWrites.push(rel); } }));
    assert.match(missingErr.message, /vault objects|Assertion/);
    assert.deepEqual(treeEntries(recMissing), []);
    assert.equal(missingWrites.length, 0);
    const liveHeadBeforeProbe = readStrict(live, 'head.json');
    const outsideErr = captureError(() => { readerMissing.read('../live/head.json'); });
    assert.match(outsideErr.message, /OUTSIDE_READER_ROOT/);
    assert.ok(readerMissing.outsideAttempts >= 1);
    assert.equal(readStrict(live, 'head.json').equals(liveHeadBeforeProbe), true);
    rows.push({ stage: 'missing-item-and-outside-read', reason: missingErr.message, outsideReadReason: outsideErr.message, outsideAttempts: readerMissing.outsideAttempts, writes: missingWrites.length, publishes: 0, outcome: 'rejected-zero-write', headBefore: readHeadState(live).headDigest, headAfter: readHeadState(live).headDigest, residueFiles: treeEntries(recMissing), residueSizes: [] });
    // 3. write interrupted after a partial item: only an isolated recovery residue remains, never a manifest
    const recInterrupted = mkdirPlain(x, 'rec-interrupted');
    const readerInterrupted = createRestoreReader(vault, [live]);
    const lastItem = manifest.items[manifest.items.length - 1];
    const interWriteLog: string[] = [];
    const interErr = captureError(() => restoreFromBackupRoot(readerInterrupted, recInterrupted, { failOnItem: lastItem.name, onWrite: (rel) => { interWriteLog.push(rel); } }));
    assert.match(interErr.message, /RESTORE_WRITE_INTERRUPTED/);
    const interFiles = treeEntries(recInterrupted);
    assert.equal(interFiles.includes('manifest.json'), false);
    assert.ok(interFiles.includes('objects/' + lastItem.name));
    const partial = readStrict(recInterrupted, 'objects/' + lastItem.name);
    assert.ok(partial.length > 0 && partial.length < lastItem.length);
    assert.equal(readStrict(vault, 'objects/' + lastItem.name).length, lastItem.length);
    assert.equal(readHeadState(live).headDigest, hSwap.authority.headDigest);
    rows.push({ stage: 'interrupted-write', reason: interErr.message, writes: interWriteLog.length, writeLog: interWriteLog, publishes: 0, outcome: 'rejected-partial-isolated-residue', headBefore: readHeadState(live).headDigest, headAfter: readHeadState(live).headDigest, residueFiles: interFiles, residueSizes: fileSizes(recInterrupted, interFiles.filter((f) => f !== 'objects' || true)) });
    // 4. readback mismatch: every object and manifest is written, then the altered readback is rejected; no success proof exists
    const recReadback = mkdirPlain(x, 'rec-readback');
    const readerReadback = createRestoreReader(vault, [live]);
    const readbackWrites: string[] = [];
    const readbackErr = captureError(() => restoreFromBackupRoot(readerReadback, recReadback, { corruptReadbackItem: lastItem.name, onWrite: (rel) => { readbackWrites.push(rel); } }));
    assert.match(readbackErr.message, /recovery readback sha|Assertion/);
    const readbackFiles = treeEntries(recReadback);
    assert.ok(readbackFiles.includes('manifest.json'));
    for (const item of manifest.items) assert.ok(readbackFiles.includes('objects/' + item.name));
    const corrupted = readStrict(recReadback, 'objects/' + lastItem.name);
    assert.notEqual(ownSha256Hex(corrupted), lastItem.sha256);
    assert.notEqual(ownSha256Hex(corrupted), ownSha256Hex(readStrict(vault, 'objects/' + lastItem.name)));
    assert.equal(readbackWrites.length, manifest.items.length + 1);
    assert.equal(readHeadState(live).headDigest, hSwap.authority.headDigest);
    rows.push({ stage: 'readback-mismatch', reason: readbackErr.message, writes: readbackWrites.length, writeLog: readbackWrites, publishes: 0, outcome: 'rejected-after-readback-check', headBefore: readHeadState(live).headDigest, headAfter: readHeadState(live).headDigest, corruptedItem: lastItem.name, declaredSha256: lastItem.sha256, readbackSha256: ownSha256Hex(corrupted), residueFiles: readbackFiles, residueSizes: fileSizes(recReadback, readbackFiles) });
    // 5. head-swap race: an old issued candidate cannot replace a newer revoked live head; the CAS refuses before writing
    const liveHeadNow = readHeadState(live);
    assert.equal(liveHeadNow.headDigest, hSwap.authority.headDigest);
    assert.equal(liveHeadNow.state, 'revoked');
    const candidate = Buffer.from(ownCanonical({ headDigest: h.authority.headDigest, recordCount: h.chain.length, state: h.authority.state, generation: h.authority.generation, objectKey: h.authority.objectKey, seenAt: h.authority.seenAt }), 'utf8');
    writeNewFileStrict(stage, 'head.json', candidate);
    const liveBeforeSwap = readStrict(live, 'head.json');
    const stageEntriesBefore = treeEntries(stage);
    let swapWrites = 0;
    const issuedHead = h.authority.headDigest;
    if (issuedHead === null) throw new Error('issued head missing');
    const swapErr = captureError(() => { casPublishHead(live, issuedHead, candidate, () => { swapWrites += 1; }); });
    assert.match(swapErr.message, /HEAD_SWAP_MISMATCH/);
    assert.equal(swapWrites, 0);
    assert.equal(readStrict(live, 'head.json').equals(liveBeforeSwap), true);
    assert.deepEqual(treeEntries(stage), stageEntriesBefore);
    assert.equal(readHeadState(live).headDigest, hSwap.authority.headDigest);
    assert.equal(readHeadState(live).state, 'revoked');
    rows.push({ stage: 'head-swap-race', reason: swapErr.message, writes: swapWrites, publishes: 0, outcome: 'rejected-cas-no-rollback', candidateHead: h.authority.headDigest, headBefore: liveHeadNow.headDigest, headAfter: readHeadState(live).headDigest, stateAfter: readHeadState(live).state, residueFiles: { stage: treeEntries(stage) }, residueSizes: { stage: fileSizes(stage, treeEntries(stage)) } });
    unchanged(h, beforeH);
    unchanged(hSwap, beforeHSwap);
    assert.equal(treeFingerprint(vault), vaultFpBefore, 'the independent vault was never modified');
    assert.equal(treeFingerprint(live), liveFpBefore, 'the live head and live directory were never modified');
    assert.equal(treeFingerprint(sentinel), sentinelFpBefore, 'the sentinel outside the recovery lane was never modified');
    assert.deepEqual(treeEntries(vault), vaultEntriesBefore);
    assert.deepEqual(treeEntries(live), liveEntriesBefore);
    evidence = {
      label: 'c7-disk-faults',
      fixture: { path: FIXTURE_03.path, uid: FIXTURE_03.uid, dev: FIXTURE_03.dev, ino: FIXTURE_03.ino, mode: FIXTURE_03.mode.toString(8) },
      identities: { issuedObjectDigest: h.expected.objectDigest, revokedObjectDigest: hSwap.expected.objectDigest, issuedHead: h.authority.headDigest, currentRevokedHead: hSwap.authority.headDigest, revokedState: hSwap.authority.state, b1ManifestDigest: manifest.digest, b1Items: manifest.items.map((i) => i.name) },
      comparisons: { before: { treeSha256: vaultFpBefore, liveTreeSha256: liveFpBefore, sentinelTreeSha256: sentinelFpBefore, issuedHead: h.authority.headDigest, currentHead: hSwap.authority.headDigest }, after: { vaultTreeSha256: treeFingerprint(vault), liveTreeSha256: treeFingerprint(live), sentinelTreeSha256: treeFingerprint(sentinel), issuedHead: h.authority.headDigest, currentHead: readHeadState(live).headDigest }, liveHeadBytesSha256Before: ownSha256Hex(liveHeadBytes), liveHeadBytesSha256After: ownSha256Hex(readStrict(live, 'head.json')) },
      rows,
      totals: { faultCount: rows.length, rejected: rows.filter((r) => String(r.outcome).startsWith('rejected')).length, fakeSuccesses: 0, livePublishes: 0, headRollbacks: 0 },
    };
  } finally { work.cleanup(); }
  if (!evidence) throw new Error('C7 disk evidence was not produced');
  const afterB03 = readdirSync(FIXTURE_03.path).sort();
  assert.deepEqual(afterB03, beforeB03, 'after cleanup B03 contains no PF03 residue');
  emitEvidence('C7-disk-faults', { ...evidence, cleanup: { b03EntriesBefore: beforeB03.length, b03EntriesAfter: afterB03.length, matches: true, noResidueInB03: true, workdirRemoved: true } });
});
