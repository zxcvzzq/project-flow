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
import { extractReviewSections, parseReceipt } from './receipt.ts';
import { findSection } from './sections.ts';
import type { Receipt } from './receipt.ts';
import { parseAgentRunLedgerText } from './agent-runs.ts';
import type { AgentRunEntry } from './agent-runs.ts';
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
    | 'gate-report';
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
    | 'scan-permission'
    | 'symlink-skipped'
    | 'scan-depth-cap'
    | 'scan-project-cap'
    | 'scan-entry-cap'
    | 'scan-doc-cap'
    | 'file-too-large'
    | 'git-unavailable'
    | 'receipt-path-out-of-scope';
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
  exitCode: number;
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
  sha256: string;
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
  sha256: string;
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
// Projection internals
// ---------------------------------------------------------------------------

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
  const ledgerRecords: Array<{ record: AgentRunEntry; worktreeId: string; blobRelPath: string; lineNo: number }> = [];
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
      const validRecords = parsed.records;
      let seenIndex = 0;
      for (const record of validRecords) {
        // locate a plausible line number for evidence: first line whose parse matches the record
        let located = -1;
        for (let i = 0; i < lines.length; i += 1) {
          const text = (lines[i] ?? '').trim();
          if (text === '') continue;
          try {
            const candidate = JSON.parse(text) as Record<string, unknown>;
            if (candidate.runId === record.runId && candidate.attempt === record.attempt && candidate.taskId === record.taskId) {
              located = i + 1;
              break;
            }
          } catch {
            // bad line; keep scanning
          }
        }
        seenIndex += 1;
        ledgerRecords.push({ record, worktreeId, blobRelPath: blob.relPath, lineNo: located > 0 ? located : seenIndex });
      }
    }
  }
  const allLedgersMissing = input.ledgerMissingWorktrees.length >= input.worktrees.length && input.ledgers.length === 0;
  if (allLedgersMissing) {
    pushDiag('ledger-missing', input.worktrees.length, 'no dispatch ledger found in any worktree; run absence is unknown, not zero', null);
  }

  // Deduplicate by (taskId, runId, attempt): identical records collapse; different records conflict.
  const runsByKey = new Map<string, { record: AgentRunEntry; worktreeId: string; blobRelPath: string; lineNo: number; identical: number; conflicts: number }>();
  let dupDropped = 0;
  let keyConflicts = 0;
  for (const entry of ledgerRecords) {
    const key = runKey(entry.record.taskId, entry.record.runId, entry.record.attempt);
    const existing = runsByKey.get(key);
    if (existing === undefined) {
      runsByKey.set(key, { record: entry.record, worktreeId: entry.worktreeId, blobRelPath: entry.blobRelPath, lineNo: entry.lineNo, identical: 1, conflicts: 0 });
      continue;
    }
    if (JSON.stringify(existing.record) === JSON.stringify(entry.record)) {
      existing.identical += 1;
      dupDropped += 1;
      continue;
    }
    // same key, different content: keep the earliest by at (stable), count the conflict
    existing.conflicts += 1;
    keyConflicts += 1;
    if (Date.parse(entry.record.at) < Date.parse(existing.record.at) || !isIsoTime(existing.record.at)) {
      existing.record = entry.record;
      existing.worktreeId = entry.worktreeId;
    }
  }
  if (dupDropped > 0) {
    pushDiag('run-duplicate-dropped', dupDropped, 'identical ledger records across worktrees/lines collapsed to one run key', null);
  }
  if (keyConflicts > 0) {
    pushDiag('run-key-conflict', keyConflicts, 'same (taskId, runId, attempt) with differing ledger content; earliest-at record kept', null);
  }

  const plannedAgentByTask = new Map<string, string>();
  for (const task of tasks.values()) {
    if (task.estimate?.agent !== undefined) plannedAgentByTask.set(task.taskId, task.estimate.agent);
  }

  const runs: RunStatus[] = [];
  for (const key of [...runsByKey.keys()].sort()) {
    const kept = runsByKey.get(key);
    if (kept === undefined) continue;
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
    const startMs = isIsoTime(record.at) ? Date.parse(record.at) : Number.NaN;
    const startedAt = isIsoTime(record.at) ? factKnown(record.at, [runEvId]) : factUnknown<string>('ledger at is not a parseable time', [runEvId]);
    const endedAt = Number.isFinite(startMs) ? factKnown(new Date(startMs + record.durationMs).toISOString(), [runEvId]) : factUnknown<string>('no parseable end: at unparseable (durationMs present but start unknown)', [runEvId]);
    const observedMinutes = factKnown(Math.round((record.durationMs / 60000) * 100) / 100, [runEvId]);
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
    });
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
    const shas = [...distinct.keys()].sort();
    const primary = distinct.get(shas[0] ?? '')?.[0];
    if (primary === undefined) continue;
    const conflictWith = shas.slice(1).map((s) => shortSha(s));
    const statusRaw = primary.receipt.frontMatter.status;
    const vaRaw = primary.receipt.frontMatter.verified_against;
    const lvRaw = primary.receipt.frontMatter.last_verified;
    const statusFact: Fact<string> =
      typeof statusRaw === 'string' && statusRaw.trim() !== ''
        ? conflictWith.length > 0
          ? factConflict('same task receipt exists in ' + shas.length + ' different versions across worktrees (sha ' + shas.map(shortSha).join(', ') + '); versions kept below', [primary.evidenceId])
          : factKnown(statusRaw.trim(), [primary.evidenceId])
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
      worktreeIds: [...new Set(list.flatMap((r) => r.blob.worktreeIds))].sort(),
      conflictWith,
      evidenceIds: list.map((r) => r.evidenceId),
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
    if (invalidCount === 0 && conflictCount === 0 && runsCoverageReason.length === 0) {
      runsFact = factKnown(runs, runs.flatMap((r) => r.evidenceIds));
    } else {
      const bits: string[] = [];
      if (invalidCount > 0) bits.push(invalidCount + ' invalid ledger line(s) not projected');
      if (conflictCount > 0) bits.push(conflictCount + ' conflicting run key(s)');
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
