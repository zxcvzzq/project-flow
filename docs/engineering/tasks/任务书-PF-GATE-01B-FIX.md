# 任务书 · PF-GATE-01B-FIX · 正式报告路径预检与归档说明

Astra 起草，交 lead 审签。施工席为 `builder-dsh`，合同复核席为 `lead`，风险及复审级别均为 L3。主执行器为 `dsh-deepseek`，备选顺序为 `codex-sol`、`codebuddy-hy4`。预算 120 分钟，可延长 60 分钟。Astra 不审自己的包。

## 1. 固定对象与开工基线

| 对象 | 完整提交 | 用途 |
|---|---|---|
| A | `f64d604f199c19391e5c41e3f59bc24aa446bccd` | 原包 setup |
| D | `4ddff18fb9eda8c7a0c45442a59d9815c789f610` | 含缺陷的实现，FIX 唯一施工父基线 |
| R | `ca68843da1cb6bbae20fd74d8b16f25fc2609736` | 原包阶段回执，`R^=D` |
| V | `3cd20f2b3c5b00de079561a295ff9e0a54dda992` | 独审提交，结论 `CHANGES_REQUESTED` |

`project-flow-gate01b` 的检出 HEAD 已到 R。读取实现用 `git show D:路径`，准备 FIX 树时显式指定 D。FIX 路径已存在于 D，lead 核对现有树后审签。`A_FIX` 是以 D 为直接父提交、仅引入本包 JSON 和本任务书的 setup 提交。lead 在派单记录中固定其完整 SHA，并以 `PF_SETUP_SHA` 交给 builder。`delivery.base=HEAD` 在 builder 启动时解析为 `A_FIX`。

builder 使用同一 Bash 会话执行开工、验证和两次提交。先核对签发对象。

    set -euo pipefail
    cd /Applications/My_everything/dsh/project-flow-gate01b-fix
    PF_TASK=docs/engineering/tasks/PF-GATE-01B-FIX.task.json
    PF_BOOK=docs/engineering/tasks/任务书-PF-GATE-01B-FIX.md
    PF_RECEIPT=docs/engineering/tasks/交付-PF-GATE-01B-FIX.md
    PF_EV=docs/engineering/evidence/PF-GATE-01B-FIX
    PF_AUD=/Applications/My_everything/dsh/project-flow-gate01b-aud
    PF_V=3cd20f2b3c5b00de079561a295ff9e0a54dda992
    PF_D=4ddff18fb9eda8c7a0c45442a59d9815c789f610
    A_FIX=$(git rev-parse HEAD)
    test "$(git rev-parse --show-toplevel)" = "$PWD"
    test "$A_FIX" = "${PF_SETUP_SHA:?lead must supply the approved setup SHA}"
    test "$(git rev-parse "$A_FIX^")" = "$PF_D"
    test -z "$(git status --porcelain -uall)"
    diff <(printf '%s\n' "$PF_TASK" "$PF_BOOK" | LC_ALL=C sort) \
         <(git -c core.quotePath=false diff --name-only "$PF_D" "$A_FIX" | LC_ALL=C sort)
    node src/cli.ts brief --task="$PF_TASK"
    git -C "$PF_AUD" show "$PF_V:docs/engineering/evidence/PF-GATE-01B-AUD/checks.md"
    git -C "$PF_AUD" show "$PF_V:docs/engineering/evidence/PF-GATE-01B-AUD/archive.md"

本包的 `F-01`、`F-02` 是 FIX 回执的索引。原包 C1–C6、原合同、旧回执、计划、裁决、证据和台账均为只读输入。写集以 `allowed_paths` 为上限。优先复用现有测试 helper，只有现有 helper 无法承载输入时才增加 `tests/fixtures/gate-formal/` 文件，并在回执说明原因。`src/cli.ts`、`src/core/gate.ts`、`gate.json`、`package.json`、模型配置、`.flow.json` 和 KIE 均在本包写集之外。确需扩大写集时，先向 lead 提交具体依赖及理由，由 lead 另行审签。

## 2. F-01 实现和两条可推翻的测试

D 的 `prepareFormalRun` 已解析报告路径、比较受保护对象并检查归档边界。D 在 `writeReportText` 才发现报告是目录或父路径是文件。此时内层 CLI 虽然退出 2，环境检查和两个步骤均已运行。

在 `src/commands/gate.ts` 的 `prepareFormalRun` 中复用既有路径解析和输入错误机制，检查已存在目标是否为普通文件、已存在父路径是否为目录。任一类型错误须在调用 `buildGateEnvironment` 之前返回可定位目标或父路径的配置错误。此处只读，不创建目录、打开目标试写或执行检查。保留现有受保护路径校验、合法普通文件覆盖、缺失目录的正常创建和运行期写入错误处理。独审另从代码调用顺序核对 `prepareFormalRun → buildGateEnvironment`，环境命令的哨兵用于证明实际调用次数。

在 `tests/gate-formal.test.ts` 增加下列两条独立命名的测试。使用 `runFormal` 启动真正的 `node src/cli.ts gate`。两条测试都要检查全部副作用。

| 测试标题 | 负例输入 | 必须观察到的结果 |
|---|---|---|
| `FORMAL FIX C1-REPORT-IS-DIR` | `--report` 指向夹具仓中已有的 `docs` 目录，目录不在受保护对象中 | 内层 exit 2，JSON 诊断定位报告目标。原目录仍存在，成员、类型和已有文件字节相同 |
| `FORMAL FIX C1-REPORT-PARENT-FILE` | `--report` 指向夹具仓的 `fixture.txt/child.json`，其中已提交的 `fixture.txt` 是普通文件 | 内层 exit 2，JSON 诊断定位父文件或含它的报告路径。父文件字节相同，子报告未创建 |

每条测试都从有效审批、干净夹具 HEAD、可工作的环境检查及两个获批步骤出发。环境命令执行时写 `check.sentinel`；第一个和第二个步骤分别向同一轨迹文件追加 `first`、`second`。现有 `makeSuccessFixture` 的默认步骤只写 stdout，须用会追加轨迹的步骤覆盖默认值。只有测试夹具可签发。

1. 在等价的干净夹具运行合法 `--report` 对照，使用新 runId。两个对照分别覆盖已存在的普通报告文件、缺失父目录下的新报告。断言内层 exit 0、环境哨兵出现、轨迹严格为 `first\nsecond\n`，并验证普通报告、对应 run-log 行、索引和对应凭据确实写入。
2. 对每个负例使用新夹具和未使用的有效 runId，仅改变报告路径条件。调用前后读取环境哨兵、步骤轨迹、请求报告及其父路径、默认报告、`docs/engineering/evidence/runs.jsonl` 和完整归档树。快照区分缺失、目录和普通文件，保留目录成员及普通文件的原始字节或 SHA-256，覆盖 `index.jsonl`、`archive/<runId>/` 和 `credential.json`。对父文件下的子路径正确识别 `ENOTDIR`。
3. 两例分别断言内层 exit 2、配置诊断、环境调用零次、步骤轨迹零行、所有快照相等。已有目录不能用“报告不存在”断言，已有父文件不能只比较名称。拒绝因审批失效、脏工作树或受保护路径而意外提前退出的样本。
4. 在任何副作用断言可能中止测试之前，输出本次实际命令、runId、子进程状态、stdout/stderr 和前后快照。这样 D 上即使第一项断言失败，仍能看到两个步骤是否运行。每个 `CONTROL` 与对应负例应能从原始输出单独定位。

先只加测试。在 D 的实现上运行同一选择器，保存红例，再改实现。以下命令的 `FLOW_HOME` 只供 builder 的测试使用。

    mkdir -p .scratch "$PF_EV/raw"
    PF_TMP=$(mktemp -d "$PWD/.scratch/gate01b-fix.XXXXXX")
    export TMPDIR="$PF_TMP" FLOW_HOME="$PF_TMP/flow-home"
    mkdir -p "$FLOW_HOME"
    PF_CASES='^FORMAL FIX C1-REPORT-(IS-DIR|PARENT-FILE)$'
    pf_capture() {
      local label=$1 rc=0
      shift
      "$@" >"$PF_EV/raw/$label.log" 2>&1 || rc=$?
      printf '%s\n' "$rc" >"$PF_EV/raw/$label.exit"
      return "$rc"
    }
    git diff --exit-code "$PF_D" -- src/commands/gate.ts
    pf_red=0
    pf_capture red node --test --test-reporter=tap --test-name-pattern="$PF_CASES" \
      tests/gate-formal.test.ts || pf_red=$?
    test "$pf_red" -eq 1

红例须显示两条测试均执行且失败，两个内层 CLI 均为 2，环境哨兵和两行步骤轨迹均已生成。修复后重跑以下命令，同一对照必须继续成功，两条负例必须在零副作用断言上转绿。

    pf_capture green node --test --test-reporter=tap --test-name-pattern="$PF_CASES" \
      tests/gate-formal.test.ts
    pf_capture formal node --test tests/gate-formal.test.ts
    pf_capture legacy-targeted node --test tests/gate.test.ts tests/gate-environment.test.ts \
      tests/doctor-gate.test.ts tests/run-log.test.ts

将实际子进程记录整理为 `$PF_EV/observations.json`，根对象含 `schemaVersion: 1` 和 `observations`。每行提供 `checkId`、`caseId`、`command`、`selector`、`state`、`expectedExit`、`actualExit`、`observed`。`state` 为 `executed`。以下四个键各有独立观察，原件可追到同一具名调用。`observed` 分别摘录路径诊断或副作用差异及对照结果。

| checkId | caseId | 内层预期退出 |
|---|---|---:|
| REPORT-PATH-PREFLIGHT | CONTROL | 0 |
| REPORT-PATH-PREFLIGHT | C1-REPORT-IS-DIR | 2 |
| NO-SIDE-EFFECT | CONTROL | 0 |
| NO-SIDE-EFFECT | C1-REPORT-PARENT-FILE | 2 |

`facts.commands` 单独记录外层测试进程的退出码和测试数。审计 V 的历史记录用于定位旧缺陷，本次检查取 FIX 实跑原件。

## 3. F-02、旧入口及范围回归

只替换 `docs/DESIGN.md` §6.7.1 在 D 第 1083 行的错误末句。替换后的句子为 “Each later row's `entryHash` commits the previous row; the last row transitively commits the whole chain.” §5.9.1 已给出正确计算规则。用 V 的 `archive.md` 两行实证复核 `row2.prevHash == row1.entryHash`，并在 `$PF_EV/regression.md` 记录原件定位、实际哈希、DESIGN 的 Git blob 和两节定位。

    grep -nE 'previous `entryHash`|[Ee]ach later row|first row.*every later link' docs/DESIGN.md
    git diff --word-diff=plain "$PF_D" -- docs/DESIGN.md
    git hash-object docs/DESIGN.md

以 V 已审核的七组旧入口比较器重放普通 human、JSON、dry-run、步骤失败、环境预检失败、步骤前漂移及坏配置。以下命令只在临时副本替换四个路径常量，原审计脚本、比较逻辑和旧证据均保持原样。基线使用 D 的源代码，候选使用当前 FIX 源代码。

    mkdir -p "$PF_TMP/base"
    git archive "$PF_D" src package.json | tar -x -C "$PF_TMP/base"
    export PF_LEGACY_BASE="$PF_TMP/base" PF_LEGACY_FIX="$PWD"
    export PF_LEGACY_FIXTURE="$PF_TMP/legacy-fixture" PF_LEGACY_OUT="$PWD/$PF_EV/raw"
    git -C "$PF_AUD" show \
      "$PF_V:docs/engineering/evidence/PF-GATE-01B-AUD/fixtures/probe-legacy.mjs" |
      sed -e 's/^const OUT = .*$/const OUT = process.env.PF_LEGACY_OUT;/' \
          -e 's/^const BASE = .*$/const BASE = process.env.PF_LEGACY_FIXTURE;/' \
          -e 's/^const A = .*$/const A = process.env.PF_LEGACY_BASE;/' \
          -e 's/^const D = .*$/const D = process.env.PF_LEGACY_FIX;/' \
      > "$PF_TMP/legacy.mjs"
    pf_capture legacy-bytes node "$PF_TMP/legacy.mjs"
    jq -e '.summary.cases == 7 and .summary.pass == 7 and .summary.fail == 0
      and .summary.comparator.verdict == "detected"' "$PF_EV/raw/legacy-records.json"
    pf_capture build npm run build
    pf_capture docs-check npm run docs:check
    pf_capture full-check npm run check
    git diff --check
    git diff --cached --check

`regression.md` 记录两组定向测试和全量套件的实际分母、通过数、失败数、构建与文档检查退出码。`npm run check` 包含 typecheck 与 `npm test`。对七组旧入口逐项定位 stdout、stderr、退出码、报告、日志及哨兵差异，列出比较器处理的动态字段。历史 23/23、35/35、1152/1152 只属于 D。FIX 的结论取本次原始输出。

## 4. Builder 提交 D_FIX，再提交 R_FIX

`D_FIX` 只纳入实现、两个测试、DESIGN 勘误、FIX 证据及实际产生的经验提案。在 `regression.md` 记下预期交付文件，暂存后逐个核对。只有确实改动且获准的可选夹具或 GEN 文件才单独暂存。

    git add -- src/commands/gate.ts tests/gate-formal.test.ts docs/DESIGN.md "$PF_EV"
    if ! git diff --quiet -- tests/fixtures/gate-formal ||
       test -n "$(git ls-files --others --exclude-standard -- tests/fixtures/gate-formal)"
    then
      git add -- tests/fixtures/gate-formal
    fi
    PF_GEN=docs/engineering/experience/GEN-PF-GATE-01B-FIX.md
    if test -f "$PF_GEN"; then git add -- "$PF_GEN"; fi
    git -c core.quotePath=false diff --cached --name-status
    git diff --cached --check
    git commit -m "fix(gate): reject invalid formal report paths before execution"
    D_FIX=$(git rev-parse HEAD)
    test "$(git rev-parse "$D_FIX^")" = "$A_FIX"
    git diff --check "$A_FIX" "$D_FIX"
    git -c core.quotePath=false diff --name-status "$A_FIX" "$D_FIX"
    git diff --name-only "$A_FIX" "$D_FIX" | wc -l
    git ls-tree -r "$D_FIX" -- "$PF_EV" docs/DESIGN.md

随后单独编写 `$PF_RECEIPT`。前言填写实际日期、`doc_type: delivery_receipt`、`owner: builder-dsh`、`status: READY_FOR_REVIEW`、`verified_against` 为完整 `D_FIX`。按包中 `output_schema.sections` 交齐各节。

- `## 交付事实` 放一个 JSON 块，`base=A_FIX`、`head=D_FIX` 均使用完整实值。`changedCount` 取上面两提交的文件数。`commands[]` 填真实命令及退出码，`evidence[]` 列证据相对路径和 `D_FIX:path` 的完整 Git blob，含 `observations.json`、`regression.md`、引用的原件及 `docs/DESIGN.md`。
- `## 检查结果` 放一个 JSON 块。根字段为 `schemaVersion=1`、`taskId=PF-GATE-01B-FIX`、`planVersion=1`、`objectVersion=D_FIX`、`results`，本包无封本。按合同顺序逐项填写 `criterionId/checkId/evidencePath`。**三行一律为 `state=pending_review`、`outcome=unverified`**，各附具体 `reason`。实际独审发生后才有 `reviewRef`。
- `## 未验证` 列出三项独立复核、C4 保管人见证及最终 `check-return`。阶段回执如实区分已运行的夹具和未验证的真实环境。`## 变更文件` 用反引号逐个列实际路径。`## 派单预算` 记录实际执行器、耗时、延期及换席情况。

仅暂存回执，核对第二次提交的父链和范围。

    git add -- "$PF_RECEIPT"
    test "$(git -c core.quotePath=false diff --cached --name-only)" = "$PF_RECEIPT"
    git diff --cached --check
    git commit -m "docs(gate): submit PF-GATE-01B-FIX for independent review"
    R_FIX=$(git rev-parse HEAD)
    test "$(git rev-parse "$R_FIX^")" = "$D_FIX"
    test "$(git -c core.quotePath=false diff --name-only "$D_FIX" "$R_FIX")" = "$PF_RECEIPT"
    git rev-parse "$R_FIX:$PF_RECEIPT"
    test -z "$(git status --porcelain -uall)"
    printf 'A_FIX=%s\nD_FIX=%s\nR_FIX=%s\n' "$A_FIX" "$D_FIX" "$R_FIX"

builder 至此交件。`requireCommit=true`、`checkReturn=false`。最终 `check-return` 归 lead；本包不执行生产签发、远端推送或发布。

## 5. 独立复审、C4 双端见证和 lead 最终核验

lead 将同一 `D_FIX` 交给独立复审者。在另一个执行会话或副本重走两个反例及正对照，检查调用顺序、每个哨兵、文件快照和 DESIGN blob。逐项出具与合同 ID、case、对象、证据 blob 对应的意见，保存定位、实际观察、可能推翻结论的反证及决定。保留执行者真实身份、模型、全部相关尝试、父会话、上下文来源和独立材料来源。若复审要求更改实现或仓内证据，重新形成交付对象并绑定新证据。

**原 C4 的独立保管人见证仍是 lead/ops 的收口条件。** 两端分别为 `/Users/zhuzhaoqi/.project-flow/formal-gate/project-flow-618be4ea66ffff2f/approvals` 和同根的 `archive`。由具有独立保管权限的 ops 或 lead 提供与实际探测窗口对应的前后目录清单、目标真实路径、时间、保管席身份和两端均无新增的原件。将见证与执行器的仓内正对照、两个仓外拒写记录关联，随 FIX 独立复审材料归档。builder 无权自行确认 C4。单端记录、执行器自身的 `EPERM` 或事后单次空目录快照均不足以闭合。缺见证时，lead 保留 C4 未验证及原包 `CHANGES_REQUESTED`。

lead 在真实来源环境安装闭合 provenance manifest 及其引用原件。无封本时，核验器使用 `resolveFlowHome()/provenance/projects/<runner-ledger 项目键>/<D_FIX>.json`。清单绑定本包、`A_FIX`、`planVersion=1` 和 `D_FIX`，含 `closed:true`、真实 inventory、相关任务与全部尝试、三份逐项评阅引用，以及各来源文件的相对路径和原始字节 SHA-256。来源根由 lead/ops 保管，builder 无写权。原生 DSH 会话按实际来源登记。

lead 在独立于 builder 测试环境的新 Bash 会话运行下列核对。`PF_SETUP_SHA` 取已签发记录。以下命令同时给出当前 clone 的准确清单安装位置。

    set -euo pipefail
    cd /Applications/My_everything/dsh/project-flow-gate01b-fix
    PF_TASK=docs/engineering/tasks/PF-GATE-01B-FIX.task.json
    PF_RECEIPT=docs/engineering/tasks/交付-PF-GATE-01B-FIX.md
    A_FIX=${PF_SETUP_SHA:?use the approved setup SHA from dispatch}
    R_FIX=$(git log --first-parent --diff-filter=A -1 --format=%H -- "$PF_RECEIPT")
    D_FIX=$(git rev-parse "$R_FIX^")
    test "$(git rev-parse "$D_FIX^")" = "$A_FIX"
    test "$(git rev-parse "$A_FIX^")" = 4ddff18fb9eda8c7a0c45442a59d9815c789f610
    PF_SOURCE_ROOT=$(node --input-type=module -e '
      import {basename,join} from "node:path";
      import {resolveFlowHome} from "./src/core/home.ts";
      import {runnerLedgerPaths} from "./src/core/agent-runs.ts";
      console.log(join(resolveFlowHome(),"provenance","projects",basename(runnerLedgerPaths(process.cwd()).root)));')
    PF_MANIFEST="$PF_SOURCE_ROOT/$D_FIX.json"
    printf 'provenance manifest: %s\n' "$PF_MANIFEST"

lead 安装来源清单及原件后，核对绑定。独立确认齐备后，仅更新 FIX 回执，保留 `owner=builder-dsh`、`facts.base=A_FIX`、`facts.head=D_FIX`。逐项填写真实 `executedBy`、`reviewRef`、`evidencePath` 与复审结论，提交最终回执。

    jq -e --arg a "$A_FIX" --arg d "$D_FIX" '
      .taskId == "PF-GATE-01B-FIX" and .setupSha == $a and .objectVersion == $d
      and .planVersion == 1 and .closed == true' "$PF_MANIFEST"
    git add -- "$PF_RECEIPT"
    test "$(git -c core.quotePath=false diff --cached --name-only)" = "$PF_RECEIPT"
    git diff --cached --check
    git commit -m "docs(gate): record independent PF-GATE-01B-FIX review"
    test -z "$(git status --porcelain -uall)"
    test "$(git -c core.quotePath=false log --format= --name-only "$D_FIX..HEAD" |
      sed '/^$/d' | LC_ALL=C sort -u)" = "$PF_RECEIPT"
    git diff --check "$A_FIX" HEAD
    git rev-parse "HEAD:$PF_RECEIPT"
    PF_FINAL=$(mktemp -d)
    pf_rc=0
    node src/cli.ts check-return --repo=. --task="$PF_TASK" --receipt="$PF_RECEIPT" \
      --base="$A_FIX" --json >"$PF_FINAL/check-return.json" 2>"$PF_FINAL/check-return.stderr" || pf_rc=$?
    printf '%s\n' "$pf_rc" >"$PF_FINAL/check-return.exit"
    printf 'final evidence: %s\n' "$PF_FINAL"
    test "$pf_rc" -eq 0
    jq -e '.summary.errors == 0 and (.checkCoverage.items | length) == 3
      and all(.checkCoverage.items[];
        .state == "executed" and .outcome == "pass" and .independence == "independent"
        and (.reasonCodes | length) == 0)' "$PF_FINAL/check-return.json"

lead 将最终命令的 stdout、stderr、退出码、warning 明细、最终回执 blob 和独立见证归入仓外受控原件。FIX 三项全过、C4 双端见证齐备后，由 lead 单独裁决原 PF-GATE-01B 是否接收。夹具结果的效力限于本次本地验证。

## 经验

阅读 V 的 `GEN-PF-GATE-01B-AUD.md`。在 `## 经验系统交付检查` 记录该经验的采用情况及对应测试，说明 OP-007 与本包范围的关系，并记录新增。确有新经验时，在 `## 本次发现` 写明触发信号、结论、证据、适用范围、失效条件及复核日期。可复用的脱敏提案只提交至 `docs/engineering/experience/GEN-PF-GATE-01B-FIX.md`；无新增时写“无新增”。经验入账与晋级由 lead 另行复核。