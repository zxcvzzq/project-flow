#!/bin/bash
set -u
source "$(dirname "$0")/env.sh" || exit 99
cd "$ROOT" || exit 99
L="$EVIDENCE_DIR/logs"
TASK=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01-AUD.task.json
RECEIPT=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md
run(){ name="$1"; shift; { echo "$ node src/cli.ts $*"; node src/cli.ts "$@" 2>&1; rc=$?; echo; echo "exit=$rc"; } > "$L/$name.log"; echo "$name exit=$rc"; }
run C6-audit-self-task-validate task validate --task="$TASK" --dir="$ROOT" --role=auditor --json
run C6-audit-self-task-preflight task preflight --task="$TASK" --dir="$ROOT" --role=auditor --json
run C6-audit-self-receipt-check receipt check --task="$TASK" --receipt="$RECEIPT" --json
run C6-audit-self-check-return check-return --task="$TASK" --receipt="$RECEIPT" --base="$AUD_SETUP_OID" --repo="$ROOT" --json
exit 0