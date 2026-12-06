# 任务书 · PF-CHECK-01-FIX

| 项目 | 约定 |
|---|---|
| 执行 | `builder-dsh`，分支 `pf-check01-fix`，主预算 180 分钟，延长额度 90 分钟 |
| 路由 | `dsh-deepseek` 优先，配额不足时依次使用 `codex-sol`、`codebuddy-hy4`；保留每次真实尝试 |
| 复核 | `lead`，L3。原裁决为 `CHANGES_REQUESTED`，返修对象须重新独立复核 |
| 交付顺序 | lead 签发 setup `A` → builder 提交实现与证据 `D_FIX` → builder 单独提交阶段回执 `R_FIX` → 独立复核 → lead 仅改 FIX 回执并执行最终核验 |
| 合同 | 四项检查，`planVersion=1`，`objectVersion=facts.head`。按冻结决定 §0.2 省略 `dispatch_contract`、`sealSha256` 和 `probeId` |

## 一、固定开工对象

本包起点是原实现 `D=907f9ec29892046ba874f83509ac45f09a16aae2`。lead 在返修树审定并提交本包 JSON 与本任务书，两个文件分别落在 `docs/engineering/tasks/PF-CHECK-01-FIX.task.json` 和 `docs/engineering/tasks/任务书-PF-CHECK-01-FIX.md`。**派单时**运行 `git rev-parse HEAD`，将完整 SHA 记为 `A`，随派单记录交给 builder。`repo.head=907f9ec29892046ba874f83509ac45f09a16aae2` 表示修复起点，FIX 正式核验使用包含新任务包的 `A`。原任务的 `S=5c7d3127f288110f6073771117db932a000651d9` 仅用于原任务。

builder 在同一 shell 中执行，核对打印出的 `A` 与派单记录一致后开工。

    cd /Applications/My_everything/dsh/project-flow-check01-fix
    set -e
    set -o pipefail
    PF_TASK=docs/engineering/tasks/PF-CHECK-01-FIX.task.json
    PF_RECEIPT=docs/engineering/tasks/交付-PF-CHECK-01-FIX.md
    A=$(git rev-parse HEAD)
    printf 'FIX setup A=%s\n' "$A"
    test "$(git branch --show-current)" = pf-check01-fix
    test "$(git rev-parse "$A^")" = 907f9ec29892046ba874f83509ac45f09a16aae2
    test -z "$(git status --porcelain)"
    git diff --name-status "$A^" "$A"
    git show "$A:$PF_TASK"
    git show "$A:docs/engineering/tasks/任务书-PF-CHECK-01-FIX.md"
    node src/cli.ts brief --task="$PF_TASK"
    node src/cli.ts auto status --task="$PF_TASK" --json

按 Git 对象读取旧回执、裁决和审计材料。原阶段回执产生于 `D` 之后，直接读返修树会取错版本。

    cat docs/engineering/plans/PF-CHECK-01-SCHEMA.md docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md
    cat docs/engineering/tasks/PF-CHECK-01.task.json docs/engineering/tasks/任务书-PF-CHECK-01.md
    git show 90e2a18eb84a80e2a882cc9581668cdbfd9c4bdb:docs/engineering/tasks/交付-PF-CHECK-01.md
    git show 3ae9f21:docs/engineering/review/审查-PF-CHECK-01-2026-12-06.md
    git show 619b9de:docs/engineering/tasks/交付-PF-CHECK-01-AUD.md
    PF_RAW=docs/engineering/evidence/PF-CHECK-01-AUD/raw
    for case_id in REVIEW-SEAT-MISMATCH REVIEW-REJECTS REVIEW-BAD-BLOB REVIEW-TEMPLATE; do
      git show "619b9de:$PF_RAW/c2c3-$case_id.json"
    done
    sed -n '940,1320p' src/core/check-provenance.ts
    rg -n 'pushCr16|reasonCodes\.add|outcome: finalOutcome' src/core/check-provenance.ts
    rg -n 'B09:|B10:|B11:|B12:|G04:|G06:' tests/check-provenance.test.ts
    rg -n 'CR-16|checkCoverage|per-check verdict' docs/DESIGN.md

## 二、逐项施工与取证

### C1 · SEAT-MATRIX

对每个非实现角色分别构造来源闭合、可独立通过的 `CONTROL`。保持合同 `reviewer=lead`，把评阅 attempt 的 `seat` 从 `lead` 改为 `other-seat`。`other-seat` 必须区别于 owner，以便单独检出合同错席。夹具中角色、参与者类型及其原件须自洽，避免由另一条无关 finding 造成假绿。

| 场景 | 内层 `check-return` 必达结果 |
|---|---|
| `auditor`、`reviewer`、`lead`、`human` 各用合同席 | 四个对照分别退出 0，目标行为 `executed/pass/independent` |
| 上述四个角色各用错误席位 | 四例分别退出 1，目标项有 CR-16、`REVIEW_SEAT_MISMATCH`，`outcome=unverified`、`independence=unverified` |
| `builder`、`ops` 评阅，即使席名等于合同 reviewer | 两例分别退出 1，含 `REVIEW_ACTOR_IS_BUILDER`，`independence=conflict` |
| 评阅席等于 owner；或评阅者与实现者有已证谱系冲突 | 保留相应原因及 `conflict`；与错席或其他 CR-16 并存时仍为 `conflict` |

以全部非实现角色共用的合同判断修复 F-01。保留 `human` 文档评阅的合法路径。合同反例名为 `AUDITOR-WRONG-SEAT`。

### C2 · CR16-ROW

在 B09/B10/G04 基础上扩充逐项断言。下表是 `D` 上的 17 个 CR-16 原因码。以实际产生 CR-16 的分支复核分母，每个码至少有一条具名负例，均须断言内层退出 1、CR-16、目标 `checkId`、`reasonCodes`、`independence` 与 `outcome`。

| 场景 | 原因码 |
|---|---|
| 复用引用、执行者或评阅原件缺失 | `DUPLICATE_REVIEW_REF`、`EXECUTED_BY_NOT_FOUND`、`MISSING_REVIEW_RECORD`、`REVIEW_ACTOR_NOT_FOUND` |
| 评阅绑定错配 | `REVIEW_CHECK_MISMATCH`、`REVIEW_EVIDENCE_PATH_MISMATCH`、`REVIEW_OBJECT_MISMATCH`、`REVIEW_BLOB_MISMATCH` |
| 来源、正文或定位无法核实 | `REVIEW_SOURCE_UNVERIFIED`、`REVIEW_TEMPLATE_OR_EMPTY`、`REVIEW_LOCATOR_INCOMPLETE` |
| 评阅决定与结果 | `REVIEW_DECISION_REJECT`、`REVIEW_DECISION_UNVERIFIED`、`REVIEW_CONFIRM_ON_FAIL` |
| 实现者、owner 席或合同错席 | `REVIEW_ACTOR_IS_BUILDER`、`REVIEW_SEAT_MATCHES_OWNER`、`REVIEW_SEAT_MISMATCH` |

- 受 CR-16 影响的行一律失去 `independent`。已证冲突为 `conflict`，其余为 `unverified`。`reject`、`unverified`、各类 `mismatch` 必须得到 `outcome=unverified`。模板、缺定位等情形须检验该项声称的通过是否有可核实依据；`confirm` 遇到已报 `fail` 不得将失败抬成通过。
- 覆盖正常出口与提前返回。例如先触发 `REVIEW_DECISION_REJECT`，再遇到 `REVIEW_ACTOR_NOT_FOUND`，两码都须保留，返回行的 `outcome` 和 `independence` 均须为 `unverified`。另测合同错席与已证谱系冲突并存，锁住 `conflict` 的优先级。
- 合同反例 `REJECT-WITH-PASS` 使用两个独立有效的检查，仅改变其中一项评阅决定。断言拒绝项降级，同时断言另一项保持 `pass/independent`。
- 同步 `docs/DESIGN.md` 的逐项措辞，明确下游读取 `checkCoverage.items` 时如何解释两列、冲突优先级及原因码。将该文件逐字列入 FIX 回执的 `## 变更文件`。

### C3 · STAGE-COUNT

本包采用**退出后六行台账的已归档重放**。在 `stage-count.md` 和 FIX 最终回执中注明原阶段对象 `R=90e2a18eb84a80e2a882cc9581668cdbfd9c4bdb`、原 setup `S`、截止条件、原命令及审计原件。旧回执第 59 行记为 15；成功 DSH attempt `57c0d058` 在 builder 退出后追加，额外产生一个 CR-17。六行口径为 **退出 1，16 errors = 9 CR-15 + 7 CR-17，另有 1 条 CR-12 warning**。

原采集命令在 `R` 检出、隔离 `FLOW_HOME` 已装入当时六行真实台账副本的环境中执行：

    node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/PF-CHECK-01.task.json --receipt=docs/engineering/tasks/交付-PF-CHECK-01.md --base=5c7d3127f288110f6073771117db932a000651d9 --json

在 FIX 树用以下命令核对归档。原件第一行是报告，末行为采集器记录的 `EXIT=1`。将此次操作记作归档复算，并保留原始采集的环境说明。

    PF_STAGE_RAW=docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn-real-ledger.json
    git show "619b9de:$PF_STAGE_RAW" | sed -n '1p' | jq -e '
      def countfinding($r; $s): [.findings[] | select(.rule == $r and .severity == $s)] | length;
      .summary.errors == 16 and .summary.warnings == 1
      and countfinding("CR-15"; "error") == 9
      and countfinding("CR-17"; "error") == 7
      and countfinding("CR-12"; "warning") == 1
      and (.checkCoverage.attemptsConsidered | length) == 6
      and any(.checkCoverage.attemptsConsidered[]; (.attemptKey | contains("57c0d058")) and .exitCode == 0)
      and any(.findings[]; .rule == "CR-17" and (.message | contains("57c0d058")))'
    test "$(git show "619b9de:$PF_STAGE_RAW" | tail -n 1)" = 'EXIT=1'

### C4 · REGRESSION-SCOPE

先加负例，在改实现前保存定向测试失败的断言和实际行；修复后重跑同一选择器。把四角色和 17 个原因码逐一映射到测试名、内层命令、目标行及结论。两个 `automated` 检查在 `observations.json` 中各有一条 `CONTROL` 和各自的合同反例，按冻结格式填写 `checkId/caseId/command/selector/state/expectedExit/actualExit/observed`。分别记录外层测试退出码和内层 CLI 退出码。

在返修树执行以下命令。隔离临时目录涵盖旧探针产生的临时仓库和台账；若使用容器，退出时清理本次创建的容器与卷。保留已有 worktree 和 `node_modules` 链接。

    (
      set -e
      PF_TMP=$(mktemp -d)
      trap 'rm -rf -- "$PF_TMP"' EXIT
      export TMPDIR="$PF_TMP"
      export FLOW_HOME="$PF_TMP/flow-home"
      mkdir -p "$FLOW_HOME"
      node --test tests/check-provenance.test.ts tests/check-contract.test.ts tests/receipt.test.ts tests/check-return.test.ts
      node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts
      node --test --test-name-pattern='^(B(0[1-9]|1[0-6])|G0[1-6]):' tests/check-contract.test.ts tests/check-provenance.test.ts
      node --test --test-name-pattern='^C5 RECEIPT-CHAIN' tests/check-contract.test.ts
      PF_ROOT="$PWD" bash docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh
      PF_CAL=docs/engineering/evidence/PF-CHECK-01/fixtures
      node tests/fixtures/pf-eff-calibration/score.mjs --findings="$PF_CAL/cal-correct.json" --pretty
      PF_MIXED_EXIT=0
      node tests/fixtures/pf-eff-calibration/score.mjs --findings="$PF_CAL/cal-mixed.json" --pretty || PF_MIXED_EXIT=$?
      test "$PF_MIXED_EXIT" -eq 1
      npm test
      npm run docs:check
      npm run check
      git diff --check
      git diff --cached --check
      git diff --check "$A"
    )

`regression.md` 按原判据记录实际结果：C1 覆盖坏合同零副作用及旧包兼容；C2 覆盖映射、版本与对象；C4 逐一确认 B01–B16、G01–G06 均有执行，并记录六例 scorer 的实际 FP/FN；C5 核对阶段退出 1、无有效评阅退出 1、独审齐备且仅改回执退出 0、夹带文件退出 1；C6 记录质量命令、实际测试数及差异范围。历史 `1098/1098` 仅供对照。合成校准重放保留非盲与样本量限制。

## 三、交件与独立复核

**阶段一由 builder 交付。** 写集以任务包 `allowed_paths` 为限。通过质量检查后，在 `A` 上提交实现、测试、DESIGN、FIX 证据和实际产生的经验提案，取得新 `D_FIX`。在单独提交中写 `交付-PF-CHECK-01-FIX.md`，取得 `R_FIX`。builder 不运行 `flow gate`，全程不得 push，不改原任务回执、审计证据或真实台账。

    PF_DFIX=$(git rev-parse HEAD)
    git diff --name-status "$A" "$PF_DFIX"
    git diff --check "$A" "$PF_DFIX"
    git rev-parse "$PF_DFIX:docs/engineering/evidence/PF-CHECK-01-FIX/observations.json"
    git rev-parse "$PF_DFIX:docs/engineering/evidence/PF-CHECK-01-FIX/stage-count.md"
    git rev-parse "$PF_DFIX:docs/engineering/evidence/PF-CHECK-01-FIX/regression.md"

阶段回执前言写 `status: READY_FOR_REVIEW`、`owner: builder-dsh`、`doc_type: delivery_receipt`，并填写 `title`、实际 `last_verified` 和 `verified_against=D_FIX` 的完整值。在唯一的 `## 交付事实` JSON 中填 `base=A`、`head=D_FIX`、排除回执自身的 `changedCount`、真实命令及退出码、证据路径及完整 blob。在唯一的 `## 检查结果` JSON 中填写 `schemaVersion=1`、本包 ID、`planVersion=1` 和完整 `objectVersion=D_FIX`。按合同顺序列四行，尚待独立确认的行写 `state=pending_review`、`outcome=unverified` 和具体 `reason`。逐项释明已跑内容、未验证项及人工复核事项。

**阶段二由 lead 收口。** 前次审计席与 builder 同为 `deepseek-v4-flash`，已读 builder 材料，非盲，来源清单 `closed:false`。其原件可用于定位旧缺陷。新 `D_FIX` 须由 `grok-47-ro` 作只读代码及反例复核，由 `dsh-audit` 在独立副本执行回归。lead 核查实际模型、盲包、会话、父子关系及全部尝试；需要异模型执行时按裁决更换可执行席。核对实际评阅者的授权席位与合同 `lead` 一致，禁止靠改写 `seat` 补齐来源。

lead 在 builder 无写权的仓外受控根核对绑定 `A`、`D_FIX` 的闭合来源清单及四项独立评阅原件。缺件保留 `unverified`，已证冲突保留 `conflict`。评阅要求改代码或仓内证据时，先形成新交付提交并重新取证。独立确认齐备后，lead 仅修改 FIX 回执，补入每项真实的 `executedBy`、`reviewRef` 和证据引用，复核 C3 的采集口径并提交。保持 `facts.base=A`、`facts.head=D_FIX`、回执 owner 为 `builder-dsh`。

**最终 `check-return` 只由 lead 执行。** 在干净的返修树及获准的真实来源环境运行。以下命令从两个已提交文件的首次引入点恢复基线与阶段对象，lead 须先对照派单记录核实打印出的 `A`。原始输出、退出码及最终回执 blob 归档于交付树之外。

    cd /Applications/My_everything/dsh/project-flow-check01-fix
    set -e
    set -o pipefail
    PF_TASK=docs/engineering/tasks/PF-CHECK-01-FIX.task.json
    PF_RECEIPT=docs/engineering/tasks/交付-PF-CHECK-01-FIX.md
    A=$(git log --first-parent --diff-filter=A -1 --format=%H -- "$PF_TASK")
    PF_RFIX=$(git log --first-parent --diff-filter=A -1 --format=%H -- "$PF_RECEIPT")
    PF_DFIX=$(git rev-parse "$PF_RFIX^")
    printf 'A=%s\nD_FIX=%s\nR_FIX=%s\n' "$A" "$PF_DFIX" "$PF_RFIX"
    test -z "$(git status --porcelain)"
    test "$(git rev-parse HEAD)" != "$PF_RFIX"
    test "$(git log --format= --name-only "$PF_DFIX..HEAD" | sed '/^$/d' | sort -u)" = "$PF_RECEIPT"
    git diff --check "$A" HEAD
    git rev-parse "HEAD:$PF_RECEIPT"
    node src/cli.ts check-return --repo=. --task="$PF_TASK" --receipt="$PF_RECEIPT" --base="$A" --json

FIX 完成条件为退出 0、`summary.errors=0`、来源闭合且四项均为 `executed/pass/independent`。原 PF-CHECK-01 的九项验收仍由 lead 在原合同交付链上单独以 `--base=5c7d3127f288110f6073771117db932a000651d9` 收口；本包四项结果不能代签原九项。

## 经验

三源检索返回项目候选 L-001、L-002。选入 L-002，用同一合法对照和单变量反例锁定逐项判定；L-001 的跨入口重构不在本批写集。在 `## 经验系统交付检查` 写采用、未采用及理由、新增，并指向具体用例。新发现按触发信号、一句话结论、证据、适用范围、失效条件、复核日期六字段逐行填写。通用提案另写 `docs/engineering/experience/GEN-PF-CHECK-01-FIX.md`，重写并脱敏；无新增时在 `## 本次发现` 写“无新增”。
