# C5 · 极窄写集、机械自检与 READY_FOR_REVIEW 本地交付提交

## 写集（相对 S_W2 = a779647123f40052b034c78adc4ef287ac2bbb3b）

- `git -c core.quotePath=false diff --name-status --no-renames a779647…` 仅包含：
  - `M src/cli.ts`（13 行新增：import / USAGE 行 / Notes 4 行 / help sched / case 'sched' / parseArgs catch 回退；既有命令与文本零改动）
  - `A src/commands/scheduler.ts`
  - `A tests/scheduler-e2e.test.ts`
  - `A docs/engineering/evidence/PF-SCHED-CLI-01/**`
  - `A docs/engineering/tasks/交付-PF-SCHED-CLI-01.md`
- Wave 1 源码/测试（scheduler-core/store/bridge、scheduler-exec.ts 等）零改动；无 package.json/依赖/二进制/符号链接变更；`git diff --check a779647…` exit 0（证据日志行尾空白已剥离，不改变内容）。

## 机械自检（提交后复跑，结果与日志）

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-CLI-01.task.json --json` → exit 0，ok=true（task-validate.log）。
- `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-CLI-01.task.json --json` → exit 0，ok=true（task-preflight.log）。
- `node src/cli.ts receipt check --task=… --receipt=docs/engineering/tasks/交付-PF-SCHED-CLI-01.md --json` → **exit 0**，ok=true，findings=[]（receipt-check.log / receipt-check.exit）。
- `node src/cli.ts delivery check --task=… --receipt=… --base=a779647… --json` → **exit 0**，ok=true（四步 taskValidate/receiptPreflight/checkReturn/gitDiffCheck 全通过；worktreeDirty 只因随后写入的本目录自检日志未提交；见 delivery-check.log / delivery-check.exit；head=4ddbd908b4802a04dcf8de77b5ececf45493cabe）。
- `node src/cli.ts check-return --task=… --receipt=… --base=a779647… --json` → **exit 0**，errors=0，warnings=1（仅 CR-12：`## 变更文件` 声明的回执自身不计入 actual diff，既有 Wave 1 回执同样声明自身；非阻断，见 check-return.log / check-return.exit）。
- 初次提交 b4557933bb03c73d2d96bdc63e23225156e037d5 的 receipt check 曾因回执多出 `## 派单预算`（receipt preflight 的 SECTION_UNEXPECTED）exit 1 → 移除该节（预算记录改留本证据文件与任务书）后 receipt check/delivery check 均 exit 0（第二次提交 4ddbd908b4802a04dcf8de77b5ececf45493cabe）。
- 交付提交：本地分支 `pf-sched-cli-01` 上两次提交（实现+测试+证据+回执 b455793…；回执节修正 4ddbd90…），随后第三次本地提交纳入自检日志与本 C5 更新；最终 `D_SCHED` = `git rev-parse HEAD`、tree = `git rev-parse HEAD^{tree}`（不 push，不碰 main，不运行 gate）。
- 回执：front matter 六字段齐全、`doc_type: delivery_receipt`、`status: READY_FOR_REVIEW`、`verified_against: a779647…`；十节 + `## 派单预算` 齐全；`## 需要决定` 为「无」；`## 经验系统交付检查` 记 OP-002/OP-010/OP-008 采纳与拒绝理由，`## 本次发现` 为「无新增」。
