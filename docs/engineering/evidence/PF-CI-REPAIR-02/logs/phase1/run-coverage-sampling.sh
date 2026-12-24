#!/bin/bash
set -u
L="docs/engineering/evidence/PF-CI-REPAIR-02/logs"
PAT='node --test|--experimental-test-coverage|npm run test:coverage|npm run check|npm test'
snapshot() { ps -axo pid,ppid,etime,command | grep -E "$PAT" | grep -v 'grep -E' | grep -v 'run-coverage-sampling'; }
echo "== pre $(date -u +%FT%TZ) ==" > "$L/C3-coverage-pre.ps.txt"
snapshot >> "$L/C3-coverage-pre.ps.txt"
ps -axo pid,ppid,etime,command > "$L/C3-coverage-pre.full.ps.txt"
START=$(date -u +%FT%TZ)
START_EPOCH=$(date +%s)
/usr/bin/time -p npm run test:coverage > "$L/C3-coverage.log" 2>&1 &
CHILD=$!
echo "start=$START pid=$CHILD" > "$L/C3-coverage.meta.txt"
echo "== mid samples every 15s ==" > "$L/C3-coverage-mid.ps.txt"
(
  while kill -0 "$CHILD" 2>/dev/null; do
    echo "-- $(date -u +%FT%TZ) --" >> "$L/C3-coverage-mid.ps.txt"
    snapshot >> "$L/C3-coverage-mid.ps.txt"
    sleep 15
  done
) &
SAMPLER=$!
wait "$CHILD"
CODE=$?
wait "$SAMPLER" 2>/dev/null
END=$(date -u +%FT%TZ)
END_EPOCH=$(date +%s)
echo "$CODE" > "$L/C3-coverage.exitcode"
echo "== post $(date -u +%FT%TZ) ==" > "$L/C3-coverage-post.ps.txt"
snapshot >> "$L/C3-coverage-post.ps.txt"
ps -axo pid,ppid,etime,command > "$L/C3-coverage-post.full.ps.txt"
echo "end=$END duration_s=$((END_EPOCH-START_EPOCH)) exit=$CODE" >> "$L/C3-coverage.meta.txt"
tail -60 "$L/C3-coverage.log"
