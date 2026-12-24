# C1 · 八个 CLI 子命令与 src/cli.ts 最小接线

- 实现：`src/commands/scheduler.ts` 导出 `SCHED_USAGE` 与 `runSched(argv)`；`init / enqueue / tick / feedback / status / escalate / recover / cancel` 八个子命令全部组合 Wave 1 A/B/C 模块（`src/core/scheduler.ts`、`scheduler-router.ts`、`scheduler-store.ts`、`src/commands/scheduler-exec.ts`、`src/core/scheduler-bridge.ts`）。
- 接线：`src/cli.ts` 仅新增 1 行 import、USAGE 中 1 行 usage + 4 行 `sched` Notes、`help sched` 分支、`case 'sched'`、parseArgs catch 的 `if (command === 'sched') fail(error.message, SCHED_USAGE);`（`git diff a779647 -- src/cli.ts` 仅 13 行新增，0 行删除/修改既有文本）。
- 契约要点：
  - 错参/未知标志/缺必填/坏 JSON/坏日志/CAS 或事件冲突/禁连端口 → exit 2，无堆栈；运行期门禁（ENQUEUE_GATE_REJECTED、AUDITOR_NOT_READONLY、FULL_CHECK_CONTENDED、BRIDGE_BLOCKED、ESCALATION_OPENED、BUDGET_DENIED、INVALID_ESCALATION_RESOLUTION）→ exit 1；
  - `--json` 时 stdout 严格单行 JSON + 单个换行，stderr 严格为空；错误信封为 `{schemaVersion:1,ok:false,command:'sched-<sub>'|'sched',activePolls:0,error:{code,message,hint?,path?}}`；
  - 所有 JSON 报告与错误信封固定 `activePolls: 0`；实现中无 `setTimeout/setInterval/while(true)` 常驻循环（tick 为有界同步推进，`--once` 只跑一轮，默认最多 64 轮）；
  - `status`、`enqueue --dry-run`、`tick --dry-run`、`recover --dry-run` 只读；
  - tick 在派发前检查 OP-008 `full-check.lock`，被活进程持有时 exit 1 `FULL_CHECK_CONTENDED`；
  - auditor/reviewer 在克隆与 claim 之前先调用 `assertAllAuditorsReadOnly`（即使任务包无 estimate），失败 exit 1 `AUDITOR_NOT_READONLY`；
  - `feedback` 的 `event.json` 是 `DispatchFeedbackInput` 形状 + `eventId`；同 eventId 同 canonical payload 幂等（action=idempotent），异 payload exit 2 `EVENT_CONFLICT`；对 `quarantinedDispatches` 的迟到 feedback 拒绝（exit 1 `FEEDBACK_REJECTED`）。
- 证据：`tests/scheduler-e2e.test.ts`（26 个真实子进程用例中的 C1 用例）、`green-e2e.log`（exit 0，26/26 pass）、`red-before-e2e.log`（exit 1，26/26 fail）、`typecheck.exit`（0）。
- 帮助文本实测：`node src/cli.ts help sched` 与 `node src/cli.ts sched --help` 字节一致，exit 0；`node src/cli.ts help` 含新增 `flow sched` 行且既有文本未改。

复跑命令：`node --test tests/scheduler-e2e.test.ts` → exit 0（26 pass / 0 fail）。
