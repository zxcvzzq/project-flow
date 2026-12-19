---
title: PF-LAYOUT-02 固定布局 2b · 夹具内可逆初始化、身份绑定、本地排除与旧引用只读核验
doc_type: task
status: PREPARED
author: Astra
owner: builder
reviewer: lead
risk: L3
review_level: L3
plan_version: 1
verified_against: ef530433d8c5b1f76b9ad902b8813803d16472c7
authoring:
  seat: Astra
  output_ref: 01a28c55-f08d-7751-87ae-e99cba598c2c/PF-LAYOUT-02/v1
  content_sha256: 9664b53fe94d579bb5c930233bd782b756633811bfb497bef8d3ea35870ec97f
---

# PF-LAYOUT-02 固定布局 2b · 夹具内可逆初始化、身份绑定、本地排除与旧引用只读核验

**prepared draft，未签发，不能据此开工。** Astra 只起草。具体施工者待 lead/负责人指定。下列步骤和命令仅供后续获派 builder 执行，正式 gate、合入、发布及例外仍归负责人决定。

## 1. 背景、目标与依赖

01 的独立只读审计给出 ACCEPTED，lead 已采纳该隔离技术交付。01 提供合同、登记、词法函数和只读 Git 定位，未创建 .pf、安装排除或迁移。合同仍标 draft_unsigned，登记的 proposed 项没有自动生效。02 从合同第 6 节停止表的 2b 行开始，止于夹具证据和另行独审。

仅落实 PF-FIXED-LAYOUT-v2 第 6 节第 2b 片。新增不接线的核心协议和测试，核心决定身份、边界、只读引用、增补、验证与撤销顺序。唯一实际写盘适配器限测试私有自建夹具，证明可逆、无污染、排除可核验且越界拒绝。缺证保持关闭，真实项目无写入口。

- 候选为 `/private/tmp/pf-layout-02.gDbciC/repo`，分支 `layout/pf-layout-02-setup`。输入来自 `/private/tmp/pf-layout-01.xK9dbP/repo` 的 `layout/pf-layout-01-setup`。起草时两树均为 `ef530433d8c5b1f76b9ad902b8813803d16472c7`，tree 为 `95cbe58373209d01835fa1ca9e7e85b9ffc0522c`。两者均非 main。
- `repo.head` 与本书前言 `verified_against` 仅标识已知输入 I。setup S 留待 lead 提交包书后绑定。实际内容提交记为 D，随后仅新增回执的提交记为 F，四者分开记录。
- 风险及评审等级取 L3，涉及文件访问、Git 共享管理区、授权边界及恢复。要求非实现者另行只读复验。任何技术结论均不升级为产品写入许可。
- Astra 起草，owner=builder 只占角色，具体人选由 lead/负责人另定。lead 核对范围、判据、依赖、输入原字节、单写者和独审分离。起草者和施工者均不得充任独审。
- 另有授权后由 lead 在 I 上仅提交精确包书形成干净 S，仓外 issuance 绑定 id、版本、路径、分支、S 完整 OID、原件引用及各自 SHA-256、执行席、夹具范围和本地提交权限。施工席不能替换权威输入。缺项或漂移即停。
- 外部提供 PF_LAYOUT_BASE=S。delivery.base 的 HEAD 仅为启动解析表达式，开工对照外部 S 全值并一次冻结。不得以 I、01 的 setup、交付 HEAD 或分支名替代 S。最终 check-return 显式传 S。
- lead 另备仓外私有验证环境、可信离线依赖、完整历史验证副本和隔离的 Git/Node 环境。施工席仅在另获明确授权后可在指定分支按白名单本地提交内容与回执。无授权即停，不借 requireCommit 推定权限。

### 只读输入

lead 提供下列原字节的只读引用，相对路径按 I 核对。仓外审计和裁决也必读，不能把这些绝对路径编入模块或测试。

| 材料 | SHA-256 |
|---|---|
| `docs/engineering/plans/PF-FIXED-LAYOUT.md` | `7b099ee1a0413ec33fad512686ea090ee085dfa876b01bcc26f856635301e7b4` |
| `src/core/fixed-layout.ts` | `53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a` |
| `tests/fixed-layout.test.ts` | `8e271525de24c51847e76001c96b2c6e60a0f0c829d47152bc526cee70cd5ac1` |
| `/private/tmp/pf-layout-01.xK9dbP/audit/PF-LAYOUT-01-AUD.unsigned.md` | `069a8e3479f8af6d3c4cd2de916492669c89454fb34b2f9d0e61dd45e8341163` |
| `/private/tmp/pf-layout-01.xK9dbP/LEAD-ACCEPTANCE.md` | `e8b893c3531be6bbc4000931dc6f0ac55bb170f589ad873af4247766a09167e0` |

仓内必读文件如下，包含 S 新增的两件包书。重点核对合同第 3 至 6 节和附录根表、01 审计第 8 节、两套身份 API 和回执规则。

- `AGENTS.md`
- `.flow.json`
- `docs/engineering/plans/57-PF合同冻结与门禁证据链.md`
- `docs/engineering/plans/PF-FIXED-LAYOUT.md`
- `src/core/fixed-layout.ts`
- `tests/fixed-layout.test.ts`
- `docs/engineering/tasks/PF-LAYOUT-02.task.json`
- `docs/engineering/tasks/任务书-PF-LAYOUT-02.md`
- `docs/kit/08-角色卡/builder.md`
- `docs/kit/00-核心规范/任务状态与完成定义.md`
- `docs/kit/01-模板/交付记录.md`
- `docs/kit/00-核心规范/回执与证据规范.md`
- `docs/kit/00-核心规范/工程质量与风险分级.md`
- `docs/kit/00-核心规范/安全与可信输入.md`
- `src/core/agent-runs.ts`
- `src/core/job-journal.ts`
- `src/core/authoring.ts`
- `src/core/task-package.ts`
- `src/commands/check-return.ts`
- `src/core/rules.ts`
- `package.json`

起草摘要沿用 01 口径。仅删除 task 的 `authoring.content_sha256`，递归排序对象键，数组保序，紧凑 UTF-8 无尾换行，计算 SHA-256。任务书前言与包使用同一规范摘要。包、书原字节各另算 SHA-256。输出引用仅标识会话、任务和版本。解析成功和哈希一致不能认证作者、证明来源不可替换或代替审批。lead 在仓外核对来源、写权限和父目录替换能力，变更原件则退 Astra 升版，禁止用自动 brief 覆盖原书。

## 2. 封闭写集与非目标

获派后施工仓只准新增以下 13 个普通文件及必要的任务专属证据目录。前两件为未接线模块和测试，第三件为实际施工者回执。目标已存在、路径别名、链接或不明目录均停。

- `src/core/fixed-layout-init.ts`
- `tests/fixed-layout-init.test.ts`
- `docs/engineering/tasks/交付-PF-LAYOUT-02.md`
- `docs/engineering/evidence/PF-LAYOUT-02/scope.md`
- `docs/engineering/evidence/PF-LAYOUT-02/identity.md`
- `docs/engineering/evidence/PF-LAYOUT-02/boundary.md`
- `docs/engineering/evidence/PF-LAYOUT-02/exclude.md`
- `docs/engineering/evidence/PF-LAYOUT-02/transaction.md`
- `docs/engineering/evidence/PF-LAYOUT-02/legacy.md`
- `docs/engineering/evidence/PF-LAYOUT-02/isolation.md`
- `docs/engineering/evidence/PF-LAYOUT-02/verification.md`
- `docs/engineering/evidence/PF-LAYOUT-02/manifest.json`
- `docs/engineering/evidence/PF-LAYOUT-02/attempts.jsonl`

白名单外全部禁写。另列重点禁区如下。

`HANDOFF.md`、`AGENTS.md`、`.flow.json`、`.gitignore`、`.git/**`、`.pf/**`、`.scratch/**`、`.worktrees/**`、`.backups/**`、`gate.json`、`models.json`、`models.example.json`、`package.json`、`package-lock.json`、`tsconfig.json`、`tsconfig.build.json`、`node_modules/**`、`dist/**`、`src/cli.ts`、`src/commands/**`、`src/core/fixed-layout.ts`、`tests/fixed-layout.test.ts`、`src/core/agent-runs.ts`、`src/core/job-journal.ts`、`src/core/authoring.ts`、`src/core/contract-seal.ts`、`src/core/task-package.ts`、`src/core/home.ts`、`plugin/**`、`skills/**`、`scripts/**`、`docs/kit/**`、`docs/engineering/plans/**`、`docs/engineering/tasks/PF-LAYOUT-01.task.json`、`docs/engineering/tasks/任务书-PF-LAYOUT-01.md`、`docs/engineering/tasks/交付-PF-LAYOUT-01.md`、`docs/engineering/tasks/PF-LAYOUT-02.task.json`、`docs/engineering/tasks/任务书-PF-LAYOUT-02.md`、`docs/engineering/tasks/README.md`、`docs/engineering/evidence/PF-LAYOUT-01/**`、`docs/engineering/evidence/index.json`、`docs/engineering/evidence/gate-latest.json`、`docs/engineering/evidence/runs.jsonl`、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/quota.jsonl`、`docs/engineering/evidence/model-feedback/**`、`docs/engineering/ledger/**`、`docs/engineering/experience/**`、`docs/engineering/review/**`、`docs/engineering/audit/**`。

- 施工白名单只限全新普通文件，其他一律只读。禁动 main、原候选、01、包书、真实仓库、共享配置、模型、账本、HANDOFF、生产和真实交易。禁止在施工树、验证副本根或用户项目建 .pf、安装排除或改 Git 配置。
- 被测写入仅限测试私有适配器持有的本轮自建临时夹具。授权前零写，缺证或边界不明即拒绝。路径前缀、环境变量、开关、元数据、摘要或 Git 定位均不能授权。禁止触及真实凭据、远端或网络。
- 禁止真实派单、gate、push、合入、发布、自动提交、清理共享目录或改写历史。R1—R6 命中、目标冲突、身份漂移、不可证回滚或越权立即停报 lead，保留首败和现场，不扩权自修。
- 不补造经验、签名、waiver、OID 或审计结论。须交 GEN 时先记六字段并停报，另包或由 Astra 升版经审核后处理。
- 不改 01 合同、登记表、分类器、定位器或测试。AUD-R01 P2 的原模块修复另案。不开通用路径读写、初始化命令或真实 Git 排除安装。
- 不做第 3 片作者原件、批准、备份或签发流水。E1 保持 BLOCKED，不改 brief、dispatch、run、run --managed 四入口，不批准旧包、补签或豁免。
- 不接 CLI、plugin、MCP、观察端、普通或受管运行，不改账本算法、写路、在飞状态或非 Git 语义。不做证据产品、导出、备份恢复、清理或迁移存量。

除另行授权的白名单暂存和本地提交外，施工仓 Git 管理区完全只读。只读查询禁可选锁。下文装置准备、测试临时物与撤销只属于获准仓外一次性环境，不扩展交付写集。

真实项目默认拒绝，不探测任意用户路径。本片无真实授权模式。以后启写需另包核验主体、精确根、对象与动作、基线、有效期、撤销和并发保护，并与合同席位取交集。W/layout 写席为 O，G/exclude 为 G 或 O。builder 只模拟夹具操作，不继承真实权限。旧件维持 candidate-not-approved 或原存档状态，本片批准数为零。

## 3. 最小协议与假设

### 3.1 夹具所有权

1. 在 `src/core/fixed-layout-init.ts` 实现类型、严格解码、身份核对、边界、旧引用校验及初始化与撤销状态转换。核心决定步骤顺序、重验条件和错误，接收快照或受限操作接口。不得暴露任意路径写函数、默认磁盘写适配器、导入时探测或环境自动启用。测试必须调用这套协议，不能另写一套决策逻辑代替核心。
2. 真实变更适配器只在 `tests/fixed-layout-init.test.ts` 内部，不导出。lead 预先指定本轮私有仓外临时父目录 B，核准实路径、设备、inode、所有者和权限，确保与源码、真实仓库、权威输入、共享 HOME 互不包含。只在 B 内显式 mkdtemp 新建 `pf-layout-02-<随机>`，记为 X，权限 0700。不能采用已有目录、任意 TMPDIR、路径前缀或一个标记文件。无合格 B 时只做无写拒绝，不能把未运行的集成用例算通过。
3. 由创建 X 的测试闭包私有持有本轮能力及独立记录，绑定 X 实路径、设备及 inode、创建代次、固定子根、允许操作和有效期。按对象身份核验，不接受序列化重放。实例关闭即失效。不得提供接管现成仓库的工厂。缺能力、伪造、跨实例或起点越界在 Git 和目标 I/O 前拒绝。装置准备先核准 B，施工写入另受 S 与白名单约束。
4. 在 X 内准备全新无远端非 bare 主树 W、相邻 linked 树、中文及空格子目录、隔离 HOME/FLOW_HOME/缓存、合成 O 根和目标边界外哨兵。仅装置准备可在自建仓 init、用临时身份做一次样本提交、worktree add、预置旧件及负例。每个破坏性负例用新实例。被测变更仅限 W 的 .pf 单目录及 layout.json、Git 实际解析的本地 exclude、这两文件的独占同目录临时物。不能改索引、配置、hooks、.gitignore 或创建其它布局。
5. 隔离子进程固定可信工具路径、环境白名单，禁止网络、交互、签名、模板 hooks、全局/系统配置、过滤器、文件监控与可选锁。清除 GIT_DIR、GIT_WORK_TREE、GIT_COMMON_DIR、索引、对象及配置注入，覆盖既有 API 读取 process.env 的情况。Git 用无 shell 参数数组、明确 cwd、有界时间和输出。只支持已知装置配置、指针及登记，先核对这些文件及父级与准备快照，再运行 Git。遇 include、重定向、额外工作树或不可证拓扑停，不能让 Git 代为越界读取。

### 3.2 元数据与身份

仅支持无 origin 的常规主树和已登记 linked 树。每次用 `locateLayoutWorkspace` 对照创建时独立记录的根和原生 Git 结果。C 为当前 checkout，各树 gitDir 相异，W 和 commonDir 相同。只在本拓扑核实 commonDir 确为 W 的管理目录，linked gitDir 属同一管理区。登记不明、重复或矛盾即拒绝。W/layout 由 `generateLayoutPath('layout', {})` 与 W 分类交叉确认。词法命中没有授权效力。

本包建议采用以下夹具 v1 精确字段，生产持久格式仍待另审。

| 字段 | 来源与限制 |
|---|---|
| `schemaVersion`、`layoutVersion` | 均为整数 1，后者与 W/layout 登记项版本相等。合同 v2 与任务 v1 独立。 |
| `workspaceRoot`、`commonDir` | 经实测的规范绝对目录，仅比较相等。禁止按文件内容选根、重定向或补建。 |
| `workspaceId` | 在布局文件之外由装置独立生成并持有的 32 位小写十六进制标识。两树一致，另建实例须不同。 |
| `project` | 独立指定的合成项目名，1–64 位 ASCII 字母、数字、下划线或连字符。不写 .flow.json。 |
| `cloneKey` | 取既有 `runnerLedgerPaths(W, isolatedOptions)` 的 root 末段，须为仓外分区且 inWorktree=false，只核对返回值，不建账本。 |
| `projectKey` | 独立证实无 origin 后用 `deriveProjectKey({commonDirToplevel: W, project})`，核对 64 位小写十六进制。Git 查询失败不能当成无 origin。 |

不得复制算法、互换键或将键当凭证。按表中顺序紧凑 UTF-8 JSON 加一个 LF，上限 16 KiB。严格解码、字段校验、重编码逐字节比对。拒绝重复、未知、缺项、类型错误、截断、非规范编码及不支持版本。排除运行状态、凭据、分支、HEAD、时间和日志。

预览、初始化、复读、旧引用访问及撤销前，均从独立上下文重验相关身份。物理根或管理区替换、登记变化、项目或任一键变化、实例关闭、能力过期或快照漂移使原计划失效。同路径重建也拒绝。旧引用读取不依赖已有 layout.json。已有 .pf 只接受本实例可证、仅含预期文件、规范字节一致且排除完整的幂等复核。未知空目录、孤儿、损坏状态或排除丢失均停，禁止自动修补或接管。

### 3.3 根边界和六类旧引用

- 实根和相对名分型。显式绝对实根只与装置中的根逐个等值匹配，允许中文和空格。相对名在拼接、折叠或解码前拒绝空串、空段、点段、父段、斜杠开头、盘符、UNC、反斜杠、空白、NUL、C0、DEL、C1 控制字符和编码别名。不做宽松解码或修正。只允许合同固定目标或逐件绑定的精确名字。按路径段核对包含关系，拒绝 .pf-old、同前缀邻居、大小写别名及根混用。
- 先验根身份，再逐级 lstat，已有父级须为核准真目录，检查实路径、设备、inode 和所有者。拒绝中间或末端软链、悬链、非普通文件、文件 nlink 非 1、跨设备、缺证和不支持的文件系统。仅明确允许缺失的新目标可缺失，拒绝时不得探写、建锁、建临时物或建目录。打开文件用 no-follow 和 fstat 对照，按上限读取，变更及撤销前再核父目录、目标和快照。故障替换在夹具内两处间模拟，不指向真实文件。
- AUD-R01 是 01 的非阻断 P2。`src/core/fixed-layout.ts` 第 2976–2977 行未显式先检 U+0080–U+009F，审计样本仍全部拒绝，原因可能落入 unknown 或槽错误。02 新边界对 32 个码点逐个先拒绝，含 U+0085，验证静态与动态形状，另验合法普通字符。不得依赖旧错误码授权，也不改 01 或声称 P2 已关闭。如必须修原模块才能推进，停报另案。
- 旧引用仅限装置私有清单。每条由预置时独立冻结 `kind、rootKind、rootIdentity、projectKey、workspaceId、relativeFile、bytes、sha256`，并限定一次只读核验用途。调用方只选既有引用，不提供新根或任意后缀。C 的 old-runs、old-quota 只读当前已绑定 checkout 的 `docs/engineering/evidence/agent-runs.jsonl`、`quota.jsonl` 同目录文件。W 的 old-worktrees、old-scratch、old-backups 分别绑定原有 .worktrees、.scratch、.backups 中一个明确样本。O 的 old-external 只读独立绑定的合成外部根下具名样本。六类都保持 describe-only，不能用登记表生成、按当前 W 重推、按 sourceId 猜目录、遍历或回退。
- 单件上限 64 KiB，打开前查类型和大小，从同一只读描述符最多读上限加一字节，前后 fstat 并核对独立长度和 SHA-256。只返回类别、匹配状态、大小和摘要，失败仅给脱敏阶段和原因。禁止返回句柄、有效落点、正文或可执行对象。即使内容像已批准旧包，也不进入 E1、不恢复运行、不改时间戳、不补写清单或账本。

### 3.4 Git 排除的验证范围

1. G/exclude 保持 describe-only。分别从主树和 linked 树运行 `git --no-optional-locks rev-parse --path-format=absolute --git-path info/exclude`。两者均须指向同一个已核准 commonDir 下的 info/exclude。用 Git 输出选址，用装置实根独立核对。禁止拼接 C/.git 猜址。只支持已有安全 info 目录，目标可为缺失或单链接可读普通文件，超过 64 KiB、不可读、格式不明或权限不可保留即拒绝。
2. 本地规则影响同仓所有工作树。先枚举且仅接受预置两树。各树检查 `git --no-optional-locks ls-files --stage -z -- .pf`、HEAD 树、暂存差异、现有文件及忽略来源。任一树有 tracked、暂存含删除、大小写冲突或未知 .pf 直接停。专门测试 linked 树已有内容不能被静默隐藏。禁止改 .gitignore、core.excludesFile、config、hooks 或全局设置。
3. 仅准增补根锚定 `/.pf/`。持有原文件存在性、字节、摘要、权限和对象身份。不存在按 0600 独占创建。原件逐字节作前缀，不重排、不改注释、不改旧行尾。缺末尾换行时先补分隔，沿用一致的 LF 或 CRLF。已恰有一个有效同源精确规则则不改。重复、否定、宽泛覆盖、其它来源或无法判定的冲突拒绝，最小实现可只支持注释、空行、已知无关安全规则及目标行，明确列出拒绝域。
4. 写入排除后、发布 layout 前及发布后在两树分别核验。`git --no-optional-locks check-ignore -v --no-index -- .pf/layout.json` 应退出 0，逐字段解析实际来源、行号、精确模式与路径，固定在各自 checkout 根执行并按 Git 的来源表示核对到同一 G 文件。用第二个虚拟路径 .pf/probe 交叉核验。`.pf-old/probe`、`sub/.pf/probe` 分别查询应退出 1 且无命中。验证正常 status 与未跟踪哨兵可见性，不能仅看退出码或 --no-index。Git 非预期退出、超时、截断、错误来源或路径均不得报成功。负例在装置期预置，不在 linked 根创建第二份元数据。

### 3.5 状态、原子操作和恢复

| 状态 | 进入条件与观测 |
|---|---|
| `refused` | 预检失败，返回阶段和原因。目标变更调用数为 0，含临时物、锁和探写。 |
| `planned / unchanged` | 预览只读。已绑定且内容与有效排除均一致时零写，不能为既有物取得删除权。 |
| `applied` | 排除经双树验证，唯一元数据已发布并复读，返回本次内存变更记录引用。对外写入仍关闭。 |
| `rolled_back` | 显式撤销或写后故障，经逆序补偿和完整复验恢复。记录原错误及发生过的写入。 |
| `recovery_required` | 对象失配、未知新增物、撤销能力失效或补偿失败。停止后续动作，报告剩余差异，隔离现场交 lead。 |

预检先完成所有可先验判断，保存前像。每个变更点再核能力、父目录和目标。仅限私有、单写者、本地同卷。采用同目录独占随机临时文件、限制权限、写全并同步、关闭、校验，发布后复读。新目标用不覆盖的原子发布方式，例如同卷 link 后去除本次临时名并复查 nlink。既有 exclude 仅在单写者前提和前像复核后同目录原子替换并保持模式，禁止截断原件。先装并验证排除，再独占建 W/.pf（0700）和发布 layout.json（0600）。不能预先在未排除位置落元数据。

从第一处可能变更开始记录每一步所有权、前像、预期后像和实际结果。故障覆盖临时写入、同步、排除发布与验证、建目录、元数据发布与复读、撤销各节点。回滚前先核整组后像，再逐步重核。只撤本次拥有且仍一致的临时名、文件和空目录，最后原样恢复 exclude 或仅移除本次新建文件。既有规则不动。重复撤销不得二次删除。模拟外来内容、锁争用、替换和补偿失败时禁止删他人文件、强解锁、覆盖漂移或递归清空。保留证据后只允许收尾自己创建且已确认安全的成功夹具，恢复待定现场不能清理。

**威胁模型与停止点。** 防范误传根、错绑、静态链接、坏元数据、普通漂移、陈旧计划、操作中断和可控故障。信任测试进程、Git 可执行文件、专有目录及单写者条件。进程内能力、路径复核和摘要不提供身份认证或防篡改保证。Node 路径检查和 rename 之间仍有竞态，两个文件不能跨目标原子提交。恶意同 UID 并发、挂载替换、掉电或 kill 后自动恢复、ACL/xattr、其它平台和真实仓均未证明。不能排除这些条件时禁写。异常遗留仅保全和报告，不在本片实现自动恢复器。

## 4. 逐条判据与证据

C1–C7 均由新的定向测试执行，测试名带对应编号，以装置已知值及原生 Git 输出为独立预期。C1 的 S 和写集检查、C8、C9 另用第 5 节命令和逐件复算。每条证据引用 attempts.jsonl 对应尝试序号。

### C1

核准仓外绑定、I→S 仅新增同版包书、两个 blob、施工路径/分支和单写者。新进程导入无副作用，无现有入口接线。用合成错值验证缺凭据、错根、过期、伪造及重放在目标探测前拒绝，记录原因和零写调用，不改真实输入。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/scope.md`。

### C2

真实无远端临时 Git 主树与 linked 树各取根及子目录，含中文与空格。独立核对 C、W、gitDir、commonDir 和两种既有键，四起点对应同一份规范元数据。换项目、换克隆、同路径重建、错键、坏版本、重复或多余字段、截断及异树复制均拒绝，不重绑、不覆盖。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/identity.md`。

### C3

只让固定目标及逐件绑定的旧文件通过。逐项拒绝错误根、近似前缀、点段、盘符/UNC、反斜杠、控制字符含 U+0080–U+009F、链接父级或末端、硬链接文件、特殊文件及预检后替换。记录打开和变更轨迹，界外哨兵不读载荷也不改写。AUD-R01 原模块另案。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/boundary.md`。

### C4

用 Git 解析并交叉核验实际 info/exclude。保留原字节和权限，仅按需增补一次 /.pf/。两树用 check-ignore 的来源、行号、模式、命中路径及正常 status 证明根命中、相似名与嵌套不命中。覆盖已有规则、缺末尾换行、重复调用、冲突、已跟踪/暂存、异常管理路径与 Git 失败，缺证不发布元数据。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/exclude.md`。

### C5

从主树或 linked 起步，先证排除再发布唯一 W/.pf/layout.json，复读一致，再次调用零写。凭本次变更记录撤销，恢复字节、模式与缺失状态，保留原规则。逐阶段注入失败验证逆序补偿。遇并发漂移或恢复失败返回需人工恢复，保留现场，禁止覆盖、强删或自动重试。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/transaction.md`。

### C6

无 .pf 时也能按独立绑定读取合成旧引用。覆盖 C 两类、W 三类、O 一类，实读具名普通文件并核对大小与摘要。无绑定、身份或摘要漂移、跨域、超限、坏链接及伪旧包拒绝，不猜目录、不迁移、不返回写句柄或审批，零旧包放行。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/legacy.md`。

### C7

比较装置建好后的完整快照和操作轨迹。拒绝、只读、幂等零变更调用，成功仅有声明的 W/G 差异，正常撤销及可恢复故障回到基准。异常补偿单列残留。两树、Git 管理数据、隔离 HOME/FLOW_HOME、旧件与界外哨兵无非预期改动，无锁、临时物或第二个 .pf 遗留。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/isolation.md`。

### C8

保存首败、可执行的行为红例、每次复跑及最终通过证据。定向、01 回归、typecheck、完整 check 和 docs:check 在隔离验证副本退出 0，不弱化或跳过。逐提交、暂存、未跟踪及忽略项均核对，写集外零差异，受测字节与交付一致。缺依赖、超时、污染或版本漂移不得报通过。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/verification.md`。

### C9

逐件复算证据清单，在临时副本证明漏件、多件、改字节或越界可检出。十节回执绑定实测内容提交与清单摘要，核对 CR-12 实际路径。最终对外部冻结 S 运行 check-return，要求退出 0、ok=true、错误及警告均为零且 stderr 无警告。自检不代替独审、启写授权或正式 gate。

证据见 `docs/engineering/evidence/PF-LAYOUT-02/manifest.json`。

快照应在准备或故障注入后、被测操作前采集，另在每阶段后取样。记录两树含忽略项的目录清单、类型、模式、大小、摘要、链接目标、HEAD、status、登记、索引、配置、实际 exclude、隔离家庭目录、旧件和哨兵。不把读取引发的 atime 或原子替换导致的 inode 变化当作原字节恢复失败，另记这些差异。结合变更适配器轨迹和代码复核排查先写后删，单凭最终状态为空不能证明零写。模拟探测仅作失败注入，不能替代真实 Git 正例。


## 5. 未来执行与复核命令

### 5.1 施工仓启动检查

先在仓外核对 lead 的授权、版本、实际执行席、两个原件及其独立摘要、依赖、隔离根和保全安排。以下仅为校验命令，不能产生授权。使用已隔离的 shell，逐条记录结果，任一不符即停。

~~~sh
set -eu
export GIT_OPTIONAL_LOCKS=0
test "$(pwd -P)" = /private/tmp/pf-layout-02.gDbciC/repo
test "$(git rev-parse --show-toplevel)" = "$(pwd -P)"
test "$(git branch --show-current)" = layout/pf-layout-02-setup
I=ef530433d8c5b1f76b9ad902b8813803d16472c7
test "$(git rev-parse --verify "${PF_LAYOUT_BASE:?}^{commit}")" = "$PF_LAYOUT_BASE"
start_head=$(git rev-parse --verify HEAD)
test "$start_head" = "$PF_LAYOUT_BASE"
test "$(git rev-list --parents -n 1 "$PF_LAYOUT_BASE")" = "$PF_LAYOUT_BASE $I"
export PF_LAYOUT_BASE
readonly I PF_LAYOUT_BASE start_head
state=$(git status --porcelain=v1 --untracked-files=all)
test -z "$state"
git status --porcelain=v1 --untracked-files=all --ignored
git -c core.quotePath=false diff --name-status --no-renames "$I" "$PF_LAYOUT_BASE"
for p in docs/engineering/tasks/PF-LAYOUT-02.task.json docs/engineering/tasks/任务书-PF-LAYOUT-02.md
do
  git ls-tree "$PF_LAYOUT_BASE" -- "$p"
  test "$(git rev-parse "${PF_LAYOUT_BASE}:$p")" = "$(git hash-object --no-filters "$p")"
  shasum -a 256 "$p"
done
node src/cli.ts auto status --task=docs/engineering/tasks/PF-LAYOUT-02.task.json --json
~~~

I 到 S 必须恰为两件新增普通文件，确认模式、哈希与外部原件一致。保留包括忽略项在内的初始清单，核对所有白名单目标都未占用。auto status 仅作观察。以后换 shell 从同一外部 issuance 恢复并导出 S，禁止再次按当前 HEAD 赋值。

### 5.2 隔离验证副本

初查 02 仓时未见 node_modules，恢复后复核已见该忽略目录，来源和可用性未验证。不要复制、改写或默认信任它。01 回归还需要历史对象 `fe9446e924012c45ef198c2519c08fdb071712c9`，既有全套测试会产生 .scratch 等临时物。由 lead 先提供**独立、无共享 Git 管理区和可写硬链接**的仓外一次性验证副本 V，含 S 的完整历史和与锁文件相符的离线依赖。V、B、施工仓互不包含。只将受测的白名单源码和测试字节同步到 V 对应位置，逐件核对摘要。不能在交付树安装依赖、写缓存或运行会污染它的全套测试。V 根也不能作为被测初始化对象。

在 V 上使用 Node ≥24，预设独立 HOME、FLOW_HOME、XDG 目录、npm 缓存和 TMPDIR。将核准 B 作为本轮测试专用父目录显式传入，例如 `PF_LAYOUT_FIXTURE_PARENT`，同时核对独立的装置记录，不信任环境变量本身。所有副作用限制在本轮私有环境，无法约束即停。仅有一台机器或同一账号不证明独立性。

先写定向反例并运行，保留首次非零、输出和原因。若首败为缺模块或加载失败，在最小可导入骨架上另留真实行为断言失败。然后实现、复测，全程按次追加。以下命令分开运行，预期红例单独捕获退出码，禁止用忽略错误的方式串成成功。

~~~sh
test "$(pwd -P)" = "${PF_LAYOUT_VERIFY_ROOT:?}"
test "$(git rev-parse --verify HEAD)" = "${PF_LAYOUT_BASE:?}"
git cat-file -e 'fe9446e924012c45ef198c2519c08fdb071712c9^{commit}'
node --version
npm --version
git --version
node --test tests/fixed-layout-init.test.ts
node --test tests/fixed-layout.test.ts
npm run typecheck
npm run check
npm run docs:check
shasum -a 256 src/core/fixed-layout-init.ts tests/fixed-layout-init.test.ts
~~~

最终五条验收命令须全部正常完成。记录用例总数、通过、失败、跳过、取消及超时，确认真实集成分支发生。禁止删例、只筛绿例、降阈值或把中断写成 0。记录测试前后 V 变化与 D 中受测文件的字节对照。docs:check 只证明既有检查覆盖的快照及版本。缺历史、依赖、时间或证据则报告未验证并停，不自动安装、切换仓或补签。

### 5.3 证据、交付及最终基线

1. `attempts.jsonl` 一次尝试一条，含序号、执行席、时间、环境与版本、命令、cwd 代号、S、受测摘要、阶段、退出码、信号、关键输出及失败原因。未取得退出码用 null 并写明中断。保留首败、所有重试和脱敏原始输出，可用 JSON 字符串转义保留换行，不泄露凭据、用户路径或旧件正文。
2. `manifest.json` 记录 taskId、planVersion、setup、源和测试的 SHA-256、执行者及 files。files 恰含 8 个判据 Markdown 和 attempts.jsonl，各列证据目录相对文件名、字节数和 SHA-256。只核单层普通文件，拒绝重复、缺失、多余、分隔符、链接及摘要不符。清单不收自身、回执和未来提交号。回执另记清单摘要。在清单中用 sourceSha256 按仓内相对文件名索引两份受测摘要，files 条目字段为 path、bytes、sha256。将合成清单的缺项、额外项、改字节与越界负例放在 X 中演练，禁止改真实证据制造反例。
3. 在施工仓用下列只读命令复算。前提是先逐级确认父目录在施工仓内且无链接。负例在 X 中传入同结构样本复用同一核对逻辑，必须失败。核验结果由 lead 独立留存，避免循环回填。

~~~sh
node --input-type=module <<'NODE'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const dir='docs/engineering/evidence/PF-LAYOUT-02/'
const names='scope.md identity.md boundary.md exclude.md transaction.md legacy.md isolation.md verification.md attempts.jsonl'.split(' ')
const read=p=>{
  const s=fs.lstatSync(p)
  assert(s.isFile() && s.nlink===1)
  return fs.readFileSync(p)
}
const sha=b=>createHash('sha256').update(b).digest('hex')
assert.deepEqual(fs.readdirSync(dir).sort(),[...names,'manifest.json'].sort())
const bytes=read(dir+'manifest.json'), m=JSON.parse(bytes)
assert.equal(m.taskId,'PF-LAYOUT-02')
assert.equal(m.planVersion,1)
assert(process.env.PF_LAYOUT_BASE && m.setup===process.env.PF_LAYOUT_BASE)
assert.deepEqual(m.files.map(x=>x.path).sort(),[...names].sort())
for (const x of m.files) {
  const b=read(dir+x.path)
  assert.equal(b.length,x.bytes)
  assert.equal(sha(b),x.sha256)
}
for (const p of ['src/core/fixed-layout-init.ts','tests/fixed-layout-init.test.ts'])
  assert.equal(sha(read(p)),m.sourceSha256[p])
console.log('manifest',sha(bytes),'files',m.files.length)
NODE
~~~

4. 另获本地提交授权后，按仓规先完成 npm run check，核实被测字节未变。仅暂存核过的源码、测试和证据形成内容提交 D，再以 D 完整 OID 填回执 verified_against，单独提交回执得 F。回执不能预写 F 或提前宣称最终复核成功。若内容再变，保留失败记录，重新验证、重算清单并重新绑定。没有授权不得提交，不能满足 requireCommit 就停报。
5. 在施工仓提交前与最终 F 分别核对差异，终检命令如下。逐提交和总差异都必须属于白名单，包书仍与 S、外部原件逐字节一致。CR-12 不覆盖所有忽略项，另比启动清单及内容，检查未跟踪文件与临时残留。最终工作树和暂存区干净，任何非零含空白检查失败都要保留并处置，不能改写原始日志掩盖。

~~~sh
test "$(pwd -P)" = /private/tmp/pf-layout-02.gDbciC/repo
test "$(git branch --show-current)" = layout/pf-layout-02-setup
git merge-base --is-ancestor "${PF_LAYOUT_BASE:?}" HEAD
test "$(git rev-parse HEAD)" != "$PF_LAYOUT_BASE"
git -c core.quotePath=false log --format=%H --name-status --no-renames "$PF_LAYOUT_BASE"..HEAD
git diff --check "$PF_LAYOUT_BASE"
git diff --name-status --no-renames "$PF_LAYOUT_BASE"
git diff --cached --name-only
git status --porcelain=v1 --untracked-files=all --ignored
git diff --exit-code "$PF_LAYOUT_BASE" -- docs/engineering/tasks/PF-LAYOUT-02.task.json docs/engineering/tasks/任务书-PF-LAYOUT-02.md
p=docs/engineering/tasks/交付-PF-LAYOUT-02.md
test "$(git rev-parse "HEAD:$p")" = "$(git hash-object --no-filters "$p")"
node src/cli.ts check-return --task=docs/engineering/tasks/PF-LAYOUT-02.task.json --receipt=docs/engineering/tasks/交付-PF-LAYOUT-02.md --base="${PF_LAYOUT_BASE:?}" --json
~~~

最终 check-return 的 stdout、stderr、退出码和 F 由 lead 在仓外与清单复算结果一并保留。不得为回填终检结果反复改变被测对象。C9 在回执中区分已经实测部分和待 F 后复核部分，以外部对应 F 的实测补齐。任何失败保留原始结果，退修仍对同一 S。CR-03、CR-10、R1—R6、来源与独立性由人复核。

## Experience

### Search record

lead 已执行 node src/cli.ts lesson suggest --include-kit --role=builder --limit=3 --json。合并 entries=[]，operator.state=ok，operator.entries=7（库条目数），project 无命中，kit.state=unavailable（06-通用经验目录不存在，未检索通用库）。无候选注入。

派单时 lead 同步上述结论和经验交付提醒。回执“经验系统交付检查”按采用、未采用及理由、新增三行填写。无候选直写无候选，无新增写“无新增经验/知识/规则”，在“本次发现”写“无新增”。新发现逐项用 `- 字段: 值` 六行记录触发信号、一句话结论、证据、适用范围、失效条件、复核日期。若需通用提案，先停报另取写集，脱敏重写，禁改 docs/kit、经验库及共享台账。

## Document impact

- Note: 仅新增未接线的 2b 核心协议、夹具测试、专属回执和证据。沿用固定布局合同，无用户入口或现行配置变化，不更新既有文档、包书、索引或 HANDOFF。

## 6. 回执与交付要求

`docs/engineering/tasks/交付-PF-LAYOUT-02.md` 的前言含 title、doc_type、status、owner、last_verified、verified_against。按 01 样例用 delivery_receipt，owner 为实际施工者，不能填 lead。就绪用 READY_FOR_REVIEW，阻断用 BLOCKED。记录实际模型、会话、执行身份与独审分离情况，不编造 runner 记录。保留以下十个二级标题。

1. `## 一句话结果`
2. `## 变更文件`
3. `## 逐条判据结论`
4. `## 验证证据`
5. `## 未验证`
6. `## 自决记录`
7. `## 需要人工复核`
8. `## 经验系统交付检查`
9. `## 本次发现`
10. `## 需要决定`

变更文件逐行用反引号列实际仓内相对路径，CR-12 排除回执自身，另核回执 blob。C1–C9 逐项给实测结果、证据路径和缺口。验证证据按先红后绿列命令、退出码、关键输出、S、D 与清单摘要。未验证项列补证条件，至少说明真实项目、其它系统、恶意并发、崩溃恢复、原 AUD-R01、E1 与后续未接线阶段。不得写 DONE、ACCEPTED 或 MERGED。自决列决定、理由、影响。建议单列在人工复核节内，与事实分开。空项写“无”。

待决项为空只写“无”。否则每项六行，阻断项先停，向 lead 汇总“待你决定（N 项）”。

~~~text
- needs: user / lead / astra 三选一
- blocking: true / false 二选一
- question: 需要裁决的问题
- options: 可行选项
- recommendation: 建议及理由
- consequence: 范围、时间或交付影响
~~~

预算为 120 分钟，延长估计 45 分钟，置信度 low。依据是 L3 文件边界、真实双工作树、补偿、证据复核和完整回归，尚未实测，环境准备与独审另计。不指定模型、不改路由。预算不足保留现场报 lead。交付要求 requireCommit=true、checkReturn=true，只有实际授权与完整证据齐备后方可交独审。未独审或缺任一关键证明均停在 2b，真实写入保持关闭。
