---
title: 交付记录 · PF-TOKEN-02-EVAL-01 B4 真实工具多题对照
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: ops-d2
last_verified: 2026-12-23
verified_against: 2c717a0d0781cfa841da0c39ed29c2086a1dedd1
---

# 交付记录 · PF-TOKEN-02-EVAL-01

## 一句话结果

按预登记执行了 4 题×2 臂共 8 次真实调用：全部因单臂预算帽 `budget_truncated` 提前停止（无全局停止）；冻结隐藏 grader 4/8 通过（T1-F、T2-V、T3-F、T4-V），8/8 无 allowed/forbidden 越界；仅 T3-F 产出回执（receipt-helper 0 findings；check-return exit 0 / errors 0 / warnings 1）；8/8 run-evidence pack 独立 `verified`；实际 committed 本地估计 217,976,136u（总帽 360,444,000u）。本交付只供独立审阅与 lead 裁定，不自行判定 B4 通过。

## 变更文件

- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C1-preregistration.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C2-task-set-and-arms.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C3-metrics-and-scoring.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C4-budget.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C5-evidence-and-report.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C6-delivery.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/activation.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T1-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T1-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T1-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T1-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T2-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T2-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T2-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T2-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T3-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T3-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T3-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T3-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T4-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T4-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T4-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/T4-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/ledger.jsonl`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/metrics.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T1-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T1-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T1-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T1-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T1-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T1-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T2-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T2-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T2-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T2-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T2-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T2-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-F.receipt-helper.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T4-F.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T4-F.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T4-F.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T4-V.check-return.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T4-V.check-return.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T4-V.receipt-helper.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/results.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T1-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T1-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T1-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T1-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T2-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T2-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T2-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T2-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T3-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T3-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T3-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T3-V.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T4-F.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T4-F.stderr`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T4-V.json`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/T4-V.stderr`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C1-preregistration.md`；activation 引用 setup lock SHA-256 `99a1db5b…`，首请求前 ledger admitted=0；完成后复核 lock 未变 |
| C2 | 满足 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C2-task-set-and-arms.md`；4 新题×2 臂、8 个冻结 clean clone、8 份预生成 prompt（字节/SHA-256），实际 stdin 解码 8/8 与冻结 prompt 字节一致；V 含 roleGuidance |
| C3 | 满足（缺失项如实 unknown） | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C3-metrics-and-scoring.md`、`metrics.json`、`grader/*.json`、`receipt-checks/*.json`；逐臂 token/cache/请求/估计/时间/正确性/回执三查分别报告 |
| C4 | 满足 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C4-budget.md`、`ledger.jsonl`；totalCap 360,444,000u、spent 217,976,136u、remaining 142,467,864u、active null；8 臂均按单臂帽停，无全局停止 |
| C5 | 满足 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C5-evidence-and-report.md`、`run-evidence-verify/*.json`；8 pack 7/7 角色 present、completion complete、独立 verify exit0/verified、manifestSha256 引用 |
| C6 | 满足 | `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C6-delivery.md`；task validate/typecheck/docs:check/check 全 exit0；receipt-helper 0 findings；check-return exit0 errors0 warnings0；仅允许路径变更；本地提交未 push/gate/merge |

## 验证证据

### 先红后绿（同一 check-return：先失败后通过）

- 先红（仅写占位回执时）: `node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md --repo . --base=2c717a0d0781cfa841da0c39ed29c2086a1dedd1 --json` → **exit 1**，`ok:false`，summary.errors=83，summary.warnings=0（front matter 缺六字段 + 十节缺失等）。
- 后绿（写入完整回执后）: 同一命令 → **exit 0**，`ok:true`，summary.errors=0，summary.warnings=0，findings `[]`。
- 另：回执尚未创建时同一命令 exit 2（`receipt not found`）；作为缺失回执的否定路径记录。

### 命令与退出码

| 命令 | exit | 关键输出 |
|---|---:|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --json` | 0 | `ok:true`、`errors:[]`、`warnings:[]` |
| `npm run typecheck` | 0 | `tsc --noEmit` 无错误 |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| `npm run check` | 0 | `tests 2355 / pass 2355 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 289982.693542` |
| `node src/tools/receipt-helper.ts check --task=…EVAL-01.task.json --receipt=…交付-PF-TOKEN-02-EVAL-01.md --json` | 0 | `ok:true`、`findings:[]` |
| `node src/tools/run-evidence.ts verify --pack=<pack> --json` ×8 | 0（全部） | `verification.status=verified`；manifestSha256 与 results.json 逐臂一致 |
| 冻结隐藏 grader `grade-eval-tasks.mjs <T#> --repo=<clone>` ×8 | T1-F 0, T1-V 1, T2-F 1, T2-V 0, T3-V 1, T3-F 0, T4-V 0, T4-F 1 | 4/8 pass；原始输出 `grader/<arm>.json` |

- 范围：`git diff --name-only 2c717a0d0781cfa841da0c39ed29c2086a1dedd1 -- .` 仅包含 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md`。
- 真实调用实际 committed（本地保守估计，非账单）：**217,976,136u**；转发 206 请求（总尝试 214，8 本地拒绝未计费）；input 363,798 / output 55,112 / cache_read 7,117,056 / cache_creation 0 tokens。

## 未验证

- 7/8 臂（T1-F、T1-V、T2-F、T2-V、T3-V、T4-V、T4-F）缺回执：无有效回执、无 check-return 通过、无 commit。
- T3-F 回执存在且 receipt-helper exit 0 / 0 findings，但 check-return 有 1 个 CR-12 warning（exit 0 / errors 0），未达到预登记的严格 warnings=0 口径。
- 8/8 臂被单臂预算上限截断（4 臂达 32 请求上限；4 臂下一请求超 per-request cap），不能说明任务在无帽条件下能否完成；未补跑，结果不得外推。
- 重复读/总 read/distinct paths：全部 `unknown`（session-trace 无 read 事件）；人工时间：`unknown`（无独立计时）；served-model：`unknown`（无上游 served-model 证明）。
- 费用为本地保守上界估计，不是官方账单，无官方 usage 账单对账；T1-F、T1-V、T2-F、T2-V、T3-V、T4-V、T4-F 的 grader 失败细节见 C3/C5 与原始 grader JSON。
- 独立审计、lead 采纳、正式 gate 尚未进行；本 ops 交付不自行判定 B4 通过，也不把本轮记成 C6/C3/E1/E3/E4 完成证据。

## 自决记录

- 决策：8 臂 `budget_truncated` 原样保留并按预登记不重试、不补跑、不换模型 / 原因：单臂触帽停止语义，无全局停止，后续臂继续 / 影响：每臂仅一次 invocation，无补样。
- 决策：diff 正确性用冻结隐藏 grader + 相对基线的 allowed/forbidden 自查分别判定，回执与 check-return 另列 / 原因：三者互不替代 / 影响：4/8 grader pass，8/8 无越界，1/8 有回执。
- 决策：T3-F check-return exit 0 但 warnings=1，按严格口径不记为 warnings=0 的完整有效 / 原因：预登记要求 errors=0 且 warnings=0 / 影响：仅 T3-F 回执有效性受限为部分满足。
- 决策：重复读、人工时间、served-model 记 `unknown`，不用 0 或提示长度推断 / 原因：无实际来源 / 影响：C3 缺失清单如实保留。
- 决策：复制 results.json/ledger.jsonl 及 grader/verify/check 原始输出到 evidence，并生成派生 `metrics.json` 引用 results/ledger/config/lock SHA-256 / 原因：便于独立审阅与复核 / 影响：原始 pack 仍在 `/private/tmp/pf-token-02-eval-01/run-evidence/**` 未改写。
- 决策：独占后台重跑完整 `npm run check`（首次因工具 120s 超时中断的未完成输出不作为结果）/ 原因：避免把中断的 pending 测试当真实失败，并遵守 OP-008 独占运行 / 影响：最终只记录 exit 0 的 2355/2355 结果。

## 需要人工复核

- 确认 8 臂全部 `budget_truncated` 是否按预登记作为本轮有效测量结果（不补跑、不改样本）。
- 复核 T3-F 回执的 CR-12 warning 对「回执有效」结论的影响；其余 7 臂缺回执。
- 复核 grader 原始输出（`grader/*.json`）与 allowed/forbidden 自查；确认 4/8 通过的判定。
- 复核 `repeatReads=unknown`、人工时间 `unknown`、served-model `unknown` 的记录是否满足 C3/C5。
- 复核实际 committed 217,976,136u（本地估计）与剩余 142,467,864u；确认无全局停止。

## 需要决定

- needs: lead
- blocking: false
- question: 本轮 D2 真实调用结果（8/8 budget_truncated、grader 4/8 通过、仅 T3-F 有回执且 check-return warnings=1）是否按预登记作为 B4 的描述性证据进入独立审阅与后续收口？
- options: 采纳并进入独立审阅/后续裁定；或仅作为受限失败记录另开新预登记，不补跑本轮
- recommendation: 保持本轮预登记数据不变，交独立审阅与 lead 裁定；不补跑、不重试、不外推
- consequence: 采纳则提供受限描述性证据；不采纳则本轮只作失败/受限记录，不得改写或重跑

## 经验系统交付检查

- 三源检索记录：operator.state=ok（10 条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。
- 采纳：OP-008（全量 check 独占串行运行，避免并发）；OP-009（seal 后独立 verify，不改写原始件）；OP-010（预算/运行期拒绝保留稳定 code 并停止后续候选，不误报成功）。
- 未采纳：OP-002/OP-003/OP-005/OP-006/OP-007/L-001/L-002（与本次只读评估/ops 交付范围无关，理由见任务书 Experience Rejected）。
- 新增：无新增（本轮未提炼新的六字段经验，未写 GEN 文件）。

## 本次发现

无新增