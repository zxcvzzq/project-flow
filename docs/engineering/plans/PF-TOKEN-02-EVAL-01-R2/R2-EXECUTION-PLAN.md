# PF-TOKEN-02-EVAL-01-R2 执行/冻结计划（供 lead 审签，尚未执行）

日期：2026-12-23。作者：Astra。适用预登记：`预登记-PF-TOKEN-02-EVAL-01-R2.md`。本计划不授权任何调用；不表示 R2 已签、setup 或 activation 已发生。

## 0. 一页清单：在什么条件下才能调用

必须依次完成，缺一项不调用：

1. lead 把负责人最新口径（B4→C6→C3→C5；先只动 720,000,000u 做 B4；C6/C3/C5 先方案等待再批）落成 tracked 记录或 append 到现有记录。**当前 main 的旧 `LEAD-RECORD` 仍写“R2 待用/未启用”，该冲突需在签 R2 前用新决定/注记解决。** lead 审签 R2 预登记、task/book；本次只交 .scratch 草案。
2. lead 复制并提交本预登记、R2 task/book（以及本执行计划说明）到 docs：预登记在 `docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/预登记-PF-TOKEN-02-EVAL-01-R2.md`，任务在 `docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json` 与 `任务书-PF-TOKEN-02-EVAL-01-R2.md`。setup 先产出并由 lead 审签的冻结对象在 `docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/`。
3. lead（或 setup operator）在任何真实上游调用前创建 `/private/tmp/pf-token-02-eval-01-r2/`：8 个独立 clean clone、新 0 长度新 ledger 路径、records/captures/run-evidence/isolation/results；clone HEAD=`EVAL_SOURCE_BASE=b2a25d567ec485b719eb5f4426d7b8f4795c12d2`（不是 author main、不是 H），8 个 clone 不共享 common-dir/worktree/session/HOME。
4. setup 生成 R2 frozen 输入：`frozen/config.json`、`prepared-manifest.json`、`models-eval.json`（与 R1 同字节；无 fallback）、8 份 prompts/runtime、4 份 ROLE_VIEW 的 contracts/views、executor 等与已验收 harness 所需文件；新 EVAL_ROOT、新 paths、新 `runLabel` `pf-token-02-eval-01-r2`、新 dispatchId、新 approvalRef 与全部 caps；逐文件 bytes+SHA-256。**不得修改已验收 harness 代码、四题/grader/模型、公式。**
5. setup 写并签 `docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/PF-TOKEN-02-EVAL-01-R2.lock.json`，须含下方 §2 全部字段；这是 ops 不可写的 setup 路径，不是 evidence。lock 原字节 SHA-256 由 lead/审签记录引用。
6. ops 在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json` 写 activation：引用该 lock 实际 SHA-256，记录首请求前 R2 新 ledger 不存在/admitted=0；仅此文件是 ops 的首调前写入。
7. lead 在 setup 后明确给出“执行起点”（commit/OID、lock SHA、允许启动），并确认所有核对通过。ops 之前不发起任何真实模型请求。

## 1. 与 R2 评估设计相关的冻结决策

- 题量：保留 4题×2臂=8 arm；R1 的四题 task/book/MANIFEST 与隐藏 grader 必须原字节相同；不得缩题、换题或只跑失败臂。
- 评估问题：未触 cap 走到 harness 自然结束的 arm 范围 + 逐臂 grader/回执/成本结果；不宣称显著性、不对外推。R1 只是受限 pilot，不混入 R2 n；不把 R1 的 4/8 作为基线成功率。
- caps（必须与 config.json、lock、config.schema 常量一致）：`totalCap=720000000`，`perRequestCap=125000000`，`armSettledCapU=84000000`，`armRequestCap=64`。最多 8×64=512 upstream requests。**不设** harness 无法强制的单题 cap；不再沿用旧 R2 的 160m/80m。
- 停止：单臂已结算≥84m、已请求≥64、下一请求 reservation>125m→仅该臂 budget_truncated；越限请求不得 reserve/转发；下一臂照常；总帽不足/认证或供应商额度/证据不变量失败→global stop。不重试、不补跑、不充值、不改 cap；若仍截断如实记 censored，不开 R3。**不承诺8臂一定完成**。
- 恒等公式/usage：和 R1 完全一致；本地估计≠官方账单、served-model unknown；无 usage/非2xx/超时按最坏 reservation settle；不编造 usage。

## 2. Lock 必填字段（schema 参照 R1 lock，但值必须是本轮真实 setup 值，不得使用 R1）

至少：

- `schemaVersion=1`、`kind="pf-token-02-eval-01-r2-setup-lock"`、`taskId="PF-TOKEN-02-EVAL-01-R2"`、`state="R2_SETUP_FROZEN_PREPARED_PENDING_ACTIVATION"`、`createdAt`、`approvalRef="LEAD-P3-BUDGET-R2-2026-12-23"`；
- `evalRoot="/private/tmp/pf-token-02-eval-01-r2"`、`evalSourceBase="b2a25d567ec485b719eb5f4426d7b8f4795c12d2"`、`setupBaseCommit`、`sourceRepo`；
- `preregistration`、R1 只读引用、R2 task/book、grader、MANIFEST 的路径/bytes/SHA-256；`frozenDir` 与 `frozenFiles` 清单（含 config/prepared-manifest/models-eval/prompts/runtimes/contracts/views/executor）；每条含 bytes/SHA；
- `config`（R2 frozen config 绝对路径/hash）、`preparedManifest`、`model`（同一 models-eval.json hash）、`executor`（命令、args、env 不含密钥）、`permissions`、`timeout`（1800000 ms 与 R1 同）、`relay`、`runLabel`；
- `budget`: `approvalRef`、`unit:"u"`、`totalCap:720000000`、`perRequestCap:125000000`、`armSettledCapU:84000000`、`armRequestCap:64`、`maxTotalRequests:512`、计价率、停止规则文字。**lock 中不得写旧池 360,444,000 或 142,467,864 当作可用额度**；
- `arms`: 8 条（key/kind/taskLabel/新 clone 绝对路径+realpath+HEAD/新 runtime/prompt path+bytes+sha/新 dispatchId/新 run-evidence label）；`runOrder` 固定 T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F；
- `ledgerPath=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl`、`recordsDir`、`captureRoot`、`runEvidenceRoot`、`isolationRoot`、`resultsPath`；均为 R2 新路径；R1 全部只读；
- 不含答案/expected diff/密钥；`unverifiedAndRisks` 记录 R1 对照只是历史、不保证完成、无非官方账单等。

实际 lock 由 lead/setup 在文件都已存在后写入；本文件的字段清单不是 lock 本身。不得把草稿里的待填值当已冻结 hash。

## 3. 运行步骤（lead 明示执行起点后，ops 操作）

1. 在已签 task/book 的 setup baseline（PF_SETUP_OID）上确认本 R2 任务 allowed 写集：只写 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**` 和 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`。
2. 校验 R2 setup：all lock hashes/8 prompt bytes/8 clones clean at b2a25…/new ledger absent or admitted=0。任一失败停发报告 lead，不得开始。
3. 使用已验收 `eval-matrix.ts run --config=<R2 frozen/config.json> --json`（以已签 setup 的精确 argv/cwd 为准），按固定 runOrder 串行八臂；每臂前一次 begin、后一次 seal；现场只读监控；不手动重答。
4. 结束后独立 verify 8 run-evidence pack（`node src/tools/run-evidence.ts verify --pack=<...>`，exit0 且 verified）；聚合 metrics/results 从 R2 原始文件派生，引用 manifest SHA；核对 R2 ledger total spent/remaining/active 与 counts。
5. 对 8 个 clone 用冻结 grader（grader SHA 同 R1）分别判分；不入 clone；三查 receipt 有效性与 grader 正确性分开。
6. 写 R2 证据 C1–C6 与回执、运行 typecheck/docs:check/check（独占）、validate/check-return；本地提交、不 push/gate/merge。任何触帽或证据失败如实记录；不修旧 R1，不自行开始 R3。

## 4. 第一请求前停用检查（任一不满足就停）

- 当前 main 旧授权记录仍说 R2 未启用、lead 的新授权未落盘 → 停。
- 预登记/任务书/任务包未 lead 签收；或 task/book canonical 不等于其 authoring；或工作树不 clean → 停。
- config 中 caps 不是本预登记值；ledger 路径不在 R2 新 root、旧 ledger 被触碰；8 clone 不是独立 clean 或 HEAD 不是 b2a25… → 停。
- prompt/runtime/contracts/views/config/manifest/lock 任一 hash 与签名值不符；有 R1 可变产物混入；或旧 pool 余额当可用 → 停。
- 无 lead 明示执行起点或 activation 没引用 lock SHA → 停。

## 5. 预算/证据路径总览（与预登记一致）

- 新池：approvalRef=LEAD-P3-BUDGET-R2-2026-12-23，totalCap 720,000,000u；旧池 142,467,864u 不动。
- 冻结：`docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/{预登记...,PF-TOKEN-02-EVAL-01-R2.lock.json,frozen/**}`。
- 运行区：`/private/tmp/pf-token-02-eval-01-r2/{clones,prompts? no, records,captures,run-evidence,isolations,ledger.jsonl,results.json,...}`；prompts/runtime 在 docs frozen；EVAL_ROOT 只含 R2，不含 R1。
- 交付：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`。

## 6. 本计划不包含

- C3/C5/C6 的预登记/预算授权/真实调用；不存在由 R2 调用它们。它们另出方案，须负责人再批后再起。
- 修改已验收 harness、题包、grader、模型/计价规则；或新开 R3；或 push/gate。

