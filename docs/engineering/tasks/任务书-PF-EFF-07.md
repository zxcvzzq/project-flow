---
title: Task book · PF-EFF-07
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: bad4f78
risk: L2
---

# Task book · PF-EFF-07 PF-EFF-07 calibration challenges for audit scoring

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-07
- HEAD: bad4f78
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-EFF-CALIBRATION.md, tests/fixtures/pf-eff-calibration/**, docs/engineering/evidence/PF-EFF-07/**, docs/engineering/tasks/交付-PF-EFF-07.md, docs/engineering/experience/GEN-PF-EFF-07.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/*.test.ts, models.json, models.example.json, docs/engineering/tasks/PF-EFF-07.task.json
- Risk: L2

### Required reading

- docs/engineering/plans/PF-EFFICIENCY-PILOT.md (PF-EFF-07 calibration and the package DAG)
- docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md (S1-S6 stop conditions and audit scoring)
- docs/engineering/tasks/PF-EFF-01.task.json (protocol and fixture baseline)

## Goals and non-goals

### Goal

Build a small, blind, deterministic calibration set that proves whether an auditor can catch material defects rather than merely produce findings. Deliver three known-bad cases with one concrete material defect each, three clean controls with no material defect, a machine-readable manifest, a scoring script, and a short protocol. No product code and no changes to the audit runner.

### Non-goals

- No ranking of named agents or models from six synthetic cases.
- No changes to the audit runner, lane protocol, or production code.
- No real credentials, customer data, or external side effects.

## Work items

### C1. Freeze six calibration cases: three known-bad cases each containing exactly one concrete material defect that a competent auditor must catch, and three clean controls with no material defect. Each case includes a self-contained artefact or excerpt, a claim, an expected verdict, a short rationale, and a masking note. No real secrets or private data.

- Evidence: `docs/engineering/evidence/PF-EFF-07/C1.md`

### C2. Provide a machine-readable manifest and a deterministic scoring script. The script consumes an auditor findings file, maps findings to cases, and reports per-case pass/fail, sensitivity, specificity, false positives and false negatives. Unknown case ids, duplicate findings and malformed input fail closed with a non-zero exit and a single-line error.

- Evidence: `docs/engineering/evidence/PF-EFF-07/C2.md`

### C3. Document the blinding protocol: the auditor sees only the case artefact and claim, not the expected verdict or rationale; the scorer sees the sealed findings; disagreement between two frozen auditors is recorded, not averaged away. Map each case to at least one S1-S6 stop condition or a clean-control expectation. State limitations and the small-n warning.

- Evidence: `docs/engineering/evidence/PF-EFF-07/C3.md`

### C4. Quality gate: typecheck 0, npm run check at least 951 passed, npm run docs:check 0, and check-return against the setup base reports errors=0. No product code changes; no push; no gate.

- Evidence: `docs/engineering/evidence/PF-EFF-07/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Freeze six calibration cases: three known-bad cases each containing exactly one concrete material defect that a competent auditor must catch, and three clean controls with no material defect. Each case includes a self-contained artefact or excerpt, a claim, an expected verdict, a short rationale, and a masking note. No real secrets or private data. | docs/engineering/evidence/PF-EFF-07/C1.md |
| C2 | Provide a machine-readable manifest and a deterministic scoring script. The script consumes an auditor findings file, maps findings to cases, and reports per-case pass/fail, sensitivity, specificity, false positives and false negatives. Unknown case ids, duplicate findings and malformed input fail closed with a non-zero exit and a single-line error. | docs/engineering/evidence/PF-EFF-07/C2.md |
| C3 | Document the blinding protocol: the auditor sees only the case artefact and claim, not the expected verdict or rationale; the scorer sees the sealed findings; disagreement between two frozen auditors is recorded, not averaged away. Map each case to at least one S1-S6 stop condition or a clean-control expectation. State limitations and the small-n warning. | docs/engineering/evidence/PF-EFF-07/C3.md |
| C4 | Quality gate: typecheck 0, npm run check at least 951 passed, npm run docs:check 0, and check-return against the setup base reports errors=0. No product code changes; no push; no gate. | docs/engineering/evidence/PF-EFF-07/C4.md |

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

- Needs update: `docs/engineering/plans/PF-EFF-CALIBRATION.md`
- Note: New calibration protocol and fixtures only.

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

- [ ] Do not let the builder or auditor see expected verdicts before the blind pass. Do not encode the answer in file names, ordering, or metadata. Do not weaken a known-bad case until it passes.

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
- Extension minutes: 30
- Source: package
- Confidence: medium
- Basis: Six small cases plus one scoring script and one protocol; MiMo Pro is the owner-selected builder trial. No product code.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-07.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
