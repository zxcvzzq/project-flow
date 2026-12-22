---
title: 交付记录 · PF-STAGE-AUD-05 E1-B 第一片独立交付审计回执：PF-RUN-BUDGET-01
doc_type: delivery_receipt
status: AUDITED
owner: auditor-stage-05
last_verified: 2026-12-23
verified_against: 74c5fea7a7e463a6709641a071da65b4b5b0f2bd
---

# 交付记录 · PF-STAGE-AUD-05 E1-B 第一片独立交付审计回执：PF-RUN-BUDGET-01

## Review conclusion

ACCEPTED —— 本审计仅审 PF-RUN-BUDGET-01 单包（E1-B 第一片：前台 `flow run` 的显式本地预算接线）：其 final 上 C1–C6 经本席只读抽验均 met；本席实跑被审 check-return exit 0（0 errors / 0 warnings）、新增测试 24/24、定向 80/80、typecheck、docs:check 均 exit 0；未发现 P0/P1/P2 验收缺陷；未验证项（全量 exit 绑定等）不推翻本结论。本结论不认证完整 E1-B 或完整 E1，也不覆盖 `--managed`、run-evidence、run-continue、真实模型/计费/宿主。

- 被审包：`PF-RUN-BUDGET-01` → **ACCEPTED**（仅审计建议；最终验收由 lead 裁定）。
- 被审 builder 状态仍为 `DONE_WITH_UNVERIFIED`（本席未改写；未写成已审计通过）。

## 一句话结果

PF-RUN-BUDGET-01 final 链 S4(`773b8f6`)→I(`1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`)→D(`d5895a46`) 与树/clean、task/book 字节与 canonical `4a32e167…` 一致；实际 21 路径全在 allowed、无 forbidden/新依赖/二进制/重命名；本席实跑被审 check-return exit 0、24/24、80/80、typecheck、docs:check 均 exit 0；C1–C6 抽验 met；全量 `npm run check` 仅只读核对 builder 已提交日志（2246/2246、duration_ms 276660.735666），未由本席重跑。单包 ACCEPTED，未外推。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 固定水位、提交图与字节绑定 | met | S4=`773b8f6…` commit/tree=`e85769d…`；I=`1cafb42e…` tree=`1034cc3…`；D=`d5895a46…` tree=`80be1a1…`；唯一链两提交、祖先 exit 0、worktree clean；回执 verified_against=I；H=`377e1c7…`/`42d0536…` 非 S4；task/book 在 S4=D=WT 的 SHA-256 相同，canonical 复算 `4a32e167…` 与两步同值（Astra，无 waiver）；21 路径 blob/SHA 全同。`chain-integrity.md` |
| C2 范围、allowed_paths/forbidden、doc_impact 与只读边界 | met | diff 21 路径（5 源码/测试 + 15 证据 + 回执）全 allowed、forbidden 0；`tests/run.test.ts` 未改；无配置/依赖/二进制/重命名/软链；`diff --check S4` exit 0；`task validate` exit 0 errors/warnings 空；doc_impact note 与实际一致；审计写集仅回执+证据目录。`scope-and-boundaries.md` |
| C3 被审回执形式与 check-return | met | 本席实跑被审 check-return（--base=S4）exit 0、errors 0/warnings 0、findings []；回执 frontmatter 六项齐全（DONE_WITH_UNVERIFIED、owner=builder-run-budget-01、verified_against=I）；`## 变更文件` 20 条=21−回执自身；各必备节齐全无矛盾；本席自身交付门真实先红 exit 1→后绿 exit 0。`check-return.md` |
| C4 被审 C1–C6 逐条抽验与两档定向测试 | met | 本席逐条读回 task C1–C6、回执、C1–C6 证据与源码；本席实跑 `node --test tests/run-budget.test.ts` exit 0（tests 24/pass 24/fail 0/skipped 0/todo 0）、`node --test tests/run-budget.test.ts tests/run.test.ts` exit 0（80/80/0）、`npm run typecheck` exit 0、`npm run docs:check` exit 0；入口/预占/结算/异常/usage/退出码边界见 1×6 表。`criterion-evidence.md` |
| C5 全量日志复核、未验证与单包三选一裁决 | met | `full-check.log` 随 D 提交：280960 B / 2285 行，SHA-256 `682d9538…`，summary 2246 tests/2246 pass/fail 0/cancelled 0/skipped 0/todo 0/duration 276660.735666，与新测试存在一致；日志无显式 exit/环境/commit/时间绑定，exit 0 仅 builder 自报，本席未重跑全量；未验证如实列出；单包三选一 ACCEPTED。`full-check-and-verdict.md` |

## 变更文件

- `docs/engineering/evidence/PF-STAGE-AUD-05/allow-check.err.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/allow-check.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-05/allow-check.out.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/audited-check-return.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/audited-check-return.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/chain-check.sh`
- `docs/engineering/evidence/PF-STAGE-AUD-05/chain-digest.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/chain-digest.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/chain-git.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/chain-integrity.md`
- `docs/engineering/evidence/PF-STAGE-AUD-05/chain-integrity.raw.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/check-return.md`
- `docs/engineering/evidence/PF-STAGE-AUD-05/commands-exit.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/criterion-evidence.md`
- `docs/engineering/evidence/PF-STAGE-AUD-05/diff-check.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/digest-check.err.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/digest-check.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-05/digest-check.out.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/docs-check.log`
- `docs/engineering/evidence/PF-STAGE-AUD-05/extra-checks.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/full-check-and-verdict.md`
- `docs/engineering/evidence/PF-STAGE-AUD-05/full-check-inspection.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/full-check-tail.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/help-check.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-draft.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-draft.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-draft.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-final.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-final.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-final.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-red.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-red.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/own-check-return-red.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/run-budget-check-return.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/run-budget-check-return.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/run-budget-task-validate.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/run-budget-task-validate.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/scope-and-boundaries.md`
- `docs/engineering/evidence/PF-STAGE-AUD-05/scope-and-boundaries.raw.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/scope-blobs.json`
- `docs/engineering/evidence/PF-STAGE-AUD-05/scope-blobs.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-05/scope-check.sh`
- `docs/engineering/evidence/PF-STAGE-AUD-05/scope-diff.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/source-diff-trim.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/source-diff.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/status-final.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-05/targeted-24.log`
- `docs/engineering/evidence/PF-STAGE-AUD-05/targeted-80.log`
- `docs/engineering/evidence/PF-STAGE-AUD-05/typecheck.log`
- `docs/engineering/evidence/PF-STAGE-AUD-05/verify-blobs.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-05/verify-chain.mjs`

本审计回执自身（仓库相对路径 docs/engineering/tasks/交付-PF-STAGE-AUD-05.md）是实际写入的允许路径，也是本席唯一新增的允许路径内非证据目录文件；按 CR-12（actualChanges 排除回执自身）与既有审计回执口径，本节列出全部新增证据文件，不把回执自身列为 bullet。未改任何其它文件。

## 验证证据

- **本席自己交付门的真实先红→后绿（同一命令，base=`74c5fea…`，非被审 S4）**：先红 = 初稿回执未列证据文件且无红绿记录，实跑 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-05.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-05.md --base=74c5fea7a7e463a6709641a071da65b4b5b0f2bd --json` → **exit 1**，summary errors 46 / warnings 1（CR-06 error 1；CR-12 error 45 为未声明证据；CR-12 warning 1 为声明的回执自身不计入 actualChanges），原始 `own-check-return-draft.json`、`own-check-return-draft.exit`。后绿 = 补全回执与全部证据声明后同一命令复跑 → **exit 0**，errors 0 / warnings 0 / findings []（`own-check-return-final.json`、`own-check-return-final.exit`）。另：回执尚不存在时该命令 exit 2 `input: receipt not found.`（`own-check-return-red.*`）。
- 被审 check-return（cwd `.worktrees/pf-run-budget-01`，`--base=773b8f6…`）：**exit 0**，`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`，stderr 空（`audited-check-return.json`、`commands-exit.txt`）。
- 定向测试（final worktree cwd）：`node --test tests/run-budget.test.ts` **exit 0** → tests 24 / pass 24 / fail 0 / cancelled 0 / skipped 0 / todo 0（`targeted-24.log`）；`node --test tests/run-budget.test.ts tests/run.test.ts` **exit 0** → tests 80 / pass 80 / fail 0 / cancelled 0 / skipped 0 / todo 0（`targeted-80.log`）。
- `npm run typecheck` **exit 0**（`tsc --noEmit` 无错误，`typecheck.log`）；`npm run docs:check` **exit 0**（`文档校验通过（启动包 v4.6，工具 0.1.0）。`，`docs-check.log`）；`node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --json` **exit 0**，ok true、errors []、warnings []（`run-budget-task-validate.json`）；`git diff --check S4` **exit 0**。退出码原样写入 `commands-exit.txt`。
- 链/字节：`chain-integrity.raw.txt`（对象/树/父链/祖先/clean；H；S4=D=WT SHA-256；canonical 复算；21 路径 blob/SHA 对照）；`scope-blobs.json`（allByteEqual true、forbiddenHits []、fails []）；`digest-check.out.json`（canonical=`4a32e167…`、equals_task true、waiver null）。
- 范围：`scope-and-boundaries.raw.txt`（name-status/stat/numstat/summary/check/task validate）；`allow-check.out.json`（count 21、allAllowed true、anyForbidden false）；`extra-checks.txt`（H 树、保护路径/deps 无 diff、runs ledger、status）。
- 全量：只读核对 D 提交内 `full-check.log`（280960 B、2285 行、SHA-256 `682d9538…`、2246/2246 pass、fail 0、duration 276660.735666、无失败行、含新预算测试）；日志无显式 exit/环境/OID/时间，exit 0 为 builder 自报，本席未重跑（`full-check-inspection.txt`、`full-check-tail.txt`）。

## Findings

无 P0/P1/P2 验收缺陷：本审计 C1–C5 与被审 PF-RUN-BUDGET-01 的 C1–C6 均为 met；未发现需返工或降级的证据矛盾。解释边界（非缺陷）见 `## 需要人工复核`。

## 派单预算

- 有效分钟 60、可延长 20（source=package，confidence medium）；本席在有效预算内完成，未申请扩展；calls/tokens=unknown；估算不是新的权限/调用/花费授权。

## 未验证

- 全量 `npm run check` 的 exit 0 未被本席独立重跑；已提交 `full-check.log` 只含命令回显与测试 summary，不含显式 exit、环境、commit OID 或时间戳；退出码为 builder 自报，数值/哈希经本席读回一致。需更强证明时由 lead/builder 安排带退出码/OID 的独占重跑或运行记录。
- 外部硬杀（SIGKILL）后的自动恢复未验证（builder 声明不自动恢复，需人工按账本处理；本审计未做真实硬杀实验）。
- 真实模型/网络/凭据/官方计费对账/供应商强制限额、`--managed` 预算、run-evidence、run-continue、宿主未在包内，未验证；仅当前 macOS 工作树与 Node 环境实跑，未在 Linux/Windows/其它 Node 版本复跑。
- builder 首次被工具层 120s 上限中断的运行无完整退出码/日志，本席无法复核其残留进程检查；仅能读回最终全量日志。
- 模型/会话血缘无法由本地台账核对（`runs --task=PF-STAGE-AUD-05 --role=auditor --json` total=0、invalid=0）；owner 为自述。

## 自决记录

- 只读审计：仅写本审计回执与 `docs/engineering/evidence/PF-STAGE-AUD-05/**`；未改被审 task/book/源码/测试/回执/证据、配置或账本，未 commit/push/gate/checkout/reset/stash。
- 按任务 C5 不重跑全量 `npm run check`（不并发/不绕过），仅只读核对 builder 已提交日志与自报；定向命令实跑并把退出码原样落盘。
- 只给 PF-RUN-BUDGET-01 单包三选一结论，不外推为完整 E1-B 或 E1 收口。
- 被审回执 `DONE_WITH_UNVERIFIED` 保持原状，本席未改写、未当成 audit pass。

## 需要人工复核

- 最终验收与是否进入后续流程由 lead 裁定；本回执 ACCEPTED 仅为审计建议。
- 全量日志绑定较弱（无 exit/环境/OID/时间）：对 final 的归属依据 I→D 仅 16 个 docs 文件、worktree clean、日志含新测试等间接事实；如需强证明请留存带退出码/OID 的运行记录或按要求重跑。
- 被审 C4 原文把「后续 receipt 校验/本地写入失败」列入需「先尝试 settle 为 incomplete/缺 usage 的最坏结果」，而被审 C3 以进程正常终止为可 complete 条件。实现（`run.ts:1110-1119`）对「executor exit 0 但 receipt 校验失败」按 complete=true + 可映射 usage 结算；`:749` 测试用无 usage 的假 executor（cap=50），未区分两种口径。按本审计任务 C4 的验收转述（已知非负安全整数 tokens.total 才按实际；timeout/spawn error 为 incomplete；本地异常仍结清）为 met；若 lead 要求 receipt 校验失败一律最坏结算，请作解释裁定。
- 独立性仅以「lead 派工的 DSH 子会话 + 写入边界 + owner 字段」为弱证据；模型/会话血缘不能由本地台账核对（runs total=0），交人工复核。

## 经验系统交付检查

- adopted OP-006：把 doc_impact（仅 note）↔ 回执 `## 变更文件`（20 条）↔ 实际 diff（21 路径减去回执）逐路径交叉核对，无遗漏。
- adopted OP-008：不重跑全量；只读核对 builder 已提交日志与独占自报，未启动并发全量进程。
- adopted OP-010：核对输入/账本预检失败走 `RunInputError`（exit 2）而运行期 reserve 拒绝/settle 失败/超支折叠进 `RunResult.budget`（ok=false、CLI exit 1、稳定 `budget.error.code` 与 attempt 摘要）的边界，见 `criterion-evidence.md`。
- not adopted OP-002/OP-003/OP-005/OP-007/OP-009/L-001/L-002：属实现侧/环境侧或与本只读审计无关，未改代码、测试、配置、账本或 hook。
- new：无新增（未写 GEN/账本/kit）。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

- 席位：本回执由 lead 派工的 DSH 子会话 `auditor-stage-05` 完成（独立只读审计，非外部执行器）；被审 builder 回执 owner=`builder-run-budget-01`，与本席不同。
- 写入范围：开工主仓 HEAD=`74c5fea7a7e463a6709641a071da65b4b5b0f2bd`（冻结本审计 task/book 的 setup 提交，父 `773b8f6`），开工 `git status --porcelain -uall` 为空；被审 worktree HEAD=`d5895a46…`、status 空。全程仅写 `docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-05/**`；结束时主仓除上述允许路径外无修改/无 untracked（`status-final.txt`）；被审 worktree 仍 clean（`extra-checks.txt`）。
- 未运行：flow run / flow gate / commit / push / checkout / reset / stash / 新依赖安装；测试用临时目录与临时 `FLOW_HOME` 在 worktree 运行后 worktree 仍 clean。
- 可证的独立性：本席是 lead 派工的子会话，被审实现与交付在派工时已完成；所有结论来自本席执行的只读 git/Node/测试命令与读回。不能证者：模型/会话血缘（`runs` total=0）、owner 为自述，交人工复核。