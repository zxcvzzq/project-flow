# C2 — Claim/Lease 生命周期与崩溃恢复检测原语

- 任务：PF-SCHED-STORE-01（builder）
- 实现：`src/core/scheduler-store.ts`
- 测试：`tests/scheduler-store.test.ts`（C2 共 7 个独立 test）

## 合同实现映射

| 合同要求 | 实现位置 |
|---|---|
| `ClaimLeaseRecord` / `StaleClaimRecoveryItem` 精确字段形状 | `scheduler-store.ts:99-118` |
| `claimTaskLease`：`withLock(<stateDir>/locks/claims.lock)` 保护；`<stateDir>/claims/<taskId>.claim.json` 0o600 原子写；同任务未释放即 `LEASE_CONFLICT` | `scheduler-store.ts:674-726`（`writeFileAtomic` + `chmodSync(0o600)`） |
| `renewTaskLease`：核验 token 后才延长 `leaseExpiresAt`；缺失/错 token → `LEASE_NOT_FOUND`（details.reason=`token_mismatch`），原文件不动 | `scheduler-store.ts:728-764` |
| `releaseTaskLease`：仅 token 匹配才 unlink，返回 boolean；不匹配/不存在返回 false 且不删文件 | `scheduler-store.ts:766-790` |
| `listClaimLeases`：列出 `.claim.json`，按 taskId 排序，空目录返回 `[]` | `scheduler-store.ts:792-815` |
| `inspectStaleClaims({now,isPidAlive})`：`!isPidAlive(ownerPid)` 或 `now >= leaseExpiresAt` 才算 stale；区分 `pid_dead` / `lease_expired` / `pid_dead_and_expired`；固定三步 `['claim_revoked','process_reaped','worktree_frozen']` + `quarantineLateOutput:true`；纯观测不删文件 | `scheduler-store.ts:817-840` |
| 默认 PID 存活探测：`process.kill(pid, 0)`，ESRCH 判死，EPERM 不误判为死 | `scheduler-store.ts:409-423` |

## 验证命令与结果

```bash
$ node --test tests/scheduler-store.test.ts
ℹ tests 37
ℹ pass 37
ℹ fail 0
exit code: 0
```

原件日志：`docs/engineering/evidence/PF-SCHED-STORE-01/green-scheduler-store.log`（exit 0）。

## 覆盖的 C2 测试

- claimTaskLease writes a 0o600 claim file and listClaimLeases returns it（`tests/scheduler-store.test.ts:424`；断言 `stat.mode & 0o777 === 0o600` 与 `leaseExpiresAt` 精确值）
- claimTaskLease on an already leased task throws LEASE_CONFLICT and keeps the first lease（:442）
- renewTaskLease rejects a wrong token and extends the expiry for the right token（:453；错 token 后文件字节不变）
- releaseTaskLease only deletes with the matching token（:474；错 token 返回 false 且文件仍在）
- inspectStaleClaims classifies dead, expired and both while never touching leases（:488；活且未过期不输出；三步顺序与 `quarantineLateOutput` 逐项断言；观测后四个租约文件均存在）
- claim, renew and release validate inputs and missing leases（:518；`../escape` 与非法 TTL/PID 抛 `INVALID_STORE_INPUT`；缺失租约 `LEASE_NOT_FOUND`）
- listClaimLeases sorts by taskId and ignores foreign files（:532）

## 结论

PASS（本执行器自测）：claim/renew/release/list/inspect 的 token 保护、0o600 权限、租约冲突与死 PID/过期分类均由实际执行的离线测试覆盖，观测路径无删除副作用。
