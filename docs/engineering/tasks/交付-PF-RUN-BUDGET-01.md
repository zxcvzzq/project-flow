---
title: 交付记录 · PF-RUN-BUDGET-01 E1-B1 前台 flow run 预算闸离线接线
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-run-budget-01
last_verified: 2026-12-23
verified_against: 1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc
---

## 一句话结果

在已验收的本地预算闸上完成前台 `flow run` 离线接线：成对显式 `--budget-ledger` / `--budget-approval-ref` 校验、每次非 dry-run attempt 在 queue/start 与 spawn 之前预占、结束后同一 ledger/requestId 结算（已知 tokens total 才按实际，其余按 per-request 最坏）、拒绝/异常/超支 fail closed 并停止后续候选；新增 24 个离线测试，定向 80/80、typecheck、docs:check、task validate 与独占全量 `npm run check`（2246/2246 pass）均 exit 0，实现已本地提交，证据/回执在后续本地提交。

## 变更文件

- `src/core/run-budget.ts`
- `src/commands/run-budget.ts`
- `src/commands/run.ts`
- `src/cli.ts`
- `tests/run-budget.test.ts`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/C1.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/C2.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/C3.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/C4.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/C5.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/C6.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/check-return.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/docs-check.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/help.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/red-before-green.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/scope-check.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/targeted-tests.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/task-validate.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-01/typecheck.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 现状、选项与兼容边界 | 满足 | `docs/engineering/evidence/PF-RUN-BUDGET-01/C1.md` |
| C2 实际预占与拒绝先于副作用 | 满足 | `docs/engineering/evidence/PF-RUN-BUDGET-01/C2.md` |
| C3 结束后结算、usage 映射与可审计结果 | 满足 | `docs/engineering/evidence/PF-RUN-BUDGET-01/C3.md` |
| C4 预留后的本地失败与账本不变量 | 满足 | `docs/engineering/evidence/PF-RUN-BUDGET-01/C4.md` |
| C5 离线测试与全量自检 | 满足：24 个新测试 / 定向 80/80 / typecheck / docs:check / task validate / 全量 `npm run check` 2246/2246 全 exit 0 | `docs/engineering/evidence/PF-RUN-BUDGET-01/C5.md` |
| C6 范围、交付门与只读边界 | 满足（仅 allowed_paths 普通文件、本地提交、task validate 与范围检查通过；check-return 自检见验证证据） | `docs/engineering/evidence/PF-RUN-BUDGET-01/C6.md` |

## 验证证据

冻结基线 S=`773b8f618f1f3efdde016c98a2396b8ce0a3d0e1`；受测实现提交 D=`1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`（`feat(run): wire explicit local budget gate into foreground flow run`）。

- 先红后绿（真实运行记录见 `docs/engineering/evidence/PF-RUN-BUDGET-01/red-before-green.log`）：
  - 先红：初始接线后 `node --test tests/run-budget.test.ts` → exit 1，`tests 24 / pass 21 / fail 3`（顶层 `flow help` 未列新选项；另两处为新测试夹具自身问题）；之后更新 `src/cli.ts` 顶层 USAGE 并用同一命令复跑。
  - 后绿：`node --test tests/run-budget.test.ts` → exit 0，`tests 24 / pass 24 / fail 0`。
- `node --test tests/run-budget.test.ts tests/run.test.ts` → exit 0，`tests 80 / pass 80 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 20062.018375`（`targeted-tests.log`）。
- `npm run typecheck` → exit 0（`tsc --noEmit` 无错误；`typecheck.log`）。
- `npm run docs:check` → exit 0（`文档校验通过（启动包 v4.6，工具 0.1.0）`；`docs-check.log`）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --json` → exit 0，`ok:true, errors:[], warnings:[]`（`task-validate.log`）。
- `npm run check`（独占、单进程）→ exit 0：`tests 2246 / pass 2246 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 276660.735666`（完整输出 `full-check.log`；首次调用因工具层 120s 执行上限被中断、无完整退出码，确认无残留测试进程后独占重跑取得完整结果）。
- 范围与空白：`scope-check.log` 记录对暂存区相对 S 的 `git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 实际输出；仅 allowed_paths 内的普通文件，空白检查 exit 0。
- check-return 自检：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md --repo=. --base=773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 --json` → 见 `check-return.log`（工作树自检 exit 0；提交证据/回执后对最终 HEAD 复跑确认，结果随交付消息报 lead）。
- 帮助输出：`node src/cli.ts help` → exit 0 且包含 `--budget-ledger=<file>` 与新 `--budget-approval-ref=<ref>`（`help.log`）。

## 未验证

- 外部硬杀（如 SIGKILL）在进程内无法结清：账本会保留 active，下一次 reserve 会被 gate 以 `ACTIVE_REQUEST_EXISTS` 拒绝，需人工按账本处理；未做真实硬杀自动化测试，也没有声称自动恢复。
- 真实模型/网络/凭据/官方计费对账/供应商强制限额不在本包范围，未做；所有金额只是 local-only 本地保守记账。
- 仅在当前 macOS 工作树与 Node 环境下实跑，未在 Linux/Windows 或其他 Node 版本复跑。
- 独立复核、gate 与合并由 lead 按流程执行，本 builder 未运行 gate、未 push。

## 自决记录

- 账本路径按 `options.cwd` 解析为绝对路径（与 `--models` 等输入一致）；绝对路径原样使用。
- 预算选项校验放在 `runTask` 入口、任何 attempt 账本/子进程副作用之前；缺一、空值、文件不可读、replay 失败、approvalRef 不符统一走 `RunInputError`（exit 2、JSON `error.code=input`、无栈）。dry-run 也做只读校验，但不 reserve/settle/加锁；无两选项时 `resolveRunBudget` 返回 disabled，不触达账本。
- gate 运行期拒绝（如 `INSUFFICIENT_REMAINING`/`ACTIVE_REQUEST_EXISTS`/`LOCK_FAILED`）返回 `RunResult.ok=false`（CLI exit 1）并在 `budget.error` / `budget.attempts[].error` 保留稳定 gate code，而不是输入错误 exit 2；原因是选项/账本输入合法但运行期被预算闸拒绝，需在结果摘要中可审计且不启动执行器。
- 只有 `result.status !== null && !timedOut && spawnError === undefined` 才传 `complete:true`；否则传 `incomplete:true` 且缺 usage，按 per-request 最坏结算。usage 仅在 `unit==='tokens'` 且 `tokens.total` 为非负安全整数时传递，0 是真实值；partial/未知/null/非 tokens 均按最坏。
- reserve 成功后立即记入 `unsettledBudgetAttempt`；正常结算前清空，异常路径 catch 先 settle incomplete 再重抛原错误。结算失败/`exceeded` 设置 `runOk=false` 与 `budgetStop`，在 fallback 判断前 break，不重试/充值/reset。
- 仅在启用预算时给 `RunResult` 增加 `budget` 摘要（`authority:'local-only'`、`approvalRef`、`unit`、`ledger`、每次尝试的 `attempt/requestId/reserved/charged/reason/exceeded`，失败时 `error`）；未启用时不改变旧输出。
- 测试使用临时 `FLOW_HOME`、临时目录/账本与假本地 executor（含一个仅在临时目录里的假 `codex` 壳以走已验收的 `captureRunUsage` 解析），无网络、无真实模型、无新依赖。
- 全量检查按 OP-008 独占运行；首次调用被工具层 120s 上限截断后先确认无残留测试进程，再独占重跑，最终 exit 0（见 C5）。

## 需要人工复核

独立复核与 gate 由 lead 按流程执行；builder 未运行 gate、未 push。外部硬杀的处理约定与真实计费边界见 `## 未验证`。

## 需要决定

- needs: lead
- blocking: false
- question: 是否依据本次实现、测试与证据接受 PF-RUN-BUDGET-01 并进入后续独立复核/gate/合并流程？
- options: （A）接受并继续流程；（B）要求补某项验证或修改。
- recommendation: A：C1–C6 已留证，24 个新增测试、定向 80/80、typecheck、docs:check、task validate 与全量 `npm run check`（2246/2246）全部 exit 0，范围仅 allowed_paths；未验证项仅为外部硬杀与任务 non-goal。
- consequence: 接受后 builder 无需再改代码；若独立复核发现真实问题仍可退回修复。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 150 |
| Extension minutes | 90 |
| Source | package |
| Confidence | medium |
| Basis | 前台 `flow run` 预算接线：显式选项/账本校验、reserve/settle、异常收尾与离线假 executor 正反测试；不含 managed/evidence/continue 与真实调用。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true（已满足：实现提交 D=`1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`；证据/回执在后续本地提交） |
| checkReturn | true（工作树自检与提交后复跑结果见 `check-return.log` 与交付消息） |
| delivery.base | HEAD（S=`773b8f618f1f3efdde016c98a2396b8ce0a3d0e1`） |

## 经验系统交付检查

- 三源检索（派工记录）：operator ledger 可读命中 OP-001/OP-007/OP-008；project ledger 可返回 L-001/L-002；generic library `kit.state=unavailable`（配置目录不存在，未检索，不写成“无匹配”）。
- adopted OP-001（operator，tag 写入）：显式 ledger 路径、读路径只读重放、写路径全部委托已验收 gate 的独占锁/重放/追加；dry-run 只读且不加锁不改字节；见 C1/C2/C4 与 24 个测试。
- adopted L-002（project，tag 回执/纯函数）：缺 usage/缺完成统一由共享 gate 按 per-request 最坏结算；用正反用例锁住已知 total/0 为实际、partial/未知/null/非 tokens/timeout/spawn error 为最坏；见 C3/C4。
- adopted OP-008（operator，tag 并发）：全量 `npm run check` 独占单进程运行；首次工具层超时截断后确认无残留进程再独占重跑，最终 exit 0；见 C5。
- not adopted OP-007：dev-server HMR 忽略策略与本包预算接线无关。
- not adopted OP-009：临时锁文件与快照顺序属于 run-evidence 封存，本包不改 run-evidence。
- not adopted OP-006：doc_impact 核对由既有 check-return 管，本包只有 note，不改该机制。
- not adopted OP-002：本包不新增依赖 stderr 的非阻断 warning 约定，预算拒绝按 run 结果/输入错误区分。
- not adopted OP-003：不安装 git hook、不涉及 linked worktree hook 路径。
- not adopted L-001：本包不新增第二份共享预算判定，只调用已验收 gate 并在 core 放纯 requestId/usage 映射 helper。
- new：1 条（见 `## 本次发现`）；allowed_paths 不含 `docs/engineering/experience/GEN-*`，未写 GEN 文件，供 lead 复核决定是否入库。

## 本次发现

- 采纳 OP-001：显式账本路径、只读重放与锁内写入分离。
- 采纳 L-002：缺 usage/完成按 per-request 最坏结算。
- 采纳 OP-008：全量测试独占单进程。
- 未采纳 OP-007、OP-009、OP-006、OP-002、OP-003、L-001：理由见 `## 经验系统交付检查`。
- 触发信号: 给已有显式预算/配额闸接线到前台 `flow run` 时，同一命令既要让缺失/空值/坏账本等输入问题走 exit 2，又要让运行期 gate 拒绝/结算失败以非 0 结果报告并保留稳定 gate code。
- 一句话结论: 输入与账本预检失败用 `RunInputError`（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 `RunResult.budget`（ok=false、CLI exit 1、保留 `budget.error.code` 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- 证据: PF-RUN-BUDGET-01 C1 测试覆盖 exit 2 输入结构且不改账/不 spawn；C2/C3/C4 测试覆盖 `INSUFFICIENT_REMAINING`/`ACTIVE_REQUEST_EXISTS`/`LEDGER_*`/`exceeded=true` 时 exit 1、`budget.error.code` 可读且停止后续候选；`targeted-tests.log` 80/80 pass。
- 适用范围: 给带锁、重放与显式批准的现有 gate 做 CLI 接线的任务，以及需要同时区分输入错误与运行期拒绝/结算失败的离线预算、配额或准入控制。
- 失效条件: 若任务契约要求所有预算拒绝统一 exit 2，或现有输出协议不允许在结果中新增预算摘要字段，则按契约调整，不能照搬本结论。
- 复核日期: 2027-03-23
