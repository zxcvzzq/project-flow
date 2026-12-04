---
title: Task book · PF-EFF-06-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 6b2046a7e746da1e9e1f9a8b42b48bd6052cdb55
risk: L2
---

# Task book · PF-EFF-06-AUD PF-EFF-06 independent audit: scope, external ledger and receipt integration

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-06-aud
- HEAD: 6b2046a7e746da1e9e1f9a8b42b48bd6052cdb55
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-EFF-06-AUD/**, docs/engineering/tasks/交付-PF-EFF-06-AUD.md, docs/engineering/tasks/PF-EFF-06-AUD.task.json, docs/engineering/tasks/任务书-PF-EFF-06-AUD.md, docs/engineering/experience/GEN-PF-EFF-06-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/**, models.json, models.example.json, docs/engineering/tasks/PF-EFF-06.task.json, docs/engineering/tasks/交付-PF-EFF-06.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-06.md
- docs/engineering/evidence/PF-EFF-06/C1.md
- docs/engineering/evidence/PF-EFF-06/C2.md
- docs/engineering/evidence/PF-EFF-06/C3.md
- docs/engineering/evidence/PF-EFF-06/C4.md

## Goals and non-goals

### Goal

Independently verify the PF-EFF-06 integration: one path-declaration matcher at run/dispatch/check-return before any git call, default project-status/scorecard scans of the external runner ledger, and check-return using the receipt-fact/sealing helpers rather than a second parser. Reproduce the red-before-green and the full suite; report any remaining duplicate matcher, env-only scan, or unsealed receipt path.

### Non-goals

- No new product fix.
- No lane protocol or calibration change.
- No scan of unrelated project roots.

## Work items

### C1. Build a task package with a middle wildcard (for example tool*.ts) and a malformed declaration. check-return, dispatch and run must all exit 2 before any git command or executor call, name the declaration verbatim, and leave no out file or partition. Confirm no private pathMatches clone remains and the new static pin would fail if one is reintroduced.

- Evidence: `docs/engineering/evidence/PF-EFF-06-AUD/C1.md`

### C2. With no FLOW_HOME and no FLOW_SCORECARD_ROOTS, project-status and scorecard must include the current clone external runner-ledger partition. A fake executor flow run must leave zero in-worktree agent-runs/quota and the partition rows must be readable; byte-identical overlap collapses once, same-key different content is retained.

- Evidence: `docs/engineering/evidence/PF-EFF-06-AUD/C2.md`

### C3. Delete ## 交付事实 from the working-tree receipt and confirm FACT-02 exits 1 naming both working and committed blobs; make a stale committed receipt and confirm the exact expected/actual hashes. Confirm check-return has no second fact parser and uses src/core/receipt.ts helpers.

- Evidence: `docs/engineering/evidence/PF-EFF-06-AUD/C3.md`

### C4. Quality gate: typecheck 0; full suite at least 970 passed; target regressions independently red-before-green; product diff within allowed; no push/gate; report the external ledger path and clone key.

- Evidence: `docs/engineering/evidence/PF-EFF-06-AUD/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Build a task package with a middle wildcard (for example tool*.ts) and a malformed declaration. check-return, dispatch and run must all exit 2 before any git command or executor call, name the declaration verbatim, and leave no out file or partition. Confirm no private pathMatches clone remains and the new static pin would fail if one is reintroduced. | docs/engineering/evidence/PF-EFF-06-AUD/C1.md |
| C2 | With no FLOW_HOME and no FLOW_SCORECARD_ROOTS, project-status and scorecard must include the current clone external runner-ledger partition. A fake executor flow run must leave zero in-worktree agent-runs/quota and the partition rows must be readable; byte-identical overlap collapses once, same-key different content is retained. | docs/engineering/evidence/PF-EFF-06-AUD/C2.md |
| C3 | Delete ## 交付事实 from the working-tree receipt and confirm FACT-02 exits 1 naming both working and committed blobs; make a stale committed receipt and confirm the exact expected/actual hashes. Confirm check-return has no second fact parser and uses src/core/receipt.ts helpers. | docs/engineering/evidence/PF-EFF-06-AUD/C3.md |
| C4 | Quality gate: typecheck 0; full suite at least 970 passed; target regressions independently red-before-green; product diff within allowed; no push/gate; report the external ledger path and clone key. | docs/engineering/evidence/PF-EFF-06-AUD/C4.md |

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

- [ ] Do not modify src/tests. Do not accept env-only scanning as default. Do not accept a working-tree receipt that bypasses committed-blob sealing.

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

- Effective minutes: 80
- Extension minutes: 30
- Source: package
- Confidence: medium
- Basis: L2 integration audit across four CLI entry points, two ledger readers and receipt sealing; DSH audit executor can write evidence/temp but product/test paths are forbidden.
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-06-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
