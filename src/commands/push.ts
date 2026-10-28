/**
 * `flow push` 命令层：默认推送护栏的校验、一次性令牌、调用 git push、写运行台账。
 *
 * 校验顺序（与任务包 P1 一致，先环境后参数）：
 * 1. 不是 git 仓库 / 读不到 HEAD / 读不到工作区状态 → 2；
 * 2. 工作区不干净 → 1；
 * 3. 最近闸门缺失/无法解析/未通过/不适用当前 HEAD 与工作区 → 1；
 * 4. `--review` 与 `--now` 同给 → 2；
 * 5. 两者都没给 → 1；
 * 6. `--now` 的 `--reason` 为空（或 `--reason` 没配 `--now`）→ 2；
 * 7. `--review` 文件不存在/不可读 → 2；没有 `- as_of：` 或 as_of 不匹配 HEAD → 1。
 *
 * 执行：写 `<git-dir>/flow-push-token`（0600，`<HEAD> <epoch>`，TTL 300s）→ `git push`
 * （`--` 之后参数原样透传）→ 无论成败 finally 删令牌。`--dry-run` 只校验并打印命令。
 *
 * 定位是**默认安全护栏，不是硬保证**：`--no-verify`、未安装 hook、其他工作树、
 * `core.hooksPath`、远端无保护都能绕开。
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  tailText,
  toPosixRelative,
  worktreeSnapshot,
} from '../core/gate.ts';
import { parseGateReportFact } from '../core/handoff.ts';
import type { HandoffGateComparison, HandoffGateFact } from '../core/handoff.ts';
import {
  PUSH_TOKEN_FILE,
  PUSH_TOKEN_TTL_SECONDS,
  buildPushToken,
} from '../core/hook.ts';
import { parseReviewAsOf, reviewAsOfMatches, shortSha } from '../core/push.ts';
import { RUN_LOG_RELATIVE, createRunId, detectActor } from '../core/run-log.ts';
import type { RunLogRecord } from '../core/run-log.ts';
import { VERSION } from '../version.ts';
import { RunLogInputError, appendRunRecord } from './run-log.ts';

/** `flow push` 的所有拒绝/错误：`exitCode` 决定 1（护栏拒绝）或 2（用法/读取/环境）。 */
export class PushInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;
  readonly exitCode: 1 | 2;

  constructor(message: string, hint: string, exitCode: 1 | 2, path?: string) {
    super(message);
    this.name = 'PushInputError';
    this.hint = hint;
    this.path = path;
    this.exitCode = exitCode;
  }
}

export interface PushOptions {
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
  /** `--dir`；默认当前目录（应是仓库根，至少是仓库内目录）。 */
  dir?: string;
  /** `--review=<文件>`；与 `now` 二选一。 */
  reviewPath?: string;
  /** `--now`：显式跳过复核，但必须给 `--reason`。 */
  now: boolean;
  /** `--now` 的理由，会进运行台账 argv 留痕。 */
  reason?: string;
  /** `--dry-run`：只校验并打印将执行的命令。 */
  dryRun: boolean;
  /** `--` 之后的 git push 参数，原样透传。 */
  passThrough: readonly string[];
  /** `--json` 时捕获 git 输出，避免污染 stdout 的单对象契约。 */
  captureGitOutput: boolean;
}

export interface PushRunLogResult {
  written: boolean;
  path?: string;
  warning?: string;
}

export interface PushResult {
  dryRun: boolean;
  ok: boolean;
  mode: 'now' | 'review';
  head: string;
  gitDir: string;
  tokenPath: string;
  token: 'written' | 'skipped' | 'removed';
  argv: string[];
  command: string[];
  cwd: string;
  runId: string;
  durationMs: number;
  /** dry-run 为 null；否则为 git 的退出码（被信号终止时按 1 处理）。 */
  gitExitCode: number | null;
  runLog: PushRunLogResult;
  /** `--review` 时复核包里的 as_of；`--now` 时不出现。 */
  reviewAsOf?: string;
  /** `--now` 的理由（原样进 argv，同时在结果里回显）。 */
  reason?: string;
  stdoutTail?: string;
  stderrTail?: string;
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const raw = dir ?? '.';
  const absolute = isAbsolute(raw) ? raw : resolve(cwd, raw);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new PushInputError(
        '项目目录不存在。',
        '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
        2,
        absolute,
      );
    }
    throw new PushInputError('无法读取项目目录。', '确认目录权限后重试。', 2, absolute);
  }
  if (!stats.isDirectory()) {
    throw new PushInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', 2, absolute);
  }
  return absolute;
}

/** git 读取：失败返回 null；成功返回原文（可能为空串）。 */
function gitOutput(dir: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0) return null;
  return result.stdout ?? '';
}

function gitLine(dir: string, args: readonly string[]): string | null {
  const text = gitOutput(dir, args);
  if (text === null) return null;
  const trimmed = text.trim();
  return trimmed === '' ? null : trimmed;
}

/** 读最近闸门报告并转成事实；缺报告/坏报告不抛异常，由调用方决定退出码。 */
function readGateFact(path: string, current: HandoffGateComparison): HandoffGateFact {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { path, status: 'missing' };
    return { path, status: 'unreadable' };
  }
  return parseGateReportFact(text, path, current);
}

/** 闸门必须“通过且对当前 HEAD + 工作区哈希适用”，否则拒绝推送。 */
function requireCurrentGate(dir: string, current: HandoffGateComparison): void {
  const reportPath = join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  const fact = readGateFact(reportPath, current);
  const hint =
    '先跑 flow gate（人工确认）再推送；--now 只跳过复核，不能替代 gate 通过。';
  switch (fact.status) {
    case 'missing':
      throw new PushInputError(
        '最近闸门报告不存在。',
        `${hint}报告路径：${reportPath}`,
        1,
        reportPath,
      );
    case 'unreadable':
      throw new PushInputError('最近闸门报告无法读取。', hint, 1, reportPath);
    case 'invalid':
      throw new PushInputError('最近闸门报告无法解析。', hint, 1, reportPath);
    case 'present': {
      if (fact.ok !== true) {
        throw new PushInputError(
          `最近闸门未通过（${fact.stepCount ?? 0} 步，失败 ${fact.failedSteps?.length ?? 0} 步）。`,
          hint,
          1,
          reportPath,
        );
      }
      if (fact.applicability !== 'current') {
        const detail =
          fact.applicability === 'stale'
            ? `报告 HEAD ${shortSha(fact.reportHead ?? '')}、当前 ${shortSha(current.head)}` +
              (fact.worktreeChanged === true ? '，工作区也已变化' : '')
            : '旧报告未绑定 HEAD/工作区哈希，无法判断适用性';
        throw new PushInputError(
          `最近闸门已不适用于当前代码（${detail}）。`,
          `重跑 gate 后再推送；${hint}`,
          1,
          reportPath,
        );
      }
      return;
    }
  }
}

/** 读复核包里的 `as_of` 并校验它匹配当前 HEAD（完整或前缀）。 */
function requireReviewAsOf(cwd: string, reviewPath: string, head: string): string {
  const absolute = isAbsolute(reviewPath) ? reviewPath : resolve(cwd, reviewPath);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new PushInputError('复核包不存在。', '确认 --review 路径；用 flow review --out 生成复核包。', 2, absolute);
    }
    throw new PushInputError('无法读取复核包。', '确认文件权限后重试。', 2, absolute);
  }
  if (!stats.isFile()) {
    throw new PushInputError('复核包不是普通文件。', '--review 指向文件，不是目录。', 2, absolute);
  }

  let text: string;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new PushInputError(
      `读取复核包失败${code === undefined ? '' : `（${code}）`}。`,
      '确认文件可读后重试。',
      2,
      absolute,
    );
  }

  const asOf = parseReviewAsOf(text);
  if (asOf === null) {
    throw new PushInputError(
      '复核包里没有 `- as_of：` 行。',
      '用 flow review --out=<文件> 生成复核包；手写时补一行 `- as_of：<HEAD>`。',
      1,
      absolute,
    );
  }
  if (!reviewAsOfMatches(head, asOf)) {
    throw new PushInputError(
      `复核包的 as_of（${asOf}）与当前 HEAD（${shortSha(head)}）不一致。`,
      '重新生成复核包再推送；复核包建议写到 .scratch/ 等被 .gitignore 忽略的路径——提交它会改变 HEAD，让 as_of 立刻过期。',
      1,
      absolute,
    );
  }
  return asOf;
}

/**
 * 执行 `flow push`；所有校验通过才写令牌并调用 git。
 * `--dry-run` 不写令牌、不推送、不写运行台账。
 */
export function push(options: PushOptions): PushResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const gitDir = gitLine(dir, ['rev-parse', '--absolute-git-dir']);
  if (gitDir === null) {
    throw new PushInputError(
      '当前目录不是 git 仓库，无法推送。',
      '在 git 仓库根运行，或用 --dir 指向仓库；worktree 也支持。',
      2,
      dir,
    );
  }
  const head = gitLine(dir, ['rev-parse', 'HEAD']);
  if (head === null) {
    throw new PushInputError(
      '无法读取当前 HEAD（仓库可能还没有提交）。',
      '先做第一次提交，再跑 gate 与 flow push。',
      2,
      dir,
    );
  }
  const statusText = gitOutput(dir, ['status', '--porcelain', '-uall']);
  if (statusText === null) {
    throw new PushInputError(
      '无法读取工作区状态。',
      '确认 git status 可用后重试。',
      2,
      dir,
    );
  }

  // 与 gate 同一口径：排除本地产物（闸门报告、运行台账）后判“是否干净”。
  const snapshot = worktreeSnapshot(
    statusText,
    toPosixRelative(dir, join(dir, DEFAULT_GATE_REPORT_RELATIVE)),
    toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE)),
  );
  if (snapshot.dirty) {
    const count = snapshot.status.split('\n').filter((line) => line.trim() !== '').length;
    throw new PushInputError(
      `工作区不干净（${count} 项改动），拒绝推送。`,
      '先提交或撤销改动；gate-latest.json 与 runs.jsonl 属于本地产物，已按 gate 同一口径排除。',
      1,
      dir,
    );
  }

  const current: HandoffGateComparison = { head, worktreeHash: snapshot.hash };
  requireCurrentGate(dir, current);

  if (options.reviewPath !== undefined && options.now) {
    throw new PushInputError(
      '--review 与 --now 不能同时使用。',
      '要么给复核包（--review=<文件>），要么显式 --now --reason="理由" 留痕。',
      2,
    );
  }
  if (options.reviewPath === undefined && !options.now) {
    throw new PushInputError(
      '缺少推送依据：--review=<复核包> 或 --now --reason="理由"。',
      '默认要求复核包；确实跳过时用 --now --reason 说明，理由会写进运行台账。',
      1,
    );
  }
  if (options.now) {
    if ((options.reason ?? '').trim() === '') {
      throw new PushInputError(
        '--now 需要非空 --reason 说明为什么跳过复核。',
        '例如 --now --reason="reviewer 已口头确认，本次只推文档"。',
        2,
      );
    }
  } else if (options.reason !== undefined) {
    throw new PushInputError(
      '--reason 只能和 --now 一起使用。',
      '走 --review 时不需要理由；确需跳过复核请用 --now --reason。',
      2,
    );
  }

  const reviewAsOf =
    options.reviewPath === undefined
      ? undefined
      : requireReviewAsOf(options.cwd, options.reviewPath, head);
  const mode: 'now' | 'review' = options.now ? 'now' : 'review';

  const tokenPath = join(gitDir, PUSH_TOKEN_FILE);
  const command = ['git', 'push', ...options.passThrough];
  const runId = process.env.FLOW_RUN_ID ?? createRunId();
  const argv = process.argv.slice(2);

  if (options.dryRun) {
    return {
      dryRun: true,
      ok: true,
      mode,
      head,
      gitDir,
      tokenPath,
      token: 'skipped',
      argv,
      command,
      cwd: dir,
      runId,
      durationMs: 0,
      gitExitCode: null,
      runLog: { written: false },
      ...(reviewAsOf === undefined ? {} : { reviewAsOf }),
      ...(options.now && options.reason !== undefined ? { reason: options.reason } : {}),
    };
  }

  try {
    writeFileSync(tokenPath, buildPushToken(head), { encoding: 'utf8', mode: 0o600 });
    chmodSync(tokenPath, 0o600);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    rmSync(tokenPath, { force: true });
    throw new PushInputError(
      `写入推送令牌失败${code === undefined ? '' : `（${code}）`}。`,
      '确认 git 目录可写后重试；本次未调用 git push。',
      2,
      tokenPath,
    );
  }

  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  let gitExitCode: number | null = null;
  let stdout = '';
  let stderr = '';
  let spawnError: Error | undefined;
  try {
    if (options.captureGitOutput) {
      const result = spawnSync('git', command.slice(1), {
        cwd: dir,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
      if (result.error !== undefined) {
        spawnError = result.error;
      } else {
        gitExitCode = result.status;
        stdout = result.stdout ?? '';
        stderr = result.stderr ?? '';
      }
    } else {
      const result = spawnSync('git', command.slice(1), {
        cwd: dir,
        stdio: 'inherit',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
      if (result.error !== undefined) spawnError = result.error;
      else gitExitCode = result.status;
    }
  } finally {
    // 成功/失败/信号终止都清令牌；最坏情况是进程被 SIGKILL（令牌最多留 TTL 300s）。
    rmSync(tokenPath, { force: true });
  }

  const durationMs = Math.max(0, Date.now() - startedMs);
  if (spawnError !== undefined) {
    throw new PushInputError(
      `无法执行 git push：${spawnError.message}`,
      '确认 git 可用后重试；令牌已清理，本次未推送。',
      2,
      dir,
    );
  }

  const effectiveExitCode = gitExitCode ?? 1;
  const ok = effectiveExitCode === 0;
  const runLog = appendPushRunRecord(dir, {
    runId,
    startedAt,
    argv,
    head,
    worktreeHash: snapshot.hash,
    ok,
    durationMs,
  });

  return {
    dryRun: false,
    ok,
    mode,
    head,
    gitDir,
    tokenPath,
    token: 'removed',
    argv,
    command,
    cwd: dir,
    runId,
    durationMs,
    gitExitCode: effectiveExitCode,
    runLog,
    ...(reviewAsOf === undefined ? {} : { reviewAsOf }),
    ...(options.now && options.reason !== undefined ? { reason: options.reason } : {}),
    ...(options.captureGitOutput
      ? { stdoutTail: tailText(stdout), stderrTail: tailText(stderr) }
      : {}),
  };
}

/** 追加 command=push 的运行记录；写失败只警告，不改变 git 的退出码语义。 */
function appendPushRunRecord(
  dir: string,
  fact: {
    runId: string;
    startedAt: string;
    argv: string[];
    head: string;
    worktreeHash: string;
    ok: boolean;
    durationMs: number;
  },
): PushRunLogResult {
  const actor = detectActor();
  const record: RunLogRecord = {
    schemaVersion: 1,
    runId: fact.runId,
    ts: fact.startedAt,
    command: 'push',
    argv: fact.argv,
    cwd: process.cwd(),
    actor: actor.actor,
    ci: actor.ci,
    head: fact.head,
    worktreeHash: fact.worktreeHash,
    worktreeDirty: false,
    configHash: null,
    ok: fact.ok,
    durationMs: fact.durationMs,
    steps: [],
    toolVersion: VERSION,
  };
  try {
    appendRunRecord(dir, record);
    return { written: true, path: join(dir, RUN_LOG_RELATIVE) };
  } catch (error) {
    const message =
      error instanceof RunLogInputError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
    return { written: false, warning: message };
  }
}

/** 人类可读的 dry-run 预览行。 */
export function renderPushDryRun(result: PushResult): string[] {
  const modeText =
    result.mode === 'now'
      ? `--now（跳过复核${result.reason === undefined ? '' : `：${result.reason}`}）`
      : `--review（复核包 as_of=${result.reviewAsOf ?? '?'} 匹配当前 HEAD）`;
  return [
    'dry-run：只校验，不写令牌、不推送、不追加 runs.jsonl。',
    `模式：${modeText}`,
    `HEAD：${result.head}`,
    `令牌（不会写入）：${result.tokenPath}（TTL ${PUSH_TOKEN_TTL_SECONDS}s）`,
    `将执行：${result.command.join(' ')}（cwd：${result.cwd}）`,
  ];
}

/** 人类可读的推送结果摘要；git 自身输出已直接透传到终端。 */
export function renderPushResult(result: PushResult): string {
  if (result.ok) {
    return `push：git push 成功（exit 0，${result.durationMs}ms）；令牌已清理。`;
  }
  return `push：git push 失败（exit ${result.gitExitCode ?? '未知'}）；令牌已清理，退出码原样返回。`;
}
