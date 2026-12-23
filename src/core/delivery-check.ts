/**
 * Pure aggregation core for the read-only delivery preflight.
 *
 * No filesystem, git invocation, network, environment, or clock access belongs here.
 * Reused validators live in their owning modules; this file only merges their
 * results, derives warnings and exit codes, parses git diagnostics, and renders text.
 */

import type { ValidateTaskResult } from '../commands/task.ts';
import type { CheckReturnData } from '../commands/check-return.ts';
import type { ReceiptCheckReport } from './receipt-helper.ts';

export const DELIVERY_CHECK_SCHEMA_VERSION = 1 as const;
export const DELIVERY_CHECK_COMMAND = 'delivery-check' as const;
export const DELIVERY_CHECK_BOUNDARY = 'mechanical-preflight-only' as const;

export const DELIVERY_GIT_SCOPE_NOTE =
  'Scope: only tracked changes relative to the resolved base are checked; untracked files are not scanned for whitespace.';

export const LEGACY_RECEIPT_PREFLIGHT_WARNING =
  'receiptPreflight skipped: legacy task package has no top-level output_schema (reason: output_schema_absent); no --stdout was supplied, so stdout parity was not checked.';

export type DeliveryStepStatus = 'passed' | 'failed' | 'skipped';

export interface TaskValidateStep extends ValidateTaskResult {
  status: 'passed' | 'failed';
}

export interface ReceiptPreflightExecutedStep extends ReceiptCheckReport {
  status: 'passed' | 'failed';
}

export interface ReceiptPreflightSkippedStep {
  status: 'skipped';
  ok: null;
  reason: 'output_schema_absent';
  findings: [];
  stdoutCompared: false;
}

export type ReceiptPreflightStep = ReceiptPreflightExecutedStep | ReceiptPreflightSkippedStep;

export interface CheckReturnStep extends CheckReturnData {
  status: 'passed' | 'failed';
  warnings: string[];
}

export interface GitDiffHit {
  path: string;
  line: number;
  message: string;
}

export interface GitDiffCheckStep {
  status: 'passed' | 'failed';
  exitCode: number;
  hits: GitDiffHit[];
  scopeNote: string;
  stderr?: string;
}

export interface DeliveryCheckSteps {
  taskValidate: TaskValidateStep;
  receiptPreflight: ReceiptPreflightStep;
  checkReturn: CheckReturnStep;
  gitDiffCheck: GitDiffCheckStep;
}

export interface DeliveryCheckReport {
  schemaVersion: 1;
  ok: boolean;
  command: 'delivery-check';
  boundary: 'mechanical-preflight-only';
  dir: string;
  taskPath: string;
  receiptPath: string;
  base: string;
  resolvedBase: string;
  head: string;
  worktreeDirty: boolean;
  skippedSteps: string[];
  warnings: string[];
  steps: DeliveryCheckSteps;
}

export interface BuildDeliveryReportInput {
  dir: string;
  taskPath: string;
  receiptPath: string;
  base: string;
  resolvedBase: string;
  head: string;
  worktreeDirty: boolean;
  steps: DeliveryCheckSteps;
}

/**
 * Parse the diagnostics printed by git diff --check.
 * Git prints one location line per finding and may append the offending diff line
 * (for example "+text   " after trailing whitespace); only location lines are hits.
 */
export function parseGitDiffCheckOutput(output: string): GitDiffHit[] {
  const hits: GitDiffHit[] = [];
  let skipTrailingWhitespaceSample = false;
  for (const line of output.split(/\r?\n/)) {
    if (line === '') continue;
    if (skipTrailingWhitespaceSample) {
      skipTrailingWhitespaceSample = false;
      if (line.startsWith('+')) continue;
    }
    const match = /^(.*):(\d+): (.*)$/.exec(line);
    if (match === null) continue;
    const message = match[3];
    hits.push({ path: match[1], line: Number(match[2]), message });
    if (message === 'trailing whitespace.') skipTrailingWhitespaceSample = true;
  }
  return hits;
}

function pushUnique(target: string[], warning: string): void {
  if (warning.trim() === '') return;
  if (!target.includes(warning)) target.push(warning);
}

/** Preserve every non-blocking warning from each step, without duplicates. */
export function collectDeliveryWarnings(steps: DeliveryCheckSteps): string[] {
  const warnings: string[] = [];

  for (const warning of steps.taskValidate.warnings) pushUnique(warnings, warning);
  for (const issue of steps.taskValidate.errors) {
    if (issue.severity === 'warning') pushUnique(warnings, issue.code + ': ' + issue.message);
  }

  if (steps.receiptPreflight.status === 'skipped') {
    pushUnique(warnings, LEGACY_RECEIPT_PREFLIGHT_WARNING);
  }

  for (const warning of steps.checkReturn.warnings) pushUnique(warnings, warning);
  for (const finding of steps.checkReturn.findings) {
    if (finding.severity === 'warning') pushUnique(warnings, finding.rule + ': ' + finding.message);
  }

  return warnings;
}

/** Any failed executed step is exit 1; skipped legacy preflight does not block. */
export function computeDeliveryExitCode(steps: DeliveryCheckSteps): 0 | 1 {
  const failed =
    steps.taskValidate.status === 'failed' ||
    steps.receiptPreflight.status === 'failed' ||
    steps.checkReturn.status === 'failed' ||
    steps.gitDiffCheck.status === 'failed';
  return failed ? 1 : 0;
}

export function buildDeliveryCheckReport(input: BuildDeliveryReportInput): DeliveryCheckReport {
  const exitCode = computeDeliveryExitCode(input.steps);
  return {
    schemaVersion: DELIVERY_CHECK_SCHEMA_VERSION,
    ok: exitCode === 0,
    command: DELIVERY_CHECK_COMMAND,
    boundary: DELIVERY_CHECK_BOUNDARY,
    dir: input.dir,
    taskPath: input.taskPath,
    receiptPath: input.receiptPath,
    base: input.base,
    resolvedBase: input.resolvedBase,
    head: input.head,
    worktreeDirty: input.worktreeDirty,
    skippedSteps: input.steps.receiptPreflight.status === 'skipped' ? ['receiptPreflight'] : [],
    warnings: collectDeliveryWarnings(input.steps),
    steps: input.steps,
  };
}

function renderTaskValidate(step: TaskValidateStep, lines: string[]): void {
  lines.push(
    '  taskValidate: ' +
      step.status +
      ' (errors=' +
      String(step.errors.length) +
      ', warnings=' +
      String(step.warnings.length) +
      ')',
  );
  for (const issue of step.errors) {
    lines.push('    [' + issue.severity + '] ' + issue.code + ' field=' + issue.field + ': ' + issue.message);
    if (issue.fix.trim() !== '') lines.push('      fix: ' + issue.fix);
  }
  for (const warning of step.warnings) lines.push('    warning: ' + warning);
}

function renderReceiptPreflight(step: ReceiptPreflightStep, lines: string[]): void {
  if (step.status === 'skipped') {
    lines.push('  receiptPreflight: skipped (' + step.reason + ')');
    return;
  }
  lines.push(
    '  receiptPreflight: ' +
      step.status +
      ' (findings=' +
      String(step.findings.length) +
      ', stdoutCompared=' +
      String(step.stdoutCompared) +
      ')',
  );
  for (const finding of step.findings) {
    let detail = '    [' + finding.code + '] line ' + String(finding.line) + ': ' + finding.message;
    if (finding.section !== undefined) detail += ' (section: ' + finding.section + ')';
    if (finding.field !== undefined) detail += ' (field: ' + finding.field + ')';
    lines.push(detail);
  }
}

function renderCheckReturn(step: CheckReturnStep, lines: string[]): void {
  lines.push(
    '  checkReturn: ' +
      step.status +
      ' (errors=' +
      String(step.summary.errors) +
      ', warnings=' +
      String(step.summary.warnings) +
      ')',
  );
  for (const finding of step.findings) {
    let detail = '    [' + finding.severity + '] ' + finding.rule + ': ' + finding.message;
    if (finding.path !== undefined) detail += ' (' + finding.path + (finding.line === undefined ? '' : ':' + String(finding.line)) + ')';
    lines.push(detail);
    if (finding.severity === 'error' && finding.hint.trim() !== '') lines.push('      hint: ' + finding.hint);
  }
  for (const warning of step.warnings) lines.push('    warning: ' + warning);
}

function renderGitDiffCheck(step: GitDiffCheckStep, lines: string[]): void {
  lines.push('  gitDiffCheck: ' + step.status + ' (exitCode=' + String(step.exitCode) + ', hits=' + String(step.hits.length) + ')');
  lines.push('    ' + step.scopeNote);
  for (const hit of step.hits) {
    lines.push('    ' + hit.path + ':' + String(hit.line) + ': ' + hit.message);
  }
  if (step.stderr !== undefined && step.stderr !== '') lines.push('    stderr: ' + step.stderr);
}

/** Deterministic human-readable rendering; JSON remains the machine contract. */
export function renderDeliveryReport(report: DeliveryCheckReport): string {
  const lines: string[] = [];
  lines.push('delivery check: ' + (report.ok ? 'passed' : 'failed'));
  lines.push('boundary: ' + report.boundary + ' (does not replace independent audit / 独立审计, gate, or ACCEPTED)');
  lines.push('dir: ' + report.dir);
  lines.push('taskPath: ' + report.taskPath);
  lines.push('receiptPath: ' + report.receiptPath);
  lines.push('base: ' + report.base);
  lines.push('resolvedBase: ' + report.resolvedBase);
  lines.push('head: ' + report.head);
  lines.push('worktreeDirty: ' + String(report.worktreeDirty));
  lines.push('skippedSteps: ' + (report.skippedSteps.length === 0 ? '(none)' : report.skippedSteps.join(', ')));
  lines.push('steps:');
  renderTaskValidate(report.steps.taskValidate, lines);
  renderReceiptPreflight(report.steps.receiptPreflight, lines);
  renderCheckReturn(report.steps.checkReturn, lines);
  renderGitDiffCheck(report.steps.gitDiffCheck, lines);
  if (report.warnings.length === 0) {
    lines.push('warnings: (none)');
  } else {
    lines.push('warnings:');
    for (const warning of report.warnings) lines.push('  - ' + warning);
  }
  return lines.join('\n');
}
