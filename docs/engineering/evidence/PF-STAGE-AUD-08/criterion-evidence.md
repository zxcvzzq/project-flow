# PF-STAGE-AUD-08 · C4 被审 C1–C6 逐条抽验与定向测试

被审对象：`PF-TOKEN-02-EVAL-HARNESS-01` final D=`4c6d5048…`，cwd=`.worktrees/pf-token-02-eval-harness-01`。本席读回被审 task C1–C6 原文、回执逐条表（回执 L35–L40）、被审 C1.md–C6.md 全文、实际 diff（13 路径）并实跑测试。原始输出：`auditor08-tests.log`、`auditor08-typecheck.log`、`auditor08-docs-check.log`、`auditor08-cli-probes.txt`。

## 1×6 核对表

| Criterion | 被审声明/定位 | 本席只读命令或读回 | 退出码/关键输出 | met/not met/unverified |
|---|---|---|---|---|
| C1 边界/显式配置/CLI | C1.md L3–L16；回执 L35；`src/core/eval-harness.ts:266` `parseEvalHarnessConfig` | 读回 core:266/555/564、tests 11 例（`tests/eval-harness.test.ts:140,166,188,214,223,247,268,283,303,338,352`）；实跑两 CLI `--help` 与缺参 `--json`；实跑 37 测试；`git diff` 无 package/配置改动 | `--help` exit 0/0；`serve --json` 缺 config exit 2 + JSON（`error.code=USAGE`、无堆栈）；`prepare --json` exit 2 + JSON；tests 11 例含“config requires every explicit cap, rate, model, approvalRef and path (no defaults)”“config accepts only explicit loopback http upstream/listen values”“both tools expose help/usage and return JSON errors without stack traces at exit 2”全绿 | met |
| C2 计量代理 reserve/settle | C2.md L5–L35；回执 L36；proxy `:135` forwardOnce、`:285` startMeterProxy、`:440` runBudgetReserve、`:528` settle；core `:659` usage、`:901` writeMeterRecordExclusive | 读回 `src/tools/eval-meter-proxy.ts:135/285/440/528`、`src/core/eval-harness.ts:659/901` 与写一次 `flag:'wx',mode:0o600`；实跑 14 个 proxy 测试（`tests/eval-meter-proxy.test.ts:158,221,242,275,339,370,396,435,460,512,542,581,605,648`） | 37 项中 proxy 14 项全 pass；断言：转发中账本事件 `['init','reserve']`（L175）、settle 后 `['init','reserve','settle']`（L180）；缺 usage/非2xx/截断/超时 worst-case 且 hits=1（L251,287,307,326）；总帽/单臂/请求数拒绝 hits=0 或精确增量（L354,380,425,447）；重复 id 不双扣、不 retry；credential 不入记录/账本；raw 不可覆盖 (`RECORD_EXISTS`)；charge 用显式 rates 无硬编码（L221 用替换 rates 验证） | met |
| C3 矩阵 prepare/run/隔离/stdin | C3.md L5–L33；回执 L37；matrix `:401` prepare、`:504` verifyPreparedManifest、`:765/:779` fresh capture/isolation、`:868` run | 读回 matrix `:401/:504/:765/:779/:868` 与 `:614` `child.stdin?.end(promptBytes)`、`:613` `spawn(command,args,{cwd,env,stdio:['pipe','pipe','pipe'],shell:false})`；实跑 12 个 matrix 测试（`tests/eval-matrix.test.ts:320,377,409,430,494,584,616,646,677,698,728,757`） | 12 项全 pass；prepare 断言 8 clone/8 runtime/8 prompt、FULL_DISPATCH 字节=dispatch stdout、ROLE_VIEW=view 原字节；prompt/runtime/frozen/clone 漂移在 begin/ledger/spawn 之前拒绝（L430 起，L486 marker 数 0）；stdin dump 逐字节等于 prompt 文件（L548）；`SHOULD_NOT_LEAK` 不可见（L85 fixture，L498 注入）；fresh HOME/DSH_HOME/TMPDIR/session；claim mtime ≤ marker.startedAt、marker.endedAt ≤ manifest mtime；grader/答案不在 clone/prompt/env；假 executor 离线 | met |
| C4 证据/聚合/停止语义 | C4.md L3–L43；回执 L38；begin/seal/verify 在 `src/tools/eval-matrix.ts:1000+` 区间 | 读回 matrix 中 run-evidence begin/seal/verify 调用与 capture 七角色描述；实跑 matrix 测试相关 12 例 + 读回 C4.md 全 43 行；核 results/metrics 断言 | 12 项全 pass：happy path 8 臂 begin→executor→seal→verify；七 raw 角色 + capture.json；缺 usage 得 `completed_metrics_unknown`、verify `classification=unknown`/exit1、tokens 与 chargeEstimateU=null、settle=perRequestCap（非 0）；单臂 `budget_truncated` 8 marker 全执行（L638 shared.hits 增量 8）；全局 cap/auth/quota/evidence failure → 1 marker + 7 not_run；executor timeout/exit3 臂级失败；`localEstimateAuthority='local-estimate-not-official-bill'`（L504/534）；seal/verify 失败全局停（L728）；results/CLI 输出一致 | met |
| C5 测试充分性/隔离 | C5.md L5–L43；回执 L39；tests 11+14+12=37 | 本席实跑 `node --test tests/eval-harness.test.ts tests/eval-meter-proxy.test.ts tests/eval-matrix.test.ts`、`npm run typecheck`、`npm run docs:check`；grep tests 只绑定 127.0.0.1 假上游/假 executor | 测试：`tests 37 / pass 37 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 113333.463167`，exit 0（我本次日志 `auditor08-tests.log` 4303 B SHA `b0fbe8ee…`；wall 1797971327→1797971440 = 113 s）；typecheck exit 0（48 B `a49c5e25…`）；docs:check exit 0（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）；tests 只见 `127.0.0.1` fake upstream + 假本地 executor（`tests/eval-matrix.test.ts:187` fake-executor.mjs），无真实网络/模型/凭据/旧账本 | met |
| C6 范围与交付 | C6.md L3–L28；回执 L40 | 读回 C6.md、范围 diff/stat/task validate/check-return/receipt sections；见 `scope-and-boundaries.md`、`check-return.md` | 13 路径全 allowed、无 forbidden、无依赖/符号链接/越界；task validate exit 0 errors[] warnings[]；回执十节 + 派单预算 + frontmatter 六字段齐；`check-return` 在 final worktree 实跑 exit 0 ok:true errors=0 warnings=0；I/D 为本地提交（D 非 main 祖先）；未 push/gate/merge；回执明确真实 D2 未执行仍须预登记另签 | met |

## 本席实跑的关键输出

```
$ node --test tests/eval-harness.test.ts tests/eval-meter-proxy.test.ts tests/eval-matrix.test.ts
ℹ tests 37
ℹ suites 0
ℹ pass 37
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 113333.463167
exit=0
```

- `npm run typecheck`：exit 0，48 B（仅 npm 头）。`npm run docs:check`：exit 0，`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- CLI 探针（`auditor08-cli-probes.txt`）：proxy `--help` exit 0、matrix `--help` exit 0、proxy 缺 `--config` exit 2 且 JSON 无堆栈、matrix 缺 `--config` exit 2 且 JSON 无堆栈。
- 行号锚点核验：core 266/555/564/659/763/812/901、proxy 135/285/440/528、matrix 401/504/765/779/868 均已用 `sed -n` 读回对应函数/语句，与证据引用一致。
- 被审回执 `## 未验证` = 无；builder 关于 120s 中断、ENOSPC 事故与全量的自报见 `full-check-and-verdict.md`（本席只读核对，未重跑全量）。

结论：被审 C1–C6 全部 met，本席在对应维度未发现 P0/P1/P2 缺陷（见 `full-check-and-verdict.md` 的未验证/人工复核限制）。