---
title: PF-E1-PROJECTION-01 E1 前置 · 作者包书与封本任务投影的无环复算
doc_type: task
status: PREPARED
author: Astra
owner: builder
reviewer: lead
risk: L3
review_level: L3
plan_version: 2
verified_against: 5c34ffc1daa03df14aec121e5712f9b954333dbf
authoring:
  seat: Astra
  output_ref: 01a28ee6-dd51-7042-a253-85ac1a90d771/PF-E1-PROJECTION-01/v2
  content_sha256: 5e5c4dd0dc48da784cc989edac3a2fa8587bcced0c9beebffc1826140f1b7693
---

# PF-E1-PROJECTION-01 · E1 前置 · 作者包书与封本任务投影的无环复算

**v2 隔离草案，未签发，禁止据此开工。** Astra 仅起草。包内 `prepared` 表示草案已备妥。`role=builder`、`read_only=false` 描述未来执行席。包书须同版合读，有分歧即停报 DSH，退回升版。前言镜像规划 JSON 的自摘要，计算时仅去掉 `authoring.content_sha256`，递归按键排序、数组保序，以紧凑 UTF-8 JSON 求 SHA-256。它不证明身份或授权。包书均不得充当下文的 E1 正例。

## 一、问题与边界

若作者摘要保留封本指针，而封本任务投影保留作者摘要，两边都要先知道另一边的结果。依照 01A 任务书第 38 行、合成模块的联合复算函数和现行封本任务投影，本片只验证给定字节能否按 A→T→R 顺序复算并匹配外部指纹。所有结果均为 `releaseAuthorized=false`，E1 与 PF-AUTHOR-01B 仍为 **BLOCKED**。

仅新增一个零 I/O 的 TypeScript 纯投影函数、node:test、证据与回执。只接收带封本指针的 Astra 隔离向量。片段缺少批准、其他资产和探针，不解析真实封本，不推断无封本模式，不替换 `verifyContractSeal`。不接入或运行真实 `brief`、`dispatch`、`run`、`run --managed`，不实现真实签名、密钥管理、签发、身份认证、授权库、legacy 或 waiver。固定布局合同 §5–§6 仍为 `draft_unsigned`，布局 01/02/03-R1 仅采纳离线技术结果，不启用布局。

## 二、基线与开工条件

### 负责人决定与历史证据

据 `/private/tmp/pf-ci-repair.2ittb1/OWNER-DECISION-20261219.md`，负责人已同意第三、四节的限定协议、字段删减顺序、两组向量，以及先修集成 CI、再定 E1 前置的路径。v1 保留为未采信、未签发的草稿。旧基线全量 1459 项中 1432 项通过、27 项失败，记录见 `/private/tmp/pf-e1-draft.RutU3e/LEAD-REVIEW-E1-PROJECTION.md`。本版改以修复切片 F2 为 I，保留旧失败事实与完整 C4 要求。

以下记录均在 `/private/tmp/pf-ci-repair.2ittb1/`，供 lead 核对，不增加 13 项规划输入。

- `grok-audit-r2/PF-CI-REPAIR-01-AUD-R1.unsigned.md` 对 CI 修复 R1 的独立复审结论为 ACCEPTED。此前首审的 CHANGES_REQUESTED 保留。
- `lead-verify-r1/LEAD-PRE-AUDIT-VERIFY-R1.md` 记录 lead 在隔离 F2 副本全量 1493/1493 通过，fail、cancelled、skipped、todo 均为 0。CI 交付 F2 相对其自身 setup 的 check-return 退出 0，errors、warnings 均为 0。
- `LEAD-ACCEPTANCE-CI-R1.md` 仅采纳该隔离技术结果。F2 未合入主线，未作正式验收或 gate。前片仅在本机 macOS arm64、Node v24.14.1 复核，未覆盖其他平台及 `input-unreadable` 权限夹具。本片必须另测，不能沿用 CI 片的签发、环境、基线变量或测试结论。

### 本片对象与职责

| 对象 | 由谁核对及何时产生 |
|---|---|
| I | 只读 F2 候选 `/private/tmp/pf-ci-repair.2ittb1/rework-r1/repo`，分支 `repair/pf-ci-repair-01-rework`，HEAD `5c34ffc1daa03df14aec121e5712f9b954333dbf`，tree `75d63d8941427932e9d160ff050498aee330985f`。起草核对时工作树干净。包内 repo.head/tree、planning_source.observed_* 及本书 verified_against 均据此填写。禁写 I、历史树及主仓。 |
| 新尝试 | DSH 逐项核 planning_source.inputs 的原字节，相对路径以 I 为根，绝对路径仅核历史材料。核 B1（PF-TASK-TOOLS-01）、01A、E1 合成、布局 01/02/03-R1 和 CI 修复 R1 的实际接收版、复审与采纳范围。负责人另定本版隔离绑定、setup 与权限。另行指定干净新树、新分支、run/attempt、执行者、单写租约和离线环境，不从旧路径推算，不拷入审签材料。 |
| S | 仅在 setup 获准后，由 lead 在独立目标中以 I 为唯一父，仅新增 `docs/engineering/tasks/PF-E1-PROJECTION-01.task.json` 与 `docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md`，均为原字节普通文件。S 产生后核 tree、差异、两路径、模式、blob、长度与原始 SHA-256。作者说明不落包。 |
| 外部 issuance | 由 DSH 固定审签席在 S 后另记唯一有效记录。绑定项目、任务/版、Astra 原件完整引用和规划摘要、书与包原字节清单、协议版与向量、I/S 及两 tree、目标与尝试、允许写集、执行者、权限时窗、负责人依据、签发角色/日期/可核会话和复审引用、保管索引与撤销状态。须可从独立保管点核回原件与当前有效性。缺失、歧义、漂移、过期或撤销均停。 |
| 开工 | 由独立渠道交付完整 S，外部有效 delivery.base 与 `PF_E1_BASE` 均固定为本片 S 的完整 OID。启动前核实际 HEAD 等于 S 且干净，禁止用默认 HEAD、I、前片 setup、短哈希或分支名代替。包内省略未来 base、repo.path 和 branch。若执行链要求内嵌目标，先退回重编，禁止 builder 补写。 |
| D、F | 另获本地提交授权后，D 收受测源码、测试及证据。复核 D 与实际受测字节相同。回执 verified_against 写完整 D。F 以 D 为唯一父，仅增回执。终检在 F 对 S 做，另存 F、回执 blob 与终检输出，禁止自指、预报或 amend。 |

外部签发依赖受权人和可核会话的人工记录。哈希只绑定内容，无法鉴别签发身份。保管须使用经批准的仓外位置或单独核准的布局保管边界，校验只读权限、独立副本、恢复及撤销证据。不得假定 `.pf` 已启用、同根副本可作独立备份或代码能替自己授权。此表是流程约束，纯函数不读取签发库、Git 或时间。

### 必读清单

按 JSON 的 `required_reading` 顺序逐项核读。末两件仅在本片 S 形成后从 S 核取。

1. `AGENTS.md`
2. `docs/kit/08-角色卡/builder.md`
3. `docs/kit/00-核心规范/回执与证据规范.md`
4. `docs/engineering/plans/57-PF合同冻结与门禁证据链.md`
5. `docs/engineering/plans/PF-FIXED-LAYOUT.md`
6. `docs/engineering/tasks/任务书-PF-AUTHOR-01A.md`
7. `src/core/authoring.ts`
8. `src/core/authoring-source-evidence.ts`
9. `src/core/contract-seal.ts`
10. `src/core/fixed-layout-custody.ts`
11. `docs/engineering/tasks/交付-PF-E1-SOURCE-DRY-01.md`
12. `src/core/task-package.ts`
13. `src/core/fixed-layout.ts`
14. `src/core/fixed-layout-init.ts`
15. `tests/authoring-source-evidence.test.ts`
16. `tests/contract-seal.test.ts`
17. `src/commands/check-return.ts`
18. `package.json`
19. `docs/engineering/tasks/PF-E1-PROJECTION-01.task.json`
20. `docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md`

## 三、PF-E1-PAIR-1 限定协议

### 单一接口

在 `src/core/e1-projection.ts` 仅导出下列函数及必要类型。输入是受控内存快照，拒绝共享可变缓冲区，逐份检查长度再复制，之后只用该副本。不得改入参、缓存、写日志或执行外部动作。

```ts
inspectE1Projection(input: {
  profile: string
  task: Uint8Array
  book: Uint8Array
  sealFragment: Uint8Array
  pins: { taskRaw: string, bookRaw: string, sealRaw: string }
}): ProjectionResult
```

成功只返回 `{kind:"consistent", fixtureOnly:true, releaseAuthorized:false, authorSha256:A, taskProjectionSha256:T, sealRaw:R, taskRaw:J, bookRaw:M}`。失败只返回 `{kind:"rejected", fixtureOnly:true, releaseAuthorized:false, code}`。依次检查下列各层，首次失败即返回，格式异常归入相应拒绝码，不抛原始异常，不回显载荷或可用路径。无导入副作用，不接入 CLI、调度器或索引。

1. **FORMAT**。profile 必须为 `PF-E1-PAIR-1`。三份字节各 1 至 262144 字节，严格 UTF-8，无 BOM。任务 JSON 顶层为对象，采用现有联合摘要函数的窄词法，额外限制根为第 1 层、任一值至多 16 层。拒绝任意层重复解码键、纯十进制索引键（0 或无前导零正整数）、孤代理、浮点/指数、负零及非安全整数。按完整原始 JSON 值投影，不经过会丢掉扩展字段的任务模型。书为 LF 文本，无 CR、NUL，首块**逐行完全**匹配下列格式，分隔行后有 LF，正文原样保留，可无末尾 LF。摘要均为 64 位小写十六进制。片段非 UTF-8 属 FORMAT，片段内容约束见 ASSET。
2. **IDENTITY**。任务 `projection_profile` 等于调用版。id 匹配 `^PF-E1-FIX-[A-Z0-9-]+$` 且总长不超过 128，plan_version 为正安全整数，repo.head 为 40 位小写十六进制合成值。authoring 恰含 seat=Astra、output_ref=`fixture/<id>/v<n>` 和 content_sha256，复用 `validateAuthoring` 且 requireDeclaration=true。dispatch_contract 为对象，schema_version=1、plan_version 与顶层一致、seal_path 字面量为 `fixture.seal`，必须有 seal_sha256。不解析路径。书中 id、十进制 n、引用逐字相同。禁 legacy、waiver、替代席与缺指针降级。摘要字段缺失或形状错误按 FORMAT 拒绝，其他绑定错误按 IDENTITY。
3. **AUTHOR**。只用 `canonicalAuthoringTaskBookDigest(taskText,bookText)` 复算 A，分别比较包与书的声明。其词法失败归 FORMAT。不得用 `canonicalPlanningPackageDigest`、保管夹具的 JSON 摘要或两份声明互相代证。
4. **ASSET**。从保留已核 A 的完整包复算 T，按下文构造唯一预期片段并与输入逐字节比较。错角色、路径、版次、资产数、摘要、额外字段或空白均拒绝。
5. **POINTER**。从收到的片段原字节算 R，与包内 seal_sha256 比较。
6. **PIN**。分别计算最终包和书原字节 J、M。pins 为调用侧预先固定的三项独立期望，逐项核 J、M、R，缺项、无效或不等均拒绝。不得依据当前输入补造期望。能同时替换输入和全部期望者可以重新配对，函数不证明期望来源。

书首块如下，尖括号均为替换位，值不含引号。只允许这一种形式，首块后的同名行及后续分隔块是正文。

```text
---
task: <id>
plan_version: <n>
output_ref: fixture/<id>/v<n>
content_sha256: <A>
---
```

### 复算顺序和字段覆盖

记 H 为 SHA-256 小写十六进制，字符串按 UTF-8 编码。C 递归按 UTF-16 码元 ordinal 升序排列对象键，数组保序，原子和键按 JSON.stringify 转义，无空白、无 Unicode 归一化。可复用布局 03 的 `encodeCanonical` 和 `sha256Hex`，限定上述交集。保留原始词法交给联合摘要函数验证，不能先解析再序列化以绕过重复键或数字限制。

| 顺序 | 构造与反向核对 |
|---|---|
| A | P 从包中仅移除 `/authoring/content_sha256` 与 `/dispatch_contract/seal_sha256`。B 从书中仅移除首块的摘要行及其 LF。A = H(C([P,B]))。A 写入包与书对应位置。 |
| T | Q 为已填 A 的包仅移除 `/dispatch_contract/seal_sha256`。T = H(C(Q))。此处必须保留 A，与现行 contract-seal 的 task_package 投影对齐。 |
| R | 令 E 为下节例示的唯一片段，按当前 id、n、T 替换 task_id、路径中的 id、plan_version 与资产 sha256，其他键值固定。片段字节严格为 C(E)。R = H(片段原字节)，最后才填入包的封本指针。 |
| J、M | 分别哈希填完后的包、书原字节，连同 R 在对象外固定，不写回包书或片段。将来使用完整封本时须另核所有资产、批准、探针和原始封本字节，不能套用 E。 |

A 已覆盖 seal_path、schema、任务版次以及任何其他保留字段。禁止递归按同名键删除，禁止把 R、最终包原始摘要或未来 S 写进 B、其他投影字段或 E 形成反向依赖。真实封本若还通过额外资产或审批引用依赖最终包或 S，应停下另审依赖图。

## 四、固定复算向量

以下仅是合成数学输入。每行是一个独立 JSON 值，无行末字节。第 1 行为 C(P)，第 2 行解码为 B，第 3 行为 C(E)。连续 a 是虚构夹具值，不能解析为 Git 基线。

```jsonl
{"authoring":{"output_ref":"fixture/PF-E1-FIX-A/v1","seat":"Astra"},"dispatch_contract":{"plan_version":1,"schema_version":1,"seal_path":"fixture.seal"},"id":"PF-E1-FIX-A","meta":{"content_sha256":"保留","order":[2,1],"seal_sha256":"keep"},"plan_version":1,"projection_profile":"PF-E1-PAIR-1","repo":{"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
"---\ntask: PF-E1-FIX-A\nplan_version: 1\noutput_ref: fixture/PF-E1-FIX-A/v1\n---\n甲\ncontent_sha256: body\n"
{"assets":[{"path":"docs/engineering/tasks/PF-E1-FIX-A.task.json","role":"task_package","sha256":"da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9"}],"fixture_only":true,"plan_version":1,"schema_version":1,"task_id":"PF-E1-FIX-A"}
```

V1 把 A 放入 P 的 authoring.content_sha256 得 Q，把 R 放入 Q 的 dispatch_contract.seal_sha256 后按 C 输出最终包，无尾 LF。在 B 的首块闭合分隔行之前插入 `content_sha256: `、A 和单个 LF 得最终书。V2 仅在 V1 最终包追加一个 0A 字节。两者独立使用各自的 J，M 与 R 共用。

| 期望 | SHA-256 |
|---|---|
| A | `b982cd46d1e1dee3f0f06757d1bb1a1e204af03fd9d04516c611091ee19b0bd3` |
| T | `da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9` |
| R | `fb185354bed6d54862f040f471203233ac77579241000724c1b3f5c5c07b10e3` |
| J（V1） | `b107c9aebc47fc56344ba759d786ee287090d5b2dde473b67d6704cef521ef1d` |
| J（V2） | `882a5201290fee1beae829b2865f30bf928eea0920eb0b287a37c72f32a26b3d` |
| M | `b6003228f781fd556e09d8492c1374c6e7bfd6069b02f816dd44b24bf47c8eb7` |

本版从字面输入复算的六项与 v1 冻结值一致。V1/V2 是两组夹具，夹具内的 `v1` 与任务包版本无关。后续执行席和独审席须各自复算。测试必须直接钉住常量，并用不导入被测模块或其摘要助手的第二种转录方式复算中间字节。若不一致，保存首个分歧并退回，不许更新期望迁就实现。

## 五、验收与交付

**仅可新增以下六个普通文件**。其余禁写，JSON forbidden_paths 与 red_lines 同时适用。单写者仅在另获授权的新尝试树施工。严禁改包、书、历史材料、已有源码或测试、主线、生产、真实数据、共享配置和账本。禁止联系真实模型、读取密钥或凭据、联网、真实 gate、push、merge、发布及伪造签发、豁免和旧包。遇到必须改既有合同或扩大写集时停报。撤回时停止派发并隔离该候选，保留原件、失败与版本链，无数据迁移或回写。

- `src/core/e1-projection.ts`
- `tests/e1-projection.test.ts`
- `docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md`
- `docs/engineering/evidence/PF-E1-PROJECTION-01/vectors.md`
- `docs/engineering/evidence/PF-E1-PROJECTION-01/verification.md`
- `docs/engineering/evidence/PF-E1-PROJECTION-01/manifest.json`

| 判据 | 可观测结果及证据 |
|---|---|
| C1 | `verification.md` 记开工核对的实际对象、外部记录引用、I→S 两新增路径和原始摘要、环境与隔离事实。授权不足时不启动、不留下仓内占位件，由 lead 在外部记录阻断。 |
| C2 | `vectors.md` 列 V1/V2、A/T/R/J/M、独立复算方式及字节长度、期望与实测、测试名。两例均 consistent，交换 J 则 PIN。另用不同 id、n 和正文重建一条正例，防止硬编码。 |
| C3 | 同文件列逐例输入差异、命中码与断言。各例只改变受测条件，必要时重算前层使其确实到达目标。所有结果两标记恒定，输入前后逐字节一致。记录导入依赖检查、无外部读写及无入口引用的核对方法和局限。 |
| C4 | `verification.md` 逐次记执行者、版本、环境、时间、命令、退出码、关键原始输出、失败和未验证。manifest.json 记录任务版、S、执行者及源码、测试、两份 Markdown 的相对路径、字节数和原始 SHA-256，恰四项。不得收自身、回执或未来 D/F。独立复算清单，对照提交历史和最终差异。 |

C3 至少覆盖以下故障组，禁止只断言“失败”或用前层失败代替后层。

- FORMAT 覆盖非法 UTF-8、BOM、超限、深度 16/17 边界、转义后重键、索引键、孤代理、负零、小数和指数、双摘要行、CRLF 及缺指针。IDENTITY 覆盖未知包内版本、错引用、书版错位、非 Astra、替代声明、legacy 及错封本路径。
- AUTHOR 分别改单边摘要、数组次序、嵌套同名字段、正文同名行、第二块和尾 LF。另把包书声明一起换成规划自摘要，仍须拒绝。重新计算 A 后保留旧资产应在 ASSET 拒绝，片段缺项、重复、路径或 T 错误同样拒绝。只改指针须命中 POINTER，证明 A、T 不依赖 R。
- PIN 分别替换一个外部指纹、移除指纹，并对正文改一字节后重做整条 A→T→R 链，沿用旧 pins 必须拒绝。另做 JSON 键重排，A、T 不变，旧 J 拒绝。不得在失败时返回部分“有效”结论。

### 验证条件与回执

以下命令仅供后续获权者使用。先核专用离线验证副本、Node ≥24、独立依赖、临时父目录、HOME/TMPDIR/FLOW_HOME 和缓存。清除历史布局绑定，不借用旧验证树。受测文件必须与交付字节相同。按 self_check 前五项做定向、既有回归、类型、文档和完整全量检查。仅在 lead 核准的隔离环境运行全量，保留首次失败，记录总数、通过、失败、取消、跳过、待办。无法安全运行、失败、缺证或未验证必需项均 BLOCKED，禁止跳测、改环境规则、伪造首红或用定向通过替代全量。

后四项在 F 上终检。先从有效外部 issuance 独立核实 `PF_E1_BASE` 为本片完整 S OID，非空检查不能替代身份核验。检查 S 至 F 各提交、工作区、暂存、未跟踪和忽略项，包书 blob 不变，净增恰六项。显式对 S 运行 check-return。输出、退出码和 F 绑定在交付树外另存，由 lead 移交独立席。终检失败停报，返修另留新版本。禁止自动提交或跨仓提交。delivery 中 requireCommit 与 checkReturn 均为 true，均不授予提交权。

```sh
node --test tests/e1-projection.test.ts
node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/contract-seal.test.ts
npm run typecheck
npm run docs:check
npm run check
git diff --check "${PF_E1_BASE:?}"
git diff --name-status --no-renames "${PF_E1_BASE:?}"
git status --porcelain=v1 --untracked-files=all --ignored
node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-PROJECTION-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md --base="${PF_E1_BASE:?}" --json
```

唯一回执为 `docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md`。前言含 title、doc_type=delivery_receipt、status、owner、last_verified、verified_against。状态仅 READY_FOR_REVIEW 或 BLOCKED，未形成 D 不填虚构 OID。十个二级标题依次为「一句话结果」、「变更文件」、「逐条判据结论」、「验证证据」、「未验证」、「自决记录」、「需要人工复核」、「经验系统交付检查」、「本次发现」、「需要决定」。变更文件逐行反引号列相对路径，按 CR-12 排除回执自身。逐项写明 C1–C4 结论、证据位置和未验证内容，注明实际席位、会话及命令。不得预报 F 终检或独审结论。

**经验记录。** 据 lead 三源查询记录，合并 entries=[]，operator.state=ok、operator.entries=7 为库条目数，project 无命中，kit.state=unavailable（目录不存在，未检索，不能记为无命中）。无候选注入。 回执说明采纳、未采纳理由和新增情况。无新增时「本次发现」仅写「无新增」。有新增时逐行给出触发信号、一句话结论、证据、适用范围、失效条件、复核日期。需另落通用经验文件时停报 lead，本片禁写第七件。

**文档影响。** 仅新增未接线的复算模块、测试、本片证据及回执。无用户接口、现行合同或配置变化，既有文档不改。

**预算。** 沿用低置信估计 25 分钟，仅含纯函数与定向向量。建议延长量 5 分钟，须另获准。环境、全量回归与独审另核预算，超限停报。

## 六、另行授权与独立复验

- **负责人**已同意限定协议与先修 CI 路径。仍须另行确认本版 F2 绑定、setup、施工及提交权限。正式 E1 的实际基线、可信原件、独立保管与恢复边界、签发身份绑定和样本另定，负责人保留最终 gate。
- **DSH lead** 承接原 Dot 审签和裁决。核实接收版、原件、规划摘要、向量、真实会话、时窗、复核者、预算与环境。获权后才可安排 setup，在 S 后另行外部签发。本稿不含签发。协议、目标或字节变化须重新起草审签。C1–C4 证据完整且另席独立复验后，仅由 lead 裁决本片技术结果。
- **独立席**由 lead 另派，固定 I/S/D/F、回执 blob 和外部依据，自行复算向量并构造反例，判断证据能否支持本片。不得沿用 builder 结论，不由 Astra 代审。
- **后续 E1**另案解决真实来源、完整封本与无封本两模式、撤销/恢复、精确原件与批准绑定。再对 brief、dispatch、run、run --managed 逐入口验证已签 Astra 原件、负责人批准的替代起草、在册旧包三类正例。后两类正例只在明确隔离夹具中验证。未声明、错版/引用、改字节、伪旧包、无据替代及撤销都须在写文件、开会话、受理 job 或记账前拒绝。418 条盘点均为 candidate-not-approved，真实旧包仍按原路径、版本、摘要、用途、范围及基线逐项获批后原样走旧入口，历史验收不补签。上述工作不在本片写集或结论内。
