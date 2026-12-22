# PF-STAGE-AUD-07 · C2 — 范围、allowed_paths/forbidden、doc_impact 与只读边界

所有命令在 final worktree `/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-continue-02`（HEAD=D=`5f107de0fae926fed8c6780ad19a7197fffdfcac`）执行，base=S6=`0b81fe08c5f3294eb130714141d9d494e0c0b795`；原始输出见 `auditor07-commands.txt` 第 16–80 行与 `auditor07-hashes.txt` 末段。

## 1. 实际 diff（S6..HEAD）

`git -c core.quotePath=false diff --name-status --no-renames S6..HEAD`（exit 0）：10 路径——

- `A docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md` … `C6.md`（6 份）
- `A docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md`
- `M src/cli.ts`、`M src/commands/run.ts`
- `A tests/run-continue-runner.test.ts`

`git diff --stat --no-renames S6..HEAD`：10 files changed, 1226 insertions(+), 2 deletions(-)；numstat：`src/cli.ts` 18/2，`src/commands/run.ts` 170/0，`tests/run-continue-runner.test.ts` 847/0，C1 13，C2 11，C3 10，C4 17，C5 15，C6 12，回执 113。`git diff --check S6`：exit 0，输出 0 字节。`git diff --summary` 仅 8 条 `create mode 100644`（新增测试+6 证据+回执），无 mode 变更；`--find-renames=50%` 无 R/C 行；numstat 无二进制 `-`。无新依赖（`package.json`/`package-lock.json` 不在 diff）。

`git -c core.quotePath=false diff --name-status --no-renames I..D`：仅 7 个 A 路径——C1–C6 六份证据 + 回执（191 insertions）；无 `src`/`tests` 变更（`auditor07-commands.txt` 第 64–80 行）。

## 2. allowed_paths / forbidden 逐路径核对

被审任务包 `PF-RUN-CONTINUE-02.task.json` 的 `allowed_paths`（5 条）：`src/cli.ts`、`src/commands/run.ts`、`tests/run-continue-runner.test.ts`、`docs/engineering/evidence/PF-RUN-CONTINUE-02/**`、`docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md`。用仓库当前 `src/core/glob.ts` 的 `matchesAny`（经 `normalizePath`）对 10 个 diff 路径逐路径判定：10/10 `allowed=true`、`forbidden=false`；`forbidden_paths` 共 111 条。无未声明/多报/少报/禁改。被审回执 `## 变更文件` 9 条 = 10 路径 − 回执自身（CR-12 排除回执），与 diff 一致。

未改的只读对照（S6 blob/SHA-256 = D 字节，`auditor07-hashes.txt`）：`src/core/run-continue.ts`（sha `97ad21ace…`）、`src/tools/run-continue.ts`（`721e095e…`）、`tests/run-continue.test.ts`（`f41a0d6b…`）、`src/commands/managed-job.ts`（`d6956a28…`）、`src/commands/run-evidence.ts`（`a0a61e15…`）、`src/commands/run-budget.ts`（`8b7a6fd9…`）、task JSON（`f4f13a25…`）与任务书（`06f52a2f…`）。无其它任务/证据/回执/账本、`skills`、`docs/kit`、配置或脚本被改。

`doc_impact`：仅 `note`（无 `update`）：“本包只新增/修改 run-continue 的 runner/CLI 接线、测试、证据与回执；帮助文字在 src/cli.ts 内更新，但不改 docs/DESIGN.md、AGENTS.md、skills 或其它既有正文文档。没有必须更新的既有文档。”实际 diff 与该 note 一致：只有 src/cli.ts（含帮助文字）、src/commands/run.ts、新测试、新证据与新回执；无既有正文文档变更。

## 3. 校验命令与退出码

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --json` → exit 0；`{"schemaVersion":1,"ok":true,...,"errors":[],"warnings":[]}`（原始 JSON 见 `auditor07-task-validate.json`；其中 `head` 是任务包作者观察 `5d17b0e1…`，`base` 显示主仓当前 `8be4c312…`，本次审计的 diff/check-return 仍以 S6 为 base）。
- `git diff --check S6` → exit 0（0 字节）。
- `git status --porcelain -uall`（final worktree）测试/探针前后均为空（exit 0）。

## 4. 审核席自身只读边界与写入记录

- 本席开工时主仓 HEAD=`8be4c312e79440c928761ebb4a079998509b4aae`（freeze PF-STAGE-AUD-07 setup 提交），`git status --porcelain -uall` 为空；被审 worktree 始终 HEAD=D 且 clean。
- 本席只向允许路径 `docs/engineering/evidence/PF-STAGE-AUD-07/**` 与 `docs/engineering/tasks/交付-PF-STAGE-AUD-07.md` 写入；未修改 main 的 tracked 文件、被审 worktree、task/book、源码、测试、配置、账本或其它证据；未 commit/push/gate/checkout/reset/stash，未安装依赖。测试/探针仅用临时目录与临时文件（/tmp/aud07-*）；被审 worktree 在测试/探针后仍 clean。
- 取证期间（03:19–03:20）主仓允许证据目录内出现 21 个并非本席命令生成的 `raw-*` / `.tmp-*` 文件（来源未确认，可能是其它进程/实例；本席未删改，也不把它们当作自己的取证结论）。本席自己的文件是 `chain-integrity.md`、`scope-and-boundaries.md`、`check-return.md`、`criterion-evidence.md`、`full-check-and-verdict.md` 与 `auditor07-*` 原始输出。最终“变更文件”列表按实际存在文件声明（含那批来源未确认的 raw-*/.tmp-*），详见回执与 `独立性记录`。

## 5. 结论

C2 met：10 路径全部在 allowed、无 forbidden、无重命名/二进制/异常模式/新依赖；task/book 与 core/工具/旧测试/B1/B2/managed 未改；doc_impact note 与实际一致；`git diff --check S6`、task validate 均 exit 0；被审 worktree clean；审核席只读边界遵守（并如实记录并发出现的来源未确认 raw-* 文件）。