---
title: Task book · PF-CONTRACT-01
doc_type: task
status: READY
owner: builder-codex-sol
reviewer: lead
verified_against: 07f87e0
risk: L3
---

# Task book · PF-CONTRACT-01 冻结派单契约：批准封本、内容绑定与独立探针交接

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 07f87e0
- Read-only: no
- Allowed paths: src/core/task-package.ts, src/core/contract-seal.ts, src/commands/dispatch.ts, src/commands/run.ts, tests/contract-seal.test.ts, tests/dispatch.test.ts, tests/run.test.ts, tests/task-package-core.test.ts, tests/task-package.test.ts, tests/fixtures/contract-seal/**, docs/DESIGN.md, docs/engineering/tasks/交付-PF-CONTRACT-01.md, docs/engineering/evidence/PF-CONTRACT-01/**, docs/engineering/experience/**
- Forbidden paths: .env, .env.*, .local/**, docs/kit/**, models.json, models.example.json, gate.json, package.json, src/cli.ts, src/core/brief.ts, src/core/receipt.ts, src/commands/check-return.ts, src/commands/gate.ts, src/core/gate.ts, docs/engineering/plans/57-PF合同冻结与门禁证据链.md, docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md, docs/engineering/tasks/PF-CONTRACT-01.task.json, docs/engineering/tasks/任务书-PF-CONTRACT-01.md, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L3

### Required reading

- docs/engineering/plans/57-PF合同冻结与门禁证据链.md (PF-CONTRACT-01)
- docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md (2-9)
- docs/engineering/review/PF-CONTRACT-01-SCHEMA-DECISION-2026-12-05.md (2-6)
- src/core/task-package.ts
- src/commands/dispatch.ts (buildDispatchPrompt)
- src/commands/run.ts (runTask)
- tests/dispatch.test.ts
- tests/run.test.ts
- tests/task-package-core.test.ts
- docs/DESIGN.md

## Starting state (2026-12-05)

- 首轮 `codex-sol` 回执为 `BLOCKED`，未提交；其部分实现和测试保留在工作区未提交改动中，备份在 `stash@{0}`（`PF-CONTRACT-01 codex partial (BLOCKED, circular finding)`）。
- 已有内容：可选 `dispatch_contract` 结构解析、dispatch/run 的畸形契约退出码 2 负例、`docs/DESIGN.md` 草稿；首轮 `npm run check` 为 1036 通过 / 0 失败。
- 主会话裁决 `docs/engineering/review/PF-CONTRACT-01-SCHEMA-DECISION-2026-12-05.md` 用任务包投影哈希消除循环；schema 已升为 v1.1，基线提交 `07f87e0`。
- 从现有工作区继续，不要从零重写；若工作区内容与上述不符，停止并报告，不要猜测。
- 首轮回执是 `BLOCKED`，必须重写；未提交工作区的证据不能直接当作交付证据复用。

## Goals and non-goals

### Goal

在 buildDispatchPrompt 这一共同入口实现可选的 dispatch_contract：正式派单在生成 prompt、写 --out、启动执行器、写台账之前，独立重算并校验仓库外批准封本；封本绑定任务包、验收条款、gate、package.json、被引用脚本/配置/测试/夹具和独立探针。保持无 dispatch_contract 的旧任务包行为逐字不变。

### Non-goals

- 不实现或修改网关、CI、签名平台、审批系统或模型路由。
- 不改变 check-return、gate、receipt、scoring 或现有验收结论。
- 不为 PF-CONTRACT-01 自身生成封本；本包是最后一个手工冻结的例外。
- 不验证人的真实身份，不把角色字段伪装成密码学认证。
- 不自动生成批准、自动轮换封本或自动修复任务包。

## Work items

### C1. 任务包解析支持可选 dispatch_contract 并严格校验字段类型；无 dispatch_contract 时 dispatch/run 行为与改动前完全一致。

- Evidence: `分别用旧任务包和带合法/非法 dispatch_contract 的任务包跑 dispatch；旧输出逐字不变，非法字段退出码 2。`

### C2. 封本校验在共同入口完成：仓库根、任务包 HEAD 一致性、仓库外普通文件、封本原始字节 SHA-256、schema、task_id、plan_version、approval_ref、criteria_sha256 以及全部 assets/probes 哈希；task_package 资产使用投影哈希，其余资产使用 HEAD blob 原始字节哈希。

- Evidence: `tests/contract-seal.test.ts 覆盖每个失败分支（含投影哈希与封本原始哈希两步）；错误消息点名路径/字段；失败时没有 prompt、--out、执行器或 ledger 副作用。`

### C3. 任何绑定的 criteria 或 asset 字节变化都会拒绝旧封本；仅更新任务包 seal_sha256 指针不改变 task_package 投影哈希；提升 plan_version 并重新批准、重新生成封本后通过；旧封本和旧结果保留但不可复用。

- Evidence: `用临时 git 仓库逐项篡改 gate.json、package.json、脚本、测试、夹具、criteria；每项先拒绝，再换版本通过；另证从占位指针端到端生成封本后投影哈希稳定。`

### C4. 独立探针交接可追溯：probe_id 与任务包一一对应，author 与 custodian 不同，handoff_ref 非空，路径受保护且不在 allowed_paths 写集内，哈希与 HEAD blob 一致。

- Evidence: `正例通过；author==custodian、空 handoff_ref、路径不在 protected_paths、路径命中 allowed_paths、哈希不符分别拒绝。`

### C5. flow run 复用同一条校验路径且在任何执行器/台账之前失败；dispatch --out 在失败时不存在；错误退出码为 2。

- Evidence: `run 的 sentinel 执行器未被调用；agent-runs.jsonl/quota.jsonl 无新增；--out 路径不存在。`

### C6. 实现不越界：不修改 gate.json、package.json、src/cli.ts、任务包、计划或现有验收结论；typecheck、test、docs:check 全绿，交付提交可复核。

- Evidence: `git diff --stat 只含 allowed_paths；npm run check 与 docs:check 日志；check-return errors=0。`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 任务包解析支持可选 dispatch_contract 并严格校验字段类型；无 dispatch_contract 时 dispatch/run 行为与改动前完全一致。 | 分别用旧任务包和带合法/非法 dispatch_contract 的任务包跑 dispatch；旧输出逐字不变，非法字段退出码 2。 |
| C2 | 封本校验在共同入口完成：仓库根、任务包 HEAD 一致性、仓库外普通文件、封本原始字节 SHA-256、schema、task_id、plan_version、approval_ref、criteria_sha256 以及全部 assets/probes 哈希；task_package 资产使用投影哈希，其余资产使用 HEAD blob 原始字节哈希。 | tests/contract-seal.test.ts 覆盖每个失败分支（含投影哈希与封本原始哈希两步）；错误消息点名路径/字段；失败时没有 prompt、--out、执行器或 ledger 副作用。 |
| C3 | 任何绑定的 criteria 或 asset 字节变化都会拒绝旧封本；仅更新任务包 seal_sha256 指针不改变 task_package 投影哈希；提升 plan_version 并重新批准、重新生成封本后通过；旧封本和旧结果保留但不可复用。 | 用临时 git 仓库逐项篡改 gate.json、package.json、脚本、测试、夹具、criteria；每项先拒绝，再换版本通过；另证从占位指针端到端生成封本后投影哈希稳定。 |
| C4 | 独立探针交接可追溯：probe_id 与任务包一一对应，author 与 custodian 不同，handoff_ref 非空，路径受保护且不在 allowed_paths 写集内，哈希与 HEAD blob 一致。 | 正例通过；author==custodian、空 handoff_ref、路径不在 protected_paths、路径命中 allowed_paths、哈希不符分别拒绝。 |
| C5 | flow run 复用同一条校验路径且在任何执行器/台账之前失败；dispatch --out 在失败时不存在；错误退出码为 2。 | run 的 sentinel 执行器未被调用；agent-runs.jsonl/quota.jsonl 无新增；--out 路径不存在。 |
| C6 | 实现不越界：不修改 gate.json、package.json、src/cli.ts、任务包、计划或现有验收结论；typecheck、test、docs:check 全绿，交付提交可复核。 | git diff --stat 只含 allowed_paths；npm run check 与 docs:check 日志；check-return errors=0。 |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目台账 7 条；L-001/L-002 与本包相关；通用库 17 条中 GEN-001/013/016/017 相关；无封本实现经验。

### L-001 (hit: 多入口一致性测试先于共享纯函数)

- Rule: 新增共享校验时，先为 dispatch 与 run 两个入口写一致性测试，再抽公共函数。
- Why: 封本校验必须两个入口同一条路径，避免 run 复制简化校验。
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### L-002 (hit: 共享纯函数接受 unknown，非阻断警告匹配下游格式)

- Rule: 解析器接受 unknown 并返回结构化警告；不要用异常替代可恢复的兼容分支。
- Why: 旧任务包必须保持兼容，只有显式 dispatch_contract 才进入严格校验。
- Evidence: docs/engineering/ledger/经验台账.md#L-002

### LESSON-GEN-013 (hit: 闸门要能变红，禁止缓存假绿)

- Rule: 每个拒绝用例必须证明目标检查真的触发，而不是前置失败或缓存命中。
- Why: 封本测试容易因临时仓库准备失败而“假红/假绿”，必须断言错误类型和目标路径。
- Evidence: docs/kit/06-通用经验/README.md#LESSON-GEN-013

### Rejected

- LESSON-GEN-009: 本包没有破坏性操作或目标闸门。
- LESSON-GEN-016: 与 L-001 重叠，保留项目条目。
- LESSON-GEN-017: 与 L-002 重叠，保留项目条目。

## Document impact

- Needs update: `docs/DESIGN.md`
- Note: 在 docs/DESIGN.md 增加“派单契约封本”一节，说明 dispatch_contract、仓库外封本、失败语义和兼容性；不修改 gate/check-return 文档。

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

- [ ] 不得修改 gate.json、package.json、src/cli.ts 或任何现有验收结论来让测试通过。
- [ ] 不得让失败路径先写 --out、先启动执行器或先写 ledger。
- [ ] 不得把封本放进仓库、放宽 SHA-256 校验或接受符号链接。
- [ ] 不得删除、跳过或弱化失败测试；不得用 bash -n 或存在性检查冒充执行验证。
- [ ] 不得修改 docs/kit、.env、模型配置或本任务包。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 验收对照表（C1-C6，逐条给证据）, 改动文件, 执行过的验证（命令、退出码、关键输出）, 未验证项, 自决事项, 需人工确认, 经验交付检查, 发现与反例, 需要主会话决定的问题
- Word limit: 2500

## Verification plan

- Static checks: `npm run check` (typecheck + full test), `npm run docs:check`, `git diff --check`; every command with exit code.
- Unit/integration: `node --test tests/contract-seal.test.ts tests/dispatch.test.ts tests/run.test.ts tests/task-package-core.test.ts tests/task-package.test.ts`, plus the full suite through `npm run check`.
- Negative cases: invalid `dispatch_contract` and each tampered seal fixture must exit 2, name the failing field/asset, and leave `--out`, executor and ledgers untouched. Assert the error type and target path, not just a nonzero exit.
- Projection: in a temp repo, start from a placeholder `seal_sha256`, generate a seal end to end, then assert the task-package projection hash is unchanged after the pointer is written; changing only the pointer must not invalidate the `task_package` asset. Also assert any other task-package byte change invalidates it.
- Resume: rerun the partial tests from the current HEAD; do not reuse the prior pass count as delivery evidence.
- Unverified: real third-party executor behavior is out of scope; this package uses the existing executor seam and sentinel tests. State any environment not actually exercised in the receipt.

## 派单预算

- Effective minutes: 180
- Extension minutes: 120
- Source: package
- Confidence: medium
- Basis: 共享入口 + 新校验模块 + 临时 git 仓库测试矩阵；无新依赖、无 CLI 改动。
- Primary: codex-sol
- Fallback identities: codebuddy-hy4, dsh-deepseek
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: none
- blocking: false
- question: 无；循环摘要按 `PF-CONTRACT-01-SCHEMA-DECISION-2026-12-05.md` 的投影方案实施
- options: 无
- recommendation: 按裁决继续
- consequence: 若实现偏离投影语义，C2/C3 不通过

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CONTRACT-01.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
