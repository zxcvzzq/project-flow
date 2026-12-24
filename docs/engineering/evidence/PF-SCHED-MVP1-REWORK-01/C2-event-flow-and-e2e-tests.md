# C2 真实事件流与 CLI 多轮回归测试完整性证据

修改的测试文件：`tests/scheduler-core.test.ts`、`tests/scheduler-e2e.test.ts`。

## 零人工改写 state 伪造可达性

- 删除旧测试 `C3 route audit changes requested always escalates planner until maxReworkRounds forces lead` 中人工构造的 `atCap = { ...atCap, tasks: { ...atCap.tasks, a1: { ...atCap.tasks.a1!, reworkRound: 2 } } }`（原第 958 行），改为真实 reducer + router 事件序列。
- 在 `tests/scheduler-core.test.ts` 与 `tests/scheduler-e2e.test.ts` 中检索 `reworkRound`：全部出现均为断言的读取值（`assert.equal(...reworkRound, n)`），不存在任何对 `reworkRound` 的赋值、对象展开改写或 state 伪造。仓库内 `reworkRound` 的写入点只有 `src/core/scheduler.ts:948`（初始化 0）与 `src/core/scheduler.ts:1652`（本次修复的 `+= 1`）。
- 旧 `mechanicalRetryCount` 伪装上限的既有测试与本缺陷无关，未改动、未用于论证 F-01。

## 判据覆盖对照（①–⑤）

| 判据点 | 测试 |
|---|---|
| ① 真实 CHANGES_REQUESTED → escalation_opened(target:planner) → escalation_resolved(supply_rework_package + 非空 reworkBatchId) 后 reworkRound 0→1 | core: `C2/F-01 real audit CHANGES_REQUESTED event flow increments reworkRound and reaches the cap without state forgery`（`driveAuditDelivered()` 真实 reducer 序列 `task_claimed/dispatch_started/audit_delivered` → `routeSchedulerFeedback` → `escalation_opened` → `escalation_resolved`）；e2e: `C2/F-01 real CLI rework flow ...`（真实 CLI `sched init/enqueue/tick/escalate/status` + 离线 mock bridge） |
| ② 连续 2 轮正式返修（0→1→2）后第 3 次 CHANGES_REQUESTED（不改内部状态）→ lead / escalated_lead / rework_cap_reached | core 同一测试继续 `task_claimed/dispatch_started/audit_delivered` 第二轮真实事件并断言 `routeSchedulerFeedback` 返回 `routeTarget:'lead'`, `nextTaskStatus:'escalated_lead'`, `escalation.target:'lead'`, `escalation.trigger:'rework_cap_reached'`，并断言 routing 不修改 state 字节（`JSON.stringify(s)` snapshot 相同）；e2e 同一测试用 `tick` 驱动第 2、3 轮并断言 openEscalations 中 A1 无 planner、有 lead + `rework_cap_reached` |
| ③ 非 supply 的 6 种 resolution 以及 supply 缺/空白 reworkBatchId 均不递增 | core: `C2/F-01 non-supply resolutions and missing or blank reworkBatchId never increment reworkRound`（manual_override、fix_auth_and_resume、update_approval_and_plan、topup_budget_and_resume、adopt_and_close、cancel_task；缺省 reworkBatchId→仍 rework_pending 但 reworkRound 0；`'   '`→仍 rework_pending 但 reworkRound 0；`''`→INVALID_EVENT 且 reworkRound 0）；e2e: `C2/F-01 CLI non-supply resolutions never increment reworkRound`（六种 CLI escalate 均 exit 0、reworkRound 0、任务状态符合预期）与 `C2/F-01 CLI supply_rework_package with missing or blank reworkBatchId does not increment reworkRound`（缺省→exit 0/rework_pending/reworkRound 0 且下一轮 tick 回到 escalated_planner；空白串→CLI `INVALID_ARGUMENTS` exit 2、stateVersion 不变、reworkRound 0） |
| ④ 同一 escalation_resolved 重放严格幂等、不二次递增 | core: `C2/F-01 replaying the same escalation_resolved eventId and payload keeps reworkRound unchanged`（`applySchedulerEvent(once, event) === once`（引用相等）、reworkRound 1；同 eventId 改 payload→`EVENT_CONFLICT` 且 reworkRound 仍 1）；e2e: 第一次 escalate 后用相同参数再次 `sched escalate` → exit 0、`alreadyResolved:true`、stateVersion 不变、reworkRound 1；journal 中首轮仅一条 `escalation_resolved`（全程恰 2 条对应 2 轮） |
| ⑤ maxReworkRounds=2（默认）与 0 双边界 | core: 默认 2 的 ② 测试；`C2/F-01 maxReworkRounds=0 rejects the first CHANGES_REQUESTED at the cap in a real audit flow`（`driveAuditDelivered({ maxReworkRounds: 0 })` 后首次 CHANGES_REQUESTED → lead/escalated_lead/rework_cap_reached）；e2e: `C2/F-01 CLI --max-rework=0 rejects the first CHANGES_REQUESTED at the cap`（`sched init --max-rework=0` 输出 config.maxReworkRounds=0，首次 tick 直接 escalated_lead + rework_cap_reached，无 planner escalation，reworkRound 0） |

## 覆盖细节与辅助

- `tests/scheduler-core.test.ts` 新增本地辅助 `auditChangesRequestedFeedback`、`openPlannerReworkEscalation`；`driveAuditDelivered(config)` 现在接收配置以验证 `maxReworkRounds=0`；真实流程全部经 `applySchedulerEvent` / `routeSchedulerFeedback` 序列。
- `tests/scheduler-e2e.test.ts` 新增本地辅助 `escalateEnv`、`statusTaskOf`、`openPlannerEscalationOf`；全部为真实子进程 CLI `node src/cli.ts sched init|enqueue|tick|escalate|status`，离线 mock bridge（临时 git 仓库 + 本地 Node mock），无网络/真实模型。
- CLI 测试断言 `status.tasks` 的 `reworkRound`（`taskStateSummary` 暴露字段，只读投影）与 journal replay（`replayOf(env).tasks.A1?.reworkRound === 2`）。

## 测试执行结果

- 修复前：`C1-red-directed-tests.log` 中上述 core 新测试与 e2e 新测试均真实失败（exit 1）。
- 修复后：`C1-green-directed-tests.log` 中 `tests 83 / pass 83 / fail 0 / cancelled 0 / skipped 0`，exit 0。
- 完整 15 份守卫回归见 `C3-directed-and-guard.log`（`tests 431 / pass 431 / fail 0`，exit 0）。