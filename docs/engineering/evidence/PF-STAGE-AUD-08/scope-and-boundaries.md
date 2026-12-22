# PF-STAGE-AUD-08 · C2 范围、allowed/forbidden、doc_impact 与只读边界

cwd = `/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-harness-01`（HEAD=D=`4c6d5048…`，base=S7=`79bcb301…`）。原始输出：`auditor08-diff.txt`、`auditor08-scope.txt`、`auditor08-task-validate.json`、`auditor08-diff-check.txt`。

## 实际 diff

`git -c core.quotePath=false diff --name-status --no-renames S7..HEAD`（exit 0）为 13 条、全部 `A`：

- `src/core/eval-harness.ts`、`src/tools/eval-matrix.ts`、`src/tools/eval-meter-proxy.ts`
- `tests/eval-harness.test.ts`、`tests/eval-matrix.test.ts`、`tests/eval-meter-proxy.test.ts`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C1.md`–`C6.md` 六份
- `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md`

`git -c core.quotePath=false diff --stat --no-renames S7..HEAD`（exit 0）：`13 files changed, 5368 insertions(+)`。`git diff --check S7` exit 0、输出 0 B。`diff --raw` 显示全部为 `:000000 100644 A`（新普通文件）；`--diff-filter=T` 符号链接 0；`--numstat` 二进制 `-` 行 0；无重命名（`--no-renames` 下全部 A）。

## allowed / forbidden / doc_impact

被审 task `allowed_paths` = 8 条：6 个新增源码/测试文件 + `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/**` + `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md`。逐路径匹配：13/13 ALLOWED；被审 task `forbidden_paths`（121 条）无命中；`scope_violations=0`。

`doc_impact` 只有 `note`（“只新增本评估 harness 的代码/测试/证据/回执；不改产品文档、既有任务/回执/证据、预登记、评估题/grader、配置或经验账本。”），无 `update`。实际 diff 只包含 harness 新文件 + 六证据 + 回执，与 note 一致；未覆盖/漏报/多报回执外路径。回执 `## 变更文件` 12 条 = 13 路径减回执自身，彼此一致（见 `check-return.md`）。

## 未触碰项与依赖

- diff 只有 13 个新增文件，没有任何既有文件被修改：既有的 `src/core/budget-gate.ts`、`src/tools/budget-gate.ts`、`src/core/run-evidence.ts`、`src/tools/run-evidence.ts`、`src/commands/run-evidence.ts`、`src/core/exec-contract.ts`、`src/tools/exec-contract.ts`、`src/core/role-view.ts`、`src/tools/role-view.ts`、`src/commands/dispatch.ts`、`src/core/run-continue.ts`、`src/cli.ts`、`src/commands/run.ts` 及全部旧测试均不在 diff。
- `package.json` / `package-lock.json` / 配置 / 脚本 / `skills/**` / `docs/kit/**` / 预登记 / 四道 eval task / grader / 其它任务、回执、证据、账本均不在 diff；无新依赖。被审 task/book 与 S7 字节相同（`chain-integrity.md` §4）。
- 未生成 D2 lock/frozen/8 clone/真实账本进入仓库（diff 无此类路径；harness 测试只写 `/tmp`、`/var/folders/.../T` 临时目录）。

## task validate / diff --check

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --json` → **exit 0**，stdout 282 B：`{"schemaVersion":1,"ok":true,"taskPath":"docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json","id":"PF-TOKEN-02-EVAL-HARNESS-01","role":"builder","head":"b2a25d567ec485b719eb5f4426d7b8f4795c12d2","base":"e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d","errors":[],"warnings":[]}`；stderr 0 B。
- `git diff --check 79bcb301…` → exit 0，无输出。
- 我实跑完三测试/typecheck/docs:check 后 worktree 仍 `git status --porcelain -uall` 为空（exit 0）；main 仍 clean。

## 本审计席写集与边界

- 允许域写入仅：`docs/engineering/tasks/交付-PF-STAGE-AUD-08.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-08/**`；开工时该证据目录不存在，主仓 clean。未改被审 worktree/main/任何 tracked 文件；未 checkout/reset/stash/commit/push/gate；未装依赖。
- 取证命令输出先暂存于 `/tmp/aud08-*`，之后仅把本席输出复制到允许证据目录；测试临时目录由 node:test/用例自行创建于 `/tmp` 或系统临时目录，不写仓库。
- 结论：C2 met。