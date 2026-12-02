---
title: 任务单 · PF-EN-01
doc_type: task
status: READY
owner: 待分配
reviewer: independent auditor
verified_against: 待填
risk: L2
---

# 任务单 · PF-EN-01 English product surface

## 基本信息

- 角色：builder
- 审查人：independent auditor
- 审查等级：L2
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/**、tests/**、README.md、AGENTS.md、docs/DESIGN.md、docs/RUNBOOK.md、CHANGELOG.md、skills/**、docs/engineering/plans/PF-EN-01*、docs/engineering/tasks/PF-EN-01*、docs/engineering/tasks/交付-PF-EN-01*、docs/engineering/review/*PF-EN-01*、docs/engineering/evidence/agent-runs.jsonl
- 禁止路径：docs/engineering/plans/0*、docs/engineering/plans/1*、docs/engineering/plans/2*、docs/engineering/plans/3*、docs/engineering/plans/4*、docs/engineering/tasks/*.task.json、docs/engineering/tasks/任务书-*、docs/engineering/tasks/交付-*、docs/engineering/review/*、docs/engineering/evidence/*、docs/kit/**、dsh-plugin/**、.git/**
- 风险：L2

### 必读片段

- docs/engineering/plans/PF-EN-01-english-product-surface.md
- src/cli.ts
- src/core/sections.ts
- src/core/receipt.ts

## 目标与非目标

### 目标

Translate the project-flow product surface from Chinese to concise English: CLI help/usage/output/errors, source comments and developer strings, test names/comments/assertions, top-level docs and skills. Preserve behaviour, JSON shapes, exit codes, command names, protocol section headings and historical engineering records. Use the plan docs/engineering/plans/PF-EN-01-english-product-surface.md as the style and scope contract.

### 非目标

- Do not translate docs/engineering/** historical plans, task packages, receipts, reviews, evidence or gate records
- Do not translate tests/fixtures/** Chinese data; they exercise legacy Chinese inputs
- Do not rename commands, JSON keys, exit codes, package name, task ids, paths or commit hashes
- Do not change parsing rules, state transitions, scoring logic or output ordering
- Do not commit or push; the lead commits after review

## 工作项

### EN1. flow help, every command usage string and every CLI error message are English; command names, flags, paths, JSON keys and exit codes are unchanged.

- 证据：待填

### EN2. Human-readable command output and JSON error envelopes are English except protocol section headings and documented placeholders.

- 证据：待填

### EN3. README.md, AGENTS.md, docs/DESIGN.md, docs/RUNBOOK.md, CHANGELOG.md and the three project-flow skills are English and match the final command surface.

- 证据：待填

### EN4. Source comments and test names/comments are English. Chinese remains only in the documented allowlist: docs/engineering/**, tests/fixtures/**, protocol section keywords and placeholder words.

- 证据：待填

### EN5. Behaviour is unchanged: npm run typecheck passes, targeted tests pass, and the final npm run check passes.

- 证据：待填

### EN6. No historical engineering record is edited; git diff for docs/engineering is limited to PF-EN-01 plan, task, receipt and review files.

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| EN1 | flow help, every command usage string and every CLI error message are English; command names, flags, paths, JSON keys and exit codes are unchanged. | 待填 |
| EN2 | Human-readable command output and JSON error envelopes are English except protocol section headings and documented placeholders. | 待填 |
| EN3 | README.md, AGENTS.md, docs/DESIGN.md, docs/RUNBOOK.md, CHANGELOG.md and the three project-flow skills are English and match the final command surface. | 待填 |
| EN4 | Source comments and test names/comments are English. Chinese remains only in the documented allowlist: docs/engineering/**, tests/fixtures/**, protocol section keywords and placeholder words. | 待填 |
| EN5 | Behaviour is unchanged: npm run typecheck passes, targeted tests pass, and the final npm run check passes. | 待填 |
| EN6 | No historical engineering record is edited; git diff for docs/engineering is limited to PF-EN-01 plan, task, receipt and review files. | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

PF-RUNS-01 showed that help-text assertions are spread across tests. Keep src/cli.ts and cross-cutting help tests in one final slice (F), after command slices A-E, to avoid assertion drift. Keep Chinese fixtures as legacy compatibility tests.

未注入候选。

## 文档影响

- 需更新：`README.md`
- 需更新：`AGENTS.md`
- 需更新：`docs/DESIGN.md`
- 需更新：`docs/RUNBOOK.md`
- 需更新：`CHANGELOG.md`
- 需更新：`skills/project-flow/SKILL.md`
- 需更新：`skills/project-flow-builder/SKILL.md`
- 需更新：`skills/project-flow-auditor/SKILL.md`
- 说明：The product surface is the deliverable; docs and skills must match the translated CLI.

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

- 交付记录：docs/engineering/tasks/交付-PF-EN-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
