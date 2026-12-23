---
title: "双席返修独立复审：F1 无 estimate writable reviewer 绕过是否关闭及 F2 证据复核"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: auditor
owner: independent-auditor-rework-01
reviewer: lead
risk: L3
review_level: L3
read_only: true
plan_version: 1
last_verified: 2026-12-23
verified_against: 8441f0d8e35a0860cfab076608a672add3b5bd9a
authoring:
  seat: Astra
  output_ref: astra-01/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/v1
  content_sha256: be91476f71891d45735f7f131016367ca610ca9a447979ad42d74eb6aee258a2
---

# Task book · PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD 双席返修独立复审：F1 无 estimate writable reviewer 绕过是否关闭及 F2 证据复核

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 8441f0d8e35a0860cfab076608a672add3b5bd9a
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, package.json, package-lock.json, .flow.json, gate.json, models.json, models.example.json, README.md, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md
- Risk: L3

### Required reading

- AGENTS.md (角色、写集、禁止与回执硬规则)
- skills/project-flow-auditor/SKILL.md (独立只读审计结论、证据、回执写法)
- docs/engineering/review/审查-PF-DUAL-SEAT-WORKFLOW-01-AUD-2026-12-23.md (F1 P1/F2 P2 原文、影响、lead 采纳)
- docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md (原 C1–C6 判据结论和 Finding 定位)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md (F1 无 estimate 复现路径；只作起点不是结论)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C5-tests-full-check.md (F2 日志命名/退出码问题及原测试/全量事实)
- docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json (原功能 C1–C6 与验收边界，只读)
- docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01.md (原功能任务书，只读)
- docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json (同 wave 返修合同与接受条件)
- docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md (同 wave 返修任务书)
- src/commands/run.ts (只读参照 main 的 runTask；实际被审版本以 D0/D2 为准)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-after.txt (F2 原始证据命名/缺显式退出码实例，勿改)

## Goals and non-goals

### Goal

对双席功能返修独立只读复审：核 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 的 F1（P1：无 estimate 的 auditor/reviewer + writable executor 绕过只读资格）是否由返修 D2 修复、F2 命令/退出码日志是否补清，并回归原已通过项。D2 与其 parent 在本草案中尚未存在：由 lead 在派审前从交付分支绑定并补齐 setup 字段。审计不调用真实模型/网络/宿主，不能以 builder 自报或旧报告当结论。

### Non-goals

- 不改实现/测试/原任务/原审计/旧证据；不替 lead 采纳，不自行 gate/merge/push/触发 C5/C6 或真实模型。
- 不重新开新功能范围：只验证 F1/F2 返修与原已通过项回归，不要求新 C3/C5/C6 评估；不带入旧 C3 报告。
- 不调用真实模型/网络/宿主；不动 D0/原始临时 fixture 或其它 worktree；临时夹具仅在 /private/tmp 自建，不读凭据。

## Work items

### C1. 复审基线、D2 绑定与只读边界。本审计起草时 main=8441f0d8e35a0860cfab076608a672add3b5bd9a（tree 2e069e62506cfabb5e96c748d175a571aae781f4）只证明合同落盘位置；D2/S2 必须由 lead 在派审前从交付分支绑定并填 setup/派审字段（不然 BLOCKED）。读回 D2 的 git show -s --format=%H %P %s 与 rev-parse D2^{tree}，确认 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 是 D2 祖先、原 D0/branch 未改并且 D2 所在工作树 HEAD=D2、tracked clean。固定审计 diff base 为 lead 绑定的 S2（setup commit），再对照 D0 读原 D0..D2 的返修增量；不得用 main 现有源码替代 D2。读回原审计 review/F1/F2 与同 wave REWORK、task/book 及构建/验证全部由自己读回。只读写本 AUD 证据/回执，不改 D0/D2/main/旧证据/源。若 D2/S2/工作树/权限缺任一不可读，记 BLOCKED 并列缺项。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C1-baseline-and-binding.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C1-baseline-and-binding.md

### C2. F1 核心关闭（独立复现前/后）。亲自在只读临时 fixture（真实临时 git repo、fake executor/models、无 estimate 的合法 auditor 和 reviewer task）完成：① 在 D0（或原 D0 的只读导出副本）复现旧错误：无 estimate + role 解析到 writable executor，dual-seat 能 completed exit0 且 writable reviewer 实际执行；记录实际结果和原命令（不可只抄旧 audit）。② 在 D2 同一 fixture 运行，reviewer 绝不能被启动、不得 completed；接受既有语义 failed/exit1/state.failed phase=reviewer/code=reviewer_readonly_gate（builder 可已执行，events 证 reviewer 0 次），或更早 preflight exit2 且无 state/无 reviewer；拒绝路径必须清楚稳定。③ 同样负例分别覆盖 role=auditor 与 role=reviewer（可用参数化）和 no-estimate 合法只读正向控制组（仍成功）。④ 不得把只有 estimate.primary/fallback 的旧负例当 F1 已关闭；必须无 estimate 场景。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C2-f1-closure.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C2-f1-closure.md

### C3. 共享修复范围、候选全集与其它调用者。读 D2 的 src/commands/run.ts 实际 diff：确认不是只在 dual-seat 特判，而是在共享 runTask 的最终候选解析处对 auditor/reviewer 的所有候选逐个校验 readOnly===true（覆盖 default role/profile、无 estimate legacy、estimate primary/fallback、混合候选池；在任何 ledger/attempt/spawn 之前）；检查 reason/error 被 dual-seat 稳定映射 reviewer_readonly_gate 且不吞错。复核所有直接 runTask 调用者：flow run 前景 no-estimate writable auditor/reviewer 必须拒绝且无 attempt/ledger/executor；flow model explain --dry-run 同类不得出现成功选择；dual-seat 已复验；flow dispatch 不执行进程；flow run --managed 不通过 runTask，本包不改，若发现同型缺口记入 Finding/未验证/后续建议而不是盲目扩修。还需证明：混合池里第一个只读、后续 writable 时也要先拒且不启动；原 estimate 负例和正常 readOnly 路径不退化。审计应自行写最小只读命令/读测试结果，不采信 builder 总结。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C3-shared-fix-callers.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C3-shared-fix-callers.md

### C4. 测试补丁与回归独立性。读 D2 的 tests/dual-seat.test.ts、tests/run.test.ts、tests/model-routing.test.ts、tests/routing-shadow.test.ts diff，核新测试覆盖 REWORK C4 的①–⑥且断言真实计数/无启动/状态与错误，而不是只断言字符串：无 estimate auditor/reviewer writable；readOnly 正向；混合候选与 writable fallback；直接 flow run；flow model explain；已有 estimate 负例。独立复跑定向 commands（至少 dual-seat/run/dispatch/role-view-wiring），确认 tests/pass/fail/counts/cwd/duration/exit。复验 builder 的“红→绿”：从 D0+新测试（只读临时副本）或可重验等价办法证明修复前负例真红、修复后绿；不得把旧 builder 自报或重建当历史时序证明；记录可重跑命令与真实结果。另须核 D2 对旧回归 tests/model-routing.test.ts、tests/routing-shadow.test.ts 的最小更新（原失败在 211/427/567 行附近）：只允许按新只读契约调整 writable auditor/reviewer 的 dry-run fixture/断言，或明确说明仅把 fixture 的 executor 改为 readOnly:true 以保留原策略断言；不得放宽只读门、删弱旧断言或改回旧语义，并判断这些改动确因本次门禁变更而预期触发。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C4-tests-redgreen.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C4-tests-redgreen.md

### C5. 全量回归、独占性与 F2 日志质量。独立执行 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts、npm run typecheck、npm run docs:check；npm run check 前按 OP-008 实际查看/记录没有其它 full check 或相关重负载并发；独占运行并记真实 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd、进程前后证据；失败/中断如实保留，不拿重跑成功抹去失败。npm run check 必须最终真实 exit 0；若仍因旧 fixture 或其它测试失败，不得给接受。三处旧测试按新只读契约最小更新属预期，须核原断言强度与只读门未被放宽。读 D2 新 evidence 的 manifest/日志：检查 F2 的日志现在有明确命令/cwd/exit_code/计数/时长/原件 sha，名称语义真实（无中间红叫green），历史失败/中断保留；对照原 audit F2 并独立复验至少一组命令原始输出与退出码，不用 builder 的“全绿”替代。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C5-regression-fullcheck-f2.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C5-regression-fullcheck-f2.md

### C6. 写集、回执、接受标准与三选一。在 D2 worktree 实跑 git -c core.quotePath=false diff --name-status --no-renames S2 D2（及对 D0 的增量核对），结果只能为 REWORK allowed：src/commands/run.ts、tests/dual-seat.test.ts、tests/run.test.ts、tests/model-routing.test.ts、tests/routing-shadow.test.ts、REWORK evidence/**、REWORK receipt；diff --check 0，无新依赖/符号链接/二进制/旧任务/旧审计/配置改动；D2 本地提交，不是 main 已合并。实跑 task validate、receipt-helper check、check-return --base=S2（或 lead 冻结的 setup base）与独立 check，逐条记真实 cwd/argv/exit/errors/warnings（CR-12 自指 warning 如实）。读 D2 回执十节、F1/F2 逐条回应、未验证、自决、经验；不能把 READY_FOR_REVIEW/DONE 当 ACCEPTED。只给 lead 三选一：ACCEPTED_WITH_LIMITATION 仅当 C1–C5 全 met、F1 在无 estimate 的 auditor/reviewer 与直接/dual seat 入口都关闭、无回归、F2 已解决、D2 diff 最小且只有原离线MVP边界未验证；仍有 F1 反例/该复现的缺口/测试遗漏=CHANGES_REQUESTED；D2 未绑定/不可读/工作树不可信=BLOCKED。任何 ACCEPTED_WITH_LIMITATION 必须写明只限离线功能返修，不是真实模型/网络/宿主验收、不是原 D0 已接受、不是 C3/C5/C6/B4。写独立性记录/前后 git status/只读证明。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C6-scope-receipt-verdict.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C6-scope-receipt-verdict.md

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 复审基线、D2 绑定与只读边界。本审计起草时 main=8441f0d8e35a0860cfab076608a672add3b5bd9a（tree 2e069e62506cfabb5e96c748d175a571aae781f4）只证明合同落盘位置；D2/S2 必须由 lead 在派审前从交付分支绑定并填 setup/派审字段（不然 BLOCKED）。读回 D2 的 git show -s --format=%H %P %s 与 rev-parse D2^{tree}，确认 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 是 D2 祖先、原 D0/branch 未改并且 D2 所在工作树 HEAD=D2、tracked clean。固定审计 diff base 为 lead 绑定的 S2（setup commit），再对照 D0 读原 D0..D2 的返修增量；不得用 main 现有源码替代 D2。读回原审计 review/F1/F2 与同 wave REWORK、task/book 及构建/验证全部由自己读回。只读写本 AUD 证据/回执，不改 D0/D2/main/旧证据/源。若 D2/S2/工作树/权限缺任一不可读，记 BLOCKED 并列缺项。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C1-baseline-and-binding.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C1-baseline-and-binding.md |
| C2 | F1 核心关闭（独立复现前/后）。亲自在只读临时 fixture（真实临时 git repo、fake executor/models、无 estimate 的合法 auditor 和 reviewer task）完成：① 在 D0（或原 D0 的只读导出副本）复现旧错误：无 estimate + role 解析到 writable executor，dual-seat 能 completed exit0 且 writable reviewer 实际执行；记录实际结果和原命令（不可只抄旧 audit）。② 在 D2 同一 fixture 运行，reviewer 绝不能被启动、不得 completed；接受既有语义 failed/exit1/state.failed phase=reviewer/code=reviewer_readonly_gate（builder 可已执行，events 证 reviewer 0 次），或更早 preflight exit2 且无 state/无 reviewer；拒绝路径必须清楚稳定。③ 同样负例分别覆盖 role=auditor 与 role=reviewer（可用参数化）和 no-estimate 合法只读正向控制组（仍成功）。④ 不得把只有 estimate.primary/fallback 的旧负例当 F1 已关闭；必须无 estimate 场景。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C2-f1-closure.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C2-f1-closure.md |
| C3 | 共享修复范围、候选全集与其它调用者。读 D2 的 src/commands/run.ts 实际 diff：确认不是只在 dual-seat 特判，而是在共享 runTask 的最终候选解析处对 auditor/reviewer 的所有候选逐个校验 readOnly===true（覆盖 default role/profile、无 estimate legacy、estimate primary/fallback、混合候选池；在任何 ledger/attempt/spawn 之前）；检查 reason/error 被 dual-seat 稳定映射 reviewer_readonly_gate 且不吞错。复核所有直接 runTask 调用者：flow run 前景 no-estimate writable auditor/reviewer 必须拒绝且无 attempt/ledger/executor；flow model explain --dry-run 同类不得出现成功选择；dual-seat 已复验；flow dispatch 不执行进程；flow run --managed 不通过 runTask，本包不改，若发现同型缺口记入 Finding/未验证/后续建议而不是盲目扩修。还需证明：混合池里第一个只读、后续 writable 时也要先拒且不启动；原 estimate 负例和正常 readOnly 路径不退化。审计应自行写最小只读命令/读测试结果，不采信 builder 总结。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C3-shared-fix-callers.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C3-shared-fix-callers.md |
| C4 | 测试补丁与回归独立性。读 D2 的 tests/dual-seat.test.ts、tests/run.test.ts、tests/model-routing.test.ts、tests/routing-shadow.test.ts diff，核新测试覆盖 REWORK C4 的①–⑥且断言真实计数/无启动/状态与错误，而不是只断言字符串：无 estimate auditor/reviewer writable；readOnly 正向；混合候选与 writable fallback；直接 flow run；flow model explain；已有 estimate 负例。独立复跑定向 commands（至少 dual-seat/run/dispatch/role-view-wiring），确认 tests/pass/fail/counts/cwd/duration/exit。复验 builder 的“红→绿”：从 D0+新测试（只读临时副本）或可重验等价办法证明修复前负例真红、修复后绿；不得把旧 builder 自报或重建当历史时序证明；记录可重跑命令与真实结果。另须核 D2 对旧回归 tests/model-routing.test.ts、tests/routing-shadow.test.ts 的最小更新（原失败在 211/427/567 行附近）：只允许按新只读契约调整 writable auditor/reviewer 的 dry-run fixture/断言，或明确说明仅把 fixture 的 executor 改为 readOnly:true 以保留原策略断言；不得放宽只读门、删弱旧断言或改回旧语义，并判断这些改动确因本次门禁变更而预期触发。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C4-tests-redgreen.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C4-tests-redgreen.md |
| C5 | 全量回归、独占性与 F2 日志质量。独立执行 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts、npm run typecheck、npm run docs:check；npm run check 前按 OP-008 实际查看/记录没有其它 full check 或相关重负载并发；独占运行并记真实 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd、进程前后证据；失败/中断如实保留，不拿重跑成功抹去失败。npm run check 必须最终真实 exit 0；若仍因旧 fixture 或其它测试失败，不得给接受。三处旧测试按新只读契约最小更新属预期，须核原断言强度与只读门未被放宽。读 D2 新 evidence 的 manifest/日志：检查 F2 的日志现在有明确命令/cwd/exit_code/计数/时长/原件 sha，名称语义真实（无中间红叫green），历史失败/中断保留；对照原 audit F2 并独立复验至少一组命令原始输出与退出码，不用 builder 的“全绿”替代。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C5-regression-fullcheck-f2.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C5-regression-fullcheck-f2.md |
| C6 | 写集、回执、接受标准与三选一。在 D2 worktree 实跑 git -c core.quotePath=false diff --name-status --no-renames S2 D2（及对 D0 的增量核对），结果只能为 REWORK allowed：src/commands/run.ts、tests/dual-seat.test.ts、tests/run.test.ts、tests/model-routing.test.ts、tests/routing-shadow.test.ts、REWORK evidence/**、REWORK receipt；diff --check 0，无新依赖/符号链接/二进制/旧任务/旧审计/配置改动；D2 本地提交，不是 main 已合并。实跑 task validate、receipt-helper check、check-return --base=S2（或 lead 冻结的 setup base）与独立 check，逐条记真实 cwd/argv/exit/errors/warnings（CR-12 自指 warning 如实）。读 D2 回执十节、F1/F2 逐条回应、未验证、自决、经验；不能把 READY_FOR_REVIEW/DONE 当 ACCEPTED。只给 lead 三选一：ACCEPTED_WITH_LIMITATION 仅当 C1–C5 全 met、F1 在无 estimate 的 auditor/reviewer 与直接/dual seat 入口都关闭、无回归、F2 已解决、D2 diff 最小且只有原离线MVP边界未验证；仍有 F1 反例/该复现的缺口/测试遗漏=CHANGES_REQUESTED；D2 未绑定/不可读/工作树不可信=BLOCKED。任何 ACCEPTED_WITH_LIMITATION 必须写明只限离线功能返修，不是真实模型/网络/宿主验收、不是原 D0 已接受、不是 C3/C5/C6/B4。写独立性记录/前后 git status/只读证明。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C6-scope-receipt-verdict.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C6-scope-receipt-verdict.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只写本 AUD 的 evidence 目录与回执。D0/D2、原审阅/证据、源/测试、main 全只读；不跑真实模型/网络/宿主，不改或清旧证据。
- Transactions and side effects: 复审只在 docs/...REWORK-01-AUD 写自己证据；临时 git/fake fixture 只放 /private/tmp 自建唯一目录；不修改 D0/D2/main 的 HEAD/工作树，不新建 branch/worktree，不运行真实模型。
- Idempotency and concurrency: 重复读/复跑不改被审状态；full check 若独立运行必须按 OP-008 独占并记录真实 exit/前后进程采样，之前中断不算通过。
- Rejection paths: D2/S2 未绑定/不可读/工作树非 clean=>BLOCKED 并列缺项；具体未修/回归=>CHANGES_REQUESTED 并逐条 Finding；只有 C1–C5全met且原判据均有证据才可 ACCEPTED_WITH_LIMITATION。
- Red lines: 不只读 builder 自报/旧结论；必须亲自复现 D0 F1 与 D2 负例；不修改 D0/D2、不得写无条件 ACCEPTED、不自称 lead 采纳；不把结论写进代码或 gate/merge。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 lesson suggest --include-kit --role=auditor --tag=只读 / 门禁 / 证据（exit0）：operator.state=ok、entries=12、kit.state=unavailable（通用目录不存在，未检索）。命中 OP-012（只读 tag）、OP-008（门禁 tag）、OP-006/012（证据 tag）。采 OP-008；OP-012/OP-006 不适用于本复审，拒绝；不能称三源无匹配。

### OP-008 (hit: operator; tag 门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 复审必须独立跑 full check 并核 builder 之前中断/重跑与独占证明，不能用相互重叠的绿。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=auditor --tag=门禁 --limit=5 --json

### Rejected

- OP-012: 预算 reserve/begin 生命周期；本复审无预算变更。
- OP-006: doc_impact 声明；不扩大本复审判据或改写说明。

## Document impact

- Note: 只新增本复审的证据和回执，不改实现/测试/原任务/评审/计划/账本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths；必须自己读 D2、实跑/读原始证据，不能照抄 builder 自报或旧审计结论。
- [ ] F1 必须用无 estimate auditor/reviewer + writable executor 亲自复现；必须证明 reviewer 绝未启动，不只是 exit nonzero 或测试字符串。
- [ ] 不得改 D0/原证据/D2 源码或历史；不把旧 D0 说成已接受；不把暂时无 estimate 或 DONE 当通过。
- [ ] full check 必须独占并有真实 exit；失败/中断保留，不能只展示绿。
- [ ] 结论三选一，不得写无条件 ACCEPTED；不得外扩成真实模型/网络、B4/C5/C6 或 E3/E4 验收。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 需按需记录 task validate / receipt-helper / check-return 真实 exit 与 errors/warnings；typecheck/docs:check/独占 full check 独立读回；缺的记未验证。
- Unit/integration: 实跑定向 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts 与 D2 负例 fixture；每条 C1–C6 记录 argv/cwd/exit/原件。
- Negative cases: 无 estimate auditor/reviewer + writable executor 在 D0 复现;D2 拒绝、reviewer 0 启动、不得 completed（或更早 exit2 无 state/无 reviewer）；直接 run/model explain 同类拒绝；坏输入 exit2 无栈。
- Unverified: 真实模型/网络/宿主、OS 沙箱、身份签名、并发多用户、真实预算；managed 非 runTask 路径不扩修；旧 D0 仍未接受；这些不得用本轮修复外推。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: medium
- Basis: 只读复复审：原 D0 F1 反例复现、D2 上同 fixture 验证修复、源码/测试对比、回归定向与独占全量；无真实模型。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否接受本独立复审的受限结论，并决定是否关闭返修 F1/F2？
- options: A（按证据采纳三选一）/ B（要求补证或再次返修）
- recommendation: 根据独立复验给出 ACCEPTED_WITH_LIMITATION/CHANGES_REQUESTED/BLOCKED；不得以 builder 自报替代。
- consequence: 只供 lead 采纳，不自动 gate/合并/真实模型，也不自动开启 C5/C6。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
