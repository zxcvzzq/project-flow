---
title: Task book · PF-OBS-01A3-FOLLOWUP
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: a9cc775
risk: L2
---

# Task book · PF-OBS-01A3-FOLLOWUP PF 观测台 A3 后续 · latest 时间语义、freshness unknown 形状、证据递归与容量诊断

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a3-followup
- HEAD: a9cc775
- Read-only: no
- Allowed paths: src/core/project-status.ts, src/commands/project-status.ts, tests/project-status-core.test.ts, tests/project-status.test.ts, tests/fixtures/project-status/**, docs/DESIGN.md, docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/**, docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md, docs/engineering/experience/**
- Forbidden paths: plugin/**, src/cli.ts, src/core/doc-system.ts, src/core/task-package.ts, src/core/models.ts, src/core/run.ts, src/core/dispatch.ts, src/core/gate.ts, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/PF-OBS-01A3/**, docs/engineering/evidence/PF-OBS-01A3-FIX/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-OBS-01A3-AUD.md (F2/F3/F5/F6/F7)
- docs/engineering/review/审查-PF-OBS-01A3-2026-12-04.md (残余项)
- docs/engineering/review/审查-PF-OBS-01A3-FIX-2026-12-04.md (已修 F1 与残余)
- src/core/project-status.ts (latestReceipts/latestDecisions 与 freshness Fact)
- src/commands/project-status.ts (evidence 扫描与 cap/status 行数)
- docs/DESIGN.md (§5.20 project-status)

## Goals and non-goals

### Goal

落实 A3 审计 F2/F3/F5/F6/F7 的 lead 口径：latest 只按可证日期而非内容哈希；unknown freshness 用 state=unknown/value=null；evidence 递归一层；容量上限出聚合诊断且不静默把未知判成 current；同步设计与测试。

### Non-goals

- 不改 F1 已修好的 quotepath 解析（除非 F4 需要同一处保守处理）；不实现 MCP/UI/A4；不新增命令；不跑正式 gate。

## Work items

### F1. latest 只按可证日期：回执取 front matter last_verified（YYYY-MM-DD），审查/计划等无 front matter 时取文件名内 YYYY-MM-DD；绝不按内容 sha 字典序。日期可比较时取最大者；并列、缺失或不可比较时记 conflict/unknown 并出具名 diagnostic，不得静默选一个。补交叉夹具：哈希序与日期序相反。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F1.md`

### F2. freshness Fact 在无法判定时必须是 state=unknown 且 value=null，不得 state=known/value='unknown'；可判定时 state=known 且 value 为实际三态字符串。更新 golden 与断言。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F2.md`

### F3. evidence 递归一层：evidence/<TASK>/*.md 进入 documents[]（类别 evidence），路径 id 稳定、不重复、不与顶层 evidence/*.md 重名冲突；对 132 文档真实仓库重跑并记录新计数。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F3.md`

### F4. 容量诊断：>600 探针 cap 时 scan.truncated=true 且输出聚合 diagnostic（含被截数量）；git status 输出 >5000 行时不得静默跳过 dirty/untracked，该 worktree 的相关 Fact 保守为 unknown 并出 diagnostic。补大输出夹具。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F4.md`

### F5. 质量门：npm run typecheck exit 0；npm run check 0 failed 且 pass≥887（本树基线）；npm run docs:check exit 0；定向测试覆盖 F1–F4；check-return 以本包 setup 为 base exit 0/errors=0。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F5.md`

### F6. 交付边界：D1 仅产品/测试/设计；D2 仅证据/回执/GEN；全部在 allowed；不 push、不跑正式 gate、不改历史 A3/A3-FIX 证据与台账。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | latest 只按可证日期：回执取 front matter last_verified（YYYY-MM-DD），审查/计划等无 front matter 时取文件名内 YYYY-MM-DD；绝不按内容 sha 字典序。日期可比较时取最大者；并列、缺失或不可比较时记 conflict/unknown 并出具名 diagnostic，不得静默选一个。补交叉夹具：哈希序与日期序相反。 | docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F1.md |
| F2 | freshness Fact 在无法判定时必须是 state=unknown 且 value=null，不得 state=known/value='unknown'；可判定时 state=known 且 value 为实际三态字符串。更新 golden 与断言。 | docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F2.md |
| F3 | evidence 递归一层：evidence/<TASK>/*.md 进入 documents[]（类别 evidence），路径 id 稳定、不重复、不与顶层 evidence/*.md 重名冲突；对 132 文档真实仓库重跑并记录新计数。 | docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F3.md |
| F4 | 容量诊断：>600 探针 cap 时 scan.truncated=true 且输出聚合 diagnostic（含被截数量）；git status 输出 >5000 行时不得静默跳过 dirty/untracked，该 worktree 的相关 Fact 保守为 unknown 并出 diagnostic。补大输出夹具。 | docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F4.md |
| F5 | 质量门：npm run typecheck exit 0；npm run check 0 failed 且 pass≥887（本树基线）；npm run docs:check exit 0；定向测试覆盖 F1–F4；check-return 以本包 setup 为 base exit 0/errors=0。 | docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F5.md |
| F6 | 交付边界：D1 仅产品/测试/设计；D2 仅证据/回执/GEN；全部在 allowed；不 push、不跑正式 gate、不改历史 A3/A3-FIX 证据与台账。 | docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001/L-002；本批重点是时间语义与 unknown 形状。

### L-001 (hit: project；跨入口一致性)

- Rule: 同一输入跑多入口一致性测试
- Why: 文本/JSON 同源
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### L-002 (hit: project；unknown 与共享纯函数)

- Rule: 判据收敛到接受 unknown 的共享纯函数
- Why: freshness 必须由纯函数判定
- Evidence: docs/engineering/ledger/经验台账.md#L-002

## Document impact

- Needs update: `docs/DESIGN.md`
- Note: 记录 latest 日期语义、freshness unknown 形状、evidence 递归与容量诊断；不修改冻结计划。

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

- [ ] 必须 stage/commit D1/D2；通用 playbook 的 no-commit 句不适用于本包。
- [ ] latest 不得再引入任何基于内容哈希/字典序的排序；无日期即 unknown/conflict。
- [ ] F2 只需改 unknown 形状与 golden，不得把 known 值降级。
- [ ] 扫描仍只读：不写文件/Git 索引；测试用 /tmp 独立仓库或夹具；不碰 8787/8812、dev 栈、真实凭据。
- [ ] 不修改历史 A3/A3-FIX 证据、任务包或裁决；不改 plugin。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 逐条判据, 先红后绿, 未验证, 发现分级, 建议
- Word limit: 1500

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 35
- Extension minutes: 15
- Source: package
- Confidence: high
- Basis: 三处语义/形状修正 + 证据递归 + 容量诊断 + 设计与全量回归。
- Primary: cc-qwen38-flash
- Fallback identities: grok-build-fast, codebuddy-hy4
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
