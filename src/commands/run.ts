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
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { AGENT_RUN_LOG_RELATIVE, AgentRunsInputError, readAgentRunRecords } from '../core/agent-runs.ts';
import type { AgentRunEntry } from '../core/agent-runs.ts';
import { HISTORY_DAYS, HISTORY_TASK_LIMIT, modelIdentity, rankModelCandidates } from '../core/model-routing.ts';
import type { ModelRoutingScore, RoutingIdentity, RoutingStrategy } from '../core/model-routing.ts';
import { createRunId } from '../core/run-log.ts';
import { DispatchInputError, buildDispatchPrompt } from './dispatch.ts';
import { ModelFeedbackError, readModelReviewScore } from './model-feedback.ts';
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
export { AGENT_RUN_LOG_RELATIVE } from '../core/agent-runs.ts';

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

/** Captured stdout may contain executor commentary before the receipt; the receipt front matter is the first --- line. */
function capturedReceiptText(stdout: string): string {
  const text = stdout.replace(/^\uFEFF/, '');
  const match = /^---[ \t]*\r?$/m.exec(text);
  if (match === null) return text;
  return text.slice(match.index);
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
  identity?: RoutingIdentity;
  dryRun?: boolean;
}

interface ModelSelection {
  strategy: RoutingStrategy;
  primary: string;
  historyDays: number;
  taskLimit: number;
  candidates: ModelRoutingScore[];
  warnings: string[];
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
  selection?: ModelSelection;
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

function appendLedger(dir: string, entry: QuotaLogEntry): void {
  const path = join(dir, QUOTA_LOG_RELATIVE);
  try {
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(entry)}\n`, 'utf8');
  } catch {
    // A failed ledger write does not change the dispatch result; the attempt list in the output is enough.
  }
}

function appendAgentRun(dir: string, entry: AgentRunEntry): boolean {
  const path = join(dir, AGENT_RUN_LOG_RELATIVE);
  try {
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(entry)}\n`, 'utf8');
    return true;
  } catch {
    return false;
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

function adaptiveSelection(
  dir: string,
  config: ModelsConfig,
  candidates: readonly string[],
  scope: { taskId: string; profile: string; role: string },
): ModelSelection {
  const { profile, role } = scope;
  if (role !== 'builder' && role !== 'ops') {
    throw new RunInputError(
      `Adaptive profile "${profile}" cannot be used by role "${role}".`,
      'Choose a static profile with a read-only executor for independent reviews.',
    );
  }

  try {
    const ledger = readAgentRunRecords(dir, true);
    const warnings: string[] = [];
    if (ledger.invalid > 0) warnings.push(`skipped ${ledger.invalid} invalid rows in the agent run log.`);
    let invalidReviews = 0;
    const strategy = config.profiles[profile]?.strategy ?? 'ranked';
    const ranked = rankModelCandidates(candidates, config, scope, ledger.records, (record) => {
      const score = readModelReviewScore(dir, record);
      if (score !== 'invalid') return score;
      invalidReviews += 1;
      return 0;
    }, Date.now(), strategy);
    if (invalidReviews > 0) warnings.push(`ignored ${invalidReviews} invalid model feedback records.`);
    return {
      strategy,
      primary: ranked[0]!.model,
      historyDays: HISTORY_DAYS,
      taskLimit: HISTORY_TASK_LIMIT,
      candidates: ranked,
      warnings,
    };
  } catch (error) {
    if (error instanceof AgentRunsInputError) throw new RunInputError(error.message, error.hint, error.path);
    if (error instanceof ModelFeedbackError) {
      throw new RunInputError(error.message, 'Make sure the model feedback is readable, then retry.', error.path);
    }
    throw error;
  }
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

  const selection = config.profiles[profile]?.adaptive === true
    ? adaptiveSelection(dir, config, candidates, { profile, role, taskId })
    : undefined;
  if (selection !== undefined) candidates = selection.candidates.map(({ model }) => model);

  const runId = options.dryRun ? createRunId() : randomUUID();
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
    const identity = modelIdentity(config, modelId);
    const executor = rendered.executor;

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
        identity,
        dryRun: true,
      });
      successModel = successModel ?? modelId;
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

    let failure: RunAttempt['failure'] = exitCode === 0 ? 'none' : classifyFailure(combined, config.retry);
    let signal = failure === 'none' ? '' : firstMatchingLine(combined, config.retry, failure);
    if (failure === 'none' && rendered.receiptVia === 'stdout') {
      const receiptAbsolute = resolve(dir, receiptPath);
      try {
        mkdirSync(dirname(receiptAbsolute), { recursive: true });
        writeFileSync(receiptAbsolute, capturedReceiptText(result.stdout ?? ''), 'utf8');
      } catch (error) {
        failure = 'other';
        signal = `could not write receipt: ${error instanceof Error ? error.message : String(error)}`;
      }
    }
    const outcome = { exitCode, failure, signal, durationMs };
    attempts.push({ index: index + 1, model: modelId, executor, ...outcome });

    const entry = { ...baseEntry, at: new Date().toISOString(), model: modelId, executor, ...outcome };
    appendLedger(dir, entry);
    const recorded = appendAgentRun(dir, {
      ...entry,
      attempt: index + 1,
      agent: identity.agent,
      modelName: identity.modelName,
      ...(identity.reasoning !== null ? { effort: identity.reasoning } : {}),
    });
    if (!recorded) selection?.warnings.push(`could not record attempt ${index + 1} in the agent run log.`);

    if (failure === 'none') {
      successModel = modelId;
      break;
    }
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
    ...(selection !== undefined ? { selection } : {}),
    attempts,
    exhausted: !authBlocked && successModel === undefined,
    authBlocked,
  };
}

function formatIdentity({ agent, modelName, reasoning }: RoutingIdentity): string {
  return `[agent=${agent}, model=${modelName}, reasoning=${reasoning ?? 'executor/provider default'}]`;
}

/** Human-readable output; with `--json` the CLI uses serializeRunResult. */
export function renderRunReport(result: RunResult, dir: string, dryRun: boolean): string {
  const lines: string[] = [];
  lines.push(
    `Dispatch ${result.taskId} (role=${result.role}, profile=${result.profile}${dryRun ? ', dry-run' : ''})`,
  );
  if (result.selection !== undefined) {
    if (!dryRun) lines.push(`Run ID: ${result.runId}`);
    lines.push(`Candidate weights (${result.selection.strategy}, primary: ${result.selection.primary})`);
    for (const candidate of result.selection.candidates) {
      const chance = candidate.chance === undefined ? '' : ` chance=${(candidate.chance * 100).toFixed(2)}%`;
      lines.push(
        `  ${candidate.model} score=${candidate.score} baseline=${candidate.baseline}` +
          ` execution=${candidate.executionScore} review=${candidate.reviewScore} samples=${candidate.samples.length}` +
          ` ${formatIdentity(candidate)}` + chance,
      );
    }
  }
  for (const attempt of result.attempts) {
    const head = `  ${attempt.index}. ${attempt.executor} / ${attempt.model}`;
    if (attempt.dryRun) {
      const identity = result.selection === undefined && attempt.identity !== undefined
        ? ` ${formatIdentity(attempt.identity)}`
        : '';
      lines.push(`${head}${identity} → ${shellQuote(attempt.command ?? [])}`);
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

