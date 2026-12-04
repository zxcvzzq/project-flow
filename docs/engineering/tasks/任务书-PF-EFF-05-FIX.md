---
title: Task book · PF-EFF-05-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: e8b3d71
risk: L2
---

# Task book · PF-EFF-05-FIX PF-EFF-05-FIX committed receipt facts must not be bypassed by section removal

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-05-fix
- HEAD: e8b3d71
- Read-only: no
- Allowed paths: src/core/receipt.ts, src/commands/check-return.ts, tests/check-return-core.test.ts, tests/check-return-diff.test.ts, tests/check-return.test.ts, docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md, docs/engineering/evidence/PF-EFF-05-FIX/**, docs/engineering/tasks/交付-PF-EFF-05-FIX.md, docs/engineering/experience/GEN-PF-EFF-05-FIX.md
- Forbidden paths: src/commands/run.ts, src/commands/dispatch.ts, src/cli.ts, src/core/delivery.ts, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/tasks/PF-EFF-05-FIX.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/evidence/PF-EFF-05-AUD/C2.md (AUD-01 varF)
- docs/engineering/evidence/PF-EFF-05-AUD/C3.md (AUD-02 F9(b))
- src/commands/check-return.ts (verifyDeliveryFacts)
- src/core/receipt.ts (extractDeliveryFacts)
- tests/check-return-diff.test.ts (F9/F13 fixtures)
- docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md (FACT-02 committed blob contract)

## Goals and non-goals

### Goal

Close the PF-EFF-05 audit P1: when the committed receipt at HEAD contains the delivery-facts section, deleting that section in the working tree must fail FACT-02 instead of silently skipping the whole fact layer. Also close the F9(b) coverage gap and deduplicate repeated evidence entries. Keep the committed blob authoritative in both directions.

### Non-goals

- No automatic receipt rewriting; generation remains PF-EFF-06.
- No lane or routing change.

## Work items

### C1. When HEAD receipt blob contains ## 交付事实 but the working-tree copy removes it, check-return exits 1 with FACT-02 naming both the sealed committed blob and the working copy, and does not silently pass. Add a regression reproducing audit varF.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX/C1.md`

### C2. Cover the FACT-05 branch for a committed receipt with an evidence path that exists only in the working tree; the test must assert the actual FACT-05 message, not be short-circuited by FACT-02.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX/C2.md`

### C3. Repeated identical evidence entries are deduplicated deterministically without losing ordering or changing a single unique entry; add a focused fixture.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX/C3.md`

### C4. Quality gate: typecheck 0; npm run check >=958 passed/0 failed; check-return on the delivered receipt at the delivery base errors=0; no out-of-scope change.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX/C4.md`

### C5. Independent re-audit V1: reproduce varF on the fixed tree, reproduce the committed-blob-wins reverse direction, and confirm no new bypass.

- Evidence: `docs/engineering/evidence/PF-EFF-05-FIX/C5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | When HEAD receipt blob contains ## 交付事实 but the working-tree copy removes it, check-return exits 1 with FACT-02 naming both the sealed committed blob and the working copy, and does not silently pass. Add a regression reproducing audit varF. | docs/engineering/evidence/PF-EFF-05-FIX/C1.md |
| C2 | Cover the FACT-05 branch for a committed receipt with an evidence path that exists only in the working tree; the test must assert the actual FACT-05 message, not be short-circuited by FACT-02. | docs/engineering/evidence/PF-EFF-05-FIX/C2.md |
| C3 | Repeated identical evidence entries are deduplicated deterministically without losing ordering or changing a single unique entry; add a focused fixture. | docs/engineering/evidence/PF-EFF-05-FIX/C3.md |
| C4 | Quality gate: typecheck 0; npm run check >=958 passed/0 failed; check-return on the delivered receipt at the delivery base errors=0; no out-of-scope change. | docs/engineering/evidence/PF-EFF-05-FIX/C4.md |
| C5 | Independent re-audit V1: reproduce varF on the fixed tree, reproduce the committed-blob-wins reverse direction, and confirm no new bypass. | docs/engineering/evidence/PF-EFF-05-FIX/C5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

RF-1 and R4 both failed on receipt/blob mismatch; this package makes the check factual.

No candidates injected.

## Document impact

- Needs update: `docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md`
- Note: Record the section-removal bypass and its regression.

## Role card (/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/builder.md)

---
title: 角色卡 · 施工员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L2
---

# 施工员（builder）

## 适用任务
- 按任务包实现改动，交付可复核的回执与证据。
- 需要在一个明确的允许路径范围内工作。

## 必读片段
- 任务包 `required_reading`；至少包含项目架构/契约与相关红线页。
- `../00-核心规范/任务状态与完成定义.md`：什么时候算完成。
- `../01-模板/交付记录.md`：回执格式。
- `../00-核心规范/回执与证据规范.md`：CR-01—CR-12 与证据 JSON。

## 允许 / 禁止
- 允许：任务包 `allowed_paths` 内的改动、运行项目测试/构建命令。
- 禁止：越过 `forbidden_paths`、改生产环境、改任务包/回执骗过检查。

## 判据
- 每条判据有可观察结果与证据；先红后绿。
- 未验证项如实写；状态不得把未验证写成 DONE。
- 改动路径 ⊆ 允许路径；有实际 diff 时用 `--base` 对照声明。

## 输出 schema
- 交付记录：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 本次发现 / 建议 / 经验系统交付检查。

## 红线
- R1—R6 任一命中：停工并上报；不把“没发现”写成“已排除”。

## 证据要求
- 命令 + 退出码 + 关键输出；失败尝试也留记录。
- 回执 `verified_against` 指向实际代码版本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] A working-tree receipt that differs from HEAD must never authorize skipping the fact layer. A factual mismatch is an error, never a prose warning.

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

- Effective minutes: 45
- Extension minutes: 20
- Source: package
- Confidence: medium
- Basis: Localized check-return fact-layer fix plus three tests; qwen3.8-flash sufficient, qwen4-max re-audit.
- Primary: cc-qwen38-flash
- Fallback identities: mimo-flash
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-05-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
