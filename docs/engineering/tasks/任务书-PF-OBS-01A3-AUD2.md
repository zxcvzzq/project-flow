---
title: Task book · PF-OBS-01A3-AUD2
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 3d084ef
risk: L2
---

# Task book · PF-OBS-01A3-AUD2 PF 观测台 A3 总验收 · 时间语义、unknown 形状、证据递归与容量诊断

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a3-final-aud
- HEAD: 3d084ef
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-OBS-01A3-AUD2/**, docs/engineering/tasks/交付-PF-OBS-01A3-AUD2.md, docs/engineering/experience/**
- Forbidden paths: src/**, tests/**, plugin/**, docs/DESIGN.md, docs/engineering/evidence/PF-OBS-01A3/**, docs/engineering/evidence/PF-OBS-01A3-FIX/**, docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/**, docs/engineering/evidence/PF-OBS-01A3-F2/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/review/**, docs/engineering/plans/**, models.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/review/审查-PF-OBS-01A3-2026-12-04.md (F1–F7)
- docs/engineering/review/审查-PF-OBS-01A3-FIX-2026-12-04.md (残余)
- docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md (F1–F6 与需要决定)
- docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F2.md (全部)
- docs/engineering/tasks/交付-PF-OBS-01A3-F2.md (F1–F6)
- src/core/project-status.ts (latest 与 freshness)
- src/commands/project-status.ts (evidence 扫描与 cap)
- plugin/observatory-detail.mjs (document 视图 freshness)

## Goals and non-goals

### Goal

独立验收 A3 系列（FOLLOWUP + F2）：latest 只按可证日期、freshness unknown 形状与 observatory 适配器、evidence 递归一层、两个容量诊断、质量门与交付边界；不得以 builder 测试作为唯一证据。

### Non-goals

- 不改产品/测试/插件/设计；不跑正式 gate；不处理 A4 M4 宿主渲染；不扩展 evidence 递归或新增命令。

## Work items

### A1. latest 只按可证日期：自建夹具让哈希序与日期序严格相反，latest 必须选日期更新者；回执取 front matter last_verified，审查/计划取文件名 YYYY-MM-DD；并列出 latest-version-tie 且不绑定版本，缺失出 latest-version-undated；不得出现内容 sha 字典序回归。模块与 CLI 双入口都要验。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-AUD2/A1.md`

### A2. freshness 形状：无法判定必须 state=unknown/value=null 且 reason 保留；current/expired 必须 state=known + 实际三态字符串；plugin observatory detail 只在 state=known 透值、其余返回字符串 unknown（无 null）；D6 与历史合成 Fact 一致；known 值不得降级。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-AUD2/A2.md`

### A3. evidence 递归：evidence/<TASK>/*.md 进入 documents[] 类别 evidence；一层封顶、隐藏/符号链接跳过、共享 200 预算；在 132 文档基线重跑得到 144（+12），当前树 id 全唯一（411 左右，允许预算截断但必须有可见 scan-doc-cap），与顶层同名不冲突。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-AUD2/A3.md`

### A4. 容量诊断：自建 >600 探针与 >5000 行 git status 夹具，必须 scan.truncated/statusTruncated 为真并出聚合诊断（含被截数量），相关 freshness 保守 unknown；不得静默 current。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-AUD2/A4.md`

### A5. 质量门：在 F2 D2 快照（3d084ef）独立复跑 typecheck 0、全量 check 899/899/0、docs:check 0；FOLLOWUP D2（3b75dda）check-return base 1fced07 与 F2 D2 check-return base 6ac1ea0 均 errors=0；不得复用 builder 日志作为唯一证据。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-AUD2/A5.md`

### A6. 交付边界与簿记：FOLLOWUP D1 4fc4060/D2 3b75dda，F2 D1 fdb657e/D2 3d084ef；FOLLOWUP 回执已改 DONE_WITH_UNVERIFIED 并注明由 F2 闭合；任务包 head 2b30544 为 rebase 前悬挂哈希且实际 base=6ac1ea0；历史 A3/A3-FIX 证据与台账零改动；无 push、无正式 gate。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-AUD2/A6.md`

### A7. 回归与失败路径：非 ASCII 脏/未跟踪仍 unknown、rename 取目标、文件名含字面箭头不误判、未知 alias/坏时间具名；默认行为与 A3-FIX 前一致处必须有独立对照。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-AUD2/A7.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | latest 只按可证日期：自建夹具让哈希序与日期序严格相反，latest 必须选日期更新者；回执取 front matter last_verified，审查/计划取文件名 YYYY-MM-DD；并列出 latest-version-tie 且不绑定版本，缺失出 latest-version-undated；不得出现内容 sha 字典序回归。模块与 CLI 双入口都要验。 | docs/engineering/evidence/PF-OBS-01A3-AUD2/A1.md |
| A2 | freshness 形状：无法判定必须 state=unknown/value=null 且 reason 保留；current/expired 必须 state=known + 实际三态字符串；plugin observatory detail 只在 state=known 透值、其余返回字符串 unknown（无 null）；D6 与历史合成 Fact 一致；known 值不得降级。 | docs/engineering/evidence/PF-OBS-01A3-AUD2/A2.md |
| A3 | evidence 递归：evidence/<TASK>/*.md 进入 documents[] 类别 evidence；一层封顶、隐藏/符号链接跳过、共享 200 预算；在 132 文档基线重跑得到 144（+12），当前树 id 全唯一（411 左右，允许预算截断但必须有可见 scan-doc-cap），与顶层同名不冲突。 | docs/engineering/evidence/PF-OBS-01A3-AUD2/A3.md |
| A4 | 容量诊断：自建 >600 探针与 >5000 行 git status 夹具，必须 scan.truncated/statusTruncated 为真并出聚合诊断（含被截数量），相关 freshness 保守 unknown；不得静默 current。 | docs/engineering/evidence/PF-OBS-01A3-AUD2/A4.md |
| A5 | 质量门：在 F2 D2 快照（3d084ef）独立复跑 typecheck 0、全量 check 899/899/0、docs:check 0；FOLLOWUP D2（3b75dda）check-return base 1fced07 与 F2 D2 check-return base 6ac1ea0 均 errors=0；不得复用 builder 日志作为唯一证据。 | docs/engineering/evidence/PF-OBS-01A3-AUD2/A5.md |
| A6 | 交付边界与簿记：FOLLOWUP D1 4fc4060/D2 3b75dda，F2 D1 fdb657e/D2 3d084ef；FOLLOWUP 回执已改 DONE_WITH_UNVERIFIED 并注明由 F2 闭合；任务包 head 2b30544 为 rebase 前悬挂哈希且实际 base=6ac1ea0；历史 A3/A3-FIX 证据与台账零改动；无 push、无正式 gate。 | docs/engineering/evidence/PF-OBS-01A3-AUD2/A6.md |
| A7 | 回归与失败路径：非 ASCII 脏/未跟踪仍 unknown、rename 取目标、文件名含字面箭头不误判、未知 alias/坏时间具名；默认行为与 A3-FIX 前一致处必须有独立对照。 | docs/engineering/evidence/PF-OBS-01A3-AUD2/A7.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

A3 系列总验收；重点检查时间语义与 unknown 形状的消费者一致性。

### L-002 (hit: project；unknown 与共享纯函数)

- Rule: 判据收敛到接受 unknown 的共享纯函数
- Why: freshness 单点判定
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

- [ ] 只读：仅写 evidence/回执/GEN；不得修改 src/tests/plugin/docs。
- [ ] 必须自建夹具或独立重开输入；builder 测试只能作为 M5 复跑项。
- [ ] 不碰 8787/8812、云端、生产、真实凭据、真实台账。
- [ ] 不 push、不跑正式 gate、不改历史证据。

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

- Effective minutes: 55
- Extension minutes: 20
- Source: package
- Confidence: medium
- Basis: 四个语义面 + 双形态 + 交付链与全量门禁，需要自建夹具。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A3-AUD2.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
