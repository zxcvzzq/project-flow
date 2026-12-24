#!/bin/bash
set -u
WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-rework-aud'
EVD='/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/logs'
SNAP='/private/tmp/pf-rework-audit/ps-snapshot.mjs'
TBIN='/Applications/My_everything/dsh/project-flow/node_modules/.bin'
ROOT=$$
mkdir -p "$EVD"
: > "$EVD/C5-pre-ps.log"
: > "$EVD/C5-mid-ps.log"
: > "$EVD/C5-post-ps.log"
: > "$EVD/C5-pre-context.log"
: > "$EVD/C5-post-context.log"
cd "$WT" || exit 2
{
  echo "# pre context $(date '+%F %T %Z')";
  echo "cwd=$WT";
  echo "HEAD=$(git rev-parse HEAD)";
  echo "TREE=$(git rev-parse 'HEAD^{tree}')";
  echo "porcelain_before=$(git status --porcelain=v1 | wc -l | tr -d ' ')";
  uname -a;
  node -v;
  echo "tsc=$(PATH="$TBIN:$PATH" tsc --version 2>&1)";
  echo "# process check: pre snapshot is written by $SNAP";
} > "$EVD/C5-pre-context.log"
node "$SNAP" pre "$EVD/C5-pre-ps.log" "$ROOT"
preec=$?
echo "pre_snapshot_exit=$preec" >> "$EVD/C5-pre-context.log"
if [ "$preec" -ne 0 ]; then echo "PRECHECK_CONTENDED exit=$preec"; exit 3; fi
echo "starting_exclusive_fullcheck $(date '+%F %T %Z') root=$ROOT" >> "$EVD/C5-pre-context.log"
/usr/bin/time -p env PATH="$TBIN:$PATH" npm run check > "$EVD/C5-full-check.log" 2>&1 &
CPID=$!
echo "check_pid=$CPID" >> "$EVD/C5-pre-context.log"
i=0
while kill -0 "$CPID" 2>/dev/null; do
  sleep 20
  i=$((i+1))
  node "$SNAP" mid "$EVD/C5-mid-ps.log" "$ROOT" || true
done
wait "$CPID"
ec=$?
echo "$ec" > "$EVD/C5-full-check.exit"
node "$SNAP" post "$EVD/C5-post-ps.log" "$ROOT"
postec=$?
{
  echo "# post context $(date '+%F %T %Z')";
  echo "fullcheck_exit=$ec";
  echo "post_snapshot_exit=$postec";
  echo "mid_samples=$i";
  echo "porcelain_after=$(git status --porcelain=v1 | wc -l | tr -d ' ')";
  echo 'git status --short:'; git status --short;
  echo "HEAD_after=$(git rev-parse HEAD)";
} >> "$EVD/C5-post-context.log"
echo "DONE fullcheck_exit=$ec post_snapshot_exit=$postec mid_samples=$i"
exit "$ec"