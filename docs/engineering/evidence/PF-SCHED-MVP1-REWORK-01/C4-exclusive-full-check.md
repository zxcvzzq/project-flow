# C4 OP-008 独占完整 npm run check 证据（含首次失败与隔离复跑）

- 候选提交 D：`8f275ef6feecef9e51e68499ea1faf73c0189e1a`（tree `a62d958ff9c4f51ad3e8123654dc9ca33dd9758b`），HEAD 与 S_REWORK 的 diff 仅本任务实现/测试/证据。
- 全量命令：`/usr/bin/time -p npm run check`（脚本为 `npm run typecheck && npm test`，其中 `npm test` = `node --test tests/*.test.ts`）。
- 环境：8 核 macOS；运行目录 `.worktrees/pf-sched-mvp1-rework-01`；工作树 tracked clean（仅有本任务未跟踪证据文件）。

## 1. 采样与 lane 协调记录

- `C4-pre-ps-aborted-contended.log`：第一次准备全量前 pre `ps` 采样发现外部 KIE worktree `npm run test`（PID 84720 → 84807 sh -c vitest run … → 84808/92057 vitest，cwd `…/KIE/.worktrees/gate-a8-2-final3`）。按 OP-008 **未启动**全量，改等 lead 清场。该采样仅作停跑依据。
- lead 发 `LANE_CLEAR / RUN_FULLCHECK` 后重新做 `C4-pre-ps-attempt1-failed.log`（相关测试/检查进程 NONE）并启动 attempt 1。
- attempt 1 期间 `C4-mid-ps-attempt1-failed.log` 25 次采样；期间 grep `vitest|npm run test|flow gate --formal` 均无外部测试 lane（KIE 只剩长期 dev server / esbuild / llm-stub 等非测试进程）；`C4-post-ps-attempt1-failed.log` 相关测试进程 NONE。
- attempt 2 前 `C4-pre-ps.log`：相关进程 grep 仅命中采样 shell 自身命令行（1 行，同为 `C4-pre-ps` 脚本自身）；无任何 `npm run check/test`、`node --test`、`vitest`、`tsc`、`flow gate` 测试进程。
- attempt 2 期间 `C4-mid-ps.log` 23 次采样（00:07:28 → 00:14:50 每 20s）；`vitest|npm run test|flow gate --formal` 匹配 0；所有 `npm run check`/`node --test` 均为本轮进程树（31935 bash → 31936 `/usr/bin/time -p npm run check` → 31942/31943 npm/子进程）。
- attempt 2 后 `C4-post-ps.log`：除采样 shell 自身外，相关测试进程 0。

## 2. attempt 1 真实 exit 1（保留原件）

- 日志：`C4-full-check-attempt1-failed.log`；退出码：`C4-full-check-attempt1-failed.exit` = **1**
- 摘要：`tests 2846 / pass 2845 / fail 1 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 514172.6435`；`real 515.44 / user 1815.12 / sys 582.33`
- 唯一失败：`tests/deepseek-calibration-gate.test.ts:2887` `C7 R3 low-level HTTPS callback boundary ...`（30138.07ms）——其子 driver 报 `driver exit 1: callback-driver-abort:absent:callback-not-reached:absent`，为该测试内置 `CALLBACK_TIMEOUT_MS = 30000` 在高并发全量负载下的回调超时；与本任务写集（仅 scheduler.ts + 两份 scheduler 测试）无关。

## 3. 失败隔离复跑（flake 判定）

命令（每次独立进程）：
`node --test --test-name-pattern='C7 R3 low-level HTTPS callback boundary' tests/deepseek-calibration-gate.test.ts`

- 首次隔离复跑：exit 0，1 pass，test 759.308ms（`C4-failure-triage-isolated-c7-r3.log`）。
- 追加 3 次（每个 `C4-flake-isolated-run-N.full.log` 头含 command/started/exit 原件，`C4-flake-isolated-run-N.exit` 单独存 exit）：run1 exit 0（test 940.091ms / duration 1072.61ms）；run2 exit 0（test 912.079ms / duration 1036.78ms）；run3 exit 0（test 1016.257ms / duration 1136.21ms）。
- 写集证据：`git diff --name-only 00253a705f4f28a06f9212d241ee5809f871a442..HEAD -- tests/deepseek-calibration-gate.test.ts` 为空（0 字节）；`git diff --name-status --no-renames S_REWORK..D` 仅 `M src/core/scheduler.ts`、`M tests/scheduler-core.test.ts`、`M tests/scheduler-e2e.test.ts` 与新增本任务证据文件。
- lead 确认该失败测试在隔离下稳定绿后，重新授权一次全量。

## 4. attempt 2 独占完整 npm run check：真实 exit 0

- 日志：`C4-full-check.log`（头：`# full check attempt 2 launched at 2026-12-25T00:07:08+0800 on HEAD 8f275ef6…`）
- 退出码原件：`C4-full-check.exit` = **0**
- 摘要：`tests 2846 / suites 0 / pass 2846 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 461538.661083`；`real 462.78 / user 1788.36 / sys 560.29`
- 该次采样为唯一一次有效独占全量样本（pre/mid/post 见上）；attempt 1 失败原件按 OP-008 保留，不掩盖。

## 结论

C4 满足：lead 清场后在 D=8f275ef6… 上按 OP-008 完成 pre/mid/post ps 采样，确认零外部并发测试后独占运行 `/usr/bin/time -p npm run check`，attempt 2 取得真实 exit 0（2846/2846 pass，0 fail/cancel/skip）。