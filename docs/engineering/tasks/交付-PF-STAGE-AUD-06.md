---
title: 交付记录 · PF-STAGE-AUD-06 E1-B2 前台 run-evidence 接线独立交付审计：PF-RUN-EVIDENCE-02
doc_type: delivery_receipt
status: AUDITED
owner: auditor-stage-06
last_verified: 2026-12-23
verified_against: 72552388ec9f6a8a5a165c15aa9475850d0d21f4
---

# 交付记录 · PF-STAGE-AUD-06 E1-B2 前台 run-evidence 接线独立交付审计

## Review conclusion

ACCEPTED —— 本审计仅审 PF-RUN-EVIDENCE-02 单包（E1-B2 首片：前台 flow run 的 run-evidence 接线）：其 final 上本席逐条抽验被审 C1–C6 均 met；本席实跑被审 check-return exit 0（0 errors / 0 warnings）、新增测试 32/32、四文件定向 145/145、typecheck、docs:check 均 exit 0；实际 diff 13/13 全在 allowed、无 forbidden/新依赖；未发现 P0/P1/P2 验收缺陷。全量 npm run check 仅只读核对 builder 自报日志与 lead 独立代跑日志，未由本席重跑（见“未验证”），不影响本单包结论。本结论不认证 B3/run-continue、managed、真实模型/网络/宿主、真实 provider/session、计费对账或完整 E1。

- 被审包：PF-RUN-EVIDENCE-02 → **ACCEPTED**（仅审计建议；最终验收由 lead 裁定）。
- 被审 builder 回执状态仍为 DONE（本席未改写；builder 的 DONE 不等于审计已通过）。

## 一句话结果

PF-RUN-EVIDENCE-02 final 链 S5=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d → I=e00901b20ffca12a405a503f8099af4d4fe53719 → D=3b92d9ad2d5077a183834806b152b2da7243950b，树/对象/祖先/clean 与预期一致；task/book 字节与 canonical 摘要 55d91384… 一致；实际 13 路径全在 allowed、无 forbidden/新依赖；本席实跑被审 check-return exit 0、32/32、145/145、typecheck、docs:check 均 exit 0；被审 C1–C6 met；全量 check 仅只读核对 builder 与 lead 的外部日志，未由本席重跑；结论单包 ACCEPTED，未外推。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 固定水位、提交图与字节绑定 | met | S5/I/D 对象与 tree、唯一链 S5→I→D、branch=D、worktree clean；receipt verified_against=I 且可达；H 非 S5；task/book 在 S5=D=WT 且 canonical digest 一致；15 路径 blob/SHA-256 读回一致。见 docs/engineering/evidence/PF-STAGE-AUD-06/chain-integrity.md |
| C2 范围、allowed/forbidden、doc_impact 与只读边界 | met | 实际 13 路径全 allowed/无 forbidden、无 rename/symlink/新依赖；src/core/run-evidence.ts 未改；diff --check S5 exit 0；task validate exit 0/errors[]/warnings[]；doc_impact note 与实际一致；worktree clean。见 scope-and-boundaries.md |
| C3 被审回执形式与 check-return | met | 本席在 final worktree 实跑 check-return --base=S5 --json exit 0、errors=0/warnings=0；回执 status=DONE、owner=builder-run-evidence-02、verified_against=I、未验证=无；十节齐全；变更文件 12 条与 13 路径减回执一致。见 check-return.md |
| C4 被审 C1–C6 逐条抽验与定向测试 | met | 1×6 核对表；本席实跑 node --test tests/run-evidence-runner.test.ts exit 0（32/32），四文件 exit 0（145/145），npm run typecheck exit 0，npm run docs:check exit 0；抽验选项/互斥/错误 exit 2、独立 clone/baseline/claim、服务抽离/verify 独立、begin/seal 一次、raw bytes/unknown/runEvidence 门均与判据一致。见 criterion-evidence.md |
| C5 全量日志复核、未验证与单包裁决 | met | builder 自报与 /tmp/pf-b2-fullcheck2.log（284371 B、SHA 24384ac8…、2278/2278、duration 275913.060375）一致；lead 独立代跑日志（284394 B、SHA f838a80a…、2278/2278、duration 289089.558542）与 .exit 内容 0 只列 lead 代跑；本席未重跑全量，I→D 仅 7 文档；无 P0/P1/P2；三选一 ACCEPTED。见 full-check-and-verdict.md |

## 变更文件

以下为 CR-12 口径下实际新增的全部审计证据文件（106 个）；回执自身按 CR-12 排除，不在下列列表内。审计未修改任何被审内容或源码/测试/账本。

- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-check.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-check.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-namestatus.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-namestatus.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-namestatus.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-stat.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-stat.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-stat.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-task-validate.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-task-validate.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-task-validate.json`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return-full.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return-full.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return-full.json`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return-human.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return-human.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return-human.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return.json`
- `docs/engineering/evidence/PF-STAGE-AUD-06/audited-check-return.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-06/blob-bindings.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/blob-bindings.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/blob-bindings.jsonl`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-check.sh`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-digest.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-digest.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-digest.json`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-git.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-git.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-git.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-integrity.md`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-raw.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/chain-raw.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/check-return.md`
- `docs/engineering/evidence/PF-STAGE-AUD-06/collect-chain.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-06/criterion-evidence.md`
- `docs/engineering/evidence/PF-STAGE-AUD-06/digest-check.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-06/docs-check.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/docs-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/docs-check.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/docs-check.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-06/full-check-and-verdict.md`
- `docs/engineering/evidence/PF-STAGE-AUD-06/help-output.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/help-output.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/help-output.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/inspect-logs.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-06/log-inspection.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/log-inspection.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/own-check-return-final.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/own-check-return-final.json`
- `docs/engineering/evidence/PF-STAGE-AUD-06/own-check-return-final.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-06/own-check-return-red.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/own-check-return-red.json`
- `docs/engineering/evidence/PF-STAGE-AUD-06/own-check-return-red.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-docs-check.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-docs-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-docs-check.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-docs-check.time`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-runner-32.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-runner-32.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-runner-32.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-runner-32.time`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-targeted-145.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-targeted-145.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-targeted-145.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-targeted-145.time`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-typecheck.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-typecheck.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-typecheck.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/rerun-typecheck.time`
- `docs/engineering/evidence/PF-STAGE-AUD-06/runner-32.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/runner-32.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/runner-32.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-06/runner-tests.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/runner-tests.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/runner-tests.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-allowed.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-allowed.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-allowed.json`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-and-boundaries.md`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-check.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-check.sh`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-git-validation.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-git-validation.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-git-validation.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-renames.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-renames.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-summary.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/scope-summary.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/status-final.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/status-final.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-06/targeted-145.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/targeted-145.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/targeted-145.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-06/targeted-tests.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/targeted-tests.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/targeted-tests.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/typecheck.err`
- `docs/engineering/evidence/PF-STAGE-AUD-06/typecheck.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/typecheck.log`
- `docs/engineering/evidence/PF-STAGE-AUD-06/typecheck.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-06/verify-blobs.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-06/worktree-status-after-tests.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-06/worktree-status-after-tests.txt`

## 验证证据

本席自身交付门的真实先红→后绿（同一命令，cwd=主仓，交付 base=72552388ec9f6a8a5a165c15aa9475850d0d21f4，不是被审 S5）：

- 先红：回执草稿曾把回执自身列在“变更文件”、未声明已产生的取证文件，运行
    node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-06.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-06.md --base=72552388ec9f6a8a5a165c15aa9475850d0d21f4 --json
  → exit 1；summary errors=100 / warnings=1 / ok=false；首条 CR-12 error 为 actual change not declared in ## 变更文件: docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-check.err；warning 为 declared ... 交付-PF-STAGE-AUD-06.md not actually changed。原始输出 own-check-return-red.json（33272 B）、own-check-return-red.stderr（0 B）、own-check-return-red.exit（内容 1）。
- 后绿：把本回执“变更文件”改为声明上列全部实际新增证据文件（回执自身按 CR-12 排除）后，同一条命令 → exit 0；summary errors=0 / warnings=0 / findings=[]。原始输出 own-check-return-final.json、own-check-return-final.stderr、own-check-return-final.exit（内容 0）。该红→绿是审计席自身交付格式自检，不是被审实现的红→绿。

被审包的独立只读核验（cwd=被审 worktree）：

- check-return --task=...PF-RUN-EVIDENCE-02... --receipt=...交付-PF-RUN-EVIDENCE-02.md --base=d4c47c... --json → exit 0；{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}（audited-check-return-full.*）。
- node --test tests/run-evidence-runner.test.ts → exit 0；tests 32 / pass 32 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 14366.982667。
- node --test tests/run-evidence-runner.test.ts tests/run-evidence.test.ts tests/run.test.ts tests/run-budget.test.ts → exit 0；tests 145 / pass 145 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 31534.493042。
- npm run typecheck → exit 0；npm run docs:check → exit 0（文档校验通过，启动包 v4.6，工具 0.1.0）。
- git diff --check S5 → exit 0；node src/cli.ts task validate --task=...PF-RUN-EVIDENCE-02... --json → exit 0、ok true、errors[]、warnings[]。
- 关键反例保留：普通 fake → classification=unknown、runEvidence.ok=false、CLI exit 1；exitCode 用真实 status 或 null；raw stdout/stderr 保留 CRLF/无效 UTF-8 字节；timeout/spawn error/本地同步异常仍 seal；独立 verify 对 clean pack exit 0、改一字节/删角色 exit 1；C3 旧 33 测试仅扩导入白名单。详见 criterion-evidence.md。
- 全量（只读核对）：builder /tmp/pf-b2-fullcheck2.log 2278/2278、fail 0、duration_ms 275913.060375（无显式 exit/commit/env 绑定）；lead /tmp/pf-lead-recheck-pf-run-evidence-02.log 2278/2278、duration_ms 289089.558542，另有 /tmp/pf-lead-recheck-pf-run-evidence-02.exit 内容 0（lead 独立代跑，非 builder 自跑、非本席实跑）。本席未重跑 npm run check。

## Findings

无 P0/P1/P2 验收缺陷。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 90 |
| Extension minutes | 30 |
| Source | package |
| Confidence | medium |
| Basis | 单包 E1-B2：13 路径（4 修改 + 3 新增 + 6 证据/回执），需核提交链/摘要、范围与 check-return，实跑 32 项新增与 4 文件 145 项定向测试、typecheck、docs:check，并只读核对 builder 的外部全量日志。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown / null |
| requireCommit | false |
| checkReturn | true |
| delivery.base | HEAD=72552388ec9f6a8a5a165c15aa9475850d0d21f4（不是被审 S5） |

## 未验证

- 全量 npm run check 未由本席重跑（任务非目标，且按 OP-008 不与其它运行并发）。仅只读核对 builder /tmp/pf-b2-fullcheck2.log（284371 B、SHA-256 24384ac8aa9dd5033b3c3602e51ec75010c415bb9946e4361081257136092c15、2278/2278、fail 0、duration_ms 275913.060375）与 lead /tmp/pf-lead-recheck-pf-run-evidence-02.log（284394 B、SHA-256 f838a80a030a8632d07613672e05d77d24e2762ed82d244914bfcfd1c639edcc、2278/2278、duration_ms 289089.558542）；lead 的 .exit 2 B 内容 0 且日志末尾 DONE 02:21:05。
- builder 外部日志含 npm 命令头和 node:test 汇总，但无显式 exit 行、环境变量、Node 版本、运行时间/commit 绑定；其 exit 0 只来自 builder 回执自报，本席不能从该日志单独证明 exit 0。lead 日志/exit 比 builder 多独立退出标记，但无日志内 commit/env 绑定，且“lead 独占代跑”的 provenance 来自 lead 消息，不是本席观察到的进程历史；两次历史运行是否真正独占/无并发无法独立回溯，交 lead/人工复核。以上不推翻本单包 C1–C6 结论。
- 未验证真实模型/网络/宿主、真实 provider/session、真实预算授权/计费、B3/run-continue、managed 与完整 E1；均不属本单包范围。模型/会话血缘、以及执行者身份仅由派工+owner 自述为弱证据，本地台账不能证明，交人工复核。

## 自决记录

- 审计只读：未修改被审任务包/任务书/回执/证据/源码/测试/账本、未 commit/push/gate；发现的问题只记录，不代修。
- “变更文件”按 CR-12 排除回执自身、逐条声明全部新增证据文件；草稿曾只列回执自身，实测 exit 1（errors=100/warnings=1），修正后 exit 0，原始红→绿输出保留。
- 取证中产生的早前/最终复跑日志均保留；结论只引用最终 rerun-* 原始输出，并如实引用 builder/lead /tmp 只读日志，不混同三者。
- 取证脚本可从 collect-chain.mjs、scope-check.mjs、inspect-logs.mjs 与对应原始输出重放；未运行全量、未触真实 provider。

## 需要人工复核

- 审计程序偏差（非被审包缺陷）：两次从 worktree cwd 误用 ../ 重定向，临时输出共 15 个文件落在 .worktrees/audit-c2-* 与 .worktrees/help-output.*（主仓 .worktrees/ 根、允许写集外、未被 git 跟踪、不在被审 worktree 内）；随即原样移入 docs/engineering/evidence/PF-STAGE-AUD-06/ 并从 .worktrees/ 删除。被审 worktree 仍 clean、无 tracked 内容改变；请 lead 复核是否接受本席该项程序偏差。
- 全量检查的日志绑定与历史独占性：builder 日志无显式 exit/commit/env；lead 日志有独立 .exit 但无日志内 commit/env；本席未重跑全量，请 lead 在接受本单包裁决时确认该证据强度可接受。
- 独立性仅以“lead 派工的 DSH 子会话 + 写入边界 + owner 不同”为弱证据；模型/会话血缘与是否同一执行进程不能由本地台账核对，交人工复核。

## 经验系统交付检查

- adopted OP-006：把被审 task 的 doc_impact（仅 note）↔ 实际 13 路径 diff ↔ 被审回执“变更文件”12 条逐路径交叉核对，三者一致。
- adopted OP-008：不重跑全量 npm run check，严格区分 builder 自报、lead 独立代跑、本席只读核对；未并发全量。
- adopted OP-009：只读核对 seal 的写 manifest→删锁→最终快照/自验顺序，并实跑旧 33 个 run-evidence 测试（含锁清理/manifest/verify）随 145 全过。
- adopted OP-010：核对输入/基线预检错误 exit 2 与运行期 unknown/failure/seal 失败 exit 1 的边界，见 criterion-evidence.md 的 C1/C4 行。
- not adopted OP-001/OP-002/OP-003/OP-004/OP-005/OP-007/L-001/L-002：属实现侧/环境侧或与本只读审计无关；未改代码、测试、配置、账本或 hook。
- new：无新增（未写 GEN/账本/kit）。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

- 席位：本回执由 lead 派工的 DSH 子会话 auditor-stage-06 完成（独立只读审计）；被审实现/回执 owner=builder-run-evidence-02，与本席不同。开工主仓 HEAD=72552388ec9f6a8a5a165c15aa9475850d0d21f4（freeze PF-STAGE-AUD-06 的 setup 提交；父 d4c47c0 是被审冻结 S5；H=875de72 是 task 中的作者观察），开工主仓 git status 为空；被审 worktree HEAD=D、status 为空，结束时 worktree 仍 clean。
- 写集：仅 docs/engineering/tasks/交付-PF-STAGE-AUD-06.md 与 docs/engineering/evidence/PF-STAGE-AUD-06/**（实际 106 个证据文件见上）；结束时主仓只有这些允许路径的 untracked 新增（status-final.txt，107 行=106 证据+本回执），无被审内容/其它 tracked 修改。未运行 flow run/gate、commit、push、checkout、reset、stash、依赖安装；测试只用临时目录与临时 FLOW_HOME。
- 程序偏差如上（.worktrees/ 根 15 个未跟踪临时输出已移回证据目录并清空原位）；无 tracked 内容改变，已在“需要人工复核”交 lead 裁定。
- 可证的独立性：本席未参与实现，全部结论来自本席执行的只读 git/Node/测试读回及按 lead 消息记录的外部日志；被审实现/回执在派工时已完成。不能证者：模型/会话血缘、owner 字段为自述、两次全量运行的实际进程历史；不误写为已验证。
