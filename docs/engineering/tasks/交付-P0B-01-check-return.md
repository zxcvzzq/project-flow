---
title: 交付记录 · P0B-01 check-return v0.1
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent C
last_verified: 2026-10-24
verified_against: d1a0b98
---

# 交付记录：P0B-01 check-return v0.1

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent C
- 审查 Agent：主会话（非实现者）
- 变更文件：13 个路径，见下方「## 变更文件」节
- 关联需求 / 决策 / 契约：DESIGN §4.3（输出契约）、§5.3（check-return）、§7（规则清单）；D3（证据分级）、D5「不静默」；L-001 / L-002 / L-003；任务书 P0B-01；父会话 2026-10-24 补充契约「回执缺节属于内容不合规，走 exit 1」
- 风险等级：L2（新增命令、解析不可信 Markdown 输入）
- 验证环境：macOS（darwin arm64）；Node v24.14.1；npm 11.11.0；工作区 HEAD `d1a0b98`；验证时点 2026-10-24 21:52—22:07 CST

## 变更文件

- `src/core/findings.ts`（新建：Finding 结构、汇总、人类可读格式）
- `src/core/frontmatter.ts`（新建：扁平 front matter 解析，CRLF/BOM 兼容）
- `src/core/sections.ts`（新建：二级标题切节、包含匹配、占位内容判定）
- `src/core/glob.ts`（新建：最小 glob 与路径归一化）
- `src/core/task.ts`（新建：任务包 JSON 解析与字段校验）
- `src/core/receipt.ts`（新建：回执解析、变更路径与 file:line 提取）
- `src/core/rules.ts`（新建：8 条纯规则与 checkAll 编排）
- `src/commands/check-return.ts`（新建：IO 与命令编排、输入错误模型）
- `src/cli.ts`（修改：仅加 check-return 接线与帮助文本）
- `tests/check-return.test.ts`（新建：23 条 CLI 级子进程用例）
- `tests/check-return-core.test.ts`（新建：17 条纯函数用例）
- `tests/fixtures/check-return/**`（新建：1 个 good + 8 个 bad 反例夹具）
- `docs/engineering/tasks/交付-P0B-01-check-return.md`（新建：本文件）

## 实现摘要

做了什么（对应任务书工作项 1—5）：

1. **`src/core/` 纯函数层**（不读 argv、不打印、不退出）：
   - `frontmatter.ts`：只解析扁平 `key: value`，不引入 YAML 库；支持 CRLF、BOM 与开头空行；无 `---` 或未闭合时抛 `FrontMatterError`，由命令层转 exit 2。
   - `sections.ts`：按 `^## ` 切节（`###` 不算），标题按“包含”匹配（`未验证项与风险` 命中 `未验证`）；空行、子标题、`无` 等占位不算实质内容。
   - `glob.ts`：`*` 不跨 `/`、`**` 跨目录、`?` 单字符；精确路径精确匹配；`normalizePath` 折叠 `./` 与 `..`。
   - `findings.ts`：`Finding { rule, severity, message, path?, line?, hint }`、`summarize`、人类可读行、CR-03/CR-10 未实现说明。
   - `task.ts`：JSON 解析与字段校验；`id`、`criteria[].id` 必填，`criteria` 非空；字段类型错误抛 `TaskPackageError`（命令层 exit 2，指出字段名）。
   - `receipt.ts`：解析回执、提取 `## 变更文件` 的反引号路径、扫描正文 `path:line`（支持 `:line:col`，按 `path:line` 去重）；代码围栏内的示例/输出不算正文内联引用。
   - `rules.ts`：CR-01/02/04/05/06/07/08/09 各一个纯函数，文件事实通过 `fileFact` 注入；按规则编号顺序输出，结果稳定。
2. **`src/commands/check-return.ts`**：只做 IO 与编排——校验 `--repo`、强制回执为 `.md`/`.markdown`、读任务包与回执、注入 `fileFact`、调用 `checkAll`、汇总；输入问题抛 `CheckReturnInputError`，不打印、不退出。`fileFact` 以 `--repo` 的 `realpathSync` 为边界：引用先 realpath，越界直接判 outside，不 stat、不读文件。
3. **`src/cli.ts`**：新增 `CHECK_RETURN_USAGE`、USAGE 两处帮助文本、`runCheckReturn`（`parseArgs` strict、拒绝位置参数、空值显式失败）、`switch` 分支与 parseArgs 错误的 usage 选择。既有 `scaffold` / `index` 行为未改。
4. **测试与夹具**：`tests/fixtures/check-return/` 下 good + bad-01—bad-08，每个 bad 只破坏一条规则（L-003）；CLI 测试从真实子进程断言退出码、stdout/stderr、JSON、无堆栈；core 测试覆盖 glob 边界、CRLF、任务包校验与规则边界。
5. **补充契约**：缺 `## 变更文件` / 节内无反引号路径 → CR-04 error；缺 `## 未验证` → CR-07 error；缺 `## 经验系统交付检查` → CR-09 error；均 exit 1。front matter 连 `---` 都没有 → exit 2；front matter 存在但缺字段 → CR-01 error（exit 1）。

没做什么：

- 未实现 CR-03（证据分级）与 CR-10（建议与结论分离）；帮助文本与每次人类可读摘要都注明“留给人抽样”。
- 未实现 `brief`、`doctor`、`score`，未实现 git 模式（v0.1 用声明模式，不做 `git diff`）。
- 未自动修文件、未判断结论是否成立、未联网、未执行被检查内容。
- 未引入任何运行时依赖（`package.json` / `package-lock.json` 未改），未引入 YAML 库。
- 未修改 `src/commands/scaffold.ts`、`src/commands/index.ts`、`src/kit.ts`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、P0A 任务书与交付记录。
- 未执行 `git add` / `git commit` / `git push`。

有意的行为选择（任务书未逐字规定，均按“不静默”处理）：

- 任务包缺 `allowed_paths` → CR-04 error（不跳过越界检查）；缺 `reviewer` → CR-08 error（不跳过独立性检查）。
- `forbidden_paths` 命中优先于 `allowed_paths` 命中，同一路径只报一条 CR-04。
- `file:line` 只识别路径含 `.` 或 `/` 的反引号引用，避免把 `12:30` 之类文本误判为引用；不含扩展名的 `Makefile:3` 不在 v0.1 覆盖范围。

## 验证证据

| 判据 | 命令/方式 | 退出码/结果 | 证据位置 |
|---|---|---|---|
| B1 正常回执通过 | `node src/cli.ts check-return --task=…/good/task.json --receipt=…/good/receipt.md` | **0**；`errors=0 warnings=0`，无 `[error]` | 下方「CLI 手工验收 · good」；测试 B1 |
| B2 缺 front matter 字段 | 夹具 bad-01 | **1**；CR-01，指出 `status` | 下方反例表；测试 bad-01 |
| B3 判据未覆盖 | 夹具 bad-02 | **1**；CR-02 + 缺失判据 `A2` | 下方反例表；测试 bad-02 |
| B4 路径越界 | 夹具 bad-03 | **1**；CR-04 + `src/commands/scaffold.ts` | 下方反例表；测试 bad-03 |
| B5 `file:line` 不存在/超行 | 夹具 bad-04 | **1**；CR-05 + 坏行号 src/cli.ts:999999 + 文件共 244 行 | 下方反例表；测试 bad-04 |
| B6 无先红后绿 | 夹具 bad-05 | **1**；CR-06 | 下方反例表；测试 bad-05 |
| B7 有未验证项但 status=DONE | 夹具 bad-06 | **1**；CR-07 + `DONE` | 下方反例表；测试 bad-06 |
| B8 审查人=实现者 | 夹具 bad-07 | **1**；CR-08 + `施工子 Agent C` | 下方反例表；测试 bad-07 |
| B9 经验节缺失/空 | 夹具 bad-08（缺失） | **1**；CR-09 | 下方反例表；测试 bad-08 |
| B10 `--json` 可解析、字段齐全 | good + `--json`；bad-04 + `--json` | 0 / 1；`JSON.parse` 成功；含 `ok/summary/findings` | 下方「JSON 输出」 |
| B11 用法/读取/解析错误 | 缺 `--task`、坏 JSON、回执不存在、无 front matter、坏字段、缺 `--receipt`、未知标志、空值、坏 `--repo` | **均 2**；stderr 含原因/路径/修法；堆栈行 0 | 下方「exit 2」 |
| B12 glob 与解析边界 | core 单测 + CRLF 端到端 | 0；`*` 不跨 `/`、`**` 跨目录、`?` 单字符；CRLF 回执 exit 0 | 测试 `glob 边界`、`front matter：CRLF`；下方 CRLF 手工命令 |
| B13 全量闸门 | `npm run check` | **0**；typecheck 无输出 + tests 52 / pass 52 / fail 0 | 下方「后绿」 |
| B14 无越界改动 | `git -c core.quotepath=false status --short`、`git diff --name-only -- <禁止路径>` | 仅允许路径；禁止路径 diff 为空 | 下方「越界改动核对（B14）」 |

### 先红（实现前，L-002）

先写夹具与测试，再实现。此时 `src/core/**` 与 `src/commands/check-return.ts` 尚不存在：

```console
$ npm run typecheck
> tsc --noEmit

tests/check-return-core.test.ts(3,52): error TS2307: Cannot find module '../src/core/frontmatter.ts' or its corresponding type declarations.
tests/check-return-core.test.ts(4,42): error TS2307: Cannot find module '../src/core/glob.ts' or its corresponding type declarations.
tests/check-return-core.test.ts(5,30): error TS2307: Cannot find module '../src/core/receipt.ts' or its corresponding type declarations.
tests/check-return-core.test.ts(6,52): error TS2307: Cannot find module '../src/core/task.ts' or its corresponding type declarations.
tests/check-return-core.test.ts(7,26): error TS2307: Cannot find module '../src/core/rules.ts' or its corresponding type declarations.
tests/check-return-core.test.ts(8,31): error TS2307: Cannot find module '../src/core/rules.ts' or its corresponding type declarations.
tests/check-return-core.test.ts(9,34): error TS2307: Cannot find module '../src/core/task.ts' or its corresponding type declarations.
tests/check-return-core.test.ts(10,30): error TS2307: Cannot find module '../src/core/findings.ts' or its corresponding type declarations.
$ echo $?
1
```

```console
$ node --test tests/*.test.ts
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '…/src/core/frontmatter.ts' imported from …/tests/check-return-core.test.ts
✖ tests/check-return-core.test.ts
✖ B1 好夹具：退出 0，errors=0，无 [error] 行
✖ B2—B9 bad-01…bad-08：退出 1，只命中 CR-0x（8 条全红）
✖ B10 --json 好夹具 / 坏夹具
✖ B11 缺 --task / 缺 --receipt / 坏 JSON / 回执不存在 / 无 front matter / 未知标志 / 坏 --repo / 坏字段（8 条全红）
✖ B12 CR-05 相对 --repo 解析
✖ 帮助文本列出 check-return，并注明 CR-03/CR-10 留给人抽样

ℹ tests 34
ℹ pass 12
ℹ fail 22
$ echo $?
1
```

说明：新增 21 条 CLI 集成用例全红，`tests/check-return-core.test.ts` 因模块不存在整体加载失败（计 1 条失败），既有 12 条仍绿。此时 CLI 未知命令 `check-return` 走 exit 2，所有夹具断言失败。

### 后绿（实现后）

```console
$ npm run typecheck
> project-flow@0.0.1 typecheck
> tsc --noEmit

$ echo $?
0
```

```console
$ node --test tests/*.test.ts
…
ℹ tests 52
ℹ suites 0
ℹ pass 52
ℹ fail 0
ℹ duration_ms 2090.748791
$ echo $?
0
```

```console
$ npm run check
> project-flow@0.0.1 check
> npm run typecheck && npm test
…
ℹ tests 52
ℹ pass 52
ℹ fail 0
ℹ duration_ms 2066.527792
$ echo $?
0
```

### CLI 手工验收（good）

```console
$ node src/cli.ts check-return --task=tests/fixtures/check-return/good/task.json --receipt=tests/fixtures/check-return/good/receipt.md
check-return：通过（未发现形式问题）。
errors=0 warnings=0
CR-03（证据分级）、CR-10（建议与结论分离）不在 v0.1，留给人抽样。
$ echo $?
0
```

### CLI 手工验收（8 个反例，各只命中一条规则）

```console
bad-01  exit=1  [error] CR-01 front matter 缺少必填字段 status（tests/fixtures/check-return/bad-01/receipt.md）（修法：在回执开头的 front matter 补 status（非空））
bad-02  exit=1  [error] CR-02 判据 A2 未在回执正文出现（tests/fixtures/check-return/bad-02/receipt.md）（修法：在回执里写明判据 A2 的结论与证据）
bad-03  exit=1  [error] CR-04 路径越界：`src/commands/scaffold.ts` 命中 forbidden_paths（tests/fixtures/check-return/bad-03/receipt.md:22）（修法：从 ## 变更文件 移除该路径，或解除任务包的禁止声明）
bad-04  exit=1  [error] CR-05 file:line 行号超出文件行数：`src/cli.ts:999999`（文件共 244 行）（tests/fixtures/check-return/bad-04/receipt.md:38）（修法：改成文件内真实存在的行号，或更新证据）
bad-05  exit=1  [error] CR-06 没有“先红后绿”记录：需要同时出现“先红”与“后绿”，或 exit 1 与 exit 0（tests/fixtures/check-return/bad-05/receipt.md）（修法：在 ## 验证证据 补改实现前的失败输出（exit 1）与改实现后的通过输出（exit 0））
bad-06  exit=1  [error] CR-07 未验证节有实质内容，但 status=DONE（tests/fixtures/check-return/bad-06/receipt.md:38）（修法：把 status 改为 DONE_WITH_UNVERIFIED / BLOCKED，或清空未验证项）
bad-07  exit=1  [error] CR-08 审查人与实现者相同：施工子 Agent C（tests/fixtures/check-return/bad-07/receipt.md:5）（修法：让非实现者审查，并更新任务包 reviewer 或回执 owner）
bad-08  exit=1  [error] CR-09 缺少 ## 经验系统交付检查 节（tests/fixtures/check-return/bad-08/receipt.md）（修法：补该节；没有新增就写“无新增经验/知识/规则”）
```
每个反例的 stdout 均为 `errors=1 warnings=0`，且测试额外断言其余 7 条已实现规则编号不出现（证明只破坏一条规则）。

补充契约手工验证（缺节 → exit 1）：

| 场景 | 命令 | 退出码 | 输出 |
|---|---|---|---|
| 缺 `## 变更文件` | good task + 临时回执 | 1 | `[error] CR-04 缺少 ## 变更文件 节，无法核对改动路径…` |
| 缺 `## 未验证` | good task + 临时回执 | 1 | `[error] CR-07 缺少 ## 未验证 节：未声明是否存在未验证项…` |
| 缺 `## 经验系统交付检查` | 夹具 bad-08 | 1 | `[error] CR-09 缺少 ## 经验系统交付检查 节…` |
| front matter 缺字段 | 夹具 bad-01 | 1 | `[error] CR-01 front matter 缺少必填字段 status…` |

### JSON 输出（B10）

```console
$ node src/cli.ts check-return --task=…/good/task.json --receipt=…/good/receipt.md --json
{"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}
$ echo $?
0
$ node -e "const d=JSON.parse(require('fs').readFileSync('/tmp/p0b-good.json','utf8')); console.log(Object.keys(d).sort().join(','))"
findings,ok,summary
```

```console
$ node src/cli.ts check-return --task=…/bad-04/task.json --receipt=…/bad-04/receipt.md --json
{"ok":false,"summary":{"errors":1,"warnings":0},"findings":[{"rule":"CR-05","severity":"error","message":"file:line 行号超出文件行数：`src/cli.ts:999999`（文件共 244 行）","hint":"改成文件内真实存在的行号，或更新证据","path":"tests/fixtures/check-return/bad-04/receipt.md","line":38}]}
$ echo $?
1
```

`JSON.parse` 成功，finding 字段齐全（`rule / severity / message / hint / path / line`）；`--json` 模式下 stdout 只有一个 JSON 对象，没有额外文本。

### exit 2 与无堆栈（B11）

```console
$ node src/cli.ts check-return --receipt=…/good/receipt.md
缺少 --task（任务包 JSON 路径）。

用法：flow check-return --task=<任务包.json> --receipt=<交付记录.md> [--repo=<目录>] [--json]
修法：修正参数后重试；运行 flow help 查看完整用法。
$ echo $?
2
```

```console
$ node src/cli.ts check-return --task=/tmp/p0b-err/bad-task.json --receipt=…/good/receipt.md
check-return：任务包格式错误：任务包 JSON 解析失败：Expected property name or '}' in JSON at position 2 (line 1 column 3)
路径：/tmp/p0b-err/bad-task.json
修法：按任务包 v0.1 修正 --task 文件：id、criteria[].id 必填，criteria 不得为空。
$ echo $?
2
```

```console
$ node src/cli.ts check-return --task=…/good/task.json --receipt=…/good/nope.md
check-return：回执不存在。
路径：tests/fixtures/check-return/good/nope.md
修法：用对应参数指向存在的文件；确认路径拼写。
$ echo $?
2
```

```console
$ node src/cli.ts check-return --task=…/good/task.json --receipt=/tmp/p0b-err/no-fm.md
check-return：回执 front matter 无法解析：回执缺少 front matter：首个非空行不是 ---。
路径：/tmp/p0b-err/no-fm.md
修法：在文件开头补 --- 包裹的 title/doc_type/status/owner/last_verified/verified_against。
$ echo $?
2
```

同一轮还验证了缺 `--receipt`、未知标志 `--nope`、空值 `--task=`、多余位置参数、`--repo` 不存在、任务包 `criteria` 为空，均 exit 2；对全部 exit 2 的 stderr 做堆栈扫描：

```console
$ grep -HnE '^[[:space:]]+at ' /tmp/p0b-e*.txt
NO_STACK_LINES
```

### CRLF 端到端（B12）

把 good 回执整体转成 CRLF 后重跑：

```console
$ node src/cli.ts check-return --task=…/good/task.json --receipt=/tmp/p0b-err/crlf.md
check-return：通过（未发现形式问题）。
errors=0 warnings=0
CR-03（证据分级）、CR-10（建议与结论分离）不在 v0.1，留给人抽样。
$ echo $?
0
```

### 越界改动核对（B14）

```console
$ git -c core.quotepath=false status --short
 M src/cli.ts
?? docs/engineering/tasks/P0B-01-check-return-v0.1.md
?? docs/engineering/tasks/交付-P0B-01-check-return.md
?? src/commands/check-return.ts
?? src/core/
?? tests/check-return-core.test.ts
?? tests/check-return.test.ts
?? tests/fixtures/
```

归属说明：

- 本任务改动 = `src/cli.ts`（仅接线与帮助）、`src/core/**`、`src/commands/check-return.ts`、`tests/**`、本交付记录。
- `docs/engineering/tasks/P0B-01-check-return-v0.1.md` 是本任务书，开工前（本会话第一个 `git status`）已是未跟踪文件，非本任务新增。
- 禁止路径核对：`git diff --name-only -- src/commands/scaffold.ts src/commands/index.ts src/kit.ts package.json package-lock.json tsconfig.json docs/kit docs/DESIGN.md README.md docs/engineering/tasks/交付-P0A-01-工具链.md docs/engineering/tasks/交付-P0A-02-CLI.md docs/engineering/tasks/P0A-01-工具链与类型检查.md docs/engineering/tasks/P0A-02-CLI解析与静默bug.md` 输出为空。
- `git diff --stat` 仅 `src/cli.ts | 81 +`（新增 80 行、删除 1 行，均为命令接线/帮助/usage 选择）。

### 附加自检：本交付记录本身过 check-return

用按任务书 `allowed_paths` 与判据 B1—B14 生成的临时任务包（位于 `/tmp`，仅自检用，不随仓库交付）跑本文件：

```console
$ node src/cli.ts check-return --task=/tmp/p0b-self-task.json --receipt=docs/engineering/tasks/交付-P0B-01-check-return.md
check-return：通过（未发现形式问题）。
errors=0 warnings=0
CR-03（证据分级）、CR-10（建议与结论分离）不在 v0.1，留给人抽样。
$ echo $?
0
```

说明：临时任务包的 `allowed_paths` 为 `src/core/**`、`src/commands/check-return.ts`、`src/cli.ts`、`tests/**` 与本文件，`forbidden_paths` 为任务书禁止路径，`reviewer` 为主会话。该自检只验证记录形式，不构成验收。

## 复核修订（2026-10-24）

复核发现 3 个可绕过的形式检查，本轮修复 F1/F2/F3；只改 `src/core/rules.ts`、`src/commands/check-return.ts`、`tests/check-return*.test.ts` 与本记录，未改禁止路径。三条均先补回归测试、确认红，再改实现到绿。

### F1 CR-06 先红后绿的顺序

**复现（修复前）**：回执验证节只写“修复后运行 exit 0。修复前运行 exit 1。”也会通过——旧判定只看“同时出现 exit 1 与 exit 0”，不比较先后。旧逻辑谓词实测：

```console
$ node -e "const b='修复后运行 exit 0。修复前运行 exit 1。'; console.log(/exit[ \t]+1(?![0-9])/i.test(b) && /exit[ \t]+0(?![0-9])/i.test(b));"
true
```

**修复**：`checkFirstRedThenGreen` 改为比较首次出现位置——`先红` 首次位置 < `后绿` 首次位置，或 `exit 1` 首次位置 < `exit 0` 首次位置；两者满足其一才通过。

**修复后证据**：

```console
$ node src/cli.ts check-return --task=tests/fixtures/check-return/good/task.json --receipt=/tmp/p0b-rev/f1-reversed.md
[error] CR-06 没有“先红后绿”记录：需要“先红”在前且“后绿”在后，或 exit 1 在前且 exit 0 在后（/tmp/p0b-rev/f1-reversed.md）（修法：在 ## 验证证据 先写改实现前的失败输出（exit 1），再写改实现后的通过输出（exit 0））
errors=1 warnings=0
$ echo $?
1
```

```console
$ node src/cli.ts check-return --task=tests/fixtures/check-return/good/task.json --receipt=/tmp/p0b-rev/f1-forward.md
check-return：通过（未发现形式问题）。
errors=0 warnings=0
$ echo $?
0
```

新增测试：`CR-06：绿在前、红在后不算先红后绿（exit 码同理）`（含 exit 0 在前、exit 1 在后的断言）与 `CR-06：红在前、绿在后通过`。

### F2 CR-05 符号链接逃逸

**复现（修复前）**：仓库内放符号链接 `leak.txt -> /tmp/p0b-rev/outside/secret.txt`，回执声明 leak.txt:1；旧实现按字面路径判断在仓库内，随后 `readFileSync` 跟随链接读到仓库外文件并判通过。

**修复**：`assertRepo` 返回 `--repo` 的 `realpathSync` 结果；`createFileFact` 对每个引用先 `realpathSync`，再相对仓库 realpath 判断是否仍在仓库内；越界直接返回 `outside`，不 `stat`、不读文件；指向仓库内部的符号链接正常解析并放行。

**修复后证据（仓库内链接指向仓库外）**：

```console
$ ls -l /tmp/p0b-rev/repo-out/leak.txt
lrwxr-xr-x@ 1 zhuzhaoqi  wheel  31 Oct 24 22:06 /tmp/p0b-rev/repo-out/leak.txt -> /tmp/p0b-rev/outside/secret.txt
$ node src/cli.ts check-return --task=/tmp/p0b-rev/repo-out/task.json --receipt=/tmp/p0b-rev/repo-out/receipt.md --repo=/tmp/p0b-rev/repo-out
[error] CR-05 file:line 引用越出仓库：`leak.txt:1`（/tmp/p0b-rev/repo-out/receipt.md:18）（修法：引用必须相对 --repo，且不能指向仓库外）
errors=1 warnings=0
$ echo $?
1
```

越界目标同时设为 `chmod 000`：若实现先去读文件，会报“无法读取”；实际报“越出仓库”，证明边界判断先于读取。

**修复后证据（仓库内链接指向仓库内）**：

```console
$ ls -l /tmp/p0b-rev/repo-in/link.md
lrwxr-xr-x@ 1 zhuzhaoqi  wheel  7 Oct 24 22:06 /tmp/p0b-rev/repo-in/link.md -> real.md
$ node src/cli.ts check-return --task=/tmp/p0b-rev/repo-in/task.json --receipt=/tmp/p0b-rev/repo-in/receipt.md --repo=/tmp/p0b-rev/repo-in
check-return：通过（未发现形式问题）。
errors=0 warnings=0
$ echo $?
0
```

新增测试：`F2 符号链接逃逸：仓库内链接指向仓库外 → CR-05，且不读取越界文件`、`F2 符号链接放行：仓库内链接指向仓库内文件 → 通过`。

### F3 CR-07 status 带括号

**复现（修复前）**：`status: DONE（文档交付；未验）` 且未验证节有实质内容时也会通过——旧实现要求整串等于 `DONE` / `ACCEPTED` / `MERGED`，带括号后不在集合里。

**修复**：新增 `firstStatusToken`，按空白、`（`、`(`、`）`、`)`、`；`、`;`、`,`、`，` 切分，取首个非空 token 再判断；`DONE_WITH_UNVERIFIED` 仍放行。

**修复后证据**：

```console
$ node src/cli.ts check-return --task=tests/fixtures/check-return/good/task.json --receipt=/tmp/p0b-rev/f3-bracket.md
[error] CR-07 未验证节有实质内容，但 status=DONE（/tmp/p0b-rev/f3-bracket.md:38）（修法：把 status 改为 DONE_WITH_UNVERIFIED / BLOCKED，或清空未验证项）
errors=1 warnings=0
$ echo $?
1
```

```console
$ node src/cli.ts check-return --task=tests/fixtures/check-return/good/task.json --receipt=/tmp/p0b-rev/f3-ok.md
check-return：通过（未发现形式问题）。
errors=0 warnings=0
$ echo $?
0
```

新增测试：`CR-07：status 取第一个 token，DONE（…）仍按 DONE 处理`（含 `DONE，ACCEPTED` 与 `DONE_WITH_UNVERIFIED`）。

### 修订后门禁

先补回归测试后运行（修复前）：`node --test tests/*.test.ts` → exit 1，tests 52 / pass 49 / fail 3；失败恰为 F1 顺序、F2 越界、F3 status 三条（F1 红在前、F2 指向仓库内两条继续通过）。

修复后：

- `npm run typecheck` → **0**
- `node --test tests/*.test.ts` → **0**（tests 52 / pass 52 / fail 0）
- `npm run check` → **0**（tests 52 / pass 52 / fail 0，2066.53ms）

## 未验证项与风险

1. **CR-03 / CR-10 未实现**（按任务书）：证据分级、建议与结论分离仍需人抽样；帮助文本与人类可读摘要已注明。
2. **只查形式**：不判断结论是否成立、证据是否真实、修复是否有效；CR-06 只查“先红/后绿（或 exit 1/exit 0）”文本及其首次出现顺序，不验证红/绿确实对应同一次改动。
3. **声明模式**：CR-04 只认 `## 变更文件` 的反引号路径，不跑 `git diff`；回执漏报改动时本命令发现不了（任务书 v0.1 明确采用声明模式）。
4. **`file:line` 识别边界**：只识别路径含 `.` 或 `/` 的反引号引用，避免 `12:30` 误判；无扩展名文件（如 `Makefile:3`）暂不检查；反引号外的 `file:line` 不检查。
5. **front matter 只支持扁平格式**：不支持 YAML 嵌套、多行值、锚点/注释；值中的 `#` 会原样保留。本轮未引入 YAML 库。
6. **路径与行号依赖 `--repo`**：默认当前目录；已用 `realpathSync` 做符号链接边界（越界不读文件），但未覆盖“检查后被并发替换链接”的 TOCTOU 竞态（单次检查窗口极短，本地磁盘文件）。
7. **任务包缺省字段的处理是判断**：缺 `allowed_paths` 报 CR-04、缺 `reviewer` 报 CR-08（选择“不静默”）。若主会话希望改为“缺省即跳过”，需调整并补测试。
8. **扩展名强制**：回执不是 `.md` / `.markdown` 时 exit 2；任务书要求“回执不是 Markdown → 退出 2”，但未规定具体判定方式（本实现按扩展名）。
9. **未在真实历史回执上回归**：P0A 交付记录没有 `## 变更文件` 节，按任务书“暂不作为夹具”，未拿它们跑本命令。
10. **未验证其他环境**：仅 macOS + Node v24.14.1；Windows/Linux、其他 Node 24.x 未测。
11. **未做安装态验证**：未执行 `npm link` / `npm pack`；`src/cli.ts` 的 shebang 与可执行位沿用 P0A-01 状态，本轮未改权限位。
12. **全量门禁时点**：`npm run check` 在本记录写作前通过；新增文件均不参与 typecheck 之外的构建（无构建），主会话合并/复跑仍以最终快照为准。

## 与任务书的偏离

- **D1 新增 `src/core/rules.ts`**：任务书 §5 列出 6 个 core 文件（frontmatter / sections / glob / findings / receipt / task），未列规则文件。8 条规则需要纯函数落点，`src/commands/check-return.ts` 又要求“只做 IO 与编排”，故新增 `rules.ts`；路径在允许的 `src/core/**` 内，规则仍为纯函数、由命令层注入文件事实。
- **D2 CR-07 缺 `## 未验证` 节也报 error**：任务书原文是“`未验证` 节有实质内容时 status 不得是 DONE”。父会话补充契约明确“缺 `## 未验证` → CR-07 error（等同于未声明未验证项）”，本实现按补充契约执行，并加 core 测试与手工验证。
- **D3 缺节 exit 1，不是 exit 2**：按父会话补充契约，缺 `## 变更文件`（或节内无反引号路径）/ 缺 `## 未验证` / 缺 `## 经验系统交付检查` 均为内容不合规，exit 1；exit 2 只保留给参数、文件读取、任务包 JSON、front matter 解析失败。任务书原文对缺节退出码未逐条规定；本实现以补充契约为准。
- **D4 人类可读 finding 追加回执位置**：输出形如 `[error] CR-04 …（回执路径:行）（修法：…）`；任务书示例只要求 `[error] CR-04 …（修法：…）`，追加位置不改变“一条一行、末尾汇总”的契约，且让 `path`/`line` 字段在人类模式下可见。
- **D5 缺 `allowed_paths` / `reviewer` 时报 error**：任务书只规定 `id`、`criteria[].id` 必填；本实现把“无法执行 CR-04/CR-08”显式报成 error，而不是静默跳过（L-001）。
- **D6 拒绝位置参数**：`check-return` 使用 `allowPositionals: false`，多余的 `check-return extra …` 直接 exit 2。任务书只要求非法参数退出 2，未规定位置参数处理。
- **D7 `.md` / `.markdown` 扩展名强制**：落实任务书“回执不是 Markdown → 退出 2”，选择按扩展名判定。

## 经验系统交付检查

- 检索的相关经验/规则：L-001「静默回落 = 事故」、L-002「先红后绿」、L-003「负向用例必须证明路径真的通到目标行为」；DESIGN §4.3 / §5.3 / §7；D3；D5「不静默」；任务书 P0B-01。
- 采用或未采用的条目及理由：
  - **采用 L-001**：front matter 无法解析 → exit 2；缺节 → 对应 CR error（exit 1）；缺 `allowed_paths` / `reviewer` → CR error；无任何“跳过检查后报通过”的路径。
  - **采用 L-002**：先写 1 个 good 与 8 个 bad 夹具 + 40 条新测试，记录 `npm run typecheck` exit 1、`node --test` 12 通过 / 22 失败，再实现到 52/52 全绿（见「先红」「后绿」）。
  - **采用 L-003**：每个 bad 夹具只破坏一条规则；测试除断言命中规则外，还断言其余 7 条已实现规则编号不出现；good 夹具真的走完全部 8 条（有变更文件、有效 `file:line`、先红后绿、空未验证、独立 reviewer、非空经验节）。
  - **采用 D5**：所有输入错误都带“原因 + 路径 + 修法”，全部 exit 2 的 stderr 堆栈行数为 0。
- 新增问题 ID：无新增正式 ID。候选观察（供主会话决定是否登记）：
  1. 回执“缺节”与“解析失败”的边界容易混：`## 变更文件` 缺失是内容问题（exit 1），front matter 缺失是解析问题（exit 2）；本条补充契约已用测试固化。
  2. `file:line` 引用若无扩展名（`Makefile:3`）无法与时间文本区分，v0.1 选择不识别；如需覆盖应加“反引号内且以已知文件名开头”的判定。
  3. front matter 值含 `#` 时扁平解析会原样保留，可能影响 status 比对；如遇真实回执再决定是否去行内注释。
- 新增经验/知识/规则候选 ID：无新增正式条目；上述 3 条候选观察可供主会话归档。
- 失败尝试记录：
  1. **实现后首轮测试 44/46（当时共 46 条）**：两条 core 用例失败——`CR-05` 与 `CR-06` 用例覆写 `evidence` 时漏写判据 `K1`，导致 `CR-02` 同时命中；属测试数据缺陷，不是实现缺陷。补齐 `判据 K1 通过。` 后全绿；后续又补 1 条“代码围栏不参与 CR-05”用例，复核修订再补 5 条回归用例，现共 52 条。
  2. **夹具 bad-05 首次生成后仍含“先红后绿”**：good 回执的「经验系统交付检查」里有一句“采用：先红后绿…”，会满足 CR-06；在任何测试运行前改为“先写失败用例再实现”，保证 bad-05 只破坏 CR-06。
- 自动化固化结果：新增 40 条测试（23 条 CLI 子进程 + 17 条纯函数），随 `node --test tests/*.test.ts` 执行；`npm run check`（typecheck + test）exit 0，可作为门禁入口。
- 文档影响：按任务书未改 `README.md` / `docs/DESIGN.md` / `docs/kit/**`；README/DESIGN 的命令表由主会话验收后同步。
- 若无新增，填写：无新增经验/知识/规则。
