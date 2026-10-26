/**
 * 门禁编排（gate）的纯函数：配置解析、报告类型、工作区哈希、人类可读渲染、输出尾部截断。
 * 不读文件、不执行命令、不打印、不退出；执行与 IO 在命令层。
 *
 * 门禁不实现具体检查：命令全部来自本地 `gate.json`，按顺序执行、失败即停。
 */

import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';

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

/** `--dry-run` 的预览步骤：与配置步骤同形，不含执行结果。 */
export type GateDryRunStep = GateConfigStep;

/**
 * `--dry-run` 的预览对象；`dryRun` 固定 true，避免被误读成执行报告。
 * 不含 head/ok/ranAt 等执行态字段：预览没有执行，也就没有结论。
 */
export interface GateDryRunPlan {
  dryRun: true;
  /** 实际读取的配置文件（绝对路径）。 */
  configPath: string;
  /** 正常执行时报告将写入的位置；dry-run 不写。 */
  reportPath: string;
  steps: GateDryRunStep[];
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
  /** 本次运行短 ID；与运行台账、错误信封共用。旧报告可能没有该字段。 */
  runId?: string;
  /** 完整 commit SHA；非 git / 读取失败为 null。 */
  head: string | null;
  /** 排除报告文件后的 `git status --porcelain` 原文 sha256；非 git / 读取失败为 null。 */
  worktreeHash: string | null;
  /** 排除报告文件后工作区是否有改动；非 git / 读取失败为 false。 */
  worktreeDirty: boolean;
  /** gate.json 原文的 sha256（不是格式化后的对象）。 */
  configHash: string;
  /** 配对标准文档标题里的版本（如 v1.1）；不可读为 null。 */
  standardVersion: string | null;
  /** `.flow.json` 的 kit.version（启动包版本）；读取失败为 null。 */
  kitVersion: string | null;
  /** 本次执行开始时间，ISO-8601。 */
  ranAt: string;
  ok: boolean;
  steps: GateStepReport[];
}

/** sha256 全量十六进制（小写）；空串也照常计算。 */
export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** 绝对路径 → 相对 `fromDir` 的 POSIX 路径；用于把报告路径与 porcelain 行对齐。 */
export function toPosixRelative(fromDir: string, targetPath: string): string {
  return relative(fromDir, targetPath).split(sep).join('/');
}

/**
 * git 默认 `core.quotePath=true` 时的路径引号形式（非 ASCII 按 UTF-8 字节写成八进制）。
 * 只在比对报告文件行时使用；不追求解析任意 porcelain 输出。
 */
function quoteGitPath(path: string): string {
  let quoted = '"';
  for (const byte of Buffer.from(path, 'utf8')) {
    switch (byte) {
      case 0x07:
        quoted += '\\a';
        break;
      case 0x08:
        quoted += '\\b';
        break;
      case 0x09:
        quoted += '\\t';
        break;
      case 0x0a:
        quoted += '\\n';
        break;
      case 0x0b:
        quoted += '\\v';
        break;
      case 0x0c:
        quoted += '\\f';
        break;
      case 0x0d:
        quoted += '\\r';
        break;
      case 0x22:
        quoted += '\\"';
        break;
      case 0x5c:
        quoted += '\\\\';
        break;
      default:
        quoted +=
          byte < 0x20 || byte >= 0x7f
            ? `\\${byte.toString(8).padStart(3, '0')}`
            : String.fromCharCode(byte);
    }
  }
  return `${quoted}"`;
}

/** porcelain 行是否指向 `rel`（含重命名两侧；兼容 git 的引号形式）。 */
function porcelainLineMatches(line: string, rel: string): boolean {
  if (rel === '' || line.length < 4) return false;
  const body = line.slice(3);
  const paths = body.includes(' -> ') ? body.split(' -> ') : [body];
  const quoted = quoteGitPath(rel);
  return paths.some((entry) => entry === rel || entry === quoted);
}

/**
 * 从 `git status --porcelain` 原文中剔除报告文件自身的行（保留其余字节与换行）。
 * 报告文件是门禁的产物，不能让它把自己的报告判成“工作区已变化”。
 * 报告不在仓库内时 `reportRelativePath` 以 `..` 开头，不会匹配任何 porcelain 行。
 */
export function excludeWorktreePath(
  statusText: string,
  reportRelativePath: string | null,
  extraRelativePath: string | null = null,
): string {
  const excluded = [reportRelativePath, extraRelativePath].filter(
    (item): item is string => item !== null && item !== '',
  );
  if (excluded.length === 0) return statusText;
  return statusText
    .split('\n')
    .filter((line) => !excluded.some((path) => porcelainLineMatches(line, path)))
    .join('\n');
}

export interface WorktreeSnapshot {
  /** 排除报告文件后的 porcelain 原文。 */
  status: string;
  hash: string;
  dirty: boolean;
}

/** 由 porcelain 原文得到可用于比较的工作区快照。 */
export function worktreeSnapshot(
  statusText: string,
  reportRelativePath: string | null,
  extraRelativePath: string | null = null,
): WorktreeSnapshot {
  const status = excludeWorktreePath(statusText, reportRelativePath, extraRelativePath);
  return { status, hash: sha256Text(status), dirty: status.trim() !== '' };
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

/**
 * 人类可读：`--dry-run` 预览。
 * 首行与末行都明确“不执行”，避免把预览输出误读成门禁结果。
 */
export function renderGateDryRunHuman(plan: GateDryRunPlan): string[] {
  const lines = [
    'dry-run：只预览，不执行任何步骤，不写 gate-latest.json，也不追加 runs.jsonl。',
    `配置：${plan.configPath}`,
    `报告（不会写入）：${plan.reportPath}`,
    `将执行 ${plan.steps.length} 步：`,
  ];
  for (const step of plan.steps) {
    lines.push(`  [dry-run] ${step.id} ${step.name} (timeout=${step.timeoutMs}ms)`);
    lines.push(`    command: ${step.command}`);
  }
  lines.push('以上只是预览；去掉 --dry-run 才会真正执行门禁。');
  return lines;
}
