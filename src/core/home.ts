/**
 * 操作者 home（FLOW_HOME）解析：纯函数，只算路径。
 *
 * 优先级：
 * 1. 显式 `FLOW_HOME`（允许开头 `~` 展开成当前用户 home）；
 * 2. 未设置时 `os.homedir()/.project-flow`。
 *
 * 解析阶段不创建目录、不读文件、不写文件；空值/相对路径/无法展开的 `~user`
 * 用 `FlowHomeError` 表达，由命令层映射退出码 2，并点名变量 `FLOW_HOME`。
 */

import { homedir } from 'node:os';
import { isAbsolute, join, normalize, resolve } from 'node:path';

export const FLOW_HOME_ENV = 'FLOW_HOME';
export const DEFAULT_FLOW_HOME_DIRNAME = '.project-flow';
export const EXPERIENCE_DIRNAME = 'experience';
export const OPERATOR_LEDGER_FILENAME = 'ledger.md';

/** FLOW_HOME 不可用：命令层应映射退出码 2，stderr 点名变量给修法。 */
export class FlowHomeError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'FlowHomeError';
    this.hint = hint;
  }
}

function homeHint(): string {
  return `把 FLOW_HOME 设为绝对路径（如 export FLOW_HOME=$HOME/.project-flow），或删除该变量使用默认目录。`;
}

function expandTilde(raw: string, home: string): string {
  if (raw === '~') return home;
  if (raw.startsWith('~/') || raw.startsWith('~\\')) return join(home, raw.slice(2));
  if (raw.startsWith('~')) {
    throw new FlowHomeError(
      `${FLOW_HOME_ENV} 只支持开头的 ~/ 展开，不支持 ~user：${raw}`,
      homeHint(),
    );
  }
  return raw;
}

export interface FlowHomeOptions {
  /** 注入环境变量，默认 process.env；测试用。 */
  env?: Record<string, string | undefined>;
  /** 注入 home 目录函数，默认 os.homedir；测试用。 */
  homeDir?: () => string;
}

/**
 * 解析操作者 home 的绝对路径。
 *
 * 显式 FLOW_HOME 优先；未设置时用 `<homedir>/.project-flow`。
 * 空值/相对路径/`~user` 抛 FlowHomeError；不做任何文件系统操作。
 */
export function resolveFlowHome(options: FlowHomeOptions = {}): string {
  const env = options.env ?? process.env;
  const homeDir = options.homeDir ?? homedir;
  const rawValue = env[FLOW_HOME_ENV];

  if (rawValue === undefined) {
    const home = homeDir();
    if (home.trim() === '') {
      throw new FlowHomeError(
        `无法解析 ${FLOW_HOME_ENV}：用户 home 目录为空，且未显式设置 ${FLOW_HOME_ENV}。`,
        homeHint(),
      );
    }
    return normalize(join(home, DEFAULT_FLOW_HOME_DIRNAME));
  }

  const raw = rawValue.trim();
  if (raw === '') {
    throw new FlowHomeError(
      `${FLOW_HOME_ENV} 为空：请设置为绝对路径，或删除该变量使用默认目录。`,
      homeHint(),
    );
  }

  const expanded = normalize(expandTilde(raw, homeDir()));
  if (!isAbsolute(expanded)) {
    throw new FlowHomeError(
      `${FLOW_HOME_ENV} 必须是绝对路径，当前是相对路径：${rawValue}`,
      homeHint(),
    );
  }
  // 去掉末尾多余分隔符；绝对路径下 resolve 不依赖 cwd，仍是纯路径计算。
  return resolve(expanded);
}

/** 操作者经验目录：`$FLOW_HOME/experience`。 */
export function operatorExperienceDir(flowHome: string): string {
  return join(flowHome, EXPERIENCE_DIRNAME);
}

/** 操作者经验台账：`$FLOW_HOME/experience/ledger.md`。 */
export function operatorLedgerPath(flowHome: string): string {
  return join(operatorExperienceDir(flowHome), OPERATOR_LEDGER_FILENAME);
}
