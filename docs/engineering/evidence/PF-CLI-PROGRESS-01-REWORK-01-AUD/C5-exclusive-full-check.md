# C5 · 干净 D_REWORK 树 OP-008 独占完整 npm run check（独立实测）

## 运行环境与命令

- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01`（D_REWORK 只读 worktree）
- HEAD = `ae3486eda3f6f6e827505018ecbe0166467414a0`；tree = `b00449906bfe12b598261ffcd06a24c4c4a2df4c`；运行前后 `git status --porcelain` 均 **0 行**。
- 完整命令：`/usr/bin/time -p npm run check`（等价 `npm run typecheck && npm test` → `node --test tests/*.test.ts`）。
- 时间：`2026-12-23T20:14:39Z` 开始（`C5-full-check.log` 头部 START_UTC）→ `2026-12-23T20:23:42Z` 结束；仅本次一个全量 check 进程树，无并行/后续其它测试进程。

## OP-008 进程采样（pre / 17× mid / post）

- **pre**：`logs/C5-OP008-pre-ps.log`，`ps -axo pid,ppid,etime,command | grep -E 'node --test|npm (run check|test)|npm test' | grep -v grep` **0 行**（`ps_matches_count 0`）；运行前 worktree status 0。
- **mid**：运行期间每 30s 采样，`logs/C5-OP008-mid-01-ps.log` … `mid-17-ps.log`，共 **17** 份。
  - 采样合计 **197** 条匹配行，**64** 个唯一 pid。
  - 独立链分析（`logs/C5-OP008-chain-analysis.log`）：17/17 的匹配链唯一根为 `/usr/bin/time -p npm run check`（pid 39146，parent 39125 = 本审计采样脚本 bash）；全部 197 行经 `ppid` 上溯均属该根，`outside_chain_count 0`，无第二条测试进程树。
  - 链形：`39146 /usr/bin/time -p npm run check` → `39147 npm run check` → `39172 sh -c npm run typecheck && npm test` → `39205 npm test` → `39235 node --test tests/*.test.ts` → 其测试子进程（均链内）。
- **post**：`logs/C5-OP008-post-ps.log` **0 行**（`ps_matches_count 0`）；`WORKTREE_STATUS_LINES_AFTER: 0`；`HEAD_AFTER=ae3486…`、`TREE_AFTER=b0044990…`。

## 真实结果（原始日志 `logs/C5-full-check.log`，尾部 + `logs/C5-OP008-summary.log`）

```text
ℹ tests 2695
ℹ suites 0
ℹ pass 2695
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 527428.765166
real 528.60
user 1617.16
sys 527.81
FULL_CHECK_EXIT=0
END_UTC: 2026-12-23T20:23:42Z
MID_SAMPLES=17
```

- 全量 `npm run check` **真实 exit 0**（`FULL_CHECK_EXIT=0`；脚本 `wait` 得到 0）；**0 fail / 0 cancelled / 0 skipped / 0 todo**，2695 tests / 2695 pass；`duration_ms 527428.765166`，`real 528.60s`。
- 原 F-01 目标测试在本次全量中通过：`logs/C5-full-check.log:1230` `✔ executor timeout and nonzero exit are arm-level failures: every arm is attempted and the matrix does not stop (82137.26625ms)`；全日志 `✖` 计数 0。
- 运行后 worktree 仍干净：`git status --porcelain` 0 行，HEAD/tree 未变（`logs/C5-OP008-post-ps.log` / `logs/C5-OP008-summary.log`）。

## 与旧失败对照（关闭 F-01）

- 旧 D `9594fc4d…` 的上一轮独立审计原件（main 保留）：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/logs/C5-full-check.log` → exit 1、tests 2695/pass 2694/fail 1、唯一失败 `tests/eval-matrix.test.ts:704` `7 !== 8`、`FULL_CHECK_EXIT=1`（见 C4 证据）。
- 本审计在同一 `npm run check` 命令、干净 D_REWORK 提交树上独立重复：**exit 0，2695/2695**。F-01 的“干净 D 树独占全量 exit0”条件由本独立实测满足，非依赖 builder 自报。
- runner 退出码（`FULL_CHECK_EXIT`）是脚本 `wait` 的真实退出码，未以尾部文本伪造；完整 stdout/stderr 在 `logs/C5-full-check.log`。

## 结论

C5 **met**：干净 D_REWORK 树 OP-008 独占全量 `npm run check` 真实 exit 0，2695/2695 pass，0 fail/cancelled/skipped/todo；pre/post 0 匹配、17 次 mid 仅唯一进程链；跑后 worktree clean、HEAD/tree 未变。

## 证据文件

- `logs/C5-full-check.log`（完整原始输出 + time -p + FULL_CHECK_EXIT/END_UTC/MID_SAMPLES）
- `logs/C5-OP008-pre-ps.log`、`logs/C5-OP008-mid-01..17-ps.log`、`logs/C5-OP008-post-ps.log`、`logs/C5-OP008-chain-analysis.log`、`logs/C5-OP008-summary.log`、`logs/C5-OP008-child-pid.log`
- `harness/op008-full-check.sh`（本次执行的采样脚本）
