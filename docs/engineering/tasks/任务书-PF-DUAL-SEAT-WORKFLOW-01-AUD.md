---
title: "PF-DUAL-SEAT-WORKFLOW-01 独立只读验收：双席编排、隔离交接、状态与证据边界"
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
verified_against: ab1b87087837b06501fe323f6a2ffdcd9870467a
authoring:
  seat: Astra
  output_ref: astra-01/PF-DUAL-SEAT-WORKFLOW-01-AUD/v1
  content_sha256: c3aaf0f664842b5031025e817468b814e1c84747df387dd788d02c40fa862403
---

# Task book · PF-DUAL-SEAT-WORKFLOW-01-AUD PF-DUAL-SEAT-WORKFLOW-01 独立只读验收：双席编排、隔离交接、状态与证据边界

> 独立只读验收任务，不是返修任务。被审 D 与父 S 只读；builder 自报不是结论。三选一结论仅供 lead，不自动改变任务状态或触发后续。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: ab1b87087837b06501fe323f6a2ffdcd9870467a
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**, docs/engineering/tasks/PF-ROLEVIEW-WIRING-01-AUD.task.json, docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/**, models.json, models.example.json, package.json, package-lock.json
- Risk: L3

### Required reading

- AGENTS.md (角色、只读边界与硬规则)
- skills/project-flow-auditor/SKILL.md (审计结论/证据/回执格式和只读职责)
- docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json (原 PF-DUAL-SEAT-WORKFLOW-01 的 C1–C6、allowed/forbidden、delivery)
- docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01.md (原双席功能任务书)
- docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json (近期已验收的 role-view 接线合同与兼容边界，供理解 runTask 相关契约，不是本任务判据)
- docs/engineering/tasks/任务书-PF-ROLEVIEW-WIRING-01.md (近期正式任务书格式参照)
- docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md (已验收前一项 delivery receipt 的格式与限制参照)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-functions-first.md (负责人功能优先与双席功能化方向)
- docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2-AUD.task.json (近期限定审计包格式参照，不是双席判据)
- src/commands/run.ts (当前已验收 runTask 的调用、成功条件、只读 gate 与结果形状)
- src/commands/dispatch.ts (现有角色 prompt/dispatch 行为参照)
- src/commands/check-return.ts (现有 check-return 语义参照)
- src/tools/receipt-helper.ts (回执 helper 只读检查参照)
- src/core/receipt-helper.ts (回执格式检查参照)
- src/cli.ts (main 基线入口；被审行为以 D 版本为准，不改文件)

## Goals and non-goals

### Goal

对已交付的双席复核工作流 MVP PF-DUAL-SEAT-WORKFLOW-01（branch pf-dual-seat-workflow-01 @ D=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc，唯一父 S=ab1b87087837b06501fe323f6a2ffdcd9870467a）做独立只读验收：在 D vs S 的真实 diff 上逐条核原任务 C1–C6，亲自读源码/帮助并运行临时 git clone+fake executor+临时 state-dir 的真实离线复验，覆盖普通入口/plan 合同、预检与只读隔离/交接、runTask 真实复用与顺序状态、两席身份/usage/结果/证据可核、测试红绿/独占全量、写集与回执；不能把 builder 的 READY_FOR_REVIEW 或自述当通过。只写本 AUD 的证据与回执，不改 D/main/旧证据；不调用真实模型/网络/宿主，不误称 C3旧报告或 B4/C5/C6 验收通过。

### Non-goals

- 不改实现/测试/原任务/旧证据或 D 的任一字節；不返修代码/不创建实现测试。
- 不调用真实模型/网络/宿主，不重做旧 C3 报告，不涉及 C5/C6/E4/R2/B4 验收或后续功能。
- 不 commit/push/gate/merge，不建/改 worktree、不 checkout/reset/stash/修改 D 工作树。

## Work items

### C1. 原 C1（入口、plan 合同、旧行为不变）与独立审阅基线：固定被审对象是 branch pf-dual-seat-workflow-01 @ D=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc（唯一父 S=ab1b87087837b06501fe323f6a2ffdcd9870467a，D tree=f35d86cad16dd64ee7ecd7a7d16488dd4a574fcc），不是 main；.worktrees/pf-dual-seat-workflow-01 必须 HEAD=D、tracked clean。读 D 回执与实际 diff，读原任务 C1–C6、任务书与当前帮助/源码。亲自在 D 或只读等价副本实跑 flow help / flow help dual-seat / flow dual-seat --help 与 plan 负例，核普通入口为 flow dual-seat run/status，plan 必须严格 schemaVersion=1、kind=project-flow-dual-seat-plan、workflowId、40位小写baseSha、builder/reviewer 各自 seatId/workdir/taskPath/bookPath；所有路径绝对、task/book 存在普通文件、seatId 非空互异；缺/多/未知字段、类型错、非法 sha、坏 JSON、未知子命令/flag 须 exit2 无 stack 且任何状态/进程写前失败。核 --models 原样到 runTask（省略跟随默认）、--dry-run 只读预览无 state/ledger/executor、status 只读且不存在/坏 state 退出2。核 --json 至少 schemaVersion:1, ok, command, workflowId, status, statePath, 两席摘要；错误 ok:false 带稳定 error.code/message 无 stack。旧命令/旧默认行为不得变（对同输入的旧 flow task validate、dispatch/run 默认与 role-view 可选路径、check-return 做只读对比；除帮助增加新子命令外，不因新入口改变旧输出/exit）。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C1-baseline-entry-plan.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C1-baseline-entry-plan.md

### C2. 原 C2（预检、独立工作区与交接边界）。读 D 的 src/core/dual-seat.ts、src/commands/dual-seat.ts、src/cli.ts；用自建临时真实 git repo/临时 task-book（不碰真实项目）独立复验：baseSha 合法；builder.workdir 存在、为普通目录 git clone/repo、realpath 独立、HEAD=baseSha、tracked+untracked clean；reviewer.workdir 必须不存在且父目录存在；两 workdir 不重叠互不包含；state-dir 不存在且不在 workdir 内；builder task role=builder；reviewer task role=auditor|reviewer；taskId 不同；缺文件/脏/错 HEAD/已存在 reviewer dir 等应 exit2 无 state 无进程。核 builder 成功必须来自现有 runTask ok=true、delivered=true、checkReturn.exitCode=0，且随后亲自验 builder 干净、HEAD=D≠baseSha、D 是 baseSha 后代；对 builder 未交付、未 commit、commit 后脏工作区等负例必须 failed 且 reviewer 一次也没启动。核 reviewer 工作区只由本地 git 从 builder 仓库 clone 得到（无网络、无链接/symlink、独立 common-dir）、HEAD=D 且包含改动；reviewer 被现有只读 executor gate 约束（writable executor 拒绝且未执行）。核 baseline 保护：记录受保护文件 sha256；reviewer 后仅允许其 task 的 evidence/receipt 普通文件新增/修改；若改源码/测试/配置/其它路径/删文件/未预期新增/改 builder workdir|结果/改 HEAD 等，必须 failed 且稳定 code，builder workdir HEAD/文件在 reviewer 前后 hash 不变。注意 symlink/路径穿越/指向自身等边界，不能只信测试自述。检查 help/receipt 是否如实说隔离是路径/进程/角色能力层、非 OS 恶意沙箱。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md

### C3. 原 C3（顺序编排、状态与错误语义）。亲自读 D 的 src/commands/dual-seat.ts 及 runTask 调用点，确认实际复用已验收 runTask 的同一成功路径（角色提示、task/book 校验、executor、receipt 检查、check-return；不得自写简化代理或绕过 check-return）；每席只调用 runTask 一次，先 builder 后 reviewer；builder 未成功/交接失败绝不调用 reviewer（用 fake executor 计数或进程记录证明，不只读代码）。核状态至少 builder_running→reviewer_running→completed|failed 持久化到 state-dir/state.json，状态文件每次原子替换（读实现写盘/rename，在 fake executor 持续观察读到的 JSON 合法且状态顺序正确）；failed 为终态，记 phase、稳定 code、message，不自动重试/回滚/删 clone/删 state。核退出码：completed=0；运行失败（builder未交付、clone/边界失败、reviewer失败/越界、结论非法等）=1 且 state.failed；输入/冲突/state-dir已存在=2 且不写状态、不启动进程；同一 state-dir 重跑被拒且旧 state 字节不变；status 只读不改。核 reviewer 的 receipt 被解析出 ## Review conclusion 首行或下一行合法三选一 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED；任一合法结论（包括 CHANGES_REQUESTED/BLOCKED）都算复核闭环完成，不得自动重试或当作 lead 接受；缺/非法结论必须 failed。对 receipt 自述的“status 对 failed 状态 exit0”等自决按原合同评估：原 C3 只对 run 的退出码作规定，不凭空为 status 增加与合同相反的要求，但须报告其语义与可复核性。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C3-orchestration-state.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C3-orchestration-state.md

### C4. 原 C4（两席身份、会话、用量、证据分别可核）。在自建临时双席成功/失败例中独立读回 state-dir/state.json、builder-result.json、reviewer-result.json 与两个 receipt：每席结果文件是相应 runTask 的真实完整序列化 RunResult（检查字段/runId/profile/model/attempts/usageSummary/receipt/checkReturn 等与调用返回值/原始 receipt 一致，不得交叉复制、编造或截断替代）；resultSha256 与实际文件 sha 一致、receiptPath/sha256 一致。state 至少分别含 seatId、role、taskId、runId、profile、model（缺则 null+unknown，不造）、attempts、usageSummary（取真实值；无 usage 必须 null/unknown 不得填0）、receiptPath/sha256、resultSha256、startedAt/endedAt、隔离目录 realpath；两 runId 存在且不同；两 taskId/role/receipt 不同；分别记录 builder 结果 commit D、reviewerBaseHead 与 reviewHead=D，两个 git common-dir 独立。若有 runEvidence，原样保留 sessionId/invocationId不得伪造；缺只能把 runId 当 logical session ref 并标 source；不能称官方账单/真实模型验收。独立比较 reviewer 全过程前后 builder workdir HEAD/文件、builder result/receipt 的 sha 一致；缺 usage 的场景不填0。可另用 fixture 检查不能通过 state 摘要伪造而非来自结果。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C4-identities-usage-evidence.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C4-identities-usage-evidence.md

### C5. 原 C5（离线测试、红绿与整体回归）。读 D 的 tests/dual-seat.test.ts 全部用例并独立复跑，确认至少16个独立测试实质覆盖原C5：help/unknown flag/坏plan/非法字段 exit2无状态无进程；成功两fake席；reviewer clone看到D改动；realpath/common-dir独立；state-dir重跑拒绝；角色/同seatId/缺文件/脏workdir/错HEAD/已存在reviewer.workdir；builder失败/未commit/不clean不启reviewer；writable reviewer被read-only gate拒且不执行；reviewer越界/改源码failed稳定code；非法/缺结论failed；合法CHANGES_REQUESTED/BLOCKED completed0；dry-run零写零进程；status只读；缺usage不填0、两runId不同独立记录；--models透传。独立实跑 node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts、npm run typecheck、npm run docs:check，并尽量在独占条件下实跑 npm run check（先按 OP-008 查是否有其它 full check/相关长任务；记录 cwd/argv/exit/计数/duration 与进程证据；不能证独占或中断则不称通过，记未验证/影响）。独立读 red-before、green-after、green-attempt-1..5、npm-run-check-interrupted 与 process-sampling：builder自报红25 fail→green26 pass、多次green/一次被打断全量；不能补造历史或把最终绿灯当所有历史都通过。核实红态对应实现前可复现失败、green计数真实、early interrupted不算pass、为什么多次green及是否还有未解释失败；若最终 full check 未通过/独占不成立/计数与日志不符，如实转 C5 Finding。不得调真实模型/网络/宿主。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C5-tests-full-check.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C5-tests-full-check.md

### C6. 原 C6（写集、回执、检查、独立结论）。在 D worktree 独立运行 git -c core.quotePath=false diff --name-status --no-renames ab1b87087837b06501fe323f6a2ffdcd9870467a 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc，核恰好23个新增/修改且全属 allowed_paths（src/core/dual-seat.ts新、src/commands/dual-seat.ts新、src/cli.ts、tests/dual-seat.test.ts新、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**、交付-PF-DUAL-SEAT-WORKFLOW-01.md）；核 git diff --check ab1b87087837b06501fe323f6a2ffdcd9870467a 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc exit0、无新依赖/符号链接/二进制、不改旧任务/评审/账本/计划/配置或 run/dispatch/check-return/role-view/loop/planner/budget/evidence；src/cli.ts仅新增注册/帮助及必要入口。核 D 唯一父S；实跑 node src/cli.ts task validate ... --json、receipt-helper check、check-return --task=... --receipt=... --base=ab1b87087837b06501fe323f6a2ffdcd9870467a --json（在D worktree/只读或临时设置，记cwd/argv/exit/errors/warnings），读回回执 READY_FOR_REVIEW（不是ACCEPTED）、十节、未验证/自决/需人工复核/经验。逐条C1–C6 met/not met/unverified 与 Finding 一致。只允许写本 AUD 的 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md 与 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**；不得改 D/main 源/测试/旧证据/旧任务或其它 AUD；汇总结论只供 lead，不自行 gate、不触发后续，不得写真实模型/网络已测、B4收口、C5/C6通过。结论严格三选一，### Review conclusion 首行或下一行必须恰为 ACCEPTED_WITH_LIMITATION —— <理由> / CHANGES_REQUESTED —— <理由> / BLOCKED —— <理由>，不得无条件 ACCEPTED；全原C1–C6有独立证据且只剩范围内限制才可 ACCEPTED_WITH_LIMITATION。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C6-scope-receipt-verdict.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C6-scope-receipt-verdict.md

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 原 C1（入口、plan 合同、旧行为不变）与独立审阅基线：固定被审对象是 branch pf-dual-seat-workflow-01 @ D=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc（唯一父 S=ab1b87087837b06501fe323f6a2ffdcd9870467a，D tree=f35d86cad16dd64ee7ecd7a7d16488dd4a574fcc），不是 main；.worktrees/pf-dual-seat-workflow-01 必须 HEAD=D、tracked clean。读 D 回执与实际 diff，读原任务 C1–C6、任务书与当前帮助/源码。亲自在 D 或只读等价副本实跑 flow help / flow help dual-seat / flow dual-seat --help 与 plan 负例，核普通入口为 flow dual-seat run/status，plan 必须严格 schemaVersion=1、kind=project-flow-dual-seat-plan、workflowId、40位小写baseSha、builder/reviewer 各自 seatId/workdir/taskPath/bookPath；所有路径绝对、task/book 存在普通文件、seatId 非空互异；缺/多/未知字段、类型错、非法 sha、坏 JSON、未知子命令/flag 须 exit2 无 stack 且任何状态/进程写前失败。核 --models 原样到 runTask（省略跟随默认）、--dry-run 只读预览无 state/ledger/executor、status 只读且不存在/坏 state 退出2。核 --json 至少 schemaVersion:1, ok, command, workflowId, status, statePath, 两席摘要；错误 ok:false 带稳定 error.code/message 无 stack。旧命令/旧默认行为不得变（对同输入的旧 flow task validate、dispatch/run 默认与 role-view 可选路径、check-return 做只读对比；除帮助增加新子命令外，不因新入口改变旧输出/exit）。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C1-baseline-entry-plan.md。 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C1-baseline-entry-plan.md |
| C2 | 原 C2（预检、独立工作区与交接边界）。读 D 的 src/core/dual-seat.ts、src/commands/dual-seat.ts、src/cli.ts；用自建临时真实 git repo/临时 task-book（不碰真实项目）独立复验：baseSha 合法；builder.workdir 存在、为普通目录 git clone/repo、realpath 独立、HEAD=baseSha、tracked+untracked clean；reviewer.workdir 必须不存在且父目录存在；两 workdir 不重叠互不包含；state-dir 不存在且不在 workdir 内；builder task role=builder；reviewer task role=auditor\|reviewer；taskId 不同；缺文件/脏/错 HEAD/已存在 reviewer dir 等应 exit2 无 state 无进程。核 builder 成功必须来自现有 runTask ok=true、delivered=true、checkReturn.exitCode=0，且随后亲自验 builder 干净、HEAD=D≠baseSha、D 是 baseSha 后代；对 builder 未交付、未 commit、commit 后脏工作区等负例必须 failed 且 reviewer 一次也没启动。核 reviewer 工作区只由本地 git 从 builder 仓库 clone 得到（无网络、无链接/symlink、独立 common-dir）、HEAD=D 且包含改动；reviewer 被现有只读 executor gate 约束（writable executor 拒绝且未执行）。核 baseline 保护：记录受保护文件 sha256；reviewer 后仅允许其 task 的 evidence/receipt 普通文件新增/修改；若改源码/测试/配置/其它路径/删文件/未预期新增/改 builder workdir\|结果/改 HEAD 等，必须 failed 且稳定 code，builder workdir HEAD/文件在 reviewer 前后 hash 不变。注意 symlink/路径穿越/指向自身等边界，不能只信测试自述。检查 help/receipt 是否如实说隔离是路径/进程/角色能力层、非 OS 恶意沙箱。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md。 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md |
| C3 | 原 C3（顺序编排、状态与错误语义）。亲自读 D 的 src/commands/dual-seat.ts 及 runTask 调用点，确认实际复用已验收 runTask 的同一成功路径（角色提示、task/book 校验、executor、receipt 检查、check-return；不得自写简化代理或绕过 check-return）；每席只调用 runTask 一次，先 builder 后 reviewer；builder 未成功/交接失败绝不调用 reviewer（用 fake executor 计数或进程记录证明，不只读代码）。核状态至少 builder_running→reviewer_running→completed\|failed 持久化到 state-dir/state.json，状态文件每次原子替换（读实现写盘/rename，在 fake executor 持续观察读到的 JSON 合法且状态顺序正确）；failed 为终态，记 phase、稳定 code、message，不自动重试/回滚/删 clone/删 state。核退出码：completed=0；运行失败（builder未交付、clone/边界失败、reviewer失败/越界、结论非法等）=1 且 state.failed；输入/冲突/state-dir已存在=2 且不写状态、不启动进程；同一 state-dir 重跑被拒且旧 state 字节不变；status 只读不改。核 reviewer 的 receipt 被解析出 ## Review conclusion 首行或下一行合法三选一 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED；任一合法结论（包括 CHANGES_REQUESTED/BLOCKED）都算复核闭环完成，不得自动重试或当作 lead 接受；缺/非法结论必须 failed。对 receipt 自述的“status 对 failed 状态 exit0”等自决按原合同评估：原 C3 只对 run 的退出码作规定，不凭空为 status 增加与合同相反的要求，但须报告其语义与可复核性。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C3-orchestration-state.md。 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C3-orchestration-state.md |
| C4 | 原 C4（两席身份、会话、用量、证据分别可核）。在自建临时双席成功/失败例中独立读回 state-dir/state.json、builder-result.json、reviewer-result.json 与两个 receipt：每席结果文件是相应 runTask 的真实完整序列化 RunResult（检查字段/runId/profile/model/attempts/usageSummary/receipt/checkReturn 等与调用返回值/原始 receipt 一致，不得交叉复制、编造或截断替代）；resultSha256 与实际文件 sha 一致、receiptPath/sha256 一致。state 至少分别含 seatId、role、taskId、runId、profile、model（缺则 null+unknown，不造）、attempts、usageSummary（取真实值；无 usage 必须 null/unknown 不得填0）、receiptPath/sha256、resultSha256、startedAt/endedAt、隔离目录 realpath；两 runId 存在且不同；两 taskId/role/receipt 不同；分别记录 builder 结果 commit D、reviewerBaseHead 与 reviewHead=D，两个 git common-dir 独立。若有 runEvidence，原样保留 sessionId/invocationId不得伪造；缺只能把 runId 当 logical session ref 并标 source；不能称官方账单/真实模型验收。独立比较 reviewer 全过程前后 builder workdir HEAD/文件、builder result/receipt 的 sha 一致；缺 usage 的场景不填0。可另用 fixture 检查不能通过 state 摘要伪造而非来自结果。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C4-identities-usage-evidence.md。 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C4-identities-usage-evidence.md |
| C5 | 原 C5（离线测试、红绿与整体回归）。读 D 的 tests/dual-seat.test.ts 全部用例并独立复跑，确认至少16个独立测试实质覆盖原C5：help/unknown flag/坏plan/非法字段 exit2无状态无进程；成功两fake席；reviewer clone看到D改动；realpath/common-dir独立；state-dir重跑拒绝；角色/同seatId/缺文件/脏workdir/错HEAD/已存在reviewer.workdir；builder失败/未commit/不clean不启reviewer；writable reviewer被read-only gate拒且不执行；reviewer越界/改源码failed稳定code；非法/缺结论failed；合法CHANGES_REQUESTED/BLOCKED completed0；dry-run零写零进程；status只读；缺usage不填0、两runId不同独立记录；--models透传。独立实跑 node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts、npm run typecheck、npm run docs:check，并尽量在独占条件下实跑 npm run check（先按 OP-008 查是否有其它 full check/相关长任务；记录 cwd/argv/exit/计数/duration 与进程证据；不能证独占或中断则不称通过，记未验证/影响）。独立读 red-before、green-after、green-attempt-1..5、npm-run-check-interrupted 与 process-sampling：builder自报红25 fail→green26 pass、多次green/一次被打断全量；不能补造历史或把最终绿灯当所有历史都通过。核实红态对应实现前可复现失败、green计数真实、early interrupted不算pass、为什么多次green及是否还有未解释失败；若最终 full check 未通过/独占不成立/计数与日志不符，如实转 C5 Finding。不得调真实模型/网络/宿主。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C5-tests-full-check.md。 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C5-tests-full-check.md |
| C6 | 原 C6（写集、回执、检查、独立结论）。在 D worktree 独立运行 git -c core.quotePath=false diff --name-status --no-renames ab1b87087837b06501fe323f6a2ffdcd9870467a 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc，核恰好23个新增/修改且全属 allowed_paths（src/core/dual-seat.ts新、src/commands/dual-seat.ts新、src/cli.ts、tests/dual-seat.test.ts新、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**、交付-PF-DUAL-SEAT-WORKFLOW-01.md）；核 git diff --check ab1b87087837b06501fe323f6a2ffdcd9870467a 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc exit0、无新依赖/符号链接/二进制、不改旧任务/评审/账本/计划/配置或 run/dispatch/check-return/role-view/loop/planner/budget/evidence；src/cli.ts仅新增注册/帮助及必要入口。核 D 唯一父S；实跑 node src/cli.ts task validate ... --json、receipt-helper check、check-return --task=... --receipt=... --base=ab1b87087837b06501fe323f6a2ffdcd9870467a --json（在D worktree/只读或临时设置，记cwd/argv/exit/errors/warnings），读回回执 READY_FOR_REVIEW（不是ACCEPTED）、十节、未验证/自决/需人工复核/经验。逐条C1–C6 met/not met/unverified 与 Finding 一致。只允许写本 AUD 的 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md 与 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**；不得改 D/main 源/测试/旧证据/旧任务或其它 AUD；汇总结论只供 lead，不自行 gate、不触发后续，不得写真实模型/网络已测、B4收口、C5/C6通过。结论严格三选一，### Review conclusion 首行或下一行必须恰为 ACCEPTED_WITH_LIMITATION —— <理由> / CHANGES_REQUESTED —— <理由> / BLOCKED —— <理由>，不得无条件 ACCEPTED；全原C1–C6有独立证据且只剩范围内限制才可 ACCEPTED_WITH_LIMITATION。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C6-scope-receipt-verdict.md。 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C6-scope-receipt-verdict.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读 auditor；仅写本 AUD 的 evidence 与回执，不改 D/main 实现、测试、旧证据或原任务。
- Transactions and side effects: 审计不执行业务写入；仅写本 AUD 允许文件，临时夹具只放 /private/tmp 自建唯一目录；不启动真实模型/网络/宿主。
- Idempotency and concurrency: 不写 D/main 状态、不改 git 引用或提交；独立复验使用唯一临时目录；full check 必须先核无重复进程/协调独占。
- Rejection paths: 被审输入/路径/角色/创建冲突/越界/非法结论等按原合同 exit2/失败；审计发现缺口用 Finding，不现场修实现。
- Red lines: 不越 allowed 写集、不修改 D/main/旧证据、不 commit/push/gate、不调用真实模型/网络、不把审计写成 ACCEPTED 或后续验收通过。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 lesson suggest --include-kit --role=auditor --tag=证据/测试/状态机/审计；exit0，operator.state=ok、entries=12；命中的证据/测试条目有 OP-006、OP-012、OP-003、OP-008、OP-009、L-001，状态机/隔离单独查询为空；project 无其它命中，kit.state=unavailable（通用经验目录不存在，未检索，不称无匹配）。只借用思路，不改原判据。

### OP-008 (hit: operator; tag 测试/门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 审计必须独立核 builder 的 full check 独占证据、早先 interrupted 与最终 2496/2496，不能只信自报。
- Evidence: operator ledger OP-008；lesson suggest --role=auditor --tag=测试

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 需读真实 runTask 调用并比较旧入口/双席入口同一输入行为，避免只信双席自测或简化代理。
- Evidence: project ledger L-001；lesson suggest --role=auditor --tag=测试

### Rejected

- OP-012: 预算 reserve/begin 生命周期经验，本离线双席审计不涉及预算。
- OP-003: linked worktree hooks，本任务不使用也不改 hooks。
- OP-006: doc_impact 字段校验是原功能实现判据的一部分，不由审计新增。
- OP-009: 临时锁/manifest 封存属于其它证据链，不作双席额外门槛。

## Document impact

- Note: 仅新增本独立只读审计的证据和回执；不改实现、测试、原双席任务/书/回执/证据、旧评审/账本或产品文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths；D 的 .worktrees/pf-dual-seat-workflow-01 与 main 源码/测试/旧证据/旧任务/账本只读。
- [ ] 必须亲自读源码/运行命令/保存 argv、cwd、真实 exit 与输出；不能把 builder 的 READY_FOR_REVIEW、旧DONE或自报绿当审席通过，退出码不得被管道吞。
- [ ] 临时 fixture 只写 /private/tmp 自建唯一目录，不把测试产物留进 D/main；禁止改 D 的 git 历史、引用或任务。
- [ ] 结论只能三选一，不得无条件 ACCEPTED，不得写真实模型/网络已测、B4/C5/C6/E4 通过或旧 C3 报告替代。
- [ ] 不得越权读凭据/秘密，不调用真实模型/网络/宿主，不触其它人的未跟踪审计文件。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 在 D worktree 实跑 node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts、npm run typecheck、npm run docs:check、task validate、receipt-helper 与 check-return --base=S；均记录 cwd/argv/exit/关键输出，按 OP-008 独占实跑 npm run check。
- Unit/integration: 对 C1–C4 用自建临时 git clone、fake executor/models 与 state-dir 运行 flow dual-seat run/status，独立断言 plan 拒绝/预检/状态顺序/隔离/数据；逐项记命令、exit、原始输出与证据定位。
- Negative cases: 坏 plan/缺未知 flag/不存在或冲突路径等 exit2 无 stack 无状态无进程；builder失败/未提交/脏、reviewer writable/越界/非法结论等 failed 且稳定 code；用临时 fixture 复验。
- Unverified: 真实模型/网络/宿主/DSH/预算账单、OS级安全、强身份签名、真实并发多用户、跨平台、外部恶意 executor；历史红态只能读原日志或事后核验，不能把复演当原时序。

## 派单预算

- Effective minutes: 120
- Extension minutes: 60
- Source: package
- Confidence: medium
- Basis: 只读审计 D 对 S 的 23 文件改动：亲自读 1,043 行命令/397 行 core 与 26 个测试，复跑离线 CLI/fake executor、隔离/状态/证据边界、定向测试与独占 full check，核 23 路径与回执；不重新跑真实模型。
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
- question: 是否接受本独立只读审计的受限结论并进入 lead 采纳/后续真实模型验收决策？
- options: （A）采纳可复核的审席结论；（B）要求审席补证或重审。
- recommendation: A：按原 C1–C6 与 Findings 的独立证据作决定；不把 builder 自报或旧 DONE 当通过。
- consequence: 审计仍只给建议，不自动 gate/触发后续；离线双席通过也不等于真实模型/网络/宿主验收。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

