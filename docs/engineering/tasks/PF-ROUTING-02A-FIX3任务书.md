---
title: Task book · PF-ROUTING-02A-FIX3
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: e24456f
risk: L1
---

# Task book · PF-ROUTING-02A-FIX3 Fix model-routing fixtures for receipt-required delivery

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L1
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: e24456f
- Read-only: TODO
- Allowed paths: tests/model-routing.test.ts, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md, docs/engineering/experience/**
- Forbidden paths: src/**, tests/run.test.ts, tests/delivery.test.ts, tests/brief*.test.ts, README.md, docs/DESIGN.md, skills/**, docs/kit/**, dsh-plugin/**, models.json, .flow.json, docs/engineering/tasks/PF-ROUTING-02A-FIX3.task.json, docs/engineering/tasks/PF-ROUTING-02A-FIX3任务书.md, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md, docs/engineering/plans/PF-ROUTING-02.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L1

### Required reading

- tests/model-routing.test.ts (project() 的 fake executor 与 6 个失败用例)
- docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md (F4 与 6 个越界失败)
- src/commands/run.ts (legacy receipt 判定与 attemptReceiptText)
- src/core/delivery.ts (validateAttemptReceipt legacy 分支)

## Goals and non-goals

### Goal

PF-ROUTING-02A-FIX2 correctly made every legacy package obey the A3 delivery verdict, but its full check failed 6 tests in tests/model-routing.test.ts because the shared fake executor exits 0 without writing the agreed receipt. That file is outside FIX2's allowed scope. Narrow follow-up: update ONLY the model-routing test fixture so successful fake attempts produce a valid legacy receipt, keep failure attempts receipt-free, run the full check to 0 failures, commit D3/D4 locally, write the FIX3 receipt, and do not push.

### Non-goals

- Change production behavior, task packages, task books, FIX2 receipt or any source outside tests/model-routing.test.ts.
- Weaken or delete existing routing assertions; the six failures must be fixed by realistic fixtures, not by relaxing expectations.
- Touch the main KIE tree, 8787/8812, cloud, databases, real providers or git push.
- Rewrite the 02A/FIX1/FIX2 history.

## Work items

### G1. The shared fake executor writes the {receipt} file only on success; all six previously failing model-routing tests pass without changing their assertions.

- Evidence: `tests/model-routing.test.ts + before/after logs`

### G2. npm run check exits 0 with 0 failures (expected 649 tests, 2 may be skipped if unchanged); git diff --check clean; diff is limited to tests/model-routing.test.ts for D3.

- Evidence: `receipt ## 验证证据`

### G3. D3 is a local commit containing only tests/model-routing.test.ts; D4 contains only the FIX3 receipt; check-return --base=<FIX3 setup> exits 0 errors=0; no forbidden path and no push.

- Evidence: `git log/show + check-return output`

### G4. Receipt has six front-matter fields, G1–G4 coverage, red-before-green evidence for the six tests, unverified items, decision record, experience check, and verified_against=D3.

- Evidence: `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| G1 | The shared fake executor writes the {receipt} file only on success; all six previously failing model-routing tests pass without changing their assertions. | tests/model-routing.test.ts + before/after logs |
| G2 | npm run check exits 0 with 0 failures (expected 649 tests, 2 may be skipped if unchanged); git diff --check clean; diff is limited to tests/model-routing.test.ts for D3. | receipt ## 验证证据 |
| G3 | D3 is a local commit containing only tests/model-routing.test.ts; D4 contains only the FIX3 receipt; check-return --base=<FIX3 setup> exits 0 errors=0; no forbidden path and no push. | git log/show + check-return output |
| G4 | Receipt has six front-matter fields, G1–G4 coverage, red-before-green evidence for the six tests, unverified items, decision record, experience check, and verified_against=D3. | docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

LESSON-GEN-013 applies: reproduce the six red model-routing tests first, then change only the fake fixture.

### LESSON-GEN-013 (hit: guard must be shown to fail first)

- Rule: Run the failing model-routing tests before editing the fixture.
- Why: Six existing tests encode the old exit-0-without-receipt behavior; the fix must be proven against them.
- Evidence: docs/engineering/ledger/经验台账.md LESSON-GEN-013

## Document impact

- Note: Tests-only fixture repair; no product documentation change.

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

- [ ] Only tests/model-routing.test.ts may change; no production source, no other test, no FIX2 receipt.
- [ ] A fake attempt that exits 0 must write the receipt path passed via the {receipt} placeholder with a non-empty front-matter block; a failing attempt must not write it.
- [ ] Do not weaken or delete any existing assertion; the six failures must pass because the fixture now behaves like a real successful executor.
- [ ] Keep dry-runs free of calls, ledgers and receipts.
- [ ] Stage and commit D3 (test fixture) and D4 (receipt only); never push.
- [ ] Do not claim the full check passed without the real command, exit code and pass/fail/skip counts.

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

- Effective minutes: 10
- Extension minutes: 5
- Source: package
- Confidence: medium
- Basis: Update one shared fake executor to emit a receipt and rerun the full 649-test check; no production change.
- Primary: cc-qwen38-flash
- Fallback identities: mimo-flash
- Agent / model / effort: claude / qwen3.8-flash / high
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
