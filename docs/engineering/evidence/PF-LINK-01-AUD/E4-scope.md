# E4 · 范围证据：只触碰允许路径，不改产品/测试/判据/历史证据

- 对应判据：`PF-LINK-01-AUD-FIX/E4` —— 只触碰允许路径；不改产品代码、测试、scaffold 行为、任务包判据或历史证据；不运行 `flow gate`、不提交、不 push。
- 结论：**满足（PASS，含一处任务包 allowed_paths 缺口说明）**。
- 执行环境：macOS，Node `v24.14.1`，npm `11.11.0`；HEAD=`f1a73b4a9e6a8eb8e5631864b177c375d1f5f76a`，分支 `pf-link01`。
- 时间：2026-12-06。

## 〇、命令与退出码

```text
$ git rev-parse HEAD
f1a73b4a9e6a8eb8e5631864b177c375d1f5f76a
exit 0

$ git -c core.quotepath=false status --porcelain=v1 -uall | wc -l
9
exit 0

$ git diff --name-only HEAD -- src tests scripts plugin skills gate.json package.json package-lock.json models.json models.example.json .flow.json
（空）
exit 0
```

- 以上均为只读 git 查询，不写仓库。

## 一、最终工作树改动（`git status --porcelain=v1 -uall`）

```text
$ git -c core.quotepath=false status --porcelain=v1 -uall
 M docs/engineering/tasks/交付-PF-LINK-01-AUD.md
?? docs/engineering/evidence/PF-LINK-01-AUD/C1.md
?? docs/engineering/evidence/PF-LINK-01-AUD/C2.md
?? docs/engineering/evidence/PF-LINK-01-AUD/C3.md
?? docs/engineering/evidence/PF-LINK-01-AUD/C4.md
?? docs/engineering/evidence/PF-LINK-01-AUD/C5.md
?? docs/engineering/evidence/PF-LINK-01-AUD/E2-rerun.md
?? docs/engineering/evidence/PF-LINK-01-AUD/E4-scope.md
?? docs/engineering/tasks/交付-PF-LINK-01-AUD-FIX.md
```

- 计数：9 个路径 = 7 个证据文件（C1–C5、E2、E4）+ 1 个审计回执 + 1 个交付回执。
- 全部落在任务包 `allowed_paths` 的以下声明内：
  - `docs/engineering/evidence/PF-LINK-01-AUD/**`
  - `docs/engineering/tasks/交付-PF-LINK-01-AUD.md`
- 交付回执 `docs/engineering/tasks/交付-PF-LINK-01-AUD-FIX.md` 是交付契约要求的固定产物，但任务包 `allowed_paths` 未显式列出它；本文件如实列出，作为任务包缺口交 lead（见交付回执 F3 与`## 需要人工复核`）。

## 二、产品/测试/判据/历史证据零改动

```text
$ git diff --name-only HEAD -- src tests scripts plugin skills gate.json package.json package-lock.json models.json models.example.json .flow.json
（空）
exit 0

$ git status --porcelain=v1 -uall -- \
    docs/engineering/tasks/PF-LINK-01.task.json \
    docs/engineering/tasks/任务书-PF-LINK-01.md \
    docs/engineering/tasks/交付-PF-LINK-01.md \
    docs/engineering/evidence/PF-LINK-01/ \
    docs/engineering/tasks/PF-LINK-01-AUD.task.json \
    docs/engineering/tasks/任务书-PF-LINK-01-AUD.md
（空）
exit 0
```

- 未改 `src/**`：`scaffold.ts`、`auto.ts`、`index.ts` 均无工作树改动。
- 未改 `tests/**`：`scaffold.test.ts`、`index.test.ts`、`auto.test.ts` 均无改动。
- 未改 `scripts/**`、`plugin/**`、`skills/**`、`gate.json`、`package.json`、`package-lock.json`、`models*.json`、`.flow.json`。
- 未改 `PF-LINK-01` 任务包、任务书、施工回执、历史证据目录；只改了审计回执 `交付-PF-LINK-01-AUD.md`，这是 E3 明确要求的归档更新。
- 未改 `PF-LINK-01-AUD-FIX` 任务包与任务书（`PF-LINK-01-AUD-FIX.task.json`、`任务书-PF-LINK-01-AUD-FIX.md` 保持 setup commit 原样）。

## 三、提交、gate、push

```text
$ git rev-parse HEAD
f1a73b4a9e6a8eb8e5631864b177c375d1f5f76a

$ git log -1 --oneline
f1a73b4 chore(pf): prepare PF-LINK-01 audit evidence repair

$ test ! -e docs/engineering/evidence/gate-latest.json && echo "no gate-latest.json"
no gate-latest.json
```

- HEAD 未移动：没有新提交。
- 未运行 `flow gate`：没有新的 `gate-latest.json`；未写 gate 结论。
- 未 push：没有执行 `git push`，也没有执行 `flow push`。
- 未运行 `flow auto next/run`、未操作 KIE。

## 四、允许/禁止路径核对

- 允许路径（任务包）：
  - `docs/engineering/evidence/PF-LINK-01-AUD/**`
  - `docs/engineering/tasks/交付-PF-LINK-01-AUD.md`
  - `docs/engineering/tasks/PF-LINK-01-AUD-FIX.task.json`
  - `docs/engineering/tasks/任务书-PF-LINK-01-AUD-FIX.md`
  - `docs/engineering/experience/GEN-PF-LINK-01-AUD-FIX.md`
- 本次实际改动：`docs/engineering/evidence/PF-LINK-01-AUD/**` 7 个文件 + `docs/engineering/tasks/交付-PF-LINK-01-AUD.md` + 本回执。前两类逐项在允许路径内；本回执路径的缺口见上。
- 禁止路径未命中：`src/**`、`tests/**`、`scripts/**`、`plugin/**`、`skills/**`、`README.md`、`docs/engineering/README.md`、`docs/engineering/tasks/README.md`、`gate.json`、`package*.json`、`models*.json`、`docs/DESIGN.md`、`docs/design/**`、`docs/kit/**`、`docs/engineering/plans/**`、`docs/engineering/ledger/**`、`docs/engineering/review/**`、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/runs.jsonl`、`docs/engineering/evidence/PF-LINK-01/**`、`PF-LINK-01` 任务包/任务书/施工回执/审计任务包与任务书、KIE 目录。

## 五、限制

- `git status` 的路径带引号/八进制是 git 对非 ASCII 路径的默认展示；`-uall` 已展开目录，计数 9 是实际文件数。
- “未运行 gate/未提交/未 push”是负面事实：本文件用 HEAD 未移动、无 `gate-latest.json`、无新提交来佐证，但不能证明进程历史中从未有失败的尝试；派单与执行日志未记录任何 gate/commit/push 调用。
- 本文件是范围证据，不是产品测试；它不替代 `check-return`、gate 或 lead 的独立复核。
