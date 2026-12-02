/**
 * `run` 命令层：按 profile 选模型、生成派单 prompt、调用执行器 CLI、
 * 失败分类（额度/登录/其它）并自动降级到下一个候选模型。
 *
 * 只认「调用失败」这一个额度信号：不做主动探测，也不猜测剩余额度。
 * 每次尝试都追加到 `docs/engineering/evidence/quota.jsonl`，供人看「为什么切了模型」。
 */

import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { createRunId } from '../core/run-log.ts';
import { DispatchInputError, buildDispatchPrompt } from './dispatch.ts';
import {
  MODELS_FILE,
  ModelsConfigError,
  classifyFailure,
  firstMatchingLine,
  parseModelsConfig,
  renderCommand,
  resolveProfile,
  resolveRoleProfile,
} from '../core/models.ts';
import type { FailureKind, ModelsConfig } from '../core/models.ts';

export const QUOTA_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'quota.jsonl');
export const AGENT_RUN_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'agent-runs.jsonl');

export class RunInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'RunInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface RunOptions {
  taskPath: string;
  /** 模型 profile 名；缺省时按任务包 role 解析（roles 映射或同名 profile）。 */
  profile?: string;
  /** `--models`；缺省为 cwd 下的 models.json。 */
  modelsPath?: string;
  /** `--dir`：执行器工作目录，也是台账与回执的根。 */
  dir: string;
  roleCardPath?: string;
  /** `--dry-run`：只打印将要执行的命令与候选顺序，不启动进程、不写台账。 */
  dryRun: boolean;
  cwd: string;
}

export interface RunAttempt {
  index: number;
  model: string;
  executor: string;
  exitCode: number;
  failure: FailureKind | 'none';
  signal: string;
  durationMs: number;
  /** 干跑时只有这些字段有意义。 */
  command?: string[];
  dryRun?: boolean;
}

export interface RunResult {
  ok: boolean;
  runId: string;
  taskId: string;
  role: string;
  /** 任务包 review.reviewer；未声明时不存在。 */
  reviewer?: string;
  /** 实际使用的 profile（显式 --profile 或按 role 解析）。 */
  profile: string;
  /** 按角色约定的回执路径。 */
  receiptPath: string;
  model?: string;
  attempts: RunAttempt[];
  /** 全部候选都失败时为 true；登录问题也会停在这里。 */
  exhausted: boolean;
  authBlocked: boolean;
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function readModelsConfig(cwd: string, modelsPath: string | undefined): ModelsConfig {
  const absolute = resolveFrom(cwd, modelsPath ?? MODELS_FILE);
  let text: string;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch {
    throw new ModelsConfigError(
      '找不到 models.json；先在仓库根建一份（可参考 models.example.json）。',
      absolute,
    );
  }
  return parseModelsConfig(text, absolute);
}

/** 一次尝试的台账行；append-only，失败也要留下原因。 */
export interface QuotaLogEntry {
  schemaVersion: 1;
  at: string;
  runId: string;
  taskId: string;
  role: string;
  profile: string;
  model: string;
  executor: string;
  exitCode: number;
  failure: FailureKind | 'none';
  signal: string;
  durationMs: number;
  receiptPath: string;
}

/** 一次 agent 派单的台账行：谁（role/model/executor）在哪个任务上做了什么。 */
export interface AgentRunEntry {
  schemaVersion: 1;
  at: string;
  runId: string;
  taskId: string;
  role: string;
  reviewer?: string;
  profile: string;
  model: string;
  executor: string;
  attempt: number;
  exitCode: number;
  failure: FailureKind | 'none';
  signal: string;
  durationMs: number;
  receiptPath: string;
}

function appendLedger(dir: string, entry: QuotaLogEntry): void {
  const path = join(dir, QUOTA_LOG_RELATIVE);
  try {
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(entry)}\n`, 'utf8');
  } catch {
    // 台账写不进去不影响派单结果；人看输出里的尝试列表即可。
  }
}

function appendAgentRun(dir: string, entry: AgentRunEntry): void {
  const path = join(dir, AGENT_RUN_LOG_RELATIVE);
  try {
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(entry)}\n`, 'utf8');
  } catch {
    // 同上：派单记录是旁路证据，不阻断执行。
  }
}

function shellQuote(argv: string[]): string {
  return argv
    .map((part) => {
      // 内联 prompt 可能有几千字，干跑只显示长度，别把整段任务书糊到终端。
      if (part.length > 120) return `<参数 ${part.length} 字符>`;
      return /^[\w./:=@+-]+$/.test(part) ? part : `'${part.replaceAll("'", `'\\''`)}'`;
    })
    .join(' ');
}

/**
 * 执行一次「任务 → 候选模型 → 调用 → 失败降级」的完整循环。
 *
 * 输入问题抛 RunInputError（CLI 映射退出 2）；调用失败本身不抛，写进 attempts。
 */
export function runTask(options: RunOptions): RunResult {
  const dir = resolveFrom(options.cwd, options.dir);
  let config: ModelsConfig;
  try {
    config = readModelsConfig(options.cwd, options.modelsPath);
  } catch (error) {
    if (error instanceof ModelsConfigError) {
      throw new RunInputError(
        error.message,
        '把 models.example.json 复制成 models.json，按本机实际执行器与模型改写。',
        error.path,
      );
    }
    throw error;
  }

  let prompt: string;
  let taskId: string;
  let role: string;
  let reviewer: string | undefined;
  let receiptPath: string;
  try {
    const dispatch = buildDispatchPrompt({
      taskPath: options.taskPath,
      ...(options.roleCardPath !== undefined ? { roleCardPath: options.roleCardPath } : {}),
      force: false,
      cwd: options.cwd,
    });
    prompt = dispatch.prompt;
    taskId = dispatch.taskId;
    role = dispatch.role;
    reviewer = dispatch.reviewer;
    receiptPath = dispatch.receiptPath;
  } catch (error) {
    if (error instanceof DispatchInputError) {
      throw new RunInputError(error.message, error.hint, error.path);
    }
    throw error;
  }

  let profile: string;
  try {
    profile = options.profile ?? resolveRoleProfile(config, role);
  } catch (error) {
    if (error instanceof ModelsConfigError) {
      throw new RunInputError(
        error.message,
        '在 models.json 的 roles 里把角色映射到 profile，或声明与角色同名的 profile；也可显式传 --profile。',
        error.path,
      );
    }
    throw error;
  }

  let candidates: string[];
  try {
    candidates = resolveProfile(config, profile);
  } catch (error) {
    if (error instanceof ModelsConfigError) {
      throw new RunInputError(error.message, '在 models.json 的 profiles 里声明该 profile。', error.path);
    }
    throw error;
  }

  const runId = createRunId();
  const baseEntry = {
    schemaVersion: 1 as const,
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    receiptPath,
  };

  const limit = Math.min(config.retry.maxAttempts, candidates.length);
  const attempts: RunAttempt[] = [];
  let successModel: string | undefined;
  let authBlocked = false;

  for (let index = 0; index < limit; index += 1) {
    const modelId = candidates[index] as string;
    let rendered;
    try {
      rendered = renderCommand(config, modelId, prompt, {
        dir,
        receipt: resolve(dir, receiptPath),
      });
    } catch (error) {
      if (error instanceof ModelsConfigError) {
        throw new RunInputError(error.message, '检查 models.json 的 models/executors 段。', error.path);
      }
      throw error;
    }
    const model = config.models[modelId];
    const executor = model?.executor ?? rendered.executor;

    if (options.dryRun) {
      attempts.push({
        index: index + 1,
        model: modelId,
        executor,
        exitCode: 0,
        failure: 'none',
        signal: '',
        durationMs: 0,
        command: rendered.argv,
        dryRun: true,
      });
      successModel = modelId;
      continue;
    }

    const startedAt = Date.now();
    const result = spawnSync(rendered.argv[0] as string, rendered.argv.slice(1), {
      cwd: dir,
      encoding: 'utf8',
      input: rendered.stdin,
      timeout: rendered.timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
      env: process.env,
    });
    const durationMs = Date.now() - startedAt;
    const exitCode = result.status ?? 1;
    const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}${
      result.error === undefined ? '' : `\n${result.error.message}`
    }`;

    if (exitCode === 0) {
      const attempt: RunAttempt = {
        index: index + 1,
        model: modelId,
        executor,
        exitCode,
        failure: 'none',
        signal: '',
        durationMs,
      };
      attempts.push(attempt);
      const at = new Date().toISOString();
      appendLedger(dir, {
        ...baseEntry,
        at,
        model: modelId,
        executor,
        exitCode,
        failure: 'none',
        signal: '',
        durationMs,
      });
      appendAgentRun(dir, {
        ...baseEntry,
        at,
        model: modelId,
        executor,
        attempt: index + 1,
        exitCode,
        failure: 'none',
        signal: '',
        durationMs,
      });
      successModel = modelId;
      break;
    }

    const failure = classifyFailure(combined, config.retry);
    const signal = firstMatchingLine(combined, config.retry, failure);
    attempts.push({ index: index + 1, model: modelId, executor, exitCode, failure, signal, durationMs });
    const at = new Date().toISOString();
    appendLedger(dir, {
      ...baseEntry,
      at,
      model: modelId,
      executor,
      exitCode,
      failure,
      signal,
      durationMs,
    });
    appendAgentRun(dir, {
      ...baseEntry,
      at,
      model: modelId,
      executor,
      attempt: index + 1,
      exitCode,
      failure,
      signal,
      durationMs,
    });

    if (failure === 'auth') {
      authBlocked = true;
      break;
    }
    if (failure !== 'quota') break;
  }

  return {
    ok: successModel !== undefined && (options.dryRun || attempts.some((a) => a.failure === 'none' && !a.dryRun)),
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    receiptPath,
    ...(successModel !== undefined ? { model: successModel } : {}),
    attempts,
    exhausted: !authBlocked && successModel === undefined,
    authBlocked,
  };
}

/** 人读输出；`--json` 时由 CLI 走 serializeRunResult。 */
export function renderRunReport(result: RunResult, dir: string, dryRun: boolean): string {
  const lines: string[] = [];
  lines.push(
    `派单 ${result.taskId}（role=${result.role}，profile=${result.profile}${dryRun ? '，干跑' : ''}）`,
  );
  for (const attempt of result.attempts) {
    const head = `  ${attempt.index}. ${attempt.executor} / ${attempt.model}`;
    if (attempt.dryRun) {
      lines.push(`${head} → ${shellQuote(attempt.command ?? [])}`);
      continue;
    }
    if (attempt.failure === 'none') {
      lines.push(`${head} → 成功（${(attempt.durationMs / 1000).toFixed(1)}s）`);
      continue;
    }
    const reason = attempt.signal === '' ? `退出码 ${attempt.exitCode}` : attempt.signal;
    if (attempt.failure === 'quota') lines.push(`${head} → 额度不足：${reason}`);
    else if (attempt.failure === 'auth') lines.push(`${head} → 登录/密钥问题：${reason}`);
    else lines.push(`${head} → 失败：${reason}`);
  }
  if (result.authBlocked) {
    lines.push('停在登录问题上：先修好该执行器的登录，再重派；不要靠换模型绕过。');
  } else if (result.exhausted) {
    lines.push(`候选模型全部失败：看 ${join(dir, QUOTA_LOG_RELATIVE)}，必要时补新的候选或等额度恢复。`);
  } else if (!dryRun) {
    lines.push(`回执应为 ${result.receiptPath}；跑 flow check-return --receipt 自检。`);
  }
  return `${lines.join('\n')}\n`;
}

export function serializeRunResult(result: RunResult): string {
  return JSON.stringify({ schemaVersion: 1, ...result });
}

