# C5 · 窄写集、机械自检与集成候选提交

- 任务：PF-CLI-AUTO-WIRING-01
- 基线：S_W2 = `376e85834cf0da4eb1a829e046251ff7a00a5b35`
- 写集：仅 allowed_paths 四类路径——`src/cli.ts`、`tests/cli-automation-wiring.test.ts`、`docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/**`（5 份 evidence + 14 份日志）、`docs/engineering/tasks/交付-PF-CLI-AUTO-WIRING-01.md`；共 22 个变更文件（含回执自身）；回执「变更文件」列 21 项（按 CR-12 约定不列回执自身）。
- `git -c core.quotePath=false diff --cached --name-status --no-renames S_W2` 与上述 22 项一致（`logs/C5-scope-gates.log`）；`git diff --cached --check S_W2` exit 0；无符号链接、无二进制、`package.json` / `package-lock.json` 未改（无新依赖）。
- 首轮 C5 自检失败记录：日志中测试输出的行尾空白导致 `gitDiffCheck` failed（delivery check exit 1），且回执 `## 变更文件` 含回执自身触发 CR-12 warning。失败日志保留为 `logs/C5-mechanical-self-checks-attempt1-failed.log` / `logs/C5-scope-gates-attempt1-failed.log`；仅对日志做行尾空白剥离（不动内容与计数）并从 `## 变更文件` 移除回执自身后重跑，以下为最终结果（warnings 0）。

## 机械自检（回执定稿后、提交前，本任务新上线命令狗食）

- `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CLI-AUTO-WIRING-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-WIRING-01.md --base=S_W2 --dir=. --json` → **exit 0**，`ok=true`，`boundary=mechanical-preflight-only`，`warnings=[]`；steps.taskValidate / receiptPreflight / checkReturn / gitDiffCheck 全 `passed`，`skippedSteps=[]`。
- `node src/cli.ts task validate --task=... --dir=. --role=builder --json` → **exit 0**，`ok=true`，`errors=[]`，`warnings=[]`；`node src/cli.ts task preflight --task=... --dir=. --json` → **exit 0**，`ok=true`。
- `node src/cli.ts receipt check --task=... --receipt=... --json` → **exit 0**，`ok=true`，`findings=[]`；`node src/tools/receipt-helper.ts check ... --json` 同输入亦 exit 0、findings 0。
- `node src/cli.ts check-return --task=... --receipt=... --base=S_W2 --repo=. --json` → **exit 0**，`ok=true`，`summary.errors=0`，`summary.warnings=0`。
- `git diff --cached --check S_W2` → **exit 0**；`git diff --cached --numstat` 无二进制标记；`package.json`/`package-lock.json` 不在 diff。
- 上述完整 stdout/stderr 与各自 EXIT 码见 `logs/C5-mechanical-self-checks.log`；范围门见 `logs/C5-scope-gates.log`。

## 集成候选

- 唯一本地提交 D（parent=S_W2，branch `pf-cli-auto-wiring-01`）固化 code + 测试 + evidence + 回执；提交后 worktree clean。
- 未 push、未 gate、未 merge main、未改旧证据、未自称 ACCEPTED；移交 lead 绑定 D 并派 Wave 3 整批统一独立审计 PF-CLI-AUTO-BATCH-AUD。
- 本文件/回执内不写 D 的 SHA（自引用）；D SHA 与 tree 由 builder 回报 lead。
