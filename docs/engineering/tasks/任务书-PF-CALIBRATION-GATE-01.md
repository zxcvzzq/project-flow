---
title: "PF-CALIBRATION-GATE-01 · DeepSeek 单次校准的发送前预算闸、持久账本与独立 CLI（仅离线施工）"
doc_type: task
status: PREPARED
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-21
verified_against: ff31c83a8e69a689d739e1896d02de4778e3f699
authoring:
  seat: Astra
  output_ref: pf-calibration-gate.ATvheYl7/PF-CALIBRATION-GATE-01/v1
  content_sha256: 98d17ef1371e701bd95753bffbc481deaeec29833ecd4a8edec7410c3ea5b152
---

# PF-CALIBRATION-GATE-01 · DeepSeek 单次校准的发送前预算闸、持久账本与独立 CLI（仅离线施工）

**PREPARED_AWAITING_LEAD · 供 Hydrogen-high builder。未签发，禁止据此直接施工或真实调用。**

为 phase3 calibration 提供独立可审的本地控制。仅面向现有获授权 DSH 同一 DeepSeek 账号的 deepseek-flash，整场共享 5 元、至多一次 POST。先持久冻结，后发，按严格最终 usage 与已证价格入账，保存响应自报 model。当前只定义待审施工范围，builder 只做离线合成验证。

## 开工条件与责任

prepared 待 lead，禁止直接派发。lead 先做三源检索并同步包书副本，复算、复核、签发并冻结 setup S、树和包书原字节摘要，核 Hydrogen-high 席位、隔离及只读工具后另行派工。E1 seal 和 C3 reason 修复与真实双席归 lead 管，不断言完成。进入真实校准须由 lead 核前两阶段、独立审查通过的精确候选、同账号授权、价格与上界证据、唯一 campaign 和凭据注入条件，另行控制。本任务不含任何真实执行许可。

作者观察点 M 为 `ff31c83a8e69a689d739e1896d02de4778e3f699`，树 `278081c7d2d2700a286a8d79d83d60daea714843`。M 不作施工差异基准。施工前检查授权有效、实际工作根、唯一写者、干净 HEAD 和树、setup 包书原字节与联合摘要、七件尚不存在及工具隔离。任一不符停报 lead。只在 S 的隔离副本运行下文命令。回退由 lead 停用隔离候选、保留失败证据，绝不能以回退重置真实账本。

## 前置阅读

先读获签包书全文。对照包内 required_reading 的 SHA-256 逐项核对，限获签副本内相关片段。

- `AGENTS.md`　角色、经验、setup、交付及硬规则
- `skills/project-flow-builder/SKILL.md`　施工、回执和自检边界
- `docs/kit/08-角色卡/builder.md`　施工员职责与红线
- `docs/kit/00-核心规范/任务状态与完成定义.md`　状态与验收权限
- `docs/kit/00-核心规范/工程质量与风险分级.md`　R1–R6，仅作停工规则，不执行真实复现
- `docs/kit/00-核心规范/回执与证据规范.md`　回执字段与证据
- `docs/kit/01-模板/交付记录.md`　验证与经验格式
- `src/core/rules.ts`　CR-04、06–09、11–13 和 DOC-01
- `src/commands/check-return.ts`　readActualChangedPaths 与回执排除
- `package.json`　Node 版本及离线脚本
- `tsconfig.json`　严格选项与 include 边界
- `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.mjs`　只读旧行为、单位、常量、reserve 与 compare
- `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs`　只读 makeGroup、makeBudget 和边界向量
- `scripts/c2-native-observer.ts`　只对照旧流式模型常量、重复键拒绝，禁沿用身份或接入

## 角色与写集

builder 单写，lead 复核，另由独立席审候选。只新增下列七件仓内文件，不暂存、不提交。前三件为控制与入口，第四件承载全部测试和内嵌合成夹具，后两份证据及末项回执均须交付。

- `src/core/deepseek-calibration-gate.ts`
- `src/core/deepseek-calibration-ledger.ts`
- `scripts/deepseek-calibration.ts`
- `tests/deepseek-calibration-gate.test.ts`
- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt`
- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`
- `docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md`

禁止路径包括以下各项。白名单外未列出的路径同样禁写。

`.git/**`、`.github/**`、`.flow.json`、`.gitignore`、`.nvmrc`、`AGENTS.md`、`README.md`、`CHANGELOG.md`、`gate.json`、`models.json`、`models.example.json`、`package.json`、`package-lock.json`、`tsconfig.json`、`tsconfig.build.json`、`node_modules/**`、`dist/**`、`plugin/**`、`skills/**`、`dsh-pf-route-config/**`、`src/cli.ts`、`src/commands/**`、`src/core/rules.ts`、`src/core/models.ts`、`src/core/task-package.ts`、`src/core/completion-evidence-sink.ts`、`scripts/c2-native-observer.ts`、`scripts/c2-native-harness.mjs`、`tests/fixtures/**`、`docs/kit/**`、`docs/engineering/ledger/**`、`docs/engineering/experience/**`、`docs/engineering/plans/**`、`docs/engineering/review/**`、`docs/engineering/evidence/PF-E1-*`、`docs/engineering/evidence/PF-COST-ESTIMATE-01/**`、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/runs.jsonl`、`docs/engineering/evidence/quota.jsonl`、`docs/engineering/tasks/PF-CALIBRATION-GATE-01.task.json`、`docs/engineering/tasks/任务书-PF-CALIBRATION-GATE-01.md`

- 只新增七件，未列路径一律禁写。禁改主仓、准备仓、已有文件、真实 profile/配置、凭据、授权安装、旧 E1、成本夹具、包书、依赖、锁文件和规则。禁安装、提交、gate、push、派工、代审或签发。
- builder 与测试不跑真实 --live，不读真实密钥、用户目录或会话，不联网、不向真实或本地模型发请求、不付费。仅合成环境、私有临时根和进程内假传输。不得打开旧 DSH 默认五次重试的 agent loop。
- 隔离、授权、基线、写集或证据异常即停报 lead。R1–R6 命中停工。禁止补造证据、改旧行为、删失败或降级检查。
- 不做 E1、C3、C5、生产路由、普通用户收费、通用余额服务、自动恢复或供应商身份鉴定。禁止另开账号、模型、渠道、用途或追加预算。
- 只约束可信本机、单一 OS 身份、唯一完整账本及未改动入口。无法阻止手动删库、整体回滚、改代码、其它主机或客户端直连，也不能强制供应商定价或保证远程恰好一次、账户级封顶。

## 派单预算

agy-hydrogen-high，估计 90 分钟，延展估计 15 分钟，置信度 low。Hydrogen-high 单 builder 的离线工程估计，含跨进程与故障验证、取证和回执。仅供 lead 安排，别名与可用性待核，不作授权或付费额度，无自动后备。 delivery.requireCommit=false，delivery.checkReturn=true。施工与验收可用真实调用数和付费金额均为零。5 元仅为未来独立受控校准的本地金额上限。

## Acceptance criteria

每条都须给出正反断言、实际读数和可复查证据。C1–C10 的动态验证统一使用 C11 的整文件命令。先读 C11 的首红步骤再写实现。

### C1　隔离与入口

仅新增七件，Node 24 内置模块，无新增依赖。gate 负责预算、固定请求、响应校验和单次编排，ledger 管持久状态，script 是唯一真实传输入口。不得挂接 agent、模型路由、SDK、MCP、旧夹具或计费入口。导入、默认、--dry-run、--status 不取密钥、零 DNS/网络、零写。拒重复、混合、未知参数和覆盖项。仅显式 --live 且 PF_CALIBRATION_DEEPSEEK_API_KEY 有效并通过全部前置检查才可能发。

施工限从 S 建立的专用副本，测试临时物只在 lead 指定的仓外私有临时根创建、核验、清理。禁用外网和本地服务，清空继承环境后只传必要工具路径、隔离 HOME/TMPDIR、测试常量，不继承代理、调试、预加载、TLS 覆盖或密钥。禁读 ~/.dsh/.credentials.yaml、.env、profile 和真实用户文件。子进程同样隔离。禁执行真实 live 命令，合成参数只进注入假依赖的解析与编排函数。

建议分为纯金额判定、受控一次编排、账本事务及 CLI 适配。导入不执行 main，唯一可触网的底层构造器私有，不导出能绕开闸的付费 send、可续用许可或可改参数的裸 client。把真实传输与真实存储根一并封装，生产 CLI 不接受自定义 transport、依赖模块、根、URL 或调价开关。测试注入替换最底层请求构造器、时钟和私有根，不跳过实际预检、编解码、事务及终态处理。测试装拒网哨兵并计数，禁止用真实网络来证明零网络。

无参等价 --dry-run，只做离线预览，不给发送许可。--status 只读。三种模式互斥，禁位置参数、重复旗标和隐式 env live。错误非零且只发稳定原因码，CLI 不打栈。测试缺 key 时不得触发凭据回退。

**验收证据**　检查依赖和启动副作用。合成 CLI 逐模式计读取、落盘、传输次数，缺钥、空白、控制字符、参数污染都为零发送。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C1 索引。

### C2　唯一策略与账本

固定 campaign PF-CALIBRATION-GATE-01、phase3、deepseek 官方文本、仅 deepseek-flash、500000000 u、max_tokens=16、maxRequests=1、retry=0、固定 endpoint、正文摘要、定价与边界证据身份。只认 OS 用户固定私有根及预置策略与创世记录，正常入口无 init/reset、换目录、换 ID、改价提额或补账。锁内按固定版本和闭合字段集重验全部策略、序号、前链、摘要、计数、金额及合法迁移。

本地信任起点为经独审后由 lead 单独管控的预置策略 policy.json 和创世记录 000-genesis.json。live 固定取 POSIX 当前 uid 的系统用户主目录（如 os.userInfo().homedir，禁用 HOME 推导）下 .pf-calibration/PF-CALIBRATION-GATE-01，验证属主及真实路径。平台或持久性语义不满足则关闭。测试只能用隔离等价布局，绝不探测真实根。没有自建新账、清锁、解冻、换 campaign 或按 requestId 分账的 CLI。交付中写清离线预置的版本化格式、校验和顺序，给独审一份内嵌于测试的合成创世样例。禁止 builder 为真实账号建账。

两 ID 由受控入口内部独立生成并严格限形，不接受 CLI 指定，测试可用确定性 ID 源模拟碰撞。策略固定币种 CNY、单位 u、请求与金额上限、模型与渠道、授权用途、固定请求参数、定价全表及身份、P/Q、有效窗口和审定的边界依据。创世序号 0、占用和尝试均零，绑定策略原字节 SHA-256、campaign 和版本。后续记录逐条绑定前一完整文件 SHA-256、策略摘要、连续序号、同一尝试和正文摘要，规定唯一序列化和自身载荷校验。重算金额、计数与状态，不能只信快照合计。逐层拒未知字段、重复键（含转义同名）、原型污染键、非法编码、尾随垃圾、孤儿、分叉、回退、无依据的终态或不同步索引。每个文件先限字节和深度，再严格解析。旧账非空不能重新初始化。哈希只查一致性，不能认证操作者或阻止整套替换。

**验收证据**　改 cwd、HOME、env、路径、ID、重启及复用旧请求均不能开新额度。缺件、截断、旧版、错链、重排、重复键、未知字段、自洽重算却违反固定策略或总账均拒发。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C2 索引。

### C3　整数与边界

1 u=10^-8 元。金额、单价、乘加及比较全用 BigInt，持久金额为规范无符号十进制字符串。原词法拒负零、负数、小数、指数、非有限、超界、类型混淆、精度丢失与隐式截断。锁内由历史重算 settled + Σheld + newReserve ≤ 500000000，等额余额为零，超 1 u 即拒。未知、冻结、已耗名额独立否决。

报文 token 取原始 JSON 非负整数字面量，金额持久串只准 0 或非零开头的十进制数字。先限位数和词法再转换，勿先 JSON.parse 四舍五入后判整数。拒 01、+1、空白串、-0、1.0、1e3、布尔、null、NaN、Infinity、不安全 Number、稀疏或访问器输入。token 和单次上界各不超过 9007199254740991，另核总数和政策约束。金额用足够宽的有界十进制串（例如 32 位），中间 BigInt 不限机器字宽，超存储界安全停。显示元只移八位小数点。

独立判定函数由锁内路径实际复用，纯函数不授予发送权。以 P=3000、Q=16、N=612800 u 为例，C=499387200、F=0 时剩余 0，C 减 1 剩 1，加 1 拒绝。另把 C 拆成 499387197 与两笔冻结 1、2，算术仍等额，编排因已有冻结拒绝。验证 9007199254740991 × 800 = 7205759403792792800，绝不回绕。正常单次创世不得伪造历史支出。独立测算术合格之外的发送否决条件。

**验收证据**　独立算例覆盖差 1、恰好、超 1、多个冻结项、超安全整数乘积及超长输入。分开验证纯算术与一次性状态机，禁止构造非法 live 历史来放行。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C3 索引。

### C4　有证最坏预留

锁定 DS-TEXT-20261221 快照 SHA-256 c6d16c2e547d00dd07afa29ec566e606829c0b89e0667f587529324d36bb9b7b及 Flash H/M/O 两档整数单价。按全部可计费输入上界 P=3000、含推理的输出上界 Q=16，以 P×最高输入价 200 + Q×最高输出价 800 得 612800 u，仅接受已证无其它费用的单次文本合同。须证明封装、隐含上下文、模型映射、输出约束、价格上界、有效期及尾费覆盖。旧夹具或本地估词不能单独授权。无法排除超预留即发送前拒绝。

基线成本夹具的 DS-TEXT-20261221 是离线参照。H 命中、M 未命中、O 输出的高峰价为 4/200/800，空闲为 2/100/400，单位分/百万 tokens，数值恰为 u/token。快照标识另见本条，区别于夹具源文件摘要。只接受 deepseek-flash，不把旧 C2 的 deepseek-v4-flash、Pro 或任何别名当等价。固定 P=3000 作为本方案可接受的全部输入上界，Q=16 包含隐藏推理。两者均是待证合同条件。N=3000×max(4,200,2,100)+16×max(800,400)=612800 u，即 0.00612800 元。禁止按命中率、字符数、响应字节上限、样本均值或低峰预估减扣。

在真实许可路径要求独审后 lead 预置的单一受控依据，绑定具体版本、账号授权范围的非秘密标识、模型与 endpoint、请求字节、适用期限和价格表、计费桶定义、输入封装最坏界、max_tokens 对所有输出的强制界、终止及尾费条件。由 lead 在正常工具以外核对来源并一次性封存，策略与创世锚定同一依据摘要，账本只接受与审定记录逐项匹配的版本，不从可写请求参数取信。核实与固定合同逐项相符、时钟可信、整个请求期限含误差均覆盖，传输前再查。不得由 send 提供证明、仅凭 true、夹具摘要、自算哈希或合成标记通过。无可复核真实依据时 live 必须保持关闭，交付要能在同一控制流中用隔离合成依据证明可达和拒绝。把外部事实真实性、同账号归属及授权撤销核对列为 lead 责任，不声称工具自动证明。新增费用、未知费率、按次最低费、额外缓存写、折算或舍入风险若不在合同内即不发。能界定最高价但最终档位仍不明时只冻结，不把高峰上估写成实账。

**验收证据**　手算对照，逐个撤销上界、变价、过期、隐藏重发、未知收费类别均在 transport 前阻断。测试同一编排有证可达一次，无证零次。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C4 索引。

### C5　持久化与互斥

在可信本地文件系统逐级验 owner、权限和类型，拒组或全局可写、符号链接、异常硬链接及身份漂移。私有目录 0700、普通文件 0600。跨进程独占，争用者不发。唯一持久占位与根内独立耗次标记不可盲删或接管。不可变分序记录用同目录排他临时文件、完整写、fsync 文件、原子 rename、fsync 目录、重新打开回读验摘要与语义。失败不清旧账。

采用一次性占位。先只读预检，再在固定根原子 mkdir 唯一 claim 目录并同步父目录，只有创建成功者可继续。其余竞争者立即失败。占位永久保留，不按 PID、年龄或超时解锁。持有者锁内重验根、策略、创世、完整记录和预算，再以同样持久协议在根独立新增不可撤销的 spent 标记，绑定创世摘要和两个 ID，向 claim 内新增 001-held.json 与至多一个 002-final.json。spent 仅耗名额，金额落在 HELD，不重复计费。两处均不存在且创世完整才可能首次尝试。重启见任一处即拒新发，分别移除一处做负测。空占位、残留临时件、记录与占位不一致或不确定持久化均阻塞。丢尾只余 HELD 时按未结阻断，绝不因看不到终态重发。终态文件完成全套同步回读后，须在根独立持久发布终态校验标记，绑定其摘要以检测缺尾。只见一份、写入状态不明或终态不可信按冻结待审处理，若已知有更高占用须同时示警披露，任何不一致不得回落到可用余额。运行账本在仓外，非仓内新增路径。

从可信祖先向下逐级 lstat，祖先须由当前 uid 或可信系统属主控制且不可被组或他人写。专属根以下限当前 uid。用 no-follow、独占创建、打开后 fstat 核 dev/ino、普通文件 nlink=1、模式和长度，写前后及发送前复核目录身份和目标不存在。拒设备、管道、意外文件、父链替换与宽权限，不能边用边修权。每个新记录仅在独占下发布，不覆盖历史。循环处理短写，零进展失败，检查关闭错误，读回重算并逐字节比较。明确可信私有目录及单机原子文件系统假设，不能承诺抵御同 uid 恶意并发换路径或断电硬件失信。

至少两个独立进程就绪后同时放行，分别竞争同一账本，测同 ID 和异 ID 组。由父进程汇合每个子进程退出码、独立传输见证及磁盘链。健康竞争恰一笔持久预留、一个假 POST，另一个零发。另测 Promise 并发和竞争者在胜者结算后才进入。权限、链接测试用真文件，无法切 uid 时补注入 owner 不符并披露。

**验收证据**　真实独立 Node 子进程屏障竞跑，同进程并发、同异 ID、旧锁、链接与权限负例。注入短写、同步、rename 前后、回读、半写、尾部丢失和崩溃，重启核占用与发送次数。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C5 索引。

### C6　先扣后发与防重放

在接触传输前落盘回读唯一 requestId、attemptId、请求字节摘要、价格、最坏额、时序和消耗唯一名额的 HELD。只有本次成功占位的调用可立即使用一次，不从磁盘恢复发送许可。前置失败仅在可证未进入传输且未提交预留时可不占款。失败、断网、超时、取消、无响应、崩溃、持久终态失败均不退款，保持整笔冻结或更严阻塞，须人工核账。

状态序列为 GENESIS → CLAIMED → HELD → SETTLED / UNKNOWN / OVER_RESERVED。CLAIMED 异常停留时无发送权。HELD 以同一条不可变记录原子记录已耗名额并冻结 N，绑定不可复用的两个 ID、策略、请求字节、价格依据、上界、序号、预留时间及拟交付时刻。冻结后即便尚未写 socket 也不自动释放。同步并复核通过前，不得构造会联网的 client、DNS、连接或写 HTTP。唯一持有者内存中先消费一次性发送权再调用传输，拒重入、回调重复和迟到成功。终态记录实际可观察的调用、结束及本地提交顺序，区分拟发送、已交付传输与是否到达供应商未知。崩溃缺时序不编造。

分别在占位后、临时写中、文件同步、rename 前/后、目录同步、回读、发前最后一刻、假传输已见请求后未回包、结算发布各点注入异常或杀掉子进程。断言发前失败零调用，发后累计一次，任何窗口重启均无自动发送。已预留未可靠闭合一律整笔占用。终态落盘不确定时不返回成功或解冻，保留旧记录并封停待审。重启即使看到完整终态也不得恢复名额。只有在无占位无落账且可观测传输次数为零的预检失败后，才允许将来显式新尝试。人工恢复限独立核账，禁止清账再试。

**验收证据**　首个假传输钩子用独立读者核完整落盘，故障前后比对调用序列、重启状态。已结、未知、发送中分别重放 requestId、attemptId 和全新组合，累计 POST ≤1。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C6 索引。

### C7　单次有界传输

仅 https://api.deepseek.com/chat/completions 的一次直连 POST，校验证书与主机，禁重定向、代理切换、升级重发、自动重试、后台续发与外部 URL。固定单条短合成探针、非流式、无工具或附带数据。响应头 ≤16 KiB、体 ≤64 KiB、全程 ≤15 秒。测试只注入不触网的底层 fake，真实入口绝无测试 override。

固定请求为下行 UTF-8 字节，无 BOM、空白或末尾换行。先对最终字节求 SHA-256，预留与发送复用同一不可变内容。固定单 user 消息，无系统提示、工具、文件、图片、外部数据、可选参数或透传字段。

```json
{"model":"deepseek-flash","messages":[{"role":"user","content":"Reply OK."}],"stream":false,"max_tokens":16}
```

仅用 node:https 的直连单次请求或等价可审实现。固定 origin https://api.deepseek.com、443、路径 /chat/completions、POST、Host 与 SNI，证书链及标准主机名验证开启。无查询、片段、URL 用户信息、自定义 CA、代理、连接池复试、自动跳转或协议升级。拒不安全 TLS、代理与调试环境，不借配置覆盖目标。禁止 CLI、env、baseURL、代理、响应或测试标志改变 origin，注入恶意值逐项验证拒绝或仍只生成固定目标。请求头限必要固定类型、长度、身份及协议字段，密钥只在发送瞬间构造认证头。不得采信 Location、Retry-After、返回 URL 或正文指令。以假底层构造器断言参数、首字节顺序、end 次数和最终 body 摘要，避免只数外层函数。无 loopback 入口或生产测试开关。

从调用前起设单调总截止 15 秒，含解析地址、TLS、头、体与结束，逐块计真实字节，头 16384、体 65536 字节封顶，拒异常编码、压缩、长度不符和半包。超时、超额、取消立刻销毁请求和响应，收尾清计时器及监听，禁止异步续跑。边界测刚好与多一字节、慢滴、无 end、重复 end、错误后 success。仅接受完整 HTTP 200 JSON，其余含 204、301/302/303/307/308、101、401、429、500/503 一概未知停发。

**验收证据**　在实际请求构造和响应处理边界捕获字节与次数。覆盖 3xx、升级、4xx/429、5xx、断流、空体、慢流、超时、取消、超长和迟到事件，失败保持 HELD，无第二次请求。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C7 索引。

### C8　严格最终 usage

仅完整成功的非流式终包、有效模型、可归属价格与封闭 usage 可结。prompt_tokens=prompt_cache_hit_tokens+prompt_cache_miss_tokens，total_tokens=prompt_tokens+completion_tokens。completion_tokens_details.reasoning_tokens 必有，是 completion_tokens 子集。仅 H、M、O 各乘一次，禁止叠加总桶、缺省补零、倒推或忽略额外桶。缺失、未知、畸形、重复、负值、超解析界、矛盾或价格不明转 UNKNOWN/HELD。

先严格 UTF-8 和完整单 JSON 对象，所有层限深、限宽、拒重复键及危险键。只取顶层唯一 model 和 usage。验证响应属于本请求，恰一条 index=0 的最终 choice，允许明确 stop 或 length，拒 error、工具调用、未完、流式片段、歧义封装、非预期计费扩展。正文仅作数据，不执行、不回显、不持久化。顶层及子结构列明允许字段、类型和界限。元信息只能丢弃已知无费字段，未知收费语义即冻结。

| 严格 usage 字段 | 计量含义与检查 |
|---|---|
| prompt_cache_hit_tokens、prompt_cache_miss_tokens | H、M 必有，显式 0 合法，各计一次 |
| prompt_tokens | 必有且等于 H+M，常规输入为校验总量，不另加。无拆分拒绝 |
| completion_tokens | O 必有，含推理，输出只计一次 |
| completion_tokens_details.reasoning_tokens | 本版要求明示，0≤reasoning≤O，明示 0 可收。禁额外按推理计费 |
| total_tokens | 必有且等于 H+M+O，不能据此倒填其它桶 |

只收上述结构。缓存写 Wc 仅在合同已证不适用时排除，不能把缺失当零。额外 input/output 别名、其它 details、搜索、音视频、独立推理费等一律拒绝精确结算。测每个必需键分别缺失、字符串、null、负零、分数、超大、键转义重复、伪造总数、reasoning>O 和重复累计快照。失配时不将部分数据冒充可计费用量。

**验收证据**　逐桶变异，含明示零、推理边界、脱离总数、Wc、额外费用、重复或伪造嵌套 usage、模型不符、无终态与档位不明。对照独立金额及冻结读数。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C8 索引。

### C9　结算与超限

保存原预留。最终有效 usage 的确认金额 A 按已证适用档计算，持久终态成功才用 A 替代本笔冻结。A≤预留仅释放差额，名额永不恢复。若可靠计量 A>预留，记录 OVER_RESERVED、真实 A、差额及是否破总限，永久停发，不截断、不再报可花余额。数据不可靠保留 UNKNOWN 全额冻结。

结算用 A=H×h+M×m+O×o，h/m/o 为已证的同一适用档。H=10、M=20、O=8、reasoning=3，prompt=30、total=38，高峰 A=40+4000+6400=10440 u，释放 602360 u，低峰 A=5220 u。H=0、M=3000、O=16 时高峰 A=N。已结不再加冻结，永远保留最初预留证据、价格与差额。

区分格式畸形与合同被打破。合成对端完整、来源明确、价格可核且数值仍在安全解析域时，M=3001、O=16、H=0、total=3017 的高峰 A=613000 u，超预留 200 u。再测 M=2500000、O=1 的 A=500000800 u，超总限 800 u。两例均记录全额、违约、超额和永久停发。若突破 P/Q 但 A 未超预留，仍记录违约并封停，不能当成正常校准。无法可靠定价、超解析安全界、计数自相矛盾则未知冻结，不能用拒收异常的分支吞掉已可确认的超支。预算不等式只约束本地事前准入，无法事后改写实际收费。

终态按单笔原子转移，重复结算、旧 ID 混搭、终态覆盖与 UNKNOWN 自动转成功全部拒绝。注入终态写失败时须能从旧 HELD 安全停发。费用确认仅指已验证用量与价格口径下的计算，未与供应商发票或账号扣款对账。

**验收证据**　在解析安全界内注入供应商突破约定上界的完整用量，验证小于、等于、大于预留和超过总限，持久复读、终态写失败及重复终态不二扣不退款。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C9 索引。

### C10　只读状态与保密

持久关联请求和响应原始字节 SHA-256、已验证白名单原始 usage、响应自报 model、状态、时序、价格和单位。--status 只读重验，列 campaign、上限、已结、冻结、余额可用性、可否再发、终态及原因。损坏安全报错。严禁密钥、令牌、请求头、用户信息、任意正文或异常细节进入输出、日志、账本、证据。自报 model 不证明实际 served model，预留非实账。

--status 不调用修复、无锁写、无密钥读取，读前后检查同一稳定快照，争用或破损输出非零、不可发和有限原因，金额无法确认用 unknown/null。健康时列版本、用途、策略及价格标识、限额、settled、held、占用、算术余量、名额、canSend、终态、关联 ID、摘要与可观察时间。无密钥检查的 canSend 仅表示账本准入，另列真实授权未核。已耗名额即使有余量也不可再发，违约、未知或损坏不得展示正可花额。分别测干净、冻结、结清、超额、损坏及读写竞争，比较前后目录条目和内容摘要。

完整响应按解析前原始 body 字节计长及 SHA-256，安全保留原始白名单 usage 字段、嵌套关系、数值与自报 model，另列 requestedModel。可归属、严格校验通过的字段即使因其它条件无法结算也保留并标未结。模型不符不得按请求价结算。对非预期型号只保留通过有限非秘密标识白名单的值，其余记拒绝原因和响应摘要。未完整读取的响应只能记缺失或带 incomplete 标志的已收前缀长度与摘要，不能宣称有完整摘要。禁止记录原始报文、请求头、响应头、凭据摘要或任意错误对象。白名单输出也须防密钥回显，错误统一稳定枚举，不转储 cause、stack、meta、调试对象或完整环境。

测试用各异合成哨兵覆盖 key、Authorization、headers、meta、model、错误消息及嵌套 cause、正文、恶意重定向与换行。跨 stdout、stderr、异常、状态、临时/终态文件、检查记录与清单查泄漏，失败断言本身也不能打印敏感值。独立计算请求和原始响应摘要，改变无关空白应改变原始摘要。

**验收证据**　独立复算摘要与重放余额。用合成哨兵污染 header、meta、错误、model 与正文，扫描 stdout/stderr、异常及全部持久物。损坏状态不得假报空账。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt 的 C10 索引。

### C11　行为红绿与交付

先在旧 compare 的等额拒绝行为上取得真实断言 RED，再以同命令 node --test tests/deepseek-calibration-gate.test.ts 在新语义上 GREEN 两次。保留全部原始输出及退出码。运行 npm run typecheck、npm run docs:check 和以实际 setup HEAD 为 --base 的 node src/cli.ts check-return --task=docs/engineering/tasks/PF-CALIBRATION-GATE-01.task.json --receipt=docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md --base="$SETUP_OID" --json。逐条核证、七件 diff、两份文档和回执，披露全部未验，不跑全仓 npm test 或 gate。

**先红。** 在任何新行为实现前，先新增允许的测试文件。用旧夹具真实 compare 作为基线适配器，独立断言“合计等额时金额判定可容纳且余额为零”。适配只映射旧结果，不把 STOP 改判通过。沿用 makeGroup/makeBudget 的完整合法输入形状，改为 Flash、P=3000、Q=16、contextCap=3016、outputCap=16、maxRetries=0、L=500000000、C=499387200、R=T=S=0。取 tailKnown=true、cancelConfirmed=true、nowSec=10、marginSec=2、deadlineSec=13，layer=send-layer、unit=u。先证旧 reserve 为 612800 u，再证 compare 返回 STOP/EQUAL，真实失败应来自新等额期望。此差异是策略变更，旧夹具没有发送权。不得改旧夹具。首次命令如下。

```sh
node --test tests/deepseek-calibration-gate.test.ts
```

**后绿。** 只把同一等额用例的被测金额适配切至新闸实际使用的纯判定，保留向量、测试名、断言及上下界反例，不留运行时 fallback 或旧夹具依赖。checks.txt 保留首红测试关键原文和切换差异，禁止硬编码假返回、刻意抛错、只靠导入失败、修改期望或伪造 red。补齐 C1–C10 全部正反例，按 C 编号命名。在最终同一实现上连续两次原样运行上述整文件命令，均 exit 0，无跳过、待办、筛选或漏跑。失败也按顺序保留，改动后重做双绿。首红未获得须报缺证。

**回归与封存。** 只用已备的离线工具和只读依赖，禁止联网安装。以下命令分阶段在施工根运行，SETUP_OID 必须取自 lead 签发的 S，先验 HEAD 等于该完整 OID。typecheck 默认仅覆盖 src 与 tests，测试须静态导入无副作用的 script 使其进入类型检查，核实际覆盖。docs:check 只核版本快照。依赖缺失或检查未执行如实阻塞，不以其它命令冒充。

```sh
npm run typecheck
npm run docs:check
git rev-parse HEAD
git -c core.quotePath=false diff --name-status "$SETUP_OID" --
git -c core.quotePath=false status --porcelain=v1 -uall
node src/cli.ts check-return --task=docs/engineering/tasks/PF-CALIBRATION-GATE-01.task.json --receipt=docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md --base="$SETUP_OID" --json
```

1. checks.txt 逐段索引 C1–C11，记实际 S、环境版本、命令、顺序、退出码、原始 stdout/stderr（含首红、两绿、回归与其它失败）、用例计数、独立手算、摘要、故障点、进程竞争与次数、脱敏自检和未验。全程只用无敏感数据的输入，不能靠事后裁剪掩盖泄漏。
2. manifest.json 记任务、S 与树、七件相对路径和职责、两项 doc_impact、快照身份、判据到测试名与 checks.txt 行段、结果和缺口。对三份实现、测试、封存的 checks.txt 逐件用 wc -c 和 shasum -a 256 或 Node 等价离线工具核原字节长度和 SHA-256。manifest 自身和回执只列路径，回执另记 manifest 字节数和摘要。上游修改重算下游，最终回执和清单外层摘要由 lead 冻结时记录。
3. 写回执后核差异并跑 check-return。diff 与 status 计入未跟踪，恰为七件新增，逐一核无忽略绕行、改旧、删除或改名。check-return 排除回执自身，七件全列可能产生 CR-12 自列 warning，保留原文、级别、路径与退出码由 lead 裁定，不删项消警。DOC-01 只对声明与回执。首次结果写回执后重跑最终版，最后一次原始 JSON 随交接提供给 lead，不反写已封证据。要求 exit 0、零错误，意外警告查明再交。全量 npm test、gate、候选冻结与独审由 lead 后续负责。

**验收证据**　checks.txt 保存原始过程，manifest.json 索引判据与哈希，回执留最终核验与风险。禁止以缺模块、假失败、跳过或摘要代替行为证据。 见 docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json 的 C11 索引。

## Document impact

- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt`
- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`

只同步本片两份证据文档，逐一核实际新增、清单与回执。回执自身另列，包书属于 setup，不改现有文档。

## Experience

### Search record

2026-12-21 15:15–15:29 CST，lead 在隔离只读主仓副本（基线 ff31c83a8e69a689d739e1896d02de4778e3f699）完成三源只读 lookup，完整 stdout/stderr 与退出码见 ROOT/lead/logs/lesson-suggest-*.json/stderr，均 exit 0。主查及补查标签 cost/ledger/reports/budget：operator state=ok（总账 7 条），kit state=unavailable（通用经验目录不存在），未检索，不能称三源无匹配。cost 命中 OP-002，reports 命中 OP-006(operator)、L-002(project)，ledger/budget 无命中；project 非全无命中。选择性注入 OP-006 与 L-002：前者用于 doc_impact、实际七件、声明清单与回执逐项对账；后者仅部分采纳 unknown 永不当作可用余额、受控失败与正反行为测试的做法，本片的金额/账本专用状态机和固定策略仍由独立合同决定。OP-002 拒收：它针对新增非阻断 warning 的 stderr 消费者，本片是硬闸/只读状态输出，不新增非阻断检查提示。lead 只在作者副本注入并更新经验状态，Astra 原件未改，无新增 accepted 经验，不写账本，不改变作者归属。

### Selected experience

- **OP-006（operator，命中标签“回执”）**：doc_impact.update、实际七件、清单与回执逐项交叉核对，包书/运行日志不计入施工。
- **L-002（project，命中标签“回执”）**：仅部分采纳 unknown 永不视作可用余额与正反行为测试；本片硬闸仍须独立合同、不照搬格式 warning 或共享函数。

### Rejected

- **OP-002（operator）**：更新非阻断 warning 的 stderr 兼容性，不适用于本片硬闸，不新增该 warning。

status：operator ok（总账 7 条），project 命中 L-002，kit unavailable（未检索，不称无匹配）；ledger/budget 无命中。无新增经验，不写账本。

由 lead 在派单提醒逐项写 adopted（ID、来源、做法、结果与证据）、not adopted（ID 与理由）、new（新增或明确无新增）。新增仅提案，六字段格式，不增 GEN 文件、不写账本、不改 docs/kit。

- 触发信号: …
- 一句话结论: …
- 证据: …
- 适用范围: …
- 失效条件: …
- 复核日期: …

## 回执要求

路径为 `docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md`。front matter 含 title、doc_type（record）、status、owner（builder）、last_verified（实际核验日）、verified_against（完整 S）。有未验项用 DONE_WITH_UNVERIFIED，阻塞用 BLOCKED，不写 DONE、ACCEPTED 或 MERGED。不自称独审通过。下列原样二级标题逐节非空。

1. `## 一句话结果`　只报离线结果和限制。
2. `## 变更文件`　逐行反引号包一个实际相对路径，七件含回执，不列 setup。
3. `## 逐条判据结论`　逐列 C1–C11、结论、对应证据与尚存缺口。
4. `## 验证证据`　先红后绿，按顺序列命令、退出码、关键输出、摘要、差异和 check-return 结果。
5. `## 未验证`　列真实价格与模型、凭据归属、实付、远端行为、平台持久性限制、全量测试、gate、独审及其它未验。
6. `## 自决记录`　每行写决定、理由和影响。
7. `## 需要人工复核`　列边界证据、预置可信性、故障窗口、残余风险及例外。
8. `## 需要决定`　按下节格式。
9. `## 经验系统交付检查`　逐项交回来源、采用效果、拒绝理由、新增与失败尝试。
10. `## 本次发现`　无新增写“无新增”。否则按触发信号、一句话结论、证据、适用范围、失效条件、复核日期逐行用 `- 字段: 值` 填实。
11. `## 建议`　建议与事实结论分列。

## 需要决定

待 lead 完成三源检索、核实席位、隔离和签发。真实依据与同账号确认在未来独立审查后另核，不能交给 builder 试发验证。回执无待决写“无”。有则每项逐行填写 `- needs: 值`、`- blocking: 值`、`- question: 值`、`- options: 值`、`- recommendation: 值`、`- consequence: 值`，needs 限 user、lead、astra，blocking 限 true、false。其它无内容节写“无”。交接简报列回执路径、实际改动和未验项。
