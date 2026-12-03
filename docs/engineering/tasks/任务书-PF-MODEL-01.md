---
title: Task book · PF-MODEL-01
doc_type: task
status: READY
owner: unassigned
reviewer: codex-main
verified_against: TODO
risk: L1
---

# Task book · PF-MODEL-01 Adaptive model selection by task purpose

## Basic info

- Role: builder
- Reviewer: codex-main
- Review level: L1
- Repository: TODO
- HEAD: TODO
- Read-only: no
- Allowed paths: src/cli.ts, src/commands/run.ts, src/commands/agent-runs.ts, src/commands/model-feedback.ts, src/core/models.ts, src/core/model-routing.ts, src/core/agent-runs.ts, tests/models.test.ts, tests/run.test.ts, tests/agent-runs.test.ts, tests/model-routing.test.ts, models.example.json, README.md, docs/DESIGN.md, docs/engineering/tasks/交付-PF-MODEL-01.md, docs/engineering/experience/**
- Forbidden paths: docs/kit/**, dsh-plugin/**, models.json, .flow.json
- Risk: L1

### Required reading

- src/commands/run.ts
- src/core/models.ts
- src/commands/agent-runs.ts
- models.example.json

## Goals and non-goals

### Goal

Add an opt-in feedback loop to flow run. Model candidates remain grouped by profile, real attempt results and reviewer-confirmed delivery outcomes adjust subsequent ordering, and dry-run explains scores without starting a model.

### Non-goals

- Provider probes, paid/live model calls during verification, routing to installed agents without a configured adapter, changes to external agent settings, autonomous review, new MCP endpoints, commits or pushes.

## Work items

### MR1. Configure adaptive: true on individual profiles (validated boolean); omitted/false keeps legacy order and output. Enable only builder and ops in model example; preserve all pools, model IDs, roles, fallback limit and initial order. A profile is a task purpose and --profile still selects it. Apply adaptation only to builder/ops task roles, so audit/review remain static. An explicit adaptive profile from audit/review must fail before spawn instead of silently handing audit to an adaptive write-capable pool. Legacy static configs retain previous behavior; document the need for a read-only audit executor. Gemini remains outside all candidate pools. No additional provider adapter.

- Evidence: TODO

### MR2. Compute deterministic candidate weights for opted-in runs before maxAttempts. Static rank 0, -2, -4, ... plus the sum for each candidate's newest qualifying attempt per distinct prior task (latest five within 30 days). Match project/role/profile/alias, executor, actual model name and effort. Exclude current task from learning for its own retries. Record actual model name and effort for new rows through the existing ledger, backward compatible with old rows and runs consuming the old projection. Execution exit 0 adds +1, nonzero other -1, quota/auth neutral. Execution and quality are distinct. Tie with declared order. No eligible evidence gives existing order; manual invalid/bad rows do not silently count, and read errors fail clearly before dispatch or explicitly degrade with diagnostics. Existing same-run quota-only fallback/auth stop and legacy exit codes stay intact.

- Evidence: TODO

### MR3. Add flow model-feedback --run=<runId> --outcome=accepted|changes-requested --reason=<text> [--dir=<dir>] [--json]. Bind feedback to exactly one real successful attempt in agent-runs for the run; reject no match, ambiguity and unsuccessful runs. Credit accepted +4, changes-requested -4 on top of execution. One immutable feedback record per run using an atomic exclusive publication, safe under retries/concurrency, with outcome/reason and run identity. Same feedback can be idempotent; conflicting duplicate cannot add or replace a rating. Validate identifier as a filename component and use project-local evidence. User documents judge delivery. Never infer it from exit 0 or model self-rating. Keep missing feedback neutral and quota/auth neutral.

- Evidence: TODO

### MR4. Expose candidate order, baseline, execution score, review score and samples through flow run --dry-run in human and JSON. Preview performs no process launch or output writes; preserve existing result shape for legacy configs. Explain optional enablement/default routing, feedback versus process result, score horizon, weak/small history, alias repoint, scope, and examples in README and DESIGN. README covers the local installed-inventory distinction without adding a required dependency on the user-owned inventory file.

- Evidence: TODO

### MR5. Tests exercise real CLI entry points with fake executors, focusing on end-to-end first choice changing with prior outcome, identity and role/purpose isolation, current-task/history-window handling, legacy config and rows, score explanation and preview no writes, feedback malformed/duplicate, quota/auth fallback, and protected reviewer/adaptive-profile mix. npm run check and local doc check. Write receipt with baseline, evidence, unverified, autonomous decisions, manual review and experience. Do not run real gate or provider executors.

- Evidence: TODO

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| MR1 | Configure adaptive: true on individual profiles (validated boolean); omitted/false keeps legacy order and output. Enable only builder and ops in model example; preserve all pools, model IDs, roles, fallback limit and initial order. A profile is a task purpose and --profile still selects it. Apply adaptation only to builder/ops task roles, so audit/review remain static. An explicit adaptive profile from audit/review must fail before spawn instead of silently handing audit to an adaptive write-capable pool. Legacy static configs retain previous behavior; document the need for a read-only audit executor. Gemini remains outside all candidate pools. No additional provider adapter. | TODO |
| MR2 | Compute deterministic candidate weights for opted-in runs before maxAttempts. Static rank 0, -2, -4, ... plus the sum for each candidate's newest qualifying attempt per distinct prior task (latest five within 30 days). Match project/role/profile/alias, executor, actual model name and effort. Exclude current task from learning for its own retries. Record actual model name and effort for new rows through the existing ledger, backward compatible with old rows and runs consuming the old projection. Execution exit 0 adds +1, nonzero other -1, quota/auth neutral. Execution and quality are distinct. Tie with declared order. No eligible evidence gives existing order; manual invalid/bad rows do not silently count, and read errors fail clearly before dispatch or explicitly degrade with diagnostics. Existing same-run quota-only fallback/auth stop and legacy exit codes stay intact. | TODO |
| MR3 | Add flow model-feedback --run=<runId> --outcome=accepted\|changes-requested --reason=<text> [--dir=<dir>] [--json]. Bind feedback to exactly one real successful attempt in agent-runs for the run; reject no match, ambiguity and unsuccessful runs. Credit accepted +4, changes-requested -4 on top of execution. One immutable feedback record per run using an atomic exclusive publication, safe under retries/concurrency, with outcome/reason and run identity. Same feedback can be idempotent; conflicting duplicate cannot add or replace a rating. Validate identifier as a filename component and use project-local evidence. User documents judge delivery. Never infer it from exit 0 or model self-rating. Keep missing feedback neutral and quota/auth neutral. | TODO |
| MR4 | Expose candidate order, baseline, execution score, review score and samples through flow run --dry-run in human and JSON. Preview performs no process launch or output writes; preserve existing result shape for legacy configs. Explain optional enablement/default routing, feedback versus process result, score horizon, weak/small history, alias repoint, scope, and examples in README and DESIGN. README covers the local installed-inventory distinction without adding a required dependency on the user-owned inventory file. | TODO |
| MR5 | Tests exercise real CLI entry points with fake executors, focusing on end-to-end first choice changing with prior outcome, identity and role/purpose isolation, current-task/history-window handling, legacy config and rows, score explanation and preview no writes, feedback malformed/duplicate, quota/auth fallback, and protected reviewer/adaptive-profile mix. npm run check and local doc check. Write receipt with baseline, evidence, unverified, autonomous decisions, manual review and experience. Do not run real gate or provider executors. | TODO |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

Operator ledger: OP-001, OP-004, OP-005 matched; project ledger: no match; generic library: LESSON-GEN-001 and LESSON-GEN-011 matched. Queried via lesson suggest --include-kit for builder and dispatch/config/ledger terms.

### LESSON-GEN-001 (hit: kit/06-通用经验:路由与配置测试)

- Rule: Prove the real CLI and target configuration were exercised, then test both a known-good route and the negative case.
- Why: Avoid a test passing because the wrong profile, ledger, or subcommand was read.
- Evidence: kit/06-通用经验/LESSON-GEN-001-测试目标与独立判据.md §证据与验证

### LESSON-GEN-011 (hit: kit/06-通用经验:配置生效)

- Rule: Verify the edited configuration is actually loaded before using results to explain behavior.
- Why: Use explicit fixture --models and inspect the dry-run score and selected route.
- Evidence: kit/06-通用经验/LESSON-GEN-011-环境差异复现确认生效层.md §证据与验证

### Rejected

- OP-001: Project-local score data does not introduce an external user-wide state store.
- OP-004: No managed ignore or scaffold content merge.
- OP-005: No document checker behavior changes.

## Document impact

- Needs update: `README.md`
- Needs update: `docs/DESIGN.md`
- Note: Document profile opt-in, weighting, feedback persistence, dry-run, role and runtime contracts.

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

- [ ] TODO

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 改动文件、验证证据、未验证、经验系统交付检查
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-MODEL-01.md
- Hand off to the reviewer; do not git add / commit / push
- Report back: changed files, commands and exit codes, unverified items, deviations
