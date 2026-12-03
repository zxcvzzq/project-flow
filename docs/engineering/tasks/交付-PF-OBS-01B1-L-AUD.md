---
title: 交付-PF-OBS-01B1-L-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, cc-qwen4-max-ro / qwen4-max, effort high)
last_verified: 2026-12-04
verified_against: e1f36b7
---

# 交付-PF-OBS-01B1-L-AUD · 按批次投影 lead 决策质量 · 独立审计

## Review conclusion

ACCEPTED —— M1–M5 全部经独立重算/重放取证满足：契约推导重算与金本 0 语义差异，D2 快照模块输出逐字节一致，质量门（23 定向 / 714 全量 / docs:check / check-return base 4337f54）独立复跑全绿，三组变异与负例确认断言真实生效；仅 P3×3（两项为 builder 已披露的契约缺口，一项审计新观察），均不阻断本批。

## 一句话结果

以独立临时实例（/tmp 克隆 D2 e1f36b7 + 变异副本）和审计自写契约推导脚本重做 M1–M5：leadBatches 全部字段与 FIX 后金本一致（语义 0 mismatch + 字节相等），55 条 lead 证据逐条等于金本条目，六项指标/五类披露/不变式/重放稳定性全部独立确认，交付边界 9 文件合规、冻结夹具零改动；发现 P3×3、无 P0–P2，建议裁决 ACCEPTED，两项契约口径留 lead 在 B1 汇合前决定。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01B1-L-AUD.md`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/M1.md`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/M2.md`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/M3.md`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/M4.md`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/M5.md`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/scripts/independent.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/scripts/module-replay.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-L-AUD/scripts/replays.mjs`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | events e07ac72b…/expected 839b295b…（sha256 独立复核）；D2 e1f36b7 克隆；asOf 2026-12-04T00:00:00Z | 独立重算 leadBatches 全部字段；批次×lead 分键、交接可追溯 | 审计契约推导脚本 0 语义差异（reason 按语义一致性校验）；模块字节+deep 相等；3 行 [ALPHA,L-1,20]/[BETA,L-2,10]/[GAMMA,null,3]；同批双 lead 两行独立（任期切分未定义→P3-2） | independent.mjs exit 0；module-replay.mjs exit 0 | M1.md |
| M2 | 同上 | 六项指标复算；自评/后增需求/外因按契约剔除 | 3/14、2/9；0/0.1、0.1/0.3；60/45；30/null 独立手算一致；planned≤0 剔除、缺 actual 未知、quota/manual_resume/无据声明/跨批错挂不进分子；fit 自评强制 unknown；lead 无 findings 指标与金本事实一致 | independent.mjs exit 0；replays.mjs（R3/R4/R5/R6/R7）exit 0 | M2.md |
| M3 | 同上 | 五类样本逐项留分母/未知/来源；禁猜文本 | DEC-3/6/7 全可见 12420/9480/8040（独立手算）；DEC-6 缺接收只限升级事实；缺裁决 6+1 样本走 nUnknown；未知不变式对金本与模块双向 0 违反；55 条证据逐条等于金本、DUP 两侧各留 worktreeId；E-run-* 钻取属信封侧（金本条目存在已核） | module-replay.mjs exit 0；independent.mjs exit 0 | M3.md |
| M4 | 同上 + /tmp 变异副本 | FIX 口径核对；重复/跨树、错归属、独立审计重放稳定 | F1–F5 逐条一致；删 DUP→排除消失 3/14 不变；GAMMA 翻转→0/3 与 0.1333；FIT 翻转降级仍披露；双跑字节一致、输入不变、asOf+1h waiting 精确 +60；变异 A/B/C 全红、复原绿；金本对变异 B 不红的盲区披露属实 | replays.mjs exit 0；MUT_A/B/C_EXIT=1；RESTORE_EXIT=0 | M4.md、M5.md §4 |
| M5 | D2 克隆（node_modules 实体复制，Node v24.14.1）；base 4337f54（builder）/a604a29（AUD） | 独立复跑 check-return/定向/npm run check；对照清单与契约 blob；另造反例留原始输出与分级建议 | 23/23、714/714、docs:check 0、recompute cmp 0；builder check-return errors=0 warnings=1（回执自指，与披露一致）；D1/D2 清单 9 文件 ⊆ allowed、夹具零改动、blob 一致；红绿对+三变异+六负例原始输出留痕；P3×3、建议 ACCEPTED；自身封包以 AUD setup 校验（见验证证据） | TARGETED/CHECK/DOCS/BUILDER_CR_EXIT=0；RED_EXIT=1→GREEN_EXIT=0 | M5.md |

## 验证证据

完整原始输出见 `docs/engineering/evidence/PF-OBS-01B1-L-AUD/M1–M5.md`；审计脚本存 `scripts/`（independent.mjs 接受 events/expected 路径参数；module-replay.mjs / replays.mjs 接受 D2 快照路径参数）。

1. **先红后绿（真实发生，审计自身校验）**：先红——篡改副本（0.2143→0.2144、12420→12421，仅 /tmp）跑 independent.mjs → exit 1，两处篡改均被点名；后绿——同一校验对真实冻结金本 → exit 0（0 mismatch）。原始输出见 M5.md §4。
2. D2 克隆复跑：定向 23/23 exit 0；`npm run check` 714/714 exit 0；`npm run docs:check` exit 0；recompute `cmp` exit 0；builder check-return（base 4337f547dd34fab5def44d7285381fc78e8ea240）exit 0、errors=0、warnings=1（回执自指）。
3. 变异反证（/tmp 副本）：A 删去重 → exit 1（3 红）；B 删 fit 强制降级 → exit 1（1 红，金本仍绿——盲区归因独立确认）；C 审计另造（pending 隐藏 receiptRecord:missing）→ exit 1（3 红）；复原 → exit 0（23/23）。
4. 负例：5 类非法输入 + 1 悬空证据引用均抛 ScorecardLeadInputError（带 path、无栈泄漏），原始消息见 M5.md §4。
5. 边界：`git diff --name-only 4337f54..e1f36b7` 9 文件 ⊆ builder allowed_paths；夹具 db53386..e1f36b7 零改动；D1 blob c511c1c1…/测试 blob c3627acb… 与记录一致；未 push、未跑 gate、未改任何被审文件。
6. **审计自身封包 check-return（base = AUD setup a604a2939c2fa64a4f893fc20994705ddf941eb0）**：
```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01B1-L-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-OBS-01B1-L-AUD.md --base=a604a2939c2fa64a4f893fc20994705ddf941eb0
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-OBS-01B1-L-AUD.md` (…:22)
errors=0 warnings=1
AUD_CR_EXIT=0
```
warnings 仅回执自指一条（与 builder/02S-FIX 同类口径）；首跑曾报 CR-06（红绿记法）与 CR-13（需要决定编号前缀被当作条目）共 7 errors，均为本回执格式问题，已修正后复跑至 0 errors——修正只涉本回执措辞，未改判据与审计结论。

## 未验证

- **真实事实集消费**：flow scorecard/CLI/MCP 入口未实现（B1 汇合批）；真实 agent-runs.jsonl/回执链路与坏行率（ledgerInvalid 恒 0 仅限已解析事实集）待接线后验证。
- **信封侧钻取与分页**：返工未知样本（T-B04/B05/B09/B11/P05）的 E-run-* 钻取链属 agent_run kind（B1-M/信封维度）；审计仅确认金本中对应条目存在，未验证信封实现。
- **多 scope/多币种/交接任期切分的真实形态**：仅合成覆盖；任期切分契约未定义（P3-2）。
- **跨平台**：仅 macOS arm64 + Node v24.14.1。
- **正式 gate**：审计禁止执行，未跑；本回执不声称 gate 通过。
- **台账身份核对**：agent-runs.jsonl 对本任务 total=0（外部执行器直启）；施工/审计模型差异（qwen3.8-flash vs qwen4-max）依据双方回执 owner 行与本会话环境声明，宿主侧计量留 lead 核对。

## 自决记录

- 变更文件列全回执+5 证据+3 脚本（9 项），未按派单硬检查 #9 只列回执自身：判据要求证据文件落盘，CR-12 对「实际变更未声明」判 error（src/core/rules.ts:446-455），只列回执必然 5 条 error；沿用 02S-FIX 审计先例（审查-PF-OBS-02S-FIX-2026-12-04.md：lead 补列证据清单）。决定：如实列全；影响：与硬检查 #9 字面不一致，理由与先例留痕供 lead 复核。
- 独立重算对 free-text reason 采用语义一致性校验（内嵌计数核对）而非逐字推导：契约不冻结措辞；字节级一致性另由模块重放独立锁定。影响：reason 措辞的正确性以金本+模块字节相等为准。
- 临时实例用 git clone --no-hardlinks + 实体复制 node_modules（符号链接不被 `node_modules/` ignore 模式匹配，会污染 check-return 的实际变更集）；变异仅在 /tmp 副本，审计树被审文件零改动。
- 不 commit/push/gate：按红线「原始回执/证据由 PF 捕获，lead 原样封包」，requireCommit 由 lead 封包时执行；本会话只落盘回执与证据。
- 未写 GEN 提案文件：无新增通用经验（builder 的 GEN 提案已覆盖变异反证教训，本审计独立复现确认其成立），不重复提案。

## 需要人工复核

- P3-1 多 scope 估时口径（builder「需要决定」原样保留）：lead 须在 B1 汇合前裁决 A/B/C；审计建议 A（与契约 §六 原文一致）。
- P3-2 交接任期切分：同批双可核实 lead 时两行均为整批口径，事实形状无接管时刻；是否补契约/事实字段由 lead 定（本批金本无样本，不阻断）。
- P3-3 未归属批次 fit 抑制：早退返回 [] 会静默丢弃未来「未归属批带 fit」样本；builder 已披露，B1 汇合前应加合成用例并定口径。
- 硬检查 #9 偏离（见自决记录第 1 条）：请 lead 确认「证据文件如实列全」的口径沿用 02S-FIX 先例。
- 模型/会话独立性：施工 qwen3.8-flash 与审计 qwen4-max 不同模型、不同会话；台账无行（外部直启），请 lead 按宿主计量核对 attempt 身份。

## 需要决定

- needs: lead
- blocking: false
- question: （builder 原样上升，非阻断）批次预算跨 ≥2 个 measurementScope 时估时中位数的契约口径未定（金本夹具单 scope 未暴露；recompute 字面忽略 scope，本模块选择「不混排→unknown+multi_scope_not_comparable 排除」）——是否维持本口径并写入契约 §六，还是改为按 scope 出多条指标条目（结构变更）或维持 recompute 字面（混排）
- options: A 维持本实现（拒绝混排、如实披露，数值在单 scope 下与金本逐字节一致）；B 每 scope 一条 estimate 指标（需动 expected 结构与 §十二）；C 跟 recompute 字面混排
- recommendation: A——与 §六「跨 scope 不混排」原文一致且无造数；由 B1 汇合包在信封层统一落地（审计独立确认 recompute.mjs:358-361 确无 measurementScope 字段，分歧属实）
- consequence: 选 B/C 需改契约与本模块并重跑金本对照；A 无冻结数值影响（夹具行为不变）

- needs: lead
- blocking: false
- question: （审计新观察，非阻断）同批多 lead 交接且均可核实时，leadBatches 两行指标均为整批口径（事实形状无接管时刻，无法按任期切分）——契约是否要求任期级切分，还是行键级可追溯即满足 §六？
- options: A 维持行键级可追溯（现状，金本无交接样本）；B 事实集补接管时刻字段并按任期切分（升契约/夹具）
- recommendation: A 先行、B 留契约修订——本批冻结范围内无样本，不宜在实现批造数
- consequence: 选 B 需改事实形状与金本并重跑；A 下交接批次的指标解释须由信封文档说明「整批口径」

## 经验系统交付检查

- 采用：LESSON-GEN-003（独立重开输入，不依赖成功摘要）——未复用 builder 测试断言/证据结论：自写契约推导脚本独立重算（0 mismatch）、自写重放脚本（8 组）与模块字节重放、自造变异 C 与红绿对；builder 声称的 714/714、55 条证据、check-return 0 errors/1 warning、变异 B 金本不红等全部独立复现后才采信。
- 未采用：无。
- 新增：无新增（builder GEN 提案的「金本锁不住被输入取值掩盖的分支」经本审计变异 B 独立复现成立，无需重复提案；审计侧 CR-12 声明口径已有 02S-FIX 先例记录，非新经验）。

## 本次发现

无新增

## 独立反例

- 红绿对：篡改 expected 副本（值+waiting 各一处）→ independent.mjs exit 1 点名两处；真实金本 → exit 0（M5.md §4 原始输出）。
- 变异 A（删跨树去重）exit 1×3 红；变异 B（删 fit 强制降级）exit 1×1 红且金本仍绿（阴性结果保留）；变异 C（审计另造：pending 按 receiptRecord 隐藏，违反 §十二-2）exit 1×3 红；复原 exit 0。
- 负例 6 条：asOf null / 重复 (batchId,leadId) / 重复 budget taskId / 非法 fit 枚举 / 缺 decisions 字段 / 悬空证据引用 → 全部 ScorecardLeadInputError 带字段路径，无静默填 0、无栈泄漏。
- 合成重放 8 组（R1–R8）全过：删 DUP、GAMMA 翻转、跨批错挂、无据声明、FIT 翻转、结构化升级字段、多 scope、同批双 lead。

## 发现分级与建议

- P0/P1/P2：无。
- P3-1 多 scope 契约 vs 生成器分歧（builder 已上升「需要决定」，审计确认事实；建议 A，B1 汇合前落定）。
- P3-2 交接任期切分未定义（审计新观察；行键级可追溯成立；建议 A 先行，见需要决定第 2 项）。
- P3-3 未归属批 fit 早退抑制（builder 已披露；B1 汇合前补合成用例定口径）。
- 建议裁决：**ACCEPTED**（P3 均不阻断本批冻结范围；裁决权在 lead，本回执不代替裁决）。
