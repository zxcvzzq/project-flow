---
title: 交付记录 · PF-CLI-PROGRESS-01 只读离线进度概览汇总 CLI（flow progress）
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-cli-progress-01
last_verified: 2026-12-24
verified_against: 2d3831d6f4eeb523e41fe1be91fdfbf9d9334698
---

# PF-CLI-PROGRESS-01 交付记录

## 一句话结果

在冻结基线 S=2d3831d6f4eeb523e41fe1be91fdfbf9d9334698 上新增纯投影核心 `src/core/progress.ts`、只读命令层 `src/commands/progress.ts`、`src/cli.ts` 最小接线与 36 个离线测试，实现只读离线 `flow progress`；定向回归 221/221、`npm run typecheck`、`npm run docs:check` 与 OP-008 独占 `npm run check`（2695/2695）全部 exit 0，已本地提交 D 待 lead 独立审计，状态 READY_FOR_REVIEW。

## 变更文件

- `src/core/progress.ts`
- `src/commands/progress.ts`
- `src/cli.ts`
- `tests/progress.test.ts`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/C1-cli-and-contract.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/C2-plan-and-task-projection.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/C3-reviews-passrate-readonly.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-docs-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-full-check-mid-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-full-check-post-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-full-check-pre-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-full-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-green-after-impl.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-progress-tests-attempt1-failed.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-red-before-impl.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-targeted-regression.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-typecheck.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-scope-diff-name-status.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-diff-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-task-validate.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-task-preflight.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-receipt-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-delivery-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-check-return.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C5-scope-check.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足（待 lead 复核） | 新增纯核心 `src/core/progress.ts`（无 node:fs/child_process/网络/墙钟）与只读命令层 `src/commands/progress.ts`，导出 `PROGRESS_USAGE`、`runProgress(argv)`、`buildProgressReport(options)`；`src/cli.ts` 仅 +13 行（import、USAGE、Notes、help progress、case、parseArgs 回退），未改既有 USAGE/逻辑；17 个 usage 故障 + 7 个输入故障全部 exit 2 且 `--json` stdout 单行信封、stderr 空、无 stack；见 C1 evidence 与 tests 中 C1 三例。 |
| C2 | 满足（待 lead 复核） | `--tasks`/`--plan`/零参自动发现三源；围栏跳过、仅显式路径、0 引用/并列/无日期 unknown；8 态状态机、覆盖审计传播、反向对齐、交接就绪 upstreamAwaitingAdoption、dispatch ledger open attempt；wave/current/next/upcoming/summary 与 completionRate；源码零硬编码批次 ID。36 tests 全绿；真实 20261223 冒烟 6/6 completed。见 C2 evidence。 |
| C3 | 满足（待 lead 复核） | 仅扫 review 根下 `审查-*.md` 普通文件，lstat 跳符号链接记 SYMLINK_SKIPPED，缺目录记 review_dir_missing；verdict 仅取自 frontmatter strict 映射（excluded/unknown 不猜）；recent 按可证明日期降序+同日路径升序+无日期最后，mtime 无关；passRate 全字段与 unknown/partial/known 规则（分母 0→null）；unadoptedAuditReceipts 不混入分母；asOf 只读 git HEAD/GIT_OPTIONAL_LOCKS=0；重复 stdout 逐字节相等；normal/unknown/exit2 全目录 SHA-256 快照零写入。见 C3 evidence。 |
| C4 | 满足（待 lead 复核） | 36 个离线 test（>=22 独立）覆盖全部要求场景；先红 exit 1（实现前 S+测试树的同一命令）与后绿 exit 0（36/36）；定向 8 文件 221/221 exit 0；typecheck/docs:check exit 0；OP-008 前后 ps 采样 0 并发，独占 `npm run check` exit 0（2695/2695，duration_ms 420771.91125，real 421.83s）；原始日志全部落 evidence/logs。见 C4 evidence。 |
| C5 | 满足（待 lead 复核） | 相对 S 的变更严格落在 allowed_paths（4 个源码/测试文件 + evidence/** + 回执）；`git diff --check` exit 0；`task validate`、`task preflight`、`receipt check`、`delivery check --base=S --json`、`check-return --base=S` 全部 exit 0；十节 READY_FOR_REVIEW 回执 + 唯一本地提交 D（parent=S，worktree clean）；未 gate/push/merge。见 C5 evidence。 |

## 验证证据

- **先红**（实现前内容 S 导出目录 + tests/progress.test.ts）：`node --test tests/progress.test.ts` → **exit 1**，ERR_MODULE_NOT_FOUND（src/commands/progress.ts 尚未实现），duration_ms 88.865167；日志 `logs/C4-red-before-impl.log`。取得方式（上下文刷新后实现先于测试落盘，故以 S 导出 + 本任务测试等价复跑）见 C4 evidence。
- **后绿**（实现后同命令）：**exit 0**；tests 36 / pass 36 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 18522.85725 / real 18.57s；日志 `logs/C4-green-after-impl.log`。实现后首轮 6 个夹具/断言期望写错的失败日志保留 `logs/C4-progress-tests-attempt1-failed.log`（36 tests / pass 30 / fail 6）。
- **定向回归**（8 文件）：`node --test tests/progress.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts tests/e1-four-entry.test.ts tests/project-status.test.ts` → **exit 0**；221/221；duration_ms 66742.317292；real 66.79s；`logs/C4-targeted-regression.log`。
- **静态**：`npm run typecheck` exit 0（real 0.79s）；`npm run docs:check` exit 0（real 0.18s）；`logs/C4-typecheck.log`、`logs/C4-docs-check.log`。
- **OP-008 独占全量**：pre/post ps 采样匹配 0；mid 仅本任务进程链；`/usr/bin/time -p npm run check` → **exit 0**；tests 2695 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 420771.91125 / real 421.83s；`logs/C4-full-check.log`（含 pre/mid/post 采样日志）。
- **机械自检**：`node src/cli.ts task validate` / `task preflight` / `receipt check` / `delivery check --task=... --receipt=... --base=S --json` / `check-return --task=... --receipt=... --base=S` 全部 exit 0（原始输出见 `logs/C5-*.log` 与 `C5-scope-and-delivery.md`）。
- **真实仓库只读冒烟**：`node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json` → exit 0；plan 6 tasks、completed 6、completionRate value 1/percent 100、wave 1 parallel 4（见 tests 的 real-repository smoke 用例）。
- **L-001 跨入口一致**：同一临时树 CLI `--json` 输出与 `buildProgressReport({dir})` 深相等。

## 未验证

- 独立复核、独立审计、gate、合入 main 与 push 未由 builder 执行；只到 READY_FOR_REVIEW，不自称 ACCEPTED。
- 全量 `npm run check` 跑在提交前最终内容快照上；未声称提交后（D）全量绿证（若 lead 需要可另存 ignored 目录复跑）。
- 未运行 `npm run build` / 打包；本任务只要求 `npm run typecheck` 与 `npm run docs:check`（均 exit 0）。
- 仅 macOS Node v24.14.1 离线实跑；未覆盖 Windows / Linux 或其它 Node 版本。
- 未调用真实模型/网络/宿主服务（合同明确禁止，属非目标）；未做 DSH UI/插件/MCP/定时器变更。
- 先红的取得方式是“S 导出目录 + 本任务测试”的真实复跑，而非时间顺序上的先写测试后运行；请 lead 按 C4 口径复核（详见自决记录与 C4 evidence）。

## 自决记录

- 计划参数相对路径：先按进程 cwd 解析，若不存在再按 `--dir` 解析；绝对路径直接使用；候选路径用计划文档（README/PLAN 文件）的 POSIX 相对路径，便于直接传 `--plan=`。
- 同日审查冲突按“结论类”判定（ACCEPTED 与 ACCEPTED_WITH_LIMITATION 同属 adoption 类）；跨来源（直接审查/覆盖审计 lead 审查/审计回执结论）按可证明日期取最新，同日不同 outcome 类或日期不足时 unknown，不猜。
- 覆盖审计正向完成只对 builder/ops 且持非拒收交付回执生效；审计结论为 accepted 不单独完成目标（须 lead 采纳审查单）；(c) 反向对齐只用于 accepted-family 的 AUDITED 结论（negative 结论走 changes_requested/blocked 条款）。
- “未采纳审计回执”以存在该 taskId 的任意 accepted/AWL 审查记录为已采纳；scope=all 扫全部 receipts map，scope=plan 只限 plan.taskIds；不进入 passRate 分母。
- 日期解析复用 `parseProvableVersionDate`：`dateSource` 输出 `frontmatter` / `file-name`（内部 source 值映射）；mtime 不参与。
- 回执不加入 `## 派单预算`：output_schema 固定十节，预算已在任务书呈现（沿用既有回执惯例）。
- 当前子会话 shell 未注入 `PF_SETUP_OID`；按 lead 派工绑定使用字面量 S=2d3831d6f4eeb523e41fe1be91fdfbf9d9334698 作为 `--base` 与 `git diff` 基线。
- 上下文刷新后实现先于测试落盘，先红以 S 导出 + 测试真实复跑取得；实现后首轮 6 个夹具/断言期望失败的原始日志保留不删改（见 C4 evidence）。

## 需要人工复核

- 请 lead 复核先红取得方式（S 导出目录 + 本任务 tests 的同命令真实 exit 1，而非时间顺序上的先测试）是否满足 C4 口径。
- 请 lead 复核状态机两处解释：跨来源按日期取最新/同日不同类→unknown；反向对齐仅接受 accepted-family 审计结论。
- 请 lead 按流程安排独立审计（PF-CLI-PROGRESS-01-AUD）、gate 与合入；builder 未执行 gate/push/merge。

## 需要决定

无

## 经验系统交付检查

- 采纳：**L-001**（同一临时树 CLI 与程序化入口 `buildProgressReport` 一致性用例 + 复用既有 frontmatter/receipt/agent-runs 解析口径）；**OP-002**（`--json` 成功/错误 stderr 严格空，非阻断诊断结构化进 diagnostics）；**OP-008**（全量前后 ps 采样 0 并发、mid 仅自身链、单进程独占 `npm run check`）。
- 未采纳：**OP-003**（不操作 git hooks）、**OP-009**（无封存清单/锁写入需求）、**OP-012**（不涉及预算 reserve/begin）。
- 检索状态（任务书已载）：operator.state=ok（entries=12）；project 命中 L-001；kit 不可用（06-通用经验 目录不存在，不称无匹配）。
- 新增：无新增。

## 本次发现

无新增
