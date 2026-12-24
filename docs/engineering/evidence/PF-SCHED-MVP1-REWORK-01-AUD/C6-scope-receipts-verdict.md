# C6 — 极窄写集、双侧机械自检与严格三选一结论

- 结论：**C6 满足**；本审计最终结论：**ACCEPTED**（limitation 见下）。

## 1. S_REWORK → D_REWORK 极窄写集

独立执行（原件 `logs/C6-diff-and-scope.log`、`logs/C6-diff-and-scope.exit`=0）：

```
git -c core.quotePath=false diff --name-status --no-renames 00253a705f4f28a06f9212d241ee5809f871a442 4a51fbb99c2a4a442c55e30032ccdd53fc455804
→ 58 个路径：
  M src/core/scheduler.ts
  M tests/scheduler-core.test.ts
  M tests/scheduler-e2e.test.ts
  A docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md
  A docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/**  （54 个文件）
```

- 全部严格落在 builder 任务包 5 类 `allowed_paths` 内（3 个代码/测试 + 返修回执 + 返修证据目录）；无其它源码、合同、配置或既有材料改动。
- `git diff --check S_REWORK D_REWORK` → **exit 0**。
- `git diff --raw` 变更模式仅 `100644`（M/A），`mode-120000-count=0`（无符号链接）；`git diff --numstat` 的二进制行计数 `binary-count=0`（无二进制）。
- `package.json` / `package-lock.json` / `tsconfig*` / `.flow.json` / `gate.json` / `models*.json` 的 S→D diff 为空（无新依赖/无配置篡改）。
- 返修只改 3 个代码/测试文件：`src/core/scheduler.ts`（+7/−0，仅 `case 'escalation_resolved'` 条件递增）、`tests/scheduler-core.test.ts`、`tests/scheduler-e2e.test.ts`；其余为证据/回执。

## 2. builder 机械自检独立复跑（D_REWORK 内，对 S_REWORK base）

| 命令 | exit | 关键结果 |
|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --json` | **0** | ok=true，errors=[] warnings=[]（`logs/C6-builder-task-validate.*`） |
| `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --json` | **0** | ok=true（`logs/C6-builder-task-preflight.*`） |
| `node src/cli.ts receipt check --task=...REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md --json` | **0** | ok=true（`logs/C6-builder-receipt-check.*`） |
| `node src/cli.ts delivery check --task=... --receipt=... --base=00253a70… --json` | **0** | ok=true；仅 1 条 CR-12 warning（回执自引用不在 actual diff，非 error）（`logs/C6-builder-delivery-check.*`） |
| `node src/cli.ts check-return --task=... --receipt=... --base=00253a70… --json` | **0** | ok=true，errors 0、warnings 1（同一条 CR-12 回执自引用）（`logs/C6-builder-check-return.*`） |

## 3. 本审计自身机械自检（对 PF_REWORK_AUD_SETUP_OID=`f66fdb16c778fd5370c295d5e5cfe90b3bf61a5c`）

| 命令 | exit | 关键结果 |
|---|---|---|
| `task validate --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01-AUD.task.json --json` | **0** | ok=true，errors=[] warnings=[]（`logs/C6-self-task-validate.*`） |
| `task preflight --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01-AUD.task.json --json` | **0** | ok=true（`logs/C6-self-task-preflight.*`） |
| `receipt check --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01-AUD.md --json` | **0** | ok=true，findings=[]（`logs/C6-self-receipt-check.*`） |
| `check-return --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01-AUD.md --base=f66fdb16c778fd5370c295d5e5cfe90b3bf61a5c --json` | **0** | ok=true，errors 0、warnings 1（仅 CR-12 回执自引用；evidence 全在 actual changed；`logs/C6-self-check-return.*`） |

（audit 自己的回执机械自检在上述命令实际跑完后产生原件；详见 `logs/C6-self-*`。）

## 4. 严格三选一与 limitation

- 按派单第 0 节「结论必须严格三选一 ACCEPTED / CHANGES_REQUESTED / BLOCKED」与审计 playbook，本回执 `## Review conclusion` 首词为 **ACCEPTED**；front matter `status: AUDITED`。
- 任务书 C6 另一处措辞为 `ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED`；本次以派单第 0 节优先，采用 `ACCEPTED`；limitation 明示如下（同时见回执 `## 未验证` / `## Findings` / `## 需要人工复核`）。

**limitation（完整声明）**：

1. 仅为离线确定性调度器审计：未运行真实外部模型 API、真实网络配额/外部网络、真实 DSH 宿主 `subagent` 联调、`--backend=cli-run-task` 真实外部执行器链路或 OS 级沙箱。
2. C5 全量为本审计在干净 D_REWORK 树上的一次独占样本（2846/2846 exit 0）；builder 在 D0 上的 attempt 1 曾出现既有 `deepseek-calibration-gate.test.ts` C7 R3 30s 回调超时（exit 1，原件仍在提交树）。本审计隔离复跑 3/3 通过、该测试文件 S→D 零 diff、本审计独立全量未复现；这支持环境/负载敏感 flake 判断，但无法证明该既有测试未来永不再 flake。
3. 本审计仅出具审计结论，不代替 lead 采纳、不写 gate 结论；未 commit/merge/gate/push。
4. 本审计在 D worktree 上运行时无 `node_modules`，typecheck 使用主仓已有的 `typescript` 7.0.2 可执行文件（PATH 引用，未复制/写入文件）；测试与 docs:check 用 Node 内置模块。

## 5. 结论

写集极窄且全部在 builder allowed_paths；无新依赖/二进制/符号链接；diff --check=0；builder 机械自检四项（含 check-return）与本审计自身 task validate/preflight/receipt check/check-return 均 exit 0；严格三选一结论为 **ACCEPTED**（limitation 如上）。**C6 满足**。
