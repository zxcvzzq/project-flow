# C5 — 极窄 6 类写集、机械自检、十节回执与 READY_FOR_REVIEW 本地提交

- 冻结基线：`S_CI4 = ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`（tree `46a916709352ed07ebe1b75a92e9704f91c4eab3`）；linked worktree `/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04`；开工时 detached HEAD=S_CI4、`git status --porcelain` 空；在 worktree 内创建本地交付分支 `pf-ci-repair-04` 并本地提交 D_CI4。
- 变更范围（相对 S_CI4，全部已 stage）：70 条路径，A 66 / M 4；其中 4 份测试文件为 M（`tests/progress.test.ts`、`tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts`），其余为 `docs/engineering/evidence/PF-CI-REPAIR-04/**` 与本回执。
- 写集核对：`outsideAllowed=[]`、`forbiddenHits=[]`（`logs/C5-scope-audit.json`）；`src/**`、`.github/**`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/DESIGN.md`、`docs/engineering/plans/**`、`tests/fixed-layout-custody.test.ts`、`tests/fixed-layout-init.test.ts`、`tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts`、`tests/archive-restore.test.ts`、任务包/任务书零改动（`logs/C5-forbidden-zero.txt` 为空）。
- 文件卫生：mode 仅 `100644`，symlink 0，binary numstat 0，package.json/package-lock.json diff 空，无 `dist/` 误提交（`logs/C5-file-sanity.txt`、`logs/C5-diff-numstat.txt`）。
- `git diff --check S_CI4` → **exit 0**（`logs/C5-diff-check.log` 为空、`logs/C5-diff-check.exitcode` 为 0）。为使其通过仅清理 5 个原始日志的行尾空格（C1-progress-red.log 3、C2-siblings-red.log 1、C3-coverage-mid.ps.txt 10、C3-coverage.log 29、C4-full-check-mid.ps.txt 10，共 53 行），其余字节未改，已记入回执自决记录。
- 提交前 `git rev-parse HEAD` 仍为 `S_CI4`；提交后 D_CI4 OID / tree 由 lead 用 `git rev-parse HEAD` / `git rev-parse HEAD^{tree}` 读取（避免自指哈希）；提交消息见 `logs/C5-commit-message.txt`。仅本地分支提交，不 push、不运行 gate、不碰 main。

## 机械自检（最终回执上实跑，全部 exit 0）

| 检查 | 命令 | exit | 日志 |
|---|---|---|---|
| task validate | `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --json` | 0 | `logs/C5-task-validate.json` / `.stderr` / `.exitcode` |
| task preflight | `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --book=docs/engineering/tasks/任务书-PF-CI-REPAIR-04.md --json` | 0 | `logs/C5-task-preflight.json` / `.stderr` / `.exitcode` |
| receipt check | `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-04.md --json` | 0 | `logs/C5-receipt-check.json` / `.stderr` / `.exitcode` |
| delivery check | `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-04.md --base=ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e --json` | 0 | `logs/C5-delivery-check.json` / `.stderr` / `.exitcode` |
| check-return（附加） | `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-04.md --base=ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e --json` | 0 | `logs/C5-check-return.json` / `.stderr` / `.exitcode` |

- 最终结果：各 JSON `ok: true`；`task validate` / `task preflight` / `receipt check` 无 finding；`delivery check` 的 4 个步骤（taskValidate / receiptPreflight / checkReturn / gitDiffCheck）均 passed，`summary.errors=0`、`summary.warnings=1`；`check-return summary.errors=0`、`warnings=1`。唯一 warning 为 CR-12 “declared … but not actually changed: `docs/engineering/tasks/交付-PF-CI-REPAIR-04.md`”，因 check-return 把回执自身排除出实际变更集（与前批一致，非阻断，exit 0）。完整数据以 `logs/C5-*.json` 实跑日志为准。
- 回执 `## 变更文件` 逐行反引号声明全部 70 条变更路径，与 `logs/C5-diff-name-status.txt` 一一对应。

## 十节回执

- 回执路径：`docs/engineering/tasks/交付-PF-CI-REPAIR-04.md`；front matter 六字段齐全（title / doc_type: delivery_receipt / status: READY_FOR_REVIEW / owner: builder-ci-repair-04 / last_verified: 2026-12-25 / verified_against: ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e）。
- 十节按序齐全：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现；C1–C5 均在 `逐条判据结论` 覆盖。
- `## 未验证` 如实写明真实 GitHub Actions `macos-latest` workflow 与在线 `npm run deps:check` 未在离线 builder 侧执行，须由 lead 合入并 `flow push` 后以 `gh run view` 验证 `conclusion: success`；并如实声明本地先红是未修复夹具配置回归断言的确定性失败而非远端非确定性竞态复现。
- `## 需要决定` 写 `无`（lead 已审签选项 A）。`## 本次发现` 写 `无新增`。
- 状态仅写 `READY_FOR_REVIEW`，未自称 ACCEPTED。
