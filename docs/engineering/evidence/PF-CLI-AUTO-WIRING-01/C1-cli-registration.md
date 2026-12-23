# C1 · 五项 CLI 入口统一注册（src/cli.ts 单写者）

- 任务：PF-CLI-AUTO-WIRING-01
- 基线：S_W2 = `376e85834cf0da4eb1a829e046251ff7a00a5b35`
- 写集：仅 `src/cli.ts`（git diff --stat: 1 file changed, 55 insertions(+), 2 deletions(-)）；未触碰 `src/core/**`、`src/commands/**`、`src/tools/**` 或任何既有测试。
- 仅按 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §2 导入五个 Wave 1 模块的冻结导出符号；未发现导出签名或行为违背冻结合同，未改任何 Wave 1 文件。

## 导入（src/cli.ts:159–163）

| 模块 | 冻结导出符号 | 导入 |
|---|---|---|
| `src/commands/delivery-check.ts` | `DELIVERY_USAGE`, `runDelivery` | 已导入 |
| `src/commands/task-preflight.ts` | `TASK_PREFLIGHT_USAGE`, `runTaskPreflight` | 已导入 |
| `src/commands/evidence-manifest.ts` | `EVIDENCE_MANIFEST_USAGE`, `runEvidenceManifest` | 已导入 |
| `src/commands/exec-contract.ts` | `CONTRACT_USAGE`, `runContract` | 已导入 |
| `src/commands/receipt.ts` | `RECEIPT_USAGE`, `runReceipt` | 已导入 |

## 路由（逐项对应合同 §2 接入位置）

- 顶层 `case 'delivery': return runDelivery(rest);` — src/cli.ts:3752
- `runTaskCommand` 内 `case 'preflight': return runTaskPreflight(rest);` — src/cli.ts:3704
- `runEvidence` 内 `case 'manifest': return runEvidenceManifest(rest);` — src/cli.ts:3167
- 顶层 `case 'contract': return runContract(rest);` — src/cli.ts:3754
- 顶层 `case 'receipt': return runReceipt(rest);` — src/cli.ts:3756
- 顶层 `flow help delivery|contract|receipt` 快捷分支（---help / -h 同样生效）— src/cli.ts:3727 / 3731 / 3735；`flow task preflight --help`、`flow evidence manifest --help` 分别由已接入的 `runTaskPreflight` / `runEvidenceManifest` 自行响应。

## Usage 更新

- `EVIDENCE_USAGE` 追加 `EVIDENCE_MANIFEST_USAGE`（src/cli.ts:291），保留 add/list/verify 原文；`TASK_USAGE` 追加 `TASK_PREFLIGHT_USAGE`（src/cli.ts:307），保留 new/validate 原文。
- 顶层 `USAGE` 的 Usage 段新增 5 项 8 行用法（src/cli.ts:355–362）；Notes 段新增 `task preflight`、`evidence manifest`、`contract`、`receipt`、`delivery` 说明（src/cli.ts:575–587）。既有 run-evidence / budget / role-view / task / evidence 等原文未删改（测试断言 `flow help` 仍含 `--run-evidence-root=<dir>`、budget 组合边界与既有命令用法）。
- `main()` 底部 `isParseArgsError` 的 usage 映射新增 delivery/contract/receipt/task preflight/evidence manifest（src/cli.ts:3851–3855）。`emitJsonError` 的 JSON 错误通道与旧分支均未改。

## 变更范围核对

- `git diff -- src/cli.ts`：55 行新增、2 行删改为 `EVIDENCE_USAGE` / `TASK_USAGE` 两个常量的原位扩写（追加新 usage），其余为导入、路由、help、USAGE 与 parse-args usage 映射。
- 既有命令分支行为、退出码、stderr 未改：见 C3 evidence 与 `tests/cli-automation-wiring.test.ts` 的 C3/OP-002 用例。
- 验证：`npm run typecheck` exit 0，详见 `logs/C3-typecheck.log`。
