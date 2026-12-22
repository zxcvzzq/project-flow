# PF-STAGE-AUD-08 · C3 被审回执形式与 check-return

## 被审 check-return（本席在 final worktree 实跑）

cwd = `/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-harness-01`（HEAD=D=`4c6d5048…`）。命令（原样）：

```
node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md --base=79bcb30133536a299a9332dde4ab7dfa184533b2 --json
```

- **exit 0**；stdout 80 B，stderr 0 B：`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`（原始 `auditor08-check-return.json`、`.exit`=exit=0、`.stderr`）。与 lead 告知一致（实际重跑，非照抄）。
- 另：`node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --json` → exit 0，`ok:true`、`errors:[]`、`warnings:[]`（`auditor08-task-validate.json`）；`git diff --check 79bcb301…` → exit 0，输出 0 B（`auditor08-diff-check.*`）。

## 被审回执实际读回（D 的 16105 B、SHA-256 `198318e9…`）

| 项 | 实值 |
|---|---|
| `doc_type` / `status` | `delivery_receipt` / `DONE` |
| `owner` | `builder-eval-harness-01` |
| `last_verified` | `2026-12-23` |
| `verified_against` | `80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`（I，可达；不是 final D） |
| `## 未验证` | `无` |
| H2 节 | output_schema 十节（一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现）+ `## 派单预算`，共 11 个，全部存在且有内容 |
| `## 逐条判据结论` | C1–C6 六行齐全（回执 L35–L40） |
| `## 变更文件` | 12 条（awk 计数）：6 个源码/测试 + 6 个 C 证据；= S7..D 的 13 路径减回执自身（CR-12 边界） |
| `doc_impact` | 仅 note；与实际 diff 一致 |

被审回执 `status: DONE` 是 builder 自报，不是审计通过；本席未改写它。

## 审核席自己的回执 check-return（red→green）

- 审计 task：`docs/engineering/tasks/PF-STAGE-AUD-08.task.json`；审计 receipt：`docs/engineering/tasks/交付-PF-STAGE-AUD-08.md`；**本审计交付 base = `e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d`**（开工 main HEAD，审计 setup 提交），不是被审 S7。
- **先红**：初稿 `## 变更文件` 只列回执自身 → `node src/cli.ts check-return --task=... --receipt=... --base=e3a6bb5… --json` → **exit 1**，`ok:false`、summary errors=24、warnings=1，24 条 CR-12 `actual change not declared in ## 变更文件`（`auditor08-own-check-return-red.json` 8390 B、`.exit`=`exit=1`、`.stderr` 0 B）。
- **后绿**：按 CR-12 改为逐条列出全部 31 个实际新增证据文件（回执自身除外）→ 同一命令 **exit 0**，`ok:true`、errors 0、warnings 0（`auditor08-own-check-return-green.json`/`.exit`/`.stderr`）。

结论：C3 met。