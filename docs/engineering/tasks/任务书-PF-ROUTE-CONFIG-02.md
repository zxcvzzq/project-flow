---
title: "PF-ROUTE-CONFIG-02 · 路由预览中 JSON 数值的无损判定与原文保留"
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
plan_version: 2
last_verified: 2026-12-21
verified_against: dc47fc8798a4f9ba8f117de384fbe08c35f77558
authoring:
  seat: Astra
  output_ref: pf-route-number-01.OJTUhx-r1/PF-ROUTE-CONFIG-02/v2
  content_sha256: 493fed118580d33fe5caa5cb4fd46e45658946a0c501aea24fa795be9aa99809
---

# PF-ROUTE-CONFIG-02 · 路由预览中 JSON 数值的无损判定与原文保留

**Astra 修订稿 r1，prepared，待 lead 审签。** 独立修复已验收 R2 遗留的数值误拒 P2-01。仅在既有路由解析中放行有限 Number 的规范最短往返形式或与该 binary64 实值精确相等的十进制形式，保留原文和所有非数值守卫，同步双语说明。

## 裁决 01 与旧测试边界

lead 已在 `lead/LEAD-RULING-NUMERIC-CONFLICT-01.md`（SHA-256 为 `7f770900f694248e6e3df1e25d74bdc432931d7e09b5317c3a8895252db2f94a`）中确定范围。裁决仅修正原 scope 对下列两处旧测试输入的限制。授权随正式派工生效，H 和历史记录保持原样。

H 的 `dsh-pf-route-config/test/routing.test.mjs` 把下表第一行当作拒绝例。该原文去掉冗余零后的有效串为 `9007199254740993`，超过 2^53−1。旧实现对这种输入另要求 B，故即使命中 A 也拒绝。修复后第一行按 A 接受并保留原文。三行均读成同一个 Number，ECMAScript 最短串为 `9.007199254740993e+39`。表中 A、B 见 C2。

| 原 token | 规范最短匹配 A | 实值精确 B | 数值层和预览预期 |
|---|---|---|---|
| `9007199254740993000000000000000000000000.0` | 是 | 否 | 接受，逐字保留 42 字符原文 |
| `9007199254740993057810092162800527867904` | 否 | 是 | 接受，逐字保留精确整数 |
| `9007199254740993000000000000000000000001.0` | 否 | 否 | 拒绝，LOSSY_INPUT |

**旧测试仅作以下两处等长替换**，均把第一行换成第三行，只将小数点前一位从 0 改为 1。两处都必须执行。

1. H 第 258 行，C2-R1 的 `lossyPayloads` 中的 `hugeFloat`。保留 `parseModelsConfigStrict` 抛出 `ModelsRoutingError` 且码为 `LOSSY_INPUT`，以及 `previewRouteChange` 返回 `ok=false` 和同码的全部断言。
2. H 第 491 行，C2-R2 的 `lossyLiterals` 中相同的串。保留经 `numProbe` 植入后严格解析的异常类型和 `LOSSY_INPUT` 断言。

旧八组中其余接受例、拒绝例、断言、循环、消息、次序和格式均不变。新增测试、辅助和其他反例一律追加在原文件末尾。按 C2、C3 独立新增上表三行对照，不能以换例代替新增覆盖。PF-ROUTE-CONFIG-01 的历史源码快照、任务材料、文档、回执和证据不追改。旧回执第 55 行只描述当时行为。

## 派单预算

- 独立小修复，L2。只有一个纯解析模块改变行为，无新增写入口。误放行、误拒和恶意长输入仍会影响整个预览，须由独立只读审计复算边界、逐字节比对并复核实际差异，lead 裁定。无新增依赖。沿用包解析器默认估时 30 分钟、可申请延长 15 分钟，实际窗口由 lead 指定。
- H 为 `dc47fc8798a4f9ba8f117de384fbe08c35f77558`，tree 为 `bd68d847bd36f3ec5f91a852f3f212036b9c9662`。日期仅标记作者观察点。派工前 lead 在副本完成三源注入、核原件差异与联合摘要、独立合同预审及签发，提供独立干净施工副本及完整 setup 提交 S。S 包含任务包和书，不能把这两件计作施工。S 未给出或授权失效即停。
- 未来 builder 在指定副本根核 HEAD 等于完整 S，检查 H 到 S 仅含审定准备差异。按包中 required_reading 逐件核字节指纹并阅读，核 Node 24、预置只读工具、隔离临时环境、无真实配置或凭据。记录基线含索引、忽略和未跟踪项。核下列前四件为既有普通文件，后三件原不存在，无路径别名、链接或 ID 冲突。不得在只读基线、作者原件区、lead 区或主仓施工。

## 唯一施工写集

1. 修改 `dsh-pf-route-config/src/routing.js`
2. 按裁决 01 替换两处输入并在末尾追加 `dsh-pf-route-config/test/routing.test.mjs`
3. 修改 `dsh-pf-route-config/README.md`
4. 修改 `dsh-pf-route-config/docs/DETAIL.md`
5. 新增 `docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt`
6. 新增 `docs/engineering/evidence/PF-ROUTE-CONFIG-02/manifest.json`
7. 新增 `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md`

- 四改三增且仅限 allowed_paths。裁决 01 授权未来 builder 在 H 的 routing.test.mjs:258（hugeFloat）和 :491（lossyLiterals）各将 9007199254740993000000000000000000000000.0 换成 9007199254740993000000000000000000000001.0 一次，仅改整数个位。保留两处原拒绝断言、强度和 LOSSY_INPUT，其他旧测试、输入、断言及原文件其余字节不动。新增内容仅在末尾追加。禁止跳过、屏蔽、弱化或按值、键、写法、夹具、路径、环境特判。包书属 lead setup。
- 仅合成数据与 Node 内置能力，离线使用预置工具。禁止联网、接触凭据、安装、启动真实 DSH、调用真实模型、业务入口或其他代理，以及向文件系统写入路由配置。新增回归仅在内存运行。仅原 service 套件可在隔离临时目录操作其自建合成夹具。禁止暂存、提交、推送、gate、全仓 npm test、签发和自验收。
- ID、授权、S、写集、依赖、旧断言或证据不符即停报 lead。不得以放宽安全条件、删证或额外文件绕过。
- 禁改包中 forbidden_paths 和所有未列文件，含其他源码、测试、夹具、文档、配置、包锁、包装脚本、映射文件、旧证据和 docs/kit。不得改文件类型、模式、重命名、生成旁路日志或改变历史。不得启动 Host、UI、真实 C4、PF 调度或安装插件。仅允许 C5 的离线校验。既有服务测试自身的合成临时文件由隔离测试环境托管、清理，不能指向实际配置。

## Acceptance criteria

按 C5 的先红后绿顺序执行。新用例顶层名分别以 `RC02 C1 `、`RC02 C2 `、`RC02 C3 `、`RC02 C4 ` 开头，避免混入原有 C2、C2-R1、C2-R2。每组至少一项实际通过。禁止新增生产导出以探测私有实现。

### C1　改动边界、诊断和文档

H 的 `readNumberNode` 先拒绝有效串超过 21 位或不匹配最短串的输入，再按整数写法或 53 位门槛追加精确性要求。`isExactBinary64` 的十进制幂绝对值 400 上限也挡住长精确展开。只改数值判断及相关私有辅助、注释和诊断，保留公开导出、签名、错误类型、CST 区间与返回形状。核 diff 无新增 I/O、日志、环境读取、网络、依赖、全局可变状态或写路径。

- 用 `parseStrictJsonLossless`、`parseModelsConfigStrict` 及 `previewRouteChange` 分层核验。合法数值仍须通过原 schema，例如 timeoutMs 非正、maxAttempts 非整仍为 INVALID_SCHEMA。保留七个 profile、三种模式、未知模型、重复别名、auditor*/reviewer* 及角色映射的全链只读约束。
- 以独立单错断言原码。前导零、缺小数位、缺指数位、裸 NaN 或 Infinity、尾随垃圾为 INVALID_JSON。危险键 `__proto__`、`constructor`、`prototype`（含转义等价键）为 DANGEROUS_KEY。解码后重复键、未配对 UTF-16 代理项为 LOSSY_INPUT。合法代理对照常通过，原型不受污染。
- 数值拒绝保留 ModelsRoutingError、码和可定位消息，分别能解释非有限、非零下溢和两条件皆不满足。不得把所有长串、超安全整数或非最短形式归为精度丢失。英文 README 的 Entry & Scope、中文 DETAIL 第 3 节用通俗语言写明 C2 两条任选、正反例、负零、范围与原文保证。用 `0.3` 说明最短往返不保证十进制实值精确。两文均点明表中第一行原文曾被旧版更严的附加条件拒绝，修复后因 A 成立而原样接受。其十进制实值与 Number 实值有别，不能把它描述为必然丢精度或仍须拒绝。以第二行说明 B 独立成立，以第三行说明同一 Number 也可能两项皆否。区分原文字节保留与数值运算，不承诺任意精度算术、整文重序列化保真或绕过模型字段约束。核两文、源码注释与实际诊断一致。

### C2　完整接受域与独立预期

先按 JSON 文法取完整数字词元 t，令 n 为 Number(t)。非有限一律 LOSSY_INPUT。十进制系数全零允许任何合法指数，保留负零并用 Object.is 核验。非零变成 ±0 一律 LOSSY_INPUT。其余当且仅当 A 或 B 成立才接受。

- **A，最短往返。** 直接按十进制文本取符号、去点后去首尾零的有效串、首个非零位的十进制阶（显式指数加整数位数减首个非零位的零基下标再减一）。与 ECMAScript String(n) 同法所得三项完全相同。规范化不得先将 t 舍入。整数字面量、带小数点和科学计数一视同仁。
- **B，精确实值。** t 的有符号十进制有理数等于 n 的真实 binary64 有理数。以有界 BigInt、整次幂或等价严格整数方法证明，包含正规和次正规。禁 epsilon、近似比较、截断、只比 Number 或以安全整数作总门槛。有限但双否仍为 LOSSY_INPUT。
- **独立判定。** 用原始字符串构造样本并断言植入成功，不经 JSON 数值序列化。逐例核 Number(t) 有限性、符号、实际值及 A/B。基准来自独立已知整数、二进制位型或分数，负二次幂可由 5 的相应幂和小数点位置生成完整十进制。以 BigInt 对齐分母核相等或差值，避免复刻生产分支或引用被测辅助。巨串按 C4 用可证明的构造判定，禁止对整条敌意输入造巨型整数。

**三行独立 oracle。** 分别记录原文、Number、String、A/B、严格解析及公开预览实得。断言三者映到同一有限整数 n，且 String(n) 为表前所列最短串。对 A，独立展开该最短串为有效串 `9007199254740993`、首位阶 39，正号，逐项比原文。对 B，直接按原文取整数部分（两处 .0 的小数部分全零），用 BigInt 与 `BigInt(n)` 比较，后者必须等于表中第二行。不得经 Number 回填原文预期。对首行另测最短科学记数写法，核 A 成立、B 不成立且原拼写不变。

| 必测族 | 逐项预期 |
|---|---|
| 旧接受域 | 接受 `0e5`、`0.0e10`、`-0`、`-0e5`、`1.0`、`1e2`、`1.5`、`1.5e20`、`0.3`、`1e300`、`5e-324`、`1e23`、`9007199254740991`、`9007199254740992`、`9007199254740992.0`、`9007199254740994.0`。 |
| 扩展整数 | 接受 2^60 的 `1152921504606846976`、2^64 的 `18446744073709551616.0`、2^100 与 2^1023 的完整十进制整数，另测负号、冗余零及等值指数写法。把 `1e23` 展开为 1 后跟 23 个零的整数字符串，该写法也命中 A。覆盖裁决三行对照。 |
| 长精确展开 | 接受 `0.1000000000000000055511151231257827021181583404541015625`（3602879701896397 / 2^55）、最小正规 2^-1022、最大有限 (2^53−1)×2^971、最大次正规 (2^52−1)×2^-1074、最小次正规 2^-1074 的完整精确十进制及负值。与各自最短串分开验证，不能用最短近似代替展开。 |
| 必拒 | `9007199254740993`、`9007199254740993.0`、`1.0000000000000001`、2^60+1 的十进制、`1e400`、`1e-400`、`1e-324`、`4e-324` 和对应负值均 LOSSY_INPUT。对长精确普通小数、最小正规、最小次正规、最大有限的完整形式各加一个末位单位，确认仍舍入同一 n 且 A/B 双否，均拒绝。 |

### C3　预览与应用候选的原文保真

- 只读现有 routes.json 合成夹具，在内存中将 C2 新接受的整数、长小数、极值及负号形式放进顶层扩展、非目标 profile、目标 builder 内的非路由扩展和嵌套数组。至少一个样本在目标前、内、后同时布置数字，穿插整数样式键、转义、非 ASCII、空行、尾空格、不规则缩进和混合 LF/CRLF。另测单行。对裁决三行分别在同一 `env` 锚点后以 `hugeFloat` 和 `numProbe` 两种键名独立植入，使用相同有效修改请求，确认锚点命中、数字词元未加引号。前两行必须经过真实的非空内存编辑并逐字保留，第三行须解析和预览均拒绝。对拒绝项分别在目标内外布置，确保无其他先行错误。
- 从原文和独立预定的修改区间构造完整期望。覆盖 weighted 改顺序、转 fixed 删除、fixed 转 adaptive 或 weighted 插入、原样无操作。只容目标 prefer、adaptive、strategy 及其必要分隔变化。逐一比对整份 nextText 及 UTF-8 字节、所有数字原拼写、键序、转义、空白与末尾换行，用独立 SHA-256 核 beforeHash 和 afterHash。核目标、diff 的前后顺序与模式、增删、重排、受影响角色和 isNoOp。复验候选，再发相同请求须无变化、哈希相同。不能仅深比对象或查子串。
- 对数值拒绝，严格解析抛指定错误，预览返回 ok=false 及同码，无 nextText、可提交差异或令牌，输入不变，不产生局部写入。H 中 scope 所称 applyCstPatch 对应 `previewRouteChange` 内部 `patchTargetProfileText` 和 `applyTextEdits`，无此名公开 API。只用现有公开函数在内存复现应用意图。
- 静读 service.js 的 preview 拒绝和 no-op 早退、issueToken 绑定候选、apply 复验 rec.nextText 及由它取 UTF-8 字节的路径，给出实际定位。另以原 service 测试回归确认、取消、重放和回滚。纯预览不签令牌，不能把静读、内存比较或服务合成回归写成真实落盘验证。

### C4　有界计算与恶意输入

有效位限额只能用于已去前后冗余零、已合并小数位与指数的表示。对非零规范值写成 D × 10^q，D 为不含尾零的正整数，符号另计。有限 binary64 的绝对值小于 10^309，且乘 2^1074 后为整数，所以精确有限展开至多 1074 位小数。由此可保守取 q 在 −1074 到 308 之间、D 最多 1383 位。A 的非零最短形式至多 17 位有效数字，首位阶在 −324 到 308 之间，故 q 至少为 −340，也在此范围。可用更紧的已证明界。交代幂、移位、乘积等中间量的上界及检查顺序，在构造 BigInt 或幂前生效。例如按二进制有效数小于 2^53、二进制幂在 −1074 到 971 之间交叉相乘，忽略符号后两侧分别小于 10^1383 × 10^308 × 2^1074 和 2^53 × 2^971 × 10^1074。实际方案须按自身运算给界。不得按原串长度拒绝等值形式。

扫描与规范化应线性或给出同等可控的最坏界。指数处理须保留前导零和小数位抵消的效果，过大时在确定不可抵消后有界退出。专查长零后接非零的尾零剥离，避免反复回溯。每项用外层进程限时兜底，单次 routing 文件命令限 60 秒，含同步阻塞也要能终止。记录规模、预期码、实际结果和耗时，不打印巨串。超时、崩溃、异常内存增长、TypeError、RangeError 或 INTERNAL_VALIDATION_ERROR 均不通过。

| 合成输入 | 预期 |
|---|---|
| 500000 个 9 的整数，200000 个 7 组成的纯小数部分且整数部为 0 | 前者溢出，后者有限但超出两域，均 LOSSY_INPUT |
| 1 后接 500000 个零再接 e-500000，1. 后接 200000 个零，指数有 200000 个前导零再接 2 的 1e 形式 | 分别接受为 1、1、100，原文不动 |
| 1. 后接 200000 个零再接 1，1 的指数为正或负的 200000 个 9 | 分别为非精确非最短、溢出、下溢，均 LOSSY_INPUT。负零尾数配同样巨大合法指数仍保留负零 |
| 超长尾数后接残缺 e+ 或 e-、前导零、缺值、坏分隔符、未闭合 JSON | 单独构造语法错误，保持 INVALID_JSON。缺分隔符等外层错误使用数值层可通过的前缀 |

### C5　实施顺序与证据

1. **基线。** 取得签发版和隔离施工授权后才开始。SETUP_OID 取 lead 明示的完整 S 提交号，先逐字核对 HEAD，不取默认 HEAD、H 或旧 R2 基点。登记工具版本、工作区、S 树、四个既有文件的 blob、字节、SHA-256 与新增项不存在。H 的 routing.js 为 42809 字节，SHA-256 为 `6fec2c93659135cb052488f04d5c19a64b2241269e77986c09b2e133de98c62b`。先以首行命令跑未经改动的原 routing 测试，核原八组全过并保留输出。

   **冻结测试。** 对照 H 及 S 的原测试（23385 字节，SHA-256 为 `f4d39fadc72d11e621a8506363dd553ae21c0ba88d86d5d8386d9b70e85eb852`）。按裁决 01 完成两处替换并在末尾追加。独立从 H 原字节按行定位两处，逐处核旧串唯一命中，构造仅改这两个 ASCII 字节的预期前缀，和新文件前 23385 字节逐字节比对。记录两行各自旧串、新串、偏移、未变的异常类型和拒绝断言、前缀摘要、追加区间、完整新测试字节数和 SHA-256。独审按同法复核差异及追加段无干扰。
2. **先红。** 首行命令跑 S 原核加冻结测试，须非零。将旧 42 字符原文、2^60 与一个精确长展开分成独立用例，逐例保留预期接受却实得 LOSSY_INPUT 的原始输出，至少一次独立公开预览失败，避免前一断言遮蔽。核换例后的旧八组与末位 1 拒绝仍通过。不得拿导入、语法、超时、空匹配、无关旧错或人为失败充数。若原核已通过则停查。先保证 RED 可重放，才改生产代码。测试有变须重建相同基线 RED，保留失败历史。
3. **后绿。** 最终核与同一冻结测试原字节，在同环境、相同目录连续两次执行首行，均退出 0 且全过。再逐项跑下列余项。分组过滤仅作补证。完整路由与插件套件必须无失败、跳过、取消或待办。分别列旧组、新 C1–C4 的实际命中、用例和向量计数，说明与总数的关系。全插件包括 bundle、routing、service，使用现成源码与依赖，禁止安装。typecheck 只覆盖根 TS 范围，docs:check 只核版本，另需 JS 语法、行为与双文档人工核对。

```sh
node --test dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C1 ' dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C2 ' dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C3 ' dsh-pf-route-config/test/routing.test.mjs
node --test --test-name-pattern='^RC02 C4 ' dsh-pf-route-config/test/routing.test.mjs
node --check dsh-pf-route-config/src/routing.js
node --test dsh-pf-route-config/test/*.test.mjs
npm run typecheck
npm run docs:check
git rev-parse HEAD
git diff --check "${SETUP_OID:?}"
git -c core.quotePath=false diff --name-status --no-renames "${SETUP_OID:?}"
git diff --cached --exit-code "${SETUP_OID:?}"
git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored
wc -c dsh-pf-route-config/src/routing.js dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/README.md dsh-pf-route-config/docs/DETAIL.md docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt docs/engineering/evidence/PF-ROUTE-CONFIG-02/manifest.json docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md
shasum -a 256 dsh-pf-route-config/src/routing.js dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/README.md dsh-pf-route-config/docs/DETAIL.md docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt docs/engineering/evidence/PF-ROUTE-CONFIG-02/manifest.json docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md
node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-02.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md --base="${SETUP_OID:?}" --json
```

4. **原始记录。** checks.txt 分段标明 C1–C5、工作目录、实际命令、阶段、版本、输入指纹、各轮原始 stdout 和 stderr（空流也标明）、退出码、耗时及断言定位。记录原八组基线、两处替换明细及前缀核对、三行 oracle、RED 与两次 GREEN 各自源码和测试指纹、预期与实得、边界证明、服务消费定位、文档差异、故障与重试；不得仅摘摘要或删除失败。可逆封装原字节，未经授权数据不得进入日志。合看 S 差异、索引、未跟踪与忽略项，另核新增文件空白、模式及链接。四改三增，索引无变化，HEAD 仍为 S。
5. **封存顺序。** 七件初版齐备先运行范围、七件字节和摘要、显式 S 的 check-return 初检。对初检时的静止快照采集输出，完成后再将双流及退出码写入 checks，明确标记初版指纹，冻结 checks。manifest.json 为合法 JSON，按 allowed_paths 精确列七项路径、动作、用途，记任务、H/S、工具、四个既有文件基线指纹、三项新增前不存在、两处换例及三行对照的日志定位、分组计数、截至初检的各轮退出码、C1–C5 到日志段和重放步骤、DOC-01、警告与未验。收录最终四个改件及 checks 的原字节数和小写 SHA-256。manifest 与回执两行仅给终检外部核验位置，不内填这两件的终版字节数或摘要。随后在回执中记录已冻结 manifest 的实际字节数和 SHA-256。禁止自填原字节哈希、互相摘要成环或拿初检冒充终检。
6. **终检。** 冻结回执后重跑 docs:check、范围检查、七件字节与 SHA-256、显式 S 的 check-return，由 lead 隔离外层留存原始命令、双流、退出码及完整七件原字节清单，逐项与 manifest、回执核对。外层不增加 builder 文件。改上游即重算下游并复验。只读独审可用 lead 提供的 S 原核加冻结测试快照及最终快照分别重放红绿。任何缺证不得报成功。
7. **通过条件。** 除明确的行为 RED 外，要求最终命令均 exit 0、check-return 实际采用 S 且 errors=0。该检查从实际集合排除回执自身，唯一可提请 lead 豁免的是 CR-12 仅指向自列回执的一条 warning。原样记录路径、级别、次数和结果，无则不虚列。有其他警告或错误不得报通过。不得删除回执自身的路径来消警或使用有限范围检查。

## Document impact

- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/docs/DETAIL.md`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-02/manifest.json`
- `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md`

英中说明同步接受并集、旧版拒绝到本版接受的变化、拒绝域、原文与边界。PF-ROUTE-CONFIG-01 历史记录原样保留。两份新证据及回执同列 DOC-01。回执逐行列实际七件，排除 S 中包书。

## Experience

### Search record

lead 派工前在隔离施工目录执行只读 lesson suggest --include-kit。operator：状态 ok，库内共 7 条；--tag=回执 命中 OP-006；--tag=纯函数 命中 OP-001、L-001、L-002。project：--tag=回执 命中 L-002；--tag=纯函数 命中 L-001、L-002。--tag=文档影响 及 --role=builder --tag=回执 命中 OP-006；单独的 --role=builder、--path=dsh-pf-route-config/src/routing.js 与未指定的无关 tag 查询无命中。kit：unavailable（通用经验目录不存在，未能检索；不称无匹配）。注入 OP-006 与 L-002；OP-001 与 L-001 与本任务不直接相关，列入 rejected；不新增经验、不写经验账本或 kit。

### OP-006 (hit: operator; tag 回执 / 文档影响)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: 本任务将 README 与 DETAIL 列在固定七件写集及交付回执，checks/manifest 也需和真实命令、受测字节一致；用声明与实物逐项交叉核对，不口头扩大写集。
- Evidence: operator ledger OP-006；lead/logs/pre-suggest-tag-回执.json；lead/logs/pre-suggest-tag-文档影响.json

### L-002 (hit: project; tag 回执 / 纯函数)

- Rule: 把判据收敛到接受 unknown 的共享纯函数，并让非阻断格式 warning 复用 `lesson add` 的字段/列表/占位口径，用正反用例同时锁住“会红/不会红”。
- Why: 数值接受并集必须让预览与实际路由共用同一判定并保留原文；旧 42 字符接受、精确等值接受、新末位 1 拒绝及普通非数值反例都要正反断言，不能把未知或截断误当无损数字。
- Evidence: project ledger L-002；lead/logs/pre-suggest-tag-回执.json；lead/logs/pre-suggest-tag-纯函数.json

### Rejected

- OP-001: 侧重外部共享状态的路径、读路径零副作用与外发脱敏；本片只收紧路由预览数值判定，无外部共享状态或外发落盘新增面。
- L-001: 本片复用的是路由解析/判定自身的正反数值合同，不新增跨 CLI 入口的 experience 判定，故不注入。
## 回执要求

仅未来获授权 builder 在第七条路径写本人回执。首块含 title、doc_type、status、owner（builder）、last_verified（实际日期）、verified_against（完整 S）。完成施工和初检后方可填 READY_FOR_REVIEW 送终检，终检不通过即撤回该结论并重新封存。不增加要求已提交回执的 `## 交付事实` 块。实质缺验报 DONE_WITH_UNVERIFIED，阻塞报 BLOCKED。不得自报 ACCEPTED。按下列十个二级标题依序填写，空项明确写“无”。

1. `## 一句话结果`　概括行为变化和隔离验证边界。
2. `## 变更文件`　正常交付的实际七件各占一行，反引号包裹仓内相对路径，包含回执自身。
3. `## 逐条判据结论`　C1–C5 各列结论、样本、可核证据段与缺口，逐项披露两个旧输入变更、未变的断言和三行结果。
4. `## 验证证据`　按“先红”“后绿”顺序写命令、退出码、关键输出、计数、指纹、范围和初检警告。终检单列外层核对方式，禁止预填结果。
5. `## 未验证`　明列真实配置、安装、DSH、UI、旧 C4、全仓测试、gate、提交推送、独审等未做事项和实际缺验。
6. `## 自决记录`　每行写决定、理由与影响，含算法和资源界。
7. `## 需要人工复核`　列精确性、两处替换与三行对照的自查结果、证据链、残余风险及需 lead 处置的实际 CR-12 警告。
8. `## 需要决定`　无则写“无”。有则逐项按 needs、blocking、question、options、recommendation、consequence 写六行短横线字段，字段名后加冒号与非空值。needs 限 user、lead、astra，blocking 限 true、false。
9. `## 经验系统交付检查`　分别写 adopted（ID、来源、做法、结果和证据）、not adopted（ID 和理由）、new（无新增也明示）。
10. `## 本次发现`　无则仅写“无新增”。有则逐条按触发信号、一句话结论、证据、适用范围、失效条件、复核日期写六行，每行以短横线和空格起首，字段名后加冒号与非空值，不编号。
