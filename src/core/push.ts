/**
 * Pure logic for `flow push`: review-pack `as_of` parsing, HEAD matching and the
 * human-readable summary.
 *
 * No disk reads, no git, no printing; validation order, exit codes and IO live in
 * `src/commands/push.ts`.
 *
 * The review pack is produced by `flow review`; `as_of` is the git HEAD at
 * generation time (short SHA or `unknown`). Before pushing we compare it with the
 * current HEAD: only a full SHA or a prefix match is allowed.
 */

/** The `- as_of: <sha|unknown>` line in a review pack; accepts ASCII and full-width colons. */
const REVIEW_AS_OF_PATTERN = /^[ \t]*[-*][ \t]+as_of[ \t]*[：:][ \t]*(\S.*?)[ \t]*$/m;

/** A valid SHA prefix is lowercase hex only (normalize to lowercase when comparing). */
const SHA_PREFIX_PATTERN = /^[0-9a-f]+$/;

/**
 * Read the value of the first `- as_of:` line in a review-pack Markdown file;
 * return null when the line is absent. The value is not validated as a SHA --
 * that is `reviewAsOfMatches`'s job, so the two can report different hints.
 */
export function parseReviewAsOf(text: string): string | null {
  const match = REVIEW_AS_OF_PATTERN.exec(text);
  if (match === null) return null;
  const value = (match[1] ?? '').trim();
  return value === '' ? null : value;
}

/**
 * Whether `asOf` corresponds to the current HEAD: the full SHA or a prefix
 * (case-insensitive). `unknown`, non-hex, empty, or longer than HEAD -> false.
 */
export function reviewAsOfMatches(head: string, asOf: string): boolean {
  const normalizedHead = head.trim().toLowerCase();
  const normalizedAsOf = asOf.trim().toLowerCase();
  if (normalizedHead === '' || normalizedAsOf === '') return false;
  if (!SHA_PREFIX_PATTERN.test(normalizedAsOf)) return false;
  if (normalizedAsOf.length > normalizedHead.length) return false;
  return normalizedHead.startsWith(normalizedAsOf);
}

/** Human-readable short SHA (first 7 characters, consistent with handoff/review). */
export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}
