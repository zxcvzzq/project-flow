# C4 · `src/cli.ts` 最小变更、既有守卫与 S/D 行为等价

## 1. `git diff S D -- src/cli.ts` 逐行

- 仅 13 行新增、0 行删除（`git diff --numstat`：13 0 src/cli.ts）。新增位置与内容：
  - import `{ PROGRESS_USAGE, runProgress } from './commands/progress.ts'`；
  - 全局 `USAGE` 增加一行 `flow progress [...]`；
  - Notes 增加 4 行 progress 说明（只读、不写 progress file、不硬编码、unknown 显式、exit 0/2、--json 单行/stderr 空）；
  - `help/--help/-h progress` 分支输出 `PROGRESS_USAGE` 并 return 0；
  - `switch` 增 `case 'progress': return runProgress(rest);`；
  - catch 回退增 `if (command==='progress') fail(error.message, PROGRESS_USAGE);`。
- 既有 USAGE 行、既有 Notes、既有 case/路由与错误回退均未修改（diff 全为 `+` 行，无删除/上下文改动）。

## 2. 既有守卫测试（审计 C4 指定 8 个文件）

- 命令：`node --test tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts tests/e1-four-entry.test.ts tests/fixed-layout-custody.test.ts tests/project-status.test.ts`
- 结果：**exit 0；tests 212 / pass 212 / fail 0 / skipped 0 / todo 0**（duration_ms 61538.7；D worktree 干净运行）。日志 `logs/C4-eight-existing-guards.log`。

## 3. S 与 D 的既有命令行为等价（同参、同 cwd=D）

脚本 `harness/c4-s-vs-d-equivalence.sh`；日志 `logs/C4-S-vs-D-equivalence.log`。对 S CLI（main）与 D CLI（worktree）逐字节比较 stdout/stderr 与 exit：

| 命令 | S exit | D exit | stdout sha256（相同） | stderr | 结论 |
|---|---|---|---|---|---|
| `brief --task=<D task>` | 0 | 0 | `917d35b7…65fd52` | 相同（168 bytes，缺 role card warning） | 等价 |
| `task preflight --task=<D task> --book=<D book> --dir=<D> --json` | 0 | 0 | `7dd81345…5742b` | 相同（空） | 等价 |
| `delivery check --task=<D task> --receipt=<D receipt> --base=S --dir=<D> --json` | 0 | 0 | `cb53ee7c…11fc7` | 相同（空） | 等价 |

- 三组均 `stdout_identical=0` / `stderr_identical=0`（cmp 返回 0 表示相同），输出逐字节相同。

## 4. 结论

- C4 met：`src/cli.ts` 仅最小 progress 注册；8 个既有守卫文件 212/212 exit0；S/D 三命令行为逐字节等价。