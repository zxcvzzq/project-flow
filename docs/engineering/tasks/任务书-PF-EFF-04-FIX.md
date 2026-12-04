---
title: Task book · PF-EFF-04-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: d7777d8
risk: L2
---

# Task book · PF-EFF-04-FIX PF-EFF-04 F1 fix: fail closed when the git probe fails

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-04-fix
- HEAD: d7777d8
- Read-only: no
- Allowed paths: src/core/agent-runs.ts, src/commands/run.ts, tests/agent-runs.test.ts, tests/run.test.ts, docs/engineering/evidence/PF-EFF-04-FIX/**, docs/engineering/tasks/交付-PF-EFF-04-FIX.md, docs/engineering/experience/GEN-PF-EFF-04-FIX.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, KIE_Overall_Plan_V1.1/**, models*.json, .flow.json
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-04-AUD.md (F1 and C1 evidence)
- src/core/agent-runs.ts (gitProjectRoot and runnerLedgerPaths)
- src/commands/run.ts (AgentRunsInputError handling)
- tests/agent-runs.test.ts
- tests/run.test.ts

## Goals and non-goals

### Goal

Fix PF-EFF-04 audit finding F1: a git probe failure must not be treated as a non-git directory that silently writes runner ledgers back into the delivery worktree. Distinguish the legitimate not-a-repository case from timeout, missing git, permission, corrupt repository and other probe failures; fail closed with a clear error on the latter. Keep genuine non-git scratch directories on the legacy in-worktree path.

### Non-goals

- Do not change the external ledger layout or the merge/read semantics beyond the probe classification.
- Do not modify the audit evidence, task package, or product behavior for normal git/non-git paths.

## Work items

### C1. A git probe that cannot establish repository identity (timeout, missing git, permission error, corrupt repository, unexpected exit) must raise AgentRunsInputError and make the command fail closed with exit 2; it must not write or read the in-worktree ledger. Add a regression with a fake git shim that exits non-zero with a non-not-a-repository error.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX/C1.md`

### C2. A genuine non-git scratch directory still uses the legacy in-worktree ledger path, and a normal git worktree still uses the external per-project ledger. Both paths retain existing behavior.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX/C2.md`

### C3. No silent fallback remains: the reader/writer surfaces the probe failure with the project path and the underlying error, and check-return no longer reports in-worktree ledger pollution for a git project whose probe fails.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX/C3.md`

### C4. typecheck 0; targeted agent-runs/run tests green; full npm run check green and not below the current baseline 944/944; no forbidden change; no push and no gate.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | A git probe that cannot establish repository identity (timeout, missing git, permission error, corrupt repository, unexpected exit) must raise AgentRunsInputError and make the command fail closed with exit 2; it must not write or read the in-worktree ledger. Add a regression with a fake git shim that exits non-zero with a non-not-a-repository error. | docs/engineering/evidence/PF-EFF-04-FIX/C1.md |
| C2 | A genuine non-git scratch directory still uses the legacy in-worktree ledger path, and a normal git worktree still uses the external per-project ledger. Both paths retain existing behavior. | docs/engineering/evidence/PF-EFF-04-FIX/C2.md |
| C3 | No silent fallback remains: the reader/writer surfaces the probe failure with the project path and the underlying error, and check-return no longer reports in-worktree ledger pollution for a git project whose probe fails. | docs/engineering/evidence/PF-EFF-04-FIX/C3.md |
| C4 | typecheck 0; targeted agent-runs/run tests green; full npm run check green and not below the current baseline 944/944; no forbidden change; no push and no gate. | docs/engineering/evidence/PF-EFF-04-FIX/C4.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

No prior lesson specifically covers distinguishing a non-git directory from a failed git probe; the delivery records the new lesson.

No candidates injected.

## Document impact

- Note: No documentation update; code and tests only.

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

- [ ] Do not accept an in-worktree ledger for a git project. Do not swallow probe failures into the non-git branch.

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

- Effective minutes: 30
- Extension minutes: 15
- Source: package
- Confidence: high
- Basis: Small localized fix in gitProjectRoot/runnerLedgerPaths plus two regression tests; qwen3.8-flash is sufficient, qwen4-max re-audit after delivery.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-04-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
