/**
 * Optional `authoring` drafting-source contract (PF-AUTHOR-01A).
 *
 * Pure functions: no file reads, printing or exits. Shape parsing and semantic validation live here so
 * `src/core/task-package.ts` (the one shared parser) and the `brief` / `dispatch` / `run` entry points
 * cannot drift.
 *
 * 01A validates shape and package-internal consistency only. It never reads an exported original,
 * never recomputes `content_sha256` and therefore proves neither provenance nor identity; forcing a
 * missing declaration on commands, original verification and digest recomputation belong to
 * PF-AUTHOR-01B.
 *
 * Legacy packages without `authoring` keep their exact parse/warning/render behavior: every caller in
 * 01A passes `requireDeclaration: false`.
 */

export interface TaskPackageAuthoringWaiver {
  approvalRef: string;
  reason: string;
  substitute: string;
}

export interface TaskPackageAuthoring {
  seat: string;
  outputRef: string;
  contentSha256: string;
  waiver?: TaskPackageAuthoringWaiver;
}

/** One authoring contract violation; `field` is the `authoring.*` path the message already names. */
export class AuthoringError extends Error {
  readonly field: string;

  constructor(message: string, field: string) {
    super(message);
    this.name = 'AuthoringError';
    this.field = field;
  }
}

export interface AuthoringContext {
  /** Task package id; `output_ref` must bind its second segment to this value. */
  id: string;
  /** Task package `plan_version` when it is a finite number; `output_ref` binds its `v<n>` segment. */
  planVersion?: number;
  /** True when the package must carry an authoring declaration (PF-AUTHOR-01B; 01A tests only). */
  requireDeclaration?: boolean;
}

type JsonObject = Record<string, unknown>;

const ASTRA_SEAT = 'Astra';
const SHA256_LOWER_HEX = /^[a-f0-9]{64}$/u;
const OUTPUT_REF_VERSION = /^v([1-9][0-9]*)$/u;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function has(record: JsonObject, key: string): boolean {
  return Object.hasOwn(record, key);
}

function fail(context: AuthoringContext, field: string, detail: string): never {
  throw new AuthoringError(`Task package "${context.id}" field ${field} ${detail}`, field);
}

/** Non-empty string with the raw value preserved: equality rules below are literal, not trimmed. */
function requireNonEmptyString(value: unknown, field: string, context: AuthoringContext): string {
  if (typeof value !== 'string') fail(context, field, 'must be a string.');
  if (value.trim() === '') fail(context, field, 'must be a non-empty string.');
  return value;
}

function requireSha256(value: unknown, field: string, context: AuthoringContext): string {
  if (typeof value !== 'string' || !SHA256_LOWER_HEX.test(value)) {
    fail(context, field, 'must be 64 lowercase hexadecimal characters.');
  }
  return value;
}

function requireObject(value: unknown, field: string, context: AuthoringContext): JsonObject {
  if (!isObject(value)) fail(context, field, 'must be an object (not an array or null).');
  return value;
}

/**
 * Parse the raw `authoring` value: optional top-level object, required non-empty `seat` / `output_ref` /
 * `content_sha256` strings, `content_sha256` as 64 lowercase hex, and an optional `waiver` object whose
 * `approval_ref` / `reason` / `substitute` are non-empty strings. Every error names `authoring.<field>`.
 */
export function parseAuthoringShape(value: unknown, context: AuthoringContext): TaskPackageAuthoring {
  const record = requireObject(value, 'authoring', context);
  const seat = requireNonEmptyString(record.seat, 'authoring.seat', context);
  const outputRef = requireNonEmptyString(record.output_ref, 'authoring.output_ref', context);
  const contentSha256 = requireSha256(record.content_sha256, 'authoring.content_sha256', context);

  const authoring: TaskPackageAuthoring = { seat, outputRef, contentSha256 };
  if (has(record, 'waiver')) {
    const waiver = requireObject(record.waiver, 'authoring.waiver', context);
    authoring.waiver = {
      approvalRef: requireNonEmptyString(waiver.approval_ref, 'authoring.waiver.approval_ref', context),
      reason: requireNonEmptyString(waiver.reason, 'authoring.waiver.reason', context),
      substitute: requireNonEmptyString(waiver.substitute, 'authoring.waiver.substitute', context),
    };
  }
  return authoring;
}

function requireOutputRef(authoring: TaskPackageAuthoring, context: AuthoringContext): void {
  const field = 'authoring.output_ref';
  const outputRef = authoring.outputRef;

  if (outputRef.includes('\0')) fail(context, field, 'must not contain NUL.');
  if (outputRef.startsWith('/') || /^[A-Za-z]:/u.test(outputRef)) {
    fail(context, field, 'must be a relative reference, not an absolute path.');
  }

  const segments = outputRef.split('/');
  if (segments.length !== 3) {
    fail(context, field, 'must be exactly three slash-separated segments "<session>/<id>/v<positive integer>".');
  }
  const [session, idSegment, versionSegment] = segments as [string, string, string];

  if (session === '' || session === '.' || session.includes('..')) {
    fail(context, field, `first segment "${session}" must be a safe single segment without "/", ".." or NUL.`);
  }
  if (idSegment !== context.id) {
    fail(context, field, `second segment "${idSegment}" must equal task package id "${context.id}".`);
  }

  const planVersion = context.planVersion;
  if (typeof planVersion !== 'number' || !Number.isInteger(planVersion) || planVersion <= 0) {
    fail(context, field, 'requires task package plan_version to be a positive integer.');
  }
  const match = OUTPUT_REF_VERSION.exec(versionSegment);
  if (match === null || Number(match[1]) !== planVersion) {
    fail(context, field, `third segment "${versionSegment}" must equal v<plan_version> ("v${planVersion}").`);
  }
}

/**
 * The one semantic check shared by the parser and the three entry points.
 *
 * - `authoring` absent: with `requireDeclaration: false` (01A) returns `undefined` and changes nothing;
 *   with `true` rejects, naming the missing `authoring` field (PF-AUTHOR-01B branch, tested at pure-function level).
 * - `authoring` present: `seat` must be exactly `"Astra"` or exactly equal `waiver.substitute`; `output_ref` must
 *   be `<session>/<package id>/v<plan_version>` with a safe single-segment session; `content_sha256` keeps its shape.
 *   An unused waiver on an Astra seat is legal.
 *
 * This function takes the already-parsed declaration, so every caller judges the same snapshot.
 */
export function assertAuthoringDeclaration(
  authoring: TaskPackageAuthoring | undefined,
  context: AuthoringContext,
): TaskPackageAuthoring | undefined {
  if (authoring === undefined) {
    if (context.requireDeclaration === true) {
      fail(
        context,
        'authoring',
        'is required: this package must declare its drafting seat, output_ref and content_sha256.',
      );
    }
    return undefined;
  }

  if (authoring.seat !== ASTRA_SEAT) {
    const substitute = authoring.waiver?.substitute;
    if (substitute === undefined) {
      fail(
        context,
        'authoring.seat',
        `must be "${ASTRA_SEAT}" or be covered by authoring.waiver.substitute (got "${authoring.seat}").`,
      );
    }
    if (substitute !== authoring.seat) {
      fail(
        context,
        'authoring.seat',
        `"${authoring.seat}" must literally equal authoring.waiver.substitute "${substitute}".`,
      );
    }
  }

  requireOutputRef(authoring, context);
  requireSha256(authoring.contentSha256, 'authoring.content_sha256', context);
  return authoring;
}

/**
 * Shape + semantics in one call for a raw `authoring` value; used by the shared task-package parser so
 * shape and semantic failures both surface before experience/path/other fields and name `authoring.*`.
 */
export function validateAuthoring(
  value: unknown,
  context: AuthoringContext,
): TaskPackageAuthoring | undefined {
  if (value === undefined) return assertAuthoringDeclaration(undefined, context);
  return assertAuthoringDeclaration(parseAuthoringShape(value, context), context);
}
