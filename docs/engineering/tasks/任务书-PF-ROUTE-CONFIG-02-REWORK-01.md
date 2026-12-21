---
title: "PF-ROUTE-CONFIG-02-REWORK-01 · 路由数值首审返修：线性去尾零、最坏形状回归与独立补证"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-21
verified_against: 794905a715def73d7e341e7f874d4181902a7c28
authoring:
  seat: Astra
  output_ref: pf-route-number-01.OJTUhx-rework/PF-ROUTE-CONFIG-02-REWORK-01/v1
  content_sha256: 9e1a2c168cdd55f1eeecf9798dc65b05da68cb086a8138f23af1de9c939fc399
---

# PF-ROUTE-CONFIG-02-REWORK-01 · 路由数值首审返修：线性去尾零、最坏形状回归与独立补证

**Astra 草案，待 lead 审签；不是派工令。** 承接 A1 的 CHANGES_REQUESTED，由原 builder 原生会话在 F1 内容上仅修 canonicalDecimalParts 去尾零二次回溯，不改变 A∨B 数值契约。追加真实最坏形状测试，纠正英中说明，以本任务独立证据及回执逐项回应 AUD-F1–F6，历史原件冻结。

## 签发与基线

`lead/RULING-REWORK-TASK-BOUNDARY.md`（SHA-256 `8623d538a2b50021537724c0e08ae3a39474473416c32401c5a5f330f575d716`）优先于初请 `lead/REQUEST-AUTHOR-REWORK.md` 的跨任务写集和文档清单。沿用原数值裁决，旧任务书只作历史合同和语义依据，不重授旧路径。施工不需访问 lead 区。

| 角色 | 提交 | 用途 |
|---|---|---|
| H | `dc47fc8798a4f9ba8f117de384fbe08c35f77558` | 原任务作者观察点 |
| S | `b084d8ef845f7ad4f682e43319d21235555bff24` | 原施工 setup，旧核与旧测试 |
| F1 | `ceb6f69cec5be5f305f67c57c6fd9eae5e56d029` | 原交付七件，返修内容基准 |
| S_audit | `ad699608fa353e71f6b479db5676976e5b07a07c` | 仅加审核包书 |
| A1 | `794905a715def73d7e341e7f874d4181902a7c28` | 仅加首审回执，tree `2287e3600589c1863a1a8c04b51cfed4885ea3ac` |

1. lead 仅在副本完成三源检索、注入和包书复算；独立合同预审、签发后，只将本任务包书两件加在 A1 上建立 S_rework。lead 在派工记录填真实原 builder session id 并与首轮记录核对，确认原 auditor 会话可续、外部终检留证位置与防覆盖方式。AUD-F7 属编排：写盘型 builder 禁用 stdout 摘要覆盖回执，不改 runner。无原会话不得另起替代。
2. 仅由该 builder 原生会话在 `/private/tmp/pf-route-number-01.OJTUhx/impl/repo` 续作，核物理路径、无别名、Node 24、预置工具及隔离环境。SETUP_OID 必须取 lead 明示的完整 S_rework，核 HEAD 相等、父链、各步差异及初始索引、未跟踪和忽略项。S_rework 未知不可猜，不回退树，不把 setup 两件计入交付。先逐项阅读并复算包内 required_reading 的 A1 指纹。
3. 对照 git blob 与工作树，记录 H/S 原四件基线、F1 四改三增（S 无后三件）、A1 和 S_rework 中 F1 七件原字节不变。新三件在 S_rework 必须不存在。首审 `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-AUDIT.md` 为 17261 B，SHA-256 `04fd87a46216a9ebd3262df0e05dbfff2d285d4e717c925b95935c7da91185cc`。各次核原件不变，不把旧报告的结论改成已通过。

### F1 原件索引（原字节）

| 路径 | bytes | SHA-256 |
|---|---:|---|
| `dsh-pf-route-config/src/routing.js` | 43392 | `374559e58fceb31e4743f6f960f6bedb26d6570281d0d8a339adc866a6eda9e8` |
| `dsh-pf-route-config/test/routing.test.mjs` | 40163 | `fbc739be52a7b66d61c02d2dd535267b9b79daba9a7a78fa63e1866668f4020e` |
| `dsh-pf-route-config/README.md` | 5603 | `36019d392c5d563eb80560f2033c438c2ea4446b3efef8ab4850b30a86392451` |
| `dsh-pf-route-config/docs/DETAIL.md` | 8691 | `a54f3ad84751b085337090ba1f145b725e496e706291433bbd2304e3d2ef8186` |
| `docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt` | 11987 | `08c9f860b861cfb336090fb660a5b6607707e409cba64cfb8b89da8fdfac7fc8` |
| `docs/engineering/evidence/PF-ROUTE-CONFIG-02/manifest.json` | 5253 | `ee4c807a6a0b9130e18e5231b16a5b35bf63df2e5f1aa1f9b13c7f9738b744a3` |
| `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md` | 10597 | `da49728370fb65b5bdf912c47203d7d29d6c1d83959e5faa58532662037b76f4` |

## 写集与红线

包中六条 allowed_paths 展开后只允许下列七个普通文件。前四修改，后三新增；证据目录的通配符不是额外写权。

1. `dsh-pf-route-config/src/routing.js` — 仅去尾零
2. `dsh-pf-route-config/test/routing.test.mjs` — 仅末尾追加
3. `dsh-pf-route-config/README.md` — 英文澄清
4. `dsh-pf-route-config/docs/DETAIL.md` — 中文纠错
5. `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/checks.txt` — 本轮原始记录及历史补证
6. `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/manifest.json` — 本轮清单
7. `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md` — 本轮回执

- 仅 lead 签发后在指定隔离根由原 builder 原生会话续做。六项声明仅容七件，证据 glob 只准 checks.txt 与 manifest.json。严禁触碰主仓、作者区、lead 区、历史、包书、其他路径或改变模式、链接、索引。
- 测试仅末尾追加，不改 F1 任一字节或削弱、跳过、替换断言。不得按值、键、形状、环境特判，不换源伪造先红，不混淆历史补证和当时记录。
- 离线、仅合成输入、Node 内置能力和预置工具。禁止联网、凭据、安装、真实模型或配置、启动宿主、派子任务、暂存、提交、推送、gate、签发或自验收。仅既有 service 测试可操作其隔离临时合成夹具，新增用例纯内存。
- 授权、会话、基线、原件、依赖、时序、范围或证据有疑即停报 lead；不得绕过校验或补造记录。
- forbidden_paths 及所有未列路径禁止写入，特别是 PF-ROUTE-CONFIG-01、F1 后三件、A1 首审回执、原包书、审核包书、本包书、其他测试、服务、配置、脚本与账本。不建旁路日志或快照，不改 Git 历史。首轮真实缺口只能在本任务以旁证和更正说明处理。

## Acceptance criteria

**执行顺序以 C5 为准，先读完再动手。** 各项必须在新 checks、manifest、新回执中互相可定位。以下 C1–C5 承接原判据，不将首审已通过的行为重定义。

### C1　生产边界与双语说明（AUD-F1、F5、F6）

- 生产仅 `dsh-pf-route-config/src/routing.js` 的 canonicalDecimalParts，F1:73 的 `allDigits.slice(firstNonZero).replace(/0+$/, '')` 改为最坏 O(n) 等价剥尾。可自末端单调左移找到末个非零，再按首末边界一次截取；证明不越过首个非零、不去中间零、无尾零时原样，全零仍走既有分支。不得改变符号、exp10、扫描、转换、BigInt、错误内容和定位、导出、设施或 I/O。
- AUD-F5：DETAIL:28 从 A 示例移走 `1152921504606846976`（2^60），列作 **仅 B**。其最短串 `1152921504606847000` 与该整数十进制规范值不等；不要混用邻值。README:25 和 DETAIL 同步。
- AUD-F6：README 英文及 DETAIL 中文明说 `0.3` 仅 A，最短往返接受不代表十进制实值精确；对应 binary64 精确值为 `0.299999999999999988897769753748434595763683319091796875`。纠正把仅 A 统称为 exact forms 的措辞，保持旧例变化、负零、拒绝域与原文保证。
- 两文逐处核实资源措辞，特别是 DETAIL:33。去尾零线性不等于整条链恒时；区分随输入增长的扫描和字符串空间、受限算术、实测环境和验收时限。不得用位数界承诺任意输入“及时返回/无灾难性回溯”，不得宣称真实环境验收。列出改前后定位，人工复核，不能用 docs:check 代替。

### C2　接受域和历史对照（AUD-F2）

合法 JSON 数须有限。零保留符号，非零下溢到零拒绝。其余当且仅当 A（原文与 String(Number(token)) 无舍入十进制规范化相同）或 B（十进制数学值等于实际 binary64 精确值）才接受。域外 LOSSY_INPUT，语法错 INVALID_JSON，模型校验仍 INVALID_SCHEMA。禁止近似、截长、改阈值或重新序列化。保持独立 BigInt 有理数对照与原边界矩阵，核 ±0、长展开、极端指数、正规/次正规、最大有限、同舍入邻值和正负上下溢。

| 三行同一 Number，逐行独立核解析与预览 | A | B | F1 及返修预期 |
|---|---|---|---|
| `9007199254740993000000000000000000000000.0` | 是 | 否 | 接受，42 字符不动 |
| `9007199254740993057810092162800527867904` | 否 | 是 | 接受，逐字不动 |
| `9007199254740993000000000000000000000001.0` | 否 | 否 | 拒绝，LOSSY_INPUT |

1. 从 S、F1 复算原测试差异，在新 checks 列 H/S 第 258 行 hugeFloat、第 491 行 lossyLiterals 各自完整前后摘录、旧串和新串（表第一行→第三行）、零基字节偏移 12371、22992（各 0x30→0x31），核两处原错误类型、码及原有预览断言均保留。比对 S 前缀 23385 B，除这两字节完全相同；记替换前后前缀及 F1 追加段 [23385,40163) 的字节、摘要。**不是再次授权替换**。本轮 [0,40163) 必须逐字节等于 F1，另记新追加区间、各段和整文件字节、SHA-256。
2. 原 checks [1]–[3] 按实际命令保留引用，[4]–[6] 是摘要非原始双流。注明 F1 首轮生产编辑事件 70/75/78 先于 165 换源重放，旧 RED 用 `^RC02 ` 过滤，不是先红才改，也不是全文件。首审全文件复放 12 项过 9 败 3 是独审结果，不冒充 builder 原始流。逐条更正旧回执 C4/C5 及错误摘录，以原文位置和实测为准。
3. **历史补证单独分区**：只读取本地 git blob，不换工作树。以 Node 内存加载 S 原核，核源摘要与模块解析；复放 S 原八组、S 核配 F1 测试全文件（只在内存绑定历史模块，可用首审 loader 方法），分别留命令、加载方式和原始双流。用合法合成夹具逐例独立探测上表三行，另按原 C5 单独探测旧 42 字符、2^60 完整整数、上述 0.3 长精确展开在 S 上应接受却实得 LOSSY_INPUT 的 RED，含至少一次真实公开预览失败。列各例原始输出、预期、实得及 F1/最终对照；末位 1 在 S 仍拒绝，不能算红。若当时逐例原始记录缺失，明确写缺失，现时复放注明日期与来源，不得倒填；任何缺验报 lead。历史补证不替代 C5 本轮时序。

### C3　解析与预览不回归

核原八组、RC02 C1–C4 和插件套件的具体断言。危险键、重复键、孤立代理、畸形 JSON、schema 和 auditor*/reviewer* 只读链不放宽。接受项在目标内外及嵌套位置经 previewRouteChange、最小 CST 编辑、候选复验，整份 nextText、UTF-8、混合行尾、前后哈希、插删改、无操作与幂等逐项核对。拒绝在签发前，无遮蔽错误、无候选、afterHash、令牌或写入。静核服务门控、复验和原测试，不改服务、不真实保存。

### C4　最坏形状与上界（AUD-F1）

- 本轮仅在 F1 测试末尾追加独立顶层 `RC02 RW01 C4: ` 前缀用例。构造 JSON 文本 `'{"a":1.' + '0'.repeat(200000) + '1}'`，直接传给 parseModelsConfigStrict；不得预转为 Number、引用数字串、以 0. 开头或用末尾全零代替。该值舍入为 1，但既不匹配 A 也不满足 B。只接受抛出 ModelsRoutingError 且 code 严格等于 LOSSY_INPUT。
- 预构造输入，单调时钟实测一次完整同步解析至捕获异常，先输出规模、类型、码与毫秒数，再断言码和 **<8000 ms**，不打印巨串。不要在计时路径使用 F1 测试自身同型正则 oracle（:521）。阈值沿用同文件余量；A1 同形约 57.5/57.8 s，不能借此预填本轮值。RED 全文件只需这一项最坏形状，不在同次串加多个慢例。外层独立进程看门狗逐次硬限 60 s，能终止阻塞子进程；超时杀死不算行为红，不准临时放宽。
- GREEN 后另以同入口分别记录 25k/50k/100k/200k 零的返回码与耗时，写出可重放命令，和首审历史 0.9/3.6/14.7/57.5 s 区分。趋势仅佐证，不以短样本比值作脆性断言。给单调扫描最多 n 步、截取至多 n 字符的证明；核全零、长尾零、内部零、负号、小数及指数抵消。复核原书 C4 全表，包括 500000 个 9、200000 个 7、长零抵消、指数前导零、极端正负指数、负零及残缺 e± 等语法单错；缺项以纯内存探针补证。
- 原有界算术不改：规范非零 D×10^q 去冗余零后，有限 binary64 绝对值小于 10^309，乘 2^1074 为整数，B 精确展开至多 1074 小数位；A 最短至多 17 位，首位阶 −324 至 308。因此 q（代码 dExp，非 exp10）在 [−1074,308]、D ≤1383 位足够；复核先界定再构造十进制 BigInt/幂、二进制有效数 <2^53、binExp 在 [−1074,971] 及两侧乘积上界。不得按原串长度拒绝。挂起、异常内存增长、崩溃或错误类型不符均失败。

### C5　真实时序、证据与交付（AUD-F2、F3、F4）

1. **基线**：签发后先运行下列首行，F1 原版 12 项应全部通过。原生执行事件与外层留证按时间保全。此时及 RED 完成前，工作区只允许追加测试，其他内容包括证据暂不写；由外层捕获或内存保留双流，稍后原样入新 checks。
2. **先红**：冻结新测试字节和 SHA-256；记录仅测试有追加的差异、F1 原核指纹。再跑首行全文件，必须 exit 非零、旧 12 项全过、最坏例按正确错误码返回但因耗时断言失败，保留真实耗时、原始双流和事件定位。直到该结果留存才允许首次生产编辑。空匹配、超时、语法、导入、无关失败、换源事后重放不算；未红即停报。冻结后不得改测试，确需变更先报 lead 重建干净轮次，保留失败史。
3. **后绿**：仅改 C1 指定剥尾，再以最终核及冻结测试原字节、同环境同目录连续两次跑首行，均 exit 0 全过且耗时达标。完成文档、历史补证、补充探针及其余验证。前五条 pattern 分别按 F1 实际冒号标题和新增前缀命中，逐组至少一项；核旧八组、原四组、新组、向量数和总数。完整 routing 和全插件须零失败、跳过、取消、待办。typecheck 仅根 TS，docs:check 仅版本；另核 JS 语法、行为与文档。
4. **原始记录**：新 checks 按阶段及 C1–C5、AUD-F1–F6 标号。每条实际命令（含探针全文、环境、cwd、版本、输入和核/测试指纹、开始结束时间、耗时、退出码或信号、stdout/stderr 分流原字节及长度，空流也记）可无损复放，必要时可逆编码。保留失败与重试，不用摘要替代，不带密钥。历史索引、现时复放、本轮实测分栏；记 F1→首审→本轮更正关系、算法论证和文档差异。
5. **初检**：七件初稿齐备后静止，按下列 docs:check 至末行核范围、指纹及显式基准。检查 HEAD 未动、索引无差、未跟踪与忽略项对照基线，四改三增无越界；另核新文件空白、类型和模式。先在外层或内存取得初检双流再追加至 checks，标注初稿非终版，冻结 checks。
6. **无环封存**：新 manifest 为合法 JSON，按前述七件顺序逐项记路径、动作、用途、四既有件 S_rework 基线 blob/字节/SHA-256、三新增原不存在。单列 H/S/F1/S_audit/A1/S_rework、旧七件及首审指纹、工具、分组与退出码、重放方法、判据及发现到 checks 的段号、DOC-01、警告和未验。只内填最终四改件和新 checks 的字节及小写 SHA-256。manifest 自身及新回执两项只指向 lead 派工时给定的外部终检位置，不内填终版字节或哈希。冻结 manifest 后在新回执写入其实际字节数与 SHA-256；回执不填自身指纹，不回写上游。
7. **终检**：冻结新回执后重跑 docs:check 至末行，lead 在隔离外层独立保存命令、原始双流、退出码、最终七件清单和时序记录，核 manifest、回执及冻结历史。不预填终检，不向七件回灌终检。上游改动须重算下游并复验。两次 check-return 均须用实际 S_rework、完整差异、exit 0、errors=0。仅可有一条 CR-12 因新回执自列而生的 warning，原样记路径、次数、级别交 lead 明示处置；无则写无。不得删除回执自列或过滤差异消警。其他警告、错误或缺证不得报通过。

### 自检命令（仅签发后，按阶段执行）

```sh
node --test dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C1: ' dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C2: ' dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C3: ' dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C4: ' dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 RW01 C4: ' dsh-pf-route-config/test/routing.test.mjs
node --check dsh-pf-route-config/src/routing.js
node --test dsh-pf-route-config/test/*.test.mjs
npm run typecheck
npm run docs:check
git rev-parse HEAD
git diff --check "${SETUP_OID:?}"
git -c core.quotePath=false diff --name-status --no-renames "${SETUP_OID:?}"
git diff --cached --exit-code "${SETUP_OID:?}"
git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored
wc -c dsh-pf-route-config/src/routing.js dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/README.md dsh-pf-route-config/docs/DETAIL.md docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/checks.txt docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/manifest.json docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md
shasum -a 256 dsh-pf-route-config/src/routing.js dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/README.md dsh-pf-route-config/docs/DETAIL.md docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/checks.txt docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/manifest.json docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md
node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-02-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md --base="${SETUP_OID:?}" --json
```

## Document impact

- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/docs/DETAIL.md`
- `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md`

DOC-01 只列英中说明和新回执。两件新证据另在写集、变更文件与 manifest 逐项核验，历史证据及回执只读。

## 新回执与复审

仅在第七件交付。首块含 title、doc_type: delivery_receipt、status、owner: builder、last_verified 实际日期、verified_against 完整 S_rework。无提交，不加交付事实块。以下十个二级标题依次填写，不留空：

1. `## 一句话结果`　写明原 builder 原生会话续作、lead 核定的真实 session id、F1→A1→S_rework 与隔离结论。
2. `## 变更文件`　七件逐行反引号相对路径，含新回执，排除 setup 和历史原件。
3. `## 逐条判据结论`　C1–C5 各列结论和缺口；另逐条列 AUD-F1 性能与失实、F2 补证、F3 封存、F4 次序、F5 例值、F6 解释，逐行写事实、处理、证据定位及剩余限制。F7 仅报编排核对。
4. `## 验证证据`　首轮冻结件与新证据衔接、历史更正、先红后绿的命令/退出码/关键输出/指纹、范围、冻结 manifest 字节和 SHA-256、初检及外部终检位置。
5. `## 未验证`　列实质缺验及范围排除：真实配置、DSH/UI、真实 C4、其他平台、全仓测试、gate、提交推送、独立复审等。
6. `## 自决记录`　算法选择、阈值、理由和影响。
7. `## 需要人工复核`　历史时序不可追改、复放边界、性能、风险、实际 CR-12 与 lead 处置。
8. `## 需要决定`　无则写无；有则每项用 needs、blocking、question、options、recommendation、consequence 六行短横线键值，needs 限 user/lead/astra，blocking 限 true/false。
9. `## 经验系统交付检查`　按注入项写 adopted（ID、来源、做法、结果与证据）、not adopted（ID 和理由）、new。
10. `## 本次发现`　无则写无新增；有则按触发信号、一句话结论、证据、适用范围、失效条件、复核日期六行短横线键值。

初检通过才可填 READY_FOR_REVIEW 送终检；终检不通过即撤回并重新封存。实质缺验 DONE_WITH_UNVERIFIED，阻塞 BLOCKED，不自报 ACCEPTED。由 lead 在外层冻结最终交付供原 auditor 同一原生会话只读复审。不得自行派工。

## Release criteria

lead 在副本完成三源经验注入、摘要复算、独立预审和签发 S_rework，核实原 builder 会话后才派工。C1–C5 全满足，AUD-F1–F6 各有可重放关闭证据。仅追加测试对 F1 真 RED 在首次生产编辑前，线性去尾零后同测连续两次 GREEN，200000 零最坏例按码且单次解析 <8000 ms，routing 每次限 60 s。数值域、原文和安全边界不变，双文纠正，分组、全插件、语法、类型、文档与范围通过，四改三增零越界，历史不变，新七件无环。初终检 check-return 显式 S_rework、exit 0、errors=0，仅可能一条 CR-12 新回执自列 warning 如实交 lead 明示处置。READY_FOR_REVIEW 交原 auditor 同一原生会话独立复审，lead 裁定，不自验收。

## Experience

### Search record

lead 派工前在隔离仓实跑只读 lesson suggest --include-kit 并留日志 lead/logs/rework-suggest-*.json/stderr。operator=ok 共7条；--tag=性能 无命中；--tag=回归 命中 OP-002；--tag=证据 命中 OP-006；--tag=回执 命中 OP-006；project --tag=回执 命中 L-002；--path=dsh-pf-route-config/src/routing.js 与 --role=builder 无命中。kit=unavailable（Starter-kit 通用经验目录不存在，CLI 明确未检索，不称无匹配）。只选 OP-006：回执/证据与实际变更文件、manifest、任务契约对账，直接服务首审 AUD-F2/F3/F4 的披露修正和返修交付。拒 OP-002（新增非阻断 warning 的 stderr 兼容；本返修不改 warning），拒 L-002（共享校验器/lesson add warning；本次不改这些共用路径）。added=[]，不新增经验、不写经验账本或 kit。

### OP-006 (hit: operator; tag 证据 / tag 回执)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: 首审的 AUD-F2/F3 显示声明、留证/摘要与真实变更必须逐项对账；返修回执和 manifest 需明确区分原始证据、返修产物和外部终检位置，不互填循环。此经验只用于交付对账，不授权修改其他文档或跳过角色审查。
- Evidence: operator ledger OP-006；lead/logs/rework-suggest-tag-证据.json；lead/logs/rework-suggest-tag-回执.json

### Rejected

- OP-002: 讲新增非阻断 warning 前补 stderr 消费者；本返修不新增 warning/校验器提示，故不相关。
- L-002: 讲共享纯函数对 unknown 及 lesson add 格式 warning 的收敛；本次不改共享判定或 lesson add，故不相关。
