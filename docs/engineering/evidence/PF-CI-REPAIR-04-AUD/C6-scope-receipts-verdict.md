---
title: "C6 写集、双侧机械自检与三选一结论证据"
doc_type: evidence
status: READY_FOR_REVIEW
owner: auditor-ci-repair-04
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# C6 — 写集、机械自检、结论

判据结论：**met**。

## 写集与卫生（独立复核）

- `git -c core.quotePath=false diff --name-status --no-renames S D` 共 **70** 路径：A 66、M 4；四份测试 + 65 个 builder 证据 + 1 个回执。`outsideAllowed=0`、`forbiddenChanged=0`（`logs/C1-scope-audit.json`、`logs/C1-diff-name-status.txt`）。
- `git diff --check S D` exit **0**；所有变更 new mode `100644`，无二进制 numstat、无 symlink/gitlink、无 `dist/`。
- `git diff S D -- src .github package.json package-lock.json docs/RUNBOOK.md docs/DESIGN.md docs/engineering/plans tests/e1-four-entry.test.ts tests/eval-matrix.test.ts tests/fixed-layout-custody.test.ts tests/fixed-layout-init.test.ts tests/archive-restore.test.ts dsh-pf-route-config` 为空（`logs/C1-binding-and-protected.txt`）。
- package.json/package-lock.json/workflow blob S=D（`logs/C3-config-immutability.txt`）。

## builder 侧机械自检（审计独立复跑）

最终通过结果位于 `logs/C6-builder-*`（JSON/stderr/exitcode）；运行前临时把本次审计证据目录移至 `/tmp` 并校验恢复前后文件 SHA-256 manifest 相同，以使审计输出不混入 `--base=S` 的 builder 实际变更集。该窗口 `git status --porcelain` 前后均 0 行（`logs/C6-builder-clean-start-status.txt` / `...after-status.txt`、`C6-evidence-manifest-restore.diff` 为空）。

| check | exit | 关键结果 |
|---|---:|---|
| task validate | 0 | ok true，errors=[] |
| task preflight | 0 | ok true，warnings=[] |
| receipt check | 0 | ok true，findings 空 |
| delivery check --base=S | 0 | ok true，4 个步骤 passed；errors=0，warnings=1（仅 CR-12：回执被自身排除实际 diff） |
| check-return --base=S（附加） | 0 | ok true，errors=0，warnings=1（同上回执自指） |

环境反例保留：在本次审计证据已存在于工作树时首次运行 delivery-check/check-return，因审计证据未列入 builder 的 `## 变更文件` 报 CR-12、exit1。失败输出保留为 `logs/C6-builder-delivery-check-dirty-attempt.*` 与 `logs/C6-builder-check-return-dirty-attempt.*`；它不是 builder 原件缺陷。隐藏本审计输出后的干净 D 重跑得到全 exit0。

## 本审计侧机械自检

- **task validate**: exit **0**，`ok=true`，`errors=[]`、`warnings=[]`（`logs/C6-audit-task-validate.json/.exitcode`）。
- **receipt check**: exit **0**，`ok=true`，`findings=[]`（`logs/C6-audit-receipt-check.json/.exitcode`）。
- **check-return --base=S_AUD**: exit **0**，`ok=true`，`errors=0`、`warnings=1`；唯一 warning 是 CR-12 本审计回执被自身排除实际变更集，无 error（`logs/C6-audit-check-return.json/.exitcode`）。
- 执行位置与只读边界：按任务书 C6，从主仓 main 根（`cwd=/Applications/My_everything/dsh/project-flow`，HEAD=`ed0c6ee62…`，status 0 行）以绝对路径读取审计工作树的任务包与回执；只向审计工作树的允许日志路径写输出，未写 main。上下文 `logs/C6-audit-selfcheck-context.txt`。任务包/回执读取，`main` 未改。
- 早先试跑在 D 工作树以 `--base=S_AUD` 调 check-return，因基线早于 D，实际 diff 含 70 个 builder 路径并触发审计 `## 变更文件` 只允许本席路径的 CR-04；这不属于本席写集，转按任务书 C6 在 main 根运行本席自检。builder 侧已经在干净 D 通过了以同一 base 的 delivery/check-return（见上）。

## 最终判定

C1–C6 全部 met，无 P0/P1/P2 阻断缺陷。按任务书规则为 **ACCEPTED_WITH_LIMITATION**：真实 GitHub Actions macOS 全步（含在线 deps:check）和两个按边界未触及的同源风险保留为 limitation，详见交付回执。
