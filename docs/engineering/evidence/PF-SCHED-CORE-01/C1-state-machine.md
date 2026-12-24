# C1 证据 · 纯状态机、配置边界、入队图校验与重放

- 任务：PF-SCHED-CORE-01 / builder-sched-core-01
- 冻结合同：docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md §3.1
- 实现：`src/core/scheduler.ts`

## 已实现的合同导出（行号）

- 常量与默认配置：`SCHED_SCHEMA_VERSION`/`SCHED_ENQUEUE_KIND`/`SCHED_ESCALATION_KIND`/`DEFAULT_SCHED_CONFIG`（15-27），`activePolls` 固定 `0`，`maxParallelBuildersCap=4`。
- 类型：状态/批次/角色/入队 manifest/descriptor/claim/task state/escalation/event/state 全量导出（29-255）。`SchedulerTaskState` 增加可选 `mechanicalCheckPassed?: boolean` 以保存机械预检通过事实（没有修改既有合同字段语义）。
- 错误类与 14 个稳定错误码：`SchedulerCoreError`/`SchedulerCoreErrorCode`（257-284）。
- `normalizeSchedulerConfig`（443）：默认 2/2/2/1/1800000/0；整数与范围校验；越界/非整数/activePolls!=0 抛 `INVALID_CONFIG`。
- `parseEnqueueManifest`（538）：schemaVersion/kind、64 位小写 hex approvedPlanSha256、40 位小写 hex setupCommit、安全相对 planPath/intakeSnapshotPath、去重非空 taskIds、非空 auditPairs 与去重 targetTaskIds。
- `validateBatchGraphAndCoverage`（627）：悬空依赖/审计 pair 未知引用/审计任务缺少 dependsOn 目标抛 `DANGLING_DEPENDENCY`；`NON_READONLY_AUDITOR` 同时拦截任务声明和 pair 指向非只读审计；未覆盖 builder/ops 抛 `UNCOVERED_AUDIT_TARGET`；确定性 Kahn 拓扑在环时抛 `DAG_CYCLE`。
- `createInitialSchedulerState`（913）、`applySchedulerEvent`（1287）、`replaySchedulerEvents`（1766）。
- 事件账本校验：payload canonical JSON 的 sha256 摘要写入 `appliedEventIds`；相同 eventId 同摘要幂等返回原状态，不同摘要抛 `EVENT_CONFLICT`；`seq===stateVersion+1` 与 `stateVersion===seq` 违例抛 `EVENT_SEQ_MISMATCH`；每次成功事件深拷贝输入后只改副本，原始状态与冻结输入不变。
- 24 种 `SchedulerEventType` 全部分支；非法迁移（如 `audit_delivered` 经 `task_completed` 直接 completed、`task_completed` 在未经过 lead adoption/机械预检时）抛 `INVALID_TRANSITION`。
- 机械重试计数在 `mechanical_check_failed` 自增，未超 `maxMechanicalRetries` 回 `rework_pending`，超过转 `escalated_lead`；`escalation_resolved` 与 `validateEscalationResolution` 共用同一结果表，`topup_budget_and_resume`/`manual_override` 清空 exhaustedModels。
- `replaySchedulerEvents` 从首个 `scheduler_initialized` payload 取 repoDir/projectKey/config，逐事件 apply；相同输入两次重放字节完全一致，并与顺序 apply 一致。

## 测试与结果（tests/scheduler-core.test.ts）

覆盖 C1 的独立离线测试：212、235、262、270、295、305、315、328、343、389、403、413、430、449、472、503、515、553、591、1033、1050 行。

- 50 个 scheduler-core 测试全绿：50 tests / 50 pass / 0 fail，exit 0。
- 聚合定向回归（scheduler-core + glob + models + run-continue）：128 tests / 128 pass / 0 fail，exit 0。
- 原始日志：`red-scheduler-core.log`（先红 EXIT:1）、`green-scheduler-core.log`（转绿 EXIT:0）、`targeted-tests.log`。

## 负例摘要

- manifest：非法 hex 大小写/长度、绝对路径、`..` 越界、通配符 planPath、空/重复 taskIds、空 auditPairs 全部 `INVALID_MANIFEST`。
- 图：环、悬空依赖、未覆盖目标、可写审计任务、审计未 dependsOn 目标分别断言错误码。
- reducer：seq 跳跃、stateVersion 与 seq 不等、不同 payload 复用 eventId、`UNKNOWN_TASK`、非法 auditConclusion、非法状态迁移全部抛错且不改变原状态。

## 复现命令

```bash
node --test tests/scheduler-core.test.ts
node --test tests/scheduler-core.test.ts tests/glob.test.ts tests/models.test.ts tests/run-continue.test.ts
npm run typecheck
```
