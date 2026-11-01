# 变更记录

## 未发布

- **文档影响闭环（DOCSYS-02）**：
  - 任务包新增可选 `doc_impact`，形状 `{update?: string[], note?: string}`：`update` 是非空数组，条目 trim 后归一为仓库相对 posix 路径（`./`、反斜杠、重复 `/` 折叠），绝对路径、Windows 盘符/UNC 与任何 `..` 段直接报错；`note` 是非空字符串；两者至少一个。字段存在但为空（`{}`、`update: []`、空白 `note`）或类型错 → 任务包解析退出 2 并点名字段；**不写该字段的旧任务包行为不变**。
  - `brief` 固定渲染 `## 文档影响`（位置在 `## 经验` 之后、角色卡之前）：`update` 逐条 ``- 需更新：`path` ``，`note` 渲染 `- 说明：…`；未声明时正文写“未声明”，并在 stderr 追加一条非阻断 warning（任务书照常生成、exit 0、同输入逐字一致；warning 不写进 Markdown）。
  - `check-return` 新增 DOC-01：任务包 `doc_impact.update` 的每个路径必须出现在回执 `## 变更文件`（两边 posix 归一化后精确比较，声明 `docs/**` 不能顶替具体文档）；缺失逐条 `rule=DOC-01` error 并点名路径，退出 1；note-only 不产生 finding；任务包没写 `doc_impact` 只给 stderr warning（DOC-01 无清单可查），不改 findings/summary/退出码；现有 10 条 CR 规则不变，`--json` 报告形状不变（规则总数 11 = 10 CR + DOC-01）。
  - 解析/类型校验只在 `src/core/task-package.ts` 一处，`brief` 与 `check-return` 共用同一份 `TaskPackageCommon.docImpact`；“未声明”判据共用 `hasDocImpactDeclaration`，不各写一份（L-002 / LESSON-GEN-017）。
  - 测试 558 条（新增 22 条：`doc_impact` 合法/空/坏类型/绝对路径/`..`、brief 渲染与缺省 warning、DOC-01 正反例/note-only/旧任务包/posix 归一化、跨入口同一 task.json、坏字段 exit 2）；MCP 两个“无其它 warning”夹具补 `doc_impact.note`，MCP 实现与单块/双块语义未改。
  - 文档同步 README / DESIGN §5.3、§5.4、§6.2、§7、§8.5、§16 / RUNBOOK §6.5、§12.1 / AGENTS / SKILL 0.9.0 / CHANGELOG；任务书已用实现后 CLI 重新生成（dogfood 出现 `## 文档影响`）；不新增依赖、不改 `docs/kit`、不新增 MCP 工具；**不查文档章节内容，未接入 handoff/auto**。本批次与 DOCSYS-01 的未提交改动一起由 reviewer 最后一次性提交。
- **文档系统最小版（DOCSYS-01）**：
  - 新增 `flow doc init [--dir=<项目目录>] [--json]`：幂等创建 `docs/README.md`、`docs/summaries/README.md`、`docs/design/` 与 `docs/.doc-system.json`；已存在文件跳过、不覆盖；`managed_docs` 只含生成的 `README.md` 与 `summaries/README.md`，不会自动纳管已有 DESIGN 等文档；人类输出列“新建/跳过”，`--json` 返回 `{schemaVersion,ok,docsDir,created,skipped}`。
  - 新增 `flow doc check [--dir=<项目目录>] [--json]`：以 `docs/.doc-system.json` 为唯一纳管清单。配置缺失/非法 JSON/字段类型错/空清单（未显式 `allow_empty_managed_docs`）→ 退出 2 并提示 `flow doc init`；纳管项越界/缺失/非 `.md` 是 error（退出 1）。
  - `doc check` 校验 9 项 front matter（缺失/空）、`doc_type`/`maintenance_mode`/`status` 枚举、`last_verified` 的 `YYYY-MM-DD`、`active` 的 `current-state`/`contract` 的 `verified_against` 占位值、`deprecated` 的 `replaced_by` 与本地替代目标、正文本地 Markdown 链接（含图片；忽略 http(s)/mailto/#/data 与 fenced/inline code 里的示例；相对路径按文件所在目录解析）。
  - **v1 明确不查**：doc_type 必需章节、`generated` 三节、legacy LESSON 例外、外部链接与 reference-style 链接；完整规则仍以启动包 `check-doc-system.py` 为准，不声称 `doc check` 能判断文档内容正确。
  - 输出：人类模式逐条 `[error] <相对路径>：<消息>` + `checked=N errors=M`；`--json` 固定 `{schemaVersion:1,ok,docsDir,checked,errors:[{path,message}]}`，同输入两次逐字一致；退出 0（无 error）/1（有 error）/2（输入或配置错误），不打印堆栈。
  - 本仓库狗粮：给 `docs/DESIGN.md`（design）、`docs/RUNBOOK.md`（guide）、`docs/TECH-DEBT.md`（record）、新建的 `docs/README.md` 与 `docs/summaries/README.md`（index）补 front matter，`.doc-system.json` 纳管 6 篇（含已有 design memo）；`gate.json` 增加第二步 `doc-check`（`node src/cli.ts doc check --json`，timeout 30000），失败即停/报告绑定语义不变。
  - 文档同步 README / DESIGN §2.1、§2.3、§5.15、§16 / RUNBOOK §0、§2、§11、§12 / CHANGELOG；测试新增 `tests/doc-system.test.ts` 38 条（先写会红的反例）；不新增运行时依赖、不改 `docs/kit`、`.flow.json`、`package.json`，不实现 `doc_impact`/任务包闭环，不新增 MCP 工具。
- **scaffold 忽略本地产物 + 首任务基线提示（SCAFFOLD-02）**：
  - `flow scaffold` 在目标项目维护一个 managed `.gitignore` 块：目标没有 `.gitignore` 时新建（注释标记 + 恰好两条 `docs/engineering/evidence/gate-latest.json`、`docs/engineering/evidence/runs.jsonl`；不写 `.scratch/`、`dist/` 等项目特定路径），结果进返回的 `created`。
  - 已有 `.gitignore` 时只追加缺失项，不覆盖、不重排原内容，结果进返回的新字段 `appended`；两条都已存在（无论是否带标记）时一个字节都不改；只缺一条时只补缺的那条，不重复已有项与注释标记（标记已在就不再追加标记）；连续两次 scaffold，第二次不再改动 `.gitignore`。
  - 人类输出：往已有 `.gitignore` 追加 managed 块时打印一行“追加 .gitignore（managed 块）”；新建仍由“新建 .gitignore”覆盖；幂等无输出。`src/cli.ts` 只加这一行，其它命令输出不变。
  - `.gitignore` 是 **append-only**：`--force` 也不覆盖；`README.md` / `.flow.json` 的既有 `--force` 覆盖语义不变。不改 gate 报告与运行台账的默认路径。
  - 生成的 `docs/engineering/README.md` 增加“派单前 / 收口”三条提示：先提交 baseline（`.flow.json` + `docs/engineering/` + 任务包/任务书）后 `check-return` 用它作 `--base`；复核包写到被忽略目录或仓库外（提交会让 `as_of` 过期）；gate 产物已由 `.gitignore` managed 块排除，不要靠删除产物凑干净工作区。
  - 文档同步 README / DESIGN §2.1、§2.3、§5.1、§16 / CHANGELOG；测试 498 条（scaffold 新增 7 条、`tests/cli.test.ts` 新增 1 条，原有 scaffold 用例保留）；不新增运行时依赖，未改 `docs/kit`、`.flow.json`、`package.json`、gate/push/guard 命令，也未改本仓库自己的 `.gitignore`。
- **默认推送护栏与 `flow push`（PUSH-01）**：
  - 新增 `flow guard install [--force] [--dir=<项目目录>] [--json]`：把内置 **POSIX sh** pre-push hook 写到 git **实际读取**的 hooks 目录（普通仓库 `<absolute-git-dir>/hooks`；linked worktree 为 common hooks，写 worktree git-dir 不会被 git 执行），权限 0755；重复安装幂等；已有不同 hook 且无 `--force` → 退出 1 并提示，`--force` 先备份 `pre-push.bak` 再覆盖；非 git 退出 2。
  - 新增 `flow guard status [--dir] [--json]`：报 `installed` / `outdated` / `missing` / `not-git`，JSON `schemaVersion=1`；missing/outdated 是报告，仍退出 0（用法/读取错误才 2）。
  - hook 读 `<git-dir>/flow-push-token`（一行 `<HEAD> <epoch>`）：HEAD 一致且未过期 → 放行；缺失/过期/HEAD 不匹配/格式非法 → 退出 1，并打印“默认护栏；确需推送用 flow push，或 `--no-verify` 显式绕过”。hook 不依赖 Node。
  - 新增 `flow push (<--review=<复核包.md> | --now --reason="理由">) [--dry-run] [--dir] [--json] [-- <git push 参数...>]`：校验顺序为 非 git→2、工作区脏→1、gate 报告缺失/坏/未通过/不适用当前 HEAD 与工作区→1、`--review` 与 `--now` 同给→2、两者都无→1、`--now` 空理由→2、复核包不存在→2、无 `- as_of：` 或 as_of 不匹配 HEAD（完整或前缀）→1；闸门判定复用 `parseGateReportFact` + `worktreeSnapshot`，不另写一套。
  - 真实推送前写 `<git-dir>/flow-push-token`（0600，`<HEAD> <epoch>`，TTL 300s），`--` 之后参数原样传给 `git push`，git 退出码原样返回，finally 删令牌；`--dry-run` 只校验并打印将执行命令，不写令牌、不推送、不记台账。每次真实推送追加 `runs.jsonl`（`command=push`，含 `runId/ts/argv/head/worktreeHash/ok/durationMs`），`--now --reason` 的理由进 argv，`flow log --command=push` 可读；不写命令输出正文。
  - 文档同步 README / DESIGN §5.12—§5.14、§6.9、§16 / RUNBOOK §6.8 / AGENTS / SKILL 0.8.0 / CHANGELOG；明确“默认护栏不是硬保证”（`--no-verify`、未安装 hook、`core.hooksPath`、其他工作树都能绕开），phase/autonomy/doc check 仍未实现。
  - 测试 490 条（新增 guard 10、push 14、help 1）；不新增运行时依赖，未改 `docs/kit`、`.flow.json`、`package.json`、gate/auto/lesson 命令；未在本仓库安装 hook、未向任何真实远端 push。
- **变更批次复核包与回执自决/人工复核节（REVIEW-01）**：
  - 回执新增固定两节 `## 自决记录` / `## 需要人工复核`：`check-return` 对缺节或空节各追加一条 stderr warning（内容“无/无新增…”算已回答，不警告）；warning 不是 finding，不改 `findings`/`summary`/退出码，旧回执继续可用。
  - 两节解析收敛在 `src/core/receipt.ts`（`extractReviewSections` / `parseReviewSections`：`missing/empty/present` 三态 + 节原文 + 实质条目，“无/无新增”复用既有“显式无”判据）；`check-return`、`handoff`、`review` 三个入口共用同一份，不各写一套。顺手把“节内第一条实质行”也收敛到同一模块（handoff 原先私有实现删除）。
  - 新增 `flow review --tasks=<ID[,ID]> [--dir=<项目目录>] [--out=<文件>] [--force] [--json]`「变更批次复核包」：批次信息（`as_of` = 当前 git HEAD 或 `unknown`）、逐任务「一句话结果 / 自决记录 / 需要人工复核 / 未验证」、聚合闸门事实（`ok/head/ranAt` + 对当前 HEAD 的 `current|stale|unknown`，复用 `parseGateReportFact` 与同一工作区哈希口径）、最后只留 `## 建议下一步（待人工判断）`。缺任务包/回执或 ID 非法（只允许字母/数字/下划线/短横线，防路径穿越）→ 退出 2 并点名；默认只写 stdout，`--out` 才写文件（覆盖需 `--force`）；`--json` 与 `--out` 可同用（JSON 走 stdout、Markdown 写文件）；不编造判断、不写当前时间（同输入逐字一致）。
  - `handoff` 的 Markdown 输出追加「交付记录自决与待复核」：扫 `交付-*.md` 两节，只展开至少一节为 present 的交付记录（有节逐条列出、显式“无”写“无”、空节写“（空）”、缺节写“未提供”）；两节都缺/空的旧记录不展开，节尾汇总「另有 N 份旧交付记录未提供两节，已省略」；没有交付记录写“无交付记录”。`--json` 契约、现有字段与退出码不变。
  - 文档同步 README / DESIGN §5.3/§5.8/§5.11/§6.3 / RUNBOOK §6.7 / AGENTS / SKILL 0.7.0 / CHANGELOG；**未实现** phase 状态机、push guard、autonomy、阶段总结，不要声称已有。
  - 测试 465 条（新增 review 聚合/确定性/JSON 契约/输入错误、check-return 两节 warning 正反例、handoff 追加、help 用例；MCP/e2e/任务包夹具补齐两节）；未新增运行时依赖，未改 `docs/kit`、`.flow.json`、`package.json`、gate/auto/lesson 命令。

- **操作者 home 与三源经验库（OPHOME-01）**：
  - 新增 `FLOW_HOME` 解析（`src/core/home.ts`，纯函数、可注入 env/homedir）：显式 `FLOW_HOME` 优先并支持开头 `~` 展开；未设置时用 `~/.project-flow`；空值/相对路径退出 2 并点名变量；解析阶段不建目录、不写文件。
  - 新增操作者经验库 `$FLOW_HOME/experience/ledger.md`（`OP-001` 起），由 `lesson add` 首次收录时创建目录与表头；沿用现有文件锁与原子写，重复内容哈希退出 1。
  - **行为变化**：`lesson add` 默认写操作者库；`--to=project` 写项目台账（旧行为，`L-xxx`），`--to` 非法退出 2；显式 `--ledger` 且未给 `--to` 时按项目台账处理（保留旧用法），只有 `--to=operator` 与 `--ledger` 同时出现才退出 2。
  - 操作者收录前新增脱敏扫描（`src/core/sanitize.ts`：绝对路径、Windows 盘符路径、IPv4（127.0.0.1 除外）、邮箱、非 localhost URL、16 位以上 hex/UUID）；命中逐条列出并退出 1，`--allow-unsafe` 显式覆盖并打印「未脱敏，待复核」；项目收录不扫描。
  - `lesson suggest` 默认合并操作者 + 项目，`--include-kit` 再加启动包通用经验；条目带 `source=operator|project|kit`，同分顺序 operator → project → kit，`--limit` 在合并后生效；操作者库缺失不是错误（JSON 增加 `operator{state,path,entries}`），操作者库损坏/不可读按读取/解析错误退出 2（与项目台账一致）；命中原因带来源。
  - `lesson list` 新增 `--source=operator|project|all`（缺省 all），逐条带 `[operator]`/`[project]`；JSON 条目增加 `sourceDomain`（`source` 仍是回执来源，不改变旧字段语义）。
  - `lesson promote` 支持 `--id=OP-001`：读操作者库，提案标明「操作者经验库/跨项目证据」；`--id=L-001` 仍读项目台账；ID 不存在退出 1。
  - `doctor` 新增 D8 操作者 home 检查（home 路径、experience 目录是否存在、已收录条数；库缺失只 warn，不创建目录）；`--json` 增加顶层 `home` 字段；`FLOW_HOME` 非法退出 2 并给修法；`schemaVersion` 仍为 1。
  - README / DESIGN §5.5/§5.7/§6.5/§21 / RUNBOOK 备份与经验回路 / AGENTS / SKILL / CHANGELOG 同步；测试 450 条；未新增运行时依赖，未改 `docs/kit`、`.flow.json`、`package.json`。

- **经验判据共享 + “本次发现”六字段提醒**：
  - `brief` 与 `check-return` 的“任务包是否有 experience 检索记录”判据抽到 `src/core/experience.ts` 的 `hasExperienceRecord`，两个入口共用同一份；输入可以是解析后的对象（brief）或任务包原始 JSON（check-return），行为不变——`candidates`/`rejected`/`added` 任一非空数组，或 `note` 非空白即算有记录。
  - `check-return` 新增一条 stderr warning（不是 finding、不改 summary/退出码）：`## 本次发现` 内容不是“无/无新增…”且不是六字段 `- 字段：值`（触发信号/一句话结论/证据/适用范围/失效条件/复核日期；每字段一行、中英文冒号均可）时，提示 `lesson add` 会失败，并要求没有新增写“无新增”。
  - `lesson add` 的格式要求写进 README / DESIGN / RUNBOOK / SKILL / AGENTS：六字段每字段一行、以 `-` 开头、值非空；编号列表、缺字段或空值会收录失败。
  - 测试 410 条（新增 experience 单测 8 条 + check-return 集成 2 条）；未新增依赖、未新增/删 MCP 工具。
- **brief 派单前经验提醒与 MCP 透传**：
  - CLI `brief` 在任务包 `experience` 记录为空（`candidates`/`rejected`/`added` 都缺失或空数组、`note` 缺失或空白）时，于 stderr 追加一条 warning；退出码仍 0、任务书照常输出、warning 不写进 Markdown。任一字段非空即算查过库（候选全被 rejected 也算）。
  - MCP `flow_brief` 在 CLI exit 0 且 stdout、stderr 均非空时返回两个 content 块：第一块是任务书 Markdown，第二块是 warning 原文；无 warning 仍一块；工具数仍 18，其他工具返回不变。
  - 测试 400 条（brief 3 条 + MCP 2 条，含 brief/check-return 跨入口 warning 一致性）；README / DESIGN / RUNBOOK / SKILL / AGENTS 同步；未新增依赖。
- **MCP 经验两库检索与 warning 透传**：
  - `flow_lesson_suggest` inputSchema 新增 `include_kit`（boolean，默认 false）；true 时 argv 追加 `--include-kit`，第一个 content 块的 JSON 带 `includeKit:true`、`kit` 状态与 `source=project|kit` 条目；默认调用与旧行为一致，工具数仍 18。
  - `flow_check_return` 在 CLI stderr 有 warning（迁移/范围受限/任务包缺经验检索记录等）时，result.content 追加第二个 `{type:'text', text: stderr}` 块；第一块始终是 CLI stdout JSON（可 `JSON.parse`），无 warning 仍只有一块，exit 2 错误路径与退出码语义不变。CLI 不改。
  - 测试 395 条（新增 3 条 MCP 用例）；plugin/README、README、DESIGN、RUNBOOK、SKILL 同步；通用经验提案 `docs/engineering/experience/GEN-EXP-MCP-01.md`（已脱敏，来源 SRC-002）。
- **`gate --dry-run`**：`flow gate --dry-run` 只读 `gate.json` 并预览将执行的步骤（id/name/command/timeoutMs），不执行命令、不写 `gate-latest.json`、不追加 `runs.jsonl`；`--dry-run --json` 输出 `{schemaVersion:1, dryRun:true, configPath, reportPath, steps:[{id,name,command,timeoutMs}]}`；非法配置仍退出 2（与正常执行共用解析路径），不带 `--dry-run` 的行为不变。README / DESIGN / RUNBOOK / skill 同步。
- **经验回路工具化**：
  - `lesson suggest --include-kit` 同时检索项目台账与 `.flow.json` 的 `kit.path/06-通用经验/README.md` 条目表；条目带 `source=project|kit`，两库候选按分数合并（同分项目优先）、按 `source:id` 去重、`--limit` 合并后生效；通用库未配置/目录/README 缺失/解析不到条目时 stderr 警告、`--json` 追加 `includeKit/kit/warnings`（默认模式与既有 JSON 字段不变）。
  - 任务包 `experience` 新增可选 `note` 记录“项目库/通用库检索结论”；`brief` 在 `## 经验` 先渲染 `### 检索记录` 再列候选，无 candidates 但有 note 时写“未注入候选”而不是“无命中”。
  - `check-return` 在任务包 `experience` 记录为空（`candidates`/`rejected`/`added` 都缺失或空数组、`note` 缺失或空白）时，于 stderr 末尾追加一条 warning；任一字段非空即算查过库（候选全被 rejected 也算），不是 error、不改 findings/summary、退出码不变。
  - 测试 392 条；README / DESIGN / RUNBOOK / SKILL / AGENTS 同步。

## 0.1.0 — 2026-10-26

审计改进 P0/P1（基于 2026-10-26 审计报告）：

- **运行留痕**：gate 追加 `docs/engineering/evidence/runs.jsonl`，新增 `flow log`（列表/`--stats`/`prune`）；错误信封与 gate 报告带 `runId`。
- **并发与一致性**：抽出通用文件锁（等待、陈旧检测、`--break-lock`），lesson/evidence 共用；`evidence add --force` 先备份旧文件、索引失败回滚；新增 `flow evidence verify [--fix]`。
- **恢复**：`npm run backup`（bundle + 工作区 tar + manifest）与 `npm run restore:drill`（临时目录恢复 + doctor/audit check），已实际演练。
- **发布与流程**：CI（typecheck/test:coverage/docs/deps/build）、`.nvmrc`、`deps:check`、`docs:check`；版本升到 0.1.0，build 写 `dist/build-info.json`。
- **测试与文档**：新增锁/台账/证据校验/安全/性能/D7 用例（371 条）；DESIGN 去掉易漂行数；新增 `docs/RUNBOOK.md`；doctor D7 检查最近门禁是否对应当前代码。
- **启动包兼容**：补充 V4.6 映射（任务单适用经验/交付记录经验系统交付检查、经验库目录与 JSON 边界、无自动 DAG、R1—R6 手工红线、启动包脚本边界）；skill 到 0.5.1。
- **DSH 集成**：MCP 14 个只读工具 + 4 个安全写工具（写操作先预览、`confirm` 后执行）；`skills/project-flow/SKILL.md` 流程说明上线；删除已停止的 `dsh-plugin/` 页面插件死代码；skill 增加角色判定与独立复核规则：主会话只做 reviewer/orchestrator、不实现，所有实现派给子会话；补四步经验回路（主会话给候选、子会话采用/提出、主会话复核记录）。

## 0.0.1 — 2026-10-24

首个可运行版本：scaffold/index/check-return/doctor/brief/score/lesson/handoff/gate/evidence/auto/audit。
