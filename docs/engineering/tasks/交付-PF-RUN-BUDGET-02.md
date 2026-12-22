---
title: 交付-PF-RUN-BUDGET-02
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder
last_verified: 2026-12-23
verified_against: 33c03b34e08f0e08132104f1371d6a1d1b21b284
---

# 交付-PF-RUN-BUDGET-02 · E1 剩余片：managed run 的显式预算闸生命周期接线

## 一句话结果

在显式 `--budget-ledger` + `--budget-approval-ref` 同时给出且非空时，将该本地预算绑定冻结进既有 plan_frozen，并在 accept 首启、queued job start、quota handoff、soft/hard takeover 每次 launch 之前以 `runBudgetRequestId(runId, attempt)` reserve、在退出观察/取消/takeover/本地异常时以缺 usage+incomplete 的最坏 perRequestCap settle；无预算 flags 的旧 managed 行为与输出保持不变，全部离线假 executor 测试与全量检查通过。

## 变更文件

- `src/cli.ts`
- `src/commands/managed-job.ts`
- `src/commands/run-budget.ts`
- `src/core/run-budget.ts`
- `tests/managed-job-budget.test.ts`
- `tests/run-budget.test.ts`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/C2.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/C3.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/C4.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/C5.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/C6.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/docs-check.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/full-check.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/help.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/red-before-green.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/scope-check.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/targeted-tests.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/task-validate.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-02/typecheck.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 选项与兼容边界 | PASS（本地实现+离线测试） | `src/cli.ts` 仅解除 managed 与显式 pair 互斥并透传；`src/commands/managed-job.ts:588-601` 在任何副作用前只读 `resolveRunBudget`，缺一/空/缺失/损坏/replay 失败/approvalRef 不符走 `ManagedJobInputError` exit 2、input 错误结构、无栈、稳定 code、零副作用；help 更新；无 flags legacy 输出无 budget 且不读账本；旧互斥保留。8 个输入拒绝/legacy/互斥测试 + run-budget.test.ts 正向兼容断言。证据 `C1.md`。 |
| C2 冻结计划与启动前预占 | PASS | `ManagedRunBudgetBinding` 以可选字段随既有 `plan_frozen`/`ManagedRunPlan` 持久化（绝对 ledger、approvalRef、unit），旧 plan 无字段即 disabled，未改 core reducer；所有 4 条 launch 路径先 `reserveAttemptBudget` 再 worktree/attempt_started/spawn，首启 reserve 甚至在 ManagedLedger/journal 构造前；拒绝无 attempt_started/worktree/spawn，handoff 拒绝 park 稳定 gate code，reserve 后本地异常先 settle incomplete 再抛。证据 `C2.md`。 |
| C3 结束结算与诚实 usage | PASS | 所有成功 reserve 的结束/取消/takeover（含 unsafe）与本地异常路径用同 requestId settle；无 usage+incomplete → charged=perRequestCap、reason='incomplete'（非 complete-usage），不读 stdout/stderr/duration；settle error/exceeded 不写 succeeded、不继续候选并 park 带稳定 code；启用预算时 accept/start/recover/cancel/stop/status JSON 暴露 attempt 的 requestId/reserved/charged/reason/exceeded/error，未启用保持旧 shape。证据 `C3.md`。 |
| C4 不变量、拒绝与恢复边界 | PASS（硬杀场景除外，见未验证） | 每 attempt 至多一次 reserve/settle；重复 recover/cancel/stop 不双扣不二次 reserve，由 gate 幂等/冲突语义兜底；insufficient/active/exceeded/corrupt/settle failure 全部 fail closed 且无子进程或后续 attempt_started；`job status` 只读（replay 无锁无写），无 supervisor/轮询/定时器。证据 `C4.md`。 |
| C5 离线测试与自检 | PASS | 新增 `tests/managed-job-budget.test.ts` 24 个纯离线用例（≥18），覆盖 C5 列出的全部场景并更新 `tests/run-budget.test.ts`；定向三文件 74/74 exit 0、typecheck exit 0、docs:check exit 0、`npm run check` 2380/2380 exit 0、红-绿对 exit 1→exit 0。证据 `C5.md` 与各 log。 |
| C6 范围、交付门与只读边界 | PASS | 相对 S diff 仅 allowed 的 21 个普通文件、`git diff --check S` exit 0、task validate exit 0；未改 budget-gate/managed-job core/run.ts/job-supervisor、配置/既有文档/任务；无新依赖/符号链接；本地实现提交 D 与证据/回执提交，未 push/gate/merge。证据 `C6.md` 与 `scope-check.log`。 |

## 验证证据

- 红-绿对（`red-before-green.log`）：先红——把新测试文件放入基线 S=`735161787ad170bc553649532a9416cc30f68cb3` 的临时 `git archive` 副本运行 `node --test tests/managed-job-budget.test.ts` → **exit 1**（24 tests / 2 pass / 22 fail）；后绿——在实现提交 D=`33c03b34e08f0e08132104f1371d6a1d1b21b284` 上同一命令 → **exit 0**（24/24 pass，18544.57 ms）。
- 定向：`node --test tests/managed-job-budget.test.ts tests/run-budget.test.ts tests/managed-job-cli.test.ts` → **exit 0**，tests 74 / pass 74 / fail 0，duration_ms 29367.86（`targeted-tests.log`）。
- `npm run typecheck` → **exit 0**（`typecheck.log`）。
- `npm run docs:check` → **exit 0**，输出「文档校验通过（启动包 v4.6，工具 0.1.0）。」（`docs-check.log`）。
- `npm run check` → **exit 0**，tests 2380 / pass 2380 / fail 0，duration_ms 289644.36，wall 291s（`full-check.log`）。按 OP-008 独占单进程执行；第一次调用被 harness 120s 上限中断后确认无残留进程再独占重跑至完成（详见 C5 与自决记录）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --json` → **exit 0**，`ok:true`、`errors:[]`（`task-validate.log`）。
- `git diff --check 735161787ad170bc553649532a9416cc30f68cb3` → **exit 0**；`git -c core.quotePath=false diff --name-status --no-renames S` 仅列 allowed 普通文件（`scope-check.log`）。
- `node src/cli.ts help` → exit 0，含 managed 预算 pair 与最坏结算说明（`help.log`）。
- 提交：实现提交 `33c03b34e08f0e08132104f1371d6a1d1b21b284`；证据/回执提交紧随其后。`check-return` 用 `--repo . --base=735161787ad170bc553649532a9416cc30f68cb3` 在本地提交后自检（结果随交付消息报 lead，不代替 lead gate/独立审查）。

## 未验证

- 外部硬杀（SIGKILL/断电）在 reserve 后、显式 recover/cancel/stop 之前留下的未结 active 不会自动恢复；下一次显式 recover 若干观察进程已结束会按 incomplete 结算，否则 gate 以 `ACTIVE_REQUEST_EXISTS` 如实报冲突。未做真实硬杀自动化，未声称自动恢复。
- `exceeded=true` 的结算分支在 managed 的 incomplete 结算下不会自然出现（gate 对 incomplete 恒 exceeded=false）；代码在 `settleAttemptBudget` 显式检测并 park，但只能用已 exceeded 账本验证其 reserve 被拒（EXCEEDED），未做 incomplete settle 返回 exceeded=true 的运行时注入用例。
- 并发/锁竞争（gate `LOCK_*`/`LIMIT*`）未做 CLI 级故障注入，只复用 gate 既有错误经 ManagedBudgetError/park 透传的路径。
- 真实模型/网络/凭据/官方计费/真实预算批准不在范围，未执行；`charged` 仅为 local-only 最坏保守记账，不代表实际用量或官方账单。
- 仅在当前 macOS worktree 与 Node 环境实跑；未在 Linux/Windows 或其他 Node 版本复跑。
- gate、独立复核与合并由 lead 按流程执行，本 builder 未运行 gate、未 push。

## 自决记录

- 预算绑定作为既有 `plan_frozen`/`ManagedRunPlan` 的可选 `budget` 元数据持久化（绝对 ledger、approvalRef、unit），不新增事件/状态类型、不改 `src/core/managed-job.ts` 的 reducer。
- 初始 accept 的 reserve 放在构造 `ManagedLedger`/journal 之前：reserve 被拒时连空的 job-ledger 分区目录都不创建，`job list` 不出现已受理 job；无 cmd 的 queued accept 不 reserve。
- 输入错误（exit 2，`ManagedJobInputError`，无栈 input 错误结构）与运行期 gate 拒绝（`ManagedBudgetError`，exit 1，JSON 保留 `error.code=conflict`、message 含稳定 gate code、`budget.error.code` 与每 attempt 记录）分离；前者绝不触碰账本/状态，后者不误报为参数错误。
- handoff/takeover 的下一 attempt reserve 拒绝、以及 settle error/exceeded：durable 落 `needs_assignment` intervention，reason 前缀 `budget_reserve_rejected:` / `budget_settle_failed:` / `budget_exceeded:` 带稳定 gate code，并在当次 JSON `budget.error.code` 暴露；accept/job start 的 reserve 拒绝直接抛错 exit 1。
- managed 无任何可信结构化 usage/wait status：settle 统一不传 usage、`completed:false`（incomplete），由 gate 按 perRequestCap 最坏全额结算；不从日志/时长猜 token。settle 在验证交付/记录 succeeded 之前执行。
- 启用预算时把只读 budget 摘要附在 accept/start/recover/cancel/stop drained 与 job status 的结果上（`job status` 只读 replay 账本，不加锁/不写/不改 journal）；未启用时不添加 `budget` 字段以保持旧 shape。
- jobStop 的 drained 条目保留 jobCancel 观察到的 budget error（若最终 recover 无法从账本重新推导），不丢稳定 code。
- 全量 `npm run check` 只保留一个完整运行；第一次被 harness 120s 超时中断后先确认无残留测试进程，再独占重跑至完成（exit 0）。
- 测试全部临时目录/临时已 init 账本/假本地 executor，无网络、无真实模型、无新依赖；未改既有测试文件（除 `tests/run-budget.test.ts` 按 C5 改为正向/兼容断言）。
- 新经验仅写入本回执 `## 本次发现`；`allowed_paths` 不含 `docs/engineering/experience/GEN-*`，未写 GEN 文件，供 lead 复核决定是否入库。

## 需要人工复核

无（标准独立复核由 lead 执行；`exceeded=true` 结算分支与外部硬杀/锁竞争未做运行时注入，见「未验证」）。

## 需要决定

- needs: lead
- blocking: false
- question: 是否依据本次实现、24 个新增离线测试、定向 74/74、typecheck、docs:check、task validate 与全量 2380/2380（exit 0）接受 PF-RUN-BUDGET-02 并进入独立复核/gate/合并流程？
- options: （A）接受并继续流程；（B）要求补某项验证或修改（例如追加 exceeded 结算注入或并发锁故障用例）。
- recommendation: A：C1–C6 已留证、仅 allowed_paths 变更、全量 check 通过；未验证项仅为外部硬杀/运行时 exceeded 注入/真实调用等 non-goal 或环境边界。
- consequence: 接受后 builder 无需再改代码；若独立复核发现真实问题仍可退回修复。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 180 |
| Extension minutes | 120 |
| Source | package |
| Confidence | medium |
| Basis | managed 生命周期接线跨 accept/launchAttempt/recover handoff/takeover/jobStart/cancel；需改 managed job/CLI 和测试，新增至少 18 个离线 fake-executor/临时 ledger 用例与全量自检，无真实模型/网络。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true（已满足：实现提交 D=`33c03b34e08f0e08132104f1371d6a1d1b21b284`；证据/回执在其后的本地提交） |
| checkReturn | true（本地提交后以 `--repo . --base=735161787ad170bc553649532a9416cc30f68cb3` 自检，结果随交付消息报 lead） |
| delivery.base | HEAD（S=`735161787ad170bc553649532a9416cc30f68cb3`） |

## 经验系统交付检查

- 三源检索（派工记录）：operator ledger 可读命中 OP-010、OP-001、OP-008；project ledger 返回 L-001/L-002；generic library `kit.state=unavailable`（目录不存在，未检索，不写成“无匹配”）。
- adopted OP-010：输入/账本预检失败走 `ManagedJobInputError`（exit 2、input 错误结构、无栈）；reserve 拒绝与 settle 失败/超支折叠进 JSON `budget.error.code` 与每 attempt 记录并可停在 needs_assignment，停止后续候选，不把运行期 gate 拒绝误报成参数错误。见 C1/C2/C3 与相关测试。
- adopted OP-001：预算账本是跨 attempt/跨进程共享状态：ledger 路径在 accept 时 resolve 为绝对路径并随 plan 冻结；读路径只读 `replayLedger`（status/summary/lookup，不加锁不写），写路径全部委托 gate 的加锁 `runBudgetReserve/runBudgetSettle`；未手工改账本/截断/修复。见 C2/C4。
- adopted OP-008：全量 `npm run check` 独占单进程运行；第一次被 harness 120s 上限中断后确认无残留测试进程再独占重跑至完成，最终 exit 0（2380/2380）；见 C5。
- not adopted OP-002：非阻断 warning 的 stderr 消费者不属于本预算接线范围。
- not adopted OP-003：git hook 安装不在本任务。
- not adopted OP-004：托管文档块幂等合并不属于 managed budget。
- not adopted OP-005：文档检查器实现经验不属本任务。
- not adopted OP-006：doc_impact 核对由既有 check-return 管，本包只有 note，不改该机制。
- not adopted OP-007：dev-server HMR 忽略策略与预算接线无关。
- not adopted OP-009：临时锁/run-evidence 封存顺序属于已验证证据实现；本包只调预算 gate 的既有锁。
- not adopted L-001：不新增第二份共享预算判定；managed 只调用已验收 `runBudgetReserve/runBudgetSettle`，core 仅放类型/纯 requestId 既有 helper。
- not adopted L-002：缺失 usage 的共享最坏结算判定已由已验收 `budget-gate`/`run-budget` 提供，本包不改其 core，只以 incomplete/缺 usage 调用并在测试中断言 charged=perRequestCap、reason!=complete-usage。
- new：1 条候选（见 `## 本次发现`）；`allowed_paths` 不含 `docs/engineering/experience/GEN-*`，未写 GEN 文件，供 lead 复核决定是否入库/推广。

## 本次发现

- 采纳 OP-010、OP-001、OP-008；未采纳 OP-002、OP-003、OP-004、OP-005、OP-006、OP-007、OP-009、L-001、L-002（理由见 `## 经验系统交付检查`）。
- 触发信号: 给无常驻 supervisor、由显式 recover/cancel/stop 驱动的可恢复 lifecycle（已在受理时先写 journal）接入显式预算/配额闸，且要求拒绝时不得留下已受理 job 或孤立 active。
- 一句话结论: 把预算绑定作为既有冻结计划事件的可选元数据持久化（不改 reducer），在每条 launch 的 worktree/journal/spawn 之前按稳定 requestId reserve（初始受理的 reserve 要早于 job ledger/journal 分区创建），只在显式观察结束/取消/takeover 时用缺 usage+incomplete 的最坏全额 settle，失败则以带稳定 gate code 的 intervention 停车。
- 证据: PF-RUN-BUDGET-02 的 `tests/managed-job-budget.test.ts` 24 例（基线红：exit 1、22 fail；实现绿：exit 0、24/24 pass，`red-before-green.log`），定向 74/74、全量 2380/2380 exit 0；零 usage 猜测且 charged=perRequestCap、reason=incomplete 的断言。
- 适用范围: 带显式锁/重放账本闸的半自动或可恢复 CLI 生命周期接线（managed job、批处理任务），以及需要在拒绝时不留下受理记录的初始受理路径。
- 失效条件: 若 lifecycle 有常驻 supervisor 或契约要求实时自动结算/真实 usage，或冻结计划事件 schema 禁止附加可选元数据，或初始受理已先持久化且不允许预检 reserve，则该做法需按契约调整。
- 复核日期: 2027-03-23
