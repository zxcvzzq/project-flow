# PF-CHECK-01 条款映射、逐项反例与独立角色来源（设计稿）

| 项目 | 内容 |
|---|---|
| 状态 | `FROZEN_BY_OWNER_2026-12-06`。负责人已确认按 0.1 六条建议执行（方案 A）；本文件作为 PF-CHECK-01 任务包依据。 |
| 设计来源 | GPT Astra 只读设计评审，2026-12-06，99,167 tokens；主会话仅做格式整理与事实复核。 |
| 评审基线 | `a177bccf21cc7c55cb017bd61e8b0bae25f66c89` |
| 对应计划 | 计划 57 第 88–94 行；下游为第 96–102 行 PF-GATE-01B。 |

## 0. 冻结前必须由负责人决定

1. 是否接受“两阶段交件、最终强制 check-return”：builder 交阶段回执，独立评阅后由仅改回执的提交汇入，lead 最终执行 check-return。若不接受，需要改 runner 时序，超出本包写集。
2. 指定正式对象版本口径：v1 建议 `facts.head`（被验交付提交），而不是派单时预知未来提交。
3. 指定独立评阅席、独立 ops/保管人、仓外封本目录及写权限；目录位置本身不能证明 builder 无写权。
4. 是否要求本包自身使用 `dispatch_contract` 封本。设计要求“使用 check_contract 时必填 dispatch_contract”，因此需要真实 approval_ref、探针交接和封本；当前没有这些值。
5. 同模型独立评阅的边界：设计允许“两个可辨、非嵌套、无实现上下文传递、盲包可查”的同模型会话；PF-EFF-08 的四席异模型试点仍单独执行。
6. 是否接受把本包拆成两个更小批次：先做合同/回执/逐项规则（C1–C3），再做角色来源与封本/探针（C4–C5）。Astra 原设计为一个 360 分钟批次。

### 0.1 主会话建议（2026-12-06，待负责人确认）

以下建议只回答第 0 节，不改变 Astra 的设计正文；负责人确认后写入任务包。

1. **接受两阶段交件**。builder 交实现与阶段回执（检查结果可为 `pending_review`），独立评阅后由仅改回执的提交汇入，lead 最终执行 `check-return`。理由：runner 在 `flow run` 结束时才写本次 attempt，若首份回执就要求终态 check-return 通过，会形成"台账写入晚于核验"的循环；两阶段不降低证据要求，只把最终签字放在证据齐全之后。
2. **`objectVersion=facts.head`**。被验对象是交付提交，不是派单时猜的未来 SHA；tracked 证据的 blob 在该提交上读取，未跟踪证据不能充当正式证据。
3. **评阅席**：`dsh-audit` 作为可执行取证席（能跑测试、写临时目录），另配 `grok-47-ro` 做只读文档复核；v1 不设独立 ops/保管人。理由：当前没有可写仓外的独立 ops，伪造一个"保管人"只会增加形式。负责人是批准人，lead 是执行人；高风险批次再加只读席位。
4. **v1 不强制本包使用 `dispatch_contract`**。当前没有封本生成器，也没有真实的独立探针交接；为了满足字段而制造封本属于形式主义。v1 的绑定是：`check_contract` 随任务包在获准 setup 上被 `check-return --base` 读取，回执记录 `planVersion` 与被验交付 SHA；若任务包另有 `dispatch_contract`，仍走已接受的封本校验。封本、环境身份和正式运行凭据留给 PF-GATE-01B。相应地把设计第 2 节"使用 check_contract 时必填 dispatch_contract"改为"可选；存在时校验"。
5. **同模型独立评阅默认不用**。只有两个可辨、非嵌套、无实现上下文传递、盲包可查的会话才允许；证据不足记为 `unverified`，观察到自审记为 `conflict`。有异模型可用时优先异模型。
6. **先做一个批次**。Astra 的 360 分钟批次保留；若 builder 在 240 分钟内只完成 C1–C3，允许按 C1–C3 交阶段回执，C4–C5 另开 `PF-CHECK-01B`，不把半成品算通过。

> 负责人已于 2026-12-06 确认按 0.1 执行（方案 A：先做一个批次；达到 240 分钟只完成 C1–C3 时按阶段交件，C4–C5 另开 PF-CHECK-01B）。

### 0.2 负责人冻结记录与据此生效的修订

负责人决定：按 0.1 六条建议执行。据此，v1 的 `check_contract` 与 `dispatch_contract` 关系调整为：

- `check_contract` 可以独立存在；`dispatch_contract` 为可选，存在时仍走已接受的封本校验。
- 没有封本时，`check_contract` 的正式绑定是：获准 setup 上的任务包、`planVersion`、被验交付提交（`facts.head`）和已提交回执。封本、环境身份与正式运行凭据留给 PF-GATE-01B。
- 没有封本时，`counterexample.probeId` 对 critical automated 检查不再必填；反例可由实现测试或独立评阅记录承载。存在封本时，关键自动项仍须引用已封探针。
- 本包自身不强制使用 `dispatch_contract`；首份回执允许检查结果为 `pending_review`，独立评阅后由仅改回执的提交汇入，lead 最终执行 `check-return`。

## 1. 设计正文

# 第一部分　PF-CHECK-01 设计说明

建议文件 `docs/engineering/plans/PF-CHECK-01-SCHEMA.md`

| 项目 | 内容 |
|---|---|
| 状态 | `DRAFT`，待负责人冻结 |
| 评审基线 | `a177bccf21cc7c55cb017bd61e8b0bae25f66c89` |
| 对应计划 | 计划 57 第 88–94 行。下游消费者为第 96–102 行的 PF-GATE-01B |
| 设计决定 | 新增可选顶层 `check_contract`，保留 `criteria[]`。回执新增 `## 检查结果`。新增规则使用 `CR-14` 至 `CR-17` |
| 完成条件 | 每个正式条款至少映射一个检查。每个检查有预期、反例、证据和独立确认。任一项缺失，正式核验不能返回成功 |

## 1. 与现有实现的接点

1. `parseCriteria` 目前只保留 `id/statement/evidence`。`criteria_sha256` 对解析后的数组做规范 JSON 哈希。把新字段直接塞进 `criteria[]`，旧解析器会丢弃它们，改解析器又会改变条款摘要的含义。选择顶层 `check_contract` 后，现有封本的**任务包投影哈希已经覆盖整个新对象**。投影仍只删除 `dispatch_contract.seal_sha256`，无需新增摘要、封本版本或第二套序列化。
2. CR-02 检查正文出现条款 ID，CR-06 检查正文先红后绿，CR-08 比较包内 reviewer 和回执 owner。三条继续执行。逐项执行事实、负例结果和真实席位来源由新规则核对。`CR-13` 已被 `checkEscalationTemplate()` 用于 `## 需要决定`，不能复用该编号。
3. `## 交付事实` 已有字段白名单和 FACT-01..05。新数据放在独立章节，共用已提交回执和证据 blob。命令层负责 Git、台账和原件读取，纯规则层只吃解析结果和读取事实。
4. PF-GATE-01A 接受的是环境断言。其执行顺序以已接受实现为准，首步前一次 `pre`，启用复查时仅对后续步骤做 `before:<stepId>`。环境检查 ID 与本设计的验收 `checkId` 属于不同命名空间。01B 将来负责在获准运行中直接观察检查、绑定环境并签发凭据。本包交给它**预期检查清单、判定语义和原件索引**。

依据见 [计划 57](/Applications/My_everything/dsh/project-flow/docs/engineering/plans/57-PF合同冻结与门禁证据链.md:88)、[任务解析](/Applications/My_everything/dsh/project-flow/src/core/task-package.ts)、[回执规则](/Applications/My_everything/dsh/project-flow/src/core/rules.ts)、[封本规范](/Applications/My_everything/dsh/project-flow/docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md) 和 [GATE-01A 裁决](/Applications/My_everything/dsh/project-flow/docs/engineering/review/审查-PF-GATE-01A-2026-12-06.md)。

## 2. 任务包合同 v1

`check_contract` 缺省时走现有流程。仅有 `dispatch_contract` 的历史包也走现有 `check-return` 语义。正式映射以**获准 setup 上的任务包**为准，不能靠删掉工作树字段退出正式模式。

| 字段 | 类型与约束 |
|---|---|
| `check_contract.schemaVersion` | 必填，整数常量 `1` |
| `check_contract.planVersion` | 必填，正安全整数，等于 `dispatch_contract.plan_version`。若另有供 brief 使用的顶层 `plan_version`，三者相等 |
| `check_contract.objectVersion` | 必填，v1 唯一允许的合同值为字符串 `"facts.head"`。在回执中解析为实际被验交付提交的完整 Git OID。派单时无需预知未来提交 |
| `check_contract.checks` | 必填，非空数组。保持合同顺序，该顺序也用于 brief、覆盖表和诊断排序 |
| `checks[].checkId` | 必填，区分大小写，匹配 `^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$`，包内唯一。稳定键为 `(合同任务 id, checkId)`。不按数组下标、测试标题或命令生成 ID |
| `checks[].criterionId` | 必填，精确引用一个 `criteria[].id`。正式包的条款 ID 必须唯一、无首尾空白、匹配 `^[A-Za-z0-9][A-Za-z0-9_-]*$`，且 `statement` 非空。每条至少一个 check。一个 check 只有一个所属条款，同一原件可提供多条独立观察 |
| `checks[].criticality` | 必填，`critical` 或 `standard`。一个条款只要有 `critical` 检查即为关键条款。两个等级均计入完成分母 |
| `checks[].expected` | 必填非空字符串，描述可观察结果。负责人冻结验收语义 |
| `checks[].evidenceMode` | 必填，`automated`、`manual` 或 `document` |
| `checks[].counterexample` | 必填对象，含非空 `caseId/stimulus/rejectIf`。`caseId` 使用与 `checkId` 相同的字符规则，以 `(checkId,caseId)` 寻址。`stimulus` 写如何构成坏输入或反证，`rejectIf` 写观察到什么必须否决 |
| `counterexample.probeId` | 存在 `dispatch_contract` 时，关键自动项必填，其他项可选，且须精确引用已封 `dispatch_contract.probe_ids`。没有封本时可选；反例仍须由 `caseId`、`stimulus`、`rejectIf` 具名，并由实现测试或独立评阅记录承载。一个独立探针可承载多个具名 case，但其输出必须能分别定位。关键人工或文档项可以用独立评阅记录交付反证 |
| `checks[].owner`、`checks[].reviewer` | 必填非空席位 ID。前者负责提供材料或组织执行，后者负责独立确认。v1 要求两者不同，且 reviewer 等于包顶层 `reviewer`。一个复核者可覆盖多项，逐项意见分别寻址 |
| `dispatch_contract` | 可选。存在时继续使用已接受的封本格式和 dispatch/run 验证路径；不存在时按 0.2 的 setup + planVersion + `facts.head` + 已提交回执绑定，不生成形式封本 |

新对象及其子对象拒绝未知键、`null`、错类型和空白必填值。ID 禁止静默修剪或大小写折叠。正式条款缺映射、重复 ID、悬空引用等属于**任务输入不可解释**，在共享解析处报字段路径与 ID，退出 `2`。旧包不追加这些限制。

同一检查改测试文件名可保留 ID。改变要验证的属性或把 ID 分配给另一条款，应分配新 ID，旧 ID 退役。预期、阈值、反例、责任席位、映射或受保护资产有任何变化，都走已有升版、重批、换封本流程。旧版本保留追溯。规范 JSON 仍按对象键排序、无额外空白、UTF-8、数组保序；Git blob OID 与封本 SHA-256 分别按各自算法比较。

以下是一个条款映射两个检查的合法**结构示例**，其余包字段按第二部分填写。

```json
{
  "criteria": [
    {"id": "C1", "statement": "关键子项漏跑会被拒绝，审计记录可以解释拒绝依据。"}
  ],
  "check_contract": {
    "schemaVersion": 1,
    "planVersion": 1,
    "objectVersion": "facts.head",
    "checks": [
      {
        "checkId": "SUBCHECK-RAN",
        "criterionId": "C1",
        "criticality": "critical",
        "expected": "缺少目标子项观察时 check-return 退出 1。",
        "evidenceMode": "automated",
        "counterexample": {
          "caseId": "SUITE-ONLY",
          "stimulus": "保留总套件 exit 0，删除目标子项执行行。",
          "rejectIf": "缺执行行仍返回完成。",
          "probeId": "PROBE-EXEC"
        },
        "owner": "build-seat",
        "reviewer": "audit-seat"
      },
      {
        "checkId": "REVIEW-EXPLAINS",
        "criterionId": "C1",
        "criticality": "standard",
        "expected": "评阅原件能由条款追到相同对象上的缺失子项。",
        "evidenceMode": "document",
        "counterexample": {
          "caseId": "WRONG-OBJECT",
          "stimulus": "给出格式完整但属于另一提交的评阅记录。",
          "rejectIf": "评阅原件中的对象与被验交付不同。"
        },
        "owner": "build-seat",
        "reviewer": "audit-seat"
      }
    ]
  }
}
```

## 3. 回执与证据

正式回执保留原有各节，同时要求唯一的 `## 检查结果` 和唯一的 `## 交付事实`。新节按完整二级标题匹配，节内恰好一个闭合的 fenced `json` 块。重复节、多个 JSON 块、坏 JSON、未知键、缺必填字段均产生回执 finding。旧回执的解析行为不随之收紧。

下面是单检查回执节的完整 JSON 示例。OID、席位引用和路径是说明格式的样值。

```json
{
  "schemaVersion": 1,
  "taskId": "EXAMPLE",
  "planVersion": 1,
  "sealSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "objectVersion": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "results": [
    {
      "checkId": "SUBCHECK-RAN",
      "criterionId": "C1",
      "state": "executed",
      "outcome": "pass",
      "evidencePath": "docs/engineering/evidence/EXAMPLE/subchecks.json",
      "executedBy": "attempt-build-1",
      "reviewRef": "review-subcheck-ran"
    }
  ]
}
```

**版本和状态。** 根字段均必填。`objectVersion` 为仓库实际对象格式的完整小写 commit OID，必须等于解析后的 `facts.head`。`planVersion/sealSha256/taskId` 与获准包逐项相等。`results` 每个预期 check 恰有一行。v1 接受以下组合。

| `state` | `outcome` | 必填内容及含义 |
|---|---|---|
| `executed` | `pass` 或 `fail` | `evidencePath`、`executedBy`、`reviewRef`。对人工或文档项，`executed` 表示独立评阅已经发生 |
| `planned`、`skipped`、`pending_review` | `unverified` | 必填非空 `reason`。已取得的材料可附引用。分别表示只有计划、明确跳过、尚待评阅 |
  
`executedBy` 指向一次具体尝试或人工会话。`reviewRef` 指向独立记录，解析后可得到实际确认人及其尝试。任何 `fail` 或 `unverified` 均不能完成正式条款。待核项同时进入 `## 未验证`，继续服从 CR-07。

**仓内证据。** 每个 `evidencePath` 必须为规范仓库相对文件路径，出现在 `facts.evidence[]`，正式项显式带完整 `blob`。拒绝绝对路径、`..`、符号链接和非普通文件。以 `objectVersion:path` 读已提交对象，核对 blob，再按 `checkId` 选行。FACT-05 继续核对回执所列证据与当前提交。共享文件允许，不允许同一条观察靠重复引用覆盖两个 ID。

- **自动项**的证据文件为 JSON 对象 `{"schemaVersion":1,"observations":[...]}`。每项至少有 `checkId/caseId/command/selector/state/expectedExit/actualExit/observed`。`expectedExit/actualExit` 是 0–255 整数，`observed` 是非空的、对应具名子项的输出摘录。`state` 必须为 `executed` 才能支持通过。基准正例的 `caseId` 固定为 `CONTROL`，该值不得用作合同反例 ID。关键自动项还须出现合同反例的 `caseId`，提供独立探针针对坏输入得到的实际拒绝及原因。对坏输入，内层命令如期返回 `1` 或 `2` 可以是**探针通过**。不得要求所有内层退出码为零。与 `facts.commands` 对应的同一次命令不得有相反退出码；父套件和子命令须分别命名。
- **人工项**提供被观察的样本或记录。**文档项**提供确切文档 blob 及章节或段落定位。两者均要有独立评阅原件，含 `reviewRef/checkId/criterionId/caseId/actorRef/evidencePath/evidenceBlob/locator/observed/counterEvidence/decision`。其中 `counterEvidence` 明写“出现何种反证即不满足、本次材料中看到什么”，`decision` 取 `confirm|reject|unverified`。模板句、空定位或只有 builder 的“已看过”不能支持 `confirm`。若记录已观察到合同规定的反证，评阅应为 `reject`。自然语言是否足以支撑判断由独审负责。
- **所有模式**均须有独立确认。自动项的独审记录使用同一字段组，`locator` 指向具名观察及关键反例；同一评阅文件可以逐项列出多条确认。独立核验原件可在交付提交产生后取得，其对象绑定写在仓外来源材料中。仓内证据以 `objectVersion:path` 确定版本，无需文件嵌入其所在提交的 SHA，避免自引用。

**与 FACT 共存。** `## 交付事实` 继续只用已有 `base/head/changedCount/commands/evidence`。新层消费 FACT-02 确认的已提交回执字节。已提交副本和工作树不一致、删节、缺事实或 FACT 验证失败，不得产出完整映射。保留原 FACT finding，跳过依赖失效输入的派生判断，避免把“无法核对”重复报成多个“检查失败”。FACT-03 允许的仅回执后续提交继续有效。独审产物应放在独立审计树或获准仓外来源位置，不能为迁就收口改宽 FACT-03。[回执解析](/Applications/My_everything/dsh/project-flow/src/core/receipt.ts) · [事实校验](/Applications/My_everything/dsh/project-flow/src/commands/check-return.ts)

## 4. 角色来源与核验算法

### 4.1 输入

使用两类现有来源。第一类为 `flow runs` 的底层只读接口 `readAgentRunRecords(repo, true)`。它合并 clone 的仓外 runner ledger 与仓内历史 ledger，能读取可选 `modelName/agent/effort`，保留冲突行并报告 `invalid`。程序读取**全量**，不使用 CLI 默认的最近 20 行。`runId` 可跨 attempt，外部尝试键采用 `(taskId, runId, attempt)`。`model` 是本地别名，`modelName` 是配置记录的模型名。两者都不能单独证明会话身份。[派工台账](/Applications/My_everything/dsh/project-flow/src/core/agent-runs.ts)

第二类为独立 `ops` 根据调度记录、只读执行器记录或人工交接原件提供的**交付来源清单**。v1 建议约定单一只读入口 `<seal_path>.sources/<objectVersion>.json`，其根目录随获准封本定位，不能由回执任选路径。清单和引用原件均须在负责人认可、builder 无写权的位置。读取时限制真实路径、普通文件和摘要，禁止顺着符号链接越界。该约定只需读取既有制品，不建设采集服务。

| 清单字段 | 最小可实现格式 |
|---|---|
| 绑定 | `schemaVersion:1`、`taskId`、`setupSha`、`planVersion`、`sealSha256`、`objectVersion`、`inventoryRef`、`closed`。`inventoryRef` 指向独立调度交接原件，`closed:true` 表示责任人已核齐本次相关任务和尝试 |
| 范围 | `relatedTaskIds:string[]`，包含主包、修复包、重试和独审包。未产出提交的失败尝试通过调度关联归入，不要求它已有交付 SHA |
| 尝试表 | `attempts[]` 每行含唯一 `actorRef`、`kind`（`flow-run/session/human`）、`taskId`、`role`、`seat`、`executor`、稳定 `principalRef`、带来源命名空间的 `sessionRef`、`parentSessionRef`、`contextFrom[]`、`blindInputRef`、`sourceRef`。`flow-run` 另有 `runId/attempt`。模型会话记录执行端可证的 `actualModel`，人工作业标明 `kind:human`。未知记 `null`，明确根会话用 `parentSessionRef:null` 并由来源证明是新开会话 |
| 引用与确认 | `reviews[]` 存上一节的独立评阅行。`sources[]` 为 `{id,path,sha256}`，路径相对于受控根，摘要取原始字节。`inventoryRef/sourceRef/blindInputRef` 都按此表解引用。记录定位到启动元数据、上下文交接、盲包清单或人工登记；只有回执里的自由文本不够 |

闭合清单显式覆盖该交付。检查器读取全量台账，对所有关联任务取并集，对清单中的每个外部 attempt 作双向核对。由独立调度索引识别到的同交付任务也必须纳入。一个任务 ID 若历史上复用，须有调度原件划定哪些 run 属于本交付，不能凭时间相近猜测。没有可信的跨任务索引时，不能从现有 ledger 的 `receiptPath` 或任务名推断清单已经完整。DSH 子会话与人工确认走原生会话或人工来源，禁止为其补造 `flow run` 行。

### 4.2 判定

1. 先收集所有相关写席及实际参与实现者，包括失败、换模型、换 profile、更名和重试。保留失败原始状态。失败尝试可构成身份冲突证据，不能充当成功执行或成功评阅。
2. 逐个 reviewer 对照**整组实现者**。同一人实际兼任、同一执行会话复用、reviewer 是实现会话的祖先或后代、通过 `contextFrom` 继承实现会话实质上下文，结论为 `conflict`。递归检查传递关系。环、断链、互相矛盾的来源记 `unverified`。共用一个只负责派单的 lead，两个新会话各自使用独立材料，可由原件证明没有继承实现上下文。
3. 模型服务账号或模型名相同本身不构成冲突。普通策略允许同一实际模型，前提是两个会话可辨、非嵌套、无实现上下文传递，且独审盲包及其发放来源可查。不同模型也须核对来源。盲态针对实现者身份、自评和预置答案，独审仍须能读取批准的合同、待验对象和探针。PF-EFF-08 的四席异模型试点规则继续单独执行。
4. 仅更改 `owner/reviewer/profile/taskId` 不改变来源。只有别名、只有不同 `runId`、只有 builder 自填的第二个会话 ID，均不足以得出 `independent`。对人以有来源的个人身份比对，对模型以实际会话及上下文比对；不同会话共享技术服务账号时，不把服务账号当作同一自然人。
5. 一条来源缺失或互相矛盾，输出 `unverified` 和缺少的材料。明确观察到自审才输出 `conflict`。明确证明两独立席且评阅绑定正确对象才输出 `independent`。存在失效 attempt 不能用“最后一次成功”覆盖。

输出沿用 `findings/summary/ok`。仅正式包新增 `checkCoverage`，含根绑定及按合同顺序的 `items[]`，每行输出 `criterionId/checkId/state/outcome/evidencePath/executorRef/reviewerRef/independence/reasonCodes`。另列 `attemptsConsidered[]` 的任务、尝试键、角色、来源状态和失败原因。终端摘要可显示 `6/7`，JSON 必须保留哪一项缺证。覆盖数量不代替逐项判定。

## 5. 规则与退出语义

| 位置 | 精确判定 | 结果 |
|---|---|---|
| 合同输入 | 共享 parser 检查字段、唯一性、覆盖、引用、版本及封本声明。正式核验使用负责人给定的 `--task` 和已记录的 setup `--base`。核对该路径在 setup 的任务包字节与本次输入。setup 有合同时，即使工作树同时删合同、删结果节也拒绝。错误任务或缺少可定位的正式基线不能出具正式覆盖 | 任务输入错误，退出 `2`，点名字段或路径。已有封本校验仍在 dispatch/run 执行；验收端从可信 setup 取合同，不能在交付 HEAD 上重做派单封本并据此改换基线 |
| `CR-14` 结果映射 | 正式回执缺节、重复节或块、格式错、缺 check、重复结果、未知 check、错挂 criterion、对象/计划/封本不符，或缺正式要求的事实节 | `error`，退出 `1`。多项缺失逐项给 ID，拒绝按数组顺序配对 |
| `CR-15` 逐项执行与证据 | `planned/skipped/pending_review/fail`；缺证据路径或 blob；没有同 ID 的执行观察；关键自动项缺匹配负例或干净正例；实测与预期不符；只有 suite 总数、标题或全局 exit 0 | `error`，退出 `1`。未执行输出 `unverified`，已执行且不满足输出 `fail`。已有 FACT-05 错误优先保留 |
| `CR-16` 独立确认 | 缺实际评阅原件、`reviewRef` 重复或悬空、原件对象或 blob 不匹配、角色不符合合同、独审否决、人工或文档项缺反证说明、只有 builder 自述 | `error`，退出 `1`。缺来源为 `unverified`，查实自证为 `conflict` |
| `CR-17` 跨任务来源 | 对照全量相关 attempt、台账双向匹配、上下文和盲态。已知自审为 `conflict`。范围未闭合、必要来源不可读、相关记录冲突、相关 attempt 漏列、盲态不足为 `unverified` | 两者均阻止正式完成，退出 `1`，分别给出原因。无法解析仓库或调用参数等命令级故障仍退出 `2` |
| warning | 沿用既有范围、经验、CR-12 等 warning。全库有与本交付**可证明无关**的坏记录，可警告并保留数量；现有 reader 若只能给匿名 `invalid` 计数，且无独立原件能限定影响，则正式来源为 `unverified` | 单独 warning 不改退出码。缺关键证据或缺独立来源不能降为 warning |
| 成功 | 合同覆盖完整，每项执行或评阅满足预期，所有独立确认齐备，现有 CR、DOC、FACT 和新规则均无 error | 退出 `0`，表示该版本的映射和证据核对通过。01B 仍须从受信执行器直接观察实际调用，取得正式运行授权和受保护凭据 |

对旧包保持原报告形状、诊断顺序和退出码。正式入口缺 `--base` 不能靠旧的 limited-scope warning 返回正式成功。完全不带正式合同的任意旧包仍能本地自检；01B 必须消费已批准任务的绑定和 `checkCoverage`，不能只消费一个裸 `ok:true`。

## 6. 负例与干净对照

以下均为**验收预期**。实现时每例保存输入版本、命令、实际退出码、命中规则及关键输出。除所列变化外，其他字段使用同一干净基线。

| 例 | 单一变化或场景 | 预期退出 / 规则 |
|---|---|---|
| B01 | C2 存在，合同中没有任何 check 引用 C2 | `2`，任务输入，点名 `C2` |
| B02 | 两个相同 `checkId`；另测重复 `criteria.id` | 各 `2`，点名重复键 |
| B03 | 合同引用不存在的 C9；另测 `probeId` 不在已封列表 | 各 `2`，点名悬空 ID |
| B04 | 回执正文写全 C1..C6，结果数组少一行 | `1 / CR-14`，即使 CR-02 通过 |
| B05 | 结果重复、额外未知 ID、已知 ID 挂错条款 | 三个独立用例，各 `1 / CR-14` |
| B06 | `npm run check` 为零，删除关键子项观察或标记该项 `skipped` | 各 `1 / CR-15`，缺失项 `unverified` |
| B07 | 关键项有成功控制行，无合同反例行；另测只执行了另一个反例 | 各 `1 / CR-15` |
| B08 | 有证据路径但无逐项证据；另测 blob 与提交不符 | 前者 `1 / CR-15`；后者 `1 / FACT-05`，不得计完成 |
| B09 | 人工项只有 builder 的“已核验”，没有独立原件 | `1 / CR-16`，`unverified` |
| B10 | 独审给出相反证据并 `reject`，回执仍写 `pass` | `1 / CR-16` |
| B11 | 原 builder 在另一个任务改 owner、profile 后复用同一会话审自己 | `1 / CR-17`，`conflict`，列出两个尝试 |
| B12 | 最后一次 builder 与 reviewer 不同，但 reviewer 来自首个失败 builder 的子会话，或间接继承其上下文 | 各 `1 / CR-17`，`conflict` |
| B13 | 移除已知重试行、同键记录相冲突、仅有模型别名、同模型缺盲包来源 | 各 `1 / CR-17`，`unverified` |
| B14 | 拿另一对象、旧 `planVersion` 或旧 seal 的完整绿色回执重放 | 各 `1 / CR-14` |
| B15 | 工作树同时删除 `check_contract` 和结果节，仍用原 setup；另测只删已提交回执的事实节 | 前者 `2`，setup 输入不符；后者 `1 / FACT-02` |
| B16 | `criticality` 拼错、`evidenceMode:"auto"`、人工项缺 `rejectIf` | 各 `2`，共享 parser 点名字段 |
| G01 | 无 `check_contract` 的历史包，含现行合法回执；另测已有 dispatch seal 的历史包 | 各 `0`，旧输出，无新覆盖字段 |
| G02 | 一条款两检查，共享 JSON 文件但不同观察；关键项坏输入如期返回 `1`，正例为 `0` | `0`，两项分别完成 |
| G03 | 普通同模型，执行端证明两个全新非嵌套会话，盲包可查，独审确认正确对象 | `0`，`independent` |
| G04 | 文档项由独立人核对指定 blob、段落及反证；没有伪造自动命令或模型字段 | `0`，`document/independent` |
| G05 | 首次 quota 失败后换席，所有 attempt 均列入，独审与所有写席独立 | `0`，失败尝试仍在对照表 |
| G06 | DSH 独审没有 `flow run` 行，有独立调度索引、原生会话来源与评阅原件 | `0`，保留 `kind:session` |

PF-EFF-07 的六例及 scorer 作为**冻结的校准对照**复用。CAL-02 检查声明和输出矛盾，CAL-04、CAL-06 分别保留路径越界和“有未验证却宣称完成”的旧规则，CAL-01/03/05 检查误报。上表是本包新增矩阵。盲包不附答案、既有裁决或带标签的文件清单，顺序由独立发包者处理；保留误报和漏报原数。六例是合成材料，既有裁决也记录了盲态未被机械保证。[PF-EFF-07 裁决](/Applications/My_everything/dsh/project-flow/docs/engineering/review/PF-EFF-07-DECISION-2026-12-04.md)
