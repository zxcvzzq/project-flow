---
title: 任务单 · IMPROVE-P2-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · IMPROVE-P2-01 审计改进 P2：审计工具、适用性复核与治理台账

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：/Applications/My_everything/dsh/project-flow
- HEAD：1461d9a（工作区含 P0/P1/P2 未提交改动）
- 只读：否
- 允许路径：src/**、tests/**、package.json、tsconfig.json、README.md、docs/DESIGN.md、docs/RUNBOOK.md、docs/engineering/**、.github/**
- 禁止路径：docs/kit/**
- 风险：L2

### 必读片段

- docs/engineering/audit/改进方案-project-flow-2026-10-26.md
- docs/engineering/audit/evidence.json
- docs/kit/00-核心规范/回执与证据规范.md

## 目标与非目标

### 目标

按审计改进方案 P2 批次，补 flow audit mark/brief --missing/status，完成 20 条未验证改判与 4 条补证、B5/E10 口径修正、F1/N9 证据修正，建立风险/债务/issue/复盘台账，清理无用符号并重审审计报告。

### 非目标

- 不伪造审计结论；分数以 audit score 重算为准
- 不改启动包正文（docs/kit/**）
- 不 push、不做生产部署
- 不做 ledger 命令/状态机（DESIGN §17.5 暂缓）

## 工作项

### IP2-1. flow audit mark 可按 id 写 na/unverified/score，校验 id/reason/分值/有分有据，并原子更新 evidence.json

- 证据：待填

### IP2-2. flow audit brief --missing 输出缺失/未验证条目清单，含清单原文与原因

- 证据：待填

### IP2-3. flow audit status 报告最近审计报告的 HEAD/工作区漂移、上次复核日与建议复核日

- 证据：待填

### IP2-4. 按 §3 改判 20 条结构性 N/A、补证 G16/I1/I6/I11，并修正 B5/E10/F1/N9 口径；audit check --strict 0 缺失

- 证据：待填

### IP2-5. 建立风险例外、技术债、issue 模板、复盘模板与一篇真实复盘；不含虚构事故

- 证据：待填

### IP2-6. 开启 noUnusedLocals/Parameters 并删除 src/core/task.ts 兼容层，更新引用与测试

- 证据：待填

### IP2-7. npm run check 全绿；audit score 重算并更新审计报告 verified_against/状态；docs:check 通过

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| IP2-1 | flow audit mark 可按 id 写 na/unverified/score，校验 id/reason/分值/有分有据，并原子更新 evidence.json | 待填 |
| IP2-2 | flow audit brief --missing 输出缺失/未验证条目清单，含清单原文与原因 | 待填 |
| IP2-3 | flow audit status 报告最近审计报告的 HEAD/工作区漂移、上次复核日与建议复核日 | 待填 |
| IP2-4 | 按 §3 改判 20 条结构性 N/A、补证 G16/I1/I6/I11，并修正 B5/E10/F1/N9 口径；audit check --strict 0 缺失 | 待填 |
| IP2-5 | 建立风险例外、技术债、issue 模板、复盘模板与一篇真实复盘；不含虚构事故 | 待填 |
| IP2-6 | 开启 noUnusedLocals/Parameters 并删除 src/core/task.ts 兼容层，更新引用与测试 | 待填 |
| IP2-7 | npm run check 全绿；audit score 重算并更新审计报告 verified_against/状态；docs:check 通过 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：只改 allowed_paths；新增 audit mark/brief --missing/status、治理台账与复盘；删除 src/core/task.ts 兼容层；不碰 docs/kit/**。
- 事务与副作用：audit mark 先校验后原子写 evidence.json；重审只改证据/报告，不改代码行为；治理台账是 Markdown，不动运行数据。
- 幂等与并发：mark 按 id 覆盖单条，可重复；brief --missing 只读；status 只读；证据写前重新校验。
- 拒绝路径：未知 id/分值越界/三模式同给/无证据分数均 exit 2；audit status 无报告/漂移 exit 1；不打印堆栈。
- 红线自检：未触碰生产/客户数据/密钥；未 push；N/A 逐条写理由与复核日，未把未验证写成已排除。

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
- 字数上限：1800

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-IMPROVE-P2-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
