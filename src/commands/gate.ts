/**
 * `gate` 命令层：读配置、按顺序用 spawnSync 执行、失败即停、写报告。
 *
 * 退出码由 CLI 映射：
 * - 0：所有步骤 passed；
 * - 1：有步骤 failed（后续 skipped）；
 * - 2：配置/目录/报告读取或写入错误、用法错误。
 *
 * 命令来自本地配置，视为可信；不联网、不重试、不自动修。
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  GateConfigError,
  isGateOk,
  parseGateConfig,
  tailText,
} from '../core/gate.ts';
import type {
  GateConfig,
  GateConfigStep,
  GateReport,
  GateStepReport,
  GateStepStatus,
} from '../core/gate.ts';

export class GateInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'GateInputError';
    this.hint = hint;
    this.path = path;
  }
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = resolveFrom(cwd, dir ?? '.');
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new GateInputError(
        '项目目录不存在。',
        '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
        absolute,
      );
    }
    throw new GateInputError('无法读取项目目录。', '确认目录权限后重试。', absolute);
  }
  if (!stats.isDirectory()) {
    throw new GateInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', absolute);
  }
  return absolute;
}

function readConfigText(configPath: string): string {
  let stats: Stats;
  try {
    stats = statSync(configPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new GateInputError(
        'gate 配置不存在。',
        '在 <项目>/gate.json 写配置，或用 --config 指向配置文件；相对路径按当前目录解析。',
        configPath,
      );
    }
    throw new GateInputError('无法读取 gate 配置。', '确认配置路径与权限后重试。', configPath);
  }
  if (!stats.isFile()) {
    throw new GateInputError(
      'gate 配置不是普通文件。',
      '--config 指向 JSON 文件，不是目录。',
      configPath,
    );
  }
  try {
    return readFileSync(configPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `读取 gate 配置失败${code === undefined ? '' : `（${code}）`}。`,
      '确认配置文件可读后重试。',
      configPath,
    );
  }
}

function loadConfig(configPath: string): GateConfig {
  const text = readConfigText(configPath);
  try {
    return parseGateConfig(text);
  } catch (error) {
    if (error instanceof GateConfigError) {
      throw new GateInputError(error.message, error.hint, configPath);
    }
    throw error;
  }
}

function skippedStep(step: GateConfigStep): GateStepReport {
  return {
    id: step.id,
    name: step.name,
    command: step.command,
    status: 'skipped',
    exitCode: null,
    durationMs: 0,
    stdoutTail: '',
    stderrTail: '',
  };
}

function executeStep(step: GateConfigStep, dir: string): GateStepReport {
  const startedAt = Date.now();
  const result = spawnSync(step.command, {
    cwd: dir,
    shell: true,
    encoding: 'utf8',
    timeout: step.timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
  });
  const durationMs = Math.max(0, Date.now() - startedAt);
  const stdout = typeof result.stdout === 'string' ? result.stdout : '';
  let stderr = typeof result.stderr === 'string' ? result.stderr : '';

  let status: GateStepStatus = result.status === 0 && result.error === undefined ? 'passed' : 'failed';
  if (result.error !== undefined) {
    const code = (result.error as NodeJS.ErrnoException).code;
    const reason =
      code === 'ETIMEDOUT'
        ? `命令超时（> ${step.timeoutMs}ms），已终止。`
        : `命令执行失败：${result.error.message}`;
    stderr = stderr === '' ? `[flow gate] ${reason}` : `${stderr}\n[flow gate] ${reason}`;
  }
  if (result.status !== 0) status = 'failed';

  return {
    id: step.id,
    name: step.name,
    command: step.command,
    status,
    exitCode: typeof result.status === 'number' ? result.status : null,
    durationMs,
    stdoutTail: tailText(stdout),
    stderrTail: tailText(stderr),
  };
}

function executeGate(config: GateConfig, dir: string): GateReport {
  const steps: GateStepReport[] = [];
  let stopped = false;
  for (const step of config.steps) {
    if (stopped) {
      steps.push(skippedStep(step));
      continue;
    }
    const executed = executeStep(step, dir);
    steps.push(executed);
    if (executed.status === 'failed') stopped = true;
  }
  return { ok: isGateOk(steps), steps };
}

function writeReport(reportPath: string, report: GateReport): void {
  if (existsSync(reportPath)) {
    let stats: Stats;
    try {
      stats = statSync(reportPath);
    } catch {
      throw new GateInputError(
        '无法检查报告路径。',
        '确认 --report 及上级目录可读后重试。',
        reportPath,
      );
    }
    if (stats.isDirectory()) {
      throw new GateInputError(
        '报告路径是目录，不是文件。',
        '--report 指向文件路径（含文件名）。',
        reportPath,
      );
    }
  }

  try {
    mkdirSync(dirname(reportPath), { recursive: true });
  } catch {
    throw new GateInputError(
      '报告目录创建失败。',
      '确认报告上级目录可写后重试。',
      reportPath,
    );
  }
  try {
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `写门禁报告失败${code === undefined ? '' : `（${code}）`}。`,
      '确认报告路径可写后重试。',
      reportPath,
    );
  }
}

export interface GateOptions {
  /** `--config`；缺省 `<dir>/gate.json`。 */
  configPath?: string;
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** `--report`；缺省 `<dir>/docs/engineering/evidence/gate-latest.json`。 */
  reportPath?: string;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface GateRunResult {
  report: GateReport;
  configPath: string;
  reportPath: string;
}

/**
 * 跑门禁：读配置 → 顺序执行 → 写报告。报告写失败也退出 2（视为没留下证据）。
 * 报告默认写到 `<dir>/docs/engineering/evidence/gate-latest.json`。
 */
export function runGate(options: GateOptions): GateRunResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const configPath =
    options.configPath !== undefined
      ? resolveFrom(options.cwd, options.configPath)
      : join(dir, 'gate.json');
  const config = loadConfig(configPath);

  const report = executeGate(config, dir);

  const reportPath =
    options.reportPath !== undefined
      ? resolveFrom(options.cwd, options.reportPath)
      : join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  writeReport(reportPath, report);

  return { report, configPath, reportPath };
}
