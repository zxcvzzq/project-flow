---
title: Task book · PF-ROUTING-02C-JOIN-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 411b321e8ef98cbb171fce8c476c42fe76d44572
risk: L2
---

# Task book · PF-ROUTING-02C-JOIN-FIX-AUD PF 路由 02C-JOIN-FIX 独立复核 · attempt 存在性与跨别名冲突消解

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02c-join-fix-aud
- HEAD: 411b321e8ef98cbb171fce8c476c42fe76d44572
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/**, docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX-AUD.md, docs/engineering/experience/**
- Forbidden paths: src/**, tests/**, docs/DESIGN.md, docs/engineering/evidence/PF-ROUTING-02C-JOIN/**, docs/engineering/evidence/PF-ROUTING-02C-JOIN-AUD/**, docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/review/**, docs/engineering/plans/**, models.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-AUD.md (F-JOIN-AUD-01/02 与 CE-3/CE-8)
- docs/engineering/evidence/PF-ROUTING-02C-JOIN-AUD/M1.md (悬空 attempt)
- docs/engineering/evidence/PF-ROUTING-02C-JOIN-AUD/M6.md (跨别名)
- src/commands/model-feedback.ts (recordModelAttribution)
- src/core/routing-attribution.ts (resolveSampleVerdicts 与分组)
- src/core/routing-policy-v1.ts (样本合并键（只读）)

## Goals and non-goals

### Goal

独立复核 02C-JOIN-FIX 是否闭合审计 F-JOIN-AUD-01/02，确认 attempt 存在性、映射层 orphan、跨别名同三元组最新胜与 P3 口径；不得复用 builder 证据作为唯一证据。

### Non-goals

- 不改实现；不重跑真实供应商/DSH；不启用 v1；不处理 02D 或审计池权重。

## Work items

### A1. 写侧存在性：用自建临时根+假执行器复现 CE-3，attempt=99 必须 exit 2、消息含 unknown_attempt、零写入、无栈；合法 attempt 正常写入；--preview 同规则；不得回退最新 attempt。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A1.md`

### A2. 映射层显式缺失：预置 attempt=99 历史脏行，explain 必须出 orphan_feedback_attempt 具名诊断、samples/score 不计该行、不占最新胜；无 attempt 的 legacy 行仍回退最新 attempt 且计分。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A2.md`

### A3. 跨别名冲突消解：自建 CE-8（dup1 accepted t−2h / dup2 changesRequested t−1h）必须得 Q=−4 的 [1,-4,0,-3,-3]，diagnostics 无 conflict、不得求和为 0；同 alias 并列/不可证仍 conflict/unknown；不同三元组不得合并。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A3.md`

### A4. P3 口径：非 lead confirmed 具名 non_lead_confirmed_excluded 且不计分；revoke 不复活、混合 supersedes 让渡冻结 replay 的现状与注释/夹具一致；weighted shadow 基分继承旧序属预期并披露，不得改写 run.ts。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A4.md`

### A5. 质量门：定向红 7 fail → 绿 13/13；typecheck 0；npm run check 917/917/0；docs:check 0；金本 29/39 零失配；--policy=off 与未传 policy 零漂移；check-return base 08fbaaa errors=0。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A5.md`

### A6. 交付边界：D1 598d559 仅两实现+一测试；D2 411b321 仅证据/回执/GEN；冻结评分器、run.ts、cli.ts、model-routing.ts 零 diff；不改历史台账；不 push、不跑正式 gate。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | 写侧存在性：用自建临时根+假执行器复现 CE-3，attempt=99 必须 exit 2、消息含 unknown_attempt、零写入、无栈；合法 attempt 正常写入；--preview 同规则；不得回退最新 attempt。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A1.md |
| A2 | 映射层显式缺失：预置 attempt=99 历史脏行，explain 必须出 orphan_feedback_attempt 具名诊断、samples/score 不计该行、不占最新胜；无 attempt 的 legacy 行仍回退最新 attempt 且计分。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A2.md |
| A3 | 跨别名冲突消解：自建 CE-8（dup1 accepted t−2h / dup2 changesRequested t−1h）必须得 Q=−4 的 [1,-4,0,-3,-3]，diagnostics 无 conflict、不得求和为 0；同 alias 并列/不可证仍 conflict/unknown；不同三元组不得合并。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A3.md |
| A4 | P3 口径：非 lead confirmed 具名 non_lead_confirmed_excluded 且不计分；revoke 不复活、混合 supersedes 让渡冻结 replay 的现状与注释/夹具一致；weighted shadow 基分继承旧序属预期并披露，不得改写 run.ts。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A4.md |
| A5 | 质量门：定向红 7 fail → 绿 13/13；typecheck 0；npm run check 917/917/0；docs:check 0；金本 29/39 零失配；--policy=off 与未传 policy 零漂移；check-return base 08fbaaa errors=0。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A5.md |
| A6 | 交付边界：D1 598d559 仅两实现+一测试；D2 411b321 仅证据/回执/GEN；冻结评分器、run.ts、cli.ts、model-routing.ts 零 diff；不改历史台账；不 push、不跑正式 gate。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

02C-JOIN 两处 P2 的窄修复核；重点看跨别名是否真正共享消解结果。

### L-002 (hit: project；unknown 与共享纯函数)

- Rule: 判据收敛到接受 unknown 的共享纯函数
- Why: 边界层单点消解
- Evidence: docs/engineering/ledger/经验台账.md#L-002

## Document impact

not declared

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

- [ ] 只读：仅写 evidence/回执/GEN；不得修改 src/tests/docs。
- [ ] 必须自建临时根与夹具；builder 测试只作复跑项。
- [ ] 不碰 8787/8812、云端、生产、真实凭据、真实台账。
- [ ] 不 push、不跑正式 gate。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 逐条判据, 先红后绿, 未验证, 发现分级, 建议
- Word limit: 1500

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 40
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 两个 P2 边界 + 三元组消解 + 全量门禁，需要自建临时根与假执行器。
- Primary: cc-qwen4-max-ro
- Fallback identities: grok-47-ro
- Agent / model / effort: claude-ro / qwen4-max / high
- Calls / tokens: unknown / unknown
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
