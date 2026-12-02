/**
 * `score` command layer: file IO and orchestration only; standard/checklist
 * parsing and computation live in `src/core/`.
 *
 * Error mapping:
 * - Usage/read/standard-parse/checklist-parse failures -> `ScoreInputError` (CLI exits 2).
 * - Invalid evidence JSON (bad JSON, item/dimension/gate contract violations) ->
 *   `EvidenceError` (CLI exits 1).
 * Writes no files, prints no stack traces, and never falls back to default weights.
 */

import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { ConfigError, loadFlowConfig } from '../core/config.ts';
import { EvidenceError, computeScore, parseEvidence } from '../core/score.ts';
import type { ParsedEvidence, ScoreReport } from '../core/score.ts';
import {
  CHECKLIST_RELATIVE_PATH,
  ChecklistParseError,
  parseChecklist,
} from '../core/checklist.ts';
import type { Checklist } from '../core/checklist.ts';
import {
  STANDARD_RELATIVE_PATH,
  StandardParseError,
  parseStandard,
} from '../core/standard.ts';
import type { QualityStandard } from '../core/standard.ts';

export class ScoreInputError extends Error {
  readonly path: string | undefined;
  readonly hint: string;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'ScoreInputError';
    this.path = path;
    this.hint = hint;
  }
}

export interface ScoreOptions {
  /** `--evidence` evidence JSON. */
  evidencePath: string;
  /** `--standard`; when omitted, locate the kit standard via `.flow.json` in cwd. */
  standardPath?: string;
  /** `--checklist`; when omitted, locate the kit checklist via `.flow.json` in cwd. */
  checklistPath?: string;
  /** Root for relative paths and `.flow.json`; the CLI passes the current directory. */
  cwd: string;
}

export interface ScoreResult {
  report: ScoreReport;
  /** Dimension names (e.g. G -> Security); used only by the human-readable table, not `--json`. */
  dimensionNames: Record<string, string>;
}

const EVIDENCE_HINT = 'Point --evidence at an existing evidence JSON file; check the path spelling.';
const STANDARD_HINT = `Pass --standard to name the standard Markdown explicitly, or check that kit.path in .flow.json contains ${STANDARD_RELATIVE_PATH}.`;
const CHECKLIST_HINT = `Pass --checklist to name the checklist Markdown explicitly, or check that kit.path in .flow.json contains ${CHECKLIST_RELATIVE_PATH}.`;
const PARSE_HINT =
  'Fix the standard Markdown: the first level-1 heading must contain vX.Y; the ### 1.3 weight table must list all 16 dimensions A—P and sum to 100; the ### 1.4 grade table must cover 0—100 continuously (skip the "总分（未取整）" header row; no gaps or overlaps; the highest range includes 100); the body must contain "总分封顶 67.9".';
const CHECKLIST_PARSE_HINT =
  'Fix the checklist Markdown: only the 16 sections ## A. — ## P. are recognized, each with at least one `- **<dimension><number> …` item; IDs must be globally unique and the prefix must match the section.';

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Hash of the source text the report binds to: full sha256 hex (64 lowercase chars). */
function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function readRequiredFile(absolutePath: string, label: string, hint: string): string {
  let stats: ReturnType<typeof statSync>;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new ScoreInputError(`${label} was not found.`, hint, absolutePath);
    }
    throw new ScoreInputError(
      `${label} cannot be read${code === undefined ? '' : ` (${code})`}.`,
      hint,
      absolutePath,
    );
  }
  if (!stats.isFile()) {
    throw new ScoreInputError(`${label} is not a regular file.`, hint, absolutePath);
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new ScoreInputError(
      `Failed to read ${label}${code === undefined ? '' : ` (${code})`}.`,
      'Check file permissions and retry; no files were modified.',
      absolutePath,
    );
  }
}

/** Default standard: `kit.path` from `.flow.json` plus `07-基准/基准-软件工程质量标准-v1.0.md`. */
function defaultStandardPath(cwd: string): string {
  let config;
  try {
    config = loadFlowConfig(cwd);
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new ScoreInputError(
        `Cannot read .flow.json to locate the default standard (${error.message}).`,
        'Pass --standard to name the standard file, or fix .flow.json and retry.',
        error.path,
      );
    }
    throw error;
  }
  const kitDir = isAbsolute(config.kit.path) ? config.kit.path : resolve(cwd, config.kit.path);
  return join(kitDir, STANDARD_RELATIVE_PATH);
}

/** Default checklist: `kit.path` from `.flow.json` plus `07-基准/基准-软件工程审计清单-v1.0.md`. */
function defaultChecklistPath(cwd: string): string {
  let config;
  try {
    config = loadFlowConfig(cwd);
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new ScoreInputError(
        `Cannot read .flow.json to locate the default checklist (${error.message}).`,
        'Pass --checklist to name the checklist, or fix .flow.json and retry.',
        error.path,
      );
    }
    throw error;
  }
  const kitDir = isAbsolute(config.kit.path) ? config.kit.path : resolve(cwd, config.kit.path);
  return join(kitDir, CHECKLIST_RELATIVE_PATH);
}

function wrapEvidenceError(error: EvidenceError, evidencePath: string): EvidenceError {
  return new EvidenceError(`${evidencePath}: ${error.message}`, error.path);
}

/**
 * Read the evidence, standard and checklist, parse them, compute the report, and
 * return the dimension names used by the human-readable table.
 *
 * Read all three files first (any failure -> exit 2), then parse the standard and
 * checklist (failure -> exit 2), then validate the evidence (failure -> exit 1)
 * and compute. The evidence file is never modified; the report carries the sha256
 * of the standard/checklist source text.
 */
export function score(options: ScoreOptions): ScoreResult {
  const evidencePath = resolveFrom(options.cwd, options.evidencePath);
  const standardPath =
    options.standardPath !== undefined
      ? resolveFrom(options.cwd, options.standardPath)
      : defaultStandardPath(options.cwd);
  const checklistPath =
    options.checklistPath !== undefined
      ? resolveFrom(options.cwd, options.checklistPath)
      : defaultChecklistPath(options.cwd);

  const evidenceText = readRequiredFile(evidencePath, 'Evidence file', EVIDENCE_HINT);
  const standardText = readRequiredFile(standardPath, 'Standard file', STANDARD_HINT);
  const checklistText = readRequiredFile(checklistPath, 'Checklist file', CHECKLIST_HINT);
  // Hashes bind the source text the command layer actually read (including original newlines), not the parsed structure.
  const standardHash = sha256Text(standardText);
  const checklistHash = sha256Text(checklistText);

  let standard: QualityStandard;
  try {
    standard = parseStandard(standardText);
  } catch (error) {
    if (error instanceof StandardParseError) {
      throw new ScoreInputError(`Failed to parse the standard: ${error.message}`, PARSE_HINT, standardPath);
    }
    throw error;
  }

  let checklist: Checklist;
  try {
    checklist = parseChecklist(checklistText);
  } catch (error) {
    if (error instanceof ChecklistParseError) {
      throw new ScoreInputError(
        `Failed to parse the checklist: ${error.message}`,
        CHECKLIST_PARSE_HINT,
        checklistPath,
      );
    }
    throw error;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(evidenceText);
  } catch (error) {
    throw new EvidenceError(`Evidence file is not valid JSON: ${errorMessage(error)}`, evidencePath);
  }

  let evidence: ParsedEvidence;
  try {
    evidence = parseEvidence(parsed);
  } catch (error) {
    if (error instanceof EvidenceError) throw wrapEvidenceError(error, evidencePath);
    throw error;
  }

  let report: ScoreReport;
  try {
    report = computeScore(standard, evidence, checklist, { standardHash, checklistHash });
  } catch (error) {
    if (error instanceof EvidenceError) throw wrapEvidenceError(error, evidencePath);
    throw error;
  }
  const dimensionNames: Record<string, string> = {};
  for (const dimension of standard.dimensions) {
    dimensionNames[dimension.id] = dimension.name;
  }
  return { report, dimensionNames };
}

function format1(value: number): string {
  return value.toFixed(1);
}

/** Human-readable output: a 16-row table plus total/grade/cap/gates/coverage/missing evidence/hashes/provisional/unverified/warnings. */
export function renderScore(
  report: ScoreReport,
  dimensionNames: Record<string, string>,
): string[] {
  const lines: string[] = [
    '| Dimension | Weight | Items | N/A | Gained | Score | Weighted | Status |',
    '|---|---|---|---|---|---|---|---|',
  ];

  for (const dimension of report.dimensions) {
    const name = dimensionNames[dimension.id];
    const label = name === undefined || name === '' ? dimension.id : `${dimension.id} ${name}`;
    const score = dimension.score === null ? '—' : format1(dimension.score);
    const weighted = dimension.weighted === null ? '—' : format1(dimension.weighted);
    lines.push(
      `| ${label} | ${dimension.weight} | ${dimension.items} | ${dimension.na} | ${dimension.gained} | ${score} | ${weighted} | ${dimension.status} |`,
    );
  }

  lines.push('');
  lines.push(`Total: ${format1(report.total)}`);
  lines.push(`Grade: ${report.grade}`);

  if (report.hitGates.length === 0) {
    lines.push(`Cap: not hit (cap value ${report.capValue})`);
    lines.push('Gates hit: none');
  } else {
    const gates = report.hitGates.join(', ');
    lines.push(
      report.capped
        ? `Cap: ${gates} hit, total capped at ${report.capValue}`
        : `Cap: ${gates} hit, cap value ${report.capValue} (total did not exceed the cap)`,
    );
    lines.push(`Gates hit: ${gates}`);
  }

  const applicable = report.dimensions.reduce(
    (sum, dimension) =>
      sum + (dimension.status === 'scored' ? dimension.items - dimension.na : 0),
    0,
  );
  const missing = report.dimensions.reduce((sum, dimension) => sum + dimension.missing, 0);
  // Verified = applicable items - missing - explicitly unverified - scored without an evidence pointer; same source as core coverage.
  const verified =
    applicable - missing - report.unverified.length - report.evidenceMissing;
  lines.push(`Coverage: ${format1(report.coverage * 100)}% (${verified}/${applicable})`);
  lines.push(`Missing items: ${missing}`);
  lines.push(
    report.evidenceMissing === 0
      ? 'Evidence missing: none'
      : `Evidence missing: ${report.evidenceMissing} items (scored without an evidence pointer)`,
  );
  lines.push(`Standard hash: ${report.standardHash.slice(0, 12)}`);
  lines.push(`Checklist hash: ${report.checklistHash.slice(0, 12)}`);
  lines.push(
    report.provisional
      ? report.evidenceMissing > 0
        ? `Provisional: yes (${missing} missing items, ${report.unverified.length} explicitly unverified, ${report.evidenceMissing} missing evidence pointers; treat the result as provisional)`
        : missing > 0
          ? `Provisional: yes (${missing} missing items, ${report.unverified.length} explicitly unverified; treat the result as provisional)`
          : `Provisional: yes (${report.unverified.length} unverified items; treat the result as provisional)`
      : 'Provisional: no',
  );
  if (report.unverified.length === 0) {
    lines.push('Unverified: none');
  } else {
    for (const item of report.unverified) {
      const name = dimensionNames[item.dimension];
      const label =
        name === undefined || name === '' ? item.dimension : `${item.dimension} ${name}`;
      lines.push(
        `Unverified: ${item.id} (${label}): ${item.reason}` +
          (item.next === undefined ? '' : `; next evidence: ${item.next}`),
      );
    }
  }

  if (report.warnings.length === 0) {
    lines.push('Warnings: none');
  } else {
    for (const warning of report.warnings) lines.push(`Warning: ${warning}`);
  }
  return lines;
}
