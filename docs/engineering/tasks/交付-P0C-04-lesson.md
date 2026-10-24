---
title: 交付记录 · P0C-04 lesson
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent G
last_verified: 2026-10-24
verified_against: f807d5d
---

# 交付记录：P0C-04 lesson（经验反馈与收录）

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent G
- 审查 Agent：主会话（非实现者）
- 变更文件：19 个路径，见下方「## 变更文件」节
- 关联需求 / 决策 / 契约：DESIGN §9 D6/D7/D8、§8；启动包 `00-核心规范/工程经验系统.md` §10；任务书 `docs/engineering/tasks/P0C-04-lesson.md`
- 复核状态：主会话复核发现 F14/F15 两处，均已修复并补测试（见「## 复核修订（F14/F15）」）；当前仍为 READY_FOR_REVIEW
- 风险等级：L2（读回执 + 追加台账）
- 验证环境：macOS（Darwin arm64）；Node v24.14.1；npm 11.11.0；工作区 HEAD `f807d5d`；验证时点 2026-10-24 22:45—23:10 CST（含复核修订 F14/F15）
- 工作区说明：开工时 `git status --short` 已有 P0C-01（doctor/config）、P0C-02（brief）、P0C-03（score）的未跟踪文件与 `src/cli.ts` 的未提交改动，均属前序任务；本任务未修改它们。`src/cli.ts` 开工前已含 doctor/brief/score 接线，本任务只在其上追加 lesson 接线与帮助。

## 变更文件

- `src/core/lesson.ts`（新建，383 行：回执「本次发现」解析、台账解析/渲染、内容哈希、ID 递增、晋级提案渲染；纯函数，不读文件）
- `src/commands/lesson.ts`（新建，382 行：回执/台账文件 IO、路径解析、错误模型、`add`/`list`/`promote` 编排）
- `src/cli.ts`（修改：只加 lesson 的 import、4 个 usage 常量、帮助文本 3 行 + 说明、`runLesson*` 函数、switch 分支与 parseArgs 错误 usage；既有命令行为未改）
- `tests/lesson-core.test.ts`（新建 12 条纯函数用例、312 行：六字段/缺节/无新增/缺字段/缺 last_verified/哈希/ID/渲染/JSON/标题包含匹配/提案/单行守卫）
- `tests/lesson.test.ts`（新建 18 条 CLI 子进程用例、422 行：G1—G11 + 读取错误 + 缺口回执兼容 + 连续收录 + F14）
- `tests/fixtures/lesson/**`（新建 13 个夹具：11 个回执 + 2 个台账）
- `docs/engineering/tasks/交付-P0C-04-lesson.md`（新建：本文件）

## 实现摘要

### 1. `src/core/lesson.ts`

- `parseLessonReceipt(text)`：复用 `core/frontmatter.ts` 与 `core/sections.ts`；`## 本次发现` 按标题包含匹配。节内容只有一行、去空白/列表符号/句末标点后等于 `无` / `无新增` / `无新增经验` 或以 `无新增` 开头（覆盖“无新增经验/知识/规则”）→ `kind='none'`；多行不判，避免吞掉六字段正文。否则只认六字段（触发信号 / 一句话结论 / 证据 / 适用范围 / 失效条件 / 复核日期），行首允许 `-` / `*` / `+` / 空白，中英文冒号均可；缺任一或值为空 → `LessonContentError` 并列出全部缺失字段。收录日期只取 front matter `last_verified`，缺失 → `LessonContentError`；`verified_against` 缺失时台账来源写 `@ 未标注`。
- `contentHash(finding)`：`触发信号 + 一句话结论 + 证据` 各去首尾空白、以 `\n` 拼接后的 sha256 前 12 位。
- `parseLedger(text)`：只认 `## L-数字` 标题（`###`、`## L-abc`、`## L-001x` 均忽略）；块内解析 `- 字段：值`，未知字段忽略；标题里的结论作缺省值，状态缺省 `CANDIDATE`。
- `nextLessonId`：已解析条目的最大数字 + 1，三位补零；`sortLedgerEntries` 按数字升序。
- `appendLessonEntry`：保留台账全文，只在末尾补一个空行与条目；文件不存在/空文件时先写固定头部。只做字符串拼接，由命令层一次写入。
- `renderPromotionProposal`：标题 / 候选条目（ID、成熟度 `E1_EVIDENCED`、作用域 `GLOBAL`、状态 `PROPOSED`、来源、六字段）/ 边界（单项目证据、未跨项目验证、需评审）。不写当前时间。
- `ledgerJson`：固定 `{id,status,conclusion,source,date,hash}` 六字段。

### 2. `src/commands/lesson.ts`

- 路径：`--from` / `--ledger` / `--out` 相对当前目录解析；`--dir` 只决定默认台账位置 `<--dir>/docs/engineering/ledger/经验台账.md`（与任务书“默认台账相对 `--dir`”一致）。
- `addLesson`：读回执 → 解析 → 无新增直接返回（不读/不建台账）→ 读台账 → 内容哈希判重（已存在 → 退出 1「已收录」）→ 取下一 ID → 渲染 → 读全文 + 追加 + 一次 `writeFileSync`；缺节/缺字段/缺 `last_verified` 抛 `LessonContentError`（退出 1）。
- `listLessons`：台账不存在 → `exists=false`（人类可读输出 `台账为空（<path> 不存在）`，退出 0；`--json` 输出 `[]` 一行，退出 0）；存在则按 ID 升序给人类可读行与单行 JSON。
- `promoteLesson`：台账缺失/ID 不存在 → `LessonContentError`（退出 1）；渲染提案；无 `--out` 返回 Markdown，有 `--out` 时检查父目录、已存在需 `--force`、不带 `--force` 用 `wx` 防竞态覆盖；不写启动包、不改台账状态。
- 写入错误、目录/文件不可读、坏台账（路径是目录等）→ `LessonInputError`（退出 2），不打印堆栈。

### 3. `src/cli.ts`

新增 `lesson` 分支与三个子命令入口：缺子命令/未知子命令/缺必填/未知标志/多余位置参数/空参数/`--force` 无 `--out` 一律退出 2，打印对应子命令用法；内容错误退出 1，读取/解析错误退出 2；不打印堆栈。

## 先红（实现前，按任务书顺序先写夹具与测试）

先写 2 个测试文件与 12 个夹具（F15 复核时再加 1 个 `receipt-none-slash.md`），此时 `src/core/lesson.ts`、`src/commands/lesson.ts` 尚不存在，CLI 也没有 `lesson` 分支。

```console
$ npm run typecheck
> project-flow@0.0.1 typecheck
> tsc --noEmit

tests/lesson-core.test.ts(20,8): error TS2307: Cannot find module '../src/core/lesson.ts' or its corresponding type declarations.
tests/lesson-core.test.ts(21,36): error TS2307: Cannot find module '../src/core/lesson.ts' or its corresponding type declarations.
（另有因模块缺失导致的 unknown / 隐式 any 报错）
$ echo $?
1
```

```console
$ node --test tests/lesson-core.test.ts tests/lesson.test.ts
ℹ tests 17
ℹ pass 1
ℹ fail 16
$ echo $?
1
```

说明：`lesson-core.test.ts` 因模块不存在整体加载失败；16 条 CLI 用例中 15 条因 `lesson` 是未知命令退出 2 而失败，G11「非法参数/坏台账 → 2」因未知命令同样退出 2 偶然通过；这正是红灯（功能未实现，测试先成立）。

## 后绿（实现后）

```console
$ npm run typecheck
> project-flow@0.0.1 typecheck
> tsc --noEmit
$ echo $?
0
```

```console
$ node --test tests/lesson-core.test.ts tests/lesson.test.ts
ℹ tests 30
ℹ pass 30
ℹ fail 0
$ echo $?
0
```

```console
$ npm run check
> npm run typecheck && npm test
ℹ tests 182
ℹ pass 182
ℹ fail 0
$ echo $?
0
```

既有 152 条全绿 + 新增 30 条全绿（12 条 core 单测 + 18 条 CLI 集成；初版 28 + 复核修订 F14/F15 各 1）。

## 复核修订（F14/F15）

主会话复核发现两处；先补用例复现红，再修复，最后全量复跑。

### F14 `lesson list --json` 缺台账时输出人类文案

- 现象（修复前）：`node src/cli.ts lesson list --dir=<不存在> --json` 的 stdout 是 `台账为空（…）`，不是合法 JSON（退出码仍为 0）。根因：`runLessonList` 先判 `!result.exists`，后判 `--json`。
- 复现：新增用例「F14 list --json 缺台账：输出 []（一行）退出 0，不输出人类文案」在修复前失败（期望 stdout `[]`，实际为人类文案）。
- 修复：`runLessonList` 改为 `--json` 优先，直接输出 `result.json`（缺台账时该值已是 `[]`）并退出 0；人类可读模式仍输出「台账为空（…）」。
- 修复后证据：

```console
$ node src/cli.ts lesson list --dir="$TMP/none-x" --json
[]
$ echo $?
0
$ node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); console.log("valid json")'
valid json
$ node src/cli.ts lesson list --dir="$TMP/none-x"
台账为空（/…/docs/engineering/ledger/经验台账.md 不存在）
$ echo $?
0
```

### F15 「无新增经验/知识/规则」被当成缺字段

- 现象（修复前）：单行 `- 无新增经验/知识/规则` 走六字段校验 → `本次发现缺字段：…`，退出 1；`NO_UPDATE_TEXTS` 只覆盖 `无` / `无新增` / `无新增经验` 三个精确值。
- 复现：新增 `tests/fixtures/lesson/receipt-none-slash.md` 后，G3 与 L-C3 在修复前失败（退出 1 / 抛缺字段）。
- 修复：只对“节内只有一行”的内容，精确等于上述集合或以 `无新增` 开头时判 `none`；多行仍按六字段解析（新增 L-C12 锁定，防把六字段正文误判为无新增）。
- 修复后证据：

```console
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-none-slash.md --dir="$TMP/g3"
无新增，不收录
$ echo $?
0
$ test ! -e "$TMP/g3/docs" && echo no_ledger_dir=yes
no_ledger_dir=yes
$ node --input-type=module -e '…多行「无新增记录」+ 六字段…'
kind=finding conclusion=非法参数必须显式失败，不能回落默认值
```

### 复核后闸门

```console
$ node --test tests/lesson-core.test.ts tests/lesson.test.ts
ℹ tests 30
ℹ pass 30
ℹ fail 0
$ echo $?
0
$ npm run check
ℹ tests 182
ℹ pass 182
ℹ fail 0
$ echo $?
0
```

改动范围仅 `src/cli.ts` 的 list 输出分支与 `src/core/lesson.ts` 的单行占位判定；G1—G13 其余行为未变，182 全量回归通过。

## 验证证据（G1—G13）

手工验证全部在临时目录 `/tmp/flow-lesson-verify.SHKmwG` 中进行；未写真实 `docs/engineering/ledger/经验台账.md`。

| 判据 | 命令/方式 | 退出码/结果 | 证据位置 |
|---|---|---|---|
| G1 正常收录 | `lesson add --from=tests/fixtures/lesson/receipt-normal.md --dir=$TMP/g1` | **0**；stdout `已收录 L-001：…`；写入头部 + L-001 + 六字段 + `内容哈希：191d9f2eda8a` | 下方「G1」；测试 G1 |
| G2 缺 `## 本次发现` | 同一夹具 `receipt-no-section.md` | **1**；stderr `lesson：交付记录缺 ## 本次发现。`；台账/`docs` 目录均未创建 | 下方「G2」；测试 G2 |
| G3 内容为“无” | `receipt-none.md`、`receipt-none-variant.md`、`receipt-none-slash.md` | **0/0/0**；stdout `无新增，不收录`；台账未创建 | 下方「G3」；测试 G3 |
| G4 缺字段/空值 | `receipt-missing-fields.md`、`receipt-empty-field.md` | **1/1**；stderr `本次发现缺字段：证据、适用范围、失效条件、复核日期。`；空值点名 `缺字段：证据` | 下方「G4」；测试 G4 |
| G5 重复收录 | 同一回执跑两次；再用同内容、不同路径/日期的 `receipt-normal-copy.md` | **1**（第二次）/ **1**（副本）；stderr 含 `已收录`；台账 sha256 前后一致 | 下方「G5」；测试 G5 |
| G6 ID 递增 | 已有 L-003 的台账 + 正常回执 | **0**；stdout `已收录 L-004：…`；台账保留 L-001/L-003，新增 L-004 | 下方「G6」；测试 G6/连续收录 |
| G7 list / --json | `ledger-two.md`（L-002 在前、L-001 在后） | **0**；人类可读按 L-001、L-002 升序；JSON 单行、字段与顺序正确；缺失台账人类模式 → **0** + `台账为空（…不存在）`；缺失台账 `--json` → **0** + `[]` | 下方「G7」；测试 G7/F14 |
| G8 promote | `lesson promote --id=L-001 --ledger=ledger-two.md` | **0**；stdout 含标题/候选条目/六字段/E1_EVIDENCED/GLOBAL/PROPOSED/边界；两次运行 `diff` 逐字一致；台账 sha256 不变 | 下方「G8」；测试 G8 |
| G9 ID 不存在 | `--id=L-009` | **1**；stderr `台账里没有 L-009（现有：L-001、L-002）。`；stdout 空 | 下方「G9」；测试 G9 |
| G10 `--out` 已存在 | 预置 `原文件` 的 `--out`，先不带 `--force`，再带 `--force` | **2**（原文件仍为 `原文件`，stdout 空）/ **0**（覆盖成功）；父目录不存在 → **2** | 下方「G10」；测试 G10 |
| G11 非法参数/坏台账 | 坏台账（路径为目录）下的 add/list/promote；未知标志、未知子命令、缺 `--id`、空 `--id`、`--force` 无 `--out` | 全部 **2**；stderr 有说明、无堆栈（`stack_lines=0`） | 下方「G11」；测试 G11 |
| G12 全量闸门 | `npm run check` | **0**；typecheck 0；182/182 全绿 | 上方「后绿」 |
| G13 边界 | `git status --short` / `git diff --name-only` | 本任务只新增 lesson 相关路径；tracked 修改仅 `src/cli.ts`（含开工前已有的 doctor/brief/score 改动）；真实台账未创建 | 下方「越界改动核对」 |
| F14 `--json` 缺台账 | `lesson list --dir=<不存在> --json` | **0**；stdout `[]`（合法 JSON、单行）；人类模式仍输出 `台账为空（…）` | 下方「复核修订 F14」；测试 F14 |
| F15 无新增斜杠写法 | `receipt-none-slash.md` 单行 `- 无新增经验/知识/规则` | **0**；`无新增，不收录`；不建台账；多行 + 六字段仍按正常内容解析 | 下方「复核修订 F15」；测试 L-C3/L-C12/G3 |

### G1 正常收录

```console
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-normal.md --dir="$TMP/g1"
已收录 L-001：非法参数必须显式失败，不能回落默认值
$ echo $?
0
$ cat "$TMP/g1/docs/engineering/ledger/经验台账.md"
# 项目经验台账

> 本文件由 `flow lesson add` 追加；每条状态默认 CANDIDATE，晋级后由人改状态。

## L-001 · 非法参数必须显式失败，不能回落默认值
- 状态：CANDIDATE
- 来源：tests/fixtures/lesson/receipt-normal.md @ f807d5d
- 收录日期：2026-10-24
- 触发信号：改 CLI 参数解析
- 一句话结论：非法参数必须显式失败，不能回落默认值
- 证据：DESIGN §10.1；tests/cli.test.ts
- 适用范围：所有 CLI 命令
- 失效条件：参数解析换成库且库自身抛错
- 复核日期：2026-10-24
- 内容哈希：191d9f2eda8a
```

两次独立目录运行同一输入，两个台账 `diff` 逐字一致（同输入同输出；未写当前时间）。

### G2 缺 `## 本次发现`

```console
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-no-section.md --dir="$TMP/g2"
lesson：交付记录缺 ## 本次发现。
路径：/…/tests/fixtures/lesson/receipt-no-section.md
修法：在回执正文补「## 本次发现」，并按六个字段各写一行「- 字段：值」。
$ echo $?
1
$ ls "$TMP/g2/docs"
ls: … No such file or directory
```

旧交付记录（`交付-P0C-03-score.md`，无该节）同样 **1** 且不创建台账，证明不误写历史回执。

### G3 内容为“无”/“无新增”

```console
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-none.md --dir="$TMP/g3"
无新增，不收录
$ echo $?
0
$ ls "$TMP/g3/docs"
ls: … No such file or directory
```

`receipt-none-variant.md`（`- 无新增经验。`）同样 **0** 且不建目录；F15 补充的 `receipt-none-slash.md`（`- 无新增经验/知识/规则`）：

```console
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-none-slash.md --dir="$TMP/g3b"
无新增，不收录
$ echo $?
0
$ test ! -e "$TMP/g3b/docs" && echo no_ledger_dir=yes
no_ledger_dir=yes
```

### G4 缺字段 / 空值

```console
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-missing-fields.md --dir="$TMP/g4"
lesson：本次发现缺字段：证据、适用范围、失效条件、复核日期。
路径：/…/tests/fixtures/lesson/receipt-missing-fields.md
修法：按「- 字段：值」补齐六个字段；每个值都不能为空。
$ echo $?
1
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-empty-field.md --dir="$TMP/g4b"
lesson：本次发现缺字段：证据。
$ echo $?
1
```

### G5 重复收录

```console
$ shasum -a 256 "$TMP/g1/docs/engineering/ledger/经验台账.md"   # before
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-normal.md --dir="$TMP/g1"
lesson：已收录：内容哈希 191d9f2eda8a 已在台账中（L-001）。
路径：/…/经验台账.md
修法：同一发现不重复追加；要改内容请人工编辑台账。
$ echo $?
1
ledger_unchanged=yes
```

同一内容、不同回执路径与收录日期（`receipt-normal-copy.md`）也判重 **1**，台账不变。

### G6 ID 递增

```console
$ cp tests/fixtures/lesson/ledger-three.md "$TMP/ledger-g6.md"
$ node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-normal.md --ledger="$TMP/ledger-g6.md"
已收录 L-004：非法参数必须显式失败，不能回落默认值
$ echo $?
0
$ grep '^## L-' "$TMP/ledger-g6.md"
## L-001 · 结论一
## L-003 · 结论三
## L-004 · 非法参数必须显式失败，不能回落默认值
```

### G7 list / --json

```console
$ node src/cli.ts lesson list --ledger="$TMP/ledger-g7.md"
L-001  CANDIDATE  结论一
L-002  CANDIDATE  结论二
$ echo $?
0
$ node src/cli.ts lesson list --ledger="$TMP/ledger-g7.md" --json
[{"id":"L-001","status":"CANDIDATE","conclusion":"结论一","source":"docs/engineering/tasks/交付-A.md @ f807d5d","date":"2026-10-20","hash":"111111111111"},{"id":"L-002","status":"CANDIDATE","conclusion":"结论二","source":"docs/engineering/tasks/交付-B.md @ abc1234","date":"2026-10-21","hash":"222222222222"}]
$ node src/cli.ts lesson list --dir="$TMP/g7-none"
台账为空（/…/docs/engineering/ledger/经验台账.md 不存在）
$ echo $?
0
$ node src/cli.ts lesson list --dir="$TMP/g7-none" --json
[]
$ echo $?
0
```

### G8 promote

```console
$ node src/cli.ts lesson promote --id=L-001 --ledger="$TMP/ledger-g7.md"
# 启动包改进提案：结论一

## 候选条目

- ID：L-001
- 成熟度：E1_EVIDENCED
- 作用域：GLOBAL
- 状态：PROPOSED
- 来源：docs/engineering/tasks/交付-A.md @ f807d5d
- 触发信号：触发一
- 一句话结论：结论一
- 证据：证据一；DESIGN §9
- 适用范围：范围一
- 失效条件：失效一
- 复核日期：2026-10-20

## 边界

- 单项目证据：仅来自单个项目，未做跨项目复现；成熟度停在 E1_EVIDENCED。
- 未跨项目验证：不得当作强制规则或直接写入启动包，采用前需在本项目重新核验。
- 需评审：写入启动包前由启动包维护者评审；本提案不自动修改启动包，也不改台账状态。
$ echo $?
0
$ diff proposal-a.md proposal-b.md && echo identical
identical
$ shasum -a 256 ledger-g7.md   # before/after 相同
ledger_unchanged=yes
```

### G9 ID 不存在

```console
$ node src/cli.ts lesson promote --id=L-009 --ledger="$TMP/ledger-g7.md"
lesson：台账里没有 L-009（现有：L-001、L-002）。
路径：/…/ledger-g7.md
修法：用 flow lesson list 查看可用 ID；--id 需与台账逐字一致，如 L-001。
$ echo $?
1
```

### G10 `--out` 已存在

```console
$ printf '原文件\n' > "$TMP/out-g10.md"
$ node src/cli.ts lesson promote --id=L-001 --ledger="$TMP/ledger-g7.md" --out="$TMP/out-g10.md"
lesson：输出文件已存在。
路径：/…/out-g10.md
修法：加 --force 覆盖，或换一个 --out 路径。
$ echo $?
2
$ cat "$TMP/out-g10.md"
原文件
$ node src/cli.ts lesson promote --id=L-001 --ledger="$TMP/ledger-g7.md" --out="$TMP/out-g10.md" --force
已写入 /…/out-g10.md（提案 · L-001，未修改台账与启动包）。
$ echo $?
0
$ head -1 "$TMP/out-g10.md"
# 启动包改进提案：结论一
```

`--out` 的父目录不存在：**2**（`输出目录不存在`）。

### G11 非法参数 / 坏台账

```console
$ mkdir "$TMP/ledger-dir"
$ node src/cli.ts lesson add  --from=… --ledger="$TMP/ledger-dir"   # exit=2
$ node src/cli.ts lesson list --ledger="$TMP/ledger-dir"            # exit=2
$ node src/cli.ts lesson promote --id=L-001 --ledger="$TMP/ledger-dir"  # exit=2
lesson：台账不是普通文件。
路径：/…/ledger-dir
修法：--ledger 指向 Markdown 文件；默认台账是 docs/engineering/ledger/经验台账.md。
```

未知标志（`--nope`）、未知子命令（`frobnicate`）、无子命令、缺 `--id`、空 `--id`、`--force` 无 `--out`、`add --force` 全部 **2**；每组 `stack_lines=0`。

### G13 越界改动核对

```console
$ git diff --name-only
src/cli.ts
$ git status --short
 M src/cli.ts
?? docs/engineering/tasks/P0C-04-lesson.md
?? src/commands/lesson.ts
?? src/core/lesson.ts
?? tests/fixtures/lesson/
?? tests/lesson-core.test.ts
?? tests/lesson.test.ts
（另有开工前已存在的 P0C-01/02/03 未跟踪文件与 src/cli.ts 改动，本任务未触碰）
$ find docs/engineering/ledger -type f
（空）
```

本任务新增/修改路径全部在允许清单内：`src/core/lesson.ts`、`src/commands/lesson.ts`、`src/cli.ts`、`tests/**`、`docs/engineering/tasks/交付-P0C-04-lesson.md`。未修改其他 `src/commands/**`、其他 `src/core/**`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录；未写真实 `docs/engineering/ledger/经验台账.md`；未 `git add`/`commit`/`push`；未引入依赖。

### 自举验证（交付记录本身是合法回执）

用本文件自身的「## 本次发现」跑一遍 `add → list → promote → 重复 add`，全部写临时台账：

```console
$ node src/cli.ts lesson add --from=docs/engineering/tasks/交付-P0C-04-lesson.md --ledger="$TMP/self-ledger.md"
已收录 L-001：把“发现”收进台账时，先校验回执内容再读台账、最后一次写入，重复靠内容哈希兜底
$ echo $?
0
$ node src/cli.ts lesson list --ledger="$TMP/self-ledger.md"
L-001  CANDIDATE  把“发现”收进台账时，先校验回执内容再读台账、最后一次写入，重复靠内容哈希兜底
$ echo $?
0
$ node src/cli.ts lesson promote --id=L-001 --ledger="$TMP/self-ledger.md" | head -3
# 启动包改进提案：把“发现”收进台账时，先校验回执内容再读台账、最后一次写入，重复靠内容哈希兜底
$ echo $?
0
$ node src/cli.ts lesson add --from=docs/engineering/tasks/交付-P0C-04-lesson.md --ledger="$TMP/self-ledger.md"
lesson：已收录：内容哈希 b165f8423706 已在台账中（L-001）。
$ echo $?
1
```

## 未验证项

- **真实启动包写入/跨项目晋级**：本任务只生成提案，未写 `docs/kit/**`，也未在实际启动包仓库演练；“单项目证据只到 E1”的边界由文案固定，未做跨项目验证。
- **真实项目台账**：`add/list/promote` 的全部手工验证均在 `/tmp` 临时台账上，未在真实 `docs/engineering/ledger/经验台账.md` 上运行（按任务书要求）。
- **并发 add**：实现是“读全文 + 一次写入”、无文件锁；两个进程同时 add 可能后写覆盖。非本任务目标，未验证。
- **Windows/CRLF 与超大台账**：现有 core 解析按 `\r?\n` 写，但手工验证只在 macOS 上跑过；大台账（数万条）的性能未测。
- **`--dir` + 相对 `--ledger`/`--from` 的组合**：按下方偏离 D1 的语义实现；任务书只明确“默认台账相对 `--dir`”，未逐字规定显式路径的基准，未做额外验收。

## 偏离与决策

| # | 决策 | 理由 |
|---|---|---|
| D1 | `--from` / `--ledger` / `--out` 相对当前目录解析；只有默认台账相对 `--dir` | 任务书只规定默认台账相对 `--dir`；其余文件参数沿用 brief/score 的“相对当前目录”约定，帮助文本已写明 |
| D2 | `verified_against` 缺失不报错，来源写 `@ 未标注` | 任务书只要求 `last_verified` 缺失 → 1；不生成假事实，也不额外阻塞 |
| D3 | `--force` 不配 `--out` → 退出 2 | 与 brief 的严格参数约定一致；避免“看起来覆盖了实际写 stdout” |
| D4 | 无 front matter → 退出 2；有 front matter 但缺 `last_verified` → 退出 1 | 前者属于“解析错误”，后者任务书明确要求 1 |
| D5 | 空台账文件（0 字节）按“新建”处理，写标准头部 | 避免留下没有头部的裸条目 |
| D6 | `list --json` 优先：台账不存在时输出 `[]`（一行、合法 JSON）；只有人类可读模式输出 `台账为空（…不存在）` | 复核 F14 修正：`--json` 必须保证 stdout 是合法 JSON；“输出该提示”只适用于人类模式 |
| D7 | 内容哈希材料用 `\n` 拼三字段 | 避免不同字段拼接歧义；同输入同输出，测试锁定 |
| D8 | 新增 30 条测试（初版 28 + 复核 F14/F15 各 1；初版比预估多 2 条：标题包含匹配、连续收录） | 锁定“标题按包含匹配”“头部只出现一次”“--json 缺台账”“单行无新增守卫”四个易回归点 |

## 本次发现

- 触发信号：新增 CLI 子命令（lesson add/list/promote）并写项目台账
- 一句话结论：把“发现”收进台账时，先校验回执内容再读台账、最后一次写入，重复靠内容哈希兜底
- 证据：src/core/lesson.ts；src/commands/lesson.ts；tests/lesson.test.ts G5/G6；docs/engineering/tasks/交付-P0C-04-lesson.md
- 适用范围：所有“读回执 → 追加记录”类命令
- 失效条件：台账改由数据库/并发写入，或回执格式换成结构化附件
- 复核日期：2026-10-24
