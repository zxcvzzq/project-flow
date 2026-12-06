# C1 独立源码审阅 — PF-RUN-TIMEOUT-01

- 执行时间：2026-12-06 22:41–22:50（Asia/Shanghai，UTC+08:00）
- 审计对象：`157a7a314c6f19f3e4bb601384b4de28de7ece52`（交付基线；实现提交 `51b9270b882d2b2e94ae111be7845c639e551217`）
- 审计基线：`6869379d04f42eaf6e0e23880ff7d899dfc8a71d`（builder 改动前）
- 方法：只读 `read`/`git show`/`git diff`；行号以本检出为准，未照抄任务书
- 源一致性：`git diff --stat 157a7a3..HEAD -- src/commands/run.ts tests/run.test.ts docs/DESIGN.md` 输出为空，即被审源码在 `157a7a3` 与审计 HEAD 上相同；下列行号可直接复现

## 1. 超时三条件先于退出码分流

`src/commands/run.ts:715-719`：

```ts
715:     const spawnError = result.error as (Error & { code?: string }) | undefined;
716:     const timedOut =
717:       spawnError?.code === 'ETIMEDOUT' ||
718:       durationMs >= rendered.timeoutMs ||
719:       (result.signal === 'SIGTERM' && durationMs >= rendered.timeoutMs - 1000);
```

- 条件一 `spawnError?.code === 'ETIMEDOUT'`：`run.ts:717`。只读 spawn 错误码，不读 `exitCode`，也不读 `result.signal`。
- 条件二 `durationMs >= rendered.timeoutMs`：`run.ts:718`。只读实测耗时与配置上限，不读 `exitCode`，也不读 `result.signal`。
- 条件三 SIGTERM 近上限容差：`run.ts:719`。按任务包 C1“可保留现有容差”，该项读 `result.signal`，不在“前两项不读”的约束内；容差值与旧实现相同（`-1000`）。
- 三条件整体在 `run.ts:720` 的退出码初值分流（`exitCode === 0 ? 'none' : 'other'`）与 `run.ts:722/729` 的分支之前求值。
- 耗时与退出码来源：`run.ts:702`（`durationMs = Date.now() - startedAt`）、`run.ts:703`（`exitCode = result.status ?? 1`）。

结论：**满足**。前两项独立于 `exitCode` 与 `result.signal`；三项均在退出码分流之前。

## 2. timeout 分支优先于 classifyFailure

`src/commands/run.ts:720-732`：

```ts
720:     let failure: RunAttempt['failure'] = exitCode === 0 ? 'none' : 'other';
721:     let signal = '';
722:     if (timedOut) {
...
727:       failure = 'other';
728:       signal = `executor timed out after ${rendered.timeoutMs}ms`;
729:     } else if (exitCode !== 0) {
730:       failure = classifyFailure(combined, config.retry);
731:       signal = firstMatchingLine(combined, config.retry, failure);
732:     }
```

- `if (timedOut)` 在 `run.ts:722`；`classifyFailure` 只在 `run.ts:730` 的 `else if (exitCode !== 0)` 分支内调用。超时一旦成立，`classifyFailure` 不会被调用（超时优先于输出文本分类）。
- 超时分支写 `failure = 'other'`（`run.ts:727`），signal 为含配置毫秒数的 `executor timed out after ${rendered.timeoutMs}ms`（`run.ts:728`）。
- 真实 `exitCode`/`durationMs` 保留：`run.ts:912` 的 `outcome` 直接取未改写的 `exitCode`、`durationMs`，`run.ts:913` 原样放入 attempt。

结论：**满足**。

## 3. 非零退出交付封存分支带 `!timedOut` 守卫

`src/commands/run.ts:874`：

```ts
874:     } else if (!timedOut && newContract) {
```

该 `else if` 的第二分支（普通非零退出的新合同产物封存）带有 `!timedOut`；超时尝试无论退出码都不进入封存。分支内注释 `run.ts:878-879` 明确“超时尝试永不封存”。

结论：**满足**。实际行号 `run.ts:874`，与任务书预期 `:874` 一致，但本记录是逐行读取本检出的结果。

## 4. 改动范围复核

`git diff 6869379d04f42eaf6e0e23880ff7d899dfc8a71d 157a7a314c6f19f3e4bb601384b4de28de7ece52 -- src/commands/run.ts` 只有 3 个 hunk：

1. `run.ts:711-719`：补注释、把 `durationMs >= rendered.timeoutMs` 并入 `timedOut`；
2. `run.ts:722-732`：把 timeout 判断提到退出码分流之前（原实现只在 `exitCode !== 0` 内检查）；
3. `run.ts:874`：封存分支加 `!timedOut`。

未改 `FailureKind`、`DeliveryFailure`、模型选择、报告结构或台账字段（`src/core/models.ts` 不在 diff 内）。

## 5. 独立反例核验

在仓外重放 base `6869379` 的旧逻辑（`regression.md` §3）得到：同一 SIGTERM→exit 0 形态下旧逻辑 `signal='Receipt is missing or empty.'`、`deliveryFailure='missing_receipt'`；若磁盘已有合法回执，旧逻辑直接 `ok=true / delivered=true / failure='none'`（把超时当成功）。新逻辑两种形态均为 `failure='other'`、signal 含 `500ms`、`delivered=false`、`ok=false`、无 `deliveryFailure`。反例与新行为均由原始 JSON 输出保留，未只报通过样本。

## 结论

C1 **满足**。未发现 P0/P1/P2 源码缺陷；墙钟边界与跨平台信号属残留风险，记录在 `../tasks/交付-PF-RUN-TIMEOUT-01-AUD.md` 的“未验证”。
