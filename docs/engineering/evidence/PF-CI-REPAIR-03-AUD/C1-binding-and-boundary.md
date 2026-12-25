# C1 — 五项绑定、血缘与受保护路径零改动

- 绑定（lead 最终更新）：D=`197ecffc81e379a082577f73ce6187ec24236b71`（tree `274f7cc858d0eb5a929c2e989d70430262092643`），S=`63187481de964a61ed92bea3117d4bff00827780`（tree `d6a35abdb3b85b707b4c8662f20661680f950bfa`），main HEAD=`63187481…`，worktree=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-03-aud`。
- 独立只读结果：`git -C "$WT" rev-parse HEAD` = D，`HEAD^{tree}` = tree；`git -C "$WT" status --porcelain` 0 行；`git merge-base --is-ancestor S D` exit 0，`git merge-base --is-ancestor D main` exit 1，merge-base = S。原始输出和 84 个变更路径见 `logs/C1-git-evidence.txt`。
- 受保护路径（`src/`、`.github/`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/DESIGN.md`、`docs/engineering/plans/PF-TOKEN-02-EVAL-01/`、`tests/fixed-layout-custody.test.ts`、`tests/fixed-layout.test.ts`、`tests/c2-native-observer.test.ts`、`dsh-pf-route-config/`）`git diff --name-only S D -- ...` 0 行（`protected_count=0`）。
- 旧 D `ffb5453` 被 lead 宣告作废后未形成任何结论；旧只读日志已从本目录清除。上述结果全部在最终 D/tree 上重取。
