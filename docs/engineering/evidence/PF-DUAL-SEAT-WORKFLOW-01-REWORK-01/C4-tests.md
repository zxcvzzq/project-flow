# C4 负例、回归测试与旧 routing fixture 最小更新

新增测试只在 allowed 路径 `tests/dual-seat.test.ts` 与 `tests/run.test.ts` 的 REWORK-01 C4 块，不改旧断言强度；使用真实 CLI、临时目录/临时 git clone、fake executor 与临时 models 配置，不调用真实模型/网络；未 mock `assertReadOnlyEligible`。

## 覆盖映射（C4 ①—⑥）

1. **① 无 estimate auditor/reviewer + writable executor**：`tests/dual-seat.test.ts:1037-1059` 遍历 `auditor`/`reviewer`，断言 exit1、`reviewer_readonly_gate`、state failed phase=reviewer、events 仅 builder、reviewer-runId null、无 reviewer-result、reviewer clone 未改动。
2. **② 无 estimate 全 readOnly 正向**：`tests/dual-seat.test.ts:1061-1077`（两角色均 exit0 completed、两席各启动一次、reviewer-result 存在）；`tests/run.test.ts:1998-2024`（`flow run --dry-run` 与 `flow model explain` 两角色均 exit0 并选中候选，不写 ledger）。
3. **③ 混合池含 writable 候选**：`tests/dual-seat.test.ts:1079-1111` 对 `['reviewer-model','writable-reviewer']` 与反序两种顺序，断言 exit1 且首个 readOnly 也不启动、writable marker 不存在；`tests/run.test.ts:1969-1996` 对 auditor/reviewer 用 readOnly 首选 + writable 次选 bead1，断言 exit2、bead1 被点名、两个 marker 均不存在、无 agentRuns/quota。writable fallback 的既有回归在 `tests/run.test.ts:1005-1052`（estimate primary readOnly + writable fallback 拒绝、marker 不存在、无 ledger）。
4. **④ 直接 flow run no-estimate writable auditor/reviewer**：`tests/run.test.ts:1941-1967` 断言 exit2 无 stack、无 executor marker、`agentRuns`/`quota` 不存在且行数 0、错误含角色与 bead0。
5. **⑤ flow model explain dry-run 同类拒绝**：`tests/run.test.ts:2026-2049` 两角色均 exit2 无 stack、无 marker、无 ledger。
6. **⑥ estimate.primary/fallback writable 负例与 readOnly 正向不退化**：旧测试保留且最终定向/全量通过——`tests/run.test.ts:975-987`（estimate primary writable dry-run 拒绝/readOnly 接受）、`:1005-1052`（auditor 与 reviewer writable fallback 拒绝）、`:1070-1087`（全 readOnly auditor chain fallback dry-run 成功）、`tests/dual-seat.test.ts:884-903`（estimate primary writable reviewer 由既有 gate 拒绝）。

## 旧 routing 回归的最小更新（按 f233a63 放宽后的 allowed_paths）

首轮独占全量 check 在未改这两个文件时真实失败 3 个测试（真实日志保留在 `logs/full-check-exclusive.stdout.log`，exit1、tests 2503/pass 2500/fail 3，详见 C5），原因是旧 fixture 把 writable executor 配给 auditor/reviewer 且旧断言仍期望成功/dry-run 成功，与新只读契约冲突。经 lead 批准 f233a63 后仅做以下两处 fixture 改动，**未删除/改写任何旧断言**：

1. `tests/model-routing.test.ts`：`project(t)` 的 `executors.fake` 增加 `readOnly: true`（一行 fixture + 说明注释）。
   - 影响失败点 `tests/model-routing.test.ts:211` 的 `staticReview` 断言（`--dry-run` role=reviewer，原期望 exit0、无 `selection`、首候选 `second`）：现在 reviewer 静态 profile 解析到的是 readOnly executor，断言仍严格验证 adaptive 不用于 review、静态 profile 结果形状选取 `second`；该断言**不再覆盖 writable-review 只读门**（它现在测的是合法 readOnly 配置下的策略/结果形状）。
   - 影响失败点 `tests/model-routing.test.ts:427` 的 `fixed` 与 `humanReview` 断言（builder 用 weighted、reviewer 固定 profile 选 `second`）：现在验证 builder weighted/quota-only fallback 与 review 固定 profile 在合法 readOnly executor 下的身份/输出，**不再覆盖 writable-review 拒绝**。
   - 首个断言 `blocked`（`--profile=builder` 用于 reviewer 被 adaptive 角色边界 exit2）与旧策略/输出断言保持原文强度；本文件其它 builder/ops/adaptive 测试不受影响（`readOnly` 标记在 `src/commands/run.ts:138` 仅用于 auditor/reviewer 资格 gate）。
2. `tests/routing-shadow.test.ts`：`project(t)` 的 `executors.fake` 增加 `readOnly: true`（一行 fixture + 说明注释）。
   - 影响失败点 `tests/routing-shadow.test.ts:567` 的 `audit` 断言（`--dry-run --policy=v1` role=auditor 原期望 attempts 为 `first,second` 并保留 audit pool 旧顺序）：现在 audit pool 使用合法 readOnly executor，断言仍验证 audit pool 不随 v1 重排、诊断文本含 `audit pool keeps the configured order`，以及 builder pool v1 重排/恢复等原断言；**不再覆盖 writable-review 拒绝**。
3. 只读 gate 的拒绝强度未降低：no-estimate writable auditor/reviewer、混合池、direct flow run、model explain 拒绝与 estimate fallback 拒绝仍由 `tests/dual-seat.test.ts`、`tests/run.test.ts` 的新旧测试覆盖（①—⑥）。

## 先红后绿（同一测试选择）

- 红：`node --test --test-name-pattern=no-estimate tests/dual-seat.test.ts tests/run.test.ts` 在未修 `run.ts` 的 S_rework 树上运行（`manifests/pre-fix-red.json`）：exit 1，tests 7，pass 2，fail 5，cancelled 0，skipped 0，todo 0，duration 3566ms。5 个失败均是缺守卫导致断言失败（例如 red 日志 `tests/run.test.ts:2036` 期望 2 实际 0；dual-seat 测试期望失败却得到 `ok:true/status:completed`）；2 个通过是全 readOnly 正向控制组。原始输出 `logs/pre-fix-red.stdout.log`（sha256 317f5211…，37056 bytes，按 C5 说明仅规范化行尾空白），stderr 空（sha256 e3b0c442…）。
- 绿：修复后同一命令（`manifests/post-fix-green-targeted.json`）：exit 0，tests 7，pass 7，fail 0，cancelled 0，skipped 0，todo 0，duration 4700ms；输出 `logs/post-fix-green-targeted.stdout.log`（sha256 b306fd37…）。
- 旧定向（修订前记录保留）：`manifests/targeted-tests-post-fix.json` exit0，tests 120/pass 120（4 文件）。
- 最终定向（新增两 routing 文件，C5 必需）：`node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts`（`manifests/targeted-tests-final.json`）：exit 0，tests 148，pass 148，fail 0，cancelled 0，skipped 0，todo 0，duration 34874ms；输出 `logs/targeted-tests-final.stdout.log`。
- 全量红→修复→真绿：旧 `full-check-exclusive` exit1（2503/2500/3 fail，3 个旧 routing fixture 冲突）→ 最小 fixture 修复 → `full-check-exclusive-final` exit0（2503/2503/0 fail，duration 325876ms），见 C5。
