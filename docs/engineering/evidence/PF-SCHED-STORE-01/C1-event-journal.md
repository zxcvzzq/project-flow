# C1 — Append-only 事件账本、CAS 幂等与损坏容错

- 任务：PF-SCHED-STORE-01（builder）
- 冻结基线：`a4d4fd12587f3dc79acca049d9c86b40494d1a41`
- 实现：`src/core/scheduler-store.ts`
- 测试：`tests/scheduler-store.test.ts`（C1 共 18 个独立 test）

## 合同实现映射

| 合同要求 | 实现位置（行号取工作树当前文件） |
|---|---|
| `SCHED_STORE_SCHEMA_VERSION = 1` | `scheduler-store.ts:35` |
| 11 个稳定错误码 + `SchedulerStoreError{code,path,lineNumber,details}` | `scheduler-store.ts:39-72` |
| `PersistedSchedulerEvent` / `AppendEventInput` / `AppendEventResult` 结构化兼容类型 | `scheduler-store.ts:75-97` |
| `initSchedulerStore` 原子写 meta + 可选初始事件；已存在即 `STATE_DIR_ALREADY_EXISTS` | `scheduler-store.ts:858-945`（`writeFileAtomic` 新建 meta/events；已有 meta 或 events 均拒绝；失败回滚已写文件） |
| `openSchedulerStore` 不存在抛 `STATE_DIR_NOT_INITIALIZED` | `scheduler-store.ts:947-956` |
| `appendEvent` 在 `withLock(<stateDir>/locks/journal.lock)` 内读取最新事件 | `scheduler-store.ts:600-651`（`withStoreLock` 见 294-315） |
| 已存在同 eventId 且 canonical payload 摘要一致 → `{action:'idempotent'}` 不写盘 | `scheduler-store.ts:612-617`（canonical JSON 排序键 + sha256，见 232-255） |
| 同 eventId 异 payload → `EVENT_CONFLICT` | `scheduler-store.ts:618-621` |
| `expectedStateVersion` 失配 → `CAS_CONFLICT` | `scheduler-store.ts:623-628` |
| 新事件写入 `seq = current + 1, stateVersion = current + 1`，追加后 `fsyncSync` | `scheduler-store.ts:629-649` |
| `readEvents` 严格逐行 JSON + seq 连续性校验，损坏/截断抛 `CORRUPT_JOURNAL` + 1-based `lineNumber`，不跳行 | `scheduler-store.ts:575-598`、`325-367` |
| `writeStateSnapshot` / `writeEscalationFile` 经 `writeFileAtomic` 原子落盘 | `scheduler-store.ts:653-668` |
| 锁冲突映射 `LOCK_BUSY`（不泄漏 LockError） | `scheduler-store.ts:294-315` |

## 验证命令与结果

```bash
$ node --test tests/scheduler-store.test.ts
ℹ tests 37
ℹ pass 37
ℹ fail 0
exit code: 0
```

原件日志：`docs/engineering/evidence/PF-SCHED-STORE-01/green-scheduler-store.log`（exit 0）。先红原件：`red-before.log`（模块未实现时 `ERR_MODULE_NOT_FOUND`，exit 1）。定向回归 `green-targeted.log` 含 lock/atomic/job-journal，共 73 tests pass / exit 0。

## 覆盖的 C1 测试（节选，均为独立离线 test）

- exports schema version, stale threshold and all 11 stable error codes（`tests/scheduler-store.test.ts:140`）
- initSchedulerStore writes meta.json and the optional initial event（:156）
- initSchedulerStore without initialEvent creates an empty openable journal（:181）
- initSchedulerStore twice rejects with STATE_DIR_ALREADY_EXISTS and preserves files（:190）
- initSchedulerStore rejects a directory that already has only sched-events.jsonl（:201）
- openSchedulerStore on a non-initialized directory throws STATE_DIR_NOT_INITIALIZED（:210）
- appendEvent appends sequential events with seq === stateVersion and single-line JSON（:217）
- appendEvent with the same eventId and canonical payload is idempotent and does not rewrite（:243，键顺序打乱仍命中同一 canonical 摘要）
- appendEvent with the same eventId and a different payload throws EVENT_CONFLICT（:263）
- appendEvent with a stale expectedStateVersion throws CAS_CONFLICT without writing（:275）
- readEvents reports a truncated tail line with its exact 1-based lineNumber（:286）
- readEvents reports a corrupt interior JSON line with its exact lineNumber（:299）
- readEvents reports a seq discontinuity with the offending lineNumber（:312）
- appendEvent refuses to write into a corrupt journal and leaves bytes unchanged（:328）
- writeStateSnapshot writes an atomic JSON cache that can be overwritten（:340，无残留 `.tmp-` 文件）
- writeEscalationFile writes atomically and rejects path traversal ids（:354）
- appendEvent rejects invalid store inputs with INVALID_STORE_INPUT（:367）
- a fresh journal lock held by a live process maps to LOCK_BUSY（:393）

## 结论

PASS（本执行器自测）：C1 的合同导出与行为均由上述测试实际执行覆盖；未发现静默跳行、覆盖初始化或丢写路径。
