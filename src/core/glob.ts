/**
 * The one path-declaration matcher, shared by check-return rules (`src/core/rules.ts`)
 * and the delivery commit scope check (`src/core/delivery.ts`). PF-EFF-03 replaced the
 * old general glob engine and the private delivery matcher with this single source of truth.
 *
 * Supported declarations (exact semantics, no regex wildcards beyond the four forms):
 * - an exact path: `src/core/glob.ts`
 * - a recursive directory: `src/**` (the directory itself and everything below it)
 * - direct children: `src/*` (one level below `src/`, never deeper)
 * - a segment suffix: `src/config*` (a `*` at the very end; it does not cross `/`)
 *
 * Any other form — a middle wildcard (`tool*.ts`, `src/*.ts`,
 * `sql/*_validation_trials.sql`), an embedded double-star segment (star-star between
 * slashes), a bare double-star, or a `?` — is unsupported. Matching one is an error
 * that names the declaration verbatim; it is never silently treated as an exact path
 * or a prefix. Pure functions, no filesystem access.
 */

/** Normalize a declared path: strip `./`, fold empty segments, resolve `.` / `..` literally. */
export function normalizePath(input: string): string {
  const trimmed = input.trim();
  if (trimmed === '') return '';

  const replaced = trimmed.replace(/\\/g, '/');
  const absolute = replaced.startsWith('/');
  const segments: string[] = [];

  for (const segment of replaced.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length > 0 && segments[segments.length - 1] !== '..') segments.pop();
      else if (!absolute) segments.push('..');
      continue;
    }
    segments.push(segment);
  }

  const body = segments.join('/');
  return absolute ? `/${body}` : body;
}

export type PathDeclarationKind = 'exact' | 'recursive' | 'children' | 'suffix' | 'unsupported';

/** Thrown when a declaration form this matcher does not support reaches it. */
export class UnsupportedPathDeclarationError extends Error {
  constructor(declaration: string) {
    super(
      `Unsupported path declaration \`${declaration}\`: ` +
        `supported forms are an exact path, \`<dir>/**\`, \`<dir>/*\` and a trailing \`*\` ` +
        `(a middle wildcard such as \`tool*.ts\` is never matched silently).`,
    );
    this.name = 'UnsupportedPathDeclarationError';
  }
}

const WILDCARD = /[*?]/;

/** Classify one declaration; `unsupported` covers every form outside the four above. */
export function classifyPathDeclaration(declaration: string): PathDeclarationKind {
  const normalized = normalizePath(declaration);
  if (normalized === '') return 'unsupported';
  if (!WILDCARD.test(normalized)) return 'exact';
  if (normalized.endsWith('/**')) {
    const base = normalized.slice(0, -3);
    return base !== '' && !WILDCARD.test(base) ? 'recursive' : 'unsupported';
  }
  if (normalized.endsWith('/*')) {
    const base = normalized.slice(0, -2);
    return base !== '' && !WILDCARD.test(base) ? 'children' : 'unsupported';
  }
  if (normalized.endsWith('*')) {
    const base = normalized.slice(0, -1);
    return !WILDCARD.test(base) ? 'suffix' : 'unsupported';
  }
  return 'unsupported';
}

export function isSupportedPathDeclaration(declaration: string): boolean {
  return classifyPathDeclaration(declaration) !== 'unsupported';
}

/** All declarations that are not one of the four supported forms, verbatim and in order. */
export function findUnsupportedPathDeclarations(declarations: readonly string[]): string[] {
  return declarations.filter((declaration) => classifyPathDeclaration(declaration) === 'unsupported');
}

/**
 * One error sentence naming every offending declaration verbatim, shared by the
 * command-layer preflights (`run`, `dispatch`, `check-return`) so an unsupported
 * form is rejected before any git or executor call at all entry points.
 */
export function unsupportedPathDeclarationsMessage(
  entries: ReadonlyArray<{ where: string; declaration: string }>,
): string {
  const list = entries.map((entry) => `${entry.where}: \`${entry.declaration}\``).join(', ');
  return (
    `Unsupported path declaration(s) — ${list}. ` +
    'Supported forms are an exact path, `<dir>/**`, `<dir>/*` and a trailing `*` ' +
    '(a middle wildcard such as `tool*.ts` is never matched silently); ' +
    'the command stopped before any git or executor call.'
  );
}

/**
 * The single matcher. `declaration` must be one supported form; anything else throws
 * `UnsupportedPathDeclarationError` naming the declaration. `filePath` is matched literally
 * after normalization (a real path may contain characters like `?` without being a pattern).
 */
export function matchPathDeclaration(declaration: string, filePath: string): boolean {
  const kind = classifyPathDeclaration(declaration);
  if (kind === 'unsupported') throw new UnsupportedPathDeclarationError(declaration);

  const normalized = normalizePath(declaration);
  const input = normalizePath(filePath);
  if (input === '') return false;

  if (kind === 'exact') return input === normalized;
  if (kind === 'recursive') {
    const base = normalized.slice(0, -3);
    return input === base || input.startsWith(`${base}/`);
  }
  if (kind === 'children') {
    const base = normalized.slice(0, -2);
    return input.startsWith(`${base}/`) && !input.slice(base.length + 1).includes('/');
  }
  // suffix: the star stands inside the last segment only (it does not cross `/`).
  const base = normalized.slice(0, -1);
  const boundary = base.lastIndexOf('/');
  const baseDir = boundary === -1 ? '' : base.slice(0, boundary);
  const baseSegment = base.slice(boundary + 1);
  const inputBoundary = input.lastIndexOf('/');
  const inputDir = inputBoundary === -1 ? '' : input.slice(0, inputBoundary);
  return inputDir === baseDir && input.slice(inputBoundary + 1).startsWith(baseSegment);
}

/** True when any supported declaration covers `filePath`; throws on the first unsupported one. */
export function matchesAny(declarations: readonly string[], filePath: string): boolean {
  return declarations.some((declaration) => matchPathDeclaration(declaration, filePath));
}
