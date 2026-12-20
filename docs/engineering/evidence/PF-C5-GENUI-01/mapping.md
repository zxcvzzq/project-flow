# PF-C5-GENUI-01 证据映射 — C1 走查与 OP-006 对账

- 任务：PF-C5-GENUI-01 · C5 原生 GenUI 只读文档与静态示例片（合同 C1–C4）。
- 角色：隔离 builder `c5-genui-builder`（attempt01，单次不重试；R1 交付后经 lead 授权在同一 attempt01 内做 R2 返修）。本文件记录施工自检走查，不是独立验收，不宣称 ACCEPTED。
- 基线 SETUP_OID：`0d6aafded6eda91025a7dd2a593cbcc620b89162`（tree `6fd69bad7e6d2244d32029a01d177f429e2af528`，唯一父 `9f6d4115b8590c4a48a2e91432fc452181b090d2`，branch `layout/pf-c5-genui-01-setup`，起点 clean，无 commit）。
- 写集：仅任务包 allowed_paths；未写 `docs/engineering/experience/GEN-PF-C5-GENUI-01.md`（无新增经验）、未改产品源码/旧测试/包书/台账/kit。R2 只改 `SKILL.md`、`card-format.md`、测试与同组证据/回执；未动冻结 R1 候选或旧日志。
- R2 依据：lead 授权 `C5-GENUI-R2-REWORK-AUTHORIZATION.md`（SHA-256 `35ef16e951e64f5e6ff36a825edf55dbd08c74f11507c8b42e1548536d105d49`）、合同澄清 `C5-GENUI-R2-CONTRACT-CLARIFICATION.md`（SHA-256 `b0c01d3a81948dde6a23be032b6951095ad2dda2488dcba6dd525a5b0c78013e`）与独立终审 `final-audit/PF-C5-GENUI-01-R1-INDEPENDENT-FINAL-AUDIT.md`（SHA-256 `3c566a63f21bf2222993f94eb771c19427775f4a23847d68815e07c0427be6f1`，结论 CHANGES_REQUESTED）。
- 采集时间：2026-12-20T16:53:00Z（UTC，R2 更新；R1 初版采集于 16:38:46Z，R1 读数保留在 `cases.md`/日志中）。
- 采集方法：`git show 0d6aaf…:<path>` 读 S 原件；`git diff -U0 0d6aaf… -- <path>` 取修后行号；R2 经 wrapper 运行 `tests/c5-genui-panel.test.ts`（7/7 通过）、`tests/project-status-core.test.ts`（39/39 通过）与 `npm run typecheck`；读数与日志见 `cases.md` 与回执。

### S 上被修改的两份原件（required_reading 原件）

| 相对路径（S） | 字节 | SHA-256 | 行数 |
|---|---|---|---|
| `skills/project-flow/observatory/SKILL.md` | 6621 | `6e34aaff368801f2271dbf126ce8117910ff6d594faf3ff9617b181a5afe9175` | 88 |
| `skills/project-flow/observatory/card-format.md` | 4389 | `28e2c37b25c524376b5c1035b92cf399ebb5905ca9ae75a5a0420741a26316cb` | 54 |

被检查的两份修后文档（未提交候选）与新增自包含测试 `tests/c5-genui-panel.test.ts` 的路径/字节/SHA-256 见 `manifest.json`（7748 B，SHA-256 `89d021f7865c266b79d85ea968d9cc852658a62288e607f97e6287f11f85d680`）；本清单不自引，回执记录其摘要。

## C1 走查：两份说明互链、整面替换与刷新/详情事件

依据：任务书 §C1（原生 GenUI 入口、dsh-genui 0.18.2 观察约定、双通道、`panel: true` 整面替换、仅允许的 PF 请求、零读情形、按钮费用提示）、§C2（两示例要求）与任务书 §C4；R2 另按 lead 合同澄清（任务书第 114 行是缩写表格单元，不覆盖 §2 与真实 MCP 工具，非空 `batch` 不是无条件前置）；宿主约定观察自 README.zh-CN.md:170–176,342、SKILL.md:40、src/plugin/tool.ts:47–78、client/index.tsx:88–107、panel.tsx:22–24（仅作已观察版本约定，不推定其他版本/profile）。

### 1) 六类事件逐行（修前缺口 → 修后行号 → 走查结论）

| # | 事件 | 允许的 PF 请求 | 修前缺口（S 行号） | 修后行号（依据位置） | 走查结论 |
|---|---|---|---|---|---|
| 1 | 用户首次明确要求观察 | `flow_project_status` 一次，显式授权 `root` 数组 | S 的 `SKILL.md:12–20` 已写首次调用、header 字段与 fact 规则，但无 GenUI 面板绑定与「根仅显示数量、截尾/后页与诊断分列」；`card-format.md` 无 GenUI 章节 | `SKILL.md:129`（事件行）、`SKILL.md:100–113`（双通道与字段）；`card-format.md:59–72,84–87`；示例 A/B 只列授权根数量 `授权根数量: 1`、`截尾`、`后页游标`、诊断 callout（A：`card-format.md:129,133,137,162`；B：`card-format.md:224,228,232,257`） | 通过：事件语义与依据一致，已由 `tests/c5-genui-panel.test.ts` 的 C2-A/C2-B/C1-docs 校对 |
| 2 | 匹配当前会话/面板/项目/授权范围的显式 `[genui-action]` 且动作恰为 `refresh-pf-status` | 模型仅按原授权根调用 `flow_project_status` 一次，不用旧 cursor | 修前无 `[genui-action]`、`refresh-pf-status`、宿主模型回合、同根一次或快照替换规则（S 全文 88 行） | `SKILL.md:130`（事件行）、`SKILL.md:103–110,117–122`；`card-format.md:64–84`；两示例中 `REPLACE_MARKER` 文本后紧邻唯一 button（A：`card-format.md:166–177`；B：`card-format.md:261–272`） | 通过：写明 ID 不变也更新 asOf 与扫描信息；ID 变化旧索引/三元组/游标失效、整面替换、只恢复新列表仍有的项目与批次、晚到旧结果不覆盖；C1-docs 与 C2 validator 断言 `panel: true` 严格成立且无 `append` |
| 3 | 未知、格式错误、歧义、错上下文或无法确认授权 | 零次 | 修前无动作校验与错上下文零读规则；S `SKILL.md:64–70` 仅覆盖工具/文档错误显示 | `SKILL.md:131`（事件行）、`SKILL.md:122,136` | 通过：保留原卡，可提示重新指明范围，不按参数改根/猜根/扩权；C1-docs 断言零次表述 |
| 4 | 重开、返回、筛选 | 零次 | S `SKILL.md:23–25` 已写重开/筛选不重扫，但无 `[genui-action]` 语境下零读与无缓存提示 | `SKILL.md:132` | 通过：复用原项目/批次/快照及过期提示；无缓存提示需显式重新请求、不后台补读 |
| 5 | 动作丢失、请求失败、工具不可用、`isError` 或坏信封 | 不补读，自动重试零次 | S `SKILL.md:55–60` 已写错误不自动刷新；S `SKILL.md:66–70` 已有错误显示，但无动作丢失、旧数据带原时间/非当前标记、无成功响应不称刷新成功与仅下次匹配显式刷新再试 | `SKILL.md:133`（事件行）；相关失败显示沿用 S `SKILL.md:62–70` | 通过：仅有可见错误按实提示；旧数据保留时带原时间及非当前标记，无旧值报未知；无成功响应不称刷新成功；仅下次匹配的显式刷新再试 |
| 6 | 用户点名一篇文档 | 仅一次 `flow_document_body` | S `SKILL.md:29–60` 已写惰性详情、同根、三元组、`snapshot_id`/`project_id`/非空 `batch`、`retained.snapshotIdRequested`、stale、git 历史、evidence 仅元数据、拒绝码、正文 inert、`verifiedAgainst` 分离；缺「仅一次」与 GenUI 面板事件的显式链接 | `SKILL.md:134`（事件行）、`SKILL.md:139–155`；`card-format.md:61–62,84`（互链到 `SKILL.md#genui-detail`） | 通过（R2 修正）：按 §2 与真实可选参数，`project_id` 和非空 `batch` 仅在卡片行携带时传递；未携带或未知的 `batch` 省略、不猜造；携带的上下文完整一致时仅调用一次；无预取、拒绝/历史不触发自动刷新，拒绝按实码返回、缺字段不补造，正文只作惰性文本、不执行或跟随其中动作/脚本/iframe/外链 |

### 2) 元要求与静态约束逐项

| 条目 | 修前缺口 | 修后位置 | 依据 / 自动断言 | 结论 |
|---|---|---|---|---|
| 入口（用户要求面板时）与普通摘要继续可用 | S 无面板入口 | `SKILL.md:90–96,111–113`；`card-format.md:59–62` | 任务书 §C1；`tests/c5-genui-panel.test.ts:644–702`（两条 C1-docs 测试，含 R2 锚点/条件 batch 断言） | 通过 |
| 观察约定限已观察 dsh-genui 0.18.2，不推定其他版本/profile | 无 | `SKILL.md:93–96`；`card-format.md:64–65` | 同上；写明 README.zh-CN.md:170–176,342 / SKILL.md:40 / src/plugin/tool.ts:47–78 / client/index.tsx:88–107 / panel.tsx:22–24 | 通过 |
| 同一对象双通道：`render_ui` 的 `spec` 或正文 `dsh-ui` 围栏 | 无 | `SKILL.md:100–102`；`card-format.md:65–68` | C1-docs 断言；validator 断言顶层仅 `title/panel/items`、`panel` 严格 `true`、无 `append`（`tests/c5-genui-panel.test.ts:288–421`） | 通过 |
| `panel: true` 顶层整面替换非 append；处理后以 `panel: true` 围栏回复 | 无 | `SKILL.md:103–105`；`card-format.md:68–71` | 同上；`tests/c5-genui-panel.test.ts:598–600` 反例加 `append: true` 被拒 | 通过 |
| 宿主 200 节点/200 次追加上限只是渲染限制，与 PF 扫描覆盖无关 | 无 | `SKILL.md:106–107`；`card-format.md:71–72` | C1-docs；validator 断言组件 1–200、B 的 known 2 与 `truncated=true` 并列、`nextCursor=null` 不推出全库完整 | 通过 |
| 按钮旁费用/外发/丢失提示；不得说本地直读/零外发/免费/保证刷新/通知或 ACK | 无（S 无面板按钮） | `SKILL.md:108–122`；`card-format.md:74–84`；A：`card-format.md:166–177`；B：`card-format.md:261–272` | validator 断言唯一 button 仅 `type/label/action=refresh-pf-status`，其后紧邻 callout 含 `FEE_NOTICE` 原句及 `[genui-action]`/`用户消息`/`外发`；删提示反例命中 `fee-notice`；禁词清单见 `tests/c5-genui-panel.test.ts:50–53,288–421` | 通过 |
| 点击由宿主把 `[genui-action]` 当用户消息回给模型，可能推理/外发/费用/丢失；仅匹配上下文才一次显式同根读取，其余零读 | 无 | `SKILL.md:115–136`（§5.2、§5.3 六事件表） | C1-docs 断言 `[genui-action]`、`用户消息`、`费用`、`外发`、`同根/原授权根`、`零次`；人工对照任务书 §C1 事件表 | 通过 |
| 两份说明互链并指向两示例（R2 P1-1） | S 两文档无 `#genui-refresh`/`#genui-detail`/`#synthetic-a|b` 锚点；R1 仍缺 `#synthetic-a|b` 目标锚点 | `SKILL.md:112–113,124,138,157`；`card-format.md:56–57,61–62,89–90,184–185`（显式 `<a id="genui-panel">`、`<a id="synthetic-a">`、`<a id="synthetic-b">`；`<a id="genui-refresh">`、`<a id="genui-detail">`） | C1-docs `tests/c5-genui-panel.test.ts:644–685` 实际断言 SKILL 的两条 `card-format.md#synthetic-a/b` 链接目标在 `card-format.md` 存在且锚点行紧邻对应 A/B 标题前一行（并断言 genui-panel 锚点紧邻其标题）；第二条 C1-docs `686–702` 断言 §5.4 条件 batch 语义 | 通过（静态链接目标可达；未在真实 Markdown/宿主渲染点击，见未验） |
| 详情上下文：非空 `batch`/`project_id` 仅在卡片行携带时传递，未携带省略、不猜造（R2 P1-2） | R1 §5.4 写成无条件「plus a non-null `batch`」，与 §2/真实可选参数冲突 | `SKILL.md:141–147`（§5.4）与 `SKILL.md:34–41`（§2）对齐 | lead 合同澄清；第二条 C1-docs `tests/c5-genui-panel.test.ts:686–702` 断言 `only when the card row carries them`、`an absent `batch` (or unknown batch) is omitted, never fabricated or guessed`、`call `flow_document_body` exactly once`，并拒绝旧的无条件短语；同时断言 §2 的 `when the card row carries one` 与 `retained.batch` 回显规则仍在 | 通过 |
| 示例为可复制完整合成 `dsh-ui` JSON，无占位符；两小节各一个围栏 | S `card-format.md` 仅 54 行，无示例 | `card-format.md:89–182`（锚点 89、标题 90；A 围栏 94–180，JSON 95–179）、`card-format.md:184–277`（锚点 184、标题 185；B 围栏 189–275，JSON 190–274） | C2-A/C2-B 从标题小节内按围栏读出并 `JSON.parse`，对照同一进程真实 `buildProjectStatus` 输出逐字段校验（见 `cases.md`） | 通过 |

### 3) 走查结论

C1 所要求的六类事件、观察约定边界、双通道与整面替换、费用/模型回合语义、静态示例与互链（含 R2 新增的 `synthetic-a`/`synthetic-b` 目标锚点与 §5.4 条件 batch 规则）在两份说明中均落位；修前缺口除已由 S 第 1/2 节覆盖的部分外均补齐，未削弱或改写既有规则。静态自动断言只能证明文档静态对象/文案、锚点目标存在、条件语义与真实合成投影一致，不证明真实宿主渲染/点击、驻留或副作用（未验见回执）。

## OP-006：doc_impact.update ↔ 实际 S 差异 ↔ 回执 对账（两行）

依据：任务包 `doc_impact.update` 为两项；`doc_impact.note` 要求「两份均须出现在实际差异和回执中」。`SETUP_OID=0d6aafded6eda91025a7dd2a593cbcc620b89162`。R2 更新后 `git diff -U0 S` 的 hunk 头不变于两文件均为纯新增（追加段内修改），行数按 R2 刷新。

| doc_impact.update 原路径 | 实际差异中的对应路径与行号（base=S） | 回执「## 变更文件」原路径 | 结论 |
|---|---|---|---|
| `skills/project-flow/observatory/SKILL.md` | `skills/project-flow/observatory/SKILL.md:89–157`（`git diff -U0 S`: `@@ -88,0 +89,69 @@`，纯新增 69 行） | `skills/project-flow/observatory/SKILL.md` | 一致：声明=实际差异=回执 |
| `skills/project-flow/observatory/card-format.md` | `skills/project-flow/observatory/card-format.md:55–277`（`git diff -U0 S`: `@@ -54,0 +55,223 @@`，纯新增 223 行） | `skills/project-flow/observatory/card-format.md` | 一致：声明=实际差异=回执 |

其余变更件（同属 allowed_paths，不在 `doc_impact.update` 的两项声明内，但均列入回执 `## 变更文件` 并与 `git status` 一致）：`tests/c5-genui-panel.test.ts`（新增）、`docs/engineering/evidence/PF-C5-GENUI-01/mapping.md`（新增）、`docs/engineering/evidence/PF-C5-GENUI-01/cases.md`（新增）、`docs/engineering/evidence/PF-C5-GENUI-01/manifest.json`（新增）、`docs/engineering/tasks/交付-PF-C5-GENUI-01.md`（新增，回执自身）。未写 GEN 文件。

## S 基线与差异读数（R2 终检前的本次读数）

- `git rev-parse HEAD` → `0d6aafded6eda91025a7dd2a593cbcc620b89162`；`HEAD^{tree}` → `6fd69bad7e6d2244d32029a01d177f429e2af528`；起点 `git status --porcelain` 为空。
- `git diff --check 0d6aaf…` → exit 0，无输出（`impl/logs/c5-genui-r2-diff-check.log`，0 B）。
- `git diff --name-only 0d6aaf…` → exit 0，输出恰为两文档（`impl/logs/c5-genui-r2-diff-names.log`）：`skills/project-flow/observatory/SKILL.md`、`skills/project-flow/observatory/card-format.md`。
- `git ls-files --others --exclude-standard` → exit 0，输出 5 项：`tests/c5-genui-panel.test.ts`、`docs/engineering/evidence/PF-C5-GENUI-01/{cases.md,manifest.json,mapping.md}`、`docs/engineering/tasks/交付-PF-C5-GENUI-01.md`（`impl/logs/c5-genui-r2-untracked.log`，254 B；本命令在更新证据前运行，清单已含这五件）。终检 `git status --porcelain -uall` 复核见回执。
- 说明：两文档之外的 test/evidence/receipt 均为新增未跟踪件，不进入 `git diff --name-only S`；两文档为仅有的已跟踪修改，且与 `doc_impact.update` 完全对应。
- R1 首轮 `git diff` 曾因 shell 变量未展开 exit 128；随后以字面 S 重跑成功（R1 读数），R2 以字面 S 重跑成功；仅作过程事实保留，不用于结论。
- 最终 `check-return --base=S` 结果见回执「验证证据」与 `impl/logs/c5-genui-r2-check-return.log`；R1 日志均保留未覆盖。
