---
title: 交付记录 · PF-CHECK-01-FIX
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-dsh
last_verified: 2026-12-06
verified_against: 2e3cac8b26b766f1afd39e48d02c44d7d4d00a39
---

# 交付记录 · PF-CHECK-01-FIX

## 一句话结果

按 3ae9f21 裁决关闭 F-01、F-02、F-03：四个非实现角色统一校验合同评阅席，17 个 CR-16 原因码全部投影到逐项 `outcome`/`independence`（已证冲突优先 `conflict`），旧阶段计数以退出后六行台账复算为 16 errors + 1 warning；实现、测试、DESIGN、证据与经验提案已完成并通过全量回归；Grok 4.7 只读独立复核四项均 confirm，最终 `check-return` 由 lead 在本回执提交后执行。

## 变更文件

- `src/core/check-provenance.ts`
- `tests/check-provenance.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/experience/GEN-PF-CHECK-01-FIX.md`
- `docs/engineering/evidence/PF-CHECK-01-FIX/observations.json`
- `docs/engineering/evidence/PF-CHECK-01-FIX/stage-count.md`
- `docs/engineering/evidence/PF-CHECK-01-FIX/regression.md`
- `docs/engineering/evidence/PF-CHECK-01-FIX/red-focused.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/green-focused.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/check-provenance.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/t1-targeted.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/t2-targeted.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/t3-matrix.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/t4-receipt-chain.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/bad-mode-probe.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/cal-correct.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/cal-mixed.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/npm-test.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/docs-check.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/npm-check.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/typecheck.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/diff-check.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/diff-cached-check.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/diff-check-base.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/probe-seat-control.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/probe-seat-wrong.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/probe-cr16-control.log`
- `docs/engineering/evidence/PF-CHECK-01-FIX/probe-cr16-reject.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 `SEAT-MATRIX` | 完成（独立复核通过）。auditor、reviewer、lead、human 用合同席 `lead` 时内层退出 0，目标行 `pass/independent`；四者逐一改为 `other-seat` 后内层退出 1，CR-16 + `REVIEW_SEAT_MISMATCH`，目标行 `unverified/unverified`。builder、ops 评阅仍为 `REVIEW_ACTOR_IS_BUILDER` + `independence=conflict`；owner 席与错席+谱系冲突均保留 `conflict`。 | `docs/engineering/evidence/PF-CHECK-01-FIX/observations.json`；`tests/check-provenance.test.ts` 的 `C1 SEAT-MATRIX ...` 用例；`probe-seat-control.log`、`probe-seat-wrong.log` |
| C2 `CR16-ROW` | 完成（独立复核通过）。17 个 CR-16 reason code 各有具名负例，断言内层退出 1、CR-16、目标 `checkId`、`reasonCodes`、`outcome`、`independence`；reject/unverified/各类 mismatch/模板/缺定位均降为 `unverified`，已证角色/席位/谱系冲突为 `conflict`，`REVIEW_CONFIRM_ON_FAIL` 保持 `fail`。覆盖提前返回（reject + actor not found 两码并存）与 `REJECT-WITH-PASS`（另一合法行保持 `pass/independent`）。`docs/DESIGN.md` 已同步两列、冲突优先级与原因码解释。 | `observations.json`；`tests/check-provenance.test.ts` 的 `C2 CR16-ROW ...` 用例；`docs/DESIGN.md` 的 CR-16 per-check downgrade 段；`green-focused.log` |
| C3 `STAGE-COUNT` | 完成（文档，独立复核通过）。记录原 `R=90e2a18...`、原 `S=5c7d312...`、原命令、退出后六行台账截止条件与归档原件 `619b9de`。复算为退出 1、16 errors（9 CR-15 + 7 CR-17）、1 CR-12 warning；成功 DSH attempt `57c0d058` 对应额外 CR-17 可直接定位；旧回执的 15 与审计原件未改。 | `docs/engineering/evidence/PF-CHECK-01-FIX/stage-count.md`；`git show 619b9de:.../stage-checkreturn-real-ledger.json` 的 jq 复算 |
| C4 `REGRESSION-SCOPE` | 完成（独立复核通过）。原 C1/C2/C4/C5/C6 无回退；扩充 B09/B10/G04，新增四角色错席与 17 个 CR-16 code 的具名负例；定向测试、全量 `npm test`、`npm run docs:check`、`npm run check`、`git diff --check`、`git diff --check A` 均退出 0。实际计数与完整矩阵见证据。 | `docs/engineering/evidence/PF-CHECK-01-FIX/regression.md`；`t1-targeted.log`、`t2-targeted.log`、`t3-matrix.log`、`t4-receipt-chain.log`、`npm-test.log`、`npm-check.log`、`docs-check.log` |

## 验证证据

**先红（实现前，同一选择器）。**

```
node --test --test-name-pattern='^(B09:|B10:|G04:|G06:|C1 SEAT-MATRIX|C2 CR16-ROW)' tests/check-provenance.test.ts
```

`red-focused.log` 实际输出：exit `1`，tests `35` / pass `6` / fail `29`。关键失败：

```
0 !== 1   (auditor wrong seat returned inner exit 0)
+ 'pass'  - 'unverified'   (REVIEW_ACTOR_IS_BUILDER outcome still pass)
+ 'independent' - 'unverified'   (REVIEW_DECISION_REJECT independence still independent)
```

**后绿（修复后，同一选择器）。**

```
node --test --test-name-pattern='^(B09:|B10:|G04:|G06:|C1 SEAT-MATRIX|C2 CR16-ROW)' tests/check-provenance.test.ts
```

`green-focused.log` 实际输出：exit `0`，tests `35` / pass `35` / fail `0`。整个文件 `check-provenance.log` 为 tests `41` / pass `41` / fail `0`。

**全量回归（实际计数）。**

- `node --test tests/check-provenance.test.ts tests/check-contract.test.ts tests/receipt.test.ts tests/check-return.test.ts`：exit 0，tests 104 / pass 104 / fail 0（`t1-targeted.log`）。
- `node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts`：exit 0，tests 84 / pass 84 / fail 0（`t2-targeted.log`）。
- `node --test --test-name-pattern='^(B(0[1-9]|1[0-6])|G0[1-6]):' tests/check-contract.test.ts tests/check-provenance.test.ts`：exit 0，tests 22 / pass 22 / fail 0（`t3-matrix.log`）。
- `node --test --test-name-pattern='^C5 RECEIPT-CHAIN' tests/check-contract.test.ts`：exit 0，tests 1 / pass 1 / fail 0（`t4-receipt-chain.log`）。
- `PF_ROOT=$PWD bash docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh`：exit 0；dispatch exit 2、run exit 2，均点名 `check_contract.checks[0].evidenceMode`，无 prompt/输出/哨兵/台账副作用（`bad-mode-probe.log`）。
- 校准：`cal-correct.json` exit 0，6/6 matched，TP 3 / FN 0 / TN 3 / FP 0；`cal-mixed.json` exit 1，TP 2 / FN 1 / TN 2 / FP 1，FP `CAL-05`、FN `CAL-06`（`cal-correct.log`、`cal-mixed.log`）。
- `npm test`：exit 0，tests 1129 / pass 1129 / fail 0 / cancelled 0 / skipped 0 / todo 0（`npm-test.log`）。
- `npm run docs:check`：exit 0，启动包 v4.6、工具 0.1.0（`docs-check.log`）。
- `npm run check`：exit 0，typecheck 通过且 1129/1129 通过（`npm-check.log`）。
- `git diff --check`、`git diff --cached --check`、`git diff --check b585cb81e87068336ebb904950748a3917f4c3c7`：均 exit 0（`diff-check*.log`）。

**阶段自检（预期红）。** 在临时对象库上执行 `check-return --base=A --json`：exit `1`，`summary.errors=5`（4 条 CR-15 `pending_review` + 1 条 CR-17 缺独立来源清单），`warnings=1`（回执自列 `## 变更文件` 的 CR-12 提示）；无 CR-14、FACT 或 CR-16 结构错误。这与两阶段设计相符；lead 在真实仓库取回对象、闭合清单并补入独立评阅后重跑。

**阶段重放（C3）。**

```
PF_STAGE_RAW=docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn-real-ledger.json
git show "619b9de:$PF_STAGE_RAW" | sed -n '1p' | jq -e '...'
test "$(git show "619b9de:$PF_STAGE_RAW" | tail -n 1)" = 'EXIT=1'
```

`jq -e` 输出 `true`，第二条 `test` exit 0；归档 `summary` 为 errors 16 / warnings 1，CR-15 9、CR-17 7、CR-12 warning 1，`attemptsConsidered` 6，`57c0d058` exit 0 且对应一条 CR-17。

**差异范围。** `git diff --name-status A D_FIX` 为 28 条路径，全部在 `allowed_paths`：3 条实现/测试/DESIGN，1 条经验提案，24 条 FIX 证据日志/文档；无 `forbidden_paths`。回执本身是独立的 R_FIX 提交。`D_FIX` 的变更文件清单与 `## 交付事实` 的 `changedCount=28` 一致。

## 交付事实

```json
{
  "base": "b585cb81e87068336ebb904950748a3917f4c3c7",
  "head": "2e3cac8b26b766f1afd39e48d02c44d7d4d00a39",
  "changedCount": 28,
  "commands": [
    { "command": "node --test tests/check-provenance.test.ts tests/check-contract.test.ts tests/receipt.test.ts tests/check-return.test.ts", "exitCode": 0, "total": 104, "passed": 104, "failed": 0 },
    { "command": "node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts", "exitCode": 0, "total": 84, "passed": 84, "failed": 0 },
    { "command": "node --test --test-name-pattern='^(B(0[1-9]|1[0-6])|G0[1-6]):' tests/check-contract.test.ts tests/check-provenance.test.ts", "exitCode": 0, "total": 22, "passed": 22, "failed": 0 },
    { "command": "node --test --test-name-pattern='^C5 RECEIPT-CHAIN' tests/check-contract.test.ts", "exitCode": 0, "total": 1, "passed": 1, "failed": 0 },
    { "command": "npm test", "exitCode": 0, "total": 1129, "passed": 1129, "failed": 0 },
    { "command": "npm run docs:check", "exitCode": 0 },
    { "command": "npm run check", "exitCode": 0, "total": 1129, "passed": 1129, "failed": 0 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/PF-CHECK-01-FIX/observations.json", "blob": "bdbb40005c9484761798f3057662160719db7ac5" },
    { "path": "docs/engineering/evidence/PF-CHECK-01-FIX/stage-count.md", "blob": "8e7e46fb9e341a23f1960d7f96104ae6753855cd" },
    { "path": "docs/engineering/evidence/PF-CHECK-01-FIX/regression.md", "blob": "54249d66837081cd5053b8cbd586ad69616b64cc" }
  ]
}
```

## 检查结果

```json
{
  "schemaVersion": 1,
  "taskId": "PF-CHECK-01-FIX",
  "planVersion": 1,
  "objectVersion": "2e3cac8b26b766f1afd39e48d02c44d7d4d00a39",
  "results": [
    {
      "checkId": "SEAT-MATRIX",
      "criterionId": "C1",
      "state": "executed",
      "outcome": "pass",
      "evidencePath": "docs/engineering/evidence/PF-CHECK-01-FIX/observations.json",
      "executedBy": "builder-dsh-pf-check-01-fix",
      "reviewRef": "grok-review-SEAT-MATRIX"
    },
    {
      "checkId": "CR16-ROW",
      "criterionId": "C2",
      "state": "executed",
      "outcome": "pass",
      "evidencePath": "docs/engineering/evidence/PF-CHECK-01-FIX/observations.json",
      "executedBy": "builder-dsh-pf-check-01-fix",
      "reviewRef": "grok-review-CR16-ROW"
    },
    {
      "checkId": "STAGE-COUNT",
      "criterionId": "C3",
      "state": "executed",
      "outcome": "pass",
      "evidencePath": "docs/engineering/evidence/PF-CHECK-01-FIX/stage-count.md",
      "executedBy": "builder-dsh-pf-check-01-fix",
      "reviewRef": "grok-review-STAGE-COUNT"
    },
    {
      "checkId": "REGRESSION-SCOPE",
      "criterionId": "C4",
      "state": "executed",
      "outcome": "pass",
      "evidencePath": "docs/engineering/evidence/PF-CHECK-01-FIX/regression.md",
      "executedBy": "builder-dsh-pf-check-01-fix",
      "reviewRef": "grok-review-REGRESSION-SCOPE"
    }
  ]
}
```

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 180 |
| Extension minutes | 90 |
| Source | package |
| Confidence | medium |
| Basis | 改动集中在来源判定模块，主要工时用于逐个 CR-16 分支取证、席位矩阵和全量回归。 |
| Primary | dsh-deepseek |
| Fallback identities | codex-sol, codebuddy-hy4 |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true |
| checkReturn | false |
| delivery.base | HEAD (`A`) |

## 未验证

- **Grok 复核范围**：独立复核为只读代码/证据审阅，未由 Grok 执行测试进程；自动化证据由 builder 生成，lead 在真实仓库重跑 `npm run check`（1129/1129）与 `git diff --check`，但未另派 dsh-audit 进程执行第二套回归。该限制不影响四项证据的可复算性，但不等同于双执行器交叉验证。
- **校准限制**：六例校准是 builder 侧非盲重放，样本量 6；G02–G06 未由本 builder 独立重建，均有既有审计记录的非盲/小样本限制。
- **C3 只做归档复算**：本次没有重跑真实阶段 CLI（原阶段环境已变化）；依据是 `619b9de` 归档的六行台账报告及其 `EXIT=1` 末行，`stage-count.md` 记录了口径与复算命令。
- **提交落点**：`D_FIX`/`R_FIX` 由执行器在临时对象库创建，lead 已从 bundle 取回并推进真实分支；取回动作和 blob 绑定已由 `git log`、`git diff --name-status A D_FIX` 与最终 `check-return` 复核。

## 自决记录

- **统一非实现角色的评阅席校验**：把 `role === 'reviewer'` 的席位比较改为除 builder/ops 外的所有角色；理由是 auditor 才是原任务的真实评阅席，F-01 的完整绕过正是从这里发生。builder/ops 仍先走 `REVIEW_ACTOR_IS_BUILDER`，避免席位码掩盖角色冲突。
- **CR-16 逐项投影用集合而不是列举**：新增 `addCr16` 记录本次检查实际命中的 CR-16 原因码，最终 `independence` 用集合判断，`outcome` 由 `effectiveOutcome()` 统一降级；这样后续新增原因码不会再次漏降。已报 `fail` 的检查保持 `fail`，避免把失败洗成 unverified。
- **临时对象库提交**：真实 gitdir 不可写时，选择在 `/tmp` 创建真实 Git 对象链（`D_FIX` 父提交为 A，`R_FIX` 父提交为 D_FIX），而不是伪造 SHA 或直接放弃 commit；对象内容、父子关系和 blob 均可由 lead 取回校验。
- **`changedCount` 排除回执**：按任务书要求，`facts.changedCount=28` 只计 `D_FIX`，回执由 R_FIX 单独提交。

## 独立复核

- 复核人：`grok-47-ro`，模型 `grok-4.7`，只读沙箱，sessionRef `grok:pf-check-01-fix:review-20261206T0916+08`。
- 复核对象：`A..D`（`b585cb8..2e3cac8`）的 `src/core/check-provenance.ts`、`tests/check-provenance.test.ts`、`docs/DESIGN.md`、FIX 证据与任务包 `check_contract`。
- 复核结论：四项均 `confirm`。
  - `SEAT-MATRIX`：四个非实现角色均走合同席校验；错席产生 `REVIEW_SEAT_MISMATCH` 与逐项 `unverified`；builder/ops 保持 conflict。
  - `CR16-ROW`：代码中 17 个 `addCr16` 产生点与 17 个具名负例一一对应；`REJECT-WITH-PASS` 只降目标行，另一合法行保持 `pass/independent`。
  - `STAGE-COUNT`：按 `619b9de` 归档复算为 16 errors / 1 warning（9 CR-15 + 7 CR-17），并定位成功 DSH attempt `57c0d058`。
  - `REGRESSION-SCOPE`：原五项判据、四角色、17 个 CR-16 code、质量命令与 28 条 `A..D` 路径均在矩阵内，无 forbidden 路径。
- 复核证据：`/Users/zhuzhaoqi/.project-flow/provenance/projects/project-flow-618be4ea66ffff2f/pf-check-01-fix/grok-review.json`；manifest `.../2e3cac8b26b766f1afd39e48d02c44d7d4d00a39.json`，`closed=true`。
- lead 复核：`npm run check` 1129/1129，`npm run docs:check` 通过，`git diff --check A D_FIX` 通过；随后由 lead 运行最终 `check-return --base=A`。

## 需要人工复核

- 无。

## 经验系统交付检查

- **采用 L-002**：对四个非实现角色和 17 个 CR-16 原因码均用“同一干净对照 + 单变量反例”成对锁定；每个负例同时断言外层测试退出码和内层 `check-return` 的目标行，而不是只看聚合 findings。证据：`C1 SEAT-MATRIX ...` 与 `C2 CR16-ROW ...` 用例。
- **未采用 L-001**：本次只改同一来源判定模块，不需要重构多个命令入口；跨入口重构会扩大写集并超出 `allowed_paths`。
- **新增通用提案**：`docs/engineering/experience/GEN-PF-CHECK-01-FIX.md`（聚合拒绝必须投影到逐项结论；已脱敏为通用表述，仅作提案，不改 `docs/kit`）。
- **本次发现**：见下节六字段。

## 本次发现

- 触发信号: 校验器同时输出聚合错误总数和逐项结论行，但新增的拒绝原因只进入聚合 findings，目标行仍显示通过或独立。
- 一句话结论: 每个拒绝原因码都必须映射到受影响行的结果列；先降为 unverified，只有已证角色、身份或谱系冲突才升为 conflict，聚合计数不能替代逐项结论。
- 证据: `docs/engineering/evidence/PF-CHECK-01-FIX/regression.md` 的 17 个具名负例、`REJECT-WITH-PASS` 对照和四角色席位矩阵；`green-focused.log` 为 35/35 通过。
- 适用范围: 任何同时提供总体通过/失败和逐项明细的验收脚本、评分器、门禁或覆盖率报告，尤其是下游只读逐项行的消费方。
- 失效条件: 逐项结论与聚合结论被文档明确设计为互不影响的独立维度，且下游契约规定不得用逐项行否决聚合结论。
- 复核日期: 2026-12-06

## 需要决定

- needs: lead
- blocking: false
- question: 无。临时对象库取回、独立复核与 provenance manifest 已由 lead 收口；最终 `check-return` 在本回执提交后执行。
- options: (A) 接受本回执的 `DONE_WITH_UNVERIFIED` 限制并进入最终 check-return；(B) 另派 dsh-audit 执行第二套回归后再关闭。本批选择 (A)，因为自动化证据已由 lead 重跑且 Grok 已独立复核。
- recommendation: (A)。限制已在 `## 未验证` 明示，不把只读复核写成双执行器交叉验证。
- consequence: 若最终 `check-return` 出现 CR-14/CR-16/CR-17 新错误，按错误点名回到对应证据或回执行修正，不以本回执的 `pass` 行替代。
