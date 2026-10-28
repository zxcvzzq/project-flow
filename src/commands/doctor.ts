import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { DEFAULT_GATE_REPORT_RELATIVE, toPosixRelative, worktreeSnapshot } from '../core/gate.ts';
import { parseGateReportFact } from '../core/handoff.ts';
import { RUN_LOG_RELATIVE } from '../core/run-log.ts';
import { readKitVersion } from '../kit.ts';
import { loadFlowConfig, type FlowConfig } from '../core/config.ts';
import {
  FlowHomeError,
  operatorExperienceDir,
  operatorLedgerPath,
  resolveFlowHome,
} from '../core/home.ts';
import { findLedgerDefect, parseLedger } from '../core/lesson.ts';
import { syncIndex } from './index.ts';

export type DoctorStatus = 'ok' | 'warn' | 'fail';

export interface DoctorCheck {
  id: string;
  status: DoctorStatus;
  message: string;
  path?: string;
}

export interface DoctorSummary {
  ok: number;
  warn: number;
  fail: number;
}

/** 操作者 home / 经验库的只读状态；`--json` 顶层字段。 */
export interface DoctorHomeStatus {
  /** FLOW_HOME 解析出的绝对路径。 */
  path: string;
  /** `$FLOW_HOME/experience`。 */
  experienceDir: string;
  experienceDirExists: boolean;
  /** `$FLOW_HOME/experience/ledger.md`。 */
  ledger: string;
  ledgerExists: boolean;
  /** 已收录条数；台账缺失时为 0。 */
  entries: number;
}

export interface DoctorReport {
  ok: boolean;
  checks: DoctorCheck[];
  summary: DoctorSummary;
  home: DoctorHomeStatus;
}

export interface DoctorCheckIndex {
  /** 相对 --dir 的索引目录 */
  dir: string;
  /** 相对 --dir 的目标文件 */
  file: string;
}

export interface DoctorOptions {
  dir: string;
  fix?: boolean;
  checkIndex?: DoctorCheckIndex;
}

/** 用法/读取前置错误：由命令层转成 exit 2，不打印堆栈。 */
export class DoctorInputError extends Error {
  readonly path?: string;
  readonly hint: string;

  constructor(message: string, options: { path?: string; hint: string }) {
    super(message);
    this.name = 'DoctorInputError';
    this.path = options.path;
    this.hint = options.hint;
  }
}

const REQUIRED_DIRS = [
  'docs/engineering/tasks',
  'docs/engineering/evidence',
  'docs/engineering/ledger',
] as const;
const REVIEW_DIR = 'docs/engineering/review';

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function normalizeVersion(version: string): string {
  return version.trim().toLowerCase();
}

function countIndexRows(text: string): number {
  return text.split('\n').filter((line) => line.startsWith('| [')).length;
}

function checkConfig(root: string): { config: FlowConfig | null; check: DoctorCheck } {
  const path = join(root, '.flow.json');
  if (!existsSync(path)) {
    return {
      config: null,
      check: {
        id: 'D1',
        status: 'fail',
        message: '缺少 .flow.json（运行 flow scaffold 生成）',
        path,
      },
    };
  }
  // 坏 JSON / 缺字段 / 类型错抛 ConfigError，由命令层转 exit 2。
  const config = loadFlowConfig(root);
  return { config, check: { id: 'D1', status: 'ok', message: '配置可读', path } };
}

function checkKit(
  config: FlowConfig | null,
  root: string,
  configPath: string,
): DoctorCheck[] {
  if (config === null) {
    return [
      { id: 'D2', status: 'fail', message: '无法检查启动包：缺少 .flow.json' },
      { id: 'D3', status: 'warn', message: '无法比对启动包版本：缺少 .flow.json' },
    ];
  }

  const rawKitPath = config.kit.path;
  const kitDir = isAbsolute(rawKitPath) ? rawKitPath : resolve(root, rawKitPath);
  const versionFile = join(kitDir, '版本说明.md');

  if (!existsSync(kitDir)) {
    return [
      { id: 'D2', status: 'fail', message: '启动包目录不存在', path: kitDir },
      { id: 'D3', status: 'warn', message: '无法比对启动包版本：启动包目录不存在', path: kitDir },
    ];
  }
  if (!isDirectory(kitDir)) {
    return [
      { id: 'D2', status: 'fail', message: '启动包路径不是目录', path: kitDir },
      { id: 'D3', status: 'warn', message: '无法比对启动包版本：启动包路径不是目录', path: kitDir },
    ];
  }
  if (!existsSync(versionFile)) {
    return [
      { id: 'D2', status: 'fail', message: '启动包缺少 版本说明.md', path: versionFile },
      { id: 'D3', status: 'warn', message: '无法比对启动包版本：缺少 版本说明.md', path: versionFile },
    ];
  }

  let version: string | null;
  try {
    version = readKitVersion(kitDir);
  } catch (error) {
    const reason = errorMessage(error);
    return [
      {
        id: 'D2',
        status: 'fail',
        message: `版本说明.md 不可读：${reason}`,
        path: versionFile,
      },
      {
        id: 'D3',
        status: 'warn',
        message: `无法比对启动包版本：版本说明.md 不可读（${reason}）`,
        path: versionFile,
      },
    ];
  }
  if (version === null) {
    return [
      {
        id: 'D2',
        status: 'fail',
        message: '版本说明.md 里找不到 ## Vx.y 版本标题',
        path: versionFile,
      },
      {
        id: 'D3',
        status: 'warn',
        message: '无法比对启动包版本：版本说明.md 里没有版本标题',
        path: versionFile,
      },
    ];
  }

  const d2: DoctorCheck = {
    id: 'D2',
    status: 'ok',
    message: `启动包目录存在，版本说明可读（${version}）`,
    path: kitDir,
  };
  const recorded = config.kit.version;
  const d3: DoctorCheck =
    normalizeVersion(recorded) === normalizeVersion(version)
      ? {
          id: 'D3',
          status: 'ok',
          message: `启动包版本一致（${version}）`,
          path: configPath,
        }
      : {
          id: 'D3',
          status: 'warn',
          message: `启动包版本不一致：配置记录 ${recorded}，启动包为 ${version}（只警告，不自动改）`,
          path: configPath,
        };
  return [d2, d3];
}

function checkRequiredDirs(root: string, fix: boolean): DoctorCheck {
  const missing = REQUIRED_DIRS.filter((rel) => !isDirectory(join(root, rel)));
  if (missing.length === 0) {
    return {
      id: 'D4',
      status: 'ok',
      message: `工程目录齐全（${REQUIRED_DIRS.length}/${REQUIRED_DIRS.length}）`,
    };
  }

  const firstMissing = join(root, missing[0]);
  if (!fix) {
    return {
      id: 'D4',
      status: 'fail',
      message: `缺少工程目录：${missing.join('、')}（可加 --fix 创建空目录）`,
      path: firstMissing,
    };
  }

  const created: string[] = [];
  const failed: string[] = [];
  for (const rel of missing) {
    try {
      mkdirSync(join(root, rel), { recursive: true });
      if (isDirectory(join(root, rel))) created.push(rel);
      else failed.push(`${rel}（创建后仍不是目录）`);
    } catch (error) {
      failed.push(`${rel}（${errorMessage(error)}）`);
    }
  }

  if (failed.length > 0) {
    const createdText = created.length > 0 ? created.join('、') : '无';
    return {
      id: 'D4',
      status: 'fail',
      message: `创建工程目录失败：${failed.join('、')}；已创建：${createdText}`,
      path: firstMissing,
    };
  }
  return {
    id: 'D4',
    status: 'ok',
    message: `已创建缺失目录：${created.join('、')}`,
  };
}

function checkReviewDir(root: string): DoctorCheck {
  const review = join(root, REVIEW_DIR);
  if (isDirectory(review)) {
    return { id: 'D5', status: 'ok', message: '审查目录存在', path: review };
  }
  if (existsSync(review)) {
    return { id: 'D5', status: 'warn', message: '审查目录存在但不是目录', path: review };
  }
  return {
    id: 'D5',
    status: 'warn',
    message: '审查目录不存在（可选；--fix 不创建）',
    path: review,
  };
}

/**
 * D8：操作者 home 与跨项目经验库（只读；库缺失只 warn，不创建目录、不写文件）。
 * FLOW_HOME 非法由调用方转 DoctorInputError（退出码 2），并给出修法。
 */
function checkHome(): { home: DoctorHomeStatus; check: DoctorCheck } {
  const homePath = resolveFlowHome();
  const experienceDir = operatorExperienceDir(homePath);
  const ledger = operatorLedgerPath(homePath);
  const experienceDirExists = isDirectory(experienceDir);

  let ledgerExists = false;
  let entries = 0;
  let check: DoctorCheck;

  if (!existsSync(ledger)) {
    check = {
      id: 'D8',
      status: 'warn',
      message: experienceDirExists
        ? '操作者经验目录存在，但经验库未创建（首次 lesson add 时创建）'
        : '操作者经验库未创建（首次 lesson add 时创建）',
      path: ledger,
    };
  } else if (!isDirectory(ledger)) {
    try {
      if (!statSync(ledger).isFile()) {
        check = {
          id: 'D8',
          status: 'warn',
          message: '操作者经验库不是普通文件',
          path: ledger,
        };
        return {
          home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
          check,
        };
      }
    } catch {
      check = {
        id: 'D8',
        status: 'warn',
        message: '操作者经验库存在但无法读取',
        path: ledger,
      };
      return {
        home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
        check,
      };
    }

    ledgerExists = true;
    let text: string;
    try {
      text = readFileSync(ledger, 'utf8');
    } catch {
      check = {
        id: 'D8',
        status: 'warn',
        message: '操作者经验库存在但无法读取',
        path: ledger,
      };
      return {
        home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
        check,
      };
    }

    entries = parseLedger(text).length;
    const defect = findLedgerDefect(text);
    check =
      defect === undefined
        ? {
            id: 'D8',
            status: 'ok',
            message: `操作者经验库存在（${entries} 条）`,
            path: ledger,
          }
        : {
            id: 'D8',
            status: 'warn',
            message: `操作者经验库可能损坏：${defect}（按可解析条目计 ${entries} 条）`,
            path: ledger,
          };
  } else {
    check = {
      id: 'D8',
      status: 'warn',
      message: '操作者经验库路径是目录，不是文件',
      path: ledger,
    };
  }

  return {
    home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
    check,
  };
}

function checkIndexDrift(root: string, spec: DoctorCheckIndex): DoctorCheck {
  const indexDir = resolve(root, spec.dir);
  const filePath = resolve(root, spec.file);

  if (!isDirectory(indexDir)) {
    return {
      id: 'D6',
      status: 'fail',
      message: '索引目录不存在或不是目录',
      path: indexDir,
    };
  }
  if (isDirectory(filePath)) {
    return {
      id: 'D6',
      status: 'fail',
      message: '索引目标路径是目录，不是文件',
      path: filePath,
    };
  }

  let result: ReturnType<typeof syncIndex>;
  try {
    result = syncIndex(indexDir, filePath);
  } catch (error) {
    return {
      id: 'D6',
      status: 'fail',
      message: `无法比对索引：${errorMessage(error)}`,
      path: filePath,
    };
  }

  const rows = countIndexRows(result.text);
  if (!result.exists) {
    return {
      id: 'D6',
      status: 'fail',
      message: `索引目标文件不存在（应为 ${rows} 条）；用 flow index --write 生成`,
      path: filePath,
    };
  }
  if (result.changed) {
    return {
      id: 'D6',
      status: 'fail',
      message: `索引与目标文件不一致（应为 ${rows} 条）；用 flow index --write 更新`,
      path: filePath,
    };
  }
  return {
    id: 'D6',
    status: 'ok',
    message: `索引与目标文件一致（${rows} 条）`,
    path: filePath,
  };
}

function gitText(root: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error !== undefined || result.status !== 0) return null;
  return result.stdout ?? '';
}

/**
 * D7：最近一次 gate 报告是否仍对应当前 HEAD/工作区。
 * 只有存在 gate-latest.json 时才检查；没有报告不算失败（新项目还没跑过门禁）。
 */
function checkGateFreshness(root: string): DoctorCheck | null {
  const reportPath = join(root, DEFAULT_GATE_REPORT_RELATIVE);
  if (!existsSync(reportPath)) return null;

  let text: string;
  try {
    text = readFileSync(reportPath, 'utf8');
  } catch {
    return { id: 'D7', status: 'warn', message: '门禁报告存在但无法读取', path: reportPath };
  }

  const headText = gitText(root, ['rev-parse', 'HEAD']);
  const statusText = gitText(root, ['status', '--porcelain', '-uall']);
  if (headText === null || statusText === null) {
    return {
      id: 'D7',
      status: 'warn',
      message: '无法读取 git 状态，不能判断门禁报告是否适用',
      path: reportPath,
    };
  }
  const head = headText.trim();
  if (head === '') {
    return { id: 'D7', status: 'warn', message: 'HEAD 为空，不能判断门禁报告是否适用', path: reportPath };
  }

  const runLogRelative = toPosixRelative(root, join(root, RUN_LOG_RELATIVE));
  const snapshot = worktreeSnapshot(
    statusText,
    toPosixRelative(root, reportPath),
    runLogRelative,
  );
  const fact = parseGateReportFact(text, reportPath, {
    head,
    worktreeHash: snapshot.hash,
  });

  if (fact.status !== 'present') {
    return {
      id: 'D7',
      status: 'warn',
      message: '门禁报告无法解析或不可读，无法判断是否适用',
      path: reportPath,
    };
  }
  if (fact.applicability === 'stale') {
    return {
      id: 'D7',
      status: 'warn',
      message: '最近一次门禁已过期（报告 HEAD/工作区与当前不一致）',
      path: reportPath,
    };
  }
  if (fact.ok !== true) {
    return {
      id: 'D7',
      status: 'warn',
      message: '最近一次门禁未通过',
      path: reportPath,
    };
  }
  if (fact.applicability !== 'current') {
    return {
      id: 'D7',
      status: 'warn',
      message: '无法判断门禁报告是否对应当前代码',
      path: reportPath,
    };
  }
  return {
    id: 'D7',
    status: 'ok',
    message: '最近一次门禁与当前代码一致',
    path: reportPath,
  };
}

function summarize(checks: DoctorCheck[]): DoctorSummary {
  const summary: DoctorSummary = { ok: 0, warn: 0, fail: 0 };
  for (const check of checks) summary[check.status] += 1;
  return summary;
}

/**
 * 只读自检：配置、启动包路径/版本、目录约定、可选索引漂移。
 * `--fix` 只创建缺失的三个工程目录，不写文件、不建 review、不修版本。
 */
export function doctor(options: DoctorOptions): DoctorReport {
  const root = resolve(options.dir);
  if (!existsSync(root)) {
    throw new DoctorInputError(`项目目录不存在：${root}`, {
      path: root,
      hint: '用 --dir 指向存在的项目目录，或省略 --dir 使用当前目录。',
    });
  }
  if (!isDirectory(root)) {
    throw new DoctorInputError(`--dir 不是目录：${root}`, {
      path: root,
      hint: '用 --dir 指向项目目录，而不是文件。',
    });
  }

  const { config, check: configCheck } = checkConfig(root);
  const configPath = join(root, '.flow.json');
  let homeCheck: ReturnType<typeof checkHome>;
  try {
    homeCheck = checkHome();
  } catch (error) {
    if (error instanceof FlowHomeError) {
      throw new DoctorInputError(`FLOW_HOME 不可用：${error.message}`, {
        hint: error.hint,
      });
    }
    throw error;
  }
  const checks: DoctorCheck[] = [
    configCheck,
    ...checkKit(config, root, configPath),
    checkRequiredDirs(root, options.fix === true),
    checkReviewDir(root),
    homeCheck.check,
  ];
  const gateFreshness = checkGateFreshness(root);
  if (gateFreshness !== null) checks.push(gateFreshness);
  if (options.checkIndex !== undefined) {
    checks.push(checkIndexDrift(root, options.checkIndex));
  }

  const summary = summarize(checks);
  return { ok: summary.fail === 0, checks, summary, home: homeCheck.home };
}

/** 人类可读输出；与 `--json` 使用同一份 checks/summary。 */
export function renderDoctor(report: DoctorReport): string[] {
  const lines = report.checks.map((check) => {
    const location = check.path === undefined ? '' : `（${check.path}）`;
    return `[${check.status}] ${check.id} ${check.message}${location}`;
  });
  const { ok, warn, fail } = report.summary;
  lines.push(`ok=${ok} warn=${warn} fail=${fail}`);
  return lines;
}
