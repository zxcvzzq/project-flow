# C3 可观测边界与直接调用者检查

## D0 复现与 D2 行为（同一 no-estimate writable reviewer fixture）

在 `/private/tmp/pf-rework-c3-d0`（D0=`7ecb548` 的 `git archive` 只读副本）与 `/private/tmp/pf-rework-c3-d2`（当前 D2 工作树 rsync 副本）分别追加同一诊断测试，fixture 为 `buildFixture({ reviewerReadOnly: false, reviewerEstimatePrimary: null })`（无 estimate，reviewer executor 未声明 readOnly），通过真实 CLI 走 `dual-seat run --plan ... --models ... --json`，fake executor 事件日志统计启动次数。

- D0：`logs/c3-d0-repro.stdout.log`（manifest `manifests/c3-d0-repro.json`，测试运行 exit 0，tests/pass 1/1）记录 `REWORK01_C3_DIAG`：CLI exit `0`、`ok:true`、`payloadStatus:completed`、`stateStatus:completed`、`reviewerStartedEvents:1`、`builderStartedEvents:1`、`eventSeats:["builder","reviewer"]`、`reviewerRunId` 非 null、`reviewerResultExists:true`。即 D0 确实以 exit0 completed 执行了 writable reviewer。
- D2：`logs/c3-d2-repro.stdout.log`（manifest `manifests/c3-d2-repro.json`，1/1）记录：CLI exit `1`、`ok:false`、`payloadStatus:failed`、`errorCode:reviewer_readonly_gate`、`stateStatus:failed`、`statePhase:reviewer`、`stateCode:reviewer_readonly_gate`、`stateMessage:"reviewer runTask threw: Resolved candidate \"reviewer-model\" is not read-only for role \"auditor\"."`、`reviewerRunId:null`、`reviewerStartedEvents:0`、`builderStartedEvents:1`、`eventSeats:["builder"]`、`reviewerResultExists:false`。
- 语义选择：采用既有兼容路径（`runTask` 抛 `RunInputError`，dual-seat 既有 catch 文本映射 `/not read-only/i` → `reviewer_readonly_gate`，exit 1、state failed phase=reviewer），没有改 dual-seat 预检或错误码。结果保证 writable reviewer 绝不执行、不得 completed；builder 在双席顺序中已先运行（events 仅 builder 1 行），reviewer 启动 0 次且无 `reviewer-result.json`。

## 共享 runTask 的直接调用者（只读检查）

`grep -rn "runTask(" src`（`manifests/callers-grep.json`，exit 0，输出 `logs/callers-grep.stdout.log`）仅命中：`src/cli.ts:1069`、`src/cli.ts:1386`、`src/commands/dual-seat.ts:614`、`src/commands/dual-seat.ts:742` 及定义 `src/commands/run.ts:615`。

| 调用者 | 位置与路径 | 只读检查结论 |
|---|---|---|
| `flow run`（前景） | `src/cli.ts:1069` → `runTask`（真实运行或 `--dry-run`） | no-estimate writable auditor/reviewer 在 `runTask` 最终候选守卫抛 `RunInputError`，在 ledger/attempt/spawn 前；CLI 输出输入错误 exit 2 无 stack，executor marker 不存在、agentRuns/quota ledger 均不存在。测试 `tests/run.test.ts:1941-1967`（auditor/reviewer 各一遍）与 `:1969-1996`（混合池 readOnly 首位也不启动）覆盖。有 estimate 原行为保留（`:1005-1052`、`:1070-1087`）。 |
| `flow model explain`（dryRun） | `src/cli.ts:1386` → `runTask({dryRun:true, policy:'shadow'})` | 守卫在 dry-run 输出前抛错，同类配置 exit 2、含 `not read-only for role` 与角色/alias 文本、无 marker/ledger；不会把 writable review 配置当成功选择。测试 `tests/run.test.ts:2026-2049` 覆盖 auditor/reviewer；全 readOnly 正向 `:1998-2024` 保持 exit0。 |
| `flow dual-seat run` reviewer 席 | `src/commands/dual-seat.ts:742` → `runTask`；错误映射 `:750-755` | 见上 D2 复现：exit1、failed phase=reviewer、code=reviewer_readonly_gate、reviewer events 0、reviewer-result 不存在；`tests/dual-seat.test.ts:1037-1059` 与 `:1079-1111` 覆盖 auditor/reviewer 及混合顺序池。builder 席 `:614` 为可写 builder 角色，不受 review 守卫影响。 |
| `flow dispatch` | 无 `runTask` 调用（上述 grep 未命中） | 只生成派单提示，不启动 executor；不经过本只读守卫也不产生 attempt/ledger。 |
| `flow run --managed`（独立路径，未改） | `src/cli.ts:1043` → `acceptManagedRun`（`src/commands/managed-job.ts:587`） | 静态只读检查 `managed-job.ts`：`:671` chain 取自 estimate 或 `['cmd-primary']`，plan 的 `cmd` 取自 `input.cmd`（`:713`），`spawnExecutor`（`:933-958`）以 `/bin/sh -c plan.cmd` 在 worktree 启动；该文件内未检索到 role/auditor/reviewer/readOnly 配置校验，也不读取 `models.json`/executor 配置。**Findings**：managed 路径不执行共享 `runTask` 候选守卫，若以 auditor/reviewer 任务走 `--managed --cmd`，可启动任意命令，存在同型（甚至更宽的）review 隔离缺口。任务书明确本包不改此路径，故仅记录、不扩张修复；建议另派后续任务为 managed 增加基于 task.role 的只读策略或明确限制/合同，并交人工复核。 |

## 边界

本修复只在配置/角色能力层保证 review-role 候选的 executor 声明 `readOnly:true`；不是 OS 沙箱、进程/文件系统隔离、身份签名或网络限制；`flow run --managed`、真实模型/宿主行为仍未在本包验证。
