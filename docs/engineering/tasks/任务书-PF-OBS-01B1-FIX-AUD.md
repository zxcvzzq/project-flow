---
title: Task book · PF-OBS-01B1-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 130e9ef
risk: L2
---

# Task book · PF-OBS-01B1-FIX-AUD PF-OBS-01B1-FIX 独立复验

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-b1-fix-aud
- HEAD: 130e9ef
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-OBS-01B1-FIX-AUD.md, docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/**, docs/engineering/experience/GEN-PF-OBS-01B1-FIX-AUD.md
- Forbidden paths: src/**, tests/**, plugin/**, skills/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, models.json, models.example.json, .flow.json, .env*, gate.json
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-OBS-01B1-AUD.md
- docs/engineering/tasks/交付-PF-OBS-01B1-FIX.md
- docs/engineering/plans/PF-OBS-02S-scorecard-v1.md
- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- tests/fixtures/scorecard/events.json
- tests/fixtures/scorecard/expected.json

## Goals and non-goals

### Goal

独立复验 scorecard.v1 三项 P2 修复：多项目游标快照序、偏移 config 归一、非规范 cost kind 降级。

### Non-goals

- 不改产品代码、测试、冻结夹具、任务包或真实台账。

## Work items

### A1. F1 独立复验：多根根-id 序 a,b 与 projectId 序 proj-aaa(b),proj-zzz(a)、PAGE=1 时，第 2 页不再报 cursor expired；游标绑定值与信封 snapshotId 同源；单根 snapshotId 仍 e07ac72b6dfc16cd。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A1.md`

### A2. F2 独立复验：+08:00 config 的 asOf/windowFrom/windowTo 被归一为规范 Z；envelope.asOf/window 规范；coverage.tasksObserved 与卡分母/诊断一致；单根与金本无回归。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A2.md`

### A3. F3 独立复验：cost.kind 为 Estimated/ESTIMATED/带空白/越枚举且带金额或凭据时均降级 unknown、amount=null、priceCredential=false 并出诊断；actual 保留；规范 estimated 只出 estimated_cost_not_aggregated；金本逐字节不变。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A3.md`

### A4. 修复真实先红后绿：父提交 0a4a6e7 上审计自建探针/定向测试失败，D1 941a99d 绿；定向 20/20、全量 npm run check 不低于 841 且 0 失败、docs:check 0。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A4.md`

### A5. 边界与质量：D1 仅 src/core/scorecard.ts、src/commands/scorecard.ts、tests/scorecard-entries.test.ts，D2 仅证据/回执/GEN；冻结夹具/契约/台账零改动；check-return 对 AUD setup 0 errors；未 push、未跑正式 gate；未验证项如实。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | F1 独立复验：多根根-id 序 a,b 与 projectId 序 proj-aaa(b),proj-zzz(a)、PAGE=1 时，第 2 页不再报 cursor expired；游标绑定值与信封 snapshotId 同源；单根 snapshotId 仍 e07ac72b6dfc16cd。 | docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A1.md |
| A2 | F2 独立复验：+08:00 config 的 asOf/windowFrom/windowTo 被归一为规范 Z；envelope.asOf/window 规范；coverage.tasksObserved 与卡分母/诊断一致；单根与金本无回归。 | docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A2.md |
| A3 | F3 独立复验：cost.kind 为 Estimated/ESTIMATED/带空白/越枚举且带金额或凭据时均降级 unknown、amount=null、priceCredential=false 并出诊断；actual 保留；规范 estimated 只出 estimated_cost_not_aggregated；金本逐字节不变。 | docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A3.md |
| A4 | 修复真实先红后绿：父提交 0a4a6e7 上审计自建探针/定向测试失败，D1 941a99d 绿；定向 20/20、全量 npm run check 不低于 841 且 0 失败、docs:check 0。 | docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A4.md |
| A5 | 边界与质量：D1 仅 src/core/scorecard.ts、src/commands/scorecard.ts、tests/scorecard-entries.test.ts，D2 仅证据/回执/GEN；冻结夹具/契约/台账零改动；check-return 对 AUD setup 0 errors；未 push、未跑正式 gate；未验证项如实。 | docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 auditor 三源检索。

No candidates injected.

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01B1-FIX-AUD.md`
- Note: 回执按 A1–A5 给独立证据与结论。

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

- [ ] 只读审计；不得修改 src/tests/plugin/skills/任务包/冻结夹具/真实台账。
- [ ] 审计模型必须与 builder 不同；首选 cc-qwen4-max-ro，替补 grok-47-ro。
- [ ] 禁止访问 8787/8812、云端、生产、真实供应商；不 push、不跑正式 gate。
- [ ] 问题只记「需要决定」的 needs/blocking/question/options/recommendation/consequence；最终裁决属 lead。

## Output schema

- Table columns: 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 30
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 三项 P2 修复的独立反例复验与质量门。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01B1-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
