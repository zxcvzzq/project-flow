/**
 * Shared predicates for experience records. Pure functions: no file IO, no
 * printing, no exits.
 *
 * Both entry points share one decision so two copies cannot drift:
 * `brief` and `check-return` both pass the shared parser's `TaskPackageCommon.experience`
 * (see `src/core/task-package.ts`); `dispatch` reaches it through `parseBriefTaskPackage`.
 *
 * `hasExperienceClosure` and `hasStartedDiscoveryRecord` are the receipt-side shared decisions
 * used by `check-return`'s EXP-01 warning, kept here so they stay aligned with `lesson add`'s
 * six-field parsing.
 */

import { LESSON_FIELDS } from './lesson.ts';
import type { LessonField } from './lesson.ts';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Whether the task package records a two-ledger experience search.
 *
 * Any non-empty `candidates` / `rejected` / `added` array, or a non-blank
 * `note` string, counts as searched (even when every candidate was rejected).
 * A non-object, array, empty array or blank note counts as missing; this only
 * produces a warning and never changes findings.
 */
export function hasExperienceRecord(experience: unknown): boolean {
  if (!isObject(experience)) return false;
  for (const key of ['candidates', 'rejected', 'added'] as const) {
    const value = experience[key];
    if (Array.isArray(value) && value.length > 0) return true;
  }
  const note = experience.note;
  return typeof note === 'string' && note.trim() !== '';
}

/** Lines with content after stripping list markers, headings and trailing punctuation (same "no update" rule as `lesson add`). */
function meaningfulLines(content: string): string[] {
  const lines: string[] = [];
  for (const raw of content.split(/\r?\n/)) {
    let line = raw.trim();
    if (line === '') continue;
    if (/^#{1,6}\s/.test(line)) continue;
    line = line.replace(/^[-*+]\s+/, '').trim();
    line = line.replace(/[。．.;；!！]+$/, '').trim();
    if (line !== '') lines.push(line);
  }
  return lines;
}

const NO_UPDATE_TEXTS = new Set(['无', '无新增', '无新增经验']);

/**
 * Whether `## 本次发现` explicitly says there is nothing new.
 *
 * Same rule as `lesson add`: after stripping whitespace, list markers and
 * trailing punctuation exactly one line remains, and it is `无` / `无新增` /
 * `无新增经验` or starts with `无新增`.
 */
export function isNoDiscoveryContent(content: string): boolean {
  const lines = meaningfulLines(content);
  if (lines.length !== 1) return false;
  const line = lines[0] ?? '';
  return NO_UPDATE_TEXTS.has(line) || line.startsWith('无新增');
}

/** Six-field line: must start with `-`, allow a full-width or ASCII colon after the label, and carry a non-empty value. */
const DISCOVERY_FIELD_LINE = /^\s*-\s+([^：:\n]+?)\s*[：:]\s*(.*)$/;

/**
 * Check `## 本次发现` against the `lesson add` six-field format and return the
 * missing fields in `LESSON_FIELDS` order.
 *
 * Only one `-`-prefixed `- field: value` line per field counts; numbered
 * lists, missing list markers and empty values all count as missing. A repeated
 * field keeps its first non-empty value, same as `lesson add`.
 */
export function missingDiscoveryFields(content: string): LessonField[] {
  const seen = new Set<LessonField>();
  for (const line of content.split(/\r?\n/)) {
    const match = DISCOVERY_FIELD_LINE.exec(line);
    if (match === null) continue;
    const label = (match[1] ?? '').trim() as LessonField;
    if (!LESSON_FIELDS.includes(label)) continue;
    if ((match[2] ?? '').trim() === '') continue;
    seen.add(label);
  }
  return LESSON_FIELDS.filter((field) => !seen.has(field));
}

/**
 * Source ID accepted in an experience disposition line: `OP-` / `L-` / `KIT-` / `GEN-` and the
 * starter-kit full form `LESSON-GEN-`, each followed by a non-empty alphanumeric suffix. The
 * leading boundary rejects IDs embedded in a dirty word (`NULL-001`, `XL-001`); a following Han
 * character rejects an ID glued into Chinese prose (`L-001脏词`). A bare prefix (`L-`) never matches.
 */
const SOURCE_ID_IN_LINE =
  /(?:^|[^A-Za-z0-9_-])((?:LESSON-GEN|OP|L|KIT|GEN)-[A-Za-z0-9][A-Za-z0-9_-]*)/gu;

/** Clear disposition action; `未采纳` is listed first so it is never reduced to a `采纳` substring. */
const DISPOSITION_ACTION = /未采纳|采纳/;

function lineHasFullSourceId(line: string): boolean {
  for (const match of line.matchAll(SOURCE_ID_IN_LINE)) {
    const end = (match.index ?? 0) + (match[0] ?? '').length;
    const next = line.slice(end, end + 1);
    if (next !== '' && /\p{Script=Han}/u.test(next)) continue;
    return true;
  }
  return false;
}

/**
 * Whether `## 本次发现` closes the experience loop (PF-EXP-01 / EXP-01).
 *
 * Closure is either:
 *  - a single complete no-new declaration (`无新增…`), or
 *  - at least one disposition line that contains BOTH a clear action (采纳 / 未采纳) and a full
 *    source ID in the same line, e.g. `- 采纳 L-001：用同一夹具核对两个入口。`.
 *
 * Only this section's content is inspected: an ID mentioned in another section cannot close it.
 * Bare `无`, free text, ID-only, action-only, bare prefixes and dirty-word substrings do not close it.
 */
export function hasExperienceClosure(content: string): boolean {
  const lines = meaningfulLines(content);
  if (lines.length === 1 && (lines[0] ?? '').startsWith('无新增')) return true;
  for (const line of content.split(/\r?\n/)) {
    if (DISPOSITION_ACTION.test(line) && lineHasFullSourceId(line)) return true;
  }
  return false;
}

/**
 * Whether a six-field `field: value` record was started at all (even an empty value, a numbered
 * list or a `*`/`+` marker counts as started). Disposition-only sections have nothing to capture,
 * so `check-return` must not emit the "add all six fields" format warning for them; a started but
 * incomplete or wrongly marked record must still warn. A line carrying an action and a source ID
 * has no six-field label, so it never starts a record.
 */
const DISCOVERY_FIELD_STARTED = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?([^：:\n]+?)\s*[：:]/;

export function hasStartedDiscoveryRecord(content: string): boolean {
  for (const line of content.split(/\r?\n/)) {
    const match = DISCOVERY_FIELD_STARTED.exec(line);
    if (match === null) continue;
    if (LESSON_FIELDS.includes((match[1] ?? '').trim() as LessonField)) return true;
  }
  return false;
}
