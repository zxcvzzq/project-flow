/**
 * Audit checklist parser (pure function): read the 16 dimension item IDs and per-dimension
 * counts from the checklist Markdown.
 *
 * The checklist is the standard's paired file: the standard supplies weights/grades/cap, and
 * the checklist supplies "what to audit and how many items there are". `score` must take its
 * denominator from here, not from how many items the evidence JSON actually fills — otherwise
 * sparse evidence would inflate the score.
 *
 * Design constraints:
 * - Recognize only the sixteen sections `## A.` — `## P.`; ignore everything under any other
 *   level-2 heading (such as a usage or appendix section).
 * - Item lines must match `- **<dimension><number> ...`; do not parse item bodies, keep only
 *   the ID and the per-dimension count.
 * - Throw `ChecklistParseError` when a dimension is missing, a section has no items, an ID is
 *   duplicated, an ID prefix disagrees with its section, or a bold item line cannot be parsed.
 *   The command layer maps that to exit 2. Never fall back to the evidence item count and never
 *   build in dimension/count defaults.
 */

import { DIMENSION_IDS } from './standard.ts';
import type { DimensionId } from './standard.ts';

/** Default checklist path relative to the kit root (`kit.path` + this path). */
export const CHECKLIST_RELATIVE_PATH = '07-基准/基准-软件工程审计清单-v1.0.md';

export interface ChecklistDimension {
  id: DimensionId;
  /** Checklist item IDs for this dimension, in file order. */
  itemIds: string[];
}

export interface Checklist {
  /** The 16 dimensions in A—P order. */
  dimensions: ChecklistDimension[];
  /** All item IDs, flattened by dimension A—P in file order. */
  itemIds: string[];
  /** Total checklist items (sum over the 16 dimensions); the maximum scoring denominator. */
  totalItems: number;
}

/** The checklist Markdown violates the contract. The message only says what is wrong; the command layer maps it to exit 2. */
export class ChecklistParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChecklistParseError';
  }
}

function fail(message: string): never {
  throw new ChecklistParseError(message);
}

/** A dimension heading such as `## A. <title>`; only A—P plus an ASCII period. */
const SECTION_HEADING = /^\s{0,3}##\s+([A-P])\.\s*.*$/;
/** Any level-2 heading: ends the current A—P section scan. */
const ANY_LEVEL2_HEADING = /^\s{0,3}##\s+/;
/** A bold item line starting with `- **`; catches unparseable items instead of silently undercounting. */
const BOLD_BULLET = /^[ \t]*-[ \t]+\*\*/;
/** Item line: `- **G1 Title** ...`; the number must not be followed by another digit (so G10 is not cut to G1). */
const ITEM_LINE = /^[ \t]*-[ \t]+\*\*\s*([A-P])(\d+)(?![0-9])/;

/**
 * Parse the audit checklist Markdown.
 *
 * Returns the per-dimension ID lists and total count; throws `ChecklistParseError` when any contract fails:
 * - a `## X.` section is missing;
 * - a section has no items;
 * - an item ID is duplicated;
 * - an item ID prefix disagrees with its section;
 * - a `- **…` item line inside a section cannot be parsed.
 */
export function parseChecklist(text: string): Checklist {
  const lines = text.split(/\r?\n/);
  const byDimension = new Map<DimensionId, string[]>();
  const seen = new Set<string>();
  let current: DimensionId | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const section = SECTION_HEADING.exec(line);
    if (section !== null) {
      const dimension = section[1] as DimensionId;
      if (byDimension.has(dimension)) {
        fail(`Line ${index + 1}: duplicate section for dimension ${dimension}`);
      }
      byDimension.set(dimension, []);
      current = dimension;
      continue;
    }
    if (ANY_LEVEL2_HEADING.test(line)) {
      current = null;
      continue;
    }
    if (current === null || !BOLD_BULLET.test(line)) continue;

    const item = ITEM_LINE.exec(line);
    if (item === null) {
      fail(`Line ${index + 1}: cannot parse item ID (section ${current} expects a line like - **${current}1 …)`);
    }
    const id = `${item[1]}${item[2]}`;
    if (item[1] !== current) {
      fail(
        `Line ${index + 1}: item ${id} appears in section ${current} (the ID prefix must match the dimension)`,
      );
    }
    if (seen.has(id)) {
      fail(`Line ${index + 1}: duplicate item ID ${id}`);
    }
    seen.add(id);
    byDimension.get(current)?.push(id);
  }

  const missing = DIMENSION_IDS.filter((dimension) => !byDimension.has(dimension));
  if (missing.length > 0) {
    fail(
      `Checklist must contain all ${DIMENSION_IDS.length} sections ## A. — ## P.; missing: ${missing.join(', ')}`,
    );
  }
  for (const dimension of DIMENSION_IDS) {
    if ((byDimension.get(dimension)?.length ?? 0) === 0) {
      fail(`Dimension ${dimension} has no items (each dimension needs at least 1)`);
    }
  }

  const dimensions: ChecklistDimension[] = DIMENSION_IDS.map((dimension) => ({
    id: dimension,
    itemIds: byDimension.get(dimension) ?? [],
  }));
  const itemIds = dimensions.flatMap((dimension) => dimension.itemIds);
  return { dimensions, itemIds, totalItems: itemIds.length };
}
