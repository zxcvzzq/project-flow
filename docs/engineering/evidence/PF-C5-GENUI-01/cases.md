# PF-C5-GENUI-01 证据读数 — 合成输入、首红、修后绿、反例与未验

- 任务：PF-C5-GENUI-01（角色 builder，隔离施工 `c5-genui-builder`，attempt01，单次不重试；R1 交付后经 lead 授权同 attempt01 返修 R2）；只交 READY_FOR_REVIEW，自检不是独立验收。
- 基线：`S=0d6aafded6eda91025a7dd2a593cbcc620b89162`（tree `6fd69bad7e6d2244d32029a01d177f429e2af528`，parent `9f6d4115b8590c4a48a2e91432fc452181b090d2`，branch `layout/pf-c5-genui-01-setup`），隔离仓 `impl/repo`；未 commit/push/gate/merge。
- 采集时间：R1 初版 2026-12-20T16:38:46Z；R2 返修 2026-12-20T16:51:38Z 起（UTC；R2 日志全部用 `c5-genui-r2-*` 新文件名，R1 日志未覆盖）。全部 node/npm/git 命令经 `impl/env/pf-env`（私有 HOME/FLOW_HOME/XDG/TMPDIR、清代理、TZ=UTC）；日志在 `impl/logs/`（`R/impl/logs/`，仓外），辅助读数在 `impl/runs/`。
- 关联：C1 走查与 OP-006 对账见 `mapping.md`（15047 B，SHA-256 `46eda2a21912657f86d142b747047d8396ae3159f428833ee21a406c11f3b4a5`）；脱敏原件/修后文档/新测试的字节与摘要见 `manifest.json`（7748 B，SHA-256 `89d021f7865c266b79d85ea968d9cc852658a62288e607f97e6287f11f85d680`）。
- R2 触发与依据：lead 独立终审 R1 = CHANGES_REQUESTED（P1-1 示例链接缺 `synthetic-a/b` 目标锚点且测试未验目标；P1-2 §5.4 把非空 `batch` 写成无条件前置；P2-1 回执误称 `validateCardSpec` 导出/行号；P2-2 M1/M2 缺原日志已披露；P2-3 CR-12 自列警告 lead 书面接受）；按 R2 授权与合同澄清修复 P1/P2-1，P2-2 保持披露不重建，P2-3 保留声明不消警告。

## 1. 环境与版本（`c5-genui-versions.log`，R1）

| 项 | 值 |
|---|---|
| Node | v24.14.1（原生 TS strip 直接运行 `.ts` 测试） |
| npm | 11.11.0 |
| git | git version 2.34.0 |
| 平台 | 本机 macOS（Darwin），隔离临时目录；未用真实项目/宿主/浏览器/安装目录数据 |
| wrapper | `impl/env/pf-env`（命令形如 `impl/env/pf-env node --test tests/c5-genui-panel.test.ts`，cwd=`impl/repo`） |
| typecheck 脚本 | `package.json` 的 `typecheck`: `tsc --noEmit`（strict、noUnusedLocals/Parameters、verbatimModuleSyntax、erasableSyntaxOnly） |
| 运行范围 | 仅专项 `tests/c5-genui-panel.test.ts`、回归 `tests/project-status-core.test.ts`、`npm run typecheck`；未跑整仓全量 |

## 2. 冻结合成输入（测试内独立构造最小内存 `ScanInput`；不读其他测试/历史运行目录/安装路径/实盘）

公共常量（`tests/c5-genui-panel.test.ts:33–46,67–96`；R2 只改 644 行后的 C1 区并在文件尾新增一条测试，常量与合成函数行号未变）：

| 常量 | 值 |
|---|---|
| `ROOT`（授权根） | `/synthetic-roots/pf-genui-panel`（虚构，仅 1 个） |
| `PROJECT_DIR` / `name` | `synth-observatory` |
| `config.project` | `synth-observatory`；`config.kit` = `/synthetic-kit` / `synthetic-v1`；`configError: null` |
| `projectId`（`deriveProjectId(0, PROJECT_DIR)`） | `prj-7ed7178f90` |
| `primaryWorktreeId` / `worktreeId`（`deriveWorktreeId`） | `wt-dd41d736` |
| worktree `path` / `relPath` / `ref` / `gitError` | `/synthetic-worktrees/synth-observatory` / `synth-observatory` / `refs/heads/synthetic-main` / `null` |
| `HEAD_A` | `1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d`（完整合成 HEAD） |
| `HEAD_B` | `9f8e7d6c5b4a39281706f5e4d3c2b1a098765432` |
| 任务 A 文本（`docs/engineering/tasks/T-OBS-A.task.json`） | `{"id":"T-OBS-A","title":"合成任务 A","criteria":[{"id":"C1"}]}`，58 B，SHA-256 `62954f5fd032274f070fecde276ebf3102e6b878d5e08a5ed63e052951cb8ea7`；无 `batch_id`，无 `estimate` |
| 任务 B 文本（`docs/engineering/tasks/T-OBS-B.task.json`） | `{"id":"T-OBS-B","title":"合成任务 B","criteria":[{"id":"C1"}]}`，58 B，SHA-256 `936c0aaadc0aa8fc3d4c0814c04ef14ef6055675184e6161adb3b07022f94533`；无 `batch_id` |
| configBlob | `relPath: '.flow.json'`，`sha256 = sha256('{"project":"synth-observatory"}')` = `f00e9bfbf6d1bd2e85ae20c3bc5ea153a1f2527c9feb31a9a211a18c91d82ff1`（31 B） |
| 空集合/完整性 | `receipts: []`、`ledgers: []`、`ledgerMissingWorktrees: [wt-dd41d736]`（1/1）、`ledgerReceiptPresence: {}`、`unreadableDirs: []`、`oversizedFiles: []`、`dirsComplete: true`、`docs: []`、`gitFacts: {}` |

三组 `ScanInput`（`tests/c5-genui-panel.test.ts:98–116`）：

| 输入 | `asOf` | `roots` | `truncated` | 任务 | `scanDiagnostics` | 真实 `buildProjectStatus` 的 `snapshotId` |
|---|---|---|---|---|---|---|
| A | `2026-12-20T10:00:00.000Z` | 1 个（ROOT） | `false` | 仅 A | `[]` | `184e8441e23a52be` |
| A′ | `2026-12-20T11:30:00.000Z` | 同 A | `false` | 仅 A、同 HEAD_A | `[]` | `184e8441e23a52be`（与 A 同；`worktrees[].observedAt` 随 asOf 更新） |
| B | `2026-12-20T12:45:00.000Z` | 1 个（ROOT） | `true` | A、B 两份，HEAD_B | `[{projectId: 'prj-7ed7178f90', code: 'scan-doc-cap', count: 3, reason: 'synthetic scan-doc-cap: 3 synthetic documents beyond the doc category cap were not enumerated; only this diagnostic is reported', path: null}]` | `05dfad7c5ec99c1d`（≠ A） |

实际合成投影的关键读数（由 `node --test tests/c5-genui-panel.test.ts` 运行断言，R2 仍 7/7 通过）：

- A：`ok=true`、`schema='project-status.v1'`、`schemaVersion=1`、`asOf=AS_OF_A`、`nextCursor=null`、`scan.truncated=false`、项目数 1、stage `unassigned`：计划 `known 1`，交付 `known 0`，接受 `partial 0` 且带原因 `no verdict token found for: T-OBS-A; counted 0 there without claiming unadjudicated`；批次 `unknown`（value `null`，原因 `no batch_id declared in any readable task package; a project may run tasks without batches — not a zero-batch claim`）；运行 `unknown`（value `null`，原因 `dispatch ledger missing in 1 of 1 worktree(s); missing ledger means unknown, never zero runs`）；`diagnostics=[ledger-missing × 1]`（原因 `no dispatch ledger found in any worktree; run absence is unknown, not zero`）。
- B：`asOf=AS_OF_B`、`scan.truncated=true`、`nextCursor=null`（截尾时仍为 null，不推出全库完整）、项目数 1、`HEAD_B`；同一 stage `unassigned`：计划 `known 2`（任务目录枚举完整）、交付 `known 0`、接受 `partial 0` 且原因 `no verdict token found for: T-OBS-A, T-OBS-B; counted 0 there without claiming unadjudicated`；批次/运行同为 `unknown` 且原因同上；诊断按序 `ledger-missing × 1`、`scan-doc-cap × 3`（后者 `projectId=prj-7ed7178f90`、`path=null`、`count=3`、`reason=DOC_CAP_REASON` 原文）。
- A′：`buildProjectStatus` 输出 `asOf=2026-12-20T11:30:00.000Z`，`projects[0].worktrees[0].observedAt` 同变为 A′ 时间，`head.value=HEAD_A`，`snapshotId` 与 `computeSnapshotId(...)` 仍等于 A 的 `184e8441e23a52be`。
- 确定性：同一 A 输入重复调用 `buildProjectStatus(scanA())` 输出深相等（`assert.deepEqual(envA1, envA2)`），`computeSnapshotId(envA1.projects, envA1.evidence, envA1.diagnostics) === envA1.snapshotId`。

## 3. `card-format.md` 内两段 `dsh-ui` JSON 围栏原文（对象为静态合成示例，测试直接读取并逐字段对照上述真实投影）

R2 在两例标题前插入显式锚点（A 第 89 行、B 第 184 行），故下列行号与字节偏移较 R1 后移；JSON 原文本身未改，字节数/摘要不变。

| 示例 | 锚点行 / 标题行 | 开栏/闭栏行 | JSON 原始行 | JSON UTF-8 字节范围（文件内，0-based 半开） | 字节数 | SHA-256（仅 JSON 原文，不含围栏行） | 顶层键 | panel | 组件数/类型 | 对应合成快照 ID |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 89 / 90 | 94 / 180 | 95–179 | `[7151, 9821)` | 2670 | `f81480244ad7bf4c863f42a7357de4a35c676bce0161536e5b2e957b8bb85e7c` | title, panel, items | 严格 `true` | 19（text 16 / callout 2 / button 1） | `184e8441e23a52be` |
| B | 184 / 185 | 189 / 275 | 190–274 | `[10743, 13576)` | 2833 | `d3a69101a92f349d8566f2429f2bc4062c8cd128b95d24d9932b73f5f214572b` | title, panel, items | 严格 `true` | 19（text 16 / callout 2 / button 1） | `05dfad7c5ec99c1d` |

字节范围以 `card-format.md` 的 UTF-8 字节偏移计：起点为开栏行换行之后的第一个 JSON 字符（左花括号），终点为闭栏行之前的最后一个 JSON 字符（右花括号，不含换行）。已用独立只读脚本 `impl/runs/r2-metrics.mjs`（经 wrapper）复测与 `manifest.json.fences` 一致（`impl/runs/r2-metrics.json`，5526 B，SHA-256 `95e011fbda359ca1a2788783a85343e3d9d4583f76e670e554eefd673a58a59a`）。

## 4. 校验覆盖（`tests/c5-genui-panel.test.ts` 的 `validateCardSpec(raw, env)`，288–421；反例/混合断言 534–634；C1 文档语义断言 644–702）

- 读入方式：`extractExample` 按 `^###\s+A|B` 标题定位小节到下一个 1–3 级标题，要求恰有一个 `dsh-ui` 围栏并 `JSON.parse`；测试不复制整份文档 spec 自比，而是用独立构造的合成 `ScanInput` 调真实 `buildProjectStatus` 得到 envelope，再按标签与位置逐项读取卡片文本/提示比对。
- 顶层白名单与替换约束：只允许 `title`、`panel`、`items`；出现 `append` 即 `append-present`；`panel !== true` 即 `panel-flag`；`title` 必须为非空字符串且含 `合成示例`（`synthetic-label`）。
- 组件：`items` 为数组且 1–200；仅允许扁平 `text{type,content}`、`callout{type,tone,content}`、`button{type,label,action}` 最小子集；内容非空；`button` 恰 1 个且只含 `type/label/action`，`action` 必须为 `refresh-pf-status`（替换动作 → `button-action`/`button(action)`）。
- 替换与费用提示：按钮前一项必须为 `text` 精确 `刷新面板: 整面替换（不追加）`；按钮紧邻的后一项必须为文案等于 `NOTICE_SENTENCE`（含 `FEE_NOTICE` 费用句、`[genui-action]`、`用户消息`、外发/推理/丢失/非成功通知语义）的 `callout`；删去该项 → `fee-notice`/`items[<buttonIndex+1>]`（A 为 `items[18]`）。
- 静态文本禁止项：`http://`、`https://`、`javascript:`、`<script`、`<iframe`、`/synthetic`、`工作树路径`、`docs/` 路径，以及「免费」「零外发」「本地直读」「无需模型」等禁止说法（`forbidden-content`/`forbidden-claim`）。
- 逐标签对照 envelope（A 和 B 各自独立校验）：`schema`、`asOf`、`snapshotId`、`projectId`、`项目名`、`HEAD 前八位`（=head 前 8 位，翻错一位 → `head-prefix`）、`授权根数量`、`截尾`（与 `scan.truncated` 分列）、`后页游标`（= `nextCursor`，必须 `null`）、`阶段 unassigned 计划/交付/接受`、`批次`、`运行`。事实项必须显示 `known/partial/unknown` 状态；`partial`/`unknown` 的 value 必须原样转述为 `null` 或对应值，且原因原文必须保留（删 partial 原因 → `partial-reason`；把运行 unknown 写成 known 0 → `fact-state`；混入 A 的计划值 → `fact-value`）；不接受局部未知遮蔽已知项。
- 诊断：卡内诊断 callout 必须以 `DIAG_PREFIX` 开头并逐字列出 envelope 的 `code × count — reason`，并声明「仅限本次响应返回的诊断命中」；不得由单条 `scan-doc-cap` 推断所有类别达限，也不得由 `nextCursor=null` 推断全库完整（`diagnostic`/`diagnostic-scope`）。
- 观察时间：`worktrees[].observedAt` 必须与 envelope `asOf` 一致；卡片 `asOf` 一致，A 卡对 A′ 或 B 信封命中 `as-of`/`asOf`，消息原文 `观察时间不符：card asOf=…, envelope asOf=…`。
- R2 文档静态断言（C1-docs 第一条，644–685）：断言 `SKILL.md` 含 `card-format.md#synthetic-a` 与 `#synthetic-b` 链接；在 `card-format.md` 行数组中断言 `<a id="synthetic-a"></a>` 与 `<a id="synthetic-b"></a>` 存在且其下一行分别以 `### A · 合成示例 A` / `### B · 合成示例 B` 开头；另断言 `<a id="genui-panel"></a>` 下一行以 `## Native GenUI session panel` 开头。
- R2 条件 batch 断言（C1-docs 第二条，686–702）：截取 `SKILL.md` 的 `genui-detail` 锚点到示例行之间正文，断言含 `only when the card row carries them`、`an absent \`batch\` (or unknown batch) is omitted, never fabricated or guessed`、`call \`flow_document_body\` exactly once`；断言不含旧的无条件 `plus \`project_id\` and a non-null \`batch\`` / `` `project_id` plus a non-null `batch` ``，且无把 non-null batch 写成 must/required/unconditionally 的句式；同时断言 §2 的 `when the card\n   row carries one` 与 `retained.batch` 回显规则仍在。
- 说明：自动断言只验证静态 spec/文案/投影对应；不点击、不向宿主或模型发送任何动作，不证明真实点击、驻留、原位更新、网络隔离或模型副作用。

## 5. 命令与读数（按时间顺序；先失败后通过；R1 日志保留，R2 用新名字）

所有命令在 `impl/repo` 下运行，前缀 `impl/env/pf-env`（即 `"$ROOT/impl/env/pf-env"`，`ROOT=/private/tmp/pf-c5-genui-slice.XvLng1`）。日志路径相对 `impl/logs/`。

### 5.1 R1（历史读数，日志未覆盖）

| # | 命令 | 退出码 | 结果摘要 | 日志（bytes / SHA-256） |
|---|---|---|---|---|
| R1 首红 | `pf-env node --test tests/c5-genui-panel.test.ts`（仅有新测试、两份文档尚未追加 GenUI 内容时） | **1** | tests 6 / suites 0 / pass 0 / fail 6 / cancelled 0 / skipped 0 / todo 0，duration 134.789 ms。6 条全红：C2-A/C2-B/C3-determinism/C3-counterexamples/C3-mixing 为 `AssertionError: card-format.md is missing the ### A [B] synthetic-example subsection`（extractExample at tests:141）；C1-docs 为 `SKILL.md must link to the synthetic example A in card-format.md`（当时 test at tests:640/645）。 | `c5-genui-first-red.log`（7393 B / `faf769bea9f6daf049e2f75ab16083e308d5bb0a9f453e6f180d5c4bb5e36697`） |
| M1 中间红 | 同上（两份文档已追加，首次运行） | **1** | tests 6 / pass 5 / fail 1；仅 C1-docs 失败：`SKILL.md must say the host returns the action as a user message`（当时 tests:658）。原因：英文只写 user message，未含中文「用户消息」。修法：`SKILL.md:118` 改为 `…as a user message (用户消息，conversation.send)…`。**该次日志被随后的绿色重跑覆盖，未单独留存；读数来自当时命令输出，如实记录。** | 无独立留存（R1 `c5-genui-test.log` 已为绿跑覆盖） |
| M2 typecheck 首败 | `pf-env npm run typecheck` | **1** | `tsc --noEmit` 报 10 项：`tests/c5-genui-panel.test.ts` TS6133 `NOTICE_SENTENCE` 声明未使用；以及 9×TS2345 `Argument of type 'CardSpec' is not assignable to parameter of type 'Record<string, unknown>'`（当时 test 行 555,578,584,590,596,603,610,625,630，传入 `validateCardSpec`）。修法：`validateCardSpec(raw: unknown, env)` 开头 `isRecord(raw)` 守卫；费用提示校验改用 `NOTICE_SENTENCE` 常量。**该次日志已被绿色重跑覆盖，未单独留存；读数来自当时命令输出。** | 无独立留存（R1 `c5-genui-typecheck.log` 已为绿跑覆盖） |
| G1 专项绿 | `pf-env node --test tests/c5-genui-panel.test.ts` | **0** | tests 6 / pass 6 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 140.751792；✔ C2-A 4.80ms、✔ C2-B 1.35ms、✔ C3-determinism 2.44ms、✔ C3-counterexamples 1.12ms、✔ C3-mixing 1.31ms、✔ C1-docs 0.63ms。 | `c5-genui-test.log`（805 B / `d4b819b9e0340a56e14524600e3882cc3c60cee5bae5b5980dcfd04af42ef97c`） |
| G2 投影核回归 | `pf-env node --test tests/project-status-core.test.ts` | **0** | tests 39 / suites 0 / pass 39 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 142.803666。 | `c5-genui-project-status-core.log`（4068 B / `f2db153e3f8a7d1958cc68eee5720603bb2c2db739c743e873f144ee9db1aa17`） |
| G3 类型检查 | `pf-env npm run typecheck` | **0** | `tsc --noEmit` 无错误输出，仅 npm 脚本头两行。 | `c5-genui-typecheck.log`（48 B / `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`） |
| G4 差异格式 | `pf-env git diff --check 0d6aafded6eda91025a7dd2a593cbcc620b89162` | **0** | 无输出（空白/冲突标记检查通过）。 | `c5-genui-diff-check.log`（0 B / `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`） |
| G5 差异路径 | `pf-env git diff --name-only 0d6aafded6eda91025a7dd2a593cbcc620b89162` | **0** | 仅两行：`skills/project-flow/observatory/SKILL.md`、`skills/project-flow/observatory/card-format.md`。 | `c5-genui-diff-names.log`（88 B / `309bb1739949c4fcb3b71e8e00bd0a076dc42bf0fde71e8a8672a84d0db8ba02`） |
| G6 新增未跟踪（R1 证据/回执写入前） | `pf-env git ls-files --others --exclude-standard` | **0** | 彼时仅一行 `tests/c5-genui-panel.test.ts`。 | `c5-genui-untracked.log`（29 B / `0f3bd04443f7e2860aa5b1e6f6e015cc82dcfc062960eb03d8c9c0aa7d929b27`） |
| G7 版本 | `pf-env node --version`、`pf-env git --version`、`pf-env npm --version`（分别输出后合并） | **0** | `v24.14.1` / `git version 2.34.0` / `11.11.0`。 | `c5-genui-versions.log`（36 B / `0a2baea15c1abe88d71b37696eb247bac1dc71e30b9881ebe9f4fe81fff8a438`） |
| R1 check-return 首败 | `check-return --base=S --json` | **1** | 当时回执含路径式简写触发 CR-05 error 1 + CR-12 warning 1；改为完整相对路径加「第 N 行」后 R1 复跑 exit 0, ok:true, errors 0, warnings 1（唯一 CR-12 回执自列）。R2 保留该表述且不再引入 CR-05。 | `c5-genui-check-return-first-failure.log`（650 B / `ddb7ceecc74343c2103c39e9caba44ac4e139766e957accaa2c1febd21d9c360`）；R1 复跑 `c5-genui-check-return.log`（412 B） |
| R1 check-return 复跑 | 同上 | **0** | ok:true, errors 0, warnings 1（CR-12 自列：declared in ## 变更文件 but not actually changed: 回执自身；lead 已书面接受为结构性例外）。 | `c5-genui-check-return.log`（412 B） |

### 5.2 R2 返修（新日志，`c5-genui-r2-*`）

| # | 命令 | 退出码 | 结果摘要 | 日志（bytes / SHA-256） |
|---|---|---|---|---|
| R2-1 首红 | `pf-env node --test tests/c5-genui-panel.test.ts`（已加锚点目标断言与条件 batch 测试，两份文档仍为 R1 版本） | **1** | tests 7 / suites 0 / pass 5 / fail 2 / cancelled 0 / skipped 0 / todo 0，duration_ms 205.746917。失败 1：`C1-docs` 在 tests:660 报 `card-format.md must define the synthetic-a target anchor`；失败 2：新 C1-docs 在 tests:691 报 `§5.4 must make project_id and batch conditional on the card row carrying them`。真实复现 P1-1 与 P1-2。 | `c5-genui-r2-first-red.log`（2834 B / `dac0d8f823df6cf4d822bf06339640061a6b8e6bdca4aba3092ee90f1cdef34e`） |
| R2-2 中间红 | 同上（已加两锚点并首次改写 §5.4 后） | **1** | tests 7 / pass 6 / fail 1；仅新 C1-docs 失败于 tests:692：`§5.4 must say an absent/unknown batch is omitted and never fabricated or guessed`，因该句被换行拆开（`never fabricated or` / `guessed`）致断言不匹配，属措辞排版未达成而非语义回退；修：把整句并到 `SKILL.md:145` 同一行后重跑。**该次输出先写入 `c5-genui-r2-test.log`，复制到 `c5-genui-r2-mid-red.log` 后才重跑覆盖，故原读数保留未伪造。** | `c5-genui-r2-mid-red.log`（1891 B / `caf0d668f7aed2291597aa150abbc50887faa667d071249179182a8d0b9b40d7`） |
| R2-3 专项绿 | `pf-env node --test tests/c5-genui-panel.test.ts` | **0** | tests 7 / suites 0 / pass 7 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 133.188541；✔ C2-A、C2-B、C3-determinism、C3-counterexamples、C3-mixing、C1-docs（互链/锚点）、C1-docs（§5.4 条件 batch）。 | `c5-genui-r2-test.log`（926 B / `fb0904fec49a1f471f6ff472a84db705e7df9db9b3e73a91958d5720934b0502`） |
| R2-4 投影核回归 | `pf-env node --test tests/project-status-core.test.ts` | **0** | tests 39 / suites 0 / pass 39 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 156.208833。 | `c5-genui-r2-project-status-core.log`（4066 B / `0118699f1ae2ee8a7ef973b15a6766be508d0c188d2b75bc8d51da734686e7b9`） |
| R2-5 类型检查 | `pf-env npm run typecheck` | **0** | `tsc --noEmit` 无诊断，仅 npm 头两行（与 R1 同内容同摘要）。 | `c5-genui-r2-typecheck.log`（48 B / `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`） |
| R2-6 差异格式 | `pf-env git diff --check 0d6aafded6eda91025a7dd2a593cbcc620b89162` | **0** | 无输出。 | `c5-genui-r2-diff-check.log`（0 B / `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`） |
| R2-7 差异路径 | `pf-env git diff --name-only 0d6aafded6eda91025a7dd2a593cbcc620b89162` | **0** | 仅两文档：`skills/project-flow/observatory/SKILL.md`、`skills/project-flow/observatory/card-format.md`。 | `c5-genui-r2-diff-names.log`（88 B / `309bb1739949c4fcb3b71e8e00bd0a076dc42bf0fde71e8a8672a84d0db8ba02`） |
| R2-8 新增未跟踪 | `pf-env git ls-files --others --exclude-standard`（更新证据前） | **0** | 5 项：`tests/c5-genui-panel.test.ts`、evidence 三件（mapping/cases/manifest）、回执；git 输出对回执中文路径做八进制引用。 | `c5-genui-r2-untracked.log`（254 B / `fdbcd36abd46a9b2d2d2d622f0936966e2099bf72c881ea6637cdf2a23d597ee`） |
| R2-9 围栏/锚点读数 | `pf-env node impl/runs/r2-metrics.mjs impl/repo`（只读计算，写到 `impl/runs/r2-metrics.json`） | **0** | 三份候选文件/围栏/锚点/关键行读数，供 manifest/cases/回执刷新；输出含 A 标题 90/锚点 89、开闭栏 94/180、JSON 行 95–179、字节 `[7151,9821)`；B 标题 185/锚点 184、开闭栏 189/275、JSON 行 190–274、字节 `[10743,13576)`；两 JSON 字节数与 SHA 不变。 | `../runs/r2-metrics.json`（5526 B / `95e011fbda359ca1a2788783a85343e3d9d4583f76e670e554eefd673a58a59a`） |
| R2 check-return | `check-return --task=docs/engineering/tasks/PF-C5-GENUI-01.task.json --receipt=docs/engineering/tasks/交付-PF-C5-GENUI-01.md --base=0d6aafded6eda91025a7dd2a593cbcc620b89162 --json` | **见回执「验证证据」** | 终检读数（ok/errors/warnings/唯一 CR-12 自列警告）记录在回执；日志 `c5-genui-r2-check-return.log`，未覆盖 R1 日志。 | `c5-genui-r2-check-return.log`（字节/摘要见回执） |

## 6. 反例、混合与确定性（C3；每次在已通过对象的独立内存副本上只改一个条件，不回写文档）

| # | A 基线副本的单条件变更（`tests/c5-genui-panel.test.ts`） | 期望错误码 / 字段 | 断言行 | 实测 |
|---|---|---|---|---|
| 1 | 翻错 HEAD 前八位末位（HEAD 前八位 `1a2b3c4d` → `1a2b3c4e`，断言原值先等 `HEAD_A.slice(0,8)`） | `head-prefix` / `HEAD 前八位` | 575–582 | 命中，测试通过 |
| 2 | 把「运行」从 unknown 原因态改为 `known 0（枚举完整）` | `fact-state` / `运行` | 584–588 | 命中，测试通过 |
| 3 | 「阶段 unassigned 接受」`partial 0 — <原因>` 改为 `partial 0`（删原因、保留状态和值） | `partial-reason` / `阶段 unassigned 接受` | 590–594 | 命中，测试通过 |
| 4 | 顶层加 `append: true` | `append-present` / `append` | 596–600 | 命中，测试通过 |
| 5 | 唯一按钮 `action` 改为 `refresh-directly` | `button-action` / `button(action)` | 602–607 | 命中，测试通过 |
| 6 | `splice` 删除按钮后紧邻的费用/模型回合提示（按钮 0-based index 17） | `fee-notice` / `items[18]` | 609–614 | 命中，测试通过 |

反例结束前对基线再校验（`assert.deepEqual(spec, baseline)`，line 573）确认原文档对象未被修动。

| # | 混合/时间条件（独立副本或独立 envelope） | 期望错误码 / 字段 | 断言行 | 实测 |
|---|---|---|---|---|
| X1 | A 卡对象（合成快照 ID `184e8441e23a52be`）对 A′ envelope（同 ID、asOf 11:30） | `as-of` / `asOf`（消息含「观察时间不符」） | 559（消息行 351） | 命中，测试通过 |
| X2 | A 卡对象对 B envelope（asOf 12:45） | `as-of` / `asOf` | 534（在 C2-B 末） | 命中，测试通过 |
| X3 | B 卡对象仅把 `snapshotId` 标签值改为 A 的 `184e8441e23a52be`（保留 B 其它值） | `snapshot-id` / `snapshotId` | 620–629 | 命中，测试通过 |
| X4 | B 卡对象仅把「阶段 unassigned 计划」从 `known 2` 改为 `known 1` | `fact-value` / `阶段 unassigned 计划` | 632–634 | 命中，测试通过 |

错误断言 helper `expectCardError(fn, {code, field})`（423–432）只接受 `CardError` 实例并同时断言 `code` 与 `field` 精确相等，不做笼统的「抛错即通过」。确定性断言位于 541–565（`assert.deepEqual(envA1, envA2)`、snapshotId 与 `computeSnapshotId` 相等、A′ 的 asOf/observedAt 变化而 snapshotId 不变、B snapshotId 变化且 planned known 2）。

R2 新增的静态区分力（不是投递/点击模拟）：R2-1 首红中，缺 `synthetic-a` 锚点被 tests:660 锚点断言拒绝，R1 §5.4 无条件 batch 文案被新 C1-docs tests:691 的 `only when the card row carries them` 断言拒绝；两条断言在修复后才随 7/7 转绿。C1-docs 还要求锚点紧邻对应标题前一行，避免仅出现孤立字符串。

## 7. 未验证（按任务书 §C3/C4 原文；不回填为已验）

- 真实 dock 可见性与驻留、点击及消息送达、模型推理与费用、宿主兼容、原位更新、晚到响应、重开恢复、会话隔离、网络与外发、心跳及重试行为、冷启动均未验证；rendered 摘要和静态示例不能充当上述证据。
- 未打开/操作真实 DSH 宿主、浏览器、profile、插件、安装目录或任何桥；未做真实点击/模拟宿主投递（测试禁止模拟点击）；未联网、未安装、未调用模型、未读真实项目数据/凭据。
- 未运行整仓全量测试、gate、evidence CLI、commit、push、merge 或发布；未做独立复核/验收（builder 只交 READY_FOR_REVIEW）。
- 环境仅为本机 macOS + Node v24.14.1；其他 OS/Node 版本未验；宿主约定仅按已观察的 dsh-genui 0.18.2 文档化，未在真实宿主验证。
- R2 锚点与条件 batch 仅由静态测试与走查确认；未在真实 Markdown/宿主渲染器中打开链接或执行 `flow_document_body`。M1/M2 的 R1 中间失败原日志仍缺失，仅保留当时读数披露，不伪造；R1 冻结候选与独立终审报告未改。
- 最终 `check-return --base=S` 读数与终检在回执「验证证据」记录。
