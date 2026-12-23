# 本期 CLI 自动化批次索引（2026-12-23）

- 状态：`PREPARED_AWAITING_LEAD`（待 lead 审签并冻结 setup 提交 S；尚未批准、尚未 commit、尚未派工）。
- 起草席：`agy neon xhigh`（依据负责人 2026-12-23 会话指示改用 `agy neon xhigh` 做 planner，使用一致 waiver：`seat: "agy neon xhigh"`、`substitute: "agy neon xhigh"`）。
- 起草观察基线 H：`main` = `origin/main` = `0f67955c48917bf89e4b323fcb3cb0d5cb1a165a`（`tree` = `9ed9a47c3babfa487ab07baacfc4d94d3f5e9c0b`）。

## 规划与合同文档

- 执行计划：[PLAN.md](PLAN.md)
- 冻结接口合同：[CLI-CONTRACT.md](CLI-CONTRACT.md)

## 任务包与任务书清单（已绑定 canonical 联合摘要）

| 波次 | 任务 ID（暂定） | 角色 | 任务包 JSON | 正式任务书 | canonical `content_sha256` |
|---|---|---|---|---|---|
| Wave 1（并行） | `PF-CLI-AUTO-DELIVERY-01` | builder | `docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-AUTO-DELIVERY-01.md` | `6b699a2570ab3cdea3c11d3200c2bd0605ba482872c07349f1113d0bd393ad48` |
| Wave 1（并行） | `PF-CLI-AUTO-PREFLIGHT-01` | builder | `docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-AUTO-PREFLIGHT-01.md` | `48e310c2b82b5b9d02fd502c397ea328e2d977f39bd1348a96f55fe67376fb60` |
| Wave 1（并行） | `PF-CLI-AUTO-MANIFEST-01` | builder | `docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-AUTO-MANIFEST-01.md` | `3e2364a1a6f4b328e754738a36225ae75478d4102408fa56c8d98a688c1b5705` |
| Wave 1（并行） | `PF-CLI-AUTO-ADAPTERS-01` | builder | `docs/engineering/tasks/PF-CLI-AUTO-ADAPTERS-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-AUTO-ADAPTERS-01.md` | `4b33440ee3bd4546339f4b9498aab6c72707dc5a0d9fdcf9a4c461399c7cdbb0` |
| Wave 2（接线） | `PF-CLI-AUTO-WIRING-01` | builder | `docs/engineering/tasks/PF-CLI-AUTO-WIRING-01.task.json` | `docs/engineering/tasks/任务书-PF-CLI-AUTO-WIRING-01.md` | `2607e0b87e89220515ef069b64ea3ade124e937828941250ea415bf1f3e584a2` |
| Wave 3（统一审计） | `PF-CLI-AUTO-BATCH-AUD` | auditor（只读） | `docs/engineering/tasks/PF-CLI-AUTO-BATCH-AUD.task.json` | `docs/engineering/tasks/任务书-PF-CLI-AUTO-BATCH-AUD.md` | `2fa01bc72aeef7602fd23040fd653e1902af7daad662881201d20ba5ced8af7b` |

## 复核命令（只读，在仓库根运行）

```bash
for id in PF-CLI-AUTO-DELIVERY-01 PF-CLI-AUTO-PREFLIGHT-01 PF-CLI-AUTO-MANIFEST-01 PF-CLI-AUTO-ADAPTERS-01 PF-CLI-AUTO-WIRING-01 PF-CLI-AUTO-BATCH-AUD; do
  node src/cli.ts task validate --task="docs/engineering/tasks/${id}.task.json" --json
done
```
