---
title: "PF-C2-EVIDENCE-SINK-01 · PF 侧完成观察的本地持久证据接收器"
doc_type: task
status: PREPARED
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
plan_version: 1
verified_against: 14de2fe92abf77c6541bb01d6cf2d0239b2ebd21
authoring:
  seat: Astra
  output_ref: 01a28f5a-1619-7da2-856d-c786a171a3ed/PF-C2-EVIDENCE-SINK-01/v1
  content_sha256: 490ab5cc23d08332ba7f20e7d7514269f9f64436ab28f7b80330f7b7e73d49e5
---

# PF-C2-EVIDENCE-SINK-01 · PF 侧完成观察的本地持久证据接收器

**未签发草案，禁止据此开工。** 本片只交付一个未接线的 PF 核心模块及其离线验证。`prepared` 表示起草就绪，`read_only=false` 描述未来 builder。作者声明只标识本版规划包，`verified_against` 指向只读输入 I。lead 审核，L3 独审另席承担。

## 1. 固定输入与前置

- **I** 为 `/private/tmp/pf-c2-evidence.ve8Mmy/repo` 的 `14de2fe92abf77c6541bb01d6cf2d0239b2ebd21`，tree `fb4e69fd5217d1baa8363a85a62f5e2178fe34b4`。隔离输入已含获接收的 PF-C2-LOCAL-LEDGER-01、PF-C2-OFFLINE-PORT-01 及 E1 预检，主线未合入。仅按固定对象取材。旧账本负责角色会话状态，本片日志无权触发任何状态迁移。
- **首次写入前**，lead 核对 `planning_source.inputs` 各原件 SHA-256、作者引用、规划摘要、包书实际原始指纹及本版限制。仅获权 lead 可在新建的独立隔离交付副本中以 I 为唯一父，原字节新增本版包书两件得到 setup S。不得重生成、改稿、带入 AUTHOR-NOTE 或借用其他 setup。
- **另行授权**在 S 形成后从仓外绑定 id、版本、原件、I/S 完整 OID、目标路径和分支、尝试、执行者、写集、单写权限、有效时窗及撤销状态。确认独审席独立。builder 核对 I→S 仅两项新增、交付与验证副本起点均为实得 S、工作区干净、忽略项可解释，方可按授权施工。提交另需明确许可。不得把原基线、main、真实项目或共享工作树当副本。
- **环境**使用独立预置的 Node 24 和依赖，离线、本机、无真实凭据。交付副本只放交付物。验证副本从 S 独立建立，只同步受测实现和测试的原字节，隔离 HOME、FLOW_HOME、临时根、缓存和 Git 配置。每例只用自己在临时根下创建的私有目录及合成数据，结束清理自己的夹具。隔离条件不成立即停报，不安装工具或改共享配置。

## 2. 合同、非目标与停止点

冻结 `adapter.patch` 中的观察器在消费到符合条件的 finish 时调用 `sink(record)`。它在本地核对请求模型字面量及会话一致性，用 SHA-256 依次处理 UTF-8 域前缀 `dsh-c2-session-v1\0`（末尾一个 NUL）与会话字符串，输出小写 hex。该来源说明仅用于界定信任边界。接收器只验形状，不收原会话、不重算摘要。摘要可关联，同值不证明同一原生会话归属，也不构成匿名化。

```ts
type CompletionEvidence = Readonly<{
  requestModel: 'deepseek-v4-flash'
  nativeSessionDigest: string
  completionStatus: 'validated-stream-terminal'
}>
type CompletionEvidenceSink = (record: CompletionEvidence) => void | Promise<void>
```

草稿用 `void Promise.resolve(sink(record)).catch(…)`，外层捕获同步异常，不等待、不重试。**本片只取同步 void 分支。** 同步写与 fsync 可能阻塞调用线程。草稿注释要求未来接入非阻塞，结构可赋值不能证明满足延迟、取消或故障可见性要求。不得直接挂入适配器。未来须另审有界交接、背压、退出排空、失败通报、授权窗口及同次尝试绑定。本片不建队列或后台任务。

只记录“受信调用方交来一条完成观察”。不重验流、模型服务或原会话，不证明业务成功、实际服务模型、账单、次数、租约或交付。缺行不能推出没有完成，见到完整行也不能推出调用成功返回。既有合成报告的 27/27 仅为历史材料。

**到本地日志即停。** 不接 DSH、PF 执行路径、角色、恢复端口、E1、CLI、MCP 或 plugin，不改安装或启用 C2。一次离线打包及一次容器试验权限均已用完。禁止重打包、Docker、加载或改动 bundle、复跑传输实验、联网、真实模型、真实会话、生产及交易。两段真实原生会话、实际请求字面量、独立配置、预算与窗口、服务端证明、完整交付链及正式 C2 验收另批。不得称 C2 已接通。

## 3. 写集与必读材料

未来 builder 仅可新增下列五个普通文件。前四件是实现、测试和独审所需脱敏证据，最后一件是回执。

- `src/core/completion-evidence-sink.ts`
- `tests/completion-evidence-sink.test.ts`
- `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/matrix.md`
- `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/verification.md`
- `docs/engineering/tasks/交付-PF-C2-EVIDENCE-SINK-01.md`

仓内全量禁止声明以包内 `forbidden_paths` 为准。所有既有文件、本次包书、旧证据目录、各账本及索引、`.flow.json`、`models.json`、`gate.json`、HANDOFF、AGENTS、README、DESIGN、docs/kit、模板、审计、配置、依赖、脚本、旧模块和旧测试均禁改。禁止借链接转写或借临时文件扩写集。`main` 的禁令同时约束分支操作，路径匹配不能保护分支。模块运行时的专用日志只在测试自建临时目录出现，不入仓。`doc_impact.note` 说明现有命令、配置、公开行为均无变化，本片不改既有文档。

**逐件必读**，路径以包内 `required_reading` 为准。须先核对本版包书，再按下列分组取材。

- `AGENTS.md`、`docs/kit/08-角色卡/builder.md`、`docs/kit/00-核心规范/` 下的 `任务状态与完成定义.md`、`回执与证据规范.md`、`工程质量与风险分级.md`，及 `docs/kit/01-模板/交付记录.md`。重点看 R1–R6、先红后绿、独审与经验规则。
- `docs/DESIGN.md` 第 4 节分层、`docs/engineering/plans/PF-FIXED-LAYOUT.md` 的未启用边界及同目录 `57-PF合同冻结与门禁证据链.md` 的执行与恢复约束。沿用本基线已有本地账本的独立模块方式，校验和编码保持纯函数，文件 I/O 只在显式工厂及其回调内。若评审要求所有 core 严禁 I/O，停报重定范围，不自行新增 commands 层。
- `docs/engineering/tasks/交付-PF-C2-LOCAL-LEDGER-01.md`、`交付-PF-C2-OFFLINE-PORT-01.md`，`src/core/` 下 `role-session.ts`、`role-session-ledger.ts`、`role-session-resume-port.ts`，`tests/` 下 `role-session-ledger.test.ts`、`role-session-resume-port.test.ts`。只核边界，禁止复用其日志或注入完成事件。
- `src/core/glob.ts`、`src/core/rules.ts`、`src/commands/check-return.ts`、`package.json`、`tsconfig.json`、`.nvmrc`。以当前规则核对路径、回执及离线命令。
- 以下五件外部材料只读文本。以补丁为结构依据，以运行报告核对已经用完的授权，方案中历史命令一律不得执行。

- `/private/tmp/pf-c2-adapter-session-bound.ci5a_v00/review/adapter.patch`
- `/private/tmp/pf-c2-adapter-session-bound.ci5a_v00/review/READOUT.md`
- `/private/tmp/pf-c2-rc5-static-bundle.acyx9c3r/READOUT.md`
- `/private/tmp/pf-c2-synthetic-plan.LqG6gW/READOUT.md`
- `/private/tmp/pf-c2-synthetic-plan.LqG6gW/RUN-REPORT.md`

## 4. 逐条验收判据

C1 至 C6 的每个用例在 `matrix.md` 记刺激、预期、实测、测试名、证据定位与边界。C7 的命令和差异记 `verification.md`。禁止把计划或旧回执抄成结果。

### C1　关态与签名

唯一运行时入口为 `createCompletionEvidenceSink(directory: string)`，返回 `(record: CompletionEvidence) => void`。可导出上述类型。测试以独立手写的冻结签名直接接收工厂结果，禁止用强转把赋值做成通过。无默认路径、隐式单例、环境变量解锁、自动注册、配置读取或 CLI/MCP/plugin 参数。动态首次导入前设置可校准的 I/O 哨兵，核对模块顶层无业务文件读写、无目录探测、无其他动作，排除加载器自身读源码。以导入闭包和旧入口无引用交叉核查。

### C2　三字段与零写入拒绝

只接受当前域 `Object.prototype` 直接作原型的普通记录，允许冻结和不同键序。先排除代理（含已撤销代理），再查全部自有键及属性描述符，只取三个可枚举数据属性的原始值。禁止读取 getter、执行代理陷阱、转换、展开、拷贝或直接序列化来参。仅用已验证的原始字符串重建白名单记录。模型和状态必须逐字符相等，摘要严格占 64 个 ASCII 字符且每个都属于 `[0-9a-f]`，无 trim、大小写转换或容错。

| 反例组 | 最少覆盖 |
|---|---|
| 形状 | 逐个缺键、继承键、额外 rawSession、额外不可枚举键或 Symbol、必需键不可枚举、必需或额外键 getter、toJSON、代理、数组、类实例、空原型对象、null、原始值 |
| 类型与字面量 | 每字段非字符串、装箱字符串、近似模型名、错状态、大小写、前后空白、空串、63/65 位、大写 A–F、非十六进制、尾 LF 和非 ASCII |
| 观察方法 | 各例在空目录和已有合法日志上分别同步抛错。比较前后目录清单及完整原始字节，空目录无新文件，既有文件不增不改。写调用和钩子计数均为零，异常不含哨兵值。另用有效记录校准观察手段。 |

### C3　固定目录与文件

限定可信本地文件系统、当前用户拥有的独占私有目录和外部串行单写者。要求具备可核 uid、模式、设备与 inode、拒绝跟随链接及文件同步能力。只报告实测平台。显式传入已存在的规范绝对路径，拒绝空值、相对、非字符串、NUL、路径别名、点段、符号链接链、缺失或模式非 0700 的目录。无自动建目录、改权限或回退。工厂可检查并绑定目录和已有目标身份，日志缺失时延迟到首个合法记录才独占创建。

唯一文件为其直属 `completion-evidence.jsonl`。新增用独占创建、0600，既有文件不截断。使用 append 和 no-follow，打开前拒绝链接、目录、非普通文件、多硬链接、属主或模式不符，打开后用文件描述符复核身份与属性再写。每次追加前重核目录和目标，拒绝可见的目录替换、目标替换或消失、未预期出现及已知长度漂移。测试在两次调用间替换目录、替换为另一普通文件、改成指向临时外部哨兵的链接、创建硬链接、放宽模式。断言拒绝、原件与替身字节均不变。权限用例先设置并读回真实模式，避免 umask 造成假反例。

空文件可用。非空文件在写前核长度为固定行长的整数倍，最后一个完整行按 C4 规范逐字节复核，短读、断尾、缺 LF、同长错字段或乱码均停写，不修复、不跳过、不截断。仅做尾部检查，不认证更早行。无需公开读取 API，测试直接读自建夹具。身份检查只覆盖检查时可见的变化，无法消除检查与使用间竞态、同 inode 原位篡改或同权限对手。无跨进程锁、并发顺序或防篡改承诺。无法维持可信父路径和独占写入时不得启用。

### C4　同步成功与重复保留

固定键序 `requestModel`、`nativeSessionDigest`、`completionStatus`，UTF-8 紧凑 JSON，无 BOM，每条只加一个 LF。下例展示一条合成记录，末尾 LF 属于记录。

```json
{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","completionStatus":"validated-stream-terminal"}
```

完整行先编码成一个 Buffer，对同一追加文件描述符仅调用一次 `writeSync`，核实返回字节数等于整行长度，再 `fsyncSync`，最后成功 `closeSync` 才同步返回 `undefined`。直接调用，不 await，返回时立刻读回。以独立拼出的期望 Buffer 核字节、长度和 LF。用真实文件及保留真实行为的测试侧观察核顺序和次数。输入 A、A、B，顺序停用旧实例再重开写 A，结果须为 A、A、B、A。没有 turn 或 attempt 唯一键，禁止按摘要、整行或会话去重。

### C5　故障与持久性边界

| 触发点 | 必查结果 |
|---|---|
| 打开、身份或尾部检查失败 | 同步抛出受控错误，未发起追加，已获描述符走关闭路径。创建阶段故障可能留下空文件，须明确记录。 |
| 写抛错、返回 0 或仅写前缀 | 同步失败，无第二次写、无补齐、无成功返回。用真实前缀模拟短写并核残留，另建实例面对坏尾仍拒绝。 |
| 整行写完后 fsync 抛错、关闭报错 | 分别注入。即使整行可见仍抛错，不回滚、删除或重试。关闭仅尝试一次，失败后资源状态可能未知。 |
| 故障后再调 | 同一实例经历存储故障后停止写入，下一条合法记录也失败。不得自行重开恢复、换文件、补记或推导成功。由人工核对现场后再决定。 |

新增测试可在进程内短暂替换受控文件操作，串行执行、限定目标、始终复原，用对照证明故障确实触发，不把注入参数、调试开关或日志器加到产品合同。记录调用序列、同步抛错、关闭尝试次数、文件实际残留及不确定项。**零字节保证适用于记录校验拒绝。** I/O 错可能已写部分或全部字节。实例停写不跨重启传递，现有完整行无法反推上次 fsync 结果。成功只说明本机文件同步调用及关闭已成功返回，不承诺目录项已同步、断电恢复、跨平台原子性、恰好一次或延迟上界。

### C6　数据与副作用

实现和新增测试仅用 Node 内置能力及被测模块。无网络、真实模型、子进程、遥测、定时器、环境解锁、控制台或流程状态写入。禁止原始会话、请求体、响应、prompt、key、时钟、服务端元数据、额外标识或新敏感数据进入记录、错误和证据。负例只用固定假哨兵。错误不给原值、底层路径、原始 cause 或堆栈输出。摘要也按可关联数据限制访问。

比较专用目录、同级和外部自建哨兵前后清单、模式与字节，校准写入计数后核对只有固定日志发生预期变化。结合导入图、旧入口无引用及整树差异核查。不把静态检索或哨兵覆盖外推成系统调用证明。此限制约束产品与新增用例，验证工具及旧回归自身的进程由隔离环境管理，不得借此启动 DSH 或外部请求。

### C7　可复核交付

按下一节留下可复算的先红后绿记录、受测字节和隔离范围，提交物恰为第 3 节五件。依据实际 S 核对差异及回执。独审和最终核验未完成时，在回执中逐项列待核。builder 不代填独审、gate、验收或签发。

## 5. 施工顺序与验证命令

以下均供未来获权执行者使用。签发、目标或隔离未核实前停在只读核对。全程不得使用真实项目、原副本或网络。

1. 在两个副本核对 `git rev-parse HEAD`、`git rev-parse HEAD^`、`git diff --name-status --no-renames HEAD^ HEAD` 及 `git status --porcelain=v1 --untracked-files=all --ignored`，对照仓外记录逐项核实 S、I、两件包书及其原始指纹。查 `node --version` 和已预置工具版本。确认五个目标均未占用。
2. 先编写定向测试，并在只有新增测试的验证副本运行下列第一条，保存预期红因、退出码与关键输出。模块缺失红只证明入口缺失。另用最小未完成实现记录至少一个真实行为断言先红，例如重复被丢弃或坏输入未抛错。语法、环境或依赖错误不能充当行为红。
3. 完成最小实现并逐步转绿。验证副本只同步本次实现与测试，核两份文件与交付侧逐字节相同。按序执行下列命令。依赖和全套旧检查必须能在隔离副本、临时自建环境内离线执行。若需越界、联网或动用真实配置，先停报，不绕过或宣称通过。

```sh
node --test tests/completion-evidence-sink.test.ts
(umask 077 && node --test tests/completion-evidence-sink.test.ts)
node --test tests/role-session.test.ts tests/role-session-ledger.test.ts tests/role-session-resume-port.test.ts
npm run typecheck
npm run docs:check
npm run check
```

4. 核对每次退出码、关键输出、平台与文件系统、Node 版本、测试总数及通过、失败、取消、跳过、待办。必测缺失或非绿均列为阻塞。保存首红、所有失败和修正依据。`matrix.md` 给出 C1–C6 逐例对照和验证限度，`verification.md` 给出命令实录、C7、受测两件的长度及原始 SHA-256、与交付副本的比对、旧入口检索范围与结果。测试日志仅摘录必要脱敏事实，不提交运行日志、数据库或真实标识。
5. 另获本地提交授权后才可形成单父链。D 以 S 为父仅新增前四件，复核 D 与受测字节后写回执。F 以 D 为父只增回执。未经授权不得自动提交或推送。无 D 时仓外报阻塞，不造 `verified_against`。不在包书或 D 预写后继对象，不在回执填写 F、自身 OID、事后终检或独审结果。
6. 在 F 上，由获权复核者从仓外独立核对 `PF_C2_BASE` 是本次 S 的完整 OID，非空检查不能代替核对。禁止用 I、浮动 HEAD、分支名或旧 setup 代替。在隔离交付副本执行以下终检，结果另留仓外。

```sh
git diff --check "${PF_C2_BASE:?}"
git diff --name-status --no-renames "${PF_C2_BASE:?}"
git status --porcelain=v1 --untracked-files=all --ignored
node src/cli.ts check-return --task=docs/engineering/tasks/PF-C2-EVIDENCE-SINK-01.task.json --receipt=docs/engineering/tasks/交付-PF-C2-EVIDENCE-SINK-01.md --base="${PF_C2_BASE:?}" --json
```

要求 S→F 恰五个 A、包书不变、逐提交父链和白名单相符、交付树干净、忽略项可解释。核对四件及回执实际字节，终检 exit 0、ok 为 true、错误和警告均为零，另查 stderr。lead 记录实际 F、tree、回执 blob 和原始指纹、终检结果。若失败，保留原版，禁止改写历史或补造结论。独立审计席自行从固定对象复算和复演，材料不写进本片目录。

## 6. 十节回执与经验

回执沿用本仓前片格式。前言填 `title`、`doc_type: delivery_receipt`、`status`、`owner`、`last_verified`、`verified_against`。owner 填实际 builder，须与 lead 和独审人不同。版本只填受测且复核过的实际 D 完整 OID，状态限 `READY_FOR_REVIEW` 或 `BLOCKED`。正文恰按下列十个二级标题书写，建议放在“需要决定”的 recommendation。

| 标题 | 必填事实 |
|---|---|
| `## 一句话结果` | 写明本地三字段日志的交付范围、关态和实际限制。 |
| `## 变更文件` | 每行一个反引号包住的仓相对精确路径，列 D 的四件。CR-12 排除回执自身。 |
| `## 逐条判据结论` | C1 至 C7 各列结论、证据位置、限制及待外核项。 |
| `## 验证证据` | 首红、转绿、命令、退出码、关键输出、重现方法、四件长度和原始 SHA-256。 |
| `## 未验证` | 分清必测缺口和范围外事项，列清 I/O 不确定性、并发与断电、接线和真实 C2 等。 |
| `## 自决记录` | 每行一项，写选择、理由、影响。无则写“无”。 |
| `## 需要人工复核` | 单写与路径信任、故障残留、同步阻塞、敏感性、终检和独审待核事实。 |
| `## 经验系统交付检查` | 检索状态、采用、未采用及理由、新增、失败尝试、自动化固化和入账状态。 |
| `## 本次发现` | 新发现逐条按下列六字段填。确无新增时只写“无新增”。 |
| `## 需要决定` | 无则写“无”。有则每项逐行写 `- needs: lead`（或 user、astra）、`- blocking: true`（或 false）、`- question: …`、`- options: …`、`- recommendation: …`、`- consequence: …`。 |

**适用经验（Experience）**　lead 三源查询合并 `entries=[]`。operator 的 `state=ok`、`entries=7` 表示库中有七条，project 无候选。kit 为 `unavailable`，目录不存在，未检索。候选、拒绝和新增列表均空，未注入候选。不得将 kit 写作无命中，或虚构采用、编号、入账与晋升。

新增可复用的试验设计即使尚未入账，也须在“本次发现”逐条写以下六行，每值非空。仅设计时明确标注“设计，未执行、未入账”，证据指向设计位置，不能推断试验结果。已有实测时给出对应断言与局限。不要提交占位文案。

```text
- 触发信号: <具体条件>
- 一句话结论: <可复核发现或待验设计>
- 证据: <文件位置、命令或设计依据>
- 适用范围: <前提与平台>
- 失效条件: <何时需重新验证>
- 复核日期: <实际安排日期>
```

通用候选若需另建 GEN 文件，停报 lead 另行处理。不得扩大白名单、自记账、自晋升或改 kit。

## 7. 退回与后续决定

遇授权失效、输入漂移、占用或越界、R1–R6 命中、需新增真实数据、改变 rc.5 合同、启用执行路径或突破隔离，停在相关动作前，保留事实报 lead。无迁移、无共享状态变更，撤回只需隔离本次候选，保留原始证据和失败记录。不得清理旧账本或主线文件。

lead 复核本地保证是否成立并安排独审。负责人另决未来受信写入者、非阻塞交接、持久性及人工对账要求、保留与访问策略、真实验证窗口和正式验收。本片无签发、派单、独审结论、放行或发布权限。
