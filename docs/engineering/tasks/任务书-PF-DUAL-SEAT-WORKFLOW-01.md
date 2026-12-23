---
title: "双席复核工作流 MVP：独立实施席→只读复核席的离线编排与证据"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder-dual-seat-workflow-01
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 5de26f6f11c7937a2bdf79627a606ea896cfef5c
authoring:
  seat: Astra
  output_ref: astra-01/PF-DUAL-SEAT-WORKFLOW-01/v1
  content_sha256: 82c5e48b0e804f4027b01206f94c2e26cc2bed671664084217ebcd76f14f547c
---

# Task book · PF-DUAL-SEAT-WORKFLOW-01 双席复核工作流 MVP：独立实施席→只读复核席的离线编排与证据

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 5de26f6f11c7937a2bdf79627a606ea896cfef5c
- Read-only: no
- Allowed paths: src/core/dual-seat.ts, src/commands/dual-seat.ts, src/cli.ts, tests/dual-seat.test.ts, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md
- Forbidden paths: .git/**, .worktrees/**, src/commands/run.ts, src/commands/dispatch.ts, src/commands/check-return.ts, src/commands/role-view.ts, src/core/role-view.ts, src/tools/role-view.ts, src/core/exec-contract.ts, src/commands/cli-loop.ts, src/core/cli-loop.ts, src/commands/planner-intake.ts, src/core/planner-intake.ts, src/commands/project-status.ts, src/core/project-status.ts, plugin/mcp-server.mjs, skills/**, docs/engineering/tasks/PF-CLI-LOOP-01.task.json, docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json, docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/plans/**, docs/kit/**, docs/DESIGN.md, README.md, package.json, package-lock.json, models.json, models.example.json, .flow.json, gate.json
- Risk: L3

### Required reading

- AGENTS.md (主会话/子会话角色、交付、门禁与硬规则)
- skills/project-flow-builder/SKILL.md (builder 角色、写集、回执与自检流程)
- src/cli.ts (新增 flow 子命令的注册、帮助与错误出口模式)
- src/commands/dispatch.ts (现有 dispatch 的 role-bound 提示/任务校验)
- src/commands/run.ts (现有 runTask 选项、序列化 RunResult、delivery/ok/checkReturn 语义及 read-only gate)
- src/commands/check-return.ts (回执合法性/实际 diff 的现有口径)
- src/core/task-package.ts (任务包解析/角色/allowed_paths)
- tests/run.test.ts (现有 run/fake executor/预算/回归测试模式)
- tests/dispatch.test.ts (现有 dispatch 与 role-view 兼容测试模式)
- docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json (近期已验收的 opt-in 功能结构与边界参照，不是本任务判据)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-functions-first.md (负责人功能优先/不以评估堵功能的口径)
- docs/engineering/plans/next-phase-20261222/PLAN.md (原 C3 双席目标背景（必须按本任务新功能重定义，不复刻旧报告）)

## Goals and non-goals

### Goal

把旧 C3 的“双席独立复核”从验证报告变成真正可用的 PF 功能：新增一条普通 flow dual-seat 入口，用一个显式 plan 绑定实施席（builder）和独立复核席（auditor/reviewer），由编排器按 builder→只读 reviewer 顺序实际调用现有 runTask 路径，在各自独立 clone 中完成一次离线可验的复核闭环。实施席产出改动、commit、回执；独立席只在其隔离 clone 内复核并写自己的结论/证据；两席 seatId、taskId、runId、目录、usage、receipt 分别可核，默认旧行为不变。只做可离线验证的编排/状态与边界：临时 git clone、fake executor/models；不调用真实模型、网络或宿主，不做 C6 自动派单、C5 面板、真实签名/身份、并发多用户或 OS 级 sandbox。真实模型验收另批，先交独立 auditor 验收。

### Non-goals

- 不做真实模型/网络/宿主/DSH UI/面板/C5 自动刷新，不在此任务做真实模型验收。
- 不做 C6 自动派单/席位调优评估，不复刻/重跑旧 C3，不用旧报告。
- 不做 OS 沙箱/强认证、并发多用户锁、真实组织身份、供应商账单、预算或 managed/run-evidence 集成。
- 不改现有 CLI 默认路径/输出（除注册/帮助）；不新增依赖；不自动 commit/push/gate/merge。

## Work items

### C1. 新入口、计划合同与旧行为不变。新增普通 flow 子命令：flow dual-seat run --plan=<file> --state-dir=<dir> [--models=<file>] [--dry-run] [--json]，以及 flow dual-seat status --state-dir=<dir> [--json]，并在 flow help/dual-seat --help 中可发现。显式 plan JSON 必须是 schemaVersion=1、kind=project-flow-dual-seat-plan，字段固定为 workflowId、baseSha（40位小写 hex）、builder{seatId,workdir,taskPath,bookPath}、reviewer{同}；所有路径必须为绝对路径，task/book 必须是已存在的普通文件，seatId 非空且互异。缺字段、未知字段、类型错、非法 sha、未知子命令/flag、坏 JSON 都在任何状态/进程写入前 exit2 无 stack。run 的 --models 原样传给现有 runTask（省略时沿用 flow run 的默认解析）；MVP 不支持其它 flow run 选项。--dry-run 只做校验与可读预览：不创建 state-dir、不写状态/账、不启动 executor、不调模型/网络。status 只读 state-dir/state.json（不存在/坏 JSON exit2 无 stack），绝不运行或写文件。除 src/cli.ts 的注册与帮助文案外，旧命令（特别是 flow dispatch/run 默认与 role-view 模式、check-return、task validate）行为、输出和退出码不变。 run/status 的 --json 输出至少包含 schemaVersion:1、ok、command、workflowId、status、statePath 及两席摘要；错误为 ok:false、error.code/message，无 stack。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C1-entry-and-plan.md

### C2. 预检、独立工作区与交接边界。开始 builder 前必须验证：baseSha 合法；builder.workdir 存在、是普通目录 git clone/repo 且 realpath 独立，HEAD 恰为 baseSha，tracked/untracked 全 clean；reviewer.workdir 必须不存在且父目录存在，路径不与 builder 相同或互相包含；state-dir 必须不存在且不在两 workdir 内。builder 任务 role=builder；reviewer 任务 role 必须 auditor 或 reviewer，两个 taskId 不同。任一不满足 exit2，无 state/无进程。builder 必须通过现有交付路径产出 commit：runTask 的 ok=true、delivered=true 且 checkReturn.exitCode=0 后，再要求 builder workdir clean、HEAD=D!=baseSha 且 D 是 baseSha 后代；否则状态 failed 且绝不启动 reviewer。之后只可用本地 git 从 builder 仓库创建全新 reviewer clone（不得网络、不得链接/symlink、不得共享 git common-dir），其 HEAD 必须恰为 D 且工作树包含 builder 改动。reviewer 继续走现有只读 executor gate（auditor/reviewer 不可选 writable executor）。记录 builder 结果与受保护文件哈希作为基线；reviewer 运行后只允许 reviewer task.allowed_paths 下新增/修改自己的 evidence/receipt，任何源码、测试、配置、其它受保护文件被改动/删除或未预期新增，都必须 failed 并给稳定 code；builder workdir 的 HEAD/文件必须保持不变。MVP 的隔离是路径/进程/角色能力层，不是恶意用户 OS 沙箱；需在 help/回执如实写出，不能声称可防 chmod 等越权。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C2-isolation-and-handoff.md

### C3. 顺序编排、状态和错误语义。flow dual-seat run 必须实际复用已验收的 runTask/flow run 同一成功路径生成和执行两席，reviewer 的成功条件同现有 runTask（ok=true、delivered=true、checkReturn.exitCode=0）（调用现有角色 prompt、task/book 校验、executor、receipt 检查、check-return；不得自己写简化代理或绕过 check-return），每个席位只调用一次 runTask，先 builder 后 reviewer；builder 未成功/交接失败绝不能调用 reviewer。状态至少按 builder_running → reviewer_running → completed|failed 持久化到 state-dir/state.json，每次原子替换，failed 为终态并记录 phase、稳定 code、message，不自动重试/回滚/删 clone/删状态。退出码：completed=0；运行失败（builder 未交付、clone/边界校验失败、reviewer 失败/越界、结论非法等）=1 且 state.failed；输入/冲突/state-dir 已存在=2 且不写状态、不启动进程；同一 state-dir 不被覆盖/重跑。completed 要求 reviewer receipt 的 ## Review conclusion 首行或下一行结论为三选一 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED 之一并记录 reviewDecision；任一合法结论均算复核闭环完成（exit0），不代表 lead 采纳/接受，更不可把 CHANGES_REQUESTED 当执行失败或自动重试。结论缺失/非法则 failed。status 只读返回持久化状态，不改状态。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C3-orchestration-and-state.md

### C4. 两席身份、会话、用量和证据分别可核。state-dir/builder-result.json 与 state-dir/reviewer-result.json 分别保存对应 runTask 的真实完整序列化 RunResult（不得交叉复制、编造或截断替换真实结果）。state.json 至少分别含 seatId、role、taskId、runId、profile、model（缺则 null 并记未知）、attempts、usageSummary（取真实值；无 usage 就 null/unknown，不得填 0）、receiptPath 与其 sha256、resultSha256、startedAt/endedAt/隔离目录 realpath。两席 runId 必须存在且不同；reviewer 的 taskId/role/receipt 与 builder 不同；记录 builder 结果 commit D、reviewerBaseHead 与 reviewHead=D、各自 git common-dir 独立。若现有 runEvidence 返回则原样保留 sessionId/invocationId，不得伪造原生 host session id；没读到时只能把runId当 logical session ref并标 source。每一席可按 seatId 独立读回 invocationId/runId、用量、收据哈希、结果文件哈希。builder workdir 与 builder result/receipt 在 reviewer 全程前后哈希一致、builder HEAD 不变。用量/证据是本地运行结果/保守估计，不称官方账单或真实模型验收。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C4-identities-usage-evidence.md

### C5. 离线测试、红绿与整体回归。新增 tests/dual-seat.test.ts，使用 node:test/assert、临时 git clone 与 fake executor/models 配置、临时 state-dir，不调真实模型/网络/宿主。至少 16 个独立 test 覆盖：flow help 与 unknown flag/坏 plan/非法字段 → exit2 无状态无进程；成功闭环两个 fake 席位；reviewer 在其独立 clone 的 D 看到 builder 改动；两工作区 realpath 与 git common-dir 独立、builder HEAD/文件在审计后不变；同一 state-dir 重跑拒绝；builder 非 builder 角色、 reviewer 非 auditor/reviewer、 同 seatId、缺文件/脏 workdir/HEAD 不符/已存在 reviewer.workdir；builder 失败/未 commit/不 clean 时不启动 reviewer；reviewer 配置 writable executor 被现有 gate 拒绝且未执行；reviewer 改源码/越界时 failed 且稳定 code；reviewer receipt 无合法结论时 failed；合法 CHANGES_REQUESTED/BLOCKED 仍 completed=0 且不冒充 lead 接受；--dry-run 无 state、无进程无写入；status 成功/失败后均只读；usage 缺失不填 0、两 runId 不同且分别记录；--models 透传。必须先写测试并真实记录实现前红→实现后绿 exit/counts/duration（不得补造历史）。再独立实跑 node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts、npm run typecheck、npm run docs:check、npm run check（按 OP-008 核对独占/无重复进程，记录真实 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd）；有失败/波动保留原试次并复验。不得调用真实模型/网络/宿主。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C5-tests.md

### C6. 写集、交付与独立审计前置。相对 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只可包含：src/core/dual-seat.ts（新）、src/commands/dual-seat.ts（新）、src/cli.ts、tests/dual-seat.test.ts（新）、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md。git diff --check exit0；无新依赖、无符号链接、无二进制、不改任何旧任务/评审/账本/计划/配置；不得改 run.ts/dispatch.ts/check-return.ts/role-view*/loop/planner/budget/evidence core。node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --json、check-return 与 receipt-helper check、npm run typecheck、npm run docs:check、独占 npm run check 均须记录真实命令/exit/关键输出（fail 不能只吞成成功）。按十节回执写清未验证项、自决、风险、经验与文档影响；完成仅交付 READY_FOR_REVIEW，不自行声称 ACCEPTED。本任务只做离线状态/编排/边界，真实模型/网络/宿主/OS 隔离/签名身份/并发多用户/自动重试/预算/面板/C6 自动派单/C5 均未验证；必须另行独立 auditor 审计（建议 PF-DUAL-SEAT-WORKFLOW-01-AUD）和 lead 采纳后才可谈真实模型验收；不得以旧 C3 材料或任何旧报告替代本功能验收，不调用真实。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C6-scope-delivery.md

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 新入口、计划合同与旧行为不变。新增普通 flow 子命令：flow dual-seat run --plan=<file> --state-dir=<dir> [--models=<file>] [--dry-run] [--json]，以及 flow dual-seat status --state-dir=<dir> [--json]，并在 flow help/dual-seat --help 中可发现。显式 plan JSON 必须是 schemaVersion=1、kind=project-flow-dual-seat-plan，字段固定为 workflowId、baseSha（40位小写 hex）、builder{seatId,workdir,taskPath,bookPath}、reviewer{同}；所有路径必须为绝对路径，task/book 必须是已存在的普通文件，seatId 非空且互异。缺字段、未知字段、类型错、非法 sha、未知子命令/flag、坏 JSON 都在任何状态/进程写入前 exit2 无 stack。run 的 --models 原样传给现有 runTask（省略时沿用 flow run 的默认解析）；MVP 不支持其它 flow run 选项。--dry-run 只做校验与可读预览：不创建 state-dir、不写状态/账、不启动 executor、不调模型/网络。status 只读 state-dir/state.json（不存在/坏 JSON exit2 无 stack），绝不运行或写文件。除 src/cli.ts 的注册与帮助文案外，旧命令（特别是 flow dispatch/run 默认与 role-view 模式、check-return、task validate）行为、输出和退出码不变。 run/status 的 --json 输出至少包含 schemaVersion:1、ok、command、workflowId、status、statePath 及两席摘要；错误为 ok:false、error.code/message，无 stack。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C1-entry-and-plan.md |
| C2 | 预检、独立工作区与交接边界。开始 builder 前必须验证：baseSha 合法；builder.workdir 存在、是普通目录 git clone/repo 且 realpath 独立，HEAD 恰为 baseSha，tracked/untracked 全 clean；reviewer.workdir 必须不存在且父目录存在，路径不与 builder 相同或互相包含；state-dir 必须不存在且不在两 workdir 内。builder 任务 role=builder；reviewer 任务 role 必须 auditor 或 reviewer，两个 taskId 不同。任一不满足 exit2，无 state/无进程。builder 必须通过现有交付路径产出 commit：runTask 的 ok=true、delivered=true 且 checkReturn.exitCode=0 后，再要求 builder workdir clean、HEAD=D!=baseSha 且 D 是 baseSha 后代；否则状态 failed 且绝不启动 reviewer。之后只可用本地 git 从 builder 仓库创建全新 reviewer clone（不得网络、不得链接/symlink、不得共享 git common-dir），其 HEAD 必须恰为 D 且工作树包含 builder 改动。reviewer 继续走现有只读 executor gate（auditor/reviewer 不可选 writable executor）。记录 builder 结果与受保护文件哈希作为基线；reviewer 运行后只允许 reviewer task.allowed_paths 下新增/修改自己的 evidence/receipt，任何源码、测试、配置、其它受保护文件被改动/删除或未预期新增，都必须 failed 并给稳定 code；builder workdir 的 HEAD/文件必须保持不变。MVP 的隔离是路径/进程/角色能力层，不是恶意用户 OS 沙箱；需在 help/回执如实写出，不能声称可防 chmod 等越权。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C2-isolation-and-handoff.md |
| C3 | 顺序编排、状态和错误语义。flow dual-seat run 必须实际复用已验收的 runTask/flow run 同一成功路径生成和执行两席，reviewer 的成功条件同现有 runTask（ok=true、delivered=true、checkReturn.exitCode=0）（调用现有角色 prompt、task/book 校验、executor、receipt 检查、check-return；不得自己写简化代理或绕过 check-return），每个席位只调用一次 runTask，先 builder 后 reviewer；builder 未成功/交接失败绝不能调用 reviewer。状态至少按 builder_running → reviewer_running → completed\|failed 持久化到 state-dir/state.json，每次原子替换，failed 为终态并记录 phase、稳定 code、message，不自动重试/回滚/删 clone/删状态。退出码：completed=0；运行失败（builder 未交付、clone/边界校验失败、reviewer 失败/越界、结论非法等）=1 且 state.failed；输入/冲突/state-dir 已存在=2 且不写状态、不启动进程；同一 state-dir 不被覆盖/重跑。completed 要求 reviewer receipt 的 ## Review conclusion 首行或下一行结论为三选一 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED 之一并记录 reviewDecision；任一合法结论均算复核闭环完成（exit0），不代表 lead 采纳/接受，更不可把 CHANGES_REQUESTED 当执行失败或自动重试。结论缺失/非法则 failed。status 只读返回持久化状态，不改状态。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C3-orchestration-and-state.md |
| C4 | 两席身份、会话、用量和证据分别可核。state-dir/builder-result.json 与 state-dir/reviewer-result.json 分别保存对应 runTask 的真实完整序列化 RunResult（不得交叉复制、编造或截断替换真实结果）。state.json 至少分别含 seatId、role、taskId、runId、profile、model（缺则 null 并记未知）、attempts、usageSummary（取真实值；无 usage 就 null/unknown，不得填 0）、receiptPath 与其 sha256、resultSha256、startedAt/endedAt/隔离目录 realpath。两席 runId 必须存在且不同；reviewer 的 taskId/role/receipt 与 builder 不同；记录 builder 结果 commit D、reviewerBaseHead 与 reviewHead=D、各自 git common-dir 独立。若现有 runEvidence 返回则原样保留 sessionId/invocationId，不得伪造原生 host session id；没读到时只能把runId当 logical session ref并标 source。每一席可按 seatId 独立读回 invocationId/runId、用量、收据哈希、结果文件哈希。builder workdir 与 builder result/receipt 在 reviewer 全程前后哈希一致、builder HEAD 不变。用量/证据是本地运行结果/保守估计，不称官方账单或真实模型验收。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C4-identities-usage-evidence.md |
| C5 | 离线测试、红绿与整体回归。新增 tests/dual-seat.test.ts，使用 node:test/assert、临时 git clone 与 fake executor/models 配置、临时 state-dir，不调真实模型/网络/宿主。至少 16 个独立 test 覆盖：flow help 与 unknown flag/坏 plan/非法字段 → exit2 无状态无进程；成功闭环两个 fake 席位；reviewer 在其独立 clone 的 D 看到 builder 改动；两工作区 realpath 与 git common-dir 独立、builder HEAD/文件在审计后不变；同一 state-dir 重跑拒绝；builder 非 builder 角色、 reviewer 非 auditor/reviewer、 同 seatId、缺文件/脏 workdir/HEAD 不符/已存在 reviewer.workdir；builder 失败/未 commit/不 clean 时不启动 reviewer；reviewer 配置 writable executor 被现有 gate 拒绝且未执行；reviewer 改源码/越界时 failed 且稳定 code；reviewer receipt 无合法结论时 failed；合法 CHANGES_REQUESTED/BLOCKED 仍 completed=0 且不冒充 lead 接受；--dry-run 无 state、无进程无写入；status 成功/失败后均只读；usage 缺失不填 0、两 runId 不同且分别记录；--models 透传。必须先写测试并真实记录实现前红→实现后绿 exit/counts/duration（不得补造历史）。再独立实跑 node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts、npm run typecheck、npm run docs:check、npm run check（按 OP-008 核对独占/无重复进程，记录真实 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd）；有失败/波动保留原试次并复验。不得调用真实模型/网络/宿主。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C5-tests.md |
| C6 | 写集、交付与独立审计前置。相对 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只可包含：src/core/dual-seat.ts（新）、src/commands/dual-seat.ts（新）、src/cli.ts、tests/dual-seat.test.ts（新）、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md。git diff --check exit0；无新依赖、无符号链接、无二进制、不改任何旧任务/评审/账本/计划/配置；不得改 run.ts/dispatch.ts/check-return.ts/role-view*/loop/planner/budget/evidence core。node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --json、check-return 与 receipt-helper check、npm run typecheck、npm run docs:check、独占 npm run check 均须记录真实命令/exit/关键输出（fail 不能只吞成成功）。按十节回执写清未验证项、自决、风险、经验与文档影响；完成仅交付 READY_FOR_REVIEW，不自行声称 ACCEPTED。本任务只做离线状态/编排/边界，真实模型/网络/宿主/OS 隔离/签名身份/并发多用户/自动重试/预算/面板/C6 自动派单/C5 均未验证；必须另行独立 auditor 审计（建议 PF-DUAL-SEAT-WORKFLOW-01-AUD）和 lead 采纳后才可谈真实模型验收；不得以旧 C3 材料或任何旧报告替代本功能验收，不调用真实。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/C6-scope-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只写 allowed_paths；新增 flow dual-seat CLI 和 core；复用现有 runTask，不改现有 run/dispatch/check-return/role-view/loop/planner 或旧任务证据；不调用真实模型/网络/宿主。
- Transactions and side effects: 只在显式 state-dir 写 state/result 记录；builder/reviewer 的 executor 只通过现有 runTask 在各自 clone 中工作；--dry-run 不创建 state-dir、不写、不 spawn；status 只读。
- Idempotency and concurrency: state-dir 以独占方式创建，已存在一律 exit2 不覆盖/不重跑；每次 run 生成两个不同 runId；同 workflow 同时执行不得共享状态目录；reviewer clone 是新 independent clone。
- Rejection paths: plan/flag/文件/状态格式错 exit2 无 stack 无写入/无进程；builder 失败/不干净/无 commit、交接失败、reviewer 失败/越界/结论非法 exit1 并持久化 failed；失败不自动 retry/重放、不启动 reviewer（builder失败时）。
- Red lines: 不改旧行为、不改现有测试/配置；不复用旧 C3 报告；不真实调用；不把 usage unknown 当0；reviewer 不可改源码/测试/配置或 builder 内容；不伪称 OS sandbox/真实身份。

## Experience

### Search record

2026-12-23 作者在项目 cwd 只读执行 lesson suggest --include-kit --role=builder --tag=隔离|状态机|证据|测试（各 exit0）：operator.state=ok、entries=12、kit.state=unavailable（通用经验目录不存在，未检索）。隔离/状态机无直接命中；证据/测试命中 OP-006/012/003/008/009 与 L-001。选 OP-008、L-001；其余 rejected。仅借用检查/复用方法，不改本任务判据。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 本功能涉及 repo/clone/状态文件与现有 full check；实现后的 full check 必须独占记录，不能用并行负载的绿/红当结论。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 新编排必须真正复用现有 runTask/flow run，并通过同一 fixture 对 run 与 dual-seat 的成功/失败/边界做一致性测试，不能复制简化判定。
- Evidence: project ledger L-001；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### Rejected

- OP-012: 预算 reserve/begin 生命周期；本任务无 budget gate 集成，不新增为要求。
- OP-003: linked worktree common hooks；本任务用全新独立 clone，不涉及 hooks 安装。
- OP-006: doc_impact 交叉核对经验；本任务已按 task 写 doc_impact note，不据此增加改动范围。

## Document impact

- Note: 仅新增本功能的证据和交付回执；用户入口写在 CLI help 与任务书，不要求改 README/设计文档；不回写旧任务/计划/账本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths；任何现有实现/任务/证据/配置只读；不得为通过改既有 tests 或放宽 read-only gate。
- [ ] 必须复用已验收 runTask/flow run 的提示、receipt、check-return，不手搓假 seat 判定；失败不启动 reviewer，状态失败必须可读且不重试。
- [ ] 两席必须不同 seatId/runId/独立 clone/git common-dir；reviewer 只能写自己 allowed evidence/receipt，不能改实现或 builder 文件。
- [ ] 未知/缺 usage 必须 unknown，不能填0；不伪造历史红态/用例/日志/哈希；不打印凭据/真实模型密钥。
- [ ] 任务/书、计划模板、测试与日志全离线；不可网络/模型调用；独立 audit 前不得宣称功能或 C3 已完成。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --json; npm run typecheck; npm run docs:check; node src/cli.ts check-return --task=... --receipt=... --base=${PF_SETUP_OID:?} --json; node src/cli.ts receipt-helper check --receipt=... --json; git diff --check；均保留实际 exit/关键输出/原件。
- Unit/integration: 先写 tests/dual-seat.test.ts 并在实现前实跑红，实现后同测试绿（实际 exit/counts/duration/cwd）；再跑 node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts、npm run typecheck、npm run docs:check、独占 npm run check。
- Negative cases: 坏 plan/缺字段/未知 flag、非 builder/非只读 reviewer 角色、同 seatId、脏 builder、HEAD 不符、已存在状态/工作区，按契约 exit2/exit1 且无 stack；builder 失败不启动 reviewer；reviewer 越界或结论缺失 failed；write/status 前核对无副作用。
- Unverified: 真实模型/网络/宿主/DSH 面板、OS 级隔离与强身份/签名、真实并发多用户、真实预算/官方账单、跨平台、对恶意 exec 的防线；本任务仅离线 fake executor；是否真实可用还须独立 auditor 审计及另批验证。

## 派单预算

- Effective minutes: 240
- Extension minutes: 120
- Source: package
- Confidence: medium
- Basis: 读现有 runTask/dispatch/receipt 及状态流后新增双席编排 core/command、CLI 入口与 fake executor 集成测试；不调真实模型，不新增依赖。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否签收本 PF-DUAL-SEAT-WORKFLOW-01 离线双席编排 MVP，并交给 setup 后的 builder 实现？
- options: A（签收并按范围实现）/ B（缩小范围或调整状态/隔离合同后再审）
- recommendation: A：用一个新命令把 builder→独立 reviewer 的真实角色流程接起来，仅新增 opt-in 函数、不改旧行为，可全离线验收。
- consequence: 签收不等于批准真实模型调用；交付后仍需独立 auditor 审计，真实模型验收另行批准。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

