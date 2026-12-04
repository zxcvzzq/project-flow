#!/bin/sh
# PF-EFF-05-AUD C2 variants B (worktree drift), D (stale verified_against), F (section-removal probe).
# Run after make-scenario.sh and the re-seal step (D4 exists). Paths are session-local /tmp.
V=/tmp/pf-eff-05-aud-v1
CLI=/Applications/My_everything/dsh/project-flow-eff-05-aud/src/cli.ts
BASE=4db996af2ea6f9a6112ac8cdf243e76f1685633a
D4=094bdf1a2d1428426680ca68bce99bd74442f83e
REC=docs/engineering/tasks/交付-T-AUD.md

run() {
  (cd "$1" && node "$CLI" check-return --task="$V/task.json" --receipt="$REC" --repo="$1" --base="$BASE" > "$V/$2.log" 2>&1)
  echo "== $2 exit: $? =="
  grep -E '^\[error\] FACT-|errors=' "$V/$2.log"
}

# B: committed healthy receipt, working-tree drift (append newline).
cp -R "$V/scenario" "$V/varB"
cd "$V/varB" && git reset -q --hard "$D4"
printf '\n' >> "$V/varB/$REC"
run "$V/varB" varB-drift

# D: verified_against points at the baseline commit (stale front matter), committed receipt-only.
cp -R "$V/scenario" "$V/varD"
cd "$V/varD" && git reset -q --hard "$D4"
node -e '
const fs=require("fs");const p=process.argv[1];
let t=fs.readFileSync(p,"utf8");
t=t.replace(/verified_against: [0-9a-f]{40}/,"verified_against: "+process.argv[2]);
fs.writeFileSync(p,t);' "$V/varD/$REC" "$BASE"
git add "$REC" && git commit -qm "stale verified_against"
run "$V/varD" varD-stale-va

# F: probe — committed receipt seals facts; working copy DELETES the facts section.
cp -R "$V/scenario" "$V/varF"
cd "$V/varF" && git reset -q --hard "$D4"
node -e '
const fs=require("fs");const p=process.argv[1];
let t=fs.readFileSync(p,"utf8");
t=t.slice(0,t.indexOf("## 交付事实"));
fs.writeFileSync(p,t);' "$V/varF/$REC"
run "$V/varF" varF-section-removed
