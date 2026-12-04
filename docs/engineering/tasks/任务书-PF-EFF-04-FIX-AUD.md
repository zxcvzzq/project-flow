---
title: Task book · PF-EFF-04-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 7fb7c23
risk: L2
---

# Task book · PF-EFF-04-FIX-AUD PF-EFF-04-FIX independent audit: fail closed on git probe failure

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-04-fix-aud
- HEAD: 7fb7c23
- Read-only: no
- Allowed paths: docs/engineering/evidence/PF-EFF-04-FIX-AUD/**, docs/engineering/tasks/交付-PF-EFF-04-FIX-AUD.md, docs/engineering/experience/GEN-PF-EFF-04-FIX-AUD.md, docs/engineering/tasks/PF-EFF-04-FIX-AUD.task.json, docs/engineering/tasks/任务书-PF-EFF-04-FIX-AUD.md
- Forbidden paths: src/**, tests/**, docs/engineering/plans/PF-EFFICIENCY-PILOT.md, docs/engineering/tasks/PF-EFF-04-FIX.task.json, docs/engineering/tasks/交付-PF-EFF-04-FIX.md, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- src/core/agent-runs.ts (gitProjectRoot three-state classification, AgentRunsInputError, ledger path and lock append)
- src/commands/run.ts (fail-closed command layer and ledger warnings)
- tests/agent-runs.test.ts (fake-git shim and probe-failure cases)
- tests/run.test.ts (command-level fail-closed cases)
- docs/engineering/tasks/PF-EFF-04-FIX.task.json (C1-C4 and red lines)
- docs/engineering/tasks/交付-PF-EFF-04-FIX.md (builder claims, evidence and unverified items)
- docs/engineering/tasks/交付-PF-EFF-04-AUD.md (audit F1 original reproduction)

## Goals and non-goals

### Goal

Independently audit PF-EFF-04-FIX. Verify that a failed git probe (missing git, timeout, permission, corrupt .git, unexpected exit) fails closed with exit 2 before any executor starts and before either ledger is written, while genuine non-git scratch directories and normal git worktrees keep their previous external-ledger behavior. Re-run the audit F1 consequence chain (fake-git shim -> flow run -> check-return) and the full quality gate. Do not modify product code.

### Non-goals

- Do not change product code, tests, task package, models, or the pilot plan.
- Do not run the formal gate or push.

## Work items

### C1. All five probe-failure classes and a corrupt .git fail closed: flow run exits 2 with a structured error naming project path and underlying git error, no stack, executor not started, and both ledgers have zero writes. Independently reproduce the fake-git shim red case on 4a94c0f and green on 5067342.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C1.md`

### C2. A genuine non-git scratch directory still writes the legacy in-repo ledgers, and a normal git worktree still writes under $FLOW_HOME/runner-ledger; existing PF-EFF-04 tests and the 944/944 baseline behavior remain.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C2.md`

### C3. No catch-all-to-empty path remains. flow runs and flow run report the same fail-closed error. The audit F1 consequence chain (shim run -> check-return) gives exit 2 with zero writes, then check-return exit 0 with no ledger finding; the pre-fix behavior is exit 1 naming both ledger paths.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C3.md`

### C4. Typecheck 0; targeted tests green; npm run check at least 955/955; no forbidden path changed; no push and no formal gate.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | All five probe-failure classes and a corrupt .git fail closed: flow run exits 2 with a structured error naming project path and underlying git error, no stack, executor not started, and both ledgers have zero writes. Independently reproduce the fake-git shim red case on 4a94c0f and green on 5067342. | docs/engineering/evidence/PF-EFF-04-FIX-AUD/C1.md |
| C2 | A genuine non-git scratch directory still writes the legacy in-repo ledgers, and a normal git worktree still writes under $FLOW_HOME/runner-ledger; existing PF-EFF-04 tests and the 944/944 baseline behavior remain. | docs/engineering/evidence/PF-EFF-04-FIX-AUD/C2.md |
| C3 | No catch-all-to-empty path remains. flow runs and flow run report the same fail-closed error. The audit F1 consequence chain (shim run -> check-return) gives exit 2 with zero writes, then check-return exit 0 with no ledger finding; the pre-fix behavior is exit 1 naming both ledger paths. | docs/engineering/evidence/PF-EFF-04-FIX-AUD/C3.md |
| C4 | Typecheck 0; targeted tests green; npm run check at least 955/955; no forbidden path changed; no push and no formal gate. | docs/engineering/evidence/PF-EFF-04-FIX-AUD/C4.md |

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

not declared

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

- [ ] Audit the frozen delivery 5067342 against base 4a94c0f; do not reuse the builder evidence as your own result.
- [ ] Every criterion must cite the command, exit code and raw output you ran.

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

- Effective minutes: 70
- Extension minutes: 30
- Source: package
- Confidence: medium
- Basis: L2 audit. Read-only sandbox denied test temp dirs (EPERM mkdtemp), so this audit uses DSH workspace-write with role-level read-only and allowed_paths/check-return enforcing no product change. Qwen paused; Copilot quota exceeded; CodeBuddy Bash denied; Grok RO cannot execute headless commands.
- Primary: dsh-audit
- Fallback identities: grok-47-ro
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: 7fb7c23

## 需要决定

- needs: lead
- blocking: true
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-EFF-04-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
