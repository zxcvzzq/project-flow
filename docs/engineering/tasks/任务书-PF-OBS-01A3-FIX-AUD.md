---
title: Task book · PF-OBS-01A3-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 8153702a0cd5552d5bb6573f0891dc745cb3a78f
risk: L2
---

# Task book · PF-OBS-01A3-FIX-AUD PF 观测台 A3-FIX · 非 ASCII 脏文件解析独立复验

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a3-fix-aud
- HEAD: 8153702a0cd5552d5bb6573f0891dc745cb3a78f
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/**, docs/engineering/tasks/交付-PF-OBS-01A3-FIX-AUD.md, docs/engineering/experience/GEN-PF-OBS-01A3-FIX-AUD.md
- Forbidden paths: src/**, tests/**, docs/DESIGN.md, README.md, plugin/**, skills/**, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/tasks/PF-OBS-01A3-FIX.task.json, docs/engineering/tasks/PF-OBS-01A3-FIX-AUD.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-OBS-01A3-FIX.task.json (F1–F5 判据与允许路径)
- docs/engineering/tasks/交付-PF-OBS-01A3-FIX.md (全部自述、命令与未验证项)
- docs/engineering/review/审查-PF-OBS-01A3-2026-12-04.md (F1–F7 与窄修范围)
- docs/engineering/plans/56-PF下一阶段并行施工计划.md (A3-FIX 与 A4 依赖)
- docs/engineering/plans/PF-OBS-01.md (文档有效性与 freshness)
- src/commands/project-status.ts (probeWorktreeDocFacts 的 -z/quotepath 解析)
- tests/project-status.test.ts (FIX F1/F2 回归测试)

## Goals and non-goals

### Goal

独立复验 PF-OBS-01A3-FIX：只认 F1 收口（git status 非 ASCII 脏/未跟踪/rename），自建夹具重放旧缺陷与新修复；核对红→绿、质量门、交付边界与回执；F2/F3/F5/F6/F7 维持上一轮残余判断，不扩大修复范围。

### Non-goals

- 不修改产品/测试/文档；不实现 A4 或其它残余；不跑正式 gate；不 push；不访问真实凭据或云端。

## Work items

### A1. 独立重放 F1：在不改 core.quotepath 的临时仓库中，构造非 ASCII 回执的 tracked-dirty 与未跟踪计划；修复版必须判 freshness=unknown 且原因含 uncommitted；干净提交的非 ASCII 回执保持 current；ASCII 对照不回退。

- Evidence: `A1.md + raw/`

### A2. 独立重放 F2：staged rename 的 -z 记录取目标路径，源路径不再投影；文件名含字面 ' -> ' 的未跟踪文档保留完整路径，不产生箭头后缀幻影；用 git 原始 NUL 输出证明字段顺序。

- Evidence: `A2.md + raw/`

### A3. 红→绿独立复核：在 637d7f1 的旧解析上重放同一非 ASCII 脏夹具得到 current 误判（红），在 D2 8153702 上得到 unknown（绿）；核对定向测试与全量 check 的实际 pass/fail/skip 数、typecheck 0、docs:check 0，不以 builder 日志代替运行。

- Evidence: `A3.md + raw/`

### A4. 交付边界与 check-return：D1 3d33f0e 仅含 allowed 的 src/commands/project-status.ts 与 tests/project-status.test.ts；D2 8153702 仅含 evidence/回执/GEN；agent-runs/quota 未被提交；以 f59aa1b 为 base 的 check-return exit 0/errors=0；无 push、未跑正式 gate。

- Evidence: `A4.md + raw/`

### A5. 回执真实性与残余：核对回执的 706 绿、红/绿命令、quotepath 演示与变更清单；确认 F2/F3/F5/F6/F7 仍为上一轮未修项；按 P0–P3 分级并给 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议，不替 lead 裁决。

- Evidence: `A5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | 独立重放 F1：在不改 core.quotepath 的临时仓库中，构造非 ASCII 回执的 tracked-dirty 与未跟踪计划；修复版必须判 freshness=unknown 且原因含 uncommitted；干净提交的非 ASCII 回执保持 current；ASCII 对照不回退。 | A1.md + raw/ |
| A2 | 独立重放 F2：staged rename 的 -z 记录取目标路径，源路径不再投影；文件名含字面 ' -> ' 的未跟踪文档保留完整路径，不产生箭头后缀幻影；用 git 原始 NUL 输出证明字段顺序。 | A2.md + raw/ |
| A3 | 红→绿独立复核：在 637d7f1 的旧解析上重放同一非 ASCII 脏夹具得到 current 误判（红），在 D2 8153702 上得到 unknown（绿）；核对定向测试与全量 check 的实际 pass/fail/skip 数、typecheck 0、docs:check 0，不以 builder 日志代替运行。 | A3.md + raw/ |
| A4 | 交付边界与 check-return：D1 3d33f0e 仅含 allowed 的 src/commands/project-status.ts 与 tests/project-status.test.ts；D2 8153702 仅含 evidence/回执/GEN；agent-runs/quota 未被提交；以 f59aa1b 为 base 的 check-return exit 0/errors=0；无 push、未跑正式 gate。 | A4.md + raw/ |
| A5 | 回执真实性与残余：核对回执的 706 绿、红/绿命令、quotepath 演示与变更清单；确认 F2/F3/F5/F6/F7 仍为上一轮未修项；按 P0–P3 分级并给 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议，不替 lead 裁决。 | A5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001/L-002；重点独立重放 quotepath 与 rename。

### L-001 (hit: project；跨入口一致性)

- Rule: 同一输入跑多入口一致性测试
- Why: CLI 与 JSON 同源
- Evidence: docs/engineering/ledger/经验台账.md#L-001

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01A3-FIX-AUD.md`
- Note: 审计回执记录 F1 收口、残余与未验证项；不改产品文档。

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

- [ ] 只读：写入仅限审计证据目录、回执、GEN；不得改 src/tests/任务包。
- [ ] 夹具与临时仓库放 /tmp，结束清理；不碰用户工作区与 dev 栈。
- [ ] 每条结论必须有命令、退出码与原始输出；不得只引 builder 回执。
- [ ] 发现缺陷只记录不修复；不替 lead 裁决。
- [ ] commit 只含审计证据/回执/GEN，不 push。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 逐条判据, 独立反例, 未验证, 发现分级, 建议
- Word limit: 1400

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 25
- Extension minutes: 10
- Source: package
- Confidence: medium
- Basis: 只复验 F1 解析收口，含旧/新对照、定向与全量门、交付链。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A3-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
