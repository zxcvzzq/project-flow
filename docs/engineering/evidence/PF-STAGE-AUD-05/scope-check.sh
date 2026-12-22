#!/bin/bash
set -u
cd /Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-01
echo "== diff --name-status --no-renames S4..HEAD =="
git -c core.quotePath=false diff --name-status --no-renames 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1..HEAD; echo "name_status_exit=$?"
echo "== diff --stat S4..HEAD =="
git -c core.quotePath=false diff --stat 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1..HEAD; echo "stat_exit=$?"
echo "== diff --numstat S4..HEAD =="
git -c core.quotePath=false diff --numstat 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1..HEAD
echo "== diff --summary S4..HEAD (mode/create) =="
git -c core.quotePath=false diff --summary 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1..HEAD
echo "== name-status I..D =="
git -c core.quotePath=false diff --name-status --no-renames 1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc..HEAD
echo "== diff --check S4 =="
git diff --check 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1; echo "diff_check_exit=$?"
echo "== task validate --json =="
node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --json > /tmp/aud05-taskvalidate.json 2> /tmp/aud05-taskvalidate.err; echo "validate_exit=$?"
echo "-- stdout --"; cat /tmp/aud05-taskvalidate.json; echo "-- stderr --"; cat /tmp/aud05-taskvalidate.err
echo "== untracked/status =="
git status --porcelain -uall; echo "status_exit=$?"
echo "== DONE =="
