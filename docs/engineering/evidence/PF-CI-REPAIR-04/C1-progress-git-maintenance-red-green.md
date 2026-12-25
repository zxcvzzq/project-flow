---
title: "PF-CI-REPAIR-04 C1：tests/progress.test.ts 禁用本地 git 自动维护（先红后绿 + 5 轮连跑）"
doc_type: evidence
status: READY_FOR_REVIEW
owner: builder-ci-repair-04
last_verified: 2026-12-25
verified_against: ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e
---

# C1 证据 · tests/progress.test.ts 禁用本地 git 自动维护（零弱化 snapshotTree）

- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04`
- 基线：`S_CI4 = ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`（`HEAD^{tree} = 46a916709352ed07ebe1b75a92e9704f91c4eab3`），开工时 clean、detached HEAD
- 改动文件：`tests/progress.test.ts`（唯一代码改动；无其它 src/配置改动）

## 代码改动（只做根因禁用 + 回归，不动快照）

- 第 44 行 `GIT_ARGS` 追加最高优先级覆盖参数：`'-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0'`。
- 新增文件内极小 helper `initGitRepo(dir)`（第 181 行）：`git(dir, ['init', '-q'])` 后立即写 3 项本地配置：`maintenance.auto=false`、`maintenance.autoDetach=false`、`gc.auto=0`。
- 3 处临时 git 仓库初始化点（第 919、937、1359 行）统一改为 `initGitRepo(dir)`；随后 `git add -A` 与 `[...GIT_ARGS, 'commit', ...]` 自动带上 `-c` 覆盖参数。
- 新增定向回归用例（第 1383 行）`C1: temporary git fixtures disable background maintenance while snapshotTree still covers .git internals`：断言 `git config --local --get` 精确返回 `maintenance.auto=false` / `maintenance.autoDetach=false` / `gc.auto=0`；断言无 `.git/objects/maintenance.lock` 与 `.git/gc.pid`；向 `.git/` 写入探针文件 `.git/pf-ci4-probe` 后 `snapshotTree(dir)` 摘要立即变化（证明快照未跳过 `.git/**`）。
- **零弱化**：`snapshotTree(root)`（第 156 行）函数体一字未改 —— 未跳过 `.git`，未过滤 `.lock`，仍递归 `readdirSync` + `lstatSync` + sha256。

## 先红（未修复 `S_CI4` 上只追加回归断言）

命令（cwd=worktree）：`/usr/bin/time -p node --test tests/progress.test.ts`

- 时间：2026-12-25T10:14:29+0800
- exit code：**1**（`logs/C1-progress-red.exitcode`）
- 关键输出：`tests 47 / pass 46 / fail 1 / cancelled 0 / skipped 0`，`real 25.01`
- 失败即新增回归：`AssertionError [ERR_ASSERTION]: git config --local --get maintenance.auto:`（`1 !== 0`；缺键 `git config --get` 返回 1，`tests/progress.test.ts:1384` → `git` helper 第 177 行）
- 归档：`logs/C1-progress-red.log`、`logs/C1-progress-red.exitcode`

## 后绿（补齐 `initGitRepo` 本地配置 + `GIT_ARGS` -c 覆盖）

命令（cwd=worktree）：`/usr/bin/time -p node --test tests/progress.test.ts`

- 时间：2026-12-25T10:15:01+0800
- exit code：**0**（`logs/C1-progress-green.exitcode`）
- 关键输出：`tests 47 / pass 47 / fail 0 / cancelled 0 / skipped 0`，`real 25.21`
- 归档：`logs/C1-progress-green.log`、`logs/C1-progress-green.exitcode`

## 连续 5 轮 0 抖动

命令（cwd=worktree，逐轮独立进程）：`for i in 1 2 3 4 5; do /usr/bin/time -p node --test tests/progress.test.ts; done`（每轮独立记录 exit code 与日志）

| 轮次 | 时间 (+0800) | exit | tests | pass | fail | cancelled | skipped | real (s) |
|---|---|---|---|---|---|---|---|---|
| 1 | 10:15:26 | 0 | 47 | 47 | 0 | 0 | 0 | 25.15 |
| 2 | 10:15:51 | 0 | 47 | 47 | 0 | 0 | 0 | 25.20 |
| 3 | 10:16:16 | 0 | 47 | 47 | 0 | 0 | 0 | 25.28 |
| 4 | 10:17:06 | 0 | 47 | 47 | 0 | 0 | 0 | 25.27 |
| 5 | 10:17:31 | 0 | 47 | 47 | 0 | 0 | 0 | 25.25 |

- 每轮日志：`logs/C1-progress-repeat-<n>.log` 与 `logs/C1-progress-repeat-<n>.exitcode`（n = 1..5，均为完整原始日志）。
- 说明：repeat-4 首次启动时因工具会话本身 120s 的等待上限被中断（非测试失败）；随后未改动任何文件重新完整执行 repeat-4，取得真实 exit 0 并归档该完整日志。前 3 轮完整日志与重跑的 repeat-4、repeat-5 均为独立进程、真实 exit 0。

## 备注

- 上游 macOS CI 的 `.git/objects/maintenance.lock` 竞态本身具随机性，本地无法复现同一竞态；本地先红以“未修复夹具的本地 git 配置回归断言确定性失败（exit 1）”作为可重复证据，修复后同断言确定性转绿。
