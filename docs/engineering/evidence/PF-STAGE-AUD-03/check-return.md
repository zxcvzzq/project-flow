# PF-STAGE-AUD-03 / C3 被审回执形式、check-return 与本席交付门

- 日期：2026-12-22；原始输出：`check-return-*.log`、`check-return-exit.txt`、`own-check-return-draft.log`、`own-check-return-final.log` 及对应 `.exit`。

## 一、四支被审包 check-return（本席独立实跑）

命令（cwd 各支 final worktree 根）：`node src/cli.ts check-return --task=docs/engineering/tasks/<ID>.task.json --receipt=docs/engineering/tasks/交付-<ID>.md --base=1e8f2db8b210d851b3f1fec68984d0da6196a7fe --json`。原始 stdout/stderr 见 `check-return-<pkg>.log`，退出码见 `check-return-exit.txt`。

| 包 | exit | 完整 JSON（原样） |
|---|---|---|
| PF-TOKEN-02 | 0 | `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}` |
| PF-BUDGET-GATE-01 | 0 | 同上（见 `check-return-pf-budget-gate-01.log`） |
| PF-RUN-EVIDENCE-01 | 0 | 同上（见 `check-return-pf-run-evidence-01.log`） |
| PF-RUN-CONTINUE-01 | 0 | 同上（见 `check-return-pf-run-continue-01.log`） |

四支均 exit 0、0 errors、0 warnings、findings=[]；无 warning/error 需逐条评估。

## 二、四份被审回执内容读回与一致性

- 四份回执 frontmatter 均含六项：`title`/`doc_type: delivery_receipt`/`status: DONE_WITH_UNVERIFIED`/`owner`/`last_verified: 2026-12-22`/`verified_against`。owner 分别为 builder-token-02、builder-budget-gate-01、builder-run-evidence-01、builder（CONTINUE）。verified_against 分别为 `52d236303036db1e1ac64f283c62c77794fa526f`、`63f4c0e1452446d4e9514ea874b1b5ffa540753f`、`52f87961b216516f52760cd87acf5768c1811475`、`cf89ba85ccb04005f604f6a0d47148e1ff32ec2f`，均与 C1 复算的可达 commit 一致，均非 final HEAD。
- 四份回执均具备：`一句话结果`、`变更文件`、`逐条判据结论`（TOKEN/BUDGET/CONTINUE 为 C1–C6 表格；EVIDENCE 为 C1–C6 加粗条目）、`验证证据`、`未验证`、`自决记录`、`需要人工复核`、`需要决定`、`经验系统交付检查`、`本次发现`（均非空或明确“无/无新增”）；无自相矛盾。
- 全量陈述区分：TOKEN 回执明确 builder 自跑 exit 1（C5.md:41-68：2084 tests/2082 pass/2 fail）并由 lead 独占代跑 2084/2084/0；BUDGET/EVIDENCE/CONTINUE 回执均写 lead 独占代跑 exit 0，未写 builder 自跑全量通过；CONTINUE/EVIDENCE 记录了此前并发失败/终止的尚未验证历史。四份回执的 C5 均与 C5 证据和 lead 日志一致（见 C5 证据）。
- 四支 `## 变更文件` 分别为 9/16/9/9 个路径，与各自实际 diff（除 CR-12 排除的回执自身）一致；`doc_impact` 均 note（不改既有文档），无 update 遗漏。
- 被审回执自身的 red-before-green 读回：TOKEN `C6.md` 记先 19 errors（缺 C1–C6）后 exit 0；BUDGET/EVIDENCE/CONTINUE 的 C5 或回执记先红（缺模块/锁文件/草稿）后绿。本席未重演这些被审阶段的历史红，仅确认最终回执 check-return 实跑为绿。

## 三、本席审计回执的交付门（独立 base，非被审 S2）

- 交付 base：主仓审计 setup HEAD `c27a62df481effa17549bf81d347949de4d64d16`（父 S2）；本席回执 verified_against 记该值。命令：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-03.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-03.md --base=c27a62df481effa17549bf81d347949de4d64d16 --json`。
- **先红（真实初稿运行）**：初稿回执（所有 14 节已写、`## 变更文件` 与 `## 验证证据` 为待补占位、尚未记先红后绿）实跑 **exit 1**，summary errors=35 warnings=0；含 CR-04（变更文件无反引号路径）、CR-05（正文反引号引用了仅存在于被审 worktree 的 `tests/run-evidence.test.ts:516` 等，主仓不存在）、CR-06（无先红→后绿记录）与 CR-12（未声明实际证据变更）。原始 JSON 见 `own-check-return-draft.log`，退出码 `own-check-return-draft.exit` = 1。
- **后绿（修正后的同一命令）**：补齐 `## 变更文件`（列全证据目录实际文件、回执自身按 CR-12 排除）、在 `## 验证证据` 记入本席真实先红→后绿、去掉对仅存在于被审 worktree 的路径的反引号 file:line 引用后重跑，**exit 0**，`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；原始 JSON 见 `own-check-return-final.log`，退出码见 `own-check-return-final.exit`。
- 本席未把被审链 S2 当成本审计交付 base；未 commit/push/gate。
