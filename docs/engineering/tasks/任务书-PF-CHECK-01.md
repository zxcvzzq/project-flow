---
title: 任务书 · PF-CHECK-01 条款、反例与独立来源核验
doc_type: task
status: PREPARED
owner: builder-agy-hydrogen
last_verified: 2026-12-06
verified_against: d13e5e4b830f7f90397d881ffe626c2d326de941
---

# PF-CHECK-01 任务书

## 交付目标与席位

让 lead 能从一个获准条款追到被验提交上的具体观察、该检查的反例及独立确认，也能从失败报告定位究竟缺哪一项。交付入口是现有 `brief`、`dispatch`、`run` 和 `check-return`。

| 项目 | 约定 |
|---|---|
| 任务包 | `docs/engineering/tasks/PF-CHECK-01.task.json` |
| 仓库与起草基线 | `/Applications/My_everything/dsh/project-flow`，`d13e5e4b830f7f90397d881ffe626c2d326de941`，起草时工作树干净 |
| 决策与签发 | 负责人已冻结方案 A。Astra 起草，lead 复核、提交 setup 并签发。Astra 不参加本包后续审计 |
| 实现席 | `builder-agy-hydrogen`，角色 `builder`，`read_only=false`，风险和复核均为 L3 |
| 调度 | 首选 `agy-hydrogen-high`，失败依次退至 `codebuddy-hy4`、`codex-sol`、`dsh-deepseek`。2026-12-06 首次按 agy 派出时 runner 用非登录 shell，agy 报未登录；lead 复测确认登录 shell 下 agy 可用，已加 `scripts/executors/agy-login.sh` 包装器并改派 agy。codebuddy 在登录 shell 下仍报 401，需其自身 `/login` 刷新后再用。 |
| 独立评阅 | `dsh-audit` 在隔离副本执行取证，`grok-47-ro` 做只读文档复核。合同 reviewer 为 `lead`，负责逐项核对上述原件并签认。保留原件作者、执行会话及 lead 自己的确认身份 |
| 时间 | 主预算 360 分钟，延长额度 120 分钟。240 分钟时若仅完成 C1–C3，交阶段回执，由 lead 另开 `PF-CHECK-01B` 承接 C4–C5。记录 C6 已跑和未跑项，全包保持未完成 |
| 终端交件 | `requireCommit=true`，`checkReturn=false`，`delivery.base=HEAD`。前者要求交付提交；后两项让 runner 在开工时固定基线，并允许先交待审回执。最终 `check-return` 由 lead 强制执行 |

## 开工基线与必读材料

1. 依次读 `docs/engineering/plans/PF-CHECK-01-SCHEMA.md` 的 0.1、0.2 节和完整正文，计划 57 的 PF-CHECK-01 段，两份既有包 `PF-GATE-01A.task.json`、`PF-CONTRACT-01.task.json`，再读 `src/core/task-package.ts`、`src/core/receipt.ts`、`src/commands/check-return.ts`。冻结记录 0.2 对正文中旧封本要求具有优先级。
2. 当前共享 parser 会忽略未知顶层字段。它能读取本任务包的既有字段，**在 C1 实现前会忽略 `check_contract`**。现有 `parseCriteria` 会修剪 ID，正式包要验证原始值。现有 `receipt.ts` 提供章节和事实块解析；`check-return` 已有 CR、DOC、FACT 核验。CR-13 已用于“需要决定”。
3. 本包用冻结设计第 2 节表格与合法 JSON 示例的精确拼写。外层是 `check_contract`，内部是 `schemaVersion`、`planVersion`、`objectVersion`、`checkId`、`criterionId`、`evidenceMode`、`caseId`、`rejectIf`。顶层 `plan_version` 与内部 `planVersion` 均为 1。内部不接受蛇形别名，否则会破坏未知键校验。
4. lead 将任务包和本任务书一起提交到干净 setup，向 builder 及独审交付该提交的完整 SHA。签发时显式指定本任务包，并附已签任务书；当前自动生成的 brief 尚不能展示新合同。builder 开工时执行 `git rev-parse HEAD`、`git status --short`、`git show HEAD:docs/engineering/tasks/PF-CHECK-01.task.json`，核对签发记录。`repo.head` 是起草基线。最终 `--base` 必须传包含本包的获准 setup SHA。
5. 以下用 **S** 表示固定的 setup SHA，**D** 表示提交实现和全部仓内逐项证据后得到的交付 SHA。最终回执提交另有 SHA。每个角色在原始记录里填写实值。本批不设独立 ops，无本批封本、封本指针或批准引用。

## 验收条款与检查分母

九项均须向获准 setup 中的稳定 ID 对账。`standard` 同样占完成分母。

| 条款 | checkId | 干净对照 | 必须能识别的反证 |
|---|---|---|---|
| C1 | `INPUT-GUARD` | 合法合同能解析并按合同顺序生成 brief | `BAD-MODE`。非法枚举若进入 prompt、执行器或任一台账，即不满足 |
| C1 | `LEGACY-BYTES` | 同输入的旧版和新版 CLI 输出及退出码一致 | `LEGACY-EXTRA-FIELD`。给旧报告增加空字段也须被字节比较发现 |
| C2 | `RESULT-MAP` | 同一条款可有多个检查，按 ID 匹配 | `WRONG-CRITERION`。行数正确、条款错挂仍触发 CR-14 |
| C3 | `OBJECT-EVIDENCE` | 同一 blob 可承载分开寻址的 CONTROL 和合同反例 | `MISSING-NEGATIVE`。替换反例并重算文件 blob，CR-15 仍能发现语义缺失 |
| C3 | `REVIEW-RECORD` | 独立确认可定位正确对象、证据及反证 | `REVIEW-REJECTS`。原件否决、回执写通过，CR-16 必须拒绝 |
| C3 | `ATTEMPT-SCOPE` | 对全部实现尝试证明独立才给 `independent` | `FAILED-ANCESTOR`。间接继承失败 builder 的上下文，CR-17 给 `conflict` |
| C4 | `MATRIX-CALIBRATION` | 矩阵每个子场景有实况，六例校准可复算 | `FALSE-GREEN`。抽掉 B07 的内层结果后，文档独审应指出缺证 |
| C5 | `RECEIPT-CHAIN` | 独立原件齐备，D 后仅改回执，CLI 可返回 0 | `PENDING-ONLY`。阶段回执已提交，正式核验仍须退出 1 |
| C6 | `QUALITY-SCOPE` | 对照命令原始输出、S 到交付的 diff、设计文档段落 | `OMITTED-PATH`。清单漏项、越界或虚报计数即不能确认 |

## C1　合同输入和入口

- 在共享解析处区分“键缺省”和“键存在但值无效”。正式合同及其子对象拒绝未知键、`null`、数组代对象、错类型、空白必填值。`schemaVersion` 为整数 1，`planVersion` 为正安全整数，与存在的顶层计划版本和既有派单合同版本相等。合同 `objectVersion` 的唯一值为字符串 `facts.head`。
- `checks` 为保序非空数组。`checkId` 和反例 `caseId` 匹配 `^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$`，`checkId` 包内唯一，`CONTROL` 保留作正例。条款 ID 唯一且匹配 `^[A-Za-z0-9][A-Za-z0-9_-]*$`，原值无首尾空白，`statement` 非空；每条至少映射一个检查，每项只引用一个确切条款。不得静默修剪或折叠大小写。
- `criticality` 取 `critical|standard`；`evidenceMode` 取 `automated|manual|document`。每项须有可观察 `expected`、非空 `caseId/stimulus/rejectIf`、不同的 `owner/reviewer`，后者等于顶层 reviewer。已有派单合同时复用既有验证，关键自动项须引用已封探针，提供的探针 ID 均须可解引用。本包不需要 `probeId`，每个反例仍有具名输入及实际观察。
- 分别检验共享解析、brief、dispatch、普通 run、现有 managed 接受路径及 check-return。无效输入退出 2，诊断点名字段和可知的 ID。验明无 prompt、无 `--out`、无执行器调用、无 attempt、quota 或 managed 接受事件。managed 路径复用共享 parser，在允许的测试文件中调用公开入口验证。
- 对同一包的数据快照执行解析、呈现和派发。正式 brief 展示合同顺序、所属条款、预期、反例、证据模式及席位。旧包和仅有旧派单合同的包维持原输出形状、文本、诊断顺序及退出码，用相同 cwd、输入和确定性夹具做字节比较。

## C2　正式回执、基线和报告

- 正式核验从明确的 `--repo`、`--task` 和 `--base=S` 解析 S 上对应路径的任务包，与本次任务输入核对字节。缺少正式基线、任务路径不符、工作树改包或同时删合同和结果节，均退出 2。不要在 D 上重新派单来选取验收合同。
- 已提交回执须有唯一、完整二级标题 `## 交付事实` 和 `## 检查结果`，各含恰好一个闭合的 fenced `json` 块。测试缺节、重复节、多块、未闭合、坏 JSON、未知键和缺必填字段。旧回执沿用旧解析宽度。
- 结果根含 `schemaVersion:1`、`taskId`、`planVersion`、`objectVersion`、`results`。对象值必须为本仓对象格式的完整小写 commit OID，等于解析后的 `facts.head`。本批按 0.2 使用无封本形式，回执省略 `sealSha256`。对有既有派单合同的输入，必须核对真实 `sealSha256`，覆盖缺失和旧值重放。
- 每个 `checkId` 恰有一行，`criterionId` 必须匹配合同。`executed` 配 `pass|fail`，必填 `evidencePath/executedBy/reviewRef`；`planned|skipped|pending_review` 配 `unverified` 并给非空 `reason`，可附已有材料。错配、重复、未知、错挂或缺行走 CR-14，退出 1，逐项列 ID。未验证项同时写入 `## 未验证`。
- 保留 FACT-01..05 的责任和优先级。消费 FACT-02 核对的已提交回执字节；回执删节、工作树漂移、证据 blob 错误均保留既有 finding。跳过依赖无效输入的派生判定。正式包缺必需事实节不能静默走旧包成功路径。
- 仅正式包追加 `checkCoverage`。记录根绑定，`items[]` 按合同顺序列 `criterionId/checkId/state/outcome/evidencePath/executorRef/reviewerRef/independence/reasonCodes`；`attemptsConsidered[]` 保留任务、尝试键、角色、来源状态和失败原因。继续输出既有 `findings/summary/ok`。输入和命令级故障退出 2；正式核验有 error 退出 1；所有必需项满足且现有规则无 error 才退出 0。

## C3　逐项证据及独立性

**CR-15 核对实际执行。** 每个 `evidencePath` 为规范仓库相对普通文件路径，显式列在 `facts.evidence[]` 并带完整 Git blob OID。按 `D:path` 检查文件模式并读 blob。拒绝绝对路径、`..` 段、符号链接、非普通文件、仅在工作树存在的文件及摘要不符。共享证据文件时逐 `checkId/caseId` 匹配；一条观察不能重复抵两项。

自动证据使用 `{"schemaVersion":1,"observations":[...]}`。每行须含 `checkId/caseId/command/selector/state/expectedExit/actualExit/observed`。退出码为 0–255 整数，输出摘录能识别具名子项。正例 `caseId=CONTROL`；关键自动项另须有合同的具名反例。仅 `executed` 且观察满足预期才能支持通过。坏输入按预期返回 1 或 2 时，反例探针可以成功。父套件与内层命令分别命名，与 `facts.commands` 的同次调用一致。未执行记 `unverified`，执行后不满足记 `fail`，两者都阻断验收。

**CR-16 核对实际确认。** 每一模式都需要独立原件。人工项定位样本，文档项定位文档 blob 和章节或段落，自动项定位 CONTROL 及关键反例。每条独审行须有 `reviewRef/checkId/criterionId/caseId/actorRef/evidencePath/evidenceBlob/locator/observed/counterEvidence/decision`。`decision` 取 `confirm|reject|unverified`。核对 actor、合同席位、任务、对象、blob、具名检查和引用唯一性。空定位、套话、builder 自述、悬空引用不能支撑 `confirm`；观察到合同反证须否决。`executedBy` 指向实际执行尝试或人工会话，`reviewRef` 指向真实独立记录。lead 对自身签认负责，取证席保留各自身份。

**CR-17 核对所有可能的角色交叉。**

1. 调用 `readAgentRunRecords(repo, true)` 读取全量历史与 clone 对应的仓外台账，以 `(taskId,runId,attempt)` 寻址。关联主包、修复、重试及独审任务，纳入失败、换模型、换 profile 和未产生提交的尝试。对独立调度索引、来源清单、台账双向核对。失败尝试可证明冲突，不能证明成功执行。
2. 来源清单绑定 `schemaVersion/taskId/setupSha/planVersion/objectVersion/inventoryRef/closed`，有既有封本时另核其摘要。`relatedTaskIds`、`attempts`、`reviews`、`sources` 按冻结设计 §4.1 解引用。来源条目核对相对路径、真实路径边界、普通文件和原始字节 SHA-256。回执或 builder 可写目录不能自行指定信任根。对无封本分支，在 `docs/DESIGN.md` 写明 lead 如何从正常核验入口提供或定位负责人认可的独立材料，并用同一入口演练。实际来源不可用时给 `unverified` 和缺件；不得虚设保管人或默选仓内夹具。
3. 每个 `actorRef` 核对 `kind/taskId/role/seat/executor/principalRef/sessionRef/parentSessionRef/contextFrom/blindInputRef/sourceRef`。`flow-run` 再核 `runId/attempt`；模型会话核执行端的 `actualModel`，人工记录保留 `kind:human`。未知值与有来源证明的根会话分开。DSH 原生会话保留 `kind:session`。
4. 每个 reviewer 均与全部实施者比对。查实同一自然人、同一执行会话、祖先或后代关系、直接或传递继承实现上下文，给 `conflict`。来源缺失、环、断链、矛盾、范围未闭合、相关台账漏行或盲包不可查，给 `unverified`。两者均退出 1。匿名 `invalid` 计数无法限定影响时也待核；只有独立原件能证明坏行无关时才可单独 warning。
5. 优先异模型。同模型仅在两个实际会话可辨、非嵌套、没有传递实现上下文，且盲包与发放记录可查时允许 `independent`。不同别名、不同任务 ID 或不同 `runId` 单独均不足。共同派单 lead 或共享服务账号本身不能证明自审。PF-EFF-08 的四席异模型规则继续适用于原试点。

## C4　冻结矩阵与校准

每个分号分隔的变体均单独观察。以同一干净夹具为起点，每次只改变所列条件。关键拒绝分支和相应干净对照写成可执行测试。记录输入版本、测试选择器、内层命令、实际退出码、规则、ID 和输出摘录。仅命中前置错误的用例不能算目标规则已验证。

| ID | 输入变化 | 应观察到的结果 |
|---|---|---|
| B01 | C2 无任何检查 | 2，点名 C2 |
| B02 | 重复 checkId；重复正式 criterionId | 各 2，点名重复键 |
| B03 | 悬空 C9；在有既有派单合同的夹具中引用未列探针 | 各 2，点名引用 |
| B04 | 正文条款齐全，结果少一行 | 1，CR-14，列缺失 ID |
| B05 | 重复结果；未知结果；已知项挂错条款 | 各 1，CR-14 |
| B06 | 外层 suite 绿，关键观察缺失；关键行 skipped | 各 1，CR-15，未执行项 unverified |
| B07 | 只有 CONTROL；另有错误反例 ID | 各 1，CR-15 |
| B08 | 路径存在但没有本项观察；声明 blob 错误 | 分别为 1 / CR-15、1 / FACT-05 |
| B09 | 人工项只有 builder 自述 | 1，CR-16，unverified |
| B10 | 可定位的独审反证及 reject，回执仍写 pass | 1，CR-16 |
| B11 | 换 taskId、owner、profile 后复用实现会话自审 | 1，CR-17，conflict，列两次尝试 |
| B12 | reviewer 是首次失败 builder 的子会话；间接继承其实现上下文 | 各 1，CR-17，conflict |
| B13 | 已知重试漏行；同键冲突；只有模型别名；同模型无盲包来源 | 各 1，CR-17，unverified，列各自原因 |
| B14 | 重放另一对象；旧 planVersion；有既有派单合同的夹具重放旧摘要 | 各 1，CR-14 |
| B15 | 工作树同时删合同与结果节；仅从工作树删掉已提交回执的事实节 | 分别为 2 / setup 输入不符、1 / FACT-02 |
| B16 | criticality 拼错；evidenceMode 为 auto；人工项缺 rejectIf | 各 2，点名字段 |
| G01 | 合法历史包；仅有既有派单合同的合法历史包 | 各 0，旧输出逐字一致 |
| G02 | 一条款两检查、同文件不同观察，关键反例内层 1、干净对照 0 | 0，两行可分别追查 |
| G03 | 同实际模型，有可辨的新会话、无嵌套或实现上下文继承、盲包与确认齐备 | 0，independent |
| G04 | 独立人工复核文档 blob、段落与反证 | 0，document/independent |
| G05 | 首次 quota 失败后换席，所有尝试来源闭合 | 0，失败尝试仍列入对照 |
| G06 | DSH 独审仅有原生会话、独立调度索引和评阅原件 | 0，保留 kind:session |

PF-EFF-07 使用原 `tests/fixtures/pf-eff-calibration/cases/`、`manifest.json`、`score.mjs`。CAL-02 复核声明与输出冲突，CAL-04 复核路径越界，CAL-06 复核未验却宣称完成，CAL-01/03/05 检查误报。builder 在矩阵中注明校准材料版本和可复算结果。需独立重读时，由 lead 打乱、去标签后只发盲包，先收齐并固化六项判断，再在评分侧运行以下命令；`PF_CAL_FINDINGS` 取该次实际判断文件的绝对路径。

    node tests/fixtures/pf-eff-calibration/score.mjs --findings="$PF_CAL_FINDINGS" --pretty

保留六项结果和 FP、FN 原数；scorer 退出 0 表示全匹配，1 表示有错判，2 表示输入无效。历史重放标注“历史重放”，实现夹具标注“合成”。不得将本任务书中含判据的矩阵或历史裁决送入校准盲审。

## C5　两阶段交件与最终核验

1. **实现阶段。** builder 从 S 开工，在允许路径内实现、测试，将仓内原始观察和证据提交为 D。D 确定后读取实际 SHA 与 blob，提交 `交付-PF-CHECK-01.md` 阶段版。这样回执能引用 D，无需让文件预知包含自己的提交 SHA。阶段回执列齐九项；尚待独立确认的项写 `pending_review/unverified` 和具体原因，同步列入 `## 未验证`，使用 `READY_FOR_REVIEW` 或与实况相符的未完成状态。runner 在本次运行结束时才落 attempt，故本包显式 `delivery.checkReturn=false`。
2. **独立评阅。** `dsh-audit` 在独立副本复跑，`grok-47-ro` 核对文档证据与反证。两席均从批准的合同、被验对象及各自获准材料起步。原件进入独立审计树或负责人认可且 builder 无写权的位置。lead 核实来源、尝试全集、逐项结论与 D 的绑定。缺件保留 `unverified`，明确自审记 `conflict`。本任务书没有预授任何独审结论。
3. **仅回执收口。** 独审后由 lead 依据原件组织并签署仅改本包回执的后续提交。保持 `facts.head=D`、`facts.base=S` 和回执 owner 的实施者身份。把真实 `executedBy/reviewRef` 汇入对应行。否决项保留失败；需修实现时形成新的 D，重新取证。D 后若混入代码、审计任务包、审计报告或仓内证据变更，不能沿用旧 D。
4. **最终核验。** lead 在干净交付树执行下列命令。`PF_SETUP_SHA` 和 `PF_DELIVERY_SHA` 分别取自签发记录和交付记录。保存命令原始输出、退出码及绑定到本次最终回执的 Git blob，原件置于交付树之外。

       git diff --name-only "$PF_DELIVERY_SHA" HEAD
       git rev-parse HEAD:docs/engineering/tasks/交付-PF-CHECK-01.md
       node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/PF-CHECK-01.task.json --receipt=docs/engineering/tasks/交付-PF-CHECK-01.md --base="$PF_SETUP_SHA" --json

   第一条只应列出本包回执。最终通过须为退出 0、`summary.errors=0`、九项均逐项完成且独立来源成立。任一条件不足，lead 保留原始 finding，不签完成。最终命令输出无需回写已经核验的回执。

5. 用临时 Git 仓库与临时 `FLOW_HOME` 演练上述流程，分别测“阶段回执退出 1”“无有效独审仍退出 1”“只改回执且独审齐备退出 0”“D 后夹带其他文件触发 FACT-03”。演练的 actor、来源和台账均明确标为夹具。真实 runner 自行记账，DSH 或人工记录走原生来源，不手工补造外部 attempt。

## C6　验证命令与零副作用探针

在授权施工副本根目录、Node 24 或以上运行。先记录失败的具名测试，再记录相同输入在实现后的输出。以下两个定向命令均须执行；本基线没有 `tests/receipt.test.ts`，由本包建立该文件覆盖正式回执解析。

    node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts
    node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts
    npm run typecheck
    npm test
    npm run docs:check
    npm run check
    git diff --check
    git diff --check "$PF_SETUP_SHA"
    git diff --name-status "$PF_SETUP_SHA"
    git status --short

`npm test` 是全量入口。前一批审查记录约 1066 项，只供辨识运行规模。记录本次实际 `tests/pass/fail/cancelled/skipped/todo`、退出码和关键失败输出。若有重跑，保留首次输出、复跑命令及差异。提交前核对新增未跟踪文件，提交后复核 S 到交付的完整路径。`docs/DESIGN.md` 要在 `## 变更文件` 中逐字列出。

**BAD-MODE 负探针。** 以下片段用 `bash` 在施工副本根目录执行。它只在新建临时目录造坏包和本地模型配置。`dispatch` 与普通 `run` 都须报 `evidenceMode` 并退出 2。脚本额外检查两种台账位置、标准输出、`--out` 及执行器哨兵。保留打印的目录供取证。

    (
      set -eu
      pf_cli="$PWD/src/cli.ts"
      pf_pkg="$PWD/docs/engineering/tasks/PF-CHECK-01.task.json"
      pf_tmp="$(mktemp -d)"
      printf 'probe_dir=%s\n' "$pf_tmp"
      mkdir "$pf_tmp/repo" "$pf_tmp/flow-home"
      export FLOW_HOME="$pf_tmp/flow-home"
      cd "$pf_tmp/repo"
      git init -q
      node --input-type=module - "$pf_pkg" <<'JS'
    import fs from 'node:fs';
    const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    pkg.check_contract.checks[0].evidenceMode = 'auto';
    fs.writeFileSync('bad.task.json', JSON.stringify(pkg));
    const config = {
      schemaVersion: 1,
      executors: { local: { command: [
        process.execPath, '-e',
        "require('node:fs').writeFileSync('executor-started','started')"
      ] } },
      models: { probe: { executor: 'local', model: 'fixture' } },
      profiles: { probe: { prefer: ['probe'] } },
      retry: { maxAttempts: 1 }
    };
    fs.writeFileSync('models.json', JSON.stringify(config));
    JS
      probe() {
        local label="$1" rc=0
        shift
        node "$pf_cli" "$@" >"$pf_tmp/$label.stdout" 2>"$pf_tmp/$label.stderr" || rc=$?
        printf '%s exit=%s\n' "$label" "$rc"
        test "$rc" -eq 2
        grep -F 'evidenceMode' "$pf_tmp/$label.stderr"
        test ! -s "$pf_tmp/$label.stdout"
      }
      probe dispatch dispatch --task=bad.task.json --executor=codex --out="$pf_tmp/prompt.md"
      probe run run --dir=. --task=bad.task.json --models=models.json --profile=probe
      test ! -e "$pf_tmp/prompt.md"
      test ! -e executor-started
      test -z "$(find "$pf_tmp/repo" "$FLOW_HOME" \( -name agent-runs.jsonl -o -name quota.jsonl \) -print)"
      printf 'BAD-MODE: no prompt, output file, executor sentinel or runner ledger\n'
    )

在集成测试中另设合法对照，证明相同本地执行器能生成哨兵；在已有账本的夹具中比较前后字节，防止“文件一直存在”掩盖追加。managed 接受路径使用单独临时 journal，断言坏输入未产生 `job_submitted` 或 `plan_frozen`。

## 写集与非目标

以任务包 `allowed_paths` 的精确文件和目录为施工白名单。`src/core/check-contract.ts` 负责纯合同与映射判定，`src/core/check-provenance.ts` 负责来源关系判定，命令层负责 Git、全量台账和原件 I/O。尽量复用既有 parser、FACT 核验及 `readAgentRunRecords`。

`docs/engineering/tasks/` 中本批的任务书由 lead 随 setup 落盘，builder 只写自己的回执。既有匹配器不支持“递归禁止再用例外放行”，因此机器写集仅列可写回执。其他任务、旧回执、旧批次证据及未列文件均在写集之外。冻结设计 `docs/engineering/plans/PF-CHECK-01-SCHEMA.md` 和整个计划目录只读。

本包不改 `gate.json`、`package.json`、`package-lock.json`、`src/cli.ts`、模型配置、runner 台账、既有校准材料或 KIE。PF-GATE-01B 负责正式运行授权、环境身份和凭据签发。本包不运行产品 gate、不推送、不接触生产。

## 回执与证据要求

- 回执固定为 `docs/engineering/tasks/交付-PF-CHECK-01.md`，采用六字段前言 `title/doc_type/status/owner/last_verified/verified_against`，`doc_type=delivery_receipt`，owner 为 `builder-agy-hydrogen`，`verified_against` 绑定 D。使用包内 `output_schema.sections` 的中文二级标题，限 40,000 中文字符。
- `## 逐条判据结论` 同时列 C1–C6 与九个 checkId。`## 变更文件` 用反引号逐一列路径，`facts.changedCount` 按既有规则排除回执本身。`## 验证证据` 写真实先红后绿的命令、退出码和关键输出，失败与待核都保留。
- `## 交付事实` 仅使用既有 `base/head/changedCount/commands/evidence`。在 D 提交 `docs/engineering/evidence/PF-CHECK-01/observations.json`、`matrix.md`、`quality.md` 和它们实际依赖的仓内证据。`facts.evidence` 至少包含三个条款证据文件，以及每个结果实际引用的路径和完整 blob。用 `git rev-parse "$PF_DELIVERY_SHA:$path"` 核实每一项；证据文件内无需嵌入包含自身的提交 SHA。
- `## 检查结果` 单独使用一个闭合 JSON 块。`## 未验证` 逐个列待审项、缺少的来源和可复核条件。`## 自决记录` 每行写决定、理由、影响。`## 需要人工复核` 写实际争议或“无”。`## 需要决定` 无事写“无”；有事按 `needs/blocking/question/options/recommendation/consequence` 六字段逐行填写。
- 卷宗中分清仓内 D 上的原始观察、D 之后获得的独审原件，以及 lead 对最终提交运行的核验报告。三者分别记录产生者、时间和对象，避免把最后一次命令的成功倒填为 builder 交件时已经独审。

## 经验

起草时已用 `lesson suggest --include-kit` 查操作者、项目和通用三源。合并前三项为 OP-006、L-001、L-002；通用库可读，条目未进入前三。采用候选 L-001 的落点是同一坏输入跨入口测试，L-002 的落点是共享严格解析与正反对照。OP-006 与现有文档声明机制重合，不另行实现。

回执 `## 经验系统交付检查` 逐条写采用及测试落点、未采用及理由、本次新增。`## 本次发现` 没有新增写“无新增”；有新增则每条用 `- 字段: 值` 分六行填写触发信号、一句话结论、证据、适用范围、失效条件、复核日期。只有确有通用发现时才写 `docs/engineering/experience/GEN-PF-CHECK-01.md`，重新表述并脱敏，作为提案交 lead 复核。