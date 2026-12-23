/**
 * Pure/read-only helpers for the offline dual-seat workflow MVP.
 *
 * This module owns the plan contract, path containment helpers, local git probes,
 * protected-file snapshots and review-conclusion parsing. It starts no process other
 * than local `git` reads/clones used by the caller; it never calls a model or network.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const DUAL_SEAT_PLAN_KIND = 'project-flow-dual-seat-plan';
export const DUAL_SEAT_STATE_KIND = 'project-flow-dual-seat-state';
export const DUAL_SEAT_BASELINE_KIND = 'project-flow-dual-seat-baseline';
export const DUAL_SEAT_REVIEW_DECISIONS = ['ACCEPTED_WITH_LIMITATION', 'CHANGES_REQUESTED', 'BLOCKED'] as const;
export type DualSeatReviewDecision = (typeof DUAL_SEAT_REVIEW_DECISIONS)[number];

/** Stable machine-readable codes used by `flow dual-seat run/status` error envelopes and state.json. */
export const DUAL_SEAT_CODES = {
  usage: 'usage',
  unknownSubcommand: 'unknown_subcommand',
  invalidPlanJson: 'invalid_plan_json',
  invalidPlan: 'invalid_plan',
  stateNotFound: 'state_not_found',
  stateInvalid: 'state_invalid',
  stateDirExists: 'state_dir_exists',
  stateDirInsideWorkdir: 'state_dir_inside_workdir',
  builderWorkdirMissing: 'builder_workdir_missing',
  builderWorkdirNotDirectory: 'builder_workdir_not_directory',
  builderWorkdirNotGit: 'builder_workdir_not_git',
  builderWorkdirRootMismatch: 'builder_workdir_root_mismatch',
  builderWorkdirDirty: 'builder_workdir_dirty',
  builderHeadInvalid: 'builder_head_invalid',
  builderHeadMismatch: 'builder_head_mismatch',
  builderTaskInvalid: 'builder_task_invalid',
  reviewerTaskInvalid: 'reviewer_task_invalid',
  builderRoleInvalid: 'builder_role_invalid',
  reviewerRoleInvalid: 'reviewer_role_invalid',
  taskIdNotDistinct: 'task_id_not_distinct',
  reviewerWorkdirExists: 'reviewer_workdir_exists',
  reviewerWorkdirParentMissing: 'reviewer_workdir_parent_missing',
  workdirOverlap: 'workdir_overlap',
  builderRunError: 'builder_run_error',
  builderNotDelivered: 'builder_not_delivered',
  builderWorkdirNotClean: 'builder_workdir_not_clean',
  builderHeadNotAdvanced: 'builder_head_not_advanced',
  builderHeadNotDescendant: 'builder_head_not_descendant',
  builderWorkdirMutated: 'builder_workdir_mutated',
  builderArtifactMutated: 'builder_artifact_mutated',
  reviewerCloneFailed: 'reviewer_clone_failed',
  reviewerCloneHeadMismatch: 'reviewer_clone_head_mismatch',
  reviewerGitIsolationFailed: 'reviewer_git_isolation_failed',
  reviewerRunError: 'reviewer_run_error',
  reviewerReadonlyGate: 'reviewer_readonly_gate',
  reviewerNotDelivered: 'reviewer_not_delivered',
  reviewerBoundaryViolation: 'reviewer_boundary_violation',
  reviewerHeadChanged: 'reviewer_head_changed',
  reviewConclusionInvalid: 'review_conclusion_invalid',
  seatIdentityInvalid: 'seat_identity_invalid',
  duplicateRunId: 'duplicate_run_id',
  internalError: 'internal_error',
} as const;

export class DualSeatInputError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'DualSeatInputError';
    this.code = code;
  }
}

export interface DualSeatSeatPlan {
  seatId: string;
  workdir: string;
  taskPath: string;
  bookPath: string;
}

export interface DualSeatPlan {
  schemaVersion: 1;
  kind: typeof DUAL_SEAT_PLAN_KIND;
  workflowId: string;
  baseSha: string;
  builder: DualSeatSeatPlan;
  reviewer: DualSeatSeatPlan;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function planError(message: string): DualSeatInputError {
  return new DualSeatInputError(DUAL_SEAT_CODES.invalidPlan, message);
}

function exactKeys(value: unknown, expected: readonly string[], where: string): Record<string, unknown> {
  if (!isRecord(value)) throw planError(`${where} must be a JSON object`);
  const actual = Object.keys(value);
  const missing = expected.filter((key) => !Object.hasOwn(value, key));
  if (missing.length > 0) throw planError(`${where} is missing required field(s): ${missing.join(', ')}`);
  const unknown = actual.filter((key) => !expected.includes(key));
  if (unknown.length > 0) throw planError(`${where} contains unknown field(s): ${unknown.join(', ')}`);
  return value;
}

function nonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw planError(`${field} must be a non-empty string`);
  return value;
}

function absolutePath(value: unknown, field: string): string {
  const text = nonEmptyString(value, field);
  if (text.includes('\u0000') || !isAbsolute(text)) throw planError(`${field} must be an absolute path`);
  return text;
}

function existingRegularFile(value: unknown, field: string): string {
  const absolute = absolutePath(value, field);
  let stat;
  try {
    stat = lstatSync(absolute);
  } catch {
    throw planError(`${field} must be an existing regular file`);
  }
  if (!stat.isFile()) throw planError(`${field} must be an existing regular file`);
  return absolute;
}

function parseSeatPlan(value: unknown, side: 'builder' | 'reviewer'): DualSeatSeatPlan {
  const seat = exactKeys(value, ['seatId', 'workdir', 'taskPath', 'bookPath'], side);
  return {
    seatId: nonEmptyString(seat.seatId, `${side}.seatId`),
    workdir: absolutePath(seat.workdir, `${side}.workdir`),
    taskPath: existingRegularFile(seat.taskPath, `${side}.taskPath`),
    bookPath: existingRegularFile(seat.bookPath, `${side}.bookPath`),
  };
}

/** Validate the explicit schemaVersion=1 plan document. Pure apart from lstat of task/book files. */
export function parseDualSeatPlan(text: string): DualSeatPlan {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch (error) {
    throw new DualSeatInputError(
      DUAL_SEAT_CODES.invalidPlanJson,
      `plan is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const top = exactKeys(raw, ['schemaVersion', 'kind', 'workflowId', 'baseSha', 'builder', 'reviewer'], 'plan');
  if (top.schemaVersion !== 1) throw planError('schemaVersion must be 1');
  if (top.kind !== DUAL_SEAT_PLAN_KIND) throw planError(`kind must be ${DUAL_SEAT_PLAN_KIND}`);
  const workflowId = nonEmptyString(top.workflowId, 'workflowId');
  if (typeof top.baseSha !== 'string' || !/^[0-9a-f]{40}$/.test(top.baseSha)) {
    throw planError('baseSha must be exactly 40 lowercase hex characters');
  }
  const builder = parseSeatPlan(top.builder, 'builder');
  const reviewer = parseSeatPlan(top.reviewer, 'reviewer');
  if (builder.seatId === reviewer.seatId || builder.seatId.trim() === reviewer.seatId.trim()) {
    throw planError('builder.seatId and reviewer.seatId must be distinct');
  }
  return { schemaVersion: 1, kind: DUAL_SEAT_PLAN_KIND, workflowId, baseSha: top.baseSha, builder, reviewer };
}

export function safeLstat(target: string): Stats | null {
  try {
    return lstatSync(target);
  } catch {
    return null;
  }
}

/** Resolve symlinks for the existing prefix of a possibly-not-yet-existing path. */
export function canonicalizePath(target: string): string {
  const absolute = resolve(target);
  const tail: string[] = [];
  let current = absolute;
  for (;;) {
    try {
      const real = realpathSync(current);
      return tail.length === 0 ? real : join(real, ...tail.reverse());
    } catch {
      const parent = dirname(current);
      if (parent === current) return absolute;
      tail.push(basename(current));
      current = parent;
    }
  }
}

export function isWithinOrEqual(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

export function sha256Bytes(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export function sha256FileOrNull(path: string): string | null {
  try {
    return sha256Bytes(readFileSync(path));
  } catch {
    return null;
  }
}

// --- local git probes -------------------------------------------------------

export interface GitRunResult {
  ok: boolean;
  status: number | null;
  stdout: string;
  stderr: string;
}

export function gitRun(
  cwd: string,
  args: readonly string[],
  extraEnv: Record<string, string> = {},
): GitRunResult {
  const result = spawnSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', ...extraEnv },
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    ok: result.error === undefined && result.status === 0,
    status: result.status,
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
    stderr: typeof result.stderr === 'string' ? result.stderr : '',
  };
}

export function gitOut(cwd: string, args: readonly string[]): string | null {
  const result = gitRun(cwd, args);
  return result.ok ? result.stdout.trim() : null;
}

export function gitWorktreeRootOf(workdir: string): string | null {
  const top = gitOut(workdir, ['rev-parse', '--show-toplevel']);
  if (top === null || top === '') return null;
  try {
    return realpathSync(top);
  } catch {
    return canonicalizePath(top);
  }
}

export function gitCommonDirOf(workdir: string): string | null {
  const out = gitOut(workdir, ['rev-parse', '--git-common-dir']);
  if (out === null || out === '') return null;
  const absolute = resolve(workdir, out);
  try {
    return realpathSync(absolute);
  } catch {
    return canonicalizePath(absolute);
  }
}

export function gitHeadOf(workdir: string): string | null {
  const out = gitOut(workdir, ['rev-parse', '--verify', '--quiet', 'HEAD']);
  if (out === null || !/^[0-9a-f]{40,64}$/.test(out)) return null;
  return out;
}

export function gitWorktreeClean(workdir: string): boolean {
  const result = gitRun(workdir, ['status', '--porcelain=v1', '--untracked-files=all']);
  return result.ok && result.stdout.trim() === '';
}

export function gitIsAncestor(workdir: string, ancestor: string, descendant: string): boolean {
  return gitRun(workdir, ['merge-base', '--is-ancestor', ancestor, descendant]).ok;
}

// --- protected-file snapshots -----------------------------------------------

export interface SnapshotEntry {
  kind: 'file' | 'symlink' | 'other';
  sha256: string | null;
}

export type WorktreeSnapshot = Record<string, SnapshotEntry>;

/** Content snapshot of every entry under root except the top-level .git directory. Symlinks are not followed. */
export function snapshotWorktree(root: string): WorktreeSnapshot {
  const snapshot: WorktreeSnapshot = {};
  const walk = (dir: string, relBase: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (relBase === '' && entry.name === '.git') continue;
      const absolute = join(dir, entry.name);
      const rel = relBase === '' ? entry.name : `${relBase}/${entry.name}`;
      const stat = lstatSync(absolute);
      if (stat.isSymbolicLink()) {
        let target = '';
        try {
          target = readlinkSync(absolute);
        } catch {
          target = '';
        }
        snapshot[rel] = { kind: 'symlink', sha256: sha256Bytes(Buffer.from(target, 'utf8')) };
      } else if (stat.isDirectory()) {
        walk(absolute, rel);
      } else if (stat.isFile()) {
        snapshot[rel] = { kind: 'file', sha256: sha256Bytes(readFileSync(absolute)) };
      } else {
        snapshot[rel] = { kind: 'other', sha256: null };
      }
    }
  };
  walk(root, '');
  return snapshot;
}

export function snapshotDigest(snapshot: WorktreeSnapshot): string {
  const canonical = Object.keys(snapshot).sort().map((path) => [path, snapshot[path]?.kind ?? '', snapshot[path]?.sha256 ?? null]);
  return sha256Bytes(Buffer.from(JSON.stringify(canonical), 'utf8'));
}

export interface SnapshotChange {
  path: string;
  change: 'added' | 'modified' | 'deleted';
}

export function diffSnapshots(before: WorktreeSnapshot, after: WorktreeSnapshot): SnapshotChange[] {
  const paths = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes: SnapshotChange[] = [];
  for (const path of [...paths].sort()) {
    const left = before[path];
    const right = after[path];
    if (left === undefined && right !== undefined) changes.push({ path, change: 'added' });
    else if (left !== undefined && right === undefined) changes.push({ path, change: 'deleted' });
    else if (left !== undefined && right !== undefined && (left.kind !== right.kind || left.sha256 !== right.sha256)) {
      changes.push({ path, change: 'modified' });
    }
  }
  return changes;
}

// --- review conclusion ------------------------------------------------------

export type ReviewConclusionParse = { ok: true; decision: DualSeatReviewDecision } | { ok: false; message: string };

const HEADING_RE = /^##\s+Review conclusion\b(.*)$/u;
const TOKEN_RE = /\b(ACCEPTED_WITH_LIMITATION|CHANGES_REQUESTED|BLOCKED)\b/gu;

/**
 * The review conclusion is the first line or the next line of the `## Review conclusion` section.
 * Only the three dual-seat decisions are legal; bare ACCEPTED is intentionally not one of them.
 */
export function parseReviewConclusion(receiptText: string): ReviewConclusionParse {
  const lines = receiptText.split(/\r?\n/u);
  const headings: Array<{ index: number; trailing: string }> = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = HEADING_RE.exec((lines[index] ?? '').trim());
    if (match !== null) headings.push({ index, trailing: (match[1] ?? '').trim() });
  }
  if (headings.length === 0) return { ok: false, message: 'receipt has no ## Review conclusion section' };
  if (headings.length > 1) return { ok: false, message: 'receipt has more than one ## Review conclusion section' };
  const heading = headings[0] as { index: number; trailing: string };
  let candidate = heading.trailing.replace(/^[:：-]\s*/u, '').trim();
  if (candidate === '') {
    for (let index = heading.index + 1; index < lines.length; index += 1) {
      const line = (lines[index] ?? '').trim();
      if (line !== '') {
        candidate = line;
        break;
      }
    }
  }
  if (candidate === '') return { ok: false, message: '## Review conclusion section is empty' };
  const normalized = candidate.replace(/^[\s*_`>"'“”‘’]+/u, '');
  const tokens = [...new Set([...normalized.matchAll(TOKEN_RE)].map((match) => match[1]))];
  if (tokens.length !== 1) {
    return {
      ok: false,
      message: `## Review conclusion must begin with exactly one of ACCEPTED_WITH_LIMITATION, CHANGES_REQUESTED, BLOCKED; got: ${candidate.slice(0, 120)}`,
    };
  }
  const token = tokens[0] as DualSeatReviewDecision;
  if (!normalized.startsWith(token)) {
    return {
      ok: false,
      message: `## Review conclusion must begin with the decision token; got: ${candidate.slice(0, 120)}`,
    };
  }
  return { ok: true, decision: token };
}

export function isDualSeatReviewDecision(value: unknown): value is DualSeatReviewDecision {
  return typeof value === 'string' && (DUAL_SEAT_REVIEW_DECISIONS as readonly string[]).includes(value);
}
