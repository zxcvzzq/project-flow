# C5 · 极窄写集、机械自检、十节回执与 READY_FOR_REVIEW 本地交付

## 1. 写集（相对 S_REWORK = `8b4426569b1336e881be293895ef83eef510ff87`）

`git status --porcelain=v1 -uall`（含未跟踪）与 `git -c core.quotePath=false diff --name-status --no-renames S`：
`logs/C5-scope-check.log`。关键计数（该日志原文）：

- `changed_total=59 declared_excluding_receipt=58 receipt_in_status=true`；
- `outside_allowed=[]`；非证据类的变更只有 `tests/eval-matrix.test.ts`（25+/7−）；
- `src_and_progress_test_touched=[]`（`git diff --name-only S -- src tests/progress.test.ts` 为空）；
- `tests_changed=["tests/eval-matrix.test.ts"]`（未改其它测试）；
- `symlinks=0 binaries=0`；`eval_matrix_numstat="25\t7\ttests/eval-matrix.test.ts"`；
- `git diff --check S` → `git_diff_check_exit=0 output_len=0`。
- 允许的三类：`tests/eval-matrix.test.ts`、`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/**`、
  `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01.md`；除此之外无路径。

## 2. 机械自检（全部真实 exit 0，原始 JSON 日志已落仓）

| 命令 | exit | 日志 |
|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01.task.json --json` | 0 | `logs/C5-task-validate.log` |
| `node src/cli.ts task preflight --task=... --json` | 0 | `logs/C5-task-preflight.log` |
| `node src/cli.ts receipt check --task=... --receipt=... --json` | 0 | `logs/C5-receipt-check.log` |
| `node src/cli.ts delivery check --task=... --receipt=... --base=S_REWORK --json` | 0 | `logs/C5-delivery-check.log` |
| `node src/cli.ts check-return --task=... --receipt=... --base=S_REWORK --json` | 0（errors 0 / warnings 0） | `logs/C5-check-return.log` |

（`S_REWORK` 按 lead 绑定字面量 `8b4426569b1336e881be293895ef83eef510ff87` 使用；本 shell 没有注入
`PF_REWORK_S_OID` 环境变量。）

## 3. 十节回执与状态

- 回执：`docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01.md`（首行 `---`，六字段 front matter，
  `doc_type: delivery_receipt`，`status: READY_FOR_REVIEW`，`verified_against: S_REWORK`）。
- 十节齐全：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 自决记录 / 需要人工复核 /
  需要决定 / 经验系统交付检查 / 本次发现；变更文件 58 项与实测 diff 完全对齐（不含回执自身）。
- 先红→后绿：`验证证据` 以“先红/后绿”顺序写（并含 exit 1 → exit 0 记录）满足 CR-06。
- 不写 `## 派单预算`（output_schema 固定十节，任务书已呈现预算）。

## 4. 提交与边界

- 本地唯一提交 D_REWORK，parent = S_REWORK，branch `pf-cli-progress-01-rework-01`；提交后 worktree clean。
- 未 push、未 gate、未合 main、未改 main；未用 gate 结论或审计评分自称通过。
- 证据原件（C1–C5 + logs）均在 allowed_paths 内，全部随本次提交入库。
