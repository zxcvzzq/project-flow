#!/bin/bash
set -u
ROOT=/Applications/My_everything/dsh/project-flow
D=$ROOT/.worktrees/pf-cli-progress-01
E=$ROOT/docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD
LOGS=$E/logs
SAMPLER=$E/harness/sample-test-processes.mjs
SUMMARY=$LOGS/C5-OP008-summary.log
cd "$D" || exit 99
echo "start_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$SUMMARY"
echo "cwd=$(pwd -P)" >> "$SUMMARY"
echo "head=$(git rev-parse HEAD)" >> "$SUMMARY"
echo "tree=$(git rev-parse 'HEAD^{tree}')" >> "$SUMMARY"
echo "node_version=$(node -v)" >> "$SUMMARY"
echo "npm_version=$(npm -v)" >> "$SUMMARY"
echo "command=/usr/bin/time -p npm run check" >> "$SUMMARY"
echo "pre_status_before=$(git status --porcelain=v1 | wc -l | tr -d ' ')" >> "$SUMMARY"
node "$SAMPLER" > "$LOGS/C5-OP008-pre-ps.log" 2>&1
cat "$LOGS/C5-OP008-pre-ps.log" >> "$SUMMARY"
pre_matches=$(awk '/matches=/{for(i=1;i<=NF;i++) if($i ~ /^matches=/){split($i,a,"="); print a[2]}}' "$LOGS/C5-OP008-pre-ps.log")
echo "pre_matches=$pre_matches" >> "$SUMMARY"
if [ "$pre_matches" != "0" ]; then echo 'ABORT: concurrent test processes before gate' >> "$SUMMARY"; exit 3; fi
( /usr/bin/time -p npm run check > "$LOGS/C5-full-check.log" 2>&1; echo "FULL_CHECK_EXIT=$?" >> "$LOGS/C5-full-check.log" ) &
job=$!
echo "check_job_pid=$job" >> "$SUMMARY"
n=0
while kill -0 "$job" 2>/dev/null; do
  sleep 30
  if kill -0 "$job" 2>/dev/null; then
    n=$((n+1))
    node "$SAMPLER" > "$LOGS/C5-OP008-mid-${n}-ps.log" 2>&1
  fi
done
wait "$job"
wait_rc=$?
echo "wait_rc=$wait_rc" >> "$SUMMARY"
node "$SAMPLER" > "$LOGS/C5-OP008-post-ps.log" 2>&1
cat "$LOGS/C5-OP008-post-ps.log" >> "$SUMMARY"
tail -16 "$LOGS/C5-full-check.log" >> "$SUMMARY"
echo "post_status_after=$(git status --porcelain=v1 | wc -l | tr -d ' ')" >> "$SUMMARY"
echo "end_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$SUMMARY"
echo "mid_sample_files=$n" >> "$SUMMARY"
