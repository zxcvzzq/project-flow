---
title: Task book · PF-CONTRACT-01-AUD
doc_type: task
status: READY
owner: dsh-audit
reviewer: lead
verified_against: df9446e
risk: L3
---

# Task book · PF-CONTRACT-01-AUD Independent audit of the PF-CONTRACT-01 dispatch seal

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: df9446e
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-CONTRACT-01-AUD/**, docs/engineering/tasks/交付-PF-CONTRACT-01-AUD.md, docs/engineering/tasks/PF-CONTRACT-01-AUD.task.json, docs/engineering/tasks/任务书-PF-CONTRACT-01-AUD.md, docs/engineering/experience/GEN-PF-CONTRACT-01-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/**, docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md, docs/engineering/tasks/PF-CONTRACT-01.task.json, docs/engineering/tasks/交付-PF-CONTRACT-01.md, docs/engineering/evidence/PF-CONTRACT-01/**, gate.json, package.json, models.json, models.example.json
- Risk: L3

### Required reading

- docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md (v1.1 seal format, projection, required assets, failure boundary)
- docs/engineering/tasks/PF-CONTRACT-01.task.json (C1-C6 and allowed paths)
- docs/engineering/tasks/交付-PF-CONTRACT-01.md (claims, evidence, unverified items)
- src/core/contract-seal.ts
- tests/contract-seal.test.ts

## Goals and non-goals

### Goal

Independently verify the dispatch contract seal against the v1.1 schema and the delivery receipt. Reconstruct a seal from a placeholder pointer, replay the tamper matrix for every bound asset and probe, confirm the two entry points reject before any prompt, --out, executor or ledger side effect, confirm the legacy unsealed prompt is byte-identical to the base, and run the full quality gate. Do not modify product code, tests, fixtures, the task package or the builder receipt.

### Non-goals

- No redesign of the seal format or the PF core.
- No change to product code, tests, fixtures or the builder receipt.
- No real credentials or external side effects.

## Work items

### C1. Reconstruct a seal from a placeholder pointer using an independent script or fixture. Confirm a valid sealed package dispatches and that tampering with each bound element is rejected: task_package projection, criteria, gate.json, package.json, plan, script, config, test, fixture, probe bytes, probe author/custodian, probe IDs and protected paths. Confirm a plan_version bump preserves old evidence and permits re-approval. Record exact exit codes and assert no prompt, --out file, executor sentinel or ledger entry appears on every rejection.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-AUD/C1.md`

### C2. Confirm the legacy unsealed task package still produces a prompt and stderr byte-identical to the base. Confirm a sealed prompt is rendered from the verified snapshot and that run consumes the same verified snapshot rather than rereading a changed package. Exercise task-package changes made during dispatch.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-AUD/C2.md`

### C3. Review the seal boundary for bypasses: seal must be a repository-external regular file with raw-byte sha256; all non-task assets and probes are bound to HEAD blobs; only seal_sha256 is excluded from the task-package projection; UTF-8/BOM, required asset roles, criteria canonical hash, probe author != custodian, protected path coverage and allowed_paths disjointness are enforced. Report any unverified branch or same-version seal-swap limitation.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-AUD/C3.md`

### C4. Run the full gate: node --test tests/contract-seal.test.ts, npm run check, npm run docs:check, npm run build, git diff --check, and check-return against base cf220c4 with errors=0. Confirm the delivery changes only allowed paths and that the auditor modified no product, test, fixture, task package or builder receipt.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-AUD/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Reconstruct a seal from a placeholder pointer using an independent script or fixture. Confirm a valid sealed package dispatches and that tampering with each bound element is rejected: task_package projection, criteria, gate.json, package.json, plan, script, config, test, fixture, probe bytes, probe author/custodian, probe IDs and protected paths. Confirm a plan_version bump preserves old evidence and permits re-approval. Record exact exit codes and assert no prompt, --out file, executor sentinel or ledger entry appears on every rejection. | docs/engineering/evidence/PF-CONTRACT-01-AUD/C1.md |
| C2 | Confirm the legacy unsealed task package still produces a prompt and stderr byte-identical to the base. Confirm a sealed prompt is rendered from the verified snapshot and that run consumes the same verified snapshot rather than rereading a changed package. Exercise task-package changes made during dispatch. | docs/engineering/evidence/PF-CONTRACT-01-AUD/C2.md |
| C3 | Review the seal boundary for bypasses: seal must be a repository-external regular file with raw-byte sha256; all non-task assets and probes are bound to HEAD blobs; only seal_sha256 is excluded from the task-package projection; UTF-8/BOM, required asset roles, criteria canonical hash, probe author != custodian, protected path coverage and allowed_paths disjointness are enforced. Report any unverified branch or same-version seal-swap limitation. | docs/engineering/evidence/PF-CONTRACT-01-AUD/C3.md |
| C4 | Run the full gate: node --test tests/contract-seal.test.ts, npm run check, npm run docs:check, npm run build, git diff --check, and check-return against base cf220c4 with errors=0. Confirm the delivery changes only allowed paths and that the auditor modified no product, test, fixture, task package or builder receipt. | docs/engineering/evidence/PF-CONTRACT-01-AUD/C4.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: read-only audit; only `docs/engineering/evidence/PF-CONTRACT-01-AUD/**`, the audit receipt, this task book/package and the audit experience note may be written. `src/**`, `tests/**`, `gate.json`, `package.json`, the builder task package and the builder receipt are forbidden.
- Transactions and side effects: use unique temporary repositories under `$TMPDIR`; do not call the network, consume credentials or write product data; remove temporary repositories after collecting evidence.
- Idempotency and concurrency: rerun each positive/negative probe from a fresh temp repo; never reuse a seal or fixture mutated by a previous probe; record the exact command and exit code.
- Rejection paths: every tamper case must exit 2 before a prompt, `--out` file, executor sentinel or ledger entry is created; capture stdout/stderr and the directory listing as evidence.
- Red lines: do not accept the builder receipt or its test output as independent evidence; rebuild the seal and replay the matrix in this repository.

## Experience

- LESSON-GEN-003 (kit): independently rerun the actual result; do not trust a builder's successful output. Applied by rebuilding the seal and replaying every tamper case.
- Project ledger search for auditor + contract-seal returned no match.

## Document impact

- Note: Audit evidence only; the seal schema and delivery are frozen by the builder.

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

- [ ] Do not accept the builder receipt or test output as independent evidence; rerun every probe.
- [ ] Do not modify the task package or tests to make a probe pass.
- [ ] Do not report a check as passed if it was skipped or run in a copy whose bytes differ from the delivery.

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: One-line result, Criteria matrix, Changed files, Verification evidence, Unverified, Self-decisions, Human review required, Experience delivery check, Findings, Decisions required
- Word limit: no fixed limit; evidence tables first, keep prose under 1,500 words.

## Verification plan

- Static checks: `node --test tests/contract-seal.test.ts`, `npm run check`, `npm run docs:check`, `npm run build`, `git diff --check`; record each exit code.
- Unit/integration: C1 rebuild + tamper matrix; C2 byte-identical legacy prompt and sealed-snapshot reuse; C3 boundary review; C4 full gate and scope check. Each criterion records commands, exit codes and evidence paths.
- Negative cases: malformed seal, missing/mislabeled asset, changed criteria, changed HEAD blob, probe author=custodian, probe outside protected paths and seal inside repo must exit 2 with no prompt, `--out`, executor sentinel or ledger entry.
- Unverified: Windows/Linux execution, a real approver/probe handoff, same-version seal swap after approval, and the formal gate environment.

## 派单预算

- Effective minutes: 70
- Extension minutes: 25
- Source: package
- Confidence: medium
- Basis: L3 executable audit of one verification module and two entry points; tamper matrix and full check.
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

- Receipt: docs/engineering/tasks/交付-PF-CONTRACT-01-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
