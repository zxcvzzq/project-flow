#!/bin/sh
V=/tmp/pf-eff-05-aud-v1
CLI=/Applications/My_everything/dsh/project-flow-eff-05-aud/src/cli.ts
BASE=4db996af2ea6f9a6112ac8cdf243e76f1685633a
D1=6b7d384f58b1d51536d453d0c405e4927a6c36d4
D2=0a312e92e0861929ccfe279ef760d5edc9334c1a
REC=docs/engineering/tasks/交付-T-AUD.md

run() {
  (cd "$1" && node "$CLI" check-return --task="$V/task.json" --receipt="$REC" --repo="$1" --base="$BASE" > "$V/$2.log" 2>&1)
  echo "== $2 exit: $? =="
  grep -E '^\[error\] FACT-|errors=' "$V/$2.log"
}

# A: uncommitted receipt (HEAD=D1) with deliberately wrong facts.
rm -rf "$V/varA"; cp -R "$V/scenario" "$V/varA"
cd "$V/varA" && git reset -q --hard "$D1"
mkdir -p docs/engineering/tasks && git show "$D2:$REC" > "$REC"
node -e '
const fs=require("fs");const p=process.argv[1];
let t=fs.readFileSync(p,"utf8");
t=t.replace(/"changedCount": 2/,"\"changedCount\": 999");
t=t.replace(/"evidence": \[[^\]]*\]/s,"\"evidence\": []");
fs.writeFileSync(p,t);' "$V/varA/$REC"
run "$V/varA" varA-uncommitted-badfacts

# C: committed receipt has WRONG count; working tree "fixed" -> committed must win.
rm -rf "$V/varC"; cp -R "$V/scenario" "$V/varC"
cd "$V/varC" && git reset -q --hard "$D1"
mkdir -p docs/engineering/tasks && git show "$D2:$REC" > "$REC"
node -e '
const fs=require("fs");const p=process.argv[1];
let t=fs.readFileSync(p,"utf8");
t=t.replace(/"changedCount": 2/,"\"changedCount\": 999");
fs.writeFileSync(p,t);' "$V/varC/$REC"
git add "$REC" && git commit -qm "seal wrong count"
node -e '
const fs=require("fs");const p=process.argv[1];
let t=fs.readFileSync(p,"utf8");
t=t.replace(/"changedCount": 999/,"\"changedCount\": 2");
fs.writeFileSync(p,t);' "$V/varC/$REC"
run "$V/varC" varC-committed-wrong

# E: receipt committed; declared evidence exists only in the working tree.
rm -rf "$V/varE"; cp -R "$V/scenario" "$V/varE"
cd "$V/varE" && git reset -q --hard "$BASE"
mkdir -p docs/engineering/evidence/T-AUD docs/engineering/tasks
printf 'export const value = 2;\n' > src/app.ts
git add -A && git commit -qm implement-no-evidence
H=$(git rev-parse HEAD)
printf '# Evidence K1\n\nuncommitted\n' > docs/engineering/evidence/T-AUD/K1.md
EB=$(git hash-object -- docs/engineering/evidence/T-AUD/K1.md)
mkdir -p docs/engineering/tasks && git show "$D2:$REC" > "$REC"
node -e '
const fs=require("fs");const [p,base,head,blob]=process.argv.slice(1);
let t=fs.readFileSync(p,"utf8");
t=t.replace(/verified_against: [0-9a-f]{40}/,"verified_against: "+head);
t=t.replace(/"base": "[0-9a-f]{40}"/,"\"base\": \""+base+"\"");
t=t.replace(/"head": "[0-9a-f]{40}"/,"\"head\": \""+head+"\"");
t=t.replace(/"blob": "[0-9a-f]{40}"/,"\"blob\": \""+blob+"\"");
fs.writeFileSync(p,t);' "$V/varE/$REC" "$BASE" "$H" "$EB"
git add "$REC" && git commit -qm "receipt with uncommitted evidence"
run "$V/varE" varE-uncommitted-evidence
