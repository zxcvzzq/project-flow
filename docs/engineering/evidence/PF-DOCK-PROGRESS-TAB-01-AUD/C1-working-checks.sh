set -u
ROOT=/Applications/My_everything/dsh/project-flow
WT=$ROOT/.worktrees/pf-dock-progress-tab-01
D=cbdbebb7139ed9a4af7acc4bb147189dc596278c
DT=181be4ca660eace3e9dcb864f6d71a413791953f
S=35709be90fa08549eee84c9bb0ff76b7c1eb1732
st=0
run(){ label="$1"; shift; echo "### $label"; echo "$ $*"; "$@"; rc=$?; echo "EXIT=$rc"; echo; st=$((st+rc)); return 0; }
echo "# C1 binding + static red-line audit"; date -u +%FT%TZ; echo
echo '--- root ---'; cd "$ROOT" || exit 1; pwd; git rev-parse HEAD; git rev-parse HEAD^{tree}; git status --porcelain=v1 -uall -b; echo
echo '--- worktree ---'; cd "$WT" || exit 1; pwd; git rev-parse HEAD; git rev-parse HEAD^{tree}; git branch --show-current; git status --porcelain=v1 -uall -b; echo
echo "HEAD_IS_D=$([ "$(git rev-parse HEAD)" = "$D" ] && echo yes || echo NO)"
echo "TREE_IS_DT=$([ "$(git rev-parse HEAD^{tree})" = "$DT" ] && echo yes || echo NO)"
echo "PARENTS=$(git rev-list --parents -n 1 HEAD)"
echo "D_TREE=$(git rev-parse ${D}^{tree})"
echo "D_PARENTS=$(git rev-list --parents -n 1 $D)"
echo "D_ON_MAIN=$(git merge-base --is-ancestor $D main; echo $?)"
echo "S_IS_ANCESTOR_OF_D=$(git merge-base --is-ancestor $S $D; echo $?)"
echo "S_TREE=$(git rev-parse ${S}^{tree})"
echo "main_HEAD=$(git rev-parse main)"
echo
echo '## A. protected paths diff S D (expect empty)'
git diff --name-status --no-renames $S $D -- dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/package.json dsh-pf-route-config/cordis.patch.yml src/ tests/; echo "PROTECTED_DIFF_EXIT=$?"; echo
echo '## B. full diff name-status S D'
git -c core.quotePath=false diff --name-status --no-renames $S $D; echo "FULL_DIFF_EXIT=$?"; echo
echo '## C. git diff --check S D'
git diff --check $S $D; echo "DIFF_CHECK_EXIT=$?"; echo
echo '## D. forbidden token scans in original four JS files'
for f in index.js client.js src/routing.js src/service.js; do echo "-- $f"; echo -n 'child_process='; grep -c 'child_process' "dsh-pf-route-config/$f" || true; echo -n 'src/cli.ts='; grep -c 'src/cli\.ts' "dsh-pf-route-config/$f" || true; echo -n 'localStorage='; grep -c 'localStorage' "dsh-pf-route-config/$f" || true; echo -n 'sessionStorage='; grep -c 'sessionStorage' "dsh-pf-route-config/$f" || true; done; echo
echo '## E. progress-service.js token scans'
f=dsh-pf-route-config/src/progress-service.js; grep -nE 'child_process|execFile|execSync|spawn|fork|shell|import\(|require\(|writeFile|appendFile|createWriteStream|mkdir|mkdtemp|rename|unlink|rmSync|rmdir|copyFile|chmod|chown|symlink|truncate|ctx\.tools|process\.cwd|\bcwd\b|src/cli\.ts|localStorage|sessionStorage|setInterval|setTimeout' "$f" || true; echo "SCAN_EXIT=$?"
echo; echo -n 'import lines: '; grep -n '^import ' "$f" || true
echo -n 'fs API usage: '; grep -oE 'fs\.[A-Za-z0-9_]+' "$f" | sort | uniq -c || true
echo '## F. client.js timer/hardcoded-task-id scan'
grep -nE 'setInterval|setTimeout|localStorage|sessionStorage|PF-[A-Z]+-[A-Z0-9-]+|pf-[a-z]+-[0-9]+' dsh-pf-route-config/client.js || true; echo "CLIENT_SCAN_EXIT=$?"
echo; echo '## G. execFile call site'; grep -n -A14 'execFile(' "$f" | head -80; echo
echo "TOTAL_ACCUM_EXIT=$st"
