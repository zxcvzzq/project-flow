# C3 交付分支隔离与记账 — PF-RUN-TIMEOUT-01

- 执行时间：2026-12-06 22:35–22:47（Asia/Shanghai）
- 对象：`157a7a314c6f19f3e4bb601384b4de28de7ece52`（`src/commands/run.ts` 与审计 HEAD 相同）
- 方法：只读控制流追踪 + 仓外探针（见 `regression.md` §3）+ 本人重跑 `tests/run.test.ts`（见 `quality.md`）

## 1. 超时路径跳过全部交付分支

超时在 `src/commands/run.ts:722-728` 先把 `failure` 置为 `'other'`，随后：

| 交付环节 | 位置 | 超时为何不进入 |
|---|---|---|
| 退出 0 回执捕获/校验 | `run.ts:733-771` | 入口条件是 `exitCode === 0 && failure === 'none'`；超时恒为 `failure='other'`，整段跳过 |
| 提交核验（requireCommit） | `run.ts:772-799` | 位于上段内部，同样跳过 |
| 升级模板校验 | `run.ts:800-815` | 位于上段内部，同样跳过 |
| `delivered=true` / `runOk=true` | `run.ts:816`、`868-872` | 位于上段内部，同样跳过 |
| check-return | `run.ts:817-867` | 位于上段内部，同样跳过 |
| 非零退出新合同产物封存 | `run.ts:874-910` | 条件为 `!timedOut && newContract`；超时被 `!timedOut` 明确挡住 |

因此超时尝试不会读回执做交付判定、不会跑提交核验/check-return、不会封存磁盘产物；`delivered`、`runOk`、`deliveryFailure` 保持本轮重置值（`run.ts:649-651`：`false/false/undefined`）。

**已有产物反例实测**（`regression.md` §3.2）：子进程先写合法回执再超时退出 0，delivery 仍 `ok=false / delivered=false / deliveryFailure` 无该键；旧 base 逻辑则 `ok=true / delivered=true`。说明隔离不是“没有产物所以碰巧失败”。

## 2. 公共报告与台账恰记一行

超时分支之后没有提前 `return/break/continue`：

- `run.ts:912` 构造 `outcome { exitCode, failure, signal, durationMs }`；`run.ts:913` `attempts.push` 一次；
- `run.ts:915-938` 走既有 `appendQuotaLedger`（quota 一行）与 `appendAgentRunLedger`（agent-runs 一行），字段结构未新增；
- 循环终止：`run.ts:940` 成功 break 不成立；`run.ts:943` auth 不成立；`run.ts:947` `if (failure !== 'quota') break` 成立，只跑一个候选，不自动回退。

探针（`regression.md` §3.3）实测：`quotaRows=1`、`agentRunRows=1`，两行均保留 `exitCode=0`、`durationMs=505`、`failure='other'`、`signal='executor timed out after 500ms'`；agent-runs 行 `delivered=false`、`ok=false`、`attempt=1`，且不含 `deliveryFailure` 字段。与 builder 回执的“恰一行、保留真实退出码与耗时”一致。

## 3. 四类既有行为兼容

`git diff 6869379 157a7a3 -- src/commands/run.ts` 仅 3 个 hunk（超时判据并入、timeout 分支上移、封存分支加 `!timedOut`），没有改动以下路径：

| 行为 | 代码位置 | 是否改动 | 本人重跑覆盖用例（`tests/run.test.ts`，52/52 通过） |
|---|---|---|---|
| 配额回退到下一候选 | `run.ts:947`（`failure === 'quota'` 才继续） | 否 | `quota failure falls back to the next candidate and writes two ledger rows on success`；`all candidates out of quota -> exhausted, CLI exits 1` |
| 认证问题立即停止 | `run.ts:943-946` | 否 | `an auth problem stops immediately, does not switch models and is not quota exhaustion` |
| 正常成功交付 | `run.ts:733-872` | 否 | `contract receipt from stdout and file channels is delivered only after validation`；`requireCommit end-to-end: committed receipt delivers; missing commit and blob mismatch do not` |
| 普通非零退出封存 | `run.ts:874-910`（仅加 `!timedOut`） | 仅守卫 | `nonzero exit with a sealed valid receipt records delivered per fact but never ok`；`nonzero exit with requireCommit and an uncommitted receipt records delivered=false` |
| 其他失败停止、不回退 | `run.ts:947` | 否 | `other failures stop without fallback` |
| 封存不泄漏到下一候选 | `run.ts:649-651` 每轮重置 | 否 | `a quota attempt that sealed a receipt does not leak delivered into the fallback attempt` |

## 4. 结构/合同兼容

- `FailureKind` 与 `DeliveryFailure` 定义在 `src/core/models.ts` / `src/commands/run.ts` 类型区；`src/core/models.ts` 不在 `6869379..157a7a3` 的 diff 内，`run.ts` 也未新增枚举值（diff 仅 3 个 hunk）。
- 台账行字段：`run.ts:915-931` 的 entry 构造未改；quota 行只含 `baseEntry + at/model/executor/outcome`，agent-runs 行仍按需追加 `deliveryFailure`。
- 人读报告 `renderRunReport`（`run.ts:986-1043`）不在 diff 内；超时走既有 `failed: <signal>` 与 `exhausted` 收尾，不出现 `Receipt expected at`（见 `regression.md` §3.1 报告字符串）。
- 交付合同/任务包解析不在 diff 内（`git diff --name-only` 只有 `src/commands/run.ts`、`tests/run.test.ts`、`docs/DESIGN.md`、证据、GEN、回执）。

## 5. 未覆盖/限制

- “磁盘已有产物”用同构探针验证，未用真实 CodeBuddy 30 分钟运行；理由与残留风险见回执“未验证”。
- 台账用仓外临时目录的 fake executor 探针读取；真实供应商的台账写入路径相同（公共函数），但未在真实远端环境重放。

## 结论

C3 **满足**：超时路径完全跳过四条交付评估与封存；恰一行公共记账并保留真实退出码/耗时；不回退；四类既有行为与结构兼容。
