---
title: Task book · PF-ROUTING-02A-FIX2
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: aae5a7b
risk: L1
---

# Task book · PF-ROUTING-02A-FIX2 Close 02A legacy receipt and fallback eligibility gaps

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L1
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: aae5a7b
- Read-only: no
- Allowed paths: src/commands/run.ts, src/core/models.ts, src/core/task-package.ts, src/core/brief.ts, tests/run.test.ts, tests/brief.test.ts, tests/brief-core.test.ts, README.md, docs/DESIGN.md, skills/project-flow/SKILL.md, skills/project-flow-builder/SKILL.md, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md, docs/engineering/experience/**
- Forbidden paths: docs/kit/**, dsh-plugin/**, models.json, .flow.json, docs/engineering/tasks/PF-ROUTING-02A-FIX2.task.json, docs/engineering/tasks/PF-ROUTING-02A-FIX2任务书.md, docs/engineering/tasks/交付-PF-ROUTING-02A.md, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md, docs/engineering/plans/PF-ROUTING-02.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L1

### Required reading

- src/commands/run.ts
- src/core/models.ts
- src/core/task-package.ts
- src/core/delivery.ts
- tests/run.test.ts
- docs/engineering/tasks/PF-ROUTING-02A.task.json
- docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md

## Goals and non-goals

### Goal

Narrow follow-up to PF-ROUTING-02A after independent review. Two contract gaps remain: (1) a task package with no estimate/delivery contract still reports delivered=true/ok=true when the executor exits 0 but produces no receipt; (2) estimate.fallback aliases are only checked for existence, so an auditor/reviewer fallback can resolve to a writable executor. Fix both without widening 02A scope, add regression tests, run the full check, commit D1/D2 locally, write the FIX2 receipt, and do not push.

### Non-goals

- Redesign 02A/02B; managed jobs, deadlines, scoring, routing weights.
- Change task packages, task books, existing receipts, models.json or .flow.json.
- Touch the main KIE tree, 8787/8812, cloud, databases, real providers or git push.
- Rewrite the 02A/FIX1 history.

## Work items

### F1. Legacy packages with absent estimate and delivery obey A3: fake executor exits 0 with empty output or no receipt -> delivered=false, ok=false, deliveryFailure=missing_receipt, CLI exit 1; an unchanged pre-existing receipt -> invalid_receipt; a valid receipt produced by the attempt -> delivered=true, ok=true, CLI exit 0. Old task packages still parse and profile selection is unchanged.

- Evidence: `tests/run.test.ts + receipt`

### F2. Fallback eligibility: estimate.fallback aliases resolve exactly like the primary. Unknown alias exits 2 (existing behavior preserved); for role auditor/reviewer a writable fallback exits 2 before launch, for builder it is allowed. The dry-run still starts no process and writes no ledger.

- Evidence: `tests/run.test.ts + receipt`

### F3. Regression coverage exercises legacy missing receipt, valid legacy receipt, auditor writable fallback, reviewer writable fallback, unknown fallback, and an all-read-only auditor chain. Tests fail before the change and pass after it; no existing assertion is weakened.

- Evidence: `tests/run.test.ts`

### F4. Full checks pass: npm run check exit 0 with no failed tests; git diff --check clean; check-return --base=<FIX2 setup> exit 0 errors=0; D1/D2 are local commits and D2 contains only the receipt.

- Evidence: `receipt ## Verification evidence`

### F5. Receipt has six front-matter fields, F1–F5 coverage, before/after evidence, findings, unverified items, decision record, experience check, and a final verified_against equal to D1. No push, gate, production, or real provider call.

- Evidence: `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | Legacy packages with absent estimate and delivery obey A3: fake executor exits 0 with empty output or no receipt -> delivered=false, ok=false, deliveryFailure=missing_receipt, CLI exit 1; an unchanged pre-existing receipt -> invalid_receipt; a valid receipt produced by the attempt -> delivered=true, ok=true, CLI exit 0. Old task packages still parse and profile selection is unchanged. | tests/run.test.ts + receipt |
| F2 | Fallback eligibility: estimate.fallback aliases resolve exactly like the primary. Unknown alias exits 2 (existing behavior preserved); for role auditor/reviewer a writable fallback exits 2 before launch, for builder it is allowed. The dry-run still starts no process and writes no ledger. | tests/run.test.ts + receipt |
| F3 | Regression coverage exercises legacy missing receipt, valid legacy receipt, auditor writable fallback, reviewer writable fallback, unknown fallback, and an all-read-only auditor chain. Tests fail before the change and pass after it; no existing assertion is weakened. | tests/run.test.ts |
| F4 | Full checks pass: npm run check exit 0 with no failed tests; git diff --check clean; check-return --base=<FIX2 setup> exit 0 errors=0; D1/D2 are local commits and D2 contains only the receipt. | receipt ## Verification evidence |
| F5 | Receipt has six front-matter fields, F1–F5 coverage, before/after evidence, findings, unverified items, decision record, experience check, and a final verified_against equal to D1. No push, gate, production, or real provider call. | docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

L-001/L-002/GEN-013 apply: keep brief/preview/run on one parser, prove the guard red, then green.

### LESSON-GEN-013 (hit: guard must be shown to fail first)

- Rule: Reproduce the legacy missing-receipt and writable-fallback cases before fixing.
- Why: The two gaps are semantic omissions not caught by existing tests.
- Evidence: docs/engineering/ledger/经验台账.md LESSON-GEN-013

## Document impact

- Needs update: `docs/DESIGN.md`
- Needs update: `README.md`
- Needs update: `skills/project-flow/SKILL.md`
- Needs update: `skills/project-flow-builder/SKILL.md`
- Note: Document that all packages obey delivered/ok semantics, and fallback eligibility includes read-only for auditor/reviewer.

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

- [ ] Keep the existing 02A/FIX1 commits and behavior except the two gaps named here; do not rewrite history.
- [ ] A legacy package must keep parsing and keep profile selection; only its delivery result changes: missing/empty/chat-only/stale/wrong-task receipt is missing_receipt or invalid_receipt, delivered=false, ok=false, CLI exit 1.
- [ ] A valid legacy receipt still yields delivered=true when the process exits 0.
- [ ] For role auditor/reviewer, every frozen primary and every fallback must resolve to a read-only executor; an unknown or writable fallback exits 2 before any process.
- [ ] Stage and commit D1 (source/tests/docs) and D2 (receipt only); never push.
- [ ] Do not claim check-return passed without the real command and exit code.

## Output schema

- Table columns: 判据 | 版本和输入 | 期望 | 实际 | 命令与退出码 | 证据路径
- Fixed sections: 一句话结果, 判据对照, 变更文件, 验证证据, 未验证项, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 15
- Extension minutes: 8
- Source: package
- Confidence: medium
- Basis: Two narrow semantic fixes plus regression tests, full check, two local commits and a receipt.
- Primary: cc-qwen38-flash
- Fallback identities: mimo-flash
- Agent / model / effort: claude / qwen3.8-flash / high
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
