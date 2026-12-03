---
title: Task book · PF-OBS-02S-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: fc78d1e
risk: L2
---

# Task book · PF-OBS-02S-FIX PF 观测台 S · scorecard.v1 审计修复

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-s-fix
- HEAD: fc78d1e
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-OBS-02S-scorecard-v1.md, tests/fixtures/scorecard/**, docs/engineering/evidence/PF-OBS-02S/**, docs/engineering/tasks/交付-PF-OBS-02S.md, docs/engineering/experience/**
- Forbidden paths: src/**, plugin/**, tests/*.test.ts, tests/mcp-server.test.ts, models.json, models.example.json, .flow.json, docs/DESIGN.md, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**
- Risk: L2

### Required reading

- docs/engineering/plans/PF-OBS-02S-scorecard-v1.md
- tests/fixtures/scorecard/README.md
- docs/engineering/tasks/交付-PF-OBS-02S-AUD.md (P1/P2 findings and unverified)
- docs/engineering/plans/PF-OBS-01.md (二、scorecard.v1)
- docs/engineering/plans/PF-ROUTING-02.md (六、02C 评分公式（边界区分）)

## Goals and non-goals

### Goal

修复 PF-OBS-02S 独立审计的 4 项 P1（F1–F4）与 4 项 P2（F5–F8），使契约、expected、recompute、README 与手算证据一致；不改变 scorecard 的只读/不排名边界，不实现 CLI/MCP。

### Non-goals

- 不实现 flow scorecard、MCP 工具、UI 或任何产品代码；不修改 src/、plugin/、tests/*.test.ts、models.json。
- 不改变评分/路由实现，不读取真实 agent-runs/quota、真实供应商或凭据，不访问网络。

## Work items

### F1. 终态性与 T-B11：契约 §五显式定义「全部 attempt 终态失败、无 deliveryFailure、无裁决」的终态归属与分母规则；expected/recompute/M3 同步，消除 den=10 与字面 11 的歧义；T-B11 若留 unknown 必须有 sampleRefs 可钻取；running 等非 unknown 不得列入 excludedByReason；若改变已冻结口径，按 §一升版本或发可追溯勘误并同步 README。

- Evidence: `M1.md`

### F2. 未决项：pendingDecisions 只按 decidedAt:null 且 materialReadyAt 有值纳入，DEC-6/DEC-7 均可见并带 waiting_at_asOf_minutes；receiptRecord:missing 的语义限定为升级接收，不得隐藏未决；契约、recompute、expected、README 一致。

- Evidence: `M2.md`

### F3. modelFitReviews 每个固定字段完整投影，至少补 requiresPreDispatchConstraints；FIT-A1/B1 为 true，FIT-A2 按契约；expected 与契约字段集一致。

- Evidence: `M3.md`

### F4. evidence[] 至少 adjudication/run 类携带 projectId 与 worktreeId；跨树 ADJ-B07-1/DUP 两条 worktreeId 均保留，跨树去重可独立复核；B3 钻取链不断。

- Evidence: `M4.md`

### F5. coverage/卡级字段名与契约一致（adjudicated/windowsChecked 等）；补 priced/pricedCurrencyCounts；lead 行有 coverage，卡级有 window。

- Evidence: `M5.md`

### F6. 卡排序统一为契约规定的卡键字典序，auto 先于 synth-a；recompute 与 README §4 不再互相矛盾。

- Evidence: `M6.md`

### F7. diagnostics 每条带 projectId，多项目可定位；reason/count/refs 保留。

- Evidence: `M7.md`

### F8. 删除「无环境依赖」的不实声明，或改为真实使用并记录；cross_tree_duplicate 等诊断由输入数据派生，不硬编码；证据工具确定性声明与实际一致。

- Evidence: `M8.md`

### F9. 质量门：recompute 两次逐字节一致且与 expected 完全一致；npm run typecheck 0；npm run check ≥691；npm run docs:check 0；check-return 以本批 setup 为 base exit 0 errors=0；D1/D2 全在 allowed；回执 verified_against 与最终交付口径一致并在文中说明 D2。

- Evidence: `M9.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | 终态性与 T-B11：契约 §五显式定义「全部 attempt 终态失败、无 deliveryFailure、无裁决」的终态归属与分母规则；expected/recompute/M3 同步，消除 den=10 与字面 11 的歧义；T-B11 若留 unknown 必须有 sampleRefs 可钻取；running 等非 unknown 不得列入 excludedByReason；若改变已冻结口径，按 §一升版本或发可追溯勘误并同步 README。 | M1.md |
| F2 | 未决项：pendingDecisions 只按 decidedAt:null 且 materialReadyAt 有值纳入，DEC-6/DEC-7 均可见并带 waiting_at_asOf_minutes；receiptRecord:missing 的语义限定为升级接收，不得隐藏未决；契约、recompute、expected、README 一致。 | M2.md |
| F3 | modelFitReviews 每个固定字段完整投影，至少补 requiresPreDispatchConstraints；FIT-A1/B1 为 true，FIT-A2 按契约；expected 与契约字段集一致。 | M3.md |
| F4 | evidence[] 至少 adjudication/run 类携带 projectId 与 worktreeId；跨树 ADJ-B07-1/DUP 两条 worktreeId 均保留，跨树去重可独立复核；B3 钻取链不断。 | M4.md |
| F5 | coverage/卡级字段名与契约一致（adjudicated/windowsChecked 等）；补 priced/pricedCurrencyCounts；lead 行有 coverage，卡级有 window。 | M5.md |
| F6 | 卡排序统一为契约规定的卡键字典序，auto 先于 synth-a；recompute 与 README §4 不再互相矛盾。 | M6.md |
| F7 | diagnostics 每条带 projectId，多项目可定位；reason/count/refs 保留。 | M7.md |
| F8 | 删除「无环境依赖」的不实声明，或改为真实使用并记录；cross_tree_duplicate 等诊断由输入数据派生，不硬编码；证据工具确定性声明与实际一致。 | M8.md |
| F9 | 质量门：recompute 两次逐字节一致且与 expected 完全一致；npm run typecheck 0；npm run check ≥691；npm run docs:check 0；check-return 以本批 setup 为 base exit 0 errors=0；D1/D2 全在 allowed；回执 verified_against 与最终交付口径一致并在文中说明 D2。 | M9.md |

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
- Why: 修复后仍先复算再读 expected。
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/plans/PF-OBS-02S-scorecard-v1.md`
- Needs update: `tests/fixtures/scorecard/README.md`
- Note: 契约语义修订与夹具同步；结论只适用于本包冻结范围。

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

- [ ] F1–F8 全部闭合，不得只修 P1 或只改文字而让 expected/recompute 继续矛盾；每项给修复前后对照与复算命令。
- [ ] scorecard 仍是只读描述统计：不给总分、不做综合排名、不改变路由；未知不得当 0，N<10 不排名。
- [ ] 夹具全部合成脱敏，不读取或改写真实 agent-runs/quota、真实供应商数据或凭据；不访问网络。
- [ ] D1 只含契约/夹具/README；D2 只含回执/证据/GEN；stage and commit，不 push，不跑正式 gate。
- [ ] 本包 delivery.requireCommit=true；必须 stage/commit D1/D2。通用 playbook 的 no-commit 句不适用于本包，以本包红线和 delivery 为准。

## Output schema

- Table columns: 判据 | 输入与版本 | 期望 | 实际 | 证据
- Fixed sections: 一句话结果, 修复清单, 逐条判据, 复算与对照, 未验证, 需要决定, 建议, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-OBS-02S-FIX.md
- Hand off to the reviewer; this package requires commit: stage and commit D1/D2, do not push
- Report back: changed files, commands and exit codes, unverified items, deviations
