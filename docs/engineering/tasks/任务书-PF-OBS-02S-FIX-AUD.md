---
title: Task book · PF-OBS-02S-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 7a979b8
risk: L2
---

# Task book · PF-OBS-02S-FIX-AUD PF 观测台 scorecard.v1 修复 · 独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-s-fix-aud
- HEAD: 7a979b8
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-OBS-02S-FIX-AUD/**, docs/engineering/tasks/交付-PF-OBS-02S-FIX-AUD.md, docs/engineering/experience/GEN-PF-OBS-02S-FIX-AUD.md
- Forbidden paths: src/**, tests/**, docs/engineering/plans/**, docs/engineering/evidence/PF-OBS-02S/**, docs/engineering/tasks/PF-OBS-02S-FIX.task.json, docs/engineering/tasks/PF-OBS-02S-FIX-AUD.task.json, models.json, models.example.json, .flow.json, docs/kit/**, docs/DESIGN.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-OBS-02S-FIX.task.json (F1–F9 与允许路径)
- docs/engineering/tasks/交付-PF-OBS-02S-FIX.md (全部自述、A/B 待决与未验证)
- docs/engineering/plans/PF-OBS-02S-scorecard-v1.md (§一–§十二，尤其 §三/§四/§五/§六/§八/§十/§十二)
- tests/fixtures/scorecard/README.md (隔离与字段口径)
- tests/fixtures/scorecard/events.json (原始事件夹具)
- docs/engineering/evidence/PF-OBS-02S/M3.md (手算口径（仅作对照，不采信）)
- docs/engineering/evidence/PF-OBS-02S/recompute.mjs (复算脚本（仅作对照）)

## Goals and non-goals

### Goal

独立复核 PF-OBS-02S-FIX 是否按 02S 审计 F1–F9 收敛，冻结数值是否未漂移，契约/夹具/期望/README 是否自洽；先手工重算至少 3 张模型卡与 1 个 lead 批，再对照 expected。

### Non-goals

- 不实现 scorecard/B1/B2；不修改契约、夹具、脚本或证据；不跑正式 gate；不 push；不访问网络或真实凭据。

## Work items

### B1. 独立手算：在读取 expected.json 之前，按契约 §三–§六 手工重算至少 3 张模型卡（含 MC-B1）与 1 个 lead 批（含 pendingDecisions），落盘手算表与命令/输入范围；再与 expected 对照，差异逐项解释。

- Evidence: `B1-manual.md + raw/`

### B2. F1 终态：契约 §五 显式定义「全部 attempt 终态、无 deliveryFailure、无裁决」→ 交付事实不可判 → nUnknown 不入分母；T-B11 为 nUnknown 且 unknownSampleRefs 含 T-B11，长度等于 nUnknown；running 等未知类不进 excludedByReason；den=10、delivery_rate=0.9 不变。

- Evidence: `B2.md + raw/`

### B3. F2 未决：pendingDecisions 仅按 decidedAt:null 且 materialReadyAt 有值纳入；DEC-3 12420、DEC-6 9480、DEC-7 8040 均可见并带 waiting_at_asOf_minutes；receiptRecord=missing 不隐藏 DEC-6；GAMMA 未归属行也列 pending。

- Evidence: `B3.md + raw/`

### B4. F3 modelFit：三条 modelFitReviews 每条含 requiresPreDispatchConstraints，FIT-A1/B1=true、FIT-A2=false；字段集与契约 §六 一致，排序稳定。

- Evidence: `B4.md + raw/`

### B5. F4 证据双 ID：evidence[] 每条带 projectId；adjudication/agent_run/run_observation 带非空 worktreeId；ADJ-B07-1@wt-w1 与 DUP@wt-w2 各保留，跨树去重可独立复核；指标→evidenceIds→locator 钻取链完整。

- Evidence: `B5.md + raw/`

### B6. F5/F6/F7：coverage 统一为 adjudicated/windowsChecked 并补 priced/pricedCurrencyCounts，lead 行有 coverage、卡有 window；模型卡按卡键字典序（auto 先 synth-a）且 README 与契约一致；diagnostics 每条带 projectId 且 reason/count/refs 保留。

- Evidence: `B6.md + raw/`

### B7. F8 声明与派生：recompute 头注释与契约 §十/README 对 SC_FIXTURE_DIR 的声明一致；env 重定位输出逐字节一致（或如实记录差异）；在 /tmp 副本删除 ADJ-B07-1DUP 后 cross_tree_duplicate 诊断与 first_pass 排除项消失，证明非硬编码。

- Evidence: `B7.md + raw/`

### B8. F9 质量门：独立运行 recompute 两次逐字节一致并与 expected 相等（expected sha256 839b295b…f8392c31，events e07ac72b…ffdfd292）；npm run check ≥691/0 failed；typecheck 0；docs:check 0；check-return 以 dee6a36 为 base exit 0/errors=0（回执自指 warning 可记 P3）。

- Evidence: `B8.md + raw/`

### B9. 交付边界：D1/D2/D3 只改 17 个 allowed 文件；src/plugin/tests/fixtures 之外零改动；agent-runs/quota 未被提交；未 push、未跑正式 gate；D3 仅为 post-commit 证据追加。

- Evidence: `B9.md + raw/`

### B10. A/B 裁决：lead 已选 A（维持 §十二-1，T-B11 永久 nUnknown、分母 10），审计确认实现与文档按 A 一致，未自行升版本；若发现必须选 B 的证据，列为 P1 并说明。按 P0–P3 分级并给 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议。

- Evidence: `B10.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| B1 | 独立手算：在读取 expected.json 之前，按契约 §三–§六 手工重算至少 3 张模型卡（含 MC-B1）与 1 个 lead 批（含 pendingDecisions），落盘手算表与命令/输入范围；再与 expected 对照，差异逐项解释。 | B1-manual.md + raw/ |
| B2 | F1 终态：契约 §五 显式定义「全部 attempt 终态、无 deliveryFailure、无裁决」→ 交付事实不可判 → nUnknown 不入分母；T-B11 为 nUnknown 且 unknownSampleRefs 含 T-B11，长度等于 nUnknown；running 等未知类不进 excludedByReason；den=10、delivery_rate=0.9 不变。 | B2.md + raw/ |
| B3 | F2 未决：pendingDecisions 仅按 decidedAt:null 且 materialReadyAt 有值纳入；DEC-3 12420、DEC-6 9480、DEC-7 8040 均可见并带 waiting_at_asOf_minutes；receiptRecord=missing 不隐藏 DEC-6；GAMMA 未归属行也列 pending。 | B3.md + raw/ |
| B4 | F3 modelFit：三条 modelFitReviews 每条含 requiresPreDispatchConstraints，FIT-A1/B1=true、FIT-A2=false；字段集与契约 §六 一致，排序稳定。 | B4.md + raw/ |
| B5 | F4 证据双 ID：evidence[] 每条带 projectId；adjudication/agent_run/run_observation 带非空 worktreeId；ADJ-B07-1@wt-w1 与 DUP@wt-w2 各保留，跨树去重可独立复核；指标→evidenceIds→locator 钻取链完整。 | B5.md + raw/ |
| B6 | F5/F6/F7：coverage 统一为 adjudicated/windowsChecked 并补 priced/pricedCurrencyCounts，lead 行有 coverage、卡有 window；模型卡按卡键字典序（auto 先 synth-a）且 README 与契约一致；diagnostics 每条带 projectId 且 reason/count/refs 保留。 | B6.md + raw/ |
| B7 | F8 声明与派生：recompute 头注释与契约 §十/README 对 SC_FIXTURE_DIR 的声明一致；env 重定位输出逐字节一致（或如实记录差异）；在 /tmp 副本删除 ADJ-B07-1DUP 后 cross_tree_duplicate 诊断与 first_pass 排除项消失，证明非硬编码。 | B7.md + raw/ |
| B8 | F9 质量门：独立运行 recompute 两次逐字节一致并与 expected 相等（expected sha256 839b295b…f8392c31，events e07ac72b…ffdfd292）；npm run check ≥691/0 failed；typecheck 0；docs:check 0；check-return 以 dee6a36 为 base exit 0/errors=0（回执自指 warning 可记 P3）。 | B8.md + raw/ |
| B9 | 交付边界：D1/D2/D3 只改 17 个 allowed 文件；src/plugin/tests/fixtures 之外零改动；agent-runs/quota 未被提交；未 push、未跑正式 gate；D3 仅为 post-commit 证据追加。 | B9.md + raw/ |
| B10 | A/B 裁决：lead 已选 A（维持 §十二-1，T-B11 永久 nUnknown、分母 10），审计确认实现与文档按 A 一致，未自行升版本；若发现必须选 B 的证据，列为 P1 并说明。按 P0–P3 分级并给 ACCEPTED/CHANGES_REQUESTED/BLOCKED 建议。 | B10.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001/L-002；核心风险是只复跑脚本、不独立手算。

### L-001 (hit: project；独立复算)

- Rule: 先独立复算再对照期望
- Why: builder 脚本与 expected 可能同源固化错误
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
- [ ] 先手工重算并落盘，再读 expected.json；不得只运行 builder recompute。
- [ ] 每条结论必须有命令、退出码、原始输出；发现缺陷只记录，不修复。
- [ ] 临时文件放 /tmp，结束清理；不碰 dev 栈、不跑正式 gate。
- [ ] commit 只含审计证据/回执/GEN，不 push。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 独立手算, 逐条判据, 独立反例, 未验证, 发现分级, 建议
- Word limit: 1800

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 45
- Extension minutes: 20
- Source: package
- Confidence: medium
- Basis: 独立手算 3 卡+1 lead 批、F1–F9 定点复核、recompute 双跑与交付边界。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-02S-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
