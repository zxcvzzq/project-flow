---
title: Task book · PF-ROUTING-02C-IMPL-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 332b2d2
risk: L2
---

# Task book · PF-ROUTING-02C-IMPL-AUD 冻结策略 v1 纯评分器 · 独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02c-impl-aud
- HEAD: 332b2d2
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-ROUTING-02C-IMPL-AUD.md, docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/**, docs/engineering/experience/GEN-PF-ROUTING-02C-IMPL-AUD.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, src/**, tests/**, plugin/**, skills/**
- Risk: L2

### Required reading

- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/plans/PF-ROUTING-02C0/policy.md
- docs/engineering/plans/PF-ROUTING-02C0/cases.json
- docs/engineering/plans/PF-ROUTING-02C0/expected.json
- docs/engineering/tasks/PF-ROUTING-02C-IMPL.task.json
- docs/engineering/tasks/交付-PF-ROUTING-02C-IMPL.md
- src/core/routing-policy-v1.ts

## Goals and non-goals

### Goal

独立复验 PF-ROUTING-02C-IMPL 的冻结 D1/D2，先独立重算 02C0 政策公式与金本，再逐字段比对实现输出；给出分级发现与裁决建议。

### Non-goals

- 不接入真实事件、不改评分策略、不实现自适应路由或 CLI。

## Work items

### C1. 独立重算 02C0 冻结金本：29 查询/39 候选行/每候选字段与 29 项注记，0 失配；不得先读实现输出再拟合。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C1.md`

### C2. 公式锚点与权重独立手算：accepted +7、changes-requested +2 基分、分差 4 时 64.17%（43/120+77/120）、0.85/0.15 与固定 profile 保序。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C2.md`

### C3. 窗口/身份/隔离/归因：30 天闭区间 ±1ms、最近五任务、别名同三元组合并、四重隔离、quota/auth 中立、截断去重；M3/M4 场景逐项复现。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C3.md`

### C4. 先红后绿与真实缺陷：在 setup 3041457 上同一测试红、D1 绿；独立验证负零与 1-ulp 结合律修复；另造反例留原始输出。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C4.md`

### C5. 交付链：D1 仅评分器与测试、D2 仅证据/回执/GEN；在 D2 快照复跑 check-return、定向与 695/695；对照 allowed/forbidden、契约 blob；给出 P0–P3 与建议。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 独立重算 02C0 冻结金本：29 查询/39 候选行/每候选字段与 29 项注记，0 失配；不得先读实现输出再拟合。 | docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C1.md |
| C2 | 公式锚点与权重独立手算：accepted +7、changes-requested +2 基分、分差 4 时 64.17%（43/120+77/120）、0.85/0.15 与固定 profile 保序。 | docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C2.md |
| C3 | 窗口/身份/隔离/归因：30 天闭区间 ±1ms、最近五任务、别名同三元组合并、四重隔离、quota/auth 中立、截断去重；M3/M4 场景逐项复现。 | docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C3.md |
| C4 | 先红后绿与真实缺陷：在 setup 3041457 上同一测试红、D1 绿；独立验证负零与 1-ulp 结合律修复；另造反例留原始输出。 | docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C4.md |
| C5 | 交付链：D1 仅评分器与测试、D2 仅证据/回执/GEN；在 D2 快照复跑 check-return、定向与 695/695；对照 allowed/forbidden、契约 blob；给出 P0–P3 与建议。 | docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 auditor/复核三源检索；见候选及排除记录。

### LESSON-GEN-003 (hit: kit/06-通用经验；复核)

- Rule: 独立重开输入，不依赖成功摘要。
- Why: 固定版本独立复算。
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-ROUTING-02C-IMPL-AUD.md`
- Note: 独立审计结论由 lead 封包。

## Role card (/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/auditor.md)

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

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 依赖 PF-ROUTING-02C-IMPL。使用冻结输入，不接真实事件。
- [ ] lead 从 D2 332b2d2 建独立树，绑定 D1 aded4d2/builder setup 3041457 与本包 head=D2，重新生成 brief 后提交 AUD setup；原始审计证据由 lead 原样封包。
- [ ] 审计使用 auditor-strong，首选 cc-qwen4-max-ro，替补 grok-47-ro；实际模型与会话须与 builder 不同。
- [ ] 禁止访问 8787/8812、云端、生产、供应商或真实凭据；不 push，不改台账/冻结契约。
- [ ] 回滚点：停新审计，保留已封存证据，退回主树。
- [ ] 问题只记「需要决定」的 needs/blocking/question/options/recommendation/consequence，由 lead 原样上升。

## Output schema

- Table columns: 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现, 独立反例, 发现分级与建议
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 30
- Extension minutes: 10
- Source: package
- Confidence: medium
- Basis: 独立重算金本+公式锚点+负例+交付链复跑。
- Primary: cc-qwen4-max-ro
- Fallback identities: grok-47-ro
- Agent / model / effort: claude-ro / qwen4-max / high
- Calls / tokens: 1 / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02C-IMPL-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
