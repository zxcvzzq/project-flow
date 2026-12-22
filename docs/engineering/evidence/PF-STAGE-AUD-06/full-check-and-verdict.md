# C5 证据 — 全量检查复核、未验证与单包裁决

## 1. 三种来源严格分开

| 来源 | 证据 | 结果 | 本席如何对待 |
|---|---|---|---|
| builder 自报 | 被审回执 :56 与 C5.md:11 | builder 自报独占 npm run check exit 0；tests/pass 2278、fail/cancelled/skipped/todo 0、duration_ms 275913.060375；先一次 120s 截断的 /tmp/pf-b2-fullcheck.log 不是完整结果 | 只读核对日志；不是审计席实跑；builder 的 exit 0 不能再由日志本身证明 |
| builder 外部日志 | /tmp/pf-b2-fullcheck2.log，不在 D 13 路径 | 284371 B、2318 行、SHA-256 24384ac8aa9dd5033b3c3602e51ec75010c415bb9946e4361081257136092c15；summary 2278/2278、所有失败计数 0、duration_ms 275913.060375，与回执一致 | 只读 ls/wc/sha256/head/tail/全文摘要；无显式 exit/env/commit 绑定；不能把其写成“本席已独立取得退出码” |
| lead 独立代跑 | /tmp/pf-lead-recheck-pf-run-evidence-02.log 284394 B、SHA f838a80a030a8632d07613672e05d77d24e2762ed82d244914bfcfd1c639edcc；.exit 2 B、内容为 0 加 LF（0x30 0x0a）、SHA 9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa | summary 2278/2278、fail 0、duration_ms 289089.558542，末尾 DONE 02:21:05；独立 exit marker 内容 0 | 只在审计时根据 lead 消息与文件读回记录，标为 lead 代跑，非 builder 自跑、非本席实跑；日志内无 commit/env 绑定 |

原始读回见 log-inspection.txt（脚本 inspect-logs.mjs，exit 0）；mtime：builder 2026-12-23 02:14:07 +08、lead 02:21:05 +08
（stat 读回，系统时区 Asia/Shanghai）；SHA 与 mtime 只作文件事实，不解释为 commit 绑定。

### 日志绑定限制（保留负结果）

- builder fullcheck2 头部只有 > project-flow@0.1.0 check、> npm run typecheck && npm test，尾部是 node:test 汇总；没有显式 exit=N 行、环境变量、Node 版本、时间戳或 commit/HEAD 的独立绑定。全文出现的零散 hex/时间戳来自测试 JSON 输出，不是提交/运行时间绑定。builder 回执报告 exit 0，本席不能从该日志单独证明 exit 0。
- builder targeted /tmp/pf-b2-targeted-final.log：14718 B、154 行、SHA 34ac870962a4c44fe5c5f359062e69358c47d4b1aa2401c9356d0f7c2f3cde31、145/145、duration_ms 30862.787458；typecheck /tmp/pf-b2-typecheck-final.log：48 B、SHA a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024，内容仅两行 npm/tsc 头；两日志均无 exit/commit/env；退出码仅见 builder 回执。本席另实跑得到 32/32、145/145、typecheck 0、docs:check 0，见 criterion-evidence.md。
- lead 日志有独立 .exit 文件内容为 0 加 LF（0x30 0x0a），比 builder 多 exit 证据；仍无日志内 commit/env 绑定，且“lead 独占代跑”的 provenance 来自 lead 消息，不是本席观察到的进程历史。两次运行的历史独占/无并发无法从日志反证，按 OP-008 仅记录。
- /tmp/pf-b2-fullcheck.log：156799 B、SHA f2eb3ce2c97f7bbf2a54a5865b7438af6a29cb9364b993735b62180abc93d963，摘要 tests 1151/pass 1083/fail 0/cancelled 68（截断/pending 现象，不能作为完整结果），被审 C5 已如实不把它当成功依据。

## 2. 全量观察的源码范围

git -c core.quotePath=false diff --name-status --no-renames I..D exit 0：
仅 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md…C6.md 与 docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md 7 路径（全 A）；
无 src/、tests/ 变更。故 D 的全量检查若覆盖 D 树，其 product/test 源码与 I 相同；I→D 只补证据/回执。
本席未重跑 npm run check（按任务非目标、OP-008 独占与不并发）；不把 builder/lead 的全量结果写成审计席重跑。

## 3. 单包裁决

**ACCEPTED —— 本审计仅审 PF-RUN-EVIDENCE-02 单包（E1-B2 首片：前台 flow run 的 run-evidence 接线）**：
C1–C6 经本席只读抽验 met；本席实跑被审 check-return exit 0（0 errors / 0 warnings）、新增 32/32、定向 145/145、
typecheck、docs:check 均 exit 0；实际 diff 13/13 在 allowed、无 forbidden；未发现 P0/P1/P2 验收缺陷。
全量 npm run check 未由本席重跑，仅只读核对 builder 自报日志与 lead 独立代跑日志（限制见上），不影响本单包结论。

边界：不认证 B3/run-continue、managed、真实模型/网络/宿主、真实 provider/session、计费对账或完整 E1。
此为审计建议（replayable evidence），最终验收由 lead 裁定。

## 4. 独立性记录

- 席位：lead 派工的 DSH 子会话 auditor-stage-06；被审实现/回执 owner=builder-run-evidence-02（不同 owner）。本席未实现、未修缺陷、未改 task/book、未改被审 worktree/main 源码或账本；未 commit/push/gate。
- 开工主仓 HEAD=72552388ec9f6a8a5a165c15aa9475850d0d21f4（freeze PF-STAGE-AUD-06 的 setup 提交；非被审 S5 d4c47…，非 H 875de72…）。开工主仓 git status --porcelain -uall 为空；被审 worktree HEAD=D、status 空。
- 写入范围：仅 docs/engineering/tasks/交付-PF-STAGE-AUD-06.md 与 docs/engineering/evidence/PF-STAGE-AUD-06/**；测试只用临时目录、临时 FLOW_HOME，结束后被审 worktree status 仍空（worktree-status-after-tests.txt、status-final.txt）。
- 程序偏差：两次误将临时输出写到 .worktrees/audit-c2-*、.worktrees/help-output.*（允许域外的 untracked scratch，不在被审 worktree），随即移入本审计证据目录并从 .worktrees/ 删除；无 tracked 内容改变，详见 scope-and-boundaries.md §4。该偏差交 lead 复核。
- 可证的独立性：本席由 lead 派工，全部结论来自本席执行的只读 git/Node/测试与读回；被审实现和回执在派工时已存在。不能证者：模型/会话血缘、实际执行者身份（owner 为自述，runs 台账未用于证明本席）、两次全量运行的进程历史；均留“需要人工复核”。

## 5. 未验证（汇总）

1. 本席未重跑全量 npm run check；仅核对 builder/lead 日志。builder 日志无显式 exit/env/commit 绑定，lead 日志有独立 .exit 但无日志内 commit/env；历史独占性无法独立回溯。
2. 未触真实模型/网络/host/provider/session、真实预算授权/计费、B3/run-continue、managed 或完整 E1；这些不属本单包范围。
3. 本席与 lead/其他会话的模型血缘不能由本地日志证明，交人工复核。

## 6. 裁决与未验证的一致性

C1 met、C2 met、C3 met、C4 met、C5 met（全量重跑子项仅只读核对、已如实列为未验证，不推翻本单包结论），C6 met。
无未关闭的 P0/P1/P2；结论只能是三选一中的 ACCEPTED，无 ACCEPTED_WITH_UNVERIFIED。
