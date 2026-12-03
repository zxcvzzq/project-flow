---
title: Task book · PF-ROUTING-02B0-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: c7e1504
risk: L2
---

# Task book · PF-ROUTING-02B0-FIX-AUD PF 受管 job 契约 02B0 修复 · 独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02b0-fix-aud
- HEAD: c7e1504
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/**, docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX-AUD.md, docs/engineering/experience/GEN-PF-ROUTING-02B0-FIX-AUD.md
- Forbidden paths: src/**, tests/**, docs/engineering/plans/**, docs/engineering/evidence/PF-ROUTING-02B0/**, docs/engineering/evidence/PF-ROUTING-02B0-FIX/**, docs/engineering/tasks/PF-ROUTING-02B0-FIX.task.json, docs/engineering/tasks/PF-ROUTING-02B0-FIX-AUD.task.json, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-ROUTING-02B0-FIX.task.json (F1–F8 与允许路径)
- docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX.md (全部自述与未验证项)
- docs/engineering/plans/PF-ROUTING-02B0/contract.md (§1–§6 状态机、事件、计数、CAS)
- docs/engineering/plans/PF-ROUTING-02B0/events.json (S0–S11 事件序列)
- docs/engineering/plans/PF-ROUTING-02B0/expected.json (12 场景投影)
- docs/engineering/evidence/PF-ROUTING-02B0/M1.md (转移表与冻结语义)
- docs/engineering/evidence/PF-ROUTING-02B0-FIX/F1.md (F1–F8 修复证据)
- docs/engineering/evidence/PF-ROUTING-02B0-FIX/replay.mjs (复算脚本（仅作对照，不采信）)

## Goals and non-goals

### Goal

独立复核 PF-ROUTING-02B0-FIX 是否按 02B0 审计 F1–F7 收敛，且未改变 12 场景终态与计数基线。自行解析 events.json/expected.json 并重算，不采信 builder 的 replay 结论。

### Non-goals

- 不实现 supervisor/评分器；不修改契约/夹具/证据；不跑正式 gate；不 push；不访问网络或真实凭据。

## Work items

### A1. F1 冻结：独立解析 S5，确认 confirmed reap 之后、needs_assignment 之前出现 worktree_frozen，且冻结为强制副作用；字段与事件 ID/因果顺序符合契约。

- Evidence: `A1.md + raw/`

### A2. F2 六类闭合：所有场景 failure 仅取 02A 冻结六类或 null；S5/S7 的停车原因保留在 needs_assignment.reason/notification.kind，不出现 timeout_handoff_candidates_exhausted 或 takeover_unsafe 等越界值。

- Evidence: `A2.md + raw/`

### A3. F3 时间锚定：软截止公式 start+30 与夹具 T0+30 的 2min 差异在契约/夹具注记中明示，不把夹具时间当成真实实现默认；硬截止与延期计算可手算复核。

- Evidence: `A3.md + raw/`

### A4. F4 S8 冻结字段：worktree_frozen 携带 stagedDiffHash/unstagedDiffHash/testsRun/verifiedCriteria/unverifiedCriteria/remaining 六字段且值可解释；缺字段反例应被拒绝。

- Evidence: `A4.md + raw/`

### A5. F5 顺序：S8 自然退出确认先于 revoke，revoke 先于 freeze/handoff；I9 成立；构造违序反例验证会被拒绝。

- Evidence: `A5.md + raw/`

### A6. F6 预算：S3 的 30+15(a1)+15(a2 剩余) 归属正确、上限 60 与最终计数一致；预算公式注记不再错标。

- Evidence: `A6.md + raw/`

### A7. F7 计数/CAS：S0 首单 outerDispatches=1、launches=0；S10 ACK=2 含 1 次 no-op；CAS 适用边界在契约中明确；12 场景计数与基线逐项一致。

- Evidence: `A7.md + raw/`

### A8. 交付链与质量门：JSON 全部可解析；独立重算 12 场景与 expected 一致；D1/D2 只含 allowed；check-return 以 3db429a 为 base exit 0/errors=0；npm run check 0 failed 且 ≥691；无产品改动、无 push、未跑正式 gate。

- Evidence: `A8.md + raw/`

### A9. 回执真实性：核对 F1–F8 自述与临时 Git 元数据封存说明；区分已实测与未验证（真实 supervisor/时钟/进程组/DSH 通知/台账 CAS）；按 P0–P3 列发现并给 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议。

- Evidence: `A9.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | F1 冻结：独立解析 S5，确认 confirmed reap 之后、needs_assignment 之前出现 worktree_frozen，且冻结为强制副作用；字段与事件 ID/因果顺序符合契约。 | A1.md + raw/ |
| A2 | F2 六类闭合：所有场景 failure 仅取 02A 冻结六类或 null；S5/S7 的停车原因保留在 needs_assignment.reason/notification.kind，不出现 timeout_handoff_candidates_exhausted 或 takeover_unsafe 等越界值。 | A2.md + raw/ |
| A3 | F3 时间锚定：软截止公式 start+30 与夹具 T0+30 的 2min 差异在契约/夹具注记中明示，不把夹具时间当成真实实现默认；硬截止与延期计算可手算复核。 | A3.md + raw/ |
| A4 | F4 S8 冻结字段：worktree_frozen 携带 stagedDiffHash/unstagedDiffHash/testsRun/verifiedCriteria/unverifiedCriteria/remaining 六字段且值可解释；缺字段反例应被拒绝。 | A4.md + raw/ |
| A5 | F5 顺序：S8 自然退出确认先于 revoke，revoke 先于 freeze/handoff；I9 成立；构造违序反例验证会被拒绝。 | A5.md + raw/ |
| A6 | F6 预算：S3 的 30+15(a1)+15(a2 剩余) 归属正确、上限 60 与最终计数一致；预算公式注记不再错标。 | A6.md + raw/ |
| A7 | F7 计数/CAS：S0 首单 outerDispatches=1、launches=0；S10 ACK=2 含 1 次 no-op；CAS 适用边界在契约中明确；12 场景计数与基线逐项一致。 | A7.md + raw/ |
| A8 | 交付链与质量门：JSON 全部可解析；独立重算 12 场景与 expected 一致；D1/D2 只含 allowed；check-return 以 3db429a 为 base exit 0/errors=0；npm run check 0 failed 且 ≥691；无产品改动、无 push、未跑正式 gate。 | A8.md + raw/ |
| A9 | 回执真实性：核对 F1–F8 自述与临时 Git 元数据封存说明；区分已实测与未验证（真实 supervisor/时钟/进程组/DSH 通知/台账 CAS）；按 P0–P3 列发现并给 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议。 | A9.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001/L-002；重点独立重算而不是复跑 builder 脚本。

### L-001 (hit: project；独立复算)

- Rule: 先独立复算再对照期望
- Why: builder replay 可能把同一错误固化
- Evidence: docs/engineering/ledger/经验台账.md#L-001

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

- [ ] 只读：写入仅限审计证据目录、回执、GEN；不得改契约/夹具/证据/任务包。
- [ ] 独立复算：先自建解析/手算，再对照 builder replay 与 expected；不得只运行 builder 脚本。
- [ ] 每条结论必须有命令、退出码、原始输出；发现缺陷只记录，不修复。
- [ ] 临时文件放 /tmp，结束清理；不碰 dev 栈。
- [ ] commit 只含审计证据/回执/GEN，不 push。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 逐条判据, 独立反例, 未验证, 发现分级, 建议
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
- Basis: 12 场景独立重算、F1–F7 定点反例、JSON/质量门与交付链核对。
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
