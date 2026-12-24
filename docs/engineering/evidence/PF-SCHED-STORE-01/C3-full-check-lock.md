# C3 — OP-008 全局全量门禁独占槽

- 任务：PF-SCHED-STORE-01（builder）
- 实现：`src/core/scheduler-store.ts`
- 测试：`tests/scheduler-store.test.ts`（C3 共 11 个独立 test，含 2 个真实子进程互斥争用）

## 合同实现映射

| 合同要求 | 实现位置 |
|---|---|
| `FULL_CHECK_LOCK_STALE_MS = 300_000` | `scheduler-store.ts:37` |
| `FullCheckLockRecord{ schemaVersion:1, pid, uid, ownerId, taskId, token, acquiredAt }`、`FullCheckSlotHandle`、`FullCheckSlotInspection` | `scheduler-store.ts:120-143` |
| `acquireFullCheckSlot` 顺序：① 先调 `probeActiveTestProcs`，非空立即 `FULL_CHECK_CONTENDED`；② `openSync(lockPath, O_CREAT|O_EXCL|O_WRONLY, 0o600)`；③ EEXIST 读锁 | `scheduler-store.ts:962-1092` |
| 损坏锁 → `FULL_CHECK_LOCK_CORRUPT`，绝不自动删 | `scheduler-store.ts:429-461`（解析）+ 1030 附近（损坏分支） |
| 活进程 / 异 UID / 未满 300s → `FULL_CHECK_CONTENDED` | `scheduler-store.ts:1037-1049`（`staleEligible = uid相同 && !pidAlive && ageMs>=300000`） |
| 仅同 UID + 死 PID + `ageMs >= 300_000` 单次安全回收，旧记录挂 `handle.reclaimedStale`；回收前按 token 复核，回收后只再试一次建锁 | `scheduler-store.ts:1045-1085` |
| `releaseFullCheckSlot` 仅 token 匹配才 unlink；所有文件系统异常收敛为 `{released:false, reason}`，finally 中调用不掩盖原错（OP-009）；返回 `{released:true}` 不带 reason | `scheduler-store.ts:1094-1122` |
| `inspectFullCheckSlot` 纯观测返回 `{locked,lockPath,record,corrupt,pidAlive,ageMs}`，缺失/损坏/有效三态 | `scheduler-store.ts:1124-1155` |
| 默认外部测试进程探测：`ps -eo pid=,ppid=,command=` 扫描 test-runner 形态，排除自身、祖先与同 runner 兄弟，避免测试进程自锁；无 `ps` 或探测失败返回空列表（自决记录） | `scheduler-store.ts:463-521` |

## 验证命令与结果

```bash
$ node --test tests/scheduler-store.test.ts
ℹ tests 37
ℹ pass 37
ℹ fail 0
exit code: 0
```

原件日志：`docs/engineering/evidence/PF-SCHED-STORE-01/green-scheduler-store.log`（exit 0）。真实子进程争用用例在本机 Node v24.14.1 实跑，单个用例耗时约 0.7s（见日志）。

## 覆盖的 C3 测试

- acquireFullCheckSlot creates a 0o600 lock, inspect reports it and release removes it（`tests/scheduler-store.test.ts:546`；断言 `stat.mode & 0o777 === 0o600` 与记录字段）
- a live same-UID lock is contended even when old（:590）
- a dead lock from a different UID is contended and never reclaimed（:606）
- a dead same-UID lock younger than 300s is contended and untouched（:621；边界 299_999ms）
- a dead same-UID lock aged >= 300s is reclaimed once and recorded in reclaimedStale（:636；边界恰为 300_000ms）
- a corrupt lock throws FULL_CHECK_LOCK_CORRUPT and is never deleted（:652；非 JSON 与错误 schemaVersion 两例）
- active external test processes are rejected before a lock file is created（:677；注入 probe 返回 `4242 node --test ...`）
- releaseFullCheckSlot refuses a wrong token and preserves the lock（:698；`reason:'token_mismatch'`）
- inspectFullCheckSlot reports missing, valid and corrupt locks（:713）
- two real child processes race for the full-check slot: exactly one acquires it（:737；文件屏障同时起跑，胜者持锁 600ms，败者 `FULL_CHECK_CONTENDED`，最终锁已释放）

## 结论

PASS（本执行器自测）：O_EXCL 原子建锁、0o600 权限、外部测试进程探测、损坏锁拒绝、同 UID 死 PID 满 300s 的单次安全回收、token 核验释放与双子进程真实互斥均已实测。完整 `npm run check` 的 OP-008 独占授权由 lead 串行协调，见 C4 证据。
