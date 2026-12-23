# C4 · 测试补丁与回归独立性

结论：**met**（针对测试补丁与红→绿独立复验；全量门失败记在 C5）。

## D2 测试 diff（S2→D2）

- `tests/dual-seat.test.ts`：仅追加 3 个测试（+78 行，原 1031 行后）：无 estimate auditor/reviewer + writable → exit1/ok=false/error.code=reviewer_readonly_gate/state failed phase reviewer/code/reviewer-result 不存在/state.reviewer.runId=null/events 只 builder 1 条/marker=false；无 estimate 全 readOnly → exit0 completed/events 2/reviewer-result 存在；无 estimate 混合池（两种顺序）→ exit1、events 只 builder、两个候选都未启动（含 writable marker 不存在）、无 reviewer-result。覆盖真实计数与无启动，不只字符串。
- `tests/run.test.ts`：仅追加 4 个测试（+126 行）：flow run 无 estimate writable auditor/reviewer → exit2、无 stack、错误含 not read-only/role/bead0、marker=false、无 agent-runs/quota ledger；mixed 池 reject before first candidate（读/写 marker 都不存在）；all-readOnly 正向（flow run --dry-run 与 model explain exit0 ok，ledger 空）；model explain 无 estimate writable auditor/reviewer → exit2、marker=false、无 ledger。覆盖真实计数/无启动/状态与错误。
- 覆盖 REWORK C4 的 ①–⑥：① dual-seat 无 estimate writable auditor+reviewer；② readOnly 正向 (dual-seat 与 run/explain)；③ 混合候选池与 writable fallback（mixed tests + 既有 run.test.ts estimate fallback 负例 1005-1050 行）；④ 直接 flow run；⑤ flow model explain；⑥ 既有 estimate 负例/readOnly 正向不退化（既有测试 + 新 mixed-estimate 正确走原 Assignment 文案）。

## 旧 routing fixture 最小更新（只改 fixture、未削断言/未放宽门）

- `tests/model-routing.test.ts` hunk 仅 2 行：在共享 `executors.fake` 对象加 `readOnly: true` 及 1 行注释；无断言删除/修改。
- `tests/routing-shadow.test.ts` hunk 仅 2 行：同样加 `readOnly: true` 及注释；无断言删除/修改。
- 解释：两文件原把 writable `fake` 配给 auditor/reviewer 并期望 dry-run 成功，与新只读契约冲突（新门禁后这些断言会因 no-estimate role/profile 默认候选 writable 而失败）；仅将共享 fixture executor 标 readOnly，不改任何策略/权重/候选顺序断言。新只读负例由 run/dual-seat 新测试承担；此为 REWORK S2 已批准 allowed 范围。D2 中这两个文件 diff 只含该 2 行 hunk。

## 独立红→绿（自己复验，不采 builder 自报）

- 红树 `/private/tmp/aud-rew-01/redgreen-d0` = D0 的 run.ts（grep assertResolvedCandidatesReadOnlyEligible = 0） + D2 的 tests/dual-seat.test.ts 与 tests/run.test.ts（diff 确认 RUN_IS_D0, DUAL_SEAT_IS_D2, RUN_TEST_IS_D2）。
- 同一选择命令：`node --test --test-name-pattern="no-estimate" tests/dual-seat.test.ts tests/run.test.ts`
  - 红（D0 code）：exit **1**，tests **7**，pass **2**，fail **5**，duration_ms 4330.45；5 个失败为 writable/mixed/flow run/model explain 负例（两个 readOnly 正向通过）。日志 `raw/red-nonestimate.log`、exit `raw/red-nonestimate.exit`。
  - 绿（D2 code）：exit **0**，tests **7**，pass **7**，fail **0**，duration_ms 5832.24。日志 `raw/green-nonestimate.log`、exit `raw/green-nonestimate.exit`。
- 必须定向 6 文件（D2 worktree）：exit **0**，tests **148**，pass **148**，fail 0，cancelled 0，skipped 0，todo 0，duration_ms 34162.62（/usr/bin/time real 34.20s）；运行前 ps 无其它 node --test/npm check。日志 raw/targeted.stdout.log / targeted.stderr.log。
- 结论：红失败确因缺共享只读修复（D0 代码），D2 修复后转绿；两者均独立重跑。
