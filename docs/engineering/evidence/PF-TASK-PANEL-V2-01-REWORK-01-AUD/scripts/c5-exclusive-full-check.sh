#!/bin/bash
set -u
source "$(dirname "$0")/env.sh" || exit 99
L="$EVIDENCE_DIR/logs"
SAMPLE="$EVIDENCE_DIR/scripts/ps-sample.mjs"
SELF=$$
: > "$L/C5-sampling.log"
: > "$L/C5-ps-full.log"
echo "# C5 OP-008 exclusive full check" > "$L/C5-run-meta.log"
echo "utc_start=$(date -u +%Y-%m-%dT%H:%M:%SZ) host=$(hostname) driver_pid=$SELF" >> "$L/C5-run-meta.log"
echo "HEAD=$(git -C "$WT" rev-parse HEAD)" >> "$L/C5-run-meta.log"
echo "tree=$(git -C "$WT" rev-parse 'HEAD^{tree}')" >> "$L/C5-run-meta.log"
echo "pre_status_entries=$(git -C "$WT" status --porcelain=v1 --untracked-files=all | wc -l | tr -d ' ')" >> "$L/C5-run-meta.log"
echo "node=$(node -v) npm=$(npm -v) cwd=$WT" >> "$L/C5-run-meta.log"

node "$SAMPLE" pre "$SELF" "$L" >> "$L/C5-sampling.log" 2>&1
PRE_RC=$?
( while true; do sleep 20; node "$SAMPLE" mid "$SELF" "$L" >> "$L/C5-sampling.log" 2>&1; done ) &
SAMPLER=$!
echo "sampler_pid=$SAMPLER" >> "$L/C5-run-meta.log"

( cd "$WT" && /usr/bin/time -p npm run check ) > "$L/C5-full-check.log" 2>&1
CHECK_RC=$?

kill "$SAMPLER" 2>/dev/null
wait "$SAMPLER" 2>/dev/null
sleep 1
node "$SAMPLE" post "$SELF" "$L" >> "$L/C5-sampling.log" 2>&1
POST_RC=$?

echo "FULL_CHECK_EXIT=$CHECK_RC" >> "$L/C5-full-check.log"
echo "utc_end=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$L/C5-run-meta.log"
echo "check_exit=$CHECK_RC pre_sample_rc=$PRE_RC post_sample_rc=$POST_RC" >> "$L/C5-run-meta.log"
echo "post_HEAD=$(git -C "$WT" rev-parse HEAD)" >> "$L/C5-run-meta.log"
echo "post_tree=$(git -C "$WT" rev-parse 'HEAD^{tree}')" >> "$L/C5-run-meta.log"
echo "post_status_entries=$(git -C "$WT" status --porcelain=v1 --untracked-files=all | wc -l | tr -d ' ')" >> "$L/C5-run-meta.log"
echo "mid_sample_count=$(grep -c 'label=mid' "$L/C5-sampling.log")" >> "$L/C5-run-meta.log"
echo "outside_total=$(grep -o 'candidate_outside_tree=[0-9]*' "$L/C5-sampling.log" | cut -d= -f2 | awk '{s+=$1} END {print s+0}')" >> "$L/C5-run-meta.log"
echo "inside_total=$(grep 'label=mid' "$L/C5-sampling.log" | grep -o 'candidate_inside_tree=[0-9]*' | cut -d= -f2 | awk '{s+=$1} END {print s+0}')" >> "$L/C5-run-meta.log"
echo '--- full check summary' >> "$L/C5-run-meta.log"
grep -E '^ℹ (tests|pass|fail|cancelled|skipped|todo)' "$L/C5-full-check.log" >> "$L/C5-run-meta.log" || true
tail -8 "$L/C5-full-check.log" >> "$L/C5-run-meta.log"
cat "$L/C5-run-meta.log"