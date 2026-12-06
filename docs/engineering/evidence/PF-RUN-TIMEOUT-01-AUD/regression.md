# C2 独立回归 — PF-RUN-TIMEOUT-01

- 执行时间：2026-12-06 22:30–22:47（Asia/Shanghai）
- delivery 对象：`157a7a314c6f19f3e4bb601384b4de28de7ece52`
- 旧逻辑对象：`6869379d04f42eaf6e0e23880ff7d899dfc8a71d`（仅 `src/commands/run.ts` 取旧版，`tests/run.test.ts` 取 delivery 版）
- 临时目录：仓库之外 `mktemp -d "${TMPDIR:-/tmp}/pf-run-timeout-audit.XXXXXX"`；两个 `git worktree`+`node_modules` 只读 symlink；用后 `git worktree remove --force` ×2、`git worktree prune`，主工作区 `git status --porcelain -uall` 始终 0 行
- builder 证据只作比对，不充当本记录的运行输出

## 1. delivery 绿（仓外 worktree）

命令（cwd = `$WORK/delivery`，detached `157a7a3`）：

```
node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts
```

关键输出（exit 0）：

```
✔ PF-RUN-TIMEOUT-01: a timed-out executor that exits 0 is booked as a timeout, not a missing receipt (564.199791ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
ℹ duration_ms 1062.769333
### EXIT: 0
```

## 2. base 重放红（旧 run.ts + delivery 测试）

构造（cwd = `$WORK/base`，detached `6869379`，再 `git checkout 157a7a3 -- tests/run.test.ts`；`git status` 显示唯一差异为 `M tests/run.test.ts`，`run.ts` 保持 base 内容，sha256：delivery `d6aa5b26…`、base `4ff0958a…`）：

```
node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts
```

关键输出（exit 1）：

```
✖ PF-RUN-TIMEOUT-01: a timed-out executor that exits 0 is booked as a timeout, not a missing receipt (559.022292ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
...
  AssertionError [ERR_ASSERTION]: the signal names the configured limit
      at TestContext.<anonymous> (file:///…/base/tests/run.test.ts:1771:10)
    actual: 'Receipt is missing or empty.'
    expected: /executor timed out after 500ms/
### EXIT: 1
```

红形态即 `missing_receipt` 的旧误报文本（与计划 57 §2.3 记载的事故同文）。测试在 `run.test.ts:1771` 首次失败，尚未走到后面的 `deliveryFailure` 断言，因此另用独立探针补齐（§3）。

## 3. 独立探针（仓外，直接调用检出内 `runTask`）

探针脚本位于 `$WORK/probe-timeout.mjs`、`$WORK/probe-ledger.mjs`、`$WORK/probe-existing-artifacts.mjs`（均在仓库外），用 `CHECKOUT=…` 分别指向 delivery/base。命令：

```
CHECKOUT="$WORK/delivery" node "$WORK/probe-timeout.mjs"
```

### 3.1 标准形态（无产物）

delivery（exit 0）：

```json
{
  "attemptCount": 1,
  "exitCode": 0,
  "failure": "other",
  "signal": "executor timed out after 500ms",
  "durationMs": 585,
  "delivered": false,
  "ok": false,
  "deliveryFailure": null,
  "hasDeliveryFailureKey": false,
  "report": "Dispatch T-AUD-PROBE (role=builder, profile=probe)\n  1. fake0 / bead0 → failed: executor timed out after 500ms\nAll candidate models failed: see …/quota.jsonl; add candidates or wait for quota to recover.\n"
}
```

base（旧逻辑，exit 0）：

```json
{
  "attemptCount": 1,
  "exitCode": 0,
  "failure": "other",
  "signal": "Receipt is missing or empty.",
  "durationMs": 505,
  "delivered": false,
  "ok": false,
  "deliveryFailure": "missing_receipt",
  "hasDeliveryFailureKey": true,
  "report": "…→ failed: Receipt is missing or empty.\n…"
}
```

### 3.2 磁盘已有合法回执（C2“即使已有产物”与 C3 的隔离）

子进程先写一份可通过交付校验的回执，再在 SIGTERM 处理器内 `exit(0)`；`timeoutMs=500`。delivery（exit 0）：

```json
{ "receiptOnDisk": true, "attemptCount": 1, "exitCode": 0, "failure": "other",
  "signal": "executor timed out after 500ms", "delivered": false, "ok": false,
  "deliveryFailure": null }
```

base（exit 0）：

```json
{ "receiptOnDisk": true, "attemptCount": 1, "exitCode": 0, "failure": "none",
  "signal": "", "delivered": true, "ok": true, "deliveryFailure": null }
```

旧逻辑把“已超时但已有产物”的尝试记为成功；新逻辑仍 `ok=false / delivered=false`，且不设 `deliveryFailure`。这是本次修复的必要性反例，保留原始 JSON，不只报绿样本。

### 3.3 台账恰一行、保留退出码与耗时

`probe-ledger.mjs` 在 delivery 上输出（exit 0）：

```json
{
  "quotaRows": 1,
  "agentRunRows": 1,
  "quotaRow": [{ "exitCode": 0, "failure": "other", "signal": "executor timed out after 500ms", "durationMs": 505, … }],
  "agentRunRow": [{ "exitCode": 0, "failure": "other", "signal": "executor timed out after 500ms",
                    "durationMs": 505, "attempt": 1, "delivered": false, "ok": false, … }]
}
```

同一探针在 base 上 `agentRunRow` 带 `"deliveryFailure": "missing_receipt"`（旧误报），delivery 行无该字段。

## 4. 宿主 `spawnSync` 形态（独立小探针）

```
node -e 'const {spawnSync}=require("node:child_process");const r=spawnSync(process.execPath,["-e","process.on(\"SIGTERM\",()=>process.exit(0));setInterval(()=>{},100);"],{timeout:500});console.log(JSON.stringify({status:r.status,signal:r.signal,code:r.error&&r.error.code}))'
```

输出（exit 0）：

```json
{"status":0,"signal":null,"code":"ETIMEDOUT"}
```

证明断言所述同构场景在宿主层真实成立：`status=0 / signal=null / error.code='ETIMEDOUT'`。

## 5. 断言逐项核对

| 断言 | delivery 实测 | base 实测 | 证据 |
|---|---|---|---|
| `failure='other'` | 是 | 是（但由缺回执导致） | §3.1 |
| signal 含 `500ms` | 是（`executor timed out after 500ms`） | 否（`Receipt is missing or empty.`） | §2、§3.1 |
| `deliveryFailure` 为 undefined | 是（无该键） | 否（`missing_receipt`） | §3.1 |
| `delivered=false` | 是 | 否（有产物时 `true`，§3.2） | §3.1/§3.2 |
| 报告无 missing receipt | 是 | 否 | §3.1 报告字符串 |
| 台账恰一行 | 是（quota/agent 各 1） | 是（各 1，但带误报码） | §3.3 |

## 6. 环境与限制

- 本机 macOS + Node v24.14.1；真实供应商 30 分钟超时、Windows 信号语义不在本包范围（见回执“未验证”）。
- 临时 worktree 已删除并 prune；主工作区在 C2 前后 `git status --porcelain -uall` 均为 0 行。
- 探针与原始日志留在仓外 `$WORK`；本文已贴关键原始 JSON/测试输出，未只写结论。

## 结论

C2 **满足**：delivery 绿、base 旧逻辑实跑红（exit 1，missing_receipt 形态），并有独立探针补足断言与“已有产物”反例。
