# C1 — 五项派审绑定、血缘链与受保护文件零改动核验

- 审计任务：`PF-SCHED-MVP1-REWORK-01-AUD`（独立只读 auditor）
- 证据日志：`logs/C1-binding.log`
- 核验时间：2026-12-25（Asia/Shanghai）
- 结论：**C1 满足**（全部绑定与边界事实成立）

## 1. 派审绑定（lead 2026-12-25 最终消息中的字面值）

本子会话环境内未注入 `PF_REWORK_*` 变量（均为空），因此按 lead 派审消息中的权威绑定逐项核对；未编造任何 SHA。

| 变量 | lead 绑定值 | 独立实跑结果 |
|---|---|---|
| `PF_REWORK_D_OID` | `4a51fbb99c2a4a442c55e30032ccdd53fc455804` | `git -C <worktree> rev-parse HEAD` 完全一致 |
| `PF_REWORK_D_TREE` | `a52bffb95c268752163c25b3eef44650d98b2114` | `git -C <worktree> rev-parse 'HEAD^{tree}'` 完全一致 |
| `PF_REWORK_S_OID` | `00253a705f4f28a06f9212d241ee5809f871a442` | `git merge-base --is-ancestor S D` exit 0；S 是 D 的祖先 |
| `PF_REWORK_WORKTREE` | `/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-rework-aud` | 存在且 `HEAD` detached 在 D；`git status --porcelain=v1` 0 条 |
| `PF_REWORK_AUD_SETUP_OID` | `f66fdb16c778fd5370c295d5e5cfe90b3bf61a5c` | main HEAD 完全一致（用于 C6 机械自检基线） |

## 2. 血缘链与 main 隔离

命令及 exit（明细见 `logs/C1-binding.log` 第 12–28 行）：

```
$ git -C <worktree> merge-base --is-ancestor 9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df 00253a705f4f28a06f9212d241ee5809f871a442
  -> exit 0
$ git -C <worktree> merge-base --is-ancestor 00253a705f4f28a06f9212d241ee5809f871a442 4a51fbb99c2a4a442c55e30032ccdd53fc455804
  -> exit 0
$ git -C <worktree> merge-base --is-ancestor 4a51fbb99c2a4a442c55e30032ccdd53fc455804 main
  -> exit 1（不是 main 的祖先，即尚未提前合入 main）
$ git -C <worktree> rev-parse main
  -> f66fdb16c778fd5370c295d5e5cfe90b3bf61a5c
$ git -C <worktree> branch --contains 4a51fbb99c2a4a442c55e30032ccdd53fc455804
  -> (no branch) / pf-sched-mvp1-rework-01（不含 main）
```

D_SCHED → S_REWORK → D_REWORK 链（`git log --first-parent`）：

```
4a51fbb99c2a4a442c55e30032ccdd53fc455804  # docs(pf): deliver PF-SCHED-MVP1-REWORK-01 receipt and C4/C5 evidence
8f275ef6feecef9e51e68499ea1faf73c0189e1a  # fix(pf): increment reworkRound on supply_rework_package resolution
00253a705f4f28a06f9212d241ee5809f871a442  # S_REWORK
8d6070a091901daf89b580e650ac54fbf35b7858
9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df  # D_SCHED
```

D_REWORK 是 S_REWORK 的两提交线性后续（`8f275ef` 修复/测试，`4a51fbb` 回执与证据）；无合并提交、无额外父节点。

## 3. 被审 worktree 干净性

- `git -C <worktree> status --porcelain=v1` → 0 条（`branch: HEAD`，detached）。
- 复核 `rev-parse HEAD` 与 `HEAD^{tree}` 与绑定一致。
- 本审计未对被审 worktree 做任何写操作；仅在执行 C4/C5 测试时于其中只读运行测试（测试自带临时目录，均在系统临时区），跑后复核仍为 0 条。

## 4. 受保护文件零改动

独立执行：

```
git -C <worktree> diff 00253a705f4f28a06f9212d241ee5809f871a442 4a51fbb99c2a4a442c55e30032ccdd53fc455804 -- \
  src/core/scheduler-router.ts src/core/scheduler-store.ts src/core/scheduler-bridge.ts \
  src/commands/scheduler-exec.ts src/commands/scheduler.ts src/cli.ts \
  tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts \
  docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md package.json
  -> 输出为空，exit 0
```

`logs/C1-binding.log` 第 29–31 行记录 `protected-diff-exit=0`、`protected-name-status-count=0`。

## 5. 实际改动全量清单（S_REWORK → D_REWORK）

`git -c core.quotePath=false diff --name-status --no-renames S D` 共 58 项：

- M `src/core/scheduler.ts`
- M `tests/scheduler-core.test.ts`
- M `tests/scheduler-e2e.test.ts`
- A `docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md`
- A `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/**`（54 个文件）

完整清单见 `logs/C1-binding.log` 第 32–90 行。除上述 3 个代码/测试文件外，所有改动均位于 builder 任务包的 evidence/receipt 允许路径。

## 6. 结论

五项绑定存在且与实跑一致；D_SCHED→S_REWORK→D_REWORK 祖先链完整；D_REWORK 未进入 main；被审 worktree clean；10 个受保护路径 diff 为空。**C1 满足**。
