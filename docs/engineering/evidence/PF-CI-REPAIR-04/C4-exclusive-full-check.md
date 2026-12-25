---
title: "PF-CI-REPAIR-04 C4：干净工作树 OP-008 独占完整 npm run check（exit 0）"
doc_type: evidence
status: READY_FOR_REVIEW
owner: builder-ci-repair-04
last_verified: 2026-12-25
verified_against: ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e
---

# C4 证据 · OP-008 独占完整 `npm run check`

- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04`（C1–C3 已完成；`dist/` ignored，不构成污染）
- 基线：`S_CI4 = ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`
- 命令：`/usr/bin/time -p npm run check`（cwd=worktree；`check = npm run typecheck && npm test`，`test = node --test tests/*.test.ts`）
- 独占窗口：本派工即 lead 授予的本地测试独占窗口；开始前 `ps` 确认零外部并发测试进程

## Pre `ps` 采样

`logs/C4-full-check-pre.ps.txt`：

```text
### C4 PRE-SAMPLE 2026-12-25T10:27:58+0800
---END-PRE---
```

## 真实执行结果

- 起始：2026-12-25T10:27:58+0800（命令启动）；结束：约 10:35:43+0800
- exit code：**0**（`logs/C4-full-check.exitcode` 内容 `exit=0`；日志内 `### EXIT=0`）
- 测试计数：`ℹ tests 2879` / `ℹ pass 2879` / `ℹ fail 0` / `ℹ cancelled 0` / `ℹ skipped 0` / `ℹ todo 0`（`duration_ms 463064.322833`）
- 计时：`real 464.26`，`user 1775.48`，`sys 570.71`
- 完整日志：`logs/C4-full-check.log`（含 typecheck 与全量 2879 条测试；tail 见下）

```text
ℹ tests 2879
ℹ suites 0
ℹ pass 2879
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 463064.322833
real 464.26
user 1775.48
sys 570.71
### EXIT=0
```

## Mid 周期 `ps` 采样（10 次，10:28:02 → 10:31:05，每 ~20s）

- 归档：`logs/C4-full-check-mid.ps.txt`（`### C4 MID-SAMPLE 1..10`）
- 采样中 `node --test` 进程只有两个角色：根测试进程 PID 44711（父进程 44680 = 本次 `npm run check` 的 npm 进程）与其子进程（PPID 均 44711）；PPID 统计：44711 × 70 行、44680 × 10 行
- 无任何非本次 check 派生树的外部 `node --test` / `npm run check|test` 进程

## Post `ps` 采样

`logs/C4-full-check-post.ps.txt`：

```text
### C4 POST-SAMPLE 2026-12-25T10:35:45+0800
---END-POST---
```

（过滤为空：无残留测试进程。）

## 工作树状态

- `git status --porcelain=v1` 仍仅 5 项（4 个允许测试文件 M + `docs/engineering/evidence/PF-CI-REPAIR-04/` 未跟踪）；`dist/` ignored 无未跟踪污染
- 未修改 `package.json` 阈值，未跳过任何测试
