---
title: "PF-C2-NATIVE-OBS-01 · C2 原生会话观测与持久留证—隔离 loopback 第一片"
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
verified_against: da712a2938cdfdebf52d09bb8fd799274f69a571
authoring:
  seat: Astra
  output_ref: 01a28fcf-af78-7160-be03-7fe8b7fff0f5/PF-C2-NATIVE-OBS-01/v1
  content_sha256: db1436e38b55b6fe33bd5cbf54996437065e6966a9e131dce6007ca7937027ce
---

# PF-C2-NATIVE-OBS-01 · C2 原生会话观测与持久留证—隔离 loopback 第一片

**prepared，待 lead 签发。** 唯一目标是从实装 DSH 的两个独立原生会话，沿本次真实发往本机桩的 Messages 请求和原译流，得到两条可复算、可从磁盘读回的观察。桩返回固定测试文本。即使两条均成立，外部供应商是否服务、实际返回模型及版本、应用成功和计费仍未证。独立 auditor 复核、lead 采纳前只报 builder 自测。

## 1. 起点、范围与权限

- 输入 I 为隔离仓 `/private/tmp/pf-c2-native.myExZC/repo`，分支 `layout/pf-c2-native-01-setup`，HEAD `da712a2938cdfdebf52d09bb8fd799274f69a571`，tree `79ec317dc1acb270af4f98edd8b0f507a200aed9`。这是上片 F。本片 S、D、F 均取实际新对象。
- 负责人依据为 `/private/tmp/pf-c2-evidence.ve8Mmy/owner-decisions/OWNER-DECISION-20261220-AUTHORIZATIONS-C2-C7-E1-MERGE-PUSH.md` 的有限隔离条款。lead 签发前补齐经验、复算并同步包书声明，记录最终两件原始 SHA-256，I 上只新增 `docs/engineering/tasks/PF-C2-NATIVE-OBS-01.task.json` 与同目录 `任务书-PF-C2-NATIVE-OBS-01.md` 为单父 S。作者说明留仓外。派单明示 S 完整 OID、执行席、路径分支、有效窗口与收回条件。
- 唯一 builder 核对授权未撤销、I→S、包书指纹、干净工作树和预置只读依赖链接，确认下列十个路径均不存在（含悬空链接）。按包内 required_reading 和 planning_source.inputs 查原件与指纹。旧 sink 的 matrix、verification、回执仅界定接口。旧 C7 脚本只供阅读环境与清理方法。rc.5 的 READOUT、adapter.patch 只定义观察语义。禁止使用既有测试、旧日志或证据充当本片输入样本、测试或实测。
- 仅本片 builder 可在该隔离仓创建实现、测试、证据、回执并作本地 D、F 两次提交。不得改包书、既有文件、旧试验、账本、主仓、主线、共享 profile、安装、生产或真实交易。禁止委托代写、安装依赖、重打包、运行或复制 rc.5 静态 bundle、重用一次离线打包或容器额度。禁止 gate、全量、merge、push、amend、rebase、补提交、清理他人会话。约六小时的全量检查由 lead 另管。

### 唯一仓内写集

按顺序前九件归 D，最后一件归 F。全部新增普通文件，精确路径之外都禁写，包内 forbidden_paths 另列重点保护项。临时 profile、配置、解包、采集、缓存、进程控制及终检日志放在仓外本次私有根。不得以链接或临时文件扩大仓内写集。

1. `scripts/c2-native-observer.ts`　只在显式会话上下文中匹配同次事实，调用原 sink。
2. `scripts/c2-native-loader.mjs`　仅在受管 DSH 子进程加载，守住出站边界并旁观原生适配器。
3. `scripts/c2-native-harness.mjs`　管理窗口、本机桩、单写者、取证、收尾及独立离线核验模式。
4. `tests/c2-native-observer.test.ts`　新增离线定向测试，禁止随普通测试启动 DSH。
5. `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/READOUT.md`
6. `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/cases.jsonl`
7. `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/isolation.md`
8. `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/manifest.json`
9. `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/raw.tar.gz`
10. `docs/engineering/tasks/交付-PF-C2-NATIVE-OBS-01.md`

## 2. C1 · 从原生会话到文件

### 实装入口与可逆接线

1. 只读定位 `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT` 及同一 Contents 下 `Resources/app.asar`。静态可见 `node_modules/@deepseek-ai/dsh/lib/bin.js`、`dsh-official-bundles` 的 headless 模板、`dsh-headless` 的 `--json` 和 `dsh-llm-deepseek/lib/index.js`。本次读到 dsh 与原生适配器均为 `0.3.0-rc.3`。逐一核实实装版本、文件摘要、实际加载 URL 和命中次数，不宣称 rc.5 已加载。版本或锚点漂移停报。
2. 首选 `ELECTRON_RUN_AS_NODE=1`，由上述可执行文件带本次引导模块启动实装 bin。按该安装的 CLI 语法在空白 DSH_HOME 使用 `--profile headless --patch <私有覆盖文件> --json <固定无敏感任务>`。每例独立进程与新目录，不传 session-id，不续用任何会话。随附模板可用，无须 Web、GUI、C7 接收端或额外控制端口。若确需解包，只能在启动前从同一只读安装一次性提取必需安装文件到私有根，逐件比对来源与原字节，记录实际路径。禁复制共享 runtime、重构宿主、另选版本、拼装发行包或失败后换路再跑。
3. 私有 overlay 选择 `agent-default-model` 的 `deepseek-official`，在 `llm-deepseek` 显式声明本地模型目录及 `baseURL=http://127.0.0.1:<实得端口>`。同时将 `DEEPSEEK_BASE_URL` 锁到同址。只注入本次无效测试占位值供 API-key 路由使用。默认 `deepseek-flash` 不匹配，正例须由原生 serializer 自行产生 `deepseek-v4-flash`。关闭重试、发现、自动标题、压缩、遥测、更新、账号、外部工具和后台请求。实测生效配置、加载路径和网络边界，不靠环境变量推断。禁修改最终 payload、请求头、原生身份、原生重试结果或模型映射来制造命中。
4. 引导模块可对**唯一已固定摘要的运行时 JS**做内存加载插桩（如可用的 Node 模块加载钩子）。只在原 requestIdentity、最终 fetch 参数和该次 `translate(parseSse(response.body, activity), options.model)` 转交处观察。原始调用仍发送原请求、消费原响应。OFF 不装观察代码，其他例须在放行请求前核实加载的是预期原生模块且锚点唯一。保存插入规则、原/加载后摘要、锚点计数、实际 PID 和命中轨迹供复核，不提交厂商源码。禁止重写翻译、替换 fetch 返回、另读响应、额外拉取、吞异常、合成 finish 或自行发 HTTP 代替 DSH。加载旁路失效不得仅凭桩和 CLI 拼出记录。
5. 以子进程专属有界单向管道向 Node 24 父进程传送同次观察，分离 stdout/stderr。每次请求至多一个合格终态候选。不给流增加 await、重试或文件同步，保留原 chunk 值、顺序、异常、取消、提前 return 和清理。捕获旁观支路的异常、拒绝、断管与溢出，记录失败，不能改变源流。父进程在线核对该例全部事实后串行调用 sink，收完该例事件、确认回调与文件状态后才进入下一例。不得离线补写、跨例缓存匹配或从归档重灌。同步文件 I/O 仍可能阻塞父进程，需独立超时监督。
6. 没有显式本次 live 入口、私有配置、窗口与通道时一律关态。普通 import、环境变量、产品入口、PF CLI、插件、共享配置和离线复核均不能激活接线。关态对照保留必要隔离防护，禁装观察插桩、禁构造 sink。撤回只需结束本次子进程、撤去私有加载器和配置。

### 每次准入的必要事实

- 每例用窗口号、例号、进程与独立通道、唯一请求序号和接收端连接对应同一主任务请求，只允许单次、无工具、无子任务。记录原生 purpose 的实际值或缺失及尝试序号。若 purpose 可选且缺失，须用 headless 单任务提交、请求内固定任务标识和唯一主调用轨迹交叉定位。排除标题、压缩、重试、旁支和未知来源。原生开场 `session.sessionId` 是独立身份依据，不能由桩、头、配置或测试参数代填。
- 保留实际 POST 的原始 body 字节、原生 fetch 最终 body 的长度和 SHA-256，比较原生发送字节与桩实收字节的长度和摘要，并保留桩侧原件。必须是原始序列化字符串，以 ASCII `{"model":"deepseek-v4-flash",` 开头，合法 JSON 的唯一顶层 model 为完全相同字符串且 stream 为 true。大小写、空白、别名、字段顺序漂移、重复键、嵌套诱饵、后置覆盖或二次序列化均不得据以放行。禁从响应里的模型名、配置、UI 或标题推定。
- 原生 session、发送时及终态仍有效的 `options.sessionId`、同次提前捕获的 `requestIdentity.sessionId`、最终合并请求头及桩收到的唯一 `x-deepseek-harness-session-id` 须均为同一非空原始字符串。缺失、重复、转换、迟变、截断或跨例拼接均拒绝。原生 final 如有 sessionId 也须一致。
- 仅在该次未 abort 的原生迭代器**实际拉取到译码器给出的 finish**时产生候选。核对原始 SSE 的 message_start、块正确结束、认可的 stop_reason、message_stop 及译流轨迹。拒绝 refusal、畸形、提前 EOF、断开、取消和未拉取。HTTP 200、桩已发完、stop 字样、空迭代结束、CLI final 或 exit 0 均不单独成立。合法 max_tokens 可以是译流终态，不能推断任务成功。CLI text 是已提交消息投影，不能当逐 token 译流。
- 父进程使用原样 `src/core/completion-evidence-sink.ts` 导出的 `createCompletionEvidenceSink(directory)`。A/B 共用一个已存在、规范绝对路径、本人所有的 0700 空目录和一个单写者。只允许直属 0600 普通单链接 `completion-evidence.jsonl`。摘要按 UTF-8 字节计算 `SHA256(UTF8("dsh-c2-session-v1") || 0x00 || UTF8(session))`，小写 hex 64 位，无 trim、换行或字符串转义替代 NUL。传入普通自有可枚举数据对象，恰以下三键。下行尖括号处用实际摘要，固定顺序，紧凑 UTF-8，每行仅一个 LF。

```json
{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"<64位小写十六进制>","completionStatus":"validated-stream-terminal"}
```

仅同步调用正常返回且磁盘字节相符才计成功。记录调用前后、返回或抛错、文件身份/模式/长度/摘要，A 后一行、B 后两行，所有子进程和写入者退出后由独立读者重新打开核对全文件。只允许 A→B，摘要不同。失败有可能留下空、部分或完整字节，一律隔离为未确认，禁重试、修复、删尾、重建实例规避停写或把残留算成功。摘要可关联，不能证明身份所有权、签名、防篡改或断电持久。

## 3. C2 · 一次窗口与十例

开窗前在仓外写入只读计划快照，列授权、真实路径、源码及安装指纹、隔离措施、开始/截止时间、逐例输入和预期读数、停止及清理负责人。单次运行限 **600 秒**，从第一次启动专用监听或 DSH（取先者）计，不能跨过派单截止。最多一次无会话配置检查（可省，30 秒内，零请求），最多十个串行一次性 headless 进程，每个至多 45 秒、一个新会话、一个 POST。全窗请求尝试含失败最多十次，禁止探测请求、预热、重发、改代码续跑和第二窗口。父监督器以单调时钟硬限，预留末 30 秒回收进程和端口。记录实际起止、计数、每次退出码/信号和超时。时间或次数预算不足以完成下一例就提前停报，禁止延时。各例请求体上限 4 MiB，响应体 64 KiB，采集总量 128 MiB，超限停，不截断冒充完整。

只开一个 `127.0.0.1:0` 专用桩，绑定后读实得端口，严格限定对端、Host、方法和 `/v1/messages`。逐例只放行一次，任何非预定连接或重复尝试在发送前拒绝并停报。正向与故障对照使用同一份固定、无工具调用的合法 SSE 和相同任务，含可核的文本 delta 和自然结束。按下表顺序逐例留证，每一行都须有真实 DSH 请求。负向按预定触发点核判，未走到触发点不能计负例通过。

| 例 | 唯一变化及必要观察 | 本例新增成功行 |
|---|---|---|
| OFF | 原生流，观察关闭。留原始响应、原生 session、text、final、退出结果作对照 | 0 |
| A | 显式启用，合法流，第一次新会话 | 1 |
| B | 另起新会话，身份与 A 不同，合法流 | 1 |
| BAD | HTTP 200，块未闭合或未知结算即 message_stop，原译码失败，无合格 finish | 0 |
| EOF | 已有合法开头和部分文本，缺 message_stop 正常结束 HTTP，观察提前 EOF | 0 |
| CUT | 已收到部分事件，终态前桩主动断开未完成响应，留双方断开或取消事实 | 0 |
| SID | 合法流，仅在旁观分支把提前捕获身份的**副本**换为不同值，保留原值与注入值，由 A/B 使用的同一匹配函数拒绝。不得改真实包或谎称线上头错 | 0 |
| MODEL | 在私有模型目录中另选 `deepseek-flash`，实收异值，合法流仍拒绝 | 0 |
| WATCH | 合法流，在观察器产出候选之前受控抛错，记录实际触发与抑制，sink 未调用 | 0 |
| SINK | 合法流，专属另一空目录，实际构造原 sink 后移走其绑定空目录触发写前身份检查失败。确认一次抛错、无成功、无重试 | 0 |

所有非正例核 A/B 文件前后原字节或不存在状态、各自目录清单以及调用数。WATCH、SINK 必须可区分“DSH 流正常”和“观察失败”。将 A/B、SID、WATCH、SINK 与 OFF 比较原 SSE 内容、原生可见事件顺序、文本、final.reason、答案和退出码。保留原件，只对比较视图按预先列出的动态身份、路径、时钟做归一化，禁止滤掉异常、内容或终态。对 BAD/EOF/CUT 留源流失败与外传结果，另以离线逐 chunk 对照验证异常传播。SID 仅证明观察端拒绝错配，不能宣称实装自然发生串话。

## 4. C5 · 隔离、清理和停报

- 从空环境构造最小白名单，`umask 077`。私有根在 `/private/tmp/pf-c2-native.myExZC/` 下新建、规范化、0700、排除仓库和各席现有目录。独立 HOME、FLOW_HOME、DSH_HOME、DSH_AGENTS_HOME、XDG 各目录、TMP/TEMP/TMPDIR、npm 缓存、Git 配置与空白 cwd。仅预置本地工具和只读依赖，清除代理与继承的密钥、账号、注入、启动参数、凭据存储和 .env 来源。显式设 DSH_INSTALL_DIR、DSH_NODE_EXECUTABLE 并从实际子进程核 HOME、profile、cwd 与安装解析。不得打印完整环境、认证头、令牌、密钥、用户内容或共享文件内容。
- 启动前建立可验证的进程级网络限制，只放行受管 DSH 至实得桩地址，禁 DNS、外网、其他本机服务、重定向和代理，禁子进程借道。桩禁止转发。可用本机已有隔离设施搭配发送前 URL、socket、次数守卫，保留策略原文和生效证据。仅改 baseURL、代理、事后看 lsof 均不足。无法隔离就不启动。禁用真实外联试探防护。
- 前后在仓外只读取同一集合。安装取可执行文件、asar、实际加载依赖及可选提取件的版本、大小、SHA-256、路径与 stat。共享 `/Users/zhuzhaoqi/.dsh`、profiles、共享配置和 PF 共享根只取路径存在性、目录/配置元数据指纹，不打开凭据或复制 runtime。主仓 `/Applications/My_everything/dsh/project-flow` 用 `git --no-optional-locks` 取 HEAD/tree、分支、porcelain 字节摘要及只读差异摘要，不输出用户 diff。补记隔离仓 I/S、包书、原 sink、现有依赖链接与旧参考指纹。列清实际覆盖和遗漏，元数据不能证明全盘无变化。漂移即停，不擅自恢复或归因。
- 父监督器登记所属 PID、进程组、启动时间、退出/信号、监听地址、端口、连接和流量。正常、异常、超时和信号均走 finally 或外层看护，先关闭准入，终止本次会话和连接，回收管道、子孙和桩。对确认属本次的残留先 TERM，限 5 秒后 KILL 并 wait，不能广泛按名称杀进程。以进程表和端口占用读回确认无本次残留，不发新的探测请求。归档核对后清理仅本次创建的临时配置、解包件和 profile，保留受限原件、受控故障现场和仓外终检日志。记录未清项与处理人。
- **立即停报**包括签发或指纹异常、R1–R6、无法限制网络、真实凭据或用户数据风险、加载/模板/模型目录/协议不兼容、插桩或同次链断裂、非计划请求、错模型或会话、意外写入、超限、工具执行、证据缺损、清理失败。仅表中预设负例的预期结果例外。停止后不再发送或补跑。保留时间、最后安全阶段、脱敏命令、原始安全错误、退出事实、计数、文件状态和未做项，立即报 lead 为 BLOCKED。疑似敏感内容不打印、不复制、不入库，仅标记位置与处置状态。无合格 D 时只仓外报阻塞，不造 D/F、回执或 verified_against。严禁改用纯函数、手发 HTTP、旧证据、替代适配器或合成输出充当原生观测。

## 5. C4 · 先红后绿和独立离线复算

在私有环境先写新测试，先实际运行下列定向命令取得非零红，记录命令、受测字节、失败断言和退出码。模块缺失可作首红。以未接线时合格候选无落盘的同一断言取得行为红，再实现转绿。禁用语法错误、故意恒假、删弱断言或回填日志。离线红绿只验证接线逻辑，原生证据只取第 3 节窗口。记录全部失败与修订。冻结四件源码后依次执行，全部 exit 0 且无跳过、取消或待办才可开窗。

```sh
node --test tests/c2-native-observer.test.ts
(umask 077 && node --test tests/c2-native-observer.test.ts)
node --check scripts/c2-native-loader.mjs
node --check scripts/c2-native-harness.mjs
npm run typecheck
```

类型检查按现有 tsconfig，只编译、不运行旧测试。新测试只用 Node 内置、本次模块、原 sink 和自建临时夹具。覆盖冷导入关闭、同次绑定、摘要独立向量、别名/格式漂移/重复键、空/非字符串/迟变/错配身份、跨尝试、缺或重复 finish、未消费、refusal、max_tokens、提前 return、abort、透传值与异常、旁观抛错/拒绝/断管、sink 失败残留不冒成功和清理。不得因普通测试入口、审计或归档检查启动 DSH 或监听端口。

真实运行只许 builder 在签发窗口中手动调用一次显式 `node scripts/c2-native-harness.mjs --live --plan "$PLAN"`。PLAN 指向本次预先冻结的私有计划，记录原始摘要和单次占用标记，拒绝复用、过期、错误根或缺参。无参默认拒绝。不得在验证脚本、npm 钩子或回执命令中隐式调用 live。原生运行完成后不得改受测四件再沿用历史读数。源码或证据不合格即停报。

离线模式按下式在 D 前和独审时从固定材料复算，严禁启用 live 分支。输出逐项计数、失败原因和退出码。最终归档核验的日志在仓外单列，与归档生成时间区分。

```sh
E=docs/engineering/evidence/PF-C2-NATIVE-OBS-01
node scripts/c2-native-harness.mjs --verify "$E"
```

核验逻辑不调用写入器或复用待验准入结论。从归档实际字节独立对应 session、请求头和 body、原译流终态与失败分类，重新计算摘要并构造预期两行，逐字节比对终态文件，核所有负例及 OFF 差分、manifest 与物理成员。以仓外临时副本分别制造缺件、异字节、错配或额外成员，必须非零，原件不动。独审另用独立读取方法核父链、文件哈希、原始请求、SSE、实际 finish、两行与无增量，不凭 builder 的 ok 字段采信，不重开真实窗口。

## 6. C3 · 证据和物理清单

- `READOUT.md` 给出平台版本、I/S、受测四件和原 sink 的实际字节指纹、安装与加载锚点、计划和命令、起止时间、退出码与关键输出、C1–C5 结论及原始成员定位、红绿、故障、归一化差分、复算步骤及局限。D 无法记录自身 OID 或随后的终检结果。
- `cases.jsonl` 恰十行，按表顺序逐例列窗口/序号、PID、请求次数、预期/实测、关键身份与摘要、字面值、原生事件与终止/错误、观察触发、调用/返回/失败计数、文件前后长度/哈希、流差分、退出码/信号、原件相对路径及行号或字节范围。未见、拒绝、异常和成功分开，不能只列布尔值。
- `isolation.md` 记录第 4 节前后实测、例外、权限与访问范围、终止和清理证据。区分必测缺口与范围外。列出未验证的外部服务模型与账单、业务成功、rc.5 可加载性、正式 C2/C7、真实交易、并发、慢盘、断电、父目录 fsync、抗同 uid 篡改、跨平台、全量、gate、独审和采纳。无完整行不能推出没有完成，有完整行也不能单独证明同步返回。
- `raw.tar.gz` 仅装本次安全原始材料。包含启动前计划及指纹、可复核的私有配置和插桩规则、红绿/失败日志、桩实收 body 原字节、方法路径与必要白名单原始头（保留同名头次数和取值）、实发 SSE 字节及分段/断开实录（区分桩已交给 socket 与 DSH 已消费）、旁观通道、DSH 原始 JSONL/安全 stderr、退出与定时记录、sink 实际文件字节和前后快照、故障诊断、隔离与清理读数。未发出的预设响应不能代替实际发送。限定全新无权限的本地测试会话，保留复算所需原生 ID 在受限原件中，正文优先摘要。不得装认证相关头、真实凭据、共享内容、整个运行目录、第三方包或任意环境转储。源头限定安全采集，说明未采字段；需删改关键原字节才能提交时停报，不能将编辑稿称为原始。
- 仅对本次证据归档，使用 `COPYFILE_DISABLE=1` 和无 xattr、无 ACL 的干净 USTAR 普通文件清单或等价逐文件写入。短安全相对路径，禁止目录成员、AppleDouble（含任一段 `._*`）、.DS_Store、PAX/GNU 扩展头、重复名、链接、设备、绝对路径、穿越、附加数据或第二归档。实读 gzip 与 tar 物理头，核 checksum、类型、大小、填充及结束块，禁止用默认解包列表隐藏额外成员。发现 sidecar 拒收，仅从同一冻结原件重新生成干净证据归档并复核，不重跑会话。
- `manifest.json` 在封存后生成，记录格式、范围、版本、各原件来源、脱敏/排除规则、物理条目数、实际顺序、逐项路径/类型/模式/字节数/SHA-256、压缩包字节数与 SHA-256，以及 D 中除 manifest 外其余文件的长度与 SHA-256。逐一比对归档与源材料，清单和实际物理集合须双向相等。manifest 不自散列，回执给出 D 九件指纹。最终核验、临时清除及 D/F 后产生的日志单独在仓外留存，不回填归档。交付前核查内容和原始路径均不含真实敏感数据。

## 7. C3 · 提交链和十节回执

只在已签发隔离分支上按完整路径显式暂存，逐次检查 `git diff --cached --name-status --no-renames` 和 `git diff --cached --check`。S→D 限前九件全 A，核对 D blob 与实测、清单、磁盘原字节相同后才写回执。D→F 只增回执。两次均单父，不 amend，不向后补写。D 后或 F 后发现问题，只留仓外事实并停报。

回执前言包含 title、`doc_type: delivery_receipt`、`status: READY_FOR_REVIEW`（遇阻写 BLOCKED）、实际 builder 的 owner、实际 last_verified、`verified_against` 为已核实的 **D 完整 OID**。正文恰按以下二级标题顺序，均非空。不得预填 F、事后终检或独审结果。

| 二级标题 | 最少内容 |
|---|---|
| `## 一句话结果` | 本机原生请求与译流实测范围、两行读回、待复核状态 |
| `## 变更文件` | D 九件，每行一个反引号包住的精确仓相对路径，CR-12 排除回执本身 |
| `## 逐条判据结论` | C1–C5 逐项列结论、证据定位、局限和待外核项 |
| `## 验证证据` | I/S/D、D tree、九件长度与 SHA-256、红绿、原生运行、归档核验和失败尝试的命令、退出码、关键输出 |
| `## 未验证` | 必测缺口与范围外分列，未做写 NOT_RUN 或 BLOCKED |
| `## 自决记录` | 每项写选择、理由、影响，无则写无 |
| `## 需要人工复核` | 安装与观察可信度、同步阻塞、访问保留、证据盲区、终检和独审 |
| `## 需要决定` | 无则写无，有则分行填 needs、blocking、question、options、recommendation、consequence |
| `## 经验系统交付检查` | 三源状态、adopted、未采用及理由、新增、失败修订、自动化固化与入账状态 |
| `## 本次发现` | 无新增则只写无新增。否则逐项用六行列表填触发信号、一句话结论、证据、适用范围、失效条件、复核日期，各行用短横线与字段名加半角冒号 |

**经验状态（lead 签发前回填）**　三源检索条件：`lesson suggest --role=builder --path=scripts/c2-native-observer.ts --tag=evidence --include-kit --json`。operator 账本可读（共 7 条），本次匹配 0 条；project 无候选；starter-kit 通用经验目录不存在，状态 unavailable，不能记作无命中。因此无候选可注入、无采用或拒绝项、无新增；未写入或晋升经验账本。builder 不改账本。

### 仓外保留的终检

派单时取 `S`，D 产生时立即取 `D`，分别存仓外，不能事后用 HEAD 的祖先倒推代替。F 提交后在隔离仓执行下列命令，逐条核退出码、stdout、stderr。此处假设 PF_SETUP_OID 和 PF_DELIVERY_OID 为先前固定的完整值。

```sh
set -eu
I=da712a2938cdfdebf52d09bb8fd799274f69a571
S=${PF_SETUP_OID:?}
D=${PF_DELIVERY_OID:?}
F=$(git rev-parse --verify HEAD)
T=docs/engineering/tasks
ID=PF-C2-NATIVE-OBS-01
R="$T/交付-$ID.md"
test "$(git branch --show-current)" = layout/pf-c2-native-01-setup
test "$(git rev-parse "$I^{tree}")" = 79ec317dc1acb270af4f98edd8b0f507a200aed9
test "$(git show -s --format=%P "$S")" = "$I"
test "$(git show -s --format=%P "$D")" = "$S"
test "$(git show -s --format=%P "$F")" = "$D"
git log --format='%H %T %P' "$I..$F"
git -c core.quotePath=false diff --name-status --no-renames "$I" "$S"
git -c core.quotePath=false diff --name-status --no-renames "$S" "$D"
git -c core.quotePath=false diff --name-status --no-renames "$D" "$F"
git -c core.quotePath=false diff --name-status --no-renames "$S" "$F"
git diff --exit-code "$S" "$F" -- "$T/$ID.task.json" "$T/任务书-$ID.md"
git diff --check "$S" "$F"
git rev-parse "$F:$R"
grep -Fx "verified_against: $D" "$R"
node src/cli.ts check-return --task="$T/$ID.task.json" --receipt="$R" --base="$S" --json
git status --porcelain=v1 --untracked-files=all
git status --porcelain=v1 --ignored
```

对照包书独立逐路径核四段差异恰为 2、9、1、10 个 A，文件模式与实测字节相符，无其他状态。回执前言唯一且指向 D。check-return 必须 exit 0、ok 为 true、无错误或警告，另核 stderr。工作区干净，忽略项仅预先说明者。仓外报告实际 F、tree、回执 blob、原始指纹和终检结果，失败亦保留。独立 auditor 在固定对象上只读复核，lead 决定是否采纳。本片不作正式通过、合入或发布声明。
