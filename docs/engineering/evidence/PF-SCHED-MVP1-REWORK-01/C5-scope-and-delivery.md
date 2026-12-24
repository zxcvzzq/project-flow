# C5 写集、机械自检与交付提交证据

- 冻结基线 `S_REWORK = 00253a705f4f28a06f9212d241ee5809f871a442`（tree `ff551d6899bb68ee744fc1acc0ae03cadceeadad`）；开工 HEAD 等于该提交且工作树 clean。
- 候选实现提交 `D0 = 8f275ef6feecef9e51e68499ea1faf73c0189e1a`（tree `a62d958ff9c4f51ad3e8123654dc9ca33dd9758b`）：仅含 `src/core/scheduler.ts`、两份 scheduler 测试与 C1–C3 证据。
- 最终交付提交 `D_REWORK`：在 D0 之后仅新增 C4/C5 证据、本回执与证据 `.gitattributes`，未再改任何源码/测试。

## 1. 极窄写集核对

命令与原始输出见 `C5-diff-name-status.log`、`C5-diff-check.log`、`C5-forbidden-diff.log`、`C5-no-mode-links.log`。

- `git -c core.quotePath=false diff --name-status --no-renames 00253a705f4f28a06f9212d241ee5809f871a442` 相对 S_REWORK 只含：
  - `M src/core/scheduler.ts`
  - `M tests/scheduler-core.test.ts`
  - `M tests/scheduler-e2e.test.ts`
  - `A docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/**`（本任务证据目录）
  - `A docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md`（本任务回执）
- 禁止路径零修改：`git -c core.quotePath=false diff --name-only S_REWORK -- src/core/scheduler-router.ts src/core/scheduler-store.ts src/core/scheduler-bridge.ts src/commands/scheduler-exec.ts src/commands/scheduler.ts src/cli.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts docs/engineering/plans docs/engineering/review docs/engineering/ledger docs/engineering/experience docs/engineering/audit package.json package-lock.json` 输出为空。
- `git diff --check S_REWORK` **exit 0**：为逐字节保留原始终端日志（含断言输出行尾空格），在允许的证据目录添加 `.gitattributes`，仅对 `*.log` 关闭空白检查（`*.log -whitespace`），不影响任何被跟踪源码/测试/合同；先例 `docs/engineering/evidence/PF-DSH-ACK-01/.gitattributes`。
- 无新依赖、无二进制（全部 UTF-8 文本）、无符号链接（`C5-no-mode-links.log` 为空）；未新增/修改 package.json、锁文件、配置。
- 仅本地提交；未 merge main、未运行 gate、未 push；未写入 `agent-runs.jsonl`。

## 2. 机械自检命令与退出码（用冻结基线 S_REWORK）

| 命令 | exit | 原始记录 |
|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --json` | 0 | `C5-task-validate.log/.exit`，errors [] warnings [] |
| `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --json` | 0 | `C5-task-preflight.log/.exit` |
| `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md --json` | 0 | `C5-receipt-check.log/.exit`，findings [] |
| `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md --base=00253a705f4f28a06f9212d241ee5809f871a442 --json` | 0 | `C5-delivery-check.log/.exit`，ok:true，taskValidate/receiptPreflight/checkReturn/gitDiffCheck 全 passed；唯一 warning 为按规则 receipt 自身不计入 actual diff 的 CR-12 提示（非 error） |
| `node src/cli.ts check-return --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md --base=00253a705f4f28a06f9212d241ee5809f871a442 --json` | 0 | `C5-check-return.log/.exit`，errors 0；同一条 receipt-自身 CR-12 warning |

说明：delivery/check-return 的 actual-changed 路径集合按 `readActualChangedPaths` 永远排除 receipt 自身，因此把回执列入 `## 变更文件` 会得到一条 warning，不是 error；按任务要求的声明结构保留该路径。

## 3. 其他已保存证据

- C1：`C1-red-green-and-reducer-fix.md`、`C1-red-directed-tests.log/.exit`（exit 1，83/80/3）、`C1-green-directed-tests.log/.exit`（exit 0，83/83）。
- C2：`C2-event-flow-and-e2e-tests.md`。
- C3：`C3-directed-and-guard-regression.md`、`C3-directed-and-guard.log/.exit`（exit 0，431/431）、`C3-typecheck.log/.exit`（0）、`C3-docs-check.log/.exit`（0）。
- C4：`C4-exclusive-full-check.md` 与 `C4-*` 原始日志；有效独占全量样本 `C4-full-check.log/.exit`（exit 0，2846/2846 pass）。

## 4. 提交与范围说明

- S_REWORK 之后的历史：`D0`（实现/测试/C1–C3 证据）→ `D_REWORK`（C4/C5 证据、回执与 `.gitattributes`）。
- 未修改任务包、任务书、既有证据/回执、审计材料或任何 forbidden paths。