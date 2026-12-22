# PF-STAGE-AUD-11 · C4 证据 · 被审包 C1–C6 逐条抽验与离线实跑

审计席：DSH 子会话 `auditor-stage-11`。日期：2026-12-23。被审 cwd=`.worktrees/pf-run-budget-evidence-01`（HEAD=D=`00c09437dd942e6d73636003fb38a5e8b1d881fa`；I=`28affa49c00d643607bfbd5d9151125ec6a1c0`；S10=`d39676f5…`）。
审计席自己的命令与原始日志：`aud11-own-runs.txt`、`aud11-new-tests.log/.exit/.seconds/.stderr`、`aud11-targeted-tests.log/.exit/.seconds/.stderr`、`aud11-typecheck.log/.exit/.stderr`、`aud11-docs-check.log/.exit/.stderr`（均位于本目录）。builder 独立日志另见 `verdict-and-limits.md`。

## 0. 本席独立实跑（不能由 builder 回执/日志代替）

| 命令（cwd=final worktree） | exit | 关键输出（本席日志） |
|---|---|---|
| `node --test tests/run-budget-evidence-runner.test.ts` | 0 | tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 18962.070292；本席 wall 19017 ms；stderr 0 B（`aud11-new-tests.log`） |
| `node --test tests/run-budget-evidence-runner.test.ts tests/run-evidence-runner.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/budget-gate.test.ts tests/run.test.ts` | 0 | tests 213 / pass 213 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 35015.144083；本席 wall 35070 ms；stderr 0 B（`aud11-targeted-tests.log`） |
| `npm run typecheck` | 0 | `tsc --noEmit`，stderr 0 B（`aud11-typecheck.log`） |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。`，stderr 0 B（`aud11-docs-check.log`） |

说明：builder 申报的 duration（new 16298.166666；定向 36063.782708）只记录不当作本席重跑时长；本席重跑时长见上。

## 1. 1×6 逐条核对表（对被审 task `criteria[].evidence` C1.md–C6.md 与代码/测试的只读读回）

| Criterion | Verdict | 声明/定位、本席读回与命令结果 |
|---|---|---|
| 被审 C1 选项组合、只读预检与兼容 | met | 声明：`C1.md`（L4–L8）→ `src/commands/run.ts:641-679` 仅删除 evidence 块内 budget 互斥拒绝、保留成对/非空/label/dry-run 检查；`run.ts:680-688` resolveRunBudget 先于 admission/precheck；`run.ts:879-906` evidence 预检；`run.ts:1096-1098` B2-only loop 前 begin；`run.ts:1694-1698` ok=runOk&&evidenceGateOk。本席读回源码与 diff 一致；`node --test` 新文件 C1 组 9 例（`:312-559`）全 ✔（30/30、exit 0；`aud11-new-tests.log`）；读回断言：缺一侧/空/非法 label/坏 ledger/replay fail/APPROVAL_REF_MISMATCH/dirty/common-dir/HEAD 不符/label 占用均 exit 2、input code、无栈、账本字节不变、无 root/claim/spawn；dry-run/managed 仍互斥（`:518-547`）；help 文案断言（`:549-559`）。 |
| 被审 C2 reserve→begin | met | 声明：`C2.md`（L4–L10）→ `run.ts:1056-1098`（begin helper 绑定 workspace/baseline/taskPath/taskSha/session=runId）、`:1197-1218`（先 reserve，后组合 begin，再 queue/start/spawn）、`:1101`（evidence limit=1）。本席读回源码一致；`run-budget.ts:127` 的 `ok:true` 仅当 `outcome.exitCode===0 && body.ok===true`，故 `run.ts:1204` 只判 `!reservation.ok` 等价于“ok:true 且 exitCode 0 才继续”。测试 `:564-668` 由 fake 在 spawn 时读真实账本/claim：`{active:1, agentLines:1, phase:'started', lastType:'reserve', claimExists:true, reserveBeforeClaim:true}`；run 后 `active:null`、`settlements.length=1`、manifest 存在、第二候选未 spawn、`classification=unknown`/`ok=false`/exit 1。reserve 拒绝 `:670-721`：exit 1、attempts 0、稳定 code（INSUFFICIENT_REMAINING / ACTIVE_REQUEST_EXISTS）、无 `runEvidence` 属性、无 root/claim/spawn/agent ledger、账本不变。begin-after-reserve 失败 `:727-768`：exit 2、input code、无栈、同 requestId settle(incomplete, charged=50, usage=null)、active=null、无 queue/start/attempt ledger/spawn。 |
| 被审 C3 settle→seal、usage 与双摘要 | met | 声明：`C3.md`（L4–L9）→ `run.ts:1538-1566`（正常路径先清 pending 再同 requestId settle 恰一次；settle error/exceeded 置 budgetStop/runOk=false 但继续）、`:1568-1581`（之后 seal 一次）、`:1004-1054`（sealEvidenceOnce，`evidenceSealAttempted` 守卫，失败不重试）、`:1680-1698`（ok=runOk&&evidenceGateOk）、`:1737-1738`、`:1802-1830`（双摘要）。本席读回源码一致。测试 `:564-668`（spawn 时账本 active=1、结束后 1 reserve+1 settle、usage=null/usage-missing/charged=50=cap；manifest mtime ≥ ledger mtime；`ok=false`、exit 1）、`:770-923`（timeout/spawn error/quota/auth/receipt validation/local spawn exception 均 settle 一次并 seal 一次、无 fallback）、`:925-949`（settle error 仍 seal 一次、保留 corrupt tail 与 budget.error）、`:951-976`（exceeded=true 仍 seal 一次、charged=80）、`:978-1011`（seal 失败 PACK_NOT_CLEAN：预算已 settle、active=null、无 manifest、不重试、budget 保留）、`:1013-1076`（tokens 7→complete-usage；非 tokens 忽略 token→cap；partial 无 total→cap）、`:1108-1136`（JSON+human 双摘要）。全 ✔。 |
| 被审 C4 失败不变量/目录共存 | met | 声明：`C4.md`（L4–L10）→ `run.ts:1653-1677` 外层 catch 先 `unsettledBudgetAttempt` 清 pending → 同 requestId `completed:false` 无 usage settle → 再 seal（`evidenceContext && !evidenceSealAttempted`）→ 重抛；`:1544-1545` 正常 settle 前清 pending。本席读回源码一致：catch 中 `settleRunBudgetAttempt` 的 `settled.error` 只写 `budgetSummary.error`，不伪造清 active，随后 seal 并重抛。测试：`:727-768`（begin 后失败）、`:770-1011`（9 类失败/异常，含 settle error、exceeded、seal failure）、`:1078-1106`（ledger 与 evidence root 同父兄弟目录共存；pack 内无 budget.jsonl；manifest 中 budget-before/after 角色仍 missing）。`src/commands/run-evidence.ts:104-105` 只改两条 missing 原因文字为诚实缺省，未伪造角色；`:654-666` 断言 missing 原因非空且不再声称互斥。全 ✔。 |
| 被审 C5 离线测试与自检 | met | 声明：`C5.md`（L4–L13）→ 新文件 30 例、旧测试 2 处同步、定向 213、typecheck/docs:check/task validate/全量 2410、红→绿。本席实跑（见 §0）30/30、213/213、typecheck、docs:check 均 exit 0；task validate exit 0；旧测试 diff 仅 2 hunk（§scope 证据）。builder 日志/外部日志读回见 `verdict-and-limits.md`：摘要数值与回执一致（含外部 red 30/6/24/11549.303417 实际存在；外部 full-check-2 2410/2410/FULL_EXIT=0；外部 full-check-1 1205 tests/1134 pass/71 cancelled 是截断非结论）。 |
| 被审 C6 范围、交付门与只读边界 | met | 声明：`C6.md`（L3–L11）→ 19 路径、4 M+15 A、无禁止路径、diff --check exit 0、task validate exit 0、check-return exit 0。本席独立复核见 `scope-and-boundaries.md`、`check-return.md`：19/19 allowed、forbidden 0、`git diff --check S10` exit 0、task validate exit 0、被审 check-return exit 0（errors 0/warnings 0）；worktree clean、D 未入 main、未 push/gate（worktree 无 remote 追踪变更/无 gate 证据由只读状态/无 merge 证明）。 |

## 2. 代码读回要点（与回执/C1–C6.md 对照，均为只读）

- 选项/预检顺序：`run.ts:641-679`（evidence 成对/非空/label/dry-run）→ `:680-688`（`resolveRunBudget`：缺一/空/不可读/坏 ledger/replay/approval mismatch）→ `:689-716`（E1 admission）→ `:879-906`（`precheckRunEvidenceForRunner`：workspace clean/独立/common-dir/HEAD==baseline/label 占用）→ 循环内 `:1200-1210` reserve。全部在 begin/claim/reserve 之前。
- 组合状态机：`run.ts:1122-1218` 每 attempt（evidence 模式 limit=1）先 `runBudgetRequestId(runId, attemptNumber)` + `reserveRunBudgetAttempt`；`reservation.ok===false` → 写 `budgetSummary.error`、`budgetStop=true`、break（不 begin）；`ok===true` → `unsettledBudgetAttempt=reservation.record`，随后组合模式 `beginEvidenceForAttempt()`，再 queue/start 写入（`:1220-1250`）与 spawn（`:1263`）。
- begin 绑定：`run.ts:1060-1093` 使用 `evidencePrecheck.workspace/baseline`、`admission.taskAbsolute`、`session: runId`、`expectedTaskSha256: sha256Hex(admission.taskBytes)`，并复验 `begun.taskSha256`。
- 正常收尾：`run.ts:1543-1566` 清 pending → `settleRunBudgetAttempt({ledger, requestId, attempt, unit, usage, completed: processCompleted, reserved})`；`processCompleted = spawnResult.status !== null && !timedOut && spawnError === undefined`（`:1546`）；`usage = captureRunUsage(...)`（`:1530-1536`，未用 evidence/capture 元数据、stdout/stderr 长度/时长/estimate 猜 token）；settle error/exceeded → budgetStop/runOk=false；随后 `:1572-1581` sealEvidenceOnce（一次）。
- 外层 catch：`:1653-1677` 先 pending settle（completed:false、不传 usage、保留 `settled.error`），再 seal（若 evidenceContext 已建立且未 seal 过），再无改地重抛。reserve 拒绝时 evidenceContext 未建立 → 不 seal、不产生 runEvidence。
- 结果：`ok = options.dryRun ? successModel!==undefined : runOk && evidenceGateOk`（`:1695-1697`）；`evidenceGateOk` 要求 `evidenceSummary.verification.status==='verified' && classification==='success'`（`:1680-1684`）。普通 fake 证据仍 classification=unknown → `ok=false`、CLI exit 1（测试 :598-600,624,1116,1131）。
- 未改核心：`src/core/run-evidence.ts`、`src/core/run-budget.ts`、`src/core/budget-gate.ts`、`src/commands/run-budget.ts`、`src/commands/managed-job.ts`、`src/commands/job-supervisor.ts`、`src/core/run-continue.ts` 均无 diff（`aud11-scope.txt`）。

## 3. 新测试 30 个用例（`tests/run-budget-evidence-runner.test.ts`，`test(` 行号）

- C1（9）：`:312` 缺 evidence 一侧；`:337` 空/非法 label；`:366` budget 选项缺陷（缺一/空/不可读/replay/approval mismatch/坏 ledger）；`:420` dirty workspace；`:443` linked worktree 共享 common-dir；`:466` clone HEAD≠base；`:492` label 占用；`:518` dry-run/managed 仍互斥；`:549` help 文案。
- C2/C3（3）：`:564` 正常顺序与双摘要；`:670` reserve 不足拒绝；`:698` 既有 active 拒绝。
- C4 失败不变量（11）：`:727` begin-after-reserve；`:770` timeout；`:800` spawn error；`:825` quota；`:851` auth；`:876` receipt validation；`:901` local spawn exception；`:925` settle error；`:951` exceeded；`:978` seal failure；`:1078` sibling 共存。
- C3 usage（3）：`:1013` tokens total 7；`:1038` 非 tokens；`:1059` partial 无 total。
- C3/C5（1）：`:1108` JSON+human 双摘要。
- C5 兼容（3）：`:1138` legacy；`:1156` B1-only；`:1174` B2-only。

## 4. 反例/负面结果保留

- 普通 fake 证据（含成功 receipt）仍是 classification=unknown → `RunResult.ok=false`、退出 1（`tests/run-budget-evidence-runner.test.ts:597-600,624,1116,1131`）；预算存在不会把它变 success。
- reserve 拒绝路径确无 `runEvidence` 属性（`:691,715`），无 root/claim/agent ledger/spawn。
- builder 外部红日志 `/tmp/pf-run-budget-evidence-01-red-before.log` 的截断/绑定限制、截断全量日志（tests 1205/pass 1134/cancelled 71）不当结论，详见 `verdict-and-limits.md`。

## 结论

C4 **met**：被审 C1–C6 的声明与 `C1.md`–`C6.md`、源码 diff、实际测试断言逐条一致；本席独立实跑新测试 30/30、六文件定向 213/213、typecheck、docs:check 全部 exit 0；未发现声明与实现/测试不一致的验收缺陷。
