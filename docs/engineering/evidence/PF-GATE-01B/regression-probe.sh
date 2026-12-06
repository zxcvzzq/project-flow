#!/bin/sh
# PF-GATE-01B C5: byte-compare the legacy (no formal block) gate path between the
# setup baseline A and the delivered working tree. Only explicitly listed dynamic
# values are replaced on the raw text; the JSON is never re-serialized.
set -eu
A="${1:?usage: regression-probe.sh <baseline-sha>}"
ROOT=$(cd "$(dirname "$0")/../../../.." && pwd -P)
WORK="$ROOT/.scratch/gate01b/regression"
BASE_CODE="$WORK/base-A"
TARGET="$WORK/target"
TRACE="$WORK/trace.txt"
OUT="$ROOT/docs/engineering/evidence/PF-GATE-01B/regression-baseline-compare.txt"

rm -rf "$WORK"
mkdir -p "$BASE_CODE" "$TARGET"
git -C "$ROOT" archive "$A" | tar -x -C "$BASE_CODE"

# One clean legacy target: two steps and an environment block (pre + before:second).
git -C "$TARGET" init -q -b main
git -C "$TARGET" config user.name "regression fixture"
git -C "$TARGET" config user.email "regression@example.com"
git -C "$TARGET" config commit.gpgsign false
cat > "$TARGET/gate.json" <<EOF
{
  "steps": [
    {"id": "first", "name": "first step", "command": "node -e 'require(\"node:fs\").appendFileSync(\"$TRACE\", \"1\")'"},
    {"id": "second", "name": "second step", "command": "node -e 'require(\"node:fs\").appendFileSync(\"$TRACE\", \"2\"); process.stdout.write(\"step-two\")'"}
  ],
  "environment": {
    "id": "regression-env",
    "inheritEnv": ["PATH", "HOME", "TMPDIR"],
    "vars": {},
    "recheckBeforeEachStep": true,
    "checks": [
      {"id": "probe", "command": "node -e 'process.stdout.write(\"env-ok\")'", "expectContains": ["env-ok"], "timeoutMs": 5000}
    ]
  }
}
EOF
git -C "$TARGET" add -A
git -C "$TARGET" commit -q -m "legacy fixture"

# Fixed run id so the runId field is comparable; do not inherit the harness id.
run_gate() {
  code_dir="$1"; shift
  ( cd "$ROOT" && \
    env -u FLOW_RUN_ID PATH="$PATH" HOME="$HOME" TMPDIR="$TMPDIR" \
      FLOW_RUN_ID=deadbeef node "$code_dir/src/cli.ts" gate --dir "$TARGET" "$@" )
}

capture() {
  label="$1"; shift
  set +e
  run_gate "$BASE_CODE" "$@" > "$WORK/base-$label.out" 2> "$WORK/base-$label.err"
  echo "$?" > "$WORK/base-$label.exit"
  run_gate "$ROOT" "$@" > "$WORK/new-$label.out" 2> "$WORK/new-$label.err"
  echo "$?" > "$WORK/new-$label.exit"
  set -e
}

# Human run, JSON run (writes the report), then a dry-run preview.
capture human
capture json --json
cp "$TARGET/docs/engineering/evidence/gate-latest.json" "$WORK/base-report.json"
cp "$TARGET/docs/engineering/evidence/runs.jsonl" "$WORK/base-runs.jsonl"
capture dry --dry-run --json
cp "$TARGET/docs/engineering/evidence/gate-latest.json" "$WORK/new-report.json"
cp "$TARGET/docs/engineering/evidence/runs.jsonl" "$WORK/new-runs.jsonl"

# Mask only documented dynamic values on the raw text.
mask_report() {
  sed -E \
    -e 's/"runId": "[0-9a-f]+"/"runId": "<RUN_ID>"/g' \
    -e 's/"ranAt": "[^"]+"/"ranAt": "<RAN_AT>"/g' \
    -e 's/"durationMs": [0-9]+/"durationMs": <MS>/g' \
    "$1"
}
mask_json_line() {
  sed -E \
    -e 's/"runId":"[0-9a-f]+"/"runId":"<RUN_ID>"/g' \
    -e 's/"ranAt":"[^"]+"/"ranAt":"<RAN_AT>"/g' \
    -e 's/"durationMs":[0-9]+/"durationMs":<MS>/g' \
    "$1"
}
mask_runs() {
  sed -E \
    -e 's/"ts":"[^"]+"/"ts":"<TS>"/g' \
    -e 's/"durationMs":[0-9]+/"durationMs":<MS>/g' \
    "$1"
}

status=0
check_file() {
  label="$1"; base="$2"; new="$3"; mask="$4"
  if [ "$mask" = yes ]; then
    base_masked="$WORK/base-masked"; new_masked="$WORK/new-masked"
    mask_report "$base" > "$base_masked"
    mask_report "$new" > "$new_masked"
    base="$base_masked"; new="$new_masked"
  fi
  if cmp -s "$base" "$new"; then
    echo "$label: IDENTICAL"
  else
    echo "$label: DIFFERENT"
    diff -u "$base" "$new" || true
    status=1
  fi
}

{
  echo "baseline_A=$A"
  echo "fixture_target=$TARGET"
  echo "dynamic_fields_masked=report.runId,report.ranAt,report.durationMs (incl. environment checks); json line same; runs.jsonl ts/durationMs"
  echo "--- exit codes ---"
  for mode in human json dry; do
    echo "$mode base=$(cat "$WORK/base-$mode.exit") new=$(cat "$WORK/new-$mode.exit")"
  done
  echo "--- stderr bytes ---"
  for mode in human json dry; do
    if cmp -s "$WORK/base-$mode.err" "$WORK/new-$mode.err"; then echo "$mode stderr: IDENTICAL"; else echo "$mode stderr: DIFFERENT"; status=1; fi
  done
  echo "--- legacy stdout (human) ---"
  check_file "human stdout" "$WORK/base-human.out" "$WORK/new-human.out" no
  echo "--- legacy dry-run JSON ---"
  check_file "dry-run json stdout" "$WORK/base-dry.out" "$WORK/new-dry.out" no
  echo "--- legacy --json stdout (masked) ---"
  mask_json_line "$WORK/base-json.out" > "$WORK/base-json.masked"
  mask_json_line "$WORK/new-json.out" > "$WORK/new-json.masked"
  check_file "json stdout" "$WORK/base-json.masked" "$WORK/new-json.masked" no
  echo "--- written report (masked) ---"
  check_file "report" "$WORK/base-report.json" "$WORK/new-report.json" yes
  echo "--- run log (masked) ---"
  mask_runs "$WORK/base-runs.jsonl" > "$WORK/base-runs.masked"
  mask_runs "$WORK/new-runs.jsonl" > "$WORK/new-runs.masked"
  check_file "runs.jsonl" "$WORK/base-runs.masked" "$WORK/new-runs.masked" no
  echo "--- formal field absence ---"
  for file in "$WORK/base-report.json" "$WORK/new-report.json"; do
    if grep -q '"formal"' "$file"; then echo "$file: FOUND formal"; status=1; else echo "$file: no formal field"; fi
  done
  echo "--- trace written by both runs (1,2,1,2 = human + json) ---"
  cat "$TRACE"
  echo
  echo "result=$([ "$status" = 0 ] && echo PASS || echo FAIL)"
} > "$OUT" 2>&1

cat "$OUT"
exit "$status"
