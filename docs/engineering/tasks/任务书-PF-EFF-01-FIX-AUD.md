---
title: Task book · PF-EFF-01-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 550995e
risk: L2
---

# Task book · PF-EFF-01-FIX-AUD PF-EFF-01-FIX independent audit - lane protocol and fixture synchronization

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-01-fix-aud
- HEAD: 550995e
- Read-only: no
- Allowed paths: docs/engineering/evidence/PF-EFF-01-FIX-AUD/**, docs/engineering/tasks/交付-PF-EFF-01-FIX-AUD.md, docs/engineering/experience/GEN-PF-EFF-01-FIX-AUD.md
- Forbidden paths: src/**, tests/**, docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md, tests/fixtures/pf-eff-lane/**, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/tasks/PF-EFF-01-FIX.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-01-FIX.md
- docs/engineering/evidence/PF-EFF-01-AUD/C1.md
- docs/engineering/evidence/PF-EFF-01-AUD/C2.md
- docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md
- tests/fixtures/pf-eff-lane/lane-rules.json
- tests/fixtures/pf-eff-lane/self-check.mjs

## Goals and non-goals

### Goal

Independently verify that PF-EFF-01-FIX closes audit F1-F6 and does not introduce a new protocol/fixture divergence. Recompute the fixture, reopen the original audit counterexamples, and confirm the protocol, fixture and evaluator now agree on SCOPE-SIGNAL-MISMATCH, confirm/veto, redaction, guards and L3 cases. No product code changes.

### Non-goals

- No protocol redesign; only verify the delivered synchronization.
- No product integration.

## Work items

### C1. Recompute all 15 lane fixtures from the delivered tree; 9 confirm / 6 veto / 0 mismatches, deterministic double-run; independently construct at-floor and P03-counterexample cases and confirm they no longer contradict the prose.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX-AUD/C1.md`

### C2. Grep the protocol, fixture, evaluator and cases for verdict vocabulary; confirm/veto only, no stale escalate; capCounts counts effective L0/L1 and does not charge veto/upgrade records.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX-AUD/C2.md`

### C3. Verify the field-level redaction lists cover task package, evidence files and receipt text; construct one violating case for each and confirm S5 is the stated consequence.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX-AUD/C3.md`

### C4. Verify the scopeGuard contract surface: protocol doc, plans/* and pf-eff-lane/** are guarded; docs-only L0 claim is vetoed; /** and /* matcher semantics are correct at directory boundaries and direct children; L3 positive/negative cases exist.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX-AUD/C4.md`

### C5. Confirm the fix does not touch product code, tests/*.test.ts, task packages, models, or ledgers; typecheck/docs:check/933 tests as claimed; check-return errors=0 at the delivery base.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX-AUD/C5.md`

### V1. Independently reopen the two original P1s and the three strongest P2/P3s from PF-EFF-01-AUD; record each as closed, partially closed or still open with a counterexample.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX-AUD/V1.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Recompute all 15 lane fixtures from the delivered tree; 9 confirm / 6 veto / 0 mismatches, deterministic double-run; independently construct at-floor and P03-counterexample cases and confirm they no longer contradict the prose. | docs/engineering/evidence/PF-EFF-01-FIX-AUD/C1.md |
| C2 | Grep the protocol, fixture, evaluator and cases for verdict vocabulary; confirm/veto only, no stale escalate; capCounts counts effective L0/L1 and does not charge veto/upgrade records. | docs/engineering/evidence/PF-EFF-01-FIX-AUD/C2.md |
| C3 | Verify the field-level redaction lists cover task package, evidence files and receipt text; construct one violating case for each and confirm S5 is the stated consequence. | docs/engineering/evidence/PF-EFF-01-FIX-AUD/C3.md |
| C4 | Verify the scopeGuard contract surface: protocol doc, plans/* and pf-eff-lane/** are guarded; docs-only L0 claim is vetoed; /** and /* matcher semantics are correct at directory boundaries and direct children; L3 positive/negative cases exist. | docs/engineering/evidence/PF-EFF-01-FIX-AUD/C4.md |
| C5 | Confirm the fix does not touch product code, tests/*.test.ts, task packages, models, or ledgers; typecheck/docs:check/933 tests as claimed; check-return errors=0 at the delivery base. | docs/engineering/evidence/PF-EFF-01-FIX-AUD/C5.md |
| V1 | Independently reopen the two original P1s and the three strongest P2/P3s from PF-EFF-01-AUD; record each as closed, partially closed or still open with a counterexample. | docs/engineering/evidence/PF-EFF-01-FIX-AUD/V1.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

F1/F2 show why prose and machine fixture need a single semantic source.

No candidates injected.

## Document impact

- Note: Audit evidence only; no document update.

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

- [ ] Do not accept the fixture as self-consistent without reopening the prose. Do not treat a passing fixture as proof that the guard covers real repository paths.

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

- Effective minutes: 60
- Extension minutes: 25
- Source: package
- Confidence: medium
- Basis: Protocol/fixture audit with independent counterexamples; qwen4-max is the capable auditor.
- Primary: cc-qwen4-max-ro
- Fallback identities: cc-qwen38-flash-ro
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-EFF-01-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
