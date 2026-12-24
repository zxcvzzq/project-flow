# C3 — 独立 F-01 探针：reducer 事件流 + 真实 CLI 多轮链路全边界

- 探针由本审计独立编写（不复制 builder 测试断言；探针脚本存 `scripts/probe-reducer.mjs`、`scripts/probe-cli.mjs`、`scripts/cli-bridge.cjs`）。
- 在被审干净 D_REWORK 树（HEAD `4a51fbb99c2a4a442c55e30032ccdd53fc455804`，tree `a52bffb95c268752163c25b3eef44650d98b2114`）上运行，未改仓库文件。
- 结论：**C3 满足**（reducer 69/69 checks、CLI 81/81 checks，两个进程 exit 0）。

## 1. reducer / 事件流探针

命令：`node /private/tmp/pf-rework-audit/probe-reducer.mjs <D_REWORK-root>`（原件 `scripts/probe-reducer.mjs`）。
真实调用 `applySchedulerEvent`、`routeSchedulerFeedback`（均在 D 源码上 import），构造 B1 builder + A1 auditor（readOnly、dependsOn B1、auditTargets B1）真实事件序列（batch_enqueued → claimed/dispatch_started → builder_delivered → mechanical_check_passed → auditor claimed → audit_delivered(CHANGES_REQUESTED) → 路由 → escalation_opened → escalation_resolved…），未人工改写任何 `reworkRound`。

结果（`logs/C3-reducer-probe.log`，`logs/C3-reducer-probe.exit` = **0**，69 checks passed）：

| 边界 | 实测 |
|---|---|
| maxReworkRounds=2 主链 | 第 1 次 CHANGES_REQUESTED → routeTarget=planner、nextTaskStatus=escalated_planner、trigger=audit_changes_requested_needs_rework_package、round 0；supply_rework_package + reworkBatchId 后 round 1、status rework_pending。第 2 次同链路后 round 2。第 3 次 CHANGES_REQUESTED（round=2）→ routeTarget=lead、nextTaskStatus=escalated_lead、trigger=rework_cap_reached、target=lead、hints=[manual_override,cancel_task]；应用 escalation_opened 后 A1.status=escalated_lead 且 round 仍 2 |
| 同 eventId 重放 | `applySchedulerEvent(state, sameEvent) === state`（同引用），stateVersion=10 不变、round 仍 1；无二次递增 |
| 同 eventId 异 payload | `EVENT_CONFLICT`，state 不被修改；已 resolved 的 escalation 用新 eventId 再解决 → `INVALID_TRANSITION`，round 仍 1 |
| 非 supply 6 类 | manual_override / fix_auth_and_resume / update_approval_and_plan / topup_budget_and_resume / adopt_and_close / cancel_task 解决 escalation 后 round 均 0（并核对状态 admitted/completed/cancelled）；已 round=1 再 manual_override 仍为 1 |
| supply 缺/空白 reworkBatchId | 缺省 → status rework_pending、round 0；`'   '` → status rework_pending、round 0；`''` → `INVALID_EVENT` 且 state 不变（round 0） |
| maxReworkRounds=0 | 首次 CHANGES_REQUESTED 即 routeTarget=lead、escalated_lead、trigger=rework_cap_reached、round 0；escalation_opened 后 status escalated_lead |
| 正确任务隔离 | 两对 B1/A1 + B2/A2 均 escalated_planner；只解决 A1 → A1 round 1，A2 round 0 且其 escalation 仍 open，B1/B2 round 0 |
| 纯函数 | 各阶段调用前后输入 state JSON 字节不变（Q 两条） |

## 2. 真实 CLI 探针（init / enqueue / tick / escalate / status）

命令：`node /private/tmp/pf-rework-audit/probe-cli.mjs <D_REWORK-root>`（`scripts/probe-cli.mjs` + `scripts/cli-bridge.cjs`，该 bridge 仅用于探针：在临时 git 仓库里写 receipt/commit 作为 builder delivery，auditor 回执结论 CHANGES_REQUESTED；非产品代码/测试）。每次运行都新建临时 repo、task package（B1 builder、A1 read-only auditor dependsOn B1）、plan、manifest、models、state-dir，真实调用 `flow sched init/enqueue/tick --backend=bridge-command/escalate/status --json`。

结果（`logs/C3-cli-probe.log`，`logs/C3-cli-probe.exit` = **0**，81 checks passed）：

| 边界 | 实测 |
|---|---|
| 主链（maxReworkRounds=2 默认） | init/enqueue exit 0；tick1 exit 1（ESCALATION_OPENED，A1=escalated_planner，round 0，target planner trigger audit_changes_requested_needs_rework_package）；escalate supply(rw-cli-1) exit 0 → A1=rework_pending，round 1；同参重复 escalate exit 0 且 alreadyResolved=true、stateVersion=11 不变、round 1；tick2 exit 1 → escalated_planner，round 1；escalate supply(rw-cli-2) → round 2；tick3 exit 1 → A1=escalated_lead、round 2、open escalation target=lead trigger=rework_cap_reached、无 planner open；随后 manual_override → round 2、admitted |
| `--max-rework=0` | init exit 0；tick1 exit 1 → A1=escalated_lead、round 0、open target=lead trigger=rework_cap_reached |
| CLI 非 supply 6 类 | 每个独立 fixture：tick1 exit 1（planner）→ escalate 对应 code exit 0 → round 0；状态 manual_override/fix_auth_and_resume/update_approval_and_plan/topup_budget_and_resume=admitted、adopt_and_close=completed、cancel_task=cancelled |
| CLI supply 缺省 reworkBatchId | escalate exit 0 → round 0、status rework_pending、stateVersion 仅 +1 |
| CLI supply 空白 / 空 reworkBatchId | escalate exit 2，error.code=`INVALID_ARGUMENTS`（`resolution.reworkBatchId must be a non-empty string when present`），stateVersion 不变、round 0、仍 escalated_planner、open escalation 1 条 |

探针夹具开发中曾出现两次夹具自伤（缺 `docs/engineering/tasks` 目录；builder 探针回执缺「先红/后绿」被机械检查拒绝），均已修正探针夹具（非产品问题）后全量通过；日志为最终一次完整结果。

## 3. 交叉一致性

- reducer 事件流与真实 CLI 两入口对 reworkRound 递增、非 supply/缺 id 不增、重放幂等、max=0 首拒、max=2 第 3 次拒绝的观测完全一致。
- builder 自测和 D 树先红/后绿只作背景；本审计未使用其断言代码或结果代替上述独立探针。

## 4. 结论

真实事件流下 reworkRound 0→1→2、第 3 次 CHANGES_REQUESTED 命中 lead + `rework_cap_reached` 可达；非 supply、缺/空白 batchId 不递增；同 eventId 重放与 CLI 重复 escalate 幂等；maxReworkRounds=0 首拒；正确任务隔离且输入不变。**C3 满足**。
