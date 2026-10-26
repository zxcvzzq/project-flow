---
title: 任务单 · CLEAN-PLUGIN-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L1
---

# 任务单 · CLEAN-PLUGIN-01 删除已停止的 dsh-plugin 页面插件死代码

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L1
- 仓库：/Applications/My_everything/dsh/project-flow
- HEAD：0f6d5d1（清理未提交）
- 只读：否
- 允许路径：dsh-plugin/**、README.md、AGENTS.md、CHANGELOG.md、docs/DESIGN.md、docs/engineering/**
- 禁止路径：docs/kit/**、plugin/**、skills/**
- 风险：L1

### 必读片段

- docs/DESIGN.md
- AGENTS.md

## 目标与非目标

### 目标

DSH 集成已改为 MCP + skill；dsh-plugin/ 页面插件从未安装且会导致 ui-conversation boot 失败，删除其代码并同步文档，保留 plugin/（MCP server）与 skills/。

### 非目标

- 不删 plugin/mcp-server.mjs（当前 MCP 接入）
- 不删 skills/project-flow/SKILL.md
- 不改 DSH profile 的 MCP/skill 配置
- 不重写历史审查/交付记录

## 工作项

### CP1. 删除 dsh-plugin/ 下 5 个文件；README/AGENTS/DESIGN/CHANGELOG 说明页面插件已删除、MCP+skill 保留

- 证据：待填

### CP2. npm run check 371/371；npm run docs:check 通过；gate 通过；仓库内无对 dsh-plugin 的活引用（历史记录除外）

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| CP1 | 删除 dsh-plugin/ 下 5 个文件；README/AGENTS/DESIGN/CHANGELOG 说明页面插件已删除、MCP+skill 保留 | 待填 |
| CP2 | npm run check 371/371；npm run docs:check 通过；gate 通过；仓库内无对 dsh-plugin 的活引用（历史记录除外） | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：只删 dsh-plugin/** 并改 README/AGENTS/CHANGELOG/DESIGN/任务文件；不碰 plugin/、skills/、docs/kit。
- 事务与副作用：git rm 删除 5 个文件；历史审查/交付记录不改写；MCP 与 skill 配置不动。
- 幂等与并发：删除可重复（已不存在则无操作）；文档更新幂等。
- 拒绝路径：不删 plugin/mcp-server.mjs；不删 skills/；不恢复页面插件。
- 红线自检：未触碰生产/客户数据/密钥；未 push；未改 DSH 运行配置。

## 经验

无命中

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
- 固定节：一句话结果、变更文件、验证证据
- 字数上限：800

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-CLEAN-PLUGIN-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
