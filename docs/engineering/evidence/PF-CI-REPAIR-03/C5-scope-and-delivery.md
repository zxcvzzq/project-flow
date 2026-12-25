# C5 — 极窄 4 类写集、机械自检、十节回执与 READY_FOR_REVIEW 本地提交

- 冻结基线：`S_CI3=63187481de964a61ed92bea3117d4bff00827780`（tree `d6a35abdb3b85b707b4c8662f20661680f950bfa`）。
- 分支/工作树：`pf-ci-repair-03` / `/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-03`。
- 提交序列（均在独立交付分支本地，不 push、不跑 gate、不碰 main）：`f994c744…`（两测试文件 + C1/C2 先红后绿原件）→ `a19f8a36…`（C1–C3 证据与 C3 原件）→ `ffb54530…`（C4 全量证据、C5 机械检查与回执候选）→ D（本文件与 C5 后置日志；OID 由 lead 以 `git rev-parse HEAD` 读取）。

## 写集（相对 `S_CI3` 的完整 diff）

- 代码/测试：仅 `tests/e1-four-entry.test.ts` 与 `tests/eval-matrix.test.ts`（`git diff --numstat`：48/2 与 62/0，总计 +110/−2）。
- 证据：`docs/engineering/evidence/PF-CI-REPAIR-03/**`（C1–C5 记录与 `logs/**` 原件）。
- 回执：`docs/engineering/tasks/交付-PF-CI-REPAIR-03.md`。
- 最终 84 条变更路径全部为 A/M，`outside_allowed=0`、`forbidden_hits=0`；`src/**`、`.github/**`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/engineering/plans/PF-TOKEN-02-EVAL-01/**`、`tests/fixed-layout-custody.test.ts` 等禁止路径逐条零字节改动（`logs/C5-scope-name-status.txt`、`logs/C5-forbidden-zero.txt`）。
- 无新依赖、无二进制、无符号链接、无 `src/**` 新文件（`logs/C5-file-sanity.txt`：模式仅 100644/100755，symlink=0，binary numstat rows=0，package/package-lock diff=0）。
- `git diff --check 63187481de964a61ed92bea3117d4bff00827780` → **exit 0**；为使该项通过，仅对 4 个原始日志清理行尾空格（`C2-eval-matrix-red.log`、`C3-coverage.log`、`C3-coverage-mid.ps.txt`、`C4-full-check-mid.ps.txt`），其余字节内容未改动（`logs/C5-diff-check.*`）。

## 四项机械自检（在候选 `ffb54530…` 上实跑，全部 exit 0）

| 检查 | 命令 | exit | 日志 |
|---|---|---|---|
| task validate | `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --json` | 0 | `logs/C5-task-validate.json` / `.exitcode` |
| task preflight | `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --json` | 0 | `logs/C5-task-preflight.json` / `.exitcode` |
| receipt check | `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-03.md --json` | 0 | `logs/C5-receipt-check.json` / `.exitcode` |
| delivery check | `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-03.md --base=63187481de964a61ed92bea3117d4bff00827780 --json` | 0 | `logs/C5-delivery-check.json` / `.exitcode` |

- delivery check 结果：`ok=true`、`worktreeDirty=false`、`errors` 为空（0 error）；仅有 10 条非阻断 CR-12 warning，均为已在回执 `## 变更文件` 声明、但候选提交 `ffb54530…` 时尚未加入 diff 的 C5 证据/回执路径（含回执自身由 check-return 排除的声明），最终提交补齐后不再是“额外声明”。
- check-return 结果：`ok=true`、`summary.errors=0`、`summary.warnings=10`（同上非阻断 CR-12）；`logs/C5-check-return.json` / `.exitcode` 与 `logs/C5-delivery-check.*`。

## 十节回执

- 回执路径 `docs/engineering/tasks/交付-PF-CI-REPAIR-03.md`；front matter 六字段齐全（`title` / `doc_type: delivery_receipt` / `status: READY_FOR_REVIEW` / `owner: builder-ci-repair-03` / `last_verified: 2026-12-25` / `verified_against: 63187481…`）。
- 十节齐全：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现；C1–C5 均在 `逐条判据结论` 覆盖，`## 变更文件` 逐行反引号列出全部 84 条变更路径。
- `## 未验证` 如实写明“真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check` 须由 lead 合入推送后以 `gh run view` 核实真绿”，离线未联网、未触发 Actions、未运行含在线审计的 `deps:check`；另列明不覆盖独立子包测试与 Windows/Linux。
- 本地提交：仅分支 `pf-ci-repair-03` 本地 commit，不 push、不跑 gate、不 merge main；最终 D/tree 由 lead 以 `git rev-parse HEAD` / `git rev-parse HEAD^{tree}` 读取（避免自指哈希）。`logs/C5-commit.txt` 记录基线、过程提交与候选 OID。
