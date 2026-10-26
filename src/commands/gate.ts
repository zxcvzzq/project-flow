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
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  GateConfigError,
  isGateOk,
  parseGateConfig,
  sha256Text,
  tailText,
  toPosixRelative,
  worktreeSnapshot,
} from '../core/gate.ts';
import { STANDARD_RELATIVE_PATH } from '../core/standard.ts';
import { RUN_LOG_RELATIVE, createRunId, detectActor } from '../core/run-log.ts';
import { appendRunRecord, RunLogInputError } from './run-log.ts';
import { VERSION } from '../version.ts';
import type {
  GateConfig,
  GateConfigStep,
  GateDryRunPlan,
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

/** 执行 git 并返回未裁剪的 stdout；git 缺失/失败 → null（调用方降级为未知，不阻断 gate）。 */
function gitText(dir: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined) return null;
  if (result.status !== 0) return null;
  return result.stdout ?? '';
}

interface GitBinding {
  head: string | null;
  worktreeHash: string | null;
  worktreeDirty: boolean;
}

/**
 * 执行前取代码状态：完整 HEAD + `git status --porcelain`（逐个文件列出未跟踪项）。
 * 报告文件自身从工作区哈希中排除，否则“写报告”会让下一次 handoff 永远判过期。
 * 非 git / 读取失败：head、hash 为 null，dirty 为 false，gate 照常执行。
 */
function readGitBinding(dir: string, reportPath: string): GitBinding {
  const headText = gitText(dir, ['rev-parse', 'HEAD']);
  const head = headText === null ? null : headText.trim() === '' ? null : headText.trim();
  const statusText = gitText(dir, ['status', '--porcelain', '-uall']);
  if (statusText === null) return { head, worktreeHash: null, worktreeDirty: false };

  const reportRelativePath = toPosixRelative(dir, reportPath);
  const runLogRelativePath = toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE));
  const snapshot = worktreeSnapshot(statusText, reportRelativePath, runLogRelativePath);
  return { head, worktreeHash: snapshot.hash, worktreeDirty: snapshot.dirty };
}

/**
 * 读 `.flow.json` 的 kit 版本与标准文件版本；缺文件、坏 JSON、字段不对一律 null，不阻断 gate。
 * `standardVersion` 取配对标准文档标题里的 `vX.Y`（如 v1.1），不是 kit 版本。
 */
function readVersions(dir: string): { kitVersion: string | null; standardVersion: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(dir, '.flow.json'), 'utf8'));
  } catch {
    return { kitVersion: null, standardVersion: null };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { kitVersion: null, standardVersion: null };
  }
  const kit = (parsed as Record<string, unknown>).kit;
  if (kit === null || typeof kit !== 'object' || Array.isArray(kit)) {
    return { kitVersion: null, standardVersion: null };
  }
  const version = (kit as Record<string, unknown>).version;
  const kitVersion = typeof version === 'string' && version.trim() !== '' ? version : null;

  let standardVersion: string | null = null;
  const kitPath = (kit as Record<string, unknown>).path;
  if (typeof kitPath === 'string' && kitPath.trim() !== '') {
    const kitDir = isAbsolute(kitPath) ? kitPath : resolve(dir, kitPath);
    try {
      const text = readFileSync(join(kitDir, STANDARD_RELATIVE_PATH), 'utf8');
      const match = /^#\s+.*?\bv(\d+\.\d+)\b/m.exec(text);
      if (match !== null) standardVersion = `v${match[1]}`;
    } catch {
      // 标准文件不可读不影响门禁；报告里保持 null。
    }
  }

  return { kitVersion, standardVersion };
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

function loadConfig(configPath: string): { config: GateConfig; text: string } {
  const text = readConfigText(configPath);
  try {
    return { config: parseGateConfig(text), text };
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

function executeGate(config: GateConfig, dir: string): Pick<GateReport, 'ok' | 'steps'> {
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
    writeFileAtomic(reportPath, `${JSON.stringify(report, null, 2)}\n`, { force: true });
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

interface GateTargets {
  dir: string;
  configPath: string;
  reportPath: string;
}

/**
 * 解析项目目录、配置文件与报告路径；执行与预览共用。
 * 两边走同一条解析路径，预览才不会对非法配置更宽松或指向别的文件。
 */
function resolveGateTargets(options: GateOptions): GateTargets {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const configPath =
    options.configPath !== undefined
      ? resolveFrom(options.cwd, options.configPath)
      : join(dir, 'gate.json');
  const reportPath =
    options.reportPath !== undefined
      ? resolveFrom(options.cwd, options.reportPath)
      : join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  return { dir, configPath, reportPath };
}

/**
 * 预览门禁：读配置并返回将执行的步骤；不执行命令、不写报告、不追加运行台账。
 * 配置错误与正常 gate 共用 `loadConfig`，同样映射为退出码 2，不因预览放宽校验。
 */
export function runGateDryRun(options: GateOptions): GateDryRunPlan {
  const { configPath, reportPath } = resolveGateTargets(options);
  const { config } = loadConfig(configPath);
  return {
    dryRun: true,
    configPath,
    reportPath,
    steps: config.steps.map((step) => ({ ...step })),
  };
}

/**
 * 跑门禁：读配置 → 顺序执行 → 写报告。报告写失败也退出 2（视为没留下证据）。
 * 报告默认写到 `<dir>/docs/engineering/evidence/gate-latest.json`。
 */
export function runGate(options: GateOptions): GateRunResult {
  const { dir, configPath, reportPath } = resolveGateTargets(options);
  const { config, text: configText } = loadConfig(configPath);

  // 执行前取绑定信息：报告写盘发生在之后，记录的是“跑门禁时代码/配置的状态”。
  const startedMs = Date.now();
  const ranAt = new Date(startedMs).toISOString();
  const runId = process.env.FLOW_RUN_ID ?? createRunId();
  const binding = readGitBinding(dir, reportPath);
  const versions = readVersions(dir);
  const executed = executeGate(config, dir);

  const report: GateReport = {
    runId,
    head: binding.head,
    worktreeHash: binding.worktreeHash,
    worktreeDirty: binding.worktreeDirty,
    configHash: sha256Text(configText),
    standardVersion: versions.standardVersion,
    kitVersion: versions.kitVersion,
    ranAt,
    ok: executed.ok,
    steps: executed.steps,
  };
  writeReport(reportPath, report);

  // 报告是“最新快照”，台账是“历史”；两者都写成功才算一次可信的门禁运行。
  try {
    appendRunRecord(dir, {
      schemaVersion: 1,
      runId,
      ts: ranAt,
      command: 'gate',
      argv: process.argv.slice(2),
      cwd: process.cwd(),
      actor: detectActor().actor,
      ci: detectActor().ci,
      head: report.head,
      worktreeHash: report.worktreeHash,
      worktreeDirty: report.worktreeDirty,
      configHash: report.configHash,
      ok: report.ok,
      durationMs: Math.max(0, Date.now() - startedMs),
      steps: report.steps.map((step) => ({
        id: step.id,
        name: step.name,
        status: step.status,
        exitCode: step.exitCode,
        durationMs: step.durationMs,
      })),
      toolVersion: VERSION,
    });
  } catch (error) {
    if (error instanceof RunLogInputError) {
      throw new GateInputError(error.message, error.hint, error.path);
    }
    throw error;
  }

  return { report, configPath, reportPath };
}
