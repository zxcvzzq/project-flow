---
title: "PF-RUN-BUDGET-01 · E1-B1：前台 flow run 的预算闸离线接线（显式批准、预留、结算）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 377e1c74ca7f99a0f44a535042c89bd9d2daee20
authoring:
  seat: Astra
  output_ref: astra-01/PF-RUN-BUDGET-01/v1
  content_sha256: 4a32e1672cce45fe2b3afdd19711825d38a418ed437af707af97e16dcb059644
---

# PF-RUN-BUDGET-01 · E1-B1：前台 flow run 的预算闸离线接线（显式批准、预留、结算）

> 状态：Astra E1-B 第一片草案；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核并另行 setup 后签发。本包不是 E1-B 全部，也不是完整 E1 收口。

## 1. 定位、基线与已核事实

- 作者观察 H：`377e1c74ca7f99a0f44a535042c89bd9d2daee20`（tree `42d0536f3dfbe9b09e480be2e5c6d93230d53f38`，main）。这是 E1-A + 审计已验收并 gate 的主线；真实施工基线以 lead 冻结 setup S（PF_SETUP_OID）为准，`delivery.base: HEAD` 由执行入口派工时解析。
- E1-A 已把用户侧 authoring/admission 接入四入口，但 **没有** 接 budget-gate；E1-B 未做，E1 整项仍 BLOCKED/未收口。本包只做 E1-B 第一片（前台 flow run 预算闸），不把“E1-B”或完整 E1 写成已可收口。
- 已读当前源码：`src/cli.ts:916` `runRun` 解析 `--task/--profile/--models/--dir/--role-card/--book/--dry-run/--policy/--managed/--cmd/--ledger-root/--json`，`--managed` 分支在 956 转 `acceptManagedRun`（961），前台在 985 调 `runTask`。`runTask` 在 `src/commands/run.ts:444`；`runId` 在 698；attempt 循环 718 起；queue 行 804、start 行 819 在 `spawnSync` 824 之前；usage 在 1045，quota 行 1074，fallback 在 1109。当前没有任何 budget 调用、选项或 `budget` result。这些是接入点事实，不是效果声明。
- 已读已验收 `src/core/budget-gate.ts`：`replayLedger` 320、`planReserve` 509、`planSettle` 551、`runBudgetStatus` 855、`runBudgetReserve` 864、`runBudgetSettle` 930；账本为显式路径 append-only JSONL、存在一个 active、失败即 fail closed、无 reset/recharge。该文件和 CLI 在本包只读。
- 已验收 `run-evidence`/`run-continue` 本包不接：`run-evidence` 需独立 clean checkout（同 git common-dir 也拒）且 I/O 现仅在未导出的 `src/tools/run-evidence.ts`；`run-continue` 需 `completion`/`output=truncated`/`sessionId`/caps 等 runner 尚无的显式观测，且当前 runner 永远 fresh invocation（`FLOW_SESSION_ID` 仅记录）。因此本包不做这两片，详见 README 的 E1-B 清点与范围问题。

## 2. 本包要实现的预算契约（给 builder）

1. 在 `src/cli.ts` 的 `runRun` 加 `--budget-ledger=<file>` 与 `--budget-approval-ref=<ref>`，两者成对；`RunOptions` 加可选字段并传入 `runTask`。只有两者都非空才启用。缺一/空/坏 ledger/approval 不符等按 `RunInputError` 风格 exit 2 且无栈。与 `--managed` 共用给必须 exit 2，不能静默忽略（managed 不在本包）。未给时不读不写 ledger，旧行为完全兼容。
2. 显式 ledger 必须由已验收 `PF-BUDGET-GATE-01` 的 `init` 预先建立；runner 不得自动 `init`，不得读取环境/默认/上一轮额度。调用前用 `replayLedger`/`runBudgetStatus` 核对存在的 state、approvalRef 与单位；任何坏账本/写失败 fail closed 不修复。`--dry-run` 带预算选项不得 reserve/settle/加锁/改账本。
3. 每次非 dry-run attempt 在写 runner 的 queue/start 行前（`run.ts` 的 804/819）且 `spawnSync`（824）之前 reserve 一次；reserve 的金额只能由 gate 的 perRequestCap 决定。requestId 必须由本次 runId 与 attempt 编号构造（任务书冻结为 `pf-budget:<runId>:attempt:<attempt>`，只含安全字符），同 run attempt 唯一、不得重用于 fallback/new attempt。gate 拒绝就不写该 attempt 的 lifecycle/quota 行、不 spawn、不尝试后续候选。
4. 每个已成功 reserve 的 attempt，结束（成功的 receipt 校验/退出码 0、非 0、quota/auth、timeout、spawn error、本地校验失败）都必须用同一 ledger+requestId settle 一次，且在下一 attempt 的 reserve 前完成。若 reserve 成功后本地代码抛错，先按 incomplete/缺 usage 结清再上报。预算 gate 已经保证重复 settle 的幂等/冲突，runner 不能再扣一次。
5. 结算的完成/usage 必须保守：只有 spawn 返回 status 非 null、非 timedOut、无 spawn error 才按 complete 尝试；否则 incomplete/缺 completion。只有账本的 `unit === "tokens"` 且 `captureRunUsage(...).tokens.total` 是已知非负安全整数，才把该 total 作为 usage；否则 usage 必须缺失/null → gate 按 per-request-cap 最坏结算。不得用 duration、估算、部分 token 字段填造 usage。超支/结算失败不得继续候选/自动重试/充值/reset。
6. 预算启用时，`RunResult` 和 `--json` 输出须带可读回的 `budget` 摘要：authority=`local-only`、approvalRef、unit、每次 attempt 的 attempt/requestId/charged/reason/exceeded（字段名可按当前结果命名；语义必须存在）。没有启用时不要改变旧输出类型或 JSON 结构。所有金额只代表本地保守记账，不是官方账单/供应商强制上限。

## 3. 写集与禁止范围

- allowed_paths（只有这些可写）：`src/core/run-budget.ts`（可选纯 helper）、`src/commands/run-budget.ts`（共享预占/结算/结果 helper）、`src/commands/run.ts`、`src/cli.ts`、`tests/run-budget.test.ts`、`tests/run.test.ts`、`docs/engineering/evidence/PF-RUN-BUDGET-01/**`、`docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md`。
- 其余全部只读；不得改 `src/core/budget-gate.ts`、`src/tools/**`、`src/commands/managed-job.ts`、其它命令/核心、旧任务/回执/证据、配置、文档、账本。若发现必须改别的文件就停报 lead，不要扩写集。
- 不得改 `src/commands/managed-job.ts`；`--managed` 不被当作本包范围，混用预算 flag 必须失败。`run --managed` 的预算/证据/续写留给后续独立包。

## 4. 判据（C1–C6，与 task JSON 同文）

- **C1** 现状、选项与兼容边界。在 main 377e1c7 的 `src/cli.ts:916` `runRun` 与 `src/commands/run.ts:444` `runTask` 上接前台 flow run 预算：新增成对选项 `--budget-ledger=<file>` 与 `--budget-approval-ref=<ref>` 并透传 `RunOptions`，只有两者都给出且非空才启用。缺一、空值、文件不可读、`replayLedger` 失败或 `state.approvalRef !== 显式 ref` 时，须在任何 attempt 账本/子进程副作用前按既有输入错误结构 exit2（无栈），不能默认 cap、自动 init/reset/recharge。不得接 `run --managed`：与 `--managed` 同时给出必须 exit2，不能静默忽略；不得修改 `src/commands/managed-job.ts`。未给这两选项时不得读写预算账本，旧 run 输出、退出码与既有测试完全保持；`--dry-run` 带有效选项时也不得 reserve/settle、加锁或改账本字节（至多只读检查）。`node src/cli.ts help` 或 flow run usage 须列出新选项。证据 `docs/engineering/evidence/PF-RUN-BUDGET-01/C1.md`。

- **C2** 实际预占与拒绝先于副作用。`runTask` 每次非 dry-run attempt，在现有 `writeAttemptLifecycleRow` 的 queue/start（baseline `run.ts:804`、`:819`）之前且在任何 executor `spawnSync`（`:824`）之前，调用验收的 `runBudgetReserve(ledger, requestId)`。`requestId` 必须由 runId 与 attempt 号构造、每 run×attempt 唯一且非空（在任务书冻结字面格式），不得跨 attempt 复用或让调用者自报较小金额；预留额只能由账本 perRequestCap 决定。仅当 gate `exitCode===0` 且 `ok:true` 方可继续；`INSUFFICIENT_REMAINING`、`ACTIVE_REQUEST_EXISTS`、`EXCEEDED`、重复/损坏/锁失败等拒绝必须使本次运行非 0 且含稳定 gate code，当前 attempt 不写 agent-runs/quota/runs 行、没有 queue/start、没有子进程 marker，并且不试后续候选；拒绝不得新写账本字节。成功预留后账本恰有一个 active；另一进程或先前悬挂 active 必须拒。用临时 ledger 与假本地 executor（无网络/真实模型）验证。证据 `docs/engineering/evidence/PF-RUN-BUDGET-01/C2.md`。

- **C3** 结束后结算、usage 映射与可审计结果。每个已成功 reserve 的 attempt 必须在同一次 runTask 返回前、且下一次 attempt/新 reserve 前，用同一 ledger 与 requestId 调用 `runBudgetSettle` 处理结果，覆盖 exit 0、非 0、quota/auth、timeout、spawn error 与 receipt/交付校验路径。只有进程正常终止（spawn 返回 status 非 null、无 timedOut、无 spawn error）才可按 `complete` 提交；超时、spawn error 或未知按 `incomplete`/缺 completion 提交。仅当账本 `unit` 严格为 `tokens` 且 `captureRunUsage(...).tokens.total` 是已知非负安全整数时，可将该 total 作为 usage；否则必须用缺失/null usage，让 gate 按 per-request-cap 最坏结算；不得用 duration、估算或部分字段自造 usage，不得把本地记录写成官方账单。若结算 `exceeded` 或失败，必须如实记录并停止后续候选，不自动重试/充值/reset。仅在启用预算时在 `RunResult` 与 `--json` 输出中给出 `budget` 摘要（至少 authority:`local-only`、approvalRef、unit、每 attempt 的 attempt、requestId、charged、reason、exceeded）。证据 `docs/engineering/evidence/PF-RUN-BUDGET-01/C3.md`。

- **C4** 预留后的本地失败与账本不变量。任何 reserve 成功后的正常返回或抛出路径（含后续 receipt 校验/本地写入失败、结算失败、超支）都必须 try/finally 或统一收尾，先尝试 settle 为 incomplete/缺 usage 的最坏结果，再向调用者报告；不得无条件遗留 active。预算账本 corrupt/锁或写入失败必须 fail closed：不截断、不修复、不跳过、不 re-init；不得吞掉 ledgerDiagnostics/错误。重复结算必须依赖 gate 自身的幂等或冲突拒绝，不得手工二次扣；对已拒绝的 reserve 不得留下新事件。被外部硬杀导致无法结清的情况要如实写为需人工处理，不伪称已自动恢复。测试覆盖预留后抛错/下游校验失败、settle 失败、partially known usage、0 usage 与超支阻断。证据 `docs/engineering/evidence/PF-RUN-BUDGET-01/C4.md`。

- **C5** 离线测试与全量自检。新增 `tests/run-budget.test.ts`（node:test/assert、临时目录/临时账本/假本地 executor，无网络/真实模型）至少覆盖：缺一 flag/空值/坏账本/approvalRef 不符/`--managed` 混用均 exit2 且不改账；预算不足边界与 another active；成功 attempt reserve→settle 后 spent/active/charged；已知 tokens total 的 complete 实结与 0 usage；未知/缺失 usage、timeout、spawn error 的最坏全额；quota fallback 每 attempt 新 requestId、不足即停；dry-run 与无 budget flag legacy 均不改账；拒绝不 spawn、不写 attempt 账本；预留后本地失败仍结清；不二次扣、不自动 retry。至少 18 个测试。cwd 仓库根：`node --test tests/run-budget.test.ts tests/run.test.ts` exit 0，`npm run typecheck`、`npm run docs:check`、`npm run check` exit 0（全量按 OP-008 独占运行；若仅因沙箱受限无法跑，原样记退出/错误为未验证交 lead 复核，不能绕过）。证据 `docs/engineering/evidence/PF-RUN-BUDGET-01/C5.md`。

- **C6** 范围、交付门与只读边界。相对 lead 冻结的 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 只允许 `src/core/run-budget.ts`（可选纯 helper）、`src/commands/run-budget.ts`、`src/commands/run.ts`、`src/cli.ts`、`tests/run-budget.test.ts`、`tests/run.test.ts`、`docs/engineering/evidence/PF-RUN-BUDGET-01/**`、`docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md` 的普通文件；不得改 `src/core/budget-gate.ts`、`src/commands/managed-job.ts`、其它入口/核心/旧任务/回执/证据/文档/配置，无新依赖、无符号链接。`node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --json` exit 0。按 delivery 合同形成本地受测提交 D 与十节完整回执（真实命令/退出码/证据、未验证、自决记录、需要人工复核、需要决定、经验检查、本次发现）；不 push、不 gate；缺前置、基线不一致或范围要扩须停报 lead。证据 `docs/engineering/evidence/PF-RUN-BUDGET-01/C6.md`。

## 5. 必须读取的来源（`required_reading`）

- `AGENTS.md` — 角色、路径、交付、经验与硬线
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md` — 本任务书（派工冻结版）
- `docs/engineering/tasks/PF-BUDGET-GATE-01.task.json` — 已验收预算闸合同与边界
- `docs/engineering/tasks/任务书-PF-BUDGET-GATE-01.md` — 预算闸判据与已知前置
- `docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md` — 预算闸实际API/命令/回执先例
- `docs/engineering/evidence/PF-BUDGET-GATE-01/**` — 预算闸 C1–C6 与真实 CLI 证据
- `src/core/budget-gate.ts` — BudgetState / runBudgetStatus / runBudgetReserve / runBudgetSettle / replayLedger（只读，不改）
- `src/tools/budget-gate.ts` — 已验收独立 CLI 的选项与退出码（只读，不改）
- `src/commands/run.ts` — runTask 生命周期：dispatch/runId、attempt 循环、queue/start、spawnSync、usage、settle 槽、fallback（只读）
- `src/cli.ts` — runRun 的 parseArgs/RunOptions/异常到退出码映射（接线点）
- `src/commands/dispatch.ts` — runTask 所调用的 dispatch/admission 前置与副作用顺序（只读）
- `src/core/run-usage.ts` — RunUsage 字段、未知/null 与 tokens.total 语义（只读）
- `src/core/lock.ts` — budget-gate 已用 withLock 的跨进程锁语义（只读）
- `src/core/models.ts` — 模型/executor/超时与 failure 分类（只读）
- `src/core/e1-admission.ts` — E1-A 已验收的共享准入纯判定（只读）
- `src/commands/e1-admission.ts` — E1-A 已验收的单快照 capture（只读）
- `tests/run.test.ts` — 现有 runTask 生命周期/账本/timeout/回退测试（只读，可在新任务内增补）
- `tests/budget-gate.test.ts` — 预算闸现有行为与临时账本测试（只读）
- `docs/DESIGN.md` — 现有命令、数据流和只读边界（资料，以现行源码为准）

## 6. 停止点、红线与非目标

- 任何缺显式 ledger/approval/可用账本、账本损坏、锁/fsync 失败、reserve 拒绝、approvalRef 不符、或结算不可执行：立即停并 fail closed，不绕、不修账、不自动充值/重置。
- 若需要改变已验收 `PF-BUDGET-GATE-01` 的语义、需要默认额度或真实预算来源、或要求扩展到 managed/evidence/continue -> 停报 lead，退回 Astra 改包；本包不得越权放宽。
- 没有实际 budget 批准、没有真实模型/网络授权；本地 token total 与本地 ledger 不得被写成官方计费或供应商限制。
- 不得跑真实模型/宿主、不得 push/gate、不得改其它任务/账本；失败/未验证如实写。

## 7. 经验、文档影响与交付

2026-12-23 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --tag=<预算|账本|原子|崩溃|写入|纯函数|并发|测试|回执|校验|runner> --limit=5 --json`。operator.state=ok（9 条）；命中：写入→OP-001、OP-007；纯函数→OP-001、L-001、L-002；并发、运行→OP-008；测试→OP-003、OP-008、OP-009、L-001；回执→OP-006、L-002；校验→OP-002、OP-006、OP-009；运行→OP-005、OP-008；预算/账本/原子/崩溃/runner 无命中。project 来源可返回 L-001/L-002；kit.state=unavailable（配置的通用经验目录不存在，未检索，不能写“无匹配”）。注入 OP-001、L-002、OP-008；其余 rejected。未改账本/kit，added=[]。

- 采纳 OP-001（operator; tag 写入）：预算账本是跨 run 的持久共享状态：显式 ledger 路径/单写锁/读回重放由已验收 gate 提供，本包只在明确的开始/结束边界写它，不把读路径无副作用的 status 与 reserve/settle 混同。
- 采纳 L-002（project; tag 回执）：缺 usage/缺完成标记必须按最坏 per-request-cap 结算，不能默认 0；用已验收 gate 的共享语义并以正反测试锁。
- 采纳 OP-008（operator; tag 并发）：本包 C5 要跑全量；沿已验收 op 只在独占时运行，不把并发 load 误红归因代码。

- OP-007：dev-server HMR 忽略策略与预算接线无关。
- OP-009：临时锁文件与最终快照顺序属于 run-evidence 封存，本包只调用预算 gate 的既有锁。
- OP-006：doc_impact 核对由现有 check-return 管；本包只有 note，不改该机制。
- OP-002：本包不新增依赖 stderr 的非阻断 warning，预算拒绝走既有输入错误。
- OP-003：不安装 git hook、不涉及 linked worktree hook 路径。
- L-001：跨入口复用主要针对共享判定的多个实现；本包前台只调用已验收 gate，不另造第二份判定。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：本包只新增内部预算接线 helper、runner/CLI 接线改动、测试、证据与回执；run usage/help 在 src/cli.ts 内更新，但不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档。四入口文档与帮助统一在后续任务同步，因此无必须更新的既有文档。
- 回执：`docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md`，按 task JSON `output_schema.sections` 十节（顺序）：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。逐条列真实命令、退出码、关键输出、证据路径；未验证逐项写明。
- delivery：requireCommit=true，checkReturn=true，base=HEAD（执行入口派工时解析为固定 S，手工 check-return 用完整 S）；只做本地提交，不 push、不 gate。
- estimate：150 分钟 primary + 90 分钟 extension，confidence=medium；calls=null、tokens=null。只是估算，不是调用或花费授权。

## 8. 判据执行角标（baseline main 377e1c7；builder 开工须重核）

- C1/选项：`src/cli.ts:916–990`（runRun）、`src/commands/run.ts:116–140`（RunOptions）与 444（runTask）。
- C2/C3/ C4：`src/commands/run.ts:698`（runId）、718–824（attempt 循环与 spawn）、1045–1109（usage、quota 行、fallback）；`src/core/budget-gate.ts` 的真 API 必须再次读回首确认。
- C5：新增 tests/run-budget.test.ts + 既有 tests/run.test.ts；全量测试按 OP-008 独占，自己不要并发。
- C6：实际 diff 与 checkout clean 是唯一写集证据，不能用回执自报替代。

## 9. 自检命令（cwd 仓库根）

- `node --test tests/run-budget.test.ts tests/run.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`
