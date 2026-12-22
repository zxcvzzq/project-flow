---
title: 交付记录 · PF-STAGE-AUD-11 E1-D 前台预算与证据组合独立交付审计（PF-RUN-BUDGET-EVIDENCE-01）
doc_type: delivery_receipt
status: AUDITED
owner: auditor-stage-11
last_verified: 2026-12-23
verified_against: 927efab1d18f718b5424e64a49ff2779392f39b8
---

# 交付记录 · PF-STAGE-AUD-11 E1-D 前台预算与证据组合独立交付审计：PF-RUN-BUDGET-EVIDENCE-01

## Review conclusion

ACCEPTED —— 本审计仅审 `PF-RUN-BUDGET-EVIDENCE-01` 单包（E1-D 前台 `flow run` 显式预算闸×run-evidence 组合，离线片）：S10=`d39676f57e349778f9532d4392ddf762dc64bbe8`→I=`28affa49c00d643607bfbd5d9151125ec6a1c0`→D=`00c09437dd942e6d73636003fb38a5e8b1d881fa` 的 OID/tree/父链/祖先/worktree clean/回执 `verified_against=I` 独立复算一致；S10 tree=`b5465cce0d0537d3f2d99c3b6ba38861823b88dc`、I tree=`8b8dac8d5f76b498aec20aa61fdc6b56405e8453`、D tree=`189fc2fe75af4453c6bd5997bb4e1b388e571bf1`；task/book S10=D 字节（task sha256=`d96efc07…`/28084 B；book sha256=`8180c782…`/34915 B），canonical `ab18b891882e4cad4fdb24fe8c705a953a74b09130fdd3ec3b4fce4e7f17a2ee` 自算=声明（seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-EVIDENCE-01/v1、无 waiver）；19 路径（4 M + 15 A，1769+/46−）全 allowed、forbidden 0、受保护 core/账本/旧证据/配置无 diff；`git diff --check S10` exit 0、task validate exit 0、被审 `check-return` 在 final worktree 重跑 exit 0（ok:true/errors 0/warnings 0/findings []）；本席实跑新测试 30/30、六文件定向 213/213、typecheck、docs:check 全部 exit 0；逐条抽验被审 C1–C6 为 met，`reserve→begin→queue/start→spawn→settle→seal` 同一 attempt 顺序、begin-after-reserve worst-case settle、attempt1/no fallback、settle error/exceeded 仍恰 seal 一次、unknown→ok=false/exit 1、双摘要与核心未改均有代码/测试/日志证据。无 P0/P1/P2 验收缺陷；未验证项（全量 2410 未由本席重跑、外部日志无 cwd/commit 绑定等）不影响本单包结论。本审计不认证整项 E1 已收口，不认证真实模型/网络/凭据/官方账单/真实预算批准/provider/外部宿主、B4 或其它包；普通 fake 证据的 unknown 未被当作 success。

## 一句话结果

PF-RUN-BUDGET-EVIDENCE-01 **ACCEPTED**：链/字节/canonical/范围/回执形式与 check-return 一致，本席实跑 30/30 与 213/213、typecheck/docs:check exit 0，被审 C1–C6 抽验 met；全量 2410/2410 仅只读 builder 提交摘要与外部日志（无 cwd/commit 绑定），红侧外部日志与提交摘要的绑定限制如实列未验证。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 固定水位、提交链与字节绑定 | met | `docs/engineering/evidence/PF-STAGE-AUD-11/chain-integrity.md`：main/审计 setup 927efab（父=S10，S10 祖先 exit 0，D 未并入 main exit 1）、S10/I/D tree、`git log --reverse S10..D` 恰 S10→I→D、worktree HEAD=D clean、回执 `verified_against=I`、task/book S10=D 字节、canonical 自算=声明（seat=Astra/output_ref/无 waiver）、19 路径 blob/sha256=worktree（mismatch 0）。 |
| C2 范围、allowed/forbidden、doc_impact 与只读边界 | met | `docs/engineering/evidence/PF-STAGE-AUD-11/scope-and-boundaries.md`：19 路径 4 M+15 A（1769+/46−）全 allowed/forbidden 0；模式 100644×18+100755×1(cli.ts)、无符号链接/二进制/重命名/依赖变更；core/旧任务证据/账本/配置/docs/kit/skills 无 diff；doc_impact 仅 note 与实际一致；回执 18 条=diff 去回执（missing/extra 空）；diff --check exit 0、task validate exit 0；旧测试仅 2 hunk 顺合同同步；own 写集仅 allowed 域。 |
| C3 被审回执形式与 check-return | met | `docs/engineering/evidence/PF-STAGE-AUD-11/check-return.md`：final worktree 重跑 `check-return --base=S10 --json` exit 0、`{ok:true,summary:{errors:0,warnings:0},findings:[]}`、stderr 0 B；回执实值 status=DONE/owner=builder-run-budget-evidence-01/last_verified=2026-12-23/verified_against=I；十节齐全+派单预算；C1–C6 均“通过”；`## 未验证`=无（本席判断在判据范围内成立，见 verdict-and-limits §4）；18 条变更文件=diff 去回执。 |
| C4 被审包 C1–C6 逐条抽验与离线实跑 | met | `docs/engineering/evidence/PF-STAGE-AUD-11/criterion-evidence.md`：1×6 表 C1–C6 均 met；本席实跑新测试 exit 0 tests 30/pass 30/fail 0/duration 18962.070292、六文件 exit 0 tests 213/pass 213/fail 0/duration 35015.144083、typecheck exit 0、docs:check exit 0；源码读回与测试断言覆盖预备顺序/失败不变量/usage/双摘要/兼容。 |
| C5 全量检查复核、未验证、单包三选一与独立性 | met | `docs/engineering/evidence/PF-STAGE-AUD-11/verdict-and-limits.md`：提交日志 new 30/30/16298.166666、targeted 213/213/36063.782708、typecheck/docs-check exit 0、task-validate exit 0、full-check-summary 2410/2410/306265.806792/FULL_EXIT=0、red-before-green 14 失败名/RED_EXIT=1/GREEN 213；外部 red 实含 30/6/24/11549.303417、full-check-2 2410/2410/FULL_EXIT=0、full-check-1 截断非结论；未验证与独立性见该文件 §§5,9。 |

## 变更文件

以下为本审计在 allowed 域内实际新增的全部证据文件（86 个；按 CR-12 回执自身不入列，说明见自决记录一节）：

- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-D-in-main.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-S10-anc-main.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-anc-I-D.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-anc-S10-I.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-canonical.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-canonical.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-canonical.out`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-canonical.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-canonical.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-capture.sh`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-chain-log.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-chain-log.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-chain-log.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-chain-raw.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-commit-D.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-commit-D.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-commit-I.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-commit-I.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-commit-S10.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-commit-S10.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-check.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-check.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-name-status.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-name-status.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-name-status.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-stat.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-stat.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-diff-stat.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-docs-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-docs-check.log`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-docs-check.seconds`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-docs-check.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-env.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-external-red-analysis.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-log-inventory.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-main-head.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-main-head.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-main-head.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-main-status-before.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-main-status-before.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-main-tree.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-new-tests.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-new-tests.log`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-new-tests.seconds`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-new-tests.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-own-check-return-green.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-own-check-return-green.json`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-own-check-return-green.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-own-check-return-red.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-own-check-return-red.json`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-own-check-return-red.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-own-runs.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-receipt-fields.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-scope.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-scope.mjs`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-scope.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-scope.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-target-check-return.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-target-check-return.json`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-target-check-return.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-target-task-validate.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-target-task-validate.json`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-target-task-validate.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted-tests.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted-tests.log`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted-tests.seconds`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted-tests.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted.log`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted.seconds`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-targeted.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-typecheck.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-typecheck.log`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-typecheck.seconds`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-typecheck.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-wt-branch.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-wt-head.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-wt-status-before.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-wt-status-before.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/aud11-wt-tree.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-11/chain-integrity.md`
- `docs/engineering/evidence/PF-STAGE-AUD-11/check-return.md`
- `docs/engineering/evidence/PF-STAGE-AUD-11/criterion-evidence.md`
- `docs/engineering/evidence/PF-STAGE-AUD-11/scope-and-boundaries.md`
- `docs/engineering/evidence/PF-STAGE-AUD-11/verdict-and-limits.md`

## 验证证据

本席独立实跑（cwd=被审 final worktree，日志在 `docs/engineering/evidence/PF-STAGE-AUD-11/`）：`node --test tests/run-budget-evidence-runner.test.ts` → exit 0（30 pass）；六文件定向 → exit 0（213 pass）；`npm run typecheck` → exit 0；`npm run docs:check` → exit 0；被审 `check-return --base=d39676f57e349778f9532d4392ddf762dc64bbe8 --json` → exit 0（ok:true/errors 0/warnings 0）。逐条源码读回与 30 个测试名见 `criterion-evidence.md`。

本席自己的回执 check-return（base=`927efab1d18f718b5424e64a49ff2779392f39b8`=审计 setup，不是被审 S10）：**先红**——初稿只列回执自身 → exit 1、ok:false、summary errors=81 / warnings=1（81 CR-12 未声明证据 error + 1 CR-12 声明回执自身未实际变更 warning）；**后绿**——按 CR-12 逐条列出全部证据文件（回执自身不入列）并在本节写明先红/后绿 → 同一命令 exit 0、ok:true、errors 0 / warnings 0、findings []。原始：`aud11-own-check-return-red.json/.exit/.stderr`、`aud11-own-check-return-green.json/.exit/.stderr`；见 `check-return.md`。

## Findings

无 P0/P1/P2 验收缺陷。证据强度限制（非阻断）：已提交 `red-before-green.log` 只列 24 个红侧失败名中的 14 个且不含 30/6/24 汇总（该汇总仅在无 cwd/commit/exit 绑定的 `/tmp/...red-before.log`）；已提交 `full-check-summary.log` 是手写摘要（原始 2410 输出仅在 `/tmp/...full-check-2.log`，有 FULL_EXIT=0、无 cwd/commit）。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 150 |
| Extension minutes | 60 |
| Source | package |
| Confidence | medium |
| Basis | 单包 E1-D 19 路径只读审计：链/字节/范围、被审 check-return、实跑 30+213、typecheck/docs:check、逐条抽验 C1–C6 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | false |
| checkReturn | true（本席回执另跑 check-return，base=审计 setup 927efab；见 `check-return.md`） |
| delivery.base | HEAD（审计 setup 927efab1d18f718b5424e64a49ff2779392f39b8） |

## 未验证

- 全量 `npm run check` 2410/2410 未由本席或 lead 独立重跑；只读 builder 已提交摘要与 `/tmp` 外部 full-check-2 日志（均无 cwd/commit 绑定）；如需独立确认由 lead 在被审 worktree 独占重跑。
- 红侧原始日志 `/tmp/pf-run-budget-evidence-01-red-before.log` 无 cwd/commit/命令/显式 exit 绑定；提交 `red-before-green.log` 只列 24 个失败名中的 14 个且不含 30/6/24 汇总；本席未在 S10 `/tmp` 副本独立重跑红侧。
- builder 所称“首次 120s 截断后确认无残留 node --test 进程再独占重跑”、OP-008 独占性、`/bin/ps` 限制未复现等过程性陈述无独立过程证据，仅记录日志表征。
- 真实模型/网络/凭据/官方账单/真实预算批准/provider/served-model/外部宿主未执行；`charged` 为 local-only 记账，不代表真实费用。
- 仅 macOS（Darwin arm64）+ Node v24.14.1 + npm 11.11.0；未在 Linux/Windows 或其它 Node 版本复跑。
- 未认证整项 E1 已收口，未重审 B1/B2/E1-C，未验证 D2/B4 或其它包；本审计不运行 gate/commit/push/merge，是否接受与 further gate 由 lead 裁量。

## 自决记录

- 决策：`verified_against` 用本审计 setup 提交 `927efab…`（不是被审 S10，也不是 dispatch 时 task JSON 的 `repo.head`=S10 作者观察）；理由：task `delivery.base=HEAD` 在审计 setup 提交上，与 PF-STAGE-AUD-10 先例一致；影响：本席 check-return 的 `--base` 用 927efab。
- 决策：`## 变更文件` 按 check-return CR-12 逐条列出全部实际新增的证据文件、不列回执自身；理由：pre-delivery #9 写“只列回执自身”，但 CR-12 的 actualChangedPaths 排除回执自身、未声明证据会 error（本席初稿实测 exit 1：errors=81/warnings=1；按 CR-12 改后 exit 0：errors 0/warnings 0，见 `check-return.md`）；影响：回执自身声明仅作前期红用例。
- 决策：不自愿重跑全量 `npm run check`；理由：本审计 C5 只要求只读复核日志，避免与并行会话冲突（OP-008）；影响：全量结果列为未验证项。

## 需要人工复核

无必须人工复核项。供 lead 裁量：外部日志的 cwd/commit/exit 绑定与已提交摘要在完整性上的限制（见未验证）；main 在审计 setup 提交 927efab（父=S10）而非 S10 本身为审计派工预期。

## 经验系统交付检查

- adopted OP-012：核验 `reserve→begin` 顺序与 begin-after-reserve 失败测试（0555 evidence root 触发 begin 失败，ledger 放 clone 外；`run.ts:1056-1098,1212-1218,1653-1677`；测试 `:727-768`），未改实现。
- adopted OP-009：核验 settle 先于 seal、seal 恰一次且失败不重试（`sealEvidenceAttempted`）、manifest/verify 回归（测试 `:564-668,978-1011`）。
- adopted OP-008：未并发重跑全量；只读 builder 独占重跑日志并记录绑定/截断限制，不把截断输出当结论。
- not adopted：OP-006/OP-010/OP-011/OP-003/OP-005/L-001（审计只读边界，相关机制/实现不在本审计动作内）。new：无新增。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

- 本审计由 root agent `lead` 派工的 DSH 子会话 `auditor-stage-11` 执行；角色=auditor，只读；未参与被审包实现、起草、自证或提交，无利益冲突。
- 所有结论来自本席独立执行的只读 git/Node 命令与 D 字节读回；未把 builder 的 DONE/C1–C6“通过”当作审计结论。
- 本席唯一写入：`docs/engineering/tasks/交付-PF-STAGE-AUD-11.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-11/**`；未修改被审内容、未 commit/push/gate。