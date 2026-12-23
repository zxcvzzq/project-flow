---
title: 交付记录 · PF-TOKEN-02-EVAL-01-R2-AUD 独立只读验收
doc_type: delivery_receipt
status: AUDITED
owner: auditor-r2-eval-01
last_verified: 2026-12-23
verified_against: 49b101d9159f9b33ca492337cb0db90924070f00
---

# 交付记录 · PF-TOKEN-02-EVAL-01-R2-AUD

## Review conclusion

CHANGES_REQUESTED

D=`b08bd629d3d9b3a9939b290d650830c03add0678` 的 C1–C4/C6 有独立读写复核证据，原 C5 的最低门槛未满足：T2-F 独立 verify exit1/ok=false/classification=unknown（`invalid-usage:usage-missing`），T4-F 未执行、无 pack；0/8 自然结束，B4 未收口。

## 一句话结果

独立复核 R2：7 执行、T4-F `not_run_global_stop`；6 `budget_truncated`、T4-V `global_stopped`、**0/8 自然结束**；7 个已执行臂冻结 grader 7/7 pass（41 条断言，重跑与 D 输出同字节），5 臂有回执、仅 T3-V 三查严格全绿；7 个 pack verify 6 个 exit0（但 classification 均 failure）与 T2-F exit1/unknown；ledger committed 596,554,628u/remaining 123,445,372u/active=null；D 101 个新增文件全 allowed、`diff --check` exit0；D 的 task validate/receipt-helper/check-return/typecheck/docs:check 均 exit0，本席独立 `npm run check` exit0（2410/2410、duration_ms 407766.467625、wall 408.96s）。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 基线、D/S、冻结与首调前顺序 | met | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C1-baseline-and-freeze.md`：main=49b101…，D parent=S=1aeedd…、D tree/c493…、worktree clean；32/32 frozen、lock SHA cd5a…、activation/admitted=0、init 首行、v2 重签/setup 早于首调 |
| C2 同题组/两臂/公平/新跑顺序 | met | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C2-arms-fidelity.md`：4 task/book/MANIFEST 与 grader 同 R1；8 clone 实目录/独立 common-dir；8 prompt/runtime 新哈希与 lock/prepared/results 一致；7 pack 唯一 invocation、T4-F 不伪造 |
| C3 8 臂结果、指标、grader、回执、unknown | met | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-outcomes-metrics-and-grader.md`：8 臂主表/观测表/断言/diff 路径；0/8；T2-F tokens/local unknown 不填 0；人工时间与重复读 8/8 unknown；R1/R2 分轮 |
| C4 ledger、caps 与停止 | met | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C4-budget-ledger-and-stops.md`：独立逐行 685 条=1 init+342 reserve+342 settle，seq 连续、全配对、active=null、spent 596,554,628u；T2-F fixed 125m；T4-V #49 INSUFFICIENT_REMAINING；R1 池原字节/remaining 142,467,864u |
| C5 run-evidence/覆盖 | **not met** | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-findings-and-coverage.md`：本席逐 pack 重跑 7 个，6 exit0、T2-F exit1/ok=false/status=verified/classification=unknown，verification.errors=[]；T4-F 无 pack（停止规则允许但不是 pass）；未达原 C5 每 pack exit0+verified |
| C6 写集、回执、自检 | met（有并发注记） | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-writes-checks-verdict.md`：101 A/全 100644/全 allowed/无 binary/symlink/rename、diff --check exit0；D 原回执 DONE_WITH_UNVERIFIED、check-return 等 0；独立 full check 见“验证证据”和“未验证” |

## 变更文件

- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C1-baseline-and-freeze.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C2-arms-fidelity.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T1-F.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T1-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T1-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T1-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T1-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T1-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T2-F.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T2-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T2-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T2-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T2-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T2-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T3-F.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T3-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T3-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T3-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T3-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T3-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T4-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T4-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-grader-rerun/T4-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-outcomes-metrics-and-grader.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C4-budget-ledger-and-stops.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-findings-and-coverage.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T1-F.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T1-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T1-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T1-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T1-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T1-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T2-F.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T2-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T2-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T2-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T2-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T2-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T3-F.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T3-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T3-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T3-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T3-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T3-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T4-V.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T4-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-rerun/T4-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-audit-check-return-red.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-audit-check-return-red.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-audit-check-return-red.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/check-return.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/cwd.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/docs-check.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/docs-check.log`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/receipt-helper.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/receipt-helper.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/task-validate.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/task-validate.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/task-validate.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/typecheck.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-d-worktree-checks/typecheck.log`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.concurrent-process.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.endedAt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.log`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.post.ps.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.pre.matching.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.pre.ps.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.pre.sampledAt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-full-check.startedAt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-worktree-state.txt`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-writes-checks-verdict.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-audit-check-return-green.exitcode`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-audit-check-return-green.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-audit-check-return-green.stderr`
- `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md`

审计席只新增上述 AUD 证据与回执；未改 D/main 源码/测试/配置、R1/R2 原证据/ledger/frozen/lock/原任务/回执，未 commit/push/gate/merge。

## 验证证据

- **先红→后绿（本 AUD 同一命令）**：写占位回执后 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md --base=49b101d9159f9b33ca492337cb0db90924070f00 --json` → **exit 1**、ok=false、errors=80/warnings=0（`C6-audit-check-return-red.json/.exitcode`）；写入本完整回执后同一命令 → **exit 0**、ok=true、errors=0、warnings=1（唯一为本回执路径自指 CR-12 声明，actual diff 排除 receipt；`C6-audit-check-return-green.*`），无遗漏证据路径。
- **D 原交付独立重跑（cwd=D worktree）**：task validate exit0（errors[]/warnings[]）；receipt-helper exit0（findings[]）；check-return base=S exit0（errors0/warnings0/findings[]）；typecheck exit0；docs:check exit0；均见 `C6-d-worktree-checks/`。
- **独立 `npm run check`**：D worktree 一次，exit0；tests 2410、pass 2410、fail/cancelled/skipped/todo 0、duration_ms 407766.467625、`/usr/bin/time -p` real 408.96s（`C6-full-check.log/.exitcode`）。pre 进程采样无 npm run test/check/vitest/node --test；post 采样发现**无关 KIE 仓库** `/Applications/My_everything/dsh/KIE/.worktrees/a8-quote-isolation-01` 的 `npm run test` 并发（`C6-full-check.concurrent-process.txt`），不是第二个 PF full check；整机绝对空闲未证。
- **pack verify ×7**：T1-F/T1-V/T2-V/T3-V/T3-F/T4-V exit0，T2-F exit1；本席 stdout 7 份均与 D `run-evidence-verify/` 同字节（`C5-verify-rerun/`）；T4-F pack 不存在。
- **grader ×7**：冻结 `grade-eval-tasks.mjs <T#> --repo=<clone>` 重跑均 exit0，7 份 JSON 与 D 原 grader 文件逐字节相同（T1 6/6×2、T2 7/7×2、T3 4/4×2、T4-V 7/7），T4-F 未判分（`C3-grader-rerun/`）。
- **D 写集 diff**：`git -c core.quotePath=false diff --name-status --no-renames S D` → 101 行全 A、allowed 外 0；`diff --raw` 全 100644、summary 全 create、numstat 无 binary；`git diff --check S D` exit0 无输出；D 唯一父 S。

## Findings

- **F1（P1，原 C5 未满足）** — 位置：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/run-evidence-verify/T2-F.json`、本 AUD `C5-verify-rerun/T2-F.{json,exitcode}`、`results.json` T2-F runEvidence。事实：独立重跑 exit1/ok=false、verification.status=verified、classification=unknown、reason=`invalid-usage:usage-missing`、verification.errors=[]；raw record `T2-F--32` HTTP 502/usage=null，按固定 125m incomplete 结算。影响：不满足原 C5“每个 seal pack 至少 exit0 且 verification.status=verified”，不能称 7/7 verify 通过；不是篡改或正常完成。建议：不重试/不改原件，交 lead 明确按例外或维持不通过。
- **F2（P2，覆盖限制）** — 位置：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/results.json` T4-F arm。事实：`not_run_global_stop`、runEvidence/executor=null；无 pack/grader/receipt；前因是 T4-V #49 `INSUFFICIENT_REMAINING`（remaining 123,445,372u<125m）。影响：停止规则允许但无第 4 题 FULL 结果，C5 八臂覆盖不完整；不得伪造第 8 包或算 pass。建议：保留原样，仅作受限 R2 证据。
- **F3（P2，环境注记）** — 位置：`C6-full-check.PS` 采样与 `C6-full-check.concurrent-process.txt`。事实：D 自跑 full check 与 E3 auditor 重叠（D 披露）；本席独立 full check 期间另有无关 KIE 仓库 `npm run test` 并发，项目内无第二个 PF check。影响：不改变 exit0/2410 的复核值与内容正确性，但整机独占/计时未严格成立。建议：如 lead 采用严格主机独占口径，需另排无其它测试负载窗口复核。

## 派单预算

角色 auditor；package estimate 120 effective + 60 extension minutes、confidence medium；calls/tokens unknown；无新增任务/不改预算。本席只读复核 101 文件与 7 pack/ledger，未调用真实模型、网络或付费外部服务。

## 未验证

- T2-F 的 input/output/cache tokens 与本地估计 unknown（502/缺 usage），不能填 0；其余已执行臂也只有 upstream usage，served-model 无独立证明；8/8 重复读、总 read/distinct、人工时间 unknown（无独立计时/read trace）。
- T4-F 未运行，无其请求、状态、grader、receipt；0/8 自然结束不能推出无 cap 的完成率；official bill/供应商账外扣费未读取，本地 u 估计不是官方账单。
- lead 给 ops 的“明确执行起点”原始消息不在仓库中，只能依 activation 记载和时间线；首调前 ledger 不存在的历史由 activation/preflight+唯一 init 交叉支持。
- 本席 full check 的项目内独占有采样证据，整机不是严格空闲（无关 KIE 测试并发）；未再次启动 full check（按 lead 通知 E4 使用窗口），故绝对主机独占/无其它负载计时仍属未验证环境条件。
- 原 R2 自跑 full check 的独占性无法补证（已披露与 E3 重叠）；本席仅用自己的独立 exit0 复核替代其计时/独占声明。

## 自决记录

- 决策：按任务允许的只读重跑范围，只重放已存在 pack verify 与离线 grader，不运行 eval-matrix/模型/网络、不补 T4-F；理由：不得重跑 R2 或伪造证据。
- 决策：C5 记 not met 并给 CHANGES_REQUESTED；理由：T2-F 的 exit1 是原 C5 明示最低门槛的直接缺口，不能降格成受限通过；T4-F 缺臂是停止规则允许的覆盖限制，另行披露。
- 决策：unknown 不填 0；不接受“7/7 grader pass”或“6/7 verify exit0”代替自然结束/完整验收；理由：状态、完整性、分类、grader 与回执是不同维度。
- 决策：D 自跑 full check 不照抄绿色，独立跑一次并保留异仓并发注记；理由：OP-008 与环境事实，不把无关负载隐去。

## 需要人工复核

- lead：T2-F verify exit1/unknown 导致 C5 未满足，是否明确作为例外接受受限 R2 记录，或维持不通过；本轮不返修、不补跑、不自动开 R3。
- lead：确认 T2-F HTTP502 固定 125m、T4-V #49 拒付与 T4-F not_run 的停止处理均符合预登记；不要把 0/8 写成完成率或显著结论。
- lead：确认是否需在 E4 窗口之后、严格无其它测试负载时另行复核 full check 的独占性；本席已按通知不再次运行。
- lead：B4/C3/C5/C6/E3/E4 收口均不由本审计代判，B4 保持未收口。

## 经验系统交付检查

采纳 OP-008（full check 前/后进程采样，披露异仓并发而非照抄）；采纳 OP-010（稳定 code/INSUFFICIENT_REMAINING/ARM_SETTLED_CAP 与逐请求账本分核）；采纳 OP-012（begin/seal、incomplete/缺 usage 最坏结算与不重试）。任务包其他未选经验按任务书拒绝；无新增，不写 GEN/台账/kit。

## 本次发现

无新增。

## 需要决定

- needs: lead
- blocking: true
- question: 对 T2-F verify exit1/ok=false/classification=unknown 导致的原 C5 缺口，是否将本轮仅作为受限 R2 证据作明确例外处理，还是维持不通过且不返修/不补跑？
- options: A 明确记录 C5 例外并仅采纳受限证据；B 维持 CHANGES_REQUESTED，不批准 C1–C6 全满足的验收（两者均不得改写原件或自动重跑）。
- recommendation: B（按原判据，C5 的 exit0 最低门槛未满足；若 lead 例外接受必须另行显式承担，不改审计结论）。
- consequence: 本审计仅交建议；lead 不采纳则 R2 保持未完全验收，B4 不收口；采纳为受限证据也不构成 B4/C3/C5/C6 验收，不触发 R3。

## 独立性记录

- 本席 auditor-r2-eval-01 由 lead 委派；未参与 R2 设计、setup、ops 运行、交付回执/证据编写或提交，无已知利益冲突。所有 hash、ledger、diff、grader、verify、检查与范围结论均由本席读回/实跑；原回执与 ops 汇总只作被审数据，未当结论。
- 写边界：仅写 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md` 与 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/**`；D worktree与 main 源码/测试/旧证据/冻结/任务包只读。审阅初态 main HEAD=49b101…/D HEAD=b08bd… 均 clean；终态 main HEAD 未变、仅 AUD 物未提交；D HEAD=D、status clean；`C6-worktree-state.txt` 记录采样。未 commit/push/gate/merge。
- `/private/tmp/pf-r2-audit-20261223-auditor1/` 仅作本席临时汇总/日志目录，未写 R2/R1 root；清理见收尾。只证本席读回/实跑，不证组织意义第三方独立性或历史对话原文。
