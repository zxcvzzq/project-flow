---
title: PF 固定布局合同 v2
doc_type: plan
status: draft_unsigned
owner: lead
contract: PF-FIXED-LAYOUT-v2
spec_task: PF-LAYOUT-01
---

# PF 固定布局合同 v2

> 版本：`PF-FIXED-LAYOUT-v2`（PF-LAYOUT-01 的仓内自足副本）。状态仍为 `draft_unsigned`；本文件不是运行配置，不签发自己，也不授权写入。登记不代表位置已存在、已创建、已忽略、已备份、已清理保护或已接入。

## 1. 范围与现行／兼容／目标

本文把 2026-12-19 受审的固定布局稿与路径登记表落在仓内，供实现、测试和独立复核逐项对照。仓内合同不依赖仓外附件，不在运行时读取附件或 `layout.json`。受审数值口径是：**122 行、9 个根、8 组共享策略、92 项可解析、30 项仅描述**；生命周期为现行（existing，65）、目标（proposed，51）、只读兼容（legacy，6）。原始任务输入是 `PF-FIXED-LAYOUT-v2.md`（SHA-256 `801ad18c771a80a8ac793b703bb249ee57a67f724f42f1421cb69e732bcf2d8c`）和 `PF-PATH-REGISTRY-v2.json`（SHA-256 `e09726f97760ec50def7bf09c01d1b031e6c6fd4871fc8e3ba3e96e3073a193d`）。

- **现行 existing（65）**：保留原合同、原路径和现有程序行为。登记与纯词法结果不改变 `FLOW_HOME`、job ledger、证据、账本或备份的读写方式；现有运行、清理、来源证明和身份算法不由本片修改。
- **兼容 legacy（6）**：仅延续旧位置的只读识别与迁移描述。旧 Git 项目内 `docs/engineering/evidence/agent-runs.jsonl`、`quota.jsonl` 等不获得新写权，不能以旧模板重写旧账本。非 Git 的原有写路保持独立，不靠改路径迁移。
- **目标 proposed（51）**：均为设计占位，只可用于纯词法往返，不得据此声称 `.pf/`、作者目录、受管工作树、备份或清理已经建立。不得因登记而自动创建目录、修改忽略规则、移动旧对象或切换写根。

**本片实际提供的能力**是一个不接线的 TypeScript 核心模块和 `node:test`：冻结的元数据登记、无 I/O 的严格模板展开与分类、一个只读 Git 定位探测。只有当用户显式调用定位函数时才启动有界只读 Git 并解析真实目录。模块不是实路径授权器，不证明防篡改、独立来源或权限；不能据其输出直接读写文件。

**本片明确不做的事**：不新增或接入 CLI、plugin、MCP、自动调度、观察端、写盘 API；不初始化项目、不建 `.pf`、不安装排除项、不迁移、不导出、不备份、不清理；不写现有账本或运行记录；不批准旧包、不豁免、不接入 E1。本文件与测试证明的是基础模块契约，不是布局已生效、项目已验收或正式 gate 已通过。

## 2. 责任席与读写边界

责任席负责定义、审签或维护，并不因此自动取得写权。`read` 和 `write` 是候选角色上限，仍须与实际任务写集、对象权限、阶段和执行身份取交集。`none` 表示 PF 本身在该行没有写权，不表示其他协议可以任意写。多席列表示按操作分权，同一对象同一时刻只设一名写者；读者角色不扩展为公开读取。

## 3. 严格路径词法

`generateLayoutPath(templateId, params)` 与 `classifyLayoutPath(root, relativePath)` 是两个纯词法接口：不读环境、磁盘或 Git，不访问注册表外的模板，不修改调用参数或登记对象。登记表深度冻结，查询返回新副本。路径始终是相对所声明根的 POSIX 文本，根由调用方单独选择，不能拼成绝对路径后提交分类。

**原文先检，之后才做精确匹配**。分类拒绝非字符串、空串、NUL/其它控制字符、任何空白、反斜杠、`//` 开头（UNC/双斜线）、`/` 开头绝对路径、盘符路径、空段、`.` 段和 `..` 段。不裁剪、不折叠、不替换、不宽松解码。目录模板恰好保留一个尾随 `/`；文件模板不接受尾随 `/`。静态模板优先且必须根相符；动态模板按模板先后捕获并验证每个槽。重复槽必须捕获相同值。若多个有效解析命中则报 `AMBIGUOUS_PATH`，不返回任一落点。对无法安全验证的目录缺尾斜线不借用同名文件模板；非法的有根路径明确无效，合法但未登记的路径（包括相似前缀 `.pf-old`、未绑定保管路径和仅描述项）明确未知，均不返回可用落点。分类失败不泄漏可用的模板参数或路径。

典型往返包括：`task(taskId=PF-LAYOUT-01)` → C 的 `docs/engineering/tasks/PF-LAYOUT-01.task.json`；`tmp(runId=r-1, attempt=2)` → W 的 `.pf/tmp/r-1/2/`。H 下 `runner` 与 `quota` 必须带 `cloneKey`；J 下 `events` 等必须带 `projectKey`。同名模板在不同根不互通，例如 C 的任务路径不能按 W 解析。

**受控槽**：`n` 和 `attempt` 是正的 JavaScript 安全整数，字面路径无前导零；`date` 是真实的 `YYYY-MM-DD`（含闰年校验）；`ext` 为 1–10 位小写字母数字；`file`、`report` 是最多 128 个 Unicode 码点的受控文件名，不含 `..` 或尾点；`cloneKey` 是 16 位小写十六进制，或可选的受控命名前缀加连字符加 16 位小写十六进制；`projectKey` 恰为 64 位小写十六进制；其余槽为非空、至多 128 位的 ASCII 标识符（字母、数字、下划线、连字符）。生成时数字槽必须是数字类型，其余必须是字符串；分类从字面捕获并按同一域验证。

**保留名**：`task-evidence`、`task-manifest` 的 `<taskId>` 不得为 `model-feedback`；`tmp` 的 `<runId>` 不得为 `operations`。保留目录仍由各自专门模板表达，不能借同类通配模板抢占。模板缺失、额外、错误类型、越界值和仅描述项分别给出可判读错误；生成抛 `LayoutPathError`（含 `code` 和 `stage=generate`），分类返回冻结的失败对象（`reason=invalid|unknown|ambiguous`、`code`、`message`，歧义时可有候选模板 ID）。

## 4. 只读工作区定位

`locateLayoutWorkspace(startDir, options?)` 仅由调用方给出显式起点，不猜当前目录、分支名、上级目录名或 `.git` 目录存在性。起点先取真实路径并验证为目录。默认 `defaultLayoutGitProbe` 使用无 shell 的参数数组；超时默认 5000 ms，输出上限 1 MiB，标准输入忽略，禁止交互和可选锁。继承环境中的 `GIT_DIR`、`GIT_WORK_TREE`、`GIT_COMMON_DIR`、索引/对象/替代对象、配置注入、引用替换等可能错绑 Git 的变量会从副本清除；强制 `GIT_TERMINAL_PROMPT=0`、`GIT_OPTIONAL_LOCKS=0`、`GIT_PAGER=cat`、`PAGER=cat`、`LC_ALL=C`。没有 shell、网络操作或写 Git 的命令。

探测逐步确认非 bare 且在 worktree 内，取得 checkout 根、绝对 git-dir 与 common-dir，解析 `git worktree list` 的登记（支持 porcelain 的 NUL 形式；旧 Git 不支持 `-z` 时仅在确认为未知选项错误后回退普通 porcelain，没有其它猜测）。登记中第一条是主工作树，解析并规范化真实路径；核对当前 checkout 恰有一条登记，并用主树为 cwd 的三次只读查询独立核对主树根、git-dir 与 common-dir。主树缺失或不可证、当前根未登记或重复、身份关系矛盾、bare、仓库损坏、Git 不可用/超时/非零/输出畸形均显式失败。

成功返回冻结对象 `{ checkoutRoot, workspaceRoot, gitDir, commonDir, isLinked }`。在普通主树根或子目录起始，`checkoutRoot` 是主树真实根、`gitDir === commonDir`、`isLinked=false`；在 linked 树根或子目录起始，`checkoutRoot` 是该 linked 树真实根，`workspaceRoot` 仍是第一条登记的主树，`gitDir !== commonDir`、`isLinked=true`。测试夹具用含空格和非 ASCII 字符的自建临时目录验证。定位函数不创造 `.pf`、锁或临时目录，也不修改忽略、索引或配置；它不把定位结果变成写授权。

## 5. 身份、保管与生命周期

**两种账本身份不得混写。** Git 项目内的旧版 `old-runs`／`old-quota` 仅兼容描述，不获得新写权；新 Runner Ledger 在 H 下以 `cloneKey` 分区（如 `runner-ledger/projects/<cloneKey>/...`）。job 事件、ACK、事务等仍在 J 下按 `projectKey` 分区（如 `projects/<projectKey>/events.jsonl`）。两个键的算法、生成和读取由既有账本代码继续负责；本模块只校验登记的字面格式，不复制或改变键算法，也没有“为旧 Git 项目自动换账本”的行为。

**仓外保管与作者原件。** H 的 FLOW_HOME 相对后缀不改变环境解析；K 是逐对象批准的独立保管根或文件绑定，不能由调用者用文件名猜出或拼绝对路径；G/R/O 的绑定、历史路径和外部引用按各实例冻结。D 是目标的同目录派生临时物，继承目标信任域，不是独立备份。作者草稿（`draft-*` 等，归 A，按 `sessionId` 分区）与 lead 签发的具名精确版本（`issued-*`，归 L）只按词法区分；登记不创建目录、不签发、不证明来源或不可替换性，真实审签和正式批准仍由各自独立机制保存。原件、批准链、来源和外部保管引用须可追溯、不可变、可独立恢复；不把本模块的字符串输出当作批准或来源凭据。

**普通运行与受管运行分界。** 普通 `run` 与受管 `managed-job` 尚未统一建树承诺，本片也不接入。后续只对新受理版本使用 W 的 `.pf/worktrees/<runId>/<attempt>/` 等目标模板；受管运行当前以冻结 `ledgerRoot`/`stateDir` 下的 job ledger、计划、尝试、日志和隔离区为准。历史与在飞任务继续走冻结路径，禁止双写或中途切根；每次新尝试使用新树和日志，不能覆盖、复用或丢弃首次失败。旧 `.scratch/`、`.worktrees/`、`.backups/` 与仓外旧引用保持原位，只能经独立授权的逐项迁移处理。

**旧包、权限与批准。** 受审盘点中的旧包候选全部是 `candidate-not-approved`，旧件不会因存在、相邻、mtime 或回执自报状态而获批。已验收旧件只存档，不补签；负责人逐项精确批准并登记版本或带摘要的修订标识、原路径、原件摘要、用途、范围、基线及批准引用后才可作为 legacy。本片批准数为零，不迁移、不重签、不豁免。内容、引用、版本或范围一变即失效。共享入口和共享写集串行，一个对象一个写者。附件只在交付树外作只读输入，不能替换或复制为运行配置。

**备份、恢复与清理不自动执行。** `.pf/backups/` 与项目同故障域，不能仅凭同目录打包声称可恢复；必须在项目外保存独立副本并做隔离恢复复验，列出 Git 引用、原件、未归档失败、账本一致点和排除项，不打包活动树、凭据、私有缓存或自身。清理前逐对象核对持有者、期限、引用、租约、是否唯一材料和已验证恢复点；禁止全目录清空、按 mtime 强删、强解锁、丢弃未归档失败和 `git clean -fdx`。没有恢复窗口、保管人、外部位置、演练或逐项授权时保持不动。八组策略如下展开；本片只登记策略文本，不实现清理器或备份器。

## 6. E1 阻塞与分批停止点

**E1 仍为 BLOCKED，本片不会解除它。** 受审稿列出的三项编译阻塞是：① 旧 E1 工作树路径不是新尝试路径且缺真实 head/base，须先由 DSH 核实实际接收版本与干净集成点、经负责人批准绑定方案并重编审签；② 封本投影与作者投影若各保留对方删除的字段会形成双摘要循环依赖，须另案冻结无环投影版本、顺序和复算向量，禁止偷偷多删字段；③ setup 不得预写自身 OID，已知输入提交 I、包书落仓后的 setup S 与包内 `verified_against` 必须分版，禁止用浮动 HEAD 冒充冻结值。后续还需对 `brief`、`dispatch`、`run`、`run --managed` 四入口分别复核权威校验、旧包审批、拒绝先于副作用和真实例外样本；本片不实施这些入口检查，不批准旧包，不声称四入口已验证。

以下顺序来自同一受审稿。每行是独立交付与不通过时的停止点，本片只完成第 1 行所指的基础文档、登记、纯解析和只读定位；测试通过不自动放行下一行。

| 顺序 | 独立交付 | 放行证明／不通过时停止点 |
|---|---|---|
| 1 + 2a | PF-LAYOUT-01 文档、登记、无写入解析与定位 | 真实临时主树/ linked 树、往返、负例和前后快照；只验证基础，不初始化；失败停草稿或退修 |
| 2b | 元数据、身份关联、本地排除、边界和旧引用只读访问 | 初始化可逆、无污染、排除、逃逸拒绝；缺证不启用写入 |
| 3 | 作者原件、审批、备份和签发记录 | 可重算、不可改、可独立恢复、撤销有效；未满足不签不启用 |
| 4 | E1 双模式、四入口前置校验 | 编译阻塞消除、全矩阵与独立复验通过；否则 E1 保持 BLOCKED |
| 5a / 5b | 普通运行、受管运行分开接入 | 树、租约、失败保全、旧任务恢复和观察一致；失败停止新受理并保留冻结读路和在飞状态 |
| 6 | 任务证据验证、导出、备份恢复、清理分别验收 | 漏件/改字节检出、快照绑定最终 HEAD、异地恢复、逐项清理演练；未通过不得清理 |
| 7 | 逐项存量迁移 | 双端可追溯、逐项批准、可撤回；失败保留旧根，不批量放行 |

## 7. 模块接口与本次未接线声明

仓内实现位于 `src/core/fixed-layout.ts`。公开的只读登记为 `PATH_REGISTRY`，辅助查询为 `getLayoutEntry`、`listLayoutEntries`、`getLayoutPolicy`；展开为 `generateLayoutPath`，分类为 `classifyLayoutPath`，定位为 `locateLayoutWorkspace` 与 `defaultLayoutGitProbe`。`LayoutPathError` 用 `code` 和 `stage=generate` 报生成失败；`LayoutLocatorError` 用 `code`、`stage` 和 `reason` 报定位失败。`stage` 区分 `start`、`bootstrap`、`checkout-root`、`git-dir`、`common-dir`、`worktree-list`、`identity`、`main-verification` 等阶段；探测错误区分不可用、超时、输出超限、非仓库、非零失败和畸形输出。

导入模块只会建立冻结登记和纯模板索引，不执行 Git、不读磁盘、不改环境。只有显式调用定位函数才会使用 Node 只读路径查询和 Git 探测。CLI、plugin、MCP、run、managed-job、authoring、gate、evidence、备份、清理和账本路径都没有引用本模块；没有新增入口、任务调度或配置装载。仓内合同和登记表是审计对照，不是运行时配置。后续接线、初始化、排除规则、签发、E1、迁移和独立验收均须另包、独立审计并取得相应授权。


## 附录 A：登记表逐行核对

以下由同一受审登记表生成的仓内副本，只为可读核对；代码内嵌的 `PATH_REGISTRY` 是实际只读常量，测试独立核对 122 行及关键摘要。能力为 `resolvable` 的行可做严格词法往返，仍不授权磁盘写入；`describe-only` 的行保留完整描述和拒绝原因，生成/分类永不将其解释为可用落点。策略五码展开见 A.3，生命周期标记沿用受审词汇。

### A.1 根、策略、席位与槽

#### 根代码与总览

| 根 | 含义 | 合计 | 可解析 | 仅描述 | 现行 | 目标 | 兼容 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `C` | 当前 checkout 根，版本文件随该 checkout | 34 | 32 | 2 | 31 | 1 | 2 |
| `W` | Git 主项目工作区根，只有这里拟建 .pf | 50 | 46 | 4 | 0 | 47 | 3 |
| `H` | 现行 FLOW_HOME，默认 ~/.project-flow | 4 | 3 | 1 | 4 | 0 | 0 |
| `J` | 现行 job ledgerRoot，默认 H/job-ledger，尊重显式覆盖及冻结 stateDir | 13 | 11 | 2 | 13 | 0 | 0 |
| `G` | Git 解析出的管理根，具体基准见每行 | 5 | 0 | 5 | 4 | 1 | 0 |
| `K` | 逐对象批准的独立保管根或文件绑定，不能由调用者拼绝对路径 | 9 | 0 | 9 | 7 | 2 | 0 |
| `R` | 既有接收器指定目录，按实例冻结 | 2 | 0 | 2 | 2 | 0 | 0 |
| `D` | 从已登记目标派生的同目录临时物，继承目标信任域 | 4 | 0 | 4 | 4 | 0 | 0 |
| `O` | 既有外部引用绑定的只读历史根 | 1 | 0 | 1 | 0 | 0 | 1 |

#### 责任与读写角色

| 代码 | 角色含义 |
| --- | --- |
| `P` | 负责人 |
| `L` | DSH 的 PF 主会话 |
| `A` | Astra |
| `B` | 获派 builder |
| `U` | 独立 auditor |
| `M` | 运行管理器及对应服务 |
| `K` | 获授权保管人或受信写者 |
| `O` | 操作者或获批运维 |
| `G` | Git 或获授权的 Git 管理流程 |
| `T` | 获准测试席 |
| `R` | 获授权的项目读者 |
| `V` | 受信核验器 |

#### 策略展开（retention／backup／cleanup）

| 策略 | retention 保留与引用 | backup 备灾与保全 | cleanup 处置门槛 |
| --- | --- | --- | --- |
| `V` | 保留版本历史及引用 | Git 对象与独立镜像 | 按变更评审修订，禁止自动清 |
| `A` | 原件和变更链长期保留 | 独立受控副本、清单与恢复复验 | 仅追加或升版，禁止自动清 |
| `J` | 按事件及恢复窗口保留，争议冻结 | 一致性快照与增量回放验证 | 按原事务或归档协议处置，禁止通用清理 |
| `F` | 保留至验收、申诉与恢复关闭，失败未归档永久冻结清理 | 独立保全失败和唯一材料 | 归档复验后逐项批准，工作树经 Git 注销 |
| `S` | 保留到替代或规定到期 | 受控备份，敏感配置单独加密或重新配置 | 所有者确认替代和无引用后逐项退役 |
| `T` | 仅限活跃事务或租期 | 不备份运行锁和令牌，另存审计事件 | 原持有者按协议释放，异常先核实，禁止按年龄强删 |
| `X` | 可重建且无活动引用时可过期 | 无唯一材料方可免备份 | 按登记身份、到期与无租约逐项回收，失败材料先转保全 |
| `B` | 至少保留已验证恢复点，具体窗口待批 | 项目外独立副本和恢复演练 | 替代恢复点已验证并获批准后逐份淘汰 |

#### 受控槽

| 槽名 | 允许域 | 可解析模板内出现次数 |
| --- | --- | --- |
| `approvalId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 2 |
| `attempt` | 正安全整数（非前导零） | 9 |
| `backupId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 3 |
| `batchId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 6 |
| `cloneKey` | 16 位小写十六进制，或受控前缀加连字符加 16 位十六进制 | 2 |
| `date` | 真实 YYYY-MM-DD（闰年校验） | 1 |
| `exportId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 6 |
| `ext` | 1–10 位小写字母数字 | 1 |
| `file` | ≤128 码点受控文件名，无 ..、无尾点 | 3 |
| `fixtureId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 2 |
| `kind` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 1 |
| `n` | 正安全整数（非前导零） | 7 |
| `notificationEventId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 1 |
| `operationId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 4 |
| `projectKey` | 恰为 64 位小写十六进制 | 7 |
| `report` | ≤128 码点受控文件名，无 ..、无尾点 | 1 |
| `resourceId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 1 |
| `revisionId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 4 |
| `runId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 14 |
| `sessionId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 3 |
| `sourceId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 2 |
| `taskId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 19 |
| `topic` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 1 |
| `txId` | 非空 ASCII 标识符，≤128 位字母/数字/下划线/连字符 | 1 |

#### A.2 按根逐行登记（顺序与受审表一致）

### 根 C — 当前 checkout 根，版本文件随该 checkout

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `project-config` | `.flow.json` | existing | L | R, L, M | L, O | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `gate-config` | `gate.json` | existing | L | R, L, V | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：需独立授权。 约束：需独立授权 |
| `models-example` | `models.example.json` | existing | L | R, O | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `readme` | `README.md` | existing | L | R | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `ignore` | `.gitignore` | existing | L | R | L, O | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：保留项目自有段。 约束：保留项目自有段 |
| `doc-config` | `docs/.doc-system.json` | existing | L | R | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `doc-home` | `docs/README.md` | existing | L | R | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `summary-index` | `docs/summaries/README.md` | existing | L | R | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `design` | `docs/design/<file>` | existing | L | R | L, B | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `kit` | `docs/kit/` | existing | K | R | — | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只读快照。 约束：只读快照 |
| `engineering` | `docs/engineering/README.md` | existing | L | R | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `task-index` | `docs/engineering/tasks/README.md` | existing | L | R | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：人工维护。 约束：人工维护 |
| `task` | `docs/engineering/tasks/<taskId>.task.json` | existing | L | R, B, U | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：Astra起草，lead提交精确版本。 约束：Astra起草，lead提交精确版本 |
| `book` | `docs/engineering/tasks/任务书-<taskId>.md` | existing | L | R, B, U | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `receipt` | `docs/engineering/tasks/交付-<taskId>.md` | existing | L | R, B, U | B, M, K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅本任务，审计由只读席交文、受控写者归档。 约束：仅本任务，审计由只读席交文、受控写者归档 |
| `plan` | `docs/engineering/plans/<file>` | existing | L | R | L, B | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `review` | `docs/engineering/review/<file>` | existing | L | R, U | L, K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：原始独审与裁决分记。 约束：原始独审与裁决分记 |
| `risk` | `docs/engineering/risk-exceptions.md` | existing | P | R, L | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：需负责人批准。 约束：需负责人批准 |
| `project-lessons` | `docs/engineering/ledger/经验台账.md` | existing | L | R | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `proposal` | `docs/engineering/experience/GEN-<taskId>.md` | existing | L | R | B | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：另须任务写集授权。 约束：另须任务写集授权 |
| `audit-plan` | `docs/engineering/audit/plan.json` | existing | L | R, U | L, K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `audit-evidence` | `docs/engineering/audit/evidence.json` | existing | K | R, U | K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `audit-report` | `docs/engineering/audit/<report>.md` | existing | L | R, U | L, K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：含报告、改进方案与审计任务书。 约束：含报告、改进方案与审计任务书 |
| `evidence-index` | `docs/engineering/evidence/index.json` | existing | K | R, V | K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `evidence-flat` | `docs/engineering/evidence/<topic>-<date>.<ext>` | existing | K | R, V | K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只认现行证据命名。 约束：只认现行证据命名 |
| `task-evidence` | `docs/engineering/evidence/<taskId>/` | existing | B | R, L, U, V | B, K | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：保留字排除model-feedback，按本任务清单核对。 约束：保留字排除model-feedback，按本任务清单核对 |
| `feedback` | `docs/engineering/evidence/model-feedback/<runId>.json` | existing | L | R, L, M | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `feedback-events` | `docs/engineering/evidence/model-feedback/<runId>.events.jsonl` | existing | L | R, L, M | L | tracked | V | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `task-manifest` | `docs/engineering/evidence/<taskId>/manifest.json` | proposed | B | R, L, U, V | B, K | tracked | V | 1 | resolvable | 拟议词法占位（proposed）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：本片拟采用，尚无通用递归核验。 约束：本片拟采用，尚无通用递归核验 |
| `models` | `models.json` | existing | O | O, M | O | ignored | S | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：依本仓忽略规则，禁入发布包。 约束：依本仓忽略规则，禁入发布包 |
| `latest-gate` | `docs/engineering/evidence/gate-latest.json` | existing | M | R, L, V | M | ignored | S | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：可替换快照，不能代替正式归档。 约束：可替换快照，不能代替正式归档 |
| `command-log` | `docs/engineering/evidence/runs.jsonl` | existing | M | L, O, M | M | ignored | J | 1 | resolvable | 已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `old-runs` | `docs/engineering/evidence/agent-runs.jsonl` | legacy | M | L, M, V | — | preserve | J | 1 | describe-only | 仅描述：旧版 Git 项目内账本只作迁移兼容描述；新写入由已独立登记的 Runner Ledger 分区承接，不能按本模板重写旧账本。 本模块拒绝解析此登记路径。 约束：Git项目仅兼容读，确认非Git的原有写路独立保留 |
| `old-quota` | `docs/engineering/evidence/quota.jsonl` | legacy | M | L, M, V | — | preserve | J | 1 | describe-only | 仅描述：旧版 Git 项目内账本只作迁移兼容描述；新写入由已独立登记的 Runner Ledger 分区承接，不能按本模板重写旧账本。 本模块拒绝解析此登记路径。 约束：Git项目仅兼容读，确认非Git的原有写路独立保留 |

### 根 W — Git 主项目工作区根，只有这里拟建 .pf

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `layout` | `.pf/layout.json` | proposed | O | L, O, M, V | O | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：版本和稳定身份绑定，非运行状态。 约束：版本和稳定身份绑定，非运行状态 |
| `history-manifest` | `.pf/authoring/history/<sourceId>/manifest.json` | proposed | K | K, L, V | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `history` | `.pf/authoring/history/<sourceId>/originals/` | proposed | K | K, L, V | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `draft-task` | `.pf/authoring/drafts/<sessionId>/<taskId>/v<n>/<taskId>.task.json` | proposed | A | A, L, K | A | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `draft-book` | `.pf/authoring/drafts/<sessionId>/<taskId>/v<n>/任务书-<taskId>.md` | proposed | A | A, L, K | A | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `draft-manifest` | `.pf/authoring/drafts/<sessionId>/<taskId>/v<n>/manifest.json` | proposed | A | A, L, K | A | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `issued-task` | `.pf/authoring/issued/<taskId>/v<n>/<taskId>.task.json` | proposed | L | L, K, V, B, U, M | L | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅获准精确版本。 约束：仅获准精确版本 |
| `issued-book` | `.pf/authoring/issued/<taskId>/v<n>/任务书-<taskId>.md` | proposed | L | L, K, V, B, U, M | L | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `issued-manifest` | `.pf/authoring/issued/<taskId>/v<n>/manifest.json` | proposed | L | L, K, V | L | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `issuance` | `.pf/authoring/issued/<taskId>/v<n>/issuance.json` | proposed | L | P, L, K, V | L | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `approval` | `.pf/authoring/approvals/<approvalId>/approval.json` | proposed | P | P, L, K, V | P, K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅凭负责人真实决定登记。 约束：仅凭负责人真实决定登记 |
| `approval-source` | `.pf/authoring/approvals/<approvalId>/originals/` | proposed | P | P, L, K | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `legacy-manifest` | `.pf/authoring/legacy/<taskId>/<revisionId>/manifest.json` | proposed | L | P, L, K, V | L, K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：获准单项。 约束：获准单项 |
| `legacy-bytes` | `.pf/authoring/legacy/<taskId>/<revisionId>/originals/` | proposed | K | L, K, V, B, U, M | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅获准原字节。 约束：仅获准原字节 |
| `fixture-manifest` | `.pf/authoring/fixtures/<fixtureId>/<revisionId>/manifest.json` | proposed | T | T, V | T | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：测试专域。 约束：测试专域 |
| `fixture-files` | `.pf/authoring/fixtures/<fixtureId>/<revisionId>/originals/` | proposed | T | T, V | T | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `sources-index` | `.pf/authoring/indexes/sources.jsonl` | proposed | K | L, K, V | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `drafts-index` | `.pf/authoring/indexes/drafts.jsonl` | proposed | L | A, L, K, V | L | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `issuances-index` | `.pf/authoring/indexes/issuances.jsonl` | proposed | L | P, L, K, V | L | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `approvals-index` | `.pf/authoring/indexes/approvals.jsonl` | proposed | K | P, L, K, V | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `legacy-index` | `.pf/authoring/indexes/legacy.jsonl` | proposed | L | P, L, K, V | L | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `revocations-index` | `.pf/authoring/indexes/revocations.jsonl` | proposed | L | P, L, K, V | L, K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只记有权席撤销。 约束：只记有权席撤销 |
| `external-index` | `.pf/authoring/indexes/external.jsonl` | proposed | K | L, K, V | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：最小化引用，禁止复制独立权威。 约束：最小化引用，禁止复制独立权威 |
| `tree` | `.pf/worktrees/<runId>/<attempt>/` | proposed | M | M, L, B, U | M, B | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：M建管，B仅任务写集，U只读。 约束：M建管，B仅任务写集，U只读 |
| `run` | `.pf/runs/<runId>/run.json` | proposed | M | M, L, K, V | M | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `attempt` | `.pf/runs/<runId>/attempts/<attempt>/manifest.json` | proposed | M | M, L, K, V | M | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `inputs` | `.pf/runs/<runId>/attempts/<attempt>/inputs/` | proposed | M | M, L, B, U, V | M | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：核对并冻结只读副本。 约束：核对并冻结只读副本 |
| `stdout` | `.pf/runs/<runId>/attempts/<attempt>/stdout.log` | proposed | M | M, L, K, U | M | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `stderr` | `.pf/runs/<runId>/attempts/<attempt>/stderr.log` | proposed | M | M, L, K, U | M | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `quarantine` | `.pf/runs/<runId>/attempts/<attempt>/quarantine/` | proposed | M | M, L, K | M | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `close` | `.pf/runs/<runId>/attempts/<attempt>/close.json` | proposed | M | M, L, K, V | M | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `lease` | `.pf/leases/<kind>/<resourceId>.json` | proposed | M | M, L | M | ignored | T | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：持有者和代次绑定，释放事件另存。 约束：持有者和代次绑定，释放事件另存 |
| `operation` | `.pf/operations/<operationId>/manifest.json` | proposed | O | L, O, K, V | O | ignored | F | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：无run的初始化、导出、备份、恢复和重建。 约束：无run的初始化、导出、备份、恢复和重建 |
| `export` | `.pf/exports/<batchId>/<exportId>/` | proposed | L | L, K, O | L, M | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：含manifest.json及定名输出。 约束：含manifest.json及定名输出 |
| `backup` | `.pf/backups/<backupId>/` | proposed | K | K, O, P | K | ignored | B | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：含manifest.json及备份载荷。 约束：含manifest.json及备份载荷 |
| `cache` | `.pf/cache/<kind>/<key>/` | proposed | M | M, B, U | M, B | ignored | X | 1 | describe-only | 仅描述：缓存 key 含不透明执行身份，目录由执行域持有，无法以安全可逆模板展开。 本模块拒绝解析此登记路径。 约束：key含执行身份，审计席不获得写权 |
| `tmp` | `.pf/tmp/<runId>/<attempt>/` | proposed | M | M, B, U | M, B | ignored | X | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：独占短命材料。 约束：独占短命材料 |
| `operation-tmp` | `.pf/tmp/operations/<operationId>/` | proposed | O | O, K | O | ignored | X | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：保留operations为命名空间。 约束：保留operations为命名空间 |
| `old-worktrees` | `.worktrees/` | legacy | M | M, L, K | — | preserve | F | 1 | describe-only | 仅描述：旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。 本模块拒绝解析此登记路径。 |
| `old-scratch` | `.scratch/` | legacy | O | O, L, K | — | preserve | F | 1 | describe-only | 仅描述：旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。 本模块拒绝解析此登记路径。 |
| `old-backups` | `.backups/` | legacy | K | K, O, L | — | preserve | B | 1 | describe-only | 仅描述：旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。 本模块拒绝解析此登记路径。 |
| `export-manifest` | `.pf/exports/<batchId>/<exportId>/manifest.json` | proposed | L | L, K, O | L, M | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `review-pack` | `.pf/exports/<batchId>/<exportId>/review.md` | proposed | L | L, K, O | L, M | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `handoff` | `.pf/exports/<batchId>/<exportId>/handoff.md` | proposed | L | L, K, O | L, M | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `dispatch-output` | `.pf/exports/<batchId>/<exportId>/dispatch.md` | proposed | L | L, M | L, M | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：受限提示词，禁含凭据。 约束：受限提示词，禁含凭据 |
| `export-payload` | `.pf/exports/<batchId>/<exportId>/payload/` | proposed | L | L, K, O | L, M | ignored | S | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：其他获准导出按清单列名。 约束：其他获准导出按清单列名 |
| `backup-manifest` | `.pf/backups/<backupId>/manifest.json` | proposed | K | K, O, P | K | ignored | B | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `backup-payload` | `.pf/backups/<backupId>/payload/` | proposed | K | K, O, P | K | ignored | B | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `legacy-inventory` | `.pf/operations/<operationId>/legacy-candidates.jsonl` | proposed | L | P, L, K | L, K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只读盘点快照，不得据此放行。 约束：只读盘点快照，不得据此放行 |
| `migration-map` | `.pf/operations/<operationId>/mapping.jsonl` | proposed | K | P, L, K, V | K | ignored | A | 1 | resolvable | 拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：原引用与双端摘要。 约束：原引用与双端摘要 |

### 根 H — 现行 FLOW_HOME，默认 ~/.project-flow

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `operator-lessons` | `experience/ledger.md` | existing | O | O, L, V | O | external | J | 1 | resolvable | 已登记词法模板（existing）：根 H，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `runner` | `runner-ledger/projects/<cloneKey>/docs/engineering/evidence/agent-runs.jsonl` | existing | M | M, L, V | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 H，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `quota` | `runner-ledger/projects/<cloneKey>/docs/engineering/evidence/quota.jsonl` | existing | M | M, L, V | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 H，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `provenance` | `provenance/projects/<cloneKey>/<objectVersion>.json` | existing | K | K, L, V | K | external | A | 1 | describe-only | 仅描述：来源模式未封印，克隆键与对象版本无独立可证根，只描述而不扩张。 本模块拒绝解析此登记路径。 约束：无封本模式，独立来源根及同根引用 |

### 根 J — 现行 job ledgerRoot，默认 H/job-ledger，尊重显式覆盖及冻结 stateDir

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `accepting` | `state/accepting.json` | existing | M | M, O | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `events` | `projects/<projectKey>/events.jsonl` | existing | M | M, L, V | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `acks` | `projects/<projectKey>/acks.jsonl` | existing | M | M, L, V | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `outbox` | `projects/<projectKey>/outbox/<notificationEventId>.json` | existing | M | M | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `tx` | `projects/<projectKey>/tx/<txId>.json` | existing | M | M | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `projection` | `projects/<projectKey>/projections/runs.json` | existing | M | M, L, V | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `transport` | `projects/<projectKey>/dsh-transport/deliveries.jsonl` | existing | M | M, L | M | external | J | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `job-lock` | `projects/<projectKey>/journal.lock` | existing | M | M | M | external | T | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `managed-state` | `runs/<runId>/` | existing | M | M, L, K | M | external | F | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：已冻结stateDir优先，禁止重推改址；仅登记根，子项按具体模板。 约束：已冻结stateDir优先，禁止重推改址；仅登记根，子项按具体模板 |
| `managed-tree` | `runs/<runId>/worktrees/<prefix8>-a<attempt>/` | existing | M | M, L, B, U | M, B | external | F | 1 | describe-only | 仅描述：运行管理器冻结 stateDir 下的私有布局，短 runId 前缀与命名形态可能重叠，解析位置归管理器。 本模块拒绝解析此登记路径。 约束：managed-job取runId前8位 |
| `supervisor-tree` | `runs/<runId>/worktrees/<runId>-a<attempt>/` | existing | M | M, L, B, U | M, B | external | F | 1 | describe-only | 仅描述：运行管理器冻结 stateDir 下的私有布局，短 runId 前缀与命名形态可能重叠，解析位置归管理器。 本模块拒绝解析此登记路径。 约束：job-supervisor路径形式 |
| `managed-log` | `runs/<runId>/attempt-<attempt>.log` | existing | M | M, L, K | M | external | F | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |
| `managed-quarantine` | `runs/<runId>/quarantine/` | existing | M | M, L, K | M | external | F | 1 | resolvable | 已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 |

### 根 G — Git 解析出的管理根，具体基准见每行

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `hooks` | `hooks/pre-push` | existing | G | G, O | G, O | git-managed | S | 1 | describe-only | 仅描述：Git 有效 hooks 目录受 core.hooksPath 等解析影响，必须由 Git 管理边界确认，不能用仓库相对路径替代。 本模块拒绝解析此登记路径。 约束：以Git有效hooks目录为准，保留core.hooksPath语义 |
| `hook-backup` | `hooks/pre-push.bak` | existing | O | G, O | O | git-managed | S | 1 | describe-only | 仅描述：Git 有效 hooks 目录受 core.hooksPath 等解析影响，必须由 Git 管理边界确认，不能用仓库相对路径替代。 本模块拒绝解析此登记路径。 约束：同有效hooks目录 |
| `push-token` | `flow-push-token` | existing | G | G, O | G | git-managed | T | 1 | describe-only | 仅描述：推送令牌位于当前 git-dir 且为短命凭据，本模块不解析或暴露其位置。 本模块拒绝解析此登记路径。 约束：当前git-dir，0600、300秒、结束清除 |
| `git-worktrees` | `worktrees/<gitId>/` | existing | G | G, M | G | git-managed | J | 1 | describe-only | 仅描述：common-dir 注册元数据仅由 Git 管理；本模块只读 worktree list 验证，不将它解作普通路径。 本模块拒绝解析此登记路径。 约束：common-dir注册元数据，仅经Git管理 |
| `exclude` | `info/exclude` | proposed | G | G, O | G, O | git-managed | S | 1 | describe-only | 仅描述：有效 exclude 受 Git 实际解析影响，未来增补需独立授权，不作为普通文件位置。 本模块拒绝解析此登记路径。 约束：按Git实际解析，未来仅授权增补根锚定规则 |

### 根 K — 逐对象批准的独立保管根或文件绑定，不能由调用者拼绝对路径

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `seal` | `<sealFile>` | existing | K | K, L, V | K | external | A | 1 | describe-only | 仅描述：封本文件名是仓外逐对象绑定符号，不是可通用展开的相对路径。 本模块拒绝解析此登记路径。 约束：dispatch_contract.seal_path绑定仓外普通文件 |
| `sealed-source` | `<sealFile>.sources/<objectVersion>.json` | existing | K | K, L, V | K | external | A | 1 | describe-only | 仅描述：来源引用依赖具体封本绑定与对象版本，不能由通用根安全展开。 本模块拒绝解析此登记路径。 约束：同根引用逐个核验 |
| `formal-approval` | `<approvalFile>` | existing | P | P, K, V | K | external | A | 1 | describe-only | 仅描述：正式审批路径是与 --approval 同一实路径的对象级绑定，单凭模板不能定位或授权。 本模块拒绝解析此登记路径。 约束：formal.approvalPath与--approval同一实路径 |
| `formal-index` | `<archiveDir>/index.jsonl` | existing | K | K, L, V | K | external | A | 1 | describe-only | 仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。 约束：formal.archiveDir预建仓外目录 |
| `formal-copy` | `<archiveDir>/<runId>/approval.json` | existing | K | K, L, V | K | external | A | 1 | describe-only | 仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。 |
| `formal-report` | `<archiveDir>/<runId>/report.json` | existing | K | K, L, V | K | external | A | 1 | describe-only | 仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。 |
| `formal-credential` | `<archiveDir>/<runId>/credential.json` | existing | K | K, L, V | K | external | A | 1 | describe-only | 仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。 |
| `recovery` | `<recoveryDir>/<backupId>/` | proposed | K | K, O, P | K | external | B | 1 | describe-only | 仅描述：恢复目录位于独立故障域，须先获得明确绑定后核验，不能从项目根猜测。 本模块拒绝解析此登记路径。 约束：与项目故障域独立 |
| `issued-offsite` | `<approvedRoot>/issued/<taskId>/v<n>/` | proposed | K | K, L, V, B, U, M | K | external | A | 1 | describe-only | 仅描述：获批替代保管根是独立配置绑定，词法位置不等于同版权威，须另有批准。 本模块拒绝解析此登记路径。 约束：仅获批替代保管，同版唯一权威 |

### 根 R — 既有接收器指定目录，按实例冻结

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `receiver-seen` | `seen.json` | existing | M | M | M | external | J | 1 | describe-only | 仅描述：接收者已冻结目录中的观察文件，冻结目录由接收者独立提供，不与项目工作区混算。 本模块拒绝解析此登记路径。 |
| `receiver-log` | `processed.jsonl` | existing | M | M, L | M | external | J | 1 | describe-only | 仅描述：接收者已冻结目录中的观察文件，冻结目录由接收者独立提供，不与项目工作区混算。 本模块拒绝解析此登记路径。 |

### 根 D — 从已登记目标派生的同目录临时物，继承目标信任域

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `sibling-lock` | `<basename>.lock` | existing | M | M, K, L, O | M, K, L, O | transient | T | 1 | describe-only | 仅描述：锁仅由原协议在目标卷派生；名称、存活与释放依赖持有者，不属于可定位持久布局。 本模块拒绝解析此登记路径。 约束：仅原协议支持的目标，包括索引、账本、运行日志 |
| `atomic-temp` | `<basename>.tmp-<pid>-<nonce>` | existing | M | M, K, L, O | M, K, L, O | transient | T | 1 | describe-only | 仅描述：原子写临时名依赖原实现、pid、随机数及同目录约束，不登记为持久可定位路径。 本模块拒绝解析此登记路径。 约束：限原子写同目录派生，按原实现命名，失败残留先核实 |
| `receipt-temp` | `<receipt>.<pid>.<uuid>.tmp` | existing | M | M | M | transient | T | 1 | describe-only | 仅描述：暂存名与随机许可由原写协议绑定，本模块不构造、不清理也不据此授权写入。 本模块拒绝解析此登记路径。 约束：stdout收件同目录暂存 |
| `feedback-temp` | `.pending-<nonce>/review.json` | existing | L | L | L | transient | T | 1 | describe-only | 仅描述：暂存名与随机许可由原写协议绑定，本模块不构造、不清理也不据此授权写入。 本模块拒绝解析此登记路径。 约束：同模型反馈目录暂存 |

### 根 O — 既有外部引用绑定的只读历史根

| ID | 模板（相对根） | 阶段 | 责任 | 读 | 写 | Git 边界 | 策略 | 版本 | 能力 | 说明与拒绝原因／原约束 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `old-external` | `<sourceId>/` | legacy | K | K, L | — | preserve | A | 1 | describe-only | 仅描述：旧外部来源根由显式登记引用，不得从 sourceId 推导实际旧目录。 本模块拒绝解析此登记路径。 约束：引用登记，不从ID推测实际旧目录 |

