---
title: Task book · PF-MODEL-DOC-01
doc_type: task
status: READY
owner: unassigned
reviewer: codex-main
verified_against: TODO
risk: L1
---

# Task book · PF-MODEL-DOC-01 Keep document-system checks aligned with the managed inventory

## Basic info

- Role: builder
- Reviewer: codex-main
- Review level: L1
- Repository: TODO
- HEAD: TODO
- Read-only: TODO
- Allowed paths: tests/doc-system.test.ts, docs/engineering/tasks/交付-PF-MODEL-DOC-01.md, docs/engineering/experience/**
- Forbidden paths: docs/kit/**, dsh-plugin/**, .flow.json, docs/.doc-system.json, docs/README.md, docs/已装Agent与模型清单-2026-12-03.md, gate.json, src/**
- Risk: L1

### Required reading

- tests/doc-system.test.ts
- docs/.doc-system.json

## Goals and non-goals

### Goal

Fix the repository's two D6 smoke-test assumptions so adding the already managed local Agent inventory does not fail the gate. Use the maintained .doc-system.json managed list for the expected checked count and cover the repository's canonical documentation entries as a required subset.

### Non-goals

- Do not change the user's existing inventory, index, document-system config, production doc checker, gate configuration, model code, or permissions. Do not run gate, commit, or push.

## Work items

### MD1. D6 CLI test asserts successful doc check, zero errors and checked count equal to the active managed_docs list in the same ROOT. D6 config test still protects all six established canonical entries from removal, allows additional valid entries, and checks all managed docs for metadata. Future additions need no new hard-coded count.

- Evidence: TODO

### MD2. Only tests/doc-system.test.ts and the builder receipt are changed, with the focused tests and doc check passing on the original seven-document config restored to this clone. Record the expected red baseline (two D6 assertions) and check-return with the committed setup baseline. No gate here.

- Evidence: TODO

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| MD1 | D6 CLI test asserts successful doc check, zero errors and checked count equal to the active managed_docs list in the same ROOT. D6 config test still protects all six established canonical entries from removal, allows additional valid entries, and checks all managed docs for metadata. Future additions need no new hard-coded count. | TODO |
| MD2 | Only tests/doc-system.test.ts and the builder receipt are changed, with the focused tests and doc check passing on the original seven-document config restored to this clone. Record the expected red baseline (two D6 assertions) and check-return with the committed setup baseline. No gate here. | TODO |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

Operator ledger: OP-001, OP-004, OP-005 matched; project ledger: no match; generic library: LESSON-GEN-001 and LESSON-GEN-011 matched. Three sources were queried with lesson suggest --include-kit.

### OP-005 (hit: operator; tag 配置)

- Rule: Use one configuration source for membership and confirm the public checker output from it.
- Why: The old D6 assumptions duplicate the managed document inventory.
- Evidence: operator ledger OP-005; docs/engineering/tasks/交付-DOCSYS-01.md

### Rejected

- OP-001: The change has no external state.
- OP-004: The change does not manage ignore or scaffold blocks.
- LESSON-GEN-001: Existing D6 and targeted red reproduction already establish the canonical CLI target.
- LESSON-GEN-011: The baseline carries the exact loaded document registry and checks its real output.

## Document impact

- Note: The existing documents and registry are preserved. The change updates the tests to reflect the registry's actual contract.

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

- Receipt: docs/engineering/tasks/交付-PF-MODEL-DOC-01.md
- Hand off to the reviewer; do not git add / commit / push
- Report back: changed files, commands and exit codes, unverified items, deviations
