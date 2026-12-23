# C3 独立证据 · 顺序编排、原子状态、退出码与复核结论

## 真实复用 runTask（源码逐点）

- `src/commands/dual-seat.ts:30-31` 只从 `./run.ts` 导入 `runTask` 与 `serializeRunResult`；没有自写 prompt/executor/check-return 逻辑。
- builder 调用 `src/commands/dual-seat.ts:614-621`：`runTask({taskPath, bookPath, modelsPath?, dir: pre.builderReal, cwd, dryRun:false})`。reviewer 调用 `:742-749`：同样字段，`dir: reviewerReal`。角色提示、task/book 校验、executor 启动、收据校验、check-return 均由既有 `runTask` 完成（与 `flow run` 同一路径；`run.ts` 本次零改动）。
- 成功条件与现有交付一致：builder 要求 `builderResult.ok && builderResult.delivered && builderResult.checkReturn?.exitCode === 0`（`:631`），reviewer 同样条件（`:794`）；随后再验 workdir/HEAD/后代/边界/身份/结论。
- 每席只调用一次：两个调用点各唯一，且在成功/失败路径都没有重试循环（`:622-624`、`:751-754` 捕获后直接 `fail` 返回；源文件无 retry/重跑）。fake executor 事件日志实证仅 builder→reviewer 两行（成功例），builder 失败例只有 builder 一行（`raw/audit-scenarios.json`）。

## 状态持久化、原子替换与顺序

- 初始：`buildInitialState` status=`builder_running`、phase=`builder`（`dual-seat.ts:445-477`）；`executeRun:600-603` mkdir state-dir 后 `persistState` 首次写 state.json。
- builder 成功并确认 commit 后：`:729-738` 设 status=`reviewer_running`、phase=`reviewer`、reviewer.baseHead/reviewHead=D，并 `persistState`。
- completed：`:832-841` status=`completed`、phase=`done`、reviewDecision；failed：`failState:530-539` status=`failed`、phase、code、message、error、endedAt 并持久化；之后直接 return 1，无回滚/删除 clone/删除 state 的代码（文件中无 rm/unlink 调用）。
- 原子性：`persistState:480-487` → `writeFileAtomic(statePath, …, {force:true})`；`src/core/atomic.ts:28-51` 写同目录 `<basename>.tmp-<pid>-<random>` 后 `renameSync` 覆盖，失败清理临时文件。
- 独立观察：`raw/audit-scenarios.json` success 用 `spawn` 启动真实双席 CLI，并对 `state/state.json` 每 4ms 读取：`pollReads=250`、`pollParseErrors=0`、`observedStatusSequence=["builder_running","reviewer_running","completed"]`；fake executor 启动时读到的状态为 builder=`builder_running`、reviewer=`reviewer_running`（`checks.statusesAtStart`）。
- 失败状态（`raw/audit-scenarios.json` 各失败例）：`status=failed`，`phase` ∈ {builder, reviewer, handoff}，`code` 稳定、`message` 有内容；例如 builder_no_receipt→`phase=builder, code=builder_not_delivered`；reviewer_write_source→`phase=reviewer, code=reviewer_boundary_violation`。

## 退出码与冲突

- completed=0（success、CHANGES_REQUESTED、BLOCKED、role=reviewer、无 --models）。
- 运行失败=1 且 state.failed：builder_not_delivered、reviewer_boundary_violation、builder_workdir_mutated、builder_artifact_mutated、reviewer_head_changed、reviewer_not_delivered、review_conclusion_invalid、reviewer_readonly_gate（withEstimate）。
- 输入/冲突=2 且无状态无进程：15 plan 例 + 15 preflight 例（C1/C2），以及同 state-dir 重跑 `state_dir_exists`。
- 重跑同一 state-dir（成功与失败后）：exit2 `state_dir_exists`，旧 state.json 字节不变、无新 executor 事件（`rerun_same_state_dir`、`rerun_failed_state`）。
- status 只读：成功/失败状态 exit0、state 字节不变；缺/坏 JSON/坏 shape exit2（C1）。

## Review conclusion 解析

- `src/core/dual-seat.ts:349-393` `parseReviewConclusion`：查找唯一的 `## Review conclusion` 标题；取标题同行 `: …` 内容或下一非空行；去除前导 markdown 符号；必须只出现一个合法 token 且行以该 token 开头；合法集 `ACCEPTED_WITH_LIMITATION | CHANGES_REQUESTED | BLOCKED`（不含裸 ACCEPTED）。
- 独立实跑：`ACCEPTED_WITH_LIMITATION`（success）→ exit0 completed reviewDecision=ACCEPTED_WITH_LIMITATION；`CHANGES_REQUESTED` → exit0 completed；`BLOCKED` → exit0 completed（`raw/audit-scenarios.json`）；完全无 conclusion 的 receipt → exit1 failed `review_conclusion_invalid`。tests/dual-seat.test.ts:946-989 还覆盖非法/多 token 与首行/下一行两式。
- completed 只代表复核闭环完成，state 记录 reviewDecision，不表示 lead 接受；回执与帮助写明。

## “status 对 failed 状态 exit0”自决

- 原 C3 只约束 run 退出码（completed=0/failed=1/输入=2），并要求 status 只读返回持久化状态；对 status 读取 failed 状态退出码未规定。D 选择 exit0 + ok:true + status=failed + error{code,message}，并在帮助（`DUAL_SEAT_STATUS_USAGE`）与回执自决记录中明确；tests 覆盖成功/失败状态只读且 state 字节不变；本审计独立实跑一致（`status_failed`）。语义可复核、未与合同冲突；限制是调用方需读取 payload.status 而非只看退出码。

## 结论

C3 met。顺序复用、每席一次、状态原子与顺序、失败终态、退出码、重跑拒绝、结论三选一均独立验证；未发现自动重试/回滚/删除。
