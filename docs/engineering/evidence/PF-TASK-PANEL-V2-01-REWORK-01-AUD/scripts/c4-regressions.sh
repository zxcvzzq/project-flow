#!/bin/bash
set -u
source "$(dirname "$0")/env.sh" || exit 99
L="$EVIDENCE_DIR/logs"
SUMMARY="$L/C4-summary.txt"
: > "$SUMMARY"

echo '=== C4 node --check x5 ==='
{ echo "utc=$(date -u +%Y-%m-%dT%H:%M:%SZ) node=$(node -v) cwd=$WT";
  for f in index.js client.js src/progress-service.js src/routing.js src/service.js; do
    node --check "$WT/dsh-pf-route-config/$f" >> "$L/C4-node-check.log" 2>&1; rc=$?; echo "CHECK dsh-pf-route-config/$f exit=$rc" >> "$L/C4-node-check.log"; echo "node_check $f exit=$rc" >> "$SUMMARY";
  done; } > /dev/null 2>&1

echo '=== plugin five suites ==='
( cd "$WT" && node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs ) > "$L/C4-plugin-five.log" 2>&1; rc=$?; echo "plugin_five exit=$rc" >> "$SUMMARY"
grep -E '^ℹ (tests|pass|fail|cancelled|skipped|todo)' "$L/C4-plugin-five.log" | sed 's/^/plugin_five /' >> "$SUMMARY"

echo '=== root targeted progress + active-runs ==='
( cd "$WT" && node --test tests/progress.test.ts tests/active-runs.test.ts ) > "$L/C4-root-targeted.log" 2>&1; rc=$?; echo "root_targeted exit=$rc" >> "$SUMMARY"
grep -E '^ℹ (tests|pass|fail|cancelled|skipped|todo)' "$L/C4-root-targeted.log" | sed 's/^/root_targeted /' >> "$SUMMARY"

echo '=== typecheck ==='
( cd "$WT" && npm run typecheck ) > "$L/C4-typecheck.log" 2>&1; rc=$?; echo "typecheck exit=$rc" >> "$SUMMARY"

echo '=== docs:check ==='
( cd "$WT" && npm run docs:check ) > "$L/C4-docs-check.log" 2>&1; rc=$?; echo "docs_check exit=$rc" >> "$SUMMARY"

echo '=== post-run clean check ==='
echo "post_HEAD=$(git -C "$WT" rev-parse HEAD)" >> "$SUMMARY"
echo "post_tree=$(git -C "$WT" rev-parse 'HEAD^{tree}')" >> "$SUMMARY"
echo "post_status_entries=$(git -C "$WT" status --porcelain=v1 --untracked-files=all | wc -l | tr -d ' ')" >> "$SUMMARY"
cat "$SUMMARY"