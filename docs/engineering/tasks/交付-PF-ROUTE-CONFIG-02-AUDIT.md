---
title: "交付 · PF-ROUTE-CONFIG-02-AUDIT 独立交付审核回执"
doc_type: delivery_receipt
status: CHANGES_REQUESTED
owner: auditor
last_verified: 2026-12-21
verified_against: ceb6f69cec5be5f305f67c57c6fd9eae5e56d029
---

# 审核回执 · PF-ROUTE-CONFIG-02-AUDIT（首轮 · 独立 auditor 会话）

被审对象：S=`b084d8ef845f7ad4f682e43319d21235555bff24`（tree `8b6ea534…`），F1=`ceb6f69cec5be5f305f67c57c6fd9eae5e56d029`（tree `e29d156b…`，父即 S）；S_audit=`ad69960`（仅追加两份审核包书，产品件与 F1 逐字节相同，已核）。审核会话：本 external-executor 独立 auditor 会话；未参与实现，无利益冲突。全程只读、离线、合成输入；本回执由 PF runner 以 receiptVia=stdout 捕获落盘，auditor 对仓库零写入（结束时 `git status --porcelain -uall` 为空）。

## 一句话结果

F1 的七件实物、原生事件全量内存重放、manifest 无环链与 RED→GREEN 复放全部与申报一致，A∨B 数值域经 71+6000+18+20 项独立 oracle/预览/压力探针零真实分歧；但任务书 C4 自带的“1. 后接 20 万零再接 1”用例实测 ~57.5 秒且为 O(n²) 回溯，交付与 DETAIL 的“无灾难性回溯/及时返回”声称失实，另有 C5 封存与披露格式缺口和两处双语说明错置——结论 CHANGES_REQUESTED。

## Review conclusion
CHANGES_REQUESTED
理由：交付内容真实且数值语义正确（独立复算零分歧、事件重放逐字节吻合），但 C4 资源边界声称与实测矛盾（可定位、可修），且 C5.1/C5.2/C5.5 的多项证据披露义务未满足，A5 有两处文档失实；均属可判明的证据缺失与具体缺陷，未达 ACCEPTED 的“无真实发现或实质缺验”。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-AUDIT.md`

（本行由 PF runner 以 receiptVia=stdout 捕获落盘；auditor 本人零写入、未创建证据目录。被审七件比对见“逐条判据结论/验证证据”，审核包书与 runner/ledger 属基础设施，单列于“需要人工复核”。）

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| A1 冻结/范围/回执来源 | PASS | S/F1 树、父链、`git diff --raw` 恰四改三增、三新增件在 S 不存在；七件 blob 字节与 SHA-256 全部命中审核书 F1 表；S 包书 S..F1 同字节（83266aaa…/17e2d976…）；裁决 7f770900…、scope cd50cf47… 命中。原生事件流（276 事件）重放全部 21 个成功 Write/Edit：七件终态逐字节=F1 blob（含回执 Write@200=10638→Edit@212→Edit@215=10597/da497283…==lead 恢复件==F1；routing.js 3 编辑、test 8 编辑全部唯一命中）；越界写入 0；传输事件见 AUD-F7。 |
| A2 数值接受域 | PASS | 自写独立 oracle（规范三元组 + 带显式指数的精确 BigInt 有理数交叉乘，先写预期后调用），矩阵 71 探针 0 分歧（zero 12 / A-only 9 / B-only 23 / both 11 / LOSSY 16）；裁决三行同 bits `483a784379d99db5`，前两接受、末位 1 双否 LOSSY；±0 经 Object.is 保符号；2^60/2^64/2^100/2^1000/2^1023 长短写法、邻值（2^60+1、2^64+1、9007199254740993、1.0000000000000001、4e-324、1e±400）全对；6000 例随机 fuzz：5994 一致，6 例为本人探针“非法后缀+前缀数值双错”归因件（实现先判数值层，仍 fail-closed，非产品缺陷）。两处替换字节级复核：偏移 12371/22992 两个 0x30→0x31，其余前缀 23385 字节逐字节同 S，追加段自 23385 起。 |
| A3 解析/编辑链/保真 | PASS | 内存探针：危险键（含 \u 转义等价）、重复键、孤立代理、前导零/裸 NaN/尾随垃圾各单错码全对；timeoutMs=-5、retry.maxAttempts=2.5 仍 INVALID_SCHEMA（数值放行不绕 schema）；auditor*/reviewer* 只读链（readOnlyProfiles 四项）。previewRouteChange：接受项在目标前/内/嵌套数组、混合 CRLF/LF、多模式转换/无操作/幂等复放，nextText 全词元逐字保留、UTF-8 往返、before/afterHash 重算相符、isNoOp 正确；拒绝项 ok=false、无 nextText/afterHash/令牌。service.js:697-714 `if (!preview.ok)` 门控静读属实；插件全套 25/25。新旧区分：本切片仅改数值域，无行为回归。 |
| A4 算法与资源边界 | FAIL | 上界推导成立（dExp∈[−1074,308]、sigDigits≤1383 先于 BigInt，见 routing.js:36-37；实测 500k-9s/200k-7s/e±999…/残缺 e+/畸形语法均 <10ms 原码返回）；但 routing.js:73 `replace(/0+$/,'')` 对“长零后接非零”呈二次回溯：25k→0.9s、50k→3.6s、100k→14.7s、任务书 C4 明列的 200k 例→57.5/57.8s（复现两测），逼近并随规模突破 60s 上限；与 DETAIL.md:33、交付-PF-ROUTE-CONFIG-02.md:35“无灾难性回溯/及时返回”直接矛盾（AUD-F1）。根因在 S 已存在（canonicalDecimalParts 未改动），属 F1 义务范围内的证据与文档失实。 |
| A5 双语说明 | FAIL | README.md:25 与 DETAIL 的 A∨B、三行裁决、负零、拒绝域、原文保证与实测一致，且无夸大真实验收（README:3 明示独立隔离插件）。两处失实：DETAIL.md:28 把 `1152921504606846976` 列为分支 A 示例（实测 A 假：String(2^60)=`1152921504606847000`，系 B-only 接受，两文不一致，AUD-F5）；C1 要求的“以 0.3 说明最短往返不保证实值精确”在 README 完全缺失（AUD-F6）；DETAIL.md:33 回溯保证失实（并入 AUD-F1）。 |
| A6 原始留证与独立重放 | FAIL | checks.txt [1]-[3] 双流/退出码/计数与我方复放一致（RED exit 1=3 红 1 绿，GREEN×2=4/4）；[4][5][6] 为压缩摘要而非逐字双流（文件头自称 raw streams）；S 基线指纹、H 记录、两处替换偏移/前缀摘要、三行 RED 各例原始输出均无留证（任务书 117-120 行义务）；RED 系生产代码改动（事件 70-78）之后经临时换源重放（事件 165），与“先红才改生产”次序不符；manifest 内填回执终版摘要而回执缺 manifest 摘要（C5.5 反向）（AUD-F2/F3/F4）。留证声称与 outer 记录（check-return-recovered.json：ok true、errors 0、warnings 1 唯一 CR-12 自列，逐字核过）相互吻合，无造假。 |
| A7 回执与复核规则 | PASS | 本节即自检：首部六字段、十节齐全、A1–A7 各列判定、findings 带 ID/级别/定位/复现；结论三选一独立作出；未预写 PF 落盘与本任务 check-return 结果（见未验证 2）。 |

## Criterion coverage

原 C1–C5 映射：C1 部分未达（AUD-F5/F6 文档项，其余 PASS——导出名 S/F1 全同、无新 I/O、错误码保持，静态复核+RC02 C1 实测）；C2 PASS（A2 全矩阵独立复算 0 分歧，替换逐字节合规，追加段无干扰）；C3 PASS（A3 全项）；C4 FAIL（AUD-F1）；C5 FAIL（AUD-F2/F3/F4 披露与封存序缺口；红→绿内容本身经双方复放成立）。

## Findings

- **AUD-F1（P1，实现/留证/文档）** `dsh-pf-route-config/src/routing.js:73`。事实：`allDigits.slice(firstNonZero).replace(/0+$/,'')` 在“长零串后接非零”时 O(n²)；本审计独立复现 `{"a":1.`+200000×'0'+`1}` 单例解析 57.5s 与 57.8s 两次（外层 175s watchdog 未触发），25k/50k/100k 分别 0.9/3.6/14.7s 呈平方律；`dsh-pf-route-config/docs/DETAIL.md:33` 与 `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md:35` 声称该族“及时返回、无灾难性回溯”，RC02 C4 自测样本（'0.'+zeros+'1'、zeros 前置或尾零收尾）恰全落 O(n) 路径。影响：任务书 C4“专查长零后接非零的尾零剥离，避免反复回溯”未满足；~23 万位以上即超 60s 上限；文档保证失实。根因自 S 继承，非本切片新引入行为。建议：改线性去尾零（手写 while 或 lastIndexOf 定界），把书内该例纳入 C4 并附规模外推，修正两文措辞。
- **AUD-F2（P2，留证）** `docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt` 全篇。事实：任务书 117-120 行要求记录两处替换“旧串、新串、偏移、前缀摘要、追加区间、新测试字节与 SHA-256”及三行各例 RED 原始输出；checks.txt 均无（本审计以 S/F1 blob 自行推得偏移 12371/22992 与追加起点 23385，前缀除两点外逐字节同）。影响：历史留证不完整，须靠独审重算补全。建议：补披露段落或引用 lead 外层记录并声明。
- **AUD-F3（P2，留证/封存序）** `docs/engineering/evidence/PF-ROUTE-CONFIG-02/manifest.json:48-51、21-58`。事实：C5.5 要求 manifest 对 manifest/回执两行仅给终检外部核验位置、不内填终版字节或摘要，且回执应记录已冻结 manifest 的字节与 SHA-256；实际 manifest 内填了回执 10597/da497283…，回执（交付-PF-ROUTE-CONFIG-02.md）则完全没有 manifest 字节/摘要；manifest files[] 亦缺每项动作与用途、H 基线号、四既有件 S 基线指纹、三新增件“原不存在”声明（本审计已独立验证该三事实为真）。影响：无环链本身成立（F[1..6] 全部复算命中），但封存协议不符 S 原文。建议：按书改行位置/补回执侧 manifest 指纹，或交 lead 明示豁免。
- **AUD-F4（P2，留证/次序）** 事件序：builder 原生会话 Edit@70/75/78（生产改动）先于事件 165 的临时换源 RED 重放；checks.txt [1] 记录的是 pattern 命令（`^RC02 `）非任务书“首行命令”（全文件对 S）。事实核对：本审计用内存 ESM loader（`--import data:` 钩子将 `src/routing.js` 解析为 S blob，零落盘）复放全文件于 S：exit 1，tests 12/pass 9/fail 3，旧八组全过、RC02 C1/C2/C3 真实行为性 LOSSY 失败、C4 过——历史 RED 内容属实，“先红后改”次序未留证。建议：补记次序事实或在 checks 中引用本类复放命令。
- **AUD-F5（P2，文档）** `dsh-pf-route-config/docs/DETAIL.md:28`。事实：`1152921504606846976` 列于“分支 A”示例；实测 String(2^60)=`1152921504606847000`，规范串不等 → A 假，仅 B 成立；README 无此错置。影响：误导读者该写法属最短往返形。建议：移入 B 例。
- **AUD-F6（P2，文档）** `dsh-pf-route-config/README.md:22-25`。事实：C1 义务“以 0.3 说明最短往返不保证十进制实值精确”在英文 README 缺失（DETAIL 仅以 B 例间接呈现，无明示句）。影响：英文用户可能误以为 A 接受即实值精确。建议：补一句。
- **AUD-F7（P2，基础设施，非 builder 缺陷）** 传输事件：raw stdout 1300455B/049e4f4f…、completion.json 800B/bf975b91…、覆盖件 381B/d74115ef… 全部命中审核书；stream 末位 result 事件正文即 381 字节摘要（sha 前缀 d74115ef 吻合）；`src/commands/run.ts:852-858` 在 receiptVia=stdout 时以捕获文本原子覆盖回执文件→front matter 缺失→`lead/runs/builder-r1-first.json` delivered:false/invalid_receipt（子进程 exit 0、466900ms）。builder 内容经全量事件重放证明完好且与 F1 逐字节一致；归因为编排配置，符合审核书“外层覆盖不归 builder”。恢复链事件 200/212/215 之外无其他针对回执的操作。建议：确认后续派工不再复用 receiptVia=stdout 于写盘型 builder。

## 验证证据

先红（历史 + 独立复放）：
- 历史留证 checks.txt [1]：`node --test --test-name-pattern='^RC02 ' dsh-pf-route-config/test/routing.test.mjs`（S 源）exit 1，`tests 4 / pass 1 / fail 3`，stderr 0 字节；关键行 `✖ RC02 C1…`、`✖ RC02 C2…`、`✖ RC02 C3 AssertionError … preview failed for 9007199254740993000000000000000000000000.0`、`✔ RC02 C4`。
- 本审计全文件 RED（内存 loader，S routing + F1 冻结测试，命令同任务书首行）：exit 1；`tests 12 / pass 9 / fail 3`；旧八组 8/8 全 ✔；`✖ RC02 C1/C2/C3`、`✔ RC02 C4`。

后绿（同环境同目录）：
- `node --test dsh-pf-route-config/test/routing.test.mjs` 连续两次：exit 0，各 `tests 12 / pass 12 / fail 0`。
- 四组 pattern 命令各 exit 0（1 pass/0 fail）；`node --test dsh-pf-route-config/test/*.test.mjs` exit 0 `tests 25 / pass 25 / fail 0 / skipped 0`；`node --check` exit 0；`npm run typecheck` exit 0；`npm run docs:check` exit 0（“文档校验通过（启动包 v4.6，工具 0.1.0）。”）；node v24.14.1（与留证一致）。

七件实测（F1 blob 与工作树双核一致）：routing.js 43392/374559e5…、routing.test.mjs 40163/fbc739be…、README 5603/36019d39…、DETAIL 8691/a54f3ad8…、checks.txt 11987/08c9f860…、manifest.json 5253/ee4c807a…、回执 10597/da497283…；manifest chain F[1..6] 全部复算命中；21 个原生 Write/Edit 事件重放终态逐字节=F1。

oracle/资源/传输分栏：A2 矩阵 71 探针 0 分歧、fuzz 6000 例 0 真实分歧、三行同 bits 异判；A4 压力 18 例全按原码（AUD-F1 的 57.5s 例含两次复测与四规模数据）；传输件三 hash 全命中、result 事件↔381B 覆盖件绑定；check-return 复放（--base=S，本 S_audit 树）：exit 1，errors 2=恰为审核包书两件的 CR-12 undeclared、warnings 1=CR-12 回执自列——builder 七件零越界，与 lead 外层恢复记录（ok true/errors 0/warnings 1）逐字相容。

## 未验证

1. 干净 F1 快照上的 builder check-return 终检原始双流：本仓仅 S_audit（含审核包书），审核书禁止私建/切换/过滤，故由本树复放并按事件归因（见上）；纯净复跑责任在 lead 外层留证。影响：C5.7 的“终检原始记录”本审计无法亲手闭环。
2. 本审核任务自身的 check-return：回执未落盘（只读红线），且审核书 A7 禁止预写 PF 落盘结果；由 PF runner 捕获后另行执行，责任 lead/runner。
3. 真实 DSH 宿主、浏览器 UI、真实 C4、多 OS/Node 矩阵、全仓 npm test：任务书明示排除，属范围排除而非缺口（与 builder 留证口径一致）。
4. builder stderr 件未单独哈希复核（completion 报 rawStderrBytes=0 且 sha=e3b0c442… 为空流指纹，间接一致）。

## 自决记录

- 用 `--import data:` 内存 ESM loader 完成“S 源 × F1 冻结测试”的全文件 RED 复放，避免任何落盘/切树；结论等价性由 loader 仅重映射 routing.js 解析保证（其余导入原样穿透）。
- 先自写 oracle 与探针、后读 builder 追加测试（仅抽查 C1/C4 断言文本与定位），未读 lead 的 numeric-oracle-probes.mjs，满足“不复用 oracle”的独立性。
- fuzz 中 6 例“非法后缀+前缀双错”记为本人探针工件而非产品缺陷：两分类均为 fail-closed，任务书单错构造应使用数值层可通过的前缀（书 113 行），已按此另行单错复测。
- 以 git blob（非工作树）作为七件权威指纹源，另证工作树与 F1 逐字节相等，满足“严禁拿工作树 HEAD 代替 F1”。
- 结论选择 CHANGES_REQUESTED 而非 ACCEPTED：内容真实但存在可定位失实声称与合同披露义务缺口；不代 lead 验收。

## 需要人工复核

- CR-12 自列回执 warning（builder 包）为唯一豁免项，须 lead 明示处置（其余警告/错误为零，已核）。
- AUD-F3 封存序偏差是否可豁免（链已实证无环且全部可复算）由 lead 裁量；AUD-F1 修复涉及产品一行改动与 C4 样本扩充，属下一轮 F2 范畴。
- 基础设施：S_audit 追加件出现在 builder check-return 复放差异中，归因 setup（事件 200 行区间的 ad69960），不指向交付缺陷；runner 覆盖事件见 AUD-F7。
- 本审计与 lead 预审合同（PREREVIEW-AUDIT-CONTRACT.md）无冲突项需申报；利益冲突：无。

## 需要决定

无

## 经验系统交付检查

- adopted：OP-006（operator；回执/证据）。做法：将 doc_impact 声明、回执变更文件七行、manifest files[]、审核书 F1 表、git diff 与实际 blob 五方逐路径交叉核对；结果：路径集合完全一致、无漏列越界，同时暴露 AUD-F3（声明了终检位置却内填摘要）——正是“声明↔实物”核对能抓而“只看形式齐备”抓不到的偏差。
- not adopted：OP-005（文档检查器设计，本任务不改检查器/产品文档，不相关）；L-002（共享纯函数 warning 收敛，本任务不新增判定面，不相关）。
- new：见“本次发现”1 项，供 lead 脱敏后决定是否入账（auditor 不写账本）。

## 本次发现

- 触发信号：交付方与说明文档声称“均在时限内/无灾难性回溯”，且其自选压力样本全部快速通过
- 一句话结论：复核资源上界声称时，必须独立复算任务书点名的最坏用例并做规模外推计时；实现方自选样本可能恰好绕开二次回溯分支（本例尾零串前置或收尾即 O(n)）
- 证据：routing.js:73 replace(/0+$/,'') 实测 25k/50k/100k/200k→0.9/3.6/14.7/57.5s 平方律；RC02 C4 样本集不含“长零后接非零”形
- 适用范围：解析器、纯计算与任何带时限判据的独立审核
- 失效条件：实现改为线性去尾零，或任务书时限判据明确允许“上限内即通过”而不要求渐近性
- 复核日期：2027-03-21