---
title: "PF-ROLEVIEW-WIRING-01 独立只读验收：普通 CLI/dispatch/run 的 role-view 接线、字节绑定与失败边界"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: auditor
owner: independent-auditor
reviewer: lead
risk: L3
review_level: L3
read_only: true
plan_version: 1
last_verified: 2026-12-23
verified_against: 17cee0b17958ed4e477fb8ae44dafb932cbd3807
authoring:
  seat: Astra
  output_ref: astra-01/PF-ROLEVIEW-WIRING-01-AUD/v1
  content_sha256: 02750d23c8d984e2f7910520331e6f5db95b08db213df4931e08f5baadba30db
---

# Task book · PF-ROLEVIEW-WIRING-01-AUD PF-ROLEVIEW-WIRING-01 独立只读验收：普通 CLI/dispatch/run 的 role-view 接线、字节绑定与失败边界

> 独立只读验收任务，不是返修任务。被审对象是 branch `pf-roleview-wiring-01` @ D=`f357a8ad4615012ccad65c690f12c99dbae53cd0`（唯一父 S=`17cee0b17958ed4e477fb8ae44dafb932cbd3807`），不是 main 的源码。builder 的 READY_FOR_REVIEW 回执与自述只作被审 claim，不是审席通过。结论三选一，仅供 lead，不自动改变任务状态或触发后续。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 17cee0b17958ed4e477fb8ae44dafb932cbd3807
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md, docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/**
- Forbidden paths: .git/**, .worktrees/**, .scratch/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/**, docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json, docs/engineering/tasks/任务书-PF-ROLEVIEW-WIRING-01.md, docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md, docs/engineering/tasks/PF-ROLEVIEW-WIRING-01-AUD.task.json, docs/engineering/tasks/任务书-PF-ROLEVIEW-WIRING-01-AUD.md, docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/**, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/**, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json
- Risk: L3

### Required reading

- AGENTS.md (角色、写集与硬规则)
- skills/project-flow-auditor/SKILL.md (审计结论、证据、回执与只读职责)
- docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json (原 B4 接线任务 C1–C6、allowed/forbidden 与 delivery)
- docs/engineering/tasks/任务书-PF-ROLEVIEW-WIRING-01.md (原 B4 接线正式任务书)
- docs/engineering/tasks/PF-TOKEN-02.task.json (已验收 role-view core 合同背景，不是重新审 core)
- docs/engineering/tasks/任务书-PF-TOKEN-02.md (已验收 role-view 任务书与工具语义)
- docs/engineering/review/审查-PF-SECONDWAVE-01-2026-12-22.md (PF-TOKEN-02 已验收结论与限制)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-functions-first.md (负责人功能优先与 B4 接线范围)
- docs/engineering/plans/next-phase-20261222/PLAN.md (下一阶段计划 B4 位置与状态)
- src/core/role-view.ts (已验收 compileRoleView/checkRoleView 纯核心，主仓基线参照)
- src/tools/role-view.ts (已验收独立 CLI 的参数、退出码和 JSON/输出语义)
- src/tools/exec-contract.ts (exec-contract compile 输入/输出与 sources 边界)
- src/commands/dispatch.ts (普通 dispatch 入口，被审行为以 D 为准)
- src/commands/run.ts (普通 run 入口与提示发送，被审行为以 D 为准)
- src/cli.ts (flow 参数路由与 help，被审行为以 D 为准)
- tests/role-view.test.ts (既有 role-view 核心/工具测试)
- tests/dispatch.test.ts (既有 dispatch 输出/兼容测试)
- tests/run.test.ts (既有 run 流程测试)

## Goals and non-goals

### Goal

对 B4 普通用户入口接线 PF-ROLEVIEW-WIRING-01 的已交付分支 D=f357a8ad4615012ccad65c690f12c99dbae53cd0（父 S=17cee0b17958ed4e477fb8ae44dafb932cbd3807）做独立只读验收：按原任务 C1–C6，亲自读 D 的源码/测试/回执/证据，在 D 只读 worktree 复跑角色视图 CLI、dispatch/run 的 opt-in 模式、合同/字节绑定与 fail-closed 边界，独立核默认 full 逐字节不变、role-view 原始字节确作为提示、写集/回执/独占全量；不把 builder 自报或 DONE 当通过。只写本 AUD 的证据与回执，不改 D/main；三选一结论交 lead。不得声称真实模型/网络已测，不宣称 B4 收口或 C6/C3/C5/E4 通过。

### Non-goals

- 不改实现/测试/任务包/旧证据，不以本审计返修代码或改 D；不把审阅写成实现。
- 不审/重做 PF-TOKEN-02 core、PF-CLI-LOOP-01、PF-PLANNER-INTAKE-01、R2、C5/C6/C3、真实模型/网络/宿主任一端。
- 不对 role-view 的实际省 token/费用/正确率/完成率做无依据的结论；本次不调用真模型。
- 不 commit/push/gate，不创建 worktree，不 checkout/reset/stash，不改 main。

## Work items

### C1. 基线、被审对象与只读边界。审阅起点以 lead 在 main 提交本 AUD task/book 的 setup baseline 为准（作者起草时 main=17cee0b17958ed4e477fb8ae44dafb932cbd3807，tree=8b991be34d5272ccbe86b4219918cc8a394eb2ba）；先读回 task/book、原 PF-ROLEVIEW-WIRING-01 task/book 的 C1–C6、回执与证据。固定被审对象是 branch pf-roleview-wiring-01 的 D=f357a8ad4615012ccad65c690f12c99dbae53cd0（唯一父 S=17cee0b17958ed4e477fb8ae44dafb932cbd3807，D tree=a1a958020d7d6a7617066bf09a4b77e7b20d445c），不是 main 的源码；在 .worktrees/pf-roleview-wiring-01 读回 HEAD=D、tracked clean，并核 git show -s --format=%H %P %s D。若 D、父关系或干净只读 worktree 不可得，记 BLOCKED 写缺项；不得用 main 基线源码替代 D，也不得新建/改造 worktree。PF-TOKEN-02 core 是已验收输入，本审计只验新增接线，不重审 core、E3/E4/R2 或 C5。阅读并记录本次实际 diff 12 个路径。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C1-baseline-and-scope.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C1-baseline-and-scope.md

### C2. flow role-view 普通 CLI 的真实行为与错误合同。读 D 的 src/commands/role-view.ts、src/cli.ts 新增入口与已验收 src/core/role-view.ts，确认不另造格式而调用 compileRoleView/checkRoleView；在 D 实际运行 flow help 与 flow role-view compile/check，覆盖 builder/auditor/reviewer/ops，成功 compile 输出与 core 视图原字节相等，check 自算完整字节、能拒 view 篡改/自报 hash 不可信。独立核：成功 exit0；语义拒绝（如不合法 contract/role）exit1；缺/未知 flag、文件读取失败、覆盖拒绝 exit2，无 stack；无 --force 不覆盖既有 --out，失败不留下部分 out，--json 有 schemaVersion/ok/command/role/contractSha256 及 compile 的 viewSha256、失败稳定 findings；help/usage 可见且说明不运行模型/网络/宿主。必须保存 argv/cwd/exit/关键 stdout 或实跑测试结果，不以 builder 自称代替。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C2-role-view-cli.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C2-role-view-cli.md

### C3. dispatch 的 role-view 选择、绑定与 full 兼容。读 D 的 src/commands/dispatch.ts 与 src/cli.ts；实跑验证仅接受 --prompt-format=full|role-view（默认 full），空值/未知值、full 下给 --exec-contract、role-view 缺合同等都在输入失败 exit2 无栈。role-view 必须调用已验收 compileRoleView(contractRaw, task.role)，返回/--out 的提示字节等于 view 原字节（不加标题/引号/换行/playbook），且 stdout 与 --out 二进制一致。独立负例：改 task/book 原字节或长度、改 task.id/plan_version/role、用无 book/旧任务或错合同，均须拒绝且不创建/覆盖 --out。必须证明绑定用的是当前捕获原始字节，不是只看 caller 自报或无校验。对 full（无新 flag）用同一 task/book 在 D 和由 S 只读导出到临时目录的基线实际比较 stdout/--out/stderr/exit/hash，确认旧行为逐字节不变且 full 不读/不需要 contract。核 D 没给普通 dispatch 添加 role-view 之外的变化。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C3-dispatch-binding.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C3-dispatch-binding.md

### C4. run 真正使用所选提示及失败边界。读 D 的 src/commands/run.ts 与 src/cli.ts；确认 role-view 经同一 dispatch 校验链并把与实际 --out 相同的 view 原字节送入执行器既有 stdin/传递机制（用 fake executor 捕获精确 stdin），不是只打印摘要或二次生成。独立复验 --dry-run 校验合同并给出可与 full 区分的预览、但零启动且不写 ledger/quota/agent-runs/run-evidence/其它文件；缺合同/绑定不符/compile 失败/坏模式在启动 executor、写任何运行账或 fallback 前 exit2。--managed 带显式 --prompt-format 或 --exec-contract（含 full）必须在接收 job 前 exit2、无 job 被接受、说明不支持；不得改无新参数 foreground/managed/预算路径。检查用实例：若 role-view 错合同但给了预算/evidence flags，仍须没有 ledger/attempt/evidence 写入；不调用真实模型/网络。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C4-run-use-boundaries.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C4-run-use-boundaries.md

### C5. 离线测试质量、红绿与独占全量。读 D 的 tests/role-view-wiring.test.ts 全部用例，确认覆盖原 C1–C6：help 可发现、compile/check 成功/语义拒绝/参数错/乱码/覆盖不留残、check 拒篡改、dispatch full 旧字节、role-view prompt 与 compileRoleView 字节相等、各类合同绑定拒绝、full+contract 拒、run fake stdin、缺合同/不匹配无 attempt/无 ledger、dry-run 零启动、managed 无接收、默认 run 无回归。实跑 node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts、npm run typecheck、npm run docs:check，记真实 exit/counts/duration/cwd。读 C5 证据/日志评估 builder 的“先红→后绿”：可查最终测试在 S 无实现时失败的具体输出，但不得把事后重建当历史时序证明。full check 按 OP-008 核独占/重复进程并真实运行；若不能证独占不得写绿色，记未验证及影响。builder 自报两次全量中一次 tests/eval-matrix.test.ts 的 timeout 用例 7!==8 后重跑 2470/2470 绿：必须核对原始失败/重跑记录和进程证据，判断是既有计时波动还是本次回归，并做定向复核；不能只标“波动”或无条件接受重跑绿，也不能隐瞒失败试次。若仍复现或根因未明，如实记 Finding/未验证及其对 C5 的影响。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C5-tests-and-full-check.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C5-tests-and-full-check.md

### C6. 写集、回执、检查与三选一结论。在 D worktree 独立运行 git -c core.quotePath=false diff --name-status --no-renames 17cee0b17958ed4e477fb8ae44dafb932cbd3807 f357a8ad4615012ccad65c690f12c99dbae53cd0，核恰好 12 个新增/修改且都在原 allowed_paths，未改 core/工具/旧任务/旧证据/其它模块；git diff --check 17cee0b17958ed4e477fb8ae44dafb932cbd3807 f357a8ad4615012ccad65c690f12c99dbae53cd0 exit0，无新增依赖/符号链接/二进制；核 D 单父 S。核对/落地：从 D worktree 实跑 node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --json，node src/tools/receipt-helper.ts check --task=... --receipt=... --json，node src/cli.ts check-return --task=... --receipt=... --base=17cee0b17958ed4e477fb8ae44dafb932cbd3807 --json；逐条记 cwd/argv/exit/errors/warnings。builder 的 CR-12 回执自指 warning 必须独立确认真实存在、非 error，不得写成零告警。读 D 回执 frontmatter status=READY_FOR_REVIEW、十节/所有声明及原始日志，用自己的读回对齐 builder 数字。最终只写本 AUD 的 evidence 与 docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md，按 output_schema 14 节、Review conclusion 首行严格三选一 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED，并含 ## Findings、## 独立性记录（只读/写入范围/审前审后 main 与 D 工作树状态）。只有原 C1–C6 均有独立证据且余下仅范围外限制才可 LIMITATION；不得无条件 ACCEPTED。结论仅指 role-view 接线与离线功能，不写成真实模型/网络已测、B4 收口、C6/C3/C5/E4 通过或 gate；不自行改 D/main 或提前触发后续。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C6-scope-receipt-verdict.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C6-scope-receipt-verdict.md

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线、被审对象与只读边界。审阅起点以 lead 在 main 提交本 AUD task/book 的 setup baseline 为准（作者起草时 main=17cee0b17958ed4e477fb8ae44dafb932cbd3807，tree=8b991be34d5272ccbe86b4219918cc8a394eb2ba）；先读回 task/book、原 PF-ROLEVIEW-WIRING-01 task/book 的 C1–C6、回执与证据。固定被审对象是 branch pf-roleview-wiring-01 的 D=f357a8ad4615012ccad65c690f12c99dbae53cd0（唯一父 S=17cee0b17958ed4e477fb8ae44dafb932cbd3807，D tree=a1a958020d7d6a7617066bf09a4b77e7b20d445c），不是 main 的源码；在 .worktrees/pf-roleview-wiring-01 读回 HEAD=D、tracked clean，并核 git show -s --format=%H %P %s D。若 D、父关系或干净只读 worktree 不可得，记 BLOCKED 写缺项；不得用 main 基线源码替代 D，也不得新建/改造 worktree。PF-TOKEN-02 core 是已验收输入，本审计只验新增接线，不重审 core、E3/E4/R2 或 C5。阅读并记录本次实际 diff 12 个路径。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C1-baseline-and-scope.md。 | `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C1-baseline-and-scope.md` |
| C2 | flow role-view 普通 CLI 的真实行为与错误合同。读 D 的 src/commands/role-view.ts、src/cli.ts 新增入口与已验收 src/core/role-view.ts，确认不另造格式而调用 compileRoleView/checkRoleView；在 D 实际运行 flow help 与 flow role-view compile/check，覆盖 builder/auditor/reviewer/ops，成功 compile 输出与 core 视图原字节相等，check 自算完整字节、能拒 view 篡改/自报 hash 不可信。独立核：成功 exit0；语义拒绝（如不合法 contract/role）exit1；缺/未知 flag、文件读取失败、覆盖拒绝 exit2，无 stack；无 --force 不覆盖既有 --out，失败不留下部分 out，--json 有 schemaVersion/ok/command/role/contractSha256 及 compile 的 viewSha256、失败稳定 findings；help/usage 可见且说明不运行模型/网络/宿主。必须保存 argv/cwd/exit/关键 stdout 或实跑测试结果，不以 builder 自称代替。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C2-role-view-cli.md。 | `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C2-role-view-cli.md` |
| C3 | dispatch 的 role-view 选择、绑定与 full 兼容。读 D 的 src/commands/dispatch.ts 与 src/cli.ts；实跑验证仅接受 --prompt-format=full\|role-view（默认 full），空值/未知值、full 下给 --exec-contract、role-view 缺合同等都在输入失败 exit2 无栈。role-view 必须调用已验收 compileRoleView(contractRaw, task.role)，返回/--out 的提示字节等于 view 原字节（不加标题/引号/换行/playbook），且 stdout 与 --out 二进制一致。独立负例：改 task/book 原字节或长度、改 task.id/plan_version/role、用无 book/旧任务或错合同，均须拒绝且不创建/覆盖 --out。必须证明绑定用的是当前捕获原始字节，不是只看 caller 自报或无校验。对 full（无新 flag）用同一 task/book 在 D 和由 S 只读导出到临时目录的基线实际比较 stdout/--out/stderr/exit/hash，确认旧行为逐字节不变且 full 不读/不需要 contract。核 D 没给普通 dispatch 添加 role-view 之外的变化。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C3-dispatch-binding.md。 | `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C3-dispatch-binding.md` |
| C4 | run 真正使用所选提示及失败边界。读 D 的 src/commands/run.ts 与 src/cli.ts；确认 role-view 经同一 dispatch 校验链并把与实际 --out 相同的 view 原字节送入执行器既有 stdin/传递机制（用 fake executor 捕获精确 stdin），不是只打印摘要或二次生成。独立复验 --dry-run 校验合同并给出可与 full 区分的预览、但零启动且不写 ledger/quota/agent-runs/run-evidence/其它文件；缺合同/绑定不符/compile 失败/坏模式在启动 executor、写任何运行账或 fallback 前 exit2。--managed 带显式 --prompt-format 或 --exec-contract（含 full）必须在接收 job 前 exit2、无 job 被接受、说明不支持；不得改无新参数 foreground/managed/预算路径。检查用实例：若 role-view 错合同但给了预算/evidence flags，仍须没有 ledger/attempt/evidence 写入；不调用真实模型/网络。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C4-run-use-boundaries.md。 | `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C4-run-use-boundaries.md` |
| C5 | 离线测试质量、红绿与独占全量。读 D 的 tests/role-view-wiring.test.ts 全部用例，确认覆盖原 C1–C6：help 可发现、compile/check 成功/语义拒绝/参数错/乱码/覆盖不留残、check 拒篡改、dispatch full 旧字节、role-view prompt 与 compileRoleView 字节相等、各类合同绑定拒绝、full+contract 拒、run fake stdin、缺合同/不匹配无 attempt/无 ledger、dry-run 零启动、managed 无接收、默认 run 无回归。实跑 node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts、npm run typecheck、npm run docs:check，记真实 exit/counts/duration/cwd。读 C5 证据/日志评估 builder 的“先红→后绿”：可查最终测试在 S 无实现时失败的具体输出，但不得把事后重建当历史时序证明。full check 按 OP-008 核独占/重复进程并真实运行；若不能证独占不得写绿色，记未验证及影响。builder 自报两次全量中一次 tests/eval-matrix.test.ts 的 timeout 用例 7!==8 后重跑 2470/2470 绿：必须核对原始失败/重跑记录和进程证据，判断是既有计时波动还是本次回归，并做定向复核；不能只标“波动”或无条件接受重跑绿，也不能隐瞒失败试次。若仍复现或根因未明，如实记 Finding/未验证及其对 C5 的影响。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C5-tests-and-full-check.md。 | `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C5-tests-and-full-check.md` |
| C6 | 写集、回执、检查与三选一结论。在 D worktree 独立运行 git -c core.quotePath=false diff --name-status --no-renames 17cee0b17958ed4e477fb8ae44dafb932cbd3807 f357a8ad4615012ccad65c690f12c99dbae53cd0，核恰好 12 个新增/修改且都在原 allowed_paths，未改 core/工具/旧任务/旧证据/其它模块；git diff --check 17cee0b17958ed4e477fb8ae44dafb932cbd3807 f357a8ad4615012ccad65c690f12c99dbae53cd0 exit0，无新增依赖/符号链接/二进制；核 D 单父 S。核对/落地：从 D worktree 实跑 node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --json，node src/tools/receipt-helper.ts check --task=... --receipt=... --json，node src/cli.ts check-return --task=... --receipt=... --base=17cee0b17958ed4e477fb8ae44dafb932cbd3807 --json；逐条记 cwd/argv/exit/errors/warnings。builder 的 CR-12 回执自指 warning 必须独立确认真实存在、非 error，不得写成零告警。读 D 回执 frontmatter status=READY_FOR_REVIEW、十节/所有声明及原始日志，用自己的读回对齐 builder 数字。最终只写本 AUD 的 evidence 与 docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md，按 output_schema 14 节、Review conclusion 首行严格三选一 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED，并含 ## Findings、## 独立性记录（只读/写入范围/审前审后 main 与 D 工作树状态）。只有原 C1–C6 均有独立证据且余下仅范围外限制才可 LIMITATION；不得无条件 ACCEPTED。结论仅指 role-view 接线与离线功能，不写成真实模型/网络已测、B4 收口、C6/C3/C5/E4 通过或 gate；不自行改 D/main 或提前触发后续。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C6-scope-receipt-verdict.md。 | `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C6-scope-receipt-verdict.md` |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审 D 与父 S 的差异并写本 AUD 的 evidence/回执；D 的 .worktrees/pf-roleview-wiring-01 与 main 的全部源码/测试/旧证据/任务/配置保持只读。
- Transactions and side effects: 不改任何被审文件；临时夹具仅 /private/tmp 自建唯一目录用后清理；不写 ledger/预算、不 commit/push/gate。
- Idempotency and concurrency: 审计为只读复验；可重复的检测必须同输入同输出；全量 check 按 OP-008 独占，不并行再跑别的全量，失败先核进程。
- Rejection paths: 缺 D/父/干净只读 worktree 或不可读记 BLOCKED；无效输入 exit2 无 stack 且不写 out；拒绝不能靠重跑/改 fixture。builder 的 timeout 波动及重跑绿必须保留并独立判断。
- Red lines: 只写本 AUD 的 evidence/回执；不改实现/测试/原任务/旧证据；不调真实模型/网络/宿主或 R2/C5；结论不得写 B4 收口或真实模型已测；严格三选一，不自动 gate/触发。

## Experience

### Search record

2026-12-23 本次在项目 cwd 只读 lesson suggest --include-kit --role=auditor --tag=兼容/测试/门禁 --limit=5 --json：exit0，operator.state=ok、entries=12；命中 OP-002、OP-003、OP-008、OP-009、OP-012、L-001；project 无其它命中，kit.state=unavailable（目录不存在，未检索，不能称无匹配）。仅借用检查思路，不改原 C1–C6。

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 本审计必须验默认 full 的 stdout/stderr/exit/文件字节不变，不能只比较“成功”。
- Evidence: operator ledger OP-002；2026-12-23 lesson suggest --include-kit --role=auditor --tag=兼容 --limit=5 --json

### OP-008 (hit: operator; tag 测试/门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 审计要独立实跑 full check 且核对 builder 的 timeout 波动重跑，必须记录独占/进程证据与每次真实结果。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=auditor --tag=门禁 --limit=5 --json

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 必须用同一合同/task/book 对 role-view CLI、dispatch、run 三入口比字节/错误一致性，不能只看各入口自说通过。
- Evidence: project ledger L-001；2026-12-23 lesson suggest --include-kit --role=auditor --tag=测试 --limit=5 --json

### Rejected

- OP-003: git hooks/worktree 安装路径经验；本审计不安装 hook。
- OP-009: 证据封存 manifest/lock；本审计不重写 run-evidence/manifest。
- OP-012: 预算 reserve/begin 生命周期经验；本审计无真实预算/调用，不新增此判据。

## Document impact

- Note: 只新增本独立审计的 evidence 和回执，不改实现、测试、原任务/书/回执/证据或其它文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths：docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md 与 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/**；D/.worktrees 与 main 源码、测试、旧任务、旧证据、配置、模型/预算均为只读。
- [ ] 必须自己读源码/实跑命令并记录真实 exit/stdout/stderr/cwd；不得抄 builder 声明、旧红绿或 DONE 当独立证据，退出码不得被管道吞。
- [ ] 只读临时复验仅可在 /private/tmp 自建唯一目录并清理，不把临时目录写进仓库；不得改 fixture、旧证据、测试命令或 gate 配置让检查变绿。
- [ ] full check 必须核 OP-008 独占；不能证独占就不写绿色。失败/波动仍须保留并解释，不能只展示成功重跑。
- [ ] 结论严格三选一，不写真实模型/网络已测/B4 收口/C6/C3/C5/E4 通过；不 commit/push/gate/触发后续。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 在 D worktree 实跑 git diff --name-status/--check S D、task validate、receipt-helper check、check-return --base=S --json；独立记录 cwd/argv/exit/errors/warnings。builder 自报的 CR-12 自指 warning 要核实而非抹平。
- Unit/integration: 实跑 node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts、npm run typecheck、npm run docs:check、独占 npm run check；并亲自用临时合同/task/book 调 role-view CLI/dispatch/run fake executor，记录命令、exit、字节 hash 与原始输出。
- Negative cases: 缺/未知 flag、空/未知 prompt-format、full+contract、role-view 缺合同、task/book/id/plan_version/role 绑定失配、坏合同、覆盖失败、--managed 不接受 job；均验 exit2、无 stack、无 out/attempt/ledger/job 副作用。
- Unverified: 真实模型/网络/宿主/供应商和真实费用不在本审计范围；其它 OS/外壳、真实外部 executor 依赖不在离线证明内。未重演的历史红态与无法独占的 full run 如实列未验证，不当通过。

## 派单预算

- Effective minutes: 120
- Extension minutes: 60
- Source: package
- Confidence: medium
- Basis: 只读审 D=f357a8ad 对父 17cee0b 的 12 路径接线；亲自读 D 源码/证据/回执，临时目录复验 role-view CLI、dispatch/run fake executor、字节绑定、默认回归、独占 full check 与回执门。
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
- question: 是否接受本独立只读审计的受限结论并进入 lead 采纳/后续功能决策？
- options: （A）采纳可复核的审席结论；（B）要求审席补证或重新审计。
- recommendation: A：按 C1–C6 与 Findings 的独立证据作决定；不接受把 builder 自述、DONE 或失败重跑绿当审席通过。
- consequence: 审计仍只给建议，不自动 gate/触发后续；真实模型/网络与 B4 收口不在本审计证明范围。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

