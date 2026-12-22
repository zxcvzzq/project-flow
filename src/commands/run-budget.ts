/**
 * Foreground `flow run` budget wiring: explicit-ledger validation, reserve and
 * settle calls into the accepted local budget gate. No defaults, no init, no
 * reset/recharge, no lock bypass: every state read here is a read-only replay
 * and every mutation is delegated to the gate's own locked commands.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  isNonEmptyRef,
  replayLedger,
  runBudgetReserve,
  runBudgetSettle,
} from '../core/budget-gate.ts';
import type { BudgetState, CommandOutcome, LedgerEvent } from '../core/budget-gate.ts';
import type { RunUsage } from '../core/run-usage.ts';
import { RUN_BUDGET_AUTHORITY, runBudgetRequestId, runBudgetUsageArg } from '../core/run-budget.ts';
import type {
  ManagedRunBudgetBinding,
  RunBudgetAttemptSummary,
  RunBudgetErrorSummary,
  RunBudgetSummary,
} from '../core/run-budget.ts';

export interface RunBudgetInputProblem {
  code: string;
  message: string;
  hint: string;
  path?: string;
}

export type RunBudgetResolution =
  | { kind: 'disabled' }
  | { kind: 'error'; error: RunBudgetInputProblem }
  | { kind: 'enabled'; ledger: string; approvalRef: string; state: BudgetState };

function rejected(code: string, message: string, hint: string, path?: string): RunBudgetResolution {
  return {
    kind: 'error',
    error: {
      code,
      message: `[${code}] ${message}`,
      hint,
      ...(path !== undefined ? { path } : {}),
    },
  };
}

export function resolveRunBudget(input: { ledger?: string; approvalRef?: string; cwd: string }): RunBudgetResolution {
  const { ledger, approvalRef } = input;
  if (ledger === undefined && approvalRef === undefined) return { kind: 'disabled' };
  if (ledger === undefined || approvalRef === undefined) {
    return rejected(
      'BUDGET_OPTIONS_INCOMPLETE',
      '--budget-ledger=<file> and --budget-approval-ref=<ref> must be given together.',
      'Pass both explicit budget options, or omit both to keep the legacy run behavior.',
    );
  }
  if (ledger.trim() === '') {
    return rejected(
      'BUDGET_LEDGER_EMPTY',
      '--budget-ledger requires a non-empty file path.',
      'Pass the path of a ledger already initialized by the accepted budget gate.',
    );
  }
  if (!isNonEmptyRef(approvalRef)) {
    return rejected(
      'BUDGET_APPROVAL_REF_INVALID',
      '--budget-approval-ref must be a non-empty single-line value without surrounding whitespace.',
      'Pass the exact approvalRef recorded in the ledger; there is no default approval.',
    );
  }
  const ledgerPath = resolve(input.cwd, ledger);
  let content: string;
  try {
    content = readFileSync(ledgerPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'LEDGER_NOT_FOUND' : 'LEDGER_READ_FAILED';
    const detail = error instanceof Error ? error.message : String(error);
    return rejected(
      code,
      `Cannot read budget ledger ${ledgerPath}: ${detail}`,
      'Use an existing readable ledger initialized by the budget gate; flow run never creates or repairs one.',
      ledgerPath,
    );
  }
  const replayed = replayLedger(content);
  if (!replayed.ok) {
    return rejected(
      replayed.error.code,
      `Budget ledger replay failed: ${replayed.error.message}`,
      'Fix the ledger with the budget-gate owner; flow run never truncates, repairs or re-initializes it.',
      ledgerPath,
    );
  }
  if (replayed.state.approvalRef !== approvalRef) {
    return rejected(
      'APPROVAL_REF_MISMATCH',
      `Ledger approvalRef does not match --budget-approval-ref (${approvalRef}).`,
      'Use the exact approvalRef recorded in the ledger; flow run never assumes or overrides approval.',
      ledgerPath,
    );
  }
  return { kind: 'enabled', ledger: ledgerPath, approvalRef, state: replayed.state };
}

export interface RunBudgetReservation {
  ok: boolean;
  record: RunBudgetAttemptSummary;
  error?: RunBudgetErrorSummary;
}

export function reserveRunBudgetAttempt(ledger: string, requestId: string, attempt: number): RunBudgetReservation {
  let outcome: CommandOutcome;
  try {
    outcome = runBudgetReserve(ledger, requestId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const failure = { code: 'BUDGET_RESERVE_EXCEPTION', message };
    return {
      ok: false,
      record: { attempt, requestId, reserved: null, charged: null, reason: null, exceeded: false, error: failure },
      error: failure,
    };
  }
  const body = outcome.body;
  if (outcome.exitCode === 0 && body.ok === true) {
    const reserved = typeof body.reserved === 'number' ? body.reserved : null;
    return {
      ok: true,
      record: { attempt, requestId, reserved, charged: null, reason: null, exceeded: false },
    };
  }
  const failure = {
    code: body.error?.code ?? 'BUDGET_RESERVE_FAILED',
    message: body.error?.message ?? 'budget reserve was rejected without an error code',
  };
  return {
    ok: false,
    record: { attempt, requestId, reserved: null, charged: null, reason: null, exceeded: false, error: failure },
    error: failure,
  };
}

export function settleRunBudgetAttempt(input: {
  ledger: string;
  requestId: string;
  attempt: number;
  unit: string;
  usage?: RunUsage;
  completed: boolean;
  reserved: number | null;
}): RunBudgetAttemptSummary {
  let outcome: CommandOutcome;
  try {
    const usageArg = runBudgetUsageArg(input.unit, input.usage);
    outcome = runBudgetSettle({
      ledger: input.ledger,
      requestId: input.requestId,
      ...(usageArg !== undefined ? { usage: usageArg } : {}),
      ...(input.completed ? { complete: true } : { incomplete: true }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      attempt: input.attempt,
      requestId: input.requestId,
      reserved: input.reserved,
      charged: null,
      reason: null,
      exceeded: false,
      error: { code: 'BUDGET_SETTLE_EXCEPTION', message },
    };
  }
  const body = outcome.body;
  if (outcome.exitCode === 0 && body.ok === true) {
    const settlement = body.state?.settlements.find((record) => record.requestId === input.requestId);
    if (settlement === undefined) {
      return {
        attempt: input.attempt,
        requestId: input.requestId,
        reserved: input.reserved,
        charged: null,
        reason: null,
        exceeded: false,
        error: { code: 'BUDGET_SETTLEMENT_MISSING', message: 'budget settle reported ok without a matching settlement' },
      };
    }
    return {
      attempt: input.attempt,
      requestId: input.requestId,
      reserved: input.reserved,
      charged: settlement.charged,
      reason: settlement.reason,
      exceeded: settlement.exceeded,
    };
  }
  return {
    attempt: input.attempt,
    requestId: input.requestId,
    reserved: input.reserved,
    charged: null,
    reason: null,
    exceeded: false,
    error: {
      code: body.error?.code ?? 'BUDGET_SETTLE_FAILED',
      message: body.error?.message ?? 'budget settle failed without an error code',
    },
  };
}

export interface ManagedRunBudgetIssue {
  attempt: number;
  requestId: string;
  code: string;
  message: string;
  exceeded: boolean;
}

/** Read-only: find the reserved amount recorded for one request id (null when absent/unreadable). */
export function lookupRunBudgetReserved(ledger: string, requestId: string): number | null {
  try {
    const replayed = replayLedger(readFileSync(ledger, 'utf8'));
    if (!replayed.ok) return null;
    for (const event of replayed.events) {
      if (event.type === 'reserve' && event.requestId === requestId) return event.reserved;
    }
  } catch {
    // unreadable ledger: settle itself surfaces the gate's stable error code
  }
  return null;
}

/**
 * Read-only summary of one managed run's persisted budget records. Never locks or
 * writes: it re-derives per-attempt reserved/charged/reason from the ledger and
 * merges gate issues observed in this invocation (rejected reserve, failed
 * settle, exceeded settlement).
 */
export function managedRunBudgetSummary(input: {
  binding: ManagedRunBudgetBinding;
  runId: string;
  attempts: number;
  issues?: ManagedRunBudgetIssue[];
}): RunBudgetSummary {
  const issues = input.issues ?? [];
  const summary: RunBudgetSummary = {
    authority: RUN_BUDGET_AUTHORITY,
    approvalRef: input.binding.approvalRef,
    unit: input.binding.unit,
    ledger: input.binding.ledger,
    attempts: [],
  };
  let events: LedgerEvent[] = [];
  let state: BudgetState | undefined;
  try {
    const replayed = replayLedger(readFileSync(input.binding.ledger, 'utf8'));
    if (replayed.ok) {
      state = replayed.state;
      events = replayed.events;
    } else {
      summary.error = { code: replayed.error.code, message: `Budget ledger replay failed: ${replayed.error.message}` };
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'LEDGER_NOT_FOUND' : 'LEDGER_READ_FAILED';
    summary.error = { code, message: `Cannot read budget ledger ${input.binding.ledger}: ${error instanceof Error ? error.message : String(error)}` };
  }
  const maxAttempt = Math.max(input.attempts, ...issues.map((issue) => issue.attempt), 0);
  for (let attempt = 1; attempt <= maxAttempt; attempt += 1) {
    const requestId = runBudgetRequestId(input.runId, attempt);
    const reservedEvent = events.find((event) => event.type === 'reserve' && event.requestId === requestId);
    const settlement = state?.settlements.find((record) => record.requestId === requestId);
    const issue = issues.find((candidate) => candidate.attempt === attempt);
    if (reservedEvent === undefined && settlement === undefined && issue === undefined) continue;
    const record: RunBudgetAttemptSummary = {
      attempt,
      requestId,
      reserved: reservedEvent !== undefined && reservedEvent.type === 'reserve' ? reservedEvent.reserved : null,
      charged: settlement !== undefined ? settlement.charged : null,
      reason: settlement !== undefined ? settlement.reason : null,
      exceeded: settlement !== undefined ? settlement.exceeded : issue?.exceeded === true,
    };
    if (issue !== undefined) record.error = { code: issue.code, message: issue.message };
    summary.attempts.push(record);
  }
  if (issues.length > 0 && summary.error === undefined) {
    const first = issues[0]!;
    summary.error = { code: first.code, message: first.message };
  }
  return summary;
}
