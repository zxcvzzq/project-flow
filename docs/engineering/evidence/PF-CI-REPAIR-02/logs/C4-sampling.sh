#!/bin/bash
set -u
L="docs/engineering/evidence/PF-CI-REPAIR-02/logs"
PAT='node --test|--experimental-test-coverage|npm run test:coverage|npm run check|npm test'
snapshot() { ps -axo pid,ppid,etime,command | grep -E "$PAT" | grep -v 'grep -E' | grep -v 'C4-sampling'; }
echo "== pre $(date -u +%FT%TZ) ==" > "$L/C4-full-check-pre.ps.txt"
snapshot >> "$L/C4-full-check-pre.ps.txt"
ps -axo pid,ppid,etime,command > "$L/C4-full-check-pre.full.ps.txt"
START=$(date -u +%FT%TZ)
START_EPOCH=$(date +%s)
/usr/bin/time -p npm run check > "$L/C4-full-check.log" 2>&1 &
CHILD=$!
echo "start=$START pid=$CHILD" > "$L/C4-full-check.meta.txt"
echo "== mid samples every 15s ==" > "$L/C4-full-check-mid.ps.txt"
(
  while kill -0 "$CHILD" 2>/dev/null; do
    echo "-- $(date -u +%FT%TZ) --" >> "$L/C4-full-check-mid.ps.txt"
    snapshot >> "$L/C4-full-check-mid.ps.txt"
    sleep 15
  done
) &
SAMPLER=$!
wait "$CHILD"
CODE=$?
wait "$SAMPLER" 2>/dev/null
END=$(date -u +%FT%TZ)
END_EPOCH=$(date +%s)
echo "$CODE" > "$L/C4-full-check.exitcode"
echo "== post $(date -u +%FT%TZ) ==" > "$L/C4-full-check-post.ps.txt"
snapshot >> "$L/C4-full-check-post.ps.txt"
ps -axo pid,ppid,etime,command > "$L/C4-full-check-post.full.ps.txt"
echo "end=$END duration_s=$((END_EPOCH-START_EPOCH)) exit=$CODE" >> "$L/C4-full-check.meta.txt"
tail -60 "$L/C4-full-check.log"
