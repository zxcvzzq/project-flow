/**
 * `auto` 命令层：把现有命令按启动包顺序串成一个最小状态机。
 *
 * 只做状态判断与安全推进，不重写 brief / check-return / gate / handoff 的规则：
 * - status：只读，列出每一步 done/todo/blocked，并给出下一步；
 * - next：执行一个安全步骤（生成任务书、跑只读校验），遇到人工步骤就停。
 *
 * 边界：不自动改代码、不自动写回执/证据、不自动 commit/push；gate 需 --yes。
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
  /** 项目根；默认 cwd。 */
  dir?: string;
  /** 显式任务包；缺省取 tasks 目录下最新的 *.task.json。 */
  taskPath?: string;
  /** 只读校验的 git 基线；不传则 check-return 只做形式检查。 */
  base?: string;
  /** 允许执行 gate（会跑 gate.json 里的命令）。 */
  yes: boolean;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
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
  /** 是否需要人工批准才能执行。 */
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
      '项目目录不存在。',
      '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
      absolute,
    );
  }
  if (!stats.isDirectory()) {
    throw new AutoInputError('项目路径不是目录。', '--dir 指向目录，不是文件。', absolute);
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
      throw new AutoInputError('任务包不存在。', '用 --task 指向存在的任务包 JSON。', taskPath);
    }
    task = readTaskInfo(taskPath);
    if (task === null) {
      throw new AutoInputError(
        '任务包无法解析。',
        '按任务包顶层扁平模型修正：id、role、objective、criteria 必填。',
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
      '项目配置',
      config.ok ? 'done' : 'blocked',
      config.ok ? `${config.project ?? '未命名'} · ${config.kitVersion ?? '未标版本'}` : config.error ?? '.flow.json 不可用',
    ),
  );

  if (task === null) {
    steps.push(step('task', '任务包', 'blocked', '未找到任务包；先用 brief 需要的 *.task.json'));
  } else {
    steps.push(step('task', '任务包', 'done', `${task.id}${task.title ? ` · ${task.title}` : ''}`));
    steps.push(
      step(
        'brief',
        '任务书',
        taskbookExists ? 'done' : 'todo',
        taskbookExists ? taskbookPath ?? '' : '缺任务书，next 可生成',
      ),
    );
    steps.push(
      step(
        'receipt',
        '交付记录',
        receiptExists ? 'done' : 'blocked',
        receiptExists ? receiptPath ?? '' : '需要施工方写回执，不能自动生成',
      ),
    );
    if (!receiptExists) {
      steps.push(step('check-return', '回执校验', 'blocked', '等交付记录'));
    } else if (!check.attempted) {
      steps.push(step('check-return', '回执校验', 'blocked', check.error ?? '未执行'));
    } else if (check.ok) {
      steps.push(step('check-return', '回执校验', 'done', '通过'));
    } else {
      steps.push(
        step(
          'check-return',
          '回执校验',
          'todo',
          check.error ?? `${check.summary?.errors ?? 0} 个错误、${check.summary?.warnings ?? 0} 个警告`,
        ),
      );
    }

    if (check.ok) {
      if (gate.status === 'present' && gate.ok === true && gate.applicability === 'current') {
        steps.push(step('gate', '门禁', 'done', `通过 · ${gate.stepCount ?? 0} 步`));
      } else if (gate.status === 'present' && gate.ok === false) {
        steps.push(step('gate', '门禁', 'blocked', '最近报告 failed；修好后重跑'));
      } else {
        steps.push(
          step(
            'gate',
            '门禁',
            'todo',
            gate.status === 'present' ? `报告 ${gate.applicability ?? 'unknown'}，需重跑` : '未跑门禁',
            true,
          ),
        );
      }
    } else {
      steps.push(step('gate', '门禁', 'blocked', '等回执校验通过'));
    }

    steps.push(
      step(
        'evidence',
        '证据归位',
        evidenceCount > 0 ? 'done' : 'blocked',
        evidenceCount > 0 ? `${evidenceCount} 条（未按任务过滤）` : '未归证据；用 evidence add 人工归位',
      ),
    );
    steps.push(step('handoff', '交接事实', 'ready', '随时可生成（只读）'));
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
      message: '没有待办步骤。',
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
      if (status.task === null || status.taskbookPath === null) return base('没有可生成的任务书。');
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
          message: `已生成任务书：${result.outPath ?? status.taskbookPath}`,
          status: buildAutoStatus(options),
          output: result.markdown,
        };
      } catch (error) {
        if (error instanceof BriefInputError) return base(`生成任务书失败：${error.message}`);
        throw error;
      }
    }
    case 'check-return': {
      if (status.task === null || status.receiptPath === null) return base('缺少任务包或交付记录。');
      const check = runCheck(status.dir, status.task.path, status.receiptPath, options.base);
      const summary = check.summary;
      return {
        action: 'check-return',
        performed: true,
        needsApproval: false,
        complete: false,
        message: check.ok
          ? `回执校验通过（${summary?.errors ?? 0} 错误 / ${summary?.warnings ?? 0} 警告）`
          : `回执校验未通过：${check.error ?? `${summary?.errors ?? 0} 错误 / ${summary?.warnings ?? 0} 警告`}`,
        status: buildAutoStatus(options),
      };
    }
    case 'gate': {
      if (!options.yes) {
        return base('门禁会执行 gate.json 里的命令；确认后加 --yes。');
      }
      try {
        const result = runGate({ cwd: status.dir, dir: status.dir });
        const ok = result.report.steps.every((item) => item.status === 'passed');
        return {
          action: 'gate',
          performed: true,
          needsApproval: false,
          complete: false,
          message: ok ? `门禁通过（${result.report.steps.length} 步）` : '门禁未通过；看报告里的失败步骤。',
          status: buildAutoStatus(options),
        };
      } catch (error) {
        if (error instanceof GateInputError) return base(`门禁配置/执行失败：${error.message}`);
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
          message: '已生成交接事实。',
          status,
          output: result.markdown,
        };
      } catch (error) {
        if (error instanceof HandoffInputError) return base(`生成交接失败：${error.message}`);
        throw error;
      }
    }
    case 'receipt':
      return base('需要施工方写交付记录；auto 不自动编造回执。');
    case 'evidence':
      return base('需要人工/agent 用 evidence add 归位证据；auto 不猜主题。');
    case 'config':
      return base('先修 .flow.json；auto 不自动改配置。');
    case 'task':
      return base('先提供任务包 JSON；auto 不自动编任务。');
    default:
      return base(`未知步骤：${next.id}`);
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
 * 连续推进安全步骤，遇到人工步骤/失败就停。
 * 不是“无脑全自动”：gate 仍要 --yes，回执/证据缺失仍会停。
 */
export function runAutoRun(options: AutoOptions, maxSteps = 10): AutoRunResult {
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new AutoInputError('--max-steps 必须是正整数。', '用 --max-steps=10 这类正整数。');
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
  const lines = [`项目：${status.dir}`];
  lines.push(
    status.config.ok
      ? `配置：${status.config.project ?? '未命名'} · ${status.config.kitVersion ?? '未标版本'}`
      : `配置：失败（${status.config.error ?? '未知'}）`,
  );
  lines.push(status.task === null ? '任务：未找到' : `任务：${status.task.id}${status.task.title ? ` · ${status.task.title}` : ''}`);
  lines.push('步骤：');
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
    lines.push(`  ${mark} ${item.label}：${item.detail}`);
  }
  lines.push(
    status.next === null
      ? '下一步：无'
      : `下一步：${status.next.label}${status.next.needsApproval === true ? '（需 --yes）' : ''} — ${status.next.detail}`,
  );
  return lines;
}
