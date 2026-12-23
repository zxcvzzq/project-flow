---
title: "B4 功能接线：把已验收 role-view 接入普通 flow CLI、dispatch 与 run 的可选提示模式"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder-roleview-wiring-01
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: eeb81b7c9b62fadce3f60a82e0a6eb04125344a2
authoring:
  seat: Astra
  output_ref: astra-01/PF-ROLEVIEW-WIRING-01/v1
  content_sha256: 16325f8ced85e5639c9d84f622a5dadb365c7742bf74f5720b96e2a3c30fcfdb
---

# Task book · PF-ROLEVIEW-WIRING-01 B4 功能接线：把已验收 role-view 接入普通 flow CLI、dispatch 与 run 的可选提示模式

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: eeb81b7c9b62fadce3f60a82e0a6eb04125344a2
- Read-only: no
- Allowed paths: src/cli.ts, src/commands/role-view.ts, src/commands/dispatch.ts, src/commands/run.ts, tests/role-view-wiring.test.ts, docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/**, docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md
- Forbidden paths: .git/**, .worktrees/**, AGENTS.md, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json, .github/**, src/core/**, src/tools/**, src/commands/brief.ts, src/commands/e1-admission.ts, src/commands/run-budget.ts, src/commands/run-evidence.ts, src/commands/run-continue.ts, src/commands/run-log.ts, src/commands/project-status.ts, src/commands/cli-loop.ts, src/commands/planner-intake.ts, plugin/**, scripts/**, skills/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-TOKEN-02/**, docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**, docs/engineering/evidence/PF-CLI-LOOP-01/**, docs/engineering/evidence/PF-PLANNER-INTAKE-01/**, tests/role-view.test.ts, tests/dispatch.test.ts, tests/run.test.ts, tests/e1-four-entry.test.ts, tests/run-evidence-runner.test.ts, docs/engineering/tasks/PF-TOKEN-02.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02.md, docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json, docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json, docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json, docs/engineering/tasks/任务书-PF-ROLEVIEW-WIRING-01.md, docs/engineering/tasks/交付-PF-CLI-LOOP-01-AUD.md, docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01-AUD.md
- Risk: L2

### Required reading

- AGENTS.md (角色、写集、交付与硬规则)
- skills/project-flow-builder/SKILL.md (builder 角色与自检)
- skills/project-flow/SKILL.md (PF 命令与约定)
- docs/engineering/tasks/PF-TOKEN-02.task.json (原 C1/C4 role-view 合同与验收对象)
- docs/engineering/tasks/任务书-PF-TOKEN-02.md (原 role-view 任务书与命令)
- docs/engineering/review/审查-PF-SECONDWAVE-01-2026-12-22.md (PF-TOKEN-02 已验收结论)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-functions-first.md (功能优先和本任务范围)
- src/core/role-view.ts (已验收 compileRoleView/checkRoleView 纯核心)
- src/tools/role-view.ts (已验收独立 CLI 的参数/输出/退出码语义)
- src/commands/dispatch.ts (普通 dispatch 入口、参数与出提示)
- src/commands/run.ts (普通 run 入口、RunOptions 与尝试发送提示路径)
- src/cli.ts (顶层路由和 dispatch/run 参数、usage、帮助)
- tests/role-view.test.ts (既有 role-view 核心和工具测试)
- tests/dispatch.test.ts (既有 dispatch 输出/兼容测试)
- tests/run.test.ts (既有 run 提示与执行测试)

## Goals and non-goals

### Goal

把已验收、但只在评估 harness 中使用的 role-view 做成普通用户可用的产品路径：为现有 flow CLI 增加 role-view compile/check 入口，并给 flow dispatch 与 flow run 增加明确的 --prompt-format=role-view --exec-contract=<file> 选择。默认 full 模式逐字节保持现状；role-view 模式使用已验收 compileRoleView 的原始输出作为完整提示，并在使用前拒绝不属于当前 task/book 或角色的合同。只做离线功能与测试，不调用真实模型、网络、宿主或修改预算；不把尚未证明的质量/费用优势写成结论。

### Non-goals

- 不重写角色视图的压缩算法、不新增提示格式或修改 exec-contract/role-view 合同核心；不改既有 std tools 的行为。
- 不把 role-view 设为默认提示，不承诺或宣称节省 token/费用/提高正确率；R3/R2、C6/C3/C5、真实模型调用不属于本任务。
- 不更新 README/设计文档或其它文档；用户入口文档由 flow help/usage 承担，证据和回执只放本任务目录。

## Work items

### C1. 功能入口与范围。在作者起草基线 main=eeb81b7c9b62fadce3f60a82e0a6eb04125344a2 之上新增两类普通产品入口：(a) 一级 flow role-view compile/check，帮助可发现；(b) flow dispatch 与 flow run 的可选 --prompt-format=role-view --exec-contract=<file>。目标是普通 CLI 用户不直接调用 src/tools 也能生成/校验角色视图，并可选择让流程实际把角色视图作为提示使用；不得只改 eval-harness、只写文档或只让测试通过。无需改 src/core/role-view.ts 的契约语义。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C1-entry-scope.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C1-entry-scope.md

### C2. flow role-view 正式 CLI。新增普通 flow 子命令：flow role-view compile --contract=<file> --role=<builder|auditor|reviewer|ops> --out=<file> [--force] [--json]；flow role-view check --contract=<file> --role=<role> --view=<file> [--json]；--help/help 输出用法。必须调用已验收的 compileRoleView/checkRoleView 语义，不另造视图格式；compile 输出必须等于 core view 原字节，成功退出0，语义拒绝退出1，参数/IO/覆盖拒绝退出2；无 --force 不覆盖已有 --out；失败不留下部分 out；check 是只读且比较完整字节并自行重算，不信任 view 自报 hash；--json 至少给出 schemaVersion/ok/command/role/contractSha256（compile 另含 viewSha256；失败给出稳定 findings），stderr/错误无栈。帮助与实现须说明不运行模型/网络/宿主。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C2-role-view-cli.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C2-role-view-cli.md

### C3. dispatch 的 role-view 选择与绑定。flow dispatch 增加 --prompt-format=full|role-view（默认 full；空值或其它值 exit2）与 --exec-contract=<file>（仅 role-view 模式允许且必填；full 下给出即输入错 exit2）。role-view 模式把 contract 交给已验收 compileRoleView(contractRaw, task.role)，其 view 原字节必须成为返回/--out 的完整 dispatch prompt，不加标题/白边/额外 playbook 或手改；stdout 与 --out 字节相同。该模式必须先拒绝不属于当前 task/book 的合同：契约 sources.task.sha256 与 sources.task.byteLength 等于本次 E1 snapshot 的任务原始字节，sources.book.sha256/byteLength 等于捕获的当前任务书原始字节，且 task.id/plan_version/role 与当前任务一致；无 book/旧任务不能进入 role-view。输入/合同/绑定错误 exit2、无栈、不写或覆盖 --out。full（及无这些选项）的 prompt 必须与改动前逐字节一致，不读/不要求 exec-contract、不因存在该选项而改旧命令行为。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C3-dispatch-binding.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C3-dispatch-binding.md

### C4. run 真正使用所选的提示与失败边界。flow run 增加同一对 --prompt-format=role-view|full 与 --exec-contract=<file>，不传 flag 时走原 full 路径；role-view 必须经同一 dispatch 生成/校验链路，并把与实际 --out 相同的 view 原字节作为发给执行器的提示（stdin 或既有传递机制），不是仅打印一个摘要或再生成另一份提示。--dry-run 要校验合同/视图并显示与 full 区分清楚的预览，但不启动进程、不写任何 ledger/quota/agent-runs/run-evidence。坏模式/缺合同/绑定不符/编译失败必须在启动 executor、写入任何运行账或 fallback 前 exit2；--managed 暂不支持这两种参数，须在接收 job 前 exit2 并明确说明。不得改变无新参数的前景/ managed/预算路径。测试使用 fake executor 捕获 stdin 和参数，不调用真实模型/网络。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C4-run-use.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C4-run-use.md

### C5. 离线回归、红绿与静态门。新增 tests/role-view-wiring.test.ts（node:test/assert；临时目录/fake executor，无网络/模型/真实宿主），至少独立断言：flow help 可发现 role-view 与新 flag；compile/check 成功与语义拒绝/参数错 exit codes、--json 关键字段、check 拒篡改 view、无 force 拒覆盖、失败不留 out；dispatch full 旧字节 hash 不变（对同一输入给出改动前基线 hash/同命令复验）、role-view prompt 字节等于 compileRoleView 输出、合同与 task/book/role 不符被拒、full+contract 被拒；非法 --prompt-format 空值被拒；run role-view 的 fake stdin 字节等于预期 view，缺合同/不匹配在无 attempt/无 ledger 便停，--dry-run 零启动，--managed 拒绝且无 job 接收；默认 run 无新选项与改前一致。必须实跑记录“先写测试、实现前红→实现后绿”的真实 exit/counts/duration；再独立执行 node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts、npm run typecheck、npm run docs:check 与独占 npm run check（按 OP-008 检查 not duplicate process/独占，记录真实 exit、tests/pass/fail/cancelled/skipped/todo、duration、cwd）。不得调用真实模型/网络。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C5-tests.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C5-tests.md

### C6. 写集、回执与交付。相对本任务 setup 的 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只可为 src/cli.ts、src/commands/role-view.ts、src/commands/dispatch.ts、src/commands/run.ts、tests/role-view-wiring.test.ts、docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/**、docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md；无新依赖、符号链接或二进制。不得改 role-view core/原 tool/其他模块/旧任务旧证据/文档/配置；只做任务书所述实现与证据。跑 node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --json exit0；check-return --base=<PF_SETUP_OID> 与 receipt-helper exit0；按 output_schema 十节写回执，含命令/exit/原件/未验证/自决；在交付分支本地 commit（delivery.requireCommit=true），不 push/gate，不改任务包；结论只 READY_FOR_REVIEW（待 lead 审）。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C6-scope-delivery.md。

- Evidence: docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C6-scope-delivery.md

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 功能入口与范围。在作者起草基线 main=eeb81b7c9b62fadce3f60a82e0a6eb04125344a2 之上新增两类普通产品入口：(a) 一级 flow role-view compile/check，帮助可发现；(b) flow dispatch 与 flow run 的可选 --prompt-format=role-view --exec-contract=<file>。目标是普通 CLI 用户不直接调用 src/tools 也能生成/校验角色视图，并可选择让流程实际把角色视图作为提示使用；不得只改 eval-harness、只写文档或只让测试通过。无需改 src/core/role-view.ts 的契约语义。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C1-entry-scope.md。 | docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C1-entry-scope.md |
| C2 | flow role-view 正式 CLI。新增普通 flow 子命令：flow role-view compile --contract=<file> --role=<builder\|auditor\|reviewer\|ops> --out=<file> [--force] [--json]；flow role-view check --contract=<file> --role=<role> --view=<file> [--json]；--help/help 输出用法。必须调用已验收的 compileRoleView/checkRoleView 语义，不另造视图格式；compile 输出必须等于 core view 原字节，成功退出0，语义拒绝退出1，参数/IO/覆盖拒绝退出2；无 --force 不覆盖已有 --out；失败不留下部分 out；check 是只读且比较完整字节并自行重算，不信任 view 自报 hash；--json 至少给出 schemaVersion/ok/command/role/contractSha256（compile 另含 viewSha256；失败给出稳定 findings），stderr/错误无栈。帮助与实现须说明不运行模型/网络/宿主。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C2-role-view-cli.md。 | docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C2-role-view-cli.md |
| C3 | dispatch 的 role-view 选择与绑定。flow dispatch 增加 --prompt-format=full\|role-view（默认 full；空值或其它值 exit2）与 --exec-contract=<file>（仅 role-view 模式允许且必填；full 下给出即输入错 exit2）。role-view 模式把 contract 交给已验收 compileRoleView(contractRaw, task.role)，其 view 原字节必须成为返回/--out 的完整 dispatch prompt，不加标题/白边/额外 playbook 或手改；stdout 与 --out 字节相同。该模式必须先拒绝不属于当前 task/book 的合同：契约 sources.task.sha256 与 sources.task.byteLength 等于本次 E1 snapshot 的任务原始字节，sources.book.sha256/byteLength 等于捕获的当前任务书原始字节，且 task.id/plan_version/role 与当前任务一致；无 book/旧任务不能进入 role-view。输入/合同/绑定错误 exit2、无栈、不写或覆盖 --out。full（及无这些选项）的 prompt 必须与改动前逐字节一致，不读/不要求 exec-contract、不因存在该选项而改旧命令行为。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C3-dispatch-binding.md。 | docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C3-dispatch-binding.md |
| C4 | run 真正使用所选的提示与失败边界。flow run 增加同一对 --prompt-format=role-view\|full 与 --exec-contract=<file>，不传 flag 时走原 full 路径；role-view 必须经同一 dispatch 生成/校验链路，并把与实际 --out 相同的 view 原字节作为发给执行器的提示（stdin 或既有传递机制），不是仅打印一个摘要或再生成另一份提示。--dry-run 要校验合同/视图并显示与 full 区分清楚的预览，但不启动进程、不写任何 ledger/quota/agent-runs/run-evidence。坏模式/缺合同/绑定不符/编译失败必须在启动 executor、写入任何运行账或 fallback 前 exit2；--managed 暂不支持这两种参数，须在接收 job 前 exit2 并明确说明。不得改变无新参数的前景/ managed/预算路径。测试使用 fake executor 捕获 stdin 和参数，不调用真实模型/网络。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C4-run-use.md。 | docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C4-run-use.md |
| C5 | 离线回归、红绿与静态门。新增 tests/role-view-wiring.test.ts（node:test/assert；临时目录/fake executor，无网络/模型/真实宿主），至少独立断言：flow help 可发现 role-view 与新 flag；compile/check 成功与语义拒绝/参数错 exit codes、--json 关键字段、check 拒篡改 view、无 force 拒覆盖、失败不留 out；dispatch full 旧字节 hash 不变（对同一输入给出改动前基线 hash/同命令复验）、role-view prompt 字节等于 compileRoleView 输出、合同与 task/book/role 不符被拒、full+contract 被拒；非法 --prompt-format 空值被拒；run role-view 的 fake stdin 字节等于预期 view，缺合同/不匹配在无 attempt/无 ledger 便停，--dry-run 零启动，--managed 拒绝且无 job 接收；默认 run 无新选项与改前一致。必须实跑记录“先写测试、实现前红→实现后绿”的真实 exit/counts/duration；再独立执行 node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts、npm run typecheck、npm run docs:check 与独占 npm run check（按 OP-008 检查 not duplicate process/独占，记录真实 exit、tests/pass/fail/cancelled/skipped/todo、duration、cwd）。不得调用真实模型/网络。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C5-tests.md。 | docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C5-tests.md |
| C6 | 写集、回执与交付。相对本任务 setup 的 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只可为 src/cli.ts、src/commands/role-view.ts、src/commands/dispatch.ts、src/commands/run.ts、tests/role-view-wiring.test.ts、docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/**、docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md；无新依赖、符号链接或二进制。不得改 role-view core/原 tool/其他模块/旧任务旧证据/文档/配置；只做任务书所述实现与证据。跑 node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --json exit0；check-return --base=<PF_SETUP_OID> 与 receipt-helper exit0；按 output_schema 十节写回执，含命令/exit/原件/未验证/自决；在交付分支本地 commit（delivery.requireCommit=true），不 push/gate，不改任务包；结论只 READY_FOR_REVIEW（待 lead 审）。证据 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C6-scope-delivery.md。 | docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C6-scope-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只写 allowed_paths；新增普通 flow role-view 入口和 dispatch/run opt-in；不改核心、工具、旧证据/任务/配置，不碰 E4/其他并行写集。
- Transactions and side effects: 只有 --out 写提示/视图文件（compile 必须原子写、check 不写），run 的 dry-run 不启动；正常 run 的现有提示/账路径不变；新增 flag 无其它副作用。
- Idempotency and concurrency: 相同 contract+role 的 compile 产出相同字节；并发行写同一输出须保持原子/不损坏（--force 可覆盖）；flow dispatch 生成两入口对同一合同同一字节。
- Rejection paths: 未知/空 role、缺 flag、坏 JSON、缺/空/坏合同、视图漂移、task/book/role 绑定不符、full+contract、--managed 与 role-view 组合，按各自约定 exit1/exit2、无 stack；在写 --out/启动 executor/写账前停。
- Red lines: 不改默认行为或旧的已验收 role-view core；不调用真实模型/网络/宿主，不花预算；不改任务、不 push/gate、不伪造红绿；未知/不匹配 fail-closed。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 lesson suggest --include-kit --role=builder --tag=兼容/提示/测试：operator.state=ok，operator=12，命中 OP-002、OP-008、L-001；project 无其它命中，kit.state=unavailable（通用经验目录不存在，未检索，不能称无匹配）。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加同一份无记录输入分别跑两个入口的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 本次同时给 dispatch 与 run 增加 role-view 选择，必须让两者对同一合同的视图字节/错误一致，先测相同输入的两入口。
- Evidence: project ledger L-001；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、无警告夹具、空 stderr 断言），给夹具补显式无内容；不要把不改退出码当无兼容成本。
- Why: 新增可选提示模式/help 文案不得在默认 full 输出上新增 warning 或改变 stderr，须按旧夹具逐字节回归。
- Evidence: operator ledger OP-002；2026-12-23 lesson suggest --include-kit --role=builder --tag=兼容 --limit=5 --json

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码。
- Why: 全量 npm run check 必须按独占记录真实 exit；共享主机并行会话可能造成噪声，不能照抄旧绿色。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### Rejected

- OP-012: 预算 reserve 后 begin 的生命周期经验；本任务无预算 ledger/真实调用，不把它增成要求。

## Document impact

- Note: 仅新增本任务证据和回执；用户入口说明在 flow help/USAGE 文案与代码中，不改旧文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths；不触 forbidden_paths、不修改原 role-view 核心与已验收工具、不改 eval-harness、旧任务和证据。
- [ ] 默认 full 与无新 flags 的 dispatch/run 输出/退出码/行为必须逐字节保持；新功能必须明确 opt-in。
- [ ] 测试必须离线；不能发真实模型/网络/宿主请求，不能读模型/预算配置或伪造 red/green。
- [ ] 合同与当前 task/book 不匹配、坏 JSON/IO、未知 flag、空值均 fail-closed：exit2 无 stack，不写 --out/不启动执行器/不写账；不得为了通过篡改 fixture 或放宽校验。
- [ ] 不 commit 到 main、不 push/gate、不改任务包；只按 delivery.requireCommit 在自己的交付分支本地提交。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --json; npm run typecheck; npm run docs:check; node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md --base=${PF_SETUP_OID:?} --json; node src/cli.ts receipt-helper check --receipt=docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md --json；git diff --check；全部记录实际 exit/stdout 关键行/原件。
- Unit/integration: node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts 必须 exit0；先写测试并在实现前实跑红、实现后同测试绿，逐项记录 tests/pass/fail/cancelled/skipped/todo/duration/cwd。reassess default full prompt 与 run 默认路径字节/行为回归。
- Negative cases: 缺/空 --contract/--exec-contract/--out/--prompt-format，未知 role，坏 JSON，语义与契约漂移，合同 task/book/role 不匹配，full+contract，check 看被改 view，无 --force 覆盖须按约定 exit1 或 exit2（语义1、参数/IO2；run 路径统一 exit2）且无 stack、无 --out/无 executor/无账写入。
- Unverified: 真实模型/网络/宿主/预算、质量或成本收益、非 DSH 宿主、全平台；本任务只离线验证接线，测试通过不等于 B4 真实对照收口或 C6/C3/C5 通过。

## 派单预算

- Effective minutes: 180
- Extension minutes: 90
- Source: package
- Confidence: medium
- Basis: 读取已验收 role-view/exec-contract 与 dispatch/run 选项，新增一层 CLI 与 opt-in 提示模式、1 个新测试文件及全套验证；不改核心算法，无真实调用。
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
- question: 是否按本范围签收并交给 setup 后的独立 builder 实现 B4 role-view 的普通入口？
- options: A（签收并进入 setup）/ B（要求缩小或调整入口与写集后再审）
- recommendation: A：只新增 opt-in 入口和测试，默认 full 保持不变，能离线验收。
- consequence: 签收不等于批准真实模型/预算；交付后仍需独立审计与 lead 判定。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

