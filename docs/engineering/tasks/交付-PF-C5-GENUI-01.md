---
title: "交付记录 · PF-C5-GENUI-01 · 原生 GenUI 只读文档与静态示例片"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder（c5-genui-builder）
last_verified: 2026-12-20
verified_against: "0d6aafded6eda91025a7dd2a593cbcc620b89162 + 未提交工作区（R2 返修后）"
---

# 交付记录 · PF-C5-GENUI-01

## 一句话结果

READY_FOR_REVIEW：在隔离仓基线 `S=0d6aafded6eda91025a7dd2a593cbcc620b89162` 上完成原生 GenUI 只读文档与两段自包含合成 `dsh-ui` 示例，并按 lead R2 授权在同一 attempt01 内返修 P1-1、P1-2、P2-1：新增 `synthetic-a`/`synthetic-b` 显式目标锚点并把 §5.4 的非空 `batch` 改为随卡片行条件携带（未携带省略、不猜造）。专项 7/7、投影核回归 39/39、typecheck 0、`check-return --base=S` 见「验证证据」。未 commit/push/gate/merge，未写 GEN 文件；只交 builder 自检，不声称 ACCEPTED。

## 变更文件

- `skills/project-flow/observatory/SKILL.md`
- `skills/project-flow/observatory/card-format.md`
- `tests/c5-genui-panel.test.ts`
- `docs/engineering/evidence/PF-C5-GENUI-01/mapping.md`
- `docs/engineering/evidence/PF-C5-GENUI-01/cases.md`
- `docs/engineering/evidence/PF-C5-GENUI-01/manifest.json`
- `docs/engineering/tasks/交付-PF-C5-GENUI-01.md`

## 逐条判据结论

- **C1 — 通过（文档静态面，R2 返修后）**：`skills/project-flow/observatory/SKILL.md`（13042 B，SHA-256 `bd1d7f437e9ead389b8db853a4fac8bb80cd8611f5db846e21945c0919141dad`，157 行）保留 §1–§4，追加 §5（89–157 行）：原生 GenUI panel 入口、`render_ui` 的 `spec` 对象与正文 `dsh-ui` 围栏同一对象、顶层 `panel:true` 整面替换且不追加、省略 `append`、处理后以 `panel:true` 围栏回复，宿主 200 节点/200 次追加上限与 PF 扫描覆盖无关；写明约定限已观察 dsh-genui 0.18.2 环境；点按钮由宿主把 `[genui-action]` 作为用户消息交回模型，可能推理、外发与费用、可能丢失，不是本地直读；六类刷新/详情事件按任务书表格逐行写入，未知/歧义/错上下文/重开筛选失败时零读、不重试，仅匹配当前授权上下文的显式 `refresh-pf-status` 一次同根重读。§5.4（138–155 行）按 lead 合同澄清与 §2（34–41 行）、真实可选参数改写：`project_id` 与非空、非空串 `batch`「only when the card row carries them」；未携带/未知的 `batch` 省略、不猜造；不作无条件前置；携带上下文完整一致时仅调用一次 `flow_document_body`；detail 的 retained、stale、git 历史、metadata-only evidence、惰性文本与 `verifiedAgainst` 分离保留。`card-format.md`（13843 B，SHA-256 `4c79192151d778f59affdfb470b9df3fa2f0c6ee095805be5b6017b91ebaec72`，277 行）保留 §1–§4，追加 55–277 行：`<a id="genui-panel"></a>`（56 行）、A 前 `<a id="synthetic-a"></a>`（89 行）、B 前 `<a id="synthetic-b"></a>`（184 行）；两个合成示例标题在 90/185 行，各一个完整无占位符 `dsh-ui` JSON 围栏（顶层仅 `title`/`panel`/`items`，`panel` 严格 `true`，19 组件：text 16 / callout 2 / button 1，唯一按钮 `{"type":"button","label":"刷新 PF 状态","action":"refresh-pf-status"}` 且只含三键），按钮前一项标明整面替换不追加，紧邻按钮后的 callout 显示费用提示原句「点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。」并说明 `[genui-action]` 经宿主作用户消息、可能外发/推理/丢失；示例内无路径、外链、脚本或隐式写操作。SKILL 中四处指向 `card-format.md#synthetic-a`/`#synthetic-b` 的链接（112–113、157 行中的两条）现有真实目标锚点；测试实际断言目标存在且紧邻对应标题（详见验证证据）。修前缺口、修后行号与 C1 走查结论见 `mapping.md`。
- **C2 — 通过**：`tests/c5-genui-panel.test.ts`（39162 B，SHA-256 `f456fc4796d6170cd4557be9263f3c9b15e4f3fe6c62ce6aeb730f9420b74b80`，702 行）用 `node:test`+`node:assert/strict` 直接导入 `../src/core/project-status.ts` 的 `buildProjectStatus`/`computeSnapshotId`/`deriveProjectId`/`deriveWorktreeId`，测试内独立构造最小内存 `ScanInput`（虚构根 `/synthetic-roots/pf-genui-panel`、虚构项目 `synth-observatory`、完整合成 HEAD、固定时间、无 `batch_id` 的扁平任务；不导入其它测试、不读历史 tmp/安装目录/实盘数据、不模拟宿主点击）。A：计划 known 1、交付 known 0、接受 partial 0 带原因、批次与运行 unknown 各有原因、`diagnostics=[ledger-missing × 1]`；A′ 仅改 `asOf`：快照 ID 不变而卡片被 `as-of`/`asOf` 拒绝；B：同项目再加一条无批次任务、改 HEAD 与时间、`truncated=true`、加合成 `scan-doc-cap × 3` 诊断而任务目录仍完整 → 计划 known 2、截尾与 `nextCursor=null` 并列、快照 ID 变为 `05dfad7c5ec99c1d`。测试按小节从 Markdown 读取实际围栏，使用**本测试文件内模块私有 helper** `validateCardSpec(raw, env)`（第 288–421 行；不导出）逐标签/位置与真实投影 envelope 比对，检查顶层白名单、组件白名单与类型、非空文案、唯一按钮与动作、替换标记、邻近费用提示全等、禁止内容/禁用说法、每项事实状态/值/原因、诊断码×数量×原因与范围声明。
- **C3 — 通过**：确定性——同输入两次 `buildProjectStatus` 深相等，`computeSnapshotId` 与输出 `snapshotId` 一致；A′ 只变 `asOf`/`observedAt` 而 ID 同 A；B ID 与内容变。六个可区分反例（各在通过基线的独立内存副本上只改一处，不回写文档）：翻错 HEAD 末位→`head-prefix`/`HEAD 前八位`；运行 unknown 写成 known 0→`fact-state`/`运行`；删接受 partial 原因→`partial-reason`/`阶段 unassigned 接受`；顶层加 `append:true`→`append-present`/`append`；按钮动作改 `refresh-directly`→`button-action`/`button(action)`；删按钮后费用提示→`fee-notice`/`items[18]`。混合/时间：A 卡对 A′ 与 B 信封→`as-of`/`asOf`；B 卡混 A 快照 ID→`snapshot-id`/`snapshotId`；B 卡混 A 计划值→`fact-value`/`阶段 unassigned 计划`。全部以 `expectCardError` 精确断言 code 与 field，无反例被笼统捕获吞掉。R2 增加两类静态区分：缺 `synthetic-a` 锚点命中 C1-docs 锚点断言（R2 首红）；R1 §5.4 的无条件 batch 措辞命中新 C1-docs 条件断言（R2 首红）；修复后转绿。这些断言只证明静态 spec/文案/锚点/投影对应，不证明真实点击、驻留、原位更新或模型副作用。
- **C4 — 通过（自检面，待 lead 独立复核）**：`manifest.json`（7748 B，SHA-256 `89d021f7865c266b79d85ea968d9cc852658a62288e607f97e6287f11f85d680`）仅列脱敏原件（S 上两份文档原件、任务包、任务书）和被检查的两份文档及新测试，逐项记相对路径、字节、SHA-256、行数、来源、actor、采集时间、目标版本与判据，不自引、不列 mapping/cases/回执；两段围栏的锚点/标题/开闭栏/JSON 行号、0-based 半开 UTF-8 字节范围与 JSON 摘要见 `manifest.json.fences` 与 `cases.md`。`cases.md`（26500 B，SHA-256 `25fc6c204aa46d9873c7dbd08d242f6bf61c0b778a0e214d5d47cc9ff826c584`，147 行）记录环境版本、合成输入、R1 与 R2 的命令/退出码/通过数、真实红转绿读数、围栏字节位置、反例与未验清单。`mapping.md`（15047 B，SHA-256 `46eda2a21912657f86d142b747047d8396ae3159f428833ee21a406c11f3b4a5`，73 行）附 R2 更新后的 C1 走查与 OP-006 两行对账（`doc_impact.update` 原路径 ↔ 实际 S 差异路径与行号 ↔ 本回执变更文件原路径）。`check-return --base=S` 结果见下节。

## 验证证据

**R2 授权与返修范围**：lead 独立终审 R1 为 CHANGES_REQUESTED（P1-1、P1-2；P2-1/P2-2/P2-3），R2 仅在同一 attempt01 的 `impl/repo` 内改同组 allowed_paths；R1 冻结候选 `candidate-r1`、R1 日志、主仓与工具均未改。P2-2 的 M1/M2 缺失原日志保持如实披露、不伪造；P2-3 按澄清保留回执自列与 CR-12 结构性 warning、不改检查器、不称零警告。

**真实红转绿（R2 新日志，独立于 R1 日志）**

- R2 首红：在测试与两份文档仍为 R1 版本时，先加入目标锚点断言与条件 batch 测试，`impl/env/pf-env node --test tests/c5-genui-panel.test.ts` → **exit 1**，tests 7 / pass 5 / fail 2 / skipped 0；失败 1 为第一条 C1-docs 报 `card-format.md must define the synthetic-a target anchor`，失败 2 为新 C1-docs 报 `§5.4 must make project_id and batch conditional on the card row carrying them`。日志 `impl/logs/c5-genui-r2-first-red.log`，2834 B，SHA-256 `dac0d8f823df6cf4d822bf06339640061a6b8e6bdca4aba3092ee90f1cdef34e`。
- R2 中间红：加入两处 `<a id>` 并首次改写 §5.4 后同命令 → **exit 1**，tests 7 / pass 6 / fail 1；新 C1-docs 报 `§5.4 must say an absent/unknown batch is omitted and never fabricated or guessed`，因该句在 `skills/project-flow/observatory/SKILL.md` 第 145 行前被换行拆开。修：把该整句并到第 145 行同一行（语义不变）后重跑；原失败输出先复制到 `impl/logs/c5-genui-r2-mid-red.log`（1891 B，SHA-256 `caf0d668f7aed2291597aa150abbc50887faa667d071249179182a8d0b9b40d7`）再重跑，未伪造。
- R2 专项绿：`impl/env/pf-env node --test tests/c5-genui-panel.test.ts` → **exit 0**，tests 7 / suites 0 / pass 7 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration 133.188541 ms（✔ C2-A、C2-B、C3-determinism、C3-counterexamples、C3-mixing、C1-docs 互链/锚点、C1-docs §5.4 条件 batch）。日志 `impl/logs/c5-genui-r2-test.log`，926 B，SHA-256 `fb0904fec49a1f471f6ff472a84db705e7df9db9b3e73a91958d5720934b0502`。
- R2 投影核回归：`impl/env/pf-env node --test tests/project-status-core.test.ts` → **exit 0**，tests 39 / suites 0 / pass 39 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration 156.208833 ms。日志 `impl/logs/c5-genui-r2-project-status-core.log`，4066 B，SHA-256 `0118699f1ae2ee8a7ef973b15a6766be508d0c188d2b75bc8d51da734686e7b9`。
- R2 类型检查：`impl/env/pf-env npm run typecheck`（`tsc --noEmit`）→ **exit 0**，无诊断。日志 `impl/logs/c5-genui-r2-typecheck.log`，48 B，SHA-256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`。
- R2 差异格式/路径：`impl/env/pf-env git diff --check S` → **exit 0**，无输出（`impl/logs/c5-genui-r2-diff-check.log`，0 B，SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`）；`git diff --name-only S` → **exit 0**，仅 `skills/project-flow/observatory/SKILL.md` 与 `skills/project-flow/observatory/card-format.md`（`impl/logs/c5-genui-r2-diff-names.log`，88 B，SHA-256 `309bb1739949c4fcb3b71e8e00bd0a076dc42bf0fde71e8a8672a84d0db8ba02`）。
- R2 围栏/锚点读数：`impl/runs/r2-metrics.mjs` 经 wrapper 只读计算（`impl/runs/r2-metrics.json`，5526 B，SHA-256 `95e011fbda359ca1a2788783a85343e3d9d4583f76e670e554eefd673a58a59a`）：A 锚点 89/标题 90、开闭栏 94/180、JSON 行 95–179、字节 `[7151, 9821)`、2670 B、SHA-256 `f81480244ad7bf4c863f42a7357de4a35c676bce0161536e5b2e957b8bb85e7c`、snapshotId `184e8441e23a52be`；B 锚点 184/标题 185、开闭栏 189/275、JSON 行 190–274、字节 `[10743, 13576)`、2833 B、SHA-256 `d3a69101a92f349d8566f2429f2bc4062c8cd128b95d24d9932b73f5f214572b`、snapshotId `05dfad7c5ec99c1d`；两段 JSON 字节/哈希未变，各 19 组件、严格顶层三键。锚点统计：`SKILL.md` 124/138 行、`card-format.md` 56/89/184 行。
- R2 未跟踪清单（更新证据前运行）：`impl/env/pf-env git ls-files --others --exclude-standard` → **exit 0**，5 项（`tests/c5-genui-panel.test.ts`、evidence 三件、回执；日志 `impl/logs/c5-genui-r2-untracked.log`，254 B，SHA-256 `fdbcd36abd46a9b2d2d2d622f0936966e2099bf72c881ea6637cdf2a23d597ee`）。
- R2 check-return（`--base=S`，经 wrapper）：`impl/env/pf-env node src/cli.ts check-return --task=docs/engineering/tasks/PF-C5-GENUI-01.task.json --receipt=docs/engineering/tasks/交付-PF-C5-GENUI-01.md --base=0d6aafded6eda91025a7dd2a593cbcc620b89162 --json` → **exit 0**，`ok:true`，`summary {errors:0,warnings:1}`；唯一 finding 为 CR-12 warning「declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-C5-GENUI-01.md`」（回执自身；`src/commands/check-return.ts` 的 `readActualChangedPaths` 过滤回执，任务要求自列，lead 在 R2 澄清书面接受为例外，保留声明、不删不改工具、不称零警告）。stderr 为空。日志 `impl/logs/c5-genui-r2-check-return.log`（412 B，SHA-256 `9c744815ad19d648780ea844857d5f8ac4d1d0dd59480d974d8b17fd6319da3f`）。
- R2 终检（最终写入后）：撤销文件不存在（`test ! -e .../lead/REVOCATION-PF-C5-GENUI-01-attempt01.md` → REVOKE_OK）；`git status --porcelain -uall` 仅 2 个已跟踪修改（`skills/project-flow/observatory/SKILL.md`、`skills/project-flow/observatory/card-format.md`）与 5 个未跟踪新增（`tests/c5-genui-panel.test.ts`、`docs/engineering/evidence/PF-C5-GENUI-01/{mapping.md,cases.md,manifest.json}`、`docs/engineering/tasks/交付-PF-C5-GENUI-01.md`）；`git ls-files --others --exclude-standard` 仅上述 5 件；`git diff --name-only S` 仅两文档；`git diff --cached --name-only` 为空（无 stage）；HEAD 仍 `0d6aafded6eda91025a7dd2a593cbcc620b89162`（tree `6fd69bad7e6d2244d32029a01d177f429e2af528`），无 commit/stage，无越界文件，GEN 文件不存在；`git diff --check S` 已 exit 0。回执最终字节/SHA 见交回 lead 的消息（文件无法自引自身哈希，不写入本文）。

**历史 R1 读数（日志保留未覆盖；详见 `cases.md` §5.1）**

- R1 首红 exit 1，tests 6 / pass 0 / fail 6，日志 `impl/logs/c5-genui-first-red.log` 7393 B / SHA-256 `faf769bea9f6daf049e2f75ab16083e308d5bb0a9f453e6f180d5c4bb5e36697`。
- R1 中间红 M1（文档首版缺「用户消息」）与类型首败 M2（TS6133 与 9×TS2345）原日志被绿跑覆盖，读数来自当时输出，未伪造/重建；R1 最终专项 6/6 日志 `impl/logs/c5-genui-test.log`（805 B / `d4b819b9e0340a56e14524600e3882cc3c60cee5bae5b5980dcfd04af42ef97c`）、投影核 `impl/logs/c5-genui-project-status-core.log`（4068 B / `f2db153e3f8a7d1958cc68eee5720603bb2c2db739c743e873f144ee9db1aa17`）保留。
- 证据登记：`manifest.json` 7748 B / `89d021f7…`；`mapping.md` 15047 B / `46eda2a2…`；`cases.md` 26500 B / `25fc6c20…`（均为写入后 `wc -c`/`shasum -a 256` 实测，完整值见 C4 条）。

## 未验证

- 真实 dock 可见性与驻留、真实点击与消息送达、模型推理与费用、宿主兼容（0.18.2 以外）、原位更新、晚到响应、重开恢复、会话隔离、网络与外发、心跳及重试行为、冷启动（任务书 §C3/C4 清单）均未验证；测试与静态示例不充当这些行为的证据。
- R2 新增的锚点仅由静态测试检查目标 id 存在且紧邻标题；未在真实 Markdown/宿主渲染器打开链接，也未实际调用 `flow_document_body` 验证有无 `batch` 的请求形状；宿主侧的可选参数行为仅依据文档/真实工具定义与 lead 澄清，不在本片运行时验证。
- 未打开或操作真实 DSH 宿主、浏览器、profile、插件、安装目录或桥；未真实点击、未模拟宿主投递、未联网、未安装、未调用模型、未读真实项目/凭据；未跑整仓全量、`gate`、`evidence` CLI、commit/push/merge/发布；未做独立复核或验收（由 lead 另行安排）。
- 仅本机 macOS + Node v24.14.1 实测；其他 OS/Node 版本未验。R1 的 M1/M2 原日志缺失仍是可复算性限制，R2 不补造。

## 自决记录

- 决定：P1-1 采用在 A/B 标题前各加显式 `<a id="synthetic-a"></a>` / `<a id="synthetic-b"></a>`（89/184 行），不依赖 Markdown 自动 slug；理由：审计建议的最小真实目标，SKILL 既有四处链接不用改目标名；影响：card-format 行号/字节偏移后移，manifest/cases/mapping/回执全部重算，JSON 字节不变。
- 决定：P1-2 §5.4 采用「only when the card row carries them」「an absent `batch` (or unknown batch) is omitted, never fabricated or guessed」并把长句保留在第 145 行一行；理由：与 §2 第 34–41 行、真实工具可选参数与 lead 澄清一致，测试锁定关键条件短语并拒绝旧无条件措辞；影响：首次改写因换行拆句致 R2 中间红，合并行后转绿，过程保留在 `cases.md`。
- 决定：R2 新增独立断言（锚点存在且紧邻标题；§5.4 条件语义及拒绝旧短语），不在旧断言上只改字符串；理由：让 P1-1/P1-2 有真实可区分红转绿；影响：专项由 6 条增至 7 条。
- 决定：R2 所有日志用 `c5-genui-r2-*` 新名，R1 日志与冻结候选不动；中间红先复制留存再重跑；理由：满足“不得覆盖 R1 日志”且不丢失 R2 失败读数；影响：`cases.md` 同时记录 R1/R2 序列。
- 决定：`validateCardSpec` 形参用 `unknown` 并在入口做 `isRecord` 守卫；理由：strict/verbatim 类型检查要求先收窄 JSON 值；影响：测试类型安全且非法顶层以 `top-level`/`spec` 报告。
- 决定：费用提示校验同时断言 callout 文案与 `NOTICE_SENTENCE` 常量全等；理由：仅查子串不足以区分删改；影响：删除紧邻提示命中 `fee-notice`。
- 决定：A′ 与 A 的 `snapshotId` 相同仅因 `computeSnapshotId` 不计 `asOf`，但卡片 `asOf` 须与 envelope 一致；理由：任务书要求 A′ 用 A 示例验证观察时间不符；影响：A 卡对 A′ 与 B 均先命中 `as-of`/`asOf` 及「观察时间不符」消息。
- 决定：中间红 M1、类型首败 M2 与 R1 的 CR-05 首败日志按实保留，不伪造/重建；理由：只记录当时真实输出；影响：回执与 `cases.md` 已披露可复算性限制。
- 决定：无泛化新增经验，未写 GEN 文件、未改台账与 kit；理由：本次只采纳既有 OP-006；影响：回执不出现 GEN 路径字面量。
- 决定：保留回执在「变更文件」中的声明，不消除 CR-12 结构性警告；理由：`check-return` 的 `readActualChangedPaths` 过滤回执自身而任务要求回执列入，删除声明会违反交付格式，改工具/其它文件去美化警告被禁止；R2 澄清书面接受为例外；影响：`ok:true`、errors 0、唯一 warning 为回执自身 CR-12，如实记录供 lead 复核。

## 需要人工复核

- 独立复核、固定候选与最终验收由 lead 按角色另行安排；builder 只交 READY_FOR_REVIEW。请重点复核 R2 的 `synthetic-a`/`synthetic-b` 目标锚点与 C1-docs 目标断言、§5.4 条件 batch 语义（对照 §2、工具 schema 与 lead 澄清）、`card-format.md` 两示例与真实投影的逐字段对应；并确认 P2-2 日志缺失披露与 P2-3 CR-12 自列警告为例外。

## 需要决定

无

## 经验系统交付检查

- 采纳：OP-006 —— 在 `mapping.md` 用两行逐一交叉核对 `doc_impact.update` 原路径、实际 S 差异中对应路径与行号、本回执变更文件原路径（见 `mapping.md` OP-006 表）。
- 未采纳：OP-005（本片不改文档检查器、链接规则或章节检查）；OP-003（本片不安装 Git hooks、不处理 hooks 路径）；L-001（本片无跨入口共享或分别实现的规则，只新增一个自包含静态测试）。理由与任务包一致。
- 新增：无新增（无新经验、未写 GEN 文件、未改项目台账或 kit）。检索记录来自任务包 `experience`：operator ok 命中 OP-005/OP-006/OP-003，project 命中 L-001，kit unavailable 未检索，不记为无匹配。

## 本次发现

无新增经验。OP-006 的采纳和 OP-005/OP-003/L-001 的未采纳理由见上节；无新增台账、无 GEN 文件、未改 kit。
