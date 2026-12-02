# project-flow

把**启动包**的规则落到**具体项目**里的命令行工具。

- **启动包**（`../多Agent动态并行工程启动包`）：政策与基准——红线、模板、审计清单、质量标准。
- **本工具**：执行层——铺骨架、生成索引、校验回执、算分、编排门禁。
- **未来插件**：交付形态——把同一批命令暴露成 DSH 工具/卡片。

一句话：**政策在启动包，执法在这里，交付在插件。**

> 规则源：启动包仓库（`.flow.json` 记路径与版本）；仓库内 [`docs/kit/`](docs/kit/SNAPSHOT.md) 是**只读快照**，改规则去源仓库。
> 本项目自己的工程文档：`docs/engineering/`（任务单、证据、台账）。

> 当前设计与全部决议：[`docs/DESIGN.md`](docs/DESIGN.md)（唯一设计入口）。
> 旧草稿（MRD/PRD/CAPABILITIES/DECISIONS/SCHEMA/REUSE）已于 2026-10-24 合并进该文档。

## 现在能跑

```bash
# 铺项目骨架（记录启动包版本；已有文件不覆盖，--force 才覆盖）
# .gitignore 例外：append-only 维护一个 managed 块（只含两条门禁本地产物），--force 也不覆盖
# 启动包必须显式指定：--kit 或 FLOW_KIT（不再内置个人路径）
node src/cli.ts scaffold <目标目录> --name=<项目名> (--kit <启动包路径> | FLOW_KIT=<启动包路径>) [--force]

# 生成「文件 + 标题」索引
node src/cli.ts index <目录>                       # 打印
node src/cli.ts index <目录> --out=index.md --write  # 写回
node src/cli.ts index <目录> --out=index.md --check  # 不一致退出 1

# 校验交付记录（只查形式；--json 给机器读；缺检索记录/doc_impact/本次发现非六字段/缺自决与待复核两节只警告 stderr）
# 任务包 doc_impact.update 声明的文档必须出现在回执 ## 变更文件（DOC-01），缺失 exit 1
node src/cli.ts check-return --task=<任务包.json> --receipt=<交付.md> [--repo=<目录>] [--base=<ref>] [--json]

# 自检配置 / 启动包 / 目录（--fix 只建目录）
node src/cli.ts doctor [--dir=<项目目录>] [--check-index=<目录>:<文件>] [--fix] [--json]

# 生成任务书（经验 top-3；角色卡可选；缺 experience 检索记录/doc_impact 时 stderr 提醒，任务书照常输出）
# 任务包可选 doc_impact：{"update":["docs/DESIGN.md"],"note":"无需更新时的说明"}（两者至少一个）
# brief 固定渲染 ## 文档影响：update 逐条列出、note 显示；未声明写“未声明”
node src/cli.ts brief --task=<任务包.json> [--role-card=<角色卡.md>] [--out=<文件>] [--force]

# 派单 prompt：任务书 + 角色边界 + 角色规程 + 回执硬性检查，可直接粘给 codex / mimo /
# copilot / 人工执行者。只读：不派单、不起进程、不写回执。auditor/reviewer 自动带只读边界
# 并加载审核者规程（不是执行者规程）；回执路径不按角色分叉，所有角色都写
# docs/engineering/tasks/交付-<任务ID>.md。
node src/cli.ts dispatch --task=<任务包.json> [--role-card=<角色卡.md>] [--executor=<名字>] [--out=<文件>] [--force]

# 按任务包 role 派单：读 models.json 的 roles 映射（缺省用与角色同名的 profile）选模型并调用
# 执行器；--profile 可显式覆盖。输出命中额度信号就换下一个候选，命中登录/密钥信号立即停。
# 每次尝试追加 docs/engineering/evidence/quota.jsonl 与 agent-runs.jsonl（谁在哪个任务上做了什么）。
# 不主动探测额度、也不自动切回：额度恢复后重跑同一命令即可。--dry-run 只列命令、不起进程。
node src/cli.ts run --task=<任务包.json> [--profile=<模型组>] [--models=<文件>] [--dir=<目录>] [--dry-run] [--json]

# 只读查询派单台账：谁执行、谁审核、是否同一模型（默认倒序 20 条；--task/--role 过滤）
# 台账缺失按空结果 exit 0；坏行计入 invalid 并提示，不阻断。不写台账、不起进程。
node src/cli.ts runs [--dir=<项目目录>] [--task=<任务ID>] [--role=<角色>] [--limit=20] [--json]

# 审计自动化（依据启动包审计清单与质量标准）
node src/cli.ts audit init --dir=<项目目录> [--scope=<范围>] [--force] [--json]
node src/cli.ts audit brief --dimension=G [--out=<文件>] [--force] [--json]
node src/cli.ts audit check [--strict] [--json]
node src/cli.ts audit score [--json]

# 按启动包顺序看状态 / 只推进一步（gate 需 --yes）
node src/cli.ts auto status [--task=<任务包.json>] [--dir=<项目目录>] [--base=<ref>] [--json]
node src/cli.ts auto next [--task=<任务包.json>] [--dir=<项目目录>] [--base=<ref>] [--yes] [--json]
node src/cli.ts auto run  [--task=<任务包.json>] [--dir=<项目目录>] [--base=<ref>] [--yes] [--max-steps=10] [--json]

# 复算 16 维加权与封顶（度量基准 v1.1；分母来自审计清单）
node src/cli.ts score --evidence=<证据.json> [--standard=<标准.md>] [--checklist=<清单.md>] [--json]

# 经验反馈与收录（默认写操作者库 $FLOW_HOME/experience/ledger.md；--to=project 或显式 --ledger 写项目台账）
node src/cli.ts lesson add --from=<交付.md> [--to=operator|project] [--allow-unsafe] [--dir=<项目目录>]
node src/cli.ts lesson list [--source=operator|project|all] [--dir=<项目目录>] [--json]
node src/cli.ts lesson promote --id=<OP-001|L-001> [--out=<提案.md>]
node src/cli.ts lesson suggest [--role=<角色>] [--path=<路径>] [--tag=<文本>] [--limit=3] [--include-kit] [--json]
node src/cli.ts lesson suggest --role=builder --include-kit --json   # 操作者库 + 项目台账 + 启动包 06-通用经验

# 版本（--json 带 schemaVersion）
node src/cli.ts version [--json]

# 交接事实（判断与下一步留空；Markdown 追加“交付记录自决与待复核”，旧记录只汇总条数）
node src/cli.ts handoff [--dir=<项目目录>] [--out=<文件>] [--gate-report=<文件>] [--json]

# 变更批次复核包（一批任务的回执聚合：自决/待人工复核/未验证/闸门事实；建议下一步留白）
node src/cli.ts review --tasks=<ID[,ID]> [--dir=<项目目录>] [--out=<文件>] [--force] [--json]

# 默认推送护栏：安装/检查 pre-push（幂等；已有不同 hook 需 --force 并先备份）。不会自动安装。
node src/cli.ts guard install [--force] [--dir=<项目目录>] [--json]
node src/cli.ts guard status [--dir=<项目目录>] [--json]

# 默认护栏下的推送：干净工作区 + gate 适用当前 HEAD + 复核包 as_of（或 --now --reason 留痕）。
# -- 之后的参数原样传给 git push；git 退出码原样返回；--dry-run 只校验、不写令牌、不推送。
node src/cli.ts push (--review=<复核包.md> | --now --reason="理由") [--dry-run] [--dir=<项目目录>] [--json] [-- <git push 参数...>]

# 门禁编排（读 gate.json；失败即停，写报告）
node src/cli.ts gate [--config=<gate.json>] [--dir=<项目目录>] [--report=<文件>] [--json]

# 安全预览门禁步骤（只读：不执行命令、不写报告/台账；--json 给机器读）
node src/cli.ts gate --dry-run [--config=<gate.json>] [--dir=<项目目录>] [--json]

# 文档系统最小版：init 幂等铺 docs 骨架；check 校验纳管清单里的元数据/替代目标/本地链接（v1 不查章节）
node src/cli.ts doc init [--dir=<项目目录>] [--json]
node src/cli.ts doc check [--dir=<项目目录>] [--json]

# 证据归位（复制 + sha256 + 索引）与列表
node src/cli.ts evidence add --from=<文件> --topic=<主题> [--date=YYYY-MM-DD] [--command="…"] [--json]
node src/cli.ts evidence list [--dir=<项目目录>] [--json]
```

> `models.json` 是本机配置（执行器路径、模型名、额度降级顺序），**不进版本库**；照
> [`models.example.json`](models.example.json) 复制一份改成本机实际值。`profiles` 决定「哪档模型干什么活」，
> `roles` 把任务包角色（builder / auditor / reviewer / ops）映射到 profile；不写 `roles` 时用同名 profile。
> auditor/reviewer 建议配只读执行器（如 `codex -s read-only`），builder/ops 用可写执行器；只读位可加 `-o {receipt}`，让 CLI 把“最后一条消息”写进回执，模型不碰仓库。`retry.maxAttempts` 限制一次派单最多试几个模型。
> 测试链路请用 `models.example.json` 里的 `smoke` profile（只含最便宜的 `xiaomi/mimo-v2.6-flash`）。
> copilot 执行器需要先登录（`copilot` 内 `/login` 或配置 `GH_TOKEN`），当前未登录会按 auth 失败停下，不换模型。

技术栈：Node **≥24** 直接跑 `.ts`，**零运行时依赖**；开发态无构建，发布包由 `prepack` 编译到 `dist/`；测试用 `node:test`。
开发依赖只有 `typescript` 与 `@types/node`。`npm run check` = 类型检查 + 全部测试。

## 状态

- ✅ 二十个命令：`scaffold`、`index`、`check-return` v0.1、`doctor`（含 D7 门禁新鲜度）、`brief`、`score`（v1.1 标准、清单分母、证据覆盖率）、`lesson`（操作者 home + 三源检索、脱敏、列表来源过滤、OP 晋级）、`handoff`、`review`（变更批次复核包）、`guard`（默认推送护栏 pre-push 的安装/检查）、`push`（干净工作区 + gate 适用 + 复核包/`--now` 留痕，令牌与运行台账）、`gate`（报告绑定 HEAD + 运行台账；`--dry-run` 只预览不执行）、`evidence`（add/list/verify）、`log`（运行台账/统计）、`auto`（status/next/run 状态机）、`audit`（187 条计划/维度任务书/证据校验）、`doc`（文档系统 v1：`doc init` / `doc check`；9 项元数据、`deprecated` 替代、本地 Markdown 链接；**不查章节**，完整规则仍以启动包检查器为准）、`dispatch`（任务书 + 角色边界 + 角色规程拼成派单 prompt；审核角色用审核者规程）、`run`（按任务包 role 选 profile 派单，额度失败自动降级，写 quota 与 agent-runs 两条台账）、`runs`（只读查询 agent-runs 派单台账：按任务/角色过滤、坏行计数、人读与 `--json` 输出，不写台账）（全量测试通过 `npm run check`）
- ✅ P0-a 地基（2026-10-24）：类型检查、CLI 参数解析、两个静默 bug、命令级测试
- ✅ P0-b `check-return` v0.1：10 条 CR 形式检查（CR-11 本次发现、CR-12 实际 diff）+ DOC-01 文档影响；任务包缺 `experience.candidates`/`note` / `doc_impact` 时 stderr 追加检索记录/文档影响 warning；`## 本次发现` 非“无/无新增”且不是六字段 `- 字段：值` 时 stderr 追加格式 warning（提示 `lesson add` 会失败）；回执缺 `## 自决记录` / `## 需要人工复核` 或该节为空时 stderr 追加 warning（写“无/无新增”算已回答）；四类 warning 都不是 error、findings/summary/退出码不变，旧回执继续可用；CR-03/CR-10 留人抽样
- ✅ 文档影响闭环（DOCSYS-02）：任务包新增可选 `doc_impact`，形状 `{update?: string[], note?: string}`——`update` 条目必须是非空仓库相对路径（拒绝绝对路径与 `..` 段），`note` 非空字符串，两者至少一个；字段存在但为空/类型错 → 任务包解析退出 2，未写该字段的旧任务包行为不变。`brief` 固定渲染 `## 文档影响`（update 逐条列出、note 显示为说明；未声明写“未声明”并在 stderr 提醒，退出码不变、同输入逐字一致）。`check-return` 新增 DOC-01：`doc_impact.update` 的每个路径必须出现在回执 `## 变更文件`（posix 归一化后精确比较），缺失逐条 error 并点名路径、退出 1；note-only 不产生 finding；未声明 `doc_impact` 只给 stderr warning（不改 findings/summary/退出码），现有 CR 规则不变。解析/类型校验只在 `src/core/task-package.ts` 一处，`brief` 与 `check-return` 共用同一结果；**不查章节、不做 handoff 汇总、不新增 MCP 工具**
- ✅ 变更批次复核包：`flow review --tasks=<ID[,ID]>` 聚合一批任务的回执（一句话结果/自决记录/需要人工复核/未验证）与最近闸门事实（`ok/head/ranAt` + 对当前 HEAD 的 current / stale / unknown），最后只留「建议下一步（待人工判断）」标题；缺任务包/回执退出 2 并点名，不编造判断、不写当前时间（同输入逐字一致）。`flow handoff` 的 Markdown 追加「交付记录自决与待复核」（只列至少一节有内容的交付记录，两节都缺/空的旧记录省略并汇总条数；`--json` 契约不变）
- ✅ scaffold 忽略本地产物 + 首任务基线提示（SCAFFOLD-02）：`flow scaffold` 在目标项目维护一个 append-only 的 managed `.gitignore` 块——没有 `.gitignore` 时新建（注释标记 + 恰两条 `docs/engineering/evidence/gate-latest.json`、`docs/engineering/evidence/runs.jsonl`，不写 `.scratch/`、`dist/` 等项目特定路径），已有文件时只追加缺失项、不覆盖不重排，两条都在（无论有无标记）时一个字节都不改；结果分别进返回的 `created` / `appended`，人类输出在追加时多一行“追加 .gitignore（managed 块）”（新建仍由“新建 .gitignore”覆盖，幂等时无追加行），连续两次 scaffold 第二次不再改 `.gitignore`；`--force` 对它无效，README.md/`.flow.json` 的 force 语义不变。生成的 `docs/engineering/README.md` 增加“派单前 / 收口”三条提示：先提交 baseline（`.flow.json` + `docs/engineering/` + 任务包/任务书）再让 `check-return` 用它作 `--base`；复核包写到被忽略目录或仓库外（提交会让 `as_of` 过期）；gate 产物已由 managed 块排除，不靠删除产物凑干净工作区。不改 gate 报告/运行台账默认路径，不自动提交
- ✅ 默认推送护栏（PUSH-01）：`flow guard install` 把内置 POSIX sh hook 写到 git 实际读取的 hooks 目录（0755、幂等；已有不同 hook 需 `--force`，先备份 `pre-push.bak`；非 git 退出 2），`flow guard status --json` 报 installed/outdated/missing/not-git（schemaVersion=1）；`flow push` 校验顺序为 非 git→2、工作区脏→1、gate 缺失/未通过/不适用→1、`--review` 与 `--now` 同给→2、两者都无→1、`--now` 空理由→2、复核包 as_of 不匹配 HEAD→1。真实推送前写 0600 令牌（`<HEAD> <epoch>`，TTL 300s），`git push` 成败都清理令牌并追加 `command=push` 运行台账。**默认护栏不是硬保证**：`--no-verify`、未安装 hook、`core.hooksPath`、其他工作树都能绕开；硬保证要来自远端保护或人工审批
- ✅ P0-c（2026-10-24）：配置自检、任务书生成、16 维打分、经验反馈与收录
- ✅ P1（2026-10-25）：交接事实、门禁编排、证据归位；项目自己的 `gate.json` 已跑通
- ✅ P0-d 评审修复：任务包单一模型、评分分母来自清单、门禁报告绑定 HEAD
- ✅ P1 工具侧：证据覆盖率/版本哈希/原子写/显式启动包路径/git diff 对照/真实全流程
- ✅ P2（部分）：经验检索（lesson suggest）；RV-11/13/18 契约与流程写入 DESIGN §17；**RV-15 JSON 契约 v1 已冻结**（schemaVersion/错误信封）；ledger/多项目/插件暂缓
- ✅ 启动包 V4.5：角色卡 ×4、回执与证据规范、模板两栏；`docs/kit` 已同步到 `9c7d0d5`（82 文件，校验清单已重生成）；已打 `v4.5-2026-10-25` tag
- ✅ 启动包 V4.6：通用经验 015—017 升 ACTIVE；`docs/kit` 快照同步到 `2f9877b`（86 文件），项目配置升 v4.6
- ✅ 安装态：`npm pack` + 临时项目 `npm install` 后 `flow version --json` 可运行（Node 24 不允许在 node_modules 剥离 TS，发布包走 `dist/`）
- ✅ DSH 集成：`plugin/mcp-server.mjs` 提供 14 个只读 + 4 个安全写 MCP 工具（写操作先预览、`confirm` 后执行）；`flow_lesson_suggest` 默认合并操作者 + 项目，`include_kit`（等价 CLI `--include-kit`）再加通用库，`flow_check_return` / `flow_brief` 把 CLI stderr 的 warning 作为第二个 content 块透传（第一块仍是可 `JSON.parse` 的报告 / 任务书 Markdown）；`skills/project-flow/SKILL.md` 提供流程说明。配置见 `plugin/README.md`
- ⚠️ DSH 页面：`dsh-plugin/` 页面插件代码已于 2026-10-26 删除（曾导致 `ui-conversation` web boot 失败）；不要重新引入，DSH 集成只走 MCP + skill
- ⏳ 下一步：`auto run`（完整一条龙）；写操作仍由 agent/终端确认；`ledger`/多项目等真实场景

## 构建与安装

```bash
npm run check        # 开发态：类型检查 + 源码直跑测试
npm run build        # 发布包：tsc 编译到 dist/
npm pack             # prepack 自动 build，产物只含 dist/
```

开发态仍直接 `node src/cli.ts`；安装态 bin 指向 `dist/cli.js`。

## 经验闭环

现场发现（交付记录 `## 本次发现`，六字段 `- 字段：值`）→ `lesson add` 收进经验库 → `lesson suggest` 按角色/路径/标签给候选 → `lesson promote` 生成启动包晋级提案（不自动写启动包）→ 下一次任务的 `brief` 注入候选（由主会话做增删）。

- **操作者 home**：`FLOW_HOME` 显式优先（支持开头 `~` 展开），未设置时用 `~/.project-flow`；必须是绝对路径，空值/相对路径退出 2 并点名变量。操作者经验库固定 `$FLOW_HOME/experience/ledger.md`，ID `OP-001` 起；`lesson add` 默认写这里，首次收录才建目录与表头。
- **三源经验域**：`operator`（跨项目操作者库）、`project`（项目台账 `L-xxx`）、`kit`（启动包 `06-通用经验`）。`lesson suggest` 默认合并操作者 + 项目，`--include-kit` 再加启动包；条目带 `source=operator|project|kit`，按分数合并（同分 operator → project → kit）、`--limit` 在合并后生效，操作者库缺失不是错误（JSON 带 `operator` 状态）；操作者库损坏/不可读按读取错误退出 2（与项目台账一致）。`lesson list --source=operator|project|all`（缺省 all）逐条标来源；`lesson promote --id=OP-001` 提案标“操作者经验库/跨项目证据”，`--id=L-001` 仍读项目台账。
- **操作者收录脱敏**：默认写操作者库前扫描回执六字段中的绝对路径、Windows 盘符路径、IPv4（127.0.0.1 除外）、邮箱、非 localhost URL、16 位以上 hex/UUID；命中逐条列出并退出 1，`--allow-unsafe` 显式覆盖并打印「未脱敏，待复核」。`--to=project` 保持旧行为、不做扫描。
- **通用库检索**：`lesson suggest --include-kit` 同时查 `.flow.json` 的 `kit.path/06-通用经验/README.md` 条目表；条目带 `source=kit`，三源候选按分数合并。通用库未配置/目录/README 缺失或解析不到条目时，stderr 给警告、`--json` 带 `kit.state/reason`，不静默当“无命中”。
- **检索记录**：任务包 `experience` 可加 `note` 记录三源检索结论；`brief` 在 `## 经验` 里先渲染 `### 检索记录`，再列 candidates/rejected。没有 candidates 但有 `note` 时写“未注入候选”，不会只显示“无命中”。
- **共享判据**：任务包 `experience` 是否有记录（`candidates`/`rejected`/`added` 任一非空数组，或 `note` 非空白）统一由 `src/core/experience.ts` 的 `hasExperienceRecord` 判定；`brief` 传解析后对象、`check-return` 传原始 JSON，判据只有一份。`brief` 在派单前、`check-return` 在回执时对全空记录各追加一条 stderr warning；仍 exit 0 且任务书照常输出，warning 不写进 Markdown；退出码、findings 与 summary 不变。
- **本次发现六字段**：`check-return` 对 `## 本次发现` 再做格式提醒——内容不是“无/无新增”且不是六字段 `- 字段：值`（触发信号/一句话结论/证据/适用范围/失效条件/复核日期，每字段一行、中英文冒号均可）时，stderr 追加 warning 并提示 `lesson add` 会失败；仍不改 findings/summary/退出码。`lesson add` 只收录六字段行；编号列表、缺字段或空值都会 exit 1。
- **MCP 等价入口**：`flow_lesson_suggest` 传 `include_kit:true` 等价 CLI `--include-kit`（JSON 第一个 content 块带 `includeKit/kit` 与 `source`）；`flow_check_return` 的 CLI stderr warning 在第二个 content 块，第一块始终是 JSON 报告；`flow_brief` 同理，第一块是任务书 Markdown，第二块是 warning 原文。

## 已修复（2026-10-24）

- `index <目录> --check` 不带 `--out` 不再静默通过——退出 2 并指出缺什么；
- `--kit <路径>` 的空格写法生效；非法路径不再静默回落默认启动包；
- 已接入 `tsc --noEmit`，CLI 非法参数统一退出 2 且不打印堆栈。

## 测试

```bash
npm run check                    # 类型检查 + 全部测试
node --test tests/*.test.ts      # 只跑测试
```
