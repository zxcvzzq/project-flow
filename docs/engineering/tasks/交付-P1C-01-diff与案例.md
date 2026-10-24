---
title: 交付记录 · P1C-01 git diff 对照与全流程案例
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent Q
last_verified: 2026-10-25
verified_against: 812bc79
---

# 交付记录：P1C-01 git diff 对照与全流程案例

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent Q
- 审查 Agent：主会话（非实现者）
- 关联需求 / 设计：DESIGN v0.10 §15.1 RV-10、RV-17；任务书 `docs/engineering/tasks/P1C-01-diff与案例.md`
- 风险等级：L2（`check-return` 新增退出条件与全流程示例）
- 验证环境：macOS 26.6.2（Darwin arm64）；Node v24.14.1；git 2.34.0；HEAD `812bc79`；验证时点 2026-10-25 04:52—05:05 CST
- 工作区说明：开工时 `git status --porcelain` 只有任务书 `docs/engineering/tasks/P1C-01-diff与案例.md` 未跟踪；本任务未执行 `git add / commit / push`。

## 变更文件

源码（均在允许路径内；本节只给路径加反引号，符号名不加，避免被当成声明路径）：

- `src/core/rules.ts`（修改：IMPLEMENTED_RULE_IDS 加 CR-12、CheckContext 加可选的 actualChangedPaths、新增 checkActualDiff 并接入 checkAll；注释 9→10）
- `src/commands/check-return.ts`（修改：--base 读取 git 实际改动、路径归一/排除、无 --base 时 stderr 范围受限警告、接入 CR-12；新增 git 子进程封装）
- `src/cli.ts`（只改 --base 参数解析与空值校验、CHECK_RETURN_USAGE、总帮助规则数与 CR-12 说明）

测试（全部在 tests/** 下，只用临时目录/临时 git 仓库）：

- `tests/check-return-diff.test.ts`（新增：Q1 一致、Q2 漏报、Q3 声明多余、Q4 无 --base、Q5 --base 非法/非 git、回执自身排除，6 条）
- `tests/e2e-flow.test.ts`（新增：最小临时 kit + 临时项目，scaffold→brief→check-return→gate→evidence→handoff 七步，1 条）
- `tests/check-return.test.ts`（修改：帮助断言 9→10、补 CR-12；负向夹具循环的规则清单加 CR-12）
- `tests/check-return-core.test.ts`（修改：用例标题 9→10，说明未注入 actualChangedPaths 时 CR-12 不跑）
- `tests/task-package.test.ts`（修改：F1—F3 容纳 stderr 新增的“未提供 --base，范围受限”警告；迁移/冲突警告条数仍逐条断言）

交付记录：

- `docs/engineering/tasks/交付-P1C-01-diff与案例.md`（本文件）

## 范围说明

未修改：其他 `src/**`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录。未引入任何依赖。

## 实现摘要

### A. CR-12 实际 diff 对照

`src/commands/check-return.ts`（IO）：

- 新增 `--base=<ref>`。提供时在 `--repo`（默认 cwd）内依次执行：
  - `git rev-parse --show-toplevel`（仓库根；失败 → exit 2）；
  - `git rev-parse --verify --quiet <base>^{commit}`（引用非法 → exit 2）；
  - `git diff --name-only -z <base>...HEAD`；
  - `git status --porcelain -uall -z`（含未跟踪）。
- 所有 git 路径先归一为 posix；以 `--repo` 的 realpath 为边界换算成仓库相对路径，`--repo` 外路径不参与。排除 `.git` 与回执文件自身（按 realpath 判断回执是否在仓库内）。
- 去重、排序后注入核心规则；回执自身被排除，故回执放在仓库内（含中文文件名）也不会被算成“未声明改动”。
- 任一 git 读取失败（非 git、引用非法、diff/status 失败）→ `CheckReturnInputError` → CLI exit 2，不打印堆栈。
- 未提供 `--base`：不跑任何 git，原 CR-04/05/08/09/11 行为不变；`warnings` 增加
  `警告：未提供 --base，越界检查仅基于回执声明；实际改动可能漏报（范围受限）。`
  由 CLI 原样写 stderr；非 git 仓库同理退出 0。
- `--base=` 空值由 CLI 当用法错误 → exit 2。

`src/core/rules.ts`（纯规则）：

- `IMPLEMENTED_RULE_IDS` 增加 `CR-12`（9→10）。
- 新增 `checkActualDiff(context)`：
  - `actualChangedPaths === undefined`（无 `--base`）→ 不产生 finding；
  - 实际路径未被 `## 变更文件` 声明 → error，逐条点名路径；
  - 声明路径实际没改 → warning，不阻断；
  - 声明路径沿用 CR-04 的 glob 语义（`matchesAny`），`src/**` 这类声明不会误报“未改动”。
- `checkAll` 末尾接入 CR-12；finding 顺序稳定，`--json` 的 `findings` 含 CR-12，`summary.warnings` 计入声明多余。

`src/cli.ts`：

- `check-return` 增加 `--base`；帮助与用法写清 10 条规则、CR-12、无 `--base` 范围受限、非法 `--base` 退出 2。

### B. 全流程真实案例（RV-17）

`tests/e2e-flow.test.ts` 在系统临时目录构造：

- 最小 kit：`版本说明.md`（`## V4.4`）、`07-基准/基准-软件工程质量标准-v1.0.md`、`07-基准/基准-软件工程审计清单-v1.0.md`、`08-角色卡/builder.md`；
- 临时项目：git 初始化；`.gitignore` 忽略生成物 `docs/engineering/evidence/`；
- 串起七步：`scaffold --kit` → 扁平 `task.json` + 回执 → `brief --out`（自动取到角色卡）→ `check-return --base=HEAD` → `gate`（`node -e "process.exit(0)"`）→ `evidence add`（索引 1 条）→ `handoff`（读 gate 报告，`applicability=current`）。
- 断言：七步全 exit 0；gate 报告 `ok=true`、`head` 与基线一致、`standardVersion=v1.1`、`kitVersion=v4.4`、步骤 passed；handoff 人类输出“结果 passed / 步骤数 1 / 适用性：当前”；测试结束 `rmSync` 清理临时目录。
- 证据目录被 `.gitignore` 忽略是测试夹具设计：gate 报告与证据是生成物，`gate` 自身也只从工作区哈希里排除报告文件；若证据目录计入工作区，gate 之后的 `evidence add` 必然让报告 stale，无法验证“当前”语义。

## 先红（实现前）

用 HEAD `812bc79` 源码 + 本任务新增/修改的测试，在临时目录复现（不触碰工作区）：

```console
$ tmp=$(mktemp -d)
$ git archive HEAD | tar -x -C "$tmp"
$ cp tests/check-return-diff.test.ts tests/e2e-flow.test.ts "$tmp/tests/"
$ cd "$tmp" && node --test tests/check-return-diff.test.ts tests/e2e-flow.test.ts
✖ Q1 实际改动与声明一致：exit 0，无 CR-12；提交后的 diff 同样通过
  AssertionError: Unknown option '--base'
✖ Q2 实际多改一个未声明文件：exit 1，仅 CR-12，点名路径
  AssertionError: Unknown option '--base'
✖ Q3 声明了但实际没改：exit 0 + 只 warning，不阻断
  AssertionError: Unknown option '--base'
✔ Q5 --base 非法 / 非 git 仓库 / --base 空值：exit 2，无堆栈
✖ Q4 不带 --base：原行为 exit 0，stderr 有范围受限 warning；非 git 同理
  AssertionError: The input did not match the regular expression /范围受限/
✖ 回执文件在仓库内时被排除，不把回执自身算成未声明改动
  AssertionError: Unknown option '--base'
✖ Q6 全流程：scaffold → brief → check-return → gate → evidence → handoff，七步全 0
  AssertionError: Unknown option '--base'
ℹ tests 7  pass 1  fail 6
$ echo $?
1
```

说明：Q5 在旧实现下也 exit 2（未知标志），属“碰巧绿”；实现后它验证的是真正的“引用非法/非 git”分支。E2E 的首个红点曾先暴露夹具错误（`版本说明.md` 标题写成小写 `## v4.4`，`readKitVersion` 只认大写 `## V`）；修正夹具后按上表复现红，红因均为缺少 `--base` 与范围受限警告。

## 后绿（实现后）

```console
$ npm run check
> project-flow@0.0.1 typecheck
> tsc --noEmit
> project-flow@0.0.1 test
> node --test tests/*.test.ts
ℹ tests 296
ℹ suites 0
ℹ pass 296
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
$ echo $?
0
```

296 = 基线 289 + 新增 7（CR-12 集成 6、E2E 1）；既有 289 条全部通过（其中 3 条 task-package 断言按新 stderr 警告做了最小调整）。

```console
$ node src/cli.ts help | grep -n '10 条\|--base\|CR-12'
6:  flow check-return --task=<任务包.json> --receipt=<交付记录.md> [--repo=<目录>] [--base=<ref>] [--json]
25:  check-return  按任务契约校验交付记录（只查形式），共 10 条规则，退出 0/1/2。
27:            --base=<ref> 时用 git diff <ref>...HEAD + git status --porcelain 对照实际改动，
28:            要求实际改动 ⊆ 回执 ## 变更文件 声明（CR-12）；声明多余只 warning。
29:            未提供 --base 时只按声明检查，stderr 提示范围受限；--base 非法或非 git 仓库退出 2。
32:            CR-12 已加入：--base 时核对实际改动，漏报实际改动退出 1（仅 CR-12）。
$ echo $?
0
```

## 验收证据（Q1—Q8）

| ID | 可观察结果 | 命令/方式 | 结果 |
|---|---|---|---|
| Q1 | 实际 diff 一致 | 临时 git 仓库：`src/app.ts` 改动且已在回执声明 → `check-return --base=<基线>` | exit 0；无 CR-12；`errors=0 warnings=0` |
| Q2 | 漏报实际改动 | 再新增未声明 `src/extra.ts` → 同上 | exit 1；`[error] CR-12 实际改动未在 ## 变更文件 声明：\`src/extra.ts\``；仅 CR-12；点名路径 |
| Q3 | 声明多余 | 回执额外声明未改动的 `src/other.ts` | exit 0；`[warning] CR-12 ... src/other.ts`；`errors=0 warnings=1`，不阻断 |
| Q4 | 无 `--base` / 非 git | git 仓库与非 git 目录各跑一次（不带 `--base`） | 均 exit 0；stderr 均有“范围受限”警告；stdout 无 CR-12 |
| Q5 | `--base` 非法/非 git | `--base=does-not-exist`；非 git 目录 + `--base=HEAD`；`--base=` | 三种均 exit 2；无堆栈；stdout 为空 |
| Q6 | 全流程 | 临时 kit + 临时项目：scaffold→brief→check-return→gate→evidence→handoff | 七步全 exit 0；gate 报告可读；handoff `applicability=current`、人类输出“适用性：当前” |
| Q7 | 全量闸门 | `npm run check` | exit 0；typecheck 0 错误；296/296 |
| Q8 | 边界 | `git status --porcelain` | 只出现允许路径（见下） |

### Q1—Q5 手工输出摘录

```console
$ node src/cli.ts check-return --task=… --receipt=… --repo=… --base=<基线>
check-return：通过（未发现形式问题）。
errors=0 warnings=0
Q1 EXIT=0

$ …（新增未声明 src/extra.ts 后）
[error] CR-12 实际改动未在 ## 变更文件 声明：`src/extra.ts`（…receipt-q1.md）（修法：在回执 ## 变更文件 补上该路径，或撤销该改动；确认 --base 与实际改动范围一致）
errors=1 warnings=0
Q2 EXIT=1

$ …（回执多声明 src/other.ts）
[warning] CR-12 ## 变更文件 声明了但实际未改动：`src/other.ts`（…receipt-q3.md:15）（修法：从 ## 变更文件 移除该路径，或确认 --base 指向的基线是否应为预期改动起点）
errors=0 warnings=1
Q3 EXIT=0

$ …（不带 --base，git 仓库）
check-return：通过（未发现形式问题）。
warning(stderr)：警告：未提供 --base，越界检查仅基于回执声明；实际改动可能漏报（范围受限）。
Q4a EXIT=0

$ …（不带 --base，非 git 目录）
warning(stderr)：警告：未提供 --base，越界检查仅基于回执声明；实际改动可能漏报（范围受限）。
Q4b EXIT=0

$ … --base=does-not-exist
check-return：--base 不是有效的 git 引用：does-not-exist
修法：用仓库里确实存在的提交、分支或标签，例如 --base=HEAD~1 或 --base=main。
Q5a EXIT=2

$ … --repo=<非 git> --base=HEAD
check-return：无法在 --repo 读取 git 仓库；--base 只能在 git 仓库内使用。
Q5b EXIT=2
```

### Q6 手工全流程输出摘录

```console
$ node src/cli.ts scaffold <项目> --kit=<临时 kit> --name=演示项目
已铺到：…/demo-project（启动包 v4.4）
STEP1 EXIT=0

$ node src/cli.ts brief --task=docs/engineering/tasks/T-E2E.json --out=docs/engineering/tasks/任务书-E2E.md
已写入 …/任务书-E2E.md（任务书 · T-E2E，99 行）。
STEP3 EXIT=0

$ node src/cli.ts check-return --task=… --receipt=… --base=HEAD
check-return：通过（未发现形式问题）。
errors=0 warnings=0
STEP4 EXIT=0

$ node src/cli.ts gate
[passed] ok 一步通过 (exit=0)
共 1 步：passed 1、failed 0、skipped 0
门禁通过。
STEP5 EXIT=0

$ node src/cli.ts evidence add --from=…/source.txt --topic=e2e --date=2026-10-25 --json
{"name":"e2e-2026-10-25.txt","sha256":"ad47fc3e…","size":16,"source":"…/source.txt","date":"2026-10-25"}
STEP6 EXIT=0

$ node src/cli.ts handoff --json
{"gateStatus":"present","ok":true,"applicability":"current","stepCount":1,"kit":"v4.4"}
STEP7 EXIT=0
$ node src/cli.ts handoff | grep -E '结果|步骤数|适用性'
- 结果：passed
- 步骤数：1
- 适用性：当前

$ gate-latest.json
{"ok":true,"head":"ee59c02…","steps":["passed"],"standard":"v1.1","kit":"v4.4"}
```

### Q8 边界

```console
$ git status --porcelain
 M src/cli.ts
 M src/commands/check-return.ts
 M src/core/rules.ts
 M tests/check-return-core.test.ts
 M tests/check-return.test.ts
 M tests/task-package.test.ts
?? docs/engineering/tasks/P1C-01-diff与案例.md        # 开工前已在的未跟踪任务书
?? docs/engineering/tasks/交付-P1C-01-diff与案例.md  # 本交付记录
?? tests/check-return-diff.test.ts
?? tests/e2e-flow.test.ts
```

全部落在允许路径：`src/core/rules.ts`、`src/commands/check-return.ts`、`src/cli.ts`、`tests/**`、交付记录。

## 未验证

- `--repo` 指向 git 工作树子目录时，仓库内但 `--repo` 外的改动不参与 CR-12（实现按 `--repo` 归一与过滤）；未加专门测试。
- 改名/复制的 CR-12 语义未加专门测试：`git diff --name-only` 默认折叠改名只给新路径，`status -z` 解析时跳过旧路径；两侧都按“新路径”处理，可能漏掉“删除旧路径”是否应声明。
- Windows 路径（盘符/反斜杠）未验证；本机只有 macOS。
- git 可执行文件缺失（ENOENT）走 exit 2 的代码路径，未单独手工模拟。
- `README.md`、`docs/DESIGN.md` 仍写“9 条规则”：属禁止修改路径，本任务未同步；需主会话在允许批次里更新。
- 未对真实大仓库跑 `--base`（只用临时小仓库）。

## 偏离

1. **git 命令用了可移植的 `-z` / `-uall` 变体**：任务书写 `git status --porcelain`、`git diff --name-only`。plain porcelain 会把未跟踪目录折叠成 `src/` 且把中文/空格路径转义成 `\344…`，既不能逐文件对照，也不能按路径排除回执自身（本任务回执文件名含中文）。因此实际命令为 `git status --porcelain -uall -z` 与 `git diff --name-only -z <base>...HEAD`；仍只使用任务书要求的 porcelain / `--name-only`，未用 `--stat` 等不可移植选项。
2. **声明多余用 CR-12 warning finding 呈现**（`summary.warnings` 计入、`--json` 的 findings 可见），而不是仅 stderr 文本；“未提供 --base”的范围受限只走 stderr，保持 stdout/JSON 旧行为不变。
3. **E2E 临时项目用 `.gitignore` 忽略 `docs/engineering/evidence/`**：gate 报告与证据是生成物；否则 gate 后的 `evidence add` 必然改变工作区哈希，handoff 无法为 `current`。这是测试夹具设计，不改变产品逻辑。
4. **修改 3 条既有测试断言**：`tests/task-package.test.ts` F1—F3 原先断言 stderr 全空或恰好 5 条警告；新增“未提供 --base，范围受限”警告后改为分别断言迁移/冲突警告条数 + 范围受限警告，保持测试意图。
5. **任务书 A 的测试清单列了 6 个行为点**（“四个场景”之外的补充项也实现）：落地为 6 条集成用例，全部覆盖；未减少。
6. 交付记录中的先红证据是在临时目录用 `git archive HEAD` 复现 HEAD 源码 + 新测试，未对工作区做 checkout/回滚；这样既保留真实红，也不触碰施工改动。

## 经验系统交付检查

- 检索：本任务实现的是 `check-return` 的新规则 CR-12 与全流程夹具，没有新增可复用经验条目或知识条目。
- 采用：任务书、DESIGN §15.1 RV-10/RV-17 与既有 gate/handoff 测试夹具的隔离写法；未晋级启动包规则。
- 结论：无新增经验/知识/规则。

## 本次发现

- plain `git status --porcelain` 会把未跟踪目录折叠成目录路径（如 `src/`）并转义非 ASCII 路径；按文件级对照必须用 `-uall -z` 才能既展开未跟踪文件、又拿到原始中文/空格路径。后续任何“实际改动 vs 声明”类规则都应注意这一差异。
- `gate` 只从工作区哈希中排除报告文件自身；gate 之后再写证据/生成物会改变工作区哈希，`handoff` 必然判 stale。本次 E2E 夹具用 `.gitignore` 忽略证据目录来建模“生成物不属于代码状态”；这是工作流层面的设计问题，不是 CR-12 的实现问题。

