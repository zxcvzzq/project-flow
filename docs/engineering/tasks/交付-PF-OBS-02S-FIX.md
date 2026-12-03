---
title: 交付-PF-OBS-02S-FIX
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, cc-qwen38-flash)
last_verified: 2026-12-04
verified_against: de2597e
---

# 交付-PF-OBS-02S-FIX · scorecard.v1 审计修复

## 一句话结果

按 PF-OBS-02S 独立审计的 F1–F8 修复了契约、`recompute.mjs`、`expected.json`、README 与手算证据 M1–M5 的全部矛盾点（F1 终态规则与 `unknownSampleRefs` 可钻取、F2 DEC-6/DEC-7 未决可见与 `receiptRecord` 语义限定、F3 model_fit 完整投影、F4 evidence 带 projectId/worktreeId、F5 coverage 三级统一字段名、F6 卡键字典序 auto 先于 synth-a、F7 diagnostics 带 projectId、F8 确定性声明如实化 + cross_tree 派生化），**所有已冻结数值不变（MC-B1 交付率仍 9/10、一次通过仍 5/7、批次返工仍 3/14 与 2/9）**，重生成期望两次逐字节一致且与落盘完全一致，typecheck/check(691/691)/docs:check 全绿；以 §十二 可追溯勘误而非升版本处理（§一「新增可选字段/补齐未定义情形」路径）；未碰 src/plugin/真实台账，未 push、未跑正式 gate。

## 修复清单

| 审计项 | 修复内容 | 落点 |
|---|---|---|
| F1 | 契约 §五 显式定义「全部 attempt 终态、无 deliveryFailure、无裁决」→ 交付事实未可判 → nUnknown 不入分母（消除 den=10 vs 字面 11）；§四 新增固定字段 `unknownSampleRefs[]`（长度==nUnknown，脚本断言）；running 等未知类移出 excludedByReason；recompute/expected/M3 同步；未升版本，§十二 勘误留痕 | 契约 §四/§五/§十二、recompute、expected、M1/M3 |
| F2 | pendingDecisions 只按 `decidedAt:null ∧ materialReadyAt 有值` 纳入：DEC-3(12420)/DEC-6(9480)/DEC-7(8040) 全可见并带 `waiting_at_asOf_minutes`；`receiptRecord:"missing"` 限定为 escalation 未知依据；lead 未归属行（GAMMA）也列 pending；契约/recompute/expected/README 一致 | 契约 §六/§十二-2、recompute、expected、M3 §7 |
| F3 | modelFitReviews 每条完整投影 `{taskId, fit, requiresPreDispatchConstraints, independentlyReviewed}`（+fitId/excluded/evidence）；FIT-A1/B1=true、FIT-A2=false；按 fitId 排序 | 契约 §六/§十二-3、recompute、expected |
| F4 | evidence[] 每条带 `projectId`，adjudication/agent_run/run_observation 带 `worktreeId`（run 侧为夹具补的 `wt-w1` 字段）；ADJ-B07-1@wt-w1 / DUP@wt-w2 两条各留 worktreeId，去重仅凭证据可复核；B3 钻取链（指标→evidenceIds→locator/docId）完整 | 契约 §八/§十二-4、events、recompute、expected、M3 |
| F5 | coverage 字段名统一为契约 §八 集合（`adjudicated`/`windowsChecked`，弃 `adjudicatedTasksObserved`/`windowChecked`/`usageSamples` 变体），补 `priced`/`pricedCurrencyCounts`；lead 行带 coverage；模型卡带 `window` | 契约 §八/§十二-5、recompute、expected、README §4 |
| F6 | modelCards 按卡键 `role\|agent\|requestedModel\|effort` 字典序（非 cardId）→ MC-A1,MC-B3,MC-B1,MC-B2,MC-B4,MC-P1,MC-R1（auto 先于 synth-a）；README §4 改同口径，矛盾消除 | 契约 §三/§十二-6、recompute、expected、M6 |
| F7 | diagnostics 每条带 `projectId`，`reason/count/refs` 保留；契约 §三 写死条目形状 | 契约 §三/§十二-7、recompute、expected、M7 |
| F8 | 「no env」不实头注释改为如实声明（SC_FIXTURE_DIR 仅目录选择、真实使用+负例记录）；`cross_tree_duplicate` 改由输入全局去重派生（删样本即消失）；契约 §十 与 README 隔离声明同步 | 契约 §十/§十二-8、recompute、M4/M8 |
| F9 | 质量门：recompute×2 逐字节一致==expected；typecheck 0；check 691/691≥691；docs:check 0；check-return exit 0 errors=0（见 M9）；D1/D2 全在 allowed；本回执 verified_against=de2597e（D1） | M5/M9 |

## 逐条判据

| 判据 | 输入与版本 | 期望 | 实际 | 证据 |
|---|---|---|---|---|
| F1 | de2597e / events `e07ac72b…dfd292` | 终态规则显式化；T-B11 留 unknown 且有 sampleRefs；running 不进 excluded；歧义消除、勘误留痕 | 契约 §五 终态规则段；expected MC-B1 delivery `nUnknown:2 unknownSampleRefs:["T-B09","T-B11"]`、excluded 仅 `reassigned_quota`；den 仍 10、值 0.9；§十二-1 | `M1.md` + `M3.md §1` + expected |
| F2 | 同上 | DEC-6/DEC-7 可见 + waiting；missing 收据不隐藏未决；四处口径一致 | BETA pending `[DEC-6,9480,lead]`、GAMMA pending `[DEC-7,8040,user]`、ALPHA `[DEC-3,12420,user]`；escalation BETA `unknownSampleRefs:["DEC-6"]` | `M2.md` + `M3.md §7` + expected |
| F3 | 同上 | 固定字段完整投影；A1/B1 true、A2 按契约 | expected 三条均含 `requiresPreDispatchConstraints`（A1 true/A2 false/B1 true），与契约 §六 字段集一致 | `M3.md §7` + expected |
| F4 | 同上 | adjudication/run 带双 ID；两条 worktreeId 保留；钻取链不断 | evidence 121 条全部 `projectId:"proj-demo-alpha"`，adjudication/agent_run/run_observation 三类 73 条全部带非空 worktreeId；ADJ-B07-1@wt-w1、DUP@wt-w2 各成条且 docId=blob-77aa | `M1.md` + expected `evidence[]` |
| F5 | 同上 | 字段名一致 + priced/counts + lead coverage + 卡 window | 三级 coverage 同名；项目 `adjudicated:26`、`priced:2`、`{"CNY":1,"USD":1}`、`windowsChecked:true`；每卡 `window`；GAMMA 行 coverage `tasksObserved:3` | `M3.md §8` + `M6.md` + expected |
| F6 | 同上 | 卡键字典序、auto 先 synth-a、README §4 不再矛盾 | 顺序 MC-A1,MC-B3,MC-B1,MC-B2,MC-B4,MC-P1,MC-R1；README §4 改写为卡键口径 | `M6.md`（含复算命令与输出） |
| F7 | 同上 | 每条 diagnostics 带 projectId；reason/count/refs 保留 | 3 条全部带 projectId；cross_tree count=1 refs=["ADJ-B07-1DUP"] 等原信息保留 | `M7.md`（含命令输出） |
| F8 | 同上 | 声明如实或真实使用记录；诊断派生不硬编码 | 头注释如实；env 重定位输出逐字节一致（ENV-IDENTICAL）；删 DUP 后 cross_tree 消失（`dup_diag: null`，快照变 e9e68bca） | `M8.md §2–4` + `M4.md §3` |
| F9 | HEAD（D2 含本回执）/ base dee6a36 | 各质量门退出码与 errors=0；D1/D2 ⊆ allowed；verified_against 说明 | 全绿：recompute 双跑 cmp 0、typecheck 0、691/691、docs:check 0、check-return exit 0 errors=0（详见 M9） | `M5.md` + `M9.md` |

## 复算与对照

- **先红后绿（真实发生）**：① 修复版 recompute 首跑因参数错位崩溃 exit 1，lead 未归属行 fact() 修复后同命令后绿 exit 0（M4.md §1 对 1）；② 把 HEAD 旧版脚本临时拷入运行，输出与新 expected `cmp` 不一致 exit 1——证明期望变化来自语义修复；修复版重生成后三者逐字节一致 exit 0（M4.md §1 对 2）。
- **逐字节一致**：`node docs/engineering/evidence/PF-OBS-02S/recompute.mjs` 两次运行 + 与落盘 `expected.json` 三者 `cmp` 全同；`expected.json` sha256 `839b295b…f8392c31`，`events.json` sha256 `e07ac72b…ffdfd292`，`snapshotId=e07ac72b6dfc16cd`（M4.md §2）。
- **手算↔脚本对照**：M3.md 逐项分子/分母/排除/未知与 expected 一致；脚本尾部断言 `unknownSampleRefs.length==nUnknown` 与「未知类 reason 不得入 excludedByReason」违反即 exit 1。
- **负例（派生性）**：/tmp 副本删除 ADJ-B07-1DUP → `cross_tree_duplicate` 诊断与 first_pass 排除项随之消失、分母不变（M8.md §3）。
- **口径不变声明**：所有比率/计数/中位数与 02S 冻结版一致；仅披露结构变化（§十二 勘误 8 条）。

## 验证证据

1. 质量门命令与退出码全记录见 `docs/engineering/evidence/PF-OBS-02S/M5.md`（typecheck exit 0；`npm run check` 691 pass/0 fail；`npm run docs:check` exit 0）与 `M9.md`（recompute 双跑、check-return、D1/D2 范围）。
2. 逐判据复算命令见 M3–M8 各文件内引用块（命令 + 退出码 + 关键输出）。
3. 边界：`src/plugin/tests/mcp 测试/models.json/.flow.json/docs:DESIGN.md/docs/kit` 零改动（M9.md）；真实 `agent-runs.jsonl`/`quota.jsonl` 零改动（M4.md §5）。
4. 独立复核提示：审计可直接重跑 M4/M6/M7/M8 中任一命令，或纯手工按 M3 抽复 ≥3 张卡。

## 变更文件

- `docs/engineering/plans/PF-OBS-02S-scorecard-v1.md`
- `tests/fixtures/scorecard/README.md`
- `tests/fixtures/scorecard/events.json`
- `tests/fixtures/scorecard/expected.json`
- `docs/engineering/evidence/PF-OBS-02S/recompute.mjs`
- `docs/engineering/evidence/PF-OBS-02S/M1.md`
- `docs/engineering/evidence/PF-OBS-02S/M2.md`
- `docs/engineering/evidence/PF-OBS-02S/M3.md`
- `docs/engineering/evidence/PF-OBS-02S/M4.md`
- `docs/engineering/evidence/PF-OBS-02S/M5.md`
- `docs/engineering/evidence/PF-OBS-02S/M6.md`
- `docs/engineering/evidence/PF-OBS-02S/M7.md`
- `docs/engineering/evidence/PF-OBS-02S/M8.md`
- `docs/engineering/evidence/PF-OBS-02S/M9.md`
- `docs/engineering/experience/GEN-PF-OBS-02S-FIX.md`
- `docs/engineering/tasks/交付-PF-OBS-02S.md`

## 派单预算

- 计划 40 + 延期 20 分钟；实际以宿主计量为准（本批为外部执行器子会话，无 `flow run` 台账行，遵循任务包红线）。交付含契约勘误、夹具重生成、recompute 修复、M1–M9 证据、GEN 提案与 D1/D2（+D3 记录）提交，未扩大范围；`npm install`（worktree 缺 node_modules）产生的 `package-lock.json` 一行噪音已 revert，未入库。

## 需要决定

- needs: lead
- blocking: false
- question: T-B11 类「全终态无交付标注无裁决」任务，确认按 §十二-1 勘误永远走 nUnknown（分母 10），还是要求 B1 实现批改判为「终态失败入分母」（分母 11、比率 9/11）并升 metricPolicyVersion
- options: A 维持本批勘误口径（数值不变，待裁决/补标注后再归类）；B 改为入分母并重生成期望、升版本再审计
- recommendation: A——v1 事实值语义要求「终态可判」才入分母，B 会把「交付事实」与「执行成败」混在一个字段里
- consequence: 选 B 需改契约 §五/§十二、重生成 expected、M3 重算并触发新一轮独立审计

## 未验证

- **原审计回执不在本工作区**：任务包 required_reading 指向 `docs/engineering/tasks/交付-PF-OBS-02S-AUD.md`，该文件在本 worktree 与 git 历史（`git log --all`）中均不存在——本批按任务包 F1–F9 判据原文执行修复；若审计正文含判据之外的细节，需 lead 补充后核对（未找到≠已排除）。
- **实现消费仍未验证**：契约 + 勘误尚无 `flow scorecard`/MCP 实现消费（B1/B2 批）；端到端负例（非法入参 exit 2）本批无入口。
- **B4 声明身份来源**：真实加载路径（models.json 或台账并集）未验证，夹具仍以内联 `declaredIdentities` 表达。
- **手算独立性**：M3 与脚本互为对照，脚本不变式已断言，但「纯手工 ≥3 卡抽复」属独立审计范围，本批未自任复核人。
- **跨平台**：仅 macOS arm64 + Node v24.14.1；夹具为静态 JSON、脚本只用 node:fs/crypto/path/url，理论无关，未实测其他平台。

## 自决记录

- 选择「不升版本 + §十二 可追溯勘误」路径处理 F1/F2 的口径补充：所有冻结数值不变，变更属新增可选披露字段与未定义情形补齐（契约 §一原文允许），并在 README/契约/回执三处同步该定性。
- 保留 `SC_FIXTURE_DIR` 并走 F8 的「改为真实使用并记录」分支：头注释/契约 §十/README 三处如实声明，M8 §2 留 env 重定位逐字节一致证据、§3 留负例——比删掉功能多保留审计重放能力。
- 未知类样本统一改走 `unknownSampleRefs` 并把不变式写成 recompute 尾部断言（nUnknown==清单长度、未知类 reason 禁入 excludedByReason），覆盖 delivery/first_pass/cost/lead 全部指标行，而非只修被点名的 running。
- events.json 给全部 39 条 run 补 `worktreeId:"wt-w1"`（跨树仅在裁决侧呈现 wt-w2），使 F4 的 run 类证据双 ID 要求由输入数据支撑而非脚本臆造。
- GAMMA 未归属行也输出 pendingDecisions/coverage：F2 要求「未决不得隐藏」优先于「未归属行从简」的旧结构。
- model_fit 的 `excludedByReason` 维持字符串/null 旧形（审计未点名），避免与 §六 表格口径产生新的未声明差异。
- 修复 T-B09 在 first_pass 的归类：原「未知 4 + excluded running」双列，现统一为「未知 5（含 running）+ excluded 仅 reassigned/cross_tree」，与 §四 nUnknown 定义（running 属未知类）严格一致，并在 M3 §2 说明差异来源。
- 旧回执 `交付-PF-OBS-02S.md` 追加「修订记录（勘误）」段（allowed_paths 内），修正其中「无环境依赖」相关表述并指向本批，不改写其历史正文与哈希引用。

## 需要人工复核

- §十二-1 的终态归属规则与「勘误不升版」处理是契约语义判断，需 lead/审计确认（同时已列入 `## 需要决定`）。
- 契约 status 仍标 FROZEN：若 lead 认为冻结文档不宜带修订段，可要求把 §十二 拆为独立勘误文件。
- 原审计回执文件缺失（见未验证第一条），请 lead 确认判据文本已覆盖审计全部 P1/P2 细节，或补发原文让本批对照收尾。

## 经验系统交付检查

- 采用：LESSON-GEN-003（独立复核实际结果）——据此修复后仍先复算（recompute 双跑 + 负例 + 旧脚本对照）再读 expected，红→绿与失败态原样写入 M4/M8（操作者台账：未查（本批候选由任务包注入）；项目台账：无命中；generic 库：LESSON-GEN-003 即本次注入候选）。
- 未采用：无（候选仅此一条）。
- 新增：2 条通用提案，已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-02S-FIX.md`（未改 `docs/kit`，是否 promote 由 lead 裁决）。

## 本次发现

- 触发信号：审计同时戳穿「文档声称无环境依赖但代码读 env」「诊断项硬编码」「计数与样本清单失去同步约束」三类问题，且修复轮引入的新披露字段需要防再漂移。
- 一句话结论：工具行为声明必须与代码一致并配负例锁死，统计契约的披露不变式必须写成生成器内机器断言（违反即非零退出），而不是留在文档措辞里。
- 证据：本批 `M8.md §2/§3`（env 重定位逐字节一致；删输入样本后诊断消失）与 `M4.md §1`（断言/参数错位以 exit 1 先行捕获，后绿 exit 0）。
- 适用范围：黄金夹具生成器、契约冻结批证据工具、任何「数字+清单」成对披露且要求第三方独立复算的统计输出。
- 失效条件：输出本身允许非确定并已明示时；字段组合极简、评审可全覆盖时；或不变式待重定义（先改契约再改断言）时。
- 复核日期：2027-03-04。

## 建议

- auditor 以 read-only 执行器对本批复跑 M4/M6/M7/M8 命令并纯手工抽复 ≥3 张卡（LESSON-GEN-003 口径），重点核对 §十二 勘误与 expected 是否仍互相一致、以及本回执「未验证」第 1 条缺失审计原文的影响面。
- B1 实现批开工前先把 `## 需要决定` 的 A/B 裁决落进任务包，避免实现侧自行选边。
- 批次验收按「一批一记录」收：本批 D1（de2597e）/D2/D3（post-commit 记录）+ 前批 02S 三提交可合并为一条观测台 S 验收记录，gate 由主会话决定后执行。
