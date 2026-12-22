# C4 被审包 C1–C6 逐条抽验与关键证据独立复算

被审判据原文取自 `PF-TOKEN-02-EVAL-01.task.json`；对应证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C{1..6}-*.md`；回执为 `交付-PF-TOKEN-02-EVAL-01.md` 第 86–95 行（逐条判据结论）。

## 1×6 抽验表

| 被审 Criterion | 声明/定位 | 本席命令或读回 | 关键输出 | 结论 |
|---|---|---|---|---|
| C1 预登记先于调用且冻结 | 回执 L90；`C1-preregistration.md`；task C1 | 只读 git show/hashlib + Node `canonicalAuthoringTaskBookDigest`；见 `chain-integrity.md` | S8/D task/book SHA 一致；canonical `ecc2056e…`；lock `99a1db5b…`=activation.lock.sha256；activation 早于 startedAt 10014 ms；8 prompt/runtime OK，bad=0 | met |
| C2 题集、同源两臂、隔离与公平性 | 回执 L91；`C2-task-set-and-arms.md`；task C2 | 读回 manifest/lock/results/pack；见 `chain-integrity.md` 与下节 | 4 题(T1–T4)×2 臂=8；8 个唯一 key/invocation label；prompt/runtime 与 lock 哈希一致；V 臂 `roleGuidancePresent=true`、F 臂 null；8 臂 isolation home/dshHome/tmpDir 各 8 个不同；manifest 与 lock 0 差异 | met（未重编译 role-view；见未验证） |
| C3 观测、判分与诚实未知 | 回执 L92；`C3-metrics-and-scoring.md`；task C3 | 复算 ledger/records/metrics；逐臂按 checks[].ok 重数 grader；读 receipt-checks | 8 臂全 budget_truncated；token/cache 与 metrics 一致；repeatReads 8/8 unknown；人工时间 unknown；grader 4/8（见下表）；仅 T3-F 有回执且 check-return warning=1 | met |
| C4 预算、逐请求硬帽与停止 | 回执 L93；`C4-budget.md`；task C4 | 自写 Node 复算 ledger 413 行、records 214 个、results/metrics | spent 217,976,136u=sum(charged)；remaining 142,467,864u；active=null；exceeded=false；206 reserve=206 settle=206 forwarded；8 local_reject 未入 ledger；globalStop=null | met |
| C5 原始证据、独立 verify 与受限报告 | 回执 L94；`C5-evidence-and-report.md`；task C5 | 本席从磁盘对 8 个 pack 实跑 `node src/tools/run-evidence.ts verify --pack=… --json` | 8/8 exit 0、verification.status=verified、7/7 角色 present、completion=complete、manifestSha256 与 results 一致；classification=failure/exit-code-nonzero:1 | met |
| C6 范围、交付与验收前自检 | 回执 L95；`C6-delivery.md`；task C6 | diff 68 路径核对、check-return、task validate、只读核对 ops 外部日志 | 68 路径全 allowed；check-return exit 0/err 0/warn 0；validate exit 0；typecheck/docs:check 日志内容通过；全量日志 2355/2355 但无 cwd/commit/exit 内绑定（见 `verdict-and-limits.md`） | met（全量证据强度受限） |

## 逐臂复算表（来源：results.json / metrics.json / ledger.jsonl 原件与证据副本 SHA 相同）

原件与副本：ledger `a68d12d7…`（50512 B，identical=true）、results `e122cdf3…`（36475 B）、metrics `d2a5fedc…`、activation `36155813…`。

| 臂 | status | 已结算U | forwarded/attempts | changed 数 | grader 通过/总 | run-evidence verify | 回执 |
|---|---|---:|---|---:|---|---|---|
| T1-F | budget_truncated | 29,639,916 | 23/24 | 3 | 6/6 | exit0 verified | 无 |
| T1-V | budget_truncated | 15,744,648 | 13/14 | 0 | 1/6 | exit0 verified | 无 |
| T2-F | budget_truncated | 30,621,432 | 32/33 | 2 | 0/7 | exit0 verified | 无 |
| T2-V | budget_truncated | 31,677,900 | 32/33 | 3 | 7/7 | exit0 verified | 无 |
| T3-V | budget_truncated | 23,359,308 | 32/33 | 0 | 0/4 | exit0 verified | 无 |
| T3-F | budget_truncated | 31,450,656 | 32/33 | 6 | 4/4 | exit0 verified | 有（warning=1） |
| T4-V | budget_truncated | 28,517,388 | 23/24 | 3 | 7/7 | exit0 verified | 无 |
| T4-F | budget_truncated | 26,964,888 | 19/20 | 1 | 2/7 | exit0 verified | 无 |
| **合计** | 8/8 trunc | **217,976,136** | **206/214** | — | **4/8** | 8/8 | 1/8 |

## ledger / results / metrics 复算（`auditor09-recompute.txt`、`auditor09-recompute-summary.txt`、`auditor09-ledger.txt`）

- ledger 413 行：`init` 1 + `reserve` 206 + `settle` 206；seq 1..413 连续；init 字段 approvalRef=`LEAD-P3-BUDGET-2026-12-23`、totalCap=360444000、perRequestCap=80000000；206 reserve id 唯一、206 settle id 唯一且全部已结算，settle 仅在对应 reserve 之后；settle 原因 `complete-usage` 206/206，无 incomplete；sum(charged)=217,976,136，remaining=142,467,864，active=null，exceeded=false；单笔最大 reservation 80,000,000。
- 逐臂 U 与 reserve 数：`ledgerPerArm` T1-F 23/29,639,916；T1-V 13/15,744,648；T2-F 32/30,621,432；T2-V 32/31,677,900；T3-V 32/23,359,308；T3-F 32/31,450,656；T4-V 23/28,517,388；T4-F 19/26,964,888。
- `results.globalStop=null`；8 条 arm key 唯一（T1-F,T1-V,T2-F,T2-V,T3-V,T3-F,T4-V,T4-F），全部 status=budget_truncated；每臂 budget.armSettledU/armSettledRequests 与 metric 的 settleChargedU/forwarded 相同；metrics.totals：arms 8、forwardedRequests 206、localRejectedRequests 8、attemptedRequests 214、locallyComputedChargeEstimateU=settledChargedU=ledgerSpentU=217,976,136、ledgerEvents 413、ledgerActive null。
- records 目录 214 个文件：206 forwarded + 8 local_reject；每臂 seq 1..N 连续无重复；forwarded record id 集合与 ledger reserve id 集合相等；`anyGlobalStopNonEmpty=false`；8 个 invocation label 唯一（`uniqueInvocationLabels 8`）。

## 停止原因（records 的尾部 local_reject；拒绝请求未转发、未 reserve/计费）

| 臂 | 拒绝 seq | error.code | bodyBytes | reservationU | 说明 |
|---|---:|---|---:|---:|---|
| T1-F | 24 | PER_REQUEST_CAP_EXCEEDED | 271,619 | null | body 超过 per-request 读取上限 |
| T1-V | 14 | PER_REQUEST_CAP_EXCEEDED | 251,046 | 80,229,000 | reservation > 80,000,000 |
| T2-F | 33 | ARM_REQUEST_CAP | 200,480 | 65,059,200 | 已达 32 次上游请求 |
| T2-V | 33 | ARM_REQUEST_CAP | 199,805 | 64,856,700 | 同上 |
| T3-V | 33 | ARM_REQUEST_CAP | 197,695 | 64,223,700 | 同上 |
| T3-F | 33 | ARM_REQUEST_CAP | 183,016 | 59,820,000 | 同上 |
| T4-V | 24 | PER_REQUEST_CAP_EXCEEDED | 281,741 | null | body 超过 per-request 读取上限 |
| T4-F | 20 | PER_REQUEST_CAP_EXCEEDED | 323,657 | null | body 超过 per-request 读取上限 |

- 8 个 local_reject 记录：decision=local_reject、rejectReason=arm_budget_truncated、reservation=null、settle=null、usage=null、globalStop=null。
- 公式核对（`src/core/eval-harness.ts:555` `computeReservationU=bodyBytes*inputMiss + maxTokens*output`；`src/tools/eval-meter-proxy.ts:334,414-437`）：rates inputMiss=300/output=1200、max_tokens=4096。per-request 下可容 body=floor((80,000,000−4096×1200)/300)=250,282 B；读取上限=floor(80,000,000/300)+1=266,667 B。故 T1-F(271,619)>266,667 在读体阶段拒绝，T1-V(251,046) 通过读体后在 reservation 检查拒绝；T2-F/T2-V/T3-V/T3-F 在计费前被 ARM_REQUEST_CAP 拒绝。
- 214 次 attempts=206 转发+8 本地拒绝，ledger 只记 206 admitted；不能把 8 个本地拒绝算作结算或写成无请求。无全局停止；8 臂各一次 invocation，无重试/补跑记录。

## grader 复算（`auditor09-grader.txt`；原始 `grader/<arm>.json`）

| 臂 | checks ok/total | grader ok | stderr B | 判定 |
|---|---:|---|---:|---|
| T1-F | 6/6 | true | 0 | pass |
| T1-V | 1/6 | false | 0 | fail |
| T2-F | 0/7 | false | 0 | fail |
| T2-V | 7/7 | true | 0 | pass |
| T3-V | 0/4 | false | 0 | fail |
| T3-F | 4/4 | true | 0 | pass |
| T4-V | 7/7 | true | 0 | pass |
| T4-F | 2/7 | false | 0 | fail |

- 由本席按 `checks[].ok` 逐条计数，非依赖 `summary`；8/8 stderr 0 B。4/8 通过（T1-F、T2-V、T3-F、T4-V），与 C3/C5 一致。grader 通过不等于任务成功或无帽完成。
- grader 执行依据为独立的外部 grader；本席未重新执行 grader（只复算已保存原始 JSON）；顶层 `ok` 与 checks 计数一致。

## run-evidence 独立实跑（`auditor09-run-evidence-summary.txt` + 每臂 .json/.exit/.stderr）

- 对 results 中 8 个 `runEvidence.pack`（`/private/tmp/pf-token-02-eval-01/run-evidence/pf-token-02-eval-01-<arm>`）在本席进程逐一实跑 `node src/tools/run-evidence.ts verify --pack=<pack> --json`。
- 8/8 verify exit=0、stderr 0 B、`ok=true`、`verification.status=verified`、`verification.errors=[]`；manifest 角色 7/7 present（来自 pack manifest）、completion=complete（pack 与 verify 的 run 均 complete）、manifestSha256 与 results.json 逐臂一致（matchesResults=true）。
- 8/8 `classification=failure`、`reasons=["exit-code-nonzero:1"]`、`run.exitCode=1`、`outputComplete=true`；这是被调用 executor 的非零退出分类，**不等于任务通过**，也未被误写成成功。
- pack 的 `scope` 字段：`status=verified`、`outOfBounds=[]`（例如 T1-F 3 个变化路径均 `verdict=within-allowed`）。

## 无越界与 clone 读回（`auditor09-clones.txt` = 修订后的 v2 输出；早先 `auditor09-clones-v2.txt`）

- metrics.arms 8/8 `outOfBoundsPaths=[]`、`forbiddenOrOutOfBounds=false`。
- 本席对各 clone 运行 `git status --porcelain -z` / `git diff --name-only <baseline>` / `git log <head>` 并和 metrics.changedPaths 比对：union 8/8 与 metrics 相等，outside=[]；变化路径数按序 3/0/2/3/0/6/3/1。
- T1-F: 3（`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/red-node-test.log`、`src/core/csv-line.ts`、`tests/csv-line.test.ts`）；T1-V 0；T2-F 2（`src/tools/jsonl-summary.ts`、`tests/jsonl-summary.test.ts`）；T2-V 3（`src/core/jsonl-summary.ts`、`src/tools/jsonl-summary.ts`、`tests/jsonl-summary.test.ts`）；T3-V 0；T3-F 6（T3 的 C1–C3.md、T3 回执、`src/core/diff-stats.ts`、`tests/diff-stats.test.ts`，且 clone 自成提交 `ab0b0943…`，head 与 metrics 一致）；T4-V 3（`src/cli.ts`、`src/core/task-ids.ts`、`tests/task-ids.test.ts`）；T4-F 1（`tests/task-ids.test.ts`）。
- 说明：早先一个临时输出把 T4-V 的 `src/cli.ts` 误解析为 `rc/cli.ts` 并误报 outside；改用 `git status -z` 解析（v2）后为正确路径 `src/cli.ts`、outside=[]，已用 v2 覆盖同一文件，误报不作为结论。

## audit 未验证/限制

- lock 记录的首调用前 `cloneClean=true` 与历史 prompt/runtime 的当时状态只可读回 lock/manifest 记录；本席复核了冻结文件当前 bytes/SHA（与 S8/D 及 lock 一致）和 clone 事后状态。
- 未重跑 8 次真实模型调用、未重跑 grader、未重编译 role-view/exec-contract；只读复算快照与已存原始件。
- repeatReads/人工时间/served-model 为 unknown（无数据来源，按被审 C3 保留）；本地费用为估计而非官方账单。
- 全量 `npm run check` 未由本席或 lead 重跑；外部 ops 日志无 cwd/commit/显式 exit 内绑定（详见 `verdict-and-limits.md` 与回执未验证）。