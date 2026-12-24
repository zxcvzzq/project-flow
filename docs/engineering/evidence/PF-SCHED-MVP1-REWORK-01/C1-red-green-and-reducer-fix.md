# C1 先红后绿与 reducer 最小修复证据

- 任务：PF-SCHED-MVP1-REWORK-01（首轮独立只读审计 F-01，P1）
- 修复基线：`S_REWORK = 00253a705f4f28a06f9212d241ee5809f871a442`（独立工作树 `pf-sched-mvp1-rework-01`，开工 HEAD 与 tree 已核对；`HEAD^{tree} = ff551d6899bb68ee744fc1acc0ae03cadceeadad`）
- 唯一实现修改：`src/core/scheduler.ts` 的 `case 'escalation_resolved'`。

## 1. 真实首红（修改 scheduler.ts 之前）

先在未修改 `src/core/scheduler.ts` 的状态下写入两份回归测试（`tests/scheduler-core.test.ts` 与 `tests/scheduler-e2e.test.ts`），然后运行：

```
node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts
```

- 原始日志：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-red-directed-tests.log`
- 原始退出码：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-red-directed-tests.exit` = **1**
- 摘要：`tests 83 / pass 80 / fail 3 / cancelled 0 / skipped 0`，`duration_ms 73911.160458`
- 三条真实失败（旧实现下 `reworkRound` 恒为 0，真实事件流无法到达 `rework_cap_reached`）：
  1. `C2/F-01 real audit CHANGES_REQUESTED event flow increments reworkRound and reaches the cap without state forgery`（tests/scheduler-core.test.ts:969）——在 reducer 真实事件序列后断言 `reworkRound === 1`，原始输出 `actual: 0 / expected: 1`（日志第 97–100 行）。
  2. `C2/F-01 replaying the same escalation_resolved eventId and payload keeps reworkRound unchanged`（tests/scheduler-core.test.ts:1078）——同样在 `assert.equal(once.tasks.a1?.reworkRound, 1)` 处 `actual: 0 / expected: 1`（日志第 119–121 行）。
  3. `C2/F-01 real CLI rework flow increments reworkRound 0->1->2 then caps the third CHANGES_REQUESTED at lead`（tests/scheduler-e2e.test.ts:1214）——真实 CLI `sched init/enqueue/tick/escalate/status` 后 `assert.equal(statusTaskOf(status, 'A1').reworkRound, 1)` 处 `actual: 0 / expected: 1`（日志第 138–143 行）。

首红原始输出已完整保存在上述 `.log` 与 `.exit` 文件中，未做任何删改。

## 2. 精准最小修复

修改位置仅为 `src/core/scheduler.ts` `applySchedulerEvent` 的 `case 'escalation_resolved'`（当前第 1647–1653 行），在 `escalation.resolution = { ...resolution };` 之后、`task.status = outcome.nextTaskStatus;` 之前加入：

```ts
      if (
        resolution.code === 'supply_rework_package' &&
        typeof resolution.reworkBatchId === 'string' &&
        resolution.reworkBatchId.trim().length > 0
      ) {
        task.reworkRound += 1;
      }
```

- 条件严格为 `resolution.code === 'supply_rework_package'` 且 `reworkBatchId` 是字符串且 trim 后非空；其它 resolution 或缺失/空白 `reworkBatchId` 绝不递增。
- 同一 `eventId` 同 payload 重放：`applySchedulerEvent` 原有幂等分支在 digest 相等时直接 `return state`，不会再次执行本分支，`reworkRound` 不二次递增；同 `eventId` 不同 payload 仍抛 `EVENT_CONFLICT`。
- 未新增任何 IO / 壁钟 / 定时器 / 依赖；未修改其它状态机转移；`src/core/scheduler-router.ts` 的 `maxReworkRounds` 上限检查（第 489 行）零改动。
- `git diff src/core/scheduler.ts` 只有这一个 hunk（+7 行，0 删除）。

## 3. 同一命令转绿（修复后）

```
node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts
```

- 原始日志：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-green-directed-tests.log`
- 原始退出码：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-green-directed-tests.exit` = **0**
- 摘要：`tests 83 / pass 83 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 77258.796834`
- 红→绿由同一测试命令、同一测试文件在仅修改 `src/core/scheduler.ts` 前后对照得到；未调整任何断言以迁就实现。

## 结论

C1 满足：旧实现上为真实 exit 1（3 failed），仅以规定条件在 `case 'escalation_resolved'` 递增 `task.reworkRound` 后，同一命令真实 exit 0（83/83 pass）。