# 当前计划 · 调度器 MVP-1 / 任务面板 V2 / CI 修复 最终收口索引（2026-12-25）

- 状态：**全部最终收口任务已通过独立审计并由 lead 采纳**；第三轮 CI 修复（04）的本地审计已通过，真实 GitHub Actions `macos-latest` 结果待 push 后由 lead 用 `gh run view` 核实（见 `docs/engineering/review/审查-PF-CI-REPAIR-04-AUD-2026-12-25.md`）。
- 当前默认计划只计入下表 **6 项最终任务**（全部 `completed`，`flow progress --review-scope=plan` 应显示 6/6、100%）。
- 之前各版的原始施工任务与已经被返修后续取代的 `CHANGES_REQUESTED` 审计，保留在 git 历史与 `docs/engineering/` 中，但**不再属于当前阶段默认计划**，面板不再显示它们的旧审核单/未采纳回执。

## 当前默认计划（6 项，最终收口）

| 来源 | 任务 ID | 角色 | 任务包 | 正式任务书 |
|---|---|---|---|---|
| 调度器 F-01 返修 | `PF-SCHED-MVP1-REWORK-01` | builder | `docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json` | `docs/engineering/tasks/任务书-PF-SCHED-MVP1-REWORK-01.md` |
| 调度器 F-01 返修复审 | `PF-SCHED-MVP1-REWORK-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-SCHED-MVP1-REWORK-01-AUD.md` |
| 面板 V2 F-01 返修 | `PF-TASK-PANEL-V2-01-REWORK-01` | builder | `docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json` | `docs/engineering/tasks/任务书-PF-TASK-PANEL-V2-01-REWORK-01.md` |
| 面板 V2 F-01 返修复审 | `PF-TASK-PANEL-V2-01-REWORK-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md` |
| CI 修复（第三轮） | `PF-CI-REPAIR-04` | builder | `docs/engineering/tasks/PF-CI-REPAIR-04.task.json` | `docs/engineering/tasks/任务书-PF-CI-REPAIR-04.md` |
| CI 修复（第三轮）独立审计 | `PF-CI-REPAIR-04-AUD` | auditor（只读） | `docs/engineering/tasks/PF-CI-REPAIR-04-AUD.task.json` | `docs/engineering/tasks/任务书-PF-CI-REPAIR-04-AUD.md` |

## 历史阶段（不计入当前默认计划）

- 调度器 MVP-1 原始四包与第一轮整批审计、面板 V2 原始实现与第一轮审计、前两轮 CI 修复 `PF-CI-REPAIR-02`、`PF-CI-REPAIR-03`，均按各自返修/后续对重新独立复审并采纳；它们仍是本批交付的内容来源，但不在默认计划里重复计分。
- 进度面板/路由双 Tab 阶段（`a5f12d4`）已收口；其旧索引与审查记录保留在 git 历史，不再混入本阶段。
- 评审与合同：[SCHED-CONTRACT.md](SCHED-CONTRACT.md)、[PANEL-V2-DESIGN.md](PANEL-V2-DESIGN.md)、`docs/engineering/review/` 下对应的 2026-12-24/25 采纳记录。

## 复核（只读）

```bash
node src/cli.ts progress --json --review-scope=plan --review-limit=5
for id in PF-SCHED-MVP1-REWORK-01 PF-SCHED-MVP1-REWORK-01-AUD PF-TASK-PANEL-V2-01-REWORK-01 PF-TASK-PANEL-V2-01-REWORK-01-AUD PF-CI-REPAIR-04 PF-CI-REPAIR-04-AUD; do
  node src/cli.ts task validate --task="docs/engineering/tasks/${id}.task.json" --json
done
```

## Lead 收口更新

- 2026-12-25：调度器 MVP-1（含 F-01 返修）、任务面板 V2（含 F-01 路径脱敏返修）与 CI 修复全部完成独立审计并由 lead 采纳；默认计划切换为最终 6 项，旧 `CHANGES_REQUESTED` 记录留史不混入当前阶段。本轮把 CI 修复索引推进到第三轮 `PF-CI-REPAIR-04` 及其独立审计。
- 审计采纳记录：`docs/engineering/review/审查-PF-SCHED-MVP1-REWORK-01-AUD-2026-12-25.md`、`docs/engineering/review/审查-PF-TASK-PANEL-V2-01-REWORK-01-AUD-2026-12-25.md`、`docs/engineering/review/审查-PF-CI-REPAIR-04-AUD-2026-12-25.md`。
