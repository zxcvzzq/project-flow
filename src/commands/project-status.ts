/**
 * `project-status` command layer: bounded read-only discovery + envelope assembly.
 *
 * All filesystem and git reads live here; every judgement is delegated to the shared pure
 * projection in `src/core/project-status.ts` (L-001/L-002), so a later MCP/UI entry consumes the
 * same rules. Read surface is an allowlist by construction:
 * `.flow.json`, `docs/engineering/tasks/*.task.json`, `docs/engineering/tasks/交付-*.md`,
 * `docs/engineering/evidence/agent-runs.jsonl`, plus `statSync`/`readdirSync` and read-only
 * `git --no-optional-locks rev-parse` queries. `.env*`, `.local`, credential paths, symlinked
 * entries and anything outside the authorized roots are never opened. Writes: none — this command
 * cannot touch files, the git index or any cache.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, isAbsolute, join, resolve, sep } from 'node:path';
import { loadFlowConfig } from '../core/config.ts';
import { AgentRunsInputError, parseAgentRunLedgerText, runnerLedgerPaths } from '../core/agent-runs.ts';
import {
  buildProjectStatus,
  decodeCursor,
  deriveProjectId,
  deriveWorktreeId,
  documentProbe,
  encodeCursor,
  PROJECT_STATUS_SCHEMA,
  renderProjectStatusText,
  STATUS_SCAN_CAPS,
} from '../core/project-status.ts';
import type {
  Diagnostic,
  ContentBlob,
  DocGitFacts,
  DocScanEntry,
  ProjectInput,
  ProjectStatusEnvelope,
  WorktreeInput,
} from '../core/project-status.ts';

export class ProjectStatusInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'ProjectStatusInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface ProjectStatusOptions {
  /** Explicit authorized roots (required; never defaults to cwd). */
  roots: readonly string[];
  /** Page size for projects (default 20, positive). */
  limit: number;
  /** Opaque snapshot-bound cursor from a previous run. */
  cursor?: string;
  cwd: string;
  /**
   * FOLLOWUP F4 test seam: lower the two internal git ceilings so the cap behavior is verifiable
   * without building 600-doc fixtures. The CLI never passes these; production defaults stand.
   */
  gitProbePathCap?: number;
  gitStatusLineCap?: number;
  /**
   * PF-EFF-06 C2 test seam for the external runner-ledger partition location
   * (same shape as `runnerLedgerPaths` options). The CLI passes nothing: the
   * default reads `FLOW_HOME` when set and falls back to `~/.project-flow`, so
   * the normal command includes the partition without any env requirement.
   */
  runnerLedgerEnv?: NodeJS.ProcessEnv;
  runnerLedgerHome?: () => string;
}

export interface ProjectStatusCommandResult {
  envelope: ProjectStatusEnvelope;
  markdown: string;
}

const SKIP_DIR_NAMES = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'target', '__pycache__', '.venv', 'venv', 'vendor']);
const TASKS_REL = join('docs', 'engineering', 'tasks');
const LEDGER_REL = join('docs', 'engineering', 'evidence', 'agent-runs.jsonl');
const LEDGER_REL_POSIX = 'docs/engineering/evidence/agent-runs.jsonl';
const PLANS_REL_POSIX = 'docs/engineering/plans';
const REVIEW_REL_POSIX = 'docs/engineering/review';
const ARCH_DIR_REL_POSIX = 'docs/architecture';
const ARCH_DESIGN_REL_POSIX = 'docs/design';
const ARCH_ROOT_FILES_POSIX = ['docs/DESIGN.md'];
const EVIDENCE_REL_POSIX = 'docs/engineering/evidence';
const EVIDENCE_SKIP_NAMES = new Set(['agent-runs.jsonl', 'quota.jsonl']);
/** Hard ceiling on per-worktree git probes; anything above degrades to unprobed (unknown). */
const GIT_PROBE_PATH_CAP = 600;
const GIT_STATUS_LINE_CAP = 5000;

function isHidden(name: string): boolean {
  return name.startsWith('.');
}

function toPosix(p: string): string {
  return p.split(sep).join('/');
}

function sha256File(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Read-only git probe: HEAD, branch and common dir. Never writes; optional locks off. */
interface GitProbe {
  head: string | null;
  ref: string | null;
  commonDir: string | null;
  error: string | null;
}

function probeGit(dir: string): GitProbe {
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  const call = (args: string[]): string | null => {
    const result = spawnSync('git', ['--no-optional-locks', ...args], { cwd: dir, encoding: 'utf8', env, timeout: 5000 });
    if (result.error !== undefined || result.status !== 0) return null;
    const text = (result.stdout ?? '').trim();
    return text === '' ? null : text;
  };
  const head = call(['rev-parse', 'HEAD']);
  if (head === null) {
    return { head: null, ref: null, commonDir: null, error: 'not a git repository or git HEAD unreadable (git may be missing)' };
  }
  const refRaw = call(['symbolic-ref', '--short', '-q', 'HEAD']);
  const commonRaw = call(['rev-parse', '--git-common-dir']);
  let commonDir: string | null = null;
  if (commonRaw !== null) {
    const abs = isAbsolute(commonRaw) ? resolve(commonRaw) : resolve(dir, commonRaw);
    // realpath only normalizes the grouping key (macOS /tmp vs /private/tmp); no content is opened.
    try {
      commonDir = realpathSync(abs);
    } catch {
      commonDir = abs;
    }
  }
  return { head, ref: refRaw, commonDir, error: null };
}

// ---------------------------------------------------------------------------
// Discovery scan (bounded, allowlist reads only)
// ---------------------------------------------------------------------------

interface CandidateDir {
  dir: string;
  relPathFromRoot: string;
  rootIndex: number;
}

interface ScanState {
  scanDiagnostics: Diagnostic[];
  truncated: boolean;
  entries: number;
}

function addScanDiag(state: ScanState, code: Diagnostic['code'], count: number, reason: string, path: string | null): void {
  state.scanDiagnostics.push({ projectId: null, code, count, reason, path });
}

/** Walk one root; returns candidate project directories (contain a plain-file .flow.json). */
function scanRoot(root: string, rootIndex: number, state: ScanState): CandidateDir[] {
  const found: CandidateDir[] = [];
  // The root itself may be a project: register it and stop descending into its subtree.
  try {
    const rootCfg = lstatSync(join(root, '.flow.json'));
    if (rootCfg.isFile() && !rootCfg.isSymbolicLink()) {
      found.push({ dir: root, relPathFromRoot: '', rootIndex });
      return found;
    }
  } catch {
    // no root-level .flow.json: descend
  }
  const queue: Array<{ dir: string; rel: string; depth: number }> = [{ dir: root, rel: '', depth: 0 }];
  let depthCapHits = 0;
  let symlinkHits = 0;
  let permissionHits = 0;
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    if (state.entries >= STATUS_SCAN_CAPS.maxEntries) {
      state.truncated = true;
      addScanDiag(state, 'scan-entry-cap', 1, 'entry scan cap reached; remaining directories were not listed', root);
      break;
    }
    let names: string[];
    try {
      names = readdirSync(current.dir).sort();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EACCES' || code === 'EPERM') {
        permissionHits += 1;
        state.truncated = true;
        continue;
      }
      continue;
    }
    state.entries += 1;
    for (const name of names) {
      if (state.entries >= STATUS_SCAN_CAPS.maxEntries) break;
      const absolute = join(current.dir, name);
      let stats;
      try {
        stats = lstatSync(absolute);
      } catch {
        permissionHits += 1;
        continue;
      }
      if (stats.isSymbolicLink()) {
        // Never follow links: the target (outside the root, .env symlink, planted link) stays unopened.
        if (name === '.flow.json') {
          // A linked config would let the root escape; skip and report.
          symlinkHits += 1;
          continue;
        }
        if (stats) {
          symlinkHits += 1;
        }
        continue;
      }
      if (!stats.isDirectory()) continue;
      if (isHidden(name) || SKIP_DIR_NAMES.has(name)) continue;
      state.entries += 1;
      const rel = current.rel === '' ? name : current.rel + '/' + name;
      const hasConfig = (() => {
        try {
          const cfgStats = lstatSync(join(absolute, '.flow.json'));
          return cfgStats.isFile() && !cfgStats.isSymbolicLink();
        } catch {
          return false;
        }
      })();
      if (hasConfig) {
        found.push({ dir: absolute, relPathFromRoot: rel, rootIndex });
        // A discovered project owns its subtree; no descent (nested repos belong to it).
        continue;
      }
      if (current.depth + 1 >= STATUS_SCAN_CAPS.maxDepth) {
        depthCapHits += 1;
        continue;
      }
      queue.push({ dir: absolute, rel, depth: current.depth + 1 });
    }
  }
  if (depthCapHits > 0) {
    state.truncated = true;
    addScanDiag(state, 'scan-depth-cap', depthCapHits, 'directories at max depth were not entered (cap ' + STATUS_SCAN_CAPS.maxDepth + ')', root);
  }
  if (symlinkHits > 0) {
    addScanDiag(state, 'symlink-skipped', symlinkHits, 'symlinked entries inside the root were skipped, never followed or opened', root);
  }
  if (permissionHits > 0) {
    addScanDiag(state, 'scan-permission', permissionHits, 'unreadable directories were skipped; their subtree is unknown, not empty', root);
  }
  return found;
}

interface ProjectCollect {
  dir: string;
  rel: string;
  rootIndex: number;
  worktree: WorktreeInput;
  git: GitProbe;
  config: import('../core/config.ts').FlowConfig | null;
  configError: string | null;
  configBlob: { relPath: string; sha256: string } | null;
  taskPackages: ContentBlob[];
  receipts: ContentBlob[];
  ledgers: ContentBlob[];
  docs: DocScanEntry[];
  ledgerMissing: boolean;
  unreadableDirs: Array<{ kind: 'tasks' | 'ledgers'; path: string }>;
  oversizedFiles: Array<{ relPath: string; worktreeId: string }>;
  dirsComplete: boolean;
  receiptPaths: string[];
}

function collectCandidate(cand: CandidateDir, state: ScanState, options: ProjectStatusOptions): ProjectCollect | null {
  const dir = cand.dir;
  const worktreeId = deriveWorktreeId(deriveProjectId(cand.rootIndex, cand.relPathFromRoot || basename(dir)), cand.relPathFromRoot || basename(dir));
  let config: import('../core/config.ts').FlowConfig | null = null;
  let configError: string | null = null;
  let configBlob: { relPath: string; sha256: string } | null = null;
  const configPath = join(dir, '.flow.json');
  const configText = (() => {
    try {
      const raw = readFileSync(configPath, 'utf8');
      const stats = statSync(configPath);
      if (stats.size > STATUS_SCAN_CAPS.maxFileBytes) return null;
      return raw;
    } catch (error) {
      configError = 'cannot read .flow.json: ' + ((error as NodeJS.ErrnoException).code ?? 'unknown');
      state.scanDiagnostics.push({ projectId: null, code: 'scan-permission', count: 1, reason: configError, path: toPosix(configPath) });
      return null;
    }
  })();
  if (configText !== null) {
    configBlob = { relPath: '.flow.json', sha256: sha256File(configText) };
    try {
      config = loadFlowConfig(dir);
    } catch (error) {
      configError = error instanceof Error ? error.message : String(error);
      addScanDiag(state, 'config-invalid', 1, 'invalid .flow.json; the project is isolated and other projects still report', toPosix(configPath));
      return null;
    }
  } else if (configError === null) {
    addScanDiag(state, 'file-too-large', 1, '.flow.json exceeds the read cap; the project is isolated', toPosix(configPath));
    return null;
  } else {
    return null;
  }

  const collect: ProjectCollect = {
    dir,
    rel: cand.relPathFromRoot,
    rootIndex: cand.rootIndex,
    worktree: { worktreeId, path: dir, relPath: cand.relPathFromRoot || '.', head: null, ref: null, gitError: null },
    git: { head: null, ref: null, commonDir: null, error: null },
    config,
    configError,
    configBlob,
    taskPackages: [],
    receipts: [],
    ledgers: [],
    docs: [],
    ledgerMissing: false,
    unreadableDirs: [],
    oversizedFiles: [],
    dirsComplete: true,
    receiptPaths: [],
  };
  collect.git = probeGit(dir);
  collect.worktree.head = collect.git.head;
  collect.worktree.ref = collect.git.ref;
  collect.worktree.gitError = collect.git.error;

  // tasks directory (allowlist names only)
  const tasksDir = join(dir, TASKS_REL);
  let taskNames: string[] | null = null;
  try {
    taskNames = readdirSync(tasksDir).sort();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT' && code !== 'ENOTDIR') {
      collect.unreadableDirs.push({ kind: 'tasks', path: toPosix(tasksDir) });
      collect.dirsComplete = false;
    }
  }
  if (taskNames !== null) {
    let taskCount = 0;
    let receiptCount = 0;
    for (const name of taskNames) {
      const isPackage = name.endsWith('.task.json');
      const isReceipt = name.startsWith('交付-') && name.endsWith('.md');
      if (!isPackage && !isReceipt) continue;
      const absolute = join(tasksDir, name);
      let stats;
      try {
        stats = lstatSync(absolute);
      } catch {
        collect.dirsComplete = false;
        continue;
      }
      if (!stats.isFile()) continue; // symlinked or odd entries are never opened
      if (isPackage) taskCount += 1;
      else receiptCount += 1;
      if (taskCount > STATUS_SCAN_CAPS.maxDocsPerKind || receiptCount > STATUS_SCAN_CAPS.maxDocsPerKind) {
        collect.dirsComplete = false;
        state.truncated = true;
        addScanDiag(state, 'scan-doc-cap', 1, 'per-kind document cap (' + STATUS_SCAN_CAPS.maxDocsPerKind + ') reached under ' + toPosix(TASKS_REL), toPosix(absolute));
        break;
      }
      if (stats.size > STATUS_SCAN_CAPS.maxFileBytes) {
        collect.oversizedFiles.push({ relPath: toPosix(join(TASKS_REL, name)), worktreeId });
        continue;
      }
      let text: string;
      try {
        text = readFileSync(absolute, 'utf8');
      } catch {
        collect.dirsComplete = false;
        continue;
      }
      const blob: ContentBlob = { relPath: toPosix(join(TASKS_REL, name)), sha256: sha256File(text), text, worktreeIds: [worktreeId] };
      if (isPackage) collect.taskPackages.push(blob);
      else collect.receipts.push(blob);
    }
  }

  // ledger (single known path per worktree)
  const ledgerPath = join(dir, LEDGER_REL);
  let ledgerStats = null;
  try {
    ledgerStats = lstatSync(ledgerPath);
  } catch {
    ledgerStats = null;
  }
  if (ledgerStats === null) {
    collect.ledgerMissing = true;
  } else if (!ledgerStats.isFile()) {
    collect.ledgerMissing = true;
    collect.dirsComplete = false;
  } else if (ledgerStats.size > STATUS_SCAN_CAPS.maxFileBytes) {
    collect.oversizedFiles.push({ relPath: LEDGER_REL_POSIX, worktreeId });
  } else {
    try {
      const text = readFileSync(ledgerPath, 'utf8');
      const blob: ContentBlob = { relPath: LEDGER_REL_POSIX, sha256: sha256File(text), text, worktreeIds: [worktreeId] };
      collect.ledgers.push(blob);
      for (const record of parseAgentRunLedgerText(text, true).records) {
        if (typeof record.receiptPath === 'string') collect.receiptPaths.push(record.receiptPath);
      }
    } catch {
      collect.ledgerMissing = true;
      collect.dirsComplete = false;
      collect.unreadableDirs.push({ kind: 'ledgers', path: LEDGER_REL_POSIX });
    }
  }

  // PF-EFF-06 C2: the default scan also covers the current clone's external
  // runner-ledger partition (PF-EFF-04 location rule:
  // `$FLOW_HOME/runner-ledger/projects/<clone>/docs/engineering/evidence/agent-runs.jsonl`).
  // No env is required to reach it: FLOW_HOME is optional and defaults to
  // ~/.project-flow. Legacy in-repo rows above stay readable; byte-identical
  // overlap collapses in the shared projection (whole-file copies collapse in
  // mergeBlobs, identical rows collapse per run key, different rows survive as
  // conflicts). Non-git scratch dirs keep the partition at the in-worktree file
  // already read. Resolution or read failures are reported as `ledger-unreadable`
  // diagnostics — those runs stay unknown, never silently empty. Symlinks and
  // oversized files follow the same allowlist rules as the in-repo ledger.
  try {
    const partition = runnerLedgerPaths(dir, {
      ...(options.runnerLedgerEnv === undefined ? {} : { env: options.runnerLedgerEnv }),
      ...(options.runnerLedgerHome === undefined ? {} : { homeDir: options.runnerLedgerHome }),
    });
    const externalPath = partition.agentRuns;
    if (!partition.inWorktree && externalPath !== ledgerPath) {
      let externalStats;
      try {
        externalStats = lstatSync(externalPath);
      } catch {
        externalStats = null;
      }
      if (externalStats !== null && externalStats.isSymbolicLink()) {
        addScanDiag(state, 'symlink-skipped', 1, 'external runner-ledger entry is a symlink; skipped, never followed; those runs are unknown, not empty', toPosix(externalPath));
      } else if (externalStats !== null && !externalStats.isFile()) {
        addScanDiag(state, 'ledger-unreadable', 1, 'external runner-ledger entry is not a regular file; those runs are unknown, not empty', toPosix(externalPath));
      } else if (externalStats !== null && externalStats.size > STATUS_SCAN_CAPS.maxFileBytes) {
        addScanDiag(state, 'file-too-large', 1, 'external runner-ledger exceeds the read cap; those runs are unknown, not empty', toPosix(externalPath));
      } else if (externalStats !== null) {
        try {
          const text = readFileSync(externalPath, 'utf8');
          const blob: ContentBlob = { relPath: LEDGER_REL_POSIX, sha256: sha256File(text), text, worktreeIds: [worktreeId] };
          collect.ledgers.push(blob);
          for (const record of parseAgentRunLedgerText(text, true).records) {
            if (typeof record.receiptPath === 'string') collect.receiptPaths.push(record.receiptPath);
          }
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          addScanDiag(state, 'ledger-unreadable', 1, 'external runner-ledger could not be read' + (code === undefined ? '' : ` (${code})`) + '; those runs are unknown, not empty', toPosix(externalPath));
        }
      }
      // externalStats === null: no partition rows for this clone yet; that is absence of data, not a failure.
    }
  } catch (error) {
    if (error instanceof AgentRunsInputError) {
      addScanDiag(state, 'ledger-unreadable', 1, 'external runner-ledger partition unavailable: ' + error.message + '; those runs are unknown, not empty', error.path ?? null);
    } else {
      throw error;
    }
  }

  scanAllowedDocs(dir, worktreeId, collect, state);
  return collect;
}

/** Stat (never open) ledger-declared receipt paths that stay inside the receipt dir. */
function checkReceiptPresence(cand: ProjectCollect): Record<string, 'present' | 'missing' | 'out-of-scope'> {
  const out: Record<string, 'present' | 'missing' | 'out-of-scope'> = {};
  const tasksDirResolved = resolve(cand.dir, TASKS_REL);
  for (const raw of cand.receiptPaths) {
    const key = cand.worktree.worktreeId + '::' + raw;
    if (out[key] !== undefined) continue;
    const candidateAbs = isAbsolute(raw) ? resolve(raw) : resolve(cand.dir, raw);
    const insideTasks = candidateAbs === tasksDirResolved || candidateAbs.startsWith(tasksDirResolved + sep);
    if (!insideTasks || raw.includes('..')) {
      out[key] = 'out-of-scope';
      continue;
    }
    try {
      out[key] = statSync(candidateAbs).isFile() ? 'present' : 'missing';
    } catch {
      out[key] = 'missing';
    }
  }
  return out;
}

/**
 * Bounded allowlisted document scan (PF-OBS-01 §三 control-read-scope): plans, review,
 * architecture (docs/DESIGN.md + docs/architecture + docs/design) and the evidence directory
 * as metadata-only summaries. Symlinked, hidden and non-matching names are never opened; the
 * evidence contents stay unread (summary projection only). Missing directories are complete-empty.
 */
function scanAllowedDocs(dir: string, worktreeId: string, collect: ProjectCollect, state: ScanState): void {
  let symlinkHits = 0;
  const readDocsDir = (relDir: string, category: DocScanEntry['category'], extensions: string[], open: boolean, budget: { used: number } = { used: 0 }): void => {
    const absolute = join(dir, ...relDir.split('/'));
    let dirStats;
    try {
      dirStats = lstatSync(absolute);
    } catch {
      return;
    }
    if (!dirStats.isDirectory() || dirStats.isSymbolicLink()) {
      if (dirStats.isSymbolicLink()) symlinkHits += 1;
      return;
    }
    let names: string[];
    try {
      names = readdirSync(absolute).sort();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EACCES' || code === 'EPERM') {
        state.truncated = true;
        addScanDiag(state, 'scan-permission', 1, 'document directory unreadable; that category is unknown, not empty', absolute);
      }
      return;
    }
    for (const name of names) {
      if (isHidden(name)) continue;
      const fileAbs = join(absolute, name);
      let stats;
      try {
        stats = lstatSync(fileAbs);
      } catch {
        continue;
      }
      if (stats.isSymbolicLink()) {
        symlinkHits += 1;
        continue;
      }
      if (!stats.isFile()) continue;
      if (category === 'evidence' && EVIDENCE_SKIP_NAMES.has(name)) continue;
      const lower = name.toLowerCase();
      if (!extensions.some((ext) => lower.endsWith(ext))) continue;
      if (budget.used >= STATUS_SCAN_CAPS.maxDocsPerKind) {
        state.truncated = true;
        addScanDiag(state, 'scan-doc-cap', 1, 'per-kind document cap (' + STATUS_SCAN_CAPS.maxDocsPerKind + ') reached under ' + relDir, relDir);
        break;
      }
      budget.used += 1;
      const relPath = relDir + '/' + name;
      if (!open) {
        collect.docs.push({ category, relPath, text: null, sha256: null, worktreeIds: [worktreeId], notRead: 'evidence content is summarized, not opened' });
        continue;
      }
      if (stats.size > STATUS_SCAN_CAPS.maxFileBytes) {
        collect.oversizedFiles.push({ relPath, worktreeId });
        continue;
      }
      try {
        const text = readFileSync(fileAbs, 'utf8');
        collect.docs.push({ category, relPath, text, sha256: sha256File(text), worktreeIds: [worktreeId], notRead: null });
      } catch {
        collect.docs.push({ category, relPath, text: null, sha256: null, worktreeIds: [worktreeId], notRead: 'file could not be read' });
      }
    }
  };
  readDocsDir(PLANS_REL_POSIX, 'plans', ['.md'], true);
  readDocsDir(REVIEW_REL_POSIX, 'review', ['.md'], true);
  readDocsDir(ARCH_DIR_REL_POSIX, 'architecture', ['.md', '.json'], true);
  readDocsDir(ARCH_DESIGN_REL_POSIX, 'architecture', ['.md'], true);
  for (const relPath of ARCH_ROOT_FILES_POSIX) {
    const fileAbs = join(dir, ...relPath.split('/'));
    let stats;
    try {
      stats = lstatSync(fileAbs);
    } catch {
      continue;
    }
    if (stats.isSymbolicLink()) {
      symlinkHits += 1;
      continue;
    }
    if (!stats.isFile()) continue;
    if (stats.size > STATUS_SCAN_CAPS.maxFileBytes) {
      collect.oversizedFiles.push({ relPath, worktreeId });
      continue;
    }
    try {
      const text = readFileSync(fileAbs, 'utf8');
      collect.docs.push({ category: 'architecture', relPath, text, sha256: sha256File(text), worktreeIds: [worktreeId], notRead: null });
    } catch {
      collect.docs.push({ category: 'architecture', relPath, text: null, sha256: null, worktreeIds: [worktreeId], notRead: 'file could not be read' });
    }
  }
  // FOLLOWUP F3: evidence is scanned recursively one level (evidence/<TASK>/*.md), metadata-only
  // like the flat entries; the per-kind budget is shared so the whole evidence category stays
  // capped at maxDocsPerKind. Deeper paths (.md two or more levels below evidence/) are never
  // listed, and contents are never opened — this also feeds the detail adapter's index.
  const evidenceBudget = { used: 0 };
  readDocsDir(EVIDENCE_REL_POSIX, 'evidence', ['.md', '.json'], false, evidenceBudget);
  const evidenceAbsolute = join(dir, ...EVIDENCE_REL_POSIX.split('/'));
  let evidenceNames: string[] | null = null;
  try {
    evidenceNames = readdirSync(evidenceAbsolute).sort();
  } catch {
    // the flat scan above already reported permission diagnostics for this directory
    evidenceNames = null;
  }
  if (evidenceNames !== null) {
    let evidenceCapHit = false;
    for (const sub of evidenceNames) {
      if (isHidden(sub) || SKIP_DIR_NAMES.has(sub)) continue;
      const subAbsolute = join(evidenceAbsolute, sub);
      let subStats;
      try {
        subStats = lstatSync(subAbsolute);
      } catch {
        continue;
      }
      if (subStats.isSymbolicLink()) {
        symlinkHits += 1;
        continue;
      }
      if (!subStats.isDirectory()) continue;
      let subNames: string[];
      try {
        subNames = readdirSync(subAbsolute).sort();
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'EACCES' || code === 'EPERM') {
          state.truncated = true;
          addScanDiag(state, 'scan-permission', 1, 'evidence subdirectory unreadable; that listing is unknown, not empty', toPosix(subAbsolute));
        }
        continue;
      }
      for (const name of subNames) {
        if (isHidden(name)) continue;
        if (!name.toLowerCase().endsWith('.md')) continue;
        const fileAbs = join(subAbsolute, name);
        let stats;
        try {
          stats = lstatSync(fileAbs);
        } catch {
          continue;
        }
        if (stats.isSymbolicLink()) {
          symlinkHits += 1;
          continue;
        }
        if (!stats.isFile()) continue;
        if (evidenceBudget.used >= STATUS_SCAN_CAPS.maxDocsPerKind) {
          state.truncated = true;
          addScanDiag(state, 'scan-doc-cap', 1, 'per-kind document cap (' + STATUS_SCAN_CAPS.maxDocsPerKind + ') reached under ' + EVIDENCE_REL_POSIX + ' (recursive level)', EVIDENCE_REL_POSIX);
          evidenceCapHit = true;
          break;
        }
        evidenceBudget.used += 1;
        collect.docs.push({
          category: 'evidence',
          relPath: EVIDENCE_REL_POSIX + '/' + sub + '/' + name,
          text: null,
          sha256: null,
          worktreeIds: [worktreeId],
          notRead: 'evidence content is summarized, not opened',
        });
      }
      if (evidenceCapHit) break;
    }
  }
  if (symlinkHits > 0) {
    addScanDiag(state, 'symlink-skipped', symlinkHits, 'symlinked entries inside the allowlisted document directories were skipped, never followed or opened', dir);
  }
}

interface ProbeItem {
  relPath: string;
  text: string | null;
}

/**
 * Read-only git facts for every allowlisted path in one worktree: last-commit/blob binding,
 * dirty/untracked flags and the verified_against resolution + scope comparison. Every judgement
 * based on these facts lives in the shared pure projection (L-002); this function only observes.
 */
function probeWorktreeDocFacts(
  member: ProjectCollect,
  state: ScanState,
  probePathCap: number,
  statusLineCap: number,
): Record<string, DocGitFacts> {
  const out: Record<string, DocGitFacts> = {};
  const head = member.git.head;
  if (head === null) return out;
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  const call = (args: string[], timeoutMs = 5000): { status: number | null; stdout: string } | null => {
    const result = spawnSync('git', ['--no-optional-locks', ...args], { cwd: member.dir, encoding: 'utf8', env, timeout: timeoutMs });
    if (result.error !== undefined) return null;
    return { status: result.status, stdout: result.stdout ?? '' };
  };
  // `-z` keeps every record NUL-terminated and paths raw; `core.quotepath=off` additionally stops
  // git from folding non-ASCII names into octal escapes. Line-based parsing of the quoted form
  // silently loses dirty/untracked non-ASCII paths (PF-OBS-01A3 audit F1).
  const statusRes = call(['-c', 'core.quotepath=off', 'status', '--porcelain', '-z', '-uall']);
  const available = statusRes !== null;
  const dirty = new Set<string>();
  const untracked = new Set<string>();
  // FOLLOWUP F4: exceeding the status line cap used to leave dirty/untracked empty *silently*,
  // which the projection then read as "clean". Instead the worktree is flagged statusTruncated:
  // every dependent freshness fact stays conservatively unknown and a named diagnostic reports it.
  let statusTruncated = false;
  if (statusRes !== null) {
    const records = statusRes.stdout.split('\0');
    if (records.length > 0 && records[records.length - 1] === '') records.pop();
    if (records.length > statusLineCap) {
      statusTruncated = true;
      state.truncated = true;
      addScanDiag(
        state,
        'git-status-cap',
        records.length,
        'git status returned ' + records.length + ' records, above the line cap (' + statusLineCap + '); dirty/untracked detection was skipped; documents in this worktree project as unknown, never as current',
        toPosix(member.dir),
      );
    } else {
      for (let index = 0; index < records.length; index += 1) {
        const record = records[index] ?? '';
        if (record.length < 4) continue;
        const xy = record.slice(0, 2);
        const path = record.slice(3);
        if (xy === '??') untracked.add(path);
        else dirty.add(path);
        // rename/copy entries: the target path is in this record, the source follows in the next one
        if (xy.includes('R') || xy.includes('C')) index += 1;
      }
    }
  }
  const shallowRes = call(['rev-parse', '--is-shallow-repository']);
  const shallow = shallowRes !== null && shallowRes.stdout.trim() === 'true';
  const items: ProbeItem[] = [
    ...member.taskPackages.map((b) => ({ relPath: b.relPath, text: b.text as string | null })),
    ...member.receipts.map((b) => ({ relPath: b.relPath, text: b.text as string | null })),
    ...member.docs.map((d) => ({ relPath: d.relPath, text: d.text })),
  ];
  let probed = 0;
  for (const item of items) {
    if (probed >= probePathCap) break;
    probed += 1;
    const relPath = item.relPath;
    const probe = documentProbe(relPath, item.text);
    const docCommitRes = call(['log', '-1', '--format=%H', '--', relPath]);
    const docCommitLine = docCommitRes !== null && docCommitRes.status === 0 ? (docCommitRes.stdout.trim().split('\n')[0] ?? '') : '';
    const blobHeadRes = call(['rev-parse', '--verify', '--quiet', head + ':' + relPath]);
    const docBlob = blobHeadRes !== null && blobHeadRes.status === 0 ? blobHeadRes.stdout.trim() : '';
    let verifiedCommit: string | null = null;
    if (probe.verifiedAgainst !== null && /^[0-9a-fA-F]{4,40}$/.test(probe.verifiedAgainst)) {
      const rv = call(['rev-parse', '--verify', '--quiet', probe.verifiedAgainst + '^{commit}']);
      if (rv !== null && rv.status === 0 && rv.stdout.trim() !== '') verifiedCommit = rv.stdout.trim();
    }
    let ancestorOfTarget: boolean | null = null;
    let scopeUnchanged: boolean | null = null;
    let existsAtVerified: boolean | null = null;
    let blobAtVerified = '';
    if (verifiedCommit !== null) {
      const bv = call(['rev-parse', '--verify', '--quiet', verifiedCommit + ':' + relPath]);
      if (bv !== null && bv.status === 0 && bv.stdout.trim() !== '') blobAtVerified = bv.stdout.trim();
      existsAtVerified = blobAtVerified !== '';
      if (verifiedCommit === head) {
        ancestorOfTarget = true;
      } else {
        const mb = call(['merge-base', '--is-ancestor', verifiedCommit, head]);
        ancestorOfTarget = mb === null ? null : mb.status === 0 ? true : mb.status === 1 ? false : null;
      }
      const scope = probe.scopePaths.length > 0 ? probe.scopePaths : [relPath];
      const diff = call(['diff', '--quiet', verifiedCommit, head, '--', ...scope], 10000);
      scopeUnchanged = diff === null ? null : diff.status === 0 ? true : diff.status === 1 ? false : null;
    }
    out[member.worktree.worktreeId + '\u0000' + relPath] = {
      targetHead: head,
      docCommit: docCommitLine === '' ? null : docCommitLine,
      docBlob: docBlob === '' ? null : docBlob,
      dirty: dirty.has(relPath),
      untracked: untracked.has(relPath),
      verifiedCommit,
      blobAtVerified: blobAtVerified === '' ? null : blobAtVerified,
      ancestorOfTarget,
      scopeUnchanged,
      existsAtVerified,
      shallow,
      available,
      statusTruncated,
    };
  }
  if (items.length > probed) {
    // FOLLOWUP F4: exceeding the probe cap used to be invisible; now it truncates and reports the
    // number of skipped paths (the unprobed entries themselves already project as unknown facts).
    state.truncated = true;
    addScanDiag(
      state,
      'git-probe-cap',
      items.length - probed,
      'git probe path cap (' + probePathCap + ') reached in this worktree; ' + (items.length - probed) + ' path(s) were not probed and project as unknown, never as current',
      toPosix(member.dir),
    );
  }
  return out;
}

function mergeDocs(primary: DocScanEntry[], extra: DocScanEntry[], worktreeId: string): DocScanEntry[] {
  const byKey = new Map<string, DocScanEntry>();
  for (const d of [...primary, ...extra]) {
    const key = d.relPath + '#' + (d.sha256 ?? d.notRead ?? 'n/a');
    const existing = byKey.get(key);
    if (existing === undefined) {
      byKey.set(key, { ...d, worktreeIds: [...d.worktreeIds] });
      continue;
    }
    if (!existing.worktreeIds.includes(worktreeId)) existing.worktreeIds.push(worktreeId);
  }
  return [...byKey.values()];
}

function mergeBlobs(primary: ContentBlob[], extra: ContentBlob[], worktreeId: string): ContentBlob[] {
  const byKey = new Map<string, ContentBlob>();
  for (const blob of [...primary, ...extra]) {
    const key = blob.relPath + '#' + blob.sha256;
    const existing = byKey.get(key);
    if (existing === undefined) {
      byKey.set(key, { ...blob, worktreeIds: [...blob.worktreeIds] });
      continue;
    }
    if (!existing.worktreeIds.includes(worktreeId)) existing.worktreeIds.push(worktreeId);
  }
  return [...byKey.values()];
}

// ---------------------------------------------------------------------------
// Command entry
// ---------------------------------------------------------------------------

function resolveRoots(cwd: string, roots: readonly string[]): string[] {
  if (roots.length === 0) {
    throw new ProjectStatusInputError(
      'No authorized root given: pass at least one --root=<dir>.',
      'The scan never defaults to the current directory; root must be explicit (PF-OBS-01 red line).',
    );
  }
  const out: string[] = [];
  for (const raw of roots) {
    const absolute = isAbsolute(raw) ? resolve(raw) : resolve(cwd, raw);
    let stats;
    try {
      stats = statSync(absolute);
    } catch {
      throw new ProjectStatusInputError('Root does not exist or is unreadable: ' + absolute, 'Point --root at an existing directory you are authorized to observe.', absolute);
    }
    if (!stats.isDirectory()) {
      throw new ProjectStatusInputError('Root is not a directory: ' + absolute, 'Point --root at a workspace directory that contains project trees.', absolute);
    }
    if (!out.includes(absolute)) out.push(absolute);
  }
  return out;
}

export function buildProjectStatusReport(options: ProjectStatusOptions): ProjectStatusCommandResult {
  const roots = resolveRoots(options.cwd, options.roots);
  const state: ScanState = { scanDiagnostics: [], truncated: false, entries: 0 };
  const candidates: CandidateDir[] = [];
  roots.forEach((root, rootIndex) => {
    candidates.push(...scanRoot(root, rootIndex, state));
  });
  candidates.sort((a, b) => a.rootIndex - b.rootIndex || (a.relPathFromRoot < b.relPathFromRoot ? -1 : a.relPathFromRoot > b.relPathFromRoot ? 1 : 0));

  const collected: ProjectCollect[] = [];
  for (const cand of candidates) {
    const item = collectCandidate(cand, state, options);
    if (item !== null) collected.push(item);
  }

  // Group by git common dir so multi-worktree repos become ONE project with several worktrees.
  const groups: ProjectCollect[][] = [];
  const keyToGroup = new Map<string, number>();
  for (const cand of collected) {
    const key = cand.git.commonDir === null ? null : cand.git.commonDir;
    if (key === null) {
      groups.push([cand]);
      continue;
    }
    const idx = keyToGroup.get(key);
    if (idx === undefined) {
      keyToGroup.set(key, groups.length);
      groups.push([cand]);
    } else {
      groups[idx]?.push(cand);
    }
  }

  let effectiveGroups = groups;
  if (groups.length > STATUS_SCAN_CAPS.maxProjects) {
    effectiveGroups = groups.slice(0, STATUS_SCAN_CAPS.maxProjects);
    state.truncated = true;
    addScanDiag(state, 'scan-project-cap', groups.length - STATUS_SCAN_CAPS.maxProjects, 'project cap (' + STATUS_SCAN_CAPS.maxProjects + ') reached; remaining candidate projects were not opened', null);
  }

  const asOf = new Date().toISOString();
  const projects: ProjectInput[] = effectiveGroups.map((group) => {
    const primary = group[0];
    if (primary === undefined) throw new Error('unreachable empty group');
    const projectId = deriveProjectId(primary.rootIndex, primary.rel || basename(primary.dir));
    const worktrees: WorktreeInput[] = [];
    const ledgerMissingWorktrees: string[] = [];
    const receiptPresence: Record<string, 'present' | 'missing' | 'out-of-scope'> = {};
    let taskPackages: ContentBlob[] = [];
    let receipts: ContentBlob[] = [];
    let ledgers: ContentBlob[] = [];
    let dirsComplete = true;
    const unreadableDirs: Array<{ kind: 'tasks' | 'ledgers'; path: string }> = [];
    const oversizedFiles: Array<{ relPath: string; worktreeId: string }> = [];
    let docs: DocScanEntry[] = [];
    const gitFacts: Record<string, DocGitFacts> = {};
    for (const member of group) {
      worktrees.push({ ...member.worktree });
      if (member.ledgerMissing) ledgerMissingWorktrees.push(member.worktree.worktreeId);
      Object.assign(receiptPresence, checkReceiptPresence(member));
      taskPackages = mergeBlobs(taskPackages, member.taskPackages, member.worktree.worktreeId);
      receipts = mergeBlobs(receipts, member.receipts, member.worktree.worktreeId);
      ledgers = mergeBlobs(ledgers, member.ledgers, member.worktree.worktreeId);
      docs = mergeDocs(docs, member.docs, member.worktree.worktreeId);
      Object.assign(gitFacts, probeWorktreeDocFacts(member, state, options.gitProbePathCap ?? GIT_PROBE_PATH_CAP, options.gitStatusLineCap ?? GIT_STATUS_LINE_CAP));
      dirsComplete = dirsComplete && member.dirsComplete;
      unreadableDirs.push(...member.unreadableDirs);
      oversizedFiles.push(...member.oversizedFiles);
    }
    return {
      projectId,
      name: basename(primary.dir),
      config: primary.config,
      configError: primary.configError,
      configBlob: primary.configBlob,
      primaryWorktreeId: primary.worktree.worktreeId,
      worktrees,
      taskPackages,
      receipts,
      ledgers,
      ledgerMissingWorktrees,
      ledgerReceiptPresence: receiptPresence,
      unreadableDirs,
      oversizedFiles,
      dirsComplete,
      docs,
      gitFacts,
    };
  });
  projects.sort((a, b) => (a.projectId < b.projectId ? -1 : a.projectId > b.projectId ? 1 : 0));

  const envelope = buildProjectStatus({
    asOf,
    roots,
    truncated: state.truncated,
    projects,
    scanDiagnostics: state.scanDiagnostics,
  });

  // Snapshot-bound pagination cursor.
  let nextCursor: string | null = null;
  let offset = 0;
  if (options.cursor !== undefined) {
    const payload = decodeCursor(options.cursor);
    if (payload === null) {
      throw new ProjectStatusInputError('--cursor is malformed.', 'Pass the exact cursor string from a previous run; cursors are opaque.', undefined);
    }
    if (payload.snapshotId !== envelope.snapshotId) {
      throw new ProjectStatusInputError(
        '--cursor was issued for a different snapshot (' + payload.snapshotId + ' vs ' + envelope.snapshotId + '); the inputs changed.',
        'Rerun without --cursor to refresh against the current snapshot.',
        undefined,
      );
    }
    offset = payload.offset;
  }
  const page = envelope.projects.slice(offset, offset + options.limit);
  if (offset + options.limit < envelope.projects.length) {
    nextCursor = encodeCursor({ v: 1, snapshotId: envelope.snapshotId, offset: offset + options.limit });
  }
  const paged: ProjectStatusEnvelope = { ...envelope, projects: page, nextCursor };
  return { envelope: paged, markdown: renderProjectStatusText(paged) };
}

export { PROJECT_STATUS_SCHEMA, STATUS_SCAN_CAPS };
