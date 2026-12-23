# C5 · post-commit 外置 manifest/日志 sha256、F4 更正、旧失败保留与无自证循环

结论：**满足**。外置 `manifest.json` 6383 B sha256 `446bec8b7ea45ce5331c3c97c56d95d716b867d6bfa657458c9ecb73f014180d` 与 builder 报值及同目录 `manifest.json.sha256` 一致；18 个引用条目的 bytes/sha256 全部独立重算一致（0 mismatch，无未声明/缺失文件）；commit/tree 恰等于 D3/D3^{tree}；运行晚于 D3 提交；F4 已诚实更正并保留旧失败。

## 外置目录与 manifest 身份

- 目录（lead 绑定）：`/Applications/My_everything/dsh/project-flow/.scratch/next-phase-20261222/rework-02-postcommit/`；`.gitignore:5:.scratch/`，D3 tree 中无 `.scratch`/`rework-02-postcommit` 路径（ls-tree 计数 0）。
- `manifest.json`：6383 bytes，sha256 `446bec8b7ea45ce5331c3c97c56d95d716b867d6bfa657458c9ecb73f014180d`；`manifest.json.sha256` 内容一致；独立重算命令 `shasum -a 256`。
- manifest 字段：commit=`9d6c7d3ead0242ed964a00d71bee16a720a009a3`（=D3），parent=`ecd7fc991489bb5c038239d8ee83f00eb83bc52d`（=S3），tree/tree_oid=`2373e9e11c2cc502f2733a100f15b35ac250eb17`（=D3^{tree}），cwd=D3 worktree，started_utc=`2026-12-23T13:30:59.405Z`，ended_utc=`2026-12-23T13:36:58.901Z`，total_duration_ms=359488；`git_status_porcelain_v1_after_runs` 与 `..._after_all_runs` 均为空串。
- D3 提交时间 `2026-12-23 21:30:42 +0800`=`13:30:42Z`；manifest started `13:30:59.405Z` 晚 17.4 s（D3 epoch 1798032642 < started）。

## manifest 运行计数（均 exit 0）

| id | argv | tests/pass/fail/cancelled/skipped/todo | duration_ms | 起止 UTC |
|---|---|---|---|---|
| full-check | npm run check | 2503/2503/0/0/0/0 | 341007 | 13:30:59.405→13:36:40.415 |
| fixed-layout | node --test tests/fixed-layout.test.ts | 9/9/0/0/0/0 | 12999 | 13:36:40.419→13:36:53.418 |
| fixed-layout-custody | node --test tests/fixed-layout-custody.test.ts | 27/27/0/0/0/0 | 5482 | 13:36:53.419→13:36:58.901 |

`check_return_postcommit.exit_code=0`，argv 带 `--base=ecd7fc…`；stdout 452 B sha256 `bb1a6ffe…`（与本审计独立重跑 D3 check-return 的 stdout 字节/摘要一致）。

## 独立 sha256/bytes 重算（全部 0 mismatch）

`raw/verify-postcommit.mjs` 读取 manifest 的 `external_files`(6)+3 个 run×3（stdout/stderr/exit）+check_return 3（共 18 引用），对磁盘文件逐个 `sha256` 与 `stat.size` 对比：`refs_checked=18, mismatches=0, undeclared=[], missing=[]`；`raw/c5-postcommit-verification.json`。目录清单 19 项（含 manifest.json 与 manifest.json.sha256）全部被声明/校验。

## 进程采样（builder 外置）

- `pre-procs.log` 109142 B，sha 与 manifest 一致；采样前无并发 PF check；`process-samples.log` 1256918 B，sha 一致。
- 独立解析（`raw/analyze-postcommit-samples.mjs` → `raw/c5-postcommit-samples-summary.json`）：首 `13:30:59Z`、末 `13:37:01Z`，119 个时间块，间隔 3–4 s；最大同时 1 条 `npm run check`；包含 builder wrapper（118）、npm run check（111）、npm test（222）、node test runner（862）与 28 条由测试触发的 D3 worktree CLI 子进程；无其它 cwd/PF check 进程。

## F4 更正与无自证循环

- D3 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C4-f4-correction-and-history.md`：明确将 REWORK-01 `manifests/full-check-exclusive-final.json`（started 12:21:12.632Z，exit0 2503/2503）判为“提交前工作树快照”，因 D2 提交时间 12:28:56Z 晚约 2m18s；承认 D2 最终树实测 exit1（2503/2502/1，C7 ENOBUFS，archive 68,331,520 B）；本轮改用“提交前快照入 D3 + 提交后最终树外置证明”。D3 回执第 98 行同样更正 F4。
- D3 回执 C5 行与第 111/116 行明确“提交后最终树…本回执在提交时不预称其结果/尚未在 D3 提交时执行”；D3 内 C5 证据明确“本文件属于 D3 内的提交前快照记录”“不预称”。故 D3 内无“未跑先称 post-commit 通过”的自证循环；提交前快照与提交后外置证明边界清晰。

## 旧失败与旧历史证据保全

- 审计开始时 main HEAD `2a3ec178…` clean；REWORK-01-AUD 的 6 个证据文件与 raw（含 `raw/fixedlayout-d2.log`、`raw/full-check.stdout.log`，最后修改提交 35910fb，未改）在 main 中只读保持。D3 回执/证据对旧证据只读引用。
- D2 旧证据保留：`git show D2:docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/full-check-exclusive-final.json` 仍为 exit0、started 12:21:12.632Z（旧记录未删改）；旧 D2 `交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md` 仍保留原表述（只读）。
- D3 内保留本轮旧失败：`manifests/precommit-full-check-exclusive.json` exit_code=1，tests 2503/pass 2501/fail 2，started 13:03:15.388Z；旧 `BLOCKED-scope-custody-digest.md` 保留。
- `git diff --name-only D2 D3` 对 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01`、`PF-LAYOUT-01/02/03`、`PF-DUAL-SEAT-WORKFLOW-01`、`PF-DUAL-SEAT-WORKFLOW-01-AUD` 为 0 行；其旧历史 evidence（tests/fixed-layout-custody.test.ts 引用的 PF-LAYOUT-01/02）与旧回执未被修改或抹除。

## 证据文件

`raw/verify-postcommit.mjs`、`raw/c5-postcommit-verification.json`、`raw/analyze-postcommit-samples.mjs`、`raw/c5-postcommit-samples-summary.json`；外置目录原文件只读引用（未改）。

