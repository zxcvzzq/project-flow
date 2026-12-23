# C2 · CLI、显式 snapshot 合同与来源诚实

判据 ID：C2　独立结论：**met**（含 lead 重复 id 裁定：语义 blocked、exit 0）

## 读回 D 源码

- `src/cli.ts` 相对 S 仅 +11 行：import `runPlanner`、Usage 一行、Notes 一段 `planner intake`、`case 'planner': return runPlanner(rest)`；未改其它命令分支（`cli-diff.log`）。
- `src/commands/planner-intake.ts:116-167`：`runPlanner` → `runIntake`；仅 `parseArgs(strict:true, allowPositionals:false, options:{snapshot:string,json:boolean})`（`:144-154`），重复 `--snapshot` 手动拒绝（`:141-143`），缺 snapshot/未知 flag/位置参数 → `invalid_arguments` exit2；`--help/-h` → usage exit0。
- `src/commands/planner-intake.ts:78-101`：只对显式 `--snapshot` 路径 `statSync`（非普通文件拒绝）后 `readFileSync`，1 MiB 上限；`JSON.parse` 失败 → `invalid_snapshot`。
- `src/core/planner-intake.ts:129-176`：严格 schemaVersion=1（顶层对象、版本号严格 1、requirements/approval/plan/batch/forks 的全部字段、类型、64 位小写 hex；数组上限 1024）。该模块无 import。
- `src/commands/planner-intake.ts:103-114`：错误只有 `{schemaVersion:1,ok:false,error:{code,message}}`（--json，stdout 单行）或 stderr 文本；无 stack。

## 五类输入合同（逐类）

| 输入 | D 的 schema 行为 | 独立实跑（`independent-cli-scenarios.json`） |
|---|---|---|
| requirements | 数组，每项 id/text/sourceRef 均为 string；空/空白串→blocked（id/text/sourceRef-empty），重复 id→`duplicate-requirement-id` blocked | 空 requirements exit0 blocked `requirements-empty`（同时因 batch 引用不存在给出 `batch-unknown-requirement`）；空白三字段 exit0 blocked 对应 reasons；重复 R1 exit0 blocked [`duplicate-requirement-id`] |
| approval | 对象；`reference` 必为 string，`approvedPlanSha256` 64 位小写 hex；缺字段/类型错/大写 hex→exit2 | 缺 `approval.reference`→exit2 `invalid_snapshot`（"snapshot.approval.reference must be a string"）；空白 reference→exit0 blocked [`approval-reference-missing`]；大写 hex→exit2 |
| plan | 对象；`id` string、`sha256` 64 位小写 hex；缺字段/类型错→exit2 | 通过正例与 `plan.id=""`→exit0 blocked [`plan-id-empty`] |
| batch | 数组；每项 id/requirementId string、planSha256 64hex；空数组合法→blocked `batch-empty`；重复 id→blocked（逐项 batchChecks） | `batch=null`/错误类型→exit2；空 batch exit0 blocked；未知 requirement／摘要不等→blocked + 对应 batchChecks 项失败；重复 B1→exit0 blocked，两条 batchChecks 均 false |
| forks | 数组（可为空）；每项 id string、parentPlanSha256/sha256 64hex；重复 id→blocked（逐项 forkChecks） | 空 forks→READY；合法 fork→READY；parent 不等→blocked [`fork-parent-mismatch`]；重复 F1→exit0 blocked，两条 forkChecks 均 false；非法 sha→exit2 `invalid_snapshot` |

Lead 2026-12-23 裁定已落实：requirements/batch/forks 重复 id 是语义 blocked、exit0 且有稳定 reason 与逐项 check（不是 exit2，也不是 READY）。本席未把重复 id 当输入错要求 exit2。字段缺失/类型错/坏 JSON/非法 hex 仍是 exit2。

## 独立实跑的输入错与边界（本席自建 /private/tmp snapshot）

- 30 个场景、279 个断言全过；`node --version`=v24.14.1。独立脚本 `verify-planner-intake.mjs` 直接调用 D worktree 的 `src/cli.ts`；结果见 `independent-cli-scenarios.json`（assertions=279, failures=[], tempRemoved=true）。
- exit2（每例 stdout 单行 JSON error envelope、stderr 空、无 stack）：缺 `approval.reference`、fork sha 非 hex、大写 hex、schemaVersion=2、requirements 类型错、缺 forks、batch=null、顶层数组、坏 JSON、缺文件（`snapshot_unreadable`）、目录路径（`snapshot_unreadable`）、未知 flag/缺 snapshot/重复 snapshot/位置参数（`invalid_arguments`）。具体 message 见 JSON 的 `approval-reference-field-missing` 等场景。
- exit0 合法但 blocked：空 requirements、空白 approval.reference、approval-plan 不等、batch 空、batch 未知 requirement、batch 摘要不等、fork parent 不等、三类重复 id、空白 requirement 字段、空 plan.id；`state="blocked"` 且 reasons/subjects/checks 齐全。
- help/usage：`planner intake --help` exit0（含 `schemaVersion=1`、合同五类字段、四个诚实字段、exit 0/2、`Duplicate ids are semantic blocked`）；`planner --help` 与之同字节；`flow help` 列新命令；`planner` 无子命令 exit2。

## 来源诚实

- 正常投影恒含：`authority:"advisory-reference-only"`、`ownerConfirmationVerified:false`、`budgetAuthorized:false`、`mainPlanPreserved:true`、`approvalReferenceSource:"caller-snapshot"`（`src/core/planner-intake.ts:271-285`）。`approval.reference` 原样回显，human 明说 "caller-supplied reference only; not verified"（`src/commands/planner-intake.ts:55-56,72-74`）。
- caller 额外字段 `authority/ownerConfirmationVerified/budgetAuthorized/mainPlanPreserved/approval.verified/approval.ownerConfirmed` 不能翻转输出：独立场景 `caller-cannot-flip-honesty-flags` exit0 READY 且四字段仍为诚实值，输出无 `ownerConfirmed`。测试 `tests/planner-intake.test.ts:486-496` 同断言。
- 新模块静态扫描（`source-scan.log`）：core 无 import；command 仅 `node:fs` 的 `readFileSync/statSync` 与 `node:util` 的 `parseArgs`；无 write/spawn/net/models.json/预算/clock/random 原语，`process.*` 仅 stdout/stderr 输出与 argv。
- Node permission-model 探针（`permission-model-probe.log`）：`node --permission --allow-fs-read=<D worktree> --allow-fs-read=<snapshot> src/cli.ts planner intake --snapshot=<snapshot> --json`（未授予 fs-write）exit0、stderr 空、输出 READY；脚本只能读显式快照与 D 自身代码，进一步表明未读写外部状态。
- 未声称真实 owner 确认/签名/审批或预算可用：全部输出字段均为 advisory-reference-only / false；本审也未调用真实模型/网络/宿主。

结论：C2 met；无 P0/P1/P2。