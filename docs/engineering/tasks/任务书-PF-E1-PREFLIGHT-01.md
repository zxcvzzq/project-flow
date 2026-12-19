---
title: "PF-E1-PREFLIGHT-01 · E1 前置 · 合成来源与无环投影的联合预检"
doc_type: task
status: PREPARED
author: Astra
owner: builder
reviewer: lead
risk: L3
review_level: L3
plan_version: 1
verified_against: 3e895c41bb6d978fb46b47071aecb9e2b2649c55
authoring:
  seat: Astra
  output_ref: 01a28f14-754d-7a51-8c71-72c9b1c91061/PF-E1-PREFLIGHT-01/v1
  content_sha256: 0f567a4e648f5c995b7017c19fe8d745a2a62581058144dc09bfa657a1dc3988
---

# PF-E1-PREFLIGHT-01 · E1 前置 · 合成来源与无环投影的联合预检

**未签发的隔离草案，禁止据此开工。** 起草席 Astra，审核席 lead，未来执行席 builder。L3 独审另席承担，起草人、执行人均不得代审。`prepared` 只表示材料齐备，`read_only=false` 仅描述未来施工角色。前言的 `verified_against` 指向输入 I，作者字段镜像规划 JSON 的自摘要与会话引用。声明不具签名、签发或授权效力。本包书不得作为待测 E1 样本。

## 1. 范围与停止点

本片只解决一个问题。给定同一份合成包、书、封本片段和两组独立提供的依据，能否在任何写入、开 session、受理 job 或记账动作之前，得到一个确定、可复核的预检决定？

现有两个核的适用范围不同。`checkSyntheticAuthoringSource` 能分别识别 Astra、替代起草和在册旧包的合成证据。`inspectE1Projection` 在 `IDENTITY` 层只接受三字段 Astra 声明，waiver 需要额外字段与替代席，legacy 没有声明。把后两者改写成 Astra 会改变受核对象。v1 因而只取两个合同的交集，**三类来源正例、一类联合正例**。另两类须保留来源成功与组合拒绝两份断言，不得记为联合通过。

| 自建样本 | 既有来源核的独立预期 | 组合预期 |
|---|---|---|
| Astra 原件、合成签发、同版书及投影均匹配 | eligible-in-synthetic-check / astra | allow-fixture |
| 替代席、原因、批准引用及原件、合成签发均匹配 | eligible-in-synthetic-check / waiver | reject，超出当前投影适用范围 |
| 无声明但有唯一精确的合成负责人旧包记录 | eligible-in-synthetic-check / legacy | reject，超出当前投影适用范围 |
| 未声明且无匹配批准，或已声明但损坏 | refused | reject，不得退回旧包分支 |

若要求三类联合通过，须先另案冻结例外投影或无封本合同及复算向量，重编包书。禁止删 waiver、添假声明、伪造片段、另造宽松 profile 或绕开投影。**正式 E1 / PF-AUTHOR-01B 仍为 BLOCKED。**

**非目标。** 不改、不接入、不对真实项目运行 `brief`、`dispatch`、`run`、`run --managed`。不建四个适配器，不解释完整封本，不迁移或启用布局，不实现真实鉴权、签名、密钥、正式原件库、批准、撤销服务或写权限。不改既有接口、规则、依赖、脚本、文档或模板。无外部状态需要迁移，撤回只需停用并隔离本次候选，保留原件、失败及版本记录。

## 2. 固定输入、外部 issuance 与开工门槛

| 对象 | 必须核实的事实 |
|---|---|
| I | 只读候选 `/private/tmp/pf-e1-projection-v2.xnrpwV/repo`，观察分支 `layout/pf-e1-projection-01-setup`，HEAD `3e895c41bb6d978fb46b47071aecb9e2b2649c55`，tree `4fd63b0ebbe0cb31b5d5fb9a79ea03816d72b5ec`。只能从这一已审对象取材，禁止改源仓、跟随移动分支、切到 main 或复用上片尝试。 |
| 采纳边界 | 已含固定布局合同、CI 修复 R1、合成来源核与 PROJECTION v2。上片在此候选全量 1506/1506 是历史复核事实。固定布局文件仍标 `draft_unsigned`，投影仅 fixture-only。历史结果不能抵本片验证。 |
| 新尝试 | lead 逐项核 `planning_source.inputs` 的原始 SHA-256、采纳范围、作者引用、规划摘要和本版缩限。另核实际路径、分支、run/attempt、权限、预算、独立复验人和单写租约。须另获本片 setup 与施工授权。 |
| S | 仅获权 lead 可在全新隔离交付副本以 I 为唯一父，原字节新增 `docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json` 和 `docs/engineering/tasks/任务书-PF-E1-PREFLIGHT-01.md` 得 setup。不得重生成或改写，不带作者说明。核两件都是普通文件，模式、路径、blob、字节数、原始 SHA-256 与只读原件逐一相符。 |
| 仓外发行 | S 形成后，获权 lead 另行出具可追溯的隔离 issuance。绑定项目、id/版、起草席及完整引用、规划摘要、两原件指纹和保管索引、I/S 完整 OID 与 tree、S 两 blob、目标路径和分支、尝试、执行者及会话、允许写集、租约和本地提交权限、负责人依据、签发人及可核会话、复核引用、有效期和撤销状态。程序性记录不证明密码学身份或独立物理保管。合成目录不得代替开工依据。 |
| 开工 | 外部发行绑定的 delivery.base 和 `PF_E1_BASE` 只取本次 S 的完整 OID。经独立渠道核对记录唯一、有效、未撤销，复核 I→S 单父和两新增、两个副本 HEAD 均为 S、初始跟踪及未跟踪状态干净、忽略项可解释。缺项即在写入前停报。不得用 I、旧 setup、短哈希、浮动 HEAD 或分支名替代。若工具要求包内预填 S 或目标路径，退回重编。 |

以下两件由 lead 在仓外核读并交付可核引用，不允许 builder 回访原候选或历史审计树。

- `/private/tmp/pf-e1-projection-v2.xnrpwV/LEAD-ACCEPTANCE-E1-PROJECTION.md`
- `/private/tmp/pf-e1-projection-v2.xnrpwV/grok-audit/PF-E1-PROJECTION-01-AUD.unsigned.md`

**隔离。** 交付副本仅放本次交付物，验证副本独立且可丢弃。两者无远端、共享对象池或共享可写依赖，不用原仓 worktree。验证环境预置 Node ≥24 及锁定的离线依赖，使用私有 HOME、FLOW_HOME、XDG、TMPDIR、npm 缓存及空全局 Git 配置，禁系统配置、外网、凭据、真实模型和真实数据。只在获准的验证副本执行测试。新测试自行生成随机、可复演的合成材料，不读本包书、外部原件、历史证据或真实目录作样本。既有回归按原样在副本运行，记录其自带的仓内样例与临时输出边界，特别核对忽略的 `.scratch/`。不得补装、改配置或清理共享目录。

## 3. 必读与唯一写集

按包内 `required_reading` 在副本核读，前 22 件固定于 I，末两件固定于 S。核对上节两份外部记录及本次另发的开工依据。

1. `AGENTS.md`
2. `docs/kit/08-角色卡/builder.md`
3. `docs/kit/00-核心规范/任务状态与完成定义.md`
4. `docs/kit/00-核心规范/回执与证据规范.md`
5. `docs/kit/01-模板/交付记录.md`
6. `docs/engineering/plans/57-PF合同冻结与门禁证据链.md`
7. `docs/engineering/plans/PF-FIXED-LAYOUT.md`
8. `docs/engineering/tasks/任务书-PF-AUTHOR-01A.md`
9. `docs/engineering/tasks/交付-PF-E1-SOURCE-DRY-01.md`
10. `docs/engineering/tasks/PF-E1-PROJECTION-01.task.json`
11. `docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md`
12. `docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md`
13. `src/core/authoring.ts`
14. `src/core/authoring-source-evidence.ts`
15. `src/core/e1-projection.ts`
16. `src/core/task-package.ts`
17. `src/core/glob.ts`
18. `src/commands/check-return.ts`
19. `tests/authoring.test.ts`
20. `tests/authoring-source-evidence.test.ts`
21. `tests/e1-projection.test.ts`
22. `package.json`
23. `docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json`
24. `docs/engineering/tasks/任务书-PF-E1-PREFLIGHT-01.md`

相对 S，builder 只可新增以下六个普通文件。前五件进入 D，最后一件单独进入 F。

- `src/core/e1-preflight.ts`
- `tests/e1-preflight.test.ts`
- `docs/engineering/evidence/PF-E1-PREFLIGHT-01/matrix.md`
- `docs/engineering/evidence/PF-E1-PREFLIGHT-01/verification.md`
- `docs/engineering/evidence/PF-E1-PREFLIGHT-01/manifest.json`
- `docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md`

其余一律禁写，执行包内 `forbidden_paths` 和红线。禁止触碰主仓/main、输入 I、原件、计划与历史任务、旧证据、账本、审计、AGENTS、HANDOFF、包配置、共享配置、现有源码和测试。禁止软硬链接、替换旧件、追加任意日志或第七个文件。不得运行正式 gate、模型调度、自动交付、合并、推送或发布。验证副本内的临时夹具和工具产物不得带入交付。

## 4. 最小组合合同

只导出一个同步纯函数。依赖通过普通只读数据注入，提供独立合成目录、期望的合成签发引用和三枚外部 pins。现有判据直接调用，不接受调用方预判的布尔值、成功对象、可替换放行函数或任何动作句柄。API 命名由 builder 自决，以下语义固定。

1. **开关。** 顶层显式 `mode="fixture"` 才可继续，且目录自身须为 `synthetic-only`。缺省、空、未知、formal、real 一律先拒绝，不能靠包内字段、环境、入口名或目录自报开启。关态不得访问其余载荷。
2. **快照。** 只接收一组 `E1ProjectionInput` 原始输入，外加上述独立数据。对同一调用捕获一次，三段字节使用私有副本，拒绝共享缓冲，保持既有限长与严格 UTF-8 边界。检查前不可通过复制消除原始输入的非法特征。拒绝缺项、畸形、解码失败或读取异常。包书文本严格来自这一组字节，不做 trim、换行转换、补字段、重排或二次取值。目录只接受自建、普通、无行为的数据。不得把两套分别合法的输入拼成一个成功。
3. **来源。** 将同一原文与书交给 `checkSyntheticAuthoringSource`。沿用其内部对原始 `authoring` 的 `validateAuthoring` 调用，禁止使用归一化摘要对象替换原包，禁止复制 01A 校验器。拒绝时保留稳定的来源原因码。来源为 waiver 或 legacy 时返回明确的适用范围拒绝，二者不走 Astra 通道。为验证此边界，两类对照应供齐形状可读的外层材料，不得让缺书等错误抢先命中。真实无书旧包不在本片允许域。
4. **外部绑定。** 只有 `eligible-in-synthetic-check / astra` 可继续。选中同一 output_ref 的唯一合成签发记录，其非空 `approvalRef` 须与独立给定的期望引用逐字相同。现有来源核只验证此引用非空，故须另测替换成另一非空引用。原件和实际提交包书各按来源合同绑定原始字节，勿将原件指纹与当前输入 pins 混用。禁止从载荷反造目录、期望引用或 pins。
5. **投影。** 把同一快照和未替换的外部 pins 交给 `inspectE1Projection`，仅接受现有 `PF-E1-PAIR-1` 的 `consistent`。拒绝逐层透传已有 code 并标明阶段。对齐投影返回的 `authorSha256 / taskRaw / bookRaw` 与所选签发记录的 `canonicalSha256 / packageBytesSha256 / taskBookBytesSha256`，封本原始摘要由既有投影核对外部 pin。任何不一致都拒绝。禁止复写规范编码、摘要删字段、封本构造或投影规则。规划摘要函数不得参与合格判定。
6. **结果。** 仅全满足才返回 `allow-fixture`，其余均为 `reject`，带可断言的阶段和稳定原因。两种结果都显式含 `fixtureOnly:true` 和 `releaseAuthorized:false`，任何异常收敛为拒绝。不返回原文、路径、异常消息、局部成功凭证、动作计划或可供写入的能力。无时钟、随机源、环境、文件、Git、进程、网络、模型、会话、job、日志或缓存依赖。不得修改入参。相同快照重复调用结果相同。

优先顺序按上列步骤。测试中对多错输入断言首个失败阶段，单一晚期故障必须先使前序条件成立。两核已有的必然等式可用成功样本实测对齐，不许为击中不可达分支篡改旧核或插入伪成功依赖。

## 5. 判据与施工顺序

### C1　先核发行和副本

在任何施工写入前完成第 2 节。核清可写者、授权时窗、撤销状态、实际 S 和双副本。准入后在 `verification.md` 记录实查对象、环境、外部引用、差异和复核方法。未获权时不创建占位文件，由 lead 在仓外记录阻断。

### C2　先红后绿与三类来源

先写 `tests/e1-preflight.test.ts` 并保留反例。以仅供首红的可调用最小桩模拟“只看投影就允许”的错误决定，至少使“投影一致但缺签发”在预期 reject、实际 allow-fixture 的行为断言上失败。桩也不得赋予正式授权，不得进入 D。模块缺失、语法、类型或环境错误不算行为红。保留首红时测试和桩的指纹、可复演差异、命令、退出码、失败断言与实测，不覆盖中间失败。随后实现组合，原反例同条件转绿。若修正测试夹具，留存前后差异与理由，重新证明反例有效。

按第 1 节逐行断言来源和联合结果。用自建随机种子派生不同 fixture id、版本、正文及隔离目录，记录生成方法与种子以便重演。正例至少覆盖两组独立身份，逐例给出原始指纹和独立期望。可依上片冻结向量校准测试侧构造，不导入旧测试、不把受测返回值当期望、不重做整套投影验收。`matrix.md` 逐项写用例名、刺激差异、保持不变的对照、来源与投影独立结论、实际组合阶段和结果。未调用的阶段注明短路。

### C3　拒绝矩阵

每组均保留在同一测试文件中，`matrix.md` 记录实际原因及两枚结果标记。至少覆盖下表，拒绝只断言 `false` 不足以证明覆盖。

| 组 | 刺激与必检对照 |
|---|---|
| 模式与边界 | 有效夹具去掉开关，改为 formal、real、未知值，或目录模式错误。关态用会抛错的载荷读取哨兵证明零读取。再测缺目录、缺包、缺书、坏 UTF-8、共享缓冲及输入读取抛错。 |
| 声明与旧包 | 无声明且无批准、自称 legacy、旧批准错版/错字节/重复，另测已有 `authoring:null` 配同包旧批准仍按坏声明拒绝。waiver 的替代人、理由或批准引用不符不得算合格来源。 |
| 同一身份 | 改 output_ref 的 id、版本或首段，改 plan_version，交换另一任务的书。分别覆盖缺原件、重复原件、原件改字节、缺签发、重复签发、签发人不符、独立期望引用缺失或与非空签发引用不等。至少一组保持投影一致而只破坏来源。 |
| 摘要与原字节 | 包书声明相互矛盾，二者同填规划自摘要，书正文改一字节，包只加尾 LF。分别以旧目录配新 pins、更新目录配旧 pins，定位来源绑定和投影 PIN 两道拒绝。再以 A 的包书配 B 的目录或片段，均拒绝。 |
| 投影单侧失败 | 保持来源合格，改外层 profile 为未知值、换错误封本片段、逐枚换旧 taskRaw/bookRaw/sealRaw 或缺 pin，断言投影阶段及核给出的具体码。片段先坏按 ASSET，勿误记为 POINTER。至少一组两侧同时失败以核实首错顺序。 |

### C4　无副作用与无正式放行

逐例比对输入前后原始字节及目录深快照、同值重复返回、同一缓冲改一字节后重调不复用旧结果。成功和拒绝都不抛错、不泄露测试哨兵、不触发动作。用测试侧内存观察器记录决定与后续动作顺序，以可触发的单独对照校准计数器，覆盖写文件、开 session、受理 job、记账四种动作，所有预检路径均为零。不得在产品函数引入动作依赖。结合导入闭包、现有入口无新增引用及副本前后差异检查，列明证据能证明的范围。计数器只能证明测试调用链，词法检查不能证明系统调用或真实入口行为。结果写 `matrix.md`。

### C5　验证、清单和封存

在验证副本 S 上只同步本次源码与测试两件，逐件核对与交付侧相同的原始字节。首红运行下列第一条。完成实现后按顺序运行全部五条，记录开始与结束时间、执行席及会话、实际 cwd、平台与工具版本、环境隔离、每次命令和退出码、关键原始输出、总数、通过、失败、取消、跳过和待办。核对全部测试执行且无失败、取消、跳过或待办。不得套用历史数量，解释增减。类型、文档和全量均须独立留证。明示此时验证副本尚无本次交付证据与回执。

```sh
node --test tests/e1-preflight.test.ts
node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/e1-projection.test.ts tests/contract-seal.test.ts
npm run typecheck
npm run docs:check
npm run check
```

`verification.md` 收上述记录、所有失败与限制。`manifest.json` 记 id、plan_version、实得 S、执行席与 `files`。该数组恰列允许写集前四件，每项含唯一仓相对 `path`、原始 `bytes` 和 64 位小写十六进制 `sha256`。不收自身、回执、未来提交号或其他日志。按白名单独立枚举并逐件复算长度与 SHA-256，对照验证副本两件、交付工作区和后续 D/F 各 blob。漏、多、重、改名、非普通文件或不符均停报。清单自身的原始指纹在回执记载，回执指纹仅在 F 后仓外记载。

另获本地提交授权才可按单父链封存。D 以 S 为唯一父，仅新增源码、测试、两份证据 Markdown 和清单。复核受测字节后撰写回执，F 以 D 为唯一父只增回执。禁止预填 D、F、回执自身 blob 或回填终检结果。检查逐提交差异、暂存、工作区、未跟踪和忽略项，S 至 F 恰六个 A，S 的两件包书原样保留。终检前再从外部发行独立核实 `PF_E1_BASE` 完整等于 S，非空保护不能代替身份核对。在交付副本 F 执行以下命令。

```sh
git diff --check "${PF_E1_BASE:?}"
git diff --name-status --no-renames "${PF_E1_BASE:?}"
git status --porcelain=v1 --untracked-files=all --ignored
node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md --base="${PF_E1_BASE:?}" --json
```

要求 diff 检查无误，交付树干净，忽略项逐项可解释，check-return 退出 0、ok 为 true、errors 和 warnings 为 0，另核 stderr。F、tree、回执 blob 和原始指纹、清单复验、完整命令和实际结果由 lead 在获准仓外记录绑定。终检未做或失败时禁止声称 C5 闭合，不改 F 掩盖，应保留原版并报阻断。另席固定 I/S/D/F 自行复算、复演双向反例和全量检查，独审材料不得追加到本片目录。

## 6. 十节回执

唯一回执为 `docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md`。沿用前片十节约定，前言写 title、doc_type=delivery_receipt、status、实际 owner、last_verified 和 verified_against。仅可为 READY_FOR_REVIEW 或 BLOCKED，owner 不得为 lead。verified_against 只填实际受测 D 的完整 OID，未形成 D 时向 lead 外报阻塞，不造提交号。正文恰用以下十个二级标题，按序填写。

| 标题 | 内容 |
|---|---|
| 一句话结果 | 说明联合正例范围、无授权及 E1 阻塞。 |
| 变更文件 | 每行反引号列出 D 的五个仓相对路径，按 CR-12 排除回执自身。 |
| 逐条判据结论 | 分列 C1 至 C5 的实测结论、证据定位、限制，F 后终检列待外核。 |
| 验证证据 | 首红、转绿、回归、类型、文档、全量、清单原始指纹及复算方法。 |
| 未验证 | 区分必需项缺口与明确范围外的正式信任根、例外、四入口等。 |
| 自决记录 | 一行一项写选择、理由、影响，无则写“无”。 |
| 需要人工复核 | 列明交集边界、证据局限、独审与 lead 待核事项。 |
| 经验系统交付检查 | 分述采纳、未采纳及原因、新增情况和来源可用性。 |
| 本次发现 | 无新增时仅写“无新增”。有新增时按六字段逐行记录。 |
| 需要决定 | 分列阻断事项、责任人、建议与影响，不替负责人裁决。 |

**适用经验。** 据 lead 三源查询，合并 entries=[]，operator 状态 ok（entries=7 为库条目数），project 无候选，kit 为 unavailable（目录不存在，未能检索）。未注入候选。 candidates 和 rejected 均为空。不得推断 kit 检索结果或虚构条目。新增按触发信号、一句话结论、证据、适用范围、失效条件、复核日期逐行书写。需另立通用经验文件时停报 lead，不加第七件，不写账本。

## 7. 停报与后续决定

- 外部签发、原件、租约、隔离、提交权限或时窗缺失、歧义、漂移、失效，立即停在相应动作前。包书不一致、必须改旧核、扩大写集、跳过必测项或动用真实资源时退回 lead。保留已发生的失败，不自行延展或换基线。
- 本片只交付合成预检。真实原件库、签发信任根、独立保管和恢复、精确旧包政策及 waiver 依据仍待负责人决定。盘点对象保持 candidate-not-approved，历史验收不补签。
- 例外投影与无封本模式须另立合同。未来四入口各自证明拒绝先于副作用、三类联合正例及撤销行为，另经独审与正式 gate 后才可讨论放行。本片不主张任一入口已经接线或已经安全。
