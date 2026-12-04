/**
 * `scorecard` command layer (PF-OBS-01B1): authorized-root registry + bounded
 * read-only scan of real project material, feeding the pure envelope assembly
 * in `src/core/scorecard.ts`. The CLI (`flow scorecard --json`) and the MCP
 * tool (`flow_scorecard`, which shells out here) therefore share one projection
 * (L-001: same input, same answer on both entries).
 *
 * Read surface (allowlist by construction, §目标 "从授权根有界读取"):
 * - `<root>/.flow.json` — project name only.
 * - `<root>/docs/engineering/scorecard/events.json` — optional frozen-contract
 *   material; when present it is the project's canonical events document.
 * - `<root>/docs/engineering/evidence/agent-runs.jsonl` — run ledger (old and
 *   new row shapes; malformed lines are counted, never guessed).
 * - PF-EFF-06 C2: the external runner-ledger partition of the clone that holds
 *   the authorized root (`$FLOW_HOME/runner-ledger/projects/<clone>/docs/…`,
 *   `runnerLedgerPaths` rule) is scanned too by default — FLOW_HOME is optional
 *   (default `~/.project-flow`), so the normal CLI needs no env. Rows are merged
 *   with the in-repo ledger; byte-identical overlap collapses once, anything
 *   else is kept so conflicts surface downstream.
 * - `<root>/docs/engineering/tasks/*.task.json` — declared identities + estimates.
 * - `<root>/docs/engineering/tasks/交付-*.md` — receipts: audit verdicts
 *   (`-AUD`), `## 需要决定` decision entries.
 * - `<root>/docs/engineering/review/审查*.md` — lead verdicts.
 * Never: any other path, symlinked entries, writes of any kind, the process
 * cwd (roots only come from opaque ids resolved through FLOW_SCORECARD_ROOTS).
 */

import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { ConfigError, loadFlowConfig } from '../core/config.ts';
import { AgentRunsInputError, runnerLedgerPaths } from '../core/agent-runs.ts';
import {
  declaredIdentityFromEstimate,
  identityKeyOf,
  runIdentityKey,
  type DeclaredModelIdentity,
  type ModelRunRecord,
} from '../core/scorecard-model.ts';
import {
  applyIngestionGuards,
  assembleScorecard,
  canonicalNowIso,
  decodeScorecardCursor,
  normalizeIsoTime,
  orderProjectsByProjectId,
  parseScorecardQuery,
  renderScorecardMarkdown,
  resolveWindow,
  scorecardCanonicalSerialize,
  snapshotIdFromTexts,
  SCORECARD_EVIDENCE_PAGE_SIZE,
  SCORECARD_METRIC_POLICY_VERSION,
  SCORECARD_RANKING_MIN_N,
  ScorecardInputError,
  type GuardNote,
  type ScorecardProjectInput,
  type ScorecardQuery,
  type ScorecardWindow,
} from '../core/scorecard.ts';

export { ScorecardInputError };

const MAX_LEDGER_BYTES = 8 * 1024 * 1024;
const MAX_DOC_BYTES = 4 * 1024 * 1024;
const MAX_EVENTS_BYTES = 16 * 1024 * 1024;
const MAX_FILES_PER_DIR = 1000;

const TASKS_REL = join('docs', 'engineering', 'tasks');
const LEDGER_REL = join('docs', 'engineering', 'evidence', 'agent-runs.jsonl');
const EVENTS_REL = join('docs', 'engineering', 'scorecard', 'events.json');
const REVIEW_REL = join('docs', 'engineering', 'review');

export interface ScorecardRequest {
  roots?: string[];
  role?: string;
  window?: { from?: string; to?: string };
  asOf?: string;
  cursor?: string;
}

export interface ScorecardReportOptions {
  request: ScorecardRequest;
  env: NodeJS.ProcessEnv;
}

export interface ScorecardReportResult {
  envelope: Record<string, unknown>;
  markdown: string;
  snapshotId: string;
  query: ScorecardQuery;
  window: ScorecardWindow;
  asOf: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return normalizeIsoTime(value, 'at');
}

function dateOnlyOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2})(T.*)?$/.exec(value.trim());
  if (m === null) return null;
  return m[2] !== undefined ? isoOrNull(value.trim()) : `${m[1]}T00:00:00Z`;
}

function sha10(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 10);
}

// ---------------------------------------------------------------------------
// Authorized-root registry
// ---------------------------------------------------------------------------

interface RootEntry {
  id: string;
  dir: string;
}

function parseRootRegistry(env: NodeJS.ProcessEnv): RootEntry[] {
  const raw = (env.FLOW_SCORECARD_ROOTS ?? '').trim();
  if (raw === '') return [];
  const entries: RootEntry[] = [];
  for (const item of raw.split(',')) {
    const piece = item.trim();
    if (piece === '') continue;
    const eq = piece.indexOf('=');
    if (eq <= 0) {
      throw new ScorecardInputError(`FLOW_SCORECARD_ROOTS entry ${JSON.stringify(piece)} is not <id>=<absolute-path>`, 'Inject the authorized set as comma-separated id=path entries');
    }
    const id = piece.slice(0, eq).trim();
    const dir = piece.slice(eq + 1).trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(id)) {
      throw new ScorecardInputError(`FLOW_SCORECARD_ROOTS id ${JSON.stringify(id)} is not an opaque identifier`, 'Ids match [A-Za-z0-9][A-Za-z0-9._-]{0,63}');
    }
    if (!isAbsolute(dir)) {
      throw new ScorecardInputError(`FLOW_SCORECARD_ROOTS path for id ${id} must be absolute`, 'Absolute host paths only');
    }
    let stat: ReturnType<typeof lstatSync> | null = null;
    try {
      stat = lstatSync(dir);
    } catch {
      stat = null;
    }
    if (stat === null || !stat.isDirectory() || stat.isSymbolicLink()) {
      throw new ScorecardInputError(`authorized root ${id} does not resolve to a real directory`, 'Fix the host-injected registry; symlinks are not followed');
    }
    entries.push({ id, dir: resolve(dir) });
  }
  return entries;
}

function selectRoots(query: ScorecardQuery, env: NodeJS.ProcessEnv): RootEntry[] {
  const registry = parseRootRegistry(env);
  if (registry.length === 0) {
    throw new ScorecardInputError('no authorized roots injected (FLOW_SCORECARD_ROOTS is unset); scorecard never defaults to the current directory', 'Inject the host registry as id=path entries, then select ids with roots=[…]');
  }
  if (query.roots === null) return [...registry].sort((a, b) => (a.id < b.id ? -1 : 1));
  const byId = new Map(registry.map((entry) => [entry.id, entry]));
  const picked: RootEntry[] = [];
  const unknown: string[] = [];
  for (const id of query.roots) {
    const entry = byId.get(id);
    if (entry === undefined) unknown.push(id);
    else if (!picked.some((item) => item.id === id)) picked.push(entry);
  }
  if (unknown.length > 0) {
    throw new ScorecardInputError(`root ids ${unknown.join(', ')} are not in the authorized set`, `Authorized ids: ${[...byId.keys()].sort().join(', ')}`, 'unauthorized root id');
  }
  return picked.sort((a, b) => (a.id < b.id ? -1 : 1));
}

// ---------------------------------------------------------------------------
// Bounded file readers (regular files only; symlinks are never followed)
// ---------------------------------------------------------------------------

function readBounded(path: string, capBytes: number): { text: string; truncated: boolean; error: string | null } {
  let stat: ReturnType<typeof lstatSync>;
  try {
    stat = lstatSync(path);
  } catch {
    return { text: '', truncated: false, error: 'missing' };
  }
  if (!stat.isFile()) return { text: '', truncated: false, error: 'not a regular file (symlink or dir skipped)' };
  try {
    let text = readFileSync(path, 'utf8');
    let truncated = false;
    if (Buffer.byteLength(text, 'utf8') > capBytes) {
      text = text.slice(0, capBytes);
      truncated = true;
    }
    return { text, truncated, error: null };
  } catch (error) {
    return { text: '', truncated: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function listFiles(dir: string, pattern: RegExp): { names: string[]; truncated: boolean; error: string | null } {
  let stat: ReturnType<typeof lstatSync>;
  try {
    stat = lstatSync(dir);
  } catch {
    return { names: [], truncated: false, error: 'missing' };
  }
  if (!stat.isDirectory()) return { names: [], truncated: false, error: 'not a directory' };
  let names: string[];
  try {
    names = readdirSync(dir, { withFileTypes: true })
      .filter((item) => item.isFile() && pattern.test(item.name))
      .map((item) => item.name)
      .sort();
  } catch (error) {
    return { names: [], truncated: false, error: error instanceof Error ? error.message : String(error) };
  }
  const truncated = names.length > MAX_FILES_PER_DIR;
  return { names: truncated ? names.slice(0, MAX_FILES_PER_DIR) : names, truncated, error: null };
}

// ---------------------------------------------------------------------------
// Real-material parsers (each returns canonical events rows or honest gaps)
// ---------------------------------------------------------------------------

interface LedgerScan {
  runs: Record<string, unknown>[];
  invalid: number;
  invalidRefs: string[];
  truncated: boolean;
  unreadable: string | null;
}

function scanLedger(rootDir: string): LedgerScan {
  const out: LedgerScan = { runs: [], invalid: 0, invalidRefs: [], truncated: false, unreadable: null };
  const file = { path: join(rootDir, LEDGER_REL) };
  const read = readBounded(file.path, MAX_LEDGER_BYTES);
  if (read.error === 'missing') return out;
  if (read.error !== null) {
    out.unreadable = read.error;
    return out;
  }
  out.truncated = read.truncated;
  const lines = read.text.split('\n');
  if (out.truncated) lines.pop();
  lines.forEach((line, index) => {
    const text = line.trim();
    if (text === '') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      out.invalid += 1;
      out.invalidRefs.push(`line:${index + 1}`);
      return;
    }
    if (!isRecord(parsed) || typeof parsed.runId !== 'string' || parsed.runId === '' || typeof parsed.taskId !== 'string' || parsed.taskId === '') {
      out.invalid += 1;
      out.invalidRefs.push(`line:${index + 1}`);
      return;
    }
    const at = isoOrNull(parsed.at);
    const role = strOrNull(parsed.role);
    const attempt = typeof parsed.attempt === 'number' && Number.isInteger(parsed.attempt) && parsed.attempt >= 1 ? parsed.attempt : null;
    if (at === null || role === null || attempt === null) {
      out.invalid += 1;
      out.invalidRefs.push(`run:${parsed.runId}`);
      return;
    }
    const run: Record<string, unknown> = {
      runId: parsed.runId,
      taskId: parsed.taskId,
      role,
      agent: strOrNull(parsed.agent),
      modelName: strOrNull(parsed.modelName),
      effort: strOrNull(parsed.effort),
      profile: strOrNull(parsed.profile),
      model: strOrNull(parsed.model),
      at,
      attempt,
      exitCode: typeof parsed.exitCode === 'number' ? parsed.exitCode : null,
      failure: parsed.failure === 'none' ? null : strOrNull(parsed.failure),
      durationMs: typeof parsed.durationMs === 'number' ? parsed.durationMs : null,
      delivered: typeof parsed.delivered === 'boolean' ? parsed.delivered : null,
      ok: typeof parsed.ok === 'boolean' ? parsed.ok : null,
      deliveryFailure: strOrNull(parsed.deliveryFailure),
      reassignedTo: strOrNull(parsed.reassignedTo),
      status: strOrNull(parsed.status),
      worktreeId: strOrNull(parsed.worktreeId),
      batchId: strOrNull(parsed.batchId),
    };
    if (isRecord(parsed.usage)) {
      const usage = parsed.usage;
      const cost = isRecord(usage.cost) ? usage.cost : null;
      run.usage = {
        tokensIn: typeof usage.tokensIn === 'number' ? usage.tokensIn : null,
        tokensOut: typeof usage.tokensOut === 'number' ? usage.tokensOut : null,
        tokensTotal: typeof usage.tokensTotal === 'number' ? usage.tokensTotal : null,
        cost: cost === null ? { amount: null, currency: 'unknown', kind: 'unknown' } : {
          amount: typeof cost.amount === 'number' ? cost.amount : null,
          currency: strOrNull(cost.currency) ?? 'unknown',
          kind: strOrNull(cost.kind) ?? 'unknown',
        },
        priceCredential: usage.priceCredential === true || (cost !== null && cost.priceCredential === true),
      };
    }
    out.runs.push(run);
  });
  return out;
}

interface PackageScan {
  declared: DeclaredModelIdentity[];
  incompleteRefs: string[];
  planned: Map<string, number>;
  taskIds: string[];
}

function scanTaskPackages(rootDir: string): { scan: PackageScan; truncated: boolean; unreadable: string | null } {
  const dir = join(rootDir, TASKS_REL);
  const listing = listFiles(dir, /\.task\.json$/);
  const scan: PackageScan = { declared: [], incompleteRefs: [], planned: new Map(), taskIds: [] };
  for (const name of listing.names) {
    const read = readBounded(join(dir, name), MAX_DOC_BYTES);
    if (read.error !== null) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(read.text);
    } catch {
      scan.incompleteRefs.push(basename(name, '.task.json'));
      continue;
    }
    if (!isRecord(parsed)) continue;
    const id = strOrNull(parsed.id) ?? basename(name, '.task.json');
    scan.taskIds.push(id);
    const estimate = isRecord(parsed.estimate) ? parsed.estimate : null;
    const role = strOrNull(parsed.role);
    if (role !== null && estimate !== null) {
      try {
        const identity = declaredIdentityFromEstimate(role, estimate as { agent?: string; model?: string; effort?: string }, `MC-${id}`);
        scan.declared.push(identity);
      } catch {
        scan.incompleteRefs.push(id);
      }
    } else {
      scan.incompleteRefs.push(id);
    }
    if (estimate !== null && typeof estimate.minutes === 'number' && Number.isFinite(estimate.minutes)) {
      scan.planned.set(id, estimate.minutes);
    }
  }
  return { scan, truncated: listing.truncated, unreadable: listing.error !== null && listing.error !== 'missing' ? listing.error : null };
}

function frontMatter(text: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---/.exec(text);
  const fields: Record<string, string> = {};
  if (block === null) return fields;
  for (const line of block[1].split('\n')) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*?)\s*$/.exec(line);
    if (m !== null) fields[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return fields;
}

const VERDICT_RE = /(?:结论|裁决|conclusion)[^\n]*?\b(ACCEPTED|CHANGES_REQUESTED|BLOCKED)\b/;

function scanReceipts(rootDir: string): { adjudications: Record<string, unknown>[]; decisions: Record<string, unknown>[]; truncated: boolean } {
  const dir = join(rootDir, TASKS_REL);
  const listing = listFiles(dir, /^交付-.*\.md$/);
  const adjudications: Record<string, unknown>[] = [];
  const decisions: Record<string, unknown>[] = [];
  for (const name of listing.names) {
    const read = readBounded(join(dir, name), MAX_DOC_BYTES);
    if (read.error !== null) continue;
    const head = read.text.slice(0, 400_000);
    const fm = frontMatter(head);
    const isAudit = name.endsWith('-AUD.md');
    const taskId = isAudit
      ? basename(name, '.md').replace(/^交付-/, '').replace(/-AUD$/, '')
      : basename(name, '.md').replace(/^交付-/, '');
    if (isAudit) {
      const verdict = VERDICT_RE.exec(head)?.[1] ?? null;
      if (verdict !== null) {
        const at = dateOnlyOrNull(fm.last_verified) ?? dateOnlyOrNull(fm.updated) ?? null;
        adjudications.push({
          adjudicationId: `ADJ-AUD-${taskId}`,
          taskId,
          verdict,
          byRole: 'auditor',
          sourceBlob: fm.verified_against ?? 'no-source-blob',
          worktreeId: null,
          ...(at === null ? { atMissing: true } : { at }),
        });
      }
    }
    // Decisions: explicit 需要决定 entries that state `needs:` (task books' "待你决定" summaries are not facts).
    const lines = head.split('\n');
    let inSection = false;
    let seq = 0;
    for (const line of lines) {
      if (/^#{1,3}\s/.test(line)) {
        inSection = line.includes('需要决定');
        continue;
      }
      if (!inSection) continue;
      const needs = /^\s*[-*]?\s*needs\s*[::]\s*([A-Za-z_][A-Za-z0-9_-]*)/.exec(line);
      if (needs === null) continue;
      seq += 1;
      // blocking may sit on the same line or follow within the entry (until the next needs/heading).
      let blocking = /^\s*[-*]?\s*blocking\s*[::]\s*(true|false)/.exec(line)?.[1] === 'true';
      if (!blocking) {
        for (const follow of lines.slice(lines.indexOf(line) + 1, lines.indexOf(line) + 7)) {
          if (/^#{1,3}\s/.test(follow) || /needs\s*[::]/.test(follow)) break;
          const block = /^\s*[-*]?\s*blocking\s*[::]\s*(true|false)/.exec(follow);
          if (block !== null) {
            blocking = block[1] === 'true';
            break;
          }
        }
      }
      decisions.push({
        decisionId: `D-${taskId}-${seq}`,
        taskId,
        needs: needs[1],
        blocking,
        materialReadyAt: null,
        escalatedAt: null,
        decidedAt: null,
        decider: null,
      });
    }
  }
  return { adjudications, decisions, truncated: listing.truncated };
}

function scanReviews(rootDir: string): { adjudications: Record<string, unknown>[]; truncated: boolean } {
  const dir = join(rootDir, REVIEW_REL);
  const listing = listFiles(dir, /^审查.*\.md$/);
  const adjudications: Record<string, unknown>[] = [];
  for (const name of listing.names) {
    const read = readBounded(join(dir, name), MAX_DOC_BYTES);
    if (read.error !== null) continue;
    const head = read.text.slice(0, 400_000);
    const fm = frontMatter(head);
    const verdict = VERDICT_RE.exec(head)?.[1] ?? null;
    if (verdict === null) continue;
    let core = basename(name, '.md').replace(/^审查-?/, '');
    let at = dateOnlyOrNull(core.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] ?? null) ?? dateOnlyOrNull(fm.last_verified);
    core = core.replace(/-\d{4}-\d{2}-\d{2}$/, '');
    const taskId = core;
    adjudications.push({
      adjudicationId: `ADJ-REV-${taskId}-${name}`,
      taskId,
      verdict,
      byRole: 'lead',
      sourceBlob: fm.verified_against ?? 'no-source-blob',
      worktreeId: null,
      ...(at === null ? { atMissing: true } : { at }),
    });
  }
  return { adjudications, truncated: listing.truncated };
}

// ---------------------------------------------------------------------------
// Per-root scan -> canonical events document
// ---------------------------------------------------------------------------

interface ScannedProject extends ScorecardProjectInput {
  configHint: { asOf: string | null; windowFrom: string | null; windowTo: string | null } | null;
}

function emptyEventArrays(): Record<string, unknown[]> {
  return {
    declaredIdentities: [],
    batches: [],
    agentRuns: [],
    runObservations: [],
    reworkEvents: [],
    adjudications: [],
    findings: [],
    missedFindings: [],
    budgets: [],
    decisions: [],
    modelFitReviews: [],
  };
}

function finalizeAdjudicationIds(list: Record<string, unknown>[]): string[] {
  const dropped: string[] = [];
  const byTask = new Map<string, Record<string, unknown>[]>();
  for (const adj of list) {
    const key = String(adj.taskId ?? '');
    const rows = byTask.get(key) ?? [];
    rows.push(adj);
    byTask.set(key, rows);
  }
  for (const [taskId, rows] of byTask.entries()) {
    rows.sort((a, b) => {
      const atA = typeof a.at === 'string' ? a.at : '';
      const atB = typeof b.at === 'string' ? b.at : '';
      if (atA !== atB) return atA < atB ? -1 : 1;
      return String(a.adjudicationId) < String(b.adjudicationId) ? -1 : 1;
    });
    let seq = 0;
    for (const adj of rows) {
      if (typeof adj.at !== 'string') {
        dropped.push(taskId);
        const index = list.indexOf(adj);
        if (index >= 0) list.splice(index, 1);
        continue;
      }
      seq += 1;
      adj.adjudicationId = `ADJ-${taskId}-${seq}`;
      adj.firstVerdictOfTask = seq === 1;
    }
  }
  return dropped;
}

function scanRoot(entry: RootEntry, env: NodeJS.ProcessEnv): ScannedProject {
  const notes: GuardNote[] = [];
  const rootDir = entry.dir;
  let name = basename(rootDir);
  try {
    const config = loadFlowConfig(rootDir);
    name = config.project;
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    notes.push({ reason: 'project_config_unreadable', refs: [entry.id] });
  }
  const projectId = `proj-${sha10(rootDir)}`;

  const eventsPath = join(rootDir, EVENTS_REL);
  const eventsRead = readBounded(eventsPath, MAX_EVENTS_BYTES);
  if (eventsRead.error === null) {
    // Frozen-contract material mode: the events document is the canonical input.
    let doc: unknown;
    try {
      doc = JSON.parse(eventsRead.text);
    } catch {
      doc = null;
    }
    if (isRecord(doc)) {
      if (eventsRead.truncated) notes.push({ reason: 'material_truncated', refs: ['events.json'] });
      const docProject = isRecord(doc.project) ? doc.project : null;
      const docProjectId = docProject !== null && typeof docProject.projectId === 'string' && docProject.projectId !== '' ? docProject.projectId : projectId;
      const docProjectName = docProject !== null && typeof docProject.name === 'string' && docProject.name !== '' ? docProject.name : name;
      if (isRecord(doc.config) && typeof doc.config.metricPolicyVersion === 'string' && doc.config.metricPolicyVersion !== SCORECARD_METRIC_POLICY_VERSION) {
        return {
          projectId: docProjectId,
          name: docProjectName,
          events: { project: { projectId, name }, config: {}, ...emptyEventArrays() },
          snapshotText: eventsRead.text,
          scanDiagnostics: [{ reason: 'metric_policy_unsupported', refs: [String(doc.config.metricPolicyVersion)] }, ...notes],
          ledgerInvalid: 0,
          findingsMachineReadable: true,
          modelSkipReason: 'events material declares an unsupported metricPolicyVersion',
          configHint: null,
        };
      }
      const config = isRecord(doc.config) ? doc.config : {};
      return {
        projectId: docProjectId,
        name: docProjectName,
        events: doc,
        snapshotText: eventsRead.text,
        scanDiagnostics: notes,
        ledgerInvalid: 0,
        findingsMachineReadable: true,
        modelSkipReason: null,
        configHint: {
          asOf: typeof config.asOf === 'string' ? config.asOf : null,
          windowFrom: typeof config.windowFrom === 'string' ? config.windowFrom : null,
          windowTo: typeof config.windowTo === 'string' ? config.windowTo : null,
        },
      };
    }
    notes.push({ reason: 'events_material_unreadable', refs: ['docs/engineering/scorecard/events.json'] });
  }

  // Scatter mode: real receipts / verdicts / run ledger.
  const ledger = scanLedger(rootDir);
  if (ledger.unreadable !== null) notes.push({ reason: 'ledger_unreadable', refs: [ledger.unreadable] });
  if (ledger.truncated) notes.push({ reason: 'material_truncated', refs: ['agent-runs.jsonl'] });
  if (ledger.invalid > 0) notes.push({ reason: 'ledger_invalid_line', refs: ledger.invalidRefs.slice(0, 50) });

  // PF-EFF-06 C2: include the clone's external runner-ledger partition by
  // default (PF-EFF-04 wrote `flow run` rows there instead of into the delivery
  // worktree). scanLedger mirrors the in-repo layout under the partition root,
  // so the same bounded reader applies. Canonical-projected rows make
  // `JSON.stringify` equality the byte-identical test: an overlap collapses
  // once, divergent content survives. A partition that cannot be located (git
  // probe failure, unusable FLOW_HOME) is a `ledger_unreadable` note — those
  // rows stay unknown, never silently absent.
  let external: LedgerScan | null = null;
  try {
    const partition = runnerLedgerPaths(rootDir, { env });
    if (!partition.inWorktree && partition.agentRuns !== join(rootDir, LEDGER_REL)) {
      external = scanLedger(partition.root);
    }
  } catch (error) {
    if (error instanceof AgentRunsInputError) {
      notes.push({ reason: 'ledger_unreadable', refs: [`external runner-ledger partition: ${error.message}`] });
    } else {
      throw error;
    }
  }
  const runs: Record<string, unknown>[] = [...ledger.runs];
  const seenRuns = new Set(runs.map((run) => JSON.stringify(run)));
  if (external !== null) {
    for (const run of external.runs) {
      const key = JSON.stringify(run);
      if (seenRuns.has(key)) continue;
      seenRuns.add(key);
      runs.push(run);
    }
    if (external.unreadable !== null) notes.push({ reason: 'ledger_unreadable', refs: [`external runner-ledger: ${external.unreadable}`] });
    if (external.truncated) notes.push({ reason: 'material_truncated', refs: ['external agent-runs.jsonl'] });
    if (external.invalid > 0) notes.push({ reason: 'ledger_invalid_line', refs: external.invalidRefs.map((ref) => `external ${ref}`).slice(0, 50) });
  }
  const ledgerInvalid = ledger.invalid + (external === null ? 0 : external.invalid);

  const packages = scanTaskPackages(rootDir);
  if (packages.truncated) notes.push({ reason: 'material_truncated', refs: ['*.task.json'] });
  const declared: DeclaredModelIdentity[] = [];
  const seenKeys = new Set<string>();
  for (const identity of packages.scan.declared) {
    const key = identityKeyOf(identity);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    declared.push(identity);
  }
  const keyToCard = new Map(declared.map((identity) => [identityKeyOf(identity), identity.cardId]));

  const receipts = scanReceipts(rootDir);
  const reviews = scanReviews(rootDir);
  const adjudications = [...receipts.adjudications, ...reviews.adjudications];
  const droppedAt = finalizeAdjudicationIds(adjudications);
  if (droppedAt.length > 0) notes.push({ reason: 'adjudication_time_unverifiable', refs: [...new Set(droppedAt)] });

  // batchId backfill: a verdict belongs to the batch of its task's runs.
  const taskBatch = new Map<string, string>();
  for (const run of runs) {
    if (typeof run.batchId === 'string' && !taskBatch.has(String(run.taskId))) taskBatch.set(String(run.taskId), run.batchId);
  }
  for (const adj of adjudications) adj.batchId = taskBatch.get(String(adj.taskId)) ?? 'unbatched';

  // Rework events: every CHANGES_REQUESTED verdict on a task is one sendback round.
  const taskFirstRun = new Map<string, ModelRunRecord | Record<string, unknown>>();
  for (const run of runs) {
    const key = String(run.taskId);
    const prev = taskFirstRun.get(key);
    if (prev === undefined || String(run.at) < String(prev.at)) taskFirstRun.set(key, run);
  }
  const reworkEvents: Record<string, unknown>[] = [];
  const reworkUnattributed: string[] = [];
  for (const adj of adjudications) {
    if (adj.verdict !== 'CHANGES_REQUESTED') continue;
    const run = taskFirstRun.get(String(adj.taskId));
    const cardId = run === undefined ? null : keyToCard.get(runIdentityKey(run as ModelRunRecord) ?? '\u0000') ?? null;
    if (cardId === null) {
      reworkUnattributed.push(String(adj.taskId));
      continue;
    }
    reworkEvents.push({ eventId: `RW-${String(adj.adjudicationId)}`, taskId: String(adj.taskId), cardId, kind: 'audit_sendback', at: String(adj.at) });
  }
  if (reworkUnattributed.length > 0) notes.push({ reason: 'rework_unattributed', refs: [...new Set(reworkUnattributed)] });

  // Budgets: planned from the frozen package estimate, actual from the dispatch→verdict pair.
  const taskFirstAt = new Map<string, string>();
  for (const run of runs) {
    const key = String(run.taskId);
    const prev = taskFirstAt.get(key);
    if (prev === undefined || String(run.at) < prev) taskFirstAt.set(key, String(run.at));
  }
  const taskVerdictAt = new Map<string, string>();
  for (const adj of adjudications) {
    const key = String(adj.taskId);
    const prev = taskVerdictAt.get(key);
    if (prev === undefined || String(adj.at) < prev) taskVerdictAt.set(key, String(adj.at));
  }
  const budgets: Record<string, unknown>[] = [];
  const plannedMissing: string[] = [];
  for (const taskId of [...packages.scan.taskIds].sort()) {
    const planned = packages.scan.planned.get(taskId);
    if (planned === undefined) {
      plannedMissing.push(taskId);
      continue;
    }
    const from = taskFirstAt.get(taskId) ?? null;
    const to = taskVerdictAt.get(taskId) ?? null;
    const actual = from !== null && to !== null ? Math.round((Date.parse(to) - Date.parse(from)) / 60000) : null;
    budgets.push({
      taskId,
      batchId: taskBatch.get(taskId) ?? 'unbatched',
      plannedMinutes: planned,
      actualMinutes: actual,
      measurementScope: 'task_dispatch_to_verdict_pair',
    });
  }
  if (plannedMissing.length > 0) notes.push({ reason: 'estimate_planned_missing', refs: plannedMissing.slice(0, 50) });

  const decisions: Record<string, unknown>[] = receipts.decisions.map((d) => ({ ...d, batchId: taskBatch.get(String(d.taskId)) ?? 'unbatched' }));
  if (decisions.length > 0) {
    const batchIds = new Set(runs.map((r) => r.batchId).filter((b): b is string => typeof b === 'string'));
    if (batchIds.size === 0) notes.push({ reason: 'decisions_unbatched', refs: decisions.map((d) => String(d.decisionId)).slice(0, 50) });
  }

  const batches = [...new Set(runs.map((r) => r.batchId).filter((b): b is string => typeof b === 'string' && b !== ''))].sort()
    .map((batchId) => ({ batchId, leadId: null, leadAttributionVerifiable: false }));

  const worktreeIds = new Set<string>();
  for (const run of runs) if (typeof run.worktreeId === 'string') worktreeIds.add(run.worktreeId);

  const events: Record<string, unknown> = {
    project: { projectId, name, ...(worktreeIds.size > 0 ? { worktrees: [...worktreeIds].sort().map((worktreeId) => ({ worktreeId, ref: null, head: null })) } : {}) },
    config: {},
    declaredIdentities: declared,
    batches,
    agentRuns: runs,
    runObservations: [],
    reworkEvents,
    adjudications,
    findings: [],
    missedFindings: [],
    budgets,
    decisions,
    modelFitReviews: [],
  };

  return {
    projectId,
    name,
    events,
    snapshotText: '',
    scanDiagnostics: notes,
    ledgerInvalid,
    findingsMachineReadable: false,
    modelSkipReason: declared.length === 0 ? 'no declared identities in task packages (full enumeration source missing)' : null,
    configHint: null,
  };
}

// ---------------------------------------------------------------------------
// Report assembly
// ---------------------------------------------------------------------------

function normalizeIdentityStrings(values: readonly string[] | undefined): string[] | undefined {
  return values?.map((value) => value.trim()).filter((value) => value !== '');
}

export function buildScorecardReport(options: ScorecardReportOptions): ScorecardReportResult {
  const env = options.env;
  if (env.FLOW_SCORECARD_DISABLE === '1') {
    throw new ScorecardInputError('scorecard is disabled via FLOW_SCORECARD_DISABLE=1 (registered rollback switch)', 'Unset the variable to re-enable; the code rollback is to withdraw the command/tool registration (56 号计划回滚点)', 'disabled');
  }
  const request: ScorecardRequest = {};
  if (options.request.roots !== undefined) request.roots = normalizeIdentityStrings(options.request.roots);
  if (options.request.role !== undefined) request.role = options.request.role;
  if (options.request.window !== undefined && (options.request.window.from !== undefined || options.request.window.to !== undefined)) request.window = options.request.window;
  if (options.request.asOf !== undefined) request.asOf = options.request.asOf;
  if (options.request.cursor !== undefined) request.cursor = options.request.cursor;
  const query = parseScorecardQuery(request);

  let pageSize = SCORECARD_EVIDENCE_PAGE_SIZE;
  if (env.FLOW_SCORECARD_PAGE !== undefined && env.FLOW_SCORECARD_PAGE !== '') {
    if (!/^\d+$/.test(env.FLOW_SCORECARD_PAGE.trim()) || Number(env.FLOW_SCORECARD_PAGE) < 1) {
      throw new ScorecardInputError('FLOW_SCORECARD_PAGE must be a positive integer', 'Unset it for the default evidence page size');
    }
    pageSize = Number(env.FLOW_SCORECARD_PAGE.trim());
  }

  const roots = selectRoots(query, env);
  const scanned = roots.map((entry) => scanRoot(entry, env));

  // F2: config-provided timestamps may arrive in an offset representation. They
  // are normalized to canonical Z *before* becoming the effective asOf/window, so
  // the envelope, the coverage window and the model cards (which read the already
  // normalized events.config) all compare against the same canonical bounds. A
  // canonical Z value is returned verbatim, so this is a no-op on the gold sample.
  const rawAsOf = query.asOf ?? scanned.find((project) => project.configHint?.asOf != null)?.configHint?.asOf ?? canonicalNowIso();
  const asOf = normalizeIsoTime(rawAsOf, 'asOf');
  const hint = scanned.find((project) => project.configHint?.windowFrom != null)?.configHint ?? null;
  const window = resolveWindow(
    query.window,
    asOf,
    hint === null
      ? null
      : {
          windowFrom: hint.windowFrom === null ? undefined : normalizeIsoTime(hint.windowFrom, 'config.windowFrom'),
          windowTo: hint.windowTo === null ? undefined : normalizeIsoTime(hint.windowTo, 'config.windowTo'),
        },
  );

  for (const project of scanned) {
    const config = isRecord(project.events.config) ? project.events.config : {};
    config.asOf = asOf;
    config.windowFrom = window.from;
    config.windowTo = window.to;
    if (typeof config.rankingMinN !== 'number') config.rankingMinN = SCORECARD_RANKING_MIN_N;
    if (typeof config.metricPolicyVersion !== 'string' || config.metricPolicyVersion === '') config.metricPolicyVersion = SCORECARD_METRIC_POLICY_VERSION;
    project.events.config = config;
    if (project.snapshotText === '') project.snapshotText = scorecardCanonicalSerialize(project.events);
    if (project.modelSkipReason === null) {
      project.scanDiagnostics.push(...applyIngestionGuards(project.events));
    }
  }

  // F1: the snapshot the cursor is bound/validated against must use the same
  // projectId ordering that assembleScorecard uses for envelope.snapshotId and
  // nextCursor — not the authorized-root id order the scan happened to walk. On a
  // single root both orders coincide (behaviour unchanged); on multiple roots that
  // differ the previous root-id-ordered hash falsely expired a valid cursor.
  const snapshotId = snapshotIdFromTexts(orderProjectsByProjectId(scanned).map((project) => project.snapshotText));
  let cursorOffset = 0;
  if (query.cursor !== null) {
    const state = decodeScorecardCursor(query.cursor);
    if (state === null) {
      throw new ScorecardInputError('cursor is not a valid scorecard cursor', 'Use the nextCursor value from a previous response');
    }
    if (state.snapshotId !== snapshotId) {
      throw new ScorecardInputError(`cursor expired: it is bound to snapshot ${state.snapshotId}, the current snapshot is ${snapshotId}`, 'Re-run without the cursor to fetch a fresh page set; the underlying material or parameters changed', 'cursor expired');
    }
    cursorOffset = state.offset;
  }

  const { envelope } = assembleScorecard(scanned, { asOf, window, role: query.role, pageSize, cursorOffset });
  return { envelope, markdown: renderScorecardMarkdown(envelope), snapshotId, query, window, asOf };
}
