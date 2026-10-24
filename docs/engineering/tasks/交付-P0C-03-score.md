---
title: 交付记录 · P0C-03 score
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent F
last_verified: 2026-10-24
verified_against: f807d5d
---

# 交付记录：P0C-03 score（16 维加权与封顶）

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent F
- 审查 Agent：主会话（非实现者）
- 变更文件：27 个路径，见下方「## 变更文件」节
- 关联需求 / 决策 / 契约：DESIGN §5.5（其余命令）、§4.3（输出契约）；PRD F4；D5「不静默」；任务书 `docs/engineering/tasks/P0C-03-score.md`
- 风险等级：L2（算术 + 标准文档解析）
- 验证环境：macOS（Darwin arm64）；Node v24.14.1；npm 11.11.0；工作区 HEAD `f807d5d`；验证时点 2026-10-24 22:31—22:45 CST
- 工作区说明：开工时 `git status --short` 已有 P0C-01（doctor/config）、P0C-02（brief）的未跟踪文件与 `src/cli.ts` 的未提交改动，均属前序任务；本任务未修改它们。`src/cli.ts` 开工前已含 doctor/brief 接线，本任务只在其上追加 score 接线。

## 变更文件

- `src/core/standard.ts`（新建：质量标准 Markdown 解析；版本 / 16 维权重 / 等级 / 封顶；解析失败抛 `StandardParseError`）
- `src/core/score.ts`（新建：证据 JSON 校验 + 16 维计分 + 封顶 + 等级，纯函数）
- `src/commands/score.ts`（新建：证据/标准文件 IO、默认标准路径解析、错误模型、人类可读渲染）
- `src/cli.ts`（修改：只加 score 的 import、`SCORE_USAGE`、帮助文本、`runScore`、switch 分支与 parseArgs 错误 usage；既有命令行为未改）
- `tests/standard.test.ts`（新建：16 条标准解析用例；初版 11 + F13 复核 5）
- `tests/score-core.test.ts`（新建：10 条校验/计算用例）
- `tests/score.test.ts`（新建：16 条 CLI 子进程用例，按 F1—F10 组织）
- `tests/fixtures/score/**`（新建 19 个夹具：1 个正常标准、4 个坏标准、5 个正常/变体证据、9 个坏证据）
- `docs/engineering/tasks/交付-P0C-03-score.md`（新建：本文件）

## 实现摘要

做了什么（对应任务书工作项 1—4）：

1. **`src/core/standard.ts`（纯解析，不读文件、不打印）**
   - 版本：扫到首个含 `vX.Y` 的一级标题，归一为小写 `vX.Y`；找不到抛错。
   - 权重：定位 `### 1.3 权重（合计 100）` 后的第一张 Markdown 表，首列取 `A`—`P` 与维度名，第二列取非负整数权重；必须恰好 16 个维度、每个字母一次、权重和 = 100，否则抛错并给出实际值/缺失维度/重复维度。
   - 等级：定位 `### 1.4 等级` 后的第一张表，支持全角破折号 `95—100`、`< 68`、加粗等级名 `**A+ 满分档**`；等级取加粗后的首个词（`A+`）。要求存在从 0 分起的兜底档，避免出现查不到等级的分。
   - 封顶：正文正则 `总分封顶\s*(\d+)`，校验 0—100；取不到即失败。
   - 任一失败抛 `StandardParseError`（无默认权重、无兜底）；命令层转 exit 2。
2. **`src/core/score.ts`（纯函数）**
   - `parseEvidence(value)` 校验：顶层对象；`items` 非空对象且键首字母 A—P；每项 score（0—4 整数）与 na:true+非空 reason 二选一、互斥；`dimensions.<X>` 仅支持 `na:true` + 非空 reason，且与条目互斥；A—P 每维必须“有条目”或“整维 N/A”；`gates[].hit` 必须是布尔；`standard.version` 必须是字符串。错误带 `items.G1` / `dimensions.K` / `gates[0]` 等路径。
   - `computeScore(standard, evidence)`：维度分 `gained / (计分条目数 × 4) × 100`；条目 N/A 数 **严格大于** 条目总数 / 3 时该维 `unrated` 并剔除权重；整维 N/A 为 `na` 并剔除权重；总分 `Σ(维度分 × 权重) / Σ(参与权重) × 100`，保留 1 位小数；有 hit gate 时 `min(原分, capValue)`；等级按封顶后分数查解析出的等级表。`standard.version` 不一致只进 `warnings`。
   - 全部维度都不评（参与权重为 0）时拒绝计算并抛 `EvidenceError`，不静默给 0。
3. **`src/commands/score.ts`（IO 与编排）**
   - `--evidence` 必填；相对路径按 cwd 解析。文件缺失/是目录/不可读 → `ScoreInputError`（exit 2）。
   - `--standard` 缺省：读 cwd 的 `.flow.json`（复用 `loadFlowConfig`），`kit.path`（相对路径按 cwd 解析）+ `07-基准/基准-软件工程质量标准-v1.0.md`；配置坏或文件读不到 → exit 2，不回落默认标准。
   - 标准解析失败 → exit 2，带标准绝对路径与修法；证据 JSON 坏 → exit 1；证据校验失败 → exit 1，消息带证据文件与条目路径。
   - 人类可读：16 行 Markdown 表（维度/权重/条目/N/A/实得/维度分/加权分/状态）+ `总分` / `等级` / `封顶` / `命中 gate` / `警告`。不评/整维 N/A 的维度分与加权分显示 `—`。
   - `--json`：stdout 只输出一个对象，字段顺序与任务书一致（`standardVersion,total,grade,capped,capValue,hitGates,dimensions,warnings`）。
4. **`src/cli.ts`**：新增 `SCORE_USAGE`、帮助条目、`runScore`、`score` 分支与 parseArgs 错误 usage。缺 `--evidence`、空 `--evidence`/`--standard`、未知标志、多余位置参数 → exit 2（打印用法与修法，无堆栈）。

没做什么：

- 未改其他 `src/commands/**`、其他 `src/core/**`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录。
- 未引入依赖；未 `git add` / `git commit` / `git push`；未生成/修改任何证据或报告文件（score 只读、只 stdout）。

### 先红（实现前，L-002）

先写 3 个测试文件与 18 个夹具（F13 复核另加 1 个坏标准夹具），此时 `src/core/standard.ts`、`src/core/score.ts`、`src/commands/score.ts` 尚不存在，CLI 也没有 `score` 分支。

```console
$ npm run typecheck
> project-flow@0.0.1 typecheck
> tsc --noEmit

tests/score-core.test.ts(6,46): error TS2307: Cannot find module '../src/core/standard.ts' or its corresponding type declarations.
tests/score-core.test.ts(8,60): error TS2307: Cannot find module '../src/core/score.ts' or its corresponding type declarations.
tests/standard.test.ts(11,8): error TS2307: Cannot find module '../src/core/standard.ts' or its corresponding type declarations.
（另有因模块缺失导致的隐式 any 报错）
$ echo $?
1
```

```console
$ node --test tests/*.test.ts
ℹ tests 128
ℹ pass 111
ℹ fail 17
$ echo $?
1
```

说明：既有 110 条全绿；`tests/standard.test.ts`、`tests/score-core.test.ts` 因模块不存在整体加载失败；`tests/score.test.ts` 16 条中 15 条因未知命令 `score` 失败（exit 2），「用法错误」这条因未知命令同样打印用法而偶然通过。

### 后绿（实现后）

```console
$ npm run typecheck
> project-flow@0.0.1 typecheck
> tsc --noEmit
$ echo $?
0
```

```console
$ node --test tests/standard.test.ts tests/score-core.test.ts tests/score.test.ts
ℹ tests 37
ℹ pass 37
ℹ fail 0
$ echo $?
0
```

```console
$ npm run check
> npm run typecheck && npm test
ℹ tests 147
ℹ pass 147
ℹ fail 0
$ echo $?
0
```

## 验证证据

| 判据 | 命令/方式 | 退出码/结果 | 证据位置 |
|---|---|---|---|
| F1 16 维正常计算 | `node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json` | **0**；总分 89.5 / A；16 行表；各行加权分之和 89.5 | 下方「F1」；测试 F1 |
| F2 N/A 剔除与 1/3 规则 | `--evidence=tests/fixtures/score/evidence-na.json` | **0**；I（3 条 1 N/A）保留 100 分；G（4 条 2 N/A，>1/3）`unrated`、剔除权重；归一后总分 86.9 / B | 下方「F2」；测试 F2/C2 |
| F3 整维 N/A | `--evidence=tests/fixtures/score/evidence-dim-na.json` | **0**；K `na`、不参与；剩余权重 98 归一后 89.3 / A | 下方「F3」；测试 F3/C3 |
| F4 N/A 无理由 | `--evidence=tests/fixtures/score/bad/na-no-reason.json --standard=tests/fixtures/score/standard.md` | **1**；stderr 指出 `items.K1` 与 reason；stdout 空 | 下方「F4」；测试 F4 |
| F5 分数越界/非整数 | `bad/score-out-of-range.json`、`bad/score-not-integer.json` | **1/1**；stderr 指出 `items.A1.score`；stdout 空 | 下方「F5」；测试 F5 |
| F6 未知维度/缺维度 | `bad/unknown-dimension.json`、`bad/missing-dimension.json` | **1/1**；分别指出 `items.Z1`、`缺少维度 B` | 下方「F6」；测试 F6 |
| F7 封顶 | `--evidence=tests/fixtures/score/evidence-cap.json` | **0**；89.5 → 69.0，列出 `R1`；等级按 §1.4 表为 C（见「偏离」D1） | 下方「F7」；测试 F7/C4 |
| F8 等级边界 | `node --input-type=module -e '…gradeFor…'` | **0**；95/88/78/68 分别 A+/A/B/C，94.9/87.9/77.9/67.9 分别 A/B/C/D | 下方「F8」；测试 S3 |
| F9 标准解析失败 | 3 个坏标准夹具 | **2/2/2**；权重和 99、缺 P、缺封顶；stdout 空、无堆栈 | 下方「F9」；测试 S9/F9 |
| F10 `--json` | `--json` 正常/封顶 | **0/0**；stdout 单行对象；字段与数值见下 | 下方「F10」；测试 F10 |
| F11 全量闸门 | `npm run check` | **0**；typecheck 0 错；初版 147/147，F13 后 152/152（见「复核修订」） | 上方「后绿」；「复核修订」 |
| F12 边界 | `git status --short` / `git diff --name-only` | 只出现允许路径；tracked 修改仅 `src/cli.ts` | 下方「越界改动核对」 |
| F13 等级区间连续性/覆盖 | 坏标准夹具 + 手工变体 | **2**；空洞（90—94）、重叠（88—95）、缺头（无 95—100）、缺尾（无 < 68）均拒绝；正常表通过 | 下方「复核修订（F13）」 |

### F1 16 维正常（默认标准路径）

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json
| 维度 | 权重 | 条目 | N/A | 实得 | 维度分 | 加权分 | 状态 |
|---|---|---|---|---|---|---|---|
| A 需求与契约 | 4 | 2 | 0 | 4 | 50.0 | 2.0 | scored |
| B 架构与边界 | 4 | 2 | 0 | 8 | 100.0 | 4.0 | scored |
| C 数据与持久化 | 15 | 2 | 0 | 8 | 100.0 | 15.0 | scored |
| D 代码质量 | 3 | 2 | 0 | 4 | 50.0 | 1.5 | scored |
| E 稳定性与失败路径 | 15 | 2 | 0 | 8 | 100.0 | 15.0 | scored |
| F 可用性与可观测性 | 10 | 2 | 0 | 8 | 100.0 | 10.0 | scored |
| G 安全 | 20 | 4 | 0 | 16 | 100.0 | 20.0 | scored |
| H 性能与容量 | 5 | 2 | 0 | 4 | 50.0 | 2.5 | scored |
| I 并发与一致性 | 7 | 3 | 0 | 12 | 100.0 | 7.0 | scored |
| J 前端设计逻辑 | 5 | 2 | 0 | 4 | 50.0 | 2.5 | scored |
| K 多端 | 2 | 2 | 0 | 8 | 100.0 | 2.0 | scored |
| L 部署与运维 | 2 | 2 | 0 | 4 | 50.0 | 1.0 | scored |
| M 测试 | 3 | 2 | 0 | 8 | 100.0 | 3.0 | scored |
| N 文档 | 1 | 2 | 0 | 4 | 50.0 | 0.5 | scored |
| O 合规与业务风险 | 3 | 2 | 0 | 8 | 100.0 | 3.0 | scored |
| P 工程流程 | 1 | 2 | 0 | 4 | 50.0 | 0.5 | scored |

总分：89.5
等级：A
封顶：未命中（封顶值 69）
命中 gate：无
警告：无
$ echo $?
0
```

本命令用的是仓库 `.flow.json` → 启动包真实标准（`docs/kit` 快照解析另有单测 S1），不是夹具标准，证明默认路径与真实文档兼容。

### F2 N/A 与 1/3 规则

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-na.json | grep -E '^\| (G|I) |^总分|^等级'
| G 安全 | 20 | 4 | 2 | 8 | — | — | unrated |
| I 并发与一致性 | 7 | 3 | 1 | 8 | 100.0 | 7.0 | scored |
总分：86.9
等级：B
$ echo $?
0
```

手算：G 剔除 20 权重；其余加权分 69.5 / 参与权重 80 × 100 = 86.875 → 86.9。

### F3 整维 N/A

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-dim-na.json | grep -E '^\| K |^总分|^等级'
| K 多端 | 2 | 0 | 0 | 0 | — | — | na |
总分：89.3
等级：A
$ echo $?
0
```

手算：其余加权分 87.5 / 参与权重 98 × 100 = 89.2857… → 89.3。

### F4 N/A 无理由

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/bad/na-no-reason.json --standard=tests/fixtures/score/standard.md
score：证据非法：<绝对路径>/bad/na-no-reason.json：items.K1 必须提供非空 reason（说明为什么不适用）
条目：items.K1
修法：按证据 JSON 契约修正：items 非空且键首字母 A—P；……
$ echo $?
1
```

stdout 为空；stderr 无堆栈行。

### F5 分数越界 / 非整数

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/bad/score-out-of-range.json --standard=tests/fixtures/score/standard.md
score：证据非法：…：items.A1.score 必须是 0—4 的整数（得到 5）
$ echo $?
1
$ node src/cli.ts score --evidence=tests/fixtures/score/bad/score-not-integer.json --standard=tests/fixtures/score/standard.md
score：证据非法：…：items.A1.score 必须是 0—4 的整数（得到 2.5）
$ echo $?
1
```

### F6 未知维度 / 缺维度

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/bad/unknown-dimension.json --standard=tests/fixtures/score/standard.md
score：证据非法：…：items.Z1：键首字母必须是 A—P 之一（如 G1）
$ echo $?
1
$ node src/cli.ts score --evidence=tests/fixtures/score/bad/missing-dimension.json --standard=tests/fixtures/score/standard.md
score：证据非法：…：缺少维度 B 的条目：至少给一个 B 维度条目，或 dimensions.B.na=true + 非空 reason
$ echo $?
1
```

另测 `bad/both-score-and-na.json`（同时给）、`bad/empty-items.json`、`bad/gate-hit-not-boolean.json` 均 exit 1。

### F7 封顶

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-cap.json
（前 16 行与 F1 相同）
总分：69.0
等级：C
封顶：命中 R1，总分封顶 69
命中 gate：R1
警告：无
$ echo $?
0
```

### F8 等级边界

```console
$ node --input-type=module -e "import { readFileSync } from 'node:fs'; import { parseStandard, gradeFor } from './src/core/standard.ts'; const s = parseStandard(readFileSync('tests/fixtures/score/standard.md','utf8')); for (const n of [100,95,94.9,88,87.9,78,77.9,68,67.9]) console.log(n,'→',gradeFor(s,n));"
100 → A+
95 → A+
94.9 → A
88 → A
87.9 → B
78 → B
77.9 → C
68 → C
67.9 → D
$ echo $?
0
```

### F9 标准解析失败

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json --standard=tests/fixtures/score/bad/standard-weight-sum.md
score：标准解析失败：权重和必须是 100，实际为 99
路径：…/bad/standard-weight-sum.md
修法：按标准 Markdown 修正：首个一级标题含 vX.Y、### 1.3 权重表含 A—P 16 维且和为 100、### 1.4 等级表可解析、正文含“总分封顶 N”。
$ echo $?
2

$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json --standard=tests/fixtures/score/bad/standard-missing-dimension.md
score：标准解析失败：权重表必须包含 A—P 共 16 个维度，实际 15 个；缺少：P
$ echo $?
2

$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json --standard=tests/fixtures/score/bad/standard-no-cap.md
score：标准解析失败：找不到封顶规则：正文应含“总分封顶 69”
$ echo $?
2
```

三种情况 stdout 均为 0 字节，stderr 无堆栈。

### F10 `--json`

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json --json
{"standardVersion":"v1.0","total":89.5,"grade":"A","capped":false,"capValue":69,"hitGates":[],"dimensions":[{"id":"A","weight":4,"items":2,"na":0,"gained":4,"score":50,"weighted":2,"status":"scored"},…16 项…],"warnings":[]}
$ echo $?
0
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-cap.json --json
{"standardVersion":"v1.0","total":69,"grade":"C","capped":true,"capValue":69,"hitGates":["R1"],"dimensions":[…],"warnings":[]}
$ echo $?
0
```

stdout 单行、可 `JSON.parse`；封顶情况下 `capped=true`、`hitGates=["R1"]`。

### 其他手工验证

```console
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-version.json
… 警告：证据标准版本 v1.1 与标准文件版本 v1.0 不一致（按标准文件 v1.0 计算）。
$ echo $?
0

$ node src/cli.ts score
缺少 --evidence（证据 JSON 路径）。
用法：flow score --evidence=<证据.json> [--standard=<标准.md>] [--json]
$ echo $?
2

$ node src/cli.ts score --evidence=x --nope
Unknown option '--nope'
…用法…
$ echo $?
2

# 无 .flow.json 且未给 --standard
$ (cd "$(mktemp -d)" && node <repo>/src/cli.ts score --evidence=<abs>/evidence-full.json)
score：无法读取 .flow.json，不能定位默认标准（…）
路径：…/.flow.json
修法：用 --standard 显式指定标准文件，或修正 .flow.json 后重试。
$ echo $?
2
```

## 越界改动核对（F12）

```console
$ git status --short
 M src/cli.ts
?? docs/engineering/tasks/P0C-01-doctor.md        ← 前序
?? docs/engineering/tasks/P0C-02-brief.md         ← 前序
?? docs/engineering/tasks/P0C-03-score.md         ← 任务书
?? docs/engineering/tasks/P0C-04-lesson.md        ← 其他任务
?? docs/engineering/tasks/交付-P0C-01-doctor.md    ← 前序
?? docs/engineering/tasks/交付-P0C-02-brief.md     ← 前序
?? src/commands/brief.ts / doctor.ts / score.ts   ← brief/doctor 前序；score 本任务
?? src/core/brief.ts / config.ts / score.ts / standard.ts ← brief/config 前序；score/standard 本任务
?? tests/{brief,brief-core,config,doctor,score,score-core,standard}.test.ts
?? tests/fixtures/{brief,score}/
$ git diff --name-only
src/cli.ts
```

- 本任务新增/修改的 tracked 路径只有 `src/cli.ts`（追加 score 接线），其余均为新建文件；没有触碰禁止路径。
- `package.json`、`package-lock.json`、`tsconfig.json`、`src/kit.ts`、`src/core/config.ts`、`docs/DESIGN.md`、`README.md`、`docs/kit/**` 的 mtime 均早于本任务开工时间（22:31），内容未变。
- 未执行 `git add` / `git commit` / `git push`；`src/cli.ts` 中 doctor/brief 接线是前序任务留下的未提交改动，本任务未删改。

## 复核修订（F13，2026-10-24 22:42 后）

### 问题

复核发现 `parseGrades` 只保存每段的 `min`，不保存/校验 `max`：把标准里的 `88—94` 改成 `90—94` 后，88—89 成为无人覆盖的空洞，`score` 仍 **exit 0**，89.5 被静默判成 B——标准已坏，工具却当正常。

### 修复

- `StandardGrade` 增加 `max`：`A—B` → `min=A, max=B`；`< N` → `min=0, max=N-1`。
- 解析后按 `min` 升序校验：最低段 `min === 0`；每段 `current.min === previous.max + 1`（否则区分“重叠”与“空洞”）；最高段 `max === 100`。任一失败抛 `StandardParseError` → 命令层 **exit 2**，不静默出分。
- `gradeFor` 保持按 `min` 匹配（连续性已在解析时校验）：这样 94.9 仍归 A，不会因为整数 `max=94` 被误判为不可覆盖。
- 修法提示同步加上“### 1.4 等级表连续覆盖 0—100（不空洞/不重叠）”。

### 复现与修复证据

坏标准夹具 `tests/fixtures/score/bad/standard-grade-gap.md`（由正常夹具把 `88—94` 改为 `90—94`）：

```console
# 复核报告中的修复前行为（坏标准被静默接受）
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json \
    --standard=tests/fixtures/score/bad/standard-grade-gap.md
总分：89.5
等级：B
$ echo $?
0

# 修复后
$ node src/cli.ts score --evidence=tests/fixtures/score/evidence-full.json \
    --standard=tests/fixtures/score/bad/standard-grade-gap.md
score：标准解析失败：等级表分数段有空洞：88—89 没有等级
路径：…/tests/fixtures/score/bad/standard-grade-gap.md
修法：按标准 Markdown 修正：首个一级标题含 vX.Y、### 1.3 权重表含 A—P 16 维且和为 100、### 1.4 等级表连续覆盖 0—100（不空洞/不重叠）、正文含“总分封顶 N”。
$ echo $?
2
```

stdout 为 0 字节，stderr 无堆栈行。另三种变体直接调用 `parseStandard` 验证：

```console
重叠 88—95 → StandardParseError: 等级表分数段重叠：88—95 与 95—100 重叠
缺头（无 95—100） → StandardParseError: 等级表最高段必须覆盖到 100（实际只到 94）
缺尾（无 < 68） → StandardParseError: 等级表最低段必须从 0 分开始（实际为 68—77）
$ echo $?
0（脚本捕获并逐条打印，未产生 exit 1）
```

这三种与空隙同样走 `StandardParseError` → 命令层 exit 2（F9 已固定该映射）。

### 测试（+5）

- `tests/standard.test.ts`：正常表 `min/max` 连续覆盖 0—100；空洞（90—94）；重叠（88—95）；缺头（无 95—100）；缺尾（无 `< 68`）。
- `tests/score.test.ts`：F9 坏标准循环加入 `bad/standard-grade-gap.md`，断言 exit 2 且 stderr 含“空洞”。
- `tests/fixtures/score/bad/standard-grade-gap.md` 新增。
- `npm run check` → **0**；`tests 152 / pass 152 / fail 0`（初版 147 + F13 5）。

### 封顶等级

维持“按 §1.4 表”：封顶 69 → 等级 **C**。§1.5 括注的 `(D)` 不改变代码，冲突记录见「偏离 D1」。

## 偏离与请主会话确认的点

1. **D1 标准内部矛盾：封顶 69 的等级。** 标准 §1.5 写「总分封顶 69（D）」，但 §1.4 等级表写「68—77 → C」。任务书要求「等级按封顶后分数查表」，因此本实现输出 **C**，没有硬编码 D。若期望 69 显示 D，需要改标准表或补充「封顶等级独立于等级表」的规则——这是标尺本身的冲突，不是计算错误。
2. **`capped` 语义。** `capped=true` 仅表示总分**实际**被压低（有 hit gate 且原分 > capValue）；gate 命中本身始终在 `hitGates` 里。若审查希望「有 hit gate 就 `capped=true`」，改一行即可。测试 C4 已固定当前语义。
3. **不评/整维 N/A 的 JSON 形状。** 任务书只给了 `status: "scored"` 的样例；本实现用 `score: null, weighted: null, status: "unrated" | "na"`，`weight` 保留原权重，`items/na/gained` 仍给实数值。
4. **证据坏 JSON 的退出码。** 文件读不到 → exit 2；文件可读但 JSON 语法/结构不合约 → exit 1（归入「证据非法」）。任务书只写「1 证据非法 / 2 用法/读取/标准解析失败」，这里把「内容非法」放在 1。
5. **等级表必须有兜底档。** 解析时要求从 0 分起的档（如 `< 68`），否则 exit 2；避免低分查不到等级时静默。真实标准满足。
6. **舍入。** 内部用未舍入的维度分计算总分，输出时各字段统一保留 1 位小数；因此极端情况下「逐行显示加权分相加」可能与总分差 0.1。夹具刻意选了加权分本身只有 1 位小数的数据，F1 的显示值相加正好 89.5。
7. **gate id 可选。** `gates[].id` 缺省时用 `gate[<序号>]` 记录，不因此判非法（任务书只强制 `hit` 为布尔）。
8. **版本比较不区分大小写。** `v1.0` 与 `V1.0` 不告警；其余不一致只 warning，不影响退出码。

## 未验证项

- 其他 OS（Linux/Windows）与安装态（`bin` 全局链接）未验证；本机只测 `node src/cli.ts`。
- 极大/异常标准文档（表格转义竖线、CRLF、超长文件）未做压力测试；当前按行分割 `\r?\n`，理论兼容 CRLF 但未单独用例。
- 真实项目的大规模证据 JSON（数百条目）未验证；夹具为 35 条 / 16 维。
- 并发同时运行多个 score、stdout 重定向到同一文件等场景未验证（命令只读，无共享写状态）。
- `docs/kit` 快照与启动包真实标准的一致性依赖既有流程，本任务只验证解析结果（v1.0 / 16 维 / 和 100 / 封顶 69）。

## 失败尝试记录

- 首次全绿前有 1 条测试断言失败：F10 对 JSON 顶层键排序的期望写成 `capped` 在 `capValue` 前（JS 字典序实际 `capValue` 在前）。只修正测试期望，未改实现；随后 147/147 通过。
- 除上述外无其他失败尝试。
- F13 修复首次尝试把 `gradeFor` 改成 `score >= min && score <= max`，导致 94.9 因整数 `max=94` 掉出覆盖、S3 失败；改为按 `min` 匹配（连续性已在校验阶段保证）后 152/152 通过。

## 交付与恢复

- 当前 HEAD：`f807d5d`（未修改）
- 本任务不涉及迁移、不写运行态数据；如需回滚：删除上述 3 个 `src` 新文件、3 个测试文件与 `tests/fixtures/score/`，并从 `src/cli.ts` 移除 score 的 import / `SCORE_USAGE` / 帮助段 / `runScore` / `switch` 分支 / usage 映射；不影响既有命令。
- 交给主会话审查；**未执行 git add/commit/push**。
