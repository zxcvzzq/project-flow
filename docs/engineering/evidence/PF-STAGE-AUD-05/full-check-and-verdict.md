# C5 证据 · 全量日志复核、未验证与单包三选一裁决（PF-STAGE-AUD-05）

## 1. builder 回执自报（被审 final 回执，只读读回）

- `docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md:4`：`status: DONE_WITH_UNVERIFIED`；`:7` `verified_against: 1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`（I）。
- 回执 `:59`：`npm run check`（独占、单进程）→ exit 0；`tests 2246 / pass 2246 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 276660.735666`；完整输出 `full-check.log`；首次调用因工具层 120s 执行上限被中断、无完整退出码，确认无残留测试进程后独占重跑取得完整结果。
- 回执 `:64-69` 未验证节披露：外部硬杀、真实模型/网络/计费、只当前 macOS 工作树/Node、独立复核/gate/合并；`:80` 自决记录重复首次 120s 中断与独占重跑。
- 被审 `C5.md:28-29` 同样记 exit 0、2246/2246、duration 与中断说明；`check-return.log` 含 `EXIT=0` 与 JSON（builder 自测）。

## 2. 本席独立读回已提交 full-check.log（不是独立重跑）

文件：`.worktrees/pf-run-budget-01/docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log`（在 D 提交 `d5895a46…` 中，blob `8819dd28af8200183921a0a89f0c02fee57632f0`）。

| 项 | 独立读回 | 对照 |
|---|---|---|
| `ls -l` | 280960 bytes（2026-12-23 01:19 工作树 mtime，非提交绑定） | 起草值 280960 |
| `wc -l -c` | 2285 280960 | 一致 |
| `shasum -a 256` | `682d9538cdb6857bca3583de93c0659194cc135266afc6c5d5918649db09caa8` | 起草值一致 |
| 头 6 行 | `> project-flow@0.1.0 check` → `> npm run typecheck && npm test` → `> project-flow@0.1.0 typecheck` → `> tsc --noEmit` → `> project-flow@0.1.0 test` → `> node --test tests/*.test.ts` | 含命令回显 |
| summary（`:2278-2285`） | tests 2246；suites 0；pass 2246；fail 0；cancelled 0；skipped 0；todo 0；duration_ms 276660.735666 | 与回执自报一致 |
| 失败标记 | `grep -nE "^✖|not ok|fail [1-9]"` 无命中 | 未见失败行 |
| 新预算测试在日志中 | `grep -c` 命中共 4 处（含 `C1: --budget-ledger without…` 等，`:1852` 起） | 说明日志来自包含新测试的代码状态 |
| I→D 差异 | 仅 16 个 docs 文件（C1–C6、9 个 log、回执），无 src/tests（`allow-check.out.json`） | 全量代码状态与 D 一致（测试文件仅在 I 中新增） |

**绑定限制（保留，不补猜）**：该日志只含 npm 脚本头/命令回显、测试名与 summary；**不含显式退出码行、环境（Node/npm 版本、OS）、commit OID 或时间戳**。未发现 `exit=0`/`EXIT_CODE` 等字面。其 mtime（01:19）与 git 提交时间（I author 01:20:13 / commit 01:22:22；D 01:22:50，来自 `git show -s --format='%H %ad %cd'`）只能作间接时点旁证。D 的证据提交仅 16 个 docs 文件、worktree clean、日志含新测试，可支持其属于 final 代码状态；但**不能仅凭日志独立验证进程 exit code**。

**本席是否重跑全量**：否。按审计任务 C5，未要求重跑 `npm run check`（OP-008 独占）；本席未启动全量，未与其它进程并发；仅实跑 24/80 两档定向测试、typecheck、docs:check（全部 exit 0）。因此全量 `npm run check` 的 exit 0 仅为 **builder 自报**，本席只读核对日志字节/数值与提交归属；不写成“审核席独立重跑”或“已独立验证 exit”。

## 3. 被审 C5 自检声明 vs 本席实跑

- 24 tests → exit 0，24 pass/0 fail（本席实跑，`targeted-24.log`）。
- 24 + run → exit 0，80 pass/0 fail（本席实跑，`targeted-80.log`）；既有 run 回归未破坏。
- typecheck → exit 0（`typecheck.log`）；docs:check → exit 0（`docs-check.log`）。
- 全量 2246/2246：本席仅读回 builder 已提交日志与自报（无独立重跑；日志摘要匹配）。
- builder 先红后绿（21/24 → 24/24）为 builder 自报，本席未重演；本席实跑其绿态。

## 4. 单包三选一裁决（仅 PF-RUN-BUDGET-01）

**ACCEPTED** —— PF-RUN-BUDGET-01 的 C1–C6 经本席只读抽验均为 met：固定链 S4→I(`1cafb42` )→D(`d5895a46`) 与树/clean、task/book 字节与 canonical `4a32e167…` 一致；21 路径全 allowed、无 forbidden/配置/依赖/二进制/重命名；被审 check-return 本席实跑 exit 0（0 errors/0 warnings）；本席实跑新增 24/24、定向 80/80、typecheck、docs:check 均 exit 0；C1–C4 语义读回与测试证据符合；C6 交付门与范围满足。未发现 P0/P1/P2 验收缺陷；未验证项（全量 exit 绑定、外部硬杀、真实模型/计费等）见下，不推翻本单包结论。

**范围声明**：本结论只认 **E1-B 第一片：前台 `flow run` 的显式本地预算接线**（PF-RUN-BUDGET-01 单包）。不认证也不外推：完整 E1-B、`--managed` 预算、run-evidence、run-continue、真实模型/计费对账/宿主、或完整 E1 收口。被审 builder 状态仍为 `DONE_WITH_UNVERIFIED`；本席未改写它，也未把其写成已审计通过。

## 5. 未验证（与 Findings 一致）

- 全量 `npm run check` 的 exit 0 未由本席独立复跑；日志无显式 exit/环境/时间/commit 绑定，仅 builder 自报。需 builder/lead 如需强证明可留存带退出码/OID 的运行记录，或安排独占重跑。
- 外部硬杀（SIGKILL）自动恢复未验证（builder 亦声明不自动恢复，需人工按账本处理）。
- 真实模型/网络/凭据/官方计费/供应商限额、Linux/Windows/其它 Node 版本、真实并发多进程锁场景未验证（任务 non-goal 或环境限制）。
- builder 首次被 120s 工具上限中断的运行无完整日志/退出码，本席无法复核其残留进程检查；仅能读回其最终日志。
- 席位/模型血缘不能由本地台账核对：`node src/cli.ts runs --task=PF-STAGE-AUD-05 --role=auditor --json` total=0，invalid=0（`extra-checks.txt`）；交 lead/人工复核。

## 6. 独立性记录（摘要，回执内有完整版）

- 审计开工：主仓 HEAD `74c5fea7a7e463a6709641a071da65b4b5b0f2bd`（冻结本审计 task/book 的 setup 提交，父 `773b8f6`），`git status --porcelain -uall` 为空；被审 worktree HEAD `d5895a46…`、status 空。
- 写入仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-05/**`；结束时主仓其它路径无改动/无 untracked；被审 worktree 仍 clean。未 commit/push/gate/checkout/reset/stash。
- 可证的独立性：本席是 lead 派工的 DSH 子会话，被审交付在派工时已完成；所有结论来自本席执行的只读 git/Node/测试命令与读回。不能证者：模型/会话血缘（`runs` total=0）、owner 字段为自述。