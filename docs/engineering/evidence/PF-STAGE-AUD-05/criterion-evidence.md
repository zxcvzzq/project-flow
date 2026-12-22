# C4 证据 · 被审 PF-RUN-BUDGET-01 的 C1–C6 逐条抽验与两档定向测试（PF-STAGE-AUD-05）

本席在 `.worktrees/pf-run-budget-01`（final `d5895a46…`）只读读回被审 task 的 C1–C6 原文、回执 `逐条判据结论`、`C1.md`–`C6.md` 与实际源码，并亲自运行两档定向测试与 typecheck/docs:check。退出码见 `commands-exit.txt`；完整测试输出见 `targeted-24.log`、`targeted-80.log`、`typecheck.log`、`docs-check.log`。

## 1. 本席实跑命令（cwd = final worktree，退出码原样取得）

| 命令 | exit | 关键输出 |
|---|---|---|
| `node --test tests/run-budget.test.ts` | 0 | tests 24 / suites 0 / pass 24 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 6459.142916（最近一次实跑；此前 01:30 实跑亦 24/24） |
| `node --test tests/run-budget.test.ts tests/run.test.ts` | 0 | tests 80 / pass 80 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 15095.785333 |
| `npm run typecheck` | 0 | `tsc --noEmit` 无错误输出 |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| `node src/cli.ts task validate --task=…PF-RUN-BUDGET-01.task.json --json` | 0 | `ok:true, errors:[], warnings:[]` |
| `git diff --check 773b8f6…` | 0 | 无输出 |

- 测试数量与申报一致（24、80）；`grep -c "^test(" tests/run-budget.test.ts` = 24；新增测试无网络/真实模型引用（grep `fetch\(|https?://|node:http|node:https` 无命中），使用 `mkdtempSync`/`tmpdir()` 与临时 `FLOW_HOME`（`tests/run-budget.test.ts:16-17`）及假本地 executor。
- 被审回执里的 `check-return` 本席独立重跑 exit 0、0 errors/0 warnings（见 `check-return.md`）。
- 保留负结果：被审回执所述 builder 先红（21/24）为 builder 自报，本席未重演；本席只读检查其脚本结果；本席实跑为全绿，未出现失败/跳过测试。

## 2. 1×6 核对表（被审 PF-RUN-BUDGET-01 的 C1–C6）

| 判据 | 声明与定位（file:line） | 本席读回/执行 | 结论 |
|---|---|---|---|
| C1 现状、选项与兼容边界 | `src/cli.ts:928-929` 两字符串选项；`:959` managed 混用 fail；`:997-998` 透传；`:234`,`:307` usage；`src/commands/run-budget.ts:44-100` `resolveRunBudget`（缺一/空值/不可读/replay 失败/approvalRef 不符 → error）；`src/commands/run.ts:458-466` 入口校验；`resolveRunBudget` 双 undefined → `disabled`（`run-budget.ts:46`） | 读回上述行；24/24 中 C1 组（`:241,262,276,299,323,341,357,370,392`）覆盖缺一/空值/坏账本/不符/managed/legacy 无 budget/dry-run 只读/help；`help` 实跑 exit 0 且含两选项；`managed-job.ts` 未改 | met |
| C2 实际预占与拒绝先于副作用 | `src/core/run-budget.ts:39-41` requestId=`pf-budget:<runId>:attempt:<n>`；`src/commands/run.ts:830-840` reserve 在 `:844-872` queue/start 与 `:873` spawnSync 之前；`src/commands/run-budget.ts:108-138` 直接调 `runBudgetReserve(ledger, requestId)`，金额不由调用者传；拒绝 set budgetStop/break（`:834-838`） | 读回源码顺序；测试 `:403`（剩余不足：exit 1、attempts=[]、错误码 INSUFFICIENT_REMAINING、账本字节不变、无 sentinel、无 runner 账本行）、`:436`（ACTIVE_REQUEST_EXISTS）、`:458`（executor 内读账本观察 reserve 在 lifecycle/spawn 前）；24/24 与 80/80 实跑 exit 0 | met |
| C3 结束后结算、usage 映射与可审计结果 | `src/commands/run.ts:1107-1130` 结算（同一 ledger/requestId）；`:1121-1129` 置 `budgetStop`/`runOk=false`；`src/core/run-budget.ts:48-53` 仅 tokens + 非负安全整数 total 才传 usage；`src/commands/run-budget.ts:140-204` 调 `runBudgetSettle`，失败返回 error code；`src/commands/run.ts:739-747,1253` budget 摘要；`src/cli.ts:1018` `return result.ok ? 0 : 1` | 读回源码；测试 `:510`（total=7 实结）、`:534`（0 charge）、`:553`（partial → cap）、`:571`（非 tokens → cap）、`:589`（timeout → incomplete/cap）、`:612`（spawn error → incomplete/cap）、`:632`（fallback 新 requestId、不足即停）、`:670`（settle 失败停后续、保损坏账本字节）、`:700`（exceeded 后阻断）；均 pass | met |
| C4 预留后的本地失败与账本不变量 | `src/commands/run.ts:839` reserve 成功即记 `unsettledBudgetAttempt`；`:1107-1109` 正常结算前清空；`:1190-1208` catch 先 settle incomplete（无 usage）再重抛；`:834-838` 拒绝无写入；坏账本在入口 fail closed（`run-budget.ts:70-98`） | 读回源码；测试 `:724`（spawnSync NUL 异常 → active null/spent 50/settlement incomplete）、`:749`（receipt 校验失败仍恰一次 settle）、`:670`（settle 失败停后续且不修复）、`:772`（同 requestId 重复 settle 幂等且字节不变）；24/24 pass | met |
| C5 离线测试与全量自检 | `tests/run-budget.test.ts` 24 测试；回执 C5；`docs/engineering/evidence/PF-RUN-BUDGET-01/C5.md` | 本席实跑 24/24、24+run=80/80、typecheck、docs:check 均 exit 0；全量 `full-check.log` 只读核对见 `full-check-and-verdict.md`（exit 0 为 builder 自报） | met（全量 exit 见限制） |
| C6 范围、交付门与只读边界 | 回执 C6；`C6.md`；21 路径全 allowed；`task validate` exit 0；I→D 仅 docs；本地提交未 push/gate | 本席独立复核 21 路径、forbidden=0、`diff --check` exit 0、`task validate` exit 0、I→D 16 docs、worktree clean；回执十节齐全（`check-return.md`） | met |

## 3. 深读抽验的关键事实

- **只在真实前台 `flow run` 接线**：`grep` 全 src 仅 `src/cli.ts:997-998` → `src/commands/run.ts:458-466` → `src/commands/run-budget.ts`/`src/core/run-budget.ts`；`src/commands/managed-job.ts`、`src/core/budget-gate.ts` 无 diff。`--managed` 混用在 `src/cli.ts:959` 于 `acceptManagedRun` 之前 `fail(...)`（exit 2）。
- **无预算选项保持旧行为**：`resolveRunBudget` 仅当两选项都 `undefined` 才 `disabled`（`run-budget.ts:46`）；`run.ts:739-747` 在 disabled 时 `budgetSummary=undefined`，`:1253` 不输出 `budget`；legacy 测试 `:357` 断言 JSON 无 `budget`。
- **无默认 cap / 不自动 init/reset/recharge**：`resolveRunBudget` 只 `readFileSync` + `replayLedger`，失败即 error（`run-budget.ts:70-98`）；`reserveRunBudgetAttempt` 只转发 `runBudgetReserve(ledger, requestId)`，不传金额；代码中未出现 init/recharge/reset 调用。
- **dry-run 只读**：`run.ts:783-798` dry-run 分支在 `:800` attemptNumber/reserve 之前 `continue`；测试 `:370` 在 `<ledger>.lock` 预置目录仍 exit 0、账本字节不变。
- **预留先于 queue/start/spawn**：最终代码 `:830-840` 在 `:844-872` 写 queue/start 行与 `:873` `spawnSync` 之前；`:458` 测试由 executor 在读账本证明 active=1 且末事件为 reserve。
- **结算一次且在下一 attempt 之前**：`:1107-1129` 在 `:1180` 的循环 `break`/下一次迭代之前；`:1108-1109` 先清 `unsettledBudgetAttempt`；catch `:1193-1205` 只处理尚未结算的预约。
- **异常仍结清**：`:1190-1208` catch 对 `unsettledBudgetAttempt` 用 `unique requestId` 调 `settleRunBudgetAttempt({completed:false, usage:undefined})`；`:724` 测试确认 `spawnSync` 同步抛错后 active=null、settlement incomplete、usage=null、charged=50。正常结算块自身在 try 内，settle helper 内部 catch 返回 error 结构，不抛出（`run-budget.ts:149-169`）。
- **exit 码稳定区分**：`RunInputError` → `reportRunInputError` 经 `emitJsonError('input', …, 2, …)` 返回 2（`cli.ts:908-914`）；运行期预算拒绝/结算失败/超支置 `runOk=false`（`run.ts:834-838,1122-1128,1092-1093`），CLI `return result.ok ? 0 : 1`（`cli.ts:1018`）；测试 `:403` 等断言 exit 1 且 `payload.budget?.error?.code` 稳定；`budget.error` 在 reserve/settle error 时设置（`:835`, `:1122`）；exceeded 时未设 error 但 attempt 摘要 `exceeded:true`、`ok:false`、exit 1。
- **账本损坏/锁/写失败 fail closed**：入口坏账本 → exit 2（`:299` 测试）；运行中损坏 → `settle` 返回 error（`:670` 测试，账本 garbage 保留、无后续 reserve）；reserve 拒绝/锁失败 → `budget.error.code` 保留稳定 gate 码、停止后续（`:403`/`:436`）。
- **usage 映射**：`src/core/run-budget.ts:48-53` 只在 `unit==='tokens'` 且 `usage.tokens.total` 为 `Number.isSafeInteger` 且非负时返回十进制字符串；`run.ts:1110-1119` 仅 `result.status !== null && !timedOut && spawnError === undefined` 传 `completed:true`；其余 `completed:false`（incomplete）且不传 usage（由 `settleRunBudgetAttempt` 仅在值存在时展开 usage）。

## 4. 解释边界（非阻断观察）

- 被审 C4 原文列举「含后续 receipt 校验/本地写入失败」时要求先尝试 settle 为 incomplete/缺 usage 的最坏结果；被审 C3 原文又以「进程正常终止」为可 complete 的条件。实现（`run.ts:1110-1119`）按 C3 的进程终止事实判定：若 executor 正常退出但 deliver/receipt 校验失败，仍以 `complete:true` + 可映射 usage 结算（`:749` 测试用无 usage 的假 executor，故落 per-request cap，未区分两种口径）。按本审计任务 C4 的验收转述（「仅 unit=tokens 且 tokens.total 为已知非负安全整数才按实际…timeout/spawn error 为 incomplete；预留后本地异常仍结清」），该实现满足；若 lead 要把「receipt 校验失败」一律按最坏结算，请置 `## 需要人工复核` 处理。本席未把它记为 P0/P1/P2 缺陷。
- 未在产品代码内做独立对抗性运行（如真实并发布局）；并发/锁语义依托既有 gate 与假 executor 测试。