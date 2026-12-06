---
title: PF-LINK-01 任务索引与交付链接约定
doc_type: task
status: PREPARED
owner: builder-dsh-deepseek
reviewer: lead
risk: L1
plan_version: 1
verified_against: 44a6c8e2998b46064c7a2d19809738628029b862
---

# PF-LINK-01 任务索引与交付链接约定

## 目标与起点

项目初始化后，打开 `docs/engineering/tasks/README.md` 即可知道怎样登记任务、何时可以加链接，以及如何区分未交付、已交待审和已验收。首次初始化的正式表有七列、零条记录。

本包以 PF `main` 的 `44a6c8e2998b46064c7a2d19809738628029b862` 为签发基线。首个 codebuddy 执行后，工作树已有 `src/commands/scaffold.ts`、`tests/scaffold.test.ts` 和 `docs/engineering/tasks/README.md` 三处未提交改动；`node --test tests/scaffold.test.ts` 16 项通过。续做者必须保留并核对这些改动，不得 reset。`scaffold` 已建 tasks 目录，已有 `write(relative, content)` 负责创建、跳过及强制覆盖。`auto` 根据固定路径的文件存在性标记任务书和回执步骤，空回执也会触发回执检查。通用 `index` 已能列首层 Markdown 文件及标题。这三处现状决定本包只需新增模板、接入既有写入点并验证输出。

## 审签与派单预算

- Astra 起草任务包和本书，不参加本包独审。
- lead 审 C1–C5、写集和链接样例。在可写临时目录完成下列实文件检查，确认提示词包含本包 ID、五条判据及正确回执路径。`--executor=codex` 仅生成预览。确认 `/tmp` 的同名文件属于本次草案后再使用 `--force`。
- lead 将 `docs/engineering/tasks/PF-LINK-01.task.json` 和本书 `docs/engineering/tasks/任务书-PF-LINK-01.md` 一起提交为 setup，记录完整 SHA，随派单附上本书。负责人若提供具体问题链接，一并交给独审核对；缺少样例不阻塞。
- builder 在签发后实现、测试、提交和写回执。首个 `codebuddy-hy4` 执行已完成三处改动但未写回执，现由 `dsh-deepseek` 在原工作树上续做；回退顺序为 `codebuddy-hy4`、`agy-hydrogen-high`、`codex-sol`。登录或密钥失败即停并报 lead。
- 风险及复核均为 L1。主预算 90 分钟，延长额度 45 分钟。到 90 分钟报告已验证项、剩余项及是否需要延长。
- 独立 auditor 在隔离副本核对索引和实际差异，复跑覆盖手写内容、失败尝试和取消任务的反例。lead 根据独审证据裁决。

~~~sh
node src/cli.ts brief --task=docs/engineering/tasks/PF-LINK-01.task.json
node src/cli.ts dispatch --task=docs/engineering/tasks/PF-LINK-01.task.json --executor=codex --out=/tmp/pf-link-01.prompt.md --force
~~~

## 开工与必读

从已签 setup 的干净交付分支开工。运行 `git status --short` 和 `git rev-parse HEAD`，将后者与 lead 签发值核对，在同一 shell 保存 `PF_LINK_BASE=$(git rev-parse HEAD)`。`delivery.base=HEAD` 取开工时的 HEAD，收口时使用已固定的 `PF_LINK_BASE`。

1. 读 `docs/engineering/review/PF-OWNER-DECISIONS-2026-12-06.md` §1、§3、§5–6，确认完成口径、链接落点和授权范围。
2. 读 `docs/design/PF-现状与架构-2026-12-06.md` §5.3–5.4、§6.7，以及 `docs/engineering/plans/57-PF合同冻结与门禁证据链.md` §8.1–8.2、§9。
3. 对读 `docs/engineering/tasks/PF-CHECK-01.task.json` 与 `docs/engineering/tasks/任务书-PF-CHECK-01.md` 的审签、基线和交件做法。本包采用自己的 L1 判据和交付合同。
4. 读 `src/commands/scaffold.ts` 的 `DIRS`、README 模板和局部 `write`，读 `src/commands/index.ts` 的扫描、渲染和写回行为，读 `src/commands/auto.ts` 的固定文件名、回执存在性和证据计数。
5. 对读 `tests/scaffold.test.ts`、`tests/index.test.ts`、`tests/auto.test.ts` 与签发包。若 setup 后发现有人已创建真实任务索引，保留现场并交 lead 处理冲突。

## 精确写集与文档影响

| 文件 | 交付内容 |
|---|---|
| `docs/engineering/tasks/README.md` | 仓内初始样本，含规则、表外示例和空正式表。DOC-01 要求回执逐字列出此路径。 |
| `src/commands/scaffold.ts` | 加入初始索引文本，调用既有 `write` 一次。 |
| `tests/scaffold.test.ts` | 使用临时目标和现有 fake kit，补 C2、C4 的回归。 |
| `docs/engineering/tasks/交付-PF-LINK-01.md` | 完成实测后填写本次回执，在 `## 验证证据` 保存逐项证据。 |
| `docs/engineering/experience/GEN-PF-LINK-01.md` | 仅有可复用的新增通用经验时提交脱敏提案。 |

## 施工顺序与验收判据

### 1. 写索引约定与空表（C1、C3）

在 README 末尾放正式表，只有以下两行。仓库内已有的历史任务也不回填。

    | 任务 ID | 任务书 | 交付回执 | 产物/裁决 | 状态 | 尝试/版本 | 备注 |
    |---|---|---|---|---|---|---|

在表前说明登记规则。

- **任务 ID / 任务书。** 任务 ID 用于识别。人工登记时，已有的任务包可以从 ID 链接到包。任务书列用任务标题作链接文字，落到同项目的 `任务书-<ID>.md`。任务书尚未生成时写纯文本。
- **交付回执 / 状态。** 有真实回执时，回执列和状态文字都链接到本次尝试对应版本的 `交付-<ID>.md`。无回执即未交付，状态保留纯文本。失败日志和取消裁决只占各自适用的产物/裁决位置。
- **产物/裁决。** 链到同次尝试实际生成的业务产物、证据或裁决。添加任何链接前核对项目、文件、版本及所用锚点。若规范文件名被后一次尝试复用，前一次须定位到已归档副本或不可变提交中的文件；仅有版本号时以纯文本记录，等有可核实的目标后再加链接。
- **链接四态。** 在对应单元格或备注明示 `present`（目标存在并已核对）、`missing`（尚无目标）、`failed`（该尝试失败）、`cancelled`（该尝试取消）。同一行可有 `failed` 的交付项和 `present` 的失败日志。失败、取消按实际记录填写。
- **生命周期单列。** 状态列用 `pending` 表示待交付，`delivered-pending-review` 表示已有真实回执、待独立验收，`accepted` 要有该交付版本的独立验收依据，`cancelled` 要有取消依据。保留失败尝试的事实。待审和未交付都不计完成。
- **初始化。** 本版 scaffold 写空表。后续人工可登记已知任务和已有任务包的链接。新增索引行不产生交付或证据。`flow index` 按目录首层 `.md` 生成 `File / Title`，默认排除 `README.md`，缺 H1 时用文件名。任务索引由人维护；不要把通用 `index --write` 的输出指定到本 README。

### 2. 在正式表外写一个可照做的示例（C3）

以下三条均属虚构项目 `EXAMPLE-PROJECT`。在 README 中用文字或代码样例展示，勿制作活动链接或正式数据行。每条写全项目、任务、尝试和交付版本；无交付版本时直接写“无”。

1. `EXAMPLE-PROJECT / EXAMPLE-A / 尝试 1 / 无交付版本`。已有任务书，构建失败，仅留下该次日志。任务标题可链任务书；回执项记 `failed`、无链接；产物项可链实际失败日志；生命周期仍为 `pending`。
2. `EXAMPLE-PROJECT / EXAMPLE-A / 尝试 2 / 示例版本 v2`。同一任务重新交付，标题仍指任务书，回执和 `delivered-pending-review` 指向 v2 回执，产物指向 v2 文件。独立验收后在本行把状态改为 `accepted` 并给出 v2 裁决落点。保留尝试 1。
3. `EXAMPLE-PROJECT / EXAMPLE-B / 尝试 1 / 无交付版本`。任务在交付前取消。状态 `cancelled` 用纯文本，回执项写 `cancelled` 并注明未交付。取消裁决若已存在，只在产物/裁决列链接该裁决。

### 3. 接入 scaffold 并验证（C2、C4）

1. 在 `scaffold.ts` 复用现有模板和 `write` 方式。运行时无需读取 PF 工作区里的 Markdown。仓内 README 保存该模板的初始输出。
2. 在临时空目标首次 scaffold，断言相对路径进入 `created`、生成文本与仓内样本逐字一致、正式表数据行数为零。tasks 目录只含 `README.md`，evidence 目录为空。
3. 手改临时索引，加一行可辨识内容。默认重跑时断言该路径在 `skipped`、不在 `created`，内容逐字保留。用 `force: true` 再跑，断言路径在 `created` 且模板恢复。每次检查任务书、回执占位均为零。
4. 在已有任务包的临时项目中比较 scaffold 前后。缺真实回执时 `auto status` 的 receipt 步骤持续为 `blocked`。另用已有证据索引的夹具断言索引字节及 `evidenceCount` 均不变，交付文件数无增量。
5. 在固定临时目录放一份有 H1 的普通 Markdown。比较新增任务 README 前后的 `renderIndex(scanEntries(dir))`，并逐字对照预期的两列表格、文件链接与末尾换行。沿用现有 `tests/index.test.ts` 和 `tests/auto.test.ts` 做独立回归。

### 4. 检查范围并交件（C5）

在交付分支实际运行以下命令。保存命令、退出码、关键断言、测试计数和失败输出。`npm run check` 在提交前运行，`docs:check` 单独运行。

~~~sh
node --test tests/scaffold.test.ts tests/index.test.ts tests/auto.test.ts
npm run typecheck
npm run docs:check
npm run check
git diff --check
git status --short
~~~

按签发合同提交实现与实测回执。在回执 `## 变更文件` 用反引号逐行列仓库相对路径，逐项说明 C1–C5；写明未验证项、自决和人工复核点。回执前置字段包含 `title`、`doc_type`、`status`、`owner`、`last_verified`、`verified_against`，身份、日期和版本取实值。builder 报告已交待审，由 lead 记录独立验收裁决。

收口前在同一交付分支运行以下命令，与白名单和回执清单核对。`check-return` 须退出 0。独审、计划或裁决合入后的 `main` 不作为本次 builder 差异的比对终点。

~~~sh
git diff --check "$PF_LINK_BASE" HEAD
git diff --name-only "$PF_LINK_BASE" HEAD
node src/cli.ts check-return --task=docs/engineering/tasks/PF-LINK-01.task.json --receipt=docs/engineering/tasks/交付-PF-LINK-01.md --base="$PF_LINK_BASE"
~~~

## 经验与证据

三源检索已执行 `node src/cli.ts lesson suggest --include-kit --role=builder --path=src/commands/scaffold.ts --tag=文档 --limit=3 --json`。OP-006 用于核对 README 的文档声明和回执；LESSON-GEN-006 用于核对模板与仓内样本。OP-005 涉及文档检查器，未选入。项目条目未进入合并前三。

在回执 `## 经验系统交付检查` 逐条写采用及落点、未采用及理由、新增情况。新增经验在 `## 本次发现` 逐行写六个 `- 字段：值` 项，字段为触发信号、一句话结论、证据、适用范围、失效条件、复核日期。无新增写“无新增”。通用提案另写白名单中的 GEN 文件，去除项目名、路径、提交号和真实数据。验证证据放本包回执；正式证据归档及经验收录由 lead 按实际材料处理。

## 停止条件与范围外事项

基线或既有文件冲突、需要写集外修改、真实验证失败且无法在写集内修复、预算用尽或出现红线时，保留现场及未通过项，报 lead。缺少可点击的真实目标按 `missing` 处理，不创建文件补位。

本包不扩展 `auto`、`index` 或新命令，不按文件名推断状态，不做全局扫描、历史回填、面板、ETA、token 试验或常驻执行器。不得改既有回执、受保护配置、计划、台账、启动包或 KIE。正式 gate 由 lead 按授权运行。本包无远端推送或发布授权。

## 需要决定

起草时无阻塞的产品决定。lead 签发前须完成实文件 CLI 检查，并核准 setup 与独审席位。施工中如出现范围或验收争议，在回执本节记录 needs、blocking、question、options、recommendation、consequence；无新增决定时写“无”。