---
title: 审查 · PF-ROUTING-02C-JOIN-FIX 与独立审计
doc_type: review
status: ACCEPTED
owner: lead
last_verified: 2026-12-04
verified_against: 411b321e8ef98cbb171fce8c476c42fe76d44572
risk: L2
audit_receipt_commit: 0fa313c2d476750dbb653ec58aa77cab7208955d
audit_against: 35031abc13a657d9032c050fb84aecb983c5808b
---

# 审查 · PF-ROUTING-02C-JOIN-FIX 与独立审计

## 结论

ACCEPTED。02C-JOIN 交付后审计提出的两项 P2（悬空 attempt 静默计分、跨别名同三元组求和）已在 FIX 批闭合；独立审计以自建夹具复现 CE-3/CE-8 与全部边界，未发现 P0/P1/P2 新缺陷。FIX 合入 PF main。

## 交付与审计绑定

- 交付：D1 `598d559`，D2 `411b321e8ef98cbb171fce8c476c42fe76d44572`，setup `08fbaaa`。
- 审计：setup `35031abc13a657d9032c050fb84aecb983c5808b`，任务包 PF-ROUTING-02C-JOIN-FIX-AUD，审计回执 docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX-AUD.md，结论 ACCEPTED，runId 见审计回执。
- 合并：交付 merge `b9e0398`，审计 merge `8b8c5d6` → `79b51b8` → `56e1c56`。
- 审计进程收尾时与 lead 封包提交发生竞态，flow 报过一次 `invalid_commit`（提交的回执 blob 与验证时的回执不同）；审计师随后以 amend/新提交补齐错字，最终回执提交 `0fa313c` 已独立复跑 check-return（base `35031ab`，errors=0，唯一 warning 为回执自指 quirk）。该机械故障不改变 AUDITED/ACCEPTED 结论。

## 判据

| 判据 | 结论 |
|---|---|
| A1 写侧未知 attempt 具名拒绝 | 达成：CE-3 attempt=99 在 CLI 写侧 exit 2、零写入。 |
| A2 映射层 orphan 跳过 | 达成：legacy/回退绑定与 orphan 夹具全过，不静默计分。 |
| A3 跨别名同三元组消解 | 达成：CE-8 得 `[1,-4,0,-3,-3]`，共享最新胜；并列/不可证/不同三元组分支全过。 |
| A4 non-lead 与 revoke/混合 supersedes | 达成：诊断保留，行为与注释/夹具/披露一致。 |
| A5 冻结件零改动 | 达成：routing-policy-v1.ts / run.ts / cli.ts / model-routing.ts diff-lines=0。 |
| A6 质量门 | 达成：定向红 7 fail→绿 13/13；typecheck 0；全量 917/917/0；docs:check 0；金本 29/39 零失配；净快照 check-return errors=0。 |

## 遗留 P3 与裁决

- F-JOIN-AUD-03/04/05/06 四项为语义选择：revoke 是否复活次新、混合 supersedes 求和、weighted 基分序继承、跨 attempt verdict 求和。审计仅确认“现状与注释/夹具/披露一致”，语义决定权归 lead。
- 裁决：本批按现状接受，不改冻结评分器，不另立行为变更；四项语义作为当前契约记录在案。若后续真实影子结果或审计池切换证明需要改变，另立包处理，禁止在 02C-JOIN 内改冻结区。
- 信息性观察三条（诊断键格式、跨 attempt verdict 求和、单项目不变量）不构成缺陷，记录备查。

## 未验证

- 真实 supervisor/02B 受管事件端到端接入归因、真实供应商调用、审计池权重切换、正式 gate：沿任务 non-goals/红线未触碰，属后续批。
- 真实历史台账与存量 model-feedback 存储上的脏行率与性能；多进程并发；非 macOS/arm64 平台。
