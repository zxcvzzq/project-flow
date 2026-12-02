/**
 * `auto` command layer: strings the existing commands into a minimal state machine
 * in kit order.
 *
 * It only judges state and advances safely; it does not rewrite the brief /
 * check-return / gate / handoff rules:
 * - status: read-only; lists each step as done/todo/blocked and names the next step;
 * - next: runs one safe step (generate a task book, run a read-only check), and stops
 *   at any step that needs a human.
 *
 * Boundaries: it never edits code, writes receipts/evidence, commits or pushes; gate needs --yes.
 */

import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { loadFlowConfig } from '../core/config.ts';
import { parseTaskPackageCommon } from '../core/task-package.ts';
import { generateBrief, BriefInputError } from './brief.ts';
import { checkReturn, CheckReturnInputError } from './check-return.ts';
import { generateHandoff, HandoffInputError } from './handoff.ts';
import { runGate, GateInputError } from './gate.ts';
import type { CheckReturnData } from './check-return.ts';
import type { HandoffFacts } from '../core/handoff.ts';

export interface AutoOptions {
  /** Project root; defaults to cwd. */
  dir?: string;
  /** Explicit task package; defaults to the newest *.task.json under the tasks directory. */
  taskPath?: string;
  /** git base for the read-only check; without it check-return runs a shape check only. */
  base?: string;
  /** Allow the gate to run (it executes the commands in gate.json). */
  yes: boolean;
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
}

export class AutoInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'AutoInputError';
    this.hint = hint;
    this.path = path;
  }
}

export type AutoStepStatus = 'done' | 'todo' | 'blocked' | 'warn' | 'ready';

export interface AutoStep {
  id: string;
  label: string;
  status: AutoStepStatus;
  detail: string;
  /** Whether execution needs human approval. */
  needsApproval?: boolean;
}

export interface AutoTaskRef {
  id: string;
  title?: string;
  path: string;
  role?: string;
}

export interface AutoStatus {
  dir: string;
  config: {
    ok: boolean;
    project?: string;
    kitVersion?: string;
    error?: string;
  };
  task: AutoTaskRef | null;
  taskbookPath: string | null;
  receiptPath: string | null;
  checkReturn: {
    attempted: boolean;
    ok: boolean;
    summary?: CheckReturnData['summary'];
    findings?: CheckReturnData['findings'];
    error?: string;
  };
  gate: {
    status: string;
    ok?: boolean;
    applicability?: string;
    stepCount?: number;
    error?: string;
  };
  evidenceCount: number;
  handoff: HandoffFacts | null;
  steps: AutoStep[];
  next: AutoStep | null;
}

function resolveDir(cwd: string, dir: string | undefined): string {
  const absolute = resolve(cwd, dir ?? '.');
  let stats;
  try {
    stats = statSync(absolute);
  } catch {
    throw new AutoInputError(
      'Project directory does not exist.',
      '--dir must point to an existing project directory; relative paths resolve from the current directory.',
      absolute,
    );
  }
  if (!stats.isDirectory()) {
    throw new AutoInputError('Project path is not a directory.', '--dir must point to a directory, not a file.', absolute);
  }
  return absolute;
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function latestTaskPath(dir: string): string | null {
  const tasksDir = join(dir, 'docs/engineering/tasks');
  if (!existsSync(tasksDir)) return null;
  const candidates = readdirSync(tasksDir, { withFileTypes: true })
    .filter((item) => item.isFile() && item.name.endsWith('.task.json'))
    .map((item) => {
      const path = join(tasksDir, item.name);
      return { path, mtime: statSync(path).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
  return candidates[0]?.path ?? null;
}

function readTaskInfo(path: string): AutoTaskRef | null {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return null;
  }
  try {
    const { task } = parseTaskPackageCommon(text);
    const raw = JSON.parse(text) as Record<string, unknown>;
    return {
      id: task.id,
      path,
      ...(typeof raw.title === 'string' ? { title: raw.title } : {}),
      ...(typeof raw.role === 'string' ? { role: raw.role } : {}),
    };
  } catch {
    return null;
  }
}

function readEvidenceCount(dir: string): number {
  const path = join(dir, 'docs/engineering/evidence/index.json');
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function step(
  id: string,
  label: string,
  status: AutoStepStatus,
  detail: string,
  needsApproval?: boolean,
): AutoStep {
  return { id, label, status, detail, ...(needsApproval === true ? { needsApproval: true } : {}) };
}

function runCheck(
  dir: string,
  taskPath: string,
  receiptPath: string,
  base: string | undefined,
): AutoStatus['checkReturn'] {
  try {
    const result = checkReturn({
      taskPath,
      receiptPath,
      repo: dir,
      ...(base !== undefined ? { base } : {}),
    });
    return {
      attempted: true,
      ok: result.data.ok,
      summary: result.data.summary,
      findings: result.data.findings,
    };
  } catch (error) {
    if (error instanceof CheckReturnInputError) {
      return { attempted: true, ok: false, error: error.message };
    }
    throw error;
  }
}

function gateFact(dir: string): { gate: AutoStatus['gate']; handoff: HandoffFacts | null } {
  try {
    const result = generateHandoff({ cwd: dir, dir, force: false });
    const gate = result.facts.gate;
    return {
      handoff: result.facts,
      gate: {
        status: gate.status,
        ...(gate.ok !== undefined ? { ok: gate.ok } : {}),
        ...(gate.applicability !== undefined ? { applicability: gate.applicability } : {}),
        ...(gate.stepCount !== undefined ? { stepCount: gate.stepCount } : {}),
      },
    };
  } catch (error) {
    const message =
      error instanceof HandoffInputError ? error.message : error instanceof Error ? error.message : String(error);
    return { gate: { status: 'unknown', error: message }, handoff: null };
  }
}

export function buildAutoStatus(options: AutoOptions): AutoStatus {
  const dir = resolveDir(options.cwd, options.dir);
  const config: AutoStatus['config'] = { ok: false };
  try {
    const loaded = loadFlowConfig(dir);
    config.ok = true;
    config.project = loaded.project;
    config.kitVersion = loaded.kit.version;
  } catch (error) {
    config.error = error instanceof Error ? error.message : String(error);
  }

  let task: AutoTaskRef | null = null;
  if (options.taskPath !== undefined) {
    const taskPath = resolveFrom(options.cwd, options.taskPath);
    if (!existsSync(taskPath)) {
      throw new AutoInputError('Task package does not exist.', 'Point --task at an existing task package JSON file.', taskPath);
    }
    task = readTaskInfo(taskPath);
    if (task === null) {
      throw new AutoInputError(
        'Task package cannot be parsed.',
        'Fix it to the flat top-level model: id, role, objective and criteria are required.',
        taskPath,
      );
    }
  } else {
    const path = latestTaskPath(dir);
    if (path !== null) task = readTaskInfo(path);
  }

  const tasksDir = join(dir, 'docs/engineering/tasks');
  const taskbookPath = task === null ? null : join(tasksDir, `任务书-${task.id}.md`);
  const receiptPath = task === null ? null : join(tasksDir, `交付-${task.id}.md`);
  const taskbookExists = taskbookPath !== null && existsSync(taskbookPath);
  const receiptExists = receiptPath !== null && existsSync(receiptPath);

  const { gate, handoff } = task === null ? { gate: { status: 'unknown' }, handoff: null } : gateFact(dir);
  const check: AutoStatus['checkReturn'] =
    task !== null && receiptExists && receiptPath !== null
      ? runCheck(dir, task.path, receiptPath, options.base)
      : { attempted: false, ok: false };
  const evidenceCount = readEvidenceCount(dir);

  const steps: AutoStep[] = [];
  steps.push(
    step(
      'config',
      'Project config',
      config.ok ? 'done' : 'blocked',
      config.ok ? `${config.project ?? 'unnamed'} · ${config.kitVersion ?? 'no version'}` : config.error ?? '.flow.json is unusable',
    ),
  );

  if (task === null) {
    steps.push(step('task', 'Task package', 'blocked', 'No task package found; add the *.task.json that brief needs first'));
  } else {
    steps.push(step('task', 'Task package', 'done', `${task.id}${task.title ? ` · ${task.title}` : ''}`));
    steps.push(
      step(
        'brief',
        'Task book',
        taskbookExists ? 'done' : 'todo',
        taskbookExists ? taskbookPath ?? '' : 'Task book missing; next can generate it',
      ),
    );
    steps.push(
      step(
        'receipt',
        'Delivery record',
        receiptExists ? 'done' : 'blocked',
        receiptExists ? receiptPath ?? '' : 'The builder must write the receipt; auto cannot generate it',
      ),
    );
    if (!receiptExists) {
      steps.push(step('check-return', 'Receipt check', 'blocked', 'Waiting for the delivery record'));
    } else if (!check.attempted) {
      steps.push(step('check-return', 'Receipt check', 'blocked', check.error ?? 'not run'));
    } else if (check.ok) {
      steps.push(step('check-return', 'Receipt check', 'done', 'passed'));
    } else {
      steps.push(
        step(
          'check-return',
          'Receipt check',
          'todo',
          check.error ?? `${check.summary?.errors ?? 0} errors, ${check.summary?.warnings ?? 0} warnings`,
        ),
      );
    }

    if (check.ok) {
      if (gate.status === 'present' && gate.ok === true && gate.applicability === 'current') {
        steps.push(step('gate', 'Gate', 'done', `passed · ${gate.stepCount ?? 0} steps`));
      } else if (gate.status === 'present' && gate.ok === false) {
        steps.push(step('gate', 'Gate', 'blocked', 'The latest report failed; fix it and re-run'));
      } else {
        steps.push(
          step(
            'gate',
            'Gate',
            'todo',
            gate.status === 'present' ? `report is ${gate.applicability ?? 'unknown'}; re-run needed` : 'gate has not run',
            true,
          ),
        );
      }
    } else {
      steps.push(step('gate', 'Gate', 'blocked', 'Waiting for the receipt check to pass'));
    }

    steps.push(
      step(
        'evidence',
        'Evidence filing',
        evidenceCount > 0 ? 'done' : 'blocked',
        evidenceCount > 0 ? `${evidenceCount} entries (not filtered by task)` : 'No evidence filed; file it manually with evidence add',
      ),
    );
    steps.push(step('handoff', 'Handoff facts', 'ready', 'Can be generated at any time (read-only)'));
  }

  const next =
    steps.find((item) => item.status === 'todo' || item.status === 'blocked') ??
    steps.find((item) => item.status === 'ready') ??
    null;

  return {
    dir,
    config,
    task,
    taskbookPath,
    receiptPath,
    checkReturn: check,
    gate,
    evidenceCount,
    handoff,
    steps,
    next,
  };
}

export interface AutoNextResult {
  action: string | null;
  performed: boolean;
  needsApproval: boolean;
  complete: boolean;
  message: string;
  status: AutoStatus;
  output?: string;
}

export function runAutoNext(options: AutoOptions): AutoNextResult {
  const status = buildAutoStatus(options);
  const next = status.next;
  if (next === null) {
    return {
      action: null,
      performed: false,
      needsApproval: false,
      complete: true,
      message: 'No pending steps.',
      status,
    };
  }

  const base = (message: string): AutoNextResult => ({
    action: next.id,
    performed: false,
    needsApproval: next.needsApproval === true,
    complete: false,
    message,
    status,
  });

  switch (next.id) {
    case 'brief': {
      if (status.task === null || status.taskbookPath === null) return base('No task book to generate.');
      try {
        const result = generateBrief({
          taskPath: status.task.path,
          outPath: status.taskbookPath,
          force: false,
          cwd: status.dir,
        });
        return {
          action: 'brief',
          performed: true,
          needsApproval: false,
          complete: false,
          message: `Generated task book: ${result.outPath ?? status.taskbookPath}`,
          status: buildAutoStatus(options),
          output: result.markdown,
        };
      } catch (error) {
        if (error instanceof BriefInputError) return base(`Failed to generate the task book: ${error.message}`);
        throw error;
      }
    }
    case 'check-return': {
      if (status.task === null || status.receiptPath === null) return base('Missing task package or delivery record.');
      const check = runCheck(status.dir, status.task.path, status.receiptPath, options.base);
      const summary = check.summary;
      return {
        action: 'check-return',
        performed: true,
        needsApproval: false,
        complete: false,
        message: check.ok
          ? `Receipt check passed (${summary?.errors ?? 0} errors / ${summary?.warnings ?? 0} warnings)`
          : `Receipt check failed: ${check.error ?? `${summary?.errors ?? 0} errors / ${summary?.warnings ?? 0} warnings`}`,
        status: buildAutoStatus(options),
      };
    }
    case 'gate': {
      if (!options.yes) {
        return base('The gate runs the commands in gate.json; review them, then add --yes.');
      }
      try {
        const result = runGate({ cwd: status.dir, dir: status.dir });
        const ok = result.report.steps.every((item) => item.status === 'passed');
        return {
          action: 'gate',
          performed: true,
          needsApproval: false,
          complete: false,
          message: ok ? `Gate passed (${result.report.steps.length} steps)` : 'Gate failed; see the failing steps in the report.',
          status: buildAutoStatus(options),
        };
      } catch (error) {
        if (error instanceof GateInputError) return base(`Gate config/run failed: ${error.message}`);
        throw error;
      }
    }
    case 'handoff': {
      try {
        const result = generateHandoff({ cwd: status.dir, dir: status.dir, force: false });
        return {
          action: 'handoff',
          performed: true,
          needsApproval: false,
          complete: true,
          message: 'Generated handoff facts.',
          status,
          output: result.markdown,
        };
      } catch (error) {
        if (error instanceof HandoffInputError) return base(`Failed to generate the handoff: ${error.message}`);
        throw error;
      }
    }
    case 'receipt':
      return base('The builder must write the delivery record; auto does not invent receipts.');
    case 'evidence':
      return base('A human or agent must file evidence with evidence add; auto does not guess topics.');
    case 'config':
      return base('Fix .flow.json first; auto does not change config.');
    case 'task':
      return base('Provide a task package JSON first; auto does not invent tasks.');
    default:
      return base(`Unknown step: ${next.id}`);
  }
}

export interface AutoRunStep {
  action: string | null;
  performed: boolean;
  needsApproval: boolean;
  message: string;
}

export interface AutoRunResult {
  steps: AutoRunStep[];
  status: AutoStatus;
  complete: boolean;
  needsApproval: boolean;
  stoppedBecause: 'complete' | 'needs-approval' | 'blocked' | 'check-failed' | 'gate-failed' | 'max-steps';
  output?: string;
}

/**
 * Advance safe steps in sequence; stop at a step that needs a human or at a failure.
 * Not "fully automatic": gate still needs --yes, and a missing receipt/evidence still stops it.
 */
export function runAutoRun(options: AutoOptions, maxSteps = 10): AutoRunResult {
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new AutoInputError('--max-steps must be a positive integer.', 'Use a positive integer such as --max-steps=10.');
  }

  const steps: AutoRunStep[] = [];
  let status = buildAutoStatus(options);
  let output: string | undefined;
  let stoppedBecause: AutoRunResult['stoppedBecause'] = 'max-steps';

  for (let index = 0; index < maxSteps; index += 1) {
    const result = runAutoNext(options);
    steps.push({
      action: result.action,
      performed: result.performed,
      needsApproval: result.needsApproval,
      message: result.message,
    });
    status = result.status;
    if (result.output !== undefined && result.output !== '') output = result.output;

    if (result.complete) {
      stoppedBecause = 'complete';
      return { steps, status, complete: true, needsApproval: false, stoppedBecause, ...(output !== undefined ? { output } : {}) };
    }
    if (result.needsApproval) {
      stoppedBecause = 'needs-approval';
      return { steps, status, complete: false, needsApproval: true, stoppedBecause };
    }
    if (!result.performed) {
      stoppedBecause = 'blocked';
      return { steps, status, complete: false, needsApproval: false, stoppedBecause };
    }
    if (result.action === 'check-return' && status.checkReturn.ok !== true) {
      stoppedBecause = 'check-failed';
      return { steps, status, complete: false, needsApproval: false, stoppedBecause };
    }
    if (result.action === 'gate' && status.gate.ok !== true) {
      stoppedBecause = 'gate-failed';
      return { steps, status, complete: false, needsApproval: false, stoppedBecause };
    }
  }

  return { steps, status, complete: false, needsApproval: false, stoppedBecause, ...(output !== undefined ? { output } : {}) };
}

export function renderAutoStatus(status: AutoStatus): string[] {
  const lines = [`Project: ${status.dir}`];
  lines.push(
    status.config.ok
      ? `Config: ${status.config.project ?? 'unnamed'} · ${status.config.kitVersion ?? 'no version'}`
      : `Config: failed (${status.config.error ?? 'unknown'})`,
  );
  lines.push(status.task === null ? 'Task: not found' : `Task: ${status.task.id}${status.task.title ? ` · ${status.task.title}` : ''}`);
  lines.push('Steps:');
  for (const item of status.steps) {
    const mark =
      item.status === 'done'
        ? '[done]'
        : item.status === 'todo'
          ? '[todo]'
          : item.status === 'blocked'
            ? '[block]'
            : item.status === 'warn'
              ? '[warn]'
              : '[ready]';
    lines.push(`  ${mark} ${item.label}: ${item.detail}`);
  }
  lines.push(
    status.next === null
      ? 'Next: none'
      : `Next: ${status.next.label}${status.next.needsApproval === true ? ' (needs --yes)' : ''} — ${status.next.detail}`,
  );
  return lines;
}
