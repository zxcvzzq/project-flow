import { runBudgetInit, runBudgetReserve, runBudgetSettle, runBudgetStatus } from '../core/budget-gate.ts';
import type { CommandOutcome } from '../core/budget-gate.ts';

export const BUDGET_GATE_USAGE =
  'usage: node src/tools/budget-gate.ts init --ledger=<file> --approval-ref=<nonempty> --total-cap=<positive integer> --per-request-cap=<positive integer> --unit=<nonempty> [--json] | status --ledger=<file> [--json] | reserve --ledger=<file> --request=<id> [--json] | settle --ledger=<file> --request=<id> [--usage=<nonnegative integer>] [--complete] [--incomplete] [--json]';

const VALUE_FLAGS = new Set(['ledger', 'approval-ref', 'total-cap', 'per-request-cap', 'unit', 'request', 'usage']);
const BOOLEAN_FLAGS = new Set(['json', 'complete', 'incomplete']);
type BudgetCommand = 'init' | 'status' | 'reserve' | 'settle';

const VALUE_FLAGS_BY_COMMAND: Record<BudgetCommand, readonly string[]> = {
  init: ['ledger', 'approval-ref', 'total-cap', 'per-request-cap', 'unit'],
  status: ['ledger'],
  reserve: ['ledger', 'request'],
  settle: ['ledger', 'request', 'usage'],
};

const BOOLEAN_FLAGS_BY_COMMAND: Record<BudgetCommand, readonly string[]> = {
  init: ['json'],
  status: ['json'],
  reserve: ['json'],
  settle: ['json', 'complete', 'incomplete'],
};

const REQUIRED_VALUE_FLAGS: Record<BudgetCommand, readonly string[]> = {
  init: ['ledger'],
  status: ['ledger'],
  reserve: ['ledger', 'request'],
  settle: ['ledger', 'request'],
};

interface ParsedInvocation {
  ok: true;
  command: BudgetCommand;
  values: Record<string, string>;
  flags: Set<string>;
  json: boolean;
}

interface ParseFailure {
  ok: false;
  code: string;
  message: string;
  json: boolean;
}

function jsonRequested(argv: string[]): boolean {
  return argv.some((token) => token === '--json' || token.startsWith('--json='));
}

function parseInvocation(argv: string[]): ParsedInvocation | ParseFailure {
  const wantsJson = jsonRequested(argv);
  const invalid = (message: string): ParseFailure => ({ ok: false, code: 'INVALID_ARGUMENT', message, json: wantsJson });
  const values: Record<string, string> = {};
  const flags = new Set<string>();
  let command: string | null = null;
  for (const token of argv) {
    if (token.startsWith('--')) {
      const body = token.slice(2);
      const equals = body.indexOf('=');
      if (equals >= 0) {
        const name = body.slice(0, equals);
        const value = body.slice(equals + 1);
        if (BOOLEAN_FLAGS.has(name)) return invalid(`--${name} does not take a value.`);
        if (!VALUE_FLAGS.has(name)) return invalid(`unknown option --${name}.`);
        if (Object.prototype.hasOwnProperty.call(values, name)) return invalid(`--${name} was supplied more than once.`);
        values[name] = value;
      } else {
        const name = body;
        if (VALUE_FLAGS.has(name)) return invalid(`--${name} requires =<value>.`);
        if (!BOOLEAN_FLAGS.has(name)) return invalid(`unknown option --${name}.`);
        if (flags.has(name)) return invalid(`--${name} was supplied more than once.`);
        flags.add(name);
      }
    } else if (token.startsWith('-') && token.length > 1) {
      return invalid(`unexpected argument ${JSON.stringify(token)}; options use --name=<value>.`);
    } else if (command === null) {
      command = token;
    } else {
      return invalid(`unexpected extra argument ${JSON.stringify(token)}.`);
    }
  }
  if (command === null) return invalid(`a command is required. ${BUDGET_GATE_USAGE}`);
  if (command !== 'init' && command !== 'status' && command !== 'reserve' && command !== 'settle') {
    return invalid(`unknown command ${JSON.stringify(command)}; allowed commands are init, status, reserve and settle (there is no reset, recharge or execute command).`);
  }
  const typedCommand: BudgetCommand = command;
  for (const name of Object.keys(values)) {
    if (!VALUE_FLAGS_BY_COMMAND[typedCommand].includes(name)) {
      return invalid(`--${name} is not valid for ${typedCommand}.`);
    }
  }
  for (const name of flags) {
    if (!BOOLEAN_FLAGS_BY_COMMAND[typedCommand].includes(name)) {
      return invalid(`--${name} is not valid for ${typedCommand}.`);
    }
  }
  for (const name of REQUIRED_VALUE_FLAGS[typedCommand]) {
    if (!Object.prototype.hasOwnProperty.call(values, name)) return invalid(`--${name}=<value> is required for ${typedCommand}.`);
  }
  if (values.ledger !== undefined && values.ledger.length === 0) return invalid('--ledger must be non-empty.');
  return { ok: true, command: typedCommand, values, flags, json: flags.has('json') };
}

function execute(parsed: ParsedInvocation): CommandOutcome {
  switch (parsed.command) {
    case 'init':
      return runBudgetInit({
        ledger: parsed.values.ledger,
        approvalRef: parsed.values['approval-ref'],
        totalCap: parsed.values['total-cap'],
        perRequestCap: parsed.values['per-request-cap'],
        unit: parsed.values.unit,
      });
    case 'status':
      return runBudgetStatus(parsed.values.ledger);
    case 'reserve':
      return runBudgetReserve(parsed.values.ledger, parsed.values.request);
    case 'settle':
      return runBudgetSettle({
        ledger: parsed.values.ledger,
        requestId: parsed.values.request,
        usage: parsed.values.usage,
        complete: parsed.flags.has('complete'),
        incomplete: parsed.flags.has('incomplete'),
      });
  }
}

function formatSuccess(outcome: CommandOutcome): string {
  const body = outcome.body;
  const state = body.state;
  const parts: string[] = [`ok ${String(body.command)}`, `authority=${String(body.authority)}`];
  if (typeof body.requestId === 'string') parts.push(`request=${body.requestId}`);
  if (typeof body.reserved === 'number') parts.push(`reserved=${body.reserved}`);
  if (typeof body.charged === 'number') {
    parts.push(`charged=${body.charged}`, `reason=${String(body.reason)}`, `exceeded=${String(body.exceeded)}`);
  }
  if (state !== undefined) {
    parts.push(
      `approval=${state.approvalRef}`,
      `unit=${state.unit}`,
      `totalCap=${state.totalCap}`,
      `perRequestCap=${state.perRequestCap}`,
      `spent=${state.spent}`,
      `active=${state.active === null ? 'none' : `${state.active.requestId}:${state.active.reserved}`}`,
      `remaining=${state.remaining}`,
      `canReserve=${String(state.canReserve)}`,
      `exceeded=${String(state.exceeded)}`,
    );
  }
  if (typeof body.idempotent === 'boolean') parts.push(`idempotent=${String(body.idempotent)}`);
  return `${parts.join(' ')}\n`;
}

function formatFailure(outcome: CommandOutcome): string {
  const error = outcome.body.error;
  const location = error?.line === undefined ? '' : ` (line ${error.line})`;
  return `error[${error?.code ?? 'UNKNOWN'}]${location}: ${error?.message ?? 'unknown error'}\n`;
}

export interface BudgetGateIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const defaultIo: BudgetGateIo = {
  stdout: (text) => { process.stdout.write(text); },
  stderr: (text) => { process.stderr.write(text); },
};

export function runBudgetGateCli(argv: string[], io: BudgetGateIo = defaultIo): number {
  const parsed = parseInvocation(argv);
  if (!parsed.ok) {
    if (parsed.json) {
      io.stdout(`${JSON.stringify({ schemaVersion: 1, ok: false, authority: 'local-only', error: { code: parsed.code, message: parsed.message } })}\n`);
    } else {
      io.stderr(`error[${parsed.code}]: ${parsed.message}\n`);
    }
    return 2;
  }
  let outcome: CommandOutcome;
  try {
    outcome = execute(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (parsed.json) {
      io.stdout(`${JSON.stringify({ schemaVersion: 1, ok: false, authority: 'local-only', error: { code: 'UNEXPECTED_ERROR', message } })}\n`);
    } else {
      io.stderr(`error[UNEXPECTED_ERROR]: ${message}\n`);
    }
    return 1;
  }
  if (parsed.json) {
    io.stdout(`${JSON.stringify(outcome.body)}\n`);
  } else if (outcome.exitCode === 0) {
    io.stdout(formatSuccess(outcome));
  } else {
    io.stderr(formatFailure(outcome));
  }
  return outcome.exitCode;
}

process.exitCode = runBudgetGateCli(process.argv.slice(2));
