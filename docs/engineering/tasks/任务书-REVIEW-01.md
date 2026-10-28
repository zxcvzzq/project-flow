---
title: 任务单 · REVIEW-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · REVIEW-01 变更批次复核包与自决/人工复核节

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/cli.ts、src/commands/review.ts、src/core/review.ts、src/commands/check-return.ts、src/core/receipt.ts、src/commands/handoff.ts、src/core/handoff.ts、tests/review.test.ts、tests/check-return.test.ts、tests/check-return-core.test.ts、tests/handoff.test.ts、tests/json-contract.test.ts、tests/cli.test.ts、README.md、docs/DESIGN.md、docs/RUNBOOK.md、AGENTS.md、skills/project-flow/SKILL.md、CHANGELOG.md、docs/engineering/experience/**、docs/engineering/tasks/REVIEW-01.task.json、docs/engineering/tasks/任务书-REVIEW-01.md、docs/engineering/tasks/交付-REVIEW-01.md、tests/mcp-server.test.ts、tests/check-return-diff.test.ts、tests/e2e-flow.test.ts、tests/experience.test.ts、tests/task-package.test.ts、tests/brief.test.ts、tests/fixtures/**
- 禁止路径：docs/kit/**、package.json、.flow.json、src/commands/gate.ts、src/commands/auto.ts、src/commands/lesson.ts、docs/engineering/plan/**、docs/design/**、docs/engineering/audit/**、docs/engineering/evidence/**
- 风险：L2

### 必读片段

- docs/design/协作模型-v1-2026-10-28.md（v0.3 决策更新）
- src/commands/check-return.ts
- src/core/receipt.ts
- src/commands/handoff.ts
- src/core/handoff.ts
- src/core/gate.ts
- docs/kit/01-模板/交付记录.md

## 目标与非目标

### 目标

给回执增加固定的「## 自决记录」「## 需要人工复核」两节；check-return 对缺失/空节给非阻断 warning；新增 flow review --tasks=<id,...>，把一批任务的回执聚合成人读的「变更批次复核包」（自决、待人工决定、未验证、当前 gate 事实、建议下一步留白）；handoff 追加本任务的自决与待复核。不引入 phase 状态机、不做推送/AUTO/文档系统。

### 非目标

- 不实现 phase/phases.json/阶段关闭/ready 集合
- 不实现 push guard、autonomy、检查策略引擎
- 不改 docs/kit/**、package.json、.flow.json
- 不新增 MCP 工具（v1 由主会话在终端跑 flow review）
- 不生成阶段总结（等稳定阶段边界）
- 不把缺失节升级为 check-return error（旧回执必须继续可用）

## 工作项

### R1. check-return 对回执缺 ## 自决记录 或 ## 需要人工复核 给 stderr warning（空节也给 warning）；内容为“无/无新增…”时通过；warning 不改变 findings/summary/退出码；旧回执仍然 exit 0/1 语义不变，并在测试里锁住正反例。

- 证据：待填

### R2. 回执解析能取出两节原文（复用现有 section 解析），单个任务的结果包含 id、receiptPath、selfDecisions、reviewItems、unverified；两节按自由文本处理，不强制表格；缺节与空节状态可区分。

- 证据：待填

### R3. flow review --tasks=<ID[,ID]> [--dir] [--out] [--force] [--json] 读取 <dir>/docs/engineering/tasks/<ID>.task.json 与 交付-<ID>.md：输出批次信息（as_of=当前 HEAD 或 unknown）、逐任务的自决/待复核/未验证/一句话结果、聚合 gate 事实（ok/head/ranAt 与对当前 HEAD 的 current|stale|unknown），以及“建议下一步（待人工判断）”；不编造判断，不写文件除非 --out；相同输入逐字一致（不写当前时间）；缺任务包/回执 exit 2 并点名。

- 证据：待填

### R4. flow review --json 契约：schemaVersion=1、ok、asOf、tasks[]（上述字段）、gate{state,head,ranAt,ok}；--out 覆盖需 --force；--json 与 --out 可同时用（JSON 走 stdout，Markdown 写文件）；退出码 0 成功 / 2 输入读取错误。

- 证据：待填

### R5. handoff 的 Markdown 输出追加「交付记录自决与待复核」：只展开至少一节有内容的交付记录，两节都缺/空的旧记录跳过并在节尾汇总条数；单条记录一节有内容、另一节缺失时仍写“未提供”；handoff 的 --json 契约、现有字段与退出码保持不变。

- 证据：待填

### R6. 文档同步：AGENTS/skill 写清回执两节与“变更批次复核包”的用法；RUNBOOK 给出 flow review 示例；README 命令表、DESIGN §5/§6、CHANGELOG 未发布同步；不声称 stage/phase 已实现。

- 证据：待填

### R7. 测试覆盖：缺节/空节 warning、无/无新增通过、旧回执回归、两任务聚合、缺回执 exit 2、gate current/stale/unknown、确定性输出、JSON 契约、handoff 追加；npm run check 全绿；不新增依赖、不改 docs/kit。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| R1 | check-return 对回执缺 ## 自决记录 或 ## 需要人工复核 给 stderr warning（空节也给 warning）；内容为“无/无新增…”时通过；warning 不改变 findings/summary/退出码；旧回执仍然 exit 0/1 语义不变，并在测试里锁住正反例。 | 待填 |
| R2 | 回执解析能取出两节原文（复用现有 section 解析），单个任务的结果包含 id、receiptPath、selfDecisions、reviewItems、unverified；两节按自由文本处理，不强制表格；缺节与空节状态可区分。 | 待填 |
| R3 | flow review --tasks=<ID[,ID]> [--dir] [--out] [--force] [--json] 读取 <dir>/docs/engineering/tasks/<ID>.task.json 与 交付-<ID>.md：输出批次信息（as_of=当前 HEAD 或 unknown）、逐任务的自决/待复核/未验证/一句话结果、聚合 gate 事实（ok/head/ranAt 与对当前 HEAD 的 current\|stale\|unknown），以及“建议下一步（待人工判断）”；不编造判断，不写文件除非 --out；相同输入逐字一致（不写当前时间）；缺任务包/回执 exit 2 并点名。 | 待填 |
| R4 | flow review --json 契约：schemaVersion=1、ok、asOf、tasks[]（上述字段）、gate{state,head,ranAt,ok}；--out 覆盖需 --force；--json 与 --out 可同时用（JSON 走 stdout，Markdown 写文件）；退出码 0 成功 / 2 输入读取错误。 | 待填 |
| R5 | handoff 的 Markdown 输出追加「交付记录自决与待复核」：只展开至少一节有内容的交付记录，两节都缺/空的旧记录跳过并在节尾汇总条数；单条记录一节有内容、另一节缺失时仍写“未提供”；handoff 的 --json 契约、现有字段与退出码保持不变。 | 待填 |
| R6 | 文档同步：AGENTS/skill 写清回执两节与“变更批次复核包”的用法；RUNBOOK 给出 flow review 示例；README 命令表、DESIGN §5/§6、CHANGELOG 未发布同步；不声称 stage/phase 已实现。 | 待填 |
| R7 | 测试覆盖：缺节/空节 warning、无/无新增通过、旧回执回归、两任务聚合、缺回执 exit 2、gate current/stale/unknown、确定性输出、JSON 契约、handoff 追加；npm run check 全绿；不新增依赖、不改 docs/kit。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

操作者库 1 条（OP-001）但本任务无命中；项目库命中 L-001、L-002；通用库命中 LESSON-GEN-003。

### L-002（命中：project；path=src/commands/check-return.ts；tag=回执）

- 规则：跨入口共享判据收敛为同一纯函数，非阻断 warning 与下游格式提醒复用同一口径，并用正反用例锁住会红/不会红
- 为什么：两节缺失 warning 与 flow review 的“缺节/空节”判定必须一致，不能各写一份
- 证据：docs/engineering/ledger/经验台账.md#L-002

### L-001（命中：project；path=src/commands/check-return.ts）

- 规则：跨入口复用判定时先加同一输入跑多个入口的一致性测试，再抽共享纯函数
- 为什么：check-return、handoff、flow review 都会读两节，三处结果必须一致
- 证据：docs/engineering/ledger/经验台账.md#L-001

### LESSON-GEN-003（命中：kit/06-通用经验；tag=复核）

- 规则：验证结果要独立复核，不能只信成功输出
- 为什么：复核包的 gate 事实必须标 current/stale/unknown，不能把一次通过写成当前通过
- 证据：docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## 角色卡（/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/builder.md）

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

## 红线自检

逐条确认未触碰；命中任一条即停止并上报：

- [ ] 待填

## 输出 schema

- 表格列：判据 | 结论 | 证据
- 固定节：一句话结果、变更文件、逐条判据、验证证据、未验证、自决记录、需要人工复核、经验系统交付检查、本次发现
- 字数上限：1800

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-REVIEW-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
