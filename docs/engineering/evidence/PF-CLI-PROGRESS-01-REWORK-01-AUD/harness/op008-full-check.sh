#!/bin/bash
# Independent auditor C5 OP-008 exclusive full check. Read-only on D_REWORK worktree; writes only audit logs.
set -u
set +e
WT=/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01
AUD=/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD
LOG="$AUD/logs"
mkdir -p "$LOG"
cd "$WT" || exit 90
ps_matches() { ps -axo pid,ppid,etime,command | grep -E "node --test|npm (run check|test)|npm test" | grep -v grep; }

{
  printf "CWD: %s\n" "$PWD"
  printf "HEAD: %s\n" "$(git rev-parse HEAD)"
  printf "TREE: %s\n" "$(git rev-parse "HEAD^{tree}")"
  printf "START_UTC: %s\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf "WORKTREE_STATUS_LINES_BEFORE: %s\n" "$(git status --porcelain | wc -l | tr -d " ")"
  printf "=== ps_matches ===\n"
} > "$LOG/C5-OP008-pre-ps.log"
ps_matches >> "$LOG/C5-OP008-pre-ps.log" 2>&1
printf "=== ps_matches_count ===\n%s\n" "$(ps_matches | wc -l | tr -d " ")" >> "$LOG/C5-OP008-pre-ps.log"

{
  printf "CWD: %s\n" "$PWD"
  printf "COMMAND: /usr/bin/time -p npm run check\n"
  printf "START_UTC: %s\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > "$LOG/C5-full-check.log"
/usr/bin/time -p npm run check >> "$LOG/C5-full-check.log" 2>&1 &
CHILD=$!
printf "time_child_pid=%s\n" "$CHILD" > "$LOG/C5-OP008-child-pid.log"
MID_COUNT=0
while kill -0 "$CHILD" 2>/dev/null; do
  sleep 30
  if kill -0 "$CHILD" 2>/dev/null; then
    MID_COUNT=$((MID_COUNT + 1))
    MID_NAME=$(printf "C5-OP008-mid-%02d-ps.log" "$MID_COUNT")
    {
      printf "sample=%s\n" "$MID_COUNT"
      printf "AT_UTC: %s\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
      printf "=== ps_matches ===\n"
    } > "$LOG/$MID_NAME"
    ps_matches >> "$LOG/$MID_NAME" 2>&1
    printf "=== ps_matches_count ===\n%s\n" "$(ps_matches | wc -l | tr -d " ")" >> "$LOG/$MID_NAME"
  fi
done
wait "$CHILD"
RC=$?
{
  printf "FULL_CHECK_EXIT=%s\n" "$RC"
  printf "END_UTC: %s\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf "MID_SAMPLES=%s\n" "$MID_COUNT"
} >> "$LOG/C5-full-check.log"

{
  printf "sample=post\n"
  printf "AT_UTC: %s\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf "=== ps_matches ===\n"
} > "$LOG/C5-OP008-post-ps.log"
ps_matches >> "$LOG/C5-OP008-post-ps.log" 2>&1
printf "=== ps_matches_count ===\n%s\n" "$(ps_matches | wc -l | tr -d " ")" >> "$LOG/C5-OP008-post-ps.log"
printf "WORKTREE_STATUS_LINES_AFTER: %s\n" "$(git status --porcelain | wc -l | tr -d " ")" >> "$LOG/C5-OP008-post-ps.log"
printf "HEAD_AFTER: %s\n" "$(git rev-parse HEAD)" >> "$LOG/C5-OP008-post-ps.log"
printf "TREE_AFTER: %s\n" "$(git rev-parse "HEAD^{tree}")" >> "$LOG/C5-OP008-post-ps.log"

{
  printf "CWD: %s\n" "$PWD"
  printf "HEAD: %s\n" "$(git rev-parse HEAD)"
  printf "TREE: %s\n" "$(git rev-parse "HEAD^{tree}")"
  printf "COMMAND: /usr/bin/time -p npm run check\n"
  printf "EXIT: %s\n" "$RC"
  printf "MID_SAMPLES: %s\n" "$MID_COUNT"
  printf "PRE_MATCHES: %s\n" "$(awk "/ps_matches_count/{getline;print}" "$LOG/C5-OP008-pre-ps.log" | tail -1)"
  printf "POST_MATCHES: %s\n" "$(awk "/ps_matches_count/{getline;print}" "$LOG/C5-OP008-post-ps.log" | tail -1)"
  printf "PRE_HEAD: %s\n" "$(git rev-parse HEAD)"
  printf "WORKTREE_STATUS_LINES_AFTER: %s\n" "$(git status --porcelain | wc -l | tr -d " ")"
  printf "=== test summary ===\n"
  grep -E "^ℹ (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) |^real |^user |^sys |^FULL_CHECK_EXIT=" "$LOG/C5-full-check.log" | tail -20
} > "$LOG/C5-OP008-summary.log"
echo OP008_SCRIPT_DONE >> "$LOG/C5-OP008-summary.log"
