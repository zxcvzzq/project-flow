# C2 · 可信三源开工/运行中信号与显式 CLI

## 实现

- 新增 `src/core/active-runs.ts`：导出 `ACTIVE_RUNS_SCHEMA_VERSION`、`ACTIVE_RUNS_DIRNAME`、`DEFAULT_ACTIVE_TTL_MINUTES=120`、`MAX_ACTIVE_TTL_MINUTES=480`、`ActiveRunRecord/Entry/Projection`、`ActiveRunsError`、`activeRunsLedgerPath`、`parseActiveRunsLedgerText`、`recordActiveRunStart`、`recordActiveRunStop`、`readActiveRuns`。
  - JSONL 事件形状：start `{schemaVersion:1,kind:'start',runId,taskId,role,runner,sessionRef,startedAt,expiresAt,pid,note?}`；stop `{schemaVersion:1,kind:'stop',runId,taskId,stoppedAt,reason,note?}`；`runner ∈ {dsh-subagent,manual,external}`，`reason ∈ {delivered,aborted,superseded,failed}`。
  - 存储位于 `$FLOW_HOME/active-runs/<projectKey>.jsonl`（projectKey 复用 `runnerLedgerPaths` 的 clone key）；写入用 `withLock(<file>.lock)` + `writeFileAtomic`，绝不写进 git 工作树，绝不写 `agent-runs.jsonl`。
  - `recordActiveRunStart` 强制校验任务包存在且为常规非符号链接文件、role、runner、非空 sessionRef、TTL 1..480（默认 120）、pid/now 时间戳；非强制重复 start 抛 `ACTIVE_RUN_EXISTS`（exit 1）；`--force` 先追加 `superseded` stop 再追加新 start。
  - `recordActiveRunStop` 可关闭所有未关闭 marker（含 TTL 已过期的，避免操作者无法收口）；无 active 时抛 `NO_ACTIVE_RUN`（exit 1）。
  - `parseActiveRunsLedgerText(text, observedAt?)` 只在显式 `observedAt` 时按 `expiresAt <= observedAt` 归入 expired；无 observedAt 不读墙钟。
- 新增 `src/commands/active-runs.ts`：导出 `TASK_ACTIVE_USAGE` 与 `runTaskActive(argv)`，实现 `start|stop|list`；`--json` 单行 stdout、stderr 为空；用法/校验错误 exit 2；冲突 exit 1；`list` 严格只读。
- `src/cli.ts` 最小接线：import、`TASK_USAGE` 追加 `TASK_ACTIVE_USAGE`、`runTaskCommand` 增加 `case 'active': return runTaskActive(rest);`，以及 JSON 错误 usage 回退；既有命令零改动。
- `flow progress` 聚合三源（`src/core/progress.ts` + `src/commands/progress.ts`）：
  1. 仓内 `docs/engineering/evidence/agent-runs.jsonl` + PF-EFF-04 外部 `$FLOW_HOME/runner-ledger/projects/<key>/docs/engineering/evidence/agent-runs.jsonl`（跨账本按 taskId/runId/attempt 去重，open attempt 计入 `in_progress`，来源 `agent_runs`，`activeRunStartedAt`/`activeRunSessionRef` 取 startedAt/queuedAt 与 sessionRef）；
  2. `$FLOW_HOME/active-runs/<projectKey>.jsonl` 显式标记（来源 `active_marker`，reason `active_run_marker`）；
  3. 可选 `--sched-state-dir` 只读扫描 `claims/*.claim.json`（校验 schemaVersion/claimId/taskId/acquiredAt/leaseExpiresAt；来源 `sched_claim`，sessionRef=claimId）。
  - 优先级 agent_runs > active_marker > sched_claim；收到回执或审查单自动退出 `in_progress`（任务投影字段置 null）；显式 `--now` 过期时降级为 ready/pending 并输出 `active_run_expired` / `sched_claim_expired` 诊断；省略 `--now` 不读时钟、重复运行字节完全一致；`--sched-state-dir` 缺失/不安全仅输出诊断不阻塞主投影。
  - CLI 新标志 `--now=<ISO>`、`--sched-state-dir=<dir>`（`src/commands/progress.ts` 的 VALUE_FLAGS / usage / BuildProgressOptions）。

## 测试与证据

- 新增 `tests/active-runs.test.ts` 14 个离线测试（parse start/stop/非法行、observedAt TTL、CLI start/list/stop JSON 单行与空 stderr、list 零写盘、git 工作树零污染、重复/--force/无 active、参数校验 exit 2、TTL 默认/上限 480、list --now 过期、progress 集成、core start/stop/read、非法 FLOW_HOME、help/错参、双任务并行与 --run-id 停止）。
- `node --test tests/progress.test.ts tests/active-runs.test.ts` → **exit 0**，`tests 60 / pass 60 / fail 0`（`logs/green-root.log`）；基线树同命令先红 exit 1（`logs/red-root.log`）。
- 定向根仓回归 `tests 159 / pass 159 / fail 0` exit 0（`logs/targeted-root.log`、`logs/targeted-root.exit`）。
- 3 个 V2/C2 进度用例（active marker、sched claim、外部 agent-runs 去重）在 `tests/progress.test.ts` 中通过。
