---
title: Task book · PF-ROUTING-02A-FIX1
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: dd79429
risk: L1
---

# Task book · PF-ROUTING-02A-FIX1 Complete PF-ROUTING-02A after builder quota exhaustion

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L1
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: dd79429
- Read-only: no
- Allowed paths: src/core/task-package.ts, src/core/brief.ts, src/core/agent-runs.ts, src/core/delivery.ts, src/core/receipt.ts, src/core/rules.ts, src/commands/run.ts, src/commands/brief.ts, src/commands/check-return.ts, src/commands/dispatch.ts, src/cli.ts, tests/task-package.test.ts, tests/task-package-core.test.ts, tests/brief.test.ts, tests/brief-core.test.ts, tests/run.test.ts, tests/dispatch.test.ts, tests/check-return.test.ts, tests/agent-runs.test.ts, tests/delivery.test.ts, README.md, docs/DESIGN.md, skills/project-flow-builder/SKILL.md, skills/project-flow/SKILL.md, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md, docs/engineering/experience/**
- Forbidden paths: docs/kit/**, dsh-plugin/**, models.json, .flow.json, docs/engineering/tasks/PF-ROUTING-02A.task.json, docs/engineering/tasks/PF-ROUTING-02A任务书.md, docs/engineering/tasks/PF-ROUTING-02A-FIX1.task.json, docs/engineering/tasks/PF-ROUTING-02A-FIX1任务书.md, docs/engineering/plans/PF-ROUTING-02.md, docs/engineering/tasks/交付-PF-ROUTING-02A.md
- Risk: L1

### Required reading

- docs/engineering/tasks/PF-ROUTING-02A.task.json
- docs/engineering/tasks/交付-PF-ROUTING-02A.md
- src/core/delivery.ts
- src/commands/run.ts
- tests/run.test.ts
- tests/delivery.test.ts
- docs/engineering/plans/PF-ROUTING-02.md (三、02A 的交付契约)

## Goals and non-goals

### Goal

Take over the existing PF-ROUTING-02A work at dd79429 and its uncommitted tail: reconcile the two committed rounds with the dirty changes, finish A1–A6, close the receipt's listed A6 evidence gaps, run the full checks, commit the final delivery (no push) and write the FIX1 receipt with the real final commit. Do not reimplement from scratch or rewrite the existing commits.

### Non-goals

- No new product scope and no KIE edits.
- No managed jobs, deadlines, scoring, model-feedback or 02B/02C work.
- No push, no formal gate, no real provider or production data.
- No models.json, .flow.json or docs/kit edits.

## Work items

### F1. Reconcile the existing state: inspect 9394cb9, dd79429 and the uncommitted tail; preserve their intent; show the combined delivery builds and the changed paths stay inside allowed_paths. Do not revert or rewrite the existing commits.

- Evidence: TODO

### F2. Finish the delivered/ok semantics coherently: delivered means this attempt produced a valid receipt; ok means delivered and the optional commit/check-return verification passed; missing/invalid receipt, missing/invalid commit and verification failure set the documented delivered/ok/exit states; the v1 quota/agent-runs projection keeps process exitCode 0 with failure=other; add positive and negative tests for each transition.

- Evidence: TODO

### F3. Close the A6 gaps listed in 交付-PF-ROUTING-02A.md 未验证: empty, stale, wrong-task and symlink-escape receipts; stdout and file receipt channels; check-return warning-only vs content failure vs infrastructure failure; nonzero process with partial artifacts; dry-run proven not to start a process or write the ledger; old receipt and old ledger row compatibility. If a case cannot be exercised, say exactly why and keep it under 未验证.

- Evidence: TODO

### F4. Run npm run typecheck, npm run check and npm run docs:check; commit all source/tests/docs plus the FIX1 receipt (never push); the final commit must descend from the setup commit and include the receipt; then run flow check-return with the exact task package, FIX1 receipt and --base=<setup SHA>, requiring 0 errors. Record exact commands and exit codes, including the red-before-green pair.

- Evidence: TODO

### F5. Write 交付-PF-ROUTING-02A-FIX1.md with all six front-matter fields, F1–F5 results, changed files inside allowed_paths, unverified items, the six-field ## 需要决定 section and the 经验系统交付检查 section; verified_against must equal the final delivery commit SHA.

- Evidence: TODO

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | Reconcile the existing state: inspect 9394cb9, dd79429 and the uncommitted tail; preserve their intent; show the combined delivery builds and the changed paths stay inside allowed_paths. Do not revert or rewrite the existing commits. | TODO |
| F2 | Finish the delivered/ok semantics coherently: delivered means this attempt produced a valid receipt; ok means delivered and the optional commit/check-return verification passed; missing/invalid receipt, missing/invalid commit and verification failure set the documented delivered/ok/exit states; the v1 quota/agent-runs projection keeps process exitCode 0 with failure=other; add positive and negative tests for each transition. | TODO |
| F3 | Close the A6 gaps listed in 交付-PF-ROUTING-02A.md 未验证: empty, stale, wrong-task and symlink-escape receipts; stdout and file receipt channels; check-return warning-only vs content failure vs infrastructure failure; nonzero process with partial artifacts; dry-run proven not to start a process or write the ledger; old receipt and old ledger row compatibility. If a case cannot be exercised, say exactly why and keep it under 未验证. | TODO |
| F4 | Run npm run typecheck, npm run check and npm run docs:check; commit all source/tests/docs plus the FIX1 receipt (never push); the final commit must descend from the setup commit and include the receipt; then run flow check-return with the exact task package, FIX1 receipt and --base=<setup SHA>, requiring 0 errors. Record exact commands and exit codes, including the red-before-green pair. | TODO |
| F5 | Write 交付-PF-ROUTING-02A-FIX1.md with all six front-matter fields, F1–F5 results, changed files inside allowed_paths, unverified items, the six-field ## 需要决定 section and the 经验系统交付检查 section; verified_against must equal the final delivery commit SHA. | TODO |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

L-001/L-002/GEN-013 apply: keep brief/preview/run on one parser, prove the guard red, then green. New takeover lesson: preserve prior commits and the uncommitted tail; reconcile before adding scope.

### L-001 (hit: project ledger: cross-entry consistency)

- Rule: Test both entry points on the same input before sharing the decision.
- Why: brief, preview and run must agree on estimate/delivery.
- Evidence: docs/engineering/ledger/经验台账.md L-001

### L-002 (hit: project ledger: shared pure function)

- Rule: Converge judgement into a shared pure function with red/green tests.
- Why: delivery, receipt and commit verdicts are consumed by several entries.
- Evidence: docs/engineering/ledger/经验台账.md L-002

### LESSON-GEN-013 (hit: kit: guard must be shown red)

- Rule: Show the guard failing before trusting it.
- Why: the central defect is exit 0 without a receipt.
- Evidence: kit/06-通用经验/LESSON-GEN-013-守卫与门禁可证伪.md

## Document impact

- Needs update: `README.md`
- Needs update: `docs/DESIGN.md`
- Needs update: `skills/project-flow-builder/SKILL.md`
- Needs update: `skills/project-flow/SKILL.md`
- Note: Finish the docs already touched by 02A and record the final semantics.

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

- [ ] Preserve commits 9394cb9 and dd79429; do not amend, reset or rewrite history. Work with the dirty tail in the worktree.
- [ ] Do not push, run the formal gate or call a real provider.
- [ ] Do not edit the 02A or FIX1 task packages/task books, the plan copy, models.json or .flow.json.
- [ ] Do not claim A6 coverage that was not actually exercised; leave uncovered cases under ## 未验证.
- [ ] F4 applies even though the generated legacy Delivery section still says "do not git add / commit / push": stage and commit the final source, tests, docs and FIX1 receipt yourself (never push), then report the commit SHA.

## Output schema

- Table columns: criterion | result | evidence
- Fixed sections: 判据复核, 验证证据, 变更文件, 未验证, 需要决定, 经验系统交付检查, 自决记录
- Word limit: 1800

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
- Basis: Takeover of a dirty tail, reconciliation of two committed rounds, A6 negative-case closure, full checks, commit and receipt.
- Primary: qoder-qwen38-max
- Fallback identities: codebuddy-hy4, dsh-deepseek
- Agent / model / effort: qoder / Qwen3.8-Max / null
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
