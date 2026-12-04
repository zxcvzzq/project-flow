---
title: Task book · PF-EFF-04-FIX3-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 826ff1889de7d31844e15027c15f492cb0bf21ef
risk: L2
---

# Task book · PF-EFF-04-FIX3-AUD PF-EFF-04-FIX3 independent audit: symlink alias into corrupt clone root

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-04-fix3-aud
- HEAD: 826ff1889de7d31844e15027c15f492cb0bf21ef
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-EFF-04-FIX3-AUD/**, docs/engineering/tasks/交付-PF-EFF-04-FIX3-AUD.md, docs/engineering/tasks/PF-EFF-04-FIX3-AUD.task.json, docs/engineering/tasks/任务书-PF-EFF-04-FIX3-AUD.md, docs/engineering/experience/GEN-PF-EFF-04-FIX3-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/**, models.json, models.example.json, docs/engineering/tasks/PF-EFF-04-FIX3.task.json, docs/engineering/tasks/交付-PF-EFF-04-FIX3.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-04-FIX3.md
- docs/engineering/evidence/PF-EFF-04-FIX3/C1.md (F-A1 real CLI reproduction)
- docs/engineering/evidence/PF-EFF-04-FIX3/C2.md (healthy and non-git aliases)
- src/core/agent-runs.ts (gitProjectRoot and dual-chain walk)

## Goals and non-goals

### Goal

Independently verify that a symlink alias whose target is a subdirectory of a corrupt clone root now fails closed for both flow run and flow runs, starts no executor, and writes no ledger; and that healthy worktree aliases and genuine non-git aliases keep their prior behavior. Reproduce the real CLI counterexample, not a shim-only test.

### Non-goals

- No new product fix.
- No change to the dual-chain semantics.
- No acceptance of a shim-only result in place of the real CLI counterexample.

## Work items

### C1. Build a real clone, corrupt its root .git, and pass --dir through a symlink to a subdirectory under that root. Before the fix this was F-A1 (runs exit 0; run started the executor and wrote both ledgers); after the fix both must exit 2 with AgentRunsInputError, no executor marker, no in-worktree ledger, no FLOW_HOME partition. Test both flow run and flow runs, and both reader APIs.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C1.md`

### C2. A healthy worktree subdirectory through a symlink must keep working with the external ledger; a genuine non-git nested directory through a symlink must keep the prior legacy behavior. Error messages must name the logical alias while the corrupt ancestor is named physically.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C2.md`

### C3. Quality gate: independently reproduce red-before-green on the new alias case; typecheck 0; full suite at least 963 passed; product diff no wider than allowed; no push/gate; no builder receipt/evidence modified.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C3.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Build a real clone, corrupt its root .git, and pass --dir through a symlink to a subdirectory under that root. Before the fix this was F-A1 (runs exit 0; run started the executor and wrote both ledgers); after the fix both must exit 2 with AgentRunsInputError, no executor marker, no in-worktree ledger, no FLOW_HOME partition. Test both flow run and flow runs, and both reader APIs. | docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C1.md |
| C2 | A healthy worktree subdirectory through a symlink must keep working with the external ledger; a genuine non-git nested directory through a symlink must keep the prior legacy behavior. Error messages must name the logical alias while the corrupt ancestor is named physically. | docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C2.md |
| C3 | Quality gate: independently reproduce red-before-green on the new alias case; typecheck 0; full suite at least 963 passed; product diff no wider than allowed; no push/gate; no builder receipt/evidence modified. | docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C3.md |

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

- Note: Audit evidence only.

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

- [ ] Do not modify src/tests to make a probe pass. Do not reuse builder outputs as your own. Do not accept a logical-path-only check without the physical alias case.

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
- Basis: L2 audit with real git, real symlinks and subprocess probes; DSH audit executor can write temp/evidence but product/test paths are forbidden.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-04-FIX3-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
