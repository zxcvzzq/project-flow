#!/bin/bash
set -u
source "$(dirname "$0")/env.sh" || exit 99
LOG_DIR="$EVIDENCE_DIR/logs"
RED_DIR=$(mktemp -d /tmp/pf-aud-rw-red.XXXXXX) || exit 99
GREEN_LOG="$LOG_DIR/C2-green-clean-D.log"
RED_LOG="$LOG_DIR/C2-red-old-impl.log"

{
  echo '# C2 independent red/green reproduction'
  echo "utc=$(date -u +%Y-%m-%dT%H:%M:%SZ) node=$(node -v) cwd=$PWD"
  echo 'bindings: S_REWORK='"$S_OID"' D_REWORK='"$D_OID"' worktree='"$WT"
  echo 'RED dir (system tmpdir): '"$RED_DIR"
  echo '--- export S_REWORK with git archive'
  git -C "$ROOT" archive "$S_OID" | tar -x -C "$RED_DIR"
  echo "red_repo_files=$(find "$RED_DIR" -type f | wc -l | tr -d ' ')"
  echo "old_src_sha256=$(shasum -a 256 "$RED_DIR/dsh-pf-route-config/src/progress-service.js" | awk '{print $1}')"
  echo "S_src_sha256=$(git -C "$ROOT" show "$S_OID:dsh-pf-route-config/src/progress-service.js" | shasum -a 256 | awk '{print $1}')"
  echo '--- copy ONLY the D_REWORK new test file into the S_REWORK export'
  git -C "$ROOT" show "$D_OID:dsh-pf-route-config/test/progress-service.test.mjs" > "$RED_DIR/dsh-pf-route-config/test/progress-service.test.mjs"
  echo "new_test_sha256=$(shasum -a 256 "$RED_DIR/dsh-pf-route-config/test/progress-service.test.mjs" | awk '{print $1}')"
  echo "D_test_sha256=$(git -C "$ROOT" show "$D_OID:dsh-pf-route-config/test/progress-service.test.mjs" | shasum -a 256 | awk '{print $1}')"
  echo "assert_only_new_test_and_old_src: src='$(git -C "$ROOT" show "$S_OID:dsh-pf-route-config/src/progress-service.js" | shasum -a 256 | awk '{print $1}')'"
  echo '--- RED command (cwd=temp export): node --test dsh-pf-route-config/test/progress-service.test.mjs'
} > "$LOG_DIR/C2-red-green-meta.log" 2>&1

( cd "$RED_DIR" && node --test dsh-pf-route-config/test/progress-service.test.mjs ) > "$RED_LOG" 2>&1
RED_RC=$?
{
  echo "RED_EXIT_CODE=$RED_RC"
  echo '--- red summary lines'
  grep -E '^ℹ (tests|pass|fail|cancelled|skipped|todo)' "$RED_LOG" || true
} >> "$LOG_DIR/C2-red-green-meta.log" 2>&1

# boundary: confirm clean D worktree before GREEN
{
  echo '--- clean D worktree before green'
  echo "pre_green_HEAD=$(git -C "$WT" rev-parse HEAD)"
  echo "pre_green_tree=$(git -C "$WT" rev-parse 'HEAD^{tree}')"
  echo "pre_green_status_entries=$(git -C "$WT" status --porcelain=v1 --untracked-files=all | wc -l | tr -d ' ')"
  echo "green_test_sha256=$(shasum -a 256 "$WT/dsh-pf-route-config/test/progress-service.test.mjs" | awk '{print $1}')"
  echo "green_src_sha256=$(shasum -a 256 "$WT/dsh-pf-route-config/src/progress-service.js" | awk '{print $1}')"
  echo '--- GREEN command (cwd=clean D_REWORK worktree): node --test dsh-pf-route-config/test/progress-service.test.mjs'
} >> "$LOG_DIR/C2-red-green-meta.log" 2>&1

( cd "$WT" && node --test dsh-pf-route-config/test/progress-service.test.mjs ) > "$GREEN_LOG" 2>&1
GREEN_RC=$?
{
  echo "GREEN_EXIT_CODE=$GREEN_RC"
  echo '--- green summary lines'
  grep -E '^ℹ (tests|pass|fail|cancelled|skipped|todo)' "$GREEN_LOG" || true
  echo '--- clean D worktree after green'
  echo "post_green_HEAD=$(git -C "$WT" rev-parse HEAD)"
  echo "post_green_tree=$(git -C "$WT" rev-parse 'HEAD^{tree}')"
  echo "post_green_status_entries=$(git -C "$WT" status --porcelain=v1 --untracked-files=all | wc -l | tr -d ' ')"
  echo '--- red failing test lines (head)'
  grep -n -E '^✖|not ok' "$RED_LOG" | head -20 || true
} >> "$LOG_DIR/C2-red-green-meta.log" 2>&1

rm -rf "$RED_DIR"
echo "RED_EXIT=$RED_RC GREEN_EXIT=$GREEN_RC"
grep -E 'SHA256|sha256|_EXIT_CODE|^ℹ (tests|pass|fail)' "$LOG_DIR/C2-red-green-meta.log"