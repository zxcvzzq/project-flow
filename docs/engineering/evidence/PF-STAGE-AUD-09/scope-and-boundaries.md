# C2 范围、allowed_paths/forbidden、doc_impact 与只读边界

## 实际 diff（cwd=被审 worktree，HEAD=D）

原始输出：`auditor09-diff-name-status.txt`、`auditor09-diff-stat.txt`、`auditor09-diff-check.txt/.exit/.stderr`、`auditor09-scope-summary.txt`。

- `git -c core.quotePath=false diff --name-status --no-renames S8..HEAD`：68 行，状态全为 `A`（新增）；无 M/D/R。
- `git diff --stat S8..HEAD` 末行：`68 files changed, 3294 insertions(+)`；`--numstat` 68 行、binary 0、sum add 3294、sum del 0；模式 `000000->100644` 68/68，普通文件，无二进制/符号链接/重命名/新依赖。
- 桶分布：`C1–C6` 6、`activation.json`/`ledger.jsonl`/`metrics.json`/`results.json` 4、`grader/` 16（8 json + 8 空 stderr）、`receipt-checks/` 25（16 json + 9 stderr）、`run-evidence-verify/` 16（8 json + 8 stderr）、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md` 1；合计 68（证据 67 + 回执 1）。
- `git diff --check S8`：exit 0，stdout/stderr 均 0 B。

## 写集核对

- 被审 task 的 `allowed_paths` 仅两条：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md`；68/68 被这两条覆盖（`notAllowed=[]`），对 116 条 `forbidden_paths` 比对 0 命中（`inForbidden=[]`）。
- 未改 task/book（与 S8 字节相同，SHA-256 见 `chain-integrity.md`）；未改预登记、lock/frozen、题集/grader、`src/**`、`tests/**`、配置、`scripts/**`、`skills/**`、docs kit、其它任务/证据/回执/账本；D 只新增本包 evidence + 回执，未改 main/历史。
- `doc_impact` 只有 `note`：`只新增本评估证据与回执；预登记、lock、题集、grader 在首次调用前由 lead 在 setup/forbidden 路径冻结。不改产品/设计文档、既有任务包/书/回执/证据、经验账本或配置。` 与实际 diff 一致。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --json`（cwd=被审 worktree）：exit 0，`ok:true`，`errors:[]`，`warnings:[]`（`auditor09-d2-task-validate.json/.exit/.stderr`）。该输出里的 `base` 为当前 main HEAD=`c5348039…`，`head` 为 task 声明的 `b2a25d56…`；不影响 validate 结果。
- 被审 worktree `git status --porcelain=v1 -uall` 为空（`auditor09-d2-worktree-status.txt` 0 B）。

## 本审计自己的只读边界

- 本席只写 `docs/engineering/tasks/交付-PF-STAGE-AUD-09.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-09/**`；未修改被审 worktree、main tracked 文件、被审 task/book/证据/回执/源码/测试/配置/账本。
- 未运行 flow run / gate / auto run / relay / 真实模型或网络调用；未 commit、push、checkout、reset、stash、未装依赖。所有结论来自只读 git/Node/文件读回。
- 写入全部为新建未跟踪的审计证据/回执（`git status` 列出 `?? docs/engineering/evidence/PF-STAGE-AUD-09/…` 与 `?? docs/engineering/tasks/交付-PF-STAGE-AUD-09.md`），无 tracked 改动。

## 结论

C2 met。