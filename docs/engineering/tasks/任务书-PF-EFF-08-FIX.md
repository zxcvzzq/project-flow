---
title: Task book · PF-EFF-08-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: a93a0a7b41fdb6620fdb1d5dbebc797de8860689
risk: L2
---

# Task book · PF-EFF-08-FIX PF-EFF-08 FIX: close assignment fail-open and readout gaps

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-08-fix
- HEAD: a93a0a7b41fdb6620fdb1d5dbebc797de8860689
- Read-only: no
- Allowed paths: tests/fixtures/pf-eff-pilot/**, docs/engineering/plans/PF-EFF-PILOT-READOUT.md, docs/engineering/evidence/PF-EFF-08-FIX/**, docs/engineering/tasks/交付-PF-EFF-08-FIX.md, docs/engineering/experience/GEN-PF-EFF-08-FIX.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/*.test.ts, models.json, models.example.json, docs/engineering/tasks/PF-EFF-08-FIX.task.json, docs/engineering/tasks/交付-PF-EFF-08.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-08-AUD.md
- docs/engineering/evidence/PF-EFF-08-AUD/C1.md
- docs/engineering/plans/PF-EFF-PILOT-READOUT.md
- tests/fixtures/pf-eff-pilot/readout.mjs

## Goals and non-goals

### Goal

Close the PF-EFF-08 audit P1 fail-open in assignment validation and the remaining readout gaps: malformed assignment records and a fourth eligible L0/L1 record must fail closed; seal facts must be machine-checkable across both legs; S1 must count only material defects; shadow-only pairs must be rejected; builder/checker model independence must be checked; counts and light allowlist must be corrected. No product code.

### Non-goals

- No real pilot pair.
- No change to the lane protocol or audit runner.
- No claim of pilot efficacy.

## Work items

### C1. Assignment validation fails closed. Reject a record with assignedBy != lead, verdict not in {confirm,veto}, missing pre-build fields, invalid effectiveLane, or eligible=true with a lane outside L0/L1. Count the cap by eligible records whose effectiveLane is L0 or L1, not by a lightCapHit flag. Add negative fixtures under tests/fixtures/pf-eff-pilot/negative/ for the auditor-assigned case, invalid verdict, missing fields, and a fourth eligible L0/L1 record; each exits 2 with a single-line JSON error.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX/C1.md`

### C2. Seal facts are machine-checkable. Either put deliverySha and receiptBlobSha on each leg and require both legs equal, or declare a pair-level single binding and remove the empty cross-seal S5 branch. A mismatched or missing seal fact must trigger S5, not pass silently. Add a mismatch negative case.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX/C2.md`

### C3. S1 counts only material defects. A non-material P3 missed by light must not trigger S1; add a negative regression. A pair with shadow sealed but light unsealed must fail closed, not be silently dropped. Check builder and checker models via assignmentId and require them distinct from each other and from light/shadow; a collision triggers S5.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX/C3.md`

### C4. Correct the factual record: pre-build record has 16 fields, not 17; assignment fixture has three light-cap records plus one veto example. Decide the light allowlist explicitly: this task records the lead decision that light may see falsifier, affected tests, receipt text and diff paths; update the protocol and receipt wording so the allowlist is not understated.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX/C4.md`

### C5. Quality gate: typecheck 0; npm run check at least 1032 passed; docs:check 0; repeated readout runs byte-identical; realPilotPairsObserved remains 0; no product code, no push, no gate; check-return against the setup base errors=0.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX/C5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Assignment validation fails closed. Reject a record with assignedBy != lead, verdict not in {confirm,veto}, missing pre-build fields, invalid effectiveLane, or eligible=true with a lane outside L0/L1. Count the cap by eligible records whose effectiveLane is L0 or L1, not by a lightCapHit flag. Add negative fixtures under tests/fixtures/pf-eff-pilot/negative/ for the auditor-assigned case, invalid verdict, missing fields, and a fourth eligible L0/L1 record; each exits 2 with a single-line JSON error. | docs/engineering/evidence/PF-EFF-08-FIX/C1.md |
| C2 | Seal facts are machine-checkable. Either put deliverySha and receiptBlobSha on each leg and require both legs equal, or declare a pair-level single binding and remove the empty cross-seal S5 branch. A mismatched or missing seal fact must trigger S5, not pass silently. Add a mismatch negative case. | docs/engineering/evidence/PF-EFF-08-FIX/C2.md |
| C3 | S1 counts only material defects. A non-material P3 missed by light must not trigger S1; add a negative regression. A pair with shadow sealed but light unsealed must fail closed, not be silently dropped. Check builder and checker models via assignmentId and require them distinct from each other and from light/shadow; a collision triggers S5. | docs/engineering/evidence/PF-EFF-08-FIX/C3.md |
| C4 | Correct the factual record: pre-build record has 16 fields, not 17; assignment fixture has three light-cap records plus one veto example. Decide the light allowlist explicitly: this task records the lead decision that light may see falsifier, affected tests, receipt text and diff paths; update the protocol and receipt wording so the allowlist is not understated. | docs/engineering/evidence/PF-EFF-08-FIX/C4.md |
| C5 | Quality gate: typecheck 0; npm run check at least 1032 passed; docs:check 0; repeated readout runs byte-identical; realPilotPairsObserved remains 0; no product code, no push, no gate; check-return against the setup base errors=0. | docs/engineering/evidence/PF-EFF-08-FIX/C5.md |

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

- Needs update: `docs/engineering/plans/PF-EFF-PILOT-READOUT.md`
- Note: Update the light allowlist and counts to match the implementation.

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

- [ ] Do not weaken a negative case until it passes.
- [ ] Do not count synthetic pairs as real.
- [ ] Do not leave a fail-open path for a malformed assignment record.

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

- Effective minutes: 75
- Extension minutes: 30
- Source: package
- Confidence: medium
- Basis: Docs/fixture/readout script fix with negative cases; no product code. qwen3.8-flash is sufficient; audit will be independent.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-08-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
