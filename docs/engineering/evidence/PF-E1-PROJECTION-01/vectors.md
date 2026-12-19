# PF-E1-PROJECTION-01 向量与反例证据（v2 隔离施工）

本文件是 builder 自检证据，不是独立审计或正式验收。被测模块 `src/core/e1-projection.ts` 是仅服务本片冻结夹具协议的纯函数；所有成功结果固定 `fixtureOnly: true`、`releaseAuthorized: false`，不接任何真实入口，不授予 E1 发布或正式验收。

## 1. 冻结输入与六枚常量（C2）

输入三行取自任务书 §三 冻结向量，每行是独立 JSON 值，无行末字节：

```text
P（第 1 行，354 bytes）=
{"authoring":{"output_ref":"fixture/PF-E1-FIX-A/v1","seat":"Astra"},"dispatch_contract":{"plan_version":1,"schema_version":1,"seal_path":"fixture.seal"},"id":"PF-E1-FIX-A","meta":{"content_sha256":"保留","order":[2,1],"seal_sha256":"keep"},"plan_version":1,"projection_profile":"PF-E1-PAIR-1","repo":{"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}

第 2 行（JSON 字符串解码得书模板 B，102 bytes；无摘要行，正文保留）=
"---\ntask: PF-E1-FIX-A\nplan_version: 1\noutput_ref: fixture/PF-E1-FIX-A/v1\n---\n甲\ncontent_sha256: body\n"

第 3 行（规范片段 C(E)，246 bytes）=
{"assets":[{"path":"docs/engineering/tasks/PF-E1-FIX-A.task.json","role":"task_package","sha256":"da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9"}],"fixture_only":true,"plan_version":1,"schema_version":1,"task_id":"PF-E1-FIX-A"}
```

| 名称 | 定义 | 期望值（直接钉常量 `tests/e1-projection.test.ts:16-21`） | 实测 |
|---|---|---|---|
| A | H(C([P,B]))，P 去 `authoring.content_sha256`/`dispatch_contract.seal_sha256`，B 为最终书去掉摘要行及其 LF | `b982cd46d1e1dee3f0f06757d1bb1a1e204af03fd9d04516c611091ee19b0bd3` | MATCH |
| T | H(C(Q))，Q 为已填 A 的包仅去 `dispatch_contract.seal_sha256`（保留 A） | `da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9` | MATCH |
| R | H(片段原字节 C(E))；也写入包 `dispatch_contract.seal_sha256` | `fb185354bed6d54862f040f471203233ac77579241000724c1b3f5c5c07b10e3` | MATCH |
| J(V1) | H(V1 最终包原字节)，519 bytes，无尾 LF | `b107c9aebc47fc56344ba759d786ee287090d5b2dde473b67d6704cef521ef1d` | MATCH |
| J(V2) | H(V2 最终包原字节)，520 bytes，仅比 V1 多追加 0x0A | `882a5201290fee1beae829b2865f30bf928eea0920eb0b287a37c72f32a26b3d` | MATCH |
| M | H(最终书原字节)，183 bytes；V1/V2 共用 | `b6003228f781fd556e09d8492c1374c6e7bfd6069b02f816dd44b24bf47c8eb7` | MATCH |

构造与字节：
- A 写入包 `authoring.content_sha256` 得 Q；R 写入 Q 的 `dispatch_contract.seal_sha256` 得最终包对象，用 C（键按 UTF-16 code unit 升序、数组保序、`JSON.stringify` 转义、无空白）序列化为 V1 的 519 bytes（无尾 LF）。V2 仅为 V1 字节串追加 0x0A，成为 520 bytes。
- B 为书模板（无摘要行）。最终书在首块闭合 `---` 行前插入 `content_sha256: <A>\n` 得 183 bytes：`"---\ntask: PF-E1-FIX-A\nplan_version: 1\noutput_ref: fixture/PF-E1-FIX-A/v1\ncontent_sha256: b982...0bd3\n---\n甲\ncontent_sha256: body\n"`。正文中的 `content_sha256: body` 行属于 B/最终书正文原样保留，不被当作 front matter。
- V1 与 V2 的规范 P/Q/T/E/R 与最终书 M 全部相同，只有最终包尾字节不同，所以 R、M 共用而 J 不同。用 V1 的 task 配 V2 的外部指纹（或反之）以及再追加一个 0x0A 的第三变体沿用 V2 pins，都最终在 PIN 层拒绝；且前五层均到达通过后才到 PIN。

### 独立转录（不导入被测模块或摘要助手的第二套复算）
1. 仓外脚本 `/private/tmp/pf-e1-projection-v2.xnrpwV/builder-work/transcribe.mjs`（不在仓内，非交付件）只读取任务书冻结行与期望表，自写递归 canonical（`Object.keys().sort()`、数组保序、`JSON.stringify`），用 `node:crypto` 的 createHash('sha256') 独立复算 A、T、R、J(V1)、J(V2)、M，输出全部 MATCH。原始日志：`/private/tmp/pf-e1-projection-v2.xnrpwV/builder-logs/01-independent-transcription.txt`（exit 0，含 `ALL_MATCH true` 与 finalBook 转义）。
2. 测试内第二套转录 `localCanonical`/`shaBytes`/`shaText`（`tests/e1-projection.test.ts:23-39`）以及 `buildFx`（`:73-91`）同样不调用生产模块或生产摘要函数来构造正例与多例重算；冻结测试 `tests/e1-projection.test.ts:157-215` 从三行字面输入重算并断言 354/102/246/519/183 bytes、六常量、V1/V2 均 `consistent`（返回恰 8 键，含 A/T/R/J/M）以及交换 J 得 PIN。
3. 反硬编码正例 `tests/e1-projection.test.ts:217-251`：不同 id `PF-E1-FIX-BETA-2`、n=3、正文含中文多块与正文同名行、额外扩展字段、meta.order=[9,1,5]、前导零键 `01`、不同 repo.head；A/T/R/J/M 全不同于冻结常量，全链重建后返回 consistent；书无尾 LF 与多一个尾 LF 各全链重建后均 consistent（A/T/M 随之改变，因 B 含完整正文及尾字节）。

## 2. 实现层次与判定顺序

`inspectE1Projection(input)` 在 `src/core/e1-projection.ts` 内按 FORMAT → IDENTITY → AUTHOR → ASSET → POINTER → PIN 首次失败即返回 `{kind:'rejected',fixtureOnly:true,releaseAuthorized:false,code}`（恰 4 键，不含 A/T/R/J/M 等部分结论）。成功只返回 `{kind:'consistent',fixtureOnly:true,releaseAuthorized:false,authorSha256,taskProjectionSha256,sealRaw,taskRaw,bookRaw}`（恰 8 键）。
- FORMAT：profile 字面量、三输入 `Uint8Array`、长度 1..262144、拒 `SharedArrayBuffer` 支持、逐份先校验后复制、严格 UTF-8 且拒 BOM；任务 JSON 自写窄词法解析（根必须对象、深度根=1 至多 16、拒重复解码键/纯十进制索引键 `^(0|[1-9][0-9]*)$`/孤代理/负零/小数/指数/非安全整数/前导零/坏转义/尾随垃圾）；书首块五个固定行加闭合行及闭合后 LF 完全匹配，全文拒 CR/NUL；`authoring` 若为对象则 `content_sha256` 缺失/形状错为 FORMAT，`dispatch_contract` 若为对象则 `seal_sha256` 缺失/形状错为 FORMAT；片段只做 UTF-8 解码。`TextDecoder('utf-8',{fatal:true,ignoreBOM:true})` 后显式检测首字符 U+FEFF 拒 BOM。
- IDENTITY：`projection_profile==='PF-E1-PAIR-1'`；id 匹配 `^PF-E1-FIX-[A-Z0-9-]+$` 且长度≤128；`plan_version` 正安全整数；`repo.head` 40 位小写 hex；`authoring` 必须存在且恰为 `seat`/`output_ref`/`content_sha256` 三键，委托 `validateAuthoring(...,{id,planVersion,requireDeclaration:true})` 并捕获其异常转 IDENTITY，再要求 seat=Astra、output_ref=`fixture/<id>/v<n>`（无 waiver/替代/legacy）；`dispatch_contract` 必须存在且对象、`schema_version===1`、`plan_version===顶部 plan_version`、`seal_path==='fixture.seal'`；书 task id、十进制 plan_version 文本、output_ref 逐字等于包。
- AUTHOR：`A=canonicalAuthoringTaskBookDigest(taskText,bookText)`（异常转 FORMAT）；A 必须同时等于包内 `authoring.content_sha256` 与书首块声明，否则 AUTHOR。只用该联合摘要，不用 planning 自摘要或互证。
- ASSET：从已核 A 的完整解析包仅直接删除 `dispatch_contract.seal_sha256` 得 Q（保留所有其他字段，包括 `meta` 中同名 `content_sha256`/`seal_sha256`），`T=H(C(Q))`；构造唯一预期 E 对象 `{assets:[{path:'docs/engineering/tasks/<id>.task.json',role:'task_package',sha256:T}],fixture_only:true,plan_version:n,schema_version:1,task_id:id}`，`expectedBytes=UTF8(C(E))` 与收到片段副本逐字节比较，任一字节不同即 ASSET。
- POINTER：`R=H(收到片段副本原字节)`，与包 `dispatch_contract.seal_sha256` 比较，否则 POINTER。
- PIN：`J=H(任务副本原字节)`、`M=H(书副本原字节)`；`input.pins` 必须为对象，`taskRaw/bookRaw/sealRaw` 均为 64 位小写 hex 且分别等于 J/M/R，缺项、无效或不等均 PIN；pins getter 抛错由外层捕获为 PIN。
- 计算 A/T 的规范投影只从 JSON 解析对象删除直接指针字段，不使用递归删同名键；R、J、M 在对象外固定，不回写包、书、片段或其他字段形成反向环。

### 自定边界（任务书既有限定下的实现选择）
1. 缺 `authoring` 或 `authoring` 非对象归 IDENTITY（legacy/替代声明）；`authoring` 或 `dispatch_contract` 为对象但摘要字段缺失/形状错归 FORMAT；`dispatch_contract` 缺失/非对象及语义值错归 IDENTITY。
2. `SharedArrayBuffer` 输入在 FORMAT 拒绝（避免检查后被共享写入的 TOCTOU）；三输入先分别校验长度与缓冲类型，再逐份复制，其后只用副本；调用之间不缓存。
3. 不导入 `fixed-layout-custody.ts`：它传递导入 `fixed-layout.ts`，后者导入 `node:child_process`/`node:fs`，与本片纯函数依赖边界不符；因此仅复用本片授权的 `authoring.ts`/`authoring-source-evidence.ts` 纯函数并自写 canonical/sha256（仅 `node:crypto`）。
4. 片段原字节相对规范 E 增加一个字节（如尾 LF）时，按层序 ASSET 必先命中（byte-exact 比较），不会到达 POINTER；任务书所列“改片段原字节保持 A/T→R 变→POINTER”的意图用 POINTER 单测中“重做完整 A→T→R 链但保留旧包内指针”的夹具覆盖，同一差异另在测试中断言严格命中的是 ASSET。

## 3. C3 必测反例矩阵（逐例输入差异 → 命中码 → 断言）

所有 `inspectGuarded` 调用均断言：结果 `{kind:'rejected',fixtureOnly:true,releaseAuthorized:false,code:<期望码>}` 与恰 4 键（`expectRejected`，`tests/e1-projection.test.ts:128-131`）；两标记 `fixtureOnly===true`、`releaseAuthorized===false` 恒定；调用前后 task/book/sealFragment 逐字节 `deepEqual` 且 pins 串行结果恒等（`inspectGuarded`，`:134-149`）。除另注明外，测试由本地 `buildFx`（独立 canonical/sha256）重算前层以确实到达目标层，不以上一层失败代替目标层。

### 3.1 测试清单
| # | 测试名 | 行 | 主要覆盖 |
|---|---|---|---|
| 1 | frozen vectors: independent transcript matches A/T/R/J/M; V1 and V2 consistent; swapped J is PIN | 157 | 六常量/字节/独立转录/V1/V2/交换 pins→PIN |
| 2 | rebuilt positive with different id, version, body, extension fields and book trailing-LF variants | 217 | 反硬编码正例、尾 LF 变体 |
| 3 | FORMAT: profile, strict UTF-8, BOM, shared buffer, byte limits | 253 | 编码/长度/共享缓冲 |
| 4 | FORMAT: narrow JSON lexeme, depth boundary, duplicates, index keys, surrogates, numbers | 294 | JSON 窄词法与深度 16/17 |
| 5 | FORMAT: book front matter exactness and digest pointer presence/shape | 351 | 书首块精确性、指针字段形状 |
| 6 | IDENTITY: bindings, authoring, dispatch contract, book cross-binding | 405 | 身份/作者/封本/书绑定 |
| 7 | AUTHOR: unilateral/paired declarations, canonical coverage, planning digest substitution | 469 | 单边/双边声明、canonical 覆盖、planning 摘要 |
| 8 | ASSET: recomputed A with stale asset rejects ASSET; refreshed fragment rejects POINTER; new pins consistent | 510 | 重算 A 留旧资产→ASSET；新片段旧指针→POINTER；新 pins→consistent |
| 9 | ASSET: fragment must be byte-exact canonical E (role/path/version/id/sha/count/extra/whitespace/duplicates) | 553 | 逐字节规范片段 |
| 10 | POINTER: pointer-only change rejects while A/T are independent of R; raw fragment change stops at ASSET | 613 | 只改指针→POINTER、A/T 独立于 R、旧指针+新片段→POINTER |
| 11 | PIN: independent pins, missing/invalid pins, key reorder, full-chain rebuild | 659 | 三项外部指纹、键重排、全链重建沿用旧 pins |
| 12 | result shapes and input discipline: exact keys, frozen/proxy inputs, no caching, pins read only at PIN | 730 | 结果键集/冻结/Proxy/无缓存/懒读 pins |
| 13 | static purity: allowed imports only, no forbidden APIs or clock/env, and no entry references | 797 | 导入/禁词/导出/无入口引用/包书无改动 |

### 3.2 FORMAT（测试 3–5）
| 输入差异（仅改变所列条件） | 命中 | 断言/证据 |
|---|---|---|
| `profile` 为 `PF-E1-PAIR-2`、`pf-e1-pair-1`、空串 | FORMAT | 测试 3；三个变体逐个 `expectRejected` |
| task/book/sealFragment 各为 `{0x7b,0xff,0x7d}`（非法 UTF-8） | FORMAT | 三个键逐个 |
| task/book/sealFragment 各前置 EF BB BF（BOM） | FORMAT | 三个键逐个 |
| task/book/sealFragment 各取 0 字节与 262145 字节（末尾补空格） | FORMAT | 三个键逐个；任务形态 262144 字节合法补空格（重算 pins.taskRaw 为其新 J）为 consistent，262145 为 FORMAT；共享缓冲见下 |
| task 为 `SharedArrayBuffer` 承载的 `Uint8Array`（原字节） | FORMAT | 测试 3 末尾 |
| 根改为 `[]`、JSON 字符串、`null`、空串、尾随 `x`/`{}`、尾逗号 `{"a":1,}`、单引号 | FORMAT | 测试 4；空串在解析前即 FORMAT |
| 顶层注入重复 `"id"`；`"a":1` 与转义后等价 `"\\u0061":2`；嵌套重复键 | FORMAT | 转义后重复解码键被拒（非仅原字节相同） |
| 注入 `"\\uD800"` 值、`"\\uDC00"` 键（孤代理）；嵌套孤代理由 JSON 解码后 wellFormed 检查 | FORMAT | 值/键各例 |
| 注入 `"neg":-0`、`"frac":1.5`、`"exp":1e2`、`"big":9007199254740992`、`"lead":01`、`"plus":+1`、坏转义 `\\q`、`truefalse` | FORMAT | 逐例 |
| 顶层 `"1"` 键；嵌套 meta 中 `"0"` 键；嵌套重复键 | FORMAT | 纯十进制索引键任意层拒（前导零键 `01` 合法在正例中覆盖） |
| 深度：根对象=1；`deep` 为 14 层数组包标量 1（标量在深度 16）→ 重算全链 consistent；`deep` 15 层数组包标量（标量深度 17）；16 层空数组（最内空数组深度 17）；14 层包 `[]`（最内空数组深度 16）→ consistent | 深度 16 通过、17 拒（FORMAT）；内部一致即通过 | 测试 4 末段；深度边界均达目标层 |
| 书首块重复摘要行（原摘要行后再插一行）、CRLF、追加 CR、追加 NUL | FORMAT | 测试 5 |
| 闭合 `---` 后无 LF（截去闭合行后的字节） | FORMAT | 分隔行后必须 LF |
| 首块 task 行与 plan_version 行交换、首块 task 行尾多空格、首块插额外 `note` 行、删摘要行 | FORMAT | 逐行精确匹配 |
| 摘要行大写、少一位、`content_sha256:` 后少空格、加引号/空格 | FORMAT | 64 位小写 hex 与固定前缀 |
| 书前导 `\n`、开头 `--- `（多空格） | FORMAT | 加固首块起点 |
| 书 `output_ref: else/...`、`plan_version: 01` | FORMAT | 书首块语法不属 fixture 格式 |
| 包 `authoring.content_sha256` 删除、大写、少一位、数字 123、null、65 位 | FORMAT | 缺/形状错归 FORMAT |
| 包 `dispatch_contract.seal_sha256` 删除、`g`×64、少一位（63 字符）、大写、false、42 | FORMAT | 缺/形状错归 FORMAT（此即“缺指针”） |

### 3.3 IDENTITY（测试 6）
| 输入差异（FORMAT 合法） | 命中 |
|---|---|
| `projection_profile` 为 `PF-E1-PAIR-2`、`PF-E1-PAIR-1 `（尾空格）、`PF-E1-PAIR-1-X`（未知包内版本）、删除 | IDENTITY |
| id 为 `PF-E1-FIX-a`（小写）、`PF-E1-FIX-`（无后缀）、`PF-E1-FIX-`+118 个 `A`（129 字符，超 128）、数字 7 | IDENTITY |
| `plan_version` 为 0、-1、2（仅改包顶层，未知/不一致版本） | IDENTITY |
| `repo.head` 39 位、全大写 40 位、`g`×40、删 `repo`、`repo` 为字符串 | IDENTITY |
| 删 `authoring`；删 `authoring` 并加 `legacy_fields:1`；`authoring` 为 `'Astra'`/`null`/`[]` | IDENTITY（legacy/非对象） |
| `authoring.seat` 为 `Drafter`、空串 | IDENTITY（非 Astra） |
| `authoring.output_ref` 为 `fixture/PF-E1-FIX-A/v2`、`other/.../v1`、`fixture/PF-E1-FIX-B/v1`、数字 42 | IDENTITY（引用不匹配 id/vn） |
| `authoring.extra='x'` | IDENTITY（额外字段） |
| `authoring.waiver={approval_ref:'fixture-approval',reason:'synthetic waiver',substitute:'Astra'}`（保留 seat Astra）；以及 seat 改 `Drafter` 且 waiver.substitute=`Drafter` | IDENTITY（替代声明一律拒，即使 waiver 形状完整；禁止降级） |
| `dispatch_contract.seal_path` 为 `other.seal`、`fixture.seal `、`./fixture.seal`、数字 42 | IDENTITY（须字面量 `fixture.seal`，不解析路径） |
| `dispatch_contract.schema_version` 2、0；`dispatch_contract.plan_version` 2、0（与顶部 1 不一致） | IDENTITY |
| `dispatch_contract` 删除、`null`、`[]` | IDENTITY |
| 书 `task:` 改 `PF-E1-FIX-B`；书 `plan_version:` 改 2；书 `output_ref:` 改 `.../v2` 或 `fixture/PF-E1-FIX-B/v1` | IDENTITY（书绑定与包不一致；书语法仍 FORMAT 合法） |

### 3.4 AUTHOR（测试 7）
| 输入差异 | 命中 | 说明 |
|---|---|---|
| 仅包 `authoring.content_sha256` 改 `0`×64（书仍声明真实 A） | AUTHOR | 单边改包 |
| 仅书首块摘要改 `0`×64（包仍声明真实 A） | AUTHOR | 单边改书 |
| 包书声明一起改 `1`×64 | AUTHOR | 双边同改也拒 |
| 包 `meta.order` `[2,1]`→`[1,2]`（数组保序，canonical 改变，旧声明失效） | AUTHOR | 数组次序变化不改声明时 A 变 |
| 包 `meta.content_sha256` `保留`→`保留2`；`meta.seal_sha256` `keep`→`kept` | AUTHOR | 嵌套同名字段必须进 canonical；不递归删 |
| 书正文行 `content_sha256: body`→`content_sha256: BODY` | AUTHOR | 正文同名行改动影响 B |
| 书追加 `---\nblock: two\n`（第二块） | AUTHOR | 第二块属正文 |
| 书去掉末尾 LF；书正文 `甲`→`乙` | AUTHOR | 尾 LF/正文字节影响 B→A |
| 包书声明一起替换为 `canonicalPlanningPackageDigest(task)`（≠A） | AUTHOR | 禁止用规划自摘要或两声明互证；仍 AUTHOR |
| 重算 A 后保留旧资产摘要（见 3.5） | ASSET | 真达目标层 |

### 3.5 ASSET（测试 8、9）
| 输入差异 | 命中 | 说明 |
|---|---|---|
| P.meta.order 改 `[1,2]`，重算 A2/T2 并写回包书声明，但片段保留旧 T0 的 E，包指针仍旧 R0，pins 旧 | ASSET | 独立证明 A2≠A0、T2≠T0，且到 ASSET |
| 同上链，片段更新为 sha=T2 的规范 E2（R2≠R0），包指针仍 R0，pins 旧 | POINTER | 新片段已通过 byte-exact ASSET 比较，目标层 POINTER |
| 完整新链 fx2（A2/T2/E2/R2 与重填包指针/书），pins 沿用旧 J1/M0/R0；再换 baseInput(fx2)（自由重算的新 pins） | 旧 pins→PIN；新 pins→consistent | 真达 PIN 且新链一致 |
| 片段路径改 `PF-E1-FIX-B.task.json`、加前导 `/` | ASSET | 路径错 |
| `role` 改 `probe`、`task_book`、删除 | ASSET | 角色错/缺 |
| `plan_version` 2；`task_id` `PF-E1-FIX-B`；`schema_version` 2；`fixture_only` false | ASSET | 版本/id/协议值错 |
| `assets[0].sha256` 改 `0`×64、删首位（63 位错移） | ASSET | 资产摘要错（含沿用旧 T0：冻结片段 sha 恰为 T0，而重算 T2 后不匹配） |
| 删 `fixture_only`、删 `assets`、`assets=[]`、push 同一资产（两项重复）、push 额外 path 的第二项、asset 加 `extra:true`、删 asset `sha256`、顶层加 `extra:'x'`、删顶层 `plan_version` | ASSET | 缺项/重复/额外字段/计数/删键 |
| 原文追加 `\n`、` `、前置 ` `、`:`→`: ` 或 ` :`、重复 `fixture_only` 键、`1`→`1.0`、路径 `/`→`\\u002f`、追加 `\r\n`、键重排为 JSON.stringify 的其他顺序、`not json`、`{}`、`[]`、改为 JSON 字符串 B | ASSET | 字节级严格：JSON 值等价但非 C(E) 也拒；注意追加 0x0A 的片段因在 ASSET 先比对而不达 POINTER（另文说明） |

### 3.6 POINTER（测试 10）
| 输入差异 | 命中 | 说明 |
|---|---|---|
| 仅包 `dispatch_contract.seal_sha256` 改 `0`×64，其余（A/T/书/片段/pins）不变 | POINTER | A、T、片段均不变；独立计算删摘要后的 P/Q 得 A0/T0，仅 R 不匹配 |
| 同上后仅把包指针恢复为 H(片段) 原值 | consistent（恢复正例） | 证明确实只是指针 |
| 仅包指针改 `shaText('other seal pointer')`（另一个 64hex） | POINTER | 证另外错误值也命中 POINTER |
| 片段原文追加 `\n` 而包指针仍 R0、A/T 固定 | ASSET（文档化层序边界） | 见 §2 自定边界 4；不是 POINTER |
| 新正文 `乙…` 重建完整链 fxB（新 A/T/E/R/书/M）再把包指针改回旧 R0，片段为新规范 E | POINTER | 片段与包内新 T 匹配，仅指针旧 |
| fxB 恢复新指针并用 baseInput(fxB) | consistent | 新链完整通过 |

### 3.7 PIN（测试 11）
| 输入差异 | 命中 | 说明 |
|---|---|---|
| 对 taskRaw/bookRaw/sealRaw 分别替换为 `0`×64、`Z`×64、大写原值、原值尾加 `0`、删除该字段 | PIN | 3 项×5 变体逐例（9 个以上 PIN 断言） |
| `pins` 为 undefined、null、`{}`、`[]` | PIN | 缺 pins/空对象/数组类型错 |
| `pins` getter 抛 Error | PIN | 不抛原始异常/不泄漏消息 |
| 任务 JSON 顶层及 meta/dispatch/authoring 键重排（同 canonical P/Q，故 A/T 不变，片段 R0 不变），但原字节 Jre≠J1 | 旧 pins→PIN；仅更新 `pins.taskRaw=Jre`→consistent（taskRaw=Jre） | 独立重算删摘要后 P/Q 得 A0/T0；证旧 J 被拒只因外部指纹须匹配原字节 |
| 正文 `甲`→`乙` 后重做整条 A→T→R→书/包链，J/M/R/A/T 全不同，沿用旧三 pins；或新链只把 bookRaw 留旧 M0；或只把 sealRaw 留旧 R0 | PIN（三例）；baseInput(fx2) 新 pins→consistent | 全链重建与单项旧指纹 |

### 3.8 无部分结论、输入纪律与无外部动作（测试 3–12）
- 失败结果仅 `kind:'rejected'`、`code` 与两标记（恰 4 键），`expectRejected` 对每个反例 `deepEqual` 整个对象并断言键集，绝不返回部分 A/T/R/J/M；成功恰 8 键（测试 12 开头断言键集）。
- 输入不变：每次 `inspectGuarded` 比较前后副本；`Object.freeze` 深冻结的成功与重建正例通过；`new Proxy(input,{set/defineProperty/deleteProperty 捕获抛错并记录})` 调用成功且写尝试数组为空（`:736-744`）。
- 不缓存/不读回原数组：同一可变 input 成功后再原地改 `task[0]=0x20`，第二次返回 FORMAT（`:789-794`）；实现先复制三输入，再只用副本。
- 懒读 pins：带计数 getter 的 pins 在 FORMAT（坏 profile）、IDENTITY（未知 profile）、AUTHOR（改包摘要）、ASSET（片段非 JSON）、POINTER（改包指针）中均为 0 次读；PIN 及成功调用至少读一次（`:746-787`）。
- 无外部动作：函数体不调用日志、文件、网络、子进程、环境读取、时钟/随机；静态测试校验 import 仅 `node:crypto`、`./authoring.ts`、`./authoring-source-evidence.ts`，源码不含 `node:fs`/`node:child_process`/`node:net`/`node:http`/`node:os`/`worker_threads`/`process.`/`console.`/`Date`/`Math.random`/`fetch(`/`setTimeout`/`setInterval`/`require(`/`import(`/`readFile`/`writeFile`/`navigator` 等词；导出名排序为 `E1ProjectionInput`/`E1ProjectionRejectionCode`/`ProjectionResult`/`inspectE1Projection`；遍历 `src/**/*.ts`（除新模块）无 `e1-projection`/`inspectE1Projection` 引用；`package.json` 无 `e1-projection`（测试 13，`:797-828`）。
- 局限：静态词法/文本检查不是完整数据流或形式化证明；动态“无外部动作”依靠不导入 I/O 模块、无网络/FS 依赖与 isolate 环境运行自检，不声称已证明所有可能的 Node 原型污染或引擎级副作用；纯函数语义以代码审阅和测试断言支持。

## 4. 运行结果关联

- 独立转录：见 `/private/tmp/pf-e1-projection-v2.xnrpwV/builder-logs/01-independent-transcription.txt`，exit 0。
- 实现后 V 仓定向：`node --test tests/e1-projection.test.ts` → exit 0，tests 13、pass 13、fail 0、cancelled 0、skipped 0、todo 0；日志 `/private/tmp/pf-e1-projection-v2.xnrpwV/builder-logs/10-v-e1-tests.txt`。
- 首次红/失败/修复与全部自检实际退出码、字节/SHA、时间和环境见同目录 `verification.md`。
