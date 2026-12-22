---
title: 交付记录 · PF-STAGE-AUD-10 PF-RUN-BUDGET-02 E1-C managed 预算闸独立交付审计
doc_type: delivery_receipt
status: AUDITED
owner: auditor-stage-10
last_verified: 2026-12-23
verified_against: 422bd1e4595fcf27ba3014b28d1b0cd851f26ba0
---

# 交付记录 · PF-STAGE-AUD-10 PF-RUN-BUDGET-02 E1-C managed 预算闸独立交付审计

## Review conclusion

ACCEPTED —— 本审计仅审 `PF-RUN-BUDGET-02` 单包（E1-C managed 预算闸离线实现）：固定链 S9=`735161787ad170bc553649532a9416cc30f68cb3`→I=`33c03b34e08f0e08132104f1371d6a1d1b21b284`→D=`695edb7ad6a2c87bb5071fa62169a48adf57a406` 的 OID/tree/父链/祖先/worktree clean/回执 `verified_against=I` 独立复算一致；task/book 字节相同且 canonical `8b5d4c3433a2d23e54e056766f1b6b21d322ee68acdf0bd07860a91a43882513`=声明（seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-02/v1、无 waiver）；21 路径（16A+5M，4766+/55-）全 allowed、forbidden 0、受保护文件无 diff；本席实跑被审 check-return exit 0（errors 0/warnings 0）、task validate exit 0、`git diff --check` exit 0；本席实跑三文件 74/74 pass（exit 0，29471.61 ms，新文件 24 个标题全 ✔）、typecheck exit 0、docs:check exit 0；逐条抽验 C1–C6 为 met。无 P0/P1/P2 验收缺陷。本审计不认证整项 E1 已收口，不重审 B1/B2/B3 或 D2/B4；B4 收口由 lead 裁量。被审 `status=DONE_WITH_UNVERIFIED` 不当作审计通过；全量 check 仅只读 builder 自报/已提交日志，未验证项见下。

## 一句话结果

PF-RUN-BUDGET-02 交付审计 **ACCEPTED**：链/字节/canonical/范围/回执形式一致，被审 check-return exit 0，本席实跑 74/74、typecheck/docs:check exit 0，C1–C6 抽验 met；全量 2380/2380 仅只读 builder 日志（无 cwd/commit 绑定），外部硬杀/exceeded 注入/锁竞争等如实列未验证。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 固定水位、提交链与字节绑定 | met | S9/I/D 的 commit、tree（`017e52fb…`/`0dab88bb…`/`bc5f48ab…`）、父链、祖先（S9 是 D/main 祖先 exit 0；D 非 main 祖先 exit 1）、worktree branch=pf-run-budget-02/HEAD=D/status 空；task/book 在 S9 与 D 字节相同（sha256 `84038239…` 24675 B / `f6b6813f…` 27865 B）；canonical 自算 `8b5d4c34…`=task 与书声明；21 路径 blob/sha256 与 worktree 逐条相等（mismatch=0）；回执 `verified_against=I`。见 `chain-integrity.md`、`aud10-canonical.txt`、`aud10-canonical.exit`(0)。 |
| C2 范围、allowed/forbidden、doc_impact 与只读边界 | met | `git -c core.quotePath=false diff --name-status --no-renames S9..HEAD` 21 条（16 A + 5 M）、`--stat`=21 files changed, 4766 insertions(+), 55 deletions(-)、mode 100644×20+100755×1（src/cli.ts 未改 mode）、无符号链接/重命名/二进制；task 8 条 allowed 覆盖 21/21、forbidden 101 条 0 命中；budget-gate/managed-job core/run.ts/job-supervisor/managed-job-cli.test.ts/DESIGN/AGENTS/package*.json/gate.json/models.json 无 diff；doc_impact 仅 note 与实际一致；`git diff --check S9` exit 0；task validate exit 0 errors[] warnings[]；worktree clean。见 `scope-and-boundaries.md`、`aud10-scope-summary.txt`、`aud10-diff-check.*`、`aud10-task-validate.*`。 |
| C3 被审回执形式与 check-return | met | final worktree 实跑 `check-return --task=…PF-RUN-BUDGET-02.task.json --receipt=…交付-PF-RUN-BUDGET-02.md --repo . --base=S9 --json` → exit 0、ok:true、errors 0、warnings 0、findings []、stderr 0 B；回执 frontmatter 实值 status=DONE_WITH_UNVERIFIED/owner=builder/last_verified=2026-12-23/verified_against=`33c03b34…`(I)；十节齐全另含 `## 派单预算`；`## 未验证` 6 条非空；`## 变更文件` 20 条=S9..D 去掉回执后的 20 条（missing/extra 均 []）。见 `check-return.md`、`aud10-check-return.json/.exit/.stderr`。 |
| C4 被审包 C1–C6 逐条抽验与离线实跑 | met | 1×6 表见 `criterion-evidence.md`：C1–C6 均 met；本席实跑 `node --test tests/managed-job-budget.test.ts tests/run-budget.test.ts tests/managed-job-cli.test.ts` → exit 0、74 tests/74 pass/fail 0/cancelled 0/skipped 0/todo 0、duration_ms 29471.612292（wall 30s）；新文件 24 个 `test(` 标题全 ✔；`npm run typecheck` exit 0、`npm run docs:check` exit 0（启动包 v4.6，工具 0.1.0）；独立红：S9 `git archive` 临时副本+新测试 → 24 tests/2 pass/22 fail/exit 1（8450.97 ms）。代码读回：accept 首启 reserve 早于 journal/stateDir/worktree/spawn；4 条 launch 路径均经 `reserveAttemptBudget`（`runBudgetRequestId`）；所有结束/取消/takeover/本地异常均同 requestId settle `completed:false`（不传 usage）；settle error/exceeded park；`job status` 只读；无新增 timer/轮询；`spawnExecutor` 仅 1 处调用。 |
| C5 全量检查复核、未验证、单包三选一与独立性 | met | 只读核对 `C5.md`/`C6.md` 与 8 份日志：`full-check.log`（295034 B/2422 行/sha256 `ab86e554…`）tests 2380/pass 2380/fail 0/duration_ms 289644.363917/EXIT=0；`red-before-green.log` RED 24/2/22 RED_EXIT=1、GREEN 24/24 GREEN_EXIT=0；`targeted-tests.log` 74/74 29367.86325 EXIT=0；typecheck/docs-check exit 0。本席未重跑全量；日志无 cwd/commit 绑定、120s 中断无原始日志（仅自报）。未验证项与 Findings 见下/`verdict-and-limits.md`。 |

## 变更文件

以下为本审计任务的证据文件（67 个；回执自身按 CR-12 排除；其中一组非本席创建，见「需要人工复核」）：

- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-canonical.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-canonical.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-canonical.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-canonical.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-check-return-audited.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-check-return-audited.json`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-check-return-audited.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-check-return.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-check-return.json`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-check-return.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-diff-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-diff-check.out`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-diff-check.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-diff-check.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-diff-name-status.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-diff-stat.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-docs-check.err`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-docs-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-docs-check.log`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-docs-check.out`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-docs-check.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-env-own.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-env.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-head.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-job-usage.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-job-usage.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-own-check-return-green.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-own-check-return-green.json`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-own-check-return-green.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-own-check-return-red.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-own-check-return-red.json`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-own-check-return-red.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-red-s9.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-red-s9.log`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-red-s9.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-run-usage.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-run-usage.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-scope-summary.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-scope-summary.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-scope-summary.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-scope.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-scope.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-scope.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-scope.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-targeted-tests.err`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-targeted-tests.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-targeted-tests.log`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-targeted-tests.out`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-targeted-tests.seconds`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-targeted-tests.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-task-validate-audited.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-task-validate-audited.json`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-task-validate-audited.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-task-validate.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-task-validate.json`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-task-validate.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-typecheck.err`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-typecheck.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-typecheck.log`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-typecheck.out`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-typecheck.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-10/aud10-worktree-status-after.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-10/chain-integrity.md`
- `docs/engineering/evidence/PF-STAGE-AUD-10/check-return.md`
- `docs/engineering/evidence/PF-STAGE-AUD-10/criterion-evidence.md`
- `docs/engineering/evidence/PF-STAGE-AUD-10/scope-and-boundaries.md`
- `docs/engineering/evidence/PF-STAGE-AUD-10/verdict-and-limits.md`

## 验证证据

- 本席自己的 check-return（base=`422bd1e4595fcf27ba3014b28d1b0cd851f26ba0`=本审计 setup 提交，不是被审 S9）：先红——初稿 `## 变更文件` 只列回执自身 → **exit 1**、ok:false、summary errors=64 / warnings=1（63 个 CR-12 未声明证据文件 error + 1 个 CR-06 缺红绿记录 error + 1 个声明未实际变更 warning）；后绿——按 CR-12 补全声明全部证据文件（回执自身不入列）→ 同一命令 **exit 0**、ok:true、errors 0 / warnings 0。原始：`aud10-own-check-return-red.json/.exit/.stderr`、`aud10-own-check-return-green.json/.exit/.stderr`。见 `check-return.md`。
- 被审 check-return（cwd=worktree，--base=S9）：exit 0，`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；原始 `aud10-check-return.*`。
- 被审 task validate：exit 0，ok:true，errors []，warnings []；`aud10-task-validate.*`。
- `git diff --check S9`：exit 0，0 B；`aud10-diff-check.*`。
- 定向测试：exit 0，74/74，duration_ms 29471.612292；`aud10-targeted-tests.log/.exit/.stderr/.seconds`。
- `npm run typecheck` exit 0；`npm run docs:check` exit 0；`aud10-typecheck.*`、`aud10-docs-check.*`。
- 独立红复现（S9 临时 archive + 新测试文件）：exit 1，24 tests/2 pass/22 fail/duration 8450.97 ms；`aud10-red-s9.log/.exit/.stderr`。
- 被审提交日志只读读回：full-check 2380/2380/EXIT=0、targeted 74/74、red→green、typecheck/docs-check/scope/task-validate/help 摘要与 sha256 见 `criterion-evidence.md`。

## Findings

无（未发现 P0/P1/P2 验收缺陷；未验证项与两条非阻断观察见 `verdict-and-limits.md`）。

## 派单预算

| 项 | 值 |
|---|---|
| Effective minutes | 150 |
| Extension minutes | 60 |
| Source | package |
| Confidence | medium |
| Basis | 单包 E1-C managed 预算闸交付 21 路径（6 源码/测试+14 evidence+回执）：核 S9→I→D/tree/clean、task/book 字节与 canonical、21 路径 allowed/forbidden、实跑 check-return/74 定向/typecheck/docs:check、逐条抽验 C1–C6、读回全量 2380/2380 自报 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | false |
| checkReturn | true（本审计 base=`422bd1e4…` 实跑通过） |
| delivery.base | HEAD=`422bd1e4595fcf27ba3014b28d1b0cd851f26ba0`（审计 setup 提交；不是被审 S9） |

## 未验证

- 全量 `npm run check` 未由本席或 lead 独立重跑；只读 builder 自报 + 已提交 `full-check.log`（2380/2380、EXIT=0、duration_ms 289644.363917，但日志无 cwd/commit 绑定，第一次 120s 中断无原始日志，仅 C5.md/回执自报“确认无残留后独占重跑”）。需独立确认时由 lead 在 worktree 独占重跑。
- 外部硬杀（SIGKILL/断电）在 reserve 后、显式 recover/cancel/stop 之前：未结 active 不自动恢复（后续只按显式观察结算，否则 gate 以 `ACTIVE_REQUEST_EXISTS` 冲突）；未做真实硬杀自动化验证，未声称崩溃自动恢复。
- `exceeded=true` 的结算分支：managed 的 incomplete settle 不自然返回 exceeded=true；仅验证了已 exceeded 账本拒绝 reserve（EXCEEDED），未做 incomplete settle 返回 exceeded 的运行时注入。
- 并发/锁竞争（gate `LOCK_*`/`LIMIT*`）未做 CLI 级故障注入；只复用 gate 既有错误经 ManagedBudgetError/park 透传路径。
- 真实模型/网络/凭据/官方计费/真实预算批准/provider/外部宿主未执行；`charged` 仅为 local-only 最坏保守记账，不代表真实用量或官方账单。
- 仅 macOS（Darwin 27.2.0 arm64）+ Node v24.14.1 + npm 11.11.0；未在 Linux/Windows 或其他 Node 版本复跑。
- gate/独立复核/合并未执行（本审计不等于 gate）；B4 收口、整项 E1 是否收口由 lead 裁量；不重审 B1/B2/B3 或 D2/B4。

## 自决记录

- 写集仅本回执与 `docs/engineering/evidence/PF-STAGE-AUD-10/**`；未改被审 task/book/源码/测试/证据/回执、被审 worktree、main 其它路径、配置/账本；未 commit/push/gate/checkout/reset/stash；未发真实模型/网络请求。
- 被审链与差异以 S9 为 base；本审计自己的 check-return 以交付时 main HEAD=`422bd1e4…`（AUD-10 setup）为 base，未拿被审 S9 当自己的 base。
- 派工 pre-delivery #9 写“read-only audit 的 `## 变更文件` 只列回执自身”，但 check-return CR-12 的 actualChangedPaths 排除回执自身、任何实际新增的未跟踪证据文件都必须声明（否则 error；声明回执自身会得 warning）。本席按 CR-12 与 AUD-09 先例：回执自身不入列，逐条列全部证据文件；先只用回执自身跑出红（未声明证据），再改为列全部证据后绿。
- 发现审计期间证据目录出现一组非本席创建的 `aud10-*` 文件（`aud10-check-return-audited.*` 等）；未创建、未删除，读回内容与本席独立结果一致，按 CR-12 一并列入变更文件，并在 `需要人工复核`/`独立性记录` 说明来源待复核。
- 未运行 `npm run check`（非必做，OP-008），只读日志；独立红复现在 `/tmp` 的 `git archive S9` 副本完成并清理，不写仓库。

## 需要人工复核

- 全量检查证据强度：`full-check.log` 无 cwd/commit 绑定、120s 中断无原始日志（仅自报）；是否接受该强度或要求 lead 独占重跑，请 lead 决定。
- 审计期间证据目录并发写入：本席未创建的 `aud10-*` 文件（`aud10-env.txt`、`aud10-head.txt`、`aud10-scope.*`、`aud10-check-return-audited.*`、`aud10-task-validate-audited.*`、`aud10-diff-name-status.txt`、`aud10-diff-stat.txt`、`aud10-diff-check.out`、`aud10-typecheck.{out,err}`、`aud10-docs-check.{out,err}`、`aud10-targeted-tests.{out,err}`、`aud10-worktree-status-after.txt`）来源待复核；内容与本席结果一致，仍按 CR-12 列入变更文件。
- 非阻断观察：`flow help` 静态 run/job 描述段未新增预算说明（新说明在 RUN_USAGE/JOB_USAGE 与 usage 摘要）；C1 以 usage 文本更新满足，是否需补静态 help 由 lead 决定。

## 经验系统交付检查

- adopted OP-006：核对被审 doc_impact（仅 note）↔ 实际 21 路径 diff ↔ 被审回执 `## 变更文件` 20 条（CR-12 排除回执）三方一致。
- adopted OP-008：不重跑全量 `npm run check`（不并发、不造第二个全量）；严格区分 builder 自报、已提交日志读回与本席实跑。
- adopted OP-010：只读复核输入错误（exit 2、input 错误结构、无栈、稳定 code、无副作用）与运行期 reserve/settle 拒绝（exit 1、budget.error.code、per-attempt error、needs_assignment park）分离。
- not adopted 其余注入经验（OP-001/002/003/004/005/007/009/011、L-001/L-002 等）：属实现侧或与本只读审计无关；未改代码/测试/配置/账本。
- new：无新增（未写 GEN/经验账本/kit）。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

- 席位：lead 派工的 DSH 子会话 `auditor-stage-10`（独立只读 auditor）；未参与 PF-RUN-BUDGET-02 起草/实现/提交/回执撰写（被审 owner=builder）；无利益冲突需豁免。结论全部来自本席只读 git/Node/文件读回与实跑命令（exit 原样保存）；未发真实模型/网络请求、未改被审文件、未 commit/push/gate。
- 本席自取数原始件：`aud10-canonical.*`、`aud10-scope.mjs`/`aud10-scope-summary.*`、`aud10-check-return.*`、`aud10-task-validate.*`、`aud10-diff-check.*`、`aud10-targeted-tests.*`、`aud10-typecheck.*`、`aud10-docs-check.*`、`aud10-red-s9.*`、`aud10-env-own.txt`、`aud10-run-usage.*`、`aud10-job-usage.*`。
- 并发写入：证据目录另有非本席创建的同批 `aud10-*` 文件（见 `需要人工复核`），内容与本席独立结果一致；模型/会话血缘、该组文件来源不可由本席自证，不写成已验证。
