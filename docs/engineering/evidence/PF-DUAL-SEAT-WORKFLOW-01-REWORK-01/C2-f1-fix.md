# C2 F1 修复：runTask 最终候选池的 review-role 只读守卫

## 根因（D0）

`assertReadOnlyEligible` 原先只在 `estimate.primary` / `estimate.agent/model/effort` 解析出的 `frozenPrimary` 和每个 `estimate.fallback` 上调用（`src/commands/run.ts:906-925`）。当 task 无 `estimate`（legacy default estimate）时，`runTask` 改由 role/profile 默认解析候选（`resolveProfile(config, profile)`，`src/commands/run.ts:870`），这些候选及其混合池完全绕过只读资格校验，导致 writable auditor/reviewer 被实际启动并完成。

## 修复

- 新增共享 helper `assertResolvedCandidatesReadOnlyEligible(config, candidates, role)`（`src/commands/run.ts:146-156`）：仅对 `role === 'auditor' || role === 'reviewer'` 生效，遍历最终 `candidates` 的每一个 alias，复用原 `assertReadOnlyEligible`（要求 `config.executors[config.models[alias].executor]?.readOnly === true`，否则抛 `RunInputError`，消息含 `is not read-only for role` 和角色）。
- 调用点在 `runTask` 最终候选确定之后、任何本次 ledger/attempt/result/spawn 副作用之前：`src/commands/run.ts:1007-1011`，位于 `runnerLedgerPaths()`（`:1019` 起）、attempt 行、receipt 与 executor 启动之前。
- 覆盖范围：无 estimate 时 `resolveProfile` 得到的 role/profile 默认候选、profile 候选池全部成员（无论 writable 在首位还是后位）；有 estimate primary/fallback 时原 `Assignment`/`Fallback assignment` 校验与错误文案保持原样（`src/commands/run.ts:906-925`），最终守卫再复核整条 chain；adaptive/v1 选择后的最终候选同样在守卫前完成（review 角色在 adaptiveSelection 入口本就拒绝，行为不变）。
- 守卫对 `dryRun`（`flow model explain`、`flow run --dry-run`）同样执行，因此 dry-run 不会把 writable review 配置当成功选择；对真实 `flow run` 在打开 ledger 前抛出 `RunInputError`，CLI exit 2 无 stack；对 `dual-seat` 由既有 catch 把含 `not read-only` 的错误映射为 `reviewer_readonly_gate`，reviewer executor 启动 0 次。
- 未做 dual-seat 单独特判；未改 CLI 参数、错误码或正常 readOnly 成功路径。

## 能力边界声明

这是 **路径/角色能力层** 的配置校验：只依据 `models.json` 中 executor 是否声明 `readOnly: true`，拒绝 auditor/reviewer 使用 writable 配置且不启动它；它不是 OS 级隔离/沙箱，也不提供系统调用、文件权限或身份签名保证。

## 证据

- 先红后绿与 7 个 no-estimate 新测试：C4-tests.md、`logs/pre-fix-red.*`、`logs/post-fix-green-targeted.*`。
- D0 反例 vs D2 行为：C3-callers-boundaries.md、`logs/c3-d0-repro.*`、`logs/c3-d2-repro.*`。
- 最终定向 148/148 与独占全量 `npm run check` exit 0（tests 2503/pass 2503/fail 0/duration 325876ms）：C5-verification-and-f2-logs.md、`manifests/targeted-tests-final.json`、`manifests/full-check-exclusive-final.json`。
