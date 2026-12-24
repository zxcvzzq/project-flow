# 当前计划 · 离线调度器 MVP-1 `flow sched`（2026-12-24）

- 状态：**进行中**（lead 已审签 [SCHED-CONTRACT.md](SCHED-CONTRACT.md) 并冻结 setup 提交）。
- 前序阶段「进度面板 / 路由双 Tab」6 个任务已验收并 push 到 `a5f12d4`；其完整索引与审查记录留在 git 历史中，不再计入当前默认计划。
- 当前默认计划采用下表 5 项；审计最终由 `PF-SCHED-MVP1-AUD` 整批独立验收，之后才由 lead 采纳、合并并决定是否 push。

## 当前默认计划

| 波次 | 任务 ID | 角色 | 任务包 | 正式任务书 |
|---|---|---|---|---|
| Wave 1A | `PF-SCHED-CORE-01` | builder | `docs/engineering/tasks/PF-SCHED-CORE-01.task.json` | `docs/engineering/tasks/任务书-PF-SCHED-CORE-01.md` |
| Wave 1B | `PF-SCHED-STORE-01` | builder | `docs/engineering/tasks/PF-SCHED-STORE-01.task.json` | `docs/engineering/tasks/任务书-PF-SCHED-STORE-01.md` |
| Wave 1C | `PF-SCHED-BRIDGE-01` | builder | `docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json` | `docs/engineering/tasks/任务书-PF-SCHED-BRIDGE-01.md` |
| Wave 2 | `PF-SCHED-CLI-01` | builder | `docs/engineering/tasks/PF-SCHED-CLI-01.task.json` | `docs/engineering/tasks/任务书-PF-SCHED-CLI-01.md` |
| Wave 3 | `PF-SCHED-MVP1-AUD` | auditor（只读） | `docs/engineering/tasks/PF-SCHED-MVP1-AUD.task.json` | `docs/engineering/tasks/任务书-PF-SCHED-MVP1-AUD.md` |

Wave 1A/1B/1C 在同一个冻结 setup `S` 上三路并行，写集零重叠且互不 import；三包合入集成分支形成 `S_W2` 后才派 Wave 2；Wave 2 交付 `D_SCHED` 后派唯一的整批独立只读审计。所有默认参数与治理边界见合同 §1。

## 复核命令（在仓库根运行）

```bash
for id in PF-SCHED-CORE-01 PF-SCHED-STORE-01 PF-SCHED-BRIDGE-01 PF-SCHED-CLI-01 PF-SCHED-MVP1-AUD; do
  node src/cli.ts task validate --task="docs/engineering/tasks/${id}.task.json" --json
  node src/cli.ts task preflight --task="docs/engineering/tasks/${id}.task.json" --json
done
```

## Lead 收口更新

- 2026-12-24：lead 审签 `SCHED-CONTRACT.md` 与 5 对正式任务包/书，冻结 setup；把默认计划口径切换为调度器 MVP-1 的 5 项。前序进度面板双 Tab 阶段的 6 项仍视为已验收完成，不回写旧记录。
