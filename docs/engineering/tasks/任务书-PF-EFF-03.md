---
title: Task book · PF-EFF-03
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: cda7672
risk: L2
---

# Task book · PF-EFF-03 PF-EFF-03 one scope and preflight path matcher

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-03
- HEAD: cda7672
- Read-only: no
- Allowed paths: src/core/glob.ts, src/core/rules.ts, src/core/delivery.ts, tests/glob.test.ts, tests/delivery.test.ts, tests/check-return-core.test.ts, docs/engineering/evidence/PF-EFF-03/**, docs/engineering/tasks/交付-PF-EFF-03.md, docs/engineering/experience/GEN-PF-EFF-03.md
- Forbidden paths: src/commands/run.ts, src/commands/dispatch.ts, src/commands/check-return.ts, src/cli.ts, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/tasks/PF-EFF-03.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- src/core/glob.ts (matchesAny and normalizePath)
- src/core/rules.ts (CR-04 changed paths)
- src/core/delivery.ts (pathMatches and verifyDeliveryCommit)
- tests/delivery.test.ts (existing delivery fixtures)
- docs/engineering/plans/PF-EFFICIENCY-PILOT.md (PF-EFF-03 package)

## Goals and non-goals

### Goal

Remove the split between the check-return rule matcher and the delivery-commit matcher. Make one pure matcher the source of truth for exact paths, /** , /* and suffix * declarations; reject unsupported middle wildcards at preflight with the offending declaration; add regressions for the R5A tool*.ts and R3 sql/*_validation_trials.sql failures.

### Non-goals

- No change to lane policy or audit scoring.
- No change to runner ledgers or receipt generation (PF-EFF-04/05).

## Work items

### C1. One exported matcher implements exact path, /** , /* and suffix * semantics; rules.ts and delivery.ts both call it. No second matcher remains in production code.

- Evidence: `docs/engineering/evidence/PF-EFF-03/C1.md`

### C2. A middle wildcard such as tool*.ts or sql/*_validation_trials.sql is rejected before execution with a message naming the declaration; it is never silently treated as an exact path or a suffix match.

- Evidence: `docs/engineering/evidence/PF-EFF-03/C2.md`

### C3. Regression tests cover the R5A tool*.ts and R3 sql/*_validation_trials.sql failures, plus exact, /** , /* and suffix * positives; the same declaration produces the same result in check-return and delivery.

- Evidence: `docs/engineering/evidence/PF-EFF-03/C3.md`

### C4. Quality gate: typecheck 0; full npm run check at least the 933/933 baseline; no change to run/dispatch/gate; check-return errors=0 against the frozen base.

- Evidence: `docs/engineering/evidence/PF-EFF-03/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | One exported matcher implements exact path, /** , /* and suffix * semantics; rules.ts and delivery.ts both call it. No second matcher remains in production code. | docs/engineering/evidence/PF-EFF-03/C1.md |
| C2 | A middle wildcard such as tool*.ts or sql/*_validation_trials.sql is rejected before execution with a message naming the declaration; it is never silently treated as an exact path or a suffix match. | docs/engineering/evidence/PF-EFF-03/C2.md |
| C3 | Regression tests cover the R5A tool*.ts and R3 sql/*_validation_trials.sql failures, plus exact, /** , /* and suffix * positives; the same declaration produces the same result in check-return and delivery. | docs/engineering/evidence/PF-EFF-03/C3.md |
| C4 | Quality gate: typecheck 0; full npm run check at least the 933/933 baseline; no change to run/dispatch/gate; check-return errors=0 against the frozen base. | docs/engineering/evidence/PF-EFF-03/C4.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

L-001 consistency across entry points applies.

### L-001 (hit: project; cross-entry consistency)

- Rule: Run the same input through both entry points and lock the result with a test
- Why: rules.ts and delivery.ts currently disagree
- Evidence: docs/engineering/ledger/经验台账.md#L-001

## Document impact

- Note: No user-facing doc change expected; evidence records the matcher contract.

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

- [ ] Do not weaken exact-path checks to make a historical declaration pass. Do not special-case a single task id.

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
- Basis: PF-EFF first wave from the approved pilot; one builder and one independent audit; estimate covers implementation, tests and evidence.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-03.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
