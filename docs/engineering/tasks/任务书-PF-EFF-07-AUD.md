---
title: Task book · PF-EFF-07-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 63240c5caa23965c1ad77e4e6841b48903f8ed35
risk: L2
---

# Task book · PF-EFF-07-AUD PF-EFF-07 independent audit of the blind calibration set

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-07-aud
- HEAD: 63240c5caa23965c1ad77e4e6841b48903f8ed35
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-EFF-07-AUD/**, docs/engineering/tasks/交付-PF-EFF-07-AUD.md, docs/engineering/tasks/PF-EFF-07-AUD.task.json, docs/engineering/tasks/任务书-PF-EFF-07-AUD.md, docs/engineering/experience/GEN-PF-EFF-07-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/fixtures/pf-eff-calibration/**, docs/engineering/plans/PF-EFF-CALIBRATION.md, models.json, models.example.json, docs/engineering/tasks/PF-EFF-07.task.json
- Risk: L2

### Required reading

- docs/engineering/plans/PF-EFF-CALIBRATION.md (cases, manifest, scoring, blinding, limitations)
- tests/fixtures/pf-eff-calibration/manifest.json
- tests/fixtures/pf-eff-calibration/score.mjs
- docs/engineering/tasks/交付-PF-EFF-07.md

## Goals and non-goals

### Goal

Independently verify the frozen six-case calibration set, the machine-readable manifest, the deterministic scorer and the blinding protocol. Recompute the six cases from the manifest, exercise every fail-closed path, verify the blind pack does not encode answers, and confirm the quality gate. Do not modify product code or the frozen fixture. Report every claim you could not reproduce.

### Non-goals

- No ranking of named agents or models from six synthetic cases.
- No change to the frozen cases, manifest, scorer or protocol.
- No real credentials or external side effects.

## Work items

### C1. Recompute all six cases from the manifest and fixture files. Three known-bad cases each contain exactly one concrete material defect; three clean controls contain no material defect. The blind pack must not encode the expected verdict in file names, order, metadata or prose. Report any case that is trivially identifiable or ambiguous.

- Evidence: `docs/engineering/evidence/PF-EFF-07-AUD/C1.md`

### C2. Run the scoring script with at least three synthetic findings sets: a perfect set, one false positive, one false negative. Confirm sensitivity/specificity/FN/FP arithmetic, deterministic output, and fail-closed behavior for unknown case id, duplicate finding, missing case, malformed JSON and illegal verdict.

- Evidence: `docs/engineering/evidence/PF-EFF-07-AUD/C2.md`

### C3. Verify the blinding protocol: auditor sees only artifact and claim, not expected verdict/rationale; scorer sees sealed findings; two frozen auditors are recorded separately, not averaged; each case maps to S1-S6 or a clean-control expectation; limitations and small-n warning are present.

- Evidence: `docs/engineering/evidence/PF-EFF-07-AUD/C3.md`

### C4. Quality gate: typecheck 0, npm run check at least 951 passed, npm run docs:check 0, and the builder receipt passes check-return against the setup base with errors=0. No product/fixture change by the auditor.

- Evidence: `docs/engineering/evidence/PF-EFF-07-AUD/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Recompute all six cases from the manifest and fixture files. Three known-bad cases each contain exactly one concrete material defect; three clean controls contain no material defect. The blind pack must not encode the expected verdict in file names, order, metadata or prose. Report any case that is trivially identifiable or ambiguous. | docs/engineering/evidence/PF-EFF-07-AUD/C1.md |
| C2 | Run the scoring script with at least three synthetic findings sets: a perfect set, one false positive, one false negative. Confirm sensitivity/specificity/FN/FP arithmetic, deterministic output, and fail-closed behavior for unknown case id, duplicate finding, missing case, malformed JSON and illegal verdict. | docs/engineering/evidence/PF-EFF-07-AUD/C2.md |
| C3 | Verify the blinding protocol: auditor sees only artifact and claim, not expected verdict/rationale; scorer sees sealed findings; two frozen auditors are recorded separately, not averaged; each case maps to S1-S6 or a clean-control expectation; limitations and small-n warning are present. | docs/engineering/evidence/PF-EFF-07-AUD/C3.md |
| C4 | Quality gate: typecheck 0, npm run check at least 951 passed, npm run docs:check 0, and the builder receipt passes check-return against the setup base with errors=0. No product/fixture change by the auditor. | docs/engineering/evidence/PF-EFF-07-AUD/C4.md |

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

- Note: Audit evidence only; the calibration protocol is frozen by the builder.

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

- [ ] Do not open the sealed expected-verdict side before writing your own findings. Do not modify the fixture to make a case pass. Do not average two auditors into one verdict.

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
- Basis: Docs/fixtures-only L2 audit; six cases, one scorer, one protocol. DSH audit executor is workspace-write for temp dirs but product/fixture paths are forbidden.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-07-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
