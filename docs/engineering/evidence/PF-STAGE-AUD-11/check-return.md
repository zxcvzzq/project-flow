# PF-STAGE-AUD-11 · C3 证据 · 被审回执形式与 check-return

审计席：DSH 子会话 `auditor-stage-11`。日期：2026-12-23。

## 1. 被审 check-return（本席在 final worktree 独立重跑）

cwd=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-evidence-01`（HEAD=D=`00c09437dd942e6d73636003fb38a5e8b1d881fa`）。

命令：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md --repo . --base=d39676f57e349778f9532d4392ddf762dc64bbe8 --json`

→ **exit 0**；stdout：`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；stderr 0 B。原始：`aud11-target-check-return.json`、`.exit`、`.stderr`。

对照：外部 builder 日志 `/tmp/pf-run-budget-evidence-01-check-return.log` 为同一 JSON（1 行、80 B、sha256 `97f8a0e2…`；无 cwd/commit/exit 绑定）。本席重跑与 builder 自报结果一致，但本席结果按本席实跑记录。

## 2. 被审回执实值（D 字节，`aud11-receipt-fields.txt`）

- frontmatter（`docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md` L1–L8）：`doc_type: delivery_receipt`；`status: DONE`；`owner: builder-run-budget-evidence-01`；`last_verified: 2026-12-23`；`verified_against: 28affa49c00d643607bfbd5dcd9151125ec6a1c0`（=I，不是 final D）。DONE 是 builder 交付状态，不等同审计通过。
- 顶层节（`grep '^## '`，11 个）：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、派单预算、经验系统交付检查、本次发现。被审 task `output_schema.sections` 十节全部存在，另有 `## 派单预算`；无自相矛盾。
- 逐条结论：C1–C6 六行均写“通过”（L41–L46）；本席逐条抽验为 met（`criterion-evidence.md`）。
- `## 未验证` 实值 = `无`（L67–L69）。本席判断：在本包判据范围内可成立（C1–C6 所需命令均有 builder 自报日志，且本席独立重跑新测试/六文件/typecheck/docs:check 全部通过）；证据绑定限制（外部日志无 cwd/commit、提交全量为手写摘要）与本席未重跑全量 2410 属于本审计的未验证项，已列在本回执 `## 未验证`，不改写被审实值。
- `## 变更文件`：18 条（5 源码/测试 + 13 evidence；不含回执自身，CR-12 排除），与 `S10..D` 19 条去掉回执逐项一致：`listed=18`、`diffMinusReceipt=18`、`missing=[]`、`extra=[]`（`aud11-scope.txt`）。与 `doc_impact`（仅 note）一致。

## 3. 本席自己的回执 check-return（先红→后绿；base=审计 setup `927efab1d18f718b5424e64a49ff2779392f39b8`，不是被审 S10）

命令（cwd=主仓）：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-11.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-11.md --repo . --base=927efab1d18f718b5424e64a49ff2779392f39b8 --json`

- **先红**（初稿按派工 pre-delivery #9 只列回执自身）：**exit 1**，ok:false，summary errors=81 / warnings=1，findings=82（81 条 CR-12 `actual change not declared in ## 变更文件` error = 当时已存在的审计证据文件未声明；1 条 CR-12 `declared in ## 变更文件 but not actually changed` warning = 回执自身被声明）。stderr 0 B。原始：`aud11-own-check-return-red.json`、`.exit`、`.stderr`。
- **后绿**（按 check-return CR-12 改为逐条列出实际新增的全部证据文件、回执自身不入列；并在 `## 验证证据` 写明先红 exit 1→后绿 exit 0）：同一命令 **exit 0**，ok:true，summary errors=0 / warnings=0，findings=[]；stderr 0 B。原始：`aud11-own-check-return-green.json`、`.exit`、`.stderr`。
- 说明：派工 pre-delivery #9 写“read-only audit 的 ## 变更文件 只列回执自身”，但 check-return `readActualChangedPaths` 排除回执自身、任何实际新增未跟踪证据文件必须声明（否则 CR-12 error；声明回执自身会 warning）。按 CR-12 与 PF-STAGE-AUD-10 先例处理，并在 `## 自决记录` 记明。
- 中间失败保留：按 CR-12 修正后的首次后绿仍 **exit 1**（errors=1 / warnings=1）：变更文件导语里反引号中的 `自决记录` 被当作声明路径 → CR-04 out of scope error + CR-12 declared-not-changed warning（`path=docs/engineering/tasks/交付-PF-STAGE-AUD-11.md:32`）；去掉该反引号改写导语后同一命令 **exit 0**（errors 0 / warnings 0 / findings []）。
- 最终检查结果见 `aud11-own-check-return-green.json`（errors 0/warnings 0/findings []）。
