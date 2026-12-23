# C5 原始证据、独立 verify 与受限最终报告（R2）

## 一句话结论

R2 只有 7/8 臂真正执行（T4-F not_run_global_stop）：6 臂 budget_truncated，T4-V global_stopped（global_cap_exhausted）；已执行 7 臂的冻结隐藏 grader **全部通过（7/7）**，均无 allowed/forbidden 越界；5 臂有回执，其中仅 T3-V 三查严格全绿；run-evidence 独立磁盘 verify **6/7 已执行 pack 为 exit 0 且 verification.status=verified，T2-F 为 exit 1 / ok=false（classification=unknown / invalid-usage:usage-missing）**，T4-F 无 pack。R2 ledger committed 596,554,628u、remaining 123,445,372u。本报告只交付证据与描述，**不自行判定 B4 通过或收口**；所有失败与 unknown 原样保留、未重试。

## 原始 run-evidence（每臂 invocation 前 begin、后 seal 恰一次；独立目录）

| 臂 | label | manifestSha256 | roles present | completion | exec exit | 独立 verify | classification / reasons |
|---|---|---|---:|---|---:|---|---|
| T1-F | pf-token-02-eval-01-r2-T1-F | `da0a3332cc908a58b0019fd9d62d91c00d2e16f8ae2987b679905f4126afbcf3` | 7/7 | complete | 1 | exit 0, verified | failure / ["exit-code-nonzero:1"] |
| T1-V | pf-token-02-eval-01-r2-T1-V | `55793ad55ca0c5b4d1fbb7e406f790bfd0b7c9f0baa1415924cb55cb560fbe13` | 7/7 | complete | 1 | exit 0, verified | failure / ["exit-code-nonzero:1"] |
| T2-F | pf-token-02-eval-01-r2-T2-F | `b37340a42440156478771859aa2c8651c22b1a47ea06d280d08f826594b2ead7` | 7/7 | complete | 1 | exit 1, ok=false, verification.status=verified | unknown / ["invalid-usage:usage-missing"] |
| T2-V | pf-token-02-eval-01-r2-T2-V | `f21b67398b96c19c21c011330a6f7c92e3f70bbb749b41a5035a173f032d5c67` | 7/7 | complete | 1 | exit 0, verified | failure / ["exit-code-nonzero:1"] |
| T3-V | pf-token-02-eval-01-r2-T3-V | `9f9b5f66c562b60ddcf5c19ada4d046c39b4af219cfcecd493b9dfe1be4e247d` | 7/7 | complete | 1 | exit 0, verified | failure / ["exit-code-nonzero:1"] |
| T3-F | pf-token-02-eval-01-r2-T3-F | `bc708e2c0cbdc6d1213eceb9ad35db8f9c9ced926a3c086e2a579b943a1500e0` | 7/7 | complete | 1 | exit 0, verified | failure / ["exit-code-nonzero:1"] |
| T4-V | pf-token-02-eval-01-r2-T4-V | `fbd38691bd8d10d1e2448b8dc68ecab2e63fb96bf7ace89ab34e696c7932c97e` | 7/7 | complete | 1 | exit 0, verified | failure / ["exit-code-nonzero:1"] |
| T4-F | — | 无 pack（未运行，not_run_global_stop） | — | — | — | — | — |

- 原始 pack 绝对路径：`/private/tmp/pf-token-02-eval-01-r2/run-evidence/pf-token-02-eval-01-r2-<arm>`；7 个已执行 pack 的 7 个角色 request/stdout/stderr/final/budget-before/budget-after/session-trace 均 `present`（7/7），无 missing 角色。T4-F 未 invocation，无 pack/manifest，不用 R1 证据或旧标签补缺。
- 独立 verify 命令：`node src/tools/run-evidence.ts verify --pack=<pack> --json`，从磁盘对每个已有 pack 执行一次，输出存 `run-evidence-verify/<arm>.json`（stderr 同目录）。6 臂 exit 0 / ok=true / verification.status=verified；**T2-F exit 1 / ok=false**：verification.status=verified（evidence-integrity/write-scope/raw-roles 等检查）但 `classification-determined=false`、classification=unknown、reasons=[`invalid-usage:usage-missing`]（HTTP 502 的缺 usage 请求）。这未满足 C5 “exit0 且 verification.status=verified” 的最低要求，按失败原样保留，不改 pack、不重试。
- manifestSha256 与 results.json 的 runEvidence.manifestSha256 逐臂一致；原始 pack 未被改写。`session-trace` 角色 present 但其 `nativeSessionTrace.status=missing`（external executor protocol 无 native session trace channel）；无 read 事件 → 重复读 unknown（不填 0）。未使用 run-continue 写第二个 invocation。
- manifest completion：7 个已执行 pack 均 `completion=complete`、exec exit=1（harness/executor 过程退出；不是按 status 伪造的 outputComplete 或 usage）。roles 的字节/SHA 记录在 metrics.json.runEvidence.roles。

## 最终逐题×臂原始表（全 8 臂，含未执行/触帽）

| 题 | 臂 | 状态 | grader | 回执三查（存在/FM+十节/helper/check-return） | prompt B | input / output | cache_read / write | 重复读 | 请求 转发/总 | 本地估计 u | 机器 ms | 人工 s | 缺失 |
|---|---|---|---|---|---:|---|---|---|---|---:|---:|---|---|
| T1 | F | budget_truncated | pass 6/6 | 有：FM+10节 OK；helper exit 0/0 findings；check-return exit 0/err0/warn1 | 14562 | 117423 / 21524 | 2254080 / 0 | unknown | 56/57 | 74580180 | 125179 | unknown | check-return warning 1（未达严格绿）；重复读/人工时间 unknown |
| T1 | V | budget_truncated | pass 6/6 | 有：FM+10节 OK；helper exit 1/18 findings；check-return exit 1/err18/warn1 | 12746 | 135901 / 22588 | 2055296 / 0 | unknown | 51/52 | 80207676 | 1306486 | unknown | helper 18 findings；check-return exit 1 err18 warn1；重复读/人工时间 unknown |
| T2 | F | budget_truncated | pass 7/7 | 无回执（check-return exit 2 receipt not found） | 15508 | unknown | unknown | unknown | 32/32 | unknown（settle 154141292） | 122014 | unknown | 无回执；tokens/cache/本地估计 unknown；run-evidence verify exit 1；重复读/人工时间 unknown |
| T2 | V | budget_truncated | pass 7/7 | 无回执（check-return exit 2 receipt not found） | 13224 | 129332 / 16914 | 1934976 / 0 | unknown | 45/46 | 70706256 | 130453 | unknown | 无回执；重复读/人工时间 unknown |
| T3 | V | budget_truncated | pass 4/4 | 有：FM+10节 OK；helper exit 0/0 findings；check-return exit 0/err0/warn0；严格全绿 | 12821 | 135352 / 19893 | 2631424 / 0 | unknown | 60/61 | 80265744 | 668423 | unknown | 重复读/人工时间 unknown |
| T3 | F | budget_truncated | pass 4/4 | 有：FM+10节 OK；helper exit 1/1 findings；check-return exit 1/err3/warn0 | 14724 | 124061 / 19179 | 2163328 / 0 | unknown | 50/51 | 73213068 | 167035 | unknown | helper 1 findings；check-return exit 1 err3 warn0；重复读/人工时间 unknown |
| T4 | V | global_stopped | pass 7/7 | 有：FM+10节 OK；helper exit 1/6 findings；check-return exit 1/err8/warn0 | 13201 | 88233 / 21091 | 1943552 / 0 | unknown | 48/49 | 63440412 | 527750 | unknown | helper 6 findings；check-return exit 1 err8 warn0；重复读/人工时间 unknown；全局停（GLOBAL_CAP_EXHAUSTED） |
| T4 | F | not_run_global_stop | 未运行 | 无回执（check-return exit 2 receipt not found） | 15438 | n/a | n/a | unknown | 未执行 | n/a | 0 | unknown | 未执行：无请求/pack/grader/回执；重复读/人工时间 n/a |

- 汇总：已执行 7、未执行 1；转发 342 / 总尝试 348（6 次本地拒绝）；已转发中 341 次 complete-usage（6 个 token-known 臂 input 730,302 / output 121,189 / cache_read 12,982,656 / cache_write 0）与 1 次 T2-F HTTP 502/incomplete（固定 125,000,000u）；ledger committed 596,554,628u；本地估计（known 臂）442,413,336u。人工时间全部 unknown，机器时间见上表。
- 回执：T1-F（helper 0；check-return exit0 err0 warn1 CR-12）、T1-V（helper 18 findings；exit1 err18 warn1）、T3-V（helper 0；exit0 err0 warn0，严格全绿）、T3-F（helper 1 finding；exit1 err3 warn0）、T4-V（helper 6 findings；exit1 err8 warn0）有回执；T2-F、T2-V、T4-F 无回执（check-return exit2 receipt not found）。三查分开：frontmatter/十节存在性、receipt-helper findings、check-return 互不替代；明细在 C3 与 `receipt-checks/`。
- allowed/forbidden：7/7 已执行臂 outOfBounds=[]、forbiddenTouched=[]；T4-F 0 改动；changedPaths 数 12/10/3/5/13/9/6/0。冻结 grader 全部 7/7 已执行臂 pass（T1 6/6、T2 7/7、T3 4/4、T4 7/7），不代表自然完成。

## 两臂描述汇总（描述性，不声称显著/普遍）

- FULL_DISPATCH：4 预注册，3 已执行（T1-F、T2-F、T3-F；T4-F not_run_global_stop）；3 已执行全 budget_truncated；grader pass 3/3；回执 2（T1-F、T3-F）；转发 138；settled 301,934,540u；本地估计（2 known 臂）147,793,248u；T2-F tokens unknown（502/incomplete）。
- ROLE_VIEW：4 臂全执行；3 budget_truncated + 1 global_stopped（T4-V）；grader pass 4/4；回执 3（T1-V、T3-V、T4-V）；转发 204；settled 294,620,088u；本地估计 294,620,088u；tokens 4 臂 known。
- 两臂比较只作描述：不同请求数/上下文/是否 502/停止时点，且全部未自然结束；不声称某臂更优、显著、普遍省钱/提速。T2-F 的 125m 固定结算使 FULL 组总费用含非 usage 项。

## 数据来源、原件副本与限制

- 原始 R2 results：`/private/tmp/pf-token-02-eval-01-r2/results.json`（34825 B，SHA-256 `73fd6e2edb4f20f1c472e5df5b9d1f5a331849365462894cf7b3a3214dc48325`；副本 `results.json` 同字节/同 SHA）。原始 ledger：`/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl`（84313 B，SHA-256 `746e49c4e8a9ce0db662fb3db0c5802b2e02e27f39134a0d91c9fdc30770b46f`；副本 `ledger.jsonl` 同字节/同 SHA）；records 在 `/private/tmp/pf-token-02-eval-01-r2/records/`（348 个 request record）；packs 在 run-evidence 目录；grader/verify/receipt-check 原始 stdout/stderr 均保存在本证据目录。
- 派生的逐臂汇总 `metrics.json`（derived=true）引用 results/ledger/lock/config/prepared-manifest/grader/task 哈希：lock `cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`、config `248c0b6d5eb25b93174092783535e5779313303d85aa7d5700cfde676ca5951f`、prepared-manifest `e5687d89e210ab04f244663ad8ea083dde7af9dae68a0d0ac79d50095c5194ec`、grader `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`。派生件不改写原始件。
- R2 与 R1 分轮：R1 results SHA-256 `e122cdf340227ca86409181b4d058b73ae246e7b1b4ddb975b04b0234b6cc9af`、ledger `a68d12d75eb5e244aa78d10fceae9d9fea0cdc9e3c294f4e061fcd4811d1da09`（只读、未改）；R1 的 8/8 budget_truncated、grader 4/8、回执 1/8、committed 217,976,136u 仅作分轮记录，不并入 R2 n=16，不把 R1 的 4/8 当基线成功率，R2 也不替换 R1 失败臂。
- 限制：T4-F 未运行；T2-F 独立 verify 失败且 tokens/本地估计 unknown；T2-F 125m 为固定最坏结算、不是官方 usage；重复读（无 read trace）与人工时间 unknown；served-model unknown；费用为本地估计非官方账单；7 已执行臂都在 cap 下截断，不能外推自然完成率/成功率。
- 结论边界：不声称统计显著、普遍省钱/加速、官方账单或 served-model；不声称 B4 已收口或 C3/C5/C6/E1/E3/E4 完成。R2 仅交付证据与报告，B4 收口留独立审阅/lead 采纳；本轮无 R3。
