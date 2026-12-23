# C1 · 复审基线、D2 绑定与只读边界

结论文本：**met**。lead 补充绑定优先于 task JSON 的起草时 repo.head：AUD setup/base = `f233a63b97f459f856d7cd24c381c8dd1f881b1d`。

## 只读核验事实（cwd = /Applications/My_everything/dsh/project-flow）

- main HEAD = `f233a63b97f459f856d7cd24c381c8dd1f881b1d`，审计开始时 `git status --porcelain=v1` 为 0 行。
- D2 `git show -s --format='%H %P %s'` → `85be21205762f76eb71fdd2bffac849f0b568ff2 10991526f9bf0a04fc0051edaabe3e00877e31fb PF-DUAL-SEAT-WORKFLOW-01-REWORK-01: close no-estimate writable reviewer bypass and record F1/F2 evidence`；`git rev-parse D2^{tree}` = `f5987131589d2241f2dbf721ea1760e72ee033f0`。
- S2 = `10991526f9bf0a04fc0051edaabe3e00877e31fb`（D2 唯一父，`chore(pf): freeze dual-seat rework task (widened read-only routing scope)`）。
- D0 = `7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`；`git merge-base --is-ancestor D0 D2` = 0；`git rev-parse pf-dual-seat-workflow-01` = D0；D0 tree = `f35d86cad16dd64ee7ecd7a7d16488dd4a574fcc`（原分支未改）。.worktrees/pf-dual-seat-workflow-01 HEAD = D0。
- 返修工作树 `.worktrees/pf-dual-seat-workflow-01-rework-01` HEAD = `85be21205762f76eb71fdd2bffac849f0b568ff2`，branch `pf-dual-seat-workflow-01-rework-01`，`git status --porcelain=v1` = 0 行（审计开始与各次只读运行后均 0 行）。
- 本地提交、未合并：`git merge-base --is-ancestor D2 main` exit 1。
- D2 commit 时间 `2026-12-23T20:28:56+08:00`，S2 `2026-12-23T20:20:05+08:00`。

## 审计 diff base 与增量

- 固定审计 base = S2；`git -c core.quotePath=false diff --name-status --no-renames S2 D2` = 71 路径（66 A + 5 M），见 `raw/s2-d2-names.txt`。
- D0..D2 = 75 路径；仅多出 4 个 setup 任务/任务书（REWORK 与 AUD 的 task.json/book），无其它；见 `raw/d0-d2-names.txt` 与 C6。
- `git diff --check S2 D2` = 0，`raw/diffcheck.txt` 为空。

## 读回来源（全部自读，不抄 builder 结论）

- `docs/engineering/review/审查-PF-DUAL-SEAT-WORKFLOW-01-AUD-2026-12-23.md`：F1（P1：无 estimate auditor/reviewer + writable executor 可 exit0 completed，reviewer 实际执行）与 F2（P2：green-attempt 命名/退出码证据不足）。
- 原审计回执 `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md`、原证据 C2-isolation-handoff.md / C5-tests-full-check.md。
- REWORK task.json（role=builder，allowed 含 run.ts + 4 测试 + REWORK evidence + REWORK receipt）与任务书 C1–C6；AUD task.json（role=auditor，read_only=true）与任务书；lead 派工补充（base=f233a63、D2/S2 绑定、结论三选一）。
- D2 worktree（只读）的 src/commands/run.ts、dual-seat.ts、四个测试 diff、REWORK 回执（status=READY_FOR_REVIEW，12 个 `## ` 节）、REWORK evidence/manifests/logs。
- 归档副本：`git archive D0 | tar -x -C /private/tmp/aud-rew-01/d0`、`git archive D2 | tar -x -C /private/tmp/aud-rew-01/d2`；审计只针对这两份只读导出运行 fixture，不引用 main 现行源码当 D2。

## 只读证明

本次 AUD 只写 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/**` 与 AUD 回执；未改 D0/D2/main 源码、测试、旧任务/评审/证据、配置；未 commit/push/gate/merge；未调用真实模型/网络/宿主；临时 fixture 只在 `/private/tmp/aud-rew-01/**`。完整清单见 C6。
