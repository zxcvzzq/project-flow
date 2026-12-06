---
title: 交付记录 · PF-CHECK-01-FIX
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dsh
last_verified: 2026-12-06
verified_against: 2e3cac8b26b766f1afd39e48d02c44d7d4d00a39
---

# 交付记录 · PF-CHECK-01-FIX

## 一句话结果

按 3ae9f21 裁决关闭 F-01、F-02、F-03：四个非实现角色统一校验合同评阅席，17 个 CR-16 原因码全部投影到逐项 `outcome`/`independence`（已证冲突优先 `conflict`），旧阶段计数以退出后六行台账复算为 16 errors + 1 warning；实现、测试、DESIGN、证据与经验提案已完成并通过全量回归，独立复核与最终 `check-return` 留给 lead。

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
- `docs/engineering/tasks/交付-PF-CHECK-01-FIX.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 `SEAT-MATRIX` | 完成（待独立复核）。auditor、reviewer、lead、human 用合同席 `lead` 时内层退出 0，目标行 `pass/independent`；四者逐一改为 `other-seat` 后内层退出 1，CR-16 + `REVIEW_SEAT_MISMATCH`，目标行 `unverified/unverified`。builder、ops 评阅仍为 `REVIEW_ACTOR_IS_BUILDER` + `independence=conflict`；owner 席与错席+谱系冲突均保留 `conflict`。 | `docs/engineering/evidence/PF-CHECK-01-FIX/observations.json`；`tests/check-provenance.test.ts` 的 `C1 SEAT-MATRIX ...` 用例；`probe-seat-control.log`、`probe-seat-wrong.log` |
| C2 `CR16-ROW` | 完成（待独立复核）。17 个 CR-16 reason code 各有具名负例，断言内层退出 1、CR-16、目标 `checkId`、`reasonCodes`、`outcome`、`independence`；reject/unverified/各类 mismatch/模板/缺定位均降为 `unverified`，已证角色/席位/谱系冲突为 `conflict`，`REVIEW_CONFIRM_ON_FAIL` 保持 `fail`。覆盖提前返回（reject + actor not found 两码并存）与 `REJECT-WITH-PASS`（另一合法行保持 `pass/independent`）。`docs/DESIGN.md` 已同步两列、冲突优先级与原因码解释。 | `observations.json`；`tests/check-provenance.test.ts` 的 `C2 CR16-ROW ...` 用例；`docs/DESIGN.md` 的 CR-16 per-check downgrade 段；`green-focused.log` |
| C3 `STAGE-COUNT` | 完成（文档）。记录原 `R=90e2a18...`、原 `S=5c7d312...`、原命令、退出后六行台账截止条件与归档原件 `619b9de`。复算为退出 1、16 errors（9 CR-15 + 7 CR-17）、1 CR-12 warning；成功 DSH attempt `57c0d058` 对应额外 CR-17 可直接定位；旧回执的 15 与审计原件未改。 | `docs/engineering/evidence/PF-CHECK-01-FIX/stage-count.md`；`git show 619b9de:.../stage-checkreturn-real-ledger.json` 的 jq 复算 |
| C4 `REGRESSION-SCOPE` | 完成（待独立复核）。原 C1/C2/C4/C5/C6 无回退；扩充 B09/B10/G04，新增四角色错席与 17 个 CR-16 code 的具名负例；定向测试、全量 `npm test`、`npm run docs:check`、`npm run check`、`git diff --check`、`git diff --check A` 均退出 0。实际计数与完整矩阵见证据。 | `docs/engineering/evidence/PF-CHECK-01-FIX/regression.md`；`t1-targeted.log`、`t2-targeted.log`、`t3-matrix.log`、`t4-receipt-chain.log`、`npm-test.log`、`npm-check.log`、`docs-check.log` |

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
      "state": "pending_review",
      "outcome": "unverified",
      "reason": "Builder-side C1 evidence is complete; independent lead review of the seat matrix is still pending."
    },
    {
      "checkId": "CR16-ROW",
      "criterionId": "C2",
      "state": "pending_review",
      "outcome": "unverified",
      "reason": "Builder-side C2 evidence is complete; independent lead review of the per-row downgrade matrix is still pending."
    },
    {
      "checkId": "STAGE-COUNT",
      "criterionId": "C3",
      "state": "pending_review",
      "outcome": "unverified",
      "reason": "Builder-side stage replay and archived-object recomputation are complete; independent lead confirmation is still pending."
    },
    {
      "checkId": "REGRESSION-SCOPE",
      "criterionId": "C4",
      "state": "pending_review",
      "outcome": "unverified",
      "reason": "Builder-side regression matrix is complete; independent lead confirmation and final check-return are still pending."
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

- **提交对象落点**：本会话的 `workspace-write` 沙箱拒绝写 linked worktree 的真实 gitdir（`/Applications/My_everything/dsh/project-flow/.git/worktrees/project-flow-check01-fix`），`git add`/`git hash-object -w` 均返回 `Operation not permitted`。为保留真实提交对象，`D_FIX`/`R_FIX` 是在 `/tmp` 下的临时对象库中创建的；lead 必须先把对象取回真实仓库，`D_FIX`/`R_FIX` 才会出现在交付树的 first-parent 历史中。取回前，在真实仓库直接运行 `check-return` 会因对象缺失/FACT 读取失败而红；这是本会话的提交机制限制，不是实现失败。
- **独立复核未完成**：四项 `## 检查结果` 均为 `pending_review`；lead 需在重新独立复核后补入真实 `executedBy`/`reviewRef`/证据引用，并提交仅改回执的 `R_FIX`。
- **真实来源清单未闭合**：`D_FIX` 的 provenance manifest、正式评阅原件和最终 `check-return` 属于 lead 的收口步骤；本回执不声称已完成。
- **校准限制**：六例校准是 builder 侧非盲重放，样本量 6；G02–G06 未由本 builder 独立重建，均有既有审计记录的非盲/小样本限制。
- **C3 只做归档复算**：本次没有重跑真实阶段 CLI（原阶段环境已变化）；依据是 `619b9de` 归档的六行台账报告及其 `EXIT=1` 末行，`stage-count.md` 记录了口径与复算命令。

## 自决记录

- **统一非实现角色的评阅席校验**：把 `role === 'reviewer'` 的席位比较改为除 builder/ops 外的所有角色；理由是 auditor 才是原任务的真实评阅席，F-01 的完整绕过正是从这里发生。builder/ops 仍先走 `REVIEW_ACTOR_IS_BUILDER`，避免席位码掩盖角色冲突。
- **CR-16 逐项投影用集合而不是列举**：新增 `addCr16` 记录本次检查实际命中的 CR-16 原因码，最终 `independence` 用集合判断，`outcome` 由 `effectiveOutcome()` 统一降级；这样后续新增原因码不会再次漏降。已报 `fail` 的检查保持 `fail`，避免把失败洗成 unverified。
- **临时对象库提交**：真实 gitdir 不可写时，选择在 `/tmp` 创建真实 Git 对象链（`D_FIX` 父提交为 A，`R_FIX` 父提交为 D_FIX），而不是伪造 SHA 或直接放弃 commit；对象内容、父子关系和 blob 均可由 lead 取回校验。
- **`changedCount` 排除回执**：按任务书要求，`facts.changedCount=28` 只计 `D_FIX`，回执由 R_FIX 单独提交。

## 需要人工复核

- lead 需要从临时对象库取回 `D_FIX` 和 `R_FIX`，并把分支推进到 R_FIX；命令：
  `git fetch /tmp/PF-CHECK-01-FIX.bundle 'refs/heads/pf-check01-fix:refs/remotes/pf-fix/pf-check01-fix'`
  然后 `git reset --hard refs/remotes/pf-fix/pf-check01-fix`（工作树内容与取回对象一致；bundle 由 `D_FIX`/`R_FIX` 与基线 `A` 生成）。取回后 `git log --oneline -2` 应显示 `R_FIX` 和 `D_FIX`。
- 独立复核四项判据：确认四个非实现角色的合同席与错席行为、17 个 CR-16 code 的逐项投影、C3 的六行台账口径，以及 C4 的完整矩阵与质量命令。
- 复核后仅修改本回执，补入每项真实 `executedBy`/`reviewRef` 和证据引用；保持 `facts.base=A`、`facts.head=D_FIX`、owner `builder-dsh`。
- 在干净返修树执行最终 `check-return --base=A --json`，要求退出 0、`summary.errors=0`、四项 `executed/pass/independent`；本回执的 pending 行不能直接作为完成结论。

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
- blocking: true
- question: 真实 linked-worktree gitdir 在本会话不可写，`D_FIX`/`R_FIX` 已创建在 `/tmp` 临时对象库；lead 是直接取回这两个提交并推进 `pf-check01-fix` 分支，还是重新在真实仓库提交同一工作树内容？
- options: (A) 从 `/tmp/PF-CHECK-01-FIX.bundle` fetch `D_FIX`/`R_FIX`，保留已记录的对象和回执 blob；(B) lead 在真实仓库重新提交工作树，随后把回执的 `verified_against`/`facts.head` 更新为新 `D_FIX`。
- recommendation: (A)。它保留本回执已绑定的 blob、父子关系和 `changedCount=28`，避免二次改写判据证据；只有取回失败时才用 (B)。
- consequence: 选 (A) 时 lead 必须先 fetch 再跑最终 `check-return`；选 (B) 时 `D_FIX` 会变化，回执中的 `verified_against`、`facts.head`、`## 检查结果.objectVersion` 必须同步改写，否则 FACT-02/CR-14 会红。
