# PF-STAGE-AUD-07 · C5 — 全量检查复核、未验证与单包三选一裁决

## 1. 被审回执自报（读回，不照抄为已验证）

`交付-PF-RUN-CONTINUE-02.md` 第 47 行 / `C5.md` 第 14 行：builder 自报 final 上独占 `npm run check` exit 0；`tests 2318 / pass 2318 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 287236.866542`；C5 记首次前台调用被父工具 120s 窗口中断，用 `pgrep` 确认无残留后以 background job 独占重跑。最终 frontmatter 实读：`status: DONE`（L4）、`owner: builder-run-continue-02`（L5）、`verified_against: 762f431c0d57eac77df7a06487720c392cd44c24`（L7，I）、`## 未验证`（L51–53）=“无”。这些是 builder 声明，不是本席重跑结果，也不等于审计通过。

## 2. 外部日志独立读回（只读；原始输出 `auditor07-logs.txt`）

| 文件 | 字节 | mtime | SHA-256 | tail 关键行 | 归属 |
|---|---|---|---|---|---|
| `/tmp/rc-full-check.out` | 288241 | 12-23 03:01 | `4f857a715961d9907c0724c87746af880051b7d7d7b41635c114bcdf88be6cd4` | `tests 2318 / pass 2318 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 287236.866542 / FULL_CHECK_EXIT=0` | builder 自跑 |
| `/tmp/rc-targeted.out` | 22202 | 12-23 03:02 | `a8de8ff5face67a5bdbff4630302ef54ee408093bf08ff10d228a14180f0828c` | `tests 227 / pass 227 / fail 0 / duration_ms 34089.59625` | builder 定向 |
| `/tmp/rc-green.out` | 3933 | 12-23 03:02 | `0e3c995c6c6c5f4f2ef7ef9d28a886fce574caba33f9fbfc719506a219a3c048` | `tests 40 / pass 40 / fail 0 / duration_ms 15100.175417` | builder 新增 40 项 |
| `/tmp/pf-lead-recheck-pf-run-continue-02.log` | 288278 | 12-23 03:08 | `7c8ce60c99c395d901a2728a7824d42053977882a093a32b509a1355cb5e883d` | `tests 2318 / pass 2318 / fail 0 / duration_ms 285792.812792`（日志本身无 exit 行） | lead 另跑（lead 告知） |
| `/tmp/pf-lead-recheck-pf-run-continue-02.exit` | 2 | 12-23 03:08 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` | `xxd`: `30 0a`（内容 `0\n`） | lead 另跑退出文件 |

- 所有字节/SHA-256 与任务书“起草时”数值一致（5/5）。本席另用 `ls -l`、`wc -c`、`shasum -a 256`、`tail`、`head`、`xxd` 独立读回。
- builder 全量日志开头是 npm 命令头 `> project-flow@0.1.0 check` / `> npm run typecheck && npm test`；`package.json` 的 `check` = `npm run typecheck && npm test`，`test` = `node --test tests/*.test.ts`。日志尾有追加的 `FULL_CHECK_EXIT=0`。
- lead 日志内容与 builder 日志同形（同为 2318/2318、fail 0），但 duration 不同；其退出码只在同前缀 `.exit` 文件（内容 `0\n`），日志内无 exit 标记。

## 3. 绑定与归属限制（不猜补）

- **builder 全量日志**：含 npm 命令头与显式 `FULL_CHECK_EXIT=0`；不含 commit OID、工作树路径、环境变量、Node 版本或运行开始时间。时间绑定仅文件 mtime（03:01）。相关 git 提交时间：I=`2026-12-23 03:01:44 +0800`，D=`03:03:34 +0800`；mtime 与 I 时点接近只是旁证，不能从日志本身证明运行于 D 的精确 tree。D 相对 I 只新增 7 个文档（C1–C6+回执，无 src/tests，见 chain/scope 证据），因此“源码/测试范围”与 I 的 tree 相同；但日志的 commit 绑定仍未独立成立。
- **lead 另跑日志/exit**：无日志内 commit/env/时间/exit 绑定；`.exit` 是独立文件；“在 D 的 clean worktree 独占重跑”的归属来自 lead 告知（本席未观察到进程历史），不能仅凭该日志证明 tree 与独占性。
- builder 自述“首次前台调用被 120s 窗口中断、无残留后 background 独占重跑”的进程历史：本席无法回溯验证；日志只能证明最终结果文本。
- **本席未重跑 `npm run check`**（任务非目标；按 OP-008 不并发全量）。本席实跑了 40 项新增、六文件 227 项、typecheck、docs:check（见 criterion-evidence.md）；40/227 的结果与 builder `/tmp/rc-green.out`、`/tmp/rc-targeted.out` 的 `tests/pass/fail` 一致（但本席 own duration_ms 分别为 14847.685209、33806.104125）。

## 4. I→D 差异与全量观察的源码范围

`git diff --name-status --no-renames I..D`：仅 7 个 A 路径（C1–C6 六份证据 + 交付回执），191 insertions，无 `src`/`tests` 变更（`auditor07-commands.txt` 第 64–80 行）。因此 D 的源码/测试相对 I 无变化，全量日志观察的源码范围可对应到 D 的 src/tests（以日志确实产生于该仓库状态为前提）。

## 5. 单包裁决（三选一）

**ACCEPTED** —— 仅审 `PF-RUN-CONTINUE-02` 单包（E1-B3：前台 `flow run` 的 run-continue 离线判定接线）。

- 本席对 PF-RUN-CONTINUE-02 的 C1–C6 逐条抽验均 met（1×6 核对表见 criterion-evidence.md）：链/树/字节/canonical 一致；实际 diff 10/10 全在 allowed、无 forbidden/新依赖；被审 check-return 实跑 exit 0（errors 0 / warnings 0）；回执十节齐全、frontmatter 与 `verified_against=I` 正确、变更文件 9 条与 diff 一致；新增 40/40、定向 227/227、typecheck、docs:check 均 exit 0。
- 本审计的 C1–C5 逐条：C1 met、C2 met、C3 met、C4 met、C5 met（见各证据文件）。无 P0/P1/P2 验收缺陷。
- **本结论不认证**：run-continue 实际同 session 续写、B3 之后的真实模型/网络/宿主/provider、预算/证据/managed 组合、B4、完整 E1；也未验证真实 provider/session、真实预算/计费。
- 本席仅提出审计建议，最终验收由 lead 裁定；未改写被审回执（仍为 builder 的 `status: DONE`）。

## 6. 未验证（如实保留）

- 本席未重跑全量 `npm run check`；仅只读核对 builder 自报与 /tmp 日志、lead 告知的另跑日志/退出文件（见上）。
- builder 全量日志缺 commit/env/时间绑定（仅 mtime 旁证）；lead 日志缺日志内 commit/env/exit（退出在独立 .exit）；两次历史运行是否真正独占/无并发不可独立回溯。
- builder 的“基线快照先红 40 tests / 2 pass / 38 fail”历史（C5.md）未由本席复现（快照已删）；本席只复现了当前树 40/40 绿。
- 真实模型/网络/宿主/provider/session、真实预算/计费、managed/证据/预算组合、B4、完整 E1 不在本单包范围；模型/会话血缘、执行者身份不能由本地台账证明，交人工复核。
- 独立性仅能证到“lead 派工的独立 DSH 子会话 + 不同 owner + 只读写集”；不能证明模型/会话血缘或进程历史。

## 7. 独立性记录摘要

- 开工时主仓 HEAD=`8be4c312e79440c928761ebb4a079998509b4aae`、`git status --porcelain -uall` 为空；被审 worktree HEAD=D 且 clean，结束时仍 clean。
- 本席写集仅 `docs/engineering/evidence/PF-STAGE-AUD-07/**` 与 `docs/engineering/tasks/交付-PF-STAGE-AUD-07.md`；未改被审内容/main tracked/配置/账本；未 commit/push/gate/checkout/reset/stash/安装依赖。
- 取证期间同证据目录出现 21 个来源未确认的 `raw-*` / `.tmp-*`（非本席命令产生，可能是其它进程/实例）；本席未删改、不引用为自身取证结论。本席自身证据是 5 份 md + `auditor07-*` 原始输出。