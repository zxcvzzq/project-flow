---
title: Task book · PF-ROUTING-02B3-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 0773a38
risk: L2
---

# Task book · PF-ROUTING-02B3-AUD PF-ROUTING-02B3 独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02b3-aud
- HEAD: 0773a38
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-ROUTING-02B3-AUD.md, docs/engineering/evidence/PF-ROUTING-02B3-AUD/**, docs/engineering/experience/GEN-PF-ROUTING-02B3-AUD.md
- Forbidden paths: src/**, tests/**, plugin/**, skills/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, models.json, models.example.json, .flow.json, .env*, gate.json
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-ROUTING-02B3.md
- docs/engineering/evidence/PF-ROUTING-02B3/M1.md
- docs/engineering/evidence/PF-ROUTING-02B3/M2.md
- docs/engineering/evidence/PF-ROUTING-02B3/M3.md
- docs/engineering/evidence/PF-ROUTING-02B3/M4.md
- docs/engineering/evidence/PF-ROUTING-02B3/M5.md
- docs/engineering/evidence/PF-ROUTING-02B3/M6.md
- docs/engineering/plans/PF-ROUTING-02B0/contract.md
- docs/engineering/plans/56-PF下一阶段并行施工计划.md

## Goals and non-goals

### Goal

独立复核 02B3 受管 CLI、假执行器、M3 BLOCKED 真实性与 B1/B2 残余闭合。

### Non-goals

- 不改产品代码、任务包、冻结契约或真实台账。

## Work items

### A1. M1 独立复验：受理先持久后返回、前台兼容、恢复不依赖原 CLI、status 与事件重放一致；含 dry-run 零写入。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A1.md`

### A2. M2 独立复验：假执行器成功/缺回执/无效回执三结局；12 场景逐字段匹配金本；旧 attempt 无写权、迟到产物隔离。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A2.md`

### A3. M3 BLOCKED 真实性：未点名接收端时零投递、零伪造、outbox pending、activePolls=0；本地 wire peer 明确标注非真实 DSH；不得以假接收端冒充。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A3.md`

### A4. M4 独立复验：退出/截止竞态、SIGKILL 恢复、stop-drain 拒新受理/resume、exactly-once 可观测副作用。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A4.md`

### A5. M5 质量门：定向 22/22、npm run check 不低于 843 且 0 失败、docs:check 0；D1/D2 边界、契约 blob、check-return 对启动 setup 0 errors。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A5.md`

### A6. M6 逐项复核 B1/B2 残余：checkReturn 真路径、纯观察不推进版本、tieSwap、fsync 接线、rowEventId 语义；断电实证等 BLOCKED 项必须如实保留。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A6.md`

### A7. 只读与边界：产品/测试/冻结文件零改动；未访问 8787/8812、云端、真实供应商；无 push/正式 gate；未验证项如实。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A7.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | M1 独立复验：受理先持久后返回、前台兼容、恢复不依赖原 CLI、status 与事件重放一致；含 dry-run 零写入。 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A1.md |
| A2 | M2 独立复验：假执行器成功/缺回执/无效回执三结局；12 场景逐字段匹配金本；旧 attempt 无写权、迟到产物隔离。 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A2.md |
| A3 | M3 BLOCKED 真实性：未点名接收端时零投递、零伪造、outbox pending、activePolls=0；本地 wire peer 明确标注非真实 DSH；不得以假接收端冒充。 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A3.md |
| A4 | M4 独立复验：退出/截止竞态、SIGKILL 恢复、stop-drain 拒新受理/resume、exactly-once 可观测副作用。 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A4.md |
| A5 | M5 质量门：定向 22/22、npm run check 不低于 843 且 0 失败、docs:check 0；D1/D2 边界、契约 blob、check-return 对启动 setup 0 errors。 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A5.md |
| A6 | M6 逐项复核 B1/B2 残余：checkReturn 真路径、纯观察不推进版本、tieSwap、fsync 接线、rowEventId 语义；断电实证等 BLOCKED 项必须如实保留。 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A6.md |
| A7 | 只读与边界：产品/测试/冻结文件零改动；未访问 8787/8812、云端、真实供应商；无 push/正式 gate；未验证项如实。 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A7.md |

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

- Needs update: `docs/engineering/tasks/交付-PF-ROUTING-02B3-AUD.md`
- Note: 回执按 A1–A7 给独立证据与结论。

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

- [ ] 只读审计；不得修改 src/tests/plugin/skills/任务包/冻结契约/真实台账。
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

- Effective minutes: 50
- Extension minutes: 20
- Source: package
- Confidence: medium
- Basis: 02B3 M1–M6 独立复验 + 边界/质量门。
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02B3-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
