---
title: 任务单 · DSH-INT-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L1
---

# 任务单 · DSH-INT-01 DSH 集成：MCP 读写工具 + project-flow skill

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L1
- 仓库：/Applications/My_everything/dsh/project-flow
- HEAD：1496f35（工作区含 DSH 集成改动）
- 只读：否
- 允许路径：plugin/**、skills/**、tests/**、README.md、AGENTS.md、CHANGELOG.md、docs/DESIGN.md、docs/engineering/**
- 禁止路径：docs/kit/**、dsh-plugin/**
- 风险：L1

### 必读片段

- plugin/README.md
- skills/project-flow/SKILL.md
- docs/DESIGN.md

## 目标与非目标

### 目标

把 project-flow 在 DSH 里的接入从 7 个只读工具扩成 14 只读 + 4 安全写（预览/confirm），新增 skills/project-flow/SKILL.md 说明完整流程与安全边界，并挂到 DSH 的 skill-filesystem；gate/auto run 等执行类操作仍只在终端。

### 非目标

- 不恢复 dsh-project-flow 页面插件
- 不把 gate/auto run 暴露成 MCP 工具
- 不做 UI 卡片/写审批系统
- 不 push（由用户确认后统一推送）

## 工作项

### DSH1. MCP server 暴露 14 个只读 + 4 个安全写工具；写工具 confirm=false 只预览、confirm=true 才执行；gate/auto run 不暴露

- 证据：待填

### DSH2. skills/project-flow/SKILL.md 覆盖读写工具映射、标准流程、gate/CLI-only 规则与安全边界；DSH 技能目录可见 project-flow

- 证据：待填

### DSH3. npm run check 371/371；npm run test:coverage 过 88/68/94；plugin/README、DESIGN、README、AGENTS 同步

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| DSH1 | MCP server 暴露 14 个只读 + 4 个安全写工具；写工具 confirm=false 只预览、confirm=true 才执行；gate/auto run 不暴露 | 待填 |
| DSH2 | skills/project-flow/SKILL.md 覆盖读写工具映射、标准流程、gate/CLI-only 规则与安全边界；DSH 技能目录可见 project-flow | 待填 |
| DSH3 | npm run check 371/371；npm run test:coverage 过 88/68/94；plugin/README、DESIGN、README、AGENTS 同步 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：只改 plugin/、skills/、tests/、README/AGENTS/CHANGELOG/docs；不碰 docs/kit 与 dsh-plugin 页面。
- 事务与副作用：MCP 写工具 confirm=false 只预览；confirm=true 才调用 CLI；不改 DSH 页面。
- 幂等与并发：预览幂等；写工具最终由 CLI 的锁/原子写兜底；skill 可重复加载。
- 拒绝路径：gate/auto run 不暴露；confirm 非 true 不执行；工具参数非法返回错误文本；不打印堆栈。
- 红线自检：未触碰生产/客户数据/密钥；未 push；未替用户确认写操作。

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
- 字数上限：1200

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-DSH-INT-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
