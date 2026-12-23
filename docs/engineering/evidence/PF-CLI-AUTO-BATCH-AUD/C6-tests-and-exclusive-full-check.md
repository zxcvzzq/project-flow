# C6 — 新测试红绿原件、定向复跑与独占完整 npm run check（OP-008）

## 1. 五个 builder 包的红→绿原始日志与断言强度（只读原件）

| 包 | 红日志实测 | 绿日志实测 | 一致性 |
|---|---|---|---|
| DELIVERY-01 | `C4-red-before-green-initial.log`: tests1/pass0/fail1, ERR_MODULE_NOT_FOUND（缺模块） | `C4-red-before-green-green.log`: tests28/pass28/fail0, 12906.157917ms | 与最终测试文件 `^test(` 计数 28 一致 |
| PREFLIGHT-01 | `C4-red.log`: tests1/pass0/fail1, ERR_MODULE_NOT_FOUND | `C4-green.log`: tests35/pass35/fail0, 13024.492666ms | 计数 35 一致 |
| MANIFEST-01 | `/private/tmp/pf-manifest-logs/red.log`（mtime 2026-12-24 00:07:39+0800）: tests33/pass0/fail33, ERR_MODULE_NOT_FOUND | `/private/tmp/pf-manifest-logs/green.log`（00:09:14+0800）: tests33/pass33/fail0, 9356.426583ms | 计数 33 一致；这两份原始日志只在 /private/tmp，不在提交树 |
| ADAPTERS-01 | `C4-red-before-impl.log`: tests29/pass0/fail29, ERR_MODULE_NOT_FOUND；分文件 14 + 15 | `C4-green-after-impl.log`: tests29/pass29/fail0, 13018.044ms；另有 14/14、15/15 分文件绿日志 | 计数 29 一致 |
| WIRING-01 | `logs/C4-red-before-wiring.log`: tests31/pass5/fail26；另有 attempt1/2 失败原件 | `logs/C4-wiring-attempt3.log`: tests31/pass31/fail0, 18902.86875ms | 计数 31 一致；历史失败/中断如实保留 |

- 原始日志的尺寸/mtime/测试名已逐项检查；DELIVERY、PREFLIGHT、MANIFEST、ADAPTERS 的先红均为“模块尚缺导致测试收集失败”，WIRING 为先真实失败后修复；不把 builder 自报当结果。
- 断言强度静态扫描：6 个新测试文件共 `test(` 156 个、`assert.*` 调用 1134 次（213/190/214/147/133/237）；未发现 `assert.ok(true)` 或空断言。唯一 `t.skip` 是 manifest 的 `mkfifo` 不可用条件分支（第 188-195 行），审计实跑 skipped=0，未触发。无 skip/todo 顶层标记。
- 历史全量：ADAPTERS-01 的 attempt1 曾 exit1（`tests/eval-matrix.test.ts:698` 的 120ms 定时夹具 flaky，非本包 diff，已保存原件并隔离复跑通过），attempt2 被 harness 中断，attempt3 exit0（2532/2532）有 .exit 文件；如实保留为历史不确定性，不是本批冲突或虚假证据。

## 2. 新测试、typecheck、docs:check（在干净 D_BATCH 树）

cwd=/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2（HEAD=`1528e24b…`，tree=`686379a9…`）。

- `node --test tests/delivery-check.test.ts tests/task-preflight.test.ts tests/evidence-manifest.test.ts tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts tests/cli-automation-wiring.test.ts` → exit 0；`tests 156 / pass 156 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 25424.417208`（`logs/C6-new-tests.log`）。
- `npm run typecheck` → exit 0（日志末 `TYPECHECK_EXIT=0`，`logs/C6-typecheck.log`）；`npm run docs:check` → exit 0（`DOCSCHECK_EXIT=0`，`logs/C6-docscheck.log`）。

## 3. OP-008 独占完整 npm run check

- 审计脚本：`/private/tmp/pf-cli-auto-batch-aud.7Hdvwa/exclusive-full-check.sh`（归档 `harness/exclusive-full-check.sh`），cwd 固定在上述 D_BATCH 工作树，argv：`/usr/bin/time -p npm run check`（脚本展开 `npm run typecheck && npm test` → `tsc --noEmit` 与 `node --test tests/*.test.ts`）。运行前 `ps -axo pid,ppid,etime,command` pre-sample（同一脚本）无匹配测试进程=0；采样器每 2s 运行，日志 `logs/C6-exclusive-full-check.samples.log` 共 2019 行、172 个 UTC 时刻，覆盖 2026-12-23T17:18:41Z 至 17:24:35Z；日志创建时间 01:18:40+0800。
- 实际结果：**exit 0**；`ℹ tests 2659 / suites 0 / pass 2659 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 354212.571917`；`/usr/bin/time -p` 给 `real 355.17`。完整输出 `logs/C6-exclusive-full-check.log`（322887 字节）。
- 采样分类（独立脚本检查）：全部 2019 行是本次进程树——根包装/runner 860 行（`/usr/bin/time`、npm、sh、node --test 与 runner），suite 52569 的 `--test-concurrency=0` 子进程 1158 行，唯一孙进程 1 行是 suite 内 `cli.ts evidence add --command=npm test`（参数文本含 npm test，不是并发外部测试）。无外来进程，0 并发竞争。
- 结束复核：`git -C WT status --porcelain=v1` 0 行；HEAD=`1528e24b68782064be8d921c2476e6e075880d4c`、tree=`686379a9e239104593bff1b0ff2ba09c245abefd` 与绑定相同；目录仍 clean。
- 可选 Wave2 外置 `.scratch/next-phase-20261223/batch-postcommit/` manifest：在 main 与 D_BATCH worktree 都不存在（glob 无匹配），故无对象可核对；不把缺失当通过。

## 4. 边界

本项仅证明最终 D_BATCH 离线树在本机此刻独占运行的测试结果；未覆盖其它主机/Node 版本、真实模型/网络、跨平台性能，也不证明历史红态可机械重演（只核原始日志、断言与计数）。MANIFEST-01 原始红绿日志仅存 `/private/tmp` 是证据持久性限制（P2，记录在总回执 Findings）。