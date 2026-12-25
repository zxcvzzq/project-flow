#!/bin/bash
set +e
WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud'
BASE='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud/docs/engineering/evidence/PF-CI-REPAIR-04-AUD'
L='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04-aud/docs/engineering/evidence/PF-CI-REPAIR-04-AUD/logs'
TMP=$(mktemp -d /tmp/pf-ci4-aud-green.XXXXXXXX)
cleanup(){ rm -rf "$TMP"; }
trap cleanup EXIT
: > "$L/C2-green-run-meta.txt"
exec 9>>"$L/C2-green-run-meta.txt"
log9(){ printf "%s\n" "$*" >&9; }
log9 "$(date +%Y-%m-%dT%H:%M:%S%z)"
log9 "D clean worktree=$WT HEAD=$(git -C "$WT" rev-parse HEAD) tree=$(git -C "$WT" rev-parse HEAD^{tree})"
log9 "TMP=$TMP (deleted on exit)"
log9 "--- pre targeted-test process candidates ---"
bash "$BASE/scripts/sample-test-procs.sh" >&9
( cd "$WT" && for i in 1 2 3 4 5; do echo "=== REPEAT $i ==="; TMPDIR="$TMP" NO_COLOR=1 /usr/bin/time -p node --test tests/progress.test.ts || exit 1; done ) > "$L/C2-green-progress-repeats.log" 2>&1
rc1=$?
printf "%s\n" "$rc1" > "$L/C2-green-progress-repeats.exitcode"
( cd "$WT" && TMPDIR="$TMP" NO_COLOR=1 /usr/bin/time -p node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts ) > "$L/C2-green-siblings.log" 2>&1
rc2=$?
printf "%s\n" "$rc2" > "$L/C2-green-siblings.exitcode"
log9 "--- post targeted-test process candidates ---"
bash "$BASE/scripts/sample-test-procs.sh" >&9
log9 "progress_repeats_exit=$rc1 siblings_exit=$rc2"
log9 "worktree status after tests:"
git -C "$WT" status --short --untracked-files=all >&9
echo "GREEN_EXITS progress=$rc1 siblings=$rc2"
exec 9>&-
exit 0
