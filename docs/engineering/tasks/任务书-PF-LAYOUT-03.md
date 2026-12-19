---
title: PF-LAYOUT-03 固定布局第 3 片 · 作者原件、审批、独立副本与签发撤销的隔离核验
doc_type: task
status: PREPARED
author: Astra
owner: builder
reviewer: lead
risk: L3
review_level: L3
plan_version: 1
verified_against: 2d1f2252f17ccc98700ae0c8317a38fcff89bd99
authoring:
  seat: Astra
  output_ref: 01a28cf8-3449-7322-bc93-ddc4a6c20ea5/PF-LAYOUT-03/v1
  content_sha256: 0de89c0a82f1ff3d1e77524bd3dd3a4cbff874769acd3135e6870a115559244f
---

# PF-LAYOUT-03　固定布局第 3 片 · 作者原件、审批、独立副本与签发撤销的隔离核验

**prepared 评审草案，未签发，无开工效力。** 本书与同版任务包共同界定未来施工。任何分歧先停报 lead，原件退 Astra 升版。下列动作及命令均为后续另获授权时的要求。

## 1. 交付边界

只做合同 §6 第 3 行的单对象、单写者合成核验核心。以独立预置事实和当前检查点复算原件与决定链，以两次隔离恢复分别约束模拟签发和模拟使用，撤销优先。未满足不签不启用。所有结果仅限夹具。

合同 PF-FIXED-LAYOUT-v2 仍标 draft_unsigned。01 提供登记、严格词法和只读定位，02 提供身份、根边界、排除、可逆初始化及旧引用只读协议。两片各自独立只读审计 ACCEPTED，lead 采纳范围止于隔离技术交付。第 3 行只回答一份新版本材料是否对应原决定、能否离开原库复核、旧决定何时必须拒绝。即使全绿，真实签发和启用仍关闭，不构成负责人 gate 或正式验收，E1 仍为 BLOCKED。

| 角色或对象 | 冻结事实与分工 |
|---|---|
| 起草、施工、评审 | Astra 仅起草。owner/role 为 builder，实际席位待 lead 指定。reviewer 为 lead，另席只读独审。L3 涉及授权失效与保管，单对象单写者，交接串行。 |
| 只读来源 | `/private/tmp/pf-layout-02.gDbciC/repo`，`layout/pf-layout-02-setup` |
| 施工候选 | `/private/tmp/pf-layout-03.CFfQxm/repo`，`layout/pf-layout-03-setup`，禁止切到 main |
| 共同输入 J | `2d1f2252f17ccc98700ae0c8317a38fcff89bd99`，tree `70ef2b51d546bcb37cab97b47cb0b04fb3727f94`。包内 repo.head 与本书 verified_against 仅指 J。 |
| 后续 S、D、F | S 为 lead 仅添加本包书的 setup。D 为最终受测内容与证据提交。F 为后续回执提交。各用实际完整 OID，禁止预填自身或用分支尖端充当冻结值。 |

- 01、02 仅隔离技术审计 ACCEPTED 且经 lead 采纳，均未接线。先核对 planning_source.inputs 原字节，含仓外 unsigned 复审及 lead 采纳记录。缺原件或漂移停报。
- 本包与原书合读。lead 审范围、版本、来源、依赖和席位后，另获授权仅在 J 上提交精确包书为 S。由仓外 issuance 绑定 S、tree、两个路径/blob/原字节 SHA-256、任务版次、分支、执行者、权限时窗及夹具。缺失、过期、撤销、冲突即停。禁止用模拟签发自举。
- 外部 PF_LAYOUT_BASE 必须是已核实 S 全值，开工一次冻结。禁止依赖工具默认 HEAD 或用 J 代替。实际施工、白名单本地提交须另获授权，单写者，独审席与起草、施工及采纳席分离。
- lead 另备仓外离线验证副本、可信完整历史与依赖、隔离环境和核准的 03 临时父目录。02 固定父目录需单独核准，不能推定可复用。环境不符不弱化测试。

### 只读输入与出处

相对路径按 J 核对。两件仓外材料由 lead 提供只读原件或等字节副本，不将实际路径编进产品或测试。以下 SHA-256 指原字节。

| 材料 | SHA-256 |
|---|---|
| `docs/engineering/plans/PF-FIXED-LAYOUT.md` | `7b099ee1a0413ec33fad512686ea090ee085dfa876b01bcc26f856635301e7b4` |
| `src/core/fixed-layout.ts` | `53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a` |
| `src/core/fixed-layout-init.ts` | `d9e39c061f94753f787a39db67a8756fc819c359f0b07c02834cbf998ba8c4ff` |
| `tests/fixed-layout.test.ts` | `8e271525de24c51847e76001c96b2c6e60a0f0c829d47152bc526cee70cd5ac1` |
| `tests/fixed-layout-init.test.ts` | `b047936964ce30d14dcbeae297c0ca34daa08b47f9e34dec3a561f619d9bc6ea` |
| `docs/engineering/tasks/PF-LAYOUT-02.task.json` | `e585ca5cf8e0947ba52d998481ec28138aea9c32643d8edd8f2d8d6cf9591047` |
| `docs/engineering/tasks/任务书-PF-LAYOUT-02.md` | `85466d217b23a2fe38d8db4320dd5e201024cb80a1f737cccb85edfa409da14a` |
| `/private/tmp/pf-layout-02.gDbciC/audit/PF-LAYOUT-02-AUD-followup.unsigned.md` | `e953442c398976dcbd0b00df45ae429035ef2b7358ae5b677e7fae6462fdde5c` |
| `/private/tmp/pf-layout-02.gDbciC/LEAD-ACCEPTANCE-02.md` | `f9baac1dd5ff8a244b6cdf34b4ae21b4f7e62dfc1e05a7832d94ea5b90b8cd64` |

必读仓内文件如下，包书按 S，其余据 J。只读审阅既有规则和接口，不装载共享配置。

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
- `src/core/fixed-layout-init.ts`
- `tests/fixed-layout-init.test.ts`
- `docs/engineering/tasks/PF-LAYOUT-03.task.json`
- `docs/engineering/tasks/任务书-PF-LAYOUT-03.md`
- `src/core/contract-seal.ts`
- `src/core/delivery.ts`
- `src/core/glob.ts`

本包 `authoring.output_ref` 来自本次起草会话。仅删顶层 `authoring` 内的 `content_sha256` 字段，递归按对象键的 UTF-16 码元序排序，数组不重排，紧凑 JSON.stringify，UTF-8 无 BOM 和尾换行，取小写 SHA-256。另对原始包、书各算文件 SHA-256。书前言复述包 canonical 摘要，书本身不参与该投影。外部 issuance 在 S 之后绑定两件原字节与 blob。禁止往包内回填 S、重渲染替换原书或顺手删其它字段消环。解析、哈希和会话引用均不认证人。

### 唯一交付写集

- `src/core/fixed-layout-custody.ts`
- `tests/fixed-layout-custody.test.ts`
- `docs/engineering/tasks/交付-PF-LAYOUT-03.md`
- `docs/engineering/evidence/PF-LAYOUT-03/scope.md`
- `docs/engineering/evidence/PF-LAYOUT-03/binding.md`
- `docs/engineering/evidence/PF-LAYOUT-03/integrity.md`
- `docs/engineering/evidence/PF-LAYOUT-03/issue.md`
- `docs/engineering/evidence/PF-LAYOUT-03/recovery.md`
- `docs/engineering/evidence/PF-LAYOUT-03/revocation.md`
- `docs/engineering/evidence/PF-LAYOUT-03/effects.md`
- `docs/engineering/evidence/PF-LAYOUT-03/verification.md`
- `docs/engineering/evidence/PF-LAYOUT-03/manifest.json`
- `docs/engineering/evidence/PF-LAYOUT-03/attempts.jsonl`

S 上必须全未占用。仅新增这 13 个普通文件，无链接、可执行位、占位目录或额外日志。白名单外全部禁止写。以下为包内显式禁写项，按精确路径或目录递归匹配。

- `HANDOFF.md`
- `AGENTS.md`
- `.flow.json`
- `.gitignore`
- `.git/**`
- `.pf/**`
- `.scratch/**`
- `.worktrees/**`
- `.backups/**`
- `gate.json`
- `models.json`
- `models.example.json`
- `package.json`
- `package-lock.json`
- `tsconfig.json`
- `tsconfig.build.json`
- `node_modules/**`
- `dist/**`
- `src/cli.ts`
- `src/commands/**`
- `src/core/fixed-layout.ts`
- `tests/fixed-layout.test.ts`
- `src/core/agent-runs.ts`
- `src/core/job-journal.ts`
- `src/core/authoring.ts`
- `src/core/contract-seal.ts`
- `src/core/task-package.ts`
- `src/core/home.ts`
- `plugin/**`
- `skills/**`
- `scripts/**`
- `docs/kit/**`
- `docs/engineering/plans/**`
- `docs/engineering/tasks/PF-LAYOUT-01.task.json`
- `docs/engineering/tasks/任务书-PF-LAYOUT-01.md`
- `docs/engineering/tasks/交付-PF-LAYOUT-01.md`
- `docs/engineering/tasks/PF-LAYOUT-02.task.json`
- `docs/engineering/tasks/任务书-PF-LAYOUT-02.md`
- `docs/engineering/tasks/README.md`
- `docs/engineering/evidence/PF-LAYOUT-01/**`
- `docs/engineering/evidence/index.json`
- `docs/engineering/evidence/gate-latest.json`
- `docs/engineering/evidence/runs.jsonl`
- `docs/engineering/evidence/agent-runs.jsonl`
- `docs/engineering/evidence/quota.jsonl`
- `docs/engineering/evidence/model-feedback/**`
- `docs/engineering/ledger/**`
- `docs/engineering/experience/**`
- `docs/engineering/review/**`
- `docs/engineering/audit/**`
- `src/core/fixed-layout-init.ts`
- `tests/fixed-layout-init.test.ts`
- `docs/engineering/tasks/交付-PF-LAYOUT-02.md`
- `docs/engineering/evidence/PF-LAYOUT-02/**`
- `docs/engineering/tasks/PF-LAYOUT-03.task.json`
- `docs/engineering/tasks/任务书-PF-LAYOUT-03.md`
- `src/core/delivery.ts`
- `src/core/rules.ts`
- `src/core/glob.ts`
- `src/mcp/**`

- 施工只准清单内全新普通文件，未列即禁。禁止改原候选、包书、任何既有文件、HANDOFF、models.json、.flow.json、共用账本和 Git 配置。禁止自动提交、派单、推送、合入、发布、正式验收。
- 核心零 I/O，不导出默认写入口。被测磁盘操作只在测试私有适配器核准后自建的临时夹具内。不以文件名、目录前缀、环境变量、自报角色、布尔值或同源哈希授权。禁止接触真实凭据和网络。
- 前置不明即拒绝并零副作用。异常残留保全并停报。禁止假造恢复、首红、签名、豁免、未来 OID 或经验。需改合同、扩写集、提交 GEN 或触及 R1–R6 时停交 lead。

- 不引入真实 DSH/Dot 签章、密钥或信任根，不作真实负责人审批、签发、启用或撤销，不承诺物理异地容灾、生产安全及防同 UID 改写。
- 不接 CLI、plugin、MCP、gate、run、managed-job、配置、索引或账本。不做 E1 双模式四入口、封本投影、legacy、waiver、迁移、通用导出/备份/清理。E1 保持 BLOCKED。
- 不改 01/02 及其测试，不补修 AUD-R01，不改 F2 旧记录或 O1 环境闸门。无主线、真实项目、真实 .pf、生产、交易、共享配置或远端操作。

仓库管理数据只容另获授权的精确暂存与本地提交所必需的 Git 内部操作。验证副本、临时夹具与 lead 仓外留证分别受独立范围约束，均不扩展交付写集。AUD-R01 的控制字符问题另案。02 首轮 F1 根别名问题已返修复核，F2 先实现后首红的历史偏离保留，O1 的固定环境要求保持原样。

## 2. 核心协议

### 2.1 信任边界与最小接口

一个模块，一份 node:test。只接受版本 1 的合成材料，输出带 `fixtureOnly=true`。不提供真实模式。核心负责严格解码、绑定、重算、状态转换和拒绝，接受只读快照与独立事实，返回拒绝、待追加的新字节或当次核验报告。测试使用同一核心，不另写决策器替代它。导入和调用均不访问磁盘、Git、网络、环境、时钟或配置，不启动子进程，不保留全局授权。可用 node:crypto 和 01/02 的纯校验，禁用其探测、初始化、旧件读取及真实写路。

将三种输入分开。不得由一份待验 JSON 同时提供事实和期望值。

1. **独立期望**由测试装置在请求前冻结，含对象、原件的预期摘要、决定来源与内容的预期摘要、各角色的主体及动作、根登记、目标 Git 快照、恢复窗口和策略。原始决定须与对应的独立登记逐项核对。每次只传最少只读事实，保管记录不得自选保管人、位置或验证人。
2. **当前事实**由主库和副本之外的受信测试闭包维护。按稳定对象键保存唯一当前版、版本代次、记录数及末摘要、当前决定/撤销状态、保管及复验证明摘要、已见时间下界。创建时显式登记初态，缺头绝不当新库。每次操作从此源重新取得时间、现版和检查点，禁止请求者提交旧快照替代。发生换头时按旧代次拒绝，验证与发布在单写者下连续执行。只把按当前前驱合法追加且复读一致的结果记成新头，禁止从待验库反向学习权威摘要。序列化副本、旧成功报告、布尔值或时间戳均不能作为能力。
3. **可疑材料**包括作者、审批、签发、撤销记录，备份清单、恢复证据、引用及所有载荷。核心对字节防御性复制，不把调用者可变对象或 getter 当历史。测试中的角色能力限私有实例、动作、对象和时窗，拒绝克隆重放。A、P、L、K、V 分别为作者、决定者、签发者、保管人和核验人，要求五个独立登记且互异的主体标识，按登记核对实际操作席与写席。换席名不换主体仍拒绝。测试闭包模拟分权，同进程分角色无法证明现实人员或保管独立。

### 2.2 唯一对象和原件

- 稳定对象键取 `workspaceId + project + taskId` 的结构化元组。现版只认外部指定的正安全整数 `plan_version` 与代次。另绑 schema/layout 版本 1、规范 W、commonDir、cloneKey、projectKey、来源域、保管绑定 ID、用途、精确动作和有序范围。遵循 02 元数据字段和值域，两种账本键独立提供，禁互代、重算新算法或开账本。变更任何绑定不得以新建同版键绕过旧头。只支持一个确定工作区和新任务版本，不支持自动升版。
- A 提供原始包和书的 UTF-8 字节、作者席 Astra、会话、来源事件引用、时间、两件长度与原字节 SHA-256。解析合成包的 id、plan_version、repo.head、authoring 及书前言中的任务、版次、基线、起草席、引用和摘要，禁止仅验旁注。`output_ref` 必须等于独立登记的 `sessionId/taskId/v<n>`。使用上文同一投影复算包，原书另验全文。合成夹具可限定单一固定前言语法及固定字段集合，重复、歧义和超域格式拒绝，不扩展通用解析器。无 waiver、seal 或历史兼容分支。
- A 原件只绑已知 base。外部目标观察另给目标提交、tree、父 base 和 C/task、C/book 两个精确相对路径、普通文件模式及 blob。用实际合成目标字节逐件等同原件，重算 Git SHA-1 blob（`blob` 后接一个 ASCII 空格、十进制字节长、NUL、原字节），比对独立目标清单。仅本夹具用 40 位小写完整对象号，拒绝短号、浮动 ref、错父、缺件、换路径或换 blob。测试可离线预制同一对包书的 Git 对象向量，用原生 `git hash-object --stdin` 无 -w 独立交叉核对 blob。base 与目标的关系须由独立的合成 Git 对象观察给出并留可复核出处，不能用请求自填 OID 自证。无需真实仓读写或实现 Git 历史遍历。合成 base/目标不借用本次施工 J/S。
- 用 01 的 `generateLayoutPath` 和 `classifyLayoutPath` 核对 C/task、book，W/draft-task、draft-book、draft-manifest、approval、approval-source、issued-task、issued-book、issued-manifest、issuance、revocations-index 对应的槽与根。它们只是逻辑标签，不在磁盘创建 .pf。外部 K/recovery 为 describe-only，必须有逐对象、动作和代次的明确装置绑定，不能展开模板或从文件名、output_ref 猜绝对路径。不新增登记，不用另一根并列为同版权威。

### 2.3 字节与事件

记录使用受限规范 JSON。字段按类型封闭，拒绝未知/缺失/重复键、非规范编码、尾随字节、非法 UTF-8、孤立代理项、不安全数值、错枚举及版本。记录可用严格解码后按相同规则重编码等字节检查。原包书、决定原文等载荷按原字节保全，不能先 trim、替换换行或规范化再验。合成包限定一种可无损复编码的 JSON 版式防重复键。夹具仅用 ASCII 标识、合法中文正文和受控路径，遵守合同槽限制。本版单件 ≤256 KiB、单快照 ≤32 件且合计 ≤2 MiB，深度 ≤16，先定界再读，逐个验证临界值和超限。不得静默截断。

绑定摘要取 `SHA256(canonical(["pf-layout-03",1,kind,payload]))`，payload 为明确字段对象，无自身摘要。原始载荷另用直接 SHA-256。对象摘要覆盖上节所有身份、精确版、用途范围、作者原件及作者来源、base 和目标事实。审批原文引用对象摘要，审批原文及其摘要只进入 P 节点，不反向纳入对象摘要。链节点 payload 含对象摘要、事件 ID、序号（从 1 连续）、前摘要（首项 null）、主体、角色、时刻及下表专有字段。节点摘要在外层保存，前驱与外部检查点双核。所有时间为注入的 UTC epoch 毫秒安全整数，检查先后、当前下界及半开有效窗 `[from,until)`，拒绝未来、倒序、过期、溢出和时钟回退。历史事件按发生时验证，当前使用另看现在。测试提供完整非敏感原文向量、规范字节和预期摘要，独立算法不得调用被测摘要函数。

| 材料 | 必绑内容与权限 |
|---|---|
| A 声明 | 链首。来源、会话、包书双摘要及原始字节引用。对象中的目标由外部核对后关联，作者原件不写未来提交。 |
| P 审批 | 紧接 A。审批 ID、决定原文及其来源引用/摘要、决定主体、结论、精确对象和 A 摘要、用途范围、有效窗。解析原文比对。只有明确同意可继续，声明与审批不能互代。 |
| L 签发 | 仅在批准及 R0 有效时一次追加。签发 ID、审批 ID/摘要、对象、精确目标、签发时窗（不超审批）、B0 清单和 R0 摘要。同版无覆盖、续期、二次权威或重新签发。 |
| 撤销 | P 可撤本审批并连带全部派生签发，L 只能撤自己的签发。含有权主体、事件与来源原文引用/摘要、原因、对象、目标种类/ID/摘要、生效时刻。只许即时撤销，不接受未来预约。L 或 K 依登记记载，写入者不自动拥有决定权。 |
| K 副本 | 链外不可变快照，独立 backupId、保管主体、核准位置/域、备份时刻、保留与演练窗口、对象、阶段及精确链头。清单逐项列逻辑名、种类、长度、原字节 SHA-256。独立登记清单摘要。 |
| V 恢复证明 | 链外记录 proofId、V 主体、backupId 和清单摘要、对象及快照头、来源和全新恢复实例、起止时间、复读清单摘要、核对项和结果。只接受与实际复读结果及独立登记一致的成功证明。失败另记，不能用 success 字段自证。 |

### 2.4 先恢复再签，签后复核再用

| 顺序 | 必须观察到的结果 |
|---|---|
| 1　收原件、记决定 | 合成原件与外部登记完全匹配，记录 A 和 P。原件、批准和决定原文缺一不可。尚不可签或用。 |
| 2　B0 与 R0 | K 对 A、P 前缀及原件做独立副本。V 切断对主库载荷的读取，从 B0 在空根恢复、逐项复读并与独立期望比对，成功才有 R0。恢复操作不修改原库。 |
| 3　模拟签发 | L 重新核对现版、当前头、原件、审批、有效时钟、B0 实物与 R0 全部绑定。只在齐备时返回唯一新记录，测试适配器独占追加并复读确认。此时尚不可用。签发记录不含 B1 或 R1 的未来摘要。 |
| 4　B1 与 R1 | K 对含签发的完整前缀做新副本，连同重建 B0 和核验 R0 所需的全部原始材料、B0 清单及 R0 一并保存。V 从 B1 单独恢复验证后产生 R1，另由装置保存证明及其锚。不得依赖 B0 文件、主库、缓存或原缓冲区补件。 |
| 5　当次使用判断 | 对尚在线的原库，重新核对当前权威、对象、整链、时窗、保管及两轮演练（含副本现存与摘要）后，只给出本次 `wouldAllow`。不落启用位，不返回凭证，不缓存结论。原库已隔离时只准历史核验。用独立同构实例分别证明在线正例与断源恢复，禁止把恢复根改名提升为权威。 |
| 6　撤销与再演练 | 在在线实例撤销后立即拒绝。K 另制带撤销的完整快照 B2，包含先前证明及对应材料。V 断源恢复并复核撤销，结果仍不可用。B2 失败保留撤销并报告未完成保全，不能恢复旧头。 |

**撤销优先。** 有权撤销须能在未签、已签未复验或已可用阶段针对实际存在的目标生效，不依赖当前允许使用、原批准尚未过期或备份服务成功。独立登记先锁定该版拒绝状态，撤销入链失败则保留待核拒绝和故障记录，禁止继续使用或重签。完全相同的撤销重试返回已撤销且零重复追加，冲突重用 ID、无权或错对象均拒绝且不得污染其它对象。部分失败的重试不得把未完成写作完成。该版终止后即使换审批号也不能复活。版本、内容、范围、引用或基线发生变化均离开原授权范围，必须另获新版本授权。无权请求本身不得推进现版。检查点不可得、矛盾、落后于已见代次或存在未决变更，拒绝签和用。历史头可以还原为历史，报告中区分历史完整、当前失效与当前未知，三者均不产生新授权。

**精确集合。** 各阶段按固定角色和链前缀推导必需条目，再比实际枚举、清单与外部预期三者相等。不能按清单自报的数量验自己。B0 至少含原包、原书、作者来源、决定原文、A/P 记录和目标观察。B1 新增签发、前一清单与证明。B2 新增撤销原文与记录及截至当时已有的证明。允许按逻辑引用去重，必须能离线重建所有前缀。各清单排除自身和本轮未来证明，引用只有向前依赖。清单单列 Git 引用、原件、合成未归档失败（无则显式空）、账本一致点（无真实账本，列模拟序号和头）及排除项。不收活动树、凭据、缓存、锁、备份目录自身或未登记材料。禁止扫描真实账本补字段。

## 3. 隔离、保管和失败语义

- lead 预核准仓外私有父目录 B03 的规范实路径、uid、dev、inode、权限 0700、用途和有效期，与源码、验证仓、主线、真实项目、共享家目录、权威输入和 B02 互不包含。测试私有装置以独立核准值核对 `PF_LAYOUT_03_FIXTURE_PARENT`，不从同一变量派生期望。可在测试文件固定获准的身份元组，禁止在模块硬编码真实路径。无权或不符在创建前失败，不降级到系统临时目录或 skip。
- 仅测试文件的未导出适配器可在 B03 用 mkdtemp 新建本次 0700 的 X。闭包持有实例能力和固定映射。X 内分设互不包含的主库、仓外模拟保管库、每次全新恢复根、隔离区和界外哨兵。指定独立保管绑定及不同存储对象，不能仅换子目录名、复制引用、同目录压包或硬链接。同盘同 UID 只证明原库不可用时另一份字节独立可读，不证明物理故障域、独立管理权或站点容灾。
- 装置准备、注入、被测调用、复核分段记录。只操作映射到固定槽的普通文件。记录输入不控制落点。逐段检查规范拼写、真实包含和实例身份，拒绝点段、空段、前缀冒充、盘符、反斜杠、非 NFC、C0/DEL/C1、软链父级或末端、硬链文件、特殊文件及前置检查后可观察的替换。先验能力再探测，校验后再读取载荷。检查文件类型与限额，同描述符限长读取和前后核对。独占新建 0600，不覆盖，不跟链，不把任意路径写函数传出测试。只读材料、历史记录和副本不得原地修补。
- 断源实验证明至少一次真实关闭旧句柄、隔离原库、丢弃此前载荷与缓存，在全新实例仅凭 B1、独立登记的标识/摘要/时间与当前检查点复原。外部预期不得携带可补齐缺件的原文。给出来源读取轨迹、逐件实读长度/摘要和恢复后复读结果。与来源同根、复用非空目标、摘要相同却对象不同、过窗、漏件、额外项一律不出成功证明。恢复保留原身份为数据，不拿原绝对路径写回。
- 所有签发或使用**前置拒绝**必须零变更调用，含目录、临时文件、锁、索引、日志、检查点和成功记录，无待发布材料。审计轨迹由测试观察者独立采集。阶段与原因可区分，至少覆盖格式、绑定、角色、完整性、陈旧、时间、撤销、保管、恢复和 I/O 失败。不得泄露载荷或凭据。进入合法写入后再故障，禁止宣称零写。短写、复读失败和发布不确定均停在拒绝或需人工恢复，保全现场，禁止自动覆盖、回滚撤销、强删或继续发布。
- 按装置就绪或故障注入后的状态取基准，检查调用前后每个域的目录项、类型、模式、长度、摘要、链接、身份和头，另记变更原语计数、时序、来源读数与域外哨兵。不以最后文件相同证明从未写过。只允许装置收尾逐件处理仍属本轮且无争议的临时物。异常留存报 lead，禁止全目录清理。

**保证边界。** 本片只在可信单写者、可信装置、独立当前事实未丢失且未被回滚的假设下检出改写和重放。若攻击者连同外部登记、时间源和当前头一起替换或进程外并改后重算，摘要无法保证发现。无身份认证、不可抵赖、WORM、同 UID 敌对并发防护、完整 TOCTOU 防护、挂载替换防护、跨根原子性、强杀断电恢复、跨 OS、ACL 或安全硬件结论。条件无法保证时停止。真实保管、持久防回滚、密钥和生产接线必须另审。

## 4. 逐条复核

C1–C7 在新测试中按 `C1:` 至 `C7:` 前缀命名顶层用例组。各条均交正例、单变量反例、预期与实测、稳定原因、触发阶段、未发生的动作和证据定位。负例须到达目标判断，避免全部因缺权限提前失败。表内命令在第 5 节环境中运行，分组仅供定位，完整执行不可省略。

### C1

核对外部施工授权、J→S 单父仅新增包书、目标树与两 blob、原件 SHA、席位、环境和夹具。正常导入无外部动作。错根、缺权、冒用能力、过期或链接替换拒绝，越界载荷读取数和变更调用数均为零。无入口接线。

给出 S 两件外部核对、导入前后快照、无接线检索和越界哨兵读写计数。定位命令为 `node --test --test-name-pattern='^C1:' tests/fixed-layout-custody.test.ts`。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/scope.md`。

### C2

一份全新合成包书从 A 原件、P 决定原文到 L 精确目标逐字节绑定。独立重算 canonical、原字节 SHA-256、Git blob 及对象摘要。逐换工作区、根、键、版本、用途、范围、引用、base、目标提交/路径/blob、书或决定来源，即使重做内部摘要链仍拒绝。

列包书字节及规范投影向量、两个目标 blob 的独立复算值、Git 观察出处和逐字段突变表。定位命令为 `node --test --test-name-pattern='^C2:' tests/fixed-layout-custody.test.ts`。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/binding.md`。

### C3

按固定向量独立解码、逐项重算并核对外部锚。追加只产生新记录，输入及历史不变。改一字节、截断、重排、重复键/编号、缺项/多项、错类型、未知版本、同版覆盖、跨对象拼接、自洽重写及回滚旧头均可检出。

列各前驱摘要、外部锚和独立复算过程。含调用后修改输入缓冲、伪造全新内部链及删尾样本。定位命令为 `node --test --test-name-pattern='^C3:' tests/fixed-layout-custody.test.ts`。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/integrity.md`。

### C4

分席实测 A→P→K 预备副本 B0→V 隔离复验 R0→L 一次模拟签发。签后未具 B1/R1 不可用，齐备时仅对当前精确对象给出当次模拟可用。角色冒认、同主体换标签、缺批准、拒批、缺保管/演练、过期及重复签发均拒绝，无副作用。

给出每个状态允许的下一步、缺任一项的拒绝和时间边界 from、until−1、until。定位命令为 `node --test --test-name-pattern='^C4:' tests/fixed-layout-custody.test.ts`。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/issue.md`。

### C5

K 在主库之外实写独立副本 B1。隔离主库并断开原字节和缓存，用新读取实例仅从副本恢复至空根，独立对照外部事实复核全链，证明只读历史。漏件、多件、错保管/时间/位置、链接、假证明、换源或读写失败不出成功证明，不回灌有效批准。

给出 B0、B1 和恢复根身份、精确清单、读源审计和实读复算。让缺件在主库仍存在时也无法回退补读。定位命令为 `node --test --test-name-pattern='^C5:' tests/fixed-layout-custody.test.ts`。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/recovery.md`。

### C6

P 授权撤批或 L 撤发后立即封死该版，独立复核含撤销的副本。覆盖签前、签后、重复撤销、无权撤销、同 ID 冲突、旧快照/旧许可重放、时钟回退、失联和版本推进。旧授权不可用也不可再签，其他对象不受污染，备份失败不得撤回拒绝。

列旧授权在撤销前后、旧头回放、B2 断源及撤销写入失败时的决定表，另设未撤对象作对照。定位命令为 `node --test --test-name-pattern='^C6:' tests/fixed-layout-custody.test.ts`。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/revocation.md`。

### C7

逐阶段记录状态、变更调用与前后快照。全部签发/使用前置失败零写零发布，不产生可复用授权。注入短读、写入中断、回读不符、换头及恢复失败，仅保全隔离残留并拒绝，绝无假成功、旧头回退或越界污染。

列每个断点的阶段、原因、写计数、头和残留。对比测试准备、注入、被测调用与收尾。定位命令为 `node --test --test-name-pattern='^C7:' tests/fixed-layout-custody.test.ts`。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/effects.md`。

### C8

首个行为红例先于对应实现，保留首败和每次复跑。核准副本定向、01、02、类型、全套及文档检查均正常退出 0，无跳过或弱化。缺环境、超时、污染或字节漂移停报，逐提交核对精确写集及受测内容。

复跑第 5.2 节全部六条命令，并核对 attempts.jsonl 及受测字节。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/verification.md`。

### C9

独立枚举并复算交付证据清单，样本缺漏、额外、改字节和越界均失败。十节回执绑定实测提交与清单。对仓外冻结 S 终检 check-return 退出 0、ok=true、errors=warnings=0、stderr 无警告，另留终检证据，等待独审。

执行第 5.3 节清单复算与终检命令，终检事实由 lead 仓外绑定 F。

证据见 `docs/engineering/evidence/PF-LAYOUT-03/manifest.json`。

## 5. 获权后的命令与留证

### 5.1 施工仓，只读预检

先由 lead 在仓外人工核准授权来源、有效期、撤销状态、角色独立性与夹具，再执行以下核对。`PF_LAYOUT_BASE` 必须由同一次外部 issuance 给出。包内省略 `delivery.base`，解析器的默认 HEAD 不能作证，禁用依赖该默认值的自动流程。每次换 shell 重新从同一权威导入 S。

```sh
set -eu
export GIT_OPTIONAL_LOCKS=0
test "$(pwd -P)" = /private/tmp/pf-layout-03.CFfQxm/repo
test "$(git rev-parse --show-toplevel)" = "$(pwd -P)"
test "$(git branch --show-current)" = layout/pf-layout-03-setup
J=2d1f2252f17ccc98700ae0c8317a38fcff89bd99
test "$(git rev-parse "$J^{tree}")" = 70ef2b51d546bcb37cab97b47cb0b04fb3727f94
test "$(git rev-parse --verify "${PF_LAYOUT_BASE:?}^{commit}")" = "$PF_LAYOUT_BASE"
test "$(git rev-parse --verify HEAD)" = "$PF_LAYOUT_BASE"
test "$(git rev-list --parents -n 1 "$PF_LAYOUT_BASE")" = "$PF_LAYOUT_BASE $J"
export PF_LAYOUT_BASE
readonly J PF_LAYOUT_BASE
test -z "$(git status --porcelain=v1 --untracked-files=all)"
git status --porcelain=v1 --untracked-files=all --ignored
git rev-parse "$PF_LAYOUT_BASE^{tree}"
git -c core.quotePath=false diff --name-status --no-renames "$J" "$PF_LAYOUT_BASE"
for p in docs/engineering/tasks/PF-LAYOUT-03.task.json docs/engineering/tasks/任务书-PF-LAYOUT-03.md
do
  git ls-tree "$PF_LAYOUT_BASE" -- "$p"
  test "$(git rev-parse "$PF_LAYOUT_BASE:$p")" = "$(git hash-object --no-filters "$p")"
  shasum -a 256 "$p"
done
node src/cli.ts auto status --task=docs/engineering/tasks/PF-LAYOUT-03.task.json --json
```

逐行对照外部原件，J 到 S 恰为两个 100644 新 blob。记录初始忽略项、未跟踪项和所有白名单路径未占用的证据。不得修改既存 node_modules 或推定其可信。auto status 仅作观察，禁止自动推进。

### 5.2 仓外验证副本

lead 准备无共享管理区、无可写硬链接、无远端写权的仓外一次性完整副本，起点 S，只同步两份受测文件并核 SHA。核准离线依赖与锁文件一致，Node ≥24。隔离 HOME、FLOW_HOME、XDG、npm 缓存、TMPDIR，固定可信工具，清除 Git/Node 注入，禁系统/全局配置、个人 hooks、交互和联网。既有回归可能产生临时物，仅在隔离验证环境运行。03 写操作仍仅限 X。

02 已有测试顶层要求 `PF_LAYOUT_FIXTURE_PARENT`，还校验 uid 501、dev 16777233、inode 154808440 及 0700。此为 J 的历史代码约束，绝非目录授权。必须由 lead 核实实物并单独获准使用，不得猜路径、接管旧夹具或修改已验收测试。若无法满足，03 的已获准定向验证可单记，02 与完整检查停报未验证。

先写最小行为反例，在仅含类型和可导入占位的核心上取得真实预期断言失败，再写对应逻辑。加载失败、权限拒绝或刻意无关断言不算行为红例。每次保留测试与核心摘要、脱敏原输出、时间顺序和退出码。不得补造先红历史。下列命令逐条捕获状态，红例与最终全绿分开，禁止吞错。

```sh
test "$(pwd -P)" = "${PF_LAYOUT_VERIFY_ROOT:?}"
test "$(git rev-parse --verify HEAD)" = "${PF_LAYOUT_BASE:?}"
git cat-file -e 'fe9446e924012c45ef198c2519c08fdb071712c9^{commit}'
test -n "${PF_LAYOUT_03_FIXTURE_PARENT:?}"
test -n "${PF_LAYOUT_FIXTURE_PARENT:?}"
node --version
npm --version
git --version
shasum -a 256 src/core/fixed-layout-custody.ts tests/fixed-layout-custody.test.ts
node --test tests/fixed-layout-custody.test.ts
node --test tests/fixed-layout.test.ts
node --test tests/fixed-layout-init.test.ts
npm run typecheck
npm run check
npm run docs:check
shasum -a 256 src/core/fixed-layout-custody.ts tests/fixed-layout-custody.test.ts
```

最终六条自检命令全部退出 0。逐套列总数、通过、失败、跳过、取消、待办与超时，确认断源读取及拒绝分支确实运行。不得用筛选命令替代全套。docs:check 仅覆盖既有快照和版本。缺历史、依赖、隔离或时间就保留事实，不安装、不借用真实环境。

### 5.3 清单、回执与终检

1. `attempts.jsonl` 每次内容验证一行，只追加。包含序号、阶段、执行者、时间、环境和版本、命令、cwd 代号、S、受测摘要、退出码或 null、信号、关键输出及首败/重试原因。写明脱敏原输出位置。不得含真实秘密和个人材料。冻结后发生的终检及任何失败由 lead 仓外另留，返修另起记录保留旧前缀。
2. 交付 `manifest.json` 与测试中的备份清单严格分开。交付清单含 taskId、planVersion、setup、执行者、sourceSha256 和 files。files 恰为 C1–C8 八份 Markdown 与 attempts.jsonl，每项 path 为目录内文件名、bytes 与 sha256 如实记录。禁止收自身、回执及未来提交号。先核父级无链接，用下列只读命令复算。缺件、额外、改字节和越界负例只在 X 内以合成数据验证，不篡改交付物。

```sh
node --input-type=module <<'NODE'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const dir='docs/engineering/evidence/PF-LAYOUT-03/'
const names='scope.md binding.md integrity.md issue.md recovery.md revocation.md effects.md verification.md attempts.jsonl'.split(' ').sort()
const source=['src/core/fixed-layout-custody.ts','tests/fixed-layout-custody.test.ts']
const read=p=>{
  const s=fs.lstatSync(p)
  assert(s.isFile() && s.nlink===1)
  return fs.readFileSync(p)
}
const sha=b=>createHash('sha256').update(b).digest('hex')
assert.deepEqual(fs.readdirSync(dir).sort(),[...names,'manifest.json'].sort())
const raw=read(dir+'manifest.json'), m=JSON.parse(raw)
assert.equal(m.taskId,'PF-LAYOUT-03')
assert.equal(m.planVersion,1)
assert(process.env.PF_LAYOUT_BASE && m.setup===process.env.PF_LAYOUT_BASE)
assert.deepEqual(m.files.map(f=>f.path).sort(),names)
for (const f of m.files) {
  const b=read(dir+f.path)
  assert.equal(b.length,f.bytes)
  assert.equal(sha(b),f.sha256)
}
assert.deepEqual(Object.keys(m.sourceSha256).sort(),source)
for (const p of source) assert.equal(sha(read(p)),m.sourceSha256[p])
console.log('manifest',sha(raw),'files',m.files.length)
NODE
```

3. `requireCommit=true` 与 `checkReturn=true` 是未来交付条件，不授予提交权限。另获授权且验证完成后，仅以受测源码、测试和证据形成 D，回执前言 `verified_against` 写实际 D，单独回执提交形成 F。返修保留历史并重新绑定受测内容。禁止 amend、重写历史或预报终检结果。
4. 在施工仓核对每次暂存、逐提交和合计差异，最终相对 S 恰为 13 个新增普通文件。检查忽略项及内容变化，工作树和暂存区干净，包书对 S 和原件无差异。终检固定本次实得 F，再核没有漂移。

```sh
set -eu
export GIT_OPTIONAL_LOCKS=0
test "$(pwd -P)" = /private/tmp/pf-layout-03.CFfQxm/repo
test "$(git branch --show-current)" = layout/pf-layout-03-setup
F=$(git rev-parse --verify HEAD)
git merge-base --is-ancestor "${PF_LAYOUT_BASE:?}" "$F"
test "$F" != "$PF_LAYOUT_BASE"
git -c core.quotePath=false log --format=%H --name-status --no-renames "$PF_LAYOUT_BASE".."$F"
git diff --check "${PF_LAYOUT_BASE:?}"
git diff --name-status --no-renames "${PF_LAYOUT_BASE:?}"
git diff --cached --name-only
git status --porcelain=v1 --untracked-files=all --ignored
git diff --exit-code "$PF_LAYOUT_BASE" -- docs/engineering/tasks/PF-LAYOUT-03.task.json docs/engineering/tasks/任务书-PF-LAYOUT-03.md
test -z "$(git status --porcelain=v1 --untracked-files=all)"
node src/cli.ts check-return --task=docs/engineering/tasks/PF-LAYOUT-03.task.json --receipt=docs/engineering/tasks/交付-PF-LAYOUT-03.md --base="${PF_LAYOUT_BASE:?}" --json
test "$(git rev-parse HEAD)" = "$F"
```

终检标准见 C9。lead 在仓外留 F、清单复算值、stdout、stderr、退出码、实际路径比对和独审意见，不回填形成循环。CR-03、CR-10、角色独立性、R1–R6 与真实写集人工复核。无论何种技术结论，均不执行正式 gate。

## Experience

### Search record

lead 已执行 node src/cli.ts lesson suggest --include-kit --role=builder --limit=3 --json。合并 entries=[]，operator.state=ok，operator.entries=7（库条目数），project 无命中，kit.state=unavailable（06-通用经验目录不存在，未检索通用库）。无候选注入。

施工席在 `## 经验系统交付检查` 写采纳、未采纳及原因、新增三行。无候选照实说明。新增先在 `## 本次发现` 分六行填写触发信号、一句话结论、证据、适用范围、失效条件、复核日期，每行用 `- 字段：值`。无则写“无新增经验/知识/规则”。若有通用建议需另交 GEN，先停报 lead 另包或退 Astra 升版，不擅增文件、不写台账或 kit。

## Document impact

仅新增未接线的合成记录核心、私有测试、专属证据和回执。生产接口、布局登记、配置与用户流程不变，无既有文档需同步。包书由 lead 另行冻结，施工不得改写。

## 6. 回执和停止点

唯一回执 `docs/engineering/tasks/交付-PF-LAYOUT-03.md`。前言含 title、doc_type=delivery_receipt、status、owner、last_verified、verified_against。owner 写实际施工者，留实际模型、会话和执行方式。就绪仅 READY_FOR_REVIEW，阻断写 BLOCKED，未形成 D 如实写明缺口。不得自称独审或填正式验收。十节标题及内容如下。

1. `## 一句话结果`　对象、实际交付与局限。
2. `## 变更文件`　逐行反引号列精确仓内路径，CR-12 排除回执自身，另核回执 blob。
3. `## 逐条判据结论`　C1–C9 逐条列事实、路径、结论与缺口，C9 区分待 F 后复核部分。
4. `## 验证证据`　按先红、后绿顺序列命令、退出、关键输出、S、D 及清单 SHA-256。
5. `## 未验证`　列未测项、原因及补证条件，含真实保管、身份、防回滚、平台和 E1。
6. `## 自决记录`　逐条写决定、理由与影响，无则写无。
7. `## 需要人工复核`　列实际待核项和建议，区分事实与建议。
8. `## 经验系统交付检查`　按 Experience 三行填写。
9. `## 本次发现`　六字段或明确无新增。
10. `## 需要决定`　无则写无，有则按下述格式列出。

有待决项时逐项六行填 `needs`（user / lead / astra）、`blocking`（true / false）、`question`、`options`、`recommendation`、`consequence`，向 lead 汇总“待你决定（N 项）”。阻断项先停，未授权的命令不执行。预计 210 分钟，可延长估计 60 分钟，置信度 low。L3。对象及时间绑定、重放负例、两阶段恢复、隔离回归与证据复算的规划估计，未实测。环境准备和另席审计另计。

**止于第 3 行的合成技术复核。** 任一关键证据不足不签不启用。真实受信来源、保管与反回滚另案。E1 尚需真实接收基线、无环封本与作者投影、setup 分版和四入口独立复验。普通/受管接入、产品级证据导出和备份恢复、清理、逐项迁移均分开立项。
