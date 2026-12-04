/**
 * Declarative configuration for models and executors (`models.json`) and
 * dispatch command rendering.
 *
 * Pure functions, no IO: parse, validate, resolve candidate order per profile,
 * render the prompt into a CLI command and classify failure output as
 * quota / auth / other. Writing and process spawning live in
 * `src/commands/run.ts`.
 *
 * Design tradeoff: quota has no uniform query API (codex has no usage command,
 * mimo only keeps local spend stats), so quota only shows up as a failed call;
 * this classifier reads output signals only and never probes proactively.
 */

export const MODELS_FILE = 'models.json';

/** Capability tier: high for decisions/planning, standard for regular implementation, fast for cheap and quick work. */
export const MODEL_TIERS = ['high', 'standard', 'fast'] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

export interface ModelEntry {
  /** Executor id; must exist in executors. */
  executor: string;
  /** Model name passed to the executor CLI (for example gpt-6.2-astra). */
  model: string;
  /** Reasoning effort; supported by some CLIs (codex --config model_reasoning_effort / agy --effort). */
  effort?: string;
  tier?: ModelTier;
  /** Free-form note for humans. */
  note?: string;
}

export interface ExecutorEntry {
  /** Stable Agent ID. Multiple adapters for the same Agent may declare the same ID. */
  agent?: string;
  /**
   * argv prefix. Supports placeholders: {dir} repository directory, {model}
   * model name, {effort} effort tier, {prompt} the prompt inlined as one
   * argument, {receipt} absolute receipt path (read-only auditor roles use an
   * executor option such as -o to capture the final message; the model itself
   * does not write to the repository).
   */
  command: string[];
  /** How the prompt is delivered: stdin (default) or arg (appended as the last argument). */
  promptVia?: 'stdin' | 'arg';
  /** Capture final stdout as the receipt (CLIs without a receipt-file option). */
  receiptVia?: 'stdout';
  /** The executor is restricted to read-only work; auditor/reviewer assignments require this. */
  readOnly?: boolean;
  /** Per-call timeout; defaults to 30 minutes. */
  timeoutMs?: number;
}

export interface ModelProfile {
  /** Candidate pool and cold-start preference order. */
  prefer: string[];
  adaptive?: boolean;
  /** Weighted first-choice frequency. Omit for ordinary adaptive ranking. */
  strategy?: 'weighted';
  note?: string;
}

export interface RetryPolicy {
  /** Maximum models tried per dispatch; defaults to 3. */
  maxAttempts: number;
  /** A match means quota exhausted; switch to the next model. */
  quotaPatterns: string[];
  /** A match means an authentication/key problem; stop immediately without switching models. */
  authPatterns: string[];
}

export interface ModelsConfig {
  schemaVersion: 1;
  models: Record<string, ModelEntry>;
  profiles: Record<string, ModelProfile>;
  executors: Record<string, ExecutorEntry>;
  retry: RetryPolicy;
  /** Optional: explicit task-role to profile mapping; when absent the profile name equals the role name. */
  roles?: Record<string, string>;
}

export class ModelsConfigError extends Error {
  readonly path: string | undefined;

  constructor(message: string, path?: string) {
    super(message);
    this.name = 'ModelsConfigError';
    this.path = path;
  }
}

/**
 * Defaults include Chinese phrases because executors may emit Chinese errors;
 * they are compatibility patterns, not product copy. Keep them unchanged.
 */
export const DEFAULT_QUOTA_PATTERNS = [
  // Never match a bare `429`: executor stdout often contains source line
  // numbers such as `429:` or JSON fields such as `429,`, which are not
  // HTTP 429 responses. Require an explicit rate-limit context instead.
  'http 429',
  'status 429',
  'code 429',
  '429 too many requests',
  ' 429 ',
  'rate limit',
  'rate_limit_exceeded',
  'usage limit',
  'usage_limit_reached',
  'insufficient_quota',
  'quota exceeded',
  'resource_exhausted',
  'too many requests',
  'exceeded your current',
  '额度',
  '限额',
  '配额',
];

export const DEFAULT_AUTH_PATTERNS = [
  'authentication failed',
  'authentication',
  'unauthorized',
  '401',
  'invalid api key',
  'not logged in',
  'login required',
  'please log in',
  '未登录',
  '登录已过期',
];

const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function stringList(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ModelsConfigError(`${field} must be a non-empty array of strings.`);
  }
  return value.map((item, index) => {
    if (!isNonEmptyString(item)) {
      throw new ModelsConfigError(`${field}[${index}] must be a non-empty string.`);
    }
    return item.trim();
  });
}

function parseExecutor(id: string, raw: unknown): ExecutorEntry {
  if (!isRecord(raw)) throw new ModelsConfigError(`executors.${id} must be an object.`);
  const command = stringList(raw.command, `executors.${id}.command`);
  const promptVia = raw.promptVia;
  if (promptVia !== undefined && promptVia !== 'stdin' && promptVia !== 'arg') {
    throw new ModelsConfigError(`executors.${id}.promptVia must be stdin or arg.`);
  }
  const receiptVia = raw.receiptVia;
  if (receiptVia !== undefined && receiptVia !== 'stdout') {
    throw new ModelsConfigError(`executors.${id}.receiptVia must be stdout.`);
  }
  if (receiptVia === 'stdout' && command.some((part) => part.includes('{receipt}'))) {
    throw new ModelsConfigError(
      `executors.${id} cannot combine receiptVia=stdout with a {receipt} placeholder.`,
    );
  }
  const timeoutMs = raw.timeoutMs;
  if (timeoutMs !== undefined && (typeof timeoutMs !== 'number' || timeoutMs <= 0)) {
    throw new ModelsConfigError(`executors.${id}.timeoutMs must be a positive number.`);
  }
  const agent = raw.agent;
  if (agent !== undefined && !isNonEmptyString(agent)) {
    throw new ModelsConfigError(`executors.${id}.agent must be a non-empty string.`);
  }
  const readOnly = raw.readOnly;
  if (readOnly !== undefined && typeof readOnly !== 'boolean') {
    throw new ModelsConfigError(`executors.${id}.readOnly must be a boolean.`);
  }
  const executor: ExecutorEntry = { command };
  if (agent !== undefined) executor.agent = agent.trim();
  if (promptVia !== undefined) executor.promptVia = promptVia;
  if (receiptVia !== undefined) executor.receiptVia = receiptVia;
  if (readOnly !== undefined) executor.readOnly = readOnly;
  if (timeoutMs !== undefined) executor.timeoutMs = timeoutMs;
  return executor;
}

function parseModel(id: string, raw: unknown, executors: Record<string, ExecutorEntry>): ModelEntry {
  if (!isRecord(raw)) throw new ModelsConfigError(`models.${id} must be an object.`);
  if (!isNonEmptyString(raw.executor)) {
    throw new ModelsConfigError(`models.${id}.executor must be a non-empty string.`);
  }
  if (!Object.hasOwn(executors, raw.executor)) {
    throw new ModelsConfigError(
      `models.${id}.executor references undeclared executor "${raw.executor}"; define it in executors first.`,
    );
  }
  if (!isNonEmptyString(raw.model)) {
    throw new ModelsConfigError(`models.${id}.model must be a non-empty string.`);
  }
  const tier = raw.tier;
  if (tier !== undefined && !MODEL_TIERS.includes(tier as ModelTier)) {
    throw new ModelsConfigError(
      `models.${id}.tier must be one of ${MODEL_TIERS.join(' / ')}.`,
    );
  }
  const entry: ModelEntry = { executor: raw.executor, model: raw.model.trim() };
  if (isNonEmptyString(raw.effort)) entry.effort = raw.effort.trim();
  if (tier !== undefined) entry.tier = tier as ModelTier;
  if (isNonEmptyString(raw.note)) entry.note = raw.note.trim();
  return entry;
}

function parseProfile(
  id: string,
  raw: unknown,
  models: Record<string, ModelEntry>,
): ModelProfile {
  if (!isRecord(raw)) throw new ModelsConfigError(`profiles.${id} must be an object.`);
  const prefer = stringList(raw.prefer, `profiles.${id}.prefer`);
  for (const modelId of prefer) {
    if (!Object.hasOwn(models, modelId)) {
      throw new ModelsConfigError(
        `profiles.${id}.prefer references undeclared model "${modelId}"; define it in models first.`,
      );
    }
  }
  const { adaptive } = raw;
  if (adaptive !== undefined && typeof adaptive !== 'boolean') {
    throw new ModelsConfigError(`profiles.${id}.adaptive must be a boolean.`);
  }
  const { strategy } = raw;
  if (strategy !== undefined && strategy !== 'weighted') {
    throw new ModelsConfigError(`profiles.${id}.strategy must be weighted.`);
  }
  if (strategy === 'weighted' && adaptive !== true) {
    throw new ModelsConfigError(`profiles.${id}.strategy requires adaptive: true.`);
  }
  const profile: ModelProfile = { prefer };
  if (adaptive !== undefined) profile.adaptive = adaptive;
  if (strategy !== undefined) profile.strategy = strategy;
  if (isNonEmptyString(raw.note)) profile.note = raw.note.trim();
  return profile;
}

function parseRetry(raw: unknown): RetryPolicy {
  const retry: RetryPolicy = {
    maxAttempts: DEFAULT_MAX_ATTEMPTS,
    quotaPatterns: [...DEFAULT_QUOTA_PATTERNS],
    authPatterns: [...DEFAULT_AUTH_PATTERNS],
  };
  if (raw === undefined) return retry;
  if (!isRecord(raw)) throw new ModelsConfigError('retry must be an object.');

  const maxAttempts = raw.maxAttempts;
  if (maxAttempts !== undefined) {
    if (typeof maxAttempts !== 'number' || !Number.isInteger(maxAttempts) || maxAttempts < 1) {
      throw new ModelsConfigError('retry.maxAttempts must be an integer >= 1.');
    }
    retry.maxAttempts = maxAttempts;
  }
  if (raw.quotaPatterns !== undefined) {
    retry.quotaPatterns = stringList(raw.quotaPatterns, 'retry.quotaPatterns').map((item) =>
      item.toLowerCase(),
    );
  }
  if (raw.authPatterns !== undefined) {
    retry.authPatterns = stringList(raw.authPatterns, 'retry.authPatterns').map((item) =>
      item.toLowerCase(),
    );
  }
  return retry;
}

function parseRoles(
  raw: unknown,
  profiles: Record<string, ModelProfile>,
): Record<string, string> | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) throw new ModelsConfigError('roles must be an object.');
  const entries = Object.entries(raw);
  if (entries.length === 0) throw new ModelsConfigError('roles must be a non-empty object.');
  const roles: Record<string, string> = {};
  for (const [role, value] of entries) {
    if (!isNonEmptyString(role)) {
      throw new ModelsConfigError('roles keys must be non-empty strings.');
    }
    if (!isNonEmptyString(value)) {
      throw new ModelsConfigError(`roles.${role} must be a non-empty profile name.`);
    }
    if (!Object.hasOwn(profiles, value)) {
      throw new ModelsConfigError(
        `roles.${role} references undeclared profile "${value}"; define it in profiles first.`,
      );
    }
    roles[role] = value;
  }
  return roles;
}

/** Parse and validate `models.json`; any structural problem throws ModelsConfigError and names the field. */
export function parseModelsConfig(text: string, sourcePath?: string): ModelsConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new ModelsConfigError(
      `Configuration is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      sourcePath,
    );
  }
  if (!isRecord(raw)) throw new ModelsConfigError('Configuration top level must be an object.', sourcePath);
  if (raw.schemaVersion !== 1) {
    throw new ModelsConfigError('schemaVersion must be 1.', sourcePath);
  }
  if (!isRecord(raw.executors) || Object.keys(raw.executors).length === 0) {
    throw new ModelsConfigError('executors must be a non-empty object.', sourcePath);
  }
  if (!isRecord(raw.models) || Object.keys(raw.models).length === 0) {
    throw new ModelsConfigError('models must be a non-empty object.', sourcePath);
  }
  if (!isRecord(raw.profiles) || Object.keys(raw.profiles).length === 0) {
    throw new ModelsConfigError('profiles must be a non-empty object.', sourcePath);
  }

  const executors: Record<string, ExecutorEntry> = {};
  for (const [id, value] of Object.entries(raw.executors)) {
    try {
      executors[id] = parseExecutor(id, value);
    } catch (error) {
      throw new ModelsConfigError((error as Error).message, sourcePath);
    }
  }

  const models: Record<string, ModelEntry> = {};
  for (const [id, value] of Object.entries(raw.models)) {
    try {
      models[id] = parseModel(id, value, executors);
    } catch (error) {
      throw new ModelsConfigError((error as Error).message, sourcePath);
    }
  }

  const profiles: Record<string, ModelProfile> = {};
  for (const [id, value] of Object.entries(raw.profiles)) {
    try {
      profiles[id] = parseProfile(id, value, models);
    } catch (error) {
      throw new ModelsConfigError((error as Error).message, sourcePath);
    }
  }

  let retry: RetryPolicy;
  try {
    retry = parseRetry(raw.retry);
  } catch (error) {
    throw new ModelsConfigError((error as Error).message, sourcePath);
  }

  let roles: Record<string, string> | undefined;
  try {
    roles = parseRoles(raw.roles, profiles);
  } catch (error) {
    throw new ModelsConfigError((error as Error).message, sourcePath);
  }

  return {
    schemaVersion: 1,
    models,
    profiles,
    executors,
    retry,
    ...(roles !== undefined ? { roles } : {}),
  };
}

/**
 * Resolve a task role to a profile name: an explicit roles mapping wins,
 * otherwise the role name is the profile name. When neither exists, throw and
 * list the declared roles and profiles so the config is easy to fix.
 */
export function resolveRoleProfile(config: ModelsConfig, role: string): string {
  const mapped = config.roles?.[role];
  if (mapped !== undefined) return mapped;
  if (Object.hasOwn(config.profiles, role)) return role;
  const roles = config.roles === undefined ? '' : Object.keys(config.roles).join(' / ');
  const profiles = Object.keys(config.profiles).join(' / ');
  throw new ModelsConfigError(
    `Role "${role}" has no matching profile: roles has no mapping and profiles has no profile with that name. roles: ${roles || 'not declared'}; profiles: ${profiles}.`,
  );
}

/** Resolve candidate model order for a profile; name the known profiles when it is missing. */
export function resolveProfile(config: ModelsConfig, profile: string): string[] {
  const entry = config.profiles[profile];
  if (entry === undefined) {
    const known = Object.keys(config.profiles).join(' / ');
    throw new ModelsConfigError(`No profile named "${profile}"; declared profiles: ${known}.`);
  }
  return [...entry.prefer];
}

export interface RenderedCommand {
  argv: string[];
  /** Text delivered to the subprocess stdin; empty when promptVia=arg. */
  stdin: string;
  executor: string;
  timeoutMs: number;
  /** When set, the caller writes final stdout to the receipt after a successful exit. */
  receiptVia?: 'stdout';
}

/**
 * Render the prompt into one invocation. Missing placeholders are fine:
 * {dir}/{model}/{effort} are ignored when absent. The prompt goes to stdin by
 * default (newline safe); only promptVia=arg or an explicit {prompt} puts it in
 * argv.
 */
export function renderCommand(
  config: ModelsConfig,
  modelId: string,
  prompt: string,
  options: { dir: string; receipt?: string },
): RenderedCommand {
  const model = config.models[modelId];
  if (model === undefined) throw new ModelsConfigError(`No model named "${modelId}".`);
  const executor = config.executors[model.executor];
  if (executor === undefined) {
    throw new ModelsConfigError(`Model "${modelId}" references undeclared executor "${model.executor}".`);
  }

  const needsEffort = executor.command.some((part) => part.includes('{effort}'));
  if (needsEffort && model.effort === undefined) {
    throw new ModelsConfigError(
      `Model "${modelId}" has no effort, but executor "${model.executor}" uses {effort}; add effort or remove the placeholder.`,
    );
  }

  const needsReceipt = executor.command.some((part) => part.includes('{receipt}'));
  if (needsReceipt && options.receipt === undefined) {
    throw new ModelsConfigError(
      `Model "${modelId}" executor "${model.executor}" uses {receipt}, but this dispatch has no receipt path; a read-only auditor role needs a resolvable receiptPath in the task package.`,
    );
  }

  const fill = (token: string): string =>
    token
      .replaceAll('{dir}', options.dir)
      .replaceAll('{model}', model.model)
      .replaceAll('{effort}', model.effort ?? '')
      .replaceAll('{receipt}', options.receipt ?? '');

  const argv: string[] = [];
  let promptInlined = false;
  for (const part of executor.command) {
    if (part === '{prompt}') {
      argv.push(prompt);
      promptInlined = true;
      continue;
    }
    argv.push(fill(part));
  }

  let stdin = '';
  if (!promptInlined) {
    if (executor.promptVia === 'arg') argv.push(prompt);
    else stdin = prompt;
  }

  return {
    argv,
    stdin,
    executor: model.executor,
    timeoutMs: executor.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    ...(executor.receiptVia !== undefined ? { receiptVia: executor.receiptVia } : {}),
  };
}

export type FailureKind = 'quota' | 'auth' | 'other';

/** Read output text only: quota signals beat auth signals (quota failures often also contain 401/403). */
export function classifyFailure(text: string, retry: RetryPolicy): FailureKind {
  const haystack = text.toLowerCase();
  for (const pattern of retry.quotaPatterns) {
    if (pattern !== '' && haystack.includes(pattern)) return 'quota';
  }
  for (const pattern of retry.authPatterns) {
    if (pattern !== '' && haystack.includes(pattern)) return 'auth';
  }
  return 'other';
}

/** Return the first matching signal line so the ledger can record why a failure was classified as quota. */
export function firstMatchingLine(text: string, retry: RetryPolicy, kind: FailureKind): string {
  const patterns = kind === 'quota' ? retry.quotaPatterns : kind === 'auth' ? retry.authPatterns : [];
  const lines = text.split('\n');
  for (const line of lines) {
    const lower = line.toLowerCase();
    for (const pattern of patterns) {
      if (pattern !== '' && lower.includes(pattern)) return line.trim().slice(0, 200);
    }
  }
  return '';
}
