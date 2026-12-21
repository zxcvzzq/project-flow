---
title: "PF-E1-OWNER-SEAL-01 · E1 合成负责人记录与 Astra 原件的绑定核验"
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
verified_against: ff31c83a8e69a689d739e1896d02de4778e3f699
authoring:
  seat: Astra
  output_ref: pf-e1-seal.uZnT8mGl/PF-E1-OWNER-SEAL-01/v2
  content_sha256: fe9a09d6a73e42390d00ecee151ae678db8d69c322aa3ea4f3007bcca75bc09b
---

# PF-E1-OWNER-SEAL-01 · E1 合成负责人记录与 Astra 原件的绑定核验

**草案待 lead 审签，未签发、未派工。** Astra 只起草。下文面向未来获签的 builder。日期与 verified_against 标记作者观察点。包书 v2 采用 `canonicalAuthoringTaskBookDigest` 联合声明，不得拿本稿作下文 v1 正例。

仅新增一个纯内存核验核心，确认给定合成负责人当前决定、独立请求与所呈 Astra 规划原件一致。成功只表示在给定清单、基准和时刻下材料匹配，绝不授权发布。

## 角色与隔离

草案待 lead 审签，不得据此开工。lead 复核 ID、三源经验、包书及说明原件、联合摘要和旧 C4 静态扫描兼容性后，另定 setup S、隔离副本、依赖、唯一 builder 及授权窗口。候选由 lead 冻结后另席独审，builder 不得自签、自审或放行。

- ROOT 为 `/private/tmp/pf-e1-seal.uZnT8mGl`。`ROOT/prep/repo` 仅供读样，M 为 `ff31c83a8e69a689d739e1896d02de4778e3f699`，tree 为 `278081c7d2d2700a286a8d79d83d60daea714843`。`ROOT/astra-final/` 只存作者稿。禁止在上述副本、lead/ 或主仓施工。
- 仅在 lead 书面指定的独立 clone 根目录执行。开工前核对绝对路径、唯一写者、有效且未撤销的授权、只读依赖、隔离环境、完整 setup 提交 S 与 HEAD 相同、工作区干净且五件均不存在。先读 S 的包书，复核签发版原始指纹、联合声明和包内 `required_reading` 各项。不得以 M、浮动 HEAD 或猜测路径代替 S。发现不符即停报。
- `requireCommit=false`，`checkReturn=true`。仅允许新增下列五个普通文件，禁止覆盖、链接、改名、另存日志或生成其他仓内产物。包内 `forbidden_paths` 列重点禁区。

1. `src/core/e1-owner-seal.ts`
2. `tests/e1-owner-seal.test.ts`
3. `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt`
4. `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json`
5. `docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md`

- 仅在 lead 指定隔离 clone 新增五个普通文件。白名单外全部禁写，含 setup 包书、主仓、真实目录和配置。禁止链接、安装、暂存、提交、gate、合并、push、转派和全仓 npm test。
- 不得访问真实 home、~/.project-flow/owner/、凭据、真实环境资料或生产项目。禁止输出凭据、联网、模型调用及运行四入口。仅用内存合成样本。
- 基线或授权漂移、ID 冲突、存在旧文件、隔离失效、旧静态断言冲突未裁定或证据无法核实时停报 lead。不得跳测、改旧断言、隐匿依赖、伪造结果或放宽匹配。

## 零 I/O 与既有门禁

核心只有一个同步运行时导出。静态依赖限下述两个本地纯核及必要的 `node:crypto`、`node:util`。不得读写文件、环境、进程状态、时钟、随机源或网络，不启子进程、不记录日志、不用 eval、Function、require、动态导入或跨调用可变状态。只用 SHA-256 复算，不写加密签名。测试夹具全部在内存生成，静态审阅仅查隔离副本源码。

不接 `brief`、`dispatch`、`run`、`run --managed` 四入口、CLI 或 MCP。不得替代或放宽现有 owner-record 功能门禁。不写真实封本，不证明文件权限、负责人身份、来源、签名、可信时间、真实签发或撤销、全局最新性或入口授权。整套历史、基准与时间协同回滚可能仍匹配。

**签发前须裁定静态依赖。** `tests/e1-owner-record.test.ts:1228–1244` 对其他全部 src 文件扫描模块名与导出名字面量，普通静态导入会触发旧断言。lead 须先审定是否沿用已合入 `e1-preflight.ts` 的显式说明、静态 ESM 字符转义及解码复核先例。仅可用于这一个真实静态导入，须在源码和证据公开实际目标、符号与理由，新测试解码核实唯一直接调用、无其他消费者和零入口引用。旧扫描继续原样运行，不能以字面无命中声称零依赖。未裁定、若旧门禁要求语义零引用或无法同时满足，即停报 lead。不得自行规避扫描、修改或跳过旧测试、注入回调、伪造结果或复制旧核。

## Acceptance criteria

先按 C5 做 RED。用例顶层名称以 `C1 ` 至 `C5 ` 加场景名开头。每组必须执行实际断言，证据按组定位至 checks.txt。C5 还须逐项审查 manifest 与回执。

### C1　输入、取样和纯度

导出 `evaluateE1OwnerSeal(expected: unknown, submitted: unknown, snapshot: unknown, requestJson: unknown, anchorJson: unknown, atMs: unknown): E1OwnerSealResult` 及只读结果类型。六参按位传入，缺值按 undefined 处理，多传也拒绝。无回调、验证开关或预先算好的结论。逐测用 verified、releaseAuthorized、布尔值或旧结果冒充参数及在封闭结构中增键，均不得匹配。以下花括号列精确键集，只有 owner JSON 要求固定键序。

| 输入 | 边界 |
|---|---|
| expected | `{profile,taskId,planVersion,outputRef,head,tree,planningSha256,task,book,note}`。profile 为 `astra-planning-v1`，planVersion 为数值 1。taskId、会话段各为 1–128 个 ASCII 字母、数字、下划线或连字符。outputRef 为 `会话段/taskId/v1`，总长 6–260。head、tree 各 40 位小写十六进制。三个指纹各为独立 `{bytes,sha256}`，bytes 为 1–262144 安全整数，所有 SHA-256 均为整串 64 位小写十六进制。不得从提交物反填。 |
| submitted | `{task,book,note}`，每项均为 1–262144 字节的原始 Uint8Array。三件均须严格 UTF-8，禁止 BOM、替换解码、修剪或补写换行。note 只核字节与编码，不解释内容。 |
| snapshot | 1–262144 字节的 Uint8Array，完整 `{version,events}`。1–128 件，容器深度至多 4，根为 1。 |
| requestJson | 1–4096 字节的原始 ASCII 字符串，`{version,projectId,taskId,planVersion,workSha256,originals,decisionSeq,operation,scope,sinceMs}`。 |
| anchorJson | 1–1024 字节的独立原始 ASCII 字符串，`{version,ownerId,authorityRef,asOfMs,lastSeq,snapshotSha256}`。 |
| atMs | 显式 Unix 毫秒，0 至 9007199254740991 的安全整数，拒绝 -0、强转及缺省时钟。 |

- 先判代理再作反射。记录限 Object.prototype 或 null 原型、可枚举自有数据属性。拒绝缺键、多键、符号、访问器、继承冒充、循环、重复引用、子类、普通或已撤销 Proxy。只读描述符，不调用输入 getter、迭代器、toJSON、转换或代理陷阱。不得将未隔离的 expected、submitted 交给旧核。
- 四个视图均验内建品牌、精确原型、内建长度及偏移，要求固定、未分离、非共享、原生 ArrayBuffer。拒绝 Buffer、其他视图、伪造原型、额外自有钩子、可伸缩缓冲及共用底层缓冲的不同槽位。先限长再只复制可见区。使用同一次取样做原件核验与桥接。owner 核本身安全复制 snapshot，不得先修正其坏值或篡改原始串。跨槽别名等新增约束另按 C4 拒绝。
- owner 三种文档严格按旧核 v1 紧凑 ASCII 规范，键序如表及旧类型声明，不接受额外空白、重排、替代转义或额外字段。所有 JSON 拒绝重复解码键、非法 Unicode、截断、尾随垃圾、-0、浮点、指数、超出安全整数及有损舍入。owner 数值非负，版本固定 1，序号 1–128，计划版本正整数。任务 ID 为 `[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*`，项目、负责人、权限引用和 scope 为 `[a-z][a-z0-9]*(?:-[a-z0-9]+)*`，均整串 1–64 字符。规划包的词法和摘要另遵 C2。
- 对每个上限测界内、取等和加一，对下限测取等和减一。长度合法仍须验语法。测偏移视图、重叠与非重叠别名、抛错哨兵、伪敏感值、冻结记录、调用前后逐字节不变、变异后重验、重复深等与结果隔离。任何输入都不得抛错、泄露栈、路径、原文、摘要、内部对象或可执行内容，钩子计数须为零。

### C2　原件与跨层绑定

1. 必须调用现有 `compareE1Originals(expected, submitted)`，传安全副本。预期或提交无法安全捕获时该位传 null，让旧核按 EXPECTED、SNAPSHOT 次序拒绝。随后按 TASK_RAW、BOOK_RAW、NOTE_RAW、FORMAT、IDENTITY、PLANNING 保留旧核首因。不得把清单相等或两份自报相等视为通过。
2. 沿用现有规划 JSON 词法，根深度 0，最大 80，拒绝数字索引键和孤立代理码元。保留合法排版原字节。`canonicalAuthoringTaskBookDigest` 在旧核中只把关词法与书头格式。`canonicalPlanningPackageDigest` 仅删除包内 authoring.content_sha256，按 Unicode 码点递归排序键，数组保序。复算值须等于包、书和独立 planningSha256 三处声明。禁止将两种摘要混用。
3. 包 id、plan_version=1、repo.head/tree、Astra 的 `{seat,output_ref,content_sha256}` 与预期对应。拒绝 waiver、projection_profile、dispatch_contract。书用 LF、无 NUL，首块唯一顶格 plan_version、verified_against 与包一致，唯一 authoring 下按上述顺序连续缩进两格，正文同名行不能救错。旧核未检查 note 文本编码，本层另作严格验证。
4. 仅两核均成功才从已核的同一 requestJson 取值。核 `expected.taskId === request.taskId`、`expected.planVersion === request.planVersion`。独立计算 `H(submitted.task)` 和 `H(submitted.book)`，H 为原视图可见字节的 SHA-256 小写 hex，分别逐字等于 `request.originals.packageSha256`、`request.originals.bookSha256`。owner 成功已保证两值与当前末件一致。不得拿 expected 指纹、规范重编码、联合摘要或工作摘要代算。不得在旧核判定前用 JSON.parse 覆盖重复键。
5. owner v1 的 originals 仅有上述两键。note 由独立 expected.note 绑定。workSha256 仍是请求和当前决定之间的工作版本摘要，未提供工作字节，不冒称已复算工作版本。不得借用该字段绑定 note。清单和 note 若一起替换，旧记录没有第三个摘要可独立辨识，须写入限制。

用两套独立冻结的正例 A、B 和同 ID 异版 A′。逐件单字节改、缺件、槽位互换、旧件混入、错长度和摘要。另重算外层指纹以到达坏编码、重复键、错身份、错 profile、错计划、错书头、错单边声明和三处同错。测 JSON 仅改排版、数组重排、书尾 LF 变化、包书摘要对调、错用规划或联合值。分别使两核单独成功却任务、计划、包或书不符。尤其要测只改书正文并刷新清单，规划仍通过，两个旧核分别成功，外层必须返回 non-match/binding/BOOK_SHA256。

### C3　负责人决定和当前性

对每次调用均直接执行 `evaluateE1OwnerRecord(snapshot, requestJson, anchorJson, atMs)`，四参原样传入，不受原件失败短路。保留旧核完整结果。不得重写解析器或另选历史决定。输入基准须独立给定，不得由快照现算后回填。

- 快照事件精确顺序为 `seq,kind,prevSha256,recordedMs,actor,ownerId,authorityRef,projectId,taskId,planVersion,workSha256,originals,operation,scope`。issue、change 追加 `validFromMs,expiresMs`，revoke 不追加。originals 顺序为 `packageSha256,bookSha256`。actor 为 owner。按旧核验证唯一首发、前件完整规范字节摘要、连续序号、严格递增时刻、同一负责人、依据与项目任务、变更条件和终止撤销。禁止排序、修补、回退或截尾。
- 独立 anchor 的 snapshotSha256 必须等于整份快照原字节摘要，lastSeq 等于尾序号，asOfMs 等于 atMs。分别改变三者，测缺锚、旧前缀、同长替换、断链、重放、分叉、过期后变更、未来事件含未来撤销、撤销及撤销后追加。构造语义单错时同步更新其余链和基准，避免被过时基准提前挡住。
- 请求逐项匹配末件的项目、任务、计划、workSha256、两原件、decisionSeq 对应的 seq、operation 和 scope。逐字段错配，`brief`、`dispatch`、`run`、`managed` 四个 operation 标签分别正例并交叉拒绝，不接受范围前缀或通配。旧决定即使内容相同也不得顶替新序号。
- 要求 `validFromMs ≤ sinceMs ≤ atMs < expiresMs`。issue 记录于 90、有效期 [100,200)，点查 99、100、101、199、200、201 依次得 NOT_YET、MATCH、MATCH、MATCH、EXPIRED、EXPIRED。150 变更至 [160,220)，测旧序号、新件 159/160 及 [149,160] 跨界。另支 150 撤销，测 149/150/151、跨撤销及 sinceMs > atMs。新基准拒旧快照，完整旧三元组重放仅能得到当时的合成结果。

### C4　精确输出与多错优先级

`E1OwnerSealResult` 为只读判别联合，恰含 `{outcome,stage,reason,originals,owner,fixtureOnly:true,releaseAuthorized:false}`。每次返回独立纯数据。`originals` 为 `ReturnType<typeof compareE1Originals>` 的等值副本，保留 kind、仅 reject 时的 reason 及 materialOnly:true、jointVerified:false、releaseAuthorized:false。`owner` 为 `E1OwnerRecordResult` 的等值副本，保留 outcome、reason、fixtureOnly:true、releaseAuthorized:false。不得返回输入引用。两核分别求值，表中顺序只决定外层首因，不能丢掉另一核的结论。

| 顺序 | 条件 | outcome | stage | reason |
|---|---|---|---|---|
| 1 | owner 为 invalid 或 unknown | non-match | owner | 原 owner.reason |
| 2 | originals 为 reject | non-match | originals | 原 originals.reason |
| 3 | 多余实参、视图或缓冲附加自有属性、原件与快照共用缓冲、note 编码错误 | non-match | input | 依次 ARITY、VIEW_SHAPE、BUFFER_ALIAS、NOTE_ENCODING |
| 4 | 两核成功但 C2 桥接失败 | non-match | binding | 依次 TASK_ID、PLAN_VERSION、PACKAGE_SHA256、BOOK_SHA256 |
| 5 | 所有条件通过 | fixture-match | complete | MATCH |

- 逐码构造 owner 单错并深比。unknown 覆盖 TIME_UNKNOWN、ANCHOR_UNKNOWN、SNAPSHOT_UNREADABLE、STALE_ANCHOR、FUTURE_EVENT。invalid 覆盖 LIMIT、ENCODING、VERSION、FORMAT、AUTHORITY、CHAIN、INTERVAL、REVOKED、OBJECT、ORIGINALS、SUPERSEDED、OPERATION、SCOPE、WINDOW、NOT_YET、EXPIRED、CROSSED。旧核若返回 unknown/UNREADABLE 也必须保留，不强造内部异常。
- 原件三槽互用缓冲归 SNAPSHOT，指纹对象复用归 EXPECTED。附加属性指视图正常元素索引之外的属性及缓冲自有属性。捕获阶段不得读取其值。若旧核已有失败按表优先。额外约束即便两核匹配也能单独拒绝。唯一成功须精确取得 material-match 与 fixture-match/MATCH，并通过全部额外检查。拒绝码按 stage 区分，禁止把所有失败压成 FORMAT。
- 防御性兜底只用于无法安全完成的意外内部异常或不可能的返回形状，固定 `non-match/input/UNREADABLE` 和相同两布尔值。仅没有安全结果的对应槽可为 null，保留已经取得的合法结果。不得用兜底覆盖正常拒绝或伪造旧核结论。
- **已知 P2-01** 为 owner-record 已接受的原因顺序偏差，另案处理。本片以当前求值器实际结果为准，不改序、不依赖先修复、不吞掉原因。重放旧 C4 同事件多错及早事件 INTERVAL、晚事件 AUTHORITY 的组合，核对现行返回，另测过时锚与坏链并发。对照记录真实优先级，不能从理想表反推旧核结果。
- 用固定真值表独立构造至少 2 × 3 × 2 组。原件选合格或仅 note 指纹错，owner 选匹配、错 scope 或陈旧锚，桥接选包摘要一致或请求与末件共同指向异包。各轴只改目标因素，预先确定主因与两核输出，唯一全正格成功。逐格深比全部键值，并与两个旧函数直接调用交叉核对。另测原件错与撤销并发、多个桥接错、坏 note 编码配正确原始指纹、时间未知与坏锚并发。不得以被测函数生成期望。

### C5　施工与验收入口

1. 用 lead 已备的 Node 24 和只读依赖。先写测试、独立固定字节与期望，可加最小可加载无业务骨架。下方首行先取得真实行为断言 RED，记录失败用例、预期、实得、非零退出码、测试指纹及可重建的初态。模块缺失、环境错、语法错、恒假或静态扫描失败都不能充当 RED。
2. 再只实现新核心，同一测试、同一命令 GREEN 后再复跑。分别保留每次精确命令、退出码、计数和关键原始输出。C5 组独立从已知字节重算原件、前件和快照摘要，串联 issue、change、revoke、旧前缀与一致回滚。所有分组均须有命中，无跳过、无失败。新增测试只用 Node 内置能力和相关本地纯核。测试侧可只读隔离副本的 src 源码作静态检查，禁止对真实入口作运行探测。不得导入旧测试或实际原件。
3. 在施工根逐项运行，`SETUP_OID` 取 lead 派工记录中的完整 S。五件齐备后核文档、范围与回执。全仓 `npm test` 留给正式 gate，builder 禁跑。

```sh
node --test tests/e1-owner-seal.test.ts
node --test --test-name-pattern='^C1 ' tests/e1-owner-seal.test.ts
node --test --test-name-pattern='^C2 ' tests/e1-owner-seal.test.ts
node --test --test-name-pattern='^C3 ' tests/e1-owner-seal.test.ts
node --test --test-name-pattern='^C4 ' tests/e1-owner-seal.test.ts
node --test --test-name-pattern='^C5 ' tests/e1-owner-seal.test.ts
npm run typecheck
node --test tests/e1-owner-record.test.ts tests/e1-originals.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts
npm run docs:check
git rev-parse HEAD
git diff --check "${SETUP_OID:?}"
git diff --name-status --no-renames "${SETUP_OID:?}"
git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored
wc -c src/core/e1-owner-seal.ts tests/e1-owner-seal.test.ts docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md
shasum -a 256 src/core/e1-owner-seal.ts tests/e1-owner-seal.test.ts docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md
node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-OWNER-SEAL-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md --base="${SETUP_OID:?}" --json
```

4. `checks.txt` 按 C1–C5 记 S、工具版本、先红后绿及复跑、各命令与退出码、关键原始输出、真值表、独立摘要复算、失败修复和未验范围。核实解码后的静态导入闭包及调用点。合看 diff、未跟踪及忽略项与干净起点，逐件检查新增普通文件、非链接、无空白错误，HEAD 保持 S，无额外改删或隐藏输出。仅看 git diff 不足以核未跟踪文件。
5. `manifest.json` 列 task、完整 S、五件相对路径与用途、判据到 checks 段落的映射、三件文档对账、写集审计及未验项。收录核心、测试、最终 checks 的精确 bytes 和小写 sha256。回执另列 manifest 的 bytes 和 sha256。不得自引，任一上游变化重算下游。初检结果写入相应证据，定稿后复跑文档、范围、摘要与回执检查，最终五件原始数值及终检输出交 lead 在隔离会话外层固定，builder 不新增第六件。
6. GREEN、回归、类型、文档和最终核验均须 exit 0。check-return 须 `errors=0`。它从实际差异剔除回执自身，仅容 CR-12 对自列回执的 warning，照录级别、原文、路径与退出码交 lead 裁定，不得删项消警。意外警告、失败或实质漏验不得报通过。

## Document impact

- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json`
- `docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md`

S 后新增两份证据和 builder 回执，三件均在变更文件中逐行列明。docs/engineering/tasks/PF-E1-OWNER-SEAL-01.task.json 与 docs/engineering/tasks/任务书-PF-E1-OWNER-SEAL-01.md 由 lead 在 setup 固定，builder 只读。未接用户入口，无需更新既有文档。

DOC-01 要求上述三条具体路径均出现在回执的变更文件节。逐项与 S 后实际新增及 manifest 对账。

## Experience

### Search record

2026-12-21 15:22 CST，lead 在主仓隔离只读基线（ff31c83a8e69a689d739e1896d02de4778e3f699）完成三源只读 lookup，完整 stdout/stderr 与退出码见 ROOT/lead/logs/lesson-suggest-*.json/stderr，均 exit 0。主查 --role=builder --tag=原件 --include-kit --limit=10 --json：entries=[]；operator state=ok（账本共 7 条），project 该查询无命中，kit state=unavailable（通用经验目录不存在），未检索，不能写成三源均无匹配。补查 --tag=回执 命中 OP-006(operator)、L-002(project)；--tag=纯函数 命中 OP-001(operator)、L-001(project)、L-002(project)。两条命中选择性注入 OP-006、L-002；OP-001（外部共享状态与脱敏）和 L-001（跨入口共享判据）不适用于本片明确禁止 I/O、只新增一核心的任务，列入 rejected。lead 只在作者副本注入并更新经验状态，Astra 原件未改，无新增 accepted 经验，不写账本，不改变作者归属。

### Selected experience

- **OP-006（operator，命中标签“回执”）**：用 doc_impact.update、实际 S 后五件、逐行变更文件与 manifest 相互核对；包书属于 lead setup，不计入施工或仓外运行物。
- **L-002（project，命中标签“回执/纯函数”）**：采用 unknown 绝不匹配、fail-closed 与正反测试锁住会红/不会红；本片不改共享判据或 warning，不声称新核心已接入口。

### Rejected

- **OP-001（operator）**：外部共享状态与脱敏，本片明确禁 I/O，不适用。
- **L-001（project）**：跨入口复用同一判据，本片不接任何入口，不适用。

本次只读三源状态：operator ok（总账 7 条）；project 有命中；kit unavailable，未检索，不是无匹配。无新增经验，不写账本。

由 lead 在派单提示中提醒交回采用、未采用理由与新增情况；未来 builder 逐项写 adopted（ID、来源、做法、结果与证据）、not adopted（ID 与理由）、new（新增或明确无新增）。新增经验仅作提案，六字段使用下列格式，不增 GEN 文件、不写账本、不改 docs/kit。

- 触发信号: …
- 一句话结论: …
- 证据: …
- 适用范围: …
- 失效条件: …
- 复核日期: …

## 回执要求

未来 builder 仅在第五条路径写本人回执。front matter 含 title、doc_type、status、owner（builder）、last_verified（实际日期）、verified_against（完整 S）。完成仅报 `READY_FOR_REVIEW`，实质未验或受阻用 `DONE_WITH_UNVERIFIED` 或 `BLOCKED`，绝不自报 ACCEPTED。十个二级标题原样使用，无事项写“无”。

1. `## 一句话结果`　合成结论与停止点。
2. `## 变更文件`　每行反引号包一个实际相对路径，五件含回执，不列 setup。
3. `## 逐条判据结论`　逐条写 C1–C5 结论、证据与缺口。
4. `## 验证证据`　依次写“先红”“后绿”、命令、退出码、关键输出、复算、范围与文档对账。
5. `## 未验证`　列来源、权限、时间、协同回滚、真实撤销、入口、全量回归及独审等。
6. `## 自决记录`　决定、理由与影响。
7. `## 需要人工复核`　静态依赖、P2-01、信任边界与 CR-12 等裁定项。
8. `## 需要决定`　无则写“无”。有则每项依次列 `- needs: `、`- blocking: `、`- question: `、`- options: `、`- recommendation: `、`- consequence: ` 六行非空值。needs 仅 user、lead、astra，blocking 仅 true、false。
9. `## 经验系统交付检查`　逐项列 adopted / not adopted / new。
10. `## 本次发现`　每条使用上述六字段，无则写“无新增”。
