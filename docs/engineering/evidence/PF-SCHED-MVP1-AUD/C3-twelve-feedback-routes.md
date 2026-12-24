# C3 · 12 类反馈路由正反例与硬闸（独立复跑）

- 脚本：`scripts/verify-c3.mjs`（import 干净 D_SCHED 的 scheduler.ts / scheduler-router.ts / run-continue.ts，在 OS 临时目录跑；含 2 个 CLI fixture 验证 AUDITOR_NOT_READONLY 正反场景）。
- 执行：`node .../verify-c3.mjs` → **exit 0，70 PASS / 0 FAIL**（`C3-verify-output.txt`、`C3-verify-exit.txt`）。

## 12 类 FeedbackKind（全部实际构造输入 → classifyDispatchFeedback → routeSchedulerFeedback）

| # | 类别 | 关键实测结论（正例 / 反例或优先级） |
|---|---|---|
| 1 | builder_delivered_ok | exit0+deliveryCommit+mechanicalCheck.ok=true → kind=builder_delivered_ok，routeTarget=auditor，nextTaskStatus=builder_delivered，escalation=null；反例 mechanicalCheck.ok=false → mechanical_check_failed |
| 2 | mechanical_check_failed | 第 1/2 次均 target=builder、next=rework_pending、escalation=null；reducer 计数 1/2 且回到原 task b1（role builder）；count=2 时 route → target=lead、next=escalated_lead、trigger=mechanical_retry_cap_reached；第 3 个 mechanical_check_failed reducer → count=3、status=escalated_lead、mechanicalCheckPassed=false |
| 3 | quota_exhausted | exhaustedModels=[m-1] + availableFallbackModels=[m-1,m-2] → target=model_router、switchModelTo=m-2、next=admitted；池尽（只 m-1）→ target=user、next=escalated_user、switchModelTo=null、trigger=quota_pool_exhausted；reducer 恢复 admitted 且记录 exhausted |
| 4 | auth_failed | stderr auth 文本（即使同时含 429 与 fallback）→ kind=auth_failed、target=user、next=escalated_user、**switchModelTo=null**、trigger=auth_required；reducer 后 exhaustedModels=[]；反例纯 429 → quota_exhausted |
| 5 | output_truncated | 与 `run-continue.decide()` 输出逐字段相等；continue_same_session → target=same_executor_resume、next=resume_pending、resumeSessionId=session-1、escalation=null；completion=missing（decide=stop）→ target=lead、next=escalated_lead；complete 观测 → 非 output_truncated |
| 6 | timeout_or_transient_network | timedOut → 计数 0 时 target=builder/next=admitted；transient_failure_requeued 计数 1 后 → lead/escalated_lead；maxTransientRetries=0 → 直接 escalated_lead；反例 auth 文本 → auth_failed |
| 7 | audit_accepted | ACCEPTED_WITH_LIMITATION → nextTaskStatus=awaiting_lead_adoption、nextBatchStatus=awaiting_lead_adoption、trigger=lead_adoption_required、target=lead、suggestedActions 含 adopt_and_close；**永不为 completed**；在 audit_delivered 态直接发 task_completed → INVALID_TRANSITION；escalation_opened 后 task=awaiting_lead_adoption |
| 8 | audit_changes_requested_in_scope | CHANGES_REQUESTED → target=planner、next=escalated_planner、EscalationPacket.target=planner、trigger=audit_changes_requested_needs_rework_package、suggestedActions 含 supply_rework_package；reworkRound=2（maxReworkRounds）→ target=lead、next=escalated_lead、trigger=rework_cap_reached；round=1 仍 planner；绝无 completed/admitted |
| 9 | scope_ambiguous_or_change_required | scopeAmbiguousReason（即使同时带 auth 文本）→ target=planner、next=escalated_planner、trigger=scope_ambiguous_or_change_required；反例 null → auth_failed |
| 10 | audit_blocked | BLOCKED → target=lead、next=escalated_lead、trigger=audit_blocked；auditConclusion=null（缺失）→ 同 audit_blocked fail-closed；反例 CHANGES_REQUESTED → 类别 8 |
| 11 | budget_denied_or_exhausted | budgetDenied（优先级高于 auth/scope）→ target=user、next=escalated_user、nextBatchStatus=paused_budget、pauseBatch=true、trigger=budget_denied_or_exhausted；escalation_opened 后 batchStatus=paused_budget、task=escalated_user。OP-012：`scheduler-exec.ts` 中 `let completed=false`，只有 success 路径置 true，`settleRunBudgetAttempt` 位于 finally，未 completed 时不传 usage（completed:false 最坏结算）；源码静态断言通过 |
| 12 | write_boundary_or_redline_violation | redlineViolation（优先级最高，压过 budget/scope）→ target=lead、next=escalated_lead、isolateWorktree=true、trigger=write_boundary_or_redline_violation；reducer redline_violation → escalated_lead、activeClaim=null；反例 null → scope_ambiguous |

另：`C3-all-12-kinds-exercised` 实测 12 类全部覆盖；`C3-static-no-git-merge-push-commit-calls` 证实新模块无 git merge/push/commit 调用，git 操作仅 worktree add/clone/checkout/status（无自动 gate/push）。

## ⑨ 可写 auditor 候选硬拒（CLI 实测）

- fixture：auditor executor `readOnly:false` 且 task package **无 estimate**（未声明该字段）。init+enqueue → manual tick（B1 发 outbox）→ feedback builder_delivered_ok（mechanicalCheckPassed=true）→ tick。
- 结果：**exit 1，error.code=AUDITOR_NOT_READONLY**，message: `candidate "m-auditor" of profile "auditor" resolves to a writable executor for role "auditor"`；A1 仍 admitted、activeClaims=[]、openEscalations=[]、无 clones 目录、state-dir 快照前后一致。
- 反面对照：executor `readOnly:true` 时同一流程 tick exit 0，dispatched 含 A1 且创建 clones 目录。

## 结论

C3 met（70/70）。证据：C3-verify-output.txt、C3-verify-exit.txt、scripts/verify-c3.mjs。
