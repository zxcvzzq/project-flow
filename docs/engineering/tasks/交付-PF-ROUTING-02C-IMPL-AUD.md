---
title: 交付 · PF-ROUTING-02C-IMPL-AUD 冻结策略 v1 纯评分器独立审计
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: 332b2d26a79a6ec87f3def91616ef9a307afaf3d
---

# 交付 · PF-ROUTING-02C-IMPL-AUD 冻结策略 v1 纯评分器独立审计

## 一句话结果

ACCEPTED——先独立手推并以独立评分器重算 02C0 冻结金本（29 查询/39 候选行/593 项严格比对 0 失配，先于实现输出），再逐位核对实现（564 项 0 失配）；+7/+2/分差 4→64.17%（43/120+77/120）手算成立；M3/M4 场景逐项复现；先红后绿在 setup 3041457（红 exit 1）与 D1 字节（绿 exit 0）独立复现，负零与 1-ulp 修复确为真实缺陷；D2 快照 check-return 0 errors、定向 4/4、全量 695/695、契约 blob 与白名单合规；另造 12 组反例发现 1 项 P2 + 3 项 P3 夹具外语义问题，上升 lead，不影响冻结契约内结论。

## Review conclusion

ACCEPTED —— C1–C5 全部有可复现证据且达成；冻结夹具内实现与金本逐位一致、交付链合规；未验证项与 P2/P3 发现均属夹具外/后续批次语义，不改变本批（未接线纯模块对冻结契约）结论。

## 变更文件

`docs/engineering/tasks/交付-PF-ROUTING-02C-IMPL-AUD.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C1.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C2.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C3.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C4.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C5.md`
`docs/engineering/experience/GEN-PF-ROUTING-02C-IMPL-AUD.md`

## 逐条判据（Criterion coverage）

输入与版本统一：cases.json blob `ddf74253…`、expected.json blob `52764345…`（setup 与审计 HEAD 相同）、policy `PF-ROUTING-02C0/v1`；审计树 HEAD `9560579`，对象 D2 `332b2d2`、D1 `aded4d2`、builder setup `3041457`；darwin / node v24.14.1。

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| C1 | 冻结 cases/expected + policy；独立评分器先于实现 import | 29 查询/39 行/全字段/注记 0 失配，不先读实现输出拟合 | Phase1 独立 vs 金本 593 项严格比对 0 失配；Phase2 实现 vs 金本 564 项 0 失配；交叉 312 项全等；注记按声明键一致 | `node /tmp/pf-02c-aud-20261204/recompute.mjs` exit 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C1.md` |
| C2 | M1/on-time-bonus、M1/extended-accepted、M2/adaptive+fixed | +7、+2、分差 4→64.17%（43/120+77/120）、0.85/0.15、固定保序 | 手算分数推导成立；全精度实测一致；固定 primary=a/fallback=[b]/P=[1,0]；EPS=0 强化副本闭合转录忠实（39 行逐位） | recompute.mjs exit 0；strict 副本 exit 1（仅精确分数锚点 1-ulp，见 C2 §5） | `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C2.md` |
| C3 | M3 全部 13 任务 + 5 查询、M4 6 查询、M1/caps、M4/neutral | ±1ms 闭区间、最近五、别名合并、四重隔离、quota/auth 中立、截断去重逐项复现 | 逐任务裁定表三方（手推/独立器/实现）一致；excluded 8 项、eligibleTaskOrder 6 项、knownAt 演进 64.17→67.34→79.73 复现 | recompute.mjs exit 0；定向测试 exit 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C3.md` |
| C4 | setup 3041457 归档树 + D1 测试 blob 7b920ce1；审计工作树（src/tests blob==D1） | 同一测试红 exit 1、绿 exit 0；负零/1-ulp 独立验证；另造反例留原始输出 | 红 ERR_MODULE_NOT_FOUND exit 1、绿 4/4 exit 0；−0 与结合律 1-ulp 独立演示成立；12 组反例原始输出留档（P7/P8/P9 上升） | 红 exit 1 / 绿 exit 0；counterexamples.mjs exit 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C4.md` |
| C5 | D1/D2 提交、D2 git clone 快照、setup git clone | D1 仅评分器+测试、D2 仅证据/回执/GEN；check-return/定向/695 复跑；白名单/契约 blob；P0–P3 | D1 2 路径、D2 7 路径实测；9 路径⊆allowed、forbidden diff 空、契约 blob 未动；check-return exit 0（0 errors/1 结构性 warning）、定向 4/4、695/695、基线 691/691、docs 绿；P0/P1 无、P2×1、P3×3 | check-return 0；npm run check 0；基线 node --test 0；docs:check 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL-AUD/C5.md` |

## 验证证据

先红后绿（本审计真实重跑，同一测试字节 blob `7b920ce1bf303bfa6998834fd09a841f1c6d377f`）：

```
$ cd /tmp/pf-02c-aud-20261204/red && node --test tests/routing-policy-v1.test.ts   # setup 3041457 归档树，目标模块不存在
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/private/tmp/pf-02c-aud-20261204/red/src/core/routing-policy-v1.ts' imported from /private/tmp/pf-02c-aud-20261204/red/tests/routing-policy-v1.test.ts
ℹ pass 0 / fail 1
exit code = 1（红）

$ node --test tests/routing-policy-v1.test.ts   # 审计工作树（src/tests blob 实测 == D1）
✔ PF-ROUTING-02C-IMPL: 29 queries / 39 candidate rows / all fields match frozen policy v1
✔ independent anchors: +7, +2 and score gap 4 -> 64.17% (exact 43/120 + 77/120)
✔ negative inputs raise named errors instead of silently mis-scoring
✔ byte-stable for identical input and the two entry points agree (L-001)
ℹ tests 4 / pass 4 / fail 0
exit code = 0（绿）
```

其余关键命令与退出码（原始输出见各证据文件）：
- `node /tmp/pf-02c-aud-20261204/recompute.mjs` exit 0：Phase1 {29,39,593,mismatches:[]} → Phase2 {29,39,564,mismatches:[]} → 交叉 312 OK；字节稳定 sha256-16 `7b1dc4f0fb0f50c8` 与回执一致。
- `node /tmp/pf-02c-aud-20261204/counterexamples.mjs` exit 0：P1–P12 原始输出（C4 §4）。
- D2 git clone：`check-return --base 30414570…` exit 0，`{"ok":true,"summary":{"errors":0,"warnings":1}}`，唯一 warning 为回执自身路径的结构性 CR-12（`src/commands/check-return.ts:344` 过滤回执自身，独立核实）；`npm run check` exit 0，695/695；定向 4/4 exit 0。
- setup git clone：`node --test tests/*.test.ts` exit 0，691/691（695=691+4 闭合）。
- `npm run docs:check`（D2 树）exit 0「文档校验通过」。
- 白名单/契约：`git diff --name-only 3041457 332b2d2` 9 路径⊆allowed；forbidden diff 空；cases/expected blob setup==HEAD。
- 本回执自检：`check-return --base 9560579` exit 0，0 errors、1 warning（同款结构性 CR-12，回执自身路径）。
- 未 push、未 gate、未改台账/冻结契约/任务包；本审计只写 allowed_paths 内 7 个文件。

## 独立反例

12 组全新合成输入（非夹具），原始输出留 C4 §4：P1 循环更正、P2 目标为 attempt、P3 目标缺失、P4 跨身份更正——均不静默生效、原事实保留（通过）；P5 同 eventId 内容冲突保留首条（实现语义确认，夹具空白仍在）；P6 无 ACCEPTED 的 bonus=0（通过）；P7 双裁决无 supersedes 被求和（F-AUD-01）；P8 ACCEPTED 无有效交付被吞 +4（F-AUD-02）；P9 未知 outcome 静默 0（F-AUD-03）；P10 −0 演示；P11 1-ulp 结合序演示；P12 未知 query/scenario 具名错误（通过）。

## 发现分级与建议

| ID | 级 | 位置 | 事实 | 影响 | 建议 |
|---|---|---|---|---|---|
| F-AUD-01 | P2 | src/core/routing-policy-v1.ts:411-429；反例 P7 | 多条 lead 已核实裁决无 supersedes 链接时求和（Q=0）；政策字面「最新有效裁决」应取最新（Q=−4） | 冻结夹具不触发；C-JOIN 接真实事件若漏 supersedes 链接会静默错分 | lead 在 C-JOIN 前裁定语义并补夹具/明文政策（见「需要决定」） |
| F-AUD-02 | P3 | src:419；反例 P8 | ACCEPTED +4 也被 hasValidDelivery 闸门约束；政策仅在 Q 超预期行写明交付闸门 | 方向保守、金本无约束的读法差 | lead 确认意图，注记政策或源码 |
| F-AUD-03 | P3 | src:253、src:214；反例 P9 | 未知 outcome 静默 0；非法 recordedAt NaN→0 按 epoch 可见 | JOIN 消费真实事件时拼写/日期错误不可见 | JOIN 边界做词表/日期校验或具名错误 |
| F-AUD-04 | P3 | src:550；C1 §5 | query.asOf 覆盖而 knownAt 缺省时 knownAt 仍取 clock.asOf；注记比对为声明键口径（实现多输出零值键） | 夹具不触发；口径需知悉 | 文档化默认规则与比对口径 |

P0/P1：无。

## 未验证

- builder 实际执行模型/会话的台账核验：本审计树 `flow runs --task=PF-ROUTING-02C-IMPL` 实测 total:0（施工台账在原施工树），需 lead 在原树比对 attempt 模型与本审计位（qwen4-max）不同。
- F-AUD-01/02/03/04 的夹具外语义裁定：属 lead/后续批次，本审计只给事实与建议，不代裁。
- 「同 eventId 内容不一致」的政策语义：实现 keep-first 已经反例 P5 实测，但夹具无该用例、政策未明文冻结——仍是夹具空白，非已排除。
- 真实事件映射、生产接入、现行抽样种子与实抽：施工包 non-goals，未验证。
- 跨平台/CI：仅 darwin / node v24.14.1 实测。
- 正式 gate、批次 review pack、验收裁定：归 lead，本审计未运行、不代跑。
- 注记「全键集相等」：本审计与施工比对均为金本声明键口径（C1 §5），未做全键集相等断言。

## 自决记录

- 决定：基线/check-return 复跑用 git clone+checkout 而非 git archive。理由：check-return 需 git 历史；归档树使依赖 git 元数据的用例伪失败（实测 690/691 vs 691/691）。影响：避免误判基线缺陷；教训写入本次发现与 GEN 候选。
- 决定：转录忠实性用 /tmp 强化副本（EPS=0）闭合，不改仓库测试。理由：只读边界内可强化不可放宽；副本非交付物。影响：39 行逐位闭合；另独立发现精确分数锚点与金本双精度 1-ulp 差（C2 §3/§5），如实记录。
- 决定：独立评分器按政策字面实现「最新裁决唯一」与「+4 不带交付闸门」，与实现的差异作为发现上升而非拟合实现。理由：C1 独立性要求。影响：夹具内 0 失配不受影响；P7/P8 成为 F-AUD-01/02。
- 决定：不 commit、不 push、不 gate；回执与证据留在工作树由 lead 封包。理由：auditor 只读边界与红线。影响：check-return 自检的 untracked 证据经 git status 计入 actual，不影响判定。

## 需要人工复核

- lead 裁定 F-AUD-01（P2，C-JOIN 前必须定语义）；F-AUD-02/03/04（P3）确认意图与文档化。
- lead 在原施工树台账核验 builder attempt 模型/会话与本审计位不同（本树台账为空，无法就地核验）。
- 本回执 check-return 自检预期出现与施工回执相同的结构性 CR-12 warning（回执自身路径），非虚报，勿当缺陷处理。
- 正式 gate、review pack、验收与合入由 lead 执行；模块未接线，回滚点=revert D1/D2。
- 两份 GEN 候选（施工 GEN-PF-ROUTING-02C-IMPL、审计 GEN-PF-ROUTING-02C-IMPL-AUD）是否 lesson add/promote 由 lead 裁定。

## 需要决定

- needs: lead
- blocking: false
- question: 多条 lead 已核实裁决之间无 supersedes 链接时，Q 应取「最新有效裁决」单条（政策字面），还是允许求和（现实现），还是要求裁决改判必须携带 supersedes 否则后到裁决无效？
- options: A 最新优先（改实现+补夹具）；B 维持求和（明文政策并补夹具）；C 无 supersedes 的后到裁决视为无效更正（保留首条，补夹具）。
- recommendation: A 或 C——与政策「最新有效裁决」「更正不得静默生效」的字面一致；B 需先改政策文本。
- consequence: 本批 ACCEPTED 不受阻，但 C-JOIN 派单前必须裁定；不裁定则 C-JOIN 接真实事件时，漏链接的裁决改判会被静默求和错分（反例 P7：Q=0 而非 −4），污染历史分与路由概率。

## 经验系统交付检查

- 采纳：LESSON-GEN-003「独立重开输入，不依赖成功摘要」——独立手推+独立评分器先于实现输出运行（recompute.mjs Phase1 在 import 实现之前），金本/实现/独立器三方比对，不依赖施工回执的成功摘要。
- 排除：无新增排除（任务包未注入其他候选）。
- 新增：1 条六字段发现（见下节），脱敏写入 `docs/engineering/experience/GEN-PF-ROUTING-02C-IMPL-AUD.md`（仅提案，未改 docs/kit、未动台账）。

## 本次发现

- 触发信号：审计在旧提交上复跑套件，临时树用归档解包生成，个别与版本控制状态相关的用例失败而其余全绿
- 一句话结论：基线复跑树必须保留 git 元数据（clone+checkout），归档树只适合跑不依赖 git 的纯计算测试，否则环境伪失败会被误记为基线缺陷
- 证据：同一基线提交，归档树套件 690/691（查询仓库状态的用例断言 object≠boolean），git clone 树 691/691 全绿；差异仅为 .git 存在与否（C5 §3）
- 适用范围：任何在临时目录复现历史提交测试/门禁的审计与回归场景
- 失效条件：被测套件完全不读取 git 元数据，或复跑工具显式支持无仓库模式
- 复核日期：2027-06-04
