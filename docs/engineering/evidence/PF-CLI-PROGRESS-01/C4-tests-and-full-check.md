# C4 · 离线测试、首红/后绿原件、定向回归与 OP-008 独占全量门禁

- 任务：PF-CLI-PROGRESS-01；冻结基线 S = `2d3831d6f4eeb523e41fe1be91fdfbf9d9334698`；工作树 `.worktrees/pf-cli-progress-01`；Node v24.14.1 (darwin)。
- 新增 `tests/progress.test.ts`：36 个独立 `test()`；仅用 Node 内置 `node:test`/`node:assert` + 临时目录/临时 git 仓；无网络、无真实模型、无新依赖。覆盖 C4 要求的全部场景（见下）。

## 1. 首红（exit 1）→ 后绿（exit 0）同一命令 `node --test tests/progress.test.ts`

**过程事实（如实记录）**：本会话发生上下文刷新时，`src/core/progress.ts` / `src/commands/progress.ts` 已先于测试文件落盘（02:14–02:15 vs 测试约 02:22）。为取得"实现前"的同一命令首红，使用 `git archive 2d3831d6... | tar -x -C /tmp/pf-progress-red-base` 导出 S，仅拷入本任务 `tests/progress.test.ts`（即实现前内容 + 新测试的等价状态）实跑：

- 命令：`cd /tmp/pf-progress-red-base && node --test tests/progress.test.ts`
- 结果：**exit 1**；`ERR_MODULE_NOT_FOUND: Cannot find module '.../src/commands/progress.ts'`；`duration_ms 88.865167`；`real 0.13`。
- 原始日志：`logs/C4-red-before-impl.log`（未改写）。
- 随后在恢复实现后的工作树，同一命令：**exit 0**；tests 36 / pass 36 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 18522.85725；real 18.57s。原始日志：`logs/C4-green-after-impl.log`。
- 说明：首红不是在时间顺序上先于实现写入时运行；它是同一命令在同一"实现前内容"（S + 本任务测试）上的真实失败输出。请 lead 复核该取得方式是否满足先红后绿口径。实现后首轮运行因 6 个夹具/断言期望写错而失败（tests 36 / pass 30 / fail 6）的原始日志保留为 `logs/C4-progress-tests-attempt1-failed.log`；修正期望后第二轮 36/36 全绿。

## 2. 定向回归（C4 指定 8 文件）

命令：
`node --test tests/progress.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts tests/e1-four-entry.test.ts tests/project-status.test.ts`

结果：**exit 0**；tests 221 / pass 221 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 66742.317292；real 66.79s。日志 `logs/C4-targeted-regression.log`。

## 3. 静态校验

- `npm run typecheck` → **exit 0**（tsc --noEmit；real 0.79s）。日志 `logs/C4-typecheck.log`。
- `npm run docs:check` → **exit 0**（文档校验通过；real 0.18s）。日志 `logs/C4-docs-check.log`。

## 4. OP-008 独占全量 `npm run check`

- 运行前采样 `logs/C4-full-check-pre-ps.log`（2026-12-23T18:21:38Z）：匹配 `node --test|npm (run )?(test|check)|npm test` 的进程 **0**，无并发测试进程。
- 运行中采样 `logs/C4-full-check-mid-ps.log`（18:21:58Z）：仅本次自身进程链（bash → /usr/bin/time → npm run check → npm test → node --test tests/...），无其它测试。
- 运行后采样 `logs/C4-full-check-post-ps.log`（18:28:46Z）：匹配 **0**。
- 命令：`/usr/bin/time -p npm run check`（= `npm run typecheck && npm test`；test = `node --test tests/*.test.ts`），cwd=工作树。**exit 0**；tests 2695 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 420771.91125；real 421.83s。
- 原始日志 `logs/C4-full-check.log`（包含 tsc --noEmit 与全量测试输出，末行 `FULL_CHECK_EXIT=0`）；运行在提交前的最终内容快照上，未声明提交后全量。

## 5. 测试覆盖清单（36 tests）

- help：`C1: --help, -h and flow help progress ...`；纯函数两例。
- 计划：`--tasks` 顺序/去重、`--plan` 文件/目录/围栏跳过/0 引用 unknown、零参自动发现 5 例（最新唯一、同日并列、含无日期、0 候选、单个无日期）。
- 生命周期：真实 CLI 子进程 6 步（0/6 四并行 ready → 并行中段 → Wave2 ready + upstreamAwaitingAdoption → 审计 ready → AUDITED 待 lead 采纳 → lead ACCEPTED 6/6 + covering_audit_adopted）。
- 成对：`targets_lead_reviewed` 反向对齐、CHANGES_REQUESTED 传播、BLOCKED 传播。
- agent-runs：open queued → in_progress；已 ended 不 in_progress；坏行容错并记 diagnostics。
- unknown：环依赖（dependency_cycle）、坏任务包（invalid+missing）、坏回执（receipt_frontmatter_invalid）、无回执但 accepted（accepted_without_receipt）、同日冲突（same_day_review_conflict）。
- 审核单：日期/路径/无日期/mtime 无关排序、默认 5 与 limit 切片、scope plan|all、审 plan unknown → plan_unknown、缺 frontmatter → partial、0 决定 → unknown/null（非 0/NaN）、缺 review 目录、未采纳审计回执不进通过率、符号链接跳过（review + plan candidate）。
- 确定性/只读：同树两次 stdout 逐字节相等、asOf=git HEAD 或 unknown；normal/unknown/exit2 三路径（含 .git）全目录 SHA-256 快照零差异。
- 真实仓冒烟：next-phase-20261223 → 6/6 completed、wave1 parallel 4 tasks、源码无硬编码批次 ID / 无 wall clock / 核心不 import node:fs|child_process / 无 progress.json|status.yaml。
- C1 负例：17 个 usage 故障 + 7 个输入故障（缺/非目录/不可读 dir、缺失/非 UTF-8/空目录 plan、缺失显式 task package）全部 exit 2、`--json` stderr 空、单行错误信封、无 stack。
- L-001：CLI JSON 与 `buildProgressReport` 程序化入口同一树深相等；文本模式摘要。

## 6. 全部原始日志

`logs/C4-red-before-impl.log`、`logs/C4-green-after-impl.log`、`logs/C4-progress-tests-attempt1-failed.log`、`logs/C4-targeted-regression.log`、`logs/C4-typecheck.log`、`logs/C4-docs-check.log`、`logs/C4-full-check.log`、`logs/C4-full-check-pre-ps.log`、`logs/C4-full-check-mid-ps.log`、`logs/C4-full-check-post-ps.log`。
