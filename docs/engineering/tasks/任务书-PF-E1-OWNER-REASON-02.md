---
title: "PF-E1-OWNER-REASON-02 · E1 负责人记录 Row3 多错原因优先级修复"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 2
last_verified: 2026-12-21
verified_against: d94d985ab287f5e98f130d160f539823e2f4413d
authoring:
  seat: Astra
  output_ref: pf-e1-reason.w2YfqTBs/PF-E1-OWNER-REASON-02/v2
  content_sha256: eb849fda9d1dc6b2eca3cb02bfd377fb572d031668b7e435bf8fa50f2b744438
---

# PF-E1-OWNER-REASON-02 · E1 负责人记录 Row3 多错原因优先级修复

**prepared 作者稿，待 lead 审签，未派工。** 下文供未来获授权的 builder 执行。只修改既有合成核的 Row3 reason 选择，修复 P2-01。快照、请求各自及跨输入按 LIMIT > ENCODING > VERSION > FORMAT 取首因。P2-02 仅澄清逐事件顺序。

## 起点与写集

作者稿待 lead 复核 ID、三源 lookup、原件与注入版差异及联合摘要。仅在 lead 另行明确完整 S、隔离路径、依赖、唯一 builder、授权窗口与未撤销状态后开工。由 lead 冻结候选并交独立审计，独审 ACCEPTED 且 lead 采纳后方可另议后续阶段。

- ROOT 为 `/private/tmp/pf-e1-reason.w2YfqTBs`。只读样本 `ROOT/prep/repo` 的 H 为 `d94d985ab287f5e98f130d160f539823e2f4413d`，tree 为 `f9f53541d6944a9a13948a077e337b8efc7d637b`。日期和 verified_against 仅标记作者观察点。包书采用 `canonicalAuthoringTaskBookDigest` 联合摘要，计划 v2 与受测 owner 文档的 version=1 相互独立。
- 只在 lead 指定的独立 clone 根目录施工。先核路径、授权、干净状态、Node 24 与预置只读依赖。核实际 HEAD 等于派工给出的完整 setup 提交 S，H 到 S 仅有经核准的准备差异。核 S 包书原字节、联合声明和包中 required_reading 的各个 SHA-256，逐项阅读。核已有核心与 H 同字节，其余四件不存在，含未跟踪、忽略项及链接。S 中 lead 准备的同 ID 包书不计施工变更。任何不符即停报。
- `delivery.requireCommit=false`，`delivery.checkReturn=true`。首项只能修改既有普通文件，其余四项只能新增普通文件。只在第二项放新回归。禁止替换文件类型、改模式、重命名或删除。

1. 修改 `src/core/e1-owner-record.ts`
2. 新增 `tests/e1-owner-reason-02.test.ts`
3. 新增 `docs/engineering/evidence/PF-E1-OWNER-REASON-02/checks.txt`
4. 新增 `docs/engineering/evidence/PF-E1-OWNER-REASON-02/manifest.json`
5. 新增 `docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md`

- 唯一写集为 allowed_paths 一改四增。其余一律只读，不改配置、models、旧回执、审计或门禁，不建链接、额外日志或仓内产物。禁止安装、暂存、提交、合并、push、gate、全仓 npm test、自审自签或转派。
- 禁止访问真实项目、用户目录、凭据、环境资料和 owner 记录，禁止输出秘密、联网、调用模型或运行 brief、dispatch、run、managed、MCP 等业务入口。仅合成内存向量。
- 遇 ID 冲突、范围或授权漂移、隔离失效、旧断言冲突、无法保存原始证据时停报 lead。禁止跳测、放松断言、伪造或覆盖失败。

不在 ROOT/prep、lead/、astra-final/ 或主仓施工。禁止改旧任务书、回执、manifest、审计、测试、入口、依赖与真实配置。不做 C6/B4、真实双席、真实签发或读取。正式 gate 由 lead 负责。本片不能证明身份、来源、真实权限、可信时间、未撤销或历史全局最新。整体历史、基准与时刻同时回滚，仍可能得到旧的合成匹配。

## Acceptance criteria

实施顺序先看 C5。C1–C4 是新文件中以 `C1 ` 到 `C4 ` 开头的顶层测试组。每组须有实际命中。C5 依赖全文件执行与人工证据复核。以公开同步函数 `evaluateE1OwnerRecord(snapshot, requestJson, anchorJson, atMs)` 检查结果，禁止为测试导出内部函数。每格独立预定期望，逐键深比 `{outcome,reason,fixtureOnly:true,releaseAuthorized:false}`，禁止只验失败、用被测函数算期望或允许多个原因。

### C1　同一输入的首因

H 中 `ROW3_RANK` 和跨输入 `pickHigherRow3` 已有顺序。`parseSnapshotRow3`、`parseRequestRow3` 在部分限额检查前返回版本错误。`parseStrictCompactJson` 的词法早退和编码检查也可能遮住独立事实。只在原有 Row3 拒绝中纠正 reason。不得改变原解析的接受条件、数值范围、编码、上限、导出、结果键或其他行。可用有界、只产生拒绝原因的预检汇合候选，原核仍须完整验证才能成功。只调换两个 if、只改跨侧排名或只补两个样例均不够。

在通过 Row1、Row2 的前提下，下表同时约束快照和请求。各侧按所有可独立证实的原因取最高，再对两侧用同一顺序取最高。相同码合并，未出错的一侧不参选。命中本表均为 `invalid`。先发现的低位错误不得封住高位错误。

| 顺位 | 原因 | 独立证据及边界 |
|---|---|---|
| 1 | LIMIT | 可读 snapshot 可见区不在 1–262144 字节，原始 request 字符串 UTF-8 字节数不在 1–4096。对象或数组容器深度超过 4（根为 1）。根 events 数组项数不在 1–128。事件 seq 或请求 decisionSeq 不在 1–128，两侧相应 planVersion 小于 1。完整十进制整数 token 小于 0 或大于 M=9007199254740991，含 version、recordedMs、validFromMs、expiresMs、sinceMs 等，沿用解析器全局数值限制。 |
| 2 | ENCODING | 原始快照坏 UTF-8、BOM、原始非 ASCII 字节，或请求 BOM、非 ASCII 码元含孤立代理码元。仅 ASCII 转义表示、ASCII 控制字符或多余空白本身属格式问题。 |
| 3 | VERSION | 能唯一确认根对象的规范 version 键，值是规范非负安全整数字面量且不等于 1。0、2、129、M 都是未知版本，128 只限制序号和事件数。其他字段坏、缺失、重排或错型不能抹掉已确定的未知版本。 |
| 4a | FORMAT | 先处理版本无法确定、缺失、重复或别名歧义、错型（含 null、布尔、字符串、数组、对象）和非规范数值词法。无可信根键值时不得猜 VERSION。 |
| 4b | FORMAT | 其余语法、非对象根、非原始字符串请求、键集或顺序、额外键、重复键、别名转义、非紧凑编码、条目形状、字段类型、标识长度与模式、摘要、枚举等错误。4a 与 4b 对外同码，内部先判版本格式，不增加字段。 |

**判定边界**

- 按原始 token 分辨数值。`-1`（包括 version=-1）和 `9007199254740992` 已触发解析级 LIMIT。`-0`、`01`、`+1`、`1.0`、`1.5`、`1e2` 单独均 FORMAT，不按截断、舍入、前缀或强转后的整数分类。字符串 `"129"` 不能触发序号 LIMIT。时间 0 和 M 本身不越界，时序关系属于后续行。标识 65 字符仍 FORMAT。仅 events 数组有事件数限制，不给任意数组或陌生层级的同名键套用业务上限。
- 独立意味着能从有界原字节或原字符串确定事实，不依赖修复坏值或接受未知版本。版本错型、缺失、早先的畸形条目、坏 kind、键乱序、额外字段或可隔离的词法错误，不得阻止检查仍能定位的事件和请求字段。正确处理分隔符、引号、转义和层级。字符串中的假键、数字或括号、嵌套 version、未闭合字符串后的疑似字段、不可辨的残缺 token 都不能造证。重复 version 不取首值或末值。根损坏到不能确认版本时，无独立 LIMIT 或 ENCODING 才落 FORMAT。`{"version":2}` 则明确为 VERSION。
- 编码错误不授权替换解码或修补 JSON。长度可直接确定，原始字节中边界明确的容器深度、计数及数值越界也必须胜出。例如坏字节只在已定界字符串内，另有清晰的 seq=0，仍取 LIMIT。BOM 与空 events、请求非 ASCII 与 decisionSeq=129 同理。无法确认结构时只用可证事实，单独 `0xff` 为 ENCODING。非法字符挡住语法时不得猜深度，最大长度的重复 `{` 在第二个字符即非合法对象键，仍 FORMAT。不能只数括号。
- 对解析器早退设正反例。`{"version":1.5,"events":[]}` 和 `{"version":null,"events":[null,{"seq":0}]}` 都取 LIMIT。`{"version":2,"sinceMs":1.5}` 作为请求取 VERSION。`{"version":2,"version":1}`、`{"nested":{"version":2}}` 和 `{"version":` 单独均 FORMAT。`{"version":2,"events":[null]}` 取 VERSION。任何诊断分支都不能向语义层交付容错解析产物。

### C2　必须展开的回归矩阵

用内存构造一个本来 MATCH 的 issue、请求、独立合法 anchor 和显式时刻。对每个单侧变体保持另一侧合格，Row3 优先于摘要不一致。构造后续行用例时另行对齐前件摘要、整快照摘要、尾序号与时刻。原始数值词法、重复键和坏字节直接构造，检查变异实际生效。禁止序列化吞掉 -0 或重复键。

下表每个版本值在两侧分别与下列对应列的**每一个**变体交叉，不抽样。空白对照表示其余字段完全合规。列中 F、E、L 分别只另加 FORMAT、ENCODING、LIMIT。E+L 同时加可独立确认的两错。表内 MATCH 表示 `fixture-match/MATCH`，其余均为 `invalid/该码`。

| 根 version 逐取 | 空白对照 | F | E | L | E+L |
|---|---|---|---|---|---|
| 1 | MATCH | FORMAT | ENCODING | LIMIT | LIMIT |
| 0、2、129、9007199254740991 | VERSION | VERSION | ENCODING | LIMIT | LIMIT |
| -1、9007199254740992 | LIMIT | LIMIT | LIMIT | LIMIT | LIMIT |
| 1.5、-0、null、`"x"`、缺失 | FORMAT | FORMAT | ENCODING | LIMIT | LIMIT |

1. **snapshot** 的 L 逐取 events=[]、129 个元素（仍在字节上限内）、首事件 seq=0、129、planVersion=0、recordedMs=-1、M+1、validFromMs=-1、expiresMs=M+1。F 逐取 events 错型、条目 null、错 kind、错键、错序、seq 字符串、recordedMs 错型和非整数、坏 originals。另测坏首件配后件越界、反向排列、同件坏键配 seq 越界、根多键配 planVersion=0。
2. **request** 的 L 逐取 decisionSeq=0、129、planVersion=0、sinceMs=-1、M+1。F 逐取 sinceMs 字符串、null、小数、decisionSeq 错型、错键、错序、坏 originals。另测早字段词法错误与后置限额、反序、缺键与越界共存。非字符串单测，不对其求长度。
3. **两侧共用** 的 L 加入超长和深度 5。E 逐测 BOM、原始非 ASCII，快照另测坏 UTF-8。E+L 保持结构证据可辨（如串内非 ASCII，或前置 BOM），覆盖长度、深度、数组计数及字段限额。另把早期 FORMAT 与后置深度 5、超安全整数交叉，交换错误位置。测 C1 的歧义例、字符串伪键与伪括号、重复及转义键、负零和指数。单错对照测字节 0、1、上限、上限+1，含多字节请求按字节越界。测深度 4/5、计数与序号 1/128、planVersion=1/M、时间 0/M，界内仅表示通过对应限额，仍按其余行断言精确结果。
4. **跨侧** 用独立四种单错构造完整 4×4 有序积，含两侧同码。另测快照 FORMAT 配请求非字符串，快照 VERSION 配请求非字符串，分别为 FORMAT、VERSION。再让每侧分别携带“未知版本+越界”配对端 ENCODING，均须 LIMIT。把坏请求与不可读快照、坏时刻、坏 anchor 交叉，按 C3 逐码断言。逐组保存向量标识、因素、期望、实得、断言数与失败定位，矩阵可由冻结测试确定性重放。

### C3　总体顺序与真实源码影响

只允许此前已为 invalid 且在 Row3 有多错的输入改变首因。不得使任何 invalid 可接受、unknown 变 invalid 或改变任何 outcome。其他行的 reason、单错结论、所有常量和类型保持 H。外层按行首中即停。

| 行 | outcome | 行内顺序 |
|---|---|---|
| 1 | unknown | TIME_UNKNOWN → ANCHOR_UNKNOWN，先验显式非负安全整数时刻，再验原有 1–1024 字节独立 anchor 与格式。anchor 坏版本或越界不参加 Row3。 |
| 2 | unknown | SNAPSHOT_UNREADABLE，不能安全取样优先于请求错误。可读但长度越界按 Row3。 |
| 3 | invalid | LIMIT → ENCODING → VERSION → FORMAT，按 C1–C2。 |
| 4 | unknown | STALE_ANCHOR，asOfMs、lastSeq 或整快照原字节摘要不符。 |
| 5 | invalid | 数组原序 event-major。对当前事件依次 AUTHORITY → CHAIN → INTERVAL，全过才看下件。 |
| 6 | unknown | FUTURE_EVENT，含未来撤销。 |
| 7 | invalid | REVOKED → OBJECT → ORIGINALS → SUPERSEDED → OPERATION → SCOPE。 |
| 8 | invalid | WINDOW → NOT_YET → EXPIRED → CROSSED。 |
| 9 | fixture-match | MATCH。 |

- 意外内部异常仍封闭为 unknown/UNREADABLE，禁止以兜底吞正常拒绝。**P2-02 仅澄清本文合同**。不改 `validateChainAndIntervals`、旧书或旧测试。同件三错取 AUTHORITY，权限检查通过时链错胜区间错。早件 INTERVAL 胜晚件 AUTHORITY。H 的 `tests/e1-owner-record.test.ts:978–992` 明确断言此序。`tests/e1-owner-seal.test.ts:1848–1862` 与第 1884 行虽标 P2-01，实际也是这组跨事件向量。按行为判读，不沿用其编号指代本片 Row3。
- 保持单 issue、issue→change 及合法终止 revoke 的链规则。例取 issue 记录 90、有效 [100,200)，点查 99/100/199/200 依次 NOT_YET/MATCH/MATCH/EXPIRED。150 变更至 [160,220)，旧序号在其余对象字段一致时为 SUPERSEDED，新件 159/160 为 NOT_YET/MATCH，区间 [149,160] 为 CROSSED。另支 150 撤销，149 的当时完整材料可 MATCH，含未来撤销的当前快照在 149 为 FUTURE_EVENT，150/151 与跨撤销为 REVOKED，撤销后再追加合法外形的事件为 CHAIN。保留过时锚、末件错配和 sinceMs > atMs 等回归。对应旧测 `tests/e1-owner-record.test.ts` 的 C2–C5 必须原样全过，未显式覆盖的组合在新文件补齐。
- **实际消费者**。H 的 `src/core/e1-owner-seal.ts` 已经通过静态 ESM 转义导入真实 record，行 590–615 调用、复制及透传结果。因而纠正后的原因会同时出现在 `owner.reason` 与外层 `reason`。不得声称零消费者、改 seal 或增加生产接线。新测用真实 `evaluateE1OwnerSeal(null,null,snapshot,requestJson,anchorJson,atMs)`，分别让快照和请求触发未知版本加独立越界。断言外层 `non-match/owner/LIMIT`、完整 owner 为 `invalid/LIMIT`、originals 为 `{kind:"reject",reason:"EXPECTED",materialOnly:true,jointVerified:false,releaseAuthorized:false}`，两层 fixtureOnly 均 true、releaseAuthorized 均 false。另作只含未知版本的 VERSION 对照。保留旧 seal C4 对原有原因、优先级及真实两核调用的断言，不用替身。

### C4　纯度与敌意输入

- 生产核仍仅用既有 `node:crypto` 与 `node:util`。不增加 fs、env、进程、网络、时钟、随机、I/O、日志、外部依赖、入口引用、动态求值、可变全局状态、getter 或反射钩子。不改原品牌与原型保护、内建取样和单次可见区复制，不反射探测用户对象，不调用输入的访问器、Proxy 陷阱、迭代器、toJSON 或转换钩子。预检不得扩大复制、递归或分配边界。超长先拒绝，深度一旦可靠超限即可停止。禁止将不可信全文直接交无界解析或通过覆盖重复键恢复输入。
- 新测只用 Node 内置能力与相关本地纯核，全部材料内存合成，不导入旧测试。以抛错哨兵加计数器覆盖普通及已撤销 Proxy、伪原型、访问器、循环对象、装箱请求、共享/可伸缩/分离缓冲、错误视图和带偏移可见区。不可读快照保持 unknown/SNAPSHOT_UNREADABLE，非字符串请求在高行均通过且快照有效时固定 invalid/FORMAT。证明零钩子调用、无抛出、无泄漏输入原文、路径、秘密、异常栈或附加属性。核实输入前后不变、重复调用深等、改变输入后重新判断、无结果共享污染。
- 对实际源码差异逐处复核依赖、取样、最坏边界和数据流。保留 record 旧 C4 静态扫描及 seal 旧 C1 解码检查、C4 V8 调用检查。不得改测试、过滤掉旧断言、隐藏新依赖或以字面扫描代替源码核查。旧契约冲突即停报。

### C5　先红后绿与证据封存

1. 从 S 记录 HEAD、工作区含忽略项基线、工具版本、原核路径、Git blob、字节和 SHA-256。H 原核为 35071 字节，SHA-256 `a17d731b8da1c6904c4577777314af0f57568df6c7ba1863bfb6718f5218d5ff`。先写并冻结新测试，模块已经存在，禁止换骨架、制造导入失败或预改源码。第一次执行下方首行应以非零退出，至少让两侧各有可定位的行为断言失败。例如 snapshot version=2 加 events=[]、request version=2 加 decisionSeq=0 都期望 invalid/LIMIT，记录实得完整对象。环境、语法、缺模块、恒假、静态检查失败或跳测均不能充当 RED。首次尝试不论结果都留原始记录，非预期即查明并报告，不准倒造 RED。
2. 在 `checks.txt` 用带长度与 SHA-256 的可逆分块（例如 base64）保留 RED 原核、原测试完整字节，以及每次原始 stdout、stderr（含空流）、真实 exit、顺序、命令、相对 cwd、Node/npm 版本、计数、首次失败与预期/实得。保存后复核解码字节。捕获命令退出码不能取管道末端状态。禁止只留摘要、摘录或临时路径。所有失败也留存，禁止写第六件或记录凭据、环境转储。
3. 仅修第一项源码，在同一环境对**同字节测试、同一首行命令**取得 GREEN 后至少再完整执行一次，两次均 exit 0、无失败或跳过，保存两轮原始输出与当次源码/测试指纹。若变动使证据失配，保留旧记录并在可核验的原核起点重建对应 RED 和两轮 GREEN。按下方其余命令逐项核验。分组确认非零命中，不用筛选代替完整运行。全量 `npm test` 留给 lead。`SETUP_OID` 必须是派工给出的完整 S，禁止代入 H、浮动 HEAD、默认 base 或猜测值。仅可用指定 check-return 作本地回执检查。

```sh
node --test tests/e1-owner-reason-02.test.ts
node --test --test-name-pattern='^C1 ' tests/e1-owner-reason-02.test.ts
node --test --test-name-pattern='^C2 ' tests/e1-owner-reason-02.test.ts
node --test --test-name-pattern='^C3 ' tests/e1-owner-reason-02.test.ts
node --test --test-name-pattern='^C4 ' tests/e1-owner-reason-02.test.ts
npm run typecheck
node --test tests/e1-owner-record.test.ts tests/e1-originals.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts tests/e1-owner-seal.test.ts
npm run docs:check
git rev-parse HEAD
git diff --check "${SETUP_OID:?}"
git diff --name-status --no-renames "${SETUP_OID:?}"
git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored
wc -c src/core/e1-owner-record.ts tests/e1-owner-reason-02.test.ts docs/engineering/evidence/PF-E1-OWNER-REASON-02/checks.txt docs/engineering/evidence/PF-E1-OWNER-REASON-02/manifest.json docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md
shasum -a 256 src/core/e1-owner-record.ts tests/e1-owner-reason-02.test.ts docs/engineering/evidence/PF-E1-OWNER-REASON-02/checks.txt docs/engineering/evidence/PF-E1-OWNER-REASON-02/manifest.json docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md
node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-OWNER-REASON-02.task.json --receipt=docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md --base="${SETUP_OID:?}" --json
```

4. `checks.txt` 分段定位 C1–C5，含可重放向量、原始日志、失败修复、修改前后源码与测试指纹、消费者及静态审查、五套旧回归、范围、文档与回执初检。先使五件齐备再做初检。比对 S 与最终状态，合看 tracked diff、索引、未跟踪与忽略项，单独检查新增文件的空白、模式、非链接和路径。只准一改四增，HEAD 仍为 S，禁止隐藏输出。原始输出采用安全可逆封装，避免将日志误识为回执或文档指令。
5. `manifest.json` 用有效 JSON 记 task、H、完整 S、工具版本、五件相对路径/动作/用途、C1–C5 到测试与 checks 段号的映射、重放步骤、RED/GREEN 各轮指纹与退出码、旧门禁、源码前后影响、doc_impact 三项对账、范围检查、未验项与警告。冻结 checks 后收录最终源码、测试和 checks 各自的原字节数与小写 SHA-256，同时列原核指纹和新增项起点不存在。回执列 manifest 字节数与 SHA-256。manifest 和回执不得填自引用摘要。上游变动必须重算下游。
6. 定稿后重新执行 docs:check、范围、五件字节与哈希、显式 S 的 check-return。由 lead 在隔离会话外层原样捕获并保留**最终**命令、stdout、stderr、退出码及五件指纹，与初检分开，避免覆写 checks 形成循环。独审可在独立副本从 S 还原原核和冻结测试重放 RED，再换成候选核按同命令复跑 GREEN。终检原件无法固定则列为阻塞。除预期行为 RED 外，最终各项均须 exit 0，check-return 还须 errors=0、真实 base 生效。仅容因实际集合排除回执自身而产生的 CR-12 自列 warning 待 lead 裁定。保留原文、路径、级别、次数与退出码，有则如实报，无则不虚构。不得删掉变更项消警，其他异常不报通过。

## Document impact

- `docs/engineering/evidence/PF-E1-OWNER-REASON-02/checks.txt`
- `docs/engineering/evidence/PF-E1-OWNER-REASON-02/manifest.json`
- `docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md`

实际源码变化仅为 owner-record 对既有 invalid 的 Row3 首因纠正，seal 原样传递新原因。无接口或信任变化。新增两份证据和施工回执，逐项核对 DOC-01。新包书由 lead 固定于 S，旧文档不改。

按 DOC-01 在回执“变更文件”逐行列全上述三件和实际源码、测试。对照 S、实际文件、manifest 与回执，说明 Row3 多错输入修复前后实例及 seal 可见差异，列明没改的语义、旧门禁和入口。

## Experience

### Search record

2026-12-21 16:20 CST，lead 在只读主仓基线 H=d94d985ab287f5e98f130d160f539823e2f4413d（PF-E1-OWNER-SEAL-01 R1 已正式推送）完成三源 lookup，完整输出与退出码见 ROOT/logs/lesson-suggest-*.json/stderr，均 exit 0。operator state=ok（账本共 7 条）；project 在回执/纯函数/回归查询有命中；kit state=unavailable（配置的通用经验目录不存在），未检索，不能写成三源无匹配。选择性选用 OP-006(operator) 与 L-002(project)。OP-006：按 doc_impact、实际五件、回执清单、manifest 逐项对账，防漏报。L-002：部分采纳 fail-closed/unknown 不冒充成功与正反测试的做法，用于 reason 组合矩阵和旧行为不回归；本片不新增 warning、不改共享 warning/旧测试。不采用 OP-001（外部共享状态/脱敏，不适用禁 I/O 的纯函数片）、L-001（针对跨入口复用判据，本片只修单一公开纯函数不接入口）、OP-002（针对新增非阻断 warning，本片不改 warning）。0 added，无新增经验入账；不写账本；lead 只在作者副本注入经验，不改 Astra 原件、不改作者归属。

### Selected experience

- **OP-006（operator，命中标签“回执”）**：doc_impact、实际五个施工件、回执、manifest 逐项核对；任务包与任务书是 lead setup，不计施工。
- **L-002（project，命中标签“纯函数/回归”）**：部分采纳 unknown/fail-closed 与正反测试；不改旧行为/warning/共享判据，不接入口。

### Rejected

- **OP-001（operator）**：外部共享状态/脱敏，不适用禁 I/O 的纯函数片。
- **L-001（project）**：跨入口复用，本片不接入口。
- **OP-002（operator）**：只针对新增非阻断 warning；本片不改 warning。

三源只读状态：operator ok（总账 7 条）；project 有命中；kit unavailable，未检索，不是无匹配。无新增经验，不写账本。

由 lead 在派单中提醒：回执逐项写 adopted（ID、来源、做法、结果与证据）、not adopted（ID 与理由）、new（无新增则明确写无）；六字段提案格式照旧，不写 GEN 文件/账本/旧任务书。

- 触发信号: …
- 一句话结论: …
- 证据: …
- 适用范围: …
- 失效条件: …
- 复核日期: …

## 回执要求

仅未来 builder 在第五条路径写本人回执，首块含 title、doc_type、status、owner（builder）、last_verified（实际日期）、verified_against（完整 S）。全部施工判据满足仅报 READY_FOR_REVIEW，实质未验或受阻报 DONE_WITH_UNVERIFIED 或 BLOCKED。禁止自报 ACCEPTED 或签发。按以下十个二级标题原样、依序写，空项明确写“无”。

1. `## 一句话结果`　给出修复效果、合成边界与停止点。
2. `## 变更文件`　每行一个反引号包裹的实际相对路径，一改四增含回执，不列 setup 包书。
3. `## 逐条判据结论`　C1–C5 逐项写结论、实际用例、有效证据定位及缺口。
4. `## 验证证据`　依次写“先红”“后绿”，列命令、各次退出码、断言、计数、原始记录、前后哈希、范围、源码和文档对账、终检与 warning。
5. `## 未验证`　写明真实身份、来源、权限、时钟、协同回滚、真实撤销与双席、入口、全仓 gate、独审及实际漏验。
6. `## 自决记录`　写决定、理由、影响，含独立证据边界及实现取舍。
7. `## 需要人工复核`　列畸形输入可判性、有界性、seal 透传、旧门禁、原始证据及 CR-12 裁定。
8. `## 需要决定`　无则写“无”。有则每项逐行写 `- needs: `、`- blocking: `、`- question: `、`- options: `、`- recommendation: `、`- consequence: `，值非空，needs 限 user、lead、astra，blocking 限 true、false。
9. `## 经验系统交付检查`　按签发版清单逐项写 adopted（ID、来源、做法、结果、证据）、not adopted（ID、理由）、new（新增提案或明确无新增），无候选也写清三项。
10. `## 本次发现`　无则仅写“无新增”。有则每条重复下列六行，冒号后填实际非空值，不编号，不用占位符。

```text
- 触发信号: 触发本条发现的具体情形
- 一句话结论: 可复用的做法
- 证据: 可核验的仓内定位或证据段
- 适用范围: 适用对象和前提
- 失效条件: 何时应重新评估
- 复核日期: 实际复核日期
```
