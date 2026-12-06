---
title: 交付记录 · PF-CHECK-01-AUD
doc_type: delivery_receipt
status: AUDITED
owner: dsh-audit (DSH subagent, deepseek-v4-flash)
last_verified: 2026-12-06
verified_against: 907f9ec29892046ba874f83509ac45f09a16aae2
---

# 交付记录 · PF-CHECK-01-AUD

## Review conclusion

CHANGES_REQUESTED — C1/C2/C5/C6 are independently reproduced and C4 is selector-level plus non-blind, but C3 `REVIEW-RECORD` has a reproducible P1 CR-16 bypass: a reviewer with role `auditor` and a non-contract seat is accepted with exit 0 and `independent`.

## 一句话结果

独立审计确认了 S/D 旧包字节一致、CR-14 映射、CR-15 证据、CR-17 冲突链、两阶段回执链和质量门；C4 做到 22 个 selector 隔离运行加非盲校准，未逐例独立重建 G02–G06；C3 的 `REVIEW-RECORD` 未满足： `src/core/check-provenance.ts:1170` 只在 `role == "reviewer"` 时核对评阅席，导致 `auditor` 席可以换席签认并返回 0，且 CR-16 的若干 reasonCode 不降级逐项 `independence`。审计独立性还受同模型、非盲、无原生会话来源限制，正式来源清单未闭合。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 `INPUT-GUARD` / `LEGACY-BYTES`：坏合同跨 parser、brief、dispatch、run、managed、check-return 均退出 2，点名 `evidenceMode`，无 prompt/输出/哨兵/台账副作用；无合同与仅 dispatch_contract 两类旧包在 S/D 的 brief、dispatch、check-return stdout/stderr/exit/prompt 逐字节相同。 | **Met** | `docs/engineering/evidence/PF-CHECK-01-AUD/checks.md` C1；`raw/badmode-*`、`raw/legacy-summary.txt`、`raw/legacy-extra-field.txt` |
| C2 `RESULT-MAP`：setup 合同、已提交回执、结果唯一性与逐项映射；错挂、缺行、重复、未知、旧计划、错对象分别退出 1 / CR-14 并点名目标 ID；删除工作树合同+结果节退出 2。 | **Met** | `checks.md` C2；`raw/c2c3-WRONG-CRITERION.json` 等 8 个场景 |
| C3 `OBJECT-EVIDENCE` / `REVIEW-RECORD` / `ATTEMPT-SCOPE`：MISSING-NEGATIVE 命中 CR-15，FACT-05 命中并保持 unverified；REVIEW-REJECTS 命中 CR-16；FAILED-ANCESTOR/SAME-SESSION 命中 CR-17 conflict；六次真实尝试已从全量台账核对，但**评阅席换席可绕过 CR-16（F-01）**，且逐项 `independence` 未随 CR-16 降级（F-02）；独立来源清单未闭合。 | **Not met** | `checks.md` C3；`raw/c2c3-REVIEW-SEAT-MISMATCH.json`（exit 0）、`raw/c2c3-REVIEW-REJECTS.json`、`raw/c2c3-FAILED-ANCESTOR.json`；`provenance.md` |
| C4 `MATRIX-CALIBRATION`：B01–B16、G01–G06 共 22 个 selector 逐个隔离运行均 1/1 通过，并对照 matrix 的输入、内层退出、规则和定位；B07 FALSE-GREEN 剥离后为 unverified；PF-EFF-07 六例以原 scorer 复算，审计自己的非盲判断 3/0/3/0，builder 混合回放 2/1/2/1、FP `CAL-05`、FN `CAL-06`。**限制**：G02–G06 未逐例独立重建，校准非盲。 | **Met with limitation** | `docs/engineering/evidence/PF-CHECK-01-AUD/matrix.md`；`raw/matrix/*.log`；`raw/cal-audit-nonblind.log`、`raw/cal-correct.log`、`raw/cal-mixed.log` |
| C5 `RECEIPT-CHAIN`：临时 Git 仓库用真实 CLI 演练 pending 退出 1、无独审的 pass 退出 1、独审齐备且仅改回执退出 0、D 后夹带 `extra.txt` 触发 FACT-03 退出 1；真实 R 阶段复现 9 个 CR-15 + 7 个 CR-17 + 1 个 CR-12 warning；R 回执的 15/1 是成功 attempt 落账前的计数。 | **Met** | `docs/engineering/evidence/PF-CHECK-01-AUD/receipt-chain.md`；`raw/c5-*.json`、`raw/stage-checkreturn-real-ledger.json` |
| C6 `QUALITY-SCOPE`：干净 D checkout 上 typecheck、73/73、84/84、1098/1098、docs:check、npm run check、git diff --check 全部退出 0；S..D 恰 16 条路径，均在 allowed_paths，无 forbidden；DESIGN §6.2.1/§6.3.1/§7/§16 与行为一致（F-02 的逐项措辞差异除外）。 | **Met** | `docs/engineering/evidence/PF-CHECK-01-AUD/quality.md`；`raw/c6-*.log`、`raw/c6-changed-paths.txt` |

### 九项检查

| checkId | 独立结论 | 依据 |
|---|---|---|
| INPUT-GUARD | Met | 六入口 exit 2，字段 `evidenceMode`，零副作用 |
| LEGACY-BYTES | Met | 两类旧包 S/D 字节一致 |
| RESULT-MAP | Met | 六类错误均 CR-14/1，目标 ID 点名 |
| OBJECT-EVIDENCE | Met | MISSING-NEGATIVE CR-15；FACT-05 unverified |
| REVIEW-RECORD | **Not met** | F-01 换席绕过 CR-16；F-02 逐项不降级 |
| ATTEMPT-SCOPE | Met（规则）/未闭合（来源） | FAILED-ANCESTOR/SAME-SESSION conflict；六次尝试可核对，但无 session/blind 原件 |
| MATRIX-CALIBRATION | Met with limitation | 22 selector + scorer 复算；G02–G06 未独立重建、非盲 |
| RECEIPT-CHAIN | Met | 1→0→1 与真实 R |
| QUALITY-SCOPE | Met | 1098/1098 等 |

## 变更文件

- `docs/engineering/evidence/PF-CHECK-01-AUD/checks.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/fixtures/build-provenance.mjs`
- `docs/engineering/evidence/PF-CHECK-01-AUD/fixtures/cal-audit-nonblind.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/fixtures/matrix-b07-stripped.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/fixtures/rebuild-chain.mjs`
- `docs/engineering/evidence/PF-CHECK-01-AUD/fixtures/rebuild-formal.mjs`
- `docs/engineering/evidence/PF-CHECK-01-AUD/matrix.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/907f9ec29892046ba874f83509ac45f09a16aae2.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/sources/PF-CHECK-01/agent-runs-excerpt.jsonl`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/sources/PF-CHECK-01/audit-checks.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/sources/PF-CHECK-01/audit-matrix.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/sources/PF-CHECK-01/audit-quality.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/sources/PF-CHECK-01/audit-receipt-chain.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/sources/PF-CHECK-01/audit-seat.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/provenance/sources/PF-CHECK-01/dispatch-inventory.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/quality.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/audit-checkreturn.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/audit-checkreturn.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/bad-mode-builder-probe.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-after-files.txt`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-after-sha.txt`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-before-files.txt`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-before-sha.txt`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-brief.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-brief.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-brief.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-checkreturn.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-checkreturn.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-checkreturn.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-dispatch.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-dispatch.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-dispatch.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-managed.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-managed.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-managed.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-parser.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-parser.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-parser.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-run.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-run.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/badmode-run.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-CONTROL.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-DELETED-CONTRACT-WORKTREE.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-DUPLICATE-ROW.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-DUPLICATE-SECTION.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-FACT05-BLOB.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-FAILED-ANCESTOR.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-MISSING-NEGATIVE.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-MISSING-ROW.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-OLD-PLAN.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-REVIEW-BAD-BLOB.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-REVIEW-MISSING.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-REVIEW-REJECTS.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-REVIEW-SEAT-MISMATCH.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-REVIEW-SELF.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-REVIEW-TEMPLATE.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-SAME-SESSION.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-UNKNOWN-ROW.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-WRONG-CRITERION.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-WRONG-OBJECT.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c2c3-run.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c5-GREEN.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c5-PASS-WITHOUT-REVIEW.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c5-PENDING.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c5-STRAY-FILE.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c5-run.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c6-diffcheck.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c6-docscheck.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c6-npmcheck.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c6-npmtest.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c6-tests-1.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c6-tests-2.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/c6-typecheck.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/cal-audit-nonblind.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/cal-correct.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/cal-mixed.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/head-checkreturn.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/head-checkreturn.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy-extra-field.txt`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy-summary.txt`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-legacy-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-legacy-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-legacy-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-legacy-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-legacy-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-legacy-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-sealed-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-sealed-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-sealed-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-sealed-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-sealed-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-sealed-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-validseal-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-validseal-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-validseal-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-validseal-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-validseal-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/brief-validseal-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-legacy-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-legacy-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-legacy-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-legacy-EXTRA.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-legacy-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-legacy-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-legacy-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-sealed-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-sealed-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-sealed-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-sealed-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-sealed-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-sealed-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-validseal-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-validseal-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-validseal-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-validseal-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-validseal-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/check-return-validseal-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-legacy-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-legacy-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-legacy-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-legacy-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-legacy-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-legacy-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-sealed-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-sealed-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-sealed-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-sealed-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-sealed-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-sealed-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-validseal-D.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-validseal-D.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-validseal-D.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-validseal-S.exit`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-validseal-S.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/dispatch-validseal-S.stdout`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/prompt-legacy-D.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/prompt-legacy-S.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/prompt-validseal-D.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/legacy/prompt-validseal-S.md`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B01.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B02.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B03.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B04.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B05.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B06.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B07.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B08.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B09.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B10.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B11.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B12.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B13.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B14.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B15.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/B16.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/G01.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/G02.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/G03.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/G04.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/G05.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/matrix/G06.log`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/provenance-parse-check.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/provenance-parse-check.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn-real-ledger.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn.json`
- `docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn.stderr`
- `docs/engineering/evidence/PF-CHECK-01-AUD/receipt-chain.md`
- `docs/engineering/tasks/交付-PF-CHECK-01-AUD.md`

## 验证证据

### 先红（阶段回执 / 无独审）

`node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/PF-CHECK-01.task.json --receipt=docs/engineering/tasks/交付-PF-CHECK-01.md --base=5c7d3127f288110f6073771117db932a000651d9 --json` in the R checkout with the real six-row ledger copied into an isolated `FLOW_HOME` exits **1**, `summary.errors=16`, `warnings=1`; all nine rows `pending_review/unverified`; CR-17 names the manifest and six attempts. Raw: `raw/stage-checkreturn-real-ledger.json`.

The independent C5 fixture reproduces the same red-before-green pair with the same command shape: pending exit **1**, premature pass exit **1**, after the closed manifest and receipt-only commit exit **0** (`summary.errors=0`), then `extra.txt` exit **1** with FACT-03 naming `extra.txt`. Raw: `raw/c5-PENDING.json` → `raw/c5-GREEN.json` → `raw/c5-STRAY-FILE.json`.

### 后绿（审计夹具 / 正常入口）

`raw/c2c3-CONTROL.json` exits **0** with `summary.errors=0` and both rows `executed/pass/independent`; the same harness then mutates one condition at a time. `raw/c6-npmtest.log` and `raw/c6-npmcheck.log` exit **0** with `1098/1098`; `raw/c6-typecheck.log`, `raw/c6-docscheck.log`, `raw/c6-diffcheck.log` exit **0**.

### 反例（P1）

`raw/c2c3-REVIEW-SEAT-MISMATCH.json`: the same green fixture, only the reviewer attempt’s `seat` changed from `lead` to `other-seat` (role stays `auditor`). Expected 1 / CR-16; actual **exit 0**, no findings, both rows `executed/pass/independent`. This is the concrete F-01 counterexample.

### 命令与退出码

| Command | Exit | Note |
|---|---|---|
| `node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts` | 0 | 73/73 |
| `node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts` | 0 | 84/84 |
| `npm run typecheck` | 0 | clean |
| `npm test` | 0 | 1098/1098 |
| `npm run docs:check` | 0 | v4.6 / 0.1.0 |
| `npm run check` | 0 | 1098/1098 |
| `git diff --check` / `git diff --check S D` | 0 | silent |
| `node docs/engineering/evidence/PF-CHECK-01-AUD/fixtures/rebuild-formal.mjs <D-cli> <out>` | 0 | harness; CONTROL 0, negatives 1/2 |
| `node docs/engineering/evidence/PF-CHECK-01-AUD/fixtures/rebuild-chain.mjs <D-cli> <out>` | 0 | harness; 1→0→1 |
| `node tests/fixtures/pf-eff-calibration/score.mjs --findings=…/cal-audit-nonblind.json --pretty` | 0 | 3/0/3/0 |
| `node tests/fixtures/pf-eff-calibration/score.mjs --findings=…/cal-mixed.json --pretty` | 1 (expected) | 2/1/2/1 |

## 未验证

- **PF-CHECK-01 final provenance is not closed.** The six attempts’ rows have no runner `sessionRef` and the real ledger has no session file; the audit seat is a self-declared DSH subagent with no native session/`parentSessionRef` file and **no blind input** (the seat read the builder receipt/matrix/observations before review). The audit inventory is `closed:false`; it parses (validation shows `MANIFEST_NOT_CLOSED` + six `MISSING_SESSION_REF`, not `MANIFEST_INVALID`) but cannot be installed as a passing manifest. A genuinely blind independent seat and a closed inventory are required; lead must complete this.
- **Real-clone R worktree.** The sandbox denies `git worktree add` outside the workspace (`.git/worktrees` write is `Operation not permitted`), so the R replay used a temp clone plus a byte-for-byte copy of the real external `agent-runs.jsonl`/`quota.jsonl` in an isolated `FLOW_HOME`. The copied ledger is the real six-row ledger; the clone/slug difference is why the first temp run showed 10 errors (only manifest-missing) instead of 16. Lead should rerun at the real clone/R worktree and confirm the 16/1 count.
- **C4 blind calibration is not blind.** The six blind-pack cases were read by a seat that had already seen the sealed manifest/answers; the scorer replay is non-blind (3/0/3/0) and carries the small-n warning. A true blind handoff by lead remains open.
- **G02–G06** were run through the builder’s selectors and inspected at the assertion level, not rebuilt as independent CLI fixtures (the audit harness does rebuild B10/B12-shaped, same-session, failed-ancestor and seat-mismatch cases). The matrix’s exact G02 shared-file shape remains builder-test evidence.
- **Platform.** Only macOS arm64 / Node 24.14.1; Windows/Linux were not run.
- **Final builder check-return.** This audit does not run `gate`, does not fix F-01/F-02 and does not install sources. The builder receipt remains red by design until the fix, a new D and a closed provenance manifest exist.
- **Commit is blocked by the execution sandbox.** `git add`/`git commit` failed with `fatal: Unable to create '…/project-flow/.git/worktrees/project-flow-check01-aud/index.lock': Operation not permitted` (the worktree’s `.git` is outside the writable workspace, and approval escalation is disabled). The audit task’s `delivery.requireCommit=true` is therefore not satisfied by this executor; the audit delivery layer/lead must stage and commit the listed files on the audit branch. This receipt’s `check-return` was run against the working-tree files with `--base=8c40896`; after the commit it should be rerun (same command) to bind the committed bytes.

## 自决记录

- 采用 `A = 8c40896`（执行开始时 `git rev-parse HEAD`）作为本审计包自己的 `--base`，而不是任务包 `repo.head=4048571`；任务书 §1 明确 A 在执行开始时固定，且 4048571 早于审计任务包提交。
- 真实 R 重放使用临时 clone + 真实外部台账字节副本；`git worktree add` 因沙箱拒绝写 `.git/worktrees` 失败，未绕过沙箱。该限制已写入 `## 未验证`。
- `## 变更文件` 列出全部审计证据文件而不只列回执：任务书 §6.4 要求逐一列实际交付文件，且 `check-return` 的 CR-12 会把未声明的实际文件判 error；这与派单硬检查第 9 条“只列回执”的字面要求冲突，按任务书与强制 check-return 的具体要求处理，特此记录。
- 审计席作为 DSH subagent 运行，没有 `flow run` 台账行；`provenance.md` 以 `kind:session` 自述记录，并明确标注无原生来源、非盲、同模型。
- 只读边界：未改 `src/**`、`tests/**`、`docs/DESIGN.md`、PF-CHECK-01 任务包/回执、plans/review/ledger、真实 provenance 根；未执行 gate/push/生产/KIE。
- 提交尝试被沙箱阻断：`git add/commit` 需写工作区外的 `…/project-flow/.git/worktrees/project-flow-check01-aud/index.lock`，返回 `Operation not permitted`；未绕过沙箱、未改 `.git`。因此 `requireCommit=true` 由审计交付层/lead 完成，回执与证据已在工作树中。

## 需要人工复核

- **审计席独立性**：本席与失败/成功的 DSH 实现尝试同为 `deepseek-v4-flash`，且已读 builder 证据，非盲。请 lead 判断是否接受本席的独立判断，或按任务书另发 `grok-47-ro` 盲包复核。若同模型/非盲不可接受，九项独立确认仍不完整。
- **F-01 的处置**：是否要求 builder 在 `src/core/check-provenance.ts` 修复并对 `auditor`、`reviewer`、`lead`、`human` 全部非实现者角色核对 `seat === check.reviewer`，形成新 D 后重新取证。
- **F-02 的处置**：是否要求 CR-16 的任一 reasonCode 都降级逐项 `independence`/`outcome`，并同步 DESIGN 的逐项措辞。
- **正式来源安装与最终 check-return**：lead 需在真实 clone 的受控根安装闭合清单、更新 builder 回执（仅回执提交、`facts.head=D`）并运行最终 `check-return --base=S`；本审计不代签。
- **H 与审计分支不得并入 builder 链**：`4048571` 只改任务书 owner；若进入最终链，FACT-03/FACT-04 会红，lead 必须从 R 建仅回执子提交。
- **利益冲突**：本席未参与 PF-CHECK-01 实现；本席编写了审计探针与夹具，未改产品代码或 builder 证据。
- **提交与环境**：请在可写 `.git` 的审计交付层执行 `git add`/`git commit`（仅本回执 `## 变更文件` 所列路径，不 push），提交后用 `--base=8c40896` 重跑本审计包 `check-return`，确认 committed bytes 仍 `errors=0`。

## 经验系统交付检查

- **采用 L-001**：同一坏合同在 parser、brief、dispatch、run、managed、check-return 六个入口使用同一输入，验证判定一致性；落点为 `checks.md` C1 与 `raw/badmode-*`。
- **采用 L-002**：每个拒绝探针从同一 CONTROL 起步，只改一个条件；落点为 `rebuild-formal.mjs` 的 CONTROL/负例对与 `rebuild-chain.mjs` 的 1→0→1。
- **未采用 OP-006**：本包重点是审计证据与来源，不另造 `doc_impact` 机制。
- **新增**：无新增（未写 `GEN-PF-CHECK-01-AUD.md`；F-01 是项目实现缺陷，不是通用经验）。

## 本次发现

无新增

## Findings

- **F-01 (P1)** — `src/core/check-provenance.ts:1170`: the seat comparison is guarded by `revAttempt.role === 'reviewer'`. A reviewer with `role: "auditor"` (the intended audit seat in G06) and `seat` different from the contract’s `checks[].reviewer` is not rejected; the green fixture returns exit 0, no findings, `independent`. Fact: `raw/c2c3-REVIEW-SEAT-MISMATCH.json`. Impact: a non-approved audit seat can sign off; CR-16’s “角色不符合合同” does not fire for the role the task book actually uses. Recommendation: compare `revAttempt.seat` with `check.reviewer` for every review actor that is not builder/ops (or for all actors, keeping builder/ops as `conflict`), and add this case to B09/B10/G04.
- **F-02 (P2)** — `src/core/check-provenance.ts:1111-1125` and `1287-1298`: `REVIEW_DECISION_REJECT`, `REVIEW_DECISION_UNVERIFIED`, `REVIEW_BLOB_MISMATCH`, `REVIEW_CHECK_MISMATCH`, `REVIEW_EVIDENCE_PATH_MISMATCH`, `REVIEW_OBJECT_MISMATCH`, `REVIEW_TEMPLATE_OR_EMPTY`, `REVIEW_LOCATOR_INCOMPLETE` and seat mismatch add reason codes but are not in the final downgrade list. The overall result is exit 1, but the per-item row can still be `outcome: "pass", independence: "independent"` (observed in `raw/c2c3-REVIEW-REJECTS.json`, `raw/c2c3-REVIEW-BAD-BLOB.json`, `raw/c2c3-REVIEW-TEMPLATE.json`). Impact: the per-item `checkCoverage` contradicts the review and DESIGN line 1105 (“the aggregate count never replaces a per-check verdict”); a 01B consumer that reads the row rather than `ok` can be misled. Recommendation: if any CR-16 reason code is present, set `independence` to `unverified` (or `conflict` where role/lineage conflicts), and set `outcome` to `unverified` for reject/unverified/mismatch.
- **F-03 (P2)** — `docs/engineering/tasks/交付-PF-CHECK-01.md:59` claims `summary.errors=15`, warnings=1. Current replay at R with the real six-row ledger gives `errors=16`, warnings=1; the extra CR-17 is the successful DSH attempt `57c0d058` that the runner appends after the builder process exits. The stage red is correct; only the count is not reproducible without the cutoff. Recommendation: state the collection time/command version or use a post-exit replay when citing the count.

## 需要决定

- needs: lead
- blocking: true
- question: PF-CHECK-01 是否按 CHANGES_REQUESTED 退回，先修 F-01（auditor 评阅席绕过 CR-16）与 F-02（逐项不降级），再形成新 D 并重取证？
- options: A) 退回修复并重跑九项；B) 接受为已知 P1 风险并另开修复包；C) 仅修 F-01，F-02 作为 P2 记录。
- recommendation: A。F-01 是 CR-16 的完整绕过（exit 0），不是可接受的形式问题；F-02 使逐项覆盖与 DESIGN 冲突，建议同批修复。
- consequence: 选 A 则 PF-CHECK-01 需新 D、新回执、重新独审和最终 check-return；选 B/C 需 lead 在批次裁决中明确承担该风险并记录残余。
