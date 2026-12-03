---
title: Task book · PF-OBS-02S
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 72bf928
risk: L2
---

# Task book · PF-OBS-02S PF 观测台 S · scorecard.v1 契约与手算夹具

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-s
- HEAD: 72bf928
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-OBS-02S-scorecard-v1.md, tests/fixtures/scorecard/**, docs/engineering/tasks/交付-PF-OBS-02S.md, docs/engineering/evidence/PF-OBS-02S/**, docs/engineering/experience/**
- Forbidden paths: src/**, plugin/**, tests/*.test.ts, tests/mcp-server.test.ts, models.json, models.example.json, .flow.json, docs/DESIGN.md, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**
- Risk: L2

### Required reading

- docs/engineering/plans/PF-OBS-01.md (二、scorecard.v1；四、B1/B2/B3 判据)
- docs/engineering/plans/PF-ROUTING-02.md (六、02C 评分公式与上限（仅用于边界区分，本批不实现）)
- src/core/agent-runs.ts (现有台账字段与可核实事实)
- src/core/model-routing.ts (现有评分选择器，确认本批不改变其行为)
- docs/engineering/review/审查-PF-OBS-01A2-2026-12-04.md (A2 已验收事实与只读边界)

## Goals and non-goals

### Goal

冻结 PF 观测台 scorecard.v1 的只读契约与人工可复算样例：定义请求/响应、事实值、模型卡与 lead 卡字段、四类指标的分子/分母/未知/排除语义，并用一份合成事件夹具给出逐项手算结果。只交付契约、夹具和手算证据，不实现 CLI/MCP、不接入宿主、不改变 PF 路由。

### Non-goals

- 不实现 flow scorecard、MCP 工具、GenUI 卡片或详情页；这些属于 B1/B2/A4。
- 不修改 src/、plugin/、src/cli.ts、任何测试代码或 models.json。
- 不改变路由权重、评分公式实现、agent-runs/quota 台账或任何真实运行数据。
- 不访问网络、不读取 .env/.local/真实供应商数据；夹具全部合成。

## Work items

### M1. scorecard.v1 契约冻结：请求仅接受授权根/role/时间窗/asOf/游标；响应含 schema/asOf/snapshotId/projects/modelCards/leadBatches/coverage/evidence/diagnostics/nextCursor；事实值统一 {value,state,reason,evidenceIds}；模型卡键为 role×agent×requestedModel×effort，auto 保留且真实模型另列；lead 卡键为 batchId×leadId；明确 30 天窗口、左闭右开、N<10 不排名、无总分。

- Evidence: `M1.md`

### M2. 合成夹具覆盖：四角色、同模型跨角色/effort、同一任务两次 attempt、quota 换人、缺回执/缺价格、已撤销 finding、跨树同一裁决、币种不同、N=0/1/9/10 边界；输入事件与期望输出均为 JSON，字段含义在 README 说明。

- Evidence: `M2.md + tests/fixtures/scorecard/**`

### M3. 手算证据逐项可复算：至少给出交付率、一次通过率、返工次数与 P0/P1/P2、超时/quota、lead 估时偏差中位数与绝对偏差、批次返工率、决策延迟；每项列分子/分母/排除原因/未知数，并与夹具期望 JSON 完全一致。

- Evidence: `M3.md + expected JSON`

### M4. 夹具隔离与可重复：两次读取同一输入得到逐字节相同的期望 JSON；无网络/时钟依赖；合成数据不含真实凭据或人员；docs:check 不因新增文档失败；不触碰真实 agent-runs/quota。

- Evidence: `M4.md + logs`

### M5. 质量门：npm run typecheck exit 0；npm run check exit 0 且 tests 数 ≥691；npm run docs:check exit 0；D1/D2 全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；无 forbidden、无 push、未跑正式 gate。

- Evidence: `M5.md + logs`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | scorecard.v1 契约冻结：请求仅接受授权根/role/时间窗/asOf/游标；响应含 schema/asOf/snapshotId/projects/modelCards/leadBatches/coverage/evidence/diagnostics/nextCursor；事实值统一 {value,state,reason,evidenceIds}；模型卡键为 role×agent×requestedModel×effort，auto 保留且真实模型另列；lead 卡键为 batchId×leadId；明确 30 天窗口、左闭右开、N<10 不排名、无总分。 | M1.md |
| M2 | 合成夹具覆盖：四角色、同模型跨角色/effort、同一任务两次 attempt、quota 换人、缺回执/缺价格、已撤销 finding、跨树同一裁决、币种不同、N=0/1/9/10 边界；输入事件与期望输出均为 JSON，字段含义在 README 说明。 | M2.md + tests/fixtures/scorecard/** |
| M3 | 手算证据逐项可复算：至少给出交付率、一次通过率、返工次数与 P0/P1/P2、超时/quota、lead 估时偏差中位数与绝对偏差、批次返工率、决策延迟；每项列分子/分母/排除原因/未知数，并与夹具期望 JSON 完全一致。 | M3.md + expected JSON |
| M4 | 夹具隔离与可重复：两次读取同一输入得到逐字节相同的期望 JSON；无网络/时钟依赖；合成数据不含真实凭据或人员；docs:check 不因新增文档失败；不触碰真实 agent-runs/quota。 | M4.md + logs |
| M5 | 质量门：npm run typecheck exit 0；npm run check exit 0 且 tests 数 ≥691；npm run docs:check exit 0；D1/D2 全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；无 forbidden、无 push、未跑正式 gate。 | M5.md + logs |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

A2 已验收只读入口；B 批必须先冻结口径再实现，避免用实现反推定义。

### LESSON-GEN-003 (hit: kit/06-通用经验；独立复核)

- Rule: 验证结果要独立复核，不能只信成功输出
- Why: 手算夹具必须能被审计独立复算
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/plans/PF-OBS-02S-scorecard-v1.md`
- Note: 新增 scorecard.v1 冻结契约与手算夹具；不改现有设计与工具说明。

## Role card (/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/builder.md)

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

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 本批只写契约/夹具/证据，不写实现代码；scorecard.v1 只出描述统计，不给总分、不做综合排名、不改变路由。
- [ ] 未知不得当 0：缺分母、缺价格、缺 run/回执、覆盖不足必须 state=unknown 且 value=null；空集合只有在完整枚举后才可为 0。
- [ ] 每个指标必须列 numerator/denominator/nKnown/nEligible/nUnknown/excludedByReason/evidenceIds；N<10 标样本不足，不排名。
- [ ] 夹具全部合成并脱敏，不复制真实模型名/人员/供应商凭据；不读取或改写真实 agent-runs/quota。
- [ ] D1 只含契约/夹具；D2 只含回执/证据/GEN；stage and commit，不 push，不跑正式 gate。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现
- Word limit: 1500

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 40
- Extension minutes: 20
- Source: package
- Confidence: medium
- Basis: Freeze a read-only contract, author synthetic fixtures and hand calculations, verify docs and full PF checks without implementing code.
- Primary: cc-qwen38-flash
- Fallback identities: codebuddy-hy4, mimo-pro
- Agent / model / effort: claude / qwen3.8-flash / high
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-02S.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
