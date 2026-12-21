---
title: "PF-E1-OWNER-RECORD-01 · E1 负责人固定记录 v1 · 纯内存合成核验"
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
verified_against: 42f38c527f0478f63057d18f78b3bfbbf3ecdc44
authoring:
  seat: Astra
  output_ref: pf-e1-root-slice.LSxwx4/PF-E1-OWNER-RECORD-01/v2
  content_sha256: 0ae78d1db28ea9dee4523c75ee52caf7623a57fd4cca1c5ed5336ffa76220e9f
---

# PF-E1-OWNER-RECORD-01 · E1 负责人固定记录 v1 · 纯内存合成核验

**待 lead 审签。未签发、未派工。** 下列操作仅供后续获签 builder 执行。日期与 verified_against 只标作者观察点。

## 目标与角色

只新增一个可独立复用的纯函数核心，以合成快照和独立传入的核验依据判断负责人追加记录的结构、唯一绑定、有效期和撤销状态。所有结果固定 fixtureOnly:true、releaseAuthorized:false，仅供合成核验。

负责人独自维护私有固定渠道 `~/.project-flow/owner/`，只有负责人可签发、变更或撤销，lead 只读。包内自报、同源重算、lead 登记或模型输出均不能成为权威依据。本片不访问该位置。未来 loader 须另证固定来源、文件归属与权限、唯一原件、历史连续性、最新完整状态、独立时间和使用前撤销复核。摘要只核字节，临时留存不保证长期保管。

prepared 待 lead 审签，未签发、未派工。lead 签发前核 ID、三源经验、包书原件及联合摘要，固定实际 S、写集、授权时窗和撤销状态，显式指定单一执行席与隔离路径。交付后由 lead 只读复核、冻结候选并交外部 reviewer 独审。仅独审 ACCEPTED 且 lead 采纳后可进入正式流程，合入、gate/review 和经授权的 flow push 另行处理。

## 隔离与开工条件

- 专根 `/private/tmp/pf-e1-root-slice.LSxwx4`。只读样本 `/private/tmp/pf-e1-root-slice.LSxwx4/prep/repo`，M 为 `42f38c527f0478f63057d18f78b3bfbbf3ecdc44`，tree 为 `2da00fe0a6cf01f2e06b6b74aa317869ca4d7458`。作者稿在 `/private/tmp/pf-e1-root-slice.LSxwx4/astra-final/`。这些目录都不是施工副本。
- lead 另行给出独立施工副本、专用仓外日志目录、只读工具依赖和 setup 提交完整 OID（记作 S）。施工前核实路径隔离、唯一写者、授权及未撤销状态、包书原字节和联合摘要、HEAD 等于 S、干净起点及五件均不存在。不得用 M、浮动 HEAD 或猜测的路径替代 S 和派工记录。先读 S 中包书全文，再按 required_reading 核 SHA-256。
- `AGENTS.md`　角色、setup、交付与经验边界
- `skills/project-flow-builder/SKILL.md`　施工自检与回执，写集以本片五件为限
- `src/core/rules.ts`　回执规则 CR-01 至 CR-12 中适用项及 DOC-01
- `src/commands/check-return.ts`　实际差异和回执自身处理
- `src/core/e1-originals.ts`　只读核对既有边界和导出，禁止修改、导入或接线
- `src/core/e1-projection.ts`　只读核对既有边界和导出，禁止修改、导入或接线
- `src/core/e1-preflight.ts`　只读核对既有边界和导出，禁止修改、导入或接线

## 写集与禁区

相对施工副本仅准新增以下五个普通文件，禁止链接、改名、覆盖和额外产物。forbidden_paths 只列重点禁区，白名单外全部禁写。

1. `src/core/e1-owner-record.ts`
2. `tests/e1-owner-record.test.ts`
3. `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt`
4. `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/manifest.json`
5. `docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md`

- 不实现 loader、真实签发或记录写入、签名或加密、封本或摘要合成向量、正式验收及 brief、dispatch、run、managed 接线。不改变既有 E1 行为。
- GenUI 路由另案。C6/B4 继续 HOLD，既有 C3 无新任务授权，C5/E3/E4 暂缓。本包 C1–C5 仅为片内判据。
- 仅可在获签施工副本新增 allowed_paths 五个普通文件。禁止其它写入、既有文件修改、依赖安装、配置或工作流变更、暂存、提交、派工、代签、gate、合并和推送。临时输出只进获签仓外隔离日志目录。
- 不得访问真实 home、~/.project-flow/owner/、环境资料、凭据、真实项目或生产交易。无网络、探针、外部连接、额外付费或模型调用，起草和施工只用已授权执行器。所有样本人工合成。
- 发现冲突、越权、隔离或基线漂移、授权失效、时间触线、证据缺失即停报 lead。不得改旧测试或产品迁就结果，不绕静态检查、不伪造证据或新增维护债。

## 派单预算

单次隔离构建默认显式指定 Hydrogen-high，Helium-high 备用。25 分钟软限，进展可核才续 5 分钟，其后仅收尾。恢复、自检与回执全部计入 35 分钟硬停，切换不重置。 记录实际起止、恢复与续时依据。无依据到软限即停，授权更早到期从早。备用须由 lead 明确改派，禁止并发或自行切换、修改共享配置。交付要求为 `requireCommit=false`、`checkReturn=true`。

## Acceptance criteria

测试用例顶层名称以 `C1 ` 至 `C5 ` 加场景名开始。各筛选命令须实际执行对应断言。C1–C5 原始验证记录分段写入 checks.txt，C5 由 manifest.json 索引。施工顺序先读 C5 的 RED 要求。

### C1　接口和唯一字节表示

按任务书 C1 导出 evaluateE1OwnerRecord 与 v1 类型。只收有界、唯一编码的合成快照字节及独立请求、基准和时刻。验证精确键集、版本、字节、数量、标识、整数和整值摘要。缺项、错型、重复键含转义、歧义、未知字段或版本、坏编码、越界和假放行字段全部封闭。逐测上下界及相邻越界值。 验证命令为 node --test --test-name-pattern='^C1 ' tests/e1-owner-record.test.ts。

唯一运行时导出为同步纯函数 `evaluateE1OwnerRecord(snapshot: unknown, requestJson: unknown, anchorJson: unknown, atMs: unknown): E1OwnerRecordResult`。导出只读 TS 类型描述文档、事件判别联合、操作、请求、外部基准及返回值。四项均必传，不从记录或包补全。

| 输入 | v1 合同，花括号内依次为全部字段 |
| --- | --- |
| snapshot | 普通固定、非共享、未分离的 Uint8Array 可见区 1–262144 字节。先核上限，再一次复制可见区。仅用该副本解析和求摘要。文档为 `{version,events}`，events 为 1–128 项有序数组。 |
| requestJson | 原始字符串，1–4096 个 ASCII 字节。独立待核请求 `{version,projectId,taskId,planVersion,workSha256,originals,decisionSeq,operation,scope,sinceMs}`。 |
| anchorJson | 原始字符串，1–1024 个 ASCII 字节。独立当前基准 `{version,ownerId,authorityRef,asOfMs,lastSeq,snapshotSha256}`。禁止从待核包或快照生成兜底基准。 |
| atMs | 调用方明确传入的可信评估时刻，原始 number，和基准分开传入。 |

- 三份 JSON 均按所列键序紧凑编码为 UTF-8，限定可打印 ASCII 子集，version 为数值 1。只接受按合同重建后与输入逐字节相同的表示。禁止 BOM、非法 UTF-8、空白填充、尾换行、转义别名、重复键含嵌套、乱序、额外键（含原型键或授权标志）、缺键、错型、未知枚举与超深结构。容器深度至多 4 层（根算 1 层）。先作有界检查，不能只信 JSON.parse 的覆盖结果。
- 所有数字都是 0 至 9007199254740991 的安全整数，JSON 只用无前导零的十进制整数字面量，拒绝负零、小数、指数、舍入、隐式转换及溢出。时间为 Unix 毫秒，planVersion ≥ 1，seq、decisionSeq、lastSeq 均为 1–128。
- taskId 为 1–64 字符，整串匹配 `[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*`。projectId、ownerId、authorityRef、scope 各 1–64 字符，整串匹配 `[a-z][a-z0-9]*(?:-[a-z0-9]+)*`。scope 是一个精确范围标识，禁止路径、通配或前缀授权。所有 Sha256 字段恰为 64 个小写十六进制字符（前件首项 null 例外），不 trim、不截断、不折叠大小写。
- originals 为固定原件清单 `{packageSha256,bookSha256}`，分别绑定合成任务包和任务书原始字节。workSha256 绑定工作版本字节。只比较独立提供的完整摘要，不在此构建封本。operation 仅取字符串 `brief`、`dispatch`、`run`、`managed` 之一，只作标签，互不蕴含。

### C2　唯一决定链

按 C2 核独立 ownerId、authorityRef、项目、任务、版本、工作摘要、包书原件清单、操作和范围。逐条验证唯一 issue 及 change/revoke 的连续序号、严格时序、前件摘要、同一对象与终态。独立固定正例及单字段变异覆盖重放、断链、并发分叉、多解、错原件、撤销后更改。任一冲突使整份核验失败，禁止按最新记录猜选。 验证命令为 node --test --test-name-pattern='^C2 ' tests/e1-owner-record.test.ts。

每份合成文档只表示一个项目下一个任务的完整历史。每个事件的共同字段顺序为

```text
seq,kind,prevSha256,recordedMs,actor,ownerId,authorityRef,projectId,taskId,planVersion,workSha256,originals,operation,scope
```

1. actor 固定字符串 `owner`。每条 ownerId 和 authorityRef 都须与独立基准逐字相同，projectId 和 taskId 全链不变。kind 仅为 `issue`、`change`、`revoke`。前两者在共同字段后依次追加 validFromMs、expiresMs，满足 recordedMs ≤ validFromMs < expiresMs。revoke 只有共同字段。
2. 首件只能是 issue，seq=1、prevSha256=null。其后 seq 逐一加一，recordedMs 严格递增，prevSha256 为上一完整事件对象规范 UTF-8 字节的 SHA-256（含其前件字段，不含数组分隔符）。全链按给定顺序验证，禁止排序、跳过坏尾、去重或猜选分支。重签、多对象、并列时刻、悬空引用、重复序号和断链一律拒绝。
3. change 必须指向在 change.recordedMs 时尚未过期的直接前件，完整重述新决定，不继承省略项。记录时即替代旧决定，新决定未生效也不回退。revoke 表示撤回或撤销，须逐项复述直接前件从 actor 至 scope 的值，记录时即终止全链。其后追加任何事件均拒绝。v1 不支持复活或并存授权。

### C3　当前性与有效窗口

按 C3 用外部当前快照字节摘要、尾序号与评估时刻拒绝旧前缀和同长替换。只认当前决定的完整有效窗口 [validFromMs,expiresMs)，精确匹配操作、范围和决定序号。测前后 1 ms、过期、未来、撤销、跨界、变更失效与重新核验、缺证和同源重算局限。无宽限、无历史回退。 验证命令为 node --test --test-name-pattern='^C3 ' tests/e1-owner-record.test.ts。

- 独立基准须满足 asOfMs = atMs、lastSeq 等于实际尾序号、snapshotSha256 等于完整快照原字节 SHA-256。缺基准、时刻不明、基准过时、前缀被截或同长异文不能给出匹配。在基准一致且链合法时，任何 recordedMs > atMs 均使当前性未知，不能忽略未来撤销。
- 仅在整链通过且末件未撤销时对照请求。逐项比较 projectId、taskId、planVersion、workSha256、两份原件摘要、decisionSeq 与末件 seq、operation、scope。替代后即使内容相同也必须按新序号重新核验。
- 请求覆盖闭区间 [sinceMs, atMs]。须满足 validFromMs ≤ sinceMs ≤ atMs < expiresMs，且全程由同一当前决定覆盖。生效点可取，失效点不可取，撤销点本身及以后拒绝，跨替代或撤销不拆段拼接。不得缓存先前匹配。
- 独立例表以 issue 记录于 90、有效期 [100,200) 为基准。点查令 sinceMs=atMs，99、100、101、199、200、201 依次期望未生效、匹配、匹配、匹配、过期、过期。分支一在 150 追加 change，有效期 [160,220)，150 拒旧、159 新件未生效、160 新件可匹配，区间 [149,160] 拒绝。分支二在 150 追加 revoke，149 用当时完整基准可匹配，150 和 151 拒绝，区间 [149,151] 拒绝。把旧快照交给新基准、旧基准交给新时刻也必须封闭。

### C4　结果和失败优先级

按 C4 逐例断言完整 Result、原因优先级及固定 fixtureOnly:true、releaseAuthorized:false。区分合成匹配、确认无效、未知。坏输入不得抛出、执行用户钩子或泄露值、路径、栈。复跑、突变与静态检查证实零 I/O、无外部状态、无输入修改、无入口引用，任何匹配都不证明身份、时间、来源或不存在撤销。 验证命令为 node --test --test-name-pattern='^C4 ' tests/e1-owner-record.test.ts。

仅返回 `{outcome,reason,fixtureOnly:true,releaseAuthorized:false}`。reason 即安全定位，不输出自由文本、动态定位数据、输入、原始异常或路径。按下表从上到下判定，同一行按列出顺序取首个适用码。格式先于语义，遍历按数组顺序。对未知事件形状不推测含义。

| 条件 | outcome | reason |
| --- | --- | --- |
| atMs 缺失或不合法，独立基准缺失或格式不合法 | unknown | TIME_UNKNOWN、ANCHOR_UNKNOWN |
| 快照不可安全取样（含代理、共享、可伸缩、分离、非字节视图） | unknown | SNAPSHOT_UNREADABLE |
| 快照或请求长度、深度、数组数量或数值越界，编码非法，未知版本，其余结构或词法错误 | invalid | LIMIT、ENCODING、VERSION、FORMAT |
| 基准时刻、尾序号或快照整值摘要不一致 | unknown | STALE_ANCHOR |
| 决定者或权限依据不符，前件、事件顺序或状态转移非法，有效期定义错误 | invalid | AUTHORITY、CHAIN、INTERVAL |
| 可见未来事件 | unknown | FUTURE_EVENT |
| 末件已撤销，或请求的对象、原件、决定序号、操作、范围不符 | invalid | REVOKED、OBJECT、ORIGINALS、SUPERSEDED、OPERATION、SCOPE |
| sinceMs > atMs、atMs 未到生效点、已达失效点、起点早于当前生效点 | invalid | WINDOW、NOT_YET、EXPIRED、CROSSED |
| 全部成立 | fixture-match | MATCH |

对象含项目、任务、计划版本和工作摘要。请求非原始字符串归 FORMAT。actor 非 owner 归 AUTHORITY（缺键或错型归 FORMAT），链内项目或任务漂移归 CHAIN。标识、摘要、枚举、负零及非整数词法错误归 FORMAT。非 ASCII 或 BOM 归 ENCODING。版本字段缺失或错型归 FORMAT，未知整数版本归 VERSION。单一原因用例须独立构造与变异相符的其余链字段和基准，保留目标错误，另测多错优先级。无法安全完成核验的意外异常统一返回 unknown / UNREADABLE。未知与确认无效都无资格。MATCH 仅表示给定条件下的合成匹配，不能断言“已证明不存在撤销”。若历史、基准和时间一并回滚，纯函数无法辨别。用相同旧三者重放演示这一局限，即使 MATCH 也绝无真实授权。

核心只用内存运算及必要的 Node 内置纯能力（如 SHA-256）。禁止访问 fs、home、env、进程、网络、墙钟、随机数、日志和可变跨调用状态，不导入旧 E1 或入口，不通过转义、动态导入等规避检查。不得执行输入 getter、代理陷阱、迭代器、toJSON 或类型转换钩子。测试原始视图前后字节不变、偏移视图只取可见区、调用后篡改不影响既有结果、下一次重验能见变化、重复输入深相等。覆盖循环对象、抛错钩子、已撤代理及带伪敏感标记的坏值，核输出无回显。

### C5　验证与证据

按 C5 先保存有效断言 RED，再以同一命令 GREEN 并复跑。Node 内置测试覆盖 C1–C5，独立重算摘要、重放向量并核信任边界。typecheck、定向、三项 E1 回归、docs:check、针对实际 setup S 的 check-return 必须实跑。核五件新增、doc_impact、原始证据、manifest 字节与 SHA-256 及十节回执，缺证不得报通过。 验证命令为 node --test --test-name-pattern='^C5 ' tests/e1-owner-record.test.ts。

1. **先 RED。** 先写合成测试和独立固定期望。必要时只加最小可加载的无业务骨架。首次运行下方全文件命令，须有真实行为断言失败并记录预期、实得、用例、非零退出码和原始输出。模块缺失、语法错、环境错或人为恒假均不算 RED。保留当时测试字节摘要、可重建初态和失败记录。
2. **再 GREEN。** 只在新核心实现，原红例与期望保持不变。用相同命令全绿并再跑一次。C5 另用独立构造的合成原件、已知字节和独立计算的摘要串联追加、重放、撤销与全量回滚，逐步断言结果和两个常量。不得调用被测实现生成预期。测试使用 Node 内置 test、严格断言及所需内置能力，不读外部夹具。逐项测字节上限及相邻值，长度门以内的非合法文档仍须拒绝。检查源码导入和调用点，证明无真实读取、接线及外部副作用。继承问题原样披露。
3. **实跑检查。** 以下为后续施工副本根目录的命令，使用已备 Node 24 和只读依赖。首行按上两步重复执行。各分组不得零匹配、跳过或只运行部分用例。分组、类型检查及相关回归须成功。文档检查在五件齐备后执行并在最终版复跑。

```sh
node --test tests/e1-owner-record.test.ts
node --test --test-name-pattern='^C1 ' tests/e1-owner-record.test.ts
node --test --test-name-pattern='^C2 ' tests/e1-owner-record.test.ts
node --test --test-name-pattern='^C3 ' tests/e1-owner-record.test.ts
node --test --test-name-pattern='^C4 ' tests/e1-owner-record.test.ts
node --test --test-name-pattern='^C5 ' tests/e1-owner-record.test.ts
npm run typecheck
node --test tests/e1-originals.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts
npm run docs:check
```

4. **证据与复算。** checks.txt 分阶段记录 S、工具版本、实际命令、测试名称与计数、退出码、原始红绿输出、失败与修复、边界向量和独立复算过程。先备齐五件再记首次文档检查。manifest.json 记 task、完整 S、C1–C5 对应检查段、五件相对路径与用途、doc_impact 两项及未验范围。按下列命令对核心、测试、checks.txt 三件逐一复算 bytes 和小写 sha256。manifest 自身和回执只列路径，回执另记 manifest 字节和摘要。上游改动要重算下游。最终核验输出只留获签隔离日志目录，交 lead 单独固定五件摘要，避免循环自引。
5. **核差异与回执。** SETUP_OID 必须是派工记录中的实际完整 S。HEAD 保持 S。合看 diff、未跟踪与忽略项并核普通文件及空白错误，确认仅五件新增、无改删和隐藏输出。回执写齐再终检，首次结果写入回执后复跑最终版。

```sh
wc -c src/core/e1-owner-record.ts tests/e1-owner-record.test.ts docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt docs/engineering/evidence/PF-E1-OWNER-RECORD-01/manifest.json
shasum -a 256 src/core/e1-owner-record.ts tests/e1-owner-record.test.ts docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt docs/engineering/evidence/PF-E1-OWNER-RECORD-01/manifest.json
git rev-parse HEAD
git diff --check "${SETUP_OID:?}"
git diff --name-status --no-renames "${SETUP_OID:?}"
git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored
node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-OWNER-RECORD-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md --base="${SETUP_OID:?}" --json
```

check-return 会从实际变更集剔除回执自身。若仅出现 CR-12 回执自列提醒，照录路径、原文、级别与退出码，交 lead 裁定，禁止删项消警。DOC-01 只核声明和回执，不能代替实际差异。非零、意外警告、漏验或无法复算均保留并报 lead，未解决不得报通过。独审在另一个副本复算并自造反例。

## Document impact

- `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt`
- `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/manifest.json`

仅新增两份证据文档并在回执逐项对账。docs/engineering/tasks/PF-E1-OWNER-RECORD-01.task.json 与 docs/engineering/tasks/任务书-PF-E1-OWNER-RECORD-01.md 属 lead 的 setup，施工时只读且不计入 S 后变更。回执自身另列。纯内存核心未接入口，既有用户文档与配置无需更新。

## Experience

### Search record

2026-12-21 07:53–07:57 CST，lead 在只读隔离样本 ROOT/prep/repo（M=42f38c527f0478f63057d18f78b3bfbbf3ecdc44）完成两次三源只读 lookup，stdout、stderr 与退出码保存在 ROOT/lead/logs/，两次 exit 0。主查命令 node src/cli.ts lesson suggest --role=builder --tag=回执 --include-kit --limit=10 --json，JSON sha256 2183ec97da751d44a24699da884b7a4ced73aebdaa7f742ba2be36f89c9840c1；operator ok 共7条，命中 OP-006；project 命中 L-002；kit state=unavailable（指定目录不存在），未检索，不能记作无匹配。补查 --tag=纯函数 的 JSON sha256 05b9a636335d694cea7c23671f3317cf14de5ddc1bbeccc68196f34e007e6051，命中 OP-001、L-001、L-002，其中 OP-001 与 L-001 因本片禁止任何外部共享状态且不接入口而拒绝。选 OP-006 约束 doc_impact、实际新增、回执和 manifest 对账；选 L-002 约束 unknown 分支、正反例和判据统一。lead 仅在作者副本注入，Astra 原件未改；无新增经验，不写账本，不改变作者归属。

### Selected experience

- **OP-006（operator，命中标签“回执”）**：把 `doc_impact.update` 两项、实际 S 后新增、回执逐行路径和 manifest 对账，防止漏列、虚报或把 setup 算作施工。
- **L-002（project，命中标签“回执”）**：按 unknown、invalid、fixture-match 区分，用正反例锁住会红与不会红；本片不接多入口，也不改变 warning。

### Rejected

- OP-001：补查命中；针对外部共享状态，本片明确禁止外部状态与 I/O，不适用。
- L-001：补查命中；针对跨入口一致性，本片不接入口，不适用。

由 lead 在派单提示中提醒交回采用、未采用理由与新增情况。

builder 按签发版逐条交回 adopted（ID、来源、做法、结果与证据）、not adopted（ID 与理由）、new（新增或明确无新增）。新增经验在“本次发现”中逐条使用下列六行，值均非空，不用编号。通用经验只给去项目化提案，交 lead 另行处理，不增 GEN 文件、不写账本、不改 docs/kit。

```text
- 触发信号: …
- 一句话结论: …
- 证据: …
- 适用范围: …
- 失效条件: …
- 复核日期: …
```

## 回执要求

未来 builder 在 `docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md` 写本人回执。front matter 必填 title、doc_type、status、owner（builder）、last_verified（实际日期）、verified_against（完整 S）。仅用 READY_FOR_REVIEW、DONE_WITH_UNVERIFIED 或 BLOCKED，有实质未验用后两者。以下十个二级标题原样使用，空项按约定写“无”。

1. `## 一句话结果`　合成结论与停止点。
2. `## 变更文件`　每行反引号包一个实际相对路径，列齐五件含回执，不列 setup。
3. `## 逐条判据结论`　C1 至 C5 各列结论、证据定位与缺口。
4. `## 验证证据`　依次写“先红”“后绿”、命令、退出码、复算、差异、文档对账和终检警告。
5. `## 未验证`　如实列真实来源、权限、时间、撤销完整性、入口、全量回归及独审等未验项。
6. `## 自决记录`　逐项写决定、理由和影响。
7. `## 需要人工复核`　列需裁决的警告、信任边界及独审事项。
8. `## 需要决定`　按下节格式记录。
9. `## 经验系统交付检查`　逐项交回 adopted / not adopted / new。
10. `## 本次发现`　逐条六字段，无则写“无新增”。

## 需要决定

当前由 lead 完成三源检索、审签及隔离安排。未来回执没有决定项写“无”。有则每项依次提供 `- needs: `、`- blocking: `、`- question: `、`- options: `、`- recommendation: `、`- consequence: ` 六行非空值，needs 限 user、lead、astra，blocking 限 true、false。builder 不自签、不代审。
