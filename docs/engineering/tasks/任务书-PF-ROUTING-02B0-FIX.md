---
title: Task book · PF-ROUTING-02B0-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 2360ab3714b6292563019546ccefa0b830093124
risk: L2
---

# Task book · PF-ROUTING-02B0-FIX 02B0 契约、夹具与期望一致性小修

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02b0-fix
- HEAD: 2360ab3714b6292563019546ccefa0b830093124
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-ROUTING-02B0/contract.md, docs/engineering/plans/PF-ROUTING-02B0/events.json, docs/engineering/plans/PF-ROUTING-02B0/expected.json, docs/engineering/evidence/PF-ROUTING-02B0/M1.md, docs/engineering/evidence/PF-ROUTING-02B0/M2.md, docs/engineering/evidence/PF-ROUTING-02B0/M3.md, docs/engineering/evidence/PF-ROUTING-02B0/M4.md, docs/engineering/evidence/PF-ROUTING-02B0/M5.md, docs/engineering/evidence/PF-ROUTING-02B0-FIX/**, docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX.md, docs/engineering/experience/GEN-PF-ROUTING-02B0-FIX.md
- Forbidden paths: src/**, tests/**, sql/**, apps/**, packages/**, services/**, scripts/**, plugin/**, dsh-plugin/**, skills/**, config/**, models*.json, .flow.json, gate.json, **/.env*, **/.local/**, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/tasks/交付-PF-ROUTING-02B0.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-ROUTING-02B0-AUD.md
- docs/engineering/plans/PF-ROUTING-02B0/contract.md
- docs/engineering/plans/PF-ROUTING-02B0/events.json
- docs/engineering/plans/PF-ROUTING-02B0/expected.json

## Goals and non-goals

### Goal

按独立审计 CHANGES_REQUESTED 修复 02B0 契约、事件夹具与期望投影的不一致：S5 硬截止补冻结事件，S5/S7 failure 收回冻结六类或 null，S8 冻结字段补全，并收敛 F3–F7 记录问题；不扩展 02A 六类、不改实现代码。

### Non-goals

- 不实现 supervisor、定时器、通知端、CLI 或真实台账写入。
- 不扩展 02A 冻结的六类失败；不改变 12 个场景的终态与副作用计数基线。

## Work items

### F1. S5 硬截止回收 confirmed 后、needs_assignment 前必须有 worktree_frozen 事件，字段覆盖契约 §4 第 3 步的 base/head/已提交/暂存/未暂存/未跟踪 sha256/已跑测试/已验/未验/剩余/原回执；不改变 S5 终态与副作用计数。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F1.md`

### F2. S5/S7 delivery.failure 只能取 02A 冻结六类之一或 null；不得新增失败分类。原因保留在 needs_assignment.reason 与 notification.kind；expected 与三件套同步。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F2.md`

### F3. 在 contract §3 明示夹具软截止统一锚定 T0+minutes（attempt_started 的 ts 仅作顺序记账），真实实现仍从 attempt_started 起算；消除 notes 与公式的未声明冲突。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F3.md`

### F4. S8 worktree_frozen 补齐 §4 六字段（stagedDiffHash/unstagedDiffHash/testsRun/verifiedCriteria/unverifiedCriteria/remaining），或按契约显式声明减字段理由；不得只留 base/head/untracked/oldReceipt。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F4.md`

### F5. 更正 M3 对 S8 顺序的描述：S8 是自然 exit 先于 revoke，不是 revoke 先于 process_group_reaped；明确自然退出即回收确认，I9 仍成立。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F5.md`

### F6. 更正 S3 budgetFormula 的归属标注，使 30/15/15 三项的所有者与算式一致，算术与终态不变。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F6.md`

### F7. contract §1/§5 增补计数与字段定义小节，至少定义 outerDispatches 受理基线、acks 是否含 no-op、stateVersion CAS 适用范围；与 expected/M4 对齐。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F7.md`

### F8. 三件套 JSON 全部可解析；12 场景按契约重算的终态与计数与 expected 一致；不引入六类外 failure；全量 npm run check 691/691；check-return 对固定 setup 0 errors。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F8.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | S5 硬截止回收 confirmed 后、needs_assignment 前必须有 worktree_frozen 事件，字段覆盖契约 §4 第 3 步的 base/head/已提交/暂存/未暂存/未跟踪 sha256/已跑测试/已验/未验/剩余/原回执；不改变 S5 终态与副作用计数。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F1.md |
| F2 | S5/S7 delivery.failure 只能取 02A 冻结六类之一或 null；不得新增失败分类。原因保留在 needs_assignment.reason 与 notification.kind；expected 与三件套同步。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F2.md |
| F3 | 在 contract §3 明示夹具软截止统一锚定 T0+minutes（attempt_started 的 ts 仅作顺序记账），真实实现仍从 attempt_started 起算；消除 notes 与公式的未声明冲突。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F3.md |
| F4 | S8 worktree_frozen 补齐 §4 六字段（stagedDiffHash/unstagedDiffHash/testsRun/verifiedCriteria/unverifiedCriteria/remaining），或按契约显式声明减字段理由；不得只留 base/head/untracked/oldReceipt。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F4.md |
| F5 | 更正 M3 对 S8 顺序的描述：S8 是自然 exit 先于 revoke，不是 revoke 先于 process_group_reaped；明确自然退出即回收确认，I9 仍成立。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F5.md |
| F6 | 更正 S3 budgetFormula 的归属标注，使 30/15/15 三项的所有者与算式一致，算术与终态不变。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F6.md |
| F7 | contract §1/§5 增补计数与字段定义小节，至少定义 outerDispatches 受理基线、acks 是否含 no-op、stateVersion CAS 适用范围；与 expected/M4 对齐。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F7.md |
| F8 | 三件套 JSON 全部可解析；12 场景按契约重算的终态与计数与 expected 一致；不引入六类外 failure；全量 npm run check 691/691；check-return 对固定 setup 0 errors。 | docs/engineering/evidence/PF-ROUTING-02B0-FIX/F8.md |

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
- Why: 修复后重新对 12 场景按契约重算，不反向改 expected 适配。
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/plans/PF-ROUTING-02B0/contract.md`
- Needs update: `docs/engineering/plans/PF-ROUTING-02B0/events.json`
- Needs update: `docs/engineering/plans/PF-ROUTING-02B0/expected.json`
- Note: 修复不改变 02B0 的 12 场景基线，只收敛三方一致性与记录。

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

- [ ] 本包只修 02B0 的契约、夹具、期望与证据记录，不实现 supervisor/ACK，不扩展 02A 六类失败。
- [ ] D1 只改 docs/engineering/plans/PF-ROUTING-02B0/ 三件套；D2 只改本包证据、回执与 GEN。必须 stage 并 commit D1/D2；PF 通用 playbook 里与本包相反的 no-commit 句不适用。
- [ ] 在独立 setup 的 HEAD 启动；交付前重算 12 场景并在证据中列命令、退出码、输入/输出差异；不得只改 expected 反向适配。
- [ ] 禁止 8787/8812、云端/生产、凭据、真实供应商和正式 gate；禁止 push、修改配置/台账及其他工作树。
- [ ] 回滚点：撤回本修复即回到 2360ab3 的 02B0 交付；JOB/ACK 不得消费未修复版本。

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

- Effective minutes: 25
- Extension minutes: 10
- Source: package
- Confidence: high
- Basis: 小修 3 个契约文件与 M2/M3/M4/M5 证据，重算 12 场景并跑质量门。
- Primary: codex-sol
- Fallback identities: cc-qwen38-flash, codebuddy-hy4
- Agent / model / effort: codex / gpt-6.2-sol / high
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
