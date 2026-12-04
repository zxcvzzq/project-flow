---
title: Task book · PF-EFF-01-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: af26f2a
risk: L2
---

# Task book · PF-EFF-01-FIX PF-EFF-01-FIX: synchronize lane contract prose and fixture after audit P1/P2

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-01-fix
- HEAD: af26f2a
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md, tests/fixtures/pf-eff-lane/**, docs/engineering/evidence/PF-EFF-01-FIX/**, docs/engineering/tasks/交付-PF-EFF-01-FIX.md, docs/engineering/experience/GEN-PF-EFF-01-FIX.md
- Forbidden paths: src/**, tests/*.test.ts, docs/engineering/tasks/PF-EFF-01.task.json, docs/engineering/tasks/PF-EFF-01-AUD.task.json, docs/engineering/tasks/交付-PF-EFF-01.md, docs/engineering/tasks/交付-PF-EFF-01-AUD.md, models.json, .flow.json, docs/kit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-01-AUD.md (Findings F1-F8 and decisions required)
- docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md (sections 2.3, 2.4, 3.3, 3.6, 4.2)
- tests/fixtures/pf-eff-lane/lane-rules.json (preBuildCheck, reasonCodes, capCounts, scopeGuards)
- tests/fixtures/pf-eff-lane/self-check.mjs (matcher and verdict checks)
- tests/fixtures/pf-eff-lane/cases.json (six cases and negative cases)

## Goals and non-goals

### Goal

Fix the PF-EFF-01 audit findings F1/F2 (P1), F3/F4/F5/F6 (P2/P3) in the lane protocol and its fixture. Keep the protocol docs-only; do not touch product code. F8 is a lead decision recorded separately, not a builder task.

### Non-goals

- Do not wire the lane check into dispatch (PF-EFF-06). Do not change the six original case expectations beyond F1/F2 semantic alignment. Do not decide F8; the lead records that separately.

## Work items

### C1. F1: make the SCOPE-SIGNAL-MISMATCH trigger conditional in both prose and fixture. It fires only when a matched guard floor is higher than the claimed lane; an undeclared signal at exactly the claimed lane does not fire. P03 and the ATFLOOR injection must agree with the prose.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX/C1.md`

### C2. F2: use one verdict vocabulary `confirm|veto` in protocol §2.3/§2.4/§3.6, fixture preBuildCheck.verdicts, evaluator output and cases. capCounts counts only effective light lanes L0/L1; an escalated record is not a veto and not a light-cap hit.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX/C2.md`

### C3. F3: add field-level redaction rules for the shadow allowlist: strip lane/claimedLane/signals/cost from the task-package copy; exclude lane-check records and light audit receipts from evidence; strip dispatch budget, reviewer identity and timing from the receipt text. State that a violation trips S5.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX/C3.md`

### C4. F5/F6 and scope guards: fix the `/**` boundary and `/*` matcher behavior; add L3 positive/negative cases; add guards for tests/fixtures/pf-eff-lane/** and the protocol document so a docs-only edit cannot claim L0 without triggering the checker-consumed guard. F4 remains a residual risk if full repo coverage is not possible.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX/C4.md`

### C5. Quality gate: typecheck 0; full `npm run check` not below 933/933; docs:check 0; check-return on the fix receipt errors=0; no product code, task package or ledger change.

- Evidence: `docs/engineering/evidence/PF-EFF-01-FIX/C5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | F1: make the SCOPE-SIGNAL-MISMATCH trigger conditional in both prose and fixture. It fires only when a matched guard floor is higher than the claimed lane; an undeclared signal at exactly the claimed lane does not fire. P03 and the ATFLOOR injection must agree with the prose. | docs/engineering/evidence/PF-EFF-01-FIX/C1.md |
| C2 | F2: use one verdict vocabulary `confirm\|veto` in protocol §2.3/§2.4/§3.6, fixture preBuildCheck.verdicts, evaluator output and cases. capCounts counts only effective light lanes L0/L1; an escalated record is not a veto and not a light-cap hit. | docs/engineering/evidence/PF-EFF-01-FIX/C2.md |
| C3 | F3: add field-level redaction rules for the shadow allowlist: strip lane/claimedLane/signals/cost from the task-package copy; exclude lane-check records and light audit receipts from evidence; strip dispatch budget, reviewer identity and timing from the receipt text. State that a violation trips S5. | docs/engineering/evidence/PF-EFF-01-FIX/C3.md |
| C4 | F5/F6 and scope guards: fix the `/**` boundary and `/*` matcher behavior; add L3 positive/negative cases; add guards for tests/fixtures/pf-eff-lane/** and the protocol document so a docs-only edit cannot claim L0 without triggering the checker-consumed guard. F4 remains a residual risk if full repo coverage is not possible. | docs/engineering/evidence/PF-EFF-01-FIX/C4.md |
| C5 | Quality gate: typecheck 0; full `npm run check` not below 933/933; docs:check 0; check-return on the fix receipt errors=0; no product code, task package or ledger change. | docs/engineering/evidence/PF-EFF-01-FIX/C5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

F1/F2 show why prose and machine fixture need a single semantic source.

No candidates injected.

## Document impact

- Needs update: `docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md`
- Note: Protocol and fixture only; no product docs.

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

- [ ] Do not leave prose and fixture disagreeing. Do not use both confirm/escalate and confirm/veto. Do not hide the residual scopeGuards gap.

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
- Basis: Small docs/fixture synchronization after the independent audit. Qwen3.8-flash is sufficient; Qwen4-Max re-audit after delivery.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-01-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
