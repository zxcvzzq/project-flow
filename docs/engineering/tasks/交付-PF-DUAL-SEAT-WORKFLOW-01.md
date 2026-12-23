---
title: 交付-PF-DUAL-SEAT-WORKFLOW-01 · 双席复核工作流 MVP（离线）
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dual-seat-workflow-01
last_verified: 2026-12-23
verified_against: ab1b87087837b06501fe323f6a2ffdcd9870467a
---

# 交付-PF-DUAL-SEAT-WORKFLOW-01

## 一句话结果

新增普通 `flow dual-seat run/status` 入口：显式 schemaVersion=1 plan 绑定 builder 席与独立 clone 的只读 auditor/reviewer 席，按顺序直接复用现有 runTask（提示、receipt、check-return、只读 executor gate）并原子持久化状态与完整结果；离线 fake executor 集成测试从真先红 exit1（25 fail）到后绿 exit0（26/26），定向、typecheck、docs:check、task validate、独占全量 check 通过；结论 READY_FOR_REVIEW，待 lead 独立审计。

## 变更文件

- `src/core/dual-seat.ts`
- `src/commands/dual-seat.ts`
- `src/cli.ts`
- `tests/dual-seat.test.ts`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/red-before.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-after.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-attempt-1.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-attempt-2.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-attempt-3.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-attempt-4.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-attempt-5.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/targeted-tests.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/typecheck.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/docs-check.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/task-validate.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/npm-run-check.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/npm-run-check-interrupted.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/process-sampling.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/process-sampling-interrupted.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/scope-diff.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/receipt-helper-check.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/check-return.txt`
- `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 已实现（待独立审计） | `flow help`、`flow help dual-seat`、`flow dual-seat --help` 可发现 run/status 且写明非 OS 沙箱；plan 严格固定字段/类型/40 位小写 sha/绝对路径/普通文件/seatId 非空互异，坏 JSON、缺/未知字段、类型错、未知子命令/flag、非法值均 exit2 且无状态无进程（双席测试 bad-plan 矩阵 14 例 + 未知 flag/子命令用例）；--dry-run 不建 state-dir、不写 ledger、不启 executor；status 只读；--models 原样传 runTask；旧行为除 cli.ts 注册/帮助外未改。证据 `tests/dual-seat.test.ts`（C1 用例）、`red-before.txt`、`green-after.txt`。 |
| C2 | 已实现（待独立审计） | 预检：state-dir 不存在且不在两 workdir 内；builder workdir 为普通 git 根目录、HEAD=baseSha、tracked/untracked clean、realpath 独立；reviewer workdir 不存在且父目录存在、不重叠；builder task role=builder、reviewer 角色 auditor/reviewer、taskId 不同；全部 exit2 无状态无进程（各负例测试）。builder 成功需 runTask ok=true/delivered=true/checkReturn.exitCode=0 后再验 clean、HEAD=D≠baseSha、D 是 baseSha 后代，否则 failed 且不启 reviewer（失败、未 commit、commit 后 dirty 三例）。之后仅本地 `git clone --no-local --no-hardlinks`（GIT_ALLOW_PROTOCOL=file）+ `checkout --detach D` 建新 reviewer clone，验证 HEAD=D 与独立 git common-dir；baseline.json 记录两工作区受保护文件 sha256 快照；reviewer 后仅允许 reviewer task.allowed_paths 内本任务 receipt/evidence 普通文件新增/修改，越界源码/文件、删除、builder workdir HEAD/文件/结果改动分别稳定 code 失败；builder HEAD/文件全程不变已测。help/回执如实写“路径/进程/角色能力层，非 OS 沙箱，不能防 chmod 等”。 |
| C3 | 已实现（待独立审计） | 顺序调用 runTask 各一次（fake executor event log 仅 2 行：builder→reviewer，executor 在启动时读到状态 builder_running→reviewer_running），未自写简化代理；reviewer 成功条件同现有 runTask；失败不自动重试/回滚/删 clone/删状态。state.json 经 writeFileAtomic 临时文件+rename 原子替换：builder_running→reviewer_running→completed/failed；failed 终态记录 phase、稳定 code、message。退出码 completed=0；运行失败=1 且 state.failed；输入/冲突/state-dir 已存在=2 无状态无进程；同 state-dir 重跑 exit2 且 state 字节不变。completed 要求 `## Review conclusion` 首行/下一行三选一，记录 reviewDecision；CHANGES_REQUESTED/BLOCKED 仍 exit0 completed、不表示 lead 采纳；缺失/非法结论 failed（review_conclusion_invalid）。 |
| C4 | 已实现（待独立审计） | state-dir/builder-result.json 与 reviewer-result.json 分别写入 serializeRunResult 的完整真实 RunResult（含 schemaVersion、attempts、runEvidence 等原样字段），state 中 resultSha256/receiptSha256 与实际文件一致；seats 分别含 seatId、role、taskId、runId、profile、model/modelKnown、attempts、usageSummary/usageKnown/usageSource、receiptPath、receiptSha256、resultSha256、startedAt/endedAt、workdir realpath、gitCommonDir、commit/baseHead/reviewHead。两 runId 存在且不同、taskId/role/receipt 不同已测；state.handoff 记录 builderCommit D、reviewerBaseHead、reviewHead=D；两 git common-dir 独立已测。fake executor 缺 usage 时原样保留 runTask 的真实 usageSummary（metrics 全为 null、byResolvedIdentity 记录 provider/model=null 未知事件，另 usageKnown=false，不填 0）。无 runEvidence 时 session={source:"runId",logicalSessionRef:runId,invocationId:null,sessionId:null}；有则原样保留 sessionId/invocationId 并标 runEvidence（该分支本轮未真实触发，见未验证）。seatsBySeatId 可按 seatId 独立读回；baseline.json 与 state.protectedBaseline 记录受保护文件基线摘要。 |
| C5 | 已实现（待独立审计） | 新增离线 `tests/dual-seat.test.ts`（node:test/assert、临时 git clone、fake node executor/models、临时 state-dir，无真实模型/网络/宿主），26 个独立 test 覆盖任务书列出的全部场景并覆盖 reviewer role=reviewer。真先红：实现前 `node --test tests/dual-seat.test.ts` exit1，tests 25/pass 0/fail 25/cancelled 0/skipped 0/todo 0，duration_ms 7815.563458（`red-before.txt`）；最终后绿：exit0，tests 26/pass 26/fail 0/cancelled 0/skipped 0/todo 0，duration_ms 21839.276375（`green-after.txt`）；中间真实试次 green-attempt-1..5 全部保留。定向 113/113 exit0（`targeted-tests.txt`）；typecheck、docs:check、task validate、receipt-helper、check-return、独占 npm run check 真实结果见验证证据。 |
| C6 | 已实现（待独立审计） | 写集仅 allowed_paths：新增 src/core/dual-seat.ts、src/commands/dual-seat.ts、tests/dual-seat.test.ts，修改 src/cli.ts（仅注册/帮助/usage 映射），新增 evidence 日志与本回执；未改任何旧任务/评审/账本/计划/配置/run/dispatch/check-return/role-view/loop/planner/budget/evidence core；无新依赖、无符号链接、无二进制；`git diff --check` exit0；staged scope 与 task validate、check-return、receipt-helper、typecheck、docs:check、独占 npm run check 真实 exit/数字见验证证据（`scope-diff.txt` 等）。结论仅 READY_FOR_REVIEW，不声称 ACCEPTED；真实模型/OS 隔离/身份/并发/重试/预算/面板/C6 自动派单/C5 等按任务书未验证，需另派独立 auditor。 |

## 验证证据

- 工作目录（cwd）：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01`，branch `pf-dual-seat-workflow-01`，PF_SETUP_OID/base `ab1b87087837b06501fe323f6a2ffdcd9870467a`，实现与回执均在本地 worktree 内，未 push/gate/merge。
- 先红（实现前）：`node --test tests/dual-seat.test.ts` → exit **1**，tests **25** / pass **0** / fail **25** / cancelled 0 / skipped 0 / todo 0，duration_ms **7815.563458**；日志 `red-before.txt`（真实运行；当时实现文件尚不存在，测试因命令未注册/断言不符而红）。
- 中间试次（真实保留，不隐藏失败）：green-attempt-1（25 fail）→ 2（7 pass/18 fail）→ 3（12/13）→ 4（23/2）→ 5（25/0）→ 最终 green-after（26/0）。失败原因均为实现接线后测试夹具/约定修正（任务 package estimate.fallback=[] 非法、收据需含判据 C1、handoff.reviewerBaseHead 未赋值、usageSummary 的 byResolvedIdentity 用真实未知事件而非空数组），未修改判据、权限或任务包；每次保留原始日志文件。
- 后绿（最终实现）：`node --test tests/dual-seat.test.ts` → exit **0**，tests **26** / pass **26** / fail **0** / cancelled 0 / skipped 0 / todo 0，duration_ms **21839.276375**；日志 `green-after.txt`。
- 定向：`node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts` → exit **0**，tests **113** / pass **113** / fail **0** / cancelled 0 / skipped 0 / todo 0，duration_ms **23919.188041**（cwd 同上）；日志 `targeted-tests.txt`。
- `npm run typecheck` → exit **0**（tsc --noEmit 无输出）；日志 `typecheck.txt`。
- `npm run docs:check` → exit **0**（文档校验通过（启动包 v4.6，工具 0.1.0））；日志 `docs-check.txt`。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --json` → exit **0**，ok=true，errors=[]，warnings=[]；日志 `task-validate.txt`。
- `git diff --check` → exit **0**；写集核对 `git -c core.quotePath=false diff --name-status --no-renames ab1b...` + 未跟踪文件均只含 allowed_paths 新文件与 cli.ts 修改（见 `scope-diff.txt`）。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md --json` → exit **0**，ok=true，findings=[]（机械预检通过，不代替独立验收）；日志 `receipt-helper-check.txt`。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md --base=ab1b87087837b06501fe323f6a2ffdcd9870467a --json` → exit **0**，ok=true，errors **0** / warnings **1**（仅 CR-12 warning：回执自身被声明而 diff 按规则排除回执；无 error）；日志 `check-return.txt`。
- 独占 `npm run check` → exit **0**，typecheck 通过 + tests **2496** / pass **2496** / fail **0** / cancelled 0 / skipped 0 / todo 0，duration_ms **326535.405375**（cwd 同上；日志 `npm-run-check.txt`）。启动前/运行中 19:15:01、19:16:35、19:20:12 的 ps 采样均只有单链 `npm run check → npm test → node --test tests/*.test.ts`（PID 68671→68731→68761），无其它 full check/重复测试进程；采样见 `process-sampling.txt`。更早一次 full check 因工具外层 120s 超时被打断（tests 1178/pass 1102/fail 0/cancelled 76，exit 未取得），原试次保留在 `npm-run-check-interrupted.txt` 与 `process-sampling-interrupted.txt`，不计为通过，已独占复验成功。
- 其它负例/边界均由 `tests/dual-seat.test.ts` 的 26 个 test 覆盖：坏 plan 14 变体、未知 flag/子命令/缺值、17 类预检拒绝与冲突、builder 三类失败不启 reviewer、reviewer 只读 gate 拒绝且未执行、reviewer 改源码/越界/改 builder 失败稳定 code、结论缺失/非法、CHANGES_REQUESTED/BLOCKED 完成、dry-run 无写入、status 成功/失败只读、缺 usage 不为 0、两 runId 不同、--models 透传与默认解析、reviewer 角色 auditor/reviewer 均接受。

## 未验证

- 真实模型/真实外部 executor 的成功路径、真实提示词/用量与任何质量或费用收益：未验证；本任务只跑 fake node executor 与临时本地 git clone，不调用真实模型、网络或宿主，不构成真实模型验收。
- runEvidence 返回真实 sessionId/invocationId 的分支：代码保留原样字段并标 source=runEvidence，但 dual-seat MVP 不启用 run-evidence 选项且离线 fake 没有该返回值，因此该分支未被真实运行覆盖；无 runEvidence 时以 runId 作 logical session ref 并标 source=runId 已测。
- OS 级沙箱/恶意用户越权（如 chmod、读取 clone 外主机文件、资源限制）：未实现未验证；MVP 仅为路径/进程/角色能力层，help 与回执已如实声明。
- 并发多用户/同 state-dir 并发锁与竞争、自动重试/回滚/恢复、失败后清理 clone/状态：按 non-goals 未做未验证（MVP 明确不自动重试/回滚/删除）。
- 预算台账/托管 run-evidence/真实签名与组织身份/供应商账单/C5 面板/C6 自动派单与席位调优评估：非本任务，未做未验证。
- 非 macOS 平台（Windows/PowerShell、路径大小写/盘符、文件系统语义）与真实网络文件系统：未验证；仅在当前 macOS 本机离线环境实跑。
- `flow run`/`flow dispatch` 默认与 role-view 模式、`check-return`、`task validate` 行为不变仅由现有回归测试（定向 113 项与全量 2496 项）覆盖，未在本回执中作独立审计结论；真实模型验收须另批独立 auditor（建议 PF-DUAL-SEAT-WORKFLOW-01-AUD）与 lead 采纳后再议。

## 自决记录

- 决策：plan 解析、预检全部通过前不创建/写 state-dir；任一预检失败 exit2、无状态无进程。理由：C1/C2。影响：冲突/输入错误不产生部分状态；state-dir 已存在时不覆盖。
- 决策：`status` 对可读的 failed 状态返回 exit0、ok=true（读取成功），以持久化 `status:"failed"` 与 `error:{code,message}` 报告工作流失败；仅 state 缺失/坏 JSON/形状非法返回 exit2 ok=false。理由：C1 只规定 status 对不存在/坏 JSON exit2 且只读，未规定 failed 状态查询退出码。影响：调用方用 status/error 判定工作流结果。
- 决策：reviewer 允许改动集合 = reviewer task.allowed_paths 匹配且仅限本任务 receipt `docs/engineering/tasks/交付-<reviewerTaskId>.md` 与 `docs/engineering/evidence/<reviewerTaskId>/` 下普通文件新增/修改；删除、symlink、其它路径、空目录之外的越界均算 `reviewer_boundary_violation`；builder workdir HEAD/文件/ common-dir 改动为 `builder_workdir_mutated`；builder-result.json 改动为 `builder_artifact_mutated`；reviewer HEAD 变动为 `reviewer_head_changed`。理由：C2 允许集合与稳定 code。影响：仅 reviewer 自身证据/回执可改。
- 决策：builder/reviewer 任务必须配置 delivery.checkReturn=true（runTask 返回 checkReturn.exitCode=0 才可能成功）；缺失按 not_delivered 失败。理由：C2/C3 把 checkReturn.exitCode=0 列为成功条件。影响：未配置 checkReturn 的任务无法完成双席闭环。
- 决策：state 每席原样保存 runTask 的真实 usageSummary 对象（缺 token 时各 metric.sumKnown=null，byResolvedIdentity 仍记录 provider/model=null 的未知事件），并加 usageKnown=false、usageSource="runTask.usageSummary"；不把未知改写成 null 对象或 0。理由：C4 要真实值、未知不得填 0。影响：下游按 usageKnown/字段值识别未知。
- 决策：builder 成功后仍独立复核 workdir clean、HEAD=D≠baseSha、D 是 baseSha 后代（即使 runTask 已报 ok/delivered）；reviewer 后先做 builder 完整性、reviewer HEAD/边界检查，再查 runTask 成功与结论。理由：C2 要求在现有交付路径之后再验，越界需稳定 code 而非只报 not_delivered。影响：commit-then-dirty 等会被稳定 code 拦截。
- 决策：双席 run 的 `--models` 原样传给两次 runTask（未传则沿用 flow run 默认解析 cwd 下 models.json）；runTask 抛错（如 writable reviewer 被现有只读 gate 拒绝）持久化 failed + 稳定 code（`reviewer_readonly_gate`/`builder_run_error`/`reviewer_run_error`）exit1。理由：C1/C2/C3。影响：错误可审计且不启动后续席位。
- 决策：交付在任务允许的 worktree 内本地 commit（不 push/gate/merge）；只改 allowed_paths，证据日志保留真实失败/中间试次。理由：lead 派工与 delivery.requireCommit=true。影响：分支 pf-dual-seat-workflow-01 上留交付 D。

## 需要人工复核

- 请 lead 与独立 auditor 重点审阅：双席编排对现有 runTask 的真实复用边界（仅调用公开 runTask、未改 run.ts/dispatch/check-return 等）、reviewer 边界与稳定 code 映射、status 对 failed 状态 exit0 的自决、usageSummary 未知表示及本回执列出的未验证项；本回执不声称 ACCEPTED，真实模型验收须另行派发独立审计与批准。

## 需要决定

无

## 经验系统交付检查

- 任务书给定检索记录：operator.state=ok、entries=12、kit.state=unavailable（通用经验目录不存在，未检索、不称无匹配）；隔离/状态机无直接命中，证据/测试命中 OP-006/012/003/008/009 与 L-001。
- 采纳 OP-008：全量 check 在独占、无重复 full check 负载下实跑（前/中/后采样见 process-sampling.txt），打断试次保留并复验；采纳 L-001：新增集成测试直接经同一 CLI→runTask→check-return 成功路径验证成功与边界，不复制简化代理/判定。
- 按任务书拒绝 OP-012（本任务无 budget reserve/begin 生命周期集成）、OP-003（不使用 linked worktree 共享 hooks，本任务用独立本地 clone）、OP-006（doc_impact 交叉核对不扩大范围，仅按任务书写 note/回执）。
- 新增经验：无新增（未新建 GEN-*）；`## 本次发现` 写无新增。

## 本次发现

无新增
