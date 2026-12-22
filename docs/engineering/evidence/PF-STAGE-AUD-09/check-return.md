# C3 被审回执形式、check-return 与被审 T3-F 回执

## 被审 check-return 实跑（cwd=.worktrees/pf-token-02-eval-01）

命令：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md --repo . --base=2c717a0d0781cfa841da0c39ed29c2086a1dedd1 --json`

- exit = **0**（`auditor09-d2-check-return.exit` 内容 `0`）；stderr 0 B；stdout JSON（`auditor09-d2-check-return.json`）为 `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`。
- 这是被审 D2 回执的机械校验通过，不是审计通过；审计结论见回执的 `## Review conclusion`。

## 被审回执实值（读回 `交付-PF-TOKEN-02-EVAL-01.md`）

- 前 8 行：`doc_type: delivery_receipt`、`status: DONE_WITH_UNVERIFIED`、`owner: ops-d2`、`last_verified: 2026-12-23`、`verified_against: 2c717a0d0781cfa841da0c39ed29c2086a1dedd1`（S8，不是 D）；不是 DONE，也不当作审计通过。
- 节标题共十节且与 task output_schema 十节一致：一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现；无自相矛盾。
- `## 未验证`（第 120–127 行）不是「无」：保留 7/8 缺回执、T3-F check-return warning=1、8/8 budget_truncated 不可外推、repeatReads/人工时间/served-model unknown、本地估计非官方账单、审计/gate 未进行等。
- `## 变更文件`：本席提取 backtick 路径，与 `git -c core.quotePath=false diff --name-only S8..D` 去掉回执自身后的 67 个集合完全相等（missing=[]、extra=[]、declared=67、diff=68、receiptInDiff=true；`auditor09-receipt-files.txt`）。按 CR-12 排除回执自身。
- `doc_impact`（只有 note）与实际 68 路径一致；C1–C6 逐条结论与对应 C1–C6 证据文件、实际 diff 抽验一致（详见 `criterion-evidence.md`）。

## 被审 T3-F 回执（唯一有回执臂）与 7 缺失臂

- T3-F `check-return` 原始 JSON（`docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/T3-F.check-return.json`）：`ok:true`、`summary:{errors:0,warnings:1}`、findings 1 条 `CR-12` warning：`declared in ## 变更文件 but not actually changed: docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md`（line 25）。
- T3-F `receipt-helper.json`：`ok:true`、`findings:[]`、`command:check`；stderr 空。按预登记严格口径（errors=0 且 warnings=0），T3-F 未达 warnings=0。
- 其余 7 臂的 `receipt-checks/<arm>.check-return.json` 都是 `{"ok":false,"error":{"code":"input","message":"receipt not found.",…}}`（对应 clone 内无回执）；不能写成 0 findings 或通过。

## 本审计自身回执的 check-return（先红后绿）

本审计自己的回执按本包 delivery 用交付时 HEAD=`c534803911480751ac7fcbe60d82d2f5dca3a1d3`（审计 setup 提交）为 base，不用被审 S8 当自己的 base。

- 同一条命令：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-09.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-09.md --repo . --base=c534803911480751ac7fcbe60d82d2f5dca3a1d3 --json`。
- 先红：初稿 `## 变更文件` 只列回执自身（实际新增证据文件未声明）→ **exit 1**，ok:false，summary errors=59 / warnings=1；原始 `auditor09-own-check-return-red.exit/.json/.stderr`。
- 后绿：按 CR-12 逐条声明本席新增的全部证据文件（回执自身排除）→ 同一命令 **exit 0**，errors 0 / warnings 0；原始 `auditor09-own-check-return-green.exit/.json/.stderr`（exit=0、stderr 0 B、JSON ok:true）。
- 注：check-return 的 actualChangedPaths 明确排除回执自身（`src/commands/check-return.ts:329-378`），因此 `## 变更文件` 不能只列回执自身，而应列全部新增证据文件；这与派单硬检查第 9 条的字面表述有张力，按仓库实际 CR-12 行为与 AUD-08 先例执行。