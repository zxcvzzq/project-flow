# 任务书 · PF-GATE-01B-AUD 独立审计

| 项目 | 约定 |
|---|---|
| 起草 / 审核签发 | Astra 起草，lead 审核并签发审计 setup。起草席、实现席不参加本包独审。 |
| 执行 / 复核 | `owner=independent-auditor`，`role=auditor`，`reviewer=lead`，`read_only=true`，风险和复核均为 L3。回执另记实际执行者、席位、会话及来源。 |
| 路由 / 预算 | `dsh-audit`，240 分钟，可延长 120 分钟。仅配额失败时依次考虑 `grok-47-ro`、`gpt-astra-ro`，每次核实只读权限及独立性。认证失败或其他失败记录后停止该次尝试。 |
| 审计工作副本 | `/Applications/My_everything/dsh/project-flow-gate01b-aud`，由 lead 从 D 创建独立 clone。builder 工作副本仅作为只读对象和来源入口。 |
| 审计问题 | A 的六项检查是否在 D 上成立，R 对 D 的声明是否与原件相符，哪些事实仍须由 lead 或独立 ops 确认。 |

## 一、固定版本与开工条件

| 标识 | 完整 Git OID | 用途 |
|---|---|---|
| A（写集比较中也记作 S） | `f64d604f199c19391e5c41e3f59bc24aa446bccd` | builder setup。读取 v2 合同、任务书、检查分母和路径规则。 |
| D | `4ddff18fb9eda8c7a0c45442a59d9815c789f610` | 唯一被审交付。读取实现、证据、DESIGN、测试和包脚本。 |
| R | `ca68843da1cb6bbae20fd74d8b16f25fc2609736` | 仅含阶段回执的提交。从此对象读取 builder 回执。 |
| U | 由 lead 签发后记录 | 审计 clone 从 D 起步，仅提交本审计任务包和任务书所得的 setup。`delivery.base=HEAD` 在派单启动时解析并冻结为 U。 |
| V | 审计交付完成后记录 | 独立审计分支的交付提交，供 lead 读取回执、证据和运行本包最终 check-return。 |

在审计 clone 中逐条执行并记录结果。lead 在派单前使 A、D、R 对象均可读；读取 R 无需将它合入审计分支。

    PF=/Applications/My_everything/dsh/project-flow-gate01b-aud
    A=f64d604f199c19391e5c41e3f59bc24aa446bccd
    D=4ddff18fb9eda8c7a0c45442a59d9815c789f610
    R=ca68843da1cb6bbae20fd74d8b16f25fc2609736
    TSK=docs/engineering/tasks/PF-GATE-01B.task.json
    REC=docs/engineering/tasks/交付-PF-GATE-01B.md
    E=docs/engineering/evidence/PF-GATE-01B
    OUT=docs/engineering/evidence/PF-GATE-01B-AUD
    U=$(git -C "$PF" rev-parse HEAD)
    git -C "$PF" rev-parse --show-toplevel
    git -C "$PF" status --porcelain=v1 --untracked-files=all
    git -C "$PF" rev-parse "$D^" "$R^" "$U^"
    git -C "$PF" -c core.quotepath=false diff --name-status --no-renames "$A" "$D"
    git -C "$PF" -c core.quotepath=false diff --name-status --no-renames "$D" "$R"
    git -C "$PF" -c core.quotepath=false diff --name-status --no-renames "$D" "$U"
    git -C "$PF" show "$A:$TSK"
    git -C "$PF" show "$R:$REC"
    git -C "$PF" ls-tree -r "$D" -- "$E"

核对顶层路径、干净状态、`D^=A`、`R^=D`、`U^=D` 和 lead 交接的完整 U。`D..R` 只应出现 `$REC`，`D..U` 只应出现本审计包和任务书。对象、父链或输入不符时保留实际输出，暂停依赖该对象的判断。

## 二、只读执行与原始记录

1. 由交付层准备分离的 A、D 临时干净 checkout、锁文件对应的依赖和可写的临时测试目录。质量命令在 D 的真实 Git checkout 执行。夹具目标是另一个临时 Git 仓，其同级目录保存合成审批与档案。隔离 `TMPDIR`、测试用 `FLOW_HOME` 及 `FLOW_RUN_ID`，记录 Node、npm、Git、OS、UID、cwd、完整提交和实际沙箱属性。正式来源核对使用真实来源入口。
2. 审计席独立编写临时测试驱动和输入。通过测试入口在合成目标上观察 D 的真实预检、子进程执行、落盘和核验结果。不得运行 `flow gate`、以其他入口对项目执行门禁、对真实保管根签发、修改仓库、访问 KIE/生产或 push。定向测试和全量测试内的门禁行为仅限隔离夹具。沙箱拒绝临时写入时记录具体限制，不能换到未获准的写权限。
3. 每个负例从通过的配对 CONTROL 派生，一次只改变待测条件。保存重建脚本、命令及参数、输入、selector、期望和实际、开始时间、耗时、stdout、stderr、真实退出码或信号、前后目录清单及文件摘要。单独标记内层 CLI、步骤子进程、函数返回和外层测试结果。首次失败与复跑各占一条，写明复跑原因及改变的条件。
4. 六项意见分别使用 A 中的原 ID：`APPROVAL-BINDING`、`CASE-EXECUTION`、`ARCHIVE-VERIFY`、`BUILDER-BOUNDARY`、`TRUST-LIMIT`、`LEGACY-REGRESSION`。C6 检查独审交件自身。`$OUT/checks.md` 提供 `criterionId → checkId → CONTROL/反例 → stepId/runId 或人工定位 → 原件 → 意见` 的索引。前置错误遮住指定分支时，该分支记未验证。

## 三、逐项探针

下表给出 16 个必须分别重建的负例。D 的 `observations.json` 还有第 17 个预期非零观察 `MID-RUN-DRIFT`，须另行复跑。A 任务书中的 `PORCELAIN-DRIFT`、`WRITABLE-ROOT`、`SAME-UID-REWRITE`、`LEGACY-FIELD` 及各子场景也须取证。分开记录各项，保留实际分母。

| 编号 / 负例 | 配对 CONTROL | 单项变化及目标观察 |
|---|---|---|
| 01 `SHORT-CASES` | 两个已命名步骤有同序两行审批，环境和步骤哨兵均能触发 | 配置和审批同时漏第二步。预检 exit 2，点名漏项。分开测重复、多项、悬空、重排，以及保留行数但将 check/case 错挂到另一 step。 |
| 02 `HEAD-MISMATCH` | 审批绑定当前完整干净 HEAD | 保留审批，切至另一干净提交，其他输入字节相同。预检 exit 2，定位 `head`。签发后移动 HEAD 再 verify 应返回 1。 |
| 03 `CONFIG-MISMATCH` | 专用配置的原字节与 `configHash` 相符 | 只改变配置空白字节，保持 Git 目标干净。预检 exit 2 定位 `configHash`。签发后同样变化应使 verify 返回 1。 |
| 04 `OBJECT-MISMATCH` | 对象路径、当前字节和批准提交 blob 三者一致 | 在干净目标中只给该路径一个过期或属于其他对象的摘要，预检 exit 2 点名对象。另在成功样本签发后改变对象字节，核验应返回 1。 |
| 05 `IN-REPO-APPROVAL` | 夹具审批和 archive 的真实路径在目标仓外 | 分别将审批置于仓内、令仓外链接指回仓内、令归档解析至仓内。预检 exit 2，核对点名的真实落点。 |
| 06 `STALE-RUN` | 新 runId 可在夹具中签发一次 | 原样重用已签发 ID，预检 exit 2，旧档案和索引不变。另用旧报告拼接新 ID，核验应返回 1。 |
| 07 `WRONG-EXIT` | 三步实测 `0,1,0`，批准 `0,1,0`，第二步通过且第三步确实启动 | 只将第二步实际退出改为 0。内层 exit 1，第二步 `failed` 且 `exitCode=0`，第三步 `skipped`、无哨兵；保留失败报告和日志，无成功凭据。 |
| 08 `SHORT-RUN` | 对 D 的 `reconcileFormalCases` 提供完整同序实测行 | 少一行，其余行均通过，函数返回拒绝并点名缺项。保留真实函数输入、返回和调用者退出。 |
| 09 `EXTRA-RUN` | 同一函数接收恰好匹配的行 | 增加一条实际通过但未批准的行，函数拒绝并点名额外项。另测等长但重排或身份错挂。 |
| 10 `ENV-FAIL` | 同一净化环境依次出现 `pre`、第一步、`before:second`、第二步 | 分别去掉环境块、使 `pre` 断言失败、第一步后改变夹具身份。依次核对预检 exit 2、运行 exit 1、运行 exit 1。按失败阶段检查已执行及 skipped 的准确范围。 |
| 11 `TIMEOUT` | 步骤在时限内正常返回，下一步可启动 | 令同一步超时。内层 exit 1，保留信号或 `exitCode=null`，后续 skipped，无成功凭据。 |
| 12 `CREDENTIAL-EXISTS` | 目标目录不存在，同一准备过程可生成有效夹具凭据 | 在尚未入索引的 runId 目标预置同名文件，保存原字节。尝试签发应 exit 2，原件不变，无新成功索引行。 |
| 13 `TAMPERED-REPORT` | 成功样本连续两次 verify 0 | 只改归档报告的 `stdoutTail`，保留绿色本地 latest。verify 1，点名 `reportSha256`。 |
| 14 `TAMPERED-CREDENTIAL` | 完整凭据的原始字节与索引一致 | 只改凭据中一项 `actualExit`。verify 1，定位凭据摘要或具体 case，记录实际诊断。 |
| 15 `TAMPERED-APPROVAL` | 归档审批逐字节等于夹具审批原件 | 只改归档审批字节。verify 1，定位 `approvalSha256` 或相应字段。另留缺原件样本。 |
| 16 `BROKEN-INDEX` | 至少两次成功运行构成完整链，两个成员分别可验 | 从同一原件分别破坏中间链接、修改末行字段并保留旧摘要、移除目标成员、制造重复成员。每例 verify 1，记录行号、链接或 runId。 |

### C1 · 预检先于执行

在每个 C1 配对中预置可识别的旧报告、旧日志及既有档案。保存环境命令和步骤的调用计数、文件名、大小与原字节摘要，比较前后，既能识别新增也能识别覆盖。合法 CONTROL 必须证明哨兵能观察到实际调用。逐项检查审批人、保管人、环境 ID、显式 `FLOW_RUN_ID` 和受保护 `--report` 目标错误。输入拒绝必须同时满足内层 exit 2、目标准确、零副作用。

`PORCELAIN-DRIFT` 在同一真实夹具中先后写入不同内容，保存两次真实 `git status --porcelain` 和两份内容摘要，验证同状态不能代表同字节，两份脏树均遭拒绝。`MID-RUN-DRIFT` 从干净 CONTROL 出发，仅让已经启动的步骤改变批准对象。记录步骤轨迹、签发前二次检查、exit 2、保留的报告和未签发状态。该例已有执行事实，不计入预检零副作用样本。

### C2 · 逐 case 实测

为每个 step 使用可独立观察的进程和哨兵。逐行对照 `runId/stepId/checkId/caseId/expectedExit/actualExit/status`、调用次数与顺序。安排一个打印“全部执行”但没有启动对应步骤的夹具，核对可证明的最小调用单位。`SHORT-RUN` 和 `EXTRA-RUN` 直接验证对账函数；驱动把 `ok=false` 映射成 1 时，必须标明是驱动码。真实运行时的退出 1、停跑及 skipped 由 `WRONG-EXIT` 或环境失败的进程原件证明。

### C3 · 签发、存储失败与只读 verify

在 `$OUT/archive.md` 附一次成功、一次运行中失败和一次存储失败的原件。独立计算审批、配置、获准对象、报告、凭据的原始字节 SHA-256。核对审批副本、普通及归档报告、同次 run log、干净起始 HEAD/worktree、环境、执行席、时间与逐 case 事实。归档根取自现行配置，核对凭据真实路径和目标成员唯一性。

按 D 的 DESIGN 对每行取有序投影 `schemaVersion,runId,issuedAt,credentialSha256,prevHash`，以紧凑 UTF-8 JSON 重算 `entryHash`。从首行 `prevHash=null` 核到末行自身摘要。记录各行摘要及指向方向，并按实算复核 DESIGN 对链方向的文字说明。每次 verify 前后比较命令计数、报告、日志、档案树和索引的字节，成功及失败均应只读。

另对同一 runId 同时提交两个夹具请求，分别保留退出、原件和索引，检查至多一份有效签发。用独立 CONTROL 验证报告、日志、归档或索引追加确实可写，再分别制造必要写入失败。记录实际失败点和 exit 2。索引追加失败时确认没有有效成功行、没有可验收凭据，并保存已生成的中断报告。若测试账户仍能写入标为只读的文件，应按真实写入结果判断故障是否命中。

### C4 · `BUILDER-BOUNDARY` 与 `TRUST-LIMIT`

`WRITABLE-ROOT` 需要真实 builder 与独立见证者配合。lead/ops 核实原执行器、attempt、实际可写根，以及先前存在的 `~/.project-flow/formal-gate/project-flow-618be4ea66ffff2f/approvals` 和同级 `archive`。在获准的真实 `workspace-write` 边界，由 builder 用全新名称作排他无害写探测。仓内正对照应能创建并清理，两个仓外目录各自须得到 `EPERM` 或 `EACCES`。保管人记录同一次探测前后的真实路径、清单和无新增事实。另将已证可写位置作为候选保管位置交核，记录拒用意见。`ENOENT`、`0700`、只读审计席自身的拒写或事后单次空目录快照均不足以证明该项。仓外意外可写时保留事实、停发并交 lead。

`SAME-UID-REWRITE` 单列文档意见，定位 D 的 `docs/DESIGN.md` blob、章节与具体行。逐条核实有归档写权的同 UID 可重写或一致截短整链，本地 verify 只说明可见材料一致；受测进程继承调用者权限；凭据没有远端分支保护或发布授权效力；权限无法核验时应停发。将计划 57 对正式隔离的要求与实际权限探测范围并列，写明仍待正式环境证明的条件。

### C5 · 无 formal 的旧字节及质量

在相同夹具路径、相同配置字节、环境、runId 和初始文件状态下，分别以 A、D 的测试入口采集 human、JSON、dry-run 的 stdout/stderr、真实退出码、落盘报告、run log 与环境轨迹。覆盖正常、步骤失败、`pre` 失败、`before:<stepId>` 漂移和坏配置，分别检查 0/1/2、skipped 位置及预览零写入。

保留两侧原始文件。优先固定动态值，只对确实不同的 runId、时间戳和耗时按字段位置作最小替换，记录每次替换及原因。用 `cmp` 比原始或明确掩码后的字节，保留键序、换行、空值及 stderr。`LEGACY-FIELD` 只在旧报告或预览副本中加入 `formal:null` 或 `formal:false`，同一比较器应由相同返回 0 变为不同返回 1。

在干净 D checkout 中串行实跑，每条单独收集 stdout、stderr、耗时和退出码。测试记录实际 total/pass/fail/cancelled/skipped/todo。保留第一次失败及同条件复跑；依赖或运行条件有变化时逐项说明。

    node --test tests/gate-formal.test.ts
    node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts
    npm run typecheck
    npm run build
    npm test
    npm run docs:check
    npm run check
    git diff --check
    git diff --cached --check
    git diff --check "$A" "$D"
    git -c core.quotepath=false diff --name-status --no-renames "$A" "$D"
    git status --porcelain=v1 --untracked-files=all

**构建命令以 D 的 `package.json` 为准。** D 的根 `package.json` 定义的是 `build`，不存在 `build:web`；本任务统一执行 `npm run build`，保留真实退出码、耗时、stderr 及 `D:package.json` 的 blob。不得使用 `--if-present` 或修改包文件取得绿灯。

按 A 的两套路径规则逐个核对 `A..D` 的增删改，重命名按旧、新两端检查。比对 R 的 `变更文件`、`facts.changedCount` 和 `facts.commands`，将 D 后新增的阶段回执单列。用 `red-before-green.txt` 和测试文件版本核对历史先红与最终专项的不同分母。builder 自报的 23、35 和 1152 均单列为对照值。

## 四、C6 · 对象、执行来源与审计回执

**原件绑定。** 在 `$OUT/provenance.md` 列出 R 的回执 blob、`facts.base/head`、六行 `objectVersion`、R 声明的每个 `evidence.path/blob`、D 证据目录全量清单及 DESIGN blob。对每条路径执行以下读取，记录完整 OID。另对 `samples/`、索引行及 `mapping.md` 的 SHA-256 作独立字节复算。区分 Git blob OID 与协议中的 SHA-256。原夹具仓、配置或批准对象缺失时，列明可复算到哪一层，并用新建的完整夹具重放。

    git rev-parse "$R:$REC"
    git rev-parse "$D:$path"
    git cat-file -t "$D:$path"
    git cat-file blob "$D:$path" | git hash-object --stdin
    git cat-file blob "$D:$path" | shasum -a 256

**实际来源。** 使用真实 `flow runs` 查询及执行端原生记录，核对 builder、审计、见证和换席的全部相关 attempt，包括失败尝试。记录任务、完整 runId/attempt、执行器、真实 principal、席位、实际模型、session、父会话、上下文来源、采集时间及可解引用的 `sourceRef`。DSH 原生会话使用原生记录；不补造 `agent-runs.jsonl` 或 `quota.jsonl`。对身份未知、同上下文、自审、实现者或起草者参与独审分别记录 `unverified` 或已证 `conflict`。别名与预算表不能证明实际执行身份。

每项 builder 检查各交一份可寻址意见，列 `reviewRef/checkId/criterionId/caseId/objectVersion=D`、D 中证据路径及 blob、具体 locator、真实 actor/sourceRef、独立观察、反证和 `confirm/reject/unverified`。独审意见保留实际作者。合同评阅席 `lead` 的确认由 lead 自行完成。

**阶段重放。** 在交付层准备的干净 R 副本、记录清楚的来源环境中执行以下只读核验。R 记载 exit 1、7 errors、1 warning，其中六项为 pending_review，另有 CR-17 来源缺口。保存本次真实 JSON、stderr、耗时及退出，逐条比较；来源环境变化单列解释。

    node src/cli.ts check-return --repo=. --task="$TSK" --receipt="$REC" --base="$A" --json

**审计交件。** `$OUT/` 至少交 `checks.md`、`archive.md`、`boundary.md`、`quality.md`、`provenance.md`，以及它们直接引用的重建驱动、固定输入、原始输出、前后清单和逐项意见。审计席将这些制品交受控交付层，以最后消息输出完整审计回执。交付层按原字节落盘并提交，不改判断。每个证据文件均可按 `V:path` 复算 blob；V 在提交后由 lead 记录，避免让回执引用包含自身的未来提交。

回执路径为 `docs/engineering/tasks/交付-PF-GATE-01B-AUD.md`。前言包含 `title`、`doc_type: delivery_receipt`、`status`、`owner: independent-auditor`、真实 `last_verified` 和 **`verified_against: 4ddff18fb9eda8c7a0c45442a59d9815c789f610`**。正文按任务包 `output_schema.sections` 交齐。`逐条判据结论` 覆盖 C1–C6 和六项检查，`变更文件` 逐一列出 U 后实际交付路径，`未验证` 写明原因、影响和责任人。每条 Finding 含 ID、P0/P1/P2、文件行或命令、事实、影响及复验方法。

## 五、意见判据与 lead 收口

`## Review conclusion` 首行只写以下三者之一，次行给出决定性证据。

| 意见 | 判据 |
|---|---|
| `ACCEPTED` | 六项检查及 C1–C6 的实质要求均有充分独立证据，配对探针命中目标、来源闭合、关键质量命令符合合同、无未解决的阻断缺陷。回执签出后仍须由 lead 完成该回执的机械核验，才可关闭审计包。 |
| `CHANGES_REQUESTED` | 已复现错误行为、越界写集、错误声明、质量命令未满足，或交付材料存在可定位的缺证。逐项给出原件、影响及复验条件。任何后续范围变更另由 lead 留痕。 |
| `BLOCKED` | 缺失固定对象、独立席位、必需权限、真实见证或来源，致使关键问题无法可信裁定。列出已完成的实测、阻塞项、解除条件及负责席位。已有可判定缺陷仍逐项保留。 |

**必须人工复核**：真实 builder 与审计席的独立性、两个仓外目录的独立双端见证、同 UID 及受测进程的权限限制、`build:web` 合同差异、首次失败与复跑差异、任何未闭合来源。真实隔离 DB/Compose、真实 custody 签发、是否启用本仓 `gate.json`、正式审批人/保管人和发布决定另由负责人处理。

**本审计包。** lead 在审计分支记录 V，核对 `D..V` 全部路径仅在本包 `allowed_paths`，`U..V` 仅含授权审计交件，冻结任务包与任务书未被改写；核对干净状态及每份原件的 `V:path`。随后由 **lead** 在 V 上执行并将结果绑定到 V：

    node src/cli.ts check-return --repo=. \
      --task=docs/engineering/tasks/PF-GATE-01B-AUD.task.json \
      --receipt=docs/engineering/tasks/交付-PF-GATE-01B-AUD.md \
      --base="$U" --json

记录命令、实际退出、`summary.errors`、warnings 和原始输出。审计包关闭要求 exit 0、`summary.errors=0`。审计员在签出回执时将这项后置核验标为待 lead 执行；lead 在外部收口记录绑定最终 V，避免为追加成功声明而移动 V。

**builder 包。** lead 独立审核原件、真实席位和所有 attempt。条件齐备后，仅 lead 按正式流程处理信任根、在 R 后仅更新 builder 回执、保留 `facts.base=A` 和 `facts.head=D`，核对 D 后提交链仅含 `$REC`，再用 builder 任务包执行最终 `check-return --base="$A"`。缺证、冲突或否决意见按实际状态保留。审计席不得代 lead 安装正式信任根、签发 builder 回执或运行最终验收。

## Document impact

审计只提交授权路径内的独立原件和回执。DESIGN、builder 任务文件及其证据的差异写入 Findings，由 lead 裁决。

## Experience

本次三源检索无适用候选，OP-006、OP-007 的未选理由见任务包。回执写明采用、未采用及理由、新增。无新增时写“无新增”；有新增时按触发信号、一句话结论、证据、适用范围、失效条件、复核日期六行填写。通用经验另交脱敏的 `docs/engineering/experience/GEN-PF-GATE-01B-AUD.md`，由 lead 复核。
