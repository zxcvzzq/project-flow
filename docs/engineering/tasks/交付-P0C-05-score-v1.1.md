---
title: 交付记录 · P0C-05 score 适配 v1.1
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent H
last_verified: 2026-10-24
verified_against: f66e349
---

# 交付记录：P0C-05 score 适配度量基准 v1.1

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent H
- 审查 Agent：主会话（非实现者）
- 关联任务书：`docs/engineering/tasks/P0C-05-score-v1.1.md`
- 关联标准：启动包 `07-基准/基准-软件工程质量标准-v1.0.md`（文件内标题为 v1.1，2026-10-24 修订）
- 风险等级：L2（算术 + 标准解析语义变化）
- 验证环境：macOS 26.6.2（Darwin arm64）；Node v24.14.1；npm 11.11.0；HEAD `f66e349`；验证时点 2026-10-24 23:53—次日 00:20 CST
- 工作区说明：开工时 `tests/score.test.ts` 已有主会话未提交修改（给所有 score 调用补 `--standard=${STANDARD}`），本任务**保留并在重写中沿用**；任务书 `P0C-05-score-v1.1.md` 为未跟踪文件，未改动。没有 `git add` / `commit` / `push`。

## 变更文件

源码（3 个，均在允许路径内）：

- `src/core/standard.ts`（修改：v1.1 等级表四种写法、表头跳过、半开/闭区间归一、连续覆盖校验、小数封顶、未取整判级）
- `src/core/score.ts`（修改：N/A 新语义、`unverified` 条目、`coverage`/`provisional`/清单、未取整原始总分判级）
- `src/commands/score.ts`（修改：人类可读输出新增覆盖率/暂定/未验证清单；修法提示同步 v1.1）

测试与夹具（全部在 `tests/**`）：

- `tests/standard.test.ts`（重写：v1.1 解析、v1.0 回归、四种写法归一、表头跳过、空洞/重叠/缺头/缺尾/闭区间内部段、小数封顶）
- `tests/score-core.test.ts`（重写：v1.1 计分、N/A 保留、整维 N/A、67.9 封顶、未验证覆盖率、94.96 判级、全 N/A 维拒绝）
- `tests/score.test.ts`（重写：CLI 端到端；保留主会话的 `--standard=${STANDARD}`；新增 F11/F12/H3 与 v1.0 CLI 回归）
- `tests/fixtures/score/standard.md`（更新为 v1.1 基线：表头“总分（未取整）”、`≤/<` 写法、封顶 67.9）
- `tests/fixtures/score/standard-v1.1.md`（新增：H1 指定的显式 v1.1 夹具，与 `standard.md` 同内容）
- `tests/fixtures/score/standard-v1.0.md`（新增：v1.0 旧格式回归夹具，取自 f66e349 的旧 `standard.md`）
- `tests/fixtures/score/evidence-full.json` 等 5 个既有证据（标准版本更新：full/cap/na/dim-na → v1.1；version → v1.0 用于不一致告警）
- `tests/fixtures/score/evidence-unverified.json`（新增：A2、G3 未验证，含/不含 `next` 各一）
- `tests/fixtures/score/bad/all-na-dimension.json`（新增：E 维两条全 N/A、无整维声明）
- `tests/fixtures/score/bad/standard-grade-{gap,overlap,no-head,no-tail}.md`（新增/更新为 v1.1 基线）
- `tests/fixtures/score/bad/standard-{weight-sum,missing-dimension,no-cap}.md`（更新为 v1.1 基线）

交付记录：

- `docs/engineering/tasks/交付-P0C-05-score-v1.1.md`（本文件）

未修改：其他 `src/**`（含 `src/cli.ts`）、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录。

## 实现摘要

### 1. `src/core/standard.ts`

- **等级表四种写法归一**：
  - v1.1 闭区间：`95 ≤ 分数 ≤ 100` → `[95, 100]`（`maxInclusive=true`）；
  - v1.1 半开区间：`88 ≤ 分数 < 95` → `[88, 95)`；
  - v1.1/v1.0 下界：`分数 < 68` / `< 68` → `[0, 68)`；
  - v1.0 整数闭区间：`95—100` → `[95, 100]`；`88—94` → `[88, 95)`（`max+1`）。
- **表头跳过**：首列以 `总分` 开头即跳过；v1.1 的 `总分（未取整）` 与 v1.0 的 `总分` 都不再被当等级行。
- **连续性校验**：按 `min` 排序后要求最低段从 0 起、每段与上一段首尾相接（`current.min === previous.max`）、最高段 `maxInclusive=true && max===100`；内部段出现含上界写法、重叠、空洞、缺头、缺尾均抛 `StandardParseError`（命令层 exit 2）。`min/max` 再做 0—100 越界校验。
- **封顶支持小数**：`/总分封顶\s*[：:]?\s*(\d+(?:\.\d+)?)/`，`67.9` 与旧版 `69` 都解析；仍校验 0—100。
- **`gradeFor` 按区间精确匹配**：`score >= min && (score < max || (maxInclusive && score <= max))`。94.96 落 A 的 `[88,95)`，95.0 才落 A+；v1.0 的 `69` 仍按旧表判 C（旧报告可复算）。

### 2. `src/core/score.ts`

- **条目三选一**：`score`（0—4 整数）/ `na:true + reason` / `unverified:true + reason (+ next?)`，三者互斥；`next` 出现时必须是非空字符串。错误消息带 `items.<id>` 路径。
- **N/A 新语义**：条目 N/A 只从维度分母剔除；**删除“超过 1/3 → unrated”分支**；只有 `dimensions.<X>.na=true` 才剔除整维权重并归一。某维度所有条目都是 N/A 且未声明整维 N/A → `EvidenceError`（exit 1，提示改用整维 N/A）。
- **未验证按 0 计**：`unverified` 条目保留在分母、`gained` 记 0。
- **覆盖率**：`coverage = 有效证据条目（有 score）/ 适用条目（非 na）`，JSON 保留 3 位小数；`provisional = unverified.length > 0`；`unverified` 清单元素为 `{id, dimension, reason, next?}`（无 `next` 时省略）。
- **判级用未取整原始总分**：`rawTotal` 不 round；`total` 仅展示值 `round1(rawTotal)`；未封顶时 `gradeFor(standard, rawTotal)`；命中封顶且原分高于封顶时 `total=capValue`、按 `capValue` 判级。`capped` 仍表示“实际被压低”（原分低于封顶时 gate 命中只进 `hitGates`）。
- `DimensionStatus` 只保留 `'scored' | 'na'`；`ScoreReport` 新增 `coverage`、`provisional`、`unverified`。

### 3. `src/commands/score.ts`

- 人类可读输出保留 16 行表 + 总分/等级/封顶/命中 gate/警告，新增：
  - `覆盖率：94.3%（33/35）`（显示 1 位小数百分比，分母/分子由维度行与清单反算）；
  - `暂定：是（未验证 N 条，结论仅供参考）` / `暂定：否`；
  - `未验证：<id>（<维度字母 维度名>）：<reason>；补证：<next>`；无则 `未验证：无`。
- 标准解析失败提示同步 v1.1（表头“总分（未取整）”、最高段含 100、封顶 67.9）。

## 先红（L-002）

先改测试/夹具为 v1.1 预期、再改实现。此时 `standard.ts` 仍只认 `95—100`，新夹具的 `95 ≤ 分数 ≤ 100` 被当成非法分数段，几乎所有 score 用例连带失败。

```console
$ npm test
ℹ tests 197
ℹ pass 153
ℹ fail 44
$ echo $?
1
```

代表性失败：

```text
✖ S1b v1.1 等级表：表头“总分（未取整）”被跳过…
  StandardParseError: 等级表第 45 行无法识别分数段：95 ≤ 分数 ≤ 100…
✖ F2 条目 N/A 超过 1/3：仍保留该维并计分…（旧实现仍 unrated / 权重 20 被剔除）
✖ C6 未验证条目：按 0 计入分母，coverage/provisional/清单正确（旧实现无字段）
✖ F7 封顶…（旧实现输出 69.0 / C，新预期 67.9 / D）
```

基线对照：改动前 `npm test` 为 **182 / 182** 全绿（工作区已含主会话对 `tests/score.test.ts` 的 `--standard` 修改）。

## 后绿（实现后）

```console
$ npm run typecheck
> project-flow@0.0.1 typecheck
> tsc --noEmit
$ echo $?
0
```

```console
$ npm run check
> project-flow@0.0.1 check
> npm run typecheck && npm test
ℹ tests 197
ℹ suites 0
ℹ pass 197
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
$ echo $?
0
```

H9 要求 182+：当前 **197 条全绿**（新增 15 条）。

## 验收证据（H1—H10）

| ID | 命令/方式 | 退出码/结果 | 证据 |
|---|---|---|---|
| H1 | 解析 `standard-v1.1.md` / `standard.md`；手工解析活标准 | 0；v1.1、16 维、权重和 100、等级 `A+[95,100] A[88,95) B[78,88) C[68,78) D[0,68)`、封顶 67.9 | 下方「H1」 |
| H2 | 解析 `standard-v1.0.md` 与 `docs/kit` 快照；CLI `--standard=standard-v1.0.md` | 0；v1.0、16 维、封顶 69、89.5/A、警告无 | 下方「H2」 |
| H3 | `gradeFor(94.96)=A`、`gradeFor(95)=A+`；CLI 94.95 边界证据 | 0；`总分：95.0` / `等级：A`（JSON `total=95, grade=A`）；核心 C8 构造 94.96 同判 A | 下方「H3」 |
| H4 | `score --evidence=evidence-cap.json` | 0；67.9 / D / `capped=true` / `hitGates=["R1"]` | 下方「H4」 |
| H5 | `score --evidence=evidence-na.json` | 0；G（4 条 2 N/A）`scored` 100/20，I 100/7；总分 89.5/A | 下方「H5」 |
| H6 | `score --evidence=bad/all-na-dimension.json` | **1**；提示 E 维全部 2 条 N/A、需 `dimensions.E.na=true`；stdout 空、无堆栈 | 下方「H6」 |
| H7 | `score --evidence=evidence-unverified.json`（人读 + JSON） | 0；83.5/B；`coverage=0.943`、`provisional=true`、清单 A2/G3 含 reason/next | 下方「H7」 |
| H8 | 7 个坏标准（权重和/缺维/缺封顶/空洞/重叠/缺头/缺尾） | **2/2/2/2/2/2/2**；消息点名原因；stdout 空、无堆栈 | 下方「H8」 |
| H9 | `npm run check` | **0**；typecheck 0 错；197/197 | 上方「后绿」 |
| H10 | `git status --porcelain` / `git status docs/kit` | 只出现允许路径；`docs/kit` 无输出（未动） | 下方「H10」 |

### H1 v1.1 标准解析

```console
$ node --input-type=module -e "import { readFileSync } from 'node:fs'; import { parseStandard } from './src/core/standard.ts'; const s = parseStandard(readFileSync('tests/fixtures/score/standard-v1.1.md','utf8')); console.log(s.version, s.dimensions.length, s.dimensions.reduce((a,d)=>a+d.weight,0), s.capValue, s.grades.map(g=>[g.grade,g.min,g.max,g.maxInclusive]));"
v1.1 16 100 67.9 [ [ 'A+', 95, 100, true ], [ 'A', 88, 95, false ], [ 'B', 78, 88, false ], [ 'C', 68, 78, false ], [ 'D', 0, 68, false ] ]
$ echo $?
0
```

活标准（启动包真实文件）同机解析：`live standard: v1.1 cap=67.9 dims=16`；`docs/kit` 快照仍是 v1.0（`cap=69 dims=16`），未改动。

### H2 v1.0 旧格式回归

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-version.json \
    --standard=tests/fixtures/score/standard-v1.0.md | grep -E '^总分|^等级|^封顶|^警告'
总分：89.5
等级：A
封顶：未命中（封顶值 69）
警告：无
$ echo $?
0
```

`tests/standard.test.ts` 的 S2 同时断言：v1.0 `95—100`/`< 68`/`**A+ 满分档**`/整数封顶 69 归一后的区间与 v1.1 完全一致；`gradeFor(v1.0, 69)=C`、`gradeFor(v1.0, 67.9)=D`（旧报告可复算）。

### H3 未取整判级

```console
$ node --input-type=module -e "…gradeFor(standard, 94.96) / gradeFor(standard, 95)…"
94.96 -> A
95 -> A+
$ echo $?
0
```

CLI 端到端（临时生成 16 维 × 10 条证据：G 得 30/40、N 得 38/40、其余满分 → 原始总分 94.95）：

```console
$ node src/cli.ts score --evidence=/tmp/flow-boundary-evidence.json \
    --standard=tests/fixtures/score/standard-v1.1.md | grep -E '^总分|^等级|^覆盖率|^暂定'
总分：95.0
等级：A
覆盖率：100.0%（160/160）
暂定：否
$ echo $?
0
```

核心测试 C8 另用自定义 4 维标准构造**精确 94.96**（A 24/25、权重 4；B/C 4 分维；D 88 权重满分），断言 `grade=A`、`total=95`（展示值四舍五入），证明判级未用展示值。

### H4 封顶 67.9

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-cap.json | grep -E '^总分|^等级|^封顶|^命中'
总分：67.9
等级：D
封顶：命中 R1，总分封顶 67.9
命中 gate：R1
$ echo $?
0
```

`--json`：`total=67.9, grade="D", capped=true, capValue=67.9, hitGates=["R1"]`（测试 F10 固定）。

### H5 N/A 超过 1/3 保留

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-na.json | grep -E '^\| (G|I) |^总分|^等级'
| G 安全 | 20 | 4 | 2 | 8 | 100.0 | 20.0 | scored |
| I 并发与一致性 | 7 | 3 | 1 | 8 | 100.0 | 7.0 | scored |
总分：89.5
等级：A
$ echo $?
0
```

手算：G 的 2 条 N/A 只从分母剔除，8/(2×4)×100 = 100，权重 20 保留；旧实现会 unrated 剔除 20 权重得 86.9。整维 N/A 夹具（`evidence-dim-na.json`）仍为 89.3/A：其余加权分 87.5 / 98 × 100 = 89.2857… → 89.3。

### H6 全 N/A 维度无声明

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/bad/all-na-dimension.json
score：证据非法：维度 E 的全部 2 条都是 N/A，但没有 dimensions.E.na=true 整维 N/A 声明；N/A 只用于审计范围内不存在的能力，请改用整维 N/A 并写清 reason
条目：dimensions.E
修法：按证据 JSON 契约修正：…
$ echo $?
1
```

stdout 为空、无堆栈（测试 F12）。

### H7 未验证条目 / 覆盖率 / 暂定

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-unverified.json | grep -E '^总分|^等级|^覆盖率|^暂定|^未验证'
总分：83.5
等级：B
覆盖率：94.3%（33/35）
暂定：是（未验证 2 条，结论仅供参考）
未验证：A2（A 需求与契约）：证据未归档；补证：补归档后复核
未验证：G3（G 安全）：缺少最近一次渗透测试记录；补证：补录 2026-10 渗透测试报告
$ echo $?
0
```

手算：A2 未验证 → A 2/(2×4)×100=25、加权 1（原 2）；G3 未验证 → G 12/(4×4)×100=75、加权 15（原 20）；89.5−1−5=83.5；35 条适用、33 条有有效证据 → 33/35=0.942857…→0.943。

`--json` 字段（单行对象）：

```json
{"standardVersion":"v1.1","total":83.5,"grade":"B","capped":false,"capValue":67.9,"hitGates":[],"coverage":0.943,"provisional":true,"unverified":[{"id":"A2","dimension":"A","reason":"证据未归档","next":"补归档后复核"},{"id":"G3","dimension":"G","reason":"缺少最近一次渗透测试记录","next":"补录 2026-10 渗透测试报告"}],"dimensions":[…],"warnings":[]}
```

`dimensions[].status` 仅出现 `scored` / `na`（测试 F10 断言）。

### H8 坏标准 exit 2

```console
$ for f in standard-weight-sum standard-missing-dimension standard-no-cap \
           standard-grade-gap standard-grade-overlap standard-grade-no-head standard-grade-no-tail; do
    node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json \
      --standard=tests/fixtures/score/bad/$f.md >/dev/null 2>/tmp/h8.err
    echo "$f exit=$? :: $(head -1 /tmp/h8.err)"
  done
standard-weight-sum exit=2 :: score：标准解析失败：权重和必须是 100，实际为 99
standard-missing-dimension exit=2 :: score：标准解析失败：权重表必须包含 A—P 共 16 个维度，实际 15 个；缺少：P
standard-no-cap exit=2 :: score：标准解析失败：找不到封顶规则：正文应含“总分封顶 67.9（D）”
standard-grade-gap exit=2 :: score：标准解析失败：等级表分数段有空洞：88—90 没有等级
standard-grade-overlap exit=2 :: score：标准解析失败：等级表分数段重叠：88—96 与 95—100 重叠
standard-grade-no-head exit=2 :: score：标准解析失败：等级表最高段必须包含 100（当前最高段 A 只到 95（不含）；应形如 95 ≤ 分数 ≤ 100）
standard-grade-no-tail exit=2 :: score：标准解析失败：等级表最低段必须从 0 分开始（实际从 68 起）
```

7 种情况 stdout 均为 0 字节、stderr 无堆栈；测试 F9 逐项断言 exit 2 + 路径 + 修法。

### H10 边界核对

```console
$ git status --porcelain
 M src/commands/score.ts
 M src/core/score.ts
 M src/core/standard.ts
 M tests/fixtures/score/…（既有 10 个夹具）
 M tests/score-core.test.ts
 M tests/score.test.ts
 M tests/standard.test.ts
?? docs/engineering/tasks/P0C-05-score-v1.1.md
?? tests/fixtures/score/bad/all-na-dimension.json
?? tests/fixtures/score/bad/standard-grade-no-head.md
?? tests/fixtures/score/bad/standard-grade-no-tail.md
?? tests/fixtures/score/bad/standard-grade-overlap.md
?? tests/fixtures/score/evidence-unverified.json
?? tests/fixtures/score/standard-v1.0.md
?? tests/fixtures/score/standard-v1.1.md

$ git status --porcelain docs/kit
（空）
```

- tracked 源码修改只有允许的 3 个文件；其余全部在 `tests/**` 与交付记录。
- `package.json`、`package-lock.json`、`tsconfig.json`、`src/cli.ts`、其他 `src/**`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录均未改。
- 未引入依赖；未执行 `git add` / `commit` / `push`。

## v1.1 与 v1.0 样例对照

| 项 | v1.1 夹具（`standard.md` / `standard-v1.1.md`） | v1.0 夹具（`standard-v1.0.md`） |
|---|---|---|
| 等级行 | `95 ≤ 分数 ≤ 100` / `88 ≤ 分数 < 95` / … / `分数 < 68` | `95—100` / `88—94` / … / `< 68` |
| 表头 | `总分（未取整）`（跳过） | `总分`（跳过） |
| 封顶 | 67.9 | 69 |
| 归一区间 | 与 v1.0 一致 | 与 v1.1 一致 |
| 同证据 `evidence-full` | 89.5 / A | 89.5 / A |
| 同证据 `evidence-cap` | 67.9 / D（capped） | 69 / C（capped，旧语义） |
| 69 分 | D（67.9 封顶已把 D 下界对齐 `分数 < 68`） | C（旧表 68—77） |

## 偏离与请主会话确认的点

1. **D1 `src/cli.ts` 的证据契约提示未更新（禁改范围内的遗留）。** `src/cli.ts`（约 410—414 行）的通用“修法”仍写“每项 score 或 na:true + 非空 reason”，没有提 `unverified`；本任务禁止修改其他 `src/**`，故未动。核心层 `EvidenceError` 消息已明确“score / na / unverified 三选一”，用户仍能看到关键契约；建议主会话在下一次允许改 `cli.ts` 时补一句 `unverified:true + 非空 reason`。任务书若要求“提示文案全量同步”，这是唯一未覆盖点。
2. **D2 `coverage` 形状与精度自定。** 任务书只写“有效证据/适用条目”，本实现 JSON 用 0—1 小数（保留 3 位，如 0.943），人类输出用 1 位百分比（94.3%）。若期望 JSON 直接输出百分比（94.3），改 `computeScore` 一行即可；当前选择便于程序消费。
3. **D3 JSON `total` 是展示值，不是原始分。** v1.1 要求“等级按未取整总分判、展示保留 1 位”，因此 94.95/94.96 会得到 `total:95`（或 95.0 人类显示）但 `grade:"A"`。JSON 未新增 `totalRaw`（任务书未要求）；若审查需要可审计原始分，建议后续加 `totalRaw`。
4. **D4 v1.0 区间的归一解释。** 旧表 `88—94` 被归一为 `[88,95)`（整数闭区间扩展到小数域），因此 v1.0 标准下 94.5 也会判 A；对旧整数报告结果不变。这是“旧格式可复算”的最小扩展，已在 S2 固定。
5. **D5 封顶等级按封顶值。** v1.1 封顶 67.9 → 等级 D（`分数 < 68`），不再有 v1.0 的“69 却标 D”冲突；v1.0 标准仍按旧表 69 → C，用于旧报告复算。任务书 H4 已按此验收。
6. **D6 两个 v1.1 夹具同内容。** 任务书要求 `tests/fixtures/score/standard.md` 更新为 v1.1，H1 又点名 `standard-v1.1.md`；为同时满足，保留 `standard-v1.1.md` 并在测试中显式引用（F1b/S1b），`standard.md` 作为既有测试默认夹具同内容。若审查希望只保留一个，可删 `standard-v1.1.md` 并把 H1 证据改为 `standard.md`。
7. **D7 维度行 JSON 形状未变。** 任务只要求新增顶层 `coverage/provisional/unverified` 并让 `status` 只留 `scored|na`；因此维度行仍是 `id/weight/items/na/gained/score/weighted/status`，未加“该维未验证条数”。未验证明细在顶层清单。
8. **D8 默认标准路径常量未改。** `STANDARD_RELATIVE_PATH` 仍是 `07-基准/基准-软件工程质量标准-v1.0.md`（活启动包与 docs/kit 的实际文件名未变，内容已是 v1.1）；未改文件名相关代码。
9. **D9 `capped` 语义保持旧定义。** 只有原分确实高于封顶值才 `capped=true`；gate 命中但原分更低时只进 `hitGates`（测试 C4b 固定）。若审查希望“命中即 capped”，需要单独决策。
10. **D10 v1.0 兼容范围是“解析 + 判级表/封顶”，N/A 语义仍按 v1.1。** 任务书第 4 条要求“不再超过 1/3 自动不评”，本实现全局生效；因此用 v1.0 夹具复算时，含条目级 N/A 的旧证据会按新语义保留维度，不再还原旧报告的 `unrated`。旧报告中的整数封顶与等级表可正常复算（F9 v1.0 用例固定 89.5/A/封顶 69）；若需要逐字节复现旧版 N/A 计分，需要按 `standard.version` 分支，任务书未要求，未实现。

## 未验证项

- `docs/kit/**` 快照仍为 v1.0，本任务按约束**未升级**；活启动包 v1.1 是权威，两者一致性依赖后续整体同步流程。
- 其他 OS（Linux/Windows）、其他 Node 版本、安装态全局 `bin` 未验证；本机只测 `node src/cli.ts`。
- 真实项目的大规模证据（数百～上千条目）未做压力测试；H3 临时证据 160 条、既有夹具 35 条。
- `--json` 旧消费者（只认 v1.0 字段）未做兼容性回归；本实现为**加字段**，未删旧字段，理论上向后兼容，但未实测外部消费脚本。
- `coverage` 在“未验证条数 > 0 但比例极小（如 5000 条中 1 条）”时，JSON 可能四舍五入到 1 且 `provisional=true`；未专门构造极端比例。
- 并发同时运行多个 `score`、stdout 重定向到同一文件等场景未验证（命令只读，无共享写状态）。
- 未验证 `unverified` 条目的 `next` 在人类输出中的超长换行/终端宽度表现；当前按单行输出。

## 失败尝试记录

1. **首次实现后仍 44 红**：`parseGradeRange` 的模板字符串里把正则 `\s` 写成了单反斜杠，TS 模板字面量将其吞成 `s`，导致 `95 ≤ 分数 ≤ 100` 仍无法识别。改为 `\\s`（运行时 `\s`）后解析通过，197/197 全绿。这是唯一一次实现方向失败，不涉及语义调整。
2. **夹具 JSON 格式噪声**：首次用 `JSON.stringify(value, null, 2)` 重写证据夹具，导致每个条目/门禁展开成多行、diff 从 1 行膨胀到 150+ 行；随后按原文件紧凑格式（对象一行、`{ "k": v }` 空格）重排，既有夹具 diff 收敛为每文件 1 行（仅 `standard.version`）。
3. 无其他失败尝试。

## 交付与恢复

- 当前 HEAD：`f66e349`（未修改，未推送）。
- 无迁移、无运行态数据、无新依赖；`score` 仍只读输入文件、只写 stdout/stderr。
- 回滚：还原 3 个 `src` 文件；删除/还原 `tests/fixtures/score/**` 与 3 个测试文件的 v1.1 改动；删除本交付记录。不影响其他命令。
- 交给主会话审查；**未执行 git add/commit/push**。
