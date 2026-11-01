---
title: 交付记录 · DOCSYS-02
doc_type: task
status: READY_FOR_REVIEW
owner: builder（DOCSYS-02 子会话）
last_verified: 2026-11-01
verified_against: a4df2c2 + 未提交工作区
risk: L2
---

# 交付记录：DOCSYS-02 任务包 doc_impact 与文档影响闭环（批次）

## 一句话结果

任务包新增可选 `doc_impact`（`update` 仓库相对路径数组 / `note` 说明，至少一个；空/类型错/绝对路径/`..` 段解析 exit 2，旧任务包不变）；`brief` 固定渲染 `## 文档影响`（未声明写“未声明”并 stderr 提醒）；`check-return` 新增 DOC-01（`update` 每个路径必须出现在回执 `## 变更文件`，posix 归一化后精确比较，缺失逐条 error、退出 1；note-only 无 finding；未声明只 warning），现有 CR 与 `--json` 契约不变；解析/校验只在 `src/core/task-package.ts` 一处，两个入口共用；本批次把 DOCSYS-01 未提交实现作为前置一并声明，由 reviewer 最后一次性提交。

## 变更文件

自 HEAD a4df2c2 以来共 34 个实际改动文件（回执自身不计入），分两组；全部在任务包 allowed_paths 内。

### DOCSYS-01 批次前置（本任务未修改）

- `docs/.doc-system.json`
- `docs/README.md`
- `docs/summaries/README.md`
- `docs/TECH-DEBT.md`
- `docs/design/协作模型-v1-2026-10-28.md`
- `gate.json`
- `src/commands/doc.ts`
- `src/core/doc-system.ts`
- `tests/doc-system.test.ts`
- `docs/engineering/experience/GEN-DOCSYS-01.md`
- `docs/engineering/review/审查-DOCSYS-01-2026-11-01.md`
- `docs/engineering/tasks/交付-DOCSYS-01.md`

### DOCSYS-02 本任务

- `src/core/task-package.ts`（新增 TaskPackageDocImpact、parseDocImpact、requireRepoRelativePath、hasDocImpactDeclaration）
- `src/core/brief.ts`（docImpact 透传、renderDocImpact、固定节插入位置）
- `src/commands/brief.ts`（缺 doc_impact 非阻断 warning）
- `src/core/rules.ts`（DOC-01 checkDocImpact 与 checkAll 编排）
- `src/commands/check-return.ts`（缺 doc_impact warning）
- `src/cli.ts`（帮助文本：11 条规则、DOC-01、## 文档影响、任务包字段）
- `tests/task-package-core.test.ts`（新增 5 条解析/校验用例）
- `tests/task-package.test.ts`（F3 警告顺序更新；新增跨入口 F7）
- `tests/brief-core.test.ts`（固定节 11、渲染 update/note/未声明、坏字段）
- `tests/brief.test.ts`（B4d/B4e 提醒适配；新增 3 条 CLI 用例）
- `tests/check-return-core.test.ts`（新增 5 条 DOC-01 用例）
- `tests/check-return.test.ts`（新增 5 条 DOC-01 CLI/JSON 用例）
- `tests/mcp-server.test.ts`（两个“无其它 warning”夹具补 doc_impact.note，断言未放宽）
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `AGENTS.md`
- `skills/project-flow/SKILL.md`
- `CHANGELOG.md`
- `docs/engineering/tasks/DOCSYS-02.task.json`（reviewer 提供的 setup；本任务只读取）
- `docs/engineering/tasks/任务书-DOCSYS-02.md`（实现后 CLI 重新生成，dogfood）
- `docs/engineering/experience/GEN-DOCSYS-02.md`（通用经验提案，已脱敏）

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| T1 | 通过 | 共享解析器接受 update/note/两者；`{}`、`update: []`、坏类型、空白项、绝对路径、盘符/UNC、`..` 段都抛错并点名字段；不写字段的旧任务包 `docImpact === undefined`，其余行为不变（`tests/task-package-core.test.ts` 11/11） |
| T2 | 通过 | `## 文档影响` 位置固定：update 逐条 `- 需更新：path`、note `- 说明：`、未声明写 `未声明`；未声明只在 stderr warning，exit 0、同输入两次输出逐字一致，既有节顺序不变（`tests/brief-core.test.ts` 19/19、`tests/brief.test.ts` 25/25） |
| T3 | 通过 | 声明缺失 → `rule=DOC-01` error 点名路径、exit 1；posix 归一化后都在 → 0；note-only / 旧任务包无 finding；未声明只 warning，findings/summary/退出码不变；JSON 形状不变（`tests/check-return-core.test.ts` 25/25、`tests/check-return.test.ts` 37/37） |
| T4 | 通过 | 解析/类型校验只在 `src/core/task-package.ts`；`brief` 读 `TaskPackageCommon.docImpact`，`check-return` 的 `checkDocImpact` 直接读同一个字段；同一 task.json 的跨入口用例 `tests/task-package.test.ts` F7 通过；两处“未声明”判断共用 `hasDocImpactDeclaration` |
| T5 | 通过 | 新增 22 条测试覆盖合法/空/坏类型/绝对路径/`..`/确定性、brief 渲染与缺省 warning、DOC-01 正反例/note-only/旧任务包/归一化/glob 不顶替、JSON 与退出码；先红后绿见下；MCP 只改夹具、不改实现 |
| T6 | 通过 | `docs/engineering/tasks/DOCSYS-02.task.json` 自身 `doc_impact.update` 含 6 篇文档；本回执 `## 变更文件` 列出自 `a4df2c2` 的全部 34 个实际改动（12 个 DOCSYS-01 前置未改 + 22 个 DOCSYS-02）；`check-return --base=HEAD` 0 error 0 warning |
| T7 | 通过 | README/DESIGN/RUNBOOK/AGENTS/skill/CHANGELOG 写清字段、brief 文档影响与 DOC-01，并明确“不查章节、未接入 handoff/auto”；`npm run check`、`npm run docs:check`、`gate --dry-run` 全绿；未新增依赖、未改 `docs/kit` |

## 验证证据

先红（实现前，基线 `a4df2c2` + DOCSYS-01 未提交改动的工作区；那时 `doc_impact`/DOC-01 尚未实现）：

- `node --test tests/task-package-core.test.ts` → **exit 1**，5 条新增失败（`Missing expected exception`：空对象/绝对路径/`..` 未被拒绝）。
- `node --test tests/brief-core.test.ts` → **exit 1**，`## 文档影响` 不存在、坏 `doc_impact` 未抛错。
- `node --test tests/check-return-core.test.ts` → **exit 1**，期望 `['DOC-01']` 实得 `[]`。
- `node --test tests/brief.test.ts` / `tests/check-return.test.ts` → **exit 1**，缺 `## 文档影响`、坏 `doc_impact` 仍 exit 0、DOC-01 未出现。

后绿：

- `node --test tests/task-package-core.test.ts` → **exit 0**，`tests 11 / pass 11 / fail 0`。
- `node --test tests/task-package.test.ts` → **exit 0**，`tests 7 / pass 7 / fail 0`；`node --test tests/brief-core.test.ts` → **exit 0**，`19 / 19`；`tests/brief.test.ts` → **exit 0**，`25 / 25`；`tests/check-return-core.test.ts` → **exit 0**，`25 / 25`；`tests/check-return.test.ts` → **exit 0**，`37 / 37`；`tests/mcp-server.test.ts` → **exit 0**，`11 / 11`。
- `npm run check` → **exit 0**，typecheck 通过；`tests 558 / pass 558 / fail 0`（基线 536 + 新增 22）。
- `npm run docs:check` → **exit 0**，`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `node src/cli.ts doc check --dir=. --json` → **exit 0**，`{"schemaVersion":1,"ok":true,"docsDir":"…/docs","checked":6,"errors":[]}`。
- `node src/cli.ts gate --dry-run` → **exit 0**，只预览 `check`（180000ms）与 `doc-check`（30000ms）两步，不执行/不写报告。
- `node src/cli.ts brief --task=docs/engineering/tasks/DOCSYS-02.task.json --out=docs/engineering/tasks/任务书-DOCSYS-02.md --force` → **exit 0**，199 行；任务书含 `## 文档影响` 与 6 条 `- 需更新：`（dogfood）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/DOCSYS-02.task.json --receipt=docs/engineering/tasks/交付-DOCSYS-02.md --base=HEAD` → **exit 0**，`errors=0 warnings=0`（DOC-01 通过，CR-12 实际改动 = 声明）。
- 负例实测：坏 `doc_impact` 在 `brief` 与 `check-return` 都 **exit 2**、stderr 点名字段、无堆栈；`DOC-01` 缺失时人类输出 `[error] DOC-01 … docs/RUNBOOK.md` 与 `errors=1 warnings=0`，`--json` 为 `{ok:false, summary:{errors:1,warnings:0}, findings:[{rule:"DOC-01",severity:"error"}]}`。

## 未验证

- 未跑真实 `gate`（任务边界只允许 `--dry-run`）；`doc-check` 在真实 gate 里的失败即停/报告绑定沿用既有实现，未做端到端 gate 运行。
- 未在 Windows/Linux 实机验证路径归一化与拒绝规则（盘符/UNC 只在 macOS 单测里构造输入，未跑真实 Windows 文件系统）。
- DOC-01 只核对“声明要更新的文档是否出现在回执”，不判断文档内容/章节是否真的更新；`doc_impact` 未接入 `handoff`/`auto`，也未反向生成回执段落。
- 未做 MCP 手工端到端调用；只跑 `tests/mcp-server.test.ts` 证明夹具补 note 后单块/双块语义未变，未改 `plugin/mcp-server.mjs`。
- 未验证大量 `update`（几十条）时的输出规模与性能，未做并发写任务包场景。
- 未改 `docs/kit`，未做与启动包 `check-doc-system.py` 的一致性对比。

## 自决记录

- 决策：`doc_impact` 解析放在共享解析器 `parseTaskPackageJson`，结果挂在 `TaskPackageCommon.docImpact`，brief 直接透传、check-return 直接读；理由：T4/L-002/GEN-017 要求单处解析，避免空对象在两入口语义漂移；影响：brief 不再有自己的 `doc_impact` 解析代码。
- 决策：路径在解析期 trim 并归一为 posix，绝对路径/盘符/UNC/`..` 段在归一化前拒绝；理由：两个入口要按同一路径口径比较，越早归一越不易漏；影响：`./docs/X`、`docs\\X`、`docs//X` 被接受，`docs/../X` 被拒。
- 决策：DOC-01 用精确匹配，声明 `docs/**` 不能顶替具体文档；理由：“文档没被改”正是本规则要抓的漏项，glob 会放过它；影响：回执必须列具体路径（本回执即如此）。
- 决策：`## 文档影响` 放在 `## 经验` 之后、角色卡之前；理由：保持既有节相对顺序，且角色卡是附录、应在其前结束任务指令；影响：`brief-core` 固定节数 10 → 11。
- 决策：未声明 warning 在 brief/check-return 各写文案，但“是否声明”共用 `hasDocImpactDeclaration`；理由：两个通道提示语不同，判据相同（GEN-017）；影响：两条 warning 不改 findings/summary/退出码。
- 决策：DOC-01 追加在 `checkAll` 末尾；理由：不插入既有 CR 顺序，输出稳定、旧规则定位不变；影响：DOC-01 findings 排在 CR 之后。
- 决策：MCP 两处“无其它 warning”夹具各加 `doc_impact.note`，断言原样保留；理由：新 warning 是需求行为，不能靠弱化断言过测试；影响：`tests/mcp-server.test.ts` 进入 allowed_paths（reviewer 同意），MCP 实现未改。
- 决策：在 DOCSYS-01 已改的共享文档（README/DESIGN/RUNBOOK/AGENTS/skill/CHANGELOG）上只追加 DOCSYS-02 内容，不回退/改写 01 内容；01 专属文件（doc 实现、docs/README、summaries、TECH-DEBT、design memo、gate.json、GEN/审查/交付 01）未动；理由：T7 要求这六篇同步，01 前置与 02 文档在同一文件共存、整批提交；影响：`## 变更文件` 分两组，前置组只列本任务未改的文件。

## 需要人工复核

- 复核点 1：**范围扩容**。施工中发现 `tests/mcp-server.test.ts` 的两个“无 warning 时只有一个 content 块”用例会被新的“缺 doc_impact”warning 打破；reviewer 已同意把该测试文件加入 `allowed_paths`。我只给两个内联夹具加 `doc_impact: { note: "本夹具不涉及文档更新" }`，未改 `plugin/mcp-server.mjs`，也未弱化任何断言（“内容块数量/第一块是 stdout”原样保留）。
- 复核点 2：`docs/design/协作模型-v1-2026-10-28.md` 仍写“doc_impact 留 DOCSYS-02/没有闭环”，按 DOCSYS-01 先例作为历史决策记录保留，未改写；是否在收口时补一行由 reviewer 决定。
- 复核点 3：`## 文档影响` 的位置（经验之后、角色卡之前）与行格式 `- 需更新：` / `- 说明：` 是否符合项目读者习惯。
- 复核点 4：DOC-01 采用精确匹配（`docs/**` 不顶替具体文档），是否需要支持 glob 声明？
- 复核点 5：提交范围 = 本回执 + 34 个实际改动（DOCSYS-01 前置 12 未改 + DOCSYS-02/setup 22），请确认无漏/无多，再一次性提交。
- 复核点 6：`docs/DESIGN.md` 顶部版本升到 v0.35（DOCSYS-01 只加了 v0.34 行未升版本号），并写 v0.35 变更行；若希望版本号由 reviewer 统一处理，可回退这一行。

## 经验系统交付检查

- 检索结论：操作者库 4 条（OP-001—004）本任务无命中；项目库命中 L-002；通用库命中 LESSON-GEN-017、LESSON-GEN-006（后者不采用）。
- 采用 L-002：把 `doc_impact` 解析与“是否声明”判据收敛到 `src/core/task-package.ts` 的共享纯函数，`brief` 与 `check-return` 共用；用正反用例锁住“坏字段 exit 2 / 未声明只 warning / DOC-01 缺失 error”三档行为。
- 采用 LESSON-GEN-017：判据单点维护、判断与文案分离（两个入口各自 warning 文案）；非阻断提醒不改 findings/summary/退出码；按下游回执 `## 变更文件` 的实际比较口径写 DOC-01 正反例。
- 未采用 LESSON-GEN-006：本任务不生成派生文档/清单，只核对任务包声明与回执，不适用（与任务包 `experience.rejected` 理由一致）。
- 新增：`## 本次发现` 1 条；通用经验提案 `docs/engineering/experience/GEN-DOCSYS-02.md`（已脱敏，来源 `SRC-009`；只提案，未改 `docs/kit`）。

## 本次发现

- 触发信号：团队希望把文档同步纳入流程证据，但直接要求“每次改动必须更新文档”会逼出为过检查而改的空文档；完全不记录又无法在回执阶段发现声明要同步的文档漏了。
- 一句话结论：把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- 证据：`doc_impact` 空对象/空数组/坏类型/绝对路径/盘符/UNC/`..` 段均 exit 2；brief 三种输入渲染且同输入逐字一致；DOC-01 缺失逐条点名、归一化后通过、note-only/旧任务包不报错、`docs/**` 不顶替；仅 warning 路径的 summary/退出码不变；实现前整组红、实现后 `tests 558 / pass 558`。
- 适用范围：有“任务/变更单 → 实现 → 交付回执”流程、希望把文档同步纳入流程证据但不希望阻断小改动的项目；多入口共用同一字段定义。
- 失效条件：已有文档平台在提交时强制校验文档引用；或流程要求每次改动必须更新文档（应改强制项并接受空更新成本）；或需要判断文档内容/章节是否真的更新（本方法只做形式核对）。
- 复核日期：2027-05-01
