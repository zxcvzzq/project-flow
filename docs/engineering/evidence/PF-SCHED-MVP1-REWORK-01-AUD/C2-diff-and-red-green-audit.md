# C2 — 源码逐行 diff 审查、纯函数守卫与独立先红后绿复现

- 证据日志：`logs/C2-red.log`、`logs/C2-red.exit`、`logs/C2-red-dir.txt`、`logs/C2-green.log`、`logs/C2-green.exit`
- 原始 diff 存档：`/private/tmp/pf-rework-audit/{scheduler,core-test,e2e-test}.diff`
- 结论：**C2 满足**

## 1. 源码 diff 逐行审查（`src/core/scheduler.ts`，+7 / −0）

`git diff S_REWORK D_REWORK -- src/core/scheduler.ts` 只有一个 hunk，位于 `applySchedulerEvent` 的 `case 'escalation_resolved'`：

```ts
// D src/core/scheduler.ts:1645-1654
escalation.status = 'resolved';
escalation.resolution = { ...resolution };
if (
  resolution.code === 'supply_rework_package' &&
  typeof resolution.reworkBatchId === 'string' &&
  resolution.reworkBatchId.trim().length > 0
) {
  task.reworkRound += 1;
}
task.status = outcome.nextTaskStatus;
```

核验事实：

- 递增仅在 `case 'escalation_resolved'` 内，条件严格为 `resolution.code === 'supply_rework_package'` 且 `reworkBatchId` trim 后非空；`typeof === 'string'` 只增加防御，不放松条件。
- `task` 来自 `requireTask(next, escalation.taskId)`，即只改被解决 escalation 对应的任务。
- 递增发生在 `escalation.status !== 'open'` 拒绝逻辑（`INVALID_TRANSITION`）之后、`task.status = outcome.nextTaskStatus` 之前；其它转移、escalation 解析与状态映射未改动。
- 改动行无 `import`、无 `node:fs`/`node:child_process`、无 `Date`/`performance`/`setTimeout`/`setInterval`/随机源；文件头注释仍声明 pure/offline，原有 `node:crypto` 的哈希导入与本次 +7 行无关。
- 重放幂等仍由函数开头的 `appliedEventIds` payload digest 校验保证（D 约 1305–1312 行）：相同 eventId 且相同 payload 直接 `return state`，不会进入 switch；不同 payload 抛 `EVENT_CONFLICT`。新分支位于该早返回之后，重复事件不可能二次递增。
- `git diff --numstat`：`src/core/scheduler.ts` 7 / 0。`node_modules` 非必需（本文件测试仅用 Node 内置模块）。

## 2. 测试变更审查（不得弱化既有断言、不得人工伪造 reworkRound）

- `tests/scheduler-core.test.ts`：+137 / −8。删除的 8 行只包含：`driveAuditDelivered` 旧辅助行（改为带 config 参数）、旧单测中 `state.tasks.a1.reworkRound = 2` 的伪造块，以及旧单测重构为新真实事件流测试。原断言（planner 路由、`audit_changes_requested_needs_rework_package`、suggestedActions、cap 时 lead + `rework_cap_reached`）保留在新测试中。
- 新增 core 测试：真实 reducer 事件流 0→1→2→第 3 次 `CHANGES_REQUESTED` 命中 lead/cap；`maxReworkRounds=0` 首次拒绝；6 种非 supply + 缺/空白/空 reworkBatchId 不递增；同 eventId 重放幂等与冲突。
- `tests/scheduler-e2e.test.ts`：+202 / −0（纯新增，不动既有断言）。新增真实 CLI 事件路径测试：0→1→2→第 3 次 `CHANGES_REQUESTED` → escalated_lead + `rework_cap_reached`；`--max-rework=0`；6 种非 supply；缺失/空白 reworkBatchId。
- 机械检查：在 S→D diff 里 `grep '^+.*reworkRound.*='` 只命中测试标题，无任何 `reworkRound` 写赋值；亦无 `state.tasks[...].reworkRound` 篡改。

## 3. 独立先红后绿复现

### 3.1 先红（旧实现 + D 新测试）：exit 1

按 C2 要求在系统临时目录重建：`git archive S_REWORK=00253a70…` → `/tmp/pf-rework-red-vDLtTV`（S 的 `scheduler.ts` blob `966fe943…`，sha256 `2125d768…`），并只拷入 D 的 `tests/scheduler-core.test.ts`、`tests/scheduler-e2e.test.ts`（见 `logs/C2-red.log` 头与 `logs/C2-red-dir.txt`），然后运行：

```
cd /tmp/pf-rework-red-vDLtTV && node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts
→ NODE_TEST_EXIT=1
ℹ tests 83 / pass 80 / fail 3
✖ C2/F-01 real audit CHANGES_REQUESTED event flow increments reworkRound and reaches the cap without state forgery
✖ C2/F-01 replaying the same escalation_resolved eventId and payload keeps reworkRound unchanged
✖ C2/F-01 real CLI rework flow increments reworkRound 0->1->2 then caps the third CHANGES_REQUESTED at lead
```

失败断言为 `actual: 0, expected: 1`（`reworkRound` 未递增），先红真实成立。原件：`logs/C2-red.log`、`logs/C2-red.exit`（`1`）。

### 3.2 后绿（干净 D_REWORK 树，同一命令）：exit 0

```
cd /Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-rework-aud
# HEAD=4a51fbb… tree=a52bffb… pre-status: 0 entries；scheduler.ts sha256 4cf464ec…
node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts
→ NODE_TEST_EXIT=0
ℹ tests 83 / pass 83 / fail 0 / cancelled 0 / skipped 0
ℹ duration_ms 74583.476583
# post-status: 0 entries
```

原件：`logs/C2-green.log`、`logs/C2-green.exit`（`0`）；workspace 仍 clean。

### 3.3 builder 落仓原始日志

D_REWORK 提交树中（`git show D:docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-*`）已持久化：

- `C1-red-directed-tests.log` + `.exit` = **1**：tests 83 / pass 80 / fail 3，同一组 3 个 F-01 测试失败；
- `C1-green-directed-tests.log` + `.exit` = **0**：tests 83 / pass 83 / fail 0。

## 4. 结论

源码仅 7 行条件递增（纯函数、无 IO/壁钟/定时器、仅在目标 case、重放幂等）；测试只增强不弱化，移除了人工改写 `reworkRound`；独立临时树先红 83 tests / 3 fail 且旧实现 exit 1；干净 D_REWORK 树同命令 exit 0（83/83）；builder 原始日志在提交树中持久化。**C2 满足**。
