---
title: 独立审计 PF-LINK-01 任务索引与交付链接约定
doc_type: task
status: PREPARED
owner: independent-auditor
reviewer: lead
risk: L3
plan_version: 1
verified_against: ab09c04
---

# PF-LINK-01-AUD 独立审计任务书

## 背景与当前状态

PF-LINK-01 是 L1 文档与模板变更。负责人要求读者能从一条任务记录找到对应尝试的任务书、真实回执和产物，并且只把独立验收通过的交付计为完成。现有 `auto` 以固定路径上的文件是否存在来判定任务书和回执步骤。即使只增加一个空回执，也可能让步骤显示已交付。因此，本审计同时检查读者看到的状态、磁盘上的实际文件和 CLI 读出的事实。

施工分两段：初版 setup b7013d8 由 codebuddy 执行但未形成回执；续做 setup ab09c04 交由 dsh 完成并形成交付 D=ef0e944。本书的 `verified_against` 指续做施工合同基线 ab09c04。审计回执的 `verified_against` 必须另填实测 D 的完整 SHA。

## 签发与开工核查

| 标记 | 定义 | 核对方法 |
|---|---|---|
| B | 续做施工 setup，固定为 `ab09c04`（初版 setup 为 `b7013d8`，builder 未交付） | 从 B 读取施工包和任务书。初版施工包的 `repo.head=44a6c8e…` 是起草起点；续做以 `delivery.base=HEAD` 绑定 B。 |
| D | builder 实际交付 commit，`ef0e9449eb5f1509b3b22ed3196e8a77ae1b8b7a` | 审计包 `repo.head` 已绑定 D。行为探针、回归及审计回执一律绑定 D。 |
| R | builder 交付线上含最终施工回执的 commit | 可与 D 相同。若回执后补，检查 `D..R` 仅有施工回执变化，且回执所述实现是 D。若夹带实现、测试或其他文件，保留差异，交 lead 重新确认交付对象。 |
| A | lead 签发的审计包和本书所在的 setup commit | lead 在提交后记录完整 SHA。审计包自己的 `delivery.base=HEAD` 在开工时绑定 A，施工范围和施工 check-return 始终用 B。 |

1. Astra 负责起草，lead 复核范围、判据和交付身份，独审由未参与施工包起草或实现的新隔离会话执行。Astra 不担任本次独审。首选可运行测试的 `dsh-audit`，仅在配额信号下依次回退 `grok-47-ro`、`gpt-astra-ro`。回退仍须满足会话独立和只读条件。认证或其他执行错误保留原始诊断并报 lead。
2. lead 核定 D、R 后更新草案状态，先对签发 JSON 实文件运行 `node src/cli.ts brief --task=docs/engineering/tasks/PF-LINK-01-AUD.task.json`，再以 `dispatch --task=docs/engineering/tasks/PF-LINK-01-AUD.task.json --executor=codex` 预览，核对 auditor 规程、C1–C5、经验上交要求及审计回执路径。提交 A 后随派单给出 B、A、D、R 四个完整 SHA。本签发稿已对实文件运行 `brief` 与 `dispatch` 预览，并随 A 提交签发；派单另发。
3. 第一阶段读负责人裁决 §1、§3、§5–6、B 的施工包及任务书、B 的相关源码与既有测试、审计规程和本书。`PF-CHECK-01.task.json` 仅供对照基线格式。审计者先用自己的夹具冻结输入、预期、比较方法，保存探针 SHA-256 和交接顺序，再读 D 的实现、新增测试、索引及 R 的施工回执。负责人若给出具体问题链接，加入 C3 核验；未提供时按冻结的默认落点执行。
4. lead 提供同库可读 Git 对象、干净的 R 检出、D 的隔离测试副本和与锁文件相符的依赖。记录路径、实际 HEAD、Node/npm 版本和执行身份。120 分钟时报告实测进度、阻塞和剩余项，延长额度 60 分钟。

## 只读边界

审计者在临时目录创建夹具、运行测试、保存原始日志。真实仓库只读。项目内交件限于 JSON 白名单，由宿主或 lead 检查冲突后归档。审计包和任务书由 lead 签发；只读席位以完整末条消息交审计回执，证据按 C1–C5 归档，有实际通用发现才附脱敏 GEN 提案。

不得修改任何源码、测试、脚本、README、package 文件、施工材料、计划、台账、历史裁决或 KIE。不得在 builder 的工作区做覆盖试验，不运行 `flow gate`、`auto next/run`，不执行提交、推送、发布或经验收录。回归用隔离的 `FLOW_HOME`、临时项目和测试 kit。保留实测失败及当时的夹具。

## C1　索引内容与空正式表

在 D 的 `docs/engineering/tasks/README.md` 标明行号，按 Markdown 正文、示例、末尾正式表分别读取。正式表恰有两行，列名、顺序及分隔行如下。

    | 任务 ID | 任务书 | 交付回执 | 产物/裁决 | 状态 | 尝试/版本 | 备注 |
    |---|---|---|---|---|---|---|

核对两组定义各自完整。链接或尝试的 `present` 需要目标存在并经核实，`missing` 表示目标尚缺，`failed` 和 `cancelled` 分别需要失败、取消事实。生命周期 `pending` 表示待交付，`delivered-pending-review` 需要真实回执，`accepted` 需要该交付版本独立验收通过，`cancelled` 需要取消依据。缺回执即未交付；失败可以有日志，交付前取消可以有裁决，这两种产物都不能充当回执。

逐行摘录正式表外的虚构示例。应能辨认同一任务第一次失败、第二次交付待审，以及另一任务交付前取消。每条都写明项目、任务、尝试、交付版本或明确“无”。检查旧尝试仍可辨认、示例没有活动假链接。将示例算作正式记录、用空白行占位、把有回执直接解释成 `accepted`，均记录为反例。证据归 `C1.md`。

## C2　scaffold 的创建、保留与恢复

为每个审计场景建立可重放的临时夹具。以 `I=docs/engineering/tasks/README.md` 指代索引。使用含合法 `版本说明.md` 的临时 kit，从 D 调用真实 CLI；另在等价临时目标调用导出的 `scaffold`，读取 `created/skipped/appended` 数组。日志放在目标目录外。

| 场景 | 操作与可观察结果 | 可推翻结论的反例 |
|---|---|---|
| 首次 | 对空目标运行 `node "$D_TREE/src/cli.ts" scaffold "$TARGET" --kit="$KIT"`。I 在 `created` 恰一次，在其他数组零次。`cmp "$TARGET/$I" "$D_TREE/$I"` 退出 0。tasks 仅含 README，evidence 为空。 | 模板与仓内样本只差末尾换行；同一路径重复报告；生成空任务书、回执或证据索引。 |
| 默认重跑 | 在临时 I 加入独有人工行，保存原始字节。原命令重跑，I 在 `skipped` 恰一次，未进入 `created/appended`，与人工版本逐字一致。 | 重跑恢复了模板、只保留部分人工行，或虽然报告跳过却实际重写。 |
| 强制恢复 | 在同一目标显式追加 `--force`。I 在 `created` 恰一次，退出后与 D 样本逐字一致。三次运行均枚举 tasks 和 evidence。 | 仍保留手改行、把覆盖记为 skipped，或覆盖时顺带创建交件。 |
| 已有任务和证据 | 在独立已配置夹具中放合法任务包，保持任务书、回执缺失；预置含已知非零条目的 `docs/engineering/evidence/index.json` 数组。记录 scaffold 前、默认重跑后及 force 后的证据目录清单和哈希、交付文件数、`auto status` 的 `receipt` 步骤和 `evidenceCount`。 | 缺回执却由 `blocked` 变为 `done`，原证据被改写，或计数被清零。只测空目录不能排除此反例。 |

在 D 的 `src/commands/scaffold.ts` 追踪 I 进入局部 `write` 的调用点及底层写入分支，列文件行号。核对首建和强制每次只有一次实际索引写入、默认跳过在写入前返回；同时检查没有第二条直接或间接写索引的路径。数组记数与源码路径分别留证。证据归 `C2.md`。

## C3　链接落点与既有入口

- 对照负责人裁决，为 README 的每个活动链接登记源行、文字、对应项目和尝试、解析后的文件或提交、锚点及核实结果。任务标题落同项目任务书；真实回执存在时，回执列和状态文字落本次回执；产物落实际产物、证据或裁决。已有任务包可从 ID 链入。缺目标时保持纯文本。
- 按 C1 的三个表外示例逐格推演。旧尝试与新尝试复用文件名时，旧链接须能定位归档副本或不可变提交。反例包括把失败日志链成回执、把取消状态链到不存在的回执、把两个尝试都链到同一个最新文件，以及用任务描述代替产物。对规范示意文字和活动链接分别检查。
- 在临时项目用相同输入分别运行 B、D 的 `node "$TREE/src/cli.ts" auto status --dir="$TARGET" --task="$TASK" --json`，其中 `TASK` 指向该夹具的合法包。比较 `brief/receipt/check-return` 步骤及 `evidenceCount`。先让规范路径缺失，再只在临时目录放一个同 ID、不同文件名的文档，回执步骤应仍为 `blocked`；最后提供规范路径上的真实合成回执，核对两版本同样进入回执检查。分别记录文件存在、检查结果和生命周期依据。
- 结合 B..D 的所有新增调用及差异，检查手工七列索引与通用首层 `File / Title` 索引的说明和行为。核对 `auto.ts`、`index.ts` 无差异，并排查从 scaffold 等其他入口新增的文件名状态推断、全局扫描、面板、ETA 和历史回写。夹具外放相邻任务目录哨兵，比较前后清单和内容。静态检查与动态观察分别给出范围。证据归 `C3.md`。

## C4　固定字节与回归

独立重跑 C2 全部场景，记录探针输入、实际数组、`cmp` 退出码、占位文件数、前后证据数。可引用 `C2.md` 的同次原始日志。另检查 D 的目标测试确实断言这些性质，区分 builder 的测试和独审自己的探针。

固定目录首层只有 `alpha.md`，内容为 `# Alpha` 加 LF；子目录放另一份 Markdown。独立写定以下预期，每行含一个末尾 LF。

    | File | Title |
    |---|---|
    | [alpha.md](<alpha.md>) | Alpha |

对同一夹具，在放入 D 的任务 README 前后，分别运行 B、D 的 `node "$TREE/src/cli.ts" index "$FIXTURE"`，保留四份 stdout。每份都与冻结预期 `cmp`，再按版本比较前后结果。记录退出码、字节数和 SHA-256。不得使用会忽略空白的比较模式或 `index --write`。README 成为数据行、递归出现子目录文档、末尾多一个换行，均应被检出。

在 D 的隔离副本逐条执行并分别保存真实退出码、stdout、stderr、失败与跳过数。五条均须 exit 0。

~~~sh
node --test tests/scaffold.test.ts tests/index.test.ts tests/auto.test.ts
npm run typecheck
npm test
npm run docs:check
npm run check
~~~

实际断言失败、独立探针失败、套件未启动分别记录。总命令成功不能覆盖某项字节比对失败。证据归 `C4.md`。

## C5　提交范围、施工回执与 check-return

使用 lead 交接的 `PF_REPO`、`R_TREE`、A、D、R。`PF_REPO` 是本包指明的 link01 仓库，`R_TREE` 是位于 R 的干净独立 Git 检出。逐条记录命令和退出码，身份核验失败即停止依赖该版本的检查。

~~~bash
B=ab09c04（续做 setup；初版 b7013d8）
D=ef0e9449eb5f1509b3b22ed3196e8a77ae1b8b7a
R=6f7f865
for rev in "$B" "$A" "$D" "$R"; do
  test "$rev" = "$(git -C "$PF_REPO" rev-parse --verify "$rev^{commit}")" || exit 2
done
git -C "$PF_REPO" show "$A:docs/engineering/tasks/PF-LINK-01-AUD.task.json"
git -C "$PF_REPO" merge-base --is-ancestor "$B" "$D"
git -C "$PF_REPO" merge-base --is-ancestor "$D" "$R"
git -C "$PF_REPO" diff --check "$B" "$D"
git -C "$PF_REPO" diff --name-status --no-renames "$B" "$D"
git -C "$PF_REPO" diff --name-status --no-renames "$D" "$R"
git -C "$PF_REPO" diff --name-status --no-renames "$B" "$R"
git -C "$PF_REPO" show "$R:docs/engineering/tasks/交付-PF-LINK-01.md"
~~~

核对 A 中 `repo.head` 等于 D。从 B 的**施工包**取 `allowed_paths`、`forbidden_paths` 和 `doc_impact.update`。逐项标记 B..D 的增、删、改；重命名两端都核对。将 R 回执的 `## 变更文件` 与 B..R 实际集合逐路径对账，另标出 D 与 R 分提交时的回执差异。文档影响声明中的 `docs/engineering/tasks/README.md` 必须在施工回执逐字列出。逐项追溯 builder 声称的结论、测试和产物；只有 README 描述正确而运行失败、漏列文件或引用其他提交的测试日志，都要具名报告。

~~~bash
(
  cd "$R_TREE" || exit 2
  test "$(git rev-parse HEAD)" = "$R" || exit 2
  git --no-optional-locks status --porcelain=v1 --untracked-files=all || exit 2
  test -z "$(git --no-optional-locks status --porcelain=v1 --untracked-files=all)" || exit 2
  node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-LINK-01.task.json \
    --receipt=docs/engineering/tasks/交付-PF-LINK-01.md \
    --repo=. --base="$B" --json
)
~~~

保存完整 JSON、stderr 和进程退出码。达标值为 exit 0 且 `summary.errors=0`；另列 warnings、规则 ID 及涉及路径。缺 R、工作树混入 A、基线错用当前 HEAD、命令未产出报告，均不能据此判通过。最后读回审计回执自身的 `## 变更文件`，确认只有本书指定的一行。证据归 `C5.md`。

## 证据格式与交件

证据根目录为 `docs/engineering/evidence/PF-LINK-01-AUD/`。`C1.md` 至 `C5.md` 每条记录应使另一名审阅人能够复跑同一观察。

| 字段 | 内容 |
|---|---|
| 身份与版本 | 执行器、会话、探针冻结时点、B/A/D/R 完整 SHA、被测目录、运行环境 |
| 输入与预期 | 夹具相对路径和原始内容或哈希、预期事实、能够推翻该事实的观察 |
| 执行与实际 | cwd、完整命令、真实退出码、关键原始输出、stdout/stderr 位置；涉及字节比较时记录两端字节数、SHA-256 和 `cmp` 结果 |
| 结论与缺口 | 判据 ID、达成／未达成／未验证、事实位置、对结论的影响；保留失败和未执行项 |

审计回执路径为 `docs/engineering/tasks/交付-PF-LINK-01-AUD.md`。frontmatter 填 `title`、`doc_type`、`status`、`owner`、`last_verified`、`verified_against`；`owner` 为 `independent-auditor`，日期取实测日期，`verified_against` **只填本次被测 D 的完整 SHA**。按 JSON 的 `output_schema.sections` 顺序填写。

- `## Review conclusion` 首行只选 `ACCEPTED`、`CHANGES_REQUESTED`、`BLOCKED`，次行给事实理由。五项均有独立实证且无影响验收的缺口，方可给 `ACCEPTED`。可复现的合同缺陷给 `CHANGES_REQUESTED`；版本、身份或必要环境缺失导致无法判断，或发现证据造假等红线，给 `BLOCKED` 并报 lead。
- `## 一句话结果` 概括 D 和审计结果。`## 变更文件` **只写一行**：``- `docs/engineering/tasks/交付-PF-LINK-01-AUD.md` ``。独立证据及可选提案在 `## 验证证据` 引用，由 lead 分开归档。
- `## 逐条判据结论` 逐项写 C1–C5、结果和证据。`## Findings` 每项写编号、严重度、文件行号或命令、事实、影响及复验条件。`## 交付事实` 列版本关系、执行身份，以及哪些观察来自临时夹具或真实 Git 检出。
- `## 未验证` 逐项写缺口、原因、影响和补验责任人。`## 自决记录` 每行一项决定、理由、影响。`## 需要人工复核` 交代版本争议、独立性、例外或证据缺口。`## 需要决定` 写需 lead 裁决的问题；无事项写“无”。正式 gate 由 lead 按授权处理。
- `## 经验系统交付检查` 分别交代 OP-006、LESSON-GEN-006 的采纳落点或未采纳理由，以及新增情况。`## 本次发现` 无新增写“无新增”；有新增时，每条用六个独立的 `- 字段：值` 行记录触发信号、一句话结论、证据、适用范围、失效条件、复核日期。通用提案由宿主按白名单另存，去除项目名称、路径、提交号和真实数据。

lead 按 A 复核审计回执并完成 `requireCommit`、`checkReturn` 收口。用于审计回执实际差异检查的交付树应从 A 起仅增加该回执。若独立证据已混入比较范围，记录真实差异和诊断，交 lead 处理归档顺序。是否接受施工交付，由 lead 阅读审计回执和原始证据后裁决。

## Document impact

本包检查 D 的 `docs/engineering/tasks/README.md`、scaffold 模板及其实际输出。审计交件为审计回执、独立证据和有事实依据的可选经验提案。
