/**
 * PF-PLANNER-INTAKE-01 CLI surface: flow planner intake --snapshot=<file> [--json].
 * Read-only: reads only the explicit snapshot path and writes only to stdout/stderr.
 */
import { readFileSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  PLANNER_INTAKE_SCHEMA_VERSION,
  PlannerIntakeError,
  parsePlannerIntakeSnapshot,
  projectPlannerIntake,
} from '../core/planner-intake.ts';
import type { PlannerIntakeReport } from '../core/planner-intake.ts';

export const PLANNER_INTAKE_USAGE = [
  'Usage: flow planner intake --snapshot=<file> [--json]',
  '',
  'Read-only deterministic projection of one explicit planner intake snapshot. It reads only --snapshot,',
  'writes no files, creates no lock or temp file, and never calls a model, network or host process.',
  '',
  'Snapshot JSON contract (schemaVersion=1, arrays at most 1024 items):',
  '  requirements  array of { id, text, sourceRef } strings; ids unique and all three non-empty for ready',
  '  approval      { reference, approvedPlanSha256 }; reference is a caller-supplied string, digest is 64 lowercase hex',
  '  plan          { id, sha256 }; digest is 64 lowercase hex',
  '  batch         array of { id, requirementId, planSha256 }; ids unique; at least one entry for ready',
  '  forks         array of { id, parentPlanSha256, sha256 }; ids unique; an empty array means no fork',
  'Every field is required: missing fields, wrong types and invalid hex exit 2. Digests are 64 lowercase hex.',
  '',
  'Ready requires all of: at least one requirement; approval.reference non-empty and',
  'approval.approvedPlanSha256 === plan.sha256; batch non-empty with known requirementId and matching planSha256;',
  'every fork parentPlanSha256 === plan.sha256; unique requirement/batch/fork ids. Otherwise state=blocked with',
  'stable reasons, and batchChecks/forkChecks report every batch and fork item. Duplicate ids are semantic blocked.',
  '',
  'Output always reports authority=advisory-reference-only, ownerConfirmationVerified=false,',
  'budgetAuthorized=false, mainPlanPreserved=true. approval.reference is only a caller-supplied reference:',
  'no real owner confirmation, signature, approval or budget is read or verified.',
  '',
  'Exit codes: valid snapshot (state=ready or state=blocked) -> exit 0; prints state and reasons',
  '(human text by default, one JSON object with --json). Missing or unreadable snapshot, unknown flag,',
  'invalid JSON, wrong top level, missing field, wrong type or invalid hex -> exit 2 with a structured',
  'error and no stack trace.',
].join('\n');

const SNAPSHOT_BYTES_LIMIT = 1024 * 1024;

function emitJson(value: unknown): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function renderHuman(report: PlannerIntakeReport): string {
  const out: string[] = [];
  out.push('planner intake (read-only projection): state=' + report.state);
  out.push('authority=' + report.authority + ' ownerConfirmationVerified=' + report.ownerConfirmationVerified +
    ' budgetAuthorized=' + report.budgetAuthorized + ' mainPlanPreserved=' + report.mainPlanPreserved);
  out.push('approvalReference=' + JSON.stringify(report.approvalReference) + ' source=' + report.approvalReferenceSource +
    ' (caller-supplied reference only; not verified)');
  out.push('plan=' + report.plan.id + ' sha256=' + report.plan.sha256);
  out.push('requirements=' + report.requirements.length + ' batchChecks=' + report.batchChecks.length +
    ' forkChecks=' + report.forkChecks.length);
  out.push('reasons=' + report.reasons.length);
  for (const reason of report.reasons) {
    out.push('  ' + reason.code + ' [' + reason.subject + ']: ' + reason.detail);
  }
  for (const check of report.batchChecks) {
    out.push('batchCheck ' + check.id + ' ok=' + check.ok + ' requirementId=' + check.requirementId +
      (check.reasons.length === 0 ? '' : ' reasons=' + check.reasons.map(reason => reason.code).join(',')));
  }
  for (const check of report.forkChecks) {
    out.push('forkCheck ' + check.id + ' ok=' + check.ok + ' parentPlanSha256=' + check.parentPlanSha256 +
      (check.reasons.length === 0 ? '' : ' reasons=' + check.reasons.map(reason => reason.code).join(',')));
  }
  out.push(report.state === 'ready'
    ? 'The in-snapshot consistency checks passed. No real owner approval, signature or budget was verified.'
    : 'Blocked: the snapshot is not consistent enough to proceed; no real owner approval, signature or budget was verified.');
  return out.join('\n') + '\n';
}

function readSnapshotValue(path: string): unknown {
  let contents: string;
  try {
    const stats = statSync(path);
    if (!stats.isFile()) {
      throw new PlannerIntakeError('snapshot_unreadable', 'snapshot path is not a regular file');
    }
    if (stats.size > SNAPSHOT_BYTES_LIMIT) {
      throw new PlannerIntakeError('snapshot_unreadable', 'snapshot file is larger than 1 MiB');
    }
    contents = readFileSync(path, 'utf8');
  } catch (error) {
    if (error instanceof PlannerIntakeError) throw error;
    throw new PlannerIntakeError('snapshot_unreadable', 'cannot read snapshot file: ' + path);
  }
  if (Buffer.byteLength(contents, 'utf8') > SNAPSHOT_BYTES_LIMIT) {
    throw new PlannerIntakeError('snapshot_unreadable', 'snapshot file is larger than 1 MiB');
  }
  try {
    return JSON.parse(contents) as unknown;
  } catch {
    throw new PlannerIntakeError('invalid_snapshot', 'snapshot is not valid JSON');
  }
}

function reportError(error: unknown, jsonMode: boolean, usageOnError: boolean): number {
  const known = error instanceof PlannerIntakeError;
  const code = known ? error.code : 'internal';
  const message = known ? error.message : 'planner intake failed';
  if (jsonMode) {
    emitJson({ schemaVersion: PLANNER_INTAKE_SCHEMA_VERSION, ok: false, error: { code, message } });
  } else {
    process.stderr.write('planner intake: ' + message + '\nCode: ' + code + '\n');
    if (usageOnError) process.stderr.write(PLANNER_INTAKE_USAGE + '\n');
  }
  return 2;
}

export function runPlanner(args: string[]): number {
  const jsonMode = args.includes('--json');
  if (args.length === 0) {
    process.stderr.write(PLANNER_INTAKE_USAGE + '\n');
    return 2;
  }
  const [sub, ...rest] = args;
  if (sub === '--help' || sub === '-h' || sub === 'help') {
    process.stdout.write(PLANNER_INTAKE_USAGE + '\n');
    return 0;
  }
  if (sub !== 'intake') {
    return reportError(new PlannerIntakeError('invalid_arguments', 'unknown planner subcommand: ' + String(sub)), jsonMode, true);
  }
  return runIntake(rest);
}

function runIntake(args: string[]): number {
  const jsonMode = args.includes('--json');
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(PLANNER_INTAKE_USAGE + '\n');
    return 0;
  }
  let usageOnError = false;
  try {
    if (args.filter(arg => arg === '--snapshot' || arg.startsWith('--snapshot=')).length > 1) {
      throw new PlannerIntakeError('invalid_arguments', 'duplicate flag: --snapshot');
    }
    let values: { snapshot?: string; json?: boolean };
    try {
      ({ values } = parseArgs({
        args,
        strict: true,
        allowPositionals: false,
        options: { snapshot: { type: 'string' }, json: { type: 'boolean' } },
      }));
    } catch (error) {
      throw new PlannerIntakeError('invalid_arguments', error instanceof Error ? error.message : 'invalid arguments');
    }
    const snapshotPath = values.snapshot;
    if (snapshotPath === undefined || snapshotPath.trim().length === 0) {
      throw new PlannerIntakeError('invalid_arguments', 'provide --snapshot=<file>');
    }
    const report = projectPlannerIntake(parsePlannerIntakeSnapshot(readSnapshotValue(snapshotPath)));
    if (values.json === true || jsonMode) emitJson(report);
    else process.stdout.write(renderHuman(report));
    return 0;
  } catch (error) {
    usageOnError = error instanceof PlannerIntakeError && error.code === 'invalid_arguments';
    return reportError(error, jsonMode, usageOnError);
  }
}
