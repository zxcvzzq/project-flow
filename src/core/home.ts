/**
 * Operator home (FLOW_HOME) resolution: pure functions, path arithmetic only.
 *
 * Precedence:
 * 1. explicit `FLOW_HOME` (a leading `~` expands to the current user's home);
 * 2. when unset, `os.homedir()/.project-flow`.
 *
 * Resolution creates no directory and reads/writes no files; empty values,
 * relative paths and unexpandable `~user` are reported with `FlowHomeError`,
 * which the command layer maps to exit code 2 and names the `FLOW_HOME` variable.
 */

import { homedir } from 'node:os';
import { isAbsolute, join, normalize, resolve } from 'node:path';

export const FLOW_HOME_ENV = 'FLOW_HOME';
export const DEFAULT_FLOW_HOME_DIRNAME = '.project-flow';
export const EXPERIENCE_DIRNAME = 'experience';
export const OPERATOR_LEDGER_FILENAME = 'ledger.md';

/** FLOW_HOME is unusable: the command layer maps this to exit code 2 and names the variable and fix on stderr. */
export class FlowHomeError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'FlowHomeError';
    this.hint = hint;
  }
}

function homeHint(): string {
  return `Set FLOW_HOME to an absolute path (for example export FLOW_HOME=$HOME/.project-flow), or unset the variable to use the default directory.`;
}

function expandTilde(raw: string, home: string): string {
  if (raw === '~') return home;
  if (raw.startsWith('~/') || raw.startsWith('~\\')) return join(home, raw.slice(2));
  if (raw.startsWith('~')) {
    throw new FlowHomeError(
      `${FLOW_HOME_ENV} only expands a leading ~/; ~user is not supported: ${raw}`,
      homeHint(),
    );
  }
  return raw;
}

export interface FlowHomeOptions {
  /** Injected environment, defaults to process.env; for tests. */
  env?: Record<string, string | undefined>;
  /** Injected home-directory function, defaults to os.homedir; for tests. */
  homeDir?: () => string;
}

/**
 * Resolve the operator home to an absolute path.
 *
 * An explicit FLOW_HOME wins; when unset, use `<homedir>/.project-flow`.
 * Empty values, relative paths and `~user` throw FlowHomeError; no filesystem
 * operation is performed.
 */
export function resolveFlowHome(options: FlowHomeOptions = {}): string {
  const env = options.env ?? process.env;
  const homeDir = options.homeDir ?? homedir;
  const rawValue = env[FLOW_HOME_ENV];

  if (rawValue === undefined) {
    const home = homeDir();
    if (home.trim() === '') {
      throw new FlowHomeError(
        `Cannot resolve ${FLOW_HOME_ENV}: the user home directory is empty and ${FLOW_HOME_ENV} is not set.`,
        homeHint(),
      );
    }
    return normalize(join(home, DEFAULT_FLOW_HOME_DIRNAME));
  }

  const raw = rawValue.trim();
  if (raw === '') {
    throw new FlowHomeError(
      `${FLOW_HOME_ENV} is empty: set it to an absolute path, or unset it to use the default directory.`,
      homeHint(),
    );
  }

  const expanded = normalize(expandTilde(raw, homeDir()));
  if (!isAbsolute(expanded)) {
    throw new FlowHomeError(
      `${FLOW_HOME_ENV} must be an absolute path; got a relative path: ${rawValue}`,
      homeHint(),
    );
  }
  // Drop trailing separators; for an absolute path resolve does not consult cwd, so this stays pure path arithmetic.
  return resolve(expanded);
}

/** Operator experience directory: `$FLOW_HOME/experience`. */
export function operatorExperienceDir(flowHome: string): string {
  return join(flowHome, EXPERIENCE_DIRNAME);
}

/** Operator experience ledger: `$FLOW_HOME/experience/ledger.md`. */
export function operatorLedgerPath(flowHome: string): string {
  return join(operatorExperienceDir(flowHome), OPERATOR_LEDGER_FILENAME);
}
