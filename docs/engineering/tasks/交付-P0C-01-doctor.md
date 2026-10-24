---
title: 交付记录 · P0C-01 doctor
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent D
last_verified: 2026-10-24
verified_against: f807d5d
---

# 交付记录：P0C-01 doctor（配置与契约自检）

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent D
- 审查 Agent：主会话（非实现者）
- 变更文件：6 个路径，见下方「## 变更文件」节
- 关联需求 / 决策 / 契约：DESIGN §4.5（配置与启动包契约）、§5.5（其余命令）、§6.1（`.flow.json`）；D5「不静默」；L-001 / L-002 / L-003；任务书 P0C-01
- 风险等级：L1（只读检查 + `--fix` 只建目录）
- 验证环境：macOS（darwin arm64）；Node v24.14.1；npm 11.11.0；工作区 HEAD `f807d5d`；验证时点 2026-10-24 22:14—22:40 CST
- 工作区说明：开工时 `git status --short` 只有本任务书 `P0C-01-doctor.md` 未跟踪。施工期间 `docs/engineering/tasks/P0C-02-brief.md`、`P0C-03-score.md`、`P0C-04-lesson.md` 由其他 Agent 出现（mtime 22:14—22:15），不属本任务改动；本任务未修改其内容。

## 变更文件

- `src/core/config.ts`（新建：FlowConfig / ConfigError / loadFlowConfig，brief/score 可复用的配置契约）
- `src/commands/doctor.ts`（新建：D1—D6 检查、汇总、人类可读渲染、输入错误模型）
- `src/cli.ts`（修改：只加 doctor 接线、选项校验、帮助与 usage 选择；既有命令行为未改）
- `tests/config.test.ts`（新建：11 条配置读取契约用例）
- `tests/doctor.test.ts`（新建：18 条 CLI 子进程用例，按 C1—C10 组织）
- `docs/engineering/tasks/交付-P0C-01-doctor.md`（新建：本文件）

## 实现摘要

做了什么（对应任务书工作项 1—3）：

1. **配置读取（共享契约）**：`loadFlowConfig(dir)` 读取 `dir/.flow.json`，返回 `{ project, kit: { path, version }, generator?, createdAt? }`。缺文件、坏 JSON、顶层非对象、`project`/`kit`/`kit.path`/`kit.version` 缺失、类型不对或为空字符串，一律抛 `ConfigError`，`path` 为绝对配置文件路径；不回落默认值。未知字段忽略，`generator`/`createdAt` 存在时校验为字符串。
2. **`src/commands/doctor.ts`**：
   - D1：配置存在且可读；缺文件时 D1 fail（不抛异常）。
   - D2：启动包目录存在、`版本说明.md` 可读且含 `## Vx.y` 标题；`kit.path` 为相对路径时相对 `--dir` 解析。
   - D3：`kit.version` 与启动包版本一致；不一致只 warn，不写回配置。
   - D4：`docs/engineering/{tasks,evidence,ledger}` 三个目录存在；缺目录且带 `--fix` 时只 `mkdir`，成功后标 ok。
   - D5：`docs/engineering/review` 存在；缺失只 warn，`--fix` 不创建。
   - D6：仅在给出 `--check-index` 时，用既有 `syncIndex` 比对；目录/文件都相对 `--dir` 解析。
   - 输出：人类可读为 `[ok|warn|fail] Dn …` + `ok=N warn=N fail=N`；`--json` 为 `{ok, checks, summary}`，两者共用同一份 checks/summary。
3. **`src/cli.ts`**：新增 `DOCTOR_USAGE`、帮助段落、`runDoctor` 接线与 parseArgs 错误的 usage 选择。`--dir` 空值、`--check-index` 空值/缺冒号/任一侧为空 → exit 2；未知标志、多余位置参数由 `parseArgs` 兜底 exit 2。
4. **退出码**：0 = 无 fail（允许 warn）；1 = 有 fail；2 = 用法/读取/解析错误。所有 exit 2 路径只打印原因、路径、修法，不打印堆栈；`--json` 下 exit 2 也不向 stdout 写 JSON（与既有 `check-return` 一致）。
5. **测试**：先写 29 条新用例（11 条配置契约 + 18 条 CLI），记录红（typecheck exit 1；`node --test` tests 70 / pass 52 / fail 18），再实现到全绿（tests 81 / pass 81 / fail 0）。D1—D6 的合法性依赖 kit 的绝对路径，测试用 `mkdtempSync` 临时目录生成「项目 + 假启动包 + 配置 + 索引」夹具，不新增静态夹具文件。

没做什么：

- 未改 `src/commands/{scaffold,index,check-return}.ts`、`src/core/{rules,receipt,frontmatter,sections,glob,task,findings}.ts`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书与交付记录。
- 未引入依赖；未改 `.flow.json` 版本；未自动生成索引；未实现 `brief` / `score` / `lesson`。
- 未执行 `git add` / `git commit` / `git push`。

### 先红（实现前，L-002）

先写 `tests/config.test.ts` 与 `tests/doctor.test.ts`，此时 `src/core/config.ts`、`src/commands/doctor.ts` 尚不存在，CLI 也没有 `doctor` 分支。

```console
$ npm run typecheck
> tsc --noEmit

tests/config.test.ts(6,45): error TS2307: Cannot find module '../src/core/config.ts' or its corresponding type declarations.
tests/config.test.ts(28,18): error TS18046: 'error' is of type 'unknown'.
tests/config.test.ts(29,15): error TS18046: 'error' is of type 'unknown'.
tests/config.test.ts(29,77): error TS18046: 'error' is of type 'unknown'.
tests/config.test.ts(30,15): error TS18046: 'error' is of type 'unknown'.
tests/config.test.ts(64,23): error TS2339: Property 'generator' does not exist on type '{ project: string; kit: { path: string; version: string; }; }'.
tests/config.test.ts(65,23): error TS2339: Property 'createdAt' does not exist on type '{ project: string; kit: { path: string; version: string; }; }'.
$ echo $?
1
```

```console
$ node --test tests/*.test.ts
✖ tests/config.test.ts（模块不存在，整体加载失败）
✖ C1 合法项目：exit 0，D1—D5 全 ok，无 fail
✖ C2 缺 .flow.json：exit 1，D1 fail，输出里带配置绝对路径
✖ C3 JSON 损坏：exit 2，stderr 有路径与修法，无堆栈，stdout 为空
✖ C3 必填字段缺失 / 类型错：exit 2，stderr 指出字段名、路径与修法，无堆栈
✖ C4 启动包目录不存在：exit 1，D2 fail，提示路径
✖ C4 启动包缺 版本说明.md：exit 1，D2 fail
✖ C5 版本不一致：exit 0，D3 只 warn，不修改 .flow.json
✖ C6 缺 tasks 目录：exit 1，D4 fail 并点名目录
✖ C7 --fix 只建三个目录、不写文件、不建 review，且可重复执行
✖ C8 --check-index 与旧索引不一致：exit 1，D6 fail；更新后一致则 exit 0
✖ C8 --check-index 索引目录不存在：exit 1，D6 fail（不是 exit 2）
✖ C9 --json 合法项目：可解析，形状与 summary 计数一致
✖ C9 --json 失败项目：exit 1，ok=false，fail 计数正确，无人类可读行
✖ C10 未知标志 / 多余位置参数：exit 2，打印用法，无堆栈
✖ C10 --check-index 非法组合：exit 2，无堆栈
✖ C10 --dir 不存在 / 不是目录 / 空值：exit 2，无堆栈
✖ 帮助文本列出 doctor、--check-index 与 --fix
ℹ tests 70
ℹ pass 52
ℹ fail 18
$ echo $?
1
```

说明：既有 52 条全绿；`tests/config.test.ts` 因模块不存在整体计 1 条失败，`tests/doctor.test.ts` 17 条 CLI 用例全部因未知命令 `doctor`（exit 2）失败。实现后又补 1 条「`--dir` 省略时以当前目录为根」，最终为 29 条新增、81 条总数。

### 后绿（实现后）

```console
$ npm run typecheck
> tsc --noEmit
$ echo $?
0
```

```console
$ node --test tests/*.test.ts
ℹ tests 81
ℹ suites 0
ℹ pass 81
ℹ fail 0
$ echo $?
0
```

```console
$ npm run check
> project-flow@0.0.1 check
> npm run typecheck && npm test
ℹ tests 81
ℹ suites 0
ℹ pass 81
ℹ fail 0
$ echo $?
0
```

## 验证证据

| 判据 | 命令/方式 | 退出码/结果 | 证据位置 |
|---|---|---|---|
| C1 合法项目全过 | 临时项目 + 假启动包 + review 目录，`node src/cli.ts doctor --dir=$BASE/good` | **0**；`ok=5 warn=0 fail=0` | 下方「C1」；测试 C1 |
| C2 缺 `.flow.json` | 临时目录 | **1**；D1 fail；输出含 `.flow.json` 绝对路径 | 下方「C2」；测试 C2 |
| C3 坏 JSON / 缺字段 | 临时 `.flow.json` | **2**；stderr 有路径、原因、修法；堆栈 0 行 | 下方「C3」；测试 C3 |
| C4 启动包目录不存在 | 配置指向不存在路径 | **1**；D2 fail；提示 kit 路径 | 下方「C4」；测试 C4 |
| C5 版本不一致 | 假启动包 v4.5，配置记录 v4.4 | **0**；D3 warn；`.flow.json` sha256 未变 | 下方「C5」；测试 C5 |
| C6 缺工程目录 | 删 `docs/engineering/tasks` | **1**；D4 fail 并点名 tasks | 下方「C6」；测试 C6 |
| C7 `--fix` 只建目录 | 删三个目录后跑 | **0**；三个目录出现、均为空；文件列表不变；review 未创建；重复执行仍 0 | 下方「C7」；测试 C7 |
| C8 `--check-index` 不一致 | 写旧索引后跑 | **1**；D6 fail；重新生成后 **0** / D6 ok | 下方「C8」；测试 C8 |
| C9 `--json` | 合法/失败各一次 | 0 / 1；`JSON.parse` 成功；keys 与 summary 计数正确 | 下方「C9」；测试 C9 |
| C10 非法参数 | 未知标志、坏 `--check-index`、坏 `--dir`、位置参数 | **均 2**；堆栈 0 行；stdout 为空 | 下方「C10」；测试 C10 |
| C11 全量闸门 | `npm run check` | **0**；tests 81 / pass 81 / fail 0 | 上方「后绿（实现后）」 |
| C12 边界 | `git status --short`、`git diff --name-only -- <禁止路径>` | 本任务改动仅出现在允许路径；禁止路径 diff 为空；全量 status 另含其他 Agent 的任务书（见下） | 下方「C12 越界改动核对」 |

### 手工验收

以下命令使用同一临时基点 `BASE=/tmp/p0c-manual.B2McY3`；假启动包 `kit-v44` / `kit-v45` 的 `版本说明.md` 分别含 `## V4.4` / `## V4.5`。先由 `flow scaffold` 生成 `good`，再补 `docs/engineering/review`。

#### C1 合法项目

```console
$ node src/cli.ts doctor --dir="$BASE/good"
[ok] D1 配置可读（…/good/.flow.json）
[ok] D2 启动包目录存在，版本说明可读（v4.4）（…/kit-v44）
[ok] D3 启动包版本一致（v4.4）（…/good/.flow.json）
[ok] D4 工程目录齐全（3/3）
[ok] D5 审查目录存在（…/good/docs/engineering/review）
ok=5 warn=0 fail=0
$ echo $?
0
```

#### C2 缺 `.flow.json`

```console
$ node src/cli.ts doctor --dir="$BASE/c2-no-config"
[fail] D1 缺少 .flow.json（运行 flow scaffold 生成）（…/c2-no-config/.flow.json）
[fail] D2 无法检查启动包：缺少 .flow.json
[warn] D3 无法比对启动包版本：缺少 .flow.json
[ok] D4 工程目录齐全（3/3）
[ok] D5 审查目录存在（…/c2-no-config/docs/engineering/review）
ok=2 warn=1 fail=2
$ echo $?
1
```

D1 已 fail 且提示配置路径；D2/D3 因缺少 `kit.path` 无法检查，按「不静默」显式标 fail/warn，而不是假装通过。

#### C3 坏 JSON / 缺必填字段

```console
$ cat "$BASE/c3-bad-json/.flow.json"
{ not json
$ node src/cli.ts doctor --dir="$BASE/c3-bad-json"
doctor：配置不可用：.flow.json 不是合法 JSON：Expected property name or '}' in JSON at position 2 (line 1 column 3)
路径：…/c3-bad-json/.flow.json
修法：按 .flow.json 契约补齐 project、kit.path、kit.version（非空字符串），或运行 flow scaffold 重新生成；doctor 不回落默认值。
$ echo $?
2
$ grep -cE '^[[:space:]]+at ' <stderr>
0
```

```console
$ node src/cli.ts doctor --dir="$BASE/c3-missing-field"
doctor：配置不可用：缺少必填字段 kit.version（字符串，非空）
路径：…/c3-missing-field/.flow.json
修法：按 .flow.json 契约补齐 project、kit.path、kit.version（非空字符串），或运行 flow scaffold 重新生成；doctor 不回落默认值。
$ echo $?
2
```

两次 stdout 均为空；stderr 无堆栈。

#### C4 启动包目录不存在 / 缺版本说明

```console
$ node src/cli.ts doctor --dir="$BASE/c4-missing-kit"
[ok] D1 配置可读（…/c4-missing-kit/.flow.json）
[fail] D2 启动包目录不存在（…/no-such-kit）
[warn] D3 无法比对启动包版本：启动包目录不存在（…/no-such-kit）
[ok] D4 工程目录齐全（3/3）
[ok] D5 审查目录存在（…/c4-missing-kit/docs/engineering/review）
ok=3 warn=1 fail=1
$ echo $?
1
```

另用空启动包目录（无 `版本说明.md`）跑：exit **1**，`[fail] D2 启动包缺少 版本说明.md`。

#### C5 版本不一致（只警告）

```console
$ node src/cli.ts doctor --dir="$BASE/c5-version-mismatch"
[ok] D1 配置可读（…/c5-version-mismatch/.flow.json）
[ok] D2 启动包目录存在，版本说明可读（v4.5）（…/kit-v45）
[warn] D3 启动包版本不一致：配置记录 v4.4，启动包为 v4.5（只警告，不自动改）（…/c5-version-mismatch/.flow.json）
[ok] D4 工程目录齐全（3/3）
[ok] D5 审查目录存在（…/c5-version-mismatch/docs/engineering/review）
ok=4 warn=1 fail=0
$ echo $?
0
$ [ "$BEFORE" = "$AFTER" ] && echo CONFIG_UNCHANGED
CONFIG_UNCHANGED
```

配置前后 sha256 相同，未自动改版本。

#### C6 缺工程目录

```console
$ node src/cli.ts doctor --dir="$BASE/c6-missing-dir"
[ok] D1 配置可读（…/c6-missing-dir/.flow.json）
[ok] D2 启动包目录存在，版本说明可读（v4.4）（…/kit-v44）
[ok] D3 启动包版本一致（v4.4）（…/c6-missing-dir/.flow.json）
[fail] D4 缺少工程目录：docs/engineering/tasks（可加 --fix 创建空目录）（…/c6-missing-dir/docs/engineering/tasks）
[ok] D5 审查目录存在（…/c6-missing-dir/docs/engineering/review）
ok=4 warn=0 fail=1
$ echo $?
1
```

#### C7 `--fix` 只建目录

删 `tasks`/`evidence`/`ledger` 三个目录后：

```console
$ node src/cli.ts doctor --dir="$BASE/c7-fix" --fix
[ok] D1 配置可读（…/c7-fix/.flow.json）
[ok] D2 启动包目录存在，版本说明可读（v4.4）（…/kit-v44）
[ok] D3 启动包版本一致（v4.4）（…/c7-fix/.flow.json）
[ok] D4 已创建缺失目录：docs/engineering/tasks、docs/engineering/evidence、docs/engineering/ledger
[ok] D5 审查目录存在（…/c7-fix/docs/engineering/review）
ok=5 warn=0 fail=0
$ echo $?
0
$ find "$BASE/c7-fix" -type f
…/c7-fix/.flow.json
…/c7-fix/README.md
…/c7-fix/docs/engineering/README.md
```

三个目录均出现且为空；文件列表与运行前相同。另删 review 目录后跑 `--fix`：exit **0**，D5 warn，`review` 仍不存在（`REVIEW_EXISTS:no`）；紧接着第二次 `--fix`：exit **0**，D4 `工程目录齐全（3/3）`，幂等。

#### C8 `--check-index` 索引漂移

```console
$ node src/cli.ts doctor --dir="$BASE/c8-index" --check-index=docs/notes:docs/INDEX.md
[ok] D1 配置可读（…/c8-index/.flow.json）
[ok] D2 启动包目录存在，版本说明可读（v4.4）（…/kit-v44）
[ok] D3 启动包版本一致（v4.4）（…/c8-index/.flow.json）
[ok] D4 工程目录齐全（3/3）
[ok] D5 审查目录存在（…/c8-index/docs/engineering/review）
[fail] D6 索引与目标文件不一致（应为 2 条）；用 flow index --write 更新（…/c8-index/docs/INDEX.md）
ok=5 warn=0 fail=1
$ echo $?
1
```

```console
$ node src/cli.ts index "$BASE/c8-index/docs/notes" --out="$BASE/c8-index/docs/INDEX.md" --write
已更新 …/c8-index/docs/INDEX.md。
$ node src/cli.ts doctor --dir="$BASE/c8-index" --check-index=docs/notes:docs/INDEX.md
…
[ok] D6 索引与目标文件一致（2 条）（…/c8-index/docs/INDEX.md）
ok=6 warn=0 fail=0
$ echo $?
0
```

另以 `--check-index=no-such-dir:INDEX.md` 验证索引目录不存在：exit **1**，D6 fail（运行期项目状态问题，不是用法错误）。

#### C9 `--json`

```console
$ node src/cli.ts doctor --dir="$BASE/good" --json
{"ok":true,"checks":[{"id":"D1","status":"ok","message":"配置可读","path":"…/good/.flow.json"},…,{"id":"D5","status":"ok","message":"审查目录存在","path":"…/good/docs/engineering/review"}],"summary":{"ok":5,"warn":0,"fail":0}}
$ echo $?
0
$ node -e "const d=JSON.parse(require('fs').readFileSync('/tmp/p0c-json-ok.txt','utf8'));console.log(Object.keys(d).sort().join(','), JSON.stringify(d.summary), d.checks.length, d.ok)"
checks,ok,summary {"ok":5,"warn":0,"fail":0} 5 true
```

```console
$ node src/cli.ts doctor --dir="$BASE/c6-missing-dir" --json
{"ok":false,"checks":[…,{"id":"D4","status":"fail","message":"缺少工程目录：docs/engineering/tasks（可加 --fix 创建空目录）","path":"…/c6-missing-dir/docs/engineering/tasks"},…],"summary":{"ok":4,"warn":0,"fail":1}}
$ echo $?
1
$ node -e "const d=JSON.parse(require('fs').readFileSync('/tmp/p0c-json-fail.txt','utf8'));console.log(Object.keys(d).sort().join(','), JSON.stringify(d.summary), d.ok, d.checks.filter(c=>c.status==='fail').map(c=>c.id).join(','))"
checks,ok,summary {"ok":4,"warn":0,"fail":1} false D4
```

`--json` 时 stdout 只有一个 JSON 对象；summary 计数与 checks 状态逐项一致。

#### C10 非法参数

用同一批命令记录退出码与堆栈行数：

| 场景 | 命令 | 退出码 | 堆栈行数 | stdout 字节数 |
|---|---|---|---|---|
| 未知标志 | `doctor --dir=$BASE/good --nope` | 2 | 0 | 0 |
| 多余位置参数 | `doctor --dir=$BASE/good extra` | 2 | 0 | 0 |
| `--check-index` 无冒号 | `doctor --dir=$BASE/good --check-index=bad` | 2 | 0 | 0 |
| `--check-index` 空值 | `doctor --dir=$BASE/good --check-index=` | 2 | 0 | 0 |
| `--check-index` 仅冒号 | `doctor --dir=$BASE/good --check-index=:` | 2 | 0 | 0 |
| `--check-index` 右侧为空 | `doctor --dir=$BASE/good --check-index=dir:` | 2 | 0 | 0 |
| `--dir` 不存在 | `doctor --dir=$BASE/no-such-project` | 2 | 0 | 0 |
| `--dir` 是文件 | `doctor --dir=$BASE/c10/not-a-dir` | 2 | 0 | 0 |
| `--dir=` 空值 | `doctor --dir=` | 2 | 0 | 0 |

样例 stderr：

```console
$ node src/cli.ts doctor --dir="$BASE/good" --nope
Unknown option '--nope'

用法：flow doctor [--dir=<项目目录>] [--check-index=<目录>:<文件>] [--fix] [--json]
修法：修正参数后重试；运行 flow help 查看完整用法。
$ echo $?
2
```

```console
$ node src/cli.ts doctor --dir="$BASE/no-such-project"
doctor：项目目录不存在：…/no-such-project
路径：…/no-such-project
修法：用 --dir 指向存在的项目目录，或省略 --dir 使用当前目录。
$ echo $?
2
```

### C12 越界改动核对

```console
$ git -c core.quotepath=false status --short
 M src/cli.ts
?? docs/engineering/tasks/P0C-01-doctor.md
?? docs/engineering/tasks/P0C-02-brief.md
?? docs/engineering/tasks/P0C-03-score.md
?? docs/engineering/tasks/P0C-04-lesson.md
?? docs/engineering/tasks/交付-P0C-01-doctor.md
?? src/commands/doctor.ts
?? src/core/config.ts
?? tests/config.test.ts
?? tests/doctor.test.ts
```

归属说明：

- 本任务改动 = `src/cli.ts`（仅接线与帮助）、`src/core/config.ts`、`src/commands/doctor.ts`、`tests/config.test.ts`、`tests/doctor.test.ts`、本交付记录。
- `P0C-01-doctor.md` 是任务书，开工前（本会话第一个 `git status`）已是未跟踪文件，非本任务新增。
- `P0C-02-brief.md`、`P0C-03-score.md`、`P0C-04-lesson.md` 是其他 Agent 的并行任务书（mtime 22:14—22:15），非本任务新增、未修改；因此 `git status --short` 的全量输出会多于本任务允许路径，不能单独作为「无越界」证据。
- 禁止路径核对：

```console
$ git diff --name-only -- src/commands/scaffold.ts src/commands/index.ts src/commands/check-return.ts \
    src/core/rules.ts src/core/receipt.ts src/core/frontmatter.ts src/core/sections.ts \
    src/core/glob.ts src/core/task.ts src/core/findings.ts src/kit.ts package.json \
    package-lock.json tsconfig.json docs/kit docs/DESIGN.md README.md \
    docs/engineering/tasks/P0A-01-工具链与类型检查.md \
    docs/engineering/tasks/P0A-02-CLI解析与静默bug.md \
    docs/engineering/tasks/P0B-01-check-return-v0.1.md \
    docs/engineering/tasks/交付-P0A-01-工具链.md \
    docs/engineering/tasks/交付-P0A-02-CLI.md \
    docs/engineering/tasks/交付-P0B-01-check-return.md
$ echo $?
0
```

```console
$ git status --short -- src/cli.ts src/core/config.ts src/commands/doctor.ts tests docs/engineering/tasks/交付-P0C-01-doctor.md
 M src/cli.ts
?? docs/engineering/tasks/交付-P0C-01-doctor.md
?? src/commands/doctor.ts
?? src/core/config.ts
?? tests/config.test.ts
?? tests/doctor.test.ts
```

```console
$ git diff --stat
 src/cli.ts | 92 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++-
 1 file changed, 91 insertions(+), 1 deletion(-)
```

`src/cli.ts` 的 91 行新增全部为：配置/命令 import、`DOCTOR_USAGE`、USAGE 中的 doctor 条目、`reportConfigError`/`reportDoctorInputError`/`runDoctor`、switch 分支与 parseArgs 错误的 usage 选择；既有命令逻辑未改。

## 未验证项与风险

1. **其他环境未验证**：仅在 macOS arm64 + Node v24.14.1 验证；Windows/Linux、其他 Node 24.x 未测。`--check-index` 按最后一处冒号切分，未覆盖 Windows 盘符式绝对路径。
2. **权限异常未做端到端用例**：`版本说明.md` 不可读、`.flow.json` 不可读、`--fix` 遇到只读父目录等路径有 try/catch（分别转 D2 fail / exit 2 / D4 fail），但未用 `chmod 000` 等真实权限夹具验证；以 root 运行时权限位也不生效。
3. **符号链接边界未测**：doctor 按 `statSync`/`existsSync` 跟随链接；`kit.path` 或 `--check-index` 指向符号链接时，按目标路径读取，未像 `check-return` 那样做 realpath 越界判断。本命令只读本地项目内路径，未把「防逃逸」列为需求；若后续暴露给不可信输入再补。
4. **D6 依赖既有 `syncIndex` 的语义**：与 `flow index --check` 一致（默认排除 `README.md`、只扫一级 Markdown、按文件名排序）；未支持 `--exclude` 透传（任务书未要求）。若索引目标在扫描目录内且文件名参与索引，会出现自我引用，本轮未额外处理。
5. **版本比较规则**：`kit.version` 与 `版本说明.md` 的 `## Vx.y` 比较时 trim + 小写化，因此 `V4.4` 与 `v4.4` 视为一致；不做语义化版本区间比较。
6. **缺少 `.flow.json` 时的输出**：D1 fail；D2 记 fail、D3 记 warn（无法检查启动包），因此 summary 的 fail 数大于 1。C2 只要求 D1 fail 与 exit 1，本实现按「不静默」显式表达无法检查，而不是跳过。
7. **`--json` 的 exit 2 不输出 JSON**：参数/读取/解析错误只写 stderr，stdout 为空；任务书只定义成功检查的 JSON 形状，未定义错误 JSON。沿用既有 `check-return` 的做法。
8. **未做安装态验证**：未执行 `npm link` / `npm pack`；`bin` 与 shebang 沿用 P0A-01 状态。
9. **并行工作区**：其他 Agent 的任务书在施工期间出现在 `git status`；本记录不把其变动计入本任务，也未修改。若主会话在本任务之后合并其他命令，`src/cli.ts` 需要统一复核 usage 与 switch。
10. **未在真实启动包上跑**：手工验收使用临时假启动包（`## V4.4` / `## V4.5`）；真实启动包路径与版本读取未作为本轮判据。

## 与任务书的偏离

- **D1 缺 `.flow.json` 时 D2/D3 也给出结果**：任务书只规定 D1 fail。由于缺少 `kit.path` 无法检查启动包，本实现把 D2 标 fail、D3 标 warn（而不是静默跳过），summary 的 fail 会多于 1；C2 的退出码与 D1 判据不变。
- **D2 可选字段校验**：任务书只要求 `project`/`kit.path`/`kit.version`；本实现额外把 `generator`/`createdAt` 存在时的类型错误也报 `ConfigError`，保证 `FlowConfig` 返回类型可信（不静默丢弃非法值）。
- **D2 把「版本可识别」纳入启动包有效性**：`版本说明.md` 存在但读不到 `## Vx.y` 标题时，D2 fail，D3 同时 warn；任务书 D2 只写「版本说明.md 可读」，本实现认为无法读出约定版本号的启动包不能判定为有效。
- **空字符串按「缺失/不可用」处理**：`project`/`kit.path`/`kit.version` 为空白串时抛 `ConfigError`；任务书写的是「缺失或类型不对」，本实现认为空串同样不可用。
- **`--check-index` 的切分规则**：按最后一处 `:` 切分，因此目录/文件名本身含冒号时仍能工作；未实现转义语法。空侧、无冒号 → exit 2。
- **D6 索引目录不存在判 fail（exit 1）**：本实现把「语法非法的 `--check-index`」放 exit 2，把「路径在运行期不存在/不是目录」放 D6 fail（exit 1），与 D2「启动包目录不存在」的处理一致。C10 的坏 `--check-index` 用例只覆盖语法非法。
- **`--fix` 创建目录失败判 D4 fail（exit 1）**：任务书只规定 `--fix` 创建目录；若 `mkdir` 抛错（如目标是同名文件、父目录只读），本实现把错误写进 D4 fail 而不是抛出 exit 2，避免把可定位的项目状态问题升级成内部错误；仍不打印堆栈。
- **`--json` 与 exit 2**：未定义错误 JSON，本实现 stderr-only；成功/失败检查的 JSON 形状严格按任务书。
- **测试夹具形式**：未新增 `tests/fixtures/doctor/**` 静态文件，改用临时目录生成器；原因是 `.flow.json` 必须记录绝对 kit 路径，静态夹具无法跨机器复用。测试数量与覆盖面不变。

## 经验系统交付检查

- 检索的相关经验/规则：L-001「静默回落 = 事故」、L-002「先红后绿」、L-003「负向用例必须证明路径真的通到目标行为」；DESIGN §4.5 / §5.5 / §6.1；D5「不静默」；任务书 P0C-01。
- 采用或未采用的条目及理由：
  - **采用 L-001**：`.flow.json` 缺失、坏 JSON、必填字段缺失/类型错都不回落默认值；启动包读不到版本只报 warn/fail，不猜版本；`--fix` 只建目录、不生成内容；`--json` 与人类输出共用同一份结果。
  - **采用 L-002**：先写 29 条新测试（11 条配置 + 18 条 CLI），记录 typecheck exit 1、`node --test` tests 70 / pass 52 / fail 18，再实现到 tests 81 / pass 81 / fail 0（见「先红」「后绿」）。
  - **采用 L-003**：每个反例只破坏一个检查项——C2 只缺配置、C4 只缺启动包、C5 只差版本、C6 只缺 tasks、C8 只写旧索引；C7 用文件列表快照证明 `--fix` 没有写文件；C10 用真实子进程断退出码与堆栈行数。
  - **采用 D5**：所有 exit 2 都带「原因 + 路径 + 修法」，C3/C10 的 stderr 堆栈行数为 0；所有 fail/warn 都带可读原因，不静默通过。
- 新增问题 ID：无新增正式 ID。候选观察（供主会话决定是否登记）：
  1. `--check-index` 的 `<目录>:<文件>` 语法与 POSIX 路径中的冒号存在歧义；本实现按最后一处冒号切分。若未来需要支持 Windows，应由参数层统一解析。
  2. 缺少 `.flow.json` 时是否应把 D2/D3 标为「无法检查」而非 fail/warn，涉及 summary 计数的产品口径；本实现选择显式计数。
  3. `doctor` 与 `check-return` 都用「exit 2 不输出 JSON」的错误模型；若后续要统一机器可读错误，应设计 `{ok:false,error:{...}}` 并同时改两个命令。
- 新增经验/知识/规则候选 ID：无新增正式条目；上述 3 条候选观察可供主会话归档。
- 失败尝试记录：
  1. 先红阶段 `tests/config.test.ts` 因模块不存在整体加载失败，`node --test` 只把它计 1 条失败（tests 70，而不是 52 + 29）；这是测试运行器的计数方式，不是多算。实现后逐条展开为 11 + 18 条，另补 1 条默认 `--dir` 用例，最终 81 条。
  2. 实现前预判 `kit.path` 的错误文案会被测试要求带完整字段名，`ConfigError` 的必填字段校验增加了 `label` 参数（`kit.path` / `kit.version`），避免只报 `path`/`version` 造成定位歧义。
  3. 手工 C7 首次准备时保留了 review 目录，能证明 `--fix` 创建三目录但不覆盖 review；另补一轮删除 review 的验证，单独证明「`--fix` 不建 review」与幂等。
- 自动化固化结果：`tests/config.test.ts` 11 条 + `tests/doctor.test.ts` 18 条，随 `node --test tests/*.test.ts` 执行；`npm run check` exit 0。
- 文档影响：按任务书未改 `README.md` / `docs/DESIGN.md` / `docs/kit/**`；README/DESIGN 的命令表由主会话验收后同步。
- 若无新增，填写：无新增经验/知识/规则。
