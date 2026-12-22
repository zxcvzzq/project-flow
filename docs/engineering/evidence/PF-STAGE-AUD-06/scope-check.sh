#!/bin/bash
set -u
ROOT=/Applications/My_everything/dsh/project-flow
WT="$ROOT/.worktrees/pf-run-evidence-02"
S5=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d
cd "$WT" || { echo cd_failed; exit 99; }
echo "== git diff --name-status --no-renames S5..HEAD =="
git -c core.quotePath=false diff --name-status --no-renames "$S5..HEAD"; echo "name_status_exit=$?"
echo "== git diff --stat S5..HEAD =="
git -c core.quotePath=false diff --stat "$S5..HEAD"; echo "stat_exit=$?"
echo "== git diff --summary S5..HEAD =="
git -c core.quotePath=false diff --summary "$S5..HEAD"; echo "summary_exit=$?"
echo "== git diff --raw S5..HEAD =="
git -c core.quotePath=false diff --raw "$S5..HEAD"; echo "raw_exit=$?"
echo "== git diff --name-status WITHOUT --no-renames =="
git -c core.quotePath=false diff --name-status "$S5..HEAD"; echo "rename_detect_exit=$?"
echo "== git diff --check S5 =="
git diff --check "$S5"; echo "diff_check_exit=$?"
echo "== git status =="
git status --porcelain -uall; echo "status_exit=$?"
echo "== task validate =="
node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --json; echo "task_validate_exit=$?"
