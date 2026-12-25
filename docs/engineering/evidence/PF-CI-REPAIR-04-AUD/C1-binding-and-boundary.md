---
title: "C1 绑定、血缘与受保护路径独立核验"
doc_type: evidence
status: READY_FOR_REVIEW
owner: auditor-ci-repair-04
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# C1 — 五项绑定、血缘、工作树与受保护路径

判据结论：**met**。证据原始输出见同目录 `logs/C1-binding-and-protected.txt`、`logs/C1-scope-audit.json`、`logs/C1-diff-name-status.txt`、`logs/C1-diff-numstat.txt`、`logs/C1-diff-check.txt`。

## 五项 lead 绑定

- 审计工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud`。
- `PF_CI4_D_OID=ec9d60d0ac3272de11c0246961aced25e6124bb0`：`git rev-parse HEAD` 精确相等；提交为 detached HEAD，父提交只有 `ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`，主题 `PF-CI-REPAIR-04: disable git auto maintenance in four snapshot tests`。
- `PF_CI4_D_TREE=99c751bf3dd3ae574181ec6fd541457f4bef4cfb`：`git rev-parse HEAD^{tree}` 精确相等。
- `PF_CI4_S_OID=ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`：正是 D 的父提交；`git merge-base --is-ancestor S D` exit 0。
- `PF_CI4_AUD_SETUP_OID=ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`：与绑定主仓 main HEAD 一致。
- 工作树初始只读检查 `git status --porcelain=v1 --untracked-files=all` 为空；之后仅本审计在允许目录新增证据。`git diff --name-status D --` 始终为空，未改任何受审文件。

## main 未提前合入

`main HEAD = ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`（tree `46a916709352ed07ebe1b75a92e9704f91c4eab3`）；`D` 的祖先关系成立而 `D` 不是 main 的祖先，确认 D 尚未合入。

## 受保护路径零改动

`git diff --name-status --no-renames S D -- src .github package.json package-lock.json docs/RUNBOOK.md docs/DESIGN.md docs/engineering/plans tests/e1-four-entry.test.ts tests/eval-matrix.test.ts tests/fixed-layout-custody.test.ts tests/fixed-layout-init.test.ts tests/archive-restore.test.ts dsh-pf-route-config` 输出为空（`protected_diff_lines=0`）。因此 `src/**`、`.github/**`、`package.json`、`package-lock.json`、runner、custody 锁定测试及其余上述受保护路径均未改。

## 70 路径写集快照

- 独立 `git -c core.quotePath=false diff --name-status --no-renames S D`：70 行，A=66、M=4。
- 分类：4 份允许测试（均 M）+ `docs/engineering/evidence/PF-CI-REPAIR-04/**` 65 个新增文件 + builder 回执 1 个新增文件。`outsideAllowed=0`。
- raw mode：新增路径 `000000→100644`，修改路径 `100644→100644`；无非普通文件、符号链接、二进制 numstat 或 `dist/`。`git diff --check S D` exit 0。
- 本审计的未跟踪文件仅在审计回执与 `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/**`；`auditPathsOutsideAuditAllow=0`。
