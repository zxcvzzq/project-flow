---
title: 交付-PF-OBS-02S
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, cc-qwen38-flash)
last_verified: 2026-12-04
verified_against: 67e1bd4
---

# 交付-PF-OBS-02S · scorecard.v1 契约与手算夹具

## 一句话结果

冻结 `scorecard-metrics.v1` 只读契约（请求白名单、响应信封、事实值 `{value,state,reason,evidenceIds}`、模型卡键 role×agent×requestedModel×effort（auto 保留、served 另列）、lead 卡键 batchId×leadId、30 天窗左闭右开、N<10 不排名、无总分不改路由），并交付全合成事件夹具（37 个窗口内 attempt、7 卡 × ~9 指标 + 3 lead 批行）与其黄金期望输出；期望由确定性脚本从输入生成、多次逐字节一致，八类必选手算指标逐项列分子/分母/排除/未知并与 `expected.json` 完全一致；未写实现代码、未碰 src/plugin/真实台账、未 push、未跑正式 gate。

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
- `docs/engineering/experience/GEN-PF-OBS-02S.md`
- `docs/engineering/tasks/交付-PF-OBS-02S.md`

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| M1 | 通过。契约 §二请求白名单（其余键拒绝）；§三信封含 schema/asOf/snapshotId/projects/modelCards/leadBatches/coverage/evidence/diagnostics/nextCursor；§四事实值四态且 unknown/conflict→null、完整枚举才可为 0；§五模型卡键与 auto/served 规则；§六 lead 键与不可核实→leadId:null；30 天左闭右开、N≥10 阈值、无总分分别落 §二/§五/§九 | `docs/engineering/evidence/PF-OBS-02S/M1.md` |
| M2 | 通过。夹具覆盖四角色、synth-a 跨角色/effort、两次 attempt、quota 换人（T-B10）、缺回执（T-B04）、缺价格（T-B14）、已撤销 finding（F-P2C/F-RA7）、跨树同一裁决（blob-77aa）、币种不同（USD/CNY）、N=0/1/9/10、窗口端点；输入/期望均 JSON，字段含义在 README §2–§3 | `M2.md + tests/fixtures/scorecard/**` |
| M3 | 通过。交付率 9/10、一次通过 5/7、返工 3 轮、P0/P1/P2=1/2/1（B1；auditor 有效发现分列 1/3/1、漏检 1）、超时/quota 各 1/15、ALPHA 估时偏差中位 0.00/绝对 0.10（N=6）、BETA 0.10/0.30、批次返工 3/14 与 2/9、决策延迟中位 60/45 + 转交 30，均列分子/分母/排除原因/未知，与 expected.json（sha `4b6e3742…c8d8d111`）逐字段一致 | `M3.md + expected.json` |
| M4 | 通过。同一输入两次+落盘共三次读取逐字节相同（cmp + sha256）；无时钟/网络（脚本源码检索留痕）；脱敏 grep 0 命中；真实 agent-runs/quota 零改动；docs:check 通过 | `M4.md` |
| M5 | 通过。typecheck exit 0；npm run check exit 0（691/691 ≥ 691）；docs:check exit 0；D1（契约+夹具 `67e1bd4`）/D2 全在 allowed；check-return 以 setup `560416d` 为 base exit 0；未 push、未跑正式 gate | `M5.md + logs` |

## 验证证据

1. **红→绿对（先红后绿）**：`recompute.mjs` 首跑即先红——路径层数错误 **exit 1**（`ENOENT … /docs/tests/fixtures/scorecard/events.json`，原样输出见 M4.md §1）；修正 dirname 层数后同命令后绿 **exit 0**，且两次运行 `cmp` 逐字节一致。次对：`check-return --base=560416d` 首跑 **exit 2**（`receipt not found`）；回执初稿 **exit 1**（CR-06 红绿顺序词缺失 + CR-13 需要决定非六字段/非"无"，errors=2）；修复后 **exit 0、errors=0**、warnings=2（均为 CR-12 回执自指/M5 未提交，同 A2 先例）。
2. **口径一致性核对**：手算与脚本对照发现并修正 2 处：quota 重派任务（T-B10）的裁决不应计入原卡 first_pass 分母（den 8→7）；T-D01 裁决事件缺失致 B3 一次通过率 null（补 ADJ-D01-1）。修正后重生成期望并复核端点/去重/未知语义（M3.md）。
3. **质量门命令与退出码**：见 `M5.md`（typecheck/check/docs:check/ledger 不变/diff 范围）。
4. **B1/B2 行为不变**：`src/core/model-routing.ts`、`src/core/agent-runs.ts` 与全部测试文件零改动（`git diff 560416d..HEAD --stat -- src tests/*.test.ts` 为空，留痕 M5.md #5）；既有 691 条测试全绿即路由与台账行为回归通过。

## 派单预算

- 计划 40 + 延期 20 分钟；实际以宿主计量为准（台账由 `flow runs` 查询）。交付含契约、夹具、生成脚本、5 份证据、GEN 提案与两次提交（D1/D2），未扩大范围。

## 需要决定

无

## 未验证

- **实现消费未验证**：`expected.json` 是冻结黄金样例，但尚无 `flow scorecard`/MCP 实现消费它（属 B1/B2 批）；契约与实现的一致性待实现批复跑本夹具。
- **B4 声明身份来源**：v1 中"配置声明但零运行也出卡"依赖实现如何枚举声明身份（models.json 或台账并集）；夹具以内联 `declaredIdentities` 表达，真实加载路径未验证。
- **手算独立性**：M3.md 数值以脚本输出反向核对过（先手算设计、后脚本对照修正），但脚本与未来实现的对照属独立审计范围；建议 auditor 纯手工抽复 ≥3 张卡。
- **跨平台**：仅 macOS arm64 + Node v24.14.1；夹具为静态 JSON，理论无关，未实测其他平台。

## 自决记录

- 生成脚本 `recompute.mjs` 放证据目录而非夹具目录/`tests/`：避免夹具目录混入可执行代码，且脚本属"手算证据的可复执行具"；README 引用其路径。
- 比率统一四舍五入 4 位、数组按 ID 字典序、中位数偶数 N 取中间两值平均：为逐字节可重复而冻结，写入 README §4 与契约 §十。
- `cost USD` 取 partial + 已计价子集和（而非 null）：既满足"未知不当 0"又保留已知范围；partial 语义在契约 §四/§七写死。
- N<10 阈值锚定 `delivery_rate.denominator`（有效 N）而非观测任务数：排除项（running/重派）不应救活排名资格。
- 预算行口径更名 `task_dispatch_to_verdict_pair`：数据与声明口径对齐（见 GEN-PF-OBS-02S-2），重生成期望与全部哈希引用。

## 需要人工复核

- 任务包 `需要决定` 块含 `needs: lead / blocking: true` 但 question/options 为空、正文写"待你决定 0 项"——两处矛盾，疑为派单生成缺陷；本批未擅自补写问题。
- 契约 §五将 rankingEligible 绑定交付率分母的口径由 lead 确认（阈值 10 本身来自上位计划）。

## 经验系统交付检查

- 采用：LESSON-GEN-003（独立复核）——据此把复算脚本+逐字节比对+红→绿对作为证据交付，并在 M4.md 给审计可直接复跑的命令（操作者台账：未查（本批由任务包注入候选）；项目台账：无命中）。
- 未采用：无（候选仅此一条）。
- 新增：2 条通用提案，已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-02S.md`（未改 `docs/kit`）。

## 本次发现

- 触发信号：契约先行批需要"逐项可人工复算"的多指标黄金夹具（>50 个指标条目、多排除分支）。
- 一句话结论：期望输出应由只读输入的确定性生成脚本产出并与手算文档互相印证，纯手算在该规模下必漏内部矛盾。
- 证据：手算/脚本对照暴露 2 处纸面未发现的口径矛盾（详见 M3.md 与 GEN-PF-OBS-02S-1）。
- 适用范围：契约冻结、评分口径、回归夹具等需第三方独立复算的统计样例。
- 失效条件：指标 <5 且分支单一，或生成脚本本身未经独立复跑时。
- 复核日期：2027-03-04。

## 修订记录（勘误 · PF-OBS-02S-FIX · 2026-12-04）

- 本回执与其证据 M1–M5 已由后续批 **PF-OBS-02S-FIX** 按独立审计 F1–F8 修订（该批 M1–M5 已重写为本批版本）：T-B11 终态归属规则（nUnknown、分母仍 10）、`unknownSampleRefs[]` 披露、pendingDecisions 纳入规则（DEC-6/DEC-7 可见）、model_fit 完整投影、evidence `projectId/worktreeId`、coverage 字段名统一、卡键字典序、diagnostics `projectId`——落点见契约 §十二 勘误表。
- 「验证证据」#1 中「无时钟/网络（脚本源码检索留痕）」的表述当时不完整：旧 recompute 头注释 “no env” 与代码实际的 `SC_FIXTURE_DIR` 读取矛盾（F8），已改为如实声明并留真实使用与负例记录（新 M4/M8.md）。
- 本回执引用的 `expected.json` sha `4b6e3742…c8d8d111` 与 `events.json` sha `f08e6b19…047c4` 为修订前状态；勘误后终值为 `839b295b…f8392c31` / `e07ac72b…ffdfd292`（新 M2.md）。
- **冻结数值零变化**（交付率 9/10、一次通过 5/7、批次返工 3/14 与 2/9 等），「逐条判据」表结论在披露结构修订后仍成立；如有出入，以 PF-OBS-02S-FIX 回执与契约 §十二 为准。
- 结论仅适用于 PF-OBS-02S + PF-OBS-02S-FIX 两批的冻结范围（合成夹具与契约文本），实现批 B1/B2 仍须按勘误后口径复核。
