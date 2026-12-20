---
title: "PF-E1-ORIGINALS-01 · E1 历史 Astra v1 三件原件的独立比对"
doc_type: task
status: PREPARED
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
plan_version: 2
verified_against: eb9dfd1b3e4c1a9547a22c1a4ab717c98a95edc2
authoring:
  seat: Astra
  output_ref: 01a29312-cca3-7ee0-8d30-a73789914ee7/PF-E1-ORIGINALS-01/v2
  content_sha256: 4d8cefc9770e2fa8e631a639fc3fb9c176dea127a4f3c48cb77eb35044633cd3
---

# PF-E1-ORIGINALS-01 · E1 历史 Astra v1 三件原件的独立比对

**隔离候选，未签发，不得据此开工。** prepared 仅表示定稿待审。计划 v2 不改变待核历史样本的 v1 约束。未来执行席为 builder，lead 复核，独审另席。以下均为获批后的工作合同。作者声明采用包书联合摘要，仅标识这份新稿。不得把本稿当历史规划样本或批准记录。

## 1. 只回答一个问题

给定一份独立冻结的预期清单，手中三份字节是否与清单所指的同版 Astra 规划材料一致？

历史格式把 JSON 规划自摘要写在包和书中，书正文和作者说明另靠原字节指纹绑定。既有来源核要求包书联合摘要，合成投影另有限定的引用和封本。原有核均保持原合同。新函数只核历史材料，不建立第二条联合放行路径。清单由未来调用方从已核书面记录独立取得。本片只接收合成参数，无权选择该渠道、判断签发真伪、识别撤销或向任何入口传递资格。

## 2. C1 · 输入与权限

- lead 固定 I 为 project-flow 的 `eb9dfd1b3e4c1a9547a22c1a4ab717c98a95edc2`，树 `68e5821b8d008ee288b8f87b8c8818260ec671b6`。lead 先核作者会话、包书联合摘要、包书及说明各自原字节和范围。只读输入副本为 /private/tmp/pf-e1-originals.baHXYg/repo，分支 layout/pf-e1-originals-01-setup。核 planning_source.inputs 各件原始摘要。前 25 项必读材料取自 I，末两项包书在 S 形成后核对。外部材料由 lead 在仓外核对，不向 builder 开放真实原件。需改包书则退作者升版并重核，不可原位注入。
- 隔离副本已备，须另获 setup 授权才可落包。S 以 I 为唯一父，仅原字节新增 `docs/engineering/tasks/PF-E1-ORIGINALS-01.task.json` 与 `docs/engineering/tasks/任务书-PF-E1-ORIGINALS-01.md`，不得重渲染。说明、提案和 RETURN 留在仓外。核普通文件、路径、模式、blob、长度与原始摘要。不得预填 S 或回写包书。
- 另行书面绑定实际 I、S、分支、隔离根、作者原件、任务版本、尝试、执行与独审席、有效期、撤销、单写租约及本地提交权限。交付和验证两副本从 S 开始，均干净、无远端、无共享对象池、非主仓 worktree。外部 `PF_E1_BASE` 必须逐字等于核过的完整 S。禁止用 I、短号、分支或工具默认 HEAD。仅限手工指定基线的隔离流程，不能用自动执行器忽略这一绑定。
- 私有 HOME、FLOW_HOME、XDG、TMPDIR、npm 缓存和 Git 配置，预置 Node ≥24、锁定离线依赖。无联网、外部服务、生产、交易、共享配置、真实数据、真实原件、模型或凭据。任何权限、绑定、环境或字节不明时在写前停止，向 lead 报阻断。

## 3. C2 · 核对合同

仅在 `src/core/e1-originals.ts` 导出一个同步纯函数 `compareE1Originals(expected, submitted)`。下列均为精确自有字段，不收路径、成功布尔、批准记录、信任身份或回调。以有限的普通数据为输入，拒绝多余、继承代替自有、访问器、数组代替记录、异常读取。一次取得私有快照，下游不得重读外部值。

| 入参 | 约束 |
|---|---|
| expected | `profile` 精确为 `astra-planning-v1`，`taskId` 匹配 ASCII 字母数字、下划线或连字符，长度 1–128，`planVersion` 固定数值 1，`outputRef` 为同范围安全会话段加 `/<taskId>/v1`，`head` 和 `tree` 各 40 位小写十六进制，`planningSha256` 为 64 位小写十六进制，另有 `task`、`book`、`note` 三个指纹。profile 是外部比对选项，不添加到历史原件。 |
| 每个指纹 | 仅含 `bytes` 正安全整数及 `sha256` 精确 64 位小写十六进制。每件 1–262144 字节。禁止由 submitted 补缺、推断或更新 expected。 |
| submitted | 仅 `task`、`book`、`note` 三份非共享 Uint8Array，逐份限长同上，复制视图有效区，不使用底层整块。拒绝失效、共享或不可读缓冲。说明只核字节，不解释正文。 |

依下表先后返回首个失败原因。各次返回均带 `materialOnly:true`、`jointVerified:false`、`releaseAuthorized:false`。另仅成功含 `kind:"material-match"`，失败含 `kind:"reject"` 和 `reason`。不得返回材料、摘要、路径、原异常或可执行动作，不抛出输入异常。

| 顺序与 reason | 必做检查 |
|---|---|
| 1 · EXPECTED | 验预期结构、值域和版本。未显式选定唯一适用 profile 即拒绝，不碰提交物。 |
| 2 · SNAPSHOT | 捕获提交记录和三份有界字节。结构或缓冲异常均在此拒绝。 |
| 3 · TASK_RAW、BOOK_RAW、NOTE_RAW | 依次比对三件的实际长度和 SHA-256，任一不合即拒绝。禁止先解码、排序、补尾换行或归一化。 |
| 4 · FORMAT | 包书严格 UTF-8，无 BOM。使用现有 `canonicalAuthoringTaskBookDigest` 对带 authoring 对象的包书执行既有词法与书头格式检查，异常拒绝。该计算值仅供算法对照，不替换历史声明。包须为 JSON 对象且有 authoring 对象，缺失或非对象在本层拒绝。书须 LF，首块有唯一顶格 `authoring:`，块内连续三行依次是缩进两格的 `seat`、`output_ref`、`content_sha256`，每项用冒号和一空格分隔非空单行无空白值，摘要为 64 位小写十六进制。拒绝重复、错层、额外子项或歧义写法。只识别该窄文本块，正文同名文字不参与匹配。 |
| 5 · IDENTITY | 包 id、plan_version、repo.head、repo.tree 与预期逐字同型，authoring 只含上述三字段，按 `validateAuthoring` 强制声明。包书均须为 Astra 且引用等于外部值。书首块的顶格 `plan_version: 1` 和 `verified_against: <head>` 各唯一且与包一致，缺失或不一致拒绝。不得接受 waiver、投影或封本格式，包有 `projection_profile` 或 `dispatch_contract` 即拒绝。 |
| 6 · PLANNING | 直接调用 `canonicalPlanningPackageDigest`，复算结果、包声明、书声明、独立 planningSha256 四者须相同。异常或不同即拒绝。只有全链相符才返回 material-match。 |

不实现 YAML 通用解析。测试中必须单列展示同一规划正例的联合复算值不同，原有来源核仍拒绝。核对成功只说明与给定清单一致。若有人同时替换清单与三件，函数无法证明清单来自负责人。

## 4. C3、C4 · 可复演验证

- 新测试只用自建合成数据。先独立冻结至少两组不同任务、会话、起草基线及中文正文的向量，手工或独立序列化给出预期值，列明生成方法、原始长度和摘要。不可从待测输出反填预期。先在真实实现增量上取得行为首红，例如完成包书核对而尚未比说明时，用等长换说明断言 NOTE_RAW。保留真实失败断言、版本差异及同例转绿。禁造错、mock、桩或把缺模块、编译失败当行为红。未取得就如实报缺。
- 固定预期后逐件改一字节、改末尾 LF、等义重排 JSON、交换角色、跨组拼接、混入旧版、只改说明、只改书正文。证明后两者即使规划摘要不变也拒绝。分别测缺件、增项、长度差一、边界及超限、共享视图、非零偏移、坏 profile、空预期、异常访问和多错优先序。
- 为到达内层，另建预先冻结、外层指纹匹配的负向量。覆盖异常 UTF-8、重复解码键、歧义书头、无声明、替代席、错 id/引用/版本/提交/树、单边错摘要、包书同改但规划不符、规划正确而外部值错。另用真实 `checkSyntheticAuthoringSource` 和结构有效的 synthetic-only 目录断言规划正例在联合摘要检查处返回 `digest-mismatch`。不得靠无目录提前失败。
- 每例断言完整结果及首因，重复输入一致，前后指纹不变，拒绝不回显哨兵。新增核心仅静态依赖 `node:crypto`、`./authoring.ts`、`./authoring-source-evidence.ts`，禁止 IO、时钟、环境、随机、日志、进程、网络、缓存或动作句柄。核实际导入闭包、调用路径和其他 src 零消费，不引入隐写导入。不得触发写出、会话、受理或记账。记录审阅和测试各能证明的范围，禁止用固定计数或文本扫描宣称运行时隔离已证。

## 5. C5 · 交付与复验

交付副本只准新增下列五件，所有其他路径禁写。禁止操作 main 或主仓，禁止改动已有代码和测试、原任务包书、共享配置、真实资源、.pf 和既有证据。禁止自行提交、gate、合并、push 或发布。

- `src/core/e1-originals.ts`
- `tests/e1-originals.test.ts`
- `docs/engineering/evidence/PF-E1-ORIGINALS-01/matrix.md`
- `docs/engineering/evidence/PF-E1-ORIGINALS-01/verification.md`
- `docs/engineering/tasks/交付-PF-E1-ORIGINALS-01.md`

仅在验证副本 S 同步受测源码与测试，逐件核相同字节。依次执行前五条，保留各次命令、工具版本、环境、时间、退出码、关键输出、测试总数及失败、跳过、取消、待办数。不得删测、跳测或套用旧结果。类型、文档和全量分别取证。副本临时产物留在获准的私有验证环境。

```sh
node --test tests/e1-originals.test.ts
node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts tests/contract-seal.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts tests/managed-job-cli.test.ts
npm run typecheck
npm run docs:check
npm run check
```

matrix.md 列向量、独立预期、实际首因、首红与转绿、纯度证据及其局限。verification.md 列 C1、命令实测、源码和测试的原始摘要、未验事项。回执按包内 output_schema 分节，逐条列 C1–C5、证据路径和未验证项，空项如实写无。经验系统交付检查按下节实查边界填写，不填虚构候选。未闭合即报 BLOCKED，最高 READY_FOR_REVIEW。

仅另获本地提交授权后才可按 S 单父新增源码、测试和两份证据，再单父仅增回执。未获授权即停在提交前。由独立渠道重新核 S 后，在最终交付副本执行下列终检，结果在获准仓外绑定最终提交、树和回执摘要，不回填受检对象。

```sh
git diff --check "${PF_E1_BASE:?}"
git diff --name-status --no-renames "${PF_E1_BASE:?}"
git status --porcelain=v1 --untracked-files=all --ignored
node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-ORIGINALS-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-ORIGINALS-01.md --base="${PF_E1_BASE:?}" --json
```

要求仅五个 A、无越界或未解释残留、包书不变，受测字节一致。各检查退出 0，check-return 的 ok 为 true、无错误或警告，另查 stderr。任一失败保留原尝试并停报。另席从固定输入复算、复演正反例与全量，lead 仅评定本片技术结果。撤回时隔离本候选并保留历史证据，无运行状态迁移。

## 6. Experience · 适用经验

据 lead 在主仓实查，role=builder，path=src/core/e1-originals.ts，tag=authoring，limit=8，include-kit，exit 0，合并 entries=[]。operator ledger 可读（ok），7 条中无匹配。项目无匹配。starter-kit 通用经验目录不存在，未检索，状态 unavailable。无可注入候选，不推断未检索来源。

原始记录见 /private/tmp/pf-e1-policy.OIn9lQ/logs/lesson-suggest-e1-originals.json、同名 .stderr 和 .exit。candidates 与 rejected 均为空。不得将 starter-kit 未检索写成无匹配。
