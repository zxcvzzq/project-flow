# PF-STAGE-AUD-11 · C2 证据 · 范围、allowed/forbidden、doc_impact 与只读边界

审计席：DSH 子会话 `auditor-stage-11`。日期：2026-12-23。被审 cwd=`.worktrees/pf-run-budget-evidence-01`（HEAD=D=`00c09437dd942e6d73636003fb38a5e8b1d881fa`）。
原始输出：`aud11-scope.txt`（脚本 `aud11-scope.mjs`，exit 0）、`aud11-diff-name-status.txt`（exit 0）、`aud11-diff-stat.txt`（exit 0）、`aud11-diff-check.exit`（0）、`aud11-target-task-validate.json`（exit 0）。

## 1. 实际 diff：19 路径（4 M + 15 A）

`git -c core.quotePath=false diff --name-status --no-renames d39676f57e349778f9532d4392ddf762dc64bbe8..HEAD`（在 final worktree）→ exit 0，19 条：

- M（4）：`src/cli.ts`、`src/commands/run-evidence.ts`、`src/commands/run.ts`、`tests/run-evidence-runner.test.ts`
- A（15）：`tests/run-budget-evidence-runner.test.ts`；`docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/` 下 C1–C6.md 共 6 份、docs-check.log、full-check-summary.log、new-combined-tests.log、red-before-green.log、targeted-tests.log、task-validate.log、typecheck.log 共 7 份；`docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md`
- `git diff --stat S10..D` → `19 files changed, 1769 insertions(+), 46 deletions(-)`，与派工起草值一致（`aud11-diff-stat.txt`）。

## 2. allowed_paths / forbidden / 模式 / 二进制 / 重命名

- 被审 task 的 `allowed_paths`（7 条）：`src/commands/run.ts`、`src/commands/run-evidence.ts`、`src/cli.ts`、`tests/run-evidence-runner.test.ts`、`tests/run-budget-evidence-runner.test.ts`、`docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/**`、`docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md`。
- 逐路径匹配（`aud11-scope.mjs` 用同一 glob 匹配）：19/19 `allowed=true`、`forbiddenMatch=false`；`A=15 M=4 notAllowed=0 forbiddenHit=0`。
- `git ls-tree -r D` 在 19 路径上的模式：`100644`×18、`100755`×1（`src/cli.ts`，S10 起即为 100755）；无符号链接（120000）、无子模块（160000）。`git diff --numstat` 全为数字，`binaryCount=0`；`--no-renames` 下 name-status 仅 A/M，无 R/C。
- 未新增依赖：`package.json`、`package-lock.json`、`tsconfig.json`、`models.json`、`models.example.json`、`gate.json`、`.flow.json` 均无 diff。
- 未触碰受保护路径（`git diff --name-only S10..D -- <path>` 每个无输出，`aud11-scope.txt` §protected）：`src/core/run-evidence.ts`、`src/core/run-budget.ts`、`src/core/budget-gate.ts`、`src/commands/run-budget.ts`、`src/commands/managed-job.ts`、`src/commands/job-supervisor.ts`、`src/core/run-continue.ts`、`docs/DESIGN.md`、`AGENTS.md`、`docs/kit`、`skills`、`docs/engineering/plans`、`docs/engineering/review`、`docs/engineering/ledger`、`docs/engineering/experience`、`docs/engineering/audit`、B1/B2/E1-C 旧任务/书/回执/证据、台账文件（agent-runs.jsonl/quota.jsonl/runs.jsonl/index.json/gate-latest.json）、`package*.json`/配置。
- `git diff --check S10` → exit 0，无输出（`aud11-diff-check.txt` 0 B）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --json` → exit 0，`ok:true`、`errors:[]`、`warnings:[]`（`aud11-target-task-validate.json`）。

## 3. 代码 diff 实质抽读（只读）

- `src/cli.ts`：仅 2 行 usage 文案（L235 `RUN_USAGE`、L309 help 的 run evidence 行）；`git diff` 无 parser/选项/逻辑改动，无新 CLI 选项。新文案说明与 `--dry-run`/`--managed` 仍互斥、前台可与显式预算对组合、attempt 1 only、reserve→begin→executor→settle→seal、budget 不把 evidence unknown 变 success。
- `src/commands/run-evidence.ts`：仅 `RUNNER_CAPTURE_MISSING_REASONS` 的 `budget-before`/`budget-after` 两条缺省原因文字（L104–105）由“互斥”说明改为“前景 runner 不产出原始 before/after 快照角色”；未改 seal/verify 核心。
- `src/commands/run.ts`（50+/34−）：移除 evidence 块内预算对互斥拒绝（L674–679）；抽 `beginEvidenceForAttempt`（L1056–1094）；B2-only 保留 loop 前 begin（L1096–1098）；组合 attempt 内 reserve→begin（L1197–1218）→queue/start→spawn；正常路径先 settle（L1538–1566）后 seal（L1568–1581）；外层 catch 先 pending worst-case settle（L1653–1670）再 seal（L1671–1676）再重抛；`ok` 仍 `runOk && evidenceGateOk`（L1680–1698）；budget/runEvidence 双摘要并存（L1737–1738、L1817–1830）。
- `tests/run-evidence-runner.test.ts`（14+/8−，2 个 hunk）：仅旧 C1 互斥/help 断言同步——把“合法预算对+证据必须互斥”改为“不完整/缺失预算对仍 exit 2 且 `LEDGER_NOT_FOUND`、无栈、无副作用”，help/RUN_USAGE 断言更新为允许组合与 attempt 1 only；其余 guard（`assertNoAttemptLedger`、`existsSync` 副作用断言等）保留，未见弱化其他 guard。
- `tests/run-budget-evidence-runner.test.ts`：新增 1190 行、30 个 `test(`（全离线临时目录/临时 git/假本地 executor；见 `criterion-evidence.md`）。

## 4. doc_impact

- 被审 task `doc_impact` 只有 `note`，无 `update`：`本包只新增/修改前台预算×证据组合接线、测试、证据与回执；run usage/help 文字在 src/cli.ts 内更新。按 B1/B2 口径不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，因此无必须更新的既有文档。`
- 实际 diff 仅 3 源码/2 测试/13 evidence/回执；无既有设计/说明文档改动，help 文案在 `src/cli.ts` 内更新；与 doc_impact note、回执一致。

## 5. 被审回执 `## 变更文件` 与 diff 对照

- 被审回执 `## 变更文件` 18 条（CR-12 排除回执自身）= `S10..D` 19 条去掉回执：`listed=18`、`diffMinusReceipt=18`、`missingFromReceipt=[]`、`extraInReceipt=[]`（`aud11-scope.txt`）。

## 6. 审核席自己的写集与只读边界

- 本席只写 `docs/engineering/tasks/交付-PF-STAGE-AUD-11.md`（本回执）与 `docs/engineering/evidence/PF-STAGE-AUD-11/**`（本审计证据）。
- 被审 worktree：审计前后 `git status --porcelain -uall` 为空（exit 0），HEAD=D 未变；本席未在其中写入，未 checkout/reset/stash/commit/push/gate。
- main：HEAD 保持 `927efab1d18f718b5424e64a49ff2779392f39b8`；`git status --porcelain -uall | grep -v '^?? docs/engineering/evidence/PF-STAGE-AUD-11/'` 无输出（无 allowed 外变更），无 tracked 修改。
- 未修改被审 task/book/回执/证据/源码/测试/配置/账本；未改本审计 task/book。

## 结论

C2 **met**：19 路径恰为 allowed 覆盖（4 M + 15 A），forbidden 0，无符号链接/二进制/重命名/依赖变更，受保护文件与旧证据/账本/配置均无 diff；doc_impact 与实际 diff、回执一致；`git diff --check` 与 task validate 均 exit 0；被审 worktree 保持 clean；本席写集仅在 allowed 域内。
