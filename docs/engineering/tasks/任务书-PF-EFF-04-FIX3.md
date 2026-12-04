---
title: Task book · PF-EFF-04-FIX3
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 1caf88b3fa9bfcb6bc3b714b86f29c0877915ef4
risk: L2
---

# Task book · PF-EFF-04-FIX3 PF-EFF-04-FIX3 close the symlink-alias fail-open in the git root guard

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-eff-04-fix3
- HEAD: 1caf88b3fa9bfcb6bc3b714b86f29c0877915ef4
- Read-only: no
- Allowed paths: src/core/agent-runs.ts, tests/agent-runs.test.ts, tests/run.test.ts, docs/engineering/evidence/PF-EFF-04-FIX3/**, docs/engineering/tasks/交付-PF-EFF-04-FIX3.md, docs/engineering/experience/GEN-PF-EFF-04-FIX3.md
- Forbidden paths: .env, .env.*, .local/**, backups/**, docs/kit/**, models.json, models.example.json, docs/engineering/tasks/PF-EFF-04-FIX3.task.json
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-EFF-04-FIX2-AUD.md (F-A1 P1 and F-A2 P2)
- docs/engineering/evidence/PF-EFF-04-FIX2-AUD/C1.md (Counterexample F-A1)
- src/core/agent-runs.ts (gitProjectRoot and findVisibleGitEntry)

## Goals and non-goals

### Goal

Close the remaining fail-open found by PF-EFF-04-FIX2-AUD: when --dir is a symlink whose target is a subdirectory of a corrupt clone root, the logical ancestor walk misses the physical .git, flow runs exits 0 and flow run starts the executor and writes both runner ledgers back into the real worktree. Canonicalize the probe start with realpath (keeping the logical path for messages), or walk both chains, and add a regression. Do not weaken the existing corrupt-root, non-git and healthy-worktree behavior.

### Non-goals

- No change to the ledger layout or the lane protocol.
- No change to the accepted requireCommit early-error boundary.
- No new product API.

## Work items

### C1. Build a real clone whose root .git is corrupt, then pass --dir as a symlink to a subdirectory under that root. Both flow run and flow runs must fail closed with AgentRunsInputError/exit 2, start no executor, and write neither in-worktree nor FLOW_HOME ledgers. Include the exact F-A1 alias shape, not only a direct subdirectory.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX3/C1.md`

### C2. A healthy worktree subdirectory accessed through a symlink must keep working (external ledger, no false failure), and a genuine non-git nested directory accessed through a symlink must keep the prior non-git behavior. The logical path remains in error messages.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX3/C2.md`

### C3. Red-before-green on the new symlink alias test; typecheck 0; full suite at least 963 passed; no forbidden change; no push/gate.

- Evidence: `docs/engineering/evidence/PF-EFF-04-FIX3/C3.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Build a real clone whose root .git is corrupt, then pass --dir as a symlink to a subdirectory under that root. Both flow run and flow runs must fail closed with AgentRunsInputError/exit 2, start no executor, and write neither in-worktree nor FLOW_HOME ledgers. Include the exact F-A1 alias shape, not only a direct subdirectory. | docs/engineering/evidence/PF-EFF-04-FIX3/C1.md |
| C2 | A healthy worktree subdirectory accessed through a symlink must keep working (external ledger, no false failure), and a genuine non-git nested directory accessed through a symlink must keep the prior non-git behavior. The logical path remains in error messages. | docs/engineering/evidence/PF-EFF-04-FIX3/C2.md |
| C3 | Red-before-green on the new symlink alias test; typecheck 0; full suite at least 963 passed; no forbidden change; no push/gate. | docs/engineering/evidence/PF-EFF-04-FIX3/C3.md |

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

- Note: Product fix and tests only; no doc update required.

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

- [ ] Do not special-case the test path. Do not skip realpath because the logical path looks correct. Do not call the fail-open a boundary.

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

- Effective minutes: 45
- Extension minutes: 20
- Source: package
- Confidence: medium
- Basis: Localized realpath/canonicalization fix plus three regressions; no schema or API.
- Primary: cc-qwen38-flash
- Fallback identities: mimo-flash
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

- Receipt: docs/engineering/tasks/交付-PF-EFF-04-FIX3.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
