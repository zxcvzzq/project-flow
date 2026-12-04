---
title: Task book · PF-EFF-04
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: cda7672
risk: L2
---

# Task book · PF-EFF-04 PF-EFF-04 isolate runner ledgers from the delivery worktree

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-04
- HEAD: cda7672
- Read-only: no
- Allowed paths: src/commands/run.ts, src/core/agent-runs.ts, src/core/run-log.ts, src/commands/run-log.ts, tests/agent-runs.test.ts, tests/run.test.ts, tests/run-log.test.ts, docs/engineering/evidence/PF-EFF-04/**, docs/engineering/tasks/交付-PF-EFF-04.md, docs/engineering/experience/GEN-PF-EFF-04.md, docs/engineering/plans/PF-EFFICIENCY-PILOT.md
- Forbidden paths: src/commands/dispatch.ts, src/commands/check-return.ts, src/cli.ts, src/core/receipt.ts, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/tasks/PF-EFF-04.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- src/commands/run.ts (QUOTA_LOG_RELATIVE, appendAgentRun, appendQuota)
- src/core/agent-runs.ts (AGENT_RUN_LOG_RELATIVE and read path)
- src/core/project-status.ts (ledger readers)
- src/core/scorecard-model.ts (ledger readers)
- tests/agent-runs.test.ts (existing ledger tests)
- docs/engineering/plans/PF-EFFICIENCY-PILOT.md (PF-EFF-04 package)

## Goals and non-goals

### Goal

Stop flow run from dirtying the delivery worktree with agent-runs.jsonl and quota.jsonl. Write both ledgers to a deterministic per-project location outside the worktree, keep old in-repo records readable, append safely across concurrent worktrees, and prove check-return no longer reports these two paths as undeclared changes.

### Non-goals

- No receipt format change (PF-EFF-05).
- No change to run/dispatch/check-return integration beyond the ledger path.
- No deletion of historical in-repo ledgers.

## Work items

### C1. flow run writes agent-runs.jsonl and quota.jsonl outside the delivery worktree at a deterministic per-project path; a fresh run leaves git status clean of both files.

- Evidence: `docs/engineering/evidence/PF-EFF-04/C1.md`

### C2. Existing readers (project-status, scorecard-model, model-routing, model-feedback) still see both old in-repo records and new external records; no data loss and no silent split-brain.

- Evidence: `docs/engineering/evidence/PF-EFF-04/C2.md`

### C3. Concurrent appends from two worktrees do not lose or duplicate rows; the writer is atomic or locked and the test proves both rows survive.

- Evidence: `docs/engineering/evidence/PF-EFF-04/C3.md`

### C4. The R4/R5A failure mode is reproduced as a regression: check-return no longer reports docs/engineering/evidence/agent-runs.jsonl or quota.jsonl as undeclared changes. Quality gate: typecheck 0 and full npm run check >= 933/933.

- Evidence: `docs/engineering/evidence/PF-EFF-04/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | flow run writes agent-runs.jsonl and quota.jsonl outside the delivery worktree at a deterministic per-project path; a fresh run leaves git status clean of both files. | docs/engineering/evidence/PF-EFF-04/C1.md |
| C2 | Existing readers (project-status, scorecard-model, model-routing, model-feedback) still see both old in-repo records and new external records; no data loss and no silent split-brain. | docs/engineering/evidence/PF-EFF-04/C2.md |
| C3 | Concurrent appends from two worktrees do not lose or duplicate rows; the writer is atomic or locked and the test proves both rows survive. | docs/engineering/evidence/PF-EFF-04/C3.md |
| C4 | The R4/R5A failure mode is reproduced as a regression: check-return no longer reports docs/engineering/evidence/agent-runs.jsonl or quota.jsonl as undeclared changes. Quality gate: typecheck 0 and full npm run check >= 933/933. | docs/engineering/evidence/PF-EFF-04/C4.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

R4/R5A both failed on ledger pollution; this package removes the shared cause.

No candidates injected.

## Document impact

- Needs update: `docs/engineering/plans/PF-EFFICIENCY-PILOT.md`
- Note: Record the external ledger location and compatibility rule.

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

- [ ] Do not hide the problem by adding the ledgers to .gitignore only; old records must remain readable. Do not silently drop rows on path resolution failure.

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

- Receipt: docs/engineering/tasks/交付-PF-EFF-04.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
