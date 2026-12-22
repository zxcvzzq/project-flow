# C3 证据 — 被审回执形式与 check-return

## 1. 本席实际执行的 check-return

cwd：被审 worktree /Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-02。

node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md --base=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d --json

实际 exit=0（audited-check-return-full.exit），stderr 0 字节（audited-check-return-full.err），stdout 完整 JSON 80 字节
（audited-check-return-full.json）：

{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}

非 JSON 同命令：exit 0（audited-check-return-human.exit=0），输出
check-return: passed (no formal issues). 与 errors=0 warnings=0（audited-check-return-human.txt）；
stderr 仅 CLI 固定提示“CR-03 ... not in v0.1; a human samples for them”，不是 finding/warning
（audited-check-return-human.err）。无 warning/error 可逐条评估。

## 2. 被审回执实读

docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md（worktree，D 的 blob e1754906…）：

- frontmatter（:1-8）：doc_type: delivery_receipt、status: DONE、owner: builder-run-evidence-02、
  last_verified: 2026-12-23、verified_against: e00901b20ffca12a405a503f8099af4d4fe53719（=I）；
  不是 DONE_WITH_UNVERIFIED，也不是审计已通过。
- ## 未验证（:60-62）实值为“无”；紧邻的 ## 自决记录（:64-70）、## 需要人工复核（:72-74）为“无。”。
- 必需十节（task JSON 的 output_schema）全部存在：一句话结果(:12)、变更文件(:16)、逐条判据结论(:31)、
  验证证据(:42)、未验证(:60)、自决记录(:64)、需要人工复核(:72)、需要决定(:76)、经验系统交付检查(:102)、本次发现(:119)；
  另有 ## 派单预算(:85)，无缺节。
- 逐条判据 :35-40 为 C1…C6“通过”，与 :14 结果一致，未见自相矛盾；依据的 C1–C6 证据存在且逐条可读（见 criterion-evidence.md）。
- ## 变更文件 :18-29 恰 12 条：6 源码/测试
  （src/cli.ts、src/commands/run.ts、src/commands/run-evidence.ts、src/tools/run-evidence.ts、
  tests/run-evidence.test.ts、tests/run-evidence-runner.test.ts）与 6 份 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md…C6.md；
  按 CR-12 排除回执自身，正是 S5..D 的 13 路径减 1，无漏/多。
- ## 需要决定 :78-83 的 question/options/recommendation 自洽；## 本次发现 :121 为“无新增”，
  ## 经验系统交付检查 :104-117 非空。doc_impact 与实际 diff 一致（scope-and-boundaries.md）。

## 3. 审计席自身回执的 check-return

以当前交付 base（main HEAD=72552388ec9f6a8a5a165c15aa9475850d0d21f4，不是被审 S5）运行
node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-06.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-06.md --base=72552388ec9f6a8a5a165c15aa9475850d0d21f4 --json

- 先红（回执草稿只把回执自身列入 ## 变更文件）：exit 1（own-check-return-red.exit 内容 1）；summary errors=100、warnings=1；首条 CR-12 为
  “actual change not declared in ## 变更文件: docs/engineering/evidence/PF-STAGE-AUD-06/audit-c2-check.err”；warning 为
  “declared in ## 变更文件 but not actually changed: docs/engineering/tasks/交付-PF-STAGE-AUD-06.md”；原始输出 own-check-return-red.json（33272 B）、own-check-return-red.stderr（0 B）。
- 后绿（按 CR-12 排除回执自身，逐条列出全部 106 个审计证据文件；并在验证证据写明“先红→后绿”）：exit 0（own-check-return-final.exit 内容 0）；
  stdout 80 B：{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}；stderr 0 B（own-check-return-final.json/.stderr）。
本席核验的是自身交付格式，不代替 lead 验收。
结论：C3 met。
