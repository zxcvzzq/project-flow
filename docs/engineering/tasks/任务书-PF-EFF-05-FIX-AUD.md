---
title: Task book · PF-EFF-05-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: a7b16268a6dfd635188a5b298ee66605debb0c12
risk: L2
---

# Task book · PF-EFF-05-FIX-AUD PF-EFF-05-FIX independent audit: committed receipt facts and section-removal bypass

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-05-fix-aud
- HEAD: a7b16268a6dfd635188a5b298ee66605debb0c12
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-EFF-05-FIX-AUD/**, docs/engineering/tasks/交付-PF-EFF-05-FIX-AUD.md, docs/engineering/experience/GEN-PF-EFF-05-FIX-AUD.md, docs/engineering/tasks/PF-EFF-05-FIX-AUD.task.json, docs/engineering/tasks/任务书-PF-EFF-05-FIX-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, KIE_Overall_Plan_V1.1/**, src/**, tests/**, docs/engineering/plans/**, .flow.json, models.json, models.example.json
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-EFF-05-FIX.task.json
- docs/engineering/tasks/交付-PF-EFF-05-FIX.md
- docs/engineering/tasks/交付-PF-EFF-05-AUD.md (AUD-01/AUD-02/AUD-03)
- src/commands/check-return.ts (delivery facts and committed blob authority)
- src/core/receipt.ts
- tests/check-return-core.test.ts
- tests/check-return-diff.test.ts

## Goals and non-goals

### Goal

Independently verify PF-EFF-05-FIX. Reproduce the section-removal bypass from the audit finding: a working-tree receipt with the delivery-facts section deleted must fail with a precise FACT-02 error that names both the committed and working blobs, even when the committed receipt seals facts. Verify the F9(b) worktree-only evidence coverage and duplicate-evidence deduplication. Re-run the quality gate and confirm no product behavior outside the allowed change.

### Non-goals

- Do not change product code, tests, task package, plans, or the builder receipt.
- Do not re-audit PF-EFF-05 itself beyond the three fix findings.

## Work items

### C1. With the committed receipt intact, delete the delivery-facts section from the working-tree receipt and run check-return. It must fail with FACT-02 naming both the committed blob and the working blob; it must not silently skip the FACT layer or exit 0. Restore the section and show the same command passes.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C1.md`

### C2. F9(b): a worktree-only evidence file with a committed receipt is covered by the fact layer; a missing or mismatched committed evidence blob is named, not ignored.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C2.md`

### C3. Duplicate evidence entries are deduplicated without hiding distinct paths or blobs; the exact FACT error still names the offending evidence.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C3.md`

### C4. typecheck 0; targeted check-return tests green; full npm run check green and not below the builder baseline 963/963; no forbidden change; no push and no gate.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C4.md`

### C5. The audit re-runs the builder receipt and the section-removal probe from a clean clone at 8b129c6, not from the builder working tree; raw outputs and exit codes are saved.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | With the committed receipt intact, delete the delivery-facts section from the working-tree receipt and run check-return. It must fail with FACT-02 naming both the committed blob and the working blob; it must not silently skip the FACT layer or exit 0. Restore the section and show the same command passes. | docs/engineering/evidence/PF-EFF-05-FIX-AUD/C1.md |
| C2 | F9(b): a worktree-only evidence file with a committed receipt is covered by the fact layer; a missing or mismatched committed evidence blob is named, not ignored. | docs/engineering/evidence/PF-EFF-05-FIX-AUD/C2.md |
| C3 | Duplicate evidence entries are deduplicated without hiding distinct paths or blobs; the exact FACT error still names the offending evidence. | docs/engineering/evidence/PF-EFF-05-FIX-AUD/C3.md |
| C4 | typecheck 0; targeted check-return tests green; full npm run check green and not below the builder baseline 963/963; no forbidden change; no push and no gate. | docs/engineering/evidence/PF-EFF-05-FIX-AUD/C4.md |
| C5 | The audit re-runs the builder receipt and the section-removal probe from a clean clone at 8b129c6, not from the builder working tree; raw outputs and exit codes are saved. | docs/engineering/evidence/PF-EFF-05-FIX-AUD/C5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

The 05 audit already produced the fact-layer lesson; this audit tests whether MiMo Pro can independently reproduce it.

No candidates injected.

## Document impact

- Note: No documentation update; audit evidence and receipt only.

## Role card (/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/auditor.md)

---
title: 角色卡 · 审计员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L1
---

# 审计员（auditor）

## 适用任务
- 只读评估代码/流程/证据，产出风险与缺陷清单；不改业务代码。
- 需要独立判断、不参与被审对象的实现。

## 必读片段
- `../00-核心规范/工程质量与风险分级.md`：R1—R6、风险分级。
- `../07-基准/基准-软件工程质量标准-v1.0.md`：16 维权重、0—4 锚点、等级/封顶。
- `../07-基准/基准-软件工程审计清单-v1.0.md`：187 条检查项。
- 任务包 `required_reading` 指定的项目文档。

## 允许 / 禁止
- 允许：读代码、跑只读命令、造低权限测试账号、写审计报告与证据。
- 禁止：改业务代码、改生产数据、把推断写成已确认结论。

## 判据
- 每条结论有证据；区分通过/风险/缺陷/未验证/不适用。
- 红线命中单独列，不因总分高而豁免。
- 抽样结果只代表样本，不冒充全量。

## 输出 schema
- 条目 ID | 适用性 | 结论 | 证据 | 严重度 | 限制/责任人。
- 先给结论摘要，再给逐条；建议与结论分列。

## 红线
- R1—R6 任一命中：暂停危险动作，继续安全取证，不伪装成“未发现”。

## 证据要求
- 命令、退出码、原始输出路径；截图需关联操作与预期。
- 证据标注代码版本（`verified_against` 或 HEAD）与时间。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] A committed receipt that seals facts must not be bypassable by deleting the section in the working tree.
- [ ] Do not accept a probe that only reads the working tree when the fact layer claims to compare committed objects.

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: One-line result, Criteria matrix, Changed files, Verification evidence, Unverified, Self-decisions, Human review required, Experience delivery check, Findings, Decisions required
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 70
- Extension minutes: 30
- Source: package
- Confidence: medium
- Basis: L2 audit. Read-only sandbox denied test temp dirs (EPERM mkdtemp), so this audit uses DSH workspace-write with role-level read-only and allowed_paths/check-return enforcing no product change. Qwen paused; Copilot quota exceeded; CodeBuddy Bash denied; Grok RO cannot execute headless commands.
- Primary: dsh-audit
- Fallback identities: grok-47-ro
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: a7b16268a6dfd635188a5b298ee66605debb0c12

## 需要决定

- needs: lead
- blocking: true
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-EFF-05-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
