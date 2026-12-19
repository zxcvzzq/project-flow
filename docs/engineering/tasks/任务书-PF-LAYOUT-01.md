---
title: PF-LAYOUT-01 固定布局合同、规范路径登记表与只读工作区定位
doc_type: task
status: PREPARED
author: Astra
owner: builder
reviewer: lead
risk: L2
plan_version: 2
verified_against: 1a682b60a2e49841a7cb8d91f397b1dea0b154f6
authoring:
  seat: Astra
  output_ref: 01a28bfb-b8da-71f0-a4e0-6fbd110f61a2/PF-LAYOUT-01/v2
  content_sha256: 9240cac6fb18beef91f8c9075600c9ecce83886f74de8a97ea4ede3fb99fb32c
---

# PF-LAYOUT-01 固定布局合同、规范路径登记表与只读工作区定位

本书与同版 JSON 是供 lead 审签的 v2 候选。Astra 只起草，不签发、不施工、不担任独审。DSH 的 PF 主会话 lead 负责审签、派工和裁决，后续独立审计另包。负责人保留范围、例外、旧包和正式 gate 批准权。施工依据为 lead 对精确版本另行出具的外部 issuance。

## 基本信息与依赖

- 施工席为 builder，单写者。评审席为 lead，风险和评审级别均为 L2。施工 checkout 为 `/private/tmp/pf-layout-01.xK9dbP/repo`，分支为 `layout/pf-layout-01-setup`。
- 已知输入基线 I 为 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`。包内 `repo.head` 和本书前言 `verified_against` 均指起草时核对的 I。I 早于 setup，不作交付差异基线。
- 主项目 `/Applications/My_everything/dsh/project-flow` 的 main 仅为只读观察点。上一轮记录该树有未跟踪的 `HANDOFF.md`，禁止清理、暂存、复制或改动该文件。

- Astra 只起草。DSH 的 PF 主会话 lead 审核范围、路径、判据、依赖及两份只读输入，核实隔离与单写者安排，另派独立只读审计。lead 在 I 上提交精确包书形成干净 setup S，核对两个 blob 后另行审签，在外部 issuance 绑定任务版本、路径、分支、S 完整 OID、包书原字节摘要与两份输入的引用及摘要。
- lead 签发后通过 DSH subagent 派工，不走 flow run，不改 models.json。lead 从外部 issuance 提供 PF_LAYOUT_BASE=S 的完整 OID。执行器启动时将 delivery.base=HEAD 一次解析并冻结，须等于该 S。缺失、漂移或无法证明绑定即停。最终 check-return 显式使用 --base="$PF_LAYOUT_BASE"，禁止改用 I 或交付时的 HEAD。
- 用户与 lead 的单独提交授权仅供获派 builder 在 /private/tmp/pf-layout-01.xK9dbP/repo 的 layout/pf-layout-01-setup 分支按五项写集做本地提交。先提交新增仓内合同、代码、测试与证据，再提交绑定实测版本的回执元数据。不得改包书或两份输入，不动 main、原候选、主仓或其他分支，禁止 push、merge、发布。无本次提交不能满足 requireCommit。
- 本片独立于 E1 的强校验、旧包审批与迁移，不依赖任何未签 E1 输入。完成本片不解除 E1 BLOCKED，不放行后续接入。

### 版本与基线交接

1. lead 将原字节包书分别提交到 `docs/engineering/tasks/PF-LAYOUT-01.task.json` 与 `docs/engineering/tasks/任务书-PF-LAYOUT-01.md`，两件同属一次 setup 提交 S。先核对 I 到 S 的差异、干净状态与提交内原字节，再在仓外记录 S。包书不回填自身所在提交的 OID。
2. 任务书前言沿用 task 的规范摘要。按合同 §3 仅删除 task 的 `authoring.content_sha256`，递归排序对象键，数组保序，以紧凑 UTF-8、无尾换行计算 SHA-256。另按文件原字节分算包与书。三值分别复核，变更任一原件即退 Astra 升版。
3. 签发前与启动前分别核验权威原件在交付树外、可读且不可由施工席修改或替换，检查父目录及同身份其他写入通道。仓内包书须与外部 issuance 指向的原件、S 内对应 blob 逐字节相符。任一条件无法证明即停报 lead。

### 必读材料

由 lead 通过可核验的只读引用交给施工席，按下表比对文件原字节。两份材料只作施工输入，禁止作为运行依赖、复制到仓内另设配置或硬编码临时绝对路径。

| 输入 | SHA-256 |
|---|---|
| `PF-FIXED-LAYOUT-v2.md` | `801ad18c771a80a8ac793b703bb249ee57a67f724f42f1421cb69e732bcf2d8c` |
| `PF-PATH-REGISTRY-v2.json` | `e09726f97760ec50def7bf09c01d1b031e6c6fd4871fc8e3ba3e96e3073a193d` |

仓内必读范围如下。以 setup 中的真实版本为准。

- `AGENTS.md`
- `.flow.json`
- `docs/engineering/plans/57-PF合同冻结与门禁证据链.md`
- `docs/engineering/tasks/任务书-PF-LAYOUT-01.md`
- `docs/kit/08-角色卡/builder.md`
- `docs/kit/00-核心规范/任务状态与完成定义.md`
- `docs/kit/01-模板/交付记录.md`
- `docs/kit/00-核心规范/回执与证据规范.md`
- `src/core/agent-runs.ts`
- `src/core/job-journal.ts`
- `src/core/authoring.ts`
- `src/core/contract-seal.ts`
- `src/commands/check-return.ts`
- `src/commands/gate.ts`
- `src/commands/run.ts`
- `src/commands/managed-job.ts`
- `src/commands/job-supervisor.ts`
- `src/commands/evidence.ts`
- `tests/agent-runs.test.ts`

## 目标与范围外事项

以受审布局稿及其登记表为输入，新增一份自足合同、一个不接线的 TypeScript 核心模块和一组 node:test。按根类型登记资产，纯函数生成与分类相对路径，另以只读 Git 探测区分当前 checkout 与主项目工作区。证明成功与拒绝都不改变受测状态。

- 不新增或接入 CLI、plugin、MCP、自动调度、观察端或写盘 API。不读取或创建 layout.json，不安装排除规则、初始化或迁移项目。
- 不改 run、managed-job、authoring、gate、来源证明、证据、导出、备份、清理或账本读写路径。新模块不承担实路径授权、防篡改或独立来源证明。
- 不实施 E1，不批准旧包或豁免。后续写入、接入与独立审计另起任务包。

## 精确写集

| 唯一允许路径 | 交付内容 |
|---|---|
| `docs/engineering/plans/PF-FIXED-LAYOUT.md` | 可独立阅读的合同与逐类登记表，分清现行和目标 |
| `src/core/fixed-layout.ts` | 新增核心模块，只有定位器可以执行只读探测 |
| `tests/fixed-layout.test.ts` | 新增 node:test 测试，真实 Git 夹具与确定性故障用例 |
| `docs/engineering/tasks/交付-PF-LAYOUT-01.md` | 仅本施工席的真实回执 |
| `docs/engineering/evidence/PF-LAYOUT-01/**` | 本片测试记录、清单与脱敏证据 |

白名单之外一律只读。以下是 JSON 明列的禁写项，不能据此放宽白名单。

`HANDOFF.md`、`AGENTS.md`、`.flow.json`、`.gitignore`、`.git/**`、`.pf/**`、`.scratch/**`、`.worktrees/**`、`.backups/**`、`gate.json`、`models.json`、`models.example.json`、`package.json`、`package-lock.json`、`tsconfig.json`、`tsconfig.build.json`、`src/cli.ts`、`src/commands/**`、`src/core/agent-runs.ts`、`src/core/job-journal.ts`、`src/core/authoring.ts`、`src/core/contract-seal.ts`、`src/core/task-package.ts`、`src/core/home.ts`、`plugin/**`、`skills/**`、`scripts/**`、`docs/kit/**`、`docs/engineering/tasks/PF-LAYOUT-01.task.json`、`docs/engineering/tasks/任务书-PF-LAYOUT-01.md`、`docs/engineering/tasks/README.md`、`docs/engineering/evidence/index.json`、`docs/engineering/evidence/gate-latest.json`、`docs/engineering/evidence/runs.jsonl`、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/quota.jsonl`、`docs/engineering/evidence/model-feedback/**`、`docs/engineering/ledger/**`、`docs/engineering/experience/**`、`docs/engineering/review/**`。

## 施工顺序与接口约束

1. **核对输入。** 先查包书版本、任务 ID、角色、输入摘要、实际 checkout、干净状态和冻结 setup。只读查看既有 API。验证临时目录、缓存与 Git 配置隔离，检查新目标是否已有冲突，保留开工清单。任何不符即停。执行前必须由 lead 证明两份附件可读且不能被施工席替换。
2. **先写失败用例。** 按合同独立列出正确路径与 Git 预期，先执行定向测试。保存首次失败的命令、退出码、输出与原因。若先遇到模块不存在，另在最小可导入骨架上保留行为断言失败，不能用加载失败替代行为反例。
3. **建立只读登记。** 在一个模块内分开元数据、纯解析/分类与 Git 探测。登记表可用只读常量、联合类型和共享策略，禁止把可变内部对象暴露给调用者。测试期望不能从被测表原样反推。静态模板与受控槽允许展开，未经绑定的保管路径、Git 动态路径和旧引用只做描述。提供每行能力说明与拒绝原因。禁止从附件读配置。
4. **实现受验证的相对路径。** 建议接口分别接收模板 ID 与参数、根类型与相对路径。原文检查在路径折叠之前。普通 ID 与带扩展名的文件名分别验证，不准用全局替换“修正”坏输入。目录末尾标记与规范返回形式要唯一。精确匹配优先，模糊或未知不返回可用路径。例 `taskId=PF-LAYOUT-01` 得到 C 下 `docs/engineering/tasks/PF-LAYOUT-01.task.json`，`runId=r-1, attempt=2` 得到 W 下 `.pf/worktrees/r-1/2`。H 下 runner 必须含 cloneKey，J 下 events 必须含 projectKey。测试错误根、重复槽不一致、保留名和 `.pf-old` 等近似前缀。
5. **实现定位。** 起点为调用方显式目录，可为绝对目录。用无 shell 的参数数组、受限时间与输出、禁交互和可选锁的本地只读 Git 探测。处理继承的 GIT_DIR、GIT_WORK_TREE、GIT_COMMON_DIR 等错绑风险。核对当前根、git-dir、common-dir 与主工作树登记，规范化真实路径。主树缺失、不可证或特殊拓扑不支持时明确失败。不能只靠 .git 目录、上级目录名或分支名判断。既有账本 API 的非 Git 行为不变。
6. **交件前复查。** 合同把本片实际提供的能力与后续接线分开。用每行类别 ID 对照合同、受审附件与模块，列出仅描述项及理由。测试结果、未验证和审计意见分栏，代码审查确认无写入接口、入口接线或导入时执行探测。

## Acceptance criteria

每条均需单列观察结果与证据。下表与包内条款逐项对应。

| ID | 可观察结果 | 证据 |
|---|---|---|
| C1 | 合同在仓内自足，区分现行、兼容与目标。模块按受审清单逐项登记稳定 ID、根、模板、阶段、责任席、读写角色、Git 边界、版本、保留/备份/清理策略及可解析性。允许共享策略表，须可展开核对。无漏项、重号、未定义策略或跨域混用。仅描述项不可展开。覆盖两种账本身份、仓外保管、作者 session、普通与受管运行分界、旧包、E1 阻塞和分批停止点。 | `docs/engineering/evidence/PF-LAYOUT-01/registry.md` |
| C2 | 纯解析与分类不读环境、磁盘或 Git。至少实现 task、book、receipt、latest-gate、draft-task、issued-task、tree、attempt、operation、review-pack、runner、events 的带根相对模板。每个可解析项都以独立期望值验证生成及反向分类，参数与路径可往返，重复结果稳定，输入和登记表不被修改。区分同名异根、静态优先和目录边界。 | `docs/engineering/evidence/PF-LAYOUT-01/paths.md` |
| C3 | 生成和分类在归一化前拒绝空值/空段、点段、父段、NUL、反斜杠、绝对/盘符/UNC 路径、非法或矛盾 ID、缺参/多参、错误类型、零/负/非整数/前导零版本或尝试号。测试越界、保留名、未知模板、仅描述项、相似前缀与跨根错配。非法输入给可判读原因，合法但未登记路径明确未知，均不返回可用落点。 | `docs/engineering/evidence/PF-LAYOUT-01/negative.md` |
| C4 | 在真正的临时非 bare Git 仓库创建一次本地提交及 linked worktree。从主树根、主树子目录、linked 根与子目录重复探测。断言 checkoutRoot 各自正确、workspaceRoot 同为主树、gitDir 各异、commonDir 相同、isLinked 正确。以真实 Git 结果和夹具已知根交叉验证，处理空格及非 ASCII 路径。 | `docs/engineering/evidence/PF-LAYOUT-01/worktrees.md` |
| C5 | 非仓库、bare、损坏的 .git 指针以及 Git 启动失败必须显式失败。用可控探测替身补测超时、非零退出、空/畸形输出、主树不可证和身份矛盾。错误标明探测阶段及原因，不能静默使用 cwd、父目录、临时目录、第二套 .pf 或旧账本。保留现有 API，不修改或复制账本身份算法。 | `docs/engineering/evidence/PF-LAYOUT-01/worktrees.md` |
| C6 | 模块导入无副作用，仅定位函数允许有界只读 Git 与必要的只读路径查询。正反例前后比较两树文件清单、HEAD、完整状态、工作树登记、Git 配置/排除/索引、隔离 FLOW_HOME 与哨兵字节。核对无 .pf、锁或额外目录，既有文件未改。故障解除后同一健康输入可再定位；测试收尾仅移除自建临时夹具。 | `docs/engineering/evidence/PF-LAYOUT-01/isolation.md` |
| C7 | 用 node:test 先红后绿，保存首败与每次复跑。定向测试、npm run typecheck、npm run check、npm run docs:check 均需退出 0。只在获准隔离环境执行，不跳过、删减或弱化用例。相对冻结 setup 核对已跟踪、暂存和全部未跟踪变化，五项写集之外零改动，无入口接线。独立临时副本排除本片新增物后基线清单及内容可还原，不在实仓执行回退。 | `docs/engineering/evidence/PF-LAYOUT-01/verification.md` |
| C8 | 回执按指定章节逐条给出实测结论、命令、退出码、关键输出、版本、证据与未验证项。任务证据清单逐文件重算大小和 SHA-256，检查漏项、额外项和路径越界，清单自身另在回执记录摘要。DOC-01 精确列合同路径，check-return 对 lead 冻结的实际 setup 完整 OID 退出 0。不得据此声称后续布局已生效。 | `docs/engineering/evidence/PF-LAYOUT-01/manifest.json` |

## 开工自检与临时 Git 验证

- 只使用 lead 提供的隔离施工环境。新测试用 `mkdtemp` 在隔离 TMPDIR 内建主树与相邻 linked 树，不对产品仓库或施工 checkout 执行测试夹具的 init、commit、worktree add 或故障注入。测试身份由命令参数提供，禁全局配置、签名、hooks、真实远端及网络。夹具提交仅限自建测试仓。施工交付的本地提交另按下文授权办理。
- 夹具建好且记录基准后才开始被测调用。主树与 linked 树均包含空格、中文和子目录。以已知目录实路径和原生 Git 结果交叉断言，不能用定位函数算出预期。成功、失败与故障恢复分别留前后对照。替身只用于异常注入，真实主树及 linked 树不得用 mock 替代。
- 快照至少记录两棵树的文件名、大小与内容摘要，Git 的 HEAD、status（含 untracked）、worktree list、配置、索引、实际 info/exclude 和独立 FLOW_HOME 哨兵。对不存在的文件明确记缺失。快照命令也禁 Git 可选锁。破坏性负例在另一自建夹具中预置故障，比较故障注入后至探测结束的变化，防止把准备动作算入被测行为。
- 临时清理由测试钩子限定在自建根，失败证据先保留。可逆性用另一临时副本核对仅去掉本片新增文件后的基线清单与原字节，保留原有文件不动。不得执行实仓 reset、clean 或全目录清空。

## Experience

### Search record

以下逐字保留上一轮三源检索记录。lead 派单前复核时须区分无候选与来源不可用。

已查 node src/cli.ts lesson suggest --include-kit --role=builder --path=src/core/fixed-layout.ts --limit=3 --json。合并 entries=[]。operator 状态 ok，无候选；project 无候选，命令未单列其状态；kit 状态 unavailable，配置的 06-通用经验 目录不存在，未检索通用库。未注入候选。

回执的 `## 经验系统交付检查` 分三行写采用、未采用及理由、新增。无候选直接注明，禁止补造。无新增写“无新增经验/知识/规则”，并在 `## 本次发现` 写“无新增”。有新增按触发信号、一句话结论、证据、适用范围、失效条件、复核日期六个字段逐行用短横线记录。通用提案须脱敏重写，本包未授权 GEN 路径，触发时停报，先取得新写集或另包。

## Document impact

- Needs update: docs/engineering/plans/PF-FIXED-LAYOUT.md
- Note: 新增固定布局合同，内含完整路径表、权限和生命周期、现行兼容约束、未接入能力与逐层停止点。回执逐字列该路径。

## Role card (docs/kit/08-角色卡/builder.md)

上一轮未能从外部 kit 取得角色卡，以下引用仓内只读快照正文。角色卡内相对路径从该卡所在目录解析。不得据此更改三源检索状态。

> # 施工员（builder）
>
> ## 适用任务
> - 按任务包实现改动，交付可复核的回执与证据。
> - 需要在一个明确的允许路径范围内工作。
>
> ## 必读片段
> - 任务包 `required_reading`；至少包含项目架构/契约与相关红线页。
> - `../00-核心规范/任务状态与完成定义.md`：什么时候算完成。
> - `../01-模板/交付记录.md`：回执格式。
> - `../00-核心规范/回执与证据规范.md`：CR-01—CR-12 与证据 JSON。
>
> ## 允许 / 禁止
> - 允许：任务包 `allowed_paths` 内的改动、运行项目测试/构建命令。
> - 禁止：越过 `forbidden_paths`、改生产环境、改任务包/回执骗过检查。
>
> ## 判据
> - 每条判据有可观察结果与证据；先红后绿。
> - 未验证项如实写；状态不得把未验证写成 DONE。
> - 改动路径 ⊆ 允许路径；有实际 diff 时用 `--base` 对照声明。
>
> ## 输出 schema
> - 交付记录：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 本次发现 / 建议 / 经验系统交付检查。
>
> ## 红线
> - R1—R6 任一命中：停工并上报；不把“没发现”写成“已排除”。
>
> ## 证据要求
> - 命令 + 退出码 + 关键输出；失败尝试也留记录。
> - 回执 `verified_against` 指向实际代码版本。

## 红线

- 写集为封闭白名单，其他一律只读。严禁修改既有源码、测试、配置、包书、HANDOFF.md、共享 Git 元数据、真实项目与真实账本，禁止在施工 checkout 或主项目生成 .pf/。
- 只在独立施工树开发。新测试的 Git 写操作与故障注入仅限自建临时夹具。隔离 HOME、FLOW_HOME、TMPDIR、Git 配置和缓存，禁止触及真实远端、密钥或用户配置。
- 不运行项目 gate、发布、push、合入、真实派单或破坏性清理。未单独授权不得提交。R1—R6 命中、隔离无法证明、原件漂移、写集冲突或基线不明即停，保留现场交 lead。
- 无新增候选不得虚构。若产生必须另交的 GEN 提案，先记六字段并停报 lead，由 Astra 升版扩写集或另包处理，不越界。

## 验证命令与交件顺序

本包红线中的单独提交授权仅覆盖本次隔离分支的交付。只可用正常 Git 暂存与本地提交操作处理白名单文件，逐件核对暂存区。禁止直接编辑 Git 管理文件、改写历史或扩大写集。任务包、任务书、外部合同和登记表始终只读。新增仓内合同按 C1 交付。

### 启动时冻结基线

收到外部 issuance 后，先按其原件核对 `PF_LAYOUT_BASE` 的来源和值。以下命令逐条检查，失败、状态非空或与签发记录不一致即停。命令中的 HEAD 仅在启动时解析一次，后续提交不得改变冻结值。DSH 执行席须实际保存并校验这个值，不能推定存在自动冻结。

~~~sh
test "$(pwd -P)" = "/private/tmp/pf-layout-01.xK9dbP/repo"
test "$(git rev-parse --show-toplevel)" = "/private/tmp/pf-layout-01.xK9dbP/repo"
test "$(git branch --show-current)" = "layout/pf-layout-01-setup"
test "$(git rev-parse --verify "${PF_LAYOUT_BASE:?}^{commit}")" = "$PF_LAYOUT_BASE"
start_head=$(git rev-parse --verify HEAD)
test "$start_head" = "$PF_LAYOUT_BASE"
test "$start_head" != "1a682b60a2e49841a7cb8d91f397b1dea0b154f6"
git merge-base --is-ancestor 1a682b60a2e49841a7cb8d91f397b1dea0b154f6 "$start_head"
readonly PF_LAYOUT_BASE start_head
git status --porcelain -uall
node src/cli.ts auto status --task=docs/engineering/tasks/PF-LAYOUT-01.task.json --json
~~~

核对 `git status` 成功且无输出。记录 S 与执行身份。只读状态输出仅供查看，不能代替签发。后续若更换 shell，须从外部 issuance 恢复同一个 S，禁止重新用 HEAD 赋值。

### 施工验证

先红后绿。下列测试及差异检查在提交前逐条执行，记录首轮和后续每次退出码，禁止只截取最后通过输出。全量测试仅限隔离环境，缺依赖、基线已有失败或超时要保留原始信息，不能自行弱化要求。项目正式门禁不在本包权限内。

~~~sh
node --test tests/fixed-layout.test.ts
npm run typecheck
npm run check
npm run docs:check
git diff --check "$PF_LAYOUT_BASE"
git diff --name-only "$PF_LAYOUT_BASE"
git diff --cached --name-only
git status --short --untracked-files=all
~~~

补查未跟踪文件内容与空白错误，不能以 git diff 为空证明新增物合规。清单列证据目录内除自身外所有普通文件的相对路径、大小、SHA-256、实际执行者、时间、命令、目标基线和受测源文件摘要。最终清单摘要在回执验证证据中记录。只读复算，发现多件、漏件、符号链接、绝对路径、父段或摘要不符即退修。最终 check-return 的输出与清单核验记录交 lead 单独留存，避免回填清单导致循环。

### 本地提交与最终复核

1. 依仓库规则在提交前运行 `npm run check`。将新增仓内合同、模块、测试、证据及最终清单在本分支本地提交。记录实际通过验证的内容提交完整 OID，复核受测文件与该提交一致。保留首败和所有复跑记录。
2. 回执的 `verified_against` 填上述内容提交，另列 S、证据清单摘要和本次真实执行身份。仅将回执作为最后的元数据提交。若修改交付内容，重新验证、更新证据并重新绑定回执。不要预写回执自身提交的 OID。
3. 在最终提交上逐条执行下列检查。确认仍在授权路径及分支，HEAD 是 S 的严格后代，逐提交和总差异均仅含允许路径，包含本次回执。工作树及暂存区须干净，回执与 HEAD 内 blob 原字节一致。最终 check-return 必须退出 0，失败保留原始输出并退修，复跑仍对同一个 S。

~~~sh
test "$(pwd -P)" = "/private/tmp/pf-layout-01.xK9dbP/repo"
test "$(git branch --show-current)" = "layout/pf-layout-01-setup"
git merge-base --is-ancestor "$PF_LAYOUT_BASE" HEAD
test "$(git rev-parse HEAD)" != "$PF_LAYOUT_BASE"
git log --format=%H --name-only "$PF_LAYOUT_BASE"..HEAD
git diff --check "$PF_LAYOUT_BASE"
git diff --name-only "$PF_LAYOUT_BASE"
git diff --cached --name-only
git status --short --untracked-files=all
git show HEAD:docs/engineering/tasks/交付-PF-LAYOUT-01.md | cmp - docs/engineering/tasks/交付-PF-LAYOUT-01.md
node src/cli.ts check-return --task=docs/engineering/tasks/PF-LAYOUT-01.task.json --receipt=docs/engineering/tasks/交付-PF-LAYOUT-01.md --base="$PF_LAYOUT_BASE" --json
~~~

最终 HEAD、已提交回执的 blob、相对 S 的差异和最终复核结果交 lead 外部留存。若需修订回执，另作本地提交并重做最终复核。仅留工作副本、未提交回执或只有 setup 均不能满足 `requireCommit=true`。

## 回执与交付

回执写入 `docs/engineering/tasks/交付-PF-LAYOUT-01.md`。前言写 title、doc_type（delivery_receipt）、status、owner、last_verified、verified_against。标题含本任务 ID，owner 取真实施工身份，不能填 lead。记录 DSH subagent 实际模型与会话信息，禁止伪造外部运行台账。若提交受阻，列出实测基线与工作副本摘要，明确未达交付条件。保留下列二级标题。

- `## 一句话结果`
- `## 变更文件`
- `## 逐条判据结论`
- `## 验证证据`
- `## 未验证`
- `## 自决记录`
- `## 需要人工复核`
- `## 经验系统交付检查`
- `## 本次发现`
- `## 需要决定`

`## 变更文件` 用反引号逐行写实际相对路径，合同路径必须精确。按 CR-12 列出除回执自身外的全部实际变更，另行核对回执已提交。判据逐条写 C1–C8，证据包括先红、后绿、未通过与未运行项。自决逐行说明决定、理由和影响。人工复核和待决为空写“无”。列明未验证的平台、权限、真实项目、运行接入、迁移、外部恢复与 E1，存在实质未验证不得写 DONE、ACCEPTED 或 MERGED。独立验收与正式 gate 另行授权。

## 派单预算

- 预计 60 分钟，延长估计 30 分钟，置信度低（`low`）。
- 依据为“首片纯核心模块、122 项登记核对与真实临时 Git/负例测试，尚未实测耗时，低置信估计”。
- 交付合同为 `requireCommit=true`、`checkReturn=true`、`delivery.base=HEAD`。启动时冻结到 S，最终显式对 S 复核。
- 由 lead 通过 DSH subagent 派工。未指定模型 profile、代理别名、调用量、令牌量或费用。预算不足时保留现场报 lead，不裁减判据。

## 需要决定

回执无待决项时本节只写“无”。有待决项时每项按下列六行填写，分别写明真实选项与后果。阻断项未解决前停止相关动作，向 lead 汇总“待你决定（N 项）”。

~~~text
- needs: user / lead / astra 三选一
- blocking: true / false 二选一
- question: 需要裁决的问题
- options: 可行选项
- recommendation: 建议及理由
- consequence: 对范围、时间或交付的影响
~~~
