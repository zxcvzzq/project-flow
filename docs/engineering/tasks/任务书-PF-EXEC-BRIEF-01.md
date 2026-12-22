---
title: "PF-EXEC-BRIEF-01 · 单一来源执行合同编译器与漂移预检"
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
  output_ref: astra-01/PF-EXEC-BRIEF-01/v1
  content_sha256: 1f590a20588ae8a3de5383c25a75821eabcba2a2dc1af627a4807f9294799195
---

# PF-EXEC-BRIEF-01 · 单一来源执行合同编译器与漂移预检

**待 lead 审签；未签发、未派工，禁止据此开工。** 本文件是 PF 下一阶段首批离线工具任务（A/B/C）的作者草案，不是批准记录、签发、预算授权或执行完成证明。Astra 起草，lead 复核范围、写集、判据、依赖和基线后另行 setup、签发并派工；作者不参加本任务的独立审计、gate 或实施。

## 1. 目标、角色与基线

新增纯函数合同编译器、独立可执行工具与测试：从冻结任务包 JSON、任务书和明确运行时事实生成确定、完整、可复算的执行合同，拒绝摘要/身份/角色路径/占位/运行时漂移，并让补充说明仅可保存为不清空或覆盖原合同的新增附录。

本包新增一个纯函数合同编译核心、一个独立可执行工具和离线测试；不接 `src/cli.ts` 或任何现有入口，不改变 `brief`、`dispatch`、`run` 或既有作者校验。该工具为后续接线提供单一来源合同与漂移预检，不替代 lead 审签、独立审计或 gate，也没有网络、真实模型调用或依赖安装授权。

- 角色：`builder`；owner：`builder`；reviewer：`lead`；risk/review_level：`L2` / `L2`；read_only：`false`；plan_version：`1`；preparation_status：`prepared`。
- 依赖：`dependencies` 与 `depends_on_steps` 均为空；本包不依赖其他新任务即可在隔离副本起草、实现、测试。三包 A/B/C 路径互不重叠，获批后可以并行，但由 lead 统一分组、派工和验收。
- 规划来源：`next-phase-20261222/PROPOSAL.md#B`；`next-phase-20261222/HANDOFF.md#5`。Astra 2026-12-22 起草给 lead 审；本任务不接入 CLI、不改冻结任务，也不调用真实模型。
- **作者观察基线 H**：仓库 `/Applications/My_everything/dsh/project-flow`，分支 `main`，HEAD `f0a409a72108e3410301db7a059e879bedf058da`，tree `7396ef24a3d59c52c2ea0178d10ce0272cdcdf87`（2026-12-22 起草时）。`repo.head`、`repo.tree` 与 `verified_against` 记录这一观察点，不伪称它是签发或 setup 提交。
- **实际施工基线 S**：lead 审签后须另行把本任务包、本书及 setup 产物以新提交固定在施工副本中，并把该提交完整 OID 记为 S（由 lead 的派工记录提供）。builder 开工先核实际 HEAD 与 S 完全相同、工作树干净且路径隔离；不得以 H、`main`、浮动 HEAD 或本包所在作者工作区替代 S。`delivery.base: "HEAD"` 是给执行入口在派工前解析的合同值，派工记录必须固定解析所得实际 S；手工检查和回执使用完整 `--base=<S>`，提交后不得改用动态 HEAD。若派工记录无法给出 S 或出现额外漂移，停止并报 lead。
- 本任务只授权在获签施工副本的隔离写集内改动；不授权 commit 到远端、push、gate、合并、改 `.flow.json`、改旧任务/回执/证据、真实模型调用或联网。`delivery` 的本地受测提交和回执以第 6 节和包内 JSON 的 `delivery` 字段为准。

### 必读材料（以包内 `required_reading` 为准）

- `AGENTS.md` — 角色、派单、交付与边界
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md` — 本任务书
- `src/core/authoring-source-evidence.ts` — 联合与 planning-only 摘要
- `src/core/authoring.ts` — authoring 声明与输出引用
- `src/core/task-package.ts` — 路径角色校验、白名单与占位拒绝
- `src/core/brief.ts` — 任务书 schema 与渲染入口
- `src/commands/brief.ts` — brief 校验与输出边界
- `src/core/experience.ts` — experience 记录与共享判据
- `tests/authoring-source-evidence.test.ts` — joint/planning 摘要回归约定
- `tests/task-package-core.test.ts` — 路径与角色合同测试

先读本任务包与本书全文，再按上述清单核当前源码、schema、命令帮助与测试；不得把过时文档当权威。

## 2. 写集、禁区与停止点

仅可新增或修改以下 `allowed_paths` 中的普通文件；写集外的文件一律不得改（以包内 `forbidden_paths` 和共享路径合同校验为准，不因摘要或本书省略而放宽）：

- `src/core/exec-contract.ts`
- `src/tools/exec-contract.ts`
- `tests/exec-contract.test.ts`
- `docs/engineering/evidence/PF-EXEC-BRIEF-01/**`
- `docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md`

- 所有证据只写在上述 `docs/engineering/evidence/PF-EXEC-BRIEF-01/` 下的普通文件，回执只写 `docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md`。不得写回执审计替身、旧证据目录、其他任务目录、`docs/kit/**` 或账本。
- 不修改任务包/任务书（它们是只读合同输入）；不另行改写合同放宽判据。禁止符号链接、改名、删除、额外依赖、全局配置与网络/模型/凭据/外部状态。
- **停止点**：基线不是派工 S、工作树/路径/权限不明、摘要/身份/角色路径验证失败、需要越界或联网、需要真实模型调用或未获批准预算、遇到时间硬停或证据不可得时，立即停报 lead。不猜、不绕过、不伪造证据，也不把未验证写成通过。

**Non-goals（不作为本次可交付或验收承诺）**

- 不接 `src/cli.ts`、dispatch/run/brief/check-return；不改现有作者校验、任务解析、规则或已有工具行为。
- 不生成或启动真实模型调用，不读写凭据，不进入网络，不执行预算扣费；仅做运行时事实记录和输出合同。
- 不自动签发任务、不替代 lead 审签/独立审计/gate，不修改冻结的 task/book/setup 提交。
- 不修改 docs/DESIGN.md、AGENTS.md、skills 或 docs/kit；对外文档和四入口接线留给独立后续任务。

**Red lines（任一条命中即停）**

- 仅修改 allowed_paths 内文件；task/book 是只读输入，不得改写以凑摘要。
- 不跳过摘要/角色/运行时校验；不得用旧 planning-only 摘要冒充联合权威，不得把人工补充当作覆盖原文的授权。
- 不得调用网络、模型、凭据、安装依赖或读取环境默认预算；遇到无法验证的运行时/权限条件就报错停，不猜。
- 不得更改 `src/cli.ts`、既有规则、旧任务/回执/证据或 `.flow.json`；不直接 push、不 gate。

## 3. Acceptance criteria（逐条验收；不摘要删条）

### C1

`src/core/exec-contract.ts` 暴露纯函数式编译/检查核心，`src/tools/exec-contract.ts` 是只使用 Node 内置模块的独立可执行入口：`node src/tools/exec-contract.ts compile --task=<task.json> --book=<book.md> --runtime=<runtime.json> [--supplement=<file>] --out=<file> --json`；`node src/tools/exec-contract.ts check --task=<task.json> --book=<book.md> --runtime=<runtime.json> --contract=<file> [--supplement=<file>] --json`。成功 exit 0，JSON 含 `ok:true` 与 `contractSha256`；语义/绑定/漂移/篡改 findings 为 exit 1 且 `ok:false`；用法或文件 IO 错误 exit 2（不抛未处理堆栈）。compile 先验证后以原子写落完整合同，无明确 `--force` 时拒绝覆盖已有 out，失败不写半成品。相同输入重编译字节完全一致，不含时间、随机数或环境路径泄漏。

证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C1.md`

### C2

编译结果是一个唯一执行合同且不摘要删条件：合同按固定顺序包含任务 id/plan_version/role/owner/reviewer/risk、冻结包与书原字节 SHA-256 与完整性范围、全部 criteria 的 ID 与完整 statement/evidence 原文、allowed_paths/forbidden_paths、non_goals、red_lines、self_check、experience 记录、doc_impact 原文、output_schema 所需 sections/receipt/status_values、delivery/回执义务与停止规则。用不同的唯一哨兵串放入每个 criteria、路径与至少一个 non_goal/red_line/experience/doc_impact 字段，断言逐个出现在合同对应内容中，不能只输出合并摘要。没有条目可无故缺失或被缩写；完整说明同来源时完整版与产物可逐字节复算。证据 `docs/engineering/evidence/PF-EXEC-BRIEF-01/C1.md`。

证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C1.md`

### C3

来源完整性、身份与占位预检可机检。用 `canonicalAuthoringTaskBookDigest` 验证当前联合摘要，`content_sha256` 不匹配时 `AUTHORING_DIGEST_MISMATCH`；仅 `canonicalPlanningPackageDigest` 匹配时仍拒绝静默当成联合权威，必须给出明确 `LEGACY_PLANNING_DIGEST` 警告并在合同标明旧 scope（或保守拒绝并说明，行为须由测试锁定）。书 frontmatter/title/required_reading 中任务身份与包 id 不一致报 `BOOK_ID_MISMATCH`；`output_ref` 必须满足现有 authoring 绑定（session/任务 id/v{plan_version}）且不沿用旧任务身份。包或书留下未展开的双花括号占位时报 `UNRESOLVED_PLACEHOLDER`。复用当前 `validateTaskPackageRoleContract` 或等价只读校验捕获角色/路径不匹配（只读角色写源码、其他任务证据目录等），失败报 `ROLE_PATH_MISMATCH` 并 exit 1；不能只把原文字串复制进输出就宣称验证通过。证据 `docs/engineering/evidence/PF-EXEC-BRIEF-01/C2.md`（含各类拒绝输入和实际 JSON）。

证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C2.md`

### C4

运行时事实必须显式且核真：runtime JSON 至少含 `schemaVersion:1`、`taskId`、`planVersion`、`dispatchId`、`role`、`workdir`、`sourceHead`、`sourceTree`、`baseline`、`budget:{approvedMinutes,approvedExtensionMinutes,approvalRef}`。编译器在 workdir 调真实 git 只读核当前 HEAD/tree/branch/工作树是否干净；`taskId/planVersion/role` 与任务一致，`sourceHead/sourceTree` 等于任务 `repo.head/tree`，sourceHead 是实际 HEAD 的祖先，baseline 是实际 HEAD 的祖先且可解析，clean 必须为真；不满足报 `RUNTIME_DRIFT` 或 `RUNTIME_IDENTITY_MISMATCH`，不得用旧 HEAD 或口头运行时值假造通过。预算字段只是被记录的事实，不授予调用权限，不从环境偷读默认额度。合同逐项输出上述运行时事实和实际 HEAD/tree/branch。测试用临时 git 仓和真实 git 命令覆盖一致、source 不是祖先、HEAD 在 source 前、dirty、预算 approvalRef 为空等反例。证据 `docs/engineering/evidence/PF-EXEC-BRIEF-01/C3.md`。

证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C3.md`

### C5

人工补充不得覆盖或删条件：`--supplement` 只作为独立、明显标注“人工补充（非冻结合同，不覆盖前文）”的附录附在完整核心合同之后，并在结果记录其原字节 SHA-256；若带 supplement 重编译，核心部分与此前无 supplement 的合同核心字节完全相同。`check` 必须从原始 task/book/runtime/supplement 重新编译并逐字节比对 `--contract`，发现任何核心/附录改写、漏带/多带 supplement 或路径替换报 `CONTRACT_DRIFT` exit 1，不靠合同自报摘要自证。用篡改合同内一条判据、改字节、只改附录、只改运行时输入测试都能拒绝；合法一致合同 exit 0。证据 `docs/engineering/evidence/PF-EXEC-BRIEF-01/C4.md`。

证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C4.md`

### C6

`tests/exec-contract.test.ts` 用 `node:test` 锁定以上全部行为，至少含过去真实失败的回归夹具：自写压缩提示漏 C1 时从原始包完整重编不得漏 C1、路径角色冲突被拒、书/包身份旧残留被拒、摘要篡改被拒、旧 planning-only 摘要不得冒充联合、未展开占位被拒、运行时 HEAD 偏移/脏树被拒、supplement 尝试删条件仍完整保留核心、check 抓合同/附录篡改。cwd=/Applications/My_everything/dsh/project-flow：`node --test tests/exec-contract.test.ts`、`npm run typecheck`、`npm run check`、`npm run docs:check` 均 exit 0，且测试数≥18；`git diff --check S` clean，`git diff --name-status --no-renames S` 只在 allowed_paths（新增普通文件/证据/回执）。cwd=`/Applications/My_everything/dsh/project-flow` 执行 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json --json` exit 0。全部离线、无新增依赖。证据 `docs/engineering/evidence/PF-EXEC-BRIEF-01/C5.md` 保存首红/后绿、完整命令、退出码、关键输出与最终范围审计。

证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C5.md`

以上 C1–C6 与任务包 `criteria` 逐项对应；命令的 cwd 未另写时均为 `/Applications/My_everything/dsh/project-flow`。执行者须记录完整命令、退出码、关键输出与不可得/未验证项；不得以自报或摘要代替实测。

## 4. Document impact

- Note: 新增内部纯函数、独立工具与测试，不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档；对外帮助、接线与设计文档统一由后续四入口接线任务同步，因此本包没有必须更新的既有文档。

DOC-01 只检查任务包声明与回执变更清单的对应关系，不代替真实 diff、内容审核或验收。

## 5. 三源经验检索记录

2026-12-22 在 cwd=/Applications/My_everything/dsh/project-flow 运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --path=src/core --tag=纯函数 --limit=5 --json` 命中 OP-001、L-001、L-002；`--role=builder --tag=warning --limit=5 --json` 命中 OP-002、L-002；`--tag=校验 --limit=5 --json` 命中 OP-002、OP-006。operator 状态 ok（7 条），project 有 L-001/L-002；kit：unavailable（通用经验目录不存在，未检索，不称无匹配）。注入 L-001 与 OP-002，按用途拒绝其余；未新增经验、未写账本或 kit。

### 注入候选

- **L-001**（project; tag 纯函数）：跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
  - 采用理由：本任务日后会给 compile、check 和接线入口共用摘要/身份/运行时判定；核心只做一次，测试 lock 两命令对同一错误输入给出同一 reject，避免各入口各写一份漂移。
  - 来源：project ledger L-001；cwd=/Applications/My_everything/dsh/project-flow `node src/cli.ts lesson suggest --include-kit --role=builder --path=src/core --tag=纯函数 --limit=5 --json`（2026-12-22）
- **OP-002**（operator; tag warning）：新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
  - 采用理由：旧 planning-only 摘要被识别时应是显式 warning 而不冒充联合权威；本任务用 JSON diagnostics 和 stderr 契约锁定该提示，不悄悄影响其他消费者。
  - 来源：operator ledger OP-002；cwd=/Applications/My_everything/dsh/project-flow `node src/cli.ts lesson suggest --include-kit --role=builder --tag=warning --limit=5 --json`（2026-12-22）

### Rejected

- `OP-001` — 面向外部共享状态路径和写前脱敏；本任务是本地无状态合同编译器，无用户级共享状态合并。
- `L-002` — 该经验聚焦回执/warning 字段口径；回执结构与预检由独立的 PF-RECEIPT-HELPER-01 任务负责。
- `OP-006` — 文档影响声明交叉核对是本项目的通用原则，但本包只新增内部合同工具且 doc_impact 用 note 解释无既有文档更新，不改造文档核对逻辑。

- 作者未新增经验；执行者在回执 `## 本次发现` 按六字段记录真实新发现，无则写“无新增”。

## 6. 施工自检、交付与回执

以下为执行者须实跑并在回执“验证证据”和对应证据文件记录的命令（cwd=`/Applications/My_everything/dsh/project-flow`）。`PF_SETUP_OID` 必须是派工记录的完整 S，不是 H、`main` 或提交后的动态 HEAD。命令失败即保留原始输出并报 lead，不删断言或改合同迎合通过。

```sh
node --test tests/exec-contract.test.ts
npm run typecheck
npm run check
npm run docs:check
node src/cli.ts task validate --task=docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json --json
git diff --check "${PF_SETUP_OID:?}"
git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"
git status --short
```

- 派单预算（估计，不是真实模型消费授权）：有效 120 分钟，延期 60 分钟，置信度 medium；新增一个纯核心、独立 CLI、临时 git/runtime 夹具与大量正反测试；不接现有入口、不改已有源码，但边界校验与篡改复算需独立测试。。`calls` / `tokens` 未作真实调用预算承诺；本包不批准真实模型或联网花费。
- `delivery`：`requireCommit=true`、`checkReturn=true`、`base=HEAD`。仅按 lead 派工已明确授予的本地提交权限完成受测提交 D 和回执；不 push、不 gate。若未给本地提交授权就停报 lead，不自行改写合同。

### 回执格式

回执路径固定为 `docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md` (`format: delivery_receipt`；允许 status：READY_FOR_REVIEW、DONE_WITH_UNVERIFIED、BLOCKED)。YAML frontmatter 至少含：`title`、`doc_type: delivery_receipt`、`status`、`owner`、`last_verified`、`verified_against`（受测提交 D 的完整 OID）；`owner` 是实际 builder。正文按任务包 `output_schema.sections` 的顺序恰写下列十个二级标题：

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

- `authoring.seat` = Astra；`authoring.output_ref` = `astra-01/PF-EXEC-BRIEF-01/v1`；`authoring.content_sha256` 见 frontmatter；无 waiver。该值由当前 `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 对包 JSON 与本任务书（去除此哈希行/字段后按该函数规则）联合计算；不是旧的 `canonicalPlanningPackageDigest`。作者稿在 `.scratch/next-phase-20261222/astra/`，lead 复核后按正式 setup 落位。
- 只读自检入口：`node src/cli.ts task validate --task=<task.json> --json`（exit 0、无 error）；brief 渲染校验可用临时 scratch 路径，不能改原包/书。执行前按 `required_reading` 核当前实现与命令帮助，避免以起草时事实替代实际 S 中事实。

---
作者观察日期：2026-12-22（Asia/Shanghai）。作者稿哈希由 Astra 在写完后单独列入同目录 README.md。
