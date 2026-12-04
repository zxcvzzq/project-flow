---
title: Task book · PF-EFF-02-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: e083e69d8330ea31a6cb926439e9a8ad8076b483
risk: L2
---

# Task book · PF-EFF-02-AUD PF-EFF-02 independent second-pass lane coding and cohort audit

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-02-aud
- HEAD: e083e69d8330ea31a6cb926439e9a8ad8076b483
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-EFF-02-AUD/**, docs/engineering/tasks/交付-PF-EFF-02-AUD.md, docs/engineering/tasks/PF-EFF-02-AUD.task.json, docs/engineering/tasks/任务书-PF-EFF-02-AUD.md, docs/engineering/experience/GEN-PF-EFF-02-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/**, models.json, models.example.json, docs/engineering/plans/PF-EFF-COHORT.md, docs/engineering/evidence/PF-EFF-02/C2.md, docs/engineering/tasks/PF-EFF-02.task.json
- Risk: L2

### Required reading

- docs/engineering/plans/PF-EFF-COHORT.md
- docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md (L0-L3 lanes, scope guards, records, disagreement posture)
- docs/engineering/evidence/PF-EFF-02/C1.md

## Goals and non-goals

### Goal

Independently verify the 12-batch cohort and perform a second-pass L0-L3 lane coding without reading the builder sealed first pass first. Then compare, classify disagreements, and report whether the cohort and protocol are usable for PF-EFF-08. Do not rank agents or models.

### Non-goals

- No ranking of agents or models from 12 batches.
- No change to the cohort manifest or the builder first pass.
- No new lane protocol.

## Work items

### C1. Verify the 12-batch manifest: every included batch has a real delivery commit, receipt and decision/outcome; exclusions are named with reasons; dates and risk labels are consistent with the records. Sample at least four batches by reopening the commits, not just reading the manifest.

- Evidence: `docs/engineering/evidence/PF-EFF-02-AUD/C1.md`

### C2. Perform your own L0-L3 lane coding for all 12 batches from the frozen protocol and the actual commit diffs, before opening docs/engineering/evidence/PF-EFF-02/C2.md. Record entry lane, final lane, signals, guard hits and rationale in your own file. Seal it, then open the builder pass and compare.

- Evidence: `docs/engineering/evidence/PF-EFF-02-AUD/C2.md`

### C3. Compare the two passes case by case. Classify every disagreement as signal-missing, guard-interpretation, floor-calculation, lane-boundary or data-dispute. Do not average disagreements. State whether the cohort is usable for PF-EFF-08 and which cases need lead resolution.

- Evidence: `docs/engineering/evidence/PF-EFF-02-AUD/C3.md`

### C4. Quality gate: npm run docs:check 0; no product/test/config change; no push/gate; the builder first pass was not modified. Confirm the second pass was written before C2 was opened, or state that it was not possible and why.

- Evidence: `docs/engineering/evidence/PF-EFF-02-AUD/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Verify the 12-batch manifest: every included batch has a real delivery commit, receipt and decision/outcome; exclusions are named with reasons; dates and risk labels are consistent with the records. Sample at least four batches by reopening the commits, not just reading the manifest. | docs/engineering/evidence/PF-EFF-02-AUD/C1.md |
| C2 | Perform your own L0-L3 lane coding for all 12 batches from the frozen protocol and the actual commit diffs, before opening docs/engineering/evidence/PF-EFF-02/C2.md. Record entry lane, final lane, signals, guard hits and rationale in your own file. Seal it, then open the builder pass and compare. | docs/engineering/evidence/PF-EFF-02-AUD/C2.md |
| C3 | Compare the two passes case by case. Classify every disagreement as signal-missing, guard-interpretation, floor-calculation, lane-boundary or data-dispute. Do not average disagreements. State whether the cohort is usable for PF-EFF-08 and which cases need lead resolution. | docs/engineering/evidence/PF-EFF-02-AUD/C3.md |
| C4 | Quality gate: npm run docs:check 0; no product/test/config change; no push/gate; the builder first pass was not modified. Confirm the second pass was written before C2 was opened, or state that it was not possible and why. | docs/engineering/evidence/PF-EFF-02-AUD/C4.md |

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

- Note: Audit evidence only; the cohort and first pass are frozen.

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

- [ ] Do not open the builder C2 before writing your own lanes. Do not change a case after seeing the builder lane. Do not average a disagreement into a single verdict.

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
- Basis: 12-case second-pass coding plus manifest verification; DSH audit executor has workspace-write for evidence but product/test paths are forbidden.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-02-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
