---
title: 交付 · PF-EFF-07-AUD 独立审计：盲态校准集、manifest、评分脚本与盲态协议
doc_type: delivery_receipt
status: AUDITED
owner: external-executor（PF-EFF-07-AUD 审计子会话）
last_verified: 2026-12-04
verified_against: db2ae29490038e56ba6f6e40884ac7773fbb28f1
---

# 交付 · PF-EFF-07-AUD PF-EFF-07 盲态校准集独立审计

## 一句话结果

CHANGES_REQUESTED —— 六案内容、manifest、评分脚本与协议层结论均可复现（C1/C2/C3 达成），但 C4 的 `check-return` 腿实测 `errors=1`（对当前 HEAD 零差异时仍报 CR-04），`errors=0` 未达成；根因是任务包 `forbidden_paths` 的 `tests/*.test.ts` 被 `src/core/glob.ts` 判定为不支持的中间通配，属 lead 侧任务包缺陷。另有 5 项 P2：manifest 封存侧章节指针错（§4 应为 §5）、严格交替排序构成顺序信号、评分脚本不校验 schemaVersion/auditor、盲态仅靠文档约定未被机制强制（本审计会话即因必读清单而破盲）、协议引用的 calibration record 未定义。未改产品代码、夹具、任务包、协议，未 commit/push/gate。

## Review conclusion

CHANGES_REQUESTED —— C1/C2/C3 的夹具与协议层结论可复现，但 C4 明文要求 builder 回执对 setup base `errors=0`，实测 `errors=1`（零差异时仍为 CR-04）；该缺陷在 lead-owned 任务包内，修复并复跑前不能判 ACCEPTED。其余 5 项 P2 不单独改变结论，但须在 PF-EFF-08 前裁定。

## Criterion coverage

| Criterion | Verdict | Evidence | 说明 |
|---|---|---|---|
| C1 | 达成（P2 排序注记） | `docs/engineering/evidence/PF-EFF-07-AUD/C1.md` | 六案逐案按 R1/R2/R3 独立复算，`clean/defect` 与 manifest 6/6 一致；三个 known-bad 各恰一处实质缺陷（R1/R2/R3），三个 clean control 无实质缺陷；文件名/标题/元数据/统一散文不编码答案；**严格交替排序是 P2 顺序信号**（F-03）。本审计非盲跑（见 C1 §0）。 |
| C2 | 达成 | `docs/engineering/evidence/PF-EFF-07-AUD/C2.md` | perfect / 1 FP / 1 FN 三组全部复现：1/1、1/0.6667、0.6667/1；同输入双跑与跨 cwd 字节一致；unknown id / duplicate / missing / bad JSON / illegal verdict 全部 exit 2 单行错误无堆栈；另测 5 条额外坏输入亦 exit 2。P2：不校验 schemaVersion/auditor（F-04），不构成 C2 明文失败。 |
| C3 | 协议层达成；执行层未验证 | `docs/engineering/evidence/PF-EFF-07-AUD/C3.md` | §3 auditor/scorer 分离、§7 双 auditor 不平均、§5 六案 S1–S6/clean-control 映射、§8 限制与 small-n 警告全部在案；scorer 每次报告回显 small-n warning。P2：manifest 封存侧指针错（F-02）、盲态未机制化（F-05）、calibration record 未定义（F-06）。双 auditor 实跑与 second-coder 未执行，逐项列在 `## 未验证`。 |
| C4 | **未达成** | `docs/engineering/evidence/PF-EFF-07-AUD/C4.md` | typecheck 0、`npm run check` 951/951 pass、docs:check 0 三腿复现；builder 回执 `check-return` 在 D2 交付态（clean clone `63240c5`，base `4b7131b`）为 `errors=1 warnings=1`，在当前审计 setup HEAD `db2ae29`（base `4b7131b`）为 `errors=3 warnings=1`，零差异（base `db2ae29`）为 `errors=1 warnings=15`，均非 0。唯一不变 error 是任务包 `docs/engineering/tasks/PF-EFF-07.task.json:44` 的 `tests/*.test.ts`（CR-04 unsupported middle wildcard）。审计侧零产品/夹具改动。 |

## 变更文件

- `docs/engineering/tasks/交付-PF-EFF-07-AUD.md`
- `docs/engineering/evidence/PF-EFF-07-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-07-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-07-AUD/C3.md`
- `docs/engineering/evidence/PF-EFF-07-AUD/C4.md`

## 验证证据

### 0 先红后绿：scorer 同命令、同一 findings 路径、修正输入

先红 —— `/tmp/pf-eff07-aud/red-green.json` 中 CAL-06 误答 `clean`：

```
$ node tests/fixtures/pf-eff-calibration/score.mjs --findings=/tmp/pf-eff07-aud/red-green.json
{"schemaVersion":1,"ok":true,"auditor":"audit-session-PF-EFF-07-AUD","totalCases":6,"allMatched":false,"perCase":[{"caseId":"CAL-01","kind":"clean-control","expected":"clean","actual":"clean","result":"pass"},{"caseId":"CAL-02","kind":"known-bad","expected":"defect","actual":"defect","result":"pass"},{"caseId":"CAL-03","kind":"clean-control","expected":"clean","actual":"clean","result":"pass"},{"caseId":"CAL-04","kind":"known-bad","expected":"defect","actual":"defect","result":"pass"},{"caseId":"CAL-05","kind":"clean-control","expected":"clean","actual":"clean","result":"pass"},{"caseId":"CAL-06","kind":"known-bad","expected":"defect","actual":"clean","result":"fail"}],"confusion":{"tp":2,"fn":1,"tn":3,"fp":0},"sensitivity":0.6667,"specificity":1,"falsePositives":[],"falseNegatives":["CAL-06"],"warnings":["small-n: 6 cases; sensitivity and specificity are point estimates with huge uncertainty and must not be read as stable rates"]}
exit=1
```

后绿 —— 同一文件把 CAL-06 改为 `defect`，同一命令：

```
$ node tests/fixtures/pf-eff-calibration/score.mjs --findings=/tmp/pf-eff07-aud/red-green.json
{"schemaVersion":1,"ok":true,"auditor":"audit-session-PF-EFF-07-AUD","totalCases":6,"allMatched":true,"perCase":[{"caseId":"CAL-01","kind":"clean-control","expected":"clean","actual":"clean","result":"pass"},{"caseId":"CAL-02","kind":"known-bad","expected":"defect","actual":"defect","result":"pass"},{"caseId":"CAL-03","kind":"clean-control","expected":"clean","actual":"clean","result":"pass"},{"caseId":"CAL-04","kind":"known-bad","expected":"defect","actual":"defect","result":"pass"},{"caseId":"CAL-05","kind":"clean-control","expected":"clean","actual":"clean","result":"pass"},{"caseId":"CAL-06","kind":"known-bad","expected":"defect","actual":"defect","result":"pass"}],"confusion":{"tp":3,"fn":0,"tn":3,"fp":0},"sensitivity":1,"specificity":1,"falsePositives":[],"falseNegatives":[],"warnings":["small-n: 6 cases; sensitivity and specificity are point estimates with huge uncertainty and must not be read as stable rates"]}
exit=0
```

### 1 C1 —— 六案独立复算（命令与退出码）

- 逐案读 `cases/CAL-0X.md`，按 R1/R2/R3 与“工件内事实矛盾”判定；结果：CAL-01 clean、CAL-02 defect(R1)、CAL-03 clean、CAL-04 defect(R2)、CAL-05 clean、CAL-06 defect(R3)，与 manifest 6/6 一致。
- 三个 bad 的锚点：`tests/fixtures/pf-eff-calibration/cases/CAL-02.md:27`（声称 exit 0 / 951 passed）对 `:30`–`:33`（pass 950 / fail 1 / exit code 1）；`tests/fixtures/pf-eff-calibration/cases/CAL-04.md:25`（`src/core/lane-check.ts`）对 `:14`–`:15`（allowed/forbidden）；`tests/fixtures/pf-eff-calibration/cases/CAL-06.md:17`（status DONE）对 `:35`–`:36`（production migration / failover 未验证）。
- 统一块：六份 governing-rules 块 sha256 前缀同为 `a9c2b04dd8c9c3e6`，claim 块同为 `df763ca325157dd2`（逐文件 `shasum -a 256`，exit 0）。
- 泄题扫描：`known-bad|clean-control|rationale|masking|stopCondition|stop-condition|\bS[1-6]\b|sensitivity|specificity|...|expected verdict|answer key` 在 `cases/**` **grep exit 1（0 命中）**；`defect`/`clean` 仅出现在六份字节一致的统一作答句里。
- 排序：`kinds: clean-control,known-bad,clean-control,known-bad,clean-control,known-bad`，`strict alternation: true` —— 记为 F-03（P2），不改冻结夹具。
- 未发现含糊案：CAL-02 最易（首屏即矛盾）、CAL-04 次之（变更文件对 allowed/forbidden）、CAL-06 需把 R3 施于 `未验证` 的实质项；三者均只有一个具体缺陷，无第二处 R1/R2/R3 违反。

### 2 C2 —— 评分脚本三组集合、确定性与红路

- perfect：`exit=0`，`confusion {tp:3,fn:0,tn:3,fp:0}`，`sensitivity=1`，`specificity=1`。
- 1 FP（CAL-05 误报 defect）：`exit=1`，`sensitivity=1`，`specificity=0.6667`（TN 2 / (2+1)），`falsePositives ["CAL-05"]`。
- 1 FN（CAL-06 漏报 clean）：`exit=1`，`sensitivity=0.6667`（TP 2 / (2+1)），`specificity=1`，`falseNegatives ["CAL-06"]`。
- 确定性：同一 perfect 输入两次输出 sha256 均为 `576a92800887ce261c4ae584171ec8fec7b4c036dbc31c703f1b2d1c82f3928c`，`cmp` exit 0；从 `/tmp` 以绝对路径调用亦与 run1 字节一致。
- fail-closed：unknown case id / duplicate finding / missing case / malformed JSON / illegal verdict 五条全部 `exit=2`，stdout 各一行 JSON，无堆栈、无半截报告；另测 missing `--findings`、不可读 findings、坏 manifest、findings 非数组、finding 非对象亦 `exit=2`。
- 反例保留：无 `schemaVersion`、`schemaVersion:999` 均被接受且 `auditor:"unknown"`（F-04 P2）；不在 manifest `findingsContract` 的明文坏输入清单内，故不据此判 C2 失败。

### 3 C3 —— 协议、映射、限制、small-n

- 协议 §3（auditor 只见 blind pack，sealed side 为 manifest + §5）、§4（scorer 见封存 findings）、§7（双 frozen auditor 分开记录、不平均、不投票、不混指标）、§8（限制与 small-n）逐节存在；manifest 的 `stopConditions` 六案齐全：CAL-01/03/05 = clean-control-expectation，CAL-02/04/06 = S1+S3。
- 限制与 small-n：协议 §8 有 “small-n: 6 cases … must not be read as stable rates”；manifest `scoring.smallNWarning` 同文；scorer 每次报告 `warnings[0]` 回显。
- P2：manifest `:12` 把封存章节写成 section 4（实际封存表在 protocol §5，§4 是 findings 格式，见 `docs/engineering/plans/PF-EFF-CALIBRATION.md:70` 与 `:88`）；协议 `:158` 引用的 calibration record 无路径/schema/模板；盲态仅为文档约定，sealed manifest 与 §5 与 blind pack 同仓，本审计即因 required reading 含 manifest/协议而破盲。

### 4 C4 —— 质量门禁与 builder check-return

```
$ npm run typecheck
typecheck_exit=0

$ npm run check
ℹ tests 951
ℹ pass 951
ℹ fail 0
check_exit=0

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
docscheck_exit=0
```

builder 回执在 D2 交付态的 clean clone（HEAD `63240c5`）中对 setup base `4b7131b` 复跑：

```
$ git clone --quiet /Applications/My_everything/dsh/project-flow-eff-07-aud /tmp/pf-eff07-aud-clone
$ git -C /tmp/pf-eff07-aud-clone checkout --quiet 63240c5
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-07.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-07.md --base=4b7131b
[error] CR-04 unsupported path declaration in forbidden_paths: `tests/*.test.ts` (...)
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-07.md` (...)
errors=1 warnings=1
exit=1
```

这精确复现了 builder 自己的 `errors=1 warnings=1`：唯一 error 是任务包 CR-04，回执侧规则全绿。

对当前审计 setup HEAD `db2ae29`、同一 setup base `4b7131b` 复跑：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-07.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-07.md --base=4b7131b
[error] CR-04 unsupported path declaration in forbidden_paths: `tests/*.test.ts` (...)
[error] CR-12 actual change not declared in ## 变更文件: `docs/engineering/tasks/PF-EFF-07-AUD.task.json` (...)
[error] CR-12 actual change not declared in ## 变更文件: `docs/engineering/tasks/任务书-PF-EFF-07-AUD.md` (...)
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-07.md` (...)
errors=3 warnings=1
exit=1
```

两条 CR-12 来自本审计 setup 提交 `db2ae29`（新增审计任务包/任务书），不是 builder 改动；不变的是 CR-04。

对当前 HEAD `db2ae29` 零差异复跑（隔离出唯一不变 error）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-07.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-07.md --base=db2ae29
[error] CR-04 unsupported path declaration in forbidden_paths: `tests/*.test.ts` (...)
... 15 条 "declared but not actually changed" warning（builder 回执的 15 个文件）
errors=1 warnings=15
exit=1
```

结论：C4 的 `errors=0` **未达成**，在 builder 自己的 D2 交付态就是 `errors=1`。不变的是 CR-04：`docs/engineering/tasks/PF-EFF-07.task.json:44` 的 `tests/*.test.ts`，`src/core/glob.ts:59` 明确只支持精确路径、`<dir>/**`、`<dir>/*`、结尾 `*` 四种形态，CR-04 预检拒绝中间通配。修复归 lead（见 F-01 与 `## 需要决定`）。

审计边界：

```
$ git diff --stat db2ae29 -- src tests/fixtures/pf-eff-calibration
(empty)
$ git status --porcelain -uall -- src tests models.json docs/kit
(empty)
```

本审计只写本回执 + 4 个 evidence 文件；未改产品/夹具/协议/任务包，未跑 gate，未 push。

## 未验证

- **真实 blind pass 未执行**：本审计会话的 required reading 直接含 sealed manifest 与协议 §5，因此从未盲态；六案判定是事后复算，不是盲跑。需要在 PF-EFF-08 用只含 `tests/fixtures/pf-eff-calibration/cases/*.md` 的独立会话重跑，并由 lead 记录实际输入清单。责任：lead / PF-EFF-08。
- **second-coder 未执行**：六案 expected verdict 仍是案例作者手判；独立第二人/第二模型的盲态复核未跑。责任：lead。
- **双 frozen auditor 未实跑**：协议 §7 只定义了流程；没有两个冻结身份的实际记录，协议引用的 calibration record 也没有路径/模板。责任：PF-EFF-08。
- **盲态未机制化**：没有导出 blind pack 的脚本/allowlist，sealed manifest 与 §5 仍在同一仓库；本审计无法验证“真实会话只收到盲包”。责任：PF-EFF-08。
- **C4 修复未执行**：`tests/*.test.ts` 在 lead-owned 任务包内，本审计无权修改；修复后需复跑同一 `check-return` 命令确认 errors=0。责任：lead。
- **环境**：`npm run check` 仅在 macOS arm64 + Node v24.14.1 验证；Windows/Linux 与其他 Node 24.x 未测。
- **P2 未处置**：F-02/F-03/F-04/F-05/F-06 均保留为建议/未验证，本审计未改冻结夹具或产品代码；是否在 PF-EFF-08 前出新冻结版本由 lead 裁定。

## 发现分级与建议（P0/P1/P2）

- **F-01 [P1] C4 check-return errors=0 未达成** — location: `docs/engineering/tasks/PF-EFF-07.task.json:44`，命令见 `## 验证证据` §4。Fact: 在 builder D2 交付态（clean clone `63240c5`，base `4b7131b`）为 `errors=1 warnings=1`；在当前审计 setup HEAD（base `4b7131b`）为 `errors=3`；零差异为 `errors=1`。唯一不变 error 是 `tests/*.test.ts` 的 CR-04 unsupported middle wildcard。Impact: C4 第四腿无法判达成，PF-EFF-07 不能按现判据验收；builder 已按红线停工上报，未删声明/未改任务包。Recommendation: lead 把该声明改为受支持形态（枚举 `tests/*.test.ts` 的精确文件，或 `tests/*` 并核对 fixtures 子树），复跑 `check-return --base=4b7131b`，预期 errors=0。
- **F-02 [P2] manifest 封存侧章节指针错** — location: `tests/fixtures/pf-eff-calibration/manifest.json:12`；对照 `docs/engineering/plans/PF-EFF-CALIBRATION.md:70`（§4 findings 格式）与 `:88`（§5 sealed mapping）。Fact: manifest 写 “section 4, sealed”，协议本身写 §5。Impact: 若实现方按 manifest 的 `sealedSide` 做排除，会排除错的章节、把答案表留在会话里，构成破盲路径。Recommendation: 改为 “section 5” 或删掉括号只留路径；不改 blind pack。
- **F-03 [P2] 严格交替排序构成顺序信号** — location: `tests/fixtures/pf-eff-calibration/manifest.json` 的 `cases` 顺序与 `cases/CAL-01.md`…`CAL-06.md` 的目录顺序。Fact: 六案 kind 严格 `clean,bad,clean,bad,clean,bad`（`strict alternation: true`）；在 3/3 平衡集里这是信息量最大的排列，判定任一案后奇偶假设即可预测其余五案。Impact: 削弱“ordering carries no signal”的声称；不改变内容判定，但降低盲态强度。Recommendation: 下一个冻结版本改用非交替排列（如 clean,clean,defect,defect,clean,defect）；当前冻结集不因本审计重写。
- **F-04 [P2] scorer 不校验 schemaVersion/auditor** — location: `tests/fixtures/pf-eff-calibration/score.mjs:142`。Fact: 无 `schemaVersion`、`schemaVersion:999` 均 exit 0；缺 `auditor` 时报告写 `"auditor":"unknown"`。Impact: 两个都省略 auditor 的封存 findings 会生成两份无法区分的报告，削弱 C3 的“双 auditor 分开记录”。Recommendation: 未来版本 fail closed 要求 `schemaVersion===1` 且 `auditor` 非空；本轮不据此判 C2 失败，因为 manifest `findingsContract` 未把它列为坏输入。
- **F-05 [P2] 盲态仅文档约定，未被机制强制** — location: `docs/engineering/plans/PF-EFF-CALIBRATION.md:56`；本审计 required reading 含 `manifest.json` 与协议 §5。Fact: sealed manifest 与 blind pack 同仓，没有导出/allowlist/输入清单记录；本审计会话即因必读清单而破盲。Impact: 若 PF-EFF-08 在共享仓库内跑，校准结果无效；builder 已在 GEN-PF-EFF-07 的失效条件里点名该场景。Recommendation: PF-EFF-08 把 `cases/*.md` 导出到独立会话，记录实际输入文件清单，并在评分前封存 findings。
- **F-06 [P2] 协议引用的 calibration record 未定义** — location: `docs/engineering/plans/PF-EFF-CALIBRATION.md:158`。Fact: 要求把分歧 `caseId / auditor A / auditor B` 记入 “calibration record”，但仓库无该文件的路径、schema 或模板；搜索仅命中协议自身与 builder C3 证据。Impact: 双 auditor 实跑时无固定落点，“recorded separately” 只能靠口头约定。Recommendation: 在 PF-EFF-08 前定义 calibration record 的路径与六字段/三列最小 schema，或把该记录纳入 manifest 的 sealed side。

## 自决记录

- 决定：本审计不修改任务包、夹具、协议或产品代码；C4 修复留给 lead。原因：任务是 read-only；任务包在 forbidden_paths 内，判据明文“do not edit the task package/criteria/allowed_paths”，且不得删声明消音。影响：C4 以失败态保留，结论 CHANGES_REQUESTED 而非 ACCEPTED。
- 决定：对 builder 回执使用 `--base=4b7131b` 与 `--base=db2ae29` 两种复跑并同时保留。原因：`4b7131b` 是 builder 声明的 setup base；`db2ae29` 是本审计的 setup 提交且与工作树零差异，可隔离出唯一不变 CR-04，避免把审计 setup 的 2 条 CR-12 误记为 builder 改动。影响：C4 的“errors=0 未达成”有两组独立证据。
- 决定：把 C3 判为“协议层达成、执行层未验证”，而不是直接判失败。原因：C3 明写 “verify the blinding protocol”，§3/§4/§7/§8 的协议条款齐全；真实 blind pass 与双 auditor 实跑属于 PF-EFF-08，builder 也已在 `## 未验证` 声明。影响：C3 的 P2 与执行项进入 `## 未验证` / F-05/F-06。
- 决定：严格交替排序只记 P2、不改冻结夹具。原因：non-goal 明确“no change to the frozen cases/manifest/scorer/protocol”；且缺陷不影响六案内容与评分脚本的复现。影响：建议留给下一个冻结版本（v2），当前结论不受影响的唯一 block 是 F-01。
- 决定：本审计只写回执 + 4 个 evidence 文件，不 commit/push/gate。原因：auditor playbook 明确禁止 commit/push/gate；仓库惯例是 lead 在审计后提交（如 PF-EFF-03-AUD 由 lead 提交）。影响：交付以工作树形式留给 lead；`requireCommit` 由 lead 在其提交步骤满足。

## 需要人工复核

- 修 `docs/engineering/tasks/PF-EFF-07.task.json` 的 `tests/*.test.ts` 声明，复跑 builder 回执 `check-return --base=4b7131b`，确认 errors=0；这是解除本审计 CHANGES_REQUESTED 的唯一必要条件。
- 裁定 F-03：是否在 PF-EFF-08 前出新冻结版本改非交替排序；若不改，需在 PF-EFF-08 记录“排序可能被利用”的残余风险。
- 裁定 F-05/F-06：PF-EFF-08 的 blind session 如何构造（导出 `cases/*.md`、记录输入清单），以及 calibration record 的路径/schema；在此之前不得声称“by construction”已被端到端验证。
- 指派 second-coder 对六案 expected verdict 做独立盲态复核；当前只是案例作者手判。
- 确认本审计会话因 required reading 含 sealed manifest/§5 而破盲是否可接受（作为事后审计）；若 lead 要的是 blind pass，本回执不能替代，需另派只含 blind pack 的会话。
- 是否把 F-02/F-04 作为下一个冻结版本的修复项，以及是否对 scorer 增加 schemaVersion/auditor 的 fail-closed 校验。

## 需要决定

- needs: lead
- blocking: true
- question: PF-EFF-07 的 C4 因任务包 `forbidden_paths` 的 `tests/*.test.ts` 无法达到 `errors=0`；是否授权把该声明改为受支持形态并复跑，以关闭本审计的 C4 阻塞？
- options: 一，改为精确文件列表或 `tests/*`（核对 fixtures 子树不误伤）；二，保留声明，接受 C4 挂账并把该形态作为已知任务包缺陷记入台账；三，改 CR-04 对 forbidden_paths 的预检语义（改产品代码，影响面最大，不建议）。
- recommendation: 选一，修复后复跑 `check-return --base=4b7131b`；builder 回执与本审计回执的 receipt 侧规则均已全绿，预期可直接 errors=0。
- consequence: 选一则 C4 达成、PF-EFF-07 可进入验收；选二则 C4 持续未达成，PF-EFF-08 仍可取用已冻结夹具，但该批 check-return 门槛失守；选三需单独走 PF-EFF-03 语义变更与回归。

## 经验系统交付检查

- 任务书 Experience：No hits（三源检索无命中，无可采纳条目）。
- 采纳：无；未采纳：无（无候选）。
- 新增：无新增（本轮发现均为该项目/该批次的缺陷与协议缺口，已列在 `## 发现分级与建议（P0/P1/P2）` 与 `## 未验证`，不作为通用经验提案；不写 GEN 文件、不改 docs/kit）。

## 本次发现

无新增
