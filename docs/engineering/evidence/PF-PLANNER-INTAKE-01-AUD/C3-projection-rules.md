# C3 · 确定性投影规则、READY 条件与可定位原因

判据 ID：C3　独立结论：**met**

## 规则读回（D `src/core/planner-intake.ts`）

- 原子校验（`:98-176`）：类型/结构/hex 不符合即 `invalid_snapshot`；空串只在语义层处理。
- 投影（`:193-286`）：`reasons` 为空才 `state:"ready"`（`:273`）。固定扫描顺序：`requirements-empty`、逐项 requirement empty、duplicate requirement、approval reference blank（`approval-reference-missing`）、approval-plan-mismatch、plan-id-empty、batch-empty、逐项 batch（id-empty、unknown requirement、plan mismatch、duplicate-batch-id，按输入顺序）、逐项 fork（id-empty、parent mismatch、duplicate-fork-id，按输入顺序）。
- 每条 reason 为 `{code, subject, detail}`；`batchChecks` / `forkChecks` 逐项保留输入顺序、含 `ok` 与自身 `reasons`，同时顶层 `reasons` 汇总（`:231-269`）。
- READY 条件：requirements 非空且每项 id/text/sourceRef 非空白且 id 唯一；approval.reference 非空白且 approvedPlanSha256===plan.sha256；plan.id 非空白；batch 非空且每项 requirementId 属于 requirements、planSha256===plan.sha256、id 唯一；fork parentPlanSha256===plan.sha256、id 唯一；fork.sha256 仅需为合法 64 位小写 hex（schema 保证）。
- `mainPlanPreserved:true` 为常量输出，依据是该模块与新命令没有任何写调用、只读显式 snapshot（C4）；不是对真实 owner 审批/预算的声明。

## 本席独立快照矩阵（脚本 `verify-planner-intake.mjs`；30 场景/279 断言，全部通过）

| 独立场景 | exit | state | 实际 reasons（顶层 code） | 逐项 checks |
|---|---|---|---|---|
| ready-empty-forks | 0 | ready | [] | B1 ok；forkChecks [] |
| ready-with-valid-fork | 0 | ready | [] | F1 ok |
| empty-requirements（batch 仍引用 R1） | 0 | blocked | requirements-empty, batch-unknown-requirement | B1 false |
| approval-reference-blank | 0 | blocked | approval-reference-missing | B1 ok |
| approval-plan-mismatch | 0 | blocked | approval-plan-mismatch | B1 ok |
| batch-empty | 0 | blocked | batch-empty | [] |
| batch-unknown-requirement | 0 | blocked | batch-unknown-requirement | B1 false；subject=batch:B1 |
| batch-plan-mismatch | 0 | blocked | batch-plan-mismatch | B1 false；subject=batch:B1 |
| fork-parent-mismatch | 0 | blocked | fork-parent-mismatch | B1 ok；F1 false |
| duplicate-requirement-id | 0 | blocked | duplicate-requirement-id | — |
| duplicate-batch-id | 0 | blocked | duplicate-batch-id ×2 | 两条 batchChecks 均 false 且各含 duplicate-batch-id |
| duplicate-fork-id | 0 | blocked | duplicate-fork-id ×2 | 两条 forkChecks 均 false 且各含 duplicate-fork-id |
| blank-requirement-fields | 0 | blocked | requirement-id-empty, requirement-text-empty, requirement-source-ref-empty, batch-unknown-requirement | B1 false |
| plan-id-empty | 0 | blocked | plan-id-empty | B1 ok |
| invalid-fork-sha / uppercase-hex / schemaVersion / 类型错 / 顶层数组 / 坏 JSON 等 | 2 | — | error envelope（invalid_snapshot 或 snapshot_unreadable） | 无 stack（C2 详） |

说明：空 requirements 场景的 `batch-unknown-requirement` 是空需求集合下 batch 引用 R1 的必然结果，不是把两原因混为一谈；所有场景只记录真实输出。

## 单摘要改变互不串扰（`single-digest-isolation`）

基线：2 个 batch（B1、B2）与 1 个合法 fork（F1），state=ready。

- 只改 `approval.approvedPlanSha256` → reasons=`[approval-plan-mismatch]`，batchChecks=[true,true]，fork ok=true。
- 只改 `batch[1].planSha256` → reasons=`[batch-plan-mismatch]`，batchChecks=[true,false]，fork ok=true。
- 只改 fork.parentPlanSha256 → reasons=`[fork-parent-mismatch]`，batchChecks=[true,true]，fork ok=false。
- 只改 fork.sha256 为另一合法摘要（内容摘要有效） → 仍 ready（合同只要求 sha256 有效，不要求等于主方案摘要）。

## 确定性与排序

- 同一 ready/blocked snapshot 连续两次在独立 Node 进程调用 `--json`，输出逐字节相同；blocked human 两次也逐字节相同（测试断言 `r1.stdout===r2.stdout` 等）。哈希：ready JSON `d8d8cdcf…`、blocked JSON `8267adf1…`、blocked human `1c8e0f83…`（`independent-cli-scenarios.json` 的 `determinism-and-json-human`）。
- 排序按输入顺序：独立 `ordering-probe.log` 输入 B2、B1、F2、F1，输出 batchChecks 顺序 `[B2 ok, B1 false]`、forkChecks `[F2 ok, F1 false]`；顶层 reasons 顺序按扫描规则。
- blocked human 输出 `state=blocked` 与 approval-plan-mismatch/batch-empty/fork-parent-mismatch，明示四诚实字段，不写 state=ready（`determinism-and-json-human`）。
- READY 只说明快照内声明一致：authority=advisory-reference-only、ownerConfirmationVerified=false、budgetAuthorized=false；不称真实 owner 批准/预算可用。

结论：C3 met；无 P0/P1/P2。