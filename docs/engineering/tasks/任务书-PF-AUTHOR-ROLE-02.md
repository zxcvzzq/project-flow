---
title: "PF-AUTHOR-ROLE-02 · Astra 作者角色书与可执行任务书规范"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-22
verified_against: f0a409a72108e3410301db7a059e879bedf058da
authoring:
  seat: Astra
  output_ref: astra-01/PF-AUTHOR-ROLE-02/v1
  content_sha256: 3cae4ec6f09aa342949b3c7c3efe0afbc87df39eab778a82d9564aee8121d2ba
---

# PF-AUTHOR-ROLE-02 · Astra 作者角色书与可执行任务书规范

**待 lead 审签；未签发、未派工，禁止据此开工。** 本文件是 PF 下一阶段首批离线工具任务（A/B/C）的作者草案，不是批准记录、签发、预算授权或执行完成证明。Astra 起草，lead 复核范围、写集、判据、依赖和基线后另行 setup、签发并派工；作者不参加本任务的独立审计、gate 或实施。

## 1. 目标、角色与基线

在仓库中交付一份可被 Astra 会话直接加载的作者角色书和可执行检查清单，把既有 authoring 声明、任务包 schema、brief 与操作教训写成可照做的作者流程；以实际通过的测试锁定其结构和正反例，不新增自动强制或改变任何角色权限。

本包只把作者席的现行工作法、边界和真实验证教训写成可加载的角色书、可勾选清单和一个 Node 内置测试；它不改任何运行时代码、规则、角色权限或 CLI。本包没有真实模型调用、联网或依赖安装授权。

- 角色：`builder`；owner：`builder`；reviewer：`lead`；risk/review_level：`L2` / `L2`；read_only：`false`；plan_version：`1`；preparation_status：`prepared`。
- 依赖：`dependencies` 与 `depends_on_steps` 均为空；本包不依赖其他新任务即可在隔离副本起草、实现、测试。三包 A/B/C 路径互不重叠，获批后可以并行，但由 lead 统一分组、派工和验收。
- 规划来源：`next-phase-20261222/PROPOSAL.md#A`；`next-phase-20261222/HANDOFF.md#5`。Astra 2026-12-22 根据负责人阶段安排起草，供 lead 审签；不是批准或真实调用授权。
- **作者观察基线 H**：仓库 `/Applications/My_everything/dsh/project-flow`，分支 `main`，HEAD `f0a409a72108e3410301db7a059e879bedf058da`，tree `7396ef24a3d59c52c2ea0178d10ce0272cdcdf87`（2026-12-22 起草时）。`repo.head`、`repo.tree` 与 `verified_against` 记录这一观察点，不伪称它是签发或 setup 提交。
- **实际施工基线 S**：lead 审签后须另行把本任务包、本书及 setup 产物以新提交固定在施工副本中，并把该提交完整 OID 记为 S（由 lead 的派工记录提供）。builder 开工先核实际 HEAD 与 S 完全相同、工作树干净且路径隔离；不得以 H、`main`、浮动 HEAD 或本包所在作者工作区替代 S。`delivery.base: "HEAD"` 是给执行入口在派工前解析的合同值，派工记录必须固定解析所得实际 S；手工检查和回执使用完整 `--base=<S>`，提交后不得改用动态 HEAD。若派工记录无法给出 S 或出现额外漂移，停止并报 lead。
- 本任务只授权在获签施工副本的隔离写集内改动；不授权 commit 到远端、push、gate、合并、改 `.flow.json`、改旧任务/回执/证据、真实模型调用或联网。`delivery` 的本地受测提交和回执以第 6 节和包内 JSON 的 `delivery` 字段为准。

### 必读材料（以包内 `required_reading` 为准）

- `AGENTS.md` — 角色、派单、交付与边界
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `docs/engineering/tasks/任务书-PF-AUTHOR-ROLE-02.md` — 本任务书
- `src/core/authoring.ts` — authoring 四字段与 validateAuthoring
- `src/core/authoring-source-evidence.ts` — canonical 摘要与边界
- `src/core/brief.ts` — 任务书渲染
- `src/commands/brief.ts` — brief 生成行为与前置校验
- `src/core/task-package.ts` — 顶层字段与角色路径合同
- `tests/authoring-source-evidence.test.ts` — 摘要的既有测试约定

先读本任务包与本书全文，再按上述清单核当前源码、schema、命令帮助与测试；不得把过时文档当权威。

## 2. 写集、禁区与停止点

仅可新增或修改以下 `allowed_paths` 中的普通文件；写集外的文件一律不得改（以包内 `forbidden_paths` 和共享路径合同校验为准，不因摘要或本书省略而放宽）：

- `skills/project-flow-author/SKILL.md`
- `skills/project-flow-author/references/author-checklist.md`
- `skills/project-flow/SKILL.md`
- `AGENTS.md`
- `tests/project-flow-author-skill.test.ts`
- `docs/engineering/evidence/PF-AUTHOR-ROLE-02/**`
- `docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md`

- 所有证据只写在上述 `docs/engineering/evidence/PF-AUTHOR-ROLE-02/` 下的普通文件，回执只写 `docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md`。不得写回执审计替身、旧证据目录、其他任务目录、`docs/kit/**` 或账本。
- 不修改任务包/任务书（它们是只读合同输入）；不另行改写合同放宽判据。禁止符号链接、改名、删除、额外依赖、全局配置与网络/模型/凭据/外部状态。
- **停止点**：基线不是派工 S、工作树/路径/权限不明、摘要/身份/角色路径验证失败、需要越界或联网、需要真实模型调用或未获批准预算、遇到时间硬停或证据不可得时，立即停报 lead。不猜、不绕过、不伪造证据，也不把未验证写成通过。

**Non-goals（不作为本次可交付或验收承诺）**

- 不新增或修改 `src/` 运行时代码、CLI、任务 schema、brief 渲染器或 rules 检查；不在流程里自动强制作者声明。
- 不修改 starter kit、`docs/kit/**`、已有任务包/书/回执/证据、经验账本或任何历史记录。
- 不调用真实模型、联网、安装依赖、读取凭据、创建外部状态，也不授权任何真实评估预算。
- 不代替 lead 审签、独立审计或 gate，不自行 commit/push 到远端，不改 `.flow.json`。

**Red lines（任一条命中即停）**

- 只写 allowed_paths 内文件；任何旧任务、未列文件或禁止路径都不得改。
- 不得删弱既有规则、测试或角色权限来让本任务通过；不得用口头自检替代命令证据。
- 不得把当前 authoring 描述成已自动强制来源证明，不得声称 PF-AUTHOR-01B 已完成。
- 遇基线、摘要、权限、预算或依赖不明即停并回报 lead；不猜、不绕过、不扩大写集。

## 3. Acceptance criteria（逐条验收；不摘要删条）

### C1

角色书可被当前技能目录发现且边界诚实。新 `skills/project-flow-author/SKILL.md` 的 YAML frontmatter 至少含 `name: project-flow-author`、非空 description、license 与 metadata.version；正文说明它是 Astra 作者席工作法，不替代 lead 审签、独立审计、gate 或 builder/auditor 角色，也不直接改实现。它准确引用当前 authoring 声明、联合摘要函数及其测试，明确现有 authoring 校验只证明声明形状与绑定，不把 planning-only 摘要称为联合或权威证明，不声称已有 PF-AUTHOR-01B 或自动强制。`AGENTS.md` 与 `skills/project-flow/SKILL.md` 各有指向该角色书的可发现引用且不改变原角色权限。cwd=/Applications/My_everything/dsh/project-flow：`node --test tests/project-flow-author-skill.test.ts` exit 0 且至少断言角色书、清单、两处引用与边界词；`npm run docs:check` exit 0；回执引用三处文件与行号。证据 `docs/engineering/evidence/PF-AUTHOR-ROLE-02/C1.md`。

证据：`docs/engineering/evidence/PF-AUTHOR-ROLE-02/C1.md`

### C2

角色书把作者流程写成可执行步骤：从已批准范围→核对当前源码/schema/help/测试→由任务包 JSON 作为机器事实唯一来源起草/渲染任务书→核 authoring 绑定与 canonical 联合摘要→只读自检→交 lead 审签；明确禁止用 lead 摘要替代任务包/任务书、禁止漏写 C1 等明示条件。每条判据必须给出执行路线（角色、工具、工作目录、输入、精确命令或发现命令的方法、预期退出码、关键输出、证据路径、失败时如何记/停）；无法预知命令时写明怎样发现与缺前置停点。角色书含一张工具计划表，至少列步骤、执行角色、工具、精确命令或来源、只读/写入、产物、失败处理，并分开必须执行与可选建议。长夹具或验证器必须冻结为只读输入文件给路径、sha256、完整调用命令、验证范围和不验证范围，禁止把长脚本贴进书让人手抄。作者自检必须是运行命令与读回，不得以口头声明替代。证据 `docs/engineering/evidence/PF-AUTHOR-ROLE-02/C2.md` 逐项列定位与自检结果。

证据：`docs/engineering/evidence/PF-AUTHOR-ROLE-02/C2.md`

### C3

角色书给出至少六个带“错在哪/怎么改”的真实教训正反例，覆盖：借用旧任务证据目录且任务 id 不符；`output_ref` 的版本段与 `plan_version` 不一致（如 v1 对 v3）；书说 3 个文件而允许路径/实际写集有 4 个；给只读 reviewer/auditor 派写入源码或测试的判据；lead 自写压缩提示漏掉任务包 C1；把 planning-only 摘要声称为当前联合摘要或权威绑定；把长脚本摘要冒充全文。每一例须说明可怎样机检或在哪个门发现、如何改。证据 `docs/engineering/evidence/PF-AUTHOR-ROLE-02/C3.md` 对照列出全部例子，并记录测试对这些片段/计数的断言。

证据：`docs/engineering/evidence/PF-AUTHOR-ROLE-02/C3.md`

### C4

`skills/project-flow-author/references/author-checklist.md` 是可勾选的作者自检清单，至少 12 个 `- [ ]` 项、分至少 4 个主题（范围与授权/单一来源与摘要/路径角色与命令可执行/预算停止点与交付自检），每项可观察或附只读命令；至少含真实 `node src/cli.ts task validate --task=<file> --json`、`node src/cli.ts brief --task=<file> --out=<scratch-file> --force` 的用法、canonical 摘要核对、输出引用段数与 plan_version 一致、角色写集/禁改区、判据命令存在与 cwd、冻结长输入哈希、无占位无旧任务路径。证据 `docs/engineering/evidence/PF-AUTHOR-ROLE-02/C4.md` 记录清单计数和命令读回。

证据：`docs/engineering/evidence/PF-AUTHOR-ROLE-02/C4.md`

### C5

新增 `tests/project-flow-author-skill.test.ts` 用 Node 内置 `node:test`/assert 读取实际文件而非复制文本，至少覆盖：Skill frontmatter/引用（C1）、流程/执行路线/工具计划表/冻结长脚本要求（C2）、六类正反例计数与修正关键词（C3）、checklist 至少 12 项与分主题及真命令（C4）。先以改动前真实失败留首红，再在同命令全绿；同时不得弱化或跳过断言。cwd=/Applications/My_everything/dsh/project-flow：`node --test tests/project-flow-author-skill.test.ts`、`npm run typecheck`、`npm run docs:check` 均 exit 0；`npm run check` exit 0。证据 `docs/engineering/evidence/PF-AUTHOR-ROLE-02/C5.md` 保存首红与后绿命令、退出码、摘要和最终测试数。

证据：`docs/engineering/evidence/PF-AUTHOR-ROLE-02/C5.md`

### C6

施工与交付边界可核。相对 lead 冻结的 setup 提交 S，实际变更只含 allowed_paths 内的普通文件，未改 `docs/kit/**`、源码运行时代码、既有测试、旧任务书/回执/证据、账本或配置；无新增依赖、无网络/真实模型/凭据/外部写入。检查 `git diff --name-status --no-renames S` 与 `git diff --check S`，并运行 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json --json` exit 0。按 delivery 合同完成本地受测提交 D 与回执（不 push、不 gate）；若派工未给提交授权则停报，不自行改写合同。证据 `docs/engineering/evidence/PF-AUTHOR-ROLE-02/C6.md` 记完整 S、D、命令/退出码/关键输出；回执遵循包内 10 节与 DOC-01。

证据：`docs/engineering/evidence/PF-AUTHOR-ROLE-02/C6.md`

以上 C1–C6 与任务包 `criteria` 逐项对应；命令的 cwd 未另写时均为 `/Applications/My_everything/dsh/project-flow`。执行者须记录完整命令、退出码、关键输出与不可得/未验证项；不得以自报或摘要代替实测。

## 4. Document impact

- 必须更新并列入回执 `## 变更文件`：
  - `AGENTS.md`
  - `skills/project-flow/SKILL.md`
  - `skills/project-flow-author/SKILL.md`
  - `skills/project-flow-author/references/author-checklist.md`

- Note: 四个作者/流程文档必须与实现和测试同步；既有任务、回执、证据和 kit 不改。

DOC-01 只检查任务包声明与回执变更清单的对应关系，不代替真实 diff、内容审核或验收。

## 5. 三源经验检索记录

2026-12-22 在 cwd=/Applications/My_everything/dsh/project-flow 运行只读 `node src/cli.ts lesson suggest --include-kit --role=builder --tag=任务书 --limit=5 --json` 等查询。operator 状态 ok、库内 7 条；--tag=任务书 命中并注入 OP-006；--tag=作者、--tag=自检、--path=skills/project-flow-author/SKILL.md 无命中。project 有 L-001/L-002，但相应查询未命中本任务所需作者规范。kit：unavailable（通用经验目录不存在，未检索，不称无匹配）。未新增经验、未写账本或 kit。

### 注入候选

- **OP-006**（operator; tag 任务书）：把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
  - 采用理由：本任务新增/修改的是作者角色与检查规范，正是要文档影响可核对的交付对象；角色书里也要求把任务包声明、书展示、回执实际变更和自检命令互相核对，不能只写一句已覆盖。
  - 来源：operator ledger OP-006；cwd=/Applications/My_everything/dsh/project-flow `node src/cli.ts lesson suggest --include-kit --role=builder --tag=任务书 --limit=5 --json`（2026-12-22）

### Rejected

- `L-001` — 该经验要求同一规则跨多个 CLI 入口的一致测试；本任务只有作者文档与单一测试文件，不改运行时判定或入口。
- `L-002` — 该经验面向 warning 字段口径与共享判定；本任务是作者规范文档，不新增 warning 或解析判定。

- 作者未新增经验；执行者在回执 `## 本次发现` 按六字段记录真实新发现，无则写“无新增”。

## 6. 施工自检、交付与回执

以下为执行者须实跑并在回执“验证证据”和对应证据文件记录的命令（cwd=`/Applications/My_everything/dsh/project-flow`）。`PF_SETUP_OID` 必须是派工记录的完整 S，不是 H、`main` 或提交后的动态 HEAD。命令失败即保留原始输出并报 lead，不删断言或改合同迎合通过。

```sh
node --test tests/project-flow-author-skill.test.ts
npm run typecheck
npm run docs:check
npm run check
node src/cli.ts task validate --task=docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json --json
git diff --check "${PF_SETUP_OID:?}"
git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"
git status --short
```

- 派单预算（估计，不是真实模型消费授权）：有效 45 分钟，延期 25 分钟，置信度 high；文档与一个 Node 内置测试文件为主；已有 authoring/brief 源码事实已核，工作范围为六个文件加证据和回执，不含真实调用。。`calls` / `tokens` 未作真实调用预算承诺；本包不批准真实模型或联网花费。
- `delivery`：`requireCommit=true`、`checkReturn=true`、`base=HEAD`。仅按 lead 派工已明确授予的本地提交权限完成受测提交 D 和回执；不 push、不 gate。若未给本地提交授权就停报 lead，不自行改写合同。

### 回执格式

回执路径固定为 `docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md` (`format: delivery_receipt`；允许 status：READY_FOR_REVIEW、DONE_WITH_UNVERIFIED、BLOCKED)。YAML frontmatter 至少含：`title`、`doc_type: delivery_receipt`、`status`、`owner`、`last_verified`、`verified_against`（受测提交 D 的完整 OID）；`owner` 是实际 builder。正文按任务包 `output_schema.sections` 的顺序恰写下列十个二级标题：

- `一句话结果`
- `变更文件`
- `逐条判据结论`
- `验证证据`
- `未验证`
- `自决记录`
- `需要人工复核`
- `需要决定`
- `经验系统交付检查`
- `本次发现`

- `逐条判据结论` 要为每个 criterion ID（C1、C2、C3、C4、C5、C6）逐条写明结论、命令与证据定位；不得漏判据、证据或显著未验证范围。
- `变更文件` 每行一个仓相对精确路径；若任务包有 `doc_impact.update`，这些路径全部必须逐字出现。证据路径以文件实际为准；不得编辑/补造旧证据或回执。
- `需要人工复核`、`自决记录`、`未验证` 无内容写“无”或“无新增”；非空 `需要决定` 按项目约定逐行六字段 `- needs:` / `- blocking:` / `- question:` / `- options:` / `- recommendation:` / `- consequence:`；非空 `本次发现` 按经验台账约定逐行六字段（触发信号、一句话结论、证据、适用范围、失效条件、复核日期），每字段独立一行且非空，否则写“无新增”。`经验系统交付检查` 写 adopted / not adopted（原因）/ new，引用实际采用的候选；无新增就如实写“无新增”，不编造经验。
- lead 复核、独立审计、gate、最终验收与 push 不在本任务执行者权限内；执行者只在回执记录证据与需要决定的事项。

## 7. 作者绑定与自检读回

- `authoring.seat` = Astra；`authoring.output_ref` = `astra-01/PF-AUTHOR-ROLE-02/v1`；`authoring.content_sha256` 见 frontmatter；无 waiver。该值由当前 `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 对包 JSON 与本任务书（去除此哈希行/字段后按该函数规则）联合计算；不是旧的 `canonicalPlanningPackageDigest`。作者稿在 `.scratch/next-phase-20261222/astra/`，lead 复核后按正式 setup 落位。
- 只读自检入口：`node src/cli.ts task validate --task=<task.json> --json`（exit 0、无 error）；brief 渲染校验可用临时 scratch 路径，不能改原包/书。执行前按 `required_reading` 核当前实现与命令帮助，避免以起草时事实替代实际 S 中事实。

---
作者观察日期：2026-12-22（Asia/Shanghai）。作者稿哈希由 Astra 在写完后单独列入同目录 README.md。
