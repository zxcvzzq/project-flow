---
title: 任务单 · PF-RUNS-01-AUDIT
doc_type: task
status: READY
owner: 待分配
reviewer: lead
verified_against: 待填
risk: L1
---

# 任务单 · PF-RUNS-01-AUDIT 独立审核 PF-RUNS-01 只读查询命令

## 基本信息

- 角色：auditor
- 审查人：lead
- 审查等级：L1
- 仓库：待填
- HEAD：待填
- 只读：是
- 允许路径：docs/engineering/tasks/交付-PF-RUNS-01-AUDIT.md
- 禁止路径：src/**、tests/**、docs/kit/**、dsh-plugin/**
- 风险：L1

### 必读片段

- docs/engineering/tasks/PF-RUNS-01.task.json
- docs/engineering/tasks/任务书-PF-RUNS-01.md
- docs/engineering/tasks/交付-PF-RUNS-01.md

## 目标与非目标

### 目标

以只读方式独立审核 PF-RUNS-01 的交付：核对任务包判据 PR1–PR5、交付回执、实际 diff、测试与 CLI 行为，给出 ACCEPTED / CHANGES_REQUESTED / BLOCKED 结论。不得修改实现代码、不得补测试、不得改 builder 回执。

### 非目标

- 不实现或修复 flow runs
- 不改任务包、不改 builder 回执
- 不 commit/push
- 不把未验证项写成已通过

## 工作项

### A1. 核对 PF-RUNS-01 任务包、任务书与交付回执：front matter 六字段完整；回执含变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、本次发现；结论与证据一致，不以声明代替证据。

- 证据：待填

### A2. 独立复跑 flow runs 的关键行为：无台账、正常读取、--task/--role/--limit 过滤、坏行、非法 limit、--json 契约；记录实际命令、退出码与关键输出。

- 证据：待填

### A3. 核对测试是否先红后绿、是否覆盖 PR4 所列场景；独立跑 npm run check（或至少 typecheck + 相关测试 + 全量测试），记录结果。

- 证据：待填

### A4. 核对 README、docs/DESIGN、AGENTS 与 CLI help 是否同步；核对 diff 未超出 allowed_paths，未 commit/push，未改 docs/kit。

- 证据：待填

### A5. 检查实现是否只读：flow runs 不写台账、不写其他文件；坏行不会被静默当有效；缺失台账不会崩溃。

- 证据：待填

### A6. 回执给出逐条判据的 PASS/FAIL/未验证，发现项带 ID、严重度 P0–P2、文件:行、事实、影响、建议；最终结论只能是 ACCEPTED / CHANGES_REQUESTED / BLOCKED。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| A1 | 核对 PF-RUNS-01 任务包、任务书与交付回执：front matter 六字段完整；回执含变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、本次发现；结论与证据一致，不以声明代替证据。 | 待填 |
| A2 | 独立复跑 flow runs 的关键行为：无台账、正常读取、--task/--role/--limit 过滤、坏行、非法 limit、--json 契约；记录实际命令、退出码与关键输出。 | 待填 |
| A3 | 核对测试是否先红后绿、是否覆盖 PR4 所列场景；独立跑 npm run check（或至少 typecheck + 相关测试 + 全量测试），记录结果。 | 待填 |
| A4 | 核对 README、docs/DESIGN、AGENTS 与 CLI help 是否同步；核对 diff 未超出 allowed_paths，未 commit/push，未改 docs/kit。 | 待填 |
| A5 | 检查实现是否只读：flow runs 不写台账、不写其他文件；坏行不会被静默当有效；缺失台账不会崩溃。 | 待填 |
| A6 | 回执给出逐条判据的 PASS/FAIL/未验证，发现项带 ID、严重度 P0–P2、文件:行、事实、影响、建议；最终结论只能是 ACCEPTED / CHANGES_REQUESTED / BLOCKED。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

项目库 lesson suggest --tag=dispatch 无命中；通用库无命中。按审核者规程只读取证，结论以可复跑命令与文件:行为依据。

未注入候选。

## 文档影响

- 说明：审核任务本身不改产品文档；审核发现若要求补文档，写入回执的发现与建议。

## 角色卡（/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/auditor.md）

---
title: 角色卡 · 审计员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L1
---

# 审计员（auditor）

## 适用任务
- 只读评估代码/流程/证据，产出风险与缺陷清单；不改业务代码。
- 需要独立判断、不参与被审对象的实现。

## 必读片段
- `../00-核心规范/工程质量与风险分级.md`：R1—R6、风险分级。
- `../07-基准/基准-软件工程质量标准-v1.0.md`：16 维权重、0—4 锚点、等级/封顶。
- `../07-基准/基准-软件工程审计清单-v1.0.md`：187 条检查项。
- 任务包 `required_reading` 指定的项目文档。

## 允许 / 禁止
- 允许：读代码、跑只读命令、造低权限测试账号、写审计报告与证据。
- 禁止：改业务代码、改生产数据、把推断写成已确认结论。

## 判据
- 每条结论有证据；区分通过/风险/缺陷/未验证/不适用。
- 红线命中单独列，不因总分高而豁免。
- 抽样结果只代表样本，不冒充全量。

## 输出 schema
- 条目 ID | 适用性 | 结论 | 证据 | 严重度 | 限制/责任人。
- 先给结论摘要，再给逐条；建议与结论分列。

## 红线
- R1—R6 任一命中：暂停危险动作，继续安全取证，不伪装成“未发现”。

## 证据要求
- 命令、退出码、原始输出路径；截图需关联操作与预期。
- 证据标注代码版本（`verified_against` 或 HEAD）与时间。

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

- 交付记录：docs/engineering/tasks/交付-PF-RUNS-01-AUDIT.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
