---
title: Task book · PF-CONTRACT-01-FIX-AUD
doc_type: task
status: READY
owner: dsh-audit
reviewer: lead
verified_against: 9132354
risk: L3
---

# Task book · PF-CONTRACT-01-FIX-AUD Independent audit of the managed seal gate

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 9132354
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/**, docs/engineering/tasks/交付-PF-CONTRACT-01-FIX-AUD.md, docs/engineering/tasks/PF-CONTRACT-01-FIX-AUD.task.json, docs/engineering/tasks/任务书-PF-CONTRACT-01-FIX-AUD.md, docs/engineering/experience/GEN-PF-CONTRACT-01-FIX-AUD.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, src/**, tests/**, docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md, docs/engineering/tasks/PF-CONTRACT-01.task.json, docs/engineering/tasks/交付-PF-CONTRACT-01.md, docs/engineering/tasks/PF-CONTRACT-01-FIX.task.json, docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md, docs/engineering/evidence/PF-CONTRACT-01/**, docs/engineering/evidence/PF-CONTRACT-01-FIX/**, docs/engineering/evidence/PF-CONTRACT-01-AUD/**, gate.json, package.json, models.json, models.example.json
- Risk: L3

### Required reading

- docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md (v1.1 seal format and §5 failure boundary)
- docs/engineering/tasks/PF-CONTRACT-01-FIX.task.json (C1-C4 and allowed paths)
- docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md (claims, evidence, unverified items)
- docs/engineering/evidence/PF-CONTRACT-01-AUD/C3.md (the original P1 bypass and its reproduction)
- src/commands/managed-job.ts
- src/core/contract-seal.ts

## Goals and non-goals

### Goal

Independently verify that the managed-run entry now enforces the dispatch contract seal before any side effect, that the original bypass is closed, that valid sealed and legacy unsealed packages keep their behavior, and that the fix did not touch the frozen seal module or the other entry points. Rebuild the seal and replay the rejection probes yourself; do not accept the builder receipt or its test output as evidence.

### Non-goals

- No redesign of the seal format or the managed-run architecture.
- No change to product code, tests, fixtures, task packages or the builder receipt.
- No real credentials or external side effects.

## Work items

### C1. Reconstruct the original bypass and prove it is closed. With a sealed package whose task package bytes or plan_version do not match its approved seal, run both `dispatch` and `run --managed`; both must exit 2 before a state directory, journal event, attempt record or executor sentinel exists, and the managed ledger root must be byte-identical before and after. A valid sealed package must still be accepted and launched, and a legacy unsealed package must remain accepted with its prior behavior.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C1.md`

### C2. Verify the seal check consumes one byte snapshot and runs before every side effect. Show that changing only the worktree bytes (for example appending a newline, JSON semantics unchanged) is rejected with `ManagedJobInputError`/exit 2 and leaves the ledger root absent or byte-identical; restoring the committed bytes makes the same package pass. Review the code path to confirm the file is read once and verifyContractSeal runs after parsing but before mkdirSync(stateDir), ledger.commitState and launchAttempt.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C2.md`

### C3. Run the full quality gate independently: `node --test tests/managed-job-cli.test.ts`, `npm run check`, `npm run docs:check`, `npm run build`, `git diff --check`, and check-return against base 321c7e5 with errors=0. Confirm the delivery changes only allowed paths and that the auditor modified no product code, tests, fixtures, task package or builder receipt.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C3.md`

### C4. Review the boundary: src/cli.ts, src/commands/dispatch.ts, src/commands/run.ts, src/core/contract-seal.ts, the frozen schema and the original task package must be unchanged; no alternate managed entry path may skip the check; ContractSealError must map to ManagedJobInputError/exit 2 rather than an internal error. Record residual P2 limitations from the original audit that this fix does not address.

- Evidence: `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C4.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Both entry points reject a tampered sealed package with exit 2 and no state directory, journal event, attempt record, executor sentinel or ledger change; valid sealed and legacy unsealed packages retain their behavior. | docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C1.md |
| C2 | A worktree-only byte change is rejected before side effects, restoring the committed bytes passes, the file is read once, and the check is before mkdirSync/commitState/launchAttempt. | docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C2.md |
| C3 | Targeted test, full check, docs:check, build, diff check and check-return all pass; scope is limited to allowed paths. | docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C3.md |
| C4 | The frozen seal module and the other entry points are unchanged; no alternate managed path skips the check; errors map to exit 2; residual P2s are recorded. | docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C4.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: read-only audit; only `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/**`, the audit receipt, this task book/package and the audit experience note may be written. `src/**`, `tests/**`, `gate.json`, `package.json`, the fix task package, the builder receipt and the builder evidence are forbidden.
- Transactions and side effects: use unique temporary repositories under `$TMPDIR`; do not call the network, consume credentials or write product data; remove temporary repositories after collecting evidence.
- Idempotency and concurrency: rerun each positive/negative probe from a fresh temp repo; never reuse a seal or fixture mutated by a previous probe; record the exact command and exit code.
- Rejection paths: every tamper case must exit 2 before a prompt, `--out` file, executor sentinel or ledger entry is created; capture stdout/stderr and the directory listing as evidence.
- Red lines: do not accept the builder receipt or its test output as independent evidence; rebuild the seal and replay the matrix in this repository.

## Experience

- LESSON-GEN-003 (kit): independently rerun the actual result; do not trust a builder's successful output. Applied by rebuilding the seal and replaying the original bypass plus the worktree-byte probe.
- Project ledger search for auditor + managed seal returned no match.

## Document impact

- Note: Audit evidence only; the seal schema and the fix are frozen by the builder.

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

- Static checks: `node --test tests/managed-job-cli.test.ts`, `npm run check`, `npm run docs:check`, `npm run build`, `git diff --check`; record each exit code.
- Unit/integration: C1 rebuild the original bypass with a sealed task package and prove both entry points now reject; C2 worktree-byte probe and pre-side-effect review; C3 full gate and scope check; C4 boundary review.
- Negative cases: tampered task package bytes, plan_version mismatch, worktree-only newline, malformed seal; each must exit 2 with no state directory, journal, attempt, sentinel or ledger entry.
- Unverified: Windows/Linux execution, a real external approver/seal, concurrent managed intake, and the formal KIE gate environment.

## 派单预算

- Effective minutes: 45
- Extension minutes: 15
- Source: package
