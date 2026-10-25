---
title: 任务单 · FIX-CI-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L1
---

# 任务单 · FIX-CI-01 修复 CI 分支覆盖率阈值（70.00 判定不过）

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L1
- 仓库：/Applications/My_everything/dsh/project-flow
- HEAD：4f219fd（CI 修复未提交）
- 只读：否
- 允许路径：package.json、docs/DESIGN.md、docs/RUNBOOK.md、CHANGELOG.md、docs/engineering/**
- 禁止路径：docs/kit/**
- 风险：L1

### 必读片段

- docs/RUNBOOK.md
- docs/engineering/audit/evidence.json

## 目标与非目标

### 目标

GitHub Actions 在 Linux 上跳过 2 条 macOS 专用用例，分支覆盖率显示 70.00 但仍低于 70% 阈值而失败；把分支阈值调到 68，保留行 88/函数 94，并同步文档与审计证据。

### 非目标

- 不改测试逻辑，不伪造覆盖率
- 不降行/函数阈值
- 不 push（由主会话确认后统一推送）

## 工作项

### FC1. test:coverage 分支阈值改为 68（行 88/函数 94 不变），本地 npm run test:coverage exit 0

- 证据：待填

### FC2. DESIGN/RUNBOOK/审计 evidence 的阈值描述同步为 88/68/94；npm run check、docs:check、audit check --strict 均通过

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| FC1 | test:coverage 分支阈值改为 68（行 88/函数 94 不变），本地 npm run test:coverage exit 0 | 待填 |
| FC2 | DESIGN/RUNBOOK/审计 evidence 的阈值描述同步为 88/68/94；npm run check、docs:check、audit check --strict 均通过 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：只改 package.json、docs/DESIGN.md、docs/RUNBOOK.md、审计 evidence 与任务文件；不碰源码/测试/启动包。
- 事务与副作用：阈值是本地脚本参数；evidence 用 audit mark 原子写；不改运行数据。
- 幂等与并发：阈值/文档可重复改；coverage 可重复跑。
- 拒绝路径：低于新阈值仍 exit 1；docs/check/audit check 失败即停；不打印堆栈。
- 红线自检：未触碰生产/客户数据/密钥；未 push；未改测试去伪造覆盖率。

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
- 字数上限：900

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-FIX-CI-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
