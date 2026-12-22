/**
 * PF-E1-FOUR-ENTRY-01 shared pure admission decision for the E1-A slice.
 *
 * Pure function only: no file reads, environment, clock, randomness, process
 * launch or network. The caller captures the raw task/book bytes once and
 * passes that same snapshot; entry identity never changes the decision.
 */
import { assertAuthoringDeclaration, validateAuthoring } from './authoring.ts';
import type { TaskPackageAuthoring } from './authoring.ts';
import { canonicalAuthoringTaskBookDigest } from './authoring-source-evidence.ts';

export type E1AdmissionPolicy = 'legacy' | 'authoring';

export type E1AdmissionReason =
  | 'legacy-no-authoring'
  | 'authoring-canonical-verified'
  | 'task-encoding-invalid'
  | 'task-json-invalid'
  | 'task-identity-invalid'
  | 'authoring-declaration-invalid'
  | 'book-encoding-invalid'
  | 'book-missing'
  | 'book-unreadable'
  | 'book-crlf-not-lf'
  | 'book-nul-invalid'
  | 'book-format-invalid'
  | 'book-declaration-missing'
  | 'book-declaration-ambiguous'
  | 'book-declaration-invalid'
  | 'canonical-digest-invalid'
  | 'book-declaration-digest-mismatch'
  | 'task-authoring-digest-mismatch';

export type E1BookAvailability = 'not-required' | 'read' | 'missing' | 'unreadable';

export interface E1AdmissionIdentity {
  id: string;
  planVersion?: number;
}

export interface E1AdmissionInput {
  /** Exact task JSON text captured from the one snapshot for this entry call. */
  taskRaw: string;
  /** Exact paired task-book text; absent/null when no book was read. */
  bookRaw?: string | null;
  bookAvailability?: E1BookAvailability;
  /** Identity derived from the same taskRaw snapshot by the shared loader. */
  identity?: E1AdmissionIdentity;
  /** False when the raw bytes were not valid UTF-8 (decoded by the loader). */
  taskEncodingValid?: boolean;
  bookEncodingValid?: boolean;
}

export interface E1AdmissionDecision {
  allowed: boolean;
  outcome: 'allowed' | 'refused';
  policy: E1AdmissionPolicy;
  /** Stable machine-readable reason code. */
  reason: E1AdmissionReason;
  message: string;
}

function allow(policy: E1AdmissionPolicy, reason: E1AdmissionReason, message: string): E1AdmissionDecision {
  return { allowed: true, outcome: 'allowed', policy, reason, message };
}

function refuse(policy: E1AdmissionPolicy, reason: E1AdmissionReason, message: string): E1AdmissionDecision {
  return { allowed: false, outcome: 'refused', policy, reason, message };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type BookDeclaration = { declared: string } | { reason: E1AdmissionReason };

/**
 * Read the one unambiguous content_sha256 declaration from the leading
 * frontmatter using the same narrow grammar as canonicalAuthoringTaskBookDigest.
 * This does not compute any digest; the canonical digest remains the only hash.
 */
function extractBookDeclaration(book: string): BookDeclaration {
  const lines = book.split('\n');
  const close = lines.indexOf('---', 1);
  if (lines[0] !== '---' || close < 2) return { reason: 'book-format-invalid' };
  const matches: number[] = [];
  for (let i = 1; i < close; i++) {
    if (/^\s*['"]?content_sha256['"]?\s*:/u.test(lines[i]!)) matches.push(i);
  }
  if (matches.length === 0) return { reason: 'book-declaration-missing' };
  if (matches.length > 1) return { reason: 'book-declaration-ambiguous' };
  const line = matches[0]!;
  const match = /^( {2})?content_sha256: ([a-f0-9]{64})$/u.exec(lines[line]!);
  if (match === null) return { reason: 'book-declaration-invalid' };
  if (match[1] !== undefined) {
    const parent = lines.slice(1, line).reverse().find((x) => /^[^ \t#]/u.test(x));
    if (parent !== 'authoring:') return { reason: 'book-declaration-invalid' };
  }
  return { declared: match[2]! };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Decide legacy/authoring admission for one task/book snapshot.
 *
 * - No authoring declaration: legacy allow (parser/warnings/exit codes stay unchanged).
 * - Authoring declaration: reuse validateAuthoring + assertAuthoringDeclaration,
 *   then require the unique book content_sha256 declaration and
 *   task.authoring.content_sha256 to equal canonicalAuthoringTaskBookDigest.
 */
export function decideE1Admission(input: E1AdmissionInput): E1AdmissionDecision {
  if (input.taskEncodingValid === false) {
    return refuse('legacy', 'task-encoding-invalid', 'Task package bytes are not valid strict UTF-8.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.taskRaw);
  } catch (error) {
    return refuse('legacy', 'task-json-invalid', `Task package is not valid JSON: ${errorMessage(error)}`);
  }
  if (!isObject(parsed)) {
    return refuse('legacy', 'task-json-invalid', 'Task package must be a JSON object.');
  }
  if (!Object.hasOwn(parsed, 'authoring')) {
    return allow('legacy', 'legacy-no-authoring', 'No authoring declaration; existing legacy behaviour is unchanged.');
  }

  const rawId = typeof parsed.id === 'string' ? parsed.id : '';
  const rawPlanVersion = typeof parsed.plan_version === 'number' ? parsed.plan_version : undefined;
  if (input.identity !== undefined) {
    const sameId = input.identity.id === rawId;
    const samePlan = input.identity.planVersion === rawPlanVersion;
    if (!sameId || !samePlan) {
      return refuse('authoring', 'task-identity-invalid', `Task package "${rawId}" identity does not match the captured taskRaw snapshot.`);
    }
  }
  if (rawId.trim() === '') {
    return refuse('authoring', 'task-identity-invalid', 'Task package field id must be a non-empty string for an authoring declaration.');
  }

  const context = {
    id: rawId,
    ...(rawPlanVersion !== undefined ? { planVersion: rawPlanVersion } : {}),
  };
  let authoring: TaskPackageAuthoring;
  try {
    const parsedAuthoring = validateAuthoring(parsed.authoring, context);
    if (parsedAuthoring === undefined) {
      return refuse('authoring', 'authoring-declaration-invalid', `Task package "${rawId}" field authoring must be declared.`);
    }
    const confirmed = assertAuthoringDeclaration(parsedAuthoring, context);
    if (confirmed === undefined) {
      return refuse('authoring', 'authoring-declaration-invalid', `Task package "${rawId}" field authoring must be declared.`);
    }
    authoring = confirmed;
  } catch (error) {
    return refuse('authoring', 'authoring-declaration-invalid', errorMessage(error));
  }

  const availability = input.bookAvailability
    ?? (typeof input.bookRaw === 'string' ? 'read' : 'missing');
  if (availability === 'unreadable') {
    return refuse('authoring', 'book-unreadable', `Task package "${rawId}" declares authoring but its paired task book is unreadable.`);
  }
  if (availability !== 'read' || typeof input.bookRaw !== 'string') {
    return refuse('authoring', 'book-missing', `Task package "${rawId}" declares authoring but no paired task book was found.`);
  }
  const bookRaw = input.bookRaw;
  if (input.bookEncodingValid === false) {
    return refuse('authoring', 'book-encoding-invalid', `Task package "${rawId}" paired task book is not valid strict UTF-8.`);
  }
  if (bookRaw.includes('\r')) {
    return refuse('authoring', 'book-crlf-not-lf', `Task package "${rawId}" paired task book is not strict LF text (CR present).`);
  }
  if (bookRaw.includes('\0')) {
    return refuse('authoring', 'book-nul-invalid', `Task package "${rawId}" paired task book contains NUL.`);
  }
  const declaration = extractBookDeclaration(bookRaw);
  if ('reason' in declaration) {
    return refuse('authoring', declaration.reason, `Task package "${rawId}" paired task book has no valid unique content_sha256 frontmatter declaration.`);
  }

  let digest: string;
  try {
    digest = canonicalAuthoringTaskBookDigest(input.taskRaw, bookRaw);
  } catch (error) {
    return refuse('authoring', 'canonical-digest-invalid', `Task package "${rawId}" task/book pair failed canonicalAuthoringTaskBookDigest validation: ${errorMessage(error)}`);
  }
  if (digest !== declaration.declared) {
    return refuse('authoring', 'book-declaration-digest-mismatch', `Task package "${rawId}" paired task book frontmatter content_sha256 does not match canonicalAuthoringTaskBookDigest.`);
  }
  if (digest !== authoring.contentSha256) {
    return refuse('authoring', 'task-authoring-digest-mismatch', `Task package "${rawId}" authoring.content_sha256 does not match canonicalAuthoringTaskBookDigest.`);
  }
  return allow('authoring', 'authoring-canonical-verified', `Task package "${rawId}" task package and paired task book canonical digest verified.`);
}
