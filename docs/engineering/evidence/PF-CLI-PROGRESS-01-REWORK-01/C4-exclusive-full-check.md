# C4 · 干净工作树（提交前最终内容快照）OP-008 独占完整 `npm run check` 真实 exit 0

## 1. 运行时机与环境

- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01`
- HEAD = S_REWORK `8b4426569b1336e881be293895ef83eef510ff87`；`tests/eval-matrix.test.ts` sha256 =
  `6121c4e3b3fb1fd7555f18b399e13f13cad8f58b01214c6f1f2550df91ee5acf`（已修复版本；与最终 D 相同）。
- 运行前已 `git add -A`：无未跟踪杂物（`status_porcelain_lines: 30`，全部为 staged，见
  `logs/C4-OP008-pre-ps.log` 的 `staged_summary:`）。这是提交前的**最终内容快照**（S_REWORK + 修复 + 证据）；
  C4 所写“干净工作树”按“无多余未跟踪脏文件”执行，未在提交后重跑全量（见未验证）。
- 命令：`/usr/bin/time -p npm run check`（脚本展开 `npm run typecheck && npm test`，`node --test tests/*.test.ts`）；
  Node v24.14.1 / npm 11.11.0；UTC 2026-12-23T19:35:32Z → 19:44:34Z。

## 2. OP-008 独占进程采样（pre / mid / post）

- pre：`logs/C4-OP008-pre-ps.log` `ps_matches:` **0 行**（无外部 `node --test|npm test|npm run check`）。
- mid：运行期间每 30s 采样，共 **17** 份 `logs/C4-OP008-mid-01..17-ps.log`。
  - 汇总（`logs/C4-OP008-summary.log`）：`mid_samples: 17`，匹配行 191，去重 pid 63，`outside_chain: []`。
  - 唯一进程链：`14484 /usr/bin/time -p npm run check` → `14486 npm run check` → `14508 sh -c npm run typecheck && npm test`
    → `14541 npm test` → `14574 node --test tests/*.test.ts` → 其后全部子进程（每个都是 14574 的后代；无第二棵
    测试进程树）。中间瞬时 pid 是这次 `node --test` 自己派生的测试文件子进程/夹具，不是外部并发。
- post：`logs/C4-OP008-post-ps.log` `ps_matches:` **0 行**。
- mid 采样脚本、pre/post 的原始完整命令行为 `ps -axo pid,ppid,etime,command | grep -E 'node --test|npm (run check|test)|npm test' | grep -v grep`；
  pre 同时记录 HEAD/sha/status，post 记录 `mid_samples: 17`。

## 3. 真实结果

- `logs/C4-full-check.log` 尾部：

```
ℹ tests 2695
ℹ suites 0
ℹ pass 2695
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 513300.450833
real 514.58
user 1615.50
sys 524.40
FULL_CHECK_EXIT=0
```

- **`FULL_CHECK_EXIT=0`**，2695/2695 pass，0 fail / 0 cancelled / 0 skipped / 0 todo，duration_ms 513300.450833，
  real 514.58s。
- 修复目标测试在本次全量中实际通过：
  `✔ executor timeout and nonzero exit are arm-level failures: every arm is attempted and the matrix does not stop (82322.1995ms)`
  （`logs/C4-full-check.log:1227`）；全日志无 `✖` / `failing tests` 段。
- 对照上一轮审计同一树（F-01）：`exit 1`，2695 tests / 2694 pass / 1 fail，duration_ms 501820.395916（real 503.25s），
  唯一失败 `tests/eval-matrix.test.ts:704` `7 !== 8`（见 C1 §3 与审计原件）。

## 4. 之后的动作与声明边界

- 全量绿后只写入本 C4 证据与回执文档并 `git add`，随后唯一本地提交 D_REWORK；未改 `tests/eval-matrix.test.ts`
  或任何可执行代码/配置；未在提交后重跑全量（若 lead 需要可由其安排 post-commit 复跑）。
- 没有把失败日志删改或替换为重跑；pre/mid/post 采样原件全部落仓。
