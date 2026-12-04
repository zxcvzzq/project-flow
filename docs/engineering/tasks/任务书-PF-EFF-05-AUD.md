---
title: Task book · PF-EFF-05-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: fdd8b5e
risk: L2
---

# Task book · PF-EFF-05-AUD PF-EFF-05 independent audit: receipt facts and committed-blob sealing

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-05-aud
- HEAD: fdd8b5e
- Read-only: no
- Allowed paths: docs/engineering/evidence/PF-EFF-05-AUD/**, docs/engineering/tasks/交付-PF-EFF-05-AUD.md, docs/engineering/experience/GEN-PF-EFF-05-AUD.md
- Forbidden paths: src/**, tests/**, docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md, docs/engineering/tasks/PF-EFF-05.task.json, docs/engineering/tasks/交付-PF-EFF-05.md, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- src/core/receipt.ts (extractDeliveryFacts and verifyDeliveryFacts)
- src/commands/check-return.ts (FACT-01..05 integration)
- docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md (schema and sealing design)
- docs/engineering/tasks/PF-EFF-05.task.json (C1-C4)
- docs/engineering/tasks/交付-PF-EFF-05.md (builder claims and sealed facts)

## Goals and non-goals

### Goal

Independently audit PF-EFF-05. Verify the receipt-fact schema and parser, the committed-blob authority, the stale/uncommitted failure paths and the FACT-01..05 checks. Build your own temporary git repository scenario; do not reuse the builder fixtures as the only proof. Then run the full suite and check-return from the delivered tree.

### Non-goals

- Do not integrate FACT generation into run/dispatch (PF-EFF-06). Do not modify the parser or check-return. Do not run the formal gate.

## Work items

### C1. The fact schema and parser are total and explicit: missing fields, wrong types, contradictory counts and duplicate/unsafe paths produce issues, not guesses. The 12 claimed unit cases are real.

- Evidence: `docs/engineering/evidence/PF-EFF-05-AUD/C1.md`

### C2. Committed blob is authoritative. An uncommitted receipt fails FACT-02 without running other FACT rules; a worktree blob different from HEAD is named with both hashes and the committed copy is used. Stale head/base/verified_against fails FACT-03 with the exact commit.

- Evidence: `docs/engineering/evidence/PF-EFF-05-AUD/C2.md`

### C3. F1..F13 fixtures cover counts match/mismatch, uncommitted, stale, missing evidence and duplicate/unsafe paths. The blind demo shows the old CLI passing a sealed-then-changed receipt and the new CLI failing it.

- Evidence: `docs/engineering/evidence/PF-EFF-05-AUD/C3.md`

### C4. Quality gate: typecheck 0; full `npm run check` at least 958/958; check-return on the delivered receipt errors=0; no change to run/dispatch/cli/rules/delivery or task packages.

- Evidence: `docs/engineering/evidence/PF-EFF-05-AUD/C4.md`

### V1. Independent re-run: create your own temporary git repository with a base, a committed receipt, then a later code commit; verify old/new behavior and the exact FACT error. Do not rely on the builder fixture output alone.

- Evidence: `docs/engineering/evidence/PF-EFF-05-AUD/V1.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | The fact schema and parser are total and explicit: missing fields, wrong types, contradictory counts and duplicate/unsafe paths produce issues, not guesses. The 12 claimed unit cases are real. | docs/engineering/evidence/PF-EFF-05-AUD/C1.md |
| C2 | Committed blob is authoritative. An uncommitted receipt fails FACT-02 without running other FACT rules; a worktree blob different from HEAD is named with both hashes and the committed copy is used. Stale head/base/verified_against fails FACT-03 with the exact commit. | docs/engineering/evidence/PF-EFF-05-AUD/C2.md |
| C3 | F1..F13 fixtures cover counts match/mismatch, uncommitted, stale, missing evidence and duplicate/unsafe paths. The blind demo shows the old CLI passing a sealed-then-changed receipt and the new CLI failing it. | docs/engineering/evidence/PF-EFF-05-AUD/C3.md |
| C4 | Quality gate: typecheck 0; full `npm run check` at least 958/958; check-return on the delivered receipt errors=0; no change to run/dispatch/cli/rules/delivery or task packages. | docs/engineering/evidence/PF-EFF-05-AUD/C4.md |
| V1 | Independent re-run: create your own temporary git repository with a base, a committed receipt, then a later code commit; verify old/new behavior and the exact FACT error. Do not rely on the builder fixture output alone. | docs/engineering/evidence/PF-EFF-05-AUD/V1.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

Receipt-sealing audit; no new lesson until accepted.

No candidates injected.

## Document impact

- Note: Audit does not change product docs; findings go into the audit receipt.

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

- [ ] Do not accept a worktree blob as authoritative when HEAD has a different blob. Do not accept a missing fact section as a silent pass. Do not edit product code to make the audit pass.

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
- Basis: Receipt parser/sealing audit with an independent temp-repo scenario; no product edits. Qwen4-Max is the capable auditor.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-05-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
