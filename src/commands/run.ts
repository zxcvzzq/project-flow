/**
 * `run` command layer: pick models by profile, build the dispatch prompt, call
 * the executor CLI, classify failures (quota/auth/other) and fall back to the
 * next candidate model.
 *
 * Quota is only inferred from a failed call: never probe proactively or guess
 * remaining quota. Every attempt is appended to the project's quota ledger so a
 * human can see why the model changed. PF-EFF-04: for git projects that ledger
 * lives outside the delivery worktree at
 * `$FLOW_HOME/runner-ledger/projects/<clone>/docs/engineering/evidence/quota.jsonl`
 * (non-git scratch dirs keep the legacy in-worktree path); a ledger write failure
 * is reported on the result, never swallowed silently. PF-EFF-04-FIX: a git probe
 * that cannot establish repository identity fails the command (exit 2) instead of
 * falling back to the non-git in-worktree path.
 */

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import {
  AgentRunsInputError,
  QUOTA_LOG_RELATIVE,
  appendLedgerLine,
  readAgentRunRecords,
  runnerLedgerPaths,
  workingDirectoryId,
  writeAttemptLifecycleRow,
} from '../core/agent-runs.ts';
import type { AgentRunEntry, OpenAttemptEntry, RunnerLedgerPaths } from '../core/agent-runs.ts';
import { HISTORY_DAYS, HISTORY_TASK_LIMIT, compareShadowSelection, modelIdentity, rankModelCandidates } from '../core/model-routing.ts';
import type { ModelRoutingScore, RoutingIdentity, RoutingStrategy, ShadowComparison } from '../core/model-routing.ts';
import { buildAttributionFacts } from '../core/routing-attribution.ts';
import type { RunFact } from '../core/routing-attribution.ts';
import { createRunId } from '../core/run-log.ts';
import { DispatchInputError, buildDispatchPrompt } from './dispatch.ts';
import {
  captureE1Admission,
  e1RefusalHint,
  e1RefusalMessage,
  E1AdmissionError,
} from './e1-admission.ts';
import type { E1AdmissionSnapshot } from './e1-admission.ts';
import { ModelFeedbackError, readAttributionRecords, readModelReviewScore } from './model-feedback.ts';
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
import { parseTaskPackageJson, TaskPackageError } from '../core/task-package.ts';
import type { TaskPackageDelivery, TaskPackageEstimate } from '../core/task-package.ts';
import { findUnsupportedPathDeclarations, unsupportedPathDeclarationsMessage } from '../core/glob.ts';
import { resolveGitSha, validateAttemptReceipt, validateEscalationTemplate, verifyDeliveryCommit } from '../core/delivery.ts';
import type { DeliveryFailure } from '../core/delivery.ts';
import { checkReturn } from './check-return.ts';
import { captureRunUsage, summarizeRunUsage } from '../core/run-usage.ts';
import type { RunUsage } from '../core/run-usage.ts';
import {
  reserveRunBudgetAttempt,
  resolveRunBudget,
  settleRunBudgetAttempt,
} from './run-budget.ts';
import { RUN_BUDGET_AUTHORITY, runBudgetRequestId } from '../core/run-budget.ts';
import type { RunBudgetAttemptSummary, RunBudgetSummary } from '../core/run-budget.ts';
import { isValidLabel, sha256Hex } from '../core/run-evidence.ts';
import type { RunClassification } from '../core/run-evidence.ts';
import {
  RunEvidenceInputError,
  beginRunEvidence,
  precheckRunEvidenceForRunner,
  sealRunEvidence,
  writeRunnerCaptureFiles,
} from './run-evidence.ts';
import type { RunnerCaptureObservation } from './run-evidence.ts';

import {
  decide as decideRunContinue,
  validateState as validateRunContinueState,
} from '../core/run-continue.ts';
import type {
  Caps,
  RunContinueAction,
  RunContinueClassification,
  RunContinueState,
  Usage,
} from '../core/run-continue.ts';

export { AGENT_RUN_LOG_RELATIVE, QUOTA_LOG_RELATIVE } from '../core/agent-runs.ts';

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

/**
 * PF-ROUTING-02A-FIX2: a legacy package (no estimate, no delivery) obeys the A3 verdict too.
 * Its receipt bar stays the lenient legacy one (front-matter fence rather than the six fields
 * and task-id checks), but text without any fence is chat output, not a receipt: judge it as
 * missing so `validateAttemptReceipt` classifies missing_receipt instead of trusting the dump.
 * New-contract texts pass through untouched; their own front-matter parse already rejects them.
 */
function attemptReceiptText(text: string, newContract: boolean): string {
  if (newContract) return text;
  return /^---[ \t]*\r?$/m.test(text) ? text : '';
}

/**
 * Role gate for one resolved alias: auditor/reviewer may not dispatch a writable executor.
 * Unknown aliases are reported by their own dedicated error at the place they are introduced;
 * this gate only judges aliases that resolve.
 */
function assertReadOnlyEligible(config: ModelsConfig, alias: string, role: string, label: string): void {
  if (role !== 'auditor' && role !== 'reviewer') return;
  const entry = config.models[alias];
  if (entry === undefined) return;
  if (config.executors[entry.executor]?.readOnly !== true) {
    throw new RunInputError(
      `${label} "${alias}" is not read-only for role "${role}".`,
      'Choose a read-only executor for every auditor/reviewer assignment in the chain.',
    );
  }
}

/**
 * Final resolved-pool gate for review roles: covers role/profile defaults (no estimate),
 * mixed pools and fallbacks after adaptive/v1 selection, before any ledger or process
 * side effect. This is a command/executor capability check, not an OS sandbox.
 */
function assertResolvedCandidatesReadOnlyEligible(config: ModelsConfig, candidates: readonly string[], role: string): void {
  if (role !== 'auditor' && role !== 'reviewer') return;
  for (const alias of candidates) {
    assertReadOnlyEligible(config, alias, role, 'Resolved candidate');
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
  /** `--book=<file>` optional explicit task book; default is beside the task, 任务书-<task.id>.md. */
  bookPath?: string;
  /** `--prompt-format=full|role-view`; absent means full (the unchanged default). */
  promptFormat?: string;
  /** Exec contract file path; only allowed and required with role-view. */
  execContractPath?: string;
  /** `--dry-run`: print the commands and candidate order only; start no process and write no ledger. */
  dryRun: boolean;
  /** Explicit budget ledger (`--budget-ledger`); paired with budgetApprovalRef, never defaulted. */
  budgetLedger?: string;
  /** Explicit approval reference (`--budget-approval-ref`); must match the ledger's approvalRef. */
  budgetApprovalRef?: string;
  /** Explicit run-evidence pack root (`--run-evidence-root`); paired with runEvidenceLabel. */
  runEvidenceRoot?: string;
  /** Explicit run-evidence label (`--run-evidence-label`); paired with runEvidenceRoot. */
  runEvidenceLabel?: string;
  /** Explicit run-continue state JSON (`--run-continue-state`); paired with runContinueObservation. */
  runContinueState?: string;
  /** Explicit run-continue observation sidecar (`--run-continue-observation`); paired with runContinueState. */
  runContinueObservation?: string;
  /**
   * `--policy`: PF-ROUTING-02C-JOIN shadow/opt-in mode.
   * 'off' (default) never touches the v1 scorer; 'shadow' compares it read-only;
   * 'v1' opts the builder/ops pool into the v1 draw order. Explicit
   * estimate.primary frozen chains are never rewritten, and auditor/reviewer
   * pools always keep the configured order (the switch is builder-side opt-in).
   */
  policy?: 'off' | 'shadow' | 'v1';
  cwd: string;
  /** Internal reuse: a snapshot already captured by the caller (same bytes). */
  snapshot?: E1AdmissionSnapshot;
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
  usage?: RunUsage;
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
  /** The attempt produced every contracted delivery artifact; separate from process success. */
  delivered: boolean;
  /** Terminal delivery failure name; absent for a successful delivery. */
  deliveryFailure?: DeliveryFailure;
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
  /** Attempted-run totals, not evidence of task acceptance. */
  usageSummary?: ReturnType<typeof summarizeRunUsage>;
  /** True when every candidate failed; an auth problem also stops here. */
  exhausted: boolean;
  authBlocked: boolean;
  estimate: TaskPackageEstimate;
  delivery: TaskPackageDelivery;
  baseSha?: string;
  frozenPrimary?: string;
  frozenFallback: string[];
  /** Present only when `--policy` was used (the default path stays byte-identical). */
  policy?: 'shadow' | 'v1';
  shadow?: ShadowComparison;
  checkReturn?: {
    command: string[];
    exitCode: number;
    errors: number;
    warnings: string[];
    reportReference?: string;
  };
  /**
   * PF-EFF-04: where this run's ledger rows went (external for git projects,
   * in-worktree only for non-git scratch dirs); absent for dry runs.
   */
  ledgerPaths?: { agentRuns: string; quota: string; root: string; inWorktree: boolean; projectKey: string };
  /** PF-EFF-04: ledger append failures; an empty list means every row was recorded. */
  ledgerWarnings?: string[];
  /** PF-RUN-FACTS-01: structured write diagnostics for queue/start/end/quota rows. */
  ledgerDiagnostics?: Array<{
    code: 'ledger-write-failed';
    stage: 'queue' | 'start' | 'end' | 'quota';
    attempt: number;
    path: string;
    message: string;
  }>;
  /** Present only when both explicit budget options enabled the local-only gate. */
  budget?: RunBudgetSummary;
  /** Present only in explicit run-evidence mode (PF-RUN-EVIDENCE-02). */
  runEvidence?: RunEvidenceRunSummary;
  /** Present only in explicit run-continue mode (PF-RUN-CONTINUE-02); advisory decision, never executed. */
  runContinue?: RunContinueSummary;
  /** Present only in the opt-in role-view prompt mode. */
  promptFormat?: 'role-view';
  /** Role-view hashes/lengths (and a dry-run preview); present only with promptFormat role-view. */
  roleView?: {
    contractSha256: string;
    contractByteLength: number;
    viewSha256: string;
    viewByteLength: number;
    preview?: string;
  };
}

/**
 * PF-RUN-CONTINUE-02: advisory continuation decision summary copied from the
 * accepted pure `decide` result. It deliberately excludes `nextState`: the
 * runner only reports the decision and never persists or executes it.
 */
export interface RunContinueSummary {
  classification: RunContinueClassification;
  action: RunContinueAction;
  reason: string;
  sameSession: boolean;
  sampleId: string | null;
  attemptId: string | null;
  sessionId: string | null;
  continuationCount: number | null;
  used: Usage | null;
  caps: Caps | null;
}

export interface RunEvidenceRunSummary {
  ok: boolean;
  label: string;
  pack: string;
  baseline: string;
  invocationId: string;
  sessionId: string;
  classification: RunClassification;
  verification: { status: 'verified' | 'failed'; manifestSha256: string | null; errors: string[] };
  manifestSha256: string | null;
  reasons: string[];
  /** Present when begin/seal itself failed; never silently swallowed. */
  error?: { code: string; message: string };
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

/** PF-RUN-CONTINUE-02: read the explicit state JSON once (no defaults, no bootstrap). */
function readRunContinueStateFile(absolute: string, taskPath: string): RunContinueState {
  let text: string;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch (error) {
    throw new RunInputError(
      'cannot read --run-continue-state ' + absolute + ': ' + (error instanceof Error ? error.message : String(error)),
      'Provide an explicit readable state JSON file; no executor was started and no ledger row was written.',
      taskPath,
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch (error) {
    throw new RunInputError(
      '--run-continue-state ' + absolute + ' is not valid JSON: ' + (error instanceof Error ? error.message : String(error)),
      'Provide an explicit state JSON file matching the accepted run-continue state schema; no executor was started and no ledger row was written.',
      taskPath,
    );
  }
  const validated = validateRunContinueState(raw);
  if (!validated.ok) {
    throw new RunInputError(
      '--run-continue-state schema invalid: ' + validated.errors.join('; '),
      'Provide a complete explicit run-continue state JSON; no default or inferred value is used; no executor was started and no ledger row was written.',
      taskPath,
    );
  }
  return validated.value;
}

/** PF-RUN-CONTINUE-02: read the explicit observation sidecar once; failures become an invalid raw value for decide (fail closed). */
function readRunContinueObservationRaw(absolute: string): unknown {
  let text: string;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Copy decision fields verbatim; nextState is deliberately excluded and never leaves memory. */
function summarizeRunContinueDecision(decision: ReturnType<typeof decideRunContinue>): RunContinueSummary {
  return {
    classification: decision.classification,
    action: decision.action,
    reason: decision.reason,
    sameSession: decision.sameSession,
    sampleId: decision.sampleId,
    attemptId: decision.attemptId,
    sessionId: decision.sessionId,
    continuationCount: decision.continuationCount,
    used: decision.used,
    caps: decision.caps,
  };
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
  /** PF-RUN-FACTS-01 additive lifecycle fields (present on new rows only). */
  project?: string;
  projectKey?: string;
  cwd?: string;
  cwdId?: string;
  sessionSource?: string;
  sessionRef?: string | null;
  queuedAt?: string;
  startedAt?: string;
  endedAt?: string;
}

/**
 * Append one quota row to the project's quota ledger (PF-EFF-04: outside the
 * worktree for git projects, locked append). ok=false means the row was NOT
 * recorded; the caller must surface it (ledgerWarnings) instead of swallowing.
 */
function appendQuotaLedger(ledger: RunnerLedgerPaths, entry: QuotaLogEntry): { ok: boolean; error?: string } {
  try {
    appendLedgerLine(ledger.quota, JSON.stringify(entry), 'run:quota');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * PF-RUN-FACTS-01: where the attempt's session identity came from. The ordinary runner
 * always launches a fresh executor invocation; a non-empty FLOW_SESSION_ID is recorded
 * verbatim with its source name, otherwise the source stays `ordinary-runner` with a
 * null session ref (never guessed).
 */
function runnerSessionSource(env: NodeJS.ProcessEnv): { sessionSource: string; sessionRef: string | null } {
  const raw = env.FLOW_SESSION_ID;
  if (typeof raw === 'string' && raw.trim() !== '') {
    return { sessionSource: 'env:FLOW_SESSION_ID', sessionRef: raw.trim() };
  }
  return { sessionSource: 'ordinary-runner', sessionRef: null };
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

/** Project label for the attribution scope; reads `.flow.json` if present, never writes. */
function readProjectLabel(dir: string): string {
  try {
    const raw = JSON.parse(readFileSync(join(dir, '.flow.json'), 'utf8')) as { project?: unknown };
    return typeof raw.project === 'string' && raw.project.trim() !== '' ? raw.project.trim() : 'local';
  } catch {
    return 'local';
  }
}

/**
 * Build the policy v1 shadow view from the real ledgers (dispatch ledger rows +
 * feedback store). Read-only: no ledger write, no process start (M2/M3).
 */
function buildShadowComparison(
  dir: string,
  config: ModelsConfig,
  ctx: { role: string; profile: string; taskId: string; candidates: readonly string[]; adaptive: boolean },
): ShadowComparison {
  const ledger = readAgentRunRecords(dir, true);
  const runs: RunFact[] = ledger.records.map((entry) => ({
    runId: entry.runId,
    attempt: entry.attempt,
    taskId: entry.taskId,
    role: entry.role,
    profile: entry.profile,
    model: entry.model,
    ...(entry.agent !== undefined ? { agent: entry.agent } : {}),
    ...(entry.modelName !== undefined ? { modelName: entry.modelName } : {}),
    ...(entry.effort !== undefined ? { effort: entry.effort } : {}),
    executor: entry.executor,
    at: entry.at,
    exitCode: entry.exitCode,
    failure: entry.failure,
    signal: entry.signal,
    ...(entry.delivered !== undefined ? { delivered: entry.delivered } : {}),
    ...(entry.ok !== undefined ? { ok: entry.ok } : {}),
    ...(entry.deliveryFailure !== undefined ? { deliveryFailure: entry.deliveryFailure } : {}),
  }));
  const identities: Record<string, { agent: string; modelName: string; effort: string | null }> = {};
  const aliases = new Set<string>([...ctx.candidates, ...runs.map(({ model }) => model)]);
  for (const alias of aliases) {
    if (Object.hasOwn(config.models, alias)) {
      const identity = modelIdentity(config, alias);
      identities[alias] = { agent: identity.agent, modelName: identity.modelName, effort: identity.reasoning };
    }
  }
  const attribution = readAttributionRecords(dir);
  const diagnostics: string[] = [];
  if (ledger.invalid > 0) diagnostics.push(`skipped ${ledger.invalid} invalid rows in the agent run log.`);
  if (attribution.invalid > 0) diagnostics.push(`skipped ${attribution.invalid} invalid attribution records.`);
  if (ctx.role === 'auditor' || ctx.role === 'reviewer') {
    diagnostics.push('audit pool keeps the configured order (policy v1 opt-in does not switch read-only roles).');
  }
  const built = buildAttributionFacts({
    identities,
    runs,
    feedback: attribution.records,
    scope: {
      project: readProjectLabel(dir),
      role: ctx.role,
      profile: ctx.profile,
      currentTaskId: ctx.taskId,
      candidates: [...ctx.candidates],
      mode: ctx.adaptive ? 'adaptive' : 'fixed',
      nowIso: new Date().toISOString(),
    },
  });
  return compareShadowSelection({
    facts: built.facts,
    scenarioId: built.scenarioId,
    queryId: built.queryId,
    scope: { role: ctx.role, profile: ctx.profile, taskId: ctx.taskId },
    oldOrder: ctx.candidates,
    diagnostics: [...diagnostics, ...built.diagnostics],
  });
}

/** Reorder the chain to the v1 draw while keeping every original alias (duplicates included). */
function applyV1Chain(candidates: string[], order: readonly string[]): string[] {
  const remaining = [...candidates];
  const result: string[] = [];
  for (const alias of order) {
    const index = remaining.indexOf(alias);
    if (index !== -1) result.push(...remaining.splice(index, 1));
  }
  result.push(...remaining);
  return result;
}

/**
 * Run one complete "task -> candidate models -> call -> fallback" loop.
 *
 * Input problems throw RunInputError (the CLI maps them to exit 2); call
 * failures are recorded in attempts, not thrown.
 */
export function runTask(options: RunOptions): RunResult {
  // Role-view option validation happens first: a bad mode, a missing/extra
  // contract pair stops with exit 2 before any ledger, evidence, git probe or executor.
  const promptFormat = options.promptFormat ?? 'full';
  if (promptFormat !== 'full' && promptFormat !== 'role-view') {
    throw new RunInputError(
      '--prompt-format must be full or role-view.',
      'Pass --prompt-format=full or --prompt-format=role-view; no executor was started and no ledger row was written.',
      options.taskPath,
    );
  }
  if (promptFormat === 'full' && options.execContractPath !== undefined) {
    throw new RunInputError(
      'The exec contract option is only allowed with --prompt-format=role-view.',
      'Remove the exec contract option or select --prompt-format=role-view with a matching contract; no executor was started and no ledger row was written.',
      options.taskPath,
    );
  }
  if (promptFormat === 'role-view' && (options.execContractPath === undefined || options.execContractPath === '')) {
    throw new RunInputError(
      '--prompt-format=role-view requires the exec contract option with a file.',
      'Pass a contract compiled from the current task package and task book; no executor was started and no ledger row was written.',
      options.taskPath,
    );
  }
  // PF-RUN-CONTINUE-02 C1/C2: validate the explicit run-continue pair and the
  // explicit state file read-only before any budget read, admission claim,
  // ledger row, evidence directory, queue/start or process. No defaults and no
  // bootstrap from env/timeout/budget/observation.
  let runContinueOption: { state: RunContinueState; observationPath: string } | undefined;
  {
    const stateRaw = options.runContinueState;
    const observationRaw = options.runContinueObservation;
    if (stateRaw !== undefined || observationRaw !== undefined) {
      if (stateRaw === undefined || observationRaw === undefined) {
        throw new RunInputError(
          'run-continue requires both --run-continue-state and --run-continue-observation.',
          'Pass both options with non-empty values, or omit both for a legacy run; no executor was started and no ledger row was written.',
          options.taskPath,
        );
      }
      if (stateRaw.trim() === '' || observationRaw.trim() === '') {
        throw new RunInputError(
          '--run-continue-state and --run-continue-observation require non-empty values.',
          'Pass both options with non-empty values, or omit both for a legacy run; no executor was started and no ledger row was written.',
          options.taskPath,
        );
      }
      if (options.dryRun === true) {
        throw new RunInputError(
          'run-continue options cannot combine with --dry-run.',
          'Remove the run-continue options or the dry-run flag; no state was read and no executor was started.',
          options.taskPath,
        );
      }
      if (options.budgetLedger !== undefined || options.budgetApprovalRef !== undefined) {
        throw new RunInputError(
          'run-continue options cannot combine with --budget-ledger/--budget-approval-ref.',
          'Run-continue and the local budget gate are mutually exclusive in this first slice; no ledger was read or created and no executor was started.',
          options.taskPath,
        );
      }
      if (options.runEvidenceRoot !== undefined || options.runEvidenceLabel !== undefined) {
        throw new RunInputError(
          'run-continue options cannot combine with --run-evidence-root/--run-evidence-label.',
          'Run-continue and run-evidence are mutually exclusive in this first slice; no evidence directory was created and no executor was started.',
          options.taskPath,
        );
      }
      const stateAbsolute = resolveFrom(options.cwd, stateRaw);
      const state = readRunContinueStateFile(stateAbsolute, options.taskPath);
      runContinueOption = { state, observationPath: resolveFrom(options.cwd, observationRaw) };
    }
  }
  // PF-RUN-EVIDENCE-02 C1: validate the explicit evidence selector before any
  // budget read, admission claim, ledger row, evidence directory or process.
  let evidenceOption: { root: string; label: string } | undefined;
  {
    const rootRaw = options.runEvidenceRoot;
    const labelRaw = options.runEvidenceLabel;
    if (rootRaw !== undefined || labelRaw !== undefined) {
      if (rootRaw === undefined || labelRaw === undefined) {
        throw new RunInputError(
          'run evidence requires both --run-evidence-root and --run-evidence-label.',
          'Pass both options with non-empty values, or omit both for a legacy run; no executor was started and no ledger row was written.',
          options.taskPath,
        );
      }
      if (rootRaw.trim() === '' || labelRaw.trim() === '') {
        throw new RunInputError(
          '--run-evidence-root and --run-evidence-label require non-empty values.',
          'Pass both options with non-empty values, or omit both for a legacy run; no executor was started and no ledger row was written.',
          options.taskPath,
        );
      }
      if (!isValidLabel(labelRaw)) {
        throw new RunInputError(
          'invalid --run-evidence-label ' + JSON.stringify(labelRaw) + ': use one path segment matching [A-Za-z0-9][A-Za-z0-9._-]{0,127}.',
          'Use a single safe label segment; no executor was started and no ledger row was written.',
          options.taskPath,
        );
      }
      if (options.dryRun) {
        throw new RunInputError(
          '--run-evidence-root/--run-evidence-label cannot combine with --dry-run.',
          'Remove the evidence options or the dry-run flag; no evidence pack was begun and no executor was started.',
          options.taskPath,
        );
      }
      // PF-RUN-BUDGET-EVIDENCE-01 C1: the explicit budget pair may now be combined
      // with the explicit run-evidence pair on the foreground run; the budget
      // input validation below still runs before any evidence claim or reserve.
      evidenceOption = { root: rootRaw, label: labelRaw };
    }
  }
  const budgetResolution = resolveRunBudget({
    ...(options.budgetLedger !== undefined ? { ledger: options.budgetLedger } : {}),
    ...(options.budgetApprovalRef !== undefined ? { approvalRef: options.budgetApprovalRef } : {}),
    cwd: options.cwd,
  });
  if (budgetResolution.kind === 'error') {
    throw new RunInputError(budgetResolution.error.message, budgetResolution.error.hint, budgetResolution.error.path);
  }
  const budgetContext = budgetResolution.kind === 'enabled' ? budgetResolution : undefined;
  let admission: E1AdmissionSnapshot;
  if (options.snapshot !== undefined) {
    admission = options.snapshot;
  } else {
    try {
      admission = captureE1Admission({
        cwd: options.cwd,
        taskPath: options.taskPath,
        ...(options.bookPath !== undefined ? { bookPath: options.bookPath } : {}),
      });
    } catch (error) {
      if (error instanceof E1AdmissionError) {
        throw new RunInputError(error.message, error.hint, error.path);
      }
      throw error;
    }
  }
  if (!admission.decision.allowed) {
    throw new RunInputError(
      e1RefusalMessage(admission.decision),
      e1RefusalHint(admission.decision),
      options.taskPath,
    );
  }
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
  let roleView: RunResult['roleView'];
  let promptFormatUsed: RunResult['promptFormat'];
  let taskId: string;
  let role: string;
  let reviewer: string | undefined;
  let receiptPath: string;
  let estimate: TaskPackageEstimate;
  let delivery: TaskPackageDelivery;
  let deliveryContractPresent = false;
  let parsedTaskAllowed: string[] = [];
  let parsedTaskForbidden: string[] = [];
  try {
    const dispatch = buildDispatchPrompt({
      taskPath: options.taskPath,
      ...(options.roleCardPath !== undefined ? { roleCardPath: options.roleCardPath } : {}),
      ...(options.bookPath !== undefined ? { bookPath: options.bookPath } : {}),
      ...(promptFormat !== 'full' ? { promptFormat } : {}),
      ...(options.execContractPath !== undefined ? { execContractPath: options.execContractPath } : {}),
      force: false,
      cwd: options.cwd,
      executionDir: dir,
      snapshot: admission,
    });
    prompt = dispatch.prompt;
    if (dispatch.promptFormat === 'role-view' && dispatch.roleView !== undefined) {
      promptFormatUsed = 'role-view';
      roleView = {
        ...dispatch.roleView,
        ...(options.dryRun ? { preview: prompt.replace(/\s+/gu, ' ').slice(0, 180) } : {}),
      };
    }
    taskId = dispatch.taskId;
    role = dispatch.role;
    reviewer = dispatch.reviewer;
    receiptPath = dispatch.receiptPath;
    const task = dispatch.verifiedTask ?? parseTaskPackageJson(admission.taskRaw).task;
    estimate = task.estimate ?? {
      minutes: 30, extensionMinutes: 15, confidence: 'medium', basis: 'default estimate',
      source: 'default', fallback: [], calls: null, tokens: null,
    };
    delivery = task.delivery ?? { requireCommit: false, checkReturn: false, base: 'HEAD' };
    deliveryContractPresent = task.delivery !== undefined;
    parsedTaskAllowed = task.allowedPaths ?? [];
    parsedTaskForbidden = task.forbiddenPaths ?? [];
  } catch (error) {
    if (error instanceof DispatchInputError) {
      throw new RunInputError(error.message, error.hint, error.path);
    }
    if (error instanceof TaskPackageError) {
      throw new RunInputError(error.message, 'Fix the task package fields and retry.', options.taskPath);
    }
    throw error;
  }

  // PF-EFF-06 C1: one matcher, one preflight point. An unsupported declaration
  // (a middle wildcard such as `tool*.ts`) stops the command here — before the
  // delivery-base git probe, the runner-ledger probe and any executor start —
  // naming every offending declaration. `buildDispatchPrompt` rejects the same
  // declarations through the same shared API; this call pins the `run` entry
  // point independently of the dispatch path (both consume src/core/glob.ts).
  const unsupportedDeclarations = [
    ...findUnsupportedPathDeclarations(parsedTaskAllowed).map((declaration) => ({ where: 'allowed_paths', declaration })),
    ...findUnsupportedPathDeclarations(parsedTaskForbidden).map((declaration) => ({ where: 'forbidden_paths', declaration })),
  ];
  if (unsupportedDeclarations.length > 0) {
    throw new RunInputError(
      unsupportedPathDeclarationsMessage(unsupportedDeclarations),
      'Fix the task package to declare exact paths, `<dir>/**`, `<dir>/*` or a trailing `*` only; no model was started and no ledger row was written.',
      options.taskPath,
    );
  }

  /** True when the package declares either contract block; absent on both means the legacy shape. */
  const newContract = estimate.source === 'package' || deliveryContractPresent;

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

  const frozenFallback: string[] = [...estimate.fallback];
  let frozenPrimary: string | undefined;
  if (estimate.primary !== undefined) {
    const matches = Object.keys(config.models).filter((alias) => alias === estimate.primary);
    if (matches.length !== 1) {
      throw new RunInputError(
        `Task package field estimate.primary "${estimate.primary}" is unknown or ambiguous.`,
        'Set estimate.primary to exactly one configured model alias.',
      );
    }
    frozenPrimary = matches[0];
  } else if (estimate.agent !== undefined || estimate.model !== undefined || estimate.effort !== undefined) {
    const matches = Object.keys(config.models).filter((alias) => {
      const identity = modelIdentity(config, alias);
      return (
        (estimate.agent === undefined || identity.agent === estimate.agent) &&
        (estimate.model === undefined || identity.modelName === estimate.model) &&
        (estimate.effort === undefined || (estimate.effort === null ? identity.reasoning === null : identity.reasoning === estimate.effort))
      );
    });
    if (matches.length !== 1) {
      throw new RunInputError(
        'The estimate agent/model/effort assignment does not resolve uniquely.',
        'Use estimate.primary or narrow the configured triple to exactly one model.',
      );
    }
    frozenPrimary = matches[0];
  }
  if (frozenPrimary !== undefined) {
    assertReadOnlyEligible(config, frozenPrimary, role, 'Assignment');
  }
  for (const alias of estimate.fallback) {
    if (!Object.hasOwn(config.models, alias)) {
      throw new RunInputError(
        `Task package field estimate.fallback contains unknown alias "${alias}".`,
        'Use only configured model aliases in estimate.fallback.',
      );
    }
    // PF-ROUTING-02A-FIX2: a fallback alias resolves exactly like the primary, so the same
    // role gate applies; an unknown or writable fallback stops before the first process.
    assertReadOnlyEligible(config, alias, role, 'Fallback assignment');
  }
  if (frozenPrimary !== undefined) {
    candidates = [
      frozenPrimary,
      ...estimate.fallback.filter((alias) => alias !== frozenPrimary),
    ];
  }

  let baseSha: string | undefined;
  if (delivery.requireCommit || delivery.checkReturn || evidenceOption !== undefined) {
    baseSha = resolveGitSha(dir, delivery.base);
    if (baseSha === undefined) {
      throw new RunInputError(
        `Cannot resolve delivery.base "${delivery.base}" to a commit.`,
        'Use an existing git ref or commit SHA in delivery.base.',
      );
    }
  }
  // PF-RUN-EVIDENCE-02 C2: pure read-only workspace/label/task prechecks run
  // before any evidence directory, claim, ledger row or executor process.
  let evidencePrecheck: { workspace: string; baseline: string; taskPath: string; taskSha256: string } | undefined;
  if (evidenceOption !== undefined) {
    if (baseSha === undefined || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(baseSha)) {
      throw new RunInputError(
        'Run evidence requires delivery.base to resolve to a full commit OID.',
        'Use an existing git ref or commit SHA in delivery.base; no evidence claim was created.',
        options.taskPath,
      );
    }
    try {
      evidencePrecheck = precheckRunEvidenceForRunner({
        root: evidenceOption.root,
        label: evidenceOption.label,
        workspace: dir,
        taskPath: admission.taskAbsolute,
        baseline: baseSha,
        expectedTaskSha256: sha256Hex(admission.taskBytes),
      });
    } catch (error) {
      if (error instanceof RunEvidenceInputError) {
        throw new RunInputError(
          error.message,
          'Fix the run-evidence workspace/options and retry; no evidence claim, ledger row or executor process was created.',
          error.code === 'LABEL_ALREADY_CLAIMED' ? join(resolveFrom(options.cwd, evidenceOption.root), evidenceOption.label) : options.taskPath,
        );
      }
      throw error;
    }
  }

  const selection = config.profiles[profile]?.adaptive === true
    ? adaptiveSelection(dir, config, candidates, { profile, role, taskId })
    : undefined;
  if (selection !== undefined && frozenPrimary === undefined) {
    candidates = selection.candidates.map(({ model }) => model);
  }

  // PF-ROUTING-02C-JOIN · shadow/opt-in. Default (off) skips everything: zero
  // behaviour drift on the normal selection path. Shadow never reorders; v1
  // reorders only the builder/ops chain when no explicit frozen chain exists.
  const policyMode = options.policy ?? 'off';
  let shadow: ShadowComparison | undefined;
  if (policyMode !== 'off') {
    try {
      shadow = buildShadowComparison(dir, config, {
        role,
        profile,
        taskId,
        candidates,
        adaptive: config.profiles[profile]?.adaptive === true,
      });
    } catch (error) {
      if (error instanceof AgentRunsInputError) throw new RunInputError(error.message, error.hint, error.path);
      if (error instanceof ModelFeedbackError) {
        throw new RunInputError(error.message, 'Make sure the model feedback store is readable, then retry.', error.path);
      }
      throw error;
    }
    if (
      policyMode === 'v1'
      && frozenPrimary === undefined
      && (role === 'builder' || role === 'ops')
      && config.profiles[profile]?.adaptive === true
    ) {
      candidates = applyV1Chain(candidates, shadow.order);
    }
  }

  // REWORK-01 F1: estimate.primary/fallback are frozen only when declared. Without an
  // estimate these review-role candidates came from models.json role/profile defaults (or
  // the profile pool), so every final candidate must still resolve to a read-only executor.
  // Runs before runnerLedgerPaths(), attempt rows, receipts or spawn.
  assertResolvedCandidatesReadOnlyEligible(config, candidates, role);

  // PF-EFF-04: resolve the ledger location once, before any attempt runs. A git
  // project with an unusable FLOW_HOME stops here (exit 2) instead of starting an
  // executor whose rows would then be dropped; dry runs write no ledger at all.
  let ledger: RunnerLedgerPaths | undefined;
  const ledgerWarnings: string[] = [];
  const ledgerDiagnostics: NonNullable<RunResult['ledgerDiagnostics']> = [];
  if (!options.dryRun) {
    try {
      ledger = runnerLedgerPaths(dir);
    } catch (error) {
      if (error instanceof AgentRunsInputError) throw new RunInputError(error.message, error.hint, error.path);
      throw error;
    }
  }
  const recordLedgerWriteFailure = (
    stage: 'queue' | 'start' | 'end' | 'quota',
    attempt: number,
    path: string,
    message: string,
  ): void => {
    ledgerDiagnostics.push({ code: 'ledger-write-failed', stage, attempt, path, message });
    const label = stage === 'queue' ? 'queue row' : stage === 'start' ? 'start row' : stage === 'end' ? 'end row' : 'quota row';
    ledgerWarnings.push(
      `attempt ${attempt}: could not record the ${stage} (${label}) in ${path}: ${message}; the attempt is only in the run output.`,
    );
  };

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

  // PF-RUN-EVIDENCE-02 C4: the pack binds the same realpath --dir, the resolved
  // baseSha, the explicit label, the admitted task bytes hash and sessionId=runId.
  let evidenceContext: {
    label: string; pack: string; baseline: string; invocationId: string; sessionId: string; taskSha256: string;
  } | undefined;
  let evidenceSummary: RunEvidenceRunSummary | undefined;
  let evidenceSealAttempted = false;
  let evidenceObservation: RunnerCaptureObservation | undefined;
  const noObservation = (localError: string): RunnerCaptureObservation => ({
    requestArgv: [],
    requestStdin: '',
    stdout: Buffer.alloc(0),
    stderr: Buffer.alloc(0),
    exitCode: null,
    durationMs: 0,
    timedOut: false,
    signal: null,
    spawnError: null,
    localError,
  });
  const sealEvidenceOnce = (observation: RunnerCaptureObservation): void => {
    if (evidenceContext === undefined || evidenceSealAttempted) return;
    evidenceSealAttempted = true;
    const context = evidenceContext;
    let captureDir: string | undefined;
    try {
      captureDir = mkdtempSync(join(tmpdir(), 'flow-run-evidence-capture-'));
      writeRunnerCaptureFiles(captureDir, observation);
      const sealed = sealRunEvidence({ pack: context.pack, capture: captureDir });
      evidenceSummary = {
        ok: sealed.verification.status === 'verified' && sealed.classification === 'success',
        label: context.label,
        pack: context.pack,
        baseline: context.baseline,
        invocationId: context.invocationId,
        sessionId: context.sessionId,
        classification: sealed.classification,
        verification: {
          status: sealed.verification.status,
          manifestSha256: sealed.verification.manifestSha256,
          errors: [...sealed.verification.errors],
        },
        manifestSha256: sealed.manifestSha256,
        reasons: [...sealed.reasons],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const code = error instanceof RunEvidenceInputError ? error.code : 'SEAL_FAILED';
      evidenceSummary = {
        ok: false,
        label: context.label,
        pack: context.pack,
        baseline: context.baseline,
        invocationId: context.invocationId,
        sessionId: context.sessionId,
        classification: 'unknown',
        verification: { status: 'failed', manifestSha256: null, errors: [message] },
        manifestSha256: null,
        reasons: [`seal-failed:${code}:${message}`],
        error: { code, message },
      };
    } finally {
      if (captureDir !== undefined) {
        try {
          rmSync(captureDir, { recursive: true, force: true });
        } catch {
          // capture cleanup is best-effort; the sealed pack never depends on it
        }
      }
    }
  };

  // PF-RUN-BUDGET-EVIDENCE-01 C2: begin is called once per attempt. Without an
  // enabled budget (B2-only) it remains before the loop as before; with an
  // enabled budget (combined mode) it runs inside the attempt only after that
  // attempt's reserve succeeded and before its queue/start rows and spawn.
  const beginEvidenceForAttempt = (): void => {
    if (evidenceOption === undefined || evidencePrecheck === undefined || baseSha === undefined) return;
    const admittedTaskSha256 = sha256Hex(admission.taskBytes);
    try {
      const begun = beginRunEvidence({
        root: evidenceOption.root,
        label: evidenceOption.label,
        workspace: evidencePrecheck.workspace,
        taskPath: admission.taskAbsolute,
        baseline: evidencePrecheck.baseline,
        session: runId,
        expectedTaskSha256: admittedTaskSha256,
      });
      if (begun.taskSha256 !== admittedTaskSha256) {
        throw new RunEvidenceInputError('TASK_MISMATCH', 'claim.taskSha256 does not match the admitted task bytes');
      }
      evidenceContext = {
        label: begun.label,
        pack: dirname(begun.claimPath),
        baseline: begun.baseline,
        invocationId: begun.invocationId,
        sessionId: begun.sessionId,
        taskSha256: begun.taskSha256,
      };
    } catch (error) {
      if (error instanceof RunEvidenceInputError) {
        throw new RunInputError(
          error.message,
          'Run evidence begin was rejected; no attempt ledger row was written and no executor was started.',
          error.code === 'LABEL_ALREADY_CLAIMED' ? join(resolveFrom(options.cwd, evidenceOption.root), evidenceOption.label) : options.taskPath,
        );
      }
      throw error;
    }
  };

  if (evidenceOption !== undefined && budgetContext === undefined) {
    beginEvidenceForAttempt();
  }

  // First evidence slice observes exactly one invocation: attempt 1 only, no fallback.
  const limit = evidenceOption !== undefined ? 1 : Math.min(config.retry.maxAttempts, candidates.length);
  const attempts: RunAttempt[] = [];
  let successModel: string | undefined;
  let authBlocked = false;
  let delivered = false;
  let runOk = false;
  let deliveryFailure: DeliveryFailure | undefined;
  let terminalCheckReturn: RunResult['checkReturn'];
  const budgetSummary: RunBudgetSummary | undefined = budgetContext === undefined
    ? undefined
    : {
        authority: RUN_BUDGET_AUTHORITY,
        approvalRef: budgetContext.approvalRef,
        unit: budgetContext.state.unit,
        ledger: budgetContext.ledger,
        attempts: [],
      };
  let budgetStop = false;
  let unsettledBudgetAttempt: RunBudgetAttemptSummary | undefined;

  try {
  for (let index = 0; index < limit; index += 1) {
    const modelId = candidates[index] as string;
    // Delivery verdicts belong to one attempt (ledger rows too): a sealed crash must not
    // leak delivered into the next candidate's row, and success must not inherit an old failure.
    delivered = false;
    runOk = false;
    deliveryFailure = undefined;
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
    const receiptAbsolute = resolve(dir, receiptPath);
    let beforeReceiptText: string | undefined;
    if (!options.dryRun) {
      try {
        beforeReceiptText = readFileSync(receiptAbsolute, 'utf8');
      } catch {
        beforeReceiptText = undefined;
      }
    }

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

    const attemptNumber = index + 1;
    const projectLabel = readProjectLabel(dir);
    const cwdId = workingDirectoryId(dir);
    const session = runnerSessionSource(process.env);
    const activeLedger = ledger;
    const lifecycleIdentity = {
      schemaVersion: 1 as const,
      project: projectLabel,
      projectKey: activeLedger?.projectKey ?? '',
      cwd: dir,
      cwdId,
      sessionSource: session.sessionSource,
      sessionRef: session.sessionRef,
      runId,
      taskId,
      role,
      ...(reviewer !== undefined ? { reviewer } : {}),
      profile,
      model: modelId,
      modelName: identity.modelName,
      agent: identity.agent,
      ...(identity.reasoning !== null ? { effort: identity.reasoning } : {}),
      executor,
      attempt: attemptNumber,
      receiptPath,
    };

    // PF-RUN-BUDGET-01 C2: reserve before the runner's queue/start rows and any
    // executor spawn. A rejection stops the run without writing this attempt
    // to the dispatch/quota ledgers or trying later candidates.
    if (budgetContext !== undefined && budgetSummary !== undefined) {
      const requestId = runBudgetRequestId(runId, attemptNumber);
      const reservation = reserveRunBudgetAttempt(budgetContext.ledger, requestId, attemptNumber);
      budgetSummary.attempts.push(reservation.record);
      if (!reservation.ok) {
        if (reservation.error !== undefined) budgetSummary.error = reservation.error;
        budgetStop = true;
        break;
      }
      unsettledBudgetAttempt = reservation.record;
    }

    // PF-RUN-BUDGET-EVIDENCE-01 C2: in combined mode begin runs only after this
    // attempt's reserve succeeded and before its queue/start rows and spawn. A
    // begin failure throws inside the try; the outer catch settles the pending
    // reservation worst-case before rethrowing (no queue/start row, no spawn).
    if (evidenceOption !== undefined && budgetContext !== undefined) {
      beginEvidenceForAttempt();
    }

    // PF-RUN-FACTS-01: persist the queue and observed start before spawning so an
    // interrupted attempt leaves a real start row behind instead of disappearing.
    const queuedAtMs = Date.now();
    const queuedAt = new Date(queuedAtMs).toISOString();
    if (activeLedger !== undefined) {
      const queueRow: OpenAttemptEntry = {
        ...lifecycleIdentity,
        phase: 'queued',
        at: queuedAt,
        queuedAt,
      };
      const queuedWrite = writeAttemptLifecycleRow(activeLedger.agentRuns, queueRow, 'run:attempt-queue');
      if (!queuedWrite.ok) {
        recordLedgerWriteFailure('queue', attemptNumber, activeLedger.agentRuns, queuedWrite.error ?? 'unknown error');
      }
    }
    const startedAt = Date.now();
    const startedAtIso = new Date(startedAt).toISOString();
    if (activeLedger !== undefined) {
      const startedRow: OpenAttemptEntry = {
        ...lifecycleIdentity,
        phase: 'started',
        at: startedAtIso,
        queuedAt,
        startedAt: startedAtIso,
      };
      const startedWrite = writeAttemptLifecycleRow(activeLedger.agentRuns, startedRow, 'run:attempt-start');
      if (!startedWrite.ok) {
        recordLedgerWriteFailure('start', attemptNumber, activeLedger.agentRuns, startedWrite.error ?? 'unknown error');
      }
    }
    // PF-RUN-EVIDENCE-02 C4: keep raw spawn bytes (no UTF-8 decode/re-encode)
    // for the evidence capture; the text view is decoded only for legacy
    // classification/usage and never written back into an evidence role.
    let spawnThrew: unknown;
    let spawnResult: {
      status: number | null;
      signal: NodeJS.Signals | null;
      stdout: Buffer | string | null;
      stderr: Buffer | string | null;
      error?: Error;
    };
    try {
      spawnResult = spawnSync(rendered.argv[0] as string, rendered.argv.slice(1), {
        cwd: dir,
        input: rendered.stdin,
        timeout: rendered.timeoutMs,
        maxBuffer: 64 * 1024 * 1024,
        env: process.env,
      });
    } catch (error) {
      // Legacy runs keep their existing exception path; evidence runs turn a
      // local synchronous spawn exception into an observed failed attempt so
      // the single seal still runs with honest unknown/null observations.
      if (evidenceOption === undefined) throw error;
      spawnThrew = error;
      spawnResult = {
        status: null,
        signal: null,
        stdout: Buffer.alloc(0),
        stderr: Buffer.alloc(0),
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
    const endedAtMs = Date.now();
    const endedAt = new Date(endedAtMs).toISOString();
    const durationMs = Math.max(0, endedAtMs - startedAt);
    const stdoutBytes: Uint8Array = Buffer.isBuffer(spawnResult.stdout)
      ? spawnResult.stdout
      : Buffer.from(spawnResult.stdout ?? '', 'utf8');
    const stderrBytes: Uint8Array = Buffer.isBuffer(spawnResult.stderr)
      ? spawnResult.stderr
      : Buffer.from(spawnResult.stderr ?? '', 'utf8');
    const stdoutText = Buffer.from(stdoutBytes).toString('utf8');
    const stderrText = Buffer.from(stderrBytes).toString('utf8');
    const exitCode = spawnResult.status ?? 1;
    const combined = `${stdoutText}\n${stderrText}${
      spawnResult.error === undefined ? '' : `\n${spawnResult.error.message}`
    }`;

    // A local timeout is not a provider quota failure. MiMo's JSON event stream
    // can contain source line numbers such as `429:`, which previously made a
    // timed-out run look like an exhausted quota and skipped the real diagnosis.
    // PF-RUN-TIMEOUT-01: both timeout signals are evaluated before the exit-code
    // fork and are independent of exitCode and result.signal — an executor may
    // catch SIGTERM and exit 0, and that attempt is still a timeout. The
    // near-limit SIGTERM tolerance is kept.
    const spawnError = spawnResult.error as (Error & { code?: string }) | undefined;
    const timedOut =
      spawnError?.code === 'ETIMEDOUT' ||
      durationMs >= rendered.timeoutMs ||
      (spawnResult.signal === 'SIGTERM' && durationMs >= rendered.timeoutMs - 1000);
    let failure: RunAttempt['failure'] = exitCode === 0 ? 'none' : 'other';
    let signal = '';
    if (timedOut) {
      // A timeout outranks both the exit code and the output-text classification:
      // the real exitCode and durationMs stay on the attempt, delivery evaluation
      // for this attempt is skipped entirely (see the delivery forks below), and
      // the run stops without an automatic fallback.
      failure = 'other';
      signal = `executor timed out after ${rendered.timeoutMs}ms`;
    } else if (exitCode !== 0) {
      failure = classifyFailure(combined, config.retry);
      signal = firstMatchingLine(combined, config.retry, failure);
    }
    if (spawnThrew !== undefined) {
      failure = 'other';
      signal = spawnThrew instanceof Error ? spawnThrew.message : String(spawnThrew);
    }
    if (evidenceOption !== undefined) {
      // Real observed facts only: exitCode is spawn's status (null when unknown),
      // never the normalized exitCode above. completion/outputComplete/usage/temp/
      // toolPermissions and non-observed roles stay explicitly null/missing.
      evidenceObservation = {
        requestArgv: [...rendered.argv],
        requestStdin: rendered.stdin,
        stdout: stdoutBytes,
        stderr: stderrBytes,
        exitCode: spawnResult.status,
        durationMs,
        timedOut,
        signal: spawnResult.signal ?? null,
        spawnError: spawnThrew === undefined && spawnError !== undefined
          ? `${spawnError.name}${spawnError.code !== undefined ? `(${spawnError.code})` : ''}: ${spawnError.message}`
          : null,
        localError: spawnThrew !== undefined
          ? (spawnThrew instanceof Error ? spawnThrew.message : String(spawnThrew))
          : null,
      };
    }
    if (exitCode === 0 && failure === 'none') {
      let receiptText: string;
      if (rendered.receiptVia === 'stdout') {
        receiptText = capturedReceiptText(stdoutText);
        try {
          mkdirSync(dirname(receiptAbsolute), { recursive: true });
          const tempPath = `${receiptAbsolute}.${process.pid}.${randomUUID()}.tmp`;
          writeFileSync(tempPath, receiptText, 'utf8');
          renameSync(tempPath, receiptAbsolute);
        } catch (error) {
          failure = 'other';
          signal = `could not write receipt: ${error instanceof Error ? error.message : String(error)}`;
          deliveryFailure = 'missing_receipt';
        }
      } else {
        try {
          receiptText = readFileSync(receiptAbsolute, 'utf8');
        } catch {
          receiptText = '';
        }
      }
      if (failure === 'none') {
        const judgedReceiptText = attemptReceiptText(receiptText, newContract);
        const receiptCheck = validateAttemptReceipt({
          repo: dir,
          receiptAbsolute,
          taskId,
          beforeText: beforeReceiptText,
          text: judgedReceiptText,
          afterLaunchText: judgedReceiptText,
          newContract,
        });
        if (!receiptCheck.ok) {
          // PF-ROUTING-02A-FIX2: every package obeys the A3 verdict. Exit 0 without a valid,
          // attempt-owned receipt is a delivery failure (missing_receipt / invalid_receipt),
          // including legacy packages that declare neither estimate nor delivery.
          failure = 'other';
          signal = receiptCheck.message;
          deliveryFailure = receiptCheck.failure;
        } else if (delivery.requireCommit) {
          if (baseSha === undefined) {
            deliveryFailure = 'missing_commit';
            failure = 'other';
            signal = 'Delivery base could not be resolved.';
          } else {
            let committedText = receiptText;
            try {
              committedText = readFileSync(receiptAbsolute, 'utf8');
            } catch {
              committedText = '';
            }
            const commitCheck = verifyDeliveryCommit({
              repo: dir,
              baseSha,
              receiptPath,
              receiptAbsolute,
              receiptText: committedText,
              allowedPaths: parsedTaskAllowed,
              forbiddenPaths: parsedTaskForbidden,
            });
            if (!commitCheck.ok) {
              failure = 'other';
              signal = commitCheck.message;
              deliveryFailure = commitCheck.failure;
            }
          }
        }
        if (failure === 'none' && newContract) {
          try {
            let receiptTextForEscalation = '';
            try { receiptTextForEscalation = readFileSync(receiptAbsolute, 'utf8'); } catch {}
            const escalation = validateEscalationTemplate(receiptTextForEscalation);
            if (!escalation.ok) {
              failure = 'other';
              signal = escalation.message;
              deliveryFailure = 'invalid_receipt';
            }
          } catch {
            failure = 'other';
            signal = 'Could not validate the receipt escalation template.';
            deliveryFailure = 'invalid_receipt';
          }
        }
        if (failure === 'none') delivered = true;
        if (failure === 'none' && delivery.checkReturn) {
          if (baseSha === undefined) {
            failure = 'other';
            deliveryFailure = 'infrastructure_failed';
            signal = 'Could not resolve the check-return base.';
          } else {
            const taskAbsolute = isAbsolute(options.taskPath) ? options.taskPath : resolve(dir, options.taskPath);
            const command = [
              process.execPath,
              'src/cli.ts',
              'check-return',
              `--task=${taskAbsolute}`,
              `--receipt=${receiptAbsolute}`,
              `--repo=${dir}`,
              `--base=${baseSha}`,
              '--json',
            ];
            const reportReference = `${receiptPath}#check-return`;
            try {
              const checked = checkReturn({
                taskPath: taskAbsolute,
                receiptPath: receiptAbsolute,
                repo: dir,
                base: baseSha,
              });
              terminalCheckReturn = {
                command,
                exitCode: checked.data.ok ? 0 : 1,
                errors: checked.data.summary.errors,
                warnings: checked.warnings,
                reportReference,
              };
              if (!checked.data.ok) {
                failure = 'other';
                deliveryFailure = 'verification_failed';
                signal = 'check-return reported content errors.';
              }
            } catch (error) {
              failure = 'other';
              deliveryFailure = 'infrastructure_failed';
              signal = error instanceof Error ? error.message : 'check-return is unavailable.';
              terminalCheckReturn = {
                command,
                exitCode: 2,
                errors: 0,
                warnings: [signal],
                reportReference,
              };
            }
          }
        }
        if (failure === 'none') {
          delivered = true;
          runOk = true;
          successModel = modelId;
        }
      }
    } else if (!timedOut && newContract) {
      // Delivery contract row 5: the process exited nonzero, so ok stays false, but artifacts this
      // attempt already produced (file channel) are sealed and delivered is recorded per fact.
      // The classified process failure/signal and fallback behaviour are left untouched.
      // PF-RUN-TIMEOUT-01: a timed-out attempt never seals — partial work under a timeout is
      // re-dispatched by a human decision (plan 57 §2.3), never booked as delivered per fact.
      let sealedText = '';
      try {
        sealedText = readFileSync(receiptAbsolute, 'utf8');
      } catch {
        sealedText = '';
      }
      const sealed = validateAttemptReceipt({
        repo: dir,
        receiptAbsolute,
        taskId,
        beforeText: beforeReceiptText,
        text: sealedText,
        afterLaunchText: sealedText,
        newContract: true,
      });
      if (sealed.ok && validateEscalationTemplate(sealedText).ok) {
        let commitSealed = true;
        if (delivery.requireCommit) {
          commitSealed = baseSha !== undefined && verifyDeliveryCommit({
            repo: dir,
            baseSha,
            receiptPath,
            receiptAbsolute,
            receiptText: sealedText,
            allowedPaths: parsedTaskAllowed,
            forbiddenPaths: parsedTaskForbidden,
          }).ok;
        }
        if (commitSealed) delivered = true;
      }
    }
    if (failure === 'none' && delivered) runOk = true;
    const outcome = { exitCode, failure, signal, durationMs };
    const usage = captureRunUsage({
      alias: modelId,
      requestedModel: config.executors[executor]?.command.some((arg) => arg.includes('{model}'))
        ? identity.modelName : null,
      adapter: identity.agent,
      argv: rendered.argv, stdout: stdoutText,
    });
    attempts.push({ index: attemptNumber, model: modelId, executor, ...outcome, usage });
    // PF-RUN-BUDGET-EVIDENCE-01 C3: settle the reservation created for this attempt
    // before any next attempt/reserve AND before the evidence seal. Only a normally
    // terminated process may report complete=true; usage is passed only for a strict
    // tokens ledger with a known non-negative safe-integer total (otherwise the gate
    // charges the cap).
    if (budgetContext !== undefined && unsettledBudgetAttempt !== undefined) {
      const pending = unsettledBudgetAttempt;
      unsettledBudgetAttempt = undefined;
      const processCompleted = spawnResult.status !== null && !timedOut && spawnError === undefined;
      const settled = settleRunBudgetAttempt({
        ledger: budgetContext.ledger,
        requestId: pending.requestId,
        attempt: attemptNumber,
        unit: budgetContext.state.unit,
        usage,
        completed: processCompleted,
        reserved: pending.reserved,
      });
      Object.assign(pending, settled);
      if (settled.error !== undefined) {
        if (budgetSummary !== undefined) budgetSummary.error = settled.error;
        budgetStop = true;
        runOk = false;
      }
      if (settled.exceeded) {
        budgetStop = true;
        runOk = false;
      }
    }

    // PF-RUN-EVIDENCE-02 C4 + PF-RUN-BUDGET-EVIDENCE-01 C3: seal exactly once after
    // settle, over real observations, even when settle errored or exceeded. Unknown/
    // failure or a failed seal makes RunResult.ok false before the end ledger row is
    // written; a seal failure is never retried.
    if (evidenceOption !== undefined && evidenceContext !== undefined && evidenceObservation !== undefined) {
      sealEvidenceOnce(evidenceObservation);
      if (
        evidenceSummary === undefined ||
        evidenceSummary.verification.status !== 'verified' ||
        evidenceSummary.classification !== 'success'
      ) {
        runOk = false;
      }
    }

    const lifecycleFields = {
      project: projectLabel,
      projectKey: activeLedger?.projectKey ?? '',
      cwd: dir,
      cwdId,
      sessionSource: session.sessionSource,
      sessionRef: session.sessionRef,
      queuedAt,
      startedAt: startedAtIso,
      endedAt,
    };
    const entry: QuotaLogEntry = {
      ...baseEntry,
      at: endedAt,
      model: modelId,
      executor,
      ...outcome,
      ...lifecycleFields,
    };
    if (activeLedger !== undefined) {
      const quotaWrite = appendQuotaLedger(activeLedger, entry);
      if (!quotaWrite.ok) {
        recordLedgerWriteFailure('quota', attemptNumber, activeLedger.quota, quotaWrite.error ?? 'unknown error');
      }
      const finalEntry: AgentRunEntry = {
        ...baseEntry,
        ...lifecycleFields,
        phase: 'ended',
        at: endedAt,
        usage,
        model: modelId,
        executor,
        ...outcome,
        attempt: attemptNumber,
        delivered,
        ok: runOk,
        ...(deliveryFailure !== undefined ? { deliveryFailure } : {}),
        agent: identity.agent,
        modelName: identity.modelName,
        ...(identity.reasoning !== null ? { effort: identity.reasoning } : {}),
      };
      const endWrite = writeAttemptLifecycleRow(activeLedger.agentRuns, finalEntry, 'run:agent-log');
      if (!endWrite.ok) {
        selection?.warnings.push(`could not record attempt ${attemptNumber} in the agent run log.`);
        recordLedgerWriteFailure('end', attemptNumber, activeLedger.agentRuns, endWrite.error ?? 'unknown error');
      }
    }

    if (budgetStop) break;
    if (failure === 'none' && delivered) {
      break;
    }
    if (failure === 'auth') {
      authBlocked = true;
      break;
    }
    if (failure !== 'quota') break;
  }
  // Never leave an evidence claim unsealed: a loop that ended without an
  // observed attempt (or any early exit) still takes the one seal attempt.
  if (evidenceOption !== undefined && evidenceContext !== undefined && !evidenceSealAttempted) {
    sealEvidenceOnce(evidenceObservation ?? noObservation('attempt loop ended without a process observation'));
    if (
      evidenceSummary === undefined ||
      evidenceSummary.verification.status !== 'verified' ||
      evidenceSummary.classification !== 'success'
    ) {
      runOk = false;
    }
  }
  } catch (error) {
    // PF-RUN-BUDGET-EVIDENCE-01 C4: a local failure after a successful reserve
    // must settle as the worst-case incomplete attempt BEFORE any seal or the
    // error reaches the caller; never leave active and never charge twice.
    if (budgetContext !== undefined && unsettledBudgetAttempt !== undefined) {
      const pending = unsettledBudgetAttempt;
      unsettledBudgetAttempt = undefined;
      const settled = settleRunBudgetAttempt({
        ledger: budgetContext.ledger,
        requestId: pending.requestId,
        attempt: pending.attempt,
        unit: budgetContext.state.unit,
        completed: false,
        reserved: pending.reserved,
      });
      Object.assign(pending, settled);
      if (settled.error !== undefined && budgetSummary !== undefined) budgetSummary.error = settled.error;
    }
    // A local exception after begin still takes the single seal attempt over
    // whatever observation exists; nothing is retried, overwritten or hidden.
    if (evidenceOption !== undefined && evidenceContext !== undefined && !evidenceSealAttempted) {
      sealEvidenceOnce(evidenceObservation ?? noObservation('local exception before any process observation was recorded'));
      runOk = false;
    }
    throw error;
  }

  const evidenceGateOk = evidenceOption === undefined
    ? true
    : evidenceSummary !== undefined &&
      evidenceSummary.verification.status === 'verified' &&
      evidenceSummary.classification === 'success';
  // PF-RUN-CONTINUE-02 C2/C3: only after the normal attempt/fallback loop and
  // before constructing RunResult, read the explicit observation sidecar once
  // and hand the raw value to the accepted pure decide. Advisory only: the
  // decision never participates in ok, delivery, attempts, ledgers or exit.
  let runContinueSummary: RunContinueSummary | undefined;
  if (runContinueOption !== undefined) {
    const observationRaw = readRunContinueObservationRaw(runContinueOption.observationPath);
    runContinueSummary = summarizeRunContinueDecision(decideRunContinue(runContinueOption.state, observationRaw));
  }
  return {
    ok: options.dryRun
      ? successModel !== undefined
      : runOk && evidenceGateOk,
    delivered,
    ...(deliveryFailure !== undefined ? { deliveryFailure } : {}),
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    receiptPath,
    ...(successModel !== undefined ? { model: successModel } : {}),
    ...(selection !== undefined ? { selection } : {}),
    attempts,
    ...(!options.dryRun ? {
      usageSummary: summarizeRunUsage(attempts.map((attempt) => ({
        taskId, runId, attempt: attempt.index, durationMs: attempt.durationMs,
        ...(attempt.usage !== undefined ? { usage: attempt.usage } : {}),
      }))),
    } : {}),
    exhausted: !authBlocked && successModel === undefined,
    authBlocked,
    estimate,
    delivery,
    ...(baseSha !== undefined ? { baseSha } : {}),
    ...(frozenPrimary !== undefined ? { frozenPrimary } : {}),
    frozenFallback,
    ...(policyMode !== 'off' && shadow !== undefined ? { policy: policyMode as 'shadow' | 'v1', shadow } : {}),
    ...(terminalCheckReturn !== undefined ? { checkReturn: terminalCheckReturn } : {}),
    ...(ledger !== undefined
      ? {
          ledgerPaths: {
            agentRuns: ledger.agentRuns,
            quota: ledger.quota,
            root: ledger.root,
            inWorktree: ledger.inWorktree,
            projectKey: ledger.projectKey,
          },
        }
      : {}),
    ...(ledgerWarnings.length > 0 ? { ledgerWarnings } : {}),
    ...(ledgerDiagnostics.length > 0 ? { ledgerDiagnostics } : {}),
    ...(budgetSummary !== undefined ? { budget: budgetSummary } : {}),
    ...(evidenceSummary !== undefined ? { runEvidence: evidenceSummary } : {}),
    ...(runContinueSummary !== undefined ? { runContinue: runContinueSummary } : {}),
    ...(promptFormatUsed !== undefined ? { promptFormat: promptFormatUsed } : {}),
    ...(roleView !== undefined ? { roleView } : {}),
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
  if (result.promptFormat === 'role-view' && result.roleView !== undefined) {
    lines.push(
      `Prompt format: role-view (contract=${result.roleView.contractSha256}, view=${result.roleView.viewSha256}, bytes=${result.roleView.viewByteLength})`,
    );
    if (dryRun && result.roleView.preview !== undefined) {
      lines.push(`Role view preview (dry-run, first 180 chars): ${result.roleView.preview}`);
    }
  }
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
    const quotaPath = result.ledgerPaths?.quota ?? join(dir, QUOTA_LOG_RELATIVE);
    lines.push(`All candidate models failed: see ${quotaPath}; add candidates or wait for quota to recover.`);
  } else if (!dryRun) {
    lines.push(`Receipt expected at ${result.receiptPath}; run flow check-return --receipt to self-check.`);
  }
  if (result.shadow !== undefined) {
    const tag = result.policy === 'v1' ? 'opt-in' : 'shadow';
    lines.push(
      `Policy v1 (${tag}): primary=${result.shadow.primary} old=${result.shadow.oldPrimary || 'n/a'}` +
        ` drift=${String(result.shadow.drift)} order=${result.shadow.order.join(',')}`,
    );
    for (const candidate of result.shadow.candidates) {
      lines.push(`  ${candidate.alias} score=${candidate.score} probability=${candidate.displayPercent}`);
    }
    for (const diagnostic of result.shadow.diagnostics) lines.push(`  note: ${diagnostic}`);
  }
  if (result.budget !== undefined) {
    lines.push(
      `Budget (local-only, not provider billing): authority=${result.budget.authority}` +
        ` approvalRef=${result.budget.approvalRef} unit=${result.budget.unit}`,
    );
    for (const entry of result.budget.attempts) {
      const outcome = entry.error !== undefined
        ? `error=${entry.error.code}: ${entry.error.message}`
        : `charged=${String(entry.charged)} reason=${String(entry.reason)} exceeded=${String(entry.exceeded)}`;
      lines.push(`  budget attempt ${entry.attempt}: requestId=${entry.requestId} ${outcome}`);
    }
    if (result.budget.error !== undefined && !result.budget.attempts.some((entry) => entry.error !== undefined)) {
      lines.push(`  budget error [${result.budget.error.code}]: ${result.budget.error.message}`);
    }
  }
  if (result.runEvidence !== undefined) {
    const evidence = result.runEvidence;
    lines.push(
      `Run evidence: ok=${String(evidence.ok)} classification=${evidence.classification}` +
        ` verification=${evidence.verification.status} label=${evidence.label}`,
    );
    lines.push(
      `  pack=${evidence.pack} baseline=${evidence.baseline} invocationId=${evidence.invocationId}` +
        ` sessionId=${evidence.sessionId} manifestSha256=${evidence.manifestSha256 ?? 'null'}`,
    );
    if (evidence.reasons.length > 0) lines.push(`  reasons: ${evidence.reasons.join('; ')}`);
    for (const error of evidence.verification.errors) lines.push(`  verification error: ${error}`);
    if (evidence.error !== undefined) lines.push(`  error [${evidence.error.code}]: ${evidence.error.message}`);
  }
  if (result.runContinue !== undefined) {
    const runContinue = result.runContinue;
    lines.push(
      `Run continue (advisory, not executed): classification=${runContinue.classification} action=${runContinue.action}` +
        ` reason=${runContinue.reason} sameSession=${String(runContinue.sameSession)} sessionId=${runContinue.sessionId ?? 'null'}`,
    );
    lines.push(
      `  sampleId=${runContinue.sampleId ?? 'null'} attemptId=${runContinue.attemptId ?? 'null'}` +
        ` continuationCount=${runContinue.continuationCount === null ? 'null' : String(runContinue.continuationCount)}`,
    );
  }
  // PF-EFF-04: a ledger row that could not be written must be visible, not swallowed.
  for (const warning of result.ledgerWarnings ?? []) lines.push(`warning: ${warning}`);
  return `${lines.join('\n')}\n`;
}

export function serializeRunResult(result: RunResult): string {
  return JSON.stringify({ schemaVersion: 1, ...result });
}
