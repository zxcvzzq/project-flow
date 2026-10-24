---
title: 交付记录 · P0C-02 brief
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent E
last_verified: 2026-10-24
verified_against: f807d5d
---

# 交付记录：P0C-02 brief（任务书生成 + 经验注入）

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent E
- 审查 Agent：主会话（非实现者）
- 变更文件：8 个路径，见下方「## 变更文件」节
- 关联需求 / 决策 / 契约：DESIGN §5.4（`brief`）、§8（生成规则）、§6.2（任务包 v0.1）；D7（经验注入）、D8（两栏经验）；任务书 `docs/engineering/tasks/P0C-02-brief.md`
- 风险等级：L2（生成文档 + 输入解析）
- 验证环境：macOS（Darwin 25.6.0 arm64）；Node v24.14.1；npm 11.11.0；工作区 HEAD `f807d5d`；验证时点 2026-10-24 22:23—22:45 CST
- 工作区说明：开工时 `git status --short` 已有 P0C-01（doctor/config/tests）与其他 Agent 的任务书未跟踪文件；本任务未修改它们。`src/cli.ts` 开工前已包含 P0C-01 的 doctor 接线（尚未提交），本任务只在其中追加 brief 接线。详见「E11 越界改动核对」。

## 变更文件

- `src/core/brief.ts`（新建：任务包 v0.1 解析 + 确定性 Markdown 渲染，纯函数）
- `src/commands/brief.ts`（新建：任务包/角色卡读取、缺省角色卡查找、`--out` 写入、警告与输入错误模型）
- `src/cli.ts`（修改：只加 brief 的 import、`BRIEF_USAGE`、帮助文本、`runBrief`、switch 分支与 parseArgs 错误 usage；既有命令行为未改）
- `tests/brief-core.test.ts`（新建：12 条解析/渲染契约用例）
- `tests/brief.test.ts`（新建：17 条 CLI 子进程用例，按 B1—B13 组织）
- `tests/fixtures/brief/valid.json`（新建：完整合法任务包）
- `tests/fixtures/brief/{no-experience,four-candidates,bad,missing-criteria,missing-id}.json`、`role-card.md`（新建：逐个反例/正例夹具）
- `docs/engineering/tasks/交付-P0C-02-brief.md`（新建：本文件）

## 实现摘要

做了什么（对应任务书工作项 1—4）：

1. **`src/core/brief.ts`（纯核心，不读文件/不打印/不退出）**：
   - 解析任务包 v0.1：必填 `id`、`role`、`objective`、`criteria`；`criteria` 必须非空数组且每条有非空 `id`；`role` 限定为 `auditor | builder | reviewer | ops`（DESIGN §6.2）。缺字段/类型错一律抛 `BriefPackageError`，消息点名字段（如 `criteria[0].id`、`repo.head`、`experience.candidates`）。
   - 可选字段按类型校验后保存：`title`、`non_goals`、`repo{path,head}`、`access{read_only,allowed_paths,forbidden_paths}`、`required_reading[]`、`risk`、`red_lines`、`output_schema{columns,sections,max_words}`、`review{reviewer,level}`、`experience{candidates,rejected,added}`、`plan_version`；未知字段忽略，不猜测意图。
   - 渲染固定顺序：front matter（`title: 任务单 · <id>`、`doc_type: task`、`status: READY`、`owner: 待分配`、`reviewer` 取 `review.reviewer` 否则“待指定”、`verified_against` 只取 `repo.head` 否则“待填”、`risk` 否则“待填”）→ `# 任务单 · <id> [title]` → 基本信息（角色/审查人/等级/仓库/HEAD/只读/允许与禁止路径/风险/必读片段）→ 目标与非目标 → 工作项（`criteria` 逐条展开）→ 验收判据表（`ID | 可观察结果 | 证据`，竖线转义）→ 施工自检 5 行 → 经验 →（可选角色卡）→ 红线自检 → 输出 schema → 验证计划 → 交付方式。无角色卡时正好 10 个 `##` 固定节。
   - 经验：`candidates` 只渲染前 3 条（`MAX_EXPERIENCE_CANDIDATES = 3`），每条三行 `规则 / 为什么 / 证据`；空数组或缺省写单独一行「无命中」；`rejected` / `added` 有内容时各列一节。
   - 不写当前时间、不随机排序、不依赖文件系统遍历顺序；同一输入两次 `renderBrief` 逐字一致（单测直接断言）。
2. **`src/commands/brief.ts`（IO 与编排）**：
   - 读任务包并按 `BriefPackageError` 包装为 `BriefInputError`（exit 2），不打印堆栈。
   - 角色卡：显式 `--role-card` 必须存在且是普通文件，否则 exit 2（带路径与修法）；缺省时从 cwd 的 `.flow.json` 读 `kit.path`，尝试 `<kit>/08-角色卡/<role>.md`，任何读取/缺失/非普通文件问题只产生 `警告：无角色卡（…）；任务书已生成，不带角色卡。`，不失败。
   - `--out`：新文件用 `wx` 独占创建；已存在且无 `--force` → exit 2 且原文件不变；`--force` 才覆盖；父目录不存在/目标是目录/写入失败 → exit 2；成功返回绝对路径。
   - 截断警告：候选数 > 3 时 `警告：经验候选 N 条，截断到 top-3（只注入前 3 条）。`。
   - 警告统一写 stderr；stdout 只写 Markdown（无 `--out`）或一行摘要（有 `--out`：`已写入 <绝对路径>（任务书 · <id>，N 行）。`）。
3. **`src/cli.ts`**：新增 `BRIEF_USAGE`、帮助条目与说明、`runBrief` 接线、`brief` switch 分支与 parseArgs 错误 usage 选择。`--task` 缺失/空值、`--role-card`/`--out` 空值、`--force` 无 `--out`、未知标志、位置参数 → exit 2，打印用法与修法。
4. **退出码**：0 成功；2 用法/读取/解析/输出文件问题。所有 exit 2 只打印「原因 + 路径（有则）+ 修法」，不打印堆栈；成功路径的警告不影响退出码。

没做什么：

- 未改其他 `src/commands/**`、其他 `src/core/**`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录；未新增依赖；未 `git add/commit/push`。
- 未实现自动经验检索（v0.1 只吃任务包候选）、未拆任务、未决定派给谁、未写启动包。
- 未创建 `docs/engineering/role-cards/**` 过渡草稿（`brief` 不默认读它，保持单一来源）。

### 先红（实现前，L-002）

先写 `tests/brief-core.test.ts` 与 `tests/brief.test.ts` 及 7 个夹具，此时 `src/core/brief.ts`、`src/commands/brief.ts` 尚不存在，CLI 也没有 `brief` 分支。

```console
$ npm run typecheck
> tsc --noEmit

tests/brief-core.test.ts(6,64): error TS2307: Cannot find module '../src/core/brief.ts' or its corresponding type declarations.
tests/brief-core.test.ts(7,39): error TS2307: Cannot find module '../src/core/brief.ts' or its corresponding type declarations.
tests/brief-core.test.ts(30,20): error TS18046: 'error' is of type 'unknown'.
$ echo $?
1
```

```console
$ node --test tests/*.test.ts
ℹ tests 99
ℹ pass 81
ℹ fail 18
$ echo $?
1
```

说明：既有 81 条全绿；`tests/brief-core.test.ts` 因模块不存在整体计 1 条失败，`tests/brief.test.ts` 17 条 CLI 用例全部因未知命令 `brief`（exit 2）失败。实现后 core 文件展开为 12 条，最终新增 29 条、总数 110。

### 后绿（实现后）

```console
$ npm run typecheck
> tsc --noEmit
$ echo $?
0
```

```console
$ node --test tests/*.test.ts
ℹ tests 110
ℹ suites 0
ℹ pass 110
ℹ fail 0
$ echo $?
0
```

```console
$ npm run check
> npm run typecheck && npm test
ℹ tests 110
ℹ pass 110
ℹ fail 0
$ echo $?
0
```

## 验证证据

| 判据 | 命令/方式 | 退出码/结果 | 证据位置 |
|---|---|---|---|
| E1 合法任务包生成完整任务书 | `node src/cli.ts brief --task=tests/fixtures/brief/valid.json` | **0**；10 个固定节、108 行/2357 字节；stderr 只有“无角色卡”警告 | 下方「E1」；测试 B1 |
| E2 同输入同输出 | 同一命令连跑两次 + `diff` | **0/0**；stdout、stderr 均逐字一致 | 下方「E2」；测试 B2/B13 |
| E3 经验 top-3 | `four-candidates.json`（4 条候选） | **0**；只出规则一/二/三共 3 个候选节，无规则四；stderr 含“截断到 top-3” | 下方「E3」；测试 B3 |
| E4 无经验 | `no-experience.json`（空数组） | **0**；`## 经验` 下单独一行「无命中」 | 下方「E4」；测试 B4 + core |
| E5 角色卡引用 | `--role-card=tests/fixtures/brief/role-card.md` | **0**；stderr 空；`## 角色卡（<path>）` + 正文逐字包含 | 下方「E5」；测试 B5 |
| E6 角色卡缺失 | `--role-card=<不存在路径>` | **2**；stdout 0 字节、堆栈 0 行；输出原因/路径/`--role-card` 修法 | 下方「E6」；测试 B6 |
| E7 `--out` 写文件 | 新文件 + `cmp` 对比无 `--out` 的 stdout | **0**；`FILE_EQ_STDOUT=YES`；stdout 打印“已写入 <路径>”摘要 | 下方「E7」；测试 B8 |
| E8 `--out` 已存在无 `--force` | 预放 `SENTINEL` + sha256 前后对比 | **2**；文件 sha256 不变、stdout 0 字节；`--force` 时 **0** 且内容 = stdout | 下方「E8」；测试 B9 |
| E9 非法任务包 | 坏 JSON / 缺 criteria / 缺 id 三份夹具 | **均 2**；stdout 空、堆栈 0 行；消息点名字段/JSON | 下方「E9」；测试 B10/B10b |
| E10 全量闸门 | `npm run check` | **0**；tests 110 / pass 110 / fail 0 | 上方「后绿」 |
| E11 边界 | `git status --short` + 禁止路径 `git diff --name-only` | 本任务改动只在允许路径；禁止路径 diff 为空 | 下方「E11 越界改动核对」 |

### 手工验收

以下命令的临时基点 `BASE=/tmp/p0c02-manual.lNowN4`（保留至审查结束），仓库根 `ROOT=/Applications/My_everything/dsh/project-flow`；任务包与角色卡使用 `tests/fixtures/brief/` 夹具；真实启动包 `…/多Agent动态并行工程启动包` 当前没有 `08-角色卡/`，因此缺省角色卡路径走 warning。

#### E1 合法任务包 / stdout

```console
$ node src/cli.ts brief --task=tests/fixtures/brief/valid.json > "$BASE/e1.out" 2> "$BASE/e1.err"
$ echo $?
0
$ grep -c '^## ' "$BASE/e1.out"; wc -l < "$BASE/e1.out"
10
108
$ cat "$BASE/e1.err"
警告：无角色卡（未找到 …/多Agent动态并行工程启动包/08-角色卡/builder.md）；任务书已生成，不带角色卡。
```

生成物开头与固定节：

```markdown
---
title: 任务单 · P0C-02
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: f807d5d
risk: L2
---

# 任务单 · P0C-02 brief 任务书生成
```

```console
$ grep '^## ' "$BASE/e1.out"
## 基本信息
## 目标与非目标
## 工作项
## 验收判据
## 施工自检
## 经验
## 红线自检
## 输出 schema
## 验证计划
## 交付方式
```

#### E2 同输入同输出

```console
$ node src/cli.ts brief --task=…/valid.json > "$BASE/e2a.out" 2> "$BASE/e2a.err"; echo $?
0
$ node src/cli.ts brief --task=…/valid.json > "$BASE/e2b.out" 2> "$BASE/e2b.err"; echo $?
0
$ diff -u "$BASE/e2a.out" "$BASE/e2b.out" && echo DIFF_OUT=IDENTICAL
DIFF_OUT=IDENTICAL
$ diff -u "$BASE/e2a.err" "$BASE/e2b.err" && echo DIFF_ERR=IDENTICAL
DIFF_ERR=IDENTICAL
```

输出中无 `20xx-xx-xx` 日期字面量（`grep` 无命中，打印 `NO_DATE_LITERAL`）。

#### E3 经验 top-3（4 条候选）

```console
$ node src/cli.ts brief --task=tests/fixtures/brief/four-candidates.json > "$BASE/e3.out" 2> "$BASE/e3.err"; echo $?
0
$ grep -c '^### L-00' "$BASE/e3.out"
3
$ grep -o '规则[一二三四]' "$BASE/e3.out" | sort -u
规则一
规则三
规则二
$ cat "$BASE/e3.err"
警告：无角色卡（未找到 …/08-角色卡/reviewer.md）；任务书已生成，不带角色卡。
警告：经验候选 4 条，截断到 top-3（只注入前 3 条）。
```

`规则四` / `L-004` 未出现。

#### E4 无经验

```console
$ node src/cli.ts brief --task=tests/fixtures/brief/no-experience.json > "$BASE/e4.out" 2> "$BASE/e4.err"; echo $?
0
$ grep -n '^无命中$' "$BASE/e4.out"
63:无命中
```

#### E5 角色卡引用

```console
$ node src/cli.ts brief --task=…/valid.json --role-card=tests/fixtures/brief/role-card.md > "$BASE/e5.out" 2> "$BASE/e5.err"; echo $?
0
$ wc -c < "$BASE/e5.err"
0
$ grep -n '^## 角色卡' "$BASE/e5.out"
84:## 角色卡（/Applications/My_everything/dsh/project-flow/tests/fixtures/brief/role-card.md）
$ node -e "const fs=require('fs');const out=fs.readFileSync(process.argv[1],'utf8');const card=fs.readFileSync(process.argv[2],'utf8').trimEnd();console.log(out.includes(card)?'CARD_VERBATIM=YES':'CARD_VERBATIM=NO')" "$BASE/e5.out" tests/fixtures/brief/role-card.md
CARD_VERBATIM=YES
```

另用临时假启动包（`kit/08-角色卡/builder.md`，`.flow.json` 记录 `kit.path`）在临时项目目录跑缺省路径：**exit 0**，stderr 0 字节，输出第 84 行为 `## 角色卡（…/kit/08-角色卡/builder.md）`，证明缺省查找的正例。

#### E6 角色卡缺失

```console
$ node src/cli.ts brief --task=…/valid.json --role-card="$BASE/no-such-card.md" > "$BASE/e6.out" 2> "$BASE/e6.err"; echo $?
2
$ wc -c < "$BASE/e6.out"; grep -cE '^[[:space:]]+at ' "$BASE/e6.err"
0
0
$ cat "$BASE/e6.err"
brief：角色卡不存在。
路径：/tmp/p0c02-manual.lNowN4/no-such-card.md
修法：用 --role-card 指向存在的角色卡文件，或省略 --role-card 让 brief 按角色自动查找。
```

#### E7 `--out` 写新文件

```console
$ node src/cli.ts brief --task=…/valid.json --out="$BASE/e7.md" > "$BASE/e7.stdout" 2> "$BASE/e7.stderr"; echo $?
0
$ cmp -s "$BASE/e7.md" "$BASE/e1.out" && echo FILE_EQ_STDOUT=YES
FILE_EQ_STDOUT=YES
$ cat "$BASE/e7.stdout"
已写入 /tmp/p0c02-manual.lNowN4/e7.md（任务书 · P0C-02，108 行）。
```

#### E8 `--out` 已存在

```console
$ printf 'SENTINEL\n' > "$BASE/e8.md"
$ node src/cli.ts brief --task=…/valid.json --out="$BASE/e8.md" > "$BASE/e8.out" 2> "$BASE/e8.err"; echo $?
2
$ [ "$BEFORE" = "$AFTER" ] && echo UNCHANGED=YES; wc -c < "$BASE/e8.out"; grep -cE '^[[:space:]]+at ' "$BASE/e8.err"
UNCHANGED=YES
0
0
$ cat "$BASE/e8.err"
brief：输出文件已存在。
路径：/tmp/p0c02-manual.lNowN4/e8.md
修法：加 --force 覆盖，或换一个 --out 路径。
$ node src/cli.ts brief --task=…/valid.json --out="$BASE/e8.md" --force; echo $?
已写入 /tmp/p0c02-manual.lNowN4/e8.md（任务书 · P0C-02，108 行）。
0
$ cmp -s "$BASE/e8.md" "$BASE/e1.out" && echo FORCE_CONTENT_OK=YES
FORCE_CONTENT_OK=YES
```

#### E9 非法任务包

```console
$ for f in bad.json missing-criteria.json missing-id.json; do
    node src/cli.ts brief --task="$ROOT/tests/fixtures/brief/$f" > out 2> err; echo "$f EXIT=$? stdout_bytes=$(wc -c < out) stack=$(grep -cE '^[[:space:]]+at ' err)"
  done
bad.json EXIT=2 stdout_bytes=0 stack=0
missing-criteria.json EXIT=2 stdout_bytes=0 stack=0
missing-id.json EXIT=2 stdout_bytes=0 stack=0
$ head -1 err
brief：任务包格式错误：任务包字段 id 必须是字符串。
```

补充手工用例（同批，均 exit 2、stdout 0、堆栈 0）：缺 `role` → `任务包字段 role 必须是字符串。`；缺 `objective` → `任务包字段 objective 必须是字符串。`；`criteria: []` → `任务包字段 criteria 不得为空。`；`criteria[0]` 无 `id` → `任务包字段 criteria[0].id 必须是字符串。`；`role: manager` → `任务包字段 role 必须是 auditor、builder、reviewer、ops 之一。`；`--out` 指向目录 → `输出路径是目录，不是文件。`（加 `--force` 也一样 exit 2）。

### E11 越界改动核对

```console
$ git -c core.quotepath=false status --short
 M src/cli.ts
?? docs/engineering/tasks/P0C-01-doctor.md
?? docs/engineering/tasks/P0C-02-brief.md
?? docs/engineering/tasks/P0C-03-score.md
?? docs/engineering/tasks/P0C-04-lesson.md
?? docs/engineering/tasks/交付-P0C-01-doctor.md
?? src/commands/brief.ts
?? src/commands/doctor.ts
?? src/core/brief.ts
?? src/core/config.ts
?? tests/brief-core.test.ts
?? tests/brief.test.ts
?? tests/config.test.ts
?? tests/doctor.test.ts
?? tests/fixtures/brief/
```

归属说明：

- 本任务新增 = `src/core/brief.ts`、`src/commands/brief.ts`、`tests/brief-core.test.ts`、`tests/brief.test.ts`、`tests/fixtures/brief/`、本交付记录；本任务修改 = `src/cli.ts` 的 brief 接线。
- `P0C-01-doctor.md`、`P0C-02-brief.md`、`P0C-03-score.md`、`P0C-04-lesson.md`、`交付-P0C-01-doctor.md`、`src/commands/doctor.ts`、`src/core/config.ts`、`tests/config.test.ts`、`tests/doctor.test.ts` 开工前已存在（P0C-01 未提交改动与其他 Agent 的任务书）；本任务未修改。
- `src/cli.ts` 的 `git diff` 同时含 P0C-01 的 doctor 接线（开工前工作区已有，未提交）与本任务的 brief 接线；本任务追加的部分是：`import { BriefInputError, generateBrief }`、`BRIEF_USAGE`、USAGE 中的 brief 行与 3 行说明、`reportBriefInputError` / `countTextLines` / `runBrief`、`case 'brief'`、parseArgs 错误中的 `BRIEF_USAGE` 分支。既有 scaffold/index/check-return/doctor 行为未改。

```console
$ git diff --name-only -- src/commands/scaffold.ts src/commands/index.ts src/commands/check-return.ts \
    src/commands/doctor.ts src/core/config.ts src/core/rules.ts src/core/receipt.ts \
    src/core/frontmatter.ts src/core/sections.ts src/core/glob.ts src/core/task.ts \
    src/core/findings.ts src/kit.ts package.json package-lock.json tsconfig.json \
    docs/kit docs/DESIGN.md README.md \
    docs/engineering/tasks/P0A-01-工具链与类型检查.md \
    docs/engineering/tasks/P0A-02-CLI解析与静默bug.md \
    docs/engineering/tasks/P0B-01-check-return-v0.1.md \
    docs/engineering/tasks/交付-P0A-01-工具链.md \
    docs/engineering/tasks/交付-P0A-02-CLI.md \
    docs/engineering/tasks/交付-P0B-01-check-return.md \
    docs/engineering/tasks/交付-P0C-01-doctor.md
$ echo $?
0
```

禁止路径 diff 为空。未执行 `git add` / `git commit` / `git push`。

## 未验证项与风险

1. **其他环境未验证**：仅 macOS arm64 + Node v24.14.1；Windows/Linux、其他 Node 24.x 未测。Windows 盘符/反斜杠路径未覆盖（`--role-card`、`--out` 用 `node:path` 解析，理论可用）。
2. **安装态未验证**：未执行 `npm link` / `npm pack`；`bin` 与 shebang 沿用 P0A-01 状态。
3. **真实启动包 V4.5 角色卡未验证**：本机真实启动包没有 `08-角色卡/`，缺省查找只验证了「缺失 → 警告，exit 0」与临时假启动包的正例；真实角色卡文件名是否为 `<role>.md`（builder.md 等）需 V4.5 交付后复核。
4. **权限异常未做端到端**：任务包/角色卡不可读、`--out` 目录只读等路径有 try/catch 并映射为 exit 2，但未用 `chmod 000` 夹具验证（以 root 运行时权限位也不生效）。
5. **并发写竞争只做了单进程防护**：无 `--force` 时用 `wx` 独占创建（检查后仍有 EEXIST 兜底），但没有双进程并发测试；`--force` 覆盖不是原子替换，写入过程崩溃可能留下半截文件（未用临时文件 + rename）。
6. **front matter 标量转义是保守子集**：只对 `:`、`#`、`[]{}&*!|>'"%@\`` 与首尾空白加双引号；若 `id`/`reviewer` 含更复杂 YAML 结构，未验证解析器往返。
7. **大输入/编码**：超大任务包、非 UTF-8 文件未测；按 UTF-8 读入。
8. **角色枚举的兼容性**：当前 `role` 只接受 `auditor|builder|reviewer|ops`（见偏离 1）。若启动包 V4.5 角色卡改用中文文件名，需同步调整默认查找规则。
9. **任务包 schema 的宽度**：只实现任务书 §2/§6.2 列出的字段；顶层 `reviewer`（旧草案）不读取，只认 `review.reviewer`；`experience.candidates` 的未知键（如 `adopted`）忽略。
10. **stdout 摘要是本实现定义的**：`已写入 <路径>（任务书 · <id>，N 行）。` 任务书只要求“摘要或说明写到哪里”，具体文案未由契约冻结；`tests/brief.test.ts` 固定了该形状。
11. **`--out` 的父目录不自动创建**：任务书未要求；父目录不存在按输入错误 exit 2（提示先创建）。若后续要求自动 `mkdir -p`，属于行为变更。
12. **未验证 `flow help` 的渲染宽度/排序**：只测了 brief 行存在。

## 与任务书的偏离

- **role 枚举校验（额外严格）**：任务书只要求 `role` 必填且类型对；本实现按 §2 注释与 DESIGN §6.2 把 `role` 限定为 `auditor|builder|reviewer|ops`，其余值 exit 2。理由：缺省角色卡路径用 `role` 拼文件名，枚举同时收紧契约与路径安全。若审查认为应放开，需同时设计安全文件名规则。
- **`--force` 无 `--out` 判 usage 错误（exit 2）**：任务书只规定“已存在需 `--force`”，未规定组合。本实现拒绝无意义的 `--force`（不静默忽略），与既有「非法组合退出 2」风格一致。
- **可选字段也做类型校验（额外严格）**：任务书只列 4 个必填字段的缺/类型错；本实现对 `non_goals`、`repo`、`access`、`required_reading`、`output_schema`、`review`、`experience`、`plan_version` 等已知可选字段同样校验类型并 exit 2，避免静默丢字段（D5 不静默）。
- **缺省角色卡查找的相对 `kit.path` 处理**：任务书只说“从 `.flow.json` 读 kit”；本实现相对路径按 cwd 解析（与 `doctor` 的 `--dir` 语义一致），当前 `.flow.json` 是绝对路径。查找失败的原因（缺配置/坏配置/文件缺失/不可读）写进警告，而不是只写“无角色卡”四个字。
- **输出 schema 缺省时给模板默认值**：任务书说“工作项……或留模板”，输出 schema 未规定缺省。本实现缺 `columns`/`sections` 时用 `判据 | 结论 | 证据` 与 `改动文件、验证证据、未验证、经验系统交付检查`，缺 `max_words` 写“待填”；保证节永远非空。
- **红线为空时写 `- [ ] 待填`**：任务书未规定空值；本实现保留一个待填检查项，避免整节只有说明文字。
- **经验候选宽松渲染**：候选对象只要求是对象，`rule`/`why`/`evidence` 缺失时对应行写“待填”（不丢候选、不失败）；这样也能接受 DESIGN §6.2 中只有 `id/hit` 的候选形状。
- **未实现 DESIGN §5.4 的「启动包版本不符 → exit 2」**：P0C-02 任务书的必填/拒绝路径/验收判据都没有这一条，且要求 kit 读取失败只警告；本实现按任务书 v0.1 只把 kit 用于角色卡查找，不做版本一致性校验。若审查要保留 DESIGN 判据，需要先明确「读 `.flow.json` 的 `kit.version` 还是 `版本说明.md` 的 `## Vx.y`、谁与谁比、缺配置时是 warning 还是 exit 2」，否则会和「读不到只警告」冲突。
- **测试数量基线不同**：任务书 E10 写“52 + 新增全绿”，但本任务开工时工作区已有 P0C-01 的 29 条测试，基线为 81；本任务新增 29 条（core 12 + CLI 17），最终 110 条。行为判据（`npm run check` exit 0）不变，数字按实际记录。
- **未创建 `docs/engineering/role-cards/**` 过渡草稿**：任务书列为“可选”；为保持单一来源（`brief` 不默认读它），本任务不新增。
- **角色卡末尾处理**：为确定性拼节，渲染时只去掉角色卡正文末尾换行，正文其余字符（含行尾空格）原样保留；未在正文中做任何替换/转义。
- **`--out` 成功时 stdout 打摘要**：任务书写“仍打印摘要（或明确说明写到哪里）”；本实现打印绝对路径 + 任务 ID + 行数，不把 Markdown 同时写 stdout（避免管道/文件双份混淆）。

## 经验系统交付检查

- 检索的相关经验/规则：L-001「静默回落 = 事故」、L-002「先红后绿」、L-003「负向用例必须证明路径真的通到目标行为」；DESIGN §5.4/§8/§6.2；D7（经验 top-3）、D8（两栏）。
- 采用或未采用的条目及理由：
  - **采用 L-001**：缺字段/类型错明确 exit 2 并点名字段；缺省角色卡、kit 配置不可读只警告但绝不静默省略（写清原因与路径）；空经验必须写“无命中”；`verified_against` 缺失写“待填”而不是猜当前 HEAD；不写当前时间。
  - **采用 L-002**：先写 29 条新用例（12 core + 17 CLI）与 7 个夹具，记录 typecheck exit 1、`node --test` tests 99 / pass 81 / fail 18，再实现到 110/110（见「先红」「后绿」）。
  - **采用 L-003**：每个反例只破坏一个点——E6 用显式不存在路径（exit 2），另测缺省 kit 无卡（exit 0 + warning）证明两条路径真的分开；E8 用 `SENTINEL` + sha256 证明原文件不变；E9 三种坏输入分别命中 JSON/criteria/id；`--out` 指向目录单独验证。
  - **采用 D5**：所有 exit 2 都带原因 + 路径（有则）+ 修法；手工用例中断言堆栈行数为 0；警告只走 stderr，stdout 保持可管道。
  - **采用 D7**：经验只注入 top-3，超限在 stderr 说明“截断到 top-3”；空写“无命中”；不自动检索经验库（v0.1 边界）。
- 新增问题 ID：无新增正式 ID。候选观察（供主会话决定是否登记）：
  1. 角色卡命名契约未定：`role` 英文枚举 vs 启动包角色卡若无 `builder.md`，缺省查找会一直 warning；需要 V4.5 冻结文件名。
  2. `--out` 覆盖不是原子替换：后续可改为「临时文件 + rename」并保留 `--force` 语义。
  3. 生成物一旦被人工编辑，`--out` 覆盖会丢失改动；是否要 `--force` 之外的内容哈希护栏，值得在 P1 讨论。
- 新增经验/知识/规则候选 ID：无新增正式条目；上述 3 条候选观察可供主会话归档。
- 失败尝试记录：
  1. 首版 `readTextFile` 对“不是普通文件”用 `replace(/^用 /, '')` 裁提示，文案别扭；改为直接复用同一修法，测试 B10b/B11b 通过。
  2. 测试 B11 最初把「`--out` 父目录不存在」与用法错误放在同一循环里要求打印用法；该错误实际属于运行期输入问题（stderr 只有原因/路径/修法），已拆成独立断言，避免把“不打印用法”误判为失败。
  3. 角色卡渲染最初用 `trimEnd()` 去所有末尾空白；为了“整段原样”只保留去末尾换行（`/\n+$/`），测试仍逐字通过。
  4. 先红阶段 core 测试文件因模块不存在整体计 1 条失败，故 tests 99 而不是 81 + 30；实现后展开为 12 + 17 = 29 条新增，符合预期。
- 自动化固化结果：`tests/brief-core.test.ts` 12 条 + `tests/brief.test.ts` 17 条，随 `node --test tests/*.test.ts` 执行；`npm run check` exit 0。
- 文档影响：按任务书未改 `README.md` / `docs/DESIGN.md` / `docs/kit/**`；README/DESIGN 命令表由主会话验收后同步。帮助文本已由本任务更新（`flow brief` 一行 + 3 行说明）。
- 若无新增，填写：无新增经验/知识/规则。
