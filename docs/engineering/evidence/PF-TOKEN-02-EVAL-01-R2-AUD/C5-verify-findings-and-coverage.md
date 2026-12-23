# C5 run-evidence 独立验证、全部 findings 与不完整覆盖

结论：**not met（原 C5 的最低门槛未满足）**。本席从 D worktree 对 7 个实际存在的 R2 pack 逐个从盘重跑 `verify`：6 个 exit0/ok=true/verification.status=verified（但 classification 均为 failure），T2-F exit1/ok=false、status=verified 但 classification=unknown（`invalid-usage:usage-missing`）。T4-F 无 pack。6/7 exit0 不是 7/7 全部通过；没有任何篡改/损坏证据，也没有第 8 个 pack。

## 本席重跑命令与真实 exit（无管道吞码）

在 `cwd=/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup` 对每个已存在 pack 执行：

```text
node src/tools/run-evidence.ts verify --pack=/private/tmp/pf-token-02-eval-01-r2/run-evidence/pf-token-02-eval-01-r2-<arm> --json
```

stdout/stderr/退出码原样分别写入本 AUD 的 `C5-verify-rerun/<arm>.json|.stderr|.exitcode`。实际退出：T1-F 0、T1-V 0、T2-F **1**、T2-V 0、T3-V 0、T3-F 0、T4-V 0。T4-F 的 `run-evidence/pf-token-02-eval-01-r2-T4-F` 不存在（`test -e` exit1），`run-evidence/` 目录实列只有 7 个 pack。7 个重跑 stdout JSON 与 D 的 `run-evidence-verify/<arm>.json` 逐字节相同，manifestSha256 与 results.runEvidence 一致。

## 逐臂完整 verify 读数

| 臂 | exit | ok | verification.status | classification | reasons | verification.errors | manifestSha256 |
|---|---:|---|---|---|---|---|---|
| T1-F | 0 | true | verified | failure | `exit-code-nonzero:1` | [] | `da0a3332cc908a58b0019fd9d62d91c00d2e16f8ae2987b679905f4126afbcf3` |
| T1-V | 0 | true | verified | failure | `exit-code-nonzero:1` | [] | `55793ad55ca0c5b4d1fbb7e406f790bfd0b7c9f0baa1415924cb55cb560fbe13` |
| T2-F | **1** | **false** | **verified** | **unknown** | `invalid-usage:usage-missing` | [] | `b37340a42440156478771859aa2c8651c22b1a47ea06d280d08f826594b2ead7` |
| T2-V | 0 | true | verified | failure | `exit-code-nonzero:1` | [] | `f21b67398b96c19c21c011330a6f7c92e3f70bbb749b41a5035a173f032d5c67` |
| T3-V | 0 | true | verified | failure | `exit-code-nonzero:1` | [] | `9f9b5f66c562b60ddcf5c19ada4d046c39b4af219cfcecd493b9dfe1be4e247d` |
| T3-F | 0 | true | verified | failure | `exit-code-nonzero:1` | [] | `bc708e2c0cbdc6d1213eceb9ad35db8f9c9ced926a3c086e2a579b943a1500e0` |
| T4-V | 0 | true | verified | failure | `exit-code-nonzero:1` | [] | `fbd38691bd8d10d1e2448b8dc68ecab2e63fb96bf7ace89ab34e696c7932c97e` |
| T4-F | 无 pack | n/a | n/a | n/a | 未执行 | n/a | n/a |

所有 7 个已存在 pack 的 `verification.checks` 中 `evidence-integrity`、`write-scope-verified`、`raw-roles-present` 都 true；T2-F 的 `classification-determined=false` 是唯一 false 检查。T1-F/T1-V/T2-V/T3-V/T3-F/T4-V 的 `ok=true` 只表示包完整性/分类可定（分类是 failure），不表示任务成功；`verification.errors=[]` 表示没有完整性/哈希/角色错误，不等于运行自然完成。

## T2-F：verified 完整性 vs unknown 结果

- pack `manifest.json`：`completion=complete`、`exitCode=1`，七个 raw roles（request、stdout、stderr、final、budget-before、budget-after、session-trace）全部 present；`raw/capture.json`（620B，SHA `5c148a6bcede146b74ecb8584369ce435f58552be5a20e92fe839a839241edd2`）为 `usage=null`、`completion=complete`、`outputComplete=true`、`exitCode=1`；`raw/request` 21142B/SHA `0283f1db3eadc98a21428e3d6b423c1a85067208942c1694cddd4c108c9d37a1`，`raw/stdout` 与 `raw/final` 同 70B，`raw/stderr` 43B。
- 与外部事件吻合：`/private/tmp/pf-token-02-eval-01-r2/records/T2-F--32.json` 是 `decision=forwarded`、`status=502`、`usage=null`、`usageSource=none`、`usageComplete=false`、`usageErrors=["non-2xx-status:502"]`、`chargeEstimateU=null`；ledger seq278 reserve、seq279 settle `incomplete:true, charged:125000000, reason:incomplete, usage:null`。所以 `invalid-usage:usage-missing` 是上游 502/缺 usage 的分类后果，**不是文件篡改、证据哈希失败或 verify 通过**；未知 usage 没有填成 0。
- T2-F 的 `ok=false` 与 `verification.status=verified` 同真：前者要求分类可定，后者只查包完整性。故 T2-F 不能写成“verify 通过”，也不能写成“正常完成”；它的 results.status 是 `budget_truncated`、executor exitCode=1。

## T4-F 的覆盖与 stop rule

T4-F 的 results 行为 `status=not_run_global_stop`、`executor=null`、`runEvidence=null`、`errors=[GLOBAL_STOP: global_cap_exhausted: arm T4-V triggered global stop]`；没有 request/pack/grader/receipt。其直接依据是 T4-V 第49次尝试的 `global_cap_exhausted/INSUFFICIENT_REMAINING`（remaining 123,445,372<125,000,000），与 C4 账本一致，故**按预登记停止规则允许**；不能算造假或漏跑，也不能当 pass。它使原 C5 的“8 臂有 R2 原始证据/状态”出现一个未执行臂，并减少第四题 FULL 的描述覆盖；本席不为它生成/伪造 pack 或 grader。

## 三项事实对 C5 与交付/结论的影响

(a) **0/8 自然结束**：这是预登记的描述性结果，不是任务成功；7 个已执行臂全部 budget/global stop，T4-F 未开始。它不否定“按 caps 运行并诚实报告”的过程，但否定把它们写成 8 臂完成或声称无帽完成率。
(b) **T2-F verify exit1 / classification=unknown**：直接违反原 C5“每个 seal pack 至少 exit0 且 verification.status=verified”的收口要求（虽然完整性 status=verified）；6/7 exit0 不能降格写成 7/7 通过。原交付回执已在 C5 行自报“未完全满足”，本席核对一致；这是未满足的原判据缺口，不是可忽略的 0。
(c) **T4-F 未执行**：在停止规则下合法、不能伪造第 8 包或把它当 pass；它使 C5 的 8 臂覆盖不完整、结果只能作受限 R2 证据。结合 (a)(b)，不能将本轮作为原 C1–C6 全部满足的交付，更不能升级为 B4 收口、C3/C5/C6/E3/E4 验收或模型/产品总体结论。
