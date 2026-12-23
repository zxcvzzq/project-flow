# C6 · 范围、只读和交付自检

## 1. 审阅前基线（写入前）

- cwd：`/Applications/My_everything/dsh/project-flow`。
- `git rev-parse HEAD` = `8fdfbba921622952f8c1a3c7964fc72c0bff4d66`（S）；`HEAD^{tree}` = `99d5775d155af320db151d8d6c02c24ff65fbda1`。
- `git status --porcelain=v1 --untracked-files=all` 输出为空（0 行）。`git diff --stat S...HEAD` 为空。
- 任务书固定 main `1f75d7df46eeb205ebf9f723fde35129a6109195`（tree `4f0faa06ad6d5433dc60badf82d4f68e5d7064cd`） = `S^`；`git diff --name-status 1f75d7d S` 仅 8 个 setup 任务包/书 A。lead 补充指定 S 为 check-return/delivery base。

## 2. 允许写集与实际写入

任务允许写：`docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md` 与 `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/**`。实际只新增以下 7 文件（均 untracked、未 commit）：

- `docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md`
- `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/baseline-and-meaning.md`
- `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/criteria-review.md`
- `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/spot-checks.md`
- `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/limitations.md`
- `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/verdict-and-independence.md`
- `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/scope-and-receipt-check.md`

未改 src/、tests/、旧 PF-READY-01 回执与证据、任务包/任务书、其它任务/评审/账本/产品文档；未写仓库外业务文件，只在 /tmp 建独立只读夹具文件。

## 3. 执行与未执行命令

执行（只读/允许输出）：`git rev-parse/show/diff/status/cat-file/merge-base`（只读）、读文件/哈希重算、`node --test tests/ready.test.ts`、`npm run typecheck`、`npm run docs:check`、`/tmp` 夹具的 `node src/cli.ts ready …`、本回执写后 `check-return`。

未执行：`npm run check`（OP-008 全量需独占，任务书明确未要求）、checkout、reset、stash、commit、push、gate；未改 main/其它 worktree；未发真实派发/网络/凭据请求。

## 4. 写完后的 git status 读回

- 在共享工作树（`/Applications/My_everything/dsh/project-flow`，HEAD=S）执行 `git status --porcelain=v1 --untracked-files=all` → exit 0：本席 7 个允许文件均为 `??`（未跟踪、未 commit）；同时出现 `docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/**` 的 8 个兄弟审计未跟踪文件（非本席写入，本席未触碰/移动/删除）。共享工作树中同时存在兄弟任务的未跟踪文件，`check-return --base=S` 会把它们计入实际变更并报 CR-12，因此未在共享工作树得到最终 exit 0。
- 隔离读回（由 lead 执行并在消息中回报）：lead 在临时 worktree `/private/tmp/pf-audit-c4-wt` 中 `detach` 到 S=`8fdfbba921622952f8c1a3c7964fc72c0bff4d66`，仅复制本任务 7 个允许文件，未带入 E2 的任何未跟踪文件，再运行下方 check-return。该隔离 worktree 只有本任务的回执与 6 个 evidence 文件，不共享工作树的 E2 兄弟文件。

## 5. check-return（delivery: requireCommit=false, checkReturn=true, base=HEAD=S）

命令（lead 在隔离 worktree `/private/tmp/pf-audit-c4-wt` 以 S 为 base 实跑）：

`node src/cli.ts check-return --task=docs/engineering/tasks/PF-READY-01-CLOSEOUT-01.task.json --receipt=docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md --base=8fdfbba921622952f8c1a3c7964fc72c0bff4d66 --json`

真实结果：**EXIT=0**，`ok:true`，`errors=0`，`warnings=1`。唯一 warning 为自指 CR-12：`declared in ## 变更文件 but not actually changed: docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md`——回执自身列在 `## 变更文件` 中，而 check-return 的 actual-diff 集合排除回执自身，因此保留这 1 条 warning；不是无 warning，也不把该警告抹成通过。

此前本席在共享工作树直接运行的两次 check-return 均 exit 1（首次 errors=7/warnings=1，含本席 CR-06、CR-13 与 5 条 E2 兄弟未跟踪文件 CR-12；第二次 errors=9/warnings=1，含本席 CR-13 与 8 条 E2 兄弟未跟踪文件 CR-12，CR-06 已消失）；本席随后修复回执的 CR-13，改完即按 lead 指令停手，未再在共享工作树复跑。最终 exit 0 以上述隔离 worktree 实跑为据。

