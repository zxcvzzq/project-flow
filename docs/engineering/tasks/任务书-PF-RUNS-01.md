---
title: 任务单 · PF-RUNS-01
doc_type: task
status: READY
owner: 待分配
reviewer: lead
verified_against: 待填
risk: L1
---

# 任务单 · PF-RUNS-01 只读查询 agent-runs 派单台账

## 基本信息

- 角色：builder
- 审查人：lead
- 审查等级：L1
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/cli.ts、src/commands/agent-runs.ts、tests/agent-runs.test.ts、README.md、docs/DESIGN.md、AGENTS.md、docs/engineering/tasks/PF-RUNS-01.task.json、docs/engineering/tasks/任务书-PF-RUNS-01.md、docs/engineering/tasks/交付-PF-RUNS-01.md
- 禁止路径：docs/kit/**、dsh-plugin/**
- 风险：L1

### 必读片段

- src/core/run-log.ts
- src/commands/run.ts
- src/cli.ts

## 目标与非目标

### 目标

新增只读命令 flow runs，查询 docs/engineering/evidence/agent-runs.jsonl，支持按任务 ID、角色和条数过滤；缺失台账按空结果处理，坏行计数但不阻断；输出人读列表与 --json 结构，供主会话与 auditor 判断谁执行、谁审核、是否同一模型。

### 非目标

- 不新增写台账路径，不改 flow run 的落盘逻辑
- 不做跨项目聚合、不做 Web/UI、不做常驻查询服务
- 不改 agent-runs.jsonl 的字段定义
- 不 commit/push，不改 docs/kit/**

## 工作项

### PR1. flow runs 读取 docs/engineering/evidence/agent-runs.jsonl，默认按时间倒序（同时间保持文件顺序反转），支持 --task、--role、--limit；--limit 必须为正整数，非法值 exit 2 并给用法；台账缺失时返回空结果并 exit 0，stderr 说明未找到台账。

- 证据：待填

### PR2. 坏行（非 JSON、缺 schemaVersion、字段类型不符）不导致崩溃，计入 invalid 并在 stderr 提示；有效记录按 AgentRunEntry 投影，不把坏行静默当有效。

- 证据：待填

### PR3. 人读输出包含 runId、taskId、role、profile、model、executor、attempt、exitCode、failure（有则显示）；--json 输出 {schemaVersion:1,ok:true,path,total,invalid,records}，records 字段与 AgentRunEntry 一致；退出码 0/2。

- 证据：待填

### PR4. 测试覆盖：无台账、正常读取、按 task/role 过滤、limit、坏行、非法 limit、--json 契约、CLI 退出码；先红后绿。

- 证据：待填

### PR5. README、docs/DESIGN、AGENTS 与 CLI help 同步；npm run check 全绿；未 commit/push。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| PR1 | flow runs 读取 docs/engineering/evidence/agent-runs.jsonl，默认按时间倒序（同时间保持文件顺序反转），支持 --task、--role、--limit；--limit 必须为正整数，非法值 exit 2 并给用法；台账缺失时返回空结果并 exit 0，stderr 说明未找到台账。 | 待填 |
| PR2 | 坏行（非 JSON、缺 schemaVersion、字段类型不符）不导致崩溃，计入 invalid 并在 stderr 提示；有效记录按 AgentRunEntry 投影，不把坏行静默当有效。 | 待填 |
| PR3 | 人读输出包含 runId、taskId、role、profile、model、executor、attempt、exitCode、failure（有则显示）；--json 输出 {schemaVersion:1,ok:true,path,total,invalid,records}，records 字段与 AgentRunEntry 一致；退出码 0/2。 | 待填 |
| PR4 | 测试覆盖：无台账、正常读取、按 task/role 过滤、limit、坏行、非法 limit、--json 契约、CLI 退出码；先红后绿。 | 待填 |
| PR5 | README、docs/DESIGN、AGENTS 与 CLI help 同步；npm run check 全绿；未 commit/push。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

项目库 lesson suggest --tag=dispatch 无命中；通用库无命中。按现有 run-log/命令风格实现，保持只读、不引入依赖。

未注入候选。

## 文档影响

- 需更新：`README.md`
- 需更新：`docs/DESIGN.md`
- 需更新：`AGENTS.md`
- 说明：新增只读命令，需要同步命令表、设计说明与团队派单段。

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
- 固定节：改动文件、验证证据、未验证、经验系统交付检查
- 字数上限：待填

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-PF-RUNS-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
