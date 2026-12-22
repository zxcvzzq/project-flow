# PF-STAGE-AUD-04 / C2 — 范围、allowed_paths/forbidden、doc_impact 与只读边界

- 日期：2026-12-23；命令 cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-e1-four-entry-01`。
- 原始日志：`docs/engineering/evidence/PF-STAGE-AUD-04/c2-raw.log`（完整重跑，退出码逐个原样记录）；被审 task JSON 取自 final worktree。

## 一、实际 diff（S3=90bc811c… .. HEAD=D=5fe580ea…）

`git -c core.quotePath=false diff --name-status --no-renames 90bc811c…..HEAD`（exit 0）共 **18** 路径：

```
A	docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C1.md
A	docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C2.md
A	docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C3.md
A	docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C4.md
A	docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C5.md
A	docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C6.md
A	docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md
M	src/cli.ts
M	src/commands/brief.ts
M	src/commands/dispatch.ts
A	src/commands/e1-admission.ts
M	src/commands/managed-job.ts
M	src/commands/run.ts
A	src/core/e1-admission.ts
M	tests/brief.test.ts
M	tests/dispatch.test.ts
A	tests/e1-four-entry.test.ts
M	tests/run.test.ts
```

- `--stat`：18 files changed, 1671 insertions(+), 161 deletions(-)；`--numstat` exit 0，无二进制行（binary-rows=0）。
- `--summary`：10 个 create mode 100644（3 源文件新增、3 测试/证据/回执新增），无重命名、无符号链接/子模块。
- `--raw`：17 个文件 mode 100644，1 个 100755（`src/cli.ts` 为既有可执行位，修改前后均 100755，非模式变更）；`--no-renames`。

## 二、allowed_paths / forbidden 逐路径对照

用本席只读脚本（`/tmp/aud04-membership.mjs`）对 task JSON 的 `allowed_paths`（13 条，含 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**` 与回执）和 `forbidden_paths`（88 条）做同一 glob 匹配：18/18 条为 `ALLOWED not-forbidden`，`badCount=0`，脚本 exit 0。

- 18 路径均落在该包 allowed_paths 内；forbidden 命中 0。
- 未被触碰的代表性禁区：task/book 本身（S3..HEAD diff 为空）、`.flow.json`/`gate.json`/`package.json`/`package-lock.json`/`tsconfig.json`（dep-check exit 0，git diff 为空）、其它任务/证据/回执/账本、`docs/kit/**`、skills、scripts、plugin、既有核心模块（`src/core/authoring.ts`、`contract-seal.ts`、`exec-contract.ts`、`e1-*` 旧模块等均未列于 diff）。
- 未新增依赖（package.json / package-lock.json 不在 diff 中）。

## 三、静态检查与退出码

| 命令 | exit | 关键输出 |
|---|---|---|
| `git diff --check 90bc811c…` | 0 | 无输出（无空白/冲突标记） |
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json --json` | 0 | `{"schemaVersion":1,"ok":true,"taskPath":"docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json","id":"PF-E1-FOUR-ENTRY-01","role":"builder","head":"2f4b30a…","base":"55c0b5d…","errors":[],"warnings":[]}`；stderr 空 |
| 检查后 `git status --porcelain -uall` | 0 | 0 行（worktree clean） |

## 四、doc_impact 与实际 diff / 回执交叉核对

- task JSON `doc_impact` 为 note（无 update）：「本包只改四入口、共享准入模块、CLI 的 --book 选项与相关测试，并新增证据和回执；不更新 docs/DESIGN.md、AGENTS.md、skills 或 docs/kit。E1-A 的说明由冻结任务书和回执承载；完整文档同步留给后续任务。」
- 实际 diff 恰为 4 个源入口模块 + cli.ts + 2 个新准入模块 + 4 个测试文件 + 6 份证据 + 回执（18）；未改 DESIGN.md/AGENTS.md/skills/docs/kit，与 note 一致。
- 回执 `## 变更文件` 列 17 条，恰为实际 diff 18 条减去回执自身（CR-12 约定），逐条一致、无多报/少报。

## 五、审计席自身写入边界

- 允许写集仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-04.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-04/**`；本席未改主仓其它文件、未改被审 worktree（其 HEAD 始终 5fe580e clean）、未 checkout/reset/stash/commit/push/gate。
- 开工状态：主仓 HEAD 55c0b5d（审计 setup，父 90bc811）；worktree HEAD 5fe580e、status 空（`pre-status.txt`；本席的 /tmp 快照亦为 0 行）。
- 实际写入清单见回执 `## 变更文件` 与 `post-status.txt`；除本审计回执与证据目录外无任何写入。

## 结论

**C2 met**：18 路径与固定清单一致、全在 allowed、无 forbidden/二进制/重命名/新依赖；`git diff --check` exit 0；task validate exit 0 errors/warnings 空；doc_impact note 与 diff/回执一致；审计写集未越界。
