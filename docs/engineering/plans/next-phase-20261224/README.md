# 进度面板自动汇总与 Dock 集成 · 最终收口索引（2026-12-24）

- 状态：`CLOSED_ACCEPTED_WITH_LIMITATION`（最终收口索引；原 planner 草稿已被 lead 审签、实现、独立审计与采纳更新）。
- 初版起草：`agy neon xhigh`；后续 `PF-DOCK-PROGRESS-TAB-01` 任务对由同一 planner 起草。
- 初始观察基线 H：`bb8bc672c55b7d4cdb71a1672ea2e8a726f55362`。

## 规划与设计合同

- [PLAN.md](PLAN.md) — flow progress 初始规划与投影口径。
- [DOCK-PROGRESS-TAB.md](DOCK-PROGRESS-TAB.md) — Dock 双 Tab 集成设计。

## 最终口径：已收口的任务（flow progress 默认计划采用这 4 项）

| 阶段 | 任务 ID | 角色 | 任务包 | 正式任务书 |
|---|---|---|---|---|
| progress 返修实现（最终） | `PF-CLI-PROGRESS-01-REWORK-01` | builder | `docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01-REWORK-01.md` |
| progress 返修复审 | `PF-CLI-PROGRESS-01-REWORK-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01-REWORK-01-AUD.md` |
| Dock 双 Tab 实现 | `PF-DOCK-PROGRESS-TAB-01` | builder | `docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json` | `docs/engineering/tasks/任务书-PF-DOCK-PROGRESS-TAB-01.md` |
| Dock 双 Tab 独立审计 | `PF-DOCK-PROGRESS-TAB-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-DOCK-PROGRESS-TAB-01-AUD.md` |

以上四项均已获 lead 采纳（`ACCEPTED_WITH_LIMITATION`，仅离线 CLI/插件集成范围）；真实 DSH 宿主视觉/点击仍留作后续验证。

## 历史初版（已被返修版取代，不再计入默认计划）

`PF-CLI-PROGRESS-01` 与 `PF-CLI-PROGRESS-01-AUD` 的原始任务包和 CHANGES_REQUESTED 审计保留在仓库历史中，不回写。后续由 `PF-CLI-PROGRESS-01-REWORK-01` 返修并在 `ae3486e` 后复核通过；最终接受的是上表四项。

## 复核命令（在仓库根运行）

```bash
for id in PF-CLI-PROGRESS-01-REWORK-01 PF-CLI-PROGRESS-01-REWORK-01-AUD PF-DOCK-PROGRESS-TAB-01 PF-DOCK-PROGRESS-TAB-01-AUD; do
  node src/cli.ts task validate --task="docs/engineering/tasks/${id}.task.json" --json
  node src/cli.ts task preflight --task="docs/engineering/tasks/${id}.task.json" --json
done
```

## Lead 收口更新

- 2026-12-24：把默认计划口径改为最终接受的返修版 progress 与 Dock 双 Tab 四项；保留初版历史，不删改旧记录。
- 依据：`docs/engineering/review/审查-PF-CLI-PROGRESS-01-REWORK-01-AUD-2026-12-24.md`、`docs/engineering/review/审查-PF-DOCK-PROGRESS-TAB-01-AUD-2026-12-24.md`。
