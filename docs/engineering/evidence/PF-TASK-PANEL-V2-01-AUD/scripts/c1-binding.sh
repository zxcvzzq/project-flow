#!/bin/bash
set -u
D=23d79f4dcfab5394bcf5f565a7cd1905dfe3c486
S=080af007e2417d56d4c28018f2676b426360334a
M=9290b9b828ee4323950e2c67f68c80fb62cfe26c
TREE=62daf5ca1121b2a77fcd3fd6ffd5b4dc1594a1f7
WT=/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-aud
PLUGIN="$WT/dsh-pf-route-config"
echo "== bindings and clean tree =="
echo "worktree HEAD: $(git -C "$WT" rev-parse HEAD)"
echo "worktree tree: $(git -C "$WT" rev-parse HEAD^{tree})"
echo "worktree porcelain status: $(git -C "$WT" status --porcelain=v1 | wc -l | tr -d " ") lines"
test "$(git -C "$WT" rev-parse HEAD)" = "$D" && echo HEAD_EQ_D=ok
test "$(git -C "$WT" rev-parse HEAD^{tree})" = "$TREE" && echo TREE_EQ=ok
git -C "$WT" merge-base --is-ancestor "$S" "$D"; echo S_ANCESTOR_D_exit=$?
git -C "$WT" merge-base --is-ancestor "$D" "$M"; echo D_ANCESTOR_MAIN_exit=$?
echo "D commits atop S:"; git -C "$WT" log --oneline "$S..$D"
echo "merge_base_main_D=$(git -C "$WT" merge-base "$M" "$D")"
echo "branches containing D:"; git -C "$WT" branch --contains "$D" --format="  %(refname:short)"
echo "== protected diff S..D (expected empty) =="
git -C "$WT" diff --name-status "$S" "$D" -- src/core/scheduler.ts src/core/scheduler-router.ts src/core/scheduler-store.ts src/core/scheduler-bridge.ts src/commands/scheduler-exec.ts src/commands/scheduler.ts src/core/agent-runs.ts src/core/home.ts dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/package.json dsh-pf-route-config/cordis.patch.yml package.json
echo "protected_diff_exit=$?"
echo "== original four JS: child_process absent (expected CLEAN) =="
for f in index.js client.js src/service.js src/routing.js; do printf "%s: " "$f"; if grep -nE "child_process|execSync|spawnSync|execFile|fork\(" "$PLUGIN/$f"; then echo HIT; else echo CLEAN; fi; done
echo "== progress-service: ctx.tools and write APIs absent (expected no output) =="
grep -nE "ctx\.tools|\b(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|mkdirSync|mkdir|renameSync|rename|unlinkSync|unlink|rmSync|rm|copyFileSync|copyFile)\s*\(" "$PLUGIN/src/progress-service.js" || true
echo "== progress-service buildChildEnv =="
awk "/function buildChildEnv/{flag=1} flag{print NR \": \" \$0} flag&&/^}/{exit}" "$PLUGIN/src/progress-service.js"
echo "== client.js timers/browser storage (expected no output) =="
grep -nE "setTimeout|setInterval|requestAnimationFrame|localStorage|sessionStorage|indexedDB|document\.cookie" "$PLUGIN/client.js" || true
echo "== all D-S file status (for C6 cross-check) =="
git -C "$WT" -c core.quotePath=false diff --name-status --no-renames "$S" "$D"
echo "== end =="