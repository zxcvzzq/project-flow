---
title: "交付 · PF-ROUTE-CONFIG-02-REWORK-01-AUDIT F2 独立复核回执（第二轮）"
doc_type: delivery_receipt
status: CHANGES_REQUESTED
owner: auditor
last_verified: 2026-12-21
verified_against: 27d7e70fc64f3214489111d93005e66e61c7c621
---

# 审核回执 · PF-ROUTE-CONFIG-02-REWORK-01-AUDIT（第二轮 · 原 auditor 原生会话续审）

轮次与对象：首轮 F1 审核结论 CHANGES_REQUESTED（AUD-F1–F7），本轮按签书复核 F2。基准链：H=`dc47fc8`→S=`b084d8e`→F1=`ceb6f69`→S_audit=`ad69960`→A1=`794905a`（tree `2287e360…`，仅增首审回执 17261B/`04fd87a4…`，与返修书申报一致）→S_rework=`b68c36eb723c56bf36fc47c862349560f3a321f7`→F2=`27d7e70`（tree `be2e5b87…`）→HEAD=`03e9338`（仅增本轮审核包书两件）。会话独立性：本 auditor 为原 6130eb05… 原生会话续审；builder 为原 62b9d66c… 原生会话 inv002（`firstOrResume:"resume"` 同席续作，meta/completion 相符）。全程只读，结束 `git status --porcelain -uall` 为空；本回执由 PF runner 以 receiptVia=stdout 捕获落盘。

## 一句话结果

F2 以一处生产改动（`canonicalDecimalParts` 改单次反向扫描去尾零）真实关闭了首轮 P1（AUD-F1：同形输入实测 F1 源 57,396ms → F2 源 3.3ms，最坏例 <8000ms 断言入测且真 RED 在首次生产编辑前），A∨B 契约经我 73+3000 独立探针零分歧、事件全量重放逐字节=F2，五件封存可复算；唯 README 仍保留把仅 A 例子统称 "exact forms" 的措辞（返修书 C1 明列要纠正项）且初检失败（CR-05）未按要求保留于 checks/回执——三项 P2 残留，结论 CHANGES_REQUESTED（微改或 lead 明示豁免均可）。

## Review conclusion
CHANGES_REQUESTED
理由：首轮 P1/P2 主体全部关闭且可重放；但返修书 C1（README exact-forms 措辞）与 C5.4/C5.5（初检失败与双流保留、追加顺序）仍有可定位、可修的具体缺口，不满足“每判据均有证据且无真实发现”。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01-AUDIT.md`

（本行由 PF runner 捕获落盘；auditor 零写入。七件比对、F2 事件重放、审核包书与外层 cert 记录见下文各节。）

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| B1 冻结/同席/来源 | PASS | 父链与 4 个管理提交逐一核对（b68c36e 仅加返修两件、27d7e70 仅加 builder 七件、03e9338 仅加本轮包书）；S_rework..F2 恰四改三增、全 100644 无重命名；四既有件在 S_rework==F1 指纹、三新件原不存在。inv002 原生流（402 事件，含 inv001 全史）：本轮 ≥270 起 8 个写改事件全部唯一命中、全部限于七件写集，从 S_rework blob 重放逐字节=F2（routing `f2ee86a9…`、test `976d177c…`、README `ad92b06b…`、DETAIL `3aae81c8…`、checks `16f3136c…`、manifest `f7df7634…`、回执 `9604d4f3…`，与工作树/F2 blob 双核一致）。F1 传输故障与恢复链沿首轮已证（result 381B↔覆盖件同 sha；重建=da497283…），本轮再证返修书把 A1 回执按 17261/`04fd87a4…` 冻结引用无漂移。 |
| B2 剥尾等价/线性/数值域 | PASS | 源码 `dsh-pf-route-config/src/routing.js:73-79` 单次反向扫描，止于 firstNonZero；我独立 200000 随机数字串新旧算法对照 0 分歧；“长零后接非零”四规模+500k 实测 0.6/1.0/0.9/1.9ms（25k/50k/100k/200k/500k），对抗形（负号中段零、零位抵消指数、0.7×200k、9×500k、e±9×200k）全按原码 <5ms；200k 单次 0.9–3.3ms << 8000ms。首轮自写 oracle 复跑 F2：矩阵 73 例（含 2^60/2^64/2^100/2^1000/2^1023 长短式、正规/次正规边界、最大有限长展开、同舍入邻值、±0/下溢/上溢）0 分歧，随机 3000 例 0 分歧；三行裁决行仍同 bits、接受/接受/拒绝；接受侧长零抵消（1+500k0+e-500000→1；1.+200k0→1；1e+200k0+2→100；-0 巨指数保 -0）全过。 |
| B3 时序/追加/两绿 | PASS | F2 测试 [0,40163) 逐字节=F1（本轮只追加 1495B，`RC02 RW01 C4:` 顶层新测，输入构造/单例断言/单调计时合书）；inv002 事件序：303 仅追加→308-317 前缀 cmp→321 全文件 RED 于未改生产（exit 1，旧 12 全绿，唯一失败为 200000 例 60745ms 计时断言，语义 LOSSY 先过）→325 首次生产编辑→329 同命令连续两次 13/13 exit 0，测试字节全程 `976d177c…` 未动。我独立复放：同首行命令连续两次 13/13 exit 0（各 <1s 墙钟，含单次解析达标）；五组 pattern 各 1/1。 |
| B4 留证/封存/十节 | PASS（带 AUD2-F1/F3） | 七件、allowed_paths、回执变更文件、manifest files[]、本轮包书五方对账一致；chainRule F[1..5] 全部复算命中，manifest/回执仅外指针（AUD-F3 已按书修正）；回执载 manifest 7682/`f7df7634…` 属实；[A3] 偏移 12371/22992（0x30→0x31）、前缀 sha `3590d384…`、追加段起点/字节与我独立重算逐一吻合；DOC-01 三路径 ⊂ 变更文件；十节齐、READY_FOR_REVIEW 不自验收；未验分列诚实。check-return 复放（--base=S_rework，本树）：exit 1，errors 2 恰为本轮审核包书两件（归因 setup），warning 1=CR-12 自列，与 builder [E]、外层 f2-cert 钉扎（inv002 流 sha `593068e6…`）相容。缺口见 AUD2-F1。 |
| B5 双文与回执 | FAIL（AUD2-F2） | DETAIL:28 已将 `1152921504606846976` 列 B-only 并注 `String(2^60)=1152921504606847000`（与我实测一致），0.3 仅 A 与精确值 `0.2999…6875` 两文均明示（实测该长串走 B、0.3 走 A，值等），DETAIL:33 撤回无条件“及时/无灾难性回溯”，改 O(n)+算术界+“无墙钟保证”，与事实符。残留：README:25 仍写 "accepts formerly rejected **exact forms** such as `…0000.0` (branch A only)"——返修书 C1 明文“纠正把仅 A 统称为 exact forms 的措辞”未落实（后接澄清句减弱但未消除）。 |
| B6 复跑与边界 | PASS | routing 13/13×2、五组各 1/1、插件 26/26（routing13+service8+bundle5，0 skip/todo）、node --check、typecheck、docs:check 全 exit 0；`git diff --check b68c36e 27d7e70` exit 0；文件模式全 100644；预览链 spot 6/6（接受逐字保留、拒绝无 nextText/afterHash、无操作恒等、危险键/重复键/schema 不放宽）；服务门控 service.js:697-714 未变；生产差异仅此一条 while 扫描，导出名 S→F2 全同。 |
| B7 回执与重判 | PASS | 本回执自检；AUD-F1–F6 逐条重判见下，F7 单列编排；结论独立三选一。 |

## Criterion coverage

- 首审重判：AUD-F1 **关闭**（线性化+真时序 RED+<8000ms 入测；我复现 F1 57,396ms↔F2 3.3ms）；AUD-F2 **关闭**（checks [A3] 披露偏移/前后值/前缀摘要/追加区间，经我重算为真）；AUD-F3 **基本关闭**（manifest 动作/用途/基线/原不存在齐、无环修正；小残留并入 AUD2-F3）；AUD-F4 **关闭**（本轮真实先红后改，历史次序在 [A4] 如实披露）；AUD-F5 **关闭**；AUD-F6 **部分关闭**（0.3 注两文补齐；exact-forms 统称未纠正 → AUD2-F2）。AUD-F7 属编排：builder 盘读路径本轮 delivered:true、传输 sha 被 lead 钉扎，无需 builder 行动。
- 返修书 C1–C5：C1 部分未达（同 AUD2-F2，其余全过）；C2 PASS；C3 PASS；C4 PASS；C5 部分未达（AUD2-F1 初检失败未保留、checks 冻结先于 check-return 执行而 [E] 预写结果、stdout 字节长度未记且 [B2] "see manifest" 措辞失准）。

## Findings

- **AUD2-F1（P2，留证/时序）** `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/checks.txt:167-169` 与 `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md` §3。事实：初检 check-return（inv002 事件 381）实得 exit 1、errors=1（CR-05：`routing.test.mjs:876` 裸文件名不解析），经 Edit@387 修正后 390/397 两次 exit 0；checks.txt 仅记 "final: exit 0 errors 0 warnings 1"，失败与重试未保留（违反返修书 C5.4“保留失败与重试”、C5.5“初检双流再追加至 checks”——且 checks 于事件 361 已冻结，早于任何 check-return 运行，[E] 属结果预写；预写值与后验事实相符，无伪造）。另 [B1]“full text retained in this file”与“key lines”自相矛盾、双流字节长度缺失、[B2]“see manifest”不实（manifest 不含输出）。影响：证据文本对失败迭代不忠实，违背本轮书对披露的明文要求。建议：原会话微改一轮补记初检双流与修正措辞，或 lead 以 inv002 事件/f2-cert 为替代留证并记录豁免。
- **AUD2-F2（P2，文档）** `dsh-pf-route-config/README.md:25`。事实："formerly rejected exact forms such as … (branch A only)" 仍把仅 A 例子统称 exact forms；返修书 C1 点名纠正该措辞，F2 只追加了澄清句。影响：轻微误导；与 DETAIL 新文的分支表述不齐。建议：改 "formerly rejected tokens such as…" 或限定 "round-trip/exact-value forms" 分称。
- **AUD2-F3（P2，清单形式）** `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/manifest.json:8-9`。事实：baselines 中 S_audit 记为短哈希 `ad69960`，A1（`794905a…`）单列项缺失（书 C5.6 要求 H/S/F1/S_audit/A1/S_rework 全列）；四既有件基线以 AtS/AtF1 给出，未另书 AtS_rework（我已实测 S_rework==F1 指纹，事实为真）。影响：形式不全，可复算性不受损。建议：微改补齐或记录豁免。
- 无 P0/P1 新发现；6000+ 项数值/守卫/预览探针与全事件重放未发现行为回归、越界写入或失实指纹。

## 验证证据

先红（同检查两源，本审计独立执行）：
- RED：`node --import data:<loader→ceb6f69 routing.js> --input-type=module` 同步解析 `'{"x":1.'+200000×'0'+'1}'` → `LOSSY_INPUT 57396ms EXCEEDS-8000ms`，exit=1（watchdog 150s 未触发；首轮 F1 曾测 57.5/57.8s 一致）。
- 修正后：同探针于 F2 工作树 → `LOSSY_INPUT 3.3ms WITHIN-BOUND`，exit=0。
- 历史留证：builder 全文件 RED `node --test …` exit 1（13/12/1，RW01 C4=60894.743ms，stderr 0B）于生产编辑前，见 checks [B1] 与 inv002 事件 321。

后绿：
- 本审计 `node --test dsh-pf-route-config/test/routing.test.mjs` 连续两次：exit 0，各 `tests 13 / pass 13 / fail 0`（<1s）。
- 五组 pattern（`^RC02 C1: |C2: |C3: |C4: |RW01 C4: `）各 exit 0；插件全套 exit 0 `26/26/0 skipped`；`node --check`、`npm run typecheck`、`npm run docs:check`（“文档校验通过（启动包 v4.6，工具 0.1.0）。”）exit 0；node v24.14.1、darwin arm64。
- B2/B4 数据：等价 200000 例 0 分歧；多规模 0.6–1.9ms；矩阵 73+3000 fuzz 0 分歧；chain F[1..5] 复算 5/5 命中；偏移 12371/22992、前缀 `3590d384…`、追加 `ed03a6b0…`（[23385,)）与回执/manifest 指纹 `7682/f7df7634…` 全部实测为真；check-return 复放 errors 恰归因本轮包书两件。

## 未验证

1. 干净 F2 快照上的初/终检原始双流：本仓仅 F2+本轮包树，书禁私建/切树；我以归因复放（两件 undeclared 即本轮包书）+外层事件与 `lead/f2-cert` 钉扎替代，责任 lead 外层留证归档。
2. lead 终检对本 manifest/回执外指针的正式回签文本（f2-cert 已存在但属 lead 工件，不代其结论）。
3. 本审核任务自身的 check-return 与落盘判定：由 PF runner 捕获后执行（A7 同理不预写）。
4. 真实 DSH/UI/C4、多 OS/Node、全仓 npm test：任务书 Non-goals 排除，属范围排除非缺口；builder 未验分列与此一致。

## 自决记录

- 重跑 F1 200k 慢例一次（书称“不要求”但允许）以自证红→绿对，取 150s 外层 watchdog，仅内存加载 `ceb6f69` blob。
- 沿用首轮自写 oracle/探针复验 F2（自件复用被允许，未读 lead f2-cert 探针数值作判据，只作旁证）；本轮未新读 builder 测试断言细节，语义全部以自有探针独立复算。
- 将 fuzz “双错输入”先例维持首轮归因口径（实现先报数值层仍 fail-closed，非缺陷），本轮探针均守单错构造。
- F2 的 checks.txt [A] 历史引用与 [B] 本轮分栏认定满足“不混淆历史补证和当时记录”；据此未重复 AUD-F2。

## 需要人工复核

- 三项 AUD2（均 P2）：建议原 builder 会话微改一轮补披露/措辞，或 lead 评估以 inv002 事件与 f2-cert 留证对 AUD2-F1/F3 出具书面豁免——验收决定权在 lead，本审不代。
- builder 包唯一 CR-12 自列 warning 仍待 lead 明示处置（与首轮同型，预期非阻断）。
- 本轮审核包书两件出现在 builder check-return 复放差异中，归因 setup（03e9338），不指向交付缺陷。
- 编排（AUD-F7 续）：builder 已走盘读交付（delivered:true）；auditor 轮仍按派工以 stdout 捕获，请外层确认对本回执全文判定不再误取摘要。
- 利益冲突申报：无（未参与实现；首轮结论仅作为待重判数据使用）。

## 需要决定

- needs: lead
- blocking: false
- question: AUD2-F1/F2/F3 三项 P2 残留是走原会话微改第三轮关闭，还是以既有外层留证+书面豁免结案？
- options: 微改一轮（约一小时级，仅证据文本与两句文档措辞）；或明示豁免并进入验收
- recommendation: 若 lead 认为 inv002 事件+f2-cert 足以替代缺失的初检保留，可豁免结案；否则建议原会话微改（不动产品代码与测试字节）
- consequence: 豁免则 C5.4 文本要求让位于外层留证；微改则七件指纹需全部重算并走新一轮封检

## 经验系统交付检查

- adopted：OP-006（operator；证据/回执）——B1/B4/B6 的“声明↔实物”对账（allowed_paths、doc_impact、manifest files[]、回执七行、事件重放、F2 blob 五/六方交叉）；结果：路径集合一致、无越界，并据同一方法暴露 AUD2-F1（结果先于运行被写入）与 AUD2-F3（基线列缺项），未据此扩写权限或改产品文档。
- not adopted：OP-002（本审不改 warning 生产/夹具，与返修书拒绝口径一致）；L-002（不涉共享判定/warning 收敛）。
- new：见“本次发现”1 项，供 lead 脱敏入账；本审计未写经验账本或 kit。

## 本次发现

- 触发信号: 证据文件在检查命令执行之前已冻结写入，且只保留通过态、删去同会话内的失败初检
- 一句话结论: 留证文件的写入时序必须晚于其声称的结果；即便事后复跑相符，“先写结论后跑初检+隐去失败”仍违反失败保留义务，独审须以事件时间戳而非文件自述定序
- 证据: inv002 事件 361 冻结 checks.txt、381 初检 exit 1（CR-05）、390/397 exit 0；checks.txt [E] 仅存 final 通过行
- 适用范围: 所有要求“原始双流+失败保留”的交付审核与封检顺序核验
- 失效条件: 任务书允许外层留证替代仓内记录并已明示豁免时
- 复核日期: 2027-03-21