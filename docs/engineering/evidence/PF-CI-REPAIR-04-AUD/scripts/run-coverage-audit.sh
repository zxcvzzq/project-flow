#!/bin/bash
set +e
WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud'
BASE='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud/docs/engineering/evidence/PF-CI-REPAIR-04-AUD'
L='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud/docs/engineering/evidence/PF-CI-REPAIR-04-AUD/logs'
cd "$WT" || exit 99
META="$L/C3-coverage-meta.txt"
PS="$BASE/scripts/sample-test-procs.sh"
: > "$META"
exec 9>>"$META"
log9(){ printf "%s\n" "$*" >&9; }
log9 "coverage run start=$(date +%Y-%m-%dT%H:%M:%S%z)"
log9 "cwd=$WT HEAD=$(git rev-parse HEAD) tree=$(git rev-parse HEAD^{tree})"
log9 "command=/usr/bin/time -p npm run test:coverage"
log9 "--- pre ps samples ---"
bash "$PS" > "$L/C3-coverage-pre.ps.txt"
cat "$L/C3-coverage-pre.ps.txt" >&9
: > "$L/C3-coverage-mid.ps.txt"
( /usr/bin/time -p npm run test:coverage ) > "$L/C3-coverage.log" 2>&1 &
root=$!
printf "%s\n" "$root" > "$L/C3-coverage.rootpid"
log9 "root_pid=$root"
i=0
while kill -0 "$root" 2>/dev/null; do
  sleep 30
  if kill -0 "$root" 2>/dev/null; then
    i=$((i+1))
    { printf -- "--- mid sample %s at %s root_pid=%s ---\n" "$i" "$(date +%Y-%m-%dT%H:%M:%S%z)" "$root"; bash "$PS"; } >> "$L/C3-coverage-mid.ps.txt"
  fi
done
wait "$root"
rc=$?
printf "%s\n" "$rc" > "$L/C3-coverage.exitcode"
log9 "end=$(date +%Y-%m-%dT%H:%M:%S%z) exit=$rc mid_samples=$i"
log9 "--- post ps samples ---"
bash "$PS" > "$L/C3-coverage-post.ps.txt"
cat "$L/C3-coverage-post.ps.txt" >&9
git status --porcelain=v1 --untracked-files=all > "$L/C3-coverage-status-after.txt"
log9 "tracked diff D to worktree (must be empty):"
git diff --name-status "$(git rev-parse HEAD)" -- >&9
log9 "status lines=$(wc -l < "$L/C3-coverage-status-after.txt")"
echo "COVERAGE_EXIT=$rc mid_samples=$i"
exec 9>&-
exit 0
