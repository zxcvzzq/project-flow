#!/bin/bash
set -u
ROOT=/Applications/My_everything/dsh/project-flow
D=$ROOT/.worktrees/pf-cli-progress-01
S_CLI=$ROOT/src/cli.ts
D_CLI=$D/src/cli.ts
TMP=$(mktemp -d /tmp/pf-aud-equiv.XXXXXX)
TASK=$D/docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json
BOOK=$D/docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01.md
RECEIPT=$D/docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md
BASE=2d3831d6f4eeb523e41fe1be91fdfbf9d9334698
run_pair() {
  name=$1; shift
  ( cd "$D" && node "$S_CLI" "$@" ) > "$TMP/$name.S.out" 2> "$TMP/$name.S.err"; s=$?
  ( cd "$D" && node "$D_CLI" "$@" ) > "$TMP/$name.D.out" 2> "$TMP/$name.D.err"; d=$?
  echo "### $name"; echo "argv: $*"; echo "S_exit=$s D_exit=$d"
  echo "stdout_sha256 S=$(shasum -a 256 "$TMP/$name.S.out" | awk '{print $1}') D=$(shasum -a 256 "$TMP/$name.D.out" | awk '{print $1}')"
  echo "stderr_sha256 S=$(shasum -a 256 "$TMP/$name.S.err" | awk '{print $1}') D=$(shasum -a 256 "$TMP/$name.D.err" | awk '{print $1}')"
  cmp -s "$TMP/$name.S.out" "$TMP/$name.D.out"; echo "stdout_identical=$?"
  cmp -s "$TMP/$name.S.err" "$TMP/$name.D.err"; echo "stderr_identical=$?"
  echo "stdout_bytes=$(wc -c < "$TMP/$name.S.out") stderr_bytes=$(wc -c < "$TMP/$name.S.err")"
  echo "stderr_head: $(head -c 300 "$TMP/$name.S.err")"
  echo "stdout_head: $(head -c 300 "$TMP/$name.S.out")"
  echo
}
run_pair brief brief --task="$TASK"
run_pair task-preflight task preflight --task="$TASK" --book="$BOOK" --dir="$D" --json
run_pair delivery-check delivery check --task="$TASK" --receipt="$RECEIPT" --base="$BASE" --dir="$D" --json
echo "TMP=$TMP"
rm -rf "$TMP"
