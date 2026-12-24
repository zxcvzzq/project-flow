# C1 证据 · pf-sched-bridge.v1 协议与红线守卫

任务：PF-SCHED-BRIDGE-01；实现：`src/core/scheduler-bridge.ts`。

## 实现事实

- 导出 `SCHED_BRIDGE_PROTOCOL`（pf-sched-bridge.v1）、`SCHED_BRIDGE_ENV`（FLOW_SCHED_BRIDGE_CMD）、`SCHED_BRIDGE_MAX_SNIPPET_BYTES`（4096）、`SchedulerBridgeError`、`validateDispatchEnvelope`、`parseBridgeAck`、`parseDispatchOutcome`、`assertBridgeCommandSafe`、`writeManualBridgeOutbox`、`runBridgeCommand`。
- `validateDispatchEnvelope` 严格校验 schemaVersion/protocol/角色/commit OID/64 位 prompt SHA-256/超时/ID 安全；auditor/reviewer 的 `readOnly !== true` 立即抛 `SchedulerBridgeError(INVALID_ENVELOPE)`。
- `parseDispatchOutcome` 校验 transport/failureKind/usage 等字段并把 stdout/stderr 片段按 UTF-8 边界截断到 <= 4096 字节；`parseBridgeAck` 强制 sync 带 outcome、async 带 sessionRef，并核对 dispatchId。
- `assertBridgeCommandSafe` 复用 `FORBIDDEN_HOST_PORTS`（8787/8812），拦截任何独立端口数字（如 127.0.0.1:8787、localhost:8812、:8787、--port=8812），抛 `FORBIDDEN_BRIDGE_PORT`；空命令抛 `BRIDGE_BLOCKED`。
- `writeManualBridgeOutbox` 经 `writeFileAtomic` 原子写 `<stateDir>/outbox/dispatch-<dispatchId>.json`，返回内容 SHA-256；不写 `agent-runs.jsonl`。
- `runBridgeCommand` 无 bridgeCmd 且无 FLOW_SCHED_BRIDGE_CMD 时返回 `{status:"blocked", outcome.failureKind:"bridge_blocked", outcome.exitCode:null}`；有命令时经 `/bin/sh -c` 单行 stdin/stdout JSON 协议，坏 JSON/多行/dispatchId 不一致抛 `INVALID_BRIDGE_ACK`，非零退出抛 `BRIDGE_EXEC_FAILED`。

## 对应测试与结果（全部离线）

- `node --test tests/scheduler-bridge.test.ts`：31/31 通过（exit 0），日志见 `logs/green-targeted.txt` 与 `logs/green-targeted.exit`。
- 覆盖：envelope 正反例、auditor/reviewer readOnly 硬拒、sync/async/blocked/坏 JSON/多行/dispatchId 不一致、4096B 截断、8787/8812 未启动子进程即拒绝、manual outbox 原子落盘且无 agent-runs.jsonl。
- 先红原件：`logs/red-targeted.txt`（测试先于实现，`ERR_MODULE_NOT_FOUND`，exit 1）与 `logs/green-targeted.txt`（实现后 exit 0）。

## 红线自检

- 无网络调用、无真实模型/DSH 宿主调用；无 8787/8812 端口探测；无 `agent-runs.jsonl` 写入或伪造。
