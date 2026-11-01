---
title: 任务单 · DOCSYS-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · DOCSYS-01 文档系统最小版：doc init + doc check

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/cli.ts、src/commands/doc.ts、src/core/doc-system.ts、tests/doc-system.test.ts、tests/cli.test.ts、docs/README.md、docs/summaries/README.md、docs/.doc-system.json、docs/DESIGN.md、docs/RUNBOOK.md、docs/TECH-DEBT.md、docs/design/协作模型-v1-2026-10-28.md、gate.json、README.md、CHANGELOG.md、docs/engineering/experience/**、docs/engineering/tasks/DOCSYS-01.task.json、docs/engineering/tasks/任务书-DOCSYS-01.md、docs/engineering/tasks/交付-DOCSYS-01.md
- 禁止路径：docs/kit/**、package.json、.flow.json、src/commands/gate.ts、src/commands/push.ts、src/commands/guard.ts、src/commands/lesson.ts、docs/engineering/audit/**、docs/engineering/evidence/**、docs/engineering/ledger/**、docs/engineering/review/**、docs/engineering/plan/**
- 风险：L2

### 必读片段

- docs/design/协作模型-v1-2026-10-28.md（v0.3 决策更新）
- docs/kit/00-核心规范/文档组织与更新规范.md
- docs/kit/03-脚本/check-doc-system.py
- docs/kit/02-工程模板/文档系统配置模板.json
- src/cli.ts
- src/core/frontmatter.ts

## 目标与非目标

### 目标

新增 flow doc init / flow doc check：以 docs/.doc-system.json 为唯一纳管清单；init 幂等创建 docs/README.md、docs/summaries/README.md、docs/design/ 与配置；check 校验纳管文档的 9 项 front matter、枚举/日期、active current-state/contract 的 verified_against、deprecated replaced_by、本地链接；不检查 doc_type 必需章节（v1）。支持 --json 与退出码 0/1/2；把本仓库 DESIGN/RUNBOOK/TECH-DEBT/design memo/summaries 纳入并补 front matter；gate.json 增加 doc check 步骤。

### 非目标

- 不实现 doc_type 必需章节、generated 三节、legacy LESSON 例外（留给完整启动包检查器）
- 不做与启动包 check-doc-system.py 的一致性测试
- 不做 doc_impact / 任务包 / check-return 流程闭环（DOCSYS-02）
- 不新增 MCP 工具、不做 summaries 生成、不做外部发布
- 不改 docs/engineering 流程文档（只触任务/回执/经验）
- 不改 docs/kit、package.json、.flow.json

## 工作项

### D1. 配置固定为 docs/.doc-system.json：missing → exit 2 并提示 flow doc init；非法 JSON/字段类型/managed_docs 非字符串数组 → 2；managed_docs 为空且 allow_empty_managed_docs 不为 true → 2；路径必须是 docs 内存在的 .md，越界/缺失/非 .md → error。

- 证据：待填

### D2. flow doc init [--dir]：幂等创建 docs/README.md、docs/summaries/README.md、docs/design/ 与 .doc-system.json（managed 只含新建的两个 README）；已存在文件跳过、不覆盖；不自动把已存在的 DESIGN 等塞进清单；人类输出列出新建/跳过。

- 证据：待填

### D3. doc check 元数据：9 个必需字段缺失/空、doc_type/maintenance_mode/status 非法、last_verified 非 YYYY-MM-DD、active current-state/contract 的 verified_against 为 not-version-bound/unknown/pending/tbd、deprecated 缺 replaced_by 或替代目标不存在 → error；不检查 doc_type 必需章节（v1 明确写在文档里）。

- 证据：待填

### D4. doc check 链接：正文本地 Markdown 链接必须可达；忽略 http(s)/mailto/#/data 与 fenced code/行内代码里的示例；相对路径按文件所在目录解析；断链逐条点名。

- 证据：待填

### D5. doc check --json 契约：schemaVersion=1、ok、docsDir、checked、errors[{path,message}]；人类输出逐条列出并给 checked/errors 汇总；同输入两次逐字一致；退出码 0 无 error / 1 有 error / 2 输入或配置错误；不打印堆栈。

- 证据：待填

### D6. 本仓库狗粮：给 DESIGN（design）、RUNBOOK（guide）、TECH-DEBT（record）、docs/README 与 docs/summaries/README（index）补 front matter，design memo 已有；.doc-system.json 纳管这 6 篇；node src/cli.ts doc check --dir=. exit 0；断链若有则修（只在 allowed_paths 内）。

- 证据：待填

### D7. gate.json 增加 doc-check 步骤（node src/cli.ts doc check --json，timeout 30000）；gate --dry-run 列出两步；gate 跑通；改动不改变 gate 既有失败即停/报告绑定语义。

- 证据：待填

### D8. 文档与测试：README 命令表（17 个命令）、DESIGN 命令契约、RUNBOOK 用法、CHANGELOG 未发布同步；明确 v1 只查元数据/链接，不查章节，完整规则仍以启动包检查器为准。测试覆盖 D1—D6 正反例、init 幂等、JSON 契约、dogfood；npm run check / docs:check 全绿；不新增依赖、不改 docs/kit。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| D1 | 配置固定为 docs/.doc-system.json：missing → exit 2 并提示 flow doc init；非法 JSON/字段类型/managed_docs 非字符串数组 → 2；managed_docs 为空且 allow_empty_managed_docs 不为 true → 2；路径必须是 docs 内存在的 .md，越界/缺失/非 .md → error。 | 待填 |
| D2 | flow doc init [--dir]：幂等创建 docs/README.md、docs/summaries/README.md、docs/design/ 与 .doc-system.json（managed 只含新建的两个 README）；已存在文件跳过、不覆盖；不自动把已存在的 DESIGN 等塞进清单；人类输出列出新建/跳过。 | 待填 |
| D3 | doc check 元数据：9 个必需字段缺失/空、doc_type/maintenance_mode/status 非法、last_verified 非 YYYY-MM-DD、active current-state/contract 的 verified_against 为 not-version-bound/unknown/pending/tbd、deprecated 缺 replaced_by 或替代目标不存在 → error；不检查 doc_type 必需章节（v1 明确写在文档里）。 | 待填 |
| D4 | doc check 链接：正文本地 Markdown 链接必须可达；忽略 http(s)/mailto/#/data 与 fenced code/行内代码里的示例；相对路径按文件所在目录解析；断链逐条点名。 | 待填 |
| D5 | doc check --json 契约：schemaVersion=1、ok、docsDir、checked、errors[{path,message}]；人类输出逐条列出并给 checked/errors 汇总；同输入两次逐字一致；退出码 0 无 error / 1 有 error / 2 输入或配置错误；不打印堆栈。 | 待填 |
| D6 | 本仓库狗粮：给 DESIGN（design）、RUNBOOK（guide）、TECH-DEBT（record）、docs/README 与 docs/summaries/README（index）补 front matter，design memo 已有；.doc-system.json 纳管这 6 篇；node src/cli.ts doc check --dir=. exit 0；断链若有则修（只在 allowed_paths 内）。 | 待填 |
| D7 | gate.json 增加 doc-check 步骤（node src/cli.ts doc check --json，timeout 30000）；gate --dry-run 列出两步；gate 跑通；改动不改变 gate 既有失败即停/报告绑定语义。 | 待填 |
| D8 | 文档与测试：README 命令表（17 个命令）、DESIGN 命令契约、RUNBOOK 用法、CHANGELOG 未发布同步；明确 v1 只查元数据/链接，不查章节，完整规则仍以启动包检查器为准。测试覆盖 D1—D6 正反例、init 幂等、JSON 契约、dogfood；npm run check / docs:check 全绿；不新增依赖、不改 docs/kit。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

操作者库 4 条（OP-001—004）：tag=校验 命中 OP-002 但不采用；项目库无命中；通用库命中 LESSON-GEN-006（tag=文档）与 LESSON-GEN-013（tag=门禁）。

### LESSON-GEN-006（命中：kit/06-通用经验；标签 文档）

- 规则：派生文档与生成物要从单一来源确定性刷新
- 为什么：纳管清单只能从 docs/.doc-system.json 读，不能在 init/check/gate 各维护一份
- 证据：docs/kit/06-通用经验/LESSON-GEN-006-派生文档单一来源.md

### LESSON-GEN-013（命中：kit/06-通用经验；标签 门禁）

- 规则：守卫/门禁自身要能证明会红，并防缓存假绿
- 为什么：doc check 先写会红的反例（缺字段/坏链接/空清单），再进 gate；不能只测干净样本
- 证据：docs/kit/06-通用经验/LESSON-GEN-013-门禁自身可信度.md

### 未采用

- OP-002：本任务以 error 为主，没有非阻断 warning 的 stderr 透传消费者；不相关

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
- 字数上限：1600

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-DOCSYS-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
