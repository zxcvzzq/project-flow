# C2 证据 · 只读硬门、隔离工作树与只读审计 clone

任务：PF-SCHED-BRIDGE-01；实现：`src/commands/scheduler-exec.ts`。

## 实现事实

- `assertAllAuditorsReadOnly(modelsPath, role, profileOverride?)`：对 auditor/reviewer 解析 profile 的全部 prefer 候选别名（未依赖 task estimate），逐个检查 `config.executors[entry.executor].readOnly === true`；任一可写即 `{ok:false, code:"AUDITOR_NOT_READONLY"}`；配置读取/解析/profile 解析错误返回 `MODELS_CONFIG_ERROR`。
- `prepareBuilderWorktree`：`git worktree add --detach --quiet <stateDir>/worktrees/<taskId>-<claimShort> <setupCommit>`，不切换或移动主仓分支/HEAD，返回 head 与 baselineSnapshotDigest。
- `prepareAuditorReadOnlyClone`：`git clone --no-hardlinks --no-checkout` 后 `checkout --detach <targetCommit>`；独立 `.git`（与源仓 common dir 不同），用 `snapshotWorktree` 采基线与 digest。
- `verifyAuditorReadOnlyClone`：审后重采 `snapshotWorktree` + `diffSnapshots`，用 `matchesAny` 排除 allowedPaths；校验 HEAD 仍为 clone.head/targetCommit；用 `parseReviewConclusion` 解析三选一审计结论，失败给出 conclusionError。
- `runPostBuilderMechanicalCheck`：先校验 `gitHeadOf` 是 setupCommit 的严格后代且 `gitWorktreeClean === true`，再真实调用既有 `runDeliveryCheck`（task validate、receipt preflight、check-return、git diff --check），保留 rawReport。

## 对应测试与结果（全部离线，临时 git 仓）

- 31/31 通过（exit 0）：`tests/scheduler-bridge.test.ts`，日志 `logs/green-targeted.txt`。
- 覆盖：无 estimate 可写 auditor/reviewer 被 `AUDITOR_NOT_READONLY` 硬拒；全只读池/role mapping 通过；builder worktree 为 detached 且主仓 HEAD/分支不变；auditor clone 与源仓 common dir 不同；审后篡改/HEAD 移动被检出；allowedPaths 内写入与合法 `ACCEPTED_WITH_LIMITATION` 被接受；非法/缺失审计结论报错；mechanical check 对非严格后代与 dirty worktree 失败且 rawReport 证明调用了 runDeliveryCheck。
- 回归：`tests/dual-seat.test.ts` 等定向回归共 208/208 通过，日志 `logs/targeted-regressions.txt`。

## 红线自检

- 未修改 `src/core/dual-seat.ts`、`src/commands/run.ts`、`src/commands/delivery-check.ts` 等既有模块；仅调用其导出。
- auditor/reviewer 的 clone 与 builder 工作树独立；任何审计角色在副作用前过 readOnly 门。
