# C3 证据 · 12 类反馈分类、确定性路由与升级单工厂

- 实现：`src/core/scheduler-router.ts`（纯函数）；直接 import `src/core/models.ts` 的 `classifyFailure`/`DEFAULT_QUOTA_PATTERNS`/`DEFAULT_AUTH_PATTERNS` 与 `src/core/run-continue.ts` 的 `decide`，未复制规则。

## 导出与实现位置

- `FeedbackKind`/`DispatchFeedbackInput`/`RoutingDecision` 等合同类型（26-108）。
- `classifyDispatchFeedback`（109）：严格按合同优先级——redlineViolation → budgetDenied → scopeAmbiguousReason → classifyFailure auth → classifyFailure quota → decide(...).classification==='output_truncated' → timedOut/networkError → auditor/reviewer 的 auditConclusion（未知/缺失→audit_blocked） → mechanicalCheck.ok===false → exitCode===0 && deliveryCommit!=null && mechanicalCheck.ok===true → 其余 timeout_or_transient_network。auth 分支先以空 quotaPatterns 复用 classifyFailure 单独验证 auth 信号，保证合同第 4 条 auth 优先于第 5 条 quota；quota 分支再用实际默认/自定义 patterns 复用同一函数。truncation 分支把 `decide()` 的原始 `ContinueDecision` 一并返回。
- `buildEscalationPacket`（199）：schemaVersion/kind/escalationId（由 batchId、taskId、trigger、seqHint 确定，不读壁钟）、evidenceRefs/suggestedActions 深拷贝、resumeCommandHint 带 stateDirHint、status open。
- `routeSchedulerFeedback`（287）：完整 12 类及上限判断：
  1. redlineViolation → lead / escalated_lead / isolateWorktree=true，升级 trigger write_boundary_or_redline_violation；
  2. budgetDenied → user / escalated_user / batchStatus paused_budget / pauseBatch=true，trigger budget_denied_or_exhausted；
  3. scopeAmbiguousReason → planner / escalated_planner，trigger scope_ambiguous_or_change_required，不扩权；
  4. auth_failed → user / escalated_user，switchModelTo 恒 null，trigger auth_required；
  5. quota_exhausted → 跳过 task.exhaustedModels 后从 availableFallbackModels 选下一个 → model_router / admitted / switchModelTo=候选；池尽 → user / escalated_user / trigger quota_pool_exhausted；
  6. output_truncated → continue_same_session 时 same_executor_resume / resume_pending / resumeSessionId=决定里的会话；否则 lead / escalated_lead / trigger unrecoverable_crash_or_dirty_state；
  7. timeout_or_transient_network → transientRetryCount < maxTransientRetries 时 builder / admitted（有 resumeSessionId 时 same_executor_resume / resume_pending）；达到/超过上限（含上限 0）→ lead / escalated_lead；
  8. audit_accepted → awaiting_lead_adoption（绝不为 completed），lead 升级单 trigger lead_adoption_required / adopt_and_close，全部任务已收口时批次转 awaiting_lead_adoption；
  9. audit_changes_requested_in_scope → 一律 planner 升级单 trigger audit_changes_requested_needs_rework_package / supply_rework_package；reworkRound >= maxReworkRounds 时 lead / escalated_lead / trigger rework_cap_reached；
  10. audit_blocked → lead / escalated_lead / trigger audit_blocked；
  11. mechanical_check_failed → mechanicalRetryCount < maxMechanicalRetries 时 builder / rework_pending 并携带 reworkFindings；达到上限（含上限 0）→ lead / escalated_lead / trigger mechanical_retry_cap_reached，仍带 findings；
  12. builder_delivered_ok → 找到覆盖该目标的 auditor/reviewer 时 auditor / builder_delivered；未找到时 lead 升级单 lead_adoption_required / awaiting_lead_adoption（不自动完成）。
- `validateEscalationResolution` 由本模块 re-export（24 行）并由 `scheduler.ts` 实现；`escalation_resolved` 事件共用同一结果表：未知 id → UNKNOWN_ESCALATION，非 open → INVALID_TRANSITION，budget topup/manual_override 清空 exhaustedModels，adopt_and_close → completed/cancelled 结算批次。

## 测试（tests/scheduler-core.test.ts）

784、790、804、821、835、855、879、895、915、933、948、966、979、1000、1011 行，共 15 个 C3 测试；覆盖全部 12 类、优先级、auth 与 quota 的 models.ts 分类一致性、run-continue `decide()` 一致性（继续/停止两支）、全部上限分支（maxTransientRetries=0/1、maxReworkRounds=0/2、maxMechanicalRetries=0/2）、升级单确定性与解析校验、未知任务错误。

定向结果：128 tests / 128 pass / 0 fail（`targeted-tests.log`，exit 0）；先红 `red-scheduler-core.log`（exit 1）。

## 复现命令

```bash
node --test tests/scheduler-core.test.ts
```
