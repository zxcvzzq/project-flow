---
title: 交付记录 · PF-TOKEN-02-EVAL-01-R2 B4 R2 四题×两臂重跑
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: ops-r2-run
last_verified: 2026-12-23
verified_against: 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6
---

# 交付记录 · PF-TOKEN-02-EVAL-01-R2

## 一句话结果

在 lead 授予执行起点后按 R2 冻结 caps（totalCap 720,000,000u、perRequestCap 125,000,000u、armSettledCapU 70,000,000u、armRequestCap 64）与冻结 runOrder 执行：7/8 臂真正执行，T4-F 因全局帽未开始（`not_run_global_stop`）；6 臂 `budget_truncated`（T1-F、T1-V、T2-F、T2-V、T3-V、T3-F），T4-V 为 `global_stopped`（`global_cap_exhausted`）；**0 臂在未触 cap 下自然结束**。冻结隐藏 grader 对 7/7 已执行臂全部通过，7/7 无 allowed/forbidden 越界；5 臂有回执，仅 T3-V 三查严格全绿；run-evidence 独立 verify 6/7 已执行 pack 为 exit 0 且 `verification.status=verified`，**T2-F 为 exit 1/ok=false（classification=unknown，invalid-usage:usage-missing）**，T4-F 无 pack。R2 ledger committed **596,554,628u**、remaining **123,445,372u**、active=null。本回执只交付受限证据与报告，不自行判定 B4 通过或收口。

## 变更文件

- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C1-preregistration.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C2-task-set-and-arms.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C3-metrics-and-scoring.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C4-budget.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C5-evidence-and-report.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C6-delivery.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-green.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-green.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-green.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-red.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-red.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-red.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check.duration_seconds.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check.log`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/docs-check.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/docs-check.log`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/git-diff-check.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/git-diff-check.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/git-diff-check.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/git-diff-name-status.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/git-diff-name-status.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/git-diff-name-status.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/git-status-before-commit.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/receipt-helper-final.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/receipt-helper-final.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/receipt-helper-final.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/task-validate.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/task-validate.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/task-validate.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/typecheck.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/typecheck.log`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T1-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T1-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T1-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T1-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T2-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T2-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T2-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T2-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T3-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T3-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T3-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T3-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T4-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/grader/T4-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/ledger.jsonl`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/metrics.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/preflight.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-F.receipt-helper.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T1-V.receipt-helper.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T2-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T2-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T2-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T2-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T2-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T2-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-F.receipt-helper.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T3-V.receipt-helper.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T4-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T4-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T4-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T4-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T4-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T4-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/receipt-checks/T4-V.receipt-helper.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/relay-healthz-preflight.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/results.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T1-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T1-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T1-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T1-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T2-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T2-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T2-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T2-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T3-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T3-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T3-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T3-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T4-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T4-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run/ended.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run/eval-matrix-run.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run/eval-matrix-run.stderr.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run/eval-matrix-run.stdout.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run/started.txt`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 满足：预登记、lead 签收、R2 setup lock/frozen 在首调前冻结；preflight 83/83 allOk=true；ops 首调前只写 activation.json（引用 lock SHA-256 `cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`，ledger.existsAtActivation=false、admittedBeforeFirstRequest=0）；新 ledger 首事件为 eval-matrix 自动 init，未手动 init；R1 只读。 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C1-preregistration.md` |
| C2 | 满足：同一四题（task/book/MANIFEST 原字节未改；grader SHA-256 `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`；baseline `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`）与同一两臂，4×2=8；R2 新 prompts/runtime/8 独立 clean clone/新 EVAL_ROOT，固定 runOrder；T4-F 按停止规则未运行，不缩题/cherry-pick。 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C2-task-set-and-arms.md` |
| C3 | 满足（含 unknown 与失败）：重定义描述性问题；全 8 臂逐题×臂表（状态/grader/回执三查/prompt bytes 与 SHA/输入输出 token+cache/重复读 unknown/请求数/本地估计/机器 duration/人工 time unknown/缺失）；0/8 自然结束；已执行 7/7 grader pass；R1/R2 分轮不合并。 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C3-metrics-and-scoring.md`、`metrics.json` |
| C4 | 满足：R2 新池 approvalRef `LEAD-P3-BUDGET-R2-2026-12-23`、caps 与 config.proxy/lock 一致；首调前 ledger 不存在；每次 reserve/settle 串行、active 最终 null；spent 596,554,628u、remaining 123,445,372u；T4-V 第 49 次尝试 INSUFFICIENT_REMAINING→global_cap_exhausted，T4-F not_run_global_stop；T2-F 一次 HTTP 502/缺 usage 固定 125,000,000u 结算；无重试/补跑/改 cap。 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C4-budget.md`、`ledger.jsonl` |
| C5 | **未完全满足（失败原样保留）**：7 个已执行 pack 原始角色 7/7 present、completion=complete；独立 verify 6/7 为 exit 0/status=verified；**T2-F 独立 verify exit 1/ok=false**（verification.status=verified 但 classification-determined=false、classification=unknown、reasons=`invalid-usage:usage-missing`）；T4-F 未运行无 pack；未重试、未改原始件。 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C5-evidence-and-report.md`、`run-evidence-verify/` |
| C6 | 满足（含披露）：相对 PF_SETUP_OID 仅 allowed 路径；task validate exit 0；typecheck exit 0；docs:check exit 0；npm run check exit 0（tests 2410/pass 2410/fail 0，duration_ms 491726.23475；但 lead 通报 E3 auditor full check 同期重叠，lead 指示不重跑、由 auditor 独占补跑——独占性未由本 ops 证明）；final receipt check-return exit 0/errors 0/warnings 0，receipt-helper exit 0/0 findings；本地提交，不 push/gate/merge。 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C6-delivery.md`、`checks/` |

## 验证证据

### 先红后绿（同一 check-return：先失败后通过）

- 先红（仅占位回执）：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md --repo . --base=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 --json` → **exit 1**，`ok:false`，`summary.errors=87`，`summary.warnings=0`（缺 criteria/十节等）。原始输出：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-red.json`（exit 码同目录 `check-return-red.exitcode`）。
- 后绿（写入完整回执后）：同一命令 → **exit 0**，`ok:true`，`summary.errors=0`，`summary.warnings=0`，findings `[]`。原始输出：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/checks/check-return-green.json`。
- 回执自检（最终回执）：`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md --json` → **exit 0**，`ok:true`，`findings:[]`（`checks/receipt-helper-final.json`）。

### 命令与退出码

| 命令 | exit | 关键输出 |
|---|---:|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --json` | 0 | `ok:true`、`errors:[]`、`warnings:[]` |
| `npm run typecheck` | 0 | `tsc --noEmit` 无错误 |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| `npm run check` | 0 | `tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 491726.23475`（wall 495s；与 E3 auditor check 同期重叠已告知 lead，未重跑） |
| 独立 `run-evidence.ts verify --pack=<pack> --json` ×7 | 6×0，1×1 | 6 个 `verification.status=verified`、ok=true；T2-F exit 1/ok=false、classification=unknown、`invalid-usage:usage-missing`；T4-F 无 pack |
| 冻结隐藏 grader `grade-eval-tasks.mjs <T#> --repo=<clone>` ×7 | 7×0 | 7/7 已执行臂 pass：T1 6/6、T2 7/7、T3 4/4、T4 7/7；T4-F 未运行 |
| `node src/cli.ts check-return … --base=1aeedd0… --json`（最终） | 0 | `ok:true`、errors 0、warnings 0 |
| `git diff --check`（提交前，staged） | 0 | 无空白错误 |
| `git diff --name-status --no-renames 1aeedd0…`（提交后） | 0 | 仅 allowed 普通文件（见 C6） |

- 范围：相对 PF_SETUP_OID `1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6` 的改动只在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`；未改 setup/frozen/lock/预登记/题包/R1/源码/测试/配置，无重命名/二进制/symlink/依赖变更。
- 真实调用实际 committed（本地保守估计，非官方账单）：**596,554,628u**；remaining **123,445,372u**；转发 342 / 尝试 348（6 本地拒绝未计费）；input 730,302 / output 121,189 / cache_read 12,982,656 / cache_creation 0（6 个 token-known 臂；T2-F unknown 不填 0）；T4-F 未执行。

## 未验证

- **C5 未完全满足**：T2-F run-evidence 独立 verify exit 1/ok=false（已记录，未重试、未改原件）；T4-F 未运行、无 pack/grader/receipt；故不能声称 8/8 verified 或 8/8 执行。
- 7 个已执行臂全部在触帽/全局停下结束（0 臂自然结束），不能推断无帽时能否完成；T4-F 因 global_cap_exhausted 未开始；未重试、未补跑、未充值、未自动 R3。
- T2-F tokens/cache 与本地估计 unknown（unknownRequests=1，HTTP 502）；其 125,000,000u 为固定最坏结算，不是 reservation 或实际 usage；无官方账单/实际扣费证明。
- 重复读 / 总 read / distinct paths 8 臂 unknown（session-trace 无 read 事件）；人工时间 unknown（无独立计时）；served-model unknown。
- 回执：T2-F、T2-V、T4-F 无回执；T1-F 仅 warning 1（CR-12）未达严格绿；T1-V（18 findings/errors 18）、T3-F（1 finding/errors 3）、T4-V（6 findings/errors 8）check-return 非零；仅 T3-V 三查严格全绿。
- **全量 check 独占性**：本 ops 的 `npm run check` exit 0/tests 2410 pass 2410，但 lead 通报 E3 auditor 同时间也在跑 full check（调度失误、两链重叠）；lead 指示不重跑，由 auditor 独占补跑，因此本 ops 不能证明独占条件下的全量 check 结果。未动 auditor 文件。
- B4 收口/正式 gate/独立审计/lead 采纳未做，本 ops 不自行判定 B4 通过；未 push/gate/merge。
- 官方账单、served-model、R1 数据重评估均不在本轮验证范围；R1 仅按分轮只读引用。

## 自决记录

- 决策：出现全局停后按预登记/lead 指令停止后续臂，T4-F 记 `not_run_global_stop`，不重试、不补跑、不改 cap / 原因：冻结停止语义 / 影响：7 执行 1 未执行，无第二轮。
- 决策：T2-F 的 HTTP 502/缺 usage 按固定 perRequestCap=125,000,000u 结算并保留 tokens unknown，后续臂继续 / 原因：C4 规则中 non-2xx 固定最坏结算不是全局停（非认证/额度错误）/ 影响：T2-F settled 154,141,292u、全局停提前在 T4-V 触发。
- 决策：独立 verify 返回的 T2-F exit1/ok=false 原样保留，不重试、不修改 pack，也不宣称 7/7 verified / 原因：C5 “失败原样并停”/ 影响：C5 结论未完全满足，交 lead/独立审阅。
- 决策：T2-F、T4-F 的缺失读数（tokens、本地估计、重复读、人工时间等）记 unknown/n/a，不填 0 / 原因：无真实来源 / 影响：C3/C5 缺失清单如实保留。
- 决策：按冻结 runOrder 结束后复制 R2 results.json/ledger.jsonl 为证据副本（不改原件），派生 metrics.json 并记录 hashes / 原因：可审阅、原始件只读 / 影响：原件仍在 /private/tmp/pf-token-02-eval-01-r2。
- 决策：收到 lead 关于 E3 auditor full check 重叠的通知后不重跑 full check，记录重叠事实并由 lead 安排 auditor 独占补跑 / 原因：lead 调度指令与 OP-008 / 影响：C6 披露独占性未证明。

## 需要人工复核

- C5 部分未满足：T2-F run-evidence 独立 verify exit 1（`invalid-usage:usage-missing`）对交付有效性与 B4 判定的影响；是否维持“不重试、不自动 R3”的处置。
- 确认 T2-F 第 32 次 HTTP 502 按 125,000,000u 固定结算、settled 154,141,292u 及因此导致全局停提前到 T4-V 的停止语义是否正确。
- 确认 T4-F not_run_global_stop 与 0/8 自然结束的表述；不把 7/7 已执行 grader pass 当自然完成率或 B4 通过。
- 核对 5 个回执的三查差异（仅 T3-V 严格全绿）与 6/7 verify。
- 核对 lead 安排 E3 auditor 独占补跑 full check 的结果；本 ops 未重跑，独占性未由本 ops 证明。
- B4 收口、是否进入后续决定、是否需新预登记：均留独立审阅与 lead 裁定。

## 需要决定

- needs: lead
- blocking: false
- question: R2 在 720m 新池实测 7 执行/1 not_run、0/8 自然结束、T2-F 独立 verify exit1（invalid-usage）与 T2-F 502 固定 125m 结算；是否按预登记作为受限描述性证据交独立审阅，且不重试、不补跑、不自动 R3？
- options: 采纳为受限描述性证据并进入独立审阅/后续 lead 裁定；或仅记为受限失败证据并另立预登记（不补跑本轮）
- recommendation: 保持本轮预登记数据与失败原样，交独立审阅/lead 裁定；不重试、不补跑、不改 caps、不外推
- consequence: 采纳则提供受限描述性证据；不采纳则保留为失败/受限记录，不再改写或重跑

## 经验系统交付检查

- 任务书列明的三源检索记录：operator.state=ok（12 条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不写成“无匹配”）；命中 OP-008/OP-009/OP-010，其余 rejected（原因见任务书 Experience）。
- 采纳：OP-008（全量 check 必须独占串行；本次外部重叠已披露且未重跑）、OP-009（seal 后独立 verify，原样保留 manifest/pack）、OP-010（预算/运行期拒绝保留稳定 code 并停止，不误报成功）。
- 未采纳：OP-002/OP-003/OP-005/OP-006/OP-007/L-001/L-002/OP-011/OP-012（与本次只读评估/ops 交付范围无关，详见任务书）。
- 新增：无新增（未写 GEN 文件，未改经验账本/kit）。

## 本次发现

无新增
