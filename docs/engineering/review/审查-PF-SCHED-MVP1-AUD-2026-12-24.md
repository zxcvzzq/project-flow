---
title: "审查-PF-SCHED-MVP1-AUD-2026-12-24 · 调度器 MVP-1 整批独立审计 lead 裁决（CHANGES_REQUESTED）"
doc_type: review
status: CHANGES_REQUESTED
owner: lead
last_verified: 2026-12-24
verified_against: 9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df
---

# 审查 · PF-SCHED-MVP1-AUD lead 裁决（2026-12-24）

## 结论

- 采纳独立只读审计 `PF-SCHED-MVP1-AUD` 的 **CHANGES_REQUESTED**：C1/C2/C4/C5/C6/C7 成立，**C3 not met**。
- 唯一阻断是 **F-01（P1）**：`reworkRound` 在真实事件流中从未递增，`maxReworkRounds = 2` 的上限永不可达，`rework_cap_reached -> escalated_lead` 分支不可达；不能用人工改状态的单测当作运行时硬闸。
- 因此 `D_SCHED = 9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df` 暂不采纳、不合 main、不 gate、不 push；调度器 MVP-1 先返修再送审。
- 独立审计确认其余部分通过：四包先红后绿、C2 29/29、C4 41/41、C5 31/31 与 15 份守卫 424/424、typecheck/docs:check、干净 D 树 OP-008 独占全量 2839/2839 exit 0；119 变更全在 allowed。

## 绑定与证据

- D_SCHED=`9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df`（tree `cb450992542801842c0bc2ec3d496ed5169d5a55`），S_W2=`a779647123f40052b034c78adc4ef287ac2bbb3b`，S=`a4d4fd12587f3dc79acca049d9c86b40494d1a41`。
- 审计回执：`docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md`；证据：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/`（含 F-01 探针）。
- Audit receipt 机械复核：`check-return --base=a779647... --json` exit 0，errors 0，仅 1 条 CR-12 回执自引用 warning（约定内）。
- 已记 lead 裁决：`PF-SCHED-CORE-01` 的 additive `mechanicalCheckPassed?: boolean` 接受；`PF-SCHED-CLI-01` 四项（audit_accepted adoption escalation/级联 adopt_and_close、多审计目标 targetCommit 取最后且为 MVP-1 limitation、tick 检查 OP-008 full-check.lock、eventId/model/resolvedEscalationIds 字段超集）接受。详见 `.scratch/next-phase-20261224/lead/LEAD-DECISION-*.md`。

## F-01 裁决与返修方向

- 接受 F-01；**`reworkRound` 的递增语义定为：仅在 reducer 处理 `escalation_resolved` 且 resolution.code === `supply_rework_package` 且 `reworkBatchId` 非空时递增一次（幂等），对非 supply/无 reworkBatchId 的解决不增加**；上限检查保持发生在 `CHANGES_REQUESTED` 路由处。
- 语义：`maxReworkRounds=2` 允许 2 轮正式返修；第 3 次 `CHANGES_REQUESTED` 在 `reworkRound=2` 时返回 `rework_cap_reached` 并转 `escalated_lead`。`maxReworkRounds=0` 首次即拒绝返修。
- 返修保持最小写集：`src/core/scheduler.ts`、`tests/scheduler-core.test.ts`、`tests/scheduler-e2e.test.ts`、本返修证据目录和回执；若必须改合同/其他文件先停报 lead。
- 由 planner 起草成对 `PF-SCHED-MVP1-REWORK-01`（builder）与 `PF-SCHED-MVP1-REWORK-01-AUD`（独立只读），新 setup 分支从 `D_SCHED` 建立并追加冻结任务文件；builder 修完先红后绿 + 真事件流（经 CLI/事件，不得人工改状态）e2e，再交新的独立只读审计。

## 限制

- 真实外部模型/网络/DSH 宿主与 OS 级沙箱未验证（审计 limitation）；本记录不替代返修后的独立审计与 gate。
