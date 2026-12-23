# C4 · builder 证据持久落仓复核与静态门禁独立复跑

## 1. builder 证据在提交树中的持久性/真实性

- `D_REWORK` 提交树有两部分 builder 证据：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/` 共 **57** 文件（5 个 C1–C5 markdown + **52** 个 `logs/*`），以及回执 `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01.md`。全部可由 `git ls-tree -r D` 取出，不依赖 `/tmp`（`grep -rn '/tmp'` 仅命中 C3 文档一句“未用 `/tmp` 代替”的声明；无任何 `/tmp/` 证据路径引用，全部日志在提交树内）。
- 清单与原始摘要：`logs/C4-builder-evidence-integrity.log`。关键日志均为提交内真实内容：
  - 基线改前单跑 `logs/C1-prefix-timeout-fixture-run1.log`：真实 exit 0、tests 1/pass 1、duration_ms 46979.498458（C1 明确如实记“隔离下未复现”，未伪造红日志）；`logs/C1-baseline-state.log` 记录 HEAD=S_REWORK、旧 D 祖先、test sha `a984ec09…857c32`。
  - 改后 `logs/C2-postfix-timeout-fixture-run1.log`：真正跑完 8 arm timeout，tests 1/pass 1、duration 83580.498375、exit 0。
  - `logs/C3-targeted-timeout-summary.log`：10/10 exit 0；`logs/C3-eval-matrix-full-summary.log`：3/3 exit 0；`logs/C3-targeted-regression.log`：tests 123 / pass 123 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 181343.691834。
  - `logs/C4-full-check.log`：`ℹ tests 2695 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 513300.450833`，`real 514.58`，`FULL_CHECK_EXIT=0`；无 `✖`；目标 timeout 测试在 `:1227` 通过（82322.1995ms）。
  - `logs/C4-OP008-pre-ps.log` / `C4-OP008-mid-01..17-ps.log` / `C4-OP008-post-ps.log` / `C4-OP008-summary.log`：preMatches 0、mid_samples 17、matching_lines 191、unique_pids 63、outside_chain []、postMatches 0。
- **过程事实（如实记录）**：builder 的 C4 全量是在**提交前 final-content 快照**执行（pre-ps 记录 HEAD=S_REWORK、test sha `6121c4e3…ee5acf` 与最终 D 一致；30 条 porcelain = 28 `A` + 1 `M tests/eval-matrix.test.ts` + 1 `?? …/C4-OP008-pre-ps.log`）。该未跟踪文件是采样日志自身，不是多余脏代码；REWORK 任务 C4 明示允许“工作树无多余未跟踪脏文件（或于提交后的干净 D_REWORK 树复跑）”。本审计按 AUD C5 在干净 D_REWORK 提交上独立重跑全量（见 `C5-exclusive-full-check.md`），关闭了 post-commit 复验缺口。**注意**：builder `C4-exclusive-full-check.md` 与回执写“全部为 staged/无未跟踪杂物”，与所引 pre-ps 日志的 29 staged + 1 untracked（pre-ps 日志自身）不符，记入 Findings 的 P2 文档措辞项，不改变实测结果。
- **旧失败证据保留**：main 检出（HEAD af13381）中旧审计 `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/logs/C5-full-check.log` 仍在，尾部真实显示 `7 !== 8`、tests 2695/pass 2694/fail 1/`FULL_CHECK_EXIT=1`；该文件 sha256 `a3d0e88d…eab2dd` 与 `git show HEAD:` 的 blob 完全一致；旧审计证据/回执/审查记录相对 audit setup `af13381` 的 diff **0 文件**（未改/未删）。旧证据不在返修分支 D 树中（`git cat-file -e D:…/PF-CLI-PROGRESS-01-AUD` exit 128），builder 按 main 检出只读引用，未复制进 D。

## 2. 独立复跑静态门禁

| 命令（cwd = D_REWORK worktree，干净树） | exit | 关键输出 | 日志 |
|---|---|---|---|
| `npm run typecheck` | **0** | `tsc --noEmit` | `logs/C4-typecheck.log` |
| `npm run docs:check` | **0** | 文档校验通过（启动包 v4.6，工具 0.1.0） | `logs/C4-docs-check.log` |
| `node --test tests/eval-harness.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts` | **0** | tests 75 / pass 75 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 24260.982167 | `logs/C4-four-file-tests.log` |

## 结论

C4 **met**：builder 的基线实跑、重复稳定、定向回归、全量日志均真实落仓（52 日志都在 D 提交树内，无 /tmp 替代）；旧失败证据在 main 保留且未修改；typecheck/docs:check 与四文件测试独立复跑全部 exit 0。builder 全量运行于允许的提交前最终内容快照，且本审计已补做干净 D 树全量验证（C5）。文档一处 staging 措辞不精确列 P2，不阻断。
