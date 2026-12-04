---
title: Task book · PF-EFF-04-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: e056887
risk: L2
---

# Task book · PF-EFF-04-AUD PF-EFF-04 independent audit: runner ledger isolation

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-04-aud
- HEAD: e056887
- Read-only: no
- Allowed paths: docs/engineering/evidence/PF-EFF-04-AUD/**, docs/engineering/tasks/交付-PF-EFF-04-AUD.md, docs/engineering/experience/GEN-PF-EFF-04-AUD.md
- Forbidden paths: src/**, tests/**, docs/engineering/plans/PF-EFFICIENCY-PILOT.md, docs/engineering/tasks/PF-EFF-04.task.json, docs/engineering/tasks/交付-PF-EFF-04.md, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- src/core/agent-runs.ts (ledger path, lock append, merge read)
- src/commands/run.ts (ledgerPaths and ledgerWarnings)
- docs/engineering/plans/PF-EFFICIENCY-PILOT.md (PF-EFF-04 outcome)
- docs/engineering/tasks/PF-EFF-04.task.json (C1-C4)
- docs/engineering/tasks/交付-PF-EFF-04.md (builder claims and evidence)

## Goals and non-goals

### Goal

Independently audit PF-EFF-04. Verify the two runner ledgers are written outside the delivery worktree for git projects, remain readable from the legacy in-repo location, and do not reappear as check-return changes. Verify two concurrent worktrees append without loss or duplication, and that a bad FLOW_HOME fails loudly. Do not modify product code.

### Non-goals

- Do not rewire project-status/scorecard default scans (PF-EFF-06). Do not migrate historical in-repo ledgers. Do not run the formal gate.

## Work items

### C1. For a git project, `flow run` writes both ledgers under `$FLOW_HOME/runner-ledger/projects/<clone-key>/docs/engineering/evidence/`, and a real run leaves `git status -uall` clean. A non-git scratch directory keeps the legacy in-worktree location.

- Evidence: `docs/engineering/evidence/PF-EFF-04-AUD/C1.md`

### C2. The external and legacy rows are both readable through `readAgentRunRecords`; byte-identical overlap collapses once, same-key content conflicts are both kept. Append uses the `<file>.lock` mechanism; a write or FLOW_HOME failure is surfaced, not silently dropped.

- Evidence: `docs/engineering/evidence/PF-EFF-04-AUD/C2.md`

### C3. Two independent git worktrees appending concurrently produce exactly one row each, no duplicates and no lost rows; the lock is cleaned up.

- Evidence: `docs/engineering/evidence/PF-EFF-04-AUD/C3.md`

### C4. The R4/R5A failure mode is reproduced and removed: a dirty in-repo ledger makes check-return name the two paths, while the new external write leaves check-return clean. typecheck 0; full suite at least 944/944; no forbidden path changed.

- Evidence: `docs/engineering/evidence/PF-EFF-04-AUD/C4.md`

### V1. Independent re-run: create your own temp git repo and worktrees, set FLOW_HOME to a fresh directory, run the real flow path, and inspect git status plus both ledger files. Do not rely only on the builder tests.

- Evidence: `docs/engineering/evidence/PF-EFF-04-AUD/V1.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | For a git project, `flow run` writes both ledgers under `$FLOW_HOME/runner-ledger/projects/<clone-key>/docs/engineering/evidence/`, and a real run leaves `git status -uall` clean. A non-git scratch directory keeps the legacy in-worktree location. | docs/engineering/evidence/PF-EFF-04-AUD/C1.md |
| C2 | The external and legacy rows are both readable through `readAgentRunRecords`; byte-identical overlap collapses once, same-key content conflicts are both kept. Append uses the `<file>.lock` mechanism; a write or FLOW_HOME failure is surfaced, not silently dropped. | docs/engineering/evidence/PF-EFF-04-AUD/C2.md |
| C3 | Two independent git worktrees appending concurrently produce exactly one row each, no duplicates and no lost rows; the lock is cleaned up. | docs/engineering/evidence/PF-EFF-04-AUD/C3.md |
| C4 | The R4/R5A failure mode is reproduced and removed: a dirty in-repo ledger makes check-return name the two paths, while the new external write leaves check-return clean. typecheck 0; full suite at least 944/944; no forbidden path changed. | docs/engineering/evidence/PF-EFF-04-AUD/C4.md |
| V1 | Independent re-run: create your own temp git repo and worktrees, set FLOW_HOME to a fresh directory, run the real flow path, and inspect git status plus both ledger files. Do not rely only on the builder tests. | docs/engineering/evidence/PF-EFF-04-AUD/V1.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

Ledger-isolation audit; no new lesson until accepted.

No candidates injected.

## Document impact

- Note: Audit does not change product docs; findings go into the audit receipt.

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

- [ ] Do not accept a silently dropped ledger write. Do not accept duplicate rows from concurrent appends. Do not accept an in-worktree ledger for a git project.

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
- Basis: Ledger path, merge and lock audit with independent temp git worktrees; no product edits. Qwen4-Max is the capable auditor.
- Primary: cc-qwen4-max-ro
- Fallback identities: cc-qwen38-flash-ro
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-04-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
