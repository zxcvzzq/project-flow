---
title: Task book · PF-EFF-02
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 0243162
risk: L2
---

# Task book · PF-EFF-02 PF-EFF-02 retrospective cohort and first-pass lane coding

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-02
- HEAD: 0243162
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-EFF-COHORT.md, docs/engineering/evidence/PF-EFF-02/**, docs/engineering/tasks/交付-PF-EFF-02.md, docs/engineering/experience/GEN-PF-EFF-02.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/**, models.json, models.example.json, docs/engineering/tasks/PF-EFF-02.task.json
- Risk: L2

### Required reading

- docs/engineering/plans/PF-EFFICIENCY-PILOT.md (PF-EFF-02 cohort reconstruction)
- docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md (L0-L3 entry, scope guards, escalation and records)
- docs/engineering/plans/PF-EFF-CALIBRATION.md (small-n warning and calibration limits)

## Goals and non-goals

### Goal

Reconstruct a bounded retrospective cohort of 10-15 closed change batches from the KIE and Project Flow records, then produce a first-pass L0-L3 lane coding for each using the frozen PF-EFF-01 protocol. The second independent coder and comparison are the separate audit task. Do not rank agents or models from this cohort.

### Non-goals

- No ranking of agents, models or vendors from this cohort.
- No new product code or changes to the lane protocol.
- No use of uncommitted or private records as cohort data.

## Work items

### C1. Build a manifest of 10-15 closed change batches from the KIE and Project Flow records. For each: batch id, repository, task id, delivery commit, receipt path, decision path or outcome, risk level claimed, dates, and a one-line outcome. Use only committed records; mark any batch with missing receipt or decision as excluded and say why.

- Evidence: `docs/engineering/evidence/PF-EFF-02/C1.md`

### C2. Produce a first-pass lane coding for every included batch using the frozen L0-L3 protocol. Record the entry lane, final lane, scope signals, guard hits, evidence used, and a one-line rationale. Do not consult another coder and do not revise a case after seeing the audit pass.

- Evidence: `docs/engineering/evidence/PF-EFF-02/C2.md`

### C3. Prepare a comparison sheet the independent second coder can fill without seeing your lane until after its own pass: case id, your lane, second lane, agreement, disagreement class, and resolution owner. Keep your pass sealed in a separate file or section that the audit task can compare after its own pass.

- Evidence: `docs/engineering/evidence/PF-EFF-02/C3.md`

### C4. Quality gate: npm run docs:check 0; no product/test/config change; no push; no gate. State the cohort size, exclusions, and small-n limits.

- Evidence: `docs/engineering/evidence/PF-EFF-02/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Build a manifest of 10-15 closed change batches from the KIE and Project Flow records. For each: batch id, repository, task id, delivery commit, receipt path, decision path or outcome, risk level claimed, dates, and a one-line outcome. Use only committed records; mark any batch with missing receipt or decision as excluded and say why. | docs/engineering/evidence/PF-EFF-02/C1.md |
| C2 | Produce a first-pass lane coding for every included batch using the frozen L0-L3 protocol. Record the entry lane, final lane, scope signals, guard hits, evidence used, and a one-line rationale. Do not consult another coder and do not revise a case after seeing the audit pass. | docs/engineering/evidence/PF-EFF-02/C2.md |
| C3 | Prepare a comparison sheet the independent second coder can fill without seeing your lane until after its own pass: case id, your lane, second lane, agreement, disagreement class, and resolution owner. Keep your pass sealed in a separate file or section that the audit task can compare after its own pass. | docs/engineering/evidence/PF-EFF-02/C3.md |
| C4 | Quality gate: npm run docs:check 0; no product/test/config change; no push; no gate. State the cohort size, exclusions, and small-n limits. | docs/engineering/evidence/PF-EFF-02/C4.md |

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

- Needs update: `docs/engineering/plans/PF-EFF-COHORT.md`
- Note: New cohort protocol and first-pass evidence only.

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

- [ ] Do not let the second coder see the first-pass lanes before its own pass. Do not use the outcome (accepted/rejected) as a substitute for the lane signals. Do not silently drop a batch that is hard to classify.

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
- Extension minutes: 38
- Source: package
- Confidence: medium
- Basis: 10-15 historical batches, docs-only coding plus evidence; MiMo Pro is the owner-selected builder trial. Second pass is the separate audit task.
- Primary: mimo-pro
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-02.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
