/**
 * 模型与执行器的声明式配置（`models.json`）与派单命令拼装。
 *
 * 纯函数，无 IO：解析、校验、按 profile 解析候选顺序、把 prompt 拼成 CLI 命令、
 * 把失败输出分类成 quota / auth / other。写入与进程启动在 `src/commands/run.ts`。
 *
 * 设计取舍：额度没有统一可查接口（codex 无用量命令、mimo 只有本地花费统计），
 * 所以额度只会通过「调用失败」暴露；这里的分类器只认输出里的信号，不做主动探测。
 */

export const MODELS_FILE = 'models.json';

/** 能力档位：决策/规划用 high，常规实现用 standard，快而便宜用 fast。 */
export const MODEL_TIERS = ['high', 'standard', 'fast'] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

export interface ModelEntry {
  /** 执行器 id，必须在 executors 里存在。 */
  executor: string;
  /** 传给执行器 CLI 的模型名（如 gpt-6.2-astra）。 */
  model: string;
  /** 推理档位，部分 CLI 支持（codex --config model_reasoning_effort / agy --effort）。 */
  effort?: string;
  tier?: ModelTier;
  /** 自由说明，只给人看。 */
  note?: string;
}

export interface ExecutorEntry {
  /**
   * argv 前缀。支持占位符：{dir} 仓库目录、{model} 模型名、{effort} 档位、
   * {prompt} 把 prompt 作为单个参数内联、{receipt} 回执绝对路径（只读审核位
   * 用执行器的 -o 一类选项把最后消息落盘，模型本身不写仓库）。
   */
  command: string[];
  /** prompt 投递方式：stdin（默认）或 arg（追加为最后一个参数）。 */
  promptVia?: 'stdin' | 'arg';
  /** 单次调用超时，默认 30 分钟。 */
  timeoutMs?: number;
}

export interface ModelProfile {
  /** 候选顺序；第一个可用就派它，失败按记录降级。 */
  prefer: string[];
  note?: string;
}

export interface RetryPolicy {
  /** 一次派单最多尝试几个模型，默认 3。 */
  maxAttempts: number;
  /** 命中即视为「额度不足」，换下一个模型。 */
  quotaPatterns: string[];
  /** 命中即视为「登录/密钥问题」，立即停，不换模型。 */
  authPatterns: string[];
}

export interface ModelsConfig {
  schemaVersion: 1;
  models: Record<string, ModelEntry>;
  profiles: Record<string, ModelProfile>;
  executors: Record<string, ExecutorEntry>;
  retry: RetryPolicy;
  /** 可选：任务角色到 profile 的显式映射；缺省时 profile 名与角色同名。 */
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

export const DEFAULT_QUOTA_PATTERNS = [
  '429',
  'rate limit',
  'rate_limit',
  'usage limit',
  'usage_limit',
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
    throw new ModelsConfigError(`${field} 必须是非空字符串数组。`);
  }
  return value.map((item, index) => {
    if (!isNonEmptyString(item)) {
      throw new ModelsConfigError(`${field}[${index}] 必须是非空字符串。`);
    }
    return item.trim();
  });
}

function parseExecutor(id: string, raw: unknown): ExecutorEntry {
  if (!isRecord(raw)) throw new ModelsConfigError(`executors.${id} 必须是对象。`);
  const command = stringList(raw.command, `executors.${id}.command`);
  const promptVia = raw.promptVia;
  if (promptVia !== undefined && promptVia !== 'stdin' && promptVia !== 'arg') {
    throw new ModelsConfigError(`executors.${id}.promptVia 只能是 stdin 或 arg。`);
  }
  const timeoutMs = raw.timeoutMs;
  if (timeoutMs !== undefined && (typeof timeoutMs !== 'number' || timeoutMs <= 0)) {
    throw new ModelsConfigError(`executors.${id}.timeoutMs 必须是正数。`);
  }
  const executor: ExecutorEntry = { command };
  if (promptVia !== undefined) executor.promptVia = promptVia;
  if (timeoutMs !== undefined) executor.timeoutMs = timeoutMs;
  return executor;
}

function parseModel(id: string, raw: unknown, executors: Record<string, ExecutorEntry>): ModelEntry {
  if (!isRecord(raw)) throw new ModelsConfigError(`models.${id} 必须是对象。`);
  if (!isNonEmptyString(raw.executor)) {
    throw new ModelsConfigError(`models.${id}.executor 必须是非空字符串。`);
  }
  if (!Object.hasOwn(executors, raw.executor)) {
    throw new ModelsConfigError(
      `models.${id}.executor 指向未声明的执行器 "${raw.executor}"；先在 executors 里定义。`,
    );
  }
  if (!isNonEmptyString(raw.model)) {
    throw new ModelsConfigError(`models.${id}.model 必须是非空字符串。`);
  }
  const tier = raw.tier;
  if (tier !== undefined && !MODEL_TIERS.includes(tier as ModelTier)) {
    throw new ModelsConfigError(
      `models.${id}.tier 只能是 ${MODEL_TIERS.join(' / ')}。`,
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
  if (!isRecord(raw)) throw new ModelsConfigError(`profiles.${id} 必须是对象。`);
  const prefer = stringList(raw.prefer, `profiles.${id}.prefer`);
  for (const modelId of prefer) {
    if (!Object.hasOwn(models, modelId)) {
      throw new ModelsConfigError(
        `profiles.${id}.prefer 引用了未声明的模型 "${modelId}"；先在 models 里定义。`,
      );
    }
  }
  const profile: ModelProfile = { prefer };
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
  if (!isRecord(raw)) throw new ModelsConfigError('retry 必须是对象。');

  const maxAttempts = raw.maxAttempts;
  if (maxAttempts !== undefined) {
    if (typeof maxAttempts !== 'number' || !Number.isInteger(maxAttempts) || maxAttempts < 1) {
      throw new ModelsConfigError('retry.maxAttempts 必须是 ≥1 的整数。');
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
  if (!isRecord(raw)) throw new ModelsConfigError('roles 必须是对象。');
  const entries = Object.entries(raw);
  if (entries.length === 0) throw new ModelsConfigError('roles 必须是非空对象。');
  const roles: Record<string, string> = {};
  for (const [role, value] of entries) {
    if (!isNonEmptyString(role)) {
      throw new ModelsConfigError('roles 的角色名必须是非空字符串。');
    }
    if (!isNonEmptyString(value)) {
      throw new ModelsConfigError(`roles.${role} 必须是非空 profile 名。`);
    }
    if (!Object.hasOwn(profiles, value)) {
      throw new ModelsConfigError(
        `roles.${role} 引用了未声明的 profile "${value}"；先在 profiles 里定义。`,
      );
    }
    roles[role] = value;
  }
  return roles;
}

/** 解析并校验 `models.json`；任何结构问题抛 ModelsConfigError 并点名字段。 */
export function parseModelsConfig(text: string, sourcePath?: string): ModelsConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new ModelsConfigError(
      `配置不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      sourcePath,
    );
  }
  if (!isRecord(raw)) throw new ModelsConfigError('配置顶层必须是对象。', sourcePath);
  if (raw.schemaVersion !== 1) {
    throw new ModelsConfigError('schemaVersion 必须是 1。', sourcePath);
  }
  if (!isRecord(raw.executors) || Object.keys(raw.executors).length === 0) {
    throw new ModelsConfigError('executors 必须是非空对象。', sourcePath);
  }
  if (!isRecord(raw.models) || Object.keys(raw.models).length === 0) {
    throw new ModelsConfigError('models 必须是非空对象。', sourcePath);
  }
  if (!isRecord(raw.profiles) || Object.keys(raw.profiles).length === 0) {
    throw new ModelsConfigError('profiles 必须是非空对象。', sourcePath);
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
 * 把任务角色解析成 profile 名：显式 roles 映射优先，否则角色名即 profile 名。
 * 两者都没有时抛错，并同时列出已声明的 roles 与 profiles，便于修配置。
 */
export function resolveRoleProfile(config: ModelsConfig, role: string): string {
  const mapped = config.roles?.[role];
  if (mapped !== undefined) return mapped;
  if (Object.hasOwn(config.profiles, role)) return role;
  const roles = config.roles === undefined ? '' : Object.keys(config.roles).join(' / ');
  const profiles = Object.keys(config.profiles).join(' / ');
  throw new ModelsConfigError(
    `角色 "${role}" 没有对应的 profile：roles 里没有映射，profiles 里也没有同名项。roles：${roles || '未声明'}；profiles：${profiles}。`,
  );
}

/** 按 profile 解析候选模型顺序；profile 不存在时点名可用 profile。 */
export function resolveProfile(config: ModelsConfig, profile: string): string[] {
  const entry = config.profiles[profile];
  if (entry === undefined) {
    const known = Object.keys(config.profiles).join(' / ');
    throw new ModelsConfigError(`没有名为 "${profile}" 的 profile；已声明：${known}。`);
  }
  return [...entry.prefer];
}

export interface RenderedCommand {
  argv: string[];
  /** 投递到子进程 stdin 的文本；promptVia=arg 时为空串。 */
  stdin: string;
  executor: string;
  timeoutMs: number;
}

/**
 * 把 prompt 拼成一次调用。占位符缺失不影响：{dir}/{model}/{effort} 未出现就忽略，
 * prompt 默认走 stdin（换行安全），promptVia=arg 或显式 {prompt} 才进参数。
 */
export function renderCommand(
  config: ModelsConfig,
  modelId: string,
  prompt: string,
  options: { dir: string; receipt?: string },
): RenderedCommand {
  const model = config.models[modelId];
  if (model === undefined) throw new ModelsConfigError(`没有名为 "${modelId}" 的模型。`);
  const executor = config.executors[model.executor];
  if (executor === undefined) {
    throw new ModelsConfigError(`模型 "${modelId}" 引用了未声明的执行器 "${model.executor}"。`);
  }

  const needsEffort = executor.command.some((part) => part.includes('{effort}'));
  if (needsEffort && model.effort === undefined) {
    throw new ModelsConfigError(
      `模型 "${modelId}" 未声明 effort，但执行器 "${model.executor}" 的命令用到了 {effort}；补上 effort 或去掉该占位符。`,
    );
  }

  const needsReceipt = executor.command.some((part) => part.includes('{receipt}'));
  if (needsReceipt && options.receipt === undefined) {
    throw new ModelsConfigError(
      `模型 "${modelId}" 的执行器 "${model.executor}" 用到了 {receipt}，但本次派单没有回执路径；只读审核位需要在任务包层能解析出 receiptPath。`,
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
  };
}

export type FailureKind = 'quota' | 'auth' | 'other';

/** 只看输出文本：额度信号优先于登录信号（额度问题通常也带 401/403 字样）。 */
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

/** 取第一行命中的信号，便于台账里写「为什么判成额度不足」。 */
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
