# 进度面板自动汇总与 Dock 集成 · 最终收口索引（2026-12-24）

- 状态：`CLOSED_ACCEPTED_WITH_LIMITATION`（最终收口索引；原 planner 草稿已被 lead 审签、实现、独立审计与采纳更新）。
- 初版起草：`agy neon xhigh`；后续 `PF-DOCK-PROGRESS-TAB-01` 任务对由同一 planner 起草。
- 初始观察基线 H：`bb8bc672c55b7d4cdb71a1672ea2e8a726f55362`。

## 规划与设计合同

- [PLAN.md](PLAN.md) — flow progress 初始规划与投影口径。
- [DOCK-PROGRESS-TAB.md](DOCK-PROGRESS-TAB.md) — Dock 双 Tab 集成设计。

## 最终口径：已收口的任务（flow progress 默认计划采用这 6 项）

| 阶段 | 任务 ID | 角色 | 任务包 | 正式任务书 |
|---|---|---|---|---|
| progress 返修实现（最终） | `PF-CLI-PROGRESS-01-REWORK-01` | builder | `docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01-REWORK-01.md` |
| progress 返修复审 | `PF-CLI-PROGRESS-01-REWORK-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01-REWORK-01-AUD.md` |
| Dock 双 Tab 实现 | `PF-DOCK-PROGRESS-TAB-01` | builder | `docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json` | `docs/engineering/tasks/任务书-PF-DOCK-PROGRESS-TAB-01.md` |
| Dock 双 Tab 独立审计 | `PF-DOCK-PROGRESS-TAB-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-DOCK-PROGRESS-TAB-01-AUD.md` |
| Dock 进度 Tab Electron 返修 | `PF-DOCK-PROGRESS-TAB-01-REWORK-01` | builder | `docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json` | `docs/engineering/tasks/任务书-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md` |
| Dock 进度 Tab Electron 返修复审 | `PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.md` |

以上六项均已获 lead 采纳（`ACCEPTED_WITH_LIMITATION`，离线 CLI/插件集成与 Electron 子进程环境返修范围）；其中 Dock 双 Tab 的「进度」页已于 2026-12-24 在真实 DSH 宿主重启后由 lead 实际点开并读到真实投影。旧的手工 GenUI 常驻进度面板已关闭，只保留 Dock 双 Tab。

## 历史初版（已被返修版取代，不再计入默认计划）

`PF-CLI-PROGRESS-01` 与 `PF-CLI-PROGRESS-01-AUD` 的原始任务包和 CHANGES_REQUESTED 审计保留在仓库历史中，不回写。后续由 `PF-CLI-PROGRESS-01-REWORK-01` 返修并在 `ae3486e` 后复核通过；最终接受的是上表六项。

## 复核命令（在仓库根运行）

```bash
for id in PF-CLI-PROGRESS-01-REWORK-01 PF-CLI-PROGRESS-01-REWORK-01-AUD PF-DOCK-PROGRESS-TAB-01 PF-DOCK-PROGRESS-TAB-01-AUD PF-DOCK-PROGRESS-TAB-01-REWORK-01 PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD; do
  node src/cli.ts task validate --task="docs/engineering/tasks/${id}.task.json" --json
  node src/cli.ts task preflight --task="docs/engineering/tasks/${id}.task.json" --json
done
```

## Lead 收口更新

- 2026-12-24：把默认计划口径改为最终接受的返修版 progress 与 Dock 双 Tab 四项；保留初版历史，不删改旧记录。
- 依据：`docs/engineering/review/审查-PF-CLI-PROGRESS-01-REWORK-01-AUD-2026-12-24.md`、`docs/engineering/review/审查-PF-DOCK-PROGRESS-TAB-01-AUD-2026-12-24.md`。
- 2026-12-24（09:23）：DSH 重启后由 lead 实际点开 Dock「进度」Tab，原 502 `PROGRESS_INVALID_OUTPUT` 已消失，页面显示真实 `flow progress` 投影（4/4、100% 等）。随后通过旧手工 GenUI 进度面板的关闭按钮将其移除，只保留 Dock 双 Tab；依据：`docs/engineering/review/审查-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD-2026-12-24.md`、`.scratch/next-phase-20261224/lead/ui-progress-ok-4of4.webp`。
- 2026-12-24：把 `PF-DOCK-PROGRESS-TAB-01-REWORK-01` 与其独立审计任务加入默认计划（4→6 项），保留历史不回写；依据：`docs/engineering/review/审查-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD-2026-12-24.md`。
