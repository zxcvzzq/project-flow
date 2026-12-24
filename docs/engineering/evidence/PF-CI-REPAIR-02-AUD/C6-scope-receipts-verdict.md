# C6 三段写集、机械自检与结论

结论：**ACCEPTED_WITH_LIMITATION**。

## 三段写集

- `S_CI..a21708f7`：`--name-status --no-renames` 恰 **7** 项（`.github/workflows/ci.yml`、`docs/RUNBOOK.md`、`package.json`、`src/core/fixed-layout.ts`、`tests/agent-runs.test.ts`、`tests/fixed-layout.test.ts`、`tests/role-view-wiring.test.ts`），与预期集合 comm 后无差异。
- `a21708f7..S_CI_R1`：恰 **5** 项，均为 lead 冻结的修订任务/任务书/修订单（`CI-REPAIR-02-SCOPE-AMENDMENT.md` 与两份 v2 task/book）；不属 builder 写集。
- `S_CI_R1..D_CI`：**89** 项 = `tests/fixed-layout-custody.test.ts` 1 + `docs/engineering/evidence/PF-CI-REPAIR-02/**` 87 + 回执 1。
- builder 实际并集（段 1+段 3）**96** 项，`outside_allowed=0`，覆盖 v2 的 10 类 allowed_paths。无新依赖（`package.json`/`package-lock.json` 相对 S_CI 零 diff）、无二进制（numstat 无 `-`）、无符号链接/子模块（`ls-tree` 仅 100644/100755；唯一 100755 是允许的 `logs/C4-sampling.sh`），`dist` tree 0 项。
- `git diff --check S_CI_R1 D_CI` **exit 0**，输出空；`D_CI` 相对 main 未合入，工作树始终 clean。

## builder 机械自检（独立复跑）

| 检查 | 命令 | exit / 结果 |
|---|---|---|
| task validate | `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json` | 0，ok=true，errors=[] |
| task preflight | `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json` | 0，ok=true |
| receipt check | `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --json` | 0，ok=true |
| delivery check | `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --base=33bb404c4c55351ec875d81d45cbb6e36f82bb20 --json` | 0，ok=true；errors=0；8 条 CR-12 warning 为 Phase 1 文件及回执不在 Phase 2 base→D_CI 的实际 diff 中（声明仍属 v2 全写集）；DOC-01 0 error |

## 本审计机械自检

| 检查 | exit / 结果 | 日志 |
|---|---|---|
| `task validate`（AUD task） | 0，ok=true，errors=[]，warnings=[] | `logs/C6-audit-task-validate.json` |
| `receipt check` | 0，ok=true，findings=[] | `logs/C6-audit-receipt-check.json` |
| `check-return --base=6edf3166… --json` | **0**，ok=true，errors=0，warnings=1；唯一 warning 为回执路径自身在 CR-12 被排除出实际路径的既有行为 | `logs/C6-audit-check-return.json` |
| `delivery check --base=6edf3166… --json` | 0，ok=true，receiptPreflight/checkReturn passed，gitDiffCheck passed | `logs/C6-audit-delivery-check.json` |

环境事件：审计中途（07:39:45）外部 models 配置更新在 main 留下 untracked `.models.json.pf-route-backup-1798155585594-41b10cb2`，不在本席 allowed_paths，也非本席生成。lead 已确认并将窄模式 `.models.json.pf-route-backup-*` 加入仓库本地 `.git/info/exclude`；最终 main 只显示本审计证据/回执，check-return exit 0。

## 结论

`ACCEPTED_WITH_LIMITATION`：C1–C6 均满足；限制为真实 GitHub Actions `macos-latest` 与在线 `npm run deps:check` 未验证，须由 lead 合并推送后用 `gh run view` 确认真实 `conclusion: success`，若仍红不得收口而继续返修。
