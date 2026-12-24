# C7 · 整批写集纯净、四包机械校验与结论

## 1. 整批写集纯净（独立分析脚本 `scripts/analyze-c7.mjs`：12 PASS / 0 FAIL，exit 0）

- `git -C D_worktree diff --name-status --no-renames S D`：119 条 — `M src/cli.ts` 1 条 + `A` 118 条。逐路径与 4 个任务包 `allowed_paths` 并集匹配：**119/119 全在并集内，0 outside**。
- 分类：新增源码 6（scheduler.ts、scheduler-router.ts、scheduler-store.ts、scheduler-bridge.ts、commands/scheduler.ts、commands/scheduler-exec.ts）；新增测试 4（scheduler-core/store/bridge/e2e.test.ts）；修改既有唯一文件 src/cli.ts（mode 100755→100755，13 insertions）；新增证据 104 个 + 4 份 builder 回执；无其它既有文件改动。
- 受保护文件零改动：`.flow.json` / `gate.json` / `package.json` / `package-lock.json` / `README.md` / `SCHED-CONTRACT.md` / tsconfig 等均未在 diff 中；`package.json` 与 `SCHED-CONTRACT.md` 的 blob id S 与 D 深度同一（零字节改动，无新依赖）。
- raw diff：所有变更均为常规文件 100644（新增）或既有 100755 未改 mode；无 120000 symlink、无新二进制（新 blob 全文无 NUL 字节，`cat-file blob` 检查 0 命中）；文件最大 <2MB（无新大文件）。
- `git diff --check S D` → exit 0，stdout/stderr 空（`scope-diff-check.txt`）。
- D 工作树 HEAD = D 且 `git status --porcelain` 0 行（干净只读）。

## 2. 四份 builder 回执机械校验（临时干净 clone，对应各 builder 交付提交与其基线）

| 回执 | commit | --base | task validate | receipt check | check-return |
|---|---|---|---|---:|---:|
| PF-SCHED-CORE-01 | d442e12… | a4d4fd1…(S) | exit 0 | exit 0 | exit 0（1 warning：本回执自身路径 CR-12 不实际变更） |
| PF-SCHED-STORE-01 | 6fcf147… | a4d4fd1…(S) | exit 0 | exit 0 | exit 0（同上 1 warning） |
| PF-SCHED-BRIDGE-01 | 4ed4834… | a4d4fd1…(S) | exit 0 | exit 0 | exit 0（同上 1 warning） |
| PF-SCHED-CLI-01 | c90d64d… | a779647…(S_W2) | exit 0 | exit 0 | exit 0（同上 1 warning） |

原始输出：`C7-builder-mechanical.log`。说明：CR-12 warning 来自 check-return 的固定行为（actualChangedPaths 会把回执自身先从实际变更中排除，但声明包含自身 → 「declared but not actually changed」warning），该 warning 不改变 exit 0，且 4 份原回执 / 原.check-return 日志均有同样 warning，不是新增失败。

## 3. 本审计自身机械自检（基线 PF_SCHED_AUD_SETUP_OID = a779647…）

（由下面「自检结果」节记录；命令在主工作树执行，只新增/修改 allowed_paths 内证据与回执）

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-MVP1-AUD.task.json --json` → **exit 0**，ok:true，errors:[]，warnings:[]（`C7-own-task-validate.log`）。
- `node src/cli.ts receipt check --task=… --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md --json` → **exit 0**，ok:true，findings:[]（`C7-own-receipt-check.log`）。
- `node src/cli.ts check-return --task=… --receipt=… --base=a779647… --json` → **exit 0**，ok:true，errors 0 / warnings 1：仅有 CR-12「declared … but not actually changed: 交付-PF-SCHED-MVP1-AUD.md」（check-return 自身把回执从 actualChangedPaths 中排除的固定行为，与四包 builder 完全同型；不影响 exit 0）（`C7-own-check-return.log`）。
- 自检过程：首轮 receipt check 失败（SECTION_UNEXPECTED: Criterion coverage；需要决定六字段格式不一致），删除该非法标题并规范六字段后复跑，三项均 exit 0（修正只涉及本审计回执格式，不涉及判据/任务包/代码）。

## 4. 结论依据

- C1–C7 逐项证据见同目录 C1..C6 文档及原始日志。
- **发现 F-01（P1）**：`reworkRound` 全仓无任何递增/赋值路径（只有初始化 0 与读取）；真实事件流连续 3 轮 CHANGES_REQUESTED 后仍路由 planner，maxReworkRounds=2 的强制 lead 分支实际不可达。独立探针：`FINDING-rework-round-unreachable.txt`、`scripts/probe-rework-round-reachability.mjs`。据此 C3⑥ 未满足，结论 **CHANGES_REQUESTED**。
- 其余 limitation 见回执 ## 未验证。本审计结论不构成 gate 结论或 lead 采纳裁决。
