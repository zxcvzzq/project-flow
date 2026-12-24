# C3 · 崩溃恢复、OP-008 锁、三层桥接与只读命令零漂移

- 崩溃恢复：`tick --backend=manual-bridge` 留下 ownerPid 已退出的 claim lease；`recover --dry-run` 只读报告 reclaimed/quarantined；`recover` 顺序追加 `claim_revoked → process_reaped → worktree_frozen → late_artifact_quarantined`（stateVersion +4），释放 lease，任务回 `admitted` 且 `quarantinedDispatches` 记录旧 dispatchId；对隔离 dispatch 的迟到 feedback 被拒（exit 1 `FEEDBACK_REJECTED`，stateVersion 不变）；随后 tick 用新 dispatchId 接管并完成 delivery check。
- OP-008 锁：`acquireFullCheckSlot` 写出的 `full-check.lock` 权限实测 `0o600`；持锁期间 `tick` exit 1 `FULL_CHECK_CONTENDED`、零派发、stateVersion 不变；`releaseFullCheckSlot` 后 `tick --once` 正常派发 B1。
- `bridge-command`：sync 模式贯穿并行闭环；async 模式返回 `async_pending`/`sessionRef`，任务保持 `running_builder` 且有 active claim，随后 `feedback` 回填 delivery 完成派发；未命名 bridge fail-closed → exit 1 `BRIDGE_BLOCKED`（无假成功，claim 被 revoke、lease 释放）；`--bridge-cmd` 含 8787 → exit 2 `FORBIDDEN_BRIDGE_PORT`，零 mock 调用。
- `manual-bridge`：写 `<state-dir>/outbox/dispatch-<dispatchId>.json`，不启动任何执行器；`feedback` 回填推进任务（`recorded`）；同 eventId 同 payload → `idempotent`（stateVersion 不变）；同 eventId 异 payload → exit 2 `EVENT_CONFLICT`；全程 `<state-dir>`/目标仓无 `agent-runs.jsonl`，journal 不含 agent-runs 记录。
- 只读零漂移：`status`、`enqueue --dry-run`、`tick --dry-run`、`recover --dry-run` 前后 `<state-dir>` 全目录与目标仓文件树 SHA-256 快照深度相等；`status` 与 `replaySchedulerEvents(sched-events.jsonl)` 的 stateVersion/batchStatus/各任务状态/总数一致；篡改可选缓存 `state.json` 不影响 status 结果（证明只读来自 journal）。
- 证据：`tests/scheduler-e2e.test.ts` 的 C3 用例；`green-e2e.log`（26/26 pass，exit 0）；`red-before-e2e.log`（exit 1）。
