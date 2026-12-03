---
title: Task book · PF-ROUTING-02C0-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: b796ac4
risk: L2
---

# Task book · PF-ROUTING-02C0-AUD PF 模型评分公式与归因夹具 · 独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02c0-aud
- HEAD: b796ac4
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-ROUTING-02C0-AUD.md, docs/engineering/evidence/PF-ROUTING-02C0-AUD/**, docs/engineering/experience/**
- Forbidden paths: src/**, tests/**, sql/**, apps/**, packages/**, services/**, scripts/**, plugin/**, dsh-plugin/**, skills/**, config/**, models*.json, .flow.json, gate.json, **/.env*, **/.local/**, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/plans/PF-ROUTING-02C0/**
- Risk: L2

### Required reading

- docs/engineering/plans/PF-ROUTING-02C0/policy.md
- docs/engineering/plans/PF-ROUTING-02C0/cases.json
- docs/engineering/plans/PF-ROUTING-02.md (六、02C 评分公式与上限)
- docs/engineering/review/审查-PF-ROUTING-02A-2026-12-03.md

## Goals and non-goals

### Goal

独立复核 PF-ROUTING-02C0 的评分公式、归因规则和 29 个查询/39 行候选夹具。先从 cases.json 独立重算，再读 expected.json；检查公式、权重、窗口、身份隔离、去重截断、撤销更正、中性/冲销、check-return 与 D1/D2 边界，给出可复核结论。

### Non-goals

- 不实现评分器、抽样器、反馈接口或任何产品代码；不修改夹具、policy、expected 或证据以使其通过。
- 不接真实事件、不读真实供应商/凭据、不访问网络、不运行正式 gate、不 push。

## Work items

### A1. 公式与锚点独立复核：按时且 ok=true +1、验收 +4、预注册且实测节省≥20% 的 Q 最多 +2，合计 +7；延期后验收 −2+4=+2；进程 0 但回执/提交无效 D=−5；缺用量或缺预注册仅得验收 +4（总 +5），Q 不得记 +5；unknown legacy 为 0；单任务 D 截至 ±8、五任务 H 截至 ±40 两端例；去重、上下截断顺序与至少一个反例均成立。

- Evidence: `AUD-A1.md`

### A2. 权重与概率独立复核：差 4 对应 2:1；0.85 加权项与 0.15 均匀项；43/120+77/120=1；高分 64.17%；未舍入值保留；固定 profile 保序。

- Evidence: `AUD-A2.md`

### A3. 窗口与身份独立复核：UTC asOf、30 天左右端点包含、毫秒前后反例、最近 5 个不同任务、排除本单、第 6 项淘汰理由；别名同三元组合并，不同 effort/role/profile/项目隔离。

- Evidence: `AUD-A3.md`

### A4. 归因独立复核：quota/auth 中立、外因冲销、误报、判据内漏检、后加需求、重复 rootCause、pending、supersedes 撤销/更正、更正前后分数与概率、按原任务日期选窗、自评不生效。

- Evidence: `AUD-A4.md`

### A5. 独立复算与可重复：先从 cases.json 手算/脚本复算 29 查询、39 行候选，再读 expected 对照；两次重算逐字节一致；JSON 全部可解析；replay.py 与 replay.txt 一致；列输入/输出 SHA。

- Evidence: `AUD-A5.md`

### A6. 交付边界与质量门：D1 仅 policy/cases/expected，D2 仅证据与回执，11 个产物全在 allowed；无 src/tests/代码改动、无 push、无正式 gate；check-return 以 6dadb17 为 base exit 0 errors=0；未验证项与裁决建议明确。

- Evidence: `AUD-A6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | 公式与锚点独立复核：按时且 ok=true +1、验收 +4、预注册且实测节省≥20% 的 Q 最多 +2，合计 +7；延期后验收 −2+4=+2；进程 0 但回执/提交无效 D=−5；缺用量或缺预注册仅得验收 +4（总 +5），Q 不得记 +5；unknown legacy 为 0；单任务 D 截至 ±8、五任务 H 截至 ±40 两端例；去重、上下截断顺序与至少一个反例均成立。 | AUD-A1.md |
| A2 | 权重与概率独立复核：差 4 对应 2:1；0.85 加权项与 0.15 均匀项；43/120+77/120=1；高分 64.17%；未舍入值保留；固定 profile 保序。 | AUD-A2.md |
| A3 | 窗口与身份独立复核：UTC asOf、30 天左右端点包含、毫秒前后反例、最近 5 个不同任务、排除本单、第 6 项淘汰理由；别名同三元组合并，不同 effort/role/profile/项目隔离。 | AUD-A3.md |
| A4 | 归因独立复核：quota/auth 中立、外因冲销、误报、判据内漏检、后加需求、重复 rootCause、pending、supersedes 撤销/更正、更正前后分数与概率、按原任务日期选窗、自评不生效。 | AUD-A4.md |
| A5 | 独立复算与可重复：先从 cases.json 手算/脚本复算 29 查询、39 行候选，再读 expected 对照；两次重算逐字节一致；JSON 全部可解析；replay.py 与 replay.txt 一致；列输入/输出 SHA。 | AUD-A5.md |
| A6 | 交付边界与质量门：D1 仅 policy/cases/expected，D2 仅证据与回执，11 个产物全在 allowed；无 src/tests/代码改动、无 push、无正式 gate；check-return 以 6dadb17 为 base exit 0 errors=0；未验证项与裁决建议明确。 | AUD-A6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

复用独立复核经验；记录采纳或拒绝的理由及新增发现。

### LESSON-GEN-003 (hit: 独立复核实际结果)

- Rule: 从原始输入独立复算并保留实际结果。
- Why: 先算后读 expected。
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-ROUTING-02C0-AUD.md`
- Note: 只写审计回执与证据。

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

- [ ] 先独立重算并落盘，再读 expected.json；不得把 expected 当输入，不得以回执/证据自证。
- [ ] 只读审计，不修改产品、夹具、policy、expected、证据或回执来修复缺陷；发现缺陷写入审计回执与证据。
- [ ] 所有计算保留原始输入、命令、SHA、实际输出与退出码；手算与脚本结果分别落盘。
- [ ] D1/D2 与检查以交付树 b796ac4 为对象；审计自己的提交只含回执/证据；stage and commit，不 push，不跑正式 gate。
- [ ] 本包 requireCommit=true；必须 stage/commit；通用 builder/auditor playbook 的 no-commit 句不适用于本包，以本包红线和 delivery 为准。

## Output schema

- Table columns: 判据 | 输入与版本 | 期望 | 实际 | 证据
- Fixed sections: 一句话结果, 审计范围, 逐条判据, 独立复算, 反例与负向, 未验证, 需要决定, 裁决建议, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02C0-AUD.md
- Hand off to the reviewer; this package requires commit: stage and commit the receipt/evidence, do not push
- Report back: changed files, commands and exit codes, unverified items, deviations
