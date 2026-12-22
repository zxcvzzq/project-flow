---
title: 交付记录 · PF-STAGE-AUD-08 B4 D2 离线评估 harness 独立交付审计：PF-TOKEN-02-EVAL-HARNESS-01
doc_type: delivery_receipt
status: AUDITED
owner: auditor-stage-08
last_verified: 2026-12-23
verified_against: e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d
---

# 交付记录 · PF-STAGE-AUD-08 B4 D2 离线评估 harness 独立交付审计

## Review conclusion

ACCEPTED —— 本审计仅审 `PF-TOKEN-02-EVAL-HARNESS-01` 单包（B4 D2 离线评估 harness：loopback 上游计量代理与隔离矩阵执行器）：final 链 S7=`79bcb30133536a299a9332dde4ab7dfa184533b2`→I=`80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`→D=`4c6d504866764b36537acf0c4f97fc634383cec5` 的对象/tree/祖先/clean 与固定表一致；task/book 在 S7 与 D 字节相同、canonical 摘要 `e1bad45b…` 与 task/book 一致；实际 diff 13/13 全 allowed、无 forbidden/新依赖；本席实跑被审 check-return 通过（errors 0 / warnings 0）；本席实跑 37/37 离线测试、typecheck、docs:check 全部通过；被审 C1–C6 均 met，无 P0/P1/P2 验收缺陷。全量 `npm run check` 仅只读核对 builder 自报与 /tmp 日志，lead 与本题席均未重跑（见“未验证”），不影响单包结论。本结论不认证真实 D2 多题执行、真实模型/网络/DSH 宿主/provider/session/凭据、官方账单或完整 E1/B4/E3/E4。

- 被审包：PF-TOKEN-02-EVAL-HARNESS-01 → **ACCEPTED**（审计建议；最终验收由 lead 裁定）。被审 builder 回执仍为 `status: DONE`，本席未改写；DONE 不等于审计通过。

## 一句话结果

PF-TOKEN-02-EVAL-HARNESS-01 final D=`4c6d504866764b36537acf0c4f97fc634383cec5`：链/树/字节/canonical 一致；13 路径全 allowed、无 forbidden；被审 check-return exit 0；本席实跑 37/37、typecheck、docs:check 全 exit 0；被审 C1–C6 均 met；全量仅只读核对 builder 日志；单包结论 ACCEPTED，未外推。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 固定水位、提交图与字节绑定 | met | S7/I/D 对象均为 commit、tree 逐一相同；`git log --reverse S7..D` 仅 S7→I→D 两提交；S7 是 D 祖先 exit 0；D 是 main 祖先 exit 1（未 merge）；final worktree HEAD=D、branch=pf-token-02-eval-harness-01、status 空；main HEAD=`e3a6bb5…` 是审计 setup 提交（S7 的直接后继，只新增本审计 task/book），clean；被审 receipt `verified_against=I`；H（`b2a25d56…`/tree `a83656ab…`）非 S7；task 24028 B `6e8bfc72…`、book 13966 B `07f82124…` 在 S7=D 且与 worktree 相同；canonical=`e1bad45bc2d4c64cba547c96097c5484d0d3174e5fae2ae3825ff7149de4bd7c` 匹配 task/book；seat=Astra、output_ref=`astra-01/PF-TOKEN-02-EVAL-HARNESS-01/v1`、无 waiver；13/13 D blob 与 worktree 相同、SHA-256 相同。见 `chain-integrity.md`、`auditor08-chain.txt`、`auditor08-hashes.txt`。 |
| C2 范围、allowed/forbidden、doc_impact 与只读边界 | met | `git -c core.quotePath=false diff --name-status --no-renames S7..HEAD` 13 条全 A；`--stat`=13 files changed, 5368 insertions(+)；`git diff --check S7` 通过；13/13 匹配 allowed_paths（8 条）、forbidden_paths（121 条）0 命中；全 100644 普通文件、无符号链接/二进制/重命名；无 package.json/配置/脚本/既有源码/旧测试/账本/kit 改动（相对 S7 只有 13 个新增）；task validate 通过（errors [] / warnings []）；doc_impact 仅 note 与实际 diff 一致；我实跑后 worktree/main 仍 clean；本席只写本回执与证据目录。见 `scope-and-boundaries.md`、`auditor08-diff.txt`、`auditor08-scope.txt`、`auditor08-task-validate.json`。 |
| C3 被审回执形式与 check-return | met | 在 final worktree 实跑被审 check-return（--base=S7 --json）：exit 0、`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`、stderr 空；回执 frontmatter 实值 status=DONE、owner=builder-eval-harness-01、last_verified=2026-12-23、verified_against=I=`80ab33f2…`、未验证=无；output_schema 十节 + 派单预算共 11 H2 齐全；逐条 C1–C6 表存在；变更文件 12 条 = 13 diff 路径减回执自身，与实际 diff 一致。builder DONE 非审计通过。见 `check-return.md`、`auditor08-check-return.json`。 |
| C4 被审 C1–C6 逐条抽验与定向测试 | met | 1×6 核对表（见 `criterion-evidence.md`）；本席实跑三测试 37/37、`duration_ms 113333.463167`、wall ≈113 s、exit 0；`npm run typecheck` exit 0；`npm run docs:check` exit 0；CLI `--help` exit 0×2、缺参 JSON exit 2×2 无堆栈；核关键断言：reserve 前不转发（事件 [init,reserve]）、settle 后 [init,reserve,settle]、缺 usage/非2xx/超时/截断 worst-case perRequestCap 且 hits=1、总帽/单臂/per-request/请求数拒绝 hits=0、重复 id 不双扣；raw `wx` 0600 写一次；prepare 8 clone/runtime/prompt、漂移拒绝无 begin/ledger/spawn、stdin 原字节、HOME/DSH_HOME/TMPDIR 隔离、SHOULD_NOT_LEAK 隔离、begin→executor→seal→verify、缺 usage unknown≠0、单臂/全局停语义；被审 C1–C6 均 met。见 `auditor08-tests.log`、`auditor08-cli-probes.txt`。 |
| C5 全量检查复核、未验证与单包三选一裁决 | met | builder 外部日志只读读回：定向 `/tmp/pf-targeted-tests.out` 4318 B `7b16a82b…` 37/37/EXIT=0；全量失败 `/tmp/pf-full-check.out` 324293 B `53b76d1a…` tests 2355/pass 2328/fail 27/52 ENOSPC/duration 275116.634083/FULL_EXIT=1；全量成功 `/tmp/pf-full-check2.out` 292886 B `7b628145…` tests 2355/pass 2355/fail 0/duration 284536.782417/FULL_EXIT=0；三日志无 commit OID/cwd 头绑定，ENOSPC 因果仅 builder 自报；lead 与本题席均未重跑全量；单包三选一 **ACCEPTED**。见 `full-check-and-verdict.md`、`auditor08-logs.txt`。 |

## 变更文件

以下为本席新增的证据文件（31 个；回执自身按 CR-12 排除）：

- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-chain.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-check-return.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-check-return.json`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-check-return.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-cli-probes.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-diff-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-diff-check.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-diff.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-docs-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-docs-check.log`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-hashes.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-logs.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-own-check-return-green.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-own-check-return-green.json`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-own-check-return-green.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-own-check-return-red.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-own-check-return-red.json`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-own-check-return-red.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-scope.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-task-validate.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-task-validate.json`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-task-validate.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-tests.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-tests.log`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-typecheck.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-08/auditor08-typecheck.log`
- `docs/engineering/evidence/PF-STAGE-AUD-08/chain-integrity.md`
- `docs/engineering/evidence/PF-STAGE-AUD-08/check-return.md`
- `docs/engineering/evidence/PF-STAGE-AUD-08/criterion-evidence.md`
- `docs/engineering/evidence/PF-STAGE-AUD-08/full-check-and-verdict.md`
- `docs/engineering/evidence/PF-STAGE-AUD-08/scope-and-boundaries.md`

## 验证证据

先红→后绿（本审计自己回执的 check-return，base=`e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d`，不是被审 S7）：初稿 `## 变更文件` 只列回执自身/未列证据文件 → 先红：我自己的 check-return **exit 1**（CR-12 报未声明的实际新增证据文件）；改为按 CR-12 逐条列出本席全部新增证据文件（31 个，回执自身除外）→ 后绿：同一命令 **exit 0**（errors 0 / warnings 0）。原始红/绿 json、exit、stderr 见 `auditor08-own-check-return-red.*`、`auditor08-own-check-return-green.*`；另外 `auditor08-own-check-return-green` 记录最终回执（含本段）在同一 base 上的实跑结果。

本席实跑（cwd=被审 final worktree `.worktrees/pf-token-02-eval-harness-01`，全部 exit 0）：

- `node --test tests/eval-harness.test.ts tests/eval-meter-proxy.test.ts tests/eval-matrix.test.ts` → tests 37 / pass 37 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 113333.463167（`auditor08-tests.log`）。
- `npm run typecheck` → exit 0（48 B）；`npm run docs:check` → exit 0（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --json` → exit 0，errors [] warnings []。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md --base=79bcb30133536a299a9332dde4ab7dfa184533b2 --json` → exit 0，ok:true、errors 0、warnings 0。
- `git diff --check S7` → exit 0（0 B）；`git diff --name-status --no-renames S7..HEAD` 13 A。
- 被审实测 vs 重跑：builder 定向 37/37 duration 115790.972333；本席 37/37 duration 113333.463167（时长不同为正常波动）。

## Findings

无（无 P0/P1/P2 验收缺陷）。

## 派单预算

| 项 | 值 |
|---|---|
| Effective minutes | 150 |
| Extension minutes | 60 |
| Source | package |
| Confidence | medium |
| Basis | 单包 B4 D2 离线 harness 改动 13 路径：核 S7→I→D、树/字节/canonical、范围与 check-return，实跑 37 项三文件测试及 typecheck/docs:check，逐条抽验 C1–C6，读回 builder 定向/全量/ENOSPC 日志 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | false |
| checkReturn | true（本审计 base=`e3a6bb5…` 实跑通过） |
| delivery.base | HEAD=`e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d`（审计 setup 提交；不是被审 S7） |

## 未验证

- 全量 `npm run check` 未由本席重跑（任务非目标）；lead 明确未另跑全量。只读读回 builder 三份 /tmp 日志与自报（成功 2355/2355、失败 2355/2328/27 fail、定向 37/37）；本席自身只实跑定向 37 项、typecheck、docs:check、task validate、check-return。
- builder /tmp 日志为外部文件、不在 D diff；无 commit OID、显式 cwd 头或完整命令头（仅 npm 脚本头与追加的 EXIT/FULL_EXIT 行）；mtime 04:10–04:21 早于 I（04:23:11）/D（04:23:15）只是时间旁证。成功日志含新增测试题名（各 1 次）。
- builder 自报“前一次全量被 120s 窗口中断；随后 ENOSPC 因本次自建 /var/folders/.../T/pf-matrix-probe-* 等探针目录占满约 5.2G；只清自建目录后源码/测试零改动、无残留进程、独占重跑 exit 0”：日志只支持 ENOSPC 发生在系统临时卷 mkdtemp（52 处；路径族 pf-run-evidence 9、pf-matrix-run 2、sc-* 等），无 pf-matrix-probe 字样/5.2G/清理记录；当前无该目录、无残留测试进程；可核的是 git 相对 S7 只新增 13 文件、未改既有测试/脚本/源码/配置。因果与独占历史未独立验证。
- builder C4/C5 自报的历史红→绿（typecheck TS2339/TS6133、rate 断言失败、global-cap 错误码期望）中间状态已不存在，本席只复现当前树全绿，未复现历史红。
- 真实 D2 多题执行、真实模型/网络/DSH 宿主/provider/session/凭据、官方账单、完整 E1/B4/E3/E4 未验证（属单包范围之外）。

## 自决记录

- 只读审计：未改被审 task/book/源码/测试/证据/回执，未 commit/push/gate/checkout/reset/stash，未装依赖；写集仅本回执与 `docs/engineering/evidence/PF-STAGE-AUD-08/**`。
- 按 CR-12 排除回执自身，`## 变更文件` 逐条声明本席新增的 31 个证据文件（5 份 md + 26 个原始输出文件）；初稿只列回执自身先红（exit 1），修正后后绿（exit 0）。
- 被审链以固定 S7 为 base 核 diff/check-return；本审计自己的 check-return base 用交付时 HEAD=`e3a6bb5…`（审计 setup 提交）。未把被审 S7 当本审计 base。
- `main 在 S7` 的字面：开工 main HEAD 实为 S7 的直接后继审计 setup 提交 `e3a6bb5…`（只新增本审计 task/book）；S7 是其父；如实记录，不改写。

## 需要人工复核

- 全量检查的证据强度：三份 /tmp 日志无 commit/cwd 绑定；ENOSPC 的“自建探针目录占满约 5.2G”与清理过程仅 builder 自报（日志无该路径/容量），本席未重跑全量。请 lead 接受结论时确认该证据强度可接受。
- 独立性仅以“lead 派工的 DSH 子会话 + owner 不同（auditor-stage-08 vs builder-eval-harness-01）+ 只读边界/写集”为弱证据；模型/会话血缘与进程历史不能由本地台账核对。

## 经验系统交付检查

- adopted OP-006：被审 task 的 doc_impact（仅 note）↔ 13 路径实际 diff ↔ 被审回执“变更文件”（12 条、排除回执自身）三方核对一致；本审计回执按 CR-12 全列证据。
- adopted OP-008：不重跑全量 `npm run check`，严格区分 builder 自报/日志读回/本席实跑；未并发全量。
- adopted OP-010：核对输入/配置错误 exit 2（JSON、无堆栈）与运行期 reserve/settle/证据失败进入结果/停止语义务，未混同。
- not adopted OP-001/OP-002/OP-003/OP-004/OP-005/OP-007/OP-009 与 L-001/L-002：属实现侧或与本只读审计无关；未改代码、测试、配置、账本或 hook。
- new：无新增（未写 GEN/经验账本/kit）。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

- 席位：本回执由 lead 派工的 DSH 子会话 `auditor-stage-08` 完成（独立只读审计）；被审实现/回执 owner=`builder-eval-harness-01`，与本席不同。开工主仓 HEAD=`e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d`（freeze PF-STAGE-AUD-08 的审计 setup 提交，父=S7）、main clean；被审 worktree HEAD=D、status 空，结束时仍 clean。
- 写集：仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-08.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-08/**`（31 个证据文件 + 回执）；未改 main tracked、被审 worktree/task/book/源码/测试/配置/账本。未运行 flow run/gate、commit、push、checkout、reset、stash。
- 可证的独立性：本席未参与被审实现，全部结论来自本席执行的只读 git/Node/测试读回与按 lead 消息记录的外部日志；被审实现/回执在派工时已完成。不能证者：模型/会话血缘、owner 字段自述、builder 三次全量运行的实际进程历史；不误写为已验证。