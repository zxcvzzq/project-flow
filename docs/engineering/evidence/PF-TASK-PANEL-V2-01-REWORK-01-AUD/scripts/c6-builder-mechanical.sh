#!/bin/bash
set -u
source "$(dirname "$0")/env.sh" || exit 99
cd "$WT" || exit 99
LOG="$EVIDENCE_DIR/logs/C6-builder-mechanical.log"
: > "$LOG"
run(){ name="$1"; shift; echo "== $name ==" >> "$LOG"; echo "$ node src/cli.ts $*" >> "$LOG"; node src/cli.ts "$@" >> "$LOG" 2>&1; rc=$?; echo "exit=$rc" >> "$LOG"; echo "" >> "$LOG"; echo "$name exit=$rc"; }
run task-validate task validate --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --dir="$WT" --role=builder --json
run task-preflight task preflight --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --dir="$WT" --role=builder --json
run receipt-check receipt check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md --json
run delivery-check delivery check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md --base="$S_OID" --dir="$WT" --json
echo "post_status_entries=$(git -C "$WT" status --porcelain=v1 --untracked-files=all | wc -l | tr -d ' ')" >> "$LOG"
exit 0