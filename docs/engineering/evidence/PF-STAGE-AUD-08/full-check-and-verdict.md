# PF-STAGE-AUD-08 · C5 全量检查复核、未验证与单包三选一裁决

被审回执 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md` 实读：`status: DONE`、`owner: builder-eval-harness-01`、`last_verified: 2026-12-23`、`verified_against: 80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`（I）、`## 未验证` = 无。`DONE` 只是 builder 自报，不是审计通过。

## 1. /tmp 外部日志只读读回（不在 D 的 diff；`git diff` 13 路径无日志）

| 日志 | 字节 | mtime (2026-12-23) | SHA-256 | 关键结果 |
|---|---|---|---|---|
| `/tmp/pf-targeted-tests.out` | 4318 | 04:10:21 | `7b16a82b2655aadcacc9559349341f5a1ee932cacd7c4eca68a859e687d14d7d` | tests 37 / pass 37 / fail 0 / duration_ms 115790.972333 / `EXIT=0` |
| `/tmp/pf-full-check.out`（失败） | 324293 | 04:15:01 | `53b76d1a7fcd249e19ca5841645c8b3bc8941664e369fccb8bb31adcb692c5f7` | tests 2355 / pass 2328 / fail 27 / duration_ms 275116.634083 / 52 行 ENOSPC / `FULL_EXIT=1` |
| `/tmp/pf-full-check2.out`（成功） | 292886 | 04:21:27 | `7b628145255223858c95babf33a25f909218758d6509f22d0f0e44c8fb08bb2f` | tests 2355 / pass 2355 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 284536.782417 / `FULL_EXIT=0` |

我用 `ls/stat/wc/sha256sum(head/tail)/grep` 独立读回（原始 `auditor08-logs.txt`）；三个文件的字节数、SHA-256、行数与 lead 告知/被审 C5 一致。成功日志含新增测试题名（`prepare creates 8 fixed clean clones`、`complete SSE usage is metered per request`、`both tools expose help/usage` 各 1 次），失败日志同样含新增测试名。

## 2. 日志绑定与限制（不猜补）

- 三份日志均**无 commit OID**（`grep -Ec '79bcb301|80ab33f2|4c6d5048'` = 0）、无显式 cwd 头、无完整命令行头（只有 npm script 头 `> project-flow@0.1.0 check` / `> npm run typecheck && npm test`）；输出文件名与 `EXIT=`/`FULL_EXIT=` 行是 builder 追加的。测试 stdout 里偶然出现 `/Applications/...` 绝对路径（失败日志 62 处、成功日志 4 处，是 fixture 输出），不构成运行 cwd 绑定。
- 时间旁证：三日志 mtime 04:10–04:21 早于 I（2026-12-23 04:23:11 +0800）与 D（04:23:15 +0800）；与“先测后提交”一致，但不含 commit 绑定。
- lead 明确未另跑全量；本席也不重跑 `npm run check`（任务非目标；未并发全量）。因此全量 **未由本席或 lead 独立复跑**；只读核对 builder 日志与自报。

## 3. ENOSPC 失败与因果的证据强度

- 失败日志确实含：52 处 `ENOSPC`、27 fail，错误发生在 `/var/folders/p8/dbnt7h452y1cptrwhmmyxl700000gn/T/` 下 `mkdtemp`（路径族：`pf-run-evidence-XXXXXX` 9 次、`pf-matrix-run-XXXXXX` 2 次，`sc-*` 等约 41 次）；`FULL_EXIT=1`。
- 失败日志**没有** `pf-matrix-probe` 字样（grep 0），没有 5.2G 容量数字，也不能证明是哪些进程/目录占满临时卷；`pf-matrix-probe-*` 目录现在不存在（ls: No such file），当前无 `node --test`/`npm run check` 进程。
- builder 自报“本次会话自建 `/var/folders/.../T/pf-matrix-probe-*` 等探针目录占满（约 5.2G），只清本次自建目录、源码/测试零改动、无残留进程后独占重跑 exit 0”——日志只支持 ENOSPC 在系统临时卷 `mkdtemp` 的失败事实，**该因果与清理过程未被本席独立验证**（记录为未验证/人工复核，不据自报接受因果）。
- 可核部分：S7→D 相对基线只新增 13 文件，未改任何既有测试/脚本/源码/配置（`auditor08-diff.txt` + `auditor08-scope.txt`），故不存在对基线测试/断言的弱化；成功日志为新增测试等 2355 项全绿；取证前后 worktree/main clean。
- builder C4/C5 自报的历史红→绿（typecheck TS2339/TS6133、rate 断言失败、global-cap 错误码期望）不可复现（中间状态已不存在），本席只确认当前树全绿（113333.463167 ms，37/37）；历史红绿仅按被审证据记录，不记为已独立复现。

## 4. 未验证 / 人工复核（结论仍为 ACCEPTED 的理由）

- 全量 `npm run check` 未由本席重跑；成功/失败日志无 commit OID 与 cwd 绑定；全量 2355/2355 的归属仅 builder 自报 + 日志内容/时间旁证。此条是任务 C5 明确允许的只读核对方式，不构成实现缺陷。
- 真实 D2 多题执行、真实模型/网络/DSH 宿主/provider/session/凭据、官方账单、完整 E1/B4/E3/E4 均未验证且属单包范围之外（被审回执也明确未执行）。
- builder 关于 ENOSPC 的临时目录清理/约 5.2G/独占复跑过程不能由日志或当前状态独立回溯；请 lead 如接受单包结论时确认该证据强度可接受。
- 模型/会话血缘与执行者身份不能由本地台账证明；可作为独立性的只有 lead 派工 + 不同 owner + 只读边界与写集。

## 5. 单包三选一裁决

**ACCEPTED ——** 仅审 `PF-TOKEN-02-EVAL-HARNESS-01` 单包（离线实现 + 假上游/假 executor 自测）：C1–C6 均 met；链/树/字节/canonical 一致；13 路径全 allowed、无 forbidden/越界/新依赖；被审 check-return 实跑 exit 0（errors 0/warnings 0）；本席实跑 37/37、typecheck、docs:check 全 exit 0；被审 C1–C6 有证据；无 P0/P1/P2 验收缺陷。全量与 ENOSPC 因果仅只读核对 builder 日志（见上），不影响单包结论。

- 被审包结论：**ACCEPTED**（审计建议，最终由 lead 裁定）；被审 builder 回执仍是 DONE，未改写。
- 本结论**不认证**真实 D2 多题执行、真实模型/网络/DSH 宿主/provider/session/凭据、官方账单、完整 E1/B4/E3/E4。

## 6. 输出节覆盖

- 被审回执：output_schema 十节（一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现）+ `## 派单预算` 共 11 个 H2 节全部存在且有内容（grep 确认）。
- 本审计回执：按本审计 task output_schema 的 14 个固定节（Review conclusion、一句话结果、逐条判据结论、变更文件、验证证据、Findings、派单预算、未验证、自决记录、需要人工复核、经验系统交付检查、本次发现、需要决定、独立性记录）撰写。

结论：C5 met；单包 **ACCEPTED**。