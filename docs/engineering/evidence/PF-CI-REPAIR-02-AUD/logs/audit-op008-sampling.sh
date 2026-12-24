#!/bin/bash
set -u
LABEL="$1"; shift
WT='/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-02-aud'
EVID='/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/PF-CI-REPAIR-02-AUD/logs'
PAT='node --test|--experimental-test-coverage|npm run test:coverage|npm run check|npm test'
snapshot() { ps -axo pid,ppid,etime,command | grep -E "$PAT" | grep -v 'grep -E' | grep -v 'audit-op008-sampling\.sh' || true; }
cd "$WT" || exit 90
git status --porcelain=v1 > "$EVID/$LABEL-pre.git-status.txt"
echo "== pre $(date -u +%FT%TZ) ==" > "$EVID/$LABEL-pre.ps.txt"
snapshot >> "$EVID/$LABEL-pre.ps.txt"
ps -axo pid,ppid,etime,command > "$EVID/$LABEL-pre.full.ps.txt"
START=$(date -u +%FT%TZ); START_EPOCH=$(date +%s)
/usr/bin/time -p "$@" > "$EVID/$LABEL.log" 2>&1 &
CHILD=$!
echo "start=$START pid=$CHILD" > "$EVID/$LABEL.meta.txt"
echo "== mid samples every 15s ==" > "$EVID/$LABEL-mid.ps.txt"
( while kill -0 "$CHILD" 2>/dev/null; do echo "-- $(date -u +%FT%TZ) --" >> "$EVID/$LABEL-mid.ps.txt"; snapshot >> "$EVID/$LABEL-mid.ps.txt"; sleep 15; done ) &
SAMPLER=$!
wait "$CHILD"; CODE=$?
wait "$SAMPLER" 2>/dev/null
END=$(date -u +%FT%TZ); END_EPOCH=$(date +%s)
echo "$CODE" > "$EVID/$LABEL.exitcode"
echo "== post $(date -u +%FT%TZ) ==" > "$EVID/$LABEL-post.ps.txt"
snapshot >> "$EVID/$LABEL-post.ps.txt"
ps -axo pid,ppid,etime,command > "$EVID/$LABEL-post.full.ps.txt"
git status --porcelain=v1 > "$EVID/$LABEL-post.git-status.txt"
echo "end=$END duration_s=$((END_EPOCH-START_EPOCH)) exit=$CODE" >> "$EVID/$LABEL.meta.txt"
echo "LABEL=$LABEL EXIT=$CODE"
exit 0
