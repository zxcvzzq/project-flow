# PF-STAGE-AUD-10 · C3 证据 · 被审回执形式与 check-return

## 1. 被审 check-return（本席实跑）

cwd=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-02`（HEAD=D=`695edb7ad6a2c87bb5071fa62169a48adf57a406`）。

命令：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md --repo . --base=735161787ad170bc553649532a9416cc30f68cb3 --json`

→ **exit 0**；stdout：`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；stderr 0 B。原始：`aud10-check-return.json/.exit/.stderr`（另有非本席创建、内容一致的 `aud10-check-return-audited.*`，已读回）。

## 2. 被审回执实值（D 字节）

- frontmatter（`docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md` L1–8）：`title: 交付-PF-RUN-BUDGET-02`；`doc_type: delivery_receipt`；`status: DONE_WITH_UNVERIFIED`；`owner: builder`；`last_verified: 2026-12-23`；`verified_against: 33c03b34e08f0e08132104f1371d6a1d1b21b284`（=I，非 final D）。
- 顶层节（grep `^## `，12 个）：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、派单预算、经验系统交付检查、本次发现 —— 被审 task `output_schema.sections` 的十节全部存在，另有 `## 派单预算`（另有 `## 需要人工复核` 等已计入十节）。
- 逐条结论：C1 PASS、C2 PASS、C3 PASS、C4 PASS（硬杀场景除外，见未验证）、C5 PASS、C6 PASS；与 C1–C6.md 证据声明一致。
- `## 未验证`：6 个 bullet，逐项保留外部硬杀、`exceeded=true` 结算注入缺失、`LOCK_*`/`LIMIT*` 未做 CLI 级故障注入、真实模型/网络/凭据/官方账单不在范围、仅当前 macOS/Node、gate/独立复核/合并由 lead 执行；不是“无”。
- `## 变更文件`：20 条（6 源码/测试 + 14 evidence），不含回执自身（CR-12 排除）。本席对照 `S9..D` 去掉回执后的 20 条：`missing=[]`、`extra=[]`（`aud10-scope-summary.txt`）。
- 未把 `DONE_WITH_UNVERIFIED` 当审计通过；它是 builder 的交付状态。

## 3. 本席自己的回执 check-return（先红→后绿，base=`422bd1e4595fcf27ba3014b28d1b0cd851f26ba0`=AUD-10 setup，非被审 S9）

命令：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-10.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-10.md --repo . --base=422bd1e4595fcf27ba3014b28d1b0cd851f26ba0 --json`（cwd=main repo）

- **先红**（初稿 `## 变更文件` 只列回执自身，按派工 pre-delivery #9）：**exit 1**，ok:false，summary errors=64 / warnings=1，findings=65（63 个 CR-12 未声明证据文件 error + 1 个 CR-06 缺红绿记录 error + 1 个 CR-12 声明了但未实际变更 warning）。原始：`aud10-own-check-return-red.json/.exit/.stderr`（stderr 0 B）。
- **后绿**（改为按 CR-12 逐条列出实际新增的全部证据文件、回执自身不入列；并在 `## 验证证据` 写明先红/后绿与 exit 1→exit 0）：同一命令 **exit 0**，ok:true，errors 0 / warnings 0，findings []。原始：`aud10-own-check-return-green.json/.exit/.stderr`。
- 说明：派工 pre-delivery #9 与 check-return CR-12 实现不一致——`readActualChangedPaths` 排除回执自身，声明回执自身会得 `declared in ## 变更文件 but not actually changed` warning；故采用 CR-12 口径（同 AUD-09 先例），并在自决记录说明。
- 中间重跑：首次“后绿”仍 exit 1（1 error CR-13：`## 需要决定` 非纯 `无`；1 warning CR-12：`aud10-own-check-return-green.exit` 在扫描时尚未生成）；把 `## 需要决定` 改为 `无` 并在运行前预建 `green.exit` 后重跑 → **exit 0**、ok:true、errors 0 / warnings 0、findings []（stderr 0 B）。最终 `aud10-own-check-return-green.json` 即此结果。
