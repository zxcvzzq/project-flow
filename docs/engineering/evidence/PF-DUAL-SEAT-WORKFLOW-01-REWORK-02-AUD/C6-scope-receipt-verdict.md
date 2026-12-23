# C6 · 写集、回执、机械校验、接受标准与三选一结论

## 写集（D3 交付）

- 独立执行 `git -c core.quotePath=false diff --name-status --no-renames S3 D3`：**72 个路径 = 70 A + 2 M**——69 个 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**`（A）、`docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md`（A）、`tests/fixed-layout.test.ts`（M）、`tests/fixed-layout-custody.test.ts`（M）。全部落在 REWORK-02 allowed 四类内，且 custody 仅 :748 一行（见 C2）。
- `git diff --check S3 D3` → exit 0；`git diff --summary S3 D3` 全部为 `create mode 100644`（无符号链接/可执行位变更）；numstat 无二进制（无 `-`）；`git diff --name-only S3 D3` 不含 `src/`、`skills/`、`scripts/`、`plugin/`、`package.json`、`package-lock.json`、配置或旧证据（计数 0）。
- 对照 D2..D3：仅新增 S3 的 4 个 setup 任务文件（AUD task/book、REWORK-02 task/book）＋上述 72 个 allowed 文件；`src/`、其他 tests、旧 evidence 0 改动（raw/c6-final-state-and-scope.txt）。

## 独立机械自检（cwd=D3 worktree，经 audit-runner，exit 与 stdout 原样）

| 命令 | exit | 关键结果 |
|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --json` | 0 | ok:true，errors:[]，warnings:[] |
| `node src/tools/receipt-helper.ts check --task=…-REWORK-02.task.json --receipt=…-REWORK-02.md --json` | 0 | ok:true，findings:[] |
| `node src/cli.ts check-return --task=…-REWORK-02.task.json --receipt=…-REWORK-02.md --base=ecd7fc9914… --json` | 0 | ok:true，errors:0，warnings:1（唯一为 CR-12：declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md`，check-return 排除回执自身的既有规则，与 builder 自报一致） |

日志：`raw/c6-task-validate-d3.*`、`raw/c6-receipt-helper-d3.*`、`raw/c6-check-return-d3.*`；本审计 check-return stdout sha256 `bb1a6ffe…` 与 builder 外置 post-commit 的 check-return stdout 相同。

## D3 回执自读

D3 `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md`（148 行）含：front matter 6 字段（doc_type: delivery_receipt、status: READY_FOR_REVIEW）、一句话结果、变更文件、逐条判据结论 C1–C6、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现；结论口径为“READY_FOR_REVIEW”不预称 ACCEPTED；C4/C5 明确更正 F4 与提交前快照边界。

## 接受标准与三选一结论

- C1 met（绑定/祖先/clean/只读边界）；C2 met（仅 C7 maxBuffer 64MiB→256MiB + custody :748 摘要一行；sha 实测一致；C7 断言/负例/5 项 slice/字节级 compareMaps 未弱化；archive 72,099,840 B）；C3 met（D2 exit1 9/8/1 ENOBUFS → D3 exit0 9/9；custody 27/27；定向 148/148；typecheck/docs:check exit0）；C4 met（D3 clean 树独占 `npm run check` exit0，2503/2503，0 fail/cancel/skip/todo，前后 clean，采样无并发）；C5 met（manifest/sha 0 mismatch，F4 更正，旧证据保留，无自证循环）；C6 met（写集最小、机械校验通过）。
- **唯一结论：ACCEPTED_WITH_LIMITATION**，仅限离线返修边界。**不是**真实模型/网络/宿主验收，**不是**原 D0 已接受，**不是** C3/C5/C6/B4 验收；不代替 lead 采纳，本审计不运行 gate/merge/push。

## 独立性记录与开始/结束只读证明

- 审计者 auditor-dual-seat-rework-02 为独立只读子会话，未参与 D0/D2/S3/D3 实现，未修改源码/测试/任务包/旧回执/旧证据；未调用真实模型/网络/宿主/凭据；未建临时 fixture（全部测试在既有 clean worktree 只读运行）。
- 审计开始（写任何文件前，21:37+0800）：main HEAD=2a3ec17…，`git status --porcelain=v1` 为空。结束（写 AUD 证据/回执前 13:47Z）：main 新增仅有 `?? docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/`；D3 HEAD=D3/status 0 行；D2 HEAD=D2/status 0 行。
- 审计只写 allowed 两项：本 AUD 回执与 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/**`；本审计的 AUD 回执 check-return（`--base=2a3ec178…`）见回执正文。

