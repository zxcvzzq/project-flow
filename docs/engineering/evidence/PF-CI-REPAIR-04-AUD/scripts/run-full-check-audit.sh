#!/bin/bash
set +e
WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud'
BASE='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud/docs/engineering/evidence/PF-CI-REPAIR-04-AUD'
L='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud/docs/engineering/evidence/PF-CI-REPAIR-04-AUD/logs'
cd "$WT" || exit 99
META="$L/C5-full-check-meta.txt"
PS="$BASE/scripts/sample-test-procs.sh"
ROOTPS="$BASE/scripts/sample-root-tree.cjs"
: > "$META"
exec 9>>"$META"
log9(){ printf "%s\n" "$*" >&9; }
log9 "full check start=$(date +%Y-%m-%dT%H:%M:%S%z)"
log9 "cwd=$WT HEAD=$(git rev-parse HEAD) tree=$(git rev-parse HEAD^{tree})"
log9 "command=/usr/bin/time -p npm run check"
log9 "--- pre ps samples (pattern scan for any test process) ---"
bash "$PS" > "$L/C5-full-check-pre.ps.txt"
cat "$L/C5-full-check-pre.ps.txt" >&9
: > "$L/C5-full-check-mid.ps.txt"
( /usr/bin/time -p npm run check ) > "$L/C5-full-check.log" 2>&1 &
root=$!
printf "%s\n" "$root" > "$L/C5-full-check.rootpid"
log9 "root_pid=$root"
i=0
while kill -0 "$root" 2>/dev/null; do
  sleep 30
  if kill -0 "$root" 2>/dev/null; then
    i=$((i+1))
    { printf -- "--- mid sample %s at %s root_pid=%s ---\n" "$i" "$(date +%Y-%m-%dT%H:%M:%S%z)" "$root"; node "$ROOTPS" "$root"; } >> "$L/C5-full-check-mid.ps.txt"
  fi
done
wait "$root"
rc=$?
printf "%s\n" "$rc" > "$L/C5-full-check.exitcode"
log9 "end=$(date +%Y-%m-%dT%H:%M:%S%z) exit=$rc mid_samples=$i"
log9 "--- post ps samples (pattern scan for any residual test process) ---"
bash "$PS" > "$L/C5-full-check-post.ps.txt"
cat "$L/C5-full-check-post.ps.txt" >&9
git status --porcelain=v1 --untracked-files=all > "$L/C5-full-check-status-after.txt"
log9 "tracked diff D to worktree (must be empty):"
git diff --name-status "$(git rev-parse HEAD)" -- >&9
log9 "status lines=$(wc -l < "$L/C5-full-check-status-after.txt")"
echo "FULLCHECK_EXIT=$rc mid_samples=$i"
exec 9>&-
exit 0
