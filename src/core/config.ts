import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** `.flow.json` 的读取契约；后续 brief / score 复用同一份解析。 */
export interface FlowConfig {
  project: string;
  kit: { path: string; version: string };
  generator?: string;
  createdAt?: string;
}

/** 配置读取/解析失败。`path` 永远指向出问题的 `.flow.json`，供命令层原样展示。 */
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
    fail(path, `缺少必填字段 ${label}（字符串，非空）`);
  }
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    fail(path, `必填字段 ${label} 必须是非空字符串`);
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
    fail(path, `可选字段 ${key} 必须是字符串`);
  }
  return value;
}

/**
 * 读取 `dir/.flow.json`。
 *
 * 缺文件、JSON 坏、必填字段缺失/类型不对一律抛 `ConfigError`；
 * 不回落默认值，不猜测意图。未知字段忽略，不解析、不修改。
 */
export function loadFlowConfig(dir: string): FlowConfig {
  const path = join(resolve(dir), '.flow.json');

  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    fail(path, `无法读取 .flow.json：${reason}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    fail(path, `.flow.json 不是合法 JSON：${reason}`);
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    fail(path, '.flow.json 顶层必须是对象');
  }
  const record = parsed as Record<string, unknown>;

  const project = requireNonEmptyString(record, 'project', path);

  const rawKit = record.kit;
  if (rawKit === null || typeof rawKit !== 'object' || Array.isArray(rawKit)) {
    fail(path, '缺少 kit 对象（应包含 path 与 version）');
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
