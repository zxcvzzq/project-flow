---
title: Task book · PF-EFF-08-FIX2-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 7fafeeca285ebb5efd15ef817f417917d60853c2
risk: L2
---

# Task book · PF-EFF-08-FIX2-AUD PF-EFF-08-FIX2 independent audit: readout fail-closed inputs

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-08-fix2-aud
- HEAD: 7fafeeca285ebb5efd15ef817f417917d60853c2
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-EFF-08-FIX2-AUD/**, docs/engineering/tasks/交付-PF-EFF-08-FIX2-AUD.md, docs/engineering/tasks/PF-EFF-08-FIX2-AUD.task.json, docs/engineering/tasks/任务书-PF-EFF-08-FIX2-AUD.md, docs/engineering/experience/GEN-PF-EFF-08-FIX2-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/fixtures/pf-eff-pilot/readout.mjs, tests/fixtures/pf-eff-pilot/**, docs/engineering/plans/PF-EFF-PILOT-READOUT.md, models.json, models.example.json, docs/engineering/tasks/PF-EFF-08-FIX2.task.json, docs/engineering/tasks/交付-PF-EFF-08-FIX2.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-08-FIX2.md
- docs/engineering/evidence/PF-EFF-08-FIX2/C1.md
- docs/engineering/evidence/PF-EFF-08-FIX2/C2.md
- docs/engineering/evidence/PF-EFF-08-FIX2/C3.md
- tests/fixtures/pf-eff-pilot/readout.mjs

## Goals and non-goals

### Goal

Independently verify the two fail-open closures and C5 reproducibility claimed by PF-EFF-08-FIX2. Re-run the invalid cap and non-boolean material cases, confirm a valid fourth L0/L1 record is rejected, confirm the dry-run summary is unchanged, and reproduce check-return errors=0 on the builder delivery range. Report any remaining coercion or silent pass.

### Non-goals

- No new readout feature.
- No real pilot pair execution.
- No change to lane protocol or task package.

## Work items

### C1. Assignment cap fail-closed: missing, string, boolean, null, NaN/Infinity and negative cap each exit 2 with a single-line error naming assignment.cap; a valid numeric cap still counts and rejects a fourth eligible L0/L1 record. Reproduce at least six invalid shapes plus the valid cap case.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C1.md`

### C2. Material strictness: string "true"/"false", number, null and missing material each exit 2 naming material; boolean true still triggers S1 and false remains non-material. Confirm no Boolean() coercion remains.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C2.md`

### C3. C5 reproducibility: the builder delivery range (b20cc10..delivery) with the corrected task package yields check-return errors=0; the audit does not declare lead setup files. Confirm the valid dry-run summary and the 24-case negative runner still match.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C3.md`

### C4. Quality gate: typecheck 0; full npm test at least 1032 passed; docs:check 0; no product code change by the auditor; no push/gate.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Assignment cap fail-closed: missing, string, boolean, null, NaN/Infinity and negative cap each exit 2 with a single-line error naming assignment.cap; a valid numeric cap still counts and rejects a fourth eligible L0/L1 record. Reproduce at least six invalid shapes plus the valid cap case. | docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C1.md |
| C2 | Material strictness: string "true"/"false", number, null and missing material each exit 2 naming material; boolean true still triggers S1 and false remains non-material. Confirm no Boolean() coercion remains. | docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C2.md |
| C3 | C5 reproducibility: the builder delivery range (b20cc10..delivery) with the corrected task package yields check-return errors=0; the audit does not declare lead setup files. Confirm the valid dry-run summary and the 24-case negative runner still match. | docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C3.md |
| C4 | Quality gate: typecheck 0; full npm test at least 1032 passed; docs:check 0; no product code change by the auditor; no push/gate. | docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C4.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

No hits

## Document impact

- Note: Audit evidence only.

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

- [ ] Do not modify the readout fixture or task package. Do not accept a coerced cap/material. Do not reuse builder outputs as independent evidence.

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

- Effective minutes: 50
- Extension minutes: 20
- Source: package
- Confidence: medium
- Basis: Docs/fixture audit with 24 negative cases and a dry-run; DSH audit executor has workspace-write for temp dirs but fixture/product paths are forbidden.
- Primary: dsh-audit
- Fallback identities: grok-47-ro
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-08-FIX2-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
