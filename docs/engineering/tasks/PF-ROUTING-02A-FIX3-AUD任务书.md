---
title: Task book · PF-ROUTING-02A-FIX3-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 2d81bb9
risk: L2
---

# Task book · PF-ROUTING-02A-FIX3-AUD Independent audit of PF-ROUTING-02A FIX2/FIX3 delivery semantics

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 2d81bb9
- Read-only: TODO
- Allowed paths: docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3-AUD.md, docs/engineering/evidence/PF-ROUTING-02A-FIX3-AUD/**, docs/engineering/experience/GEN-PF-ROUTING-02A-FIX3-AUD.md
- Forbidden paths: src/**, tests/**, README.md, docs/DESIGN.md, docs/engineering/tasks/PF-ROUTING-02A-FIX2.task.json, docs/engineering/tasks/PF-ROUTING-02A-FIX3.task.json, docs/engineering/tasks/PF-ROUTING-02A-FIX3-AUD.task.json, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md, docs/engineering/plans/**, docs/kit/**, skills/**, dsh-plugin/**, models.json, .flow.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, /Applications/My_everything/dsh/KIE/**
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-ROUTING-02A-FIX3.task.json (G1–G4 判据与红线)
- docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md (验证证据、未验证与自决记录)
- docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md (FIX2 的 legacy/readOnly 语义与 6 个失败)
- tests/model-routing.test.ts (FAKE_EXECUTOR 与 6 个原失败用例)
- src/commands/run.ts (attemptReceiptText / assertReadOnlyEligible / newContract)
- docs/engineering/plans/PF-ROUTING-02.md (02A 交付契约与三批边界)

## Goals and non-goals

### Goal

Independently verify that PF-ROUTING-02A FIX3 fixes the six model-routing failures without changing assertions or production code, that the combined FIX2+FIX3 delivery satisfies the 02A delivery contract, and that the recorded red-before-green evidence is reproducible. Read-only: the auditor must not modify tracked project files, run gate, commit or push.

### Non-goals

- Do not fix anything, edit tests, change production code or rewrite the receipt.
- Do not run gate, model-feedback, push, real providers or production/cloud resources.
- Do not touch the KIE tree, 8787/8812, databases or models.json.

## Work items

### H1. Delivery chain is exactly 8261b76 (setup) → e64f42a (D3) → 2d81bb9 (D4); D3 changes only tests/model-routing.test.ts, D4 changes only the FIX3 receipt; no forbidden path, no .env/models.json/PF ledger, no push.

- Evidence: `git log/show/status + receipt`

### H2. Independently run `npm run check` at 2d81bb9 (or the audit HEAD with only setup commits after D4): exit 0, 0 failed, 649 passed, typecheck included or separately exit 0.

- Evidence: `command output + exit code`

### H3. Reproduce the six red failures at 8261b76 in an isolated /tmp clone or worktree, then show 11/11 green at e64f42a; the red failure names match the six recorded in FIX2/Job output.

- Evidence: `red and green logs`

### H4. Diff review confirms no assertion was deleted, skipped or weakened: only the FAKE_EXECUTOR constant and its command gain receipt writing; production src/ is unchanged across 8261b76→2d81bb9.

- Evidence: `git diff + code inspection`

### H5. Receipt is valid: six front-matter fields, H1–H5 coverage, red-before-green pair, unverified items, decisions, experience check; check-return --base=<audit setup> exits 0/errors 0 (the CR-12 self-reference warning is the known non-blocking case).

- Evidence: `check-return output + receipt`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| H1 | Delivery chain is exactly 8261b76 (setup) → e64f42a (D3) → 2d81bb9 (D4); D3 changes only tests/model-routing.test.ts, D4 changes only the FIX3 receipt; no forbidden path, no .env/models.json/PF ledger, no push. | git log/show/status + receipt |
| H2 | Independently run `npm run check` at 2d81bb9 (or the audit HEAD with only setup commits after D4): exit 0, 0 failed, 649 passed, typecheck included or separately exit 0. | command output + exit code |
| H3 | Reproduce the six red failures at 8261b76 in an isolated /tmp clone or worktree, then show 11/11 green at e64f42a; the red failure names match the six recorded in FIX2/Job output. | red and green logs |
| H4 | Diff review confirms no assertion was deleted, skipped or weakened: only the FAKE_EXECUTOR constant and its command gain receipt writing; production src/ is unchanged across 8261b76→2d81bb9. | git diff + code inspection |
| H5 | Receipt is valid: six front-matter fields, H1–H5 coverage, red-before-green pair, unverified items, decisions, experience check; check-return --base=<audit setup> exits 0/errors 0 (the CR-12 self-reference warning is the known non-blocking case). | check-return output + receipt |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

LESSON-GEN-001 applies: judge from independent reruns, not the builder receipt. LESSON-GEN-013 applies: reproduce red first.

### LESSON-GEN-001 (hit: independent evidence)

- Rule: Rerun every criterion yourself; builder logs are cross-checks only.
- Why: This batch exists because FIX2 passed its own checks but failed the full suite.
- Evidence: docs/engineering/ledger/经验台账.md LESSON-GEN-001

### LESSON-GEN-013 (hit: guard must be shown to fail first)

- Rule: Reproduce the six failures before accepting the green run.
- Why: A fixture that never failed cannot prove the missing-receipt guard exists.
- Evidence: docs/engineering/ledger/经验台账.md LESSON-GEN-013

## Document impact

- Note: Read-only audit; only the audit receipt, evidence and GEN file are produced.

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

- [ ] Read-only audit: never modify a tracked file, never run git commit/reset/clean/checkout/stash in the audited worktree, never push.
- [ ] Verify at a fixed commit; any reproduction at an older commit must use an isolated clone/worktree under /tmp, not the audited tree.
- [ ] Do not accept the builder receipt as proof: independently run the commands and record command, exit code and counts.
- [ ] The six tests must pass because the fixture is realistic; changing or weakening assertions is a failure.
- [ ] Do not run gate, model-feedback, real providers or production resources.
- [ ] Report P0/P1/P2/P3 findings; a P0/P1 finding cannot be ACCEPTED.
- [ ] Submit the receipt via stdout only; the lead commits it after review. Do not write the receipt into the worktree.

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 改动文件、验证证据、未验证、经验系统交付检查
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 12
- Extension minutes: 6
- Source: package
- Confidence: medium
- Basis: Inspect two small commits, rerun 649 tests, reproduce six red cases in an isolated clone, and run check-return.
- Primary: role/profile default
- Fallback identities: cc-qwen38-flash-ro
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
