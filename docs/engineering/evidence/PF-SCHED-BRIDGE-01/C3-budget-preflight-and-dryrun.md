# C3 证据 · 入队预检、预算生命周期与 dry-run 零副作用

任务：PF-SCHED-BRIDGE-01；实现：`src/commands/scheduler-exec.ts`。

## 实现事实

- `runEnqueuePreflightChecks` 复用并只读调用：`sha256Bytes`（原始 planPath 字节）与 `extractTaskRefsFromPlanText`（计划引用的 task 必须被 taskIds 覆盖）；`parsePlannerIntakeSnapshot` + `projectPlannerIntake`（若给 intakeSnapshotPath，要求 state=ready）；`gitHeadOf`/git cat-file 与 git status（setupCommit 存在、task/book 无未提交漂移）；`validateTaskFile` + `mergeTaskPreflightFrozenInputs` / `isSafeFrozenInputPath` + `preflightTaskPackage`（逐任务 report.ok）；以及审计对覆盖（builder/ops 均有 read_only:true 的 auditor/reviewer 且 depends_on_steps 包含目标）。函数不打印 stdout。
- `executeScheduledDispatch`：
  - `dryRun === true` 在任何预算/提示词/后端动作前返回 `{status:"dry_run"}`；零工作树、零预算预占、零子进程、零 outbox/prompt 写盘。
  - auditor/reviewer 在任何副作用前调用 `assertAllAuditorsReadOnly`，失败返回 status=blocked 且不启动 syntheticRunner/子进程。
  - 显式 `budgetLedger` + `budgetApprovalRef` 时顺序：`resolveRunBudget` → `reserveRunBudgetAttempt(ledger, runBudgetRequestId(dispatchId,1), 1)`；失败立即返回 `status:"budget_denied"` 且不写 prompt/outbox、不启动进程。随后后端在 try/finally 内执行，`settleRunBudgetAttempt` 总在 finally 调用；异常/失败/未完成按 `completed:false` 无 usage 最坏结算（真实异常先结算后重抛）。
  - 后端分发：cli-run-task 复用 `buildDispatchPrompt`（写 `<stateDir>/prompts/<dispatchId>.md`）与 `runTask`（不在 models.json 之外伪造 agent-runs.jsonl，quota 由 runTask 切候选、auth 立即停）；bridge-command 写 prompt 后 `runBridgeCommand`（sync→completed，async accepted→async_pending，blocked→blocked）；manual-bridge 写 prompt 后 `writeManualBridgeOutbox` 返回 manual_outbox；synthetic-fixture 必须显式 syntheticRunner，否则抛 BRIDGE_EXEC_FAILED。

## 对应测试与结果（全部离线）

- 31/31 通过（exit 0）：`logs/green-targeted.txt`。
- 覆盖：预检正例五项全绿；plan hash 不符/计划引用未覆盖/可写 auditor/depends_on 缺失/未提交漂移负例；dry-run 无 stateDir、无预算变化、无 sentinel；manual-bridge 写 prompt/outbox 且无 agent-runs.jsonl；bridge-command sync 完成；预算 reserve 拒绝不启动且 ledger 字节不变；执行异常后 active=null、settlement.charged=60 最坏结算；cli-run-task quota 切第二候选成功、auth 第一候选即停且不调用第二候选；可写 auditor 在 synthetic 调用前 blocked；synthetic 缺 runner fail-closed。
- 预算生命周期实现直接复用 `src/commands/run-budget.ts` 的 `resolveRunBudget`/`reserveRunBudgetAttempt`/`settleRunBudgetAttempt` 与 `runBudgetRequestId`。

## 红线自检

- dry-run 无副作用；预算 reserve 在所有后端副作用之前；异常先最坏 settle。
- 未调用真实模型/网络/DSH 宿主；没有伪造 `agent-runs.jsonl`。
