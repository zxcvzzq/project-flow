---
title: Task book · PF-OBS-01A4V
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 72bf928d7d0bafecd482a0ebe68460436fb10c22
risk: L2
---

# Task book · PF-OBS-01A4V 观测台 A4 静态界面预演

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a4v
- HEAD: 72bf928d7d0bafecd482a0ebe68460436fb10c22
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-OBS-01A4V/preview.html, docs/engineering/plans/PF-OBS-01A4V/spec.md, docs/engineering/plans/PF-OBS-01A4V/fixtures.json, docs/engineering/evidence/PF-OBS-01A4V/**, docs/engineering/tasks/交付-PF-OBS-01A4V.md
- Forbidden paths: src/**, tests/**, sql/**, apps/**, packages/**, services/**, scripts/**, plugin/**, dsh-plugin/**, skills/**, config/**, models*.json, .flow.json, gate.json, **/.env*, **/.local/**, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md
- Risk: L2

### Required reading

- docs/engineering/plans/PF-OBS-01.md
- docs/engineering/review/审查-PF-OBS-01A2-2026-12-04.md
- tests/fixtures/project-status/golden.json
- src/core/project-status.ts

## Goals and non-goals

### Goal

交付可双击离线打开的静态 HTML、GenUI 卡片到独立详情的映射说明、冻结样例及截图，供 A4-J 联调使用。 前件：A1/A2 已接收。在 72bf928 上消费已冻结 project-status.v1 的离线样例，可与 A3、OBS-S 同时施工。

### Non-goals

- 不接入 MCP、注册宿主、重启 DSH 或构建插件；不实现 A3 判定，不从实际项目扫描数据。

## Work items

### M1. 列出 project-status.v1 固定样例的来源 SHA、asOf、snapshotId 和输入摘要。声明合成场景与正式字段的关系，A3 未知值显式占位。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V/M1.md`

### M2. 仅打开 preview.html 即可查看批次、进度、run、预算/已用、阻塞、最近回执与裁决；摘要卡→详情→返回保持筛选及同一 snapshotId。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V/M2.md`

### M3. 覆盖已知为零、未知、部分预算、坏文档和入口不可用。详情只导航到包内样例证据；错误局限在对应组件。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V/M3.md`

### M4. 断网、本地文件方式重开并实际走一遍筛选/详情/返回路径，记录浏览器、步骤、原始截图（摘要、详情、异常）、网络请求检查和文件摘要。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V/M4.md`

### M5. 向 lead 交回 preview.html、spec.md、fixtures.json 与 M1–M5 证据；解析所有 JSON，列输入/输出 SHA、重做步骤、实际值和未验项；核对 setup→D1→D2 只含白名单产物，check-return 对固定 setup 为 0 errors，warnings 逐项记录。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4V/M5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | 列出 project-status.v1 固定样例的来源 SHA、asOf、snapshotId 和输入摘要。声明合成场景与正式字段的关系，A3 未知值显式占位。 | docs/engineering/evidence/PF-OBS-01A4V/M1.md |
| M2 | 仅打开 preview.html 即可查看批次、进度、run、预算/已用、阻塞、最近回执与裁决；摘要卡→详情→返回保持筛选及同一 snapshotId。 | docs/engineering/evidence/PF-OBS-01A4V/M2.md |
| M3 | 覆盖已知为零、未知、部分预算、坏文档和入口不可用。详情只导航到包内样例证据；错误局限在对应组件。 | docs/engineering/evidence/PF-OBS-01A4V/M3.md |
| M4 | 断网、本地文件方式重开并实际走一遍筛选/详情/返回路径，记录浏览器、步骤、原始截图（摘要、详情、异常）、网络请求检查和文件摘要。 | docs/engineering/evidence/PF-OBS-01A4V/M4.md |
| M5 | 向 lead 交回 preview.html、spec.md、fixtures.json 与 M1–M5 证据；解析所有 JSON，列输入/输出 SHA、重做步骤、实际值和未验项；核对 setup→D1→D2 只含白名单产物，check-return 对固定 setup 为 0 errors，warnings 逐项记录。 | docs/engineering/evidence/PF-OBS-01A4V/M5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按固定对象重开证据；记录采纳或拒绝的理由及新增发现。

### LESSON-GEN-003 (hit: 独立复核实际结果)

- Rule: 从原始输入独立复算并保留实际结果。
- Why: 独立离线打开预演，用另一筛选条件验证返回，再对零与未知各取一例；自行截图并查外部依赖。
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/plans/PF-OBS-01A4V/preview.html`
- Needs update: `docs/engineering/plans/PF-OBS-01A4V/spec.md`
- Needs update: `docs/engineering/plans/PF-OBS-01A4V/fixtures.json`
- Note: 新建专属交付文件；结论只适用于本包冻结范围。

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

- [ ] 前件：A1/A2 已接收。在 72bf928 上消费已冻结 project-status.v1 的离线样例，可与 A3、OBS-S 同时施工。
- [ ] 文件按白名单单写者。禁止 8787/8812、云端/生产、凭据、真实供应商和正式 gate；禁止 push、修改配置/台账及其他工作树。只用合成样例或包内指定的脱敏历史资料。
- [ ] 在独立 setup 的 HEAD 启动；PF 在启动时解析 delivery.base。留存固定 setup 全 SHA，D1 仅 docs/engineering/plans/PF-OBS-01A4V/preview.html、docs/engineering/plans/PF-OBS-01A4V/spec.md、docs/engineering/plans/PF-OBS-01A4V/fixtures.json；D2 仅本包证据与回执。交付后由 auditor-strong（cc-qwen4-max-ro → grok-47-ro）独立复算，lead 封存终态校验输出。
- [ ] 证据逐项列输入、所用 SHA、复核步骤/命令、预期、实际、退出码、产物引用。禁止用本包回执证明自身最终提交哈希；最终校验由 lead 在封包后按固定 SHA 记录。
- [ ] 回滚点：撤回静态预演目录；A2 MCP、DSH 和 A3 均无状态变更。
- [ ] 超时按整单最多一次延期；阻塞记入「需要决定」六字段，由 lead 原样转交 user/astra。

## Output schema

- Table columns: 判据 | 输入与版本 | 期望 | 实际 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 30
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 交付可双击离线打开的静态 HTML、GenUI 卡片到独立详情的映射说明、冻结样例及截图，供 A4-J 联调使用。
- Primary: cc-qwen38-flash
- Fallback identities: codex-sol
- Agent / model / effort: claude / qwen3.8-flash / high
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A4V.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
