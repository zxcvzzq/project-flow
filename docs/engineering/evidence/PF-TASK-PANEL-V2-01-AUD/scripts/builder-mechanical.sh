#!/bin/bash
set -u
cd '/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-aud' || exit 99
log='/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/logs/audit-builder-mechanical.log'
: > "$log"
run(){ name="$1"; shift; echo "== $name ==" >> "$log"; echo "$ node src/cli.ts $*" >> "$log"; node src/cli.ts "$@" >> "$log" 2>&1; rc=$?; echo "exit=$rc" >> "$log"; echo "" >> "$log"; }
run task-validate task validate --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --dir='/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-aud' --role=builder --json
run task-preflight task preflight --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --dir='/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-aud' --role=builder --json
run receipt-check receipt check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md --json
run delivery-check delivery check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md --base='080af007e2417d56d4c28018f2676b426360334a' --dir='/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-aud' --json
exit 0