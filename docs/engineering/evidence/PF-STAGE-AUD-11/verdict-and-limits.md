# PF-STAGE-AUD-11 · C5 证据 · 全量检查复核、未验证、单包三选一与独立性

审计席：DSH 子会话 `auditor-stage-11`。日期：2026-12-23。
本文件记录被审 `C5.md`/`C6.md` 与已提交/外部日志的只读读回结果、本审计的未验证与最终单包结论。

## 1. 被审已提交日志（D 字节，只读读回；`aud11-log-inventory.txt`）

| 文件（`docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/`） | bytes | sha256 | 关键内容 |
|---|---|---|---|
| `new-combined-tests.log` | 3569 | `262f2d9c0e07fcb168aaad839051ecb91f572cfb7a09bb5c0589d43d1f39fd6f` | tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 16298.166666 / `NEW_TEST_EXIT=0` |
| `targeted-tests.log` | 21809 | `4eb78c49eaf588bd08368a45915cd7f2065be7b2de55c5ba3fd726822c369041` | tests 213 / pass 213 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 36063.782708 / `TARGETED_EXIT=0` |
| `typecheck.log` | 85 | `c5f985eb295a46f66fe2506a38fdef4a3b33a69529e92b4ef30ff6a25b9070e8` | `npm run typecheck` → `TYPECHECK_EXIT=0` |
| `docs-check.log` | 160 | `cc913676f0fbc90532257ede496aad2e723da01af8b8a7ab412fc98f0962a494` | `npm run docs:check` → `文档校验通过（启动包 v4.6，工具 0.1.0）。` / `DOCS_CHECK_EXIT=0` |
| `task-validate.log` | 278 | `d3d8d50904a350221ee5bdb32626481a69260c997db020b73c9a2c15f0633263` | task validate `ok:true`、`errors:[]`、`warnings:[]` |
| `full-check-summary.log` | 442 | `12f4bde99b85c9df5900d78c0efa53fbb18b830bdeedaa61774531a43a3966fe` | `$ npm run check # single exclusive run, OP-008`；tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 306265.806792 / `FULL_EXIT=0`；note 记首次 120s 窗口截断非结论 |
| `red-before-green.log` | 2066 | `87139fc1fdcf5ad5f02dcdc2de094893b903d582c4caa7d26b16a407a04e582c` | RED 头 + **14 个**失败用例名 + `RED_EXIT=1` + GREEN 摘要 213/213（duration_ms 36063.782708）+ 单文件 GREEN 30/30、exit 0（duration_ms 19723.589083） |

读回结论：上述数值与 `C5.md`、被审回执 `## 验证证据` 中申明的数值逐项一致（213/213、30/30、2410/2410、typecheck/docs:check exit 0）。`full-check-summary.log` 是 builder 手写摘要，不是原始全量输出；原始全量输出只在 `/tmp`。

## 2. `/tmp` 外部日志（只读读回；`aud11-external-red-analysis.txt`）

| 文件 | bytes | sha256 | 读回内容 |
|---|---|---|---|
| `/tmp/pf-run-budget-evidence-01-red-before.log` | 55538 | `f7bbcfc0cf0e8dff1ddad7bd04e6f87f899469884ae98e0ed0f2df959b98b0b7` | **含总结**：`ℹ tests 30` / `ℹ pass 6` / `ℹ fail 24` / `cancelled 0` / `skipped 0` / `todo 0` / `duration_ms 11549.303417`；24 个唯一失败 `✖ C…` 名；无 cwd/commit/完整命令/显式 exit 行 |
| `/tmp/pf-run-budget-evidence-01-full-check.log` | 162944 | `d341aaebe7a277fc75819fe561133d88b8c8eff00e283f6fad3eab038148746c` | 120s 窗口截断：tests 1205 / pass 1134 / fail 0 / cancelled 71 / skipped 0 / todo 0 / duration_ms 119002.836083；**不是结论**（builder 回执也未把它当结论） |
| `/tmp/pf-run-budget-evidence-01-full-check-2.log` | 298997 | `ebcc3b2fdcef987cab084b571f3923be3c92ef3fbc7952204d8b2115c2f6e995` | tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 306265.806792；第 2451 行 `FULL_EXIT=0`；无 cwd/commit/完整命令头 |
| `/tmp/pf-run-budget-evidence-01-check-return.log` | 80 | `97f8a0e219531420c965a64a31b5be3cfd0d6634334e2474e3f12e8cb47c3236` | 1 行 `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；无显式 exit 行 |

关键核对：
- 回执/C5 所称红侧 `30 tests / 6 pass / 24 fail / duration_ms 11549.303417` 在外部 `/tmp/...red-before.log` 中**确实存在**（第 31–38 行）；但该总结**不在**已提交的 `red-before-green.log` 中。
- 已提交 `red-before-green.log` 列出的 14 个失败名全部是外部 red 日志 24 个唯一失败名的子集；其余 10 个失败名（spawn exception / seal failure / settle error / exceeded / receipt validation / JSON+human / known tokens / non-tokens / partial usage / sibling coexistence）只出现在外部 red 日志，未出现在提交摘要。该文件自称“RED … 14 个失败名”，未声明“全部失败名”，故按“提交摘要为节选”记录，不夸大为完整列表。
- 绑定限制：四个 `/tmp` 日志均无 cwd/commit/完整命令头（grep 计数 0）；外部 red 日志无显式退出码行（退出 1 由 `ℹ fail 24` 与提交摘要 `RED_EXIT=1` 推知）；外部 full-check-2 有 `FULL_EXIT=0` 追加行但无 cwd/commit；外部 check-return 仅 1 行 JSON、无退出码。本席**不能**从日志本身确认这些命令在被审 worktree/D 上执行，只能确认内容/摘要与申明一致；不在事实中补写绑定。
- 已提交 `full-check-summary.log` 与外部 full-check-2 的摘要数值一致（2410/2410/306265.806792），但已提交件为手写摘要、原始输出未入库。

## 3. 本席独立实跑与 builder 日志的区分

本席未重跑 `npm run check`（非本审计 C5 必做；避免与并行会话/OP-008 冲突）。本席独立实跑：新测试 30/30、六文件定向 213/213、`npm run typecheck`、`npm run docs:check`（均 exit 0；见 `criterion-evidence.md` §0 与 `aud11-own-runs.txt`）。builder 自报的完整 2410/2410 与本席重跑分开记录，不把 builder DONE 或 C1–C6“通过”当作本席结论。

## 4. 被审回执 `## 未验证` 判断

- 实值：`## 未验证` = `无`（被审回执 L67–L69）。
- 本席判断：在本包判据范围内可成立——C1–C6 所需命令均有 builder 自报的已提交/外部日志，且本席独立重跑新测试、六文件定向、typecheck、docs:check 全部通过。但证据绑定限制（外部日志无 cwd/commit；提交全量为手写摘要）与“本席未独立重跑全量 2410”属于**本审计的未验证项**（见 §5），不改写被审回执的实值，也不构成被审回执的虚假陈述。

## 5. 本审计 `## 未验证`（如实列出）

- 全量 `npm run check` 2410/2410 未由本席或 lead 独立重跑；只读 builder 的已提交摘要与 `/tmp` 外部 full-check-2 日志，二者均无 cwd/commit 绑定；如需独立确认由 lead 在被审 worktree 独占重跑。
- 红侧原始日志 `/tmp/pf-run-budget-evidence-01-red-before.log` 无 cwd/commit/命令/显式 exit 绑定；已提交 `red-before-green.log` 仅列 24 个失败名中的 14 个、且不含 30/6/24 汇总（该汇总只在外部日志）；本席未在 S10 的 `/tmp` 副本上独立重跑红侧。
- builder 所称“首次被 120s 截断后确认无残留 node --test 进程再独占重跑”、OP-008 独占性、`/bin/ps` 限制未复现等过程性陈述，没有可复核的进程/环境证据，本席未验证（仅记录日志表征）。
- 真实模型/网络/凭据/官方账单/真实预算批准/provider/served-model/外部宿主未执行；`charged` 为 local-only 记账，不代表真实费用。
- 未认证整项 E1 已收口，未重审 B1/B2/E1-C，未验证 D2/B4 或其它包；普通 fake 证据的 `classification=unknown` 未被当作 success。
- 仅 macOS（Darwin arm64）+ Node v24.14.1 + npm 11.11.0；未在 Linux/Windows 或其它 Node 版本复跑。
- 本审计不运行 gate、不 commit/push/merge；是否接受与 further gate 由 lead 裁量。

## 6. 单包结论（Review conclusion 首行）

ACCEPTED —— 本审计仅审 `PF-RUN-BUDGET-EVIDENCE-01` 单包（E1-D 前台 `flow run` 显式预算闸×run-evidence 组合，离线片）：S10→I→D 链/tree/父链、S10 为 main 祖先且 D 未并入 main、worktree clean、task/book S10=D 字节与 canonical `ab18b891…`=声明（seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-EVIDENCE-01/v1、无 waiver）全部独立复算一致；19 路径（4 M + 15 A、1769+/46−）全在 allowed、forbidden 0、受保护 core/账本/旧证据/配置无 diff；`git diff --check S10` exit 0、task validate exit 0、被审 `check-return` exit 0（ok:true/errors 0/warnings 0/findings []）；本席实跑新测试 30/30、六文件定向 213/213、typecheck/docs:check 均 exit 0；逐条抽验被审 C1–C6 为 met，reserve→begin→queue/start→spawn→settle→seal 同一 attempt 顺序、begin-after-reserve worst-case settle、attempt1/no fallback、settle error/exceeded 仍恰 seal 一次、unknown→ok=false/exit 1、双摘要与核心未改均有代码/测试/日志证据。无 P0/P1/P2 验收缺陷；未验证项（全量 2410 未由本席重跑、外部日志无 cwd/commit 绑定等）不影响本单包结论。本审计不认证整项 E1 已收口，不认证真实模型/网络/凭据/官方账单/真实预算批准/provider/外部宿主、B4 或其它包。

## 7. Findings

无 P0/P1/P2 验收缺陷。以下为证据强度/边界限制（非阻断）：
- P2（信息，非缺陷）：已提交 `red-before-green.log` 只列 24 个红侧失败名中的 14 个且不含 30/6/24 汇总；该汇总仅在 `/tmp/pf-run-budget-evidence-01-red-before.log`（无 cwd/commit/exit 绑定）。建议后续把完整红侧原始输出或带 cwd/commit/exit 的摘要入库。
- P2（信息，非缺陷）：已提交 `full-check-summary.log` 是手写摘要，原始 2410 输出仅在 `/tmp/pf-run-budget-evidence-01-full-check-2.log`（有 `FULL_EXIT=0`，无 cwd/commit）。建议后续日志首部记录 cwd/commit/命令/退出码。

## 8. 经验系统交付检查

- adopted OP-012：按 `reserve→begin` 顺序与 begin-after-reserve 失败测试（0555 evidence root 触发 begin 失败，ledger 放 clone 外）核验 `run.ts:1056-1098,1212-1218,1653-1677` 与测试 `:727-768`；未改实现。
- adopted OP-009：核验 settle 先于 seal、seal 恰一次且失败不重试（`sealEvidenceAttempted`）、manifest 回归（测试 `:564-668,978-1011`）。
- adopted OP-008：本席未并发重跑全量；只读 builder 独占重跑日志并如实记录绑定/截断限制，不把截断输出当结论。
- not adopted：OP-006、OP-010、OP-011、OP-003、OP-005、L-001（审计只读边界；对应机制/实现不在本审计动作内）。
- new：无新增（本审计未提出新经验条目；`## 本次发现` 写“无新增”）。

## 9. 独立性记录

- 本审计由 root agent `lead` 派工的 DSH 子会话 `auditor-stage-11` 执行；角色=auditor，只读；未参与 `PF-RUN-BUDGET-EVIDENCE-01` 的实现、起草、自证或提交。
- 所有结论来自本席独立执行的只读 git/Node 命令与对最终字节（D）的读回；未接受 builder 的 DONE/C1–C6“通过”作为审计结论。
- 本席唯一写入在 `docs/engineering/tasks/交付-PF-STAGE-AUD-11.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-11/**`；未修改被审内容、未 commit/push/gate。无利益冲突。
