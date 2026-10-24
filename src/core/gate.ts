/**
 * 门禁编排（gate）的纯函数：配置解析、报告类型、人类可读渲染、输出尾部截断。
 * 不读文件、不执行命令、不打印、不退出；执行与 IO 在命令层。
 *
 * 门禁不实现具体检查：命令全部来自本地 `gate.json`，按顺序执行、失败即停。
 */

import { join } from 'node:path';

/** 闸门报告默认位置（相对项目根）；handoff 也读这里。 */
export const DEFAULT_GATE_REPORT_RELATIVE = join(
  'docs',
  'engineering',
  'evidence',
  'gate-latest.json',
);

/** `timeoutMs` 缺省值；配置可覆盖。 */
export const DEFAULT_STEP_TIMEOUT_MS = 120_000;

/** stdout/stderr 只留尾部，避免报告被长日志撑爆。 */
export const GATE_TAIL_LIMIT = 4000;

export interface GateConfigStep {
  id: string;
  name: string;
  command: string;
  timeoutMs: number;
}

export interface GateConfig {
  steps: GateConfigStep[];
}

export type GateStepStatus = 'passed' | 'failed' | 'skipped';

export interface GateStepReport {
  id: string;
  name: string;
  command: string;
  status: GateStepStatus;
  /** 被跳过/超时/被信号终止时为 null。 */
  exitCode: number | null;
  durationMs: number;
  stdoutTail: string;
  stderrTail: string;
}

export interface GateReport {
  ok: boolean;
  steps: GateStepReport[];
}

/** 配置格式错误；命令层补上配置文件路径后映射为退出码 2。 */
export class GateConfigError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'GateConfigError';
    this.hint = hint;
  }
}

function fail(message: string, hint: string): never {
  throw new GateConfigError(message, hint);
}

function requireNonEmptyString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    return fail(`步骤字段 ${label} 必须是非空字符串。`, `为每一步补 ${label}；不要留空值。`);
  }
  return value;
}

/**
 * 解析 `gate.json`：非空 `steps` 数组；每步 id/name/command 非空字符串，
 * timeoutMs 可选（正整数，缺省 120000）。未知字段忽略。
 */
export function parseGateConfig(text: string): GateConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return fail(
      `gate 配置不是合法 JSON：${reason}`,
      '检查 gate.json 的引号、逗号与括号；配置里不能写注释。',
    );
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('gate 配置顶层必须是对象。', '顶层写成 {"steps": [...]} 形式。');
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.steps)) {
    return fail('gate 配置缺少 steps 数组。', '顶层补 steps 数组；每步至少含 id、name、command。');
  }
  if (record.steps.length === 0) {
    return fail('gate 配置的 steps 不能为空。', '至少写一个步骤，否则门禁没有可执行内容。');
  }

  const steps: GateConfigStep[] = [];
  for (let index = 0; index < record.steps.length; index += 1) {
    const rawStep: unknown = record.steps[index];
    if (rawStep === null || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
      return fail(
        `gate 配置第 ${index + 1} 步必须是对象。`,
        '每步写成 {"id","name","command"} 对象。',
      );
    }
    const step = rawStep as Record<string, unknown>;
    const id = requireNonEmptyString(step, 'id', 'id');
    const name = requireNonEmptyString(step, 'name', 'name');
    const command = requireNonEmptyString(step, 'command', 'command');

    let timeoutMs = DEFAULT_STEP_TIMEOUT_MS;
    if (Object.hasOwn(step, 'timeoutMs')) {
      const value = step.timeoutMs;
      if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value <= 0
      ) {
        return fail(
          `gate 配置第 ${index + 1} 步（${id}）的 timeoutMs 必须是正整数。`,
          'timeoutMs 单位毫秒，例如 120000；不写则默认 120000。',
        );
      }
      timeoutMs = value;
    }

    steps.push({ id, name, command, timeoutMs });
  }

  return { steps };
}

/** 只保留文本尾部；长度不超过 limit 时原样返回。 */
export function tailText(text: string, limit = GATE_TAIL_LIMIT): string {
  if (text.length <= limit) return text;
  return text.slice(-limit);
}

/** 由已完成的步骤构造报告结论：全 passed 才算 ok。 */
export function isGateOk(steps: readonly GateStepReport[]): boolean {
  return steps.every((step) => step.status === 'passed');
}

/** 人类可读：每步一行 + 汇总；跳过的步骤没有退出码，显示 `-`。 */
export function renderGateHuman(report: GateReport): string[] {
  const lines = report.steps.map((step) => {
    const exit = step.exitCode === null ? '-' : String(step.exitCode);
    return `[${step.status}] ${step.id} ${step.name} (exit=${exit})`;
  });

  let passed = 0;
  let failed = 0;
  let skipped = 0;
  for (const step of report.steps) {
    if (step.status === 'passed') passed += 1;
    else if (step.status === 'failed') failed += 1;
    else skipped += 1;
  }
  lines.push(`共 ${report.steps.length} 步：passed ${passed}、failed ${failed}、skipped ${skipped}`);

  if (report.ok) {
    lines.push('门禁通过。');
  } else {
    const firstFailed = report.steps.find((step) => step.status === 'failed');
    lines.push(
      firstFailed === undefined
        ? '门禁失败。'
        : `门禁失败：首个失败步骤 ${firstFailed.id}（${firstFailed.name}）。`,
    );
  }
  return lines;
}
