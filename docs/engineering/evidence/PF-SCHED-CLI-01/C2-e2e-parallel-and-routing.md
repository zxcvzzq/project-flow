# C2 · 离线并行闭环与全部 12 类反馈路由

全部测试通过真实子进程 `node src/cli.ts sched ...` 在系统临时 git 仓 + 本地 Node mock 桥接脚本上运行（无网络、无真实模型、无新依赖）。mock 脚本按任务写文件、写合法回执、在 worktree/clone 内 `git commit`；auditor 在独立 clone 写 `## Review conclusion` 回执且不 commit。

## 已实测场景（tests/scheduler-e2e.test.ts）

- 并行闭环：B1/B2 无写集重叠、B3 共享写集（`src/b1.ts`/`src/b2.ts`/`src/shared.ts`）与两者冲突、A 整批只读审计（auditPairs 覆盖 B1/B2/B3）。tick 先并发派 B1/B2（被写集冲突阻塞的 B3 等待），两者 delivery check 通过后派 B3，再自动在 `<state-dir>/clones` 独立 clone 派 A；A 返回 `ACCEPTED_WITH_LIMITATION` 后全部任务与 batch 停在 `awaiting_lead_adoption`，主仓 HEAD/工作树/文件 SHA-256 零变化，无 gate/push 产物；`escalate --resolution adopt_and_close` 人工确认后转 `completed`。
- 写集冲突：B2 与已持有 active claim 的 B1 重叠时保持 `admitted`，不派发。
- `mechanical_check_failed`：cap 内自动退原 builder 重试通过（maxMechanicalRetries 默认 2，失败 1 次后第 2 次通过）；`--max-mechanical-retries=1` 时第 2 次失败升 lead（`mechanical_retry_cap_reached`）。
- `quota_exhausted`：切下一候选 `m-builder-b`（下一次 envelope 的 `modelHint` 实测为 `m-builder-b`）；池尽升 `escalated_user`（`quota_pool_exhausted`），之后 tick 零派发。
- `auth_failed`：立即 `escalated_user`，`switchModelTo === null`，`exhaustedModels` 为空，不切模型。
- `output_truncated`：feedback 携带 `runContinueState`/`runContinueObservation`，复用 `run-continue.decide()` → `resume_pending` + `resumeSessionId='session-1'`，下一次 envelope 实测携带 `resumeSessionId: 'session-1'`。
- `audit_changes_requested_in_scope`：生成 `EscalationPacket(target:'planner', trigger:'audit_changes_requested_needs_rework_package')`；`supply_rework_package`（含 `reworkBatchId`）解除后任务 `rework_pending` 并再次派审计至接受。
- `scope_ambiguous_or_change_required`：升 planner，任务 `escalated_planner`，descriptor 的 `allowedPaths`/`forbiddenPaths` 前后深度相等（零扩权）。
- `audit_blocked`：升 lead（`audit_blocked`）。
- `budget_denied_or_exhausted`：任务 `escalated_user`、batch `paused_budget`，之后 tick 零派发。
- `write_boundary_or_redline_violation` 与 `timeout_or_transient_network`：见 C2 路由补充用例（redline 升 lead 并隔离；transient 有界重排后超限升 lead）。
- 无 `estimate` 的可写 auditor 候选池：`assertAllAuditorsReadOnly` 在克隆/claim 之前拒绝，exit 1 `AUDITOR_NOT_READONLY`，零 auditor 进程、零 clone。

## 证据

- `green-e2e.log` / `green-e2e.exit`：26 tests，26 pass，0 fail，exit 0。
- `red-before-e2e.log` / `red-before-e2e.exit`：同一测试文件在基线 S_W2 树（无 scheduler CLI 接线）上 26 fail，exit 1。
- `typecheck.exit`：0。
