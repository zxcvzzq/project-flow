---
title: PF-CI-REPAIR-01 修复集成候选的五组普通 CI 失败并保留布局安全回归
doc_type: task
status: PREPARED
author: Astra
owner: builder
reviewer: lead
risk: L3
review_level: L3
plan_version: 1
verified_against: ed11982f46e3ae92cb749dbf67a728ed01fcfa16
authoring:
  seat: Astra
  output_ref: 01a28e86-7a79-7940-bc85-ad5715ffce92/PF-CI-REPAIR-01/v1
  content_sha256: 01637566053bb51c6def45b3ee81179121325fa7562883df69161c2adb479da4
---

# PF-CI-REPAIR-01 · 集成 CI 修复任务书

**待 lead 审稿，未签发，禁止据稿开工。** 负责人回复“okok冲吧”，lead 记录的决定是先修集成 CI，并仅这一次授权 Astra 隔离起草。以下技术方案供审阅，尚无施工、提交或签发许可。PF-E1-PAIR-1 只作为下一版 E1 前置约束。E1 仍为 **BLOCKED**。

## 一、交付目标与分工

在从 I 另建的候选中，让全新干净克隆具备离线依赖后，无需任何 PF_LAYOUT_* 或固定目录，直接执行 `npm run check` 通过。让旧布局的安全断言随普通测试执行。五组故障以外的变更停报。要求同时满足同版 JSON 的 C1–C9，包书冲突先退回。

| 时点 | 交接与停止条件 |
|---|---|
| I · 起草输入 | 只读 `/private/tmp/pf-integration-layouts.LiIY5E/repo`，`integration/accepted-layouts-01-03`，HEAD `ed11982f46e3ae92cb749dbf67a728ed01fcfa16`，tree `0e2fb0d5a970b26a14f0bbb784adc823fcbac6c0`。书前言及 repo.head 只指 I。 |
| 审稿与准备 | lead 核负责人记录、实际会话、包书原字节和规划自摘要，逐项核 planning_source.inputs。相对名以 I 的 blob 为准，绝对名仅标识仓外原件，可由保管人提供同字节只读副本。核三源检索、独审席、单写者、离线依赖、预算与时窗。 |
| S · setup | 获权 lead 在新隔离尝试分支以 I 为唯一父，只新增下列同版包书。旧树保持只读。S 的普通全量已知有红例，setup 须如实保留预检结果并由 lead 明确处理带红基线的提交权限，不能谎报全绿或绕过提交规则。 |
| 外部签发 | S 形成后由 lead 在仓外绑定 id、版次、原件引用与摘要、I/S 及 tree、两路径与 blob、实际仓根和分支、执行者与会话、权限范围、租约期限、撤销状态及独审安排。明确是否许可两次本地提交。按独立受信渠道核对，哈希不能认证签发人。 |
| C1 · 施工前 | builder 在写入前逐项核对。完整 S 同时作为外部 delivery.base 和只供核对命令使用的 PF_CI_BASE。解析器省略 base 会返回 HEAD，绝不沿用该默认值。核单父、精确增量、分支/根、洁净状态与包书原字节。缺权、过期、撤销、歧义、漂移或工具无法传入 S 均停报，不写占位件。 |
| D、F 与独审 | D 只收六件受测改动和两件证据。F 以 D 为唯一父，只增回执。另派只读独审复算并在授权隔离副本复跑，独审不得由起草者、施工者或签发者兼任。lead 仅裁决本片技术结果。负责人和 lead 另定 E1 基线。 |

S 的两个新增路径为 `docs/engineering/tasks/PF-CI-REPAIR-01.task.json` 和 `docs/engineering/tasks/任务书-PF-CI-REPAIR-01.md`。不得自动重新生成书。外部保管原件及复核记录，AUTHOR-NOTE 不进 S。预算建议 120 分钟，低置信，另 30 分钟须先获准。超限保留失败并上报。

## 二、唯一写集

| 相对路径 | 唯一允许的变化 |
|---|---|
| `src/core/archive-restore.ts` | 修改。仅限自建恢复夹具的根路径构造 |
| `tests/archive-restore.test.ts` | 修改。归档别名正反例和本例清理 |
| `tests/fixed-layout.test.ts` | 修改。01 C7 与同文件的私有沙盒生命周期 |
| `tests/fixed-layout-init.test.ts` | 修改。02 独占根、身份校验和清理 |
| `tests/fixed-layout-custody.test.ts` | 修改。03 身份、历史来源回归、私有验证树与夹具 |
| `tests/managed-job-cli.test.ts` | 修改。仅 M1 与其测试专用的时钟注入、读取校验及清理 |
| `docs/engineering/evidence/PF-CI-REPAIR-01/verification.md` | 新增。首败、逐次运行、覆盖迁移与复核事实 |
| `docs/engineering/evidence/PF-CI-REPAIR-01/manifest.json` | 新增。七项受测文件及证据的清单 |
| `docs/engineering/tasks/交付-PF-CI-REPAIR-01.md` | 新增。仅在 F 提交十节回执 |

只写普通文件，禁止借链接、重命名或忽略规则扩权。JSON 的 forbidden_paths 同时生效，未列入白名单的路径一律禁写。禁止改 AGENTS、主配置、npm 脚本、工作流、CLI、库存扫描器、清理授权、布局三核心、观测与日志实现、历史包书、旧证据、审核和共享账本。禁动主线、原候选、源集成仓、既有 V、B02/B03 和用户共享配置。禁联网、真实远端/模型/凭据/数据、真实 gate、push、merge、发布及自动提交。只允许已授权的本地合成 Git 夹具和隔离预跑。无 E1、真实签章、旧包审批、布局启用或新入口。

## 三、先红与修复判据

### C2 · 复现矩阵

I 的原始日志 `12-plain-npm-run-check.stdout` 记录 1459 tests、1432 pass、27 fail，取消、跳过、待办均 0，退出 1，约 187 秒。另跑的类型与文档检查退出 0。将下表逐行映射到本次首败、修复后同条件复跑、测试名和断言。已有定向结果仅作定位线索。

| 组 | 原因与首红观察点 | 历史对照 |
|---|---|---|
| 归档 13 | 恢复函数从 tmpdir 的逻辑路径派生 sessions/ledger。inventory 把根转成物理路径，先做词法包含检查，越界时连存在性都不探。别名使合成资料被拒，最终在 archive-restore.ts 第 172 行失去资格。 | 规范 TMPDIR 时 13/13 |
| 01 一例 | C7 从旧 S01 取清单，却拷当前工作字节。旧 cli 为 154106 B、摘要前缀 6edddd，I 已是 172539 B、491ba3，且与父 7acce50 相同。 | I 上 8/9，旧 V 上 9/9 |
| 02 一个文件 | 模块顶层缺 PF_LAYOUT_FIXTURE_PARENT 即抛错，33 个测试尚未注册。随后还固定核对特定 uid/dev/ino。 | 原核准父目录下 33/33 |
| 03 十一例 | C1 绑定旧 V 的 cwd、S03、两树、两新增与两未跟踪文件。另有两处机器身份、旧包来源以及磁盘案例共用的 B03 守卫。 | 仅历史专用 V 上 27/27 |
| M1 一例 | 两次独立进程默认观测时间不同，日志里 idleSinceMs 为 1022 和 1638。7acce50 已有同类失败。 | 事件事实与随时间变化的观测须分别证明 |

在未改的 S 隔离验证副本上，先以普通环境执行全套和必要定向，保留真实退出码及首个相关错误。没有自然别名时，在自建私有目录中以指向同一真实子目录的链接作为临时父路径复现。M1 必要时让两个真实读取使用不同的已知观察时间复现。不得提供旧布局变量或触碰旧夹具。红例中断也要收尾核实测试子进程及残留，只处理本次所有权可证者。历史失败、本次复现和新增测试的红例分栏，无法复现列未验证并停报。禁止人为抛错制造红例。

### C3 · 归档只修创建点

`rehearseDisposableArchiveRestore` 自己分配临时根。优先在创建前取临时父目录 realpath，独占创建后确认是其直接、真实、非链接子目录，再从同一物理根派生 source、store、recoveredRoot、sessions 和 ledger。不得接收外部仓根，不把任意用户路径先解引用再送入扫描器。保留资格合取、WeakMap 句柄、精确 ref、元数据校验、令牌消费和恢复规则。禁用全局改 TMPDIR 的办法掩盖错误。

增加受控别名与真实路径对照，局部子进程调用真实 API。旧实现先在别名组命中资格拒绝。修后两组均核对根归属、只读且无删除建议、合并状态、pending-archive、bundle 与恢复字节。保留原 13 例及 inventory 回归，覆盖逃逸、换链、伪造/跨夹具/重放、状态漂移、拒绝零删除、合法单项仅删一次、意图保全和删除后 RECOVERY_REQUIRED 对账。不得放宽任何保护性拒绝。

### C4 · 01 把回退证明绑定到同一快照

在测试开始时解析当前克隆的确定提交及 tree 一次。独立从 Git 对象清单和 blob 建立预期，精确扣除原 01 白名单的五项，证据目录只按完整目录边界匹配。另将同一快照完整物化到空私有副本，确认五项均存在，再仅在那里移除。比较全量剩余路径、类型、文件大小和原始 SHA-256，保留空目录处理的一致规则。必须保留 src/cli.ts、01 包书、02/03 及其他非切片内容。不能用还原结果反推期望或只比新旧树交集。D 上另核实际跟踪字节与受测快照一致，提交前预跑须说明工作差异。

在不同临时副本故意改一字节、添文件、漏文件和多删邻项，断言比较器分别检出。保留主树/linked 树、定位错误、导入零副作用及前后快照全部用例。旧 S01 `fe9446e924012c45ef198c2519c08fdb071712c9` 仅作历史依据，无须在新克隆回退。01 在设置进程 TMPDIR 后再读 tmpdir 会得到沙盒本身，清理应使用改写前保存的父身份，恢复本测试改过的环境。

### C5 · 02/03 独占夹具

每个文件在规范临时父下新建私有随机目录。03 自建互异的 B02、B03 对照根，02 单独创建自己的根。拒绝把外部变量或系统临时父本身当作获准写根。创建时以独立步骤绑定规范路径、当前用户、设备、inode、0700、目录类型及父子关系。使用前和清理时重新 lstat 与 realpath 对照冻结值。逐项变异身份、互换、错模式、同名替换、链接和父路径越界均应明确拒绝，核对界外哨兵与变更调用。禁止边检查边以当下 stat 覆盖期望。

02 的 33 例都要注册并执行。保留真实双树、身份键、精确 exclude 规则、幂等、补偿、漂移后禁止强回滚、旧引用只读与零审批。区分产品在 recovery_required 时保留现场和测试结束后的资源回收。先断言并取证 keepFixture 对象的残留、拒绝与零越界，再由夹具所有者在 finally/after 清理自建子树。登记从分配开始，覆盖部分初始化失败。保留 03 前后目录对照。身份不明不得递归删除，列明残留并阻断。

### C6 · 03 分开复核历史交付与日常回归

历史 S03 是一次交付的身份，无法同时成为新候选的 HEAD。保留原边界，分两层检验。

1. **历史原件**。在包含 I 历史的施工副本用 self_check 第 5 条核 J=`2d1f2252f17ccc98700ae0c8317a38fcff89bd99`、S03=`e05f023aefb3c1ed70d040018f72cec584133ad6`、两 tree、唯一父、仅增两件、包书精确 SHA-256。逐件从 S03 的 Git 对象复算旧包七个相对输入。其中两件正是本次拟改的 01、02 测试。另两项绝对名为历史外部记录，不在普通测试中打开。原件只读，不改旧摘要、不把新字节写成历史通过。
2. **默认套件每次执行**。在 03 测试内建立真实、无远端、私有的小 Git 仓 V′。由夹具创建者从独立预置字节、固定元数据构造父 J′ 和单父 setup S′，在受测核验之前冻结预期提交、两 tree、目录身份、七项清单及包书摘要。可按固定内容预算 Git 对象，或由建仓侧从已核输入独立生成并封存预期，随后独立读取 V′。严禁把被核目录当前 HEAD、tree 或现读 stat 同时当期望与实测。S′ 仅新增 03 包书，包书与旧件逐字节一致。只额外放入当前 `src/core/fixed-layout-custody.ts` 和 `tests/fixed-layout-custody.test.ts` 两个普通未跟踪文件，与实际受测源字节比对。
3. **来源迁移对照**。默认测试固定旧包书原始 SHA-256（见第 5 条命令），核 id、v1、C1–C9、13 项写集、空候选和七个确切仓内名。五件未改逐字节对旧包复算。另两件逐一核旧摘要与 01/02 原清单字段 `finalSourceDigests`、`sourceSha256` 的对应值，再对迁移后两份测试执行独立的新字节绑定与逐件换字节拒绝。建议在 03 测试单列经复核的两项新 SHA-256，明确只适用于新夹具，禁止运行时按待验文件刷新。七件全进 V′ 对照，覆盖漏件、错件和篡改。保留旧输入核对结果及新旧映射，不能只查哈希长度或忽略 tests 目录。
4. **验证边界**。让核验进程真实 cwd 在 V′，期望根由创建者另传。核真实根、HEAD、tree、父及父树、两件新增、索引和工作区无跟踪差异、全部未跟踪路径恰为指定两件。错 cwd、错根/基线/父/树、同树不同提交、包书/来源换字节、跟踪污染、第三件或少一件均须分别检出。用真实 Git 及隔离负例，防止前置失败掩盖目标分支。禁递归跑整套、加载历史实现或把 V′ 称为获签旧 V。日常测试不需要旧提交存在或访问仓外历史现场。
5. **当前代码**。判纯度、未接线及执行各业务用例必须针对当前候选，扫描实际 src、scripts 和 package.json，保留导入前后无副作用。不得只扫描精简夹具。保留 C1–C7 中角色/能力、对象与时间绑定、链完整性、签发前提、独立断源恢复、撤销优先、旧视图拒绝、磁盘故障及换头竞争的原有判断和零读写/零发布断言。27 例逐一对应，模拟结果只限夹具。

### C7 · 受管状态观测

M1 仍须经真实 `node src/cli.ts job status` 读取存活尝试。CLI 的 status 分支未把 --now 传给 jobStatus。后者接受 observedAtMs，缺省经 statusFrom 取 Date.now()。projectAttemptObservations 按最后有效活动或启动时间求非负空闲毫秒，时间也是输入。不得改产品时钟、截断精度、删字段、设宽容差或只比较部分 JSON。

由持久事件确定不早于最新事件的时刻 T。只给两次 status 子进程提供相同测试时钟，例如 Node 的进程局部 --import 预载，仅替换 Date.now，不接管 CLI、日志或输出。断言两次 exit 0、完整 stdout 字节一致，独立计算 idleSinceMs 精确值、state=running、versionSource=events、activePolls=0。再用同一日志及现有 jobStatus 的 observedAtMs 在活动后 30 和 60 分钟各自阈值前 1 ms 与阈值处核 suspectedIdle、notice 及精确时长。跨时刻保持状态版本、事件、outbox 和 ACK 存储内容不变，无轮询、通知或决策。保留受理先落盘、CLI 已退出而子进程仍存活、终止回收和新进程 recover 的原断言。

原 hang 仅存活 3000 ms。为防并发负载造成假失败，可在本例使用独立可控的假子进程和有界兜底，失败路径也须确认本例进程组已回收。不要扩大其他案例超时或依赖睡眠碰时机。

## 四、验证与证据

### C8 · 普通入口

使用 Node ≥24、Git、npm 和与锁文件匹配的离线依赖。由 lead 准备独立复制的验证环境，不共享对象、依赖硬链接或 alternates。隔离 HOME、FLOW_HOME、XDG、缓存和普通临时空间，屏蔽用户及系统 Git 配置、凭据、交互与网络。允许在一次性验证副本中运行套件原有的临时 .scratch 等行为，核对前后差异。不得把这些写入施工树或把无关残留归为交付。外部旧临时目录、专用环境变量、改 npm 配置绕过脚本和外部预装夹具均不得成为依赖。

**按阶段执行 JSON 的 self_check，序号从 1 开始。** 命令在相应仓根运行。PF_CI_BASE 仅是签发提供的完整 S，需 export 供清单命令读取。普通验证段移除该变量且无任何 PF_LAYOUT_*，不注入全局 NODE_OPTIONS、测试过滤器或专用启动器。

| 次序 | 执行处与合格条件 |
|---|---|
| 1–5 | S 开工前。先读状态，再验证包、HEAD、父及变更，逐行核对两件新增，复算历史 03。另核外部授权，命令自身不能验证签发权。 |
| 6–12 | 未改副本先红。修复后在隔离副本按下列命令跑定向、类型、文档和全套。提交 D 前预跑并固定源码和测试字节。形成 D 后在全新干净克隆复跑，先跑普通全量，其他命令不得为其准备环境。提交 F 前亦按 AGENTS 对拟交付快照预跑 check。 |
| 13–18 | 对照 S、D、F 分阶段核清单、完整差异、暂存、未跟踪、忽略项和每一提交。比较前后快照并记录原因，不能仅凭 status 空输出声称没有忽略项变化。 |
| 19 | F 上对 S 终检，保存完整 JSON、stderr、退出码、F/tree、回执 blob 与原始摘要到仓外，由 lead 保管。不得为写入终检结果再改回执。 |

```sh
node -e 'if(Object.keys(process.env).some(k=>k.startsWith("PF_LAYOUT_")))process.exit(1)'
node --test tests/archive-restore.test.ts tests/archive-inventory.test.ts
node --test tests/fixed-layout.test.ts tests/fixed-layout-init.test.ts tests/fixed-layout-custody.test.ts
node --test tests/managed-job-cli.test.ts tests/attempt-observation.test.ts tests/job-journal.test.ts
npm run typecheck
npm run docs:check
npm run check
```

定向与全量均须实际执行，exit 0，fail、cancelled、skipped、todo 全为零，pass=tests。逐一映射原案例及新增负例。旧文件级失败恢复 33 例，同一测试版本按原分母计算至少 1459−1+33=1491 例，再加新增用例。数量不能替代断言审查。记录每组数量和差异原因。保留原失败与所有复跑，禁改脚本、删测、skip、todo、only、按运行环境短路、吞错、伪造或只报最后成功。超时、无权限、缺依赖、污染及任何无关失败都须披露并阻断，不能扩写集。

### C9 · 证据清单与回执

- `verification.md` 按 C1–C9 记录可核事实。含执行者和会话、环境和隔离方式、时间、S 及受测文件指纹、命令、退出码/信号、关键输出、首败、复跑、逐项覆盖迁移、负例与清理。列出脱敏原始日志的外部保管引用、大小和 SHA-256。仅在本文件内收录必要摘录，禁止额外仓内日志。仓外原始记录由获权保管席捕获，不能给 builder 添加任意路径写权。
- `manifest.json` 含 taskId、planVersion=1、setup=S 全值、执行者、时间、files。每项为仓相对 path、原始 bytes 和小写 sha256。恰为六个改动文件和 verification.md，七项唯一、无链接。排除自身、回执和未来 OID。独立从写集、Git 和磁盘枚举核实，不能按清单自报判断完整性。在自建临时副本分别验证漏项、多项、重复、改字节和越界均非零退出，路径拒绝先于越界读取。
- 只在明确授权后本地提交。S→D 单父为六 M、两 A。D 实测结果与预跑字节逐一核对，D 后产生的验证事实由回执和仓外记录承载。F 仅 A 回执，清单原始 SHA-256 写入回执。不得预报 F、amend、回填历史、伪造失败版本或为获得干净状态强清。终检要求 exit 0、ok=true、summary.errors=0、summary.warnings=0、stderr 无警告。

```sh
node src/cli.ts check-return --task=docs/engineering/tasks/PF-CI-REPAIR-01.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-01.md --base="${PF_CI_BASE:?}" --json
```

按仓内同类任务用以下十节，替换所有说明后交付。建议与结论分列，可在“需要决定”节中单列建议。无 D 时不得伪填版本，由 lead 在外部登记阻塞。无未验证须明写“无”，不得自报正式通过。

```markdown
---
title: PF-CI-REPAIR-01 交付记录
doc_type: delivery_receipt
status: <READY_FOR_REVIEW 或 BLOCKED>
owner: <实际 builder 与可核会话>
last_verified: <实际日期>
verified_against: <实际受测 D 的完整 OID>
---

## 一句话结果
写技术结果与范围。
## 变更文件
逐行用反引号列 S 到 D 的八个实际路径。CR-12 排除回执自身。
## 逐条判据结论
逐项写 C1 至 C9 的结果、证据位置与限制。F 终检待外部核验。
## 验证证据
按先红、后绿顺序列命令、退出码、关键输出、D 与清单 SHA-256。
## 未验证
列未运行项、影响及补证条件。
## 自决记录
一行一项，写决定、理由、影响。无则写无。
## 需要人工复核
列需独审的身份迁移、边界、时钟与证据。无其他项写无新增。
## 经验系统交付检查
说明采用、未采用及理由、新增情况。
## 本次发现
无新增写无新增。有则每行以短横线起，按字段名、冒号、非空值记录触发信号、一句话结论、证据、适用范围、失效条件、复核日期。
## 需要决定
列待裁决事项与建议。无则写无。
```

## 五、经验、文档与停止点

据 lead 提供的此前三次三源检索记录，合并 entries=[]。operator.state=ok，entries=7 是库条数，project 无命中。kit.state=unavailable，06-通用经验目录不存在，未能检索。无注入项，派发前由 lead 核对本任务检索。 若需通用提案，先在回执交代，报 lead 另行处理白名单外材料，不越权改库。本片无接口、合同或配置变更，既有文档不更新。独审应独立核对旧输入与当前断言、变异反例、实际写集、D 的干净克隆及 F 终检。失败保留原件并停止采用该隔离候选，不回写来源。技术复核不授权 gate、合入、发布或 E1 开工。
