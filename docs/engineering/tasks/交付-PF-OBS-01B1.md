---
title: 交付-PF-OBS-01B1
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, qwen3.8-flash)
last_verified: 2026-12-04
verified_against: 867173bd512fe118e058f3e5cc3afd7b2c1d2727
---

# 交付-PF-OBS-01B1 · scorecard.v1 真实 CLI/MCP 双入口

## 一句话结果

新增 `flow scorecard --json` 与只读 MCP 工具 `flow_scorecard`(第 16 个,转调同一 CLI 实现):从宿主注入的不透明授权根(`FLOW_SCORECARD_ROOTS=id=path`)有界扫描真实回执、裁决与运行台账,模型卡消费 `scorecard-model.ts`(M)、lead 批行消费 `scorecard-lead.ts`(L),公共信封/覆盖/证据/分页归汇合层;固定 asOf 下两入口互相深等、对冻结 events 材料的完整信封与 FIX 金本深等(snapshotId `e07ac72b6dfc16cd` 逐字节一致),真实临时仓库扫描独立出数(不读 expected);摄取守卫在入口关闭 M 审计 P3-A–D/G 与 L 审计 P3-3;定向 17/17、`npm run check` 838/838、`docs:check` 0、check-return errors 0(单条回执自指 warning 见「需要人工复核」);未 push、未跑 gate、未动冻结金本与 M/L 模块。

## 变更文件

- `src/core/scorecard.ts`
- `src/commands/scorecard.ts`
- `src/cli.ts`
- `plugin/mcp-server.mjs`
- `tests/scorecard-entries.test.ts`
- `tests/mcp-server.test.ts`
- `plugin/README.md`
- `docs/DESIGN.md`
- `README.md`
- `docs/engineering/evidence/PF-OBS-01B1/M1.md`
- `docs/engineering/evidence/PF-OBS-01B1/M2.md`
- `docs/engineering/evidence/PF-OBS-01B1/M3.md`
- `docs/engineering/evidence/PF-OBS-01B1/M4.md`
- `docs/engineering/evidence/PF-OBS-01B1/M5.md`
- `docs/engineering/evidence/PF-OBS-01B1/M6.md`
- `docs/engineering/experience/GEN-PF-OBS-01B1.md`
- `docs/engineering/tasks/交付-PF-OBS-01B1.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | events.json@fa9b9bb、expected.json@d5227c38、D1@867173bd、固定 asOf 2026-12-04T00:00:00Z | 真实 CLI 与 stdio MCP 深等,完整信封匹配金本;coverage/snapshotId/顺序/两种卡/项目级 diagnostics 逐项核 | CLI=MCP=expected 深等(完整信封);snapshotId e07ac72b… 一致;卡键序 MC-A1,B3,B1,B2,B4,P1,R1;三级 coverage 字段集一致;3 条诊断均带 projectId | `node --test tests/scorecard-entries.test.ts` / 0;实跑两入口对照 / 0 | `docs/engineering/evidence/PF-OBS-01B1/M1.md` |
| M2 | 独立临时 beta 仓库(无 events 材料):新旧格式台账 12 行(含跨树重复 run、估算计价、缺价格、缺回执、+08:00 时刻、损坏行)、回执+审计回执+已更正裁决(审查两篇) | 真实入口扫描产生输出,不以 expected 替代数据 | delivery 7/8(nUnknown=TB-I)、first_pass 2/3、rework 1、timeout 0/9(去重后)、USD partial=2(估算 5.0 未并入)、ledgerInvalid=1、6 类诊断齐、output≠gold、expected 零引用 | 同上 / 0;实跑 `scorecard --root=b` / 0 | `.../M2.md` |
| M3 | 同上 + 空目录/根外 symlink/坏项目多根 | 只接不透明授权根 id;路径/越界链接/额外参数拒绝;过滤/分页/过期游标有证据;坏项目局部诊断;扫描前后摘要一致 | 路径 id 与未知 id exit 2(信封无栈);--limit/未知键拒绝(CLI 2 / MCP -32602);role/window 过滤留诊断;PAGE=13 分页 overlap=0;材料变更后旧游标 exit 2 "cursor expired";坏根仅本地诊断好根照常;树摘要 before==after;POISON 零出现 | 同上 / 0;实跑各负例 exit 2 | `.../M3.md` |
| M4 | 金本 + beta 固定快照 | 每数定位到 run/回执/裁决;未知≠0;固定快照可重复;禁用新工具保留 A2 | evidenceIds 0 悬空、numerator==sampleRefs、unknownSampleRefs==nUnknown;MC-B4 比率 null/计数 0、findings 无机读源→unknown;双跑逐字节一致;DISABLE=1 后 scorecard 两入口失败而 A2 CLI/MCP 均正常 | 同上 / 0;cmp 双跑 / 0 | `.../M4.md` |
| M5 | setup 30e0ac8…(完整 SHA)、D1 867173bd…、D2(本提交) | 定向与 npm run check 通过;docs:check 绿;留固定 SHA/原始命令/红绿日志/契约 blob/白名单差异;check-return 0 errors | 红 14/17 exit1 → 绿 17/17 exit0(根因与修复如实);check 838/838/0(含 typecheck,首跑暴露 2 处测试类型问题后修复);docs:check 0;三契约 blob 记录且 diff 为空;9 文件全在 allowed | `node --test …` 1→0;`npm run check` / 0;`npm run docs:check` / 0;`flow check-return --base=30e0ac8…` / 0 | `.../M5.md` |
| M6 | PF-OBS-01B1-M 审计 P3-A–D/G、-L 审计 P3-3 | 逐项实现/测试或明确契约解释+后续批归属;不静默删改金本 | A/B/D/G 已在入口守卫实现并有测试;C 为「估算永不并入实付」已实现+actual/estimated 双条目分列归属 B2;P3-3 补两个合成 fit 用例;金本/recompute/M/L 模块零改动 | `node --test …`(M2/M6 用例)/ 0 | `.../M6.md` |

## 验证证据

- 固定 SHA:setup(=check-return base)`30e0ac81dd8bd5584ecf69c1791e5c27cc17c7d0`;实现 `867173bd512fe118e058f3e5cc3afd7b2c1d2727`;D2=本提交。
- 契约 blob(未改动):events `fa9b9bbafdb0cb18d0227b02435e68449978b1b6`、expected `d5227c38ac95bc75746aef868f09e51a367e5dd7`、契约 `c8b41d3e94964f71fad1312c683933b32c6a6b4d`。
- 红→绿对(同一命令):
```text
$ node --test tests/scorecard-entries.test.ts        # 首跑(红)
ℹ tests 17  ℹ pass 14  ℹ fail 3                      # exit 1
✖ M1 CLI … gold sample end to end   (snapshotId 82b7dd2e≠e07ac72b)
✖ M1 MCP … equals the gold sample
✖ M4 fixed snapshot reproduces byte-identically …
根因:测试夹具对金本做了 JSON 重序列化,字节漂移 → 快照哈希不符(产品逻辑未变,断言未放宽)
$ node --test tests/scorecard-entries.test.ts        # 修复后(绿)
ℹ tests 17  ℹ pass 17  ℹ fail 0  exit 0
```
- 全量:`npm run check` → tests 838 / pass 838 / fail 0 / exit 0(含 `tsc --noEmit`;首跑 exit 1,两处测试类型问题,修复后绿)。
- 文档:`npm run docs:check` → exit 0(启动包 v4.6,工具 0.1.0)。
- 双入口金本对照实跑:CLI `deepEqual CLI vs gold = PASS`;MCP stdio `MCP deep-equals CLI: PASS`、`MCP deep-equals FIX gold: PASS`;真实扫描数据上 `MCP deep-equals CLI on real scanned data: PASS`。
- 负例退出码实跑(原始输出见证据文件):路径 id/未知 id/额外参数/无授权集/role 枚举外/过期游标 → exit 2;MCP 额外键与路径 roots → JSON-RPC -32602;stdout/stderr 均无 `    at `。
- 只读证明:临时根树摘要扫描前后一致(实录两串相同);全程仅 lstat/read/readdir。
- check-return:`node src/cli.ts check-return --task docs/engineering/tasks/PF-OBS-01B1.task.json --receipt docs/engineering/tasks/交付-PF-OBS-01B1.md --base=30e0ac81dd8bd5584ecf69c1791e5c27cc17c7d0 --json` → exit 0,errors=0;warnings 单列于「需要人工复核」。

## 未验证

1. 真实 DSH 宿主(@deepseek-ai/dsh-mcp-client)在线接入与卡片呈现:本包仅 stdio 协议层实测(A4 范围)。
2. 对本仓库真实 `agent-runs.jsonl`/`docs/engineering` 全量物的扫描表现:红线只允许临时根,真实规模与脏数据形态未跑(性能烟测亦未覆盖大台账)。
3. findings/missed-findings 与 rework 的「真实文件机读来源」:v1 仅有 events 材料路径,扫描模式如实标 unknown+诊断;机读格式与 actual/estimated 双条目分列归属后续批(B2)。
4. 声明身份的完整枚举源:v1 取任务包 `estimate`(主选身份);models.json 配置池未读(禁区),「配置中声明但零运行」的枚举完备性受此限制(契约 §五 该句在 v1 的适用面已在此声明)。
5. FLOW_SCORECARD_ROOTS 注入的宿主侧治理(谁授权哪些根)属宿主实现,不在本包。

## 自决记录

- 金本深等采取「events 材料模式逐字节哈希 + 守卫对规范夹具为 no-op」路线:满足 M1 完整信封匹配且不违反 M2「扫描出数」(两模式同一装配路径);影响:扫描模式快照=规范序列化哈希,与 events 模式哈希式不同但各自确定性。
- 证据 locator 统一指向规范 events 记录(`events.json#<节>/<id>`),真实记录由 `runId/attempt/docId/projectId` 定位:沿用 L 模块既有形态,避免双入口/两模块证据键漂移。
- findings 类计数在扫描模式降级为 unknown 而非 0,并加 `findings_source_not_machine_readable` 诊断:§红线2 优先于「数字好看」;归因后续批。
- 添加 `FLOW_SCORECARD_DISABLE=1` 运行时回滚开关(56 号计划回滚点的可执行形式):代码回滚仍为撤回注册。
- role 过滤仅作用于 modelCards(lead 行保留):契约未定义 role 对批行的语义,取最小解释。
- MCP 工具输出沿用单块 stdout 信封(未启用 stderr 追加块):scorecard CLI 成功路径不产 warning。

## 需要人工复核

- `AGENTS.md` 中「15 read-only + 4 safe-write」行已过时(现为 16),该文件不在本包白名单,请 lead 顺带同步。
- check-return warnings(若有)与 P3-E/P3-F 口径(M 审计路由)需 lead 在批次记录落定。
- 分页页码常量 v1 固定 200(测试用 `FLOW_SCORECARD_PAGE` 覆盖):是否升级为请求参数属契约修订,提请 lead 定。

## 需要决定

- needs: lead
- blocking: false
- question: P3-C 的 actual/estimated 双条目分列与 findings 机读格式是否按本包建议路由到 B2/后续批?
- options: A) 按 M6 表归属 B2 与后续批;B) 提前重开 scorecard-model(需契约修订)
- recommendation: A
- consequence: 选 A 则本包「估算不并入实付」守卫即为 v1 终态;选 B 则需契约 owner 重新冻结 cost 形状

- needs: lead
- blocking: false
- question: 声明身份完整枚举源(是否引入对 models.json 只读身份枚举)是否在 B2 落地?
- options: A) 维持任务包 estimate 为 v1 唯一声明源;B) B2 增加只读 models.json 枚举
- recommendation: A,并在 §五 适用面上写明 v1 限制
- consequence: B 会扩大读取面,需重新评估禁区

## 经验系统交付检查

- 采用 L-001(项目台账,双入口同输入判一致):本包将其落为「MCP 转调同一 CLI + 测试同时驱动两入口深等」,结果 M1/M2 全 PASS;另在扫描数据上复跑一次深等(见 M4 §3 与 M1 §3 实跑)。
- 排除 OP-003:本单无 Git hook 安装,与派单排除理由一致。
- 新增 1 条通用候选(已按脱敏要求写入 `docs/engineering/experience/GEN-PF-OBS-01B1.md`,仅提案、未入任何台账、未动 `docs/kit`);详见「本次发现」。

## 本次发现

- 触发信号: 金本快照哈希不符(diff 仅 16 hex),同一命令首跑红
- 一句话结论: 与哈希绑定的夹具文件在测试中必须逐字节复制,任何 JSON 重序列化都会漂移快照
- 证据: tests/scorecard-entries.test.ts 红→绿对(pass 14→17);M1 深等与 snapshotId 断言
- 适用范围: 一切以输入字节哈希做可重复性锚点的契约测试
- 失效条件: 快照锚点改为规范序列化时不再受字节漂移影响
- 复核日期: 2027-06-04
