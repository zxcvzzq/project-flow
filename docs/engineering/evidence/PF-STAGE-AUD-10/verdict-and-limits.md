# PF-STAGE-AUD-10 · C5 证据 · 全量检查复核、未验证、单包三选一与独立性

## 单包结论（仅 PF-RUN-BUDGET-02 / E1-C managed 预算闸离线实现）

**ACCEPTED** —— 固定链 S9=`735161787ad170bc553649532a9416cc30f68cb3`→I=`33c03b34e08f0e08132104f1371d6a1d1b21b284`→D=`695edb7ad6a2c87bb5071fa62169a48adf57a406` 的 OID/tree/父链/祖先/worktree clean/回执 `verified_against=I` 均独立复算一致；task/book 字节相同且 canonical `8b5d4c3433a2d23e54e056766f1b6b21d322ee68acdf0bd07860a91a43882513`=声明（seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-02/v1、无 waiver）；21 路径（16A+5M，4766+/55-）全 allowed、forbidden 0、受保护文件无 diff；本席实跑被审 check-return exit 0（errors 0/warnings 0）、task validate exit 0、`git diff --check` exit 0；本席实跑三文件 74/74 pass（exit 0，29471.61 ms，新文件 24 个标题全 ✔）、typecheck exit 0、docs:check exit 0；逐条抽验 C1–C6 为 met。无 P0/P1/P2 验收缺陷。

本审计仅审这一包：**不认证整项 E1 已收口**，不重审 B1/B2/B3 或 D2/B4；B4 收口由 lead 裁量。被审回执 `status=DONE_WITH_UNVERIFIED` 不被当作审计通过；本结论只表示单包交付与判据一致，未验证项见下。

## 全量检查复核（只读，未由本席/lead 重跑）

- builder 自报与已提交日志：`full-check.log`（sha256 `ab86e554…`，2422 行）尾 `ℹ tests 2380 / pass 2380 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 289644.363917 / EXIT=0`；`$ npm run check` 开头。回执与 C5.md 写 duration 289644.36、wall 291s 一致。
- 可确认到什么程度：日志可读、未见失败标记、EXIT=0 与摘要齐全；但日志不含 cwd/commit 绑定，也无第一次 120s 中断运行的原始记录（中断与“确认无残留后独占重跑”仅见 C5.md L30 与回执自报）。因此全量结果只能记为 **builder 自报 + 已提交日志**，不是本席或 lead 的独立重跑。
- `targeted-tests.log` 74/74、duration 29367.86325（回执写 29367.86）；`typecheck.log`/`docs-check.log` exit 0（各含 `EXIT=0`）。本席重跑结果与之一致（duration 29471.61 ms 为本次时长，仅记录差异）。
- 本席未运行 `npm run check`（非本审计必做，OP-008）；未避免并发，因为未启动任何全量/长任务。

## 未验证（保留，不写成 met）

- 全量 `npm run check` 未由本席或 lead 独立重跑；只读 builder 自报与日志（无 cwd/commit 绑定；第一次 120s 中断无原始日志）。需 lead 若要求独立确认时在 worktree 独占重跑。
- 外部硬杀（SIGKILL/断电）发生在 reserve 后、显式 recover/cancel/stop 之前：未结 active 不会自动恢复；后续 recover 仅在观察到进程已死时按 incomplete 结算，否则 gate 以 `ACTIVE_REQUEST_EXISTS` 冲突。未做真实硬杀自动化验证，未声称崩溃自动恢复。
- `exceeded=true` 的结算分支：managed 的 incomplete settle 不自然返回 exceeded=true；代码在 `settleAttemptBudget` 检测并 park（`budget_exceeded:BUDGET_EXCEEDED`），但本包只有已 exceeded 账本拒绝 reserve（EXCEEDED）的用例，未做 incomplete settle 返回 exceeded=true 的运行时注入。
- 并发/锁竞争（gate `LOCK_*`/`LIMIT*`）未做 CLI 级故障注入，只复用 gate 既有错误经 ManagedBudgetError/park 透传的代码路径。
- 真实模型/网络/凭据/官方计费/真实预算批准/provider/外部宿主未执行（non-goal）；`charged` 仅为 local-only 最坏保守记账，不代表真实用量或官方账单。
- 仅当前 macOS（Darwin 27.2.0 arm64）+ Node v24.14.1 + npm 11.11.0；未在 Linux/Windows 或其他 Node 版本复跑。
- gate、独立复核、合并未由 builder 或本席执行（本审计不等于 gate/合并）；独立审计的结论由 lead 裁定。

## Findings

无（未发现 P0/P1/P2 验收缺陷）。

非阻断观察（不计 Finding，供 lead 参考）：
- `flow help` 的静态 run/job 描述段（help.log 第 81–100 行附近）未新增预算说明；新预算说明在 `RUN_USAGE`/`JOB_USAGE`（`flow run`/`flow job` 无参数或参数错时 stderr、exit 2 的 usage；help.log 顶部 usage 摘要第 9–11 行已含 flags）。C1 的“更新 CLI help/usage”以 usage 文本更新满足。
- 审计期间证据目录出现一组非本席创建的 `aud10-*` 文件（详见 `scope-and-boundaries.md` 与下），内容与本席独立结果一致；来源需 lead 复核。

## 独立性记录

- 本席为 lead 派工的 DSH 子会话 `auditor-stage-10`（独立只读 auditor），未参与 PF-RUN-BUDGET-02 的起草/实现/提交，未修改被审源码/测试/证据/回执、被审 worktree 或 main 其它路径；仅写 `docs/engineering/evidence/PF-STAGE-AUD-10/**` 与 `docs/engineering/tasks/交付-PF-STAGE-AUD-10.md`；未 commit/push/gate；未发真实模型/网络请求。无利益冲突需豁免。
- 本席自己取数：被审 check-return/task validate/diff-check/定向测试/typecheck/docs:check/独立红复现/字节与 canonical 复算的原始输出与退出码均在 `PF-STAGE-AUD-10/` 下（`aud10-*` 中本席命名的一组：`aud10-canonical.*`、`aud10-scope.mjs`/`aud10-scope-summary.*`、`aud10-check-return.*`、`aud10-task-validate.*`、`aud10-diff-check.*`、`aud10-targeted-tests.*`、`aud10-typecheck.*`、`aud10-docs-check.*`、`aud10-red-s9.*`、`aud10-env-own.txt`、`aud10-run-usage.*`、`aud10-job-usage.*`）。
- 并发写入观察：`aud10-env.txt`、`aud10-head.txt`、`aud10-scope.txt/.exit/.stderr`、`aud10-check-return-audited.*`、`aud10-task-validate-audited.*`、`aud10-diff-name-status.txt`、`aud10-diff-stat.txt`、`aud10-diff-check.out`、`aud10-typecheck.out/.err`、`aud10-docs-check.out/.err`、`aud10-targeted-tests.out/.err`、`aud10-worktree-status-after.txt` 非本席创建（mtime 06:10–06:12），内容与本席独立结果一致。本席未删除，按 CR-12 一并列入变更文件，请 lead 复核来源。
- 本席实际执行但非必须：`node src/cli.ts run`/`job`（无参数）仅打印 usage 到 stderr 并 exit 2，无副作用；独立红复现在 `/tmp` 的 `git archive S9` 副本 + 新测试文件，跑完已删除，不写仓库。
