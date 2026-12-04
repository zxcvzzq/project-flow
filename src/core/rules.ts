/**
 * The 11 structural checks behind check-return: 10 CRs (CR-01/02/04/05/06/07/08/09/11/12)
 * plus DOC-01 (documents declared in doc_impact must appear in the receipt's `## 变更文件`).
 * Each rule is a pure `(context) => Finding[]` function: no file reads, no printing, no exits;
 * the command layer injects file facts and the real diff through `fileFact` / `actualChangedPaths`.
 */

import { makeFinding } from './findings.ts';
import type { Finding } from './findings.ts';
import {
  findUnsupportedPathDeclarations,
  isSupportedPathDeclaration,
  matchPathDeclaration,
  matchesAny,
  normalizePath,
} from './glob.ts';
import { extractChangedPaths, extractFileLineRefs, findReceiptSection } from './receipt.ts';
import type { Receipt } from './receipt.ts';
import { hasSubstantiveContent } from './sections.ts';
import type { TaskPackageCommon } from './task-package.ts';

export type FileFact =
  | { state: 'ok'; lineCount: number }
  | { state: 'missing' }
  | { state: 'outside' }
  | { state: 'unreadable'; reason: string };

export interface CheckContext {
  task: TaskPackageCommon;
  receipt: Receipt;
  /** Receipt path as passed by the user, used as the finding path. */
  receiptPath: string;
  /** Repo-relative path -> file facts (the command layer injects IO). */
  fileFact: (repoRelativePath: string) => FileFact;
  /**
   * Actual changed repo-relative posix paths injected when `--base` is set (the receipt itself excluded).
   * `undefined` means no real diff comparison was made (limited scope), so CR-12 is skipped.
   */
  actualChangedPaths?: readonly string[];
}

export const REQUIRED_FRONT_MATTER_FIELDS = [
  'title',
  'doc_type',
  'status',
  'owner',
  'last_verified',
  'verified_against',
] as const;

export const IMPLEMENTED_RULE_IDS = [
  'CR-01',
  'CR-02',
  'CR-04',
  'CR-05',
  'CR-06',
  'CR-07',
  'CR-08',
  'CR-09',
  'CR-11',
  'CR-12',
] as const;

const DONE_LIKE_STATUSES = new Set(['DONE', 'ACCEPTED', 'MERGED']);

function error(
  context: CheckContext,
  rule: string,
  message: string,
  hint: string,
  line?: number,
): Finding {
  return makeFinding(rule, 'error', message, hint, { path: context.receiptPath, line });
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Word-boundary match: criterion A1 must not be satisfied by A10. */
function containsToken(text: string, token: string): boolean {
  const pattern = new RegExp(`(?:^|[^A-Za-z0-9_-])${escapeRegExp(token)}(?![A-Za-z0-9_-])`, 'm');
  return pattern.test(text);
}

function normalizePerson(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** CR-01: all six required front matter fields are present and non-empty. */
export function checkFrontMatter(context: CheckContext): Finding[] {
  const findings: Finding[] = [];
  for (const field of REQUIRED_FRONT_MATTER_FIELDS) {
    const value: string | undefined = context.receipt.frontMatter[field];
    if (typeof value !== 'string' || value.trim() === '') {
      findings.push(
        error(
          context,
          'CR-01',
          `front matter is missing required field ${field}`,
          `Add ${field} (non-empty) to the receipt front matter`,
          context.receipt.frontMatterLines[field],
        ),
      );
    }
  }
  return findings;
}

/** CR-02: every task package criterion id appears in the receipt body. */
export function checkCriteriaCoverage(context: CheckContext): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const criterion of context.task.criteria) {
    if (seen.has(criterion.id)) continue;
    seen.add(criterion.id);
    if (!containsToken(context.receipt.body, criterion.id)) {
      findings.push(
        error(
          context,
          'CR-02',
          `criterion ${criterion.id} does not appear in the receipt body`,
          `State the conclusion and evidence for criterion ${criterion.id} in the receipt`,
        ),
      );
    }
  }
  return findings;
}

/** CR-04: backtick paths in `## 变更文件` stay within allowed_paths and avoid forbidden_paths. */
export function checkChangedPaths(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '变更文件');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-04',
        'Missing ## 变更文件 section; cannot check changed paths',
        'Add a ## 变更文件 section listing each changed path in backticks',
      ),
    ];
  }

  const declarations = extractChangedPaths(context.receipt);
  if (declarations.length === 0) {
    return [
      error(
        context,
        'CR-04',
        '## 变更文件 section declares no backtick paths',
        'List each changed file inside the section as `path`',
        section.startLine,
      ),
    ];
  }

  const allowed = context.task.allowedPaths;
  if (allowed === undefined) {
    return [
      error(
        context,
        'CR-04',
        'Task package has no allowed_paths; cannot check path scope',
        'Add an allowed_paths array to the --task JSON',
      ),
    ];
  }

  const findings: Finding[] = [];
  const forbidden = context.task.forbiddenPaths ?? [];

  // Preflight: the task package itself must only use forms `src/core/glob.ts` supports.
  // With a bad declaration the scope is indeterminate, so name every offending declaration
  // and stop instead of guessing with the remaining ones.
  const badAllowed = findUnsupportedPathDeclarations(allowed);
  const badForbidden = findUnsupportedPathDeclarations(forbidden);
  for (const declaration of badAllowed) {
    findings.push(
      error(
        context,
        'CR-04',
        `unsupported path declaration in allowed_paths: \`${declaration}\``,
        'Use an exact path, `<dir>/**`, `<dir>/*` or a trailing `*`; a middle wildcard like `tool*.ts` is never matched',
      ),
    );
  }
  for (const declaration of badForbidden) {
    findings.push(
      error(
        context,
        'CR-04',
        `unsupported path declaration in forbidden_paths: \`${declaration}\``,
        'Use an exact path, `<dir>/**`, `<dir>/*` or a trailing `*`; a middle wildcard like `tool*.ts` is never matched',
      ),
    );
  }
  if (badAllowed.length > 0 || badForbidden.length > 0) return findings;

  for (const declaration of declarations) {
    const normalized = normalizePath(declaration.path);
    if (!isSupportedPathDeclaration(declaration.path)) {
      findings.push(
        error(
          context,
          'CR-04',
          `unsupported path declaration in ## 变更文件: \`${declaration.raw}\``,
          'List the concrete changed path; only exact paths, `<dir>/**`, `<dir>/*` and a trailing `*` are matched',
          declaration.line,
        ),
      );
      continue;
    }
    if (matchesAny(forbidden, normalized)) {
      findings.push(
        error(
          context,
          'CR-04',
          `path out of scope: \`${declaration.raw}\` matches forbidden_paths`,
          'Remove that path from ## 变更文件, or drop the forbidden declaration from the task package',
          declaration.line,
        ),
      );
      continue;
    }
    if (!matchesAny(allowed, normalized)) {
      findings.push(
        error(
          context,
          'CR-04',
          `path out of scope: \`${declaration.raw}\` is not in allowed_paths`,
          'Remove that path from ## 变更文件, or declare it in the task package allowed_paths',
          declaration.line,
        ),
      );
    }
  }
  return findings;
}

/** CR-05: every `file:line` reference points at an existing file and a line within it. */
export function checkFileLineRefs(context: CheckContext): Finding[] {
  const findings: Finding[] = [];

  for (const ref of extractFileLineRefs(context.receipt)) {
    const fact = context.fileFact(ref.path);
    if (fact.state === 'outside') {
      findings.push(
        error(
          context,
          'CR-05',
          `file:line reference escapes the repository: \`${ref.raw}\``,
          'References must be relative to --repo and stay inside it',
          ref.receiptLine,
        ),
      );
      continue;
    }
    if (fact.state === 'missing') {
      findings.push(
        error(
          context,
          'CR-05',
          `file:line file does not exist: \`${ref.raw}\``,
          'Fix the reference path, or drop evidence that cannot be reproduced',
          ref.receiptLine,
        ),
      );
      continue;
    }
    if (fact.state === 'unreadable') {
      findings.push(
        error(
          context,
          'CR-05',
          `cannot read the file:line target: \`${ref.raw}\` (${fact.reason})`,
          'Check file permissions, or cite a readable evidence file',
          ref.receiptLine,
        ),
      );
      continue;
    }

    if (ref.line < 1) {
      findings.push(
        error(
          context,
          'CR-05',
          `invalid line number: \`${ref.raw}\` (must be >= 1)`,
          'Use a line that exists in the file',
          ref.receiptLine,
        ),
      );
    } else if (ref.line > fact.lineCount) {
      findings.push(
        error(
          context,
          'CR-05',
          `line number beyond end of file: \`${ref.raw}\` (file has ${fact.lineCount} lines)`,
          'Use a line that exists in the file, or update the evidence',
          ref.receiptLine,
        ),
      );
    }
  }
  return findings;
}

/** CR-06: the body shows red-before-green (先红 then 后绿), or exit 1 and exit 0 with red first. */
export function checkFirstRedThenGreen(context: CheckContext): Finding[] {
  const body = context.receipt.body;

  const redIndex = body.indexOf('先红');
  const greenIndex = body.indexOf('后绿');
  const redGreen = redIndex !== -1 && greenIndex !== -1 && redIndex < greenIndex;

  const exit1 = /exit[ \t]+1(?![0-9])/i.exec(body);
  const exit0 = /exit[ \t]+0(?![0-9])/i.exec(body);
  const exitCodes =
    exit1 !== null && exit0 !== null && (exit1.index ?? Number.POSITIVE_INFINITY) < (exit0.index ?? Number.NEGATIVE_INFINITY);

  if (redGreen || exitCodes) return [];
  return [
    error(
      context,
      'CR-06',
      'No red-before-green record: need "先红" before "后绿", or exit 1 before exit 0',
      'In ## 验证证据 write the failing output before the fix (exit 1), then the passing output after it (exit 0)',
    ),
  ];
}

/** status uses only the first token: `DONE (docs only; unverified)` is judged as `DONE`. */
function firstStatusToken(raw: string): string {
  const token = raw
    .trim()
    .toUpperCase()
    .split(/[\s（(）)；;,，]+/)
    .find((part) => part !== '');
  return token ?? '';
}

/** CR-07: `## 未验证` must exist; with real content, status must not be DONE/ACCEPTED/MERGED. */
export function checkUnverifiedStatus(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '未验证');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-07',
        'Missing ## 未验证 section: whether anything is unverified is undeclared',
        'Add a ## 未验证 section; write "无" when nothing is unverified',
      ),
    ];
  }

  if (!hasSubstantiveContent(section.content)) return [];

  const status = firstStatusToken(context.receipt.frontMatter.status ?? '');
  if (!DONE_LIKE_STATUSES.has(status)) return [];

  return [
    error(
      context,
      'CR-07',
      `the 未验证 section has content but status=${status}`,
      'Set status to DONE_WITH_UNVERIFIED / BLOCKED, or clear the unverified items',
      section.startLine,
    ),
  ];
}

/** CR-08: reviewer differs from the receipt front matter owner (the implementer). */
export function checkReviewerIndependence(context: CheckContext): Finding[] {
  const reviewer = context.task.reviewer?.trim();
  if (reviewer === undefined || reviewer === '') {
    return [
      error(
        context,
        'CR-08',
        'Task package has no reviewer; cannot check review independence',
        'Add a reviewer (not the implementer) to the --task JSON',
      ),
    ];
  }

  const owner = (context.receipt.frontMatter.owner ?? '').trim();
  if (owner === '') return []; // missing owner is reported by CR-01; avoid duplicates

  if (normalizePerson(reviewer) !== normalizePerson(owner)) return [];

  return [
    error(
      context,
      'CR-08',
      `reviewer is the implementer: ${owner}`,
      'Have someone other than the implementer review; update the task package reviewer or receipt owner',
      context.receipt.frontMatterLines.owner,
    ),
  ];
}

/** CR-09: `## 经验系统交付检查` exists and is non-empty ("无新增经验/知识/规则" counts). */
export function checkExperienceSection(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '经验系统交付检查');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-09',
        'Missing ## 经验系统交付检查 section',
        'Add the section; write "无新增经验/知识/规则" when nothing was added',
      ),
    ];
  }

  if (hasSubstantiveContent(section.content)) return [];

  return [
    error(
      context,
      'CR-09',
      '## 经验系统交付检查 section is empty',
      'Record the experience found and why it was adopted; write "无新增经验/知识/规则" when nothing was added',
      section.startLine,
    ),
  ];
}

/**
 * CR-11: `## 本次发现` exists and is non-empty; write an explicit "无" or "无新增" when there is nothing.
 * "无"/"无新增..." answers count as non-empty like real findings, so only a missing or empty section is caught.
 */
export function checkDiscoverySection(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '本次发现');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-11',
        'Missing ## 本次发现 section',
        'Add the ## 本次发现 section; write "无" or "无新增" when there is nothing',
      ),
    ];
  }

  if (section.content.trim() === '') {
    return [
      error(
        context,
        'CR-11',
        '## 本次发现 section is empty',
        'Record findings inside the section; write "无" or "无新增" when there are none',
        section.startLine,
      ),
    ];
  }

  return [];
}

/**
 * CR-12: actual changes are a subset of the receipt's `## 变更文件` declarations (runs only when `actualChangedPaths` is supplied).
 * An undeclared path -> error naming it; a declared path with no actual change -> warning only, not blocking.
 * Declared paths use the single matcher in `src/core/glob.ts` (`matchesAny`), so declarations like `src/**` are not false positives.
 */
export function checkActualDiff(context: CheckContext): Finding[] {
  const actual = context.actualChangedPaths;
  if (actual === undefined) return [];

  const actualPaths = [
    ...new Set(
      actual
        .map((path) => normalizePath(path))
        .filter((path) => path !== ''),
    ),
  ];

  const declarations: Array<{ path: string; raw: string; line: number }> = [];
  const seen = new Set<string>();
  for (const declaration of extractChangedPaths(context.receipt)) {
    const normalized = normalizePath(declaration.path);
    if (normalized === '' || seen.has(normalized)) continue;
    seen.add(normalized);
    declarations.push({ path: normalized, raw: declaration.raw, line: declaration.line });
  }
  // Declarations are patterns here, so the shared matcher's four forms apply; an unsupported
  // form is named instead of silently matching nothing (or, worse, matching differently than
  // the delivery scope check would).
  const findings: Finding[] = [];
  const usable: Array<{ path: string; raw: string; line: number }> = [];
  for (const declaration of declarations) {
    if (!isSupportedPathDeclaration(declaration.path)) {
      findings.push(
        error(
          context,
          'CR-12',
          `unsupported path declaration in ## 变更文件: \`${declaration.raw}\``,
          'Use an exact path, `<dir>/**`, `<dir>/*` or a trailing `*`; a middle wildcard like `tool*.ts` is never matched',
          declaration.line,
        ),
      );
      continue;
    }
    usable.push(declaration);
  }
  const declaredPaths = usable.map((declaration) => declaration.path);

  for (const path of actualPaths) {
    if (matchesAny(declaredPaths, path)) continue;
    findings.push(
      error(
        context,
        'CR-12',
        `actual change not declared in ## 变更文件: \`${path}\``,
        'Add that path to ## 变更文件 or revert the change; confirm --base matches the actual change scope',
      ),
    );
  }

  for (const declaration of usable) {
    // Credit the declaration against the actual paths with the single matcher (a `src/**`
    // declaration is satisfied by any actual change below `src/`, same as in delivery scope checks).
    if (actualPaths.some((path) => matchPathDeclaration(declaration.path, path))) continue;
    findings.push(
      makeFinding(
        'CR-12',
        'warning',
        `declared in ## 变更文件 but not actually changed: \`${declaration.raw}\``,
        'Remove that path from ## 变更文件, or confirm whether --base points at the intended starting point',
        { path: context.receiptPath, line: declaration.line },
      ),
    );
  }
  return findings;
}

/**
 * DOC-01: every task package `doc_impact.update` path must appear in the receipt's `## 变更文件`.
 *
 * Both sides are posix-normalized and compared **exactly** (a `docs/**` declaration does not cover a specific document);
 * Each missing path is an error naming it; note-only or undeclared doc_impact produces no finding.
 * Only reads `task.docImpact` (shared parser output); the task package is not re-parsed here.
 */
export function checkDocImpact(context: CheckContext): Finding[] {
  const update = [...new Set((context.task.docImpact?.update ?? []).map((path) => normalizePath(path)))].filter(
    (path) => path !== '',
  );
  if (update.length === 0) return [];

  const declared = new Set(
    extractChangedPaths(context.receipt).map((declaration) => normalizePath(declaration.path)),
  );
  return update
    .filter((path) => !declared.has(path))
    .map((path) =>
      error(
        context,
        'DOC-01',
        `doc_impact update path does not appear in ## 变更文件: \`${path}\``,
        'Add that document to ## 变更文件; if it is really not updated, remove it from doc_impact.update and explain why',
      ),
    );
}

/** Routing/legacy contract escalation template: only required when estimate or delivery is present. */
export function checkEscalationTemplate(context: CheckContext): Finding[] {
  const contractPresent = context.task.estimate?.source === 'package' || context.task.delivery !== undefined;
  if (!contractPresent) return [];
  const section = findReceiptSection(context.receipt, '需要决定');
  if (section === undefined) {
    return [error(context, 'CR-13', 'missing required section ## 需要决定', 'Add ## 需要决定; write 无 when there are no decisions')];
  }
  if (/^无(?:新增)?\s*$/.test(section.content.trim())) return [];
  const fields = ['needs', 'blocking', 'question', 'options', 'recommendation', 'consequence'] as const;
  const findings: Finding[] = [];
  const entries = section.content
    .split(/(?=^- needs:\s*[^\n]*)/m)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && !/^无/.test(entry));
  if (entries.length === 0) {
    findings.push(error(context, 'CR-13', 'missing field needs in ## 需要决定', 'Add a six-field needs entry'));
  }
  for (const entry of entries) {
    for (const field of fields) {
      const match = new RegExp(`(?:^|\\n)- ${field}:\\s*([^\\n]*)`, 'm').exec(entry);
      if (!match) {
        findings.push(error(context, 'CR-13', `missing field ${field} in ## 需要决定`, `Add - ${field}: with a non-empty value`));
        continue;
      }
      const value = (match[1] ?? '').trim();
      if (value === '') findings.push(error(context, 'CR-13', `field ${field} is empty in ## 需要决定`, `Add a non-empty ${field} value`));
      if (field === 'needs' && !['user', 'lead', 'astra'].includes(value)) {
        findings.push(error(context, 'CR-13', 'needs must be user, lead or astra', 'Use needs: user, needs: lead or needs: astra'));
      }
      if (field === 'blocking' && !['true', 'false'].includes(value)) {
        findings.push(error(context, 'CR-13', 'blocking must be true or false', 'Use blocking: true or blocking: false'));
      }
    }
  }
  return findings;
}

/** Runs in rule-id order; output is stable for diffs. */
export function checkAll(context: CheckContext): Finding[] {
  return [
    ...checkFrontMatter(context),
    ...checkCriteriaCoverage(context),
    ...checkChangedPaths(context),
    ...checkFileLineRefs(context),
    ...checkFirstRedThenGreen(context),
    ...checkUnverifiedStatus(context),
    ...checkReviewerIndependence(context),
    ...checkExperienceSection(context),
    ...checkDiscoverySection(context),
    ...checkActualDiff(context),
    ...checkDocImpact(context),
    ...checkEscalationTemplate(context),
  ];
}
