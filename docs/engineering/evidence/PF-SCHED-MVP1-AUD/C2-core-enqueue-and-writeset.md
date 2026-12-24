# C2 · 纯状态机、入队硬闸与写集静态互斥（独立复跑）

- 脚本：`scripts/verify-c2.mjs`（新建于审计证据目录；只在 OS 临时目录建 fixture/git 仓，不触碰 D 工作树；import 干净 D_SCHED 的 `src/core/scheduler.ts`）。
- 执行：`node docs/engineering/evidence/PF-SCHED-MVP1-AUD/scripts/verify-c2.mjs` → **exit 0，29 PASS / 0 FAIL**（`C2-verify-output.txt`、`C2-verify-exit.txt`；退出码来自脚本顺序重排后的最终版本）。

## ① 状态机纯净

- 对 `src/core/scheduler.ts`、`src/core/scheduler-router.ts` 扫描 `node:fs|node:child_process|Date.now|new Date(|setTimeout|setInterval|setImmediate|performance.now|process.hrtime|Math.random`：0 命中；import 仅 `node:crypto` + 白名单纯模块（glob/models/run-continue 等）。
- 原始 imports：`C2-verify-output.txt` 开头 `[imports]` 行。

## ② 入队硬闸（独立临时 git 仓 + flow sched init/enqueue 实测）

| 反例 | 结果 |
|---|---|
| 缺 approvalRef | exit 2，code INVALID_ARGUMENTS，message 含 `approvalRef must be a non-empty string`；state-dir 快照零变化 |
| approvedPlanSha256 失配 | exit 1，ENQUEUE_GATE_REJECTED，gateChecks 中 `approval_and_plan_hash:PLAN_HASH_MISMATCH`；零写 |
| 缺配对只读审计任务（auditPairs=[]） | exit 2，INVALID_ARGUMENTS `auditPairs must not be empty`；零写 |
| 缺配对审计任务（只覆盖 B1，B2/B3 未覆盖） | exit 1，失败 check code UNCOVERED_AUDIT_TARGET；零写 |
| 环依赖 B1↔B2 | exit 2，error.code DAG_CYCLE；零写 |
| 中置通配符 `src/*/mid.ts` | exit 1，ENQUEUE_GATE_REJECTED，task_preflight:UNSUPPORTED_PATH_DECLARATION（message 明示 middle wildcards 不支持）；零写 |
| 合法 enqueue（B1/B2/B3/A1） | exit 0，stateVersion 2，conflictEdges=[B1~B3] |

说明：任务书 C2 所列「canonical 摘要不符」按 SCHED-CONTRACT.md §4 的 canonical payload 语义属于 `appendEvent`；已在 C4 独立以同 eventId/不同 payload → EVENT_CONFLICT 与同 eventId/同 canonical payload → idempotent 覆盖（并见 C4 反馈 CLI 的同语义验证），本项不重复计为 enqueue 参数。

## ③ 写集互斥与并行上限（纯函数，基于实际 enqueue 的 journal replay）

- `detectWriteSetConflicts`：B1(src/b1.ts) 与 B3(src/b1.ts,src/shared.ts) → 唯一 edge B1~B3。
- `selectNextClaimableTasks`：初始 → [B1,B2]；claim B1 后 → [B2]；再 claim B2 后 → []（maxParallelBuilders=2）。
- 此时 claim B3 抛 WRITE_SET_CONFLICT（conflict with active builder）。
- `normalizeSchedulerConfig`：默认 maxParallelBuilders=2；4 接受；5 → INVALID_CONFIG。
- 5 builder + auditor 的 4 上限配置：select → [B1,B2,B3,B4]（恰好 4）。
- 同一 journal（stateVersion 2）重复 `replaySchedulerEvents(events)` 两次：`JSON.stringify` 与 sha256 完全一致（sha256 0ea9a0e4…6d013f7f）；`flow sched status` 的 stateVersion/batchStatus 与 replay 一致。

## 结论

C2 met（29/29）。证据文件：C2-verify-output.txt、C2-verify-exit.txt、scripts/verify-c2.mjs。
