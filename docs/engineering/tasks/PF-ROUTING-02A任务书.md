---
title: Task book · PF-ROUTING-02A
doc_type: task
status: READY
owner: unassigned
reviewer: codex-main
verified_against: 7421646
risk: L1
---

# Task book · PF-ROUTING-02A Separate delivery from process success

## Basic info

- Role: builder
- Reviewer: codex-main
- Review level: L1
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 7421646
- Read-only: no
- Allowed paths: src/core/task-package.ts, src/core/brief.ts, src/core/agent-runs.ts, src/core/delivery.ts, src/core/receipt.ts, src/core/rules.ts, src/commands/run.ts, src/commands/brief.ts, src/commands/check-return.ts, src/commands/dispatch.ts, src/cli.ts, tests/task-package.test.ts, tests/task-package-core.test.ts, tests/brief.test.ts, tests/brief-core.test.ts, tests/run.test.ts, tests/dispatch.test.ts, tests/check-return.test.ts, tests/agent-runs.test.ts, tests/delivery.test.ts, README.md, docs/DESIGN.md, skills/project-flow-builder/SKILL.md, skills/project-flow/SKILL.md, docs/engineering/tasks/交付-PF-ROUTING-02A.md, docs/engineering/experience/**
- Forbidden paths: docs/kit/**, dsh-plugin/**, models.json, .flow.json, docs/engineering/tasks/PF-ROUTING-02A.task.json, docs/engineering/tasks/PF-ROUTING-02A任务书.md, docs/engineering/plans/PF-ROUTING-02.md
- Risk: L1

### Required reading

- docs/engineering/plans/PF-ROUTING-02.md (三、02A 的交付契约)
- src/commands/run.ts
- src/core/task-package.ts
- src/core/brief.ts
- src/commands/check-return.ts
- src/core/receipt.ts
- tests/run.test.ts

## Goals and non-goals

### Goal

Make PF dispatch decide delivered separately from process ok: parse and render the task-package estimate/delivery contract, freeze the designated dispatch chain in preview, verify a receipt and optional commit produced by this attempt, optionally run check-return, write the terminal delivery facts to the compatibility ledger, and require the six-field escalation template for new task packages while keeping old packages and receipts readable.

### Non-goals

- No KIE edits. No managed jobs, deadline timers, reassignment, or DSH notification receiver (that is 02B). No score formula, weights, model-feedback changes, or audit scoring (that is 02C). No provider calls, no real supplier inference, no production data. No push, no formal gate, no models.json or .flow.json edits. Do not change KIE P3/P4 product code.

## Work items

### A1. Add optional top-level estimate and delivery to the shared task-package parser. estimate requires a positive integer minutes and non-empty basis; optional extensionMinutes is a positive integer defaulting to ceil(minutes * 0.5), confidence is low|medium|high, primary is a non-empty alias, agent/model/effort are optional strings (effort may be null), fallback is a non-empty alias array, and calls/tokens are positive integers or null. delivery.requireCommit and delivery.checkReturn are booleans defaulting to false; delivery.base is an optional non-empty git ref defaulting to HEAD. An absent estimate block means 30 minutes and source=default; an absent delivery block means both flags false. Invalid present values exit 2 and name the exact field. Brief replaces the hard-coded "do not git add / commit / push" Delivery line with instructions derived from delivery: requireCommit=true demands a commit (no push), false leaves changes uncommitted; checkReturn is stated. Brief renders a ## 派单预算 section with effective minutes, extension, source, confidence, basis, primary/fallback identities, calls/tokens and delivery flags, and a ## 需要决定 template with the six fields needs/blocking/question/options/recommendation/consequence plus the fixed 待你决定（N 项） instruction. Old packages still render every existing section.

- Evidence: TODO

### A2. run --dry-run --json returns estimate and delivery details plus the frozen primary and ordered fallback identities. When estimate.primary is present it pins the first candidate only if it resolves to exactly one configured executor; a triple-only assignment must resolve uniquely; ambiguous, unknown, forbidden or read-only-mismatched assignments exit 2 before any process. Without estimate.primary the existing profile behavior is unchanged. Dry-run starts no process and writes no ledger. Resolved setup/base SHA and delivery flags appear in preview and result. Brief and preview parse the same task package bytes and report the same estimate/delivery facts.

- Evidence: TODO

### A3. Separate delivered from ok in RunResult, JSON output and the agent-runs row. exit 0 with a valid receipt means delivered=true. A receipt is valid only when it is produced or replaced by this attempt, sits at the agreed path, parses as an existing receipt with the six required front-matter fields and a non-empty body, and belongs to this task. The stdout channel writes atomically through a temporary file plus rename; the file channel snapshots the receipt before launch and rejects an unchanged pre-existing file. Missing, empty, chat-only, stale or wrong-path receipts map to missing_receipt or invalid_receipt with delivered=false, ok=false and CLI exit 1. The v1 quota/agent-run projection keeps the process exitCode 0 and failure=other so old readers do not count a success sample. A nonzero process exit records the real code and never invents delivery.

- Evidence: TODO

### A4. When delivery.requireCommit is true, resolve delivery.base (default HEAD) before launch and require at least one new commit descendant of that base. The commit must include the agreed receipt path, the receipt blob at HEAD must be byte-identical to the verified receipt, every changed path must be inside allowed_paths, no changed path may be inside forbidden_paths, and the base may not be rewritten. Missing commit maps to missing_commit; non-descendant, forbidden/extra path, or receipt-blob mismatch maps to invalid_commit; both set delivered=false, ok=false, CLI exit 1 and leave the worktree intact. When false the commit check is skipped and old packages remain compatible.

- Evidence: TODO

### A5. When delivery.checkReturn is true, after receipt and commit checks invoke the existing check-return with the exact task package, receipt, repo and resolved base plus --json, and persist the command, exitCode, errors, warnings and a report reference. A nonzero check-return maps to verification_failed with delivered=true, ok=false and CLI exit 1; warnings alone do not fail; an unavailable checker or unparsable checker output is an infrastructure failure distinct from a content failure. The check must not recurse into another dispatch or edit the receipt. When the new estimate or delivery contract is present, the receipt must contain ## 需要决定; entries require all six fields, needs must be user|lead|astra, blocking must be true|false, and the other four values must be non-empty. A missing field is named in the finding; legacy packages and receipts without the section stay readable.

- Evidence: TODO

### A6. Prove with fake executors and a temporary git repository: a FIX4-style exit 0 with empty output is missing_receipt and CLI exit 1; stdout and file receipt channels succeed; empty, stale, wrong-task and symlink-escape receipts fail; missing, non-descendant, extra-path and receipt-mismatch commits fail; check-return warning, error and infrastructure cases are distinguished; a nonzero process with partial artifacts keeps the real code; dry-run starts no process and writes no ledger; old packages, old receipts and old ledger rows still parse; the same task package renders the same estimate/delivery in brief and preview; a real local short subprocess verifies the CLI exit code separately from the process code. Run npm run check, npm run docs:check when docs change, and flow check-return --base=<setup SHA>. Write the receipt with criterion-by-criterion results, exact commands and exit codes, red-before-green evidence, changed files, unverified items, the six-field ## 需要决定 section, and the 经验系统交付检查 section. Do not call a real provider.

- Evidence: TODO

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | Add optional top-level estimate and delivery to the shared task-package parser. estimate requires a positive integer minutes and non-empty basis; optional extensionMinutes is a positive integer defaulting to ceil(minutes * 0.5), confidence is low\|medium\|high, primary is a non-empty alias, agent/model/effort are optional strings (effort may be null), fallback is a non-empty alias array, and calls/tokens are positive integers or null. delivery.requireCommit and delivery.checkReturn are booleans defaulting to false; delivery.base is an optional non-empty git ref defaulting to HEAD. An absent estimate block means 30 minutes and source=default; an absent delivery block means both flags false. Invalid present values exit 2 and name the exact field. Brief replaces the hard-coded "do not git add / commit / push" Delivery line with instructions derived from delivery: requireCommit=true demands a commit (no push), false leaves changes uncommitted; checkReturn is stated. Brief renders a ## 派单预算 section with effective minutes, extension, source, confidence, basis, primary/fallback identities, calls/tokens and delivery flags, and a ## 需要决定 template with the six fields needs/blocking/question/options/recommendation/consequence plus the fixed 待你决定（N 项） instruction. Old packages still render every existing section. | TODO |
| A2 | run --dry-run --json returns estimate and delivery details plus the frozen primary and ordered fallback identities. When estimate.primary is present it pins the first candidate only if it resolves to exactly one configured executor; a triple-only assignment must resolve uniquely; ambiguous, unknown, forbidden or read-only-mismatched assignments exit 2 before any process. Without estimate.primary the existing profile behavior is unchanged. Dry-run starts no process and writes no ledger. Resolved setup/base SHA and delivery flags appear in preview and result. Brief and preview parse the same task package bytes and report the same estimate/delivery facts. | TODO |
| A3 | Separate delivered from ok in RunResult, JSON output and the agent-runs row. exit 0 with a valid receipt means delivered=true. A receipt is valid only when it is produced or replaced by this attempt, sits at the agreed path, parses as an existing receipt with the six required front-matter fields and a non-empty body, and belongs to this task. The stdout channel writes atomically through a temporary file plus rename; the file channel snapshots the receipt before launch and rejects an unchanged pre-existing file. Missing, empty, chat-only, stale or wrong-path receipts map to missing_receipt or invalid_receipt with delivered=false, ok=false and CLI exit 1. The v1 quota/agent-run projection keeps the process exitCode 0 and failure=other so old readers do not count a success sample. A nonzero process exit records the real code and never invents delivery. | TODO |
| A4 | When delivery.requireCommit is true, resolve delivery.base (default HEAD) before launch and require at least one new commit descendant of that base. The commit must include the agreed receipt path, the receipt blob at HEAD must be byte-identical to the verified receipt, every changed path must be inside allowed_paths, no changed path may be inside forbidden_paths, and the base may not be rewritten. Missing commit maps to missing_commit; non-descendant, forbidden/extra path, or receipt-blob mismatch maps to invalid_commit; both set delivered=false, ok=false, CLI exit 1 and leave the worktree intact. When false the commit check is skipped and old packages remain compatible. | TODO |
| A5 | When delivery.checkReturn is true, after receipt and commit checks invoke the existing check-return with the exact task package, receipt, repo and resolved base plus --json, and persist the command, exitCode, errors, warnings and a report reference. A nonzero check-return maps to verification_failed with delivered=true, ok=false and CLI exit 1; warnings alone do not fail; an unavailable checker or unparsable checker output is an infrastructure failure distinct from a content failure. The check must not recurse into another dispatch or edit the receipt. When the new estimate or delivery contract is present, the receipt must contain ## 需要决定; entries require all six fields, needs must be user\|lead\|astra, blocking must be true\|false, and the other four values must be non-empty. A missing field is named in the finding; legacy packages and receipts without the section stay readable. | TODO |
| A6 | Prove with fake executors and a temporary git repository: a FIX4-style exit 0 with empty output is missing_receipt and CLI exit 1; stdout and file receipt channels succeed; empty, stale, wrong-task and symlink-escape receipts fail; missing, non-descendant, extra-path and receipt-mismatch commits fail; check-return warning, error and infrastructure cases are distinguished; a nonzero process with partial artifacts keeps the real code; dry-run starts no process and writes no ledger; old packages, old receipts and old ledger rows still parse; the same task package renders the same estimate/delivery in brief and preview; a real local short subprocess verifies the CLI exit code separately from the process code. Run npm run check, npm run docs:check when docs change, and flow check-return --base=<setup SHA>. Write the receipt with criterion-by-criterion results, exact commands and exit codes, red-before-green evidence, changed files, unverified items, the six-field ## 需要决定 section, and the 经验系统交付检查 section. Do not call a real provider. | TODO |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

Operator OP-003/OP-002 matched by theme (git worktree hooks, warning consumers); project L-001/L-002 matched; generic LESSON-GEN-001/013 matched. Selected the three most transferable: cross-entry consistency, shared judgement plus warning format, and guard-must-red.

### L-001 (hit: project ledger: tag 测试)

- Rule: Before sharing a cross-entry decision, add a consistency test that feeds the same no-record input to both entries; only then extract a shared pure function.
- Why: brief, preview and run must agree on estimate/delivery and receipt validity.
- Evidence: docs/engineering/ledger/经验台账.md L-001

### L-002 (hit: project ledger: tag 回执)

- Rule: Converge the decision into a shared pure function that accepts unknown input and reuse the downstream format placeholder semantics; lock both red and green with positive/negative tests.
- Why: The same delivery contract is consumed by brief, run, agent-runs and check-return.
- Evidence: docs/engineering/ledger/经验台账.md L-002

### LESSON-GEN-013 (hit: kit/06-通用经验: tag 门禁)

- Rule: A guard or gate must be shown to fail before it is trusted; prevent cache-based false green.
- Why: The central risk is treating exit 0 as success without a receipt.
- Evidence: kit/06-通用经验/LESSON-GEN-013-守卫与门禁可证伪.md

### Rejected

- OP-003: No hook or linked-worktree change in this batch.
- OP-002: No new stderr warning in an existing passthrough contract; check-return JSON is the interface.

## Document impact

- Needs update: `README.md`
- Needs update: `docs/DESIGN.md`
- Needs update: `skills/project-flow-builder/SKILL.md`
- Needs update: `skills/project-flow/SKILL.md`
- Note: Record the estimate/delivery fields, delivered versus ok, failure names, legacy projection and the six-field escalation template.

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

- [ ] Never count exit 0 without a valid, attempt-owned receipt as success; the old v1 projection must keep exitCode 0 with failure=other so old readers do not add a success sample.
- [ ] Never weaken or bypass check-return, allowed_paths, forbidden_paths, or the read-only auditor boundary.
- [ ] Do not rewrite the setup commit or amend history; commit validation must reject a non-descendant base.
- [ ] Do not write models.json, .flow.json, provider credentials, or production data.
- [ ] This batch sets delivery.requireCommit=true. The generated legacy Delivery section still says "do not git add / commit / push"; that stale line is the defect A1 must remove and does not apply here. Stage and commit the implementation and receipt yourself (never push), then report the commit SHA.

## Output schema

- Table columns: criterion | result | evidence
- Fixed sections: 判据复核, 验证证据, 变更文件, 未验证, 需要决定, 经验系统交付检查, 自决记录
- Word limit: 1800

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02A.md
- Hand off to the reviewer; do not git add / commit / push
- Report back: changed files, commands and exit codes, unverified items, deviations
