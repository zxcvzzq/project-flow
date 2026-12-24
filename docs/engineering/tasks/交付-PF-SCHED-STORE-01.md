---
title: 交付记录 · PF-SCHED-STORE-01 离线调度器事件账本、CAS 幂等、Claim 租约恢复与全量独占锁
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-sched-store-01 (DSH subagent)
last_verified: 2026-12-24
verified_against: a4d4fd12587f3dc79acca049d9c86b40494d1a41
---

# 交付记录：PF-SCHED-STORE-01

## 一句话结果

按 `SCHED-CONTRACT.md` §4 实现 `src/core/scheduler-store.ts`（append-only 事件账本 + CAS/幂等 + 损坏行号定位、claim/lease 生命周期与纯观测恢复检测、OP-008 全量独占锁）并通过 37 个离线测试（含 8 个子进程真实并发争用）；同一测试先红 exit 1 → 后绿 exit 0，定向回归 73/73 pass、typecheck 与 docs:check exit 0；获 lead `RUN_FULLCHECK` 授权后在 pre/mid/post `ps` 采样确认独占无并发下完整运行 `/usr/bin/time -p npm run check` 一次，exit 0（2732/2732 pass，0 fail，0 cancelled），交付状态 READY_FOR_REVIEW。

## 变更文件

`src/core/scheduler-store.ts`
`tests/scheduler-store.test.ts`
`docs/engineering/tasks/交付-PF-SCHED-STORE-01.md`
`docs/engineering/evidence/PF-SCHED-STORE-01/C1-event-journal.md`
`docs/engineering/evidence/PF-SCHED-STORE-01/C2-claim-lease-recovery.md`
`docs/engineering/evidence/PF-SCHED-STORE-01/C3-full-check-lock.md`
`docs/engineering/evidence/PF-SCHED-STORE-01/C4-tests-and-full-check.md`
`docs/engineering/evidence/PF-SCHED-STORE-01/C5-scope-and-delivery.md`
`docs/engineering/evidence/PF-SCHED-STORE-01/red-before.log`
`docs/engineering/evidence/PF-SCHED-STORE-01/green-scheduler-store.log`
`docs/engineering/evidence/PF-SCHED-STORE-01/green-targeted.log`
`docs/engineering/evidence/PF-SCHED-STORE-01/typecheck.log`
`docs/engineering/evidence/PF-SCHED-STORE-01/docs-check.log`
`docs/engineering/evidence/PF-SCHED-STORE-01/full-check.log`
`docs/engineering/evidence/PF-SCHED-STORE-01/full-check.exit`
`docs/engineering/evidence/PF-SCHED-STORE-01/full-check-ps-pre.txt`
`docs/engineering/evidence/PF-SCHED-STORE-01/full-check-ps-mid.txt`
`docs/engineering/evidence/PF-SCHED-STORE-01/full-check-ps-post.txt`
`docs/engineering/evidence/PF-SCHED-STORE-01/attempt1-tool-timeout-full-check.log`
`docs/engineering/evidence/PF-SCHED-STORE-01/attempt1-tool-timeout-ps-pre.txt`
`docs/engineering/evidence/PF-SCHED-STORE-01/attempt1-tool-timeout-ps-mid.txt`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS（本执行器自测） | 导出常量/错误类/类型与 11 码、init/open、withLock+fsync 追加、canonical payload 幂等、EVENT_CONFLICT、CAS_CONFLICT、截断/损坏/seq 断号精确 lineNumber、原子快照/升级单；18 个测试。详见 `C1-event-journal.md`。 |
| C2 | PASS（本执行器自测） | claim 0o600/LEASE_CONFLICT、renew 错 token 拒绝并延长、release 仅 token 匹配删除、list 排序、inspectStaleClaims 三类原因 + 固定三步 + quarantineLateOutput + 不删文件；7 个测试。详见 `C2-claim-lease-recovery.md`。 |
| C3 | PASS（本执行器自测） | 0o600 O_EXCL、外部测试进程探测、损坏锁 FULL_CHECK_LOCK_CORRUPT 不删、异 UID/活进程/未满 300s 拒绝、同 UID+死 PID+>=300s 单次回收并记 reclaimedStale、token 核验释放不掩盖原错、双子进程互斥；11 个测试。详见 `C3-full-check-lock.md`。 |
| C4 | PASS（本执行器自测） | 同一测试红 exit 1 → 绿 exit 0（37/37）；定向回归 73/73 pass；typecheck、docs:check exit 0；6 子进程 CAS 争用仅 1 胜者 + 2 子进程锁争用仅 1 胜者；零交叉导入守卫；OP-008 独占 `/usr/bin/time -p npm run check` exit 0，2732/2732 pass、0 fail、0 cancelled，pre/mid/post `ps` matches=0/12（仅本次）/0。详见 `C4-tests-and-full-check.md`。 |
| C5 | PASS（本执行器自测，READY_FOR_REVIEW） | 写集严格落在 allowed_paths 4 类内；任务包/判据/合同/既有源码未改；task validate / task preflight / receipt check / delivery check --base=<base> --json / check-return 实测全 exit 0，见 `C5-scope-and-delivery.md`；未碰 main/gate/push。 |

## 验证证据

```bash
node --test tests/scheduler-store.test.ts        # 红: exit 1 (ERR_MODULE_NOT_FOUND) → 绿: 37/37 pass, exit 0
node --test tests/scheduler-store.test.ts tests/lock.test.ts tests/atomic.test.ts tests/job-journal.test.ts  # 73/73 pass, exit 0
npm run typecheck                                # exit 0
npm run docs:check                               # exit 0 (文档校验通过)
/usr/bin/time -p npm run check                    # OP-008 独占完整运行 exit 0 (tests 2732 / pass 2732 / fail 0 / cancelled 0; real 413.21s)
```

原件均在 `docs/engineering/evidence/PF-SCHED-STORE-01/`：`red-before.log`、`green-scheduler-store.log`、`green-targeted.log`、`typecheck.log`、`docs-check.log`、`full-check.log`、`full-check.exit`、`full-check-ps-pre.txt`、`full-check-ps-mid.txt`、`full-check-ps-post.txt`（OP-008 pre/mid/post 采样 matches=0 / 12（仅本次 check 进程树） / 0）。首次全量调用被外层工具 120s 执行上限中止、无 exit code 的原件归档为 `attempt1-tool-timeout-*`（`cancelled 104`，非测试失败、不作结论）；授权后的完整独占重跑为上述 exit 0。

## 未验证

- **跨平台**：仅在 macOS arm64 + Node v24.14.1 实测；Linux/Windows 的 `ps`/uid/权限行为未验证（注入点已提供离线确定性测试）。
- **独立只读复跑**：全量门禁仅由本执行器在 lead OP-008 授权下运行一次；本轮未由 reviewer 独立复跑（归主会话/独立 auditor）。
- **Wave 2 集成不在本包**：未接 CLI/调度器状态机、未做真实模型/网络/外部执行器调用（non-goal）。
- **独立审计、gate、验收**：归主会话/独立 auditor，本执行器未运行也未代写结论。

## 自决记录

- 决定：`initSchedulerStore` 省略 `initialEvent` 时只创建空的 `sched-events.jsonl`（0 行），不伪造随机 eventId；提供 `initialEvent` 时写 `scheduler_initialized` 作为 seq/stateVersion=1。理由：可选输入不该生成不可复现的隐式事件。影响：调用方从 stateVersion 0 起 CAS 追加。
- 决定：同 eventId 幂等命中优先于 CAS 校验（按合同 ①→③ 顺序），幂等返回当前最新 `stateVersion` 与原事件记录。理由：重试旧事件不应因后续版本增长被误报 CAS_CONFLICT。影响：同 eventId+同 canonical payload 永远不重写。
- 决定：`renewTaskLease` 错 token 抛 `LEASE_NOT_FOUND`（details.reason=token_mismatch），`releaseTaskLease` 错 token/不存在返回 false；`claimTaskLease` 遇到已存在但不可解析的租约文件保守抛 `LEASE_CONFLICT` 不覆盖。理由：11 个稳定码中没有独立 TOKEN_MISMATCH 码，不误删/误覆盖优先。
- 决定：`writeStateSnapshot` 与 `writeEscalationFile` 用 `writeFileAtomic(..., {force:true})` 允许重建/更新（升级单需记录 resolved 状态）；两者仍为原子写并返回绝对路径。
- 决定：`withLock` 使用 waitMs=2000、staleMs=10min、breakStale=true，LockError 统一映射 `LOCK_BUSY`；claims/init 使用同目录独立锁 `claims.lock`/`init.lock`。
- 决定：默认 `probeActiveTestProcs` 用 `ps -eo pid=,ppid=,command=` 扫描 test-runner 形态并排除自身/祖先/同 test-runner 兄弟，避免在 `node --test` 内正常调用时自锁；探测不可用返回空。所有测试用注入 probe 保证离线确定性。
- 决定：`releaseFullCheckSlot` 对缺失/损坏/错 token/IO 异常返回 `{released:false, reason}` 而不抛出，确保 finally 中调用不掩盖原错（OP-009）；文件权限经 `chmodSync(path, 0o600)` 在原子写后固定。
- 决定：首次全量调用被外层 `run_code` 120s 上限中止（无 exit code、日志 `cancelled 104` 非测试失败），原件保留为 `attempt1-tool-timeout-*` 并在 C4/回执如实记录，不作门禁结论；随后以 600s 预算且 pre 采样 0 并发完整重跑一次得 exit 0。理由：OP-008 只接受完整独占的 exit 结果，同时不掩盖真实运行记录。

## 需要人工复核

- lead 复核 OP-008 独占全量门禁记录：`full-check.log`、`full-check.exit` 与 pre/mid/post `ps` 采样（matches=0/12（仅本次 check 进程树）/0），以及 `attempt1-tool-timeout-*` 如实记录的工具 120s 超时中止（无 exit code，不作门禁结论）；并复跑 `check-return` 与 `delivery check`。
- 复核 `renewTaskLease` 错 token 采用 `LEASE_NOT_FOUND`（无专用 token 错码）是否接受；若合同期望他码需 lead 裁决。
- 正式 gate、独立审计（L2）与批次验收由主会话/独立 auditor 执行；本回执仅 READY_FOR_REVIEW。

## 需要决定

无新增

## 经验系统交付检查

- 采纳 OP-008（独占全量门禁）：实现 full-check 独占槽 + 外部测试进程探测；全量 check 严格按 lead 串行授权执行。
- 采纳 OP-009（临时锁及时释放、finally 不掩盖原错）：journal/claims 锁由 withLock finally 清理；releaseFullCheckSlot 全路径收敛返回不抛出。
- 采纳 OP-003（worktree 共享与局部隔离）：所有状态仅落显式 `<stateDir>`；projectKey 复用 `resolveProjectKey`/`deriveProjectKey`，不写主仓工作树。
- 拒绝 L-001（跨入口判定一致性）：本包为单点持久化存储，无同输入双入口判定场景，复用既有 lock/atomic 即可。
- 拒绝 OP-012（预算接线）：属 Wave 1C 执行层，本存储包不调预算闸。
- operator 三源记录：命中 OP-008/OP-009/OP-003；project 命中 L-001（已拒绝）；kit.state=unavailable（启动包通用经验目录不存在，未检索，不称无匹配）。
- 新增：无新增（`## 本次发现` 写「无新增」）。

## 本次发现

无新增
