# 任务书 · PF-CHECK-01-AUD 独立审计

| 项目 | 约定 |
|---|---|
| 任务包 / 任务书 | `docs/engineering/tasks/PF-CHECK-01-AUD.task.json` / `docs/engineering/tasks/任务书-PF-CHECK-01-AUD.md` |
| 起草 / 审核签发 | Astra 起草；lead 审核、签发并负责最终收口 |
| 执行 | `auditor`，`read_only=true`，风险与复核均为 L3。主席 `dsh-audit`，候补依次为 `grok-47-ro`、`gpt-astra-ro`。回执 owner 填实际审计席，保留每次换席来源 |
| 时限 | 240 分钟，延长额度 120 分钟。到点记录已取证项、缺失原件与剩余工作，保留九项完整分母 |
| 审计交付 | 独立审计分支提交证据与回执；`requireCommit=true`，`checkReturn=true`，`base=HEAD` |
| 执行边界 | **不得运行 flow gate。不得改产品代码。临时目录用后清理。不得把阶段 finder 当最终结论。** |

## 一、先固定四个版本

从 PF 原 clone 读取以下值。S 是获准合同，D 是唯一被审交付，R 是阶段回执，H 是起草基线。审计包签发后的 setup SHA 另记为 A；在审计执行开始时用 `git rev-parse HEAD` 固定 A，供本审计包自己的 `check-return` 使用。

    PF=/Applications/My_everything/dsh/project-flow-check01-aud
    S=5c7d3127f288110f6073771117db932a000651d9
    D=907f9ec29892046ba874f83509ac45f09a16aae2
    R=90e2a18eb84a80e2a882cc9581668cdbfd9c4bdb
    H=4048571b80d30954b958f30d81fffb0fca79b271
    PKG=docs/engineering/tasks/PF-CHECK-01.task.json
    REC=docs/engineering/tasks/交付-PF-CHECK-01.md
    AUD=docs/engineering/evidence/PF-CHECK-01-AUD
    git -C "$PF" merge-base --is-ancestor "$S" "$D"
    git -C "$PF" merge-base --is-ancestor "$D" "$R"
    git -C "$PF" show "$S:$PKG"
    git -C "$PF" show "$R:$REC"
    git -C "$PF" -c core.quotepath=false diff --name-status "$S" "$D"
    git -C "$PF" -c core.quotepath=false diff --name-status "$D" "$R"
    git -C "$PF" -c core.quotepath=false diff --name-status "$R" "$H"

R 的状态为 `READY_FOR_REVIEW`。交接中“16 errors”的分项包含一条 warning；R 回执声称 `summary.errors=15`、`warnings=1`。在原 clone 的 R 版关联 worktree，使用真实 runner 来源，执行下面的命令。由交付层准备 worktree，审计席只读。保存原始 JSON、stderr、退出码、`checkCoverage.binding` 和 `attemptsConsidered`。逐条区分九项 `pending_review`、六次实现尝试相关的来源诊断及回执自列的 CR-12 warning。以实测严重度和数量填表。来源清单或台账快照已变化时，记录变化。另列 H 相对 R 的任务书 owner 变更及对 FACT-03 的影响。

    node src/cli.ts check-return --repo=. --task="$PKG" --receipt="$REC" --base="$S" --json

**当前阶段仍不能通过 PF-CHECK-01 的最终 check-return。** 此次重放回答阶段核验看到了什么。下列九项另做独立实验。

## 二、建立独立复跑环境

用临时本地 clone 保留 Git 对象和历史，使依赖 Git 的测试看到真正的 checkout。在以下命令中使用 Bash。`OUT` 放在测试 checkout 之外。交付层先留存审计产物，再清理本次创建的临时目录。

    T=$(mktemp -d)
    OUT="$T/audit-evidence"
    mkdir -p "$OUT/raw" "$OUT/fixtures" "$T/probe-home"
    git clone --quiet --no-hardlinks --no-checkout "$PF" "$T/delivery"
    git -C "$T/delivery" checkout --quiet --detach "$D"
    git clone --quiet --no-hardlinks --no-checkout "$PF" "$T/setup"
    git -C "$T/setup" checkout --quiet --detach "$S"
    test "$(git -C "$T/delivery" rev-parse HEAD)" = "$D"
    test -z "$(git -C "$T/delivery" status --porcelain=v1 --untracked-files=all)"
    CLI="$T/delivery/src/cli.ts"

从 D 的 lockfile 准备依赖，优先使用可用的本地缓存，例如在 `"$T/delivery"` 执行 `npm ci --offline`。记录 Node、npm、Git 版本和依赖准备结果。证据中保留实际使用的命令。合成探针使用独立的临时 `FLOW_HOME`、本地哨兵执行器和临时 Git 身份；真实来源对账在原 clone 的真实 `FLOW_HOME` 下进行。

审计席自己编写重建脚本，随 `$AUD/fixtures/` 提交脚本、固定输入及重放说明。每个负例从能通过的同一 CONTROL 起步，只变更所测试的条件。`$AUD/checks.md` 按下表九行索引到原始输出。每次执行记录输入版本、改动、命令、selector、内外层预期及实际退出、目标规则、checkId/caseId、stdout/stderr 定位。前置错误遮住目标分支时，该分支仍为未验证。

## 三、逐项复核清单

| 条款 / 检查 | CONTROL | 独立反例与判据 |
|---|---|---|
| C1 `INPUT-GUARD` | 合法合同经共享 parser 解析，brief 按 S 的顺序列出九项；合法本地执行对照能触发哨兵，managed 对照能形成接受事件 | `BAD-MODE`。把同一合法包第一项 `evidenceMode` 改为 `auto`。直接调用 `parseTaskPackageJson` 核对字段异常，再经 brief、dispatch、普通 run、`run --managed`、check-return 核对退出 2 和 `evidenceMode`。保存无 prompt、无 `--out` 新建或覆盖、无哨兵、无 agent-runs/quota 增量、无 `job_submitted`/`plan_frozen` 的前后快照 |
| C1 `LEGACY-BYTES` | 在同一夹具路径、同一 cwd、同一角色卡及环境下切换 S、D 的 CLI。分别使用无 `check_contract` 的历史包、仅带有效 `dispatch_contract` 的历史包。对 brief、dispatch 和 check-return 的确定性 stdout、stderr、退出码作原始字节比较，覆盖已有诊断顺序 | `LEGACY-EXTRA-FIELD`。仅向旧报告副本加入 `checkCoverage:{}`，用相同比较器确认 `cmp` 从 0 变为 1。保留两侧字节文件；不删字段、不排序 JSON、不用 key 集断言代替字节比较 |
| C2 `RESULT-MAP` | setup 固定合同，已提交回执的事实节和结果节各唯一，九个 ID 各归属正确条款、计划及对象 | `WRONG-CRITERION`。保持行数和所有 ID，只把一行挂到另一个合法条款，要求退出 1、CR-14 点名该项。分开测少行、重复行、未知行、重复节及旧计划/对象/已封版本重放。删除工作树合同及结果节不能绕过 S |
| C3 `OBJECT-EVIDENCE` | 一条款含两项，同一证据文件内各有自己的 `(checkId, CONTROL)`；关键自动项另有合同具名反例。允许内层拒绝码与该观察的 `expectedExit` 一致 | `MISSING-NEGATIVE`。替换关键反例 caseId，重新提交证据并绑定真实新 blob，要求退出 1、CR-15 点名缺项。另做 blob 单独错配，要求退出 1、FACT-05。验证未跟踪文件、符号链接、越界路径、别项观察和成功父套件均不能填补本项 |
| C3 `REVIEW-RECORD` | 自动、人工、文档三种模式各有独立原件，可解引用到正确对象、证据 blob、子项或段落、观察人及反证 | `REVIEW-REJECTS`。在文档和 blob 均正确时，让独审原件记录观察到合同反证并给出 `reject`，回执行仍写 `pass`，要求退出 1、CR-16。分别测缺原件、空定位、人工项只有 builder 自述 |
| C3 `ATTEMPT-SCOPE` | 完整列出失败、重试、成功及独审席位，能证明独立者输出 `independent`；DSH 原生会话能够通过真实来源关联 | `FAILED-ANCESTOR`。使换任务 ID 的 reviewer 间接继承第一次失败 builder 的上下文，要求退出 1、CR-17、`conflict`，输出可追到失败尝试和继承链。另测漏重试、同键矛盾、断链、只有别名、同模型缺盲包，核对 `unverified` 及逐项原因 |
| C4 `MATRIX-CALIBRATION` | 逐个重建冻结 B/G 场景；矩阵每行可追到输入、真实内层输出与规则。用原 scorer 复算 PF-EFF-07 六例 | `FALSE-GREEN`。在 B07 矩阵副本中仅保留外层绿，移除内层具名输入、拒绝码和 CR-15 定位。独审应指出具体缺证并撤销该行确认；记录实际文档判断 |
| C5 `RECEIPT-CHAIN` | 同一临时仓库中，针对同一交付对象补齐真实可读的夹具原件，后续提交只改回执，所有行可独立核对 | `PENDING-ONLY`。执行第四节的完整 `1 → 0 → 1` 演练；额外保留只把回执行改成 `pass`、仍缺有效独审时的拒绝结果 |
| C6 `QUALITY-SCOPE` | 从 D 独立运行质量命令，以 S..D 的 Git 文件清单逐项核对真实计数、授权写集和 DESIGN 段落 | `OMITTED-PATH`。从声明清单副本删去一个真实路径，再与完整 Git 清单比较；审计结果须点名所漏文件。另以实测计数检查 `quality.md` 及 R 的每一条质量声明 |

**C1 入口命令。** 在审计自行创建的临时 Git 仓库中，将合法 CONTROL 提交为 setup；对坏包入口另建包含该坏包的基线，避免因“未提供 setup”或 setup 不一致提前退出。使用本地 `models.json` 的 `probe` profile；其执行器只在本夹具写 `executor-started`。每个入口单独保存退出码。已有输出文件和已有台账再测一次，比较运行前后摘要。

    node "$CLI" brief --task=bad.task.json
    node "$CLI" dispatch --task=bad.task.json --executor=codex --out="$T/prompt.md"
    node "$CLI" run --dir=. --task=bad.task.json --models=models.json --profile=probe
    node "$CLI" run --managed --dir=. --task=bad.task.json --ledger-root="$T/managed" --json
    node "$CLI" check-return --repo=. --task=bad.task.json --receipt=receipt.md --base="$(git rev-parse HEAD)" --json

**C3 证据绑定。** 从 `git show "$R:$REC"` 的 `facts.evidence[]` 读取每个 `path/blob`。对每条执行 `git -C "$PF" ls-tree "$D" -- "$p"` 和 `git -C "$PF" rev-parse "$D:$p"`，核对普通文件模式、完整 Git blob OID 及逐行 `evidencePath`。再以 `git -C "$PF" show "$D:$p"` 读取证据字节，按 `(checkId,caseId)` 定位 `command/selector/state/expectedExit/actualExit/observed`。R 的 pending 行若没有 `evidencePath`，在审计对照表中注明，另列可供 lead 核实的实际证据路径。逐项检查 `facts.commands` 对同一命令的退出码有无矛盾；分别保存父套件和内层 CLI 的原始输出。

**C4 矩阵。** 以冻结设计逐行拆分 B01–B16、G01–G06，同一编号中的每个变体单列。对照 D 的 `matrix.md`，记录规则实测位置及实现边界，区分 CLI 观察、纯函数断言与文档判断。复核 B08 的两种拒绝、B11/B12 的冲突与 B13 的来源不足、B15 的 setup 输入错误与 FACT-02。G01–G06 各留独立对照。用 `node tests/fixtures/pf-eff-calibration/score.mjs --findings="$PF_CAL_FINDINGS" --pretty` 运行 D 的原 scorer，其中 `PF_CAL_FINDINGS` 指向实际判断文件。保存六例输入、逐例结果、TP/FN/TN/FP 原数、误判 ID 和退出码。历史重放单列。若作盲审，由 lead 向未接触答案的席位发去标签、乱序材料，先固定六项判断再评分；保留发放证据，已看过答案的复算如实标为非盲。

## 四、C5 与 C6 的独立实跑

**C5。** 在 `"$T/chain"` 新建 Git 仓库，使用 D 的 `"$CLI"` 和隔离的 `FLOW_HOME`。建立包含合同的夹具 setup，保存 `CHAIN_S=$(git rev-parse HEAD)`；提交实现与观察得到夹具交付对象，再提交 pending 回执。夹具统一使用 `task.json` 和 `receipt.md`。以下三步使用完全相同的命令，每步保存 HEAD、相对夹具交付对象的文件清单、覆盖明细及原始输出。

    node "$CLI" check-return --repo=. --task=task.json --receipt=receipt.md --base="$CHAIN_S" --json

1. 已提交 `pending_review/unverified`，尚缺独审。预期退出 1，缺项仍待核。
2. 在夹具仓外信任根提供完整、绑定该夹具对象的独立来源和逐项 review；在 Git 中仅改并提交 `receipt.md`。预期退出 0，`summary.errors=0`，逐项 `pass/independent`。
3. 从第二步新增并提交 `extra.txt`，保持回执和来源不动。预期退出 1，FACT-03 点名 `extra.txt`。

所有夹具 actor 与来源标注“合成”。在 `$AUD/receipt-chain.md` 另列真实 S、D、R、H 的观察。H 已含任务书改动；正式收口要从 R 的仅回执链进行。审计分支、H 的任务书修订以及审计证据提交均不得并入该链。

**C6。** 在 `"$T/delivery"` 的同一个干净 D checkout 依次执行下列命令，各自保存 stdout、stderr、退出码。测试入口串行运行，保留首次结果及任何重跑理由。`git diff --check` 同时检查工作树和实际交付区间。

    node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts
    node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts
    npm run typecheck
    npm test
    npm run docs:check
    npm run check
    git diff --check
    git diff --check "$S" "$D"
    git -c core.quotepath=false diff --name-status --no-renames "$S" "$D"
    git status --porcelain=v1 --untracked-files=all

逐次记录 `tests/pass/fail/cancelled/skipped/todo`。将 builder 自报的定向 73、84 和全量 1098，以及 `quality.md` 声称的 16 条路径，与实测并排列出。检查 S 的每条允许/禁止路径、R 的 `## 变更文件` 及 `facts.changedCount`。单列 R 后交的回执。将 `docs/DESIGN.md` §6.2.1、§6.3.1、§7、§16 的具体段落对应到测试与 CLI 输出；记录文实不符处。

## 五、独立 provenance inventory 与仓外交接

在原 clone、真实 `FLOW_HOME` 下读取台账。以下调用返回全量合并结果及 `invalid`，不受 `flow runs` 默认 20 行限制。随后依据独立调度记录确定所有关联任务，双向核对 ledger 与 inventory；只在审计证据中保留必要的相关记录与来源定位。

    cd "$PF"
    node --input-type=module -e 'import {readAgentRunRecords} from "./src/core/agent-runs.ts"; console.log(JSON.stringify(readAgentRunRecords(process.cwd(),true)))'
    node --input-type=module -e 'import {runnerLedgerPaths,QUOTA_LOG_RELATIVE} from "./src/core/agent-runs.ts"; console.log(JSON.stringify({external:runnerLedgerPaths(process.cwd()),legacyQuota:QUOTA_LOG_RELATIVE}))'

读取上一步定位的仓外与仓内 `quota.jsonl`，与两处 agent-runs、执行端记录及调度交接原件核对。记录来源范围、采集时点、摘要、坏行、同键不同内容以及缺失来源。按 `(taskId,runId,attempt)` 定位；以下是已知实现尝试的检索线索，交付时记录完整 runId 并重新核实：

| runId 前缀 / attempt | 起草时的台账线索 |
|---|---|
| `5c7bc251` / 1 | DSH，退出 1，`other` |
| `870775ba` / 1 | AGY，退出 1，`auth` |
| `3eae662d` / 1 | CodeBuddy，进程退出 0，缺回执 |
| `097908cc` / 1 | AGY，退出 3，`quota` |
| `097908cc` / 2 | CodeBuddy，进程退出 0，缺回执 |
| `57c0d058` / 1 | DSH，退出 0，台账记有交付 |

把六次尝试、实际审计席、换席和新发现的关联尝试一并纳入。外部 `flow run` 按真实 runner 记录关联；DSH 原生会话或人工交接按原生来源记录。若当前审计 attempt 在退出后才写账，先保存席位原件并标清采集截止点；交付层在 runner 退出后核对新增行，需要补签时交原审计席确认。不得预填退出码、假造 session 或删除失败项。

**提交布局。** 清单为 `$AUD/provenance/907f9ec29892046ba874f83509ac45f09a16aae2.json`；引用原件放在同目录的 `sources/PF-CHECK-01/` 下。`$AUD/provenance.md` 记录对账、独立性理由、原件缺口及安装步骤。

- 根字段使用 `schemaVersion:1`、`taskId:"PF-CHECK-01"`、`setupSha:S`、`planVersion:1`、`objectVersion:D`、`inventoryRef`、`closed`、`relatedTaskIds`、`attempts`、`reviews`、`sources`。清单绑定被审主包，关联范围包含 `PF-CHECK-01-AUD` 与实际发现的其他任务。`inventoryRef` 指向独立调度交接原件；确认范围闭合后才写 `closed:true`。
- 每个 `sources[]` 记录 `id/path/sha256`。`path` 为相对信任根的普通文件，摘要按原件字节计算。核验来源真实性、采集者、访问边界与原件内容；摘要本身只能证明字节一致。
- `attempts[]` 按 D 的 schema 记录 `actorRef/kind/taskId/role/seat/executor/principalRef/sessionRef/parentSessionRef/contextFrom/blindInputRef/sourceRef`；`flow-run` 另列 `runId/attempt`，模型会话核对执行端 `actualModel`。来源无法证明的值按 schema 记未知，并说明缺口。对每个 reviewer 与全部实现者核对身份、父子关系、传递上下文及盲包。已证自审记 `conflict`，来源不足记 `unverified`。同模型只有在新会话可辨、非嵌套、无实现上下文传递、盲包原件可查时才可确认独立。
- 九项各给可寻址的 `reviews[]` 记录，含 `reviewRef/checkId/criterionId/caseId/actorRef/evidencePath/evidenceBlob/locator/observed/counterEvidence/decision`，并绑定 `objectVersion:D` 和实际 `sourceRef`。`decision` 取 `confirm`、`reject` 或 `unverified`。`evidencePath/evidenceBlob` 指 D 中的 builder 证据，`sourceRef` 指独审原件。自动项 locator 写明 `CONTROL` 与关键反例；人工及文档项写明样本、章节或段落、观察到的事实和否决条件。审计记录不足以识别被确认内容时保留待核。

**仅供 lead 在审核原件后安装。** 本包无 dispatch seal。lead 在正式收口所用原 clone 或其关联 worktree、真实 `FLOW_HOME` 下计算目标根；临时 clone 算出的目录不能用于正式安装。

    cd "$PF"
    TRUST=$(node --input-type=module -e 'import {join,basename} from "node:path"; import {resolveFlowHome} from "./src/core/home.ts"; import {runnerLedgerPaths} from "./src/core/agent-runs.ts"; console.log(join(resolveFlowHome(),"provenance","projects",basename(runnerLedgerPaths(process.cwd()).root)))')

从已审核的**审计提交**提取 `$AUD/provenance/`。确认 `TRUST` 位于仓外、负责人认可且 builder 无写权，检查根、父目录及目标均无符号链接或路径逃逸。按 `sources[].path` 将原件逐一安装至 `"$TRUST"` 下同名位置；已有文件先比字节，冲突即停。用以下命令从目标根复核每个实际文件；`MANIFEST` 取已审核清单的绝对路径。全部一致且清单闭合后，最后安装清单为 `"$TRUST/$D.json"`，保留原权限与摘要核验记录。来源未闭合时仅移交缺口，不作正式签发。

    (cd "$TRUST" && jq -r '.sources[] | "\(.sha256)  \(.path)"' "$MANIFEST" | shasum -a 256 -c -)

## 六、审计回执、提交与裁决

1. 审计证据包含 `checks.md`、`matrix.md`、`quality.md`、`receipt-chain.md`、`provenance.md`、独立清单与来源、重建脚本和原始输出。由审计席完成正文。严格只读席将完整证据交审计交付层归档，并以最后消息输出完整回执；交付层只负责原样落盘和提交。审计包与任务书由 lead 签发后作为 setup 固定。
2. 回执路径为 `docs/engineering/tasks/交付-PF-CHECK-01-AUD.md`。前置字段含 `title/doc_type/status/owner/last_verified/verified_against`，其中 **`verified_against: 907f9ec`**。正文写明完整 D、实际审核人、A、真实阶段退出和未闭合事项。`## Review conclusion` 首行只选一个结论，下一行给出决定性证据。`## 逐条判据结论` 覆盖 C1–C6 和全部九项；每行列实测、证据定位和结论。
3. `ACCEPTED` 要求九项与 C1–C6 均有充分独立证据，关键来源闭合，无未解决 P0/P1。可重现的实现缺陷、错误声明或可定位的交付缺证给 `CHANGES_REQUESTED`。对象、原件、权限或独立席位缺失而无法可信裁定，给 `BLOCKED` 并点名解除条件。`## Findings` 逐条写严重度、ID、文件行或命令、实际输出、影响及复验方法；P0/P1 必须点名。P2/P3 记录但不阻断；影响证据真实性时说明原因，按实际影响升级。
4. `## 变更文件` 逐一列本审计分支的实际交付文件。补齐 `## 验证证据`、`## 未验证`、`## 自决记录`、`## 需要人工复核`、`## 经验系统交付检查`、`## 本次发现`、`## 需要决定`。向 lead 明示当前阶段仍不能通过最终 `check-return`，列出需由 lead 完成的来源安装、九行回执收口与正式复验。独审裁决不代替该命令。
5. 审计交付层在独立分支提交证据与回执，记录审计提交 SHA，核对 A 至审计提交的实际路径。以派单时固定的 A 执行本审计包自己的复验，保存输出和退出码；若失败，保留原因并修正可修正的审计交件问题。

       node src/cli.ts check-return --repo=. \
         --task=docs/engineering/tasks/PF-CHECK-01-AUD.task.json \
         --receipt=docs/engineering/tasks/交付-PF-CHECK-01-AUD.md \
         --base="$A" --json

6. lead 审核并安装有效来源后，在真实 R 的仅回执后续链上依据独审原件更新 builder 回执。保留 `facts.head=D`，核对 `git diff --name-only "$D" HEAD` 只列 `$REC`，再执行第一节针对 builder 包、`--base="$S"` 的命令。若独审有否决或缺项，逐项保留并按证据处理。最终收口由 lead 负责。

## Document impact

本包新增独审制品；产品 DESIGN、冻结方案、builder 回执与 builder 证据只读。文档声明的差异记录在审计证据及 Findings。

## 经验

三源检索及取舍见任务包 `experience`。对 L-001 报告同一坏输入覆盖了哪些入口，对 L-002 报告哪组正反对照识别了前置错误或假绿。回执明确写采用、未采用及理由、新增。无新增写“无新增”。有新增时以六行 `- 字段：值` 写触发信号、一句话结论、证据、适用范围、失效条件、复核日期。只有形成通用经验时，另交脱敏重写的 `docs/engineering/experience/GEN-PF-CHECK-01-AUD.md`。