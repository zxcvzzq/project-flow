#!/usr/bin/env bash
# AUD independent repeat sequence for C3/C4 (serial; no full-suite check here).
set -u
WT="/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01"
OUT="/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/logs"
mkdir -p "$OUT"
cd "$WT" || exit 99
runlog() {
  name="$1"; shift
  out="$OUT/${name}.log"
  {
    echo "CWD: $(pwd)"
    echo "CMD: $*"
    echo "START: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
    start=$(date +%s)
    "$@"
    rc=$?
    end=$(date +%s)
    echo "EXIT: $rc"
    echo "ELAPSED_S: $((end-start))"
    echo "END: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  } > "$out" 2>&1
  rc=$(tail -n 20 "$out" | sed -n "s/^EXIT: //p" | tail -n 1)
  echo "$name EXIT=${rc:-unknown}"
}
for i in 01 02 03 04 05 06 07 08 09 10; do
  runlog "C3-targeted-timeout-run-${i}" node --test --test-name-pattern="executor timeout and nonzero exit" tests/eval-matrix.test.ts
done
for i in 01 02 03; do
  runlog "C3-eval-matrix-full-run-${i}" node --test tests/eval-matrix.test.ts
done
runlog "C3-progress-tests" node --test tests/progress.test.ts
{
  echo "CWD: $(pwd)"
  echo "CMD: node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json"
  echo "START: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  start=$(date +%s)
  node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json > "$OUT/C3-cli-progress.stdout.json" 2> "$OUT/C3-cli-progress.stderr.log"
  rc=$?
  end=$(date +%s)
  echo "EXIT: $rc"
  echo "ELAPSED_S: $((end-start))"
  echo "END: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "STDERR_BYTES: $(wc -c < "$OUT/C3-cli-progress.stderr.log" | tr -d " ")"
} > "$OUT/C3-cli-progress-summary.log" 2>&1
echo "C3-cli-progress done"
runlog "C4-typecheck" npm run typecheck
runlog "C4-docs-check" npm run docs:check
runlog "C4-four-file-tests" node --test tests/eval-harness.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts
echo "SEQUENCE_DONE $(date -u +%Y-%m-%dT%H:%M:%SZ)"
