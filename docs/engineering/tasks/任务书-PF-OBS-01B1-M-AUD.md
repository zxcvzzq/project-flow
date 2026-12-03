---
title: Task book · PF-OBS-01B1-M-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 723feb2
risk: L2
---

# Task book · PF-OBS-01B1-M-AUD 模型分角色投影 · 独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-b1-model-aud
- HEAD: 723feb2
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-OBS-01B1-M-AUD.md, docs/engineering/evidence/PF-OBS-01B1-M-AUD/**, docs/engineering/experience/GEN-PF-OBS-01B1-M-AUD.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**, dsh-plugin/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, src/**, tests/**, plugin/**, skills/**
- Risk: L2

### Required reading

- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/plans/PF-OBS-02S-scorecard-v1.md
- tests/fixtures/scorecard/events.json
- tests/fixtures/scorecard/expected.json
- docs/engineering/review/审查-PF-OBS-02S-FIX-2026-12-04.md
- docs/engineering/tasks/PF-OBS-01B1-M.task.json
- docs/engineering/tasks/交付-PF-OBS-01B1-M.md

## Goals and non-goals

### Goal

独立复验 PF-OBS-01B1-M 的冻结 D1/D2，重做 M1–M5 并给出分级发现及裁决建议。从冻结事实集生成 modelCards，公开纯模块供 CLI/MCP 汇合包复用。

### Non-goals

- 不写 leadBatches、聚合外壳、路由分数或真实台账。

## Work items

### M1. 独立取证并验证：先用冻结输入对照 FIX 后 expected 的 modelCards 全部字段，覆盖四角色；MC-B1 的交付率 9/10 可逐项追到分母。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M1.md`

### M2. 独立取证并验证：按 agent/requestedModel/effort/role 分卡；跨树同一 attempt 去重，身份相同别名不增样本。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M2.md`

### M3. 独立取证并验证：覆盖交付、一次通过、返工、发现级别、超时/配额、成本/token、越界；逐指标输出 N、unknownSampleRefs 与排除原因。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M3.md`

### M4. 独立取证并验证：固定 asOf 窗口、卡键排序、部分计价和小样本不排名；独立删除证据后需显示未知及原因。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M4.md`

### M5. 在 builder D2 快照上以对应 setup SHA 独立复跑 check-return、定向与 npm run check，对照 D1/D2 实际清单和冻结合约 blob；用另造反例留原始输出、未验证项、P0–P3 及建议裁决。审计自身封包另用 AUD setup 校验。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | 独立取证并验证：先用冻结输入对照 FIX 后 expected 的 modelCards 全部字段，覆盖四角色；MC-B1 的交付率 9/10 可逐项追到分母。 | docs/engineering/evidence/PF-OBS-01B1-M-AUD/M1.md |
| M2 | 独立取证并验证：按 agent/requestedModel/effort/role 分卡；跨树同一 attempt 去重，身份相同别名不增样本。 | docs/engineering/evidence/PF-OBS-01B1-M-AUD/M2.md |
| M3 | 独立取证并验证：覆盖交付、一次通过、返工、发现级别、超时/配额、成本/token、越界；逐指标输出 N、unknownSampleRefs 与排除原因。 | docs/engineering/evidence/PF-OBS-01B1-M-AUD/M3.md |
| M4 | 独立取证并验证：固定 asOf 窗口、卡键排序、部分计价和小样本不排名；独立删除证据后需显示未知及原因。 | docs/engineering/evidence/PF-OBS-01B1-M-AUD/M4.md |
| M5 | 在 builder D2 快照上以对应 setup SHA 独立复跑 check-return、定向与 npm run check，对照 D1/D2 实际清单和冻结合约 blob；用另造反例留原始输出、未验证项、P0–P3 及建议裁决。审计自身封包另用 AUD setup 校验。 | docs/engineering/evidence/PF-OBS-01B1-M-AUD/M5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 auditor/复核 三源检索；见候选及排除记录。

### LESSON-GEN-003 (hit: kit/06-通用经验；复核)

- Rule: 独立重开输入，不依赖成功摘要。
- Why: 固定版本独立复算。
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01B1-M-AUD.md`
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

- [ ] 依赖：PF-OBS-01B1-M。使用冻结输入及独立临时实例。
- [ ] lead 从已验收件的 D2 建独立树，绑定 D1/D2、builder setup 与本包 repo.head=D2，重新生成 brief 后提交 AUD setup；原始回执/证据由 PF 捕获，lead 原样封包 R，不得改写审计判断。
- [ ] 实施和审计分别使用 builder-claude 与 auditor-strong。审计首选 cc-qwen4-max-ro，替补 grok-47-ro；实际模型和会话必须与所有施工 attempt 不同。
- [ ] 隔离本地开发、自测与独审无需新增负责人授权；正式 gate、超出已授权宿主范围的安装/改动与真实环境须另批。
- [ ] 禁止访问 8787/8812、云端、生产、供应商或真实凭据；测试使用临时授权根、临时 FLOW_HOME 与假执行器；不 push，不修改操作者配置、真实台账或冻结契约。
- [ ] 回滚点：撤回模型卡模块，既有 A 系列投影继续可用。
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

- Effective minutes: 20
- Extension minutes: 10
- Source: package
- Confidence: medium
- Basis: 独立复跑四项行为、负例及固定基线交付链。
- Primary: cc-qwen4-max-ro
- Fallback identities: grok-47-ro
- Agent / model / effort: claude-ro / qwen4-max / high
- Calls / tokens: 1 / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: 723feb2

## 需要决定

- needs: lead
- blocking: true
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-OBS-01B1-M-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
