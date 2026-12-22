# C5 原始证据、独立 verify 与受限报告（最终报告）

## 一句话结果

8 个安排臂各执行恰好一次真实调用，全部因单臂预算帽 `budget_truncated` 而提前结束；冻结隐藏 grader 4/8 通过（T1-F、T2-V、T3-F、T4-V），8/8 无越界；仅 T3-F 产出回执（receipt-helper 0 findings；check-return exit 0 / errors 0 / warnings 1）；全部 8 个 run-evidence pack 独立 verify=verified。本报告只是证据与结论草稿，不自行判定 B4 通过。

## 原始 run-evidence（每次 invocation 前 begin、后 seal，独立于 `/private/tmp/pf-token-02-eval-01/run-evidence/` 保存）

| 臂 | label | manifestSha256 | roles present | completion | exec exit | 独立 verify | classification / reasons |
|---|---|---|---:|---|---:|---|---|
| T1-F | pf-token-02-eval-01-T1-F | b7827eaddde6644bdea05fa481828f77e7507b3a6bd9626850629331bcf911d9 | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |
| T1-V | pf-token-02-eval-01-T1-V | 3390fb03cd70126026dcf180111675c4581acfa3c18edc711324bfd2c9a28ab4 | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |
| T2-F | pf-token-02-eval-01-T2-F | c4850f0f37c4d3cf1d957baff4352e0e087fbcc98e3f6cf2987fc155bfdacdba | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |
| T2-V | pf-token-02-eval-01-T2-V | 21d353e38745ba1f07bfb91115597ffeb27fdba52c5f5d4737f07747fe3f321d | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |
| T3-V | pf-token-02-eval-01-T3-V | 3ae96d9d53c9d68c73f3fb93955404c6f8a3a27c969f413268aa227a3427483b | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |
| T3-F | pf-token-02-eval-01-T3-F | 8ab07db2d88729cc4374cbb1252cf34dc18b203f7620d90218ee07957690bb86 | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |
| T4-V | pf-token-02-eval-01-T4-V | 00d85912ff9d3aede941f81b9f79042ed5a169c4a819b8ae899e3440ae9fa710 | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |
| T4-F | pf-token-02-eval-01-T4-F | e678aae5395130127801d06391f0604c5cb61393489f359a7f2900a7a7f583c1 | 7/7 | complete | 1 | exit 0, verified | failure / exit-code-nonzero:1 |

- 原始 pack 绝对路径：`/private/tmp/pf-token-02-eval-01/run-evidence/pf-token-02-eval-01-<arm>`；七个角色 request/stdout/stderr/final/budget-before/budget-after/session-trace 在 8 个 pack 中均为 `present`（7/7），无缺失角色；未伪造任何 completion/outputComplete/usage。`exitCode=1` 来自 harness 按单臂帽回 429 RATE_LIMIT 后 DSH 的退出，不是全局证据不变量失败。
- 独立 verify 命令：`node src/tools/run-evidence.ts verify --pack=<pack> --json`，从磁盘原件执行 8 次，exit 均为 0 且 `verification.status=verified`；原始输出保存于 `run-evidence-verify/<arm>.json`（stderr 全 0 字节）。manifest 哈希与 `results.json` 中 `runEvidence.manifestSha256` 逐臂一致。
- 派生件 `metrics.json` / `results.json` / `ledger.jsonl` 只引用原件；原始 pack 未被改写。未使用 run-continue 自动续写，也没有第二个 invocation。

## 最终逐题×臂原始表（8 行，全部保留）

| 题 | 臂 | 状态 | grader 正确性 | 回执有效（三查） | 提示 B | input/out tokens | cache read/write | 重复读 | 请求 转发/总 | 本地估计 u | 机器 ms | 人工 s | 缺失 |
|---|---|---|---|---|---:|---|---|---|---|---:|---:|---|---|
| T1 | F | budget_truncated | pass 6/6 | 无回执 | 14482 | 58217/5402 | 948736/0 | unknown | 23/24 | 29639916 | 28642 | unknown | 回执、重复读、人工时间 |
| T1 | V | budget_truncated | fail 1/6 | 无回执 | 12737 | 36454/2592 | 283008/0 | unknown | 13/14 | 15744648 | 13928 | unknown | 回执、重复读、人工时间 |
| T2 | F | budget_truncated | fail 0/7 | 无回执 | 15428 | 44062/8359 | 1228672/0 | unknown | 32/33 | 30621432 | 39642 | unknown | 回执、重复读、人工时间 |
| T2 | V | budget_truncated | pass 7/7 | 无回执 | 13215 | 43957/9105 | 1260800/0 | unknown | 32/33 | 31677900 | 49139 | unknown | 回执、重复读、人工时间 |
| T3 | V | budget_truncated | fail 0/4 | 无回执 | 12812 | 44497/3506 | 967168/0 | unknown | 32/33 | 23359308 | 83637 | unknown | 回执、重复读、人工时间 |
| T3 | F | budget_truncated | pass 4/4 | 有：helper 0 findings；check-return exit0/err0/warn1（CR-12） | 14644 | 37804/11515 | 1048576/0 | unknown | 32/33 | 31450656 | 48899 | unknown | 重复读、人工时间、warnings=0 未达 |
| T4 | V | budget_truncated | pass 7/7 | 无回执 | 13192 | 42825/9288 | 754048/0 | unknown | 23/24 | 28517388 | 32566 | unknown | 回执、重复读、人工时间 |
| T4 | F | budget_truncated | fail 2/7 | 无回执 | 15358 | 55982/5345 | 626048/0 | unknown | 19/20 | 26964888 | 21896 | unknown | 回执、重复读、人工时间 |

- 汇总：转发 206 / 尝试 214 请求；输入 363,798、输出 55,112、cache_read 7,117,056、cache_write 0 tokens；本地估计 217,976,136u；机器时长 318,349 ms；证据 8/8 verified。
- 提示 bytes/SHA-256 见 C1/C2；实际 stdin 解码后与冻结 prompt 8/8 字节一致。人工时间未记录，全部 unknown。

## 两臂描述汇总（描述性，不声称显著/普遍）

- FULL_DISPATCH（4 臂）：全部 budget_truncated；grader 通过 2/4（T1-F、T3-F）；1 个回执（T3-F，且 check-return 有 1 warning）；转发 106 请求；本地估计 118,676,892u。
- ROLE_VIEW（4 臂）：全部 budget_truncated；grader 通过 2/4（T2-V、T4-V）；0 个回执；转发 100 请求；本地估计 99,299,244u。
- 原始配对（view−full）：T1 15,744,648−29,639,916=−13,895,268u（V fail/F pass）；T2 31,677,900−30,621,432=+1,056,468u（V pass/F fail）；T3 23,359,308−31,450,656=−8,091,348u（V fail/F pass）；T4 28,517,388−26,964,888=+1,552,500u（V pass/F fail）。组间总差 −19,377,648u 受触发点/上下文影响，只作描述，不作因果或显著性结论。
- 提示字节下降（V 比 F 少 12.05%–14.34%）不等价于 token/费用下降；本轮费用由实际 usage 计算。

## 失败与缺失清单

- 8/8 臂都以 budget_truncated 结束：T2-F、T2-V、T3-V、T3-F 达 32 次请求上限；T1-F、T4-V、T4-F 的下一请求 body 超过 per-request 可容纳 250,282B；T1-V 的下一请求预占 80,229,000u 超 80m。均属单臂停止，无全局停止。
- 7/8 臂缺回执（T1-F、T1-V、T2-F、T2-V、T3-V、T4-V、T4-F）。T3-F 回执存在且 receipt-helper exit 0/0 findings，但 check-return 有 CR-12 warning 1，未达到严格 warnings=0 口径；其 errors=0、exit=0。
- T1-V、T3-V 无任何文件改动（在首次编辑前触帽）；T2-F 与 T4-F 只有部分改动（缺 core 模块/CLI 接线）→ grader fail；T1-F、T2-V、T3-F、T4-V grader pass。
- 重复读 / read 统计：unknown（trace 无 read 事件）；人工时间：unknown；served-model：unknown。
- 失败臂未重试、未补跑、未换模型；旧手工单题样本未计入本轮。

## 数据来源与限制

- 原始结果：`/private/tmp/pf-token-02-eval-01/results.json`（SHA-256 `e122cdf340227ca86409181b4d058b73ae246e7b1b4ddb975b04b0234b6cc9af`，副本 `results.json`）；ledger：`/private/tmp/pf-token-02-eval-01/ledger.jsonl`（SHA-256 `a68d12d75eb5e244aa78d10fceae9d9fea0cdc9e3c294f4e061fcd4811d1da09`，副本 `ledger.jsonl`）；per-request records 在 `/private/tmp/pf-token-02-eval-01/records/`。
- 派生的逐臂机器可读汇总在 `metrics.json`（`derived=true`，引用上述 results/ledger/config/lock SHA-256）。
- 费用均为本地保守上界估计（非官方账单）；无 served-model 证明；样本量 8（4 题×2 臂）且全部被帽截断，不能外推为统计显著、普遍省钱/提速或 B4/C6/C3/E1 的验收。
- 结果只供独立审阅与 lead 裁定；ops 未自判 B4 通过，未 push/gate/合并。
