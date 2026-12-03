---
title: 交付-PF-OBS-01B1-FIX
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, qwen3.8-flash)
last_verified: 2026-12-04
verified_against: 941a99d86cf04ab0003337e4d0689152a08dd45a
---

# 交付-PF-OBS-01B1-FIX · scorecard.v1 三项 P2 缺陷窄修

## 一句话结果

在汇合层窄修独立审计确认的三项 P2：F1 让分页游标绑定快照与 `envelope.snapshotId`/`nextCursor` 同源于一个按 projectId 排序的 helper（多根下不再误判合法游标过期，单根行为不变）；F2 让 config 的 `asOf/windowFrom/windowTo` 先过 `normalizeIsoTime` 再进入有效窗口（+08:00 材料下信封为规范 Z、coverage 与模型卡不再背离）；F3 让 `cost.kind` 先 trim、任何非 `actual`（含大小写/空白/越枚举）一律降级 unknown/null/false 并出诊断（规范 estimated 仍出 `estimated_cost_not_aggregated`，估算/非规范金额永不混入实付）。三条审计反例先红后绿；定向 20/20、`npm run check` 841/841（≥838、0 失败）、`docs:check` 0；金本逐字节不变、未动冻结夹具/契约、未 push、未跑正式 gate。

## 变更文件

- `src/core/scorecard.ts`
- `src/commands/scorecard.ts`
- `tests/scorecard-entries.test.ts`
- `docs/engineering/tasks/交付-PF-OBS-01B1-FIX.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX/F1.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX/F2.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX/F3.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX/F4.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX/F5.md`
- `docs/engineering/experience/GEN-PF-OBS-01B1-FIX.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| F1 | 父提交源码 blob `ef135fb9`/`56281c9a` → D1 941a99d；根 id 序 a,b、projectId 序 proj-aaa(b)/proj-zzz(a)、PAGE=1 | 游标绑定快照与 envelope.snapshotId 均按 projectId 序；第 2 页不再误判过期；单根不变 | 修复前两序分叉→第 2 页 exit 2 `cursor expired`；修复后三处同源→第 2 页 exit 0、projects=[proj-aaa,proj-zzz]、页间无重叠；单根 snapshotId e07ac72b… 不变 | `node --test …` 红→绿；`node src/cli.ts scorecard …--cursor=…` / 1→0 | `docs/engineering/evidence/PF-OBS-01B1-FIX/F1.md` |
| F2 | events config +08:00、两条 run（窗内 + 窗末后 30 分钟）、不传 --as-of | asOf 先 normalizeIsoTime 再进窗口；envelope.asOf/window 规范 Z；coverage 与卡一致 | 修复前 asOf 停留 `+08:00`、tasksObserved=2 vs 分母 1；修复后 asOf=2026-12-04T00:00:00Z、window 规范、tasksObserved=1、out_of_window 披露 | `node --test …` / 1→0；CLI 不传 --as-of / 0 | `docs/engineering/evidence/PF-OBS-01B1-FIX/F2.md` |
| F3 | 四条 USD run：`  estimated  `/`ESTIMATED`/`quoted`/`actual`，均带金额与凭据 | trim 后任何非 actual 降级 unknown/null/false 并出诊断；规范 estimated 出 estimated_cost_not_aggregated；实付不混估算 | 修复前 usd.value=23；修复后 usd.value=3、unknownSampleRefs=[r-cap,r-enum,r-est]、diags=[estimated_cost_not_aggregated:[r-est], non_actual_cost_not_aggregated:[r-cap,r-enum]]；gold r-b14 已规范 unknown 为 no-op | `node --test …` / 1→0；CLI 实跑 / 0 | `docs/engineering/evidence/PF-OBS-01B1-FIX/F3.md` |
| F4 | 同 F1–F3，源码从 0a4a6e7 到 D1 | 三条反例先红后绿；定向与全量 ≥838 且 0 失败；docs:check 0 | 红 pass17/fail3 exit1 → 绿 pass20 exit0；全量 841/0；docs:check 0；断言未放宽 | `node --test …` 1→0；`npm run check` / 0；`npm run docs:check` / 0 | `docs/engineering/evidence/PF-OBS-01B1-FIX/F4.md` |
| F5 | 基线=启动 setup 2e3e573；D1 仅实现/测试，D2 仅证据/回执/GEN | diff ⊆ allowed；check-return 0 errors；不 push、不跑 gate | 两提交边界清晰、源码 blob 对父提交一致、禁区零改动、MCP 未改（共享代码生效）；check-return --base=setup errors=0 | `git rev-parse HEAD:…` / 0；`check-return --json` / 0 | `docs/engineering/evidence/PF-OBS-01B1-FIX/F5.md` |

## 验证证据

完整红绿原始输出见 `docs/engineering/evidence/PF-OBS-01B1-FIX/F1.md` 至 `F5.md`。摘要如下。

先红（同一测试文件 `node --test tests/scorecard-entries.test.ts`，源码为父提交 0a4a6e7 的 blob，未修）：

```text
✖ F1 …  (第 2 页误判 cursor expired: bound a3eb3fd9f038bce1 vs current e9cd15ae3d26d5a9, exit 2)
✖ F2 …  (envelope.asOf 停留 '2026-12-04T08:00:00+08:00')
✖ F3 …  (usd.value=23 而非 3)
ℹ tests 20  ℹ pass 17  ℹ fail 3
exit 1
```

后绿（D1 941a99d 修复后，同一条命令 + 全量质量门）：

```text
$ node --test tests/scorecard-entries.test.ts
ℹ tests 20  ℹ pass 20  ℹ fail 0
exit 0
$ npm run check          # tsc --noEmit && 全量测试
ℹ tests 841  ℹ pass 841  ℹ fail 0
exit 0
$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
exit 0
```

- 冻结金本未被放宽：`M1`（CLI/MCP 完整信封 deep-equals expected.json、snapshotId e07ac72b… 逐字节一致）与 `M4`（固定快照双跑字节一致）在修复后仍绿；三项修复对 gold 材料为 no-op（F1/F2/F3 各「金本零影响」）。
- 未改 `tests/fixtures/scorecard/**`、recompute、契约文档；未放宽任何断言；红绿来自真实源码改动。

## 未验证

1. 真实规模化多根/多项目在线扫描表现：红线只允许临时夹具根，对本仓库真实 `agent-runs.jsonl`、全量 `docs/engineering` 物的规模与脏数据形态未跑（F1 的多根反例、F2/F3 的材料均为合成临时根）。
2. 真实 DSH 宿主在线接入下"多根 + 偏移 config + 非规范 cost"叠加材料的端到端呈现：本批仅证明 CLI/MCP 走同一共享代码，未在宿主侧实测叠加场景。
3. 新对外诊断标签 `non_actual_cost_not_aggregated` 对下游消费方（仪表盘/告警）的影响与归类未验证。
4. 时间归一后跨夏令时/闰秒边界（仅秒级定宽，`normalizeIsoTime` 已向下取整）未做穷举。

## 自决记录

- F3 采用"trim 后仅对**携带价格**的非 actual 行出诊断"：已规范的 `unknown` 行（amount=null、priceCredential=false，如 gold r-b14）视为已降级态、不再重复披露，以同时满足「非 actual 一律降级」与「金本逐字节不变」；否则会给 gold 增一条诊断、违反不放宽/不改金本红线。
- F3 区分诊断 reason：规范 `estimated` 保留 `estimated_cost_not_aggregated`，大小写/空白/越枚举等非规范值走新增 `non_actual_cost_not_aggregated`，保留消费方对"规范估算"与"非规范脏值"的区分度。
- F1 抽取单一来源 helper `orderProjectsByProjectId`，core 与 command 两处快照计算共用，杜绝再次分叉（而非在两处各写一份相同排序）。
- F2 把归一集中放在 `asOf`/窗口入口（命令层），而非依赖 `applyIngestionGuards` 之后；保证 options.window 进入 coverage 前已是规范 Z。

## 需要人工复核

- check-return 以 setup `2e3e573` 为基线：回执自身路径在 diff 中被排除，会出现 declared-but-not-changed 的**非阻断** warning；经验检索记录（本批 candidates 由任务包注入且为空）可能给出 warning——均不改变 errors 计数。
- 是否在契约 §八 正式登记新诊断标签 `non_actual_cost_not_aggregated`（见「需要决定」）。
- 本包未跑 `gate`、未 push；gate 与最终裁决属主会话。

## 需要决定

- needs: lead
- blocking: false
- question: F3 新增对外诊断标签 `non_actual_cost_not_aggregated`（在规范 estimated 的 `estimated_cost_not_aggregated` 之外），是否需在 scorecard.v1 契约 §八 诊断枚举中正式登记？
- options: A) 登记为正式诊断标签；B) 作为实现细节不写入契约
- recommendation: A，便于消费方按 reason 区分"规范 estimated"与"大小写/空白/越枚举脏值"
- consequence: 选 B 则下游只能笼统按 unknown 处理，失去非规范金额降级的可观测区分度

## 经验系统交付检查

- 采用/排除：本批任务包 `experience.candidates` 为空（候选由 lead 注入，审计红线禁改操作者配置）；操作者台账：未检索（红线）；项目台账：无注入候选；generic 库：无注入候选——三源均无命中可选，非"已排除"。
- 新增：1 条通用候选，已按脱敏要求写入 `docs/engineering/experience/GEN-PF-OBS-01B1-FIX.md`（仅提案、未并入任何台账、未改 `docs/kit`）；详见「本次发现」。

## 本次发现

- 触发信号: 分页游标内快照哈希与响应体 snapshotId 由不同排序键（遍历输入序 vs 业务主键序）算出，多分组时第 2 页被判 cursor expired，单分组永不复现
- 一句话结论: 同一快照哈希若既作对外身份又作游标校验，必须由同一个规范排序函数的同一输出产生，否则两序分叉致合法游标假过期
- 证据: 修复前 F1 用例第 2 页 exit 2（bound a3eb3fd9 vs current e9cd15ae）、修复后同源 exit 0；tests/scorecard-entries.test.ts 红 fail3→绿 pass20
- 适用范围: 任何游标/令牌绑定内容快照哈希且该哈希又作为响应身份的分页或增量读取实现
- 失效条件: 快照哈希不参与游标校验（游标只编码偏移）或改用以排序无关的集合规范化哈希时不再适用
- 复核日期: 2027-06-04
