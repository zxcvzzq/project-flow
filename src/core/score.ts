/**
 * Evidence JSON parsing and 16-dimension scoring (pure functions).
 *
 * - The validity of the input evidence is checked here in one pass; any violation
 *   throws `EvidenceError`, which the command layer turns into exit 1.
 * - Weights, grades and the cap all come from `QualityStandard`; the item counts
 *   come from the paired `Checklist`. This file hard-codes no thresholds or
 *   dimension sizes.
 * - v1.1 semantics: N/A only removes items from the denominator; a dimension with
 *   scorable items stays in play (the 1/3 unrated rule is gone). Unverified/blocked
 *   items count as 0 in the denominator and are listed in coverage / provisional /
 *   unverified.
 * - Coverage only counts items with a score and a non-empty evidence pointer. An
 *   item with a score but no evidence pointer still scores as reported, but it is
 *   excluded from coverage and counted in evidenceMissing / provisional.
 * - A standard.version mismatch against the standard file is a hard block
 *   (EvidenceError -> exit 1), not a warning.
 * - Totals are computed from unrounded dimension scores; the grade uses the
 *   unrounded raw total and display values keep one decimal place. After a cap,
 *   the grade uses the cap value. The same evidence plus the same standard always
 *   yields the same score.
 */

import { DIMENSION_IDS, gradeFor } from './standard.ts';
import type { DimensionId, QualityStandard } from './standard.ts';
import type { Checklist } from './checklist.ts';

/** Evidence JSON does not match the contract; `path` points at the specific entry, e.g. `items.G1`. */
export class EvidenceError extends Error {
  readonly path: string | undefined;

  constructor(message: string, path?: string) {
    super(message);
    this.name = 'EvidenceError';
    this.path = path;
  }
}

export interface ParsedEvidenceItem {
  /** Raw key in the evidence, e.g. `G1`. */
  id: string;
  dimension: DimensionId;
  /** Integer 0—4; unverified/blocked items have no score (counted as 0). */
  score?: number;
  /** Evidence pointer (optional, score items only): a non-empty string pointing at the actual evidence. */
  evidence?: string;
  na: boolean;
  unverified: boolean;
  reason?: string;
  /** Follow-up condition for an unverified item (optional). */
  next?: string;
}

export interface ParsedEvidenceGate {
  id?: string;
  hit: boolean;
}

export interface ParsedEvidence {
  /** `standard.version`; no version warning when absent. */
  standardVersion?: string;
  items: ParsedEvidenceItem[];
  /** Whole-dimension N/A: dimension -> reason. */
  dimensionNa: Partial<Record<DimensionId, string>>;
  gates: ParsedEvidenceGate[];
}

export type DimensionStatus = 'scored' | 'na';

export interface ScoreDimensionRow {
  id: DimensionId;
  weight: number;
  /** Total checklist items in this dimension (the denominator ceiling; no longer driven by evidence counts). */
  items: number;
  /** Item-level N/A count; equals the dimension's checklist count for whole-dimension N/A. */
  na: number;
  /** Items the evidence actually provides for this dimension (score / na / unverified). */
  provided: number;
  /** Items present in the checklist but absent from the evidence; counted as unverified 0 in the denominator. */
  missing: number;
  /** Sum of scores for items that count toward the score. */
  gained: number;
  /** Dimension score (0—100); null for unscored / whole-dimension N/A. */
  score: number | null;
  /** Dimension score x weight / 100; null for unscored / whole-dimension N/A. */
  weighted: number | null;
  status: DimensionStatus;
}

/** Unverified/blocked item: the list element in `--json` and human-readable output. */
export interface UnverifiedItem {
  id: string;
  dimension: DimensionId;
  reason: string;
  /** Follow-up condition (optional). */
  next?: string;
}

/** The `--json` output shape; also the only data source for human-readable output. */
export interface ScoreReport {
  standardVersion: string;
  /** Full sha256 hex of the standard Markdown source (64 lowercase chars). */
  standardHash: string;
  /** Full sha256 hex of the checklist Markdown source (64 lowercase chars). */
  checklistHash: string;
  /** Display total: one decimal place; equals the cap value when the cap applies. */
  total: number;
  /** Grade derived from the unrounded raw total (the cap value after a cap). */
  grade: string;
  capped: boolean;
  capValue: number;
  hitGates: string[];
  /**
   * Items with a score and non-empty evidence / (checklist items - item N/A),
   * 0—1 with three decimal places. Whole-dimension N/A dimensions stay out of
   * the denominator.
   */
  coverage: number;
  /** Missing items, explicit unverified items, or scored items without an evidence pointer -> provisional result. */
  provisional: boolean;
  /** Items with a score but no non-empty evidence pointer (their reported score still counts toward the total). */
  evidenceMissing: number;
  unverified: UnverifiedItem[];
  dimensions: ScoreDimensionRow[];
  warnings: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireReason(
  value: Record<string, unknown>,
  path: string,
  purpose = 'state why it does not apply',
): string {
  const reason = value.reason;
  if (typeof reason !== 'string' || reason.trim() === '') {
    throw new EvidenceError(`${path} must provide a non-empty reason (${purpose})`, path);
  }
  return reason;
}

function parseItem(key: string, raw: unknown): ParsedEvidenceItem {
  const path = `items.${key}`;
  if (key === '' || !(DIMENSION_IDS as readonly string[]).includes(key.charAt(0))) {
    throw new EvidenceError(
      `${path}: the first character of the key must be one of A—P (e.g. G1)`,
      path,
    );
  }
  const dimension = key.charAt(0) as DimensionId;
  if (!isRecord(raw)) {
    throw new EvidenceError(`${path} must be an object`, path);
  }

  const hasScore = Object.hasOwn(raw, 'score');
  const hasNa = Object.hasOwn(raw, 'na');
  const hasUnverified = Object.hasOwn(raw, 'unverified');
  const present = [hasScore, hasNa, hasUnverified].filter(Boolean).length;
  if (present > 1) {
    throw new EvidenceError(`${path} cannot have score, na and unverified at the same time (exactly one is required)`, path);
  }
  if (present === 0) {
    throw new EvidenceError(
      `${path} must have exactly one of: score (integer 0—4), na:true plus a non-empty reason, or unverified:true plus a non-empty reason`,
      path,
    );
  }

  if (hasScore) {
    const score = raw.score;
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 4) {
      throw new EvidenceError(
        `${path}.score must be an integer from 0 to 4 (got ${JSON.stringify(score)})`,
        path,
      );
    }
    const item: ParsedEvidenceItem = { id: key, dimension, score, na: false, unverified: false };
    if (Object.hasOwn(raw, 'evidence')) {
      const evidence = raw.evidence;
      if (typeof evidence !== 'string' || evidence.trim() === '') {
        throw new EvidenceError(
          `${path}.evidence must be a non-empty string (evidence pointer, e.g. permission.middleware.ts:11)`,
          path,
        );
      }
      item.evidence = evidence;
    }
    return item;
  }

  if (hasNa) {
    if (Object.hasOwn(raw, 'evidence')) {
      throw new EvidenceError(`${path}.evidence is only allowed on score items; na does not take an evidence pointer`, path);
    }
    if (raw.na !== true) {
      throw new EvidenceError(`${path}.na must be true (the item does not apply)`, path);
    }
    return {
      id: key,
      dimension,
      na: true,
      unverified: false,
      reason: requireReason(raw, path),
    };
  }

  if (Object.hasOwn(raw, 'evidence')) {
    throw new EvidenceError(
      `${path}.evidence is only allowed on score items; unverified does not take an evidence pointer`,
      path,
    );
  }
  if (raw.unverified !== true) {
    throw new EvidenceError(`${path}.unverified must be true (the item is unverified/blocked)`, path);
  }
  const reason = requireReason(raw, path, 'state why it is unverified or blocked');
  const item: ParsedEvidenceItem = {
    id: key,
    dimension,
    na: false,
    unverified: true,
    reason,
  };
  if (Object.hasOwn(raw, 'next')) {
    const next = raw.next;
    if (typeof next !== 'string' || next.trim() === '') {
      throw new EvidenceError(`${path}.next must be a non-empty string (follow-up condition)`, path);
    }
    item.next = next;
  }
  return item;
}

function parseDimensionNa(record: Record<string, unknown>): Partial<Record<DimensionId, string>> {
  const result: Partial<Record<DimensionId, string>> = {};
  if (!Object.hasOwn(record, 'dimensions')) return result;

  const raw = record.dimensions;
  if (!isRecord(raw)) {
    throw new EvidenceError('dimensions must be an object (dimension -> { na:true, reason })', 'dimensions');
  }
  for (const [key, value] of Object.entries(raw)) {
    const path = `dimensions.${key}`;
    if (!(DIMENSION_IDS as readonly string[]).includes(key)) {
      throw new EvidenceError(`${path}: unknown dimension key; it must be one of A—P`, path);
    }
    if (!isRecord(value)) {
      throw new EvidenceError(`${path} must be an object`, path);
    }
    if (value.na !== true) {
      throw new EvidenceError(`${path}.na must be true (the whole dimension does not apply)`, path);
    }
    result[key as DimensionId] = requireReason(value, path);
  }
  return result;
}

function parseGates(record: Record<string, unknown>): ParsedEvidenceGate[] {
  const gates: ParsedEvidenceGate[] = [];
  if (!Object.hasOwn(record, 'gates')) return gates;

  const raw = record.gates;
  if (!Array.isArray(raw)) {
    throw new EvidenceError('gates must be an array', 'gates');
  }
  raw.forEach((value, index) => {
    const path = `gates[${index}]`;
    if (!isRecord(value)) {
      throw new EvidenceError(`${path} must be an object`, path);
    }
    if (typeof value.hit !== 'boolean') {
      throw new EvidenceError(`${path}.hit must be a boolean`, path);
    }
    if (Object.hasOwn(value, 'id') && (typeof value.id !== 'string' || value.id.trim() === '')) {
      throw new EvidenceError(`${path}.id must be a non-empty string`, path);
    }
    const gate: ParsedEvidenceGate = { hit: value.hit };
    if (typeof value.id === 'string') gate.id = value.id;
    gates.push(gate);
  });
  return gates;
}

function parseStandardVersion(record: Record<string, unknown>): string | undefined {
  if (!Object.hasOwn(record, 'standard')) return undefined;

  const raw = record.standard;
  if (!isRecord(raw)) {
    throw new EvidenceError('standard must be an object (e.g. { "version": "v1.0" })', 'standard');
  }
  if (!Object.hasOwn(raw, 'version')) return undefined;

  const version = raw.version;
  if (typeof version !== 'string' || version.trim() === '') {
    throw new EvidenceError('standard.version must be a non-empty string', 'standard.version');
  }
  return version;
}

/**
 * Validate and normalize evidence JSON (a value that has already been `JSON.parse`d).
 *
 * Any violation throws `EvidenceError`: items is non-empty, each key starts with
 * A—P, every item has exactly one of score/na/unverified, every dimension has
 * either items or a whole-dimension N/A, gates[].hit is a boolean, and
 * standard.version is a string.
 */
export function parseEvidence(value: unknown): ParsedEvidence {
  if (!isRecord(value)) {
    throw new EvidenceError('Evidence must be an object at the top level', undefined);
  }

  const standardVersion = parseStandardVersion(value);

  if (!Object.hasOwn(value, 'items')) {
    throw new EvidenceError('Missing items (the A—P dimension item object, which must not be empty)', 'items');
  }
  const rawItems = value.items;
  if (!isRecord(rawItems) || Object.keys(rawItems).length === 0) {
    throw new EvidenceError('items must be a non-empty object', 'items');
  }

  const items: ParsedEvidenceItem[] = [];
  for (const [key, raw] of Object.entries(rawItems)) {
    items.push(parseItem(key, raw));
  }

  const dimensionNa = parseDimensionNa(value);

  const itemCounts = new Map<DimensionId, number>();
  for (const item of items) {
    itemCounts.set(item.dimension, (itemCounts.get(item.dimension) ?? 0) + 1);
  }
  for (const dimension of DIMENSION_IDS) {
    const hasItems = (itemCounts.get(dimension) ?? 0) > 0;
    const hasWholeNa = dimensionNa[dimension] !== undefined;
    if (hasItems && hasWholeNa) {
      throw new EvidenceError(
        `Dimension ${dimension} has both items and a whole-dimension N/A (exactly one is required)`,
        `dimensions.${dimension}`,
      );
    }
    if (!hasItems && !hasWholeNa) {
      throw new EvidenceError(
        `Missing items for dimension ${dimension}: provide at least one ${dimension} item, or dimensions.${dimension}.na=true plus a non-empty reason`,
        `dimensions.${dimension}`,
      );
    }
  }

  const gates = parseGates(value);

  const evidence: ParsedEvidence = { items, dimensionNa, gates };
  if (standardVersion !== undefined) evidence.standardVersion = standardVersion;
  return evidence;
}

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function normalizeVersion(version: string): string {
  return version.trim().toLowerCase();
}

/** Hashes of the standard/checklist source that the report binds to; the command layer reads the files and passes them in. */
export interface ScoreContentHashes {
  standardHash: string;
  checklistHash: string;
}

/**
 * Compute the 16 dimension scores, weighted scores, total, grade, cap and coverage.
 *
 * - The denominator comes from the checklist: dimension score = sum(score) /
 *   ((checklist items - item N/A) x 4) x 100. Checklist items missing from the
 *   evidence count as missing (0 points, still in the denominator); the
 *   denominator no longer shrinks to the evidence item count.
 * - Every evidence item must exist in the checklist; an ID outside it ->
 *   `EvidenceError` (exit 1).
 * - Item N/A only leaves the denominator; the "more than 1/3" whole-dimension
 *   unrated rule is gone, and only a whole-dimension N/A removes the weight.
 *   All items of a dimension marked N/A without a whole-dimension declaration ->
 *   `EvidenceError` (exit 1).
 * - Total = sum(dimension score x weight) / sum(participating weights), one
 *   decimal place for display.
 * - `coverage` = items with a score and non-empty evidence / (checklist items -
 *   item N/A). Missing items, explicit unverified items, or scored items without
 *   an evidence pointer set `provisional=true`.
 * - A standard version mismatch throws `EvidenceError` (exit 1) instead of
 *   downgrading to a warning.
 * - Any gate hit caps the total at the standard's capValue (decimals allowed);
 *   the grade uses the cap value.
 * - Without a cap, the grade uses the **unrounded** raw total, so 94.96 is not
 *   displayed as 95.0 and misjudged as A+.
 *
 * `capped` means the total was **actually** lowered (a gate was hit and the raw
 * score was above the cap); the gate hits themselves stay in `hitGates` even
 * when the raw score is below the cap.
 */
export function computeScore(
  standard: QualityStandard,
  evidence: ParsedEvidence,
  checklist: Checklist,
  hashes: ScoreContentHashes,
): ScoreReport {
  const warnings: string[] = [];
  if (
    evidence.standardVersion !== undefined &&
    normalizeVersion(evidence.standardVersion) !== normalizeVersion(standard.version)
  ) {
    throw new EvidenceError(
      `Evidence standard version ${evidence.standardVersion} does not match standard file version ${standard.version} (version mismatch); ` +
        'rerun with a matching standard/evidence pair instead of scoring against a mismatched version.',
      'standard.version',
    );
  }

  // Evidence may only name checklist items; an ID outside it exits 1 and lists the available IDs for that dimension.
  const checklistItemsByDimension = new Map<DimensionId, string[]>();
  for (const dimension of checklist.dimensions) {
    checklistItemsByDimension.set(dimension.id, dimension.itemIds);
  }
  const checklistIds = new Set(checklist.itemIds);
  for (const item of evidence.items) {
    if (checklistIds.has(item.id)) continue;
    const available = checklistItemsByDimension.get(item.dimension) ?? [];
    throw new EvidenceError(
      `items.${item.id} is not in the checklist (available ${item.dimension} IDs: ${
        available.length > 0 ? available.join(', ') : 'none'
      }; the checklist has ${checklist.totalItems} items)`,
      `items.${item.id}`,
    );
  }

  const unverified: UnverifiedItem[] = evidence.items
    .filter((item) => item.unverified)
    .map((item) => {
      const entry: UnverifiedItem = {
        id: item.id,
        dimension: item.dimension,
        reason: item.reason ?? '',
      };
      if (item.next !== undefined) entry.next = item.next;
      return entry;
    });

  const itemsByDimension = new Map<DimensionId, ParsedEvidenceItem[]>();
  for (const dimension of DIMENSION_IDS) itemsByDimension.set(dimension, []);
  for (const item of evidence.items) itemsByDimension.get(item.dimension)?.push(item);

  const dimensions: ScoreDimensionRow[] = [];
  let participatingWeight = 0;
  let weightedSum = 0;
  let applicable = 0;
  let verified = 0;
  let missingTotal = 0;
  let evidenceMissingTotal = 0;

  for (const dimension of standard.dimensions) {
    const checklistItemIds = checklistItemsByDimension.get(dimension.id) ?? [];
    if (checklistItemIds.length === 0) {
      throw new EvidenceError(
        `Checklist has no items for dimension ${dimension.id}; cannot build the denominator`,
        `dimensions.${dimension.id}`,
      );
    }
    const items = checklistItemIds.length;
    const dimensionItems = itemsByDimension.get(dimension.id) ?? [];
    const provided = dimensionItems.length;
    const na = dimensionItems.filter((item) => item.na).length;
    // In the checklist but not in the evidence: count as unverified 0 and keep it in the denominator.
    const missing = items - provided;
    // Unverified is not N/A: it counts as 0 in the denominator and the dimension still scores.
    const scoredItems = dimensionItems.filter((item) => !item.na);
    const gained = scoredItems.reduce((sum, item) => sum + (item.score ?? 0), 0);

    if (evidence.dimensionNa[dimension.id] !== undefined) {
      // Whole-dimension N/A: every checklist item counts as N/A; no weight, no missing items.
      dimensions.push({
        id: dimension.id,
        weight: dimension.weight,
        items,
        na: items,
        provided: 0,
        missing: 0,
        gained: 0,
        score: null,
        weighted: null,
        status: 'na',
      });
      continue;
    }

    if (items === na) {
      throw new EvidenceError(
        `All ${items} checklist items for dimension ${dimension.id} are marked N/A, but there is no dimensions.${dimension.id}.na=true whole-dimension N/A declaration; ` +
          'item N/A is only for capabilities outside the audit scope. Declare the whole dimension N/A and state the reason instead.',
        `dimensions.${dimension.id}`,
      );
    }

    // The denominator is fixed at (checklist items - item N/A): missing and unverified items both count as 0.
    const rawScore = (gained / ((items - na) * 4)) * 100;
    const weighted = (rawScore * dimension.weight) / 100;
    participatingWeight += dimension.weight;
    weightedSum += weighted;
    applicable += items - na;
    missingTotal += missing;
    // Only items with a score and non-empty evidence count as covered; na/unverified items never do.
    verified += scoredItems.filter(
      (item) => item.score !== undefined && item.evidence !== undefined,
    ).length;
    evidenceMissingTotal += scoredItems.filter(
      (item) => item.score !== undefined && item.evidence === undefined,
    ).length;
    dimensions.push({
      id: dimension.id,
      weight: dimension.weight,
      items,
      na,
      provided,
      missing,
      gained,
      score: round1(rawScore),
      weighted: round1(weighted),
      status: 'scored',
    });
  }

  const coverage = applicable === 0 ? 0 : round3(verified / applicable);

  if (participatingWeight === 0) {
    throw new EvidenceError(
      'No dimension participates in scoring (all are whole-dimension N/A); cannot compute a total',
      'dimensions',
    );
  }

  // The grade uses the unrounded rawTotal; total is only the display value.
  const rawTotal = (weightedSum / participatingWeight) * 100;
  const hitGates = evidence.gates
    .filter((gate) => gate.hit)
    .map((gate, index) => gate.id ?? `gate[${index + 1}]`);
  const capped = hitGates.length > 0 && rawTotal > standard.capValue;
  const gradeBasis = capped ? standard.capValue : rawTotal;
  const total = capped ? standard.capValue : round1(rawTotal);

  return {
    standardVersion: standard.version,
    standardHash: hashes.standardHash,
    checklistHash: hashes.checklistHash,
    total,
    grade: gradeFor(standard, gradeBasis),
    capped,
    capValue: standard.capValue,
    hitGates,
    coverage,
    provisional: unverified.length > 0 || missingTotal > 0 || evidenceMissingTotal > 0,
    evidenceMissing: evidenceMissingTotal,
    unverified,
    dimensions,
    warnings,
  };
}
