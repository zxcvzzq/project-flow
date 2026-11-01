---
title: 任务单 · DOCSYS-02
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · DOCSYS-02 任务包 doc_impact 与文档影响闭环（批次）

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/core/task-package.ts、src/core/brief.ts、src/core/rules.ts、src/commands/brief.ts、src/commands/check-return.ts、tests/task-package-core.test.ts、tests/task-package.test.ts、tests/brief-core.test.ts、tests/brief.test.ts、tests/check-return-core.test.ts、tests/check-return.test.ts、tests/json-contract.test.ts、README.md、docs/DESIGN.md、docs/RUNBOOK.md、AGENTS.md、skills/project-flow/SKILL.md、CHANGELOG.md、src/cli.ts、src/commands/doc.ts、src/core/doc-system.ts、tests/doc-system.test.ts、docs/.doc-system.json、docs/README.md、docs/summaries/README.md、docs/TECH-DEBT.md、docs/design/协作模型-v1-2026-10-28.md、gate.json、docs/engineering/experience/**、docs/engineering/tasks/DOCSYS-01.task.json、docs/engineering/tasks/任务书-DOCSYS-01.md、docs/engineering/tasks/交付-DOCSYS-01.md、docs/engineering/review/审查-DOCSYS-01-2026-11-01.md、docs/engineering/tasks/DOCSYS-02.task.json、docs/engineering/tasks/任务书-DOCSYS-02.md、docs/engineering/tasks/交付-DOCSYS-02.md、tests/mcp-server.test.ts
- 禁止路径：docs/kit/**、package.json、.flow.json、src/commands/gate.ts、src/commands/push.ts、src/commands/guard.ts、src/commands/lesson.ts、docs/engineering/audit/**、docs/engineering/evidence/**、docs/engineering/ledger/**、docs/engineering/plan/**
- 风险：L2

### 必读片段

- src/core/task-package.ts
- src/core/brief.ts
- src/commands/brief.ts
- src/core/rules.ts
- src/commands/check-return.ts
- docs/engineering/tasks/交付-DOCSYS-01.md
- docs/design/协作模型-v1-2026-10-28.md（v0.6 文档系统 v1）

## 目标与非目标

### 目标

任务包新增可选 doc_impact（update 列表 / note 说明），brief 渲染「## 文档影响」，check-return 对「声明要更新的文档未在回执 ## 变更文件 出现」给 DOC-01 error，对未声明 doc_impact 给非阻断 warning；把 DOCSYS-01 的未提交实现作为同一批次的前置改动一并声明、最后一次性提交。不查章节、不做 handoff 汇总、不新增 MCP。

### 非目标

- 不实现 doc_type 章节检查、generated 三节、legacy LESSON 例外
- 不把 doc_impact 接入 handoff/auto（留后续）
- 不新增 MCP 工具、不改 docs/kit
- 不修改 DOCSYS-01 的实现与文档（只作为批次前置声明）
- 不推送、不提交（由 reviewer 最后一次性提交）

## 工作项

### T1. 任务包 doc_impact 可选，形状 {update?: string[], note?: string}：update 条目必须是非空、仓库相对路径（拒绝绝对路径与 .. 段）；note 非空字符串；update 与 note 至少一个；字段存在但为空/类型错 → 任务包解析退出 2；未写该字段的旧任务包解析行为不变。

- 证据：待填

### T2. brief 渲染 ## 文档影响：有 update 逐条列出，有 note 显示 note；未声明时显示“未声明”，并在 stderr 给非阻断 warning（不改任务书输出/退出码）；同输入逐字一致；现有章节顺序与内容不变。

- 证据：待填

### T3. check-return：doc_impact.update 的每个路径必须出现在回执 ## 变更文件（posix 归一化后比较）；缺失 → finding rule=DOC-01 error（点名校验路径），退出 1；两者都在 → 通过；note-only 不产生 finding；任务包未写 doc_impact → stderr 非阻断 warning（不改 findings/summary/退出码）。

- 证据：待填

### T4. doc_impact 的解析/类型校验只在 src/core/task-package.ts 一处；brief 与 check-return 共用同一类型与解析结果，不各写一份（L-002/GEN-017）。

- 证据：待填

### T5. 测试覆盖：doc_impact 合法/空/坏类型/绝对路径/..；brief 渲染与缺省 warning；check-return DOC-01 正反例、note-only、旧任务包；JSON 契约与退出码不变；先红后绿。

- 证据：待填

### T6. 本批次：DOCSYS-02 任务包自身写 doc_impact.update（至少 docs/DESIGN.md、docs/RUNBOOK.md、README.md、AGENTS.md、skills/project-flow/SKILL.md、CHANGELOG.md）；回执 ## 变更文件 列出自 HEAD（a4df2c2）以来的**全部**改动：DOCSYS-01 前置改动（实现/文档/回执/审查记录/GEN）+ DOCSYS-02 改动，分组注明“DOCSYS-01 批次前置，未修改”；check-return --base=HEAD 必须 0 error 0 warning（DOC-01 通过）。

- 证据：待填

### T7. 文档与门禁：README/DESIGN §5.3/§6.2、RUNBOOK、AGENTS、skill、CHANGELOG 写清 doc_impact 字段、brief 的文档影响、DOC-01；npm run check / docs:check / gate 全绿；不新增依赖、不改 docs/kit、不声称章节检查或 handoff 汇总已实现。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| T1 | 任务包 doc_impact 可选，形状 {update?: string[], note?: string}：update 条目必须是非空、仓库相对路径（拒绝绝对路径与 .. 段）；note 非空字符串；update 与 note 至少一个；字段存在但为空/类型错 → 任务包解析退出 2；未写该字段的旧任务包解析行为不变。 | 待填 |
| T2 | brief 渲染 ## 文档影响：有 update 逐条列出，有 note 显示 note；未声明时显示“未声明”，并在 stderr 给非阻断 warning（不改任务书输出/退出码）；同输入逐字一致；现有章节顺序与内容不变。 | 待填 |
| T3 | check-return：doc_impact.update 的每个路径必须出现在回执 ## 变更文件（posix 归一化后比较）；缺失 → finding rule=DOC-01 error（点名校验路径），退出 1；两者都在 → 通过；note-only 不产生 finding；任务包未写 doc_impact → stderr 非阻断 warning（不改 findings/summary/退出码）。 | 待填 |
| T4 | doc_impact 的解析/类型校验只在 src/core/task-package.ts 一处；brief 与 check-return 共用同一类型与解析结果，不各写一份（L-002/GEN-017）。 | 待填 |
| T5 | 测试覆盖：doc_impact 合法/空/坏类型/绝对路径/..；brief 渲染与缺省 warning；check-return DOC-01 正反例、note-only、旧任务包；JSON 契约与退出码不变；先红后绿。 | 待填 |
| T6 | 本批次：DOCSYS-02 任务包自身写 doc_impact.update（至少 docs/DESIGN.md、docs/RUNBOOK.md、README.md、AGENTS.md、skills/project-flow/SKILL.md、CHANGELOG.md）；回执 ## 变更文件 列出自 HEAD（a4df2c2）以来的**全部**改动：DOCSYS-01 前置改动（实现/文档/回执/审查记录/GEN）+ DOCSYS-02 改动，分组注明“DOCSYS-01 批次前置，未修改”；check-return --base=HEAD 必须 0 error 0 warning（DOC-01 通过）。 | 待填 |
| T7 | 文档与门禁：README/DESIGN §5.3/§6.2、RUNBOOK、AGENTS、skill、CHANGELOG 写清 doc_impact 字段、brief 的文档影响、DOC-01；npm run check / docs:check / gate 全绿；不新增依赖、不改 docs/kit、不声称章节检查或 handoff 汇总已实现。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

操作者库 4 条（OP-001—004）本任务无命中；项目库命中 L-002；通用库命中 LESSON-GEN-017、LESSON-GEN-006（后者不采用）。

### L-002（命中：project；tag=判据/回执）

- 规则：跨入口共享判据 + 非阻断格式 warning 复用同一口径，并用正反用例锁住会红/不会红
- 为什么：doc_impact 解析与“未声明”warning 会同时出现在 brief 与 check-return，不能各写一份
- 证据：docs/engineering/ledger/经验台账.md#L-002

### LESSON-GEN-017（命中：kit/06-通用经验；tag=判据）

- 规则：跨入口判据收敛为共享纯函数，并按下游格式做非阻断提醒
- 为什么：brief 的“未声明”提醒与 check-return 的 DOC-01 必须共用同一个 doc_impact 解析结果
- 证据：docs/kit/06-通用经验/LESSON-GEN-017-共享判据与下游格式提醒.md

### 未采用

- LESSON-GEN-006：误命中：本任务不生成派生文档/清单，只是任务包字段与校验

## 文档影响

- 需更新：`docs/DESIGN.md`
- 需更新：`docs/RUNBOOK.md`
- 需更新：`README.md`
- 需更新：`AGENTS.md`
- 需更新：`skills/project-flow/SKILL.md`
- 需更新：`CHANGELOG.md`
- 说明：本任务同时把 DOCSYS-01 的未提交批次作为前置改动一并声明；DOCSYS-01 的文件不由本任务修改。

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

- 交付记录：docs/engineering/tasks/交付-DOCSYS-02.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
