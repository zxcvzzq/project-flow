# PF-TOKEN-02-EVAL-01-R2 执行/冻结计划 v2（按独立复核 REJECT Must-fix 修订，待 lead 重签）

日期：2026-12-23。作者：Astra。适用预登记：预登记-PF-TOKEN-02-EVAL-01-R2.md（v2）。本计划不授权任何调用；不表示 R2 已签、setup、activation 或调用已发生。复核前旧签收不适用于本修订。

## 0. 一页清单：谁在何时做什么

1. **lead**：先把 tracked 的 LEAD-DECISION-2026-12-23-B4-R2-GO.md 中 setup 责任改成 **lead/setup 做 setup 与 lock，ops 只写 activation.json**，重写本轮签收（引用本修订原字节/hashes）。作者不改任何 decisions 文件。lead/setup 复制本预登记、task.json、任务书、本计划到 docs；旧签收/旧自由文本不沿用。
2. **lead/setup**：建立新 /private/tmp/pf-token-02-eval-01-r2/，准备 8 个独立 clean clone、新 records/captures/run-evidence/isolationRoot/results 和 R2 frozen 输入；clone HEAD=EVAL_SOURCE_BASE=b2a25d567ec485b719eb5f4426d7b8f4795c12d2（不是 main、不是作者观察 H）。8 clone 不共享 common-dir/worktree/session/HOME。
3. **lead/setup**：写并签 docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/PF-TOKEN-02-EVAL-01-R2.lock.json，含§2字段与真实 bytes/SHA；这是 setup 路径，ops 不可写、不作为 evidence。
4. **ops**：首调前只写 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json，引用 lock 实际 SHA-256，并记录首请求前 R2 新 ledgerPath **不存在**、admitted=0、尚无首次调用。**ops 不做 setup、不写 lock、不建 ledger**。
5. **lead**：确认所有哈希/healthz/ledger 前置，给 ops 明确执行起点（commit/OID、lock SHA、允许启动）。之前不发起任何真实模型请求。
6. **ops**：仅在此后按固定顺序运行已验收 eval-matrix；每臂自动 begin/seal；之后独立 verify、grader、报告与回执，只写 allowed paths。

## 1. 定稿 caps、预算与停止语义（数字必须与预登记/C4/任务书一致）

- 题量：仍 R1 同一四题×两臂=8 arm；task/book/MANIFEST、grader、source baseline 原字节不变；不缩题、不换题、不 cherry-pick、不补 R1。
- 新池：approvalRef=LEAD-P3-BUDGET-R2-2026-12-23，旧池余142,467,864u 不动、不写旧 ledger。R2 新 ledger=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl。
- **四个 caps**：totalCap=720,000,000u；perRequestCap=125,000,000u；armSettledCapU=70,000,000u；armRequestCap=64（全局最多 8×64=512 请求）。不设 harness 不支持的“单题两臂 cap”。config.proxy 与 lock 必须同值。
- **真实 budget-gate 语义**：remaining=totalCap−spent−activeReserved。每次 reserve 固定预占 perRequestCap=125,000,000u，且必须 remaining≥125,000,000u；eval-matrix 每臂启动前也做同一检查。因此累计 spent>720,000,000−125,000,000=595,000,000u 后下一次 reserve 必 INSUFFICIENT_REMAINING→global_cap_exhausted。**实际可用支出上界约595,000,000u，不能把720m说成可线性花满。**最后一条已发出的125m预占仍可结算，但不能据此再发新请求。
- **新单臂 cap 70m 的计算**：8×70m=560m 是名义 arm settled cap 合计；相对595m悬崖只留35m给尾请求超冲。单臂到70m后的最后在途请求最多可结算125m；incomplete/缺usage/非2xx/超时更直接固定扣125,000,000u。故35m可能不够；前臂尾请求累计超冲或一次incomplete即可令 spent>595m，后续已排 arm 可能 not_run_global_stop。**不承诺8臂完成**，不补跑、不自动开R3。
- **R1 换算依据**：全局均值1,058,136.58u/req×64≈67,720,741u，距70m只剩2,279,259u（3.3%）；最高单臂均值1,419,204.63u/req×64≈90.83m>70m。称“不保证”不是保守套话。
- **R1 预占准确口径**：T1-F/T4-V/T4-F 下一body 271,619/281,741/323,657B，按公式 bodyBytes*300+4096*1200 推算 reservation 86,400,900/89,437,500/102,012,300u，但原始 record 因超 maxStoredBytes=266,667B 提前截断，maxTokens=null、reservationU=null，三数是公式推算不是原始实测。T1-V 下一body 251,046B→原始 reservation 80,229,000u。102,012,300u 是 T4-F 第20次尝试，不是第32请求；4个到32请求上限的臂第33次尝试只约59.8–65.1m u，撞的是 armRequestCap32，不能把102m说成第32请求所需。
- **计价**：完整 usage 继续用 input*300+cache_read*6+cache_creation*300+output*1200；reservationU=bodyBytes*300+maxTokens*1200（max_tokens=4096，常数4,915,200u）。**incomplete/缺usage/非2xx/超时固定按 perRequestCap=125,000,000u 最坏结算，不是 reservationU**；完整 usage 按公式。
- **停止**：单臂已结算≥70,000,000u、已用≥64、下一请求 reservation>125,000,000u（body>400,282B）→只该臂 budget_truncated，不转发越限请求、不再发该臂；仅当余下有下一臂且全局 remaining≥125m 才继续。全局 remaining不足/INSUFFICIENT_REMAINING、认证/供应商额度、run-evidence 证据不变量失败→global stop。若 exit0/localRejected0 但刚达64次/70m 被 harness 标 budget_truncated，报告须区分自然结束撞边界与被拒截断。
- 使用 no fallback 同一候选 dsh-deepseek / deepseek-v4-flash；任务/模型/工具/权限/超时参数同 R1。R2 的 models-eval.json 只重定向 R2 executor 路径，非同字节；见 §3。

## 2. Lock 必填字段（schema 参照 R1 lock，但全部为 R2 真实值）

- schemaVersion=1、kind=pf-token-02-eval-01-r2-setup-lock、taskId=PF-TOKEN-02-EVAL-01-R2、state=R2_SETUP_FROZEN_PREPARED_PENDING_ACTIVATION、createdAt、approvalRef=LEAD-P3-BUDGET-R2-2026-12-23。
- evalRoot=/private/tmp/pf-token-02-eval-01-r2、evalSourceBase=b2a25d567ec485b719eb5f4426d7b8f4795c12d2、setupBaseCommit、sourceRepo。
- preregistration、R1 只读引用、R2 task/book、grader、MANIFEST 的路径/bytes/SHA-256；frozenDir/frozenFiles 清单（config/prepared-manifest/models-eval/prompts/runtimes/contracts/views/executor）每项 bytes/SHA。
- config（R2 frozen config 绝对路径/hash）、preparedManifest、model（R2 重定向 models-eval hash）、executor（R2 wrapper 路径、命令、args、env 不含密钥）、permissions、timeout、relay、runLabel。
- budget：approvalRef、unit=u、totalCap=720000000、perRequestCap=125000000、armSettledCapU=70000000、armRequestCap=64、maxTotalRequests=512、rates/reservation/usage 公式、incomplete固定125m、budget-gate remaining/595m 语义、停止规则。不得写旧池360,444,000或142,467,864为可用。
- arms：8条（key/kind/taskLabel/新 clone 绝对路径+realpath+HEAD/新 runtime、prompt path+bytes+SHA/新 dispatchId/新 run-evidence label）；runOrder 固定 T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F。
- ledgerPath=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl、recordsDir、captureRoot、runEvidenceRoot、isolationRoot、resultsPath；均 R2 新路径；R1 全部只读。**lock 记录 ledger 首调前必须不存在，不得创建它。**
- runtime/executor：R2 私有 DSH runtime 路径与包版本/哈希、wrapper 文件 hash、relay 文件 hash、实际监听地址/端口、启动 argv；每 clone node_modules 是 R2 私有复制来的真实 gitignored 目录（非 symlink，非 R1 链接）；cloneMustNotContain 补 R2 计划/预登记/frozen/task/book/evidence 路径。
- 不含答案/expected diff/密钥；unverifiedAndRisks 写 R1 是历史、不保证完成、非官方账单。

实际 lock 仅能在上述文件/路径与哈希真实存在后由 lead/setup 写入；本计划字段清单不是 lock，不得拿占位 hash 当冻结。

## 3. R2 frozen 的独立 executor / DSH / relay（消除与 R1 同字节/硬编码的矛盾）

1. 文档 frozen 根：docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/。新建 R2 config/prepared-manifest/prompts/runtimes/contracts/views、executor/ 和 R2 models-eval.json；不覆盖 R1。
2. **executor 独立复制**：从 R1 已验收 frozen/executor 复制到 R2 frozen/executor（run-dsh.mjs、headless-profile.patch.yml、upstream-relay.mjs、README.md）。R2 的 run-dsh.mjs 只可改文件头说明和 DSH_PACKAGE_DIR=/private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home/node_modules/@deepseek-ai/dsh（以及说明注释）；其余参数/行为不变。README 中 R1 临时路径改为 R2 说明。upstream-relay 脚本本身无 R1 root 路径，R2 副本原字节使用并从 R2 路径启动。
3. **pinned DSH runtime 独立**：setup 把同一 @deepseek-ai/dsh@0.2.2-rc.5 包树复制到 R2 EVAL_ROOT 的 /private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home/node_modules/@deepseek-ai/dsh（来自本地 npx 缓存/已安装的 pinned树），wrapper 检查 package.json name+version。R2 的 wrapper/relay/config/prompts/runtime 不在运行时硬编码/读取/依赖 R1 /private/tmp/pf-token-02-eval-01 下的任何文件。
4. **R2 models-eval.json 是重定向副本**：复制模型候选/超时/权限语义，把 executors.dsh-deepseek.command 的第二个元素改为 R2 frozen/executor/run-dsh.mjs，并将 note 的 PF-TOKEN-02-EVAL-01 改为 R2；无 fallback。**与 R1 不再同字节**，以 R2 自己 bytes/SHA 入 lock；记录只改路径/标识，deepseek-v4-flash 候选和参数不变。
5. **clone node_modules 独立副本**：为 R2 在私有 /private/tmp/pf-token-02-eval-01-r2/node_modules 准备与基线 lockfile 匹配的依赖（可从本地 npx/cache 或已验 R1 内容复制到 R2，再自己校验版本），然后对每个 clone 复制为真实目录 clone/node_modules；禁止 symlink/共享一次写入。每 clone 的 git status --porcelain=v1 --untracked-files=all 必须空。
6. **R2 upstream-relay 启动/健康检查（首调前必过）**：选一个 R2-only 的 127.0.0.1 未占用端口（建议 58322；不得依赖 R1 的 58321 或复用一个旧 relay 实例），实际端口冻结进 config.proxy.upstreamUrl 与 lock.relay。启动命令（从 R2 frozen 路径）：/usr/local/bin/node docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/executor/upstream-relay.mjs --port=<R2_PORT>。启动后必须运行 curl -fsS http://127.0.0.1:<R2_PORT>/healthz，要求 exit0、HTTP200、JSON ok=true；healthz 不联系供应商。任何拒绝/超时/不可用/进程退出：不得调用模型。保留带 PID/启动 argv 的进程监管（单独日志，不发敏感 env），执行前再检一次 healthz。
7. **ledger 首调前必须不存在**：setup 只预留路径字符串，不创建文件、不写0字节、不运行 budget-gate init；预登记/lock/activation 可写其不存在；eval-matrix run 会在第一次调用前用自己的路径自动 init（含 approvalRef）。已存在→LEDGER_EXISTS，空文件→LEDGER_EMPTY；两者都停，不得删除/重置 try again。R2 新 ledger 不复制 R1 ledger。
8. **config 路径**：rootDir=/private/tmp/pf-token-02-eval-01-r2、runLabel=pf-token-02-eval-01-r2、新 approvalRef。

   config.proxy 必须含 approvalRef/totalCap=720000000/perRequestCap=125000000/armSettledCapU=70000000/armRequestCap=64、unit=u、rates、upstreamTimeoutMs、maxResponseBytes、新 ledgerPath/recordsDir、upstreamUrl 指向 R2 relay 实际端口、listenHost=127.0.0.1/listenPort=0（内部计量代理）。新 runEvidenceRoot/captureRoot/isolationRoot/resultsPath/rootDir 全部 R2，不混 R1。
9. **clone 隔离**：cloneMustNotContain 至少同时覆盖 R1 与 R2 的 docs/engineering/plans/PF-TOKEN-02-EVAL-01[-R2]、docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json、任务书-PF-TOKEN-02-EVAL-01-R2.md、交付-PF-TOKEN-02-EVAL-01-R2.md、docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2、src/core/eval-harness.ts。以 R1 lock 的同项加 R2 项，绝不向 clone 放 grader/expected/答案。

## 4. 运行步骤（lead 明示执行起点后，ops）

1. 确认在已签 setup baseline（PF_SETUP_OID）且 allowed paths 仅 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/** 与 docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md。
2. 首调前检查：lock/hash、8 prompt/runtime/contracts/views、8 clone clean/realpath/common-dir、R2 wrapper/DSH path/relay port、node_modules 均为 R2 且非链接；新 R2 ledgerPath **不存在**（不是空文件），activation 引用 lock SHA；R2 relay /healthz 200 ok。任一不符停报 lead，不能“试一次”。
3. 使用已验收 eval-matrix.ts run --config=<R2 frozen config.json> --json（以已签 setup 的精确 argv/cwd 为准），按固定 runOrder 串行8臂；每臂由 harness 自动 begin/在 clone 开始前、结束后 seal恰一次，自动 init R2 ledger；不手动 init、不手动重答、不重试。
4. 结束时独立 verify 8 packs：node src/tools/run-evidence.ts verify --pack=/private/tmp/pf-token-02-eval-01-r2/run-evidence/<armLabel> --json，全部 exit0 且 verification.status=verified；从 R2 原始 manifest/results 派生 metrics，核对 ledger spent/remaining/counters/events，检查有没有 active 残留。
5. 用冻结 grader（SHA 754d0e0a…ed1f）对 R2 的8 clone 分别判分；不入 clone；grader 正确性、回执三查与状态分开。
6. 写 R2 C1–C6 证据与回执；跑 typecheck/docs:check/check（独占）、validate/check-return；本地提交、不 push/gate/merge。触帽或证据失败如实记；不修旧 R1，不自行开 R3。

## 5. 第一请求前停用检查（任一不满足就停）

- lead decision 未按复核改 setup 责任、未重签本修订；task/book canonical 不匹配 authoring；工作树不 clean → 停。
- config.proxy 的四个 caps 不是 720m/125m/70m/64；或把 720m 当线性可用、未写595m预算门槛 → 停。
- R2 ledger 文件在首调前已存在/是0字节；或任何预算 gate 试图手动 init → 停。
- R2 executor 仍指向 R1 runtime/模型配置仍与 R1 同字节硬编码；或 R2 relay 未启动/healthz 非200；或 clone node_modules 为 symlink/共享 → 停。
- prompt/runtime/contracts/views/config/manifest/lock hash不符；8 clone不是独立clean或HEAD不是b2a25…；混入 R1 可变产物；activation 没引用 lock SHA；无 lead 明示执行起点 → 停。

## 6. 路径总览

- 新池 approvalRef=LEAD-P3-BUDGET-R2-2026-12-23；totalCap=720,000,000u；perRequestCap=125,000,000u；armSettledCapU=70,000,000u；armRequestCap=64。
- 文档冻结：docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/{预登记-PF-TOKEN-02-EVAL-01-R2.md,PF-TOKEN-02-EVAL-01-R2.lock.json,R2-EXECUTION-PLAN.md,frozen/**}。
- 运行区：/private/tmp/pf-token-02-eval-01-r2/{clones,node_modules,records,captures,run-evidence,isolations,ledger.jsonl,results.json,...}；prompts/runtime 在 docs frozen；ledger 首调前不存在；EVAL_ROOT 只含 R2。
- 交付：docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**、docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md。

## 7. 本计划不包含

- C3/C5/C6 的预登记、预算授权或真实调用；它们另出方案，须负责人再批。
- 修改已验收 harness、题包、grader、模型/计价规则；新开 R3；push/gate。

