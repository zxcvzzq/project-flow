---
title: 交付-PF-OBS-01B1-L
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, cc-qwen38-flash / qwen3.8-flash, effort high)
last_verified: 2026-12-04
verified_against: 9be352c
---

# 交付-PF-OBS-01B1-L · 按批次投影 lead 决策质量

## 一句话结果

新增独立模块 `src/core/scorecard-lead.ts`（纯函数、无时钟/IO/env）：从冻结事实集解析并投影 `leadBatches[]` 行与其证据引用，在固定 asOf 下与 FIX 后 `expected.json` 的 leadBatches **逐字节一致**（含键序与数组序），复现 §十二 F1–F5 全部 FIX 后口径（pending 可见性、model_fit 完整投影、未知类不变式、跨树去重、lead 未归属不借用、三级 coverage），并以 23 条定向测试覆盖重放反例与稳定性；typecheck / npm run check（714/714）/ docs:check 全绿；未写 modelCards、CLI/MCP 入口或归因台账，未 push、未跑 gate。

## 变更文件

- `src/core/scorecard-lead.ts`
- `tests/scorecard-lead.test.ts`
- `docs/engineering/evidence/PF-OBS-01B1-L/M1.md`
- `docs/engineering/evidence/PF-OBS-01B1-L/M2.md`
- `docs/engineering/evidence/PF-OBS-01B1-L/M3.md`
- `docs/engineering/evidence/PF-OBS-01B1-L/M4.md`
- `docs/engineering/evidence/PF-OBS-01B1-L/M5.md`
- `docs/engineering/experience/GEN-PF-OBS-01B1-L.md`
- `docs/engineering/tasks/交付-PF-OBS-01B1-L.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | events `e07ac72b…` / expected `839b295b…` / 模块 blob `c511c1c1…`（9be352c），asOf 固定 2026-12-04T00:00:00Z | leadBatches 全部字段与金本一致；batch×lead 分键；交接可追溯 | deep+byte 双重相等通过；3 行 [ALPHA,L-1,20]/[BETA,L-2,10]/[GAMMA,null,3]；未归属行 leadId null、全 unknown、lead_unattributed 排除、pending 仍列；recompute 现跑与落盘 cmp 0（同口径） | `node --test tests/scorecard-lead.test.ts` exit 0；recompute\|cmp exit 0 | `M1.md` |
| M2 | 同上 | 六项指标复算与剔除口径一致 | 手工逐项推导（返工 3/14、2/9；估时中位 0/0.1、0.1/0.3；决策延迟 60/45；升级 30/unknown；fit 三条；自评/后增需求(planned≤0)/外因(quota、manual_resume)按契约剔除），与金本一致；无裁决背书的退回声明与跨批错挂样本不进分子（合成反例通过） | 同上（测试 M2×6 条 + M3 pending 断言） | `M2.md` |
| M3 | 同上 | 未知/分母/来源逐项披露，禁猜文本 | nUnknown==unknownSampleRefs 全指标通过；未知类 reason 零出现；DEC-3/6/7 全可见（含未归属行）且 12420/9480/8040；DEC-6 缺接收只限升级事实；用户等待与转交分列；escalation 只认结构化字段（补字段→22.5 反证）；lead 证据 55 条逐条等于金本 evidence 条目，排除/未知可展开 | 同上（测试 M3×4 条 + 证据链测试） | `M3.md` |
| M4 | 同上 + /tmp 变异副本 | FIX 口径核对；重复/跨树、错归属、独立审计重放稳定 | 删 DUP→排除消失、3/14 不变；GAMMA 翻转→0/3 与 0.1333 真值（归属由事实驱动）；FIT 翻转降级仍披露；双跑逐字节一致、输入不变、asOf 后移 waiting 精确 +60；变异反证：去重删除→exit 1（3 红）、fit 强制降级删除→exit 1（1 红，且如实记录金本对此变异不红的原因） | `node --test …` exit 0；变异 exit 1×2 | `M4.md` |
| M5 | 本 worktree（node_modules 就绪，Node v24.14.1） | 定向+全量+文档门通过；固定 SHA/命令/退出码/红绿/契约 blob/白名单留痕 | 先红（模块未建 exit 1）后绿（exit 0）；typecheck 0；check 714/714 0；docs:check 0；check-return（base 4337f54）见 M5.md；diff ⊆ allowed_paths | 见 `M5.md` 全记录 | `M5.md` |

## 验证证据

完整命令与原始输出摘录见 `docs/engineering/evidence/PF-OBS-01B1-L/M5.md`。先红后绿（真实发生）：

1. **红**：写完测试后、建模块前执行 `node --test tests/scorecard-lead.test.ts` → **exit 1**（`ERR_MODULE_NOT_FOUND: Cannot find module .../src/core/scorecard-lead.ts`）。
2. **绿**：实现并修正后同命令 → **exit 0**（23 pass / 0 fail）。
3. 变异反证两组（/tmp 副本，均 exit 1）与生成器重放 `cmp` exit 0，见 M1/M4.md。
4. `npm run typecheck` exit 0；`npm run check` exit 0（714 pass / 0 fail；本批新增 23 条）；`npm run docs:check` exit 0。
5. 边界：`git diff --name-only 4337f54..HEAD` 与 D2 未跟踪文件全部 ⊆ allowed_paths；冻结夹具零改动（哈希仍为 M1.md 记录值）；未触碰 models.json/.flow.json/gate.json/真实台账/review/plans。

## 派单预算

- 计划 35 + 延期 15 分钟（source: package，confidence medium；primary cc-qwen38-flash，替补 codex-sol）。实际以宿主计量为准：本会话由外部执行器直启，`agent-runs.jsonl` 无对应行（AGENTS.md：外部子会话信息入回执，不伪造台账）。执行模型 qwen3.8-flash（effort high），1 次调用/单任务。交付含模块、测试、M1–M5 证据、GEN 提案与 D1/D2 提交；未扩大范围，未用延期额度判定依据（以宿主时钟为准）。

## 需要决定

- needs: lead
- blocking: false
- question: 批次预算跨 ≥2 个 `measurementScope` 时估时中位数的契约口径未定（金本夹具单 scope 未暴露；recompute 字面忽略 scope，本模块选择「不混排→unknown+multi_scope_not_comparable 排除」）——是否维持本口径并写入契约 §六，还是改为按 scope 出多条指标条目（结构变更）或维持 recompute 字面（混排）
- options: A 维持本实现（拒绝混排、如实披露，数值在单 scope 下与金本逐字节一致）；B 每 scope 一条 estimate 指标（需动 expected 结构与 §十二）；C 跟 recompute 字面混排
- recommendation: A——与 §六「跨 scope 不混排」原文一致且无造数；由 B1 汇合包在信封层统一落地
- consequence: 选 B/C 需改契约与本模块并重跑金本对照；A 无冻结数值影响（夹具行为不变）

## 未验证

- **卡片侧证据钻取**：返工未知样本（T-B04/B05/B09/B11/P05）的钻取链落在 `E-run-*`（agent_run 类），该 kind 属 B1-M/信封维度，本包未生成也未验证（非猜测，按 non-goals 边界保留）。
- **真实事实集消费**：`flow scorecard`/MCP 入口未实现（B1 批）；本模块仅按冻结合成夹具验证，真实 `agent-runs.jsonl`/回执链路的坏行率（`ledgerInvalid` 恒 0 的声明范围）待 B1 接线后验证。
- **多 scope / 多币种实际形态**：夹具单 scope；多 scope 分支仅合成测试覆盖（M4.md §5），`still_pending` 与 pending 交互在更多样本下的分页表现属信封批。
- **跨平台**：仅 macOS arm64 + Node v24.14.1；模块为纯 JS/TS 计算，理论无关，未实测其他平台。
- **lead 于 D2 的 setup 复验**（M5 判据后半句）由 lead 执行，本包只自证 check-return 结果。

## 自决记录

- 采用「逐字节相等 + deep-equal」双断言而非仅 deep-equal：冻结键插入序与数组序，防止语义等价的顺序漂移破坏 recompute 双跑承诺。
- 未归属行 `modelFitReviews` 跟随 recompute 字面输出 `[]`（契约 §十二-2 只强制 pending 可见；GAMMA 金本无 fit 样本，行为一致）；若未来金本出现「未归属批次带 fit」的样本，需要 lead 先定口径（已列入需要人工复核）。
- 证据集比指标 `evidenceIds` 更宽：按 §八「分母/排除/未知样本必须可展开到证据 ID」补 derived 条目（E-adj-DUP、E-budget-T-B12/T-B06、E-decision-DEC-3/6/7）；直接引用未解析即抛错，派生引用无键则跳过并在 M3.md 记录原因。
- 多 scope 拒绝混排（保守披露）而非跟随 recompute 字面混排：契约原文优先于生成器字面，单 scope 下两者输出一致（M4.md §5，并上升为「需要决定」）。
- 解析层把「重复 (batchId, leadId) 行」与「重复 budget taskId」判为输入错误：证据主键必须唯一，静默合并会制造不可钻取的引用。
- `ledgerInvalid` 恒 0 并注明：坏行拦截在 `parseLeadFacts`（抛错即止），本模块没有「带病统计」路径。

## 需要人工复核

- 未归属批次若出现 model_fit 样本，`[]` 抑制还是披露需 lead 定夺（本批无此样本，两可）。
- 变异反证显示金本无法锁死「fit 强制降级」分支（输入恰为 unknown），锁靠合成测试——审计请复跑 M4.md §4 的两组变异命令确认。
- 本模块对 B1 汇合包的 API 面（`parseLeadFacts`/`projectLeadBatches`/`buildLeadEvidence` 三导出）即约定接口；信封若要重命名或改入参形状，由 B1 owner 决定。

## 经验系统交付检查

- 采用：L-001（对两条入口使用同一输入检验判定一致）——据此以「本模块 vs 冻结 recompute 生成器」双入口同输入（events 一份）对照，`cmp` exit 0 逐字节一致（M1.md）；另以双跑与输入不变断言自证确定性。项目台账：L-001 命中如上；操作者台账：无命中（任务包检索记录）；generic 库：无本批命中注入。
- 未采用：无新增（任务包 rejected 的 OP-003 复核同意——本单确无 hook 安装）。
- 新增：1 条通用提案，已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-01B1-L.md`（未改 `docs/kit`，是否 promote 由 lead 裁决）。

## 本次发现

- 触发信号：金本逐字节重放测试全绿时，一处「未复核即强制降级」的关键语义变异（直传原值）未使金本测试变红，只因夹具输入该字段恰好已是降级后的取值。
- 一句话结论：黄金样例重放锁得住数值与结构漂移、锁不住「被输入取值碰巧掩盖的分支」；覆盖/去重/降级类语义必须另配合成翻转与源码变异反证，并把「某变异不使金本变红」的事实如实写进证据而不是略过。
- 证据：本批 M4.md §2/§4（变异一去重→3 条红 exit 1；变异二降级直传→1 条红 exit 1 且金本不红的归因记录）。
- 适用范围：以 golden fixture 为验收口径的任何纯计算模块，尤其字段映射含「条件强制覆盖」语义者。
- 失效条件：金本样本已枚举该分支的全部输入取值，或验收只要求语义等价并另有分支级覆盖率门时。
- 复核日期：2027-03-04。
