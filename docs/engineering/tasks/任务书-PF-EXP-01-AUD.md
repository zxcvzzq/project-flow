---
title: 任务书 · PF-EXP-01-AUD 经验闭环独立审计
doc_type: task
status: PREPARED
owner: independent-auditor
last_verified: 2026-12-06
verified_against: 9c21049e636ca3cad3720de59727931941acf060
---

# PF-EXP-01-AUD 经验闭环独立审计

**已签发。** `verified_against` 标识起草所依据的 builder 合同 9c21049e636ca3cad3720de59727931941acf060。builder 交付为 `4408cdc45bf7da7ee95f72269463b2766789ce88`，回执密封提交为 `12eea7d`；本任务书随审计 setup 提交，`delivery.base=HEAD` 绑定该 setup。审计结果待 auditor 提供，此阶段不创建空回执。

## 席位与版本

| 项 | 执行约定 |
|---|---|
| 执行与裁决 | `independent-auditor`，role `auditor`，只读，风险及复核均 L3。首选 `dsh-audit`，仅遇配额信号依次回退 `grok-47-ro`、`gpt-astra-ro`。认证失败或其他执行失败保留错误并报告。lead 负责签发、提交及最终裁决。 |
| 独立性 | 使用未参与起草或实现的新隔离审计会话。第一阶段仅给冻结合同、角色规程、交付版本和运行条件。先自行设计夹具、预期和比较方法，保存时间顺序及探针 SHA-256，再读 builder 回执、验证文件和新增测试。若已看过答案，据实披露，由 lead 安排独立席位。 |
| `B` | builder setup 固定为 `9c21049e636ca3cad3720de59727931941acf060`。历史行为和 builder 实际变更均以此为基线。 |
| `D` | 签发包 `repo.head` 所指的 builder 交付。行为探针运行此版本；记录回执所引实现提交。 |
| `R` | builder 交付分支上包含最终回执、尚未混入审计或裁决的提交。可与 `D` 相同。若回执后补，核对 `D..R` 的每个路径、回执内容及提交关系。若被测实现、测试、配置或设计文档已变，暂停并请 lead 重新绑定。 |
| `A` | lead 提交审计 setup 后记录的完整 SHA。本审计包的 `delivery.base=HEAD` 在审计开工时绑定到 `A`。对 builder 运行 check-return 时始终使用 `B`。 |

按包内 `required_reading` 阅读；负责人裁决重点看独立性及 §5–6，计划 57 看 §8.1、§8.2、§9。先读 `B` 的 builder 任务包及任务书，第二阶段再打开 builder 自证材料。

## 只读边界与交件

以下是项目内完整写入白名单。每个新产物先检查路径冲突。

- `docs/engineering/tasks/PF-EXP-01-AUD.task.json`、`docs/engineering/tasks/任务书-PF-EXP-01-AUD.md` 由 lead 签发归档，执行席按冻结版本读取。
- `docs/engineering/evidence/PF-EXP-01-AUD/**` 保存独立输入、预期、原始 stdout/stderr、命令记录、摘要和 `C1.md` 至 `C5.md`。
- `docs/engineering/tasks/交付-PF-EXP-01-AUD.md` 为唯一审计回执。只读执行器可将完整末条消息交给宿主落盘。
- `docs/engineering/experience/GEN-PF-EXP-01-AUD.md` 仅在确有通用新经验时交脱敏提案。

明确禁止写入以下路径，白名单外的其余路径同样只读：

    src/**  tests/**  scripts/**  plugin/**  skills/**
    .flow.json  gate.json  package.json  package-lock.json  models.json  models.example.json
    docs/DESIGN.md  docs/design/**  docs/kit/**
    docs/engineering/plans/**  docs/engineering/ledger/**  docs/engineering/review/**
    docs/engineering/evidence/agent-runs.jsonl  docs/engineering/evidence/runs.jsonl
    docs/engineering/evidence/PF-EXP-01/**
    docs/engineering/tasks/PF-EXP-01.task.json
    docs/engineering/tasks/任务书-PF-EXP-01.md
    docs/engineering/tasks/交付-PF-EXP-01.md
    docs/engineering/experience/GEN-PF-EXP-01.md
    /Applications/My_everything/dsh/KIE/**
    /Applications/My_everything/dsh/KIE-op11-p8/**

不运行 `flow gate`、`auto next/run`、真实执行器、Git 写命令或远端操作。只读席位向 lead 交付证据和回执，由 lead 完成 `requireCommit` 收口。审计回执的 `## 变更文件` **只列** `docs/engineering/tasks/交付-PF-EXP-01-AUD.md`。证据文件与可选提案在 `## 验证证据` 引用。lead 将证据独立归档，审计回执的实际差异检查使用从 `A` 起只有回执变化的干净交付树；若证据已混入比较范围，保留真实 CR-12 结果并报告 lead，不能删证据、漏报差异或改基线消除告警。

## 建立干净执行环境

lead 提供 `D`、`R` 和位于 `R` 的干净 Git 检出目录 `PF_RECEIPT_TREE`。行为测试用 `git archive` 取对象；实际 diff、祖先关系与带 `--base` 的 check-return 需要 Git 对象和干净工作树。不要在 builder 正在使用的工作区运行测试。以下为签发后的 Bash 命令，`PF_SIGNED_TASK` 指向 lead 签发的 JSON。

~~~bash
set -eu
set -o pipefail
PF_REPO=/Applications/My_everything/dsh/project-flow
B=9c21049e636ca3cad3720de59727931941acf060
D=$(node -p 'require(process.argv[1]).repo.head' "$PF_SIGNED_TASK")
R=$(git -C "$PF_RECEIPT_TREE" rev-parse HEAD)
test "$D" = "$(git -C "$PF_REPO" rev-parse --verify "$D^{commit}")"
git -C "$PF_REPO" merge-base --is-ancestor "$B" "$D"
git -C "$PF_REPO" merge-base --is-ancestor "$D" "$R"
test -z "$(git --no-optional-locks -C "$PF_RECEIPT_TREE" status --porcelain=v1 --untracked-files=all)"
git -C "$PF_REPO" diff --name-status --no-renames "$D" "$R"
git -C "$PF_REPO" cat-file -e "$R:docs/engineering/tasks/交付-PF-EXP-01.md"

PF_TMP=$(mktemp -d)
mkdir -p "$PF_TMP"/{base,delivery,fixture,operator,kit,logs}
git -C "$PF_REPO" archive "$B" | tar -xf - -C "$PF_TMP/base"
git -C "$PF_REPO" archive "$D" | tar -xf - -C "$PF_TMP/delivery"
PF_DEPS=${PF_DEPS:-/Applications/My_everything/dsh/KIE-op11-p8/node_modules}
test -x "$PF_DEPS/.bin/tsc"
ln -s "$PF_DEPS" "$PF_TMP/base/node_modules"
ln -s "$PF_DEPS" "$PF_TMP/delivery/node_modules"
export FLOW_HOME="$PF_TMP/operator"
node --version
npm --version
"$PF_DEPS/.bin/tsc" --version
~~~

核对 `R` 等于 lead 交接的完整 SHA。记录 `B/D/R/A`、tree ID、Node/npm/TypeScript 版本及依赖树与 lockfile 的匹配情况。依赖来自上述只读链接或等效已安装树；禁止在链接目标安装、重建或更新包。若测试需要 `.git`，使用 lead 提供的同 SHA 隔离干净副本，记录切换原因及副本 HEAD。环境不允许临时写入时保留原始错误。

合成项目位于 `$PF_TMP/fixture`。为它写独立 `.flow.json`、本地角色卡、项目经验库和临时 kit，使 `kit.path` 指向 `$PF_TMP/kit`。用同一夹具 cwd、相对任务路径、角色卡和执行器标签分别调用 `$PF_TMP/base/src/cli.ts` 与 `$PF_TMP/delivery/src/cli.ts`。真实仓库、真实 operator 库及 KIE 均不得成为夹具的写入目标。

每次探针先记录预期，再分别捕获 stdout、stderr 和子进程实际退出码。预期失败的命令放入 `if ...; then rc=0; else rc=$?; fi`，不要让 `set -e` 或管道吞掉退出码。原始字节存档，用 `shasum -a 256` 和 `cmp` 复核。目录快照包含相对路径、类型、文件内容哈希及符号链接目标，记录路径原本不存在的状态；将日志和快照自身放在被比较目录外。

## 验收表

| 判据 | 对应 builder 条款 | 达成条件 | 审计证据 |
|---|---|---|---|
| C1 | 共享解析与历史兼容 | 三入口真实拒绝坏包且无副作用；合法边界和旧版字节对照成立 | `docs/engineering/evidence/PF-EXP-01-AUD/C1.md` |
| C2 | 经验段可见性 | 各状态的语义、跨入口相等及重复运行确定性均有原始输出 | `docs/engineering/evidence/PF-EXP-01-AUD/C2.md` |
| C3 | 回执闭环 | 正反夹具能区分有无 EXP-01、既有规则错误及真实可收录性 | `docs/engineering/evidence/PF-EXP-01-AUD/C3.md` |
| C4 | 设计文档 | 文档逐项给出责任人、命令和落点，临时库实测与文字一致 | `docs/engineering/evidence/PF-EXP-01-AUD/C4.md` |
| C5 | 整体验证 | 全量命令、提交范围、builder check-return 和无自动写回均有独立记录 | `docs/engineering/evidence/PF-EXP-01-AUD/C5.md` |

### C1　真实坏包、合法边界与历史字节

1. 先做可通过三个入口的最小任务包、角色卡及配套回执；先证实对照组退出 0。每次只变更一个输入。正例含显式空对象、零条及三条候选、只填部分可选字符串的对象，以及合法 `rejected/added` 条目。
2. 反例至少包含 `experience=null`、数组、标量，非字符串 `note`，三个列表分别取错误容器或含 `null`、标量、数组元素，候选 `id/hit/rule/why/evidence` 和排除或新增项 `id/reason` 分别取错误类型，以及四个合法候选。保留输入 JSON 及哈希。
3. 对**每个反例**调用真实 `brief --task=…`、`dispatch --task=… --executor=codex --out=…`、`check-return --task=… --receipt=… --repo=. --json`。确保配套回执、角色卡及输出父目录有效，输出目标事前不存在。逐入口要求实际退出 2、诊断指向相应字段或索引、无栈；检查 JSON 错误体。失败后 `--out` 仍不存在，夹具、三个库、派单记录、证据及执行器哨兵的存在性和内容与调用前一致。
4. 取**完全省略** `experience` 的旧包，在同一 cwd 依次用 `B` 和 `D` 调用 brief、dispatch，各保存完整 stdout/stderr。按入口对两个版本做 `cmp`，记录两侧字节数、SHA-256、比较退出码及各 CLI 退出码。保留 Markdown 空白、换行和告警顺序，禁止归一化路径、截取片段或用 `D` 生成期望值。
5. 枚举 `B` 中所有已提交 `docs/engineering/tasks/*.task.json`，把相同原始字节交给 `B`、`D` 的共享解析器。记录总数、原有拒绝、新拒绝、具体包名及诊断。另读三个真实入口的调用路径，核实共享解析确已接入。

### C2　同一输入的渲染矩阵

对下表每行运行两次 brief、两次 dispatch。取 brief 和 prompt 中完整的 `## Experience` 段，按同级标题边界切取并保留原始字节。用 `cmp` 比较跨入口经验段，再比较同入口两次**完整**输出。记录提取方法、哈希和比较退出码。覆盖普通派单和已有的已封本派单路径；封本探针使用隔离测试合同，记录实际走到的分支。

| 输入 | 观察点 |
|---|---|
| note 缺失、空串、纯空白；其中一例另有候选、排除和新增项 | 首先出现「未记录经验检索」，显示 `flow lesson suggest --include-kit --role=<实际角色> --limit=3 --json`。至少使用一次 auditor 或 ops，核对角色替换；已有条目仍可见。 |
| note 明确记录三源已查、均无命中，候选为空 | 原 note 在先，显示「检索无命中」。使用交付文档所声明的明确零命中写法。 |
| note 记录命中，有两个次序可区分的候选 | 原 note 在先，候选 ID、来源、顺序与输入一致。 |
| 有命中但全部排除，`candidates=[]` | 原 note、排除 ID 和理由可见，不能出现三源无命中的断言。 |
| 某一来源不可读，或 note 只写“已查”而候选为空 | 保存原状态，显示未注入候选或等价信息；不能从空列表推断无命中。 |

### C3　以单变量回执检验闭环

在独立合法回执上只替换 `## 本次发现` 或指定章节。分别保存 `check-return --json` 的报告和 stderr；列出 `summary.errors`、具名规则、相关章节和实际退出码。

| 夹具变化 | 预期 |
|---|---|
| 单独一行 `无新增经验/知识/规则` | exit 0，无 EXP-01。另测把声明嵌入一段无关文字，不能靠子串闭合。 |
| 同一条记录中有「采纳」或「未采纳」和完整来源 ID | 用 `OP-001`、`L-001`、`KIT-001`、`GEN-001`、`LESSON-GEN-001` 分例验证。exit 0，无 EXP-01；仅有处置记录时不误报缺六字段。 |
| 只有动作、只有 ID、裸前缀、脏词子串、动作与 ID 分属两条或 ID 仅在其他章节 | 其他规则满足时 exit 0，stderr 有具名 `EXP-01`，指向「本次发现」。 |
| 历史写法 `无` 或自由文字 | 新告警可见，保留原退出语义。另选一份 `B` 已提交的真实历史回执及配套包，在 `B/D` 以同样参数运行，列出原有规则与差异，不修改历史原件。 |
| 分别删除或清空「经验系统交付检查」「本次发现」 | 保留 CR-09、CR-11 对相应缺节或空节的判定，exit 1。输入损坏时 exit 2 由 C1 的真实记录交叉验证。 |
| 完整六字段加有效处置行；随后单独删去一个字段 | 完整例闭环并能真实收录；残缺例保留原格式警告，显式 `lesson add` 不能成功收录。另测六字段完整但没有旧来源的全新发现，保留 EXP-01 供人工复核。 |

新增经验使用 `- 触发信号：…`、`- 一句话结论：…`、`- 证据：…`、`- 适用范围：…`、`- 失效条件：…`、`- 复核日期：…` 六行非空脱敏值。记录实际收录命令与返回 ID，并在 C4 复核落点。

### C4　文档内容与真实命令

从 `D` 的 `docs/DESIGN.md` 引用具体行号和必要原文，逐行填写「文档说法／命令或观察／实际落点／缺口」。检查以下四步：

1. lead 派单前使用 `lesson suggest --include-kit` 查询 `$FLOW_HOME/experience/ledger.md`、`docs/engineering/ledger/经验台账.md`、`kit.path/06-通用经验/README.md`。包中 `experience.note` 记录检索命令、来源状态与选择，`candidates` 最多三条，`rejected` 有理由。文档应能区分明确零命中、未注入和来源不可读。
2. builder 在「经验系统交付检查」记录逐项处置，在「本次发现」写闭环声明或含来源的处置及新增六字段；通用发现另交脱敏提案。核对历史包、非阻断 EXP-01 和人工复核口径。
3. 在两份隔离的初始状态中，对同一有效六字段回执分别运行 `lesson add --from=<夹具回执>` 和 `lesson add --from=<夹具回执> --to=project`。记录实际 ID、目标文件和另外两库前后摘要，验证默认写 operator、显式写 project。
4. 用上一步真实产生的 OP、L 编号分别运行 `lesson promote --id=<实际编号>`，捕获 stdout 的提案；核对三库文件清单、状态及内容哈希不变，并确认文档把采纳决定留给启动包负责人。`docs:check` 的结果单列于 C5。

### C5　回归、交付范围与自动写入边界

在 `D` 的干净隔离副本分别执行以下命令，独立保存退出码、日志哈希、测试总数、失败和跳过项：

~~~bash
npm run typecheck
node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/brief-core.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/check-return.test.ts tests/lesson.test.ts
npm test
npm run docs:check
~~~

从 `B` 的 builder 包读取白名单、禁区及 `doc_impact`。检查 `B..D` 和 `B..R` 两个提交范围，按路径逐项核对新增、修改、删除和重命名两端。重新读取 `R` 的 builder 回执，确认 `## 变更文件` 含精确路径 `docs/DESIGN.md`，并核对判据、交付事实及未验证项。

~~~bash
git -C "$PF_REPO" diff --check "$B" "$D"
git -C "$PF_REPO" diff --check "$B" "$R"
git -C "$PF_REPO" diff --name-status --no-renames "$B" "$D"
git -C "$PF_REPO" diff --name-status --no-renames "$B" "$R"
(
  cd "$PF_RECEIPT_TREE"
  test "$(git rev-parse HEAD)" = "$R" || exit 2
  node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-EXP-01.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EXP-01.md \
    --repo=. --base="$B" --json
)
~~~

保存真实报告、stderr 和进程退出码。应取得 exit 0 且 `summary.errors=0`；否则报告实际条数、规则 ID、路径及诊断。没有报告则写明具体失败。禁止用浮动 `HEAD`、归档目录、合入审计后的 main 或合成回执代替这项检查。

在**显式 add/promote 前的独立初始状态**，分别执行一次 `lesson suggest --include-kit`、brief、仅生成提示词的 dispatch、带完整可收录发现的 check-return。逐命令比较三库、提案输出目录及记录目录前后的清单与哈希，检查没有新增 OP/L 条目、提案、状态变化或 kit 修改。结合 `B..D` 源码 diff，逐入口追到实际调用处，检查有无调用、转调或直接实现自动 capture/promote；特别核对 auto、scaffold、index 等既有入口是否被差异影响。列明源文件与行号。只有静态搜索、没有真实前后快照时，对应动态行为记入未验证。

## 回执、经验与裁决

回执 front matter 填写 `title/doc_type/status/owner/last_verified/verified_against`，绑定实际交付 SHA。`## Review conclusion` 首行只选 `ACCEPTED`、`CHANGES_REQUESTED` 或 `BLOCKED`，下一行说明理由。五项各给实测结论及证据位置。实测违反合同列 `CHANGES_REQUESTED`；缺少交付、基线或执行条件而无法判断列 `BLOCKED`；关键探针缺证据不得给 `ACCEPTED`。

- `## 变更文件` 只写一行：``- `docs/engineering/tasks/交付-PF-EXP-01-AUD.md` ``。
- `## 验证证据` 写实际席位、会话或执行器标识、输入交接顺序、提交 SHA、cwd、完整命令、预期与实际退出码、关键输出、SHA-256 及相对证据路径。`## 交付事实` 区分临时夹具、归档副本与真实 Git 交付树。
- `## Findings` 每项给编号、严重度、位置、复现命令、事实与影响。`## 未验证` 每项写缺口、原因、对结论的影响和补验责任人。未执行 gate 属本包边界，不能援引旧 gate 作为本次通过证据。
- `## 经验系统交付检查` 对 L-001、L-002 分别写采纳或未采纳及理由，另写新增情况。`## 本次发现` 按实情写完整无新增声明，或写带来源的处置及真实新增的六字段。若有通用提案，脱敏后单独交 lead；真实库的收录和晋升由负责人决定。
- 填写 `## 自决记录`、`## 需要人工复核`、`## 需要决定`；无事项写「无」。返回完整回执，lead 依据原始证据裁决。

## Document impact

审计检查 builder 已交付的 `docs/DESIGN.md`。审计本身只产生上述审计记录与有事实依据的可选经验提案。