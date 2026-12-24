---
title: 交付记录 · PF-SCHED-MVP1-AUD 整批独立只读审计
doc_type: delivery_receipt
status: AUDITED
owner: auditor-sched-mvp1-01
last_verified: 2026-12-24
verified_against: 9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df
---

# 交付记录 · PF-SCHED-MVP1-AUD 整批独立只读审计

## Review conclusion

CHANGES_REQUESTED — C1/C2/C4/C5/C6/C7 核实成立；C3 的 12 类路由与其余硬闸通过，但 `reworkRound` 在整批源码中没有递增路径（仅初值 0 与读取），真实事件流下 `maxReworkRounds=2` 的强制升级 lead 分支不可达，C3⑥ 未满足（F-01，P1）。

## 一句话结果

先红（exit 1）→ 后绿（exit 0）：四包先红/后绿原件齐备（CORE 50 / STORE 37 / BRIDGE 31 / e2e 26 全过，后者为断言失败红）；D_SCHED 上独立复跑 C2 29/29、C3 70/70（上限分支需人工改状态才可达，见 F-01）、C4 41/41、C5 CLI 31/31 + 15 份守卫 424/424、typecheck/docs:check 与 OP-008 独占 `npm run check`（2839/2839，exit 0）全通过；但 reworkRound 恒 0 使 maxReworkRounds 硬闸不可达，故不能 ACCEPTED。

**Criterion coverage（C1–C7）**

- C1 met — 七项绑定、祖先链、clean 工作树、main 不含 D、help 与最小 CLI 接线全部独立核实（C1 文档）。
- C2 met — 纯函数扫描 0 命中；6 类 enqueue 反例全部拒绝且零写；写集冲突/并行上限/replay 一致（C2 文档，29/29）。
- C3 NOT met — 12 类路由与 9 项要点中除 ⑥ 的「达 maxReworkRounds=2 强制转 lead」外全部通过；该上限因 reworkRound 永不递增而不可达（F-01；C3 文档 70/70 仅对人工设置的 reworkRound=2 状态成立）。
- C4 met — 并发 CAS/幂等/EVENT_CONFLICT/尾行 CORRUPT_JOURNAL 行号、recover 四事件与隔离、OP-008 锁 0600 与 stale 规则、bridge sync/async/blocked/禁端口、manual outbox/幂等回填、零伪造 ledger（C4 文档，41/41）。
- C5 met — 只读命令全目录 SHA-256 零变化；8 子命令 JSON 单行/空 stderr/错参 exit 2 无堆栈；15 份守卫 424/424 全 exit 0（C5 文档）。
- C6 met — 四包红→绿原件与数量达标；typecheck/docs:check exit 0；OP-008 独占 full check 2839/2839 exit 0，跑后 D 仍 clean（C6 文档）。
- C7 met — 119 变更全部在四包 allowed 并集（6 新源码+4 测试+仅改 src/cli.ts+104 证据+4 回执）；无受保护文件/新旧依赖/二进制/symlink 变化，diff --check exit 0；四份 builder 回执机械校验 exit 0（仅各自回执自身路径 CR-12 warning）；本审计机械自检见 C7 文档。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 绑定/血缘/CLI 边界 | met | `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-binding-and-cli-boundary.md` |
| C2 状态机/入队硬闸/写集 | met | `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C2-core-enqueue-and-writeset.md` |
| C3 12 类路由与硬闸 | not met | `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C3-twelve-feedback-routes.md` + F-01 |
| C4 账本/恢复/锁/桥接 | met | `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C4-store-recovery-lock-and-bridge.md` |
| C5 只读/JSON/守卫 | met | `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-cli-guards-and-readonly.md` |
| C6 红绿/独占全量 | met | `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-red-green-and-exclusive-check.md` |
| C7 范围/机械自检/结论 | met | `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-scope-receipts-and-verdict.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-binding-and-cli-boundary.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-cli-diff.patch`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-git-raw.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-help-sched.exit`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-help-sched.stderr.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-help-sched.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-help.exit`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-help.stderr.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-help.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C2-core-enqueue-and-writeset.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C2-verify-exit.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C2-verify-output.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C3-twelve-feedback-routes.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C3-verify-exit.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C3-verify-output.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C4-store-recovery-lock-and-bridge.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C4-verify-exit.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C4-verify-output.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-cli-guards-and-readonly.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-cli-verify-exit.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-cli-verify-output.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-guard-tests-summary.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-cli-automation-wiring.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-cli-loop.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-cli.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-dual-seat.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-e1-four-entry.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-fixed-layout-custody.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-json-contract.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-managed-job-budget.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-managed-job-cli.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-planner-intake.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-progress.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-scheduler-bridge.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-scheduler-core.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-scheduler-e2e.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-test-scheduler-store.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-docs-check.exit`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-docs-check.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-full-check-run.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-full-check.exit`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-full-check.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-ps-mid.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-ps-post.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-ps-pre.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-red-green-and-exclusive-check.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-typecheck.exit`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-typecheck.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-builder-mechanical.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-own-check-return.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-own-receipt-check.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-own-task-validate.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-scope-analysis-output.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-scope-analysis.exit`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-scope-receipts-and-verdict.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/FINDING-rework-round-unreachable.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/full-check.exit`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/full-check.log`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/full-ps-mid.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/full-ps-pre.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scope-diff-check.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scope-name-status.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scope-numstat.txt`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scripts/analyze-c7.mjs`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scripts/probe-rework-round-reachability.mjs`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scripts/verify-c2.mjs`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scripts/verify-c3.mjs`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scripts/verify-c4.mjs`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/scripts/verify-c5-cli.mjs`

## 验证证据

- 先红（exit 1）：四包原件见 C6 文档与 D_SCHED 树内 `docs/engineering/evidence/PF-SCHED-*/`。CORE 红 `red-scheduler-core.log` 末尾 `ℹ fail 1 … EXIT:1`；STORE `red-before.log` 末尾 `ℹ fail 1 … exit code: 1`；BRIDGE `logs/red-targeted.exit`=1（`ℹ fail 1`）；CLI `red-before-e2e.exit`=1（多项断言 actual 2 expected 0）。
- 后绿（exit 0）：CORE `ℹ tests 50 / pass 50 / fail 0 / … EXIT:0`；STORE 37/37；BRIDGE 31/31（exit 文件 0）；CLI e2e 26/26（exit 文件 0）。
- 独立复跑（全部在 D_SCHED 只读工作树/tmp fixture，原始输出在证据目录）：C2 `verify-c2.mjs` exit 0，29 pass/0 fail；C3 `verify-c3.mjs` exit 0，70 pass/0 fail（但 rweorkRound 上限见 F-01）；C4 exit 0，41 pass/0 fail；C5 CLI exit 0，31 pass/0 fail；15 份守卫测试 15/15 exit 0（合计 tests 424 / pass 424 / fail 0 / skipped 0）。
- `npm run typecheck` exit 0；`npm run docs:check` exit 0；OP-008 独占 `npm run check` exit 0：tests 2839 / pass 2839 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 411340.046334，real 412.55；pre/mid/post ps：0 / 仅本轮进程树 12 行（1 个 npm check 根、1 个 node --test 主进程）/ 0；跑后 D worktree status 0 行。
- 四份 builder 回执机械校验（临时 clone）：task validate / receipt check / check-return 均 exit 0（4/4，见 C7 文档 `C7-builder-mechanical.log`，仅每份自身回执路径 CR-12 warning）。
- 本审计自身（基 a779647）：task validate exit 0、receipt check exit 0（ok:true, findings:[]）、check-return exit 0（1 条 CR-12 warning：回执自身路径不计实际变更；无 error）；原始输出 `C7-own-task-validate.log` / `C7-own-receipt-check.log` / `C7-own-check-return.log`。

## Findings

### F-01（P1）maxReworkRounds 上限在真实事件流中不可达

- Location: `.worktrees/pf-sched-mvp1-aud/src/core/scheduler.ts:948`（reworkRound 仅初始化为 0）、`.worktrees/pf-sched-mvp1-aud/src/core/scheduler.ts:126`（字段声明）、`.worktrees/pf-sched-mvp1-aud/src/core/scheduler-router.ts:489`（上限读取）；`.worktrees/pf-sched-mvp1-aud/tests/scheduler-core.test.ts:958`（单测用对象展开人工置 2）。
- Fact: `grep -rn reworkRound src` 的全仓结果只有类型声明/初始化 0/状态读取/CLI 快照输出，没有任何事件或命令对它递增；独立探针（`scripts/probe-rework-round-reachability.mjs`，输出 `FINDING-rework-round-unreachable.txt`）用真实事件序列连续 3 轮 CHANGES_REQUESTED → escalation_opened → escalation_resolved(supply_rework_package, reworkBatchId) → 重新 claim/dispatch/audit_delivered，得到每轮 `stateReworkRound: 0`，routeTarget 均为 planner（第 3 轮仍 `audit_changes_requested_needs_rework_package`），从未出现 `rework_cap_reached`。
- Impact: 合同 §1 / 判据 C3⑥ 的「reworkRound >= maxReworkRounds（默认 2）强制转 escalated_lead」在真实 CLI 流程永远无法触发；只有人工改内存 state 的纯函数单测能通过，不能算运行时硬闸。其余 11 类路由/其他硬闸不受影响。
- Recommendation: 由 lead 确认递增语义（建议在 `escalation_resolved` 的 `supply_rework_package` 且带 `reworkBatchId` 时递增，或每次 CHANGES_REQUESTED 派发轮次时递增并同步合同措辞），在 reducer 中落实现并新增「两轮 rework 后第三轮 CHANGES_REQUESTED → escalated_lead/rework_cap_reached」的 e2e（经 CLI/事件而非人工改状态）。

## 派单预算

Effective 90 分钟 + 可延 30 分钟；本审计实际耗时约 35 分钟（23:04–23:40 左右，含 6 分 52 秒独占 full check）；未申请延期。

## 未验证

- 真实外部模型 API 稳定性、真实网络配额与真实 DSH 桌面宿主 `subagent` 联调（MVP-1 全程离线临时 git 仓 + 本地 mock/桥接进程，按合同 §7 属范围外 limitation，需 lead/人在真实环境另行验证）。
- OS 级沙箱：readOnly/路径/进程隔离仅为能力层，不是 OS sandbox（合同同款 limitation）。
- lead 对 CORE-01 `mechanicalCheckPassed?: boolean` additive 与 CLI-01 四项裁决的最终采纳；本审计只核对实现与裁决文本一致（mechanicalCheckPassed 严格 true 才放行已由单测/路由核实），采纳决定归 lead。
- 多审计目标 auditor clone targetCommit 取最后目标的 MVP-1 限制（lead 已接受，仅适用于本批 CLI c90d64d 基于 S_W2 包含三路 Wave1 的整批集成；对并行未合批分支的统一审计未验证，需后续版本）。
- 本审计未运行 git commit/merge/gate/push，未评价 gate/最终合入。

## 自决记录

- 结论取值采用派单角色边界的三值 ACCEPTED/CHANGES_REQUESTED/BLOCKED，而非任务书 C7 文字中的 ACCEPTED_WITH_LIMITATION；本回执因 F-01 取 CHANGES_REQUESTED。
- 任务书 C2 的「canonical 摘要不符」按 SCHED-CONTRACT.md §4 语义在 C4 用同 eventId 异 payload 的 EVENT_CONFLICT 独立复跑并记录，不重复计为 enqueue 前置检查。
- 四包红→绿要求以源码提交树内原件核验（4 包均 exit 1（先红）→ exit 0（后绿）），本审计自身另实跑四份独立验证脚本与全量 check（均 exit 0）；未改动任何既有证据。
- `## 变更文件` 除回执外还列出全部 untracked 审计证据，这是 check-return CR-12（actualChangedPaths 含 untracked 证据且排除回执自身）为 exit 0 的必然要求；与 lead 硬检查第 9 条的字面「only the receipt」冲突，本审计以机械自检可过为准并在此留痕。
- 角色 playbook 要求的 `## Criterion coverage` 作为独立标题会被 receipt check 判 SECTION_UNEXPECTED，故以「**Criterion coverage（C1–C7）**」段落 + `## 逐条判据结论` 表承载同内容，全部 C1–C7 在正文显式出现。

## 需要人工复核

- F-01 的修复归属与 reworkRound 递增事件语义需 lead/planner 决定；本审计严格只读、未修码。
- lead 对两项合同内裁决（CORE mechanicalCheckPassed、CLI 四项）的采纳与否需 lead 最终确认；本审计仅报告实现符合性。
- 多目标审计 targetCommit 的 MVP-1 限制与离线/mock 非 OS 沙箱限制需 lead 在最终采纳记录中明示。

## 经验系统交付检查

- adopted：OP-008（独占 full check 前/中/后 ps 采样与单进程树复核）、OP-002（8 子命令 `--json` 单行与空 stderr）、OP-012（预算 reserve/最坏结算源码核查）。
- not adopted：OP-006（本次不改 doc_impact 字段）、OP-003（不操作 git hooks）、OP-009（未执行封存写入）、L-001（本轮改以独立脚本+实跑验证，不另外引用）。
- new：无新增。

## 本次发现

无新增

## 需要决定

- needs: lead
- blocking: true
- question: 是否接受本 CHANGES_REQUESTED 结论，并把 F-01 退回 C3 对应实现席修复后重新送审？
- options: 接受结论并回修 F-01 后复验；或由 lead 复核给出不同裁决
- recommendation: 接受结论，退回修复 reworkRound 递增语义并补真实事件流 e2e，再独立复验
- consequence: 不修则 maxReworkRounds 硬闸在真实 CLI 流程永远不可达；修复复验前本批不建议 ACCEPTED/采纳

## 独立性记录

- 本审计由 DSH 子会话 `auditor-sched-mvp1-01` 执行；未参与四包 builder 实现、planner 起草或 lead 裁决；未修改源码/测试/合同/任务包/builder 证据/回执；未执行 commit/merge/gate/push；未写或伪造 agent-runs.jsonl。只写本回执与 `docs/engineering/evidence/PF-SCHED-MVP1-AUD/**`。
- 被审 D_SCHED 工作树读取后（跑全量 check 前后）均 `git status --porcelain` 0 行；审后独立性 / 只读边界可复核。
