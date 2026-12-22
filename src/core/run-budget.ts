/**
 * Pure helpers for wiring the foreground run budget gate into `flow run`.
 *
 * This module never touches the ledger; it only derives the frozen request id,
 * maps a captured run usage to the gate's token argument and names the summary
 * shape exposed on RunResult. Budget amounts are local-only conservative
 * bookkeeping, never provider billing or an enforced provider cap.
 */
import type { SettleReason } from './budget-gate.ts';
import type { RunUsage } from './run-usage.ts';

export const RUN_BUDGET_AUTHORITY = 'local-only' as const;

export interface RunBudgetErrorSummary {
  code: string;
  message: string;
}

/** Frozen explicit budget binding persisted with a managed plan (absolute ledger path). */
export interface ManagedRunBudgetBinding {
  ledger: string;
  approvalRef: string;
  unit: string;
}

export interface RunBudgetAttemptSummary {
  attempt: number;
  requestId: string;
  reserved: number | null;
  charged: number | null;
  reason: SettleReason | null;
  exceeded: boolean;
  error?: RunBudgetErrorSummary;
}

export interface RunBudgetSummary {
  authority: typeof RUN_BUDGET_AUTHORITY;
  approvalRef: string;
  unit: string;
  ledger: string;
  attempts: RunBudgetAttemptSummary[];
  error?: RunBudgetErrorSummary;
}

/** Frozen literal format: one id per run x attempt, safe for the gate's request-id validator. */
export function runBudgetRequestId(runId: string, attempt: number): string {
  return `pf-budget:${runId}:attempt:${attempt}`;
}

/**
 * Only a strict `tokens` ledger and a known non-negative safe integer total may
 * settle with reported usage. Everything else omits usage so the gate charges
 * the per-request worst case; durations and partial fields are never inferred.
 */
export function runBudgetUsageArg(unit: string, usage: RunUsage | undefined): string | undefined {
  if (unit !== 'tokens' || usage === undefined) return undefined;
  const total = usage.tokens.total;
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) return undefined;
  return String(total);
}
