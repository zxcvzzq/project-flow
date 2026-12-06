# 任务书 · PF-GATE-01B v2 · 正式 gate 凭据

| 项目 | 约定 |
|---|---|
| 起草与审签 | Astra 起草。lead 已审签 setup（2026-12-06）。Astra 不参加本包独审。 |
| 施工与复核 | `builder-dsh` 在专用 worktree 施工。合同 `reviewer=lead`。独立审计另派，审计员向 lead 提交原件和意见。 |
| 路由与预算 | `dsh-deepseek`，仅配额失败时依次转 `codex-sol`、`codebuddy-hy4`。认证或其他失败停在当次。人工估算 360 分钟；本次 dsh 执行器硬超时 60 分钟，超时视为未完成，不自动延长。 |
| 版本 | 起草基线 `7cb971f808f5cbd2a61f136711d313342d576f2a`。任务 `planVersion=2`，凭据格式 `schemaVersion=1`。setup、交付、回执的 SHA 在各自提交后取得。 |
| 交付顺序 | lead 签发 setup `A` → builder 提交实现与证据 `D` → builder 仅提交阶段回执 `R` → 独立审计 → lead 仅更新回执并执行最终 `check-return --base=A`。 |

## 一、开工前核对

lead 从起草基线准备 `/Applications/My_everything/dsh/project-flow-gate01b`，审签 `docs/engineering/tasks/PF-GATE-01B.task.json` 和 `docs/engineering/tasks/任务书-PF-GATE-01B.md`，将两份文件作为一个 setup 提交。向 builder 交付该提交的完整 OID，通过派单环境变量 `PF_SETUP_SHA` 传入，并同时导出 `DEEPSEEK_API_KEY`（只经环境变量，不写入仓）。`delivery.base=HEAD` 指 runner **启动时**解析到的 `A`。开工后不得用移动的 `HEAD` 代替 `A` 核验。

builder 在同一 shell 执行以下命令。路径、setup、父提交或干净状态不符，停在首个不符项并报告 lead。

```sh
set -eu
set -o pipefail
cd /Applications/My_everything/dsh/project-flow-gate01b
test "$(pwd -P)" = /Applications/My_everything/dsh/project-flow-gate01b
test "$(git rev-parse --show-toplevel)" = "$PWD"

PF_TASK=docs/engineering/tasks/PF-GATE-01B.task.json
PF_BOOK=docs/engineering/tasks/任务书-PF-GATE-01B.md
PF_RECEIPT=docs/engineering/tasks/交付-PF-GATE-01B.md
PF_EVIDENCE=docs/engineering/evidence/PF-GATE-01B
A=$(git rev-parse HEAD)
test "$A" = "${PF_SETUP_SHA:?lead must supply the signed setup OID}"
test "$(git rev-parse "$A^")" = 7cb971f808f5cbd2a61f136711d313342d576f2a
test -z "$(git status --porcelain -uall)"
git diff --name-status "$A^" "$A"
git show "$A:$PF_TASK"
git show "$A:$PF_BOOK"
node src/cli.ts auto status --task="$PF_TASK" --json
node src/cli.ts brief --task="$PF_TASK"
node src/cli.ts gate --dry-run --json
```

读任务包 `required_reading` 指定的文件，并核对 `src/core/run-log.ts` 的 `createRunId`、`detectActor` 与 `RUN_LOG_RELATIVE`。本仓 `gate.json` 只有 `check`、`doc-check` 两步。上述 dry-run 是预览。正式验收样本使用独立夹具目标，切勿直接在本仓启用正式块。

**解析器版本说明。** 原 PF-CHECK-01 任务书中的“当前 parser 在 C1 实现前忽略 `check_contract`”指 **PF-CHECK-01 的 C1**。在本包基线 `7cb971f`，`parseTaskPackageJson` 已调用 `parseCheckContract`，`check-return` 已从 setup 核对合同。本包 C1 实现前，现有 **gate 配置**解析器只返回 `steps` 和可选 `environment`，会忽略未知的 `formal` 块；它不消费任务包的 `check_contract`。两份合同分别用于验收本包和批准一次 gate 运行。冻结决定 §0.2 允许省略 `dispatch_contract`；本包没有封本生成器，不填 `sealSha256` 或 `probeId`。

## 二、写集与运行边界

| 可提交的路径 | 用途 |
|---|---|
| `src/cli.ts` | `gate` 参数、帮助、输出和退出码 |
| `src/commands/gate.ts` | 预检、现有执行循环、排他归档、只读核验 |
| `src/core/gate.ts` | 正式配置、报告类型、对账和摘要规则 |
| `src/core/environment.ts` | 仅在复用 01A 事实确需调整类型时修改 |
| `tests/gate-formal.test.ts`、`tests/fixtures/gate-formal/**` | 专属测试、隔离 Git 目标、子进程和副作用哨兵 |
| `docs/DESIGN.md` | gate 章节的 CLI、格式、失败和信任边界 |
| `docs/engineering/evidence/PF-GATE-01B/**` | 本包新增的样本、观察、边界和回归记录 |
| `docs/engineering/tasks/交付-PF-GATE-01B.md` | 本包回执 |
| `docs/engineering/experience/GEN-PF-GATE-01B.md` | 实际产生的脱敏通用经验提案 |

禁止修改 `gate.json`、`package.json`、`package-lock.json`、`models.json`、`models.example.json`、`.flow.json`、本包 task JSON 和任务书。`docs/engineering/plans/**`、`docs/engineering/review/**`、`docs/engineering/ledger/**`、`docs/kit/**`、已有测试和旧证据均只读。`docs/engineering/evidence/*` 保护该目录的直接文件，包括最新报告、索引和台账。本包只允许向自己的新子目录提交证据。完整的机器禁写清单以签发对象为准，可逐行打印：

```sh
git show "$A:$PF_TASK" | node --input-type=module -e \
  'import fs from "node:fs"; console.log(JSON.parse(fs.readFileSync(0,"utf8")).forbidden_paths.join("\n"))'
```

builder 以 `workspace-write` 运行，不能在仓外创建审批或凭据。开发测试可在本 worktree 的忽略目录 `.scratch/` 内创建一个**嵌套测试 Git 仓**和一个与它同级的夹具归档目录。对被测 CLI，夹具归档位于测试仓外；对 builder，所有夹具均在工作区内。它可以验证文件协议。真实沙箱边界另按 C4 取证。不要打开真实业务库、启动或修复 Compose、改 KIE、push 或发布。

## 三、正式运行合同

### C1 · 获准对象和零副作用预检

在现有入口实现 `flow gate --formal --approval=<path>`。保留 `--dir`、`--config` 及 `--json`。命令行必须明确选择签发模式。`--approval` 单独出现、`--formal` 缺审批、签发与 `--verify` 混用，均为用法错误。预览永远不执行、不写入。禁止通过 `--report` 把可覆盖的普通报告指向审批、索引、凭据或受保护输入。

`gate.json` 的可选 `formal` 块只有以下必填字段：

| 字段 | 冻结语义 |
|---|---|
| `schemaVersion` | 整数 `1` |
| `approvalPath`、`archiveDir` | 仓外绝对路径。分别指向审批普通文件、保管人预置的归档目录。按真实路径核对配置、CLI 和实际落点；符号链接不能把落点引回仓内。 |
| `approver`、`custodian` | 非空席位，与审批原件一致。字符串承担关联作用，写权由执行环境取证。 |
| `cases` | 非空数组。每行恰含 `stepId/checkId/caseId/expectedExit`，退出码为 0–255 的整数。按配置步骤顺序，每个唯一 `stepId` 恰有一行，`(checkId,caseId)` 唯一。缺行、多行、重复、悬空或空 ID 均拒绝。 |

本稿采用最小的单次审批 JSON。lead 签发 setup 后按此格式实施：`schemaVersion:1`、一次性 `runId`、`approver`、`custodian`、`executor`、`environmentId`、完整 Git `head`、`configHash`、同序 `cases`、`objects`。`objects[]` 每项含仓库相对普通文件 `path` 和原始字节 `sha256`，列明该次批准的检查脚本、夹具或间接命令入口。配置字节由 `configHash` 单独覆盖。保管人从批准版本和文件生成原件；审批摘要来自**所读审批文件的完整字节**，不在文件中嵌入自身摘要。

在执行任何环境命令前，先核对审批真实路径、字段、配置原始字节、完整 HEAD、已知且干净的工作树、每个批准文件的当前字节及其在批准提交上的内容、环境 ID、席位和同序 case。显式传入的 `FLOW_RUN_ID` 须与本次审批一致；未传时沿用审批中由既有 runId 机制分配的 ID。把 runId 当作不透明标识，拒绝会引起路径穿越的值。检查该 ID 是否已被使用。失败返回 `2`，点名字段、路径或 ID。预置旧报告和日志的字节、归档目录清单、环境检查及项目步骤调用数均须保持原值。

`worktreeHash` 继续记录既有 porcelain 快照。Git 读取失败、`head=null`、未知 hash、脏状态或获准对象摘要不符都不能正式开跑。签发前再核对本次批准的 HEAD、配置和对象字节，防止把运行中的漂移登记为原对象。

### C2 · 逐步实测

沿用 `executeGateWithEnvironment` 的语义：同一净化环境执行 `pre` 和项目步骤；启用复查时，仅在每个**后续**步骤前执行 `before:<stepId>`。缺失或非法 `environment` 属预检错误，退出 `2`。实际环境断言失败退出 `1`，保留断言阶段、实际输出和受影响步骤的 `skipped`。

每个批准的 case 对应一个能被 gate 直接观察的进程调用。从现有 `executeStep` 的实际结果取得 `steps[].id/status/exitCode`，附上 `checkId/caseId/expectedExit`。进程正常退出且实际码等于预期码才算该 case 通过，也适用于预期非零。超时、信号、启动错误或 `exitCode=null` 均失败。首个失败停止后续步骤。

签发前对**预期项和实测项双向对账**：身份、次序、次数、状态、退出码逐项相符。报告保留每个配置步骤及实际执行、失败或跳过的证据。不得用子进程打印的“已执行清单”、父套件 exit 0、旧报告或 builder 回执补行。若要声称运行了某个套件子项，就把它作为有明确选择器的独立 gate 步骤；一个不透明套件只能证明该套件进程被调用。

### C3 · 排他签发与只读核验

复用 `GateReport` 的 `runId/head/worktreeHash/worktreeDirty/configHash/ranAt/steps/environment`，同次运行使用现有 run log。凭据绑定审批和配置 SHA-256、干净 HEAD、`worktreeHash`、`worktreeDirty=false`、runId、实测 cases、归档报告 SHA-256、executor、environmentId、时间。保留审批人和保管人的可追溯引用。

按 `archiveDir/<runId>/` 保存本次审批字节副本、`report.json` 和排他创建的 `credential.json`。在 `archiveDir/index.jsonl` 追加索引行。凭据文件的 SHA-256 存入索引，避免自哈希。索引行至少含 `runId/credentialSha256/prevHash/entryHash`；首条 `prevHash=null`，后续指向上一条 `entryHash`。`entryHash` 对其余字段按固定键序、UTF-8、无多余空白的 JSON 求 SHA-256。将精确投影、字节编码、报告与凭据的序列化写入 DESIGN。哈希输出使用完整小写十六进制。

排他创建和索引追加要覆盖碰撞、重试、并发及中途失败。检查现有链后串行追加，不覆盖已有文件、不改写旧行。报告原件先定稿再取摘要，避免将“已签发”写回被哈希报告造成循环。已有报告、日志、归档任一必要写入失败，退出 `2`；未完成制品不能通过 verify。索引追加失败时，清理本次未发布的凭据或保持明确不可验收的中断状态。只有凭据和有效索引均落盘后，才向调用者返回已签发路径。保留中途失败的运行报告和实测退出码。

`flow gate --verify=<credential.json>` 只读。以指定项目和现行配置确定预期归档根，核对凭据真实落点，不能让待验凭据自行指定一套可信索引。重算凭据字节摘要、审批和报告摘要、现行配置摘要、HEAD 与批准对象，核对 `environmentId`、executor、runId、时间、干净状态及逐项实测结果。自首行重算整条索引，核对链接、当前末行自身哈希和目标凭据的唯一成员关系。匹配返回 `0`；缺原件或任一不匹配返回 `1`，诊断点名对象。不生成报告、不追加日志、不修档、不运行环境或项目命令。保留旧运行可追溯性；同一原件重复核验可成功，拿旧 runId 发起新签发必须拒绝。

## 四、验收表

| 条款 | 检查及证据模式 | 接收条件 |
|---|---|---|
| C1 | `APPROVAL-BINDING` · automated | 干净正例可启动。审批、输入或批准对象错误在首个环境命令前 exit 2，副作用清单和字节均不变。 |
| C2 | `CASE-EXECUTION` · automated | 每个 case 可追到同一 runId 的实际进程退出和报告行。预期非零有正例；环境失败、漏跑、多跑、错码均无完整凭据。 |
| C3 | `ARCHIVE-VERIFY` · automated | 有一份成功且可只读复验的完整夹具样本，以及一份中途失败原始记录。重放、篡改、覆盖、写失败和断链均在指定位置被拒。 |
| C4 | `BUILDER-BOUNDARY` · manual；`TRUST-LIMIT` · document | 独立复核能查到真实执行器、获准目录、拒写记录和仓内对照；能定位 `docs/DESIGN.md` 的具体 blob、章节及所述限制。 |
| C5 | `LEGACY-REGRESSION` · document | 基线和交付在相同输入下的旧行为及字节对照成立，旧测试原样通过。全量命令有实际退出码、测试计数与差异范围。 |

### 必跑负例及拒绝位置

每例从能通过的控制样本派生。记录内层 CLI 或对账函数的真实输入和结果、外层测试结果、触发拒绝的字段或阶段，以及失败前后的制品。仅看到非零退出不足以判定命中预期。

| 用例 | 构造 | 拒绝位置和必须观察到的结果 |
|---|---|---|
| `SHORT-CASES` | 两步只声明一个 case，保留可返回 0 的总命令 | **C1 配置覆盖预检** exit 2，点名缺失 step；环境哨兵、步骤哨兵、报告、日志、索引均不变。另测重复和多余声明。 |
| `SHORT-RUN`、`EXTRA-RUN` | 保持批准清单完整，分别向签发使用的同一对账函数提供少一项、多一项的执行结果；已有行全部 exit 0 | **C2 签发前对账**拒绝并定位缺项或额外项，运行失败语义为 exit 1。另用真实三步 CLI 中途失败覆盖 skipped。函数注入与 CLI 实测分开标注。 |
| `WRONG-EXIT` | 三步中第二步批准 `1`、实际 `0`；配对正例让第二步如期退出 `1` | **C2 步骤比较**负例 exit 1，第二步 failed、保留实测 `0`，第三步 skipped，无凭据。正例继续下一步。 |
| `STALE-RUN` | 使用已签发 runId 重启；另用旧报告冒充新 runId 的观察 | **C1 重放预检**对已用 ID 返回 2，零执行；**C3 verify** 对拼接原件返回 1，点名 runId 或相应摘要。 |
| `HEAD-MISMATCH`、`CONFIG-MISMATCH` | 只换成另一干净提交；另例只改专用配置原始字节，保留旧审批 | **C1 审批绑定**分别点名 `head`、`configHash`，exit 2，零执行与报告副作用。签发后改变当前对象再 verify，exit 1。 |
| `IN-REPO-APPROVAL`、`WRITABLE-ROOT` | 把审批放在目标仓内或通过链接指回仓内；另提交一个实际 builder 可写的候选保管位置 | **C1 真实路径预检**对仓内路径 exit 2；**C4 正式授权前的权限核对**淘汰可写位置并停发。后者使用实际 builder 身份取证。 |
| `ENV-FAIL` | 移除 `environment`；另令 `pre` 断言失败，或在第一步和第二步之间更换夹具身份 | **C1 预检**缺块 exit 2；**01A 的 `pre` 或 `before:<stepId>`** 实测失败 exit 1。失败阶段后无步骤哨兵、无凭据。 |
| `TAMPERED-REPORT` | 改归档报告 `stdoutTail`；另留一份伪造的绿色 `gate-latest.json` | **C3 verify 的 `reportSha256`** 返回 1。可覆盖的本地 latest 报告不能补足或替代归档原件。 |
| `CREDENTIAL-EXISTS` | 在全新且未入索引的 runId 目标预置同名凭据，记录其字节，再尝试签发 | **C3 排他建档** exit 2，原字节不变，无新成功索引行。另使索引追加失败，验证无可用成功凭据。 |
| `BROKEN-INDEX` | 构造两次成功运行后，分别改中间链接、改最后一行字段但保留旧 `entryHash`、删掉待验凭据所在行 | **C3 verify 整链及唯一成员校验** exit 1，点名对应行、链接、末行摘要或缺失 runId。 |
| `PORCELAIN-DRIFT` | 同一受保护文件先写内容甲，再写内容乙，证明两次 porcelain 文本及其 hash 相同；另对干净 HEAD 提交旧的受保护文件摘要 | **C1 干净状态检查**拒绝两份脏树；**C1 批准对象摘要检查**在干净对照中定位错文件并 exit 2。保留两个文件内容摘要。 |
| `TAMPERED-CREDENTIAL`、`TAMPERED-APPROVAL` | 分别只改凭据中的 case 实测码、归档审批字节，保留其他原件 | **C3 verify** 对前者在凭据摘要或 case 核对处、后者在审批摘要处 exit 1。每次 verify 后目录清单及文件字节不变。 |
| `LEGACY-FIELD` | 对无 formal 块的基线/交付报告和 dry-run 输出作字节比较，包括键序、空值和换行 | **C5 兼容性比较**捕获任何新增 `formal` 字段或其他固定字节变化。只允许单列解释的运行 ID、时钟、耗时和临时路径差异。 |

## 五、权限证据与负责人默认值

计划 57 §7 的五项默认值均为 `blocking=false`，允许按本书开发和验证夹具。审批人默认 lead，正式发布由负责人签。保管人默认独立 ops；缺席时 lead 代管，记录角色合并。默认位置为仓外 `~/.project-flow/formal-gate/<project-id>/`，目录权限 `0700`。可信环境默认本机 macOS、干净 worktree 和已授权的隔离 DB/Compose。本仓 `gate.json` 保持关闭。默认值不构成一次真实运行的审批。

lead 已预置仓外 `~/.project-flow/formal-gate/project-flow-618be4ea66ffff2f/approvals` 和 `.../archive`（0700，均为空）。C4 使用这两个**无业务数据、此前存在**的目录。记录真实路径、沙箱的实际可写根、执行器和 attempt。在原 builder 沙箱中，用全新名称排他创建无害哨兵：仓内正对照应成功，两个仓外目标应获得权限拒绝。记录错误码，由保管人核查目标处无新增。缺目录导致的 `ENOENT` 不能证明拒写。若意外可写，保存事实，暂停使用该位置。若无真实执行条件，在 `boundary.md` 写明缺口，检查行保留 `unverified`。

**v1 只提供 tamper-evident 的一致性证据。同 UID 若具有归档写权，可以重写归档及整条索引。** 整链连同历史一起重建或一致截短，可能无法仅靠剩余本地材料发现。C4 的权限结论仅覆盖实测的 workspace-write builder 和指定位置。它不能证明受测进程无法写入，也不提供 tamper-proof、远端分支保护或发布授权。`docs/DESIGN.md` 必须写明这些限制。权限或归档失效时停发正式凭据，保留原件；普通 gate 仍可用于本地预跑。

## 六、验证命令与证据

先写能在基线上失败的专属测试，保存失败断言、外层退出码及具体未满足的行为，再改实现并重跑同一选择器。为开发测试将临时目录留在工作区；不在实际仓外审批区制造成功材料。

```sh
mkdir -p .scratch/gate01b
PF_TMP=$(mktemp -d "$PWD/.scratch/gate01b/test.XXXXXX")
(
  export TMPDIR="$PF_TMP"
  export FLOW_HOME="$PF_TMP/flow-home"
  mkdir -p "$FLOW_HOME"
  node --test tests/gate-formal.test.ts
  node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts
  npm run check
  npm run docs:check
)
git diff --check
git diff --cached --check
git diff --check "$A"
```

专属测试必须通过真实 CLI 走一遍成功签发、只读核验及中途失败。在测试代码中以实际夹具路径填入下列参数；`PF_TARGET` 是已提交的干净夹具仓，`PF_CONFIG` 是该夹具的专用配置，`PF_APPROVAL` 是夹具保管目录内的输入。`PF_CREDENTIAL` 从本次成功签发结果取得。每次调用分别捕获 stdout、stderr 和退出码。

```sh
node src/cli.ts gate --dir="$PF_TARGET" --config="$PF_CONFIG" --dry-run --json
node src/cli.ts gate --dir="$PF_TARGET" --config="$PF_CONFIG" --formal --approval="$PF_APPROVAL" --json
node src/cli.ts gate --dir="$PF_TARGET" --config="$PF_CONFIG" --verify="$PF_CREDENTIAL" --json
```

提交证据时遵守以下口径：

- `observations.json` 遵守冻结格式 `{"schemaVersion":1,"observations":[...]}`。每个自动检查至少含 `CONTROL` 和该检查的合同反例。每行提供 `checkId/caseId/command/selector/state/expectedExit/actualExit/observed`。`CONTROL` 的预期及实际退出均为 0。负例写内层命令的真实退出码，不能用外层测试套件的 0 代填。
- 在本包证据目录保存脱敏的成功和中途失败样本，附对照表，使每个 `criterionId` 可沿 `checkId → caseId → stepId/runId → 原件及摘要` 定位。人工和文档检查定位到权限记录或 DESIGN 段落。夹具成功样本清楚标作夹具。
- `boundary.md` 记录实际权限对照及样本限制。`regression.md` 记录定向和全量命令、实际测试数、01A 的 `pre/before` 顺序、无 formal 的字节对照、使用的动态字段处理方法及差异范围。不要重序列化整份 JSON 后再声称字节相同。用相同可控输入，比对原始文本，仅替换已列明的动态值。
- `npm run check` 包含 typecheck 和全量测试。保留实际的 exit、passed、failed；未运行的分量逐项记入 `未验证`。旧裁决的测试计数不挪作本包计数。

## 七、两阶段回执和最终签字

**阶段一由 builder 提交。** 质量检查通过后，提交实现、专属测试、`docs/DESIGN.md`、本包证据及实际产生的经验提案，取得 `D`。再单独提交阶段回执，取得 `R`。不要将回执写进声明它自身 SHA 的实现提交。

```sh
D=$(git rev-parse HEAD)
git diff --name-status "$A" "$D"
git diff --check "$A" "$D"
git rev-parse "$D:$PF_EVIDENCE/observations.json"
git rev-parse "$D:$PF_EVIDENCE/boundary.md"
git rev-parse "$D:$PF_EVIDENCE/regression.md"
git rev-parse "$D:docs/DESIGN.md"
```

回执前言写 `status: READY_FOR_REVIEW`、`owner: builder-dsh`、`doc_type: delivery_receipt`，填实际 `last_verified` 与 `verified_against=D`。按任务包 `output_schema.sections` 交齐各节。`变更文件` 用反引号逐个列实际仓库相对路径，含回执自身和 `docs/DESIGN.md`。`验证证据` 写先红后绿的命令、退出码和关键输出。`自决记录` 每行一个决定、理由和影响；需负责人判断之处进入 `需要人工复核` 或 `需要决定`，空项写“无”。

唯一的 `## 交付事实` 放一个闭合 JSON 块，记录完整 `base=A`、`head=D`、排除回执自身的 `changedCount`、真实 `commands[]` 和 `evidence[]`。每份正式证据显式列 `path` 及 `git rev-parse "$D:$path"` 得到的完整 blob。唯一的 `## 检查结果` JSON 写 `schemaVersion=1`、`taskId=PF-GATE-01B`、`planVersion=2`、`objectVersion=D`，按合同顺序列六行。尚待独立确认的行写 `state=pending_review`、`outcome=unverified` 和具体 `reason`。`delivery.checkReturn=false` 允许此时交件。

**阶段二由 lead 收口。** 独立审计在另一会话或副本对同一 `D` 取证，给出逐项原件、定位、反证及意见。lead 核对实际执行者、所有相关 attempt、来源及独立性，按冻结规则完成合同 `lead` 席的逐项确认。保留外部审计员的真实身份和席位。评阅来源或写权实测不足，相关行保留 `unverified`；观察到冲突则记 `conflict`。需改代码或仓内证据时，先形成新 `D` 并重新取证。

证据齐全后，lead **仅改本包回执**，填入每项真实的 `executedBy/reviewRef/evidencePath`，保留 `facts.base=A`、`facts.head=D` 和原回执 owner。独立来源原件与闭合清单按 PF-CHECK-01 既有方式保管。最终在干净工作树和真实来源环境执行，不沿用测试的临时 `FLOW_HOME`：

```sh
test -z "$(git status --porcelain -uall)"
test "$(git log --format= --name-only "$D..HEAD" | sed '/^$/d' | sort -u)" = "$PF_RECEIPT"
git diff --check "$A" HEAD
git rev-parse "HEAD:$PF_RECEIPT"
node src/cli.ts check-return --repo=. --task="$PF_TASK" \
  --receipt="$PF_RECEIPT" --base="$A" --json
```

收口条件为最终 exit 0、`summary.errors=0`、来源闭合、六项 `executed/pass/independent`，并由 lead 对独审意见作出裁决。阶段回执、夹具凭据和实际发布决定分别留存。

## 八、经验

三源检索只返回 `OP-007`，其适用场景为 Vite HMR 与浏览器 profile，本包未注入候选。回执 `## 经验系统交付检查` 写采用、未采用及理由、新增。新发现按触发信号、一句话结论、证据、适用范围、失效条件、复核日期六字段逐行以 `- 字段：值` 填写。无新增写“无新增”。通用提案仅写本包专属 GEN 文件，脱敏重写；台账收录和晋级由 lead 后续复核。