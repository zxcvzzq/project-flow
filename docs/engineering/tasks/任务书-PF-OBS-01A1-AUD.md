---
title: Task book · PF-OBS-01A1-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: dd03709
risk: L2
---

# Task book · PF-OBS-01A1-AUD PF-OBS-01A1 独立审计 · project-status.v1

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a1
- HEAD: dd03709
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-OBS-01A1-AUD/**, docs/engineering/tasks/交付-PF-OBS-01A1-AUD.md, docs/engineering/experience/GEN-PF-OBS-01A1-AUD.md
- Forbidden paths: .env, .local/**, backups/**, docs/kit/**, docs/engineering/tasks/PF-OBS-01A1.task.json, docs/engineering/tasks/任务书-PF-OBS-01A1.md, docs/engineering/tasks/交付-PF-OBS-01A1.md, models.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/plans/PF-OBS-01.md
- docs/engineering/tasks/交付-PF-OBS-01A1.md
- docs/DESIGN.md (§5.20 project-status)
- src/core/project-status.ts
- src/commands/project-status.ts
- tests/project-status-core.test.ts
- tests/project-status.test.ts

## Goals and non-goals

### Goal

独立复核 PF-OBS-01A1：不采信 builder 自述，在固定版本上复跑 CLI/测试/只读不变量，核验 O1–O5、提交链、证据保真、越界与未验证项，给出 ACCEPTED / CHANGES_REQUESTED / BLOCKED。

### Non-goals

- 修改实现、测试、文档或任务包。
- 替 builder 补功能或跑正式 gate。

## Work items

### O1. 独立验证 CLI：--json 输出 schemaVersion=1/schema=project-status.v1/asOf/snapshotId/projects/evidence/diagnostics/nextCursor；非 JSON 人类摘要；非法参数 exit 2、错误信封、无栈。

- Evidence: `docs/engineering/evidence/PF-OBS-01A1-AUD/O1.md`

### O2. 独立验证隔离与只读：同名项目不同 projectId；多 worktree 按 common-dir 归并；坏配置/坏 JSONL/超限/越界 symlink 降级 diagnostics 且其余继续；运行前后工作树摘要/git status/.git/index 不变；禁读哨兵零打开/零提及。

- Evidence: `docs/engineering/evidence/PF-OBS-01A1-AUD/O2.md`

### O3. 独立验证投影事实：batch_id known/缺省 unknown 不猜；计划/回执 delivered/ok；旧台账缺字段 unknown、exit 0 不算交付；attempt 分列；cost/tokens/duration 按事实值；run/attempt 去重；回执与裁决绑定 verified_against。

- Evidence: `docs/engineering/evidence/PF-OBS-01A1-AUD/O3.md`

### O4. 独立验证稳定与未知：黄金输出字节一致；未知 value=null 且 reason 可见；完整枚举空集合 known[]；截断/坏行 partial；重跑稳定。

- Evidence: `docs/engineering/evidence/PF-OBS-01A1-AUD/O4.md`

### O5. 独立复跑 npm run check（期望 685/685）、typecheck、docs:check；check-return 以 587f891 为 base 0 errors；核验 D1=eae3c41 与 D2=dd03709 变更路径全在 allowed、无 forbidden、无 push、未跑 gate。

- Evidence: `docs/engineering/evidence/PF-OBS-01A1-AUD/O5.md`

### O6. 记录发现与未验证：P0/P1 必须给证据与定位，P2/P3 逐条列出；区分已验证/未验证/不可验证；证据保真（日志、golden、台账）独立复核。

- Evidence: `docs/engineering/evidence/PF-OBS-01A1-AUD/O6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| O1 | 独立验证 CLI：--json 输出 schemaVersion=1/schema=project-status.v1/asOf/snapshotId/projects/evidence/diagnostics/nextCursor；非 JSON 人类摘要；非法参数 exit 2、错误信封、无栈。 | docs/engineering/evidence/PF-OBS-01A1-AUD/O1.md |
| O2 | 独立验证隔离与只读：同名项目不同 projectId；多 worktree 按 common-dir 归并；坏配置/坏 JSONL/超限/越界 symlink 降级 diagnostics 且其余继续；运行前后工作树摘要/git status/.git/index 不变；禁读哨兵零打开/零提及。 | docs/engineering/evidence/PF-OBS-01A1-AUD/O2.md |
| O3 | 独立验证投影事实：batch_id known/缺省 unknown 不猜；计划/回执 delivered/ok；旧台账缺字段 unknown、exit 0 不算交付；attempt 分列；cost/tokens/duration 按事实值；run/attempt 去重；回执与裁决绑定 verified_against。 | docs/engineering/evidence/PF-OBS-01A1-AUD/O3.md |
| O4 | 独立验证稳定与未知：黄金输出字节一致；未知 value=null 且 reason 可见；完整枚举空集合 known[]；截断/坏行 partial；重跑稳定。 | docs/engineering/evidence/PF-OBS-01A1-AUD/O4.md |
| O5 | 独立复跑 npm run check（期望 685/685）、typecheck、docs:check；check-return 以 587f891 为 base 0 errors；核验 D1=eae3c41 与 D2=dd03709 变更路径全在 allowed、无 forbidden、无 push、未跑 gate。 | docs/engineering/evidence/PF-OBS-01A1-AUD/O5.md |
| O6 | 记录发现与未验证：P0/P1 必须给证据与定位，P2/P3 逐条列出；区分已验证/未验证/不可验证；证据保真（日志、golden、台账）独立复核。 | docs/engineering/evidence/PF-OBS-01A1-AUD/O6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按项目台账与通用库检索。

### LESSON-GEN-003 (hit: kit/06-通用经验:独立复核实际结果)

- Rule: 验证结果要独立复核，不能只信成功输出。
- Why: 本批为独立审计。
- Evidence: ../多Agent动态并行工程启动包/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01A1-AUD.md`
- Note: 独立审计回执。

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

- [ ] 只读：只写本审计允许路径，不改源码/测试/任务包/builder 回执。
- [ ] 结论必须来自独立复跑与真实输出，不得采信 builder 自述。
- [ ] AUD 自身 check-return 的 base 是本任务包所在 setup 提交，不是 builder 的 587f891。
- [ ] 不 push、不跑正式 gate、不调用外部供应商。
- [ ] 发现越界、伪绿或证据缺失必须如实列出。

## Output schema

- Table columns: 判据 | 结论 | 独立证据 | 命令与退出码 | 备注
- Fixed sections: 一句话结论, 判据复核, 独立复跑, 发现, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现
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
- Basis: Independent rerun of CLI, read-only invariants, projection fixtures, full check and evidence fidelity.
- Primary: role/profile default
- Fallback identities: cc-qwen38-flash-ro
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A1-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
