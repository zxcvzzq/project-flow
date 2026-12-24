# C4 · 持久化账本、崩溃恢复、OP-008 独占锁与三层桥接（独立复跑）

- 脚本：`scripts/verify-c4.mjs`（在 OS 临时目录创建 state-dir、git fixture、子进程；import 干净 D_SCHED 的 scheduler-store.ts / scheduler-bridge.ts；不写 D 工作树）。
- 执行：**exit 0，41 PASS / 0 FAIL**（`C4-verify-output.txt`、`C4-verify-exit.txt`）。

## ① 账本 CAS / 幂等 / 冲突 / 损坏尾行

- 8 个真实子进程同时以 expectedStateVersion=0 抢 append（各不同 eventId）：**恰好 1 个成功、7 个 CAS_CONFLICT**（无损坏）。
- 8 个真实子进程循环读取当前 stateVersion 后 append（CAS 重试）：全部 exit 0，journal stateVersion 连续 1..8、8 个不同 eventId/worker 全部且仅一次记录。
- 同 eventId + 同 canonical payload（键顺序不同）：action=idempotent，journal 字节完全不变，stateVersion 不变；同 eventId 不同 payload → **EVENT_CONFLICT**；过期 expectedStateVersion + 新 eventId → **CAS_CONFLICT**。
- 追加截断尾行（`{"schemaVersion":1,"eventId":"truncated"`）→ readEvents 抛 **CORRUPT_JOURNAL，lineNumber=2**，message 含 `:2 (invalid JSON)`；`flow sched status --json` 对该状态 exit 2，stdout 单行 JSON error，stderr 空、无堆栈。

## ② 死 PID 租约 recover 与迟到产出隔离

- 通过独立 CLI fixture：manual-bridge tick 由已退出的子进程持 claim；`recover --dry-run` reported reclaimed=1、quarantined=1，state 快照零写。
- `recover` 实跑 exit 0：journal 最后 4 事件严格为 **claim_revoked → process_reaped → worktree_frozen → late_artifact_quarantined**。
- status：B1 回到 admitted，quarantinedDispatches 含原 dispatchId，activeClaims=[]。
- 对隔离 dispatch 的迟到 feedback → exit 1、FEEDBACK_REJECTED，state 快照前后一致（零变化）。
- recover 后再次 manual tick → 新 dispatchId（≠ 旧），可继续运行。

## ③ OP-008 full-check.lock

- 新建锁 mode = `600`（stat & 0o777 = 0o600），record schemaVersion=1、pid=本进程、uid=当前 uid。
- 父进程持锁时另一真实子进程 acquire → exit 1 / **FULL_CHECK_CONTENDED**（pidAlive=true, ageMs=5）；父进程释放后该子进程 acquire 成功且 pid 为子进程。
- 损坏锁（`{not-json`）→ **FULL_CHECK_LOCK_CORRUPT**，文件仍原样存在不删除。
- 错 token release → `{released:false, reason:"token_mismatch"}`，锁文件仍在。
- 仅同 UID + 死 PID + age ≥ 300000ms 才回收：age=300001/300000（同 uid、isAlive=false）→ acquire 成功且 reclaimedStale 非空；age=299999 → FULL_CHECK_CONTENDED；同 uid 但 pidAlive=true → contended；其它 uid+死 pid+超龄 → contended。

## ④ bridge-command 三层

- sync：真实子进程按 stdin envelope 回 pf-sched-bridge.v1 ack → status=sync_outcome，outcome.exitCode=0、failureKind=none、transport=bridge-command、dispatchId 匹配。
- async：ack accepted/mode=async/sessionRef=sess-async-9 → status=async_accepted、sessionRef 保留。
- 未命名 bridge（无 command、env 无 FLOW_SCHED_BRIDGE_CMD）→ status=blocked、failureKind=**bridge_blocked**、exitCode=null（绝不假成功）。
- 命令含 8787 或 8812 → 抛 **FORBIDDEN_BRIDGE_PORT**（执行前拒绝）；auditor envelope 但 readOnly=false → INVALID_ENVELOPE。
- 全程无 agent-runs.jsonl 生成。

## ⑤ manual-bridge + feedback 幂等回填

- manual tick：dispatched=1、activePolls=0；`<state-dir>/outbox/dispatch-<dispatchId>.json` 存在且为合法 envelope（protocol=pf-sched-bridge.v1、role=builder、readOnly=false、setupCommit 匹配）。
- 全仓递归扫描：**零 agent-runs.jsonl**（repo 与 state-dir 均无）。
- 新 dispatch 上 feedback（auth_failed）：首跑 exit 0 → routingDecision.feedbackKind=auth_failed、switchModelTo=null、taskState.status=escalated_user；同 eventId/同 payload 重放 → exit 0、**action=idempotent**、journal 字节完全一致、stateVersion 12/12 不变；同 eventId 改 payload → exit 2 **EVENT_CONFLICT**、stateVersion 不变。
- 源码扫描：scheduler* / scheduler-* 无 setInterval/setTimeout/setImmediate；所有 CLI JSON 的 activePolls=0。

## 结论

C4 met（41/41）。证据：C4-verify-output.txt、C4-verify-exit.txt、scripts/verify-c4.mjs。
