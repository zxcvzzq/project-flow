---
title: 任务单 · PILOT-BRIEF-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L1
---

# 任务单 · PILOT-BRIEF-01 派单前经验提醒：brief 缺检索记录 warning

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L1
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/commands/brief.ts、plugin/mcp-server.mjs、tests/brief.test.ts、tests/brief-core.test.ts、tests/mcp-server.test.ts、tests/task-package.test.ts、README.md、docs/DESIGN.md、docs/RUNBOOK.md、CHANGELOG.md、skills/project-flow/SKILL.md、AGENTS.md、docs/engineering/experience/**、docs/engineering/tasks/PILOT-BRIEF-01.task.json、docs/engineering/tasks/任务书-PILOT-BRIEF-01.md、docs/engineering/tasks/交付-PILOT-BRIEF-01.md
- 禁止路径：docs/kit/**、dsh-plugin/**
- 风险：L1

### 必读片段

- src/commands/brief.ts
- plugin/mcp-server.mjs
- tests/brief.test.ts

## 目标与非目标

### 目标

把经验两库检查从事后 check-return 前移到 brief：任务包没有 experience 记录（candidates/rejected/added/note 全空）时，CLI brief 在 stderr 给 warning（exit 0 不变）；任务书仍生成。MCP flow_brief 把该 warning 作为第二个 content 块返回，第一块仍是任务书 Markdown。

### 非目标

- 不阻断 brief（exit 仍 0），不改 check-return 语义
- 不改任务包 schema/criteria
- 不改 docs/kit/**、不 commit/push

## 工作项

### PB1. CLI brief 在任务包 experience 的 candidates/rejected/added/note 全空时，stderr 追加 warning（exit 0，任务书照常输出）；任一非空时不 warning；测试覆盖先红后绿

- 证据：待填

### PB2. MCP flow_brief 在 CLI stderr 有 warning 时返回两个 content 块：第一块仍是任务书 Markdown，第二块是 warning；无 warning 仍一块；不改变工具数

- 证据：待填

### PB3. README/DESIGN/RUNBOOK/CHANGELOG/skill/AGENTS 同步；npm run check 全绿（395+）；npm run docs:check；未 commit/push

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| PB1 | CLI brief 在任务包 experience 的 candidates/rejected/added/note 全空时，stderr 追加 warning（exit 0，任务书照常输出）；任一非空时不 warning；测试覆盖先红后绿 | 待填 |
| PB2 | MCP flow_brief 在 CLI stderr 有 warning 时返回两个 content 块：第一块仍是任务书 Markdown，第二块是 warning；无 warning 仍一块；不改变工具数 | 待填 |
| PB3 | README/DESIGN/RUNBOOK/CHANGELOG/skill/AGENTS 同步；npm run check 全绿（395+）；npm run docs:check；未 commit/push | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

项目库 lesson suggest --tag=brief 无命中；通用库 06-通用经验 人工复核选 LESSON-GEN-001/006/013

### LESSON-GEN-001（命中：人工选择：kit/06-通用经验:测试有效性）

- 规则：先证明测试命中目标，再验证正反路径
- 为什么：brief warning 要证明任务书仍生成且 stderr 真的多一行
- 证据：启动包 06-通用经验/LESSON-GEN-001-测试目标与独立判据.md

### LESSON-GEN-006（命中：人工选择：kit/06-通用经验:文档一致性）

- 规则：派生文档只维护一个权威输入
- 为什么：brief 的 warning 与任务书经验节都从同一 experience 字段派生
- 证据：启动包 06-通用经验/LESSON-GEN-006-派生文档单一来源.md

### LESSON-GEN-013（命中：人工选择：kit/06-通用经验:门禁/CI）

- 规则：守卫/门禁自身要能证明会红
- 为什么：先证明缺记录时 warning 会出现，再验证有记录时不出
- 证据：启动包 06-通用经验/LESSON-GEN-013-门禁自身可信度.md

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
- 固定节：一句话结果、变更文件、验证证据、未验证、本次发现、经验系统交付检查
- 字数上限：1000

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-PILOT-BRIEF-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
