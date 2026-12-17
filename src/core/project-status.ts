/**
 * `project-status.v1` projection: pure functions from scanned blobs to the response envelope.
 *
 * L-001/L-002: the CLI (and later MCP/UI) must consume this one projection; no second copy of any
 * judgement lives elsewhere. No fs, no child_process, no clock: `asOf` is injected and the same
 * input renders a byte-identical envelope (stable ordering everywhere, snapshotId binds content).
 *
 * Fact rule (PF-OBS-01 §二): derived values are `{value,state,reason,evidenceIds}`;
 * `unknown`/`conflict` carry value=null; only a fully enumerated empty collection may be `known []`;
 * missing ledgers, unparsable receipts and truncated scans are never converted to 0.
 */

import { createHash } from 'node:crypto';
import { extractChangedPaths, extractReviewSections, parseReceipt } from './receipt.ts';
import { findSection } from './sections.ts';
import type { Receipt } from './receipt.ts';
import { parseAgentRunLedgerText, resolveStartSemantics } from './agent-runs.ts';
import type { AgentRunEntry, OpenAttemptEntry, RunStartSemantics } from './agent-runs.ts';
import { parseTaskPackageEstimate, parseTaskPackageJson } from './task-package.ts';
import type { TaskPackageEstimate } from './task-package.ts';
import type { FlowConfig } from './config.ts';

export const PROJECT_STATUS_SCHEMA = 'project-status.v1';
export const PROJECT_STATUS_SCHEMA_VERSION = 1;

/** Discovery caps; the command layer enforces them and reports truncation as partial. */
export const STATUS_SCAN_CAPS = {
  maxDepth: 4,
  maxProjects: 25,
  maxEntries: 2000,
  maxDocsPerKind: 200,
  maxFileBytes: 1024 * 1024,
  defaultProjectLimit: 20,
} as const;

// ---------------------------------------------------------------------------
// Fact helpers (the only place these semantics live)
// ---------------------------------------------------------------------------

export type FactState = 'known' | 'unknown' | 'partial' | 'conflict';

export interface Fact<T> {
  value: T | null;
  state: FactState;
  reason: string | null;
  evidenceIds: string[];
}

export function factKnown<T>(value: T, evidenceIds: string[] = []): Fact<T> {
  return { value, state: 'known', reason: null, evidenceIds };
}

export function factUnknown<T>(reason: string, evidenceIds: string[] = []): Fact<T> {
  return { value: null, state: 'unknown', reason, evidenceIds };
}

export function factPartial<T>(value: T, reason: string, evidenceIds: string[] = []): Fact<T> {
  return { value, state: 'partial', reason, evidenceIds };
}

export function factConflict<T>(reason: string, evidenceIds: string[] = []): Fact<T> {
  return { value: null, state: 'conflict', reason, evidenceIds };
}

// ---------------------------------------------------------------------------
// Envelope types
// ---------------------------------------------------------------------------

export interface EvidenceItem {
  id: string;
  projectId: string | null;
  worktreeId: string | null;
  kind:
    | 'flow-config'
    | 'task-package'
    | 'receipt'
    | 'agent-run-ledger'
    | 'agent-run'
    | 'git-head'
    | 'gate-report'
    | 'document';
  docId: string | null;
  revision: string | null;
  locator: string | null;
  runId: string | null;
  attempt: number | null;
}

export interface Diagnostic {
  projectId: string | null;
  code:
    | 'config-invalid'
    | 'config-missing'
    | 'task-package-invalid'
    | 'receipt-invalid'
    | 'receipt-name-ignored'
    | 'ledger-invalid-lines'
    | 'ledger-unreadable'
    | 'ledger-missing'
    | 'run-duplicate-dropped'
    | 'run-key-conflict'
    | 'run-partial'
    | 'scan-permission'
    | 'symlink-skipped'
    | 'scan-depth-cap'
    | 'scan-project-cap'
    | 'scan-entry-cap'
    | 'scan-doc-cap'
    | 'file-too-large'
    | 'git-unavailable'
    | 'receipt-path-out-of-scope'
    | 'doc-frontmatter-invalid'
    | 'latest-version-tie'
    | 'latest-version-undated'
    | 'git-probe-cap'
    | 'git-status-cap';
  count: number;
  reason: string;
  path: string | null;
}

export interface WorktreeStatus {
  worktreeId: string;
  path: string;
  relPath: string;
  head: Fact<string>;
  ref: Fact<string>;
  observedAt: string;
  evidenceIds: string[];
}

export interface StageStatus {
  /** batch id when declared; `unassigned` collects tasks with no explicit batch_id. */
  id: string;
  plannedCount: Fact<number>;
  deliveredCount: Fact<number>;
  acceptedCount: Fact<number>;
  evidenceIds: string[];
}

export interface BatchStatus {
  batchId: string;
  taskIds: string[];
  roleCounts: Record<string, number>;
  evidenceIds: string[];
}

export interface RunStatus {
  taskId: string;
  runId: string;
  attempt: number;
  role: string;
  profile: string;
  modelAlias: string;
  requestedModel: Fact<string>;
  servedModel: Fact<string>;
  agent: Fact<string>;
  plannedAgent: Fact<string>;
  effort: Fact<string>;
  executor: string;
  /** null only for an open (queued/started) attempt with no end event yet. */
  exitCode: number | null;
  signal: string;
  failure: string;
  startedAt: Fact<string>;
  endedAt: Fact<string>;
  observedMinutes: Fact<number>;
  delivered: Fact<boolean>;
  ok: Fact<boolean>;
  deliveryFailure: Fact<string>;
  receiptPresence: Fact<'present' | 'missing'>;
  runningCoverage: Fact<string>;
  worktreeId: string;
  evidenceIds: string[];
  /** PF-RUN-FACTS-01 additive lifecycle fields (emitted only for lifecycle rows). */
  lifecyclePhase?: Fact<'queued' | 'started' | 'ended'>;
  queuedAt?: Fact<string>;
  durationMs?: Fact<number>;
  startSemantics?: Fact<RunStartSemantics>;
  project?: Fact<string>;
  projectKey?: Fact<string>;
  cwdId?: Fact<string>;
  sessionSource?: Fact<string>;
  /** Present only when same-key rows disagree on role (role ambiguity is kept visible). */
  roleCandidates?: Fact<string[]>;
}

export interface BudgetEntry {
  scope: { taskId: string; batchId: string | null };
  unitPolicy: string;
  softMinutes: Fact<number>;
  hardMinutes: Fact<number>;
  actualMinutes: Fact<number>;
  callsPlanned: Fact<number>;
  tokensPlanned: Fact<number>;
  cost: Fact<{ amount: number; currency: string; kind: string }>;
  wallClockMinutes: Fact<number>;
  source: string;
}

export interface BlockerEntry {
  taskId: string;
  source: 'decision' | 'review';
  /** Six-field decision metadata; review blockers carry items only. */
  needs: string | null;
  blocking: Fact<boolean>;
  items: string[];
  locator: string;
  evidenceIds: string[];
}

export interface ReceiptStatus {
  taskId: string;
  status: Fact<string>;
  verifiedAgainst: Fact<string>;
  lastVerified: Fact<string>;
  path: string;
  /** null while the latest version is undecidable (no version is silently bound). */
  sha256: string | null;
  /** Resolved commit and blob of this version's own verified_against binding (null = unresolvable). */
  verifiedCommit: string | null;
  verifiedBlob: string | null;
  worktreeIds: string[];
  conflictWith: string[];
  evidenceIds: string[];
}

export interface DecisionStatus {
  /** Task id of the receipt that carries the verdict (audit receipts are separate tasks). */
  taskId: string;
  outcome: Fact<'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED'>;
  verifiedAgainst: Fact<string>;
  eventTime: Fact<string>;
  path: string;
  /** null while the latest version is undecidable (no version is silently bound). */
  sha256: string | null;
  /** Version binding of the verdict receipt itself (its verified_against, not the reviewed doc's). */
  verifiedCommit: string | null;
  verifiedBlob: string | null;
  evidenceIds: string[];
}

/**
 * One projected document version (PF-OBS-01 §二 documents[]). Versions of the same logical path
 * coexist as separate entries: an older verdict stays bound to the version it verified (red line 4).
 */
export interface DocumentEntry {
  docId: string;
  category: 'plans' | 'tasks' | 'review' | 'evidence' | 'architecture';
  title: string | null;
  relPath: string;
  taskId: string | null;
  batchId: string | null;
  originalStatus: string | null;
  lastVerified: Fact<string>;
  verifiedAgainst: Fact<string>;
  docCommit: string | null;
  docBlob: string | null;
  targetHead: string | null;
  freshness: Fact<'current' | 'expired' | 'unknown'>;
  reason: string | null;
  locator: string | null;
  evidenceIds: string[];
}

export interface ProjectStatus {
  projectId: string;
  name: string;
  path: string;
  worktrees: WorktreeStatus[];
  currentBatchIds: Fact<string[]>;
  stages: StageStatus[];
  batches: Fact<BatchStatus[]>;
  runs: Fact<RunStatus[]>;
  budget: Fact<BudgetEntry[]>;
  blockers: Fact<BlockerEntry[]>;
  latestReceipts: Fact<ReceiptStatus[]>;
  latestDecisions: Fact<DecisionStatus[]>;
  /** All allowlisted document versions (sorted by category, relPath, docId); never empty-claimed on partial scans. */
  documents: DocumentEntry[];
  evidenceIds: string[];
}

export interface ScanStatus {
  roots: string[];
  /** True when any cap (depth/project/entry/doc/file) truncated the enumeration. */
  truncated: boolean;
  caps: typeof STATUS_SCAN_CAPS;
}

export interface ProjectStatusEnvelope {
  schemaVersion: number;
  ok: true;
  schema: typeof PROJECT_STATUS_SCHEMA;
  asOf: string;
  snapshotId: string;
  projects: ProjectStatus[];
  evidence: EvidenceItem[];
  diagnostics: Diagnostic[];
  nextCursor: string | null;
  scan: ScanStatus;
}

// ---------------------------------------------------------------------------
// Command-layer scan input (already read; core parses and projects only)
// ---------------------------------------------------------------------------

export interface ContentBlob {
  /** Project-relative posix path. */
  relPath: string;
  sha256: string;
  text: string;
  /** Every worktree where this identical blob was observed; first = primary. */
  worktreeIds: string[];
}

export interface WorktreeInput {
  worktreeId: string;
  path: string;
  relPath: string;
  head: string | null;
  ref: string | null;
  gitError: string | null;
}

/** A document read (or listed) by the command layer from the allowlisted doc directories. */
export interface DocScanEntry {
  category: 'plans' | 'review' | 'evidence' | 'architecture';
  /** Project-relative posix path. */
  relPath: string;
  /** null when content was not opened (oversized, unreadable, or evidence summary-only). */
  text: string | null;
  /** Content hash when text was read; null otherwise. */
  sha256: string | null;
  worktreeIds: string[];
  /** Why the content was not opened; lands in the freshness reason. */
  notRead: string | null;
}

/**
 * Read-only git facts for one (worktree, path) pair, collected by the command layer.
 * They feed `decideDocumentFreshness` only; the command never interprets them.
 */
export interface DocGitFacts {
  /** Full commit id of the evaluated HEAD for this worktree. */
  targetHead: string | null;
  /** Last commit that touched the path (null = untracked/unreachable). */
  docCommit: string | null;
  /** Blob object id of the path at docCommit/HEAD (null = untracked). */
  docBlob: string | null;
  /** The working copy differs from the committed version (tracked modification). */
  dirty: boolean;
  /** The path has no committed version at target HEAD (new file). */
  untracked: boolean;
  /** The verified_against token resolved to a full commit id (null = unresolved or not probed). */
  verifiedCommit: string | null;
  /** Blob object id of the path at verifiedCommit (null = the path is absent there). */
  blobAtVerified: string | null;
  /** verifiedCommit is targetHead or its ancestor; null = probe unavailable. */
  ancestorOfTarget: boolean | null;
  /** All declared applicability files have identical blobs at verifiedCommit and targetHead. */
  scopeUnchanged: boolean | null;
  /** The document itself exists at verifiedCommit (for self-scoped documents). */
  existsAtVerified: boolean | null;
  /** The repository is a shallow clone. */
  shallow: boolean;
  /** false when git was unreachable or the probes failed. */
  available: boolean;
  /**
   * PF-OBS-01A3-FOLLOWUP F4: the `git status` output exceeded the command-layer line cap, so
   * dirty/untracked could not be observed for this worktree. The shared projection must then keep
   * every dependent judgement conservatively unknown — never read an empty set as "clean".
   */
  statusTruncated?: boolean;
}

export interface ProjectInput {
  projectId: string;
  /** Directory name fallback; the config `project` value wins when readable. */
  name: string;
  config: FlowConfig | null;
  configError: string | null;
  configBlob: { relPath: string; sha256: string } | null;
  primaryWorktreeId: string;
  worktrees: WorktreeInput[];
  taskPackages: ContentBlob[];
  receipts: ContentBlob[];
  ledgers: ContentBlob[];
  /** Worktrees whose ledger file is absent (a missing ledger is unknown, never 0). */
  ledgerMissingWorktrees: string[];
  /** Stat results for ledger-declared receiptPath values, keyed by `worktreeId\0posixPath`. */
  ledgerReceiptPresence: Record<string, 'present' | 'missing' | 'out-of-scope'>;
  /** Directories inside the project that could not be listed (EACCES etc.). */
  unreadableDirs: Array<{ kind: 'tasks' | 'ledgers'; path: string }>;
  /** Blobs skipped by the file-size cap. */
  oversizedFiles: Array<{ relPath: string; worktreeId: string }>;
  /** Task/receipt/ledger sets were fully enumerated (no cap and no unreadable dir). */
  dirsComplete: boolean;
  /** Allowlisted plan/review/architecture/evidence documents (command layer read; evidence stays metadata-only). */
  docs: DocScanEntry[];
  /** Read-only git facts per `worktreeId\0relPath`; absence means the version was not probed. */
  gitFacts: Record<string, DocGitFacts>;
}

export interface ScanInput {
  asOf: string;
  roots: string[];
  /** Caps the command layer hit during discovery. */
  truncated: boolean;
  projects: ProjectInput[];
  /** Discovery diagnostics produced by the command layer (symlinks, permission, caps). */
  scanDiagnostics: Diagnostic[];
}

// ---------------------------------------------------------------------------
// Deterministic ids and evidence
// ---------------------------------------------------------------------------

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Opaque stable project id from (root index, root-relative path). Absolute paths never enter ids. */
export function deriveProjectId(rootIndex: number, relPathFromRoot: string): string {
  return `prj-${sha256(`r${rootIndex}:${relPathFromRoot}`).slice(0, 10)}`;
}

export function deriveWorktreeId(projectId: string, relPathFromRoot: string): string {
  return `wt-${sha256(`${projectId}:${relPathFromRoot}`).slice(0, 8)}`;
}

class EvidenceBook {
  readonly items = new Map<string, EvidenceItem>();

  add(item: EvidenceItem): string {
    if (!this.items.has(item.id)) this.items.set(item.id, item);
    return item.id;
  }
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

const TASK_ID_SAFE = /^[A-Za-z0-9._-]+$/;
const RECEIPT_NAME = /^交付-([A-Za-z0-9._-]+)\.md$/;

function isIsoTime(text: string): boolean {
  return Number.isFinite(Date.parse(text));
}

// ---------------------------------------------------------------------------
// Receipt-side extractors (deterministic, evidence-locatable)
// ---------------------------------------------------------------------------

const DECISION_FIELD = /^-\s*(needs|blocking|question|options|recommendation|consequence)\s*[:：]\s*(.*)$/;
const OUTCOME_LINE = /^\s*(ACCEPTED|CHANGES_REQUESTED|BLOCKED)\b/;
const OUTCOME_INLINE = /(?:结论|conclusion)\s*[:：]?\s*\**\s*(ACCEPTED|CHANGES_REQUESTED|BLOCKED)\b/i;
const AUDITED_STATUSES = new Set(['AUDITED', 'ACCEPTED', 'CHANGES_REQUESTED', 'BLOCKED']);

export interface ParsedDecisionEntry {
  needs: string | null;
  blocking: boolean | null;
  question: string | null;
}

/** Parse `## 需要决定` entries (flat `- field: value` lists; a new `needs:` starts a new entry). */
export function extractDecisionEntries(receipt: Receipt): ParsedDecisionEntry[] {
  const section = findSection(receipt.sections, '需要决定');
  if (section === undefined) return [];
  const entries: ParsedDecisionEntry[] = [];
  let current: Partial<ParsedDecisionEntry> | undefined;
  for (const line of section.lines) {
    const match = DECISION_FIELD.exec(line.trim());
    if (match === null) continue;
    const key = match[1] as 'needs' | 'blocking' | 'question';
    const value = (match[2] ?? '').trim();
    if (key === 'needs') {
      if (current !== undefined) entries.push(normalizeDecision(current));
      current = { needs: value === '' ? null : value };
      continue;
    }
    if (current === undefined) current = {};
    if (key === 'blocking') current.blocking = value === 'true';
    if (key === 'question') current.question = value === '' ? null : value;
  }
  if (current !== undefined) entries.push(normalizeDecision(current));
  return entries;
}

function normalizeDecision(raw: Partial<ParsedDecisionEntry>): ParsedDecisionEntry {
  return { needs: raw.needs ?? null, blocking: raw.blocking ?? null, question: raw.question ?? null };
}

/** Verdict token scan: first line-leading ACCEPTED/CHANGES_REQUESTED/BLOCKED, else inline 结论 token. */
export function extractOutcome(
  receipt: Receipt,
): { outcome: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED'; line: number } | null {
  const lines = receipt.body.split(/\r?\n/);
  let inFence = false;
  let inline: { outcome: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED'; line: number } | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (/^\s{0,3}(?:```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const leading = OUTCOME_LINE.exec(line);
    if (leading !== null) {
      return {
        outcome: leading[1] as 'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED',
        line: receipt.bodyStartLine + index,
      };
    }
    if (inline === null) {
      const match = OUTCOME_INLINE.exec(line);
      if (match !== null) {
        inline = {
          outcome: match[1] as 'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED',
          line: receipt.bodyStartLine + index,
        };
      }
    }
  }
  return inline;
}

// ---------------------------------------------------------------------------
// Document metadata extraction (shared: the command layer uses it to pick git
// probes, the projection uses it to build documents[] — one source, no drift)
// ---------------------------------------------------------------------------

const SUPERSEDE_STATUSES = new Set(['SUPERSEDED', 'REVOKED']);

export interface DocProbe {
  /** Raw front matter `verified_against` (markdown) or `repo.head` (task package JSON). */
  verifiedAgainst: string | null;
  /** Declared applicability scope; excludes the document's own path. */
  scopePaths: string[];
  superseded: boolean;
  /** Structured metadata exists (front matter parsed or JSON parsed). */
  hasMeta: boolean;
  /** Metadata was expected but failed to parse (unclosed front matter / invalid JSON). */
  metaFailed: boolean;
  title: string | null;
  status: string | null;
  lastVerified: string | null;
}

function safeScopePath(raw: string): string | null {
  const p = raw.trim().replace(/\\/g, '/');
  if (p === '' || p.startsWith('/') || p.includes('://')) return null;
  if (p.split('/').some((seg) => seg === '..')) return null;
  if (/[\u0000\n]/.test(p)) return null;
  return p;
}

function isSupersedeStatus(status: string | null): boolean {
  return status !== null && SUPERSEDE_STATUSES.has(status.trim().toUpperCase());
}

/**
 * Extract the verification binding and declared scope of one document version.
 * `text === null` (never opened) yields an empty probe; the freshness rule turns that into unknown.
 */
export function documentProbe(relPath: string, text: string | null): DocProbe {
  const base: DocProbe = {
    verifiedAgainst: null, scopePaths: [], superseded: false,
    hasMeta: false, metaFailed: false, title: null, status: null, lastVerified: null,
  };
  if (text === null) return base;
  if (relPath.endsWith('.json')) {
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(text) as Record<string, unknown>;
    } catch {
      base.metaFailed = true;
      return base;
    }
    if (raw === null || typeof raw !== 'object') {
      base.metaFailed = true;
      return base;
    }
    base.hasMeta = true;
    if (typeof raw.title === 'string' && raw.title.trim() !== '') base.title = raw.title.trim();
    if (typeof raw.status === 'string' && raw.status.trim() !== '') base.status = raw.status.trim();
    const repo = raw.repo;
    if (repo !== null && typeof repo === 'object') {
      const head = (repo as Record<string, unknown>).head;
      if (typeof head === 'string' && head.trim() !== '') base.verifiedAgainst = head.trim();
    }
    if (Array.isArray(raw.allowed_paths)) {
      for (const ap of raw.allowed_paths) {
        if (typeof ap !== 'string') continue;
        const p = safeScopePath(ap);
        if (p !== null && p !== relPath && !base.scopePaths.includes(p)) base.scopePaths.push(p);
      }
    }
    base.superseded = isSupersedeStatus(base.status);
    return base;
  }
  try {
    const receipt = parseReceipt(text);
    base.hasMeta = true;
    const f = receipt.frontMatter;
    if (f.title !== undefined && f.title.trim() !== '') base.title = f.title.trim();
    if (f.status !== undefined && f.status.trim() !== '') base.status = f.status.trim();
    if (f.last_verified !== undefined && f.last_verified.trim() !== '') base.lastVerified = f.last_verified.trim();
    if (f.verified_against !== undefined && f.verified_against.trim() !== '') base.verifiedAgainst = f.verified_against.trim();
    if (isSupersedeStatus(base.status)) base.superseded = true;
    const sup = ((f.superseded_by ?? '') + (f.replaced_by ?? '')).trim();
    if (sup !== '') base.superseded = true;
    if (f.applies_to !== undefined && f.applies_to.trim() !== '') {
      for (const seg of f.applies_to.split(/[\s,，、]+/)) {
        const p = safeScopePath(seg);
        if (p !== null && p !== relPath && !base.scopePaths.includes(p)) base.scopePaths.push(p);
      }
    }
    if (RECEIPT_NAME.test(relPath.split('/').pop() ?? relPath)) {
      for (const decl of extractChangedPaths(receipt)) {
        const p = safeScopePath(decl.path);
        if (p !== null && p !== relPath && !base.scopePaths.includes(p)) base.scopePaths.push(p);
      }
    }
    if (base.title === null) {
      const m = /^#\s+(.+)$/m.exec(receipt.body);
      if (m !== null && m[1] !== undefined && m[1].trim() !== '') base.title = m[1].trim();
    }
  } catch {
    base.metaFailed = true;
  }
  return base;
}

// ---------------------------------------------------------------------------
// Freshness state machine (the only place current/expired/unknown is judged)
// ---------------------------------------------------------------------------

export type DocFreshness = 'current' | 'expired' | 'unknown';

export interface FreshnessInput {
  /** Whether the document content was opened (evidence and oversized files are not). */
  contentRead: boolean;
  notReadReason: string | null;
  hasFrontMatter: boolean;
  superseded: boolean;
  verifiedDeclared: boolean;
  /** The document declares an applicability scope (scope paths excluding itself); otherwise self-scoped. */
  declaredScope: boolean;
  /** Another version of the same logical path is bound to a current commit (red line 4: not expired). */
  replacementBinding: boolean;
  facts: DocGitFacts | null;
}

export interface FreshnessVerdict {
  freshness: DocFreshness;
  reason: string | null;
}

// ---------------------------------------------------------------------------
// Latest-by-date (PF-OBS-01A3-FOLLOWUP F1 — the lead caliber for audit F2)
// ---------------------------------------------------------------------------

/** Where a version's provable date came from; recorded so ties are explainable per version. */
export type LatestDateSource = 'front-matter' | 'file-name';

export interface ProvableDate {
  date: string;
  source: LatestDateSource;
}

function validIsoDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m === null) return false;
  const parsed = Date.parse(text + 'T00:00:00Z');
  if (Number.isNaN(parsed)) return false;
  const d = new Date(parsed);
  return (
    d.getUTCFullYear() === Number(m[1]) &&
    d.getUTCMonth() + 1 === Number(m[2]) &&
    d.getUTCDate() === Number(m[3])
  );
}

/**
 * Provable YYYY-MM-DD date carried by a file name: a single distinct token, optionally repeated
 * identically. Two different tokens mean the name does not provably date the version.
 */
export function latestDateTokenFromName(name: string): ProvableDate | null {
  const tokens = new Set<string>();
  for (const m of name.matchAll(/(?<!\d)(\d{4}-\d{2}-\d{2})(?!\d)/g)) {
    if (m[1] !== undefined) tokens.add(m[1]);
  }
  if (tokens.size !== 1) return null;
  const date = [...tokens][0] ?? '';
  if (!validIsoDate(date)) return null;
  return { date, source: 'file-name' };
}

/**
 * The provable date of one document/receipt version (lead caliber): front matter `last_verified`
 * (YYYY-MM-DD; a full ISO timestamp is accepted and normalized to its date part), else a single
 * YYYY-MM-DD token in the file name. Anything else is NOT a date — and content hashes are never a
 * recency signal (that silent pick was audit F2).
 */
export function parseProvableVersionDate(relPath: string, lastVerifiedRaw: string | null | undefined): ProvableDate | null {
  const raw = (lastVerifiedRaw ?? '').trim();
  if (raw !== '') {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
    if (m !== null && m[1] !== undefined && validIsoDate(m[1])) {
      if (raw === m[1]) return { date: m[1], source: 'front-matter' };
      const sep = raw.charAt(10);
      if ((sep === 'T' || sep === ' ') && !Number.isNaN(Date.parse(raw))) {
        return { date: m[1], source: 'front-matter' };
      }
    }
  }
  return latestDateTokenFromName(relPath.split('/').pop() ?? relPath);
}

export type LatestPickOutcome = 'decided' | 'tie' | 'undated';

export interface LatestPick<T> {
  /** the winner; null unless outcome is `decided` (no silent pick on ambiguity) */
  primary: T | null;
  outcome: LatestPickOutcome;
  winnerDate: string | null;
  reason: string | null;
}

/**
 * Pick the latest version by provable date only. `items` must be in a stable order (the caller
 * sorts candidates by content sha purely for determinism of the input list — never as recency).
 * Single version: decided trivially. Multiple versions: all must carry a date, and exactly one
 * must hold the maximum, or the caller must surface `tie`/`undated` instead of choosing.
 */
export function pickLatestByVersionDate<T>(items: T[], getDate: (item: T) => ProvableDate | null): LatestPick<T> {
  if (items.length === 0) {
    return { primary: null, outcome: 'undated', winnerDate: null, reason: 'no versions to order' };
  }
  if (items.length === 1) {
    const only = items[0] as T;
    return { primary: only, outcome: 'decided', winnerDate: getDate(only)?.date ?? null, reason: null };
  }
  const dated = items.map((item) => ({ item, date: getDate(item) }));
  const undatedCount = dated.filter((d) => d.date === null).length;
  if (undatedCount > 0) {
    return {
      primary: null,
      outcome: 'undated',
      winnerDate: null,
      reason: undatedCount + ' of ' + items.length + ' versions carry no provable YYYY-MM-DD date; the set is incomparable',
    };
  }
  let maxDate = '';
  for (const d of dated) {
    const value = d.date?.date ?? '';
    if (value > maxDate) maxDate = value;
  }
  const winners = dated.filter((d) => d.date?.date === maxDate);
  if (winners.length === 1) {
    return { primary: winners[0]?.item ?? null, outcome: 'decided', winnerDate: maxDate, reason: null };
  }
  return {
    primary: null,
    outcome: 'tie',
    winnerDate: maxDate,
    reason: winners.length + ' versions share the newest provable date ' + maxDate + ' with different content; none may be silently preferred',
  };
}

/**
 * Three-state freshness (PF-OBS-01 §二/§四 A3). Only explicit supersession or a changed declared
 * applicability scope without a newer binding produces `expired`; a HEAD advance or a later verdict
 * commit alone never does. Everything that cannot be proven is `unknown` with a visible reason.
 */
export function decideDocumentFreshness(input: FreshnessInput): FreshnessVerdict {
  if (input.facts === null) {
    return { freshness: 'unknown', reason: 'no git facts for this version (the worktree was not probed)' };
  }
  const f = input.facts;
  if (!f.available) {
    return { freshness: 'unknown', reason: 'git object queries failed for the worktree; version position unverifiable' };
  }
  if (f.statusTruncated === true) {
    return {
      freshness: 'unknown',
      reason: 'git status output exceeded the line cap; dirty/untracked changes are not observable; the worktree is conservatively unknown',
    };
  }
  if (!input.contentRead) {
    return { freshness: 'unknown', reason: 'document content not read: ' + (input.notReadReason ?? 'not opened') };
  }
  if (!input.hasFrontMatter) {
    return { freshness: 'unknown', reason: 'no parseable front matter; original status and scope unverifiable' };
  }
  if (input.superseded) {
    return { freshness: 'expired', reason: 'front matter status marks this document superseded/revoked' };
  }
  if (f.targetHead === null) {
    return { freshness: 'unknown', reason: 'target HEAD is not observable for the evaluated worktree' };
  }
  if (f.dirty || f.untracked) {
    return { freshness: 'unknown', reason: 'uncommitted change affects the judgment; the evaluated version is not the committed one' };
  }
  if (!input.verifiedDeclared) {
    return { freshness: 'unknown', reason: 'no verified_against declared; the applicability scope is unknown' };
  }
  if (f.verifiedCommit === null) {
    return {
      freshness: 'unknown',
      reason: 'verified_against cannot be resolved to a commit object'
        + (f.shallow ? ' (repository is a shallow clone; objects may be missing)' : ' (object missing locally or not a commit reference)'),
    };
  }
  if (f.ancestorOfTarget === null) {
    return { freshness: 'unknown', reason: 'ancestry between the verified commit and target HEAD could not be probed' };
  }
  if (!f.ancestorOfTarget) {
    return { freshness: 'unknown', reason: 'verified commit is not an ancestor of the evaluated HEAD (divergent history)' };
  }
  if (!input.declaredScope && f.existsAtVerified === false) {
    return { freshness: 'unknown', reason: 'document has no committed blob at its own verified commit; self-scope not comparable' };
  }
  if (f.scopeUnchanged === null) {
    return { freshness: 'unknown', reason: 'declared applicability scope could not be compared at the verified commit' };
  }
  if (f.scopeUnchanged) {
    return { freshness: 'current', reason: null };
  }
  if (input.replacementBinding) {
    return { freshness: 'unknown', reason: 'declared scope changed after this version; a newer version of the path carries the current binding' };
  }
  return { freshness: 'expired', reason: 'declared applicability files changed after the verified commit without a newer binding' };
}

interface TaskFacts {
  taskId: string;
  batchId: string | null;
  role: string | null;
  title: string | null;
  estimate: TaskPackageEstimate | null;
  criteriaCount: number;
  evidenceId: string;
  relPath: string;
}

interface ReceiptFacts {
  taskId: string;
  receipt: Receipt;
  blob: ContentBlob;
  evidenceId: string;
}

interface ProjectProjection {
  project: ProjectStatus;
  evidence: EvidenceItem[];
  diagnostics: Diagnostic[];
}

function gitFactKey(worktreeId: string, relPath: string): string {
  return worktreeId + '\u0000' + relPath;
}

function categoryForRelPath(relPath: string): DocumentEntry['category'] | null {
  if (relPath.startsWith('docs/engineering/plans/')) return 'plans';
  if (relPath.startsWith('docs/engineering/review/')) return 'review';
  if (relPath.startsWith('docs/engineering/evidence/') && relPath !== 'docs/engineering/evidence/agent-runs.jsonl') return 'evidence';
  if (relPath.startsWith('docs/architecture/') || relPath.startsWith('docs/design/') || relPath === 'docs/DESIGN.md') return 'architecture';
  if (relPath.startsWith('docs/engineering/tasks/')) return 'tasks';
  return null;
}

const RECEIPT_SECTION_LOCATORS = ['逐条判据', '验证证据', '变更文件'];

function documentLocator(relPath: string, text: string | null): string | null {
  if (text === null) return relPath;
  if (RECEIPT_NAME.test(relPath.split('/').pop() ?? relPath)) {
    try {
      const receipt = parseReceipt(text);
      for (const keyword of RECEIPT_SECTION_LOCATORS) {
        const section = findSection(receipt.sections, keyword);
        if (section !== undefined) return relPath + '#sec=' + section.title;
      }
    } catch {
      // unparsable metadata: the plain path stays the locator; freshness already says unknown
    }
  }
  return relPath;
}

interface DocVersion {
  category: DocumentEntry['category'];
  relPath: string;
  sha256: string | null;
  text: string | null;
  notRead: string | null;
  worktreeId: string;
  probe: DocProbe;
  facts: DocGitFacts | null;
}

/**
 * Build the documents[] projection: one entry per (relPath, content version),
 * never one overwriting another (red line 4). Deduplicates identical versions
 * across worktrees exactly like the blob merge above.
 */
function buildDocuments(
  projectId: string,
  input: ProjectInput,
  tasks: Map<string, TaskFacts>,
  evidence: EvidenceBook,
  pushDiag: (code: Diagnostic['code'], count: number, reason: string, path?: string) => void,
): DocumentEntry[] {
  const byKey = new Map<string, DocVersion>();
  const add = (
    category: DocumentEntry['category'],
    relPath: string,
    contentSha: string | null,
    text: string | null,
    notRead: string | null,
    worktreeId: string,
  ): void => {
    const key = relPath + '#' + (contentSha ?? notRead ?? 'n/a');
    if (byKey.has(key)) return;
    byKey.set(key, {
      category,
      relPath,
      sha256: contentSha,
      text,
      notRead,
      worktreeId,
      probe: documentProbe(relPath, text),
      facts: input.gitFacts[gitFactKey(worktreeId, relPath)] ?? null,
    });
  };
  for (const b of input.taskPackages) add('tasks', b.relPath, b.sha256, b.text, null, b.worktreeIds[0] ?? '');
  for (const b of input.receipts) add('tasks', b.relPath, b.sha256, b.text, null, b.worktreeIds[0] ?? '');
  for (const d of input.docs) add(d.category, d.relPath, d.sha256, d.text, d.notRead, d.worktreeIds[0] ?? '');
  for (const o of input.oversizedFiles) {
    const cat = categoryForRelPath(o.relPath);
    if (cat === null) continue;
    add(cat, o.relPath, null, null, 'file exceeds the read cap', o.worktreeId);
  }
  const versions = [...byKey.values()];
  const taskByPath = new Map<string, { taskId: string; batchId: string | null }>();
  for (const t of tasks.values()) taskByPath.set(t.relPath, { taskId: t.taskId, batchId: t.batchId });
  const entries: DocumentEntry[] = [];
  for (const v of versions) {
    const name = v.relPath.split('/').pop() ?? v.relPath;
    let taskId: string | null = null;
    let batchId: string | null = null;
    if (v.category === 'tasks') {
      const hit = taskByPath.get(v.relPath);
      if (hit !== undefined) {
        taskId = hit.taskId;
        batchId = hit.batchId;
      } else if (name.endsWith('.task.json')) {
        taskId = name.replace(/\.task\.json$/, '');
        batchId = tasks.get(taskId)?.batchId ?? null;
      } else {
        const m = RECEIPT_NAME.exec(name);
        if (m !== null && m[1] !== undefined) {
          taskId = m[1];
          batchId = tasks.get(taskId)?.batchId ?? null;
        }
      }
    }
    if (v.text !== null && v.probe.metaFailed && !v.relPath.endsWith('.json')) {
      pushDiag('doc-frontmatter-invalid', 1, 'document metadata failed to parse; the version projects as unknown', v.relPath);
    }
    const docId = 'doc-' + sha256(v.relPath + '#' + (v.sha256 ?? v.notRead ?? 'n/a')).slice(0, 10);
    const kind: EvidenceItem['kind'] = v.category === 'tasks'
      ? (RECEIPT_NAME.test(name) ? 'receipt' : 'task-package')
      : 'document';
    const locator = documentLocator(v.relPath, v.text);
    const evId = evidence.add({
      id: 'ev-' + projectId + '-' + docId,
      projectId,
      worktreeId: v.worktreeId === '' ? null : v.worktreeId,
      kind,
      docId,
      revision: v.sha256,
      locator,
      runId: null,
      attempt: null,
    });
    const replacementBinding = versions.some(
      (o) => o !== v
        && o.relPath === v.relPath
        && o.sha256 !== v.sha256
        && o.facts !== null
        && o.facts.available
        && o.facts.verifiedCommit !== null
        && o.facts.ancestorOfTarget === true
        && o.facts.scopeUnchanged === true,
    );
    const verdict = decideDocumentFreshness({
      contentRead: v.text !== null,
      notReadReason: v.notRead,
      hasFrontMatter: v.probe.hasMeta,
      superseded: v.probe.superseded,
      verifiedDeclared: v.probe.verifiedAgainst !== null,
      declaredScope: v.probe.scopePaths.length > 0,
      replacementBinding,
      facts: v.facts,
    });
    // PF-OBS-01A3-F2 (lead caliber, closing FOLLOWUP F2): an undecidable freshness verdict
    // projects as state=unknown with value=null (the shared factUnknown semantics, plan §二);
    // a decided verdict stays state=known carrying its actual tri-state string — current and
    // expired are never downgraded. The reason survives both branches; entry.reason is untouched.
    const freshness: Fact<'current' | 'expired' | 'unknown'> =
      verdict.freshness === 'unknown'
        ? factUnknown<'current' | 'expired' | 'unknown'>(
            verdict.reason ?? 'freshness cannot be decided', [evId])
        : {
            value: verdict.freshness,
            state: 'known',
            reason: verdict.freshness === 'current' ? null : verdict.reason,
            evidenceIds: [evId],
          };
    entries.push({
      docId,
      category: v.category,
      title: v.probe.title,
      relPath: v.relPath,
      taskId,
      batchId,
      originalStatus: v.probe.status,
      lastVerified: v.probe.lastVerified !== null
        ? factKnown(v.probe.lastVerified, [evId])
        : factUnknown<string>('no last_verified in the document metadata', [evId]),
      verifiedAgainst: v.probe.verifiedAgainst !== null
        ? factKnown(v.probe.verifiedAgainst, [evId])
        : factUnknown<string>('no verified_against in the document metadata', [evId]),
      docCommit: v.facts?.docCommit ?? null,
      docBlob: v.facts?.docBlob ?? null,
      targetHead: v.facts?.targetHead ?? null,
      freshness,
      reason: verdict.reason,
      locator,
      evidenceIds: [evId],
    });
  }
  entries.sort(
    (a, b) => compareStr(a.category, b.category) || compareStr(a.relPath, b.relPath) || compareStr(a.docId, b.docId),
  );
  return entries;
}

function projectOne(input: ProjectInput, evidence: EvidenceBook, asOf: string): ProjectProjection {
  const projectId = input.projectId;
  const diagnostics: Diagnostic[] = [];
  const pushDiag = (code: Diagnostic['code'], count: number, reason: string, path: string | null = null): void => {
    diagnostics.push({ projectId, code, count, reason, path });
  };

  // -- config / name ---------------------------------------------------------
  const configEvidenceId =
    input.configBlob === null
      ? null
      : evidence.add({
          id: `ev-${projectId}-flow-config`,
          projectId,
          worktreeId: input.primaryWorktreeId,
          kind: 'flow-config',
          docId: input.configBlob.relPath,
          revision: input.configBlob.sha256,
          locator: input.configBlob.relPath,
          runId: null,
          attempt: null,
        });
  if (input.config === null) {
    pushDiag('config-invalid', 1, input.configError ?? '.flow.json is unreadable or invalid', input.configBlob?.relPath ?? null);
  }
  const name = input.config?.project ?? input.name;
  const primaryPath = input.worktrees.find((w) => w.worktreeId === input.primaryWorktreeId)?.path ?? '';

  // -- worktrees ---------------------------------------------------------------
  const worktrees: WorktreeStatus[] = input.worktrees.map((wt) => {
    const evIds: string[] = [];
    let head: Fact<string>;
    let ref: Fact<string>;
    if (wt.head !== null) {
      const evId = evidence.add({
        id: `ev-${projectId}-git-head-${wt.worktreeId}`,
        projectId,
        worktreeId: wt.worktreeId,
        kind: 'git-head',
        docId: null,
        revision: wt.head,
        locator: null,
        runId: null,
        attempt: null,
      });
      evIds.push(evId);
      head = factKnown(wt.head, [evId]);
      ref =
        wt.ref !== null
          ? factKnown(wt.ref, [evId])
          : factUnknown('git reported a HEAD but no branch name (detached or read failure)', [evId]);
    } else {
      head = factUnknown(wt.gitError ?? 'git HEAD is unreadable for this worktree');
      ref = factUnknown(wt.gitError ?? 'git ref is unreadable for this worktree');
      pushDiag('git-unavailable', 1, wt.gitError ?? 'git HEAD/ref unreadable', wt.path);
    }
    return {
      worktreeId: wt.worktreeId,
      path: wt.path,
      relPath: wt.relPath,
      head,
      ref,
      observedAt: asOf,
      evidenceIds: evIds,
    };
  });

  // -- task packages -----------------------------------------------------------
  const tasks = new Map<string, TaskFacts>();
  const taskParseFailures: string[] = [];
  const sortedPackages = [...input.taskPackages].sort((a, b) => compareStr(a.relPath, b.relPath));
  for (const blob of sortedPackages) {
    const filenameId = (blob.relPath.split('/').pop() ?? blob.relPath).replace(/\.task\.json$/, '');
    let parsed;
    try {
      parsed = parseTaskPackageJson(blob.text);
    } catch (error) {
      taskParseFailures.push(blob.relPath);
      pushDiag('task-package-invalid', 1, `task package failed to parse: ${error instanceof Error ? error.message : String(error)}`, blob.relPath);
      continue;
    }
    const taskId = parsed.task.id;
    if (!TASK_ID_SAFE.test(taskId) || !TASK_ID_SAFE.test(filenameId)) {
      taskParseFailures.push(blob.relPath);
      pushDiag('task-package-invalid', 1, `task id or file name carries unsupported characters: ${taskId || filenameId}`, blob.relPath);
      continue;
    }
    if (taskId !== filenameId) {
      pushDiag('task-package-invalid', 1, `task package id ${taskId} differs from file name ${filenameId}; content id wins`, blob.relPath);
    }
    let estimate = parsed.task.estimate ?? null;
    try {
      estimate = parseTaskPackageEstimate(JSON.parse(blob.text) as Record<string, unknown>);
    } catch (error) {
      estimate = null;
      pushDiag('task-package-invalid', 1, `estimate block invalid: ${error instanceof Error ? error.message : String(error)}`, blob.relPath);
    }
    const raw = JSON.parse(blob.text) as Record<string, unknown>;
    const rawBatch = raw.batch_id;
    const batchId = typeof rawBatch === 'string' && rawBatch.trim() !== '' ? rawBatch.trim() : null;
    const evId = evidence.add({
      id: `ev-${projectId}-task-${taskId}`,
      projectId,
      worktreeId: blob.worktreeIds[0] ?? null,
      kind: 'task-package',
      docId: taskId,
      revision: blob.sha256,
      locator: blob.relPath,
      runId: null,
      attempt: null,
    });
    if (tasks.has(taskId)) {
      pushDiag('run-key-conflict', 1, `task id ${taskId} appears in more than one task package file; first (sorted path) kept`, blob.relPath);
      continue;
    }
    tasks.set(taskId, {
      taskId,
      batchId,
      role: typeof raw.role === 'string' ? raw.role : null,
      title: parsed.task.title ?? null,
      estimate,
      criteriaCount: parsed.task.criteria.length,
      evidenceId: evId,
      relPath: blob.relPath,
    });
  }
  if (!input.dirsComplete && input.unreadableDirs.some((d) => d.kind === 'tasks')) {
    for (const d of input.unreadableDirs.filter((x) => x.kind === 'tasks')) {
      pushDiag('scan-permission', 1, 'task directory is unreadable; planned counts cover only the readable listing', d.path);
    }
  }

  // -- receipts ------------------------------------------------------------------
  const receipts = new Map<string, ReceiptFacts[]>();
  const receiptCoverageGaps = new Set<string>();
  const sortedReceipts = [...input.receipts].sort((a, b) => compareStr(a.relPath, b.relPath));
  for (const blob of sortedReceipts) {
    const nameMatch = RECEIPT_NAME.exec(blob.relPath.split('/').pop() ?? blob.relPath);
    if (nameMatch === null) {
      pushDiag('receipt-name-ignored', 1, 'receipt file name does not match 交付-<taskId>.md; not projected', blob.relPath);
      continue;
    }
    const taskId = nameMatch[1] ?? '';
    let receipt: Receipt;
    try {
      receipt = parseReceipt(blob.text);
    } catch (error) {
      receiptCoverageGaps.add(taskId);
      pushDiag('receipt-invalid', 1, `receipt front matter failed to parse: ${error instanceof Error ? error.message : String(error)}`, blob.relPath);
      continue;
    }
    const evId = evidence.add({
      id: `ev-${projectId}-receipt-${taskId}-${shortSha(blob.sha256)}`,
      projectId,
      worktreeId: blob.worktreeIds[0] ?? null,
      kind: 'receipt',
      docId: taskId,
      revision: blob.sha256,
      locator: blob.relPath,
      runId: null,
      attempt: null,
    });
    const list = receipts.get(taskId) ?? [];
    list.push({ taskId, receipt, blob, evidenceId: evId });
    receipts.set(taskId, list);
  }
  if (!input.dirsComplete && input.unreadableDirs.some((d) => d.kind === 'tasks')) {
    receiptCoverageGaps.add('__directory-unreadable__');
  }
  for (const oversized of input.oversizedFiles) {
    pushDiag('file-too-large', 1, 'file exceeds the read cap and was skipped', oversized.relPath);
    if (RECEIPT_NAME.test(oversized.relPath.split('/').pop() ?? '')) {
      receiptCoverageGaps.add((RECEIPT_NAME.exec(oversized.relPath.split('/').pop() ?? '') ?? [])[1] ?? oversized.relPath);
    } else if (oversized.relPath.endsWith('.task.json')) {
      taskParseFailures.push(oversized.relPath);
    }
  }

  // -- ledger runs -----------------------------------------------------------
  const runKey = (taskId: string, runId: string, attempt: number): string => taskId + '|' + runId + '|' + attempt;
  type LedgerEntry =
    | { kind: 'ended'; record: AgentRunEntry; worktreeId: string; blobRelPath: string; lineNo: number }
    | { kind: 'open'; open: OpenAttemptEntry; worktreeId: string; blobRelPath: string; lineNo: number };
  const ledgerRecords: LedgerEntry[] = [];
  for (const blob of [...input.ledgers].sort((a, b) => compareStr(a.relPath, b.relPath))) {
    for (const worktreeId of blob.worktreeIds) {
      const parsed = parseAgentRunLedgerText(blob.text, true);
      const lines = blob.text.split(/\r?\n/);
      let lineNo = 0;
      let counted = 0;
      for (const line of lines) {
        lineNo += 1;
        if (line.trim() === '') continue;
        try {
          JSON.parse(line);
        } catch {
          counted += 1;
          continue;
        }
        counted += 1;
      }
      if (parsed.invalid > 0) {
        pushDiag('ledger-invalid-lines', parsed.invalid, parsed.invalid + ' ledger line(s) failed validation and were not projected', blob.relPath);
      }
      const evId = evidence.add({
        id: 'ev-' + projectId + '-ledger-' + worktreeId,
        projectId,
        worktreeId,
        kind: 'agent-run-ledger',
        docId: null,
        revision: blob.sha256,
        locator: blob.relPath,
        runId: null,
        attempt: null,
      });
      void evId;
      const locateLine = (match: (candidate: Record<string, unknown>) => boolean): number => {
        for (let i = 0; i < lines.length; i += 1) {
          const text = (lines[i] ?? '').trim();
          if (text === '') continue;
          try {
            const candidate = JSON.parse(text) as Record<string, unknown>;
            if (match(candidate)) return i + 1;
          } catch {
            // bad line; keep scanning
          }
        }
        return -1;
      };
      let seenIndex = 0;
      for (const record of parsed.records) {
        // locate a plausible line number for evidence: first line whose parse matches the record
        const located = locateLine(
          (candidate) =>
            candidate.runId === record.runId &&
            candidate.attempt === record.attempt &&
            candidate.taskId === record.taskId &&
            (record.phase === 'ended' ? candidate.phase === 'ended' : candidate.phase === undefined),
        );
        seenIndex += 1;
        ledgerRecords.push({
          kind: 'ended',
          record,
          worktreeId,
          blobRelPath: blob.relPath,
          lineNo: located > 0 ? located : seenIndex,
        });
      }
      for (const open of parsed.openAttempts) {
        const located = locateLine(
          (candidate) =>
            candidate.runId === open.runId &&
            candidate.attempt === open.attempt &&
            candidate.taskId === open.taskId &&
            candidate.phase === open.phase,
        );
        seenIndex += 1;
        ledgerRecords.push({
          kind: 'open',
          open,
          worktreeId,
          blobRelPath: blob.relPath,
          lineNo: located > 0 ? located : seenIndex,
        });
      }
    }
  }
  const allLedgersMissing = input.ledgerMissingWorktrees.length >= input.worktrees.length && input.ledgers.length === 0;
  if (allLedgersMissing) {
    pushDiag('ledger-missing', input.worktrees.length, 'no dispatch ledger found in any worktree; run absence is unknown, not zero', null);
  }

  // Group by (taskId, runId, attempt): identical rows collapse; different rows conflict;
  // an open queued/started row paired with an end row merges into one attempt instead of
  // being mistaken for a conflict (the end row's `at` is its closing time, never reused as
  // a start anchor to stack durationMs a second time).
  type EndedEntry = Extract<LedgerEntry, { kind: 'ended' }>;
  type OpenEntry = Extract<LedgerEntry, { kind: 'open' }>;
  const groups = new Map<string, { ended: EndedEntry[]; open: OpenEntry[] }>();
  const endedSeen = new Map<string, Set<string>>();
  const openSeen = new Map<string, Set<string>>();
  let dupDropped = 0;
  for (const entry of ledgerRecords) {
    const taskId = entry.kind === 'ended' ? entry.record.taskId : entry.open.taskId;
    const runId = entry.kind === 'ended' ? entry.record.runId : entry.open.runId;
    const attempt = entry.kind === 'ended' ? entry.record.attempt : entry.open.attempt;
    const key = runKey(taskId, runId, attempt);
    let group = groups.get(key);
    if (group === undefined) {
      group = { ended: [], open: [] };
      groups.set(key, group);
    }
    if (entry.kind === 'ended') {
      const canonical = JSON.stringify(entry.record);
      let seen = endedSeen.get(key);
      if (seen === undefined) {
        seen = new Set();
        endedSeen.set(key, seen);
      }
      if (seen.has(canonical)) {
        dupDropped += 1;
        continue;
      }
      seen.add(canonical);
      group.ended.push(entry);
    } else {
      const canonical = JSON.stringify(entry.open);
      let seen = openSeen.get(key);
      if (seen === undefined) {
        seen = new Set();
        openSeen.set(key, seen);
      }
      if (seen.has(canonical)) {
        dupDropped += 1;
        continue;
      }
      seen.add(canonical);
      group.open.push(entry);
    }
  }

  const identityCompatible = (record: AgentRunEntry, open: OpenAttemptEntry): boolean => {
    if (
      record.role !== open.role ||
      record.profile !== open.profile ||
      record.model !== open.model ||
      record.executor !== open.executor ||
      record.receiptPath !== open.receiptPath
    ) {
      return false;
    }
    for (const field of ['project', 'projectKey', 'cwd', 'cwdId', 'sessionSource'] as const) {
      const left = record[field];
      const right = open[field];
      if (left !== undefined && right !== undefined && left !== right) return false;
    }
    return true;
  };
  const openCompatible = (left: OpenAttemptEntry, right: OpenAttemptEntry): boolean => {
    if (
      left.role !== right.role ||
      left.profile !== right.profile ||
      left.model !== right.model ||
      left.executor !== right.executor ||
      left.receiptPath !== right.receiptPath
    ) {
      return false;
    }
    for (const field of ['project', 'projectKey', 'cwd', 'cwdId', 'sessionSource'] as const) {
      const a = left[field];
      const b = right[field];
      if (a !== undefined && b !== undefined && a !== b) return false;
    }
    return true;
  };

  const plannedAgentByTask = new Map<string, string>();
  for (const task of tasks.values()) {
    if (task.estimate?.agent !== undefined) plannedAgentByTask.set(task.taskId, task.estimate.agent);
  }

  const keyEntries = [...groups.keys()].sort();
  const resolved: Array<{ ended?: EndedEntry; open?: OpenEntry; roles: Set<string> }> = [];
  let keyConflicts = 0;
  let partialAttempts = 0;
  for (const key of keyEntries) {
    const group = groups.get(key);
    if (group === undefined) continue;
    const roles = new Set<string>();
    for (const entry of group.ended) roles.add(entry.record.role);
    for (const entry of group.open) roles.add(entry.open.role);
    let keptEnded: EndedEntry | undefined;
    if (group.ended.length > 0) {
      keptEnded = group.ended[0];
      for (let index = 1; index < group.ended.length; index += 1) {
        const entry = group.ended[index] as EndedEntry;
        keyConflicts += 1;
        const current = keptEnded as EndedEntry;
        if (Date.parse(entry.record.at) < Date.parse(current.record.at) || !isIsoTime(current.record.at)) {
          keptEnded = entry;
        }
      }
    }
    let mergedOpen: OpenEntry | undefined;
    if (keptEnded !== undefined) {
      for (const openEntry of group.open) {
        if (!identityCompatible(keptEnded.record, openEntry.open)) {
          keyConflicts += 1;
          continue;
        }
        if (mergedOpen === undefined) {
          mergedOpen = openEntry;
          continue;
        }
        const previous = mergedOpen.open;
        const next = openEntry.open;
        if (previous.phase === 'queued' && next.phase === 'started') {
          mergedOpen = openEntry;
          continue;
        }
        if (previous.phase === 'started' && next.phase === 'queued') continue;
        keyConflicts += 1;
        if (Date.parse(next.at) < Date.parse(previous.at) || !isIsoTime(previous.at)) mergedOpen = openEntry;
      }
    }
    let keptOpen: OpenEntry | undefined;
    if (keptEnded === undefined && group.open.length > 0) {
      keptOpen = group.open[0];
      for (let index = 1; index < group.open.length; index += 1) {
        const entry = group.open[index] as OpenEntry;
        const current = keptOpen as OpenEntry;
        if (openCompatible(current.open, entry.open)) {
          if (current.open.phase === 'queued' && entry.open.phase === 'started') {
            keptOpen = entry;
            continue;
          }
          if (current.open.phase === 'started' && entry.open.phase === 'queued') continue;
        }
        keyConflicts += 1;
        if (Date.parse(entry.open.at) < Date.parse(current.open.at) || !isIsoTime(current.open.at)) keptOpen = entry;
      }
    }
    const openForMerge = keptEnded !== undefined ? mergedOpen : keptOpen;
    resolved.push({
      ...(keptEnded !== undefined ? { ended: keptEnded } : {}),
      ...(openForMerge !== undefined ? { open: openForMerge } : {}),
      roles,
    });
  }

  if (dupDropped > 0) {
    pushDiag('run-duplicate-dropped', dupDropped, 'identical ledger records across worktrees/lines collapsed to one run key', null);
  }
  if (keyConflicts > 0) {
    pushDiag('run-key-conflict', keyConflicts, 'same (taskId, runId, attempt) with differing ledger content; earliest-at record kept', null);
  }
  const roleCandidatesFor = (roles: Set<string>, runEvId: string): Partial<Pick<RunStatus, 'roleCandidates'>> =>
    roles.size > 1 ? { roleCandidates: factKnown([...roles].sort(), [runEvId]) } : {};

  const runs: RunStatus[] = [];
  for (const item of resolved) {
    if (item.ended !== undefined) {
      const kept = item.ended;
      const record = kept.record;
      const runEvId = evidence.add({
        id: `ev-${projectId}-run-${record.runId}-${record.attempt}`,
        projectId,
        worktreeId: kept.worktreeId,
        kind: 'agent-run',
        docId: record.taskId,
        revision: null,
        locator: `${kept.blobRelPath}:${kept.lineNo}`,
        runId: record.runId,
        attempt: record.attempt,
      });
      const presenceKey = [kept.worktreeId, record.receiptPath].join('::');
      const presence = input.ledgerReceiptPresence[presenceKey];
      let receiptPresence: Fact<'present' | 'missing'>;
      if (presence === 'present') {
        receiptPresence = factKnown('present', taskReceiptEvidence(receipts, record.taskId));
      } else if (presence === 'missing') {
        receiptPresence = factKnown('missing', []);
      } else if (presence === 'out-of-scope') {
        receiptPresence = factUnknown<'present' | 'missing'>('receiptPath in the ledger points outside docs/engineering/tasks; never stat-ed', []);
        pushDiag('receipt-path-out-of-scope', 1, 'ledger receiptPath left the receipt directory; existence not checked', record.receiptPath);
      } else {
        receiptPresence = factUnknown<'present' | 'missing'>('receipt existence was not observable for this ledger line', []);
      }
      const taskFacts = tasks.get(record.taskId);
      let delivered: Fact<boolean>;
      if (typeof record.delivered === 'boolean') {
        delivered = factKnown(record.delivered, [runEvId]);
      } else if (record.exitCode === 0 && receiptPresence.value === 'missing') {
        delivered = factUnknown<boolean>('exit 0 without a delivered field and no receipt at the declared path; exit alone cannot confirm delivery', [runEvId]);
      } else if (record.exitCode === 0) {
        delivered = factUnknown<boolean>('exit 0 alone is not a delivery verdict; no delivered field on this ledger line', [runEvId]);
      } else {
        delivered = factUnknown<boolean>('failed process without a delivered field; delivery not recorded', [runEvId]);
      }
      const ok: Fact<boolean> =
        typeof record.ok === 'boolean'
          ? factKnown(record.ok, [runEvId])
          : factUnknown<boolean>('ledger line has no ok field (legacy format); checkReturn verdict not observable', [runEvId]);
      const deliveryFailure: Fact<string> =
        typeof record.deliveryFailure === 'string'
          ? factKnown(record.deliveryFailure, [runEvId])
          : factUnknown<string>('no deliveryFailure recorded on this line', [runEvId]);
      const merged = item.open?.open;
      const lifecycle = record.phase === 'ended' || merged !== undefined;
      if (!lifecycle) {
        // Legacy v1 row: keep the pre-existing projection byte-compatible (documented legacy
        // compatibility; new rows carry explicit lifecycle fields below).
        const startMs = isIsoTime(record.at) ? Date.parse(record.at) : Number.NaN;
        const startedAt = isIsoTime(record.at) ? factKnown(record.at, [runEvId]) : factUnknown<string>('ledger at is not a parseable time', [runEvId]);
        const endedAt = Number.isFinite(startMs) ? factKnown(new Date(startMs + record.durationMs).toISOString(), [runEvId]) : factUnknown<string>('no parseable end: at unparseable (durationMs present but start unknown)', [runEvId]);
        const observedMinutes = factKnown(Math.round((record.durationMs / 60000) * 100) / 100, [runEvId]);
        runs.push({
          taskId: record.taskId,
          runId: record.runId,
          attempt: record.attempt,
          role: record.role,
          profile: record.profile,
          modelAlias: record.model,
          requestedModel:
            typeof record.modelName === 'string' ? factKnown(record.modelName, [runEvId]) : factUnknown<string>('legacy line records only the local alias; requested model unknown', [runEvId]),
          servedModel: factUnknown<string>('v1 has no observable served-model source', [runEvId]),
          agent: typeof record.agent === 'string' ? factKnown(record.agent, [runEvId]) : factUnknown<string>('legacy line has no agent field', [runEvId]),
          plannedAgent: taskFacts?.estimate?.agent !== undefined ? factKnown(taskFacts.estimate.agent, [taskFacts.evidenceId]) : factUnknown<string>('task package declares no planned agent', taskFacts === undefined ? [] : [taskFacts.evidenceId]),
          effort: typeof record.effort === 'string' ? factKnown(record.effort, [runEvId]) : factUnknown<string>('legacy line has no effort field', [runEvId]),
          executor: record.executor,
          exitCode: record.exitCode,
          signal: record.signal,
          failure: record.failure,
          startedAt,
          endedAt,
          observedMinutes,
          delivered,
          ok,
          deliveryFailure,
          receiptPresence,
          runningCoverage: factUnknown<string>('v1 has no managed-job or open-event source; running state is never asserted, ledger lines prove process end only', [runEvId]),
          worktreeId: kept.worktreeId,
          evidenceIds: [runEvId],
          ...roleCandidatesFor(item.roles, runEvId),
        });
        continue;
      }
      const effectiveQueuedAt = record.queuedAt ?? merged?.queuedAt;
      const effectiveStartedAt = record.startedAt ?? (merged?.phase === 'started' ? merged.startedAt : undefined);
      const explicitEndedAt = record.phase === 'ended' ? record.endedAt : record.at;
      const startInfo = resolveStartSemantics({
        ...(effectiveStartedAt !== undefined ? { startedAt: effectiveStartedAt } : {}),
        ...(effectiveQueuedAt !== undefined ? { queuedAt: effectiveQueuedAt } : {}),
        ...(explicitEndedAt !== undefined ? { endedAt: explicitEndedAt } : {}),
        durationMs: record.durationMs,
      });
      const observedStart = startInfo.semantics === 'observed' ? effectiveStartedAt : startInfo.inferredStartedAt;
      const startMs = typeof observedStart === 'string' && isIsoTime(observedStart) ? Date.parse(observedStart) : Number.NaN;
      const endMs = typeof explicitEndedAt === 'string' && isIsoTime(explicitEndedAt) ? Date.parse(explicitEndedAt) : Number.NaN;
      let durationValue: number | undefined;
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) durationValue = endMs - startMs;
      else if (startInfo.semantics === 'inferred' && Number.isFinite(record.durationMs) && record.durationMs >= 0) durationValue = record.durationMs;
      const startedAt =
        startInfo.semantics === 'observed' && effectiveStartedAt !== undefined && isIsoTime(effectiveStartedAt)
          ? factKnown(effectiveStartedAt, [runEvId])
          : startInfo.semantics === 'inferred' && startInfo.inferredStartedAt !== undefined
            ? factPartial(startInfo.inferredStartedAt, 'inferred from endedAt - durationMs (start not observed)', [runEvId])
            : startInfo.semantics === 'queued'
              ? factUnknown<string>('attempt is queued; start not observed', [runEvId])
              : factUnknown<string>('no observed or inferable start timestamp', [runEvId]);
      const endedAt =
        typeof explicitEndedAt === 'string' && isIsoTime(explicitEndedAt)
          ? factKnown(explicitEndedAt, [runEvId])
          : factUnknown<string>('no parseable end event; end is unknown (duration is never stacked onto at)', [runEvId]);
      const durationFact =
        durationValue !== undefined
          ? factKnown(durationValue, [runEvId])
          : factUnknown<number>('duration unknown without observed start and end events; duration is never stacked onto at', [runEvId]);
      const observedMinutes =
        durationValue !== undefined
          ? factKnown(Math.round((durationValue / 60000) * 100) / 100, [runEvId])
          : factUnknown<number>('duration unknown without observed start and end events', [runEvId]);
      const stringFact = (value: string | undefined, reason: string): Fact<string> =>
        value !== undefined ? factKnown(value, [runEvId]) : factUnknown<string>(reason, [runEvId]);
      runs.push({
        taskId: record.taskId,
        runId: record.runId,
        attempt: record.attempt,
        role: record.role,
        profile: record.profile,
        modelAlias: record.model,
        requestedModel:
          typeof record.modelName === 'string' ? factKnown(record.modelName, [runEvId]) : factUnknown<string>('legacy line records only the local alias; requested model unknown', [runEvId]),
        servedModel: factUnknown<string>('v1 has no observable served-model source', [runEvId]),
        agent: typeof record.agent === 'string' ? factKnown(record.agent, [runEvId]) : factUnknown<string>('legacy line has no agent field', [runEvId]),
        plannedAgent: taskFacts?.estimate?.agent !== undefined ? factKnown(taskFacts.estimate.agent, [taskFacts.evidenceId]) : factUnknown<string>('task package declares no planned agent', taskFacts === undefined ? [] : [taskFacts.evidenceId]),
        effort: typeof record.effort === 'string' ? factKnown(record.effort, [runEvId]) : factUnknown<string>('legacy line has no effort field', [runEvId]),
        executor: record.executor,
        exitCode: record.exitCode,
        signal: record.signal,
        failure: record.failure,
        startedAt,
        endedAt,
        observedMinutes,
        delivered,
        ok,
        deliveryFailure,
        receiptPresence,
        runningCoverage: factKnown('ended lifecycle row observed; attempt is not running', [runEvId]),
        worktreeId: kept.worktreeId,
        evidenceIds: [runEvId],
        lifecyclePhase: factKnown('ended', [runEvId]),
        queuedAt: stringFact(effectiveQueuedAt, 'no queue event recorded on this row'),
        durationMs: durationFact,
        startSemantics: factKnown(startInfo.semantics, [runEvId]),
        project: stringFact(record.project ?? merged?.project, 'project not recorded on this row'),
        projectKey: stringFact(record.projectKey ?? merged?.projectKey, 'projectKey not recorded on this row'),
        cwdId: stringFact(record.cwdId ?? merged?.cwdId, 'cwdId not recorded on this row'),
        sessionSource: stringFact(record.sessionSource ?? merged?.sessionSource, 'sessionSource not recorded on this row'),
        ...roleCandidatesFor(item.roles, runEvId),
      });
      continue;
    }
    const keptOpen = item.open;
    if (keptOpen === undefined) continue;
    const open = keptOpen.open;
    const runEvId = evidence.add({
      id: `ev-${projectId}-run-${open.runId}-${open.attempt}`,
      projectId,
      worktreeId: keptOpen.worktreeId,
      kind: 'agent-run',
      docId: open.taskId,
      revision: null,
      locator: `${keptOpen.blobRelPath}:${keptOpen.lineNo}`,
      runId: open.runId,
      attempt: open.attempt,
    });
    const presenceKey = [keptOpen.worktreeId, open.receiptPath].join('::');
    const presence = input.ledgerReceiptPresence[presenceKey];
    let receiptPresence: Fact<'present' | 'missing'>;
    if (presence === 'present') {
      receiptPresence = factKnown('present', taskReceiptEvidence(receipts, open.taskId));
    } else if (presence === 'missing') {
      receiptPresence = factKnown('missing', []);
    } else if (presence === 'out-of-scope') {
      receiptPresence = factUnknown<'present' | 'missing'>('receiptPath in the ledger points outside docs/engineering/tasks; never stat-ed', []);
      pushDiag('receipt-path-out-of-scope', 1, 'ledger receiptPath left the receipt directory; existence not checked', open.receiptPath);
    } else {
      receiptPresence = factUnknown<'present' | 'missing'>('receipt existence was not observable for this ledger line', []);
    }
    const startInfo = resolveStartSemantics({
      ...(open.startedAt !== undefined ? { startedAt: open.startedAt } : {}),
      queuedAt: open.queuedAt,
    });
    const startedAt =
      startInfo.semantics === 'observed' && open.startedAt !== undefined
        ? factKnown(open.startedAt, [runEvId])
        : startInfo.semantics === 'queued'
          ? factUnknown<string>('attempt is queued; start not observed', [runEvId])
          : factUnknown<string>('no observed start timestamp', [runEvId]);
    const taskFacts = tasks.get(open.taskId);
    partialAttempts += 1;
    runs.push({
      taskId: open.taskId,
      runId: open.runId,
      attempt: open.attempt,
      role: open.role,
      profile: open.profile,
      modelAlias: open.model,
      requestedModel:
        typeof open.modelName === 'string' ? factKnown(open.modelName, [runEvId]) : factUnknown<string>('open row records only the local alias; requested model unknown', [runEvId]),
      servedModel: factUnknown<string>('v1 has no observable served-model source', [runEvId]),
      agent: typeof open.agent === 'string' ? factKnown(open.agent, [runEvId]) : factUnknown<string>('open row has no agent field', [runEvId]),
      plannedAgent: taskFacts?.estimate?.agent !== undefined ? factKnown(taskFacts.estimate.agent, [taskFacts.evidenceId]) : factUnknown<string>('task package declares no planned agent', taskFacts === undefined ? [] : [taskFacts.evidenceId]),
      effort: typeof open.effort === 'string' ? factKnown(open.effort, [runEvId]) : factUnknown<string>('open row has no effort field', [runEvId]),
      executor: open.executor,
      exitCode: null,
      signal: '',
      failure: 'incomplete',
      startedAt,
      endedAt: factUnknown<string>('no end event observed; attempt is incomplete and end is unknown', [runEvId]),
      observedMinutes: factUnknown<number>('duration unknown for an incomplete attempt (no end event); never inferred from wall clock', [runEvId]),
      delivered: factUnknown<boolean>('attempt is incomplete (no end event); completion is unknown, never asserted as done', [runEvId]),
      ok: factUnknown<boolean>('attempt is incomplete (no end event); ok is unknown', [runEvId]),
      deliveryFailure: factUnknown<string>('no deliveryFailure recorded for an incomplete attempt', [runEvId]),
      receiptPresence,
      runningCoverage: factKnown(`open ${open.phase} row observed; attempt is incomplete (no end event)`, [runEvId]),
      worktreeId: keptOpen.worktreeId,
      evidenceIds: [runEvId],
      lifecyclePhase: factKnown(open.phase, [runEvId]),
      queuedAt: factKnown(open.queuedAt, [runEvId]),
      durationMs: factUnknown<number>('duration unknown for an incomplete attempt (no end event); never inferred from wall clock', [runEvId]),
      startSemantics: factKnown(startInfo.semantics, [runEvId]),
      project: open.project !== undefined ? factKnown(open.project, [runEvId]) : factUnknown<string>('project not recorded on this row', [runEvId]),
      projectKey: open.projectKey !== undefined ? factKnown(open.projectKey, [runEvId]) : factUnknown<string>('projectKey not recorded on this row', [runEvId]),
      cwdId: open.cwdId !== undefined ? factKnown(open.cwdId, [runEvId]) : factUnknown<string>('cwdId not recorded on this row', [runEvId]),
      sessionSource: open.sessionSource !== undefined ? factKnown(open.sessionSource, [runEvId]) : factUnknown<string>('sessionSource not recorded on this row', [runEvId]),
      ...roleCandidatesFor(item.roles, runEvId),
    });
  }
  if (partialAttempts > 0) {
    pushDiag(
      'run-partial',
      partialAttempts,
      `${partialAttempts} attempt(s) have only queued/started rows and no end event; incomplete (not completed, no duration inferred)`,
      null,
    );
  }
  // -- stages / batches --------------------------------------------------------
  const batchIds = new Set<string>();
  for (const task of tasks.values()) {
    if (task.batchId !== null) batchIds.add(task.batchId);
  }
  const coverageReason = taskParseFailures.length > 0
    ? taskParseFailures.length + ' task package(s) failed to parse and are excluded from the counts'
    : !input.dirsComplete
      ? 'task listing was truncated or unreadable; counts cover only what was enumerated'
      : null;

  function tasksOf(groupId: string): TaskFacts[] {
    const out: TaskFacts[] = [];
    for (const task of tasks.values()) {
      const id = task.batchId ?? 'unassigned';
      if (id === groupId) out.push(task);
    }
    return out.sort((a, b) => compareStr(a.taskId, b.taskId));
  }

  function deliveredCountOf(groupId: string): number {
    let count = 0;
    for (const task of tasksOf(groupId)) {
      const rs = receipts.get(task.taskId);
      const hasReceipt = rs !== undefined && rs.length > 0;
      const hasDeliveredRun = runs.some((r) => r.taskId === task.taskId && r.delivered.value === true);
      if (hasReceipt || hasDeliveredRun) count += 1;
    }
    return count;
  }

  function acceptedCountOf(groupId: string): { count: number; unknownTasks: string[] } {
    let count = 0;
    const unknownTasks: string[] = [];
    for (const task of tasksOf(groupId)) {
      const rs = receipts.get(task.taskId);
      if (rs === undefined || rs.length === 0) {
        unknownTasks.push(task.taskId);
        continue;
      }
      let accepted = false;
      let anyOutcome = false;
      for (const r of rs) {
        const outcome = extractOutcome(r.receipt);
        if (outcome !== null) {
          anyOutcome = true;
          if (outcome.outcome === 'ACCEPTED') accepted = true;
        }
      }
      if (accepted) count += 1;
      else if (!anyOutcome) unknownTasks.push(task.taskId);
    }
    return { count, unknownTasks };
  }

  const groupIds = new Set<string>(['unassigned', ...batchIds]);
  const stages: StageStatus[] = [];
  for (const groupId of [...groupIds].sort()) {
    const groupTasks = tasksOf(groupId);
    const evidenceIds = groupTasks.map((t) => t.evidenceId);
    const planned = groupTasks.length;
    const deliveredCount = deliveredCountOf(groupId);
    const accepted = acceptedCountOf(groupId);
    stages.push({
      id: groupId,
      plannedCount: coverageReason === null ? factKnown(planned, evidenceIds) : factPartial(planned, coverageReason, evidenceIds),
      deliveredCount:
        coverageReason === null && receiptCoverageGaps.size === 0
          ? factKnown(deliveredCount, evidenceIds)
          : factPartial(deliveredCount, 'receipt coverage incomplete (' + (receiptCoverageGaps.size > 0 ? 'unparsed/missing receipts: ' + [...receiptCoverageGaps].sort().join(', ') : 'enumeration incomplete') + ')', evidenceIds),
      acceptedCount:
        coverageReason === null && accepted.unknownTasks.length === 0
          ? factKnown(accepted.count, evidenceIds)
          : accepted.unknownTasks.length > 0 && coverageReason === null
            ? factPartial(accepted.count, 'no verdict token found for: ' + accepted.unknownTasks.join(', ') + '; counted 0 there without claiming unadjudicated', evidenceIds)
            : factPartial(accepted.count, (coverageReason ?? '') + (accepted.unknownTasks.length > 0 ? '; no verdict token found for: ' + accepted.unknownTasks.join(', ') : ''), evidenceIds),
      evidenceIds,
    });
  }
  const batches: BatchStatus[] = [];
  for (const batchId of [...batchIds].sort()) {
    const groupTasks = tasksOf(batchId);
    const roleCounts: Record<string, number> = {};
    for (const t of groupTasks) {
      const role = t.role ?? 'unknown';
      roleCounts[role] = (roleCounts[role] ?? 0) + 1;
    }
    batches.push({
      batchId,
      taskIds: groupTasks.map((t) => t.taskId),
      roleCounts,
      evidenceIds: groupTasks.map((t) => t.evidenceId),
    });
  }
  let currentBatchIds: Fact<string[]>;
  if (batchIds.size === 0) {
    currentBatchIds = coverageReason === null
      ? factUnknown<string[]>('no task package declares an explicit batch_id; v1 never picks the current batch from numbering, newest file or mtime', tasks.size > 0 ? [...tasks.values()].map((t) => t.evidenceId) : [])
      : factUnknown<string[]>('batch_id presence cannot be enumerated completely (' + coverageReason + '); batch list unknown, not empty', []);
  } else {
    const sorted = [...batchIds].sort();
    currentBatchIds = coverageReason === null ? factKnown(sorted, [...tasks.values()].filter((t) => t.batchId !== null).map((t) => t.evidenceId)) : factPartial(sorted, coverageReason, []);
  }
  const batchesFact: Fact<BatchStatus[]> =
    batchIds.size === 0
      ? factUnknown<BatchStatus[]>('no batch_id declared in any readable task package; a project may run tasks without batches — not a zero-batch claim', [])
      : coverageReason === null
        ? factKnown(batches, batches.flatMap((b) => b.evidenceIds))
        : factPartial(batches, coverageReason, []);

  // -- documents[] -----------------------------------------------------------
  const documents = buildDocuments(projectId, input, tasks, evidence, pushDiag);

  // -- latest receipts / decisions ---------------------------------------------
  const receiptEntries: ReceiptStatus[] = [];
  const decisionEntries: DecisionStatus[] = [];
  const receiptsIncomplete = receiptCoverageGaps.size > 0 || !input.dirsComplete;
  for (const taskId of [...receipts.keys()].sort()) {
    const list = receipts.get(taskId) ?? [];
    if (list.length === 0) continue;
    const distinct = new Map<string, ReceiptFacts[]>();
    for (const r of list) {
      const arr = distinct.get(r.blob.sha256) ?? [];
      arr.push(r);
      distinct.set(r.blob.sha256, arr);
    }
    // sha sort here is list determinism only; recency comes exclusively from provable dates (F1).
    const shas = [...distinct.keys()].sort();
    const versions = shas
      .map((s) => (distinct.get(s) ?? [])[0])
      .filter((r): r is ReceiptFacts => r !== undefined);
    const allEvidenceIds = list.map((r) => r.evidenceId);
    const mergedWorktreeIds = [...new Set(list.flatMap((r) => r.blob.worktreeIds))].sort();
    const pick = pickLatestByVersionDate(versions, (v) =>
      parseProvableVersionDate(v.blob.relPath, v.receipt.frontMatter.last_verified),
    );
    if (versions.length > 1 && pick.outcome !== 'decided') {
      // Undecidable latest: no version is picked, none is bound, and a named diagnostic says why.
      const displayPath = [...new Set(versions.map((v) => v.blob.relPath))].sort()[0] ?? '';
      const shortList = shas.map(shortSha).join(', ');
      pushDiag(
        pick.outcome === 'tie' ? 'latest-version-tie' : 'latest-version-undated',
        versions.length,
        'latest receipt for task ' + taskId + ' is undecidable by provable date (' + (pick.reason ?? '') + '); sha ' + shortList,
        displayPath,
      );
      const ambiguous =
        'receipt exists in ' + shas.length + ' versions that ' +
        (pick.outcome === 'tie' ? 'share the newest provable date' : 'cannot be ordered by provable date') +
        ' (sha ' + shortList + '); latest version undecidable';
      receiptEntries.push({
        taskId,
        status: pick.outcome === 'tie'
          ? factConflict<string>(ambiguous, allEvidenceIds)
          : factUnknown<string>(ambiguous, allEvidenceIds),
        verifiedAgainst: factUnknown<string>('latest receipt version undecidable; verified_against not attributed to any version', allEvidenceIds),
        lastVerified: factUnknown<string>('latest receipt version undecidable; last_verified not attributed to any version', allEvidenceIds),
        path: displayPath,
        sha256: null,
        verifiedCommit: null,
        verifiedBlob: null,
        worktreeIds: mergedWorktreeIds,
        conflictWith: shas.map(shortSha),
        evidenceIds: allEvidenceIds,
      });
      let anyVerdict = false;
      for (const v of versions) {
        const vStatus = typeof v.receipt.frontMatter.status === 'string' ? v.receipt.frontMatter.status.trim().toUpperCase() : '';
        if (extractOutcome(v.receipt) !== null || AUDITED_STATUSES.has(vStatus)) anyVerdict = true;
      }
      if (anyVerdict) {
        decisionEntries.push({
          taskId,
          outcome: pick.outcome === 'tie'
            ? factConflict<'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED'>(ambiguous, allEvidenceIds)
            : factUnknown<'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED'>(ambiguous, allEvidenceIds),
          verifiedAgainst: factUnknown<string>('latest verdict version undecidable; binding not attributed', allEvidenceIds),
          eventTime: factUnknown<string>('latest verdict version undecidable; event time not attributed', allEvidenceIds),
          path: displayPath,
          sha256: null,
          verifiedCommit: null,
          verifiedBlob: null,
          evidenceIds: allEvidenceIds,
        });
      }
      continue;
    }
    const primary = pick.primary ?? versions[0];
    if (primary === undefined) continue;
    const conflictWith = shas.filter((s) => s !== primary.blob.sha256).map((s) => shortSha(s));
    const primaryGit =
      input.gitFacts[gitFactKey(primary.blob.worktreeIds[0] ?? '', primary.blob.relPath)] ?? null;
    const statusRaw = primary.receipt.frontMatter.status;
    const vaRaw = primary.receipt.frontMatter.verified_against;
    const lvRaw = primary.receipt.frontMatter.last_verified;
    // F1 caliber: a date-decidable newest version is `known`; conflict/unknown only while undecidable.
    const statusFact: Fact<string> =
      typeof statusRaw === 'string' && statusRaw.trim() !== ''
        ? factKnown(statusRaw.trim(), [primary.evidenceId])
        : factUnknown<string>('receipt front matter has no status field', [primary.evidenceId]);
    receiptEntries.push({
      taskId,
      status: statusFact,
      verifiedAgainst:
        typeof vaRaw === 'string' && vaRaw.trim() !== '' ? factKnown(vaRaw.trim(), [primary.evidenceId]) : factUnknown<string>('receipt front matter has no verified_against', [primary.evidenceId]),
      lastVerified:
        typeof lvRaw === 'string' && lvRaw.trim() !== '' ? factKnown(lvRaw.trim(), [primary.evidenceId]) : factUnknown<string>('receipt front matter has no last_verified', [primary.evidenceId]),
      path: primary.blob.relPath,
      sha256: primary.blob.sha256,
      verifiedCommit: primaryGit?.verifiedCommit ?? null,
      verifiedBlob: primaryGit?.blobAtVerified ?? null,
      worktreeIds: mergedWorktreeIds,
      conflictWith,
      evidenceIds: allEvidenceIds,
    });

    const outcomeHit = extractOutcome(primary.receipt);
    const statusUpper = typeof statusRaw === 'string' ? statusRaw.trim().toUpperCase() : '';
    if (outcomeHit !== null || AUDITED_STATUSES.has(statusUpper)) {
      const outcomeFact: Fact<'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED'> =
        outcomeHit !== null
          ? factKnown(outcomeHit.outcome, [primary.evidenceId])
          : factUnknown<'ACCEPTED' | 'CHANGES_REQUESTED' | 'BLOCKED'>('status is ' + statusUpper + ' but no ACCEPTED/CHANGES_REQUESTED/BLOCKED token was found outside code fences', [primary.evidenceId]);
      decisionEntries.push({
        taskId,
        outcome: outcomeFact,
        verifiedAgainst:
          typeof vaRaw === 'string' && vaRaw.trim() !== '' ? factKnown(vaRaw.trim(), [primary.evidenceId]) : factUnknown<string>('verdict receipt has no verified_against binding', [primary.evidenceId]),
        eventTime:
          typeof lvRaw === 'string' && isIsoTime(lvRaw) ? factKnown(lvRaw.trim(), [primary.evidenceId]) : factUnknown<string>('no parseable last_verified; event time unknown', [primary.evidenceId]),
        path: outcomeHit !== null ? primary.blob.relPath + ':' + outcomeHit.line : primary.blob.relPath,
        sha256: primary.blob.sha256,
        verifiedCommit: primaryGit?.verifiedCommit ?? null,
        verifiedBlob: primaryGit?.blobAtVerified ?? null,
        evidenceIds: [primary.evidenceId],
      });
    }
  }
  // -- blockers --------------------------------------------------------------
  const blockers: BlockerEntry[] = [];
  const blockerGapTasks: string[] = [];
  for (const taskId of [...tasks.keys()].sort()) {
    const rs = receipts.get(taskId);
    if (rs === undefined || rs.length === 0) {
      blockerGapTasks.push(taskId);
      continue;
    }
    for (const r of rs) {
      const review = extractReviewSections(r.receipt.sections);
      if (review.reviewItems.state === 'present' && review.reviewItems.items.length > 0) {
        blockers.push({
          taskId,
          source: 'review',
          needs: null,
          blocking: factUnknown<boolean>('receipt section 需要人工复核 carries no explicit blocking flag', [r.evidenceId]),
          items: review.reviewItems.items,
          locator: r.blob.relPath + '#sec=' + (review.reviewItems.title ?? '需要人工复核'),
          evidenceIds: [r.evidenceId],
        });
      }
      if (review.reviewItems.state === 'missing') {
        blockerGapTasks.push(taskId + '(section missing)');
      }
      for (const decision of extractDecisionEntries(r.receipt)) {
        blockers.push({
          taskId,
          source: 'decision',
          needs: decision.needs,
          blocking:
            decision.blocking !== null ? factKnown(decision.blocking, [r.evidenceId]) : factUnknown<boolean>('decision entry has no blocking field', [r.evidenceId]),
          items: decision.question !== null ? [decision.question] : [],
          locator: r.blob.relPath + '#sec=需要决定',
          evidenceIds: [r.evidenceId],
        });
      }
    }
  }
  for (const gap of [...receiptCoverageGaps].sort()) {
    if (gap !== '__directory-unreadable__' && !blockerGapTasks.includes(gap)) blockerGapTasks.push(gap);
  }
  let blockersFact: Fact<BlockerEntry[]>;
  if (blockerGapTasks.length === 0) {
    blockersFact = factKnown(blockers, blockers.flatMap((b) => b.evidenceIds));
  } else {
    blockersFact = factPartial(blockers, 'blockers for ' + blockerGapTasks.length + ' task(s) not fully enumerable (' + blockerGapTasks.slice(0, 8).join(', ') + (blockerGapTasks.length > 8 ? ', ...' : '') + '); empty does not mean none', blockers.flatMap((b) => b.evidenceIds));
  }

  // -- budget ------------------------------------------------------------------
  const budget: BudgetEntry[] = [];
  const budgetGaps: string[] = [];
  for (const task of [...tasks.values()].sort((a, b) => compareStr(a.taskId, b.taskId))) {
    const est = task.estimate;
    if (est === null) {
      budgetGaps.push(task.taskId);
      continue;
    }
    const taskRuns = runs.filter((r) => r.taskId === task.taskId);
    const minutesKnown = taskRuns.every((r) => r.observedMinutes.state === 'known');
    const actualMinutes = minutesKnown
      ? factKnown(Math.round(taskRuns.reduce((sum, r) => sum + (r.observedMinutes.value ?? 0), 0) * 100) / 100, taskRuns.flatMap((r) => r.evidenceIds))
      : factUnknown<number>('at least one run lacks an observable duration', taskRuns.flatMap((r) => r.evidenceIds));
    budget.push({
      scope: { taskId: task.taskId, batchId: task.batchId },
      unitPolicy: 'minutes, calls and tokens are separate units; money carries currency; never summed across units',
      softMinutes: factKnown(est.minutes, [task.evidenceId]),
      hardMinutes: factKnown(est.minutes + est.extensionMinutes, [task.evidenceId]),
      actualMinutes: taskRuns.length === 0 ? factUnknown<number>('no run recorded for this task yet', [task.evidenceId]) : actualMinutes,
      callsPlanned: est.calls !== null ? factKnown(est.calls, [task.evidenceId]) : factUnknown<number>('task package declares no calls cap', [task.evidenceId]),
      tokensPlanned: est.tokens !== null ? factKnown(est.tokens, [task.evidenceId]) : factUnknown<number>('task package declares no token cap', [task.evidenceId]),
      cost: factUnknown<{ amount: number; currency: string; kind: string }>('v1 has no observed cost source (no provider billing input is read)', taskRuns.flatMap((r) => r.evidenceIds)),
      wallClockMinutes: factUnknown<number>('batch wall clock needs correlatable start/end across runs; ledger lines only carry per-process durations', taskRuns.flatMap((r) => r.evidenceIds)),
      source: est.source,
    });
  }
  let budgetFact: Fact<BudgetEntry[]>;
  if (budgetGaps.length === 0 && tasks.size > 0) {
    budgetFact = factKnown(budget, budget.flatMap((b) => [b.softMinutes.evidenceIds, b.actualMinutes.evidenceIds]).flat());
  } else if (tasks.size === 0) {
    budgetFact = coverageReason === null
      ? factUnknown('no task package readable; budget is not zero, it is unevidenced', [])
      : factUnknown('task enumeration incomplete (' + coverageReason + '); budget unknown', []);
  } else {
    budgetFact = factPartial(budget, 'estimate unparsable for: ' + budgetGaps.join(', '), []);
  }
  const runsCoverageReason: string[] = [];
  if (allLedgersMissing) runsCoverageReason.push('no dispatch ledger exists in any worktree');
  if (input.ledgers.length > 0 && input.ledgerMissingWorktrees.length > 0 && !allLedgersMissing) {
    runsCoverageReason.push('ledger missing in ' + input.ledgerMissingWorktrees.length + ' of ' + input.worktrees.length + ' worktree(s); their runs are unknown, not zero');
  }
  let runsFact: Fact<RunStatus[]>;
  if (input.ledgers.length === 0 && input.ledgerMissingWorktrees.length > 0) {
    runsFact = factUnknown<RunStatus[]>('dispatch ledger missing in ' + input.ledgerMissingWorktrees.length + ' of ' + input.worktrees.length + ' worktree(s); missing ledger means unknown, never zero runs', []);
  } else {
    const invalidDiags = diagnostics.filter((d) => d.code === 'ledger-invalid-lines');
    const invalidCount = invalidDiags.reduce((sum, d) => sum + d.count, 0);
    const conflictCount = keyConflicts;
    const partialCount = partialAttempts;
    if (invalidCount === 0 && conflictCount === 0 && partialCount === 0 && runsCoverageReason.length === 0) {
      runsFact = factKnown(runs, runs.flatMap((r) => r.evidenceIds));
    } else {
      const bits: string[] = [];
      if (invalidCount > 0) bits.push(invalidCount + ' invalid ledger line(s) not projected');
      if (conflictCount > 0) bits.push(conflictCount + ' conflicting run key(s)');
      if (partialCount > 0) bits.push(partialCount + ' incomplete run attempt(s) (queue/start only, no end event)');
      for (const r of runsCoverageReason) bits.push(r);
      runsFact = factPartial(runs, bits.join('; '), runs.flatMap((r) => r.evidenceIds));
    }
  }
  const latestReceiptsFact: Fact<ReceiptStatus[]> =
    tasks.size === 0 && receipts.size === 0
      ? factUnknown<ReceiptStatus[]>('no task package and no receipt readable; receipt absence is not evidence of zero deliveries', [])
      : receiptsIncomplete
        ? factPartial(receiptEntries, 'receipt enumeration incomplete (unparsed or oversized receipts)', receiptEntries.flatMap((r) => r.evidenceIds))
        : factKnown(receiptEntries, receiptEntries.flatMap((r) => r.evidenceIds));

  const decisionTaskIds = new Set(decisionEntries.map((d) => d.taskId));
  const decisionsIncomplete = receiptsIncomplete || [...tasks.keys()].some((t) => !decisionTaskIds.has(t) && receipts.has(t) === false);
  const latestDecisionsFact: Fact<DecisionStatus[]> =
    decisionEntries.length === 0
      ? receiptsIncomplete || decisionsIncomplete
        ? factPartial([], 'no verdict token found in any enumerated receipt; unenumerated receipts may carry more', [])
        : factKnown([], [])
      : receiptsIncomplete
        ? factPartial(decisionEntries, 'decision enumeration incomplete (unparsed/missing receipts)', decisionEntries.flatMap((d) => d.evidenceIds))
        : factKnown(decisionEntries, decisionEntries.flatMap((d) => d.evidenceIds));

  const project: ProjectStatus = {
    projectId,
    name,
    path: primaryPath,
    worktrees,
    currentBatchIds,
    stages,
    batches: batchesFact,
    runs: runsFact,
    budget: budgetFact,
    blockers: blockersFact,
    latestReceipts: latestReceiptsFact,
    latestDecisions: latestDecisionsFact,
    documents,
    evidenceIds: configEvidenceId === null ? [] : [configEvidenceId],
  };
  return { project, evidence: [...evidence.items.values()], diagnostics };
}

function taskReceiptEvidence(receipts: Map<string, ReceiptFacts[]>, taskId: string): string[] {
  return (receipts.get(taskId) ?? []).map((r) => r.evidenceId);
}

function compareStr(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// ---------------------------------------------------------------------------
// Top-level build
// ---------------------------------------------------------------------------

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(record[k])).join(',') + '}';
}

/**
 * Content hash of the whole projection. Wall-clock observation fields (asOf and per-worktree
 * observedAt) are stripped first: the same inputs keep the same id, so cursors stay valid across
 * time while content changes invalidate them (PF-OBS-01 §二 "游标绑定快照").
 */
export function computeSnapshotId(projects: ProjectStatus[], evidence: EvidenceItem[], diagnostics: Diagnostic[]): string {
  const stripped = projects.map((p) => ({
    ...p,
    worktrees: p.worktrees.map((w) => ({ ...w, observedAt: '' })),
  }));
  return sha256(canonicalJson({ projects: stripped, evidence, diagnostics })).slice(0, 16);
}

export function buildProjectStatus(scan: ScanInput): ProjectStatusEnvelope {
  const evidence = new EvidenceBook();
  const projects: ProjectStatus[] = [];
  const diagnostics: Diagnostic[] = [...scan.scanDiagnostics];
  for (const projectInput of scan.projects) {
    const result = projectOne(projectInput, evidence, scan.asOf);
    projects.push(result.project);
    for (const item of result.evidence) evidence.add(item);
    diagnostics.push(...result.diagnostics);
  }
  projects.sort((a, b) => compareStr(a.name, b.name) || compareStr(a.projectId, b.projectId));
  const evidenceItems = [...evidence.items.values()].sort((a, b) => compareStr(a.id, b.id));
  diagnostics.sort((a, b) => compareStr(a.projectId ?? '', b.projectId ?? '') || compareStr(a.code, b.code) || compareStr(a.path ?? '', b.path ?? ''));
  const snapshotId = computeSnapshotId(projects, evidenceItems, diagnostics);
  return {
    schemaVersion: PROJECT_STATUS_SCHEMA_VERSION,
    ok: true,
    schema: PROJECT_STATUS_SCHEMA,
    asOf: scan.asOf,
    snapshotId,
    projects,
    evidence: evidenceItems,
    diagnostics,
    nextCursor: null,
    scan: {
      roots: [...scan.roots].sort(),
      truncated: scan.truncated,
      caps: STATUS_SCAN_CAPS,
    },
  };
}

// ---------------------------------------------------------------------------
// Pagination cursor (snapshot-bound, opaque)
// ---------------------------------------------------------------------------

export interface CursorPayload {
  v: 1;
  snapshotId: string;
  offset: number;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(text: string): CursorPayload | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if (record.v !== 1 || typeof record.snapshotId !== 'string' || typeof record.offset !== 'number' || !Number.isInteger(record.offset) || record.offset < 0) {
    return null;
  }
  return { v: 1, snapshotId: record.snapshotId, offset: record.offset };
}

// ---------------------------------------------------------------------------
// Human-readable summary (same facts as JSON; unknown never rendered as 0)
// ---------------------------------------------------------------------------

function factText<T>(fact: Fact<T>): string {
  if (fact.state === 'known') return formatValue(fact.value);
  if (fact.state === 'partial') return formatValue(fact.value) + ' (partial: ' + (fact.reason ?? '') + ')';
  return 'unknown (' + (fact.reason ?? 'no reason recorded') + ')';
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'none';
  if (Array.isArray(value)) return value.length === 0 ? '[]' : value.map((v) => formatValue(v)).join(',');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function renderProjectStatusText(envelope: ProjectStatusEnvelope): string {
  const lines: string[] = [];
  lines.push('PF observation · ' + envelope.schema);
  lines.push('asOf ' + envelope.asOf + '  snapshot ' + envelope.snapshotId + '  projects ' + envelope.projects.length + (envelope.scan.truncated ? ' (scan truncated: caps hit)' : ''));
  for (const project of envelope.projects) {
    const headWt = project.worktrees[0];
    const head = headWt?.head ?? null;
    const headText = head === null ? 'no worktree' : head.state === 'known' ? shortSha(head.value ?? '') : 'unknown';
    lines.push('- ' + project.name + ' (' + project.projectId + ', ' + headWt?.relPath + ') HEAD ' + headText + (project.worktrees.length > 1 ? ' +' + (project.worktrees.length - 1) + ' worktree(s)' : ''));
    for (const stage of project.stages) {
      lines.push('  stage ' + stage.id + ': planned ' + factText(stage.plannedCount) + ' / delivered ' + factText(stage.deliveredCount) + ' / accepted ' + factText(stage.acceptedCount));
    }
    lines.push('  batches: ' + factText(project.currentBatchIds));
    lines.push('  runs: ' + factText({ ...project.runs, value: project.runs.value === null ? null : project.runs.value.map((r) => r.taskId + '#' + r.attempt) } as Fact<string[] | null>));
    lines.push('  blockers: ' + factText({ ...project.blockers, value: project.blockers.value === null ? null : project.blockers.value.map((b) => b.taskId + ':' + b.source) } as Fact<string[] | null>));
    const receipts = project.latestReceipts.value ?? [];
    lines.push('  receipts: ' + factText({ ...project.latestReceipts, value: receipts.length === 0 && project.latestReceipts.state !== 'known' ? null : receipts.map((r) => r.taskId + '=' + r.status.value + '@' + (r.verifiedAgainst.value !== null ? shortSha(r.verifiedAgainst.value) : '?')) } as unknown as Fact<string[] | null>));
    const decisions = project.latestDecisions.value ?? [];
    lines.push('  decisions: ' + factText({ ...project.latestDecisions, value: decisions.length === 0 && project.latestDecisions.state !== 'known' ? null : decisions.map((d) => d.taskId + '->' + d.outcome.value + '@' + (d.verifiedAgainst.value !== null ? shortSha(d.verifiedAgainst.value) : '?')) } as unknown as Fact<string[] | null>));
    let cur = 0;
    let exp = 0;
    let unk = 0;
    for (const d of project.documents) {
      if (d.freshness.value === 'current') cur += 1;
      else if (d.freshness.value === 'expired') exp += 1;
      else unk += 1;
    }
    lines.push('  documents: ' + project.documents.length + ' (current ' + cur + ' / expired ' + exp + ' / unknown ' + unk + ')');
  }
  if (envelope.diagnostics.length > 0) {
    lines.push('diagnostics: ' + envelope.diagnostics.length);
    for (const diag of envelope.diagnostics) {
      lines.push('  [' + (diag.projectId ?? 'scan') + '] ' + diag.code + ' x' + diag.count + ' — ' + diag.reason + (diag.path !== null ? ' (' + diag.path + ')' : ''));
    }
  }
  if (envelope.nextCursor !== null) lines.push('more projects pending; pass --cursor to continue');
  return lines.join('\n');
}
