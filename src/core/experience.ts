/**
 * Shared predicates for experience records. Pure functions: no file IO, no
 * printing, no exits.
 *
 * Both entry points share one decision so two copies cannot drift:
 * - `brief` passes the parsed `experience` object;
 * - `check-return` passes the raw `experience` value from the task package.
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
