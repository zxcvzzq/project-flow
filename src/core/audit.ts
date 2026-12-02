/**
 * Audit automation pure functions: parse checklist items, build the 187-item plan, validate
 * the evidence JSON.
 *
 * No file IO, printing, or process exit; the command layer locates the kit and writes files.
 * Key constraint: the denominator always comes from the checklist (187 items); evidence can
 * only fill items in, never shrink the denominator.
 */

import { createHash } from 'node:crypto';
import type { Checklist } from './checklist.ts';
import type { QualityStandard } from './standard.ts';

export interface AuditItem {
  id: string;
  dimension: string;
  title: string;
  /** The original checklist line, quoted by the audit brief. */
  line: string;
}

export interface AuditDimension {
  id: string;
  title: string;
  items: AuditItem[];
}

export interface AuditPlan {
  schemaVersion: 1;
  dir: string;
  scope: string;
  standardVersion: string;
  standardHash: string;
  checklistHash: string;
  totalItems: number;
  dimensions: Array<{
    id: string;
    title: string;
    items: Array<{ id: string; title: string }>;
  }>;
  createdAt: string;
}

export interface AuditEvidenceItem {
  score?: number;
  evidence?: string;
  /** Explicitly not evidenced: does not pose as a 0 score; counts as missing and records a reason. */
  unverified?: boolean;
  /** Item not applicable: requires a reason and must not be used to skip unfinished work. */
  na?: boolean;
  reason?: string;
  /** Review date for N/A or unverified entries (YYYY-MM-DD), so N/A never becomes permanent. */
  reviewBy?: string;
  note?: string;
}

export interface AuditEvidence {
  standard: { version: string };
  scope?: string;
  items: Record<string, AuditEvidenceItem>;
  gates?: string[];
  /** Whole-dimension N/A; same semantics as score: excluded from the denominator. */
  dimensions?: Record<string, { na: boolean; reason?: string }>;
}

export interface AuditValidation {
  ok: boolean;
  total: number;
  provided: number;
  missing: string[];
  coverage: number;
  errors: string[];
}

const SECTION = /^##\s+([A-P])\.\s*(.*)$/;
const ITEM = /^[ \t]*-[ \t]+\*\*\s*([A-P]\d+)\s+([^*]+?)\s*\*\*/;

export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Extract items from the checklist Markdown. Recognizes only A—P level-2 sections and
 * `- **G1 Title**` lines; parse failures and missing items are caught earlier by parseChecklist
 * in the command layer.
 */
export function parseAuditItems(text: string): AuditDimension[] {
  const dimensions: AuditDimension[] = [];
  let current: AuditDimension | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const section = SECTION.exec(raw);
    if (section !== null) {
      current = { id: section[1] as string, title: section[2]?.trim() ?? '', items: [] };
      dimensions.push(current);
      continue;
    }
    if (/^\s{0,3}##\s+/.test(raw)) {
      current = null;
      continue;
    }
    if (current === null) continue;
    const item = ITEM.exec(raw);
    if (item === null) continue;
    current.items.push({
      id: item[1] as string,
      dimension: current.id,
      title: (item[2] ?? '').trim(),
      line: raw.trim(),
    });
  }
  return dimensions;
}

export function flattenAuditItems(dimensions: readonly AuditDimension[]): AuditItem[] {
  return dimensions.flatMap((dimension) => dimension.items);
}

export function buildAuditPlan(input: {
  dir: string;
  scope: string;
  standard: QualityStandard;
  standardText: string;
  checklist: Checklist;
  checklistText: string;
  dimensions: readonly AuditDimension[];
  now?: Date;
}): AuditPlan {
  return {
    schemaVersion: 1,
    dir: input.dir,
    scope: input.scope,
    standardVersion: input.standard.version,
    standardHash: sha256Text(input.standardText),
    checklistHash: sha256Text(input.checklistText),
    totalItems: input.checklist.totalItems,
    dimensions: input.dimensions.map((dimension) => ({
      id: dimension.id,
      title: dimension.title,
      items: dimension.items.map((item) => ({ id: item.id, title: item.title })),
    })),
    createdAt: (input.now ?? new Date()).toISOString(),
  };
}

export function buildEvidenceSkeleton(plan: AuditPlan): AuditEvidence {
  const items: Record<string, AuditEvidenceItem> = {};
  for (const dimension of plan.dimensions) {
    for (const item of dimension.items) {
      items[item.id] = { unverified: true, reason: 'Pending evidence' };
    }
  }
  return {
    standard: { version: plan.standardVersion },
    scope: plan.scope,
    items,
    gates: [],
  };
}

/**
 * Validate evidence: unknown IDs, out-of-range/non-integer scores, scores without evidence, and
 * version mismatches are errors; missing items only count toward missing/coverage and are not
 * errors (evidence may be filled in batches).
 */
export function validateAuditEvidence(plan: AuditPlan, evidence: unknown): AuditValidation {
  const errors: string[] = [];
  if (evidence === null || typeof evidence !== 'object' || Array.isArray(evidence)) {
    return { ok: false, total: plan.totalItems, provided: 0, missing: plan.dimensions.flatMap((dimension) => dimension.items.map((item) => item.id)), coverage: 0, errors: ['Evidence JSON must be an object at the top level'] };
  }
  const record = evidence as Record<string, unknown>;

  const naDimensions = new Set<string>();
  const rawDimensions = record.dimensions;
  if (rawDimensions !== undefined) {
    if (rawDimensions === null || typeof rawDimensions !== 'object' || Array.isArray(rawDimensions)) {
      errors.push('Evidence dimensions must be an object');
    } else {
      for (const [dimension, raw] of Object.entries(rawDimensions as Record<string, unknown>)) {
        if (!/^[A-P]$/.test(dimension)) {
          errors.push(`Invalid whole-dimension N/A key: ${dimension}`);
          continue;
        }
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
          errors.push(`Dimension ${dimension} N/A must be an object`);
          continue;
        }
        const entry = raw as Record<string, unknown>;
        if (entry.na === true) {
          if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
            errors.push(`Dimension ${dimension} N/A must state a reason`);
          }
          naDimensions.add(dimension);
        }
      }
    }
  }

  const itemNa = new Set<string>();
  const rawItemsForNa = record.items;
  if (rawItemsForNa !== null && typeof rawItemsForNa === 'object' && !Array.isArray(rawItemsForNa)) {
    for (const [id, raw] of Object.entries(rawItemsForNa as Record<string, unknown>)) {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const entry = raw as Record<string, unknown>;
      if (entry.na === true) {
        if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
          errors.push(`Item ${id} na must state a reason`);
        }
        itemNa.add(id);
      }
    }
  }
  const expected = new Set(
    plan.dimensions
      .filter((dimension) => !naDimensions.has(dimension.id))
      .flatMap((dimension) => dimension.items.map((item) => item.id))
      .filter((id) => !itemNa.has(id)),
  );
  const total = expected.size;
  const standard = record.standard;
  if (standard === null || typeof standard !== 'object' || Array.isArray(standard)) {
    errors.push('Evidence is missing standard.version');
  } else {
    const version = (standard as Record<string, unknown>).version;
    if (typeof version !== 'string' || version.trim() === '') {
      errors.push('Evidence is missing standard.version');
    } else if (version !== plan.standardVersion) {
      errors.push(`Evidence standard version ${version} does not match the plan version ${plan.standardVersion}`);
    }
  }

  const items = record.items;
  if (items === null || typeof items !== 'object' || Array.isArray(items)) {
    errors.push('Evidence items must be an object');
    return { ok: false, total, provided: 0, missing: [...expected], coverage: 0, errors };
  }

  const providedIds = new Set<string>();
  for (const [id, value] of Object.entries(items as Record<string, unknown>)) {
    if (naDimensions.has(id[0] ?? '')) {
      errors.push(`Dimension ${id[0]} is already whole-dimension N/A; item ${id} cannot also exist`);
      continue;
    }
    if (itemNa.has(id)) continue;
    if (!expected.has(id)) {
      errors.push(`Unknown item ID: ${id}`);
      continue;
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      errors.push(`Item ${id} must be an object`);
      continue;
    }
    const entry = value as Record<string, unknown>;
    const mark = entry.unverified === true ? 'unverified' : entry.na === true ? 'na' : undefined;
    if (mark !== undefined) {
      if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
        errors.push(`Item ${id} ${mark} must state a reason`);
      }
      continue;
    }
    const score = entry.score;
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 4) {
      errors.push(`Item ${id} score must be an integer from 0 to 4`);
      continue;
    }
    const evidenceText = entry.evidence;
    if (typeof evidenceText !== 'string') {
      errors.push(`Item ${id} evidence must be a string`);
      continue;
    }
    if (score > 0 && evidenceText.trim() === '') {
      errors.push(`Item ${id} has a score but empty evidence`);
      continue;
    }
    if (evidenceText.trim() !== '') providedIds.add(id);
  }

  const missing = [...expected].filter((id) => !providedIds.has(id));
  return {
    ok: errors.length === 0,
    total,
    provided: providedIds.size,
    missing,
    coverage: total === 0 ? 0 : providedIds.size / total,
    errors,
  };
}

export function renderAuditBrief(input: {
  plan: AuditPlan;
  dimension: AuditDimension;
  scope: string;
}): string {
  const lines: string[] = [
    `# Audit brief · Dimension ${input.dimension.id}${input.dimension.title ? ` · ${input.dimension.title}` : ''}`,
    '',
    `- Project: ${input.plan.dir}`,
    `- Scope: ${input.scope}`,
    `- Standard: ${input.plan.standardVersion} (sha256 ${input.plan.standardHash.slice(0, 12)})`,
    `- Checklist: ${input.plan.totalItems} items (sha256 ${input.plan.checklistHash.slice(0, 12)})`,
    `- Items in this dimension: ${input.dimension.items.length}`,
    '',
    '## Evidence requirements',
    '',
    'Score every item from 0 to 4 and cite an evidence pointer (file:line, command + exit code, page/endpoint path).',
    'Items without evidence are scored 0 with "unverified + what evidence is needed"; never claim they are "ruled out".',
    '',
    '## Items',
    '',
  ];
  for (const item of input.dimension.items) {
    lines.push(`- [ ] **${item.id} ${item.title}**`);
    lines.push(`  - Checklist line: ${item.line}`);
    lines.push('  - Conclusion: TBD');
    lines.push('  - Score: TBD (0—4)');
    lines.push('  - Evidence: TBD');
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export interface AuditMissingItem {
  id: string;
  title: string;
  dimension: string;
  dimensionTitle: string;
  /** The original checklist line, including the criterion and common pitfalls. */
  line: string;
  reason: string;
}

/** Build the missing-evidence list: list only missing/unverified items and never draw conclusions for the auditor. */
export function renderAuditMissingBrief(input: {
  plan: AuditPlan;
  scope: string;
  items: readonly AuditMissingItem[];
}): string {
  const lines: string[] = [
    `# Audit missing-evidence list · ${input.scope}`,
    '',
    `- Project: ${input.plan.dir}`,
    `- Standard: ${input.plan.standardVersion} (sha256 ${input.plan.standardHash.slice(0, 12)})`,
    `- Checklist: ${input.plan.totalItems} items (sha256 ${input.plan.checklistHash.slice(0, 12)})`,
    `- To handle: ${input.items.length} items (missing + explicitly unverified; N/A excluded)`,
    '',
    '## Handling requirements',
    '',
    '- For each item, decide applicable / not applicable / needs more evidence first; never invent evidence to fill the list.',
    '- Not applicable requires a reason and a review date; needed evidence must name the command, exit code, and key output.',
    '- After filling items, verify with `flow audit check --strict`, then run `flow audit score`.',
    '',
    '## Items to handle',
    '',
  ];
  if (input.items.length === 0) {
    lines.push('- No missing or unverified items.');
  }
  for (const item of input.items) {
    lines.push(`- [ ] **${item.id} ${item.title}** (${item.dimension} ${item.dimensionTitle})`);
    lines.push(`  - Checklist line: ${item.line}`);
    lines.push(`  - Reason: ${item.reason}`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function renderAuditCheck(result: AuditValidation): string[] {
  const lines = [
    `Items: ${result.provided}/${result.total} (coverage ${(result.coverage * 100).toFixed(1)}%)`,
    `Missing: ${result.missing.length} items`,
  ];
  if (result.errors.length > 0) {
    lines.push('Errors:');
    for (const error of result.errors) lines.push(`- ${error}`);
  } else {
    lines.push('Validation: passed');
  }
  return lines;
}
