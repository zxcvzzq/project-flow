---
title: Task book · PF-EFF-08
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 2121420
risk: L2
---

# Task book · PF-EFF-08 PF-EFF-08 paired pilot readout and shadow-audit protocol

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-08
- HEAD: 2121420
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-EFF-PILOT-READOUT.md, tests/fixtures/pf-eff-pilot/**, docs/engineering/evidence/PF-EFF-08/**, docs/engineering/tasks/交付-PF-EFF-08.md, docs/engineering/experience/GEN-PF-EFF-08.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/*.test.ts, models.json, models.example.json, docs/engineering/tasks/PF-EFF-08.task.json
- Risk: L2

### Required reading

- docs/engineering/plans/PF-EFFICIENCY-PILOT.md (PF-EFF-08 and stop conditions)
- docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md (lane assignment, shadow audit and S1-S6)
- docs/engineering/plans/PF-EFF-CALIBRATION.md (calibration cases and small-n warning)

## Goals and non-goals

### Goal

Build the readout for the controlled efficiency pilot: eligibility and lane-assignment records for up to three L0/L1 changes, a paired light-vs-blinded-shadow audit protocol with sealed conclusions, and a deterministic readout script over existing agent-runs/quota/receipt records. Run a synthetic dry-run only; state clearly that no real pilot sample has been observed. No product code.

### Non-goals

- No real pilot batch selection.
- No model routing or lane protocol change.
- No claim that the pilot improves efficiency.

## Work items

### C1. Define pilot eligibility and lane-assignment records: at most three eligible L0/L1 changes, excluded L2/L3 and protected paths, the independent pre-build check fields, and the rule that the lead assigns the lane before build while the auditor may only escalate. Provide a machine-readable assignment fixture.

- Evidence: `docs/engineering/evidence/PF-EFF-08/C1.md`

### C2. Define the paired light-vs-shadow protocol: same frozen delivery SHA and receipt blob, separate clean sessions, light auditor sees only the light falsifier and affected tests, shadow auditor sees the full chain, both conclusions sealed before comparison, any disagreement holds the pair, and a light result without a shadow result is invalid. Map the protocol to S1-S6.

- Evidence: `docs/engineering/evidence/PF-EFF-08/C2.md`

### C3. Provide a deterministic readout script over existing records: number of eligible/attempted/completed pairs, first-pass light acceptance, shadow-confirmed defects by severity, false positives, disagreements, mechanical-failure share, and delivery/queue wait. Malformed or incomplete records fail closed; do not impute missing values. Run it on synthetic dry-run records and print the exact command and output.

- Evidence: `docs/engineering/evidence/PF-EFF-08/C3.md`

### C4. Quality gate: typecheck 0, npm run check at least 1032 passed, docs:check 0, check-return errors=0. State explicitly that zero real pilot pairs have been observed and that the synthetic dry-run is not evidence of pilot efficacy. No product code; no push; no gate.

- Evidence: `docs/engineering/evidence/PF-EFF-08/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Define pilot eligibility and lane-assignment records: at most three eligible L0/L1 changes, excluded L2/L3 and protected paths, the independent pre-build check fields, and the rule that the lead assigns the lane before build while the auditor may only escalate. Provide a machine-readable assignment fixture. | docs/engineering/evidence/PF-EFF-08/C1.md |
| C2 | Define the paired light-vs-shadow protocol: same frozen delivery SHA and receipt blob, separate clean sessions, light auditor sees only the light falsifier and affected tests, shadow auditor sees the full chain, both conclusions sealed before comparison, any disagreement holds the pair, and a light result without a shadow result is invalid. Map the protocol to S1-S6. | docs/engineering/evidence/PF-EFF-08/C2.md |
| C3 | Provide a deterministic readout script over existing records: number of eligible/attempted/completed pairs, first-pass light acceptance, shadow-confirmed defects by severity, false positives, disagreements, mechanical-failure share, and delivery/queue wait. Malformed or incomplete records fail closed; do not impute missing values. Run it on synthetic dry-run records and print the exact command and output. | docs/engineering/evidence/PF-EFF-08/C3.md |
| C4 | Quality gate: typecheck 0, npm run check at least 1032 passed, docs:check 0, check-return errors=0. State explicitly that zero real pilot pairs have been observed and that the synthetic dry-run is not evidence of pilot efficacy. No product code; no push; no gate. | docs/engineering/evidence/PF-EFF-08/C4.md |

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
- Note: New readout protocol and synthetic dry-run fixture.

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

- [ ] Do not count a synthetic dry-run as a real pilot pair.
- [ ] Do not let the light auditor see the shadow conclusion before sealing.
- [ ] Do not impute missing metrics.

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
- Basis: Docs, fixtures and one readout script; MiMo Pro is the owner-selected builder trial. No product code.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-08.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
