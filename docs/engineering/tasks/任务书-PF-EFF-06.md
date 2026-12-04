---
title: Task book · PF-EFF-06
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 0104a90
risk: L2
---

# Task book · PF-EFF-06 PF-EFF-06 integrate scope, ledger and receipt facts with a single writer

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-06
- HEAD: 0104a90
- Read-only: no
- Allowed paths: src/commands/run.ts, src/commands/dispatch.ts, src/commands/check-return.ts, src/commands/cli.ts, src/commands/project-status.ts, src/commands/scorecard.ts, src/core/agent-runs.ts, src/core/glob.ts, src/core/receipt.ts, tests/run.test.ts, tests/check-return-core.test.ts, tests/check-return.test.ts, tests/project-status.test.ts, tests/scorecard.test.ts, tests/agent-runs.test.ts, tests/glob.test.ts, docs/engineering/evidence/PF-EFF-06/**, docs/engineering/tasks/交付-PF-EFF-06.md, docs/engineering/experience/GEN-PF-EFF-06.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, models.json, models.example.json, .flow.json, docs/engineering/tasks/PF-EFF-06.task.json, docs/engineering/tasks/交付-PF-EFF-03.md, docs/engineering/tasks/交付-PF-EFF-04-FIX3.md, docs/engineering/tasks/交付-PF-EFF-05-FIX.md
- Risk: L2

### Required reading

- docs/engineering/plans/PF-EFFICIENCY-PILOT.md (PF-EFF-06 and the ledger handoff from PF-EFF-04)
- docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md (S1-S6 and audit scoring)
- src/core/glob.ts
- src/core/agent-runs.ts
- src/core/receipt.ts

## Goals and non-goals

### Goal

Complete the integration deferred by PF-EFF-03/04/05: make run, dispatch, check-return and the CLI use one path-declaration matcher, make default project-status/scorecard scans include the external runner ledger partition, and make check-return consume the receipt-fact/sealing helpers instead of duplicate parsers. Keep the delivery worktree clean and preserve legacy ledgers.

### Non-goals

- No new lane protocol or calibration cases.
- No change to model routing.
- No migration of historical ledger rows.

## Work items

### C1. One path-declaration matcher: run, dispatch and check-return must use matchPathDeclaration/matchesAny from src/core/glob.ts; no private pathMatches clone remains. A middle wildcard such as tool*.ts must be rejected before any git command and named in the error. Add a regression that fails if a future duplicate matcher is introduced.

- Evidence: `docs/engineering/evidence/PF-EFF-06/C1.md`

### C2. Default project-status and scorecard scans must include the external runner-ledger partition for the current clone (in addition to any FLOW_SCORECARD_ROOTS), without requiring the caller to set an env var; legacy in-repo rows remain readable and are collapsed on byte-identical overlap. A delivery worktree with a git root must show zero in-worktree agent-runs/quota writes after flow run.

- Evidence: `docs/engineering/evidence/PF-EFF-06/C2.md`

### C3. check-return must consume the receipt-fact and committed-blob sealing helpers from src/core/receipt.ts, not a second parser. A working-tree edit that deletes ## 交付事实 must fail with FACT-02 naming both blobs; a stale committed receipt must fail with the exact expected/actual hashes. No model rerun is needed for these mechanical failures.

- Evidence: `docs/engineering/evidence/PF-EFF-06/C3.md`

### C4. Quality gate: typecheck 0; full suite at least 970 passed; the new targeted regressions red-before-green; check-return errors=0; no forbidden path; no push; no gate. Report the external-ledger path and the clone key in evidence.

- Evidence: `docs/engineering/evidence/PF-EFF-06/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | One path-declaration matcher: run, dispatch and check-return must use matchPathDeclaration/matchesAny from src/core/glob.ts; no private pathMatches clone remains. A middle wildcard such as tool*.ts must be rejected before any git command and named in the error. Add a regression that fails if a future duplicate matcher is introduced. | docs/engineering/evidence/PF-EFF-06/C1.md |
| C2 | Default project-status and scorecard scans must include the external runner-ledger partition for the current clone (in addition to any FLOW_SCORECARD_ROOTS), without requiring the caller to set an env var; legacy in-repo rows remain readable and are collapsed on byte-identical overlap. A delivery worktree with a git root must show zero in-worktree agent-runs/quota writes after flow run. | docs/engineering/evidence/PF-EFF-06/C2.md |
| C3 | check-return must consume the receipt-fact and committed-blob sealing helpers from src/core/receipt.ts, not a second parser. A working-tree edit that deletes ## 交付事实 must fail with FACT-02 naming both blobs; a stale committed receipt must fail with the exact expected/actual hashes. No model rerun is needed for these mechanical failures. | docs/engineering/evidence/PF-EFF-06/C3.md |
| C4 | Quality gate: typecheck 0; full suite at least 970 passed; the new targeted regressions red-before-green; check-return errors=0; no forbidden path; no push; no gate. Report the external-ledger path and the clone key in evidence. | docs/engineering/evidence/PF-EFF-06/C4.md |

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

- Note: No doc update required beyond evidence.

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

- [ ] Do not make the ledger reader depend on an env var that the normal CLI does not set.
- [ ] Do not weaken the committed-receipt authority to make a working-tree edit pass.
- [ ] Do not introduce a second path matcher.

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

- Effective minutes: 90
- Extension minutes: 40
- Source: package
- Confidence: medium
- Basis: Integration across four command entry points plus ledger readers and receipt helpers; no model or schema change.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-06.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
