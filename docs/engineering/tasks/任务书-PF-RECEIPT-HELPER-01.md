---
title: "PF-RECEIPT-HELPER-01 · 回执骨架与机械预检助手"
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
  output_ref: astra-01/PF-RECEIPT-HELPER-01/v1
  content_sha256: ecae628b10f090814142dd49cac604b614f720cd8d5b41e99accd173589b79ff
---

# PF-RECEIPT-HELPER-01 · 回执骨架与机械预检助手

**待 lead 审签；未签发、未派工，禁止据此开工。** 本文件是 PF 下一阶段首批离线工具任务（A/B/C）的作者草案，不是批准记录、签发、预算授权或执行完成证明。Astra 起草，lead 复核范围、写集、判据、依赖和基线后另行 setup、签发并派工；作者不参加本任务的独立审计、gate 或实施。

## 1. 目标、角色与基线

新增纯函数回执助手、独立可执行入口和测试：按任务 output_schema 生成确定且只含待填占位的回执骨架，并对骨架/回执做带行号的机械预检，捕捉缺字段、错标题、未填占位、六字段格式和 stdout 与落盘字节差异；不替执行者填证据或宣称验收。

本包新增一个纯函数回执助手核心、独立可执行工具和离线测试；不接 `src/cli.ts`，不改 `check-return`、规则、解析器或 `brief`。助手只做可复算的机械预检，不证明证据真实性、语义完整性或验收，也没有网络、真实模型调用或依赖安装授权。

- 角色：`builder`；owner：`builder`；reviewer：`lead`；risk/review_level：`L2` / `L2`；read_only：`false`；plan_version：`1`；preparation_status：`prepared`。
- 依赖：`dependencies` 与 `depends_on_steps` 均为空；本包不依赖其他新任务即可在隔离副本起草、实现、测试。三包 A/B/C 路径互不重叠，获批后可以并行，但由 lead 统一分组、派工和验收。
- 规划来源：`next-phase-20261222/PROPOSAL.md#C`；`next-phase-20261222/HANDOFF.md#5`。Astra 2026-12-22 起草给 lead 审；不替代 check-return、不真实调用模型。
- **作者观察基线 H**：仓库 `/Applications/My_everything/dsh/project-flow`，分支 `main`，HEAD `f0a409a72108e3410301db7a059e879bedf058da`，tree `7396ef24a3d59c52c2ea0178d10ce0272cdcdf87`（2026-12-22 起草时）。`repo.head`、`repo.tree` 与 `verified_against` 记录这一观察点，不伪称它是签发或 setup 提交。
- **实际施工基线 S**：lead 审签后须另行把本任务包、本书及 setup 产物以新提交固定在施工副本中，并把该提交完整 OID 记为 S（由 lead 的派工记录提供）。builder 开工先核实际 HEAD 与 S 完全相同、工作树干净且路径隔离；不得以 H、`main`、浮动 HEAD 或本包所在作者工作区替代 S。`delivery.base: "HEAD"` 是给执行入口在派工前解析的合同值，派工记录必须固定解析所得实际 S；手工检查和回执使用完整 `--base=<S>`，提交后不得改用动态 HEAD。若派工记录无法给出 S 或出现额外漂移，停止并报 lead。
- 本任务只授权在获签施工副本的隔离写集内改动；不授权 commit 到远端、push、gate、合并、改 `.flow.json`、改旧任务/回执/证据、真实模型调用或联网。`delivery` 的本地受测提交和回执以第 6 节和包内 JSON 的 `delivery` 字段为准。

### 必读材料（以包内 `required_reading` 为准）

- `AGENTS.md` — 角色、派单、交付与边界
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `docs/engineering/tasks/任务书-PF-RECEIPT-HELPER-01.md` — 本任务书
- `src/core/rules.ts` — 必需 frontmatter、判据覆盖、经验/发现/决定与 DOC-01
- `src/core/receipt.ts` — 回执 parse、section 与 facts 读取
- `src/commands/check-return.ts` — check-return 的调用和真实差异处理
- `src/core/brief.ts` — output_schema 解析类型
- `src/core/experience.ts` — 经验记录与共享字段口径
- `tests/receipt.test.ts` — 回执既有格式测试
- `tests/brief.test.ts` — output_schema 渲染测试

先读本任务包与本书全文，再按上述清单核当前源码、schema、命令帮助与测试；不得把过时文档当权威。

## 2. 写集、禁区与停止点

仅可新增或修改以下 `allowed_paths` 中的普通文件；写集外的文件一律不得改（以包内 `forbidden_paths` 和共享路径合同校验为准，不因摘要或本书省略而放宽）：

- `src/core/receipt-helper.ts`
- `src/tools/receipt-helper.ts`
- `tests/receipt-helper.test.ts`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/**`
- `docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md`

- 所有证据只写在上述 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/` 下的普通文件，回执只写 `docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md`。不得写回执审计替身、旧证据目录、其他任务目录、`docs/kit/**` 或账本。
- 不修改任务包/任务书（它们是只读合同输入）；不另行改写合同放宽判据。禁止符号链接、改名、删除、额外依赖、全局配置与网络/模型/凭据/外部状态。
- **停止点**：基线不是派工 S、工作树/路径/权限不明、摘要/身份/角色路径验证失败、需要越界或联网、需要真实模型调用或未获批准预算、遇到时间硬停或证据不可得时，立即停报 lead。不猜、不绕过、不伪造证据，也不把未验证写成通过。

**Non-goals（不作为本次可交付或验收承诺）**

- 不修改 `check-return`、rules、receipt parser、brief、CLI 或任何既有校验；helper 不代替最终验收。
- 不读取或改写真实模型输出/凭据，不自动填证据、结论、经验、自查结果，不执行外部命令或网络。
- 不证明证据真实性/语义完整性，不承诺捕捉“长脚本摘要冒充全文”这类不能机械确定的缺陷。
- 不修改 docs/DESIGN.md、AGENTS.md、skills、docs/kit、旧任务/回执/证据/账本。

**Red lines（任一条命中即停）**

- 仅写 allowed_paths；不得用宽松规则让 check-return 失败的回执被称通过，不得把结构通过当内容真实。
- 骨架不得预填结论/自报 ACCEPTED/READY；证据和未验证只能留待填，后续由执行者负责。
- stdout 对照必须原字节比较；不得静默修尾换行或把不同输入视为一致。
- 不联网、不调用真实模型、不读凭据、不装依赖、不改配置/旧证据；遇未知语义或权限不明停报 lead。

## 3. Acceptance criteria（逐条验收；不摘要删条）

### C1

`src/core/receipt-helper.ts` 持有可测试纯函数，`src/tools/receipt-helper.ts` 为 Node 内置模块独立入口。`node src/tools/receipt-helper.ts skeleton --task=<task.json> --out=<file> [--force] --json` 读取任务 output_schema.sections 和 criteria，生成确定字节回执骨架：含合法 YAML frontmatter 的 `title`、`doc_type: delivery_receipt`、`status`、`owner`、`last_verified`、`verified_against`；各后续字段用明确 `待填` 占位，绝不预填 READY_FOR_REVIEW/DONE、通过/接受判断或证据。恰好按 schema 顺序包含每个 section，`逐条判据结论` 下列出每个 criterion id，每个值为 `待填`。同一任务重跑字节一致，无时间/随机/当前用户。已存在 out 而无 `--force` exit 1 且不改原文件；`--force` 原子替换；错误用法/不可写 exit 2；失败不留半成品。

证据：`docs/engineering/evidence/PF-RECEIPT-HELPER-01/C1.md`

### C2

`node src/tools/receipt-helper.ts check --task=<task.json> --receipt=<file> [--stdout=<file>] --json` 从任务 output_schema.sections（不硬编码另一套顺序）驱动机械预检，exit 0 当且仅当无 findings，exit 1 有 findings，exit 2 输入/用法/IO 错误；每次 finding 含稳定 code、非空 message 与 1-based 行号（适用于文件内容的）。至少检出：缺 YAML frontmatter 或必需字段/空值；缺 section、重复 section、多余/错误标题（按原始 H2，忽略 fenced code block）、section 顺序错；任一必需 section 为空或正文只有空白；`逐条判据结论` 缺任一 criterion id；仍含 `待填` 占位。对同一缺陷重复检查稳定，不写 receipt；只读报告。报告 JSON 至少 `{schemaVersion:1, tool:"receipt-helper", command:"check", kind:"preflight", ok:boolean, findings:[]}`。

证据：`docs/engineering/evidence/PF-RECEIPT-HELPER-01/C2.md`

### C3

六字段格式预检与现有 `check-return` 口径一致且定位到行。`需要决定` 内容不是 `无` 或 `无新增` 时，每项必须有逐行的 `- needs: ...`、`- blocking: ...`、`- question: ...`、`- options: ...`、`- recommendation: ...`、`- consequence: ...`，每字段非空，needs 仅 user/lead/astra，blocking 仅 true/false；把两字段写同一行（例如 needs 与 blocking 同行且无其余五字段）、缺字段、空值、非法枚举必须给行号并失败。`本次发现` 内容不是 `无` 或 `无新增` 时，每项必须逐行含 `- 触发信号:`、`- 一句话结论:`、`- 证据:`、`- 适用范围:`、`- 失效条件:`、`- 复核日期:` 且非空；无内容时必须 `无`/`无新增`。合法两节和空节对照 exit 0。证据 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C3.md` 列输入/行号/码/退出码。

证据：`docs/engineering/evidence/PF-RECEIPT-HELPER-01/C3.md`

### C4

stdout 对照与边界诚实：提供 `--stdout=<file>` 时，check 读取的整份文件必须与 receipt 原字节逐字节相等（不做换行/编码归一化）；缺尾换行、少/多一个换行、多空格、CRLF/LF 差异都报 `STDOUT_MISMATCH` exit 1，并在 finding 指出首个不同偏移及对应 1-based 行；一致时 exit 0。未给 --stdout 不脑补有对照。工具明确只是机械预检：不判断证据真假、语义是否充分、不代替 `check-return`，不会声称抓到了长脚本“摘要冒充全文”之类不可从回执独立判断的内容；无对应用例应如实标明不在保证内。证据 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C4.md`。

证据：`docs/engineering/evidence/PF-RECEIPT-HELPER-01/C4.md`

### C5

`tests/receipt-helper.test.ts` 用 Node 内置 `node:test`/assert 与临时目录锁定上述行为：真实生成骨架再检查（未填占位 exit 1）、填充后同内容 exit 0、缺 YAML 头、缺必需 frontmatter、缺/重复/多余/错序 section、缺判据 id、空 section、needs/blocking 同行与各类缺字段、发现六字段、stdout 同字节与换行差、--force 覆盖/不覆盖、错误输入 exit 2。测试不依赖当前日期、用户目录或网络；同输入重启进程仍一致。另以实际命令读回一份不合规与一份合规夹具。cwd=/Applications/My_everything/dsh/project-flow：`node --test tests/receipt-helper.test.ts`、`npm run typecheck`、`npm run check`、`npm run docs:check` 均 exit 0，测试数≥15。证据 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C5.md`。

证据：`docs/engineering/evidence/PF-RECEIPT-HELPER-01/C5.md`

### C6

范围和交付门可核。相对 lead 冻结 setup 提交 S，`git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 只显示 allowed_paths 内普通文件（未改 `src/cli.ts`、既有规则/解析器、旧任务/回执/证据、docs/kit 或配置，无新依赖），并且 cwd=/Applications/My_everything/dsh/project-flow 运行 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json --json` exit 0。按 delivery 合同形成本地受测提交 D 和完整回执（不 push、不 gate）；若派工未给本地提交授权就停报 lead，不改用宽松合同。证据 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C6.md` 记 S/D 完整值、命令、退出码、关键输出与最终 diff；回执 10 节并按 DOC-01 在各变更文件实际列出。

证据：`docs/engineering/evidence/PF-RECEIPT-HELPER-01/C6.md`

以上 C1–C6 与任务包 `criteria` 逐项对应；命令的 cwd 未另写时均为 `/Applications/My_everything/dsh/project-flow`。执行者须记录完整命令、退出码、关键输出与不可得/未验证项；不得以自报或摘要代替实测。

## 4. Document impact

- Note: 新增内部纯函数、独立工具与测试，不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档；对外帮助、接入与设计文档统一在后续四入口接线任务同步，因此本包没有必须更新的既有文档。

DOC-01 只检查任务包声明与回执变更清单的对应关系，不代替真实 diff、内容审核或验收。

## 5. 三源经验检索记录

2026-12-22 在 cwd=/Applications/My_everything/dsh/project-flow 运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --tag=回执 --limit=5 --json` 命中 OP-006、L-002；`--role=builder --path=src/core --tag=纯函数 --limit=5 --json` 命中 OP-001、L-001、L-002；`--tag=warning --limit=5 --json` 命中 OP-002、L-002；`--tag=校验 --limit=5 --json` 命中 OP-002、OP-006。operator ok（7 条），project 有 L-001/L-002；kit：unavailable（通用经验目录不存在，未检索，不称无匹配）。注入 OP-006、L-002、L-001，其它列 rejected；未新增经验、未写账本或 kit。

### 注入候选

- **OP-006**（operator; tag 回执）：把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
  - 采用理由：helper 回执骨架和预检必须按任务 output_schema、判据和变更文件来刻；本包 doc_impact 为 note 且无更新文件，因此不能硬造文档项，checks 可核 output_schema.receipt 与 criteria 清单。
  - 来源：operator ledger OP-006；cwd=/Applications/My_everything/dsh/project-flow `node src/cli.ts lesson suggest --include-kit --role=builder --tag=回执 --limit=5 --json`（2026-12-22）
- **L-002**（project; tag 回执）：把判据收敛到接受 unknown 的共享纯函数，并让非阻断格式 warning 复用 `lesson add` 的字段/列表/占位口径，用正反用例同时锁住“会红/不会红”。
  - 采用理由：六字段/占位/标题/判据覆盖等预检必须走一个共享的、当输入未知时不猜测的纯函数；用合规与反例双向测试锁定退出码和 findings，避免与 check-return 口径漂移。
  - 来源：project ledger L-002；cwd=/Applications/My_everything/dsh/project-flow `node src/cli.ts lesson suggest --include-kit --role=builder --tag=回执 --limit=5 --json`（2026-12-22）
- **L-001**（project; tag 纯函数）：跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
  - 采用理由：本工具只能独立预检，不得代替 check-return；同一份 receipt 的格式判断和 later check-return 要有一致性测试或明确差异盘点，纯函数核心统一处理 skeleton/check 与其他入口。
  - 来源：project ledger L-001；cwd=/Applications/My_everything/dsh/project-flow `node src/cli.ts lesson suggest --include-kit --role=builder --path=src/core --tag=纯函数 --limit=5 --json`（2026-12-22）

### Rejected

- `OP-001` — 面向用户级外部共享状态的合并/脱敏，回执助手不管理共享状态，只读本地文件。
- `OP-002` — 复用 warning 消费者审计原则已由 L-002 覆盖；本工具的预检 findings 为显式失败不是新增非阻断 stderr 警告。

- 作者未新增经验；执行者在回执 `## 本次发现` 按六字段记录真实新发现，无则写“无新增”。

## 6. 施工自检、交付与回执

以下为执行者须实跑并在回执“验证证据”和对应证据文件记录的命令（cwd=`/Applications/My_everything/dsh/project-flow`）。`PF_SETUP_OID` 必须是派工记录的完整 S，不是 H、`main` 或提交后的动态 HEAD。命令失败即保留原始输出并报 lead，不删断言或改合同迎合通过。

```sh
node --test tests/receipt-helper.test.ts
npm run typecheck
npm run check
npm run docs:check
node src/cli.ts task validate --task=docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json --json
git diff --check "${PF_SETUP_OID:?}"
git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"
git status --short
```

- 派单预算（估计，不是真实模型消费授权）：有效 90 分钟，延期 45 分钟，置信度 medium；实现纯解析/骨架/预检核心、独立 CLI 与至少 15 个临时夹具测试；需与现有 rules 字段口径逐项对齐但不修改 rules。。`calls` / `tokens` 未作真实调用预算承诺；本包不批准真实模型或联网花费。
- `delivery`：`requireCommit=true`、`checkReturn=true`、`base=HEAD`。仅按 lead 派工已明确授予的本地提交权限完成受测提交 D 和回执；不 push、不 gate。若未给本地提交授权就停报 lead，不自行改写合同。

### 回执格式

回执路径固定为 `docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md` (`format: delivery_receipt`；允许 status：READY_FOR_REVIEW、DONE_WITH_UNVERIFIED、BLOCKED)。YAML frontmatter 至少含：`title`、`doc_type: delivery_receipt`、`status`、`owner`、`last_verified`、`verified_against`（受测提交 D 的完整 OID）；`owner` 是实际 builder。正文按任务包 `output_schema.sections` 的顺序恰写下列十个二级标题：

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

- `authoring.seat` = Astra；`authoring.output_ref` = `astra-01/PF-RECEIPT-HELPER-01/v1`；`authoring.content_sha256` 见 frontmatter；无 waiver。该值由当前 `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 对包 JSON 与本任务书（去除此哈希行/字段后按该函数规则）联合计算；不是旧的 `canonicalPlanningPackageDigest`。作者稿在 `.scratch/next-phase-20261222/astra/`，lead 复核后按正式 setup 落位。
- 只读自检入口：`node src/cli.ts task validate --task=<task.json> --json`（exit 0、无 error）；brief 渲染校验可用临时 scratch 路径，不能改原包/书。执行前按 `required_reading` 核当前实现与命令帮助，避免以起草时事实替代实际 S 中事实。

---
作者观察日期：2026-12-22（Asia/Shanghai）。作者稿哈希由 Astra 在写完后单独列入同目录 README.md。
