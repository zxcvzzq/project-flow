# C2 证据 · 写集静态互斥与并行可派发筛选

- 实现：`src/core/scheduler.ts`；复用 `src/core/glob.ts` 的 `normalizePath`、`classifyPathDeclaration`、`matchPathDeclaration`（仅 import，未改既有文件、未复制匹配实现）。

## 合同导出与语义

- `pathsMayOverlap`（833）：同时支持并标准化 exact、recursive `<dir>/**`、children `<dir>/*`、suffix `<dir>/<prefix>*` 四种声明；对双方声明生成有限见证路径，并直接用 `matchPathDeclaration` 双向判定见证路径是否同时命中，覆盖 exact×exact、exact×通配、递归互含、children×suffix、suffix×suffix 等全部组合，结果对称。不支持中置通配符（如 `tool*.ts`、`src/*.ts`、`**`、`a?b.ts`）在分类阶段抛 `SchedulerCoreError('UNSUPPORTED_PATH_DECLARATION')` 并携带原声明。
- `detectWriteSetConflicts`（881）：只对 `builder`/`ops` 两两检测 allowedPaths，交错规则行按 (pathA,pathB,reason) 排序，边按 taskA/taskB 字典序输出；每个可写任务即使单独存在也先验证声明合法性（抛不支持错误）；只读 auditor/reviewer 不参与写集边。
- `selectNextClaimableTasks`（1792）：要求 batchStatus==='active'；builder 数量（claimed/running_builder 的活动可写任务 + 本轮已选）严格小于 maxParallelBuilders；builder/ops 的 dependsOn 必须全部 completed；auditor/reviewer 的每个 auditTargets 必须处于 builder_delivered 且 `mechanicalCheckPassed===true`，dependsOn 中非 target 项必须 completed；可写候选与活动 builder 及本轮已选 builder 的 allowedPaths 逐对零重叠；按 taskOrder 输出。
- `task_claimed` 事件同样校验 active 批次、可领取状态（admitted/rework_pending/resume_pending）、DAG 前置、并行上限与活动任务写集；写集重叠抛 `WRITE_SET_CONFLICT`。
- `batch_enqueued` 写入 `conflictEdges`（audit pair 提供 auditor 的 auditTargets 缺失时自动并入 descriptor，保证重放可判定）。

## 测试（tests/scheduler-core.test.ts）

606、612、629、640、665、678、690、707、719、730、750、771 行；覆盖 4 种声明形式的重叠正反例、共享单文件 `src/cli.ts`、目录前缀互含、同目录前缀相交、对称顺序、中置通配符异常、字典序确定性、并行上限（1 与 4）、任务顺序、运行中冲突、同轮选中冲突、DAG 依赖、审计 preflight 就绪、暂停批次不可领、超额与冲突 claim 拒绝。

定向结果：128 tests / 128 pass / 0 fail（`targeted-tests.log`，exit 0），先红见 `red-scheduler-core.log`（exit 1）。

## 复现命令

```bash
node --test tests/scheduler-core.test.ts
```
