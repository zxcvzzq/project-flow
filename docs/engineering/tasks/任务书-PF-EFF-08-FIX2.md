---
title: Task book · PF-EFF-08-FIX2
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 4f24e67ef9b94082c56e4a89a7798eda99da10fc
risk: L2
---

# Task book · PF-EFF-08-FIX2 PF-EFF-08-FIX2 close remaining readout fail-open paths

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-08-fix2
- HEAD: 4f24e67ef9b94082c56e4a89a7798eda99da10fc
- Read-only: no
- Allowed paths: tests/fixtures/pf-eff-pilot/readout.mjs, tests/fixtures/pf-eff-pilot/**, docs/engineering/plans/PF-EFF-PILOT-READOUT.md, docs/engineering/evidence/PF-EFF-08-FIX2/**, docs/engineering/tasks/交付-PF-EFF-08-FIX2.md, docs/engineering/experience/GEN-PF-EFF-08-FIX2.md, docs/engineering/tasks/PF-EFF-08-FIX2.task.json, docs/engineering/tasks/任务书-PF-EFF-08-FIX2.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/*.test.ts, models.json, models.example.json, docs/engineering/tasks/PF-EFF-08-FIX.task.json, docs/engineering/tasks/交付-PF-EFF-08-FIX.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-08-FIX-AUD.md
- docs/engineering/evidence/PF-EFF-08-FIX-AUD/C1.md
- docs/engineering/evidence/PF-EFF-08-FIX-AUD/C3.md
- docs/engineering/evidence/PF-EFF-08-FIX-AUD/C5.md
- tests/fixtures/pf-eff-pilot/readout.mjs

## Goals and non-goals

### Goal

Close the two remaining fail-open paths found by the PF-EFF-08-FIX audit: a non-numeric or missing assignment cap must not silently pass a fourth eligible L0/L1 record, and a non-boolean material flag must not bypass S1. Also make the C5 check-return criterion reproducible on the builder delivery range without asking the builder receipt to declare lead setup files.

### Non-goals

- No change to pilot protocol semantics or lane rules.
- No real pilot pair execution.
- No product code outside the readout fixture.

## Work items

### C1. Assignment envelope cap fails closed. A missing cap, non-number cap (string/boolean/null), NaN/Infinity, or negative cap must exit 2 with a single-line error; a valid numeric cap still counts eligible L0/L1 records and rejects a fourth. Add negative cases for each shape.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2/C1.md`

### C2. Material flag is strictly boolean. A string "true"/"false", number, null or missing material must exit 2 and name the field; a real boolean true still triggers S1, false remains non-material. Add negative cases.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2/C2.md`

### C3. Make C5 reproducible: the builder delivery range (base setup commit to delivery receipt) with a corrected task package must produce check-return errors=0. Do not declare lead setup files in the builder receipt. Document the exact base/range and the corrected-package command in the receipt.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2/C3.md`

### C4. Quality gate: typecheck 0; full npm test at least 1032 passed; docs:check 0; targeted negative cases all red before and green after; no product code change outside the fixture/plan; no push/gate.

- Evidence: `docs/engineering/evidence/PF-EFF-08-FIX2/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Assignment envelope cap fails closed. A missing cap, non-number cap (string/boolean/null), NaN/Infinity, or negative cap must exit 2 with a single-line error; a valid numeric cap still counts eligible L0/L1 records and rejects a fourth. Add negative cases for each shape. | docs/engineering/evidence/PF-EFF-08-FIX2/C1.md |
| C2 | Material flag is strictly boolean. A string "true"/"false", number, null or missing material must exit 2 and name the field; a real boolean true still triggers S1, false remains non-material. Add negative cases. | docs/engineering/evidence/PF-EFF-08-FIX2/C2.md |
| C3 | Make C5 reproducible: the builder delivery range (base setup commit to delivery receipt) with a corrected task package must produce check-return errors=0. Do not declare lead setup files in the builder receipt. Document the exact base/range and the corrected-package command in the receipt. | docs/engineering/evidence/PF-EFF-08-FIX2/C3.md |
| C4 | Quality gate: typecheck 0; full npm test at least 1032 passed; docs:check 0; targeted negative cases all red before and green after; no product code change outside the fixture/plan; no push/gate. | docs/engineering/evidence/PF-EFF-08-FIX2/C4.md |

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
- Note: Document the fail-closed input contract.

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

- [ ] Do not accept a missing/invalid cap by falling back silently. Do not coerce material with Boolean(). Do not make the builder receipt declare lead setup files to satisfy C5.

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
- Basis: Two localized fail-open validations in readout.mjs plus C5 reproducibility; no product code.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-08-FIX2.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
