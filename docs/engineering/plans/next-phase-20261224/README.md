# 进度面板自动汇总批次索引（2026-12-24 · `flow progress`）

- 状态：`PREPARED_AWAITING_LEAD`（待 lead 审签并冻结 setup 提交 `S`；尚未批准、尚未 commit、尚未派工）。
- 起草席：`agy neon xhigh`（依据负责人 2026-12-23 会话指示改由 `agy neon xhigh` 担任 planner，使用一致 waiver：`seat: "agy neon xhigh"`、`substitute: "agy neon xhigh"`）。
- 起草观察基线 H：`main` = `origin/main` = `bb8bc672c55b7d4cdb71a1672ea2e8a726f55362`（`tree` = `a62e55542133746906b7133d977942528793db8f`）。

## 规划与设计合同

- 执行计划与冻结口径：[PLAN.md](PLAN.md)

## 任务包与任务书清单（成对交付，已绑定 canonical 联合摘要）

| 阶段 | 任务 ID（暂定） | 角色 | 任务包 JSON | 正式任务书 | canonical `content_sha256` |
|---|---|---|---|---|---|
| 实现 | `PF-CLI-PROGRESS-01` | builder | `docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01.md` | `4ff06065a57785b698bf8c426166dd27f582007e2374668975d31ec2ef33a0d8` |
| 独立审计 | `PF-CLI-PROGRESS-01-AUD` | auditor（只读） | `docs/engineering/tasks/PF-CLI-PROGRESS-01-AUD.task.json` | `docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01-AUD.md` | `56a0255e64ddbaeec4dd5cc14fc073be251cbf7b65b2c3462f5c337b7e8e5204` |

## 只读复核命令（在仓库根运行）

```bash
for id in PF-CLI-PROGRESS-01 PF-CLI-PROGRESS-01-AUD; do
  node src/cli.ts task validate --task="docs/engineering/tasks/${id}.task.json" --json
  node src/cli.ts task preflight --task="docs/engineering/tasks/${id}.task.json" --json
done
```
