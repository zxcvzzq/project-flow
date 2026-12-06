/**
 * Pure core for `brief`: task package v0.1 (input) parsing + deterministic Markdown rendering.
 *
 * No file reads, printing or exits here; IO and exit codes live in `src/commands/brief.ts`.
 * Rendering depends only on the task package and optional role card: no timestamps, no filesystem order,
 * and the same input renders byte-identically.
 */

import { TaskPackageError, parseTaskPackageJson } from './task-package.ts';
import type { CheckContract } from './check-contract.ts';
import type { TaskPackageDocImpact, TaskPackageParseResult } from './task-package.ts';
import type { TaskPackageEstimate, TaskPackageDelivery } from './task-package.ts';

/** Experience budget: inject at most the first 3 candidates. */
export const MAX_EXPERIENCE_CANDIDATES = 3;

/** Roles allowed in task package v0.1 (DESIGN §6.2). */
export const ROLE_VALUES = ['auditor', 'builder', 'reviewer', 'ops'] as const;
export type BriefRole = (typeof ROLE_VALUES)[number];

export interface BriefCriterion {
  id: string;
  statement?: string;
  evidence?: string;
}

export interface BriefReading {
  path: string;
  section?: string;
}

export interface BriefRepo {
  path?: string;
  head?: string;
}

export interface BriefAccess {
  readOnly?: boolean;
  allowedPaths?: string[];
  forbiddenPaths?: string[];
}

export interface BriefOutputSchema {
  columns?: string[];
  sections?: string[];
  maxWords?: number;
}

export interface BriefReview {
  reviewer?: string;
  level?: string;
}

export interface BriefExperienceCandidate {
  id?: string;
  hit?: string;
  rule?: string;
  why?: string;
  evidence?: string;
}

export interface BriefExperienceRejection {
  id?: string;
  reason?: string;
}

export interface BriefExperienceAddition {
  id?: string;
  reason?: string;
}

export interface BriefExperience {
  /** Project/kit library search conclusion; when set the task book shows the search record before candidates. */
  note?: string;
  candidates?: BriefExperienceCandidate[];
  rejected?: BriefExperienceRejection[];
  added?: BriefExperienceAddition[];
}

export interface BriefTaskPackage {
  id: string;
  title?: string;
  role: BriefRole;
  objective: string;
  nonGoals?: string[];
  repo?: BriefRepo;
  access?: BriefAccess;
  requiredReading?: BriefReading[];
  risk?: string;
  criteria: BriefCriterion[];
  redLines?: string[];
  outputSchema?: BriefOutputSchema;
  review?: BriefReview;
  experience?: BriefExperience;
  /** Task package `doc_impact`: produced by the shared parser, rendering never re-validates. */
  docImpact?: TaskPackageDocImpact;
  planVersion?: number;
  estimate?: TaskPackageEstimate;
  delivery?: TaskPackageDelivery;
  checkContract?: CheckContract;
}

export interface BriefParseResult {
  task: BriefTaskPackage;
  /** Migration/conflict warnings from the shared parser; the command layer writes them to stderr verbatim. */
  warnings: string[];
}

/** Task package parse/validation failure; the message must name the offending field. */
export class BriefPackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BriefPackageError';
  }
}

export interface BriefRoleCard {
  /** Path shown in the `## Role card (<path>)` heading (verbatim argument, absolute by default). */
  path: string;
  /** Role card body quoted verbatim (rendering only trims trailing newlines for stable section joins). */
  content: string;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireObject(value: unknown, field: string): JsonObject {
  if (!isObject(value)) {
    throw new BriefPackageError(`Task package field ${field} must be an object.`);
  }
  return value;
}

function has(record: JsonObject, key: string): boolean {
  return Object.hasOwn(record, key);
}

function stringField(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new BriefPackageError(`Task package field ${field} must be a string.`);
  }
  return value.trim();
}

function nonEmptyStringField(value: unknown, field: string): string {
  const text = stringField(value, field);
  if (text === '') {
    throw new BriefPackageError(`Task package field ${field} must be a non-empty string.`);
  }
  return text;
}

function optionalStringField(record: JsonObject, key: string, field: string): string | undefined {
  if (!has(record, key)) return undefined;
  return stringField(record[key], field);
}

function optionalNonEmptyStringField(
  record: JsonObject,
  key: string,
  field: string,
): string | undefined {
  if (!has(record, key)) return undefined;
  return nonEmptyStringField(record[key], field);
}

function stringListField(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new BriefPackageError(`Task package field ${field} must be an array of strings.`);
  }
  return value.map((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new BriefPackageError(`Task package field ${field}[${index}] must be a non-empty string.`);
    }
    return item.trim();
  });
}

function optionalStringListField(
  record: JsonObject,
  key: string,
  field: string,
): string[] | undefined {
  if (!has(record, key)) return undefined;
  return stringListField(record[key], field);
}

function parseRepo(value: unknown): BriefRepo {
  const record = requireObject(value, 'repo');
  const repo: BriefRepo = {};
  const path = optionalNonEmptyStringField(record, 'path', 'repo.path');
  const head = optionalNonEmptyStringField(record, 'head', 'repo.head');
  if (path !== undefined) repo.path = path;
  if (head !== undefined) repo.head = head;
  return repo;
}

function parseRequiredReading(value: unknown): BriefReading[] {
  if (!Array.isArray(value)) {
    throw new BriefPackageError('Task package field required_reading must be an array.');
  }
  return value.map((item, index) => {
    const record = requireObject(item, `required_reading[${index}]`);
    const reading: BriefReading = {
      path: nonEmptyStringField(record.path, `required_reading[${index}].path`),
    };
    const section = optionalStringField(record, 'section', `required_reading[${index}].section`);
    if (section !== undefined) reading.section = section;
    return reading;
  });
}

function parseOutputSchema(value: unknown): BriefOutputSchema {
  const record = requireObject(value, 'output_schema');
  const schema: BriefOutputSchema = {};
  const columns = optionalStringListField(record, 'columns', 'output_schema.columns');
  const sections = optionalStringListField(record, 'sections', 'output_schema.sections');
  if (columns !== undefined) schema.columns = columns;
  if (sections !== undefined) schema.sections = sections;
  if (has(record, 'max_words')) {
    const maxWords = record.max_words;
    if (typeof maxWords !== 'number' || !Number.isInteger(maxWords) || maxWords <= 0) {
      throw new BriefPackageError('Task package field output_schema.max_words must be a positive integer.');
    }
    schema.maxWords = maxWords;
  }
  return schema;
}

function parseCandidate(value: unknown, field: string): BriefExperienceCandidate {
  const record = requireObject(value, field);
  const candidate: BriefExperienceCandidate = {};
  for (const key of ['id', 'hit', 'rule', 'why', 'evidence'] as const) {
    const text = optionalStringField(record, key, `${field}.${key}`);
    if (text !== undefined) candidate[key] = text;
  }
  return candidate;
}

function parseRejection(value: unknown, field: string): BriefExperienceRejection {
  const record = requireObject(value, field);
  const rejection: BriefExperienceRejection = {};
  for (const key of ['id', 'reason'] as const) {
    const text = optionalStringField(record, key, `${field}.${key}`);
    if (text !== undefined) rejection[key] = text;
  }
  return rejection;
}

function parseAddition(value: unknown, field: string): BriefExperienceAddition {
  const record = requireObject(value, field);
  const addition: BriefExperienceAddition = {};
  for (const key of ['id', 'reason'] as const) {
    const text = optionalStringField(record, key, `${field}.${key}`);
    if (text !== undefined) addition[key] = text;
  }
  return addition;
}

function parseExperience(value: unknown): BriefExperience {
  const record = requireObject(value, 'experience');
  const experience: BriefExperience = {};

  const note = optionalStringField(record, 'note', 'experience.note');
  if (note !== undefined) experience.note = note;

  if (has(record, 'candidates')) {
    if (!Array.isArray(record.candidates)) {
      throw new BriefPackageError('Task package field experience.candidates must be an array.');
    }
    experience.candidates = record.candidates.map((item, index) =>
      parseCandidate(item, `experience.candidates[${index}]`),
    );
  }
  if (has(record, 'rejected')) {
    if (!Array.isArray(record.rejected)) {
      throw new BriefPackageError('Task package field experience.rejected must be an array.');
    }
    experience.rejected = record.rejected.map((item, index) =>
      parseRejection(item, `experience.rejected[${index}]`),
    );
  }
  if (has(record, 'added')) {
    if (!Array.isArray(record.added)) {
      throw new BriefPackageError('Task package field experience.added must be an array.');
    }
    experience.added = record.added.map((item, index) =>
      parseAddition(item, `experience.added[${index}]`),
    );
  }
  return experience;
}

/**
 * Parse task package v0.1.
 *
 * The shared parser normalizes `id`/`criteria`/`access`/`review` (flat top level wins,
 * legacy nesting stays readable with migration/conflict warnings); this parses brief-specific fields.
 * Required: `id`, `role`, `objective`, `criteria` (non-empty, each with an `id`).
 * Wrong types, missing required fields and out-of-enum roles throw `BriefPackageError` naming the field;
 * unknown fields are ignored, never guessed or defaulted.
 */
export function parseBriefTaskPackage(text: string): BriefParseResult {
  let parsed: TaskPackageParseResult;
  try {
    parsed = parseTaskPackageJson(text);
  } catch (error) {
    if (error instanceof TaskPackageError) {
      throw new BriefPackageError(error.message);
    }
    throw error;
  }
  const { raw, task: common, warnings } = parsed;

  const roleText = nonEmptyStringField(raw.role, 'role');
  if (!(ROLE_VALUES as readonly string[]).includes(roleText)) {
    throw new BriefPackageError(
      `Task package field role must be one of: ${ROLE_VALUES.join(', ')}.`,
    );
  }
  const role = roleText as BriefRole;
  const objective = nonEmptyStringField(raw.objective, 'objective');

  const task: BriefTaskPackage = {
    id: common.id,
    role,
    objective,
    criteria: common.criteria,
    estimate: common.estimate,
    delivery: common.delivery,
  };

  if (common.title !== undefined) {
    if (common.title === '') {
      throw new BriefPackageError('Task package field title must be a non-empty string.');
    }
    task.title = common.title;
  }

  const nonGoals = optionalStringListField(raw, 'non_goals', 'non_goals');
  if (nonGoals !== undefined) task.nonGoals = nonGoals;

  if (has(raw, 'repo')) task.repo = parseRepo(raw.repo);
  if (has(raw, 'required_reading')) {
    task.requiredReading = parseRequiredReading(raw.required_reading);
  }

  const risk = optionalNonEmptyStringField(raw, 'risk', 'risk');
  if (risk !== undefined) task.risk = risk;

  const redLines = optionalStringListField(raw, 'red_lines', 'red_lines');
  if (redLines !== undefined) task.redLines = redLines;

  if (has(raw, 'output_schema')) task.outputSchema = parseOutputSchema(raw.output_schema);

  // Rendering keeps the access/review shape; the shared parser already normalized input, so there is no second path.
  const access: BriefAccess = {};
  if (common.readOnly !== undefined) access.readOnly = common.readOnly;
  if (common.allowedPaths !== undefined) access.allowedPaths = common.allowedPaths;
  if (common.forbiddenPaths !== undefined) access.forbiddenPaths = common.forbiddenPaths;
  if (Object.keys(access).length > 0 || has(raw, 'access')) task.access = access;

  const review: BriefReview = {};
  if (common.reviewer !== undefined) review.reviewer = common.reviewer;
  if (common.reviewLevel !== undefined) review.level = common.reviewLevel;
  if (Object.keys(review).length > 0 || has(raw, 'review')) task.review = review;

  if (has(raw, 'experience')) task.experience = parseExperience(raw.experience);

  if (common.docImpact !== undefined) task.docImpact = common.docImpact;

  if (has(raw, 'plan_version')) {
    const planVersion = raw.plan_version;
    if (typeof planVersion !== 'number' || !Number.isFinite(planVersion)) {
      throw new BriefPackageError('Task package field plan_version must be a number.');
    }
    task.planVersion = planVersion;
  }

  if (common.checkContract !== undefined) task.checkContract = common.checkContract;

  return { task, warnings };
}

/** Compatibility entry: returns the task only; use parseBriefTaskPackage when you need migration warnings. */
export function parseBriefTask(text: string): BriefTaskPackage {
  return parseBriefTaskPackage(text).task;
}

const PLACEHOLDER = 'TODO';
const REVIEWER_PLACEHOLDER = 'TBD';

function definedText(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text === undefined || text === '' ? undefined : text;
}

/** Single-line fallback: missing/blank becomes the placeholder and newlines collapse to spaces. */
function inline(value: string | undefined): string {
  return (definedText(value) ?? PLACEHOLDER).replace(/\r?\n/g, ' ');
}

/** Markdown table cell: flatten newlines and escape pipes. */
function tableCell(value: string | undefined): string {
  return inline(value).replace(/\|/g, '\\|');
}

function joinItems(values: string[] | undefined): string {
  const items = (values ?? []).map((item) => item.trim()).filter(Boolean);
  return items.length === 0 ? PLACEHOLDER : items.join(', ');
}

function listOrPlaceholder(values: string[] | undefined): string[] {
  const items = (values ?? []).map((item) => item.trim()).filter(Boolean);
  return items.length === 0 ? [`- ${PLACEHOLDER}`] : items.map((item) => `- ${item}`);
}

/** Front matter scalar: quote only when YAML could break. */
function yamlScalar(value: string): string {
  if (value === '') return '""';
  if (/[:#\[\]{}&*!|>'"%@`]/.test(value) || /^\s|\s$/.test(value)) {
    return JSON.stringify(value);
  }
  return value;
}

function renderFrontMatter(task: BriefTaskPackage): string {
  return [
    '---',
    `title: ${yamlScalar(`Task book · ${task.id}`)}`,
    'doc_type: task',
    'status: READY',
    'owner: unassigned',
    `reviewer: ${yamlScalar(definedText(task.review?.reviewer) ?? REVIEWER_PLACEHOLDER)}`,
    `verified_against: ${yamlScalar(definedText(task.repo?.head) ?? PLACEHOLDER)}`,
    `risk: ${yamlScalar(definedText(task.risk) ?? PLACEHOLDER)}`,
    '---',
  ].join('\n');
}

function renderBasicInfo(task: BriefTaskPackage): string {
  const readings = task.requiredReading ?? [];
  return [
    '## Basic info',
    '',
    `- Role: ${definedText(task.role) ?? PLACEHOLDER}`,
    `- Reviewer: ${definedText(task.review?.reviewer) ?? REVIEWER_PLACEHOLDER}`,
    `- Review level: ${definedText(task.review?.level) ?? PLACEHOLDER}`,
    `- Repository: ${definedText(task.repo?.path) ?? PLACEHOLDER}`,
    `- HEAD: ${definedText(task.repo?.head) ?? PLACEHOLDER}`,
    `- Read-only: ${renderReadOnly(task.access?.readOnly)}`,
    `- Allowed paths: ${joinItems(task.access?.allowedPaths)}`,
    `- Forbidden paths: ${joinItems(task.access?.forbiddenPaths)}`,
    `- Risk: ${definedText(task.risk) ?? PLACEHOLDER}`,
    '',
    '### Required reading',
    '',
    ...(readings.length === 0
      ? [`- ${PLACEHOLDER}`]
      : readings.map(
          (reading) =>
            `- ${inline(reading.path)}${definedText(reading.section) === undefined ? '' : ` (${inline(reading.section)})`}`,
        )),
  ].join('\n');
}

function renderReadOnly(value: boolean | undefined): string {
  if (value === undefined) return PLACEHOLDER;
  return value ? 'yes' : 'no';
}

function renderGoals(task: BriefTaskPackage): string {
  return [
    '## Goals and non-goals',
    '',
    '### Goal',
    '',
    inline(task.objective),
    '',
    '### Non-goals',
    '',
    ...listOrPlaceholder(task.nonGoals),
  ].join('\n');
}

function renderWorkItems(task: BriefTaskPackage): string {
  const lines = ['## Work items', ''];
  task.criteria.forEach((criterion, index) => {
    if (index > 0) lines.push('');
    lines.push(`### ${inline(criterion.id)}. ${inline(criterion.statement)}`);
    lines.push('');
    const evidence = definedText(criterion.evidence);
    lines.push(`- Evidence: ${evidence === undefined ? PLACEHOLDER : `\`${inline(evidence)}\``}`);
  });
  return lines.join('\n');
}

function renderCriteria(task: BriefTaskPackage): string {
  return [
    '## Acceptance criteria',
    '',
    '| ID | Observable outcome | Evidence |',
    '|---|---|---|',
    ...task.criteria.map(
      (criterion) =>
        `| ${tableCell(criterion.id)} | ${tableCell(criterion.statement)} | ${tableCell(criterion.evidence)} |`,
    ),
  ].join('\n');
}

function renderCheckContract(contract: CheckContract): string {
  const lines = [
    '## Check contract',
    '',
    `- Schema version: ${contract.schemaVersion}`,
    `- Plan version: ${contract.planVersion}`,
    `- Object version: ${contract.objectVersion}`,
  ];
  for (const check of contract.checks) {
    lines.push('');
    lines.push(`### ${inline(check.checkId)} (${inline(check.criterionId)})`);
    lines.push('');
    lines.push(`- Criterion: ${inline(check.criterionId)}`);
    lines.push(`- Criticality: ${check.criticality}`);
    lines.push(`- Evidence mode: ${check.evidenceMode}`);
    lines.push(`- Expected: ${inline(check.expected)}`);
    const probePart = check.counterexample.probeId === undefined
      ? ''
      : ` (probeId: ${inline(check.counterexample.probeId)})`;
    lines.push(
      `- Counterexample: ${inline(check.counterexample.caseId)}${probePart} — stimulus: ${inline(check.counterexample.stimulus)}; rejectIf: ${inline(check.counterexample.rejectIf)}`,
    );
    lines.push(`- Seats: owner=${inline(check.owner)}, reviewer=${inline(check.reviewer)}`);
  }
  return lines.join('\n');
}

function renderSelfCheck(): string {
  return [
    '## Pre-work self-check',
    '',
    'Answer every item before starting; do not leave blanks:',
    '',
    '- Scope and permissions: TODO',
    '- Transactions and side effects: TODO',
    '- Idempotency and concurrency: TODO',
    '- Rejection paths: TODO',
    '- Red lines: TODO',
  ].join('\n');
}

function renderExperience(task: BriefTaskPackage): string {
  const note = definedText(task.experience?.note);
  const candidates = task.experience?.candidates ?? [];
  const rejected = task.experience?.rejected ?? [];
  const added = task.experience?.added ?? [];
  const lines = ['## Experience', ''];

  // Search record first: which libraries were searched and the conclusion, then candidates/rejected.
  if (note !== undefined) {
    lines.push('### Search record', '', note);
  }

  if (candidates.length === 0) {
    if (note === undefined) {
      lines.push('No hits');
    } else {
      lines.push('', 'No candidates injected.');
    }
  } else {
    if (note !== undefined) lines.push('');
    candidates.slice(0, MAX_EXPERIENCE_CANDIDATES).forEach((candidate, index) => {
      if (index > 0) lines.push('');
      const id = definedText(candidate.id) ?? `candidate ${index + 1}`;
      const hit = definedText(candidate.hit);
      lines.push(`### ${inline(id)}${hit === undefined ? '' : ` (hit: ${inline(hit)})`}`);
      lines.push('');
      lines.push(`- Rule: ${inline(candidate.rule)}`);
      lines.push(`- Why: ${inline(candidate.why)}`);
      lines.push(`- Evidence: ${inline(candidate.evidence)}`);
    });
  }

  if (rejected.length > 0) {
    lines.push('', '### Rejected', '');
    for (const item of rejected) {
      lines.push(`- ${inline(item.id)}: ${inline(item.reason)}`);
    }
  }
  if (added.length > 0) {
    lines.push('', '### Added', '');
    for (const item of added) {
      lines.push(`- ${inline(item.id)}: ${inline(item.reason)}`);
    }
  }
  return lines.join('\n');
}

/**
 * `## Document impact`: list each update path, show the note, or write "not declared".
 *
 * The undeclared stderr warning belongs to the command layer; rendering depends only on the task package.
 */
function renderDocImpact(task: BriefTaskPackage): string {
  const update = task.docImpact?.update ?? [];
  const note = definedText(task.docImpact?.note);
  if (update.length === 0 && note === undefined) {
    return ['## Document impact', '', 'not declared'].join('\n');
  }
  const lines = ['## Document impact', ''];
  for (const path of update) {
    lines.push(`- Needs update: \`${inline(path)}\``);
  }
  if (note !== undefined) {
    lines.push(`- Note: ${inline(note)}`);
  }
  return lines.join('\n');
}

function renderRoleCard(roleCard: BriefRoleCard): string {
  // Trim only trailing newlines for stable section joins; keep every other character.
  return [`## Role card (${roleCard.path})`, '', roleCard.content.replace(/\n+$/, '')].join('\n');
}

function renderRedLines(task: BriefTaskPackage): string {
  const redLines = (task.redLines ?? []).map((item) => item.trim()).filter(Boolean);
  const items = redLines.length === 0 ? [`- [ ] ${PLACEHOLDER}`] : redLines.map((item) => `- [ ] ${item}`);
  return [
    '## Red lines',
    '',
    'Confirm each line is untouched; stop and report on any hit:',
    '',
    ...items,
  ].join('\n');
}

function renderOutputSchema(task: BriefTaskPackage): string {
  const columns = (task.outputSchema?.columns ?? []).map((item) => item.trim()).filter(Boolean);
  const sections = (task.outputSchema?.sections ?? []).map((item) => item.trim()).filter(Boolean);
  const maxWords = task.outputSchema?.maxWords;
  return [
    '## Output schema',
    '',
    `- Table columns: ${columns.length === 0 ? 'Criterion | Verdict | Evidence' : columns.join(' | ')}`,
    `- Fixed sections: ${sections.length === 0 ? '改动文件、验证证据、未验证、经验系统交付检查' : sections.join(', ')}`,
    `- Word limit: ${maxWords === undefined ? PLACEHOLDER : String(maxWords)}`,
  ].join('\n');
}

function renderVerificationPlan(): string {
  return [
    '## Verification plan',
    '',
    '- Static checks: run the existing repository commands (TODO)',
    '- Unit/integration: give a command and exit code per criterion (TODO)',
    '- Negative cases: invalid input must exit 2 without a stack trace (TODO)',
    '- Unverified: list uncovered environments and scenarios (TODO)',
  ].join('\n');
}

function renderEstimate(task: BriefTaskPackage): string {
  const estimate = task.estimate ?? {
    minutes: 30, extensionMinutes: 15, confidence: 'medium' as const, basis: 'default estimate',
    source: 'default' as const, fallback: [], calls: null, tokens: null,
  };
  const delivery = task.delivery ?? { requireCommit: false, checkReturn: false, base: 'HEAD' };
  const identities = [
    `- Primary: ${estimate.primary ?? 'role/profile default'}`,
    `- Fallback identities: ${estimate.fallback.length === 0 ? 'none' : estimate.fallback.join(', ')}`,
  ];
  return [
    '## 派单预算',
    '',
    `- Effective minutes: ${estimate.minutes}`,
    `- Extension minutes: ${estimate.extensionMinutes}`,
    `- Source: ${estimate.source}`,
    `- Confidence: ${estimate.confidence}`,
    `- Basis: ${estimate.basis}`,
    ...identities,
    `- Agent / model / effort: ${estimate.agent ?? 'unknown'} / ${estimate.model ?? 'unknown'} / ${estimate.effort ?? 'null'}`,
    `- Calls / tokens: ${estimate.calls ?? 'unknown'} / ${estimate.tokens ?? 'unknown'}`,
    `- requireCommit: ${delivery.requireCommit}`,
    `- checkReturn: ${delivery.checkReturn}`,
    `- delivery.base: ${delivery.base}`,
  ].join('\n');
}

function renderDecisionTemplate(): string {
  return [
    '## 需要决定',
    '',
    '- needs: lead',
    '- blocking: true',
    '- question: ',
    '- options: ',
    '- recommendation: ',
    '- consequence: ',
    '',
    '待你决定（0 项）',
  ].join('\n');
}

function renderDelivery(task: BriefTaskPackage): string {
  const delivery = task.delivery ?? { requireCommit: false, checkReturn: false, base: 'HEAD' };
  const commitLine = delivery.requireCommit
    ? '- Hand off: stage and commit the implementation and delivery receipt; never push'
    : '- Hand off: leave implementation and delivery receipt changes uncommitted';
  const checkLine = delivery.checkReturn
    ? '- Check return: run and require a passing check-return for the fixed base'
    : '- Check return: not required by the delivery contract';
  return [
    '## Delivery',
    '',
    `- Receipt: docs/engineering/tasks/交付-${inline(task.id)}.md`,
    commitLine,
    checkLine,
    '- Report back: changed files, commands and exit codes, unverified items, deviations',
  ].join('\n');
}

/**
 * Render the task book. Fixed order: front matter -> title -> basic info -> goals and non-goals -> work items
 * -> acceptance criteria -> pre-work self-check -> experience -> document impact -> (role card) -> red lines -> output schema
 * -> verification plan -> delivery.
 *
 * The role card is the only optional whole section; without it there is no `## Role card` and no empty section.
 */
export function renderBrief(task: BriefTaskPackage, roleCard?: BriefRoleCard): string {
  const heading = `# Task book · ${inline(task.id)}${definedText(task.title) === undefined ? '' : ` ${inline(task.title)}`}`;
  const parts = [
    renderFrontMatter(task),
    heading,
    renderBasicInfo(task),
    renderGoals(task),
    renderWorkItems(task),
    renderCriteria(task),
    ...(task.checkContract !== undefined ? [renderCheckContract(task.checkContract)] : []),
    renderSelfCheck(),
    renderExperience(task),
    renderDocImpact(task),
  ];
  if (roleCard !== undefined) {
    parts.push(renderRoleCard(roleCard));
  }
  parts.push(
    renderRedLines(task),
    renderOutputSchema(task),
    renderVerificationPlan(),
    renderEstimate(task),
    renderDecisionTemplate(),
    renderDelivery(task),
  );
  return `${parts.join('\n\n')}\n`;
}
