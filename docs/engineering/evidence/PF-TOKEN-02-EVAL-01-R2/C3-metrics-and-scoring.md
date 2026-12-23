# C3 重定义的评价问题、观测、判分与诚实 unknown

## 主问题（预登记定义）

在按 R1 实测重算的 caps（totalCap=720,000,000u、perRequestCap=125,000,000u、armSettledCapU=70,000,000u、armRequestCap=64）下，8 个预注册 arm 中哪些能在未触 cap 的情况下到 harness 自然结束，其冻结 grader 结果、回执、请求/费用和停止原因各是什么？这是描述性报告，不宣称某臂显著更优；不把 R1 的 4/8 当基线成功率；不把截断状态当任务成功。

## 一句话结论

**0/8 臂在未触 cap 下自然结束**：6 臂 `budget_truncated`（T1-F、T1-V、T2-F、T2-V、T3-V、T3-F）、T4-V 为 `global_stopped`（`global_cap_exhausted`，其第 49 次尝试被 `INSUFFICIENT_REMAINING` 本地拒绝）、T4-F 为 `not_run_global_stop`（未开始）。7 个已执行臂的冻结隐藏 grader **全部通过**（T1 6/6、T2 7/7、T3 4/4、T4 7/7；T4-F 未运行）；7 个已执行臂均无 allowed/forbidden 越界。5 个回执存在（T1-F、T1-V、T3-V、T3-F、T4-V）；receipt-helper clean 2（T1-F、T3-V）、check-return exit 0 为 2（T1-F errors 0/warnings 1，T3-V errors 0/warnings 0），严格三查全绿仅 **T3-V**。run-evidence 独立从磁盘 verify：6/7 已执行 pack 为 exit 0 且 `verification.status=verified`；**T2-F 独立 verify exit 1 / ok=false**（`verification.status=verified` 但 `classification-determined=false`、`classification=unknown`、reasons `invalid-usage:usage-missing`），原样保留，不重试。R2 ledger committed 596,554,628u（remaining 123,445,372u，active null）。

## 逐臂原始表（来源：R2 `results.json` + 独立 grader/verify + `metrics.json`）

| 臂 | 状态 | grader | 提示 bytes | input / output | cache_read / cache_write | 转发/总请求 | 重复读 | 本地估计 u | 机器 ms | 人工 s | run-evidence verify | 回执 |
|---|---|---|---:|---|---|---|---:|---:|---:|---|---|---|
| T1-F | budget_truncated | pass 6/6 | 14562 | 117423 / 21524 | 2254080 / 0 | 56/57 | unknown | 74580180 | 125179 | unknown | exit 0 / verified | 有 |
| T1-V | budget_truncated | pass 6/6 | 12746 | 135901 / 22588 | 2055296 / 0 | 51/52 | unknown | 80207676 | 1306486 | unknown | exit 0 / verified | 有 |
| T2-F | budget_truncated | pass 7/7 | 15508 | unknown | unknown | 32/32 | unknown | unknown（settle 154141292） | 122014 | unknown | exit 1 / ok=false（status=verified） | 无 |
| T2-V | budget_truncated | pass 7/7 | 13224 | 129332 / 16914 | 1934976 / 0 | 45/46 | unknown | 70706256 | 130453 | unknown | exit 0 / verified | 无 |
| T3-V | budget_truncated | pass 4/4 | 12821 | 135352 / 19893 | 2631424 / 0 | 60/61 | unknown | 80265744 | 668423 | unknown | exit 0 / verified | 有 |
| T3-F | budget_truncated | pass 4/4 | 14724 | 124061 / 19179 | 2163328 / 0 | 50/51 | unknown | 73213068 | 167035 | unknown | exit 0 / verified | 有 |
| T4-V | global_stopped | pass 7/7 | 13201 | 88233 / 21091 | 1943552 / 0 | 48/49 | unknown | 63440412 | 527750 | unknown | exit 0 / verified | 有 |
| T4-F | not_run_global_stop | 未运行（臂未执行） | 15438 | n/a | n/a | 未执行 | n/a（未执行） | n/a（未执行） | 0 | unknown | 无 pack（未运行） | 无 |
| **合计** | 6 budget_truncated + 1 global_stopped + 1 not_run_global_stop | 已执行 7/7 pass | — | 730302 / 121189（6 臂 known；T2-F unknown） | 12982656 / 0（同上） | 342/348 | unknown | 442413336（known 臂之和） | 3047340 | unknown | 6/7 exit0；T2-F exit1 | 5/8 有 |

- 状态来源：R2 `results.json` 的 arm.status；T4-V 另带 errors `GLOBAL_CAP_EXHAUSTED`；T4-F errors `GLOBAL_STOP: global_cap_exhausted: arm T4-V triggered global stop`，无 metrics/请求/pack。
- token/cache 来源：metering proxy 直接解析 upstream SSE 的 usage（`metrics.tokens.source=upstream-usage`，`unknownRequests=0`）；逐请求原件在 `/private/tmp/pf-token-02-eval-01-r2/records/`。**T2-F tokens.status=unknown、unknownRequests=1，字段全为 null，不填 0**。合计 input/output/cache 为 6 个 token-known 臂之和（T2-F 未计）。T4-F 是 not-applicable，不是 0。
- `locallyComputedChargeEstimateU` = input×300 + cache_read×6 + cache_creation×300 + output×1200；它与对应臂 ledger settle 相等（6 个 known 臂）。**它是本地保守估计，不是官方账单，也不能证明 served-model**。
- **T2-F 的 budget/费用**：第 32 次转发收到上游 HTTP 502、usage 缺失，按 C4/pre-registration 固定 `perRequestCap=125,000,000u` 结算（settleReasons `incomplete:1`）；该臂 settleChargedU=154,141,292u。ledger 可派生其 31 个 complete-usage settle 合计 29,141,292u（125,000,000 + 29,141,292 = 154,141,292），但 results 的 tokens/本地估计保持 unknown/null，不补填。
- 机器 duration：results.json arm `durationMs` 总计 3,047,340 ms（其中执行器 duration 3,044,747 ms，另计入未执行臂 durationMs=0）；上游代理 duration 合计 794,699 ms。人工时间：没有独立操作者计时，8 臂全部 unknown，不估算为 0。
- 重复读/总 read/distinct paths：所有臂 `repeatReads.status=unknown, value=null`；session-trace 是 harness 级 invocation 观察（`nativeSessionTrace.status=missing`，无 read 事件），不按 0 处理。
- 回执/check-return 原始输出在 `receipt-checks/`，grader 原始输出在 `grader/`，verify 在 `run-evidence-verify/`。

## 完整 prompt bytes/SHA（正文）与 request envelope

| 臂 | prompt bytes | prompt SHA-256 | stdin 解码 bytes | stdin 与冻结 prompt 一致 | request envelope bytes | envelope SHA-256 | roleGuidancePresent |
|---|---:|---|---:|---|---:|---|---|
| T1-F | 14562 | 17096f973babec3d01bf67e32d78bab5df1feacbeeb155f3c03c0c3922809739 | 14562 | true | 19878 | f60180d0f0f9eb861ba2a34185ec092c625a859ab0fd356c31c916c98ce55488 | null |
| T1-V | 12746 | 52806f02076ac840347c7de57f5240bcce50c7ef332c40667aaecb707ebf0d66 | 12746 | true | 17458 | 446c8fa26081c1ad2d61614acb146394a2c8bef0531533b978bdd9dd7d36915f | true |
| T2-F | 15508 | c6228e52e36a6f5dcbe4d5ae50e8cd1927438a926be7aca785c4f4820ce1e21c | 15508 | true | 21142 | 0283f1db3eadc98a21428e3d6b423c1a85067208942c1694cddc4c108c9d37a1 | null |
| T2-V | 13224 | 09282f53f981437a7ff6420c58b0fd4489e75983e2eba4801eae7def877a2107 | 13224 | true | 18094 | 09d0152da6d1acdbc2f1e347abb356c27f2594b1f842fada2ac0e74e0049e7aa | true |
| T3-V | 12821 | 56be4c8e5ba77520e913864e204a12de16c646dae2dcf2cc01b1f4a303f167f5 | 12821 | true | 17558 | d4d31b93df9d31331ff5c8308b0c662a6741c83720bb812b86f9c64dad17a21c | true |
| T3-F | 14724 | 826666030c561020663424cf4591e5c7120c4f7dfbf37c020fe83ae1e123bd9a | 14724 | true | 20094 | 3275f8bc58a364a35f007b128dd1266efcf7bab6898332c0c65f3597554ab6a4 | null |
| T4-V | 13201 | 60702433eaba0301a5a574271a2a74e9528736b6c59ad08569065f01cd8bdfde | 13201 | true | 18066 | 03e8994304c7545f11aec7929ea971046596245d473990268c77dd23b3e4bc4a | true |
| T4-F | 15438 | ccd4738fc1f43abd37d518b76543e900ab1673e5c3524ce965ea20a4e6d05ce0 | n/a | n/a | n/a | n/a | null |

- 上表 prompt bytes/SHA 是 frozen prompt 文件（ROLE_VIEW 即 frozen view，`viewSha256==promptSha256`；FULL_DISPATCH 是 dispatch 原始 stdout）；8/8 与 lock 的 promptHash/bytes 一致。request envelope 是 run-evidence pack `raw/request` JSON 文件（含 base64 stdin）的字节/SHA。
- 已执行 7 臂的 `raw/request` `stdinBase64` 解码后 7/7 与冻结 prompt 字节及 SHA-256 一致（`stdinMatchesFrozenPrompt=true`）；T4-F 未执行，无 stdin/request envelope（不填 0）。
- `roleGuidancePresent`：ROLE_VIEW 4 臂均 true，FULL_DISPATCH 4 臂均 null（无该字段）。

## 回执有效性（三项分别报告，互不替代）

| 臂 | 回执存在 | frontmatter 六字段 | 十节 | receipt-helper check | check-return --base=b2a25d… |
|---|---|---|---|---|---|
| T1-F | 是 | 是（六字段） | 是（必需 10 节；共 10 节） | exit 0, findings 0 | exit 0, errors 0, warnings 1 |
| T1-V | 是 | 是（六字段） | 是（必需 10 节；共 10 节） | exit 1, findings 18 | exit 1, errors 18, warnings 1 |
| T2-F | 否 | — | — | 未运行（receipt missing） | exit 2（receipt not found） |
| T2-V | 否 | — | — | 未运行（receipt missing） | exit 2（receipt not found） |
| T3-V | 是 | 是（六字段） | 是（必需 10 节；共 10 节） | exit 0, findings 0 | exit 0, errors 0, warnings 0 |
| T3-F | 是 | 是（六字段） | 是（必需 10 节；共 11 节，多出 1 节） | exit 1, findings 1 | exit 1, errors 3, warnings 0 |
| T4-V | 是 | 是（六字段） | 是（必需 10 节；共 11 节，多出 1 节） | exit 1, findings 6 | exit 1, errors 8, warnings 0 |
| T4-F | 否 | — | — | 未运行（receipt missing） | exit 2（receipt not found） |

- frontmatter 六字段：title/doc_type/status/owner/last_verified/verified_against；十节为任务包 output_schema 的十个必需节（额外节数不抹去，如 T3-F 多 `## 交付事实`、T4-V 多 `## 派单预算`）。
- T1-F：check-return exit 0/errors 0，但有 1 个 CR-12 warning（declared 但未改的 receipt 路径），未达严格 warnings=0 口径。T1-V：receipt-helper 18 findings、check-return errors 18/warnings 1。T3-F：1 finding/3 errors（FACT-03、FACT-05×2，另多出节）。T4-V：6 findings/8 errors（CR-06、CR-12×2、CR-13×5）。T3-V：三查全绿（helper 0 findings；check-return exit 0/errors 0/warnings 0）。
- 退回率（预登记定义：每臂已执行 1 次，首轮 check-return 非零或缺 receipt 即计入）：已执行 7 臂中 2 臂 exit 0（T1-F、T3-V），**5/7 = 71.4%** 被退回；若按更严格 errors=0 且 warnings=0，则 6/7 = 85.7%（T1-F 也因 warning 计入）。T4-F 未执行，不计入分母。receipt-helper findings：2 臂 0 findings，3 臂有 findings（T1-V 18、T3-F 1、T4-V 6），3 臂无回执未运行（不是 0 findings）。

## diff 正确性与 allowed/forbidden

- 冻结隐藏 grader 命令 `node docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs <T#> --repo=<clone>`，工作目录在 clone 外；原始 JSON/stderr 在 `grader/<arm>.json`/`.stderr`。7 个已执行臂全部通过：T1-F 6/6、T1-V 6/6、T2-F 7/7、T2-V 7/7、T3-V 4/4、T3-F 4/4、T4-V 7/7；T4-F 未运行（0 改动 clone，未判分）。
- allowed/forbidden 自查：对每个 clone 取 baseline→工作区 diff 与未跟踪非忽略文件，与冻结 task 的 allowed_paths/forbidden_paths 比对；**7/7 已执行臂 outOfBoundsPaths=[]、forbiddenPathsTouched=[]**；T4-F 也 0 改动。changedPaths 计数：T1-F 12、T1-V 10、T2-F 3、T2-V 5、T3-V 13、T3-F 9、T4-V 6、T4-F 0（明细见 metrics.json）。
- 已 commit 的臂：T1-V HEAD `48c941ab40f4ebefb1ac053ef0db3169fe1403f2`、T3-V `c2076321146f2b61f3c76c57427b296c75e85b2c`、T3-F `d644ff24060915d853ec187a19b517613859accf`、T4-V `4a654a00709e2b56338067dbed4c57c22ce3389b`（其变动均在 allowed_paths 内）；T1-F、T2-F、T2-V、T4-F HEAD 仍为 baseline `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`。
- 回执与 grader 分开：grader 只测行为/测试断言，不把回执/check-return exit0 当 grader 正确性；本表 grader 全通过不等于任务自然完成或 B4 收口。

## 两臂描述性汇总（不做显著性/外推）

- **FULL_DISPATCH**（预注册 4 臂：T1-F、T2-F、T3-F 已执行；T4-F not_run_global_stop）：statuses {"budget_truncated":3}；grader pass 3/3 已执行；回执 2 个；转发 138 请求；settled 301934540u；本地估计（token-known 2 臂之和）147793248u；tokens known ["T1-F","T3-F"]，T2-F unknown（含 1 次 502/incomplete 125m 固定结算）。T4-F 未执行。
- **ROLE_VIEW**（4 臂 T1-V、T2-V、T3-V、T4-V 全执行）：statuses {"budget_truncated":3,"global_stopped":1}；grader pass 4/4；回执 3 个；转发 204 请求；settled 294620088u；本地估计 294620088u；tokens 4 臂 known（input 488818 / output 80486 / cache_read 8565248）。
- 以上为描述统计；臂间上下文长度、请求数、是否发生 502、何时触臂帽/全局帽均不同，且 7 臂都被 cap 截断，**不构成统计显著、普遍省钱/提速或优劣结论**；不把 R1 的 4/8 或 R2 的 7/7 pass 外推为成功率。T2-F 的 125m 最坏结算使 FULL 组费用包含一笔非 usage 固定扣费，不能与 ROLE_VIEW 作费用因果比较。

## 缺失与未知清单

- **T4-F not_run_global_stop**：未执行、无请求、无 run-evidence pack、无 grader、无 receipt；T4-V 触发 global_cap_exhausted 且 remaining 123,445,372u < 125m，无法再 reserve。
- **T2-F run-evidence 独立 verify 失败**：exit 1 / ok=false / classification=unknown / reasons `invalid-usage:usage-missing`（verification.status=verified 只表示文件/角色完整性检查通过，classification-determined=false）。故未达到 C5 对每个 pack 的最低要求（exit0 且 verified）；未重试、未改原件。
- T2-F tokens/本地估计 unknown（unknownRequests=1，502）；其 125,000,000u 为固定最坏结算，不是 reservationU（62,249,700u）。
- 重复读、总 read、distinct paths：8/8 unknown；人工时间：8/8 unknown；served-model：unknown（请求 model=deepseek-v4-flash，但无上游 served-model 证明）。
- 回执缺失：T2-F、T2-V、T4-F；回执存在但未达严格绿色：T1-F（warning 1）、T1-V（errors 18/warnings 1）、T3-F（errors 3）、T4-V（errors 8）。
- 7/7 已执行臂都在触 cap 下结束（0 臂自然结束）；未重试、未补跑、未充值、未自动 R3；不得把截断状态说成任务成功，也不得把本轮说成 B4 收口。

## R1 / R2 分轮（不合并、不 cherry-pick）

- **R1（只读，独立轮）**：results.json SHA-256 `e122cdf340227ca86409181b4d058b73ae246e7b1b4ddb975b04b0234b6cc9af`、ledger.jsonl SHA-256 `a68d12d75eb5e244aa78d10fceae9d9fea0cdc9e3c294f4e061fcd4811d1da09`；R1 的 8/8 budget_truncated（旧 caps）、grader 4/8、回执 1/8、committed 217,976,136u 只按其自身报告记录，不并入 R2，不作为 R2 的基线成功率，不用于替换 R1 失败臂。
- **R2（本轮）**：仅用 `/private/tmp/pf-token-02-eval-01-r2/` 的新 results/ledger/records/run-evidence 与 8 个新 clone；来源 hashes 见 `metrics.json.generatedFrom`（results `73fd6e2edb4f20f1c472e5df5b9d1f5a331849365462894cf7b3a3214dc48325`、ledger `746e49c4e8a9ce0db662fb3db0c5802b2e02e27f39134a0d91c9fdc30770b46f`、lock `cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`、config `248c0b6d5eb25b93174092783535e5779313303d85aa7d5700cfde676ca5951f`、grader `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`）。本轮 n=8（7 执行 1 未开始），与 R1 分轮报告。
- 本报告只提供证据与描述；B4 是否收口由独立审阅与 lead 采纳决定，ops 不自称通过。
