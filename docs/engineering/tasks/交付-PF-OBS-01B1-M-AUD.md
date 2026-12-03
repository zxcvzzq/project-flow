---
title: 交付-PF-OBS-01B1-M-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, qwen4-max)
last_verified: 2026-12-04
verified_against: 723feb2
---

# 交付-PF-OBS-01B1-M-AUD · 模型分角色投影 · 独立审计

## Review conclusion

ACCEPTED —— 冻结范围内 M1–M5 全部由审计自有逻辑独立复现（123/123 检查、D2 快照复跑全绿、check-return 0 errors），无 P0/P1/P2；P3×7 为金本继承的契约条文缺口、既有性能烟测波动与流程披露项，不阻断本批冻结范围验收，路由见「需要决定」。

## 一句话结果

以 auditor 自写重算器（`docs/engineering/evidence/PF-OBS-01B1-M-AUD/audit-replay.mjs`，不调用被测模块任何计算助手）从冻结 events.json 独立重算 7 卡全部指标并与 FIX 后 expected 逐字节对照：**先红**（篡改金本副本 exit 1，120/123，FAIL 精确定位篡改字段）**后绿**（冻结金本 exit 0，123/123）；MC-B1 交付率 9/10 由审计手工逐任务归类独立追到分母；在 /tmp 临时克隆的 builder D2（723feb2）上复跑定向 20/20、npm run check 711/711（首跑一次既有性能烟测超阈 exit 1，重跑绿，双日志留存）、docs:check 0、builder check-return（base=94e9c19 完整 SHA）0 errors/1 warning 与 builder 绿日志同文；D1/D2 清单 15 文件全在白名单、冻结 blob 三处一致、派单所述前 D1 不可达（cat-file exit 128）与台账 0 条均独立证实；四组越界探针实现与冻结金本输出逐字节一致，定级为金本继承缺口（P3）而非实现缺陷。未改任何实现/测试/夹具/台账，未 push，未跑 gate。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01B1-M-AUD.md`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M1.md`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M2.md`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M3.md`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M4.md`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M5.md`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/audit-replay.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/expected-tampered.json`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/replay-red.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/replay-green.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/gold-recompute.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/targeted-d2.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/checkreturn-builder-d2.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/docs-check-d2.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/npm-check-d2.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/npm-check-d2-retry.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/whitelist-d2.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/boundary-probes.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/checkreturn-aud-red.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/checkreturn-aud-green.log`
- `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/npm-check-aud-worktree.log`
- `docs/engineering/experience/GEN-PF-OBS-01B1-M-AUD.md`

（全部为审计自有回执/证据/提案，零实现文件改动；列法与派单硬检查 9 的字面张力见「自决记录」第 1 条。）

## 逐条判据（criterion coverage）

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1（满足） | events@fa9b9bb、expected@d5227c38、D2@723feb2 | 全字段+键序对照 FIX 后 expected，四角色；MC-B1 9/10 逐项到分母 | 123/123 独立检查绿；7 卡 4 角色 58 指标 2 cost 逐字节一致；snapshotId 独立复算 e07ac72b6dfc16cd；9/10 手工归类（9 分子任务+T-B04 仅分母；T-B10 排除；T-B09/T-B11 未知）；篡改金本先红 exit 1 证明断言生效 | `node audit-replay.mjs` / 0；`--expected=expected-tampered.json` / 1；recompute 双跑 cmp / 0 | `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M1.md` |
| M2（满足） | 同上 | 四分量分卡；跨树同一裁决去重；别名不增样本 | 卡键序与金本一致；blob-77aa 正/倒序均 kept ADJ-B07-1@wt-w1，同 at 平局取小 id（另造）；别名/profile 全改名逐字节不变；无身份行不兜底、派生 unattributed_identity；双入口逐字节相等 | 同上 / 0 | `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M2.md` |
| M3（满足） | 同上 | 交付/一次通过/返工/发现级别/超时配额/成本 token/越界；逐指标 N、unknownSampleRefs、排除原因 | 7 卡全指标 auditor 自写逻辑重算相等；不变式全量扫描 0 违反（refs==nUnknown、未知类不入排除、count==refs、unknown/conflict null+reason、列表排序、15 字段键序）；token 列金本无（grep 0），builder 披露属实 | 同上 / 0 | `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M3.md` |
| M4（满足） | 同上 | 固定 asOf 窗口、卡键排序、部分计价、小样本不排名；删除证据后显示未知及原因 | [from,to) 边界（T-B14 入、r-b00/r-b16 出窗入诊断）；asOf 平移卡面逐字节不变；USD partial 1.2、删凭据→unknown/null/reason；仅 MC-B1 rankingEligible；7 组删除反例全过，含独立证伪派单「删 r-b11a2→9/9=1」（实为仍 9/10、nUnknown 2） | 同上 / 0 | `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M4.md` |
| M5（满足） | D2 克隆@723feb2、builder setup 94e9c19 完整 SHA、AUD setup beabd23 完整 SHA | 独立复跑 check-return/定向/npm run check；对照清单与 blob；另造反例留原始输出、P0–P3 与裁决建议；自身封包用 AUD setup | 定向 20/20；npm check 首跑 1（perf 烟测 2068ms）重跑 711/711；docs:check 0；builder check-return 0 errors/1 warning 同文复现；白名单 15 文件、D1 仅 src+tests、D2 仅证据/回执/GEN、blob 三处一致、前 D1 不可达证实；篡改金本红绿对+10 负例+4 探针原始输出留存；P3×7 分级；自身 check-return 以 beabd23 为 base 0 errors | 见 M5 §2 表（各命令退出码逐条） | `docs/engineering/evidence/PF-OBS-01B1-M-AUD/M5.md` |

## 验证证据

（原始日志全部在 `docs/engineering/evidence/PF-OBS-01B1-M-AUD/logs/`）

先红（篡改金本副本，对照检查真实生效）：

```text
$ node docs/engineering/evidence/PF-OBS-01B1-M-AUD/audit-replay.mjs --expected=docs/engineering/evidence/PF-OBS-01B1-M-AUD/expected-tampered.json   # exit 1
FAIL A1 modelCards byte-identical to expected :: first diff at char 10940: …delivery_rate…numerator:9… want…numerator:8…
FAIL E5 alias/profile rename… / FAIL E7 identity-less row…（同一篡改字段）
SUMMARY: 120/123 checks passed（logs/replay-red.log；其余 120 项含全部独立重算仍 PASS）
```

后绿（冻结金本）：

```text
$ node docs/engineering/evidence/PF-OBS-01B1-M-AUD/audit-replay.mjs   # exit 0
SUMMARY: 123/123 checks passed; expected=tests/fixtures/scorecard/expected.json（logs/replay-green.log）
```

审计自身封包 check-return（先红后绿）：

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01B1-M-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01B1-M-AUD.md --base=beabd239c7d829ecf4172a7b984a92dac0f65038
先红（回执未写时）：exit 2「check-return: receipt not found.」无栈（logs/checkreturn-aud-red.log）
后绿（回执+证据落盘后）：exit 0，errors=0（logs/checkreturn-aud-green.log，warnings 单列于该日志）
```

D2 快照独立复跑（/tmp 克隆，checkout 723feb2）：

```text
$ node --test tests/scorecard-model.test.ts        # exit 0：tests 20 / pass 20 / fail 0（logs/targeted-d2.log）
$ npm run check                                    # 首跑 exit 1：711 tests / 710 pass / 1 fail（tests/perf.test.ts:62 性能烟测 2068ms>2s，负载敏感，与被审模块无关；logs/npm-check-d2.log 原样保留）
$ npm run check                                    # 重跑 exit 0：711/711/0（logs/npm-check-d2-retry.log）
$ node scripts/check-docs.mjs                      # exit 0（logs/docs-check-d2.log）
$ node src/cli.ts check-return --task=…PF-OBS-01B1-M.task.json --receipt=…交付-PF-OBS-01B1-M.md --base=94e9c19e9b42cab840d2bb51e9157f746f2ffdc1   # exit 0，errors=0 warnings=1（回执自指），与 builder 绿日志同文（logs/checkreturn-builder-d2.log）
$ node docs/engineering/evidence/PF-OBS-02S/recompute.mjs（双跑）| cmp - expected.json   # exit 0/0，sha256 均 839b295b…（logs/gold-recompute.log）
$ git diff --name-only 94e9c19...HEAD（D2 克隆）   # 15 文件全 ⊆ allowed（logs/whitelist-d2.log）
$ npm run check（AUD worktree HEAD，提交前硬规则）   # exit 0：711/711/0（logs/npm-check-aud-worktree.log）
```

## 独立反例

全部在克隆输入/临时目录上运行，冻结夹具与实现零改动；原始输出见 logs/replay-green.log（E/F/G 组）与 logs/boundary-probes.log：

1. 篡改金本（numerator 9→8）→ 对照检查 exit 1 精确检出（红绿对，见上）。
2. 同 at 同 blob 平局两行 ZZZ/AAA → kept=AAA（去重二级排序）。
3. 无身份台账形状行注入 → 卡面逐字节不变 + unattributed_identity 诊断。
4. 仅删 r-b11a2 → 仍 9/10、nUnknown=2（**证伪派单文案「9/9=1」**，builder 重设计反例正确）。
5. 删 r-b05 计价凭据 → USD unknown/null/reason、2 unknown refs（未知不当 0）。
6. 清空 MC-B1 全部 runs（连带悬空观测清理）→ 比率 null+reason、observed 0、cost 空（完整枚举空卡）。
7. asOf 平移一天 → modelCards 逐字节不变（零墙钟依赖）。
8. 负例 10 例（null/空对象/rankingMinN=0/窗口倒置/attempt=0/坏时间戳/未声明卡/未知 rework kind/悬空观测/空声明）→ 全部 ScorecardModelError、字段名级消息、hint 非空、无栈帧。
9. 越界探针 4 组（重复 run 行/未核实 timeout/estimated 计价/非 UTC 时间表示）→ 实现与冻结金本输出**逐字节一致**，定性为金本继承缺口（P3-A–D），非实现偏差。

## Findings（P0–P3）

P0：无。P1：无。P2：无。

- **P3-A**｜位置 `src/core/scorecard-model.ts:739`｜事实：agentRuns 未按 runId 跨树去重，重复 run 行使 attempts 15→16（probe1）；契约 §八要求「同一 run 只计一次」；金本 recompute 同行为（输出逐字节一致）。｜影响：夹具零覆盖；真实台账接入后跨树重复 run 会膨胀 attempt 分母。｜建议：路由契约 owner 与汇合批（01B1），接真实数据前补 runId 去重或契约澄清。
- **P3-B**｜位置 `src/core/scorecard-model.ts:893`｜事实：timeout 计数不校验 verifiedBy（受管核实）与 attempt 匹配，self_report 观测也入分子（probe2）；契约 §五要求「可核实超时（受管观测）」；金本同行为。｜影响：真实数据下自报超时可污染 timeout_rate。｜建议：同 P3-A 路由；汇合批前补核实条件。
- **P3-C**｜位置 `src/core/scorecard-model.ts:974`｜事实：cost kind 硬编码 actual，estimated 样本并入实付（probe3：USD 1.2+5=6.2）；契约 §七要求实付/估算分列；金本同行为（02S-FIX P3-4 已披露 unknown 归并，estimated 归并属同族未覆盖面）。｜影响：真实估算计价会混入实付总额。｜建议：契约 owner 明确 kind 分列实现路径后由汇合批落地。
- **P3-D**｜位置 `src/core/scorecard-model.ts:1028`｜事实：窗口判定为 ISO 字符串字典序，非 UTC 表示的窗内时刻被误判出窗（probe4：+08:00 表示的 2026-12-03T23:59:59Z 出窗、den 10→9）；契约 §二按「可证时间」；金本同行为。｜影响：夹具全为定宽 Z 格式无影响；真实台账若含偏移表示会错分类。｜建议：汇合批消费真实数据前归一化时间表示或改数值比较。
- **P3-E**｜位置 `git log 3d774e8..94e9c19 -- docs/engineering/plans/PF-OBS-02S-scorecard-v1.md docs/engineering/evidence/PF-OBS-02S/recompute.mjs tests/fixtures/scorecard/`（空）｜事实：02S-FIX 裁决后续第 2 条「B1/B2 实现批开工前落定 P3-1/P3-2/P3-3」未见契约修订提交；P3-1 的实质（更宽不变式）已由模块自检与审计扫描覆盖，P3-2（计数类 nKnown/nEligible 措辞）/P3-3（evidence revision 形状）仍悬置。｜影响：数值零影响（金本一致）；流程前置条件未闭环。｜建议：lead 在批次记录中补落定或显式豁免。
- **P3-F**｜位置 `tests/perf.test.ts:62`（既有测试，非本批引入）｜事实：D2 克隆首跑 npm run check 该粗粒度墙钟烟测 2068ms>2s 致 exit 1，重跑 711/711 绿；双日志留存。｜影响：负载敏感波动可造成质量门假红。｜建议：lead 决定容忍口径（重跑绿即认）或把性能烟测移出硬门。
- **P3-G**｜位置 `src/core/scorecard-model.ts:486`｜事实：firstVerdictOfTask 字段被解析但未参与计算，「首次独立裁决」以最早 at 判定、不校验 byRole 独立性；夹具上两种口径重合、与金本一致。｜影响：真实数据若出现 flag 与 at 序不一致或非独立裁决，语义可能偏离契约 §五。｜建议：随 P3-A–D 一并路由契约 owner 澄清。

## 发现分级与建议

- 分级汇总：P0×0、P1×0、P2×0、P3×7（A–D、G 为金本继承的契约条文缺口，E 为流程披露，F 为既有测试波动）。
- 建议裁决：**ACCEPTED**。五判据在冻结范围（合成夹具+FIX 后 expected）内全部独立复现；P3 项均有原始输出、均不改变任何冻结数值，属披露与路由事项，不构成 CHANGES_REQUESTED 事由。
- 路由建议：P3-A–D/G 汇总为汇合批（PF-OBS-01B1）接真实数据前的前置检查单，交契约 owner；P3-E/F 由 lead 在批次验收记录中落定口径；builder 的 attempt 叙事升级经审计独立证实，建议按其选项 A 处置（见需要决定 2）。
- 红线核对：未 push、未 gate、未访问 8787/8812/云端/生产/供应商/真实凭据；未改操作者配置、真实台账、冻结契约；临时克隆与反例均在 /tmp 与审计证据目录；审计模型 qwen4-max（cc-qwen4-max-ro）与施工模型 qwen3.8-flash（cc-qwen38-flash）不同、会话独立，台账 0 条施工 attempt 记录经 flow runs 只读查询证实。

## 未验证

- **CLI/MCP 真实入口消费**：模块尚未被 src/cli.ts / plugin/mcp-server.mjs 接线（本批 non-goal，属汇合批）；负例的 CLI exit 2 无栈映射只在模块层验证了类型化错误，入口级未验证。责任：汇合批 builder。
- **真实台账行为**：runsFromLedgerText 仅以合成台账文本验证；红线禁止读真实 agent-runs.jsonl/quota.jsonl，真实数据行为未验证。责任：汇合批（授权后）。
- **P3-A–D/G 的真实数据表现**：探针为合成反例，真实台账中是否出现重复 run/自报超时/估算计价/非 UTC 时间未验证。责任：汇合批前置检查单。
- **卡级 token 列**：金本无该列，契约 §七 tokensIn/Out/Total 的落点待 lead 决定（见需要决定 1）。
- **跨平台**：仅 macOS arm64 + Node v24.14.1 实测。
- **gate**：未跑（主会话职责），本回执不含 gate 结论或审计分数。

## 自决记录

1. **变更文件列法**：派单硬检查 9 要求只列回执自身，但判据 M1–M5 的证据路径指向本审计证据目录，且 CR-12 要求实际改动 ⊆ 回执声明——证据文件存在时两者字面不可同时满足。按 lead 已接收先例（`docs/engineering/review/审查-PF-OBS-02S-FIX-2026-12-04.md:38`：补列证据清单后 0 errors/1 warning）列回执+审计自有证据/GEN，零实现文件；请 lead 复核该解释（亦见需要人工复核）。
2. **审计封包 base 解析**：AUD 任务包 delivery.base 字面值 723feb2 为 brief 生成时点（AUD setup 提交前）解析值；按红线「按启动时解析的完整 setup SHA」与判据 M5「审计自身封包另用 AUD setup 校验」，自身 check-return 用 beabd239c7d829ecf4172a7b984a92dac0f65038；用 723feb2 会把 AUD setup 编排文件计入审计改动触发 CR-04/CR-12 死锁（AGENTS.md 明令避免）。
3. **D2 复跑环境**：/tmp 全新克隆 checkout 723feb2，node_modules 以真实目录+内部符号链接复用宿主依赖（ tracked .gitignore 覆盖，克隆 status 干净）；未改克隆任何 tracked 文件，未装新依赖、无网络。
4. **npm check 首跑失败处置**：不删失败日志、不改测试；原样留存首跑 exit 1 与重跑 exit 0 双日志，定性为既有性能烟测负载波动（P3-F），交 lead 定容忍口径。
5. **反例设计独立于派单文案**：派单「删 r-b11a2→9/9=1」被独立证伪（F5），按树内冻结契约另造 7 组删除反例+4 组越界探针+篡改金本红绿对；越界探针同时喂金本以区分缺陷与契约缺口（新方法提案见 GEN）。
6. **预工作自检**（任务书 TODO 项补答）：范围与权限=只读审计，仅写回执/证据/GEN 三类允许路径；事务与副作用=无仓库写副作用，临时克隆/反例均在 /tmp 与证据目录，不 push 不 gate；幂等与并发=audit-replay 纯读可重跑、输出确定，单会话无并发写；拒绝路径=负例 10 例验证类型化拒绝（字段名+hint+无栈），越界输入不改仓库；红线=逐条核对未命中（见发现分级与建议末段）。

## 需要人工复核

- 变更文件列法与硬检查 9 的字面张力（自决记录 1）：请 lead 确认按先例补列证据清单的口径。
- 审计封包 base 用 AUD setup beabd23 而非任务包字面 delivery.base=723feb2（自决记录 2）。
- P3-F 性能烟测容忍口径（重跑绿即认，或移出硬门）。
- P3-E：02S-FIX 后续 P3-2/P3-3 契约措辞在 B1 开工前未落定，需 lead 补落定或显式豁免。
- builder 回执的两项升级（attempt 叙事定性、卡级 token 列）：审计证实前者事实基础，后者并入需要决定 1。

## 需要决定

- needs: lead
- blocking: false
- question: P3-A–D/G 五项契约条文与金本的缺口（跨树 run 去重、受管超时核实、估算计价分列、可证时间窗口、首次裁决口径）及卡级 token 列，在真实数据消费前如何路由？
- options: A 汇合批（PF-OBS-01B1）接真实台账/计价前的前置检查单，交契约 owner 逐项澄清或修订，卡级 token 按契约 §一新增可选字段路径由汇合批实现；B 立即另开契约 FIX 批修订条文与金本后再放行汇合批
- recommendation: A——五判据冻结范围内全部独立复现、冻结数值零影响，缺口均有合成探针证据可移交；B 会延迟关键链且需重新冻结金本
- consequence: 选 A 则汇合批接线真实数据前必须逐项核销检查单（否则 P3 缺口进入生产口径）；选 B 则 01B1 汇合批推迟至契约重新冻结，本批 ACCEPTED 结论不受影响

- needs: lead
- blocking: false
- question: builder「前次 attempt 产物不可达、本批重做 D1+D2」的定性与批次 attempt 编号（镜像 builder 回执需要决定）？
- options: A 批次记录注明「前 attempt 产物不可达，本批重做」，外部执行器不写 run 台账，以 18e60b5+723feb2 为接收基线；B 找回前次会话产物封存后再定接收基线
- recommendation: A——审计独立证实：18a115e6… cat-file exit 128 不可达、flow runs --task=PF-OBS-01B1-M total 0/invalid 0、本批 D1/D2 自洽且全部质量门独立复跑绿；审计模型/会话与施工不同（qwen4-max vs qwen3.8-flash）
- consequence: 选 A 可直接封包本审计并放行 01B1-L/汇合批依赖边；选 B 需先补前次 D1 引用，否则「实际模型/会话与所有施工 attempt 不同」的红线无法对前次 attempt 核验

## 经验系统交付检查

- 采用：LESSON-GEN-003（独立重开输入，不依赖成功摘要）——落实为：auditor 自写分类器从原始 events 重算 7 卡全部指标（123 项检查）、独立复算 snapshotId 与金本双跑 sha、在 /tmp D2 克隆复跑全部质量门而非照抄 builder 日志、篡改金本副本证明对照断言真实生效。操作者台账：未查（本批候选由任务包注入，审计红线禁改操作者配置）；项目台账：候选由 lead 注入；generic 库：命中 LESSON-GEN-003。
- 未采用：无（任务包仅注入 1 条候选，无排除项）。
- 新增：1 条通用提案，已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-01B1-M-AUD.md`（同一越界反例双喂实现与冻结金本，区分实现缺陷与金本继承契约缺口）；未改 docs/kit，是否 promote 由启动包 owner/lead 裁决。

## 本次发现

- 触发信号：实现与冻结金本逐字节一致、全部判据绿灯，但契约条文存在金本夹具零覆盖的语义（去重范围、核实条件、分类分列、时间表示、首次裁决口径）。
- 一句话结论：独立审计应把同一越界反例同时喂给实现与冻结金本生成器——输出一致属金本继承的契约缺口（披露并路由，不阻断冻结范围验收），不一致才是实现缺陷；仅对照夹具的绿灯不能证明契约条文被满足。
- 证据：本审计 logs/boundary-probes.log 四组反例实现与 recompute 输出逐字节一致；logs/replay-red.log→logs/replay-green.log 篡改金本先红（exit 1）后绿（exit 0）证明对照断言生效。
- 适用范围：任何以冻结夹具/可执行金本为验收基准的实现批独立审计；金本与契约条文可能漂移的场合。
- 失效条件：契约条文与金本已同步修订并覆盖该反例，或反例在金本上产生不同输出时（此时按实现缺陷处理）。
- 复核日期：2027-03-04。
