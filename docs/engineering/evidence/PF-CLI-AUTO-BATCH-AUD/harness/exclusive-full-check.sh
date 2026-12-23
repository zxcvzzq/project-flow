#!/bin/bash
WT=/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2
L=/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/logs
cd "$WT" || exit 9
echo "cwd=$(pwd)"
echo "argv=npm run check"
echo "node=$(node --version)"
echo "head=$(git rev-parse HEAD)"
echo "tree=$(git rev-parse HEAD^{tree})"
echo "start_utc=$(date -u +%FT%TZ)"
echo "== pre-sample =="
ps -axo pid,ppid,etime,command | awk '/[n]ode .*--test|[n]pm (run )?check|[n]pm test/ {print}' || true
echo "== end pre-sample =="
(
  while :; do
    ts=$(date -u +%FT%TZ)
    ps -axo pid,ppid,etime,command | awk -v TS="$ts" '/[n]ode .*--test|[n]pm (run )?check|[n]pm test/ {print TS, "|", $0}'
    sleep 2
  done
) >> "$L/C6-exclusive-full-check.samples.log" &
SAMPLER=$!
sleep 1
T0=$(node -e "process.stdout.write(String(Date.now()))")
/usr/bin/time -p npm run check > "$L/C6-exclusive-full-check.log" 2>&1
CODE=$?
T1=$(node -e "process.stdout.write(String(Date.now()))")
kill $SAMPLER 2>/dev/null
wait $SAMPLER 2>/dev/null
echo "exit=$CODE"
echo "end_utc=$(date -u +%FT%TZ)"
echo "duration_ms=$((T1-T0))"
echo "== post git status =="
git status --porcelain=v1
echo "== post head =="
git rev-parse HEAD
echo "== tail log =="
tail -16 "$L/C6-exclusive-full-check.log"
echo "== sampler distinct process lines =="
awk '{line=$0; sub(/^[^ ]+ \| /,"",line); print line}' "$L/C6-exclusive-full-check.samples.log" | sort | uniq -c | sort -rn | head -20