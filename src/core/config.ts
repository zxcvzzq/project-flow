import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Read contract for `.flow.json`; brief / score reuse the same parse. */
export interface FlowConfig {
  project: string;
  kit: { path: string; version: string };
  generator?: string;
  createdAt?: string;
}

/** Config read/parse failure. `path` always points at the offending `.flow.json` for direct display by the command layer. */
export class ConfigError extends Error {
  readonly path: string;

  constructor(message: string, path: string) {
    super(message);
    this.name = 'ConfigError';
    this.path = path;
  }
}

function fail(path: string, message: string): never {
  throw new ConfigError(message, path);
}

function requireNonEmptyString(
  record: Record<string, unknown>,
  key: string,
  path: string,
  label = key,
): string {
  if (!Object.hasOwn(record, key)) {
    fail(path, `missing required field ${label} (non-empty string)`);
  }
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    fail(path, `required field ${label} must be a non-empty string`);
  }
  return value;
}

function optionalString(
  record: Record<string, unknown>,
  key: string,
  path: string,
): string | undefined {
  if (!Object.hasOwn(record, key)) return undefined;
  const value = record[key];
  if (typeof value !== 'string') {
    fail(path, `optional field ${key} must be a string`);
  }
  return value;
}

/**
 * Read `dir/.flow.json`.
 *
 * A missing file, bad JSON, or a missing/mistyped required field always throws
 * `ConfigError`; there is no default fallback and no guessing. Unknown fields are
 * ignored, neither parsed nor modified.
 */
export function loadFlowConfig(dir: string): FlowConfig {
  const path = join(resolve(dir), '.flow.json');

  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    fail(path, `cannot read .flow.json: ${reason}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    fail(path, `.flow.json is not valid JSON: ${reason}`);
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    fail(path, '.flow.json top level must be an object');
  }
  const record = parsed as Record<string, unknown>;

  const project = requireNonEmptyString(record, 'project', path);

  const rawKit = record.kit;
  if (rawKit === null || typeof rawKit !== 'object' || Array.isArray(rawKit)) {
    fail(path, 'missing kit object (must contain path and version)');
  }
  const kitRecord = rawKit as Record<string, unknown>;
  const kitPath = requireNonEmptyString(kitRecord, 'path', path, 'kit.path');
  const kitVersion = requireNonEmptyString(kitRecord, 'version', path, 'kit.version');

  const generator = optionalString(record, 'generator', path);
  const createdAt = optionalString(record, 'createdAt', path);

  const config: FlowConfig = {
    project,
    kit: { path: kitPath, version: kitVersion },
  };
  if (generator !== undefined) config.generator = generator;
  if (createdAt !== undefined) config.createdAt = createdAt;
  return config;
}
