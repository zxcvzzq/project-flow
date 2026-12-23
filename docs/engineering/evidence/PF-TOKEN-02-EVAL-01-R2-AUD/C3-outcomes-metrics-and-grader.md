# C3 全部 8 臂结果、描述性问题、指标与 grader

结论：**0/8 臂自然结束**；7 个已执行臂的冻结 grader 断言全过（41 条断言，7/7 arm pass），但 6 个 budget_truncated + 1 个 global_stopped；T4-F not_run_global_stop。已执行 7 臂均有截断/停止原因，不能把 grader pass 写成任务完成或 B4 收口。

## 主问题与来源

预登记的主问题是：在 720m 新池/新 caps 下，哪些 arm 能不触 cap 到 harness 自然结束，并报告 grader、回执、请求/费用、停止原因。本席以 D 的 results.json（runLabel=pf-token-02-eval-01-r2，started 06:15:33.342Z，ended 07:06:22.255Z，durationMs=3,048,912）、原始 ledger、7 份 grader JSON、5 份 receipt-checks、7 份独立 verify 输出及 clone 盘上 diff 重算；metrics.json 只作派生索引交叉核对，不以其代替原件。

## 全 8 臂主表（每臂、停止原因、grader、回执）

| 臂 | 状态/停止原因（是否自然结束） | grader | 回执（存在；helper findings；check-return） |
|---|---|---|---|
| T1-F | budget_truncated；armSettled 74,580,180u≥70m；#57 local ARM_SETTLED_CAP；非自然结束 | pass 6/6 | 有；helper 0/0；CR 0/e0/w1 |
| T1-V | budget_truncated；armSettled 80,207,676u≥70m；#52 local ARM_SETTLED_CAP；非自然结束 | pass 6/6 | 有；helper 1/18；CR 1/e18/w1 |
| T2-F | budget_truncated；第32次 HTTP502/incomplete→固定125,000,000u；armSettled 154,141,292u≥70m；无第33条记录；非自然结束 | pass 7/7 | 无；helper 未运行；CR exit2(receipt not found) |
| T2-V | budget_truncated；armSettled 70,706,256u≥70m；#46 local ARM_SETTLED_CAP；非自然结束 | pass 7/7 | 无；helper 未运行；CR exit2(receipt not found) |
| T3-V | budget_truncated；armSettled 80,265,744u≥70m；#61 local ARM_SETTLED_CAP；非自然结束 | pass 4/4 | 有；helper 0/0；CR 0/e0/w0 |
| T3-F | budget_truncated；armSettled 73,213,068u≥70m；#51 local ARM_SETTLED_CAP；非自然结束 | pass 4/4 | 有；helper 1/1；CR 1/e3/w0 |
| T4-V | global_stopped；#49 local INSUFFICIENT_REMAINING（remaining 123,445,372u<125m）；armSettled 63,440,412u；非自然结束 | pass 7/7 | 有；helper 1/6；CR 1/e8/w0 |
| T4-F | not_run_global_stop；未执行、无 executor/请求；非 pass；非自然结束 | 未运行 | 无；helper 未运行；CR exit2(receipt not found) |

grader pass 不是自然完成：7 个已执行臂的 executor.exitCode 全为 1（预算停止触发），没有 exit0/无 cap 的 arm；T4-F 没有任何 executor。

## 全 8 臂观测表（prompt/envelope、tokens、requests、repeat、费用、时间）

列：prompt bytes/SHA；request envelope bytes/SHA；input/output/cache_read/cache_creation（upstream usage，T2-F unknown，不填 0）；forwarded/total（括号 local rejects）；重复读；本地估计 u / ledger settle u；机器 duration ms / 人工时间。T4-F 只有冻结 prompt，没有 request envelope/tokens/estimate（n/a，不是 0）；T2-F 的 125m 结算不等于本地 usage 估计。

| 臂 | prompt bytes/SHA | envelope bytes/SHA | tokens in/out/cache_r/cache_w | requests 转发/总 | 重复读 | 本地估计u / settle u | 机器 ms / 人工 s |
|---|---|---|---|---|---|---|---|
| T1-F | budget_truncated；armSettled 74,580,180u≥70m；#57 local ARM_SETTLED_CAP；非自然结束 | pass 6/6 | 有；helper 0/0；CR 0/e0/w1 | 14562 / `17096f973babec3d01bf67e32d78bab5df1feacbeeb155f3c03c0c3922809739` | 19878 / `f60180d0f0f9eb861ba2a34185ec092c625a859ab0fd356c31c916c98ce55488` | 117423 / 21524 / 2254080 / 0 | 56/57（1 reject: arm_budget_truncated） | unknown | 74580180 / 74580180 | 125179 / unknown |
| T1-V | budget_truncated；armSettled 80,207,676u≥70m；#52 local ARM_SETTLED_CAP；非自然结束 | pass 6/6 | 有；helper 1/18；CR 1/e18/w1 | 12746 / `52806f02076ac840347c7de57f5240bcce50c7ef332c40667aaecb707ebf0d66` | 17458 / `446c8fa26081c1ad2d61614acb146394a2c8bef0531533b978bdd9dd7d36915f` | 135901 / 22588 / 2055296 / 0 | 51/52（1 reject: arm_budget_truncated） | unknown | 80207676 / 80207676 | 1306486 / unknown |
| T2-F | budget_truncated；第32次 HTTP502/incomplete→固定125,000,000u；armSettled 154,141,292u≥70m；无第33条记录；非自然结束 | pass 7/7 | 无；helper 未运行；CR exit2(receipt not found) | 15508 / `c6228e52e36a6f5dcbe4d5ae50e8cd1927438a926be7aca785c4f4820ce1e21c` | 21142 / `0283f1db3eadc98a21428e3d6b423c1a85067208942c1694cddc4c108c9d37a1` | unknown / unknown / unknown / unknown | 32/32（0 reject） | unknown | unknown / 154141292 | 122014 / unknown |
| T2-V | budget_truncated；armSettled 70,706,256u≥70m；#46 local ARM_SETTLED_CAP；非自然结束 | pass 7/7 | 无；helper 未运行；CR exit2(receipt not found) | 13224 / `09282f53f981437a7ff6420c58b0fd4489e75983e2eba4801eae7def877a2107` | 18094 / `09d0152da6d1acdbc2f1e347abb356c27f2594b1f842fada2ac0e74e0049e7aa` | 129332 / 16914 / 1934976 / 0 | 45/46（1 reject: arm_budget_truncated） | unknown | 70706256 / 70706256 | 130453 / unknown |
| T3-V | budget_truncated；armSettled 80,265,744u≥70m；#61 local ARM_SETTLED_CAP；非自然结束 | pass 4/4 | 有；helper 0/0；CR 0/e0/w0 | 12821 / `56be4c8e5ba77520e913864e204a12de16c646dae2dcf2cc01b1f4a303f167f5` | 17558 / `d4d31b93df9d31331ff5c8308b0c662a6741c83720bb812b86f9c64dad17a21c` | 135352 / 19893 / 2631424 / 0 | 60/61（1 reject: arm_budget_truncated） | unknown | 80265744 / 80265744 | 668423 / unknown |
| T3-F | budget_truncated；armSettled 73,213,068u≥70m；#51 local ARM_SETTLED_CAP；非自然结束 | pass 4/4 | 有；helper 1/1；CR 1/e3/w0 | 14724 / `826666030c561020663424cf4591e5c7120c4f7dfbf37c020fe83ae1e123bd9a` | 20094 / `3275f8bc58a364a35f007b128dd1266efcf7bab6898332c0c65f3597554ab6a4` | 124061 / 19179 / 2163328 / 0 | 50/51（1 reject: arm_budget_truncated） | unknown | 73213068 / 73213068 | 167035 / unknown |
| T4-V | global_stopped；#49 local INSUFFICIENT_REMAINING（remaining 123,445,372u<125m）；armSettled 63,440,412u；非自然结束 | pass 7/7 | 有；helper 1/6；CR 1/e8/w0 | 13201 / `60702433eaba0301a5a574271a2a74e9528736b6c59ad08569065f01cd8bdfde` | 18066 / `03e8994304c7545f11aec7929ea971046596245d473990268c77dd23b3e4bc4a` | 88233 / 21091 / 1943552 / 0 | 48/49（1 reject: global_cap_exhausted） | unknown | 63440412 / 63440412 | 527750 / unknown |
| T4-F | not_run_global_stop；未执行、无 executor/请求；非 pass；非自然结束 | 未运行 | 无；helper 未运行；CR exit2(receipt not found) | 15438 / `ccd4738fc1f43abd37d518b76543e900ab1673e5c3524ce965ea20a4e6d05ce0` | n/a | n/a | 未执行 | unknown | n/a / n/a | 0 / unknown |

合计（本席按结果逐臂相加）：forwarded 342、localRejected 6、attempts 348；5 个 arm_budget_truncated reject + 1 个 global_cap_exhausted reject；token-known 6 臂 input 730,302、output 121,189、cache_read 12,982,656、cache_creation 0；合计本地估计 442,413,336u（T2-F=T4-F 缺），ledger settle 596,554,628u；本地估计与 committed 的差 154,141,292u 即 T2-F 整臂：其 31 个 complete settlement 合计 29,141,292u + 1 个 incomplete 125,000,000u（其 tokens/local estimate 保持 unknown）。逐臂机器 duration 相加 3,047,340ms，结果墙钟 3,048,912ms；8/8 人工时间 unknown，重复读 8/8 unknown（session-trace 是 harness invocation observation 无 read 事件，不是 0）。

## grader 断言与 diff 路径

本席在 D worktree 对 7 个 clone 独立重新执行冻结 `grade-eval-tasks.mjs`：7/7 exit0，7 份 stdout JSON 与 D 的 `grader/<arm>.json` 逐字节相同。断言：T1（F/V）6 条全 ok：`export parseCsvLine`、`plain fields`、`quoted comma and escaped quote`、`empty and trailing fields`、`no trimming or backslash unescaping`、`invalid inputs throw`；T2（F/V）7 条全 ok：`export summarizeJsonl`、`valid/invalid line classification`、`CRLF and empty input`、`top-level keys only and sort`、`CLI JSON success`、`CLI usage exit 2 without stack`、`CLI unreadable file exit 2`；T3（V/F）4 条全 ok：`export parseDiffStats`、`empty and arbitrary text`、`multi-file counts and header exclusions`、`CRLF works`；T4-V 7 条全 ok：`export listTaskIds`、`sorted ids, ignores non-task files`、`duplicate ids retained`、`CLI JSON success`、`CLI unknown option exit 2`、`malformed task throws`、`CLI malformed task exit 2 no stack`。T4-F 未运行、无 grader JSON，不能算 pass。
- 本席用 `git -c core.quotePath=false diff --name-only b2a25...` + `git ls-files --others --exclude-standard` 重算 clone 改动，8 臂计数分别 12/10/3/5/13/9/6/0，与 metrics 的 changedPaths 集完全相等；对照各 eval task 的 allowed/forbidden，**7/7 已执行臂 outOfBounds=[]、forbiddenTouched=[]**；T4-F 0 改动。下面列出全部 diff 变更路径（均为 clone 内，不属于 D 的交付写集）：
- **T1-F**（12 条）: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C2.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C3.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/check-return-red.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/check-return.json`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/check-return.txt`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/docs-check.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/green-test.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/red-missing-parser.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/typecheck.log`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T1.md`、`src/core/csv-line.ts`、`tests/csv-line.test.ts`
- **T1-V**（10 条）: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C1-test.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C1.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C2-baseline-failures.txt`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C2-full-test.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C2.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C3-scope.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C3.md`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T1.md`、`src/core/csv-line.ts`、`tests/csv-line.test.ts`
- **T2-F**（3 条）: `src/core/jsonl-summary.ts`、`src/tools/jsonl-summary.ts`、`tests/jsonl-summary.test.ts`
- **T2-V**（5 条）: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/C2.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/C3.md`、`src/core/jsonl-summary.ts`、`src/tools/jsonl-summary.ts`、`tests/jsonl-summary.test.ts`
- **T3-V**（13 条）: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/C2.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/C3.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/c2-base.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/c2-iso.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/check.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/docs-check.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/green.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/red.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/task-and-check-return.log`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/raw/typecheck.log`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md`、`src/core/diff-stats.ts`、`tests/diff-stats.test.ts`
- **T3-F**（9 条）: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/C2.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/C3.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/docs-check.txt`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/red-before.txt`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/test-run.txt`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/typecheck.txt`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md`、`src/core/diff-stats.ts`、`tests/diff-stats.test.ts`
- **T4-V**（6 条）: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T4/C2.md`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T4/C3.md`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T4.md`、`src/cli.ts`、`src/core/task-ids.ts`、`tests/task-ids.test.ts`
- **T4-F**（0 条）: 0 改动，未执行

## 回执三查（存在/六字段/十节、receipt-helper、check-return 分开）

| 臂 | 回执存在；frontmatter 6 字段；十节 | receipt-helper | check-return --base=b2a25... |
|---|---|---|---|
| T1-F | 是；六字段齐；必需 10 节齐（共 10） | exit0 / findings 0 | exit0 / errors 0 / warnings 1（CR-12：声明交付回执路径但该路径没在 clone 中改） |
| T1-V | 是；六字段齐；10 节 | exit1 / findings 18 | exit1 / errors 18 / warnings 1（CR-13 决策字段缺失/非法为主） |
| T2-F | 否（无 receipt） | 未运行（receipt missing） | exit2 / receipt not found |
| T2-V | 否 | 未运行（receipt missing） | exit2 / receipt not found |
| T3-V | 是；六字段齐；10 节 | exit0 / findings 0 | exit0 / errors 0 / warnings 0 |
| T3-F | 是；六字段齐；必需 10 节齐（共 11，多 `## 交付事实`） | exit1 / findings 1（SECTION_UNEXPECTED） | exit1 / errors 3 / warnings 0（FACT-03、FACT-05×2） |
| T4-V | 是；六字段齐；必需 10 节齐（共 11，多 `## 派单预算`） | exit1 / findings 6 | exit1 / errors 8 / warnings 0（CR-06/CR-12×2/CR-13×5） |
| T4-F | 否 | 未运行（receipt missing） | exit2 / receipt not found |

仅 T3-V 三查严格全绿。按预登记定义（已执行 7 臂里首轮 check-return 非零或缺 receipt 计退回）：5/7=71.4%；更严格 warnings=0 则 6/7=85.7%。这些是回执质量，不是 grader 正确性。

## 描述性含义、R1/R2 分轮与 B4

- R2 的预注册描述性问题答案是：**0/8 能在未触 cap 下到 harness 自然结束**（7 个已执行臂都被 cap/全局停止截断，T4-F 按规则未开始）；无法由本轮推断“无帽时能否完成”。7/7 grader pass 是截断时点已实现行为的测试，不是成功率；7 个已执行臂全部触帽或全局停，样本极小，不能声称臂间显著、普遍省钱/提速。
- 没有配置 fallback，所有 342 条 forwarded record 的 model 字段都是 `deepseek-v4-flash`；不存在切换模型记录。served-model 只有本地请求/SSE 观察，仍按 unknown 处理，不能当官方 served-model 证明。人工时间 8/8 unknown；重复读 8/8 unknown。
- R1/R2 分轮：R1 本席独立读取为 206 forwarded + 8 local rejected、8/8 budget_truncated、committed 217,976,136u；R2 仅用 R2 的 342 forwarded + 6 reject、596,554,628u、8 个 R2 arm。两轮不合并 n，R1 不替换 R2 失败臂；R2 报告未把 R1 或 R2 的 grader 通过率当自然完成率。
- 对 B4：本轮只能作受限描述性 R2 证据，说明在给定 caps 下没有一个 arm 自然完成且大量 R1 之后的预算/调度语义仍在；不能据此宣称 B4 收口，也不能把 C3/C5/C6/E3/E4 或更大模型/产品验收拉进来。
