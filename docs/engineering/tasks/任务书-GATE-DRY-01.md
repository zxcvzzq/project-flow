---
title: 任务单 · GATE-DRY-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L1
---

# 任务单 · GATE-DRY-01 gate --dry-run：只预览命令，不执行

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L1
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/cli.ts、src/commands/gate.ts、src/core/gate.ts、tests/gate.test.ts、tests/cli.test.ts、README.md、docs/DESIGN.md、docs/RUNBOOK.md、CHANGELOG.md、skills/project-flow/SKILL.md、docs/engineering/tasks/GATE-DRY-01.task.json、docs/engineering/tasks/任务书-GATE-DRY-01.md、docs/engineering/tasks/交付-GATE-DRY-01.md
- 禁止路径：docs/kit/**、plugin/**、dsh-plugin/**
- 风险：L1

### 必读片段

- src/commands/gate.ts
- src/core/gate.ts
- tests/gate.test.ts
- docs/RUNBOOK.md

## 目标与非目标

### 目标

为 flow gate 增加 --dry-run：读取 gate.json，输出将执行的步骤（id/name/command/timeoutMs），不执行命令、不写 gate 报告、不写运行台账；正常 gate 行为不变。

### 非目标

- 不改 gate 的执行/失败即停语义
- 不把 gate 暴露成 MCP 执行工具
- 不做 UI/审批；不提交、不 push

## 工作项

### GD1. flow gate --dry-run 输出将执行的步骤（含 command/timeoutMs），退出 0；不执行命令、不写 gate-latest.json、不追加 runs.jsonl

- 证据：待填

### GD2. flow gate --dry-run --json 输出可解析对象（dryRun=true、steps、configPath）；非法配置仍 exit 2；正常 gate 行为不变

- 证据：待填

### GD3. 新增测试覆盖 dry-run 不执行/不写报告/JSON 形状；npm run check 全绿；README/RUNBOOK/DESIGN/CHANGELOG/skill 说明同步

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| GD1 | flow gate --dry-run 输出将执行的步骤（含 command/timeoutMs），退出 0；不执行命令、不写 gate-latest.json、不追加 runs.jsonl | 待填 |
| GD2 | flow gate --dry-run --json 输出可解析对象（dryRun=true、steps、configPath）；非法配置仍 exit 2；正常 gate 行为不变 | 待填 |
| GD3 | 新增测试覆盖 dry-run 不执行/不写报告/JSON 形状；npm run check 全绿；README/RUNBOOK/DESIGN/CHANGELOG/skill 说明同步 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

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
- 字数上限：1000

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-GATE-DRY-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
