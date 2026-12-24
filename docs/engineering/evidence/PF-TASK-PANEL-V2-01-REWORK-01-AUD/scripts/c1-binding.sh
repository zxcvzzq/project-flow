#!/bin/bash
set -u
source "$(dirname "$0")/env.sh" || exit 99
LOG="$EVIDENCE_DIR/logs/C1-binding-and-boundary.log"
{
echo '# C1 binding & boundary — independent audit commands'
echo "utc=$(date -u +%Y-%m-%dT%H:%M:%SZ) host=$(hostname) pwd=$PWD"
echo "node=$(node -v) npm=$(npm -v) git=$(git --version)"
echo '--- lead dispatch bindings (first dispatch) and revised baseline'
echo "D_OID=$D_OID"
echo "D_TREE=$D_TREE"
echo "S_OID=$S_OID"
echo "WORKTREE=$WT"
echo 'INITIAL_AUD_SETUP_OID=b66927cdb8db8ce783fd1455323e8d4b60eb2607 (main at dispatch; audit task package absent at this commit)'
echo "REVISED_AUD_SETUP_OID=$AUD_SETUP_OID (lead commit 3f2f852: adds S_REWORK 5 setup files to main)"
echo "AUD_SETUP_TREE_EXPECTED=$AUD_SETUP_TREE"
echo "D_PANEL=$D_PANEL"
echo '--- object identity'
git cat-file -t "$D_OID"; git cat-file -t "$S_OID"
echo "D_TREE_ACTUAL=$(git rev-parse "$D_OID^{tree}")"
echo "S_TREE_ACTUAL=$(git rev-parse "$S_OID^{tree}")"
echo '--- main revision, tree and audit setup files'
echo "main_HEAD=$(git rev-parse main)"
echo "main_tree=$(git rev-parse 'main^{tree}')"
git ls-tree -r --name-only main | grep -E 'PF-TASK-PANEL-V2-01-REWORK-01-AUD.task.json|任务书-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md|PF-TASK-PANEL-V2-01-REWORK-01.task.json|任务书-PF-TASK-PANEL-V2-01-REWORK-01.md|PANEL-REWORK-01-SCOPE.md' | sort
diff <(git show main:docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01-AUD.task.json) <(git show 4a76976:docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01-AUD.task.json) >/dev/null && echo 'audit_task_package_main_equals_D=yes'
diff <(git show main:docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json) <(git show 4a76976:docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json) >/dev/null && echo 'rework_task_package_main_equals_D=yes'
echo '--- worktree HEAD/tree/status'
echo "worktree_HEAD=$(git -C "$WT" rev-parse HEAD)"
echo "worktree_tree=$(git -C "$WT" rev-parse 'HEAD^{tree}')"
git -C "$WT" symbolic-ref -q HEAD >/dev/null; echo "worktree_detached_exit=$?"
echo "worktree_status_entries=$(git -C "$WT" status --porcelain=v1 --untracked-files=all | wc -l | tr -d ' ')"
echo '--- main does not contain D_REWORK'
git merge-base --is-ancestor "$D_OID" main; echo "D_is_ancestor_of_main_exit=$?"
echo "merge_base_main_D=$(git merge-base main "$D_OID")"
echo '--- ancestry chain D_PANEL -> S -> D'
git show -s --format='%H %P %s' "$D_PANEL"
git show -s --format='%H %P %s' "$S_OID"
git show -s --format='%H %P %s' "$D_OID"
git merge-base --is-ancestor "$D_PANEL" "$S_OID"; echo "DPANEL_to_S_exit=$?"
git merge-base --is-ancestor "$S_OID" "$D_OID"; echo "S_to_D_exit=$?"
echo '--- commits D_PANEL..S and S..D'
git log --oneline "$D_PANEL..$S_OID"
git log --oneline "$S_OID..$D_OID"
echo '--- protected paths diff S..D (must be empty)'
PROTECTED='dsh-pf-route-config/client.js dsh-pf-route-config/index.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/locale/ dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs src/ tests/ docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md package.json'
git diff --name-status --no-renames "$S_OID" "$D_OID" -- $PROTECTED
echo "protected_diff_entries=$(git diff --name-only "$S_OID" "$D_OID" -- $PROTECTED | wc -l | tr -d ' ')"
echo '--- full name-status S..D'
git -c core.quotePath=false diff --name-status --no-renames "$S_OID" "$D_OID"
echo '--- diff --summary (mode changes/symlinks)'
git -c core.quotePath=false diff --summary --no-renames "$S_OID" "$D_OID" | grep -v 'create mode 100644 docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/' || true
} > "$LOG" 2>&1
echo "exit=$?"
grep -E 'D_TREE_ACTUAL|S_TREE_ACTUAL|worktree_HEAD|worktree_tree|worktree_status_entries|D_is_ancestor_of_main_exit|DPANEL_to_S_exit|S_to_D_exit|protected_diff_entries|audit_task_package_main_equals_D|rework_task_package_main_equals_D|main_HEAD|main_tree' "$LOG"