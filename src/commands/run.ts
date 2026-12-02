/**
 * `run` command layer: pick models by profile, build the dispatch prompt, call
 * the executor CLI, classify failures (quota/auth/other) and fall back to the
 * next candidate model.
 *
 * Quota is only inferred from a failed call: never probe proactively or guess
 * remaining quota. Every attempt is appended to
 * `docs/engineering/evidence/quota.jsonl` so a human can see why the model
 * changed.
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
  /** Model profile name; when omitted, resolve it from the task package role (roles mapping or same-name profile). */
  profile?: string;
  /** `--models`; defaults to models.json under cwd. */
  modelsPath?: string;
  /** `--dir`: executor working directory, also the root for ledgers and receipts. */
  dir: string;
  roleCardPath?: string;
  /** `--dry-run`: print the commands and candidate order only; start no process and write no ledger. */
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
  /** In a dry run only these fields are meaningful. */
  command?: string[];
  dryRun?: boolean;
}

export interface RunResult {
  ok: boolean;
  runId: string;
  taskId: string;
  role: string;
  /** Task package review.reviewer; absent when not declared. */
  reviewer?: string;
  /** Profile actually used (explicit --profile or resolved from role). */
  profile: string;
  /** Receipt path agreed for the role. */
  receiptPath: string;
  model?: string;
  attempts: RunAttempt[];
  /** True when every candidate failed; an auth problem also stops here. */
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
      'Cannot find models.json; create one at the repository root (see models.example.json).',
      absolute,
    );
  }
  return parseModelsConfig(text, absolute);
}

/** One ledger row per attempt; append-only, and failures keep their reason. */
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

/** One ledger row per agent dispatch: who (role/model/executor) did what on which task. */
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
    // A failed ledger write does not change the dispatch result; the attempt list in the output is enough.
  }
}

function appendAgentRun(dir: string, entry: AgentRunEntry): void {
  const path = join(dir, AGENT_RUN_LOG_RELATIVE);
  try {
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(entry)}\n`, 'utf8');
  } catch {
    // Same as above: the dispatch record is side evidence and never blocks execution.
  }
}

function shellQuote(argv: string[]): string {
  return argv
    .map((part) => {
      // An inlined prompt can be thousands of characters; show only its length in a dry run.
      if (part.length > 120) return `<argument: ${part.length} chars>`;
      return /^[\w./:=@+-]+$/.test(part) ? part : `'${part.replaceAll("'", `'\\''`)}'`;
    })
    .join(' ');
}

/**
 * Run one complete "task -> candidate models -> call -> fallback" loop.
 *
 * Input problems throw RunInputError (the CLI maps them to exit 2); call
 * failures are recorded in attempts, not thrown.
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
        'Copy models.example.json to models.json and fill in the executors and models available on this machine.',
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
        'Map the role to a profile in models.json roles, declare a profile with the same name as the role, or pass --profile explicitly.',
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
      throw new RunInputError(error.message, 'Declare that profile under profiles in models.json.', error.path);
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
        throw new RunInputError(error.message, 'Check the models/executors sections in models.json.', error.path);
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

/** Human-readable output; with `--json` the CLI uses serializeRunResult. */
export function renderRunReport(result: RunResult, dir: string, dryRun: boolean): string {
  const lines: string[] = [];
  lines.push(
    `Dispatch ${result.taskId} (role=${result.role}, profile=${result.profile}${dryRun ? ', dry-run' : ''})`,
  );
  for (const attempt of result.attempts) {
    const head = `  ${attempt.index}. ${attempt.executor} / ${attempt.model}`;
    if (attempt.dryRun) {
      lines.push(`${head} → ${shellQuote(attempt.command ?? [])}`);
      continue;
    }
    if (attempt.failure === 'none') {
      lines.push(`${head} → ok (${(attempt.durationMs / 1000).toFixed(1)}s)`);
      continue;
    }
    const reason = attempt.signal === '' ? `exit code ${attempt.exitCode}` : attempt.signal;
    if (attempt.failure === 'quota') lines.push(`${head} → quota exhausted: ${reason}`);
    else if (attempt.failure === 'auth') lines.push(`${head} → authentication/key problem: ${reason}`);
    else lines.push(`${head} → failed: ${reason}`);
  }
  if (result.authBlocked) {
    lines.push('Stopped on an authentication problem: fix that executor login, then dispatch again; do not work around it by switching models.');
  } else if (result.exhausted) {
    lines.push(`All candidate models failed: see ${join(dir, QUOTA_LOG_RELATIVE)}; add candidates or wait for quota to recover.`);
  } else if (!dryRun) {
    lines.push(`Receipt expected at ${result.receiptPath}; run flow check-return --receipt to self-check.`);
  }
  return `${lines.join('\n')}\n`;
}

export function serializeRunResult(result: RunResult): string {
  return JSON.stringify({ schemaVersion: 1, ...result });
}

