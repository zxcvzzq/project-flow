#!/bin/bash
# OP-008 exclusive-run sampler: pre / periodic mid / post ps snapshots around one full-gate command.
# Usage: op008-sampling.sh <stage-dir> <tag> <command> [args...]
set -u
OUT="$1"; TAG="$2"; shift 2
mkdir -p "$OUT"
# Test-runner process family: node test runner, coverage runner, npm gate scripts, eval-matrix fixtures.
PAT='node --test|--experimental-test-coverage|npm run test:coverage|npm run check|npm test|fake-executor\.mjs|tests/[^ ]*\.test\.ts'

emit_sample() {
  local label="$1"
  ps -axo pid=,ppid=,etime=,command= > "$OUT/op008-ps.tmp"
  grep -E "$PAT" "$OUT/op008-ps.tmp" | grep -v 'op008-sampling.sh' > "$OUT/op008-matched.tmp" || true
  echo "-- $label $(date -u +%FT%TZ) --" >> "$OUT/$TAG-mid.ps.txt"
  awk -v root="$CHILD" '
    FNR == NR { parent[$1] = $2; next }
    {
      pid = $1; x = pid; owned = 0; d = 0;
      while (x != "" && x != "0" && d < 200) {
        if (x == root) { owned = 1; break }
        if (!(x in parent)) break
        x = parent[x]; d++
      }
      print (owned ? "OWNED" : "EXTERNAL"), $0
    }' "$OUT/op008-ps.tmp" "$OUT/op008-matched.tmp" >> "$OUT/$TAG-mid.ps.txt"
}

ps -axo pid=,ppid=,etime=,command= > "$OUT/$TAG-pre.full.ps.txt"
echo "== pre $(date -u +%FT%TZ) ==" > "$OUT/$TAG-pre.ps.txt"
grep -E "$PAT" "$OUT/$TAG-pre.full.ps.txt" | grep -v 'op008-sampling.sh' >> "$OUT/$TAG-pre.ps.txt" || true

START=$(date -u +%FT%TZ); START_EPOCH=$(date +%s)
/usr/bin/time -p "$@" > "$OUT/$TAG.log" 2>&1 &
CHILD=$!
echo "tag=$TAG start=$START root_pid=$CHILD" > "$OUT/$TAG.meta.txt"
echo "== mid samples every 15s ==" > "$OUT/$TAG-mid.ps.txt"
(
  n=0
  while kill -0 "$CHILD" 2>/dev/null; do
    n=$((n+1))
    emit_sample "sample=$n"
    sleep 15
  done
) &
SAMPLER=$!
wait "$CHILD"; CODE=$?
wait "$SAMPLER" 2>/dev/null
END=$(date -u +%FT%TZ); END_EPOCH=$(date +%s)
ps -axo pid=,ppid=,etime=,command= > "$OUT/$TAG-post.full.ps.txt"
echo "== post $(date -u +%FT%TZ) ==" > "$OUT/$TAG-post.ps.txt"
grep -E "$PAT" "$OUT/$TAG-post.full.ps.txt" | grep -v 'op008-sampling.sh' >> "$OUT/$TAG-post.ps.txt" || true
echo "$CODE" > "$OUT/$TAG.exitcode"
MID_SAMPLES=$(grep -c '^-- sample=' "$OUT/$TAG-mid.ps.txt" || true)
echo "end=$END duration_s=$((END_EPOCH-START_EPOCH)) exit=$CODE mid_samples=$MID_SAMPLES" >> "$OUT/$TAG.meta.txt"
tail -40 "$OUT/$TAG.log"
exit "$CODE"
