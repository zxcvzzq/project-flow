---
title: Task book · PF-OBS-01A4V-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 5c19ee6c4d26597adf3632a784e52c6502842b87
risk: L2
---

# Task book · PF-OBS-01A4V-AUD PF-OBS-01A4V · 观测台静态预演独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a4v-aud
- HEAD: 5c19ee6c4d26597adf3632a784e52c6502842b87
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-OBS-01A4V-AUD/**, docs/engineering/tasks/交付-PF-OBS-01A4V-AUD.md, docs/engineering/experience/GEN-PF-OBS-01A4V-AUD.md
- Forbidden paths: docs/engineering/plans/PF-OBS-01A4V/**, docs/engineering/evidence/PF-OBS-01A4V/**, docs/engineering/tasks/交付-PF-OBS-01A4V.md, src/**, tests/**, config/**, models*.json, .flow.json, package.json, docs/engineering/ledger/**, .env*
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-OBS-01A4V.task.json (M1–M5 与允许/禁止路径)
- docs/engineering/tasks/交付-PF-OBS-01A4V.md (交付声明与未验证项)
- docs/engineering/plans/PF-OBS-01A4V/spec.md (页面映射与异常态)
- docs/engineering/evidence/PF-OBS-01A4V/M5.md (复跑入口与哈希)
- docs/engineering/review/审查-PF-ROUTING-02C0-2026-12-04.md (审计独立性先例)

## Goals and non-goals

### Goal

独立复核 PF-OBS-01A4V 的单文件静态预演：复跑 fixtures 生成器与 validate，复跑 headless Chrome 断网走查，验证 22/22 断言、10 张截图、0 个非 file:// 网络事件、五类异常态与摘要→详情→返回/重开恢复；核对 D1/D2 边界、check-return 与回执声明，不把 builder 证据当作独立证据。

### Non-goals

- 不修改 preview.html/spec.md/fixtures.json、生成器、走查脚本或 01A4V 证据。
- 不接 MCP/DSH/插件，不实现 A4-J。
- 不写真实台账、不跑正式 gate、不访问外网。

## Work items

### A1. 独立复跑 generate-fixtures.mjs，与 fixtures.json 逐字节比较；核对 sha256 10b1dc43…、snapshotId 由真实投影重算、六个场景的输入摘要与 asOf；确认同一命令两次输出一致。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V-AUD/A1.md`

### A2. 独立运行 validate.mjs 并先红后绿（至少一次故意破坏内嵌 JSON/snapshotId 后恢复）；确认 6 场景、342 facts 结构检查、12 项外部引用扫描 0 命中、页面自包含。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V-AUD/A2.md`

### A3. 独立运行 drive.mjs（headless Chrome + 断网机制），确认 22/22 断言、10 张截图非空、网络事件仅 file://、摘要→详情→返回保持筛选与同一 snapshotId、带 hash 重开恢复；任一步失败须如实记录原始输出。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V-AUD/A3.md`

### A4. 逐项核对五类异常态（已知为零/未知/部分预算/坏文档/入口不可用）在摘要与详情中的可分辨性；确认 bad-doc 悬空引用是声明式合成损坏、错误只影响对应弹窗，不污染其余面板。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V-AUD/A4.md`

### A5. 核对 D1（plans 三件）/D2（证据+回执）边界、setup 1209413 到 D2 的变更集全在 allowed；以 base 1209413 运行 check-return exit 0 errors=0（warnings 逐项）；确认 src/tests/config/台账零改动、未 push、未跑正式 gate。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V-AUD/A5.md`

### A6. 列未验证边界（物理断网、真机鼠标/键盘、真实宿主渲染、跨浏览器/平台、像素级回归）与回执 verified_against=setup 而非 D2 的簿记差；给出 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议及理由。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V-AUD/A6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | 独立复跑 generate-fixtures.mjs，与 fixtures.json 逐字节比较；核对 sha256 10b1dc43…、snapshotId 由真实投影重算、六个场景的输入摘要与 asOf；确认同一命令两次输出一致。 | docs/engineering/evidence/PF-OBS-01A4V-AUD/A1.md |
| A2 | 独立运行 validate.mjs 并先红后绿（至少一次故意破坏内嵌 JSON/snapshotId 后恢复）；确认 6 场景、342 facts 结构检查、12 项外部引用扫描 0 命中、页面自包含。 | docs/engineering/evidence/PF-OBS-01A4V-AUD/A2.md |
| A3 | 独立运行 drive.mjs（headless Chrome + 断网机制），确认 22/22 断言、10 张截图非空、网络事件仅 file://、摘要→详情→返回保持筛选与同一 snapshotId、带 hash 重开恢复；任一步失败须如实记录原始输出。 | docs/engineering/evidence/PF-OBS-01A4V-AUD/A3.md |
| A4 | 逐项核对五类异常态（已知为零/未知/部分预算/坏文档/入口不可用）在摘要与详情中的可分辨性；确认 bad-doc 悬空引用是声明式合成损坏、错误只影响对应弹窗，不污染其余面板。 | docs/engineering/evidence/PF-OBS-01A4V-AUD/A4.md |
| A5 | 核对 D1（plans 三件）/D2（证据+回执）边界、setup 1209413 到 D2 的变更集全在 allowed；以 base 1209413 运行 check-return exit 0 errors=0（warnings 逐项）；确认 src/tests/config/台账零改动、未 push、未跑正式 gate。 | docs/engineering/evidence/PF-OBS-01A4V-AUD/A5.md |
| A6 | 列未验证边界（物理断网、真机鼠标/键盘、真实宿主渲染、跨浏览器/平台、像素级回归）与回执 verified_against=setup 而非 D2 的簿记差；给出 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议及理由。 | docs/engineering/evidence/PF-OBS-01A4V-AUD/A6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

独立审计先重跑再对照；不要引用 builder 的 validate/drive 输出。

### LESSON-GEN-003 (hit: kit/06-通用经验；独立复核)

- Rule: 验证结果要独立复核，不能只信成功输出
- Why: builder 证据不是独立证据
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01A4V-AUD.md`
- Note: 交回独立复跑输出、异常态核对、边界与建议裁决。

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

- [ ] 只读复核；不改页面、夹具、生成器、走查脚本或 01A4V 证据。
- [ ] 不得把 builder 的 validate/drive 输出当独立证据；必须自己重跑并留原始输出。
- [ ] 不得访问外网；走查使用 file:// + resolver 黑洞/死代理，并记录网络事件。
- [ ] 正式 gate 未授权，不得声称 Gate E/A 通过。

## Output schema

- Table columns: 判据 | 版本和输入 | 期望 | 实际 | 命令与退出码 | 证据路径
- Fixed sections: 一句话结论, 判据对照, 独立命令与退出码, 变更文件, 未验证项, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现
- Word limit: 1800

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
- Basis: Re-run fixture generator, validator, headless walkthrough and boundary checks.
- Primary: cc-qwen4-max-ro
- Fallback identities: grok-47-ro
- Agent / model / effort: claude / qwen4-max / high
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A4V-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
