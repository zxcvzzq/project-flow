# C3 证据 · 被审回执形式与 check-return（PF-STAGE-AUD-05）

## 1. 被审 PF-RUN-BUDGET-01 的 check-return（本席独立实跑）

cwd `.worktrees/pf-run-budget-01`，final HEAD `d5895a4607facd818103dab4c772ad8ebe0a226b`；命令：

```
node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json \
  --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md \
  --base=773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 --json
```

- **exit 0**；stdout：`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；stderr 空（`commands-exit.txt`、`audited-check-return.json`、`audited-check-return.stderr`）。未发现 warning/error 需要逐条评估。
- 这是本席运行的结果，不是照抄 builder 的 `check-return.log`（其内为 `EXIT=0` 与同 JSON，属 builder 自测；本席结果以本席实跑为准）。

## 2. 被审回执读回（final `d5895a46…`，blob `60264ada…`，SHA-256 `99b6c49a…`）

`docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md` frontmatter（`:1-8`）：

| 字段 | 实值 | 核对 |
|---|---|---|
| title | `交付记录 · PF-RUN-BUDGET-01 E1-B1 前台 flow run 预算闸离线接线` | 存在 |
| doc_type | `delivery_receipt` | 符合 |
| status | `DONE_WITH_UNVERIFIED` | 存在；本席未改写，未把它写成已审计通过 |
| owner | `builder-run-budget-01` | 存在 |
| last_verified | `2026-12-23` | 存在 |
| verified_against | `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc` | 等于 C1 的 I，可达；不是 D/final |

章节读回：`## 一句话结果`（`:10`）、`## 变更文件`（`:14`，20 条 bullet）、`## 逐条判据结论`（`:37`，C1–C6 均「满足」并指向各自证据）、`## 验证证据`（`:48`，含 builder 自报的红→绿、24/80/typecheck/docs:check/task validate/全量）、`## 未验证`（`:64`）、`## 自决记录`（`:71`）、`## 需要人工复核`（`:82`）、`## 需要决定`（`:86`）、`## 派单预算`（`:95`）、`## 经验系统交付检查`（`:112`）、`## 本次发现`（`:126`，含六字段新经验与采纳记录）。齐全且本席未发现自相矛盾；`DONE_WITH_UNVERIFIED` 与其未验证项、全量自报口径一致。

- `## 变更文件` 20 条 = 实际 21 路径 − 回执自身（CR-12 的 actualChanges 排除回执）；逐条与实际 diff 一致，含 5 源码/测试 + 15 证据文档（6 C 证据 + 9 log），`tests/run.test.ts` 未列也未改。
- `doc_impact` 只有 note（无 update），回执 `## 变更文件` 与实际 diff 均为代码/测试/新证据/回执，未见既有设计文档遗漏。
- `verified_against` 与 C1 的 I 一致；`## 逐条判据结论` 六行 C1–C6 均有证据路径且 C5 明示全量 2246/2246 exit 0（本席对全量的核对与限制见 `full-check-and-verdict.md`）。

## 3. 本席自身交付 check-return（base = 当前审计交付 base）

- 交付 base：主仓当前 HEAD `74c5fea7a7e463a6709641a071da65b4b5b0f2bd`（冻结 PF-STAGE-AUD-05 任务包/书的 setup 提交，父 `773b8f6…`）；不是被审 S4。`task validate --task=PF-STAGE-AUD-05.task.json --json` exit 0、ok true、errors/warnings 空，报 `base=74c5fea…`。
- 无回执时预跑（同命令）：exit 2，`{"error":{"code":"input","message":"receipt not found."}}` → `own-check-return-red.json/.exit/.stderr`。
- **先红（初稿）**：初稿回执只声明自身、未列证据、无红绿记录；同命令 exit 1，errors 46 / warnings 1（CR-06 error 1；CR-12 error 45 = 未声明证据文件；CR-12 warning 1 = 声明的回执自身不计入 actualChanges）→ `own-check-return-draft.json/.exit/.stderr`。
- **后绿（最终）**：见本文件末尾最终记录（完成后回填）。

## 4. 最终记录（本席交付门后绿）

最终复跑同一命令：**exit 0**，`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`，stderr 空（`own-check-return-final.json`、`.stderr`、`.exit`，`exit=0`）。

- 中间观察：第一次补全后复跑为 exit 0 但 warnings 3：CR-12 对 `own-check-return-final.exit`（命令结束才生成的退出码文件）与 `status-final.txt`（当时尚未落盘）提示 declared-but-not-actually-changed，以及正文说明句反引号里的回执路径被当作声明（回执自身不计入 actualChanges）。随后预置 `.exit`、落盘 `status-final.txt`、去掉说明句反引号，同一命令复跑得到 errors 0 / warnings 0 / findings []。
- 最终命令原文：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-05.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-05.md --base=74c5fea7a7e463a6709641a071da65b4b5b0f2bd --json`。
- 交付 base 为当前主仓 HEAD `74c5fea…`（审计 setup），非被审 S4；被审 check-return 用 `--base=773b8f6…`，两者未混用。
- 先红→后绿口径与回执 `## 验证证据` 一致：先红 draft exit 1（errors 46/warnings 1）→ 后绿 final exit 0（0/0）。