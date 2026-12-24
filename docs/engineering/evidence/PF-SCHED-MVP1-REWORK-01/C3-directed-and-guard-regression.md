# C3 调度器全套单测、15 份守卫回归、typecheck 与 docs:check 证据

工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-rework-01`
基线：`00253a705f4f28a06f9212d241ee5809f871a442`，已应用 F-01 最小修复与回归测试。

## 1. 调度器 4 份 + 核心守卫 11 份（共 15 份测试文件）

```bash
node --test tests/scheduler-core.test.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts tests/scheduler-e2e.test.ts \
  tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/dual-seat.test.ts tests/cli-loop.test.ts \
  tests/planner-intake.test.ts tests/managed-job-cli.test.ts tests/managed-job-budget.test.ts tests/e1-four-entry.test.ts \
  tests/fixed-layout-custody.test.ts tests/progress.test.ts
```

- 原始日志：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-directed-and-guard.log`
- 原始退出码：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-directed-and-guard.exit` = **0**
- 摘要：`tests 431 / suites 0 / pass 431 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 147966.376125`
- 覆盖：scheduler-core、scheduler-store、scheduler-bridge、scheduler-e2e 四份调度器测试 + cli、json-contract、cli-automation-wiring、dual-seat、cli-loop、planner-intake、managed-job-cli、managed-job-budget、e1-four-entry、fixed-layout-custody、progress 共 11 份核心守卫测试。

## 2. TypeScript 类型检查

```bash
npm run typecheck
```

- 原始日志：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-typecheck.log`（`tsc --noEmit`，无错误输出）
- 原始退出码：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-typecheck.exit` = **0**

## 3. 文档检查

```bash
npm run docs:check
```

- 原始日志：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-docs-check.log`
- 原始退出码：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-docs-check.exit` = **0**

## 4. `src/core/scheduler.ts` 纯函数零 IO 边界

- 实际 diff 仅 1 个 hunk（`case 'escalation_resolved'` 中新增 `reworkRound += 1` 条件分支，+7 行），未引入任何 import、IO、child_process、网络、`Date.now`/壁钟、定时器或非确定性来源。
- `git diff ${PF_REWORK_S_OID:-00253a705f4f28a06f9212d241ee5809f871a442} -- src/core/scheduler.ts` 仅上述 7 行新增。
- 原有 reducer 纯函数测试（immutability / deep-freeze / replay 字节一致）在 C3 的 scheduler-core.test.ts 中全部通过。

## 结论

C3 满足：15 份测试文件 431/431 通过且 exit 0；`npm run typecheck` exit 0；`npm run docs:check` exit 0；调度器核心保持纯函数零 IO。