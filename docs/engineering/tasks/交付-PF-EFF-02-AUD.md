---
title: 交付 · PF-EFF-02-AUD 独立二遍 lane 编码与 12 批队列审计
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: e10c6b6d31a0a256bf53a829c7e91d2352db55c9
---

# 交付 · PF-EFF-02-AUD

## Review conclusion

CHANGES_REQUESTED — 审计工作本身 C1–C4 全部完成且可复现，但被审的 PF-EFF-02 交付有 5 项 P1：A4 排除理由与已提交裁决矛盾、A3 的 delivery commit 只有回执没有实现、以及 3/12 个 final lane 被首遍低编（PF-EFF-07、PF-ROUTING-02、PF-ROUTING-02B2 应为 L3 而非 L2）。队列可继续使用，但首遍 lane 分布不可直接用于 PF-EFF-08。

## 一句话结果

独立二遍（seal `8d74e20f…`）先于 builder C2 完成：12/12 可复算，final lane 9 同意 / 3 不同意（全部为首遍低编），并另发现 1 个 data-dispute（A3 引用的是只含回执的 `637d7f1`，实现为 `6c27189`）与 5 项 P2 台账精度问题；`npm run docs:check` exit 0，产品/测试/配置零改动，builder C2 零改动，未 push / 未 gate / 未 commit。

## 判据对照（Criterion coverage）

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 审计完成；被审 manifest 有缺陷：12/12 的 commit、receipt、decision、日期、risk 可复算，但 PF-OBS-01A4 的排除理由与已提交 ACCEPTED 裁决矛盾，PF-EFF-01/05/07 的 commit 不含回执，PF-OBS-01A3 的 commit 只有回执没有实现（见 F1/F2/F6） | `docs/engineering/evidence/PF-EFF-02-AUD/C1.md`；`verify-cohort.mjs` exit 0（4 warning） |
| C2 | 审计完成并已封存；12/12 自有 lane 编码先于打开 builder C2，seal 内容未被回改；首遍与其 3 个 final lane 不一致（见 F3/F4/F5） | `docs/engineering/evidence/PF-EFF-02-AUD/C2.md`；`C2.seal.json`（sha256 `8d74e20f…`） |
| C3 | 审计完成；逐案比较、5 类归因、不取平均、明确指出 PF-EFF-08 可用性：队列可用、首遍 lane 分布不可直接用；需 lead 裁决 4 项（见 Findings 与 `## 需要决定`） | `docs/engineering/evidence/PF-EFF-02-AUD/C3.md` |
| C4 | 达成：`npm run docs:check` exit 0；产品/测试/配置零改动；未 push / 未 gate；builder C2 blob 与工作树均未变；先红后绿同命令记录在案；二遍先于 C2 打开由 seal + 复核哈希证明 | `docs/engineering/evidence/PF-EFF-02-AUD/C4.md`；`check-audit-complete.mjs` |

## 变更文件（Changed files）

`docs/engineering/tasks/交付-PF-EFF-02-AUD.md`
`docs/engineering/evidence/PF-EFF-02-AUD/C1.md`
`docs/engineering/evidence/PF-EFF-02-AUD/C2.md`
`docs/engineering/evidence/PF-EFF-02-AUD/C2.seal.json`
`docs/engineering/evidence/PF-EFF-02-AUD/C3.md`
`docs/engineering/evidence/PF-EFF-02-AUD/C4.md`
`docs/engineering/evidence/PF-EFF-02-AUD/verify-cohort.mjs`
`docs/engineering/evidence/PF-EFF-02-AUD/check-audit-complete.mjs`

只读审计：除本回执与本审计证据目录 PF-EFF-02-AUD 外无任何工作树改动；产品代码、测试、插件、脚本、package.json、gate.json、models 配置、plans 与冻结的 PF-EFF-02 证据全部零改动。

## 验证证据（Verification evidence）

### 0 先红后绿（同一检查命令 `check-audit-complete.mjs`）

先红 —— C1/C2 与 seal 已存在、C3/C4 尚未写时，同一命令 exit 1：

```
$ node docs/engineering/evidence/PF-EFF-02-AUD/check-audit-complete.mjs
{ "ok": false, "schemaVersion": 1, "base": "e10c6b6",
  "checks": [ ... ],
  "failures": [
    "C3 exists: docs/engineering/evidence/PF-EFF-02-AUD/C3.md",
    "C4 exists: docs/engineering/evidence/PF-EFF-02-AUD/C4.md"
  ] }
EXIT=1
```

后绿 —— C3/C4 与本回执齐备后，同一命令 exit 0（完整输出见 `docs/engineering/evidence/PF-EFF-02-AUD/C4.md` 第 5 节）：

```
$ node docs/engineering/evidence/PF-EFF-02-AUD/check-audit-complete.mjs
{ "ok": true, "schemaVersion": 1, "base": "e10c6b6",
  "checks": [ ... ], "failures": [] }
EXIT=0
```

先红后绿还包含一条独立证据：`npm run docs:check` 为 exit 0（见 C4 第 1 节），日志为 `文档校验通过（启动包 v4.6，工具 0.1.0）。`

### 1 C1 — 12 批 manifest 复算

```
$ node docs/engineering/evidence/PF-EFF-02-AUD/verify-cohort.mjs
{ "ok": true, "included": 12, "hardFailures": 0,
  "warnings": [
    "PF-EFF-01: none of the manifest commits 2350eb0 contains the receipt; first-add commit is af26f2a",
    "PF-EFF-05: none of the manifest commits 9351465 contains the receipt; first-add commit is fdd8b5e",
    "PF-EFF-07: none of the manifest commits 8e1ad71 contains the receipt; first-add commit is 63240c5",
    "PF-OBS-01A3: listed commit(s) 637d7f1 do not change sampled implementation file(s) src/core/project-status.ts"
  ] }
EXIT=0
```

抽样重开 5 个批（超过 4 个要求）：`2350eb0`+`af26f2a`（PF-EFF-01）、`bca8e90`（PF-ROUTING-02）、`35af192`+`eac76a8`（02B1）、`6c27189`+`637d7f1`（PF-OBS-01A3）、`f807d5d`（P0B-01）。5 个都实际 `git show --name-status` 重开，细节与逐项发现见 `docs/engineering/evidence/PF-EFF-02-AUD/C1.md`。

### 2 C2 — 二遍编码与封存

```
$ sha256sum docs/engineering/evidence/PF-EFF-02-AUD/C2.md
8d74e20ffd3bd252a1e5293f3e43337e95e723a9b799d110ba3b06ae447e983f  .../C2.md
$ cat docs/engineering/evidence/PF-EFF-02-AUD/C2.seal.json
{ "sha256": "8d74e20f…", "bytes": 9698,
  "mtime": "2026-12-04T13:25:21.274Z", "sealedAt": "2026-12-04T13:25:25Z",
  "head": "e10c6b6d31a0a256bf53a829c7e91d2352db55c9" }
```

二遍分布：L0=0、L1=0、L2=8、L3=4。12 个 final lane 与 guard hit 明细见 `docs/engineering/evidence/PF-EFF-02-AUD/C2.md`。

### 3 C3 — 逐案比较

```
final lane: 9 agree / 3 disagree (25%)
disagree: PF-EFF-07 L2→L3, PF-ROUTING-02 L2→L3, PF-ROUTING-02B2 L2→L3
data-dispute: PF-OBS-01A3 cited 637d7f1 (receipt-only) instead of 6c27189
```

三条最终分歧全部为首遍低编（没有首遍高编）。逐案表、归因、反例与“不取平均”的处置见 `docs/engineering/evidence/PF-EFF-02-AUD/C3.md`。

### 4 C4 — 质量门

```
$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
DOCS_CHECK_EXIT=0

$ git diff --name-only e10c6b6 -- src tests plugin scripts package.json gate.json \
    models.json models.example.json docs/engineering/plans docs/engineering/evidence/PF-EFF-02
(empty)

$ git rev-parse HEAD
e10c6b6d31a0a256bf53a829c7e91d2352db55c9

$ git rev-parse e10c6b6:docs/engineering/evidence/PF-EFF-02/C2.md
e6f0e0439f3f0b79820489ec903adc38eb988970
$ git diff --name-only e10c6b6 -- docs/engineering/evidence/PF-EFF-02/C2.md
(empty)
```

未运行 `git push`、未运行 `gate`、未 commit；无 `.flow/`、无 gate 报告，`gate.json` 未变。

### 5 check-return 自检

```
$ node src/cli.ts check-return --task docs/engineering/tasks/PF-EFF-02-AUD.task.json \
    --receipt docs/engineering/tasks/交付-PF-EFF-02-AUD.md --base e10c6b6
[warning] CR-12 declared in ## 变更文件 but not actually changed:
  `docs/engineering/tasks/交付-PF-EFF-02-AUD.md`
errors=0 warnings=1
EXIT=0
```

唯一 warning 是“回执已声明但尚未 commit”（本审计不 commit，文件仍是 untracked）；
主会话 commit 后同一命令重跑应变为 errors=0 warnings=0。任务包 experience 的
stderr warning 属派单侧记录缺口，不改变 errors/exit。

## 本次发现

无新增

## Findings

### F1（P1）PF-OBS-01A4 的排除理由与已提交裁决矛盾

- 位置：`docs/engineering/evidence/PF-EFF-02/C1.md:37`；`docs/engineering/evidence/PF-EFF-02/C4.md:20`。
- 事实：manifest 写 “Host GUI batch with BLOCKED status; not closed”。但
  `docs/engineering/review/审查-PF-OBS-01A4-2026-12-04.md` 在 `e083e69` 与当前 HEAD 的
  首行裁决均为 `- 裁决：ACCEPTED（修复后终裁）`，并列出 FIX 交付；只有其 M4 子项
  记录为 BLOCKED。
- 影响：读者无法区分“真未关闭”和“已 ACCEPTED”；排除理由不可作为可信证据。
- 建议：改为真实理由（宿主 GUI / 验证性批次，FIX 后已 ACCEPTED，按有界性排除），
  或将其纳入队列。

### F2（P1）PF-OBS-01A3 的 delivery commit 只有回执，没有实现

- 位置：`docs/engineering/evidence/PF-EFF-02/C1.md:22`；`docs/engineering/evidence/PF-EFF-02/C2.md:35`。
- 事实：`637d7f1` 只改 M1–M5、GEN 与回执；实现是 `6c27189`
  （`src/core/project-status.ts`、`src/commands/project-status.ts`、golden、tests）。
  manifest 只列 `637d7f1`，首遍 C-10 也以它作 “D1 file list”。按字面该 diff 是
  docs-only，应得 L0，无法由所引证据复现 L2。
- 影响：C1 的“delivery commit 含实现与回执”对第 10 行不成立；C2 的 C-10 证据链
  不成立（结论碰巧对）。
- 建议：manifest 改写为 `6c27189`（D1）+ `637d7f1`（D2）；首遍 C-10 同步改证据。

### F3（P1）PF-ROUTING-02B2 被低编为 L2（应为 L3）

- 位置：`docs/engineering/evidence/PF-EFF-02/C2.md:33`。
- 事实：`a2d9c75` 改 `src/core/job-journal.ts` 与 `src/core/job-notifications.ts`；
  `src/core/job-journal.ts` 是夹具 `scopeGuards.recovery` 的精确成员，guard 命中
  ⇒ floor L3。首遍写 “none directly”。
- 影响：崩溃点恢复/ACK 账是 containment-critical 面；首遍因此把 L3 数量报成 1。
- 建议：C-08 改 L3；这是夹具查表错误，不需要解释性裁决。

### F4（P1）PF-ROUTING-02 被低编为 L2（应为 L3）

- 位置：`docs/engineering/evidence/PF-EFF-02/C2.md:30`。
- 事实一（机械）：`bca8e90` 含
  `docs/engineering/plans/PF模型选型与多模型讨论决议.md`，命中
  `docs/engineering/plans/*` → `contracts`（L2）；首遍写 “none directly” 是错的。
- 事实二（解释）：该批新增加权 model routing、改 `models.example.json` 的
  builder/ops 首发顺序；协议 §1 L3 列 “model routing and quota config”，夹具
  `routing-quota-config` 为 L3。
- 影响：首遍的 L2 只是碰巧等于“补上 contracts 后的 floor”，真正的 L3 缺口在
  routing 信号；该批会改变实际派发模型，属独立性控制面。
- 建议：lead 裁决 `routing-quota-config` 的适用范围；无论裁决如何，guard 列必须
  补上 `contracts`。

### F5（P1）PF-EFF-07 被低编为 L2（应为 L3）

- 位置：`docs/engineering/evidence/PF-EFF-02/C2.md:29`。
- 事实：该批创建 blind calibration set（6 个 known-bad 用例、manifest、scorer）。
  协议 §1 L3 的 “anything where a false accepted could corrupt the pilot's own
  measurement (calibration denominators)” 正是其失败模式；夹具
  `calibration-denominator` 为 L3。首遍只声明 `contracts`。
- 影响：首遍会少报 1 个 L3，且恰好是 S3 的测量仪器本身。
- 建议：lead 裁决“创建校准仪器”是否触发 `calibration-denominator`（二遍：是）。

### F6（P2）PF-EFF-01/05/07 的 manifest commit 不含回执

- 位置：`docs/engineering/evidence/PF-EFF-02/C1.md:13`、`:15`、`:16`。
- 事实：回执分别在 `af26f2a`、`fdd8b5e`、`63240c5`；manifest 只列实现 commit。
  队列协议 §1.1(2) 要求 “a git commit containing the implementation and receipt”。
- 影响：行无法自身复现“实现+回执”对；不影响批次真实性。
- 建议：像 B1/B2/A1 一样并列 D2，或声明多 commit 规则。

### F7（P2）排除表不完整

- 位置：`docs/engineering/evidence/PF-EFF-02/C1.md:26` 起的排除表。
- 事实：`PF-EFF-01-FIX`、`PF-EFF-05-FIX`、`PF-OBS-01A3-FIX`、`PF-OBS-01B1-FIX`、
  `PF-EFF-04-FIX`/`-FIX2`、`PF-MODEL-01`、`PF-MODEL-DOC-01`、`PF-RUNS-01`、
  `PF-ROUTING-02A-FIX1/2/3` 既未纳入也未点名；`etc.` 无法核对。
- 影响：对 “ACCEPTED (via FIX)” 行，纳入单元（父批还是父+FIX）不确定，正好是
  C2 要编码的单元。
- 建议：每项补一行，或明文写 “FIX 提交并入父批” 的折叠规则。

### F8（P2）不改变 final lane 的 guard 漏记

- 位置：`docs/engineering/evidence/PF-EFF-02/C2.md:28`、`:36`、`:37`。
- 事实：PF-EFF-05 漏 `docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md` → contracts；
  PF-OBS-01B1 漏 `plugin/mcp-server.mjs` → contracts；P0B-01 漏
  `src/core/receipt.ts`、`src/core/sections.ts` → evidence-denominator。
- 影响：guard 覆盖率被低估；不改 final lane。
- 建议：补 guard 列，不改 lane。

### F9（P2）首遍汇总统计与自身表不符

- 位置：`docs/engineering/evidence/PF-EFF-02/C2.md:45`、`:47`、`:54`。
- 事实：entry≠final 表内是 11（除 C-08 全部），首遍写 10；“No guard hit: 4”
  实际是 2（PF-OBS-01A1、01A3）；guard 命中批次数 8，按夹具是 10。
- 影响：PF-EFF-08 若直接取汇总会被误导。
- 建议：以逐案表为准重算汇总；修正 C-05/C-08 的 guard 行。

### F10（P2）比较表预泄漏首遍分布，弱化盲法

- 位置：`docs/engineering/evidence/PF-EFF-02/C3.md:48`。
- 事实：builder 的 C3 比较表在第二编码者填表前就写明 “0 L0 / 0 L1 / 11 L2 / 1 L3”
  与 “10 cases where entry ≠ final”。虽然没有逐案 lane，但分布已泄漏。
- 影响：后续 second coder 若先读 C3 再编码，会被分布锚定；本次审计是在封存
  二遍之后才读 C3，故不受影响。
- 建议：C3 只保留空表与类别定义，分布计数移到封存后才可读的位置。

## 未验证

- 未重跑 12 个历史批各自的 gate/test；C1 只验证 commit、receipt、decision、date、
  risk 的存在与一致，不重放历史验收。责任人：lead/后续批次审计。
- 未用第二个实际模型复核二遍的两个解释性 L3（PF-EFF-07 的 calibration-denominator、
  PF-ROUTING-02 的 routing-quota-config）；它们是判断而非机械命中。责任人：lead
  （见 `## 需要决定`）。
- 未验证 12 批之外被排除批次的 lane；C3 只覆盖 manifest 的 12 行。责任人：PF-EFF-08。
- 未执行 `git push`/`gate`/commit，按只读审计边界留给主会话；因此未产生可核对的
  远端状态或 gate 报告。责任人：主会话。

## 自决记录

- 决定：PF-OBS-01A3 用 `6c27189`+`637d7f1` 编码，而非 manifest 的 `637d7f1`。理由：
  回执 `verified_against: 6c27189` 且 `637d7f1` 无实现。影响：C-10 的 L2 有实际
  diff 支撑；同时作为 data-dispute 上报（F2）。
- 决定：把 PF-ROUTING-02 的 `routing-quota-config` 读为 L3。理由：批改加权
  routing 与 `models.example.json` 首发顺序。影响：产生一条需 lead 裁决的
  P1（F4），不静默取平均。
- 决定：把 PF-EFF-07 的“创建校准仪器”读为 `calibration-denominator` L3。理由：
  协议 §1 L3 的测量完整性条款。影响：产生一条需 lead 裁决的 P1（F5）。
- 决定：entry lane 差异不算错误，只比较 final lane。理由：entry 是“naive claim”
  的重建，不是历史记录。影响：12/12 entry 相同只作参考，不当作独立性证据。
- 决定：不修改 builder 的 C1/C2/C3/C4，也不改任务包；缺陷只写在证据与回执。
  理由：只读审计边界。影响：由 lead 决定是否返工。

## 需要人工复核

- F1：PF-OBS-01A4 的排除理由需改为真实理由（已 ACCEPTED），或纳入队列。
- F2：PF-OBS-01A3 的 manifest 行需补 `6c27189`（D1）；首遍 C-10 证据需同步。
- F3：PF-ROUTING-02B2 的 guard 查表需修正为 L3（机械错误）。
- F4/F5：两个解释性 L3 需 lead 裁决；裁决前不一致按“Held”保留，不得平均。
- F9/F10：首遍汇总与 C3 预泄漏需修正；否则 PF-EFF-08 不能直接消费首遍分布。

## 需要决定

- needs: lead
- blocking: true
- question: PF-EFF-07 的“创建校准仪器”是否触发 `calibration-denominator`（L3），PF-ROUTING-02 的 `routing-quota-config` 是否覆盖“routing 逻辑 + 配置样例”而非仅部署配置？两案决定首遍是 11×L2+1×L3 还是 8×L2+4×L3。
- options: (a) 采纳二遍：两案均 L3，并同时修正 F3（02B2→L3），首遍按 3 处更正；(b) 采纳首遍的窄读法：两案留 L2，但必须修正 F3 与 F4 的 contracts 漏记，并在协议里写明窄读法，供 PF-EFF-08 统一使用；(c) 仅修正机械错误（F3、F4 contracts），两个解释性 L3 暂挂，PF-EFF-08 只用“已裁决子集”。
- recommendation: (a)——二遍的两个 L3 都直接对应协议 §1 L3 的测量完整性与 routing 控制条款，且 F3 是无争议的夹具命中；一次裁决可让队列分布自洽。
- consequence: 不裁决则 PF-EFF-08 无法决定用哪套 lane 分布，S4/校准读数会出现“同一队列两套 L3 数”；选择 (b) 还需补协议文字，否则下一位编码者仍会分叉。

## 经验系统交付检查

- 任务书 `## Experience`：No hits（三源检索无命中，无候选可采纳）。
- 采纳：无；未采纳：无（无候选）。
- 新增：无新增（本次为只读审计，未产出可泛化经验；不写 GEN 文件）。

## 派单预算与独立性

- Effective minutes: 70（预算）；实际用时 unknown（未计量）。Extension minutes: 30（未申请）。
- Source: package；Confidence: medium；Primary: dsh-audit；Fallback identities: grok-47-ro。
- 执行器：DSH auditor 子代理（只读 + 仅写 allowed_paths）；未参与 PF-EFF-02 的实现，
  与 builder 无利益冲突；本次审计的结论不构成 gate 结论，也不改任务包/判据。
