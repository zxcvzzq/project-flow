---
title: Task book · PF-OBS-01A4-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 032f100
risk: L2
---

# Task book · PF-OBS-01A4-AUD 真实 GenUI 与详情入口 · 独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a4-aud
- HEAD: 032f100
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-OBS-01A4-AUD.md, docs/engineering/evidence/PF-OBS-01A4-AUD/**, docs/engineering/experience/GEN-PF-OBS-01A4-AUD.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, src/**, tests/**, plugin/**, skills/**
- Risk: L2

### Required reading

- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/tasks/PF-OBS-01A4.task.json
- docs/engineering/tasks/交付-PF-OBS-01A4.md
- docs/engineering/plans/PF-OBS-01A4V/spec.md
- plugin/observatory-detail.mjs

## Goals and non-goals

### Goal

独立复验 PF-OBS-01A4 的契约面与宿主边界：CLI/MCP 详情入口、惰性加载、只读隔离、M4 BLOCKED 的真实性与 M5 质量门。

### Non-goals

- 不启动或修改 DSH 宿主、不安装插件、不自造静态页替代宿主呈现。

## Work items

### A1. 独立启动 stdio MCP 与 CLI，对固定快照验证 flow_document_body 与 A4V 契约面：惰性加载、分页/游标、未知 hash、越界路径；输出与 D2 证据一致且不依赖宿主。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-AUD/A1.md`

### A2. 只读核对宿主版本/扩展点证据与 M4 BLOCKED 结论：确认无授权宿主窗口、无第三方独立详情扩展点；不得启动宿主、登录、改配置或访问云端。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-AUD/A2.md`

### A3. 在 D2 快照复跑定向、npm run check（目标 722/722）与 docs:check；check-return 对 builder setup a6046f3 为 0 errors，warnings 单列；首跑若 perf 抖动需留双日志。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-AUD/A3.md`

### A4. 交付边界：D1 仅 plugin/observatory-detail.mjs、tests/observatory-detail.test.ts、tests/mcp-server.test.ts、skills/project-flow；D2 仅证据/回执/GEN；无 src/** 改动、无 forbidden 路径、无宿主安装。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-AUD/A4.md`

### A5. 独立负例：伪造/篡改详情路径、分页越界、未知 hash、只读根越界、MCP 参数超集；逐项给出拒绝/降级证据，不得以静态 HTML 或模拟宿主冒充。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-AUD/A5.md`

### A6. 分级发现与建议裁决：P0–P3 定位、已验证/未验证分列；M4 若仍 BLOCKED，给出解除条件与不得宣称的验收面。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-AUD/A6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | 独立启动 stdio MCP 与 CLI，对固定快照验证 flow_document_body 与 A4V 契约面：惰性加载、分页/游标、未知 hash、越界路径；输出与 D2 证据一致且不依赖宿主。 | docs/engineering/evidence/PF-OBS-01A4-AUD/A1.md |
| A2 | 只读核对宿主版本/扩展点证据与 M4 BLOCKED 结论：确认无授权宿主窗口、无第三方独立详情扩展点；不得启动宿主、登录、改配置或访问云端。 | docs/engineering/evidence/PF-OBS-01A4-AUD/A2.md |
| A3 | 在 D2 快照复跑定向、npm run check（目标 722/722）与 docs:check；check-return 对 builder setup a6046f3 为 0 errors，warnings 单列；首跑若 perf 抖动需留双日志。 | docs/engineering/evidence/PF-OBS-01A4-AUD/A3.md |
| A4 | 交付边界：D1 仅 plugin/observatory-detail.mjs、tests/observatory-detail.test.ts、tests/mcp-server.test.ts、skills/project-flow；D2 仅证据/回执/GEN；无 src/** 改动、无 forbidden 路径、无宿主安装。 | docs/engineering/evidence/PF-OBS-01A4-AUD/A4.md |
| A5 | 独立负例：伪造/篡改详情路径、分页越界、未知 hash、只读根越界、MCP 参数超集；逐项给出拒绝/降级证据，不得以静态 HTML 或模拟宿主冒充。 | docs/engineering/evidence/PF-OBS-01A4-AUD/A5.md |
| A6 | 分级发现与建议裁决：P0–P3 定位、已验证/未验证分列；M4 若仍 BLOCKED，给出解除条件与不得宣称的验收面。 | docs/engineering/evidence/PF-OBS-01A4-AUD/A6.md |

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

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01A4-AUD.md`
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

- [ ] 依赖 PF-OBS-01A4。宿主冻结：当前 DSH NEXT 2.0.24-next，不升级、不改宿主核心、不启动登录或云端流量。
- [ ] lead 从 D2 032f100 建独立树，绑定 D1 1ca70a8、builder setup a6046f3 与本包 head=D2，重新生成 brief 后提交 AUD setup；原始审计证据由 lead 原样封包。
- [ ] 审计使用 auditor-strong，首选 cc-qwen4-max-ro，替补 grok-47-ro；实际模型与会话须与 builder 不同。
- [ ] 禁止访问 8787/8812、云端、生产、供应商或真实凭据；不 push，不改台账/冻结契约。M4 只能以只读宿主清单与 BLOCKED 记录，不得用静态页验收。
- [ ] 回滚点：停新审计，保留已封存证据。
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

- Effective minutes: 40
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 契约面复验+宿主只读核对+质量门复跑。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A4-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
