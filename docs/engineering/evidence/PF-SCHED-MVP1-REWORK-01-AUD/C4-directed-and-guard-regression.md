# C4 — 15 份调度器/守卫回归、typecheck、docs:check 独立复跑

- 运行位置：干净 D_REWORK worktree `/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-rework-aud`（HEAD `4a51fbb99c2a4a442c55e30032ccdd53fc455804`）。
- 结论：**C4 满足**（全部真实 exit 0，工作树运行前后均 clean）。

## 1. 15 份定向/守卫测试

命令（原件 `logs/C4-directed.log`；exit 原件 `logs/C4-directed.exit`）：

```
node --test \
  tests/scheduler-core.test.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts tests/scheduler-e2e.test.ts \
  tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/dual-seat.test.ts \
  tests/cli-loop.test.ts tests/planner-intake.test.ts tests/managed-job-cli.test.ts tests/managed-job-budget.test.ts \
  tests/e1-four-entry.test.ts tests/fixed-layout-custody.test.ts tests/progress.test.ts
→ exit 0；tests 431 / suites 0 / pass 431 / fail 0 / cancelled 0 / skipped 0 / todo 0
  duration_ms 131103.191625；pre-status 0 entries；post-status 0 entries
```

覆盖：scheduler-core / store / bridge / e2e 四份、既有 CLI、json-contract、cli-automation-wiring、dual-seat、cli-loop、planner-intake、managed-job-cli、managed-job-budget、e1-four-entry、fixed-layout-custody、progress，共 15 份，全部通过。

## 2. typecheck

```
# D worktree 无 node_modules；仅将主仓已有 tsc 可执行文件目录加入 PATH（不复制/写入任何文件，tsc 7.0.2；类型解析沿目录祖先找到主仓 node_modules/@types）
PATH=/Applications/My_everything/dsh/project-flow/node_modules/.bin:$PATH npm run typecheck
→ project-flow@0.1.0 typecheck > tsc --noEmit；exit 0（logs/C4-typecheck.exit=0）
```

## 3. docs:check

```
npm run docs:check  （node scripts/check-docs.mjs）
→ 文档校验通过（启动包 v4.6，工具 0.1.0）；exit 0（logs/C4-docs-check.exit=0）
```

## 4. 结论

15 份调度器/核心守卫 431/431 全绿，typecheck exit 0，docs:check exit 0；D_REWORK 源码/测试/文档无回归，运行前后 `git status --porcelain` 均 0。**C4 满足**。
