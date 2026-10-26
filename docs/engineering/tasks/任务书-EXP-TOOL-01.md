---
title: 任务单 · EXP-TOOL-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L1
---

# 任务单 · EXP-TOOL-01 经验回路工具化：两库检索、检索记录、缺失警告

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L1
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/cli.ts、src/commands/lesson.ts、src/core/lesson.ts、src/core/config.ts、src/core/brief.ts、src/commands/brief.ts、src/commands/check-return.ts、src/core/task-package.ts、tests/lesson.test.ts、tests/lesson-core.test.ts、tests/lesson-suggest.test.ts、tests/lesson-suggest-core.test.ts、tests/brief.test.ts、tests/brief-core.test.ts、tests/check-return.test.ts、tests/check-return-core.test.ts、tests/cli.test.ts、tests/task-package.test.ts、README.md、docs/DESIGN.md、docs/RUNBOOK.md、CHANGELOG.md、skills/project-flow/SKILL.md、AGENTS.md、docs/engineering/experience/**、docs/engineering/tasks/EXP-TOOL-01.task.json、docs/engineering/tasks/任务书-EXP-TOOL-01.md、docs/engineering/tasks/交付-EXP-TOOL-01.md
- 禁止路径：docs/kit/**、plugin/**、dsh-plugin/**
- 风险：L1

### 必读片段

- src/commands/lesson.ts
- src/core/lesson.ts
- src/core/brief.ts
- src/commands/check-return.ts
- docs/RUNBOOK.md

## 目标与非目标

### 目标

把经验回路从流程约定补成可用的工具：1) lesson suggest 支持 --include-kit，同时检索项目台账与启动包 06-通用经验；2) 任务包 experience 增加 note/检索记录，brief 渲染；3) check-return 在任务包没有 experience.candidates/note 时给 warning（不是 error）。

### 非目标

- 不自动晋级通用经验、不写 docs/kit/**
- 不改 lesson add/promote 的收录/提案语义
- 不做 UI；不 commit/push
- 不引入网络依赖

## 工作项

### ET1. lesson suggest --include-kit 同时检索项目台账和 .flow.json kit.path/06-通用经验；返回条目能区分 source=project|kit（或等价字段），limit 合并后仍生效；kit 缺失时给出可见警告/状态，不静默当空

- 证据：待填

### ET2. 任务包 experience 支持 note/检索记录；brief 的 ## 经验 节渲染该记录；无 candidates 但有 note 时显示已检索，而不是只显示无命中

- 证据：待填

### ET3. check-return 在任务包没有 experience.candidates 且没有 experience.note 时追加 warning（退出码不变、不是 error）；有任意 candidates 或 note 时不警告；测试覆盖先红后绿

- 证据：待填

### ET4. README/DESIGN/RUNBOOK/CHANGELOG/skill/AGENTS 同步；npm run check 全绿；新增测试覆盖 ET1—ET3；未 commit/push

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| ET1 | lesson suggest --include-kit 同时检索项目台账和 .flow.json kit.path/06-通用经验；返回条目能区分 source=project\|kit（或等价字段），limit 合并后仍生效；kit 缺失时给出可见警告/状态，不静默当空 | 待填 |
| ET2 | 任务包 experience 支持 note/检索记录；brief 的 ## 经验 节渲染该记录；无 candidates 但有 note 时显示已检索，而不是只显示无命中 | 待填 |
| ET3 | check-return 在任务包没有 experience.candidates 且没有 experience.note 时追加 warning（退出码不变、不是 error）；有任意 candidates 或 note 时不警告；测试覆盖先红后绿 | 待填 |
| ET4 | README/DESIGN/RUNBOOK/CHANGELOG/skill/AGENTS 同步；npm run check 全绿；新增测试覆盖 ET1—ET3；未 commit/push | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### LESSON-GEN-001（命中：kit/06-通用经验:测试有效性/负向测试）

- 规则：先证明测试命中目标，再验证正反路径
- 为什么：避免路径拼错、接口不存在也因 404 预期变绿
- 证据：启动包 06-通用经验/LESSON-GEN-001-测试目标与独立判据.md

### LESSON-GEN-006（命中：kit/06-通用经验:文档一致性/生成物）

- 规则：可机械推导的文档只维护一个权威输入
- 为什么：brief 的经验节和 note 是派生渲染，不能双写两套结论
- 证据：启动包 06-通用经验/LESSON-GEN-006-派生文档单一来源.md

### LESSON-GEN-013（命中：kit/06-通用经验:门禁/CI）

- 规则：守卫/门禁自身要能证明会红
- 为什么：check-return 的缺失警告必须先证明能触发，再谈通过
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
- 字数上限：1200

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-EXP-TOOL-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
